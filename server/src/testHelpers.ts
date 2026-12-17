import type { CredentialStore } from './credentials';
import { McpAuthError, McpFatalError, McpToolError } from './mcpClient';
import type { ListNotesResult, McpClientHooks, McpEntry, McpReader, NoteTextResult } from './mcpClient';

export class FakeCredentialStore implements CredentialStore {
  value: string | null;
  constructor(value: string | null = null) {
    this.value = value;
  }
  async get(): Promise<string | null> {
    return this.value;
  }
  async set(secret: string): Promise<void> {
    this.value = secret;
  }
  async delete(): Promise<void> {
    this.value = null;
  }
}

export interface FakeFolder {
  id: string;
  name: string;
  parentId: string;
  dir: true;
}

export interface FakeNote {
  id: string;
  name: string;
  parentId: string;
  dir: false;
  content?: string;
  error?: string;
}

export type FakeItem = FakeFolder | FakeNote;

export interface FakeWorld {
  rootId: string;
  items: FakeItem[];
  pageSize: number;
  invalidKeys: Set<string>;
  connectError: Error | null;
  listCalls: number;
  contentCalls: string[];
}

export function makeWorld(): FakeWorld {
  return {
    rootId: 'ROOT',
    items: [
      { id: 'f1', name: '前端', parentId: 'ROOT', dir: true },
      { id: 'f2', name: '后端', parentId: 'ROOT', dir: true },
      { id: 'sub', name: 'React', parentId: 'f1', dir: true },
      { id: 'n-root', name: '根目录.md', parentId: 'ROOT', dir: false, content: 'root body' },
      { id: 'n-table', name: 'Q1.lxtable', parentId: 'ROOT', dir: false },
      { id: 'n-a', name: 'A.md', parentId: 'f1', dir: false, content: 'alpha body' },
      { id: 'n-b', name: 'B.note', parentId: 'f1', dir: false, content: 'beta\nbody' },
      { id: 'n-map', name: '脑图.mindmap', parentId: 'f1', dir: false },
      { id: 'n-c', name: 'C.md', parentId: 'sub', dir: false, content: 'gamma React' },
      { id: 'n-empty', name: '空.note', parentId: 'sub', dir: false, content: '' }
    ],
    pageSize: 2,
    invalidKeys: new Set<string>(),
    connectError: null,
    listCalls: 0,
    contentCalls: []
  };
}

function entriesFor(world: FakeWorld, parentId: string): McpEntry[] {
  const items = parentId === '0'
    ? world.items.filter((item) => item.parentId === world.rootId)
    : world.items.filter((item) => item.parentId === parentId);
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    parentId: item.parentId,
    dir: item.dir,
    version: 1
  }));
}

export class FakeMcpClient implements McpReader {
  constructor(private readonly world: FakeWorld, private readonly apiKey: string) {}

  async connect(): Promise<void> {
    if (this.world.invalidKeys.has(this.apiKey)) {
      throw new McpAuthError('API Key 无效或已失效（401 / 10002）');
    }
    if (this.world.connectError) {
      throw this.world.connectError;
    }
  }

  async close(): Promise<void> {
    // no-op
  }

  async listNotes(parentId: string, lastId?: string): Promise<ListNotesResult> {
    if (this.world.connectError) throw this.world.connectError;
    this.world.listCalls += 1;
    const all = entriesFor(this.world, parentId);
    let start = 0;
    if (lastId) {
      const idx = all.findIndex((e) => e.id === lastId);
      start = idx >= 0 ? idx + 1 : all.length;
    }
    const page = this.world.pageSize > 0 ? all.slice(start, start + this.world.pageSize) : all.slice(start);
    return { entries: page, totalCount: all.length };
  }

  async getNoteTextContent(fileId: string): Promise<NoteTextResult> {
    if (this.world.connectError) throw this.world.connectError;
    this.world.contentCalls.push(fileId);
    const item = this.world.items.find((i) => i.id === fileId);
    if (!item || item.dir) {
      throw new McpToolError('getNoteTextContent', '获取笔记内容失败');
    }
    if (item.error) {
      throw new McpToolError('getNoteTextContent', item.error);
    }
    return { content: item.content ?? '', fileId, title: item.name, raw: false };
  }
}

export type FakeClientFactory = (apiKey: string, hooks: McpClientHooks, signal: AbortSignal) => McpReader;

export function fakeFactory(world: FakeWorld): FakeClientFactory {
  return (apiKey) => new FakeMcpClient(world, apiKey);
}

export function authError(): Error {
  return new McpAuthError('API Key 无效或已失效（401 / 10002）');
}

export function offlineError(): Error {
  return new McpFatalError('offline', '无法连接云端');
}

import { ApiError } from './apiError';
import { WindowsCredentialStore } from './credentials';
import type { CredentialStore } from './credentials';
import {
  McpAuthError,
  McpCancelledError,
  McpFatalError,
  McpJsonRpcError,
  McpReadOnlyClient,
  McpToolError
} from './mcpClient';
import type { ListNotesResult, McpClientHooks, McpEntry, McpReader, NoteTextResult } from './mcpClient';
import { buildLibrary, SnapshotStore } from './snapshot';
import type { FailedNote, Snapshot, StoredFolder, StoredNote } from './snapshot';
import type {
  LibraryDTO,
  NoteType,
  StatusDTO,
  SyncErrorCode,
  SyncPhase,
  SyncState,
  SyncStatusDTO
} from '../../shared/types';
import { parseNoteName } from '../../shared/types';

export type { McpReader };

export type ClientFactory = (apiKey: string, hooks: McpClientHooks, signal: AbortSignal) => McpReader;

export interface ReaderServiceOptions {
  store?: SnapshotStore;
  credentials?: CredentialStore;
  createClient?: ClientFactory;
  dataDir?: string;
}

interface RawNote {
  id: string;
  name: string;
  parentId: string;
  version?: number;
}

interface TreeScan {
  rootId: string;
  folders: StoredFolder[];
  rawNotes: RawNote[];
}

const MAX_PAGES_PER_FOLDER = 1000;
const VALIDATION_TIMEOUT_MS = 45_000;

function nowIso(): string {
  return new Date().toISOString();
}

function idleStatus(): SyncStatusDTO {
  return {
    state: 'idle',
    phase: null,
    startedAt: null,
    finishedAt: null,
    foldersScanned: 0,
    foldersTotal: null,
    notesDone: 0,
    notesTotal: null,
    reconnectAttempt: 0,
    reconnectMax: 3,
    error: null
  };
}

function cleanReason(message: string, fallback: string): string {
  const text = (message ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 0 ? text.slice(0, 200) : fallback;
}

function defaultClientFactory(apiKey: string, hooks: McpClientHooks, signal: AbortSignal): McpReader {
  return new McpReadOnlyClient({ apiKey, hooks, signal });
}

/**
 * 协调本地快照、凭据、单飞同步与 HTTP API 所需状态。
 * Key 只保存在内存与 Windows 凭据管理器中；不写日志、不落项目目录。
 */
export class ReaderService {
  private readonly store: SnapshotStore;
  private readonly credentials: CredentialStore;
  private readonly createClient: ClientFactory;

  private snapshot: Snapshot | null = null;
  private library: LibraryDTO | null = null;
  private snapshotSizeBytes = 0;
  private key: string | null = null;

  private syncStatus: SyncStatusDTO = idleStatus();
  private runSeq = 0;
  private runPromise: Promise<void> | null = null;
  private abortController: AbortController | null = null;

  constructor(options: ReaderServiceOptions = {}) {
    this.store = options.store ?? new SnapshotStore(options.dataDir);
    this.credentials = options.credentials ?? new WindowsCredentialStore();
    this.createClient = options.createClient ?? defaultClientFactory;
  }

  async init(): Promise<void> {
    this.snapshot = await this.store.load().catch(() => null);
    this.library = this.snapshot ? buildLibrary(this.snapshot) : null;
    this.snapshotSizeBytes = this.snapshot ? await this.store.sizeBytes().catch(() => 0) : 0;

    try {
      this.key = await this.credentials.get();
    } catch {
      this.key = null;
    }
    if (this.key) {
      try {
        this.startSync();
      } catch {
        // init 不因启动同步失败而中断服务
      }
    }
  }

  getStatus(): StatusDTO {
    const exists = this.snapshot !== null;
    const counts = this.library?.counts ?? {
      notes: 0,
      folders: 0,
      readableNotes: 0,
      unsupportedNotes: 0,
      failedNotes: 0
    };
    return {
      keyConfigured: this.key !== null,
      snapshot: {
        exists,
        lastSuccessAt: this.snapshot?.syncedAt ?? null,
        noteCount: exists ? counts.notes : 0,
        folderCount: exists ? counts.folders : 0,
        readableCount: exists ? counts.readableNotes : 0,
        unsupportedCount: exists ? counts.unsupportedNotes : 0,
        failedCount: exists ? counts.failedNotes : 0,
        sizeBytes: exists ? this.snapshotSizeBytes : 0,
        path: this.store.dataDir
      },
      sync: { ...this.syncStatus, error: this.syncStatus.error ? { ...this.syncStatus.error } : null }
    };
  }

  getLibrary(): LibraryDTO | null {
    return this.library;
  }

  async saveApiKey(apiKeyInput: string): Promise<StatusDTO> {
    const apiKey = typeof apiKeyInput === 'string' ? apiKeyInput.trim() : '';
    if (!apiKey) {
      throw new ApiError(400, 'invalid_request', '请输入 API Key');
    }
    await this.validateKey(apiKey);

    try {
      await this.credentials.set(apiKey);
    } catch {
      throw new ApiError(500, 'credential_store_error', '无法保存 API Key 到 Windows 凭据管理器');
    }

    await this.cancelCurrentSync();
    this.key = apiKey;
    this.syncStatus = idleStatus();
    this.startSync();
    return this.getStatus();
  }

  startSync(): { started: boolean; status: StatusDTO } {
    if (this.runPromise) {
      return { started: false, status: this.getStatus() };
    }
    if (!this.key) {
      throw new ApiError(400, 'no_key', '尚未配置 API Key');
    }

    const seq = ++this.runSeq;
    const apiKey = this.key;
    const ac = new AbortController();
    this.abortController = ac;
    const startedAt = nowIso();
    this.syncStatus = {
      state: 'running',
      phase: 'enumerating',
      startedAt,
      finishedAt: null,
      foldersScanned: 0,
      foldersTotal: null,
      notesDone: 0,
      notesTotal: null,
      reconnectAttempt: 0,
      reconnectMax: 3,
      error: null
    };

    const hooks: McpClientHooks = {
      onReconnect: (attempt, max) => {
        if (seq === this.runSeq && this.syncStatus.state === 'running') {
          this.syncStatus.reconnectAttempt = attempt;
          this.syncStatus.reconnectMax = max;
        }
        console.warn(`[sync] SSE 连接中断，正在重连 ${attempt}/${max}`);
      },
      onReconnected: () => {
        if (seq === this.runSeq && this.syncStatus.state === 'running') {
          this.syncStatus.reconnectAttempt = 0;
        }
        console.warn('[sync] SSE 连接已恢复');
      }
    };

    let run!: Promise<void>;
    run = this.executeSync(seq, ac.signal, apiKey, hooks).finally(() => {
      if (this.runPromise === run) {
        this.runPromise = null;
        this.abortController = null;
      }
    });
    this.runPromise = run;
    return { started: true, status: this.getStatus() };
  }

  async clearCache(): Promise<StatusDTO> {
    await this.cancelCurrentSync();
    try {
      await this.store.clear();
    } catch {
      this.syncStatus = idleStatus();
      throw new ApiError(500, 'cache_clear_failed', '清空本地缓存失败');
    }
    this.snapshot = null;
    this.library = null;
    this.snapshotSizeBytes = 0;
    this.syncStatus = idleStatus();
    if (this.key) {
      try {
        this.startSync();
      } catch {
        // key 理论上存在；保守处理
      }
    }
    return this.getStatus();
  }

  async shutdown(): Promise<void> {
    await this.cancelCurrentSync();
  }

  /** 测试辅助：等待当前同步结束。 */
  async waitForSync(): Promise<void> {
    if (this.runPromise) await this.runPromise;
  }

  private async validateKey(apiKey: string): Promise<void> {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), VALIDATION_TIMEOUT_MS);
    let client: McpReader | null = null;
    try {
      client = this.createClient(apiKey, {}, ac.signal);
      await client.connect();
    } catch (err) {
      if (err instanceof McpAuthError) {
        throw new ApiError(400, 'invalid_key', 'API Key 无效或已失效，请重新获取');
      }
      throw new ApiError(503, 'cloud_unreachable', '无法连接云端，未能验证 API Key，请稍后重试');
    } finally {
      clearTimeout(timer);
      if (client) {
        try {
          await client.close();
        } catch {
          // ignore
        }
      }
    }
  }

  private async cancelCurrentSync(): Promise<void> {
    const run = this.runPromise;
    if (!run) return;
    this.abortController?.abort();
    try {
      await run;
    } catch {
      // ignore
    }
  }

  private isStale(seq: number, signal: AbortSignal): boolean {
    return signal.aborted || seq !== this.runSeq;
  }

  private updateProgress(seq: number, patch: Partial<SyncStatusDTO>): void {
    if (seq !== this.runSeq) return;
    Object.assign(this.syncStatus, patch);
  }

  private async executeSync(
    seq: number,
    signal: AbortSignal,
    apiKey: string,
    hooks: McpClientHooks
  ): Promise<void> {
    let client: McpReader | null = null;
    try {
      client = this.createClient(apiKey, hooks, signal);
      await client.connect();
      if (this.isStale(seq, signal)) return;

      const tree = await this.scanTree(client, seq, signal);
      if (this.isStale(seq, signal)) return;

      const built = await this.buildSnapshot(client, tree, seq, signal);
      if (this.isStale(seq, signal)) return;

      this.updateProgress(seq, { phase: 'committing' });
      let saved: { sizeBytes: number };
      try {
        saved = await this.store.save(built.snapshot);
      } catch {
        throw new McpFatalError('sync_failed', '写入本地快照失败');
      }
      if (this.isStale(seq, signal)) return;

      this.snapshot = built.snapshot;
      this.library = buildLibrary(built.snapshot);
      this.snapshotSizeBytes = saved.sizeBytes;
      this.syncStatus = {
        ...this.syncStatus,
        state: 'idle',
        phase: null,
        finishedAt: nowIso(),
        foldersScanned: tree.folders.length,
        foldersTotal: tree.folders.length,
        notesDone: built.readableCount,
        notesTotal: built.readableCount,
        reconnectAttempt: 0,
        error: null
      };
    } catch (err) {
      if (signal.aborted || err instanceof McpCancelledError) return;
      if (seq !== this.runSeq) return;
      this.setFailure(err);
    } finally {
      if (client) {
        try {
          await client.close();
        } catch {
          // ignore
        }
      }
    }
  }

  private async scanTree(client: McpReader, seq: number, signal: AbortSignal): Promise<TreeScan> {
    if (signal.aborted) throw new McpCancelledError('cancelled');
    const rootEntries = await this.listAllEntries(client, '0', signal);
    if (this.isStale(seq, signal)) throw new McpCancelledError('cancelled');

    const rootId = rootEntries.map((e) => e.parentId).find((p) => typeof p === 'string' && p.trim().length > 0)?.trim() ?? '0';
    const folderMap = new Map<string, StoredFolder>();
    const noteMap = new Map<string, RawNote>();
    const queue: StoredFolder[] = [];

    const addEntry = (entry: McpEntry, parentId: string): void => {
      if (entry.dir === true) {
        if (folderMap.has(entry.id)) return;
        const folder: StoredFolder = { id: entry.id, name: entry.name, parentId };
        folderMap.set(entry.id, folder);
        queue.push(folder);
      } else {
        if (noteMap.has(entry.id)) return;
        noteMap.set(entry.id, {
          id: entry.id,
          name: entry.name,
          parentId,
          version: entry.version
        });
      }
    };

    for (const entry of rootEntries) {
      addEntry(entry, rootId);
    }

    let processedFolders = 0;
    while (queue.length > 0) {
      if (this.isStale(seq, signal)) throw new McpCancelledError('cancelled');
      const folder = queue.shift()!;
      const entries = await this.listAllEntries(client, folder.id, signal);
      if (this.isStale(seq, signal)) throw new McpCancelledError('cancelled');
      for (const entry of entries) {
        addEntry(entry, folder.id);
      }
      processedFolders += 1;
      this.updateProgress(seq, { foldersScanned: processedFolders });
    }

    const folders = [...folderMap.values()];
    this.updateProgress(seq, { foldersScanned: folders.length, foldersTotal: folders.length });
    return {
      rootId,
      folders,
      rawNotes: [...noteMap.values()]
    };
  }

  private async listAllEntries(client: McpReader, parentId: string, signal: AbortSignal): Promise<McpEntry[]> {
    const seen = new Set<string>();
    const out: McpEntry[] = [];
    let lastId: string | undefined;
    let totalCount: number | undefined;

    for (let page = 0; page < MAX_PAGES_PER_FOLDER; page++) {
      if (signal.aborted) throw new McpCancelledError('cancelled');
      const res: ListNotesResult = await client.listNotes(parentId, lastId);
      if (typeof res.totalCount === 'number') totalCount = res.totalCount;

      let added = 0;
      for (const entry of res.entries) {
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        out.push(entry);
        added += 1;
      }
      if (res.entries.length === 0 || added === 0) break;
      if (totalCount !== undefined && out.length >= totalCount) break;

      const lastEntry = res.entries[res.entries.length - 1];
      if (!lastEntry || lastEntry.id === lastId) break;
      lastId = lastEntry.id;
    }
    return out;
  }

  private async buildSnapshot(
    client: McpReader,
    tree: TreeScan,
    seq: number,
    signal: AbortSignal
  ): Promise<{ snapshot: Snapshot; readableCount: number }> {
    const oldNotes = new Map<string, StoredNote>((this.snapshot?.notes ?? []).map((n) => [n.id, n]));
    const folderMap = new Map<string, StoredFolder>(tree.folders.map((f) => [f.id, f]));
    const pathMemo = new Map<string, string[]>();

    const folderPathFor = (folderId: string, stack: Set<string> = new Set()): string[] => {
      if (folderId === tree.rootId) return [];
      const cached = pathMemo.get(folderId);
      if (cached) return cached;
      const folder = folderMap.get(folderId);
      if (!folder || stack.has(folderId)) return [];
      stack.add(folderId);
      const parentPath = folderPathFor(folder.parentId, stack);
      stack.delete(folderId);
      const result = [...parentPath, folder.name];
      pathMemo.set(folderId, result);
      return result;
    };

    const parsed = tree.rawNotes.map((raw) => {
      const info = parseNoteName(raw.name);
      return { raw, ...info };
    });
    const readableCount = parsed.filter((p) => p.supported).length;

    this.updateProgress(seq, {
      phase: 'fetching',
      foldersScanned: tree.folders.length,
      foldersTotal: tree.folders.length,
      notesDone: 0,
      notesTotal: readableCount
    });

    let done = 0;
    const notes: StoredNote[] = [];

    for (const item of parsed) {
      if (this.isStale(seq, signal)) throw new McpCancelledError('cancelled');
      const raw = item.raw;
      const folderPath = folderPathFor(raw.parentId);
      let content: string | null = null;
      let contentFetchedAt: string | null = null;
      let lastReadError: string | null = null;
      let lastReadFailedAt: string | null = null;

      if (item.supported) {
        try {
          const result: NoteTextResult = await client.getNoteTextContent(raw.id);
          if (this.isStale(seq, signal)) throw new McpCancelledError('cancelled');
          content = result.content;
          contentFetchedAt = nowIso();
        } catch (err) {
          if (err instanceof McpAuthError || err instanceof McpCancelledError || err instanceof McpFatalError) {
            throw err;
          }
          if (!(err instanceof McpToolError || err instanceof McpJsonRpcError)) {
            throw err;
          }
          const old = oldNotes.get(raw.id);
          const preserve = old && old.supported && old.content !== null;
          content = preserve ? old.content : null;
          contentFetchedAt = preserve ? old.contentFetchedAt : null;
          lastReadError = cleanReason(err.message, '获取笔记内容失败');
          lastReadFailedAt = nowIso();
        }
        done += 1;
        this.updateProgress(seq, { notesDone: done });
      }

      notes.push({
        id: raw.id,
        name: raw.name,
        title: item.title,
        type: item.type,
        ext: item.ext,
        parentId: raw.parentId,
        folderPath,
        supported: item.supported,
        content,
        contentFetchedAt,
        lastReadError,
        lastReadFailedAt,
        version: raw.version
      });
    }

    const failedNotes: FailedNote[] = notes
      .filter((n) => n.lastReadError !== null)
      .map((n) => ({ id: n.id, title: n.title, reason: n.lastReadError as string }));

    const snapshot: Snapshot = {
      schemaVersion: 1,
      syncedAt: nowIso(),
      rootId: tree.rootId,
      folders: tree.folders,
      notes,
      failedNotes
    };
    return { snapshot, readableCount };
  }

  private setFailure(err: unknown): void {
    const at = nowIso();
    let state: SyncState = 'error';
    let code: SyncErrorCode = 'sync_failed';
    let message = '同步失败';
    if (err instanceof McpAuthError) {
      state = 'key_invalid';
      code = 'key_invalid';
      message = 'API Key 已失效（401 / 10002）';
    } else if (err instanceof McpFatalError) {
      code = err.code;
      message = err.code === 'offline' ? cleanReason(err.message, '无法连接云端') : cleanReason(err.message, '同步失败');
    } else if (err instanceof McpToolError || err instanceof McpJsonRpcError) {
      message = cleanReason(err.message, '同步失败');
    }
    this.syncStatus = {
      ...this.syncStatus,
      state,
      phase: null,
      finishedAt: at,
      reconnectAttempt: 0,
      error: { code, message, at }
    };
  }
}

export type { SyncPhase, NoteType };
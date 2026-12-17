import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { LibraryDTO, NoteType } from '../../shared/types';
import { unsupportedReason } from '../../shared/types';

export interface StoredFolder {
  id: string;
  name: string;
  parentId: string;
}

export interface StoredNote {
  id: string;
  name: string;
  title: string;
  type: NoteType;
  ext: string;
  parentId: string;
  folderPath: string[];
  supported: boolean;
  content: string | null;
  contentFetchedAt: string | null;
  lastReadError: string | null;
  lastReadFailedAt: string | null;
  version?: number;
}

export interface FailedNote {
  id: string;
  title: string;
  reason: string;
}

export interface Snapshot {
  schemaVersion: 1;
  syncedAt: string;
  rootId: string;
  folders: StoredFolder[];
  notes: StoredNote[];
  failedNotes: FailedNote[];
}

export function defaultDataDir(): string {
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(base, 'youdao-local-reader');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function validateSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value)) return false;
  if (value.schemaVersion !== 1) return false;
  if (typeof value.syncedAt !== 'string' || typeof value.rootId !== 'string') return false;
  if (!Array.isArray(value.folders) || !Array.isArray(value.notes)) return false;
  for (const f of value.folders) {
    if (!isRecord(f) || typeof f.id !== 'string' || typeof f.name !== 'string' || typeof f.parentId !== 'string') return false;
  }
  for (const n of value.notes) {
    if (!isRecord(n)) return false;
    if (typeof n.id !== 'string' || typeof n.name !== 'string' || typeof n.title !== 'string') return false;
    if (typeof n.type !== 'string' || typeof n.parentId !== 'string' || typeof n.supported !== 'boolean') return false;
    if (!Array.isArray(n.folderPath) || !n.folderPath.every((p) => typeof p === 'string')) return false;
    if (n.content !== null && typeof n.content !== 'string') return false;
    if (n.contentFetchedAt !== null && typeof n.contentFetchedAt !== 'string') return false;
    if (n.lastReadError !== null && typeof n.lastReadError !== 'string') return false;
    if (n.lastReadFailedAt !== null && typeof n.lastReadFailedAt !== 'string') return false;
  }
  return true;
}

export function buildLibrary(snapshot: Snapshot): LibraryDTO {
  const notes = snapshot.notes.map((note) => ({
    id: note.id,
    name: note.name,
    title: note.title,
    type: note.type,
    ext: note.ext,
    parentId: note.parentId,
    folderPath: note.folderPath,
    supported: note.supported,
    content: note.content,
    contentFetchedAt: note.contentFetchedAt,
    lastReadError: note.lastReadError,
    lastReadFailedAt: note.lastReadFailedAt,
    readFailed: note.lastReadError !== null,
    unsupportedReason: unsupportedReason(note.type, note.ext)
  }));
  const readableNotes = notes.filter((n) => n.supported).length;
  const unsupportedNotes = notes.length - readableNotes;
  const failedNotes = notes.filter((n) => n.readFailed).length;
  return {
    syncedAt: snapshot.syncedAt,
    rootId: snapshot.rootId,
    counts: {
      notes: notes.length,
      folders: snapshot.folders.length,
      readableNotes,
      unsupportedNotes,
      failedNotes
    },
    folders: snapshot.folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    notes
  };
}

export class SnapshotStore {
  readonly dataDir: string;
  readonly snapshotPath: string;

  constructor(dataDir: string = defaultDataDir()) {
    this.dataDir = dataDir;
    this.snapshotPath = path.join(dataDir, 'snapshot.json');
  }

  async load(): Promise<Snapshot | null> {
    let text: string;
    try {
      text = await fs.readFile(this.snapshotPath, 'utf8');
    } catch (err: any) {
      if (err?.code === 'ENOENT') return null;
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(text);
      if (!validateSnapshot(parsed)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async save(snapshot: Snapshot): Promise<{ sizeBytes: number }> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const payload = JSON.stringify(snapshot);
    const tempPath = path.join(this.dataDir, `snapshot.json.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    let handle: fs.FileHandle | null = null;
    try {
      handle = await fs.open(tempPath, 'w');
      await handle.writeFile(payload, 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.rename(tempPath, this.snapshotPath);
    } catch (err) {
      if (handle) {
        try { await handle.close(); } catch { /* ignore */ }
      }
      try { await fs.unlink(tempPath); } catch { /* ignore */ }
      throw err;
    }
    const stat = await fs.stat(this.snapshotPath);
    return { sizeBytes: stat.size };
  }

  async clear(): Promise<void> {
    let names: string[] = [];
    try {
      names = await fs.readdir(this.dataDir);
    } catch (err: any) {
      if (err?.code === 'ENOENT') return;
      throw err;
    }
    await Promise.all(
      names
        .filter((name) => name === 'snapshot.json' || name.startsWith('snapshot.json.tmp-'))
        .map(async (name) => {
          try {
            await fs.unlink(path.join(this.dataDir, name));
          } catch (err: any) {
            if (err?.code !== 'ENOENT') throw err;
          }
        })
    );
  }

  async sizeBytes(): Promise<number> {
    let names: string[] = [];
    try {
      names = await fs.readdir(this.dataDir);
    } catch (err: any) {
      if (err?.code === 'ENOENT') return 0;
      throw err;
    }
    let total = 0;
    for (const name of names) {
      try {
        const stat = await fs.stat(path.join(this.dataDir, name));
        if (stat.isFile()) total += stat.size;
      } catch {
        // ignore disappearing temp files
      }
    }
    return total;
  }
}

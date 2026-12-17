import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildLibrary, SnapshotStore } from './snapshot';
import type { Snapshot, StoredNote } from './snapshot';

function makeNote(partial: Partial<StoredNote> & Pick<StoredNote, 'id' | 'name' | 'title' | 'type' | 'parentId'>): StoredNote {
  const supported = partial.type === 'md' || partial.type === 'note';
  const note: StoredNote = {
    id: partial.id,
    name: partial.name,
    title: partial.title,
    type: partial.type,
    ext: partial.ext ?? '.' + partial.type,
    parentId: partial.parentId,
    folderPath: partial.folderPath ?? [],
    supported: partial.supported ?? supported,
    content: partial.content ?? null,
    contentFetchedAt: partial.contentFetchedAt ?? null,
    lastReadError: partial.lastReadError ?? null,
    lastReadFailedAt: partial.lastReadFailedAt ?? null
  };
  if (partial.version !== undefined) note.version = partial.version;
  return note;
}

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  const notes: StoredNote[] = [
    makeNote({ id: 'a', name: 'A.md', title: 'A', type: 'md', parentId: 'ROOT', content: 'alpha', contentFetchedAt: '2026-12-17T00:00:00.000Z' }),
    makeNote({ id: 'b', name: 'B.lxtable', title: 'B', type: 'lxtable', parentId: 'F1', folderPath: ['前端'] }),
    makeNote({ id: 'c', name: 'C.note', title: 'C', type: 'note', parentId: 'F1', folderPath: ['前端'], content: 'old', contentFetchedAt: '2026-12-17T00:00:00.000Z', lastReadError: '获取笔记内容失败', lastReadFailedAt: '2026-12-17T01:00:00.000Z' })
  ];
  return {
    schemaVersion: 1,
    syncedAt: '2026-12-17T01:00:00.000Z',
    rootId: 'ROOT',
    folders: [{ id: 'F1', name: '前端', parentId: 'ROOT' }],
    notes,
    failedNotes: [{ id: 'c', title: 'C', reason: '获取笔记内容失败' }],
    ...overrides
  };
}

async function tempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'ylr-snapshot-'));
}

test('SnapshotStore loads null for missing or corrupt snapshots', async () => {
  const dir = await tempDir();
  try {
    const store = new SnapshotStore(dir);
    assert.equal(await store.load(), null);
    await store.save(makeSnapshot());
    await fs.writeFile(store.snapshotPath, '{not-json', 'utf8');
    assert.equal(await store.load(), null);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('SnapshotStore atomically replaces an existing snapshot and reports size', async () => {
  const dir = await tempDir();
  try {
    const store = new SnapshotStore(dir);
    const first = makeSnapshot();
    const saved1 = await store.save(first);
    assert.ok(saved1.sizeBytes > 0);
    assert.deepEqual(await store.load(), first);

    const second = makeSnapshot({
      syncedAt: '2026-12-17T02:00:00.000Z',
      notes: [makeNote({ id: 'new', name: 'New.md', title: 'New', type: 'md', parentId: 'ROOT', content: 'new body' })],
      failedNotes: []
    });
    const saved2 = await store.save(second);
    assert.ok(saved2.sizeBytes > 0);
    const loaded = await store.load();
    assert.equal(loaded?.syncedAt, second.syncedAt);
    assert.deepEqual(loaded?.notes.map((n) => n.id), ['new']);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('SnapshotStore.clear removes snapshot and reports zero size; temp files are cleaned', async () => {
  const dir = await tempDir();
  try {
    const store = new SnapshotStore(dir);
    await store.save(makeSnapshot());
    assert.ok((await store.sizeBytes()) > 0);
    await fs.writeFile(path.join(dir, 'snapshot.json.tmp-leftover'), 'x', 'utf8');
    await store.clear();
    assert.equal(await store.load(), null);
    assert.equal(await store.sizeBytes(), 0);
    const remaining = await fs.readdir(dir);
    assert.deepEqual(remaining, []);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('buildLibrary derives counts, paths, unsupported reasons and read failures', () => {
  const lib = buildLibrary(makeSnapshot());
  assert.equal(lib.rootId, 'ROOT');
  assert.equal(lib.counts.notes, 3);
  assert.equal(lib.counts.folders, 1);
  assert.equal(lib.counts.readableNotes, 2);
  assert.equal(lib.counts.unsupportedNotes, 1);
  assert.equal(lib.counts.failedNotes, 1);
  const noteA = lib.notes.find((n) => n.id === 'a')!;
  assert.equal(noteA.readFailed, false);
  assert.deepEqual(noteA.folderPath, []);
  const noteB = lib.notes.find((n) => n.id === 'b')!;
  assert.equal(noteB.readFailed, false);
  assert.match(noteB.unsupportedReason ?? '', /协同表格/);
  assert.deepEqual(noteB.folderPath, ['前端']);
  const noteC = lib.notes.find((n) => n.id === 'c')!;
  assert.equal(noteC.readFailed, true);
  assert.equal(noteC.content, 'old');
  assert.equal(noteC.lastReadError, '获取笔记内容失败');
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ApiError } from './apiError';
import { ReaderService } from './readerService';
import { SnapshotStore } from './snapshot';
import { authError, fakeFactory, FakeCredentialStore, makeWorld, offlineError } from './testHelpers';
import type { FakeWorld } from './testHelpers';

interface Ctx {
  dir: string;
  store: SnapshotStore;
  creds: FakeCredentialStore;
  world: FakeWorld;
  service: ReaderService;
  cleanup: () => Promise<void>;
}

async function setup(options: { key?: string | null; world?: FakeWorld; init?: boolean } = {}): Promise<Ctx> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ylr-service-'));
  const store = new SnapshotStore(dir);
  const creds = new FakeCredentialStore(options.key === undefined ? 'test-key' : options.key);
  const world = options.world ?? makeWorld();
  const service = new ReaderService({ store, credentials: creds, createClient: fakeFactory(world) });
  if (options.init !== false) {
    await service.init();
  }
  return {
    dir,
    store,
    creds,
    world,
    service,
    cleanup: async () => {
      await service.shutdown();
      await fs.rm(dir, { recursive: true, force: true });
    }
  };
}

test('first sync enumerates paginated tree, fetches only readable bodies, and writes snapshot', async () => {
  const ctx = await setup();
  try {
    await ctx.service.waitForSync();
    const status = ctx.service.getStatus();
    assert.equal(status.keyConfigured, true);
    assert.equal(status.snapshot.exists, true);
    assert.equal(status.snapshot.noteCount, 7);
    assert.equal(status.snapshot.folderCount, 3);
    assert.equal(status.snapshot.readableCount, 5);
    assert.equal(status.snapshot.unsupportedCount, 2);
    assert.equal(status.snapshot.failedCount, 0);
    assert.ok(status.snapshot.lastSuccessAt);
    assert.equal(status.sync.state, 'idle');
    assert.equal(status.sync.phase, null);
    assert.equal(status.sync.foldersTotal, 3);
    assert.equal(status.sync.notesTotal, 5);
    assert.equal(status.sync.notesDone, 5);
    assert.equal(status.sync.error, null);

    const lib = ctx.service.getLibrary();
    assert.ok(lib);
    assert.equal(lib.rootId, 'ROOT');
    assert.equal(lib.counts.notes, 7);
    assert.equal(lib.counts.folders, 3);
    assert.equal(lib.counts.readableNotes, 5);
    assert.equal(lib.counts.unsupportedNotes, 2);
    assert.equal(lib.counts.failedNotes, 0);

    const byId = new Map(lib.notes.map((n) => [n.id, n]));
    assert.equal(byId.get('n-root')?.title, '根目录');
    assert.deepEqual(byId.get('n-root')?.folderPath, []);
    assert.deepEqual(byId.get('n-c')?.folderPath, ['前端', 'React']);
    assert.equal(byId.get('n-b')?.content, 'beta\nbody');
    assert.equal(byId.get('n-empty')?.content, '');
    assert.equal(byId.get('n-table')?.supported, false);
    assert.equal(byId.get('n-table')?.content, null);
    assert.match(byId.get('n-table')?.unsupportedReason ?? '', /协同表格/);
    assert.equal(byId.get('n-map')?.supported, false);
    assert.match(byId.get('n-map')?.unsupportedReason ?? '', /脑图/);

    // 分页：根 4 条分两页；f1 4 条分两页；f2 空；sub 2 条；共 6 次 listNotes。
    assert.equal(ctx.world.listCalls, 6);
    // 不支持类型不取正文。
    assert.equal(ctx.world.contentCalls.includes('n-table'), false);
    assert.equal(ctx.world.contentCalls.includes('n-map'), false);
    assert.equal(ctx.world.contentCalls.length, 5);

    // 快照落盘，且可被新实例读取。
    const saved = await ctx.store.load();
    assert.equal(saved?.notes.length, 7);
    const persisted = new ReaderService({
      store: ctx.store,
      credentials: new FakeCredentialStore(null),
      createClient: fakeFactory(ctx.world)
    });
    await persisted.init();
    assert.equal(persisted.getStatus().snapshot.exists, true);
    assert.equal(persisted.getStatus().sync.state, 'idle');
    assert.equal(persisted.getLibrary()?.counts.readableNotes, 5);
    await persisted.shutdown();
  } finally {
    await ctx.cleanup();
  }
});

test('single-note failures preserve old content, keep sync successful, and report failures', async () => {
  const ctx = await setup();
  try {
    await ctx.service.waitForSync();
    const first = ctx.service.getLibrary();
    assert.ok(first);
    const oldA = first.notes.find((n) => n.id === 'n-a');
    const oldC = first.notes.find((n) => n.id === 'n-c');
    assert.ok(oldA && oldC);

    // 删除 n-b；n-a 读取失败（保留旧正文）；n-c 正文更新；新增 n-new 且读取失败。
    ctx.world.items = ctx.world.items.filter((i) => i.id !== 'n-b');
    const a = ctx.world.items.find((i) => i.id === 'n-a');
    if (!a || a.dir) throw new Error('missing n-a');
    a.error = '读取超时';
    const c = ctx.world.items.find((i) => i.id === 'n-c');
    if (!c || c.dir) throw new Error('missing n-c');
    c.content = 'gamma React v2';
    ctx.world.items.push({ id: 'n-new', name: '新笔记.note', parentId: 'sub', dir: false, error: '获取笔记内容失败' });

    const started = ctx.service.startSync();
    assert.equal(started.started, true);
    await ctx.service.waitForSync();

    const status = ctx.service.getStatus();
    assert.equal(status.sync.state, 'idle');
    assert.equal(status.snapshot.exists, true);
    assert.equal(status.snapshot.noteCount, 7);
    assert.equal(status.snapshot.failedCount, 2);
    assert.equal(status.sync.notesTotal, 5);
    assert.equal(status.sync.notesDone, 5);

    const lib = ctx.service.getLibrary();
    assert.ok(lib);
    const byId = new Map(lib.notes.map((n) => [n.id, n]));
    assert.equal(byId.has('n-b'), false);
    const a2 = byId.get('n-a');
    assert.equal(a2?.content, 'alpha body');
    assert.equal(a2?.contentFetchedAt, oldA.contentFetchedAt);
    assert.equal(a2?.lastReadError, '读取超时');
    assert.equal(a2?.readFailed, true);
    const newNote = byId.get('n-new');
    assert.equal(newNote?.content, null);
    assert.equal(newNote?.contentFetchedAt, null);
    assert.equal(newNote?.lastReadError, '获取笔记内容失败');
    assert.equal(newNote?.readFailed, true);
    const c2 = byId.get('n-c');
    assert.equal(c2?.content, 'gamma React v2');
    assert.notEqual(c2?.contentFetchedAt, oldC.contentFetchedAt);

    const saved = await ctx.store.load();
    assert.equal(saved?.failedNotes.length, 2);
    assert.deepEqual(saved?.failedNotes.map((f) => f.id).sort(), ['n-a', 'n-new']);

    // 修复后重新同步：失败标记清除，失败清单清空。
    a.error = undefined;
    const n = ctx.world.items.find((i) => i.id === 'n-new');
    if (!n || n.dir) throw new Error('missing n-new');
    n.error = undefined;
    n.content = 'now readable';
    ctx.world.items.push({ id: 'n-b', name: 'B.note', parentId: 'f1', dir: false, content: 'back again' });
    ctx.service.startSync();
    await ctx.service.waitForSync();
    const status2 = ctx.service.getStatus();
    assert.equal(status2.snapshot.failedCount, 0);
    assert.equal(status2.sync.state, 'idle');
    const lib2 = ctx.service.getLibrary();
    assert.equal(lib2?.counts.failedNotes, 0);
    assert.equal(lib2?.notes.find((n2) => n2.id === 'n-new')?.content, 'now readable');
  } finally {
    await ctx.cleanup();
  }
});

test('401/10002 auth failure pauses sync, marks key_invalid, and retains local snapshot', async () => {
  const ctx = await setup();
  try {
    await ctx.service.waitForSync();
    const before = ctx.service.getStatus();
    assert.ok(before.snapshot.lastSuccessAt);

    ctx.world.connectError = authError();
    ctx.service.startSync();
    await ctx.service.waitForSync();

    const after = ctx.service.getStatus();
    assert.equal(after.sync.state, 'key_invalid');
    assert.equal(after.sync.error?.code, 'key_invalid');
    assert.equal(after.snapshot.exists, true);
    assert.equal(after.snapshot.lastSuccessAt, before.snapshot.lastSuccessAt);
    assert.equal(ctx.service.getLibrary()?.counts.notes, 7);

    // 恢复后手动重试可回到 idle。
    ctx.world.connectError = null;
    ctx.service.startSync();
    await ctx.service.waitForSync();
    assert.equal(ctx.service.getStatus().sync.state, 'idle');
    assert.equal(ctx.service.getStatus().sync.error, null);
  } finally {
    await ctx.cleanup();
  }
});

test('offline failure sets error/offline and retains snapshot', async () => {
  const ctx = await setup();
  try {
    await ctx.service.waitForSync();
    ctx.world.connectError = offlineError();
    ctx.service.startSync();
    await ctx.service.waitForSync();
    const status = ctx.service.getStatus();
    assert.equal(status.sync.state, 'error');
    assert.equal(status.sync.error?.code, 'offline');
    assert.equal(status.snapshot.exists, true);
    assert.equal(ctx.service.getLibrary()?.counts.readableNotes, 5);
  } finally {
    await ctx.cleanup();
  }
});

test('first sync failure with no snapshot is reported and can be retried', async () => {
  const world = makeWorld();
  world.connectError = offlineError();
  const ctx = await setup({ world });
  try {
    await ctx.service.waitForSync();
    const failed = ctx.service.getStatus();
    assert.equal(failed.snapshot.exists, false);
    assert.equal(failed.sync.state, 'error');
    assert.equal(failed.sync.error?.code, 'offline');

    world.connectError = null;
    ctx.service.startSync();
    await ctx.service.waitForSync();
    const ok = ctx.service.getStatus();
    assert.equal(ok.snapshot.exists, true);
    assert.equal(ok.sync.state, 'idle');
  } finally {
    await ctx.cleanup();
  }
});

test('clearCache removes local snapshot, keeps key, and auto re-syncs; failure shows offline', async () => {
  const ctx = await setup();
  try {
    await ctx.service.waitForSync();
    assert.equal(ctx.service.getStatus().snapshot.exists, true);

    ctx.world.connectError = offlineError();
    const status = await ctx.service.clearCache();
    await ctx.service.waitForSync();
    assert.equal(status.keyConfigured, true);
    assert.equal(ctx.creds.value, 'test-key');
    const after = ctx.service.getStatus();
    assert.equal(after.snapshot.exists, false);
    assert.equal(after.sync.state, 'error');
    assert.equal(after.sync.error?.code, 'offline');
    assert.equal(ctx.service.getLibrary(), null);
    assert.equal(await ctx.store.load(), null);

    ctx.world.connectError = null;
    ctx.service.startSync();
    await ctx.service.waitForSync();
    assert.equal(ctx.service.getStatus().snapshot.exists, true);
    assert.equal(ctx.service.getStatus().sync.state, 'idle');
  } finally {
    await ctx.cleanup();
  }
});

test('saveApiKey validates before storing; invalid key is rejected and valid key saves and syncs', async () => {
  const ctx = await setup({ key: null });
  try {
    assert.equal(ctx.service.getStatus().keyConfigured, false);
    assert.equal(ctx.service.getStatus().snapshot.exists, false);

    ctx.world.invalidKeys.add('bad-key');
    await assert.rejects(
      () => ctx.service.saveApiKey('bad-key'),
      (err: unknown) => err instanceof ApiError && err.code === 'invalid_key' && err.statusCode === 400
    );
    assert.equal(ctx.creds.value, null);
    assert.equal(ctx.service.getStatus().keyConfigured, false);

    ctx.world.connectError = offlineError();
    await assert.rejects(
      () => ctx.service.saveApiKey('valid-key'),
      (err: unknown) => err instanceof ApiError && err.code === 'cloud_unreachable' && err.statusCode === 503
    );
    assert.equal(ctx.creds.value, null);

    ctx.world.connectError = null;
    const status = await ctx.service.saveApiKey('valid-key');
    assert.equal(status.keyConfigured, true);
    assert.equal(status.sync.state, 'running');
    await ctx.service.waitForSync();
    assert.equal(ctx.creds.value, 'valid-key');
    assert.equal(ctx.service.getStatus().snapshot.exists, true);
    assert.equal(ctx.service.getStatus().sync.state, 'idle');

    await assert.rejects(
      () => ctx.service.saveApiKey('   '),
      (err: unknown) => err instanceof ApiError && err.code === 'invalid_request'
    );
  } finally {
    await ctx.cleanup();
  }
});

test('startSync without a key throws no_key', async () => {
  const ctx = await setup({ key: null });
  try {
    assert.throws(
      () => ctx.service.startSync(),
      (err: unknown) => err instanceof ApiError && err.code === 'no_key' && err.statusCode === 400
    );
  } finally {
    await ctx.cleanup();
  }
});

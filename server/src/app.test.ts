import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from './app';
import { ReaderService } from './readerService';
import { SnapshotStore } from './snapshot';
import { FakeCredentialStore, fakeFactory, makeWorld, offlineError } from './testHelpers';

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ylr-app-'));
  const world = makeWorld();
  const creds = new FakeCredentialStore(null);
  const service = new ReaderService({
    store: new SnapshotStore(dir),
    credentials: creds,
    createClient: fakeFactory(world)
  });
  await service.init();
  const app = await buildApp(service, { webDist: null });
  const host = { host: '127.0.0.1:4310' };
  const close = async () => {
    await app.close();
    await service.shutdown();
    await fs.rm(dir, { recursive: true, force: true });
  };
  return { app, service, world, creds, host, close };
}

test('rejects non-loopback Host and cross-origin requests, allows same-origin 127.0.0.1', async () => {
  const ctx = await setup();
  try {
    const badHost = await ctx.app.inject({ method: 'GET', url: '/api/status', headers: { host: 'evil.example' } });
    assert.equal(badHost.statusCode, 403);
    assert.equal(badHost.json().error.code, 'forbidden');

    const badOrigin = await ctx.app.inject({
      method: 'GET',
      url: '/api/status',
      headers: { ...ctx.host, origin: 'http://evil.example' }
    });
    assert.equal(badOrigin.statusCode, 403);

    const ok = await ctx.app.inject({
      method: 'GET',
      url: '/api/status',
      headers: { ...ctx.host, origin: 'http://127.0.0.1:5173' }
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.headers['access-control-allow-origin'], undefined);
  } finally {
    await ctx.close();
  }
});

test('unconfigured status/library/refresh/cache behavior and API key validation', async () => {
  const ctx = await setup();
  try {
    const health = await ctx.app.inject({ method: 'GET', url: '/api/health', headers: ctx.host });
    assert.equal(health.statusCode, 200);
    assert.deepEqual(health.json(), { ok: true });

    const status = await ctx.app.inject({ method: 'GET', url: '/api/status', headers: ctx.host });
    assert.equal(status.statusCode, 200);
    assert.equal(status.json().keyConfigured, false);
    assert.equal(status.json().snapshot.exists, false);
    assert.equal(status.json().sync.state, 'idle');

    const lib = await ctx.app.inject({ method: 'GET', url: '/api/library', headers: ctx.host });
    assert.equal(lib.statusCode, 404);
    assert.equal(lib.json().error.code, 'no_snapshot');

    const sync = await ctx.app.inject({ method: 'POST', url: '/api/sync', headers: ctx.host });
    assert.equal(sync.statusCode, 400);
    assert.equal(sync.json().error.code, 'no_key');

    const badJson = await ctx.app.inject({
      method: 'PUT',
      url: '/api/credentials',
      headers: { ...ctx.host, 'content-type': 'application/json' },
      payload: '{bad'
    });
    assert.equal(badJson.statusCode, 400);
    assert.equal(badJson.json().error.code, 'invalid_request');

    const missing = await ctx.app.inject({ method: 'PUT', url: '/api/credentials', headers: ctx.host, payload: {} });
    assert.equal(missing.statusCode, 400);
    assert.equal(missing.json().error.code, 'invalid_request');

    ctx.world.invalidKeys.add('bad-key');
    const invalid = await ctx.app.inject({
      method: 'PUT',
      url: '/api/credentials',
      headers: ctx.host,
      payload: { apiKey: 'bad-key' }
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().error.code, 'invalid_key');
    assert.equal(ctx.creds.value, null);

    ctx.world.connectError = null;
    const valid = await ctx.app.inject({
      method: 'PUT',
      url: '/api/credentials',
      headers: ctx.host,
      payload: { apiKey: 'valid-key' }
    });
    assert.equal(valid.statusCode, 200);
    assert.equal(valid.json().ok, true);
    assert.equal(valid.json().status.keyConfigured, true);
    assert.equal(JSON.stringify(valid.json()).includes('valid-key'), false, '响应不得回显 Key');
    await ctx.service.waitForSync();

    const after = await ctx.app.inject({ method: 'GET', url: '/api/status', headers: ctx.host });
    assert.equal(after.json().snapshot.exists, true);
    assert.equal(after.json().snapshot.noteCount, 7);
    assert.equal(after.json().sync.state, 'idle');

    const library = await ctx.app.inject({ method: 'GET', url: '/api/library', headers: ctx.host });
    assert.equal(library.statusCode, 200);
    assert.equal(library.json().counts.readableNotes, 5);
    assert.equal(JSON.stringify(library.json()).includes('valid-key'), false);
    assert.equal(library.headers['cache-control'], 'no-store');

    // 手动刷新：不修改本地缓存，仅重新同步。
    const refresh = await ctx.app.inject({ method: 'POST', url: '/api/sync', headers: ctx.host });
    assert.equal(refresh.statusCode, 200);
    assert.equal(refresh.json().ok, true);
    await ctx.service.waitForSync();

    // 清空缓存：若随后连接失败，快照为空/错态，但 Key 保留。
    ctx.world.connectError = offlineError();
    const clear = await ctx.app.inject({ method: 'DELETE', url: '/api/cache', headers: ctx.host });
    assert.equal(clear.statusCode, 200);
    await ctx.service.waitForSync();
    assert.equal(ctx.creds.value, 'valid-key');
    const cleared = await ctx.app.inject({ method: 'GET', url: '/api/status', headers: ctx.host });
    assert.equal(cleared.json().snapshot.exists, false);
    assert.equal(cleared.json().sync.error.code, 'offline');
  } finally {
    await ctx.close();
  }
});
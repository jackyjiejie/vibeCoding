import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { ReaderService } from './readerService';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../../web/dist');
const hasWebDist = existsSync(path.join(webDist, 'index.html'));
const PORT = 4310;

async function main(): Promise<void> {
  const service = new ReaderService();
  await service.init();
  const app = await buildApp(service, { webDist });

  const shutdown = async (): Promise<void> => {
    try {
      await app.close();
    } catch {
      // ignore
    }
    try {
      await service.shutdown();
    } catch {
      // ignore
    }
    process.exit(0);
  };
  process.once('SIGINT', () => { void shutdown(); });
  process.once('SIGTERM', () => { void shutdown(); });

  try {
    await app.listen({ host: '127.0.0.1', port: PORT });
  } catch (err: any) {
    console.error('无法启动本地服务：' + (err?.message ?? '未知错误'));
    process.exit(1);
  }
  console.log(`有道云笔记 · 本地只读服务已启动：http://127.0.0.1:${PORT}`);
  if (hasWebDist) {
    console.log(`页面地址：http://127.0.0.1:${PORT}`);
  } else {
    console.log('开发模式请打开前端：http://127.0.0.1:5173');
  }
}

void main();
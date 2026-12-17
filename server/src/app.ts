import { existsSync } from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { ApiError } from './apiError';
import type { ReaderService } from './readerService';
import type { ApiErrorBody, OkStatusDTO, StatusDTO } from '../../shared/types';

export interface BuildAppOptions {
  webDist?: string | null;
}

function errorBody(code: string, message: string): ApiErrorBody {
  return { error: { code, message } };
}

export async function buildApp(service: ReaderService, options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    bodyLimit: 16 * 1024
  });

  // 仅允许本机 127.0.0.1 页面访问；Host 校验防 DNS rebinding，Origin 校验防跨站请求。
  app.addHook('onRequest', async (request) => {
    const host = typeof request.headers.host === 'string' ? request.headers.host : '';
    if (!/^(127\.0\.0\.1|localhost)(?::\d+)?$/.test(host)) {
      throw new ApiError(403, 'forbidden', '只允许从本机 127.0.0.1 访问');
    }
    const origin = request.headers.origin;
    if (typeof origin === 'string' && origin !== '' && !/^http:\/\/(127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin)) {
      throw new ApiError(403, 'forbidden', '只允许同源页面访问');
    }
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    if (request.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) {
      reply.code(error.statusCode).send(errorBody(error.code, error.message));
      return;
    }
    const err = error as any;
    if (err?.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
      reply.code(400).send(errorBody('invalid_request', '请求体不是合法的 JSON'));
      return;
    }
    if (err?.statusCode === 413) {
      reply.code(413).send(errorBody('payload_too_large', '请求体过大'));
      return;
    }
    reply.code(500).send(errorBody('internal_error', '服务器内部错误'));
  });

  app.get('/api/health', async () => ({ ok: true }));

  app.get('/api/status', async (): Promise<StatusDTO> => service.getStatus());

  app.get('/api/library', async (request, reply) => {
    const library = service.getLibrary();
    if (!library) {
      throw new ApiError(404, 'no_snapshot', '本地暂无已同步快照');
    }
    return library;
  });

  app.put('/api/credentials', async (request): Promise<OkStatusDTO> => {
    const body = request.body as any;
    const apiKey = body && typeof body === 'object' ? body.apiKey : undefined;
    if (typeof apiKey !== 'string') {
      throw new ApiError(400, 'invalid_request', '请输入 API Key');
    }
    const status = await service.saveApiKey(apiKey);
    return { ok: true, status };
  });

  app.post('/api/sync', async (): Promise<{ ok: true; started: boolean; status: StatusDTO }> => {
    const result = service.startSync();
    return { ok: true, started: result.started, status: result.status };
  });

  app.delete('/api/cache', async (): Promise<OkStatusDTO> => {
    const status = await service.clearCache();
    return { ok: true, status };
  });

  // 生产构建存在时由本地服务同源托管；开发模式使用 Vite（5173，/api 代理到 4310）。
  const webDist = options.webDist;
  if (webDist && existsSync(path.join(webDist, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
      index: 'index.html'
    });
  } else {
    app.get('/', async (_request, reply) => {
      reply.code(503).send({
        error: {
          code: 'web_not_built',
          message: '前端尚未构建：开发请访问 http://127.0.0.1:5173（npm run dev），或先执行 npm run build 再 npm start'
        }
      });
    });
  }

  return app;
}
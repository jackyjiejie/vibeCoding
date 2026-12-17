import type { ApiErrorBody, LibraryDTO, OkStatusDTO, StatusDTO } from '../../shared/types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** 把未知异常转成可以展示给用户的短句（不包含任何凭据）。 */
export function errorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 15_000 } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    let payload: string | undefined;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    let response: Response;
    try {
      response = await fetch(path, {
        method,
        headers,
        body: payload,
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
      });
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(0, 'timeout', '请求超时，请稍后重试');
      }
      throw new ApiError(0, 'network', '无法连接本地服务，请确认本地服务正在运行');
    }
    let text = '';
    try {
      text = await response.text();
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(0, 'timeout', '请求超时，请稍后重试');
      }
      throw new ApiError(0, 'network', '读取响应失败，请稍后重试');
    }
    let data: unknown = null;
    if (text.length > 0) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      const parsed = data as Partial<ApiErrorBody> | null;
      const code = typeof parsed?.error?.code === 'string' ? parsed.error.code : `http_${response.status}`;
      const message =
        typeof parsed?.error?.message === 'string' && parsed.error.message.length > 0
          ? parsed.error.message
          : `请求失败（HTTP ${response.status}）`;
      throw new ApiError(response.status, code, message);
    }
    if (data === null) {
      throw new ApiError(response.status, 'invalid_response', '本地服务返回了无法识别的内容');
    }
    return data as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface SyncStartDTO {
  ok: true;
  started: boolean;
  status: StatusDTO;
}

/**
 * 浏览器只访问本地服务的这些端点：
 * - GET  /api/status
 * - GET  /api/library
 * - PUT  /api/credentials
 * - POST /api/sync
 * - DELETE /api/cache
 * Key 只随 PUT 请求体提交给本地服务，不进入任何浏览器存储或日志。
 */
export const api = {
  getStatus(): Promise<StatusDTO> {
    return request<StatusDTO>('/api/status', { timeoutMs: 10_000 });
  },
  getLibrary(): Promise<LibraryDTO> {
    return request<LibraryDTO>('/api/library', { timeoutMs: 15_000 });
  },
  saveKey(apiKey: string): Promise<OkStatusDTO> {
    // 服务端校验 Key 最长约 45s，客户端留出余量。
    return request<OkStatusDTO>('/api/credentials', {
      method: 'PUT',
      body: { apiKey },
      timeoutMs: 60_000
    });
  },
  startSync(): Promise<SyncStartDTO> {
    return request<SyncStartDTO>('/api/sync', { method: 'POST', timeoutMs: 20_000 });
  },
  clearCache(): Promise<OkStatusDTO> {
    return request<OkStatusDTO>('/api/cache', { method: 'DELETE', timeoutMs: 30_000 });
  }
};

export type McpRetryKind = 'sse_closed' | 'network' | 'timeout' | 'http_retryable';

export class McpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class McpAuthError extends McpError {}

export class McpCancelledError extends McpError {}

export class McpRetryableError extends McpError {
  readonly kind: McpRetryKind;
  constructor(kind: McpRetryKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

export class McpFatalError extends McpError {
  readonly code: 'offline' | 'sync_failed';
  constructor(code: 'offline' | 'sync_failed', message: string) {
    super(message);
    this.code = code;
  }
}

export class McpToolError extends McpError {
  readonly tool: string;
  constructor(tool: string, message: string) {
    super(message);
    this.tool = tool;
  }
}

export class McpJsonRpcError extends McpError {
  constructor(message: string) {
    super(message);
  }
}

export interface McpEntry {
  id: string;
  name: string;
  version?: number;
  parentId?: string;
  dir?: boolean;
}

export interface ListNotesResult {
  entries: McpEntry[];
  totalCount?: number;
}

export interface NoteTextResult {
  content: string;
  fileId?: string;
  title?: string;
  raw?: boolean;
}

export interface McpReader {
  connect(): Promise<void>;
  close(): Promise<void>;
  listNotes(parentId: string, lastId?: string): Promise<ListNotesResult>;
  getNoteTextContent(fileId: string): Promise<NoteTextResult>;
}

export interface McpClientHooks {
  onReconnect?: (attempt: number, max: number) => void;
  onReconnected?: () => void;
}

export interface McpClientOptions {
  apiKey: string;
  signal?: AbortSignal;
  endpoint?: string;
  hooks?: McpClientHooks;
  /** 仅测试用：覆盖重试/连接等待时长。 */
  timings?: Partial<{
    requestTimeoutMs: number;
    connectTimeoutMs: number;
    postTimeoutMs: number;
    retryDelaysMs: [number, number];
  }>;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (reason: unknown) => void;
}

const DEFAULT_ENDPOINT = 'https://open.mail.163.com/api/ynote/mcp/sse';
const PROTOCOL_VERSION = '2024-11-05';
const READ_TOOLS = new Set(['listNotes', 'getNoteTextContent']);
const DEFAULT_TIMINGS = {
  requestTimeoutMs: 30_000,
  connectTimeoutMs: 20_000,
  postTimeoutMs: 20_000,
  retryDelaysMs: [1_000, 4_000] as [number, number]
};

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new McpCancelledError('cancelled'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new McpCancelledError('cancelled'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isAbortError(err: unknown): boolean {
  return !!err && typeof err === 'object' && 'name' in err && ((err as any).name === 'AbortError' || (err as any).name === 'TimeoutError');
}

function parseAuthFromBody(status: number, text: string): McpAuthError | null {
  if (status === 401) return new McpAuthError('API Key 无效或已失效（401）');
  try {
    const parsed = JSON.parse(text);
    if (parsed?.error === 10002 || parsed?.error?.code === 10002 || parsed?.code === 10002) {
      return new McpAuthError('API Key 无效或已失效（10002）');
    }
  } catch {
    // ignore non-JSON
  }
  return null;
}

/**
 * 有道云笔记官方 MCP 的只读客户端（SSE 传输）。
 * 仅允许调用 listNotes / getNoteTextContent；握手只做 initialize + notifications/initialized。
 * 只读、有限重试（请求重试 2 次，SSE 重连最多 3 次），不记录凭据或正文。
 */
export class McpReadOnlyClient implements McpReader {
  private readonly apiKey: string;
  private readonly externallyAborted?: AbortSignal;
  private readonly sseUrl: string;
  private readonly hooks: McpClientHooks;
  private readonly timings: typeof DEFAULT_TIMINGS;
  private readonly baseOrigin: string;

  private connected = false;
  private closing = false;
  private endpointUrl: string | null = null;
  private sseAbort: AbortController | null = null;
  private sseReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private pending = new Map<number, PendingRequest>();
  private nextId = 1;
  private reconnectAttemptsUsed = 0;
  private readonly maxReconnectAttempts = 3;
  private externalAbortListener: (() => void) | null = null;
  private endpointResolve: ((value: string) => void) | null = null;
  private endpointReject: ((err: unknown) => void) | null = null;
  private connectionGeneration = 0;

  constructor(options: McpClientOptions) {
    if (!options.apiKey || options.apiKey.trim().length === 0) {
      throw new McpAuthError('API Key 不能为空');
    }
    this.apiKey = options.apiKey.trim();
    this.externallyAborted = options.signal;
    this.sseUrl = options.endpoint ?? DEFAULT_ENDPOINT;
    this.baseOrigin = new URL(this.sseUrl).origin;
    this.hooks = options.hooks ?? {};
    this.timings = {
      ...DEFAULT_TIMINGS,
      ...(options.timings ?? {}),
      retryDelaysMs: options.timings?.retryDelaysMs ?? DEFAULT_TIMINGS.retryDelaysMs
    };
  }

  async connect(): Promise<void> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
      try {
        await this.openConnection();
        this.reconnectAttemptsUsed = 0;
        return;
      } catch (err) {
        lastError = err;
        this.cleanupConnection();
        if (err instanceof McpAuthError || err instanceof McpCancelledError) throw err;
        if (attempt < 2) {
          await sleep(this.timings.retryDelaysMs[attempt] ?? 4_000, this.externallyAborted);
        }
      }
    }
    if (lastError instanceof McpFatalError) throw lastError;
    if (lastError instanceof McpRetryableError && lastError.kind === 'http_retryable') {
      throw new McpFatalError('sync_failed', lastError.message);
    }
    throw new McpFatalError('offline', '无法连接云端');
  }

  async close(): Promise<void> {
    this.closing = true;
    this.connected = false;
    this.rejectAllPending(new McpCancelledError('closed'));
    this.cleanupConnection();
  }

  async listNotes(parentId: string, lastId?: string): Promise<ListNotesResult> {
    const args: Record<string, string> = { parentId };
    if (lastId) args.lastId = lastId;
    const result = await this.callToolWithRetry('listNotes', args);
    if (result.isError) {
      throw new McpToolError('listNotes', result.text || '读取目录失败');
    }
    let parsed: any;
    try {
      parsed = JSON.parse(result.text);
    } catch {
      throw new McpToolError('listNotes', '读取目录失败：返回格式异常');
    }
    if (!parsed || !Array.isArray(parsed.entries)) {
      throw new McpToolError('listNotes', '读取目录失败：缺少 entries');
    }
    const entries: McpEntry[] = [];
    for (const e of parsed.entries) {
      if (!e || typeof e.id !== 'string' || typeof e.name !== 'string') continue;
      entries.push({
        id: e.id,
        name: e.name,
        version: typeof e.version === 'number' ? e.version : undefined,
        parentId: typeof e.parentId === 'string' ? e.parentId : undefined,
        dir: e.dir === true
      });
    }
    return {
      entries,
      totalCount: typeof parsed.totalCount === 'number' ? parsed.totalCount : undefined
    };
  }

  async getNoteTextContent(fileId: string): Promise<NoteTextResult> {
    const result = await this.callToolWithRetry('getNoteTextContent', { fileId });
    if (result.isError) {
      throw new McpToolError('getNoteTextContent', result.text || '获取笔记内容失败');
    }
    let parsed: any;
    try {
      parsed = JSON.parse(result.text);
    } catch {
      throw new McpToolError('getNoteTextContent', '读取正文失败：返回格式异常');
    }
    if (!parsed || typeof parsed.content !== 'string') {
      throw new McpToolError('getNoteTextContent', '读取正文失败：缺少 content');
    }
    return {
      content: parsed.content,
      fileId: typeof parsed.fileId === 'string' ? parsed.fileId : undefined,
      title: typeof parsed.title === 'string' ? parsed.title : undefined,
      raw: typeof parsed.raw === 'boolean' ? parsed.raw : undefined
    };
  }

  private async callToolWithRetry(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
    if (!READ_TOOLS.has(name)) {
      throw new McpFatalError('sync_failed', `工具 ${name} 不在只读白名单中`);
    }
    let requestRetries = 0;
    while (true) {
      try {
        if (!this.connected || !this.endpointUrl) {
          await this.attemptReconnect();
        }
        return await this.callToolOnce(name, args);
      } catch (err) {
        if (err instanceof McpAuthError || err instanceof McpCancelledError || err instanceof McpToolError || err instanceof McpJsonRpcError || err instanceof McpFatalError) {
          throw err;
        }
        if (!(err instanceof McpRetryableError)) throw err;
        if (requestRetries >= 2) {
          if (err.kind === 'network' || err.kind === 'sse_closed') {
            throw new McpFatalError('offline', '无法连接云端');
          }
          throw new McpFatalError('sync_failed', err.message);
        }
        requestRetries += 1;
        if (err.kind === 'sse_closed' || err.kind === 'network') {
          await this.attemptReconnect();
        } else {
          await sleep(this.timings.retryDelaysMs[requestRetries - 1] ?? 4_000, this.externallyAborted);
        }
      }
    }
  }

  private async callToolOnce(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
    const result = await this.request('tools/call', { name, arguments: args }, this.timings.requestTimeoutMs);
    if (!result || typeof result !== 'object') {
      throw new McpJsonRpcError('MCP 返回为空');
    }
    const isError = result.isError === true;
    let text = '';
    if (Array.isArray(result.content)) {
      const texts = result.content
        .filter((c: any) => c && c.type === 'text' && typeof c.text === 'string')
        .map((c: any) => c.text as string);
      text = texts.join('\n');
    }
    if (typeof text !== 'string') text = '';
    return { isError, text };
  }

  private async request(method: string, params: unknown, timeoutMs: number): Promise<any> {
    if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
    if (!this.endpointUrl || !this.connected) {
      throw new McpRetryableError('sse_closed', 'SSE 连接已断开');
    }
    const id = this.nextId++;
    const payload = { jsonrpc: '2.0', id, method, params };
    const responsePromise = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new McpRetryableError('timeout', '请求超时'));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });
    });
    // SSE 可能在 request() 走到 await 之前关闭；先挂空 catch 标记已处理，后续 await 仍会收到拒绝。
    void responsePromise.catch(() => {});
    try {
      await this.postMessage(payload);
    } catch (err) {
      const pending = this.pending.get(id);
      if (pending) {
        this.pending.delete(id);
        pending.reject(err);
      }
    }
    const message = await responsePromise;
    if (message?.error) {
      const err = message.error;
      const code = err?.code;
      const msg = typeof err?.message === 'string' ? err.message : 'MCP 调用失败';
      if (code === 10002 || /10002/.test(msg)) {
        throw new McpAuthError('API Key 无效或已失效（10002）');
      }
      throw new McpJsonRpcError(msg);
    }
    return message?.result;
  }

  private async postMessage(payload: unknown): Promise<void> {
    if (!this.endpointUrl) throw new McpRetryableError('sse_closed', 'SSE 连接尚未就绪');
    if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
    let res: Response;
    try {
      const signals: AbortSignal[] = [];
      if (this.externallyAborted) signals.push(this.externallyAborted);
      signals.push(AbortSignal.timeout(this.timings.postTimeoutMs));
      res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'x-api-key': this.apiKey
        },
        body: JSON.stringify(payload),
        signal: signals.length > 1 ? AbortSignal.any(signals) : signals[0]
      });
    } catch (err) {
      if (this.externallyAborted?.aborted || isAbortError(err)) {
        if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
        throw new McpRetryableError('timeout', '请求超时');
      }
      throw new McpRetryableError('network', '网络请求失败');
    }
    let text = '';
    try {
      text = await res.text();
    } catch {
      text = '';
    }
    const auth = parseAuthFromBody(res.status, text);
    if (auth) throw auth;
    if (res.status === 429 || res.status >= 500) {
      throw new McpRetryableError('http_retryable', res.status === 429 ? '云端请求过于频繁（429）' : `云端服务异常（${res.status}）`);
    }
    if (!res.ok) {
      // 4xx 非认证错误：可能是协议/参数问题。对读工具通常意味着该篇/该请求失败。
      throw new McpToolError('http', `云端返回 ${res.status}`);
    }
  }

  private async openConnection(): Promise<void> {
    if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
    this.cleanupConnection();
    this.closing = false;
    this.endpointUrl = null;
    this.connected = false;
    const ac = new AbortController();
    this.sseAbort = ac;
    this.externalAbortListener = () => {
      ac.abort();
    };
    this.externallyAborted?.addEventListener('abort', this.externalAbortListener, { once: true });

    let response: Response;
    try {
      const signals: AbortSignal[] = [ac.signal];
      response = await fetch(this.sseUrl, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
          'x-api-key': this.apiKey
        },
        signal: ac.signal
      });
    } catch (err) {
      if (this.externallyAborted?.aborted) {
        this.cleanupConnection();
        throw new McpCancelledError('cancelled');
      }
      this.cleanupConnection();
      throw new McpRetryableError('network', '无法连接云端');
    }

    let bodyText = '';
    if (!response.ok) {
      try {
        bodyText = await response.text();
      } catch {
        bodyText = '';
      }
      const auth = parseAuthFromBody(response.status, bodyText);
      this.cleanupConnection();
      if (auth) throw auth;
      if (response.status === 429 || response.status >= 500) {
        throw new McpRetryableError('http_retryable', response.status === 429 ? '云端请求过于频繁（429）' : `云端服务异常（${response.status}）`);
      }
      throw new McpRetryableError('network', `云端返回 ${response.status}`);
    }
    if (!response.body) {
      this.cleanupConnection();
      throw new McpRetryableError('network', '云端未返回事件流');
    }

    this.connected = true;
    this.sseReader = response.body.getReader();
    const generation = ++this.connectionGeneration;

    const endpointPromise = new Promise<string>((resolve, reject) => {
      this.endpointResolve = resolve;
      this.endpointReject = reject;
    });
    // SSE 可能在 withTimeout 挂上处理函数之前关闭；预先挂一个空 catch 防未处理拒绝。
    void endpointPromise.catch(() => {});

    void this.readSseLoop(this.sseReader, generation);

    let endpointPath: string;
    try {
      endpointPath = await this.withTimeout(endpointPromise, this.timings.connectTimeoutMs, () => {
        throw new McpRetryableError('timeout', '等待 MCP 会话超时');
      });
    } catch (err) {
      this.cleanupConnection();
      if (err instanceof McpRetryableError || err instanceof McpAuthError || err instanceof McpCancelledError) throw err;
      throw new McpRetryableError('timeout', '等待 MCP 会话超时');
    }
    this.endpointUrl = new URL(endpointPath, this.sseUrl).toString();

    // initialize
    const initResult = await this.initRequest();
    if (!initResult) {
      this.cleanupConnection();
      throw new McpRetryableError('network', 'MCP 初始化失败');
    }
    await this.postMessage({ jsonrpc: '2.0', method: 'notifications/initialized' });
    this.connected = true;
  }

  private async initRequest(): Promise<any> {
    const id = this.nextId++;
    const timeoutMs = this.timings.connectTimeoutMs;
    const responsePromise = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) reject(new McpRetryableError('timeout', 'MCP 初始化超时'));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });
    });
    void responsePromise.catch(() => {});
    try {
      await this.postMessage({
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: 'youdao-local-reader', version: '1.0.0' }
        }
      });
    } catch (err) {
      const pending = this.pending.get(id);
      if (pending) {
        this.pending.delete(id);
        pending.reject(err);
      }
    }
    const message = await responsePromise;
    if (message?.error) {
      const err = message.error;
      if (err?.code === 10002 || /10002/.test(String(err?.message ?? ''))) {
        throw new McpAuthError('API Key 无效或已失效（10002）');
      }
      throw new McpRetryableError('network', 'MCP 初始化失败');
    }
    return message?.result;
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => never): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => {
            try {
              onTimeout();
            } catch (err) {
              reject(err);
            }
          }, ms);
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async readSseLoop(reader: ReadableStreamDefaultReader<Uint8Array>, generation: number): Promise<void> {
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
        let boundary: number;
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const raw = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const parsed = parseSseEvent(raw);
          if (!parsed) continue;
          if (parsed.event === 'endpoint') {
            const resolver = this.endpointResolve;
            this.endpointResolve = null;
            this.endpointReject = null;
            resolver?.(parsed.data);
            continue;
          }
          if (!parsed.data) continue;
          let message: any;
          try {
            message = JSON.parse(parsed.data);
          } catch {
            continue;
          }
          if (typeof message.id === 'number') {
            const pending = this.pending.get(message.id);
            if (pending) {
              this.pending.delete(message.id);
              pending.resolve(message);
            }
          }
        }
      }
    } catch {
      // fall through to closed handling
    }
    this.handleConnectionClosed(generation);
  }

  private handleConnectionClosed(generation: number): void {
    if (generation !== this.connectionGeneration) return;
    if (this.closing) return;
    if (this.externallyAborted?.aborted) {
      this.rejectAllPending(new McpCancelledError('cancelled'));
      return;
    }
    this.connected = false;
    this.rejectAllPending(new McpRetryableError('sse_closed', 'SSE 连接已断开'));
    const rejectEndpoint = this.endpointReject;
    this.endpointResolve = null;
    this.endpointReject = null;
    rejectEndpoint?.(new McpRetryableError('sse_closed', 'SSE 连接已断开'));
  }

  private rejectAllPending(err: unknown): void {
    const pending = [...this.pending.values()];
    this.pending.clear();
    for (const p of pending) p.reject(err);
  }

  private async attemptReconnect(): Promise<void> {
    this.cleanupConnection();
    if (this.externallyAborted?.aborted) throw new McpCancelledError('cancelled');
    if (this.reconnectAttemptsUsed >= this.maxReconnectAttempts) {
      throw new McpFatalError('offline', '连接中断，重连失败');
    }
    let lastError: unknown = null;
    while (this.reconnectAttemptsUsed < this.maxReconnectAttempts) {
      this.reconnectAttemptsUsed += 1;
      const attempt = this.reconnectAttemptsUsed;
      this.hooks.onReconnect?.(attempt, this.maxReconnectAttempts);
      try {
        await this.openConnection();
        // 一次断线事件已恢复：后续新的断线事件重新获得最多 3 次重连预算。
        this.reconnectAttemptsUsed = 0;
        this.hooks.onReconnected?.();
        return;
      } catch (err) {
        lastError = err;
        this.cleanupConnection();
        if (err instanceof McpAuthError || err instanceof McpCancelledError) throw err;
        if (this.reconnectAttemptsUsed < this.maxReconnectAttempts) {
          await sleep(this.timings.retryDelaysMs[Math.min(attempt - 1, 1)] ?? 4_000, this.externallyAborted);
        }
      }
    }
    if (lastError instanceof McpFatalError) throw lastError;
    if (lastError instanceof McpAuthError) throw lastError;
    throw new McpFatalError('offline', '连接中断，重连失败');
  }

  private cleanupConnection(): void {
    this.connectionGeneration += 1;
    this.connected = false;
    this.endpointUrl = null;
    if (this.externalAbortListener) {
      this.externallyAborted?.removeEventListener('abort', this.externalAbortListener);
      this.externalAbortListener = null;
    }
    const rejectEndpoint = this.endpointReject;
    this.endpointResolve = null;
    this.endpointReject = null;
    rejectEndpoint?.(new McpCancelledError('closed'));
    try {
      this.sseAbort?.abort();
    } catch {
      // ignore
    }
    const reader = this.sseReader;
    this.sseReader = null;
    this.sseAbort = null;
    if (reader) {
      try {
        void reader.cancel().catch(() => {});
      } catch {
        // ignore
      }
    }
  }
}

function parseSseEvent(raw: string): { event: string; data: string } | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0 && event === 'message') return null;
  return { event, data: dataLines.join('\n') };
}
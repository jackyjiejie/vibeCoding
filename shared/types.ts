export type NoteType = 'md' | 'note' | 'lxtable' | 'mindmap' | 'unknown';

export type TypeFilter = 'all' | 'md' | 'note' | 'unsupported';

export const TYPE_LABELS: Record<NoteType, string> = {
  md: 'Markdown',
  note: '富文本',
  lxtable: '协同表格',
  mindmap: '脑图',
  unknown: '未知类型'
};

export const TYPE_BADGES: Record<NoteType, string> = {
  md: 'MD',
  note: '富文本',
  lxtable: '表格',
  mindmap: '脑图',
  unknown: '未知'
};

export const TYPE_FILTER_LABELS: Record<TypeFilter, string> = {
  all: '全部',
  md: 'Markdown',
  note: '富文本',
  unsupported: '不支持'
};

export function unsupportedReason(type: NoteType, ext: string): string | null {
  if (type === 'lxtable') {
    return '当前接入方式（官方 MCP）不支持读取协同表格（.lxtable）的正文。该笔记仍会出现在目录、笔记列表和搜索结果中。';
  }
  if (type === 'mindmap') {
    return '当前接入方式（官方 MCP）不支持读取脑图（.mindmap）的正文。该笔记仍会出现在目录、笔记列表和搜索结果中。';
  }
  if (type === 'unknown') {
    const suffix = ext || '未知扩展名';
    return `当前接入方式（官方 MCP）不支持读取该类型（${suffix}）的正文。该笔记仍会出现在目录、笔记列表和搜索结果中。`;
  }
  return null;
}

export interface FolderDTO {
  id: string;
  name: string;
  /** "0" 表示根目录；根目录在界面显示为「我的笔记」。 */
  parentId: string;
}

export interface NoteDTO {
  id: string;
  /** 接口返回的原始名称（含扩展名）。 */
  name: string;
  /** 展示标题：已知后缀去掉扩展名；未知后缀保留原名称。 */
  title: string;
  type: NoteType;
  /** 小写扩展名（含点）；无扩展名时为空串。 */
  ext: string;
  parentId: string;
  /** 从根到父目录的文件夹名；根目录直接笔记为空数组。 */
  folderPath: string[];
  supported: boolean;
  /** 本地快照中的正文；不支持类型或从未读取成功时为 null。 */
  content: string | null;
  /** 当前保留正文的读取时间（ISO）；保留旧正文时保留旧时间。 */
  contentFetchedAt: string | null;
  /** 最近一次同步中该篇读取失败的原因；成功/不支持时为 null。 */
  lastReadError: string | null;
  lastReadFailedAt: string | null;
  /** 最近一次同步是否读取失败（等价于 lastReadError !== null）。 */
  readFailed: boolean;
  /** 不支持类型的原因文案；支持类型为 null。 */
  unsupportedReason: string | null;
}

export interface LibraryCounts {
  notes: number;
  folders: number;
  readableNotes: number;
  unsupportedNotes: number;
  failedNotes: number;
}

export interface LibraryDTO {
  /** 上次成功同步时间（ISO）。 */
  syncedAt: string;
  rootId: string;
  counts: LibraryCounts;
  folders: FolderDTO[];
  notes: NoteDTO[];
}

export interface SnapshotSummary {
  exists: boolean;
  lastSuccessAt: string | null;
  noteCount: number;
  folderCount: number;
  readableCount: number;
  unsupportedCount: number;
  failedCount: number;
  sizeBytes: number;
  path: string;
}

export type SyncState = 'idle' | 'running' | 'error' | 'key_invalid';
export type SyncPhase = 'enumerating' | 'fetching' | 'committing';
export type SyncErrorCode = 'key_invalid' | 'offline' | 'sync_failed';

export interface SyncErrorDTO {
  code: SyncErrorCode;
  /** 面向用户的简短原因；不得包含凭据或笔记正文。 */
  message: string;
  at: string;
}

export interface SyncStatusDTO {
  state: SyncState;
  phase: SyncPhase | null;
  startedAt: string | null;
  finishedAt: string | null;
  /** 已扫描目录数（枚举阶段为进度；枚举完成后等于 foldersTotal）。 */
  foldersScanned: number;
  foldersTotal: number | null;
  /** 已处理的可读笔记正文数。 */
  notesDone: number;
  notesTotal: number | null;
  /** 0 表示当前未处于 SSE 重连；>0 表示正在重连、显示 n/3。 */
  reconnectAttempt: number;
  reconnectMax: number;
  error: SyncErrorDTO | null;
}

export interface StatusDTO {
  keyConfigured: boolean;
  snapshot: SnapshotSummary;
  sync: SyncStatusDTO;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export interface OkStatusDTO {
  ok: true;
  status: StatusDTO;
}

const collator = new Intl.Collator('zh-CN', { numeric: true });

/** 目录与笔记统一使用的中文拼音 + 数字自然升序。 */
export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}

export function knownExtension(name: string): string | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.lxtable')) return '.lxtable';
  if (lower.endsWith('.mindmap')) return '.mindmap';
  if (lower.endsWith('.note')) return '.note';
  if (lower.endsWith('.md')) return '.md';
  return null;
}

export function parseNoteName(name: string): {
  title: string;
  type: NoteType;
  ext: string;
  supported: boolean;
} {
  const known = knownExtension(name);
  if (known === '.md') {
    return { title: name.slice(0, -known.length), type: 'md', ext: known, supported: true };
  }
  if (known === '.note') {
    return { title: name.slice(0, -known.length), type: 'note', ext: known, supported: true };
  }
  if (known === '.lxtable') {
    return { title: name.slice(0, -known.length), type: 'lxtable', ext: known, supported: false };
  }
  if (known === '.mindmap') {
    return { title: name.slice(0, -known.length), type: 'mindmap', ext: known, supported: false };
  }
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  return { title: name, type: 'unknown', ext, supported: false };
}

import type { LibraryDTO, NoteDTO, SyncStatusDTO } from '../../shared/types';

const pad2 = (value: number): string => String(value).padStart(2, '0');

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** 本地时间：今天 HH:mm / 昨天 HH:mm / M月D日 HH:mm / YYYY年M月D日 HH:mm。 */
export function formatTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '未知时间';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '未知时间';
  const hm = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  if (sameLocalDay(date, now)) return `今天 ${hm}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameLocalDay(date, yesterday)) return `昨天 ${hm}`;
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日 ${hm}`;
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${hm}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
  return `${text} ${units[index]}`;
}

/** 进度文案里的 x/y；总数未知时显示 ?，不伪造数字。 */
export function formatProgress(done: number, total: number | null | undefined): string {
  const safeDone = Number.isFinite(done) ? Math.max(0, Math.round(done)) : 0;
  const safeTotal = typeof total === 'number' && Number.isFinite(total) ? Math.max(0, Math.round(total)) : null;
  return `${safeDone}/${safeTotal === null ? '?' : safeTotal}`;
}

/** 去掉原因末尾的句号/空白，便于拼进固定句式。 */
export function trimReason(reason: string | null | undefined, fallback = '未知错误'): string {
  const text = (reason ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return fallback;
  return text.replace(/[。.]+$/u, '');
}

export function rootIdOf(library: Pick<LibraryDTO, 'rootId'> | null | undefined): string {
  const id = library?.rootId;
  return typeof id === 'string' && id.length > 0 ? id : '0';
}

/** 阅读区与「全部笔记」/搜索结果中展示的完整路径。 */
export function notePath(note: Pick<NoteDTO, 'folderPath'>): string {
  return ['我的笔记', ...(Array.isArray(note.folderPath) ? note.folderPath : [])].join(' / ');
}

export function computeSyncPercent(sync: SyncStatusDTO): number | null {
  if (sync.phase === 'committing') return 100;
  const clamp = (value: number): number => Math.min(1, Math.max(0, value));
  const folderRatio =
    typeof sync.foldersTotal === 'number' && sync.foldersTotal > 0 ? clamp(sync.foldersScanned / sync.foldersTotal) : null;
  let noteRatio: number | null = null;
  if (typeof sync.notesTotal === 'number') {
    noteRatio = sync.notesTotal > 0 ? clamp(sync.notesDone / sync.notesTotal) : 1;
  }
  if (folderRatio !== null && noteRatio !== null) return Math.round((folderRatio * 0.25 + noteRatio * 0.75) * 100);
  if (noteRatio !== null) return Math.round(noteRatio * 100);
  if (folderRatio !== null) return Math.round(folderRatio * 25);
  return null;
}

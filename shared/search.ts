import type { NoteDTO, NoteType, TypeFilter } from './types';
import { compareNames } from './types';

export interface SearchOptions {
  typeFilter?: TypeFilter;
  /** 仅搜当前目录的直接笔记；null/undefined 表示全库。 */
  onlyParentId?: string | null;
}

export interface SearchHit {
  note: NoteDTO;
  /** title = 标题命中组；body = 正文命中组。 */
  group: 'title' | 'body';
  /** 匹配片段（正文命中时为命中处上下文；标题命中时可为首段摘要）。 */
  snippet: string;
}

export interface SearchResult {
  query: string;
  terms: string[];
  hits: SearchHit[];
}

export function normalizeQuery(query: string): { query: string; terms: string[] } {
  const trimmed = query.trim();
  const terms = trimmed.length === 0 ? [] : trimmed.split(/\s+/u).map((t) => t.toLowerCase());
  return { query: trimmed, terms };
}

export function matchesTypeFilter(type: NoteType, filter: TypeFilter): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'unsupported') return type === 'lxtable' || type === 'mindmap' || type === 'unknown';
  return type === filter;
}

function firstMatchIndex(haystack: string, terms: string[]): number {
  let best = -1;
  for (const term of terms) {
    const idx = haystack.indexOf(term);
    if (idx !== -1 && (best === -1 || idx < best)) best = idx;
  }
  return best;
}

function makeSnippet(content: string, terms: string[]): string {
  const text = content.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const lower = text.toLowerCase();
  const idx = firstMatchIndex(lower, terms);
  if (idx === -1) return text.length > 120 ? text.slice(0, 120) + '…' : text;
  const start = Math.max(0, idx - 36);
  const end = Math.min(text.length, idx + 84);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

/**
 * 本地全文搜索：
 * - 查询 trim 后按空白拆词，所有词都必须在标题或正文中命中（字面子串、不区分拉丁大小写）。
 * - 标题命中组在前、正文命中组在后（任一词命中标题即归标题组）；组内按显示标题升序。
 * - 不支持类型只搜标题；不搜文件夹名。
 */
export function searchLibraryNotes(notes: NoteDTO[], query: string, options: SearchOptions = {}): SearchResult {
  const { query: trimmed, terms } = normalizeQuery(query);
  if (terms.length === 0) return { query: trimmed, terms: [], hits: [] };

  const hits: SearchHit[] = [];
  for (const note of notes) {
    if (options.onlyParentId != null && note.parentId !== options.onlyParentId) continue;
    if (options.typeFilter && !matchesTypeFilter(note.type, options.typeFilter)) continue;

    const title = note.title.toLowerCase();
    const content = note.supported && note.content ? note.content : '';
    const body = content.toLowerCase();

    const everyTermMatches = terms.every((term) => title.includes(term) || body.includes(term));
    if (!everyTermMatches) continue;

    const titleHit = terms.some((term) => title.includes(term));
    const group: 'title' | 'body' = titleHit ? 'title' : 'body';
    const snippet = group === 'body' ? makeSnippet(content, terms) : makeSnippet(content, terms);
    hits.push({ note, group, snippet });
  }

  hits.sort((a, b) => {
    if (a.group !== b.group) return a.group === 'title' ? -1 : 1;
    const byTitle = compareNames(a.note.title, b.note.title);
    if (byTitle !== 0) return byTitle;
    return a.note.id.localeCompare(b.note.id);
  });

  return { query: trimmed, terms, hits };
}

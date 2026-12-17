import { memo, useEffect, useMemo, useRef } from 'react';
import type { LibraryDTO, NoteDTO, TypeFilter } from '../../../shared/types';
import { TYPE_BADGES, TYPE_FILTER_LABELS, TYPE_LABELS, compareNames } from '../../../shared/types';
import type { SearchHit, SearchResult } from '../../../shared/search';
import { formatTime, notePath, rootIdOf } from '../format';
import { EmptyFolderIcon, FolderIcon, SearchEmptyIcon } from '../icons';
import type { Selection } from '../uiTypes';

const TYPE_FILTER_OPTIONS: TypeFilter[] = ['all', 'md', 'note', 'unsupported'];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 仅对命中词做安全高亮（文本节点渲染，不拼 HTML）。 */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!text || terms.length === 0) return <>{text}</>;
  const pattern = terms.filter((term) => term.length > 0).map(escapeRegExp).join('|');
  if (!pattern) return <>{text}</>;
  let regex: RegExp;
  try {
    regex = new RegExp(`(${pattern})`, 'gi');
  } catch {
    return <>{text}</>;
  }
  const pieces = text.split(regex);
  return (
    <>
      {pieces.map((piece, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="search-mark">
            {piece}
          </mark>
        ) : (
          <span key={index}>{piece}</span>
        )
      )}
    </>
  );
}

function WarningChip() {
  return (
    <span className="warn-chip" title="⚠ 上次同步读取失败">
      <span className="warn-glyph" aria-hidden="true">
        ⚠
      </span>{' '}
      读取失败
    </span>
  );
}

function Tags({ note }: { note: NoteDTO }) {
  return (
    <span className="note-tags">
      {note.readFailed ? <WarningChip /> : null}
      <span className={`type-badge type-${note.type}`} title={TYPE_LABELS[note.type]}>
        {TYPE_BADGES[note.type]}
      </span>
    </span>
  );
}

interface RowProps {
  note: NoteDTO;
  selected: boolean;
  onOpen: (noteId: string) => void;
}

const DirectoryRow = memo(function DirectoryRow({ note, selected, onOpen, showPath }: RowProps & { showPath: boolean }) {
  return (
    <button
      type="button"
      className={`note-row${selected ? ' is-selected' : ''}`}
      onClick={() => onOpen(note.id)}
      aria-current={selected ? 'true' : undefined}
      title={note.readFailed ? '上次同步读取失败；点击查看当前保留的内容' : note.title}
    >
      <span className="note-top">
        <span className="note-title">{note.title}</span>
        <Tags note={note} />
      </span>
      {showPath || !note.supported ? (
        <span className="note-sub">
          {showPath ? (
            <span className="note-path">
              <FolderIcon size={12} />
              <span>{notePath(note)}</span>
            </span>
          ) : null}
          {!note.supported ? <span className="unsupported-chip">不支持阅读</span> : null}
        </span>
      ) : null}
    </button>
  );
});

const SearchRow = memo(function SearchRow({ hit, terms, selected, onOpen }: RowProps & { hit: SearchHit; terms: string[] }) {
  const { note } = hit;
  return (
    <button
      type="button"
      className={`note-row note-row-search${selected ? ' is-selected' : ''}`}
      onClick={() => onOpen(note.id)}
      aria-current={selected ? 'true' : undefined}
      title={note.readFailed ? '上次同步读取失败；点击查看当前保留的内容' : note.title}
    >
      <span className="note-top">
        <span className="note-title">
          <Highlight text={note.title} terms={terms} />
        </span>
        <Tags note={note} />
      </span>
      <span className="note-sub">
        <span className="note-path">
          <FolderIcon size={12} />
          <span>{notePath(note)}</span>
        </span>
        {!note.supported ? <span className="unsupported-chip">不支持阅读</span> : null}
      </span>
      {hit.snippet ? (
        <span className="note-snippet">
          <Highlight text={hit.snippet} terms={terms} />
        </span>
      ) : null}
    </button>
  );
});

export interface NoteListPaneProps {
  library: LibraryDTO;
  selection: Selection;
  selectedNoteId: string | null;
  lastSuccessAt: string | null;
  searchActive: boolean;
  searchResult: SearchResult | null;
  typeFilter: TypeFilter;
  /** 已按当前目录有效性折算：选中「全部笔记」时恒为 false。 */
  onlyCurrentDir: boolean;
  onTypeFilterChange: (filter: TypeFilter) => void;
  onOnlyCurrentDirChange: (value: boolean) => void;
  onOpenNote: (noteId: string) => void;
  onClearSearch: () => void;
  onRefresh: () => void;
  refreshBusy: boolean;
  syncRunning: boolean;
}

/** 中栏：目录笔记列表，或本地搜索结果（标题命中组在前、正文组在后）。 */
export function NoteListPane({
  library,
  selection,
  selectedNoteId,
  lastSuccessAt,
  searchActive,
  searchResult,
  typeFilter,
  onlyCurrentDir,
  onTypeFilterChange,
  onOnlyCurrentDirChange,
  onOpenNote,
  onClearSearch,
  onRefresh,
  refreshBusy,
  syncRunning
}: NoteListPaneProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const rootId = rootIdOf(library);
  const folderId = selection.kind === 'folder' ? selection.folderId : null;
  const isAll = folderId === null;
  const folder = folderId !== null && folderId !== rootId ? library.folders.find((f) => f.id === folderId) ?? null : null;
  const folderName = isAll ? '全部笔记' : folderId === rootId ? '我的笔记' : folder?.name ?? '我的笔记';

  const directoryNotes = useMemo(() => {
    const list = folderId === null ? library.notes : library.notes.filter((note) => note.parentId === folderId);
    return [...list].sort((a, b) => compareNames(a.title, b.title) || a.id.localeCompare(b.id));
  }, [library, folderId]);

  const result = searchActive ? searchResult : null;
  const searching = result !== null;
  const onlyCurrentDirAvailable = selection.kind === 'folder';
  const scopeHint = !onlyCurrentDirAvailable
    ? '范围：全库（选中「全部笔记」时该开关不可用）'
    : onlyCurrentDir
      ? `范围：「${folderName}」的直接笔记`
      : `范围：全库（当前目录：「${folderName}」）`;

  const selectionKey = selection.kind === 'all' ? 'all' : `folder:${selection.folderId}`;
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [selectionKey, searching, result?.query]);

  return (
    <section className="pane list-pane" aria-label="笔记列表">
      {searching ? (
        <>
          <div className="list-header">
            <div className="list-head-row">
              <div>
                <h2 className="list-title">搜索结果</h2>
                <p className="list-sub">
                  搜索「<span className="query-text">{result.query}</span>」· 命中{' '}
                  <strong className="hit-count">{result.hits.length}</strong> 篇
                </p>
              </div>
            </div>
            <div className="search-filters">
              <div className="filter-chips" role="group" aria-label="类型筛选">
                {TYPE_FILTER_OPTIONS.map((filter) => {
                  const pressed = typeFilter === filter;
                  return (
                    <button
                      key={filter}
                      type="button"
                      className={`chip${pressed ? ' is-active' : ''}`}
                      aria-pressed={pressed}
                      onClick={() => onTypeFilterChange(filter)}
                    >
                      {TYPE_FILTER_LABELS[filter]}
                    </button>
                  );
                })}
              </div>
              <div className="filter-scope">
                <label
                  className={`scope-toggle${!onlyCurrentDirAvailable ? ' is-disabled' : ''}`}
                  title={
                    onlyCurrentDirAvailable
                      ? '只搜索当前选中目录的直接笔记'
                      : '选中「全部笔记」时范围为全库，无法仅限当前目录'
                  }
                >
                  <input
                    type="checkbox"
                    checked={onlyCurrentDirAvailable && onlyCurrentDir}
                    disabled={!onlyCurrentDirAvailable}
                    onChange={(event) => onOnlyCurrentDirChange(event.target.checked)}
                  />
                  <span>仅当前目录</span>
                </label>
                <span className="scope-hint">{scopeHint}</span>
              </div>
            </div>
          </div>
          <div className="list-body" ref={bodyRef}>
            {result.hits.length === 0 ? (
              <div className="empty-state search-empty">
                <div className="empty-ico">
                  <SearchEmptyIcon size={38} />
                </div>
                <h3 className="empty-title">没有找到包含「{result.query}」的笔记</h3>
                <p className="empty-sub">
                  只搜索本机已同步的 .md / .note 标题与正文（上次成功同步 {formatTime(lastSuccessAt)}）。
                </p>
                {typeFilter !== 'all' || onlyCurrentDir ? (
                  <p className="empty-hint">当前启用了筛选条件，可切换类型或关闭「仅当前目录」后再试。</p>
                ) : null}
                <div className="empty-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={onClearSearch}>
                    清空搜索
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onRefresh}
                    disabled={syncRunning || refreshBusy}
                    title={syncRunning ? '正在同步，完成后会自动更新搜索结果' : '立即同步并刷新本地副本'}
                  >
                    立即刷新
                  </button>
                </div>
              </div>
            ) : (
              <ul className="note-list" aria-label="搜索结果列表">
                {result.hits.map((hit) => (
                  <li key={hit.note.id}>
                    <SearchRow
                      note={hit.note}
                      hit={hit}
                      terms={result.terms}
                      selected={hit.note.id === selectedNoteId}
                      onOpen={onOpenNote}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="list-header">
            <div className="list-head-row">
              <div>
                <h2 className="list-title">{folderName}</h2>
                <p className="list-sub">
                  {directoryNotes.length} 篇笔记{isAll ? ' · 全部目录' : ' · 仅此文件夹的直接笔记'}
                </p>
              </div>
            </div>
          </div>
          <div className="list-body" ref={bodyRef}>
            {directoryNotes.length === 0 ? (
              isAll ? (
                <div className="empty-state">
                  <div className="empty-ico">
                    <EmptyFolderIcon size={38} />
                  </div>
                  <h3 className="empty-title">账号中还没有笔记。</h3>
                  <p className="empty-sub">同步完成后，笔记会出现在这里。</p>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-ico">
                    <EmptyFolderIcon size={38} />
                  </div>
                  <h3 className="empty-title">这个文件夹没有笔记。</h3>
                  <p className="empty-sub">这里只列出该文件夹的直接笔记；可展开左侧目录查看子文件夹，或选择其他目录。</p>
                </div>
              )
            ) : (
              <ul className="note-list" aria-label={isAll ? '全部笔记列表' : `「${folderName}」的笔记列表`}>
                {directoryNotes.map((note) => (
                  <li key={note.id}>
                    <DirectoryRow note={note} selected={note.id === selectedNoteId} onOpen={onOpenNote} showPath={isAll} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
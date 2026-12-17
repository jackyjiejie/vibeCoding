import { useMemo } from 'react';
import type { FolderDTO, LibraryDTO, NoteDTO } from '../../../shared/types';
import { compareNames } from '../../../shared/types';
import { rootIdOf } from '../format';
import { AllNotesIcon, ChevronRightIcon, FolderIcon, FolderOpenIcon } from '../icons';
import type { Selection } from '../uiTypes';

interface FolderNode {
  folder: FolderDTO;
  children: FolderNode[];
  directNoteCount: number;
}

interface TreeModel {
  rootId: string;
  rootDirectNoteCount: number;
  rootChildren: FolderNode[];
  totalNotes: number;
}

interface FolderTreeProps {
  library: LibraryDTO;
  selection: Selection;
  expanded: Set<string>;
  onSelect: (selection: Selection) => void;
  onToggle: (folderId: string) => void;
}

function sortFolders(a: FolderDTO, b: FolderDTO): number {
  return compareNames(a.name, b.name) || a.id.localeCompare(b.id);
}

function buildTree(library: LibraryDTO): TreeModel {
  const rootId = rootIdOf(library);
  const validFolderIds = new Set<string>();
  for (const folder of library.folders) {
    if (folder.id !== rootId) validFolderIds.add(folder.id);
  }
  // 文件夹挂接：父节点缺失/异常时归到根，保证不丢文件夹。
  const byParent = new Map<string, FolderDTO[]>();
  for (const folder of library.folders) {
    if (folder.id === rootId) continue;
    const parentId = folder.parentId === rootId || validFolderIds.has(folder.parentId) ? folder.parentId : rootId;
    const siblings = byParent.get(parentId);
    if (siblings) siblings.push(folder);
    else byParent.set(parentId, [folder]);
  }
  for (const siblings of byParent.values()) siblings.sort(sortFolders);

  const noteCountByParent = new Map<string, number>();
  for (const note of library.notes as NoteDTO[]) {
    noteCountByParent.set(note.parentId, (noteCountByParent.get(note.parentId) ?? 0) + 1);
  }

  const seen = new Set<string>();
  const makeNode = (folder: FolderDTO): FolderNode => {
    seen.add(folder.id);
    const childFolders = (byParent.get(folder.id) ?? []).filter(
      (child) => child.id !== folder.id && !seen.has(child.id)
    );
    return {
      folder,
      children: childFolders.map(makeNode),
      directNoteCount: noteCountByParent.get(folder.id) ?? 0
    };
  };

  const rootChildren = (byParent.get(rootId) ?? []).filter((child) => !seen.has(child.id)).map(makeNode);
  // 环形/孤立节点兜底：按名称并入根层，避免不可见。
  const leftovers = library.folders.filter((folder) => folder.id !== rootId && !seen.has(folder.id)).sort(sortFolders);
  for (const folder of leftovers) {
    if (!seen.has(folder.id)) rootChildren.push(makeNode(folder));
  }
  return {
    rootId,
    rootDirectNoteCount: noteCountByParent.get(rootId) ?? 0,
    rootChildren,
    totalNotes: library.notes.length
  };
}

interface FolderRowProps {
  node: FolderNode;
  depth: number;
  expanded: Set<string>;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onToggle: (folderId: string) => void;
}

function FolderRow({ node, depth, expanded, selection, onSelect, onToggle }: FolderRowProps) {
  const { folder, children, directNoteCount } = node;
  const hasChildren = children.length > 0;
  const isOpen = hasChildren && expanded.has(folder.id);
  const isSelected = selection.kind === 'folder' && selection.folderId === folder.id;
  const indent = 10 + depth * 14;

  return (
    <div role="none">
      <div
        className={`tree-row tree-folder${isSelected ? ' is-selected' : ''}`}
        style={{ paddingLeft: indent }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="tree-caret"
            onClick={() => onToggle(folder.id)}
            aria-label={isOpen ? `折叠「${folder.name}」` : `展开「${folder.name}」`}
            aria-expanded={isOpen}
            title={isOpen ? '折叠子文件夹' : '展开子文件夹'}
          >
            <ChevronRightIcon size={13} className={isOpen ? 'caret-open' : ''} />
          </button>
        ) : (
          <span className="tree-caret-space" aria-hidden="true" />
        )}
        <button
          type="button"
          className="tree-label-btn"
          onClick={() => onSelect({ kind: 'folder', folderId: folder.id })}
          aria-current={isSelected ? 'true' : undefined}
          title={folder.name}
        >
          <span className="tree-ico">
            {isOpen ? <FolderOpenIcon size={16} /> : <FolderIcon size={16} />}
          </span>
          <span className="tree-label">{folder.name}</span>
          <span className="tree-count" title={`直接笔记 ${directNoteCount} 篇`}>
            {directNoteCount}
          </span>
        </button>
      </div>
      {isOpen ? (
        <div role="group" aria-label={`「${folder.name}」的子文件夹`}>
          {children.map((child) => (
            <FolderRow
              key={child.folder.id}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              selection={selection}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** 左栏目录树：虚拟「全部笔记 (n)」+ 根目录「我的笔记」+ 文件夹树（保留空文件夹与深层）。 */
export function FolderTree({ library, selection, expanded, onSelect, onToggle }: FolderTreeProps) {
  const tree = useMemo(() => buildTree(library), [library]);
  const rootSelected = selection.kind === 'folder' && selection.folderId === tree.rootId;
  const rootOpen = tree.rootChildren.length > 0 && expanded.has(tree.rootId);
  const rootName = '我的笔记';

  return (
    <aside className="pane tree-pane" aria-label="目录">
      <div className="tree-head">
        <h2 className="pane-kicker">目录</h2>
      </div>
      <nav className="tree-scroll" aria-label="笔记目录树">
        <button
          type="button"
          className={`tree-row tree-all${selection.kind === 'all' ? ' is-selected' : ''}`}
          onClick={() => onSelect({ kind: 'all' })}
          aria-current={selection.kind === 'all' ? 'true' : undefined}
          title="查看全部已同步笔记"
        >
          <span className="tree-caret-space" aria-hidden="true" />
          <span className="tree-ico">
            <AllNotesIcon size={16} />
          </span>
          <span className="tree-label">
            全部笔记 <span className="tree-count-inline">({tree.totalNotes})</span>
          </span>
        </button>

        <div className="tree-root">
          <div className={`tree-row tree-folder tree-root-row${rootSelected ? ' is-selected' : ''}`} style={{ paddingLeft: 10 }}>
            {tree.rootChildren.length > 0 ? (
              <button
                type="button"
                className="tree-caret"
                onClick={() => onToggle(tree.rootId)}
                aria-label={rootOpen ? `折叠「${rootName}」` : `展开「${rootName}」`}
                aria-expanded={rootOpen}
                title={rootOpen ? '折叠子文件夹' : '展开子文件夹'}
              >
                <ChevronRightIcon size={13} className={rootOpen ? 'caret-open' : ''} />
              </button>
            ) : (
              <span className="tree-caret-space" aria-hidden="true" />
            )}
            <button
              type="button"
              className="tree-label-btn"
              onClick={() => onSelect({ kind: 'folder', folderId: tree.rootId })}
              aria-current={rootSelected ? 'true' : undefined}
              title="我的笔记（根目录直接笔记）"
            >
              <span className="tree-ico">
                {rootOpen ? <FolderOpenIcon size={16} /> : <FolderIcon size={16} />}
              </span>
              <span className="tree-label">{rootName}</span>
              <span className="tree-count" title={`直接笔记 ${tree.rootDirectNoteCount} 篇`}>
                {tree.rootDirectNoteCount}
              </span>
            </button>
          </div>
          {rootOpen ? (
            <div role="group" aria-label="「我的笔记」的子文件夹">
              {tree.rootChildren.map((child) => (
                <FolderRow
                  key={child.folder.id}
                  node={child}
                  depth={1}
                  expanded={expanded}
                  selection={selection}
                  onSelect={onSelect}
                  onToggle={onToggle}
                />
              ))}
            </div>
          ) : null}
        </div>
      </nav>
      <div className="tree-foot">
        <span className="tree-foot-dot" aria-hidden="true" />
        仅本机只读副本 · 不访问云端正文
      </div>
    </aside>
  );
}

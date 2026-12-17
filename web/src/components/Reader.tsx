import { useEffect, useRef, type ReactNode } from 'react';
import type { NoteDTO } from '../../../shared/types';
import { TYPE_LABELS, unsupportedReason } from '../../../shared/types';
import { formatTime, notePath, trimReason } from '../format';
import { AlertCircleIcon, EmptyDocIcon, FolderOpenIcon, ReaderEmptyIcon, WarningIcon } from '../icons';
import { MarkdownView } from './MarkdownView';

interface ReaderProps {
  note: NoteDTO | null;
  lastSuccessAt: string | null;
}

function UnsupportedBody({ note }: { note: NoteDTO }) {
  const reason =
    note.unsupportedReason ??
    unsupportedReason(note.type, note.ext) ??
    '当前接入方式（官方 MCP）不支持读取该类型的正文。该笔记仍会出现在目录、笔记列表和搜索结果中。';
  return (
    <div className="reader-state reader-state-unsupported" role="status">
      <div className="state-ico state-ico-muted">
        <AlertCircleIcon size={26} />
      </div>
      <p className="state-text state-text-reason">{reason}</p>
    </div>
  );
}

/** 阅读区：只读本地快照中的正文；不因点击笔记访问云端。 */
export function Reader({ note, lastSuccessAt }: ReaderProps) {
  const paneRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
  }, [note?.id]);

  return (
    <section className="pane reader-pane" aria-label="阅读区" ref={paneRef}>
      {!note ? (
        <div className="reader-blank">
          <div className="reader-blank-ico">
            <ReaderEmptyIcon size={40} />
          </div>
          <h2 className="reader-blank-title">选择一篇笔记开始阅读</h2>
          <p className="reader-blank-sub">
            从左侧目录或中间列表打开笔记。内容来自本机已同步的只读副本，断网时仍可阅读与搜索。
          </p>
        </div>
      ) : (
        <ReaderNote note={note} lastSuccessAt={lastSuccessAt} />
      )}
    </section>
  );
}

function ReaderNote({ note, lastSuccessAt }: { note: NoteDTO; lastSuccessAt: string | null }) {
  const isSupportedType = note.supported && (note.type === 'md' || note.type === 'note');
  const path = notePath(note);
  const reason = trimReason(note.lastReadError, '未知错误');
  const content = note.content;
  const failed = note.readFailed && isSupportedType;

  let body: ReactNode;
  if (!isSupportedType) {
    body = <UnsupportedBody note={note} />;
  } else if (content === null) {
    if (note.readFailed) {
      body = (
        <div className="reader-state reader-state-error" role="status">
          <div className="state-ico state-ico-danger">
            <AlertCircleIcon size={26} />
          </div>
          <p className="state-text">正文读取失败：{reason}。可稍后点顶栏「刷新」重试。</p>
        </div>
      );
    } else {
      body = (
        <div className="reader-state reader-state-empty" role="status">
          <div className="state-ico state-ico-muted">
            <EmptyDocIcon size={30} />
          </div>
          <p className="state-text">正文为空</p>
        </div>
      );
    }
  } else {
    const isEmpty = content.trim().length === 0;
    const oldContentTime = formatTime(note.contentFetchedAt ?? lastSuccessAt);
    body = (
      <>
        {failed && content !== null ? (
          <div className="reader-notice" role="status" title={`上次读取失败：${reason}`}>
            <WarningIcon size={16} />
            <span>此笔记上次同步未更新（读取失败），当前显示 {oldContentTime} 的内容。</span>
          </div>
        ) : null}
        {isEmpty ? (
          <div className="reader-state reader-state-empty" role="status">
            <div className="state-ico state-ico-muted">
              <EmptyDocIcon size={30} />
            </div>
            <p className="state-text">正文为空</p>
          </div>
        ) : note.type === 'md' ? (
          <MarkdownView content={content} />
        ) : (
          <pre className="note-plain">{content}</pre>
        )}
      </>
    );
  }

  return (
    <article className="reader-inner">
      <header className="reader-head">
        <div className="reader-path">
          <FolderOpenIcon size={14} />
          <span>{path}</span>
        </div>
        <div className="reader-title-row">
          <h1 className="reader-title">{note.title}</h1>
          <span className={`type-badge type-${note.type}`} title={TYPE_LABELS[note.type]}>
            {TYPE_LABELS[note.type]}
          </span>
          {!isSupportedType ? <span className="unsupported-chip">不支持阅读</span> : null}
          {failed ? (
            <span className="warn-chip" title="上次同步读取失败">
              <span className="warn-glyph" aria-hidden="true">⚠</span> 读取失败
            </span>
          ) : null}
        </div>
      </header>
      <div className="reader-body">{body}</div>
    </article>
  );
}

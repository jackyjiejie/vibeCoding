import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from '../icons';

export interface Notice {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

/** 可选轻提示（成功/已是最新/失败）；不阻塞操作，不进入持久化存储。 */
export function Toast({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <div className="toast-wrap" aria-live="polite" aria-atomic="true">
      <div className={`toast toast-${notice.kind}`} role="status">
        {notice.kind === 'success' ? (
          <CheckCircleIcon size={16} />
        ) : notice.kind === 'error' ? (
          <AlertCircleIcon size={16} />
        ) : (
          <InfoIcon size={16} />
        )}
        <span>{notice.text}</span>
      </div>
    </div>
  );
}

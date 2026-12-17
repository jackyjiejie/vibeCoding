import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { LibraryDTO, StatusDTO } from '../../../shared/types';
import { formatBytes, formatTime } from '../format';
import {
  AlertCircleIcon,
  KeyIcon,
  RefreshIcon,
  ShieldIcon,
  TrashIcon,
  WarningIcon
} from '../icons';
import type { KeySubmitError } from '../uiTypes';
import { Modal } from './Modal';

/* ============================== 设置 ============================== */

interface SettingsDialogProps {
  status: StatusDTO;
  library: LibraryDTO;
  lastSuccessAt: string | null;
  syncRunning: boolean;
  resyncBusy: boolean;
  onClose: () => void;
  onResync: () => void;
  onOpenApiKey: () => void;
  onOpenClear: () => void;
}

export function SettingsDialog({
  status,
  library,
  lastSuccessAt,
  syncRunning,
  resyncBusy,
  onClose,
  onResync,
  onOpenApiKey,
  onOpenClear
}: SettingsDialogProps) {
  const snap = status.snapshot;
  const failedCount = typeof snap.failedCount === 'number' ? snap.failedCount : library.counts.failedNotes;
  const noteCount = typeof snap.noteCount === 'number' ? snap.noteCount : library.notes.length;
  const folderCount = typeof snap.folderCount === 'number' ? snap.folderCount : library.folders.length;
  const sizeBytes = typeof snap.sizeBytes === 'number' ? snap.sizeBytes : null;
  const cachePath = typeof snap.path === 'string' && snap.path.length > 0 ? snap.path : '—';

  return (
    <Modal title="设置" onClose={onClose} size="md">
      <div className="modal-body settings-body">
        <section className="settings-section" aria-labelledby="settings-local-title">
          <h3 id="settings-local-title" className="section-title">
            本地数据
          </h3>
          <dl className="kv-list">
            <div className="kv">
              <dt>上次成功同步</dt>
              <dd>
                {lastSuccessAt ? formatTime(lastSuccessAt) : '尚未同步'}
                {syncRunning ? <span className="kv-hint">（同步进行中）</span> : null}
              </dd>
            </div>
            <div className="kv">
              <dt>本地副本</dt>
              <dd>
                {noteCount} 篇笔记 · {folderCount} 个文件夹
              </dd>
            </div>
            <div className="kv">
              <dt>读取失败篇数</dt>
              <dd className={failedCount > 0 ? 'kv-warn' : undefined}>
                {failedCount} 篇
                {failedCount > 0 ? <span className="kv-hint">（列表中以 ⚠ 标记）</span> : null}
              </dd>
            </div>
            <div className="kv">
              <dt>本地占用</dt>
              <dd>{formatBytes(sizeBytes)}</dd>
            </div>
            <div className="kv">
              <dt>本地路径</dt>
              <dd className="kv-path">{cachePath}</dd>
            </div>
          </dl>
          <div className="settings-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onResync}
              disabled={syncRunning || resyncBusy || !status.keyConfigured}
              title={
                syncRunning
                  ? '正在同步，无法重复触发'
                  : !status.keyConfigured
                    ? '尚未配置 API Key，请先在下方「凭据」中设置 API Key'
                    : '立即同步云端到本地副本；成功后保留当前目录与阅读'
              }
            >
              <RefreshIcon size={15} className={syncRunning ? 'spin' : ''} />
              <span>{syncRunning ? '正在同步…' : '重新同步'}</span>
            </button>
            <button type="button" className="btn btn-danger-outline" onClick={onOpenClear}>
              <TrashIcon size={14} />
              <span>清空本地缓存…</span>
            </button>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="settings-cred-title">
          <h3 id="settings-cred-title" className="section-title">
            凭据
          </h3>
          <div className="cred-row">
            <div className="cred-main">
              <p className="cred-status">
                {status.keyConfigured ? '已保存在 Windows 凭据管理器（不显示 Key）' : '尚未配置 API Key'}
              </p>
              <p className="cred-hint">仅调用只读工具；Key 不写入项目目录、日志或浏览器本地存储。</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={onOpenApiKey}>
              <KeyIcon size={15} />
              <span>{status.keyConfigured ? '更新 API Key…' : '设置 API Key…'}</span>
            </button>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="settings-about-title">
          <h3 id="settings-about-title" className="section-title">
            关于
          </h3>
          <p className="about-line">只读模式：不会修改云端笔记。</p>
          <p className="about-sub">页面只与 127.0.0.1 本地服务通信，不加载外部字体、图片或脚本。</p>
        </section>
      </div>
      <div className="modal-foot">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          关闭
        </button>
      </div>
    </Modal>
  );
}

/* ============================== API Key ============================== */

interface ApiKeyDialogProps {
  keyConfigured: boolean;
  onClose: () => void;
  onSubmit: (apiKey: string) => Promise<KeySubmitError | null>;
}

export function ApiKeyDialog({ keyConfigured, onClose, onSubmit }: ApiKeyDialogProps) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<KeySubmitError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);

  // 卸载后不再更新本地状态；Key 只存在于本组件内存与 PUT 请求体。
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const apiKey = value.trim();
    if (!apiKey) {
      setError({ message: '请输入 API Key', detail: '请先粘贴有效的 API Key 再保存。' });
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await onSubmit(apiKey);
    if (result) {
      if (mountedRef.current) {
        setSubmitting(false);
        setError(result);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    // 成功时由父组件关闭弹窗并卸载本组件，无需再写状态。
  };

  return (
    <Modal title="设置 API Key" onClose={onClose} busy={submitting} size="sm">
      <form className="modal-form" onSubmit={handleSubmit} noValidate>
        <div className="modal-body">
          <p className="form-desc">
            输入你的有道云笔记官方 MCP/CLI API Key。点击「保存并同步」后，应用会先校验 Key，再写入 Windows 凭据管理器并开始同步。
          </p>
          {keyConfigured ? (
            <p className="form-desc form-desc-muted">Windows 凭据管理器中已保存 API Key（不显示）。保存新 Key 后会替换现有 Key。</p>
          ) : null}

          <label className="field-label" htmlFor="api-key-input">
            API Key
          </label>
          <div className={`field-input-wrap${error ? ' has-error' : ''}`}>
            <input
              id="api-key-input"
              ref={inputRef}
              data-autofocus
              className="text-input"
              type="password"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              placeholder="粘贴 API Key"
              autoComplete="new-password"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'api-key-error' : 'api-key-note'}
              maxLength={4096}
            />
          </div>

          {error ? (
            <div id="api-key-error" className="form-alert" role="alert">
              <AlertCircleIcon size={17} />
              <div className="form-alert-body">
                <p className="form-alert-main">{error.message}</p>
                {error.detail ? <p className="form-alert-sub">{error.detail}</p> : null}
              </div>
            </div>
          ) : null}

          <div id="api-key-note" className="form-notes">
            <p className="form-note">
              <ShieldIcon size={14} />
              <span>保存后写入 Windows 凭据管理器；不写入项目目录、日志或浏览器本地存储。</span>
            </p>
            <p className="form-note form-note-muted">
              <KeyIcon size={14} />
              <span>密码框不回显已保存的 Key；仅调用只读工具，不会修改云端笔记。</span>
            </p>
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner spinner-light" aria-hidden="true" />
                <span>保存并同步…</span>
              </>
            ) : (
              '保存并同步'
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ============================== 清空缓存确认 ============================== */

interface ClearCacheDialogProps {
  sizeBytes: number | null;
  syncRunning: boolean;
  onClose: () => void;
  onConfirm: () => Promise<KeySubmitError | null>;
}

export function ClearCacheDialog({ sizeBytes, syncRunning, onClose, onConfirm }: ClearCacheDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<KeySubmitError | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await onConfirm();
    if (result && mountedRef.current) {
      setBusy(false);
      setError(result);
    }
    // 成功时父组件关闭弹窗并卸载本组件。
  };

  return (
    <Modal title="清空本地缓存？" onClose={onClose} busy={busy} size="sm">
      <div className="modal-body confirm-body">
        <div className="confirm-icon" aria-hidden="true">
          <WarningIcon size={22} />
        </div>
        <div className="confirm-text">
          <p className="confirm-lead">
            将删除本机的目录树与正文（{formatBytes(sizeBytes)}）。云端笔记不受影响。
          </p>
          <p className="confirm-sub">清空后需要重新同步才能浏览与搜索；当前阅读会关闭。</p>
          {syncRunning ? <p className="confirm-hint">当前有同步正在进行，清空会先取消该同步。</p> : null}
          {error ? (
            <div className="form-alert" role="alert">
              <AlertCircleIcon size={17} />
              <div className="form-alert-body">
                <p className="form-alert-main">{error.message}</p>
                {error.detail ? <p className="form-alert-sub">{error.detail}</p> : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <div className="modal-foot">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy} data-autofocus>
          取消
        </button>
        <button type="button" className="btn btn-danger" onClick={handleConfirm} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner spinner-light" aria-hidden="true" />
              <span>正在清空…</span>
            </>
          ) : (
            '清空并重新同步'
          )}
        </button>
      </div>
    </Modal>
  );
}

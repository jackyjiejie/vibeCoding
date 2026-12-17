import type { ReactNode } from 'react';
import type { StatusDTO, SyncStatusDTO } from '../../../shared/types';
import { computeSyncPercent, formatProgress, trimReason } from '../format';
import {
  AlertCircleIcon,
  BrandIcon,
  KeyIcon,
  RefreshIcon,
  ShieldIcon
} from '../icons';

interface OnboardingShellProps {
  children: ReactNode;
  wide?: boolean;
}

/** 首次使用 / 首次同步 / 启动失败共用的整屏壳（品牌 + 居中状态卡）。 */
function OnboardingShell({ children, wide = false }: OnboardingShellProps) {
  return (
    <div className="onboarding">
      <header className="onboarding-top">
        <div className="brand">
          <BrandIcon size={30} />
          <span className="brand-name">有道云笔记 · 本地只读</span>
        </div>
        <span className="onboarding-tag">本机只读副本</span>
      </header>
      <main className="onboarding-main">
        <div className={`status-card${wide ? ' status-card-wide' : ''}`}>{children}</div>
      </main>
      <footer className="onboarding-foot">
        <ShieldIcon size={13} />
        <span>仅调用只读工具，不修改云端笔记；内容只保存在本机。</span>
      </footer>
    </div>
  );
}

interface FullScreenErrorProps {
  title: string;
  message: string;
  onRetry: () => void;
}

/** 启动/读取本地数据失败整屏（带重试）。 */
export function FullScreenError({ title, message, onRetry }: FullScreenErrorProps) {
  return (
    <OnboardingShell>
      <div className="state-icon state-icon-danger">
        <AlertCircleIcon size={26} />
      </div>
      <h1 className="status-title">{title}</h1>
      <p className="status-desc">{message}</p>
      <div className="status-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={onRetry} data-autofocus>
          重试
        </button>
      </div>
    </OnboardingShell>
  );
}

interface FirstRunViewProps {
  status: StatusDTO;
  onOpenApiKey: () => void;
  onRetry: () => void;
  retryBusy: boolean;
}

/** S2：无快照时的首次使用 / 首次同步 / 首次同步失败整屏状态。 */
export function FirstRunView({ status, onOpenApiKey, onRetry, retryBusy }: FirstRunViewProps) {
  const sync = status.sync;
  const keyInvalid = sync.state === 'key_invalid' || sync.error?.code === 'key_invalid';

  if (sync.state === 'running') {
    return <FirstSyncProgress sync={sync} />;
  }

  if (keyInvalid) {
    const reason = trimReason(sync.error?.message, 'API Key 已失效（401 / 10002）');
    return (
      <OnboardingShell>
        <div className="state-icon state-icon-danger">
          <AlertCircleIcon size={26} />
        </div>
        <h1 className="status-title">首次同步失败：{reason}</h1>
        <p className="status-desc">
          API Key 未被接受，本次同步已停止（不自动重试）；本地尚未生成可用副本。请重新获取有效 API Key 后更新并重试。
        </p>
        <div className="status-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onOpenApiKey} data-autofocus>
            设置 API Key
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onRetry} disabled={retryBusy}>
            {retryBusy ? '正在重试…' : '重试'}
          </button>
        </div>
      </OnboardingShell>
    );
  }

  if (!status.keyConfigured) {
    return (
      <OnboardingShell>
        <div className="state-icon state-icon-accent">
          <KeyIcon size={24} />
        </div>
        <h1 className="status-title">尚未配置 API Key</h1>
        <p className="status-desc">
          本应用使用你的有道云笔记官方 MCP/CLI API Key，读取个人笔记并在本机生成只读副本。首次同步完成后即可浏览、阅读与本地搜索。
        </p>
        <div className="info-panel">
          <ShieldIcon size={16} />
          <p>Key 只保存到 Windows 凭据管理器，不写进项目目录、日志或浏览器本地存储。仅调用只读工具，不会修改云端笔记。</p>
        </div>
        <div className="status-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onOpenApiKey} data-autofocus>
            设置 API Key
          </button>
        </div>
      </OnboardingShell>
    );
  }

  if (sync.state === 'error') {
    const offline = sync.error?.code === 'offline';
    const needsKey = keyInvalid || /401|10002/.test(sync.error?.message ?? '');
    const reason = offline ? '无法连接云端' : trimReason(sync.error?.message, '未知错误');
    return (
      <OnboardingShell>
        <div className={`state-icon ${needsKey || offline ? 'state-icon-warn' : 'state-icon-danger'}`}>
          <AlertCircleIcon size={26} />
        </div>
        <h1 className="status-title">首次同步失败：{reason}</h1>
        <p className="status-desc">
          {needsKey
            ? 'API Key 未被接受，本次同步已停止；本地尚未生成可用副本。请更新 API Key 后重试。'
            : offline
              ? '无法连接云端，本地尚未生成可用副本。请检查网络连接后重试。'
              : '本地尚未生成可用副本。请稍后重试，或检查网络与 API Key 状态。'}
        </p>
        <div className="status-actions">
          {needsKey ? (
            <>
              <button type="button" className="btn btn-primary btn-lg" onClick={onOpenApiKey} data-autofocus>
                设置 API Key
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={onRetry} disabled={retryBusy}>
                {retryBusy ? '正在重试…' : '重试'}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" onClick={onRetry} disabled={retryBusy}>
              {retryBusy ? '正在重试…' : '重试'}
            </button>
          )}
        </div>
      </OnboardingShell>
    );
  }

  // 已配置 Key、无快照且空闲：启动/清空后的短暂过渡；自动触发一次同步，失败时留手动按钮兜底。
  return (
    <OnboardingShell>
      <div className="state-icon state-icon-accent state-icon-spin">
        <RefreshIcon size={24} />
      </div>
      <h1 className="status-title">正在准备首次同步…</h1>
      <p className="status-desc">已配置 API Key，正在开始首次同步。若长时间没有开始，请点击下方按钮手动重试。</p>
      <div className="status-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={onRetry} disabled={retryBusy} data-autofocus>
          {retryBusy ? '正在开始…' : '开始同步'}
        </button>
      </div>
    </OnboardingShell>
  );
}

function FirstSyncProgress({ sync }: { sync: SyncStatusDTO }) {
  const percent = computeSyncPercent(sync);
  const reconnect = sync.reconnectAttempt > 0;
  const reconnectMax = sync.reconnectMax > 0 ? sync.reconnectMax : 3;
  return (
    <OnboardingShell wide>
      <div className="state-icon state-icon-accent">
        <RefreshIcon size={24} className="spin" />
      </div>
      <h1 className="status-title">正在建立本地只读副本</h1>
      <p className="status-desc">首次同步会读取目录树与可读笔记（.md / .note），并保存到本机；完成前请保持本地服务运行。</p>

      {reconnect ? (
        <div className="inline-alert inline-alert-warn" role="status">
          <span className="spinner spinner-warn" aria-hidden="true" />
          <span>
            连接中断，正在重连… {sync.reconnectAttempt}/{reconnectMax}
          </span>
        </div>
      ) : null}

      <div className="progress-block">
        <div className="progress-line">
          <span className="progress-status">
            正在同步… 目录 {formatProgress(sync.foldersScanned, sync.foldersTotal)} · 正文{' '}
            {formatProgress(sync.notesDone, sync.notesTotal)}
          </span>
          <span className="progress-percent">{percent !== null ? `${percent}%` : '请稍候'}</span>
        </div>
        <div
          className={`progress-track${percent === null ? ' is-indeterminate' : ''}`}
          role="progressbar"
          aria-label="首次同步进度"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
        >
          <span className="progress-fill" style={percent !== null ? { width: `${percent}%` } : undefined} />
        </div>
      </div>

      <p className="status-note status-note-strong">同步完成后即可浏览与搜索；期间请稍候。</p>
      <p className="status-foot-note">
        仅拉取 .md / .note 正文；图片、附件与不支持类型不会读取。凭据失效（401 / 10002）会立即停止同步并提示更新 Key。
      </p>
    </OnboardingShell>
  );
}

/** 启动加载骨架：已有缓存时先显示三栏结构；超过约 150ms 未就绪才叠加「正在加载本地数据…」。 */
export function BootSkeleton({ slow }: { slow: boolean }) {
  const treeRows = [64, 48, 58, 44, 70, 50, 60, 46, 54];
  const listRows = [72, 54, 64, 48, 60, 56, 68, 50];
  return (
    <div className="app app-skeleton" aria-busy="true" aria-label="正在加载本地数据">
      <header className="topbar">
        <div className="brand">
          <BrandIcon size={30} />
          <span className="brand-name">有道云笔记 · 本地只读</span>
        </div>
        <div className="sk sk-search" aria-hidden="true" />
        <div className="topbar-right" aria-hidden="true">
          <div className="sk sk-status" />
          <div className="sk sk-btn" />
          <div className="sk sk-btn sk-btn-sm" />
        </div>
      </header>
      <div className="workspace" aria-hidden="true">
        <aside className="pane tree-pane">
          <div className="tree-head">
            <h2 className="pane-kicker">目录</h2>
          </div>
          <div className="sk-stack sk-tree">
            {treeRows.map((width, index) => (
              <div key={index} className="sk sk-row" style={{ width: `${width}%` }} />
            ))}
          </div>
        </aside>
        <section className="pane list-pane">
          <div className="list-header">
            <div className="sk sk-title" />
            <div className="sk sk-sub" />
          </div>
          <div className="sk-stack sk-list">
            {listRows.map((width, index) => (
              <div key={index} className="sk-item">
                <div className="sk sk-row" style={{ width: `${width}%` }} />
                <div className="sk sk-row-sm" style={{ width: `${Math.max(28, width - 22)}%` }} />
              </div>
            ))}
          </div>
        </section>
        <section className="pane reader-pane">
          <div className="reader-inner sk-reader">
            <div className="sk sk-row-sm" style={{ width: '28%' }} />
            <div className="sk sk-reader-title" />
            <div className="sk sk-row" style={{ width: '92%' }} />
            <div className="sk sk-row" style={{ width: '86%' }} />
            <div className="sk sk-row" style={{ width: '74%' }} />
            <div className="sk sk-reader-title sk-reader-title-sm" />
            <div className="sk sk-row" style={{ width: '90%' }} />
            <div className="sk sk-row" style={{ width: '84%' }} />
            <div className="sk sk-row" style={{ width: '66%' }} />
          </div>
        </section>
      </div>
      {slow ? (
        <div className="loading-pill" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>正在加载本地数据…</span>
        </div>
      ) : null}
    </div>
  );
}

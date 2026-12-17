import type { KeyboardEvent, RefObject } from 'react';
import type { StatusDTO } from '../../../shared/types';
import { formatProgress, formatTime } from '../format';
import { BrandIcon, CloseIcon, RefreshIcon, SearchIcon, SettingsIcon } from '../icons';

interface TopBarProps {
  searchInput: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchInputChange: (value: string) => void;
  onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
  status: StatusDTO;
  lastSuccessAt: string | null;
  failedCount: number;
  syncRunning: boolean;
  refreshBusy: boolean;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

/** 全局顶栏：应用名、本地搜索、刷新、设置、同步状态（S1/S6）。 */
export function TopBar({
  searchInput,
  searchInputRef,
  onSearchInputChange,
  onSearchKeyDown,
  onClearSearch,
  status,
  lastSuccessAt,
  failedCount,
  syncRunning,
  refreshBusy,
  onRefresh,
  onOpenSettings
}: TopBarProps) {
  const sync = status.sync;
  const reconnect = syncRunning && sync.reconnectAttempt > 0;
  const reconnectMax = sync.reconnectMax > 0 ? sync.reconnectMax : 3;
  const keyInvalid = sync.state === 'key_invalid' || sync.error?.code === 'key_invalid';

  let statusText: string;
  let dotTone: 'ok' | 'warn' | 'danger' | 'running';
  if (syncRunning) {
    if (reconnect) {
      statusText = `连接中断，正在重连… ${sync.reconnectAttempt}/${reconnectMax}`;
      dotTone = 'warn';
    } else {
      statusText = `正在同步… 目录 ${formatProgress(sync.foldersScanned, sync.foldersTotal)}`;
      dotTone = 'running';
    }
  } else {
    statusText = `上次成功同步 ${formatTime(lastSuccessAt)} · 本地副本`;
    if (keyInvalid) dotTone = 'danger';
    else if (sync.state === 'error' || !status.keyConfigured) dotTone = 'warn';
    else dotTone = 'ok';
  }

  const refreshDisabled = syncRunning || refreshBusy;
  const refreshTitle = syncRunning
    ? '正在同步，无法重复触发'
    : refreshBusy
      ? '正在开始同步…'
      : status.keyConfigured
        ? '立即同步云端到本地副本（本地数据始终可读）'
        : '尚未配置 API Key，点击设置后刷新';

  return (
    <header className="topbar">
      <div className="brand" title="有道云笔记 · 本地只读">
        <BrandIcon size={30} />
        <span className="brand-name">有道云笔记 · 本地只读</span>
      </div>

      <div className="searchbox" role="search">
        <span className="searchbox-ico" aria-hidden="true">
          <SearchIcon size={16} />
        </span>
        <input
          ref={searchInputRef}
          className="search-input"
          type="text"
          value={searchInput}
          onChange={(event) => onSearchInputChange(event.target.value)}
          onKeyDown={onSearchKeyDown}
          placeholder="搜索标题与正文…"
          aria-label="搜索本地已同步笔记的标题与正文"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {searchInput !== '' ? (
          <button type="button" className="search-clear" onClick={onClearSearch} aria-label="清空搜索并返回目录" title="清空搜索并返回目录">
            <CloseIcon size={14} />
          </button>
        ) : null}
      </div>

      <div className="topbar-right">
        <div className="sync-area" title="本地只读副本状态">
          <span className={`sync-dot sync-dot-${dotTone}`} aria-hidden="true" />
          <span className="sync-text" role="status" aria-live="polite">
            {statusText}
          </span>
          {failedCount > 0 ? (
            <span
              className="failed-chip"
              title="上次成功同步中有笔记正文读取失败；列表中带 ⚠ 标记。可点「刷新」重试。"
            >
              <span className="warn-glyph" aria-hidden="true">
                ⚠
              </span>{' '}
              {failedCount} 篇读取失败
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="btn btn-secondary top-btn"
          onClick={onRefresh}
          disabled={refreshDisabled}
          aria-label="刷新"
          title={refreshTitle}
        >
          <RefreshIcon size={16} className={refreshDisabled ? 'spin' : ''} />
          <span>刷新</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary top-btn"
          onClick={onOpenSettings}
          aria-label="设置"
          title="设置（本地数据、凭据、清空缓存）"
        >
          <SettingsIcon size={16} />
          <span>设置</span>
        </button>
      </div>
    </header>
  );
}

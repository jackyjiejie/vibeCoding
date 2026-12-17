import type { StatusDTO } from '../../../shared/types';
import { formatTime, trimReason } from '../format';
import { AlertCircleIcon, KeyIcon, WarningIcon } from '../icons';

export type BannerActionKind = 'update-key' | 'set-key' | 'retry' | 'dismiss';

export interface BannerAction {
  label: string;
  kind: BannerActionKind;
  primary?: boolean;
}

export interface BannerInfo {
  signature: string;
  tone: 'danger' | 'warn';
  icon: 'key' | 'warn' | 'offline';
  text: string;
  actions: BannerAction[];
}

/**
 * S6 顶部常驻横幅（有快照时）：
 * - Key 失效（401/10002）→ 停止同步 + 更新 Key / 稍后
 * - 离线 → 无法连接云端 + 重试
 * - 同步失败 → 保留上次数据 + 重试
 * - 未配置 Key（有缓存）→ 设置 API Key
 * 同步进行中不显示横幅（顶栏显示同步进度）。
 */
export function deriveBanner(
  status: StatusDTO,
  lastSuccessAt: string | null,
  dismissedSignature: string | null
): BannerInfo | null {
  const sync = status.sync;
  if (sync.state === 'running') return null;
  const successTime = formatTime(lastSuccessAt);
  const keyInvalid = sync.state === 'key_invalid' || sync.error?.code === 'key_invalid';

  if (keyInvalid) {
    const signature = `key_invalid|${sync.error?.at ?? ''}|${lastSuccessAt ?? ''}`;
    if (signature === dismissedSignature) return null;
    return {
      signature,
      tone: 'danger',
      icon: 'key',
      text: `API Key 已失效（401 / 10002），已停止同步。当前显示本地副本（上次成功同步 ${successTime}）。`,
      actions: [
        { label: '更新 API Key', kind: 'update-key', primary: true },
        { label: '稍后', kind: 'dismiss' }
      ]
    };
  }

  if (sync.state === 'error') {
    if (sync.error?.code === 'offline') {
      return {
        signature: `offline|${sync.error?.at ?? ''}`,
        tone: 'warn',
        icon: 'offline',
        text: `无法连接云端，正在显示本地副本（${successTime}）。`,
        actions: [{ label: '重试', kind: 'retry', primary: true }]
      };
    }
    const reason = trimReason(sync.error?.message, '未知错误');
    return {
      signature: `sync_failed|${sync.error?.at ?? ''}`,
      tone: 'warn',
      icon: 'warn',
      text: `同步失败：${reason}。已保留上次成功同步（${successTime}）的本地数据。`,
      actions: [{ label: '重试', kind: 'retry', primary: true }]
    };
  }

  if (!status.keyConfigured) {
    return {
      signature: `no_key|${lastSuccessAt ?? ''}`,
      tone: 'warn',
      icon: 'key',
      text: `尚未配置 API Key，无法同步；当前显示本地副本（${successTime}）。`,
      actions: [{ label: '设置 API Key', kind: 'set-key', primary: true }]
    };
  }

  return null;
}

interface BannerProps {
  banner: BannerInfo;
  onAction: (kind: BannerActionKind) => void;
}

export function Banner({ banner, onAction }: BannerProps) {
  return (
    <div className={`banner banner-${banner.tone}`} role={banner.tone === 'danger' ? 'alert' : 'status'}>
      <div className="banner-inner">
        <span className="banner-ico" aria-hidden="true">
          {banner.icon === 'key' ? <KeyIcon size={17} /> : banner.icon === 'offline' ? <AlertCircleIcon size={17} /> : <WarningIcon size={17} />}
        </span>
        <p className="banner-text">{banner.text}</p>
        <div className="banner-actions">
          {banner.actions.map((action) => (
            <button
              key={action.kind}
              type="button"
              className={`btn btn-sm ${action.primary ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onAction(action.kind)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

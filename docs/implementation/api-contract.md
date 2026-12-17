# 实现契约：浏览器 ↔ 本地服务

本文件是实现内部约定；产品行为以 `docs/specs/youdao-local-reader.md` 为准。共享类型见 `shared/types.ts`，搜索/排序纯逻辑见 `shared/search.ts`（前后端共用，前端搜索不得再发请求）。

## 运行形态

- 后端默认 `http://127.0.0.1:4310`，只绑定 `127.0.0.1`。
- 前端 Vite 开发服务器 `http://127.0.0.1:5173`，`/api` 代理到后端；生产构建由后端静态托管（同源，`http://127.0.0.1:4310`）。
- 页面只与 `127.0.0.1` 通信，不加载外部字体/图片/脚本。 
- 所有 API 以 JSON 交互。错误响应统一为 `{ error: { code: string, message: string } }`。

## 状态模型（前端据此驱动 S1–S7 / 21 项状态）

`GET /api/status` 返回 `StatusDTO`：

```ts
interface StatusDTO {
  keyConfigured: boolean;
  snapshot: {
    exists: boolean;
    lastSuccessAt: string | null; // ISO
    noteCount: number;
    folderCount: number;
    readableCount: number;
    unsupportedCount: number;
    failedCount: number;
    sizeBytes: number;
    path: string; // 实际缓存目录
  };
  sync: {
    state: 'idle' | 'running' | 'error' | 'key_invalid';
    phase: 'enumerating' | 'fetching' | 'committing' | null;
    startedAt: string | null;
    finishedAt: string | null;
    foldersScanned: number;
    foldersTotal: number | null;
    notesDone: number;
    notesTotal: number | null;
    reconnectAttempt: number; // >0 时显示「连接中断，正在重连… {n}/3」
    reconnectMax: number;     // 3
    error: { code: 'key_invalid' | 'offline' | 'sync_failed'; message: string; at: string } | null;
  };
}
```

推导规则：
- 无快照 & `keyConfigured=false` → S2 未配置 Key（整屏 + 设置 API Key）。
- 无快照 & `sync.state='running'` → S2 首次同步中（进度、重连提示；显示重连提示时优先于进度文案或并行显示均可）。
- 无快照 & `sync.state='error'` → S2 首次同步失败；`sync.error.code='offline'` 时原因显示离线/无法连接云端，否则显示 `sync.error.message`；401/10002 时给 [设置 API Key]。
- 无快照 & `sync.state='key_invalid'` → 首次同步失败/Key 失效；整屏 + [设置 API Key]/[重试]。
- 有快照 → 主界面立即渲染本地数据；`sync.state='running'` 时顶栏显示同步中、⟳ 禁用；结束后回到 idle 或显示 S6 横幅（error / key_invalid / 未配置 Key）。
- 有快照 & `keyConfigured=false` → S6 横幅「尚未配置 API Key，无法同步；当前显示本地副本（{时间}）。」+ [设置 API Key]。
- 有快照 & `sync.state='key_invalid'` → S6 横幅「API Key 已失效（401 / 10002），已停止同步。当前显示本地副本（上次成功同步 {时间}）。」+ [更新 API Key] [稍后]。
- 有快照 & `sync.state='error'`：`error.code='offline'` → 「无法连接云端，正在显示本地副本（{时间}）。」+ [重试]；否则「同步失败：{原因}。已保留上次成功同步（{时间}）的本地数据。」+ [重试]。
- 启动加载：仅在已有快照且前端尚未取到 library 时出现；超过约 150ms 未就绪才显示「正在加载本地数据…」，之前显示界面骨架（不要闪屏）。
- 同步完成后若 `snapshot.lastSuccessAt` 变化，重新 `GET /api/library` 并更新界面；尽量保留当前选中目录/笔记（若仍存在），当前阅读若被删除则关闭。
- 轮询：仅当 `sync.state='running'` 时每 ~500ms 拉一次 `/api/status`，代次/定时器要清理；不要空闲轮询。手动操作后也可立即刷新状态。
- 设置/清除/保存 Key 等操作后需要重新拉 status/library，而不是只改本地状态。

## 端点

### `GET /api/status`
返回 `StatusDTO`。

### `GET /api/library`
返回 `LibraryDTO`（`syncedAt, rootId, counts, folders, notes`）。无快照时 404 `{error:{code:'no_snapshot',message:'本地暂无已同步快照'}}`。每个 note 已包含正文（`content`）、`readFailed`、`lastReadError`、`contentFetchedAt`、`folderPath`、`title`、`type`、`supported`、`unsupportedReason` 等。前端搜索/阅读/列表全部基于此内存对象，**输入搜索时不发任何请求**。

### `PUT /api/credentials`
请求体：`{ "apiKey": "..." }`。服务端先通过 MCP initialize 校验 Key（不落日志），校验通过后写入 Windows 凭据管理器、更新内存 Key，并启动一次同步；返回 `{ ok: true, status: StatusDTO }`（200）。校验结果：
- 401/10002 → HTTP 400 `{error:{code:'invalid_key',message:'API Key 无效或已失效，请重新获取'}}`，不保存、不启动同步。
- 网络不可达/校验超时 → HTTP 503 `{error:{code:'cloud_unreachable',message:'无法连接云端，未能验证 API Key，请稍后重试'}}`，不保存。
- 空 Key/非法 JSON → HTTP 400 `{error:{code:'invalid_request',message:'请输入 API Key'}}`。
- 保存成功但同步随后失败，由 status 的 sync 状态表达。若更新 Key 时已有同步在跑，应取消旧同步并开始新同步。

### `POST /api/sync`
手动触发同步。无 Key → 400 `{error:{code:'no_key',message:'尚未配置 API Key'}}`。同步进行中 → 幂等忽略，返回 `{ ok:true, started:false, status: StatusDTO }`。否则启动并返回 `{ ok:true, started:true, status: StatusDTO }`。

### `DELETE /api/cache`
清空本地缓存（不删凭据）：若有同步在跑先取消；删除快照/失败清单/占用；若仍配置 Key，自动启动一次同步（随后 401 也会以 key_invalid 状态体现）；返回 `{ ok:true, status: StatusDTO }`。前端清空成功后立即关闭当前阅读、清除内存 library，进入首次同步界面/流程。

### 其他
- `GET /api/health` → `{ ok: true }`（可选，用于启动检测）。
- 不允许任何写云端/调用写工具的接口；浏览器不直接接触 API Key（只在设置弹窗提交给上述 PUT）。

## 前端实现约束

- 只用 `web/` 下代码；可读 `docs/specs/youdao-local-reader.md`、`shared/`、本契约；不要改 `server/`、根配置、`shared/`。需要契约变更先报告。
- 搜索用 `shared/search.ts` 的 `searchLibraryNotes` + `TYPE_FILTER_LABELS`；排序用 `compareNames`；不要另写一套搜索/排序逻辑。
- 类型判定/标签用 `shared/types.ts`。
- Markdown 用 `react-markdown` + `remark-gfm`；禁用 raw HTML（`skipHtml`），自定义 `img` 不渲染 `<img>` 也不发起请求；外链 `target="_blank" rel="noopener noreferrer"`；不要用 `dangerouslySetInnerHTML`。 
- 不写 `localStorage`/`sessionStorage`/`cookie`，尤其不存 Key；不加载外部资源/字体。
- 按规格 §8 实现 S1–S7、21 项状态与 7 条流程；文案语义需一致。
- 页面最小宽度按 ≥1100px 设计；在更窄窗口不能崩坏（允许出现横向滚动/提示），不承诺移动端。
- Vite config：host 127.0.0.1、port 5173、strictPort、proxy `/api` → `http://127.0.0.1:4310`。
- 构建脚本已配置为 `tsc --noEmit && vite build`，请确保 `npm.cmd run typecheck -w web` 与 `npm.cmd run build -w web` 通过（PowerShell 下 npm.ps1 受策略限制时用 `cmd /c "npm.cmd ..."`）。

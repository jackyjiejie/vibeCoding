# 有道云笔记 · 本地只读

在本机运行的只读有道云笔记查看器：用官方 MCP/CLI 的 API Key 将个人账号中可读的 `.md` / `.note` 笔记同步为本地副本，提供三栏目录浏览、Markdown/纯文本阅读与本地全文搜索，全程不修改云端数据。

产品行为与验收口径以 [`docs/specs/youdao-local-reader.md`](docs/specs/youdao-local-reader.md)（v1.0，2026-12-17）为准；实现内部契约见 [`docs/implementation/api-contract.md`](docs/implementation/api-contract.md)。

实施侧自测与独立复核记录见 [`docs/implementation/acceptance-report.md`](docs/implementation/acceptance-report.md)；最终人工验收仍以规格 §13 为准。

## 功能

- 官方 MCP/CLI（网易智能开发者平台）API Key 接入；只调用 `listNotes`、`getNoteTextContent` 与 MCP 握手，不调用写工具。
- 本地只读快照（`%LOCALAPPDATA%\youdao-local-reader\snapshot.json`）；启动后台同步一次 + 手动刷新；同步单飞、完成才原子替换、离线可读可搜。
- 三栏工作台：目录树（含「全部笔记」与根目录「我的笔记」）｜笔记列表｜阅读区。
- 阅读：`.md` 按 GFM 渲染；`.note` 按纯文本预格式化显示；`.lxtable` / `.mindmap` 保留条目并标注「不支持阅读」；图片/附件不加载。
- 本地全文搜索：标题 + 正文、空白分词 AND、拉丁大小写不敏感、标题命中优先；类型筛选与「仅当前目录」。
- 凭据：只存 Windows 凭据管理器（通用凭据 target `youdao-local-reader:api-key`）；项目目录、日志、历史与 issue 不写入 Key；清空缓存不删除 Key。
- 只读与本地安全：服务只监听 `127.0.0.1`；校验 Host/Origin；不加载任何外部字体、图片、脚本；无遥测。

明确不做：任何写回云端/批量整理、多用户/远程访问、移动端、导出备份、AI 功能、`.lxtable`/`.mindmap` 正文、图片/附件、标签/置顶、回收站、历史版本、加密笔记、待办、云端 `searchNotes`、Web 登录态/Cookie。完整列表见规格 §15。

## 环境要求

- Windows 10/11（x64）。
- Node.js **22.20 LTS** 与随附的 npm（本机已通过 nvm 安装 `22.20.0`）。不要用 Node 18。
- 最新稳定版 Chrome 或 Edge；窗口宽度 ≥ 1100px。
- 已绑定手机号的有道云笔记个人账号，以及在 [网易智能开发者平台](https://mopen.163.com/) 获取的 MCP API Key（Key 含写入权限，应用仅按只读白名单调用）。

> PowerShell 若禁止运行 `npm.ps1`（执行策略限制），请使用 `npm.cmd`（如 `npm.cmd run dev`），或在 `cmd` 中运行。

## 启动

```powershell
nvm use 22.20.0
node -v    # 应输出 v22.20.0
npm install
npm run dev
```

开发模式下：

- 前端：<http://127.0.0.1:5173>
- 后端：`http://127.0.0.1:4310`（Vite 的 `/api` 代理到此处）

首次打开：点击「设置 API Key」，粘贴 Key → 保存并同步。Key 被写入 Windows 凭据管理器；首次同步会遍历目录树并逐篇读取正文，完成后可离线浏览、搜索、阅读。

常用脚本：

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 同时启动后端（4310）与 Vite 前端（5173） |
| `npm run build` | 类型检查并构建前端到 `web/dist` |
| `npm start` | 启动后端；若存在 `web/dist`，同源托管页面（<http://127.0.0.1:4310>） |
| `npm test` | 运行后端单元测试（搜索、快照、同步、API） |
| `npm run typecheck` | 后端与前端 TypeScript 类型检查 |

生产式本地运行：

```powershell
npm run build
npm start
# 打开 http://127.0.0.1:4310
```

## 数据与安全

- **本地缓存**：`%LOCALAPPDATA%\youdao-local-reader\snapshot.json`（明文保存在当前用户目录；不含 API Key）。设置里可查看占用/路径、重新同步、清空本地缓存。
- **凭据**：`youdao-local-reader:api-key`（Windows 凭据管理器通用凭据）。应用内更新 Key 时先通过 MCP initialize 校验；401/10002 直接拒绝保存并提示「API Key 无效或已失效，请重新获取」。失效 Key 不会触发无限重试。
- **只读边界**：客户端只放行 `listNotes`、`getNoteTextContent`；同步只读本地快照；浏览器只访问本地 `/api`。
- **网络与页面**：仅与 `127.0.0.1` 通信；`/api` 校验 Host/Origin；不设置 CORS 响应头；不加载外部资源。
- **日志**：应用日志不包含 Key 或笔记正文；仅记录启动、同步/重连等操作事实。
- 研究笔记在独立分支 `research/youdao-read-access` 与 `research/youdao-data-model`，未合并入 main。

## 目录结构

```text
.
├─ server/                 Fastify 本地服务
│  ├─ src/mcpClient.ts       官方 MCP SSE 只读客户端（重连/有限重试）
│  ├─ src/credentials.ts     Windows 凭据管理器读写
│  ├─ src/readerService.ts   单飞同步、快照状态、Key 校验与清理
│  ├─ src/snapshot.ts        快照存储（原子替换）与 Library DTO
│  ├─ src/app.ts             本地 HTTP API、Host/Origin 校验、静态托管
│  └─ scripts/credential-manager.ps1
├─ web/                    React + Vite 前端
├─ shared/                 前后端共享类型、搜索与排序
├─ docs/specs/             规格 v1.0
├─ docs/implementation/    实现契约
└─ docs/research/          研究笔记（位于独立 research 分支，不在 main）
```

## 已知边界

- 官方 MCP 路径不支持读取 `.lxtable`、`.mindmap` 及未知类型正文；也不提供图片/附件、标签、置顶、回收站、历史版本、加密笔记等能力。
- 个别笔记可能被官方接口返回「获取笔记内容失败」（本机当前账号中为 15 篇 `.md`）。这类笔记保留条目并在列表显示 ⚠；无旧正文时阅读区显示错误态，不中断整次同步。稍后点顶栏「刷新」可重试。
- `listNotes` 的版本语义、实际分页上限、官方配额/限流与 SSE 断线频率未公开；当前实现每次同步全量读取可读正文，并在有限重试/重连耗尽时保留旧快照。
- 仅保证 Windows 10/11 x64 + Node 22.20 LTS + 当前 Chrome/Edge；不承诺其他平台/浏览器。
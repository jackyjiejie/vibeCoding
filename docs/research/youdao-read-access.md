# 个人有道云笔记只读接入路径调研（research 票 #7）

- 观察日期：2026-12-17（Asia/Shanghai）。下文所有“本次/实测/现行”均指这一天；GitHub 仓库的 pushed_at 等元数据也于该日通过 GitHub API 读取。
- 范围：在**只读、不改动云端数据**的前提下，读取 note.youdao.com 个人账号数据的可行路径（官方 API/OAuth、Web 登录态接口、桌面客户端本机数据与导出、第三方客户端/浏览器扩展/开源项目）。
- 方法：阅读官方文档与帮助中心、官方 Web 前端静态 JS、官方/第三方公开源码、公开 issue；在不登录、不使用任何账号或凭据的前提下，对公开端点做少量无凭据探测。二手文章只作为线索并单独标注。
- 既有资料说明：**仓库目前只有空的 `README.md` 和 `docs/agents/workspace.yaml`，没有可复用的既有研究笔记；本笔记是新查所得，不依赖、也不假装存在旧笔记。**
- 本笔记只陈述事实与可行选项，**不替用户做产品选型或范围决定，不选路线**。

## 0. 结论速览

| 路径 | 认证 | 性质 / 现行状态 | 能读到 | 拿不到 / 明显限制 | 证据强度 |
| --- | --- | --- | --- | --- | --- |
| 官方旧 OpenAPI（OAuth 1.0a/2.0） | ConsumerKey/Secret + OAuth 1.0a 或 OAuth 2.0 accessToken | 官方文档仍在，但官网明确“**已停止新增申请**”；存量 Key 是否可用未验证 | 用户信息、同步笔记本、笔记内容（标记语言/XML 等）、附件下载、分享发布 | 无搜索接口；无 Markdown 接口；本地笔记本不可见；回收站/已删除笔记不可见；无公开的数值配额 | 高（官方文档 + 无凭据探测） |
| 官方新接口：网易智能开发者平台 API Key + MCP over SSE / YoudaoNote CLI | `x-api-key`（MCP/CLI）；手机号登录平台获取 | 官方在役；定位为替代旧 OpenAPI 的推荐集成方式；官方 MCP 文档与 CLI 文档均在更新 | 目录分页、笔记文本、搜索（标题+正文，15 条/页）、最近收藏（≤50）、待办、回收站/历史未见于官方 MCP 文档 | 未见只读 Key 或只读 scope；API Key 拥有写入权限；配额/限流/计费未公开；二进制附件/图片下载未见工具；非 md 笔记读回为纯文本（isRaw=false） | 高（官方文档 + 401 探测 + 第三方 live tools/list） |
| Web 端登录态内部接口（Cookie + cstk） | `YNOTE_CSTK` + `YNOTE_LOGIN` + `YNOTE_SESS`，请求附带 `cstk` 参数 | 非公开接口，随 Web 前端发布而变；当前可用（2026-12-17 前端代码与多款 2026 年工具均在使用） | 目录树、笔记正文/原文件、搜索、最近、回收站、历史版本、图片/附件资源、账号信息 | 无官方支持/SLA；登录有图形验证码；Cookie 会过期；大目录单次列表上限约 1000；第三方工具使用可能违反服务条款 | 高（现网 Web JS + 多源码 + issue） |
| 桌面客户端长效令牌 `YNOTE-PC`（Client Token） | `YNOTE-PC`；客户端自生成 `YNOTE_CSTK`，经 `/login/acc/pe/getsess` 换短期 `YNOTE_SESS` | 非官方文档路径；第三方同步插件已实现并自动刷新会话；令牌获取方式未见官方说明 | 与 Web 登录态接口相同（换取短期会话后调用 Web 接口） | 令牌可能长期有效、等同密码；无官方文档；需从桌面客户端/抓包等途径取得 | 中（第三方源码，未实际验证） |
| 桌面客户端本机缓存 | 无（直接读本地文件） | 新版 Electron 客户端（ynote-desktop）+ 旧版 YNote 两套布局；本地 SQLite 未加密（据第三方源码/文章） | 已同步/已缓存的目录、标题、正文、部分附件；搜索索引；新版编辑器本地 JSON/Markdown 文件 | 只含本机已缓存内容；图片/附件常不完整；路径与 schema 随版本变化；官方未文档化新版路径；旧版/新版边界待确认 | 中（第三方源码为主；新版路径无官方文档） |
| 官方“数据全部导出” | 客户端登录 + 会员/免费次数 | 官方会员页明示：免费 3 个月 1 次，会员无限次；导出为只读操作 | 账号全部数据（以客户端导出能力为准） | 有次数限制；格式与当前 UI 路径未在官方现行文档核实；旧 FAQ 仅称支持 enex/ynote；导出后可能仍需第三方工具转 Markdown | 中高（官方会员页 + 旧 FAQ；格式/流程部分为二手） |
| 第三方导出器 / 浏览器扩展 / Obsidian 插件 | 各自复用上述 Cookie、`YNOTE-PC` 或 MCP API Key | 活跃开源项目多，但均非官方；部分自动拉起浏览器登录抓 Cookie | 视实现：全量导出、目录同步、剪藏写入、MCP 能力 | Cookie 过期需重新登录；列表分页/格式转换/图片外链等坑；凭据可能明文落盘；存在服务条款风险 | 中（源码/README/issue；部分为二手） |

## 1. 官方旧 OpenAPI（OAuth 1.0a / 2.0）

### 1.1 现行可用性与入口

- 官方开放平台页面、开发指南、API 文档、附件授权页（2026-12-17 均可访问）顶部均显示：**“⚠️ 温馨提示：有道云笔记 OpenAPI 已停止新增申请”**，并推荐改用 YoudaoNote Skills（OpenClaw 版），附“网易智能开发者平台（获取 API Key）”入口 [S1][S2][S3][S4]。
- 申请表单（`action="http://note.youdao.com/oauth/applycm"` 等）仍保留在页面 HTML 中，但公告明确停止新增申请 [S2][S4]；本次没有提交申请，无法验证表单是否仍被处理。
- 本次无凭据探测（2026-12-17）：
  - `GET https://note.youdao.com/yws/open/user/get.json` 返回 HTTP 500，body 为 `{"canTryAgain":false,"scope":"CLIENT","error":"1024","message":"Message[OAUTH_PROBLEM_EXCEPTION]: consumer_key_miss",...}` [S30]。说明该旧 OpenAPI 路由仍在提供服务、并执行 OAuth 校验。
  - `GET https://note.youdao.com/oauth/authorize2` 返回 302，跳转 `/oauth/login?back_url=...` [S30]。说明 OAuth 2.0 授权入口仍在。
- 官方公告只说“停止新增申请”，**没有宣告存量应用下线**；存量 ConsumerKey 是否仍能正常调用、旧应用是否仍被维护，本次无 Key 无法验证（未知）。

### 1.2 申请条件与授权

- 申请需提交申请人/组织类型、应用名称、回调域名、应用类型（浏览器插件/应用、iOS/Android/Windows/macOS/其他）、应用图标、应用详细描述，并同意《有道云笔记开发政策》；官方称收到申请后 2 个工作日内联系 [S2]。当前新增通道已关闭 [S1][S2]。
- 授权支持 OAuth 1.0a 与 OAuth 2.0，推荐 OAuth 2.0；线上 baseURL 为 `note.youdao.com`，测试环境为 `notesandbox.youdao.com` [S3]。
- OAuth 1.0a 流程与端点：`/oauth/request_token`（GET）→ `/oauth/authorize`（用户登录并授权）→ `/oauth/access_token`（GET，换取 Access Token/Secret）[S3]。
- OAuth 2.0：`/oauth/authorize2` 获取 code；用 `client_id`、`client_secret`、`grant_type=authorization_code`、`redirect_uri`、`code` 调 `/oauth/access_token` 换 `accessToken`；OAuth 1.0a 的 token 可通过 `/oauth/access2` 置换为 OAuth 2.0 accessToken（置换后旧 token 失效）[S3]。
- 调用方式：普通 GET/POST 加 `oauth_token` 参数；`multipart/form-data` 的 POST 需加 `Authorization: OAuth oauth_token="..."` 头；OAuth 2.0 访问需使用 HTTPS [S3]。
- 文档称 Access Token “通常具有一定的有效期”，过期需重新授权，但**未给出具体时长** [S3]（未知）。

### 1.3 内容范围与读取端点

- 数据模型：用户、笔记本（文档称仅支持一层、不支持嵌套）、笔记（超文本 + 附件 + 标题/作者/来源/时间等属性）、附件 [S3]。
- 读取类端点（依据 API 文档的端点清单与说明）[S3]：
  - 用户信息：`/yws/open/user/get.json`
  - 全部笔记本：`/yws/open/notebook/all.json`
  - 指定笔记本下笔记列表：`/yws/open/notebook/list.json`（POST，参数 `notebook`；只返回笔记路径，不含内容）
  - 笔记内容：`/yws/open/note/get.json`
  - 附件下载：`/yws/open/resource/download/...`
  - 分享发布：`/yws/open/share/publish.json`
- 写入/管理类端点（说明该 OpenAPI 的权限并非只读）：笔记 create/update/delete/move；笔记本 create/delete；附件 upload；分享 publish [S3]。
- 明确拿不到 / 不覆盖：
  - **本地笔记本**不上传服务器，OpenAPI 只能访问同步笔记本 [S3]。
  - **回收站/已删除笔记**不可通过 OpenAPI 访问 [S3]。
  - 端点清单中**没有搜索接口**，也**没有 Markdown 专用接口**；笔记正文按有道自己的标记语言/XML 等格式返回。开源导出项目作者也提到旧 OpenAPI “N 多年没更新”“没有 Markdown 文件的接口” [S16]。
  - 附件限制：不支持 exe、com、cmd、bat、sys，大小限制 100MB；文档提到笔记附件可下载，但未提全文检索/历史版本/待办/回收站等 [S3]。
- 只读可行性：用 accessToken 只调用上述读取端点即可不改云端数据；但 Token 本身带有写入端点权限（文档未定义只读 scope）[S3]。官方开发政策要求保持数据完整性、不得技术滥用 [S2]。

### 1.4 配额、频率与开发政策

- API 文档**未给出 QPS、每日调用量等数值配额**；官方开发政策写的是“访问需在合理的频度之内”，若发现试图超过或规避频度限制、影响稳定性，应用可被暂时或永久封禁 [S2][S3]。
- 开发政策其他限制 [S2]：
  - 使用前需提交审核信息并通过审核；
  - 客户端程序不能缓存有道云笔记数据；
  - 禁止向第三方销售、分发、再授权、重新分配、提供或传送数据；禁止用“有道/有道云笔记”命名产品；禁止用于第三方商业网站导流；
  - 有道可监控 API 使用、可随时要求删除数据、可随时终止 API 服务；
  - 不得存储、更改、反编译、反向工程或反汇编 API 与数据。
- 结论：**没有公开数值配额**；存在“合理频度”原则性限制与审核/封禁条款（未知具体阈值）。

### 1.5 小结

- 对“只读读取个人账号”：若已有存量 ConsumerKey，理论上可按 OAuth 读取用户/笔记本/笔记/附件；无搜索、无 Markdown、无本地笔记本/回收站。
- 对新用户：**官方已停止新增申请**，目前不能以新申请获得该路径 [S1][S2][S3]。
- 稳定性：文档长期未更新、项目生态老旧；官方保留随时终止权 [S2]；证据强度高（官方文档）但“存量可用性”未知。

## 2. 官方新接口：网易智能开发者平台 API Key + MCP over SSE / YoudaoNote CLI

### 2.1 接入与认证

- 官方 MCP 文档（`https://mopen.163.com/doc`）[S7]：
  - 需要在**网易智能开发者平台**注册并获取 API key；“**目前你只能获取注册手机号下有道云笔记的内容权限**”。
  - MCP Server 采用 SSE：`https://open.mail.163.com/api/ynote/mcp/sse`，请求头 `x-api-key: {api_key}`。
  - 文档面向 Claude 桌面版给出配置示例；同页列出功能与各工具输入/输出说明。
- 官方 OpenClaw/CLI 文档补充 [S5][S6][S9]：
  - 获取 API Key 前需有道云笔记账号**已绑定手机号**；在“MCP 控制台”（`https://mopen.163.com/#/dashboard`）登录后创建/复制 API Key。
  - API Key 只能访问该账号自己的笔记，无法跨账号操作 [S9]。
  - 本次无 Key 探测（2026-12-17）：`GET https://open.mail.163.com/api/ynote/mcp/sse` 返回 HTTP 401，body `{"desc":"authentication failed","error":10002}` [S30]，说明端点现行在役且要求认证。
- 官方 CLI（YoudaoNote CLI）[S5][S6]：
  - 安装：macOS/Linux 一键脚本；Windows 下载预编译包；官方称 Windows 一键安装脚本不支持 Windows。
  - 配置：`youdaonote config set apiKey <KEY>`；配置文件 `~/.youdaonote.json`（Windows 为 `%USERPROFILE%\.youdaonote.json`），其中 `backend` 为 `"mcp"`，`mcp.server` 为上述 SSE 地址；也可用环境变量 `YOUDAONOTE_API_KEY`（优先级最高）[S6]。
  - 官方 Skill 还要求调用时带 `-s ydn`（用于统计）[S26]。

### 2.2 能读到什么（官方文档 + 第三方 live tools/list）

官方 MCP 文档列出的能力 [S7]：

- **获取目录列表**（`listNotes`）：输入 `parentId`（`"0"`=根目录）、`lastId`（分页游标）；返回 `entries`（id、name、version、parentId、dir）与 `totalCount`。
- **获取笔记内容**（`getNoteTextContent`）：输入 `fileId`；返回 `fileId`、`content`、`title`、`isRaw`。第三方实时 tools/list 捕获的 schema 还写明：`isRaw=true` 仅适用于 `.md/.txt` 等原始文本，其余格式“经处理转为纯文本为 false” [S20]。
- **搜索笔记**（`searchNotes`）：输入 `keyword`（支持搜索标题和内容）、`startIndex`（默认 0，第二页传 15）；**每页固定 15 条**；返回 entries 与 totalCount [S7][S20]。
- **最近收藏**（`getRecentFavoriteNotes`）：`limit` 默认 50、最多 50；返回 fileId、title、content、createTime [S7][S20]。
- **待办**：官方 MCP 文档未在“功能”清单列出，但第三方 live tools/list 中存在 `listTodos`、`listTodoGroups`（以及创建/更新/删除待办及分组的工具）；官方 CLI 文档也列出 `todo list` 等 [S5][S20]。
- 官方 CLI 另有 `read` 命令，返回 JSON 含 `content`、`rawFormat`（`md`/`note`/`txt`）、`isRaw`（是否为原始内容）；`recent` 可输出正文（`-c`）与 JSON [S5][S26]。
- 第三方对实时 MCP `tools/list` 的捕获显示共 **21 个工具**（2026-07 仓库快照）[S20]：
  - 读取类：`listNotes`、`searchNotes`、`getNoteTextContent`、`getRecentFavoriteNotes`、`listTodos`、`listTodoGroups`。
  - 写入/管理类：`createNote`、`updateMarkdownNote`、`deleteNote`、`renameNote`、`moveNote`、`createDir`、`createAnyNote`、`clipWebPage`、`clipperSaveWithImages`、`createTodo`/`updateTodo`/`deleteTodo`/`createTodoGroup`/`updateTodoGroup`/`deleteTodoGroup`。
  - 官方文档本身也列“创建笔记/网页剪藏/保存任意类型笔记/带图片网页剪藏”等写能力 [S7]。
- **拿不到 / 未见于官方 MCP 文档**：
  - 未见“下载附件/图片二进制”或“导出原始文件字节”的工具；`getNoteTextContent` 只返回文本，非 Markdown 笔记会被转成纯文本 [S7][S20]。
  - 未见回收站、历史版本、共享列表等读取工具。
  - 官方 MCP 文档未列“待办”工具（但 live tools/list 与 CLI 文档有）[S7][S5][S20]。
- 附：同一平台还提供 `POST https://open.mail.163.com/api/ynote/mcp/uploadAudioNote`（multipart，`x-api-key`）用于创建“语音速记”笔记；官方特别说明路径里的 `/api/ynote/mcp/` 只是路由前缀，不是 MCP 协议；该接口是写入接口，不是读取路径 [S8]。

### 2.3 写入权限、配额与限制

- **没有只读 API Key / 只读 scope 的文档**。官方“语音速记”文档明确写“API Key 拥有笔记写入权限，请勿嵌入客户端、前端页面或公共仓库”，建议由后端持有并代理调用 [S8]；CLI/MCP 工具集包含创建、更新、删除、移动、重命名等写操作 [S5][S7][S20]。因此该路径的凭据在权限上**不是只读**；若只调用读取工具可实现“只用读”，但 Key 泄漏后可被用于写入。
- 配额/限流/计费：官方 MCP 文档 [S7]、CLI 文档 [S5][S6]、帮助中心相关页均**未给出**调用次数、速率、月额度或价格；第三方汇总（二手）也称“服务费用和额度以网易智能开发者平台为准”“未能确认具体调用费用和免费额度” [S29]。本次未登录控制台，具体额度未知。
- 账号范围：只能访问注册手机号绑定的那一个有道云笔记账号；账号须绑定手机号 [S7][S9]。
- 稳定性：由网易官方提供并写入官方帮助中心，2026 年仍在更新（音频接口文档、CLI 1.3.x、Skill 版本 1.0.9）；但平台较新，文档未给 SLA/兼容承诺；接口与工具可能随平台演进。证据强度高（官方文档 + 端点探测），部分工具列表来自第三方捕获。

### 2.4 小结

- 官方现行推荐路径，**申请门槛低**（手机号绑定账号 → 平台获取 API Key），读取能力覆盖目录、正文、搜索、最近收藏、待办。
- 限制：账号级 Key 含写权限；无公开配额；内容读取以文本为主，附件/历史/回收站未覆盖；搜索固定 15 条/页。
- 与旧 OpenAPI 对比：新路径是 API Key + MCP/CLI，不是 OAuth；官方已把新集成引导到该平台 [S1]。

## 3. Web 端登录态内部接口（Cookie / cstk）

> 以下为有道云笔记 Web 前端（Angular 打包产物）与多个开源项目实际使用的内部接口。它们不是公开 API，没有官方文档与 SLA；本次仅阅读前端代码与公开源码，并在未登录状态下探测了错误响应，**没有登录账号实测**。

### 3.1 认证：Cookie/Token 名称与来源

- 浏览器登录 `https://note.youdao.com/web/` 后，Web 端以 Cookie 维持登录态。开源导出器与浏览器扩展确认所需的核心 Cookie 为 [S16][S19][S25]：
  - `YNOTE_CSTK`：短 token（示例形如 `rR_Pejz0`），同时作为 `cstk` 查询/表单参数随请求发送，用于接口校验；Web 前端与扩展也从同域 Cookie 读取它 [S15][S16][S19]。
  - `YNOTE_LOGIN`：登录标识（示例 `3||1649054441155`）[S16]。
  - `YNOTE_SESS`：会话 Cookie，示例形如 `v2|Bdll...` [S16]。
- Web 前端还会使用 `P_INFO`、`S_INFO` 与 `YNOTE_LOGIN` 做登录态/账号变化监控：每秒读取这些 Cookie，变化时调用当前用户信息校正；失败则触发重新登录 [S15]。导出工具用 `P_INFO` 第一段识别真实账号邮箱 [S25]。
- 来源：用户在浏览器登录后，从 DevTools → Network 的请求头 `Cookie` 中复制，或由浏览器扩展/自动化浏览器（Selenium 等）读取同域 Cookie [S16][S25]。
- 登录已升级图形验证码；开源项目明确表示“不能使用账号密码登录，只能使用 Cookies 登录” [S16]。自动化登录工具改为打开浏览器让用户手动登录后抓取 Cookie [S25]。
- `YNOTE_SESS` 的格式有要求：2025-03 的 issue 中，旧 Cookie 的 `YNOTE_SESS` 不是 `v2` 开头，接口返回 207 认证失败；换成 `v2|...` 后恢复 [S17]。说明 Cookie 格式随服务端升级而变化。

### 3.2 目录、笔记、搜索、最近、回收站/历史

以下端点与参数取自 2026-12-17 观察到的 Web 前端 bundle（`https://note.youdao.com/web/main.60e5601dd4fd7691.js`）及开源实现 [S15][S20][S16]：

- **根目录与目录树**
  - 取根/路径：`POST /yws/api/personal/file?method=getByPath&keyfrom=web&cstk={cstk}`，表单 `path=/&entire=true&purge=false` [S16]。
  - 列目录：`GET /yws/api/personal/file/{dirId}?all=true&f=true&len=1000&sort=1&isReverse=false&method=listPageByParentId&keyfrom=web&cstk={cstk}`；返回 `entries`（含 `fileEntry`：id、name、dir、parentId、modifyTimeForSort 等）[S15][S16]。
  - 翻页：第三方方案用 `startIndex` 继续翻页；但 DeppWang 维护者 2026-10 确认当前代码仍是单次请求 `len=1000`、未翻页，大目录（如 >1 万条）会只导出约 1002 项 [S18]。该社区分页补丁未获维护者用大账号验证 [S18]。
  - 最近：`POST /yws/api/personal/file?method=listRecent&offset=...&limit=...` [S15][S20]。
- **搜索**
  - 端点：`POST /yws/api/personal/search`；参数 `method=webSearch`、`kw`（关键词）、`parentId`、`b`（起始）、`l`（条数）；可选 `ostar`（星标）、`withoutShare`、`isSearchInTag`、`sortRules` [S15]。
  - 返回 `entries` 与 `count`；Web 端会过滤掉 `HUBDIR` 等条目 [S15]。
  - 搜索范围：官方 MCP 文档称搜索“支持搜索笔记标题和内容” [S7]；Web 搜索接口的同一能力由前端代码确认存在，但具体命中规则/排序未在公开文档中说明 [S15]。
- **读取笔记内容**
  - Web 端实际调用：`POST /yws/api/personal/sync?method=download`，表单 `fileId`、`version=-1`、`convert=true`、`editorVersion=...`、`editorType=1` [S15]；开源导出器使用同样端点（并带 `_vendor=official-website`、`sev=j1`、`keyfrom=web` 等参数）[S16]。
  - 返回值是笔记原文件内容：可能是 XML、JSON（新版 block 结构）、Markdown 或 HTML 等；导出器按内容判断类型并转 Markdown [S16][S25]。
  - 图片/附件：笔记内图片有道图床链接不能在云笔记外直接显示，需要另行下载资源；开源导出器有图片下载逻辑 [S16][S20]。Web 端还使用 `/yws/api/personal/file/{id}?method=download...`（scan/audio）与 `/yws/api/personal/resource` 等资源路径 [S15]。
  - 也可用 `POST /yws/api/personal/file/{fileId}?method=getById` 取元数据/条目 [S15][S20]。
- **回收站与历史版本**
  - 回收站：Web 端使用 `POST /yws/api/personal/trash`（`method=list` / `method=get`）；第三方 Web provider 也实现了回收站列表/恢复/彻底删除 [S15][S20]。
  - 历史版本：第三方 Web provider 使用 `/yws/api/personal/history` 做历史列表/读取 [S20]；（旧官方 OpenAPI 不可访问回收站/历史 [S3]）。
- **账号信息**
  - `GET /yws/api/self?method=get` 返回用户信息（name、photo 等）；`GET /yws/api/personal/user?method=status`（带 `cstk`）返回存储/会员等状态 [S15][S20][S25]。
- 只读实现方式：仅调用上述读取端点即可不修改云端；但同一 Cookie 会话拥有写入权限（Web 端可创建/更新/删除/移动笔记，调用 `sync?method=push` 等）[S15][S19]。**Cookie 不是只读凭据**。

### 3.3 会话过期表现与刷新

- 直接无凭据探测（2026-12-17）[S30]：
  - `POST /yws/api/personal/search?method=webSearch&...` 未带 Cookie：HTTP **500**，body `{"canTryAgain":false,"scope":"SECURITY","error":"207","message":"Message[AUTHENTICATION_FAILURE]: User token must be authenticated.","objectUser":null}`。
  - `POST /yws/api/personal/sync?method=download` 未带 Cookie：HTTP 500，同一 `error:"207"` 响应。
  - 即：**请求未认证或会话失效时，典型表现是 HTTP 500 + 业务码 207**，不是 HTTP 401。
- Web 前端处理逻辑（来自 bundle）[S15]：
  - HTTP 拦截器发现 `status===500 && error.error==="207"` 时，先请求 `GET /login/acc/pe/getsess?product=YNOTE` 尝试续期，然后重放原请求；若仍失败则抛出错误。
  - 应用启动/bootstrap 捕获到 500 或 `error==="207"` 时，视为未登录并跳转登录页 `https://note.youdao.com/signIn/index.html?...`；登录态监控失败也会触发重新登录 [S15]。
  - 说明：Web 端可在同一浏览器会话内用现有 Cookie 调 `getsess` 续期；但何时续期、Cookie 能撑多久并无公开说明（未知）。
- 第三方实现观察：
  - Web Clipper 扩展把“HTTP 500 且 `data.error==='207'`”映射为“Unauthorized! Please Login Youdao Web.” [S19]。
  - 2025-03 issue #159：实际过期/格式不对的 Cookie 触发 207；换新的 `YNOTE_SESS`（`v2` 开头）后恢复 [S17]。
  - obsidian-ynote 的 Web 客户端把 HTTP 401/403、重定向到 `/login/`、返回 HTML 登录页、JSON `code` 为 401/403/-1 或含“未登录/登录过期”文案都识别为认证失败；其 Web Cookie profile 不支持自动刷新，需重新导入 Cookie；只有 `YNOTE-PC` profile 会通过 `getsess` 自动刷新短期会话 [S20]。
- 结论：Web Cookie 有有效期，失效时表现为 500/207（或登录 HTML/跳转）；通常需要重新登录并更新 Cookie。图形验证码使“账号密码自动重登”不可靠 [S16]。具体过期时长未查到（未知）。

### 3.4 稳定性、安全/服务条款、证据强度

- 稳定性：非公开内部接口，随 Web 前端发版变化；历史 issue 中出现过接口地址变化（如 2022 年“经典接口改了/界面改了”导致导出失败、2023 年 fileEntry 报错等）[S16 issues 列表]。没有官方兼容承诺；但 2026 年仍有多个项目在用，2026-12-01 仍有提交 [S16][S20][S25]。
- 安全：Cookie 是完整会话凭据（可读写账号笔记），泄露等同账号被接管；第三方工具通常要求把 Cookie 以明文写入 `cookies.json` 或本地 SQLite（如 ThinkSmart 的 `accounts.db` 保存 `YNOTE_CSTK/YNOTE_LOGIN/YNOTE_SESS`）[S16][S25]。只读使用无法改变凭据本身的写权限。
- 服务条款：官方《有道云笔记服务条款》在“您不得利用本服务从事以下行为”中列明：不得“通过非网易公司开发、授权的第三方软件、插件、外挂、系统登录或使用本服务，挂接运行本服务，或制作、发布、传播上述工具”；不得干扰服务、不得非法侵入/窃取数据等 [S13]。按字面，**使用非官方授权的第三方工具/插件登录或使用 Web 端服务属于被禁止的行为**；具体工具是否被认定为“上述工具”、以及法律适用需用户自行判断，本笔记不作法律结论。
- 证据强度：高（现网前端代码、无凭据探测、多个 2025–2026 年活跃源码与 issue 交叉验证）；但均非官方文档，且未用真实账号实测。

## 4. 桌面客户端长效令牌 `YNOTE-PC`（Client Token，补充路径）

- 第三方 Obsidian 同步插件 obsidian-ynote（2026-07 推送）支持三种认证 profile：Web Cookie、**Client Token（`YNOTE_PC`/`YNOTE-PC`）**、MCP API Key [S20]。
- 其实现（源码）[S20]：
  - 只需配置 `YNOTE-PC`（长效，可能像密码一样长期有效）；插件生成 8 位 `YNOTE_CSTK`（首字符大写字母，字母数字组成）并持久化。
  - 刷新会话：`GET /login/acc/pe/getsess?product=YNOTE&cstk={cstk}&<设备参数>`；请求头带 `YNOTE-PC: <token>`，同时 Cookie 带 `YNOTE-PC=...; YNOTE_CSTK=...`；响应 Set-Cookie 中的 `YNOTE_SESS` 等短期 Cookie 被保存，用于后续 Web API 调用。
  - 插件 UI 提示：只需配置 `YNOTE-PC`；`YNOTE_CSTK` 由插件生成；`YNOTE_SESS` 等短期 Cookie 自动刷新 [S20]。
- 能力：换取短期会话后走 Web 接口，能力与 Web 登录态相同（目录、正文、搜索、回收站、历史等）[S20]。
- 限制/未知：官方文档中未检索到 `YNOTE-PC` 的获取方式、有效期、撤销方式；第三方仓库 README 也未给出逐步提取教程（本次在源码/README 中未找到）。推测需从已登录桌面客户端或其网络请求/本地配置取得，但本次**未验证**，且是否需 PC 客户端签名等其他条件未知。凭据长期有效、权限大，安全风险高。证据强度：中（第三方源码，未实际登录验证）。

## 5. 桌面客户端本机缓存与导出文件

### 5.1 旧版客户端本地路径（官方 FAQ）

- 有道云笔记旧帮助中心 FAQ 明确给出 Windows 本地数据路径 [S11]：
  - Win7：`C:\Users\xxx\AppData\Local\YNote\Data`
  - XP：`C:\Documents and Settings\xxx\Local Settings\Application Data\YNote\Data`
- 现行帮助中心“帐号忘记了如何找回”仍列 [S12]：
  - 配置目录：`%USERPROFILE%\Local Settings\Application Data\youdao\ynote`
  - 数据库目录：`%USERPROFILE%\Local Settings\Application Data\YNote\Data`
- 旧版本地数据中存在按笔记/文件名存放的可读文件；例如转换工具从 `C:\Users\xxx\AppData\Local\YNote\Data\<用户目录>\<笔记GUID>\测试xmind.mindmap` 直接读取思维导图文件 [S27]。旧版客户端为原生桌面应用，路径与新版不同；当前版本是否仍使用该路径未有官方现行说明（未知；旧 FAQ 为 2014 年页面 [S11]）。

### 5.2 新版 Electron 客户端本地缓存（第三方源码证据）

- 新版桌面客户端使用 `ynote-desktop` 目录 [S21][S22][S23][S24]：
  - **Windows**：`%APPDATA%\ynote-desktop\<账号邮箱>\ynote-data\`（NoteUnarchive 的检测逻辑：`process.env.APPDATA/ynote-desktop`，寻找含 `@` 的账号目录及其 `ynote-data`）[S21]。
  - **macOS**：`~/Library/Containers/ynote-desktop/Data/Library/Application Support/ynote-desktop/`，其下按账号邮箱分目录，含 `ynote-data`（youdao-to-obsidian 默认候选路径 [S22]）；dev.to 文章（二手）称该目录按账号邮箱组织数据库，路径与前者一致 [S23]。
  - **Linux**：`~/.config/ynote-desktop/`，下按账号分目录（youdao-to-obsidian 候选路径）[S22]。
  - Windows 下 youdao-to-obsidian 未自动探测默认路径，需 `--base-dir` 指定；NoteUnarchive 自动探测 `%APPDATA%\ynote-desktop` [S21][S22]。
- 目录内结构（据两个独立开源项目与一篇二手文章）[S21][S22][S23]：
  - `<账号邮箱>/ynote-data/<账号>.db`：主库，含笔记目录与元数据（表 `note`、`note_book`；NoteUnarchive 还读 `resource` 表）。
  - `<账号邮箱>/ynote-data/<账号>-content.db`：内容库，表 `contenttable`（旧版编辑器正文/摘要）。
  - `<账号邮箱>/ynote-data/<账号>-search.db`：搜索索引，表 `file_content_table`（`file_id`、`file_content`；youdao-to-obsidian 发现部分旧笔记在 contenttable 中仅约 150 字摘要，而 search.db 保留更完整正文）。
  - `<账号邮箱>/ynote-data/file/<fileId 末字符小写>/<fileId>`：新版编辑器（orgEditorType=0）的本地笔记文件，内容为 JSON block 结构或纯 Markdown。
  - `<账号邮箱>/ynote-data/resource/<resourceID 末字符小写>/<resourceID>`：本地资源缓存（NoteUnarchive 在 `resource.entry` 不存在时回退此路径）[S21]。
- 正文来源（youdao-to-obsidian / dev.to）[S22][S23]：
  - 新版编辑器笔记：本地 `file/...` 下的 JSON block 树或 Markdown 文件（文章称其样本中 JSON 449 个、Markdown 1832 个）。
  - 旧版编辑器笔记：`content.db` 的 `contenttable.content`（部分仅摘要）；`search.db` 可能保存更完整正文；导出器在两者间择优。
- 完整性：
  - 只能导出**已同步/已缓存到本地**的笔记；回收站/未同步内容不在本地 [S21]。
  - 本地缓存并非所有图片/附件都有；客户端只下载近期访问过的图片/附件，`resource` 表记录数不等于实际可上传数量 [S22]。
  - 本地笔记内容可能受客户端版本、数据库 schema 变化影响；NoteUnarchive 用 `del=0` 过滤，dev.to 文章称其看到的版本用 `deleted IS NULL`，说明列名/结构会随版本变化 [S21][S23]。
  - 文章与源码均称 SQLite 数据未加密、可直接只读打开（NoteUnarchive 使用 `better-sqlite3` 的 `readonly: true`；youdao-to-obsidian 使用 Python `sqlite3`）[S21][S22][S23]；本次未在本机实际打开客户端数据库验证。
  - 本地笔记本（不上传云端的“本地笔记本”）是否存在于该本地库、能否被这些工具覆盖，未核实（未知）[S3]。
- 证据强度：中高（两个 2026 年 MIT 开源项目的实际读取代码 + 一篇二手逆向文章相互印证）；新版路径/schema 无官方文档，且会随版本变化。

### 5.3 导出文件与官方“数据全部导出”

- 官方会员页（2026-12-17 可访问）在会员特权表中列明 [S10]：
  - **“数据全部导出 new：免费 3 个月 1 次；会员 无限次”**（页面注明不同客户端权益可能不同，具体以客户端权益描述为准）。
  - 这是官方产品内建的只读导出能力，不修改云端数据；免费用户有 3 个月 1 次的次数限制，会员不限次。
- 导出格式与流程：
  - 旧官方 FAQ（2014 年）称“目前有道云笔记支持导出 enex 格式和 ynote 格式的笔记”；并说明“点击菜单－导出－有道云笔记文件”会得到一个 `.ynote` 文件，可在另一账号“菜单－导入－有道云笔记文件”导入 [S11]。
  - 该 FAQ 较旧；现行帮助中心未检索到“数据全部导出”的独立操作说明页（本次检索未果）；当前导出产物格式、是否包含全部附件/历史版本、UI 具体入口均**未在官方现行文档中核实**（未知）。
  - 二手线索（仅作线索，未核实）：2026 年公众号文章称客户端导出的是 `.ynote` 压缩包，需第三方工具解包转 Markdown；并称取消导出后会被限制 3 个月内不能再导出 [S24]。其中“3 个月限制”与官方会员页的“3 个月 1 次”一致，但“压缩包/解包”细节未经官方文档或本次实测确认 [S10][S24]。
- 评价：官方、只读、合规性风险最低；受次数限制；导出后若要 Markdown/迁移通常仍需解包/转换工具（格式细节待核实）。
- 证据强度：官方会员页高（存在与配额）；格式与操作流程中低（旧 FAQ + 二手）。

## 6. 第三方客户端 / 浏览器扩展 / 开源项目采用的路径

> 以下仅归纳其采用的技术路径与已知限制；均为非官方项目。它们大多复用第 3/4/5 节的能力。第三方项目的 README 可能只描述理想情况，因此以源码与 issue 为准。

### 6.1 Cookie 型 Web API 导出器（主流）

- 代表：DeppWang/youdaonote-pull（1871 stars，2026-12-01 仍有推送，MIT；原为 Qianlixun 等项目的延续）[S16]；thinksmart-nicholas/youdaonote-export-multiplatform（2026-10-23 推送，GUI，Selenium 浏览器登录抓 Cookie）[S25]；liukui2020/youdaonote-md-exporter 等（二手文章提及）[S29 等]。
- 路径：读取 `cookies.json`（`YNOTE_CSTK`、`YNOTE_LOGIN`、`YNOTE_SESS`）→ 用 `requests.Session` 模拟浏览器 → `getByPath` 取根 → `listPageByParentId` 递归目录 → `sync?method=download` 下载笔记原文件 → 按内容判断 XML/JSON/HTML/Markdown 并转 Markdown → 下载图片/附件 [S16][S25]。
- 已知坑与限制（源码/issue）：
  - 登录升级图形验证码后不能账号密码登录，只能复制 Cookie；部分工具用 Selenium 打开浏览器人工登录后抓取 Cookie [S16][S25]。
  - Cookie 过期/格式不符 → 207；需重新取 `YNOTE_SESS`（v2 开头）[S17]。
  - 大目录单次 `len=1000` 限制；DeppWang 当前 master 仍未翻页（2026-10 维护者确认）[S18]。
  - 格式转换不完美（思维导图/白板/LXTable/部分富文本、图片等有已知问题）[S16 issues：#170、#133、#152、#157 等]。
  - 下载图片、附件、图床外链需要额外处理 [S16]。
- 安全性：Cookie 明文存放在项目目录 `cookies.json`；ThinkSmart 将 Cookie 存入 `accounts.db`（SQLite，明文）[S16][S25]。服务条款风险见 3.4 [S13]。
- 证据强度：中高（源码与 issue 详实、项目活跃）；但依赖未公开接口，不具备官方保证。

### 6.2 浏览器扩展

- **Web Clipper（webclipper/web-clipper）** 的 Youdao 后端（开源扩展）[S19]：
  - 以浏览器扩展方式请求 `https://note.youdao.com`，`withCredentials: true`，直接复用浏览器内 `YNOTE_CSTK` 等同域 Cookie；从 `YNOTE_CSTK` 取 `cstk`。
  - 读取：`POST /yws/api/personal/file?method=listEntireByParentPath`（取目录）；`GET /yws/api/self?method=get`（用户信息）。
  - 写入：`POST /yws/api/personal/sync?method=push` 创建 Markdown 笔记；返回 undefined 等内容并处理 500/207 为“需要登录”。
  - 定位：主要是“剪藏/写入到有道”的扩展，不是完整导出器；但它证明了浏览器扩展用同域 Cookie 直接调 Web 内部接口的路径可行。
- **官方网页剪报插件**：有道官方提供浏览器网页剪辑插件，用于把网页保存到云端（写入方向）[S32]；本次未发现官方提供“只读导出”扩展。
- 其他浏览器扩展（如 Cookie-copy、自动化取 Cookie 插件）只是辅助提取凭据；issue #169 推荐了自动提取并拼接 Cookie 的插件 [S16]（未核实细节）。

### 6.3 Obsidian 同步插件（obsidian-ynote）

- 非官方、桌面端、双向同步；支持 Markdown、Native Note、MindMap、LXTable、Draw.io、Excalidraw、Canvas、图片/附件等；支持云端回收站、历史版本预览 [S20]。
- 认证三选一：Web Cookie（`YNOTE_CSTK`+`YNOTE_SESS`）、Client Token（`YNOTE-PC`）、MCP API Key；凭据保存在 vault 内 `.ynote-sync/credentials.json`（提示不要提交）[S20]。
- 能力差异（源码声明）：Web provider 最完整；MCP provider 能力受工具集限制（其能力表把 `search` 标为 planned，尽管 Web 搜索接口存在）；Web provider 的 search 也标 planned（2026-07 快照）[S20]。
- 安全：凭据、同步状态、缓存保存在本地 vault 的 `.ynote-sync/`；项目明确声明与有道无关联，使用需自担风险 [S20]。

### 6.4 本地 SQLite 读取器

- **NoteUnarchive**（2026-06，Windows 10/11 x64，MIT）[S21]：只读本地 `%APPDATA%\ynote-desktop\<账号>\ynote-data`；读取 `<账号>.db` / `-content.db` / `file/` 缓存；导出 Markdown、Word（内嵌图片）、HTML；声明“只读本地数据、不上传笔记内容”；完整度取决于客户端本地缓存是否完整，富文本样式会被规范化。
- **youdao-to-obsidian**（2026-07，MIT）[S22]：读取 macOS/Linux 的 `ynote-desktop` 本地数据库（Windows 需 `--base-dir`）；支持旧版 `contenttable` / `search.db` 择优；新版 JSON block 转 Markdown；图片/附件需上传到阿里云 OSS（说明本地缓存并非全部资源）。
- **dev.to 逆向文章**（二手）[S23]：描述 macOS 路径、三套 SQLite 库、新版 block JSON 结构、旧版正文位置；作者脚本即上述 youdao-to-obsidian。作为路径/结构线索，非官方。
- 旧版客户端：jan-bar/mindmap_to_xmind 直接读取 `YNote\Data` 下的 `.mindmap` 文件 [S27]；仅覆盖旧版思维导图，不代表全量笔记。

### 6.5 第三方路径的安全与条款要点

- 凭据（Cookie / `YNOTE-PC` / API Key）都是账号级 bearer 凭据，多数含写权限；第三方工具通常要求用户粘贴或落盘保存，存在明文存储、日志泄露、被恶意代码窃取的风险 [S16][S20][S25]。
- 官方服务条款禁止通过非网易开发/授权的第三方软件、插件登录或使用服务 [S13]；因此 Cookie 型第三方导出器、非官方同步插件等存在条款风险；官方 OpenAPI/CLI/MCP/会员导出属于官方渠道（但旧 OpenAPI 已停止新增、MCP Key 含写权限）。
- 本地缓存读取不经过云端登录，服务条款未单列“读取本机缓存”的条款；但涉及客户端数据格式逆向（二手文章/源码），且官方开发政策禁止对 API/数据反向工程 [S2][S13]。合规判断请用户自行确认，本笔记不提供法律结论。

## 7. 横向对比（只读视角）

| 维度 | 旧 OpenAPI | 新 MCP/CLI | Web Cookie | YNOTE-PC | 本地缓存 | 官方导出 |
| --- | --- | --- | --- | --- | --- | --- |
| 云端数据改动风险 | 只用读端点则无；Token 含写权限 | 只用读工具则无；Key 含写权限 | 只用读端点则无；Cookie 含写权限 | 同 Web | 无（不联网） | 无（客户端只读导出） |
| 是否需要新申请/审批 | 是，但已停止新增 | 平台自助获取 API Key；需手机号绑定账号 | 浏览器登录（需图形验证码） | 需已有桌面客户端凭据 | 无 | 客户端登录 + 免费次数/会员 |
| 目录/笔记读取 | 有 | 有（分页；文本为主） | 有 | 有 | 有（已缓存部分） | 有（批量导出） |
| 搜索 | 无 | 有（15 条/页） | 有（webSearch） | 有 | 有本地 search 索引（仅本地缓存范围） | 未说明（导出后本地搜索） |
| 附件/图片 | 有下载端点；格式/大小限制 | 未见下载工具 | 有资源路径；需额外下载 | 同 Web | 仅本地已缓存资源 | 取决于导出内容（未核实） |
| 回收站/历史 | 不可访问 | 未见工具 | 回收站/历史路径存在 | 同 Web | 不含云端回收站 | 未核实 |
| 稳定性 | 老旧；存量未知 | 官方新平台，持续更新；无 SLA 文档 | 内部接口，随前端变化 | 第三方实现，未官方文档 | 随客户端版本变化 | 官方功能，受权益/次数约束 |
| 证据强度 | 高（官方文档） | 高（官方文档+探测） | 高（现网代码+issue） | 中（第三方源码） | 中高（第三方源码） | 中高（官方页+旧 FAQ；流程部分二手） |

## 8. 未知项与未核实事项

1. **旧 OpenAPI 存量 Key 是否仍可正常调用**：官方只公告停止新增；本次无 Key，无法验证。
2. **旧 OpenAPI 的 Access Token 有效时长、数值配额/QPS、审核标准**：文档未给出 [S3][S2]。
3. **MCP/CLI 的配额、限流、计费、是否可申请只读 Key/scope**：官方 MCP 文档与 CLI 文档未列；未登录控制台，未验证 [S5][S6][S7]。
4. **`YNOTE-PC` 的获取方式、有效期、撤销方式**：官方文档未检索到；第三方源码也未给出获取教程；本次未实际验证 [S20]。
5. **Web 搜索接口的完整语义**（是否只搜标题/正文、是否支持全文、排序、权限）：官方 MCP 文档称支持标题+内容；Web 接口只从前端代码确认参数与端点，未登录实测 [S7][S15]。
6. **Web 会话具体有效期与 getsess 续期策略**：未查到公开说明；仅确认过期表现为 500/207 与前端续期逻辑 [S15][S17]。
7. **官方“数据全部导出”的现行产物格式、是否包含附件/历史、UI 路径**：官方会员页只列权益与次数；旧 FAQ 较旧；二手称 `.ynote` 压缩包但未核实 [S10][S11][S24]。
8. **新版客户端本地路径/schema 的官方确认与版本边界**：路径来自第三方 2026 年源码；旧 FAQ 仍是旧路径；Windows 默认路径在 youdao-to-obsidian 中需手动 `--base-dir` [S21][S22]。
9. **本地缓存是否覆盖“本地笔记本”、是否所有附件都可导出**：未核实；第三方明确提示图片/附件可能缺失 [S22]。
10. **数据库是否在所有版本/平台均未加密**：第三方源码与文章如此描述；本次未在本机打开数据库验证 [S21][S22][S23]。
11. **官方网页剪报插件的具体实现与是否可读取**：仅确认其为写入/剪藏工具；未逆向其实现 [S32]。
12. **其他官方接口**：官方帮助中心存在“开放API接口文档（云协作）”等页面，面向云协作群文件，未纳入本票“个人账号 note.youdao.com”的读取路径 [S14]。

## 9. 来源清单与观察记录

> 观察日期均为 2026-12-17（Asia/Shanghai），除特别标注外。GitHub 文件内容通过 GitHub API 读取；Web 前端 JS 为公开静态资源，未登录。二手来源已标注。

### 第一手：官方页面 / 官方文档 / 官方仓库

- [S1] 有道云笔记 OpenAPI 首页（含“已停止新增申请”公告与新入口）：https://note.youdao.com/open/
- [S2] 有道云笔记 OpenAPI 介绍 / 开发指南 / 使用条款与开发政策：https://note.youdao.com/open/developguide.html
- [S3] 有道云笔记 OpenAPI API 文档（HTML）：https://note.youdao.com/open/apidoc.html
- [S4] 有道云笔记附件 OAuth 授权申请页：https://note.youdao.com/open/discuzguide.html
- [S5] YoudaoNote CLI 快速上手（官方帮助中心）：https://note.youdao.com/help-center/cli-guide.html
- [S6] YoudaoNote CLI 安装指南（官方帮助中心）：https://note.youdao.com/help-center/cli-install-guide.html
- [S7] 网易智能开发者平台 · 有道云笔记 MCP 文档：https://mopen.163.com/doc
- [S8] 官方帮助中心 · 有道云笔记语音速记（Audio Note）接入指南（API Key 权限、上传接口）：https://note.youdao.com/help-center/openapi-audio-note.html
- [S9] 官方帮助中心 · YoudaoNote Skills 安装指南（OpenClaw 版）：https://note.youdao.com/help-center/openclaw-install-guide.html
- [S10] 有道云笔记会员页（“数据全部导出”权益与次数）：https://note.youdao.com/charge/vip.html
- [S11] 有道云笔记旧帮助中心 FAQ：导出方式 6-1 https://note.youdao.com/faq/6-1.html ；导出/导入 6-3 https://note.youdao.com/faq/6-3.html ；本地路径 3-5 https://note.youdao.com/faq/3-5.html （页面 footer 为 ©2014，属旧文档）
- [S12] 官方帮助中心 · 帐号忘记了如何找回？（配置目录/数据库目录）：https://note.youdao.com/help-center/question_forgetid.html
- [S13] 有道云笔记服务条款（含禁止非官方第三方软件/插件登录使用条款）：https://note.youdao.com/license.html
- [S14] 官方帮助中心 · 开放API接口文档（云协作方向，供区分）：https://note.youdao.com/help-center-group/openapi_interface.html
- [S15] 有道云笔记 Web 前端（公开静态资源）：https://note.youdao.com/web/ 与 `https://note.youdao.com/web/main.60e5601dd4fd7691.js`（bundle 文件名会随发版变化）；2026-12-17 观察到的接口、认证与 207 处理逻辑。
- [S26] 官方仓库 netease-youdao/lobsterai 中的 YoudaoNote 官方 Skill（版本 1.0.9）：https://github.com/netease-youdao/lobsterai/blob/5d6621a0aed22adb53439e290234cc2d64318caf/SKILLs/youdaonote/SKILL.md
- [S32] 官方帮助中心 · 下载安装（客户端与网页剪报插件）：https://note.youdao.com/help-center/about_download.html

### 第一手：公开源码 / issue

- [S16] DeppWang/youdaonote-pull（MIT；core/api.py、README、issue #157/#159 等；仓库 pushed_at 2026-12-01）：https://github.com/DeppWang/youdaonote-pull
- [S17] Issue #159（207 报错与 `YNOTE_SESS` 非 v2 开头）：https://github.com/DeppWang/youdaonote-pull/issues/159
- [S18] Issue #157（文件夹 1002 项上限与分页：维护者 2026-10-08 确认当前仍单次 `len=1000`）：https://github.com/DeppWang/youdaonote-pull/issues/157
- [S19] webclipper/web-clipper 的 Youdao 后端（浏览器扩展，Cookie/cstk、500+207 处理、listEntireByParentPath/push/self）：https://github.com/webclipper/web-clipper/blob/master/src/common/backend/services/youdao/service.ts
- [S20] obsidian-ynote/obsidian-ynote（MIT；pushed_at 2026-07-30；认证与 Web/MCP 实现、`schemas/ynote-mcp-tools.schema.json` 的 21 个 live MCP 工具）：https://github.com/obsidian-ynote/obsidian-ynote
- [S21] xinmengmeng-ai/NoteUnarchive（MIT；pushed_at 2026-06-16；`src/main/sources/youdao.js`、README.zh-CN.md）：https://github.com/xinmengmeng-ai/NoteUnarchive
- [S22] chncaesar/youdao-to-obsidian（MIT；pushed_at 2026-07-09；README、`youdao_migrate.py`）：https://github.com/chncaesar/youdao-to-obsidian
- [S25] thinksmart-nicholas/youdaonote-export-multiplatform（MIT；pushed_at 2026-10-23；`core/api.py`、`ui/login_view.py`、README）：https://github.com/thinksmart-nicholas/youdaonote-export-multiplatform
- [S27] jan-bar/mindmap_to_xmind（旧版 `YNote\Data` 下 `.mindmap` 文件路径）：https://github.com/jan-bar/mindmap_to_xmind
- [S30] 本次无凭据公开探测（2026-12-17）：`/yws/open/user/get.json` → HTTP 500 `consumer_key_miss`；`/yws/open/notebook/all.json` → HTTP 500；`/oauth/authorize2` → 302 login；`/yws/api/personal/search`（无 Cookie）→ HTTP 500 `error 207`；`/yws/api/personal/sync?method=download`（无 Cookie）→ HTTP 500 `error 207`；`GET https://open.mail.163.com/api/ynote/mcp/sse`（无 Key）→ HTTP 401 `error 10002`。

### 二手来源（仅作线索，未作为关键事实的唯一依据）

- [S23] “I Reverse Engineered a Closed-Format App. Everything Was in SQLite.”（dev.to，2026-06；作者即 youdao-to-obsidian 作者；描述 macOS 本地 SQLite 结构）：https://dev.to/antonio_zhu_e726fd856cd86/i-reverse-engineered-a-closed-format-app-everything-was-in-sqlite-340g
- [S24] 微信公众号文章《一句话搞定！15年有道云笔记，AI帮我批量搬进IMA》（2026；称客户端导出 `.ynote` 压缩包、取消后 3 个月内不能再导出）：http://mp.weixin.qq.com/s?__biz=MzI3NjQxNjA4MA==&mid=2247484102&idx=1&sn=a82dd8cb10f1bb1a5e41fc23ee223225
- [S28] Glama 上的 youdao-note-mcp（第三方桥接；转述官方 MCP 端点与 401 响应）：https://glama.ai/mcp/servers/Lancenas/youdao-note-mcp
- [S29] Awesome Agent MCP 的“有道云笔记 官方 Skill / CLI 接入”汇总（称费用/额度以平台为准、未能确认）：https://guanmo-ai.github.io/awesome-agent-mcp/s/youdao-note/

### 备注

- `docs/research/youdao-read-access.md` 为本仓库第一篇研究笔记；仓库中不存在可复用的旧研究资料（见开头“既有资料说明”）。
- 本笔记未修改任何有道云笔记云端数据，未登录或使用任何个人账号，未获取/猜测任何用户凭据；所有“未登录探测”均不带 Cookie/API Key。
- 分支：`research/youdao-read-access`；提交信息与 SHA 见交付说明（或 `git log`）。

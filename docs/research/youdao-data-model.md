# 有道云笔记个人账号的数据模型与可读内容范围

- 对应票：#2（wayfinder research，有道云笔记个人账号的数据模型与可读内容范围）
- 观察日期：2026-12-17（Asia/Shanghai）
- 分支：research/youdao-data-model（独立 worktree，自 origin/main 的 07b06ab 建出；不合并、不建 PR）
- 研究边界：只做事实调研并标注证据等级；不登录、不使用任何账号/凭据、不调用用户数据、不改产品代码、不修改 issue/标签/主工作区分支；不决定首版范围或产品选型。

## 0. 一句话结论

个人有道云笔记账号当前可观察到的数据/读取面至少有三条，不能混为一谈：

1. **官方新接口面（YoudaoNote MCP + CLI + Skills）**：以手机号绑定的 API Key 访问官方 MCP over SSE 端点；CLI 1.3.4 与第三方实测均指向 **21 个 MCP 工具**，只覆盖文件树列表、搜索、正文读取、笔记 CRUD、待办与剪藏，**没有**标签、置顶/加星、回收站、历史版本、加密/阅读密码、附件/图片下载等工具（S7、S14）。
2. **官方 Web 客户端内部 API**：Cookie（YNOTE_CSTK 等）访问 note.youdao.com 的 /yws/api/... 与 /yws/mapi/...；从公开前端 JS 可读到文件树（id/parentId/dir/domain/version）、标签、置顶/加星、回收站、搜索、分享、资源，以及协同表格（.lxtable）、加密标记（entryProps.encrypted）等；**未文档化、随前端改版变化**（S13）。
3. **旧 OpenAPI（OAuth 1.0a/2.0）与公开分享链接**：旧 OpenAPI 已停止新增申请，数据模型是用户/单层笔记本/笔记/附件，OpenAPI 不能访问回收站笔记（S1）；分享链接可被任何拿到链接的人只读打开（S8、S13）。

数据模型上，当前客户端/内部接口用的是**文件树**（文件与文件夹统一为 id + parentId + dir + domain + version 的节点），而不是旧文档里的"单层笔记本"；.note 富文本当前是**压缩 JSON（Bulb 文档）**，旧笔记可能是 XML 或更早的 HTML；Markdown 是 .md 纯文本；脑图、白板、协同表格、语音、扫描等以不同扩展名/domain 的文件出现（S7、S13、S15）。

> 本笔记中 "S#" 指第 8 节的来源；证据等级见第 1 节。所有未亲自用账号验证的内容均明确标为"未验证/未知"。

## 1. 既有资料与证据口径

### 1.1 既有资料不适用

写笔记前检查了仓库与主工作区：

- origin/main 在 07b06ab 只有一份空的 README.md（0 行）（S19）。
- 主工作区另有未跟踪的 docs/agents/workspace.yaml（12 行，内容为 backendId: github 等插件生成的域布局配置）（S19）。
- 没有 docs/research 目录，也没有任何既有研究笔记（S19）。

**结论：既有笔记不适用。** 仓库当前不存在可复用既有研究笔记，本笔记为重新调研结果；不假装旧笔记存在。

### 1.2 证据等级

| 等级 | 含义 | 本笔记中的典型来源 |
| --- | --- | --- |
| A（官方公开文档） | 厂商公开帮助/条款/更新日志/OpenAPI 文档 | S1、S3–S5、S8–S12 |
| B（第一方实现物，未文档化） | 官方发布的 CLI/SKILL 包、官网公开的 Web 前端 JS | S6、S7、S13、S17 |
| C（第三方实现/实测） | 开源导出工具源码、第三方 MCP 桥接仓库的实测记录 | S14、S15、S16、S18 |
| D（推断/二手） | 由 A/B/C 组合推断，或二手文章/社区说法 | 正文中会标注"推断/二手" |
| U（未知） | 本次未能验证，或官方无公开说明 | 第 7 节集中列出 |

**重要限制**：本次没有 API Key，没有登录任何账号，因此没有真实调用 listNotes/searchNotes/getNoteTextContent 等账号接口；也没有打开客户端里的具体笔记。所有关于"返回什么字段/正文长什么样"的结论，均来自官方文档、官方发布物（CLI 二进制内嵌源码、公开 Web JS）、或第三方开源实现/实测记录。账号内实际表现、服务端当前行为与限额仍可能不同。

## 2. 三条数据/读取路径

### 2.1 旧 OpenAPI（OAuth，历史契约）

官方 API 文档页顶部明确提示：**"有道云笔记 OpenAPI 已停止新增申请"**，并推荐改用 YoudaoNote Skills（OpenClaw 版），API Key 从网易智能开发者平台（mopen.163.com）获取（S1、S3、S4）。

旧 OpenAPI 的数据模型（S1）：

- **用户**：邮箱/总空间/已用空间/注册时间/登录时间/修改时间/默认笔记本。
- **笔记本**：用户通过笔记本组织笔记；每篇笔记必须属于一个笔记本；**仅支持一层笔记本，不支持多层嵌套**；同一篇笔记只能在一个笔记本中；每个用户有一个默认笔记本；删除笔记本会删除其下所有笔记；本地笔记本不在服务器上，OpenAPI 只能访问同步笔记本。
- **笔记**：一段超文本 + 关联附件；超文本按一种标记语言存储，附件位置对应一个 tag；属性包括题目、作者、来源 URL、创建/修改时间；删除后进入回收站，**"Open API 不可以访问删除的笔记"**，未恢复的回收站笔记"目前为两个月"后清除。
- **附件**：从属于笔记的二进制数据；附件不整体编码，只在正文对应位置放 tag；跨笔记拷贝 tag 会共享附件；旧文档称附件支持除 exe/com/cmd/bat/sys 外格式，大小限制 100MB；上传接口处又写附件大小限制 25M（同一页两处不一致，原文如此）。
- 内容格式：附录 A 称笔记内容是"类 HTML 的标记语言"，图片用标准 img tag（src 指向 http://note.youdao.com/yws/open/resource/...），附件扩展 img tag 的 path 属性存附件 URL、src 存图标 URL；获取资源需带 OAuth 认证（S1）。
- 旧 API 支持：用户信息、笔记本 all/list/create/delete、笔记 create/get/update/move/delete、分享 publish、资源 upload/download（断点续传）；**未列出标签、置顶、历史版本、回收站读取接口**（S1）。

旧 API 仍是理解"官方如何定义笔记/附件"的第一手材料，但它已停止新增申请，且其模型与当前 Web 前端的文件树模型并不相同。

### 2.2 官方新接口面：YoudaoNote MCP + CLI + Skills

- 官方 MCP 端点：https://open.mail.163.com/api/ynote/mcp/sse ；CLI 默认配置即此地址（S7、S3）。
- 鉴权：API Key，来源仅指向 https://mopen.163.com/ ；账号须已绑定手机号；Key 只能访问该账号自己的笔记（S3、S4、S5）。本次 2026-12-17 直接 GET 该 MCP 端点（不带 Key）返回 **HTTP 401**（S19）；第三方 2026-09 实测同样 401，并称其错误体为 {"error":10002,"desc":"authentication failed"}（S14）。
- CLI 1.3.4 的 help --json 列出的用途：列出/读取/创建/更新/删除/重命名/移动笔记、搜索、最近收藏、网页剪藏、保存任意类型笔记、创建文件夹、待办管理、配置/检查/升级；另有调试命令 tools（列出 MCP 工具）与 call（直接调用 MCP 工具）（S7）。
- 从 CLI 二进制内嵌源码可见，CLI 实际调用 21 个 MCP 工具名（S7）；第三方桥接仓库在 2026-09-21 用真实 Key 观测到官方端点暴露 **21 个工具**，清单与 CLI 调用名一致（S14）：

  - 笔记 CRUD / 目录：createNote、createAnyNote、renameNote、moveNote、deleteNote、createDir
  - 内容读写：getNoteTextContent、updateMarkdownNote
  - 检索：listNotes、searchNotes
  - 收藏：getRecentFavoriteNotes
  - 待办：listTodos、createTodo、updateTodo、deleteTodo、listTodoGroups、createTodoGroup、updateTodoGroup、deleteTodoGroup
  - 剪藏：clipWebPage、clipperSaveWithImages

  这 21 个工具中**没有**：标签、置顶/加星、回收站/恢复/清空、历史版本、加密/阅读密码、附件/图片下载、分享管理、文件夹重命名/移动/删除（S7、S14）。第三方另称 deleteNote 是软删除、会进回收站，且官方 MCP 没有 trash/restore/purge 工具（S14，2026-09-21 实测；本次未复验）。
- CLI 的 read 只调用 getNoteTextContent；list 调用 listNotes；search 调用 searchNotes；recent 调用 getRecentFavoriteNotes；save 调用 createAnyNote；clip-save 调用 clipperSaveWithImages（S7）。
- 另有桌面端本地适配器（DesktopAdapter）存在于 CLI 1.3.4 源码中，但被 DESKTOP_FEATURE_ENABLED = false 关闭；它访问 127.0.0.1:3334 的本地桌面端接口（列表、下载、本地搜索、最近文件等），并要求先启动并登录桌面端（S7）。**发布版 CLI 1.3.4 默认不可用此路径**；本次未验证桌面端本地端口行为。

### 2.3 官方 Web 客户端内部 API（未文档化，第一方实现）

从 https://note.youdao.com/web/ 的公开前端（HTML + main JS，2026-12-17 抓取）可读到当前 Web 端如何表示与访问数据（S13）。以下均为**实现观察**，不是官方公开契约；服务端可能随时调整。

- 请求普遍带 Cookie 与 cstk（YNOTE_CSTK）；没有 API Key 体系（S13）。
- 文件树接口：/yws/api/personal/file 与 /yws/api/personal/file/{id}，方法包括 getByPath、getById、getMeta、getNamePath、listPath、listEntireByParentId、listEntireByParentPath、listPageByParentId、listPageByParentPath、listRecent、checkNamePath 等（S13）。
- 同步/内容接口：/yws/api/personal/sync?method=download|download-collab|push|pull；写作 /yws/api/personal/sync?method=push；另有 /yws/mapi/personal/sync?method=recover|erase 等（S13）。
- 标签：/yws/mapi/tag（S13）。
- 置顶/加星：/yws/api/sticky 与 /yws/api/sticky/list（S13）。
- 回收站：/yws/api/personal/trash（S13）。
- 搜索：/yws/api/personal/search?method=webSearch（S13）。
- 资源：/yws/api/personal/resource、/yws/api/personal/resource/{resourceId}、/yws/public/resource/、/yws/res/、/yws/api/image?method=upload、缩略图 /yws/mapi/file?method=thm&fid=（S13）。
- 分享：/yws/api/personal/share、/yws/api/personal/myshare、/yws/public/shareNote/share-info、/yws/api/shareNote/...、公开笔记内容 /yws/public/note/{id}?sev=j1&editorType=1&editorVersion=new-json-editor（S13）。
- 协同/导出：/yms/mindmap/convert（脑图转 xmind 等）、/yws/api/html2pdf、/yws/api/html2image、/yws/api/personal/collab/...（S13）。

## 3. 数据如何组织

### 3.1 文件树模型（Web 端当前实现；比旧 OpenAPI 更贴近现状）

Web 前端里所有条目（文件/文件夹）先包成 {fileEntry, fileMeta, otherProp}，再映射为客户端对象（S13）。从该构造逻辑可读到以下字段/规则：

| 字段/规则 | 观察到的含义 | 证据 |
| --- | --- | --- |
| id | 节点 ID；parentId == "" 时归到根；根目录另有 0/ROOT 约定 | S13；CLI 中根目录参数为 "0"（S7） |
| name / dir | 文件名/文件夹名；dir 为布尔；ROOT 且 domain=1 且 dir 时显示为"我的文件夹" | S13 |
| parentId | 父节点 ID；空串映射为根 | S13 |
| domain | 区分原生笔记/导入文件/协同表格等：0=云笔记原生（.note/.clip 等）；1=导入/文件类（.md/.mindmap/.drawio/.excalidraw/.audio 等）；3=.lxtable（协同表格）；其余值未完整验证 | S13 |
| version | 节点版本号（同步用） | S13；CLI list 也返回 version（S7） |
| createTime / modifyTime | 优先取 createTimeForSort/modifyTimeForSort（秒→毫秒），否则取 createTime/modifyTime | S13；第三方 Web API 源码同样读取 createTimeForSort/modifyTimeForSort（S15） |
| size | 优先 fileSize，否则 size | S13 |
| opType、isSticky、isStar、stickyTime、starTime | 置顶/加星：位掩码 Sticky=1、Star=2；时间字段 | S13 |
| tags | W.tags 按逗号切分的数组；更新笔记时以 tags: tags.join(",") 回传 | S13 |
| encrypted | 来自 entryProps.encrypted（"true" 字符串为真）或字段本身 | S13 |
| entryProps | 扩展属性：collabEnable、commentEnable、markEnable、searchEnable、PE_IMPORTED、ev（"j1" 表示新协同 Bulb）、bgImageId、multiDevicesEnable、identity、public_key、public_link、sumDuration 等 | S13 |
| fileMeta | 元数据：author、sourceURL、resources、metaProps（含 thmid/thmv 缩略图）、parentName、inEncryptedFolder 等 | S13 |
| 其他 | entryType、noteType、createProduct、orgEditorType、rightOfControl、markNum、myKeep、myKeepAuthor、namePath、summary、deleted、erased、favorited、publicShared、imported、transactionId 等 | S13 |
| resources | 资源数组；resourceType 为 2 或 14 的计入 resNum（缩略图/图片等资源类型，具体枚举未验证） | S13 |

> 官方 MCP/CLI 返回给调用方的字段远少于上述：CLI 的 list/search 只把 MCP 条目归一化为 {id, name, dir, parentId, version}（S7）；其余字段（时间、标签、置顶、加密、domain 等）在 CLI 输出中**看不到**。MCP 原始响应是否包含这些字段、包含哪些，本次无法验证（无 API Key）——**未知**。

### 3.2 文件夹 / 目录

- **存在**：是。当前是树形结构，文件夹与文件同构（都有 id/parentId/dir）；CLI 支持 list -f <目录ID>、mkdir <dirName> [-f <父目录ID>]，默认根目录 0（S4、S7）。
- **层级**：CLI 的 parentId 机制允许逐级嵌套；官方未声明层级上限。旧 OpenAPI 的"仅单层笔记本"是旧契约（S1），**不能**直接套到当前文件树。更新日志有"侧目录支持多选和拖拽"（8.0.51，2024-09）、"文件夹支持置顶"（8.2.0，2025-11）、"支持文件夹加星"（7.2.6，2023-04-25）等（S9）。
- **特殊文件夹**：
  - 根为"我的资源"；不传 parentId 保存笔记时默认落到"我的资源/收藏笔记"；CLI create 不传目录时保存到"我的资源"（S4、S6、S7）。
  - "我的资源-收藏笔记"下可找到收藏内容；微信群聊记录收藏会自动在"我的资源"下建"微信群聊记录"文件夹（无"我的资源"则在一级目录）（S8）。
  - Web 客户端还出现 HUBDIR 过滤（隐藏的枢纽目录）、"与我的分享"、星标/标签/回收站等虚拟视图（S13）；虚拟视图不是普通文件夹。
- **文件夹操作限制**：CLI 1.3.4 的 delete、rename、move 都明确"不支持文件夹"；只支持 mkdir 创建（S4、S7）。官方 MCP 21 工具中只有 createDir，没有文件夹重命名/移动/删除（S7、S14）。
- **未验证**：实际层级深度、根 ID 是否恒为 "0"、特殊文件夹的完整清单、文件夹置顶/加星在 MCP 条目里是否可见。

### 3.3 标签

- **存在**：是。
  - 旧版 FAQ 明确"笔记信息"里可见标签，且可自行添加或选推荐标签（S12，页面 ©2014，属旧版说明）。
  - 当前官方帮助的"内容收藏"提到：微信收藏机器人可用"打上 xx 标签/给笔记加 xx 标签"等自然语言指令给收藏笔记设置标签（S8，当前帮助）。
  - 更新日志（iOS/Android）有"新增收藏笔记自动生成标签"（S9）。
  - Web 前端有完整标签 CRUD 与按标签列笔记逻辑（S13），是第一方实现证据。
- **表示**（Web 端实现）：
  - 标签列表：POST /yws/mapi/tag body {method:"get"} → {tags:[{id, parentid, name, datecreated, dateupdated}]}；前端将 name 做 decodeURIComponent（说明服务端可能存 URL 编码后的名字）（S13）。
  - 增改删：{method:"update", tagid, tagname, tagparentid}、{method:"remove", tagid}；tagid 由前端生成 WEBTAG...（S13）。
  - 条目上：fileEntry.tags 为逗号分隔字符串，前端 split(",") 成数组；写回时 tags: tags.join(",")（S13）。
  - 按标签列笔记：GET /yws/mapi/tag?tagid=...&all=true&f=true&len=...&lastId=...&sort=...&isReverse=...&method=list → 条目列表，支持 lastId 翻页（S13）。
- **边界**：官方 MCP/CLI 21 个工具中没有标签工具，CLI 列表也不输出 tags（S7、S14）。标签能否通过 MCP 条目透出、fileEntry.tags 存的是标签名还是标签 ID，均**未知**（前端只做 split，未在本次验证取值语义）。
- **推断/未验证**：tagparentid 暗示标签可能支持父子层级，但 UI 是否使用父子标签未验证。

### 3.4 置顶与加星

- **存在**：是，且"置顶"与"加星"是两套不同标记。
  - 更新日志：笔记列表增加"加星、置顶、分享"快捷操作（1.2.0，2021-08-27）；文件夹加星（7.2.6，2023-04-25）；文件夹支持置顶（8.2.0，2025-11）（S9）。iOS 7.5.580（2025-04）称"最新列表升级：置顶笔记拥有了专属区域"（S9）。
  - Web 前端操作枚举包含 SetTop|CancelTop|SetStar|CancelStar（S13）。
- **表示**（Web 端实现）：
  - opType 位掩码：Sticky=1、Star=2；条目上由 opType 推出 isSticky/isStar，并带 stickyTime/starTime（S13）。
  - 写操作：PUT /yws/api/sticky?v=-1&fileId=<id>&opType=<...>，按动作附加 stickyTime/starTime；前端另把 addstar/removestar/sticky/removesticky 映射到 opType（S13）。
  - 读列表：GET /yws/api/sticky/list?fileId=&opType=&offset=&limit=；Web 常量中 STICKY_PAGE_SIZE=1000、STICKY_PAGE_SIZE_RECENT=30（S13）。
- **边界**：官方 MCP/CLI 无置顶/加星工具；CLI 归一化条目不含 opType/stickyTime/starTime（S7、S14）。MCP 原始条目是否带这些字段**未知**。
- **未验证**：置顶/加星是否计入回收站、是否随分享可见、服务端数量限制。

### 3.5 回收站

- **存在**：是。
  - 旧 FAQ：误删后可在 Web 左侧"回收站"查看并恢复；Windows 回收站右键"恢复"，Web 选笔记点"恢复笔记"（S12；2014 年页面）。
  - 当前官方帮助"笔记丢失"：整篇丢失先查电脑客户端或 Web 的"笔记回收站"（S8）。
  - 更新日志（iOS/Android）："新增回收站功能"（S9）。
  - 官方 MCP 的 deleteNote 被第三方实测为软删除进回收站（S14）；Web 端有回收站接口（S13）。
- **表示**（Web 端实现）：
  - 列表：POST /yws/api/personal/trash body {method:"list"}（子文件夹：{method:"get", fileId}）；返回条目数组，前端过滤 dir && entryType==1 && id=="HUBDIR"（S13）。
  - 恢复：POST /yws/mapi/personal/sync body {method:"recover", parentId, name, fileId, rootVersion:-1, sessionId:"", modifyTime, transactionId, transactionTime}；若 domain==0 && isNote，恢复名自动补 .note（S13）。
  - 彻底删除：POST /yws/mapi/personal/sync body {method:"erase", fileId, password, rootVersion:-1, sessionId:"", modifyTime}（S13）。password 的用途本次未验证，不推断。
- **保留期**：
  - 旧 OpenAPI 文档称回收站笔记"目前为两个月"后清除（S1，旧文档）。
  - 官方会员服务条款（生效 2025-01-10）：数据恢复/误删找回以删除时间为节点，**超级会员可恢复 3 年内、高级会员 1 年内**的数据；超过则无法恢复（S11）。
  - 会员页另列"数据恢复服务：年付费用户一年内三次"（S10）。
  - **免费账号当前回收站保留多久，本次未在官方现行页面找到明确说明——未知**。网传"免费 30 天"来自二手文章，仅作线索，不采信（D）。
- **边界**：官方 MCP/CLI 没有回收站读取/恢复/清空工具（S7、S14）；CLI delete 仅删除笔记、不支持文件夹（S4）。回收站中条目的完整字段（大小、删除时间等）本次未逐项验证。

### 3.6 加密笔记（阅读密码 / 应用锁）

- **存在**：是；需要区分两种不同机制。
  - **阅读密码（单篇/单个笔记本加密）**：旧 FAQ 称"阅读密码针对单篇笔记加密"，"在各端同步"，"只允许设置一个密码"；可在单篇笔记或笔记本上右键设置，笔记本组暂不能设置；忘记密码可用登录密码重置（S12，2014 年说明，部分交互可能已变）。
  - **客户端应用锁/锁定窗口**：只针对当前设备/客户端，不随账号同步；当前帮助"客户端应用锁"描述的是桌面端上锁（开机/无操作/关闭窗口时锁定），忘记密码可"清空密码"并重新登录（S8）。旧 FAQ 的"锁定窗口"也是本地客户端级（S12）。
  - 会员页列有"指纹解锁加密笔记"（会员）与"文件加密分享"（会员）（S10）；更新日志有"修复笔记阅读密码不生效问题""支持通过手机号重置笔记阅读密码"（S9）。
- **表示**（Web 端实现）：
  - 条目标记：entryProps.encrypted == "true"（或字段 encrypted 为真）（S13）。
  - 加/解密：POST /yws/api/personal/sync?method=push，body 带 entryProps: JSON.stringify({encrypted:"true"|"false"})、fileId、domain、rootVersion:-1、sessionId:""、modifyTime、editorVersion、tags（S13）。
  - 前端有"已解锁文件"集合、文件夹路径上的加密标记（inEncryptedFolder）、自动锁定选项等；说明加密可作用于笔记，也可能作用于文件夹路径（S13）。
- **边界与未知**：
  - 官方 MCP/CLI 没有加密/阅读密码相关工具，也没有文档说明读取加密笔记时 getNoteTextContent 会返回什么（报错、密文、还是要求密码）——**未知**。
  - 加密内容的服务端存储形态（是否密文、加密算法、密钥管理）**未知**；本次只看到客户端打标记与解锁流程的入口。
  - 共享/导出加密笔记的限制本次未验证。

### 3.7 历史版本

- **存在**：是。
  - 当前帮助"笔记历史"：点击笔记右上角三点 →【历史版本】，可按时间/版本选择内容（S8）。
  - 更新日志：增加笔记历史版本能力（可查看/恢复指定版本）；iOS/Android 支持恢复笔记历史版本（S9）。
  - Web 前端有"查看历史版本"菜单、"历史版本比较"弹窗、ViewHistoricVersion 埋点，以及 canOpenHistory 判断（S13）；桌面端本地另有 /local/file/history 路径（S13，仅见字符串，未展开其实现）。
  - 会员页：查看笔记历史版本，普通用户 **1 月**、会员 **1 年**（S10）。
- **表示与读取**：本次**没有定位到**服务端历史版本列表/取回的具体端点与字段；Web 端历史版本弹窗的数据请求未在时间内追完（**未知**）。CLI/MCP 没有任何历史版本工具（S7、S14）。
- **推断（未验证）**：历史版本可能与 version/getMeta 有关，但 version 在文件树中也用于同步版本，不能直接等同于历史版本列表（D）。

### 3.8 分享与公开只读链接

- **存在**：是。
  - 当前帮助"笔记分享"：链接分享后"知道此链接的所有用户均可以打开笔记查看"；另有微信、二维码、长图、海报分享（S8）。
  - 旧 OpenAPI 有 share/publish.json，返回 http://note.youdao.com/share/?id=...&type=note，并注明"通过这种方式分享的笔记，任何人都可以通过该链接查看"（S1）。
  - 旧 FAQ 也把分享链接列为分享方式之一（S12）。
  - Web 前端有 /yws/api/personal/share、/yws/api/personal/myshare、/yws/public/shareNote/share-info、公开内容 /yws/public/note/{id}?sev=j1&editorType=1&editorVersion=new-json-editor 等；还可生成分享长图/导出（S13）。
  - 会员权益包含"文件加密分享"（会员）（S10）。
- **边界**：公开分享是匿名只读路径，不需要账号 API Key；但只覆盖被分享的单篇/文件夹，不是账号数据读取接口。官方 MCP/CLI 没有分享管理工具（S7、S14）。
- **第三方线索（未独立复验）**：feedgrab 的 DEVLOG 称有道云笔记分享页有可直接访问的 JSON API（无需登录）、图片走 CDN 直链；该记录为第三方观察，本次未抓取分享页验证（S18，C/D）。

### 3.9 待办、收藏、其他对象

- **待办**：与文件树分离的对象，由 MCP 的 8 个待办工具管理（S7、S14）。CLI 读到的字段：待办 {id, title, description, finished, endTime, groupId, createTime, updateTime}；分组 {id, name, updateTime}（S7，来自适配器映射，服务端原始字段可能更多）。CLI 支持按分组筛选、设置截止日期、标记完成、分组增删改（S4、S7）。
- **最近收藏**：getRecentFavoriteNotes；CLI 默认 15 条、-l 可调、-c 输出正文并截断 200 字、--json 输出；字段映射为 {id: fileId||id, name: title||name, content, collectTime}（S4、S7）。与普通文件列表不同，是"收藏"维度。
- **知识库 / AI 助手 / 双链 / OCR / 语音速记**：官方帮助均有独立功能页（S8）；本次只确认其存在，未核实底层数据模型与可读性（**未知**）。
- **收藏标注 / 收藏笔记**：帮助提到"收藏笔记""收藏标注"；Web 端还有 /client/api/collection/list 等收藏接口（S8、S13）；具体与普通文件的关系未展开。

## 4. 笔记类型与正文/附件表示

### 4.1 类型总表

> 类型识别主要来自 Web 前端（S13）、CLI 1.3.4（S7）与第三方导出工具（S15）；"domain" 为 Web 前端的分类字段，官方 MCP 未必暴露。

| 类型 | 扩展名 / domain | 正文/存储表示（已观察到） | 官方读取途径 | 证据与置信度 |
| --- | --- | --- | --- | --- |
| 普通富文本（云笔记） | .note；domain 0 | 当前为压缩 JSON（Bulb 文档，__compress__:true，短键）；旧笔记可能是 XML（namespace note.youdao.com）或更早 HTML | MCP/CLI getNoteTextContent；Web sync?method=download 或 /yws/public/note/...（分享） | 高（S13 空文档模板；S7 Bulb schema；S15 实际文件转换） |
| Markdown | .md；domain 1 | 原始 Markdown 文本 | MCP/CLI read；仅 .md 可由 CLI update 写回 | 高（S4、S6、S7、S13） |
| 脑图 | CLI：.mindmap2；Web：.mindmap（domain 1） | 内容格式本次未验证（CLI 不校验 mindmap2 内容；Web 有转 xmind 接口）；也可作为 .note 内嵌块（mindmap/mindmap2） | CLI read 是否能读未知；MCP 无专用工具 | 存在性高；格式未知（S7、S13） |
| 在线表格 / 协同表格（"灵犀表格"） | .lxtable；domain 3；创建时 entryType: 6、bodyString: "{}" | 服务端对象，Web 通过 sync push 创建；正文格式未验证；不可当普通 .note 读 | 无 CLI/MCP 类型支持；read 行为未知 | 存在与创建方式高（S13）；正文格式未知 |
| 白板 | .excalidraw、.drawio（domain 1）；也可内嵌为 .note 块 excalidraw/drawio-ynote | 文件形式存在；内容格式未验证（第三方示例文件名为 *_excalidraw.bin/*_drawio-ynote.bin） | 无 CLI/MCP 专用支持 | 存在性高（S7、S13、S15）；格式未知 |
| 扫描/图片笔记 | .scan | 下载走 /yws/api/personal/file/{id}?method=download&fileId=&version=&inline=true&resFile=true；Web 对 .scan 有单独下载分支 | 无 CLI/MCP 专用支持 | 存在性高（S13）；内容与图像表示未知 |
| 语音速记 | .audio（domain 1） | 下载走同上专项分支；帮助/更新日志有 ASR、转写、导出 | 无 CLI/MCP 专用支持 | 存在性高（S8、S9、S13）；数据结构未知 |
| 收藏内容 | .clip（domain 会被置 0） | 作为条目存在；收藏笔记自动生成标签（移动端） | CLI recent 取最近收藏；read 是否适用未知 | 存在性高（S8、S9、S13） |
| 附件/图片 | 不是独立笔记；作为资源被引用 | 见 4.3 | 旧 OpenAPI 资源下载（OAuth）；Web 内部资源接口（Cookie）；MCP/CLI 无下载工具 | 高（S1、S13、S15） |
| 待办 | 独立对象（非文件） | 见 3.9 | MCP 待办工具 | 高（S7、S14） |

补充：

- .mindmap2 是 CLI 1.3.4 的 save 类型表里的正式类型（TYPE_EXTENSION_MAP = {note:".note", md:".md", mindmap2:".mindmap2"}）；Web 前端的类型判断里只有 .mindmap，且更新日志有"全新脑图上线""优化新版脑图适配"（S7、S9、S13）。二者可能是新旧脑图版本，但对应关系未验证（**未知**）。
- .txt 只在 CLI 的 rawFormat 推断中出现（按标题后缀 .md/.txt/.note）；是否存在原生纯文本笔记类型、以及 create 纯文本创建出的后缀是什么，本次未验证（**未知**）（S6、S7）。
- Web 前端的 canDownload 对 domain 0、domain 3、.mindmap、.clip、.drawio、.excalidraw、.audio 等返回 false（不提供普通文件下载入口）；但同一前端仍通过 sync?method=download 取内容，第三方导出工具也用它下载 .note 等。因此"界面不给下载"不等于"接口不可读"（S13、S15）。云协作（团队）帮助也写"新建的 .note/表格不支持下载到本地"（S20）；但那是云协作群文件，不能直接外推到个人账号（D）。
- 官方帮助"笔记创建"只列出：空白文档、Markdown、脑图、Word 转笔记、在线实时协同编辑的表格（S8）；Web 创建菜单图标还包含白板（create_excalidraw）、drawio（create_drawio）、OCR/扫描（create_ocr）、收藏（create_collect）、模板等（S13）。

### 4.2 富文本 .note 的正文表示

这是本次最有把握、也最复杂的部分。可以确认 .note 至少经历过三代格式，当前是压缩 JSON（Bulb 文档）：

1. **当前（Bulb JSON，压缩）**
   - Web 前端的空文档模板（S13）：
     - XML 模板：<?xml version="1.0" encoding="UTF-8" standalone="no"?><note xmlns="http://note.youdao.com" file-version="0" schema-version="1.0.3"><head/><body><para><text/><inline-styles/><styles/></para></body></note>
     - JSON 模板：{"2":"1","3":"Ju9C-1621846617594","4":{"fv":"0"},"5":[{"3":"3060-1621846615933","5":[{"2":"2","3":"p5PQ-1621846617594"}]}],"__compress__":true}
   - 官方 CLI 1.3.4 内嵌了 vendor/bulb-ai-sdk 的 JSON Schema（$id: https://note.youdao.com/schemas/bulb-document.json，标题"Bulb Document (Uncompressed)"，描述"Bulb 富文本编辑器文档格式（未压缩），供 AI 创作使用"）（S7）。其结构：
     - 根 document 节点：type:"document"、可选 id/title/data、nodes[]。
     - node = document | block | text；text 含 leaves[]，每片 leaf 含 text 与 marks[]；mark 类型枚举包括 bold/italic/underline/delete/color/backgroundColor/fontFamily/fontSize/href/title/inlineCode/comment/searchResult/sign/correctResult 等。
     - block 含 name、可选 data（blockData）、state、nodes[]；name 枚举包含：paragraph、heading、todo、todo-v2、quote、list-item、unknown、image、attachment、catalog、catalog-item、hr、emoji、link、code、code-line、diagram、table、table-row、table-cell、handwriting、layout、media、mention、drawapp、ai-chat、drawio-ynote、mindmap、mindmap2、excalidraw、audio、viztext、formula。
     - blockData 可含 style/level/checked/url/width/height/href/language/theme/content/syntax/listId/listType/listLevel/targetId 等；blockStyle 可含 textAlign/indent/textIndent/lineHeight/backgroundColor/padding/margin/color/float。
   - CLI 的 save --json 在 title 以 .note 结尾或 type:"note" 时，会要求 content 是合法 JSON，并用该 Schema 校验（S7）；不合法会报".note 类型笔记的 content 必须是有效的 Bulb JSON"。
   - 注意：Schema 是"未压缩"版；实际模板带 __compress__:true 且用短键。官方 CLI 内嵌的 compress key map（S7）给出键名映射，如 value→"0"、document→"1"、type→"2"、id→"3"、data→"4"、nodes→"5"、name→"6"、leaves→"7"、text→"8"、marks→"9"、href→"hf"、url→"u"、width→"w"、height→"h"、targetId→"ta"、header→"hd"、language→"la"、theme→"th"、resource→"re"、source→"sr"、fileName→"fn"、fileLength→"fl"、colsWidth→"cw"、rowsHeight→"rh"、colSpan→"cs"、rowSpan→"rs"、checked→"c"、resourceId→"ri"、listId→"li"、listType→"lt"、listLevel→"ll"、templateId→"tp"、fileVersion→"fv"、textAlign→"t"、textIndent→"ti"、lineHeight→"lh"、backgroundColor→"bg"、padding→"pd"、margin→"mg"、color→"co" 等。
2. **旧版（XML）**
   - 第三方导出工具根据文件头 <?xml 识别为 XML，示例结构为 <note xmlns="http://note.youdao.com"><head>...</head><body>...；元素名包括 para、heading、image（含 <source>）、attach（含 <filename>、<resource>）、code（含 <language>）、todo、quote、horizontal-line、list-item（list-id 属性）、table（<content> 内嵌 JSON，含 widths/cells/value）等（S15）。这说明旧 .note 是"自定义 XML 标记语言"，与旧 OpenAPI 附录 A 的 HTML 类比方向一致但不完全相同。
3. **更早（HTML）**
   - 第三方 README 与转换代码称 2017 年以前新建的 .note 可能是 HTML，转换时回退到 HTML→Markdown（S15）。
4. **正文读取的"文本化"**
   - MCP 工具名是 getNoteTextContent；CLI 从返回值取 content、isRaw、用 title 后缀推断 rawFormat（md/txt/note）（S7）。
   - 官方 SKILL.md 称：read 返回的 rawFormat 标记原始格式：md=Markdown、note=云笔记、txt=纯文本；isRaw 标识返回的 content 是否为原始内容（true=原文可直接编辑，false=经过转换的纯文本）（S6）。
   - 但 CLI 1.3.4 的 read 命令实际只 console.log(result.content)，**不输出** rawFormat/isRaw，也没有 --json 选项（S7 的 help --json 与源码）；SKILL.md 中"read 返回 JSON 含 content/rawFormat/isRaw"与 CLI 1.3.4 实际行为不一致（以二进制 help 输出为准）。要拿 isRaw/rawFormat，只能用 tools/call 调 MCP，或看 MCP 原始响应（未验证）。
   - 对 .note，getNoteTextContent 返回的是转换后的纯文本还是原始 Bulb JSON，本次**无法验证（未知）**；isRaw 的判定条件由服务端决定，未公开。

### 4.3 附件与图片

- **模型层面**：附件/图片是独立资源，被笔记正文中的图片/附件块引用。
  - 旧 OpenAPI：图片 <img src=".../yws/open/resource/...">；附件 <img path="附件URL" src="图标URL">；资源下载需 OAuth；上传返回附件 URL 与图标 URL；无笔记引用的附件会被空间回收删除（S1）。
  - 当前 Bulb Schema：image、attachment、media 等块类型；blockData 支持 url/width/height/fileName/fileLength/resourceId 等字段；但 Schema 对图片/附件的具体 data 字段未做强制约束（additionalProperties:true），实际键名需结合压缩 map 与样本（S7）。
  - 第三方对压缩 JSON 的解析显示：图片块 im 的 URL 在 4.u；附件块 a 的文件名在 4.fn、资源 URL 在 4.re；文本块 4.hf 是链接地址（S15，属第三方逆向，键名与官方 compress map 一致）。
  - Web 端 fileMeta.resources 是资源列表；resourceType 为 2 或 14 的计入 resNum；缩略图走 /yws/mapi/file?method=thm&fid=&v=&w=152&h=108；资源相关端点见 2.3（S13）。
- **下载/读取**：
  - 旧 OpenAPI：GET /yws/open/resource/download/...，需 OAuth，支持断点续传（S1）。
  - Web 内部：资源 URL 通常为 note.youdao.com 域，需带登录 Cookie；第三方导出工具用同一 session 直接 GET 正文中的 note.youdao.com 图片/附件 URL，会跟随重定向到真实地址（S15）。第三方还提到有道图床图片在笔记外不能直接显示，因此需要下载到本地或转存（S15 的 README，属第三方观察）。
  - 官方 MCP/CLI：**没有**独立附件/图片下载工具；getNoteTextContent 是否会把资源 URL 放进 content、或对图片做 base64/内联，本次无法验证（**未知**）。
  - 剪藏：官方帮助称网页剪藏会自动下载页面图片并内联到笔记，避免防盗链失效（S5）；CLI clip 调 clipWebPage，clip-save 调 clipperSaveWithImages（S7）。这说明服务端剪藏路径可以处理图片，但"内联"后的具体表示（资源 ID、CDN URL、base64）未验证（**未知**）。
- **大小限制**：旧 OpenAPI 附件 100MB / 上传 25M（文档内不一致）（S1）；当前会员页：单个附件普通用户最大 50M、会员最大 1G（S10）。旧 FAQ 提过 1G 超大附件属扩容/会员权益（S12）。

### 4.4 表格

- **普通笔记里的表格**：是 .note 内的块（table/table-row/table-cell），旧 XML 里是 <table><content>（内嵌 JSON，widths/cells/value）；压缩 JSON 里是类型 t，子节点为行/单元格（S7、S15）。旧版 FAQ 称普通笔记支持插入表格（S8）。
- **在线/协同表格**：是独立文件类型。官方帮助"笔记创建"称支持创建"可以在线实时协同编辑的表格，可以多人同时编辑同一个表格笔记"（S8）；会员页把"在线表格编辑"列为会员功能（S10）；更新日志有"新增协同表格功能""支持协同表格的查看/编辑"（S9）。
  - Web 端创建逻辑：POST /yws/api/personal/sync?method=push，name: "<标题>.lxtable"、domain: 3、bodyString: "{}"、entryType: 6；类型识别为 domain===3 && /.lxtable$/（S13）。
  - 其正文格式、读取/导出方式、是否出现在 getNoteTextContent 中，本次未验证（**未知**）。CLI/MCP 的 save 类型只支持 .note/.md/.mindmap2，不包含 .lxtable（S7）。
  - 另有"文转图表"等把文字转成图片的功能（S8），与表格数据模型不是一回事。
  - 云协作（团队）帮助也区分 .note/表格，且称不支持下载到本地（S20）；不能直接当个人账号结论。

### 4.5 脑图、白板、其他块

- **脑图**：可作为独立文件（Web .mindmap / CLI .mindmap2），也可内嵌进普通笔记（Bulb 块 mindmap、mindmap2）；帮助"脑图笔记"描述中心主题、节点、备注、链接、样式（S8）。Web 端有 /yms/mindmap/convert 导出 xmind（S13）。独立脑图文件的内容格式未验证（**未知**）。
- **白板**：独立文件 .excalidraw/.drawio；也可作为普通笔记内嵌块（S13、S9）；帮助"白板笔记"描述画布、图形工具、导出 png（S8）；更新日志称支持新建白板笔记、支持编辑/查看白板笔记（S9）；第三方仓库含 excalidraw/drawio-ynote 渲染与样本（S15）。正文格式未验证（**未知**）。
- **双链**：帮助称在笔记中通过 [[ 引用其他笔记，显示被引用情况与图谱；网页端暂不支持（S8）。它属于笔记内容层特性，本次未查其存储格式（**未知**）。
- **待办**：既可在笔记中插入（旧 FAQ/普通笔记），也有独立待办列表（帮助"待办功能"、MCP 待办工具）（S8、S7）。

## 5. 只读能力边界

### 5.1 对照表

| 能力 | 官方 MCP / CLI（需 API Key） | 官方 Web 内部 API（需 Cookie） | 旧 OpenAPI（OAuth，停新增） | 公开分享链接 | 关键限制 / 未知 |
| --- | --- | --- | --- | --- | --- |
| 目录树/列表 | listNotes(parentId, lastId)；CLI list [-f <id>] [-l <lastId>]；根 0；条目仅暴露 {id,name,dir,parentId,version} | listEntireByParentId / listPageByParentId（len, lastId, sort, isReverse, all, f）；listRecent（offset/limit）；getByPath | 笔记本 all.json + list.json（单层，只有路径） | 无（仅单篇/文件夹分享） | MCP 页大小/是否返回 count **未知**；CLI list 无 --json；是否含回收站 **否**（回收站另列） |
| 分页 | listNotes 的 lastId 为游标（"上一页最后一条的 id"）；searchNotes 用 startIndex 偏移，CLI 固定传 0 | lastId 游标 + len；搜索 b/l；sticky offset/limit；Web 常量：搜索每页 15、sticky 页 1000/最近 30 | 无分页（笔记本/笔记列表全量） | 无 | lastId 语义/总页数/最大 len **未知**；MCP 搜索后续页不可由 CLI 到达 |
| 全文搜索 | searchNotes(keyword, startIndex)；CLI search <关键词> 不翻页、无 --json | POST /yws/api/personal/search?method=webSearch，参数 kw, parentId(目录范围), b, l, 可选 ostar（仅星标）, withoutShare, isSearchInTag, sortRules；返回 {count, entries} | 无搜索 API | 无 | 索引范围（标题/正文/附件/OCR）、命中规则、结果排序、每页上限、是否含加密/回收站条目 **均未见公开说明**；旧 FAQ 称搜索"标题或正文"（旧版）；会员页"图片中文字搜索"为会员功能；桌面端另有本地索引搜索（/local/api/owner/search，disabled） |
| 正文读取 | getNoteTextContent(fileId)；CLI read <fileId> 只打印 content | sync?method=download&fileId=&version=；协同 download-collab；.scan/.audio 走 file/{id}?method=download...&inline=true&resFile=true；分享页 /yws/public/note/{id} | note/get.json 返回 title/author/source/size/time/content（HTML 类标记） | 分享页内容（公开）；需分享链接 | 对 .note 返回原文还是转文本、isRaw 语义、非文本类型是否可读 **未知**；加密笔记读取行为 **未知**；CLI read 无 --json |
| 图片/附件下载 | 无工具 | 正文资源 URL + Cookie GET；资源端点 /yws/api/personal/resource...；缩略图 /yws/mapi/file?method=thm | resource/download/...（OAuth，断点续传） | 分享页图片走公开/CDN（第三方观察） | MCP 是否提供资源 URL/下载 **未知**；单附件 50M/1G（S10）；旧 100MB/25M（S1） |
| 元数据 | 列表仅 {id,name,dir,parentId,version}；无专门 getMeta 工具；getNoteTextContent 返回 title/isRaw（经 CLI 映射可见） | getMeta、getById、listPath、getNamePath；条目含 fileMeta/entryProps（作者、来源、标签、置顶/星标、加密、时间、资源等） | 用户/笔记本/笔记有限字段（title/author/source/size/create_time/modify_time/content）；无标签/置顶/加密字段 | 有限（分享页展示） | MCP 原始条目字段 **未知**；官方无公开 schema 文档 |
| 收藏/最近 | getRecentFavoriteNotes(limit)；CLI recent [-l] [-c] [--json]，正文截断 200 字 | /client/api/collection/list、listRecent 等 | 无 | 无 | 收藏与文件树关系、是否含正文全文 **部分未知** |
| 待办 | 9 个待办工具；CLI todo list/create/update/delete/groups | 未见完整待办接口（未追） | 无 | 无 | 与笔记内待办如何对应 **未知** |
| 删除/回收站 | deleteNote（软删除进回收站）；无回收站/恢复/清空工具；CLI delete 只删笔记 | /yws/api/personal/trash（list/get）；sync?method=recover/erase | note/delete.json（进回收站）；**OpenAPI 不可访问已删笔记** | 无 | 免费档回收站保留期 **未知**；会员 1/3 年可恢复（S11） |
| 标签 | 无工具；CLI 不输出 tags | /yws/mapi/tag CRUD + 按 tagid 列表；条目 tags 逗号串 | 无 | 无 | tags 存名还是 ID **未知**；MCP 是否透出 **未知** |
| 置顶/加星 | 无工具；CLI 不输出 opType | PUT /yws/api/sticky、GET /yws/api/sticky/list；opType 位掩码 Sticky=1/Star=2 | 无 | 无 | MCP 是否透出 **未知**；文件夹置顶/加星服务端限制 **未知** |
| 历史版本 | 无工具 | Web 有"查看历史版本/历史版本比较"入口；具体取数端点本次**未定位**；桌面本地有 /local/file/history 字符串 | 无 | 无 | 服务端历史版本接口、可读范围、与版本号关系 **未知** |
| 加密/阅读密码 | 无工具；读取加密笔记行为 **未知** | 条目 encrypted；sync?method=push 设/取消 entryProps.encrypted；前端解锁状态；VIP 指纹解锁、加密分享 | 无 | 会员可加密分享 | 密文存储/服务端加密细节 **未知**；MCP 是否要求密码 **未知** |
| 分享管理 | 无工具 | /yws/api/personal/share、/myshare、/yws/public/shareNote/... | share/publish.json 返回公开链接 | 匿名可读 | 公开分享 JSON API 细节本次未独立验证（仅第三方线索 S18） |
| 目录/文件夹写操作 | createDir；CLI mkdir；笔记 rename/move/delete；**不支持文件夹改名/移动/删除** | Web 有新建/移动/复制/删除/恢复等 | 笔记本 create/delete（非文件夹语义） | 无 | 移动/复制文件夹的 MCP 能力 **无**；Web 内部能力不等同公开 API |

### 5.2 列表与分页的细节

- **官方 CLI 1.3.4**（help --json，S7）：
  - list 选项只有 -f, --folder <id>（默认 "0"）与 -l, --last-id <id>（"分页游标，传入上一页最后一条的 id"）；**未声明 --json**；runList 只打印 📁/📄 id<TAB>name，不打印下一页游标；使用者需自己记住最后一条 id 再传 -l（S7）。
  - search 只有 keyword 参数；runSearch 调 searchNotes(keyword, startIndex: 0)，**没有翻页入口**；输出同 list 的 id+name（S7）。
  - read 只有 fileId；无 --json。
  - recent 有 -l（默认 15）、-c（正文截断 200 字）、--json。
- **Web 端**（S13）：列表分页参数是 len + lastId（部分接口用 path/fileId），另有 sort、isReverse、sortOrder、all、f；条目返回 count 与 entries。搜索用 b/l（偏移/条数），Web 常量 SEARCH_PAGE_SIZE=15；sticky 列表用 offset/limit（1000/30）。
- **官方 MCP**：listNotes 参数为 {parentId, lastId?}，searchNotes 为 {keyword, startIndex}；无文档说明返回条数上限或总数字段（S7、S14）。第三方桥接仓库只说动态透传官方工具、未记录分页上限（S14）。**分页上限/默认页大小：未知。**

### 5.3 搜索到底搜什么

可确认的只是"有搜索入口、可按目录范围/星标/标签/排序规则筛选"（Web 端实现，S13），以及 CLI/MCP 的 searchNotes(keyword, startIndex) 存在（S7）。以下均**未见官方现行文档明确说明**，不要当成事实：

- 是否全文索引正文、是否只搜标题、是否索引附件/OCR 文本（旧 FAQ 说"标题或正文"；会员页把"图片中文字搜索"列为会员功能；S12、S10）。
- 加密笔记、回收站笔记、共享笔记是否可被搜到。
- 搜索结果排序、最小关键词长度、最大返回数、startIndex 步长。
- 不同笔记类型（.lxtable、.mindmap、.excalidraw、.scan、.audio）是否可搜。

官方帮助"搜索功能受限问题排查指南"讲的是桌面端本地搜索组件（VC++ 运行库、安全软件、重装等），不是云端 API 搜索限额（S8）。

### 5.4 正文读取的边界

- 官方 MCP/CLI 的读取端点只有 getNoteTextContent（S7、S14）。它听起来只返回"文本内容"；对 .note/.md 之外的二进制/结构化类型（表格、白板、脑图、音频、扫描）是否返回内容、返回什么，**未知**。
- 更新笔记只支持 Markdown：CLI update 描述为"更新 Markdown 笔记内容（仅支持 .md 文件）"；updateMarkdownNote 是唯一 MCP 更新工具（S4、S7、S14）。save/createAnyNote 可用于新建 .note（需合法 Bulb JSON）、.md、.mindmap2（S7）。这暗示旧笔记若非 Markdown，不能通过官方 CLI/MCP 原样更新（除新建/托管外），但本次未实测。
- 加密笔记的正文读取、解密与 API Key 权限关系，**未知**。

## 6. 证据等级与置信度总表

| # | 结论/事实 | 等级 | 置信度 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | 旧 OpenAPI 已停止新增申请，推荐新 Skills/MCP；API Key 来自 mopen.163.com 且需绑定手机号 | A | 高 | S1、S3、S4 |
| 2 | 旧 OpenAPI 数据模型为 用户/单层笔记本/笔记/附件；回收站笔记 OpenAPI 不可访问；未恢复约 2 个月清除 | A | 高（文档事实） | S1；是否仍与现行服务一致未验证 |
| 3 | 新官方 MCP 端点、CLI/Skills 存在；CLI 1.3.4 可用 help --json | A+B | 高 | S3–S7、S19 |
| 4 | 官方 MCP 无 Key 返回 401 | B+C | 高 | 本次 2026-12-17 实测 401（S19）；第三方 2026-09 实测 401（S14） |
| 5 | 官方 MCP 暴露 21 个工具（无标签/置顶/回收站/历史/加密/附件下载） | B+C | 中高 | CLI 1.3.4 内嵌调用名 21 个（S7）；第三方 2026-09-21 实测 21 个（S14）；**今天服务端是否仍是 21 个未验证** |
| 6 | CLI list 用 parentId + lastId 游标；search 只传 startIndex=0；read 只打印 content；list/read/search 无 --json | B | 高 | S7（help --json + 源码）；与 SKILL.md 的"所有命令支持 --json"不完全一致（S6） |
| 7 | 当前文件树字段：id/parentId/dir/domain/version 等；domain 0/1/3 对应不同文件族 | B | 中高 | S13（Web JS）；服务端字段完整性未验证 |
| 8 | 标签存在；Web 端有 /yws/mapi/tag CRUD、按标签列表、条目 tags 逗号串 | A+B | 中高 | S8、S9、S12（存在性）；S13（实现）；MCP 不可见（S7） |
| 9 | 置顶与加星存在且不同；opType 位掩码 Sticky=1/Star=2；stickyTime/starTime | B | 中高 | S13；更新日志佐证（S9） |
| 10 | 回收站存在；Web 有 trash list/get + recover/erase；deleteNote 软删除 | A+B+C | 中高 | S8、S12、S13、S14 |
| 11 | 会员可恢复删除数据 1 年（高级）/3 年（超级）；普通用户回收站保留期未明确 | A | 高（会员条款）/未知（免费） | S11；S1 旧 2 个月；二手 30 天不采信 |
| 12 | 加密存在：单篇/笔记本阅读密码（各端同步、单密码）与客户端应用锁不同；Web 用 entryProps.encrypted | A+B | 中高 | S8、S10、S12、S13；MCP 行为未知 |
| 13 | 历史版本存在；普通用户 1 月/会员 1 年；Web 有查看/比较入口 | A+B | 中高 | S8、S9、S10、S13；取数端点未知 |
| 14 | 分享链接可被任何拿到链接的人只读打开；旧 OpenAPI 有 publish 接口 | A | 高 | S1、S8；公开分享 JSON API 仅第三方线索（S18） |
| 15 | 当前 .note 为压缩 JSON（Bulb，__compress__:true）；官方 CLI 内嵌未压缩 Schema；旧 .note 可为 XML/HTML | B+C | 中高 | S7、S13、S15；对真实账号笔记的分布比例未知 |
| 16 | Markdown 为 .md 原始文本；CLI 仅支持更新 .md | A+B | 高 | S4、S6、S7、S13 |
| 17 | 脑图存在 .mindmap2（CLI）与 .mindmap（Web）；白板 .excalidraw/.drawio；表格 .lxtable(domain 3)；语音 .audio；扫描 .scan；收藏 .clip | B | 中高（存在性） | S7、S13；各类型正文格式未知 |
| 18 | 表格有"普通笔记内 table 块"与"独立协同表格 .lxtable"两种形态 | A+B | 中高 | S7、S8、S13 |
| 19 | 附件/图片是资源，被块引用；旧 OpenAPI 有资源下载；当前 Web 用 Cookie 取资源；MCP/CLI 无下载工具 | A+B+C | 高（路径存在）/未知（MCP 内容） | S1、S13、S15 |
| 20 | 网页剪藏会自动下载图片并内联；具体表示未知 | A | 高（功能）/未知（表示） | S5、S7 |
| 21 | Web 端列表/搜索/回收站/标签等的具体端点与参数如上 | B | 中高（实现快照） | S13；未文档化、可能变动 |
| 22 | 桌面端本地接口（127.0.0.1:3334、/local/api/owner/search 等）存在于 CLI 源码但发布版 disabled | B | 高（代码）/未验证（运行） | S7 |

## 7. 未知与待验证清单

1. **官方 MCP 原始条目的完整字段**：CLI 只保留 {id,name,dir,parentId,version}；MCP 是否返回时间、tags、opType、encrypted、domain、entryType、resources 等，未知。
2. **MCP 列表/搜索的分页上限与默认页大小、是否有 total/count**：无公开说明；lastId/startIndex 的服务端约束未知。
3. **searchNotes 的索引范围与语义**：全文/标题/附件/OCR、加密与回收站条目是否命中、排序、最小词长、最大结果数、后续页步长。
4. **getNoteTextContent 对非 Markdown 笔记的输出**：.note 是否返回转换后的纯文本还是 Bulb JSON；isRaw 的判定；.lxtable/.mindmap/.mindmap2/.excalidraw/.drawio/.scan/.audio/.clip 是否可读、返回什么；资源 URL 是否出现。
5. **附件/图片的官方只读路径**：MCP/CLI 是否能取到资源 URL 或二进制；剪藏"内联图片"的表示；getNoteTextContent 是否含资源信息。
6. **加密笔记通过 MCP/CLI 读取的行为**：报错、返回密文、还是要求输入阅读密码；API Key 是否绕过阅读密码；文件夹级加密对子条目的影响。
7. **历史版本**：服务端列表/取回端点、字段、可读范围；免费档与会员档的实际保留差异；/local/file/history 仅是桌面本地还是包含云端历史；历史版本是否可通过 API 读取。
8. **回收站**：免费账号保留期；回收站条目完整字段与删除时间；恢复后的位置/冲突处理；清空回收站是否提供 API（Web 有 erase）。
9. **类型与格式**：.lxtable、.mindmap2/.mindmap、.excalidraw/.drawio、.scan、.audio、.clip 的正文/资源编码；.txt 是否为原生类型；domain 全部取值与 entryType/noteType 枚举；白板内嵌块与独立白板文件的关系。
10. **标签语义**：fileEntry.tags 存标签 ID 还是名字；标签父子关系（parentid/tagparentid）是否启用；MCP 是否可设置/读取标签。
11. **文件夹**：实际最大层级；根 ID 是否固定 "0"；特殊目录（我的资源/收藏笔记/分享/回收站/标签/星标）在 API 中的表示与可见性；文件夹删除/移动/复制只存在于 Web 内部还是也有公开 API。
12. **公开分享 JSON API**：第三方所述无登录 JSON API 的具体端点、字段、权限与是否仍有效（本次未验证）。
13. **桌面端本地 HTTP 接口**：127.0.0.1:3334 在真实桌面端是否开启、鉴权方式、与 Cookie/API Key 路径的差异；CLI 1.3.4 disabled 状态是否会在后续版本启用。
14. **服务端当前工具清单**：21 个是 CLI 1.3.4 与 2026-09 第三方观测；官方可能动态增删工具，需有效 API Key 才能 tools 实测。
15. **账号/空间限制**：免费版存储空间、单笔记大小、附件大小、导出次数（会员页：数据全部导出 3 个月 1 次/无限；照片中转站等）与 API 的关系；旧文档 2GB 初始空间 vs 现行 3G（S12、S8）。

## 8. 来源清单

> 所有 URL 均在 2026-12-17（Asia/Shanghai）访问/核对；官方页面可能随时更新。

- **S1** 有道云笔记 Open API 文档：https://note.youdao.com/open/apidoc.html （数据模型、旧 API 清单、附录 A 内容格式、回收站与附件说明、停止新增申请提示）。
- **S2** （未单独引用）OpenAPI PDF：https://note.youdao.com/open/download/apidoc_1.1.0.pdf （搜索线索；本笔记以 S1 在线页为准）。
- **S3** YoudaoNote CLI 安装指南：https://note.youdao.com/help-center/cli-install-guide.html （API Key 获取、配置、MCP 地址）。
- **S4** YoudaoNote CLI 快速上手：https://note.youdao.com/help-center/cli-guide.html （命令、限制、save/clip JSON、parentId 说明）。
- **S5** YoudaoNote Skills 使用指南（通用版）：https://note.youdao.com/help-center/skill-guide.html ；OpenClaw 版：https://note.youdao.com/help-center/openclaw-user-guide.html （功能范围；剪藏内联图片）。
- **S6** 官方 SKILL.md（从 https://artifact.lx.netease.com/download/youdaonote-cli/youdaonote-skill-latest.zip 下载，2026-12-17，10,277 bytes）：命令速查、read 的 rawFormat/isRaw 说明、save 类型、parentId 默认值；文件头部 version 1.0.9、minCliVersion 1.3.3。
- **S7** 官方 YoudaoNote CLI 1.3.4 Windows x64 发布物：https://artifact.lx.netease.com/download/youdaonote-cli/youdaonote-cli-windows-x64.tar.gz （tar.gz 41,373,773 bytes；解压后 youdaonote.exe 116,228,608 bytes）。本次运行 --help、help --json、version（输出 1.3.4）；并读取二进制内嵌源码（adapters/mcp-adapter、desktop-adapter、commands/save、bulb-ai-sdk schema 与 compress map 等）。内嵌源码可能被裁剪，但 help 输出与运行时行为为实测。
- **S8** 官方帮助中心（当前）：
  - 笔记创建 https://note.youdao.com/help-center/basic_notecreate.html
  - 普通笔记 https://note.youdao.com/help-center/basic_normal.html
  - 脑图笔记 https://note.youdao.com/help-center/basic_mindmap.html
  - Markdown 笔记 https://note.youdao.com/help-center/advance_markdown.html
  - 白板笔记 https://note.youdao.com/help-center/advance_excalidraw.html
  - 双链笔记 https://note.youdao.com/help-center/advance_doublechain.html
  - 内容收藏 https://note.youdao.com/help-center/basic_collect.html
  - 待办功能 https://note.youdao.com/help-center/advance_todo.html
  - 笔记分享 https://note.youdao.com/help-center/basic_share.html
  - 客户端应用锁 https://note.youdao.com/help-center/advance_lock.html
  - 笔记历史 https://note.youdao.com/help-center/advance_note_history.html
  - 笔记丢失 https://note.youdao.com/help-center/question_lost.html
  - 搜索功能受限问题排查指南 https://note.youdao.com/help-center/search-troubleshoot.html
  - 近期新上功能 https://note.youdao.com/help-center/about_recent.html
  - 知识库 https://note.youdao.com/help-center/advance_knowledge_base.html
  - AI 助手 https://note.youdao.com/help-center/advance_aiagent.html
- **S9** 官方更新日志：https://note.youdao.com/help-center/changelog_windows.html 、https://note.youdao.com/help-center/changelog_mac.html 、https://note.youdao.com/help-center/changelog_ios.html 、https://note.youdao.com/help-center/changelog_android.html （文件夹置顶/加星、笔记置顶/加星、搜索增强、脑图/白板/表格、回收站、历史版本、阅读密码、OCR 等条目；部分条目日期以页面为准；Mac 页可见 8.2.0—2025-11、8.0.51—2024-09、7.2.6—2023-04-25、1.2.0—2021-08-27）。
- **S10** 有道云笔记会员页：https://note.youdao.com/charge/vip.html （在线表格编辑、文件加密分享、图片中文字搜索、数据全部导出、指纹解锁加密笔记、历史版本 1 月/1 年、附件 50M/1G、数据恢复服务）。
- **S11** 有道云笔记会员服务条款：https://note.youdao.com/license-vip.html （本版生效日期 2025-01-10；2.4 超级会员 3 年/高级会员 1 年数据恢复）。
- **S12** 旧版帮助/FAQ（©2014，历史资料）：https://note.youdao.com/faq/1.html 、https://note.youdao.com/faq/2-5.html 、https://note.youdao.com/faq/2-7.html 、https://note.youdao.com/faq/5-3.html 、https://note.youdao.com/faq/5-8.html （标签、回收站恢复、锁定窗口、阅读密码、历史版本、搜索、导入导出）。
- **S13** 官方 Web 客户端公开静态资源：https://note.youdao.com/web/ （HTML，223,629 bytes）与 https://note.youdao.com/web/main.60e5601dd4fd7691.js （4,143,368 bytes），2026-12-17 抓取；另 runtime/scripts 等。用于数据模型、接口路径、空文档模板、opType/标签/回收站/加密/搜索/协同表格等实现观察。**非文档契约。**
- **S14** 第三方 YoudaoNote MCP 桥接仓库：https://github.com/Lancenas/youdao-note-mcp （README，updated 2026-11-24；2026-09-21 真实 Key 实测记录：21 个官方工具、无 trash 工具、deleteNote 软删除、条目标题带后缀、无 Key 401）。C 级。
- **S15** 第三方导出工具 DeppWang/youdaonote-pull：https://github.com/DeppWang/youdaonote-pull ，提交 795375b0b0df7c341a5c74b8842b2d0572bd290b（2026-12-01）；文件：README.md、pull.py、core/api.py、core/image.py、core/covert.py。另有重写版 thinksmart-nicholas/youdaonote-export-multiplatform（2026-12-13）。C 级。
- **S16** 第三方工具 thinksmart-nicholas/youdaonote-export-multiplatform：https://github.com/thinksmart-nicholas/youdaonote-export-multiplatform （core/api.py、tools/probe_user_endpoints.py；/yws/api/self?method=get 账号查询、多来源账号识别）。C 级。
- **S17** 官方组织仓库中的 Skill 镜像：https://github.com/netease-youdao/LobsterAI/blob/5d6621a0aed22adb53439e290234cc2d64318caf/SKILLs/youdaonote/SKILL.md （version 1.0.9，minCliVersion 1.3.3；命令/类型/read 说明）。B 级（官方组织维护，但为 Skill 说明，非 API 契约）。
- **S18** 第三方 feedgrab DEVLOG（分享页 JSON API 线索）：https://github.com/ibigqiang/feedgrab/blob/9f691a18c7f3245d52261494405c561762aa8981/DEVLOG.md 。C/D 级，本次未独立复验。
- **S19** 本次直接观察：gh issue view 2 -R jackyjiejie/vibeCoding --json title,body（票面）；仓库文件列表（仅 README.md 空文件 + 主工作区未跟踪 docs/agents/workspace.yaml）；git ls-remote/worktree；2026-12-17 直接 GET https://open.mail.163.com/api/ynote/mcp/sse 返回 401；CLI 1.3.4 --help/help --json/version（首次运行在用户目录生成 ~/.youdaonote.json 模板，未写入 Key；未登录；该模板文件已核对并清理）。
- **S20** 有道云协作（团队）帮助中心（仅作对照，不等同个人账号）：https://note.youdao.com/help-center-group/files_create.html （新建 .note/表格、不支持下载到本地）；https://note.youdao.com/help-center-group/openapi_interface.html （群组/群文件接口、fileType 示例 .md/.doc/.xlsx、星标等）。

## 9. 复现与未做事项

- 已加载 research 技能并按"第一手来源 + 单文件 Markdown 笔记 + 逐条引用"的要求执行。
- 未登录、未使用任何账号 Cookie/API Key、未读取任何用户笔记、未获取/猜测凭据、未调用写接口。
- 仅运行了公开无鉴权请求与 CLI 帮助/版本命令；CLI 首次运行自动生成的 ~/.youdaonote.json 仅含占位符，不含 Key（已核对并清理）。
- 未修改 issue、标签、PR、主工作区分支或工作树；仓库改动仅限本独立 worktree 中的 +docs/research/youdao-data-model.md。
- 未建 PR、未合并分支。
- 本次未做：真实 API Key 下的 MCP 工具清单/字段/分页/搜索/附件/加密/历史实测；浏览器登录后的 Web API 抓包；对分享页 JSON API 的复验；对 .lxtable/.mindmap2/白板/音频/扫描正文的样本分析；对历史版本取数端点的定位。

## 10. 不做什么

本笔记只报告事实与证据边界，**不决定**首版范围、不推荐产品方案、不评估商业/合规取舍，也不把旧 OpenAPI 或云协作（团队）的约束直接外推到当前个人账号。

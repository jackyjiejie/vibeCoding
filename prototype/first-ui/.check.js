
(function(){
'use strict';

/* ============================================================
   本地笔记阅读器 · 首版界面与主要流程原型（prototype，非产品代码）
   问题：首版界面该长什么样？文件夹 / 笔记列表 / 阅读区怎么组织，
   搜索与筛选入口放哪，刷新与各类异常状态怎么呈现。
   三个结构不同的方案：A 三栏文件管理器 / B 列表优先+全屏阅读 / C 分组大纲+多标签
   用 ?variant=A|B|C 切换；底部原型控制条可切换状态。
   ============================================================ */

var VARIANTS = ['A', 'B', 'C'];
var VARIANT_NAMES = { A: '三栏文件管理器', B: '列表优先 · 全屏阅读', C: '分组大纲 · 多标签' };
var TYPE_META = { md: { label: 'Markdown' }, note: { label: '笔记' }, lxtable: { label: '表格' }, mindmap: { label: '脑图' } };
var FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'md', label: 'Markdown' },
  { id: 'note', label: '笔记' },
  { id: 'lxtable', label: '表格' },
  { id: 'mindmap', label: '脑图' }
];

var ICONS = {
  doc: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7z"></path><path d="M14 3v5h5"></path><path d="M10 13h5M10 17h5"></path></svg>',
  search: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path></svg>',
  refresh: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"></path><path d="M20 4v7h-7"></path></svg>',
  gear: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"></path><circle cx="15" cy="7" r="2.2"></circle><circle cx="9" cy="17" r="2.2"></circle></svg>',
  folder: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.4l1.8 2h7.4a2.2 2.2 0 0 1 2.2 2.2v7.6a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V7.2z"></path></svg>',
  stack: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l8-4 8 4-8 4-8-4z"></path><path d="M4 12l8 4 8-4"></path><path d="M4 17l8 4 8-4"></path></svg>',
  chevRight: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>',
  chevDown: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"></path></svg>',
  back: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"></path></svg>',
  close: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>',
  alert: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3L12 4z"></path><path d="M12 10v4M12 17h.01"></path></svg>',
  key: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"></circle><path d="M11 12l9-9M16 7l3 3"></path></svg>',
  filter: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"></path></svg>',
  grid: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"></rect><path d="M4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16"></path></svg>',
  map: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.4"></circle><path d="M12 9.6V6.6M12 14.4v3M14.4 12h3M9.6 12h-3"></path><circle cx="12" cy="5" r="1.6"></circle><circle cx="12" cy="19" r="1.6"></circle><circle cx="19" cy="12" r="1.6"></circle><circle cx="5" cy="12" r="1.6"></circle></svg>',
  flask: '<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6l-5 8a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 17l-5-8V3"></path><path d="M8 15h8"></path></svg>'
};

/* ============ mock data (缩略样本；真实账号 539 篇 / 229 个目录) ============ */
var FOLDERS = [
  { id: 'work', name: '工作', parent: null },
  { id: 'work-a', name: '项目 A', parent: 'work' },
  { id: 'study', name: '学习笔记', parent: null },
  { id: 'study-read', name: '读书', parent: 'study' },
  { id: 'life', name: '生活', parent: null },
  { id: 'idea', name: '灵感', parent: null },
  { id: 'res', name: '我的资源', parent: null },
  { id: 'res-fav', name: '收藏笔记', parent: 'res' },
  { id: 'archive', name: '归档', parent: null }
];

var NOTES = [
  { id: 'n1', title: 'Q4 产品路线图评审', type: 'md', folder: 'work', body: [
    '# Q4 产品路线图评审', '',
    '本次评审聚焦三件事：**范围收敛**、接入路径确认、以及首版验收口径。会前已同步调研笔记，下面是要点与待办。', '',
    '## 结论摘要', '',
    '> 首版只做只读浏览、搜索与阅读；不写回云端，不做多端同步。', '',
    '- 接入路径：官方 MCP + API Key，应用层只放行读工具。',
    '- 本地数据：建立本地副本，浏览与搜索都读本地。',
    '- 搜索：本地全文搜索，确定性匹配；不用云端搜索兜底。', '',
    '## 里程碑', '',
    '| 阶段 | 时间 | 产出 |',
    '| --- | --- | --- |',
    '| 规格定稿 | 第 1 周 | 可开工规格 |',
    '| 本地副本 | 第 2–3 周 | 同步 + 检索 |',
    '| 界面联调 | 第 4 周 | 可演示版本 |', '',
    '## 同步状态机', '',
    '~~~ts',
    'type SyncMode =',
    '  | "normal"',
    '  | "syncing"',
    '  | "syncError"',
    '  | "keyExpired";',
    '~~~', '',
    '## 待办', '',
    '- [x] 确认内容范围',
    '- [x] 确认本地数据策略',
    '- [ ] 完成界面原型评审',
    '- [ ] 补齐验收标准', '',
    '更多背景见阅读清单与读书笔记。'
  ] },
  { id: 'n2', title: '周会纪要 12-15', type: 'note', folder: 'work', body: [
    '12 月 15 日 周会纪要', '',
    '参会：产品、研发、设计', '',
    '一、本周进展',
    '1. 接入路径调研完成，官方 MCP 可读目录、正文与搜索。',
    '2. 本地副本方案确认：目录树与可读正文存本机，图片/附件不缓存。',
    '3. 界面原型下周评审。', '',
    '二、待办',
    '- 产品：确认搜索筛选的默认行为',
    '- 研发：验证 listNotes 的 version 是否随正文变化',
    '- 设计：出三版低门槛界面方案', '',
    '备注：搜索词不出本机；云端 searchNotes 不作为兜底。'
  ] },
  { id: 'n3', title: '客户访谈记录', type: 'note', folder: 'work', body: [
    '客户访谈记录（2026-12-10）', '',
    '访谈对象：两位重度笔记用户（已匿名）', '',
    '核心发现：',
    '1. 找旧笔记主要靠搜索与文件夹路径，很少用标签。',
    '2. 对“本地可搜、离线可看”的诉求最强。',
    '3. 表格与脑图使用频率低，但希望条目还在，不要凭空消失。', '',
    '摘录：“搜不到就等于没写过。”', '',
    '后续：把“离线可看”放进首版验收。'
  ] },
  { id: 'n4', title: '2026 年度目标', type: 'md', folder: 'work', body: [
    '# 2026 年度目标', '',
    '## 工作', '',
    '- 把个人知识库迁到“可检索、可离线”的本地阅读器。',
    '- 每季度做一次体系化复盘。', '',
    '## 学习', '',
    '- 读完 12 本书，其中 4 本做长笔记。',
    '- 系统梳理一遍 TypeScript 类型体操。', '',
    '## 生活', '',
    '- 每周运动 3 次。',
    '- 至少两次长途旅行。'
  ] },
  { id: 'n5', title: '项目 A 需求清单', type: 'md', folder: 'work-a', body: [
    '# 项目 A 需求清单', '',
    '## 范围', '',
    '1. 本地副本：目录树与可读正文存本机。',
    '2. 阅读区：Markdown 渲染 / 笔记纯文本。',
    '3. 搜索：本地全文搜索，支持按类型筛选。',
    '4. 刷新：启动后台同步 + 手动刷新。', '',
    '## 不做', '',
    '- 不写回云端，不提供编辑入口',
    '- 不显示图片、附件、标签、回收站', '',
    '## 待确认', '',
    '- 空目录是否展示（当前：展示并标注为空）',
    '- 不支持类型在搜索结果中的排序位置'
  ] },
  { id: 'n6', title: '项目 A 进度看板', type: 'lxtable', folder: 'work-a', body: [] },
  { id: 'n7', title: '项目 A 复盘', type: 'md', folder: 'work-a', body: [
    '# 项目 A 复盘', '',
    '## 做对了什么', '',
    '- 先做本地只读副本，搜索体验马上稳定下来。',
    '- 把“同步失败保留旧数据”写进验收，避免半成品。', '',
    '## 待改进', '',
    '- 首次同步耗时要在界面上有明确进度与预期。',
    '- 搜索排序规则需要写进规格，不要留给实现猜。', '',
    '## 下一步', '',
    '按评审意见收口界面原型，进入验收标准。'
  ] },
  { id: 'n8', title: '读书笔记：系统设计', type: 'md', folder: 'study', body: [
    '# 读书笔记：系统设计', '',
    '## 三个核心问题', '',
    '1. 数据放在哪：本地副本优先，云端只负责刷新。',
    '2. 怎么找到：确定性的本地全文搜索，结果可解释。',
    '3. 坏了怎么办：有限重试，保留上次成功的数据。', '',
    '> 好的系统设计让失败路径和成功路径一样清楚。', '',
    '## 摘录', '',
    '- 先保证一致，再追求实时。',
    '- 能本地做的，就不要压到网络上。'
  ] },
  { id: 'n9', title: 'TypeScript 泛型笔记', type: 'md', folder: 'study', body: [
    '# TypeScript 泛型笔记', '',
    '## 基础', '',
    '- 泛型约束：extends 子句',
    '- 默认类型参数', '',
    '~~~ts',
    'type Result<T, E = Error> =',
    '  | { ok: true; value: T }',
    '  | { ok: false; error: E };',
    '~~~', '',
    '## 实战', '',
    '把状态机的返回值收窄成可辨识联合，调用方就不用到处写类型断言。'
  ] },
  { id: 'n10', title: '英语词汇', type: 'note', folder: 'study', body: [
    '英语词汇 · 本周', '',
    '1. resilient — 有韧性的，能恢复的',
    '2. deterministic — 确定性的',
    '3. incremental — 渐进的',
    '4. offline-first — 离线优先', '',
    '例句：A deterministic search rule is easier to explain.'
  ] },
  { id: 'n11', title: '课程大纲', type: 'md', folder: 'study', body: [
    '# 课程大纲', '',
    '- 第 1 讲：信息架构与导航',
    '- 第 2 讲：搜索与筛选的取舍',
    '- 第 3 讲：状态与失败路径',
    '- 第 4 讲：验收与交付', '',
    '每讲配一页练习，重点放在“可解释”。'
  ] },
  { id: 'n12', title: '阅读清单', type: 'md', folder: 'study', body: [
    '# 阅读清单', '',
    '| 书名 | 状态 |',
    '| --- | --- |',
    '| 置身事内 | 已读完 |',
    '| 人月神话 | 在读 |',
    '| 系统设计面试 | 待读 |', '',
    '读完后在对应目录写一篇长笔记。'
  ] },
  { id: 'n13', title: '《置身事内》读书笔记', type: 'md', folder: 'study-read', body: [
    '# 《置身事内》读书笔记', '',
    '## 核心概念', '',
    '- 地方政府的“土地财政”逻辑',
    '- 产业政策与市场机制的关系', '',
    '## 我的理解', '',
    '阅读时尽量把概念放回具体案例里理解，避免只记结论。', '',
    '## 摘抄', '',
    '> 理解现实，才有判断。'
  ] },
  { id: 'n14', title: '《人月神话》摘录', type: 'note', folder: 'study-read', body: [
    '《人月神话》摘录', '',
    '1. 向进度落后的项目中增加人手，只会使进度更加落后。',
    '2. 概念完整性是系统设计的核心。', '',
    '随手记：首版范围要小，边界要清楚。'
  ] },
  { id: 'n15', title: '旅行清单', type: 'md', folder: 'life', body: [
    '# 旅行清单', '',
    '## 必带', '',
    '- [x] 身份证',
    '- [x] 充电器与转接头',
    '- [ ] 离线地图（提前下载）',
    '- [ ] 常用药', '',
    '## 行程草稿', '',
    '- 第一天：老城区步行',
    '- 第二天：博物馆 + 书店',
    '- 第三天：返程'
  ] },
  { id: 'n16', title: '菜谱合集', type: 'note', folder: 'life', body: [
    '菜谱合集', '',
    '番茄炒蛋：番茄两个、鸡蛋三个，先炒蛋再合炒。',
    '清蒸鲈鱼：鱼身划刀，姜葱铺底，水开后蒸 8 分钟。',
    '冬瓜排骨汤：排骨焯水，小火炖 40 分钟。', '',
    '（备注：少油少盐。）'
  ] },
  { id: 'n17', title: '健身计划', type: 'lxtable', folder: 'life', body: [] },
  { id: 'n18', title: '产品点子', type: 'md', folder: 'idea', body: [
    '# 产品点子', '',
    '## 本地阅读器', '',
    '- 只读、本机、离线可看。',
    '- 搜索要快且可解释。', '',
    '## 其他想法', '',
    '- 每日复习卡片（暂不做）',
    '- 贴纸与主题（暂不做）'
  ] },
  { id: 'n19', title: '写作提纲', type: 'note', folder: 'idea', body: [
    '写作提纲', '',
    '题目：为什么本地优先更适合个人笔记', '',
    '1. 个人笔记是长期资产',
    '2. 网络与平台会变',
    '3. 本地副本 + 云端刷新',
    '4. 边界：只读、不写回', '',
    '备注：少讲架构，多讲使用体验。'
  ] },
  { id: 'n20', title: '空白笔记', type: 'note', folder: 'idea', body: [] },
  { id: 'n21', title: '年度规划脑图', type: 'mindmap', folder: 'res', body: [] },
  { id: 'n22', title: '2025 总结', type: 'md', folder: 'archive', body: [
    '# 2025 总结', '',
    '## 做得好的', '',
    '- 坚持每周整理一次笔记。',
    '- 完成了两个长期项目。', '',
    '## 明年想改的', '',
    '- 少收藏，多整理。',
    '- 把“以后再看”变成“这周看完”。'
  ] },
  { id: 'n23', title: '旧项目复盘', type: 'note', folder: 'archive', body: [
    '旧项目复盘', '',
    '问题：文件散落在多个目录，找不到。',
    '后来：统一命名 + 每季度归档一次。',
    '结论：归档目录只保留结论性笔记，过程稿删掉。'
  ] }
];

/* ============ state ============ */
var state = {
  variant: 'A',
  folderId: 'all',
  noteId: 'n1',
  tabs: ['n1'],
  query: '',
  filter: 'all',
  mode: 'normal',
  empty: false,
  syncing: false,
  syncPercent: 0,
  lastSync: '今天 12:40',
  readFail: false,
  drawerOpen: false,
  bList: true,
  modal: null,
  keyDraft: '',
  toast: null,
  collapsed: {},
  focusReader: false
};
var syncTimer = null;
var toastTimer = null;

/* ============ helpers ============ */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function folderById(id) {
  for (var i = 0; i < FOLDERS.length; i++) { if (FOLDERS[i].id === id) return FOLDERS[i]; }
  return null;
}
function noteById(id) {
  for (var i = 0; i < NOTES.length; i++) { if (NOTES[i].id === id) return NOTES[i]; }
  return null;
}
function childFolders(pid) {
  return FOLDERS.filter(function(f) { return f.parent === pid; });
}
function isReadable(n) { return n.type === 'md' || n.type === 'note'; }
function noteText(n) { return (n.body || []).join('\n'); }
function folderChain(id) {
  var out = [];
  var cur = folderById(id);
  while (cur) { out.unshift(cur); cur = cur.parent ? folderById(cur.parent) : null; }
  return out;
}
function folderPathText(id) {
  var chain = folderChain(id);
  if (!chain.length) return '根目录';
  return chain.map(function(f) { return f.name; }).join(' / ');
}
function isDescendant(fid, ancestor) {
  var cur = folderById(fid);
  while (cur) {
    if (cur.id === ancestor) return true;
    cur = cur.parent ? folderById(cur.parent) : null;
  }
  return false;
}
function subtreeTotal(fid) {
  var c = 0;
  NOTES.forEach(function(n) { if (isDescendant(n.folder, fid)) c++; });
  return c;
}
function subtreeVisible(fid) {
  var c = 0;
  NOTES.forEach(function(n) { if (isDescendant(n.folder, fid) && typeAllowed(n)) c++; });
  return c;
}
function typeAllowed(n) { return state.filter === 'all' || n.type === state.filter; }
function sortNotes(arr) {
  return arr.slice().sort(function(a, b) {
    return (folderPathText(a.folder) + ' / ' + a.title).localeCompare(folderPathText(b.folder) + ' / ' + b.title, 'zh-Hans-CN');
  });
}
function notesInFolder(fid) {
  var arr = fid === 'all' ? NOTES.slice() : NOTES.filter(function(n) { return n.folder === fid; });
  return sortNotes(arr);
}
function stripMd(s) {
  return String(s)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\*\*|\*|~~/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
function mdBody(n) {
  var md = noteText(n);
  if (n.type !== 'md') return md;
  var lines = md.split('\n');
  var h1 = /^#\s+(.*)$/.exec(lines[0] || '');
  if (h1 && h1[1].trim() === n.title.trim()) return lines.slice(1).join('\n');
  return md;
}
function plainText(n) {
  if (n.type === 'md') return stripMd(mdBody(n));
  return noteText(n);
}
function excerpt(n, max) {
  var t = plainText(n).replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.length > max ? t.slice(0, max) + '…' : t;
}
function typeBadge(t) {
  var m = TYPE_META[t] || { label: t };
  return '<span class="badge ' + t + '">' + m.label + '</span>';
}

/* ============ markdown renderer (low-fi GFM subset) ============ */
function inlineMd(s) {
  var t = esc(s);
  t = t.replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return t;
}
function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function(x) { return x.trim(); });
}
function mdToHtml(md) {
  var lines = String(md).split('\n');
  var html = '';
  var para = [];
  var i = 0;
  function flushPara() {
    if (para.length) { html += '<p>' + inlineMd(para.join(' ')) + '</p>'; para = []; }
  }
  while (i < lines.length) {
    var line = lines[i];
    if (/^(?:\x60{3}|~{3})/.test(line)) {
      flushPara();
      var fence = line.slice(0, 3);
      var code = [];
      i++;
      while (i < lines.length && lines[i].slice(0, 3) !== fence) { code.push(lines[i]); i++; }
      i++;
      html += '<pre><code>' + esc(code.join('\n')) + '</code></pre>';
      continue;
    }
    if (/^\s*$/.test(line)) { flushPara(); i++; continue; }
    var m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) {
      flushPara();
      var lvl = m[1].length;
      html += '<h' + lvl + '>' + inlineMd(m[2]) + '</h' + lvl + '>';
      i++;
      continue;
    }
    if (/^---+$/.test(line.trim())) { flushPara(); html += '<hr>'; i++; continue; }
    if (/^>\s?/.test(line)) {
      flushPara();
      var q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      html += '<blockquote>' + q.map(function(x) { return '<p>' + inlineMd(x) + '</p>'; }).join('') + '</blockquote>';
      continue;
    }
    if (/^\|/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
      flushPara();
      var head = splitRow(line);
      i += 2;
      var rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      html += '<table><thead><tr>' + head.map(function(c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function(r) {
        return '<tr>' + r.map(function(c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
      continue;
    }
    if (/^\s*-\s+\[[ xX]\]\s+/.test(line)) {
      flushPara();
      var items = [];
      while (i < lines.length && /^\s*-\s+\[[ xX]\]\s+/.test(lines[i])) {
        var done = /^\s*-\s+\[[xX]\]/.test(lines[i]);
        var txt = lines[i].replace(/^\s*-\s+\[[ xX]\]\s+/, '');
        items.push('<li class="task"><span class="task-box' + (done ? ' done' : '') + '">' + (done ? '✓' : '') + '</span><span>' + inlineMd(txt) + '</span></li>');
        i++;
      }
      html += '<ul class="task-list">' + items.join('') + '</ul>';
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      flushPara();
      var ul = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]) && !/^\s*-\s+\[[ xX]\]/.test(lines[i])) {
        ul.push('<li>' + inlineMd(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
        i++;
      }
      html += '<ul>' + ul.join('') + '</ul>';
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      flushPara();
      var ol = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        ol.push('<li>' + inlineMd(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
        i++;
      }
      html += '<ol>' + ol.join('') + '</ol>';
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flushPara();
  return html;
}

/* ============ search ============ */
function makeSnippet(plain, kw, idx) {
  var start = Math.max(0, idx - 26);
  var end = Math.min(plain.length, idx + kw.length + 40);
  return {
    before: (start > 0 ? '…' : '') + plain.slice(start, idx),
    match: plain.slice(idx, idx + kw.length),
    after: plain.slice(idx + kw.length, end) + (end < plain.length ? '…' : '')
  };
}
function searchNotes(q, filter) {
  var kw = String(q || '').trim().toLowerCase();
  var out = [];
  if (!kw) return out;
  NOTES.forEach(function(n) {
    if (filter !== 'all' && n.type !== filter) return;
    var titleHit = n.title.toLowerCase().indexOf(kw) >= 0;
    var bodyHit = false;
    var snippet = null;
    if (isReadable(n)) {
      var plain = plainText(n);
      var idx = plain.toLowerCase().indexOf(kw);
      if (idx >= 0) { bodyHit = true; snippet = makeSnippet(plain, kw, idx); }
    }
    if (titleHit || bodyHit) out.push({ note: n, titleHit: titleHit, bodyHit: bodyHit, snippet: snippet });
  });
  out.sort(function(a, b) {
    if (a.titleHit !== b.titleHit) return a.titleHit ? -1 : 1;
    return (folderPathText(a.note.folder) + ' / ' + a.note.title).localeCompare(folderPathText(b.note.folder) + ' / ' + b.note.title, 'zh-Hans-CN');
  });
  return out;
}
function highlightSnippet(s) {
  return esc(s.before) + '<mark>' + esc(s.match) + '</mark>' + esc(s.after);
}

/* ============ UI pieces ============ */
function brandHtml() {
  return '<div class="brand"><span class="brand-mark">' + ICONS.doc + '</span><div class="brand-text"><div class="brand-name">本地笔记阅读器</div><div class="brand-sub">只读 · 本机</div></div></div>';
}
function searchBoxHtml(placeholder) {
  return '<div class="searchbox"><span class="search-ico">' + ICONS.search + '</span><input class="search-input" id="search-input" type="text" spellcheck="false" autocomplete="off" placeholder="' + esc(placeholder) + '" value="' + esc(state.query) + '">' +
    (state.query ? '<button class="clear-x" data-action="clear-search" title="清除搜索">' + ICONS.close + '</button>' : '') + '</div>';
}
function syncStatusHtml() {
  if (state.syncing) return '<span class="spin"></span><span>正在同步… ' + state.syncPercent + '%</span>';
  if (state.mode === 'syncError') return '<span class="dot bad"></span><span>同步失败 · 数据截至 ' + esc(state.lastSync) + '</span>';
  if (state.mode === 'offline') return '<span class="dot warn"></span><span>离线 · 数据截至 ' + esc(state.lastSync) + '</span>';
  if (state.mode === 'keyExpired') return '<span class="dot bad"></span><span>凭据失效 · 数据截至 ' + esc(state.lastSync) + '</span>';
  return '<span class="dot ok"></span><span>已同步 · ' + esc(state.lastSync) + '</span>';
}
function syncAreaHtml() {
  return '<div class="sync-area"><div class="sync-status">' + syncStatusHtml() + '</div>' +
    '<button class="btn" data-action="refresh"' + (state.syncing ? ' disabled' : '') + '>' + ICONS.refresh + '<span>' + (state.syncing ? '同步中' : '刷新') + '</span></button>' +
    '<button class="icon-btn" data-action="settings" title="设置">' + ICONS.gear + '</button></div>';
}
function progressBarHtml() {
  if (!state.syncing || state.empty) return '';
  return '<div class="sync-progress"><div class="sync-progress-fill" style="width:' + state.syncPercent + '%"></div></div>';
}
function bannerHtml() {
  if (state.syncing || state.empty) return '';
  var cls = '', ico = '', text = '', btn = '';
  if (state.mode === 'syncError') {
    cls = 'warn'; ico = ICONS.alert;
    text = '同步失败：网络错误，已保留上次成功的数据（' + esc(state.lastSync) + '）。';
    btn = '<button class="btn small" data-action="retry">重试</button>';
  } else if (state.mode === 'offline') {
    cls = 'warn'; ico = ICONS.alert;
    text = '当前离线：正在显示本地副本（截至 ' + esc(state.lastSync) + '），已同步内容仍可阅读。';
    btn = '<button class="btn small" data-action="retry">重试</button>';
  } else if (state.mode === 'keyExpired') {
    cls = 'bad'; ico = ICONS.key;
    text = 'API Key 已失效（401 / 10002），同步已停止。本地内容仍可阅读；更新 Key 后重试。';
    btn = '<button class="btn small" data-action="open-key">更新 API Key</button>';
  } else {
    return '';
  }
  return '<div class="banner ' + cls + '"><span class="banner-ico">' + ico + '</span><div class="banner-text">' + text + '</div>' + btn + '</div>';
}
function toastHtml() {
  return state.toast ? '<div class="toast">' + esc(state.toast) + '</div>' : '';
}
function chipsHtml() {
  return '<div class="chips">' + FILTERS.map(function(f) {
    return '<button class="chip' + (state.filter === f.id ? ' active' : '') + '" data-action="set-filter" data-id="' + f.id + '">' + f.label + '</button>';
  }).join('') + '</div>';
}
function emptyBlock(iconName, title, sub, actions) {
  var h = '<div class="empty-block"><div class="empty-ico">' + (ICONS[iconName] || ICONS.search) + '</div><div class="empty-title">' + title + '</div><div class="empty-sub">' + sub + '</div>';
  if (actions && actions.length) {
    h += '<div class="empty-actions">' + actions.map(function(a) {
      return '<button class="btn' + (a.primary ? ' primary' : '') + '" data-action="' + a.action + '">' + a.label + '</button>';
    }).join('') + '</div>';
  }
  return h + '</div>';
}
function searchEmptyHtml(q) {
  return emptyBlock('search', '没有找到匹配「' + esc(q) + '」的笔记', '仅搜索本地已同步内容（截至 ' + esc(state.lastSync) + '）；可以试试更短的关键词，或调整类型筛选。', [
    { label: '清除搜索', action: 'clear-search', primary: true },
    { label: '重置筛选', action: 'clear-filter' }
  ]);
}
function folderEmptyHtml() {
  if (state.filter !== 'all') {
    return emptyBlock('filter', '当前筛选下没有笔记', '这个文件夹里没有符合该类型的笔记；可以重置筛选查看全部。', [
      { label: '重置筛选', action: 'clear-filter', primary: true }
    ]);
  }
  var sub = state.folderId === 'res-fav' ? '这是一个空目录；同步会保留空目录，方便你知道它在账号里存在。' : '这个文件夹目前是空的。';
  return emptyBlock('folder', '这个文件夹里还没有笔记', sub, []);
}

function treeRowsHtml() {
  var h = '';
  h += '<div class="tree-row' + (state.folderId === 'all' ? ' active' : '') + '" data-action="select-folder" data-id="all"><span class="tree-caret empty"></span><span class="tree-ico">' + ICONS.stack + '</span><span class="tree-name">全部笔记</span><span class="tree-count">' + NOTES.length + '</span></div>';
  function walk(pid, depth) {
    childFolders(pid).forEach(function(f) {
      var kids = childFolders(f.id);
      var collapsed = !!state.collapsed[f.id];
      h += '<div class="tree-row' + (state.folderId === f.id ? ' active' : '') + '" data-action="select-folder" data-id="' + f.id + '" style="padding-left:' + (8 + depth * 16) + 'px">';
      h += '<span class="tree-caret' + (kids.length ? '' : ' empty') + '" data-action="toggle-folder" data-id="' + f.id + '">' + (kids.length ? (collapsed ? ICONS.chevRight : ICONS.chevDown) : '') + '</span>';
      h += '<span class="tree-ico">' + ICONS.folder + '</span><span class="tree-name">' + esc(f.name) + '</span><span class="tree-count">' + subtreeTotal(f.id) + '</span></div>';
      if (!collapsed) walk(f.id, depth + 1);
    });
  }
  walk(null, 0);
  return h;
}

function compactRowHtml(n, showFolder) {
  var active = state.noteId === n.id;
  var unsupported = !isReadable(n);
  var h = '<div class="note-row compact' + (active ? ' active' : '') + (unsupported ? ' unsupported' : '') + '" data-action="open-note" data-id="' + n.id + '" title="' + esc(n.title) + '">';
  h += '<div class="row-top"><span class="row-title">' + esc(n.title) + '</span>' + typeBadge(n.type) + (unsupported ? '<span class="tag-nr">不支持</span>' : '') + '</div>';
  if (showFolder) h += '<div class="row-path">' + esc(folderPathText(n.folder)) + '</div>';
  h += '</div>';
  return h;
}
function resultRowHtml(r) {
  var n = r.note;
  var active = state.noteId === n.id;
  var unsupported = !isReadable(n);
  var h = '<div class="note-row' + (active ? ' active' : '') + (unsupported ? ' unsupported' : '') + '" data-action="open-note" data-id="' + n.id + '" title="' + esc(n.title) + '">';
  h += '<div class="row-top"><span class="row-title">' + esc(n.title) + '</span>' + typeBadge(n.type) + (unsupported ? '<span class="tag-nr">不支持阅读</span>' : '') + '</div>';
  h += '<div class="row-path">' + esc(folderPathText(n.folder)) + ' · ' + (r.titleHit ? '标题命中' : '正文命中') + '</div>';
  if (r.snippet) h += '<div class="row-snippet">' + highlightSnippet(r.snippet) + '</div>';
  h += '</div>';
  return h;
}
function bRowHtml(n, r) {
  var unsupported = !isReadable(n);
  var h = '<div class="b-row' + (unsupported ? ' unsupported' : '') + '" data-action="open-note" data-id="' + n.id + '">';
  h += '<div class="b-row-top"><span class="b-row-title">' + esc(n.title) + '</span>' + typeBadge(n.type) + (unsupported ? '<span class="tag-nr">不支持阅读</span>' : '') + '</div>';
  h += '<div class="b-row-path">' + esc(folderPathText(n.folder)) + (r && r.titleHit ? ' · 标题命中' : (r && r.bodyHit ? ' · 正文命中' : '')) + '</div>';
  if (r && r.snippet) h += '<div class="b-row-snippet">' + highlightSnippet(r.snippet) + '</div>';
  else if (isReadable(n)) {
    var ex = excerpt(n, 76);
    if (ex) h += '<div class="b-row-snippet">' + esc(ex) + '</div>';
  } else {
    h += '<div class="b-row-snippet muted">当前接入方式不支持阅读这篇笔记，条目仍保留在目录与搜索中。</div>';
  }
  h += '</div>';
  return h;
}

function readerHeaderHtml(n) {
  var unsupported = !isReadable(n);
  var h = '<div class="reader-head">';
  h += '<div class="reader-title-row"><h1 class="reader-title">' + esc(n.title) + '</h1>' + typeBadge(n.type) + (unsupported ? '<span class="tag-nr">不支持阅读</span>' : '') + '</div>';
  h += '<div class="reader-meta"><span>' + esc(folderPathText(n.folder)) + '</span><span class="sep">·</span><span>本地副本</span><span class="sep">·</span><span>' + TYPE_META[n.type].label + '</span></div>';
  h += '</div>';
  return h;
}
function readerBodyHtml(n) {
  if (state.readFail && isReadable(n)) {
    return '<div class="state-block"><div class="state-ico bad">' + ICONS.alert + '</div><div class="state-title">读取这篇笔记失败</div>' +
      '<div class="state-text">本地副本里暂时没有可用正文；已保留上次成功同步的数据。<br>可以重试读取，或稍后刷新同步。</div>' +
      '<div class="state-actions"><button class="btn primary" data-action="retry-read">重试读取</button><button class="btn" data-action="refresh">刷新同步</button></div>' +
      '<div class="state-foot">原型状态模拟：GET_NOTE_FAILED；真实实现中读取失败只影响这一篇，不中断整次同步。</div></div>';
  }
  if (!isReadable(n)) {
    var isTable = n.type === 'lxtable';
    return '<div class="state-block"><div class="state-ico">' + (isTable ? ICONS.grid : ICONS.map) + '</div>' +
      '<div class="state-title">' + (isTable ? '协同表格' : '脑图') + '暂不支持在当前接入路径下阅读</div>' +
      '<div class="state-text">官方 MCP 路径不提供这类笔记的正文，读取会返回失败。<br>条目仍保留在目录与搜索结果中，方便你知道它存在。</div>' +
      '<div class="state-tags"><span class="tag">仅保留条目</span><span class="tag">不加载正文</span><span class="tag">getNoteTextContent 返回失败</span></div></div>';
  }
  var text = noteText(n);
  if (!text.trim()) {
    return '<div class="state-block"><div class="state-ico">' + ICONS.doc + '</div><div class="state-title">这篇笔记的正文为空</div><div class="state-text">本地副本同步到的是空内容；原笔记可能本来就没有正文。</div></div>';
  }
  if (n.type === 'md') return '<article class="prose">' + mdToHtml(mdBody(n)) + '</article>';
  return '<article class="prose plain">' + esc(text) + '</article>';
}
function readerPlaceholderHtml(title, sub) {
  return '<div class="placeholder"><div class="ph-ico">' + ICONS.doc + '</div><div class="ph-title">' + title + '</div><div class="ph-sub">' + sub + '</div></div>';
}

/* ============ Variant A ============ */
function aListHtml() {
  var q = state.query.trim();
  var searching = q.length > 0;
  var head = '', rows = '';
  if (searching) {
    var results = searchNotes(q, state.filter);
    head = '<div class="list-title">搜索「' + esc(q) + '」</div><div class="list-sub">' + results.length + ' 条结果 · 仅搜索本地已同步内容（截至 ' + esc(state.lastSync) + '）</div>';
    rows = results.length ? results.map(resultRowHtml).join('') : searchEmptyHtml(q);
  } else {
    var fname = state.folderId === 'all' ? '全部笔记' : (folderById(state.folderId) ? folderById(state.folderId).name : '全部笔记');
    var list = notesInFolder(state.folderId).filter(typeAllowed);
    head = '<div class="list-title">' + esc(fname) + '</div><div class="list-sub">' + list.length + ' 篇笔记' + (state.folderId === 'all' ? ' · 全部目录' : '') + (state.filter !== 'all' ? ' · 已筛选' : '') + '</div>';
    rows = list.length ? list.map(function(n) { return compactRowHtml(n, state.folderId === 'all'); }).join('') : folderEmptyHtml();
  }
  return '<section class="a-list"><div class="list-head">' + head + chipsHtml() + '</div><div class="list-body">' + rows + '</div></section>';
}
function aReaderInnerHtml() {
  var n = state.noteId ? noteById(state.noteId) : null;
  if (!n) return readerPlaceholderHtml('从左侧选择一篇笔记', '浏览、搜索和阅读都读取本机副本，不写回云端。');
  var focus = !!state.focusReader;
  var tools = '<div class="reader-tools"><button class="btn ghost" data-action="toggle-focus">' + (focus ? ICONS.back + '<span>退出专注（Esc）</span>' : '<span>专注阅读</span>') + '</button></div>';
  return '<div class="reader-scroll"><div class="reader-inner' + (focus ? ' focus' : '') + '">' + tools + readerHeaderHtml(n) + readerBodyHtml(n) + '</div></div>';
}
function renderA() {
  var focus = !!state.focusReader && !!state.noteId;
  var h = '<div class="app variant-a">';
  h += '<header class="topbar">' + brandHtml() + (focus ? '' : '<div class="a-search">' + searchBoxHtml('搜索标题与正文…') + '</div>') + syncAreaHtml() + '</header>';
  h += progressBarHtml() + bannerHtml();
  h += '<div class="a-main' + (focus ? ' focus' : '') + '">';
  if (!focus) {
    h += '<aside class="a-tree"><div class="tree-head">文件夹</div><div class="tree-scroll">' + treeRowsHtml() + '</div></aside>';
    h += aListHtml();
  }
  h += '<main class="a-reader">' + aReaderInnerHtml() + '</main>';
  h += '</div>';
  h += modalHtml() + toastHtml();
  h += '</div>';
  return h;
}

/* ============ Variant B ============ */
function breadcrumbHtml(fid) {
  if (fid === 'all') return '<div class="b-list-title">全部笔记</div>';
  var chain = folderChain(fid);
  var h = '<div class="b-crumbs"><button class="crumb" data-action="select-folder" data-id="all">全部笔记</button>';
  chain.forEach(function(f) {
    h += '<span class="crumb-sep">/</span><button class="crumb' + (f.id === fid ? ' current' : '') + '" data-action="select-folder" data-id="' + f.id + '">' + esc(f.name) + '</button>';
  });
  h += '</div>';
  return h;
}
function bListHtml() {
  var q = state.query.trim();
  var searching = q.length > 0;
  var h = '<div class="b-list-wrap">';
  if (state.folderId === 'all' && !searching) {
    h += '<div class="b-hero"><h1>找到你写过的东西</h1><p>按标题和正文搜索本机已同步的笔记；也可以按文件夹逐层浏览。所有浏览与搜索都不联网。</p></div>';
  }
  h += '<div class="b-searchrow">' + searchBoxHtml('搜索全部笔记的标题与正文…') + '</div>';
  h += '<div class="b-filters">' + chipsHtml() + (searching ? '<span class="b-search-hint">仅搜索本地已同步内容（截至 ' + esc(state.lastSync) + '）</span>' : '') + '</div>';
  if (searching) {
    var results = searchNotes(q, state.filter);
    h += '<div class="b-list-head"><div class="b-list-title">搜索「' + esc(q) + '」</div><div class="b-list-sub">' + results.length + ' 条结果</div></div>';
    h += results.length ? results.map(function(r) { return bRowHtml(r.note, r); }).join('') : searchEmptyHtml(q);
  } else {
    var list = notesInFolder(state.folderId).filter(typeAllowed);
    h += '<div class="b-list-head">' + breadcrumbHtml(state.folderId) + '<div class="b-list-sub">' + list.length + ' 篇笔记' + (state.filter !== 'all' ? ' · 已筛选' : '') + '</div></div>';
    h += list.length ? list.map(function(n) { return bRowHtml(n, null); }).join('') : folderEmptyHtml();
  }
  h += '</div>';
  return h;
}
function renderB() {
  var readerOpen = !!state.noteId && !state.bList;
  var h = '<div class="app variant-b">';
  h += '<header class="topbar">' + brandHtml() + '<button class="btn b-folder-btn" data-action="open-folder-drawer">' + ICONS.folder + '<span>文件夹</span></button>' + '<div class="top-spacer"></div>' + syncAreaHtml() + '</header>';
  h += progressBarHtml() + bannerHtml();
  h += '<main class="b-main">';
  if (readerOpen) {
    var n = noteById(state.noteId);
    h += '<div class="b-reader-wrap"><div class="b-reader-bar"><button class="btn ghost" data-action="back-to-list">' + ICONS.back + '<span>返回列表</span></button><div class="b-reader-crumb">' + esc(folderPathText(n.folder)) + '</div></div>';
    h += '<article class="b-article">' + readerHeaderHtml(n) + readerBodyHtml(n) + '</article></div>';
  } else {
    h += bListHtml();
  }
  h += '</main>';
  if (state.drawerOpen) {
    h += '<div class="drawer-overlay" data-action="close-drawer"></div><aside class="b-drawer"><div class="drawer-head"><div class="tree-head">文件夹</div><button class="icon-btn" data-action="close-drawer" title="关闭">' + ICONS.close + '</button></div><div class="tree-scroll">' + treeRowsHtml() + '</div></aside>';
  }
  h += modalHtml() + toastHtml();
  h += '</div>';
  return h;
}

/* ============ Variant C ============ */
function cOutlineBodyHtml() {
  var h = '';
  var any = false;
  function walk(pid, depth) {
    childFolders(pid).forEach(function(f) {
      var kids = childFolders(f.id);
      var direct = notesInFolder(f.id).filter(typeAllowed);
      var visible = subtreeVisible(f.id);
      if (state.filter !== 'all' && visible === 0) return;
      any = true;
      var collapsed = !!state.collapsed[f.id];
      h += '<div class="group-head' + (collapsed ? ' collapsed' : '') + '" data-action="toggle-folder" data-id="' + f.id + '" style="padding-left:' + (8 + depth * 14) + 'px">';
      h += '<span class="tree-caret">' + (collapsed ? ICONS.chevRight : ICONS.chevDown) + '</span><span class="tree-ico">' + ICONS.folder + '</span><span class="group-name">' + esc(f.name) + '</span><span class="tree-count">' + visible + '</span></div>';
      if (!collapsed) {
        direct.forEach(function(n) {
          h += '<div class="outline-note-wrap" style="padding-left:' + (24 + depth * 14) + 'px">' + compactRowHtml(n) + '</div>';
        });
        if (direct.length === 0 && kids.length === 0) {
          h += '<div class="outline-empty" style="padding-left:' + (42 + depth * 14) + 'px">（空）</div>';
        }
        walk(f.id, depth + 1);
      }
    });
  }
  walk(null, 0);
  if (!any) return emptyBlock('filter', '当前筛选下没有笔记', '没有符合该类型的笔记；重置筛选查看全部。', [{ label: '重置筛选', action: 'clear-filter', primary: true }]);
  return h;
}
function cOutlineHtml() {
  var q = state.query.trim();
  var searching = q.length > 0;
  var head = '', body = '';
  if (searching) {
    var results = searchNotes(q, state.filter);
    head = '<div class="outline-head"><div><div class="list-title">搜索「' + esc(q) + '」</div><div class="list-sub">' + results.length + ' 条结果 · 本地已同步内容（截至 ' + esc(state.lastSync) + '）</div></div><button class="icon-btn" data-action="clear-search" title="清除搜索">' + ICONS.close + '</button></div>' + chipsHtml();
    body = results.length ? results.map(resultRowHtml).join('') : searchEmptyHtml(q);
  } else {
    head = '<div class="outline-head"><div><div class="list-title">大纲</div><div class="list-sub">按文件夹分组 · ' + NOTES.length + ' 篇笔记</div></div></div>' + chipsHtml();
    body = cOutlineBodyHtml();
  }
  return '<aside class="c-outline"><div class="outline-head-wrap">' + head + '</div><div class="outline-body">' + body + '</div></aside>';
}
function cReaderHtml() {
  var h = '<section class="c-reader">';
  if (state.tabs.length) {
    h += '<div class="tabs">';
    state.tabs.forEach(function(id) {
      var n = noteById(id);
      if (!n) return;
      var active = state.noteId === id;
      h += '<div class="tab' + (active ? ' active' : '') + '" data-action="activate-tab" data-id="' + id + '"><span class="tab-dot ' + n.type + '"></span><span class="tab-name">' + esc(n.title) + '</span><button class="tab-x" data-action="close-tab" data-id="' + id + '" title="关闭标签">' + ICONS.close + '</button></div>';
    });
    h += '</div>';
  }
  h += '<div class="reader-scroll"><div class="reader-inner">';
  var n = state.noteId ? noteById(state.noteId) : null;
  if (!n) {
    if (state.tabs.length) h += readerPlaceholderHtml('选择一篇笔记', '点击上方的标签，或从左侧大纲里打开一篇笔记。');
    else h += readerPlaceholderHtml('从左侧打开一篇笔记', '可以同时打开多篇笔记，用上方标签切换；关闭最后一个标签会回到这个空态。');
  } else {
    h += readerHeaderHtml(n) + readerBodyHtml(n);
  }
  h += '</div></div></section>';
  return h;
}
function cStatusHtml() {
  var syncTxt = state.syncing ? ('正在同步… ' + state.syncPercent + '%') : ('上次成功同步：' + state.lastSync);
  return '<footer class="c-status"><div class="c-status-left"><span class="dot ok"></span><span>本地副本</span><span class="sep">·</span><span>' + NOTES.length + ' 篇笔记 / ' + FOLDERS.length + ' 个文件夹</span><span class="sep">·</span><span>' + syncTxt + '</span><span class="sep">·</span><span>4.2 MB</span></div><div class="c-status-right"><button class="btn small" data-action="refresh"' + (state.syncing ? ' disabled' : '') + '>' + ICONS.refresh + '<span>' + (state.syncing ? '同步中' : '刷新') + '</span></button><button class="btn small" data-action="settings">' + ICONS.gear + '<span>设置</span></button></div></footer>';
}
function renderC() {
  var h = '<div class="app variant-c">';
  h += '<header class="topbar">' + brandHtml() + '<div class="c-search">' + searchBoxHtml('搜索标题与正文…') + '</div>' + '<div class="sync-area"><div class="sync-status">' + syncStatusHtml() + '</div></div>' + '</header>';
  h += progressBarHtml() + bannerHtml();
  h += '<div class="c-main">' + cOutlineHtml() + cReaderHtml() + '</div>';
  h += cStatusHtml();
  h += modalHtml() + toastHtml();
  h += '</div>';
  return h;
}

/* ============ first run ============ */
function renderFirstRun() {
  var p = state.syncPercent;
  var dirDone = p < 40 ? Math.min(9, Math.round(p / 40 * 9)) : 9;
  var noteDone = p < 40 ? 0 : Math.round((p - 40) / 60 * 20);
  var phase = p < 40 ? '枚举文件夹' : '读取正文';
  var detail = p < 40 ? (dirDone + ' / 9 个文件夹') : (noteDone + ' / 20 篇正文');
  var h = '<div class="app variant-firstrun">';
  h += '<div class="firstrun"><div class="fr-card">';
  h += '<div class="fr-badge">' + ICONS.refresh + '</div>';
  h += '<h1 class="fr-title">正在建立本地副本…</h1>';
  h += '<p class="fr-sub">首次同步会把目录树与可读笔记（.md / .note）保存到本机。完成之后，浏览、阅读与搜索都读本地，断网或凭据失效时也能看已同步内容。</p>';
  h += '<div class="fr-steps">';
  h += '<div class="fr-step' + (p < 40 ? ' active' : '') + '"><span class="fr-step-dot"></span><div><div class="fr-step-name">枚举文件夹</div><div class="fr-step-val">' + dirDone + ' / 9</div></div></div>';
  h += '<div class="fr-step' + (p >= 40 ? ' active' : '') + '"><span class="fr-step-dot"></span><div><div class="fr-step-name">读取正文</div><div class="fr-step-val">' + noteDone + ' / 20</div></div></div>';
  h += '</div>';
  h += '<div class="progress"><div class="progress-fill" style="width:' + p + '%"></div></div>';
  h += '<div class="fr-meta"><span>正在同步 · ' + phase + ' ' + detail + '</span><span>' + p + '%</span></div>';
  h += '<p class="fr-hint">首次同步大约需要几分钟；若凭据失效（401 / 10002）会立即停止并提示你更换 Key。图片/附件与 .lxtable / .mindmap 不会拉取正文。</p>';
  h += '</div></div>';
  h += modalHtml() + toastHtml();
  h += '</div>';
  return h;
}

/* ============ modal ============ */
function settingsModalHtml() {
  return '<div class="modal-head"><h2>设置</h2><button class="icon-btn" data-action="close-modal" title="关闭">' + ICONS.close + '</button></div>' +
    '<div class="set-row"><div><div class="set-label">本地数据位置</div><div class="set-val mono">%LOCALAPPDATA%&#92;youdao-local-reader&#92;</div><div class="set-hint">不进仓库、不随项目走；清空后下次同步重建。</div></div></div>' +
    '<div class="set-row"><div><div class="set-label">本地占用</div><div class="set-val">4.2 MB · ' + NOTES.length + ' 篇笔记 / ' + FOLDERS.length + ' 个文件夹</div><div class="set-hint">上次成功同步：' + esc(state.lastSync) + '（不自动过期）</div></div></div>' +
    '<div class="set-row"><div><div class="set-label">API Key</div><div class="set-val">已保存到 Windows 凭据管理器</div><div class="set-hint">仅调用读工具；不写回云端、不外传。</div></div><button class="btn" data-action="open-key">更换 API Key</button></div>' +
    '<div class="modal-actions"><button class="btn danger" data-action="ask-clear">清空本地缓存…</button><div class="spacer"></div><button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="resync">' + ICONS.refresh + '<span>重新同步</span></button></div>';
}
function clearModalHtml() {
  return '<div class="modal-head"><h2>清空本地缓存？</h2><button class="icon-btn" data-action="close-modal" title="关闭">' + ICONS.close + '</button></div>' +
    '<p class="modal-p">清空后，本机保存的目录树、正文与搜索索引会从 <span class="mono">%LOCALAPPDATA%&#92;youdao-local-reader&#92;</span> 删除，需要重新同步全部内容（约几分钟）。</p>' +
    '<p class="modal-p muted">云端笔记不受影响，也不会写回云端。同步会重新建立本地副本。</p>' +
    '<div class="modal-actions"><div class="spacer"></div><button class="btn" data-action="close-modal">取消</button><button class="btn danger solid" data-action="confirm-clear">清空并重新同步</button></div>';
}
function keyModalHtml() {
  return '<div class="modal-head"><h2>更新 API Key</h2><button class="icon-btn" data-action="close-modal" title="关闭">' + ICONS.close + '</button></div>' +
    '<p class="modal-p">请到<a href="https://mopen.163.com/" target="_blank" rel="noopener">网易智能开发者平台</a>用已绑定手机号的账号登录，在「API 管理」创建并复制 API Key。</p>' +
    '<p class="modal-p muted">首版会把 Key 存入 Windows 凭据管理器，不写入项目目录、日志或票面。本原型不会保存任何输入。</p>' +
    '<input id="key-input" class="key-input" type="password" autocomplete="off" placeholder="粘贴 API Key（原型中任意输入即可）" value="' + esc(state.keyDraft) + '">' +
    '<div class="modal-actions"><span class="muted" style="font-size:11px">API Key 权限上含写入，应用层只放行读工具。</span><div class="spacer"></div><button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="save-key">保存并重试</button></div>';
}
function modalHtml() {
  if (!state.modal) return '';
  var inner = '';
  if (state.modal === 'settings') inner = settingsModalHtml();
  else if (state.modal === 'clear') inner = clearModalHtml();
  else if (state.modal === 'key') inner = keyModalHtml();
  return '<div class="modal-overlay" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true">' + inner + '</div></div>';
}

/* ============ render ============ */
function currentSimKey() {
  if (state.empty) return 'firstRun';
  if (state.readFail) return 'readFail';
  if (state.mode !== 'normal') return state.mode;
  if (state.query === '不存在的关键词') return 'emptySearch';
  return 'normal';
}
function updateChrome() {
  var vlabel = document.getElementById('variant-label');
  if (vlabel) vlabel.textContent = state.variant + ' · ' + VARIANT_NAMES[state.variant];
  var key = currentSimKey();
  var btns = document.querySelectorAll('[data-pstate]');
  for (var i = 0; i < btns.length; i++) {
    if (btns[i].getAttribute('data-pstate') === key) btns[i].classList.add('active');
    else btns[i].classList.remove('active');
  }
}
function render() {
  var app = document.getElementById('app');
  var active = document.activeElement;
  var focusId = null, selStart = null, selEnd = null;
  if (active && active.id === 'search-input') {
    focusId = 'search-input';
    try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch (e) {}
  }
  var html;
  if (state.empty) html = renderFirstRun();
  else if (state.variant === 'B') html = renderB();
  else if (state.variant === 'C') html = renderC();
  else html = renderA();
  app.innerHTML = html;
  if (focusId) {
    var el = document.getElementById(focusId);
    if (el) {
      el.focus();
      if (selStart !== null && selStart !== undefined) { try { el.setSelectionRange(selStart, selEnd); } catch (e) {} }
    }
  }
  if (state.modal === 'key') {
    var ki = document.getElementById('key-input');
    if (ki) { ki.focus(); try { ki.setSelectionRange(ki.value.length, ki.value.length); } catch (e) {} }
  }
  updateChrome();
}

/* ============ actions ============ */
function chooseNextVariant(dir) {
  var i = VARIANTS.indexOf(state.variant);
  var next = VARIANTS[(i + dir + VARIANTS.length) % VARIANTS.length];
  state.variant = next;
  if (next === 'B') state.bList = true;
  state.drawerOpen = false;
  state.modal = null;
  state.keyDraft = '';
  state.focusReader = false;
  updateUrl();
  render();
}
function updateUrl() {
  try {
    var u = new URL(location.href);
    u.searchParams.set('variant', state.variant);
    var k = currentSimKey();
    if (k === 'normal') u.searchParams.delete('state'); else u.searchParams.set('state', k);
    history.replaceState(null, '', u.toString());
  } catch (e) {}
}
function openNote(id) {
  var n = noteById(id);
  if (!n) return;
  state.noteId = id;
  if (state.tabs.indexOf(id) < 0) state.tabs.push(id);
  if (state.variant === 'B') state.bList = false;
  state.drawerOpen = false;
  render();
  var sc = document.querySelector('.reader-scroll');
  if (sc) sc.scrollTop = 0;
  var bm = document.querySelector('.b-main');
  if (bm) bm.scrollTop = 0;
}
function closeTab(id) {
  var i = state.tabs.indexOf(id);
  if (i < 0) return;
  state.tabs.splice(i, 1);
  if (state.noteId === id) {
    state.noteId = state.tabs.length ? state.tabs[Math.min(i, state.tabs.length - 1)] : null;
  }
  render();
}
function selectFolder(id) {
  state.folderId = id;
  state.query = '';
  state.filter = 'all';
  state.drawerOpen = false;
  state.focusReader = false;
  if (state.variant === 'B') state.bList = true;
  render();
  var bm = document.querySelector('.b-main');
  if (bm) bm.scrollTop = 0;
}

function showToast(msg) {
  state.toast = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function() {
    state.toast = null;
    toastTimer = null;
    render();
  }, 2800);
}
function startSync(opts) {
  if (state.syncing) return;
  var first = !!(opts && opts.first);
  if (first) { state.empty = true; state.mode = 'firstRun'; state.lastSync = '—'; }
  state.syncing = true;
  state.syncPercent = 0;
  render();
  var step = 0;
  var totalSteps = 26;
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(function() {
    step++;
    state.syncPercent = Math.min(100, Math.round(step / totalSteps * 100));
    if (step >= totalSteps) {
      clearInterval(syncTimer);
      syncTimer = null;
      state.syncing = false;
      state.empty = false;
      state.mode = 'normal';
      state.lastSync = '刚刚';
      state.syncPercent = 100;
      showToast('同步完成 · ' + NOTES.length + ' 篇笔记已更新');
      updateUrl();
      render();
    } else {
      render();
    }
  }, 105);
}
function onRefresh() {
  if (state.syncing) return;
  if (state.mode === 'keyExpired') {
    state.modal = 'key';
    state.keyDraft = '';
    render();
    return;
  }
  startSync();
}
function saveKey() {
  var wasExpired = state.mode === 'keyExpired';
  state.modal = null;
  state.keyDraft = '';
  if (wasExpired) {
    state.mode = 'normal';
    showToast('API Key 已更新，正在重试同步');
    startSync();
  } else {
    showToast('API Key 已更新');
    updateUrl();
    render();
  }
}
function confirmClear() {
  state.modal = null;
  state.keyDraft = '';
  state.empty = true;
  state.mode = 'firstRun';
  state.lastSync = '—';
  state.query = '';
  state.filter = 'all';
  state.noteId = null;
  state.tabs = [];
  state.bList = true;
  state.readFail = false;
  state.drawerOpen = false;
  startSync({ first: true });
}
function applySimState(name) {
  if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  state.syncing = false;
  state.readFail = false;
  state.modal = null;
  state.keyDraft = '';
  state.drawerOpen = false;
  state.toast = null;
  state.focusReader = false;
  if (name === 'normal') {
    state.empty = false;
    state.mode = 'normal';
    state.filter = 'all';
    state.query = '';
    if (state.lastSync === '—') state.lastSync = '今天 12:40';
    if (!state.noteId) {
      state.noteId = 'n1';
      if (state.tabs.indexOf('n1') < 0) state.tabs.push('n1');
    }
  } else if (name === 'firstRun') {
    state.empty = true;
    state.mode = 'firstRun';
    state.lastSync = '—';
    state.query = '';
    state.filter = 'all';
    state.noteId = null;
    state.tabs = [];
    state.bList = true;
    updateUrl();
    startSync({ first: true });
    return;
  } else if (name === 'syncError') {
    state.empty = false;
    state.mode = 'syncError';
  } else if (name === 'keyExpired') {
    state.empty = false;
    state.mode = 'keyExpired';
  } else if (name === 'offline') {
    state.empty = false;
    state.mode = 'offline';
  } else if (name === 'readFail') {
    state.empty = false;
    state.mode = 'normal';
    state.readFail = true;
    var cur = state.noteId ? noteById(state.noteId) : null;
    if (!cur || !isReadable(cur)) {
      state.noteId = 'n1';
      if (state.tabs.indexOf('n1') < 0) state.tabs.push('n1');
    }
    if (state.variant === 'B') state.bList = false;
  } else if (name === 'emptySearch') {
    state.empty = false;
    state.mode = 'normal';
    state.query = '不存在的关键词';
    state.filter = 'all';
    state.noteId = null;
    state.tabs = [];
    state.bList = true;
  }
  updateUrl();
  render();
}

/* ============ chrome ============ */
function initChrome() {
  var c = document.getElementById('proto-chrome');
  var states = [
    ['normal', '正常（已同步）'],
    ['firstRun', '首次同步'],
    ['syncError', '同步失败'],
    ['keyExpired', '凭据失效'],
    ['offline', '离线'],
    ['readFail', '单篇读取失败'],
    ['emptySearch', '空搜索结果']
  ];
  var h = '';
  h += '<div class="proto-left"><button class="proto-chip" data-action="toggle-proto-panel">' + ICONS.flask + '<span>状态模拟</span></button>';
  h += '<div class="proto-panel" id="proto-panel"><div class="proto-panel-title">状态模拟 <span>原型控制，不属于产品界面</span></div><div class="proto-panel-btns">';
  states.forEach(function(s) { h += '<button data-pstate="' + s[0] + '">' + s[1] + '</button>'; });
  h += '</div><div class="proto-panel-hint">点选后立即在当前方案里演示对应状态；不会改动原型内的示例数据。首次同步会自动跑完进度。</div></div></div>';
  h += '<div class="proto-center"><button class="prev" data-action="prev-variant" title="上一个方案（←）">' + ICONS.chevRight + '</button><span id="variant-label">A · 三栏文件管理器</span><button class="next" data-action="next-variant" title="下一个方案（→）">' + ICONS.chevRight + '</button></div>';
  h += '<div class="proto-right">界面原型 · 非产品界面</div>';
  c.innerHTML = h;
}

function initFromUrl() {
  var p;
  try { p = new URLSearchParams(location.search || ''); } catch (e) { return; }
  var v = (p.get('variant') || '').toUpperCase();
  if (v === 'A' || v === 'B' || v === 'C') {
    state.variant = v;
    if (v === 'B') state.bList = true;
  }
  var s = p.get('state') || '';
  if (s === 'firstRun') {
    state.empty = true;
    state.mode = 'firstRun';
    state.lastSync = '—';
    state.noteId = null;
    state.tabs = [];
  } else if (s === 'syncError') { state.mode = 'syncError'; }
  else if (s === 'keyExpired') { state.mode = 'keyExpired'; }
  else if (s === 'offline') { state.mode = 'offline'; }
  else if (s === 'readFail') { state.readFail = true; state.bList = false; }
  else if (s === 'emptySearch') { state.query = '不存在的关键词'; state.noteId = null; state.tabs = []; state.bList = true; }
  else if (s === 'emptyFolder') { state.folderId = 'res-fav'; }
  var openId = p.get('open');
  if (openId) {
    var on = noteById(openId);
    if (on) {
      state.noteId = on.id;
      state.tabs = [on.id];
      if (state.variant === 'B') state.bList = false;
    }
  }
  if (p.get('focus') === '1') state.focusReader = true;
}

/* ============ events ============ */
document.addEventListener('click', function(e) {
  if (!e.target || !e.target.closest) return;
  var pbtn = e.target.closest('[data-pstate]');
  if (pbtn) { applySimState(pbtn.getAttribute('data-pstate')); return; }
  var el = e.target.closest('[data-action]');
  if (!el) return;
  var a = el.getAttribute('data-action');
  var id = el.getAttribute('data-id');
  if (a === 'prev-variant') { chooseNextVariant(-1); }
  else if (a === 'next-variant') { chooseNextVariant(1); }
  else if (a === 'toggle-proto-panel') {
    var panel = document.getElementById('proto-panel');
    if (panel) panel.classList.toggle('open');
  }
  else if (a === 'open-note') { openNote(id); }
  else if (a === 'select-folder') { selectFolder(id); }
  else if (a === 'toggle-folder') { state.collapsed[id] = !state.collapsed[id]; render(); }
  else if (a === 'refresh') { onRefresh(); }
  else if (a === 'retry') { onRefresh(); }
  else if (a === 'settings') { state.modal = 'settings'; render(); }
  else if (a === 'open-key') { state.modal = 'key'; state.keyDraft = ''; render(); }
  else if (a === 'save-key') { saveKey(); }
  else if (a === 'close-modal') {
    if (e.target === el) { state.modal = null; state.keyDraft = ''; render(); }
  }
  else if (a === 'ask-clear') { state.modal = 'clear'; render(); }
  else if (a === 'confirm-clear') { confirmClear(); }
  else if (a === 'resync') { state.modal = null; startSync(); }
  else if (a === 'open-folder-drawer') { state.drawerOpen = true; render(); }
  else if (a === 'close-drawer') { state.drawerOpen = false; render(); }
  else if (a === 'back-to-list') { state.bList = true; render(); }
  else if (a === 'close-tab') { closeTab(id); }
  else if (a === 'activate-tab') { state.noteId = id; render(); }
  else if (a === 'clear-search') {
    state.query = '';
    render();
    var si = document.getElementById('search-input');
    if (si) si.focus();
  }
  else if (a === 'clear-filter') { state.filter = 'all'; render(); }
  else if (a === 'set-filter') { state.filter = id; render(); }
  else if (a === 'retry-read') { state.readFail = false; render(); }
  else if (a === 'toggle-focus') { state.focusReader = !state.focusReader; render(); }
});

var composing = false;
document.addEventListener('compositionstart', function(e) {
  if (e.target && e.target.classList && e.target.classList.contains('search-input')) composing = true;
});
document.addEventListener('compositionend', function(e) {
  if (e.target && e.target.classList && e.target.classList.contains('search-input')) {
    composing = false;
    state.query = e.target.value;
    render();
  }
});
document.addEventListener('input', function(e) {
  var t = e.target;
  if (!t || !t.classList) return;
  if (t.classList.contains('search-input')) {
    if (composing) return;
    state.query = t.value;
    render();
  } else if (t.id === 'key-input') {
    state.keyDraft = t.value;
  }
});
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    if (state.modal) { state.modal = null; state.keyDraft = ''; render(); return; }
    if (state.drawerOpen) { state.drawerOpen = false; render(); return; }
    if (state.focusReader) { state.focusReader = false; render(); return; }
  }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (state.modal) return;
  var t = e.target;
  var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || (t && t.isContentEditable)) return;
  e.preventDefault();
  chooseNextVariant(e.key === 'ArrowRight' ? 1 : -1);
});

/* ============ boot ============ */
initFromUrl();
initChrome();
render();
if (state.empty && !state.syncing) startSync({ first: true });

})();

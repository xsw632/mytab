# MyTab 改进计划

> **使用说明（每个 session 必读）**
> - 本文档是后续所有改动的唯一依据，按批次从上到下执行：**先完成前一批次，再开始下一批次**。
> - 每完成一个任务：把 `- [ ]` 改为 `- [x]`，并在批次标题的状态栏更新进度；每个任务单独提交一次 commit。
> - 文中行号基于 2026-07-10 的代码（commit `36a3ad8` + 当时的工作区改动），可能漂移，**以函数名/符号定位为准**。
> - 如发现某任务描述与实际代码不符，先在该任务下追加一行 `> 备注：...` 说明情况，再按实际情况处理，不要静默跳过。
> - 每个任务做完需通过"验收标准"，无法验证的部分在 commit message 中注明。

---

## 批次 0：前置（5 分钟）

**状态：✅ 已完成（2026-07-10）**

- [x] **0.1 提交当前工作区改动**
  - 涉及：`js/app.js`、`js/settings.js`、`js/shortcuts.js`（已有未提交改动）
  - 内容：壁纸提前并行加载、缓存未命中时先显示原图后台缓存、图标加载失败交给 `<img>` 的 error 降级链、新增 load 事件缓存最终成功的图标。
  - 操作：`node --check` 三个文件确认语法，然后提交，建议 message：`perf: 壁纸提前并行加载，图标失败走 img 降级链并缓存最终结果`
  - 同时把 `PLAN.md` 和 `CLAUDE.md` 以 `docs: 添加改进计划与工作指南` 单独提交。
  - 验收：`git status` 干净（`theme-warm-preview.html` 除外，它留给批次 4.4 处理）。

---

## 批次 1：紧急 —— 上架阻塞与用户可见 bug

**状态：✅ 已完成（2026-07-10）**

- [x] **1.1 收窄扩展权限**
  - 涉及：`manifest.json:24-30`
  - 问题：`tabs` + `<all_urls>` 会触发 Chrome 商店"读取和更改所有网站数据"警告并招致严格审核；README 声称的权限与之不符。
  - 改法：
    ```json
    "permissions": ["storage", "activeTab"],
    "host_permissions": [
      "https://www.google.com/*",
      "https://icons.duckduckgo.com/*",
      "https://images.unsplash.com/*",
      "https://api.open-meteo.com/*",
      "https://geocoding-api.open-meteo.com/*"
    ]
    ```
  - 原理说明：popup 的 `chrome.tabs.query` 读当前标签的 title/url，用户点击 popup 即触发 `activeTab` 授权，无需 `tabs`；`chrome.tabs.create` 不需要权限。用户自定义的任意域名图标/壁纸仍可通过 `<img>`/CSS 背景正常显示（不受 host 权限限制），只是无法 fetch 缓存到离线库——代码已有回退（`getOrFetch` 失败返回原 URL、`saveFromUrl` 静默 catch），属可接受降级。`updateIconCandidates` 里 fetch 目标网站 HTML 解析图标的功能对未授权域名会失败，已有 catch，候选列表仍有 Google/DuckDuckGo/apple-touch-icon 兜底。
  - 验收：重新加载扩展后 ① popup"添加当前网站"能正确取到标题和 URL；② 天气组件能获取/刷新；③ 内置 Unsplash 壁纸能显示并离线缓存；④ 扩展详情页不再显示"所有网站"权限。

- [x] **1.2 清洗 emoji 数据**
  - 涉及：`js/shortcuts.js` 顶部 `emojis` 对象（约 15-19 行）
  - 问题：`nature` 数组混入字符串 `' eagles'`；`objects` 数组大量条目是中文词（'鼠标'、'砖'、'刀'、'扫帚'、'棺材'……）而非 emoji，且有重复。emoji 选择器会把这些文字直接显示出来。
  - 改法：`nature` 里 `' eagles'` 替换为 `'🦅'`；`objects` 整组替换为下面这份去重后的纯 emoji 列表：
    ```js
    objects: ['⌚', '📱', '📲', '💻', '⌨️', '🖱️', '🖲️', '🕹️', '🗜️', '💽', '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥', '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️', '🎚️', '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋', '🔌', '💡', '🔦', '🕯️', '🧯', '💸', '💵', '💰', '💳', '💎', '⚖️', '🧰', '🔧', '🔨', '⚒️', '🛠️', '⛏️', '🔩', '⚙️', '🧲', '🧨', '🛡️', '🔮', '🧿', '🔭', '🔬', '💊', '💉', '🧬', '🌡️', '🧹', '🧺', '🧻', '🧼', '🧽', '🪣', '🔑', '🗝️', '🚪', '🪑', '🛋️', '🛏️', '🧸', '🖼️', '🛍️', '🛒', '🎁', '🎈', '🎏', '🎀', '🎊', '🎉', '🏮', '🧧', '✉️', '📩', '📨', '📧', '💌', '📥', '📤', '📦', '🏷️', '📁', '📂', '📅', '📆', '🗒️', '🗓️', '📇', '📈', '📉', '📊', '📋', '📌', '📍', '📎', '🖇️', '📏', '📐', '✂️', '🗃️', '🗄️', '🗑️', '🔒', '🔓', '🔏', '🔐', '⛓️', '🪜', '⚗️', '🧪', '🧫', '🛎️', '🧳']
    ```
  - 顺带检查 `common`、`smileys` 两组有无同类问题（快速目检即可）。
  - 验收：打开"添加快捷方式 → 表情符号"，四个分类里没有任何文字条目、无重复；分类弹窗的 emoji 网格（复用同一数据）同样正常。

- [x] **1.3 补 LICENSE 文件**
  - 问题：README 声称 MIT 并链接 `LICENSE`，但文件不存在。
  - 改法：在根目录创建标准 MIT LICENSE，版权行：`Copyright (c) 2026 xsw632`。
  - 验收：文件存在，README 中的链接有效。

- [x] **1.4 README 与代码同步**
  - 涉及：`README.md`
  - 改法：
    1. "权限说明"一节改为与 1.1 修改后的 manifest 完全一致（storage、activeTab、5 个 host）。
    2. "项目结构"补上 `js/db.js`（IndexedDB 图片缓存）、`js/i18n.js`（运行时多语言）、`_locales/`（商店文案多语言，8 种语言）。
    3. "更新日志"补 v2.0.0 条目（小组件、拖拽、离线图标缓存、多语言等，可从 `git log` 提炼）。
    4. 注明两套 i18n 的分工：`_locales` 只用于扩展名称/描述等商店文案；界面文案在 `js/i18n.js`（目前支持 zh_CN/en/fr/es/ja）。
  - 验收：README 中每一条与实际代码/manifest 一致，无失效链接。

---

## 批次 2：重要 —— 正确性与一致性

**状态：✅ 已完成（2026-07-10）**

- [x] **2.1 补齐 HTML 转义**
  - 涉及：`js/categories.js` 的 `render()`（`cat.name`、`cat.icon`、`title` 属性均未转义）；`js/shortcuts.js` 的 `getIconHtml()` 中 emoji 分支（`${shortcut.icon}` 未转义）及 custom URL 分支的 `data-src="${shortcut.icon}"`。
  - 问题：用户输入含 `"` 或 `<` 的名称/图标会破坏 DOM 结构（CSP 挡住了脚本执行，但结构注入仍是 bug）。
  - 改法：统一走 `Shortcuts.escapeHtml`（Categories 已复用 `Shortcuts.emojis`，复用转义函数保持同一风格）。逐一检查两文件中所有 `innerHTML` 模板插值，凡用户可控数据一律转义。
  - 验收：把某分类改名为 `"><img src=x>`，侧边栏显示为纯文本且布局正常；快捷方式 emoji 输入框填入 `<b>x</b>` 后卡片显示原文。
  > 备注：原 `escapeHtml` 用 `div.textContent → innerHTML` 实现，不转义引号，属性上下文（如 `title="..."`）仍可被 `"` 破坏；已改为 replace 链实现，同时转义 `& < > " '`，并顺带修复 `showTextFallback` 中名称首字符未转义的问题。

- [x] **2.2 删除死代码**
  - 涉及：`js/shortcuts.js` 的 `getWidgetDisplay()`（约 85 行，已被 `getWidgetDisplayV2` 取代）和 `moveCategoryShortcutsToHome()`（已被 `moveCategoryItemsToHome` 取代）。
  - 改法：先 `grep` 确认全仓库无调用，再删除。
  - 验收：`node --check js/shortcuts.js` 通过；小组件渲染、删除分类（其下条目移回首页）功能正常。

- [x] **2.3 修复 popup 的 order 计算**
  - 涉及：`js/popup.js` 的 `addCurrentWebsite()`（`order: shortcuts.filter(...).length`）
  - 问题：与主页面 `getNextOrderForCategory`（shortcuts+widgets 取 max+1）不一致，会产生重复序号导致排序不稳定。
  - 改法：popup 里按同样逻辑计算：取该分类下所有 shortcuts 和 widgets 的 `order` 最大值 +1（popup 已加载 widgets 数据）。
  - 验收：在含小组件的分类里通过 popup 添加网站，新卡片排在末尾且拖拽排序后不跳位。

- [x] **2.4 popup 国际化**
  - 涉及：`popup.html`、`js/popup.js`（全部硬编码中文：'请先选择一个分类'、'无背景'、'渐变背景' 等）
  - 改法：popup.html 引入 `js/i18n.js`，popup.js 启动时读 `settings.language` 并调用 `I18N.apply()`；HTML 静态文案加 `data-i18n` 属性；JS 内字符串改用 `I18N.t()`。需要在 `js/i18n.js` 五种语言里补充 popup 用到的 key（数量不多，约 10 个）。
  - 验收：设置语言为 English 后重新打开 popup，所有文案为英文；切回中文正常。

- [x] **2.5 migrateExistingIcons 环境守卫**
  - 涉及：`js/db.js` 的 `migrateExistingIcons()`
  - 问题：直接调用 `chrome.storage.local`，在非扩展环境（本地开发用 localStorage 回退时）抛 TypeError（未捕获的 Promise rejection）。
  - 改法：函数开头加守卫：`if (typeof chrome === 'undefined' || !chrome?.storage?.local) return;`
  - 验收：用浏览器直接打开 `newtab.html`（file:// 或本地静态服务器），控制台无未捕获异常。

---

## 批次 3：优化 —— 性能与体验

**状态：✅ 已完成（2026-07-10）**

- [x] **3.1 启动时只读一次存储**
  - 涉及：`js/app.js` 的 `init()`、`js/categories.js`/`js/shortcuts.js`/`js/settings.js` 各自的 `init()`
  - 问题：启动时 `Storage.getAll()` 被调用 4 次（App 提前壁纸 + 三个模块各一次），`applyWallpaper` 执行 2 次。
  - 改法：`App.init()` 读一次 `data`，作为参数传给 `Categories.init(data)`、`Shortcuts.init(data)`、`Settings.init(data)`（各 init 保留无参时自行读取的兼容逻辑亦可）；提前壁纸逻辑与 Settings 共用同一份 data，避免重复 applyWallpaper。
  - 验收：在 `Storage.getAll` 加临时计数 log，启动时只打印 1 次；壁纸、分类、快捷方式、设置面板均正常。

- [x] **3.2 Inter 字体本地打包（离线/隐私）**
  - 涉及：`newtab.html:9-11`、`popup.html:8-10`、`css/styles.css`
  - 问题：每开一个新标签页都请求 fonts.googleapis.com，离线时字体降级，且有隐私顾虑。
  - 改法：下载 Inter latin 子集 woff2（300/400/500/600/700）放入 `fonts/` 目录；`styles.css` 顶部加 `@font-face` 声明；删除两个 HTML 里的 Google Fonts `<link>`（含 preconnect）。中文本来就走系统字体，不受影响。
  - 验收：断网重新加载扩展，新标签页字体与联网时一致；DevTools Network 面板无 fonts.googleapis.com/gstatic.com 请求。
  > 备注①：Google Fonts 现以单个可变字体文件服务 Inter（5 个字重同一 URL），故只需打包 1 个 `fonts/inter-latin-var.woff2`（48KB，覆盖 wght 100-900），@font-face 用 `font-weight: 100 900` 区间声明。
  > 备注②：popup.html 未引用 styles.css（样式全内联），@font-face 若只放 styles.css 会导致 popup 丢字体；改为新建共享的 `css/fonts.css`，两个 HTML 均引入。

- [x] **3.3 待办添加去掉 prompt()**
  - 涉及：`js/shortcuts.js` 中 `.widget-todo-add` 的点击处理（使用 `prompt()`）
  - 改法：点击"+今天/+本周"后在该待办组内显示内联输入框（回车提交、Esc 或失焦取消），提交后局部更新该卡片或整体 render。删除确认的 `confirm()` 本批次不动（4.x 可选）。
  - 验收：添加待办全程无浏览器原生弹窗；回车添加成功、Esc 取消；输入为空不添加。
  > 备注：新增 `showTodoInlineInput()`，todo-group 加 `data-scope` 定位；placeholder 复用 `todoAddTodayTitle/todoAddWeekTitle`，原仅供 prompt 用的 `promptAddTodoToday/Week` 两个 key 已从全部语言删除。

- [x] **3.4 运行时语言补齐（可选，工作量大可拆开）**
  - 涉及：`js/i18n.js`、`newtab.html` 的 `languageSelect`
  - 现状：`_locales` 有 8 种语言（仅商店文案），运行时只有 5 种。README 已在 1.4 说明分工，本任务是把 de/it/ko 补进运行时词典与语言下拉框。
  - 改法：参照 en 分支翻译三份词典（可用机器翻译初稿），`normalize()`/`locale()`/`weekHeaders()` 同步补分支。
  - 验收：切换到德/意/韩语后界面、日期、星期表头、问候语全部生效，无 key 直接显示的情况。
  > 备注：验收时发现预存 bug——`Categories`/`Shortcuts` 为顶层 `const`，不挂 window，settings.js 中 6 处 `window.Categories?.xxx`/`window.Shortcuts?.xxx` 防御调用一直静默跳过，导致切换语言后小组件文案（含日历星期表头）不即时刷新。已按 i18n.js/db.js 的现有约定在两模块底部补 `window.X = X` 挂载修复；Node 脚本校验 8 种语言 124 个 key 集合完全一致。

- [x] **3.5 数据导出/导入备份**
  - 背景：2026-07-10 用户误删扩展导致 `chrome.storage.local` 数据全部丢失，靠 7/7 的系统还原点卷影副本才找回（副本与提取结果在 `D:\mytab-recovery\`）。需要应用内备份能力避免再次发生。**用户可随时指定优先做本任务，不必等批次 2 完成。**
  - 涉及：`js/settings.js`（设置面板）、`newtab.html`、`js/i18n.js`
  - 改法：
    1. 设置面板新增"备份与恢复"区域：「导出数据」「导入数据」两个按钮。
    2. 导出：`Storage.getAll()` 结果包成 `{version: 1, exportedAt: <ISO 时间>, data: {settings, categories, shortcuts, widgets, currentCategory}}`，经 Blob + `<a download>` 下载为 `mytab-backup-YYYY-MM-DD.json`。
    3. 导入：`<input type="file" accept=".json">` 选文件，解析后校验结构（version 存在、5 个 key 类型正确），确认后逐 key 写入存储并刷新页面；解析或校验失败给出 I18N 错误提示且**不改动现有数据**。
    4. IndexedDB 图标/壁纸缓存不导出（联网自动重建）；`settings.customWallpaper` 若为 dataURL 随 settings 自然包含。
    5. 新增文案 key 补齐 `js/i18n.js` 全部语言。
  - 验收：导出 → 清空存储 → 导入后分类/快捷方式/小组件/设置与导出前一致；导入非法 JSON 或缺 key 的文件有错误提示且原数据不变；所有运行时语言文案正常。

---

## 批次 4：工程化与打磨（可选）

**状态：✅ 已完成（2026-07-10）**

- [x] **4.1 引入 ESLint（最小配置）**
  - 改法：创建 `package.json`（`"private": true`）+ ESLint flat config（browser + webextensions 环境，规则先只开 `no-unused-vars`、`no-undef` 等基础项）；加 `npm run lint`；修掉报出的明显问题。
  - 验收：`npm run lint` 零 error（warning 可保留）。
  > 备注：实装 ESLint 10.6 + globals 包；项目 7 个全局模块在 config 中声明；首跑 0 error 4 warning（均为未使用变量：db.js 的 hostname、shortcuts.js 的 month/t/modal），已全部修掉，现 lint 完全干净。

- [x] **4.2 渲染健壮性与性能**
  - 涉及：`js/shortcuts.js` 的 `render()`
  - 改法：① 待办勾选、天气刷新改为只更新对应卡片 DOM，不整格重建；② `render()` 加重入保护（渲染中再次调用则排队/合并）；③ 步骤 4 的图标网络加载从串行 for-await 改为并发（上限 3，复用 db.js 迁移的 worker 模式）。
  - 验收：勾选待办时其他卡片无闪烁（图标 img 不重建）；快速连续切换分类无错乱；多图标首次加载明显变快。
  > 备注：新增 `updateWidgetCard()`（单卡片 outerHTML 替换，事件全委托在网格容器无需重绑），待办勾选/内联添加、天气刷新共 4 处调用点改为局部更新；`render()` 拆出 `renderNow()`，重入时置 renderPending 合并为一次补渲染；图标加载抽成 `fetchAndApplyIcon()` 由 3 个 worker 消费队列。Playwright 验证：勾选与添加待办时 6 个图标 img 节点身份不变、日历卡片未动；连续 5 次快速切换分类后渲染正确无重复。③ 的"明显变快"依赖真实网络多图标场景，本地无法量化，由串行→3 并发的结构保证。

- [x] **4.3 无障碍基础**
  - 涉及：`js/categories.js` 渲染的分类项（div+click）、`newtab.html` 的搜索引擎选择器
  - 改法：分类项加 `role="button"` `tabindex="0"` 并支持 Enter/Space 触发；搜索引擎选择器同理；模态框加 `role="dialog"` `aria-modal="true"` 与标题关联。
  - 验收：仅用键盘（Tab/Enter/Esc）可完成：切换分类、换搜索引擎、打开并关闭设置。
  > 备注：下拉里的 4 个搜索引擎选项也补了 role/tabindex（否则仅选择器可聚焦仍无法换引擎）；Esc 处理器扩展为同时关闭搜索引擎下拉/右键菜单；选择器 title 走新增 i18n key `searchEngineSelectorTitle`（8 语言补齐）；设置模态框标题 h2 补 id=settingsModalTitle 供 aria-labelledby 引用。CSS 无需改动：下拉隐藏用 visibility:hidden（隐藏时选项天然不可聚焦），且项目未全局清除 outline（焦点框可见）。Playwright 键盘序列验证三条验收全通过。

- [x] **4.4 处置 theme-warm-preview.html**
  - 现状：根目录未跟踪的暖色主题预览实验文件。
  - 操作：**先询问用户**——A 实现为正式主题功能；B 移入 `docs/` 作为设计参考提交；C 删除。按用户答复执行，不要擅自删除。
  > 备注：已于 2026-07-10 询问用户，用户选择 C（删除），文件为未跟踪状态，直接删除完成。

---

## 批次 5：v2.2.1 稳定性修复

**状态：✅ 已完成（4/4）**

- [x] **5.1 保护编辑中的数据**。分别修改同一记录的不同字段时保留所有改动，修改同一字段时提供冲突提示和保留草稿的选择。编辑已有小组件时固定类型，新建时默认标题跟随类型。
- [x] **5.2 图片库容错和本地图标回收**。图片库不可用或延迟时首页仍能操作，恢复后可以重试。缺图时可明确确认后导出降级备份。成功写入后仅清理已失去引用的本地图标。
- [x] **5.3 跨日刷新与分类顺序**。跨月、恢复可见时校正时钟和日历，并检查天气时效。删除分类时按原有混合顺序迁移条目。
- [x] **5.4 首屏资源与输入体验**。默认首页不请求壁纸缩略图及远程搜索引擎图标。修复键盘焦点、输入法回车和浅色背景标签对比度，更新补丁版本并运行全部回归测试。

## 批次 6：v2.3.0 工程化

**状态：✅ 已完成（5/5）**

本批次保留原生扩展、直接加载和 file:// 预览。开发依赖扩展为 ESLint 及其官方规则、globals、Playwright Core、Prettier 和 fflate，均不随扩展发布。

- [x] **6.1 固定开发环境**。锁定开发工具与测试依赖，移除用户目录回退，提供本地 Chromium 安装命令。用项目内依赖通过基础检查。
- [x] **6.2 拆分应用模块**。按存储与备份、卡片与表单、拖拽、图标、天气及小组件拆分脚本。分离词典和样式，提取共享逻辑并补 JSDoc。保留原有交互及本地预览。
- [x] **6.3 统一检查与格式**。增加 EditorConfig、Prettier、换行约定和 ESLint 规则，覆盖脚本和测试。增加纯逻辑和多语言一致性测试，格式化与行为改动分开提交。
- [x] **6.4 打包与持续集成**。从扩展清单读取版本，按白名单打包，验证解压后的扩展。配置 GitHub Actions 自动检查、回归、打包并保留构件。
- [x] **6.5 发布前复核**。同步版本和开发指南，用干净目录执行 npm ci、全部检查、全部 Chromium 回归、打包及安装包验证。

## 批次 7：v2.4.0 用户体验

**状态：✅ 已完成（4/4）**

- [x] **7.1 全局搜索**。在原有搜索框切换本地模式，跨分类按名称、网址和分类查找快捷方式。验证键盘选择、回车、退出、输入法及查询不出网。
- [x] **7.2 删除撤销**。提供短时撤销，恢复快捷方式、上传图标、小组件和分类。验证只恢复被删内容、不覆盖其他标签页的后续修改。
- [x] **7.3 待办增强**。支持单项编辑和删除撤销、折叠已完成项、归档与恢复。验证跨页编辑和刷新持久化，保留今天与本周任务。
- [x] **7.4 外观与版本验收**。支持跟随系统、浅色、深色及壁纸适配，覆盖弹窗和窄屏。同步版本、说明及八种语言，运行检查和完整回归，验证独立 ZIP。

## 批次 8：v2.5.0 数据管理

**状态：✅ 已完成（3/3）**

- [x] **8.1 备份增强**。预览数量、备份当前数据、覆盖或合并去重导入、可选定期提醒。兼容 v1/v2 备份，验证取消、冲突、孤立图片与写入失败。
- [x] **8.2 书签导入**。支持 HTML 文件和按需授权的浏览器书签，预览文件夹和条目，过滤无效网址并去重。验证拒绝权限、重复导入和保留已有内容。
- [x] **8.3 可选同步与版本验收**。通过用户指定的 HTTPS WebDAV 文件手动同步，默认关闭，不在备份中保存凭据。验证预览、冲突、失败和离线保护。更新版本、文档和八种语言，重新执行完整检查及解压回归。

## 完成记录

| 批次 | 完成日期 | 备注 |
|------|---------|------|
| 0 | 2026-07-10 | perf 提交 `18d29bb`；docs 提交见本文件与 CLAUDE.md 的首次提交 |
| 1 | 2026-07-10 | 权限收窄 `67bbbe9`、emoji 清洗 `b9effae`、LICENSE `680fc04`、README 同步见本行提交；浏览器内验收项待用户确认 |
| 2 | 2026-07-10 | 转义 `fd0b555`（含 escapeHtml 引号升级）、死代码 `8e2ab1d`、popup order `fdc4518`、popup i18n `726fcda`、环境守卫见本行提交；popup 扩展内验收项待用户确认 |
| 3 | 2026-07-10 | 存储单读 `921c8af`、字体本地化 `8e8b97a`、待办内联输入 `ad254e9`、语言补齐+window 挂载修复 `bd73c1a`、备份导出导入见本行提交；断网字体与扩展环境验收项待用户确认 |
| 4 | 2026-07-10 | ESLint `a20ec6e`、渲染健壮性 `953f6b2`、无障碍 `30968da`、实验文件删除（用户选 C）见本行提交；扩展环境下图标并发提速与键盘操作手感待用户确认 |
| 5 | 2026-12-31 | v2.2.1。新增 14 项回归，25 项 Chromium 测试全部通过，ESLint、脚本语法与解压后的扩展启动检查通过。网络响应和输入法事件使用模拟，未验证真实 Edge 安装和系统输入法。 |
| 6 | 2026-12-31 | v2.3.0。干净目录通过 `npm ci`、格式和静态检查、10 项单元测试及 27 项 Chromium 回归。解压后的 ZIP 在 Chromium 和本机 Edge 临时配置中各通过 27 项回归，与工作区构建逐字节一致。对比 v2.2.1 的三种首页宽度和八种语言组件截图均一致。外部响应及输入法事件使用模拟，未触发远端 CI。 |
| 7 | 2026-12-31 | v2.4.0。10 项单元测试、31 项 Chromium 回归全部通过，独立 ZIP 解压后在 Chromium 和本机 Edge 各通过 31 项回归，按版本提交重建的 ZIP 逐字节一致。已检查深色模式、375 至 1440 像素宽度和八种语言词典。 |
| 8 | 2026-12-31 | v2.5.0。干净目录通过 npm ci、格式与静态检查、11 项单元测试及 39 项 Chromium 回归。解压包在 Chromium 和本机 Edge 各通过 39 项，干净构建逐字节一致。v2.3.0 → v2.4.0 → v2.5.0 备份恢复通过。WebDAV 响应、书签授权、外部资源和输入法事件采用模拟，未触发远端 CI。 |

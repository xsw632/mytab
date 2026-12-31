# MyTab — Claude 工作指南

MV3 浏览器新标签页扩展（Chrome/Edge），纯原生 JS，无框架、无构建步骤。用户使用中文，**始终用中文回复**。

## ⚠️ 当前阶段：按 PLAN.md 执行改进计划

本项目正在按 `PLAN.md` 分批次改进，每个 session 的工作流程：

1. **开工前先读根目录的 `PLAN.md`**。
2. 用户指定了批次就做该批次；没指定就做**第一个未完成的批次**，并在开始时告知用户本次做哪个批次。
3. **只做当前批次内的任务**，不跨批次、不顺手做计划外的重构。
4. 每完成一个任务：更新 PLAN.md 的复选框和状态栏，**单独提交一次 commit**（PLAN.md 的勾选变更随该 commit 一起提交）。
5. 每个任务必须通过 PLAN.md 里写的"验收标准"再勾选；无法验证的在 commit message 注明。
6. PLAN.md 里的行号可能已漂移，按函数名/符号定位；发现任务描述与代码不符，在任务下加 `> 备注：` 说明后按实际处理，不要静默跳过。
7. 整个批次完成后，在 PLAN.md 底部"完成记录"表填上日期，并向用户汇报。

## 验证方式

- 使用 Node.js 24，运行 `npm ci` 和 `npm run install:browser` 安装开发工具和 Chromium。
- `npm run check` 执行格式、静态检查、单元测试与浏览器回归。需要自动格式化时运行 `npm run format`。
- `npm run verify` 会额外生成 `dist/mytab-<版本>.zip`，核对解压内容并在临时 Chromium 中重新运行浏览器回归。发布前同步扩展清单、开发包及锁文件版本。
- 直接打开 `newtab.html` 可验证 localStorage 回退。在已安装 Edge 的机器上设置 `MYTAB_BROWSER=msedge` 可复用浏览器回归。系统输入法及第三方服务的在线可用性需单独验证。

## 代码约定

- `js/core/` 负责数据与备份，`js/services/` 负责图标与天气，`js/components/` 和 `js/widgets/` 负责交互与渲染。应用通过 `newtab.html` 和 `popup.html` 底部的普通 `<script>` 按依赖顺序加载，以兼容 `file://`。新增共享模块要同步更新页面引用与 `eslint.config.js`。
- 所有插入 `innerHTML` 的用户可控数据必须过 `Dom.escapeHtml`。
- 界面文案一律走 `I18N.t(key)` 并在 `js/i18n/` 的**全部语言词典**里补 key；`_locales/` 只放商店文案（扩展名称/描述），不放界面文案。
- 兼容非扩展环境：用 `chrome.*` API 前判断可用性（参考 `js/core/storage.js` 的 `hasChromeStorage`）。
- 注释和 UI 文案用中文；commit message 用 conventional commits 前缀（`fix:`/`feat:`/`perf:`/`docs:`/`chore:`），描述可用中文。

## 禁区

- 不要改动 `.claude/`、`.codex/` 目录。
- `theme-warm-preview.html` 是用户的实验文件，未经询问不要删除或修改（见 PLAN.md 任务 4.4）。
- 扩展保持原生、无需构建、无运行时依赖。开发和测试工具按 PLAN.md 批次 6 与 package-lock.json 安装。

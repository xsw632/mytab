# MyTab - Customizable New Tab Extension

MyTab 是一个功能丰富的 Chrome 浏览器扩展，它将您的默认新标签页替换为一个美观、可定制的主页，包含壁纸、分类快捷方式和时钟显示等功能。

## ✨ 功能特性

- 🎨 **自定义新标签页** - 替换浏览器默认的新标签页
- 🖼️ **壁纸支持** - 自定义背景图片
- 🔗 **分类快捷方式** - 将书签按类别组织管理
- 🕐 **时钟显示** - 支持12/24小时格式的时间显示
- 🔍 **搜索功能** - 集成搜索栏
- ⚙️ **设置管理** - 可自定义的个人偏好设置
- 📱 **侧边栏导航** - 可折叠的类别侧边栏
- 📐 **响应式设计** - 现代化的UI设计，使用Inter字体系列

## 🚀 安装方法

### 从Chrome网上应用店安装
（待发布）

### 开发者模式安装

1. 下载源码，或将发布包 `mytab-2.3.0.zip` 解压到固定目录。
2. 打开 Chrome 的 `chrome://extensions/` 或 Edge 的 `edge://extensions/`，启用开发者模式。
3. 点击“加载已解压的扩展程序”，选择包含 `manifest.json` 的目录。
4. 打开新标签页，确认显示 MyTab 首页。

## 📁 项目结构

```text
mytab/
├── manifest.json         # 扩展清单、版本、入口与权限
├── newtab.html           # 新标签页
├── popup.html            # 工具栏弹窗
├── js/
│   ├── app.js            # 页面初始化、跨页同步与刷新
│   ├── popup.js          # 将当前网站添加到所选分类
│   ├── core/             # 数据规则、存储、图片库与备份
│   ├── components/       # 分类、网格、拖放、表单、对话框与设置
│   ├── services/         # 站点图标和天气请求
│   ├── widgets/          # 便签、待办、日历和天气卡片
│   └── i18n/             # 运行时翻译工具及各语言词典
├── css/                  # 基础样式、卡片、对话框、选择器、响应式布局与弹窗
├── images/               # 扩展图标和内置网站图标
├── fonts/                # 本地 Inter 字体
├── _locales/             # 浏览器扩展名称、描述和工具栏标题
├── scripts/package.mjs   # 发布包生成与校验
├── tests/                # 单元测试与 Chromium 回归
└── .github/workflows/    # 持续集成
```

### 多语言说明

界面和扩展元数据均支持简体中文、英文、法文、西班牙文、日文、德文、意大利文和韩文。

- 在 `js/i18n/<语言>.js` 中维护界面文案。新增文案时给所有词典补上相同的键和占位符。
- 在 `_locales/<语言>/messages.json` 中维护浏览器读取的扩展名称、描述和工具栏标题。
- 添加语言时，同步更新两个页面加载的词典、新标签页语言选项和 `js/i18n/index.js`。单元测试会检查这些来源是否一致。

## 🛠️ 技术栈

- **Chrome Extension Manifest V3** - 最新的Chrome扩展标准
- **原生JavaScript** - 无需额外框架，轻量高效
- **Chrome Storage API** - 数据持久化存储
- **Inter字体** - 现代化的字体设计
- **CSS3** - 现代化的样式设计

## 🔧 开发指南

### 本地开发

扩展使用原生 HTML、CSS 和 JavaScript，加载源码无需安装 Node.js。修改代码后，在浏览器扩展管理页重新加载扩展，再打开一个新标签页。也可以直接打开 `newtab.html` 预览，此时数据保存在本地预览环境的 localStorage 中。工具栏弹窗读取当前标签页等操作需要扩展环境。

页面末尾的普通脚本按依赖顺序加载。增加模块时，更新相应页面的 `<script>`、`eslint.config.js` 中的共享对象和相关测试。需要查看缓存与设置日志时，在页面控制台执行 `globalThis.MYTAB_DEBUG = true`，仅对当前页面生效。

### 验证与打包

开发工具使用 Node.js 24 和 npm。首次运行或更新锁文件后，在仓库根目录执行以下命令。

```sh
npm ci
npm run install:browser
npm run verify
```

Linux 环境如果缺少 Chromium 系统库，可用 `npm run install:browser -- --with-deps` 一并安装。

| 命令 | 用途 |
| --- | --- |
| `npm run format` | 用 Prettier 统一代码格式。JS 系列文件缩进 4 空格，HTML、CSS、JSON 和 YAML 缩进 2 空格 |
| `npm run format:check` | 只检查格式 |
| `npm run lint` | 检查扩展、测试和打包脚本 |
| `npm run test:unit` | 检查排序、编辑冲突、图标、备份、组件渲染和翻译，无需浏览器 |
| `npm run test:regression` | 用临时 Chromium 配置加载扩展，运行浏览器回归 |
| `npm test` | 运行全部单元测试和浏览器回归 |
| `npm run check` | 检查格式、静态规则，再执行 `npm test` |
| `npm run package` | 根据扩展清单生成 `dist/mytab-<版本>.zip` |
| `npm run test:package` | 对比 ZIP 文件名单与源码内容，解压到临时目录，重新运行整套浏览器回归 |
| `npm run verify` | 依次执行 `check`、`package` 和 `test:package` |

测试通过项目内锁定的 Playwright Core 启动独立的 Chromium，不读取日常浏览器配置。测试覆盖多标签页并发编辑、弹窗、备份、拖放、离线图标、壁纸、各类小组件、键盘操作和本地预览。外部网页、图片与天气使用可控响应，输入法选词使用模拟事件。

已安装 Microsoft Edge 时，可设置环境变量 `MYTAB_BROWSER=msedge` 运行同一套浏览器回归。以下 PowerShell 示例会先打包，再在 Edge 的临时配置中测试解压后的扩展，结束时恢复原来的环境变量。

```powershell
npm run package
$previousBrowser = $env:MYTAB_BROWSER
try {
    $env:MYTAB_BROWSER = 'msedge'
    npm run test:package
} finally {
    $env:MYTAB_BROWSER = $previousBrowser
}
```

### 发布流程

以 `manifest.json` 的版本为准，弹窗通过浏览器运行时读取版本。更新版本时同步 `package.json` 与 `package-lock.json`，版本不一致时打包会失败。压缩包只包含扩展入口、页面引用的脚本和样式、内置资源、语言文件及许可证。

GitHub Actions 在推送、拉取请求或手动触发时执行安装、检查、回归和打包。解压后的扩展通过回归后，工作流将 ZIP 上传为 `mytab-extension` 构件，保留 14 天。工作流不会自动发布到扩展商店。

### 备份与恢复

在设置中导出的第 2 版 JSON 备份包含本地上传的快捷方式图标。在线图标和壁纸会按需重新下载。导入仍兼容第 1 版备份。旧版文件只记录了本地图标的标识，若当前浏览器找不到原图，导入确认框会提醒你改用自动获取。

如果导出时有本地图标无法读取，MyTab 会列出受影响的快捷方式。可以取消并稍后重试，也可以继续导出。继续导出会在备份中将缺失图标改为自动获取，保留可读取的图标，当前浏览器中的数据不变。

## 📋 权限说明

本扩展程序需要以下权限：
- **storage** - 用于保存用户设置、快捷方式和小组件数据
- **activeTab** - 点击扩展图标打开弹出窗口时，读取当前标签页的标题和网址以便快捷添加
- **host_permissions** - 清单申请 `https://*/*`，用于从目标站点查找和缓存图标、加载自定义图片、获取 Unsplash 壁纸和 Open-Meteo 天气。自动取图和图标候选可能把网站域名发送给 Google 或 DuckDuckGo 的图标服务。默认配置使用内置图标，打开设置后才请求壁纸缩略图。

## 🤝 贡献指南

欢迎提交Issue和Pull Request来改进这个项目！

### 提交Issue
- 描述清楚遇到的问题或功能建议
- 提供复现步骤（如果是bug）
- 注明浏览器版本和操作系统

### 提交Pull Request
1. Fork本项目
2. 创建您的功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交您的更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开一个Pull Request

## 📝 更新日志

### v2.3.0

- 拆分网格、表单、拖拽、图标、天气和小组件，保留现有存储格式及两版备份兼容性。
- 提取共用的数据规则、样式和八种语言词典，支持直接加载扩展和预览 `newtab.html`。
- 锁定开发依赖，统一格式和静态检查，新增单元测试与浏览器回归。
- 自动打包并针对解压后的扩展运行完整浏览器回归。

### v2.2.1
- 多个标签页分别修改同一条记录的不同字段时自动合并。同一字段发生冲突时，可以确认覆盖或取消并保留草稿。
- 已有小组件的类型固定。新建小组件的默认标题跟随类型和界面语言，手动输入的标题保持不变。
- 图片库不可用时仍可操作首页和恢复数据。删除、替换或导入成功后，回收失去最后一个引用的本地图标。
- 跨日及返回页面时更新日历和天气。删除分类时保留快捷方式和小组件的混合顺序。
- 搜索引擎图标改用本地资源。改进浅色背景文字、弹窗键盘操作和输入法选词，避免为本地文件请求站点图标。

### v2.0.0
- 🧩 **小组件** - 新增待办事项、天气等小组件，与快捷方式混排
- 🖱️ **拖拽排序** - 快捷方式与小组件支持拖拽调整顺序
- 📴 **离线缓存** - 图标与壁纸经 IndexedDB 缓存，断网也能正常显示
- 🌍 **多语言** - 界面支持中/英/法/西/日 5 种语言，商店文案支持 8 种语言
- 😀 **Emoji 图标** - 快捷方式与分类支持使用 emoji 作为图标
- ➕ **快捷添加** - 扩展弹出窗口一键把当前网站加入指定分类
- ⚡ **性能优化** - 壁纸提前并行加载，图标加载失败自动走降级链并缓存

### v1.0.0
- ✨ 初始版本发布
- 🎨 自定义新标签页界面
- 🔗 快捷方式管理功能
- 🖼️ 壁纸设置功能
- ⚙️ 基础设置选项

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🙏 致谢

- 感谢 [Inter字体](https://rsms.me/inter/) 提供优美的字体
- 感谢所有贡献者和支持者

## 📞 联系方式

如有问题或建议，请通过以下方式联系：
- 提交 [GitHub Issue](https://github.com/xsw632/mytab/issues)
- 发送邮件至：cxyl_c8y8@163.com

---

**⭐ 如果这个项目对您有帮助，请给它一个星标！**

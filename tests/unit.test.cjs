const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

// 按页面的真实顺序执行经典脚本，不触发 DOMContentLoaded，也不启动浏览器。
function loadPage(filename) {
    const context = vm.createContext({
        URL,
        structuredClone,
        document: { addEventListener() {} },
        addEventListener() {},
    });
    context.window = context;
    const html = read(filename);
    const scripts = new Map();
    for (const [, file] of html.matchAll(/<script\s+src="([^"]+)"/g)) {
        assert.ok(!scripts.has(file), filename + ' 重复加载 ' + file);
        const source = read(file);
        scripts.set(file, source);
        vm.runInContext(source, context, { filename: file });
    }
    return { html, scripts, context };
}

const tab = loadPage('newtab.html');
const popup = loadPage('popup.html');
const { Items, Storage, Backup, IconService, Settings, I18N, NoteWidget, CalendarWidget } = vm.runInContext(
    '({ Items, Storage, Backup, IconService, Settings, I18N, NoteWidget, CalendarWidget })',
    tab.context
);

test('分类计数包含小组件，混排时置顶便签优先，同序保持稳定，原始数据不重排', () => {
    const data = {
        shortcuts: [
            { id: 's', categoryId: 'home', order: 2 },
            { id: 'other', categoryId: 'work', order: 0 },
        ],
        widgets: [
            { id: 'calendar', categoryId: 'home', type: 'calendar', order: 2 },
            { id: 'p', categoryId: 'home', type: 'note', data: { pinned: true }, order: 9 },
            { id: 't', categoryId: 'home', type: 'todo', order: 1 },
        ],
    };
    const before = structuredClone(data);
    assert.deepEqual(Object.fromEntries(Items.counts(data)), { home: 4, work: 1 });
    assert.deepEqual(
        Array.from(Items.inCategory(data, 'home'), entry => entry.item.id),
        ['p', 't', 's', 'calendar']
    );
    assert.deepEqual(data, before);
    assert.equal(Storage.nextOrder(data, 'home'), 10);
    assert.equal(Storage.nextOrder(data, 'empty'), 0);
});

test('编辑仅提交修改过的字段，另一页改不同字段或改为相同值时不会冲突', () => {
    const initial = { title: '原名', content: '草稿', pinned: false };
    const changes = Items.changes(initial, { ...initial, title: '新名', pinned: true });
    assert.deepEqual(structuredClone(changes), { title: '新名', pinned: true });
    const current = { title: '新名', content: '另一页的正文', pinned: false };
    assert.deepEqual(Array.from(Items.conflicts(initial, current, changes)), []);
    current.title = '第三个名字';
    assert.deepEqual(Array.from(Items.conflicts(initial, current, changes)), ['title']);
    assert.deepEqual(Array.from(Items.conflicts({ ...current }, current, changes)), []);
});

test('编辑小组件保留最新待办和天气缓存，只在城市改变时清空天气', () => {
    const todo = { type: 'todo', title: '待办', size: 4, data: { items: [{ done: true }] } };
    assert.deepEqual(structuredClone(Items.widgetFields(todo)), { title: '待办', size: '4' });
    Items.applyWidgetChanges(todo, { title: '清单' });
    assert.equal(todo.data.items[0].done, true);
    const weather = { type: 'weather', data: { city: '上海', last: { temp: 20 }, lastFetched: 10 } };
    Items.applyWidgetChanges(weather, { city: '上海', size: '8' });
    assert.equal(weather.data.lastFetched, 10);
    Items.applyWidgetChanges(weather, { city: '北京' });
    assert.deepEqual(structuredClone(weather.data), { city: '北京', last: null, lastFetched: null });
});

test('历史图标字符串对应五种来源，文件路径不会自动请求站点图标', () => {
    for (const [icon, type] of [
        [undefined, 'auto'],
        ['auto', 'auto'],
        ['builtin:x', 'builtin'],
        ['local-1', 'upload'],
        ['https://example.test/icon.png', 'custom'],
        ['🧭', 'emoji'],
    ]) {
        assert.equal(Items.iconType(icon), type);
        if (type !== 'auto') assert.equal(IconService.getIconCacheKey({ icon }), icon);
    }
    assert.equal(IconService.getIconCacheKey({ url: 'file:///D:/example.txt' }), null);
    const key = IconService.getIconCacheKey({ url: 'www.example.co.uk' });
    assert.equal(IconService.getIconFallbackUrls(key)[0], 'https://www.example.co.uk/favicon.ico');
});

test('备份 v1 可缺少图片，v2 对共享的本地图标只接受一份对应的图片数据', () => {
    const data = structuredClone(Storage.defaults);
    data.shortcuts[0].icon = data.shortcuts[1].icon = 'local-shared';
    assert.ok(Backup.isValidBackup({ version: 1, data }));
    const image =
        'data:image/png;base64,' + fs.readFileSync(path.join(root, 'images/icon16.png')).toString('base64');
    const valid = { version: 2, data, localIcons: { 'local-shared': image } };
    assert.ok(Backup.isValidBackup(valid));
    for (const localIcons of [
        undefined,
        {},
        { 'local-shared': 'data:text/plain;base64,YQ==' },
        { ...valid.localIcons, 'local-orphan': image },
    ]) {
        assert.equal(Backup.isValidBackup({ ...valid, localIcons }), false);
    }
});

test('备份校验拒绝未知版本、重复 ID、无效链接、孤立分类及非法组件结构', () => {
    assert.equal(Backup.isValidBackup({ version: 3, data: Storage.defaults }), false);
    for (const change of [
        data => data.shortcuts.push(data.shortcuts[0]),
        data => {
            data.shortcuts[0].url = 'about:blank';
        },
        data => {
            data.shortcuts[0].categoryId = 'missing';
        },
        data => data.widgets.push({ id: 'w', categoryId: 'home', type: 'todo', data: { items: [{}] } }),
    ]) {
        const data = structuredClone(Storage.defaults);
        change(data);
        assert.equal(Backup.isValidBackup({ version: 1, data }), false);
    }
});

test('便签转义 HTML 和引号，同时保留支持的 Markdown 格式', () => {
    assert.equal(
        NoteWidget.renderSimpleMarkdown('**重要**\n<img alt="x" title=\'y\'>&'),
        '<strong>重要</strong><br>&lt;img alt=&quot;x&quot; title=&#39;y&#39;&gt;&amp;'
    );
});

test('日历按闰年和月初星期排列，跨月后不保留之前的日期', () => {
    const render = (year, month, day) => CalendarWidget.render({}, '', new Date(year, month, day)).bodyHtml;
    assert.match(render(2024, 1, 29), /class="cal-cell today">29</);
    assert.doesNotMatch(render(2025, 1, 28), />29</);
    assert.match(render(2025, 2, 1), /--weeks:6/);
    assert.match(render(2025, 2, 1), /class="cal-cell today">1</);
});

test('设置选项、新标签页、弹窗和商店语言一一对应，各词典键和占位符一致', () => {
    const options = tab.html.match(/<select\s+id="languageSelect"[^>]*>([\s\S]*?)<\/select>/)[1];
    const languages = Array.from(options.matchAll(/<option\s+value="([^"]+)"/g), match => match[1]).sort();
    assert.deepEqual(languages, Object.keys(I18N.dict).sort());
    assert.deepEqual(languages, Object.keys(popup.context.I18N.dict).sort());
    assert.deepEqual(
        languages,
        fs
            .readdirSync(path.join(root, '_locales'), { withFileTypes: true })
            .filter(entry => entry.isDirectory())
            .map(entry => entry.name)
            .sort()
    );
    const keys = Object.keys(I18N.dict.zh_CN).sort();
    const placeholders = text => (text.match(/\{\w+\}/g) || []).sort();
    for (const language of languages) {
        assert.equal(I18N.normalize(language), language);
        const dict = I18N.dict[language];
        assert.deepEqual(Object.keys(dict).sort(), keys, language);
        assert.deepEqual(structuredClone(dict), structuredClone(popup.context.I18N.dict[language]));
        for (const key of keys) {
            assert.ok(dict[key].trim(), language + '.' + key);
            assert.deepEqual(
                placeholders(dict[key]),
                placeholders(I18N.dict.zh_CN[key]),
                language + '.' + key
            );
        }
        const messages = JSON.parse(read('_locales/' + language + '/messages.json'));
        for (const [, key] of read('manifest.json').matchAll(/__MSG_(\w+)__/g)) {
            assert.ok(messages[key]?.message?.trim(), language + '.' + key);
        }
    }
});

test('HTML、脚本中引用的界面文案和动态壁纸名称都有翻译', () => {
    const requireKey = key => assert.ok(Object.hasOwn(I18N.dict.zh_CN, key), '缺少翻译 ' + key);
    for (const { html, scripts } of [tab, popup]) {
        for (const [, key] of html.matchAll(/\bdata-i18n(?:-placeholder|-title)?="([^"]+)"/g))
            requireKey(key);
        for (const script of scripts.values()) {
            // 静态调用、弹窗辅助函数和条件表达式的两个分支。
            const calls =
                /\b(?:t|popupT|I18N\.format)\(\s*(?:\w+\s*\?\s*)?['"](\w+)['"](?:\s*:\s*['"](\w+)['"])?/g;
            for (const [, key, alternative] of script.matchAll(calls)) {
                requireKey(key);
                if (alternative) requireKey(alternative);
            }
        }
    }
    for (const { id } of Settings.wallpapers) if (id.startsWith('landscape')) requireKey(id);
});

test('合并按网址、分类名和组件内容去重，重映射冲突 ID，保留已有顺序和设置', () => {
    const merge = vm.runInContext('DataMerge', tab.context);
    const current = structuredClone(Storage.defaults);
    current.categories.push({ id: 'old', name: 'Work', icon: 'W' });
    current.widgets.push({ id: 'n', type: 'note', data: { content: 'A' }, categoryId: 'old', order: 4 });
    const incoming = structuredClone(current);
    incoming.settings.language = 'en';
    incoming.categories[1].id = 'different';
    incoming.widgets[0].categoryId = 'different';
    incoming.widgets[0].data.content = 'B';
    incoming.shortcuts = [
        { ...incoming.shortcuts[0], url: 'https://www.google.com/' },
        { ...incoming.shortcuts[1], url: 'https://other.test', order: 3, categoryId: 'different' },
    ];
    const before = structuredClone(current);
    const result = merge.combine(current, incoming);
    assert.deepEqual(current, before);
    assert.deepEqual(structuredClone(result.added), { categories: 0, shortcuts: 1, widgets: 1 });
    assert.equal(result.data.settings.language, current.settings.language);
    assert.equal(result.data.shortcuts.at(-1).categoryId, 'old');
    assert.equal(result.data.shortcuts.at(-1).order, 5);
    assert.equal(result.data.widgets.at(-1).order, 6);
    assert.ok(Storage.isValidData(result.data));
    assert.deepEqual(
        structuredClone(merge.combine(result.data, incoming).data),
        structuredClone(result.data)
    );
});

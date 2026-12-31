// 使用临时浏览器配置，不访问日常浏览器数据。外部图片与天气使用可控响应。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = process.env.MYTAB_EXTENSION_ROOT || path.resolve(__dirname, '..');
const channel = process.env.MYTAB_BROWSER || 'chromium';
assert.ok(['chromium', 'msedge'].includes(channel), 'MYTAB_BROWSER 仅支持 chromium 或 msedge');
const newTabUrl = channel === 'msedge' ? 'edge://newtab/' : 'chrome://newtab/';
const png = fs.readFileSync(path.join(root, 'images/icon48.png'));
const ready = page => page.waitForSelector('body:not(.preload) #addShortcutBtn');
const read = page => page.evaluate(() => Storage.getAll());
const openTab = async (ctx, url) => {
    const page = await ctx.newPage();
    await page.goto(url);
    await ready(page);
    return page;
};

async function profile(t) {
    const ctx = await chromium.launchPersistentContext('', {
        headless: true,
        channel,
        viewport: { width: 1280, height: 800 },
        args: [
            '--disable-extensions-except=' + root,
            '--load-extension=' + root,
            '--disable-background-networking',
        ],
    });
    const errors = [];
    ctx.on('page', p => p.on('pageerror', error => errors.push(error.message)));
    t.after(async () => {
        await ctx.close();
        assert.deepEqual(errors, []);
    });
    ctx.setDefaultTimeout(7000);
    await ctx.route(/^https?:\/\//, route => route.fulfill({ contentType: 'image/png', body: png }));
    const page = await openTab(ctx, newTabUrl);
    assert.match(page.url(), /^chrome-extension:/);
    return { ctx, page };
}

async function addShortcut(page, name, emoji = false) {
    await page.click('#addShortcutBtn');
    await page.fill('#shortcutName', name);
    if (emoji) {
        await page.click('.icon-option[data-type=emoji]');
        await page.fill('#shortcutIcon', '🌱');
    }
    await page.fill('#shortcutUrl', 'https://' + name + '.test');
    // 从网址输入框直接单击保存，失焦不应把按钮移走。
    await page.click('#saveShortcut');
    await page.waitForSelector('a.shortcut-card[title="' + name + '"]');
}

async function importAndReload(page, buffer) {
    await page.setInputFiles('#importFileInput', {
        name: 'backup.json',
        mimeType: 'application/json',
        buffer,
    });
    await page.waitForSelector('#dataPreview[open]');
    const loaded = page.waitForEvent('domcontentloaded');
    await page.click('#previewActions [data-action=replace]');
    await loaded;
    await ready(page);
}

test('首次打开弹窗有首页，通过弹窗添加、选中分类、编辑和删除操作指向正确目标', async t => {
    const { ctx, page } = await profile(t);
    const popup = await ctx.newPage();
    await popup.goto(new URL('popup.html', page.url()).href);
    await popup.waitForFunction(() => document.querySelector('#categorySelector').value === 'home');
    assert.equal(await popup.textContent('#categoryCount'), '1');
    assert.ok(await popup.isVisible('#extensionVersion'));
    assert.equal(await popup.textContent('#extensionVersion'), require('../manifest.json').version);
    await popup.close();

    await page.click('#addCategoryBtn');
    await page.fill('#categoryName', 'Work');
    await page.click('#saveCategory');
    await page.click('.category-item[title=Work]');
    await page.waitForSelector('.category-item.active[title=Work]');
    const category = (await read(page)).currentCategory;
    const pop = await ctx.newPage();
    await pop.goto(new URL('popup.html', page.url()).href);
    await pop.waitForFunction(id => document.querySelector('#categorySelector').value === id, category);
    // 让扩展在后台使用真实的 chrome.tabs.query 读取当前网页。
    await ctx.route('https://sample.test/', route =>
        route.fulfill({
            contentType: 'text/html',
            body: '<title>Sample</title>',
        })
    );
    const web = await ctx.newPage();
    await web.goto('https://sample.test/');
    await web.bringToFront();
    await pop.evaluate(() => document.querySelector('#addWebsiteBtn').click());
    await page.waitForSelector('a[title=Sample]');
    const added = (await read(page)).shortcuts.at(-1);
    assert.equal(added.categoryId, category);
    assert.equal(added.url, web.url());
    assert.equal(added.name, 'Sample');
    await page.bringToFront();

    await page.click('.category-item[data-id=home]');
    await page.click('.category-item[title=Work]', { button: 'right' });
    await page.keyboard.press('Escape');
    await page.click('a[title=GitHub]', { button: 'right' });
    await page.click('#editItem');
    assert.equal(await page.inputValue('#shortcutName'), 'GitHub');
    await page.keyboard.press('Escape');
    await page.click('a[title=GitHub]', { button: 'right' });
    const prompts = [];
    page.on('dialog', async d => {
        prompts.push(d.message());
        if (prompts.length === 1) await d.dismiss();
        else await d.accept();
    });
    await page.click('#deleteItem');
    assert.match(prompts[0], /GitHub/);
    await page.click('.category-item[title=Work]', { button: 'right' });
    await page.click('#deleteItem');
    await page.waitForSelector('a[title=Sample]');
    const saved = await read(page);
    assert.equal(saved.categories.length, 1);
    assert.equal(saved.shortcuts.at(-1).categoryId, 'home');
});

test('默认快捷方式和搜索图标可解码，页面从扩展加载本地字体', async t => {
    const { page } = await profile(t);
    const result = await page.evaluate(async () => {
        const shortcuts = [...document.querySelectorAll('a.shortcut-card .shortcut-icon img')];
        const urls = new Set([
            ...shortcuts.map(img => img.src),
            ...Object.values(Settings.searchEngines).map(
                engine => new URL(engine.icon, document.baseURI).href
            ),
        ]);
        for (const url of urls) {
            const image = new Image();
            image.src = url;
            await image.decode();
        }
        const fonts = await document.fonts.load('400 16px Inter', 'MyTab');
        return { shortcuts: shortcuts.length, urls: [...urls], fonts: fonts.length };
    });
    assert.equal(result.shortcuts, 6);
    assert.ok(result.fonts > 0);
    for (const url of result.urls) assert.ok(url.startsWith(new URL('images/builtin/', page.url()).href));
});

test('分类和快捷方式的表情选择互不干扰，跨分类拖动后计数和图标持久化', async t => {
    const { page } = await profile(t);
    await page.click('#addCategoryBtn');
    await page.fill('#categoryName', 'Pets');
    await page.click('#categoryEmojiPicker [data-cat=nature]');
    await page.click('#categoryEmojiGrid .emoji-item:first-child');
    assert.equal(await page.inputValue('#categoryIcon'), '🐶');
    await page.click('#saveCategory');
    const category = page.locator('.category-item[title=Pets]');
    await category.waitFor();
    await page.click('#addShortcutBtn');
    await page.fill('#shortcutName', 'Watch');
    await page.click('.icon-option[data-type=emoji]');
    assert.equal(await page.getAttribute('#emojiPicker .emoji-cat-btn.active', 'data-cat'), 'common');
    await page.click('#emojiPicker [data-cat=objects]');
    await page.click('#emojiGrid .emoji-item:first-child');
    assert.equal(await page.inputValue('#shortcutIcon'), '⌚');
    await page.fill('#shortcutUrl', 'https://watch.test');
    await page.click('#saveShortcut');
    const card = page.locator('a.shortcut-card[title=Watch]');
    await card.dragTo(category);
    await card.waitFor({ state: 'detached' });
    assert.equal(await category.locator('.count').innerText(), '1');
    assert.equal(await page.innerText('.category-item[data-id=home] .count'), '6');
    await page.reload();
    await ready(page);
    assert.equal(await category.locator('.icon').innerText(), '🐶');
    await category.click();
    assert.equal(await card.locator('.emoji').innerText(), '⌚');
});

test('延迟图标不会覆盖另一页的快捷方式，同时新增和修改设置也能合并', async t => {
    const { ctx, page } = await profile(t);
    await page.evaluate(() => {
        const fetchImage = window.fetch;
        const wait = new Promise(resolve => {
            window.resumeIcon = resolve;
        });
        window.requests = 0;
        window.fetch = async (url, options) => {
            if (url === 'https://slow.test/favicon.ico') {
                window.requests++;
                await wait;
                return fetchImage(chrome.runtime.getURL('images/icon48.png'));
            }
            return fetchImage(url, options);
        };
        const original = Shortcuts.fetchAndApplyIcon.bind(Shortcuts);
        Shortcuts.fetchAndApplyIcon = (...args) => (window.iconResult = original(...args));
    });
    await addShortcut(page, 'slow');
    await page.waitForFunction(() => window.requests > 0);
    const other = await openTab(ctx, page.url());
    await other.waitForSelector('a[title=slow] img[data-cached=true]');
    assert.equal(await page.evaluate(() => window.requests), 1);
    await addShortcut(other, 'added', true);
    await page.evaluate(() => {
        window.resumeIcon();
        return window.iconResult;
    });
    await other.reload();
    await ready(other);
    assert.equal((await read(other)).shortcuts.length, 8);
    await Promise.all([addShortcut(other, 'second', true), addShortcut(page, 'first', true)]);
    await Promise.all([
        page.evaluate(() => Settings.change({ showSeconds: true })),
        other.evaluate(() => Settings.change({ searchEngine: 'bing' })),
    ]);
    const data = await read(page);
    assert.deepEqual(
        data.shortcuts
            .slice(6)
            .map(s => s.name)
            .sort(),
        ['added', 'first', 'second', 'slow']
    );
    assert.equal(data.settings.showSeconds, true);
    assert.equal(data.settings.searchEngine, 'bing');
    await other.waitForSelector('a[title=first]');
});

test('损坏备份和超额写入均保留原数据，损坏的现有配置可以从旧版备份恢复', async t => {
    const { page } = await profile(t);
    const dialogs = [];
    page.on('dialog', async d => {
        dialogs.push(d.type());
        await d.accept();
    });
    const saved = await page.evaluate(async () => {
        const note = { type: 'note', id: 'before', data: { content: 'original' }, categoryId: 'home' };
        await App.commit(['widgets'], data => data.widgets.push(note));
        return App.commit(['widgets'], data => {
            data.widgets[0].data.content = 'x'.repeat(chrome.storage.local.QUOTA_BYTES);
        });
    });
    assert.equal(saved, false);
    const data = await read(page);
    assert.equal(data.widgets[0].data.content, 'original');
    assert.deepEqual(
        await page.evaluate(async () => {
            const data = await Storage.getAll();
            return [
                { version: 9, data },
                ...[
                    { categories: [null] },
                    { categories: [] },
                    { currentCategory: 'unknown' },
                    { widgets: [{ ...data.widgets[0], type: 'todo', data: { items: [null] } }] },
                    { shortcuts: [data.shortcuts[0], data.shortcuts[0]] },
                    { shortcuts: [{ ...data.shortcuts[0], categoryId: 'missing' }] },
                    { settings: { language: 123 } },
                ].map(patch => ({ version: 1, data: { ...data, ...patch } })),
            ].filter(backup => Settings.isValidBackup(backup));
        }),
        []
    );
    await page.evaluate(async () => {
        const data = await Storage.getAll();
        const restore = backup => Settings.importData(new File([JSON.stringify(backup)], 'backup.json'));
        await restore({ version: 1, data: { ...data, categories: [null] } });
        data.shortcuts.length = 1;
        data.settings.language = 'en';
        data.widgets[0].data.content = 'x'.repeat(chrome.storage.local.QUOTA_BYTES);
        await restore({ version: 1, data });
    });
    assert.deepEqual(dialogs, ['alert', 'alert', 'confirm', 'alert']);
    assert.deepEqual(await read(page), data);
    await page.evaluate(() => chrome.storage.local.set({ categories: [null] }));
    await page.reload();
    await ready(page);
    await page.click('#settingsBtn');
    await page.waitForSelector('#settingsModal.show');
    assert.deepEqual(
        await page.evaluate(async () => (await chrome.storage.local.get('categories')).categories),
        [null]
    );
    await importAndReload(page, Buffer.from(JSON.stringify({ version: 1, data })));
    assert.deepEqual(await read(page), data);
    data.shortcuts[0].icon = 'local-not-on-this-device';
    await importAndReload(page, Buffer.from(JSON.stringify({ version: 1, data })));
    assert.equal((await read(page)).shortcuts[0].icon, 'auto');
});

test('本地上传图标可跨浏览器配置迁移，超额导入不会残留暂存图标', async t => {
    const { page } = await profile(t);
    await page.click('#addShortcutBtn');
    await page.fill('#shortcutName', 'Local');
    const picker = page.waitForEvent('filechooser');
    await page.click('.icon-option[data-type=upload]');
    await (await picker).setFiles({ name: 'icon.png', mimeType: 'image/png', buffer: png });
    await page.fill('#shortcutUrl', 'https://local.test');
    await page.click('#saveShortcut');
    await page.waitForSelector('a[title=Local] img[data-cached=true]');
    const download = page.waitForEvent('download');
    await page.click('#settingsBtn');
    await page.click('#exportDataBtn');
    const buffer = fs.readFileSync(await (await download).path());
    const backup = JSON.parse(buffer);
    assert.equal(backup.version, 2);
    assert.equal(Object.keys(backup.localIcons).length, 1);
    const { page: fresh } = await profile(t);
    const dialogs = [];
    fresh.on('dialog', async d => {
        dialogs.push(d.type());
        await d.accept();
    });
    await importAndReload(fresh, buffer);
    await fresh.waitForSelector('a[title=Local] img[data-cached=true]');
    const restored = await fresh.evaluate(async () => {
        const icon = await ImageDB.getImage(Shortcuts.shortcuts.at(-1).icon);
        return [...new Uint8Array(await icon.arrayBuffer())];
    });
    assert.deepEqual(Buffer.from(restored), png);
    const before = await read(fresh);
    const keys = () =>
        fresh.evaluate(
            () =>
                new Promise(resolve => {
                    const query = ImageDB.db.transaction('images').objectStore('images').getAllKeys();
                    query.onsuccess = () => resolve(query.result);
                })
        );
    const originalKeys = await keys();
    await fresh.evaluate(async backup => {
        backup.data.widgets.push({
            type: 'note',
            id: 'large',
            categoryId: 'home',
            data: { content: 'x'.repeat(chrome.storage.local.QUOTA_BYTES) },
        });
        await Settings.importData(new File([JSON.stringify(backup)], 'too-large.json'));
    }, backup);
    assert.deepEqual(dialogs, ['confirm', 'confirm', 'alert']);
    assert.deepEqual(await keys(), originalKeys);
    assert.deepEqual(await read(fresh), before);
});

test('壁纸从无背景直接应用，搜索设置与八种语言的壁纸文案同步', async t => {
    const { page } = await profile(t);
    await page.click('#settingsBtn');
    await page.fill('#customWallpaperUrl', 'https://wallpaper.test/image.png');
    await page.click('#applyCustomWallpaper');
    await page.waitForFunction(() =>
        document.querySelector('#wallpaper').style.backgroundImage.startsWith('url(')
    );
    await page.reload();
    await ready(page);
    await page.waitForFunction(() =>
        document.querySelector('#wallpaper').style.backgroundImage.startsWith('url(')
    );
    await page.click('#searchEngineSelector');
    await page.click('.search-engine-option[data-engine=bing]');
    await page.click('#settingsBtn');
    assert.equal(await page.inputValue('#defaultSearchEngine'), 'bing');
    for (const lang of ['en', 'fr', 'ja', 'de', 'es', 'ko', 'it', 'zh_CN']) {
        await page.selectOption('#languageSelect', lang);
        await page.waitForFunction(lang => I18N.current === lang, lang);
        const labels = await page.evaluate(() => {
            const option = id => document.querySelector('.wallpaper-option[data-id="' + id + '"]');
            return [option('none').textContent.trim(), option('gradient2').title, option('landscape1').title];
        });
        assert.equal(
            labels.some(text => !text || /landscape|gradientName|popupWallpaper/.test(text)),
            false
        );
        if (lang === 'en') assert.deepEqual(labels, ['None', 'Gradient 2', 'Mountains']);
        if (lang === 'zh_CN') assert.deepEqual(labels, ['无背景', '渐变2', '山脉']);
    }
    await page.click('.wallpaper-option[data-id=none]');
    await page.waitForFunction(() => !document.querySelector('#wallpaper').style.backgroundImage);
});

test('切换图标模式清除旧值，首次加载图标按卡片顺序并保留置顶便签', async t => {
    const { page } = await profile(t);
    await page.click('a[title=GitHub]', { button: 'right' });
    await page.click('#editItem');
    assert.equal(await page.getAttribute('.icon-option.active', 'data-type'), 'builtin');
    await page.click('.icon-option[data-type=auto]');
    await page.click('#saveShortcut');
    await page.waitForSelector('#shortcutModal.show', { state: 'hidden' });
    assert.equal((await read(page)).shortcuts[1].icon, 'auto');
    await page.waitForSelector('a[title=GitHub] img[data-cached=true]');
    const result = await page.evaluate(async () => {
        const pending = [];
        const original = window.fetch;
        window.fetch = url => {
            pending.push(new URL(url).hostname);
            return new Promise(() => {});
        };
        Shortcuts.shortcuts = [...'abcdef'].map((id, i) => ({
            id,
            name: id,
            url: 'https://' + id + '.test',
            categoryId: 'home',
            icon: 'auto',
            order: 5 - i,
        }));
        Shortcuts.widgets = [
            { type: 'note', id: 'p', data: { content: '', pinned: true }, categoryId: 'home', order: 8 },
        ];
        await Shortcuts.render();
        window.fetch = original;
        return [
            pending,
            [...document.querySelectorAll('#shortcutsGrid [data-kind]')].map(card => card.dataset.id),
        ];
    });
    assert.deepEqual(result, [['f.test', 'e.test', 'd.test'], [...'pfedcba']]);
});

test('同卡片内拖放不改变顺序，移动至其他卡片后刷新仍保留新顺序', async t => {
    const { page } = await profile(t);
    const original = await read(page);
    const card = page.locator('a[title=GitHub]');
    const box = await card.boundingBox();
    await page.mouse.move(box.x + 38, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 58, box.y + 55, { steps: 10 });
    await page.mouse.up();
    await page.evaluate(() => Storage.withLock(() => {}));
    assert.deepEqual(await read(page), original);
    await card.dragTo(page.locator('a[title=Google]'), { targetPosition: { x: 10, y: 54 } });
    await page.waitForSelector('a[title=GitHub]:first-child');
    await page.reload();
    await ready(page);
    assert.equal(await page.getAttribute('a.shortcut-card:first-child', 'title'), 'GitHub');
});

test('待办第 5 项以后可操作，点击文字只勾选，局部更新保留其他卡片', async t => {
    const { page } = await profile(t);
    await page.click('#addShortcutBtn');
    await page.click('#addTabWidget');
    await page.selectOption('#widgetType', 'todo');
    await page.click('#saveShortcut');
    await page.waitForSelector('.widget-card');
    const initial = await read(page);
    assert.equal(initial.widgets[0].order, 6);
    assert.deepEqual(
        initial.shortcuts.map(s => s.order),
        [0, 1, 2, 3, 4, 5]
    );
    await page.evaluate(() => {
        window.firstIcon = document.querySelector('.shortcut-icon img');
    });
    for (let i = 1; i <= 8; i++) {
        await page.click('.widget-todo-add[data-scope=today]');
        await page.fill('.todo-inline-input', 'Task ' + i);
        await page.press('.todo-inline-input', 'Enter');
        await page.waitForFunction(count => document.querySelectorAll('.todo-item').length === count, i);
    }
    const label = page.locator('.todo-item').last();
    await label.locator('span').click();
    await page.waitForFunction(() => document.querySelector('.todo-count').textContent.includes('1/8'));
    assert.equal(await page.locator('#shortcutModal.show').count(), 0);
    assert.equal(await page.evaluate(() => window.firstIcon.isConnected), true);
    await page.reload();
    await ready(page);
    assert.equal(await label.locator('input').isChecked(), true);
    assert.equal(await page.getAttribute('#shortcutsGrid > :first-child', 'title'), 'Google');
});

test('不同窗口宽度下 5 周和 6 周的日历完整显示，搜索区没有横向溢出', async t => {
    const { page } = await profile(t);
    await page.evaluate(() => {
        document.body.classList.add('preload');
        Shortcuts.widgets = ['4', '8'].map(size => ({
            type: 'calendar',
            id: size,
            size,
            title: 'Calendar',
            data: {},
            categoryId: 'home',
            order: 7,
        }));
        Shortcuts.shortcuts[0].name = 'Long two line card title';
    });
    for (const month of [11, 7]) {
        await page.clock.setFixedTime(new Date(2026, month, 15, 12));
        await page.evaluate(() => Shortcuts.render());
        for (const width of [1366, 1000, 769, 768, 600, 410, 390, 320]) {
            await page.setViewportSize({ width, height: 640 });
            const metrics = await page.evaluate(async () => {
                await document.fonts.ready;
                const main = document.querySelector('.content');
                const icon = document.querySelector('.shortcut-icon').getBoundingClientRect();
                const dates = [...document.querySelectorAll('.widget-body')].map(body => {
                    const box = body.getBoundingClientRect();
                    return [...body.querySelectorAll('.cal-cell:not(.empty)')].filter(cell => {
                        const rect = cell.getBoundingClientRect();
                        return rect.bottom <= box.bottom + 0.5 && rect.right <= box.right + 0.5;
                    }).length;
                });
                return [main.scrollWidth - main.clientWidth, icon.width, icon.height, dates];
            });
            assert.deepEqual(metrics, [0, 50, 50, [31, 31]], 'month ' + (month + 1) + ', width ' + width);
        }
    }
});

test('天气响应乱序时只保存当前城市的结果，每个城市请求一次', async t => {
    const { page } = await profile(t);
    await page.evaluate(() => {
        window.requests = [];
        Shortcuts.fetchWeatherByCity = city =>
            new Promise(resolve => window.requests.push({ city, resolve }));
    });
    await page.click('#addShortcutBtn');
    await page.click('#addTabWidget');
    await page.selectOption('#widgetType', 'weather');
    await page.fill('#widgetWeatherCity', 'Beijing');
    await page.click('#saveShortcut');
    await page.click('.wx-city');
    await page.fill('#widgetWeatherCity', 'Shanghai');
    await page.click('#saveShortcut');
    await page.waitForFunction(() => window.requests.some(item => item.city === 'Shanghai'));
    assert.deepEqual(await page.evaluate(() => window.requests.map(req => req.city)), [
        'Beijing',
        'Shanghai',
    ]);
    const respond = (index, temp) =>
        page.evaluate(
            ([i, temp]) => {
                window.requests[i].resolve({ fetchedAt: Date.now(), last: { temp } });
            },
            [index, temp]
        );
    await respond(1, 25);
    await page.waitForSelector('.wx-temp');
    await respond(0, 5);
    await page.evaluate(() => Storage.withLock(() => {}));
    await page.reload();
    await ready(page);
    assert.equal(await page.innerText('.wx-city'), 'Shanghai');
    assert.equal(await page.innerText('.wx-temp'), '25°C');
});

test('本地预览模式在批量写入中途失败时回滚全部已写键', async t => {
    const { ctx } = await profile(t);
    const page = await openTab(ctx, pathToFileURL(path.join(root, 'newtab.html')).href);
    await addShortcut(page, 'preview', true);
    const before = await read(page);
    const result = await page.evaluate(async () => {
        const proto = Object.getPrototypeOf(localStorage);
        const set = proto.setItem;
        proto.setItem = function (key, value) {
            if (key === 'mytab_widgets') throw new DOMException('full', 'QuotaExceededError');
            set.call(this, key, value);
        };
        try {
            await Storage.update(['settings', 'shortcuts', 'widgets'], data => {
                data.settings.language = 'en';
                data.shortcuts = [];
            });
        } catch (error) {
            return error.name;
        } finally {
            proto.setItem = set;
        }
    });
    assert.equal(result, 'QuotaExceededError');
    assert.deepEqual(await read(page), before);
});

async function saveItem(page) {
    await page.click('#saveShortcut');
    await page.waitForSelector('#shortcutModal.show', { state: 'detached' });
}

test('两页编辑同一便签时按字段合并，冲突可保留草稿或确认覆盖', async t => {
    const { ctx, page } = await profile(t);
    await page.evaluate(() =>
        App.commit(['widgets'], data =>
            data.widgets.push({
                id: 'note',
                categoryId: 'home',
                type: 'note',
                title: '原题',
                data: { content: '初稿' },
            })
        )
    );
    const other = await openTab(ctx, page.url());
    const editBoth = () => Promise.all([page, other].map(p => p.click('.widget-card')));
    await editBoth();
    await page.fill('#widgetNoteContent', '定稿');
    await other.fill('#widgetTitle', '新题');
    await saveItem(page);
    await other.waitForFunction(() => Shortcuts.widgets[0].data.content === '定稿');
    await saveItem(other);
    let [note] = (await read(page)).widgets;
    assert.equal(note.data.content, '定稿');
    assert.equal(note.title, '新题');

    await page.waitForSelector('.widget-card[title="新题"]');
    await editBoth();
    await page.check('#widgetNotePinned');
    await page.fill('#widgetNoteContent', '新正文');
    await other.selectOption('#widgetSize', '4');
    await saveItem(other);
    await saveItem(page);
    [note] = (await read(page)).widgets;
    assert.equal(note.size, '4');
    assert.deepEqual(note.data, { content: '新正文', pinned: true });

    await other.waitForSelector('.widget-card .note-content:text("新正文")');
    await editBoth();
    await page.fill('#widgetNoteContent', '甲的正文');
    await other.fill('#widgetNoteContent', '乙的草稿');
    await saveItem(page);
    const messages = [];
    other.on('dialog', async d => {
        messages.push(d.message());
        if (messages.length === 1) await d.dismiss();
        else await d.accept();
    });
    await other.click('#saveShortcut');
    await other.waitForFunction(() => !Shortcuts.isSaving);
    assert.match(messages[0], /甲的正文/);
    assert.equal((await read(other)).widgets[0].data.content, '甲的正文');
    assert.equal(await other.inputValue('#widgetNoteContent'), '乙的草稿');
    assert.equal(await other.isVisible('#shortcutModal.show'), true);
    await saveItem(other);
    assert.equal((await read(other)).widgets[0].data.content, '乙的草稿');
});

test('两页编辑快捷方式与分类时只提交改动的字段', async t => {
    const { ctx, page } = await profile(t);
    await page.evaluate(() =>
        App.commit(['categories'], data =>
            data.categories.push({
                id: 'work',
                name: 'Work',
                icon: 'W',
            })
        )
    );
    const other = await openTab(ctx, page.url());
    for (const p of [page, other]) await p.evaluate(() => Shortcuts.edit('2'));
    await page.fill('#shortcutUrl', 'https://example.test/');
    await page.click('.icon-option[data-type=emoji]');
    await page.fill('#shortcutIcon', '🍎');
    await other.fill('#shortcutName', 'New name');
    await saveItem(page);
    await saveItem(other);
    const item = (await read(other)).shortcuts[1];
    assert.deepEqual([item.name, item.url, item.icon], ['New name', 'https://example.test/', '🍎']);
    for (const p of [page, other]) await p.evaluate(() => Categories.edit('work'));
    await page.fill('#categoryName', 'New category');
    await other.fill('#categoryIcon', 'N');
    for (const p of [page, other]) {
        await p.click('#saveCategory');
        await p.waitForSelector('#categoryModal.show', { state: 'detached' });
    }
    const category = (await read(page)).categories[1];
    assert.deepEqual([category.name, category.icon], ['New category', 'N']);
});

test('已有便签和待办锁定类型，新组件的默认标题随类型及语言变化', async t => {
    const { page } = await profile(t);
    await page.click('#addShortcutBtn');
    await page.click('#addTabWidget');
    await page.selectOption('#widgetType', 'todo');
    await page.selectOption('#widgetType', 'calendar');
    assert.equal(await page.inputValue('#widgetTitle'), '日历');
    await page.fill('#widgetTitle', '我的便签');
    await page.selectOption('#widgetType', 'note');
    assert.equal(await page.inputValue('#widgetTitle'), '我的便签');
    await page.fill('#widgetNoteContent', '不能丢失');
    await saveItem(page);
    await page.click('.widget-card');
    assert.equal(await page.isDisabled('#widgetType'), true);
    await page.fill('#widgetTitle', '改标题');
    await saveItem(page);
    assert.equal((await read(page)).widgets[0].data.content, '不能丢失');
    await page.click('#addShortcutBtn');
    await page.click('#addTabWidget');
    assert.equal(await page.isEnabled('#widgetType'), true);
    await page.selectOption('#widgetType', 'todo');
    await saveItem(page);
    await page.evaluate(() => Settings.change({ language: 'en' }));
    await page.waitForSelector('.widget-card[data-type=todo][title=Todo]');
    await page.click('.widget-card[data-type=todo] .widget-header');
    assert.equal(await page.isDisabled('#widgetType'), true);
    assert.equal(await page.inputValue('#widgetTitle'), 'Todo');
});

test('图片库打开失败后首页可用，恢复后可重试读取本地图标', async t => {
    const { page } = await profile(t);
    await page.evaluate(async () => {
        const icon = await (await fetch('images/icon48.png')).blob();
        await ImageDB.saveImage('local-keep', icon);
        await App.commit(['shortcuts'], data => {
            data.shortcuts[0].icon = 'local-keep';
        });
    });
    await page.addInitScript(() => {
        const open = indexedDB.open.bind(indexedDB);
        indexedDB.open = () => {
            throw new DOMException('Unavailable', 'InvalidStateError');
        };
        window.restoreDatabase = () => {
            indexedDB.open = open;
        };
    });
    await page.reload();
    await ready(page);
    await page.waitForSelector('#icon-1 .emoji');
    assert.equal(await page.textContent('#icon-1 .emoji'), 'G');
    assert.notEqual(await page.textContent('#date'), '');
    await page.click('#settingsBtn');
    await page.waitForSelector('#settingsModal.show #importDataBtn');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
        window.restoreDatabase();
        return Shortcuts.render();
    });
    await page.waitForSelector('#icon-1 img[data-cached=true]');
    assert.equal(await page.evaluate(() => Shortcuts.shortcuts[0].icon), 'local-keep');
});

test('图片库一直在打开时仍能搜索和切换分类，迟到的图片不能污染新视图', async t => {
    const { page } = await profile(t);
    await page.evaluate(() =>
        App.commit(['shortcuts', 'categories'], data => {
            data.categories.push({ id: 'work', name: 'Work', icon: 'W' });
            data.shortcuts[0].icon = 'local-slow';
            data.shortcuts[1].categoryId = 'work';
        })
    );
    await page.addInitScript(() => {
        const open = indexedDB.open.bind(indexedDB);
        indexedDB.open = (...args) => {
            const delayed = {};
            window.resumeDatabase = () => {
                const actual = open(...args);
                actual.onsuccess = delayed.onsuccess;
                actual.onerror = delayed.onerror;
            };
            return delayed;
        };
    });
    await page.reload();
    await page.waitForSelector('body:not(.preload) #addShortcutBtn', { timeout: 1500 });
    await page.evaluate(() => {
        App.doSearch = () => {
            window.searched = true;
        };
    });
    await page.press('#searchInput', 'Enter');
    assert.equal(await page.evaluate(() => window.searched), true);
    await page.click('.category-item[title=Work]');
    await page.waitForSelector('.category-item.active[title=Work]');
    await page.evaluate(() => {
        window.resumeDatabase();
        return ImageDB.init();
    });
    assert.equal(await page.locator('a.shortcut-card').count(), 1);
    assert.equal(await page.getAttribute('a.shortcut-card', 'title'), 'GitHub');
});

test('缺少本地图标时可取消或导出可恢复的备份，原数据和可用图片保持不变', async t => {
    const { page } = await profile(t);
    await page.evaluate(async () => {
        await ImageDB.saveImage('local-good', await (await fetch('images/icon48.png')).blob());
        await App.commit(['shortcuts'], data => {
            data.shortcuts[0].icon = 'local-missing';
            data.shortcuts[1].icon = 'local-good';
        });
    });
    const before = await read(page);
    const prompts = [];
    page.on('dialog', async d => {
        prompts.push([d.type(), d.message()]);
        if (prompts.length === 1) await d.dismiss();
        else await d.accept();
    });
    await page.evaluate(() => Settings.exportData());
    assert.equal(prompts[0][0], 'confirm');
    assert.match(prompts[0][1], /Google/);
    assert.doesNotMatch(prompts[0][1], /GitHub/);
    const download = page.waitForEvent('download');
    await page.evaluate(() => Settings.exportData());
    const backup = JSON.parse(fs.readFileSync(await (await download).path()));
    assert.equal(backup.data.shortcuts[0].icon, 'auto');
    assert.deepEqual(Object.keys(backup.localIcons), ['local-good']);
    assert.equal(await page.evaluate(b => Settings.isValidBackup(b), backup), true);
    assert.deepEqual(await read(page), before);
});

test('删除、编辑和导入只回收最后一个引用已消失的图标，保留暂存图片', async t => {
    const { page } = await profile(t);
    const keys = () =>
        page.evaluate(async () => {
            await ImageDB.init();
            return new Promise(resolve => {
                const query = ImageDB.db.transaction('images').objectStore('images').getAllKeys();
                query.onsuccess = () => resolve(query.result);
            });
        });
    await page.evaluate(async () => {
        const png = await (await fetch('images/icon48.png')).blob();
        for (const key of ['local-shared', 'local-old', 'local-staged', 'local-delete']) {
            await ImageDB.saveImage(key, png);
        }
        await App.commit(['shortcuts'], data => {
            data.shortcuts[0].icon = data.shortcuts[1].icon = 'local-shared';
            data.shortcuts[2].icon = 'local-old';
            data.shortcuts[3].icon = 'local-delete';
        });
    });
    page.on('dialog', d => d.accept());
    await page.evaluate(() => Shortcuts.delete('1'));
    assert.ok((await keys()).includes('local-shared'));
    await page.evaluate(() => Shortcuts.delete('4'));
    assert.ok(!(await keys()).includes('local-delete'));
    await page.evaluate(() => Shortcuts.edit('2'));
    await page.click('.icon-option[data-type=auto]');
    await saveItem(page);
    assert.ok(!(await keys()).includes('local-shared'));
    const data = await read(page);
    data.shortcuts = [];
    await importAndReload(page, Buffer.from(JSON.stringify({ version: 1, data })));
    assert.deepEqual(
        (await keys()).filter(key => key.startsWith('local-')),
        ['local-staged']
    );
});

test('跨月时只更新日历，恢复可见时校准日期、天气和时钟', async t => {
    const { page } = await profile(t);
    const start = new Date(2026, 0, 31, 23, 59, 45);
    await page.clock.install({ time: start });
    await page.evaluate(
        timestamp =>
            App.commit(['widgets'], data => {
                data.widgets = [
                    { id: 'calendar', categoryId: 'home', type: 'calendar', data: {} },
                    {
                        id: 'weather',
                        categoryId: 'home',
                        type: 'weather',
                        data: {
                            city: 'Shanghai',
                            last: { temp: 8 },
                            lastFetched: timestamp - 5 * 60 * 1000,
                        },
                    },
                    { id: 'todo', categoryId: 'home', type: 'todo', data: { items: [] } },
                ];
            }),
        start.getTime()
    );
    await page.reload();
    await ready(page);
    assert.equal(await page.textContent('.cal-cell.today'), '31');
    await page.evaluate(() => {
        window.weatherCalls = 0;
        Shortcuts.fetchWeatherByCity = async () => {
            window.weatherCalls++;
            return { fetchedAt: Date.now(), last: { temp: 12 } };
        };
        window.calendarBefore = document.querySelector('.cal-grid');
        window.iconBefore = document.querySelector('.shortcut-icon img');
        document.querySelector('.widget-todo-add').click();
        document.querySelector('.todo-inline-input').value = '草稿';
    });
    await page.clock.fastForward(20000);
    assert.match(await page.textContent('#date'), /2月1日/);
    assert.match(await page.textContent('.cal-meta'), /2月/);
    assert.equal(await page.textContent('.cal-cell.today'), '1');
    assert.equal(await page.evaluate(() => window.calendarBefore.isConnected), false);
    assert.equal(await page.evaluate(() => window.weatherCalls), 0);

    const setHidden = hidden =>
        page.evaluate(value => {
            Object.defineProperty(document, 'hidden', { configurable: true, value });
            document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
    await setHidden(true);
    await page.clock.fastForward(24 * 3600 * 1000);
    assert.equal(await page.evaluate(() => window.weatherCalls), 0);
    await setHidden(false);
    await page.waitForFunction(() => document.querySelector('.wx-temp').textContent.includes('12'));
    assert.equal(await page.evaluate(() => window.weatherCalls), 1);
    assert.equal(await page.textContent('.cal-cell.today'), '2');
    assert.match(await page.textContent('#date'), /2月2日/);
    assert.equal(await page.evaluate(() => window.iconBefore.isConnected), true);
    assert.equal(await page.inputValue('.todo-inline-input'), '草稿');
    await page.evaluate(() => Settings.change({ showSeconds: true }));
    const before = await page.textContent('#time');
    await page.clock.fastForward(1000);
    assert.notEqual(await page.textContent('#time'), before);
});

test('删除分类按原有混合顺序移回首页，置顶和首页原顺序在刷新后保留', async t => {
    const { page } = await profile(t);
    await page.evaluate(() =>
        App.commit(['categories', 'shortcuts', 'widgets'], data => {
            data.categories.push({ id: 'work', name: 'Work', icon: 'W' });
            data.shortcuts.push({
                id: 's',
                name: 'S',
                url: 'https://s.test',
                categoryId: 'work',
                icon: 'S',
                order: 1,
            });
            data.widgets = [
                { id: 'bottom', type: 'calendar', data: {}, categoryId: 'work', order: 2 },
                { id: 'first', type: 'todo', data: { items: [] }, categoryId: 'work', order: 0 },
                {
                    id: 'pin',
                    type: 'note',
                    data: { content: '置顶', pinned: true },
                    categoryId: 'work',
                    order: 3,
                },
            ];
        })
    );
    const order = () =>
        page.locator('#shortcutsGrid [data-kind]').evaluateAll(cards => cards.map(c => c.dataset.id));
    await page.click('.category-item[data-id=work]');
    await page.waitForSelector('a[title=S]');
    assert.deepEqual(await order(), ['pin', 'first', 's', 'bottom']);
    page.on('dialog', d => d.accept());
    await page.evaluate(() => Categories.delete('work'));
    await page.reload();
    await ready(page);
    assert.deepEqual(await order(), ['pin', '1', '2', '3', '4', '5', '6', 'first', 's', 'bottom']);
});

test('默认首页和未打开设置时切换语言均无外部资源请求，打开设置才加载壁纸预览', async t => {
    const { ctx, page } = await profile(t);
    const resources = () =>
        page.evaluate(() =>
            performance
                .getEntriesByType('resource')
                .map(entry => entry.name)
                .filter(url => /^https?:/.test(url))
        );
    await page.waitForLoadState('networkidle');
    assert.deepEqual(await resources(), []);
    await page.evaluate(() => Settings.change({ language: 'en', searchEngine: 'bing' }));
    await page.evaluate(() =>
        Promise.all([...document.querySelectorAll('.search-section img')].map(img => img.decode()))
    );
    assert.equal(await page.locator('#wallpaperGrid > *').count(), 0);
    assert.deepEqual(await resources(), []);
    assert.equal(await page.getAttribute('#searchEngineIcon', 'alt'), 'Bing');
    const thumbnails = [];
    ctx.on('request', req => {
        if (req.url().includes('images.unsplash.com/') && req.url().includes('w=300'))
            thumbnails.push(req.url());
    });
    await page.click('#settingsBtn');
    await page.waitForFunction(() =>
        performance.getEntriesByType('resource').some(r => r.name.includes('w=300'))
    );
    await page.waitForLoadState('networkidle');
    const count = thumbnails.length;
    assert.ok(count > 0);
    await page.keyboard.press('Escape');
    await page.click('#settingsBtn');
    await page.selectOption('#languageSelect', 'zh_CN');
    await page.waitForFunction(() => I18N.current === 'zh_CN');
    assert.equal(thumbnails.length, count);
});

test('键盘能打开添加入口、选择壁纸和关闭弹窗，焦点不会进入背景', async t => {
    const { page } = await profile(t);
    const active = () => page.evaluate(() => document.activeElement.id);
    await page.focus('#settingsBtn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#settingsModal.show');
    assert.equal(await active(), 'closeSettings');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await active(), 'importDataBtn');
    await page.keyboard.press('Tab');
    assert.equal(await active(), 'closeSettings');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'gradient1');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => Settings.settings.wallpaper === 'gradient1');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.id), 'gradient1');
    await page.keyboard.press('Escape');
    assert.equal(await active(), 'settingsBtn');
    await page.focus('#addShortcutBtn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#shortcutModal.show');
    assert.equal(await active(), 'shortcutName');
    await page.keyboard.press('Escape');
    assert.equal(await active(), 'addShortcutBtn');
    await page.click('#addCategoryBtn');
    assert.equal(await active(), 'categoryName');
    await page.click('#cancelCategory');
    assert.equal(await active(), 'addCategoryBtn');
});

test('输入法选词时回车不搜索，确认后只搜索一次，默认浅色背景使用深色标题', async t => {
    const { page } = await profile(t);
    await page.evaluate(() => {
        window.searches = 0;
        App.doSearch = () => {
            window.searches++;
        };
    });
    await page.fill('#searchInput', '输入法');
    await page.dispatchEvent('#searchInput', 'keydown', { key: 'Enter', isComposing: true });
    assert.equal(await page.evaluate(() => window.searches), 0);
    await page.press('#searchInput', 'Enter');
    assert.equal(await page.evaluate(() => window.searches), 1);
    const colors = () =>
        page.evaluate(() =>
            ['a .shortcut-name', '#addShortcutBtn .shortcut-name'].map(
                selector => getComputedStyle(document.querySelector(selector)).color
            )
        );
    const plain = await colors();
    assert.ok(plain.every(color => color !== 'rgb(255, 255, 255)'));
    await page.evaluate(() => Settings.change({ wallpaper: 'gradient1' }));
    assert.notDeepEqual(await colors(), plain);
    await page.evaluate(() => Settings.change({ wallpaper: 'none' }));
    assert.deepEqual(await colors(), plain);
});

test('本地文件不请求网络图标，自动图标不会把多段域名截成公共后缀', async t => {
    const { ctx, page } = await profile(t);
    const requests = [];
    ctx.on('request', req => {
        if (/^https?:/.test(req.url())) requests.push(req.url());
    });
    await page.evaluate(async () => {
        await App.commit(['shortcuts'], data =>
            data.shortcuts.push({
                id: 'file',
                name: 'Document',
                icon: 'auto',
                categoryId: 'home',
                url: 'file:///C:/test/document.html',
            })
        );
        await Shortcuts.updateIconCandidates('file:///C:/test/document.html');
    });
    await page.reload();
    await ready(page);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(requests, []);
    assert.equal(await page.textContent('#icon-file .emoji'), 'D');
    const urls = await page.evaluate(() => {
        const candidates = host =>
            Shortcuts.getIconFallbackUrls(Shortcuts.getIconCacheKey({ url: 'https://' + host }));
        return [candidates('example.co.uk'), candidates('www.example.com.cn')];
    });
    assert.ok(urls[0].includes('https://example.co.uk/favicon.ico'));
    assert.ok(urls[1].includes('https://example.com.cn/favicon.ico'));
    assert.ok(!urls.flat().some(url => /[=/](co\.uk|com\.cn)([&/]|\.ico)/.test(url)));
});

test('本地图标保存期间打开另一条快捷方式，迟到的上传只更新原目标并保留新草稿', async t => {
    const { page } = await profile(t);
    await page.evaluate(() => {
        const save = ImageDB.saveImage.bind(ImageDB);
        ImageDB.saveImage = async (key, blob) => {
            if (key.startsWith('local-'))
                await new Promise(resolve => {
                    window.resumeUpload = resolve;
                });
            return save(key, blob);
        };
        Shortcuts.edit('1');
    });
    const picker = page.waitForEvent('filechooser');
    await page.click('.icon-option[data-type=upload]');
    await (await picker).setFiles({ name: 'icon.png', mimeType: 'image/png', buffer: png });
    await page.click('#saveShortcut');
    await page.waitForFunction(() => window.resumeUpload);
    await page.keyboard.press('Escape');
    await page.evaluate(() => Shortcuts.edit('2'));
    await page.fill('#shortcutName', '正在编辑另一条');
    await page.evaluate(() => window.resumeUpload());
    await page.waitForFunction(() => !Shortcuts.isSaving);
    const { shortcuts } = await read(page);
    assert.match(shortcuts[0].icon, /^local-/);
    assert.equal(shortcuts[1].icon, 'builtin:github');
    assert.equal(shortcuts[1].name, 'GitHub');
    assert.equal(await page.isVisible('#shortcutModal.show'), true);
    assert.equal(await page.inputValue('#shortcutName'), '正在编辑另一条');
});

test('本地搜索跨分类组合匹配，选词与无结果均不请求网络，退出保留网页查询', async t => {
    const { page, ctx } = await profile(t);
    await page.evaluate(() =>
        App.commit(['categories', 'shortcuts'], data => {
            data.categories.push({ id: 'team', name: '设计', icon: 'A' });
            for (const label of ['One', 'Two'])
                data.shortcuts.push({
                    id: label,
                    name: 'Icon ' + label,
                    url: 'https://design.test/' + label,
                    categoryId: 'team',
                    icon: '⭐',
                });
        })
    );
    const requests = [];
    ctx.on('request', req => {
        if (req.url().startsWith('http')) requests.push(req.url());
    });
    await page.fill('#searchInput', 'web');
    await page.click('#localMode');
    await page.fill('#searchInput', '本地专用词');
    await page.press('#searchInput', 'Enter');
    await page.click('#searchBtn');
    assert.equal(await page.locator('#shortcutResults [role=option]').count(), 0);
    await page.fill('#searchInput', 'ICON 设计 design.test');
    assert.equal(await page.locator('#shortcutResults [role=option]').count(), 2);
    await page.dispatchEvent('#searchInput', 'keydown', { key: 'Enter', isComposing: true });
    await page.press('#searchInput', 'Escape');
    assert.equal(await page.inputValue('#searchInput'), 'web');
    await page.press('#searchInput', 'Alt+k');
    await page.fill('#searchInput', '设计');
    await page.press('#searchInput', 'ArrowDown');
    await page.press('#searchInput', 'ArrowDown');
    assert.equal(await page.innerText('[aria-selected=true] strong'), 'Icon Two');
    assert.deepEqual(requests, []);
    await page.press('#searchInput', 'Enter');
    await page.waitForURL('https://design.test/Two');
});

test('撤销删除恢复原卡片和图片，撤销分类时保留其他页面的改动', async t => {
    const { ctx, page } = await profile(t);
    page.on('dialog', d => d.accept());
    await page.evaluate(async () => {
        const icon = await (await fetch('images/icon48.png')).blob();
        await ImageDB.saveImage('local-undo', icon);
        await App.commit(['categories', 'shortcuts', 'widgets'], data => {
            data.shortcuts[0].icon = 'local-undo';
            data.categories.push({ id: 'work', name: 'Work', icon: '💼' });
            data.widgets.push({
                id: 'n',
                categoryId: 'work',
                type: 'note',
                title: 'Text',
                data: { content: 'A' },
                order: 1,
            });
        });
        await Shortcuts.delete('1');
    });
    const undo = async () => {
        await page.click('#undoStack button');
        await page.waitForSelector('#undoStack button', { state: 'detached' });
    };
    assert.equal((await read(page)).shortcuts.length, 5);
    await undo();
    assert.equal((await read(page)).shortcuts[0].id, '1');
    assert.ok(await page.evaluate(async () => !!(await ImageDB.getImage('local-undo'))));
    await page.evaluate(() => Shortcuts.deleteWidget('n'));
    await undo();
    assert.equal((await read(page)).widgets[0].data.content, 'A');
    await page.evaluate(() => Categories.delete('work'));
    const other = await openTab(ctx, page.url());
    await other.evaluate(() =>
        App.commit(['widgets'], d => {
            d.widgets[0].data.content = 'B';
        })
    );
    await undo();
    const data = await read(page);
    assert.equal(data.widgets[0].data.content, 'B');
    assert.equal(data.widgets[0].categoryId, 'work');
    assert.equal(data.categories[1].name, 'Work');
});

test('管理待办可编辑、折叠、归档、恢复和撤销删除，跨页冲突保留草稿', async t => {
    const { ctx, page } = await profile(t);
    await page.evaluate(() =>
        App.commit(['widgets'], data =>
            data.widgets.push({
                id: 'list',
                categoryId: 'home',
                type: 'todo',
                data: {
                    items: [
                        { id: 'i', text: 'Today', done: false },
                        { id: 'j', text: 'Weekly', done: true, scope: 'week' },
                    ],
                },
            })
        )
    );
    const other = await openTab(ctx, page.url());
    await page.bringToFront();
    await page.click('.manage-todos');
    await page.locator('#activeTodos button').first().click();
    const draft = page.locator('.task-row input');
    await draft.fill('Draft');
    await other.evaluate(() =>
        App.commit(['widgets'], data => {
            data.widgets[0].data.items[0].text = 'Other';
        })
    );
    page.once('dialog', d => d.dismiss());
    await draft.press('Enter');
    await page.waitForSelector('.task-row input + button:enabled');
    assert.equal(await draft.inputValue(), 'Draft');
    page.once('dialog', d => d.accept());
    await draft.press('Enter');
    await page.waitForSelector('.task-row:has-text("Draft")');
    await page.check('#hideCompleted');
    await page.waitForFunction(() => document.querySelectorAll('.todo-item').length === 1);
    await page.click('#archiveDone');
    await page.waitForSelector('#archiveCount:text("(1)")');
    await page.click('#todoManager .btn-close');
    await page.reload();
    await ready(page);
    assert.equal(await page.innerText('.todo-item span'), 'Draft');
    await page.click('.manage-todos');
    assert.ok(await page.isChecked('#hideCompleted'));
    await page.click('#todoArchive summary');
    await page.locator('#archivedTodos button').first().click();
    await page.waitForSelector('#activeTodos .task-row:has-text("Weekly")');
    await page.locator('#activeTodos .task-delete').last().click();
    await page.click('#undoStack button');
    await page.waitForSelector('#activeTodos .task-row:has-text("Weekly")');
    const items = (await read(page)).widgets[0].data.items;
    assert.deepEqual(
        items.map(i => i.text),
        ['Draft', 'Weekly']
    );
    assert.equal(items[1].done, false);
    assert.equal(items[1].scope, 'week');
});

test('主题实时跟随系统，手动模式及遮罩持久化，弹窗与窄屏保持可用', async t => {
    const { page, ctx } = await profile(t);
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('html[data-theme=dark]');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForSelector('html[data-theme=light]');
    await page.click('#settingsBtn');
    await page.selectOption('#themeSelect', 'dark');
    await page.waitForSelector('html[data-theme=dark]');
    await page.selectOption('#wallpaperShade', 'high');
    await page.waitForSelector('html[data-shade=high]');
    await page.click('[data-id=gradient1]');
    await page.waitForSelector('body.has-wallpaper');
    await page.keyboard.press('Escape');
    await page.reload();
    await ready(page);
    assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
    assert.match(
        await page.locator('.overlay').evaluate(el => getComputedStyle(el).backgroundColor),
        /0\.75/
    );
    const popup = await openPopup();
    async function openPopup() {
        const p = await ctx.newPage();
        await p.goto(new URL('popup.html', page.url()).href);
        await p.waitForSelector('html[data-theme=dark]');
        return p;
    }
    await popup.close();
    await page.click('#localMode');
    for (const width of [375, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await page.screenshot({ animations: 'disabled' });
        assert.ok(await page.locator('#localPanel').isVisible());
        assert.equal(
            await page.evaluate(() =>
                ['.search-box', '#localPanel', '.content'].some(s => {
                    const el = document.querySelector(s);
                    return el.scrollWidth > el.clientWidth + 1;
                })
            ),
            false
        );
    }
});

test('备份预览允许先导出和取消，合并保留已有图标并阻止过期预览覆盖数据', async t => {
    const { page, ctx } = await profile(t);
    const other = await openTab(ctx, page.url());
    await page.bringToFront();
    await page.evaluate(async () => {
        const blob = await (await fetch('images/icon16.png')).blob();
        await ImageDB.saveImage('local-same', blob);
        await App.commit(['shortcuts'], data => {
            data.shortcuts[0].icon = 'local-same';
        });
    });
    const data = await read(page);
    const incoming = structuredClone(data);
    incoming.shortcuts.push({
        ...incoming.shortcuts[0],
        id: 'new',
        name: 'New',
        url: 'https://example.test',
    });
    incoming.settings.language = 'en';
    const file = {
        name: 'mytab.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
            JSON.stringify({
                version: 2,
                data: incoming,
                localIcons: { 'local-same': 'data:image/png;base64,' + png.toString('base64') },
            })
        ),
    };
    const preview = async () => {
        await page.setInputFiles('#importFileInput', file);
        await page.waitForSelector('#dataPreview[open]');
    };
    await preview();
    assert.deepEqual(await page.locator('#previewCounts dd').allTextContents(), ['1', '7', '0', '1']);
    const download = page.waitForEvent('download');
    await page.click('#exportCurrent');
    assert.deepEqual(JSON.parse(fs.readFileSync(await (await download).path())).data, data);
    await page.click('[data-action=cancel]');
    assert.deepEqual(await read(page), data);
    await preview();
    await other.evaluate(() => Settings.change({ showSeconds: true }));
    const dialogs = [];
    page.on('dialog', async d => {
        dialogs.push(d.type());
        await d.accept();
    });
    await page.click('[data-action=replace]');
    await page.waitForFunction(() => Settings.settings.showSeconds);
    assert.equal((await read(page)).settings.showSeconds, true);
    assert.deepEqual(dialogs, ['confirm', 'alert']);
    for (let n = 0; n < 2; n++) {
        await preview();
        const loaded = page.waitForEvent('domcontentloaded');
        await page.click('[data-action=merge]');
        await loaded;
        await ready(page);
        const merged = await read(page);
        assert.equal(merged.shortcuts.length, 7);
        assert.equal(merged.settings.language, 'zh_CN');
        assert.equal(merged.shortcuts[0].icon, 'local-same');
        assert.notEqual(merged.shortcuts[6].icon, 'local-same');
        assert.equal(
            await page.evaluate(async () => {
                await ImageDB.init();
                return new Promise(resolve => {
                    const request = ImageDB.db.transaction('images').objectStore('images').getAllKeys();
                    request.onsuccess = () =>
                        resolve(request.result.filter(k => k.startsWith('local-')).length);
                });
            }),
            2
        );
    }
});

test('本机提醒默认关闭，延期和导出更新时间，提醒配置不写入备份', async t => {
    const { page } = await profile(t);
    assert.equal(await page.isVisible('#backupNotice'), false);
    await page.click('#settingsBtn');
    await page.selectOption('#reminderDays', '7');
    await page.keyboard.press('Escape');
    await page.click('#snoozeBackup');
    await page.reload();
    await ready(page);
    assert.equal(await page.isVisible('#backupNotice'), false);
    await page.evaluate(() => BackupReminder.save({ snooze: Date.now() - 1 }));
    const download = page.waitForEvent('download');
    await page.click('#backupNow');
    const data = JSON.parse(fs.readFileSync(await (await download).path())).data;
    assert.equal('reminderDays' in data.settings, false);
    assert.equal(await page.isVisible('#backupNotice'), false);
    await page.evaluate(() => BackupReminder.save({ last: Date.now() - 8 * 86400000 }));
    assert.equal(await page.isVisible('#backupNotice'), true);
});

test('HTML 书签保留嵌套分组，预览可取消，过滤重复和异常地址且不请求外部图片', async t => {
    const { page, ctx } = await profile(t);
    const requests = [];
    ctx.on('request', req => {
        if (req.url().includes('books.test')) requests.push(req.url());
    });
    const file = {
        name: 'bookmarks.html',
        mimeType: 'text/html',
        buffer: Buffer.from(`<!DOCTYPE NETSCAPE-Bookmark-file-1>
 <DL><p><DT><H3>Work</H3><DL><p>
 <DT><H3>Design</H3><DL><p>
 <DT><A HREF="https://books.test">A &amp; B<img src="https://books.test/track"></A>
 <DT><A HREF="https://BOOKS.test/">Again</A>
 <DT><A HREF="https://github.com">Existing</A>
 <DT><A HREF="javascript:void(0)">Invalid</A>
 <DT><A HREF="chrome://settings">Internal</A>
 </DL><p></DL><p>
 <DT><A HREF="file:///D:/file.html">Local</A></DL><p>`),
    };
    const before = await read(page);
    const preview = async () => {
        await page.setInputFiles('#bookmarkFile', file);
        await page.waitForSelector('#dataPreview[open]');
        return page.locator('#previewCounts dd').allTextContents();
    };
    assert.deepEqual(await preview(), ['2', '1', '2', '2']);
    assert.match(await page.innerText('#previewDetail'), /Work \/ Design/);
    await page.click('[data-action=cancel]');
    assert.deepEqual(await read(page), before);
    await preview();
    await page.click('[data-action=importBookmarks]');
    await page.waitForSelector('.category-item[title="Work / Design"]');
    await page.reload();
    await ready(page);
    await page.click('.category-item[title="Work / Design"]');
    await page.waitForSelector('a.shortcut-card[title="A & B"]');
    const data = await read(page);
    assert.equal(data.shortcuts.length, 8);
    assert.equal(data.shortcuts.find(s => s.name === 'Local').categoryId, 'home');
    assert.deepEqual(await preview(), ['0', '0', '4', '2']);
    assert.equal(await page.locator('[data-action=importBookmarks]').count(), 0);
    assert.deepEqual(requests, []);
});

test('浏览器书签按需授权，拒绝不读取，读取后释放临时授权，保留原有授权', async t => {
    const { page } = await profile(t);
    const result = await page.evaluate(async () => {
        const calls = [];
        const tree = [
            {
                title: '',
                children: [{ title: 'Links', children: [{ url: 'https://links.test/', title: 'Link' }] }],
            },
        ];
        const api = {
            permissions: {
                contains: async () => false,
                request: async () => false,
                remove: async () => calls.push('remove'),
            },
            bookmarks: {
                getTree: async () => {
                    calls.push('read');
                    return tree;
                },
            },
        };
        const denied = await BookmarkImport.readBrowser(api);
        api.permissions.request = async () => true;
        const entries = await BookmarkImport.readBrowser(api);
        api.permissions.contains = async () => true;
        await BookmarkImport.readBrowser(api);
        return { denied, entries, calls };
    });
    assert.equal(result.denied, null);
    assert.deepEqual(result.calls, ['read', 'remove', 'read']);
    assert.deepEqual(result.entries[0].path, ['Links']);
    assert.deepEqual(require('../manifest.json').optional_permissions, ['bookmarks']);
    assert.ok(!require('../manifest.json').permissions.includes('bookmarks'));
});

// 所有 WebDAV 请求均在浏览器内拦截，模拟服务器的条件写入，不接触真实账号。
const davURL = 'https://sync.test/dav/mytab.json';
async function syncSettings(page) {
    await page.click('#settingsBtn');
    await page.click('#syncSettings summary');
    await page.fill('#syncUrl', davURL);
}
test('WebDAV 默认不连接，首次创建使用条件写入，口令不进入存储或上传文件', async t => {
    const { page, ctx } = await profile(t);
    const calls = [];
    await ctx.route(davURL, async route => {
        const req = route.request();
        calls.push({ method: req.method(), headers: await req.allHeaders(), body: req.postData() });
        if (req.method() === 'GET') await route.fulfill({ status: 404 });
        else await route.fulfill({ status: 201 });
    });
    await syncSettings(page);
    assert.equal(calls.length, 0);
    await page.fill('#syncUrl', 'http://sync.test/unsafe.json');
    await page.click('#previewSync');
    await page.waitForSelector('#syncStatus[data-error=true]');
    assert.equal(calls.length, 0);
    await page.fill('#syncUrl', davURL);
    await page.fill('#syncUser', 'test-user');
    await page.fill('#syncPassword', 'fake-test-pass');
    await page.click('#previewSync');
    await page.waitForSelector('#dataPreview[open]');
    assert.equal(await page.inputValue('#syncPassword'), '');
    assert.deepEqual(
        calls.map(c => c.method),
        ['GET']
    );
    assert.equal(
        calls[0].headers.authorization,
        'Basic ' + Buffer.from('test-user:fake-test-pass').toString('base64')
    );
    await page.click('[data-action=cancel]');
    assert.equal(calls.length, 1);
    await page.fill('#syncPassword', 'fake-test-pass');
    page.on('dialog', d => d.accept());
    await page.click('#previewSync');
    await page.click('[data-action=upload]');
    await page.waitForFunction(
        () => document.querySelector('#syncStatus').textContent === I18N.t('syncUploaded')
    );
    assert.equal(calls[2].headers['if-none-match'], '*');
    assert.deepEqual(JSON.parse(calls[2].body).data, await read(page));
    const stored = await page.evaluate(async () =>
        JSON.stringify([localStorage, await chrome.storage.local.get(null)])
    );
    assert.doesNotMatch(stored + calls[2].body, /fake-test-pass|test-user|sync\.test/);
});

test('WebDAV 合并双方新增内容和同键不同图片，保留本机设置，支持从服务器恢复', async t => {
    const { ctx, page } = await profile(t);
    await page.evaluate(async () => {
        const icon = await (await fetch('images/icon16.png')).blob();
        await ImageDB.saveImage('local-same', icon);
        await App.commit(['shortcuts'], d => {
            d.shortcuts[0].icon = 'local-same';
        });
    });
    const incoming = await read(page);
    incoming.settings.language = 'en';
    incoming.shortcuts = [{ ...incoming.shortcuts[0], name: 'Remote', url: 'https://remote.test' }];
    incoming.widgets = [{ id: 'n', type: 'note', data: { content: 'Remote' }, categoryId: 'home' }];
    let server = {
        version: 2,
        data: incoming,
        localIcons: { 'local-same': 'data:image/png;base64,' + png.toString('base64') },
    };
    const writes = [];
    await ctx.route(davURL, async route => {
        const request = route.request();
        if (request.method() === 'GET') return route.fulfill({ json: server, headers: { ETag: '"rev1"' } });
        writes.push(request.headers()['if-match']);
        server = request.postDataJSON();
        await route.fulfill({ status: 204 });
    });
    page.on('dialog', d => d.accept());
    await syncSettings(page);
    await page.click('#previewSync');
    const loaded = page.waitForEvent('domcontentloaded');
    await page.click('[data-action=both]');
    await loaded;
    await ready(page);
    const data = await read(page);
    assert.equal(data.shortcuts.length, 7);
    assert.equal(data.widgets[0].data.content, 'Remote');
    assert.equal(data.settings.language, 'zh_CN');
    assert.equal(server.data.shortcuts.length, 7);
    assert.equal(server.data.settings.language, 'zh_CN');
    assert.equal(Object.keys(server.localIcons).length, 2);
    assert.deepEqual(writes, ['"rev1"']);
    const bytes = await page.evaluate(async () => [
        ...new Uint8Array(await (await ImageDB.getImage(Shortcuts.shortcuts.at(-1).icon)).arrayBuffer()),
    ]);
    assert.deepEqual(Buffer.from(bytes), png);
    await page.evaluate(() =>
        App.commit(['widgets'], d => {
            d.widgets = [];
        })
    );
    await syncSettings(page);
    await page.click('#previewSync');
    const downloaded = page.waitForEvent('domcontentloaded');
    await page.click('[data-action=download]');
    await downloaded;
    await ready(page);
    assert.equal((await read(page)).widgets[0].data.content, 'Remote');
    assert.equal(writes.length, 1);
});

test('WebDAV 拒绝授权、损坏文件、离线、弱 ETag 和并发覆盖均保护本机数据', async t => {
    const { ctx, page } = await profile(t);
    const data = await read(page);
    const server = { version: 2, data: { ...data, shortcuts: [] }, localIcons: {} };
    let mode = 'auth',
        writes = 0;
    await ctx.route(davURL, route => {
        if (route.request().method() === 'PUT') {
            writes++;
            return route.fulfill({ status: 412 });
        }
        if (mode === 'auth') return route.fulfill({ status: 401 });
        if (mode === 'offline') return route.abort();
        if (mode === 'broken') return route.fulfill({ json: { version: 2, data: null } });
        return route.fulfill({ json: server, headers: { ETag: mode === 'weak' ? 'W/"rev"' : '"rev"' } });
    });
    await syncSettings(page);
    const waitError = key =>
        page.waitForFunction(key => document.querySelector('#syncStatus').textContent === I18N.t(key), key);
    for (const [state, key] of [
        ['auth', 'syncAuthFailed'],
        ['offline', 'syncNetworkError'],
        ['broken', 'syncInvalid'],
    ]) {
        mode = state;
        await page.click('#previewSync');
        await waitError(key);
    }
    mode = 'weak';
    await page.click('#previewSync');
    await page.waitForSelector('#dataPreview[open]');
    assert.equal(await page.locator('[data-action=upload],[data-action=both]').count(), 0);
    await page.click('[data-action=cancel]');
    mode = 'conflict';
    page.on('dialog', d => d.accept());
    await page.click('#previewSync');
    await page.click('[data-action=both]');
    await waitError('syncConflict');
    assert.equal(writes, 1);
    assert.deepEqual(await read(page), data);
});

test('WebDAV 上传期间本机发生修改时保留新数据并明确提示部分完成', async t => {
    const { ctx, page } = await profile(t);
    const server = { version: 2, data: await read(page), localIcons: {} };
    server.data.widgets = [{ id: 'n', categoryId: 'home', type: 'note', data: { content: 'remote' } }];
    await ctx.route(davURL, async route => {
        if (route.request().method() === 'GET')
            return route.fulfill({ json: server, headers: { ETag: '"rev"' } });
        await page.evaluate(() => Settings.change({ showSeconds: true }));
        return route.fulfill({ status: 204 });
    });
    await syncSettings(page);
    page.on('dialog', d => d.accept());
    await page.click('#previewSync');
    await page.click('[data-action=both]');
    await page.waitForFunction(
        () => document.querySelector('#syncStatus').textContent === I18N.t('syncPartial')
    );
    const local = await read(page);
    assert.equal(local.settings.showSeconds, true);
    assert.equal(local.widgets.length, 0);
});

/**
 * Popup Module - 扩展弹出窗口逻辑
 */

const POPUP_STORAGE_KEYS = ['settings', 'categories', 'shortcuts', 'widgets'];
const POPUP_LOCAL_KEYS = {
    settings: 'mytab_settings',
    categories: 'mytab_categories',
    shortcuts: 'mytab_shortcuts',
    widgets: 'mytab_widgets'
};

const popupHasChromeStorage = () => typeof chrome !== 'undefined' && !!chrome?.storage?.local;
const popupReadLocalJson = (key, fallbackValue) => JSON.parse(localStorage.getItem(key)) || fallbackValue;
// 界面文案：走 I18N，i18n.js 未加载时用中文兜底
const popupT = (key, fallback) => window.I18N ? I18N.t(key) : fallback;

document.addEventListener('DOMContentLoaded', async () => {
    const getEl = (id) => document.getElementById(id);
    // 获取存储数据
    const data = await getStorageData();

    // 按用户设置应用界面语言
    if (window.I18N) I18N.apply(data.settings?.language);

    // 更新统计
    const shortcutCount = (data.shortcuts?.length || 0) + (data.widgets?.length || 0);
    getEl('shortcutCount').textContent = shortcutCount;
    getEl('categoryCount').textContent = data.categories?.length || 0;

    // 壁纸名称
    const wp = data.settings?.customWallpaper || data.settings?.wallpaper || 'none';
    let wpName = popupT('popupWallpaperDefault', '默认');
    if (wp === 'none') {
        wpName = popupT('popupWallpaperNone', '无背景');
    } else if (wp.startsWith('linear-gradient')) {
        wpName = popupT('popupWallpaperGradient', '渐变背景');
    } else if (wp.startsWith('http')) {
        wpName = popupT('popupWallpaperCustom', '自定义');
    }
    getEl('currentWallpaper').textContent = wpName;

    // 填充分类选择器
    const categorySelector = getEl('categorySelector');
    const categories = data.categories || [];
    categorySelector.innerHTML = '';
    const placeholderOption = document.createElement('option');
    placeholderOption.value = '';
    placeholderOption.textContent = popupT('popupSelectCategory', '选择分类...');
    categorySelector.appendChild(placeholderOption);
    categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = cat.name;
        categorySelector.appendChild(option);
    });

    // 设置默认选中当前分类
    const currentCategory = data.currentCategory || (categories[0]?.id);
    if (currentCategory) {
        categorySelector.value = currentCategory;
    }

    // 添加当前网站按钮
    getEl('addWebsiteBtn').addEventListener('click', async () => {
        await addCurrentWebsite(categorySelector.value);
    });

    // 打开新标签页
    getEl('openNewTab').addEventListener('click', () => {
        chrome.tabs.create({});
        window.close();
    });
});

/**
 * 获取存储数据
 */
function getStorageData() {
    return new Promise((resolve) => {
        if (popupHasChromeStorage()) {
            chrome.storage.local.get(POPUP_STORAGE_KEYS, resolve);
        } else {
            resolve({
                settings: popupReadLocalJson(POPUP_LOCAL_KEYS.settings, {}),
                categories: popupReadLocalJson(POPUP_LOCAL_KEYS.categories, []),
                shortcuts: popupReadLocalJson(POPUP_LOCAL_KEYS.shortcuts, []),
                widgets: popupReadLocalJson(POPUP_LOCAL_KEYS.widgets, [])
            });
        }
    });
}

/**
 * 获取当前活动标签页
 */
function getCurrentTab() {
    return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            resolve(tabs[0]);
        });
    });
}

/**
 * 显示成功消息
 */
function showSuccessMessage() {
    const message = document.getElementById('successMessage');
    message.style.display = 'block';
    setTimeout(() => {
        message.style.display = 'none';
        window.close();
    }, 1000);
}

/**
 * 生成唯一ID
 */
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

/**
 * 计算分类内下一个排序号（与主页面 Shortcuts.getNextOrderForCategory 一致：
 * shortcuts + widgets 取 order 最大值 +1）
 */
function getNextOrderForCategory(shortcuts, widgets, categoryId) {
    const orders = [];
    shortcuts.forEach(s => {
        if (s.categoryId === categoryId && Number.isFinite(s.order)) orders.push(s.order);
    });
    widgets.forEach(w => {
        if (w.categoryId === categoryId && Number.isFinite(w.order)) orders.push(w.order);
    });
    if (!orders.length) return 0;
    return Math.max(...orders) + 1;
}

/**
 * 添加当前网站到选中的分类
 */
async function addCurrentWebsite(categoryId) {
    const saveShortcuts = (shortcuts) => {
        if (popupHasChromeStorage()) {
            return chrome.storage.local.set({ shortcuts });
        }
        localStorage.setItem(POPUP_LOCAL_KEYS.shortcuts, JSON.stringify(shortcuts));
        return Promise.resolve();
    };
    // 验证分类ID
    if (!categoryId) {
        alert(popupT('popupSelectCategoryFirst', '请先选择一个分类'));
        return;
    }

    // 获取当前标签页
    const tab = await getCurrentTab();
    if (!tab) {
        alert(popupT('popupNoTabInfo', '无法获取当前标签页信息'));
        return;
    }

    // 验证URL（跳过chrome://、edge://等内部页面）
    const url = tab.url;
    if (!url || url.startsWith('chrome://') || url.startsWith('edge://') || url.startsWith('about:')) {
        alert(popupT('popupCannotAddInternal', '无法添加浏览器内部页面'));
        return;
    }

    // 获取存储数据
    const data = await getStorageData();
    const shortcuts = data.shortcuts || [];
    const widgets = data.widgets || [];

    // 检查是否已存在
    const existing = shortcuts.find(s => s.url === url);
    if (existing) {
        alert(popupT('popupAlreadyExists', '该网站已存在于书签中'));
        return;
    }

    // 创建新快捷方式
    const newShortcut = {
        id: generateId(),
        name: tab.title || popupT('popupUntitled', '未命名'),
        url: url,
        icon: 'auto',
        iconCached: false,
        order: getNextOrderForCategory(shortcuts, widgets, categoryId),
        categoryId: categoryId
    };

    // 添加到数组
    shortcuts.push(newShortcut);

    // 保存到存储
    await saveShortcuts(shortcuts);

    // 显示成功消息
    showSuccessMessage();
}

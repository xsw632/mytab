/**
 * Popup Module - 扩展弹出窗口逻辑
 */

// 词典未加载时用中文兜底。
const popupT = (key, fallback) => (window.I18N ? I18N.t(key) : fallback);

document.addEventListener('DOMContentLoaded', async () => {
    const getEl = id => document.getElementById(id);
    if (globalThis.chrome?.runtime?.getManifest) {
        const version = getEl('extensionVersion');
        version.textContent = chrome.runtime.getManifest().version;
        version.closest('.version').hidden = false;
    }
    // 获取存储数据
    let data;
    try {
        data = await Storage.getAll();
    } catch (error) {
        console.error('MyTab data unavailable', error);
        alert(popupT('readDataFailed', '读取数据失败，请从设置中恢复备份。'));
        return;
    }

    // 按用户设置应用界面语言
    Theme.apply(data.settings);
    if (window.I18N) I18N.apply(data.settings?.language);

    // 更新统计
    const shortcutCount = (data.shortcuts?.length || 0) + (data.widgets?.length || 0);
    getEl('shortcutCount').textContent = shortcutCount;
    getEl('categoryCount').textContent = data.categories?.length || 0;

    // 壁纸名称
    const wp = data.settings.wallpaper;
    let wpName = popupT('popupWallpaperDefault', '默认');
    if (data.settings.customWallpaper) {
        wpName = popupT('popupWallpaperCustom', '自定义');
    } else if (wp === 'none') {
        wpName = popupT('popupWallpaperNone', '无背景');
    } else if (wp.startsWith('gradient')) {
        wpName = popupT('popupWallpaperGradient', '渐变背景');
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
        option.textContent = cat.isDefault ? popupT('currentCategoryHome', '首页') : cat.name;
        categorySelector.appendChild(option);
    });

    // 设置默认选中当前分类
    const currentCategory = data.currentCategory || categories[0]?.id;
    if (currentCategory) {
        categorySelector.value = currentCategory;
    }

    // 添加当前网站按钮
    const addBtn = getEl('addWebsiteBtn');
    addBtn.addEventListener('click', async () => {
        addBtn.disabled = true;
        try {
            if (!(await addCurrentWebsite(categorySelector.value))) addBtn.disabled = false;
        } catch (error) {
            console.error('MyTab save failed', error);
            addBtn.disabled = false;
            alert(I18N.t('saveDataFailed'));
        }
    });

    // 打开新标签页
    getEl('openNewTab').addEventListener('click', () => {
        if (!globalThis.chrome?.tabs) return;
        chrome.tabs.create({});
        window.close();
    });
});

/**
 * 获取当前活动标签页
 */
function getCurrentTab() {
    if (!globalThis.chrome?.tabs) return null;
    return chrome.tabs.query({ active: true, currentWindow: true }).then(tabs => tabs[0]);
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
 * 添加当前网站到选中的分类
 */
async function addCurrentWebsite(categoryId) {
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
    if (!url || !/^(https?|file):\/\//i.test(url)) {
        alert(popupT('popupCannotAddInternal', '无法添加浏览器内部页面'));
        return;
    }

    // 在写锁中复核分类和重复网址，避免与新标签页的编辑互相覆盖。
    const saved = await Storage.update(['shortcuts'], data => {
        if (!data.categories.some(c => c.id === categoryId)) throw new Error('Category unavailable');
        if (data.shortcuts.some(s => s.url === url)) return false;
        data.shortcuts.push({
            id: Storage.generateId(),
            name: tab.title?.trim() || popupT('popupUntitled', '未命名'),
            url,
            icon: 'auto',
            order: Storage.nextOrder(data, categoryId),
            categoryId,
        });
    });
    if (!saved) {
        alert(popupT('popupAlreadyExists', '该网站已存在于书签中'));
        return false;
    }
    showSuccessMessage();
    return true;
}

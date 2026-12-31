const js = require('@eslint/js');
const globals = require('globals');

// 扩展以普通脚本顺序加载。仅下列顶层对象由其他文件使用。
const sharedModules = [
    'SyncPanel',
    'WebDav',
    'BookmarkImport',
    'sameData',
    'BackupReminder',
    'DataPreview',
    'DataMerge',
    'Theme',
    'TodoManager',
    'Undo',
    'LocalSearch',
    'App',
    'Backup',
    'CalendarWidget',
    'Categories',
    'Dom',
    'EmojiPicker',
    'GridDrag',
    'I18N',
    'IconPicker',
    'IconService',
    'IconView',
    'ImageDB',
    'ItemEditor',
    'Items',
    'Log',
    'Modal',
    'NoteWidget',
    'Settings',
    'Shortcuts',
    'Storage',
    'TodoWidget',
    'WeatherService',
    'WeatherWidget',
    'WidgetCards',
];
const extensionGlobals = {
    ...globals.browser,
    ...globals.webextensions,
    ...Object.fromEntries(sharedModules.map(name => [name, 'readonly'])),
};

module.exports = [
    js.configs.recommended,
    {
        files: ['**/*.{js,mjs,cjs}'],
        rules: {
            'no-empty': ['error', { allowEmptyCatch: true }],
            'no-unused-vars': ['error', { caughtErrors: 'none' }],
            'no-cond-assign': ['error', 'always'],
        },
    },
    {
        files: ['js/**/*.js'],
        languageOptions: { sourceType: 'script', globals: extensionGlobals },
        rules: {
            // 允许在各自文件中定义上面的共享对象，仍检查同一脚本内的重复定义。
            'no-redeclare': ['error', { builtinGlobals: false }],
            'no-unused-vars': [
                'error',
                { caughtErrors: 'none', varsIgnorePattern: '^(' + sharedModules.join('|') + ')$' },
            ],
        },
    },
    {
        files: ['eslint.config.js', 'tests/**/*.cjs'],
        languageOptions: { sourceType: 'commonjs', globals: globals.node },
    },
    {
        files: ['scripts/**/*.mjs'],
        languageOptions: { sourceType: 'module', globals: globals.nodeBuiltin },
    },
    {
        // Playwright 传入 evaluate 的回调在扩展页内运行。
        files: ['tests/regression.test.cjs'],
        languageOptions: { globals: extensionGlobals },
    },
];

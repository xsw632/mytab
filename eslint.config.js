/**
 * ESLint 最小配置（PLAN.md 批次 4.1）
 * 只开基础正确性规则；各模块是通过 newtab.html 底部 script 标签
 * 顺序加载的全局对象字面量，无打包器，故 sourceType 为 script
 * 并把项目模块声明为共享全局。
 */
const globals = require('globals');
const sharedModules = [
    'App', 'Backup', 'CalendarWidget', 'Categories', 'Dom', 'EmojiPicker', 'GridDrag', 'I18N',
    'IconPicker', 'IconService', 'IconView', 'ImageDB', 'ItemEditor', 'Items', 'Log', 'Modal',
    'NoteWidget', 'Settings', 'Shortcuts', 'Storage', 'TodoWidget', 'WeatherService', 'WeatherWidget', 'WidgetCards'
];

module.exports = [
    {
        files: ['js/**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'script',
            globals: {
                ...globals.browser,
                ...globals.webextensions,
                ...Object.fromEntries(sharedModules.map(name => [name, 'readonly']))
            }
        },
        rules: {
            'no-undef': 'error',
            'no-unused-vars': ['warn', {
                args: 'none',
                caughtErrors: 'none',
                varsIgnorePattern: '^(' + sharedModules.join('|') + ')$'
            }]
        }
    }
];

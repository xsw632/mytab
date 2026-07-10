/**
 * ESLint 最小配置（PLAN.md 批次 4.1）
 * 只开基础正确性规则；各模块是通过 newtab.html 底部 script 标签
 * 顺序加载的全局对象字面量，无打包器，故 sourceType 为 script
 * 并把项目模块声明为共享全局。
 */
const globals = require('globals');

module.exports = [
    {
        files: ['js/**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'script',
            globals: {
                ...globals.browser,
                ...globals.webextensions,
                // 项目内跨文件引用的全局模块
                App: 'readonly',
                Storage: 'readonly',
                ImageDB: 'readonly',
                Categories: 'readonly',
                Shortcuts: 'readonly',
                Settings: 'readonly',
                I18N: 'readonly'
            }
        },
        rules: {
            'no-undef': 'error',
            'no-unused-vars': ['warn', {
                args: 'none',
                caughtErrors: 'none',
                // Storage/Settings 在定义文件内无自引用，实际由其他文件全局使用
                varsIgnorePattern: '^(Storage|Settings)$'
            }]
        }
    }
];

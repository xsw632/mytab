import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { unzipSync, zipSync } from 'fflate';

const root = realpathSync(resolve(import.meta.dirname, '..'));
const read = name => {
    const path = join(root, name);
    assert.equal(realpathSync(path), path, '发布文件不能是符号链接 ' + name);
    return readFileSync(path);
};
const json = name => JSON.parse(read(name).toString('utf8'));
const manifest = json('manifest.json');
const { version } = manifest;
assert.match(version, /^\d+(\.\d+){0,3}$/);
const lock = json('package-lock.json');
for (const meta of [json('package.json'), lock, lock.packages['']]) {
    assert.equal(meta.version, version, '请先同步 manifest.json、package.json 和锁文件的版本');
}
const archive = join(root, 'dist', 'mytab-' + version + '.zip');

// 只允许入口实际引用的脚本和样式。动态资源按用途限定目录、文件名及扩展名。
function collectFiles() {
    const files = new Set(['manifest.json', 'LICENSE']);
    for (const page of [manifest.chrome_url_overrides.newtab, manifest.action.default_popup]) {
        assert.match(page, /^[\w-]+\.html$/);
        files.add(page);
        const html = read(page).toString('utf8');
        const links = html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["']/gi);
        for (const [, name] of links) {
            assert.match(name, /^(?:js\/(?:[\w-]+\/)*[\w-]+\.js|css\/[\w-]+\.css)$/);
            files.add(name);
        }
    }
    for (const icons of [manifest.icons, manifest.action.default_icon]) {
        for (const icon of Object.values(icons)) {
            assert.match(icon, /^images\/icon\d+\.png$/);
            files.add(icon);
        }
    }
    for (const locale of readdirSync(join(root, '_locales'))) {
        if (/^[a-z]{2}(?:_[A-Z]{2})?$/.test(locale)) files.add('_locales/' + locale + '/messages.json');
    }
    assert.ok(files.has('_locales/' + manifest.default_locale + '/messages.json'), '缺少默认语言');
    for (const name of readdirSync(join(root, 'images/builtin'))) {
        if (/^[a-z0-9-]+\.svg$/.test(name)) files.add('images/builtin/' + name);
    }
    files.add('fonts/inter-latin-var.woff2');
    return Object.fromEntries([...files].sort().map(name => [name, read(name)]));
}

function build(files) {
    // 固定条目顺序和修改时间，同一份源码可重复打包。
    const bytes = zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
    mkdirSync(dirname(archive), { recursive: true });
    writeFileSync(archive, bytes);
    console.log(
        '已生成',
        relative(root, archive),
        Object.keys(files).length,
        '个文件，',
        bytes.length,
        '字节'
    );
}

function testPackage(files) {
    const entries = unzipSync(readFileSync(archive));
    // 校验名单及内容后只使用本地清单的相对路径解压，避免错测旧包或漏带资源。
    assert.deepEqual(Object.keys(entries).sort(), Object.keys(files), '压缩包文件清单不匹配');
    for (const [name, source] of Object.entries(files)) {
        assert.ok(source.equals(entries[name]), '压缩包内容与源码不一致 ' + name);
    }
    const temp = realpathSync(tmpdir());
    const extension = mkdtempSync(join(temp, 'mytab-package-'));
    try {
        for (const name of Object.keys(files)) {
            const target = join(extension, name);
            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, entries[name]);
        }
        console.log(
            '正在对解压后的扩展运行浏览器回归',
            relative(root, archive),
            process.env.MYTAB_BROWSER || 'chromium'
        );
        execFileSync(process.execPath, ['--test', 'tests/regression.test.cjs'], {
            cwd: root,
            env: { ...process.env, MYTAB_EXTENSION_ROOT: extension },
            stdio: 'inherit',
            windowsHide: true,
        });
    } finally {
        assert.equal(dirname(realpathSync(extension)), temp);
        rmSync(extension, { recursive: true, force: true, maxRetries: 3 });
    }
}

if (process.argv[2] === '--test') testPackage(collectFiles());
else build(collectFiles());

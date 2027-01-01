import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveHeader } from '@hagicode/hagilight-core/header';
import { resolveLanguages } from '@hagicode/hagilight-core/language';
import { nextThemeMode, parseThemeMode, themeBootScript } from '@hagicode/hagilight-core/theme';

const root = fileURLToPath(new URL('../', import.meta.url));

test('the default navigation is the localized header links plus extraLinks.header', () => {
  const header = resolveHeader('zh-CN', {
    links: { extraLinks: { header: [{ id: 'videos', href: '/videos/', label: '视频' }] } },
  });
  assert.deepEqual(header.nav.map((link) => link.id), ['home', 'blog', 'support', 'videos']);
  assert.equal(header.labels.menu, '菜单');
});

test('nav replaces the default links, and an empty list removes them', () => {
  const nav = [{ href: { 'en-US': '/a/', 'zh-CN': '/zh/a/' }, label: 'A' }];
  assert.deepEqual(resolveHeader('zh-CN', { nav }).nav.map((link) => link.href), ['/zh/a/']);
  assert.deepEqual(resolveHeader('en-US', { nav: [] }).nav, []);
});

test('current follows the page URL, and currentHref wins', () => {
  const nav = [{ href: '/', label: 'Home' }, { href: '/docs/', label: 'Docs' }, { href: 'https://other.test/docs/', label: 'Other' }];
  const current = (options) => resolveHeader('en-US', { nav, ...options }).nav.map((link) => link.current);
  assert.deepEqual(current({ currentUrl: 'https://site.test/docs' }), [false, true, false]);
  assert.deepEqual(current({ currentUrl: 'https://site.test/index.html' }), [true, false, false]);
  assert.deepEqual(current({ currentUrl: 'https://site.test/docs/x/', currentHref: '/docs/' }), [false, true, false]);
});

test('brand fields localize, and a missing logo gets a placeholder', () => {
  assert.deepEqual([resolveHeader('en-US').brand.name, resolveHeader('en-US').brand.placeholder], ['HagiCode', 'H']);
  const brand = resolveHeader('zh-CN', { brand: { name: { 'zh-CN': '画廊' }, logo: '/l.png' } }).brand;
  assert.deepEqual([brand.name, brand.logo, brand.placeholder], ['画廊', '/l.png', undefined]);
  assert.equal(resolveHeader('en-US', { brand: { logo: false } }).brand.placeholder, undefined);
});

test('the HagiCode buttons are built in, tagged by siteId, and can be turned off', () => {
  const { actions } = resolveHeader('en-US', { links: { siteId: 'gallery' } });
  assert.deepEqual(actions.map((link) => [link.id, link.primary]), [['downloadClient', true], ['productDocs', false]]);
  assert.match(actions[0].href, /utm_source=gallery&utm_medium=header/u);
  assert.deepEqual(resolveHeader('en-US', { hagicode: false }).actions, []);
  assert.equal(resolveHeader('en-US', { hagicode: false }).github, undefined);
  assert.equal(resolveHeader('en-US', { github: false }).github, undefined);
  assert.equal(resolveHeader('en-US', { links: { overrides: { github: { href: 'https://github.com/o/r' } } } }).github.href, 'https://github.com/o/r');
  const removed = resolveHeader('en-US', { links: { removeLinks: { quick: ['productDocs'] } } }).actions;
  assert.deepEqual(removed.map((link) => link.id), ['downloadClient']);
});

test('languages get their own names and at most one is current', () => {
  const items = resolveLanguages(['en-US', 'zh-CN', 'zh-Hant'], 'zh-Hant');
  assert.deepEqual(items.map((item) => [item.label, item.current]), [['English', false], ['简体中文', false], ['繁體中文', true]]);
  assert.equal(resolveLanguages(['en', 'nl-NL'], 'en').filter((item) => item.current).length, 1);
});

test('theme modes parse Starlight values, cycle, and boot before paint', () => {
  assert.deepEqual(['', 'auto', 'dark', 'x', null].map(parseThemeMode), ['system', 'system', 'dark', undefined, undefined]);
  assert.equal(nextThemeMode('dark', ['light', 'dark', 'system']), 'system');
  const root = { dataset: {}, style: {}, classList: { toggle: (_name, on) => { root.dark = on; } } };
  const run = (stored) => new Function('localStorage', 'matchMedia', 'document', themeBootScript({ storageKey: 'k', defaultMode: 'system' }))(
    { getItem: () => stored }, () => ({ matches: true }), { documentElement: root });
  run('light');
  assert.deepEqual([root.dataset.theme, root.dark], ['light', false]);
  run(null);
  assert.deepEqual([root.dataset.theme, root.dark], ['dark', true]);
});

test('the Astro wrapper renders nav, languages, theme button and slots', () => {
  const dir = join(root, 'node_modules/.hagilight-variants/header');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'src/pages'), { recursive: true });
  writeFileSync(join(dir, 'astro.config.mjs'), "import { defineConfig } from 'astro/config';\nexport default defineConfig({ site: 'https://site.test' });\n");
  writeFileSync(join(dir, 'src/pages/index.astro'), `---
import Header from '@hagicode/hagilight/Header';
const languages = [{ lang: 'en-US', href: '/' }, 'zh-CN'];
---
<html lang="en-US"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Header</title></head>
<body style="margin:0;font-family:system-ui">
  <Header locale="en-US" brand={{ name: 'Fixture' }} languages={languages} languageStorageKey="lang" themeToggle={{ modes: ['light', 'dark', 'system'] }} nav={[{ href: '/', label: 'Home' }, { href: '/docs/', label: 'Docs' }]}>
    <a slot="end" href="/get/">Get</a>
  </Header>
</body></html>
`);
  const build = () => execFileSync(process.execPath, [join(root, 'node_modules/astro/bin/astro.mjs'), 'build', '--root', dir], {
    cwd: root, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }, stdio: 'pipe', timeout: 600000, killSignal: 'SIGKILL',
  });
  build();
  const html = readFileSync(join(dir, 'dist/index.html'), 'utf8');
  assert.match(html, />Fixture</u);
  assert.match(html, /href="\/"[^>]*aria-current="page"/u);
  assert.match(html, /<button[^>]*data-lang="zh-CN"/u);
  assert.match(html, /data-i18n="[^"]*下载 HagiCode/u);
  assert.match(html, /hagilight-header__placeholder[^>]*>F</u);
  assert.match(html, /aria-current="true"[^>]*>English</u);
  assert.match(html, /hagilight-header__theme/u);
  assert.match(html, />Get</u);

  // A site's own brand slot replaces the default through the wrapper.
  writeFileSync(join(dir, 'src/pages/brand.astro'), `---
import Header from '@hagicode/hagilight/Header';
---
<Header><a slot="brand" href="/">Own brand</a></Header>
`);
  build();
  const own = readFileSync(join(dir, 'dist/brand/index.html'), 'utf8');
  assert.match(own, />Own brand</u);
  assert.doesNotMatch(own, /hagilight-header__title/u);
  assert.match(own, /class="hagilight-header__hagicode"/u);
});

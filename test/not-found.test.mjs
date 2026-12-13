import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { hagilight } from '@hagicode/hagilight/integration';
import {
  NOT_FOUND_DEFAULT_DESTINATION,
  NOT_FOUND_DEFAULT_SECONDS,
  NOT_FOUND_LANGUAGES,
  formatNotFoundCountdown,
  getNotFoundCopy,
  getNotFoundHomeHref,
  isSafeDestination,
  resolveNotFoundLanguage,
  resolveNotFoundRedirect,
  resolveRequestLocale,
} from '@hagicode/hagilight-core/not-found';

test('the default redirect forwards to the HagiCode index after 5 seconds', () => {
  assert.deepEqual(resolveNotFoundRedirect(undefined), {
    enabled: true,
    destination: 'https://index.hagicode.com/',
    seconds: 5,
  });
  assert.equal(NOT_FOUND_DEFAULT_DESTINATION, 'https://index.hagicode.com/');
  assert.equal(NOT_FOUND_DEFAULT_SECONDS, 5);
  assert.equal(resolveNotFoundRedirect(false).enabled, false);
  assert.deepEqual(resolveNotFoundRedirect({ seconds: 10, destination: '/start/' }), {
    enabled: true,
    destination: '/start/',
    seconds: 10,
  });
});

test('redirect options reject unsafe or malformed values and name the option', () => {
  for (const destination of ['javascript:alert(1)', 'data:text/html,x', '//evil.test', '/\\evil.test', 'index', '', 5]) {
    assert.throws(() => resolveNotFoundRedirect({ destination }, 'notFound.redirect'), /notFound\.redirect\.destination/u, String(destination));
  }
  for (const seconds of [0, -1, 61, 1.5, '5', Number.NaN]) {
    assert.throws(() => resolveNotFoundRedirect({ seconds }), /seconds must be a whole number from 1 to 60/u, String(seconds));
  }
  assert.throws(() => resolveNotFoundRedirect({ enabled: 'yes' }), /enabled must be a boolean/u);
  assert.throws(() => resolveNotFoundRedirect('on'), /boolean or an options object/u);
  assert.throws(() => resolveNotFoundRedirect([]), /boolean or an options object/u);
  assert.equal(isSafeDestination('https://index.hagicode.com/'), true);
  assert.equal(isSafeDestination('/docs/'), true);
});

test('languages and locale segments resolve to the catalog', () => {
  assert.deepEqual([...NOT_FOUND_LANGUAGES].sort(), ['de', 'en', 'es', 'fr', 'ja', 'ko', 'pt', 'ru', 'zh-cn', 'zh-hant']);
  assert.equal(resolveNotFoundLanguage('zh-CN'), 'zh-cn');
  assert.equal(resolveNotFoundLanguage('zh_TW'), 'zh-hant');
  assert.equal(resolveNotFoundLanguage('zh-Hant-HK'), 'zh-hant');
  assert.equal(resolveNotFoundLanguage('pt-BR'), 'pt');
  assert.equal(resolveNotFoundLanguage('en-US'), 'en');
  assert.equal(resolveNotFoundLanguage('xx'), undefined);
  assert.equal(resolveNotFoundLanguage(undefined), undefined);
  assert.equal(getNotFoundCopy('xx').heading, 'Page not found');
  for (const key of NOT_FOUND_LANGUAGES) {
    const copy = getNotFoundCopy(key);
    assert.match(copy.title, /^404/u, `${key} title must start with 404 so llms.txt skips it`);
    assert.ok(copy.countdown.includes('{seconds}'), `${key} countdown keeps its placeholder`);
    for (const value of Object.values(copy)) assert.ok(value.trim(), `${key} has no empty copy`);
  }
  assert.equal(formatNotFoundCountdown(getNotFoundCopy('en').countdown, 3), 'Taking you to the HagiCode index in 3 s.');
});

test('a locale segment is read after the base path and nothing else counts', () => {
  assert.deepEqual(resolveRequestLocale('/zh-CN/missing'), { language: 'zh-cn', segment: 'zh-CN' });
  assert.deepEqual(resolveRequestLocale('/docs/de/missing', '/docs/'), { language: 'de', segment: 'de' });
  assert.equal(resolveRequestLocale('/de-facto/x'), undefined);
  assert.equal(resolveRequestLocale('/xx/x'), undefined);
  assert.equal(resolveRequestLocale('/%E0%A4%A/x'), undefined);
  assert.equal(resolveRequestLocale('/'), undefined);
  assert.equal(resolveRequestLocale('/elsewhere/de/x', '/docs/'), undefined);
  assert.equal(getNotFoundHomeHref('/'), '/');
  assert.equal(getNotFoundHomeHref('/docs/'), '/docs/');
  assert.equal(getNotFoundHomeHref('/docs', { language: 'zh-cn', segment: 'zh-CN' }), '/docs/zh-CN/');
});

function runSetup({ notFound, integrations = [], pages = [], publicFiles = [], enabled = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hagilight-notfound-'));
  const srcDir = join(root, 'src');
  const pageRoot = join(srcDir, 'pages');
  const publicDir = join(root, 'public');
  mkdirSync(pageRoot, { recursive: true });
  mkdirSync(publicDir, { recursive: true });
  for (const name of pages) writeFileSync(join(pageRoot, name), '');
  for (const name of publicFiles) writeFileSync(join(publicDir, name), '');
  const routes = [];
  const updated = [];
  hagilight({ enabled, rss: false, notFound }).hooks['astro:config:setup']({
    command: 'build',
    config: {
      root: pathToFileURL(`${root}/`),
      site: 'https://example.test',
      integrations,
      srcDir: pathToFileURL(`${srcDir}/`),
      publicDir: pathToFileURL(`${publicDir}/`),
      markdown: { processor: { name: 'satteri', options: { hastPlugins: [] } } },
    },
    logger: { warn() {} },
    injectRoute: (route) => routes.push(route),
    injectScript() {},
    addMiddleware() {},
    updateConfig: (config) => updated.push(config),
  });
  return { root, routes, updated };
}

const notFoundRoutes = (routes) => routes.filter(({ pattern }) => pattern === '/404');

function loadVirtual(updated) {
  const plugin = updated.flatMap((entry) => entry.vite?.plugins ?? []).find(({ name }) => name === '@hagicode/hagilight:not-found');
  assert.ok(plugin, 'the not-found options plugin is registered');
  const id = plugin.resolveId('virtual:hagilight/not-found');
  assert.ok(id);
  return JSON.parse(plugin.load(id).replace(/^export default /u, '').replace(/;$/u, ''));
}

test('hagilight() injects a prerendered /404 by default, even when sitemap and robots are off', (t) => {
  for (const options of [{}, { enabled: false }]) {
    const result = runSetup(options);
    t.after(() => rmSync(result.root, { recursive: true, force: true }));
    const routes = notFoundRoutes(result.routes);
    assert.equal(routes.length, 1);
    assert.equal(routes[0].prerender, true);
    assert.match(routes[0].entrypoint, /[\\/]NotFound\.astro$/u);
    assert.deepEqual(loadVirtual(result.updated), { enabled: true, destination: 'https://index.hagicode.com/', seconds: 5 });
  }
});

test('notFound options set the destination and countdown, or turn the page off', (t) => {
  const custom = runSetup({ notFound: { redirect: { destination: 'https://example.test/hub/', seconds: 8 } } });
  t.after(() => rmSync(custom.root, { recursive: true, force: true }));
  assert.deepEqual(loadVirtual(custom.updated), { enabled: true, destination: 'https://example.test/hub/', seconds: 8 });

  const noRedirect = runSetup({ notFound: { redirect: false } });
  t.after(() => rmSync(noRedirect.root, { recursive: true, force: true }));
  assert.equal(notFoundRoutes(noRedirect.routes).length, 1);
  assert.equal(loadVirtual(noRedirect.updated).enabled, false);

  for (const notFound of [false, { enabled: false }]) {
    const off = runSetup({ notFound });
    t.after(() => rmSync(off.root, { recursive: true, force: true }));
    assert.equal(notFoundRoutes(off.routes).length, 0);
  }
  assert.throws(() => runSetup({ notFound: 'yes' }), /notFound option must be a boolean or an options object/u);
  assert.throws(() => runSetup({ notFound: { enabled: 1 } }), /notFound\.enabled must be a boolean/u);
  assert.throws(() => runSetup({ notFound: { redirect: { seconds: 0 } } }), /notFound\.redirect\.seconds/u);
});

test('a site-owned 404 or a Starlight site keeps its own page', (t) => {
  const owners = [
    runSetup({ pages: ['404.astro'] }),
    runSetup({ pages: ['404.md'] }),
    runSetup({ publicFiles: ['404.html'] }),
    runSetup({ integrations: [{ name: '@astrojs/starlight' }] }),
  ];
  for (const result of owners) {
    t.after(() => rmSync(result.root, { recursive: true, force: true }));
    assert.equal(notFoundRoutes(result.routes).length, 0);
  }
});

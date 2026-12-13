import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { hagilightDocusaurus } = await import(new URL('../packages/docusaurus/dist/index.js', import.meta.url).href);
const { resolveOptions } = await import(new URL('../packages/docusaurus/dist/options.js', import.meta.url).href);

test('the 404 redirect page is on by default and forwards to the HagiCode index after 5 seconds', () => {
  assert.deepEqual(resolveOptions(undefined).notFound, {
    enabled: true,
    destination: 'https://index.hagicode.com/',
    seconds: 5,
  });
  assert.deepEqual(resolveOptions({ notFound: true }).notFound, resolveOptions(undefined).notFound);
});

test('notFound options set the destination and countdown or keep the Docusaurus 404', () => {
  assert.deepEqual(resolveOptions({ notFound: { redirect: { destination: 'https://example.com/hub/', seconds: 12 } } }).notFound, {
    enabled: true,
    destination: 'https://example.com/hub/',
    seconds: 12,
  });
  for (const notFound of [false, { enabled: false }, { redirect: false }, { redirect: { enabled: false } }]) {
    assert.equal(resolveOptions({ notFound }).notFound.enabled, false, JSON.stringify(notFound));
  }
});

test('notFound rejects malformed values and names the option', () => {
  assert.throws(() => resolveOptions({ notFound: 'yes' }), /option "notFound" must be an object/u);
  assert.throws(() => resolveOptions({ notFound: { enabled: 'no' } }), /notFound\.enabled" must be a boolean|notFound\.enabled must be a boolean/u);
  assert.throws(() => resolveOptions({ notFound: { redirect: { seconds: 0 } } }), /notFound\.redirect\.seconds/u);
  assert.throws(() => resolveOptions({ notFound: { redirect: { destination: 'javascript:alert(1)' } } }), /notFound\.redirect\.destination/u);
});

test('the theme directory carries the 404 page, so the plugin exposes it even with every other feature off', () => {
  const context = {
    siteDir: fileURLToPath(new URL('.', import.meta.url)),
    siteConfig: { title: 'HagiCode', url: 'https://example.com', themeConfig: {} },
    i18n: {
      defaultLocale: 'en',
      locales: ['en'],
      currentLocale: 'en',
      path: 'i18n',
      localeConfigs: { en: { label: 'English', htmlLang: 'en', direction: 'ltr' } },
    },
    baseUrl: '/',
  };
  const off = { footer: { enabled: false }, seo: { enabled: false }, analytics: { posthog: { enabled: false } } };
  assert.match(hagilightDocusaurus(off)(context).getThemePath(), /dist[\\/]theme$/u);
  assert.equal(hagilightDocusaurus({ ...off, notFound: false })(context).getThemePath, undefined);
});

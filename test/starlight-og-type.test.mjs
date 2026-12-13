import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyOgTypeToHead, hasOgTypeEntry, isOgTypeEntry, SPLASH_OG_TYPE } from '../packages/starlight/dist/og-type.js';
import { runStarlightSetup } from './support/starlight-generated.mjs';

const starlightDefault = (value = 'article') => ({ tag: 'meta', attrs: { property: 'og:type', content: value } });
const title = { tag: 'meta', attrs: { property: 'og:title', content: 'Home' } };

test('Starlight 0.42.4 writes og:type as article on every page, which is the default this rule starts from', () => {
  const starlightHead = readFileSync(
    new URL('../packages/starlight/node_modules/@astrojs/starlight/dist/utils/head.js', import.meta.url),
    'utf8',
  );
  assert.match(starlightHead, /property: "og:type",\s*content: "article"/u);
});

test('a splash page without a site or frontmatter og:type becomes website and keeps its other tags', () => {
  const head = applyOgTypeToHead([title, starlightDefault()], { splash: true, consumerOgType: false });
  assert.deepEqual(head, [title, { tag: 'meta', attrs: { property: 'og:type', content: SPLASH_OG_TYPE } }]);
  assert.equal(SPLASH_OG_TYPE, 'website');
});

test('a regular page keeps article, and so does a page with no og:type at all', () => {
  const article = [title, starlightDefault()];
  assert.deepEqual(applyOgTypeToHead(article, { splash: false, consumerOgType: false }), article);
  assert.deepEqual(applyOgTypeToHead([title], { splash: true, consumerOgType: false }), [title]);
});

test('a site-supplied og:type wins on a splash page, and only one og:type tag remains', () => {
  const siteEntry = { tag: 'meta', attrs: { name: 'og:type', content: 'profile' } };
  const head = applyOgTypeToHead([title, starlightDefault(), siteEntry], { splash: true, consumerOgType: true });
  assert.deepEqual(head, [title, siteEntry]);
});

test('a frontmatter og:type wins over the default and over the splash rule, keeping only the last entry', () => {
  const frontmatter = [{ tag: 'meta', attrs: { property: 'og:type', content: 'book' } }];
  const head = applyOgTypeToHead([starlightDefault(), frontmatter[0]], {
    splash: true,
    consumerOgType: false,
    frontmatterHead: frontmatter,
  });
  assert.deepEqual(head, [frontmatter[0]]);
});

test('og:type is recognised under property and name, and other meta tags are never treated as og:type', () => {
  assert.equal(isOgTypeEntry({ tag: 'meta', attrs: { property: 'og:type' } }), true);
  assert.equal(isOgTypeEntry({ tag: 'meta', attrs: { name: 'og:type' } }), true);
  assert.equal(isOgTypeEntry({ tag: 'link', attrs: { property: 'og:type' } }), false);
  assert.equal(isOgTypeEntry({ tag: 'meta', attrs: { property: 'og:title' } }), false);
  assert.equal(isOgTypeEntry(undefined), false);
  assert.equal(hasOgTypeEntry(undefined), false);
  assert.equal(hasOgTypeEntry([title]), false);
  assert.equal(hasOgTypeEntry([{ tag: 'meta', attrs: { name: 'og:type', content: 'x' } }]), true);
});

test('the input head is not mutated by the rule', () => {
  const input = [starlightDefault()];
  applyOgTypeToHead(input, { splash: true, consumerOgType: false });
  assert.equal(input[0].attrs.content, 'article');
});

test('the plugin registers the route middleware through addRouteMiddleware, not a direct routeMiddleware write', () => {
  const generated = runStarlightSetup({});
  assert.equal(generated.middleware.length, 1);
  assert.match(generated.middleware[0].entrypoint, /dist[\\/]route-middleware\.js$/u);
});

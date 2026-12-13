import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import hagilight from '@hagicode/hagilight-starlight';
import { parseExtensions, resolveExtensionPath, isPathLike, EXTENSION_KEYS } from '../packages/starlight/dist/extensions.js';
import { generatedSources, PROJECT_ROOT, PROJECT_ROOT_URL, runStarlightSetup } from './support/starlight-generated.mjs';

const FIXTURES = './test/fixtures/starlight-extensions';
const DISABLED_ANALYTICS = {
  seo: { enabled: false },
  analytics: { googleAnalytics: { enabled: false }, fiftyOneLa: { enabled: false }, posthog: { enabled: false } },
};
const ALL_SIX = {
  head: `${FIXTURES}/Head.astro`,
  headerEnd: `${FIXTURES}/HeaderEnd.astro`,
  footerBefore: `${FIXTURES}/FooterBefore.astro`,
  footerAfter: `${FIXTURES}/FooterAfter.astro`,
  articleBefore: `${FIXTURES}/ArticleBefore.astro`,
  articleAfter: `${FIXTURES}/ArticleAfter.astro`,
};

function sourcesWith(extensions, options = {}) {
  return generatedSources({ ...options, extensions }).sources;
}

test('the six supported keys are fixed and documented in the error for an unknown key', () => {
  assert.deepEqual([...EXTENSION_KEYS], ['head', 'headerEnd', 'footerBefore', 'footerAfter', 'articleBefore', 'articleAfter']);
  assert.throws(
    () => parseExtensions({ sidebar: './x.astro' }),
    /unknown key "sidebar"\. Supported keys: head, headerEnd, footerBefore, footerAfter, articleBefore, articleAfter\./,
  );
});

test('extensions must be an object and every value a non-empty string that names the key', () => {
  assert.deepEqual(parseExtensions(undefined), {});
  assert.deepEqual(parseExtensions({}), {});
  for (const value of [null, 'head', ['head'], 3]) {
    assert.throws(() => parseExtensions(value), /extensions options must be an object/);
  }
  assert.throws(() => parseExtensions({ footerAfter: 3 }), /extensions\.footerAfter must be a non-empty string/);
  assert.throws(() => parseExtensions({ footerAfter: '   ' }), /extensions\.footerAfter must be a non-empty string/);
  assert.deepEqual(parseExtensions({ footerAfter: '  ./x.astro  ' }), { footerAfter: './x.astro' });
});

test('path-like values are relative, absolute or dot-prefixed; anything else is a module specifier', () => {
  assert.equal(isPathLike('./src/components/FooterNote.astro'), true);
  assert.equal(isPathLike('../shared/Head.astro'), true);
  assert.equal(isPathLike(fileURLToPath(new URL('../test/fixtures/starlight-extensions/Head.astro', import.meta.url))), true);
  assert.equal(isPathLike('@acme/site/FooterNote.astro'), false);
  assert.equal(isPathLike('acme-site/Head.astro'), false);
});

test('a relative path resolves against the project root and must exist, naming the key and the resolved path', () => {
  const resolved = resolveExtensionPath('footerAfter', `${FIXTURES}/FooterAfter.astro`, PROJECT_ROOT_URL);
  assert.equal(resolved, fileURLToPath(new URL(`${FIXTURES.slice(2)}/FooterAfter.astro`, PROJECT_ROOT_URL)));
  assert.throws(
    () => resolveExtensionPath('footerAfter', './missing/Nothing.astro', PROJECT_ROOT_URL),
    /extensions\.footerAfter points to a file that does not exist: .*missing[\\/]Nothing\.astro/,
  );
});

test('an absolute path resolves to itself and a missing absolute file fails the same way', () => {
  const absolute = fileURLToPath(new URL('../test/fixtures/starlight-extensions/HeaderEnd.astro', import.meta.url));
  assert.equal(resolveExtensionPath('headerEnd', absolute, PROJECT_ROOT_URL), absolute);
  assert.throws(
    () => resolveExtensionPath('headerEnd', '/definitely/not/here/Header.astro', PROJECT_ROOT_URL),
    /extensions\.headerEnd points to a file that does not exist: \/definitely\/not\/here\/Header\.astro/,
  );
});

test('a module specifier is passed through unchanged and imported by name in the generated source', () => {
  const sources = sourcesWith({ footerAfter: '@acme/site/FooterNote.astro' });
  assert.match(sources.Footer, /import ExtFooterAfter from "@acme\/site\/FooterNote\.astro";/);
});

test('an unknown extension key fails at the plugin option level, before any file is read', () => {
  assert.throws(() => hagilight({ extensions: { sidebar: './x.astro' } }), /unknown key "sidebar"/);
});

test('each of the six extensions renders where it is documented', () => {
  const sources = sourcesWith(ALL_SIX, DISABLED_ANALYTICS);

  // Head: the extension is the last element, after the SEO or DefaultHead and analytics output.
  assert.match(sources.Head, /import ExtHead from "<ROOT>\/\/?test\/fixtures\/starlight-extensions\/Head\.astro";/u);
  assert.match(sources.Head, /\n<ExtHead \/>\n$/u, sources.Head);

  assert.match(sources.Header, /<Header links=\{options\.links\}>\n {2}<Fragment slot="end"><ExtHeaderEnd \/><\/Fragment>\n<\/Header>/u);

  const footer = sources.Footer;
  assert.ok(footer.indexOf('<ExtFooterBefore />') < footer.indexOf('<Footer'), 'footerBefore precedes <Footer');
  assert.ok(footer.indexOf('/>\n<ExtFooterAfter />') > footer.indexOf('<Footer'), 'footerAfter follows <Footer');

  const article = sources.MarkdownContent;
  assert.match(article, /<MarkdownContent[\s\S]*>\s*<ExtArticleBefore slot="before" \/><slot \/><ExtArticleAfter slot="after" \/><\/MarkdownContent>/u);
});

test('article extensions sit between the AI author notice, the body and the translation notice, in the MarkdownContent component', () => {
  const rendered = readFileSync(new URL('../packages/starlight/MarkdownContent.astro', import.meta.url), 'utf8');
  const author = rendered.indexOf('kind="author"');
  const before = rendered.indexOf('<slot name="before" />');
  const body = rendered.indexOf('<DefaultMarkdownContent><slot /></DefaultMarkdownContent>');
  const after = rendered.indexOf('<slot name="after" />');
  const translation = rendered.indexOf('kind="translation"');
  const promotion = rendered.indexOf('<ArticlePromotion');
  assert.ok(author < before && before < body && body < after && after < translation && translation < promotion);
});

test('footerBefore and footerAfter render around the footer, before the promotion banner and analytics', () => {
  const footer = sourcesWith({ footerBefore: `${FIXTURES}/FooterBefore.astro`, footerAfter: `${FIXTURES}/FooterAfter.astro` }).Footer;
  const order = ['<ExtFooterBefore />', '<Footer', '<ExtFooterAfter />', '<PromotoBanner'].map((text) => footer.indexOf(text));
  assert.ok(order.every((index) => index >= 0), footer);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('headerEnd fails with an error naming the key and header.enabled when the header is disabled', () => {
  assert.throws(
    () => hagilight({ header: { enabled: false }, extensions: { headerEnd: `${FIXTURES}/HeaderEnd.astro` } }),
    /extensions\.headerEnd.*header\.enabled/s,
  );
});

test('article extensions fail with an error naming the key and contentComponents.markdownContent when it is disabled', () => {
  assert.throws(
    () => hagilight({ contentComponents: { markdownContent: false }, extensions: { articleBefore: `${FIXTURES}/ArticleBefore.astro` } }),
    /extensions\.articleBefore.*contentComponents\.markdownContent/s,
  );
  assert.throws(
    () => hagilight({ contentComponents: { markdownContent: false }, extensions: { articleAfter: `${FIXTURES}/ArticleAfter.astro` } }),
    /extensions\.articleAfter.*contentComponents\.markdownContent/s,
  );
});

test('a head extension creates the Head component on its own, with Starlight DefaultHead and the extension', () => {
  const generated = runStarlightSetup({ ...DISABLED_ANALYTICS, extensions: { head: `${FIXTURES}/Head.astro` } });
  assert.match(generated.components.Head, /^virtual:hagilight-starlight\/.+\/Head\.astro$/);
  const head = generatedSources({ ...DISABLED_ANALYTICS, extensions: { head: `${FIXTURES}/Head.astro` } }).sources.Head;
  assert.match(head, /import DefaultHead from '@astrojs\/starlight\/components\/Head\.astro';/);
  assert.match(head, /<ExtHead \/>/);
});

test('a site-owned Head conflicts with extensions.head and the error says so', () => {
  assert.throws(
    () => runStarlightSetup({ ...DISABLED_ANALYTICS, extensions: { head: `${FIXTURES}/Head.astro` } }, { config: { components: { Head: './Head.astro' } } }),
    /extensions\.head cannot be used with a site-owned Head/,
  );
});

test('with no extensions and the lightbox on, no extension import or slot is generated', () => {
  const { sources } = generatedSources({});
  for (const text of Object.values(sources)) {
    assert.doesNotMatch(text, /Ext[A-Z][A-Za-z]+/u);
    assert.doesNotMatch(text, /slot="(before|after|end)"/u);
  }
});

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { generatedSources } from './support/starlight-generated.mjs';

/*
 * Snapshot of the plugin-owned component sources (Head, Header, Footer, MarkdownContent) for the default
 * configuration and for the configuration that uses every extension. Paths are normalized, so the fixture is
 * the same on any checkout. Regenerate with HAGILIGHT_UPDATE_SNAPSHOTS=1 after a deliberate change to generated output.
 */
const FIXTURE = new URL('./fixtures/starlight-generated-sources.json', import.meta.url);
const FIXTURES = './test/fixtures/starlight-extensions';
const NO_ANALYTICS = {
  seo: { enabled: false },
  analytics: { googleAnalytics: { enabled: false }, fiftyOneLa: { enabled: false }, posthog: { enabled: false } },
};

const cases = {
  default: generatedSources({ ...NO_ANALYTICS }).sources,
  lightboxOff: generatedSources({ ...NO_ANALYTICS, imageLightbox: { enabled: false } }).sources,
  allExtensions: generatedSources({
    ...NO_ANALYTICS,
    extensions: {
      head: `${FIXTURES}/Head.astro`,
      headerEnd: `${FIXTURES}/HeaderEnd.astro`,
      footerBefore: `${FIXTURES}/FooterBefore.astro`,
      footerAfter: `${FIXTURES}/FooterAfter.astro`,
      articleBefore: `${FIXTURES}/ArticleBefore.astro`,
      articleAfter: `${FIXTURES}/ArticleAfter.astro`,
    },
  }).sources,
};

test('the generated component sources match the committed snapshot', () => {
  if (process.env.HAGILIGHT_UPDATE_SNAPSHOTS === '1') {
    writeFileSync(FIXTURE, `${JSON.stringify(cases, null, 2)}\n`);
  }
  const expected = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  assert.deepEqual(Object.keys(cases), Object.keys(expected));
  for (const name of Object.keys(cases)) {
    assert.deepEqual(Object.keys(cases[name]).sort(), Object.keys(expected[name]).sort(), `${name} components`);
    for (const component of Object.keys(cases[name])) {
      assert.equal(cases[name][component], expected[name][component], `${name}/${component} changed; set HAGILIGHT_UPDATE_SNAPSHOTS=1 if intended`);
    }
  }
});

test('the lightbox is imported by the generated MarkdownContent only when it is enabled', () => {
  assert.match(cases.default.MarkdownContent, /import ImageLightbox from ".*ImageLightbox\.astro";/u);
  assert.match(cases.default.MarkdownContent, /<ImageLightbox \/>\n$/u);
  assert.doesNotMatch(cases.lightboxOff.MarkdownContent, /ImageLightbox/u);
});

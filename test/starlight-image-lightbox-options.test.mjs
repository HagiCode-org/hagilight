import assert from 'node:assert/strict';
import { test } from 'node:test';
import hagilight from '@hagicode/hagilight-starlight';
import { runStarlightSetup } from './support/starlight-generated.mjs';

const NO_ANALYTICS = {
  seo: { enabled: false },
  analytics: { googleAnalytics: { enabled: false }, fiftyOneLa: { enabled: false }, posthog: { enabled: false } },
};
const LIGHTBOX_CSS = /image-lightbox\.css$/u;

/** The generated source of a plugin component, loaded through the Vite virtual-module loader. */
const sourceOf = (generated, name) => generated.load(generated.components[name]) ?? '';

/** The resolved options module the generated components import, so the serialized value can be read. */
function optionsModuleOf(generated) {
  const id = sourceOf(generated, 'Header').match(/'(virtual:hagilight-starlight\/[^']+\/options)'/u)?.[1];
  return generated.load(id) ?? '';
}

test('the lightbox is on by default: MarkdownContent receives it and its stylesheet is injected', () => {
  const generated = runStarlightSetup(NO_ANALYTICS);
  assert.match(sourceOf(generated, 'MarkdownContent'), /import ImageLightbox from ".*ImageLightbox\.astro";[\s\S]*<ImageLightbox \/>/u);
  assert.ok(generated.updated.customCss.some((path) => LIGHTBOX_CSS.test(path)));
  assert.match(optionsModuleOf(generated), /"imageLightboxEnabled":true/u);
});

test('imageLightbox: {enabled: false} turns the lightbox off, with no stylesheet and the option serialized as false', () => {
  const generated = runStarlightSetup({ ...NO_ANALYTICS, imageLightbox: { enabled: false } });
  assert.equal(generated.updated.customCss.some((path) => LIGHTBOX_CSS.test(path)), false);
  assert.doesNotMatch(sourceOf(generated, 'MarkdownContent'), /ImageLightbox/u, 'a disabled build does not import the lightbox');
  assert.match(optionsModuleOf(generated), /"imageLightboxEnabled":false/u);
});

test('imageLightbox: {} is the same as the default, which is on', () => {
  const generated = runStarlightSetup({ ...NO_ANALYTICS, imageLightbox: {} });
  assert.ok(generated.updated.customCss.some((path) => LIGHTBOX_CSS.test(path)));
});

test('imageLightbox: false is not an object and fails the build, as the spec requires', () => {
  assert.throws(() => hagilight({ imageLightbox: false }), /imageLightbox options must be an object/);
});

test('imageLightbox: {enabled: true} explicitly equals the default', () => {
  const explicit = runStarlightSetup({ ...NO_ANALYTICS, imageLightbox: { enabled: true } });
  const implicit = runStarlightSetup({ ...NO_ANALYTICS, imageLightbox: {} });
  assert.deepEqual(explicit.updated.customCss, implicit.updated.customCss);
});

test('a non-object imageLightbox or a non-boolean enabled fails with the documented message', () => {
  assert.throws(() => hagilight({ imageLightbox: 'on' }), /imageLightbox options must be an object/);
  assert.throws(() => hagilight({ imageLightbox: { enabled: 'yes' } }), /imageLightbox enabled option must be a boolean/);
});

test('an enabled lightbox with the Hagilight MarkdownContent turned off fails and names the composition path', () => {
  assert.throws(
    () => hagilight({ contentComponents: { markdownContent: false }, imageLightbox: { enabled: true } }),
    /cannot be enabled while contentComponents\.markdownContent is false.*@hagicode\/hagilight-starlight\/ImageLightbox/s,
  );
});

test('the lightbox turned off with the Hagilight MarkdownContent also off is accepted, and no stylesheet is injected', () => {
  const generated = runStarlightSetup({
    ...NO_ANALYTICS,
    contentComponents: { markdownContent: false },
    imageLightbox: { enabled: false },
  });
  assert.equal(generated.updated.customCss.some((path) => LIGHTBOX_CSS.test(path)), false);
});

test('an empty contentComponents keeps the default: the generated MarkdownContent mounts the lightbox', () => {
  const generated = runStarlightSetup({ ...NO_ANALYTICS, contentComponents: {} });
  assert.match(sourceOf(generated, 'MarkdownContent'), /import ImageLightbox from ".*ImageLightbox\.astro";[\s\S]*<ImageLightbox \/>/u);
});

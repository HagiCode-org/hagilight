import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const core = fileURLToPath(new URL('../packages/core/', import.meta.url));
const { hagilightAnalytics } = await import(pathToFileURL(join(core, 'dist', 'vite.js')).href);
// Vite is core's dev dependency, so it is resolved from there.
const { build } = await import(pathToFileURL(createRequire(join(core, 'package.json')).resolve('vite')).href);

// Inside the repository, so the fixture needs no node_modules of its own.
const work = mkdtempSync(join(fileURLToPath(new URL('./', import.meta.url)), '.vite-fixture-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** Builds a one-page app with the plugin and returns its HTML and bundled assets. */
async function buildApp(options, { mode = 'production' } = {}) {
  const root = mkdtempSync(join(work, 'app-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'index.html'), '<!doctype html><html lang="en-US"><head><title>App</title></head><body><div id="root"></div><script type="module" src="/src/main.js"></script></body></html>');
  writeFileSync(join(root, 'src', 'main.js'), "document.getElementById('root').textContent = 'app';\n");
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = mode;
  try {
    await build({ root, mode, logLevel: 'error', configFile: false, plugins: [hagilightAnalytics(options)], build: { minify: false } });
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
  const assets = join(root, 'dist', 'assets');
  const read = (extension) => readdirSync(assets)
    .filter((name) => name.endsWith(extension))
    .map((name) => readFileSync(join(assets, name), 'utf8'))
    .join('\n');
  return { html: readFileSync(join(root, 'dist', 'index.html'), 'utf8'), js: read('.js'), css: read('.css') };
}

const descriptor = (html, provider) =>
  html.match(new RegExp(`<script type="application/json" data-hagilight-analytics="${provider}">([\\s\\S]*?)</script>`, 'u'))?.[1];

test('a production build carries inert descriptors, the consent popup styles and no loader', async () => {
  const { html, js, css } = await buildApp({ siteId: 'demo.example' });

  assert.deepEqual(JSON.parse(descriptor(html, 'googleAnalytics')), { measurementId: 'G-EN03FMT2Q4' });
  assert.deepEqual(JSON.parse(descriptor(html, 'fiftyOneLa')), { siteId: 'L6b88a5yK4h2Xnci' });
  const posthog = JSON.parse(descriptor(html, 'posthog'));
  assert.match(posthog.loader, /"siteId":"demo\.example"/u);
  assert.match(posthog.loader, /"framework":"vite"/u);
  assert.match(html, /<script type="application\/json" id="hagilight-consent-config">/u);
  assert.doesNotMatch(html, /<script[^>]+src="https:/u);
  assert.match(js, /data-hagilight-consent/u);
  assert.match(css, /\.hagilight-consent\b/u);
  assert.doesNotMatch(html, /virtual:hagilight/u);
});

test('consent off emits the loaders and bundles no popup', async () => {
  const { html, js, css } = await buildApp({ analytics: { consent: { enabled: false } } });

  assert.match(html, /<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-EN03FMT2Q4"><\/script>/u);
  assert.match(html, /posthog\.init\(/u);
  assert.doesNotMatch(html, /data-hagilight-analytics="/u);
  assert.doesNotMatch(css, /hagilight-consent/u);
  assert.doesNotMatch(js, /data-hagilight-consent-replay/u);
});

test('disabled providers leave nothing behind', async () => {
  const off = { enabled: false };
  const { html, css } = await buildApp({ analytics: { googleAnalytics: off, fiftyOneLa: off, posthog: off } });

  assert.doesNotMatch(html, /hagilight|posthog|googletagmanager|51\.la/iu);
  assert.equal(css, '');
});

test('a non-production build adds nothing', async () => {
  const { html } = await buildApp({}, { mode: 'development' });

  assert.doesNotMatch(html, /hagilight|posthog|googletagmanager|51\.la/iu);
});

test('invalid options fail when the plugin is created and name the option', () => {
  assert.throws(() => hagilightAnalytics({ analytics: { posthog: { apiKey: 'nope' } } }), /hagilight-core\/vite option "analytics\.posthog\.apiKey" has an invalid format/u);
  assert.throws(() => hagilightAnalytics({ analytics: { googleAnalytics: { enabled: true } } }), /analytics\.googleAnalytics\.measurementId/u);
  assert.throws(() => hagilightAnalytics({ siteId: 42 }), /siteId/u);
});

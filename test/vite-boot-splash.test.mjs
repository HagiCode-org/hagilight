import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const core = fileURLToPath(new URL('../packages/core/', import.meta.url));
const { hagilightBootSplash } = await import(pathToFileURL(join(core, 'dist', 'vite.js')).href);
// Vite is core's dev dependency, so it is resolved from there.
const { build } = await import(pathToFileURL(createRequire(join(core, 'package.json')).resolve('vite')).href);

const work = mkdtempSync(join(fileURLToPath(new URL('./', import.meta.url)), '.vite-fixture-'));
after(() => rmSync(work, { recursive: true, force: true }));

async function buildPage(options, { head = '', body = '<div id="root"></div>' } = {}) {
  const root = mkdtempSync(join(work, 'app-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'index.html'), `<!doctype html><html><head>${head}<title>App</title></head><body>${body}<script type="module" src="/src/main.js"></script></body></html>`);
  writeFileSync(join(root, 'src', 'main.js'), "document.getElementById('root').textContent = 'app';\n");
  await build({ root, logLevel: 'error', configFile: false, plugins: [hagilightBootSplash(options)] });
  return readFileSync(join(root, 'dist', 'index.html'), 'utf8');
}

/** Runs the built page's inline script against stand-ins for the shell and its image. */
function runScript(html, random) {
  const image = { remove() {} };
  const shell = { dataset: {}, querySelector: () => image };
  const source = /<script>([\s\S]*?)<\/script>/u.exec(html)[1];
  new Function('document', 'Math', source)(
    { currentScript: { previousElementSibling: shell } },
    { floor: Math.floor, random: () => random },
  );
  return { image, shell };
}

test('fills #root with the shell and requests a default image', async () => {
  const html = await buildPage({ siteName: 'A & <B>' });
  assert.match(html, /<div id="root"><style>/u);
  assert.match(html, /<div id="hagilight-boot-splash" class="hagilight-boot-splash"/u);
  assert.match(html, /A &#38; &#60;B&#62;/u);

  const { image, shell } = runScript(html, 0);
  assert.equal(image.src, 'https://img-gen.hagicode.com/startup-splash/hagicode-splash-001.avif');
  assert.equal(runScript(html, 0.999999).image.src, 'https://img-gen.hagicode.com/startup-splash/hagicode-splash-600.avif');
  image.onload();
  assert.equal(shell.dataset.productSplashState, 'ready');
  image.onerror();
  assert.equal(shell.dataset.productSplashState, 'failed');
});

test('takes another id and collection', async () => {
  const html = await buildPage({ siteName: 'App', id: 'loading-container', splash: { baseUrl: 'https://cdn.example.com/a', prefix: 'p', count: 3 } });
  assert.match(html, /<div id="loading-container"/u);
  assert.equal(runScript(html, 0.999999).image.src, 'https://cdn.example.com/a/p/hagicode-splash-003.avif');
});

test('lets a CSP meta load the image', async () => {
  const csp = (content) => `<meta http-equiv="Content-Security-Policy" content="${content}">`;
  const listed = await buildPage({ siteName: 'App' }, { head: csp("default-src 'self'; img-src 'self' data:") });
  assert.match(listed, /img-src 'self' data: https:\/\/img-gen\.hagicode\.com"/u);
  const inherited = await buildPage({ siteName: 'App' }, { head: csp("default-src 'self'") });
  assert.match(inherited, /default-src 'self'; img-src 'self' https:\/\/img-gen\.hagicode\.com"/u);
});

test('rejects a page without an empty #root and a missing name', async () => {
  await assert.rejects(buildPage({ siteName: 'App' }, { body: '<main></main>' }), /no empty <div id="root">/u);
  assert.throws(() => hagilightBootSplash({ siteName: ' ' }), /siteName/u);
});

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

/*
 * Browser checks for the Starlight image lightbox. Runs against the default example build that `build:example`
 * produces (examples/demo-starlight-web/dist), so it needs that build first. The page under test is
 * /image-lightbox/, which holds two eligible images, one link-wrapped image and one decorative image.
 */
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'examples/demo-starlight-web/dist');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon' };
const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

async function serve(directory) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const candidate = path.endsWith('/') ? `${path}index.html` : path;
    const file = resolve(directory, `.${candidate}`);
    if (!file.startsWith(`${resolve(directory)}${sep}`)) return res.writeHead(403).end();
    try {
      const info = await stat(file);
      if (info.isDirectory()) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
    }
    catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/u, (route) => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Requests to other hosts are aborted on purpose (see above), so their console errors are expected.
  page.on('console', (message) => {
    const source = message.location().url ?? '';
    if (message.type() === 'error' && (source === '' || source.startsWith('http://127.0.0.1'))) errors.push(message.text());
  });
  return { context, page, errors };
}

async function checkDesktop(page, origin) {
  await page.goto(`${origin}/image-lightbox/`, { waitUntil: 'networkidle' });
  const triggers = page.locator('img[data-hagilight-lightbox-trigger]');
  await triggers.first().waitFor();
  assert.equal(await triggers.count(), 2, 'the plain and titled images are triggers; link and decorative images are not');
  assert.equal(await page.locator('a img[data-hagilight-lightbox-trigger]').count(), 0, 'a link-wrapped image is never a trigger');
  assert.equal(await page.locator('img[alt=""][data-hagilight-lightbox-trigger]').count(), 0, 'a decorative image is never a trigger');
  assert.equal(await page.locator('[data-hagilight-lightbox-trigger]').first().getAttribute('role'), 'button');
  assert.equal(await page.locator('[data-hagilight-lightbox-trigger]').first().getAttribute('tabindex'), '0');

  // Click opens the dialog with the clicked image and locks the page scroll.
  await triggers.nth(0).click();
  const dialog = page.locator('dialog.hagilight-lightbox');
  await dialog.waitFor({ state: 'visible' });
  assert.ok(await dialog.evaluate((node) => node.open));
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('hagilight-lightbox-open')));
  assert.equal((await page.locator('[data-role="counter"]').textContent()).trim(), '1 / 2');

  // Arrow keys move between images, with no wrap at the ends.
  await page.keyboard.press('ArrowRight');
  assert.equal((await page.locator('[data-role="counter"]').textContent()).trim(), '2 / 2');
  await page.keyboard.press('ArrowRight');
  assert.equal((await page.locator('[data-role="counter"]').textContent()).trim(), '2 / 2', 'no wrap past the last image');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await page.locator('[data-role="counter"]').textContent()).trim(), '1 / 2');

  // Zoom in grows the image, and a further zoom-out returns it to 1x.
  await page.locator('[data-action="zoom-in"]').click();
  const zoomed = await page.locator('[data-role="image"]').evaluate((image) => image.style.transform);
  assert.match(zoomed, /scale\((1\.\d+|[2-4](\.\d+)?)\)/u, zoomed);
  await page.locator('[data-action="zoom-out"]').click();
  assert.match(await page.locator('[data-role="image"]').evaluate((image) => image.style.transform), /scale\(1\)/u);

  // Escape closes, unlocks scroll and returns focus to the image that opened the dialog.
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  // The dialog's close event runs after the dialog is hidden, so wait for the cleanup it performs.
  await page.waitForFunction(() => !document.documentElement.classList.contains('hagilight-lightbox-open'));
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-hagilight-lightbox-trigger'));
  assert.ok(await triggers.nth(0).evaluate((image) => image === document.activeElement));

  // Enter on a focused trigger opens the dialog.
  await triggers.nth(1).focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'visible' });
  assert.equal((await page.locator('[data-role="counter"]').textContent()).trim(), '2 / 2');
  await page.locator('[data-action="close"]').click();
  await dialog.waitFor({ state: 'hidden' });
}

async function checkMobile(page, origin) {
  await page.goto(`${origin}/image-lightbox/`, { waitUntil: 'networkidle' });
  await page.locator('img[data-hagilight-lightbox-trigger]').first().click();
  const dialog = page.locator('dialog.hagilight-lightbox');
  await dialog.waitFor({ state: 'visible' });
  const close = page.locator('[data-action="close"]');
  const box = await close.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width, 'the close control is inside the phone viewport');
  assert.ok(box.height >= 24, 'the close control is a usable touch target');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
}

async function checkNoPageErrors(errors, label) {
  assert.deepEqual(errors, [], `${label} logs no errors`);
}

const { server, origin } = await serve(dist);
const browser = await chromium.launch();
try {
  for (const viewport of viewports) {
    const { context, page, errors } = await newPage(browser, viewport);
    try {
      if (viewport.name === 'desktop') await checkDesktop(page, origin);
      else await checkMobile(page, origin);
      await checkNoPageErrors(errors, `${viewport.name} lightbox`);
    }
    finally {
      await context.close();
    }
  }
  console.log('image lightbox browser checks passed');
}
finally {
  await browser.close();
  server.close();
}

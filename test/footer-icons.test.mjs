import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { resolveSiteLinks } from '@hagicode/hagilight-core/links';
import { FOOTER_ICON_COLUMNS, FOOTER_ICON_ROWS, footerIconIndex, footerIconSpriteStyle, footerIconStyle } from '@hagicode/hagilight-core/footer-icons';

const recipe = JSON.parse(fs.readFileSync(new URL('../scripts/footer-icons/icons.json', import.meta.url), 'utf8'));
const spriteFile = new URL('../packages/core/assets/footer/icons.avif', import.meta.url);
const FEEDS = { rssFeedUrl: 'https://docs.example.com/feed.xml', rssLocaleFeedUrl: 'https://docs.example.com/en/feed.xml' };

test('every default footer link, site and feed has an icon', () => {
  const links = resolveSiteLinks('en-US', FEEDS);
  const entries = [...links.columns, ...links.groups].flatMap(({ entries: list }) => list).concat(links.feeds);
  const bare = entries.filter(({ icon }) => icon === undefined).map(({ id }) => id);
  assert.deepEqual(bare, [], `entries without an icon: ${bare}`);
});

test('every catalog id, including the ones a site can bring back, has an icon', () => {
  const links = resolveSiteLinks('en-US', FEEDS);
  for (const { id } of [...links.quick, ...links.community, ...links.relatedSites]) {
    assert.notEqual(footerIconIndex(id), undefined, `${id} has no icon`);
  }
});

test('the sprite index follows the recipe: one cell per drawn icon, aliases share a cell', () => {
  const ids = Object.keys(recipe.items);
  ids.forEach((id, position) => assert.equal(footerIconIndex(id), position, id));
  assert.equal(footerIconIndex('rssLocale'), footerIconIndex('rss'));
  assert.equal(FOOTER_ICON_COLUMNS, recipe.columns);
  assert.equal(FOOTER_ICON_ROWS, Math.ceil(ids.length / recipe.columns));
});

test('an id without an icon shows none, and the lookup is not fooled by object prototype names', () => {
  assert.equal(footerIconIndex('pricing'), undefined);
  assert.equal(footerIconIndex('constructor'), undefined);
  assert.equal(footerIconIndex('toString'), undefined);
  const links = resolveSiteLinks('en-US', {
    ...FEEDS,
    extraLinks: { quick: [{ id: 'pricing', label: 'Pricing', href: 'https://example.com/pricing' }] },
  });
  const pricing = links.columns.flatMap(({ entries }) => entries).find(({ id }) => id === 'pricing');
  assert.equal(pricing.icon, undefined);
  assert.ok(!('icon' in pricing));
});

test('the sprite is an AVIF with alpha whose size matches the grid', async () => {
  const meta = await sharp(fileURLToPath(spriteFile)).metadata();
  assert.equal(meta.format, 'heif');
  assert.equal(meta.compression, 'av1');
  assert.equal(meta.hasAlpha, true);
  assert.equal(meta.width, recipe.cell * recipe.columns);
  assert.equal(meta.height, recipe.cell * FOOTER_ICON_ROWS);
  assert.ok(fs.statSync(spriteFile).size < 40 * 1024, 'the sprite stays small');
});

test('every drawn cell holds a glyph and the spare cells are empty', async () => {
  const { data, info } = await sharp(fileURLToPath(spriteFile)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cellInk = (index) => {
    const x0 = (index % recipe.columns) * recipe.cell;
    const y0 = Math.floor(index / recipe.columns) * recipe.cell;
    let ink = 0;
    for (let y = y0; y < y0 + recipe.cell; y += 1) {
      for (let x = x0; x < x0 + recipe.cell; x += 1) if (data[(y * info.width + x) * 4 + 3] > 64) ink += 1;
    }
    return ink;
  };
  const count = Object.keys(recipe.items).length;
  for (let index = 0; index < count; index += 1) assert.ok(cellInk(index) > 60, `cell ${index} (${Object.keys(recipe.items)[index]}) is empty`);
  for (let index = count; index < recipe.columns * FOOTER_ICON_ROWS; index += 1) assert.equal(cellInk(index), 0, `spare cell ${index} has ink`);
});

test('the style helpers place a cell by column and row and carry the sprite grid', () => {
  assert.equal(footerIconStyle(0), '--hagilight-icon-x: 0; --hagilight-icon-y: 0');
  assert.equal(footerIconStyle(FOOTER_ICON_COLUMNS + 2), '--hagilight-icon-x: 2; --hagilight-icon-y: 1');
  const sprite = footerIconSpriteStyle('/_astro/icons.abc.avif');
  assert.match(sprite, /--hagilight-icons: url\("\/_astro\/icons\.abc\.avif"\)/u);
  assert.match(sprite, new RegExp(`--hagilight-icon-cols: ${FOOTER_ICON_COLUMNS}`, 'u'));
  assert.ok(!footerIconSpriteStyle('/x"); background: red; ("').includes('"); background'), 'a quote in the URL cannot close the url()');
});

test('the recipe has no empty subject and every alias points at a drawn icon', () => {
  for (const [id, subject] of Object.entries(recipe.items)) assert.ok(subject.trim().length > 10, id);
  for (const target of Object.values(recipe.aliases)) assert.ok(target in recipe.items, target);
});

test('the footers mount the sprite, mark icon links and keep the icon decorative', () => {
  for (const file of ['../packages/core/Footer.astro', '../packages/starlight/Footer.astro']) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /icons\.avif/u, file);
    assert.match(source, /footerIconSpriteStyle\(iconsAvif\.src\)/u, file);
    assert.match(source, /data-icon=\{entry\.icon\}/u, file);
    assert.match(source, /class="hagilight-icon"[^>]*aria-hidden="true"/u, file);
    assert.match(source, /\.hagilight-icon \{[^}]*mask/u, file);
  }
  const view = fs.readFileSync(new URL('../packages/docusaurus/src/theme/Footer/FooterView.tsx', import.meta.url), 'utf8');
  assert.match(view, /className="hagilight-icon"[^>]*aria-hidden="true"/u);
  assert.match(fs.readFileSync(new URL('../packages/docusaurus/styles.css', import.meta.url), 'utf8'), /\.hagilight-icon \{[^}]*mask/u);
});

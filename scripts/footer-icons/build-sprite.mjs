#!/usr/bin/env node
/**
 * Builds the footer icon sprite from the 1024x1024 PNGs that `render.mjs` drew.
 *
 *   node scripts/footer-icons/build-sprite.mjs --src <dir with <id>.png> [--check]
 *
 * Each PNG is black strokes on white. The darkness becomes the alpha channel (the glyph is solid black on transparent),
 * the glyph is trimmed, fitted into the cell and centred, and the cells are laid out row by row in `icons.json` order.
 * The footers draw the sprite as a CSS mask over `currentColor`, so one image follows every theme and both color modes.
 *
 * Writes packages/core/assets/footer/icons.avif, packages/core/assets/footer/icons.manifest.json and
 * packages/core/src/footer-icon-index.json. `--check` rebuilds in memory and exits 1 when the committed files differ.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const args = process.argv.slice(2);
const src = args.includes('--src') ? args[args.indexOf('--src') + 1] : undefined;
const check = args.includes('--check');
if (!src) {
  console.error('Usage: node build-sprite.mjs --src <dir> [--check]');
  process.exit(2);
}

const manifest = JSON.parse(fs.readFileSync(path.join(here, 'icons.json'), 'utf8'));
const ids = Object.keys(manifest.items);
const { cell, columns } = manifest;
const rows = Math.ceil(ids.length / columns);
const GLYPH = Math.round(cell * 0.86);
/** Strokes grow by twice this many source pixels so they survive the 18 px display size. */
const GROW = 7;
const WHITE = 236;
const BLACK = 60;

/** Grows the alpha plane by GROW pixels in every direction (a separable max filter), thickening every stroke. */
function thicken(rgba, width, height) {
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = rgba[i * 4 + 3];
  const pass = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let peak = 0;
      for (let k = Math.max(0, x - GROW); k <= Math.min(width - 1, x + GROW); k += 1) peak = Math.max(peak, alpha[y * width + k]);
      pass[y * width + x] = peak;
    }
  }
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      let peak = 0;
      for (let k = Math.max(0, y - GROW); k <= Math.min(height - 1, y + GROW); k += 1) peak = Math.max(peak, pass[k * width + x]);
      rgba[(y * width + x) * 4 + 3] = peak;
    }
  }
}

async function glyph(id) {
  const file = path.join(src, `${id}.png`);
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`);
  const { data, info } = await sharp(file).flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);
  let minX = info.width, minY = info.height, maxX = -1, maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const luminance = data[y * info.width + x];
      const alpha = Math.max(0, Math.min(255, Math.round(((WHITE - luminance) / (WHITE - BLACK)) * 255)));
      rgba[(y * info.width + x) * 4 + 3] = alpha;
      if (alpha > 64) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    }
  }
  if (maxX < 0) throw new Error(`${id}: no glyph found`);
  thicken(rgba, info.width, info.height);
  minX = Math.max(0, minX - GROW); minY = Math.max(0, minY - GROW); maxX = Math.min(info.width - 1, maxX + GROW); maxY = Math.min(info.height - 1, maxY + GROW);
  const box = { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  const fitted = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract(box)
    .resize(GLYPH, GLYPH, { fit: 'inside', kernel: 'lanczos3' })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { id, input: fitted.data, width: fitted.info.width, height: fitted.info.height };
}

const glyphs = await Promise.all(ids.map(glyph));
const composites = glyphs.map((item, index) => ({
  input: item.input,
  left: (index % columns) * cell + Math.round((cell - item.width) / 2),
  top: Math.floor(index / columns) * cell + Math.round((cell - item.height) / 2),
}));
const sheet = sharp({ create: { width: columns * cell, height: rows * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(composites);
const avif = await sheet.clone().avif({ quality: 80, effort: 9, chromaSubsampling: '4:4:4' }).toBuffer();

const index = Object.fromEntries(ids.map((id, position) => [id, position]));
for (const [alias, target] of Object.entries(manifest.aliases)) index[alias] = index[target];

const indexJson = `${JSON.stringify({ columns, rows, index }, null, 2)}\n`;
const manifestJson = `${JSON.stringify({
  schemaVersion: 1,
  id: 'footer-icons',
  surface: 'hagilight-footer-links',
  decorative: true,
  source: { tool: 'codex image_gen', recipe: 'scripts/footer-icons/icons.json', size: '1024x1024 black line icons on white' },
  transforms: [
    'darkness to alpha (white 236 -> 0, black 60 -> 255), glyph is solid black',
    'strokes grown by 7 source pixels on every side (square max filter), so they survive the 18 px display size',
    `trim to the glyph, fit inside ${GLYPH}px, centre in a ${cell}px cell`,
    'avif: sharp (libaom) quality 80, effort 9, 4:4:4, with alpha',
  ],
  display: { cssPx: 18, sourcePx: cell, use: 'mask-image over currentColor' },
  layout: { cell, columns, rows, count: ids.length },
  files: [{ file: 'icons.avif', type: 'image/avif', width: columns * cell, height: rows * cell, bytes: avif.length }],
}, null, 2)}\n`;

const targets = [
  [path.join(root, 'packages/core/assets/footer/icons.avif'), avif],
  [path.join(root, 'packages/core/assets/footer/icons.manifest.json'), manifestJson],
  [path.join(root, 'packages/core/src/footer-icon-index.json'), indexJson],
];
if (check) {
  // The AVIF bytes depend on the encoder build, so only the layout files are compared.
  const drift = targets.slice(1).filter(([file, content]) => !fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/"bytes": \d+/u, '') !== String(content).replace(/"bytes": \d+/u, ''));
  if (drift.length > 0) { console.error(`footer icon files differ: ${drift.map(([file]) => path.relative(root, file)).join(', ')}`); process.exit(1); }
  console.log('footer icon layout matches icons.json');
} else {
  for (const [file, content] of targets) fs.writeFileSync(file, content);
  console.log(`wrote ${ids.length} icons, ${columns * cell}x${rows * cell}, ${avif.length} bytes`);
}

#!/usr/bin/env node
/**
 * Draws the footer link icons with the Codex CLI's built-in image tool, one 1024x1024 PNG per entry of icons.json.
 *
 *   node scripts/footer-icons/render.mjs --out <dir> [--only id,id] [--force] [--concurrency 3]
 *
 * Needs the img-gen skill's `codex-image.mjs` (set CODEX_IMAGE to its real path; a symlinked path prints nothing) and
 * `codex login status` = "Logged in using ChatGPT". The PNGs are intermediate: `build-sprite.mjs` turns them into the
 * shipped sprite, so keep them (in a folder outside the package) when you only want to rebuild the sprite.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

const out = value('--out');
const codexImage = process.env.CODEX_IMAGE;
if (!out || !codexImage) {
  console.error('Usage: CODEX_IMAGE=<real path of codex-image.mjs> node render.mjs --out <dir> [--only id,id] [--force] [--concurrency 3]');
  process.exit(2);
}
const manifest = JSON.parse(fs.readFileSync(path.join(here, 'icons.json'), 'utf8'));
const only = value('--only')?.split(',');
const ids = Object.keys(manifest.items).filter((id) => !only || only.includes(id));
const concurrency = Math.min(8, Math.max(1, Number(value('--concurrency', 3))));
fs.mkdirSync(out, { recursive: true });

const prompt = (id) => `${manifest.style}\n\nThe icon shows: ${manifest.items[id]}.`;

function render(id) {
  const file = path.join(out, `${id}.png`);
  if (fs.existsSync(file) && !flag('--force')) return Promise.resolve({ id, skipped: true });
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [codexImage, '--prompt', prompt(id), '--out', file, '--size', '1024x1024', '--force'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    child.stdout.on('data', (chunk) => { log += chunk; });
    child.stderr.on('data', (chunk) => { log += chunk; });
    child.on('close', (code) => resolve({ id, ok: code === 0 && fs.existsSync(file) && /wrote/u.test(log), log }));
  });
}

const queue = [...ids];
let failures = 0;
async function worker() {
  for (let id = queue.shift(); id && failures < 3; id = queue.shift()) {
    const result = await render(id);
    if (result.skipped) console.log(`skip ${id}`);
    else if (result.ok) { failures = 0; console.log(`done ${id}`); } else { failures += 1; console.error(`FAIL ${id}\n${result.log.slice(-400)}`); }
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
process.exit(failures > 0 ? 1 : 0);

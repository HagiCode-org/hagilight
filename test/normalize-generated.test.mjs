import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeGenerated } from './support/starlight-generated.mjs';

const WINDOWS_ROOT = 'D:\\a\\hagilight\\hagilight\\';
const POSIX_ROOT = '/home/ci/hagilight/';

test('a Windows checkout inside a generated string literal (doubled backslashes) normalizes to <ROOT> with forward slashes', () => {
  // This is how the generated source looks on Windows: the path is written into a JavaScript string literal.
  const generated = 'import Header from "D:\\\\a\\\\hagilight\\\\hagilight\\\\packages\\\\starlight\\\\Header.astro";';
  assert.equal(
    normalizeGenerated(generated, WINDOWS_ROOT),
    'import Header from "<ROOT>/packages/starlight/Header.astro";',
  );
});

test('a Windows checkout with single backslashes normalizes the same way', () => {
  const generated = 'import ExtHead from "D:\\a\\hagilight\\hagilight\\test\\fixtures\\starlight-extensions\\Head.astro";';
  assert.equal(
    normalizeGenerated(generated, WINDOWS_ROOT),
    'import ExtHead from "<ROOT>/test/fixtures/starlight-extensions/Head.astro";',
  );
});

test('a Windows path that reaches into dist keeps its segments and forward slashes', () => {
  const generated = 'import { classifyPagePath } from "D:\\\\a\\\\hagilight\\\\hagilight\\\\packages\\\\core\\\\dist\\\\posthog-events.js";';
  assert.equal(
    normalizeGenerated(generated, WINDOWS_ROOT),
    'import { classifyPagePath } from "<ROOT>/packages/core/dist/posthog-events.js";',
  );
});

test('a POSIX checkout still normalizes to <ROOT> with the same output', () => {
  const generated = 'import Header from "/home/ci/hagilight/packages/starlight/Header.astro";';
  assert.equal(
    normalizeGenerated(generated, POSIX_ROOT),
    'import Header from "<ROOT>/packages/starlight/Header.astro";',
  );
});

test('the same generated text normalizes identically whichever checkout produced it', () => {
  const onWindows = 'import Footer from "D:\\\\a\\\\hagilight\\\\hagilight\\\\packages\\\\starlight\\\\Footer.astro";';
  const onPosix = 'import Footer from "/home/ci/hagilight/packages/starlight/Footer.astro";';
  assert.equal(normalizeGenerated(onWindows, WINDOWS_ROOT), normalizeGenerated(onPosix, POSIX_ROOT));
});

test('a per-run instance id is replaced with <instance>', () => {
  const generated = "import options from 'virtual:hagilight-starlight/0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d/options';";
  assert.equal(
    normalizeGenerated(generated, POSIX_ROOT),
    "import options from 'virtual:hagilight-starlight/<instance>/options';",
  );
});

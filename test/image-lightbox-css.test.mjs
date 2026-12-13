import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../packages/starlight/image-lightbox.css', import.meta.url), 'utf8');
const COLOR_PROPERTY = /^(color|background|background-color|border|border-[a-z-]+|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|accent-color)$/u;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(|\b(?:black|white|red|green|blue|gray|grey|silver|navy|teal|maroon)\b/u;

/** Removes every var(...) call, nested ones included, so only literals outside a custom-property call remain. */
function stripVarCalls(value) {
  let out = value;
  let previous;
  do {
    previous = out;
    out = out.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/gu, '');
  } while (out !== previous);
  return out;
}

function declarations(source) {
  const result = [];
  for (const match of source.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/gu)) {
    result.push({ property: match[1], value: match[2].trim() });
  }
  return result;
}

test('the stylesheet declares colors only through Starlight custom properties', () => {
  const offenders = declarations(css)
    .filter(({ property }) => COLOR_PROPERTY.test(property))
    .map(({ property, value }) => ({ property, literal: stripVarCalls(value) }))
    .filter(({ literal }) => COLOR_LITERAL.test(literal));
  assert.deepEqual(offenders, []);
});

test('each color-bearing declaration that names a Starlight token also gives a fallback', () => {
  const tokens = declarations(css)
    .filter(({ property }) => COLOR_PROPERTY.test(property))
    .flatMap(({ value }) => [...value.matchAll(/var\((--sl-[a-z0-9-]+)\)/gu)].map((m) => m[1]));
  assert.deepEqual(tokens, [], 'a var(--sl-*) without a fallback would be empty outside Starlight');
});

test('the stylesheet is scoped to the lightbox and the trigger attribute, not to page-wide elements', () => {
  const selectors = [...css.matchAll(/([^{}]+)\{/gu)].map((m) => m[1].trim()).filter((s) => !s.startsWith('@'));
  for (const selector of selectors) {
    const scoped = /hagilight-lightbox|data-hagilight-lightbox|html\.hagilight-lightbox-open|\[hidden\]/u.test(selector);
    assert.ok(scoped, `unscoped selector: ${selector}`);
  }
});

test('reduced-motion users get no transitions or animations from the lightbox', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?transition:\s*none|@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation/u);
});

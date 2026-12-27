import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  MERMAID_LAYOUT_DEFAULTS,
  clearMermaidThemeConfigCache,
  getContrastRatio,
  getMermaidSemanticTheme,
  getMermaidThemeConfig,
  resolvePreset,
} from '@hagicode/hagilight-mermaid/theme';

/** Colors the fake canvas accepts, as the pixel a browser would paint. */
const PIXELS = {
  '#000000': [0, 0, 0, 255],
  '#ffffff': [255, 255, 255, 255],
  'oklch(0.2 0 0)': [1, 2, 3, 255],
  'rgb(10 20 30 / 0.5)': [10, 20, 30, 128],
};

/** Fakes the browser pieces the theme reads: computed custom properties and a one-pixel canvas. */
function stubBrowser(values, { canvas = true } = {}) {
  globalThis.document = {
    documentElement: {},
    createElement: () => ({
      getContext: () => {
        if (!canvas) return null;
        let fill = '#000000';
        return {
          // A browser hands a valid oklch() back unchanged and ignores a value it cannot parse.
          set fillStyle(value) {
            if (value in PIXELS || /^#[0-9a-f]{6}$/i.test(value)) fill = value;
          },
          get fillStyle() {
            return fill;
          },
          clearRect: () => {},
          fillRect: () => {},
          getImageData: () => ({
            data: PIXELS[fill] ?? [...[1, 3, 5].map((offset) => Number.parseInt(fill.slice(offset, offset + 2), 16)), 255],
          }),
        };
      },
    }),
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => values[name] ?? '' });
}

function clearBrowser() {
  delete globalThis.document;
  delete globalThis.getComputedStyle;
}

afterEach(() => {
  clearBrowser();
  clearMermaidThemeConfigCache();
});

test('light and dark semantic themes use the built-in palettes without a DOM', () => {
  clearBrowser();
  assert.equal(getMermaidSemanticTheme('light').background, '#ffffff');
  assert.equal(getMermaidSemanticTheme('dark').background, '#111827');
  assert.equal(getMermaidSemanticTheme('dark').mode, 'dark');
});

test('archify uses its own fixed palettes and adds the archify text variables', () => {
  clearBrowser();
  assert.equal(getMermaidSemanticTheme('light', 'archify').background, '#f8fafc');
  assert.equal(getMermaidSemanticTheme('dark', 'archify').background, '#020617');
  const archify = getMermaidThemeConfig('light', 'archify').themeVariables;
  const standard = getMermaidThemeConfig('light', 'default').themeVariables;
  assert.equal(archify.nodeTextColor, '#0f172a');
  assert.equal(standard.nodeTextColor, undefined);
});

test('an unknown preset name falls back to the default preset', () => {
  assert.equal(resolvePreset('archify'), 'archify');
  assert.equal(resolvePreset('lunar'), 'default');
  assert.equal(resolvePreset(undefined), 'default');
  assert.equal(getMermaidSemanticTheme('light', 'lunar').background, '#ffffff');
});

test('hex token values pass through unchanged', () => {
  stubBrowser({ '--hagilight-mermaid-background': '#abcdef' });
  assert.equal(getMermaidSemanticTheme('light').background, '#abcdef');
});

test('mapped token names replace the default custom properties', () => {
  stubBrowser({ '--site-bg': '#123456', '--hagilight-mermaid-background': '#abcdef' });
  assert.equal(getMermaidSemanticTheme('light', 'default', { tokens: { background: '--site-bg' } }).background, '#123456');
  assert.equal(getMermaidSemanticTheme('light').background, '#abcdef');
});

test('oklch token values are painted to hex before Mermaid sees them', () => {
  stubBrowser({ '--hagilight-mermaid-background': 'oklch(0.2 0 0)' });
  assert.equal(getMermaidSemanticTheme('dark').background, '#010203');
});

test('a translucent token keeps its alpha', () => {
  stubBrowser({ '--hagilight-mermaid-accent': 'rgb(10 20 30 / 0.5)' });
  assert.equal(getMermaidSemanticTheme('dark').accent, 'rgba(10, 20, 30, 0.502)');
});

test('an unconvertible color uses the mode fallback, with or without a canvas', () => {
  stubBrowser({ '--hagilight-mermaid-background': 'oklch(0.2 0 0)' }, { canvas: false });
  assert.equal(getMermaidSemanticTheme('light').background, '#ffffff');
  stubBrowser({ '--hagilight-mermaid-background': 'not-a-color' });
  assert.equal(getMermaidSemanticTheme('light').background, '#ffffff');
});

test('node and cluster surfaces are tints of the page colors when the page supplies them', () => {
  stubBrowser({
    '--hagilight-mermaid-background': '#000000',
    '--hagilight-mermaid-primary': '#64c832',
    '--hagilight-mermaid-foreground': '#ffffff',
  });
  const theme = getMermaidSemanticTheme('dark');
  assert.equal(theme.node.fill, '#14280a');
  assert.equal(theme.coreNode.fill, '#224411');
  assert.equal(theme.coreNode.text, '#ffffff');
  assert.equal(theme.cluster.fill, '#0d0d0d');
  assert.equal(getMermaidThemeConfig('dark').themeVariables.edgeLabelBackground, '#000000');
});

test('a page without color tokens keeps the built-in surfaces', () => {
  stubBrowser({});
  const theme = getMermaidSemanticTheme('dark');
  assert.equal(theme.node.fill, '#1e3a5f');
  assert.equal(theme.coreNode.fill, '#1d4ed8');
  assert.equal(theme.coreNode.text, '#111827');
  assert.equal(theme.cluster.fill, '#1f2937');
});

test('no DOM at all uses the built-in values and does not throw', () => {
  clearBrowser();
  assert.doesNotThrow(() => getMermaidThemeConfig('dark'));
  assert.equal(getMermaidSemanticTheme('dark').foreground, '#f8fafc');
});

test('low contrast text falls back to the built-in foreground for the mode', () => {
  stubBrowser({ '--hagilight-mermaid-foreground': '#777777', '--hagilight-mermaid-background': '#ffffff' });
  assert.ok(getContrastRatio('#777777', '#ffffff') < 4.5);
  assert.equal(getMermaidSemanticTheme('light').foreground, '#17212b');
  stubBrowser({ '--hagilight-mermaid-foreground': '#000000', '--hagilight-mermaid-background': '#ffffff' });
  assert.equal(getMermaidSemanticTheme('light').foreground, '#000000');
});

test('contrast ratio matches the WCAG definition at its extremes', () => {
  assert.ok(Math.abs(getContrastRatio('#000000', '#ffffff') - 21) < 0.01);
  assert.equal(getContrastRatio('#ffffff', '#ffffff'), 1);
});

test('configuration is reused while the colors are unchanged and rebuilt after a cache reset', () => {
  clearBrowser();
  const first = getMermaidThemeConfig('light');
  assert.equal(getMermaidThemeConfig('light'), first);
  clearMermaidThemeConfigCache();
  const rebuilt = getMermaidThemeConfig('light');
  assert.notEqual(rebuilt, first);
  assert.deepEqual(rebuilt, first);
});

test('a token change produces a new configuration instead of a stale cached one', () => {
  stubBrowser({ '--hagilight-mermaid-background': '#111111' });
  const dim = getMermaidThemeConfig('light');
  stubBrowser({ '--hagilight-mermaid-background': '#222222' });
  const brighter = getMermaidThemeConfig('light');
  assert.notEqual(brighter, dim);
  assert.equal(brighter.themeVariables.background, '#222222');
});

test('the Mermaid configuration keeps the strict security and no auto-start settings', () => {
  clearBrowser();
  const config = getMermaidThemeConfig('light');
  assert.equal(config.theme, 'base');
  assert.equal(config.securityLevel, 'strict');
  assert.equal(config.startOnLoad, false);
  assert.equal(config.suppressErrorRendering, true);
  assert.deepEqual(config.flowchart, MERMAID_LAYOUT_DEFAULTS);
  assert.equal(MERMAID_LAYOUT_DEFAULTS.maxNodeWidth, 280);
});

for (const preset of ['default', 'archify']) {
  for (const mode of ['light', 'dark']) {
    test(`${preset} ${mode} railroad terminals take the core role fill, not Mermaid's light yellow`, () => {
      clearBrowser();
      const config = getMermaidThemeConfig(mode, preset);
      assert.equal(config.railroad.terminalFill, getMermaidSemanticTheme(mode, preset).coreNode.fill);
      assert.notEqual(config.railroad.terminalFill.toLowerCase(), '#ffffde');
    });
  }
}

for (const preset of ['default', 'archify']) {
  for (const mode of ['light', 'dark']) {
    test(`${preset} ${mode} series colors keep readable text and visible marks`, () => {
      clearBrowser();
      const theme = getMermaidSemanticTheme(mode, preset);
      assert.equal(theme.series.length, 12);
      assert.equal(new Set(theme.series.map((tone) => tone.mark)).size, 12, 'every mark is distinct');
      for (const [index, tone] of theme.series.entries()) {
        assert.ok(getContrastRatio(theme.onSeries, tone.mark) >= 4.5, `text on mark ${index}`);
        assert.ok(getContrastRatio(tone.mark, theme.background) >= 3, `mark ${index} against the canvas`);
        assert.ok(getContrastRatio(theme.foreground, tone.fill) >= 4.5, `text on fill ${index}`);
        assert.ok(getContrastRatio(tone.border, tone.fill) >= 4.5, `border on fill ${index}`);
      }
    });
  }
}

test('categorical diagrams read the series palette instead of the node color', () => {
  clearBrowser();
  const light = getMermaidThemeConfig('light').themeVariables;
  const dark = getMermaidThemeConfig('dark').themeVariables;
  const theme = getMermaidSemanticTheme('light');
  assert.equal(light.darkMode, false);
  assert.equal(dark.darkMode, true);
  assert.equal(light.pie1, theme.series[0].mark);
  assert.equal(light.pie2, theme.series[1].mark);
  assert.equal(light.cScale3, theme.series[3].mark);
  assert.equal(light.pieSectionTextColor, theme.onSeries);
  assert.equal(light.pieStrokeColor, theme.background);
  assert.equal(light.xyChart.plotColorPalette.split(',').length, 12);
  assert.notEqual(light.noteBkgColor, '#fff5ad', 'notes no longer use the cream default');
  assert.notEqual(light.pie1, dark.pie1, 'each mode has its own tones');
});

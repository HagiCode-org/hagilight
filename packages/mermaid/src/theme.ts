import type { MermaidConfig } from 'mermaid';
import {
  ARCHIFY_DARK_SERIES,
  ARCHIFY_LIGHT_SERIES,
  DEFAULT_DARK_SERIES,
  DEFAULT_LIGHT_SERIES,
  buildSeriesVariables,
  mixColors,
} from './palette.js';

// Shared with the Pele mapping (pele-theme.ts): the preset palettes are read from here, not copied.
export { ARCHIFY_DARK_SERIES, ARCHIFY_LIGHT_SERIES, DEFAULT_DARK_SERIES, DEFAULT_LIGHT_SERIES };
import type {
  MermaidLayoutConfig,
  MermaidPreset,
  MermaidSemanticTheme,
  MermaidThemeMode,
  MermaidTokenRole,
  MermaidTokens,
} from './types.js';

export interface MermaidThemeOptions {
  /** Custom property names for the theme roles. Unset roles read `--hagilight-mermaid-*`. */
  tokens?: MermaidTokens;
}

/** Custom properties read for each role when a site does not map its own. */
export const TOKEN_PROPERTIES: Record<MermaidTokenRole, `--${string}`> = {
  background: '--hagilight-mermaid-background',
  foreground: '--hagilight-mermaid-foreground',
  primary: '--hagilight-mermaid-primary',
  accent: '--hagilight-mermaid-accent',
  primaryForeground: '--hagilight-mermaid-primary-foreground',
};

const PRESETS: readonly MermaidPreset[] = ['default', 'archify'];

const LIGHT_THEME: MermaidSemanticTheme = {
  mode: 'light',
  base: 'base',
  background: '#ffffff',
  foreground: '#17212b',
  primary: '#2563eb',
  primaryForeground: '#ffffff',
  accent: '#0f766e',
  success: '#166534',
  warning: '#92400e',
  danger: '#b91c1c',
  node: { fill: '#eff6ff', border: '#1d4ed8', text: '#17212b' },
  coreNode: { fill: '#dbeafe', border: '#1e40af', text: '#17212b' },
  cluster: { fill: '#f8fafc', border: '#64748b', text: '#17212b' },
  edge: { line: '#334155', label: '#17212b', arrow: '#1d4ed8' },
  series: DEFAULT_LIGHT_SERIES,
  onSeries: '#0b1220',
};

const DARK_THEME: MermaidSemanticTheme = {
  mode: 'dark',
  base: 'base',
  background: '#111827',
  foreground: '#f8fafc',
  primary: '#60a5fa',
  primaryForeground: '#111827',
  accent: '#5eead4',
  success: '#86efac',
  warning: '#fbbf24',
  danger: '#fca5a5',
  node: { fill: '#1e3a5f', border: '#93c5fd', text: '#f8fafc' },
  coreNode: { fill: '#1d4ed8', border: '#bfdbfe', text: '#ffffff' },
  cluster: { fill: '#1f2937', border: '#94a3b8', text: '#f8fafc' },
  edge: { line: '#cbd5e1', label: '#f8fafc', arrow: '#93c5fd' },
  series: DEFAULT_DARK_SERIES,
  onSeries: '#0b1220',
};

const ARCHIFY_LIGHT_THEME: MermaidSemanticTheme = {
  mode: 'light',
  base: 'base',
  background: '#f8fafc',
  foreground: '#0f172a',
  primary: '#0e7490',
  primaryForeground: '#ffffff',
  accent: '#0891b2',
  success: '#15803d',
  warning: '#a16207',
  danger: '#be123c',
  node: { fill: '#ffffff', border: '#0891b2', text: '#0f172a' },
  coreNode: { fill: '#cffafe', border: '#0891b2', text: '#164e63' },
  cluster: { fill: '#f1f5f9', border: '#94a3b8', text: '#0f172a' },
  edge: { line: '#475569', label: '#0f172a', arrow: '#0891b2' },
  series: ARCHIFY_LIGHT_SERIES,
  onSeries: '#0f172a',
};

const ARCHIFY_DARK_THEME: MermaidSemanticTheme = {
  mode: 'dark',
  base: 'base',
  background: '#020617',
  foreground: '#f8fafc',
  primary: '#22d3ee',
  primaryForeground: '#020617',
  accent: '#34d399',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#fb7185',
  node: { fill: '#0f172a', border: '#1e293b', text: '#f8fafc' },
  coreNode: { fill: '#083344', border: '#22d3ee', text: '#ecfeff' },
  cluster: { fill: '#0f172a', border: '#475569', text: '#f8fafc' },
  edge: { line: '#22d3ee', label: '#f8fafc', arrow: '#22d3ee' },
  series: ARCHIFY_DARK_SERIES,
  onSeries: '#020617',
};

export const MERMAID_LAYOUT_DEFAULTS: MermaidLayoutConfig = {
  nodeSpacing: 36,
  rankSpacing: 48,
  curve: 'basis',
  padding: 16,
  maxNodeWidth: 280,
  useMaxWidth: true,
};

const cache = new Map<string, MermaidConfig>();

/** Unknown names select the default preset, so a stale stored value never breaks rendering. */
export function resolvePreset(value: unknown): MermaidPreset {
  return PRESETS.includes(value as MermaidPreset) ? (value as MermaidPreset) : 'default';
}

/**
 * Paints one pixel and reads it back, so any CSS color the browser knows becomes `#rrggbb` (`rgba()` when translucent).
 * Reading `fillStyle` is not enough: browsers hand `oklch()` and `lab()` back unchanged. Null without a usable canvas,
 * or when the browser rejects the value.
 */
function paintColor(value: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    // A rejected value leaves fillStyle as it was, so two different starting colors tell it apart.
    context.fillStyle = '#000000';
    context.fillStyle = value;
    const first = context.fillStyle;
    context.fillStyle = '#ffffff';
    context.fillStyle = value;
    if (first !== context.fillStyle) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    if (a < 255) return `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`;
    return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return null;
  }
}

/** A color Mermaid's parser accepts, or null. Mermaid rejects newer functions such as `oklch()`. */
function toMermaidColor(value: string): string | null {
  if (!value) return null;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  return paintColor(value) ?? (/^#[0-9a-f]{3,8}$/i.test(value) || /^(?:rgb|rgba|hsl|hsla)\(/i.test(value) ? value : null);
}

function readCssToken(property: string): string | null {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return null;
  return toMermaidColor(getComputedStyle(document.documentElement).getPropertyValue(property).trim());
}

function luminance(color: string): number | null {
  const match = color.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  if (foregroundLuminance === null || backgroundLuminance === null) return 7;
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Resolves the site tokens for a mode into the semantic theme. Shared by Mermaid and Pele. When the page supplies a
 * background or primary color, node and cluster surfaces are tints of the page's own colors; otherwise the built-in
 * surfaces of the mode stay.
 */
export function buildTheme(mode: MermaidThemeMode, tokens: MermaidTokens): MermaidSemanticTheme {
  const fallback = mode === 'dark' ? DARK_THEME : LIGHT_THEME;
  const read = (role: MermaidTokenRole) => readCssToken(tokens[role] ?? TOKEN_PROPERTIES[role]);
  const siteBackground = read('background');
  const sitePrimary = read('primary');
  const background = siteBackground ?? fallback.background;
  const foreground = read('foreground') ?? fallback.foreground;
  const primary = sitePrimary ?? fallback.primary;
  const accent = read('accent') ?? fallback.accent;
  const primaryForeground = read('primaryForeground') ?? fallback.primaryForeground;
  // Low-contrast text falls back to the built-in foreground for the mode.
  const text = getContrastRatio(foreground, background) >= 4.5 ? foreground : fallback.foreground;
  const themed = siteBackground !== null || sitePrimary !== null;
  const dark = mode === 'dark';
  const tint = (amount: number) => mixColors(background, primary, amount);
  return {
    ...fallback,
    background,
    foreground: text,
    primary,
    accent,
    primaryForeground,
    node: { fill: themed ? tint(dark ? 0.2 : 0.1) : fallback.node.fill, border: primary, text },
    coreNode: themed
      ? { fill: tint(dark ? 0.34 : 0.2), border: primary, text }
      : { ...fallback.coreNode, border: primary, text: primaryForeground },
    cluster: themed
      ? { fill: mixColors(background, text, 0.05), border: mixColors(background, text, 0.35), text }
      : fallback.cluster,
    edge: { ...fallback.edge, line: text, arrow: primary, label: text },
  };
}

export function getMermaidSemanticTheme(
  mode: MermaidThemeMode,
  preset: MermaidPreset = 'default',
  options: MermaidThemeOptions = {},
): MermaidSemanticTheme {
  if (resolvePreset(preset) === 'archify') {
    return mode === 'dark' ? ARCHIFY_DARK_THEME : ARCHIFY_LIGHT_THEME;
  }
  return buildTheme(mode, options.tokens ?? {});
}

/**
 * Builds the Mermaid configuration for a mode and preset. Configurations are reused while the
 * resolved colors are unchanged, so a re-render with the same look does not rebuild the object.
 */
export function getMermaidThemeConfig(
  mode: MermaidThemeMode,
  preset: MermaidPreset = 'default',
  options: MermaidThemeOptions = {},
): MermaidConfig {
  const appliedPreset = resolvePreset(preset);
  const semantic = getMermaidSemanticTheme(mode, appliedPreset, options);
  const cacheKey = JSON.stringify([appliedPreset, semantic]);
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const themeVariables: NonNullable<MermaidConfig['themeVariables']> = {
    background: semantic.background,
    primaryColor: semantic.node.fill,
    mainBkg: semantic.node.fill,
    nodeBkg: semantic.node.fill,
    nodeBorder: semantic.node.border,
    primaryTextColor: semantic.node.text,
    primaryBorderColor: semantic.node.border,
    lineColor: semantic.edge.line,
    secondaryColor: semantic.coreNode.fill,
    secondaryBorderColor: semantic.coreNode.border,
    tertiaryColor: semantic.cluster.fill,
    tertiaryBorderColor: semantic.cluster.border,
    clusterBkg: semantic.cluster.fill,
    clusterBorder: semantic.cluster.border,
    labelBoxBkg: semantic.background,
    labelBoxBorderColor: semantic.cluster.border,
    fontFamily: 'inherit',
    fontSize: '14px',
    ...buildSeriesVariables(semantic),
  };
  // Mermaid derives the edge label plate from the secondary color, which reads as a stray block on the canvas.
  themeVariables.edgeLabelBackground = semantic.background;
  if (appliedPreset === 'archify') {
    Object.assign(themeVariables, {
      nodeTextColor: semantic.node.text,
      secondaryTextColor: semantic.coreNode.text,
      tertiaryTextColor: semantic.cluster.text,
      labelTextColor: semantic.edge.label,
      arrowheadColor: semantic.edge.arrow,
      defaultLinkColor: semantic.edge.line,
    });
  }
  // Mermaid's type omits the top-level useMaxWidth that some diagram types still read.
  const config: MermaidConfig & { useMaxWidth: boolean } = {
    theme: 'base',
    themeVariables,
    flowchart: MERMAID_LAYOUT_DEFAULTS,
    htmlLabels: true,
    startOnLoad: false,
    suppressErrorRendering: true,
    securityLevel: 'strict',
    // Keep this top-level setting for diagram types that read it here. The
    // flowchart renderer reads the explicit setting in the flowchart block.
    useMaxWidth: true,
    // Railroad terminals read their fill from secondBkg before secondaryColor. The base theme sets secondBkg to a
    // fixed light yellow, which stayed light in dark mode, so the terminal fill is set here from the same core role.
    railroad: { terminalFill: semantic.coreNode.fill },
  };
  cache.set(cacheKey, config);
  return config;
}

/** Drops every cached configuration, so the next call rebuilds from the current tokens. */
export function clearMermaidThemeConfigCache(): void {
  cache.clear();
}

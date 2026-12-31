/** Framework-free dark/light handling for site chrome. Safe to import on the server; the DOM is touched only inside calls. */
export type Theme = 'light' | 'dark';
export type ThemeMode = Theme | 'system';

export interface ThemeOptions {
  /** localStorage key. Defaults to `theme`. */
  storageKey?: string;
  /** Applied while nothing is stored. Without it the page's own default stands. */
  defaultMode?: ThemeMode;
}

/** Dispatched on `document` after a choice, with `{ mode, theme }`. */
export const THEME_EVENT = 'hagilight:themechange';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Also reads Starlight's `''` and `auto` as `system`. */
export function parseThemeMode(value: string | null | undefined): ThemeMode | undefined {
  if (value === 'light' || value === 'dark') return value;
  return value === 'system' || value === 'auto' || value === '' ? 'system' : undefined;
}

export function readThemeMode({ storageKey = 'theme', defaultMode }: ThemeOptions = {}): ThemeMode | undefined {
  try {
    return parseThemeMode(localStorage.getItem(storageKey)) ?? defaultMode;
  } catch {
    return defaultMode;
  }
}

export function resolveTheme(mode: ThemeMode): Theme {
  if (mode !== 'system') return mode;
  return matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

/** The theme on screen: what was applied, else what the system asks for. */
export function currentTheme(): Theme {
  const root = document.documentElement;
  return parseThemeMode(root.dataset.theme) === 'dark' || root.classList.contains('dark')
    ? 'dark'
    : root.dataset.theme === 'light' ? 'light' : resolveTheme('system');
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

export function restoreTheme(options: ThemeOptions = {}): void {
  const mode = readThemeMode(options);
  if (mode) applyTheme(resolveTheme(mode));
}

export function setThemeMode(mode: ThemeMode, { storageKey = 'theme' }: ThemeOptions = {}): void {
  const theme = resolveTheme(mode);
  applyTheme(theme);
  try {
    localStorage.setItem(storageKey, mode);
  } catch {
    // The choice still applies to this page when storage is blocked.
  }
  document.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { mode, theme } }));
}

export function nextThemeMode(current: ThemeMode, modes: readonly ThemeMode[] = ['light', 'dark']): ThemeMode {
  return modes[(modes.indexOf(current) + 1) % modes.length] ?? 'light';
}

/** Follows the system while the mode is `system`. Returns the cleanup. */
export function watchSystemTheme(options: ThemeOptions = {}): () => void {
  const query = matchMedia(DARK_QUERY);
  const update = () => {
    if (readThemeMode(options) === 'system') applyTheme(resolveTheme('system'));
  };
  query.addEventListener('change', update);
  return () => query.removeEventListener('change', update);
}

/** A classic script for `<head>` or right after the header, so a stored choice applies before paint. */
export function themeBootScript({ storageKey = 'theme', defaultMode }: ThemeOptions = {}): string {
  const args = [storageKey, defaultMode ?? null, DARK_QUERY].map((value) => JSON.stringify(value).replaceAll('<', '\\u003c'));
  return `((k,d,q)=>{let v;try{v=localStorage.getItem(k)}catch{}let m=v==='light'||v==='dark'?v:v==='system'||v==='auto'||v===''?'system':d;if(!m)return;if(m==='system')m=matchMedia(q).matches?'dark':'light';const r=document.documentElement;r.dataset.theme=m;r.classList.toggle('dark',m==='dark');r.style.colorScheme=m})(${args.join(',')})`;
}

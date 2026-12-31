/** Framework-free language menu data and the stored preference. */
import { normalizeSiteLocale } from './site-locale.js';

export interface LanguageEntry {
  lang: string;
  /** Defaults to the language's own name. */
  label?: string;
  /** Omit on sites that switch language in place. */
  href?: string;
  /** Defaults to matching the locale. */
  current?: boolean;
}

export interface LanguageItem extends LanguageEntry {
  label: string;
  current: boolean;
}

/** Dispatched on `document` when a reader picks a language, with `{ lang }`. */
export const LANGUAGE_EVENT = 'hagilight:languagechange';

export const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  'zh-CN': '简体中文', 'zh-Hant': '繁體中文', 'en-US': 'English', 'ja-JP': '日本語', 'ko-KR': '한국어',
  'de-DE': 'Deutsch', 'fr-FR': 'Français', 'es-ES': 'Español', 'pt-BR': 'Português', 'ru-RU': 'Русский',
};

/** A plain string is a language tag. At most one entry comes back current. */
export function resolveLanguages(entries: readonly (string | LanguageEntry)[], locale?: string | null): LanguageItem[] {
  const list = entries.map((entry) => (typeof entry === 'string' ? { lang: entry } : entry));
  const wanted = normalizeSiteLocale(locale);
  const found = list.find((entry) => entry.current)
    ?? list.find((entry) => entry.current === undefined && entry.lang.toLowerCase() === locale?.toLowerCase())
    ?? list.find((entry) => entry.current === undefined && normalizeSiteLocale(entry.lang) === wanted);
  return list.map((entry) => ({
    ...entry,
    label: entry.label ?? LANGUAGE_NAMES[entry.lang] ?? LANGUAGE_NAMES[normalizeSiteLocale(entry.lang)]!,
    current: entry === found,
  }));
}

export function readLanguagePreference(storageKey: string): string | undefined {
  try {
    return localStorage.getItem(storageKey) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Stores the pick when a key is given, then announces it. */
export function selectLanguage(lang: string, storageKey?: string): void {
  if (storageKey) {
    try {
      localStorage.setItem(storageKey, lang);
    } catch {
      // Switching must work when storage is blocked.
    }
  }
  document.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: { lang } }));
}

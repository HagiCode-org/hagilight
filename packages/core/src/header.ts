import { siteLinkGaAttributes, type GaEventAttributes } from './analytics-events.js';
import { pickFooterBrandLinks } from './footer-brand.js';
import { withCampaignUtm } from './link-policy.js';
import { resolveLanguages, type LanguageEntry } from './language.js';
import { resolveSiteLinks, type ExtraSiteLink, type SiteLink, type SiteLinksOptions } from './links.js';

type Localized = string | Readonly<Record<string, string>>;

export interface HeaderBrand {
  /** Defaults to `HagiCode`. */
  name?: Localized;
  /** A second, quieter line. */
  subtitle?: Localized;
  href?: string;
  /** Image URL. Omitted shows the name's first character as a placeholder; `false` shows none. */
  logo?: string | false;
  /** Used instead of `logo` under the dark theme. */
  logoDark?: string;
}

export interface HeaderOptions {
  links?: SiteLinksOptions;
  /** Replaces the default Home, Blog and Support links. `[]` renders no navigation. */
  nav?: readonly ExtraSiteLink[];
  /** The page being rendered; a link to this page gets `current`. */
  currentUrl?: string | URL;
  /** Marks this `href` as current instead, for section links on subpages. */
  currentHref?: string;
  brand?: HeaderBrand;
  /** The built-in Download and Product Docs buttons pointing to HagiCode. Defaults to `true`. */
  hagicode?: boolean;
  /** The GitHub icon link. Defaults to `true`; `hagicode: false` removes it too. */
  github?: boolean;
  /** The language menu; omit it on single-language sites. */
  languages?: readonly (string | LanguageEntry)[];
}

export type HeaderLink = SiteLink & { current: boolean; analytics: Partial<GaEventAttributes> };


// Order: navigation, menu, language, theme, light, dark, system.
const copy: Record<string, readonly [string, string, string, string, string, string, string]> = {
  'zh-CN': ['主导航', '菜单', '语言', '切换深色与浅色主题', '浅色', '深色', '跟随系统'],
  'zh-Hant': ['主導覽', '選單', '語言', '切換深色與淺色主題', '淺色', '深色', '跟隨系統'],
  'en-US': ['Main navigation', 'Menu', 'Language', 'Switch between dark and light theme', 'Light', 'Dark', 'System'],
  'ja-JP': ['メインナビゲーション', 'メニュー', '言語', 'ダークとライトのテーマを切り替える', 'ライト', 'ダーク', 'システム'],
  'ko-KR': ['주 메뉴', '메뉴', '언어', '어두운 테마와 밝은 테마 전환', '밝게', '어둡게', '시스템'],
  'de-DE': ['Hauptnavigation', 'Menü', 'Sprache', 'Zwischen dunklem und hellem Design wechseln', 'Hell', 'Dunkel', 'System'],
  'fr-FR': ['Navigation principale', 'Menu', 'Langue', 'Basculer entre thème sombre et clair', 'Clair', 'Sombre', 'Système'],
  'es-ES': ['Navegación principal', 'Menú', 'Idioma', 'Cambiar entre tema oscuro y claro', 'Claro', 'Oscuro', 'Sistema'],
  'pt-BR': ['Navegação principal', 'Menu', 'Idioma', 'Alternar entre tema escuro e claro', 'Claro', 'Escuro', 'Sistema'],
  'ru-RU': ['Основная навигация', 'Меню', 'Язык', 'Переключить тёмную и светлую тему', 'Светлая', 'Тёмная', 'Системная'],
};

function samePage(href: string, currentUrl: string | URL): boolean {
  try {
    const current = new URL(currentUrl);
    const target = new URL(href, current);
    const path = (url: URL) => url.pathname.replace(/(?:index)?(?:\.html)?\/*$/u, '') || '/';
    return target.origin === current.origin && path(target) === path(current) && !target.hash;
  } catch {
    return false;
  }
}

function localize(value: Localized, locale: string): string {
  return typeof value === 'string' ? value : value[locale] ?? value['en-US'] ?? Object.values(value)[0] ?? '';
}

function originOf(siteUrl?: string): string | undefined {
  try {
    return siteUrl ? new URL(siteUrl).origin : undefined;
  } catch {
    return undefined;
  }
}

export function resolveHeader(locale?: string | null, options: HeaderOptions = {}) {
  const { links = {}, nav, currentUrl, currentHref, brand = {}, languages = [], hagicode = true, github = true } = options;
  const resolved = resolveSiteLinks(locale, nav === undefined
    ? links
    : { ...links, extraLinks: { ...links.extraLinks, header: nav } });
  // Custom entries resolve after the catalog ones, so the tail is exactly `nav`.
  const entries = nav === undefined ? resolved.header : resolved.header.slice(resolved.header.length - nav.length);
  const text = copy[resolved.locale] ?? copy['en-US']!;
  // The same pair as the footer's brand block, so `overrides`, `removeLinks.quick` and `siteId` apply.
  const { primary, secondary } = pickFooterBrandLinks(resolved.quick);
  const action = (link: SiteLink, primary = false) => ({
    ...link,
    href: links.siteId
      ? withCampaignUtm(link.untaggedHref ?? link.href, {
        siteId: links.siteId, medium: 'header', campaign: link.id, content: 'header', origin: originOf(links.siteUrl),
      })
      : link.href,
    primary,
    analytics: siteLinkGaAttributes(link, 'header'),
  });
  const actions = (hagicode ? [primary, secondary] : [])
    .flatMap((link) => (link === undefined ? [] : [action(link, link === primary)]));
  const repository = hagicode && github ? resolved.community.find((link) => link.id === 'github') : undefined;
  const name = localize(brand.name ?? 'HagiCode', resolved.locale);
  return {
    locale: resolved.locale,
    labels: {
      navigation: text[0], menu: text[1], language: text[2], theme: text[3],
      modes: { light: text[4], dark: text[5], system: text[6] },
    },
    brand: {
      name,
      subtitle: brand.subtitle === undefined ? undefined : localize(brand.subtitle, resolved.locale),
      href: brand.href,
      logo: brand.logo || undefined,
      logoDark: brand.logoDark,
      placeholder: brand.logo === undefined ? Array.from(name.trim())[0]?.toUpperCase() : undefined,
    },
    actions,
    github: repository && action(repository),
    languages: resolveLanguages(languages, locale),
    nav: entries.map((link): HeaderLink => ({
      ...link,
      analytics: siteLinkGaAttributes(link, 'header'),
      current: currentHref !== undefined
        ? link.href === currentHref
        : currentUrl !== undefined && samePage(link.href, currentUrl),
    })),
  };
}

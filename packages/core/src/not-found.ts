/**
 * The default 404 page shared by the Astro, Starlight and Docusaurus packages: a tiny page that counts down
 * and forwards the visitor to the HagiCode index. Browser-safe, because the page script imports it, so it
 * must not touch Node APIs.
 */

/** Where a 404 forwards to unless a site names its own destination. */
export const NOT_FOUND_DEFAULT_DESTINATION = 'https://index.hagicode.com/';
/** Countdown length in seconds. */
export const NOT_FOUND_DEFAULT_SECONDS = 5;
export const NOT_FOUND_MAX_SECONDS = 60;
export const DEFAULT_NOT_FOUND_LANGUAGE = 'en';

export interface NotFoundCopy {
  /** Browser tab title. Starts with `404` so llms.txt generation never lists the page. */
  title: string;
  heading: string;
  /** The explanation under the heading. */
  message: string;
  /** The countdown line; `{seconds}` is replaced on every tick. */
  countdown: string;
  /** The link that forwards immediately. */
  now: string;
  /** The button that cancels the countdown. */
  stay: string;
  /** The link to this site's home, shown once the countdown is cancelled or switched off. */
  home: string;
}

const copy: Record<string, NotFoundCopy> = {
  de: {
    title: '404 – Seite nicht gefunden',
    heading: 'Seite nicht gefunden',
    message: 'Die Seite existiert nicht oder wurde verschoben.',
    countdown: 'Weiterleitung zur HagiCode-Startseite in {seconds} s.',
    now: 'Jetzt weiter',
    stay: 'Hier bleiben',
    home: 'Zur Startseite',
  },
  en: {
    title: '404 – Page not found',
    heading: 'Page not found',
    message: 'This page does not exist or has been moved.',
    countdown: 'Taking you to the HagiCode index in {seconds} s.',
    now: 'Go now',
    stay: 'Stay here',
    home: 'Back to home',
  },
  es: {
    title: '404 – Página no encontrada',
    heading: 'Página no encontrada',
    message: 'La página no existe o se ha movido.',
    countdown: 'Te llevamos al índice de HagiCode en {seconds} s.',
    now: 'Ir ahora',
    stay: 'Quedarme aquí',
    home: 'Volver al inicio',
  },
  fr: {
    title: '404 – Page introuvable',
    heading: 'Page introuvable',
    message: 'Cette page n’existe pas ou a été déplacée.',
    countdown: 'Redirection vers l’index HagiCode dans {seconds} s.',
    now: 'Y aller maintenant',
    stay: 'Rester ici',
    home: 'Retour à l’accueil',
  },
  ja: {
    title: '404 – ページが見つかりません',
    heading: 'ページが見つかりません',
    message: 'このページは存在しないか、移動しました。',
    countdown: '{seconds} 秒後に HagiCode のインデックスへ移動します。',
    now: '今すぐ移動',
    stay: 'このページに留まる',
    home: 'ホームに戻る',
  },
  ko: {
    title: '404 – 페이지를 찾을 수 없습니다',
    heading: '페이지를 찾을 수 없습니다',
    message: '이 페이지가 없거나 이동되었습니다.',
    countdown: '{seconds}초 후 HagiCode 인덱스로 이동합니다.',
    now: '지금 이동',
    stay: '이 페이지에 머물기',
    home: '홈으로 돌아가기',
  },
  pt: {
    title: '404 – Página não encontrada',
    heading: 'Página não encontrada',
    message: 'Esta página não existe ou foi movida.',
    countdown: 'Levando você ao índice do HagiCode em {seconds} s.',
    now: 'Ir agora',
    stay: 'Ficar aqui',
    home: 'Voltar ao início',
  },
  ru: {
    title: '404 – Страница не найдена',
    heading: 'Страница не найдена',
    message: 'Такой страницы нет, или она была перемещена.',
    countdown: 'Переход на главную HagiCode через {seconds} с.',
    now: 'Перейти сейчас',
    stay: 'Остаться здесь',
    home: 'На главную',
  },
  'zh-cn': {
    title: '404 – 页面未找到',
    heading: '页面未找到',
    message: '该页面不存在，或已被移动。',
    countdown: '{seconds} 秒后跳转到 HagiCode 首页。',
    now: '立即跳转',
    stay: '留在此页',
    home: '返回首页',
  },
  'zh-hant': {
    title: '404 – 找不到頁面',
    heading: '找不到頁面',
    message: '該頁面不存在，或已被移動。',
    countdown: '{seconds} 秒後跳轉到 HagiCode 首頁。',
    now: '立即跳轉',
    stay: '留在此頁',
    home: '返回首頁',
  },
};

/** Every language the page can render, as lowercase catalog keys. */
export const NOT_FOUND_LANGUAGES: readonly string[] = Object.keys(copy);

/**
 * Map a BCP 47 tag or locale path segment to a catalog key. `zh-TW`, `zh-HK` and `zh-Hant` resolve to
 * Traditional Chinese, other `zh` tags to Simplified, and an unknown language to `undefined`.
 */
export function resolveNotFoundLanguage(tag: string | null | undefined): string | undefined {
  const normalized = tag?.trim().replaceAll('_', '-').toLowerCase();
  if (!normalized) return undefined;
  if (normalized in copy) return normalized;
  if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/u.test(normalized)) return 'zh-hant';
  const primary = normalized.split('-')[0]!;
  if (primary === 'zh') return 'zh-cn';
  return primary in copy ? primary : undefined;
}

export function getNotFoundCopy(tag: string | null | undefined): NotFoundCopy {
  return copy[resolveNotFoundLanguage(tag) ?? DEFAULT_NOT_FOUND_LANGUAGE]!;
}

export interface NotFoundRequestLocale {
  /** Catalog key for the locale segment of the missing URL. */
  language: string;
  /** The segment as written in the URL, used to build the localized home link. */
  segment: string;
}

/**
 * Read the locale segment from the first path segment after `base`, for example `/zh-CN/missing`.
 * Returns `undefined` when the path has no locale segment the catalog knows.
 */
export function resolveRequestLocale(pathname: string, base = '/'): NotFoundRequestLocale | undefined {
  const prefix = `/${base.split('/').filter(Boolean).join('/')}`.replace(/^\/$/u, '');
  if (prefix && pathname !== prefix && !pathname.startsWith(`${prefix}/`)) return undefined;
  const segment = pathname.slice(prefix.length).split('/').filter(Boolean)[0];
  if (!segment) return undefined;
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // A malformed escape cannot be a locale segment.
    return undefined;
  }
  // Language, optional 4-letter script, optional region: `de`, `zh-CN`, `zh-Hant`, `pt-BR`. A page such as `/de-facto/` is not a locale.
  if (!/^[a-z]{2}(?:[-_][a-z]{4})?(?:[-_](?:[a-z]{2}|\d{3}))?$/iu.test(decoded)) return undefined;
  const language = resolveNotFoundLanguage(decoded);
  return language ? { language, segment } : undefined;
}

/** The home link for the page: the site root, or the root of the locale named in the URL. */
export function getNotFoundHomeHref(base: string, locale?: NotFoundRequestLocale): string {
  const root = `/${base.split('/').filter(Boolean).join('/')}`.replace(/\/$/u, '');
  return locale ? `${root}/${locale.segment}/` : `${root}/`;
}

export interface NotFoundRedirectOptions {
  /** Defaults to `true`. `false` keeps the 404 page and turns the countdown and redirect off. */
  enabled?: boolean;
  /** Absolute HTTP(S) URL or a site path starting with `/`. Defaults to the HagiCode index. */
  destination?: string;
  /** Whole seconds, 1 to 60. Defaults to 5. */
  seconds?: number;
}

export interface ResolvedNotFoundRedirect {
  enabled: boolean;
  destination: string;
  seconds: number;
}

/** Validate the `redirect` option shared by the three packages. `label` names the option in errors. */
export function resolveNotFoundRedirect(input: unknown, label = 'notFound.redirect'): ResolvedNotFoundRedirect {
  if (input === undefined || input === true) {
    return { enabled: true, destination: NOT_FOUND_DEFAULT_DESTINATION, seconds: NOT_FOUND_DEFAULT_SECONDS };
  }
  if (input === false) {
    return { enabled: false, destination: NOT_FOUND_DEFAULT_DESTINATION, seconds: NOT_FOUND_DEFAULT_SECONDS };
  }
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError(`Hagilight ${label} must be a boolean or an options object.`);
  }
  const { enabled, destination, seconds } = input as NotFoundRedirectOptions;
  if (enabled !== undefined && typeof enabled !== 'boolean') {
    throw new TypeError(`Hagilight ${label}.enabled must be a boolean.`);
  }
  let resolvedDestination = NOT_FOUND_DEFAULT_DESTINATION;
  if (destination !== undefined) {
    if (typeof destination !== 'string' || !isSafeDestination(destination.trim())) {
      throw new TypeError(`Hagilight ${label}.destination must be an absolute HTTP(S) URL or a path starting with "/".`);
    }
    resolvedDestination = destination.trim();
  }
  let resolvedSeconds = NOT_FOUND_DEFAULT_SECONDS;
  if (seconds !== undefined) {
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > NOT_FOUND_MAX_SECONDS) {
      throw new TypeError(`Hagilight ${label}.seconds must be a whole number from 1 to ${NOT_FOUND_MAX_SECONDS}.`);
    }
    resolvedSeconds = seconds;
  }
  return { enabled: enabled !== false, destination: resolvedDestination, seconds: resolvedSeconds };
}

/** Absolute HTTP(S) URLs and single-slash site paths pass; `javascript:`, `data:` and `//host` do not. */
export function isSafeDestination(value: string): boolean {
  if (value.startsWith('/')) return !value.startsWith('//') && !value.startsWith('/\\');
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatNotFoundCountdown(template: string, seconds: number): string {
  return template.replaceAll('{seconds}', String(seconds));
}

export interface NotFoundCountdownOptions {
  destination: string;
  seconds: number;
  /** The countdown template for the current language. */
  template: string;
  /** Test seam: the window the countdown runs against. */
  win?: Pick<Window, 'location' | 'setInterval' | 'clearInterval'>;
  now?: () => number;
}

export interface NotFoundCountdown {
  /** Stops the countdown and shows the home link. */
  cancel(): void;
}

const hide = (node: Element | null | undefined, hidden: boolean): void => {
  if (node instanceof HTMLElement) node.hidden = hidden;
};

/**
 * Drive the countdown on a page built from `data-nf` hooks: `countdown` (text), `now` (link), `stay`
 * (button) and `home` (link, shown after a cancel). The deadline is a clock time, so a background tab that
 * throttles timers still forwards on time when it wakes.
 */
export function startNotFoundCountdown(root: ParentNode, options: NotFoundCountdownOptions): NotFoundCountdown {
  const win = options.win ?? window;
  const now = options.now ?? Date.now;
  const countdown = root.querySelector('[data-nf="countdown"]');
  const goNow = root.querySelector('[data-nf="now"]');
  const stay = root.querySelector('[data-nf="stay"]');
  const home = root.querySelector('[data-nf="home"]');
  const deadline = now() + options.seconds * 1000;
  let timer: ReturnType<Window['setInterval']> | undefined;
  let done = false;

  const stop = (): void => {
    done = true;
    if (timer !== undefined) win.clearInterval(timer);
  };
  const render = (seconds: number): void => {
    if (countdown) countdown.textContent = formatNotFoundCountdown(options.template, seconds);
  };
  const tick = (): void => {
    if (done) return;
    const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
    render(remaining);
    if (remaining === 0) {
      stop();
      win.location.replace(options.destination);
    }
  };

  if (goNow instanceof HTMLAnchorElement) goNow.href = options.destination;
  hide(goNow, false);
  hide(stay, false);
  hide(countdown, false);
  hide(home, true);
  render(options.seconds);
  timer = win.setInterval(tick, 250);

  const cancel = (): void => {
    stop();
    hide(countdown, true);
    hide(goNow, true);
    hide(stay, true);
    hide(home, false);
  };
  stay?.addEventListener('click', cancel);
  return { cancel };
}

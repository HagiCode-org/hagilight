/**
 * Node-only Vite plugins for an app whose pages come from Vite's `index.html`: analytics with consent, and a boot
 * splash for the time the bundle takes to load.
 * Astro renders its own HTML and never runs `transformIndexHtml`, so Astro sites use the Astro integrations.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { analyticsTags, resolveAnalytics, type AnalyticsOptions, type ResolvedAnalytics } from './analytics-setup.js';
import { resolveSplashConfig, splashImageUrl, type SplashOverrides } from './splash-images.js';

export type {
  AnalyticsOptions,
  ConsentOptions,
  FiftyOneLaOptions,
  GoogleAnalyticsOptions,
  PostHogOptions,
} from './analytics-setup.js';

export interface HagilightAnalyticsViteOptions {
  /** The same option the Docusaurus plugin takes. Omitted enables all three providers with the HagiCode IDs. */
  analytics?: AnalyticsOptions;
  /** PostHog `site_id`. Defaults to the hostname the page is served from. */
  siteId?: string;
}

const ENTRY_ID = 'virtual:hagilight/analytics';
const STYLES_ID = 'virtual:hagilight/consent.css';

const invalid = (path: string, reason: string): TypeError =>
  new TypeError(`@hagicode/hagilight-core/vite option "${path}" ${reason}.`);

/** A sibling module as an import specifier; forward slashes keep Windows paths valid. */
function moduleSpecifier(name: string): string {
  return JSON.stringify(fileURLToPath(new URL(name, import.meta.url)).replace(/\\/gu, '/'));
}

/** The popup's rules live in `CookieConsent.astro`; reading them there keeps one copy. */
function consentStyles(): string {
  const source = readFileSync(new URL('../CookieConsent.astro', import.meta.url), 'utf8');
  const styles = /<style is:global>([\s\S]*?)<\/style>/u.exec(source)?.[1];
  if (!styles) throw new Error('@hagicode/hagilight-core/vite: CookieConsent.astro has no global style block.');
  return styles;
}

/** The browser entry: it mounts consent and the click listeners, and never initializes a provider itself. */
function clientEntry({ googleAnalyticsId, posthogApiKey, consent }: ResolvedAnalytics): string {
  const lines: string[] = [];
  if (consent.enabled) {
    lines.push(
      `import ${JSON.stringify(STYLES_ID)};`,
      `import { mountConsent } from ${moduleSpecifier('./consent-mount.js')};`,
      'mountConsent();',
    );
  }
  if (googleAnalyticsId !== undefined) {
    lines.push(
      `import { installGaEventTracking } from ${moduleSpecifier('./analytics-events.js')};`,
      'installGaEventTracking();',
    );
  }
  // With consent on, `mountConsent` installs the PostHog listeners from the grant.
  if (posthogApiKey !== undefined && !consent.enabled) {
    lines.push(
      `import { installPostHogClickTracking } from ${moduleSpecifier('./posthog-events.js')};`,
      `import { installPostHogInteractions } from ${moduleSpecifier('./posthog-interactions.js')};`,
      'installPostHogClickTracking();',
      'installPostHogInteractions();',
    );
  }
  return lines.join('\n');
}

/**
 * Adds analytics to every HTML entry of a production build. Dev servers and non-production builds get nothing,
 * like the other Hagilight integrations.
 */
export function hagilightAnalytics(options: HagilightAnalyticsViteOptions = {}): Plugin {
  const analytics = resolveAnalytics(options.analytics, invalid);
  if (options.siteId !== undefined && typeof options.siteId !== 'string') throw invalid('siteId', 'must be a string');
  const version = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
  const tags = analyticsTags(analytics, { posthog: { framework: 'vite', version, siteId: options.siteId } });
  let production = false;

  return {
    name: 'hagilight:analytics',
    apply: 'build',
    configResolved(config) {
      production = config.isProduction;
    },
    resolveId(id) {
      if (id === ENTRY_ID || id === STYLES_ID) return `\0${id}`;
      return undefined;
    },
    load(id) {
      if (id === `\0${ENTRY_ID}`) return clientEntry(analytics);
      if (id === `\0${STYLES_ID}`) return consentStyles();
      return undefined;
    },
    transformIndexHtml: {
      // Before Vite reads the HTML, so the entry script is bundled with the app.
      order: 'pre',
      handler() {
        if (!production || tags.length === 0) return undefined;
        return [
          ...tags.map(({ tag, attributes, body }) => ({
            tag,
            ...(attributes ? { attrs: attributes } : {}),
            ...(body === undefined ? {} : { children: body }),
            injectTo: 'head' as const,
          })),
          { tag: 'script', attrs: { type: 'module', src: ENTRY_ID }, injectTo: 'head' as const },
        ];
      },
    },
  };
}

export interface HagilightBootSplashViteOptions {
  /** The name shown under the image. */
  siteName: string;
  /** The shell element's id, for an app that takes the shell over by id. Defaults to `hagilight-boot-splash`. */
  id?: string;
  /** Overrides the image host, prefix or collection size. Omitted uses the img-gen `startup-splash` collection. */
  splash?: SplashOverrides;
}

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/gu, (char) => `&#${char.charCodeAt(0)};`);

/** Adds `origin` to the images a CSP `<meta>` allows. A policy that limits neither images nor the default stays as is. */
function allowImages(html: string, origin: string): string {
  return html.replace(/(http-equiv="Content-Security-Policy"\s+content=")([^"]*)"/u, (_, start: string, policy: string) => {
    const parts = policy.split(';').map((part) => part.trim()).filter(Boolean);
    const images = parts.findIndex((part) => /^img-src\s/u.test(part));
    const fallback = parts.find((part) => /^default-src\s/u.test(part));
    if (images >= 0) parts[images] += ` ${origin}`;
    else if (fallback) parts.push(`${fallback.replace(/^default-src/u, 'img-src')} ${origin}`);
    return `${start}${parts.join('; ')}"`;
  });
}

function bootSplashMarkup(id: string, siteName: string, address: string, count: number): string {
  const root = '.hagilight-boot-splash';
  return `<style>
${root} { position: fixed; inset: 0; z-index: 9999; overflow: hidden; background: #111827; color: #f8fafc; font-family: system-ui, sans-serif; }
${root} .product-splash-frame { position: absolute; inset: 0; }
${root} img { width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 300ms ease-out; }
${root}[data-product-splash-state='ready'] img { opacity: 1; }
${root} .hagilight-boot-caption { position: absolute; inset: auto 0 0; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 64px 16px 32px; background: linear-gradient(transparent, rgb(17 24 39 / 0.85)); }
${root} .brand-text { font-size: 24px; font-weight: 700; }
${root} .loading-indicator { width: 18px; height: 18px; border: 2px solid rgb(248 250 252 / 0.25); border-top-color: #f8fafc; border-radius: 50%; animation: hagilight-boot-spin 1s linear infinite; }
@keyframes hagilight-boot-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { ${root} img { transition: none; } ${root} .loading-indicator { animation: none; } }
</style>
<div id="${escapeHtml(id)}" class="hagilight-boot-splash" data-product-splash-state="pending">
<div class="product-splash-frame product-splash-link" aria-hidden="true"><img alt="" decoding="async" fetchpriority="high"></div>
<div class="hagilight-boot-caption"><span class="brand-text">${escapeHtml(siteName)}</span><span class="loading-indicator" aria-hidden="true"></span></div>
</div>
<script>
(() => {
  const shell = document.currentScript.previousElementSibling;
  const image = shell.querySelector('img');
  image.onload = () => { shell.dataset.productSplashState = 'ready'; };
  image.onerror = () => { shell.dataset.productSplashState = 'failed'; image.remove(); };
  const index = 1 + Math.floor(Math.random() * ${count});
  image.src = ${JSON.stringify(address).replace(/</gu, '\\u003c')} + String(index).padStart(3, '0') + '.avif';
})();
</script>`;
}

/**
 * Shows one of the default startup images in `<div id="root"></div>` until the app renders, in place of a white page.
 * React's `createRoot().render()` replaces the content of its container, so the app needs no code to remove it.
 * The script is inline and classic: a module script would be bundled with the app and run only after the download it
 * is meant to cover. A CSP must therefore allow inline script and style; the image origin is added to a CSP `<meta>`.
 */
export function hagilightBootSplash(options: HagilightBootSplashViteOptions): Plugin {
  const { siteName, id = 'hagilight-boot-splash' } = options ?? {};
  if (typeof siteName !== 'string' || !siteName.trim()) throw invalid('siteName', 'must be a non-empty string');
  if (typeof id !== 'string' || !id.trim()) throw invalid('id', 'must be a non-empty string');
  const config = resolveSplashConfig(options.splash)!;
  const address = splashImageUrl(1, config).replace(/001\.avif$/u, '');
  const markup = bootSplashMarkup(id, siteName, address, config.count);

  return {
    name: 'hagilight:boot-splash',
    transformIndexHtml: {
      // After Vite has processed the HTML, so the inline script and the empty `<img>` are left alone.
      order: 'post',
      handler(html) {
        const mount = /(<div id="root"[^>]*>)\s*(<\/div>)/u;
        if (!mount.test(html)) throw new Error('@hagicode/hagilight-core/vite: index.html has no empty <div id="root">.');
        return allowImages(html, new URL(config.baseUrl).origin)
          .replace(mount, (_, open: string, close: string) => `${open}${markup}${close}`);
      },
    },
  };
}

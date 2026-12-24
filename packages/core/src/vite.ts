/**
 * Node-only Vite plugin: analytics and consent for an app whose pages come from Vite's `index.html`.
 * Astro renders its own HTML and never runs `transformIndexHtml`, so Astro sites use the Astro integrations.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { analyticsTags, resolveAnalytics, type AnalyticsOptions, type ResolvedAnalytics } from './analytics-setup.js';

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

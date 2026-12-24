/**
 * Analytics provider options and the head tags they produce, shared by the adapters that write a page head
 * (the Docusaurus plugin and the Vite plugin). Browser-safe: no Node, Astro, Docusaurus or Vite imports.
 */
import {
  CONSENT_DESCRIPTOR_ID,
  consentDescriptor,
  resolveRegionalOptions,
  validatePolicyVersion,
  validatePrivacyUrl,
  type ConsentPopupOptions,
  type RegionalPopupOptions,
} from './consent-markup.js';
import {
  DEFAULT_POSTHOG_API_KEY,
  POSTHOG_API_KEY_PATTERN,
  posthogInitScript,
  type PostHogSearchQueryMode,
  type PostHogSiteContext,
} from './posthog.js';

export const DEFAULT_GOOGLE_ANALYTICS_ID = 'G-EN03FMT2Q4';
export const DEFAULT_FIFTY_ONE_LA_ID = 'L6b88a5yK4h2Xnci';
export const GOOGLE_ANALYTICS_ID_PATTERN = /^G-[A-Z0-9]+$/u;
export const FIFTY_ONE_LA_ID_PATTERN = /^[A-Za-z0-9_-]+$/u;

export interface GoogleAnalyticsOptions {
  enabled?: boolean;
  measurementId?: string;
}

export interface FiftyOneLaOptions {
  enabled?: boolean;
  siteId?: string;
}

export type PostHogSearchQueryOption = PostHogSearchQueryMode;

export interface PostHogOptions {
  enabled?: boolean;
  apiKey?: string;
  /** `zero-results` sends search text only for searches with no results. Defaults to `off`; never changes enablement. */
  searchQuery?: PostHogSearchQueryOption;
}

export interface ConsentOptions {
  /** Defaults to on when any analytics provider is enabled. `false` restores immediate loading. */
  enabled?: boolean;
  /** An absolute HTTP(S) URL or a site-relative path. Omitted means the details have no privacy link. */
  privacyUrl?: string;
  /** Defaults to `1`. Changing it asks every visitor again. */
  policyVersion?: string;
  /** `default` applies the built-in country set; a list of ISO 3166-1 alpha-2 codes replaces it. Setting it enables regional consent. */
  regions?: 'default' | readonly string[];
  /** One ISO 3166-1 alpha-2 code for every visitor. Needs `regions`. */
  countryCode?: string;
  /** The name of a function defined on `window`, such as "siteRegion". Needs `regions`. */
  regionHook?: string;
  /** `requiredOnly` (default) shows the settings entry only where consent is required. `always` shows it everywhere. Needs `regions`. */
  settingsEntry?: 'requiredOnly' | 'always';
  /** `optIn` (default) offers session replay as a separate choice. `projectDefault` or `off` change that. Needs `regions`. */
  sessionReplay?: 'optIn' | 'projectDefault' | 'off';
}

export interface AnalyticsOptions {
  googleAnalytics?: GoogleAnalyticsOptions;
  fiftyOneLa?: FiftyOneLaOptions;
  posthog?: PostHogOptions;
  consent?: ConsentOptions;
}

export interface ResolvedConsentOptions {
  enabled: boolean;
  privacyUrl: string | undefined;
  policyVersion: string;
  providers: ConsentPopupOptions['providers'];
  /** Set only when a regional option is given; its absence keeps the global consent output unchanged. */
  regional: RegionalPopupOptions | undefined;
}

export interface ResolvedAnalytics {
  googleAnalyticsId: string | undefined;
  fiftyOneLaId: string | undefined;
  posthogApiKey: string | undefined;
  posthogSearchQuery: PostHogSearchQueryOption;
  consent: ResolvedConsentOptions;
}

/** Builds the adapter's own error, so each one names itself and the option path. */
export type OptionError = (path: string, reason: string) => Error;

function objectOption(value: unknown, path: string, invalid: OptionError): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalid(path, 'must be an object');
  return value as Record<string, unknown>;
}

function booleanOption(value: unknown, path: string, invalid: OptionError): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw invalid(path, 'must be a boolean');
  return value;
}

/** Omitted options enable the provider with the HagiCode default; a supplied object must name an id or `enabled`. */
function resolveProvider(
  value: unknown,
  path: string,
  idKey: 'measurementId' | 'siteId' | 'apiKey',
  pattern: RegExp,
  defaultId: string,
  invalid: OptionError,
): string | undefined {
  if (value === undefined) return defaultId;
  const group = objectOption(value, path, invalid);
  const enabled = booleanOption(group.enabled, `${path}.enabled`, invalid) ?? Boolean(group[idKey]);
  if (!enabled) return undefined;

  const id = group[idKey];
  const idPath = `${path}.${idKey}`;
  if (typeof id !== 'string' || !id.trim()) throw invalid(idPath, 'is required while the provider is enabled');
  if (!pattern.test(id)) throw invalid(idPath, 'has an invalid format');
  return id;
}

function resolvePostHogSearchQuery(value: unknown, invalid: OptionError): PostHogSearchQueryOption {
  if (value === undefined) return 'off';
  const mode = objectOption(value, 'analytics.posthog', invalid).searchQuery;
  if (mode === undefined || mode === 'off') return 'off';
  if (mode === 'zero-results') return mode;
  throw invalid('analytics.posthog.searchQuery', 'must be one of: off, zero-results');
}

/**
 * Removes `searchQuery` before provider resolution, because it never changes whether PostHog is enabled.
 * An object that held only `searchQuery` therefore counts as omitted, so the default key stays on.
 */
function providerOptionsWithoutSearchQuery(value: unknown): unknown {
  if (value === undefined || typeof value !== 'object' || value === null || !Object.hasOwn(value, 'searchQuery')) return value;
  const { searchQuery: _searchQuery, ...rest } = value as Record<string, unknown>;
  return Object.keys(rest).length === 0 ? undefined : rest;
}

/**
 * Validates the `analytics` option. Consent is on by default whenever a provider is enabled; `enabled: false`
 * restores immediate loading. Invalid consent values throw from the core validators, which name the option.
 */
export function resolveAnalytics(value: unknown, invalid: OptionError): ResolvedAnalytics {
  const analytics = value === undefined ? {} : objectOption(value, 'analytics', invalid);

  const googleAnalyticsId = resolveProvider(
    analytics.googleAnalytics,
    'analytics.googleAnalytics',
    'measurementId',
    GOOGLE_ANALYTICS_ID_PATTERN,
    DEFAULT_GOOGLE_ANALYTICS_ID,
    invalid,
  );
  const fiftyOneLaId = resolveProvider(
    analytics.fiftyOneLa,
    'analytics.fiftyOneLa',
    'siteId',
    FIFTY_ONE_LA_ID_PATTERN,
    DEFAULT_FIFTY_ONE_LA_ID,
    invalid,
  );
  const posthogSearchQuery = resolvePostHogSearchQuery(analytics.posthog, invalid);
  const posthogApiKey = resolveProvider(
    providerOptionsWithoutSearchQuery(analytics.posthog),
    'analytics.posthog',
    'apiKey',
    POSTHOG_API_KEY_PATTERN,
    DEFAULT_POSTHOG_API_KEY,
    invalid,
  );

  const providers: ConsentPopupOptions['providers'] = [
    ...(googleAnalyticsId === undefined ? [] : ['googleAnalytics' as const]),
    ...(fiftyOneLaId === undefined ? [] : ['fiftyOneLa' as const]),
    ...(posthogApiKey === undefined ? [] : ['posthog' as const]),
  ];
  const consent = analytics.consent === undefined ? {} : objectOption(analytics.consent, 'analytics.consent', invalid);
  const requested = booleanOption(consent.enabled, 'analytics.consent.enabled', invalid);

  return {
    googleAnalyticsId,
    fiftyOneLaId,
    posthogApiKey,
    posthogSearchQuery,
    consent: {
      enabled: providers.length > 0 && (requested ?? true),
      privacyUrl: validatePrivacyUrl(consent.privacyUrl),
      policyVersion: validatePolicyVersion(consent.policyVersion),
      regional: resolveRegionalOptions(consent, consent.enabled !== false),
      providers,
    },
  };
}

/** One head element, in a shape every adapter can map onto its own tag type. */
export interface AnalyticsHeadTag {
  tag: 'script' | 'meta';
  attributes?: Record<string, string | boolean>;
  body?: string;
}

export function posthogTags(apiKey: string, context?: PostHogSiteContext, searchQuery?: PostHogSearchQueryOption): AnalyticsHeadTag[] {
  return [{ tag: 'script', body: posthogInitScript(apiKey, context, { searchQuery }) }];
}

export function googleAnalyticsTags(measurementId: string): AnalyticsHeadTag[] {
  return [
    {
      tag: 'script',
      attributes: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}` },
    },
    {
      tag: 'script',
      body: [
        'window.dataLayer = window.dataLayer || [];',
        'function gtag(){dataLayer.push(arguments);}',
        "gtag('js', new Date());",
        `gtag('config', ${JSON.stringify(measurementId)});`,
      ].join('\n'),
    },
  ];
}

export function fiftyOneLaTags(siteId: string): AnalyticsHeadTag[] {
  return [
    { tag: 'script', attributes: { charset: 'UTF-8', id: 'LA_COLLECT', src: 'https://sdk.51.la/js-sdk-pro.min.js' } },
    { tag: 'script', body: `LA.init(${JSON.stringify({ id: siteId, ck: siteId, autoTrack: true, hashMode: true })});` },
  ];
}

/** Inert data for the consent gate: a JSON script that never executes, so no provider loads before a grant. */
export function consentDescriptorHeadTag(provider: string, payload: Record<string, string>): AnalyticsHeadTag {
  return {
    tag: 'script',
    attributes: { type: 'application/json', 'data-hagilight-analytics': provider },
    body: JSON.stringify(payload).replace(/</gu, '\\u003c'),
  };
}

/** The popup's config descriptor, read by the client module once. It holds no IDs. */
export function consentConfigHeadTag(config: ConsentPopupOptions): AnalyticsHeadTag {
  return { tag: 'script', attributes: { type: 'application/json', id: CONSENT_DESCRIPTOR_ID }, body: consentDescriptor(config) };
}

export interface AnalyticsHeadContext {
  posthog?: PostHogSiteContext;
  /** Placed just before the PostHog tags, only when PostHog is enabled. */
  posthogPrelude?: AnalyticsHeadTag[];
}

/** The head of a production page. With consent on, each provider leaves inert data instead of an executable loader. */
export function analyticsTags(analytics: ResolvedAnalytics, context: AnalyticsHeadContext = {}): AnalyticsHeadTag[] {
  const { googleAnalyticsId, fiftyOneLaId, posthogApiKey, posthogSearchQuery, consent } = analytics;
  const gated = consent.enabled;
  return [
    ...(googleAnalyticsId === undefined ? [] : gated
      ? [consentDescriptorHeadTag('googleAnalytics', { measurementId: googleAnalyticsId })]
      : googleAnalyticsTags(googleAnalyticsId)),
    ...(fiftyOneLaId === undefined ? [] : gated
      ? [consentDescriptorHeadTag('fiftyOneLa', { siteId: fiftyOneLaId })]
      : fiftyOneLaTags(fiftyOneLaId)),
    ...(posthogApiKey === undefined ? [] : [
      ...(context.posthogPrelude ?? []),
      ...(gated
        ? [consentDescriptorHeadTag('posthog', {
          apiKey: posthogApiKey,
          loader: posthogInitScript(posthogApiKey, context.posthog, { searchQuery: posthogSearchQuery }),
        })]
        : posthogTags(posthogApiKey, context.posthog, posthogSearchQuery)),
    ]),
    ...(gated ? [consentConfigHeadTag({
      providers: consent.providers,
      privacyUrl: consent.privacyUrl,
      policyVersion: consent.policyVersion,
      regional: consent.regional,
    })] : []),
  ];
}

import type { SiteLinksOptions } from '@hagicode/hagilight-core/links';
import { resolveFooterAvatarOptions, type ResolvedFooterAvatarOptions } from '@hagicode/hagilight-core/footer-avatar';
import {
  resolveAnalytics,
  type AnalyticsOptions,
  type PostHogSearchQueryOption,
  type ResolvedConsentOptions,
} from '@hagicode/hagilight-core/analytics-setup';
import { resolveNotFoundRedirect, type NotFoundRedirectOptions, type ResolvedNotFoundRedirect } from '@hagicode/hagilight-core/not-found';
import { isValidSeoImageReference, resolveAbsoluteHttpUrl } from '@hagicode/hagilight-core/seo';
import { resolveSiteMetadataOption, type SiteMetadataOption } from '@hagicode/hagilight-core/site-metadata';

export interface FeatureToggle {
  enabled?: boolean;
}

export type {
  AnalyticsOptions,
  ConsentOptions,
  FiftyOneLaOptions,
  GoogleAnalyticsOptions,
  PostHogOptions,
  PostHogSearchQueryOption,
  ResolvedConsentOptions,
} from '@hagicode/hagilight-core/analytics-setup';

export interface SeoOrganizationOptions {
  name?: string;
  url?: string;
  logo?: string;
}

export interface SeoOptions extends FeatureToggle {
  image?: string;
  organization?: SeoOrganizationOptions;
}

export interface RssOptions extends FeatureToggle {
  includeDocs?: boolean;
  includeBlog?: boolean;
}

export interface MetadataOptions extends FeatureToggle {
  /** Site name. Defaults to `siteConfig.title`. */
  name?: string;
  /** Site description. Defaults to `siteConfig.tagline`. */
  description?: string;
}

export interface FooterOptions extends FeatureToggle {
  /** The decorative avatar in the brand block. Defaults to `true`; `false` removes it. */
  avatar?: boolean;
  /** Swap the avatar for one random pool entry per page view. Defaults to `true`. */
  randomAvatar?: boolean;
}

export interface NotFoundOptions extends FeatureToggle {
  /**
   * The 404 page. On by default: the page drops the Docusaurus layout and counts down 5 seconds before it
   * forwards the visitor to the HagiCode index (`https://index.hagicode.com/`). `false` keeps the
   * Docusaurus 404 page. An object sets `destination` (absolute HTTP(S) URL or a path starting with `/`)
   * and `seconds` (1 to 60).
   */
  redirect?: boolean | NotFoundRedirectOptions;
}

export interface HagilightDocusaurusOptions {
  /**
   * Write `.well-known/hagilight.metadata.json` at the end of the build. Defaults to `true`;
   * `false` opts out, and an object may set `name` and `description`. A site-owned file in
   * `static/.well-known/` is kept. Only the default locale build writes the file.
   */
  metadata?: boolean | MetadataOptions;
  footer?: FooterOptions;
  notFound?: boolean | NotFoundOptions;
  links?: SiteLinksOptions;
  analytics?: AnalyticsOptions;
  promoto?: FeatureToggle;
  languageSelector?: FeatureToggle;
  seo?: SeoOptions;
  sitemap?: FeatureToggle;
  robots?: FeatureToggle;
  rss?: RssOptions;
  noIndex?: boolean;
}

export interface ResolvedSeoOptions {
  enabled: boolean;
  image: string | undefined;
  organization: SeoOrganizationOptions;
}

export interface ResolvedRssOptions {
  enabled: boolean;
  includeDocs: boolean;
  includeBlog: boolean;
}

export interface ResolvedHagilightOptions {
  footer: boolean;
  footerAvatar: ResolvedFooterAvatarOptions;
  links: SiteLinksOptions;
  googleAnalyticsId: string | undefined;
  fiftyOneLaId: string | undefined;
  posthogApiKey: string | undefined;
  consent: ResolvedConsentOptions;
  posthogSearchQuery: PostHogSearchQueryOption;
  promoto: boolean;
  languageSelector: boolean;
  seo: ResolvedSeoOptions;
  sitemap: boolean;
  robots: boolean;
  rss: ResolvedRssOptions;
  noIndex: boolean;
  metadata: SiteMetadataOption;
  /** `redirect.enabled` is the combined switch: the redirect page replaces the Docusaurus 404 only when it is on. */
  notFound: ResolvedNotFoundRedirect;
}

function invalid(path: string, reason: string): TypeError {
  return new TypeError(`@hagicode/hagilight-docusaurus option "${path}" ${reason}.`);
}

function objectOption(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(path, 'must be an object');
  }
  return value as Record<string, unknown>;
}

function booleanOption(value: unknown, path: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw invalid(path, 'must be a boolean');
  return value;
}

function nonEmptyStringOption(value: unknown, path: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) throw invalid(path, 'must be a non-empty string');
  return value;
}

function resolveFooterAvatar(value: unknown): ResolvedFooterAvatarOptions {
  if (value === undefined) return resolveFooterAvatarOptions();
  const group = objectOption(value, 'footer');
  return resolveFooterAvatarOptions({
    avatar: booleanOption(group.avatar, 'footer.avatar'),
    randomAvatar: booleanOption(group.randomAvatar, 'footer.randomAvatar'),
  });
}

function featureEnabled(value: unknown, path: string): boolean {
  if (value === undefined) return true;
  return booleanOption(objectOption(value, path).enabled, `${path}.enabled`) ?? true;
}

function absoluteHttpUrlOption(value: unknown, path: string): string {
  try {
    return resolveAbsoluteHttpUrl(value, path).href;
  } catch {
    throw invalid(path, 'must be an absolute HTTP(S) URL');
  }
}

function resolveSeo(value: unknown): ResolvedSeoOptions {
  const group = value === undefined ? {} : objectOption(value, 'seo');
  const enabled = booleanOption(group.enabled, 'seo.enabled') ?? true;

  const image = nonEmptyStringOption(group.image, 'seo.image');
  if (image !== undefined && !isValidSeoImageReference(image)) {
    throw invalid('seo.image', 'must be an absolute HTTP(S) URL or a site-root path');
  }

  const organization: SeoOrganizationOptions = {};
  if (group.organization !== undefined) {
    const org = objectOption(group.organization, 'seo.organization');
    const name = nonEmptyStringOption(org.name, 'seo.organization.name');
    if (name !== undefined) organization.name = name;
    if (org.url !== undefined) organization.url = absoluteHttpUrlOption(org.url, 'seo.organization.url');
    const logo = nonEmptyStringOption(org.logo, 'seo.organization.logo');
    if (logo !== undefined) organization.logo = absoluteHttpUrlOption(logo, 'seo.organization.logo');
  }

  return { enabled, image, organization };
}

function resolveRss(value: unknown): ResolvedRssOptions {
  const group = value === undefined ? {} : objectOption(value, 'rss');
  return {
    enabled: booleanOption(group.enabled, 'rss.enabled') ?? true,
    includeDocs: booleanOption(group.includeDocs, 'rss.includeDocs') ?? true,
    includeBlog: booleanOption(group.includeBlog, 'rss.includeBlog') ?? true,
  };
}

function resolveNotFound(value: unknown): ResolvedNotFoundRedirect {
  if (value === undefined || typeof value === 'boolean') {
    return resolveNotFoundRedirect(value === false ? false : undefined, 'notFound.redirect');
  }
  const options = objectOption(value, 'notFound');
  const enabled = booleanOption(options.enabled, 'notFound.enabled');
  const redirect = resolveNotFoundRedirect(options.redirect, 'notFound.redirect');
  return enabled === false ? { ...redirect, enabled: false } : redirect;
}

export function resolveOptions(input: HagilightDocusaurusOptions | undefined): ResolvedHagilightOptions {
  const options: HagilightDocusaurusOptions = input === undefined ? {} : objectOption(input, 'options') as HagilightDocusaurusOptions;
  const analytics = resolveAnalytics(options.analytics, invalid);

  return {
    footer: featureEnabled(options.footer, 'footer'),
    footerAvatar: resolveFooterAvatar(options.footer),
    links: options.links === undefined ? {} : (objectOption(options.links, 'links') as SiteLinksOptions),
    ...analytics,
    promoto: featureEnabled(options.promoto, 'promoto'),
    languageSelector: featureEnabled(options.languageSelector, 'languageSelector'),
    seo: resolveSeo(options.seo),
    sitemap: featureEnabled(options.sitemap, 'sitemap'),
    robots: featureEnabled(options.robots, 'robots'),
    rss: resolveRss(options.rss),
    noIndex: booleanOption(options.noIndex, 'noIndex') ?? false,
    notFound: resolveNotFound(options.notFound),
    metadata: resolveSiteMetadataOption(options.metadata),
  };
}

import type { HtmlTagObject } from '@docusaurus/types';
import {
  analyticsTags,
  posthogTags,
  type AnalyticsHeadContext,
  type AnalyticsHeadTag,
  type ResolvedAnalytics,
} from '@hagicode/hagilight-core/analytics-setup';
import type { PostHogInitOptions, PostHogSiteContext } from '@hagicode/hagilight-core/posthog';

export {
  DEFAULT_FIFTY_ONE_LA_ID,
  DEFAULT_GOOGLE_ANALYTICS_ID,
  FIFTY_ONE_LA_ID_PATTERN,
  GOOGLE_ANALYTICS_ID_PATTERN,
} from '@hagicode/hagilight-core/analytics-setup';

function htmlTag({ tag, attributes, body }: AnalyticsHeadTag): HtmlTagObject {
  return { tagName: tag, ...(attributes ? { attributes } : {}), ...(body === undefined ? {} : { innerHTML: body }) };
}

export function posthogHeadTags(apiKey: string, context?: PostHogSiteContext, options?: PostHogInitOptions): HtmlTagObject[] {
  return posthogTags(apiKey, context, options?.searchQuery).map(htmlTag);
}

export function analyticsHtmlTags(analytics: ResolvedAnalytics, context: AnalyticsHeadContext): HtmlTagObject[] {
  return analyticsTags(analytics, context).map(htmlTag);
}

import ogTypeConfig from 'virtual:hagilight-starlight/og-type';
import { applyOgTypeToHead, type HeadEntryLike } from './og-type.js';

interface StarlightRouteLike {
  head: HeadEntryLike[];
  entry: { data: { template?: string; head?: HeadEntryLike[] } };
}

/**
 * Starlight route middleware registered by the plugin through `addRouteMiddleware()`. It runs after Starlight
 * computes the page head and before the head is rendered, so both the SEO-enabled and SEO-disabled paths see the
 * same `og:type`.
 */
export function onRequest(context: { locals: { starlightRoute?: StarlightRouteLike } }): void {
  const route = context.locals.starlightRoute;
  if (!route) return;
  route.head = applyOgTypeToHead(route.head, {
    splash: route.entry?.data?.template === 'splash',
    consumerOgType: ogTypeConfig.consumerOgType,
    frontmatterHead: route.entry?.data?.head,
  });
}

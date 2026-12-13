/*
 * The `og:type` rule for Starlight pages. Starlight writes `og:type` as `article` on every page. Splash pages
 * (the homepage and other `template: splash` entries) are not articles, so they get `website`, unless the site
 * supplies its own value through `head`. A supplied value wins under either `property` or `name`, and exactly one
 * `og:type` tag remains. Starlight merges head entries by their attribute, so a `name` override would otherwise
 * sit beside the default `property` tag; this rule removes the duplicate.
 */

export const SPLASH_OG_TYPE = 'website';

export interface HeadEntryLike {
  tag: string;
  attrs?: Record<string, unknown>;
  content?: string;
}

export interface OgTypeRouteContext {
  /** Whether the page uses Starlight's `splash` template. */
  splash: boolean;
  /** Whether the site's `head` option supplies `og:type`. */
  consumerOgType: boolean;
  /** The page's frontmatter `head`. */
  frontmatterHead?: readonly HeadEntryLike[];
}

/** Whether an entry is an `og:type` meta tag under either attribute. */
export function isOgTypeEntry(entry: HeadEntryLike | undefined): boolean {
  return entry?.tag === 'meta' && (entry.attrs?.property === 'og:type' || entry.attrs?.name === 'og:type');
}

/** Whether a list of head entries supplies `og:type`. */
export function hasOgTypeEntry(head: readonly HeadEntryLike[] | undefined): boolean {
  return (head ?? []).some(isOgTypeEntry);
}

/**
 * Applies the rule to a page's computed head. Keeps the last `og:type` when the site supplies one, because Starlight
 * appends site and frontmatter entries after its defaults; otherwise sets splash pages to `website` and leaves
 * other pages as Starlight wrote them.
 */
export function applyOgTypeToHead(head: readonly HeadEntryLike[], context: OgTypeRouteContext): HeadEntryLike[] {
  const entries = head.filter(isOgTypeEntry);
  if (entries.length === 0) return [...head];
  const supplied = context.consumerOgType || hasOgTypeEntry(context.frontmatterHead);
  if (supplied) {
    const kept = entries[entries.length - 1];
    return head.filter((entry) => !isOgTypeEntry(entry) || entry === kept);
  }
  if (!context.splash) return [...head];
  return head.map((entry) => (
    isOgTypeEntry(entry) ? { ...entry, attrs: { ...entry.attrs, content: SPLASH_OG_TYPE } } : entry
  ));
}

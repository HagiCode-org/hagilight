/**
 * Regroups the footer's catalog links and ecosystem sites by what a reader came
 * to do.
 *
 * Four primary columns answer the reader's own jobs (get HagiCode, learn,
 * use a tool, ask for help). Two quiet groups below them hold entries that
 * belong to a different audience: the game-mod products and the demos that
 * site maintainers use. They stay one click away without competing with the
 * columns.
 *
 * The three source lists (`quick`, `community`, `relatedSites`) stay the public
 * contract of `resolveSiteLinks`; this module only decides where each entry is
 * shown, so a site that removes, replaces or adds links keeps working. Feed and
 * sitemap links are machine-facing, so they leave the columns and sit in the
 * footer's bottom row.
 */

import { footerIconIndex } from './footer-icons.js';

export const FOOTER_COLUMN_IDS = ['start', 'learn', 'build', 'community'] as const;
export type FooterColumnId = (typeof FOOTER_COLUMN_IDS)[number];

export const FOOTER_GROUP_IDS = ['games', 'builders'] as const;
export type FooterGroupId = (typeof FOOTER_GROUP_IDS)[number];

/** Catalog ids that leave the columns for the bottom row. */
export const FOOTER_FEED_IDS: readonly string[] = ['rss', 'rssLocale', 'sitemap'];

/**
 * Ecosystem sites that repeat a catalog link. They are hidden while the link
 * that covers them is present and come back when a site removes that link.
 */
const COVERED_BY: Readonly<Record<string, string>> = {
  'hagicode-docs': 'productDocs',
};

/**
 * Curated placement by id; the order here is the order on the page. Link ids and
 * ecosystem site ids share one namespace on purpose: they never collide.
 */
const ASSIGNMENT: Readonly<Record<FooterColumnId | FooterGroupId, readonly string[]>> = {
  start: ['downloadClient', 'microsoftStore', 'dockerCompose', 'productDocs', 'about', 'hagicode-main', 'hagicode-docs'],
  learn: ['blogPosts', 'openspec-docs', 'omniroute-docs', 'imagewidget-docs', 'impeccable-site', 'fullstack-tutorial', 'newbe-blog'],
  build: [
    'hagitask', 'compose-builder', 'soul-builder', 'gallery',
    'awesome-sites', 'awesome-design-gallery', 'index-data', 'costCalculator',
  ],
  community: ['github', 'discord', 'issueFeedback', 'contactEmail', 'qqGroup', 'status-page'],
  games: ['superducky-store', 'superducky-release', 'superducky-docs', 'modsift-docs', 'steamworks'],
  builders: ['hagilight-demo', 'hagilight-starlight-demo', 'hagilight-docusaurus-demo'],
};

export type FooterEntrySource = 'link' | 'site';

/** One link as a footer view renders it. */
export interface FooterColumnEntry {
  id: string;
  /** `link` entries come from the catalog or `extraLinks` and may report GA click events; `site` entries never do. */
  source: FooterEntrySource;
  label: string;
  href: string;
  target?: '_blank';
  rel?: string;
  ariaLabel?: string;
  /** Cell of the footer icon sprite (`footer-icons.ts`); absent for an id without an icon, which then shows none. */
  icon?: number;
}

export interface FooterColumn {
  id: FooterColumnId;
  entries: FooterColumnEntry[];
}

/** A quiet group below the columns: a different audience or product family than the columns serve. */
export interface FooterGroup {
  id: FooterGroupId;
  entries: FooterColumnEntry[];
}

interface LinkLike {
  id: string;
  label: string;
  href: string;
  target?: '_blank';
  rel?: string;
  ariaLabel?: string;
}

interface SiteLike {
  id: string;
  name: string;
  href: string;
  target?: '_blank';
  rel?: string;
}

export interface FooterColumnInput {
  quick: readonly LinkLike[];
  community: readonly LinkLike[];
  relatedSites: readonly SiteLike[];
}

function fromLink(link: LinkLike): FooterColumnEntry {
  const { id, label, href, target, rel, ariaLabel } = link;
  const icon = footerIconIndex(id);
  return { id, source: 'link', label, href, ...(target ? { target } : {}), ...(rel ? { rel } : {}), ...(ariaLabel ? { ariaLabel } : {}), ...(icon === undefined ? {} : { icon }) };
}

function fromSite(site: SiteLike): FooterColumnEntry {
  const { id, name, href, target, rel } = site;
  const icon = footerIconIndex(id);
  return { id, source: 'site', label: name, href, ...(target ? { target } : {}), ...(rel ? { rel } : {}), ...(icon === undefined ? {} : { icon }) };
}

/**
 * Returns the non-empty columns and groups in page order, plus the feed links.
 *
 * An entry the curated map does not know (a consumer's extra link, a custom
 * ecosystem site, a future catalog entry) still shows: extra quick links join
 * `start`, extra community links join `community`, and any other site joins the
 * shortest column, so the columns stay level without anyone editing this file.
 * Unknown entries never land in a group; the groups are curated only.
 */
export function groupFooterColumns(input: FooterColumnInput): { columns: FooterColumn[]; groups: FooterGroup[]; feeds: FooterColumnEntry[] } {
  const isFeed = (link: LinkLike) => FOOTER_FEED_IDS.includes(link.id);
  const feeds = input.quick.filter(isFeed).map(fromLink);
  const present = new Set([...input.quick, ...input.community].map(({ id }) => id));

  const slots = new Map<string, FooterColumnId | FooterGroupId>();
  for (const slotId of [...FOOTER_COLUMN_IDS, ...FOOTER_GROUP_IDS]) {
    for (const id of ASSIGNMENT[slotId]) slots.set(id, slotId);
  }

  const columns: FooterColumn[] = FOOTER_COLUMN_IDS.map((id) => ({ id, entries: [] }));
  const groups: FooterGroup[] = FOOTER_GROUP_IDS.map((id) => ({ id, entries: [] }));
  const unplaced: Array<{ entry: FooterColumnEntry; fallback?: FooterColumnId }> = [];
  const place = (entry: FooterColumnEntry, fallback?: FooterColumnId) => {
    const slotId = slots.get(entry.id);
    const bucket = slotId && [...columns, ...groups].find((candidate) => candidate.id === slotId);
    if (bucket) bucket.entries.push(entry);
    else unplaced.push({ entry, fallback });
  };

  for (const link of input.quick) if (!isFeed(link)) place(fromLink(link), 'start');
  for (const link of input.community) place(fromLink(link), 'community');
  for (const site of input.relatedSites) {
    const coveredBy = COVERED_BY[site.id];
    if (coveredBy && present.has(coveredBy)) continue;
    place(fromSite(site));
  }

  // Curated order wins inside a bucket; the sort is stable, so entries sharing a slot keep their arrival order.
  for (const bucket of [...columns, ...groups]) {
    const rank = (id: string) => ASSIGNMENT[bucket.id].indexOf(id);
    bucket.entries.sort((a, b) => rank(a.id) - rank(b.id));
  }

  for (const { entry, fallback } of unplaced) {
    const target = fallback
      ? columns.find((column) => column.id === fallback)
      : columns.reduce((shortest, column) => (column.entries.length < shortest.entries.length ? column : shortest));
    target?.entries.push(entry);
  }

  return {
    columns: columns.filter((column) => column.entries.length > 0),
    groups: groups.filter((group) => group.entries.length > 0),
    feeds,
  };
}

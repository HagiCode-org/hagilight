/**
 * The footer link icons: one sprite (`assets/footer/icons.avif`) of square cells laid out row by row, drawn as a CSS
 * mask over `currentColor` so the icon takes the link's color in every theme and color mode.
 *
 * `footer-icon-index.json` is written by `scripts/footer-icons/build-sprite.mjs` and maps a link or site id to its
 * cell. An id without an icon (a consumer's extra link, a custom site) simply shows no icon.
 */
import spriteIndex from './footer-icon-index.json' with { type: 'json' };

export const FOOTER_ICON_COLUMNS: number = spriteIndex.columns;
export const FOOTER_ICON_ROWS: number = spriteIndex.rows;

const INDEX: Readonly<Record<string, number>> = spriteIndex.index;

/** The sprite cell for a link or site id, or `undefined` when it has no icon. */
export function footerIconIndex(id: string): number | undefined {
  return Object.hasOwn(INDEX, id) ? INDEX[id] : undefined;
}

/** Custom properties that carry the sprite itself: its URL (the footer resolves it from its own bundle) and its grid. */
export function footerIconSpriteStyle(url: string): string {
  return `--hagilight-icons: url("${url.replace(/["\\]/gu, '')}"); --hagilight-icon-cols: ${FOOTER_ICON_COLUMNS}; --hagilight-icon-rows: ${FOOTER_ICON_ROWS}`;
}

/**
 * Inline custom properties that place one cell: column and row. The stylesheet turns them into the mask position,
 * so the sprite's URL lives in one place per footer.
 */
export function footerIconStyle(index: number): string {
  return `--hagilight-icon-x: ${index % FOOTER_ICON_COLUMNS}; --hagilight-icon-y: ${Math.floor(index / FOOTER_ICON_COLUMNS)}`;
}

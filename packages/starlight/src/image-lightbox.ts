/*
 * Image lightbox logic that needs no DOM. The client controller (image-lightbox-client.ts) maps real <img>
 * elements to ImageCandidate descriptors and calls these functions, so the eligibility, gallery and
 * navigation rules are unit-tested without a browser.
 *
 * Size ceiling: this repository had no JavaScript bundle size budget (the only budgets cover showcase assets),
 * so the lightbox defines its own. The script and stylesheet the lightbox adds to a built site must total at most
 * IMAGE_LIGHTBOX_BYTE_CEILING bytes (minified, uncompressed). scripts/build-example.mjs measures that as the emitted
 * JS and CSS of the default build minus the build with the lightbox off, and fails the build above the ceiling.
 * The measured value is recorded in packages/starlight/README.md.
 */

/** Maximum combined byte size of the emitted lightbox script and stylesheet (minified, uncompressed). */
export const IMAGE_LIGHTBOX_BYTE_CEILING = 32 * 1024;

/** Selects the regions whose images can open in the lightbox. */
export const CONTENT_SCOPE_SELECTOR = 'article, .sl-markdown-content, [role="main"]';
/** Marks Hagilight-owned containers whose images never open in the lightbox. */
export const OWNED_OPT_OUT_SELECTOR = '[data-hagilight-lightbox="off"]';
/** Set on every image that the controller has made a trigger. CSS uses it for the pointer cursor. */
export const TRIGGER_ATTRIBUTE = 'data-hagilight-lightbox-trigger';
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;
const DOUBLE_CLICK_ZOOM = 2;
const WHEEL_ZOOM_RATE = 0.0015;
const SWIPE_MIN_DISTANCE = 50;
const SWIPE_FLING_DISTANCE = 120;
const SWIPE_FLING_SPEED = 0.25;
const SWIPE_MAX_DURATION = 800;

export interface ImageLightboxOptions {
  /** Defaults to `true`. `false` removes the script, the stylesheet and the trigger attributes. */
  enabled?: boolean;
}

export interface ResolvedImageLightboxOptions {
  enabled: boolean;
}

/**
 * Resolves the `imageLightbox` option. `undefined`, an empty object and `{ enabled: undefined }` mean enabled.
 * Errors name the option so a build failure points at it.
 */
export function resolveImageLightboxOptions(value: unknown): ResolvedImageLightboxOptions {
  if (value === undefined) return { enabled: true };
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Hagilight imageLightbox options must be an object.');
  }
  const enabled = (value as { enabled?: unknown }).enabled;
  if (enabled === undefined) return { enabled: true };
  if (typeof enabled !== 'boolean') {
    throw new TypeError('Hagilight imageLightbox enabled option must be a boolean.');
  }
  return { enabled };
}

/** A plain description of one <img>, read by the client from the DOM. */
export interface ImageCandidate {
  /** The source the browser loaded (`currentSrc`, falling back to `src`). */
  src: string;
  alt: string;
  role?: string | null;
  title?: string | null;
  /** `data-lightbox-src`: a full-size source to open instead of `src`. */
  fullSrc?: string | null;
  /** `data-lightbox-width` and `data-lightbox-height` for the full-size source. */
  fullWidth?: string | null;
  fullHeight?: string | null;
  /** Inside the article or Markdown content area. */
  inContent: boolean;
  /** Inside a Hagilight-owned container marked `data-hagilight-lightbox="off"`. */
  owned: boolean;
  /** Inside a link. Its click keeps navigating, so the image is not a trigger. */
  inLink?: boolean;
}

/** An image is eligible when it is content, has alt text, is not decorative, owned by Hagilight or linked. */
export function isEligibleImage(candidate: ImageCandidate): boolean {
  if (!candidate.inContent || candidate.owned || candidate.inLink) return false;
  if (candidate.role === 'presentation' || candidate.role === 'none') return false;
  if (!candidate.src || !candidate.src.trim()) return false;
  return (candidate.alt ?? '').trim() !== '';
}

export interface LightboxSlide {
  /** The source to show: the full-size source when one is declared, otherwise the loaded source. */
  src: string;
  alt: string;
  /** The title, or the alt text when there is no title. */
  caption: string;
  width?: number;
  height?: number;
}

export interface GalleryPlan {
  slides: LightboxSlide[];
  /** For each candidate in input order, its slide index, or `null` when the candidate is not eligible. */
  slideIndexes: (number | null)[];
}

function positiveInteger(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

/** The source a slide shows for a candidate. Two candidates with the same source share one slide. */
export function slideSourceOf(candidate: ImageCandidate): string {
  return candidate.fullSrc?.trim() || candidate.src.trim();
}

/** Builds the gallery from the page's candidates: eligible images only, one slide per source, in document order. */
export function buildSlides(candidates: readonly ImageCandidate[]): GalleryPlan {
  const slides: LightboxSlide[] = [];
  const indexBySource = new Map<string, number>();
  const slideIndexes: (number | null)[] = [];
  for (const candidate of candidates) {
    if (!isEligibleImage(candidate)) {
      slideIndexes.push(null);
      continue;
    }
    const src = slideSourceOf(candidate);
    let index = indexBySource.get(src);
    if (index === undefined) {
      index = slides.length;
      indexBySource.set(src, index);
      const alt = candidate.alt.trim();
      const width = positiveInteger(candidate.fullWidth);
      const height = positiveInteger(candidate.fullHeight);
      slides.push({
        src,
        alt,
        caption: candidate.title?.trim() || alt,
        ...(width === undefined ? {} : { width }),
        ...(height === undefined ? {} : { height }),
      });
    }
    slideIndexes.push(index);
  }
  return { slides, slideIndexes };
}

/** Navigation has a previous and next control and a counter only when the gallery has more than one image. */
export function hasNavigation(count: number): boolean {
  return count > 1;
}

/**
 * The index after moving `step` slides from `current`. Navigation stops at the first and last image; it does
 * not wrap. A gallery with one image, or no image, always stays at 0.
 */
export function nextIndex(current: number, step: number, count: number): number {
  if (count <= 1) return 0;
  const target = current + step;
  return Math.min(count - 1, Math.max(0, target));
}

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/** One zoom button press. `direction` is `1` to zoom in and `-1` to zoom out. */
export function zoomStep(scale: number, direction: 1 | -1): number {
  return clampZoom(scale + direction * ZOOM_STEP);
}

/** A wheel movement. Positive `deltaY` (scrolling down) zooms out. */
export function wheelZoom(scale: number, deltaY: number): number {
  if (!Number.isFinite(deltaY)) return clampZoom(scale);
  return clampZoom(scale * Math.exp(-deltaY * WHEEL_ZOOM_RATE));
}

/** A pinch: the scale at the start scaled by how far the two pointers moved apart. */
export function pinchZoom(startScale: number, startDistance: number, distance: number): number {
  if (!(startDistance > 0) || !Number.isFinite(distance)) return clampZoom(startScale);
  return clampZoom(startScale * (distance / startDistance));
}

/** A double click toggles between the fitted size and a 2x zoom. */
export function doubleClickZoom(scale: number): number {
  return scale > MIN_ZOOM ? MIN_ZOOM : DOUBLE_CLICK_ZOOM;
}

/**
 * Keeps a pan offset inside the zoomed image: no more than half the extra zoomed size in each direction. At 1x
 * the offset is always 0.
 */
export function clampPan(x: number, y: number, scale: number, width: number, height: number): { x: number; y: number } {
  const limitX = Math.max(0, ((scale - 1) * width) / 2);
  const limitY = Math.max(0, ((scale - 1) * height) / 2);
  // `|| 0` turns a negative zero into 0, so a pan at the limit of a 1x image compares equal to 0.
  return {
    x: Math.min(limitX, Math.max(-limitX, x)) || 0,
    y: Math.min(limitY, Math.max(-limitY, y)) || 0,
  };
}

/**
 * The navigation step a horizontal swipe requests: `1` for next (swipe left), `-1` for previous (swipe right) and
 * `0` for none. Swipes are ignored while zoomed, when they are mostly vertical, when they are too short, or when
 * they are too slow unless they are long enough to be a fling.
 */
export function swipeDirection(dx: number, dy: number, elapsedMs: number, scale: number): 1 | -1 | 0 {
  if (scale > MIN_ZOOM) return 0;
  const distance = Math.abs(dx);
  if (distance < SWIPE_MIN_DISTANCE || distance <= Math.abs(dy)) return 0;
  const speed = distance / Math.max(1, elapsedMs);
  const isFling = distance >= SWIPE_FLING_DISTANCE || speed >= SWIPE_FLING_SPEED;
  if (elapsedMs > SWIPE_MAX_DURATION && !isFling) return 0;
  return dx < 0 ? 1 : -1;
}

export interface ImageLightboxLabels {
  dialog: string;
  close: string;
  previous: string;
  next: string;
  zoomIn: string;
  zoomOut: string;
  fullscreen: string;
  /** The accessible label of an image trigger, for example "View image 2 of 5 in lightbox". */
  trigger: (position: number, count: number) => string;
  /** The text the live region announces when the image changes. */
  announce: (position: number, count: number) => string;
}

const ENGLISH_LABELS: ImageLightboxLabels = {
  dialog: 'Image viewer',
  close: 'Close',
  previous: 'Previous image',
  next: 'Next image',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fullscreen: 'Full screen',
  trigger: (position, count) => `View image ${position} of ${count} in lightbox`,
  announce: (position, count) => `Image ${position} of ${count}`,
};

const CHINESE_LABELS: ImageLightboxLabels = {
  dialog: '图片查看器',
  close: '关闭',
  previous: '上一张图片',
  next: '下一张图片',
  zoomIn: '放大',
  zoomOut: '缩小',
  fullscreen: '全屏',
  trigger: (position, count) => `在灯箱中查看第 ${position} 张图片，共 ${count} 张`,
  announce: (position, count) => `第 ${position} 张，共 ${count} 张`,
};

/** Labels for the page language. Chinese pages get Chinese labels; every other language gets English. */
export function labelsFor(lang: string | null | undefined): ImageLightboxLabels {
  return lang && /^zh(?:$|[-_])/iu.test(lang.trim()) ? CHINESE_LABELS : ENGLISH_LABELS;
}

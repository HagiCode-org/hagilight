/*
 * Browser controller for the image lightbox. The rules (eligibility, gallery, navigation, zoom, swipe) live in
 * image-lightbox.ts and are unit-tested there; this module only reads and writes the DOM. It is loaded only when
 * `imageLightbox` is enabled, through ImageLightbox.astro.
 */
import { capturePostHogEvent } from '@hagicode/hagilight-core/posthog-events';
import { pageTypeOf } from '@hagicode/hagilight-core/posthog-interactions';
import {
  buildSlides,
  clampPan,
  CONTENT_SCOPE_SELECTOR,
  doubleClickZoom,
  hasNavigation,
  labelsFor,
  MIN_ZOOM,
  nextIndex,
  OWNED_OPT_OUT_SELECTOR,
  pinchZoom,
  swipeDirection,
  TRIGGER_ATTRIBUTE,
  wheelZoom,
  zoomStep,
} from './image-lightbox.js';
import type { ImageCandidate, ImageLightboxLabels, LightboxSlide } from './image-lightbox.js';

const CONTROLLER = Symbol.for('hagilight.image-lightbox');
const OPEN_CLASS = 'hagilight-lightbox-open';
const RESCAN_DELAY_MS = 150;
const FOCUSABLE = 'button:not([hidden]):not([disabled])';

interface Trigger {
  image: HTMLImageElement;
  slideIndex: number;
}

interface Pointer {
  x: number;
  y: number;
}

interface Drag {
  startX: number;
  startY: number;
  startTime: number;
  panX: number;
  panY: number;
}

interface View {
  index: number;
  scale: number;
  x: number;
  y: number;
  pointers: Map<number, Pointer>;
  pinch?: { scale: number; distance: number };
  drag?: Drag;
  dragDistanceX: number;
  dragDistanceY: number;
}

function distanceBetween(a: Pointer, b: Pointer): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Maps one <img> to the descriptor the pure rules read. Owned and linked images are flagged, never skipped silently. */
function describeImage(image: HTMLImageElement): ImageCandidate {
  return {
    src: image.currentSrc || image.src,
    alt: image.getAttribute('alt') ?? '',
    role: image.getAttribute('role'),
    title: image.getAttribute('title'),
    fullSrc: image.dataset.lightboxSrc ?? null,
    fullWidth: image.dataset.lightboxWidth ?? null,
    fullHeight: image.dataset.lightboxHeight ?? null,
    inContent: true,
    owned: image.closest(OWNED_OPT_OUT_SELECTOR) !== null,
    inLink: image.closest('a') !== null,
  };
}

export class ImageLightboxController {
  private readonly document: Document;
  private triggers: Trigger[] = [];
  private slides: LightboxSlide[] = [];
  private dialog?: HTMLDialogElement;
  private opener?: HTMLElement;
  private view: View = { index: 0, scale: MIN_ZOOM, x: 0, y: 0, pointers: new Map(), dragDistanceX: 0, dragDistanceY: 0 };
  private labels: ImageLightboxLabels;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(doc: Document) {
    this.document = doc;
    this.labels = labelsFor(doc.documentElement.lang);
  }

  /** Enhances every eligible content image on the page and rebuilds the gallery from the result. */
  enhance(): void {
    this.labels = labelsFor(this.document.documentElement.lang);
    const images: HTMLImageElement[] = [];
    const seen = new Set<HTMLImageElement>();
    for (const scope of this.document.querySelectorAll(CONTENT_SCOPE_SELECTOR)) {
      for (const image of scope.querySelectorAll('img')) {
        if (seen.has(image)) continue;
        seen.add(image);
        images.push(image);
      }
    }
    const plan = buildSlides(images.map(describeImage));
    this.slides = plan.slides;
    this.triggers = [];
    images.forEach((image, position) => {
      const slideIndex = plan.slideIndexes[position];
      if (slideIndex === null || slideIndex === undefined) {
        this.unmark(image);
        return;
      }
      this.triggers.push({ image, slideIndex });
      this.mark(image, slideIndex);
    });
  }

  /** Re-detects images after the page changes. Calls collapse into one scan per burst of changes. */
  scheduleEnhance(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.enhance();
    }, RESCAN_DELAY_MS);
  }

  private mark(image: HTMLImageElement, slideIndex: number): void {
    const count = this.slides.length;
    image.setAttribute(TRIGGER_ATTRIBUTE, '');
    image.setAttribute('tabindex', '0');
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', this.labels.trigger(slideIndex + 1, count));
  }

  private unmark(image: HTMLImageElement): void {
    if (!image.hasAttribute(TRIGGER_ATTRIBUTE)) return;
    image.removeAttribute(TRIGGER_ATTRIBUTE);
    image.removeAttribute('tabindex');
    image.removeAttribute('role');
    image.removeAttribute('aria-label');
  }

  /** The click, Enter and Space handlers. Installed once on the document, so removed nodes need no cleanup. */
  handleClick(event: MouseEvent): void {
    const trigger = this.triggerFor(event.target);
    if (!trigger) return;
    event.preventDefault();
    this.open(trigger);
  }

  /** Keys inside an open lightbox are handled by the dialog itself; this covers only the triggers. */
  handleKeydown(event: KeyboardEvent): void {
    if (this.dialog?.open) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const trigger = this.triggerFor(event.target);
    if (!trigger) return;
    event.preventDefault();
    this.open(trigger);
  }

  private triggerFor(target: EventTarget | null): Trigger | undefined {
    if (!(target instanceof Element)) return undefined;
    const image = target.closest(`img[${TRIGGER_ATTRIBUTE}]`);
    if (!(image instanceof HTMLImageElement)) return undefined;
    return this.triggers.find((trigger) => trigger.image === image);
  }

  private open(trigger: Trigger): void {
    if (!this.document.body) return;
    const dialog = this.ensureDialog();
    this.opener = trigger.image;
    this.view = { index: trigger.slideIndex, scale: MIN_ZOOM, x: 0, y: 0, pointers: new Map(), dragDistanceX: 0, dragDistanceY: 0 };
    this.render();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    this.document.documentElement.classList.add(OPEN_CLASS);
    this.stage()?.focus({ preventScroll: true });
    this.captureOpen(trigger.slideIndex);
  }

  private captureOpen(slideIndex: number): void {
    capturePostHogEvent('image_lightbox_opened', {
      index: slideIndex + 1,
      count: this.slides.length,
      page_type: pageTypeOf(this.document, this.document.location.pathname, this.document.documentElement.lang),
    });
  }

  private close(): void {
    this.dialog?.close();
  }

  private handleDialogClose(): void {
    this.document.documentElement.classList.remove(OPEN_CLASS);
    this.view.pointers.clear();
    this.view.drag = undefined;
    this.view.pinch = undefined;
    const opener = this.opener;
    this.opener = undefined;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  private ensureDialog(): HTMLDialogElement {
    if (this.dialog?.isConnected) return this.dialog;
    const dialog = this.document.createElement('dialog');
    dialog.className = 'hagilight-lightbox';
    dialog.setAttribute('aria-label', this.labels.dialog);
    dialog.innerHTML = `
      <div class="hagilight-lightbox__toolbar">
        <span class="hagilight-lightbox__counter" data-role="counter" aria-hidden="true"></span>
        <span class="hagilight-lightbox__tools">
          <button type="button" data-action="zoom-out" aria-label="${this.labels.zoomOut}">−</button>
          <button type="button" data-action="zoom-in" aria-label="${this.labels.zoomIn}">+</button>
          <button type="button" data-action="fullscreen" aria-label="${this.labels.fullscreen}">⛶</button>
          <button type="button" data-action="close" aria-label="${this.labels.close}">×</button>
        </span>
      </div>
      <button type="button" class="hagilight-lightbox__nav hagilight-lightbox__nav--prev" data-action="previous" aria-label="${this.labels.previous}">‹</button>
      <div class="hagilight-lightbox__stage" data-role="stage" tabindex="-1">
        <img class="hagilight-lightbox__image" data-role="image" alt="" draggable="false" />
      </div>
      <button type="button" class="hagilight-lightbox__nav hagilight-lightbox__nav--next" data-action="next" aria-label="${this.labels.next}">›</button>
      <p class="hagilight-lightbox__caption" data-role="caption"></p>
      <p class="hagilight-lightbox__live" data-role="live" aria-live="polite"></p>
    `;
    dialog.addEventListener('click', (event) => this.handleDialogClick(event));
    dialog.addEventListener('keydown', (event) => this.handleDialogKey(event));
    dialog.addEventListener('close', () => this.handleDialogClose());
    dialog.addEventListener('dblclick', (event) => this.handleDoubleClick(event));
    dialog.addEventListener('wheel', (event) => this.handleWheel(event), { passive: false });
    const stage = dialog.querySelector<HTMLElement>('[data-role="stage"]');
    stage?.addEventListener('pointerdown', (event) => this.handlePointerDown(event));
    stage?.addEventListener('pointermove', (event) => this.handlePointerMove(event));
    stage?.addEventListener('pointerup', (event) => this.handlePointerEnd(event));
    stage?.addEventListener('pointercancel', (event) => this.handlePointerEnd(event));
    this.document.body.append(dialog);
    this.dialog = dialog;
    return dialog;
  }

  private element(role: string): HTMLElement | null {
    return this.dialog?.querySelector<HTMLElement>(`[data-role="${role}"]`) ?? null;
  }

  private stage(): HTMLElement | null {
    return this.element('stage');
  }

  private navigate(step: number): void {
    const count = this.slides.length;
    const next = nextIndex(this.view.index, step, count);
    if (next === this.view.index) return;
    this.view.index = next;
    this.resetZoom();
    this.render();
  }

  private resetZoom(): void {
    this.view.scale = MIN_ZOOM;
    this.view.x = 0;
    this.view.y = 0;
  }

  private render(): void {
    const dialog = this.dialog;
    const slide = this.slides[this.view.index];
    if (!dialog || !slide) return;
    const count = this.slides.length;
    const image = this.element('image') as HTMLImageElement | null;
    if (image) {
      image.src = slide.src;
      image.alt = slide.alt;
      if (slide.width && slide.height) {
        image.width = slide.width;
        image.height = slide.height;
      } else {
        image.removeAttribute('width');
        image.removeAttribute('height');
      }
    }
    const caption = this.element('caption');
    if (caption) caption.textContent = slide.caption;
    const counter = this.element('counter');
    const navigable = hasNavigation(count);
    if (counter) {
      counter.textContent = `${this.view.index + 1} / ${count}`;
      counter.hidden = !navigable;
    }
    dialog.querySelectorAll<HTMLButtonElement>('[data-action="previous"], [data-action="next"]').forEach((button) => {
      button.hidden = !navigable;
    });
    const fullscreen = dialog.querySelector<HTMLButtonElement>('[data-action="fullscreen"]');
    if (fullscreen) fullscreen.hidden = !this.fullscreenSupported();
    const live = this.element('live');
    if (live) live.textContent = this.labels.announce(this.view.index + 1, count);
    this.applyTransform();
  }

  private applyTransform(): void {
    const image = this.element('image');
    const stage = this.stage();
    if (image) {
      image.style.transform = `translate(${this.view.x}px, ${this.view.y}px) scale(${this.view.scale})`;
      image.toggleAttribute('data-zoomed', this.view.scale > MIN_ZOOM);
    }
    const rect = stage?.getBoundingClientRect();
    if (rect && this.view.scale <= MIN_ZOOM) {
      this.view.x = 0;
      this.view.y = 0;
    } else if (rect) {
      const pan = clampPan(this.view.x, this.view.y, this.view.scale, rect.width, rect.height);
      this.view.x = pan.x;
      this.view.y = pan.y;
    }
  }

  private setScale(scale: number): void {
    this.view.scale = scale;
    if (scale <= MIN_ZOOM) {
      this.view.x = 0;
      this.view.y = 0;
    }
    this.applyTransform();
  }

  private fullscreenSupported(): boolean {
    return this.document.fullscreenEnabled === true && typeof this.dialog?.requestFullscreen === 'function';
  }

  private handleDialogClick(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;
    if (!target) return;
    switch (target.dataset.action) {
      case 'close':
        this.close();
        break;
      case 'previous':
        this.navigate(-1);
        break;
      case 'next':
        this.navigate(1);
        break;
      case 'zoom-in':
        this.setScale(zoomStep(this.view.scale, 1));
        break;
      case 'zoom-out':
        this.setScale(zoomStep(this.view.scale, -1));
        break;
      case 'fullscreen':
        void this.toggleFullscreen();
        break;
    }
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (this.document.fullscreenElement) {
        await this.document.exitFullscreen();
      } else if (this.dialog && this.fullscreenSupported()) {
        await this.dialog.requestFullscreen();
      }
    } catch {
      // A refused fullscreen request leaves the lightbox as it was.
    }
  }

  private handleDialogKey(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        this.navigate(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.navigate(1);
        break;
      case '+':
      case '=':
        event.preventDefault();
        this.setScale(zoomStep(this.view.scale, 1));
        break;
      case '-':
        event.preventDefault();
        this.setScale(zoomStep(this.view.scale, -1));
        break;
      case 'Tab':
        this.trapTab(event);
        break;
    }
  }

  /** Keeps Tab and Shift+Tab inside the dialog. Native modal dialogs already do this; the explicit wrap keeps it on every browser. */
  private trapTab(event: KeyboardEvent): void {
    const focusable = [...(this.dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !this.dialog?.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !this.dialog?.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private handleDoubleClick(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('[data-role="stage"]')) return;
    this.setScale(doubleClickZoom(this.view.scale));
  }

  private handleWheel(event: WheelEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('[data-role="stage"]')) return;
    event.preventDefault();
    this.setScale(wheelZoom(this.view.scale, event.deltaY));
  }

  private handlePointerDown(event: PointerEvent): void {
    const stage = this.stage();
    this.view.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      stage?.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional; without it a drag that leaves the stage simply ends.
    }
    if (this.view.pointers.size === 2) {
      const [a, b] = [...this.view.pointers.values()];
      this.view.pinch = { scale: this.view.scale, distance: distanceBetween(a!, b!) };
      this.view.drag = undefined;
    } else if (this.view.pointers.size === 1) {
      this.view.drag = {
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        panX: this.view.x,
        panY: this.view.y,
      };
      this.view.dragDistanceX = 0;
      this.view.dragDistanceY = 0;
    }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (!this.view.pointers.has(event.pointerId)) return;
    this.view.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.view.pointers.size >= 2 && this.view.pinch) {
      const [a, b] = [...this.view.pointers.values()];
      this.setScale(pinchZoom(this.view.pinch.scale, this.view.pinch.distance, distanceBetween(a!, b!)));
      return;
    }
    const drag = this.view.drag;
    if (!drag) return;
    this.view.dragDistanceX = event.clientX - drag.startX;
    this.view.dragDistanceY = event.clientY - drag.startY;
    if (this.view.scale > MIN_ZOOM) {
      this.view.x = drag.panX + this.view.dragDistanceX;
      this.view.y = drag.panY + this.view.dragDistanceY;
      this.applyTransform();
    }
  }

  private handlePointerEnd(event: PointerEvent): void {
    const wasPinching = this.view.pointers.size >= 2;
    this.view.pointers.delete(event.pointerId);
    const stage = this.stage();
    try {
      stage?.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer may already be released.
    }
    if (this.view.pointers.size > 0) {
      if (this.view.pointers.size < 2) this.view.pinch = undefined;
      return;
    }
    const drag = this.view.drag;
    this.view.drag = undefined;
    this.view.pinch = undefined;
    if (wasPinching || !drag) return;
    const elapsed = performance.now() - drag.startTime;
    const step = swipeDirection(this.view.dragDistanceX, this.view.dragDistanceY, elapsed, this.view.scale);
    if (step !== 0) this.navigate(step);
  }
}

/**
 * Installs the lightbox on a document once and enhances its content images. Calling it again returns the same
 * controller, so Astro view transitions (`astro:page-load`) and repeated mounts do not double the listeners.
 */
export function initImageLightbox(doc: Document = document): ImageLightboxController {
  const marked = doc as unknown as { [CONTROLLER]?: ImageLightboxController };
  const existing = marked[CONTROLLER];
  if (existing) {
    existing.enhance();
    return existing;
  }
  const controller = new ImageLightboxController(doc);
  marked[CONTROLLER] = controller;
  doc.addEventListener('click', (event) => controller.handleClick(event));
  doc.addEventListener('keydown', (event) => controller.handleKeydown(event));
  doc.addEventListener('astro:page-load', () => controller.enhance());
  if (typeof MutationObserver === 'function' && doc.body) {
    new MutationObserver((records) => {
      // Changes inside the lightbox itself are not page content.
      const outside = records.some((record) => !(record.target instanceof Element && record.target.closest('.hagilight-lightbox')));
      if (outside) controller.scheduleEnhance();
    }).observe(doc.body, { childList: true, subtree: true });
  }
  controller.enhance();
  return controller;
}

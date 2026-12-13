import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildSlides,
  clampPan,
  clampZoom,
  doubleClickZoom,
  hasNavigation,
  isEligibleImage,
  IMAGE_LIGHTBOX_BYTE_CEILING,
  labelsFor,
  nextIndex,
  pinchZoom,
  resolveImageLightboxOptions,
  slideSourceOf,
  swipeDirection,
  wheelZoom,
  zoomStep,
} from '../packages/starlight/dist/image-lightbox.js';

const content = (overrides = {}) => ({
  src: '/img/a.png',
  alt: 'A diagram',
  role: null,
  title: null,
  fullSrc: null,
  fullWidth: null,
  fullHeight: null,
  inContent: true,
  owned: false,
  inLink: false,
  ...overrides,
});

test('imageLightbox is enabled by default and accepts only an object with a boolean enabled flag', () => {
  assert.deepEqual(resolveImageLightboxOptions(undefined), { enabled: true });
  assert.deepEqual(resolveImageLightboxOptions({}), { enabled: true });
  assert.deepEqual(resolveImageLightboxOptions({ enabled: undefined }), { enabled: true });
  assert.deepEqual(resolveImageLightboxOptions({ enabled: false }), { enabled: false });
  assert.deepEqual(resolveImageLightboxOptions({ enabled: true }), { enabled: true });
});

test('a non-object imageLightbox value fails with an error that names the option', () => {
  for (const value of [null, true, 'yes', ['enabled'], 0]) {
    assert.throws(() => resolveImageLightboxOptions(value), /imageLightbox options must be an object/);
  }
});

test('a non-boolean enabled value fails with an error that names the option', () => {
  for (const enabled of ['yes', 1, 0, null]) {
    assert.throws(() => resolveImageLightboxOptions({ enabled }), /imageLightbox enabled option must be a boolean/);
  }
});

test('the size ceiling is defined and recorded for the lightbox assets', () => {
  assert.equal(IMAGE_LIGHTBOX_BYTE_CEILING, 32 * 1024);
});

test('a content image with alt text is eligible', () => {
  assert.equal(isEligibleImage(content()), true);
});

test('decorative images are not eligible: empty alt, whitespace alt, missing alt and role presentation or none', () => {
  assert.equal(isEligibleImage(content({ alt: '' })), false);
  assert.equal(isEligibleImage(content({ alt: '   ' })), false);
  assert.equal(isEligibleImage(content({ alt: undefined })), false);
  assert.equal(isEligibleImage(content({ role: 'presentation' })), false);
  assert.equal(isEligibleImage(content({ role: 'none' })), false);
});

test('images outside the content area, owned by Hagilight or inside a link are not eligible', () => {
  assert.equal(isEligibleImage(content({ inContent: false })), false);
  assert.equal(isEligibleImage(content({ owned: true })), false);
  assert.equal(isEligibleImage(content({ inLink: true })), false);
  assert.equal(isEligibleImage(content({ src: '   ' })), false);
});

test('duplicate sources collapse into one slide and every image points at it', () => {
  const plan = buildSlides([
    content({ src: '/img/a.png', alt: 'First' }),
    content({ src: '/img/b.png', alt: 'Second' }),
    content({ src: '/img/a.png', alt: 'First again' }),
    content({ alt: '' }),
  ]);
  assert.deepEqual(plan.slides.map((slide) => slide.src), ['/img/a.png', '/img/b.png']);
  assert.deepEqual(plan.slideIndexes, [0, 1, 0, null]);
  assert.equal(plan.slides[0].alt, 'First');
});

test('the caption comes from the title first, then the alt text', () => {
  const plan = buildSlides([
    content({ alt: 'Alt text', title: 'Title text' }),
    content({ src: '/img/b.png', alt: 'Only alt', title: '   ' }),
  ]);
  assert.equal(plan.slides[0].caption, 'Title text');
  assert.equal(plan.slides[1].caption, 'Only alt');
});

test('a full-size source and its declared dimensions are used for the slide', () => {
  const plan = buildSlides([
    content({ src: '/img/small.webp', fullSrc: '/img/large.png', fullWidth: '1600', fullHeight: '900' }),
  ]);
  assert.equal(plan.slides[0].src, '/img/large.png');
  assert.equal(plan.slides[0].width, 1600);
  assert.equal(plan.slides[0].height, 900);
  assert.equal(slideSourceOf(content({ src: '/img/small.webp', fullSrc: '  ' })), '/img/small.webp');
});

test('invalid full-size dimensions are ignored', () => {
  const plan = buildSlides([
    content({ fullSrc: '/img/large.png', fullWidth: '0', fullHeight: '1.5' }),
    content({ src: '/img/c.png', fullWidth: '-3', fullHeight: 'abc' }),
  ]);
  assert.equal(plan.slides[0].width, undefined);
  assert.equal(plan.slides[0].height, undefined);
  assert.equal(plan.slides[1].width, undefined);
  assert.equal(plan.slides[1].height, undefined);
});

test('navigation stops at the first and last image and never wraps', () => {
  assert.equal(nextIndex(0, -1, 5), 0);
  assert.equal(nextIndex(0, 1, 5), 1);
  assert.equal(nextIndex(4, 1, 5), 4);
  assert.equal(nextIndex(4, -1, 5), 3);
  assert.equal(nextIndex(2, 10, 5), 4);
  assert.equal(nextIndex(2, -10, 5), 0);
});

test('a single image or an empty gallery always stays at index 0 and has no navigation', () => {
  assert.equal(nextIndex(0, 1, 1), 0);
  assert.equal(nextIndex(0, -1, 1), 0);
  assert.equal(nextIndex(0, 1, 0), 0);
  assert.equal(hasNavigation(1), false);
  assert.equal(hasNavigation(0), false);
  assert.equal(hasNavigation(2), true);
});

test('zoom stays within 1x to 4x through buttons, wheel, double click and pinch', () => {
  assert.equal(clampZoom(0.2), 1);
  assert.equal(clampZoom(9), 4);
  assert.equal(clampZoom(Number.NaN), 1);
  assert.equal(zoomStep(1, 1), 1.5);
  assert.equal(zoomStep(1, -1), 1);
  assert.equal(zoomStep(4, 1), 4);
  assert.ok(wheelZoom(1, -100) > 1);
  assert.equal(wheelZoom(4, -10_000), 4);
  assert.equal(wheelZoom(1, 10_000), 1);
  assert.equal(doubleClickZoom(1), 2);
  assert.equal(doubleClickZoom(2), 1);
  assert.equal(pinchZoom(1, 100, 200), 2);
  assert.equal(pinchZoom(1, 100, 1000), 4);
  assert.equal(pinchZoom(2, 0, 50), 2);
});

test('panning is limited to the extra zoomed size and is zero at 1x', () => {
  assert.deepEqual(clampPan(500, -500, 1, 300, 200), { x: 0, y: 0 });
  assert.deepEqual(clampPan(500, -500, 2, 300, 200), { x: 150, y: -100 });
  assert.deepEqual(clampPan(10, 5, 2, 300, 200), { x: 10, y: 5 });
});

test('swipes change image only at 1x, horizontally, far enough and fast enough', () => {
  assert.equal(swipeDirection(-120, 0, 200, 1), 1);
  assert.equal(swipeDirection(120, 0, 200, 1), -1);
  assert.equal(swipeDirection(-120, 0, 200, 2), 0, 'ignored while zoomed');
  assert.equal(swipeDirection(-20, 0, 100, 1), 0, 'too short');
  assert.equal(swipeDirection(-80, 90, 100, 1), 0, 'mostly vertical');
  assert.equal(swipeDirection(-60, 0, 2000, 1), 0, 'too slow for a short swipe');
  assert.equal(swipeDirection(-130, 0, 2000, 1), 1, 'a long swipe counts as a fling');
});

test('labels follow the page language and default to English', () => {
  const english = labelsFor('en-US');
  assert.equal(english.trigger(2, 5), 'View image 2 of 5 in lightbox');
  assert.equal(english.announce(3, 5), 'Image 3 of 5');
  assert.equal(labelsFor(undefined).dialog, 'Image viewer');
  assert.equal(labelsFor('fr').close, 'Close');
  assert.equal(labelsFor('zh-CN').close, '关闭');
  assert.equal(labelsFor('zh').trigger(1, 2), '在灯箱中查看第 1 张图片，共 2 张');
});

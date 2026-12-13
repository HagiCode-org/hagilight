# @hagicode/hagilight-starlight

A Starlight plugin for HagiCode documentation sites. Adds a localized header and footer, language chooser, content-width toggle, theme picker, custom 404 page, SEO metadata, RSS feeds, analytics, and AI-content disclosures.

## Install

```sh
npm install @hagicode/hagilight-starlight @astrojs/starlight astro
```

Use Starlight `^0.42.4` and Astro `^7.3.5`. The matching `@hagicode/hagilight-core` version is installed as a dependency.

## 404 page

By default the plugin replaces Starlight's own `404` route with a tiny standalone page (no header, sidebar or footer): it counts down 5 seconds and forwards the visitor to the HagiCode index, `https://index.hagicode.com/`. A "Go now" link works without JavaScript, and a "Stay here" button cancels the countdown. Copy is localized in ten languages and follows the locale in the missing URL.

```js
hagilight({
  notFoundPage: { redirect: { destination: 'https://example.com/hub/', seconds: 8 } },
});
```

- `notFoundPage: { redirect: false }` keeps Starlight's full 404 page with the Hagilight hero and home button (`NotFoundHero`).
- `notFoundPage: { enabled: false }` leaves the 404 entirely to Starlight and to your own components.
- `redirect.destination` is an absolute HTTP(S) URL or a path starting with `/`; `redirect.seconds` is a whole number from 1 to 60.
- The plugin sets Starlight's `disable404Route` and injects the page at `/404`. A site-owned `src/pages/404.*` keeps both its page and Starlight's route. A `404.md` in your docs content is no longer rendered by default, so set `redirect: false` to keep it.
- The page loads no analytics and no consent popup, so the redirect page does not send `not_found_viewed`; the Starlight 404 with `redirect: false` still does.

## Use

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import hagilight from '@hagicode/hagilight-starlight';
import { locales } from '@hagicode/hagilight-starlight/locales';

export default defineConfig({
  site: 'https://docs.example.com',
  integrations: [
    starlight({ title: 'Docs', locales, plugins: [hagilight()] }),
  ],
});
```

The plugin also exposes `@hagicode/hagilight-starlight/schema` for optional SEO frontmatter and individual Astro components such as `/Header` and `/MarkdownContent` for custom Starlight overrides. Configure features through the typed `HagilightStarlightOptions` passed to `hagilight()`.

### Logo

The plugin supplies no logo of its own. A site that does not set a Starlight `logo` shows its title as text only in the header. **BREAKING:** earlier versions injected the HagiCode icon (`alt: 'HagiCode'`) into every site without a `logo`, so a site that relied on that fallback loses the icon when it upgrades. A site's own `logo`, including a light and dark pair, is left exactly as configured.

To keep the HagiCode icon, set it explicitly in the Starlight options with the icon that `@hagicode/hagilight-core` ships:

```js
starlight({
  title: 'Docs',
  logo: { src: '@hagicode/hagilight-core/logo.png', alt: 'HagiCode' },
  plugins: [hagilight()],
});
```

The Hagilight demo in this repository uses this form (`examples/demo-starlight-web/astro.config.mjs`), and its built header shows the icon.

### Analytics

`hagilight()` enables PostHog without analytics configuration, an enabled flag, or a consumer project key. It uses `phc_qiVVihsL925ovhPYNdLJWz4k7aoKVMwYCevgZPE6PER5`, API host `https://t.hagicode.com` (managed proxy), UI host `https://us.posthog.com`, person profiles `identified_only`, and SDK defaults `2026-05-30`. Sites with a strict script or connect policy must allow `t.hagicode.com`. Google Analytics and PostHog render together in the generated global Head; 51LA stays in the Footer. PostHog covers all production pages, including localized and 404 pages, independently of Google's existing 404 exclusion. Development pages emit no PostHog loader.

PostHog options follow the Google Analytics provider convention:

| PostHog input | Behavior |
| --- | --- |
| Plugin options omitted, `analytics: {}`, or `posthog` omitted | Enabled with the supplied default key |
| `posthog: {}` | Disabled, like an empty Google Analytics provider |
| `posthog: { apiKey: 'phc_Custom123' }` | Enabled with the custom key |
| `posthog: { enabled: true, apiKey: 'phc_Custom123' }` | Enabled with the custom key |
| `posthog: { enabled: true }` | Configuration error: `apiKey` required |
| `posthog: { enabled: false }` | Disabled independently of Google Analytics and 51LA |
| `posthog: { searchQuery: 'zero-results' }` | Enabled with the default key; search text is sent only for searches with no results |
| `posthog: { searchQuery: 'off' }` | Enabled with the default key; no search text in any event (the default) |

Keys must match `^phc_[A-Za-z0-9]+$`; enabled providers reject missing or malformed keys. Provider options must be objects and `enabled` must be boolean.

```js
hagilight(); // shared analytics defaults
hagilight({ analytics: { posthog: { apiKey: 'phc_Custom123' } } });
hagilight({ analytics: { posthog: { enabled: false } } });
```

A site-owned `components.Head` conflicts with enabled SEO, Google Analytics, or PostHog. To retain it, disable all three head features and explicitly compose the desired metadata and `@hagicode/hagilight-core/GoogleAnalytics` / `@hagicode/hagilight-core/PostHog` components in that Head:

```js
hagilight({
  seo: { enabled: false },
  analytics: {
    googleAnalytics: { enabled: false },
    posthog: { enabled: false },
  },
});
```

`searchQuery` accepts `off` (default) or `zero-results`; any other value fails configuration with an error naming `analytics.posthog.searchQuery`. It never changes whether PostHog is enabled: an object that holds only `searchQuery` counts as omitted, so the default key stays on, while `{}` still disables it. Under `zero-results`, `search_used` carries `query` only when the search returned nothing and the text passes the secret and path filter; see the core README for the exact rules.

The Starlight plugin emits every core event: `not_found_viewed` (404 page), `search_used`, `search_result_clicked` (Pagefind search), `code_copied`, `article_promotion_impression` (end-of-article card), `locale_changed` (language chooser), `locale_redirected` (root transit), and the optional `theme_changed` and `content_width_changed` (theme picker and content width toggle). Docusaurus has no Pagefind search, so it sends no search events, and it has no article promotion impression or theme and width events.

The shared component initializes once per document; SDK defaults own PostHog navigation behavior. Choose one initialization owner and disable this provider when the site already initializes PostHog. Google Analytics and 51LA keep their configured behavior when PostHog is disabled.

Each page registers its site context: `site_framework` `starlight`, the plugin version, `site_id` from `links.siteId` or the site URL's hostname, and a per-page `page_type` (splash pages are `home`, the not-found page is `404`, and other routes are derived from the path, defaulting to `other`). Marked links are captured as `cta_click` on every page that initializes PostHog, including the not-found page, whether or not Google Analytics is enabled.

### Theme picker

By default the plugin replaces Starlight's light/dark toggle with a theme picker offering nine choices: the default theme plus the Ocean, Sakura, and Forest themes in light and dark, and a "Default" choice that follows the visitor's system color scheme and renders the Forest theme. First-time visitors, and visitors with an invalid saved choice, therefore see Forest; the other themes appear only after an explicit selection, which is remembered in `localStorage`.

Earlier versions assigned each first-time visitor a random theme and stored it under `hagilight-theme-random`. That value is now ignored: returning visitors who never picked a theme explicitly see Forest after upgrading, while visitors with an explicit choice keep it.

Disable the picker to keep Starlight's built-in toggle or compose `@hagicode/hagilight-starlight/ThemeSelect` yourself:

```js
hagilight({ themes: { enabled: false } })
```

### Build line

The plugin footer shows the same build line as the Astro package: `Branch:`, `Commit:`, and `Built:` after the attribution. It is always on and has no option of its own. The values come from `HAGILIGHT_BUILD_BRANCH` and `HAGILIGHT_BUILD_COMMIT`, then Git, then `unknown`; the core README gives the order. Detached-HEAD CI checkouts report `Branch: unknown` unless the build step sets `HAGILIGHT_BUILD_BRANCH`, as shown in the Astro README. Footer components mounted directly in a page (`@hagicode/hagilight-starlight/Footer` and `PromotoFooter`) render no build text.

### Site metadata

The plugin writes `/.well-known/hagilight.metadata.json` once per build, after the sitemap, so `discovery` lists the sitemap and any RSS feed that exist. The file's schema and privacy rules are in `@hagicode/hagilight-core`'s README.

- `metadata: false` opts out. `metadata: { name, description }` sets the values; the name defaults to the Starlight `title` for the default locale, then the site hostname.
- Analytics flags report the resolved options. A provider you disable with `analytics` reads `false`. The IDs and keys are never written.
- When the plain-Astro `hagilight()` integration is also registered, this plugin writes the file, including `llms.txt` in `discovery`, whatever the order of registration. Set `metadata: false` here to let the plain-Astro integration write it instead.
- GitHub Pages needs a `.nojekyll` file in the published root, or the `.well-known` directory is dropped. The `/docs/` base path puts the file at `<site URL>/docs/.well-known/hagilight.metadata.json`.

### Body images

`hagilight()` registers the content-image plugin from `@hagicode/hagilight-core/content-images` for the whole site. Every Markdown or MDX body image outside a `<picture>` element gets `loading="lazy"`, `decoding="async"`, and the class `hagilight-content-image`. Values the author set are kept, and logos and showcase images are not changed.

Local body images in `.md` and `.mdx` files are also wrapped in a `<picture>` element with AVIF and WebP `<source>` elements, produced by Astro's image service. The rule is the same for both file types: a relative local image that is not `.svg` or `.gif` and does not resolve into `public/` is wrapped. A Markdown image in an `.mdx` page therefore renders as `picture` with an inner `<img>`, the same as in `.md`. The default sharp service encodes AVIF. With the passthrough no-op service, the wrapper is skipped and one warning is logged. Site-root and remote images, and raw HTML `<img>` tags, are not wrapped. Encoding adds build time, which Astro caches. In `.md`, each `<source>` also carries `src`, `loading`, `decoding`, `width`, and `height` from Astro's output; in `.mdx`, `<source>` carries only `srcset` and `type`. Browsers ignore the extra attributes on `source`, but they are not valid HTML there. The opt-out below turns this step off too. The step adds no option of its own.

Turn it off for the site:

```js
hagilight({ contentImages: { enabled: false } })
```

### Image lightbox

`hagilight()` opens article images in a full-screen viewer by default. Clicking an eligible image, or pressing Enter or Space on it, opens a native `<dialog>`. Inside the viewer:

- Arrow keys and the previous and next controls move between the page's images. There is no wrap at either end. The controls and the counter appear only when the page has more than one image.
- Zoom controls, the mouse wheel, double click and pinch zoom enlarge the image from 1x to 4x. Dragging pans a zoomed image, and a horizontal swipe moves to the next image only at 1x.
- Escape closes the viewer and returns focus to the image that opened it. Tab stays inside the viewer while it is open, and the page does not scroll behind it.
- The viewer shows the full-size image. Where the image has a `title`, that title is the caption; otherwise the alt text is.

An image is eligible when it sits in the article body (`article`, `.sl-markdown-content` or `[role="main"]`), is not inside a link, has a non-empty `src` and non-empty alt text, and does not have `role="presentation"` or `role="none"`. Two images with the same source open one slide. The surfaces the plugin owns (the article promotion card, the footer brand, the consent popup, the not-found hero and the promotion banner) are excluded, and so is anything marked `data-hagilight-lightbox="off"`.

Turn it off for the whole site:

```js
hagilight({ imageLightbox: { enabled: false } })
```

With the option off, no script, stylesheet or trigger is emitted. The option must be an object; a non-boolean `enabled` or a non-object value fails the build, naming `imageLightbox`. Enabling it while `contentComponents.markdownContent` is `false` also fails, because the lightbox mounts through the Hagilight `MarkdownContent`. A site that composes its own content component can mount it with `@hagicode/hagilight-starlight/ImageLightbox` (a component that takes no props, placed inside the article).

Each open sends one `image_lightbox_opened` PostHog event with `index`, `count` and `page_type` (see the core README's event vocabulary). It sends no image address or alt text.

The client script and stylesheet together are 32 KiB at most (minified, uncompressed). `IMAGE_LIGHTBOX_BYTE_CEILING` in `dist/image-lightbox.js` is that limit, and `pnpm run build:example` fails when the example build exceeds it. The measured size of the example build is recorded below.

Measured on the example build (`pnpm run build:example`), the lightbox adds 15,533 bytes of script and stylesheet, under the 32,768-byte ceiling.

### Extension points

`hagilight()` takes an `extensions` object that places your own Astro components at six fixed points. Each value is a file path (relative to the project root, or absolute) or a package specifier. A path that does not exist fails the build, naming `extensions.<key>` and the resolved path.

| Key | Renders | Notes |
| --- | --- | --- |
| `head` | At the end of `<head>`, after the SEO or Starlight head and the analytics tags. | Starts the Head component itself. A site that also sets `components.Head` gets an error. |
| `headerEnd` | In the header's right group, after the language chooser. | Needs `header` enabled. |
| `footerBefore` | Before the footer. | |
| `footerAfter` | After the footer, before the promotion banner. | |
| `articleBefore` | In the article, after the AI author notice and before the page body. | Needs `contentComponents.markdownContent` enabled. |
| `articleAfter` | In the article, after the page body and before the translation notice. | Needs `contentComponents.markdownContent` enabled. |

```js
hagilight({
  extensions: {
    footerAfter: './src/components/FooterNote.astro',
    articleAfter: './src/components/ArticleFeedback.astro',
  },
});
```

An unknown key fails the build and lists the six supported keys. A value that is not a non-empty string fails, and so does a key whose required option is off. With no `extensions`, the generated components are unchanged.

### Open Graph type on splash pages

Starlight writes `og:type` as `article` on every page. On a splash page (a page with `template: splash`, such as the homepage), `hagilight()` writes `website` instead. A site that sets `og:type` itself, through the `head` option or a page's frontmatter `head`, keeps its own value, and the page carries exactly one `og:type` tag. Other pages keep `article`.

### HagiCode showcase

After the body (and any translation notice) of every documentation article, the plugin renders a static HagiCode showcase: a headline, lead, and tagline with calls to action to the website and the documentation, three pillars (Smart, Efficient, Fun), and a closing row with the Windows download button beside a selectable, copy-ready share sentence. The layout follows the showcase's own width: one column when narrow, a three-up pillar row, and a two-column closing row from 36rem, and the pillars beside the pitch from 56rem (for example in the wide content mode). All text is localized for the ten published locales (`en-US`, `zh-CN`, `zh-Hant`, `ja-JP`, `ko-KR`, `de-DE`, `fr-FR`, `es-ES`, `pt-BR`, `ru-RU`) and falls back to English for any other language. Links come from the same locale-aware catalog as the footer.

Turn it off for the whole site, or override it per article:

```js
hagilight({ hagicodePromotion: { enabled: false } })
```

```md
---
title: An article without the showcase
hagicodePromotion: false
---
```

The floating banner is a separate option (`promoto`).

#### Reuse the copy

`@hagicode/hagilight-starlight/showcase` returns the same read-only copy, including the share sentence, so sibling sites can show identical wording:

```js
import { getShowcaseCopy, showcaseLocales } from '@hagicode/hagilight-starlight/showcase';

const copy = getShowcaseCopy('ja-JP'); // English copy for any unsupported locale
copy.shareText; // one sentence that ends with https://www.hagicode.com/
```

The catalog is frozen; changing a returned object throws.

#### Windows download button and the Microsoft badge script

The Windows button follows the official HagiCode website and documentation: the `<ms-store-badge>` element for product `9N3PM0N3SVDW` (`window-mode="direct"`, `theme="auto"`, `size="large"`, badge language matching the page locale). Inside it sits a plain "Get it from Microsoft Store" link to the Store listing, and next to it an "All downloads" link to the localized downloads page for other platforms. The store URL and the downloads URL come from `@hagicode/hagilight-core` (`microsoftStore`, `downloadClient`).

This is the only script the showcase loads: `https://get.microsoft.com/badge/ms-store-badge.bundled.js`, as a module script. It only draws the badge. If your content security policy blocks it, or the reader is offline or blocks third-party scripts, the plain Store link stays visible and works, and nothing else changes. To use the badge, allow `get.microsoft.com` in `script-src`. The loader is emitted once per page, and only when the showcase is enabled. There is no first-party script, no operating-system detection, and no Steam link (the Steam app is retired).

#### Assets and image traffic

The pillar icons and the illustration `cat-head.avif` live in `assets/showcase/`. The three screenshots (`workbench`, `proposal-workflow`, `heroes`) were the footer gallery's images and are no longer rendered, but they remain shipped and in the manifest. The illustration is the R2 object `cat-head-gallery/g067-pixar-style-3d-02.avif` (1024 px) upscaled to the 1200 px minimum; its manifest entry records the source and this transform, with a provenance record in `assets/showcase/manifest.json`. Each entry states its kind (`sourced` from the HagiCode web app or documentation, a hand-authored `svg`, or a `generated` illustration), its source path or generation record (tool, prompt, parameters, date), the crop and conversion applied, its size, and the audit verdict. Nothing is fetched from the product sites at build or read time.

Every asset passes the same audit before it is committed: the current `HagiCode` brand, no Steam or other retired-channel content, no third-party promotion, no credentials, private repository names, or personal data, and rasters at least 1200 px wide. A removable offending region may be cropped out, and the crop is recorded. Pick images in this order to keep traffic low: an audited existing image converted to WebP, then a hand-authored SVG, then a newly generated raster only when neither fits. Generated art is an illustration, never a replica of the product UI, contains no text or logos, is captioned as an illustration, is reviewed by a person, and records its prompt and parameters (never credentials). Generation is an authoring step; the package never calls a generator.

Budgets for the shipped sources, enforced by `pnpm test`: 768 KiB for all showcase sources together, 200 KiB per raster source (AVIF only), and 8 KiB per SVG. `pnpm run build:example` also checks the built output: each delivered raster variant at most 200 KiB, the variants of one format at most 768 KiB together, and each AVIF variant smaller than the WebP variant of the same width.

The illustration renders as a `<picture>` with an AVIF source, a WebP source, and a JPEG `<img>` fallback, at widths 96 and 192 for the call-to-action avatar. The tiers are derived at the consumer's build from the shipped AVIF, with the `sharp` service that Astro already bundles, so no conversion runs outside the site's own build and no external service is involved. The chain needs a transforming image service: with the passthrough `astro/assets/services/noop` service the tiers serve the original bytes, and the plugin logs one warning. Opaque images use the JPEG tier. The JPEG tier cannot carry transparency, so an image that needs alpha needs a PNG tier, which the component does not offer yet, and a budget review before it is added.

Images are served through Astro's image pipeline as responsive, content-hashed files, load lazily with low priority, and sit after the article body, so a reader who does not reach the end downloads none of them.

Measured on `examples/demo-starlight-web` with one warm build each: the nine AVIF variants total 139.0 KiB (largest 41.4 KiB) and the nine JPEG variants total 387.4 KiB (largest 118.2 KiB). The shipped sources are AVIF since the switch from WebP; the tier sizes above were measured before that switch and need re-measuring. The build took 21.6 s without the tiers and 20.4 s with them, a difference within run-to-run noise. A browser that supports AVIF downloads one variant per image, the AVIF one.

#### Adopting and verifying

Upgrading `@hagicode/hagilight`, `@hagicode/hagilight-starlight`, and `@hagicode/hagilight-core` together is the whole change. It needs no configuration, dependency, script, or CI step: the consumer's existing build derives the tiers. If the build logs the passthrough image service warning, remove the `image` service override or use the default `sharp` service.

To check a deployed site, run `curl -sI https://<site>/_astro/<file>.avif` with a real file name from the built `dist/_astro`; it should report `Content-Type: image/avif`. `docs` also previews on Azure Static Web Apps, so check that preview as well. Any host header fix belongs to the owning repository, not to this package.

#### Keep it in sync

The copy and assets mirror `repos/web` and `repos/docs` in the HagiCode monorepo, which this package never edits.

- **Copy:** edit `src/article-promotion-copy/<locale>.ts` (every locale must keep the same fields and feature ids). Terminology is pinned in `GLOSSARY` in `src/article-promotion-copy/index.ts`, seeded from the product locale files in `repos/web/web/src/locales/<locale>/`. `HagiCode`, `OpenSpec`, `Hero Scenario`, `Microsoft Store`, and `Windows` are never translated.
- **Images:** the article footer shows no image now. To show one again, audit the candidate, crop and convert it to AVIF (the AVIF, WebP and JPEG tiers are derived at build time, so an opaque image needs no extra file), add its `manifest.json` entry, and import it in `ArticlePromotion.astro`. `pnpm test` (`test/showcase-assets.test.mjs`) checks that the manifest, the files, and the component imports agree.
- **Random illustration (R2 pool):** the `cat-head` entry in `assets/showcase/manifest.json` carries `source` (`repo: img-gen`, `album`, `objectKey`), its audit, and `pool` (`album`, `maxBytes` 200 KiB, `entries` with `key` and `bytes`). `ArticlePromotion.astro` leads the primary "visit HagiCode" call to action with the illustration as a decorative, captionless `<picture>`. When the `randomAvatar` option is on it carries `data-random-fan` and renders `ArticlePromotionPicker.astro`, so the button shows the turning fan; when it is off the illustration stays a static round avatar. Refresh: take keys from the `cat-head-gallery` album `index.json`, keep 12 to 200 unique keys each within `maxBytes`, audit them text-free and current, update `pool.entries`, and keep the footer pool in `repos/hagilight/packages/core/assets/footer/manifest.json` in step. To rebuild the AVIF, resize the R2 source to 1200 px (lanczos3) and encode AVIF at quality 80 (effort 6). `pnpm test` (`test/showcase-assets.test.mjs`) checks the entry, the pool, the byte caps and the budgets.
- **Options:** `hagicodePromotion: { randomAvatar: false }` keeps the default illustration and loads no picker; `footer: { avatar: false }` removes the footer avatar, and `footer: { randomAvatar: false }` keeps its default. A site whose `img-src` policy blocks `https://img-gen.hagicode.com` keeps the defaults.
- **Badge:** the product id is parsed from the Store URL and the badge language map lives in `src/windows-download.ts`. Re-check both against `repos/docs/src/components/MicrosoftStoreBadge.tsx` and the official site when the Store listing or the supported languages change.

Direct `/PromotoFooter` takes an optional `siteId` prop and passes it to its banner, so the banner's call to action carries campaign tags. The plugin footer does this automatically from `links.siteId`.

The plugin footer and direct `/Footer` and `/PromotoFooter` components append
the literal `Powered By hagilight-starlight@<version>`. The version comes from
this package's own manifest at build time, not from Astro or Starlight.

See the [repository documentation](https://github.com/HagiCode-org/hagilight#readme) for schema setup and feature options.

### Consent

`analytics.consent` (`enabled`, `privacyUrl`, `policyVersion`) is on by default whenever a provider is enabled. The plugin mounts the popup through its generated Footer and Head, on every page including 404, and passes `consent` to the Google Analytics, 51LA and PostHog components. `enabled: false` restores immediate loading; invalid `privacyUrl` or `policyVersion` values fail with the option named. See the core README, "Analytics consent", for the storage names and rules.

#### Regional consent

Set `analytics.consent.regions` to let visitors outside the consent-required countries start analytics without a click. Without it every visitor sees the popup and the output is unchanged. All options sit under `analytics.consent`, with the same names, defaults and errors as the Docusaurus and Astro integrations:

| Option | Default | Values and errors |
| --- | --- | --- |
| `regions` | absent (global consent) | `'default'`, or a non-empty array of upper-case ISO 3166-1 alpha-2 codes that replaces the default set. Other values fail with an error naming `analytics.consent.regions`, which also fails when `enabled` is `false`. |
| `countryCode` | none | One upper-case ISO code that skips detection. Needs `regions`. |
| `regionHook` | none | Name of a function on `window` that returns `'required'`, `'notRequired'`, `'unknown'`, a boolean or a promise of one of these. Needs `regions`. |
| `settingsEntry` | `'requiredOnly'` | `always` also shows Cookie settings to visitors who do not need consent. Needs `regions`. |
| `sessionReplay` | `'optIn'` | `projectDefault` follows the PostHog project. `off` never runs replay in these regions and renders no entry. Needs `regions`. |

A regional-only option set without `regions` fails with an error that names the option and says `regions` is required.

```js
hagilight({ analytics: { consent: { regions: 'default' } } });
hagilight({ analytics: { consent: { regions: ['DE', 'FR'], settingsEntry: 'always' } } });
```

The default consent-required set is the EU27 (AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE), the EEA (IS LI NO), GB, CH and BR. It is a product configuration, not legal advice, and needs confirmation by counsel. A site list replaces it entirely.

Resolution runs in this order: `countryCode`, `regionHook`, the same-origin `/cdn-cgi/trace` `loc` line (1200 ms timeout, no credentials, the IP line is never read), then a time-zone fallback. The whole decision is bounded by 1800 ms. **Fail-closed:** an unknown location, a failing hook, a timeout or an invalid code means consent is required, so the popup appears and no provider loads until the visitor accepts.

`/cdn-cgi/trace` answers only for hostnames proxied through Cloudflare. On `www` it returned no `loc` in verification, so the time-zone fallback decides there unless the site sets `countryCode` or `regionHook`.

With `sessionReplay: 'optIn'`, replay stays off in not-required regions until the visitor allows it from the footer entry "Allow session replay". Google Consent Mode and cookieless pings stay off in every region.

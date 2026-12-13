import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import hagilight from '@hagicode/hagilight-starlight';
import { locales } from '@hagicode/hagilight-starlight/locales';
import { fileURLToPath } from 'node:url';

const base = process.env.HAGILIGHT_EXAMPLE_BASE ?? '/';
const rssOption = (name) => {
  const key = name.replace(/[A-Z]/gu, (letter) => `_${letter}`).toUpperCase();
  return process.env[`HAGILIGHT_RSS_${key}`] !== 'false';
};
const markdown = process.env.HAGILIGHT_EXAMPLE_MARKDOWN_PROCESSOR === 'unified'
  ? { markdown: { processor: (await import('@astrojs/markdown-remark')).unified() } }
  : {};
// 'true' registers plain-Astro hagilight() after the Starlight plugin, 'first' before it.
const discoveryMode = process.env.HAGILIGHT_EXAMPLE_DISCOVERY;
const discovery = discoveryMode === 'true' || discoveryMode === 'first'
  ? [(await import('@hagicode/hagilight/integration')).hagilight()]
  : [];
// HAGILIGHT_EXAMPLE_CONSENT_REGIONS=default (or a comma-separated list of ISO codes) builds the regional consent variant.
const consentRegions = process.env.HAGILIGHT_EXAMPLE_CONSENT_REGIONS;
const withRegionalConsent = (analytics) => (consentRegions === undefined
  ? analytics
  : {
    ...analytics,
    consent: { regions: consentRegions === 'default' ? 'default' : consentRegions.split(',').map((code) => code.trim()) },
  });
const contentImages = process.env.HAGILIGHT_EXAMPLE_CONTENT_IMAGES === 'off'
  ? { contentImages: { enabled: false } }
  : {};
// The demo sets its own header logo. HAGILIGHT_EXAMPLE_LOGO=off builds without one, so the header shows the title alone.
// HAGILIGHT_EXAMPLE_LIGHTBOX=off builds with the image lightbox disabled.
const imageLightbox = process.env.HAGILIGHT_EXAMPLE_LIGHTBOX === 'off' ? { imageLightbox: { enabled: false } } : {};
// HAGILIGHT_EXAMPLE_EXTENSIONS=all fills every extension point, so the build can show each one rendering.
const extensionDir = new URL('./src/extensions/', import.meta.url);
const extensions = process.env.HAGILIGHT_EXAMPLE_EXTENSIONS === 'all'
  ? {
    extensions: {
      head: fileURLToPath(new URL('Head.astro', extensionDir)),
      headerEnd: fileURLToPath(new URL('HeaderEnd.astro', extensionDir)),
      footerBefore: fileURLToPath(new URL('FooterBefore.astro', extensionDir)),
      footerAfter: fileURLToPath(new URL('FooterAfter.astro', extensionDir)),
      articleBefore: fileURLToPath(new URL('ArticleBefore.astro', extensionDir)),
      articleAfter: fileURLToPath(new URL('ArticleAfter.astro', extensionDir)),
    },
  }
  : {};
const logo = process.env.HAGILIGHT_EXAMPLE_LOGO === 'off'
  ? {}
  : { logo: { src: '@hagicode/hagilight-core/logo.png', alt: 'HagiCode' } };

export default defineConfig({
  site: 'https://hagistar.hagicode.com',
  base,
  ...markdown,
  integrations: [
    ...(discoveryMode === 'first' ? discovery : []),
    starlight({
      title: 'Hagilight example',
      ...logo,
      editLink: { baseUrl: 'https://github.com/HagiCode-org/hagilight/edit/main/' },
      locales,
      plugins: [hagilight({
        ...contentImages,
        ...imageLightbox,
        ...extensions,
        ...(process.env.HAGILIGHT_EXAMPLE_METADATA === 'false' ? { metadata: false } : {}),
        seo: {
          enabled: true,
          image: '/share-card.svg',
          organization: {
            name: 'Hagilight',
            url: 'https://hagistar.hagicode.com/',
          },
        },
        rss: {
          includeDocs: rssOption('includeDocs'),
          includeBlog: rssOption('includeBlog'),
        },
        hagicodePromotion: { enabled: process.env.HAGILIGHT_EXAMPLE_PROMOTION !== 'false' },
        promoto: { enabled: true },
        analytics: withRegionalConsent(process.env.HAGILIGHT_EXAMPLE_ANALYTICS === 'off'
          ? { googleAnalytics: { enabled: false }, fiftyOneLa: { enabled: false }, posthog: { enabled: false } }
          : process.env.HAGILIGHT_VIEWPORT_TEST === 'true'
            ? { googleAnalytics: { enabled: false }, fiftyOneLa: { enabled: false } }
            : undefined),
        aiDisclosures: {
          isAITranslation: true,
          isAIAuthor: true,
          sourceLocale: 'root',
        },
        links: {
          siteId: 'hagilight-example',
          siteUrl: 'https://hagistar.hagicode.com/',
        },
      })],
    }),
    ...(discoveryMode === 'first' ? [] : discovery),
  ],
});

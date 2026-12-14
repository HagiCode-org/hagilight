import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executableScripts, verifyPostHog } from '../scripts/posthog-assertions.mjs';
import { SITE_METADATA_PATH } from '@hagicode/hagilight-core/site-metadata';

const root = fileURLToPath(new URL('../', import.meta.url));
const outputDir = join(root, 'examples/demo-web/dist');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

execFileSync(pnpm, ['run', 'build:core-footer-example'], {
  cwd: root,
  stdio: 'pipe',
  timeout: 600000,
  killSignal: 'SIGKILL',
  shell: process.platform === 'win32',
});

const pages = [
  {
    file: 'en-US/index.html',
    locale: 'en-US',
    canonical: 'https://hagilight.hagicode.com/en-US/',
    fallbackId: 'demo-web-fallback-en',
    labels: ['Live component', 'Live in document head', 'Optional · production-only scripts'],
  },
  {
    file: 'zh-CN/index.html',
    locale: 'zh-CN',
    canonical: 'https://hagilight.hagicode.com/zh-CN/',
    fallbackId: 'demo-web-fallback-zh',
    labels: ['实时组件', '真实文档 head', '可选 · 仅生产环境加载脚本'],
  },
];
const manifests = ['astro', 'core'].map((directory) =>
  JSON.parse(readFileSync(join(root, `packages/${directory}/package.json`), 'utf8')));
const config = readFileSync(join(root, 'examples/demo-web/astro.config.mjs'), 'utf8');
const englishFeed = readFileSync(join(outputDir, 'rss.xml'), 'utf8');
const englishAliasFeed = readFileSync(join(outputDir, 'rss.en.xml'), 'utf8');
const chineseFeed = readFileSync(join(outputDir, 'rss.zh-CN.xml'), 'utf8');

function feedItems(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gu)].map(([, item]) => item);
}

test('root explicitly adopts transit with a static continuation to real English content', () => {
  const html = readFileSync(join(outputDir, 'index.html'), 'utf8');
  assert.match(html, /data-root-transit/u);
  assert.match(html, /<h1\b[^>]*>Opening Hagilight<\/h1>/u);
  assert.match(html, /href="\/en-US\/"[^>]*data-transit-continue/u);
  assert.match(html, /href="\/zh-CN\/"[^>]*lang="zh-CN"/u);
  assert.match(html, /noindex,follow/u);
  assert.match(html, /rel="canonical" href="https:\/\/hagilight.hagicode.com\/en-US\/"/u);
  assert.match(html, /<span class="brand"[^>]*><img src="\/_astro\/logo\.[^"]+\.png" width="28" height="28" alt(?:=""){0,1}[^>]*>Hagilight<\/span>/u);
  assert.doesNotMatch(readFileSync(join(outputDir, 'zh-CN/index.html'), 'utf8'), /data-root-transit/u);
});

test('both locale pages cover every plain-Astro and shared-core export with localized navigation and real examples', () => {
  const featureIds = [
    'footer',
    'copyright',
    'site-links',
    'promotion',
    'logo',
    'seo-head',
    'seo-tools',
    'favicon',
    'rss',
    'analytics',
    'content-images',
  ];

  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    assert.ok(html.includes(`<html lang="${page.locale}"`), `${page.file} has its locale`);
    for (const manifest of manifests) {
      for (const exportPath of Object.keys(manifest.exports)) {
        assert.ok(html.includes(`${manifest.name}/${exportPath.slice(2)}`), `${page.file} documents ${manifest.name}/${exportPath.slice(2)}`);
      }
    }
    for (const id of featureIds) {
      assert.ok(html.includes(`href="#${id}"`), `${page.file} links to ${id}`);
      assert.ok(html.includes(`id="${id}"`), `${page.file} contains ${id}`);
    }
    assert.ok(html.includes('href="/en-US/" lang="en-US"'), `${page.file} links to English`);
    assert.ok(html.includes('href="/zh-CN/"'), `${page.file} links to Simplified Chinese`);
    assert.match(html, /<a class="feed-link" href="\/rss\.xml">[^<]+<\/a>/u);
    assert.match(html, new RegExp(`<a href="/sitemap-index\\.xml"[^>]*>(?:<span class="hagilight-icon"[^>]*></span>)?${page.locale === 'zh-CN' ? '站点地图' : 'Sitemap'}</a>`, 'u'));
    for (const label of page.labels) assert.ok(html.includes(label), `${page.file} labels ${label}`);
    assert.match(html, /<footer\b/u, `${page.file} renders the package footer`);
    assert.match(html, /hagilight-footer__copyright[^>]*>[\s\S]*?© \d{4} HagiCode/u);
    assert.ok(html.includes('@hagicode/hagilight-core/Footer'), `${page.file} documents the supported core Footer`);
    const banner = html.match(/<hagilight-promoto-banner\b[^>]*>/u)?.[0] ?? '';
    assert.ok(banner.includes(page.fallbackId), `${page.file} carries its localized banner fallback`);
    assert.ok(
      banner.includes('&quot;link&quot;:&quot;#footer-preview&quot;'),
      `${page.file} banner fallback targets the footer`,
    );
    assert.match(html, /@hagicode\/hagilight-core\/links/u);
  }
});

test('plain-Astro footer includes one exact package-version attribution and preserves footer details', () => {
  const version = manifests[0].version;
  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/u)?.[0];
    assert.ok(footer, `${page.file} has a footer`);
    assert.equal(
      footer.split(`Powered By hagilight@${version}`).length - 1,
      1,
      `${page.file} has exactly one attribution from the @hagicode/hagilight manifest`,
    );
    assert.doesNotMatch(footer, /Powered By hagilight-starlight@/u);
    assert.ok(
      footer.includes(`© ${new Date().getFullYear()} HagiCode</span> | <span class="hagilight-footer__attribution"`),
      `${page.file} appends the attribution inside the existing copyright paragraph`,
    );
    assert.ok(footer.includes('beian.miit.gov.cn/'), `${page.file} retains the filing links`);
    assert.ok(footer.includes('www.gov.cn') || footer.includes('www.beian.gov.cn'), `${page.file} retains the public-security filing link`);
    const expectedRss = page.locale === 'zh-CN'
      ? ['https://hagilight.hagicode.com/rss.xml', 'https://hagilight.hagicode.com/rss.zh-CN.xml']
      : ['https://hagilight.hagicode.com/rss.xml'];
    for (const destination of expectedRss) {
      assert.ok(footer.includes(destination), `${page.file} retains ${destination}`);
    }
    // The footer's only script is its avatar picker (one module, no inline analytics or external source).
    assert.ok((footer.match(/<script\b/gu) ?? []).length <= 1, `${page.file} has at most the avatar picker script`);
    assert.doesNotMatch(footer, /<script\b[^>]*\bsrc=|posthog|gtag|https?:\/\/[^"]*(?:version|registry)/iu);
  }
});

test('every plain-Astro footer shows one branch, commit, and build-time span after the attribution, and all pages share one build time', () => {
  const builtAt = new Set();
  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/u)?.[0];
    assert.ok(footer, `${page.file} has a footer`);
    for (const field of ['branch', 'commit', 'builtAt']) {
      assert.equal(footer.split(`data-build-field="${field}"`).length - 1, 1, `${page.file} has one ${field} span`);
    }
    assert.ok(
      footer.indexOf('hagilight-footer__attribution') < footer.indexOf('data-build-field="branch"'),
      `${page.file} shows the build spans after the attribution`,
    );
    assert.match(footer, /data-build-field="branch"[^>]*>Branch: [^<]+<\/span>/u, `${page.file} labels the branch`);
    assert.match(footer, /data-build-field="commit"[^>]*>Commit: (?:unknown|[0-9a-f]{7})<\/span>/u, `${page.file} labels the commit`);
    const time = footer.match(/<time\b[^>]*datetime="([^"]+)"/u)?.[1];
    assert.match(time ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u, `${page.file} has a UTC build time`);
    builtAt.add(time);
  }
  assert.equal(builtAt.size, 1, 'every page of one build shares one build time');
});

test('built footer tags tracked quick and community links and leaves other links untagged', () => {
  const expected = {
    downloadClient: ['download', /\/desktop\/?$/],
    microsoftStore: ['store', /9N3PM0N3SVDW$/],
    dockerCompose: ['navigation', /docker-compose\/?$/],
    productDocs: ['navigation', /product-overview\/?$/],
    blogPosts: ['navigation', /\/blog\/?$/],
    github: ['community', /github\.com\/HagiCode-org\/site$/],
    discord: ['community', /discord\.gg\//],
    issueFeedback: ['community', /\/issues$/],
  };
  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/u)?.[0];
    assert.ok(footer, `${page.file} has a footer`);
    const anchors = [...footer.matchAll(/<a\b[^>]*>/gu)].map(([anchor]) => anchor);
    const attribute = (anchor, name) => anchor.match(new RegExp(`${name}="([^"]*)"`, 'u'))?.[1];
    const allTagged = anchors.filter((anchor) => anchor.includes('data-ga-label='));
    // The product statement's two calls to action report from their own location.
    const brandTagged = allTagged.filter((anchor) => attribute(anchor, 'data-ga-location') === 'footer_brand');
    const tagged = allTagged.filter((anchor) => !brandTagged.includes(anchor));
    assert.deepEqual(
      brandTagged.map((anchor) => attribute(anchor, 'data-ga-label')).sort(),
      ['downloadClient', 'productDocs'],
      `${page.file} reports the product statement calls to action as footer_brand`,
    );

    assert.deepEqual(
      tagged.map((anchor) => attribute(anchor, 'data-ga-label')).sort(),
      Object.keys(expected).sort(),
      `${page.file} tags exactly the tracked footer links`,
    );
    for (const anchor of tagged) {
      const label = attribute(anchor, 'data-ga-label');
      const [category, destination] = expected[label];
      assert.equal(attribute(anchor, 'data-ga-category'), category, `${page.file} ${label} category`);
      assert.equal(attribute(anchor, 'data-ga-location'), 'footer', `${page.file} ${label} location`);
      assert.match(attribute(anchor, 'href'), destination, `${page.file} ${label} destination`);
    }
    const untagged = anchors.filter((anchor) => !anchor.includes('data-ga-'));
    for (const fragment of ['beian.miit.gov.cn', 'sitemap-index.xml', 'rss']) {
      assert.ok(untagged.some((anchor) => anchor.includes(fragment)), `${page.file} leaves ${fragment} untagged`);
    }
    assert.ok(
      untagged.some((anchor) => /target="_blank"/u.test(anchor) && /hagicode\.com|docs\./u.test(anchor)),
      `${page.file} leaves related-site links untagged`,
    );
    assert.doesNotMatch(html, /<script[^>]*analytics-events/u, 'demo pages without Google Analytics load no tracker');
  }
});

test('built page heads contain route metadata, truthful JSON-LD, RSS discovery, and favicon', () => {
  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    assert.match(head, new RegExp(`<link rel="canonical" href="${page.canonical.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}"`, 'u'));
    assert.match(head, /property="og:title"/u);
    assert.match(head, /name="twitter:title"/u);
    assert.match(head, /type="application\/rss\+xml"/u);
    assert.match(head, /rel="icon" href="[^"]+\.ico" type="image\/x-icon"/u);

    const structuredData = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gu)]
      .map(([, json]) => JSON.parse(json));
    // The default Organization comes first; the consumer's WebSite suppresses the default one.
    assert.deepEqual(structuredData.map(({ '@type': type }) => type), ['Organization', 'WebSite', 'WebPage']);
    assert.equal(structuredData[0].url, 'https://hagilight.hagicode.com/');
    assert.equal(structuredData[1].url, 'https://hagilight.hagicode.com/');
    assert.equal(structuredData[2].url, page.canonical);
    assert.equal(typeof structuredData[2].description, 'string');
    for (const property of ['og:url', 'og:type', 'og:site_name', 'og:locale']) {
      assert.equal(head.split(`property="${property}"`).length - 1, 1, `${page.file} has one ${property}`);
    }
    assert.equal(head.split('name="twitter:card"').length - 1, 1, `${page.file} has one twitter:card`);
    assert.match(head, new RegExp(`property="og:locale" content="${page.locale.replace('-', '_')}"`, 'u'));
    assert.match(head, /property="og:site_name" content="Hagilight"/u);
  }
  assert.match(config, /import \{ hagilight, hagilightFavicon \} from '@hagicode\/hagilight\/integration'/u);
  assert.match(config, /hagilightFavicon\(\)/u);
  assert.match(config, /hagilight\(\{ rss: \{ getFeed: '\.\/src\/rss-feed\.ts' \}/u);
});

test('integration feeds keep English and Chinese metadata, items, and links separate', () => {
  assert.match(englishFeed, /^<\?xml/u);
  assert.equal(englishFeed, englishAliasFeed);
  assert.match(englishFeed, /<title>Hagilight core package showcase<\/title>/u);
  assert.match(englishFeed, /<description>English updates from the standalone Hagilight Astro demo\.<\/description>/u);
  assert.match(englishFeed, /<language>en-US<\/language>/u);
  assert.deepEqual(
    feedItems(englishFeed).map((item) => item.match(/<title>([^<]+)<\/title>/u)[1]),
    [
      'Explore Hagilight core, without Starlight.',
      'Review generated Footer feed links.',
    ],
  );
  assert.match(englishFeed, /<link>https:\/\/hagilight\.hagicode\.com\/en-US\/#live-footer-example<\/link>/u);
  assert.doesNotMatch(englishFeed, /探索 Hagilight core/u);

  assert.match(chineseFeed, /<title>Hagilight 独立 Astro 示例<\/title>/u);
  assert.match(chineseFeed, /<description>来自 Hagilight 独立 Astro 示例的简体中文更新。<\/description>/u);
  assert.match(chineseFeed, /<language>zh-CN<\/language>/u);
  assert.deepEqual(
    feedItems(chineseFeed).map((item) => item.match(/<title>([^<]+)<\/title>/u)[1]),
    [
      '探索 Hagilight core，无需 Starlight。',
      '查看自动生成的页脚订阅链接。',
    ],
  );
  assert.match(chineseFeed, /<link>https:\/\/hagilight\.hagicode\.com\/zh-CN\/#live-footer-example<\/link>/u);
  assert.doesNotMatch(chineseFeed, /Explore Hagilight core/u);
});

test('generated Footer shows one English feed and default plus current-language Chinese feeds', () => {
  for (const [page, expected] of [
    ['en-US/index.html', [['https://hagilight.hagicode.com/rss.xml', 'RSS Feed']]],
    ['zh-CN/index.html', [
      ['https://hagilight.hagicode.com/rss.xml', 'RSS 订阅'],
      ['https://hagilight.hagicode.com/rss.zh-CN.xml', '当前语言 RSS'],
    ]],
  ]) {
    const html = readFileSync(join(outputDir, page), 'utf8');
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/u)?.[0];
    assert.ok(footer, `${page} has a Footer`);
    const actual = [...footer.matchAll(/<a\b[^>]*href="([^"]*rss[^"]*)"[^>]*>(?:<span class="hagilight-icon"[^>]*><\/span>)?([^<]*)<\/a>/giu)]
      .map(([, href, label]) => [href, label]);
    assert.deepEqual(actual, expected, `${page} has the expected generated RSS links`);
  }
});

test('showcase documents production PostHog accurately and retains responsive accessible styles', () => {
  const html = pages.map(({ file }) => readFileSync(join(outputDir, file), 'utf8')).join('\n');
  assert.doesNotMatch(html, /does not track visitors|does not load analytics|不会跟踪访客|不会加载分析脚本/u);
  assert.ok(html.includes('Production visits send activity'));
  assert.ok(html.includes('生产环境访问会向'));
  assert.doesNotMatch(html, /googletagmanager\.com|sdk\.51\.la\/js-sdk|LA_COLLECT/u);

  const css = readdirSync(join(outputDir, '_astro'))
    .filter((file) => file.endsWith('.css'))
    .map((file) => readFileSync(join(outputDir, '_astro', file), 'utf8'))
    .join('\n');
  assert.match(css, /:focus-visible/u);
  assert.match(css, /(?:max-width:\s*42rem|width<=42rem)/u);
  assert.match(css, /prefers-reduced-motion:\s*reduce/u);
  assert.match(css, /overflow-x:\s*auto/u);
});

test('every locale and transit page initializes PostHog once in the production head', () => {
  for (const file of ['index.html', ...pages.map(({ file }) => file)]) {
    verifyPostHog(readFileSync(join(outputDir, file), 'utf8'), file);
  }
});

// Runs before the development-server test, which rewrites dist/en-US/index.html in the shared output directory.
test('the plain-Astro demo build writes the site metadata file with llms discovery and built-page analytics flags', () => {
  const metadata = JSON.parse(readFileSync(join(outputDir, SITE_METADATA_PATH), 'utf8'));
  assert.equal(metadata.schemaVersion, 1);
  assert.equal(metadata.generator.name, '@hagicode/hagilight');
  assert.equal(metadata.discovery.llms, '/llms.txt');
  assert.equal(metadata.discovery.sitemap, '/sitemap-index.xml');
  const builtPages = ['index.html', 'en-US/index.html', 'zh-CN/index.html']
    .map((file) => readFileSync(join(outputDir, file), 'utf8'));
  const loaderPresent = (predicate) => builtPages.some(predicate);
  assert.equal(metadata.analytics.googleAnalytics, loaderPresent((html) => html.includes('https://www.googletagmanager.com/gtag/js')));
  assert.equal(metadata.analytics.fiftyOneLa, loaderPresent((html) => html.includes('id="LA_COLLECT"') && html.includes('https://sdk.51.la/js-sdk-pro.min.js')));
  assert.equal(metadata.analytics.posthog, loaderPresent((html) => html.includes('__hagilightPosthogInitialized')));
  assert.equal(metadata.analytics.posthog, true, 'the demo enables PostHog');
  assert.deepEqual(metadata.languages.locales.map(({ code }) => code), ['en-US', 'zh-CN']);
  // The schema example in the core README has the same keys, in the same order, as this build writes.
  const readme = readFileSync(join(root, 'packages/core/README.md'), 'utf8');
  const example = JSON.parse(readme.slice(readme.indexOf('## Site metadata file')).match(/```json\n([\s\S]*?)```/u)[1]);
  assert.deepEqual(Object.keys(metadata), Object.keys(example));
  assert.deepEqual(Object.keys(metadata.site), Object.keys(example.site));
  assert.deepEqual(Object.keys(metadata.build), Object.keys(example.build));
  assert.deepEqual(Object.keys(metadata.languages.locales[0]), Object.keys(example.languages.locales[0]));
});

test('development pages emit no executable PostHog initialization or loader', async () => {
  const { dev } = await import('astro');
  const server = await dev({
    root: join(root, 'examples/demo-web'),
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'silent',
  });
  try {
    for (const path of ['/', '/zh-CN/']) {
      const response = await fetch(`http://127.0.0.1:${server.address.port}${path}`);
      assert.equal(response.status, 200, path);
      const scripts = executableScripts(await response.text());
      assert.doesNotMatch(scripts, /posthog\.init|posthog\.com|__hagilightPosthogInitialized/u, path);
    }
  } finally {
    await server.stop();
  }
});

test('built body images are normalized while logos and the plain-Astro config stay unchanged', () => {
  assert.doesNotMatch(config, /contentImages/u);
  const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'u'))?.[1];

  for (const page of pages) {
    const html = readFileSync(join(outputDir, page.file), 'utf8');
    const images = [...html.matchAll(/<img\b[^>]*>/gu)].map(([tag]) => tag);
    const local = images.find((tag) => /\ssrc="\/_astro\/content-image-local\.[^"]+\.webp"/u.test(tag));
    const rootSample = images.find((tag) => /\ssrc="\/_astro\/root-sample\.[^"]+\.webp"/u.test(tag));
    assert.ok(local, `${page.file} renders the optimized local body image`);
    assert.ok(rootSample, `${page.file} renders the second local body image`);

    for (const tag of [local, rootSample]) {
      assert.equal(attribute(tag, 'loading'), 'lazy', `${page.file} lazy-loads ${attribute(tag, 'src')}`);
      assert.equal(attribute(tag, 'decoding'), 'async', `${page.file} decodes ${attribute(tag, 'src')} asynchronously`);
      assert.equal(attribute(tag, 'class'), 'hagilight-content-image', `${page.file} marks ${attribute(tag, 'src')}`);
    }

    const logo = images.find((tag) => /\ssrc="\/_astro\/logo\./u.test(tag));
    assert.ok(logo, `${page.file} renders the header logo`);
    assert.doesNotMatch(logo, /hagilight-content-image/u, `${page.file} leaves the logo unmarked`);
    assert.equal(attribute(logo, 'loading'), 'eager', `${page.file} keeps the header logo eager`);
    assert.ok(html.includes('@hagicode/hagilight-core/content-images'), `${page.file} documents the content-images export`);
  }
});

test('sitemap and robots output use the configured base path', () => {
  for (const base of ['/', '/discovery-base/']) {
    if (base !== '/') {
      execFileSync(pnpm, ['run', 'build:core-footer-example'], {
        cwd: root,
        env: { ...process.env, HAGILIGHT_DEMO_BASE: base },
        stdio: 'pipe',
        timeout: 600000,
        killSignal: 'SIGKILL',
        shell: process.platform === 'win32',
      });
    }

    const buildRoot = outputDir;
    const robots = readFileSync(join(buildRoot, 'robots.txt'), 'utf8');
    const sitemapIndex = readFileSync(join(buildRoot, 'sitemap-index.xml'), 'utf8');
    const baseUrl = base === '/' ? '' : base.slice(0, -1);
    const sitemapUrl = `https://hagilight.hagicode.com${baseUrl}/sitemap-index.xml`;
    const home = readFileSync(join(buildRoot, 'en-US/index.html'), 'utf8');
    assert.equal(robots, `User-agent: *\nAllow: /\nSitemap: ${sitemapUrl}\n`);
    assert.match(home, new RegExp(`<a href="${baseUrl}/sitemap-index\\.xml"[^>]*>(?:<span class="hagilight-icon"[^>]*></span>)?Sitemap</a>`, 'u'));
    assert.match(sitemapIndex, /<sitemapindex\b/u);

    const sitemapFile = sitemapIndex.match(/<loc>[^<]*\/([^/<]+\.xml)<\/loc>/u)?.[1];
    assert.ok(sitemapFile, 'sitemap index references a generated sitemap file');
    const sitemap = readFileSync(join(buildRoot, sitemapFile), 'utf8');
    assert.ok(sitemap.includes(`https://hagilight.hagicode.com${baseUrl}/`));
    assert.ok(sitemap.includes(`https://hagilight.hagicode.com${baseUrl}/zh-CN/`));
  }
});

test('the built Mermaid page has a section for every recorded diagram type, the stylesheet link and the module script', () => {
  const html = readFileSync(join(outputDir, 'mermaid', 'index.html'), 'utf8');
  const { types } = JSON.parse(readFileSync(join(root, 'test', 'fixtures', 'mermaid-diagram-types.json'), 'utf8'));
  const sections = [...html.matchAll(/data-mermaid-type="([^"]+)"/gu)].map(([, id]) => id);
  assert.deepEqual(sections, types.map(({ id }) => id), 'one section per recorded type, in the recorded order');
  assert.equal([...html.matchAll(/<pre class="mermaid"[^>]*>/gu)].length, types.length, 'one diagram source per section');
  assert.match(html, /<link rel="stylesheet" href="[^"]+\.css">/u, 'the built page links a package stylesheet');
  assert.match(html, /<script type="module" src="[^"]+\.js"><\/script>/u, 'the built page loads the demo module script');
});

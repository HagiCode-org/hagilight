import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyLink,
  getLinkRel,
  resolveSiteLinks,
  withCampaignUtm,
} from '@hagicode/hagilight-core/links';

test('resolves localized links with nonempty fallback labels', () => {
  const traditional = resolveSiteLinks('zh-Hant');
  const unknown = resolveSiteLinks('de-DE');
  const root = resolveSiteLinks('root');

  assert.equal(root.header[0].label, '首页');
  assert.equal(root.header[1].href, 'https://docs.hagicode.com/blog/');
  assert.equal(traditional.header[0].label, '首頁');
  assert.equal(unknown.header[0].label, 'Startseite');
  assert.equal(unknown.header[1].label, 'Blog');
  assert.equal(resolveSiteLinks('zh-CN').header[1].href, 'https://docs.hagicode.com/blog/');
  assert.equal(traditional.header[1].href, 'https://docs.hagicode.com/zh-Hant/blog/');
  assert.equal(resolveSiteLinks('ja-jp').header[1].href, 'https://docs.hagicode.com/ja-JP/blog/');
  assert.equal(unknown.header[1].href, 'https://docs.hagicode.com/de-DE/blog/');
  assert.equal(resolveSiteLinks('unsupported').header[1].href, 'https://docs.hagicode.com/en-US/blog/');
  assert.equal(traditional.header[0].href, 'https://www.hagicode.com/zh-Hant/');
  assert.equal(unknown.header[2].href, 'https://www.hagicode.com/de-DE/about/');
  assert.ok(!resolveSiteLinks('ja-JP').quick.some((link) => link.id === 'rss'));
  assert.equal(resolveSiteLinks('ja-JP', { rssFeedUrl: 'https://example.com/feed.xml' })
    .quick.find((link) => link.id === 'rss').href, 'https://example.com/feed.xml');
  assert.equal(resolveSiteLinks('zh-CN').quick.find((link) => link.id === 'sitemap').label, '站点地图');
  assert.equal(resolveSiteLinks('zh-CN').quick.find((link) => link.id === 'sitemap').href, '/sitemap-index.xml');
  assert.equal(resolveSiteLinks('en-US', {
    overrides: { sitemap: { href: '/manual/sitemap-index.xml' } },
  }).quick.find((link) => link.id === 'sitemap').href, '/manual/sitemap-index.xml');
});

test('matches Docs footer destinations, order, and localized link copy', () => {
  const links = resolveSiteLinks('en-US', { rssFeedUrl: 'https://docs.example.com/feed.xml' });
  assert.deepEqual(links.quick.map(({ id }) => id), [
    'downloadClient', 'microsoftStore', 'dockerCompose', 'productDocs', 'blogPosts', 'rss', 'sitemap', 'about',
  ]);
  assert.deepEqual(links.community.map(({ id }) => id), [
    'github', 'discord', 'issueFeedback', 'contactEmail', 'qqGroup',
  ]);
  assert.deepEqual(links.relatedSites.map(({ id }) => id), [
    'hagitask', 'costCalculator',
    'hagicode-main', 'hagicode-docs', 'newbe-blog', 'index-data', 'compose-builder', 'status-page',
    'awesome-sites', 'awesome-design-gallery', 'soul-builder', 'openspec-docs', 'omniroute-docs',
    'imagewidget-docs', 'fullstack-tutorial', 'gallery', 'impeccable-site', 'steamworks', 'superducky-docs', 'superducky-store',
    'modsift-docs', 'superducky-release', 'hagilight-demo', 'hagilight-starlight-demo', 'hagilight-docusaurus-demo',
  ]);
  assert.equal(links.quick[0].label, 'Download HagiCode');
  assert.equal(links.quick[1].label, 'Download HagiCode for Windows');
  assert.equal(links.quick.at(-1).label, 'About HagiCode');
  assert.equal(links.relatedSites[0].href, 'https://tasks.hagicode.com/');
  assert.equal(links.relatedSites[1].href, 'https://cost.hagicode.com');
  assert.equal(links.quick.find(({ id }) => id === 'microsoftStore').href,
    'https://apps.microsoft.com/detail/9N3PM0N3SVDW');
  assert.equal(links.community.find(({ id }) => id === 'issueFeedback').href,
    'https://github.com/HagiCode-org/site/issues');
  assert.equal(links.community.find(({ id }) => id === 'contactEmail').href,
    'mailto:support@hagicode.com');
  const mainSite = links.relatedSites.find(({ id }) => id === 'hagicode-main');
  assert.equal(mainSite.name, 'HagiCode Main Site');
  assert.equal(mainSite.description, 'Primary product entry.');
  assert.equal(mainSite.href, 'https://www.hagicode.com/en-US/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'openspec-docs').href,
    'https://openspec.hagicode.com/en-US/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'omniroute-docs').href,
    'https://omniroute.hagicode.com/en-US/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'awesome-design-gallery').href,
    'https://design.hagicode.com/en-US/');
  assert.deepEqual(links.filings.map(({ href }) => href), [
    'https://beian.miit.gov.cn/',
    'http://www.beian.gov.cn/portal/registerSystemInfo',
  ]);
});

test('includes Awesome Sites in the shared footer links for every locale', () => {
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const sites = resolveSiteLinks(locale).relatedSites.filter(({ id }) => id === 'awesome-sites');
    assert.equal(sites.length, 1);
    assert.equal(sites[0].name, 'Awesome Sites');
    assert.equal(sites[0].href, 'https://awesome.hagicode.com/');
    assert.equal(sites[0].target, '_blank');
    assert.equal(sites[0].rel, 'noopener');
  }
});

test('includes the Fullstack tutorial site with a localized description for every locale', () => {
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const sites = resolveSiteLinks(locale).relatedSites.filter(({ id }) => id === 'fullstack-tutorial');
    assert.equal(sites.length, 1);
    assert.equal(sites[0].name, 'HagiCode Fullstack');
    assert.equal(sites[0].href, 'https://fullstack.hagicode.com/');
    assert.equal(sites[0].target, '_blank');
    assert.equal(sites[0].rel, 'noopener');
    assert.ok(sites[0].description.length > 0);
  }
  const english = resolveSiteLinks('en-US').relatedSites.find(({ id }) => id === 'fullstack-tutorial');
  const chinese = resolveSiteLinks('zh-CN').relatedSites.find(({ id }) => id === 'fullstack-tutorial');
  assert.notEqual(english.description, chinese.description);
});

test('includes the Gallery site last with a localized description for every locale', () => {
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const sites = resolveSiteLinks(locale).relatedSites.filter(({ id }) => id === 'gallery');
    assert.equal(sites.length, 1);
    assert.equal(sites[0].name, 'HagiCode Gallery');
    assert.equal(sites[0].href, 'https://gallery.hagicode.com/');
    assert.equal(sites[0].target, '_blank');
    assert.equal(sites[0].rel, 'noopener');
    assert.ok(sites[0].description.length > 0);
  }
  assert.notEqual(
    resolveSiteLinks('en-US').relatedSites.find(({ id }) => id === 'gallery').description,
    resolveSiteLinks('zh-CN').relatedSites.find(({ id }) => id === 'gallery').description,
  );
});

test('includes the Impeccable Commands site with a localized description for every locale', () => {
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const sites = resolveSiteLinks(locale).relatedSites.filter(({ id }) => id === 'impeccable-site');
    assert.equal(sites.length, 1);
    assert.equal(sites[0].name, 'Impeccable Commands');
    assert.equal(sites[0].href, `https://impeccable.hagicode.com/${locale}/`);
    assert.equal(sites[0].target, '_blank');
    assert.equal(sites[0].rel, 'noopener');
    assert.ok(sites[0].description.length > 0);
  }
  assert.notEqual(
    resolveSiteLinks('en-US').relatedSites.find(({ id }) => id === 'impeccable-site').description,
    resolveSiteLinks('zh-CN').relatedSites.find(({ id }) => id === 'impeccable-site').description,
  );
  assert.deepEqual(
    resolveSiteLinks('en-US').relatedSites.slice(-9).map(({ id }) => id),
    [
      'impeccable-site', 'steamworks', 'superducky-docs', 'superducky-store', 'modsift-docs',
      'superducky-release', 'hagilight-demo', 'hagilight-starlight-demo', 'hagilight-docusaurus-demo',
    ],
  );
  assert.equal(
    resolveSiteLinks('en-US', { siteId: 'impeccable-site' }).relatedSites.some(({ id }) => id === 'impeccable-site'),
    false,
  );
});

test('includes the SuperDucky site and Microsoft Store entries with a localized description for every locale', () => {
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const { relatedSites } = resolveSiteLinks(locale);
    const site = relatedSites.find(({ id }) => id === 'superducky-docs');
    const store = relatedSites.find(({ id }) => id === 'superducky-store');
    assert.equal(site.href, 'https://sd.hagicode.com/');
    assert.equal(site.rel, 'noopener');
    assert.equal(store.href, 'https://apps.microsoft.com/detail/9NDBTDKQBX30');
    assert.equal(store.rel, 'noopener noreferrer');
    for (const entry of [site, store]) {
      assert.equal(entry.target, '_blank');
      assert.ok(entry.name.trim() && entry.description.length > 0);
    }
  }
  assert.equal(resolveSiteLinks('zh-CN').relatedSites.find(({ id }) => id === 'superducky-store').name,
    '下载超级丫丫(Microsoft Store)');
  // SuperDucky Docs lists neither itself nor, through its own URL, a duplicate of its site entry.
  assert.ok(!resolveSiteLinks('en-US', { siteId: 'superducky-docs', siteUrl: 'https://sd.hagicode.com/' })
    .relatedSites.some(({ id }) => id === 'superducky-docs'));
});

test('ModSift Docs links to its root in every locale and is excluded from its own footer', () => {
  const siteUrl = 'https://modsift.hagicode.com/';
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const links = resolveSiteLinks(locale);
    const entry = [...links.columns, ...links.groups].flatMap(({ entries }) => entries)
      .find(({ id }) => id === 'modsift-docs');
    assert.equal(entry?.href, siteUrl, locale);
  }
  const ownFooter = resolveSiteLinks('en-US', { siteId: 'modsift-docs', siteUrl });
  assert.ok(![...ownFooter.columns, ...ownFooter.groups].some(({ entries }) => entries.some(({ id }) => id === 'modsift-docs')));
});

test('Image Widget Docs links to its root in every locale and is excluded from its own footer', () => {
  const siteUrl = 'https://imagewidget.hagicode.com/';
  for (const locale of [
    'zh-CN', 'zh-Hant', 'en-US', 'ja-JP', 'ko-KR',
    'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ru-RU',
  ]) {
    const links = resolveSiteLinks(locale);
    const entry = [...links.columns, ...links.groups].flatMap(({ entries }) => entries)
      .find(({ id }) => id === 'imagewidget-docs');
    assert.equal(entry?.href, siteUrl, locale);
    assert.equal(entry?.label, links.relatedSites.find(({ id }) => id === 'imagewidget-docs').name, locale);
  }
  const ownFooter = resolveSiteLinks('en-US', { siteId: 'imagewidget-docs', siteUrl });
  assert.ok(![...ownFooter.columns, ...ownFooter.groups].some(({ entries }) => entries.some(({ id }) => id === 'imagewidget-docs')));
});

test('the Fullstack entry can be removed, replaced, or excluded on its own site', () => {
  assert.ok(!resolveSiteLinks('en-US', {
    removeLinks: { relatedSites: ['fullstack-tutorial'] },
  }).relatedSites.some(({ id }) => id === 'fullstack-tutorial'));
  assert.ok(!resolveSiteLinks('en-US', {
    relatedSites: [{ id: 'custom', name: 'Custom', url: 'https://custom.example/' }],
  }).relatedSites.some(({ id }) => id === 'fullstack-tutorial'));
  assert.ok(!resolveSiteLinks('en-US', {
    siteUrl: 'https://fullstack.hagicode.com',
  }).relatedSites.some(({ id }) => id === 'fullstack-tutorial'));
});

test('renders localized filing labels while keeping the canonical filing numbers', () => {
  const zh = resolveSiteLinks('zh-CN');
  const en = resolveSiteLinks('en-US');
  const ja = resolveSiteLinks('ja-JP');
  const de = resolveSiteLinks('de-DE');

  assert.equal(zh.filings[0].label, '闽ICP备2026004153号-1');
  assert.equal(zh.filings[1].label, '闽公网安备35011102351148号');
  assert.equal(en.filings[0].label, 'ICP Filing 闽ICP备2026004153号-1');
  assert.equal(en.filings[1].label, 'Public Security Filing 闽公网安备35011102351148号');
  assert.equal(ja.filings[0].label, 'ICP届出 闽ICP备2026004153号-1');
  assert.equal(de.filings[1].label, 'Sicherheitsregistrierung 闽公网安备35011102351148号');
  assert.equal(resolveSiteLinks('zh-Hant').filings[0].label, '闽ICP备2026004153号-1');
});

test('shows the generated current-language RSS feed after the default RSS link', () => {
  const links = resolveSiteLinks('zh-CN', {
    rssFeedUrl: 'https://docs.example.com/rss.xml',
    rssLocaleFeedUrl: 'https://docs.example.com/rss.zh-CN.xml',
  });

  assert.deepEqual(links.quick.slice(4, 7).map(({ id, label, href }) => ({ id, label, href })), [
    { id: 'blogPosts', label: '博客文章', href: 'https://docs.hagicode.com/blog/' },
    { id: 'rss', label: 'RSS 订阅', href: 'https://docs.example.com/rss.xml' },
    {
      id: 'rssLocale',
      label: '当前语言 RSS',
      href: 'https://docs.example.com/rss.zh-CN.xml',
    },
  ]);
  assert.ok(!resolveSiteLinks('zh-CN', {
    rssFeedUrl: '/rss.xml',
    rssLocaleFeedUrl: '/rss.zh-CN.xml',
    removeLinks: { quick: ['rss'] },
  }).quick.some(({ id }) => id === 'rssLocale'));
  assert.throws(
    () => resolveSiteLinks('zh-CN', { rssLocaleFeedUrl: 'javascript:alert(1)' }),
    /Unsupported link protocol/,
  );
});

test('uses localized paths for marked related sites and leaves other sites unchanged', () => {
  const links = resolveSiteLinks('zh-Hant');

  assert.equal(links.relatedSites.find(({ id }) => id === 'openspec-docs').href,
    'https://openspec.hagicode.com/zh-Hant/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'omniroute-docs').href,
    'https://omniroute.hagicode.com/zh-Hant/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'awesome-design-gallery').href,
    'https://design.hagicode.com/zh-Hant/');
  assert.equal(links.relatedSites.find(({ id }) => id === 'newbe-blog').href,
    'https://newbe.hagicode.com/');
});

test('localizes the renamed download entries and ecosystem defaults', () => {
  const links = resolveSiteLinks('zh-CN', { rssFeedUrl: '/rss.xml' });

  assert.deepEqual(links.quick.slice(0, 2).map(({ label }) => label), [
    '下载 HagiCode',
    '下载 HagiCode Windows 版本',
  ]);
  assert.equal(links.relatedSites[0].name, 'HagiTask');
  assert.equal(links.relatedSites[0].description, '任务与工作流管理');
  assert.equal(links.relatedSites[1].name, '算一算，AI会不会淘汰我');
});

test('uses consumer-owned localized destinations and labels', () => {
  const links = resolveSiteLinks('en-US', {
    overrides: {
      blog: {
        href: { 'en-US': '/journal/', 'zh-CN': '/cn/journal/' },
        label: { 'en-US': 'Journal' },
      },
    },
  });

  assert.equal(links.header[1].href, '/journal/');
  assert.equal(links.header[1].label, 'Journal');
  assert.equal(links.quick.find((link) => link.id === 'blogPosts').href, '/journal/');
});

test('filters related-site self, rendered destinations, and duplicate URLs', () => {
  const links = resolveSiteLinks('en-US', {
    siteId: 'current',
    siteUrl: 'https://current.example/docs/',
    relatedSites: [
      { id: 'current', name: 'Current', url: 'https://elsewhere.example/' },
      { id: 'home', name: 'Home', url: 'https://www.hagicode.com' },
      { id: 'self-url', name: 'Self URL', url: 'https://current.example/docs/#top' },
      { id: 'first', name: 'First', url: 'https://related.example/site/' },
      { id: 'duplicate', name: 'Duplicate', url: 'https://related.example/site/#section' },
    ],
  });

  assert.deepEqual(links.relatedSites.map(({ id }) => id), ['home', 'first']);
});

test('an empty related-site override disables the bundled Docs-derived list', () => {
  assert.equal(resolveSiteLinks('en-US', { relatedSites: [] }).relatedSites.length, 0);
});

test('replaces bundled sites with snapshot order and localized names without duplicate destinations', () => {
  const defaults = resolveSiteLinks('en-US').relatedSites;
  const links = resolveSiteLinks('zh-Hant', {
    siteId: 'hagicode-main',
    extraLinks: {
      community: [{ id: 'calculator-link', label: 'Calculator', href: 'https://cost.hagicode.com', external: true }],
    },
    relatedSites: [
      { id: 'hagicode-main', name: 'Main', url: 'https://www.hagicode.com/' },
      { id: 'hagicode-docs', name: { 'en-US': 'Docs', 'zh-Hant': '文件' }, url: 'https://docs.hagicode.com/zh-Hant/' },
      { id: 'calculator', name: 'Calculator', url: 'https://cost.hagicode.com/' },
      { id: 'first', name: 'First', url: 'https://example.com/tool/' },
      { id: 'duplicate', name: 'Duplicate', url: 'https://example.com/tool/#details' },
    ],
  });

  assert.deepEqual(links.relatedSites.map(({ id }) => id), ['hagicode-docs', 'first']);
  assert.equal(links.relatedSites[0].name, '文件');
  // Related sites are campaign-tagged after deduplication, as footer links are.
  assert.equal(links.relatedSites[0].href,
    'https://docs.hagicode.com/zh-Hant/?utm_source=hagicode-main&utm_medium=footer&utm_campaign=hagicode-docs&utm_content=footer');
  assert.equal(links.relatedSites[0].rel, 'noopener');
  assert.deepEqual(resolveSiteLinks('en-US').relatedSites, defaults);
  assert.throws(
    () => resolveSiteLinks('en-US', {
      relatedSites: [{ id: 'unsafe', name: 'Unsafe', url: 'javascript:alert(1)' }],
    }),
    /Unsupported link protocol/,
  );
});

test('composes additions and ID removals independently across all footer sections', () => {
  const links = resolveSiteLinks('zh-CN', {
    removeLinks: {
      relatedSites: ['hagitask'],
      quick: ['downloadClient'],
      community: ['github'],
    },
    extraLinks: {
      relatedSites: [{
        id: 'consumer-ecosystem',
        name: { 'zh-CN': '自有站点', 'en-US': 'Consumer site' },
        description: { 'zh-CN': '自有说明', 'en-US': 'Consumer description' },
        url: 'https://consumer.example/',
      }],
      quick: [{ id: 'consumer-quick', href: '/install/', label: { 'zh-CN': '安装', 'en-US': 'Install' } }],
      community: [{ id: 'consumer-community', href: 'https://community.example/', label: 'Community', external: true }],
    },
  });

  assert.ok(!links.relatedSites.some(({ id }) => id === 'hagitask'));
  assert.equal(links.relatedSites.at(-1).name, '自有站点');
  assert.equal(links.relatedSites.at(-1).description, '自有说明');
  assert.ok(!links.quick.some(({ id }) => id === 'downloadClient'));
  assert.equal(links.quick.at(-1).id, 'consumer-quick');
  assert.equal(links.quick.at(-1).label, '安装');
  assert.ok(!links.community.some(({ id }) => id === 'github'));
  assert.equal(links.community.at(-1).id, 'consumer-community');
  assert.equal(links.community.at(-1).target, '_blank');
  assert.equal(links.community.at(-1).rel, 'noopener noreferrer');
});

test('composes ecosystem additions with related-site replacement and removal', () => {
  const links = resolveSiteLinks('en-US', {
    relatedSites: [
      { id: 'replace-me', name: 'Replace me', url: 'https://replace.example/' },
      { id: 'keep-me', name: 'Keep me', url: 'https://keep.example/' },
    ],
    removeLinks: { relatedSites: ['replace-me'] },
    extraLinks: {
      relatedSites: [{ id: 'appended', name: 'Appended', url: 'https://append.example/' }],
    },
  });

  assert.deepEqual(links.relatedSites.map(({ id }) => id), ['keep-me', 'appended']);
});

test('keeps first IDs and destinations when additions collide with existing entries', () => {
  const links = resolveSiteLinks('en-US', {
    relatedSites: [],
    extraLinks: {
      quick: [
        { id: 'downloadClient', href: 'https://custom.example/', label: 'ID collision' },
        { id: 'same-url', href: 'https://docs.hagicode.com/en-US/product-overview/', label: 'URL collision' },
        { id: 'first', href: 'https://custom.example/', label: 'First custom' },
        { id: 'duplicate', href: 'https://custom.example/#section', label: 'Duplicate custom' },
      ],
      relatedSites: [
        { id: 'duplicate-site', name: 'Quick link duplicate', url: 'https://custom.example/' },
        { id: 'first-site', name: 'First site', url: 'https://unique.example/' },
        { id: 'duplicate-site-two', name: 'Duplicate site', url: 'https://unique.example/#section' },
      ],
    },
  });

  assert.ok(!links.quick.some(({ label }) => ['ID collision', 'URL collision', 'Duplicate custom'].includes(label)));
  assert.equal(links.quick.find(({ id }) => id === 'first').label, 'First custom');
  assert.deepEqual(links.relatedSites.map(({ id }) => id), ['first-site']);
});

test('applies ID removals to the effective replacement list before appending sites', () => {
  const links = resolveSiteLinks('en-US', {
    relatedSites: [{ id: 'custom-default', name: 'Custom default', url: 'https://default.example/' }],
    removeLinks: { relatedSites: ['custom-default'] },
    extraLinks: { relatedSites: [{ id: 'custom-addition', name: 'Custom addition', url: 'https://added.example/' }] },
  });

  assert.deepEqual(links.relatedSites.map(({ id }) => id), ['custom-addition']);
});

test('filters the bundled Docs sites by the consumer ID and URL', () => {
  const links = resolveSiteLinks('en-US', {
    siteId: 'newbe-blog',
    siteUrl: 'https://index.hagicode.com/data/',
  });

  assert.ok(!links.relatedSites.some(({ id }) => id === 'newbe-blog'));
  assert.ok(!links.relatedSites.some(({ id }) => id === 'index-data'));
});

test('lists the Docs site for other sites and leaves it out of its own footer', () => {
  const other = resolveSiteLinks('en-US', { siteId: 'soul-builder', siteUrl: 'https://soul.hagicode.com/' });
  const docs = other.relatedSites.find(({ id }) => id === 'hagicode-docs');
  assert.equal(docs?.untaggedHref, 'https://docs.hagicode.com/');
  assert.equal(new URL(docs.href).origin, 'https://docs.hagicode.com');
  assert.equal(docs?.name, 'HagiCode Docs');

  const own = resolveSiteLinks('en-US', { siteId: 'hagicode-docs', siteUrl: 'https://docs.hagicode.com/' });
  assert.ok(!own.relatedSites.some(({ id }) => id === 'hagicode-docs'));
});

test('external links open safely in a new tab and unsafe protocols are rejected', () => {
  const links = resolveSiteLinks('en-US', {
    extraLinks: { community: [{ href: 'https://example.com/community', label: 'Community', external: true }] },
  });
  const github = links.community.find((link) => link.id === 'github');
  const custom = links.community.find((link) => link.id === 'community-custom-1');

  assert.equal(github.target, '_blank');
  assert.equal(github.rel, 'noopener');
  assert.equal(custom.target, '_blank');
  assert.equal(custom.rel, 'noopener noreferrer');
  assert.equal(links.filings[0].target, '_blank');
  assert.equal(links.filings[0].rel, 'noopener noreferrer');
  assert.equal(links.filings[0].ariaLabel, 'View ICP filing information');
  assert.throws(
    () => resolveSiteLinks('en-US', { overrides: { blog: { href: 'javascript:alert(1)' } } }),
    /Unsupported link protocol/,
  );
  assert.throws(
    () => resolveSiteLinks('en-US', {
      extraLinks: { relatedSites: [{ id: 'unsafe', name: 'Unsafe', url: 'javascript:alert(1)' }] },
    }),
    /Unsupported link protocol/,
  );
  assert.throws(
    () => resolveSiteLinks('en-US', {
      extraLinks: { quick: [{ id: 'unsafe', href: 'javascript:alert(1)', label: 'Unsafe' }] },
    }),
    /Unsupported link protocol/,
  );
});

test('uses RSS override before configured feed and omits RSS when neither exists', () => {
  const absent = resolveSiteLinks('en-US');
  const configured = resolveSiteLinks('en-US', {
    rssFeedUrl: 'https://example.com/configured.xml',
    overrides: { rss: { href: 'https://example.com/override.xml' } },
  });
  const overrideOnly = resolveSiteLinks('en-US', {
    overrides: { rss: { href: '/feeds/site.xml' } },
  });

  assert.ok(!absent.quick.some(({ id }) => id === 'rss'));
  assert.equal(configured.quick.find(({ id }) => id === 'rss').href, 'https://example.com/override.xml');
  assert.equal(overrideOnly.quick.find(({ id }) => id === 'rss').href, '/feeds/site.xml');
  assert.throws(
    () => resolveSiteLinks('en-US', { rssFeedUrl: 'javascript:alert(1)' }),
    /Unsupported link protocol/,
  );
});

test('classifies destinations by parsed host and never by substring', () => {
  for (const href of [
    'https://docs.hagicode.com/blog/',
    'https://hagicode.com/',
    'https://www.hagicode.com/en-US/desktop/',
    'HTTPS://DOCS.HAGICODE.COM/x',
    'https://github.com/HagiCode-org/site/issues',
    'https://github.com/hagicode-org/site',
  ]) assert.equal(classifyLink(href), 'first-party', href);

  for (const href of [
    'https://hagicode.com.evil.example/',
    'https://nothagicode.com/',
    'https://github.com/HagiCode-org-fake/site',
    'https://example.com/hagicode.com',
    'https://discord.gg/b5kDHUcUZY',
    'https://apps.microsoft.com/detail/9N3PM0N3SVDW',
  ]) assert.equal(classifyLink(href), 'third-party', href);

  assert.equal(classifyLink('/desktop/history'), 'same-origin');
  assert.equal(classifyLink('/index-catalog.json'), 'same-origin');
  assert.equal(classifyLink('https://current.example/docs/x', { origin: 'https://current.example' }), 'same-origin');
});

test('maps each destination class to its relation attribute', () => {
  assert.equal(getLinkRel('same-origin'), 'noopener');
  assert.equal(getLinkRel('first-party'), 'noopener');
  assert.equal(getLinkRel('third-party'), 'noopener noreferrer');
});

test('footer and filing links take their rel from the destination class', () => {
  const links = resolveSiteLinks('en-US');
  const rel = (list, id) => list.find((link) => link.id === id)?.rel;

  assert.equal(rel(links.community, 'github'), 'noopener');
  assert.equal(rel(links.community, 'discord'), 'noopener noreferrer');
  assert.equal(rel(links.community, 'qqGroup'), 'noopener noreferrer');
  assert.equal(rel(links.quick, 'microsoftStore'), 'noopener noreferrer');
  assert.equal(rel(links.filings, 'icpFiling'), 'noopener noreferrer');
  assert.equal(rel(links.filings, 'publicSecurityFiling'), 'noopener noreferrer');
  assert.equal(rel(links.quick, 'downloadClient'), undefined);
});

test('footer destinations on hagicode.com are tagged with the site identifier, link id and footer content', () => {
  const links = resolveSiteLinks('en-US', { siteId: 'docs' });
  const href = (list, id) => list.find((link) => link.id === id)?.href;

  assert.equal(href(links.quick, 'downloadClient'),
    'https://www.hagicode.com/en-US/desktop/?utm_source=docs&utm_medium=footer&utm_campaign=downloadClient&utm_content=footer');
  assert.equal(href(links.quick, 'blogPosts'),
    'https://docs.hagicode.com/en-US/blog/?utm_source=docs&utm_medium=footer&utm_campaign=blogPosts&utm_content=footer');
  assert.equal(href(links.community, 'github'), 'https://github.com/HagiCode-org/site');
  assert.equal(href(links.community, 'discord'), 'https://discord.gg/b5kDHUcUZY');
  assert.equal(href(links.filings, 'icpFiling'), 'https://beian.miit.gov.cn/');
  assert.equal(links.header[1].href, 'https://docs.hagicode.com/en-US/blog/');
});

test('same-origin footer destinations stay clean when the site URL is known', () => {
  const links = resolveSiteLinks('en-US', { siteId: 'docs', siteUrl: 'https://docs.hagicode.com/' });
  assert.equal(links.quick.find((link) => link.id === 'blogPosts').href, 'https://docs.hagicode.com/en-US/blog/');
});

test('campaign tags skip untagged classes and unidentified sites', () => {
  const tagged = (href, options = {}) => withCampaignUtm(href, { siteId: 'docs', medium: 'footer', ...options });

  assert.equal(tagged('https://discord.gg/b5kDHUcUZY'), 'https://discord.gg/b5kDHUcUZY');
  assert.equal(tagged('https://github.com/HagiCode-org/site'), 'https://github.com/HagiCode-org/site');
  assert.equal(tagged('mailto:support@hagicode.com'), 'mailto:support@hagicode.com');
  assert.equal(tagged('tel:+8600000000'), 'tel:+8600000000');
  assert.equal(tagged('/install/'), '/install/');
  assert.equal(tagged('http://www.hagicode.com/en-US/desktop/'), 'http://www.hagicode.com/en-US/desktop/');
  assert.equal(tagged('https://docs.hagicode.com/blog/', { origin: 'https://docs.hagicode.com' }),
    'https://docs.hagicode.com/blog/');
  assert.equal(withCampaignUtm('https://www.hagicode.com/en-US/desktop/', { medium: 'footer' }),
    'https://www.hagicode.com/en-US/desktop/');
  assert.equal(withCampaignUtm('https://www.hagicode.com/en-US/desktop/', { siteId: '  ', medium: 'footer' }),
    'https://www.hagicode.com/en-US/desktop/');
});

test('campaign tags keep existing values, other parameters and fragments', () => {
  assert.equal(withCampaignUtm('https://www.hagicode.com/?utm_source=newsletter', { siteId: 'docs', medium: 'footer' }),
    'https://www.hagicode.com/?utm_source=newsletter&utm_medium=footer');
  assert.equal(withCampaignUtm('https://www.hagicode.com/a/?q=1#top', { siteId: 'docs', medium: 'footer' }),
    'https://www.hagicode.com/a/?q=1&utm_source=docs&utm_medium=footer#top');
  assert.equal(
    withCampaignUtm('https://www.hagicode.com/?utm_source=a&utm_medium=b', { siteId: 'docs', medium: 'footer' }),
    'https://www.hagicode.com/?utm_source=a&utm_medium=b',
  );
});

test('campaign and content tags are added only when their keys are absent', () => {
  const base = 'https://www.hagicode.com/en-US/desktop/';
  assert.equal(withCampaignUtm(base, { siteId: 'docs', medium: 'promoto', campaign: 'omniroute', content: 'promoto_banner' }),
    `${base}?utm_source=docs&utm_medium=promoto&utm_campaign=omniroute&utm_content=promoto_banner`);
  assert.equal(withCampaignUtm(`${base}?utm_campaign=spring&utm_content=hero`, {
    siteId: 'docs', medium: 'promoto', campaign: 'omniroute', content: 'promoto_banner',
  }), `${base}?utm_campaign=spring&utm_content=hero&utm_source=docs&utm_medium=promoto`);
  assert.equal(withCampaignUtm(base, { siteId: 'docs', medium: 'footer', campaign: '  ', content: null }),
    `${base}?utm_source=docs&utm_medium=footer`);
  assert.equal(withCampaignUtm(base, { siteId: 'docs', medium: 'footer', campaign: 'a b/c' }),
    `${base}?utm_source=docs&utm_medium=footer&utm_campaign=a%20b%2Fc`);
  assert.equal(withCampaignUtm('https://docs.hagicode.com/blog/', { siteId: 'docs', medium: 'article', campaign: 'home', content: 'article_promotion' }),
    'https://docs.hagicode.com/blog/?utm_source=docs&utm_medium=article&utm_campaign=home&utm_content=article_promotion');
  assert.equal(withCampaignUtm('https://discord.gg/b5kDHUcUZY', { siteId: 'docs', medium: 'article', campaign: 'x', content: 'y' }),
    'https://discord.gg/b5kDHUcUZY');
});

test('a tagged footer link keeps its untagged destination for the brand block to re-tag', () => {
  const links = resolveSiteLinks('en-US', { siteId: 'docs' });
  const download = links.quick.find((link) => link.id === 'downloadClient');

  assert.equal(download.untaggedHref, 'https://www.hagicode.com/en-US/desktop/');
  assert.match(download.href, /utm_content=footer$/u);
  assert.equal(resolveSiteLinks('en-US').quick.find((link) => link.id === 'downloadClient').untaggedHref, undefined);
});

test('a tagged extra link collapses with the clean default destination', () => {
  const links = resolveSiteLinks('en-US', {
    siteId: 'docs',
    extraLinks: {
      quick: [{
        id: 'desktop-extra',
        href: 'https://www.hagicode.com/en-US/desktop/?utm_source=other&utm_medium=banner',
        label: 'Desktop extra',
      }],
    },
  });
  const desktop = links.quick.filter((link) => link.href.startsWith('https://www.hagicode.com/en-US/desktop/'));

  assert.equal(desktop.length, 1);
  assert.equal(desktop[0].id, 'downloadClient');
});


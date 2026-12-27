import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveSiteLinks } from '../packages/core/dist/links.js';
import { DISCORD_INVITE_URL, QQ_GROUP_COPY, QQ_GROUPS, placeQqCard, renderQqGroup } from '../packages/core/dist/qq-group.js';
import { QQ_GROUP_QR } from '../packages/core/dist/qq-group-qr.js';

test('each group has its number, its link and a QR code made for that link', () => {
  assert.equal(QQ_GROUPS.main.number, '610394020');
  assert.equal(QQ_GROUPS.mods.number, '755123281');
  for (const [id, group] of Object.entries(QQ_GROUPS)) assert.equal(QQ_GROUP_QR[id].url, group.joinUrl);
});

test('the main group matches the footer community link', () => {
  const link = resolveSiteLinks('zh-CN').community.find((item) => item.id === 'qqGroup');
  assert.equal(link.href, QQ_GROUPS.main.joinUrl);
  assert.ok(link.label.includes(QQ_GROUPS.main.number));
});

test('markup is localized, shows the number and links to the join page', () => {
  assert.equal(Object.keys(QQ_GROUP_COPY).length, 10);
  const html = renderQqGroup({ locale: 'root' });
  assert.match(html, /lang="zh-CN"/);
  assert.match(html, /QQ 群 <span class="hagilight-qq__pill-number">610394020</);
  assert.ok(html.includes(`href="${QQ_GROUPS.main.joinUrl}"`));
  assert.ok(html.includes('popovertarget="hagilight-qq-main-hero"'));
  assert.ok(html.includes('id="hagilight-qq-main-hero" popover'));
  assert.match(renderQqGroup({ locale: 'en' }), /Copy number/);
});

test('the mod group renders its own number, name and link', () => {
  const html = renderQqGroup({ group: 'mods', id: 'a b"' });
  assert.ok(html.includes('Mods from hagicode'));
  assert.ok(html.includes('755123281') && !html.includes('610394020'));
  assert.ok(html.includes('id="hagilight-qq-mods-a-b-"'));
});

test('both groups in every locale also link to the Discord server from the footer', () => {
  const link = resolveSiteLinks('en-US').community.find((item) => item.id === 'discord');
  assert.equal(link.href, DISCORD_INVITE_URL);
  for (const group of Object.keys(QQ_GROUPS)) {
    for (const locale of Object.keys(QQ_GROUP_COPY)) {
      assert.ok(renderQqGroup({ group, locale }).includes(`class="hagilight-qq__discord" href="${DISCORD_INVITE_URL}"`));
    }
  }
});

test('the card stays inside the viewport and flips above a low trigger', () => {
  const card = { width: 384, height: 220 };
  const viewport = { width: 1280, height: 720 };
  assert.deepEqual(placeQqCard({ left: 100, top: 300, bottom: 340 }, card, viewport), { x: 100, y: 350 });
  assert.deepEqual(placeQqCard({ left: 1200, top: 600, bottom: 640 }, card, viewport), { x: 888, y: 370 });
});

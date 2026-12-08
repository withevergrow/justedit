/* Share as template link, Copy embed code, and the read-only viewer (/embed/). */
'use strict';
const { BATCHES } = require('./_poster.js');
const { ringIn, unringIn } = require('./_ring.js');
const { codePicture } = require('./_term.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await t.studio('/studio/?agent=1');
    await p.click('.sxa-ask [data-yes]');
    await t.pause(600);
    await p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('instant');
      for (const b of B) await LEAgent.apply(b.ops, { label: b.label });
      await LEAgent.apply([{ op: 'rename', name: 'Bake sale poster' }, { op: 'page.add', id: 'p2', background: '#FFF8EC', layers: [{ id: 'p2-title', type: 'text', text: 'What we are baking', font: 'Anton', size: 96, color: '#14213D', x: 90, y: 110, w: 900 }, { id: 'p2-list', type: 'text', text: 'Sourdough\nCinnamon buns\nLemon cake', font: 'Inter', size: 60, color: '#17131F', x: 90, y: 330, w: 900 }] }], { label: 'Second page' });
      await LEAgent.apply([{ op: 'page.select', page: 0 }], { label: 'Back to page 1' });
      await LEAgent.end({ summary: 'Made a two page poster' });
    }, BATCHES);
    await t.pause(1200);
    await p.click('.sxa-bar [data-act="more"]').catch(() => {});
    await p.click('.sxa-bar [data-act="off"]').catch(() => {});
    await p.keyboard.press('Escape');
    await t.pause(500);
    await p.getByRole('button', { name: 'Menu' }).first().click();
    await t.pause(900);
    await p.mouse.move(700, 420);
    await p.locator('#sx-mm-tab-save').dispatchEvent('click');
    await t.pause(800);
    await t.shot('embed-menu', { ring: p.locator('button:has-text("Share as a template link")').first(), ringPad: 5 });
    await p.locator('button:has-text("Share as a template link")').first().click();
    await t.pause(2500);
    await ringIn(p, '.sxd-share', ['.sxd-share [data-embed]'], 5);
    await t.shot('embed-share', { ring: undefined });
    await unringIn(p);
    await p.click('.sxd-share [data-embed]');
    await t.pause(900);
    const code = await p.evaluate(() => navigator.clipboard.readText());
    const m = /src="([^"]+)"/.exec(code);
    const src = m[1].replace(/&amp;/g, '&');
    await p.keyboard.press('Escape');
    /* The copied code, as it really is (the long link is shortened in the picture only). */
    const shown = code.replace(/#d=[A-Za-z0-9_-]+/, '#d=PAYLOAD');
    await codePicture(p, base, t, 'embed-code', { title: 'Embed code', sub: 'pasted into a page', blocks: [{ title: 'What Copy embed code puts on the clipboard (the long link is shortened to PAYLOAD)', sub: 'HTML', lang: 'html', text: shown }] });

    const local = src.replace(/^https?:\/\/[^/]+/, '');
    await p.goto(base + local, { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('viewer-top', { ring: 'a:has-text("Open in the studio to edit"), button:has-text("Open in the studio to edit")', ringPad: 4 });
    await p.getByRole('button', { name: /next/i }).first().click();
    await t.pause(1500);
    await t.shot('viewer-page2', { ring: 'button[aria-label*="revious" i], button:has-text("Previous")', ringPad: 4 });
    await p.goto(base + local.replace('/embed/', '/embed/?theme=dark'), { waitUntil: 'networkidle' });
    await t.pause(2000);
    await t.shot('viewer-dark');
    for (const n of ['quote-card', 'event-invite', 'tips-carousel']) {
      await p.goto(base + '/embed/?src=/examples/designs/' + n + '.jedesign.json', { waitUntil: 'networkidle' });
      await t.pause(2500);
      await t.shot('example-' + n);
    }
    await p.goto(base + '/embed/', { waitUntil: 'networkidle' });
    await t.pause(1200);
    await t.shot('viewer-empty');
  }
};

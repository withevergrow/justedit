/* Shared steps for the expert-retouch captures. Files starting with "_" are helpers, not captures. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const COURT = '/assets/photos/stock/campaign-sport/campaign-sport-06.webp';
const DUNES = '/assets/photos/stock/travel-landscape/travel-landscape-005.webp';
const PORTRAIT = '/assets/photos/collage/people-07.jpg';
const L = {
  COURT, DUNES, PORTRAIT,
  /* Opens a photo, switches the studio to Expert and waits for the effect packs. */
  async start(p, t, src, o) {
    o = o || {};
    await t.studio('/studio/');
    await t.fromPhoto(src || PORTRAIT);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.mode('expert'));
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await p.evaluate(() => window.LE.fxBoot && window.LE.fxBoot.load());
    await p.waitForFunction(() => window.LE.fx && window.LE.fx.defs && window.LE.fx.defs().length > 60, null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.waitForTimeout(400);
  },
  tool(p, id) { return p.evaluate((i) => window.LE.expert.tools.activate(i), id); },
  cat(p, id) { return p.evaluate((i) => window.LE.expert.workspace.components().develop.cat(i), id); },
  reveal(p, id) { return p.evaluate((i) => window.LE.expert.workspace.components().develop.reveal(i, true), id); },
  addFx(p, type, params) {
    return p.evaluate(([ty, pr]) => { const id = window.LEStudio.targetImage().id; window.LE.expert.doc.addFx(id, ty, pr || {}, 'help-' + ty); }, [type, params || {}]);
  },
  screenRect(p) {
    return p.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image'); return c.scene.screenRect(l.id); });
  },
  /* Three bracketed copies of one sample photo (about -2, 0 and +2 stops), made with ffmpeg into a temporary folder. */
  brackets(root) {
    const src = path.join(root, 'assets', 'photos', 'stock', 'interiors', 'interiors-010-full.jpg');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-brk-'));
    return [['under', 0.25], ['normal', 1], ['over', 4]].map(([n, g]) => {
      const out = path.join(dir, 'bracket-' + n + '.jpg');
      const e = "'clip(pow(pow(val/255,2.2)*" + g + ",1/2.2)*255,0,255)'";
      const vf = 'lutrgb=r=' + e + ':g=' + e + ':b=' + e;
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', vf, '-q:v', '2', out]);
      if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr);
      return out;
    });
  },
  /* Collapses the Scopes and Layers panes so the develop panel has the whole height of the inspector. */
  async panes(p, hide) {
    for (const nm of hide || ['Scopes', 'Layers']) {
      const b = p.locator('#xp-right button.xp-pane-tog[aria-expanded="true"]', { hasText: nm }).first();
      if (await b.count()) await b.click();
    }
    await p.waitForTimeout(500);
  },
  /* Drags an Expert slider (its track has role="slider") to a value. */
  async slide(p, track, to, steps) {
    const b = await track.boundingBox();
    const v0 = +(await track.getAttribute('aria-valuenow')), mn = +(await track.getAttribute('aria-valuemin')), mx = +(await track.getAttribute('aria-valuemax'));
    const xAt = (v) => b.x + b.width * (v - mn) / (mx - mn);
    await p.mouse.move(xAt(v0), b.y + b.height / 2, { steps: 12 }); await p.mouse.down();
    await p.mouse.move(xAt(to), b.y + b.height / 2, { steps: steps || 22 }); await p.mouse.up();
  },
  card(p, id) { return p.locator('#xp-right [data-card="' + id + '"]').first(); },
  /* The split view (Scopes header), divider dragged across the photo, then switched off. */
  async split(p, t) {
    const btn = p.locator('#xp-right [data-xp-cmp="split"]').first();
    await t.tap(btn, 16); await p.waitForTimeout(600);
    const d = p.locator('.xp-divider:visible').first();
    const b = await d.boundingBox().catch(() => null);
    const r = await L.screenRect(p);
    if (b) {
      const y = r.top + r.height * 0.5;
      await p.mouse.move(b.x + b.width / 2, y, { steps: 14 }); await p.mouse.down();
      await p.mouse.move(r.left + r.width * 0.8, y, { steps: 26 });
      await p.mouse.move(r.left + r.width * 0.3, y, { steps: 34 });
      await p.mouse.up();
    }
    await p.waitForTimeout(900);
    return btn;
  },
  /* Opens the studio in Expert with nothing on the page, ready for a RAW or HDR link. */
  async blank(p, t, query) {
    await t.studio('/studio/' + query);
    await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 60000 });
    await p.waitForTimeout(1000);
  },
  /* Waits until the studio has a layer that carries RAW or HDR data and its picture is on the canvas. */
  async rawLayer(p, ms) {
    await p.waitForFunction(() => { const c = window.LEStudio; return c && c.scene.layers().some((l) => l.raw && l.raw.source); }, null, { timeout: ms || 150000 });
    await p.waitForTimeout(6000);
  },
  settle(p, ms) { return p.waitForTimeout(ms || 1500); }
};
module.exports = L;

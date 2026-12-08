/* One "Glass and light" look: pictures of finding it, its controls and a finished background, and (for the looks that take
   a photo) the same look applied to a sample photo. Used by every glass-*.js capture. */
'use strict';
const L = require('./_lib.js');
const P = '#sx-panel-body';

const away = (p) => p.mouse.move(1200, 120);
const closeAndFit = (p) => p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.scene.select([]); c.cmd('fit'); });

/* cfg: { id, name, slug, preset (index of a preset for the finished picture), photo: sample photo name or null } */
function glass(cfg) {
  return {
    kind: 'shots',
    timeout: 240000,
    async run(p, base, t) {
      await L.blank(p, t);
      await t.panel('apps');
      await t.pause(500);
      /* Find it: type the name in the Apps search box. */
      await t.tap(p.getByPlaceholder('Search apps or what you need'));
      await p.getByPlaceholder('Search apps or what you need').fill(cfg.name);
      await t.pause(900);
      const row = p.locator('.sxm-app').filter({ hasText: cfg.name }).first();
      await row.waitFor({ timeout: 10000 });
      await away(p);
      await t.pause(300);
      await t.shot(cfg.slug + '-find', { ring: row });
      if (process.env.BG_ONLY === 'find') return;
      await row.click();
      await p.waitForSelector(P + ' .bgx-randomise', { timeout: 40000 });
      await t.pause(2500);
      await away(p);
      await t.shot(cfg.slug + '-controls', { ring: [p.locator(P + ' .bgx-randomise'), p.locator(P + ' .bgx-keep')] });
      /* Presets and colours. */
      await L.scrollTo(p, p.locator(P + ' .bgx-presets'), 60);
      await t.pause(1500);
      await t.shot(cfg.slug + '-presets', { ring: p.locator(P + ' .bgx-presets') });
      /* Settings: scroll past the colours to the first group of sliders. */
      const sec = p.locator(P + ' .pk-sec').filter({ has: p.locator('h3', { hasText: /^(Settings|Shape|Glass|Look|Light)/ }) }).first();
      if (await sec.count()) await L.scrollTo(p, sec, 40);
      else await p.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = b.scrollHeight; });
      await t.pause(600);
      await t.shot(cfg.slug + '-settings');
      /* A finished background: choose a preset, then Add as background. */
      await L.scrollTo(p, p.locator(P + ' .bgx-presets'), 60);
      await p.locator(P + ' .bgx-pre').nth(cfg.preset || 1).click();
      await t.pause(1200);
      await p.locator('.pk-footer button', { hasText: 'Add as background' }).click();
      await t.pause(2500);
      await closeAndFit(p);
      await t.pause(1500);
      await t.shot(cfg.slug + '-result');

      if (cfg.photo) {
        await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
        await t.fromPhoto('/assets/photos/collage/' + cfg.photo + '.jpg');
        await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.type === 'image')[0]; if (l) c.scene.select([l.id]); c.cmd('fit'); });
        await t.pause(800);
        await p.evaluate((id) => window.LEStudio.openPanel('bgfx', { look: id }), cfg.id);
        await p.waitForSelector(P + ' .bgx-randomise', { timeout: 40000 });
        await t.pause(2500);
        await away(p);
        await t.shot(cfg.slug + '-photo', { ring: p.locator('.pk-footer button', { hasText: 'Apply to photo' }) });
        await p.locator('.pk-footer button', { hasText: 'Apply to photo' }).click();
        await t.pause(3500);
        await closeAndFit(p);
        await t.pause(1500);
        await t.shot(cfg.slug + '-photo-result');
      }
    }
  };
}
module.exports = { glass };

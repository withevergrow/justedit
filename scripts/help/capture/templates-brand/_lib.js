/* Helpers shared by the templates-brand captures. */
'use strict';
module.exports = {
  /* A blank design of a named size, panel closed. */
  async blank(p, t, w, h, name) {
    await t.studio();
    await p.evaluate(([ww, hh, nn]) => { window.LEStudio.newDesign(ww, hh, nn); }, [w || 1080, h || 1080, name || 'Instagram post']);
    await p.waitForFunction(() => document.getElementById('sx-start').hidden, null, { timeout: 15000 });
    await t.pause(900);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
    await t.pause(400);
  },
  /* Opens the Templates panel on a design (as the rail button does) and waits for cards. */
  async templates(p, t) {
    await p.evaluate(() => window.LEStudio.openPanel('design'));
    await p.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    await t.pause(1200);
  },
  async applyTemplate(p, t, id, mode) {
    await p.evaluate(async ([i, m]) => { await LE.modules.needAll(['templates', 'design']); await LE.templates.apply(i, m || 'replace'); }, [id, mode]);
    await t.pause(3500);
  },
  closePanel(p) { return p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); }); },
  rail(p, name) { return p.locator('button', { hasText: new RegExp('^\s*' + name + '\s*$') }).first(); }
};

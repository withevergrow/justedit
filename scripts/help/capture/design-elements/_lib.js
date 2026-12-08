/* Helpers shared by the design-elements captures. */
'use strict';
const BROWNIE = '/assets/photos/stock/food/food-005-full.jpg';
module.exports = {
  BROWNIE,
  /* Waits until the panel has finished loading its on-demand parts. */
  async ready(p, t) {
    await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
    await t.pause(500);
  },
  /* Scrolls the open panel's scrolling area to a pixel offset. */
  scrollPanel(p, y) {
    return p.evaluate((yy) => { let n = document.getElementById('sx-panel-body'); while (n && n.scrollHeight <= n.clientHeight + 2) n = n.parentElement; if (n) n.scrollTop = yy; }, y);
  },
  /* Wheel-scrolls the panel with the pointer over it (for clips). */
  async wheelPanel(p, t, dy) {
    await p.mouse.move(250, 520, { steps: 8 });
    const n = Math.ceil(Math.abs(dy) / 100);
    for (let i = 0; i < n; i++) { await p.mouse.wheel(0, dy > 0 ? 100 : -100); await t.pause(45); }
    await t.pause(300);
  },
  /* Screen centre of the last layer of a type (or matching a test function body), for dragging it. */
  centre(p, type) {
    return p.evaluate((ty) => { const c = window.LEStudio, ls = c.scene.layers().filter((l) => l.type === ty); const l = ls[ls.length - 1]; const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, type);
  },
  /* Drags a point to another point with the real pointer. */
  async drag(p, t, from, to, steps) {
    await t.to(from, 12); await t.pause(150);
    await p.mouse.down(); await p.mouse.move(to.x, to.y, { steps: steps || 22 }); await p.mouse.up();
  },
  /* A blank design of a named size (as a person picks it on the start screen), panel closed. */
  async blank(p, t, w, h, name) {
    await t.studio();
    await p.evaluate(([ww, hh, nn]) => { window.LEStudio.newDesign(ww, hh, nn); }, [w || 1080, h || 1080, name || 'Instagram post']);
    await p.waitForFunction(() => document.getElementById('sx-start').hidden, null, { timeout: 15000 });
    await t.pause(900);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
    await t.pause(400);
  },
  /* Scrolls an element into view, then moves the pointer to it and clicks. */
  async tapEl(p, t, loc) { await loc.scrollIntoViewIfNeeded(); await t.pause(250); await t.tap(loc); },
  hideToasts(p) { return p.addStyleTag({ content: '.sx-toast{display:none!important}' }); },
  deselect(p) { return p.evaluate(() => window.LEStudio.scene.select([])); },
  btn(p, name) { return p.locator('button:visible', { hasText: new RegExp('^\s*' + name + '\s*$') }).first(); }
};

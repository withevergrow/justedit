/* Helpers for the Shape studio captures. */
'use strict';
module.exports = {
  async open(p, t) {
    await p.goto(t.base + '/svg-shape-generator/studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.LEShapeLab && document.getElementById('ss').getAttribute('data-state') === 'ready');
    await t.pause(1800);
  },
  /* Scrolls the inspector (right-hand pane) so an element sits `gap` px below its top. */
  async right(p, sel, gap, root) {
    await p.evaluate(([s, g, r]) => {
      const el = document.querySelector((r || '') + ' ' + s);
      let box = el.parentElement;
      while (box && !(box.scrollHeight > box.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - g;
    }, [sel, gap == null ? 8 : gap, root || '']);
    await p.waitForTimeout(500);
  },
  async pickFamily(p, t, id, root) {
    await p.click((root || '') + ' #ss-fam-open');
    await t.pause(1200);
    await p.click((root || '') + ' #ss-fams button[data-f="' + id + '"]');
    await t.pause(1400);
  }
};

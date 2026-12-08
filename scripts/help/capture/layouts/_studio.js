/* Shared steps: a photo design, and scrolling the studio panel. */
'use strict';

async function photoDesign(p, t, name) {
  await t.studio('/studio/');
  await t.fromPhoto('/assets/photos/collage/' + (name || 'travel-07') + '.jpg');
  await p.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('fit'); });
  await t.pause(600);
}
/* Scrolls the open panel so that an element sits `gap` px below the panel's top. */
async function reveal(p, target, gap) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  await loc.evaluate((el, g) => {
    const body = document.getElementById('sx-panel-body');
    const r = el.getBoundingClientRect(), b = body.getBoundingClientRect();
    body.scrollTop += r.top - b.top - (g == null ? 60 : g);
  }, gap);
  await p.waitForTimeout(400);
}
module.exports = { photoDesign, reveal };

/* Rings for pictures of a dialog: the page-level ring would sit under a dialog, so draw it inside the dialog. */
async function ringIn(p, dialogSel, sels, pad) {
  await p.evaluate(([dsel, list, pd]) => {
    const dlg = document.querySelector(dsel);
    const o = dlg.getBoundingClientRect();
    list.forEach((s) => {
      const el = dlg.querySelector(s); if (!el) return;
      const b = el.getBoundingClientRect();
      const d = document.createElement('div'); d.className = '__dlg-ring';
      d.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;box-sizing:border-box;border:3px solid #FF5A1F;border-radius:12px;box-shadow:0 0 0 3px rgba(255,255,255,.9),0 6px 18px rgba(255,90,31,.35);left:' + (b.left - o.left - pd) + 'px;top:' + (b.top - o.top - pd) + 'px;width:' + (b.width + 2 * pd) + 'px;height:' + (b.height + 2 * pd) + 'px';
      dlg.appendChild(d);
    });
  }, [dialogSel, sels, pad == null ? 5 : pad]);
}
const clearRings = (p) => p.evaluate(() => document.querySelectorAll('.__dlg-ring').forEach((e) => e.remove()));
module.exports.ringIn = ringIn;
module.exports.clearRings = clearRings;

/* A ring for controls inside a modal dialog. The capture tool's own ring sits in the page, under a dialog's top layer, so
   this one is drawn inside the dialog itself. Same look as the tool's ring. */
'use strict';
module.exports = {
  async ringIn(p, dialogSel, targets, pad) {
    const list = Array.isArray(targets) ? targets : [targets];
    const boxes = [];
    for (const s of list) { const b = await p.locator(s).first().boundingBox(); if (b) boxes.push(b); }
    await p.evaluate(([dsel, bs, pd]) => {
      const host = document.querySelector(dsel);
      bs.forEach((b) => {
        const d = document.createElement('div'); d.className = '__gs-ring';
        d.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;border:3px solid #FF5A1F;border-radius:12px;box-shadow:0 0 0 3px rgba(255,255,255,.9),0 6px 18px rgba(255,90,31,.35);left:' + (b.x - pd) + 'px;top:' + (b.y - pd) + 'px;width:' + (b.width + 2 * pd) + 'px;height:' + (b.height + 2 * pd) + 'px';
        host.appendChild(d);
        /* A glass dialog (backdrop-filter) is the origin for fixed boxes inside it: move the ring by what it is off. */
        const r = d.getBoundingClientRect();
        d.style.left = (2 * (b.x - pd) - r.x) + 'px'; d.style.top = (2 * (b.y - pd) - r.y) + 'px';
      });
    }, [dialogSel, boxes, pad == null ? 5 : pad]);
  },
  unringIn: (p) => p.evaluate(() => document.querySelectorAll('.__gs-ring').forEach((e) => e.remove()))
};

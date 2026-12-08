/* Shared steps for the background-generators captures. */
'use strict';
module.exports = {
  /* A blank design (default 1080 x 1350 portrait), panel closed. */
  async blank(p, t, w, h, name) {
    await t.studio();
    await p.evaluate(([ww, hh, nn]) => { window.LEStudio.newDesign(ww, hh, nn); }, [w || 1080, h || 1350, name || 'Instagram portrait']);
    await p.waitForFunction(() => document.getElementById('sx-start').hidden, null, { timeout: 15000 });
    await t.pause(900);
    await p.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
    await t.pause(400);
  },
  async apps(p, t) {
    await t.panel('apps');
    await t.pause(500);
  }
};

/* Scrolls an element to the top of its nearest scrolling parent inside a root (default the whole page). */
module.exports.scrollTo = async function (p, loc, gap) {
  await loc.evaluate((el, g) => {
    let n = el.parentElement;
    while (n && !(n.scrollHeight > n.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
    if (!n) return;
    n.scrollTop += el.getBoundingClientRect().top - n.getBoundingClientRect().top - (g == null ? 20 : g);
  }, gap);
  await p.waitForTimeout(450);
};
/* The Apps row for an app name. */
module.exports.appRow = (p, name) => p.locator('.sxm-app').filter({ hasText: name }).first();

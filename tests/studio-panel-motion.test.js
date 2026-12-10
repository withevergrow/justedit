'use strict';
/* The edit panel eases in and out on wide screens (studio.css sx-panel-slide / sx-panel-leave, le-studio.js hidePanelFrame and
 * glideFit): opening slides and fades it in with a transform, switching panels does not play that again, closing slides it
 * out and hides it after, and the canvas glides to its new place instead of jumping. Phones keep their own sheet. */
const cases = {};

const panelState = (page) => page.evaluate(() => {
  const p = document.getElementById('sx-panel'), cs = getComputedStyle(p);
  const own = p.getAnimations().filter((a) => a.effect && a.effect.target === p).map((a) => a.animationName);
  return { hidden: p.hidden, closing: p.classList.contains('is-closing'), anim: own, opacity: cs.opacity, transform: cs.transform, body: document.getElementById('sx-panel-body').children.length };
});

cases['desktop: the panel slides in, switching does not slide it again, closing slides it out and hides it after'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
  await page.waitForTimeout(400);
  h.assert((await panelState(page)).hidden, 'starts closed');

  /* open: the panel runs the slide, a keyframe that moves it with a transform */
  const open = await page.evaluate(() => {
    window.LEStudio.openPanel('layers');
    const p = document.getElementById('sx-panel');
    const a = p.getAnimations().filter((x) => x.effect && x.effect.target === p)[0];
    const kf = a ? a.effect.getKeyframes() : [];
    return { name: a && a.animationName, moves: kf.some((k) => k.transform && k.transform !== 'none'), fades: kf.some((k) => k.opacity !== undefined && +k.opacity === 0) };
  });
  h.assert(/^(sx-panel-slide|le-aq-sheet|le-lm-float)$/.test(open.name || ''), 'opening plays the slide (the skin may name its own): ' + open.name);
  h.assert(open.moves && open.fades, 'the slide moves with a transform and fades: ' + JSON.stringify(open));
  await page.waitForTimeout(400);
  let s = await panelState(page);
  h.assert(!s.hidden && s.anim.length === 0 && s.opacity === '1' && (s.transform === 'none' || s.transform === 'matrix(1, 0, 0, 1, 0, 0)'), 'fully in after it ends: ' + JSON.stringify(s));

  /* switching to another panel keeps the frame still */
  const sw = await page.evaluate(() => {
    window.LEStudio.openPanel('text');
    const p = document.getElementById('sx-panel');
    return p.getAnimations().filter((x) => x.effect && x.effect.target === p).map((x) => x.animationName);
  });
  h.assert.equal(sw.length, 0, 'switching panels does not slide the panel in again: ' + sw.join(','));
  await page.waitForTimeout(300);

  /* close: it stays on screen while it slides out, then it is hidden (and so gone for assistive tech too) */
  await page.evaluate(() => window.LEStudio.closePanel());
  s = await panelState(page);
  h.assert(!s.hidden && s.closing && s.anim.indexOf('sx-panel-leave') >= 0, 'closing plays the slide out: ' + JSON.stringify(s));
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'the studio counts it closed at once');
  await page.waitForTimeout(400);
  s = await panelState(page);
  h.assert(s.hidden && !s.closing && s.body === 0, 'hidden and emptied after: ' + JSON.stringify(s));

  /* opened again while sliding out: it stays */
  await page.evaluate(() => window.LEStudio.openPanel('layers'));
  await page.waitForTimeout(350);
  await page.evaluate(() => { window.LEStudio.closePanel(); window.LEStudio.openPanel('text'); });
  await page.waitForTimeout(450);
  s = await panelState(page);
  h.assert(!s.hidden && !s.closing && s.opacity === '1' && s.body > 0, 'reopened mid-close stays open: ' + JSON.stringify(s));
  h.assert.noErrors(page);
};

cases['desktop: the canvas glides to its new place once and ends fitted, with no transform left behind'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
  await page.waitForTimeout(500);
  const mid = await page.evaluate(() => new Promise((res) => {
    window.LEStudio.openPanel('layers');
    const el = document.getElementById('sx-scene'), seen = [];
    let n = 0;
    (function tick() { seen.push(el.style.transform || ''); if (++n < 6) requestAnimationFrame(tick); else res(seen); })();
  }));
  h.assert(mid.some((t) => /translate/.test(t)), 'the scene glides with a transform: ' + JSON.stringify(mid));
  await page.waitForTimeout(500);
  const end = await page.evaluate(() => {
    const el = document.getElementById('sx-scene'), v = window.LEStudio.scene.view(), d = window.LEStudio.scene._doc;
    const cw = el.clientWidth, w = d.width * v.zoom;
    return { t: el.style.transform, left: v.panX, right: cw - v.panX - w };
  });
  h.assert.equal(end.t, '', 'no transform left on the scene');
  h.assert(Math.abs(end.left - end.right) < 3, 'the page sits centred in the new space: ' + JSON.stringify(end));
  h.assert.noErrors(page);
};

cases['reduced motion: closing hides the panel at once; phones: the sheet slides out by transform, then it is hidden'] = async ({ browser, base, h }) => {
  const a = await h.studioWithSample(browser, base, 'desktop', { reducedMotion: 'reduce' });
  await h.openPanel(a, 'layers');
  await a.evaluate(() => window.LEStudio.closePanel());
  h.assert((await panelState(a)).hidden, 'reduced motion: hidden at once');
  const b = await h.studioWithSample(browser, base, 'phone');
  await h.openPanel(b, 'layers');
  await b.waitForTimeout(500);
  /* the sheet leaves by transform (le-motion.js): the studio counts the panel closed at once, the frame is hidden when it has left */
  const out = await b.evaluate(() => {
    window.LEStudio.closePanel();
    const p = document.getElementById('sx-panel');
    return { panel: window.LEStudio.S.panel, driven: !!p._leSheet, hidden: p.hidden, moving: p.classList.contains('le-moving'), tr: p.style.transition };
  });
  h.assert.equal(out.panel, null, 'phone: the studio counts it closed at once');
  if (out.driven) h.assert(!out.hidden && out.moving && /^transform/.test(out.tr), 'phone: the sheet slides out by transform: ' + JSON.stringify(out));
  await b.waitForFunction(() => document.getElementById('sx-panel').hidden, null, { timeout: 3000 });
  const after = await b.evaluate(() => { const p = document.getElementById('sx-panel'); return { hidden: p.hidden, moving: p.classList.contains('le-moving'), inline: p.style.transform + p.style.height + p.style.willChange, h: document.getElementById('sx').style.getPropertyValue('--sheet-h') }; });
  h.assert(after.hidden && !after.moving && after.inline === '' && after.h === '0px', 'phone: hidden after, nothing left behind: ' + JSON.stringify(after));
  /* under reduced motion a phone sheet closes at once */
  const c = await h.studioWithSample(browser, base, 'phone', { reducedMotion: 'reduce' });
  await h.openPanel(c, 'layers');
  await c.evaluate(() => window.LEStudio.closePanel());
  h.assert((await panelState(c)).hidden, 'phone, reduced motion: hidden at once');
  h.assert.noErrors(a); h.assert.noErrors(b);
};
module.exports = cases;

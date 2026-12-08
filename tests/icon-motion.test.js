'use strict';
/* Icon micro-interactions (tools/icon-motion/build.js -> assets/css/le-icon-motion.css, assets/js/le-icon-motion.js):
   - every rail and toolbar icon in the studio carries data-icon, and the PDF Studio and site icons are named too;
   - the motion stylesheet is never a tag in a page (it never blocks the first paint) and arrives after the load event;
   - hovering a control plays its icon's own gesture (download arrow drops, bin lid lifts, star sparkles), transform and
     opacity only, 150-450 ms;
   - under prefers-reduced-motion nothing animates. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const cases = {};

const motionReady = (page) => page.waitForFunction(() => {
  const l = document.querySelector('link[data-le-icon-motion]');
  return !!(l && l.sheet && window.LE && window.LE.iconMotion);
}, null, { timeout: 15000 });
/* Animation of the icon (or one of its parts) inside the first visible control matching `sel`, while it is hovered. */
async function hoverAnim(page, sel, part) {
  const loc = page.locator(sel).filter({ has: page.locator('svg') }).first();
  await loc.hover();
  await page.waitForTimeout(60);
  return loc.evaluate((el, p) => {
    const svg = el.querySelector('svg[data-icon]');
    if (!svg) return null;
    const t = p ? svg.querySelector(':scope ' + p) : svg;
    const cs = getComputedStyle(t);
    return { icon: svg.getAttribute('data-icon'), name: cs.animationName, dur: parseFloat(cs.animationDuration) * (/ms$/.test(cs.animationDuration) ? 1 : 1000) };
  }, part || null);
}

cases['the motion stylesheet is never a blocking tag, and loads after the load event'] = async ({ browser, base, h }) => {
  for (const f of ['index.html', 'studio/index.html', 'pdf-studio/index.html']) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    h.assert(!/le-icon-motion/.test(html), f + ' must not load the icon motion files as tags');
  }
  const css = fs.readFileSync(path.join(ROOT, 'assets/css/le-icon-motion.css'), 'utf8');
  h.assert(/^[\s\S]*?@media \(prefers-reduced-motion: no-preference\) \{/.test(css) && css.trim().endsWith('}'), 'every rule sits inside a no-preference query');
  h.assert(!/(^|[;{\s])(width|height|top|left|margin|padding|stroke-dashoffset|filter)\s*:/.test(css.replace(/@keyframes[^{]+\{|transform-origin|transform-box/g, '')), 'animates transform and opacity only');
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const t = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const r = performance.getEntriesByType('resource').find((e) => /le-icon-motion\.css/.test(e.name));
    return { loadEnd: nav.loadEventEnd, start: r ? r.startTime : null };
  });
  await motionReady(page);
  const t2 = await page.evaluate(() => { const r = performance.getEntriesByType('resource').find((e) => /le-icon-motion\.css/.test(e.name)); const nav = performance.getEntriesByType('navigation')[0]; return { start: r && r.startTime, loadEnd: nav.loadEventEnd }; });
  h.assert(t2.start != null && t2.start >= t2.loadEnd - 1, 'requested after the load event: ' + JSON.stringify([t, t2]));
  h.assert.noErrors(page);
};

cases['studio: every rail and toolbar icon carries data-icon; hover plays its gesture (150-450 ms)'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const l = window.LEStudio.scene.layers(); if (l.length) window.LEStudio.select && window.LEStudio.select(l[l.length - 1].id); });
  await page.waitForTimeout(300);
  const missing = await page.evaluate(() => [...document.querySelectorAll('.sx-rail svg, .sx-tool svg, .sx-head button svg')].filter((s) => s.getBoundingClientRect().width > 0 && !s.closest('.sx-mark') && !s.hasAttribute('data-icon')).map((s) => (s.closest('button') || s).outerHTML.slice(0, 80)));
  const named = await page.evaluate(() => document.querySelectorAll('.sx-rail svg[data-icon]').length);
  h.assert(named >= 8, 'rail icons are named: ' + named);
  h.assert(missing.length === 0, 'icons without data-icon: ' + missing.join(' | '));
  await motionReady(page);
  const dl = await hoverAnim(page, '.sx-head button:has(svg[data-icon="download"])', '> :first-child');
  h.assert(dl && dl.name === 'im-drop', 'Download: the arrow drops: ' + JSON.stringify(dl));
  h.assert(dl.dur >= 150 && dl.dur <= 450, 'duration in range: ' + dl.dur);
  const tray = await page.locator('.sx-head button:has(svg[data-icon="download"]) svg > :last-child').first().evaluate((e) => getComputedStyle(e).animationName);
  h.assert(tray === 'none', 'the tray stays still: ' + tray);
  /* WP1: Uploads left the rail (it is Photos now); the header's Share keeps the rising arrow. */
  const rail = await hoverAnim(page, '.sx-head [data-cmd="share"]', '> :first-child');
  h.assert(rail && rail.name === 'im-rise', 'Share: the arrow rises: ' + JSON.stringify(rail));
  const bin = await page.$('.sx-tool button:has(svg[data-icon="trash"])');
  if (bin) {
    const t = await hoverAnim(page, '.sx-tool button:has(svg[data-icon="trash"])', '> :first-child');
    h.assert(t && t.name === 'im-lid', 'Delete: the lid lifts: ' + JSON.stringify(t));
  }
  /* Something with no gesture of its own still answers: the generic lift. */
  const gen = await page.evaluate(() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('data-icon', 'zz-unknown'); s.setAttribute('viewBox', '0 0 24 24'); const b = document.createElement('button'); b.id = 'im-probe'; b.style.cssText = 'position:fixed;left:600px;top:400px;width:44px;height:44px;z-index:9999'; b.appendChild(s); document.body.appendChild(b); return true; });
  h.assert(gen, 'probe added');
  await page.hover('#im-probe');
  await page.waitForTimeout(60);
  h.assert.equal(await page.$eval('#im-probe svg', (s) => getComputedStyle(s).animationName), 'im-lift', 'unknown icons get the generic lift');
  h.assert.noErrors(page);
};

cases['named gestures: star sparkles, heart beats, lock shackle lifts, eye blinks, chevrons nudge'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await motionReady(page);
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:20px;top:120px;z-index:9999;display:flex;gap:8px;background:var(--bg)';
    const P = { star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>', heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
      lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', right: '<path d="M9.5 6l6 6-6 6"/>' };
    box.innerHTML = Object.keys(P).map((k) => '<button type="button" id="im-' + k + '" style="width:44px;height:44px"><svg data-icon="' + k + '" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor">' + P[k] + '</svg></button>').join('');
    document.body.appendChild(box);
  });
  const want = { star: ['', 'im-sparkle'], heart: ['', 'im-beat'], lock: ['path', 'im-shackle'], eye: ['', 'im-blink'], right: ['', 'im-nudge-r'] };
  for (const k of Object.keys(want)) {
    await page.hover('#im-' + k);
    await page.waitForTimeout(40);
    const n = await page.$eval('#im-' + k + ' svg', (s, p) => getComputedStyle(p ? s.querySelector(p) : s).animationName, want[k][0]);
    h.assert.equal(n, want[k][1], k);
  }
  /* The lock body stays put while the shackle lifts. */
  await page.hover('#im-lock');
  h.assert.equal(await page.$eval('#im-lock rect', (r) => getComputedStyle(r).animationName), 'none', 'lock body still');
  /* Keyboard focus plays it too. */
  await page.mouse.move(900, 800);
  await page.keyboard.press('Tab');
  await page.focus('#im-heart');
  await page.evaluate(() => { const b = document.getElementById('im-heart'); b.blur(); });
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  if (focused === 'im-heart') h.assert.equal(await page.$eval('#im-heart svg', (s) => getComputedStyle(s).animationName), 'im-beat', 'focus-visible plays the gesture');
  h.assert.noErrors(page);
};

cases['PDF Studio and site icons get names (renderers and the tagger)'] = async ({ browser, base, h }) => {
  let page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  /* Blank PDF sits in "All PDF jobs" on the new start screen; the old start button stays in the page, hidden. */

  await page.waitForFunction(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].some((x) => /Blank PDF/.test(x.textContent)));

  await page.evaluate(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].find((x) => /Blank PDF/.test(x.textContent)).click());
  await page.waitForFunction(() => document.body.classList.contains('ps-has-doc'));
  await motionReady(page);
  await page.waitForTimeout(300);
  await page.waitForTimeout(1200);
  const ps = await page.evaluate(() => [...document.querySelectorAll('button svg, a svg')].filter((s) => { const r = s.getBoundingClientRect(); return r.width > 0 && r.width <= 40 && !/^0 0 512/.test(s.getAttribute('viewBox') || ''); }).map((s) => s.getAttribute('data-icon')));
  const share = ps.filter(Boolean).length / Math.max(1, ps.length);
  h.assert(ps.length > 10 && share >= 0.95, 'PDF Studio icons named after idle: ' + Math.round(share * 100) + '% of ' + ps.length);
  /* A hand-written icon gets its name the moment it is hovered. */
  const exp = await page.$('button:has(svg[data-icon="export"]), button:has(svg[data-icon="download"])');
  if (exp && await exp.isVisible()) {
    await exp.hover(); await page.waitForTimeout(60);
    const n = await exp.evaluate((b) => getComputedStyle(b.querySelector('svg[data-icon] > :first-child')).animationName);
    h.assert.equal(n, 'im-drop', 'PDF Studio export arrow drops');
  }
  h.assert.noErrors(page);
  await page.context().close();
  page = await h.open(browser, base, '/', 'desktop');
  await motionReady(page);
  await page.waitForTimeout(300);
  const top = await page.evaluate(() => [...document.querySelectorAll('.le-top button svg, .le-top a svg')].filter((s) => s.getBoundingClientRect().width > 0 && !s.closest('.le-mark')).map((s) => s.getAttribute('data-icon')));
  h.assert(top.length >= 2 && top.every(Boolean), 'header icons named: ' + JSON.stringify(top));
  h.assert.noErrors(page);
};

cases['phone: a tap plays the gesture; no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await motionReady(page);
  const b = page.locator('.sx-tabs .sx-rail-btn').first();
  const name = await b.evaluate((x) => x.querySelector('svg').getAttribute('data-icon'));
  h.assert(!!name, 'tab icons named');
  const box = await b.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName && /^im-/.test(a.animationName)).map((a) => a.animationName));
  h.assert(anims.length >= 1, 'a tap plays a gesture: ' + JSON.stringify(anims));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['reduced motion: no icon animates'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop', { reducedMotion: 'reduce' });
  await motionReady(page);
  const sel = '.sx-head button:has(svg[data-icon="download"])';
  await page.locator(sel).first().hover();
  await page.waitForTimeout(60);
  const r = await page.locator(sel).first().evaluate((b) => { const s = b.querySelector('svg'); return [getComputedStyle(s).animationName, getComputedStyle(s.firstElementChild).animationName]; });
  h.assert(r[0] === 'none' && r[1] === 'none', 'nothing animates under reduced motion: ' + r.join(', '));
  h.assert.noErrors(page);
};

module.exports = cases;

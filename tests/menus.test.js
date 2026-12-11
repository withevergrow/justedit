'use strict';
/* Menus, sheets and dialogs outside the Design Studio, on a phone, by real touches and by pixels (owner, 11 Dec 2026: "the
   search is not showing at all", "Recipes steps open midway and scroll only from the side"). The long version is
   `node tests/qa/menu-crawl.js`; both use tests/lib/menu-crawl.js. Nothing here asks a page whether it thinks it is open. */
const mc = require('./lib/menu-crawl');
const cases = {};

const phone = (h, browser, base, url, opts) => h.open(browser, base, url, 'phone', Object.assign({ reducedMotion: 'no-preference' }, opts || {}));
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const panel = (page) => page.evaluate(() => { const p = document.getElementById('rx-panel'), r = p.getBoundingClientRect(); return { on: document.body.classList.contains('rx-sheet-on'), top: Math.round(r.top), h: Math.round(r.height), st: Math.round(p.scrollTop), room: p.scrollHeight - p.clientHeight }; });
async function recipeSteps(h, browser, base) {
  const page = await phone(h, browser, base, '/recipes/studio/#golden-hour');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && document.querySelectorAll('.rx-tile').length > 3, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.tap('.rx-tab[data-tab="steps"]');
  await page.waitForFunction(() => document.querySelectorAll('#rx-steps .rx-step').length >= 4, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  return page;
}

cases['recipe studio, phone: a finger on a step row lifts the sheet and scrolls the list to its end; only the grip takes the touch for itself'] = async ({ browser, base, h }) => {
  const page = await recipeSteps(h, browser, base);
  const ta = await page.evaluate(() => ({ row: getComputedStyle(document.querySelector('.rx-step')).touchAction, grip: getComputedStyle(document.querySelector('.rx-grip')).touchAction, range: getComputedStyle(document.querySelector('.rx-step-k input')).touchAction }));
  h.assert.equal(ta.row + ' ' + ta.grip + ' ' + ta.range, 'auto none pan-y', 'rows scroll, the grip reorders, a slider takes a sideways drag');
  const row = await page.evaluate(() => { const r = document.querySelectorAll('.rx-step')[1].querySelector('.rx-step-t').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const a = await panel(page);
  await mc.drag(page, row, { x: row.x + 3, y: row.y - 150 });
  const b = await panel(page);
  h.assert(b.top < a.top - 40 || b.st > a.st + 40, 'a drag that starts on a row moves the sheet or the list: top ' + a.top + ' to ' + b.top + ', scrolled ' + b.st);
  /* at full the rows scroll the list, all the way */
  for (let i = 0; i < 8; i++) { const p = await panel(page); if (p.st >= p.room - 2) break; const r2 = await page.evaluate(() => { const els = [...document.querySelectorAll('.rx-step .rx-step-t')].filter((e) => { const r = e.getBoundingClientRect(); return r.top > innerHeight * 0.5 && r.bottom < innerHeight - 90; }); const r = (els[0] || document.querySelector('.rx-step .rx-step-t')).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await mc.drag(page, r2, { x: r2.x + 3, y: r2.y - 220 }); }
  const c = await panel(page);
  h.assert(c.room > 0 ? c.st >= c.room - 2 : true, 'the list reaches its end from the rows: ' + c.st + ' of ' + c.room);
  h.assert.equal(await page.evaluate(() => Math.round(scrollY)), 0, 'the page behind did not move');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['recipe studio, phone: a sheet that is closed and opened again starts at its top, on every tab'] = async ({ browser, base, h }) => {
  const page = await recipeSteps(h, browser, base);
  for (const tab of ['steps', 'adjust', 'looks', 'save']) {
    if (!(await page.evaluate((t) => document.getElementById('rx-panel').dataset.tab === t && document.body.classList.contains('rx-sheet-on'), tab))) { await page.tap('.rx-tab[data-tab="' + tab + '"]'); await page.waitForTimeout(500); }
    h.assert.equal((await panel(page)).st, 0, tab + ' opens at its top');
    await page.evaluate(() => { const p = document.getElementById('rx-panel'); p.scrollTop = Math.min(200, p.scrollHeight); });
    await page.tap('.rx-tab[data-tab="' + tab + '"]');   /* the same tab again: closes */
    await page.waitForTimeout(450);
    h.assert(!(await panel(page)).on, tab + ': a second tap closes the sheet');
    await page.tap('.rx-tab[data-tab="' + tab + '"]');
    await page.waitForTimeout(500);
    const p = await panel(page);
    h.assert(p.on && p.st === 0, tab + ' opens again at its top, not at ' + p.st);
    h.assert(p.h >= 170, tab + ' opens at a useful height: ' + p.h);
  }
  await page.context().close();
};

cases['recipe studio, phone: turned while the sheet is at full, the sheet takes the new screen and stays inside it'] = async ({ browser, base, h }) => {
  const page = await recipeSteps(h, browser, base);
  const g = await page.evaluate(() => { const r = document.getElementById('rx-grab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await mc.drag(page, g, { x: g.x, y: 80 });
  h.assert((await panel(page)).top < 120, 'dragged to full');
  await page.setViewportSize({ width: 740, height: 360 });
  await page.waitForTimeout(700);
  const t = await page.evaluate(() => { const r = document.getElementById('rx-panel').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, on: document.body.classList.contains('rx-sheet-on') }; });
  h.assert(!t.on || (t.top >= 0 && t.bottom <= t.vh + 1), 'inside the turned screen: ' + JSON.stringify(t));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const u = await page.evaluate(() => { const r = document.getElementById('rx-panel').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
  h.assert(u.top >= 0 && u.bottom <= u.vh + 1, 'and inside it when turned back: ' + JSON.stringify(u));
  await page.context().close();
};

cases['/recipes/ on a phone: a scroll that starts on the film or on a before and after picture leaves its line alone; a sideways drag and a tap move it'] = async ({ browser, base, h }) => {
  const page = await phone(h, browser, base, '/recipes/');
  await page.waitForTimeout(800);
  const line = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return parseFloat(e.style.getPropertyValue('--p') || e.style.getPropertyValue('--hp') || '-1'); }, sel);
  for (const sel of ['.rl-film', '[data-ba]']) {
    await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
    await page.waitForTimeout(2300);   /* the first sweep of a pair is over */
    const r = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, sel);
    const y = Math.min(700, Math.max(140, r.y + r.h / 2));
    const v0 = await line(sel), y0 = await page.evaluate(() => scrollY);
    h.assert.equal(await page.evaluate((s) => getComputedStyle(document.querySelector(s)).touchAction, sel), 'pan-y', sel + ' lets the page scroll');
    await mc.drag(page, { x: r.x + r.w * 0.2, y }, { x: r.x + r.w * 0.2 + 5, y: y - 200 });
    h.assert((await page.evaluate(() => scrollY)) - y0 > 100, sel + ': the page scrolled under the finger');
    /* the film's line also sweeps by itself: there only "not thrown to the finger" (20%) can be asked */
    const v1 = await line(sel);
    if (sel === '.rl-film') h.assert(Math.abs(v1 - 20) > 4, sel + ': the line did not jump to the finger: ' + v1);
    else h.assert.equal(v1, v0, sel + ': the line stayed where it was');
    await page.evaluate((v) => scrollTo(0, v), y0);
    await page.waitForTimeout(300);
    await mc.drag(page, { x: r.x + r.w * 0.3, y }, { x: r.x + r.w * 0.8, y: y + 5 });
    h.assert(Math.abs((await line(sel)) - 80) < 5, sel + ': a sideways drag moves the line to the finger: ' + (await line(sel)));
    h.assert(Math.abs((await page.evaluate(() => scrollY)) - y0) < 3, sel + ': and the page stays');
    await page.touchscreen.tap(r.x + r.w * 0.25, y);
    await page.waitForTimeout(250);
    h.assert(Math.abs((await line(sel)) - 25) < 5, sel + ': a tap moves it too: ' + (await line(sel)));
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a dialog whose entrance is paused or never runs still ends up on the screen (pixels), in Chromium and WebKit'] = async ({ browser, base, h }) => {
  const pw = require('playwright');
  const lab = await mc.lab(pw.chromium);
  let wk = null;
  try { wk = await pw.webkit.launch(); } catch (e) { console.log('skip: WebKit is not installed (Chromium only)'); }
  try {
    for (const b of [browser, wk]) {
      if (!b) continue;
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.goto(base + '/', { waitUntil: 'load' });
      await page.waitForTimeout(900);
      await page.addStyleTag({ content: 'dialog, dialog * { animation-play-state: paused !important; }' });
      await page.tap('[data-search]');
      await page.waitForTimeout(1300);
      const rect = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
      h.assert(rect, 'the search opened');
      const A = await page.screenshot({ animations: 'disabled' });
      await page.evaluate(() => document.querySelector('dialog[open]').style.setProperty('visibility', 'hidden', 'important'));
      const B = await page.screenshot({ animations: 'disabled' });
      const d = await lab.diff(A, B, rect);
      h.assert(d.share > 0.2, (b === wk ? 'WebKit' : 'Chromium') + ': the search is drawn (hiding it changes ' + Math.round(d.share * 100) + '% of its pixels)');
      await ctx.close();
    }
  } finally { await lab.close(); if (wk) await wk.close(); }
};

cases['iPhone: a field under 16 px does not zoom the page (maximum-scale on iOS only), on site pages too'] = async ({ browser, base, h }) => {
  const vp = (page) => page.evaluate(() => document.querySelector('meta[name="viewport"]').content);
  let page = await phone(h, browser, base, '/tools/', { userAgent: IPHONE });
  h.assert(/maximum-scale=1/.test(await vp(page)), 'on an iPhone: ' + await vp(page));
  await page.context().close();
  page = await phone(h, browser, base, '/tools/');
  h.assert(!/maximum-scale/.test(await vp(page)), 'not elsewhere');
  await page.context().close();
};

cases['a dialog sheet dragged to full and then turned takes the new screen: nothing is cut, its close button is in reach'] = async ({ browser, base, h }) => {
  const page = await phone(h, browser, base, '/install/');
  await page.waitForTimeout(600);
  const opened = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => /install the app/i.test(x.textContent) && x.getBoundingClientRect().width > 0)[0]; if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; });
  if (!opened) { console.log('skip: no install button on this page'); await page.context().close(); return; }
  await page.waitForSelector('dialog.lp-sheet[open]', { timeout: 8000 });
  await page.waitForTimeout(900);
  const g = await page.evaluate(() => { const r = document.querySelector('dialog.lp-sheet[open] .le-grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 8 }; });
  await mc.drag(page, g, { x: g.x, y: 30 });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(700);
  const t = await page.evaluate(() => { const d = document.querySelector('dialog.lp-sheet[open]'); if (!d) return null; const r = d.getBoundingClientRect(), x = d.querySelector('.lp-x').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, x: Math.round(x.top) }; });
  h.assert(t && t.top >= 0 && t.bottom <= t.vh + 1 && t.x >= 0, 'turned: inside the screen, with its close button: ' + JSON.stringify(t));
  await page.context().close();
};

cases['the short menu crawl: home, a tool page and the help centre open every menu whole, on top and at its top, and close clean'] = async ({ browser, base, h }) => {
  const pw = require('playwright');
  const lab = await mc.lab(pw.chromium);
  try {
    for (const url of ['/', '/image-compressor/', '/help/']) {
      const r = await mc.crawlPage({ browser, engine: 'chromium', base, url, size: [390, 844], theme: 'light', depth: 'open', lab, max: 12, per: 1 });
      h.assert(r.surfaces.length >= 2, url + ': menus were found and opened: ' + r.surfaces.length);
      h.assert.equal(r.faults.map((f) => f.surface + ': ' + f.what + ' ' + f.detail).join(' | '), '', url);
    }
  } finally { await lab.close(); }
};

/* Owner on an iPhone, 11 Dec 2026: "The search is sticky and not scrollable on phone." With the keyboard up an iPhone keeps
   100dvh at the full height: the box sat half under the keyboard. The keyboard is played here by a visualViewport that gets
   shorter (the only thing an iPhone changes), and by a shorter window. */
cases['the search on a phone is the whole screen and as tall as what can be seen: with the keyboard up the list scrolls from nine points to its last result, a drag puts the keyboard away, one tap opens a result'] = async ({ browser, base, h }) => {
  const page = await phone(h, browser, base, '/image-compressor/');
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const real = window.visualViewport, t = new EventTarget(), st = { h: null, top: 0 };
    const fake = { get height() { return st.h === null ? window.innerHeight : st.h; }, get width() { return window.innerWidth; }, get offsetTop() { return st.top; }, get offsetLeft() { return 0; }, get scale() { return 1; },
      addEventListener: t.addEventListener.bind(t), removeEventListener: t.removeEventListener.bind(t) };
    if (real) real.addEventListener('resize', () => t.dispatchEvent(new Event('resize')));
    Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true });
    window.__kb = (hgt, top) => { st.h = hgt; st.top = top || 0; t.dispatchEvent(new Event('resize')); t.dispatchEvent(new Event('scroll')); };
    scrollTo(0, 200);
  });
  await page.waitForTimeout(300);
  const y0 = await page.evaluate(() => scrollY);
  const vp = page.viewportSize();
  await page.evaluate(() => { const e = [].find.call(document.querySelectorAll('[aria-label="Search tools"]'), (n) => n.tagName !== 'INPUT' && n.getBoundingClientRect().width > 0); e.click(); });
  await page.waitForSelector('dialog.le-sx[open]');
  await page.waitForTimeout(700);
  const m = () => page.evaluate(() => {
    const d = document.querySelector('dialog.le-sx'), l = d.querySelector('.sx-body'), R = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
    const links = l.querySelectorAll('a'), last = links[links.length - 1], sh = d.querySelector('.sx-shut').getBoundingClientRect();
    return { d: R(d), f: R(d.querySelector('form')), l: R(l), spill: d.scrollHeight - d.clientHeight, st: l.scrollTop, max: l.scrollHeight - l.clientHeight, focus: document.activeElement === d.querySelector('input'), lastBottom: last ? Math.round(last.getBoundingClientRect().bottom) : -1, pageY: scrollY, shut: [Math.round(sh.width), Math.round(sh.height)], ta: getComputedStyle(l).touchAction };
  });
  let a = await m();
  h.assert.equal(a.d.join(), [0, 0, vp.width, vp.height].join(), 'the dialog is the whole screen');
  h.assert(a.f[3] === vp.height && a.spill === 0, 'form and dialog are exactly that tall, nothing spills: ' + JSON.stringify(a));
  h.assert(a.shut[0] >= 44 && a.shut[1] >= 44, 'a Close button of 44 px: ' + a.shut);
  h.assert(a.focus, 'the field has the focus, to type at once');
  h.assert.equal(a.ta, 'pan-y', 'the list takes a vertical drag');
  const kb = vp.height - 336;
  await page.evaluate((k) => window.__kb(k, 0), kb);
  await page.waitForTimeout(250);
  a = await m();
  h.assert(a.d[3] === kb && a.f[3] === kb && a.l[1] + a.l[3] <= kb && a.max > 0, 'keyboard up: dialog, form and list end above it: ' + JSON.stringify(a));
  let moved = 0, first = null;
  for (let i = 0; i < 9; i++) {
    await page.evaluate(() => { document.querySelector('dialog.le-sx .sx-body').scrollTop = 0; });
    const x = a.l[0] + a.l[2] * (0.15 + 0.35 * (i % 3)), y = a.l[1] + a.l[3] * (0.3 + 0.25 * Math.floor(i / 3));
    await mc.drag(page, { x, y }, { x: x + 2, y: Math.max(a.l[1] + 4, y - 160) });
    const s = await m();
    if (s.st > 20) moved++;
    if (i === 0) first = s;
  }
  h.assert.equal(moved, 9, 'a drag from each of nine points scrolls the list');
  h.assert(!first.focus, 'the first drag put the keyboard away');
  await page.evaluate(() => { const l = document.querySelector('dialog.le-sx .sx-body'); l.scrollTop = l.scrollHeight - l.clientHeight - 300; });
  for (let i = 0; i < 6; i++) await mc.drag(page, { x: vp.width / 2, y: a.l[1] + a.l[3] - 20 }, { x: vp.width / 2 + 2, y: a.l[1] + 10 });
  let e = await m();
  h.assert(e.st >= e.max - 1 && e.lastBottom > 0 && e.lastBottom <= kb, 'dragged to the end, the last result is above the keyboard: ' + JSON.stringify(e));
  await mc.drag(page, { x: vp.width / 2, y: 30 }, { x: vp.width / 2 + 2, y: 300 });
  h.assert.equal((await m()).pageY, y0, 'the page behind did not move');
  await page.evaluate((k) => window.__kb(k, 40), kb);
  await page.waitForTimeout(200);
  e = await m();
  h.assert(e.d[1] === 40 && e.d[3] === kb, 'the seen part moved down 40 px (Safari does that): the dialog starts there: ' + e.d);
  await page.evaluate(() => window.__kb(null, 0));
  await page.setViewportSize({ width: vp.width, height: kb });
  await page.waitForTimeout(400);
  e = await m();
  h.assert(e.d[3] === kb && e.spill === 0, 'a shorter window: the dialog follows: ' + e.d);
  await page.setViewportSize(vp);
  await page.evaluate((k) => { window.__kb(k, 0); const d = document.querySelector('dialog.le-sx'); d.querySelector('.sx-body').scrollTop = 0; d.querySelector('input').focus(); }, kb);
  await page.keyboard.type('pdf');
  await page.waitForTimeout(700);
  h.assert(!(await page.evaluate(() => document.querySelector('dialog.le-sx .sx-clear').hidden)), 'a clear button shows once the box holds text');
  const link = await page.evaluate((k) => { const l = [].find.call(document.querySelectorAll('dialog.le-sx .sx-body a'), (n) => { const r = n.getBoundingClientRect(), y = r.top + Math.min(r.height / 2, 40); return r.width > 0 && y > 90 && y < k - 10; }); const r = l.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 40) }; }, kb);
  const before = page.url();
  await page.touchscreen.tap(link.x, link.y);
  await page.waitForFunction((u) => location.href !== u, before, { timeout: 15000 });
  await page.context().close();
};

module.exports = cases;

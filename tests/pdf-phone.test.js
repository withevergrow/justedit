/* PDF Studio on a phone (390x844, touch), from an owner's iPhone test:
   1. pages with marks on them still scroll under a finger (after placing on every page), and a finger on a mark drags it;
   2. right after drawing, Save signature and Place on every page are there, and the saved one is picked in Saved;
   3. the top bar keeps Menu, the name, Search and Save PDF; Find and Settings are in More, and Search switches to Find;
   4. Done clears the selection on every page and leaves the tool on Select;
   5. the quick-tools row shows that it scrolls: a fade and a More button that slides it on. */
'use strict';
const fs = require('fs');
const path = require('path');

const SAMPLE = path.join(__dirname, '..', 'scripts', 'fixtures', 'sample.pdf');

async function studio(h, browser, base, viewport, copies) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'phone');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  await page.evaluate(async ([b, n]) => {
    await LE.pdf.ready();
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    await PS.addFiles(Array.from({ length: n }, () => new File([bin], 'Report.pdf', { type: 'application/pdf' })));
  }, [b64, copies || 1]);
  await page.waitForFunction((n) => PS.S.pages.length >= n, copies || 1);
  await page.waitForTimeout(400);
  return page;
}
async function drawOnPad(page) {
  const bb = await (await page.$('.ps-pane[data-pane="sign"] .ps-pad canvas')).boundingBox();
  await page.mouse.move(bb.x + 20, bb.y + bb.height / 2);
  await page.mouse.down();
  for (let i = 0; i < 16; i++) await page.mouse.move(bb.x + 20 + i * 10, bb.y + bb.height / 2 + Math.sin(i) * 18);
  await page.mouse.up();
  await page.waitForTimeout(150);
}
/* A real touch swipe (Chromium's input pipeline, so native scrolling and touch-action apply). */
async function swipe(page, x, y, dy) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 12 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
}
function tinyInk() {
  return `(() => { const c = document.createElement('canvas'); c.width = 80; c.height = 30; const x = c.getContext('2d'); x.fillStyle = '#16141C'; x.fillRect(4, 8, 72, 14); return c; })()`;
}
const cases = {};

cases['phone: pages with a mark on every page still scroll under a finger; a finger on a mark drags it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 6);
  await page.evaluate(`(async () => { PS.sig.last.initials = ${tinyInk()}; PS.everyPage.what = 'initials'; PS.everyPage.pos = 'br'; await PS.applyEveryPage(); })()`);
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({
    layers: PS.S.pages.map((p) => (p.scene ? p.scene.layers.length : 0)),
    ta: [...document.querySelectorAll('.pv-scene')].map((s) => getComputedStyle(s).touchAction)
  }));
  h.assert(r.layers.every((n) => n === 1), 'one mark on every page: ' + r.layers);
  h.assert(r.ta.length >= 2 && r.ta.every((t) => t === 'pan-x pan-y'), 'pages with marks let the browser scroll: ' + r.ta);
  /* Swipe up from the middle of page 2, which has a mark (but not under the finger). */
  const pt = await page.evaluate(() => { const b = document.querySelectorAll('.pv-page')[1].getBoundingClientRect(); return [b.left + b.width * 0.35, b.top + b.height * 0.35]; });
  await swipe(page, pt[0], pt[1] + 120, -250);
  const top = await page.evaluate(() => document.querySelector('.ps-viewer').scrollTop);
  h.assert(top > 100, 'the document scrolled: ' + top);
  /* A finger on the mark moves the mark, not the page. */
  await page.evaluate(() => { document.querySelector('.ps-viewer').scrollTop = 0; });
  await page.waitForTimeout(700);
  const at = await page.evaluate(() => {
    const ref = PS.S.pages[0], l = ref.scene.layers[0], b = document.querySelectorAll('.pv-page')[0].getBoundingClientRect(), size = PS.refSize(ref);
    return { x: b.left + (l.x + l.w / 2) / size.w * b.width, y: b.top + (l.y + l.h / 2) / size.h * b.height, lx: l.x, ly: l.y };
  });
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(250);
  h.assert(await page.evaluate(() => !!PS.activeScene()), 'a tap selects the mark');
  await page.waitForTimeout(400);   /* not a double tap */
  await swipe(page, at.x, at.y, -60);
  const moved = await page.evaluate(() => ({ top: document.querySelector('.ps-viewer').scrollTop, y: PS.S.pages[0].scene.layers[0].y }));
  h.assert(moved.top < 5, 'the page held still under a drag: ' + moved.top);
  h.assert(moved.y < at.ly - 5, 'the mark moved up: ' + at.ly + ' -> ' + moved.y + ' ' + JSON.stringify(at) + ' ' + JSON.stringify(await page.evaluate(() => [PS.S.current, PS.sceneForCurrent().toJSON().layers.map((l) => l.y), document.querySelector('.ps-viewer').scrollTop])));
  h.assert.noErrors(page);
};

cases['phone: right after drawing, Save signature saves and picks it; Place on every page puts it on every page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 3);
  await page.evaluate(() => PS.openPanel('sign'));
  await page.waitForTimeout(400);
  await drawOnPad(page);
  const btns = await page.evaluate(() => ['.ps-sign-save', '.ps-sign-every', '.ps-place'].map((s) => { const b = document.querySelector(s); const r = b.getBoundingClientRect(); return { s, text: b.textContent.trim(), shown: !!b.offsetParent && r.bottom <= innerHeight, h: r.height }; }));
  btns.forEach((b) => { h.assert(b.shown, b.s + ' is on screen'); h.assert(b.h >= 44, b.s + ' is 44 px tall: ' + b.h); });
  h.assert.equal(btns.map((b) => b.text).join('|'), 'Save signature|Place on every page|Place signature', 'labels');
  await page.click('.ps-sign-save');
  await page.waitForFunction(() => document.querySelectorAll('.ps-savedsig').length === 1);
  /* Saving the same drawing again is not a second copy. */
  await page.click('.ps-sign-save');
  await page.waitForTimeout(400);
  await page.click('.ps-pane[data-pane="sign"] [data-tab="saved"]');
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => [...document.querySelectorAll('.ps-savedsig')].map((c) => c.classList.contains('is-picked') + ':' + c.querySelector('[data-sig-id]').getAttribute('aria-pressed')));
  h.assert.equal(saved.join(','), 'true:true', 'one saved, and it is picked: ' + saved);
  /* From Saved, the picked one goes on every page. */
  await page.click('.ps-sign-every');
  await page.waitForFunction(() => PS.S.pages.every((p) => p.scene && p.scene.layers.length === 1));
  const r = await page.evaluate(() => ({ names: PS.S.pages.map((p) => p.scene.layers[0].name), sheet: document.body.getAttribute('data-sheet') || '', tool: PS.S.tool }));
  h.assert(r.names.every((n) => n === 'Signature'), 'signature on every page: ' + r.names);
  h.assert.equal(r.tool, 'select', 'tool stays Select');
  h.assert.noErrors(page);
};

cases['phone: Place on every page works straight from the pad, with nothing placed before'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 3);
  await page.evaluate(() => PS.openPanel('sign'));
  await page.waitForTimeout(400);
  await drawOnPad(page);
  await page.click('.ps-sign-every');
  await page.waitForFunction(() => PS.S.pages.every((p) => p.scene && p.scene.layers.length === 1));
  h.assert(await page.evaluate(() => document.body.classList.contains('ps-signed')), 'Save PDF is the main button again');
  /* The Save to my signatures switch was on: it is in Saved now. */
  await page.waitForFunction(() => LE.pdf.signatures.list().then((r) => r.length === 1));
  h.assert.noErrors(page);
};

cases['phone: top bar is Menu, name, Private, Search and Save PDF; Find and Settings are in More; Search switches to Find'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 2);
  const top = await page.evaluate(() => [...document.querySelectorAll('.ps-top button')].filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
  const names = top.map((b) => b.t).join(',');
  h.assert(!/Find|Settings/.test(names), 'no Find or Settings in the top bar: ' + names);
  h.assert(/Search/.test(names) && /Save PDF/.test(names), 'Search and Save PDF stay: ' + names);
  top.forEach((b) => h.assert(b.h >= 44 && b.w >= 44, 'top bar button 44 px: ' + b.t + ' ' + b.w + 'x' + b.h));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  /* More: Find and Settings, with their own icons. */
  await page.click('#ps-rail [data-more]');
  const more = await page.evaluate(() => [...document.querySelectorAll('#ps-more [data-more-go]')].map((b) => b.getAttribute('data-more-go') + ':' + (b.querySelector('svg').innerHTML.indexOf('M14 3H7') < 0)));
  h.assert(more.indexOf('find:true') >= 0 && more.indexOf('settings:true') >= 0, 'More has Find and Settings: ' + more);
  h.assert(more.every((m) => /:true$/.test(m)), 'every More item has its own icon, not the file icon: ' + more);
  await page.click('#ps-more [data-more-go="settings"]');
  await page.waitForFunction(() => !document.getElementById('ps-settings').hidden);
  h.assert(await page.evaluate(() => document.getElementById('ps-more').hidden), 'More closes');
  await page.mouse.click(195, 400);
  await page.waitForTimeout(200);
  /* Search, then the switch to Find in document carries the words over. */
  await page.click('.ps-top [data-search]');
  await page.waitForSelector('dialog.le-qs[open] .ps-qs-modes');
  const modes = await page.evaluate(() => [...document.querySelectorAll('.ps-qs-modes button')].map((b) => b.textContent.trim() + ':' + b.getAttribute('aria-pressed') + ':' + Math.round(b.getBoundingClientRect().height)));
  h.assert.equal(modes.map((m) => m.replace(/:\d+$/, '')).join(','), 'Tools and help:true,Find in document:false', 'search modes: ' + modes);
  h.assert(modes.every((m) => +m.split(':')[2] >= 44), 'switch buttons are 44 px: ' + modes);
  await page.fill('dialog.le-qs .qs-top input', 'LEPDFPASS');
  await page.click('.ps-qs-modes [data-qs-mode="find"]');
  await page.waitForFunction(() => !document.getElementById('ps-find').hidden && document.getElementById('ps-find-input').value === 'LEPDFPASS', null, { timeout: 8000 }).catch(async () => {
    throw new Error('find bar: ' + JSON.stringify(await page.evaluate(() => [document.getElementById('ps-find').hidden, document.getElementById('ps-find-input').value, !!PS.find, !!document.querySelector('dialog.le-qs[open]')])));
  });
  h.assert(await page.evaluate(() => !document.querySelector('dialog.le-qs[open]')), 'search closed');
  await page.waitForFunction(() => document.querySelectorAll('.pv-hit').length > 0, null, { timeout: 15000 }).catch(async () => {
    throw new Error('no highlighted match: ' + JSON.stringify(await page.evaluate(() => [document.getElementById('ps-find-count').textContent, document.querySelectorAll('.pv-hit').length, document.body.className])));
  });
  h.assert.noErrors(page);
};

cases['desktop: Find and Settings stay in the top bar; the search switch is there too'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 1);
  const shown = await page.evaluate(() => ['find', 'settings'].map((a) => !!document.querySelector('.ps-top [data-act="' + a + '"]').offsetParent));
  h.assert.equal(shown.join(','), 'true,true', 'Find and Settings in the desktop top bar');
  await page.click('.ps-top [data-search]');
  await page.waitForSelector('dialog.le-qs[open] .ps-qs-modes');
  h.assert.noErrors(page);
};

cases['phone: Done clears the selection on every page, even after placing on every page and touching another page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 4);
  /* Initials placed by hand on page 1 and selected, then on every page. */
  await page.evaluate(`(async () => {
    const c = ${tinyInk()};
    PS.sig.kind = 'initials';
    PS.placeSignature(c, 'Initials');
  })()`);
  const p1 = await page.evaluate(() => { const b = document.querySelectorAll('.pv-page')[0].getBoundingClientRect(); return [b.left + b.width * 0.7, b.top + b.height * 0.75]; });
  await page.touchscreen.tap(p1[0], p1[1]);
  await page.waitForFunction(() => PS.S.pages[0].scene && PS.S.pages[0].scene.layers.length === 1);
  await page.evaluate(() => { const sc = PS.sceneForCurrent(); if (!sc.selection().length) sc.select([sc.toJSON().layers[0].id]); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { PS.everyPage.what = 'initials'; return PS.applyEveryPage(); });
  await page.waitForTimeout(400);
  const afterEvery = await page.evaluate(() => ({ sel: !!PS.activeScene(), cls: document.querySelectorAll('.pv-page.has-sel').length }));
  h.assert(!afterEvery.sel && !afterEvery.cls, 'placing on every page leaves nothing selected: ' + JSON.stringify(afterEvery));
  /* Select page 1's mark again, then touch page 3 (it becomes the active page) and press Done. */
  await page.evaluate(() => { PS.goTo(0); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const sc = PS.sceneForCurrent(); sc.select([sc.toJSON().layers[0].id]); PS.S.active = PS.S.pages[2].uid; PS.renderCtx(); });
  await page.waitForSelector('.ps-ctx .ps-chip-done');
  h.assert(await page.evaluate(() => !!PS.activeScene()), 'the selection is still found from another page');
  await page.click('.ps-ctx .ps-chip-done');
  await page.waitForTimeout(250);
  const r = await page.evaluate(() => ({
    any: !!PS.activeScene(), cls: document.querySelectorAll('.pv-page.has-sel').length, tool: PS.S.tool,
    box: [...document.querySelectorAll('.pv-page .le-sel')].filter((n) => { const b = n.getBoundingClientRect(); return n.offsetParent && b.width > 0 && getComputedStyle(n).display !== 'none' && getComputedStyle(n).visibility !== 'hidden'; }).length
  }));
  h.assert(!r.any && !r.cls, 'nothing selected on any page: ' + JSON.stringify(r));
  h.assert.equal(r.tool, 'select', 'tool is Select');
  h.assert.noErrors(page);
};

cases['phone: the quick-tools row shows it scrolls, and More slides it on'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 1);
  await page.waitForSelector('.ps-ctx-next:not([hidden])');
  const r0 = await page.evaluate(() => { const b = document.querySelector('.ps-ctx-next').getBoundingClientRect(); return { w: b.width, h: b.height, fade: document.getElementById('ps-ctx').classList.contains('is-fade-r'), first: [...document.querySelectorAll('.ps-ctx-row .ps-chip')].filter((c) => c.getBoundingClientRect().right <= innerWidth - 40).map((c) => c.textContent.trim()) }; });
  h.assert(r0.w >= 44 && r0.h >= 44, 'More is 44 px: ' + r0.w + 'x' + r0.h);
  h.assert(r0.fade, 'the right edge fades');
  h.assert(['Select', 'Text', 'Edit text'].every((t) => r0.first.indexOf(t) >= 0), 'the first screen shows the key tools: ' + r0.first);
  await page.click('.ps-ctx-next');
  await page.waitForTimeout(500);
  const left = await page.evaluate(() => document.querySelector('.ps-ctx-row').scrollLeft);
  h.assert(left > 60, 'More scrolled the row: ' + left);
  for (let i = 0; i < 8 && await page.$('.ps-ctx-next:not([hidden])'); i++) { await page.click('.ps-ctx-next'); await page.waitForTimeout(450); }
  h.assert(await page.evaluate(() => document.querySelector('.ps-ctx-next').hidden), 'More hides at the end');
  h.assert(await h.noOverflow(page), 'no sideways scroll of the page');
  h.assert.noErrors(page);
};

cases['small phone (360): panel controls are 44 px, the page count stays on one line'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small', 3);
  const pager = await page.evaluate(() => { const s = document.querySelector('.ps-pageno > span'); return s.getBoundingClientRect().height; });
  h.assert(pager < 24, 'of 3 on one line: ' + pager);
  for (const id of ['pages', 'sign', 'forms', 'export']) {
    await page.evaluate((i) => PS.openPanel(i), id);
    await page.waitForTimeout(500);
    const small = await page.evaluate(() => [...document.querySelectorAll('#ps-panel .btn-sm, #ps-panel .ps-tab, #ps-panel .pfb-tab, #ps-panel .ps-chip, #ps-panel .ps-linkbtn')]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => b.textContent.trim().slice(0, 20) + ':' + Math.round(b.getBoundingClientRect().height)).filter((t) => +t.split(':').pop() < 44));
    h.assert(!small.length, id + ': controls under 44 px: ' + small.join(', '));
    h.assert(await h.noOverflow(page), id + ': no sideways scroll at 360');
  }
  h.assert.noErrors(page);
};

cases['phone: a text box tapped near the right edge stays on the page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 1);
  const r = await page.evaluate(() => {
    const ref = PS.S.pages[0], size = PS.refSize(ref);
    const spec = PS.placers.text({ x: size.w - 10, y: size.h / 2 }, ref);
    return { x: spec.layer.x, w: spec.layer.w, pw: size.w };
  });
  h.assert(r.x + r.w <= r.pw + 0.5, 'text box inside the page: ' + JSON.stringify(r));
  h.assert(r.w >= 60, 'still wide enough to type in: ' + r.w);
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* The studio's panel state machine (docs/PANELS.md): what is open is one state, everything on screen follows from it, and
   nothing a phone does to it (a lost touch, a file that never arrives, an animation that never reports its end, a panel
   that throws) leaves the page saying something else.

   The walks are model tests (tests/lib/panel-walk.js): a seeded random sequence of everything that opens, closes,
   switches or drags a panel, with the invariants checked after every step. The WebKit cases run in the iPhone engine
   (Playwright WebKit, when it is installed); they print `skip:` where it is not. */
const fs = require('fs');
const path = require('path');
const walk = require('./lib/panel-walk');
const cases = {};

const report = (res) => res.failures.map((f) => 'step ' + f.step + ' [' + f.action + '] ' + f.problems.join(' | ') + (f.last ? ' (after: ' + f.last.join(' ; ') + ')' : '')).join(' ## ');
const tapOn = async (page, sel) => {
  const pt = await page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  if (!pt) throw new Error('nothing to tap: ' + sel);
  await page.touchscreen.tap(pt.x, pt.y);
};
const rested = (page, ms) => page.waitForFunction(() => { const s = LEStudio.panels.state(); return !s.pending && !s.busy && !LEStudio.panels.check().length; }, null, { timeout: ms || 4000 });
const sheet = (page) => page.evaluate(() => { const p = document.getElementById('sx-panel'), root = document.getElementById('sx'); return { panel: LEStudio.S.panel, snap: LEStudio.S.sheet, room: parseFloat(root.style.getPropertyValue('--sheet-h')) || 0, shown: p.hidden ? 0 : Math.round(innerHeight - p.getBoundingClientRect().top), title: (document.querySelector('#sx-panel-head h2') || {}).textContent || '' }; });

/* ---------- the walks ---------- */
cases['phone: a random walk with faults never leaves the panels inconsistent'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  const res = await walk.run(page, { seed: 4, steps: 34, faults: true });
  h.assert(!res.failures.length, res.failures.length + ' step(s) broke an invariant: ' + report(res));
};
cases['phone: a random walk without faults needs no repair'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  const res = await walk.run(page, { seed: 7, steps: 40, faults: false });
  h.assert(!res.failures.length, res.failures.length + ' step(s) broke an invariant: ' + report(res));
  h.assert.equal(res.studio.repairs, 0, 'the watchdog had to put the panels right: ' + JSON.stringify(res.studio.log));
  h.assert.equal(res.studio.errors, 0, 'a panel threw: ' + JSON.stringify(res.studio.log));
};
cases['desktop: a random walk keeps the side panel and the rail in step'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  const res = await walk.run(page, { seed: 12, steps: 34, faults: true });
  h.assert(!res.failures.length, res.failures.length + ' step(s) broke an invariant: ' + report(res));
};

/* ---------- single guarantees ---------- */
cases['a request made while the sheet slides out wins, and a slower earlier one never comes back'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => { LEStudio.openPanel('text'); });
  await rested(page);
  /* closed, and another panel asked for before the sheet has left */
  await page.evaluate(() => { LEStudio.closePanel(); });
  await page.waitForTimeout(90);
  await page.evaluate(() => { LEStudio.openPanel('elements'); });
  await rested(page);
  let s = await sheet(page);
  h.assert.equal(s.panel, 'elements');
  h.assert(s.shown === s.room && s.room > 100, 'the sheet shows ' + s.shown + ' of ' + s.room);
  await page.waitForTimeout(700);   /* the old slide-out's end must not hide it now */
  h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel').hidden), false, 'the earlier close hid the newer panel');
  /* a pick on the canvas opens Edit a moment later; a tab tapped meanwhile is the newer request and stays */
  await page.evaluate(() => { LEStudio.closePanel(); LEStudio.scene.select([]); });
  await rested(page);
  const pt = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], r = LEStudio.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + 50 }; });
  await page.touchscreen.tap(pt.x, pt.y);
  await tapOn(page, '#sx-tabs [data-panel-btn="text"]');
  await page.waitForTimeout(900);
  await rested(page);
  h.assert.equal((await sheet(page)).panel, 'text', 'the panel a canvas pick opens later replaced the tab tapped after it');
  h.assert.noErrors(page);
};

cases['a panel that throws says so inside itself with Try again; a panel that cannot close still closes'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => {
    const P = window.LEStudioPanels;
    window.__boom = true;
    P.zzBoom = { title: 'Boom', render: (c, body) => { if (window.__boom) throw new Error('boom'); body.appendChild(c.h('<p class="zz-ok">fine now</p>')); } };
    P.zzSticky = { title: 'Sticky', render: (c, body) => { body.appendChild(c.h('<p>here</p>')); }, close: () => { throw new Error('will not close'); } };
    P.zzTitle = { title: () => { throw new Error('no title'); }, render: (c, body) => { body.appendChild(c.h('<p>titled</p>')); } };
    LEStudio.openPanel('text');
  });
  await rested(page);
  await page.evaluate(() => LEStudio.openPanel('zzBoom'));
  await rested(page);
  let st = await page.evaluate(() => ({ panel: LEStudio.S.panel, title: document.querySelector('#sx-panel-head h2').textContent, retry: !!document.querySelector('#sx-panel-body [data-panel-retry]'), text: document.getElementById('sx-panel-body').innerText, old: !!document.querySelector('#sx-panel-body .sx-text-add, #sx-panel-body [data-cmd="addText"]'), pressed: [].map.call(document.querySelectorAll('#sx-tabs [aria-pressed="true"]'), (b) => b.getAttribute('data-panel-btn')).join() }));
  h.assert.equal(st.panel, 'zzBoom');
  h.assert.equal(st.title, 'Boom', 'the header is the failed panel\'s own');
  h.assert(st.retry && /did not open/i.test(st.text) && /design is safe/i.test(st.text), 'plain words and Try again inside the panel: ' + st.text);
  h.assert(!st.old, 'the panel before it is still showing');
  h.assert.equal(st.pressed, 'more', 'the highlight follows the state');
  await page.evaluate(() => { window.__boom = false; });
  await tapOn(page, '#sx-panel-body [data-panel-retry]');
  await page.waitForSelector('#sx-panel-body .zz-ok');
  /* close() throws: the panel still closes, and the next one opens */
  await page.evaluate(() => LEStudio.openPanel('zzSticky'));
  await rested(page);
  await tapOn(page, '#sx-panel-head [data-cmd="closePanel"]');
  await rested(page);
  h.assert.equal(await page.evaluate(() => LEStudio.S.panel === null && document.getElementById('sx-panel').hidden && !document.getElementById('sx').classList.contains('sheet-open')), true, 'a panel whose close() throws stayed open');
  await page.evaluate(() => { LEStudio.openPanel('zzSticky'); LEStudio.openPanel('zzTitle'); });
  await rested(page);
  h.assert.equal(await page.evaluate(() => LEStudio.S.panel + '|' + document.getElementById('sx-panel-body').innerText.trim()), 'zzTitle|titled', 'leaving a panel whose close() throws stopped the next one');
  h.assert.equal(await page.evaluate(() => LEStudio.panels.state().repairs), 0, 'none of this needed the watchdog');
};

cases['a tool whose file never arrives says so with Try again, and does not hold up the next tool'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => { window.LE_LOAD_TIMEOUT_MS = 1500; });
  h.assert.equal(await page.evaluate(() => LE.modules.loaded('aitools')), false, 'needs a tool that is not loaded yet');
  const held = [];
  await page.route(/le-studio-ai\.js/, (route) => { held.push(route); });   /* never answered */
  await page.evaluate(() => LEStudio.openPanel('ai'));
  await page.waitForSelector('#sx-panel-body .le-load-wait');
  /* another tool asked for while that one hangs: it opens (its files were queued behind the one that hangs) */
  await page.evaluate(() => LEStudio.openPanel('background'));
  await page.waitForFunction(() => LEStudio.S.panel === 'background' && LE.modules.loaded('background') && !document.querySelector('#sx-panel-body > .le-load-wait'), null, { timeout: 12000 });
  await page.evaluate(() => LEStudio.openPanel('ai'));
  await page.waitForSelector('#sx-panel-body .le-load-retry', { timeout: 6000 });
  const st = await page.evaluate(() => ({ panel: LEStudio.S.panel, text: document.getElementById('sx-panel-body').innerText, wait: !!document.querySelector('#sx-panel-body .le-load-wait') }));
  h.assert.equal(st.panel, 'ai');
  h.assert(!st.wait && /try again/i.test(st.text) && /design is safe/i.test(st.text), 'plain words and Try again: ' + st.text);
  h.assert.equal((await page.evaluate(() => LEStudio.panels.check())).join(), '', 'the page still agrees with the state');
  /* the file arrives after all (late): the panel draws by itself, the file runs once */
  held.splice(0).forEach((r) => r.continue());
  await page.unroute(/le-studio-ai\.js/);
  await page.waitForFunction(() => LE.modules.loaded('aitools') && !document.querySelector('#sx-panel-body .le-load-retry, #sx-panel-body > .le-load-wait'), null, { timeout: 12000 });
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('script[data-le-deferred][src*="le-studio-ai.js"]').length), 1, 'the file was asked for once');
};

cases['a drag that loses its end is over at the next touch; the tap after a drag is not swallowed'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => LEStudio.openPanel('elements'));
  await rested(page);
  const half = (await sheet(page)).room;
  /* pointerdown and moves on the grip, and then nothing */
  await page.evaluate(walk.pageDrag, { sel: '#sx-grip', dy: 150, how: 'lost', steps: 6, gap: 10 });
  h.assert.equal(await page.evaluate(() => document.getElementById('sx').classList.contains('sheet-drag')), true, 'the sheet is under the finger');
  /* the next touch, anywhere */
  await page.evaluate(() => { const el = document.getElementById('sx-head'); ['pointerdown', 'pointerup'].forEach((t) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: 5, clientY: 5 }))); });
  await rested(page);
  let s = await sheet(page);
  h.assert(s.shown === s.room && !(await page.evaluate(() => document.getElementById('sx').classList.contains('sheet-drag') || !!document.getElementById('sx-panel').style.transform)), 'the sheet came to rest: ' + JSON.stringify(s));
  /* and it can be dragged again: to full */
  await page.evaluate(() => LEStudio.sheet('half'));
  await rested(page);
  await page.evaluate(walk.pageDrag, { sel: '#sx-grip', dy: -320, how: 'up', steps: 8, gap: 12 });
  await rested(page);
  h.assert.equal((await sheet(page)).snap, 'full', 'a new drag works after the lost one');
  /* a drag from the content, then a tap on a tile straight away: the tap counts */
  await page.evaluate(() => { LEStudio.openPanel('more'); });
  await rested(page);
  const b = await page.evaluate(() => { const r = document.getElementById('sx-panel-body').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 30 }; });
  /* (it goes up to full under the tap, so the tap is sent from inside the page at the tile as it is in that frame; the click
     a browser then sends lands wherever the sheet has got to: LE.motion's tapOnMoving hands it to the tile) */
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0, hit = false; !hit; i++) {
    await page.evaluate(() => { window.__press = null; LEStudio.openPanel('more'); });
    await rested(page);
    await page.evaluate(() => { if (window.__on) return; window.__on = 1; window.addEventListener('pointerdown', (e) => { if (!e.isTrusted) return; const n = e.target.closest('.sx-more-item[data-panel-btn]'); window.__press = { on: n && n.getAttribute('data-panel-btn'), moving: LEStudio.panels.state().busy }; }, true); });
    await page.evaluate(walk.pageDrag, { x: b.x, y: b.y, dy: -40, how: 'up', steps: 5, gap: 10 });
    const at = await page.evaluate(() => { const r = document.querySelector('#sx-panel-body .sx-more-item[data-panel-btn="layers"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 8 }; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const press = await page.evaluate(() => window.__press);
    hit = !!(press && press.on);
    h.assert(hit || i < 8, 'the finger never came down on a tile');
    if (hit) await page.waitForFunction((p) => LEStudio.S.panel === p, press.on, { timeout: 3000 });
  }
  /* and with the sheet at full, where the drag scrolls the list and nothing moves */
  await page.evaluate(() => { LEStudio.openPanel('more'); LEStudio.sheet('full'); });
  await rested(page);
  await page.evaluate(walk.pageDrag, { x: b.x, y: b.y, dy: -40, how: 'up', steps: 5, gap: 10 });
  await tapOn(page, '#sx-panel-body .sx-more-item[data-panel-btn="layers"]');
  await page.waitForFunction(() => LEStudio.S.panel === 'layers', null, { timeout: 3000 });
  h.assert.equal(half > 100, true);
};

cases['no motion waits for its own end: with every transitionend dropped the sheet still rests in time'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => { ['transitionend', 'animationend', 'transitioncancel', 'animationcancel'].forEach((n) => window.addEventListener(n, (e) => e.stopImmediatePropagation(), true)); let last = performance.now(); window.__gap = 0; (function f() { const t = performance.now(); window.__gap = Math.max(window.__gap, t - last); last = t; requestAnimationFrame(f); })(); });
  const steps = [['openPanel', 'text'], ['sheet', 'full'], ['openPanel', 'background'], ['sheet', 'peek'], ['closePanel'], ['openPanel', 'elements'], ['closePanel']];
  for (const st of steps) {
    await page.evaluate(([fn, arg]) => LEStudio[fn](arg), st);
    await rested(page, 3000);
    const s = await sheet(page);
    h.assert(s.shown === s.room, st.join(' ') + ': shows ' + s.shown + ' of ' + s.room);
  }
  const info = await page.evaluate(() => LEStudio.panels.state());
  h.assert.equal(info.repairs, 0, 'the timers beside each motion were enough: ' + JSON.stringify(info.log));
  /* every request was at rest within 600 ms (340 ms of motion and its 120 ms timer); one slow frame on a busy machine is let through.
     A machine that drew its frames late (the longest wait between two, measured) gets that much more, 300 ms at most: the
     watchdog's own work is told apart by `repairs` above */
  const limit = 600 + Math.min(300, Math.max(0, await page.evaluate(() => window.__gap) - 34));
  const slow = info.times.filter((t) => t > limit);
  h.assert(slow.length <= 1, 'requests took too long to rest: ' + info.times.join(', '));
};

cases['switching panels at the same sheet size lets the canvas go at once'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => LEStudio.openPanel('text'));
  await rested(page);
  /* the same size again: no motion starts, so nothing may stay held (it was held for 1.5 s, drawing nothing meanwhile) */
  const held = await page.evaluate(async () => {
    LEStudio.openPanel('elements');
    await new Promise((r) => setTimeout(r, 60));
    return LEStudio.panels.check(true).filter((x) => /held/.test(x));
  });
  h.assert.equal(held.join(), '', 'the canvas is still held after a switch that moved nothing');
  h.assert(Math.max.apply(null, await page.evaluate(() => LEStudio.panels.state().times.slice(-1))) < 200, 'a switch that moves nothing is at rest at once');
};

cases['the words about a slow tool never take a tap meant for a tab'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  const st = await page.evaluate(() => {
    const n = document.createElement('div'); n.className = 'le-fb-note'; n.innerHTML = '<span>Downloading fonts…</span><button type="button">Stop</button>';
    document.body.appendChild(n);
    const out = { note: getComputedStyle(n).pointerEvents, button: getComputedStyle(n.querySelector('button')).pointerEvents };
    n.remove();
    return out;
  });
  h.assert.equal(st.note, 'none', 'the note takes touches');
  h.assert.equal(st.button, 'auto', 'its button must still answer');
};

/* ---------- the iPhone engine ---------- */
async function webkitPage(base) {
  let pw;
  try { pw = require('playwright'); } catch (e) { return null; }
  let exe = null;
  try {
    const dir = path.join(path.dirname(require.resolve('playwright-core/package.json')), '.local-browsers');
    const wk = fs.readdirSync(dir).filter((d) => /^webkit-/.test(d)).sort().pop();
    const p = wk && ['Playwright.exe', 'pw_run.sh', 'Playwright.app/Contents/MacOS/Playwright'].map((f) => path.join(dir, wk, f)).filter((f) => fs.existsSync(f))[0];
    if (p) exe = p;
  } catch (e) { /* not kept beside the package: the default place is tried */ }
  let browser;
  try { browser = await pw.webkit.launch(exe ? { executablePath: exe } : {}); } catch (e) { return null; }
  const ctx = await browser.newContext(Object.assign({}, pw.devices['iPhone 13'], { serviceWorkers: 'block' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  return { browser, page };
}
async function photoIn(page, h) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(h.PHOTO(0));
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
  await page.waitForTimeout(500);
}

cases['iPhone (WebKit): the sheet takes the size of every panel, from Remove background to Background to Gradient'] = async ({ base, h }) => {
  const w = await webkitPage(base);
  if (!w) { console.log('skip: Playwright WebKit is not installed here'); return; }
  try {
    const page = w.page;
    await photoIn(page, h);
    const step = async (label, fn) => {
      await fn();
      await page.waitForTimeout(900);
      const s = await sheet(page);
      h.assert(s.shown === s.room && s.room > 100, label + ': the sheet shows ' + s.shown + ' px, its room is ' + s.room + ' px (WebKit must restyle the sheet when its room changes)');
      const main = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('sx-main')).paddingBottom));
      h.assert(main > 0 && main < s.room, label + ': the canvas area keeps ' + main + ' px for a sheet of ' + s.room);
      return s;
    };
    await step('Edit photo', () => tapOn(page, '#sx-tool [data-cmd=editPhoto]'));
    await step('Remove background', () => page.evaluate(() => LEStudio.openPanel('cutout')));
    /* touching the photo lowers the sheet to its peek */
    const pt = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], r = LEStudio.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + 40 }; });
    const peek = await step('touch the photo', () => page.touchscreen.tap(pt.x, pt.y));
    h.assert.equal(peek.snap, 'peek');
    const more = await step('More', () => tapOn(page, '#sx-tabs [data-panel-btn=more]'));
    h.assert(more.snap === 'half' && more.room > peek.room + 60, 'More opens at half: ' + JSON.stringify(more));
    await step('Background', () => tapOn(page, '#sx-panel-body [data-panel-btn=background]'));
    const grad = await step('Gradient', async () => {
      const g = await page.evaluate(() => { const t = [].filter.call(document.querySelectorAll('#sx-panel-body .pk-tile'), (n) => /Gradient/.test(n.textContent))[0]; if (!t) return null; t.scrollIntoView({ block: 'nearest' }); const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      h.assert(g, 'the Gradient tile is in the Background panel');
      await page.touchscreen.tap(g.x, g.y);
      await page.waitForFunction(() => (LEStudio.S.panelOpts || {}).tab === 'gradients', null, { timeout: 8000 });
    });
    h.assert.equal(grad.title, 'Gradient', 'the Gradient page opened');
    /* every size, both ways */
    for (const n of ['full', 'half', 'peek', 'half', 'full', 'peek']) await step('sheet ' + n, () => page.evaluate((n) => LEStudio.sheet(n), n));
    await step('a full panel, then a half one', async () => { await page.evaluate(() => LEStudio.openPanel('fonts')); await page.waitForTimeout(700); await page.evaluate(() => LEStudio.openPanel('text')); });
    h.assert.equal(await page.evaluate(() => LEStudio.panels.state().repairs), 0, 'no repair was needed');
  } finally { await w.browser.close(); }
};

cases['iPhone (WebKit): a random walk with faults never leaves the panels inconsistent'] = async ({ base, h }) => {
  const w = await webkitPage(base);
  if (!w) { console.log('skip: Playwright WebKit is not installed here'); return; }
  try {
    await photoIn(w.page, h);
    const res = await walk.run(w.page, { seed: 8, steps: 34, faults: true });
    h.assert(!res.failures.length, res.failures.length + ' step(s) broke an invariant: ' + report(res));
  } finally { await w.browser.close(); }
};

module.exports = cases;

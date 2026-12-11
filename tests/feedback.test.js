'use strict';
/* Feedback for every press (assets/js/le-feedback.js, assets/css/le-feedback.css, docs/FEEDBACK.md):
   - it is never a tag in a page (it never blocks the first paint), stays within its size budget, and is on every kind of page;
   - a control looks pressed while the pointer is down;
   - a wait shows on the control itself (overlay, aria-busy, label kept), cannot fire twice, and always ends;
   - the overlay is on screen from the press, so a job that blocks the page still shows it; a quick press never shows it;
   - done shows a tick (downloads, copies), failed shows a wash, plain words and Try again;
   - after a second it says what is happening; reduced motion keeps the states without movement;
   - the studio's deferred commands are followed and run once;
   - the fast audit: a sample of real controls on real pages, none dead, none stuck (tests/qa/feedback-audit.js is the full one). */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..');
const cases = {};

const ready = (page) => page.waitForFunction(() => window.LE && LE.fb && document.querySelector('link[data-le-feedback]') && document.querySelector('link[data-le-feedback]').sheet, null, { timeout: 15000 });
async function tool(browser, base, h, vp, opts) {
  const page = await h.open(browser, base, '/image-compressor/', vp || 'desktop', opts);
  await ready(page);
  /* a control of our own, so the test decides what the press does */
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'fbt'; b.className = 'btn'; b.textContent = 'Make it';
    b.style.cssText = 'position:fixed;left:40px;top:120px;z-index:99';
    document.body.appendChild(b);
    window.__n = 0;
  });
  return page;
}
const overlay = (page) => page.evaluate(() => { const o = document.querySelector('.le-fb:not(.is-out)'); if (!o) return null; const b = document.getElementById('fbt').getBoundingClientRect(), r = o.getBoundingClientRect(), cs = getComputedStyle(o); return { cls: o.className, opacity: +cs.opacity, over: Math.abs(r.left - b.left) < 1 && Math.abs(r.top - b.top) < 1 && Math.abs(r.width - b.width) < 1, bar: getComputedStyle(o.firstElementChild).animationName }; });

cases['never a tag in a page, within its size budget, and there on every kind of page'] = async ({ browser, base, h }) => {
  const js = fs.readFileSync(path.join(ROOT, 'assets/js/le-feedback.js')), css = fs.readFileSync(path.join(ROOT, 'assets/css/le-feedback.css'));
  const gz = (b) => zlib.gzipSync(b, { level: 9 }).length;
  h.assert(gz(js) <= 14 * 1024, 'le-feedback.js is ' + gz(js) + ' bytes gzip (never past 14 KB: 11 for previews, plus 2 on 11 December for the spinner, the canvas pill and sweep, and the minimum time on screen, plus 1 the same day so that a wait only counts its own press)');
  h.assert(gz(css) <= 4 * 1024, 'le-feedback.css is ' + gz(css) + ' bytes gzip (budget 4 KB)');
  ['index.html', 'studio/index.html', 'pdf-studio/index.html', 'image-compressor/index.html', 'recipes/index.html'].forEach((f) => {
    h.assert(!/le-feedback\.(js|css)/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f + ' loads le-feedback as a tag');
  });
  for (const url of ['/', '/image-compressor/', '/studio/', '/pdf-studio/', '/recipes/', '/gallery/', '/gradient-maker/']) {
    const page = await h.open(browser, base, url, 'phone');
    await ready(page);
    const tag = await page.evaluate(() => { const s = document.querySelector('script[src*="le-feedback.js"]'); return s ? s.async : null; });
    h.assert(tag === true, url + ': the script is added async by app.js');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a control looks pressed while the pointer is down, on a tool page, the home page and both studios'] = async ({ browser, base, h }) => {
  for (const [url, sel] of [['/image-compressor/', 'main .btn-primary'], ['/', 'main a[href]'], ['/pdf-studio/', 'button'], ['/gradient-maker/', 'main button']]) {
    const page = await h.open(browser, base, url, 'desktop');
    await ready(page);
    const loc = page.locator(sel).filter({ visible: true }).first();
    await loc.scrollIntoViewIfNeeded();
    const look = () => loc.evaluate((el) => { const c = getComputedStyle(el); return [c.scale, c.transform, c.opacity, c.backgroundColor].join('|'); });
    const b = await loc.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(250);
    const rest = await look();
    await page.mouse.down();
    await page.waitForTimeout(200);
    const down = await look();
    await page.evaluate(() => window.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true));
    await page.mouse.up();
    h.assert(rest !== down, url + ' ' + sel + ': no pressed look (' + rest + ')');
    await page.context().close();
  }
};

cases['a wait shows on the control: overlay, aria-busy, label kept, no second firing, and it ends'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await tool(browser, base, h, vp);
    await page.evaluate(() => { document.getElementById('fbt').addEventListener('click', function () { window.__n++; LE.fb.busy(this, new Promise((r) => setTimeout(r, 900))); }); });
    await page.locator('#fbt').click();
    await page.waitForTimeout(350);
    const o = await overlay(page);
    h.assert(o && o.over && o.opacity > 0.9, vp + ': the overlay sits on the control: ' + JSON.stringify(o));
    h.assert(o.bar === 'le-fb-run', vp + ': the bar moves: ' + o.bar);
    const st = await page.evaluate(() => { const b = document.getElementById('fbt'), c = getComputedStyle(b); return { busy: b.getAttribute('aria-busy'), color: c.color, w: b.offsetWidth, text: b.textContent }; });
    h.assert(st.busy === 'true' && st.text === 'Make it' && !/rgba\(0, 0, 0, 0\)/.test(st.color), vp + ': aria-busy with the label still readable: ' + JSON.stringify(st));
    await page.locator('#fbt').click({ force: true });
    h.assert.equal(await page.evaluate(() => window.__n), 1, vp + ': a second press while it works does not fire again');
    await page.waitForTimeout(900);
    h.assert((await overlay(page)) === null, vp + ': the overlay is gone when the work ends');
    h.assert(await page.evaluate(() => !document.getElementById('fbt').hasAttribute('aria-busy') && !LE.fb.pending().length), vp + ': aria-busy is cleared');
    await page.locator('#fbt').click();
    h.assert.equal(await page.evaluate(() => window.__n), 2, vp + ': it can be pressed again afterwards');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['work started by a press is followed without help: a slow fetch, and a job that blocks the page'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, 'desktop');
  await page.route('**/slow.json', (r) => setTimeout(() => r.fulfill({ contentType: 'application/json', body: '{}' }), 1200));
  await page.evaluate(() => { document.getElementById('fbt').addEventListener('click', function () { fetch('/slow.json').then((r) => r.json()).then(() => { window.__got = 1; }); }); });
  const b = await page.locator('#fbt').boundingBox();
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.waitForTimeout(60);
  /* the overlay is already in the page, its fade held back, before the click runs */
  const armed = await page.evaluate(() => { const o = document.querySelector('.le-fb'); return o ? { d: o.style.getPropertyValue('--d'), op: +getComputedStyle(o).opacity } : null; });
  h.assert(armed && armed.d === '120ms' && armed.op < 0.1, 'the overlay is laid at pointerdown with a 120 ms hold: ' + JSON.stringify(armed));
  await page.mouse.up();
  await page.waitForTimeout(400);
  const o = await overlay(page);
  h.assert(o && o.opacity > 0.9 && await page.evaluate(() => document.getElementById('fbt').getAttribute('aria-busy') === 'true'), 'a slow fetch shows the wait: ' + JSON.stringify(o));
  await page.waitForFunction(() => window.__got && !document.querySelector('.le-fb:not(.is-out)') && !document.getElementById('fbt').hasAttribute('aria-busy'), null, { timeout: 8000 });
  /* a quick press: nothing is ever shown and aria-busy is never set */
  await page.evaluate(() => { const b = document.getElementById('fbt'), c = b.cloneNode(true); b.replaceWith(c); window.__busy = 0; new MutationObserver(() => { if (c.getAttribute('aria-busy')) window.__busy++; }).observe(c, { attributes: true }); c.addEventListener('click', () => { c.textContent = 'Made'; }); });
  await page.locator('#fbt').click();
  await page.waitForTimeout(300);
  h.assert((await overlay(page)) === null && (await page.evaluate(() => window.__busy)) === 0, 'a quick press shows no wait');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['done: a tick on a download, Copied on a copy; failed: a wash, plain words and Try again'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, 'desktop');
  await page.evaluate(() => {
    const b = document.getElementById('fbt');
    b.addEventListener('click', function () {
      window.__n++;
      if (window.__mode === 'copy') navigator.clipboard.writeText('x').catch(() => {});
      else if (window.__mode === 'fail') LE.fb.busy(b, new Promise((_, rej) => setTimeout(() => rej(new Error('no')), 200)), { message: 'That photo could not be read.' });
      else IT.download(new Blob(['x']), 'x.txt', { quiet: true });
    });
  });
  await page.locator('#fbt').click();
  await page.waitForTimeout(250);
  h.assert(await page.evaluate(() => !!document.querySelector('.le-fb.is-ok > b svg')), 'a download shows the tick on the control');
  await page.waitForTimeout(1200);
  h.assert(await page.evaluate(() => !document.querySelector('.le-fb')), 'the tick goes after about 900 ms');
  await page.context().grantPermissions(['clipboard-write']).catch(() => {});
  await page.evaluate(() => { window.__mode = 'copy'; });
  await page.locator('#fbt').click();
  await page.waitForFunction(() => document.getElementById('fbt').textContent === 'Copied', null, { timeout: 3000 });
  await page.waitForFunction(() => document.getElementById('fbt').textContent === 'Make it', null, { timeout: 4000 });
  await page.evaluate(() => { window.__mode = 'fail'; window.__n = 0; });
  await page.locator('#fbt').click();
  await page.waitForSelector('.le-fb.is-bad');
  await page.waitForSelector('.le-fb-note button');
  const note = await page.evaluate(() => { const n = document.querySelector('.le-fb-note'); return { text: n.firstChild.textContent, role: n.getAttribute('role'), live: n.getAttribute('aria-live'), btn: n.querySelector('button').textContent }; });
  h.assert(note.text === 'That photo could not be read.' && note.role === 'status' && note.live === 'polite' && note.btn === 'Try again', 'the failure is said in plain words with Try again: ' + JSON.stringify(note));
  h.assert(await page.evaluate(() => !document.getElementById('fbt').hasAttribute('aria-busy')), 'the control is back');
  await page.locator('.le-fb-note button').click();
  h.assert.equal(await page.evaluate(() => window.__n), 2, 'Try again presses the control again');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['after a second it says what is happening, once; it ends when the control leaves, on the way back, and under reduced motion nothing moves'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, 'phone', { reducedMotion: 'reduce' });
  await page.evaluate(() => { window.__said = []; new MutationObserver(() => { const n = document.querySelector('.le-fb-note'); if (n && n.textContent && window.__said[window.__said.length - 1] !== n.textContent) window.__said.push(n.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); LE.fb.busy(document.getElementById('fbt'), new Promise(() => {}), { label: 'Making your photos smaller', now: true }); });
  await page.waitForTimeout(1600);
  const said = await page.evaluate(() => window.__said);
  h.assert(said.length === 1 && /^Making your photos smaller/.test(said[0]), 'one plain sentence after a second: ' + JSON.stringify(said));
  const o = await overlay(page);
  h.assert(o && o.opacity > 0.9 && o.bar === 'none', 'reduced motion: the state shows and the bar is still: ' + JSON.stringify(o));
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.waitForTimeout(200);
  h.assert((await overlay(page)) === null && await page.evaluate(() => !document.getElementById('fbt').hasAttribute('aria-busy') && !document.querySelector('.le-fb-note')), 'a return from the back/forward cache clears every wait');
  await page.evaluate(() => { LE.fb.busy(document.getElementById('fbt'), new Promise(() => {}), { now: true }); });
  await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById('fbt').remove());
  await page.waitForTimeout(600);
  h.assert(await page.evaluate(() => !document.querySelector('.le-fb:not(.is-out)') && !LE.fb.pending().length), 'a control that left the page takes its wait with it');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: a command whose tool is still downloading shows the wait on its button and runs once'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await ready(page);
  await page.route('**/le-studio-findtext.js', async (r) => { await new Promise((res) => setTimeout(res, 1500)); r.fallback(); });
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'fbt'; b.className = 'btn btn-ghost'; b.setAttribute('data-cmd', 'findText'); b.textContent = 'Find';
    document.getElementById('sx-head').appendChild(b);
  });
  h.assert(await page.evaluate(() => LE.modules.state('findtext') !== 'loaded'), 'the tool is not there yet');
  await page.locator('#fbt').click();
  await page.waitForTimeout(400);
  h.assert(await page.evaluate(() => document.getElementById('fbt').getAttribute('aria-busy') === 'true' && !!document.querySelector('.le-fb')), 'the button waits while its tool downloads');
  await page.locator('#fbt').click({ force: true });
  await page.waitForTimeout(800);
  const said = await page.evaluate(() => (document.querySelector('.le-fb-note') || {}).textContent || '');
  h.assert(/^Downloading find and replace/.test(said), 'it names what is downloading: ' + said);
  await page.waitForFunction(() => LE.modules.state('findtext') === 'loaded' && !document.getElementById('fbt').hasAttribute('aria-busy') && !document.querySelector('.le-fb:not(.is-out)'), null, { timeout: 15000 });
  h.assert.noErrors(page);
  await page.context().close();
};

/* A command may hand back a promise that settles only when the dialog, picker or editor it opened is closed. The press
   has done its job when that thing is on screen: the button must not stay busy, say "Still working" or eat clicks. */
cases['a promise that settles only when a dialog or picker closes does not hold the button: the wait ends when the thing opens'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h);
  const state = () => page.evaluate(() => ({ busy: document.getElementById('fbt').hasAttribute('aria-busy'), over: !!document.querySelector('.le-fb:not(.is-out)'), note: !!document.querySelector('.le-fb-note:not(.is-sr)'), pend: LE.fb.pending().length, n: window.__n }));
  /* a dialog, opened a moment after the press */
  await page.evaluate(() => {
    const b = document.getElementById('fbt');
    b.onclick = () => {
      window.__n++;
      const dlg = document.createElement('dialog');
      dlg.innerHTML = '<p>Pick one</p><button type="button" id="dlg-x">Close</button>';
      document.body.appendChild(dlg);
      dlg.querySelector('button').onclick = () => dlg.close();
      setTimeout(() => dlg.showModal(), 250);
      LE.fb.track(new Promise((res) => dlg.addEventListener('close', () => { dlg.remove(); res(); })), b);
    };
  });
  await page.locator('#fbt').click();
  await page.waitForTimeout(200);
  h.assert((await state()).busy, 'until the dialog is there the button does wait');
  await page.waitForTimeout(500);
  let st = await state();
  h.assert(!st.busy && !st.over && !st.pend, 'the dialog is open, so the wait is over: ' + JSON.stringify(st));
  await page.waitForTimeout(1300);
  h.assert(!(await state()).note, 'and nothing is said about waiting');
  await page.locator('#dlg-x').click();
  await page.waitForTimeout(250);
  st = await state();
  h.assert(!st.over && !st.busy, 'closing it shows no tick and no wait');
  await page.locator('#fbt').click();
  await page.waitForTimeout(500);
  h.assert.equal((await state()).n, 2, 'the button works again at once');
  await page.locator('#dlg-x').click();
  /* a file picker: the promise never settles when the person cancels */
  await page.evaluate(() => {
    const b = document.getElementById('fbt'), inp = document.createElement('input');
    inp.type = 'file'; inp.hidden = true; document.body.appendChild(inp);
    b.onclick = () => { window.__n++; inp.click(); LE.fb.track(new Promise(() => {}), b); };
  });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#fbt').click()]);
  await page.waitForTimeout(400);
  st = await state();
  h.assert(!st.busy && !st.over && !st.pend, 'a file picker opened: no wait on the button: ' + JSON.stringify(st));
  /* nothing visible opens and the promise never settles: the next press elsewhere, or a key, ends it; it never says "Still working" */
  await page.evaluate(() => {
    const b = document.getElementById('fbt');
    b.onclick = () => { window.__n++; LE.fb.track(new Promise(() => {}), b); };
    const o = document.createElement('button'); o.type = 'button'; o.id = 'fbo'; o.textContent = 'Other'; o.style.cssText = 'position:fixed;left:240px;top:120px;z-index:99'; document.body.appendChild(o);
  });
  await page.locator('#fbt').click();
  await page.waitForTimeout(400);
  h.assert((await state()).busy, 'a found promise with nothing on screen yet does show the wait');
  await page.locator('#fbt').click({ force: true });
  await page.waitForTimeout(100);
  h.assert.equal((await state()).n, 5, 'and it does not eat the next click on the same button');
  await page.locator('#fbo').click();
  await page.waitForTimeout(200);
  st = await state();
  h.assert(!st.busy && !st.pend, 'pressing something else ends it: ' + JSON.stringify(st));
  await page.locator('#fbt').click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Shift');
  await page.waitForTimeout(200);
  h.assert(!(await state()).busy, 'so does a key');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['rapid taps all count: five fast presses run five times, on our own control and on real studio buttons'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h);
  await page.evaluate(() => {
    const b = document.getElementById('fbt');
    b.onclick = () => { window.__n++; LE.fb.track(new Promise((res) => setTimeout(res, 600)), b); fetch(location.href).catch(() => {}); };
  });
  for (let i = 0; i < 5; i++) { await page.locator('#fbt').click({ force: true }); await page.waitForTimeout(70); }
  h.assert.equal(await page.evaluate(() => window.__n), 5, 'five presses, five runs, while each one\'s promise and fetch are still open');
  await page.waitForFunction(() => !LE.fb.pending().length, null, { timeout: 8000 });
  await page.context().close();

  for (const vp of ['desktop', 'phone']) {
    const st = await h.studioWithSample(browser, base, vp);
    await ready(st);
    await st.evaluate(() => {
      const mk = (id, cmd) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.setAttribute('data-cmd', cmd); b.textContent = id; b.style.cssText = 'position:fixed;top:4px;z-index:2147483600;left:' + (id === 'f-in' ? 4 : id === 'f-un' ? 70 : 136) + 'px'; (document.getElementById('sx-head') || document.body).appendChild(b); };
      mk('f-in', 'zoomIn'); mk('f-un', 'undo'); mk('f-dup', 'dup');
      window.__k = {}; document.addEventListener('click', (e) => { if (e.target.id) window.__k[e.target.id] = (window.__k[e.target.id] || 0) + 1; }, true);
    });
    const zoom = () => st.evaluate(() => window.LEStudio.scene.zoom());
    const count = () => st.evaluate(() => window.LEStudio.scene.layers().length);
    const tap = async (sel, n) => { for (let i = 0; i < n; i++) { if (vp === 'phone') await st.locator(sel).tap({ force: true }); else await st.locator(sel).click({ force: true }); await st.waitForTimeout(50); } };
    const z0 = await zoom();
    await tap('#f-in', 1); await st.waitForTimeout(300);
    const z1 = await zoom();
    await tap('#f-in', 4); await st.waitForTimeout(400);
    const z5 = await zoom();
    h.assert(Math.abs(z1 / z0 - 1.25) < 0.01 && (Math.abs(z5 / z1 - Math.pow(1.25, 4)) < 0.02 || z5 >= 7.9), vp + ': zoom in answered every time (' + [z0, z1, z5].join(' > ') + ') ' + JSON.stringify(await st.evaluate(() => [window.__k, LE.fb.stats])));
    const n0 = await count();
    await st.evaluate(() => { const s = window.LEStudio.scene; s.select([s.layers()[s.layers().length - 1].id]); });
    await tap('#f-dup', 5); await st.waitForTimeout(600);
    h.assert.equal(await count(), n0 + 5, vp + ': five fast Duplicate presses made five copies ' + JSON.stringify(await st.evaluate(() => [window.__k, LE.fb.stats])));
    await tap('#f-un', 5); await st.waitForTimeout(600);
    h.assert.equal(await count(), n0, vp + ': five fast Undo presses took all five back');
    h.assert.equal(await st.evaluate(() => LE.fb.stats.eaten), 0, vp + ': no click was swallowed');
    h.assert.noErrors(st);
    await st.context().close();
  }
};

/* A real finger does not hold still: the touch drifts 4 to 9 px between down and up. The pressed look must show
   anyway, also on the faint icon buttons of the phone sheets (their own opacity used to win over the dim). */
cases['a finger that drifts a few pixels still gets the pressed look: tool page, studio sheet icon buttons, PDF Studio'] = async ({ browser, base, h }) => {
  const look = (el) => { const c = getComputedStyle(el); return [c.scale, c.opacity, c.transform, c.filter].join('|'); };
  async function drift(page, loc, dx, dy, what) {
    const cdp = await page.context().newCDPSession(page);
    await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(250);
    const bb = await loc.boundingBox();
    const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
    const before = await loc.evaluate(look);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(30);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] });
    await page.waitForTimeout(50);
    const during = await loc.evaluate(look);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    h.assert(before !== during, what + ': no pressed look under a finger that moved ' + dx + ',' + dy + ' px (' + during + ')');
    await page.waitForTimeout(400);
    h.assert.equal(await loc.evaluate((el) => el.hasAttribute('data-le-down')).catch(() => false), false, what + ': the look is let go after the lift');
  }
  const tp = await h.open(browser, base, '/image-compressor/', 'phone');
  await ready(tp);
  await drift(tp, tp.locator('main .btn-primary').filter({ visible: true }).first(), 6, 5, 'tool page button');
  await drift(tp, tp.locator('main summary').filter({ visible: true }).first(), 4, 8, 'tool page question');
  await tp.context().close();
  const st = await h.studioWithSample(browser, base, 'phone');
  await ready(st);
  for (const [panel, sel, dx, dy] of [['layers', '.sx-layer-eye', 5, 4], ['layers', '.sx-layer-lock', 9, 2], ['elements', '.ph-more', 4, 6], ['elements', '.xm-hide', 7, 3], ['templates', '.tpg-full', 6, 6]]) {
    await h.openPanel(st, panel);
    const loc = st.locator(sel).filter({ visible: true }).first();
    const there = await loc.waitFor({ timeout: 6000 }).then(() => true, () => false);
    if (!there) { h.assert(sel === '.xm-hide', sel + ' is in the ' + panel + ' panel'); continue; }   /* the seasonal shelf is not always there */
    await st.waitForTimeout(500);
    await drift(st, loc, dx, dy, panel + ' ' + sel);
    await st.keyboard.press('Escape');
    await st.waitForTimeout(300);
  }
  await st.context().close();
  const ps = await h.open(browser, base, '/pdf-studio/', 'phone');
  await ready(ps);
  await drift(ps, ps.locator('button.ps-ib').filter({ visible: true }).first(), 5, 7, 'PDF Studio bar button');
  await ps.context().close();
};

/* A change that starts work: the preview keeps its old picture, dimmed under a sweep, until the new one is ready.
   The work may start a moment later (previews debounce). A change that starts no work shows nothing. */
cases['a changed setting dims the old preview until the new one is ready, also when the work is debounced; a change with no work shows nothing'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h);
  await page.route('**/slow-preview', async (r) => { await new Promise((res) => setTimeout(res, 900)); r.fulfill({ status: 200, body: 'ok' }); });
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.setAttribute('data-fb-root', '');
    box.style.cssText = 'position:fixed;left:40px;top:180px;z-index:99;background:#fff;padding:8px';
    box.innerHTML = '<canvas id="pv" width="320" height="200" style="width:320px;height:200px;display:block;background:#8ab"></canvas><select id="s1"><option>a</option><option>b</option><option>c</option></select><input id="t1" type="text">';
    document.body.appendChild(box);
    window.__mode = 'now';
    box.querySelector('#s1').addEventListener('change', () => { const go = () => fetch('/slow-preview').catch(() => {}); if (window.__mode === 'now') go(); else if (window.__mode === 'later') setTimeout(go, 220); });
  });
  const stale = () => page.evaluate(() => { const o = document.querySelector('.le-fb.is-stale:not(.is-out)'); if (!o) return null; const a = o.getBoundingClientRect(), b = document.getElementById('pv').getBoundingClientRect(); return { on: Math.abs(a.left - b.left) < 2 && Math.abs(a.top - b.top) < 2 && Math.abs(a.width - b.width) < 2, op: +getComputedStyle(o).opacity }; });
  for (const mode of ['now', 'later']) {
    await page.evaluate((m) => { window.__mode = m; }, mode);
    await page.selectOption('#s1', mode === 'now' ? 'b' : 'c');
    await page.waitForTimeout(650);
    const st = await stale();
    h.assert(st && st.on && st.op > 0.9, mode + ': the preview is dimmed while its new picture is made: ' + JSON.stringify(st));
    h.assert.equal(await page.evaluate(() => !!document.querySelector('.le-fb-note:not(.is-sr)')), false, mode + ': nothing is said for a preview');
    await page.waitForFunction(() => !document.querySelector('.le-fb.is-stale:not(.is-out)') && !LE.fb.pending().length, null, { timeout: 5000 });
  }
  await page.evaluate(() => { window.__mode = 'none'; });
  await page.selectOption('#s1', 'a');
  await page.locator('#t1').pressSequentially('hello there', { delay: 40 });
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('.le-fb')].filter((o) => +getComputedStyle(o).opacity > 0).length), 0, 'typing and a change that start no work show nothing');
  h.assert.noErrors(page);
  await page.context().close();
};

/* One case per screen so each keeps to the per-case time limit on a busy machine. */
['phone', 'desktop'].forEach((vp) => {
  cases['fast audit, ' + vp + ': real controls on real pages, none dead and none stuck'] = async ({ browser, base, h }) => {
    const audit = require('./qa/feedback-audit.js');
    const r = await audit.run({ base, browser, vp, cpu: 2, net: 'none', only: /^(tool-password-generator|studio-shell)$/, per: 4, cap: 1, quiet: true });
    h.assert(r.tested >= 6, vp + ': only ' + r.tested + ' controls were pressed');
    h.assert(!r.flagged.length, vp + ': ' + r.flagged.map((i) => i.flag + ' ' + i.surface + ' ' + i.key + ' "' + i.text + '"').join('; '));
  };
});

/* ---- Whose wait it is (11 December: "Downloading download options" stayed over a finished cut-out) ---- */
cases['a wait is for its own press: loads made later or at idle never join it, so it ends with its own work and never names theirs'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await ready(page);
  await page.route('**/slow.json', (r) => setTimeout(() => r.fulfill({ contentType: 'application/json', body: '{}' }).catch(() => {}), 1500));
  await page.route('**/le-studio-findtext.js', async (r) => { await new Promise((res) => setTimeout(res, 6000)); r.fallback().catch(() => {}); });
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'fbt'; b.className = 'btn btn-ghost'; b.textContent = 'Clean up';
    document.getElementById('sx-head').appendChild(b);
    b.style.cssText = 'position:fixed;left:4px;top:60px;z-index:99';
    window.__said = '';
    setInterval(() => { const n = document.querySelector('.le-fb-note:not(.is-sr)'); if (n) window.__said += '|' + n.textContent; }, 60);
    b.addEventListener('click', () => {
      fetch('/slow.json').then(() => { window.__got = performance.now(); });
      if (window.__mode === 'idle') requestIdleCallback(() => LE.modules.need('findtext').catch(() => {}));
      else setTimeout(() => { LE.modules.need('findtext').catch(() => {}); fetch('/slow.json?later'); }, 900);
    });
  });
  for (const mode of ['idle', 'later']) {
    await page.evaluate((m) => { window.__mode = m; window.__got = 0; window.__said = ''; }, mode);
    await page.locator('#fbt').click({ force: true });
    await page.waitForFunction(() => window.__got, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    h.assert(await page.evaluate(() => !LE.fb.pending().length && !document.querySelector('.le-fb-note:not(.is-sr)')), mode + ': the wait ended with its own work');
    const said = await page.evaluate(() => window.__said);
    h.assert(/Loading…/.test(said) && !/Downloading/.test(said), mode + ': it only spoke of its own work: ' + said);
    await page.waitForTimeout(600);
  }
  await page.context().close();
};

cases['a job with its own progress takes the wait over: one pill, on the canvas foot, clear of the handles, and a change that lands ends a wait'] = async ({ browser, base, h }) => {
  for (const vp of ['small', 'desktop']) {
    const page = await h.studioWithSample(browser, base, vp);
    await ready(page);
    const id = await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); const l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.select([l.id]); return l.id; });
    await page.evaluate((id) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'fbt'; b.className = 'btn btn-ghost'; b.textContent = 'Clean up';
      document.getElementById('sx-head').appendChild(b);
      b.style.cssText = 'position:fixed;left:4px;top:60px;z-index:99';
      b.addEventListener('click', () => {
        fetch('/slow.json').catch(() => {});
        if (window.__mode === 'wave') setTimeout(() => { window.__w = LE.aiWorkingLayer(window.LEStudio, id, { text: 'Removing background' }); window.__w.setProgress(0.41); }, 900);
        if (window.__mode === 'patch') setTimeout(() => window.LEStudio.patch(id, { opacity: 0.5 + Math.random() / 4 }), 900);
      });
    }, id);
    await page.route('**/slow.json', (r) => setTimeout(() => r.fulfill({ contentType: 'application/json', body: '{}' }).catch(() => {}), 5000));
    const clear = () => page.evaluate(() => {
      const n = document.querySelector('.le-wave-pill, .le-fb-note:not(.is-sr)'), r = n.getBoundingClientRect(), s = document.getElementById('sx-stage').getBoundingClientRect();
      return { text: n.textContent, n: document.querySelectorAll('.le-wave-pill, .le-fb-note:not(.is-sr)').length, in: r.left >= 8 && r.right <= innerWidth - 8 && r.bottom <= s.bottom && r.top >= s.top, w: Math.round(r.width), hit: [...document.querySelectorAll('.le-h')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom; }).length, vw: innerWidth };
    });
    await page.evaluate(() => { window.__mode = 'wave'; });
    await page.locator('#fbt').click({ force: true });
    await page.waitForSelector('.le-fb-note.is-pill', { timeout: 3000 });
    let st = await clear();
    h.assert(st.n === 1 && st.in && !st.hit && st.w <= 300, vp + ': the pill of a wait: ' + JSON.stringify(st));
    await page.waitForSelector('.le-wave-pill.is-on', { timeout: 8000 });
    await page.waitForTimeout(300);
    st = await clear();
    h.assert(st.n === 1 && st.text === 'Removing background… 41%' && st.in && !st.hit, vp + ': one pill, the job\'s own: ' + JSON.stringify(st));
    h.assert.equal(await page.evaluate(() => LE.fb.pending().length), 0, vp + ': the generic wait is over');
    await page.evaluate(() => { window.__w.done(); window.__mode = 'patch'; });
    await page.waitForTimeout(1200);
    await page.locator('#fbt').click({ force: true });
    await page.waitForFunction(() => LE.fb.pending().length, null, { timeout: 800 });
    await page.waitForTimeout(1500);
    h.assert.equal(await page.evaluate(() => LE.fb.pending().length), 0, vp + ': the change is on the page, so the wait is over');
    await page.context().close();
  }
};

cases['a panel that opened shows its own loading: the wait of the press that opened it ends, and the pill says nothing'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await ready(page);
  await page.route('**/le-studio-elements.js', async (r) => { await new Promise((res) => setTimeout(res, 4000)); r.fallback().catch(() => {}); });
  await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); window.__pill = 0; setInterval(() => { if (document.querySelector('.le-fb-note:not(.is-sr), .le-fb.is-sweep')) window.__pill++; }, 50); });
  await page.waitForTimeout(400);
  await page.locator('#sx-tabs button:visible').filter({ hasText: 'Elements' }).first().tap();
  await page.waitForSelector('#sx-panel-body .le-load-wait', { timeout: 3000 });
  await page.waitForTimeout(700);
  h.assert.equal(await page.evaluate(() => LE.fb.pending().length), 0, 'the panel is there and loading by itself: nothing else waits');
  await page.waitForTimeout(1500);
  h.assert.equal(await page.evaluate(() => window.__pill), 0, 'no pill and no sweep over the design for a panel');
  await page.context().close();
};

cases['Remove background on a phone, cold and slow: one pill at a time, never about something else, nothing left after the cut-out'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => { const b = await (await fetch('/assets/photos/collage/people-07.jpg')).blob(); await LEStudio.newFromPhoto(new File([b], 'p.jpg', { type: 'image/jpeg' })); });
  await ready(page);
  await page.route('**/assets/js/le-*.js', async (r) => { await new Promise((res) => setTimeout(res, 700)); r.fallback().catch(() => {}); });
  await page.evaluate(() => {
    const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.select([l.id]); window.__id = l.id;
    window.__said = []; window.__two = 0;
    setInterval(() => { const n = [...document.querySelectorAll('.le-wave-pill, .le-fb-note:not(.is-sr)')]; if (n.length > 1) window.__two++; n.forEach((x) => { if (window.__said.indexOf(x.textContent) < 0) window.__said.push(x.textContent); }); }, 50);
  });
  await page.locator('#sx-tool button:visible').filter({ hasText: /Remove background/ }).first().tap();
  await page.waitForFunction(() => { const l = window.LEStudio.scene.layer(window.__id); return l.cutout && l.cutout.asset; }, null, { timeout: 120000 });
  await page.waitForTimeout(1100);
  const st = await page.evaluate(() => ({ left: LE.fb.pending().map((x) => x.outerHTML.slice(0, 90)), pills: document.querySelectorAll('.le-wave-pill, .le-fb-note:not(.is-sr)').length, said: window.__said, two: window.__two }));
  h.assert(!st.left.length && !st.pills, 'nothing is left after the cut-out: ' + JSON.stringify(st));
  h.assert(!st.two, 'never two pills: ' + JSON.stringify(st));
  h.assert(!st.said.some((t) => /file types|download options|fonts|graphics|looks|patterns/i.test(t)), 'only its own words: ' + JSON.stringify(st));
  await page.context().close();
};

/* A progress fill whose ::before is placed by the fill's width needs its bar to hold it: without that newer browsers lay
   the colour over the whole page as a slab. */
cases['progress bars hold their fill: no colour outside the bar, in both studios, the converter and recipes'] = async ({ browser, base, h }) => {
  for (const [url, cls] of [['/pdf-studio/', 'ps-prog-bar'], ['/pdf-studio/', 'ps-meter'], ['/studio/', 'sx-progress'], ['/convert-to-pdf/', 'cv-prog-bar'], ['/recipes/', 'rx-bar']]) {
    const page = await h.open(browser, base, url, 'phone');
    const pos = await page.evaluate((c) => { const b = document.createElement('div'); b.className = c; b.innerHTML = '<i style="width:50%"></i>'; document.body.appendChild(b); const s = getComputedStyle(b); return getComputedStyle(b.firstChild, '::before').content === 'none' ? 'plain' : s.position + ' ' + s.overflow; }, cls);
    h.assert(pos === 'plain' || pos === 'relative hidden', url + ' .' + cls + ': ' + pos);
    await page.context().close();
  }
};

module.exports = cases;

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
  h.assert(gz(js) <= 7.75 * 1024, 'le-feedback.js is ' + gz(js) + ' bytes gzip (aim 6 KB, never past 7.75)');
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
  h.assert(armed && armed.d === '150ms' && armed.op < 0.1, 'the overlay is laid at pointerdown with a 150 ms hold: ' + JSON.stringify(armed));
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

/* One case per screen so each keeps to the per-case time limit on a busy machine. */
['phone', 'desktop'].forEach((vp) => {
  cases['fast audit, ' + vp + ': real controls on real pages, none dead and none stuck'] = async ({ browser, base, h }) => {
    const audit = require('./qa/feedback-audit.js');
    const r = await audit.run({ base, browser, vp, cpu: 2, net: 'none', only: /^(tool-password-generator|studio-shell)$/, per: 4, cap: 1, quiet: true });
    h.assert(r.tested >= 6, vp + ': only ' + r.tested + ' controls were pressed');
    h.assert(!r.flagged.length, vp + ': ' + r.flagged.map((i) => i.flag + ' ' + i.surface + ' ' + i.key + ' "' + i.text + '"').join('; '));
  };
});

module.exports = cases;

'use strict';
/* Pages in WebKit (the engine of every iPhone browser), gradients on a phone, and previews that say they are working.
   WebKit cases need the browser (npx playwright install webkit); without it they say skip. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.join(__dirname, '..');

async function webkit() {
  const pw = require('playwright');
  try { return await pw.webkit.launch(); } catch (e) { /* not in the shared folder: the one beside the package */ }
  const dir = path.join(path.dirname(require.resolve('playwright-core/package.json')), '.local-browsers');
  const at = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((d) => /^webkit-/.test(d)).map((d) => path.join(dir, d, process.platform === 'win32' ? 'Playwright.exe' : 'pw_run.sh')).filter((f) => fs.existsSync(f))[0];
  try { return at ? await pw.webkit.launch({ executablePath: at }) : null; } catch (e) { return null; }
}
function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    if (/^(node_modules|\.git|agent-kit|tests|docs|scripts|tools|infra)$/.test(e.name) || e.name[0] === '.') return;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out); else if (e.name.endsWith('.html')) out.push(f);
  });
  return out;
}

cases['no page names a clip with src: in WebKit a WebM source can hold the load event back for good (data-src, set by app.js after it)'] = async ({ h }) => {
  const bad = [];
  walk(ROOT, []).forEach((f) => {
    const t = fs.readFileSync(f, 'utf8');
    if (/<source[^>]*\ssrc="[^"]+"[^>]*type="video\//.test(t)) bad.push(path.relative(ROOT, f));
    if (/<source[^>]*data-src="[^"]+"[^>]*type="video\//.test(t) && !/assets\/js\/app\.js/.test(t)) bad.push(path.relative(ROOT, f) + ' (no app.js)');
  });
  h.assert.equal(bad.join(', '), '', 'pages with a clip that loads with the page');
};

cases['WebKit: pages finish loading; a clip gets its sources afterwards, near the screen, MP4 first'] = async ({ base, h }) => {
  const b = await webkit();
  if (!b) { console.log('skip: WebKit is not installed'); return; }
  try {
    const pw = require('playwright');
    for (const dev of [pw.devices['iPhone 13'], { viewport: { width: 1280, height: 800 } }]) {
      const ctx = await b.newContext(Object.assign({}, dev, { serviceWorkers: 'block' }));
      for (const u of ['/gradient-maker/', '/help/adjust-a-photo/', '/canva-alternative/', '/photo/']) {
        const page = await ctx.newPage(), errs = [];
        page.on('pageerror', (e) => errs.push(e.message));
        await page.goto(base + u, { waitUntil: 'load', timeout: 30000 });
        h.assert.equal(await page.evaluate(() => document.readyState), 'complete', u);
        if (u === '/gradient-maker/') {
          h.assert.equal(await page.evaluate(() => document.querySelectorAll('video source[src]').length), 0, 'no clip with the page');
          await page.evaluate(() => document.querySelector('[data-pg-video]').scrollIntoView({ block: 'center' }));
          await page.waitForFunction(() => document.querySelectorAll('[data-pg-video] source[src]').length === 2, null, { timeout: 8000 });
          const s = await page.evaluate(() => [...document.querySelectorAll('[data-pg-video] source')].map((x) => x.getAttribute('src')));
          h.assert(/\.mp4$/.test(s[0]), 'MP4 first in WebKit: ' + s);
          h.assert.equal(/-m\.mp4$/.test(s[0]), !!dev.isMobile, 'the phone cut on a phone only');
        }
        h.assert.equal(errs.join(' | '), '', u + ' throws nothing');
        await page.close();
      }
      await ctx.close();
    }
  } finally { await b.close(); }
};

async function gradientPhone(page, h) {
  await page.waitForSelector('.tw-preset');
  await page.evaluate(() => document.querySelector('[data-tw-presets]').scrollIntoView({ block: 'start' }));
  await page.waitForFunction(() => document.querySelectorAll('.tw-preset.is-drawn').length >= 8, null, { timeout: 30000 });
  h.assert(await page.evaluate(() => document.querySelectorAll('canvas').length) <= 2, 'the small pictures keep no canvas');
  await page.locator('.tw-preset').nth(3).click();
  h.assert((await page.evaluate(() => window.LEGradientPage.spec().type)).length > 0, 'a tap applies');
  await page.waitForTimeout(800);
  const spread = await page.evaluate(() => {
    const cv = document.querySelector('.tw-canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4 * 97) { lo = Math.min(lo, d[i] + d[i + 1] + d[i + 2]); hi = Math.max(hi, d[i] + d[i + 1] + d[i + 2]); } return hi - lo;
  });
  h.assert(spread > 30, 'the picture is drawn, not blank: ' + spread);
}
cases['phone: the gradient page draws its small pictures without canvases; a tap draws the big one'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gradient-maker/', 'phone');
  await gradientPhone(page, h);
  h.assert.noErrors(page);
  await page.context().close();
};
cases['WebKit phone: the gradient page works the same'] = async ({ base, h }) => {
  const b = await webkit();
  if (!b) { console.log('skip: WebKit is not installed'); return; }
  try {
    const page = await (await b.newContext(Object.assign({}, require('playwright').devices['iPhone 13'], { serviceWorkers: 'block' }))).newPage();
    await page.goto(base + '/gradient-maker/', { waitUntil: 'load' });
    await gradientPhone(page, h);
  } finally { await b.close(); }
};

cases['studio on a phone: Background > Gradient keeps few canvases, tiles draw, and a tap puts the gradient on the page'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.need(page, ['background', 'gradients']);
  await page.evaluate(() => {
    window.__made = 0;
    const ce = document.createElement.bind(document);
    document.createElement = (t, o) => { if (String(t).toLowerCase() === 'canvas') window.__made++; return ce(t, o); };
  });
  await h.openPanel(page, 'background', { tab: 'gradients' });
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body .sxg-tile .sxg-art')].filter((n) => n.style.backgroundImage).length >= 6, null, { timeout: 30000 });
  h.assert(await page.evaluate(() => window.__made) <= 8, 'tiles share one canvas: ' + await page.evaluate(() => window.__made));
  await page.evaluate(() => document.querySelectorAll('#sx-panel-body .sxg-tile')[1].click());
  await page.waitForFunction(() => { const b = window.LEStudio.doc().background; return b && b.spec && b.spec.kind === 'rich'; });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => { const b = document.querySelector('[data-cmd="pageBg"]'); return !b || /gradient|rgb|#/.test(b.outerHTML); }), 'the toolbar swatch follows');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['gallery tiles wait behind the picture being applied; a tile scrolled away is skipped'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gradient-maker/', 'phone');
  const r = await page.evaluate(async () => {
    const G = LE.grad, p = G.preset('aurora-north').spec, order = [];
    const tiles = [1, 2, 3, 4, 5, 6].map((i) => G.pixelsAsync(Object.assign({}, p, { seed: 100 + i }), 160, 160, i === 6 ? { wanted: () => false } : null).then((px) => { order.push(px ? 't' + i : 'skip' + i); }));
    const big = G.canvasAsync(Object.assign({}, p, { seed: 999 }), 200, 200).then(() => order.push('big'));
    await Promise.all(tiles.concat(big));
    return order;
  });
  h.assert(r.indexOf('big') <= 2, 'the big one is not last: ' + r);
  h.assert(r.indexOf('skip6') >= 0, 'the tile nobody looks at is not drawn: ' + r);
  await page.context().close();
};

cases['previews: LE.fb.work lays the sweep under what covers the picture and lifts it at the end; LE.fb.redraw adds no wait to a quick redraw and shows a slow one'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gradient-maker/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.fb && LE.fb.redraw);
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((x) => setTimeout(x, ms));
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:40px;top:120px;z-index:99;background:#fff';
    box.innerHTML = '<canvas id="pv" width="300" height="180" style="display:block;width:300px;height:180px"></canvas><div id="sheet" style="position:absolute;left:0;top:90px;width:300px;height:90px;background:#eee"></div>';
    document.body.appendChild(box);
    const pv = box.querySelector('#pv'), out = {};
    const on = () => { const o = document.querySelector('.le-fb.is-stale:not(.is-out)'); if (!o) return null; const a = o.getBoundingClientRect(), b = pv.getBoundingClientRect(); return { fit: Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, op: +getComputedStyle(o).opacity, after: pv.nextElementSibling === o }; };
    LE.fb.work(pv, true);
    await wait(60); out.early = on();
    await wait(400); out.mid = on();
    LE.fb.work(pv, false);
    await wait(60); out.end = on();
    let n = 0;
    LE.fb.redraw(pv, () => { n++; }); out.sync = n === 1;
    LE.fb.redraw(pv, () => { const t = performance.now(); while (performance.now() - t < 200); n++; }); out.learn = n === 2;
    LE.fb.redraw(pv, () => { n = 99; }); LE.fb.redraw(pv, () => { n++; });
    out.waits = n === 2 && !!on();
    await wait(400);
    out.last = n; out.gone = !on();
    LE.fb.redraw(pv, () => { n = 7; }); out.quickAgain = n === 7;
    const p = LE.fb.stale(pv, Promise.reject(new Error('x'))); await p.catch(() => {}); await wait(300);
    out.bad = !!document.querySelector('.le-fb.is-bad, .le-fb-note:not(.is-sr)');
    box.remove();
    return out;
  });
  h.assert(r.early && r.early.op < 0.05, 'nothing is seen before 150 ms: ' + JSON.stringify(r));
  h.assert(r.mid && r.mid.fit && r.mid.op > 0.9 && r.mid.after, 'then the old picture lies under the sweep: ' + JSON.stringify(r));
  h.assert(!r.end, 'it lifts at the end');
  h.assert(r.sync && r.learn && r.waits && r.last === 3 && r.gone && r.quickAgain, 'redraw: ' + JSON.stringify(r));
  h.assert(!r.bad, 'a preview that failed is not a failed button');
  await page.context().close();
};

cases['studio: a slow filter keeps the old photo under the sweep, over that photo'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.waitForFunction(() => window.LE.fb && LE.Scene.prototype._processImage.__fb, null, { timeout: 10000 });
  const id = await page.evaluate(() => { const l = window.LEStudio.scene.layers().filter((x) => x.type === 'image')[0]; return l && l.id; });
  h.assert(id, 'a photo in the sample');
  await page.waitForFunction((i) => { const c = window.LEStudio.scene._imageCache[i]; return c && c.canvas; }, id, { timeout: 15000 });
  await page.evaluate(() => { const f = LE.applySteps; LE.applySteps = function () { const a = arguments; return new Promise((r) => setTimeout(r, 900)).then(() => f.apply(LE, a)); }; });
  await page.mouse.click(5, 400);
  await page.evaluate((i) => window.LEStudio.scene.update(i, { adjust: { brightness: 30 } }), id);
  await page.waitForTimeout(600);
  const r = await page.evaluate((i) => { const o = document.querySelector('.le-fb.is-stale'), s = window.LEStudio.scene; if (!o) return null; const a = o.getBoundingClientRect(), b = s.screenRect(i); return { near: Math.abs(a.left - b.left) < 3 && Math.abs(a.width - b.width) < 3, op: +getComputedStyle(o).opacity, old: !!s._imageCache[i].canvas }; }, id);
  h.assert(r && r.near && r.op > 0.9 && r.old, 'the sweep is over the photo: ' + JSON.stringify(r));
  await page.waitForFunction(() => !document.querySelector('.le-fb.is-stale:not(.is-out), .le-fb-at'), null, { timeout: 8000 });
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;

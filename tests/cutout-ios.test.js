'use strict';
/* The background remover on a phone (iPhone above all): what keeps the page alive there.
 *   - the engine's worker is sent a picture at the working size, never the photo; the working size is the device's
 *   - the engine skips its warm-up run and is ended right after the run
 *   - a run that says nothing for too long is stopped with 'timeout'; words from the engine keep it going
 *   - leaving the page mid-run stops it cleanly ('background'), with Try again on return; a desktop run goes on
 *   - a tab that was ended mid-run is noticed without sessionStorage, asks once, and Try again runs at half the size
 *   - storage that throws changes nothing
 *   - the remover page keeps a large photo under the canvas limit and hands back what it no longer needs
 * The engine's worker is a stand-in (window.__mode says how it behaves), except in the last case, which runs the real
 * Quick model both ways and compares the masks. */
const cases = {};
const BIG = 'u2net-int8';
const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' };

function stub() {
  window.__mode = 'ok'; window.__inits = []; window.__runs = []; window.__dead = 0; window.__made = 0;
  const Real = window.Worker;
  window.Worker = function (url, o) {
    if (!/le-bgremove-worker/.test(String(url))) return new Real(url, o);
    const w = this; window.__made++;
    w.terminate = () => { if (!w.off) window.__dead++; w.off = true; };
    const say = (d, ms) => setTimeout(() => { if (!w.off && w.onmessage) w.onmessage({ data: d }); }, ms || 10);
    w.postMessage = (m) => {
      if (m.type === 'dispose') return say({ id: m.id, ok: true });
      if (m.type === 'init') {
        window.__inits.push({ model: m.model.id, warmup: m.warmup, ep: m.ep });
        if (window.__mode === 'oom-init') return say({ id: m.id, ok: false, error: 'session create failed: out of memory' });
        return say({ id: m.id, ok: true, ep: m.ep === 'webgpu' ? 'webgpu' : 'wasm', threads: 1, timings: {} });
      }
      window.__runs.push({ maxSide: m.opts.maxSide, pre: m.opts.pre || null, box: m.opts.box || null, bw: m.bitmap.width, bh: m.bitmap.height });
      const mode = window.__mode;
      if (mode === 'silent') return;
      if (mode === 'oom-run') return say({ id: m.id, ok: false, error: 'failed to call OrtRun(). ERROR_CODE: 6, ERROR_MESSAGE: std::bad_alloc' });
      const W = m.bitmap.width, H = m.bitmap.height, mask = new Uint8ClampedArray(W * H);
      for (let i = 0; i < mask.length; i++) mask[i] = (i % W) > W / 4 && (i % W) < 3 * W / 4 ? 255 : 0;
      const done = { id: m.id, ok: true, mask: mask.buffer, width: W, height: H, timings: {}, stats: { coverage: 0.5 } };
      if (mode === 'slow') { for (let t = 150; t < 1300; t += 150) say({ type: 'progress', id: m.id, stage: 'infer' }, t); return say(done, 1400); }
      if (mode === 'hold') { window.__finish = () => say(done); return; }
      if (mode === 'lost') return say({ type: 'lost', error: 'GPU device was lost: test' }, 30);
      say(done);
    };
  };
}
async function block(page) {
  await page.route(/huggingface\.co|agents\.justedit\.io/, (r) => r.abort());
  await page.addInitScript(stub);
}
async function photo(page) {
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudioCutout);
  await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/collage/arch-01.jpg')).blob();
    await LEStudio.newFromPhoto(new File([b], 'a.jpg', { type: 'image/jpeg' }));
    LEStudio.scene.select([LEStudio.scene.layers().find((x) => x.type === 'image').id]);
  });
  await page.waitForTimeout(300);
}
async function studio(browser, base, h, vp, opts, before) {
  const page = await h.open(browser, base, '/about/', vp || 'phone', opts);
  await block(page);
  if (before) await before(page);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await h.need(page, ['cutout']);
  await photo(page);
  return page;
}
/* A page with LE.bgRemove only (the remover page before a photo is chosen). */
async function bare(browser, base, h, vp, opts, real) {
  const page = await h.open(browser, base, '/about/', vp || 'phone', opts);
  if (!real) await block(page); else await page.route(/huggingface\.co|agents\.justedit\.io/, (r) => r.abort());
  await page.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.LETW.load('assets/js/le-bgremove.js'));
  await page.waitForFunction(() => window.LE && LE.bgRemove && LE.bgRemove.shared);
  return page;
}
const big = (w, h2) => `(() => { const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h2}; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, ${w}, ${h2}); g.addColorStop(0, '#234'); g.addColorStop(1, '#fed'); x.fillStyle = g; x.fillRect(0, 0, ${w}, ${h2}); x.fillStyle = '#c33'; x.fillRect(${w} / 4, ${h2} / 4, ${w} / 2, ${h2} / 2); return c; })()`;
const buttons = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s + ' button')].map((b) => b.textContent.trim()), sel);
const click = (page, sel, text) => page.evaluate(([s, t]) => { [...document.querySelectorAll(s + ' button')].find((b) => b.textContent.trim() === t).click(); }, [sel, text]);
const hide = (page, on) => page.evaluate((on) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);
const quiet = [/status of 404|Failed to load|ERR_FAILED/];

cases['what kind of device: an iPhone, an old iPhone, an iPad and a desktop, without navigator.deviceMemory'] = async ({ browser, base, h }) => {
  const noMem = (page) => page.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => undefined }); } catch (e) { /* fine */ } });
  const see = async (vp, opts, screen) => {
    const page = await h.open(browser, base, '/about/', vp, opts);
    await noMem(page);
    if (screen) await page.addInitScript((s) => { Object.defineProperty(screen, 'width', { get: () => s[0] }); Object.defineProperty(screen, 'height', { get: () => s[1] }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); }, screen);
    await page.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
    await page.evaluate(() => window.LETW.load('assets/js/le-bgremove.js'));
    await page.waitForFunction(() => window.LE && LE.bgRemove && LE.bgRemove.shared);
    const r = await page.evaluate(() => ({ d: LE.bgRemove.device(), b: LE.bgRemove.budget() }));
    await page.context().close();
    return r;
  };
  const iphone = await see('phone', Object.assign({ deviceScaleFactor: 3 }, IPHONE));
  h.assert(iphone.d.ios && iphone.d.mobile && iphone.d.tight && !iphone.d.older && iphone.d.iosVersion === 18, JSON.stringify(iphone));
  h.assert.equal(iphone.b.maxSide, 1600);
  const old = await see('phone', { userAgent: IPHONE.userAgent.replace(/18_5/, '15_8').replace('Version/18.5', 'Version/15.6') });
  h.assert(old.d.older && old.b.maxSide === 1024, 'iOS 15: ' + JSON.stringify(old));
  const se = await see('phone', Object.assign({ deviceScaleFactor: 2 }, IPHONE), [375, 667]);
  h.assert(se.d.older && se.b.maxSide === 1024, 'a 4.7 inch iPhone: ' + JSON.stringify(se));
  const ipad = await see('desktop', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15' }, [1024, 1366]);
  h.assert(ipad.d.ios && ipad.d.tight && ipad.b.maxSide === 1600, 'an iPad is not a desktop: ' + JSON.stringify(ipad));
  const desk = await see('desktop');
  h.assert(!desk.d.mobile && !desk.d.tight && desk.b.maxSide === 2560, JSON.stringify(desk));
};

cases['phone: the engine gets a picture at the working size, never the photo, at this device’s size whatever is asked'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'phone', IPHONE);
  const r = await page.evaluate(async (src) => {
    const c = eval(src);
    const res = await LE.bgRemove.cutout(c, { model: 'u2netp', maxSide: 2048 });
    const boxed = await LE.bgRemove.cutout(c, { model: 'u2netp', box: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 } });
    return { runs: __runs, mask: [res.mask.width, res.mask.height], maxSide: res.maxSide, plan: LE.bgRemove.plan(4000, 3000, { maxSide: 1600, box: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 } }), boxed: [boxed.mask.width, boxed.mask.height] };
  }, big(4000, 3000));
  h.assert.equal(JSON.stringify([r.runs[0].bw, r.runs[0].bh]), '[1600,1200]', 'the worker was sent ' + JSON.stringify(r.runs[0]));
  h.assert.equal(JSON.stringify(r.runs[0].pre), '{"W":4000,"H":3000}');
  h.assert.equal(r.runs[0].maxSide, 1600, 'this device’s size, not the 2048 that was asked for');
  h.assert.equal(JSON.stringify(r.mask), '[1600,1200]');
  h.assert.equal(JSON.stringify([r.runs[1].bw, r.runs[1].bh]), JSON.stringify([r.plan.w, r.plan.h]), 'a region is cut out and scaled on the page too: ' + JSON.stringify(r.runs[1]));
  h.assert(r.runs[1].bw <= 1600 && r.runs[1].bh <= 1600 && r.runs[1].box, JSON.stringify(r.runs[1]));
  h.assert.noErrors(page, quiet);
};

cases['phone: the engine starts with no warm-up run and is ended right after the run; a desktop keeps it'] = async ({ browser, base, h }) => {
  const one = async (vp, opts) => {
    const page = await bare(browser, base, h, vp, opts);
    const r = await page.evaluate(async (src) => {
      await LE.bgRemove.cutout(eval(src), { model: 'u2netp' });
      return { init: __inits[0], dead: __dead, made: __made, loaded: LE.bgRemove.isLoaded(), note: localStorage.getItem('le-cutout-run') };
    }, big(800, 600));
    h.assert.noErrors(page, quiet);
    await page.context().close();
    return r;
  };
  const phone = await one('phone', IPHONE);
  h.assert(phone.init.warmup === false, JSON.stringify(phone.init));
  h.assert(phone.dead === 1 && phone.loaded === null, 'the worker is ended after the run: ' + JSON.stringify(phone));
  h.assert.equal(phone.note, null, 'no note left behind');
  const desk = await one('desktop');
  h.assert(desk.init.warmup === true, JSON.stringify(desk.init));
  h.assert(desk.dead === 0 && desk.loaded === 'u2netp', JSON.stringify(desk));
};

cases['watchdog: words from the engine keep a run going, silence ends it with timeout, and a lost graphics card says so at once'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'phone', IPHONE);
  const r = await page.evaluate(async (src) => {
    const c = eval(src), out = {};
    LE.bgRemove.config({ timeout: 400 });
    window.__mode = 'slow';
    const t0 = performance.now();
    out.slow = await LE.bgRemove.cutout(c, { model: 'u2netp' }).then((x) => 'done:' + x.mask.width, (e) => 'failed:' + e.code);
    out.slowMs = performance.now() - t0;
    window.__mode = 'silent';
    const t1 = performance.now();
    out.silent = await LE.bgRemove.cutout(c, { model: 'u2netp' }).then(() => 'done', (e) => e.code);
    out.silentMs = performance.now() - t1;
    out.dead = __dead; out.made = __made; out.loaded = LE.bgRemove.isLoaded();
    window.__mode = 'lost';
    out.lost = await LE.bgRemove.cutout(c, { model: 'u2netp' }).then(() => 'done', (e) => e.code);
    return out;
  }, big(800, 600));
  h.assert.equal(r.slow, 'done:800', 'a run that keeps saying where it is takes as long as it needs (' + Math.round(r.slowMs) + ' ms)');
  h.assert(r.slowMs > 1200, 'longer than the limit: ' + r.slowMs);
  h.assert.equal(r.silent, 'timeout');
  h.assert(r.silentMs < 3000 && r.dead === r.made && r.loaded === null, 'stopped, worker ended: ' + JSON.stringify(r));
  h.assert.equal(r.lost, 'lost');
  h.assert.noErrors(page, quiet);
};

cases['out of memory: one smaller try only where a smaller size can help (not for a model that could not start, not for a graphics model)'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'desktop');
  const r = await page.evaluate(async (src) => {
    const c = eval(src), out = {};
    const go = async (model) => { __inits.length = 0; __runs.length = 0; const e = await LE.bgRemove.cutout(c, { model }).then(() => null, (e) => e); return { code: e && e.code, inits: __inits.length, runs: __runs.map((x) => x.maxSide) }; };
    window.__mode = 'oom-run';
    out.run = await go('u2netp');
    window.__mode = 'oom-init';
    out.init = await go('u2netp');
    LE.bgRemove.register({ id: 'gpu-test', label: 'Graphics test', tier: 'eval', runtime: 'webgpu', path: 'assets/models/u2netp.onnx', bytes: 4574861, size: 320 });
    window.__mode = 'oom-run';
    out.gpu = await go('gpu-test');
    return out;
  }, big(2000, 1500));
  h.assert.equal(JSON.stringify(r.run), '{"code":"memory","inits":2,"runs":[2000,1000]}', 'the engine\u2019s own "bad_alloc" is out of memory; one try at half the size');
  h.assert.equal(JSON.stringify(r.init), '{"code":"memory","inits":1,"runs":[]}', 'it could not start: no second start');
  h.assert.equal(JSON.stringify(r.gpu), '{"code":"memory","inits":1,"runs":[2000]}', 'a graphics model is not run twice');
};

cases['studio on a phone: leaving the page mid-run stops it calmly, nothing changes, nothing is blamed, Try again works'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone', IPHONE);
  const was = await page.evaluate(() => JSON.stringify(LEStudio.scene.layers()));
  await page.evaluate(() => { window.__mode = 'hold'; });
  const run = page.evaluate((id) => LEStudioCutout.run(null, { model: id, confirmed: true }), BIG);
  await page.waitForFunction(() => __runs.length === 1, null, { timeout: 40000 });
  h.assert(await page.evaluate(() => !!localStorage.getItem('le-cutout-run')), 'a note is kept while it runs');
  await hide(page, true);
  await run;
  await page.waitForSelector('.sxc-alert');
  const st = await page.evaluate(() => LEStudioCutout.state());
  h.assert.equal(st.error.code, 'background');
  h.assert(!st.running, 'not left running');
  h.assert(/stops when this page is not in front.*Nothing was changed/.test(await page.textContent('.sxc-alert')), await page.textContent('.sxc-alert'));
  h.assert.equal((await buttons(page, '.sxc-alert')).join(','), 'Try again,Use Quick,Cancel');
  h.assert.equal(await page.evaluate(() => JSON.stringify(LEStudio.scene.layers())), was, 'the design is as it was');
  h.assert.equal(await page.evaluate(() => __dead === __made && LE.bgRemove.isLoaded() === null), true, 'the worker and its memory are gone');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-cutout-run')), null, 'the note is gone: this was no crash');
  h.assert.equal(await page.evaluate((id) => JSON.stringify(LE.bgRemove.past(id)), BIG), '{"failed":false,"crashed":false,"maxSide":0}', 'leaving is not a fault of the option');
  h.assert(!(await page.$('.sx-shimmer, .le-ai-working')), 'no working overlay left on the photo');
  await hide(page, false);
  await page.evaluate(() => { window.__mode = 'ok'; });
  await click(page, '.sxc-alert', 'Try again');
  await page.waitForFunction((id) => (LEStudio.one().cutout || {}).model === id, BIG, { timeout: 40000 });
  h.assert.noErrors(page, quiet);
};

cases['desktop: a hidden tab keeps its run; the watchdog waits and starts again on return'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'desktop');
  const r = await page.evaluate(async (src) => {
    LE.bgRemove.config({ timeout: 500 });
    window.__mode = 'hold';
    const p = LE.bgRemove.cutout(eval(src), { model: 'u2netp' }).then((x) => 'done:' + x.mask.width, (e) => 'failed:' + e.code);
    while (!__runs.length) await new Promise((r) => setTimeout(r, 20));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 1200));   /* far past the limit, hidden */
    const alive = __dead === 0;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 100));
    __finish();
    return { alive, res: await p };
  }, big(800, 600));
  h.assert(r.alive, 'not stopped while hidden');
  h.assert.equal(r.res, 'done:800');
};

cases['a tab that was ended mid-run (no sessionStorage, as on a reloaded iPhone page): asked once, never started by itself, Try again at half the size'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone', IPHONE, (p) => p.evaluate((id) => {
    localStorage.setItem('le-cutout-model', JSON.stringify(id));
    localStorage.setItem('le-cutout-run', JSON.stringify({ id, sid: 'cutout.detailed', at: Date.now() - 4000, beat: Date.now() - 500, maxSide: 1600 }));
    sessionStorage.clear();
  }, BIG));
  await page.evaluate(() => LEStudioCutout.run(null, {}));
  await page.waitForSelector('.sxc-alert', { timeout: 40000 });
  h.assert(/It stopped last time\. Try again\?/.test(await page.textContent('.sxc-alert')), await page.textContent('.sxc-alert'));
  h.assert.equal((await buttons(page, '.sxc-alert')).join(','), 'Try again,Use Quick,Cancel');
  h.assert.equal(await page.evaluate(() => __runs.length + __inits.length), 0, 'nothing started by itself');
  h.assert.equal(await page.evaluate((id) => JSON.stringify(LE.bgRemove.past(id)), BIG), '{"failed":true,"crashed":true,"maxSide":1600}');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-cutout-run')), null, 'the note was read once');
  h.assert.equal(await page.evaluate(() => (LE.support.history('cutout.detailed') || {}).crash), true, 'the device check knows too');
  await click(page, '.sxc-alert', 'Try again');
  await page.waitForFunction((id) => (LEStudio.one().cutout || {}).model === id, BIG, { timeout: 40000 });
  const side = await page.evaluate(() => { const m = LEStudio.mem[LEStudio.one().src].canvas; return Math.max(m.width, m.height); });
  h.assert.equal(await page.evaluate(() => __runs[0].maxSide), Math.min(800, side), 'half the size that ended the tab');
  h.assert(!(await page.$('dialog.ls-gate[open]')), 'one question at most');
  h.assert.equal(await page.evaluate((id) => LE.bgRemove.past(id).failed, BIG), false, 'forgotten after it worked');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-cutout-crashed')), null);
  h.assert.noErrors(page, quiet);
};

cases['a run that is still going in another tab is not taken for a crash'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'phone', IPHONE);
  if (!(await page.evaluate(() => !!(navigator.locks && navigator.locks.query)))) { console.log('skip: no Web Locks here'); return; }
  /* the other tab: it holds the lock that goes with a run, and its note is fresh */
  await page.evaluate((id) => {
    navigator.locks.request('le-cutout-run', { mode: 'shared' }, () => new Promise(() => {}));
    localStorage.setItem('le-cutout-run', JSON.stringify({ id, sid: 'cutout.detailed', at: Date.now(), beat: Date.now(), maxSide: 1600 }));
  }, BIG);
  const two = await page.context().newPage();
  await two.addInitScript(stub);
  await two.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
  await two.evaluate(() => window.LETW.load('assets/js/le-bgremove.js'));
  await two.waitForFunction(() => window.LE && LE.bgRemove && LE.bgRemove.shared);
  const r = await two.evaluate(async (id) => { await LE.bgRemove.ready; return { past: LE.bgRemove.past(id), note: !!localStorage.getItem('le-cutout-run') }; }, BIG);
  h.assert(!r.past.crashed && r.note, JSON.stringify(r));
};

cases['storage that throws (a blocked or full localStorage): the remover runs all the same'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/about/', 'phone', IPHONE);
  await block(page);
  await page.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const no = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
    Storage.prototype.getItem = no; Storage.prototype.setItem = no; Storage.prototype.removeItem = no;
  });
  await page.evaluate(() => window.LETW.load('assets/js/le-bgremove.js'));
  await page.waitForFunction(() => window.LE && LE.bgRemove && LE.bgRemove.shared);
  const r = await page.evaluate(async (src) => {
    await LE.bgRemove.ready;
    const res = await LE.bgRemove.cutout(eval(src), { model: 'u2netp' });
    return { w: res.mask.width, past: LE.bgRemove.past('u2netp') };
  }, big(800, 600));
  h.assert.equal(r.w, 800);
  h.assert.equal(r.past.failed, false);
};

cases['the remover page on a phone: a 24 megapixel photo stays under the canvas limit, copies are handed back, undo keeps 20 steps'] = async ({ browser, base, h }) => {
  const open = async (vp, opts) => {
    const page = await h.open(browser, base, '/about/', vp, opts);
    await block(page);
    await page.addInitScript(() => {
      window.__closed = 0; window.__bitmaps = 0;
      const cib = window.createImageBitmap, close = ImageBitmap.prototype.close;
      window.createImageBitmap = function () { return cib.apply(window, arguments).then((b) => { window.__bitmaps++; return b; }); };
      ImageBitmap.prototype.close = function () { window.__closed++; return close.call(this); };
    });
    await page.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
    await page.evaluate(async (src) => {
      const c = eval(src), b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
      LERemoverPage.open(new File([b], 'big.jpg', { type: 'image/jpeg' }));
    }, big(6000, 4000));
    await page.waitForFunction(() => LERemoverPage.state().mask && !LERemoverPage.state().busy, null, { timeout: 60000 });
    return page;
  };
  const page = await open('phone', IPHONE);
  const st = await page.evaluate(() => Object.assign({ runs: __runs, closed: __closed, bitmaps: __bitmaps }, LERemoverPage.state()));
  h.assert(st.w * st.h < 16.1e6 && st.w * st.h > 15e6 && Math.abs(st.w / st.h - 1.5) < 0.01, 'kept at ' + st.w + ' x ' + st.h);
  h.assert.equal(st.runs[0].maxSide, 1600, 'the working size is the phone’s');
  h.assert.equal(JSON.stringify([st.runs[0].bw, st.runs[0].bh]), '[1600,1067]', 'the engine got the small picture');
  h.assert(st.closed >= 1, 'the decoded photo was handed back (' + st.closed + ' of ' + st.bitmaps + ' bitmaps closed)');
  /* twenty-two strokes: 20 undo steps, each the mask’s one channel */
  await page.evaluate(() => { LERemoverPage.setTool('erase'); document.querySelector('[data-tw-view]').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(200);
  const box = await page.locator('[data-tw-view] canvas').boundingBox();
  for (let i = 0; i < 22; i++) {
    const x = box.x + box.width * (0.3 + 0.018 * i), y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 3, y + 3); await page.mouse.up();
  }
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().undo), 20);
  const before = await page.evaluate(() => LERemoverPage.maskSum());
  await page.click('[data-tw-undo]');
  const undone = await page.evaluate(() => LERemoverPage.maskSum());
  await page.click('[data-tw-redo]');
  const redone = await page.evaluate(() => LERemoverPage.maskSum());
  h.assert(undone > before && redone === before, 'undo puts the erased part back, redo takes it out again: ' + [before, undone, redone]);
  /* the PNG is the full kept size */
  const dl = page.waitForEvent('download');
  await page.click('[data-tw-png]');
  const info = h.imageInfo(require('fs').readFileSync(await (await dl).path()));
  h.assert.equal(info.w + 'x' + info.h, st.w + 'x' + st.h);
  h.assert.noErrors(page, quiet);
  await page.context().close();
  const desk = await open('desktop');
  h.assert.equal(await desk.evaluate(() => LERemoverPage.state().w + 'x' + LERemoverPage.state().h), '6000x4000', 'a desktop keeps the whole photo');
  h.assert.equal(await desk.evaluate(() => __runs[0].maxSide), 2048);
};

cases['the real Quick model: scaled on the page or in the worker, warmed up or not, the mask is the same'] = async ({ browser, base, h }) => {
  const page = await bare(browser, base, h, 'desktop', null, true);
  const r = await page.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('/assets/photos/stock/portrait-lifestyle/portrait-lifestyle-001.webp')).blob());
    const c = document.createElement('canvas'); c.width = im.width * 2; c.height = im.height * 2;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    const o = { refine: 'guided', harden: [0.2, 0.8], matte: true, despeckle: 0.03, maxSide: 1200, stats: true, maskOnly: true };
    const alpha = (res) => { const d = res.mask.data, a = new Uint8Array(d.length / 4); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return a; };
    const iou = (a, b) => { let i = 0, u = 0, diff = 0; for (let k = 0; k < a.length; k++) { const p = a[k] > 127, q = b[k] > 127; if (p && q) i++; if (p || q) u++; diff += Math.abs(a[k] - b[k]); } return { iou: i / u, mean: diff / a.length }; };
    await LE.bgRemove.load('u2netp', null, { warmup: true });
    const page1 = await LE.bgRemove.run(c, o);                                                   /* scaled on the page */
    const whole = await LE.bgRemove.run(x.getImageData(0, 0, c.width, c.height), o);            /* the whole photo to the worker, scaled there (as before) */
    LE.bgRemove.unload();
    await LE.bgRemove.load('u2netp', null, { warmup: false });
    const lean = await LE.bgRemove.run(c, o);
    LE.bgRemove.unload();
    const a = alpha(page1), b = alpha(whole), l = alpha(lean);
    return { size: [page1.width, page1.height, whole.width, whole.height], ways: iou(a, b), lean: iou(a, l), cover: page1.stats.coverage };
  });
  h.assert(r.size[0] === r.size[2] && r.size[1] === r.size[3] && Math.max(r.size[0], r.size[1]) === 1200, JSON.stringify(r.size));
  h.assert(r.cover > 0.05 && r.cover < 0.95, 'a real subject: ' + r.cover);
  h.assert(r.ways.iou > 0.99, 'page-scaled against worker-scaled: ' + JSON.stringify(r.ways));
  h.assert(r.lean.iou > 0.999 && r.lean.mean < 0.5, 'a cold start against a warmed one: ' + JSON.stringify(r.lean));
  h.assert.noErrors(page, quiet);
};

module.exports = cases;

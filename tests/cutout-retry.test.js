'use strict';
/* A run that fails (out of memory, graphics card lost, timeout, download error, a tab that died) never hides, switches off,
 * folds or swaps an option, now or on a later visit. It shows a calm warning with Try again, Use Quick and Cancel.
 * The engine's worker is a stand-in, so any model can fail in any way and then succeed: window.__fail = { modelId: how }. */
const cases = {};
const BIG = 'u2net-int8';

function stub() {
  window.__fail = {}; window.__runs = []; window.__dead = 0;
  const Real = window.Worker;
  const TEXT = { memory: 'run failed: out of memory', lost: 'run failed: GPU device was lost', engine: 'session create failed: kernel not found' };
  window.Worker = function (url, o) {
    if (!/le-bgremove-worker|le-inpaint-worker/.test(String(url))) return new Real(url, o);
    const w = this; let model = null;
    w.terminate = () => { window.__dead++; w.off = true; };
    const say = (d) => setTimeout(() => { if (!w.off && w.onmessage) w.onmessage({ data: d }); }, 10);
    w.postMessage = (m) => {
      if (m.type === 'dispose') return;
      if (m.type === 'init') model = m.model ? m.model.id : m.kind;
      const how = window.__fail[model];
      if (m.type === 'run') window.__runs.push({ model, maxSide: m.opts.maxSide });
      if (how === 'timeout') return;
      if (how && (m.type === 'run' || how === 'engine')) return say({ id: m.id, ok: false, error: TEXT[how] });
      if (m.type === 'init') return say({ id: m.id, ok: true, ep: 'wasm', threads: 1, timings: {} });
      const W = 64, H = 64, mask = new Uint8ClampedArray(W * H);
      for (let i = 0; i < mask.length; i++) mask[i] = (i % W) > 16 && (i % W) < 48 ? 255 : 0;
      say({ id: m.id, ok: true, mask: mask.buffer, width: W, height: H, timings: {}, stats: { coverage: 0.5 } });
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
async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/about/', vp || 'desktop');
  await block(page);
  await page.evaluate(() => { localStorage.setItem('le-cutout-other', 'true'); });
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await h.need(page, ['cutout']);
  await photo(page);
  return page;
}
async function options(page) {
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  if (!(await page.$('.sxc-other'))) return null;
  await page.evaluate(() => { document.querySelector('.sxc-other').open = true; });
  await page.waitForFunction(() => document.querySelectorAll('.sxc-opt').length >= 6, null, { timeout: 20000 });
  await page.waitForTimeout(700);   /* the panel may draw once more */
  await page.waitForFunction(() => document.querySelectorAll('.sxc-opt').length >= 6, null, { timeout: 20000 });
  await page.waitForTimeout(50);
  return page.evaluate(() => [...document.querySelectorAll('.sxc-opt')].map((o) => ({ id: o.dataset.model, live: !!o.querySelector('button.sxc-pick:not([disabled])'),
    group: o.closest('.sxc-ladder') ? 'ladder' : (o.closest('.sxc-fold') || {}).className || '', text: o.querySelector('.sxc-otext').textContent })));
}
const shape = (list) => list.map((o) => [o.id, o.live, o.group]);
const buttons = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s + ' button')].map((b) => b.textContent.trim()), sel);
const runBig = (page, o) => page.evaluate(([id, o]) => LEStudioCutout.run(null, Object.assign({ model: id, confirmed: true }, o)), [BIG, o || {}]);
const look = (page) => page.evaluate(() => JSON.stringify(LEStudio.scene.layers()));
const click = (page, sel, text) => page.evaluate(([s, t]) => { [...document.querySelectorAll(s + ' button')].find((b) => b.textContent.trim() === t).click(); }, [sel, text]);
const settled = (page) => page.waitForFunction(() => !LEStudioCutout.state().running && (LEStudioCutout.state().error || LEStudio.one().cutout));

const SAYS = { memory: /More detail ran out of memory on this photo\. Nothing was changed/, lost: /More detail lost the graphics card/, timeout: /More detail did not finish in time/, engine: /More detail stopped before it finished/, download: /More detail could not be downloaded/ };
for (const how of Object.keys(SAYS)) {
  cases['studio, ' + how + ': a warning with three buttons, every option stays, Try again works'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, how === 'memory' ? 'phone' : 'desktop');
    const before = await options(page), was = await look(page);
    h.assert(before.filter((o) => o.live).length >= 3, JSON.stringify(shape(before)));
    if (how === 'download') await page.route('**/u2net-int8.onnx*', (r) => r.fulfill({ status: 404, body: '' }));
    await page.evaluate(([id, how]) => { __fail[id] = how; if (how === 'timeout') LE.bgRemove.config({ timeout: 400 }); }, [BIG, how]);
    await runBig(page);
    await page.waitForSelector('.sxc-alert');
    h.assert.equal(await page.evaluate(() => LEStudioCutout.state().error.code), how);
    h.assert(SAYS[how].test(await page.textContent('.sxc-alert')), await page.textContent('.sxc-alert'));
    h.assert.equal((await buttons(page, '.sxc-alert')).join(','), 'Try again,Use Quick,Cancel');
    h.assert.equal(await look(page), was, 'the design is as it was');
    let after = await options(page);
    h.assert.equal(JSON.stringify(shape(after)), JSON.stringify(shape(before)), 'every option where it was');
    const note = after.find((o) => o.id === BIG).text;
    h.assert(how === 'download' ? !/last time/.test(note) : /Didn.t finish last time\. You can try again/.test(note), note);
    h.assert(how === 'download' || await page.evaluate((id) => LEStudioCutout.state().model !== id, BIG), 'not picked by itself any more');
    if (process.env.SHOT && how === 'memory') await page.screenshot({ path: process.env.SHOT + '/retry-phone.png' });
    /* a later visit */
    await page.reload({ waitUntil: 'networkidle' });
    await h.need(page, ['cutout']); await photo(page);
    after = await options(page);
    h.assert.equal(JSON.stringify(shape(after)), JSON.stringify(shape(before)), 'every option where it was, after a reload');
    /* it fails again, then Try again works */
    await page.evaluate(([id, how]) => { __fail[id] = how; if (how === 'timeout') LE.bgRemove.config({ timeout: 400 }); }, [BIG, how]);
    await runBig(page);
    await page.waitForSelector('.sxc-alert');
    if (how === 'memory') h.assert.equal(await page.evaluate(() => __runs.length), 2, 'one smaller try, no loop');
    const last = await page.evaluate(() => (__runs[__runs.length - 1] || {}).maxSide);
    await page.unroute('**/u2net-int8.onnx*');
    const dead = await page.evaluate(() => { window.__fail = {}; return __dead; });
    await click(page, '.sxc-alert', 'Try again');
    await page.waitForFunction(() => (LEStudio.one().cutout || {}).model === 'u2net-int8', null, { timeout: 40000 });
    h.assert(dead > 0 || how === 'download', 'the worker was ended');
    if (how === 'memory') {
      h.assert(await page.evaluate((m) => __runs[__runs.length - 1].maxSide < m, last), 'a smaller size this time');
      await page.waitForSelector('.sxc-used');
      h.assert(/smaller size/.test(await page.textContent('.sxc-used')) && (await buttons(page, '.sxc-used'))[0] === 'Try More detail again');
    }
    h.assert.equal(await page.evaluate(() => (LE.support.history('cutout.detailed') || {}).fail), undefined, 'the note goes after a success');
    h.assert.noErrors(page, [/status of 404|Failed to load|ERR_FAILED/]);
  };
}

cases['studio: Use Quick says so and offers the way back, Cancel only closes the warning'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const before = await options(page);
  await page.evaluate((id) => { LEStudioCutout.setModel(id); __fail[id] = 'memory'; }, BIG);
  await runBig(page);
  await page.waitForSelector('.sxc-alert');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/retry-desktop.png' });
  await click(page, '.sxc-alert', 'Cancel');
  h.assert(!(await page.$('.sxc-alert')), 'closed');
  await runBig(page);
  await page.waitForSelector('.sxc-alert');
  await click(page, '.sxc-alert', 'Use Quick');
  await page.waitForFunction(() => (LEStudio.one().cutout || {}).model === 'u2netp');
  await page.waitForSelector('.sxc-used');
  h.assert(/Quick was used instead of More detail/.test(await page.textContent('.sxc-used')), await page.textContent('.sxc-used'));
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-cutout-model'))), BIG, 'the choice is still remembered');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/used-desktop.png' });
  const chips = await page.evaluate(() => [...document.querySelectorAll('.sxc-try')].map((b) => b.textContent.trim()));
  h.assert(chips.some((t) => /More detail/.test(t)), 'still offered to run again: ' + chips);
  await page.evaluate(() => { window.__fail = {}; });
  await click(page, '.sxc-used', 'Try More detail again');
  await page.waitForFunction(() => (LEStudio.one().cutout || {}).model === 'u2net-int8');
  await page.evaluate(() => LEStudio.patch(LEStudio.one().id, { cutout: null }));
  h.assert.equal(JSON.stringify(shape(await options(page))), JSON.stringify(shape(before)));
  h.assert.noErrors(page, [/status of 404|Failed to load|ERR_FAILED/]);
};

cases['studio: a tab that died in a run asks once, starts nothing, hides nothing; notes of older versions are dropped'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const before = await options(page);
  await page.evaluate((id) => {
    localStorage.setItem('le-cutout-model', JSON.stringify(id));
    localStorage.setItem('le-support', JSON.stringify({ never: {}, history: { 'cutout.fast': { fail: true, at: 1, msg: 'old' } } }));
    localStorage.setItem('le-support-running', JSON.stringify({ 'cutout.detailed': { at: Date.now() - 300000, tab: 'gone' } }));
  }, BIG);
  await page.reload({ waitUntil: 'networkidle' });
  await h.need(page, ['cutout']); await photo(page);
  const after = await options(page);
  h.assert.equal(JSON.stringify(shape(after)), JSON.stringify(shape(before)));
  h.assert(/It stopped last time/.test(after.find((o) => o.id === BIG).text) && !/last time/.test(after.find((o) => o.id === 'u2netp').text), JSON.stringify(after.map((o) => o.text)));
  h.assert(await page.evaluate((id) => LEStudioCutout.state().model !== id, BIG), 'not the default after a crash');
  await page.click('.sxc-opt[data-model="' + BIG + '"] .sxc-pick');
  await page.click('.sxc-go');
  await page.waitForSelector('.sxc-alert');
  h.assert(/It stopped last time\. Try again\?/.test(await page.textContent('.sxc-alert')));
  h.assert.equal((await buttons(page, '.sxc-alert')).join(','), 'Try again,Use Quick,Cancel');
  h.assert.equal(await page.evaluate(() => __runs.length), 0, 'nothing started');
  await click(page, '.sxc-alert', 'Try again');
  await page.waitForFunction(() => (LEStudio.one().cutout || {}).model === 'u2net-int8', null, { timeout: 40000 });
  h.assert(!(await page.$('dialog.ls-gate[open]')), 'one question at most');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-support-running')), '{}', 'no note left');
  h.assert.noErrors(page, [/status of 404|Failed to load|ERR_FAILED/]);
};

cases['the background editor keeps every model after a failure'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const open = async () => { await page.evaluate(() => { LEStudioCutout.editor(); }); await page.waitForFunction(() => document.querySelectorAll('.cxe-model').length >= 3, null, { timeout: 30000 }); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.cxe-model')].map((b) => b.dataset.model + ':' + b.getAttribute('aria-disabled')).join(','));
  await open();
  const all = await rows();
  await page.waitForFunction(() => LEStudioCutoutEditor.state().done, null, { timeout: 40000 });
  await page.evaluate((id) => { __fail[id] = 'lost'; LEStudioCutoutEditor.set({ model: id }); }, BIG);
  await page.waitForSelector('.cxe-ask [data-act="again"]', { timeout: 40000 });
  h.assert.equal((await buttons(page, '.cxe-ask')).join(','), 'Try again,Use Quick,Cancel');
  h.assert.equal(await rows(), all);
  await page.evaluate(() => { window.__fail = {}; });
  await page.reload({ waitUntil: 'networkidle' });
  await h.need(page, ['cutout']); await photo(page);
  await open();
  h.assert.equal(await rows(), all, 'on a later visit too');
  await page.waitForFunction(() => LEStudioCutoutEditor.state().done, null, { timeout: 40000 });
  await page.evaluate((id) => { __fail[id] = 'lost'; LEStudioCutoutEditor.set({ model: id }); }, BIG);
  await page.waitForSelector('.cxe-ask [data-act="again"]', { timeout: 40000 });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/editor.png' });
  await page.evaluate(() => { window.__fail = {}; });
  await page.click('.cxe-ask [data-act="again"]');
  await page.waitForFunction((id) => !LEStudioCutoutEditor.state().busy && !LEStudioCutoutEditor.state().failed && LEStudioCutoutEditor.state().model === id, BIG, { timeout: 40000 });
};

cases['the background remover page: warning, every option, Try again'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/about/', 'phone');
  await block(page);
  await page.goto(base + '/background-remover/', { waitUntil: 'networkidle' });
  const give = () => page.evaluate(async () => { const b = await (await fetch('/assets/photos/collage/arch-01.jpg')).blob(); LERemoverPage.open(new File([b], 'a.jpg', { type: 'image/jpeg' })); });
  await give();
  await page.waitForFunction(() => LERemoverPage.state().mask, null, { timeout: 40000 });
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.tw-model input')].map((i) => i.value + ':' + i.disabled).join(','));
  const all = await rows();
  const pick = () => page.evaluate((id) => { document.querySelector('[data-tw-qual]').open = true; const i = document.querySelector('.tw-model input[value="' + id + '"]'); i.checked = true; i.dispatchEvent(new Event('change')); }, BIG);
  await page.evaluate((id) => { __fail[id] = 'memory'; }, BIG);
  await pick();
  await page.waitForFunction(() => [...document.querySelectorAll('.tw-ask:not([hidden]) button, .tw-err:not([hidden]) button')].length, null, { timeout: 40000 });
  if (await page.$('.tw-ask:not([hidden]) button')) await page.click('.tw-ask .btn-gold');
  await page.waitForSelector('.tw-err:not([hidden]) .tw-err-act', { timeout: 40000 });
  h.assert(/More detail ran out of memory on this photo\. Nothing was changed/.test(await page.textContent('.tw-err')), await page.textContent('.tw-err'));
  h.assert.equal((await buttons(page, '.tw-err')).join(','), 'Try again,Use Quick,Cancel');
  h.assert.equal(await rows(), all);
  h.assert(await page.evaluate(() => LERemoverPage.state().mask), 'the cut-out that was there is still there');
  if (process.env.SHOT) { await page.evaluate(() => document.querySelector('.tw-err').scrollIntoView({ block: 'center' })); await page.screenshot({ path: process.env.SHOT + '/remover-phone.png' }); }
  await page.evaluate(() => { window.__fail = {}; });
  await click(page, '.tw-err', 'Try again');
  await page.waitForFunction(() => /smaller size/.test(document.querySelector('.tw-err').textContent), null, { timeout: 40000 });
  h.assert(await h.noOverflow(page));
};

cases['Remove objects and Enhance: a Best that failed to start stays on, and is not swapped for Quick'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/about/', 'desktop');
  await page.evaluate(stub);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => ({ features: new Set(), limits: {} }) } });
    LE.modelFetch = { get: async () => ({ buf: new ArrayBuffer(8) }), hostName: () => 'x' };
  });
  await page.addScriptTag({ url: base + '/assets/js/le-inpaint.js' });
  const r = await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; cv.getContext('2d').fillRect(0, 0, 64, 64);
    const data = new Uint8ClampedArray(64 * 64); data.fill(255, 0, 200);
    __fail.lama = 'engine';
    let err = null;
    try { await LE.inpaint.fill({ canvas: cv, mask: { width: 64, height: 64, data }, tier: 'best' }); } catch (e) { err = e.code || e.message; }
    const s1 = (await LE.inpaint.status()).best;
    LE.inpaint._reset();
    const was = navigator.gpu; Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => null } });
    const s2 = (await LE.inpaint.status()).best;   /* the graphics card crashed: no adapter for a while */
    LE.inpaint._reset(); Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
    const s3 = (await LE.inpaint.status()).best;   /* a browser without WebGPU: proven, with the reason */
    return { err, s1, s2, s3, pick: LE.inpaint.pick({ best: s1 }, 'best').tier };
  });
  h.assert.equal(r.err, 'engine');
  h.assert(r.s1.state !== 'unsupported' && r.s1.failed && r.pick === 'best', JSON.stringify(r));
  h.assert(r.s2.state !== 'unsupported', 'a card that answered before is not missing: ' + JSON.stringify(r.s2));
  h.assert(r.s3.state === 'unsupported' && r.s3.why, JSON.stringify(r.s3));
};

module.exports = cases;

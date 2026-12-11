/* Object remover (Apps → Remove objects, assets/js/le-studio-eraser.js on the shared workspace le-studio-bench.js, engine le-inpaint.js).
 *  - Nothing is downloaded until the person presses Remove: opening the tool requests no model.
 *  - cmd 'eraseObjects' and ?tool=object-remover open the editor with a photo, or the Apps page and then the editor once a photo is added.
 *  - Every control has a text label, no em dash, the privacy line, no sideways scroll at desktop and phone size.
 *  - Painting, undo and redo, Remove only with something painted, only the painted area changes, Use photo is one undo step,
 *    closing with unsaved changes asks first.
 * Most cases replace LE.inpaint.fill with a stand-in (paints the masked pixels green) so no 28 MB model is needed. The last case
 * runs the real MI-GAN model when this copy has it (assets/models/inpaint/migan-512.onnx, git-ignored, or the file named by the
 * environment variable LE_MIGAN_MODEL) and says "skip" otherwise. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SITE_MODEL = path.join(ROOT, 'assets', 'models', 'inpaint', 'migan-512.onnx');
const MODEL_FILE = process.env.LE_MIGAN_MODEL && fs.existsSync(process.env.LE_MIGAN_MODEL) ? process.env.LE_MIGAN_MODEL : (fs.existsSync(SITE_MODEL) ? SITE_MODEL : '');
const MODEL_HOSTS = /huggingface\.co|agents\.justedit\.io|\/assets\/models\//;

/* Every request that goes to a model address, from now on. */
function watchModels(page) {
  const hits = [];
  page.context().on('request', (r) => { if (MODEL_HOSTS.test(r.url())) hits.push(r.url()); });
  page.modelHits = hits;
  return hits;
}
/* Models that the page asked for since it loaded (covers requests made before watchModels was attached). */
const loadedModels = (page) => page.evaluate((src) => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new RegExp(src).test(n)), MODEL_HOSTS.source);

/* A stand-in for the engine: the masked pixels become green, everything else is untouched. Returns what a real fill returns. */
async function mockEngine(page) {
  await page.evaluate(() => LE.modules.need('inpaintlib'));
  await page.evaluate(() => {
    window.__fills = 0;
    LE.inpaint.status = () => Promise.resolve({
      quick: { state: 'ready', why: '', downloadBytes: 0, modelBytes: 0, cached: true },
      best: { state: 'unsupported', why: 'This device has no graphics card the browser can use.', downloadBytes: 0, modelBytes: 0, cached: false }
    });
    LE.inpaint.fill = (o) => {
      window.__fills++;
      if (o.signal && o.signal.aborted) return Promise.reject(Object.assign(new Error('Cancelled'), { name: 'AbortError', code: 'cancelled' }));
      const cv = o.canvas, m = o.mask, W = cv.width, H = cv.height, x = cv.getContext('2d');
      const im = x.getImageData(0, 0, W, H), keep = x.getImageData(0, 0, W, H), d = im.data;
      let hit = 0;
      for (let y = 0; y < H; y++) for (let px = 0; px < W; px++) {
        if (m.data[Math.min(m.height - 1, (y * m.height / H) | 0) * m.width + Math.min(m.width - 1, (px * m.width / W) | 0)] > 127) { const i = (y * W + px) * 4; d[i] = 10; d[i + 1] = 200; d[i + 2] = 10; d[i + 3] = 255; hit++; }
      }
      if (!hit) return Promise.reject(Object.assign(new Error('Paint over something first.'), { code: 'empty' }));
      x.putImageData(im, 0, 0);
      return Promise.resolve({ tier: 'quick', note: '', ms: 1, undo: [{ x: 0, y: 0, before: keep }] });
    };
  });
}

/* The studio with one photo, selected, and the editor open. */
async function openEditor(browser, base, h, vp, opts) {
  opts = opts || {};
  const file = await h.makeJpeg(browser, base, 480, 360, 'inpaint-480x360.jpg');
  const page = await h.openPhotoDesign(browser, base, vp || 'desktop', file);
  watchModels(page);
  if (opts.mock !== false) await mockEngine(page);
  const id = (await h.layers(page))[0].id;
  await h.select(page, [id]);
  await page.evaluate(() => window.LEStudio.cmd('eraseObjects'));
  await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 20000 });
  await page.waitForFunction(() => window.LEStudioEraser.state().status, null, { timeout: 10000 });
  page.layerId = id;
  return page;
}
const state = (page) => page.evaluate(() => window.LEStudioEraser.state());
/* Pixels of the working copy against the photo in the design: how many differ, split near and far from a box. */
function diffAround(page, box) {
  return page.evaluate((b) => {
    const c = window.LEStudio, l = c.scene.layers()[0], orig = c.mem[l.src].canvas, work = window.LEStudioEraser.pixels();
    const W = orig.width, H = orig.height;
    const a = orig.getContext('2d').getImageData(0, 0, W, H).data, w = work.getContext('2d').getImageData(0, 0, W, H).data;
    let near = 0, far = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (a[i] === w[i] && a[i + 1] === w[i + 1] && a[i + 2] === w[i + 2] && a[i + 3] === w[i + 3]) continue;
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) near++; else far++;
    }
    return { near, far, W, H };
  }, box);
}

module.exports = {
  'opening the tool downloads nothing: no request to a model host before the person presses Remove': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop', { mock: false });
    await page.waitForTimeout(1500);   /* the object finder checks its cache by itself; that is not a download */
    h.assert.equal(page.modelHits.length, 0, 'requests after opening: ' + page.modelHits.join(' | '));
    h.assert.equal((await loadedModels(page)).length, 0, 'model requests since load: ' + (await loadedModels(page)).join(' | '));
    const st = await state(page);
    h.assert(st.status && st.status.quick && ['download', 'ready'].includes(st.status.quick.state), 'quick tier is described: ' + JSON.stringify(st.status && st.status.quick));
    /* The button already says the size. */
    const label = await page.textContent('[data-act="remove"]');
    h.assert(/Remove/.test(label), 'button: ' + label);
    if (st.status.quick.state === 'download') h.assert(/downloads \d/.test(label), 'the Remove button says what it will download: ' + label);
    /* Painting does not download either. */
    await page.evaluate(() => LEStudioEraser.stroke([[80, 80], [200, 80]]));
    await page.waitForTimeout(300);
    h.assert.equal(page.modelHits.length, 0, 'painting requested: ' + page.modelHits.join(' | '));
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'cmd eraseObjects opens the editor on the selected photo': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    const st = await state(page);
    h.assert(st.open && st.size[0] === 480 && st.size[1] === 360, 'opened at the photo size: ' + JSON.stringify(st.size));
    h.assert.equal(st.tool, 'brush');
    const r = await page.evaluate(() => { const b = document.querySelector('.bench'); return { dialog: b.getAttribute('role'), label: b.getAttribute('aria-label'), title: b.querySelector('.bench-title').textContent }; });
    h.assert.equal(r.dialog, 'dialog'); h.assert(/Remove objects/.test(r.label + r.title), JSON.stringify(r));
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'cmd eraseObjects with no photo opens the Apps page, then the editor by itself once a photo is added': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await page.evaluate(() => window.LEStudio.cmd('eraseObjects'));
    await page.waitForFunction(() => window.LEStudio.S.panel === 'apps' && (window.LEStudio.S.panelOpts || {}).app === 'erase', null, { timeout: 15000 });
    await page.waitForTimeout(400);
    h.assert(!(await page.evaluate(() => !!(window.LEStudioEraser && window.LEStudioEraser.state().open))), 'not open yet: there is no photo');
    const text = await page.evaluate(() => document.querySelector('#sx-panel-body').innerText);
    h.assert(/photo/i.test(text), 'the page asks for a photo: ' + text.slice(0, 160));
    await h.addPhoto(page, await h.makeJpeg(browser, base, 480, 360, 'inpaint-480x360.jpg'));
    await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 20000 });
    h.assert.equal((await state(page)).size.join('x'), '480x360');
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  '?tool=object-remover reaches the same place: the Apps page, then the editor after a photo is added': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=object-remover', 'desktop');
    page.setDefaultTimeout(12000);
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.panel === 'apps' && (window.LEStudio.S.panelOpts || {}).app === 'erase', null, { timeout: 20000 });
    h.assert(!(await page.evaluate(() => !!(window.LEStudioEraser && window.LEStudioEraser.state().open))), 'not open before a photo');
    await h.addPhoto(page, await h.makeJpeg(browser, base, 480, 360, 'inpaint-480x360.jpg'));
    await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 20000 });
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'the Apps page for a photo offers a labelled button that opens the editor': async ({ browser, base, h }) => {
    const file = await h.makeJpeg(browser, base, 480, 360, 'inpaint-480x360.jpg');
    const page = await h.openPhotoDesign(browser, base, 'desktop', file);
    const hits = watchModels(page);
    await h.select(page, [(await h.layers(page))[0].id]);
    await h.openPanel(page, 'apps', { app: 'erase' });
    const b = page.locator('#sx-panel-body [data-act="open-eraser"]');
    await b.waitFor();
    h.assert(/Choose what to remove/.test(await b.innerText()), 'button label');
    const text = await page.evaluate(() => document.querySelector('#sx-panel-body').innerText);
    h.assert(/never leaves your device/.test(text), 'privacy line on the page: ' + text);
    h.assert(!/—/.test(text), 'no em dash on the page');
    h.assert.equal(await page.evaluate(() => !!(window.LEStudioEraser && window.LEStudioEraser.state().open)), false, 'opening the page does not open the editor');
    await b.click();
    await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 20000 });
    h.assert.equal(hits.length, 0, 'no download from opening: ' + hits.join(' | '));
  },

  'every control has a visible text label, no em dash, the privacy line, no sideways scroll (desktop and phone)': async ({ browser, base, h }) => {
    for (const vp of ['desktop', 'phone']) {
      const page = await openEditor(browser, base, h, vp);
      const r = await page.evaluate(() => {
        const root = document.querySelector('.bench'), bad = [];
        root.querySelectorAll('button, [role=button], [role=radio]').forEach((b) => {
          const t = (b.innerText || b.textContent || '').trim();
          if (!t) bad.push('button without text: ' + b.outerHTML.slice(0, 120));
        });
        root.querySelectorAll('input').forEach((i) => {
          const l = i.id && root.querySelector('label[for="' + i.id + '"]');
          if (!l || !l.textContent.trim()) bad.push('input without a label: ' + i.outerHTML.slice(0, 120));
        });
        const attrs = [...root.querySelectorAll('[aria-label],[title],[placeholder]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.getAttribute('placeholder')].join(' ')).join(' ');
        const buttons = [...root.querySelectorAll('button')].map((b) => b.innerText.trim());
        return { bad, text: root.textContent + ' ' + attrs, buttons, scroll: [root, root.querySelector('.bench-side'), root.querySelector('.bench-top')].map((e) => e.scrollWidth - e.clientWidth), root: root.getBoundingClientRect().width, vw: window.innerWidth };
      });
      h.assert.equal(r.bad.length, 0, vp + ': ' + r.bad.join(' | '));
      h.assert(!/—/.test(r.text), vp + ': an em dash in the editor');
      h.assert(/never leaves your device/i.test(r.text), vp + ': the privacy line');
      for (const want of ['Close', 'Brush', 'Draw around', 'Box', 'Tap a thing', 'Rub out', 'Find text', 'Undo', 'Redo', 'Clear paint', 'Use photo', 'Download', 'Before and after'])
        h.assert(r.buttons.some((t) => t.includes(want)), vp + ': a button says "' + want + '": ' + r.buttons.join(' / '));
      h.assert(r.scroll.every((n) => n <= 1), vp + ': sideways overflow ' + r.scroll.join(','));
      h.assert(r.root <= r.vw + 1, vp + ': the editor is wider than the screen');
      h.assert(await h.noOverflow(page), vp + ': the page scrolls sideways');
      /* with something painted and a result there are more controls on screen: check again */
      await page.evaluate(() => LEStudioEraser.stroke([[80, 80], [200, 80]]));
      h.assert(await h.noOverflow(page), vp + ': after painting');
      await page.context().close();
    }
  },

  'painting shows in the state, undo and redo step through it, clear paint empties it': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    let st = await state(page);
    h.assert.equal(st.painted, 0); h.assert.equal(st.undo, 0);
    h.assert(await page.locator('[data-act="undo"]').isDisabled(), 'Undo is off with nothing done');
    await page.evaluate(() => LEStudioEraser.stroke([[80, 80], [200, 80], [200, 140]]));
    st = await state(page);
    h.assert(st.painted > 500, 'painted ' + st.painted);
    h.assert.equal(st.undo, 1); h.assert.equal(st.redo, 0);
    h.assert(!(await page.locator('[data-act="undo"]').isDisabled()), 'Undo is on');
    const painted = st.painted;
    await page.click('[data-act="undo"]');
    st = await state(page);
    h.assert.equal(st.painted, 0, 'undo took the paint away'); h.assert.equal(st.redo, 1);
    await page.click('[data-act="redo"]');
    st = await state(page);
    h.assert.equal(st.painted, painted, 'redo brought it back');
    await page.evaluate(() => LEStudioEraser.box(300, 200, 60, 40));
    st = await state(page);
    h.assert(st.painted > painted, 'a box adds to it');
    await page.click('[data-act="clear"]');
    st = await state(page);
    h.assert.equal(st.painted, 0, 'clear paint empties it');
    await page.keyboard.press('Control+z');
    h.assert((await state(page)).painted > painted, 'Ctrl+Z brings the paint back');
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'a real pointer drag on the photo paints it, and the keys pick tools': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    const v = await page.evaluate(() => LEBench.current().view());
    const box = await page.locator('.bench-stage').boundingBox();
    const at = (x, y) => [box.x + v.x + x * v.s, box.y + v.y + y * v.s];
    const [x0, y0] = at(100, 100), [x1, y1] = at(300, 160);
    await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up();
    const st = await state(page);
    h.assert(st.painted > 1000, 'the drag painted ' + st.painted);
    h.assert.equal(st.undo, 1, 'one drag is one step');
    await page.locator('.bench-stage').focus();
    await page.keyboard.press('m');
    h.assert.equal((await state(page)).tool, 'box', 'M picks Box');
    await page.keyboard.press('b');
    h.assert.equal((await state(page)).tool, 'brush', 'B picks Brush');
  },

  'Remove needs something painted; the Use and Download buttons need a removal': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    h.assert(await page.locator('.bench-acts [data-id=use]').isDisabled(), 'Use photo is off at first');
    h.assert(await page.locator('.bench-acts [data-id=download]').isDisabled(), 'Download is off at first');
    const r = await page.evaluate(() => LEStudioEraser.remove());
    h.assert.equal(r, null, 'nothing painted, nothing removed');
    h.assert.equal(await page.evaluate(() => window.__fills), 0, 'the engine was not called');
    h.assert.equal((await state(page)).removed, 0);
    const say = await page.textContent('.bench-status');
    h.assert(/Paint over something first/.test(say), 'it says why: ' + say);
    await page.click('[data-act="remove"]');
    h.assert.equal(await page.evaluate(() => window.__fills), 0, 'the button with nothing painted does nothing either');
    await page.evaluate(() => LEStudioEraser.stroke([[80, 80], [200, 80]]));
    h.assert(await page.locator('.bench-acts [data-id=use]').isDisabled(), 'painting alone does not allow Use photo');
    await page.click('[data-act="remove"]');
    await page.waitForFunction(() => !LEStudioEraser.state().busy && LEStudioEraser.state().removed === 1, null, { timeout: 15000 });
    h.assert.equal(await page.evaluate(() => window.__fills), 1);
    h.assert(!(await page.locator('.bench-acts [data-id=use]').isDisabled()), 'Use photo is on after a removal');
    const st = await state(page);
    h.assert.equal(st.painted, 0, 'the paint is used up'); h.assert.equal(st.undo, 1, 'one removal to undo');
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'only the painted area changes: pixels far from the mask are byte-identical to the photo': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    const mask = await state(page);
    await page.evaluate(() => LEStudioEraser.remove());
    h.assert.equal((await state(page)).removed, 1);
    /* the brush is 60 screen pixels wide: at most a few dozen photo pixels either side of the line */
    const d = await diffAround(page, { x0: 40, x1: 280, y0: 20, y1: 140 });
    h.assert(d.near > 500, 'the painted area changed: ' + d.near + ' pixels');
    h.assert.equal(d.far, 0, d.far + ' pixels far from the mask changed');
    h.assert(mask.painted > 0);
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'undo and redo of a removal put the pixels back and forth; Before and after shows both': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    await page.evaluate(() => LEStudioEraser.remove());
    const probe = () => page.evaluate(() => { const p = LEStudioEraser.pixels().getContext('2d').getImageData(160, 80, 1, 1).data; return [p[0], p[1], p[2]].join(','); });
    h.assert.equal(await probe(), '10,200,10', 'filled');
    await page.evaluate(() => LEStudioEraser.undo());
    h.assert(await probe() !== '10,200,10', 'undo put the photo back');
    h.assert.equal((await state(page)).removed, 0);
    await page.evaluate(() => LEStudioEraser.redo());
    h.assert.equal(await probe(), '10,200,10', 'redo filled it again');
    await page.click('[data-act="compare"]');
    h.assert.equal(await page.evaluate(() => LEBench.current().comparing()), true, 'before and after is on');
    await page.click('[data-act="compare"]');
    h.assert.equal(await page.evaluate(() => LEBench.current().comparing()), false);
  },

  'Stop during a fill leaves the photo as it was': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    await page.evaluate(() => {
      LE.inpaint.fill = (o) => new Promise((res, rej) => { window.__fills++; o.signal.addEventListener('abort', () => rej(Object.assign(new Error('Cancelled'), { name: 'AbortError', code: 'cancelled' }))); });
    });
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    page.evaluate(() => LEStudioEraser.remove());
    await page.waitForSelector('.bench-busy:not([hidden]) [data-act="stop"]');
    h.assert((await state(page)).busy, 'busy');
    await page.click('.bench-busy [data-act="stop"]');
    await page.waitForFunction(() => !LEStudioEraser.state().busy, null, { timeout: 10000 });
    const st = await state(page);
    h.assert.equal(st.removed, 0); h.assert(st.painted > 0, 'the paint is still there to try again');
    h.assert(/Stopped/.test(await page.textContent('.bench-status')), 'it says so');
    const d = await diffAround(page, { x0: 0, x1: 0, y0: 0, y1: 0 });
    h.assert.equal(d.near + d.far, 0, 'no pixel changed');
  },

  'Use photo patches the layer, is one undo step, and Undo brings the original back': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    const before = await page.evaluate(() => { const l = LEStudio.scene.layers()[0]; return { src: l.src, n: LEStudio.scene.layers().length, w: l.w, h: l.h }; });
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    await page.click('[data-act="remove"]');
    await page.waitForFunction(() => LEStudioEraser.state().removed === 1 && !LEStudioEraser.state().busy, null, { timeout: 15000 });
    await page.click('.bench-acts [data-id=use]');
    await page.waitForFunction(() => !LEStudioEraser.state().open, null, { timeout: 30000 });
    const after = await page.evaluate(() => { const l = LEStudio.scene.layers()[0]; return { src: l.src, n: LEStudio.scene.layers().length, w: l.w, h: l.h }; });
    h.assert(after.src !== before.src, 'the layer has new pixels');
    h.assert.equal(after.n, before.n); h.assert.equal(after.w, before.w); h.assert.equal(after.h, before.h);
    await page.waitForFunction(() => { const m = LEStudio.mem[LEStudio.scene.layers()[0].src]; return m && m.canvas; }, null, { timeout: 15000 });
    const px = await page.evaluate(() => { const l = LEStudio.scene.layers()[0], c = LEStudio.mem[l.src].canvas, p = c.getContext('2d').getImageData(160, 80, 1, 1).data; return [c.width, c.height, p[0], p[1], p[2]]; });
    h.assert.equal(px.join(','), '480,360,10,200,10', 'the new photo has the filled area at the full size');
    h.assert(/Your photo was updated/.test(await page.evaluate(() => document.body.innerText)), 'a toast says so');
    await page.evaluate(() => LEStudio.cmd('undo'));
    await page.waitForFunction((s) => LEStudio.scene.layers()[0].src === s, before.src, { timeout: 10000 });
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), before.n, 'one undo is enough: the original is back');
    h.assert.noErrors(page, [/Failed to load resource/]);
  },

  'closing with unsaved changes asks first; Keep editing stays, Discard changes leaves the design as it was': async ({ browser, base, h }) => {
    const page = await openEditor(browser, base, h, 'desktop');
    const src = await page.evaluate(() => LEStudio.scene.layers()[0].src);
    /* nothing done: closes at once */
    await page.click('.bench-top [data-act="cancel"]');
    await page.waitForFunction(() => !LEStudioEraser.state().open, null, { timeout: 5000 });
    await page.evaluate(() => LEStudio.cmd('eraseObjects'));
    await page.waitForFunction(() => LEStudioEraser.state().open, null, { timeout: 15000 });
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    await page.click('.bench-top [data-act="cancel"]');
    const ask = page.locator('.bench-ask');
    await ask.waitFor({ state: 'visible' });
    h.assert(/Close without using your changes\?/.test(await ask.innerText()), 'the question: ' + await ask.innerText());
    h.assert((await state(page)).open, 'still open while it asks');
    await page.click('.bench-ask [data-id="keep"]');
    h.assert((await state(page)).open, 'Keep editing keeps it open');
    h.assert((await state(page)).painted > 0, 'and the paint is there');
    await page.click('.bench-top [data-act="cancel"]');
    await page.click('.bench-ask [data-id="discard"]');
    await page.waitForFunction(() => !LEStudioEraser.state().open, null, { timeout: 5000 });
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers()[0].src), src, 'the design is as it was');
    h.assert.equal(await page.evaluate(() => document.querySelectorAll('.bench').length), 0, 'the editor is gone');
  },

  'the real model (when this copy has it): only the painted area changes, and nothing is asked for before Remove': async ({ browser, base, h }) => {
    if (!MODEL_FILE) return console.log('       skip: no MI-GAN model (assets/models/inpaint/migan-512.onnx or LE_MIGAN_MODEL)');
    const file = await h.makeJpeg(browser, base, 480, 360, 'inpaint-480x360.jpg');
    const page = await h.openPhotoDesign(browser, base, 'desktop', file);
    const seen = { hf: 0, site: 0 };
    await page.context().route('https://huggingface.co/**', (r) => { seen.hf++; r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MODEL_FILE), headers: { 'access-control-allow-origin': '*' } }); });
    await page.context().route('https://agents.justedit.io/**', (r) => { seen.site++; r.fulfill({ status: 404, body: 'no' }); });
    await page.context().route('**/assets/models/inpaint/**', (r) => { seen.site++; r.fulfill({ status: 404, contentType: 'text/html', body: 'no' }); });
    await h.select(page, [(await h.layers(page))[0].id]);
    await page.evaluate(() => LEStudio.cmd('eraseObjects'));
    await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open && window.LEStudioEraser.state().status, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    h.assert.equal(seen.hf + seen.site, 0, 'nothing requested before Remove');
    await page.evaluate(() => LEStudioEraser.stroke([[100, 80], [220, 80]]));
    h.assert.equal(seen.hf + seen.site, 0, 'nor after painting');
    await page.click('[data-act="remove"]');
    await page.waitForFunction(() => !LEStudioEraser.state().busy && (LEStudioEraser.state().removed === 1 || /could not|stopped|failed/i.test(document.querySelector('.bench-status').textContent)), null, { timeout: 150000 });
    const st = await state(page);
    h.assert.equal(st.removed, 1, 'removed: ' + (await page.textContent('.bench-status')));
    h.assert.equal(st.ran, 'quick');
    h.assert.equal(seen.hf, 1, 'downloaded once, from Hugging Face');
    const d = await diffAround(page, { x0: 20, x1: 300, y0: 10, y1: 160 });
    h.assert(d.near > 300, 'the painted area changed: ' + d.near);
    h.assert.equal(d.far, 0, d.far + ' pixels far from the mask changed');
    h.assert.noErrors(page, [/Failed to load resource/]);
  }
};

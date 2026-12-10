'use strict';
/* Work handed to the studio by a tool page (the "handoff" record in IndexedDB "localeditor" / "kv", read once by boot() in
   le-studio.js): a cut-out made on the background remover page (meta.cutout, applied by le-studio-cutout.js) and a gradient
   made on the gradient maker page (meta.kind 'gradient', a new design). The record is written here the way a page writes it. */
const cases = {};

/* A same-origin page with no studio on it, to write the record from; then the studio in the same tab. */
async function seedPage(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/404.html', viewport || 'desktop');
  return page;
}
async function toStudio(page, base, query) {
  page.errors.length = 0;
  await page.goto(base + '/studio/' + query, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 20000 });
}
/* o: { w, h, mask: 'circle' | 'text' | 'tall' | 'empty' | 'string' | 'opaque', model, feather, backdrop, type } */
function putCutout(page, o) {
  return page.evaluate(async (o) => {
    const W = o.w || 600, H = o.h || 400;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#2a7'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#e52'; x.fillRect(W / 4, H / 4, W / 2, H / 2);
    const photo = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    const png = (cv) => new Promise((r) => cv.toBlob(r, 'image/png'));
    /* The mask is a quarter of the photo's size: the studio scales it to the photo. */
    const m = document.createElement('canvas'); m.width = Math.round(W / 4); m.height = Math.round(H / 4);
    const mx = m.getContext('2d');
    let mask;
    if (o.mask === 'text') mask = new Blob(['this is not a picture'], { type: 'image/png' });
    else if (o.mask === 'string') mask = 'data:image/png;base64,AAAA';
    else if (o.mask === 'empty') mask = await png(m);
    else if (o.mask === 'tall') { m.width = 40; m.height = 160; mx.fillStyle = '#fff'; mx.fillRect(0, 0, 40, 160); mask = await png(m); }
    else if (o.mask === 'opaque') {   /* a black and white picture with no transparency: white is kept */
      mx.fillStyle = '#000'; mx.fillRect(0, 0, m.width, m.height);
      mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(m.width / 2, m.height / 2, m.height * 0.35, 0, 7); mx.fill();
      mask = await png(m);
    } else { mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(m.width / 2, m.height / 2, m.height * 0.35, 0, 7); mx.fill(); mask = await png(m); }
    const cut = { mask: mask, model: o.model === undefined ? 'u2netp' : o.model, feather: o.feather === undefined ? 0 : o.feather, backdrop: o.backdrop === undefined ? { kind: 'transparent' } : o.backdrop };
    const rec = { blob: photo, meta: { name: 'photo.jpg', from: 'remover-page', cutout: cut }, at: Date.now() };
    await new Promise((res, rej) => {
      const req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = () => rej(req.error);
      req.onsuccess = () => { const db = req.result, tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(rec, 'handoff'); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
    });
    localStorage.setItem('le-handoff-at', String(Date.now()));
  }, o || {});
}
function putRecord(page, rec) {
  return page.evaluate(async (rec) => {
    await new Promise((res, rej) => {
      const req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = () => rej(req.error);
      req.onsuccess = () => { const db = req.result, tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(Object.assign({ at: Date.now() }, rec), 'handoff'); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
    });
    localStorage.setItem('le-handoff-at', String(Date.now()));
  }, rec);
}
const photoLayer = (page) => page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image' && x.name !== 'Cut-out backdrop'));
/* The hand-off has been dealt with (applied or dropped) and the panel has drawn its result. */
async function settled(page) {
  await page.waitForFunction(() => window.LEStudioCutout && !LEStudio.S.handoffCutout && LEStudio.S.panel === 'cutout' &&
    !document.querySelector('.sxc-handoff') && document.querySelector('.sxc-donehead, .sxc-go'), null, { timeout: 20000 });
}
function alphaAt(page) {
  return page.evaluate(async () => {
    const l = LEStudio.scene.layers().find((x) => x.type === 'image' && x.name !== 'Cut-out backdrop');
    const c = await LEStudio.scene.exportLayer(l.id, 1);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
    const a = (x, y) => d[(Math.round(y) * W + Math.round(x)) * 4 + 3];
    return { W, H, corners: [a(3, 3), a(W - 4, 3), a(3, H - 4), a(W - 4, H - 4)], centre: a(W / 2, H / 2), inside: a(W / 2 + H * 0.25, H / 2), outside: a(W / 2 + H * 0.45, H / 2) };
  });
}
/* The done state's "run again" row asks whether the larger models are on this copy (HEAD); a checkout without them answers 404. */
const OK_ERRORS = [/status of 404/];

for (const vp of ['desktop', 'phone']) {
  cases['a cut-out from the remover page opens applied, with its mask as an asset and the panel in its done state (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await seedPage(browser, base, h, vp);
    await putCutout(page, { mask: 'circle' });
    await toStudio(page, base, '?tool=cutout');
    await settled(page);
    const l = await photoLayer(page);
    h.assert(l && l.cutout && l.cutout.asset && l.cutout.enabled === true, 'cutout field: ' + JSON.stringify(l && l.cutout));
    h.assert.equal(l.cutout.model, 'u2netp');
    h.assert.equal(l.cutout.feather, 0);
    h.assert.equal(l.cutout.refine, 'guided');
    h.assert.equal(l.w, 600); h.assert.equal(l.h, 400);
    const asset = await page.evaluate((id) => {
      const m = LEStudio.S.project.assets[id], mem = LEStudio.mem[id];
      return { meta: m && { name: m.name, type: m.type, w: m.width, h: m.height }, canvas: mem && mem.canvas ? [mem.canvas.width, mem.canvas.height] : null, isMask: LEStudioCutout.isMask(m) };
    }, l.cutout.asset);
    h.assert(asset.meta && asset.isMask && asset.meta.type === 'image/png', 'mask asset: ' + JSON.stringify(asset));
    h.assert.equal(asset.canvas.join('x'), '150x100');
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), 1, 'only the photo');
    /* Scaled to the photo: transparent outside the circle, solid inside. */
    const a = await alphaAt(page);
    h.assert.equal(a.W + 'x' + a.H, '600x400');
    h.assert(a.corners.every((v) => v === 0) && a.outside === 0, 'outside is not transparent: ' + JSON.stringify(a));
    h.assert(a.centre === 255 && a.inside === 255, 'inside is not solid: ' + JSON.stringify(a));
    /* The panel: done state with its tools; the model is not asked for, and nothing is running. */
    h.assert.equal(await page.evaluate(() => LEStudio.S.panel), 'cutout');
    h.assert(await page.$('.sxc-donehead'), 'done state');
    h.assert(await page.$('.sxc-refine') && await page.$('.sxc-precise') && await page.$('.sxc-put'), 'touch-up tools and backdrops');
    h.assert(!(await page.$('.sxc-go')), 'the start state is still there');
    h.assert.equal(await page.evaluate(() => LEStudioCutout.state().running), false);
    const urls = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
    h.assert(!urls.some((u) => /\.onnx(\?|$)/.test(u) && !/\/models\/pro\//.test(u)), 'a model was downloaded');
    /* The record is used once. */
    h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null);
    /* One undo step back to the photo as it was; the photo itself was never changed. */
    h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), 1, 'undo steps');
    await page.evaluate(() => LEStudio.scene.undo());
    const back = await photoLayer(page);
    h.assert(back && !back.cutout && back.src === l.src, 'undo did not bring the photo back');
    await page.evaluate(() => LEStudio.scene.redo());
    h.assert((await photoLayer(page)).cutout.asset === l.cutout.asset, 'redo');
    /* The brush works on that mask: its working copy is the mask's size. */
    if (vp === 'desktop') {
      h.assert.equal(await page.evaluate(() => LEStudioCutout.refine()), true, 'brush did not start');
      h.assert(await page.evaluate(() => !!LEStudioCutout.state().brush), 'brush state');
      await page.evaluate(() => LEStudioCutout.brush.cancel());
      h.assert((await photoLayer(page)).cutout.asset === l.cutout.asset, 'cancel keeps the mask');
    }
    h.assert.noErrors(page, OK_ERRORS);
  };
}

cases['a cut-out with a colour backdrop and a soft edge: backdrop layer behind the photo, feather in document units, one undo step'] = async ({ browser, base, h }) => {
  const page = await seedPage(browser, base, h);
  await putCutout(page, { mask: 'circle', feather: 12, model: 'manual', backdrop: { kind: 'color', color: '#3366cc' } });
  await toStudio(page, base, '?tool=cutout');
  await settled(page);
  const l = await photoLayer(page);
  h.assert(l.cutout && l.cutout.enabled, 'no cut-out');
  h.assert.equal(l.cutout.model, 'manual');
  h.assert(Math.abs(l.cutout.feather - 12 * 600 / 1080) < 0.01, 'feather ' + l.cutout.feather);
  const layers = await page.evaluate(() => LEStudio.scene.layers().map((x) => ({ id: x.id, type: x.type, name: x.name, fill: x.fill, x: x.x, y: x.y, w: x.w, h: x.h })));
  h.assert.equal(layers.length, 2);
  h.assert(layers[0].name === 'Cut-out backdrop' && layers[0].type === 'shape' && layers[1].id === l.id, 'backdrop is not behind the photo: ' + JSON.stringify(layers));
  h.assert.equal(String(layers[0].fill.color).toUpperCase(), '#3366CC');
  h.assert.equal([layers[0].x, layers[0].y, layers[0].w, layers[0].h].join(), '0,0,600,400');
  /* The panel shows Colour as the chosen backdrop, and the slider shows 12. */
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sxc-put .sx-chip')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent).join()), 'Colour');
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), 1, 'undo steps');
  await page.evaluate(() => LEStudio.scene.undo());
  h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), 1);
  h.assert(!(await photoLayer(page)).cutout, 'undo left the cut-out');
  h.assert.noErrors(page, OK_ERRORS);
};

cases['a cut-out with a blurred backdrop, a mask with no transparency (white kept) and an out-of-range feather'] = async ({ browser, base, h }) => {
  const page = await seedPage(browser, base, h);
  await putCutout(page, { mask: 'opaque', feather: 999, model: 'no such model!', backdrop: { kind: 'blur', color: 'javascript:1' } });
  await toStudio(page, base, '?tool=remove-background');
  await settled(page);
  const l = await photoLayer(page);
  h.assert(l.cutout && l.cutout.enabled, 'no cut-out');
  h.assert.equal(l.cutout.model, 'manual', 'an unknown model name is not kept');
  h.assert(Math.abs(l.cutout.feather - 30 * 600 / 1080) < 0.01, 'feather is clamped to 30: ' + l.cutout.feather);
  const layers = await page.evaluate(() => LEStudio.scene.layers().map((x) => ({ type: x.type, name: x.name, src: x.src, blur: x.adjust && x.adjust.blur })));
  h.assert(layers.length === 2 && layers[0].name === 'Cut-out backdrop' && layers[0].type === 'image' && layers[0].src === l.src && layers[0].blur > 0, 'blurred backdrop: ' + JSON.stringify(layers));
  await page.evaluate(() => LEStudio.scene.update(LEStudio.scene.layers().find((x) => x.cutout).id, { cutout: { feather: 0 } }));
  const a = await alphaAt(page);
  h.assert(a.corners.every((v) => v < 8) && a.centre > 247, 'white is kept, black is removed: ' + JSON.stringify(a));
  h.assert.noErrors(page, OK_ERRORS);
};

const BAD = {
  'a mask that is not a picture, with a bad colour': { mask: 'text', backdrop: { kind: 'color', color: 'red;background:url(x)' } },
  'a mask of other proportions than the photo': { mask: 'tall' },
  'a mask that keeps nothing': { mask: 'empty' },
  'a mask that is not a Blob': { mask: 'string', feather: 'lots', backdrop: 'blue' }
};
Object.keys(BAD).forEach((name) => {
  cases['an unusable cut-out record opens the photo alone, quietly: ' + name] = async ({ browser, base, h }) => {
    const page = await seedPage(browser, base, h);
    await putCutout(page, BAD[name]);
    await toStudio(page, base, '?tool=cutout');
    await settled(page);
    const layers = await page.evaluate(() => LEStudio.scene.layers());
    h.assert.equal(layers.length, 1);
    h.assert(layers[0].type === 'image' && !layers[0].cutout && layers[0].w === 600, 'photo: ' + JSON.stringify(layers[0]));
    h.assert(await page.$('.sxc-go'), 'the panel should offer Remove background');
    h.assert(!(await page.$('.sxc-donehead')), 'done state without a cut-out');
    h.assert.equal(await page.evaluate(() => Object.keys(LEStudio.S.project.assets).length), 1, 'a mask was stored');
    h.assert.equal(await page.evaluate(() => LEStudio.scene.canUndo()), false);
    h.assert(!(await page.$('.toast.is-error, .sx-toast.is-error')), 'an error toast');
    h.assert.noErrors(page);
  };
});

cases['a bad backdrop colour drops the backdrop only; the cut-out is kept'] = async ({ browser, base, h }) => {
  const page = await seedPage(browser, base, h);
  await putCutout(page, { mask: 'circle', backdrop: { kind: 'color', color: '#12345' } });
  await toStudio(page, base, '?tool=cutout');
  await settled(page);
  const layers = await page.evaluate(() => LEStudio.scene.layers());
  h.assert.equal(layers.length, 1);
  h.assert(layers[0].cutout && layers[0].cutout.enabled, 'cut-out missing');
  h.assert.noErrors(page, OK_ERRORS);
};

cases['a cut-out record is applied without ?tool=cutout too (the module is fetched for it)'] = async ({ browser, base, h }) => {
  const page = await seedPage(browser, base, h);
  await putCutout(page, { mask: 'circle' });
  await toStudio(page, base, '');
  await page.waitForFunction(() => LEStudio.scene.layers().some((x) => x.cutout), null, { timeout: 20000 });
  h.assert.equal(await page.evaluate(() => LEStudio.S.handoffCutout || null), null);
  h.assert.noErrors(page, OK_ERRORS);
};

/* ---------- the gradient maker page ---------- */
const SPEC = { kind: 'rich', type: 'mesh', colors: ['#FF4D6D', '#7457F0', '#2F6BFF', '#FFD43B'], angle: 30, spread: 0.6, soft: 0.7, grain: 0.1, scale: 1.2, seed: 4242, name: 'Sunset <b>mesh</b>', onload: 'alert(1)', points: [{ x: 0.2, y: 0.3, color: '#FF4D6D' }, { x: 0.8, y: 0.7, color: 'url(javascript:1)' }] };

cases['a gradient from the gradient maker page opens as a new design of its size; the last design is not touched'] = async ({ browser, base, h }) => {
  /* A design from an earlier visit. */
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const old = await page.evaluate(async () => {
    LEStudio.newDesign(500, 700, 'Keep me');
    LEStudio.scene.add({ type: 'shape', shape: 'rect', x: 10, y: 10, w: 100, h: 100, fill: { type: 'solid', color: '#112233' } });
    await LEStudio.saveNow();
    return { id: LEStudio.S.project.id, last: localStorage.getItem('le-studio-last'), doc: JSON.stringify(LEStudio.scene.toJSON()) };
  });
  h.assert.equal(old.last, old.id);
  await putRecord(page, { blob: null, meta: { kind: 'gradient', name: 'Gradient', spec: SPEC, w: 1600, h: 900 } });
  await toStudio(page, base, '?tool=gradient-maker');
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.panel === 'background', null, { timeout: 20000 });
  const got = await page.evaluate((spec) => ({
    id: LEStudio.S.project.id, name: LEStudio.S.project.name, doc: LEStudio.scene.toJSON(), want: LE.Scene.richOf(spec), full: !!LE.grad,
    panel: LEStudio.S.panel, opts: LEStudio.S.panelOpts || {}, undo: LEStudio.scene.canUndo(), pages: LEStudio.S.project.pages.length
  }), SPEC);
  h.assert(got.id !== old.id, 'the last design was reused');
  h.assert.equal(got.name, 'Gradient');
  h.assert.equal(got.doc.width + 'x' + got.doc.height, '1600x900');
  h.assert.equal(got.doc.layers.length, 0);
  h.assert(got.full, 'the full gradient check (le-gradients.js) should be loaded');
  const bg = got.doc.background;
  h.assert.equal(JSON.stringify(bg.spec), JSON.stringify(got.want), 'background spec');
  h.assert(bg.type === 'gradient' && bg.kind === 'linear' && bg.angle === 30 && bg.color === '#FF4D6D' && bg.colors.join() === SPEC.colors.join(), 'background: ' + JSON.stringify(bg));
  h.assert(!/onload|javascript|<b>/.test(JSON.stringify(bg)), 'unchecked text reached the document: ' + JSON.stringify(bg));
  h.assert.equal(got.panel, 'background');
  h.assert.equal(got.opts.tab, 'gradients');
  h.assert.equal(got.opts.edit, true);
  h.assert.equal(got.undo, false, 'a new design starts with nothing to undo');
  await page.waitForSelector('#sx-panel .sxg-tile, #sx-panel .sxg-ed, #sx-panel [class*="sxg-"]', { timeout: 15000 });
  /* Saved as its own design; the earlier one is exactly as it was. */
  const saved = await h.waitForAsync(page, async (ids) => {
    const list = await LE.project.list();
    if (!list.some((p) => p.id === ids.now)) return null;
    const p = await LE.project.open(ids.old);
    return { n: list.length, old: JSON.stringify(p.pages[0]), name: p.name };
  }, { now: got.id, old: old.id });
  h.assert.equal(saved.n, 2);
  h.assert.equal(saved.name, 'Keep me');
  const was = JSON.parse(old.doc), is = JSON.parse(saved.old);
  h.assert(is.width === 500 && is.height === 700 && is.layers.length === 1 && is.layers[0].fill.color === was.layers[0].fill.color && is.background.type === 'color', 'the last design changed: ' + saved.old);
  h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null);
  h.assert.noErrors(page);
};

cases['a gradient record: sizes out of range fall back to 1080, and it works on a phone'] = async ({ browser, base, h }) => {
  const page = await seedPage(browser, base, h, 'phone');
  await putRecord(page, { blob: null, meta: { kind: 'gradient', name: '<img src=x onerror=alert(1)>', spec: { colors: ['#111111', '#EEEEEE'], type: 'linear', angle: 90 }, w: 99999, h: 'wide' } });
  await toStudio(page, base, '?tool=gradient-maker');
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.panel === 'background', null, { timeout: 20000 });
  const got = await page.evaluate(() => ({ doc: LEStudio.scene.toJSON(), name: LEStudio.S.project.name }));
  h.assert.equal(got.doc.width + 'x' + got.doc.height, '1080x1080');
  h.assert(got.doc.background.spec && got.doc.background.spec.kind === 'rich' && got.doc.background.spec.type === 'linear', JSON.stringify(got.doc.background));
  h.assert(!/[<>]/.test(got.name), 'name: ' + got.name);
  h.assert.noErrors(page);
};

cases['an unusable gradient record starts the studio as usual, quietly'] = async ({ browser, base, h }) => {
  for (const spec of [{ colors: ['nope'] }, 'linear-gradient(red, blue)', null]) {
    const page = await seedPage(browser, base, h);
    await putRecord(page, { blob: null, meta: { kind: 'gradient', spec: spec, w: 800, h: 800 } });
    await toStudio(page, base, '?tool=gradient-maker');
    await page.waitForFunction(() => LEStudio.S.panel === 'background', null, { timeout: 20000 });
    h.assert.equal(await page.evaluate(() => !!LEStudio.S.project), false, 'a design was made from ' + JSON.stringify(spec));
    h.assert.equal(await page.evaluate(() => (LEStudio.S.panelOpts || {}).tab), 'gradients');
    h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null);
    h.assert.noErrors(page);
    await page.context().close();
  }
};

for (const tool of ['gradient', 'gradients', 'gradient-maker']) {
  cases['/studio/?tool=' + tool + ' opens Background on the Gradients tab'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=' + tool, 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel, null, { timeout: 15000 });
    const got = await page.evaluate(() => ({ panel: LEStudio.S.panel, opts: LEStudio.S.panelOpts || {} }));
    h.assert.equal(got.panel, 'background');
    h.assert.equal(got.opts.tab, 'gradients');
    h.assert.equal(!!got.opts.edit, tool === 'gradient-maker');
    h.assert.noErrors(page);
  };
}

module.exports = cases;

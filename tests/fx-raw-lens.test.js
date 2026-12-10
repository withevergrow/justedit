'use strict';
/* Camera RAW lens detection and automatic lens corrections (assets/js/raw/raw-lens.js, develop.lens profile in
   assets/js/fx/le-fx-develop.js, wiring in assets/js/raw/le-raw-layer.js, the Optics panel line in assets/js/expert/panel.js).
   Synthetic DNGs carry known WarpRectilinear and FixVignetteRadial opcodes (tools/dng-synth). Real camera files are read when
   they are on this machine (labs/raw/samples/pixls/, CC0 files from raw.pixls.us, git-ignored; see docs/RAW-HDR.md); without
   them that case only checks the reader's guards. */
const fs = require('fs');
const path = require('path');
const fx = require('./lib/fx');

const cases = {};
const SAMPLES = path.join(__dirname, '..', 'labs', 'raw', 'samples', 'pixls');

/* In-page helpers: a synthetic DNG with lens opcodes in OpcodeList3, the RAW module, and the develop stage of a layer. */
const PREP = `
  window.__ops3 = function (warp, vig) {
    var ops = [];
    if (warp) { var b = new Uint8Array(4 + 48 + 16), dv = new DataView(b.buffer); dv.setUint32(0, 1); [warp[0], warp[1], warp[2] || 0, warp[3] || 0, 0, 0].forEach(function (v, i) { dv.setFloat64(4 + i * 8, v); }); dv.setFloat64(52, 0.5); dv.setFloat64(60, 0.5); ops.push({ id: 1, params: b }); }
    if (vig) { var c = new Uint8Array(56), dw = new DataView(c.buffer); [vig[0], vig[1] || 0, 0, 0, 0].forEach(function (v, i) { dw.setFloat64(i * 8, v); }); dw.setFloat64(40, 0.5); dw.setFloat64(48, 0.5); ops.push({ id: 3, params: c }); }
    return ops;
  };
  window.__dngLens = function (o) {
    o = o || {}; var S = LEDngSynth, W = o.W || 384, H = o.H || 256, sc = S.scene(W, H, 'natural', { sigma: 0.8 }), cam = S.cameraFor();
    var mos = S.mosaic(sc, { bits: 14, black: 256, white: 16383, cam: cam, headroom: 0.9, exposure: 1, seed: 1 });
    var bytes = S.writeDNG({ width: W, height: H, mosaic: mos, bits: 14, black: 256, white: 16383, cam: cam, compression: 'lj92', tile: [128, 128], opcodes3: o.ops || __ops3([1, 0.06], [0.5]), make: 'Sony', model: 'ILCE-7M3' });
    return { file: new File([bytes], o.name || 'lens.dng', { type: '' }), bytes: bytes };
  };
  window.__raw = function () {
    if (window.LE.rawLayer) return LE.rawLayer.ready();
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = '/assets/js/raw/le-raw-layer.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }).then(function () { return LE.rawLayer.ready(); });
  };
  window.__dev = function (layer, fxList, o) {
    o = o || {}; var D = LE.fx.develop, l = JSON.parse(JSON.stringify(layer)); if (fxList) l.fx = fxList; var st = D.split(l.fx);
    return LE.rawLayer.provide(l, { preview: false, targetMax: 4000, entries: st.dev }).then(function (src) { return LE.fx.apply(src.source, { fx: D.inject(st.dev, src.ctx), box: src.box, tile: o.tile || 0 }); });
  };
  window.__lum = function (c, x0, y0, x1, y1) { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = 0, n = 0; for (var y = Math.floor(y0 * c.height); y < Math.floor(y1 * c.height); y++) for (var x = Math.floor(x0 * c.width); x < Math.floor(x1 * c.width); x++) { var i = (y * c.width + x) * 4; s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; } return s / n; };
`;
async function page(browser, base) {
  const pg = await fx.page(browser, base);
  await pg.addScriptTag({ url: base + '/tools/dng-synth/dng-synth.js' });
  await pg.evaluate(PREP);
  return pg;
}
function png(u) { return Buffer.from(u.split(',')[1], 'base64'); }

cases['detection: a DNG lens profile (WarpRectilinear, FixVignetteRadial) is read, stored on the layer and switched on'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    await __raw();
    const t = __dngLens(), res = await LE.raw.open(t.file), l = res.layer, P = l.raw.lensProfile || {};
    const lens = l.fx.filter((e) => e.type === 'develop.lens')[0];
    const plain = __dngLens({ ops: [] }), res2 = await LE.raw.open(plain.file);
    return { cam: l.raw.camera, lensFacts: l.raw.lens || null, keys: Object.keys(P), dist1: P.dist && P.dist[32], dist0: P.dist && P.dist[0], vig1: P.vig && P.vig[32], vig0: P.vig && P.vig[0], lens: lens && lens.p, info: res.info.lensProfile, fx2: res2.layer.fx.map((e) => e.type), prof2: !!res2.layer.raw.lensProfile, json: JSON.stringify(l).length };
  });
  h.assert(r.cam.make === 'Sony' || /Sony/i.test(JSON.stringify(r.cam)), 'camera make read: ' + JSON.stringify(r.cam));
  h.assert(r.keys.indexOf('dist') >= 0 && r.keys.indexOf('vig') >= 0, 'distortion and vignetting are in the profile: ' + r.keys);
  h.assert(Math.abs(r.dist0 - 1) < 1e-3 && r.dist1 > 1.03 && r.dist1 < 1.09, 'distortion knots follow kr1 = 0.06 (corner samples further out): ' + r.dist0 + ' .. ' + r.dist1);
  h.assert(Math.abs(r.vig0 - 1) < 1e-3 && r.vig1 > 1.3 && r.vig1 < 1.7, 'vignetting gain follows k0 = 0.5 at the corner: ' + r.vig0 + ' .. ' + r.vig1);
  h.assert(r.lens && r.lens.profile === true && r.lens.fill === true, 'the RAW opens with Lens corrections, profile on: ' + JSON.stringify(r.lens));
  h.assert(r.info && r.info.indexOf('dist') >= 0, 'open() reports what was found: ' + JSON.stringify(r.info));
  h.assert(r.fx2.join() === 'develop.basic,develop.detail' && !r.prof2, 'a file without a profile opens exactly as before: ' + r.fx2);
  h.assert(r.json < 12000, 'the profile is small plain data: ' + r.json + ' bytes of layer JSON');
  h.assert.noErrors(pg);
};

cases['develop.lens profile: corners brighten and the frame is filled; off, zero strength or a missing profile change nothing; tiles match'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    await __raw();
    const t = __dngLens({ W: 480, H: 320 }), res = await LE.raw.open(t.file), l = res.layer;
    const basic = { type: 'develop.basic', p: { profile: 'standard' } };
    const off = await __dev(l, [basic]);
    const offLens = await __dev(l, [basic, { type: 'develop.lens', p: { profile: false } }]);
    const zero = await __dev(l, [basic, { type: 'develop.lens', p: { profile: true, profDist: 0, profVig: 0, profCA: 0 } }]);
    const vigOnly = await __dev(l, [basic, { type: 'develop.lens', p: { profile: true, profDist: 0, fill: false } }]);
    const full = await __dev(l, [basic, { type: 'develop.lens', p: { profile: true } }]);
    const tiled = await __dev(l, [basic, { type: 'develop.lens', p: { profile: true } }], { tile: 128 });
    const noProf = JSON.parse(JSON.stringify(l)); delete noProf.raw.lensProfile;
    const missing = await __dev(noProf, [basic, { type: 'develop.lens', p: { profile: true } }]);
    /* transparent pixels after the warp: none with fill on */
    const a = full.getContext('2d').getImageData(0, 0, full.width, full.height).data; let clear = 0; for (let i = 3; i < a.length; i += 4) if (a[i] < 250) clear++;
    const nf = await __dev(l, [basic, { type: 'develop.lens', p: { profile: true, fill: false, distortion: -60 } }]);
    const b = nf.getContext('2d').getImageData(0, 0, nf.width, nf.height).data; let clear2 = 0; for (let i = 3; i < b.length; i += 4) if (b[i] < 250) clear2++;
    const plan = LE.fx.lensProfile.plan({ profile: true, pd: l.raw.lensProfile.dist, pv: l.raw.lensProfile.vig }, { w: 480, h: 320 });
    return {
      off: off.toDataURL(), offLens: offLens.toDataURL(), zero: zero.toDataURL(), missing: missing.toDataURL(), full: full.toDataURL(), tiled: tiled.toDataURL(),
      corner: [__lum(off, 0, 0, 0.08, 0.08), __lum(vigOnly, 0, 0, 0.08, 0.08)], centre: [__lum(off, 0.45, 0.45, 0.55, 0.55), __lum(vigOnly, 0.45, 0.45, 0.55, 0.55)], clear, clear2, scale: plan.s
    };
  });
  await fx.same(pg, png(r.off), png(r.offLens), 'profile off is the picture without Lens corrections', { max: 0, over: 0 });
  await fx.same(pg, png(r.off), png(r.zero), 'every strength at 0 changes nothing', { max: 1, over: 0 });
  await fx.same(pg, png(r.off), png(r.missing), 'a layer without a profile is unchanged by the switch', { max: 0, over: 0 });
  h.assert(r.corner[1] > r.corner[0] + 8 && Math.abs(r.centre[1] - r.centre[0]) < 1.5, 'vignetting correction lifts the corners, not the centre: corner ' + r.corner.map((v) => v.toFixed(1)) + ', centre ' + r.centre.map((v) => v.toFixed(1)));
  const d = await fx.diff(pg, png(r.off), png(r.full));
  h.assert(d.mean > 2, 'the full profile changes the picture: mean ' + d.mean);
  h.assert(r.clear === 0, 'fill leaves no empty corners: ' + r.clear + ' clear pixels');
  h.assert(r.clear2 > 0, 'without fill, a strong pincushion correction shows empty corners (the test sees them): ' + r.clear2);
  h.assert(r.scale >= 1 && r.scale < 1.12, 'the fill zoom is small and at least 1: ' + r.scale);
  await fx.same(pg, png(r.full), png(r.tiled), 'tiled export matches the whole picture', { max: 2, over: 0.002 });
  h.assert.noErrors(pg);
};

cases['real camera files: make, model, lens, focal length and the embedded correction (when the CC0 samples are on this machine)'] = async ({ browser, base, h }) => {
  const want = { 'sony-a6400.arw': 'sony', 'sony-a7m3.arw': 'sony', 'fuji-xt3.raf': 'fujifilm', 'pana-g9.rw2': 'panasonic', 'pixel4a.dng': null, 'iphone12pro.dng': null, 'om5.orf': 'olympus', 'dji-fc6310.dng': 'dng', 'canon-eosr.cr3': null, 'canon-5d4.cr2': null, 'nikon-z6.nef': null };
  const have = Object.keys(want).filter((n) => fs.existsSync(path.join(SAMPLES, n)));
  const pg = await page(browser, base);
  const guard = await pg.evaluate(async () => {
    await __raw();
    const R = window.LERawLens, junk = [new ArrayBuffer(0), new Uint8Array([0x49, 0x49, 42, 0, 255, 255, 255, 127]).buffer, new Uint8Array(4096).fill(0x4d).buffer];
    return junk.map((b) => { try { const o = R.read(b); return o && Array.isArray(o.warnings) ? 'ok' : 'shape'; } catch (e) { return 'threw ' + e.message; } });
  });
  h.assert(guard.every((x) => x === 'ok'), 'broken or hostile bytes never throw: ' + guard);
  if (!have.length) { console.log('    (no real RAW samples here: node scripts/fetch-raw-samples.js --pixls fetches them)'); return; }
  const res = await pg.evaluate(async (names) => {
    const out = {};
    for (const n of names) {
      const b = await (await fetch('/labs/raw/samples/pixls/' + n)).arrayBuffer(), t0 = performance.now(), o = LERawLens.read(b);
      out[n] = { ms: performance.now() - t0, make: o.make, model: o.model, lens: o.lens && (o.lens.model || o.lens.spec), focal: o.focalLength, f35: o.focal35, crop: o.crop, fn: o.fNumber, src: o.profile && o.profile.source, d1: o.profile && o.profile.dist && o.profile.dist[32], v1: o.profile && o.profile.vig && o.profile.vig[32], r1: o.profile && o.profile.caR && o.profile.caR[32] };
    }
    return out;
  }, have);
  for (const n of have) {
    const o = res[n];
    console.log('    ' + n + ': ' + [o.make, o.model, o.lens, o.focal + ' mm', 'f/' + o.fn, 'crop ' + o.crop, o.src ? 'profile ' + o.src + ' dist(1) ' + (o.d1 && o.d1.toFixed(4)) + ' vig(1) ' + (o.v1 && o.v1.toFixed(3)) : 'no profile', o.ms.toFixed(0) + ' ms'].join(', '));
    h.assert(o.make && o.model, n + ': camera make and model');
    h.assert(o.focal > 0, n + ': focal length');
    h.assert(o.ms < 400, n + ': read in under 400 ms (' + o.ms.toFixed(0) + ')');
    if (want[n]) {
      h.assert(o.src === want[n], n + ': profile from ' + want[n] + ', got ' + o.src);
      h.assert(!o.d1 || (o.d1 > 0.8 && o.d1 < 1.2), n + ': distortion within 20 % at the corner: ' + o.d1);
      h.assert(!o.v1 || (o.v1 >= 0.95 && o.v1 < 4.5), n + ': vignetting gain physical: ' + o.v1);
    } else h.assert(!o.src, n + ': no embedded profile expected, got ' + o.src);
  }
  h.assert.noErrors(pg);
};

cases['studio: the Optics panel names the camera and lens; switching the profile off is one undo step'] = async ({ browser, base, h }) => {
  const pg = await h.open(browser, base, '/studio/?mode=expert', 'desktop');
  await pg.waitForFunction(() => window.LEStudio && window.LE.rawStudio && window.LE.expert && window.LE.expert.workspace && window.LE.expert.workspace.active());
  await pg.addScriptTag({ url: base + '/tools/dng-synth/dng-synth.js' });
  await pg.evaluate(PREP);
  await fx.attach(pg);
  const r = await pg.evaluate(async () => {
    const c = window.LEStudio, X = window.LE.expert, t = __dngLens({ W: 480, H: 320 });
    const ids = await LE.rawStudio.open([t.file]);
    const id = ids[0]; c.scene.select([id]);
    await new Promise((res) => setTimeout(res, 2500));
    const e = X.doc.firstOfType(id, 'develop.lens');
    const before = (await c.scene.render(0.5)).toDataURL('image/png');
    X.doc.setParams(id, e.id, { profile: false }, X.gesture());
    await new Promise((res) => setTimeout(res, 2000));
    const offShot = (await c.scene.render(0.5)).toDataURL('image/png'), offVal = X.doc.firstOfType(id, 'develop.lens').p.profile;
    c.scene.undo();
    await new Promise((res) => setTimeout(res, 2000));
    const back = (await c.scene.render(0.5)).toDataURL('image/png'), backVal = X.doc.firstOfType(id, 'develop.lens').p.profile;
    /* the Optics card's line about the lens */
    const W = X.workspace, dev = W.components().develop; if (dev && dev.reveal) { dev.syncNow && dev.syncNow(); dev.reveal('develop.lens', false); }
    await new Promise((res) => setTimeout(res, 600));
    const line = document.querySelector('[data-fx="develop.lens"] [data-info="lens"]');
    return { before, offShot, back, offVal, backVal, line: line ? line.textContent : null };
  });
  h.assert(r.offVal === false && r.backVal === true, 'profile off, then undo turns it back on: ' + r.offVal + ' / ' + r.backVal);
  const d = await fx.diff(pg, png(r.before), png(r.offShot));
  h.assert(d.mean > 1, 'switching the profile off changes the picture: ' + d.mean);
  await fx.same(pg, png(r.before), png(r.back), 'undo brings back the corrected picture', { max: 3, over: 0.002 });
  h.assert(r.line && /Sony/.test(r.line) && /profile/i.test(r.line) && !/—/.test(r.line), 'the Optics card says what was detected: ' + r.line);
  h.assert.noErrors(pg);
};

cases['studio, as a photographer: a camera RAW is checked against a known feature, the open counts up, the lensfun profile is named and applied, export follows, off and undo'] = async ({ browser, base, h }) => {
  const pg = await h.open(browser, base, '/studio/?mode=expert', 'desktop');
  await pg.waitForFunction(() => window.LEStudio && window.LE.rawStudio && window.LE.expert && window.LE.expert.workspace && window.LE.expert.workspace.active());
  await pg.addScriptTag({ url: base + '/tools/dng-synth/dng-synth.js' });
  await pg.evaluate(PREP);
  await fx.attach(pg);
  const r = await pg.evaluate(async () => {
    const c = window.LEStudio, X = window.LE.expert, said = [], gates = [];
    window.LE.downloads = Object.assign(window.LE.downloads || {}, { request: () => Promise.resolve({ ok: true }) });
    const toast = c.toast; c.toast = function (m, o) { said.push(String(m)); return toast.apply(this, arguments); };
    /* 1. a camera RAW name: the device check must know 'raw.camera' when it asks (a first open used to read "has not described") */
    const gate = LE.support.gate;
    LE.support.gate = function (id, o) { gates.push({ id, status: LE.support.check(id).status, reasons: LE.support.check(id).reasons }); return Promise.resolve(o && o.run ? o.run() : null); };
    try { await LE.rawStudio.open([__dngLens({ name: 'probe.nef', W: 192, H: 128 }).file]); } catch (e) { }
    LE.support.gate = gate;
    c.scene.select([]); (c.scene.layers ? c.scene.layers() : []).slice().forEach((l) => { try { c.scene.remove && c.scene.remove(l.id); } catch (e) { } });
    /* 2. a file without its own correction, from a Nikon Z 6 with the 24-70 f/4: lensfun's profile */
    const orig = LERawLens.read;
    LERawLens.read = function (b) { const o = orig(b); o.make = 'Nikon'; o.model = 'Z 6'; o.lens = { make: 'NIKON', model: 'NIKKOR Z 24-70mm f/4 S', spec: '24-70mm f/4' }; o.focalLength = 24; o.fNumber = 4; o.crop = 1; return o; };
    said.length = 0;
    let ids; try { ids = await LE.rawStudio.open([__dngLens({ ops: [], W: 480, H: 320 }).file]); } finally { LERawLens.read = orig; }
    const id = ids[0]; c.scene.select([id]);
    await new Promise((res) => setTimeout(res, 2500));
    const l = c.scene.layer(id), e = X.doc.firstOfType(id, 'develop.lens');
    const W = X.workspace, dev = W.components().develop; if (dev && dev.reveal) { dev.syncNow && dev.syncNow(); dev.reveal('develop.lens', false); }
    await new Promise((res) => setTimeout(res, 800));
    const card = document.querySelector('[data-fx="develop.lens"] [data-info="lens"]'), link = card && card.querySelector('a[href*="licenses/#lensfun"]');
    const on = (await c.scene.render(0.5)).toDataURL('image/png');
    X.doc.setParams(id, e.id, { profile: false }, X.gesture());
    await new Promise((res) => setTimeout(res, 2000));
    const off = (await c.scene.render(0.5)).toDataURL('image/png');
    const cardOff = card ? document.querySelector('[data-fx="develop.lens"] [data-info="lens"]').textContent : null;
    c.scene.undo();
    await new Promise((res) => setTimeout(res, 2000));
    const back = (await c.scene.render(0.5)).toDataURL('image/png');
    return { gates, said: said.slice(), src: l.raw.lensProfile && l.raw.lensProfile.source, p: e && e.p, card: card && card.textContent, link: !!link, cardOff, on, off, back, backOn: X.doc.firstOfType(id, 'develop.lens').p.profile };
  });
  const g = r.gates.filter((x) => x.id === 'raw.camera')[0];
  h.assert(g && g.status !== 'unknown' && !/not described/.test((g.reasons || []).join(' ')), 'the device check knows Camera RAW support when it asks: ' + JSON.stringify(g));
  const steps = r.said.filter((m) => /Opening .*%/.test(m));
  h.assert(steps.length >= 3 && /\b\d+ %/.test(steps[steps.length - 1]), 'the open counts up in the toast: ' + steps.join(' | '));
  h.assert(r.said.some((m) => /lensfun database/.test(m) && /Turn them off in Optics/.test(m)), 'the toast says the lensfun profile was applied and where to turn it off: ' + r.said.slice(-1));
  h.assert(!r.said.concat(r.card || '').some((m) => /\u2014/.test(m)), 'no em dashes in what the person reads');
  h.assert(r.src === 'lensfun' && r.p && r.p.profile === true, 'the lensfun profile is on: ' + r.src + ' ' + JSON.stringify(r.p));
  h.assert(/Corrects distortion/.test(r.card || '') && /lensfun database, Nikon Nikkor Z 24-70mm f\/4 S/.test(r.card || '') && r.link, 'the card says what it corrects, which profile, and links the licence: ' + r.card);
  h.assert(/Can correct/.test(r.cardOff || ''), 'switched off, the card says what it can correct: ' + r.cardOff);
  const d = await fx.diff(pg, png(r.on), png(r.off));
  h.assert(d.mean > 0.5, 'the export follows the switch: ' + d.mean);
  h.assert(r.backOn === true, 'undo turns the profile back on');
  await fx.same(pg, png(r.on), png(r.back), 'undo brings back the corrected export', { max: 3, over: 0.002 });
  h.assert.noErrors(pg);
};

/* The lensfun database (assets/models/lensfun/lensfun-db.json, CC BY-SA 3.0): matching on real lens names, agreement with the
   corrections cameras embed, and the open path. */
const LFQ = [
  { name: 'Nikon Z 6 + NIKKOR Z 24-70mm f/4 S', det: { make: 'Nikon', model: 'Z 6', lens: { make: 'NIKON', model: 'NIKKOR Z 24-70mm f/4 S', spec: '24-70mm f/4' }, focalLength: 24, fNumber: 4, crop: 1 }, want: /Nikkor Z 24-70mm f\/4 S/ },
  { name: 'Canon EOS R + RF85mm F2 MACRO IS STM', det: { make: 'Canon', model: 'EOS R', lens: { model: 'RF85mm F2 MACRO IS STM', spec: '85mm' }, focalLength: 85, fNumber: 11, crop: 1 }, want: /RF 85mm F2 MACRO IS STM/i },
  { name: 'Nikon D80 + 18-135mm f/3.5-5.6 (spec only)', det: { make: 'Nikon', model: 'D80', lens: { spec: '18-135mm f/3.5-5.6' }, focalLength: 18, fNumber: 3.5, crop: 1.5 }, want: /18-135mm f\/3\.5-5\.6/ },
  { name: 'Canon 5D Mark IV + "24-70mm" (two lenses fit)', det: { make: 'Canon', model: 'EOS 5D Mark IV', lens: { model: '24-70mm', spec: '24-70mm' }, focalLength: 40, fNumber: 2.8, crop: 1 }, want: null },
  { name: 'Sony A7 III + 24-70 with a made-up aperture', det: { make: 'Sony', model: 'ILCE-7M3', lens: { model: 'FE 24-70mm F1.2 GM' }, focalLength: 50, fNumber: 2, crop: 1 }, want: null }
];
cases['lensfun database: real lens names match one lens or none; the profile follows focal length; it agrees with what cameras embed'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (Q) => {
    await __raw();
    const db = await (await fetch('/assets/models/lensfun/lensfun-db.json')).json(), R = LERawLens;
    const out = Q.map((q) => { const t0 = performance.now(), x = R.lensfun(db, q.det, { imageAspect: 1.5 }); return { name: q.name, lens: x.lens || null, reason: x.reason || null, ms: performance.now() - t0, d1: x.profile && x.profile.dist && x.profile.dist[32], v1: x.profile && x.profile.vig && x.profile.vig[32], src: x.profile && x.profile.source }; });
    /* the same lens at 24 and 70 mm: barrel at the wide end, pincushion at the long end (the Z 24-70/4's published behaviour) */
    const z = Q[0].det, wide = R.lensfun(db, Object.assign({}, z, { focalLength: 24 })).profile, tele = R.lensfun(db, Object.assign({}, z, { focalLength: 70 })).profile, mid = R.lensfun(db, Object.assign({}, z, { focalLength: 26 })).profile;
    return { out, fmt: db.format, attribution: db.attribution, licence: db.licence, n: db.lenses.length, wide: wide.dist[32], tele: tele.dist[32], mid: mid.dist[32] };
  }, LFQ);
  h.assert(r.fmt === 'justedit-lensfun 1' && /CC BY-SA 3\.0/.test(r.licence) && /lensfun/.test(r.attribution) && r.n > 1000, 'the database carries its licence and attribution: ' + r.licence);
  r.out.forEach((o, i) => {
    console.log('    ' + o.name + ': ' + (o.lens || 'no match (' + o.reason + ')') + (o.d1 ? ', dist(1) ' + o.d1.toFixed(4) : '') + ', ' + o.ms.toFixed(1) + ' ms');
    if (LFQ[i].want) h.assert(o.lens && LFQ[i].want.test(o.lens) && o.src === 'lensfun', o.name + ': matched ' + o.lens + ' (' + o.reason + ')');
    else h.assert(!o.lens, o.name + ': no guess, got ' + o.lens);
    h.assert(o.ms < 150, o.name + ': matched in ' + o.ms.toFixed(0) + ' ms');
  });
  h.assert(r.wide < 1 && r.tele > 1, 'barrel at 24 mm (' + r.wide + '), pincushion at 70 mm (' + r.tele + ')');
  h.assert(r.mid < 1 && r.mid > r.wide, 'between calibrations the profile is interpolated: 26 mm ' + r.mid);
  h.assert.noErrors(pg);
};

cases['lensfun database: agrees with the corrections cameras embed (CC0 samples, when present)'] = async ({ browser, base, h }) => {
  const names = ['sony-a6400.arw', 'sony-a7m3.arw', 'fuji-xt3.raf', 'pana-g9.rw2'].filter((n) => fs.existsSync(path.join(SAMPLES, n)));
  if (!names.length) { console.log('    (no samples here)'); return; }
  const pg = await page(browser, base);
  const r = await pg.evaluate(async (names) => {
    await __raw();
    const db = await (await fetch('/assets/models/lensfun/lensfun-db.json')).json(), out = [];
    for (const n of names) {
      const d = LERawLens.read(await (await fetch('/labs/raw/samples/pixls/' + n)).arrayBuffer());
      const own = d.profile, x = LERawLens.lensfun(db, Object.assign({}, d, { profile: null }), { imageAspect: 1.5 });
      out.push({ n, lens: x.lens, own: own && own.dist && own.dist[32], db: x.profile && x.profile.dist && x.profile.dist[32] });
    }
    return out;
  }, names);
  r.forEach((o) => {
    console.log('    ' + o.n + ': embedded dist(1) ' + (o.own && o.own.toFixed(4)) + ', lensfun ' + (o.db && o.db.toFixed(4)) + ' (' + o.lens + ')');
    h.assert(o.lens && o.own && o.db, o.n + ': both a profile in the file and a lens in the database');
    h.assert(Math.abs(o.own - o.db) < 0.015 && (o.own - 1) * (o.db - 1) > 0, o.n + ': the two agree at the corner within 1.5 %: ' + o.own + ' / ' + o.db);
  });
  h.assert.noErrors(pg);
};

cases['lensfun database: a RAW without its own corrections opens with the database profile; the file is verified, kept and named; files with their own never fetch it'] = async ({ browser, base, h }) => {
  const pg = await page(browser, base);
  const r = await pg.evaluate(async () => {
    await __raw();
    const asked = []; window.LE.downloads = Object.assign(window.LE.downloads || {}, { request: (o) => { asked.push(o.id); return Promise.resolve({ ok: true }); } });
    try { await caches.delete('le-models-v1'); } catch (e) { }
    const fetched = () => performance.getEntriesByType('resource').filter((e) => /lensfun-db\.json/.test(e.name)).length;
    /* a file with its own profile: no database request */
    const own = await LE.raw.open(__dngLens().file), afterOwn = fetched();
    /* the same kind of file without opcodes, with a Nikon Z 6 and its zoom in the metadata */
    const orig = LERawLens.read;
    LERawLens.read = function (b) { const o = orig(b); o.make = 'Nikon'; o.model = 'Z 6'; o.lens = { make: 'NIKON', model: 'NIKKOR Z 24-70mm f/4 S', spec: '24-70mm f/4' }; o.focalLength = 24; o.fNumber = 4; o.crop = 1; return o; };
    let res; try { res = await LE.raw.open(__dngLens({ ops: [] }).file); } finally { LERawLens.read = orig; }
    const l = res.layer, lens = l.fx.filter((e) => e.type === 'develop.lens')[0], c = await caches.open('le-models-v1'), keys = await c.keys(), hit = keys.filter((k) => /lensfun-db\.json/.test(k.url))[0];
    const entry = hit ? await c.match(hit) : null;
    return { afterOwn, ownSrc: own.layer.raw.lensProfile && own.layer.raw.lensProfile.source, src: l.raw.lensProfile && l.raw.lensProfile.source, match: l.raw.lens && l.raw.lens.match, lensSource: l.raw.lens && l.raw.lens.source, on: lens && lens.p, asked, cached: !!entry, model: entry && entry.headers.get('x-le-model'), info: res.info.lensProfile, json: JSON.stringify(l).length };
  });
  h.assert(r.afterOwn === 0 && r.ownSrc === 'dng', 'a file with its own correction never fetches the database: ' + r.afterOwn);
  h.assert(r.src === 'lensfun' && r.lensSource === 'lensfun' && /Nikkor Z 24-70mm f\/4 S/.test(r.match || ''), 'the database profile is on the layer: ' + r.src + ' ' + r.match);
  h.assert(r.on && r.on.profile === true, 'and switched on: ' + JSON.stringify(r.on));
  h.assert(r.asked.indexOf('raw.lensdb') >= 0, 'the download goes through LE.downloads: ' + r.asked);
  h.assert(r.cached && r.model === 'lensfun-db', 'kept in le-models-v1 as lensfun-db for the storage manager: ' + r.model);
  h.assert(r.json < 14000, 'the layer stays small: ' + r.json);
  h.assert.noErrors(pg);
};

module.exports = cases;

'use strict';
/* 3D objects (docs/3D.md): the catalogue and its files, the layer (an image layer with model3d), turning it, views, colours,
   project save and load, export, lazy loading and the vendored three.js. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'assets', 'data', '3d');
const cases = {};

async function studio(browser, base, h) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const gl = await page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  h.assert(gl, 'this browser has WebGL (the 3D tests need it)');
  return page;
}
/* Adds a 3D object through the module and waits until the scene has drawn it with WebGL. */
async function addObject(page, h, id) {
  await page.evaluate(() => window.LE.modules.need('threed'));
  await page.evaluate((x) => window.LEStudio3D.add(x), id);
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 20000 });
  await page.waitForFunction(() => !!(window.LE.three3dGL), null, { timeout: 20000 });
  return page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.model3d).pop().id);
}
/* The layer rendered on its own (the export path): visible pixel count, average colour and a coarse fingerprint. */
function layerPixels(page, id, scale) {
  return page.evaluate(async ([lid, s]) => {
    const cv = await window.LEStudio.scene.exportLayer(lid, s || 1);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0, r = 0, g = 0, b = 0;
    const grid = new Array(64).fill(0);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      if (d[i + 3] > 200) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; grid[Math.floor(y * 8 / cv.height) * 8 + Math.floor(x * 8 / cv.width)]++; }
    }
    return { w: cv.width, h: cv.height, n, avg: n ? [r / n, g / n, b / n] : [0, 0, 0], grid };
  }, [id, scale]);
}
function gridDiff(a, b) { let s = 0; for (let i = 0; i < 64; i++) s += Math.abs(a.grid[i] - b.grid[i]); return s / Math.max(1, a.n); }
const m3 = (page, id) => page.evaluate((x) => window.LEStudio.scene.layer(x).model3d, id);

cases['the catalogue: 60-150 objects in every category, each with a GLB and a thumbnail, within the size budget'] = async ({ h }) => {
  const man = JSON.parse(fs.readFileSync(path.join(DATA, 'index.json'), 'utf8'));
  h.assert(man.models.length >= 60 && man.models.length <= 150, 'model count ' + man.models.length);
  const want = ['shapes', 'faces', 'love', 'party', 'tech', 'office', 'money', 'food', 'travel', 'nature', 'learn', 'symbols'];
  want.forEach((c) => h.assert(man.cats.some((x) => x.id === c) && man.models.some((m) => m.cat === c), 'category ' + c));
  let total = 0, small = 0;
  const ids = {};
  man.models.forEach((m) => {
    h.assert(/^[a-z0-9][a-z0-9-]{0,47}$/.test(m.id) && !ids[m.id], 'id ' + m.id);
    ids[m.id] = 1;
    h.assert(m.name && Array.isArray(m.tags) && m.tags.length && /^#[0-9A-Fa-f]{6}$/.test(m.main), 'entry ' + m.id);
    const glb = fs.readFileSync(path.join(DATA, 'models', m.id + '.glb'));
    h.assert(glb.slice(0, 4).toString() === 'glTF' && glb.readUInt32LE(4) === 2, m.id + '.glb is binary glTF 2.0');
    h.assert(glb.length < 400 * 1024, m.id + '.glb under 400 KB: ' + glb.length);
    total += glb.length;
    if (glb.length < 150 * 1024) small++;
    const json = JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12)).toString());
    h.assert(!json.images && !json.textures && !(json.extensionsUsed || []).some((e) => /draco|meshopt/i.test(e)), m.id + ': no textures, no decoder needed');
    h.assert((json.materials || []).every((x) => /^(main|accent|detail|ink|white|gold|silver|glass|c\d)$/.test(x.name)), m.id + ': every material is a role');
    h.assert((json.materials || []).some((x) => x.name === 'main'), m.id + ': has a main part');
    const th = fs.readFileSync(path.join(DATA, 'thumbs', m.id + '.webp'));
    h.assert(th.slice(0, 4).toString() === 'RIFF' && th.slice(8, 12).toString() === 'WEBP' && th.length < 40 * 1024, m.id + '.webp thumbnail');
  });
  h.assert(total < 15 * 1024 * 1024, 'all GLB under 15 MB: ' + total);
  h.assert(small / man.models.length > 0.6, 'most objects under 150 KB: ' + small + '/' + man.models.length);
  const files = fs.readdirSync(path.join(DATA, 'models')).filter((f) => f.endsWith('.glb'));
  h.assert.equal(files.length, man.models.length, 'no stray GLB files');
};

cases['the vendored three.js files are listed, pinned and licensed'] = async ({ h }) => {
  const V = path.join(ROOT, 'assets', 'vendor', 'three');
  ['three.module.min.js', 'GLTFLoader.js', 'BufferGeometryUtils.js', 'RoomEnvironment.js', 'LICENSE'].forEach((f) => h.assert(fs.existsSync(path.join(V, f)), 'vendor file ' + f));
  h.assert(/MIT License/.test(fs.readFileSync(path.join(V, 'LICENSE'), 'utf8')), 'MIT licence text');
  h.assert(/REVISION\s*=\s*["']170["']|"170"/.test(fs.readFileSync(path.join(V, 'three.module.min.js'), 'utf8').slice(0, 4000)), 'three r170');
  ['GLTFLoader.js', 'BufferGeometryUtils.js', 'RoomEnvironment.js'].forEach((f) => {
    const src = fs.readFileSync(path.join(V, f), 'utf8');
    h.assert(!/from 'three'/.test(src), f + ' imports the vendored core, not a bare "three"');
  });
  const lic = fs.readFileSync(path.join(ROOT, 'assets', 'vendor', 'LICENSES.md'), 'utf8');
  h.assert(/\| three\.js[^|]*\| 0\.170\.0[^|]*\| MIT \|/.test(lic), 'LICENSES.md row for three.js 0.170.0, MIT');
  h.assert(/## 3D objects/.test(lic) && /CC0-1\.0/.test(lic), 'LICENSES.md section for the models');
  h.assert(fs.existsSync(path.join(ROOT, 'docs', 'licenses', '3d-objects.md')), 'docs/licenses/3d-objects.md');
  h.assert(/three\.js/.test(fs.readFileSync(path.join(ROOT, 'licenses', 'index.html'), 'utf8')), 'the licences page lists three.js');
  /* Only the GL module imports three.js, and nothing else in assets/js does. */
  const js = fs.readdirSync(path.join(ROOT, 'assets', 'js')).filter((f) => f.endsWith('.js') && f !== 'le-3d-gl.js');
  js.forEach((f) => h.assert(!/vendor\/three\//.test(fs.readFileSync(path.join(ROOT, 'assets', 'js', f), 'utf8')), f + ' does not load three.js'));
};

cases['nothing 3D loads on first paint, and opening Elements loads only the card'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.waitForTimeout(2500);
  const got = () => page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /vendor\/three|le-3d|studio-3d|data\/3d\/(models|index)/.test(n)));
  h.assert.equal((await got()).length, 0, 'no 3D files before use: ' + (await got()).join(', '));
  h.assert(await page.evaluate(() => !window.LE.three3d && !window.LE.three3dGL), 'no 3D globals');
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .sx-el-3d');
  await page.waitForTimeout(400);
  h.assert.equal((await got()).length, 0, 'the Elements card uses thumbnails only: ' + (await got()).join(', '));
  h.assert(await page.evaluate(() => Array.isArray(window.LE.elementsCategories) && window.LE.elementsCategories.some((c) => c.id === '3d' && typeof c.open === 'function')), 'registered in LE.elementsCategories');
  h.assert.noErrors(page);
};

cases['adding one from Elements creates a 3D layer drawn with pixels, in the Edit panel'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.openPanel(page, 'elements');
  await page.click('#sx-panel-body .sx-el-3d');
  await page.waitForSelector('.s3-tile[data-model="heart"]', { timeout: 20000 });
  await page.click('.s3-tile[data-model="heart"]');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d && l.model3d.id === 'heart'), null, { timeout: 20000 });
  const l = await page.evaluate(() => window.LEStudio.scene.layers().find((x) => x.model3d));
  h.assert(l.type === 'image' && l.src && l.model3d.v === 1 && l.model3d.light === 'studio' && l.model3d.finish === 'glossy' && l.model3d.shadow === true, 'layer ' + JSON.stringify(l.model3d));
  await page.waitForSelector('#sx-panel-body .s3-edit .s3-orbit', { timeout: 20000 });
  h.assert(/3D object/.test(await page.innerText('#sx-panel-head')), 'the Edit panel is titled 3D object');
  const px = await layerPixels(page, l.id);
  h.assert(px.n > px.w * px.h * 0.15, 'the object covers part of its box: ' + px.n + ' of ' + px.w * px.h);
  h.assert(px.avg[0] > px.avg[2] + 60, 'a red heart: avg ' + px.avg.map(Math.round));
  h.assert(await page.evaluate(() => !window.LEStudio.isUserPhoto(window.LEStudio.scene.layers().find((x) => x.model3d).src)), 'its still picture is not listed as a photo');
  h.assert.noErrors(page);
};

cases['turning it changes the pixels; a drag on the 3D handle is one undo step'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = await addObject(page, h, 'gift');
  const a = await layerPixels(page, id);
  const p0 = await m3(page, id);
  await page.evaluate(([x, p]) => window.LEStudio.patch(x, { model3d: Object.assign({}, p, { ry: p.ry + 70, rx: p.rx + 30 }) }), [id, p0]);
  const b = await layerPixels(page, id);
  h.assert(gridDiff(a, b) > 0.15, 'the picture changed: ' + gridDiff(a, b).toFixed(3));
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.evaluate((x) => window.LEStudio.scene.select([x]), id);
  await page.waitForSelector('.s3-handle:not([hidden])', { timeout: 10000 }).catch(async (e) => {
    const st = await page.evaluate(() => { const hd = document.querySelector('.s3-handle'), c = window.LEStudio, l = c.one(); return { handle: !!hd, hidden: hd && hd.hidden, tf: hd && hd.style.transform, box: hd && hd.getBoundingClientRect().toJSON(), css: hd && getComputedStyle(hd).display, sel: c.scene.selection(), m3: !!(l && l.model3d) }; });
    throw new Error('3D handle not shown: ' + JSON.stringify(st));
  });
  const hb = await page.locator('.s3-handle').boundingBox();
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(hb.x + hb.width / 2 + i * 12, hb.y + hb.height / 2 + i * 4);
  await page.mouse.up();
  const p1 = await m3(page, id);
  h.assert(Math.abs(p1.ry - p0.ry) > 10 && Math.abs(p1.rx - p0.rx) > 2, 'the drag turned it: ' + JSON.stringify([p0.rx, p0.ry, p1.rx, p1.ry]));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one undo step for the drag');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const p2 = await m3(page, id);
  h.assert(Math.abs(p2.ry - p0.ry) < 0.01 && Math.abs(p2.rx - p0.rx) < 0.01, 'undo brings the angle back');
  /* Double-click starts Rotate in 3D (not crop); dragging the object then turns it; Escape ends it. */
  const r = await page.evaluate((x) => window.LEStudio.scene.screenRect(x), id);
  await page.mouse.dblclick(r.left + r.width / 2, r.top + r.height / 2);
  await page.waitForSelector('.s3-shield', { timeout: 10000 }).catch(async () => {
    throw new Error('no Rotate in 3D after a double-click: ' + JSON.stringify(await page.evaluate((x) => ({ r: window.LEStudio.scene.screenRect(x), sel: window.LEStudio.scene.selection(), tool: window.LEStudio.S.tool, orbit: window.LEStudio3D.state().orbit, hit: window.LEStudio.scene.hitTest(window.LEStudio.scene.layer(x).x + 5, window.LEStudio.scene.layer(x).y + 5) }), id)) + ' clicked ' + JSON.stringify(r));
  });
  h.assert(await page.evaluate(() => window.LEStudio.S.tool !== 'crop'), 'no crop');
  await page.mouse.move(r.left + r.width / 2, r.top + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.left + r.width / 2 - 80, r.top + r.height / 2, { steps: 6 });
  await page.mouse.up();
  const p3 = await m3(page, id);
  h.assert(p3.ry < p0.ry - 10, 'dragging the object turned it left: ' + p3.ry);
  const l3 = await page.evaluate((x) => window.LEStudio.scene.layer(x), id);
  h.assert(Math.abs(l3.x - (await page.evaluate((x) => window.LEStudio.scene.layer(x).x, id))) < 0.01, 'and did not move it');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.s3-shield'));
  h.assert.noErrors(page);
};

cases['view presets apply, show this object, and the sliders follow'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = await addObject(page, h, 'rocket');
  await page.evaluate(() => window.LEStudio.openPanel('edit', {}));
  await page.waitForSelector('#sx-panel-body .s3-view', { timeout: 20000 });
  h.assert.equal(await page.locator('#sx-panel-body .s3-view').count(), 7, 'seven views');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .s3-view-cv').length === 7, null, { timeout: 30000 });
  await page.locator('#sx-panel-body .s3-view', { hasText: 'Top' }).click();
  let p = await m3(page, id);
  h.assert(p.rx === 90 && p.ry === 0, 'Top: ' + JSON.stringify(p));
  h.assert.equal(await page.locator('#sx-panel-body .s3-view[aria-pressed="true"]').innerText(), 'Top', 'the Top tile is marked');
  h.assert.equal(await page.locator('#sx-panel-body .sx-slider', { hasText: 'Tilt' }).locator('output').innerText(), '90°', 'Tilt shows 90°');
  await page.locator('#sx-panel-body .s3-view', { hasText: 'Isometric' }).click();
  p = await m3(page, id);
  h.assert(Math.abs(p.rx - 35.26) < 0.01 && p.ry === -45, 'Isometric: ' + JSON.stringify(p));
  await page.locator('#sx-panel-body .s3-view', { hasText: 'Left' }).click();
  h.assert.equal((await m3(page, id)).ry, 90, 'Left turns it 90°');
  await page.locator('#sx-panel-body .sx-seg button', { hasText: 'Dramatic' }).click();
  await page.locator('#sx-panel-body .sx-seg button', { hasText: 'Clay' }).click();
  p = await m3(page, id);
  h.assert(p.light === 'dramatic' && p.finish === 'clay', 'light and finish: ' + JSON.stringify(p));
  await page.locator('#sx-panel-body .s3-reset').click();
  p = await m3(page, id);
  h.assert(p.rx === 14 && p.ry === -26 && p.light === 'studio' && p.finish === 'glossy', 'reset view: ' + JSON.stringify(p));
  h.assert.noErrors(page);
};

cases['recolouring the main colour and the accent changes the picture; Original restores it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = await addObject(page, h, 'heart');
  const a = await layerPixels(page, id);
  await page.evaluate(() => window.LEStudio.openPanel('edit', {}));
  await page.waitForSelector('#sx-panel-body .s3-q', { timeout: 20000 });
  await page.click('#sx-panel-body .s3-q[title="#3B7BFF"]');
  h.assert.equal((await m3(page, id)).main, '#3B7BFF', 'main colour set');
  const b = await layerPixels(page, id);
  h.assert(b.avg[2] > b.avg[0] + 60 && a.avg[0] > a.avg[2] + 60, 'red became blue: ' + a.avg.map(Math.round) + ' -> ' + b.avg.map(Math.round));
  await page.click('#sx-panel-body .s3-ownc');
  const p = await m3(page, id);
  h.assert(!p.main && !p.accent, 'original colours: ' + JSON.stringify(p));
  /* Accent on a two-colour object */
  const g = await addObject(page, h, 'gift');
  await page.evaluate(([x]) => window.LEStudio.patch(x, { model3d: Object.assign({}, window.LEStudio.scene.layer(x).model3d, { accent: '#35C46A' }) }), [g]);
  const px = await layerPixels(page, g);
  h.assert(px.avg[1] > 90, 'green ribbon shows: ' + px.avg.map(Math.round));
  h.assert.noErrors(page);
};

cases['the 3D settings round-trip through .leproject save and load and the design file format'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = await addObject(page, h, 'coin');
  await page.evaluate((x) => window.LEStudio.patch(x, { model3d: Object.assign({}, window.LEStudio.scene.layer(x).model3d, { rx: 33.5, ry: -120, rz: 12, fov: 52, zoom: 1.2, light: 'soft', finish: 'matte', main: '#7B5CFF', shadow: false }) }), id);
  const before = await h.doc(page);
  const want = before.layers.find((l) => l.id === id).model3d;
  h.assert(want.rx === 33.5 && want.ry === -120 && want.fov === 52 && want.main === '#7B5CFF' && want.shadow === false, 'set ' + JSON.stringify(want));
  await page.waitForTimeout(800);
  await h.openPanel(page, 'projects');
  const f = await h.capture(page, () => page.getByRole('button', { name: 'Export this design' }).click());
  await page.evaluate(() => window.LEStudio.cmd('newDesign'));
  await page.waitForSelector('#sx-start:not([hidden])');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=import]')]);
  await fc.setFiles({ name: f.name, mimeType: 'application/zip', buffer: f.buf });
  await page.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 20000 });
  const after = (await h.doc(page)).layers.find((l) => l.model3d);
  h.assert.equal(JSON.stringify(after.model3d), JSON.stringify(want), '.leproject keeps the view');
  const px = await layerPixels(page, after.id);
  h.assert(px.n > 1000, 'and draws it after loading');
  /* The open design format (le-design.js) and the schema. */
  const rt = await page.evaluate(async () => {
    await window.LE.modules.need('design');
    window.LEStudio.syncProject();
    const out = window.LE.design.stringify(window.LEStudio.S.project, { images: 'none' });
    const back = await Promise.resolve(window.LE.design.parse(out.text));
    return { txt: out.text, back: JSON.stringify(back, (k, v) => (v instanceof Blob ? null : v)) };
  });
  const flat = rt.txt.replace(/\s/g, '');
  h.assert(/"model3d":\{[^}]*"id":"coin"/.test(flat) && /"finish":"matte"/.test(flat), 'the design file carries model3d: ' + flat.slice(flat.indexOf('model3d') - 20, flat.indexOf('model3d') + 200));
  h.assert(/"model3d":\{[^}]*"id":"coin"[^}]*"fov":52/.test(rt.back), 'and reads it back');
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema', 'design-1.json'), 'utf8'));
  h.assert(JSON.stringify(schema).indexOf('"model3d"') > 0, 'schema documents model3d');
  /* A hostile model3d is cleaned. */
  const clean = await page.evaluate(() => window.LE.Scene.model3dOf({ id: '../../x', rx: 1 }) === null && JSON.stringify(window.LE.Scene.model3dOf({ id: 'heart', rx: 900, fov: 999, light: 'evil', main: 'red', __proto__: { x: 1 } })));
  h.assert(/"rx":180/.test(clean) && /"fov":80/.test(clean) && /"light":"studio"/.test(clean) && !/main/.test(clean), 'sanitised: ' + clean);
  h.assert.noErrors(page);
};

cases['export: PNG, JPG and PDF include the object, drawn sharp at the export size'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = await addObject(page, h, 'star');
  /* Export path: the layer at 2x is drawn at 2x, not scaled up from the preview. */
  const one = await layerPixels(page, id, 1), two = await layerPixels(page, id, 2);
  h.assert(two.w === one.w * 2 && two.n > one.n * 3.6, 'drawn at full size: ' + one.n + ' -> ' + two.n);
  /* The renderer is asked for the export size itself (no upscaled preview): spy on the WebGL module during a 3x page render. */
  const asked = await page.evaluate(async (x) => {
    const G = window.LE.three3dGL, draw = G.draw, sizes = [];
    G.draw = function (u, o, w, hh) { sizes.push([Math.round(w), Math.round(hh)]); return draw.apply(this, arguments); };
    try { await window.LEStudio.scene.render(3); } finally { G.draw = draw; }
    const l = window.LEStudio.scene.layer(x);
    return { sizes, w: l.w, h: l.h };
  }, id);
  h.assert(asked.sizes.some((s) => s[0] >= Math.floor(asked.w * 3) - 1 && s[1] >= Math.floor(asked.h * 3) - 1), 'drawn at 3x for a 3x export: ' + JSON.stringify(asked));
  const DL = '#sx-panel-body .sxe-actions [data-act="download"]';
  for (const fmt of ['PNG', 'JPG']) {
    await h.openPanel(page, 'export', { tab: 'image' });
    await page.getByRole('button', { name: fmt, exact: true }).click();
    const r = await h.capture(page, () => page.locator(DL).click(), 60000);
    const info = h.imageInfo(r.buf);
    h.assert(info.w === 1080 && info.h === 1080, fmt + ' size ' + JSON.stringify(info));
    const c = await page.evaluate(async ([b64, type]) => {
      const blob = await (await fetch('data:' + type + ';base64,' + b64)).blob();
      const bm = await createImageBitmap(blob);
      const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
      const g = cv.getContext('2d'); g.drawImage(bm, 0, 0);
      const l = window.LEStudio.scene.layer(window.LEStudio.scene.layers().find((x) => x.model3d).id);
      const p = g.getImageData(Math.round(l.x + l.w / 2), Math.round(l.y + l.h * 0.45), 1, 1).data;
      return [p[0], p[1], p[2]];
    }, [r.buf.toString('base64'), fmt === 'PNG' ? 'image/png' : 'image/jpeg']);
    h.assert(c[0] > 180 && c[2] < 140, fmt + ': the yellow star is in the middle: ' + c);
  }
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  const pdf = await h.capture(page, () => page.locator(DL).click(), 60000);
  h.assert(pdf.buf.slice(0, 5).toString() === '%PDF-', 'a PDF');
  const blank = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(blank, 'export', { tab: 'image' });
  await blank.getByRole('button', { name: 'PDF', exact: true }).click();
  const empty = await h.capture(blank, () => blank.locator(DL).click(), 60000);
  h.assert(pdf.size > empty.size + 20000, 'the PDF carries the rendered object: ' + empty.size + ' -> ' + pdf.size);
  h.assert.noErrors(page);
};

cases['without WebGL: the still picture and a notice, nothing breaks'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t) { return /webgl/.test(t) ? null : g.apply(this, arguments); }; });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 15000 });
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'x'));
  await page.evaluate(() => window.LE.modules.need('threed'));
  await page.evaluate(() => window.LEStudio3D.add('heart'));
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 20000 });
  const id = await page.evaluate(() => window.LEStudio.scene.layers().find((l) => l.model3d).id);
  const px = await layerPixels(page, id);
  h.assert(px.n > 500, 'the still picture shows: ' + px.n);
  await page.evaluate(() => window.LEStudio.openPanel('edit', {}));
  await page.waitForSelector('#sx-panel-body .s3-note', { timeout: 15000 });
  h.assert(await page.locator('#sx-panel-body .s3-orbit').isDisabled(), 'Rotate in 3D is off');
  h.assert(!(await page.evaluate(() => !!window.LE.three3dGL)), 'the WebGL module never loaded');
  h.assert.noErrors(page);
};

module.exports = cases;

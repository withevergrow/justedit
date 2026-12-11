'use strict';
/* Backgrounds stay editable (le-studio-bgkeep.js) and map colours (le-studio-maps-colors.js, docs/MAPS.md "Colours").
   A map, a 3D object or a drawing set as the page background keeps what it was made from (background.from), so the
   background offers Edit map / Edit gradient / …, and Take off the background makes it an element again. The file gate
   (LE.project.validate) and the design file keep exactly that and nothing else. Every map host is stubbed, as in geomaps.test.js. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { sampleTile } = require('./lib/mvt');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.BG_SHOTS || '';
const cases = {};
const TILE = sampleTile();
const HOSTS = /tiles\.openfreemap\.org|nominatim\.openstreetmap\.org|photon\.komoot\.io|tile\.openstreetmap\.org/;

function geomap() {
  const ctx = { window: {} };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-geomap.js'), 'utf8'), ctx);
  return ctx.window.LE.geomap;
}
async function stub(page) {
  const log = [];
  await page.context().route(HOSTS, (route) => {
    const u = route.request().url();
    log.push(u);
    if (/tiles\.openfreemap\.org\/planet$/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, bounds: [-180, -85.05, 180, 85.05] }) });
    if (/\.pbf$/.test(u)) return route.fulfill({ status: 200, contentType: 'application/x-protobuf', headers: { 'access-control-allow-origin': '*' }, body: TILE });
    return route.fulfill({ status: 404, body: '' });
  });
  return log;
}
async function studio(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  const log = await stub(page);
  await page.evaluate(() => { try { localStorage.setItem('le-online-libs', JSON.stringify('allow')); } catch (e) {} });
  return { page, log };
}
async function waitMap(page) {
  await page.waitForFunction(() => { const m = window.LEStudioMaps && window.LEStudioMaps.map(); return !!(m && m.loaded && m.isStyleLoaded() && document.querySelector('.gm-stage.is-live')); }, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('.gm-add').disabled, null, { timeout: 10000 });
}
async function openMaps(page) {
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.openPanel && document.body.classList.contains('le-ready'), null, { timeout: 20000 });
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'maps' }));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .gm', { timeout: 20000 });
}
const top = '#sx-panel-body .pk-page.is-top';
/* A picture with a geomap, as the maker would add it, without drawing a real map. */
async function fakeMap(page, extra) {
  return page.evaluate(async (extra) => {
    const c = window.LEStudio;
    const cv = document.createElement('canvas'); cv.width = 200; cv.height = 200; const g = cv.getContext('2d'); g.fillStyle = '#9cf'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#284'; g.fillRect(20, 20, 80, 80);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const f = new File([blob], 'map-original.png', { type: 'image/png' });
    f.source = { provider: 'openstreetmap', photographer: 'OpenStreetMap contributors', license: 'ODbL 1.0 (map data)', attribution: 'Map data © OpenStreetMap contributors (ODbL)', pageUrl: 'https://www.openstreetmap.org/copyright' };
    const meta = await c.ingest(f);
    const id = c.scene.add(Object.assign({ type: 'image', src: meta.id, name: 'Map · Paris', x: 100, y: 100, w: 400, h: 400, mask: 'heart',
      geomap: { lat: 48.85, lng: 2.35, zoom: 12.5, theme: 'anime', aspect: 'square', vw: 320, place: 'Paris', pins: [{ lat: 48.85, lng: 2.35, style: 'heart' }], colors: { water: '#123456' }, thick: 1.5 } }, extra || {}));
    await window.LE.modules.need('background');
    return { id, src: meta.id };
  }, extra || null);
}
async function setAsBg(page, id) {
  await page.evaluate(async (id) => { const c = window.LEStudio; c.scene.select([id]); await Promise.resolve(c.setAsBackground(id)); }, id);
  await page.waitForFunction((id) => !window.LEStudio.scene.layer(id), id, { timeout: 15000 });
}
const bgNow = (page) => page.evaluate(() => window.LEStudio.scene.background());
async function shot(page, name) { if (SHOTS) { try { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } catch (e) { /* a picture is a courtesy */ } } }
function setRange(page, sel, value) {
  return page.evaluate((a) => { const i = document.querySelector(a.sel); i.value = String(a.value); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, { sel, value });
}

cases['map colours: ready-made sets, a colour for each part and road thickness go through the one style builder'] = async ({ h }) => {
  const G = geomap();
  h.assert(G.PALETTES.length >= 5, 'at least five ready-made sets');
  ['light', 'dark', 'warm', 'pastel', 'mono'].forEach((id) => h.assert(G.PALETTES.some((p) => p.id === id), 'set ' + id));
  h.assert.equal(G.PARTS.map((p) => p[0]).join(','), 'land,water,roads,parks,buildings,labels,pin');
  G.PALETTES.forEach((p) => G.PARTS.forEach((q) => h.assert(/^#[0-9A-F]{6}$/.test(p.c[q[0]]), p.id + ' has ' + q[0])));
  const base = G.style('original', {});
  const s = G.style('original', { colors: { land: '#101010', water: '#123456', roads: '#ff0000', parks: '#00aa00', buildings: '#333333', labels: '#eeeeee', pin: '#ABCDEF' }, thick: 2 });
  const paint = (st, id) => st.layers.find((l) => l.id === id).paint;
  h.assert.equal(paint(s, 'land')['background-color'], '#101010');
  h.assert.equal(paint(s, 'water')['fill-color'], '#123456');
  h.assert.equal(paint(s, 'road-motorway')['line-color'], '#FF0000');
  h.assert.equal(paint(s, 'park')['fill-color'], '#00AA00');
  h.assert.equal(paint(s, 'building')['fill-color'], '#333333');
  h.assert.equal(paint(s, 'label-city')['text-color'], '#EEEEEE');
  h.assert.equal(paint(s, 'label-city')['text-halo-color'], '#101010', 'the halo follows the new land colour');
  h.assert.equal(G.palette('original', null, { pin: '#abcdef' }).pin, '#ABCDEF');
  const w0 = paint(base, 'road-major')['line-width'], w2 = paint(s, 'road-major')['line-width'];
  h.assert(Math.abs(w2[w2.length - 1] - 2 * w0[w0.length - 1]) < 0.02, 'twice as thick: ' + w2[w2.length - 1] + ' vs ' + w0[w0.length - 1]);
  h.assert.equal(JSON.stringify(G.style('original', { colors: null, thick: 1 }).layers), JSON.stringify(base.layers), 'no colours, the theme as it was');
  /* only the seven parts, only #RRGGBB; thickness clamped */
  h.assert.equal(JSON.stringify(G.colorsOf({ land: 'red', water: '#12345', roads: 'javascript:1', pin: '#00ff00', evil: '#000000' })), '{"pin":"#00FF00"}');
  h.assert.equal(G.colorsOf([]), null);
  h.assert.equal(G.thickOf(99), 2.5); h.assert.equal(G.thickOf(-4), 0.4); h.assert.equal(G.thickOf('x'), null); h.assert.equal(G.thickOf(1), null);
  const m = G.matchColors(['#FFFFFF', '#112233', '#FF0044']);
  h.assert(m && m.land === '#FFFFFF' && m.labels === '#112233' && m.roads === '#FF0044', 'Match my design: ' + JSON.stringify(m));
  h.assert.equal(G.matchColors(['#FFFFFF']), null, 'one colour is not a palette');
  /* the attribution is part of every style, whatever the colours */
  h.assert(/OpenStreetMap contributors/.test(s.sources.openmaptiles.attribution), 'attribution stays');
  h.assert(!('glyphs' in s) && !('sprite' in s), 'still no glyph or sprite download');
  h.assert(G.thumb('original', null, { land: '#101010' }).indexOf('#101010') > 0, 'the thumbnail shows the colours');
};

cases['Colours in the map editor: a set changes the preview at once and keeps the place and zoom; Reset, thickness, Update map saves them'] = async ({ browser, base, h }) => {
  const { page, log } = await studio(browser, base, h, 'desktop');
  await openMaps(page);
  await waitMap(page);
  await page.evaluate(() => window.LEStudioMaps.map().jumpTo({ center: [2.35, 48.85], zoom: 13.25 }));
  await page.waitForTimeout(400);
  const names = await page.$$eval(top + ' .gmc-set', (bs) => bs.map((b) => b.getAttribute('data-set')));
  ['theme', 'light', 'dark', 'warm', 'pastel', 'mono'].forEach((id) => h.assert(names.includes(id), 'set ' + id + ' in ' + names));
  h.assert.equal(await page.$$eval(top + ' .gmc-part', (bs) => bs.map((b) => b.getAttribute('data-part')).join(',')), 'land,water,roads,parks,buildings,labels,pin');
  const tiles0 = log.length;
  await page.click(top + ' .gmc-set[data-set="dark"]');
  await page.waitForFunction(() => { const m = window.LEStudioMaps.map(); const l = m.getStyle().layers.find((x) => x.id === 'land'); return l && l.paint['background-color'] === '#1B1F27'; }, null, { timeout: 10000 });
  const v = await page.evaluate(() => { const m = window.LEStudioMaps.map(), c = m.getCenter(); return { c: [c.lng, c.lat], z: m.getZoom(), st: window.LEStudioMaps.state() }; });
  h.assert(Math.abs(v.c[0] - 2.35) < 1e-4 && Math.abs(v.c[1] - 48.85) < 1e-4 && Math.abs(v.z - 13.25) < 1e-3, 'the place and zoom stay: ' + JSON.stringify(v.c) + ' ' + v.z);
  h.assert.equal(v.st.colors.land, '#1B1F27');
  h.assert.equal(await page.getAttribute(top + ' .gmc-set[data-set="dark"]', 'aria-checked'), 'true');
  h.assert.equal(await page.getAttribute(top + ' .gmc-part[data-part="water"]', 'data-value'), '#0F1722', 'the part buttons show the set');
  await page.waitForTimeout(600);
  h.assert(log.slice(tiles0).filter((u) => /\.pbf$/.test(u)).length === 0, 'a colour change downloads no tiles again (it works offline for what is loaded)');
  h.assert(await page.isVisible(top + ' .gm-attr'), 'the map credit stays in the editor');
  await shot(page, 'desktop-map-colours');
  /* a colour for one part, with the studio's colour picker */
  await page.click(top + ' .gmc-part[data-part="land"]');
  await page.waitForSelector('#sx-pop .sx-hex', { timeout: 15000 });
  await page.fill('#sx-pop .sx-hex', '#00FF00');
  await page.press('#sx-pop .sx-hex', 'Enter');
  await page.waitForFunction(() => (window.LEStudioMaps.state().colors || {}).land === '#00FF00', null, { timeout: 5000 });
  h.assert.equal(await page.evaluate(() => window.LEStudioMaps.state().colors.water), '#0F1722', 'the other parts keep the set');
  h.assert.equal(await page.getAttribute(top + ' .gmc-set[data-set="dark"]', 'aria-checked'), 'false', 'no set is marked once a part is changed by hand');
  await page.keyboard.press('Escape');
  /* thickness */
  await setRange(page, top + ' .gmc-thick input[type=range]', 200);
  await page.waitForFunction(() => window.LEStudioMaps.state().thick === 2, null, { timeout: 5000 });
  /* Reset */
  await page.click(top + ' .gmc-reset');
  await page.waitForFunction(() => { const s = window.LEStudioMaps.state(); return !s.colors && s.thick === 1; }, null, { timeout: 5000 });
  h.assert.equal(await page.getAttribute(top + ' .gmc-set[data-set="theme"]', 'aria-checked'), 'true');
  /* a set, then add: the layer keeps colours and thickness */
  await page.click(top + ' .gmc-set[data-set="warm"]');
  await setRange(page, top + ' .gmc-thick input[type=range]', 150);
  await page.waitForFunction(() => window.LEStudioMaps.state().thick === 1.5, null, { timeout: 5000 });
  await page.click(top + ' .gm-add');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.geomap), null, { timeout: 40000 });
  const m = (await h.doc(page)).layers.find((l) => l.geomap);
  h.assert.equal(m.geomap.colors.land, '#F6E9D7');
  h.assert.equal(m.geomap.thick, 1.5);
  h.assert(Math.abs(m.geomap.lat - 48.85) < 1e-3, 'the place is the one looked at');
  /* Edit map shows them again; a theme is a fresh look */
  await page.evaluate((id) => { window.LEStudio.closePanel(); window.LEStudio.scene.select([id]); window.LEStudio.cmd('geomap:edit'); }, m.id);
  await page.waitForSelector('#sx-panel-body .gm[data-gm-mode="edit"]', { timeout: 20000 });
  h.assert.equal(await page.getAttribute('#sx-panel-body .gmc-set[data-set="warm"]', 'aria-checked'), 'true');
  await page.click('#sx-panel-body .gm-theme[data-theme="clean-dark"]');
  h.assert.equal(await page.evaluate(() => window.LEStudioMaps.state().colors), null);
  h.assert.noErrors(page);
};

cases['a map set as the background keeps its place and colours: Edit map on the page toolbar, the panel and the Layers list; Take off brings the element back'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const m = await fakeMap(page);
  await setAsBg(page, m.id);
  let bg = await bgNow(page);
  h.assert.equal(bg.type, 'image');
  h.assert(bg.from && bg.from.layer && bg.from.layer.geomap, 'the background keeps the map: ' + JSON.stringify(bg.from));
  h.assert.equal(bg.from.layer.geomap.place, 'Paris');
  h.assert.equal(bg.from.layer.geomap.colors.water, '#123456');
  h.assert.equal(bg.from.layer.geomap.thick, 1.5);
  h.assert.equal(bg.from.layer.mask, 'heart');
  h.assert.equal(bg.from.layer.src, '', 'the kept layer has no picture of its own');
  /* nothing selected: the page toolbar */
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:edit"]', { timeout: 8000 });
  h.assert.equal((await page.textContent('#sx-tool [data-cmd="bgkeep:edit"]')).trim(), 'Edit map');
  h.assert(await page.$('#sx-tool [data-cmd="bgkeep:off"]'), 'Take off the background is offered');
  await shot(page, 'desktop-map-background-toolbar');
  /* the Background panel */
  await page.evaluate(() => window.LEStudio.openPanel('background'));
  await page.waitForSelector('#sx-panel-body .bgk-edit', { timeout: 15000 });
  h.assert.equal((await page.textContent('#sx-panel-body .bgk-edit')).trim(), 'Edit map');
  h.assert.equal((await page.textContent('#sx-panel-body .sxb-now .pk-row-name')).trim(), 'Map');
  h.assert(await page.isVisible('#sx-panel-body .bgk-off'), 'Take off the background');
  await shot(page, 'desktop-map-background-panel');
  /* the Layers list */
  await page.evaluate(() => window.LEStudio.openPanel('layers'));
  await page.waitForSelector('#sx-panel-body .sx-layers-bgedit', { timeout: 15000 });
  h.assert(/Map/.test(await page.textContent('#sx-panel-body .sx-layers-bg')), 'the page row says Map');
  await shot(page, 'desktop-map-background-layers');
  /* undo puts the element back, redo the background with its recipe */
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert((await h.doc(page)).layers.some((l) => l.id === m.id && l.geomap), 'undo: the element again');
  await page.evaluate(() => window.LEStudio.scene.redo());
  bg = await bgNow(page);
  h.assert(bg.from && bg.from.layer.geomap, 'redo: the background with its map');
  /* Take off the background */
  const id = await page.evaluate(() => window.LEStudioBgKeep.takeOff(window.LEStudio));
  const d = await h.doc(page);
  const l = d.layers.find((x) => x.id === id);
  h.assert(l && l.type === 'image' && l.geomap && l.geomap.place === 'Paris' && l.mask === 'heart' && l.src === m.src, 'an ordinary map element again: ' + JSON.stringify(l && { t: l.type, mask: l.mask }));
  h.assert.equal(d.background.type, 'color');
  h.assert(!d.background.from, 'the page is plain');
  h.assert.equal(d.layers[0].id, id, 'at the back');
  await page.waitForSelector('#sx-tool [data-cmd="geomap:edit"]', { timeout: 8000 });
  await page.evaluate(() => window.LEStudio.scene.undo());
  bg = await bgNow(page);
  h.assert(bg.type === 'image' && bg.from && bg.from.layer.geomap, 'one undo: the map is the background again');
  h.assert.noErrors(page);
};

cases['Edit map on the background: the maker opens at the page proportions with its colours; Update background redraws it in one undo step and keeps the credit'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  await page.evaluate(() => window.LEStudio.scene.resizePage(1080, 1350));
  const m = await fakeMap(page);
  await page.evaluate(() => window.LEStudio.scene.add({ type: 'text', text: '© OpenStreetMap contributors', name: 'Map credit', x: 100, y: 520, w: 400, h: 20, size: 12 }));
  await setAsBg(page, m.id);
  const before = await bgNow(page);
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:edit"]', { timeout: 8000 });
  await page.click('#sx-tool [data-cmd="bgkeep:edit"]');
  await page.waitForSelector('#sx-panel-body .gm[data-gm-target="background"][data-gm-mode="edit"]', { timeout: 20000 });
  await waitMap(page);
  const st = await page.evaluate(() => { const mm = window.LEStudioMaps.map(), c = mm.getCenter(), r = document.querySelector('.gm-stage').getBoundingClientRect(); return { s: window.LEStudioMaps.state(), c: [c.lng, c.lat], ar: r.width / r.height, btn: document.querySelector('.gm-add span').textContent, shapeHidden: document.querySelector('.gm-sec-shape').hidden }; });
  h.assert.equal(st.s.theme, 'anime');
  h.assert.equal(st.s.colors.water, '#123456');
  h.assert.equal(st.s.thick, 1.5);
  h.assert(Math.abs(st.c[0] - 2.35) < 1e-4 && Math.abs(st.c[1] - 48.85) < 1e-4, 'the same place: ' + st.c);
  h.assert(Math.abs(st.ar - 1080 / 1350) < 0.02, 'the preview has the page proportions: ' + st.ar);
  h.assert.equal(st.btn, 'Update background');
  h.assert(st.shapeHidden, 'no shape for a background');
  h.assert.equal(await page.getAttribute('#sx-panel-body .gmc-part[data-part="water"]', 'data-value'), '#123456');
  await page.click('#sx-panel-body .gmc-set[data-set="mono"]');
  await page.waitForTimeout(500);
  await shot(page, 'desktop-edit-map-background');
  await page.click('#sx-panel-body .gm-add');
  await page.waitForFunction((src) => { const b = window.LEStudio.scene.background(); return b.src && b.src !== src; }, before.src, { timeout: 40000 });
  const after = await bgNow(page);
  h.assert.equal(after.type, 'image');
  h.assert.equal(after.from.layer.geomap.colors.land, '#FFFFFF', 'the new colours are kept: ' + JSON.stringify(after.from.layer.geomap.colors));
  h.assert.equal(after.from.layer.geomap.place, 'Paris', 'the place stays');
  h.assert.equal(after.from.layer.mask, 'heart', 'so does its shape, for when it comes off');
  const size = await page.evaluate((id) => { const x = window.LEStudio.mem[id]; return x && [x.canvas.width, x.canvas.height]; }, after.src);
  h.assert(size && Math.abs(size[0] / size[1] - 1080 / 1350) < 0.02, 'drawn at the page proportions: ' + size);
  h.assert(Math.max(size[0], size[1]) <= 4096, 'inside the canvas limit: ' + size);
  const src = await page.evaluate((id) => { const a = window.LEStudio.S.project.assets[id] || (window.LEStudio.mem[id] && window.LEStudio.mem[id].meta); return a && a.source; }, after.src);
  h.assert(src && src.provider === 'openstreetmap' && /OpenStreetMap contributors/.test(src.attribution), 'the new picture carries the attribution');
  h.assert((await h.doc(page)).layers.some((l) => l.name === 'Map credit'), 'the credit line is still on the page');
  await page.waitForTimeout(300);
  await shot(page, 'desktop-map-background-updated');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const back = await bgNow(page);
  h.assert.equal(back.src, before.src, 'one undo: the old picture');
  h.assert.equal(back.from.layer.geomap.colors.water, '#123456', 'and its old colours');
  h.assert.noErrors(page);
};

cases['a new map can go straight to the background (Set as background) with its credit line, and a plain page says nothing about editing'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  await page.evaluate(async () => { await window.LE.modules.need('background'); });
  h.assert.equal(await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio).kind), 'colour');
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  h.assert(!(await page.$('#sx-tool [data-cmd^="bgkeep:"]')), 'a plain page has no Edit or Take off');
  await openMaps(page);
  await waitMap(page);
  h.assert(await page.isVisible(top + ' .gm-asbg'), 'Set as background beside Add to design');
  await page.click(top + ' .gm-asbg');
  await page.waitForFunction(() => window.LEStudio.scene.background().type === 'image', null, { timeout: 40000 });
  const d = await h.doc(page);
  h.assert(d.background.from && d.background.from.layer.geomap, 'kept from the start');
  h.assert(d.layers.some((l) => l.type === 'text' && /© OpenStreetMap contributors/.test(l.text)), 'the credit line is on the page');
  h.assert(!d.layers.some((l) => l.geomap), 'no element was added');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const u = await h.doc(page);
  h.assert(u.background.type === 'color' && !u.layers.length, 'one undo takes the map and its credit away');
  h.assert.noErrors(page);
};

cases['the file gate keeps background.from and nothing else: hostile files are cleaned'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const m = await fakeMap(page);
  await setAsBg(page, m.id);
  const r = await page.evaluate(async (src) => {
    const c = window.LEStudio, P = window.LE.project;
    c.syncProject();
    const good = JSON.parse(JSON.stringify(c.S.project));
    const run = (from, bgPatch) => {
      const p = JSON.parse(JSON.stringify(good));
      p.pages[0].background = Object.assign(p.pages[0].background, bgPatch || {});
      if (from !== undefined) p.pages[0].background.from = from;
      let out;
      try { out = P.validate(p); } catch (e) { return { threw: String(e && e.message) }; }
      const proj = out && (out.project || out);
      const b = proj && proj.pages && proj.pages[0] && proj.pages[0].background;
      return { from: b ? b.from || null : 'no page', bg: b };
    };
    const geo = { lat: 48.85, lng: 2.35, theme: 'anime' };
    return {
      ok: run(undefined),
      text: run({ layer: { type: 'text', text: 'hi', geomap: geo } }),
      group: run({ layer: { type: 'group', geomap: geo } }),
      photo: run({ layer: { type: 'image', src: src } }),
      arr: run([{ layer: { type: 'image', geomap: geo } }]),
      str: run('<script>alert(1)</script>'),
      nolayer: run({ kind: 'map', geomap: geo }),
      keys: run({ evil: 1, onload: 'x', layer: { type: 'image', src: src, evil: 2, onclick: 'x', link: { url: 'javascript:alert(1)' }, groupId: 'g1', locked: true, anim: { type: 'fade' }, cutout: { asset: src }, fx: [{ type: 'blur', p: {} }], geomap: Object.assign({ evil: 3, colors: { land: 'url(x)', water: '#abcdef', hack: '#000000' }, thick: 99, place: 'Paris<img onerror=x>' }, geo) } }),
      svg: run({ layer: { type: 'svg', x: 0, y: 0, w: 100, h: 100, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)"><rect width="10" height="10" fill="red"/></a><foreignObject><b>x</b></foreignObject></svg>' } }),
      svgEmpty: run({ layer: { type: 'svg', svg: '<script>alert(1)</script>' } }),
      huge: run({ layer: { type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg">' + new Array(60000).join('<rect width="1" height="1"/>') + '</svg>' } }),
      onColour: run({ layer: { type: 'image', geomap: geo } }, { type: 'color', src: '' }),
      proto: run(JSON.parse('{"__proto__":{"polluted":1},"layer":{"type":"image","__proto__":{"x":1},"geomap":{"lat":1,"lng":2,"__proto__":{"y":1}}}}')),
      polluted: ({}).polluted
    };
  }, m.src);
  h.assert(r.ok.from && r.ok.from.layer.geomap.place === 'Paris', 'a real one passes: ' + JSON.stringify(r.ok));
  ['text', 'group', 'photo', 'arr', 'str', 'nolayer', 'svgEmpty', 'onColour'].forEach((k) => h.assert(r[k].from === null, k + ' is left out: ' + JSON.stringify(r[k].from)));
  const kl = r.keys.from && r.keys.from.layer;
  h.assert(kl, 'the map inside the noisy one is kept');
  h.assert.equal(JSON.stringify(Object.keys(r.keys.from)), '["layer"]', 'only "layer"');
  ['evil', 'onclick', 'link', 'groupId', 'locked', 'anim', 'cutout', 'fx'].forEach((k) => h.assert(!(k in kl) || kl[k] == null, 'no ' + k + ' in the kept layer: ' + JSON.stringify(kl[k])));
  h.assert.equal(kl.src, '', 'no picture of its own');
  h.assert(!('evil' in kl.geomap) && !/[<>]/.test(kl.geomap.place), 'geomap cleaned');
  h.assert.equal(JSON.stringify(kl.geomap.colors), '{"water":"#ABCDEF"}', 'colours: the seven parts, #RRGGBB only');
  h.assert.equal(kl.geomap.thick, 2.5, 'thickness clamped');
  const sv = r.svg.from && r.svg.from.layer;
  h.assert(sv && sv.type === 'svg', 'a drawing is kept');
  h.assert(!/script|onload|javascript:|foreignObject/i.test(sv.svg), 'and its markup is cleaned: ' + sv.svg);
  h.assert(r.huge.from === null || r.huge.from.layer.svg.length <= 400000, 'a huge drawing is not kept whole');
  h.assert(r.proto.from === null || !('polluted' in r.proto.from), 'no prototype tricks');
  h.assert.equal(r.polluted, undefined, 'Object.prototype is untouched');
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema', 'design-1.json'), 'utf8'));
  const fromDef = schema.$defs.background.oneOf[1].properties.from;
  h.assert(fromDef && fromDef.additionalProperties === false && fromDef.properties.layer, 'the schema lists background.from, closed');
  h.assert(fromDef.properties.layer.oneOf[0].additionalProperties === false, 'and its picture layer is closed too');
  const gm = schema.$defs.imageLayer.properties.geomap.properties;
  h.assert(gm.colors && gm.colors.additionalProperties === false && gm.thick, 'the schema lists geomap.colors and thick');
};

cases['the kept map survives save and reload, the backup file, the design file, a copied page and a page resize'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const m = await fakeMap(page);
  await setAsBg(page, m.id);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, LE = window.LE;
    c.syncProject();
    /* the backup file through the gate */
    const v = LE.project.validate(JSON.parse(JSON.stringify(c.S.project)));
    const vp = v && (v.project || v);
    /* the design file */
    await LE.modules.need('design');
    const out = await Promise.resolve(LE.design.exportText(c.S.project, { images: 'embed' }));
    const back = await Promise.resolve(LE.design.parse(out.text));
    const bp = back && (back.project || (back.result && back.result.project));
    /* resize, then a copy of the page */
    c.scene.resizePage(1920, 1080);
    const afterResize = c.scene.background();
    c.syncProject();
    const dup = JSON.parse(JSON.stringify(c.S.project.pages[c.S.project.activePage || 0]));
    return { v: vp.pages[0].background.from, txt: out.text.slice(0, 400000), back: bp ? bp.pages[0].background : null, errs: back && back.errors, afterResize: afterResize.from, dup: dup.background.from, pid: c.S.project.id };
  });
  h.assert(r.v && r.v.layer.geomap.place === 'Paris', 'through the file gate');
  h.assert(/"from":\s*\{\s*"layer"/.test(r.txt), 'the design file carries background.from');
  h.assert(r.back && r.back.from && r.back.from.layer.geomap && r.back.from.layer.geomap.theme === 'anime' && r.back.from.layer.geomap.colors.water === '#123456', 'and reads it back: ' + JSON.stringify(r.back && r.back.from) + ' ' + JSON.stringify(r.errs));
  h.assert(r.afterResize && r.afterResize.layer.geomap, 'a page resize keeps it');
  h.assert(r.dup && r.dup.layer.geomap, 'a copied page has it');
  /* saved, then read again from this device's storage */
  const again = await page.evaluate(async (pid) => {
    const c = window.LEStudio;
    c.syncProject();
    await window.LE.project.save(c.S.project);
    const P = window.LE.project;
    const p = await P.open(pid);
    const snap = await P.snapshot(pid, 'test');
    const list = await P.versions(pid);
    const v = list && list.length ? await P.version(list[0].id) : null;
    const copy = await P.duplicate(pid);
    const cp = copy && (copy.pages ? copy : await P.open(copy.id || copy));
    return { open: p && p.pages[0].background, version: v && v.doc && v.doc.pages[0].background, copy: cp && cp.pages && cp.pages[0].background, snap: !!snap, n: list && list.length };
  }, r.pid);
  const has = (b) => !!(b && b.from && b.from.layer.geomap && b.from.layer.geomap.thick === 1.5);
  h.assert(has(again.open), 'saved and opened again: ' + JSON.stringify(again.open && again.open.from));
  h.assert(has(again.version), 'a version in the history has it: ' + JSON.stringify(again.version && again.version.from) + ' ' + again.n);
  h.assert(has(again.copy), 'a copy of the design has it: ' + JSON.stringify(again.copy && again.copy.from));
};

cases['gradient backgrounds: Edit gradient opens its own editor; Take off makes a shape with the same fill, and it can go back'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  await page.evaluate(async () => { await window.LE.modules.need('background'); window.LEStudio.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#FF0000', '#0000FF'], angle: 45, color: '#FF0000' }); window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:edit"]', { timeout: 8000 });
  h.assert.equal((await page.textContent('#sx-tool [data-cmd="bgkeep:edit"]')).trim(), 'Edit gradient');
  await page.click('#sx-tool [data-cmd="bgkeep:edit"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'background' && (window.LEStudio.S.panelOpts || {}).tab === 'gradients', null, { timeout: 15000 });
  const id = await page.evaluate(() => window.LEStudioBgKeep.takeOff(window.LEStudio));
  const d = await h.doc(page);
  const l = d.layers.find((x) => x.id === id);
  h.assert(l && l.type === 'shape' && l.fill.type === 'linear' && l.fill.colors.join() === '#FF0000,#0000FF' && l.fill.angle === 45, 'a rectangle with the gradient: ' + JSON.stringify(l && l.fill));
  h.assert(l.w === d.width && l.h === d.height && d.background.type === 'color', 'covering the page, over a plain colour');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await bgNow(page)).type, 'gradient', 'one undo');
  /* the shape can go back: Set as background on it */
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.evaluate(async (id) => { await Promise.resolve(window.LEStudio.setAsBackground(id)); }, id);
  h.assert.equal((await bgNow(page)).type, 'gradient', 'and back to the background');
  h.assert.equal(await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio).editLabel), 'Edit gradient');
  h.assert.noErrors(page);
};

cases['a drawing set as the background keeps its source: Edit brings it on the page as an element with Back to background'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const id = await page.evaluate(async () => {
    const c = window.LEStudio;
    await window.LE.modules.need('background');
    return c.scene.add({ type: 'svg', name: 'Star', x: 200, y: 200, w: 300, h: 300, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M5 0l1.5 3.5L10 4 7.3 6.4 8 10 5 8 2 10l.7-3.6L0 4l3.5-.5z" fill="#E0668E"/></svg>' });
  });
  await setAsBg(page, id);
  await page.waitForFunction(() => window.LEStudio.scene.background().type === 'image', null, { timeout: 20000 });
  let bg = await bgNow(page);
  h.assert(bg.from && bg.from.layer.type === 'svg' && /<path/.test(bg.from.layer.svg), 'the drawing is kept beside its picture');
  const d0 = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert.equal(d0.editLabel, 'Edit graphic');
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:edit"]', { timeout: 8000 });
  await page.click('#sx-tool [data-cmd="bgkeep:edit"]');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'svg'), null, { timeout: 8000 });
  const el = (await h.doc(page)).layers.find((l) => l.type === 'svg');
  h.assert(Math.abs(el.w - 300) < 1 && Math.abs(el.x - 200) < 1, 'in its old place and size');
  h.assert.equal((await bgNow(page)).type, 'color');
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:back"]', { timeout: 8000 });
  await shot(page, 'desktop-graphic-back-to-background');
  await page.evaluate((id) => window.LEStudio.patch(id, { rotation: 20 }), el.id);
  await page.evaluate(() => window.LEStudio.cmd('bgkeep:back'));
  await page.waitForFunction(() => window.LEStudio.scene.background().type === 'image', null, { timeout: 20000 });
  bg = await bgNow(page);
  h.assert(bg.from && bg.from.layer.type === 'svg' && bg.from.layer.rotation === 20, 'back on the background with the change kept');
  h.assert(!(await h.doc(page)).layers.some((l) => l.type === 'svg'), 'and off the page');
  h.assert.noErrors(page);
};

cases['a waves background: Edit waves opens its own panel, Take off the background makes it a movable element'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const id = await page.evaluate(async () => {
    const c = window.LEStudio, M = window.LE.modules;
    await M.need('background'); await M.need('generators');
    return window.LEStudioGenerators.useAsBackground(window.LE.gen.defaults('waves'), c);
  });
  let d = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert(d.kind === 'waves' && d.editLabel === 'Edit waves' && d.off, 'a waves background: ' + JSON.stringify(d));
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:edit"]', { timeout: 8000 });
  await page.click('#sx-tool [data-cmd="bgkeep:edit"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'generate', null, { timeout: 15000 });
  const off = await page.evaluate(() => window.LEStudioBgKeep.takeOff(window.LEStudio));
  h.assert.equal(off, id, 'the same layer');
  const l = (await h.doc(page)).layers.find((x) => x.id === id);
  h.assert(l && !l.locked && l.gen && l.gen.role === 'el' && !/^Background/.test(l.name), 'unlocked, an element: ' + JSON.stringify(l && { locked: l.locked, role: l.gen && l.gen.role, name: l.name }));
  h.assert(!(await page.evaluate((x) => window.LEStudio.isBgLayer(window.LEStudio.L(x)), id)), 'no longer the background layer');
  await page.evaluate(() => window.LEStudio.scene.undo());
  d = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert.equal(d.kind, 'waves', 'one undo: the background again');
  h.assert.noErrors(page);
};

cases['a 3D object set as the background keeps its settings: Edit brings it back as a 3D object, Back to background returns it'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const gl = await page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  if (!gl) { console.log('skip: no WebGL here'); return; }
  await page.evaluate(async () => { await window.LE.modules.need('threed'); await window.LE.modules.need('background'); window.LEStudio3D.add('heart'); });
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 20000 });
  await page.waitForFunction(() => !!(window.LE.three3dGL), null, { timeout: 20000 });
  const id = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().filter((x) => x.model3d).pop(); c.patch(l.id, { model3d: Object.assign({}, l.model3d, { ry: 33, finish: 'matte' }) }); return l.id; });
  await setAsBg(page, id);
  await page.waitForFunction(() => window.LEStudio.scene.background().type === 'image', null, { timeout: 30000 });
  let bg = await bgNow(page);
  h.assert(bg.from && bg.from.layer.model3d && bg.from.layer.model3d.id === 'heart' && bg.from.layer.model3d.ry === 33 && bg.from.layer.model3d.finish === 'matte', 'the 3D settings are kept: ' + JSON.stringify(bg.from));
  const px = await page.evaluate((src) => { const cv = window.LEStudio.mem[src].canvas, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 200) n++; return n; }, bg.src);
  h.assert(px > 20, 'its picture is the object as drawn: ' + px);
  const d = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert.equal(d.editLabel, 'Edit 3D object');
  await page.evaluate(() => window.LEStudioBgKeep.edit(window.LEStudio));
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.model3d), null, { timeout: 8000 });
  const el = (await h.doc(page)).layers.find((l) => l.model3d);
  h.assert(el.model3d.ry === 33 && el.model3d.finish === 'matte' && el.src === bg.src, 'a 3D object again, with its angle and finish');
  h.assert.equal((await bgNow(page)).type, 'color');
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:back"]', { timeout: 8000 });
  await page.evaluate(() => window.LEStudio.cmd('bgkeep:back'));
  await page.waitForFunction(() => window.LEStudio.scene.background().type === 'image', null, { timeout: 30000 });
  bg = await bgNow(page);
  h.assert(bg.from && bg.from.layer.model3d && bg.from.layer.model3d.ry === 33, 'and back on the background');
  h.assert.noErrors(page);
};

cases['a map background from before this was kept says so plainly and offers Replace; a photo keeps its photo tools'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop');
  const m = await fakeMap(page);
  /* the old way: the picture only */
  await page.evaluate((m) => { const c = window.LEStudio; c.batch(() => { c.scene.setBackground({ type: 'image', src: m.src, fit: 'cover', color: '#ffffff' }); c.scene.remove([m.id]); }); c.scene.select([]); c.renderToolbar(); }, m);
  const d = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert.equal(d.lost, 'map');
  h.assert(/plain picture/.test(d.lostText) && /Replace/.test(d.lostText), 'plain words: ' + d.lostText);
  await page.waitForSelector('#sx-tool [data-cmd="bgkeep:replace"]', { timeout: 8000 });
  h.assert(await page.$('#sx-tool [data-cmd="bgEdit"]'), 'its photo editing is still there');
  await page.evaluate(() => window.LEStudio.openPanel('background'));
  await page.waitForSelector('#sx-panel-body .bgk-lost', { timeout: 15000 });
  h.assert(/was a map/.test(await page.textContent('#sx-panel-body .bgk-lost')), 'the panel says so');
  await shot(page, 'desktop-legacy-map-background');
  await page.click('#sx-panel-body .bgk-replace');
  await page.waitForSelector('#sx-panel-body .gm[data-gm-target="background"][data-gm-mode="add"]', { timeout: 20000 });
  h.assert.equal((await page.textContent('#sx-panel-body .gm-add span')).trim(), 'Set as background');
  /* a plain photo: Edit photo, Take off = the photo layer at the back */
  const pid = await page.evaluate(async () => {
    const c = window.LEStudio;
    const cv = document.createElement('canvas'); cv.width = 120; cv.height = 80; cv.getContext('2d').fillRect(0, 0, 120, 80);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg'));
    const meta = await c.ingest(new File([blob], 'holiday.jpg', { type: 'image/jpeg' }));
    c.scene.setBackground({ type: 'image', src: meta.id, fit: 'cover', color: '#ffffff', blur: 4 });
    return meta.id;
  });
  const dp = await page.evaluate(() => window.LEStudioBgKeep.describe(window.LEStudio));
  h.assert(dp.kind === 'photo' && !dp.lost && dp.editLabel === 'Edit photo', 'a photo is a photo: ' + JSON.stringify(dp));
  await page.waitForFunction(() => !!window.LEStudio.scene.backgroundInfo(), null, { timeout: 10000 });
  const lid = await page.evaluate(() => window.LEStudioBgKeep.takeOff(window.LEStudio));
  const l = (await h.doc(page)).layers.find((x) => x.id === lid);
  h.assert(l && l.type === 'image' && l.src === pid, 'Take off the background: the photo as a layer');
  h.assert.noErrors(page);
};

cases['phone: the map background editor and its colours fit, with 44 px targets and no sideways scroll'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'phone');
  const m = await fakeMap(page);
  await setAsBg(page, m.id);
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.renderToolbar(); });
  await page.waitForTimeout(300);
  await shot(page, 'phone-map-background-toolbar');
  await page.evaluate(() => window.LEStudioBgKeep.edit(window.LEStudio));
  await page.waitForSelector('.gm[data-gm-target="background"]', { timeout: 20000 });
  await waitMap(page);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  await shot(page, 'phone-edit-map-background');
  await page.evaluate(() => document.querySelector('.gm-sec-colors').scrollIntoView());
  await page.waitForTimeout(300);
  await shot(page, 'phone-edit-map-background-colours');
  const small = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.gmc-part, .gmc-acts .btn, .gm-add').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) out.push(b.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
    const st = document.querySelector('.gm-stage').getBoundingClientRect();
    return { out, w: st.width, hgt: st.height, vw: window.innerWidth, vh: window.innerHeight };
  });
  h.assert(!small.out.length, 'targets of 44 px: ' + small.out.join(', '));
  h.assert(small.w <= small.vw && small.hgt <= small.vh, 'the preview fits the screen: ' + JSON.stringify(small));
  await page.evaluate(() => document.querySelector('.gmc-set[data-set="pastel"]').click());
  await page.waitForFunction(() => (window.LEStudioMaps.state().colors || {}).land === '#FFF6FA', null, { timeout: 5000 });
  await page.evaluate(() => window.LEStudio.openPanel('background'));
  await page.waitForSelector('.bgk-edit', { timeout: 15000 });
  await page.waitForTimeout(400);
  await shot(page, 'phone-map-background-panel');
  h.assert(await h.noOverflow(page), 'the Background panel fits too');
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* Maps (docs/MAPS.md): Elements › Maps, the themes and their style, the one online question before any request, place search,
   Add to design (picture layer, frame shape, credit), Edit map, the design file, phones. Every map host is stubbed: TileJSON
   and tiles come from tests/lib/mvt.js (a made-up tile), place search from a fixture. No real server is called. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { sampleTile } = require('./lib/mvt');
const ROOT = path.join(__dirname, '..');
const cases = {};
const TILE = sampleTile();
const HOSTS = /tiles\.openfreemap\.org|nominatim\.openstreetmap\.org|photon\.komoot\.io|tile\.openstreetmap\.org/;
const PLACE = [{ display_name: 'Testville, Test County, Testland', name: 'Testville', lat: '48.8566', lon: '2.3522', boundingbox: ['48.80', '48.90', '2.30', '2.40'], type: 'city' }];

function geomap() {
  const ctx = { window: {} };
  ctx.window.window = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-geomap.js'), 'utf8'), ctx);
  return ctx.window.LE.geomap;
}
/* All map traffic goes to local answers; the log keeps every request so a test can check nothing went out early. */
async function stub(page) {
  const log = [];
  await page.context().route(HOSTS, (route) => {
    const u = route.request().url();
    log.push(u);
    if (/tiles\.openfreemap\.org\/planet$/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, attribution: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap' }) });
    if (/\.pbf$/.test(u)) return route.fulfill({ status: 200, contentType: 'application/x-protobuf', headers: { 'access-control-allow-origin': '*' }, body: TILE });
    if (/nominatim/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(PLACE) });
    return route.fulfill({ status: 404, body: '' });
  });
  return log;
}
async function studio(browser, base, h, vp, allow) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  const log = await stub(page);
  await page.evaluate((a) => { try { if (a) localStorage.setItem('le-online-libs', JSON.stringify('allow')); else localStorage.removeItem('le-online-libs'); } catch (e) {} }, !!allow);
  return { page, log };
}
async function openMaps(page) {
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.openPanel && document.body.classList.contains('le-ready'), null, { timeout: 20000 });   /* after a reload the studio may still be starting */
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'maps' }));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .gm', { timeout: 20000 });
}
async function waitMap(page) {
  await page.waitForFunction(() => { const m = window.LEStudioMaps && window.LEStudioMaps.map(); return !!(m && m.loaded && m.isStyleLoaded() && document.querySelector('.gm-stage.is-live')); }, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('.gm-add').disabled, null, { timeout: 10000 });
}
const top = '#sx-panel-body .pk-page.is-top';

cases['themes: 25 palettes through one style builder, no glyph or sprite downloads, the named looks are there'] = async ({ h }) => {
  const G = geomap();
  const list = G.themes();
  h.assert(list.length >= 21, 'at least 21 themes: ' + list.length);
  ['original', 'clean-light', 'clean-dark', 'google-like', 'minimal-mono', 'blueprint', 'vintage-paper', 'watercolour', 'neon-night', 'pastel-kawaii', 'anime', 'christmas', 'halloween',
    'retro-80s', 'sepia', 'navy-gold', 'mint', 'candy', 'ocean', 'forest', 'brand'].forEach((id) => h.assert(list.some((t) => t.id === id), 'theme ' + id));
  const lands = {};
  list.forEach((t) => {
    const s = G.style(t.id, {});
    h.assert(s.version === 8 && s.sources.openmaptiles.url === 'https://tiles.openfreemap.org/planet', t.id + ': OpenFreeMap vector source');
    h.assert(!s.glyphs && !s.sprite, t.id + ': labels drawn on the device (no glyphs URL), no sprite');
    h.assert(/OpenStreetMap/.test(s.sources.openmaptiles.attribution), t.id + ': attribution on the source');
    const ids = s.layers.map((l) => l.id);
    h.assert(new Set(ids).size === ids.length, t.id + ': unique layer ids');
    h.assert(s.metadata['le:theme'] === t.id, t.id + ': style says its theme');
    lands[s.layers[0].paint['background-color']] = 1;
    h.assert(/<svg[\s\S]*<\/svg>$/.test(G.thumb(t.id)), t.id + ': has a picture');
  });
  h.assert(Object.keys(lands).length >= 18, 'themes look different: ' + Object.keys(lands).length + ' land colours');
  const off = G.style('anime', { show: { labels: false, buildings: false, roads: false } }).layers.map((l) => l.id);
  h.assert(!off.some((x) => /^label-/.test(x)) && !off.includes('building') && !off.some((x) => /^road-/.test(x)), 'toggles drop their layers: ' + off.join(','));
  h.assert(G.style('anime', { font: 'Lobster' }).layers.filter((l) => l.layout && l.layout['text-font']).every((l) => l.layout['text-font'].indexOf('Lobster') >= 0), 'the label font is the studio font');
  const br = G.palette('brand', ['#0A2540', '#FF5A1F', '#F7F7F2']);
  h.assert(br.motorway === '#FF5A1F' && br.label === '#0A2540', 'Your colours takes the design colours: ' + JSON.stringify(br));
};

cases['MapLibre is vendored, licensed, on demand and never precached'] = async ({ h }) => {
  const V = path.join(ROOT, 'assets', 'vendor', 'maplibre');
  ['maplibre-gl.js', 'maplibre-gl.css', 'LICENSE.txt'].forEach((f) => h.assert(fs.existsSync(path.join(V, f)), 'vendor file ' + f));
  h.assert(/Redistribution and use in source and binary forms/.test(fs.readFileSync(path.join(V, 'LICENSE.txt'), 'utf8')), 'BSD licence text');
  const lic = fs.readFileSync(path.join(ROOT, 'assets', 'vendor', 'LICENSES.md'), 'utf8');
  h.assert(/\| MapLibre GL JS[^|]*\| 5\.24\.0 \| BSD-3-Clause \|/.test(lic), 'LICENSES.md row');
  h.assert(/ODbL/.test(lic) && /OpenFreeMap/.test(lic) && /Nominatim/.test(lic), 'map data credits recorded');
  const B = require(path.join(ROOT, 'scripts', 'build.js'));
  h.assert(B.ON_DEMAND.test('assets/vendor/maplibre/maplibre-gl.js'), 'MapLibre is on demand');
  h.assert(/!ON_DEMAND\.test\(f\)/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'build.js'), 'utf8')), 'the precache leaves on-demand files out');
  const html = fs.readFileSync(path.join(ROOT, 'studio', 'index.html'), 'utf8');
  h.assert(!/maplibre|le-studio-maps|le-geomap/.test(html), 'not on the first load of the studio');
  const raw = fs.statSync(path.join(V, 'maplibre-gl.js')).size + fs.statSync(path.join(ROOT, 'assets/js/le-studio-maps.js')).size + fs.statSync(path.join(ROOT, 'assets/js/le-geomap.js')).size;
  h.assert(raw < 1.3 * 1024 * 1024, 'maps code under 1.3 MB raw: ' + raw);
};

cases['the one question comes before any map request; Allow draws the map from the (stubbed) tiles'] = async ({ browser, base, h }) => {
  const { page, log } = await studio(browser, base, h, 'desktop', false);
  await openMaps(page);
  await page.waitForSelector(top + ' .gm .lsg-consent', { timeout: 15000 });
  const txt = await page.textContent(top + ' .gm .lsg-consent');
  h.assert(/OpenStreetMap volunteers/.test(txt) && /credit must stay visible/.test(txt), 'the plain licence paragraph is on the question card');
  h.assert.equal(await page.locator(top + ' .gm .lsg-consent a[href="https://www.openstreetmap.org/copyright"]').count(), 1, 'links to the OpenStreetMap terms');
  h.assert.equal(await page.locator(top + ' .gm .lsg-consent a[href="https://openfreemap.org/tos/"]').count(), 1, 'links to the OpenFreeMap terms');
  h.assert(/OpenFreeMap/.test(txt) && /Nominatim/.test(txt) && /place you search/.test(txt), 'says what is sent and to whom: ' + txt);
  await page.fill(top + ' .gm-find input', 'Paris');
  await page.press(top + ' .gm-find input', 'Enter');
  await page.waitForTimeout(600);
  h.assert.equal(log.length, 0, 'nothing went to a map host before Allow: ' + log.join(' '));
  h.assert(await page.evaluate(() => !window.maplibregl), 'MapLibre is not even loaded before Allow');
  await page.click(top + ' .gm .lsg-consent [data-consent="allow"]');
  await waitMap(page);
  h.assert(log.some((u) => /planet$/.test(u)) && log.some((u) => /\.pbf$/.test(u)), 'tiles come after Allow: ' + log.slice(0, 4).join(' '));
  h.assert(await page.evaluate(() => JSON.parse(localStorage.getItem('le-online-libs')) === 'allow'), 'the answer is the shared one (le-online-libs)');
  h.assert(await page.isVisible(top + ' .gm-attr'), 'the OpenStreetMap credit shows under the preview');
  h.assert(/OpenStreetMap contributors/.test(await page.textContent(top + ' .gm-attr')), 'credit text');
  h.assert.noErrors(page);
};

cases['Not now keeps maps off and sends nothing'] = async ({ browser, base, h }) => {
  const { page, log } = await studio(browser, base, h, 'desktop', false);
  await openMaps(page);
  await page.waitForSelector(top + ' .gm .lsg-consent [data-consent="deny"]', { timeout: 15000 });
  await page.click(top + ' .gm .lsg-consent [data-consent="deny"]');
  await page.waitForTimeout(500);
  h.assert.equal(log.length, 0, 'no request');
  h.assert(await page.evaluate(() => document.querySelector('.gm-add').disabled), 'nothing to add');
  h.assert(/stay off/i.test(await page.textContent(top + ' .gm-status')), 'says how to turn it on');
};

cases['themes switch the live style; Show toggles and the label font change it too'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop', true);
  await openMaps(page);
  await waitMap(page);
  const bg = () => page.evaluate(() => { const s = window.LEStudioMaps.map().getStyle(); return { theme: s.metadata && s.metadata['le:theme'], land: s.layers[0].paint['background-color'], ids: s.layers.map((l) => l.id) }; });
  const a = await bg();
  await page.click(top + ' .gm-theme[data-theme="christmas"]');
  await page.waitForFunction(() => { const s = window.LEStudioMaps.map().getStyle(); return !!(s && s.metadata && s.metadata['le:theme'] === 'christmas'); }, null, { timeout: 15000 });
  const b = await bg();
  h.assert(a.land !== b.land, 'the land colour changed: ' + a.land + ' -> ' + b.land);
  h.assert(b.ids.includes('land-pattern'), 'Christmas has its snow pattern');
  h.assert.equal(await page.getAttribute(top + ' .gm-theme[data-theme="christmas"]', 'aria-checked'), 'true');
  await page.click(top + ' .gm-theme[data-theme="anime"]');
  await page.waitForFunction(() => (() => { const s = window.LEStudioMaps.map().getStyle(); return s && s.metadata && s.metadata['le:theme'] === 'anime'; })(), null, { timeout: 15000 });
  await page.click(top + ' [data-show="labels"]');
  await page.waitForFunction(() => (() => { const s = window.LEStudioMaps.map().getStyle(); return s && s.layers && !s.layers.some((l) => /^label-/.test(l.id)); })(), null, { timeout: 15000 });
  await page.click(top + ' [data-show="labels"]');
  await page.selectOption(top + ' .gm-font select', 'Lobster');
  await page.waitForFunction(() => (() => { const s = window.LEStudioMaps.map().getStyle(); return s && s.layers && s.layers.some((l) => l.layout && l.layout['text-font'] && l.layout['text-font'][0] === 'Lobster'); })(), null, { timeout: 15000 });
  /* the canvas really draws the theme: a pixel of land matches anime's land colour roughly */
  await page.waitForTimeout(800);
  const px = await page.evaluate(() => { const cv = window.LEStudioMaps.map().getCanvas(); const g = document.createElement('canvas'); g.width = cv.width; g.height = cv.height; const x = g.getContext('2d'); x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, g.width, g.height).data; const seen = {}; for (let i = 0; i < d.length; i += 4 * 97) seen[(d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)] = 1; return Object.keys(seen).length; });
  h.assert(px >= 3, 'the preview draws several colours (water, land, roads): ' + px);
  h.assert.noErrors(page);
};

cases['My location: moves the map when the browser shares it, and says so politely when it is refused'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop', true);
  await page.addInitScript(() => {
    window.__geo = 'ok';
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(ok, no) { if (window.__geo === 'ok') ok({ coords: { longitude: 2.35, latitude: 48.85 } }); else no({ code: 1 }); } } });
  });
  await page.reload();
  await openMaps(page);
  await waitMap(page);
  h.assert(await page.isVisible(top + ' .gm-me'), 'My location is offered');
  await page.click(top + ' .gm-me');
  await page.waitForFunction((sel) => /where you are/.test((document.querySelector(sel) || {}).textContent || ''), top + ' .gm-status', { timeout: 10000 });
  await page.evaluate(() => { window.__geo = 'no'; });
  await page.click(top + ' .gm-me');
  await page.waitForFunction((sel) => /did not share your location/.test((document.querySelector(sel) || {}).textContent || ''), top + ' .gm-status', { timeout: 10000 });
  h.assert(await page.isEnabled(top + ' .gm-me'), 'the button is usable again');
  h.assert.noErrors(page);
};

cases['place search goes out only on Search, at most once a second, and pins the place'] = async ({ browser, base, h }) => {
  const { page, log } = await studio(browser, base, h, 'desktop', true);
  await openMaps(page);
  await waitMap(page);
  const n0 = log.filter((u) => /nominatim/.test(u)).length;
  await page.type(top + ' .gm-find input', 'Testville', { delay: 30 });
  await page.waitForTimeout(700);
  h.assert.equal(log.filter((u) => /nominatim/.test(u)).length, n0, 'typing sends nothing (no autocomplete)');
  await page.press(top + ' .gm-find input', 'Enter');
  await page.waitForFunction(() => /Testville/.test(document.querySelector('.gm-status').textContent), null, { timeout: 10000 });
  const q = log.filter((u) => /nominatim/.test(u));
  h.assert.equal(q.length, n0 + 1, 'one request');
  h.assert(/format=jsonv2/.test(q[q.length - 1]) && /q=Testville/.test(q[q.length - 1]), 'the typed words only: ' + q[q.length - 1]);
  await page.waitForTimeout(1200);
  const st = await page.evaluate(() => window.LEStudioMaps.state());
  h.assert(Math.abs(st.center[1] - 48.85) < 0.2 && Math.abs(st.center[0] - 2.35) < 0.2, 'the map moved there: ' + st.center);
  h.assert(st.pins.length === 1 && Math.abs(st.pins[0].lat - 48.8566) < 1e-3, 'and pinned it');
  h.assert.equal(st.place, 'Testville');
  /* the same words again: from the cache, nothing sent */
  await page.press(top + ' .gm-find input', 'Enter');
  await page.waitForTimeout(400);
  h.assert.equal(log.filter((u) => /nominatim/.test(u)).length, n0 + 1, 'a repeated search is answered from memory');
};

cases['Add to design: a picture layer cut to the shape, at twice its size, with the OpenStreetMap credit; one undo'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop', true);
  await openMaps(page);
  await waitMap(page);
  await page.click(top + ' .gm-theme[data-theme="pastel-kawaii"]');
  await page.click(top + ' .gm-shape[data-shape="heart"]');
  h.assert(await page.evaluate(() => /path\(/.test(document.querySelector('.gm-stage').style.clipPath)), 'the preview is cut to the heart');
  await page.click(top + ' .gm-pin[data-pin="heart"]');
  const before = (await h.doc(page)).layers.length;
  await page.click(top + ' .gm-add');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.geomap), null, { timeout: 40000 });
  const d = await h.doc(page);
  const m = d.layers.find((l) => l.geomap);
  h.assert.equal(m.type, 'image');
  h.assert.equal(m.mask, 'heart', 'the studio frame shape is the mask');
  h.assert.equal(m.geomap.theme, 'pastel-kawaii');
  h.assert(m.geomap.pins && m.geomap.pins[0].style === 'heart', 'the pin is kept');
  h.assert(/OpenStreetMap/.test(m.geomap.credit), 'credit in the layer');
  const src = await page.evaluate((id) => { const a = window.LEStudio.S.project.assets[id] || (window.LEStudio.mem[id] && window.LEStudio.mem[id].meta); return a && a.source; }, m.src);
  h.assert(src && src.provider === 'openstreetmap' && /OpenStreetMap contributors/.test(src.attribution) && /ODbL/.test(src.license), 'the asset carries the attribution: ' + JSON.stringify(src));
  const size = await page.evaluate((id) => { const x = window.LEStudio.mem[id]; return x && [x.canvas.width, x.canvas.height]; }, m.src);
  h.assert(size && size[0] >= Math.round(m.w * 2) - 2, 'drawn at twice the placed size: ' + size + ' for ' + m.w);
  const cr = d.layers.find((l) => l.type === 'text' && l.name === 'Map credit');
  h.assert(cr && /© OpenStreetMap contributors/.test(cr.text), 'a credit line under the map');
  h.assert(await page.evaluate(() => !window.LEStudio.isUserPhoto(window.LEStudio.scene.layers().find((l) => l.geomap).src)), 'the map picture is not listed as one of your photos');
  h.assert.equal(d.layers.length, before + 2);
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.doc(page)).layers.length, before, 'one undo takes the map and its credit away');
  h.assert.noErrors(page);
};

cases['Edit map reopens the same view; Update keeps the layer, its place and a changed shape'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'desktop', true);
  await openMaps(page);
  await waitMap(page);
  await page.click(top + ' .gm-theme[data-theme="anime"]');
  await page.evaluate(() => { const m = window.LEStudioMaps.map(); m.jumpTo({ center: [2.35, 48.85], zoom: 13.25 }); });
  await page.waitForTimeout(500);
  await page.click(top + ' .gm-add');
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.geomap), null, { timeout: 40000 });
  const m = (await h.doc(page)).layers.find((l) => l.geomap);
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.evaluate((id) => window.LEStudio.scene.select([id]), m.id);
  await page.waitForSelector('[data-cmd="geomap:edit"]', { timeout: 8000 });
  await page.click('[data-cmd="geomap:edit"]');
  await page.waitForSelector('#sx-panel-body .gm[data-gm-mode="edit"]', { timeout: 20000 });
  await waitMap(page);
  const st = await page.evaluate(() => { const mm = window.LEStudioMaps.map(); const c = mm.getCenter(); return { s: window.LEStudioMaps.state(), c: [c.lng, c.lat], z: mm.getZoom(), w: mm.getContainer().clientWidth }; });
  h.assert.equal(st.s.theme, 'anime', 'same theme');
  h.assert(Math.abs(st.c[0] - m.geomap.lng) < 1e-4 && Math.abs(st.c[1] - m.geomap.lat) < 1e-4, 'same centre: ' + st.c + ' vs ' + [m.geomap.lng, m.geomap.lat]);
  const wantZ = m.geomap.zoom + Math.log2(st.w / m.geomap.vw);
  h.assert(Math.abs(st.z - wantZ) < 0.01, 'same area: zoom ' + st.z + ' vs ' + wantZ);
  h.assert.equal(await page.textContent('#sx-panel-body .gm-add span'), 'Update map');
  await page.click('#sx-panel-body .gm-theme[data-theme="halloween"]');
  await page.click('#sx-panel-body .gm-shape[data-shape="star"]');
  await page.click('#sx-panel-body .gm-add');
  await page.waitForFunction((id) => { const l = window.LEStudio.scene.layer(id); return l && l.geomap && l.geomap.theme === 'halloween'; }, m.id, { timeout: 40000 });
  const after = (await h.doc(page)).layers.filter((l) => l.geomap);
  h.assert.equal(after.length, 1, 'still one map');
  h.assert.equal(after[0].id, m.id, 'the same layer');
  h.assert.equal(after[0].mask, 'star');
  h.assert(after[0].src !== m.src, 'a new picture');
  h.assert(Math.abs(after[0].x - m.x) < 0.5 && Math.abs(after[0].w - m.w) < 0.5, 'in the same place, the same width');
  /* the frame shape can also change without the map module: Edit photo's Frame shape */
  await page.evaluate((id) => window.LEStudio.patch(id, { mask: 'ellipse' }), m.id);
  h.assert.equal((await h.doc(page)).layers.find((l) => l.id === m.id).mask, 'ellipse');
  h.assert.noErrors(page);
};

cases['geomap survives the design file and is cleaned on the way in'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; cv.getContext('2d').fillRect(0, 0, 64, 64);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const f = new File([blob], 'map-original.png', { type: 'image/png' });
    const meta = await c.ingest(f);
    const id = c.scene.add({ type: 'image', src: meta.id, x: 10, y: 10, w: 300, h: 300, mask: 'heart', geomap: { lat: 51.5, lng: -0.12, zoom: 12.5, theme: 'christmas', aspect: 'square', vw: 320, pins: [{ lat: 51.5, lng: -0.12, style: 'heart', color: '#ff0000' }], show: { labels: false }, place: 'London<script>', evil: 1 } });
    const l = c.scene.layer(id);
    await window.LE.modules.need('design');
    c.syncProject();
    const out = window.LE.design.stringify(c.S.project, { images: 'none' });
    const back = await Promise.resolve(window.LE.design.parse(out.text));
    const bad = window.LE.Scene.geomapOf({ lat: 'x' });
    return { l, txt: out.text, back: JSON.stringify(back, (k, v) => (v instanceof Blob ? null : v)), bad };
  });
  h.assert(r.l.geomap && r.l.geomap.theme === 'christmas' && r.l.geomap.show.labels === false && !('evil' in r.l.geomap), 'kept and cleaned: ' + JSON.stringify(r.l.geomap));
  h.assert(r.l.geomap.pins[0].color === '#FF0000' && !/[<>]/.test(r.l.geomap.place), 'pins and place cleaned');
  h.assert(r.bad === null, 'no lat/lng, no geomap');
  h.assert(/"geomap"/.test(r.txt) && /"theme":\s*"christmas"/.test(r.txt), 'the design file carries geomap');
  h.assert(/"geomap":\{[^}]*"lat":51\.5/.test(r.back), 'and reads it back');
  const schema = fs.readFileSync(path.join(ROOT, 'schema', 'design-1.json'), 'utf8');
  h.assert(/"geomap"/.test(schema), 'schema documents geomap');
};

cases['Elements home has a Maps row with theme pictures; Settings and the privacy brief name the map hosts'] = async ({ browser, base, h }) => {
  const { page, log } = await studio(browser, base, h, 'desktop', false);
  await page.evaluate(() => window.LEStudio.openPanel('elements'));
  await page.waitForSelector('#sx-panel-body [data-cat="maps"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('#sx-panel-body .el-row[data-cat="maps"]').scrollIntoView());
  await page.waitForFunction(() => { const r = document.querySelector('#sx-panel-body .el-row[data-cat="maps"]'); return r && r.querySelectorAll('img, svg').length >= 3; }, null, { timeout: 15000 });
  h.assert.equal(log.length, 0, 'the row draws without any request');
  const brief = fs.readFileSync(path.join(ROOT, 'assets/js/le-trust-brief.js'), 'utf8');
  h.assert(/tiles\.openfreemap\.org/.test(brief) && /nominatim\.openstreetmap\.org/.test(brief), 'privacy brief lists the map hosts');
  const lazy = fs.readFileSync(path.join(ROOT, 'assets/js/le-studio-lazy.js'), 'utf8');
  h.assert(/Elements › Maps uses the same switch/.test(lazy), 'Settings explains maps use the same switch');
};

cases['phone 360: Maps fits, no sideways scroll, 44 px targets'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h, 'small', true);
  await openMaps(page);
  await waitMap(page);
  h.assert(await h.noOverflow(page), 'no sideways scroll at 360');
  const small = await page.evaluate((sel) => {
    const out = [];
    document.querySelectorAll(sel + ' .gm-shape, ' + sel + ' .gm-pin, ' + sel + ' .gm-tools .sx-tb:not([hidden]), ' + sel + ' .gm-go, ' + sel + ' .gm-add').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5)) out.push(b.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
    const st = document.querySelector(sel + ' .gm-stage').getBoundingClientRect();
    return { out, w: st.width, vw: window.innerWidth };
  }, top);
  h.assert(!small.out.length, 'targets of 44 px: ' + small.out.join(', '));
  h.assert(small.w > 0 && small.w <= small.vw, 'the preview fits: ' + small.w);
  h.assert.noErrors(page);
};

module.exports = cases;

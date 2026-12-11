'use strict';
/* Adding a photo to an open design (docs/PANELS.md, "Adding a photo"): it is always a new picture on top, never the
   background or a picture already there, whichever way it comes in; and every menu that lists photos shows it at once.
   Reported by the owner on an iPhone: "Adding photos in through gallery in a design is replacing the background" (a
   template's page-filling photo is a photo slot: with it selected, an added photo took its place) and "the menu does not
   initially show the added image; only reopening shows it" (the sheet dropped to its peek, and Elements › Photos was never
   drawn again). */
const { launchWebkit } = require('./lib/canvas-walk.js');
const cases = {};
const PHOTOS = '#sx-panel-body .ph-results [data-group="mine"]';

/* In the page: a picture file of one colour. */
function helpers() {
  window.__pic = async (name, col, w, h) => {
    const cv = document.createElement('canvas'); cv.width = w || 400; cv.height = h || 300;
    const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#fff'; x.fillRect(30, 30, 60, 40);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png'));
    return new File([b], name, { type: 'image/png' });
  };
  window.__buf = async (name, col, w, h) => { const f = await window.__pic(name, col, w, h); return [...new Uint8Array(await f.arrayBuffer())]; };
}
async function file(page, name, col, w, h) {
  const a = await page.evaluate((x) => window.__buf(...x), [name, col, w, h]);
  return { name, mimeType: 'image/png', buffer: Buffer.from(a) };
}
async function studio(browser, base, h, vp, opts) {
  const page = opts && opts.webkit ? await wk(browser, base) : await h.open(browser, base, opts && opts.init ? '/404-not-a-page' : '/studio/', vp);
  if (opts && opts.init) { await page.addInitScript(opts.init); page.errors.length = 0; await page.goto(base + '/studio/', { waitUntil: 'networkidle' }); }
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(helpers);
  await page.evaluate(() => { LEStudio.coach && LEStudio.coach('off'); LEStudio.newDesign(1080, 1350, 'Poster'); });
  await page.waitForTimeout(500);
  return page;
}
async function wk(browser, base) {
  const pw = require('playwright');
  const ctx = await browser.newContext(Object.assign({}, pw.devices['iPhone 13'], { viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  return page;
}
/* What is on the page when the photo comes. Each returns the layer that must not change (or null) with it selected. */
const START = {
  "a template's photo that fills the page, selected": async () => {
    const c = LEStudio, m = await c.ingest(await __pic('tpl.png', '#556', 1080, 1350));
    c.scene.add({ type: 'image', src: m.id, x: 0, y: 0, w: 1080, h: 1350, name: 'Photo', slot: { id: 'photo', label: 'Photo', photo: '' } });
    const id = c.scene.layers().slice(-1)[0].id;
    c.scene.add({ type: 'text', text: 'Hello', x: 100, y: 100, w: 600, h: 90, size: 80 });
    c.scene.select([id]);
    return id;
  },
  "a template's smaller photo, selected": async () => {
    const c = LEStudio, m = await c.ingest(await __pic('tpl2.png', '#565', 600, 600));
    c.scene.add({ type: 'image', src: m.id, x: 60, y: 60, w: 500, h: 500, name: 'Photo', slot: { id: 'photo', label: 'Photo', photo: '' } });
    const id = c.scene.layers().slice(-1)[0].id;
    c.scene.select([id]);
    return id;
  },
  'a design opened from a photo, with a shape on the photo': async () => {
    const c = LEStudio;
    await c.newFromPhoto(await __pic('base.png', '#722', 1080, 1350));
    const id = c.scene.layers()[0].id;
    c.patch(id, { mask: 'ellipse' });
    c.scene.select([id]);
    return id;
  },
  'a blank page': async () => null,
  'a colour background': async () => { LEStudio.scene.setBackground({ type: 'color', color: '#204060' }); return null; },
  'a gradient background': async () => { LEStudio.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#204060', '#f0c040'], angle: 30 }); return null; },
  'a photo (or map) background': async () => { const m = await LEStudio.ingest(await __pic('bg.png', '#345', 900, 1100)); LEStudio.scene.setBackground({ type: 'image', src: m.id, fit: 'cover', color: '#ffffff' }); return null; },
  'a photo selected': async () => { const c = LEStudio, m = await c.ingest(await __pic('one.png', '#272')); const id = c.placeImage(m.id); c.scene.select([id]); return id; },
  'text selected': async () => { const c = LEStudio; c.scene.add({ type: 'text', text: 'Hello', x: 100, y: 100, w: 600, h: 90, size: 80 }); const id = c.scene.layers()[0].id; c.scene.select([id]); return id; }
};
/* The ways in. Each adds the photo named new.png (or a free photo). */
const ROUTES = {
  'Add photos': async (page) => {
    await page.evaluate(() => LEStudio.openPanel('photos'));
    await page.waitForSelector('#sx-panel-body .ph-add');
    const f = await file(page, 'new.png', '#0a7', 300, 200);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#sx-panel-body .ph-add')]);
    await fc.setFiles([f]);
  },
  'a tile of yours': async (page) => {
    const id = await page.evaluate(async () => (await LE.project.putAsset({ blob: await __pic('new.png', '#0a7', 300, 200), name: 'new.png', width: 300, height: 200 })).id);
    await page.evaluate(() => LEStudio.openPanel('photos'));
    await page.locator('#sx-panel-body [data-key="mine:' + id + '"] .ph-cell').first().click({ timeout: 20000 });
  },
  'a free photo': async (page) => {
    await page.evaluate(() => LEStudio.openPanel('photos'));
    await page.locator('#sx-panel-body [data-group="free"] .ph-item[data-key] .ph-cell').first().click({ timeout: 20000 });
  },
  'Elements, Photos': async (page) => {
    await page.evaluate(() => LEStudio.openPanel('elements', { tab: 'photos' }));
    await page.locator('#sx-panel-body [data-group="free"] .ph-item[data-key] .ph-cell').first().click({ timeout: 20000 });
  },
  'the media gallery': async (page) => {
    await page.evaluate(() => LEStudio.cmd('stockGallery'));
    await page.locator('.lsg-ov .lsg-tile .lsg-open').first().click({ timeout: 20000 });
    await page.locator('.lsg-lb .lsg-primary').click({ timeout: 20000 });
  },
  'paste': async (page) => {
    await page.evaluate(async () => { const dt = new DataTransfer(); dt.items.add(await __pic('new.png', '#0a7', 300, 200)); document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt })); });
  },
  'a file dropped on the page': async (page) => {
    await page.evaluate(async () => {
      const dt = new DataTransfer(); dt.items.add(await __pic('new.png', '#0a7', 300, 200));
      const st = document.getElementById('sx-stage'), p = LEStudio.E.sceneEl.getBoundingClientRect();
      ['dragenter', 'dragover', 'drop'].forEach((t) => st.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, clientX: p.left + p.width / 2, clientY: p.top + p.height / 2, dataTransfer: dt })));
    });
  },
  'a file shared to the app': async (page) => { await page.evaluate(async () => { LEStudio.addFiles([await __pic('new.png', '#0a7', 300, 200)]); }); }
};
async function addsOnTop(page, h, start, route, label) {
  await page.evaluate(() => { LEStudio.newDesign(1080, 1350, 'Poster'); });
  await page.waitForTimeout(150);
  const keep = await page.evaluate(START[start]);
  await page.waitForTimeout(120);
  const snap = () => page.evaluate(() => JSON.stringify({ l: LEStudio.scene.layers(), b: LEStudio.doc().background }));
  const before = JSON.parse(await snap()), undo0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  await ROUTES[route](page);
  await page.waitForFunction((b) => JSON.stringify({ l: LEStudio.scene.layers(), b: LEStudio.doc().background }) !== b, JSON.stringify(before), { timeout: 20000 });
  await page.waitForTimeout(250);
  const after = JSON.parse(await snap());
  const d = await page.evaluate(() => ({ w: LEStudio.doc().width, h: LEStudio.doc().height, sel: LEStudio.scene.selection(), undo: LEStudio.scene._hist.undo.length, toast: document.getElementById('sx-toast').textContent }));
  const what = label + ' / ' + start + ' / ' + route + ': ';
  h.assert.equal(after.l.length, before.l.length + 1, what + 'one new layer (kept ' + keep + ')');
  h.assert.equal(JSON.stringify(after.l.slice(0, -1)), JSON.stringify(before.l), what + 'what was there is as it was');
  h.assert.equal(JSON.stringify(after.b), JSON.stringify(before.b), what + 'the background is as it was');
  const n = after.l[after.l.length - 1];
  h.assert(n.type === 'image' && !n.locked && n.w <= d.w * 0.8 + 1 && n.h <= d.h * 0.8 + 1 && Math.max(n.w / d.w, n.h / d.h) >= 0.59, what + 'a picture of a sensible size: ' + JSON.stringify([n.type, n.w, n.h]));
  if (route !== 'a file dropped on the page') h.assert(Math.abs(n.x + n.w / 2 - d.w / 2) < d.w * 0.12 && Math.abs(n.y + n.h / 2 - d.h / 2) < d.h * 0.12, what + 'in the middle: ' + JSON.stringify([n.x, n.y]));
  h.assert.equal(d.sel.join(), n.id, what + 'selected');
  h.assert.equal(d.undo, undo0 + 1, what + 'one undo step');
  h.assert(/Photo added\s*Undo/.test(d.toast), what + 'says so: ' + d.toast);
}
[['phone', 'phone'], ['desktop', 'desktop']].forEach(([vp, tag]) => {
  Object.keys(ROUTES).forEach((route) => {
    cases[tag + ': ' + route + ' adds a new picture on top, whatever is on the page'] = async ({ browser, base, h }) => {
      const page = await studio(browser, base, h, vp);
      /* every start for the plain route; for the others the ones that went wrong, and a blank page */
      const starts = route === 'Add photos' ? Object.keys(START) : ["a template's photo that fills the page, selected", "a template's smaller photo, selected", 'a design opened from a photo, with a shape on the photo', 'a photo (or map) background', 'a blank page'];
      for (const s of starts) await addsOnTop(page, h, s, route, tag);
      h.assert.noErrors(page);
    };
  });
});

cases['an empty slot and a frame are still filled; several photos at once are several pictures, staggered, one undo'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  const r = await page.evaluate(async () => {
    const c = LEStudio, out = {};
    c.scene.add({ type: 'image', src: '', x: 0, y: 0, w: 1080, h: 1350, name: 'Photo', slot: { id: 'photo', label: 'Photo', photo: '' } });
    c.scene.select([c.scene.layers()[0].id]);
    await c.addFiles([await __pic('fills.png', '#123')]);
    out.filled = c.scene.layers().length === 1 && !!c.scene.layers()[0].src;
    const src = c.scene.layers()[0].src;
    c.scene.add({ type: 'image', src, x: 100, y: 100, w: 300, h: 300, mask: 'ellipse', name: 'Frame' });
    const fr = c.scene.layers()[1].id;
    c.scene.select([fr]);
    await c.addFiles([await __pic('frame.png', '#456')]);
    out.framed = c.scene.layers().length === 2 && c.L(fr).src !== src;
    c.scene.select([]);
    const u = c.scene._hist.undo.length;
    await c.addFiles([await __pic('a.png', '#a00'), await __pic('b.png', '#0a0'), await __pic('c.png', '#00a')]);
    const ls = c.scene.layers().slice(2);
    out.n = ls.length; out.spots = new Set(ls.map((l) => Math.round(l.x) + ',' + Math.round(l.y))).size; out.sel = c.scene.selection().length;
    out.off = ls.filter((l) => l.x < 0 || l.y < 0 || l.x + l.w > 1080 || l.y + l.h > 1350).length;
    out.steps = c.scene._hist.undo.length - u; out.toast = document.getElementById('sx-toast').textContent;
    c.cmd('undo'); out.left = c.scene.layers().length;
    return out;
  });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ filled: true, framed: true, n: 3, spots: 3, sel: 3, off: 0, steps: 1, toast: '3 photos addedUndo', left: 2 }));
  h.assert.noErrors(page);
};

cases['photos dropped on a template\'s smaller photo: the first takes its place, the rest are added'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop');
  const id = await page.evaluate(START["a template's smaller photo, selected"]);
  const r = await page.evaluate(async (i) => {
    const c = LEStudio, src = c.L(i).src, q = c.scene.screenRect(i), dt = new DataTransfer();
    dt.items.add(await __pic('p.png', '#a00')); dt.items.add(await __pic('q.png', '#0a0'));
    document.getElementById('sx-stage').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientX: q.left + q.width / 2, clientY: q.top + q.height / 2, dataTransfer: dt }));
    await new Promise((res) => setTimeout(res, 1500));
    return { swapped: c.L(i).src !== src, n: c.scene.layers().length };
  }, id);
  h.assert.equal(JSON.stringify(r), JSON.stringify({ swapped: true, n: 2 }));
  h.assert.noErrors(page);
};

/* ---------- the menus ---------- */
const tiles = (page) => page.evaluate((s) => [...document.querySelectorAll(s + ' .ph-item')].map((n) => n.getAttribute('data-key')), PHOTOS);
/* The first tile of Your photos: is it in the part of the sheet that shows, with its picture? */
const firstShown = (page) => page.evaluate((s) => {
  const n = document.querySelector(s + ' .ph-item'), im = n && n.querySelector('img');
  if (!n) return 'no tile';
  const r = n.getBoundingClientRect(), tabs = document.getElementById('sx-tabs').getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
  if (tabs.height && r.top + 40 > tabs.top) return 'below the sheet: ' + Math.round(r.top);
  if (!top || !n.contains(top)) return 'covered';
  return im && im.complete && im.naturalWidth > 0 ? 'shown' : 'no picture';
}, PHOTOS);
async function menuCase(page, h, where) {
  await page.evaluate((w) => LEStudio.openPanel(w === 'photos' ? 'photos' : 'elements', w === 'photos' ? {} : { tab: 'photos' }), where);
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key]', { timeout: 20000 });
  const wide = where === 'photos' ? 200 : 210;   /* (other photos than the other menu'"'"'s) */
  const files = [await file(page, 'one.png', '#a11', 300, wide), await file(page, 'two.png', '#1a1', 300, wide), await file(page, 'three.png', '#11a', 300, wide)];
  for (let i = 0; i < files.length; i++) {
    await page.evaluate(() => { const b = document.querySelector('#sx-panel-body .ph-results'); b.__same = true; });
    const was = await tiles(page);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#sx-panel-body .ph-add')]);
    await fc.setFiles([files[i]]);
    await page.waitForFunction((n) => LEStudio.scene.layers().length === n, i + 1, { timeout: 20000 });
    await page.waitForTimeout(900);
    const now = await tiles(page);
    h.assert.equal(now.length, was.length + 1, where + ': the menu lists photo ' + (i + 1) + ' without opening it again');
    h.assert.equal(now[0], 'mine:' + await page.evaluate(() => LEStudio.scene.layers().slice(-1)[0].src), where + ': it comes first');
    h.assert.equal(await firstShown(page), 'shown', where + ': the new photo is in view in the menu');
    h.assert(await page.evaluate(() => document.querySelector('#sx-panel-body .ph-results').__same === true), where + ': the panel was not built again');
  }
}
['photos', 'elements'].forEach((where) => ['phone', 'desktop'].forEach((vp) => {
  cases[vp + ': ' + (where === 'photos' ? 'the Photos menu' : 'Elements, Photos') + ' shows each photo added, at once and first'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, vp);
    await menuCase(page, h, where);
    h.assert.noErrors(page);
  };
}));
cases['WebKit (iPhone): the menu shows each photo added at once, and a template\'s background stays'] = async ({ base, h }) => {
  let b;
  try { b = await launchWebkit(); } catch (e) { console.log('skip: WebKit is not installed here (npx playwright install webkit)'); return; }
  try {
    const page = await studio(b, base, h, 'phone', { webkit: true });
    await menuCase(page, h, 'photos');
    await page.evaluate(() => LEStudio.newDesign(1080, 1350, 'Two'));
    await menuCase(page, h, 'elements');
    for (const s of ["a template's photo that fills the page, selected", 'a blank page']) await addsOnTop(page, h, s, 'Add photos', 'WebKit');
    h.assert.equal(page.errors.join(), '');
  } finally { await b.close(); }
};

cases['a shimmering tile shows while a photo is read; one that cannot be read goes away with a message'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await page.evaluate(() => LEStudio.openPanel('photos'));
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key]', { timeout: 20000 });
  await page.evaluate(() => { const real = LE.load; LE.load = function (f) { const a = arguments, t = this; return new Promise((r) => setTimeout(r, 1500)).then(() => /bad/.test(f.name) ? Promise.reject(new Error('This photo could not be read.')) : real.apply(t, a)); }; });
  await page.evaluate(async () => { const a = [await __pic('good.png', '#a50'), new File(['nope'], 'bad.jpg', { type: 'image/jpeg' })]; window.__done = LEStudio.addFiles(a); });
  await page.waitForFunction((s) => document.querySelectorAll(s + ' .ph-item.is-adding .skel').length === 2, PHOTOS, { timeout: 1200 });
  await page.evaluate(() => window.__done);
  await page.waitForTimeout(400);
  const r = await page.evaluate((s) => ({ wait: document.querySelectorAll(s + ' .is-adding').length, tiles: document.querySelectorAll(s + ' .ph-item').length, layers: LEStudio.scene.layers().length, toast: document.getElementById('sx-toast').textContent }), PHOTOS);
  h.assert.equal(JSON.stringify(r), JSON.stringify({ wait: 0, tiles: 1, layers: 1, toast: 'This photo could not be read.' }));
};

cases['the menu: kept and opened again, scrolled down, searching, See all, deleted, another tab, and a browser that refuses photos'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  const add = async (name, col) => page.evaluate(async ([n, c]) => { await LEStudio.addFiles([await __pic(n, c)]); return LEStudio.scene.layers().slice(-1)[0].src; }, [name, col]);
  await page.evaluate(() => LEStudio.openPanel('photos'));
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key]', { timeout: 20000 });
  /* left, a photo comes in, opened again */
  await page.evaluate(() => LEStudio.closePanel());
  let id = await add('closed.png', '#333');
  await page.evaluate(() => LEStudio.openPanel('photos'));
  await page.waitForFunction(([s, k]) => { const n = document.querySelector(s + ' .ph-item'); return n && n.getAttribute('data-key') === k; }, [PHOTOS, 'mine:' + id], { timeout: 4000 });
  /* scrolled down: what is under the finger stays */
  await page.evaluate(() => LEStudio.sheet('full'));
  await page.waitForTimeout(600);
  const at = await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = 260; return new Promise((r) => setTimeout(() => r(document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')[6].getBoundingClientRect().top), 200)); });
  await page.evaluate(async () => { for (let i = 0; i < 4; i++) await LE.project.putAsset({ blob: await __pic('more' + i + '.png', '#0' + i + '9'), name: 'more' + i + '.png', width: 400, height: 300 }); });
  await page.waitForTimeout(700);
  const at2 = await page.evaluate(() => document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')[6].getBoundingClientRect().top);
  h.assert(Math.abs(at - at2) <= 2, 'nothing moves under the finger: ' + at + ' to ' + at2);
  h.assert((await tiles(page)).length >= 5, 'the new ones are listed');
  /* searching for something else */
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; const i = document.querySelector('#sx-panel-body .ph-search input'); i.value = 'zebra'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(900);
  id = await add('searching.png', '#909');
  await page.waitForFunction(([s, k]) => { const n = document.querySelector(s + ' .ph-item'); return n && n.getAttribute('data-key') === k; }, [PHOTOS, 'mine:' + id], { timeout: 4000 });
  /* deleted */
  await page.evaluate(async (i) => { const db = await new Promise((r) => { const q = indexedDB.open('le-projects'); q.onsuccess = () => r(q.result); }); await new Promise((r) => { const t = db.transaction('assets', 'readwrite'); t.objectStore('assets').delete(i); t.oncomplete = r; }); db.close(); document.dispatchEvent(new Event('visibilitychange')); }, id);
  await page.waitForFunction(([s, k]) => !document.querySelector(s + ' [data-key="' + k + '"]'), [PHOTOS, 'mine:' + id], { timeout: 4000 });
  h.assert.noErrors(page);
  /* IndexedDB without Blobs */
  const p2 = await studio(browser, base, h, 'phone', { init: () => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v) { if (v && (v.blob instanceof Blob || v.thumb instanceof Blob)) { const t = this.transaction; setTimeout(() => { try { t.abort(); } catch (e) {} }, 0); } return real.apply(this, arguments); };
  } });
  await menuCase(p2, h, 'photos');
};

cases['See all: a photo added shows there too, the page stays open and where it was'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await page.evaluate(async () => { const a = []; for (let i = 0; i < 8; i++) a.push(await __pic('p' + i + '.png', 'rgb(' + i * 20 + ',90,40)')); await LEStudio.addFiles(a); LEStudio.openPanel('photos'); });
  await page.waitForSelector(PHOTOS + ' .pk-more', { timeout: 20000 });
  await page.click(PHOTOS + ' .pk-more');
  await page.waitForSelector('#sx-panel-body .ph-mine-all .ph-item');
  await page.evaluate(() => LEStudio.addFiles([]));
  const id = await page.evaluate(async () => { await LEStudio.addFiles([await __pic('last.png', '#f0f')]); return LEStudio.scene.layers().slice(-1)[0].src; });
  await page.waitForFunction((k) => { const n = document.querySelector('#sx-panel-body .ph-mine-all .ph-item'); return n && n.getAttribute('data-key') === k; }, 'mine:' + id, { timeout: 4000 });
  h.assert.noErrors(page);
};

cases['Background, Photo lists a photo added while it is open, the latest first'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop');
  await page.evaluate(async () => { await LEStudio.addFiles([await __pic('first.png', '#a11')]); LEStudio.scene.select([]); });
  await h.openPanel(page, 'background', { tab: 'photos' });
  await page.waitForSelector('.sxb-yours .sx-thumb', { timeout: 15000 });
  await page.evaluate(async () => { await LEStudio.addFiles([await __pic('second.png', '#1a1')]); });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ panel: LEStudio.S.panel, names: [...document.querySelectorAll('.sxb-yours .sx-thumb')].map((n) => n.getAttribute('aria-label')) }));
  if (r.panel === 'background') h.assert(r.names.length === 2 && /second/.test(r.names[0]), JSON.stringify(r));
  h.assert.noErrors(page);
};

module.exports = cases;

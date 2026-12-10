'use strict';
/* Gallery page (/gallery/; docs/GALLERY.md): add a folder, sort, rename many, a bulk edit saved as copies, move and copy,
   delete only after asking, open in Design Studio and PDF Studio, and the phone fallback where folders cannot be kept.
   showDirectoryPicker is replaced by an in-memory folder that can be written to; its photos are real JPEGs made in the page,
   so thumbnails and bulk edits run for real. Nothing here reaches the network. */

const STUB = () => {
  const fsx = window.__fs = { perm: 'granted', clock: 1700000000000, pick: null };
  const E = (name) => { const e = new Error(name); e.name = name; return e; };
  const perms = { async queryPermission() { return fsx.perm; }, async requestPermission() { fsx.perm = 'granted'; return 'granted'; } };
  const mkFile = (parent, name, blob, mtime) => {
    const f = Object.assign({ kind: 'file', name, _b: blob, _m: mtime || (fsx.clock += 1000), _p: parent,
      async getFile() { if (!f._p || f._p._kids.get(f.name) !== f) throw E('NotFoundError'); return new File([f._b], f.name, { type: f._b.type, lastModified: f._m }); },
      async createWritable() { const parts = []; return { async write(d) { parts.push(d); }, async close() { f._b = new Blob(parts, { type: f._b.type }); f._m = (fsx.clock += 1000); }, async abort() {} }; },
      async move(a, b) {
        const dest = typeof a === 'string' ? f._p : a, nn = typeof a === 'string' ? a : (b || f.name);
        if (dest._kids.get(nn) && dest._kids.get(nn) !== f) throw E('InvalidModificationError');
        f._p._kids.delete(f.name); f.name = nn; f._p = dest; dest._kids.set(nn, f);
      },
      async isSameEntry(o) { return o === f; } }, perms);
    parent._kids.set(name, f);
    return f;
  };
  const mkDir = (parent, name) => {
    const d = Object.assign({ kind: 'directory', name, _kids: new Map(), _p: parent,
      values() { const list = [...d._kids.values()]; let i = 0; return { next: async () => (i < list.length ? { value: list[i++], done: false } : { value: undefined, done: true }) }; },
      async getFileHandle(n, o) { const x = d._kids.get(n); if (x) return x; if (o && o.create) return mkFile(d, n, new Blob([])); throw E('NotFoundError'); },
      async getDirectoryHandle(n, o) { const x = d._kids.get(n); if (x) return x; if (o && o.create) return mkDir(d, n); throw E('NotFoundError'); },
      async removeEntry(n) { if (!d._kids.get(n)) throw E('NotFoundError'); d._kids.get(n)._p = null; d._kids.delete(n); },
      async isSameEntry(o) { return o === d; } }, perms);
    if (parent) parent._kids.set(name, d);
    return d;
  };
  fsx.ls = (dir, pre) => { let out = []; dir._kids.forEach((x) => { const p = (pre ? pre + '/' : '') + x.name; if (x.kind === 'file') out.push(p); else out = out.concat(fsx.ls(x, p)); }); return out.sort(); };
  fsx.at = (dir, path) => { let x = dir; path.split('/').forEach((p) => { x = x && x._kids && x._kids.get(p); }); return x || null; };
  /* n real JPEGs: sizes and dates differ so every sort has something to do. */
  fsx.make = async (name, n, sub) => {
    const root = mkDir(null, name);
    const c = document.createElement('canvas');
    for (let i = 0; i < n; i++) {
      const w = 96 + (i % 7) * 16, hgt = 64 + (i % 5) * 16;
      c.width = w; c.height = hgt;
      const x = c.getContext('2d');
      x.fillStyle = 'hsl(' + ((i * 37) % 360) + ',60%,55%)'; x.fillRect(0, 0, w, hgt);
      x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(String(i), 8, 30);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.5 + (i % 4) * 0.12));
      let dir = root;
      if (sub && i % 3 === 1) dir = root._kids.get('Day 2') || mkDir(root, 'Day 2');
      mkFile(dir, 'IMG_' + String(i + 1).padStart(4, '0') + '.jpg', blob, 1700000000000 + ((i * 7919) % n) * 86400000);
    }
    return root;
  };
  window.showDirectoryPicker = async () => { if (!fsx.pick) throw E('AbortError'); return fsx.pick; };
};

async function openGallery(browser, base, h, vp, opt) {
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.fulfill({ status: 404, body: '' }));
  if (opt && opt.noFolders) await page.addInitScript(() => { delete window.showDirectoryPicker; window.showDirectoryPicker = undefined; });
  else await page.addInitScript(STUB);
  page.errors.length = 0;
  await page.goto(base + '/gallery/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('ga-ready'));
  return page;
}
/* Adds a folder through the page's own Add folder button. */
async function addFolder(page, name, n, sub) {
  await page.evaluate(async (a) => { window.__fs.pick = await window.__fs.make(a[0], a[1], a[2]); (window.__roots = window.__roots || {})[a[0]] = window.__fs.pick; }, [name, n, !!sub]);
  await page.click('.ga-top .ga-add');
  await page.waitForFunction((k) => (document.getElementById('ga-count').textContent || '').indexOf(k.toLocaleString() + ' photos') === 0, n, { timeout: 30000 });
}
const shown = (page) => page.evaluate(() => window.LEGallery.app.grid.items().map((it) => it.name));
const ls = (page, root) => page.evaluate((r) => window.__fs.ls(window.__roots[r]), root);
async function select(page, n) {
  await page.evaluate((k) => { const g = window.LEGallery.app.grid; g.selection.set(g.items().slice(0, k).map((it) => it.key)); }, n);
  await page.waitForSelector('#ga-selbar:not([hidden])');
}

const cases = {};

cases['first visit explains itself; add a folder of 300 photos: counted, drawn as a bounded grid with thumbnails, listed in the sidebar'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  const start = await page.textContent('#ga-empty');
  h.assert(/one fast gallery/.test(start) && /Works offline\. Your bills, IDs, and photos never leave your device\./.test(start), 'first-run card with the privacy line: ' + start.slice(0, 200));
  h.assert(!/—/.test(start), 'no em dash in the copy');
  await addFolder(page, 'Holiday', 300, true);
  /* The sidebar counts follow the index a moment later; a busy machine can show 0 for a frame or two. */
  await page.waitForFunction(() => /Holiday\s*300/.test(document.getElementById('ga-side').textContent.replace(/\s+/g, ' ')), null, { timeout: 15000 }).catch(() => {});
  const side = await page.textContent('#ga-side');
  h.assert(/Holiday\s*300/.test(side.replace(/\s+/g, ' ')), 'sidebar lists the folder with its count: ' + side.slice(0, 200));
  h.assert(/Day 2/.test(side), 'sub folder listed under the open folder');
  const tiles = await page.$$eval('#ga-grid .gg-tile', (els) => els.length);
  h.assert(tiles > 10 && tiles < 300, 'only the visible part of the grid is in the page: ' + tiles);
  await page.waitForFunction(() => [...document.querySelectorAll('#ga-grid .gg-tile img')].filter((i) => i.complete && i.naturalWidth > 0).length >= 8, null, { timeout: 30000 });
  /* The sub folder narrows the grid. */
  await page.click('#ga-side [data-dir="Day 2"]');
  await page.waitForFunction(() => /^100 photos/.test(document.getElementById('ga-count').textContent));
  h.assert.equal(await page.textContent('#ga-title'), 'Holiday / Day 2');
  h.assert.noErrors(page);
};

cases['sort by name, size, date changed and type; the order button flips it'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Sorts', 40);
  await page.selectOption('#ga-sort', 'name');
  await page.waitForFunction(() => document.querySelector('#ga-dir span').textContent === 'A to Z');
  let names = await shown(page);
  h.assert.equal(names[0], 'IMG_0001.jpg'); h.assert.equal(names[39], 'IMG_0040.jpg');
  await page.click('#ga-dir');
  await page.waitForFunction(() => document.querySelector('#ga-dir span').textContent === 'Z to A');
  names = await shown(page);
  h.assert.equal(names[0], 'IMG_0040.jpg', 'order flipped');
  await page.selectOption('#ga-sort', 'size');
  await page.waitForTimeout(100);
  const sizes = await page.evaluate(() => window.LEGallery.app.grid.items().map((it) => it.size));
  h.assert(sizes.every((s, i) => !i || sizes[i - 1] >= s), 'largest first: ' + sizes.slice(0, 6));
  await page.selectOption('#ga-sort', 'mtime');
  await page.waitForTimeout(100);
  const times = await page.evaluate(() => window.LEGallery.app.grid.items().map((it) => it.mtime));
  h.assert(times.every((t, i) => !i || times[i - 1] >= t), 'newest first');
  /* Sorting by date draws month headings. */
  h.assert(await page.evaluate(() => /20\d\d/.test(document.getElementById('ga-grid').textContent)), 'month headings when sorted by date');
  /* The choice is remembered. */
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-gallery')).sort), 'mtime');
  /* Search narrows by name. */
  await page.fill('#ga-q', 'IMG_001');
  await page.waitForFunction(() => /^10 photos/.test(document.getElementById('ga-count').textContent));
  h.assert.noErrors(page);
};

cases['rename three photos with a pattern: the preview shows the new names, the files are renamed, Undo puts them back'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Names', 12);
  await page.selectOption('#ga-sort', 'name');
  await page.waitForTimeout(100);
  await select(page, 3);
  await page.click('#ga-selbar [data-act="rename"]');
  await page.waitForSelector('#ga-dlg[open] #ga-rn-pat');
  await page.fill('#ga-rn-pat', 'Beach_{n:2}');
  await page.waitForFunction(() => /Beach_01\.jpg/.test(document.getElementById('ga-rn-prev').textContent));
  const prev = await page.textContent('#ga-rn-prev');
  h.assert(/3 photos will be renamed/.test(prev), prev);
  await page.click('#ga-rn-go');
  await page.waitForFunction(() => !document.getElementById('ga-dlg').open);
  let files = await ls(page, 'Names');
  h.assert(['Beach_01.jpg', 'Beach_02.jpg', 'Beach_03.jpg'].every((n) => files.indexOf(n) >= 0), 'renamed on disk: ' + files.slice(0, 5));
  h.assert(files.indexOf('IMG_0001.jpg') < 0 && files.length === 12, 'nothing lost or doubled: ' + files.length);
  /* A name already taken is refused in the preview and changes nothing. */
  await select(page, 1);
  await page.click('#ga-selbar [data-act="rename"]');
  await page.waitForSelector('#ga-dlg[open] #ga-rn-one');
  await page.fill('#ga-rn-one', 'IMG_0012.jpg');
  await page.waitForFunction(() => /already in this folder/.test(document.getElementById('ga-rn-err').textContent));
  h.assert(await page.$eval('#ga-rn-go', (b) => b.disabled), 'Rename is off for a taken name');
  await page.keyboard.press('Escape');
  /* Undo from the toast. */
  await select(page, 3);
  await page.click('#ga-selbar [data-act="rename"]');
  await page.waitForSelector('#ga-dlg[open] #ga-rn-pat');
  await page.fill('#ga-rn-pat', 'Sun_{n}');
  await page.waitForFunction(() => /Sun_1/.test(document.getElementById('ga-rn-prev').textContent));
  await page.click('#ga-rn-go');
  await page.waitForSelector('#ga-toast:not([hidden]) button');
  await page.click('#ga-toast button');
  await page.waitForFunction(() => /Names put back/.test(document.getElementById('ga-toast').textContent));
  files = await ls(page, 'Names');
  h.assert(files.indexOf('Sun_1.jpg') < 0 && files.indexOf('Beach_01.jpg') >= 0, 'undo restored the names: ' + files.slice(0, 4));
  h.assert.noErrors(page);
};

cases['bulk edit: resize and convert to WebP, saved as copies next to the originals; the originals do not change'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Bulk', 6);
  await page.selectOption('#ga-sort', 'name');
  await page.waitForTimeout(100);
  const before = await page.evaluate(async () => { const f = window.__fs.at(window.__roots.Bulk, 'IMG_0001.jpg'); return f._b.size; });
  await select(page, 2);
  await page.click('#ga-selbar [data-act="edit"]');
  await page.waitForSelector('#ga-dlg[open] .ga-op');
  h.assert(await page.$eval('input[name="ga-b-out"][value="copies"]', (r) => r.checked), 'Save as copies is the default');
  await page.check('[data-op-on="resize"]');
  await page.fill('#ga-b-edge', '48');
  await page.check('[data-op-on="convert"]');
  await page.click('input[name="ga-b-type"][value="image/webp"] + span');
  await page.click('#ga-b-go');
  await page.waitForFunction(() => /Saved 2 new photos next to the originals/.test((document.querySelector('.ga-run-text') || {}).textContent || ''), null, { timeout: 60000 });
  const files = await ls(page, 'Bulk');
  h.assert(files.indexOf('IMG_0001-edited.webp') >= 0 && files.indexOf('IMG_0002-edited.webp') >= 0, 'copies written: ' + files);
  const info = await page.evaluate(async () => {
    const f = window.__fs.at(window.__roots.Bulk, 'IMG_0001-edited.webp');
    const bmp = await createImageBitmap(f._b);
    return { type: new Uint8Array(await f._b.slice(8, 12).arrayBuffer()), w: bmp.width, h: bmp.height, orig: window.__fs.at(window.__roots.Bulk, 'IMG_0001.jpg')._b.size };
  });
  h.assert.equal(String.fromCharCode.apply(null, Object.values(info.type)), 'WEBP');
  h.assert(Math.max(info.w, info.h) === 48, 'longest side 48: ' + info.w + 'x' + info.h);
  h.assert.equal(info.orig, before, 'original untouched');
  /* The new photos join the gallery. */
  await page.click('.ga-dlg-foot .btn-primary');
  await page.waitForFunction(() => /^8 photos/.test(document.getElementById('ga-count').textContent));
  h.assert.noErrors(page);
};

cases['replace the originals needs a tick first; delete asks first, Cancel keeps the file, Delete removes it'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Careful', 5);
  await select(page, 1);
  await page.click('#ga-selbar [data-act="edit"]');
  await page.waitForSelector('#ga-dlg[open] .ga-op');
  await page.check('[data-op-on="strip"]');
  await page.click('input[name="ga-b-out"][value="replace"]');
  h.assert(await page.$eval('#ga-b-go', (b) => b.disabled), 'replace is off until the box is ticked');
  await page.check('#ga-b-sure');
  h.assert(!(await page.$eval('#ga-b-go', (b) => b.disabled)), 'on after the tick');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('ga-dlg').open);
  const name = await page.evaluate(() => window.LEGallery.app.selected()[0].name);
  await page.click('#ga-selbar [data-act="delete"]');
  await page.waitForSelector('#ga-dlg[open].ga-danger');
  const txt = await page.textContent('#ga-dlg');
  h.assert(/cannot be undone/.test(txt) && txt.indexOf(name) >= 0, 'says what and that it cannot be undone: ' + txt.slice(0, 200));
  h.assert(await page.evaluate(() => document.activeElement && !document.activeElement.classList.contains('btn-danger')), 'focus is not on Delete');
  await page.click('.ga-dlg-foot .btn:not(.btn-danger)');
  h.assert((await ls(page, 'Careful')).indexOf(name) >= 0, 'Cancel keeps the file');
  await page.click('#ga-selbar [data-act="delete"]');
  await page.waitForSelector('#ga-dlg[open] .btn-danger');
  await page.click('#ga-dlg .btn-danger');
  await page.waitForFunction(() => /^4 photos/.test(document.getElementById('ga-count').textContent));
  h.assert((await ls(page, 'Careful')).indexOf(name) < 0, 'deleted after the confirmation');
  h.assert.noErrors(page);
};

cases['copy then move photos to a second folder; tags travel with a moved photo'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'From', 4);
  await addFolder(page, 'To', 2);
  await page.click('#ga-side [data-src="folder"][data-dir=""] >> text=From');
  await page.waitForFunction(() => /^4 photos/.test(document.getElementById('ga-count').textContent));
  await select(page, 2);
  const keys = await page.evaluate(() => window.LEGallery.app.selected().map((it) => it.key));
  await page.evaluate((k) => window.LEGallery.app.setMeta(k, (m) => { m.tags.push('keep'); }), keys);
  await page.click('#ga-selbar [data-act="move"]');
  await page.waitForSelector('#ga-dlg[open] .ga-dests');
  await page.click('.ga-dest:has-text("To") input');
  await page.click('#ga-m-go');
  await page.waitForFunction(() => /Copied 2 photos/.test(document.getElementById('ga-toast').textContent));
  h.assert.equal((await ls(page, 'To')).length, 4, 'copied');
  h.assert.equal((await ls(page, 'From')).length, 4, 'originals stay on a copy');
  await select(page, 1);
  await page.click('#ga-selbar [data-act="move"]');
  await page.waitForSelector('#ga-dlg[open] .ga-dests');
  await page.click('input[name="ga-m-how"][value="move"] + span');
  await page.click('.ga-dest:has-text("To") input');
  await page.click('#ga-m-go');
  await page.waitForFunction(() => /Moved 1 photo/.test(document.getElementById('ga-toast').textContent));
  h.assert.equal((await ls(page, 'From')).length, 3, 'moved out');
  const tagged = await page.evaluate(() => window.LEGallery.index.all().filter((it) => { const m = window.LEGallery.app.metaOf(it.key); return m && m.tags.indexOf('keep') >= 0; }).map((it) => it.folder));
  h.assert(tagged.length >= 2, 'tags kept: ' + tagged);
  h.assert.noErrors(page);
};

cases['open a photo in Design Studio: the studio starts with it'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Studio', 3);
  await select(page, 1);
  await page.click('#ga-selbar [data-act="open"]');
  await page.waitForSelector('#ga-menu:not([hidden])');
  await Promise.all([page.waitForURL(/\/studio\/$/), page.click('#ga-menu button:has-text("Design Studio")')]);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.project, null, { timeout: 30000 });
  const name = await page.evaluate(() => window.LEStudio.S.project.name);
  h.assert(/IMG_000/.test(name), 'the design is named after the photo: ' + name);
};

cases['make a PDF from three photos: PDF Studio opens with three pages'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'desktop');
  await addFolder(page, 'Pdf', 5);
  await select(page, 3);
  await page.click('#ga-selbar [data-act="open"]');
  await page.waitForSelector('#ga-menu:not([hidden])');
  await Promise.all([page.waitForURL(/\/pdf-studio\//), page.click('#ga-menu button:has-text("PDF Studio")')]);
  await page.waitForFunction(() => document.querySelectorAll('.th, .ps-thumb, [data-page-index]').length >= 3 || /3 pages|Page 1 of 3|of 3/.test(document.body.textContent), null, { timeout: 45000 });
};

cases['phone, a browser without folder access: it says photos are kept in its own storage; picked photos show, open and can be selected'] = async ({ browser, base, h }) => {
  const page = await openGallery(browser, base, h, 'phone', { noFolders: true });
  const start = await page.textContent('#ga-empty');
  h.assert(/cannot keep access to a folder/.test(start) && /own storage on this device/.test(start), 'says so plainly: ' + start.slice(0, 300));
  h.assert.equal((await page.textContent('.ga-top .ga-add span')).trim(), 'Add photos');
  await page.setInputFiles('#ga-pick', [h.PHOTO(0), h.PHOTO(1), h.PHOTO(2)]);
  await page.waitForFunction(() => /^3 photos/.test(document.getElementById('ga-count').textContent), null, { timeout: 30000 });
  h.assert(/in this browser|Copies kept in this browser/.test(await page.textContent('#ga-side')), 'the folder says where it lives');
  await page.waitForFunction(() => [...document.querySelectorAll('#ga-grid .gg-tile img')].filter((i) => i.complete && i.naturalWidth > 0).length >= 3, null, { timeout: 30000 });
  await h.noOverflow(page);
  /* Tap opens the viewer; Close comes back. */
  await page.tap('#ga-grid .gg-tile');
  await page.waitForSelector('#ga-viewer:not([hidden]) img');
  await page.tap('[data-vact="close"]');
  await page.waitForSelector('#ga-viewer', { state: 'hidden' });
  /* The Select button turns on select mode; taps then choose. */
  await page.tap('#ga-select');
  await page.tap('#ga-grid .gg-tile');
  await page.waitForSelector('#ga-selbar:not([hidden])');
  h.assert(/1 selected/.test(await page.textContent('#ga-selcount')), 'one selected');
  h.assert.noErrors(page);
};

module.exports = cases;

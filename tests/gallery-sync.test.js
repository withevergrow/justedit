'use strict';
/* Gallery: folders, the index and file changes (assets/js/gallery/gallery-sync.js; contracts in docs/GALLERY.md).
   showDirectoryPicker is replaced by an in-memory directory tree that can be written to (create, write, remove, move),
   that counts what is opened, and that can ignore case in names like Windows and macOS do. One case runs against the
   browser's real file handles (the origin private file system). Each file's bytes are its first path, so a test can
   tell which photo ended up under which name. */

const STUB = (opt) => {
  const fsx = window.__fs = { perm: 'granted', requests: 0, stats: 0, writes: 0, moves: 0, clock: 1700000000000, ci: !!opt.ci, noMove: !!opt.noMove, pick: null, pickerOpts: null };
  const E = (name) => { const e = new Error(name); e.name = name; return e; };
  const k = (n) => (fsx.ci ? n.toLowerCase() : n);
  const guard = () => { if (fsx.perm !== 'granted') throw E('NotAllowedError'); };
  const perms = { async queryPermission() { return fsx.perm; }, async requestPermission() { fsx.requests++; fsx.perm = fsx.grant || 'granted'; return fsx.perm; } };
  const mkFile = (parent, name, blob, mtime) => {
    const f = Object.assign({ kind: 'file', name, _b: blob, _m: mtime || (fsx.clock += 1000), _p: parent,
      async getFile() { guard(); if (!f._p || f._p._kids.get(k(f.name)) !== f) throw E('NotFoundError'); fsx.stats++; return new File([f._b], f.name, { type: f._b.type, lastModified: f._m }); },
      async createWritable() { guard(); const parts = []; return { async write(d) { parts.push(d); }, async close() { f._b = new Blob(parts); f._m = (fsx.clock += 1000); fsx.writes++; }, async abort() {} }; },
      async isSameEntry(o) { return o === f; } }, perms);
    if (!fsx.noMove) f.move = async (a, b) => {
      guard();
      const dest = typeof a === 'string' ? f._p : a, nn = typeof a === 'string' ? a : (b || f.name);
      const there = dest._kids.get(k(nn));
      if (there && there !== f) throw E('InvalidModificationError');
      f._p._kids.delete(k(f.name)); f.name = nn; f._p = dest; dest._kids.set(k(nn), f); fsx.moves++;
    };
    parent._kids.set(k(name), f);
    return f;
  };
  const mkDir = (parent, name) => {
    const d = Object.assign({ kind: 'directory', name, _kids: new Map(), _p: parent,
      values() { guard(); const list = [...d._kids.values()]; let i = 0; return { next: async () => (i < list.length ? { value: list[i++], done: false } : { value: undefined, done: true }) }; },
      async getFileHandle(n, o) { guard(); const x = d._kids.get(k(n)); if (x) { if (x.kind !== 'file') throw E('TypeMismatchError'); return x; } if (o && o.create) return mkFile(d, n, new Blob([])); throw E('NotFoundError'); },
      async getDirectoryHandle(n, o) { guard(); const x = d._kids.get(k(n)); if (x) { if (x.kind !== 'directory') throw E('TypeMismatchError'); return x; } if (o && o.create) return mkDir(d, n); throw E('NotFoundError'); },
      async removeEntry(n) { guard(); const x = d._kids.get(k(n)); if (!x) throw E('NotFoundError'); d._kids.delete(k(n)); x._p = null; },
      async isSameEntry(o) { return o === d; } }, perms);
    if (parent) parent._kids.set(k(name), d);
    return d;
  };
  fsx.root = (name) => mkDir(null, name);
  /* add(dir, 'a/b/c.jpg'): the file with its folders; its bytes are `text` or the path. */
  fsx.add = (dir, path, text, mtime) => {
    const parts = path.split('/'), name = parts.pop();
    parts.forEach((p) => { dir = dir._kids.get(k(p)) || mkDir(dir, p); });
    return mkFile(dir, name, new Blob([text == null ? path : text]), mtime);
  };
  fsx.dir = (dir, path) => { path.split('/').forEach((p) => { dir = dir._kids.get(k(p)) || mkDir(dir, p); }); return dir; };
  fsx.at = (dir, path) => { let x = dir; path.split('/').forEach((p) => { x = x && x._kids && x._kids.get(k(p)); }); return x || null; };
  fsx.ls = (dir, pre) => { let out = []; dir._kids.forEach((x) => { const p = (pre ? pre + '/' : '') + x.name; if (x.kind === 'file') out.push(p); else out = out.concat(fsx.ls(x, p)); }); return out.sort(); };
  fsx.text = (dir, path) => { const x = fsx.at(dir, path); return x ? x._b.text() : Promise.resolve(null); };
  /* 301 photos the gallery should list, among things it should not. */
  fsx.big = (name) => {
    const r = fsx.root(name || 'Photos'), pad = (i) => String(i).padStart(4, '0');
    for (let i = 1; i <= 20; i++) fsx.add(r, 'IMG_' + pad(i) + '.jpg');
    for (let i = 1; i <= 100; i++) fsx.add(r, 'Trips/2023/P' + pad(i) + '.png');
    for (let i = 1; i <= 150; i++) fsx.add(r, 'Trips/2024/Day 1/D' + pad(i) + '.jpg');
    for (let i = 1; i <= 30; i++) fsx.add(r, 'Family/F' + pad(i) + '.HEIC');
    fsx.dir(r, 'Empty');
    ['.git/secret.jpg', 'node_modules/pkg.png', '$RECYCLE.BIN/old.jpg', '@eaDir/t.jpg', '.hidden.jpg', 'notes.txt', 'System Volume Information/x.jpg',
      '__MACOSX/y.jpg', 'Trips/.thumbnails/z.jpg', 'Trips/movie.mp4'].forEach((p) => fsx.add(r, p));
    let deep = '';
    for (let i = 1; i <= 16; i++) { deep += (deep ? '/' : '') + 'd' + i; if (i === 15) fsx.add(r, deep + '/ok.jpg'); if (i === 16) fsx.add(r, deep + '/too-deep.jpg'); }
    return r;
  };
  window.showDirectoryPicker = async (o) => { fsx.pickerOpts = o; if (!fsx.pick) { throw E('AbortError'); } return fsx.pick; };
  /* What a failed call says, as plain data. */
  window.__code = (p) => p.then(() => 'ok', (e) => (e && e.code) || ('?' + (e && e.message)));
  window.__rec = (store, key) => window.LEGallery.db.get(store, key);
};

async function setup(browser, base, h, opt) {
  const page = await h.open(browser, base, '/404-not-a-page', 'desktop');
  await page.evaluate(STUB, opt || {});
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-core.js' });
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-sync.js' });
  await page.evaluate(() => { window.__ev = []; ['folders', 'items', 'sync'].forEach((n) => window.LEGallery.on(n, (d) => window.__ev.push([n, d]))); return window.LEGallery.index.load(); });
  page.errors.length = 0;
  return page;
}
/* Adds an in-memory folder through the chooser. make(fsx) builds and returns the root. */
const addTree = (page, make) => page.evaluate(async (src) => {
  const fsx = window.__fs, root = (0, eval)('(' + src + ')')(fsx);
  fsx.pick = root;
  const f = await window.LEGallery.folders.add();
  (window.__roots = window.__roots || {})[f.id] = root;
  return f.id;
}, make.toString());

const cases = {};

cases['a folder of 301 photos in nested folders is listed; hidden and system folders, other files and folders past 16 levels are not'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => fsx.big());
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, all = G.index.all();
    const f = (await G.folders.list())[0];
    const ev = window.__ev;
    return { opts: fsx.pickerOpts, n: all.length, by: G.index.byFolder(id).length, paths: all.map((i) => i.path), stats: fsx.stats, writes: fsx.writes,
      f: { name: f.name, kind: f.kind, count: f.count, bytes: f.bytes, skipped: f.skipped, synced: f.synced > 0 },
      bytes: all.reduce((a, i) => a + i.size, 0), dirs: G.index.dirs(id),
      one: G.index.get(id + ':Trips/2024/Day 1/D0007.jpg'), heic: G.index.get(id + ':Family/F0001.HEIC'),
      itemEvents: ev.filter((e) => e[0] === 'items').map((e) => ({ folder: e[1].folder, added: e[1].added.length, moved: e[1].moved.length })),
      phases: ev.filter((e) => e[0] === 'sync').map((e) => e[1].phase), syncN: ev.filter((e) => e[0] === 'sync').length,
      done: ev.filter((e) => e[0] === 'sync' && e[1].phase === 'done')[0][1],
      folderEvents: ev.filter((e) => e[0] === 'folders').length, inDb: (await G.db.all('items')).length, perm: await G.folders.permission(id) };
  }, id);
  h.assert(r.opts && r.opts.mode === 'readwrite' && r.opts.id === 'le-gallery', 'the chooser asks to read and write: ' + JSON.stringify(r.opts));
  h.assert.equal(r.n, 301, 'photos listed');
  h.assert.equal(r.by, 301, 'byFolder');
  h.assert(!r.paths.some((p) => /secret|pkg\.png|old\.jpg|eaDir|hidden|notes|Volume|MACOSX|thumbnails|movie|too-deep/.test(p)), 'nothing hidden, system or not a photo');
  h.assert(r.paths.some((p) => /d15\/ok\.jpg$/.test(p)), 'the 16th level is read');
  h.assert.equal(r.stats, 301, 'each photo asked for its size and date once, nothing else opened');
  h.assert.equal(r.writes, 0, 'nothing written to the folder');
  h.assert(r.f.name === 'Photos' && r.f.kind === 'fs' && r.f.count === 301 && r.f.bytes === r.bytes && r.f.synced && r.f.skipped === 0, 'the folder record: ' + JSON.stringify(r.f));
  h.assert.equal(r.dirs[0], '', 'the folder itself first');
  h.assert(['Empty', 'Family', 'Trips', 'Trips/2023', 'Trips/2024', 'Trips/2024/Day 1'].every((d) => r.dirs.indexOf(d) > 0), 'sub folders, the empty one too: ' + r.dirs.slice(0, 8));
  h.assert(!r.dirs.some((d) => /^\.|node_modules|RECYCLE|d16$/.test(d)), 'no hidden sub folder: ' + r.dirs);
  h.assert(r.one && r.one.dir === 'Trips/2024/Day 1' && r.one.name === 'D0007.jpg' && r.one.ext === 'jpg' && r.one.type === 'image/jpeg' && r.one.size === 'Trips/2024/Day 1/D0007.jpg'.length && r.one.mtime > 0 && r.one.w === 0 && r.one.exif === null && r.one.bad === '', 'an item: ' + JSON.stringify(r.one));
  h.assert(r.heic && r.heic.ext === 'heic' && r.heic.type === 'image/heic', 'file endings in capitals: ' + JSON.stringify(r.heic));
  h.assert(r.itemEvents.length === 1 && r.itemEvents[0].added === 301 && r.itemEvents[0].folder === id, 'one items event for the whole read: ' + JSON.stringify(r.itemEvents));
  h.assert(r.phases.indexOf('walk') >= 0 && r.phases.indexOf('read') >= 0 && r.phases[r.phases.length - 1] === 'done' && r.syncN < 60, 'progress, not one event per photo: ' + r.syncN + ' ' + r.phases.slice(0, 5));
  h.assert(r.done.id === id && r.done.result.added === 301 && r.done.total === 301, 'the last sync event carries the result');
  h.assert(r.folderEvents >= 1, 'folders event');
  h.assert.equal(r.inDb, 301, 'kept in the database');
  h.assert.equal(r.perm, 'granted', 'access');
  h.assert.noErrors(page);
};

cases['reading again finds new, changed and removed photos; a changed photo loses its thumbnail and details, a removed one its records'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => fsx.big());
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], K = (p) => id + ':' + p;
    const thumb = (p) => ({ key: K(p), sig: 'x', blob: new Blob(['t']), tw: 1, th: 1, at: 1 });
    await G.db.batch([{ store: 'thumbs', put: thumb('IMG_0001.jpg') }, { store: 'thumbs', put: thumb('IMG_0002.jpg') }, { store: 'thumbs', put: thumb('IMG_0005.jpg') },
      { store: 'meta', put: { key: K('IMG_0001.jpg'), tags: ['keep'], fav: true } }, { store: 'meta', put: { key: K('IMG_0002.jpg'), tags: ['x'], fav: false } },
      { store: 'albums', put: { id: 'a1', name: 'Best', keys: [K('IMG_0001.jpg'), K('IMG_0002.jpg'), K('IMG_0003.jpg')], created: 1, cover: K('IMG_0002.jpg') } }]);
    G.index.patch(K('IMG_0001.jpg'), { w: 4000, h: 3000, taken: 5, exif: { make: 'X' } });
    G.index.patch(K('IMG_0005.jpg'), { w: 10, h: 10 });
    await G.index.flush();
    /* Nothing changed: nothing written, no event. */
    window.__ev.length = 0;
    const s0 = fsx.stats;
    const same = await G.folders.sync(id);
    const quiet = { items: window.__ev.filter((e) => e[0] === 'items').length, folders: window.__ev.filter((e) => e[0] === 'folders').length, stats: fsx.stats - s0 };
    /* Outside changes. */
    fsx.add(root, 'new-one.jpg'); fsx.add(root, 'Brand New/new-two.webp'); fsx.add(root, '.Trash/new-hidden.jpg');
    const f1 = fsx.at(root, 'IMG_0001.jpg'); f1._b = new Blob(['saved over, longer']); f1._m += 5000;
    await root.removeEntry('IMG_0002.jpg'); await root.removeEntry('IMG_0003.jpg'); await fsx.at(root, 'Family').removeEntry('F0001.HEIC');
    window.__ev.length = 0;
    const res = await G.folders.sync(id);
    const ev = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    const f = (await G.folders.list())[0];
    const ac = new AbortController(); ac.abort();
    return { same, quiet, res, ev, count: f.count, n: G.index.all().length, dirs: G.index.dirs(id),
      changed: G.index.get(K('IMG_0001.jpg')), untouched: G.index.get(K('IMG_0005.jpg')),
      thumb1: !!(await window.__rec('thumbs', K('IMG_0001.jpg'))), meta1: await window.__rec('meta', K('IMG_0001.jpg')),
      thumb2: !!(await window.__rec('thumbs', K('IMG_0002.jpg'))), meta2: !!(await window.__rec('meta', K('IMG_0002.jpg'))), item2: !!(await window.__rec('items', K('IMG_0002.jpg'))),
      thumb5: !!(await window.__rec('thumbs', K('IMG_0005.jpg'))), album: await window.__rec('albums', 'a1'), has2: !!G.index.get(K('IMG_0002.jpg')),
      stopped: await window.__code(G.folders.sync(id, { signal: ac.signal })) };
  }, id);
  h.assert(r.same.added === 0 && r.same.changed === 0 && r.same.removed === 0 && r.same.total === 301, 'nothing changed: ' + JSON.stringify(r.same));
  h.assert(r.quiet.items === 0 && r.quiet.folders === 0 && r.quiet.stats === 301, 'a quiet read sends no items or folders event: ' + JSON.stringify(r.quiet));
  h.assert(r.res.added === 2 && r.res.changed === 1 && r.res.removed === 3 && r.res.total === 300, 'the difference: ' + JSON.stringify(r.res));
  h.assert(r.ev.length === 1 && r.ev[0].added.length === 2 && r.ev[0].changed[0] === id + ':IMG_0001.jpg' && r.ev[0].removed.length === 3, 'one items event names them: ' + JSON.stringify(r.ev));
  h.assert(r.count === 300 && r.n === 300, 'counts follow');
  h.assert(r.dirs.indexOf('Brand New') > 0, 'the new sub folder is known');
  h.assert(r.changed.size === 18 && r.changed.w === 0 && r.changed.h === 0 && r.changed.taken === 0 && r.changed.exif === null, 'a changed photo is read afresh: ' + JSON.stringify(r.changed));
  h.assert(!r.thumb1 && r.meta1 && r.meta1.tags[0] === 'keep', 'its thumbnail is dropped, its tags stay');
  h.assert(!r.thumb2 && !r.meta2 && !r.item2 && !r.has2, 'a removed photo leaves nothing behind');
  h.assert(r.untouched.w === 10 && r.thumb5, 'an unchanged photo keeps its details and thumbnail');
  h.assert(r.album.keys.length === 1 && r.album.keys[0] === id + ':IMG_0001.jpg' && r.album.cover === '', 'albums drop the removed photos: ' + JSON.stringify(r.album));
  h.assert.equal(r.stopped, 'aborted', 'a stopped read');
  h.assert.noErrors(page);
};

cases['access asked again after a restart: nothing is read or asked until a click on allow; coming back to the tab reads folders again'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => { const r = fsx.root('Cam'); for (let i = 0; i < 12; i++) fsx.add(r, 'c' + i + '.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, f = (await G.folders.list())[0], out = {};
    const vis = async () => { document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 300)); };
    /* Read a moment ago: coming back to the tab does nothing. */
    let s = fsx.stats; await vis(); out.fresh = fsx.stats - s;
    /* Read long ago: read again. */
    f.synced = Date.now() - 120000; fsx.add(window.__roots[id], 'while-away.jpg');
    s = fsx.stats; await vis(); out.stale = fsx.stats - s; out.found = !!G.index.get(id + ':while-away.jpg');
    /* The browser wants to be asked again. */
    fsx.perm = 'prompt'; f.synced = Date.now() - 120000;
    out.perm = await G.folders.permission(id);
    s = fsx.stats; await vis(); await G.folders.syncAll(); out.locked = fsx.stats - s; out.asked = fsx.requests;
    out.sync = await window.__code(G.folders.sync(id));
    out.write = await window.__code(G.files.write(id, '', 'x.jpg', new Blob(['x'])));
    out.rename = await window.__code(G.files.rename(id + ':c1.jpg', 'c1b.jpg'));
    out.get = await window.__code(G.files.get(id + ':c1.jpg'));
    out.kept = G.index.all().length;
    fsx.add(window.__roots[id], 'after-allow.jpg');
    out.state = await G.folders.allow(id);
    out.asked2 = fsx.requests; out.after = !!G.index.get(id + ':after-allow.jpg');
    return out;
  }, id);
  h.assert.equal(r.fresh, 0, 'read a moment ago: not read again');
  h.assert(r.stale === 13 && r.found, 'back on the tab after a while: read again (' + r.stale + ')');
  h.assert.equal(r.perm, 'prompt', 'permission reports prompt');
  h.assert(r.locked === 0 && r.asked === 0, 'no read and no question without a click: ' + JSON.stringify(r));
  h.assert(r.sync === 'denied' && r.write === 'denied' && r.rename === 'denied' && r.get === 'denied', 'every call says denied: ' + JSON.stringify(r));
  h.assert.equal(r.kept, 13, 'what was known stays listed');
  h.assert(r.state === 'granted' && r.asked2 === 1 && r.after, 'allow asks once and reads the folder: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

const renameCase = (opt) => async ({ browser, base, h }) => {
  const page = await setup(browser, base, h, opt);
  const id = await addTree(page, (fsx) => { const r = fsx.root('R'); ['a.jpg', 'b.jpg', 'Sub/c.jpg', 'Sub/d.jpg', 'Sub/e.png'].forEach((p) => fsx.add(r, p)); fsx.dir(r, 'Sub/dir.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], K = (p) => id + ':' + p, out = {};
    await G.db.batch([{ store: 'thumbs', put: { key: K('Sub/c.jpg'), sig: 'old', blob: new Blob(['thumb-c']), tw: 3, th: 2, at: 1 } },
      { store: 'meta', put: { key: K('Sub/c.jpg'), tags: ['sea', 'best'], fav: true } },
      { store: 'albums', put: { id: 'al', name: 'A', keys: [K('a.jpg'), K('Sub/c.jpg')], created: 1, cover: K('Sub/c.jpg') } },
      { store: 'albums', put: { id: 'other', name: 'B', keys: [K('b.jpg')], created: 2, cover: '' } }]);
    G.index.patch(K('Sub/c.jpg'), { w: 800, h: 600, taken: 99 });
    window.__ev.length = 0;
    const before = fsx.ls(root).join();
    /* Onto a name that is taken: refused, nothing changes. */
    out.exists = await window.__code(G.files.rename(G.index.get(K('Sub/c.jpg')), 'd.jpg'));
    out.existsDir = await window.__code(G.files.rename(G.index.get(K('Sub/c.jpg')), 'dir.jpg'));
    out.bad = await Promise.all(['', 'a/b.jpg', 'x?.jpg', 'c.txt', '.c.jpg', 'c.jpg.'].map((n) => window.__code(G.files.rename(K('Sub/c.jpg'), n))));
    out.gone = await window.__code(G.files.rename(K('nope.jpg'), 'x.jpg'));
    out.unchanged = fsx.ls(root).join() === before && !!G.index.get(K('Sub/c.jpg')) && (await fsx.text(root, 'Sub/d.jpg')) === 'Sub/d.jpg' && window.__ev.filter((e) => e[0] === 'items').length === 0;
    /* A real rename. */
    const item = await G.files.rename(G.index.get(K('Sub/c.jpg')), 'Coast.JPG');
    out.item = item; out.ls = fsx.ls(root); out.text = await fsx.text(root, 'Sub/Coast.JPG');
    out.oldItem = !!G.index.get(K('Sub/c.jpg')); out.same = G.index.get(K('Sub/Coast.JPG')) === item;
    out.thumbOld = !!(await window.__rec('thumbs', K('Sub/c.jpg'))); out.thumb = await window.__rec('thumbs', K('Sub/Coast.JPG'));
    out.thumbText = out.thumb ? await out.thumb.blob.text() : ''; if (out.thumb) delete out.thumb.blob;
    out.metaOld = !!(await window.__rec('meta', K('Sub/c.jpg'))); out.meta = await window.__rec('meta', K('Sub/Coast.JPG'));
    out.album = await window.__rec('albums', 'al'); out.other = await window.__rec('albums', 'other');
    await G.index.flush();
    out.dbOld = !!(await window.__rec('items', K('Sub/c.jpg'))); out.db = await window.__rec('items', K('Sub/Coast.JPG'));
    out.ev = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.moves = fsx.moves;
    /* The same name: nothing to do. */
    out.noop = (await G.files.rename(item, 'Coast.JPG')).key;
    /* The file is gone from the device. */
    await root.removeEntry('b.jpg');
    out.vanished = await window.__code(G.files.rename(K('b.jpg'), 'b2.jpg'));
    const again = await G.folders.sync(id);
    out.again = again;
    return out;
  }, id);
  h.assert.equal(r.exists, 'exists', 'a taken name');
  h.assert.equal(r.existsDir, 'exists', 'a name held by a folder');
  h.assert(r.bad.every((c) => c === 'invalid'), 'names that cannot be used: ' + r.bad);
  h.assert.equal(r.gone, 'gone', 'a photo that is not listed');
  h.assert(r.unchanged, 'a refused rename changes nothing on the device or in the index');
  h.assert(r.item.key === id + ':Sub/Coast.JPG' && r.item.name === 'Coast.JPG' && r.item.dir === 'Sub' && r.item.ext === 'jpg' && r.item.path === 'Sub/Coast.JPG', 'the new item: ' + JSON.stringify(r.item));
  h.assert(r.item.w === 800 && r.item.taken === 99, 'details read earlier stay with it');
  h.assert(r.ls.indexOf('Sub/Coast.JPG') >= 0 && r.ls.indexOf('Sub/c.jpg') < 0 && !r.ls.some((p) => /renaming/.test(p)), 'renamed on the device: ' + r.ls);
  h.assert.equal(r.text, 'Sub/c.jpg', 'the same bytes');
  h.assert(!r.oldItem && r.same, 'the index holds the new key only');
  h.assert(!r.thumbOld && r.thumb && r.thumbText === 'thumb-c' && r.thumb.sig === r.item.size + ':' + r.item.mtime && r.thumb.tw === 3, 'the thumbnail follows: ' + JSON.stringify(r.thumb));
  h.assert(!r.metaOld && r.meta && r.meta.fav === true && r.meta.tags.join() === 'sea,best', 'tags and favourite follow: ' + JSON.stringify(r.meta));
  h.assert(r.album.keys.join() === [id + ':a.jpg', id + ':Sub/Coast.JPG'].join() && r.album.cover === id + ':Sub/Coast.JPG', 'the album points at the new key: ' + JSON.stringify(r.album));
  h.assert.equal(r.other.keys.join(), id + ':b.jpg', 'other albums are left alone');
  h.assert(!r.dbOld && r.db && r.db.w === 800, 'the database too: ' + JSON.stringify(r.db));
  h.assert(r.ev.length === 1 && r.ev[0].moved.length === 1 && r.ev[0].moved[0].join() === [id + ':Sub/c.jpg', id + ':Sub/Coast.JPG'].join() && r.ev[0].folder === id, 'one items event with moved: ' + JSON.stringify(r.ev));
  h.assert(opt && opt.noMove ? r.moves === 0 : r.moves === 1, 'moved by the browser where it can, copied where it cannot: ' + r.moves);
  h.assert.equal(r.noop, id + ':Sub/Coast.JPG', 'the same name again');
  h.assert.equal(r.vanished, 'gone', 'a file removed outside');
  h.assert(r.again.added === 0 && r.again.changed === 0 && r.again.removed === 1, 'the index matches the device afterwards: ' + JSON.stringify(r.again));
  h.assert.noErrors(page);
};
cases['rename one photo: its thumbnail, tags and album places follow; a taken or bad name is refused and changes nothing'] = renameCase({});
cases['rename where the browser has no move: the bytes are copied, checked, and only then the old file is removed'] = renameCase({ noMove: true });

cases['a.JPG to a.jpg works where the file system ignores case, and never lands on another file'] = async ({ browser, base, h }) => {
  for (const opt of [{ ci: true }, { ci: true, noMove: true }, { ci: false }]) {
    const page = await setup(browser, base, h, opt);
    const id = await addTree(page, (fsx) => { const r = fsx.root('Case'); fsx.add(r, 'a.JPG'); fsx.add(r, 'b.jpg'); if (!fsx.ci) fsx.add(r, 'B.JPG'); return r; });
    const r = await page.evaluate(async (id) => {
      const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id];
      const item = await G.files.rename(id + ':a.JPG', 'a.jpg');
      const clash = fsx.ci ? await window.__code(G.files.rename(id + ':b.jpg', 'A.JPG')) : await window.__code(G.files.rename(id + ':b.jpg', 'B.JPG'));
      const many = await G.files.renameMany([{ key: id + ':b.jpg', name: 'B.jpg' }]);
      return { key: item.key, ls: fsx.ls(root), text: await fsx.text(root, 'a.jpg'), clash, many: many[0].ok || many[0].error.code, sync: await G.folders.sync(id) };
    }, id);
    const tag = JSON.stringify(opt) + ' ';
    h.assert.equal(r.key, id + ':a.jpg', tag + 'the new key');
    h.assert(r.ls.indexOf('a.jpg') >= 0 && r.ls.indexOf('a.JPG') < 0 && !r.ls.some((p) => /renaming/.test(p)), tag + 'on the device: ' + r.ls);
    h.assert.equal(r.text, 'a.JPG', tag + 'the same bytes');
    h.assert.equal(r.clash, 'exists', tag + 'a name another file holds');
    h.assert.equal(r.many, true, tag + 'case only through renameMany: ' + r.many);
    h.assert(r.sync.added === 0 && r.sync.removed === 0, tag + 'index and device agree: ' + JSON.stringify(r.sync));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

const manyCase = (opt) => async ({ browser, base, h }) => {
  const page = await setup(browser, base, h, opt);
  const id = await addTree(page, (fsx) => { const r = fsx.root('M'); ['a', 'b', 'c', 'd', 'f', 'g', 'h', 'i', 'j', 'p', 'q', 'r', 's', 'u', 'v', 'taken', 'Sub/a', 'Sub/b'].forEach((n) => fsx.add(r, n + '.jpg')); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], K = (p) => id + ':' + p, out = {};
    await G.db.batch([{ store: 'meta', put: { key: K('a.jpg'), tags: ['was-a'], fav: true } }, { store: 'meta', put: { key: K('b.jpg'), tags: ['was-b'], fav: false } },
      { store: 'thumbs', put: { key: K('a.jpg'), sig: 's', blob: new Blob(['thumb-a']), tw: 1, th: 1, at: 1 } },
      { store: 'meta', put: { key: K('c.jpg'), tags: ['was-c'], fav: false } },
      { store: 'albums', put: { id: 'al', name: 'A', keys: [K('a.jpg'), K('b.jpg'), K('c.jpg'), K('taken.jpg')], created: 1, cover: K('b.jpg') } }]);
    window.__ev.length = 0;
    const seen = [];
    const list = [
      { key: K('a.jpg'), name: 'b.jpg' }, { key: K('b.jpg'), name: 'a.jpg' },            /* a swap */
      { key: K('c.jpg'), name: 'd.jpg' }, { key: K('d.jpg'), name: 'e.jpg' },            /* a chain: e is free */
      { key: K('f.jpg'), name: 'same.jpg' }, { key: K('g.jpg'), name: 'SAME.jpg' },      /* two photos, one name */
      { key: K('h.jpg'), name: 'taken.jpg' },                                            /* onto a file not in the list */
      { key: K('i.jpg'), name: 'h.jpg' },                                                /* onto h, which could not move */
      { key: K('j.jpg'), name: 'fresh.jpg' },
      { key: K('p.jpg'), name: 'q.jpg' }, { key: K('q.jpg'), name: 'r.jpg' }, { key: K('r.jpg'), name: 'p.jpg' },   /* three in a ring */
      { key: K('s.jpg'), name: 'bad/name.jpg' }, { key: K('missing.jpg'), name: 'z.jpg' }, { key: K('u.jpg'), name: 'u.jpg' },
      { key: K('Sub/a.jpg'), name: 'b.jpg' }, { key: K('Sub/b.jpg'), name: 'a.jpg' }     /* the same swap in another folder */
    ];
    const res = await G.files.renameMany(list, { onProgress: (p) => seen.push(p.done + '/' + p.total) });
    out.res = res.map((x) => (x.ok ? 'ok:' + (x.item ? x.item.path : '') : x.error.code));
    out.keys = res.map((x) => x.key);
    out.ls = fsx.ls(root);
    out.text = {}; for (const p of ['a.jpg', 'b.jpg', 'd.jpg', 'e.jpg', 'p.jpg', 'q.jpg', 'r.jpg', 'h.jpg', 'i.jpg', 'f.jpg', 'taken.jpg', 'Sub/a.jpg', 'Sub/b.jpg']) out.text[p] = await fsx.text(root, p);
    out.metaA = await window.__rec('meta', K('a.jpg')); out.metaB = await window.__rec('meta', K('b.jpg')); out.metaD = await window.__rec('meta', K('d.jpg')); out.metaC = !!(await window.__rec('meta', K('c.jpg')));
    const tb = await window.__rec('thumbs', K('b.jpg')); out.thumbB = tb ? await tb.blob.text() : ''; out.thumbA = !!(await window.__rec('thumbs', K('a.jpg')));
    out.album = await window.__rec('albums', 'al');
    out.ev = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.seen = seen;
    out.index = G.index.all().map((i) => i.path).sort();
    out.sync = await G.folders.sync(id);
    /* Stop asked before it starts: nothing moves. */
    const ac = new AbortController(); ac.abort();
    const before = fsx.ls(root).join();
    const st = await G.files.renameMany([{ key: K('a.jpg'), name: 'b.jpg' }, { key: K('b.jpg'), name: 'a.jpg' }, { key: K('u.jpg'), name: 'uu.jpg' }], { signal: ac.signal });
    out.stopped = st.map((x) => (x.ok ? 'ok' : x.error.code)); out.still = fsx.ls(root).join() === before;
    /* Stop asked while the first files of a swap are under temporary names: they step back. */
    const ac2 = new AbortController(); let n = 0;
    if (!fsx.noMove) { const orig = fsx.at(root, 'a.jpg').move; fsx.at(root, 'a.jpg').move = function () { ac2.abort(); return orig.apply(this, arguments); }; n = 1; }
    else ac2.abort();
    const st2 = await G.files.renameMany([{ key: K('a.jpg'), name: 'b.jpg' }, { key: K('b.jpg'), name: 'a.jpg' }], { signal: ac2.signal });
    out.stopped2 = st2.map((x) => (x.ok ? 'ok' : x.error.code)); out.still2 = fsx.ls(root).join() === before; out.hooked = n;
    out.sync2 = await G.folders.sync(id);
    return out;
  }, id);
  h.assert.equal(r.res.join(' '), ['ok:b.jpg', 'ok:a.jpg', 'ok:d.jpg', 'ok:e.jpg', 'exists', 'exists', 'exists', 'exists', 'ok:fresh.jpg', 'ok:q.jpg', 'ok:r.jpg', 'ok:p.jpg', 'invalid', 'gone', 'ok:u.jpg', 'ok:Sub/b.jpg', 'ok:Sub/a.jpg'].join(' '), 'one answer per photo, in the order asked');
  h.assert(r.keys[0] === id + ':a.jpg' && r.keys[13] === id + ':missing.jpg', 'answers carry the key asked for');
  h.assert(r.text['a.jpg'] === 'b.jpg' && r.text['b.jpg'] === 'a.jpg', 'the swap: ' + JSON.stringify(r.text));
  h.assert(r.text['d.jpg'] === 'c.jpg' && r.text['e.jpg'] === 'd.jpg', 'the chain');
  h.assert(r.text['q.jpg'] === 'p.jpg' && r.text['r.jpg'] === 'q.jpg' && r.text['p.jpg'] === 'r.jpg', 'the ring of three');
  h.assert(r.text['Sub/a.jpg'] === 'Sub/b.jpg' && r.text['Sub/b.jpg'] === 'Sub/a.jpg', 'the swap in the sub folder');
  h.assert(r.text['h.jpg'] === 'h.jpg' && r.text['i.jpg'] === 'i.jpg' && r.text['f.jpg'] === 'f.jpg' && r.text['taken.jpg'] === 'taken.jpg', 'refused ones are untouched');
  h.assert(!r.ls.some((p) => /renaming|same/i.test(p)) && r.ls.length === 18, 'no temporary name left, no file lost: ' + r.ls);
  h.assert(r.metaB && r.metaB.tags[0] === 'was-a' && r.metaB.fav === true && r.metaA && r.metaA.tags[0] === 'was-b', 'tags swap with the photos: ' + JSON.stringify([r.metaA, r.metaB]));
  h.assert(r.metaD && r.metaD.tags[0] === 'was-c' && !r.metaC, 'tags follow along the chain');
  h.assert(r.thumbB === 'thumb-a' && !r.thumbA, 'the thumbnail follows its photo through the swap');
  h.assert(r.album.keys.join() === [id + ':b.jpg', id + ':a.jpg', id + ':d.jpg', id + ':taken.jpg'].join() && r.album.cover === id + ':a.jpg', 'album places follow: ' + JSON.stringify(r.album));
  h.assert(r.ev.length <= 4 && r.ev.reduce((a, e) => a + e.moved.length, 0) === 10, 'a few items events, ten moves: ' + r.ev.length);
  h.assert(r.seen.length === 17 && r.seen[16] === '17/17', 'progress for each photo: ' + r.seen.length);
  h.assert.equal(r.index.join(), r.ls.join(), 'the index lists what is on the device');
  h.assert(r.sync.added === 0 && r.sync.removed === 0, 'a read afterwards finds nothing new: ' + JSON.stringify(r.sync));
  h.assert(r.stopped.join() === 'aborted,aborted,aborted' && r.still, 'stopped before the start: ' + r.stopped);
  h.assert(r.stopped2.join() === 'aborted,aborted' && r.still2, 'stopped mid swap: every file back under its own name: ' + r.stopped2);
  h.assert(r.sync2.added === 0 && r.sync2.removed === 0, 'and the index still matches');
  h.assert.noErrors(page);
};
cases['rename many: swaps, chains and rings go through temporary names; duplicates and taken names fail alone; Stop leaves no file half way'] = manyCase({});
cases['rename many on a file system that ignores case and has no move'] = manyCase({ ci: true, noMove: true });

cases['write: keep both picks "name (2)", fail refuses, replace writes over; the new photo is in the index at once'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => { const r = fsx.root('W'); fsx.add(r, 'pic.jpg'); fsx.add(r, 'Out/pic (2).jpg'); fsx.add(r, 'Out/pic.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], K = (p) => id + ':' + p, out = {};
    const B = (t) => new Blob([t], { type: 'image/jpeg' });
    window.__ev.length = 0;
    const a = await G.files.write(id, '', 'pic.jpg', B('second'));
    out.a = a; out.aIn = G.index.get(a.key) === a;
    const b = await G.files.write(id, '', 'pic.jpg', B('third'), { conflict: 'keep-both' });
    const c = await G.files.write(id, 'Out', 'pic.jpg', B('fourth'));
    const d = await G.files.write(id, 'Out', 'pic (2).jpg', B('fifth'));
    out.names = [a.name, b.name, c.path, d.path];
    out.fail = await window.__code(G.files.write(id, '', 'pic.jpg', B('no'), { conflict: 'fail' }));
    out.orig = await fsx.text(root, 'pic.jpg');
    await G.db.put('thumbs', { key: K('pic.jpg'), sig: 's', blob: B('t'), tw: 1, th: 1, at: 1 });
    G.index.patch(K('pic.jpg'), { w: 50, h: 40 });
    const e = await G.files.write(id, '', 'pic.jpg', B('replaced with more'), { conflict: 'replace' });
    out.e = e; out.eText = await fsx.text(root, 'pic.jpg'); out.eThumb = !!(await window.__rec('thumbs', K('pic.jpg')));
    const n = await G.files.write(id, 'New/Deep', 'made.webp', B('made'), { conflict: 'fail' });
    out.n = n.path; out.dirs = G.index.dirs(id);
    out.bad = [await window.__code(G.files.write(id, '', 'a/b.jpg', B('x'))), await window.__code(G.files.write(id, '..', 'a.jpg', B('x'))), await window.__code(G.files.write(id, '', 'a.jpg', 'text')), await window.__code(G.files.write('nope', '', 'a.jpg', B('x')))];
    out.ls = fsx.ls(root);
    out.evNow = window.__ev.filter((e) => e[0] === 'items').length;
    await new Promise((r) => setTimeout(r, 250));
    const ev = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.ev = ev.map((e) => ({ added: e.added.length, changed: e.changed.length }));
    out.f = (await G.folders.list())[0]; out.fDb = await window.__rec('folders', id);
    out.sum = G.index.all().reduce((s, i) => s + i.size, 0);
    out.db = (await G.db.all('items')).length;
    out.sync = await G.folders.sync(id);
    return out;
  }, id);
  h.assert.equal(r.names.join('|'), 'pic (2).jpg|pic (3).jpg|Out/pic (3).jpg|Out/pic (4).jpg', 'keep both counts up past names already there');
  h.assert(r.a.size === 6 && r.a.mtime > 0 && r.a.type === 'image/jpeg' && r.aIn, 'the item is real and already in the index: ' + JSON.stringify(r.a));
  h.assert(r.fail === 'exists' && r.orig === 'pic.jpg', 'fail leaves the file alone');
  h.assert(r.e.key === id + ':pic.jpg' && r.e.size === 18 && r.e.w === 0 && r.eText === 'replaced with more' && !r.eThumb, 'replace writes over and the photo is read afresh: ' + JSON.stringify(r.e));
  h.assert(r.n === 'New/Deep/made.webp' && r.dirs.indexOf('New') > 0 && r.dirs.indexOf('New/Deep') > 0, 'folders are made as needed: ' + r.dirs);
  h.assert.equal(r.bad.join(), 'invalid,invalid,invalid,gone', 'bad names, bad data, no such folder');
  h.assert(r.ls.length === 8 && r.ls.indexOf('pic (3).jpg') >= 0, 'on the device: ' + r.ls);
  h.assert(r.ev.length >= 1 && r.ev.length <= 3 && r.ev.reduce((s, e) => s + e.added, 0) === 5 && r.ev.reduce((s, e) => s + e.changed, 0) === 1, 'writes are gathered into few items events (' + r.evNow + ' at once): ' + JSON.stringify(r.ev));
  h.assert(r.f.count === 8 && r.f.bytes === r.sum && r.fDb.count === 8, 'the folder totals follow: ' + r.f.count + ' ' + r.f.bytes + ' ' + r.sum);
  h.assert.equal(r.db, 8, 'in the database');
  h.assert(r.sync.added === 0 && r.sync.changed === 0 && r.sync.removed === 0, 'a read afterwards finds nothing to change: ' + JSON.stringify(r.sync));
  h.assert.noErrors(page);
};

const transferCase = (opt) => async ({ browser, base, h }) => {
  const page = await setup(browser, base, h, opt);
  const A = await addTree(page, (fsx) => { const r = fsx.root('A'); for (let i = 1; i <= 8; i++) fsx.add(r, 'a' + i + '.jpg'); fsx.add(r, 'Sub/s1.jpg'); fsx.add(r, 'Sub/a1.jpg'); return r; });
  const B = await addTree(page, (fsx) => { const r = fsx.root('B'); fsx.add(r, 'b1.jpg'); fsx.add(r, 'In/a3.jpg'); fsx.add(r, 'In/a4.jpg'); return r; });
  const r = await page.evaluate(async ([A, B]) => {
    const G = window.LEGallery, fsx = window.__fs, ra = window.__roots[A], rb = window.__roots[B], out = {};
    const K = (f, p) => f + ':' + p;
    const ops = [];
    ['a1.jpg', 'a2.jpg', 'a3.jpg', 'a5.jpg'].forEach((n) => { ops.push({ store: 'meta', put: { key: K(A, n), tags: ['t-' + n], fav: n === 'a1.jpg' } }, { store: 'thumbs', put: { key: K(A, n), sig: 's', blob: new Blob(['th-' + n]), tw: 1, th: 1, at: 1 } }); });
    ops.push({ store: 'albums', put: { id: 'al', name: 'A', keys: [K(A, 'a1.jpg'), K(A, 'a2.jpg'), K(A, 'a5.jpg'), K(B, 'b1.jpg')], created: 1, cover: K(A, 'a2.jpg') } });
    await G.db.batch(ops);
    G.index.patch(K(A, 'a1.jpg'), { w: 640, h: 480, taken: 7 });
    window.__ev.length = 0;
    /* Copy to another folder: both stay; the copy has the tags, the album still names the original. */
    const cp = await G.files.transfer([K(A, 'a1.jpg'), K(A, 'gone.jpg'), K(A, 'a1.jpg')], { folder: B, dir: 'In/New' }, { copy: true });
    out.cp = cp.map((x) => (x.ok ? x.item.key : x.error.code));
    out.cpBoth = (await fsx.text(ra, 'a1.jpg')) === 'a1.jpg' && (await fsx.text(rb, 'In/New/a1.jpg')) === 'a1.jpg';
    out.cpItem = G.index.get(K(B, 'In/New/a1.jpg')); out.cpSrc = !!G.index.get(K(A, 'a1.jpg'));
    out.cpMeta = await window.__rec('meta', K(B, 'In/New/a1.jpg')); out.cpMetaSrc = !!(await window.__rec('meta', K(A, 'a1.jpg')));
    const cpT = await window.__rec('thumbs', K(B, 'In/New/a1.jpg')); out.cpThumb = cpT ? await cpT.blob.text() : ''; out.cpThumbSig = cpT && cpT.sig === out.cpItem.size + ':' + out.cpItem.mtime;
    out.cpAlbum = (await window.__rec('albums', 'al')).keys.join();
    out.cpEv = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.dirsB = G.index.dirs(B);
    /* Move to another folder: gone from A only once it is in B; tags, thumbnail and album place go with it. */
    window.__ev.length = 0;
    const seen = [];
    const mv = await G.files.transfer([K(A, 'a2.jpg'), K(A, 'a3.jpg')], { folder: B, dir: 'In' }, { conflict: 'keep-both', onProgress: (p) => seen.push(p.done + '/' + p.total + (p.ok ? '' : '!')) });
    out.mv = mv.map((x) => (x.ok ? x.item.key : x.error.code));
    out.mvLsA = fsx.ls(ra); out.mvLsB = fsx.ls(rb);
    out.mvText = [await fsx.text(rb, 'In/a2.jpg'), await fsx.text(rb, 'In/a3 (2).jpg'), await fsx.text(rb, 'In/a3.jpg')];
    out.mvIdx = [!!G.index.get(K(A, 'a2.jpg')), !!G.index.get(K(B, 'In/a2.jpg')), !!G.index.get(K(B, 'In/a3 (2).jpg'))];
    out.mvMeta = [await window.__rec('meta', K(B, 'In/a2.jpg')), await window.__rec('meta', K(B, 'In/a3 (2).jpg')), await window.__rec('meta', K(A, 'a2.jpg'))];
    const mvT = await window.__rec('thumbs', K(B, 'In/a2.jpg')); out.mvThumb = mvT ? await mvT.blob.text() : ''; out.mvThumbOld = !!(await window.__rec('thumbs', K(A, 'a2.jpg')));
    out.mvAlbum = await window.__rec('albums', 'al');
    out.mvEv = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.seen = seen;
    /* A taken name with "skip": left where it is. */
    const sk = await G.files.transfer([K(A, 'a4.jpg'), K(A, 'a5.jpg')], { folder: B, dir: 'In' }, { conflict: 'skip' });
    out.sk = sk.map((x) => (x.ok ? x.item.key : x.error.code + (x.skipped ? ':skipped' : '')));
    out.skStill = (await fsx.text(ra, 'a4.jpg')) === 'a4.jpg' && (await fsx.text(rb, 'In/a4.jpg')) === 'In/a4.jpg' && !!G.index.get(K(A, 'a4.jpg'));
    out.skAlbum = (await window.__rec('albums', 'al')).keys.join();
    /* Inside one folder: the browser's own move, into a sub folder made for it. */
    const m0 = fsx.moves, w0 = fsx.writes;
    const same = await G.files.transfer([K(A, 'a6.jpg'), K(A, 'a1.jpg'), K(A, 'Sub/s1.jpg')], { folder: A, dir: 'Sub' }, {});
    out.same = same.map((x) => (x.ok ? x.item.key : x.error.code));
    out.sameMoves = fsx.moves - m0; out.sameWrites = fsx.writes - w0; out.noMove = fsx.noMove;
    out.sameLs = fsx.ls(ra);
    out.sameMeta = await window.__rec('meta', K(A, 'Sub/a1 (2).jpg'));
    out.sameW = G.index.get(K(A, 'Sub/a1 (2).jpg')).w;
    /* A copy next to itself. */
    const dup = await G.files.transfer([K(A, 'a7.jpg')], { folder: A, dir: '' }, { copy: true });
    out.dup = dup.map((x) => (x.ok ? x.item.key : x.error.code));
    /* Stop asked: the rest is left alone. */
    const ac = new AbortController(); ac.abort();
    out.stop = (await G.files.transfer([K(A, 'a8.jpg')], { folder: B, dir: '' }, { signal: ac.signal })).map((x) => (x.ok ? 'ok' : x.error.code));
    out.bad = [await window.__code(G.files.transfer([K(A, 'a8.jpg')], { folder: 'nope', dir: '' })), await window.__code(G.files.transfer([K(A, 'a8.jpg')], { folder: B, dir: 'x/../y' }))];
    await new Promise((r) => setTimeout(r, 200));
    const fl = await G.folders.list();
    out.counts = fl.map((f) => f.count); out.real = [fsx.ls(ra).length, fsx.ls(rb).length];
    out.idx = [G.index.byFolder(A).map((i) => i.path).sort().join(), G.index.byFolder(B).map((i) => i.path).sort().join()];
    out.ls = [fsx.ls(ra).join(), fsx.ls(rb).join()];
    out.syncA = await G.folders.sync(A); out.syncB = await G.folders.sync(B);
    return out;
  }, [A, B]);
  h.assert.equal(r.cp.join(), [B + ':In/New/a1.jpg', 'gone'].join(), 'copy: one answer per photo, a photo named twice is done once');
  h.assert(r.cpBoth && r.cpSrc, 'copy: both files exist');
  h.assert(r.cpItem && r.cpItem.w === 640 && r.cpItem.taken === 7 && r.cpItem.folder === B && r.cpItem.dir === 'In/New', 'copy: the new item keeps what was read: ' + JSON.stringify(r.cpItem));
  h.assert(r.cpMeta && r.cpMeta.tags[0] === 't-a1.jpg' && r.cpMeta.fav === true && r.cpMetaSrc, 'copy: tags on both');
  h.assert(r.cpThumb === 'th-a1.jpg' && r.cpThumbSig, 'copy: the thumbnail is reused, signed for the new file');
  h.assert.equal(r.cpAlbum, [A + ':a1.jpg', A + ':a2.jpg', A + ':a5.jpg', B + ':b1.jpg'].join(), 'copy: albums keep naming the original');
  h.assert(r.cpEv.length === 1 && r.cpEv[0].folder === B && r.cpEv[0].added.join() === B + ':In/New/a1.jpg' && r.cpEv[0].moved.length === 0, 'copy: one items event, added: ' + JSON.stringify(r.cpEv));
  h.assert(r.dirsB.indexOf('In/New') > 0, 'copy: the new sub folder is known');
  h.assert.equal(r.mv.join(), [B + ':In/a2.jpg', B + ':In/a3 (2).jpg'].join(), 'move: keep both gives the second a3 a new name');
  h.assert(r.mvLsA.indexOf('a2.jpg') < 0 && r.mvLsA.indexOf('a3.jpg') < 0 && r.mvLsB.indexOf('In/a2.jpg') >= 0, 'move: gone from A, in B');
  h.assert.equal(r.mvText.join(), 'a2.jpg,a3.jpg,In/a3.jpg', 'move: the right bytes, the file that was there untouched');
  h.assert.equal(r.mvIdx.join(), 'false,true,true', 'move: the index follows');
  h.assert(r.mvMeta[0] && r.mvMeta[0].tags[0] === 't-a2.jpg' && r.mvMeta[1] && r.mvMeta[1].tags[0] === 't-a3.jpg' && !r.mvMeta[2], 'move: tags go with the photos');
  h.assert(r.mvThumb === 'th-a2.jpg' && !r.mvThumbOld, 'move: the thumbnail goes too');
  h.assert(r.mvAlbum.keys.join() === [A + ':a1.jpg', B + ':In/a2.jpg', A + ':a5.jpg', B + ':b1.jpg'].join() && r.mvAlbum.cover === B + ':In/a2.jpg', 'move: the album names the new place: ' + JSON.stringify(r.mvAlbum));
  h.assert(r.mvEv.length === 1 && r.mvEv[0].moved.length === 2 && r.mvEv[0].moved[0].join() === [A + ':a2.jpg', B + ':In/a2.jpg'].join(), 'move: one items event with moved: ' + JSON.stringify(r.mvEv));
  h.assert.equal(r.seen.join(), '1/2,2/2', 'progress');
  h.assert.equal(r.sk.join(), ['exists:skipped', B + ':In/a5.jpg'].join(), 'skip: the taken name is skipped, the other moves');
  h.assert(r.skStill, 'skip: both files as they were');
  h.assert.equal(r.skAlbum, [A + ':a1.jpg', B + ':In/a2.jpg', B + ':In/a5.jpg', B + ':b1.jpg'].join(), 'skip: albums follow only what moved');
  h.assert.equal(r.same.join(), [A + ':Sub/a6.jpg', A + ':Sub/a1 (2).jpg', A + ':Sub/s1.jpg'].join(), 'inside one folder; a photo already there stays');
  h.assert(r.noMove ? (r.sameMoves === 0 && r.sameWrites === 2) : (r.sameMoves === 2 && r.sameWrites === 0), 'inside one folder the browser moves the file itself: ' + r.sameMoves + ' moves, ' + r.sameWrites + ' writes');
  h.assert(r.sameLs.indexOf('Sub/a6.jpg') >= 0 && r.sameLs.indexOf('a6.jpg') < 0 && r.sameLs.indexOf('Sub/a1.jpg') >= 0, 'on the device: ' + r.sameLs);
  h.assert(r.sameMeta && r.sameMeta.tags[0] === 't-a1.jpg' && r.sameW === 640, 'tags and details follow inside the folder too');
  h.assert.equal(r.dup.join(), A + ':a7 (2).jpg', 'a copy beside the original');
  h.assert.equal(r.stop.join(), 'aborted', 'stopped');
  h.assert.equal(r.bad.join(), 'gone,invalid', 'no such folder, bad path');
  h.assert.equal(r.counts.join(), r.real.join(), 'folder counts match the device');
  h.assert(r.idx[0] === r.ls[0] && r.idx[1] === r.ls[1], 'the index lists exactly what is on the device:\n' + r.idx.join('\n') + '\n' + r.ls.join('\n'));
  h.assert(r.syncA.added + r.syncA.removed + r.syncB.added + r.syncB.removed === 0, 'a read afterwards finds nothing to change');
  h.assert.noErrors(page);
};
cases['copy and move between two folders: tags, thumbnails and album places are kept; skip and keep both; one folder uses the browser move'] = transferCase({});
cases['copy and move where the browser has no move: copied, checked, then the original removed'] = transferCase({ noMove: true });

cases['a copy that does not arrive whole is thrown away and the original stays'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h, { noMove: true });
  const A = await addTree(page, (fsx) => { const r = fsx.root('A'); fsx.add(r, 'a.jpg', 'the whole photo'); fsx.add(r, 'b.jpg'); return r; });
  const B = await addTree(page, (fsx) => fsx.root('B'));
  const r = await page.evaluate(async ([A, B]) => {
    const G = window.LEGallery, fsx = window.__fs, ra = window.__roots[A], rb = window.__roots[B];
    /* The next file made in B loses bytes on the way. */
    const real = rb.getFileHandle;
    rb.getFileHandle = async function (n, o) { const fh = await real.call(rb, n, o); if (o && o.create) fh.createWritable = async () => ({ async write() {}, async close() { fh._b = new Blob(['cut']); }, async abort() {} }); return fh; };
    const mv = await G.files.transfer([A + ':a.jpg'], { folder: B, dir: '' }, {});
    const rn = await window.__code((async () => { const d = ra.getFileHandle; ra.getFileHandle = async function (n, o) { const fh = await d.call(ra, n, o); if (o && o.create) fh.createWritable = async () => ({ async write() {}, async close() { fh._b = new Blob(['cut']); }, async abort() {} }); return fh; }; try { return await G.files.rename(A + ':b.jpg', 'c.jpg'); } finally { ra.getFileHandle = d; } })());
    const wr = await window.__code(G.files.write(B, '', 'w.jpg', new Blob(['a full file'])));
    return { mv: mv[0].ok || mv[0].error.code, rn, wr, a: fsx.ls(ra).join(), b: fsx.ls(rb).join(), text: await fsx.text(ra, 'a.jpg'), idx: G.index.all().map((i) => i.key).sort().join() };
  }, [A, B]);
  h.assert.equal(r.mv, 'failed', 'the move says it failed');
  h.assert.equal(r.rn, 'failed', 'the rename says it failed');
  h.assert.equal(r.wr, 'failed', 'the write says it failed');
  h.assert(r.a === 'a.jpg,b.jpg' && r.b === '' && r.text === 'the whole photo', 'originals stay, broken copies are gone: [' + r.a + '] [' + r.b + ']');
  h.assert.equal(r.idx, [A + ':a.jpg', A + ':b.jpg'].join(), 'the index is as before');
  h.assert.noErrors(page);
};

cases['remove deletes the files and everything kept about them; new folders; forget keeps the files'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => { const r = fsx.root('D'); for (let i = 1; i <= 6; i++) fsx.add(r, 'x' + i + '.jpg'); fsx.add(r, 'Sub/y.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], K = (p) => id + ':' + p, out = {};
    await G.db.batch([{ store: 'meta', put: { key: K('x1.jpg'), tags: ['a'], fav: true } }, { store: 'thumbs', put: { key: K('x1.jpg'), sig: 's', blob: new Blob(['t']), tw: 1, th: 1, at: 1 } },
      { store: 'albums', put: { id: 'al', name: 'A', keys: [K('x1.jpg'), K('x3.jpg')], created: 1, cover: K('x1.jpg') } }]);
    await root.removeEntry('x2.jpg');   /* already deleted outside */
    window.__ev.length = 0;
    const seen = [];
    const res = await G.files.remove([K('x1.jpg'), K('x2.jpg'), K('Sub/y.jpg'), K('never.jpg')], { onProgress: (p) => seen.push(p.done) });
    out.res = res.map((x) => (x.ok ? 'ok' : x.error.code));
    out.ls = fsx.ls(root); out.idx = G.index.all().map((i) => i.path).sort();
    out.left = [!!(await window.__rec('items', K('x1.jpg'))), !!(await window.__rec('meta', K('x1.jpg'))), !!(await window.__rec('thumbs', K('x1.jpg')))];
    out.album = await window.__rec('albums', 'al');
    out.ev = window.__ev.filter((e) => e[0] === 'items').map((e) => e[1]);
    out.seen = seen;
    /* New folders. */
    out.mk = await G.files.mkdir(id, 'Sub', 'Inner');
    out.mk2 = await G.files.mkdir(id, '', 'Top');
    out.mkBad = [await window.__code(G.files.mkdir(id, '', 'Top')), await window.__code(G.files.mkdir(id, '', 'x3.jpg')), await window.__code(G.files.mkdir(id, '', 'a/b')), await window.__code(G.files.mkdir(id, '', '.hid')), await window.__code(G.files.mkdir(id, '', 'node_modules'))];
    out.mkReal = !!fsx.at(root, 'Sub/Inner') && fsx.at(root, 'Top').kind === 'directory';
    out.dirs = G.index.dirs(id);
    await new Promise((r) => setTimeout(r, 200));
    out.f = (await G.folders.list())[0].count; out.fDirs = (await window.__rec('folders', id)).dirs;
    out.sync = await G.folders.sync(id); out.dirsAfter = G.index.dirs(id);
    /* Forget: records go, files stay. */
    await G.db.put('meta', { key: K('x3.jpg'), tags: ['z'], fav: false });
    window.__ev.length = 0;
    await G.folders.forget(id);
    out.fg = { list: (await G.folders.list()).length, idx: G.index.all().length, items: (await G.db.all('items')).length, meta: (await G.db.all('meta')).length, album: (await window.__rec('albums', 'al')).keys.length,
      files: fsx.ls(root).length, ev: window.__ev.map((e) => e[0] + (e[1] && e[1].removed ? ':' + e[1].removed.length : '')).join(), dirs: G.index.dirs(id).join() };
    return out;
  }, id);
  h.assert.equal(r.res.join(), 'ok,ok,ok,gone', 'a file already deleted outside counts as removed');
  h.assert.equal(r.ls.join(), 'x3.jpg,x4.jpg,x5.jpg,x6.jpg', 'deleted on the device');
  h.assert.equal(r.idx.join(), 'x3.jpg,x4.jpg,x5.jpg,x6.jpg', 'and from the index');
  h.assert.equal(r.left.join(), 'false,false,false', 'no item, tags or thumbnail left');
  h.assert(r.album.keys.join() === id + ':x3.jpg' && r.album.cover === '', 'albums drop them: ' + JSON.stringify(r.album));
  h.assert(r.ev.length === 1 && r.ev[0].removed.length === 3, 'one items event: ' + JSON.stringify(r.ev));
  h.assert.equal(r.seen.join(), '1,2,3,4', 'progress');
  h.assert(r.mk === 'Sub/Inner' && r.mk2 === 'Top' && r.mkReal, 'new folders are made on the device');
  h.assert.equal(r.mkBad.join(), 'exists,exists,invalid,invalid,invalid', 'a taken or bad folder name');
  h.assert(r.dirs.indexOf('Sub/Inner') > 0 && r.dirs.indexOf('Top') > 0 && r.fDirs.indexOf('Top') > 0, 'and listed: ' + r.dirs);
  h.assert.equal(r.f, 4, 'the folder count follows');
  h.assert(r.sync.added + r.sync.changed + r.sync.removed === 0 && r.dirsAfter.join() === ',Sub,Sub/Inner,Top', 'a read agrees: ' + r.dirsAfter);
  h.assert(r.fg.list === 0 && r.fg.idx === 0 && r.fg.items === 0 && r.fg.meta === 0 && r.fg.album === 0 && r.fg.files === 4, 'forget: ' + JSON.stringify(r.fg));
  h.assert(/items:4/.test(r.fg.ev) && /folders/.test(r.fg.ev), 'forget tells the page: ' + r.fg.ev);
  h.assert.noErrors(page);
};

cases['where folders cannot be opened (Safari, Firefox): picked photos are kept as copies and can be renamed, written, moved, copied and removed'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, fsx = window.__fs, out = {};
    const keepPicker = window.showDirectoryPicker;
    window.showDirectoryPicker = undefined;
    out.caps = G.caps().fs; out.add = await window.__code(G.folders.add());
    const F = (path, text, m) => { const f = new File([text == null ? path : text], path.split('/').pop(), { type: 'image/jpeg', lastModified: m || 1700000000000 }); Object.defineProperty(f, 'webkitRelativePath', { value: path }); return f; };
    const picked = [F('Trip/coast.jpg'), F('Trip/hills.jpg'), F('Trip/Day 2/river.jpg'), F('Trip/Day 2/boat.png'), F('Trip/readme.txt'), F('Trip/.thumbs/x.jpg'), F('Trip/node_modules/y.jpg'), F('Trip/.hidden.jpg')];
    const f = await G.folders.addFiles(picked);
    const S = f.id, K = (p) => S + ':' + p;
    out.f = { name: f.name, kind: f.kind, count: f.count, bytes: f.bytes };
    out.paths = G.index.byFolder(S).map((i) => i.path).sort(); out.dirs = G.index.dirs(S);
    out.perm = await G.folders.permission(S); out.sync = await G.folders.sync(S); out.allow = await G.folders.allow(S);
    const got = await G.files.get(G.index.get(K('Day 2/river.jpg')));
    out.got = { name: got.name, text: await got.text(), isFile: got instanceof File, mtime: got.lastModified };
    out.item = G.index.get(K('coast.jpg'));
    /* Loose photos (no folder picked), then more of them. */
    const loose = await G.folders.addFiles([new File(['one'], 'one.jpg', { lastModified: 5 }), new File(['two'], 'two.jpg', { lastModified: 6 }), new File(['doc'], 'doc.pdf')], 'Picked');
    const L = loose.id;
    await G.folders.addToStored(L, [new File(['one'], 'one.jpg', { lastModified: 5 }), new File(['one again, edited'], 'one.jpg', { lastModified: 9 }), new File(['three'], 'three.jpg')]);
    out.loose = { name: loose.name, paths: G.index.byFolder(L).map((i) => i.path).sort(), count: (await G.folders.list())[1].count };
    /* Rename, with records following. */
    await G.db.batch([{ store: 'meta', put: { key: K('coast.jpg'), tags: ['sea'], fav: true } }, { store: 'thumbs', put: { key: K('coast.jpg'), sig: 's', blob: new Blob(['th']), tw: 1, th: 1, at: 1 } },
      { store: 'albums', put: { id: 'al', name: 'A', keys: [K('coast.jpg'), K('hills.jpg')], created: 1, cover: '' } }]);
    window.__ev.length = 0;
    const ren = await G.files.rename(K('coast.jpg'), 'Coast line.jpg');
    out.ren = { key: ren.key, text: await (await G.files.get(ren)).text(), oldBlob: !!(await window.__rec('blobs', K('coast.jpg'))), old: !!G.index.get(K('coast.jpg')),
      meta: await window.__rec('meta', ren.key), thumb: !!(await window.__rec('thumbs', ren.key)), album: (await window.__rec('albums', 'al')).keys.join(),
      ev: window.__ev.filter((e) => e[0] === 'items').map((e) => e[1].moved.length).join() };
    out.renExists = await window.__code(G.files.rename(K('hills.jpg'), 'Coast line.jpg'));
    out.renCase = (await G.files.rename(K('hills.jpg'), 'HILLS.jpg')).key;
    /* A swap. */
    const sw = await G.files.renameMany([{ key: K('Day 2/river.jpg'), name: 'boat.png' }, { key: K('Day 2/boat.png'), name: 'river.jpg' }, { key: K('HILLS.jpg'), name: 'Coast line.jpg' }]);
    out.sw = sw.map((x) => (x.ok ? x.item.path : x.error.code));
    out.swText = [await (await G.files.get(K('Day 2/boat.png'))).text(), await (await G.files.get(K('Day 2/river.jpg'))).text()];
    /* Write. */
    const w1 = await G.files.write(S, '', 'Coast line.jpg', new Blob(['edited']));
    const w2 = await G.files.write(S, 'Edits', 'new.webp', new Blob(['made']), { conflict: 'fail' });
    out.w = [w1.path, w2.path, await (await G.files.get(w1)).text(), await window.__code(G.files.write(S, '', 'Coast line.jpg', new Blob(['x']), { conflict: 'fail' })), await window.__code(G.files.write(S, '', 'notes.txt', new Blob(['x'])))];
    const w3 = await G.files.write(S, '', 'Coast line.jpg', new Blob(['over']), { conflict: 'replace' });
    out.w3 = [w3.size, await (await G.files.get(w3)).text()];
    out.mk = [await G.files.mkdir(S, '', 'Album'), await window.__code(G.files.mkdir(S, '', 'Album'))];
    /* Between two kept folders. */
    const t1 = await G.files.transfer([K('Coast line (2).jpg'), K('HILLS.jpg')], { folder: L, dir: 'From trip' }, {});
    const t2 = await G.files.transfer([L + ':two.jpg'], { folder: S, dir: 'Day 2' }, { copy: true });
    out.t = t1.concat(t2).map((x) => (x.ok ? x.item.key : x.error.code));
    out.tText = [await (await G.files.get(L + ':From trip/HILLS.jpg')).text(), await (await G.files.get(K('Day 2/two.jpg'))).text(), await (await G.files.get(L + ':two.jpg')).text()];
    out.tOld = [!!(await window.__rec('blobs', K('HILLS.jpg'))), !!G.index.get(K('HILLS.jpg'))];
    out.tAlbum = (await window.__rec('albums', 'al')).keys.join();
    /* To and from a folder on the device. */
    window.showDirectoryPicker = keepPicker;
    const root = fsx.root('Disk'); fsx.add(root, 'd1.jpg'); fsx.add(root, 'd2.jpg'); fsx.pick = root;
    const disk = await G.folders.add(), D = disk.id;
    const x1 = await G.files.transfer([K('Coast line.jpg')], { folder: D, dir: 'Out' }, {});
    const x2 = await G.files.transfer([K('Day 2/boat.png')], { folder: D, dir: '' }, { copy: true });
    const x3 = await G.files.transfer([D + ':d1.jpg'], { folder: S, dir: '' }, {});
    const x4 = await G.files.transfer([D + ':d2.jpg'], { folder: S, dir: 'Kept' }, { copy: true });
    out.x = [x1, x2, x3, x4].map((x) => (x[0].ok ? x[0].item.key : x[0].error.code));
    out.xDisk = fsx.ls(root).join(); out.xText = [await fsx.text(root, 'Out/Coast line.jpg'), await fsx.text(root, 'boat.png'), await (await G.files.get(K('d1.jpg'))).text(), await (await G.files.get(K('Kept/d2.jpg'))).text()];
    out.xMeta = await window.__rec('meta', D + ':Out/Coast line.jpg'); out.xAlbum = (await window.__rec('albums', 'al')).keys.join();
    out.xOld = [!!(await window.__rec('blobs', K('Coast line.jpg'))), !!(await window.__rec('blobs', K('Day 2/boat.png')))];
    /* Remove, then forget. */
    const rm = await G.files.remove([K('d1.jpg'), K('Day 2/two.jpg')]);
    out.rm = rm.map((x) => x.ok).join() + ':' + [!!(await window.__rec('blobs', K('d1.jpg'))), !!G.index.get(K('d1.jpg'))].join();
    await new Promise((r) => setTimeout(r, 200));
    const fl = await G.folders.list();
    out.counts = fl.map((f) => f.kind + ':' + f.count + ':' + G.index.byFolder(f.id).length).join();
    out.blobCount = (await G.db.all('blobs')).length; out.storedItems = G.index.byFolder(S).length + G.index.byFolder(L).length;
    await G.folders.forget(S); await G.folders.forget(L);
    out.after = [(await G.db.all('blobs')).length, (await G.db.all('items')).length, G.index.all().length];
    return out;
  });
  h.assert(r.caps === false && r.add === 'unsupported', 'no folder chooser here: ' + r.add);
  h.assert(r.f.name === 'Trip' && r.f.kind === 'stored' && r.f.count === 4 && r.f.bytes > 0, 'named after the picked folder: ' + JSON.stringify(r.f));
  h.assert.equal(r.paths.join(), 'Day 2/boat.png,Day 2/river.jpg,coast.jpg,hills.jpg', 'sub folders kept; hidden, system and other files left out');
  h.assert.equal(r.dirs.join(), ',Day 2', 'its sub folders');
  h.assert(r.perm === 'granted' && r.allow === 'granted' && r.sync.total === 4 && r.sync.added === 0, 'no permission to ask for');
  h.assert(r.got.name === 'river.jpg' && r.got.text === 'Trip/Day 2/river.jpg' && r.got.isFile && r.got.mtime === 1700000000000, 'the photo comes back whole: ' + JSON.stringify(r.got));
  h.assert(r.item.size === 14 && r.item.mtime === 1700000000000 && r.item.type === 'image/jpeg' && r.item.dir === '', 'an item: ' + JSON.stringify(r.item));
  h.assert(r.loose.name === 'Picked' && r.loose.paths.join() === 'one (2).jpg,one.jpg,three.jpg,two.jpg' && r.loose.count === 4, 'the same photo again is not doubled, a different one of that name is kept beside it: ' + JSON.stringify(r.loose));
  h.assert(/Coast line\.jpg$/.test(r.ren.key) && r.ren.text === 'Trip/coast.jpg' && !r.ren.oldBlob && !r.ren.old && r.ren.meta.tags[0] === 'sea' && r.ren.thumb && /Coast line\.jpg/.test(r.ren.album) && r.ren.ev === '1', 'rename: ' + JSON.stringify(r.ren));
  h.assert.equal(r.renExists, 'exists', 'rename onto a taken name');
  h.assert(/:HILLS\.jpg$/.test(r.renCase), 'capitals only');
  h.assert.equal(r.sw.join(), 'Day 2/boat.png,Day 2/river.jpg,exists', 'a swap, and a taken name beside it');
  h.assert.equal(r.swText.join(), 'Trip/Day 2/river.jpg,Trip/Day 2/boat.png', 'the swap moved the photos, not just the names');
  h.assert.equal(r.w.join(), 'Coast line (2).jpg,Edits/new.webp,edited,exists,invalid', 'write keeps both; fail refuses; photos only');
  h.assert.equal(r.w3.join(), '4,over', 'replace');
  h.assert.equal(r.mk.join(), 'Album,exists', 'new folder');
  h.assert(/From trip\/Coast line \(2\)\.jpg,.*From trip\/HILLS\.jpg,.*Day 2\/two\.jpg$/.test(r.t.join()), 'between kept folders: ' + r.t);
  h.assert.equal(r.tText.join(), 'Trip/hills.jpg,two,two', 'the bytes went along; a copy leaves the original');
  h.assert.equal(r.tOld.join(), 'false,false', 'a move leaves nothing behind');
  h.assert(/From trip\/HILLS\.jpg/.test(r.tAlbum), 'albums follow: ' + r.tAlbum);
  h.assert(/Out\/Coast line\.jpg,.*:boat\.png,.*:d1\.jpg,.*:Kept\/d2\.jpg$/.test(r.x.join()), 'to and from the device: ' + r.x);
  h.assert.equal(r.xDisk, 'Out/Coast line.jpg,boat.png,d2.jpg', 'on the device');
  h.assert.equal(r.xText.join(), 'over,Trip/Day 2/river.jpg,d1.jpg,d2.jpg', 'the right bytes each way');
  h.assert(r.xMeta && r.xMeta.tags[0] === 'sea' && /Out\/Coast line\.jpg/.test(r.xAlbum), 'tags and album places go to the device folder too');
  h.assert.equal(r.xOld.join(), 'false,true', 'moved out: copy dropped; copied out: copy kept');
  h.assert.equal(r.rm, 'true,true:false,false', 'removed');
  h.assert(r.counts.split(',').every((c) => { const p = c.split(':'); return p[1] === p[2]; }), 'folder counts: ' + r.counts);
  h.assert.equal(r.blobCount, r.storedItems, 'one kept copy per photo, none stray');
  h.assert.equal(r.after.join(), '0,3,3', 'forget drops the copies; the device folder stays');
  h.assert.noErrors(page);
};

cases['the same folder added twice is one folder, read again; a dropped folder handle works the same and asks for access'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => { const r = fsx.root('Twice'); fsx.add(r, 'a.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], out = {};
    fsx.add(root, 'b.jpg');
    const again = await G.folders.add();
    out.same = again.id === id; out.n = (await G.folders.list()).length; out.count = again.count; out.b = !!G.index.get(id + ':b.jpg');
    fsx.pick = null;
    out.cancel = await G.folders.add();
    /* Another folder of the same name is another folder. */
    const other = fsx.root('Twice'); fsx.add(other, 'o.jpg'); fsx.pick = other;
    const o = await G.folders.add();
    out.other = o.id !== id && (await G.folders.list()).length === 2;
    out.order = (await G.folders.list()).map((f) => f.id).join() === [id, o.id].join();
    /* Dropped on the page. */
    fsx.add(root, 'c.jpg');
    const d = await G.folders.addHandle(root);
    out.drop = d.id === id && !!G.index.get(id + ':c.jpg') && (await G.folders.list()).length === 2;
    const fresh = fsx.root('Dropped'); fsx.add(fresh, 'd.jpg');
    fsx.perm = 'prompt';
    const d2 = await G.folders.addHandle(fresh);
    out.drop2 = { asked: fsx.requests, count: d2 && d2.count, n: (await G.folders.list()).length };
    fsx.perm = 'prompt'; fsx.grant = 'denied';
    out.refused = await G.folders.addHandle(fsx.root('No'));
    out.notDir = await window.__code(G.folders.addHandle(fsx.at(root, 'a.jpg')));
    out.n2 = (await G.folders.list()).length;
    return out;
  }, id);
  h.assert(r.same && r.n === 1 && r.count === 2 && r.b, 'the same folder: one record, read again: ' + JSON.stringify(r));
  h.assert.equal(r.cancel, null, 'a cancelled chooser');
  h.assert(r.other && r.order, 'a different folder with the same name is added, in order');
  h.assert(r.drop, 'a dropped folder that is already here is read again');
  h.assert(r.drop2.asked === 1 && r.drop2.count === 1 && r.drop2.n === 3, 'a dropped folder asks for access, then is added: ' + JSON.stringify(r.drop2));
  h.assert(r.refused === null && r.notDir === 'invalid' && r.n2 === 3, 'access refused: nothing added');
  h.assert.noErrors(page);
};

cases['details found later are written in batches, not one write per photo, and survive a reload of the index'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const id = await addTree(page, (fsx) => { const r = fsx.root('P'); for (let i = 0; i < 400; i++) fsx.add(r, 'p' + i + '.jpg'); return r; });
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, out = {};
    let tx = 0;
    const orig = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (s, m) { if (m === 'readwrite') tx++; return orig.apply(this, arguments); };
    window.__ev.length = 0;
    for (let i = 0; i < 400; i++) G.index.patch(id + ':p' + i + '.jpg', { w: 100 + i, h: 50, taken: i, exif: { make: 'M' } });
    G.index.patch(id + ':nope.jpg', { w: 1 });
    out.mem = G.index.get(id + ':p7.jpg').w;
    out.dbNow = (await window.__rec('items', id + ':p7.jpg')).w;
    await new Promise((r) => setTimeout(r, 900));
    out.dbLater = (await window.__rec('items', id + ':p399.jpg')).w;
    out.tx = tx; out.ev = window.__ev.length;
    IDBDatabase.prototype.transaction = orig;
    return out;
  }, id);
  h.assert.equal(r.mem, 107, 'in memory at once');
  h.assert.equal(r.dbNow, 0, 'not written for each call');
  h.assert.equal(r.dbLater, 499, 'written a moment later');
  h.assert(r.tx <= 2, '400 patches in one or two writes: ' + r.tx);
  h.assert.equal(r.ev, 0, 'no event per patch');
  /* A second page of the same browser profile: the index comes back from the database. */
  const page2 = await page.context().newPage();
  await page2.goto(base + '/404-not-a-page');
  await page2.addScriptTag({ url: base + '/assets/js/gallery/gallery-core.js' });
  await page2.addScriptTag({ url: base + '/assets/js/gallery/gallery-sync.js' });
  const again = await page2.evaluate(async (id) => {
    const G = window.LEGallery;
    await G.index.load();
    const f = (await G.folders.list())[0];
    return { n: G.index.all().length, w: G.index.get(id + ':p12.jpg').w, f: { name: f.name, count: f.count, kind: f.kind }, perm: await G.folders.permission(id), dirs: G.index.dirs(id).join() };
  }, id);
  h.assert(again.n === 400 && again.w === 112 && again.f.count === 400 && again.f.name === 'P', 'loaded again: ' + JSON.stringify(again));
  h.assert.noErrors(page);
};

cases['5,000 photos: first read, a quiet second read, 1,000 renames and 1,000 moves stay quick and use few database writes'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const t0 = Date.now();
  const id = await addTree(page, (fsx) => { const r = fsx.root('Big'); for (let i = 0; i < 5000; i++) fsx.add(r, 'Y' + (2000 + (i % 25)) + '/IMG_' + i + '.jpg'); return r; });
  const tAdd = Date.now() - t0;
  const r = await page.evaluate(async (id) => {
    const G = window.LEGallery, fsx = window.__fs, root = window.__roots[id], out = {};
    let tx = 0;
    const orig = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (s, m) { if (m === 'readwrite') tx++; return orig.apply(this, arguments); };
    let t = performance.now();
    out.quiet = await G.folders.sync(id); out.tQuiet = Math.round(performance.now() - t); out.txQuiet = tx;
    const items = G.index.byFolder(id).filter((i) => i.dir === 'Y2000' || i.dir === 'Y2001' || i.dir === 'Y2002' || i.dir === 'Y2003' || i.dir === 'Y2004');
    await G.db.batch(items.map((i) => ({ store: 'meta', put: { key: i.key, tags: ['t'], fav: false } })));
    tx = 0; window.__ev.length = 0; t = performance.now();
    const res = await G.files.renameMany(items.map((i, n) => ({ key: i.key, name: 'Holiday ' + String(n + 1).padStart(4, '0') + '.jpg' })));
    out.tRename = Math.round(performance.now() - t); out.txRename = tx; out.okRename = res.filter((x) => x.ok).length; out.n = items.length;
    out.evRename = window.__ev.filter((e) => e[0] === 'items').length;
    tx = 0; window.__ev.length = 0; t = performance.now();
    const mv = await G.files.transfer(res.map((x) => x.item.key), { folder: id, dir: 'Sorted' }, {});
    out.tMove = Math.round(performance.now() - t); out.txMove = tx; out.okMove = mv.filter((x) => x.ok).length; out.evMove = window.__ev.filter((e) => e[0] === 'items').length;
    out.meta = (await G.db.all('meta')).filter((m) => m.key.indexOf(id + ':Sorted/Holiday ') === 0).length;
    tx = 0; t = performance.now();
    const rm = await G.files.remove(mv.slice(0, 500).map((x) => x.item.key));
    out.tRemove = Math.round(performance.now() - t); out.txRemove = tx; out.okRemove = rm.filter((x) => x.ok).length;
    IDBDatabase.prototype.transaction = orig;
    out.ls = fsx.ls(root).length; out.idx = G.index.all().length;
    out.sync = await G.folders.sync(id);
    return out;
  }, id);
  console.log('    gallery-sync: 5,000 photos added in ' + tAdd + ' ms; quiet read ' + r.tQuiet + ' ms (' + r.txQuiet + ' writes); ' + r.n + ' renames ' + r.tRename + ' ms (' + r.txRename + ' writes, ' + r.evRename + ' events); '
    + r.okMove + ' moves ' + r.tMove + ' ms (' + r.txMove + ' writes, ' + r.evMove + ' events); 500 removals ' + r.tRemove + ' ms (' + r.txRemove + ' writes)');
  h.assert(tAdd < 20000, 'the first read of 5,000: ' + tAdd + ' ms');
  h.assert(r.quiet.total === 5000 && r.quiet.added === 0 && r.txQuiet <= 1 && r.tQuiet < 8000, 'a quiet read writes only the folder record: ' + JSON.stringify(r.quiet) + ' ' + r.txQuiet);
  h.assert(r.n === 1000 && r.okRename === 1000 && r.txRename <= 80 && r.evRename <= 60 && r.tRename < 20000, 'renames: ' + r.okRename + ' ok, ' + r.txRename + ' writes, ' + r.evRename + ' events');
  h.assert(r.okMove === 1000 && r.txMove <= 120 && r.evMove <= 30 && r.tMove < 20000, 'moves: ' + r.okMove + ' ok, ' + r.txMove + ' writes, ' + r.evMove + ' events');
  h.assert.equal(r.meta, 1000, 'every tag followed both changes');
  h.assert(r.okRemove === 500 && r.txRemove <= 20, 'removals: ' + r.txRemove + ' writes');
  h.assert(r.ls === 4500 && r.idx === 4500 && r.sync.added + r.sync.removed + r.sync.changed === 0, 'device and index agree: ' + r.ls + ' ' + r.idx + ' ' + JSON.stringify(r.sync));
  h.assert.noErrors(page);
};

cases['real file handles (the browser\'s private file system): add, read again, rename, swap, write, move, copy, remove; the folder is still there on a new page'] = async ({ browser, base, h }) => {
  const page = await setup(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, out = {};
    if (!navigator.storage || !navigator.storage.getDirectory) return { skip: true };
    const top = await navigator.storage.getDirectory();
    const put = async (dir, path, text) => { const parts = path.split('/'), name = parts.pop(); for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true }); const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(text == null ? path : text); await w.close(); };
    const ls = async (dir, pre) => { let o = []; for await (const [n, x] of dir.entries()) { const p = (pre ? pre + '/' : '') + n; if (x.kind === 'file') o.push(p); else o = o.concat(await ls(x, p)); } return o.sort(); };
    const text = async (dir, path) => { const parts = path.split('/'), name = parts.pop(); for (const p of parts) dir = await dir.getDirectoryHandle(p); return (await (await dir.getFileHandle(name)).getFile()).text(); };
    const ra = await top.getDirectoryHandle('gal-a', { create: true }), rb = await top.getDirectoryHandle('gal-b', { create: true });
    for (const p of ['a.jpg', 'b.jpg', 'c.JPG', 'Sub/d.png', 'Sub/e.jpg', '.hid/x.jpg', 'notes.txt']) await put(ra, p);
    await put(rb, 'z.jpg');
    out.move = G.caps().move;
    const fa = await G.folders.addHandle(ra), fb = await G.folders.addHandle(rb), A = fa.id, B = fb.id, K = (f, p) => f + ':' + p;
    out.count = [fa.count, fb.count]; out.paths = G.index.byFolder(A).map((i) => i.path).sort().join();
    out.again = (await G.folders.addHandle(await top.getDirectoryHandle('gal-a'))).id === A;
    out.stored = !!(await window.__rec('folders', A)).handle;
    await G.db.batch([{ store: 'meta', put: { key: K(A, 'a.jpg'), tags: ['ta'], fav: true } }, { store: 'meta', put: { key: K(A, 'b.jpg'), tags: ['tb'], fav: false } }]);
    out.ren = (await G.files.rename(K(A, 'Sub/d.png'), 'dee.png')).path;
    out.renExists = await window.__code(G.files.rename(K(A, 'Sub/e.jpg'), 'dee.png'));
    out.renCase = (await G.files.rename(K(A, 'c.JPG'), 'c.jpg')).path;
    const sw = await G.files.renameMany([{ key: K(A, 'a.jpg'), name: 'b.jpg' }, { key: K(A, 'b.jpg'), name: 'a.jpg' }]);
    out.sw = sw.map((x) => x.ok).join(); out.swText = [await text(ra, 'a.jpg'), await text(ra, 'b.jpg')].join(); out.swMeta = (await window.__rec('meta', K(A, 'b.jpg'))).tags[0];
    const w = await G.files.write(A, 'Out', 'a.jpg', new Blob(['written']));
    const w2 = await G.files.write(A, 'Out', 'a.jpg', new Blob(['written again']));
    out.w = [w.path, w2.path, w2.size, await text(ra, 'Out/a (2).jpg')].join();
    out.wFail = await window.__code(G.files.write(A, 'Out', 'a.jpg', new Blob(['x']), { conflict: 'fail' }));
    const mv = await G.files.transfer([K(A, 'b.jpg'), K(A, 'Sub/e.jpg')], { folder: B, dir: 'In' }, {});
    const cp = await G.files.transfer([K(A, 'a.jpg')], { folder: B, dir: '' }, { copy: true });
    const inner = await G.files.transfer([K(A, 'c.jpg')], { folder: A, dir: 'Sub' }, {});
    out.t = mv.concat(cp, inner).map((x) => (x.ok ? x.item.path : x.error.code)).join();
    out.tMeta = (await window.__rec('meta', K(B, 'In/b.jpg'))).tags[0];
    const rm = await G.files.remove([K(A, 'Out/a.jpg')]);
    out.rm = rm[0].ok;
    out.file = await (await G.files.get(K(B, 'In/b.jpg'))).text();
    out.lsA = (await ls(ra)).join(); out.lsB = (await ls(rb)).join();
    out.idxA = G.index.byFolder(A).map((i) => i.path).sort().join(); out.idxB = G.index.byFolder(B).map((i) => i.path).sort().join();
    const sa = await G.folders.sync(A), sb = await G.folders.sync(B);
    out.sync = sa.added + sa.changed + sa.removed + sb.added + sb.changed + sb.removed;
    out.A = A; out.B = B;
    return out;
  });
  if (r.skip) { console.log('skip: no private file system in this browser'); return; }
  h.assert.equal(r.count.join(), '5,1', 'photos found');
  h.assert.equal(r.paths, 'Sub/d.png,Sub/e.jpg,a.jpg,b.jpg,c.JPG', 'listed');
  h.assert(r.again && r.stored, 'the same folder again is the same record; the handle is kept in the database');
  h.assert(r.ren === 'Sub/dee.png' && r.renExists === 'exists' && r.renCase === 'c.jpg', 'rename: ' + JSON.stringify([r.ren, r.renExists, r.renCase]));
  h.assert(r.sw === 'true,true' && r.swText === 'b.jpg,a.jpg' && r.swMeta === 'ta', 'swap: ' + r.swText + ' ' + r.swMeta);
  h.assert.equal(r.w, 'Out/a.jpg,Out/a (2).jpg,13,written again', 'write keeps both');
  h.assert.equal(r.wFail, 'exists', 'write fail');
  h.assert.equal(r.t, 'In/b.jpg,In/e.jpg,a.jpg,Sub/c.jpg', 'move, copy, move inside');
  h.assert(r.tMeta === 'ta' && r.rm && r.file === 'a.jpg', 'tags follow; removed; the file reads back');
  h.assert.equal(r.lsA, '.hid/x.jpg,Out/a (2).jpg,Sub/c.jpg,Sub/dee.png,a.jpg,notes.txt', 'folder A on disk');
  h.assert.equal(r.lsB, 'In/b.jpg,In/e.jpg,a.jpg,z.jpg', 'folder B on disk');
  h.assert(r.idxA === 'Out/a (2).jpg,Sub/c.jpg,Sub/dee.png,a.jpg' && r.idxB === r.lsB, 'the index matches: ' + r.idxA + ' | ' + r.idxB);
  h.assert.equal(r.sync, 0, 'a read afterwards finds nothing to change');
  /* A new page: handles come back from the database and still work. */
  const page2 = await page.context().newPage();
  await page2.goto(base + '/404-not-a-page');
  await page2.addScriptTag({ url: base + '/assets/js/gallery/gallery-core.js' });
  await page2.addScriptTag({ url: base + '/assets/js/gallery/gallery-sync.js' });
  const again = await page2.evaluate(async ([A, B]) => {
    const G = window.LEGallery;
    await G.index.load();
    const fl = await G.folders.list();
    const res = await G.folders.syncAll();
    const it = await G.files.rename(B + ':z.jpg', 'zed.jpg');
    return { n: fl.length, perm: await G.folders.permission(A), all: G.index.all().length, synced: res.length, quiet: res.every((x) => x.result && x.result.added + x.result.removed === 0), ren: it.path, text: await (await G.files.get(it)).text() };
  }, [r.A, r.B]);
  h.assert(again.n === 2 && again.perm === 'granted' && again.all === 8 && again.synced === 2 && again.quiet && again.ren === 'zed.jpg' && again.text === 'z.jpg', 'on a new page: ' + JSON.stringify(again));
  h.assert.noErrors(page);
};

module.exports = cases;

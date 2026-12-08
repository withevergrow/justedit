'use strict';
/* Folders on this device as a photo source (le-studio-folders.js, hooks in le-studio-photos.js and le-studio-stock.js).
   showDirectoryPicker is replaced by an in-memory directory tree (names, nested folders, mixed file types) that counts
   every file it opens, so the tests can tell what was read and when; the webkitdirectory fallback is driven through a
   stubbed input. Nothing here reaches the network: every outside host is mocked and counted. */
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];

async function setup(browser, base, h, vp) {
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop');
  const calls = [];
  await page.route(/^https:\/\//, (route) => { calls.push(route.request().url()); return route.fulfill({ status: 404, body: '' }); });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => { localStorage.setItem('le-online-libs', JSON.stringify('deny')); localStorage.removeItem('le-folders'); });
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.waitForTimeout(250);
  return { page, calls };
}

/* The in-memory folder. spec: { name, many, heic, only, slow, walk } — many: how many extra photos in "Shoot/" (a big
   folder); heic: how many IMG_xxxx.HEIC files that do not decode in Chromium; only: just those HEIC files; slow: ms each
   file takes to open; walk: ms each name takes to list. window.__fo.swap(name, blob, date) saves a file over in place. */
async function stubFolder(page, spec) {
  await page.evaluate(STUB, spec || {});
}
const STUB = async (sp) => {
    const mk = (w, hgt, col, type) => new Promise((r) => { const c = document.createElement('canvas'); c.width = w; c.height = hgt; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, w, hgt); x.fillStyle = '#fff'; x.fillRect(w * 0.2, hgt * 0.2, w * 0.3, hgt * 0.3); c.toBlob(r, type, 0.85); });
    const jpg = await mk(1600, 1200, '#3a6ea5', 'image/jpeg');
    const tall = await mk(900, 1600, '#a5543a', 'image/jpeg');
    const png = await mk(800, 800, '#3aa56e', 'image/png');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" onload="window.__foPwned=1"><script>window.__foPwned=1</script><rect width="100" height="50" fill="#e0a030"/><circle cx="25" cy="25" r="20" fill="#203060"/></svg>';
    const fo = window.__fo = { reads: 0, opened: [], perm: 'granted', requests: 0, pickerOpts: null, files: {} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const file = (name, blob, type) => {
      const h = { kind: 'file', name, _b: blob, _m: 1700000000000, getFile: async () => {
        if (fo.perm !== 'granted') { const e = new Error('not allowed'); e.name = 'NotAllowedError'; throw e; }
        fo.reads++; fo.opened.push(name);
        if (sp.slow) await wait(sp.slow);
        return new File([h._b], name, { type: type === undefined ? h._b.type : type, lastModified: h._m });
      } };
      fo.files[name] = h;
      return h;
    };
    fo.swap = (name, blob, date) => { const h = fo.files[name]; h._b = blob; h._m = date; };
    fo.mk = mk;
    const dir = (name, kids) => {
      const d = { kind: 'directory', name,
        values() { let i = 0; return { next: async () => { if (d.gone) { const e = new Error('gone'); e.name = 'NotFoundError'; throw e; } if (sp.walk) await wait(sp.walk); return i < kids.length ? { value: kids[i++], done: false } : { value: undefined, done: true }; } }; },
        async getDirectoryHandle(n) { const k = kids.find((x) => x.kind === 'directory' && x.name === n); if (!k) { const e = new Error('nf'); e.name = 'NotFoundError'; throw e; } return k; },
        async getFileHandle(n) { const k = kids.find((x) => x.kind === 'file' && x.name === n); if (!k) { const e = new Error('nf'); e.name = 'NotFoundError'; throw e; } return k; },
        async queryPermission() { return fo.perm; },
        async requestPermission() { fo.requests++; fo.perm = fo.grant || 'granted'; return fo.perm; },
        async isSameEntry(o) { return o === d; } };
      return d;
    };
    const shoot = [];
    for (let i = 0; i < (sp.many || 0); i++) shoot.push(file('DSC_' + String(i + 1).padStart(4, '0') + '.jpg', i % 3 ? jpg : tall));
    const heic = [];
    const heicBlob = sp.heicBytes ? new Blob([new Uint8Array(sp.heicBytes)], { type: '' })
      : new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 104, 101, 105, 99, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])], { type: 'image/heic' });
    for (let i = 0; i < (sp.heic || 0); i++) heic.push(file('IMG_' + String(i + 1).padStart(4, '0') + '.HEIC', heicBlob));
    if (sp.only) { fo.root = dir(sp.name || 'iPhone', heic); window.showDirectoryPicker = async (opts) => { fo.pickerOpts = opts; return fo.root; }; return; }
    const root = dir(sp.name || 'Holiday photos', heic.concat([
      file('beach-sunset.jpg', jpg), file('family-portrait.jpg', tall), file('logo.svg', new Blob([svg], { type: 'image/svg+xml' }), ''),
      file('green-square.png', png), file('notes.txt', new Blob(['hello'], { type: 'text/plain' })), file('.hidden-photo.jpg', jpg),
      file('broken.jpg', new Blob([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], { type: 'image/jpeg' })),
      dir('Paris 2024', [file('eiffel-tower.png', png), file('louvre at night.jpg', jpg), dir('Day 2', [file('seine-boat.jpg', jpg)])]),
      dir('.git', [file('secret.jpg', jpg)]), dir('node_modules', [file('pkg.png', png)]),
      dir('Shoot', shoot)
    ]));
    fo.root = root;
    window.showDirectoryPicker = async (opts) => { fo.pickerOpts = opts; return root; };
};
const VISIBLE = 8 + 3;   /* the real photos in the small tree: 11 files, 8 of them images that open (broken.jpg does not) */
async function openPhotos(page, h) {
  await h.openPanel(page, 'photos');
  await page.waitForSelector('#sx-panel-body .ph-drop .ph-addfolder');
}
async function addFolder(page) {
  await page.click('#sx-panel-body .ph-addfolder');
  await page.waitForFunction(() => window.LEStudioFolders && window.LEStudioFolders.list().some((f) => f.state === 'ready'), null, { timeout: 15000 });
  await page.waitForSelector('#sx-panel-body [data-group="mine"] .ph-item[data-kind="folder"] img[src]', { timeout: 15000 });
}
const stats = (page) => page.evaluate(() => window.LEStudioFolders._stats());
const imageCount = (page) => page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length);

const cases = {};

cases['Add folder sits beside Add photos; a folder joins Your photos, read-only, names only until a picture is shown; nothing leaves the device'] = async ({ browser, base, h }) => {
  const { page, calls } = await setup(browser, base, h);
  await openPhotos(page, h);
  const pre = await page.evaluate(() => {
    const a = document.querySelector('#sx-panel-body .ph-add'), f = document.querySelector('#sx-panel-body .ph-addfolder');
    return { same: a.offsetTop === f.offsetTop, filled: f.matches('.btn-primary, .btn-gold'), label: f.textContent.trim(), loaded: !!window.LEStudioFolders };
  });
  h.assert(pre.same, 'Add folder is beside Add photos');
  h.assert(!pre.filled && pre.label === 'Add folder', 'a grey button that says Add folder: ' + pre.label);
  await stubFolder(page, { many: 300 });
  await addFolder(page);
  const r = await page.evaluate(() => {
    const F = window.LEStudioFolders, f = F.list()[0];
    const sec = document.querySelector('#sx-panel-body [data-group="mine"]');
    return { f, opts: window.__fo.pickerOpts, reads: window.__fo.reads, opened: window.__fo.opened.slice(), names: F.items(f.id, '').map((i) => i.path),
      title: sec.querySelector('h3').textContent, cells: sec.querySelectorAll('.ph-item[data-kind="folder"]').length, flag: localStorage.getItem('le-folders') };
  });
  h.assert.equal(r.opts && r.opts.mode, 'read', 'the folder is opened read-only');
  h.assert(r.f.count === 307 || r.f.count === 308, 'images only, hidden and system folders skipped (300 + 8, less the file that does not open once shown): ' + r.f.count);
  h.assert(!r.names.some((p) => /notes\.txt|\.hidden|secret|pkg\.png/.test(p)), 'no text file, hidden file, .git or node_modules: ' + r.names.slice(0, 12));
  h.assert(r.names.indexOf('Paris 2024/Day 2/seine-boat.jpg') >= 0, 'subfolders are read: ' + r.names.slice(0, 12));
  h.assert.equal(r.names[0], 'beach-sunset.jpg', 'the folder\'s own photos first, then its subfolders in name order');
  h.assert(/Your photos/.test(r.title), 'in the Your photos group');
  h.assert(r.reads <= 16, 'only the photos on screen were opened (' + r.reads + ' of 309): ' + r.opened);
  h.assert(r.opened.every((n) => !/^DSC_/.test(n)), 'the big subfolder was not opened: ' + r.opened);
  h.assert.equal(r.flag, '1', 'remembered (localStorage le-folders)');
  await page.waitForFunction(() => window.LEStudioFolders._stats().made >= 4, null, { timeout: 10000 });
  h.assert.equal(calls.length, 0, 'nothing sent anywhere: ' + calls.slice(0, 3));
  h.assert.equal(await page.evaluate(() => window.__foPwned || 0), 0, 'the SVG ran nothing');
  h.assert.noErrors(page);
};

cases['search by file and folder names in the Photos panel, and folder photos join All in the large gallery'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 20 });
  await addFolder(page);
  await page.fill('#sx-panel-body .ph-search input', 'eiffel');
  await page.waitForFunction(() => { const g = document.querySelectorAll('#sx-panel-body [data-group="mine"] .ph-item'); return g.length === 1 && g[0].getAttribute('data-kind') === 'folder'; }, null, { timeout: 8000 });
  await page.fill('#sx-panel-body .ph-search input', 'paris');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body [data-group="mine"] .ph-item[data-kind="folder"]').length === 3, null, { timeout: 8000 });
  await page.fill('#sx-panel-body .ph-search input', 'louvre night');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body [data-group="mine"] .ph-item[data-kind="folder"]').length === 1, null, { timeout: 8000 });
  /* The large gallery, All: the folder photo first, the count line says so. */
  await page.evaluate(() => { window.LEStudioStock.set({ q: '' }); window.LEStudio.cmd('stockGallery'); });
  await page.waitForSelector('.lsg-ov .lsg-bigsearch input');
  await page.fill('.lsg-ov .lsg-bigsearch input', 'seine boat');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="folder"] img[src]', { timeout: 10000 });
  const g = await page.evaluate(() => ({ first: document.querySelector('.lsg-ov .lsg-tile').getAttribute('data-provider'), line: (document.querySelector('.lsg-ov .lsg-count-line') || {}).textContent || '', fav: getComputedStyle(document.querySelector('.lsg-ov .lsg-tile[data-provider="folder"] .lsg-fav')).display === 'none' }));
  h.assert.equal(g.first, 'folder', 'your folder photo leads');
  h.assert(/1 in your folders/.test(g.line), 'the count line names the folders: ' + g.line);
  h.assert(g.fav, 'no favourite heart on a folder photo (it is yours already)');
  /* The large preview opens it from the folder, says whose it is, and adds it. */
  await page.click('.lsg-ov .lsg-tile[data-provider="folder"] .lsg-open');
  await page.waitForSelector('.lsg-lb.is-ready', { timeout: 10000 });
  const lb = await page.evaluate(() => ({ attr: document.querySelector('.lsg-lb .lsg-attr').textContent, src: document.querySelector('.lsg-lb .lsg-dls').textContent, fav: getComputedStyle(document.querySelector('.lsg-lb .lsg-lb-fav')).display }));
  h.assert(/Your photo, from the folder “Holiday photos”/.test(lb.attr), 'the credit says it is yours: ' + lb.attr);
  h.assert(/Holiday photos \/ Paris 2024\/Day 2\/seine-boat\.jpg/.test(lb.src), 'where it is: ' + lb.src);
  h.assert.equal(lb.fav, 'none', 'no favourite in the preview either');
  const n0 = await imageCount(page);
  await page.click('.lsg-lb .lsg-primary');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  h.assert.noErrors(page);
};

cases['a click adds the full photo in one undo step, a drag places it, and the design keeps it after the folder is removed'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, {});
  await addFolder(page);
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body [data-group="mine"] .ph-item[data-key$=":beach-sunset.jpg"] .ph-cell');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  const a = await page.evaluate(() => {
    const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image').pop();
    const m = c.mem[l.src];
    return { w: m && m.canvas.width, h: m && m.canvas.height, inProject: !!c.S.project.assets[l.src], name: (c.S.project.assets[l.src] || {}).name };
  });
  h.assert(a.w === 1600 && a.h === 1200, 'the full picture, not the thumbnail: ' + a.w + ' × ' + a.h);
  h.assert(a.inProject && /beach-sunset/.test(a.name), 'copied into the design: ' + a.name);
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(await imageCount(page), n0, 'one undo removes it');
  /* An SVG from the folder goes through the sanitiser and comes in as a picture. */
  await page.click('#sx-panel-body [data-group="mine"] .ph-item[data-key$=":logo.svg"] .ph-cell');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  const s = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image').pop(); return { w: c.mem[l.src].canvas.width, h: c.mem[l.src].canvas.height, pwned: window.__foPwned || 0 }; });
  h.assert(s.w === 2048 && s.h === 1024 && !s.pwned, 'the SVG drawn at 2048 px, its script removed: ' + JSON.stringify(s));
  /* Drag onto the page. */
  const box = await page.evaluate(() => { const r = document.getElementById('sx-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.evaluate(([p]) => {
    const cell = document.querySelector('#sx-panel-body [data-group="mine"] .ph-item[data-key$=":green-square.png"] .ph-cell');
    const dt = new DataTransfer();
    cell.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const stage = document.getElementById('sx-stage');
    ['dragenter', 'dragover', 'drop'].forEach((t) => stage.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, dataTransfer: dt })));
  }, [box]);
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 2, n0, { timeout: 10000 });
  /* Remove the folder: the design still has its pictures. */
  await page.evaluate(() => window.LEStudioFolders.remove(window.LEStudioFolders.list()[0].id));
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .ph-item[data-kind="folder"]'), null, { timeout: 5000 });
  const kept = await page.evaluate(() => { const c = window.LEStudio; return c.scene.layers().filter((l) => l.type === 'image').every((l) => !!c.mem[l.src]); });
  h.assert(kept, 'every picture is still in the design');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-folders')), null, 'forgotten');
  h.assert.noErrors(page);
};

cases['thumbnails are kept: shown again they come from IndexedDB without opening a file; a file that does not open is dropped'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, {});
  await addFolder(page);
  await page.click('#sx-panel-body [data-group="mine"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .ph-mine-all [data-folder] .ph-item');
  await page.waitForFunction(() => { const s = window.LEStudioFolders._stats(); return s.made >= 7 && !s.active && !s.queued; }, null, { timeout: 15000 });
  await page.waitForTimeout(1500);   /* the date checks of stored thumbnails (none yet: all were just made) */
  const s1 = await stats(page);
  const r1 = await page.evaluate(() => window.__fo.reads);
  const bad = await page.evaluate(() => ({ cell: !!document.querySelector('#sx-panel-body .pk-page.is-top .ph-item[data-key$=":broken.jpg"]'), item: !!window.LEStudioFolders.item(document.querySelector('#sx-panel-body .ph-item[data-kind="folder"]').getAttribute('data-key').replace(/[^:]+$/, 'broken.jpg')) }));
  h.assert(!bad.cell && !bad.item, 'a file that does not decode is taken out: ' + JSON.stringify(bad));
  await page.waitForTimeout(500);
  /* Forget the pictures held in memory and draw the page again. */
  await page.evaluate(() => { window.LEStudioFolders._forget(); });
  await page.click('#sx-panel-head .pk-back');
  await page.click('#sx-panel-body [data-group="mine"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top [data-folder] .ph-item img[src]');
  await page.waitForFunction((n) => window.LEStudioFolders._stats().idb >= n, Math.min(6, s1.made), { timeout: 10000 });
  const both = await page.evaluate(() => ({ s: window.LEStudioFolders._stats(), r: window.__fo.reads }));
  const s2 = both.s, r2 = both.r;
  h.assert.equal(s2.made, s1.made, 'no thumbnail made twice');
  /* A stored thumbnail is shown at once; afterwards, once, its file's date is looked at (details only, no decoding). */
  h.assert.equal(r2 - r1, s2.checks - s1.checks, 'no file opened again, other than date checks: ' + (r2 - r1) + ' opened, ' + (s2.checks - s1.checks) + ' checks');
  h.assert.equal(s2.stale, 0, 'nothing changed, so nothing made again');
  h.assert(s2.idb >= 6, 'read back from IndexedDB: ' + s2.idb);
  h.assert.noErrors(page);
};

cases['the large gallery: Your folders in the left list with count, read again and remove (with Undo); a big folder pages as you scroll'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { name: 'Wedding', many: 3000 });
  const t0 = Date.now();
  await addFolder(page);
  const tAdd = Date.now() - t0;
  const scan = await stats(page);
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.waitForSelector('.lsg-ov .lsg-folders .fo-siderow');
  const row = await page.evaluate(() => { const r = document.querySelector('.lsg-ov .lsg-folders .fo-siderow'); return { name: r.querySelector('.fo-nav span').textContent, count: r.querySelector('.fo-nav small').textContent, acts: [...r.querySelectorAll('.fo-act')].map((b) => b.getAttribute('aria-label')), add: !!document.querySelector('.lsg-ov .lsg-folders .fo-add') }; });
  h.assert.equal(row.name, 'Wedding', 'listed by name');
  h.assert(/^3,00[78]$/.test(row.count), 'with its count: ' + row.count);
  h.assert(row.acts.length === 2 && /again/.test(row.acts[0]) && /Remove/.test(row.acts[1]), 'read again and remove: ' + row.acts);
  h.assert(row.add, 'Add folder in the list');
  const r0 = await page.evaluate(() => window.__fo.reads);
  const t1 = Date.now();
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="folder"] img[src]');
  const tFirst = Date.now() - t1;
  const g1 = await page.evaluate(() => ({ tiles: document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length, pressed: document.querySelector('.lsg-ov .fo-nav').getAttribute('aria-pressed') }));
  h.assert(g1.tiles <= 48, 'one page of tiles at first: ' + g1.tiles);
  h.assert.equal(g1.pressed, 'true', 'the folder shows as chosen');
  await page.waitForTimeout(800);
  const r1 = await page.evaluate(() => window.__fo.reads);
  h.assert(r1 - r0 <= 48, 'only what is near the screen is opened: ' + (r1 - r0));
  for (let i = 0; i < 4; i++) { await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(250); }
  const more = await page.evaluate(() => document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length);
  h.assert(more > g1.tiles, 'more as you scroll: ' + more);
  /* Read again. */
  await page.click('.lsg-ov .lsg-folders .fo-refresh');
  await page.waitForFunction((n) => window.LEStudioFolders._stats().scans > n, scan.scans, { timeout: 15000 });
  /* Remove, then Undo. */
  await page.click('.lsg-ov .lsg-folders .fo-remove');
  await page.waitForFunction(() => !document.querySelector('.lsg-ov .lsg-folders .fo-siderow'));
  await page.click('#sx-toast .sx-toast-act');
  await page.waitForSelector('.lsg-ov .lsg-folders .fo-siderow');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-folders')), '1', 'back after Undo');
  console.log('    folders: 3,008-photo folder walked in ' + scan.scanMs + ' ms (' + scan.scanEntries + ' entries), Add folder to first pictures ' + tAdd + ' ms, folder view first pictures ' + tFirst + ' ms, ' + (r1 - r0) + ' files opened for ' + g1.tiles + ' tiles');
  h.assert.noErrors(page);
};

cases['after a restart the browser asks once more: one click on Allow access again, and the pictures draw'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 200 });
  await addFolder(page);
  /* What a restart does: the browser drops the permission, JustEdit checks it as it starts. */
  await page.evaluate(() => { window.__fo.perm = 'prompt'; window.LEStudioFolders._forget(); return window.LEStudioFolders._recheck(); });
  await page.waitForSelector('#sx-panel-body .ph-folders .fo-note .fo-allow');
  const note = await page.$eval('#sx-panel-body .ph-folders .fo-note', (n) => n.textContent);
  h.assert(/asks again/.test(note) && /Holiday photos/.test(note), 'it says what and why: ' + note);
  h.assert.equal(await page.evaluate(() => window.__fo.requests), 0, 'nothing asked before the click');
  const r0 = await page.evaluate(() => window.__fo.reads);
  await page.click('#sx-panel-body .ph-folders .fo-allow');
  await page.waitForFunction(() => window.__fo.requests === 1 && window.LEStudioFolders.list()[0].state === 'ready', null, { timeout: 8000 });
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .ph-folders .fo-note'), null, { timeout: 5000 });
  /* The gallery's own folder view asks the same way when it needs to. */
  await page.evaluate(() => { window.__fo.perm = 'prompt'; return window.LEStudioFolders._recheck(); });
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-notes .fo-allow');
  await page.click('.lsg-ov .lsg-notes .fo-allow');
  await page.waitForFunction(() => window.__fo.requests === 2, null, { timeout: 5000 });
  await page.waitForFunction((n) => window.__fo.reads > n, r0, { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['Firefox and Safari: the folder chooser brings the photos in for this tab only, and says so'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await page.evaluate(async () => {
    delete window.showDirectoryPicker;
    window.showDirectoryPicker = undefined;
    const mk = (col) => new Promise((r) => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 640, 480); c.toBlob(r, 'image/jpeg', 0.8); });
    const b = await mk('#557799');
    const f = (p, blob) => { const file = new File([blob], p.split('/').pop(), { type: blob.type, lastModified: 1700000000000 }); Object.defineProperty(file, 'webkitRelativePath', { value: p }); return file; };
    const files = [f('Trip/coast.jpg', b), f('Trip/hills.jpg', b), f('Trip/sub/river.jpg', b), f('Trip/readme.txt', new Blob(['x'], { type: 'text/plain' })), f('Trip/.thumbs/x.jpg', b)];
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (!this.hasAttribute('webkitdirectory')) return click.call(this);
      Object.defineProperty(this, 'files', { value: files, configurable: true });
      setTimeout(() => this.dispatchEvent(new Event('change')), 0);
    };
  });
  await openPhotos(page, h);
  await page.click('#sx-panel-body .ph-addfolder');
  await page.waitForSelector('#sx-panel-body [data-group="mine"] .ph-item[data-kind="folder"] img[src]', { timeout: 10000 });
  const r = await page.evaluate(() => ({ f: window.LEStudioFolders.list()[0], toast: document.getElementById('sx-toast').textContent, flag: localStorage.getItem('le-folders') }));
  h.assert(r.f.session && r.f.count === 3 && r.f.name === 'Trip', 'three photos, this tab only: ' + JSON.stringify(r.f));
  h.assert(/until you close this tab/.test(r.toast) && /Nothing is uploaded/.test(r.toast), 'it says so in plain words: ' + r.toast);
  h.assert.equal(r.flag, null, 'not remembered (it cannot be)');
  const n0 = await imageCount(page);
  await page.click('#sx-panel-body [data-group="mine"] .ph-item[data-kind="folder"] .ph-cell');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  /* The gallery says it is for this tab only. */
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-notes .fo-gnote');
  h.assert(/until you close this tab/.test(await page.textContent('.lsg-ov .lsg-notes .fo-gnote')), 'the gallery says so too');
  h.assert.noErrors(page);
};

cases['phone: Add photos and Add folder side by side at 44 px, no sideways scroll, the access note fits'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'small');
  await openPhotos(page, h);
  await stubFolder(page, { many: 30 });
  await addFolder(page);
  await page.evaluate(() => { window.__fo.perm = 'prompt'; return window.LEStudioFolders._recheck(); });
  await page.waitForSelector('#sx-panel-body .ph-folders .fo-note .fo-allow');
  const r = await page.evaluate(() => {
    const a = document.querySelector('#sx-panel-body .ph-add'), f = document.querySelector('#sx-panel-body .ph-addfolder'), n = document.querySelector('#sx-panel-body .fo-note'), al = n.querySelector('.fo-allow');
    const body = document.getElementById('sx-panel-body');
    return { ah: a.offsetHeight, fh: f.offsetHeight, same: a.offsetTop === f.offsetTop, fit: n.offsetLeft + n.offsetWidth <= body.clientWidth + 1, allowH: al.offsetHeight, wide: body.scrollWidth <= body.clientWidth + 1 };
  });
  h.assert(r.ah >= 44 && r.fh >= 44, '44 px targets: ' + r.ah + ', ' + r.fh);
  h.assert(r.same, 'side by side');
  h.assert(r.fit && r.wide, 'nothing wider than the panel');
  h.assert(r.allowH >= 36, 'Allow access again is easy to tap: ' + r.allowH);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

/* Text against what is painted behind it, by computed style (a colour written as color(srgb …) by a colour-mix counts too). */
function contrast(page, sel) {
  return page.evaluate((q) => {
    const parse = (c) => { c = String(c || ''); const m = c.match(/[\d.]+/g); if (!m) return [0, 0, 0, 0]; const v = m.map(Number); if (/^color\(/.test(c)) return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1]; return v; };
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const bgOf = (el) => { for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.5) return c; } return [255, 255, 255]; };
    return [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null).map((e) => {
      const a = lum(parse(getComputedStyle(e).color)), b = lum(bgOf(e));
      return { text: (e.textContent || '').trim().slice(0, 24), ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 };
    });
  }, sel);
}
async function everyTheme(page, sel) {
  const bad = [];
  await page.mouse.move(1, 1);
  for (const theme of ['light', 'dark']) {
    for (const skin of SKINS) {
      await page.evaluate(([s, t]) => { const d = document.documentElement; d.setAttribute('data-theme', t); if (s === 'clear') d.removeAttribute('data-skin'); else d.setAttribute('data-skin', s); }, [skin, theme]);
      await page.waitForTimeout(320);   /* colours ease over 120-220 ms */
      const res = await contrast(page, sel);
      if (!res.length) bad.push(skin + ' ' + theme + ': nothing shown');
      res.forEach((x) => { if (x.ratio < 4.5) bad.push(skin + ' ' + theme + ' "' + x.text + '" ' + x.ratio); });
    }
  }
  return bad;
}

cases['every theme, light and dark: Add folder, the access note, Your folders rows and the gallery list read (AA)'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 10 });
  await addFolder(page);
  await page.click('#sx-panel-body [data-group="mine"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .fo-manage .fo-row');
  await page.evaluate(() => { window.__fo.perm = 'prompt'; return window.LEStudioFolders._recheck(); });
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .fo-row[data-state="ask"]');
  const bad = await everyTheme(page, '#sx-panel-body .pk-page.is-top .fo-row-t b, #sx-panel-body .pk-page.is-top .fo-row .fo-allow, #sx-panel-body .pk-page.is-top .fo-fine');
  h.assert(bad.length === 0, 'Your folders reads in every theme: ' + bad.slice(0, 6).join('; '));
  await page.click('#sx-panel-head .pk-back');
  const bad2 = await everyTheme(page, '#sx-panel-body .ph-addfolder span, #sx-panel-body .fo-note-t > span, #sx-panel-body .fo-note .fo-allow');
  h.assert(bad2.length === 0, 'Add folder and the note read in every theme: ' + bad2.slice(0, 6).join('; '));
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); document.documentElement.setAttribute('data-skin', 'aqua'); window.LEStudio.cmd('stockGallery'); });
  await page.waitForSelector('.lsg-ov .lsg-folders .fo-siderow');
  const bad3 = await everyTheme(page, '.lsg-ov .lsg-folders .fo-nav span, .lsg-ov .lsg-folders .fo-add span');
  h.assert(bad3.length === 0, 'the gallery list reads in every theme: ' + bad3.slice(0, 6).join('; '));
  h.assert.noErrors(page);
};

/* ---------- Review fixes (round 7) ---------- */

cases['a folder read during a search under All never drops the Openverse answer; folder photos lead but never hold it back'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  const fs = require('fs');
  const jpg = fs.readFileSync(h.PHOTO(1));
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const ov = { searches: 0 };
  await page.route(/^https:\/\/api\.openverse\.org\//, async (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (url.pathname === '/v1/images/') {
      ov.searches++;
      await new Promise((r) => setTimeout(r, 2500));
      return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ result_count: 1, page: 1, results: [{ id: 'ov-1', title: 'Ocean waves', url: 'https://api.openverse.org/img/1.jpg', thumbnail: 'https://api.openverse.org/thumb/1.jpg', creator: 'Archive', license: 'by', width: 800, height: 600, foreign_landing_url: 'https://example.org/1', attribution: '"Ocean waves" by Archive is licensed under CC BY 2.0.' }] }) });
    }
    return route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg, headers: CORS });
  });
  await page.evaluate(() => { localStorage.setItem('le-online-libs', JSON.stringify('allow')); localStorage.removeItem('le-stock-sources'); });
  /* A folder whose first read takes about 6 s (names listed slowly), with ocean photos in it. */
  await stubFolder(page, { many: 300, walk: 18 });
  await page.evaluate(() => { const fo = window.__fo; fo.root.name = 'Seaside'; });
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.waitForSelector('.lsg-ov .lsg-folders .fo-add');
  await page.fill('.lsg-ov .lsg-bigsearch input', 'ocean');
  await page.waitForTimeout(700);
  const before = ov.searches;
  await page.evaluate(() => window.LEStudioFolders.add(window.LEStudio));
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 15000 });
  h.assert(before >= 1, 'Openverse was asked before the folder came: ' + before);
  h.assert.equal(ov.searches, before, 'and not asked again because a folder was read: ' + ov.searches);
  /* Folder photos that match lead, but only the first few; the count line links to the rest. */
  await page.fill('.lsg-ov .lsg-bigsearch input', 'dsc');
  await page.waitForFunction(() => window.LEStudioFolders.list()[0].state === 'ready', null, { timeout: 15000 });
  await page.waitForSelector('.lsg-ov .lsg-seefolder');
  const g = await page.evaluate(() => ({ folder: document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length, line: document.querySelector('.lsg-ov .lsg-count-line').textContent }));
  h.assert(g.folder > 0 && g.folder <= 24, 'at most 24 folder photos ahead of the rest: ' + g.folder);
  h.assert(/300 in your folders/.test(g.line) && /See all in “Seaside”/.test(g.line), 'the count line says how many and links to them: ' + g.line);
  await page.click('.lsg-ov .lsg-seefolder');
  await page.waitForSelector('.lsg-ov .lsg-fohead .fo-head');
  const live = await page.textContent('.lsg-ov .lsg-count-live');
  h.assert(/^300 photos for “dsc” in “Seaside”$/.test(live.trim()), 'the header names the folder and its whole count: ' + live);
  h.assert.noErrors(page, [/404/]);
};

cases['HEIC photos list and show through the optional HEIC module in Chromium, and can be added to a design'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  const bytes = Array.from(require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'heic', 'quadrants.heic')));
  await page.evaluate(() => {
    localStorage.removeItem('le-folders-heic');
    window.LE.downloads = Object.assign({}, window.LE.downloads, { request: () => Promise.resolve({ ok: true }), track: () => ({ progress() {}, done() {}, fail() {} }) });
  });
  await openPhotos(page, h);
  await stubFolder(page, { heic: 3, only: true, name: 'iPhone', heicBytes: bytes });
  await addFolder(page);
  await page.waitForFunction(() => window.LEStudioFolders.list()[0] && window.LEStudioFolders.list()[0].count === 3, null, { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const f = window.LEStudioFolders.list()[0];
    const items = window.LEStudioFolders.items(window.LEStudioFolders.list()[0].id) || [];
    const url = items[0] ? await window.LEStudioFolders.thumb(items[0]) : null;
    let tw = 0;
    if (url) tw = await new Promise((res) => { const im = new Image(); im.onload = () => res(im.naturalWidth); im.onerror = () => res(-1); im.src = url; });
    let added = null;
    if (items[0]) {
      const fl = await window.LEStudioFolders.file(items[0]);
      const meta = await window.LEStudio.ingest(fl);
      added = { w: meta.width, h: meta.height };
    }
    return { count: f.count, heic: localStorage.getItem('le-folders-heic'), items: items.length, tw, added };
  });
  h.assert.equal(r.heic, 'yes', 'HEIC opens here through the module');
  h.assert.equal(r.count, 3, 'all three HEIC photos are listed: ' + JSON.stringify(r));
  h.assert(r.tw > 0, 'a HEIC thumbnail is made: ' + JSON.stringify(r));
  h.assert(r.added && r.added.w === 160 && r.added.h === 120, 'the HEIC photo is added at its full size: ' + JSON.stringify(r));
  await page.evaluate(() => LE.heic && LE.heic.remove());
  await page.close();
};

cases['HEIC this browser cannot open is checked once, never listed or read again, and said plainly; files that fail are remembered'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await page.evaluate(() => { localStorage.removeItem('le-folders-heic'); window.LE_HEIC_MODULE = false; });
  await openPhotos(page, h);
  await stubFolder(page, { heic: 40 });
  await addFolder(page);
  const r = await page.evaluate(() => ({ f: window.LEStudioFolders.list()[0], heic: localStorage.getItem('le-folders-heic'), opened: window.__fo.opened.filter((n) => /\.HEIC$/.test(n)).length, toast: document.getElementById('sx-toast').textContent, names: window.LEStudioFolders.items(window.LEStudioFolders.list()[0].id, '').map((i) => i.name) }));
  h.assert.equal(r.heic, 'no', 'Chromium cannot open HEIC: remembered');
  h.assert(r.opened <= 1, 'one HEIC file opened to find out: ' + r.opened);
  h.assert(!r.names.some((n) => /\.heic$/i.test(n)), 'no HEIC listed');
  h.assert(r.f.count >= 7 && r.f.count <= 8 && r.f.heic === 40, 'counts only what can show; 40 HEIC skipped: ' + JSON.stringify(r.f));
  h.assert(/40 HEIC skipped: this browser cannot open HEIC/.test(r.toast), 'the message says so: ' + r.toast);
  /* A folder of only HEIC: nothing is opened at all now, and the folder view explains. */
  await stubFolder(page, { heic: 25, only: true, name: 'iPhone' });
  const r0 = await page.evaluate(() => window.__fo.reads);
  await page.evaluate(() => window.LEStudioFolders.add(window.LEStudio));
  await page.waitForFunction(() => window.LEStudioFolders.list().some((f) => f.name === 'iPhone' && f.state === 'ready'));
  h.assert.equal(await page.evaluate(() => window.__fo.reads), r0, 'known now: no HEIC file opened');
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav[data-src$="' + await page.evaluate(() => window.LEStudioFolders.list().filter((f) => f.name === 'iPhone')[0].id) + '"]');
  await page.waitForSelector('.lsg-ov .lsg-state');
  const st = await page.textContent('.lsg-ov .lsg-state');
  h.assert(/No photos this browser can show/.test(st) && /25 HEIC photos/.test(st) && /Safari can/.test(st), 'the empty view says why: ' + st);
  /* A file that does not open is kept out of the count and remembered for next time. */
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForFunction(() => document.querySelector('.lsg-ov .lsg-tile.is-broken[data-key$=":broken.jpg"]'), null, { timeout: 10000 });
  const tile = await page.evaluate(() => { const t = document.querySelector('.lsg-ov .lsg-tile.is-broken[data-key$=":broken.jpg"]'); return { text: t.textContent, w: t.offsetWidth, h: t.offsetHeight }; });
  h.assert(/Can’t show this file/.test(tile.text) && tile.w > 40 && tile.h > 40, 'the tile keeps its place and says so: ' + JSON.stringify(tile));
  await page.waitForTimeout(3000);
  const rec = await page.evaluate(() => new Promise((res) => { const q = indexedDB.open('le-folders'); q.onsuccess = () => { const t = q.result.transaction('folders').objectStore('folders').getAll(); t.onsuccess = () => res(t.result.map((x) => ({ name: x.name, bad: x.bad, heic: x.heic }))); }; }));
  const hol = rec.filter((x) => x.name === 'Holiday photos')[0];
  h.assert(hol && hol.bad.some((b) => b[0] === 'broken.jpg') && hol.heic === 40, 'remembered: ' + JSON.stringify(hol));
  h.assert.noErrors(page);
};

cases['thumbnail jobs are shared safely; a redraw, Read again or a folder event never drops photos, pages or scroll'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 400, slow: 250 });
  await addFolder(page);
  /* API: jobs asked for by pictures that are gone, then the same photos asked for again by pictures on screen. */
  const got = await page.evaluate(async () => {
    const F = window.LEStudioFolders, its = F.items(F.list()[0].id, '').slice(200, 214);
    its.forEach((it) => F.thumb(it, () => false));
    const live = await Promise.all(its.map((it) => F.thumb(it, () => true)));
    return live.filter(Boolean).length;
  });
  h.assert.equal(got, 14, 'every photo asked for again gets its picture');
  /* The large preview's background steps from a slow photo to a ready one: the slow answer never lands on it. */
  const lb = await page.evaluate(async () => {
    const F = window.LEStudioFolders, its = F.items(F.list()[0].id, ''), ready = its[0], slow = its[330];
    const u = await F.thumb(ready);
    const img = document.createElement('img');
    document.body.appendChild(img);
    F.observe(img, slow, () => {});
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    F.observe(img, ready, () => {});
    await new Promise((r) => setTimeout(r, 1500));
    const ok = img.src === u;
    img.remove();
    return ok;
  });
  h.assert(lb, 'the picture shows the photo it was last asked for');
  /* See all: scroll down a long folder, then Read again. */
  await page.click('#sx-panel-body [data-group="mine"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top [data-folder] .ph-item');
  for (let i = 0; i < 12; i++) {
    const n = await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = b.scrollHeight; return document.querySelectorAll('#sx-panel-body .pk-page.is-top [data-folder] .ph-item').length; });
    if (n >= 200) break;
    await page.waitForTimeout(250);
  }
  const a = await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = Math.max(0, b.scrollHeight - b.clientHeight - 900); return { y: b.scrollTop, n: document.querySelectorAll('#sx-panel-body .pk-page.is-top [data-folder] .ph-item').length }; });
  h.assert(a.n >= 180, 'paged in: ' + a.n);
  const scans = (await stats(page)).scans;
  /* From the keyboard (a click would first scroll the button into view). */
  await page.evaluate(() => document.querySelector('#sx-panel-body .pk-page.is-top .fo-manage .fo-refresh').focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  await page.waitForFunction((n) => window.LEStudioFolders._stats().scans > n, scans, { timeout: 15000 });
  await page.waitForTimeout(900);
  const b = await page.evaluate(() => ({ y: document.getElementById('sx-panel-body').scrollTop, n: document.querySelectorAll('#sx-panel-body .pk-page.is-top [data-folder] .ph-item').length, focus: document.activeElement && document.activeElement.className }));
  h.assert(b.n >= a.n, 'no photos lost after Read again: ' + a.n + ' → ' + b.n);
  h.assert(Math.abs(b.y - a.y) < 40, 'the scroll stays: ' + a.y + ' → ' + b.y);
  h.assert(/fo-refresh/.test(b.focus), 'focus stays on Read again: ' + b.focus);
  /* The gallery's folder view: many pages in, a folder event keeps tiles and scroll; pictures below the fold load ahead. */
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="folder"] img[src]');
  /* Without scrolling, pictures under the bottom edge of the gallery load too (once those on screen are in). */
  const ahead = await page.waitForFunction(() => { const m = document.querySelector('.lsg-ov .lsg-main'), bot = m.getBoundingClientRect().bottom; return [...document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]')].filter((t) => t.getBoundingClientRect().top > bot && t.querySelector('img[src]')).length; }, null, { timeout: 15000 }).then((x) => x.jsonValue(), () => 0);
  h.assert(ahead > 0, 'pictures below the fold load before they are scrolled to: ' + ahead);
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollHeight; }); await page.waitForTimeout(250); }
  const g1 = await page.evaluate(() => { const m = document.querySelector('.lsg-ov .lsg-main'); m.scrollTop = m.scrollTop - 400; return { y: m.scrollTop, n: document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length }; });
  h.assert(g1.n > 96, 'paged in: ' + g1.n);
  await page.evaluate(() => window.LEStudioFolders.refresh(window.LEStudioFolders.list()[0].id));
  await page.waitForFunction((n) => window.LEStudioFolders._stats().scans > n, scans + 1, { timeout: 15000 });
  await page.waitForTimeout(600);
  const g2 = await page.evaluate(() => ({ y: document.querySelector('.lsg-ov .lsg-main').scrollTop, n: document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length }));
  h.assert(g2.n >= g1.n && Math.abs(g2.y - g1.y) < 40, 'tiles and scroll stay: ' + JSON.stringify([g1, g2]));
  h.assert.noErrors(page);
};

cases['a photo saved over in place gets a new thumbnail; the gallery is calm (squares, whole photos), named, and keeps nothing in Recent'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 30 });
  await addFolder(page);
  await page.waitForFunction(() => window.LEStudioFolders._stats().made >= 4, null, { timeout: 10000 });
  /* The cached thumbnail answers, then the file's date is checked; the new picture replaces the old one on screen. */
  const r = await page.evaluate(async () => {
    const F = window.LEStudioFolders, it = F.items(F.list()[0].id, '').filter((x) => x.name === 'beach-sunset.jpg')[0];
    await F.thumb(it, () => true);
    await new Promise((r) => setTimeout(r, 3000));   /* stored and dated */
    F._forget();
    const img = document.createElement('img');
    img.style.cssText = 'position:fixed;left:0;top:0;width:40px;height:40px';
    document.body.appendChild(img);
    const tall = await window.__fo.mk(600, 1400, '#202080', 'image/jpeg');
    window.__fo.swap('beach-sunset.jpg', tall, 1800000000000);
    F.observe(img, it, () => {});
    const t0 = Date.now();
    while (!img.src && Date.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 50));
    const first = img.src;
    while (F._stats().stale < 1 && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 100));
    while (img.src === first && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 100));
    const out = { first: !!first, changed: img.src !== first, stale: F._stats().stale, tall: it.h > it.w, px: [it.pw, it.ph] };
    img.remove();
    return out;
  });
  h.assert(r.first && r.stale === 1 && r.changed && r.tall, 'the edited photo shows its new picture: ' + JSON.stringify(r));
  h.assert.equal(r.px.join('x'), '600x1400', 'its pixel size is read from the file: ' + r.px);
  /* The gallery folder view. */
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="folder"] img[src]');
  await page.waitForTimeout(800);
  const g = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]')].slice(0, 20);
    const t = document.querySelector('.lsg-ov .lsg-tile[data-key$=":Paris 2024/eiffel-tower.png"]');
    return { square: tiles.every((x) => Math.abs(x.offsetWidth - x.offsetHeight) <= 2), fit: getComputedStyle(tiles[0].querySelector('img')).objectFit,
      caption: t && t.querySelector('.lsg-by').textContent, live: document.querySelector('.lsg-ov .lsg-count-live').textContent, ph: document.querySelector('.lsg-ov .lsg-bigsearch input').placeholder,
      head: (document.querySelector('.lsg-ov .lsg-fohead .fo-head') || {}).textContent || '', note: document.querySelector('.lsg-ov .lsg-foot .lsg-note').textContent,
      nameW: (() => { const s = document.querySelector('.lsg-ov .fo-nav span'); return s.scrollWidth <= s.clientWidth + 1; })() };
  });
  h.assert(g.square && g.fit === 'contain', 'a calm grid of squares, photos whole: ' + JSON.stringify(g));
  h.assert.equal(g.caption, 'Paris 2024/eiffel-tower.png', 'the caption is the file');
  h.assert(/^3[78] photos in “Holiday photos”$/.test(g.live.trim()), 'the header: ' + g.live);
  h.assert.equal(g.ph, 'Search “Holiday photos” by file name', 'the search says what it searches');
  h.assert(/Holiday photos/.test(g.head) && /3[78] photos/.test(g.head), 'the folder row names it: ' + g.head);
  h.assert(!/collection/.test(g.note), 'no collection note in a folder: ' + g.note);
  h.assert(g.nameW, 'the folder name is not cut short');
  /* Add a photo from the gallery: nothing about it goes into the gallery's Recent list (localStorage). */
  const n0 = await imageCount(page);
  await page.hover('.lsg-ov .lsg-tile[data-key$=":beach-sunset.jpg"]');
  await page.click('.lsg-ov .lsg-tile[data-key$=":beach-sunset.jpg"] .lsg-quick');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length === n + 1, n0, { timeout: 10000 });
  h.assert(!/folder:/.test(await page.evaluate(() => localStorage.getItem('le-stock-recent') || '')), 'no folder path in Recent');
  /* The preview names the pixel size. */
  await page.click('.lsg-ov .lsg-tile[data-key$=":beach-sunset.jpg"] .lsg-open');
  await page.waitForSelector('.lsg-lb.is-ready', { timeout: 10000 });
  await page.waitForFunction(() => /600 × 1400 px/.test(document.querySelector('.lsg-lb .lsg-dls').textContent), null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['remove: keyboard focus moves on, the folder view goes back to everything, Undo brings it back; Choose folder keeps it on Cancel'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h);
  await openPhotos(page, h);
  await stubFolder(page, { many: 10 });
  await addFolder(page);
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.click('.lsg-ov .lsg-folders .fo-nav');
  await page.waitForSelector('.lsg-ov .lsg-fohead .fo-head');
  /* The side list's names in the ask state keep their room (a lock, not a long word). */
  await page.evaluate(() => { window.__fo.perm = 'prompt'; return window.LEStudioFolders._recheck(); });
  await page.waitForSelector('.lsg-ov .fo-siderow[data-state="ask"] .fo-lock');
  const ask = await page.evaluate(() => { const s = document.querySelector('.lsg-ov .fo-siderow .fo-nav span'); return { w: s.offsetWidth, cut: s.scrollWidth > s.clientWidth + 1, sr: document.querySelector('.lsg-ov .fo-siderow .fo-lock').textContent }; });
  h.assert(!ask.cut && ask.w > 90 && ask.sr === 'Needs your OK', 'the name shows whole, the state is a lock with words for screen readers: ' + JSON.stringify(ask));
  await page.click('.lsg-ov .lsg-notes .fo-allow');
  await page.waitForFunction(() => window.LEStudioFolders.list()[0].state === 'ready');
  /* Remove with the keyboard, from the folder's row. */
  await page.focus('.lsg-ov .lsg-fohead .fo-remove');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.LEStudioFolders.list().length);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ focus: document.activeElement.tagName + '.' + document.activeElement.className, featured: [...document.querySelectorAll('.lsg-ov .lsg-side .lsg-nav[aria-pressed="true"]')].map((b) => b.textContent), state: !!document.querySelector('.lsg-ov .lsg-state'), tiles: document.querySelectorAll('.lsg-ov .lsg-tile').length }));
  h.assert(!/^BODY/.test(after.focus), 'focus moves on, not to the page: ' + after.focus);
  h.assert(after.featured.length === 1 && /Featured/.test(after.featured[0]) && !after.state && after.tiles > 0, 'back to the collection, no dead end: ' + JSON.stringify(after));
  await page.click('#sx-toast .sx-toast-act');
  await page.waitForSelector('.lsg-ov .fo-nav[aria-pressed="true"]');
  await page.waitForSelector('.lsg-ov .lsg-fohead .fo-head');
  /* A folder that moved: Choose folder, then Cancel, keeps it; choosing it again puts it back in place. */
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.lsg-ov.is-on'));
  const id = await page.evaluate(async () => { const F = window.LEStudioFolders; window.__fo.root.gone = true; await F.refresh(F.list()[0].id); return F.list()[0].id; });
  await page.waitForSelector('#sx-panel-body .ph-folders .fo-choose');
  await page.evaluate(() => { window.showDirectoryPicker = async () => { const e = new Error('cancel'); e.name = 'AbortError'; throw e; }; });
  await page.click('#sx-panel-body .ph-folders .fo-choose');
  await page.waitForTimeout(400);
  const kept = await page.evaluate(() => window.LEStudioFolders.list().map((f) => f.id + ':' + f.state));
  h.assert.equal(kept.join(), id + ':gone', 'Cancel keeps the folder: ' + kept);
  await page.evaluate(() => { window.__fo.root.gone = false; const r = window.__fo.root; window.showDirectoryPicker = async () => r; });
  await page.click('#sx-panel-body .ph-folders .fo-choose');
  await page.waitForFunction((i) => { const l = window.LEStudioFolders.list(); return l.length === 1 && l[0].id === i && l[0].state === 'ready'; }, id, { timeout: 10000 });
  /* Plain files chosen (no folder paths): "Chosen photos", not the first file's name. */
  const name = await page.evaluate(async () => { const b = await window.__fo.mk(300, 200, '#333', 'image/jpeg'); const f = await window.LEStudioFolders._fromFiles([new File([b], 'IMG_4512.JPG', { type: 'image/jpeg' }), new File([b], 'IMG_4513.JPG', { type: 'image/jpeg' })]); return f.name; });
  h.assert.equal(name, 'Chosen photos', 'named for what they are');
  h.assert.noErrors(page);
};

cases['phone gallery: folder chips load on their own, Add folder is a chip, the folder view has Read again and Remove, collections leave the folder'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'phone');
  await stubFolder(page, { many: 20 });
  h.assert(!(await page.evaluate(() => !!window.LEStudioFolders)), 'not loaded yet');
  await page.evaluate(() => window.LEStudio.cmd('stockGallery'));
  await page.waitForSelector('.lsg-ov .lsg-chips .fo-addchip', { timeout: 10000 });
  await page.click('.lsg-ov .lsg-chips .fo-addchip');
  await page.waitForSelector('.lsg-ov .lsg-chips .fo-chip[data-src^="folder:"]', { timeout: 10000 });
  await page.click('.lsg-ov .lsg-chips .fo-chip[data-src^="folder:"]');
  await page.waitForSelector('.lsg-ov .lsg-fohead .fo-head .fo-remove');
  const r = await page.evaluate(() => {
    const pressed = [...document.querySelectorAll('.lsg-ov .lsg-chips [aria-pressed="true"]')].map((b) => b.textContent.trim());
    const acts = [...document.querySelectorAll('.lsg-ov .lsg-fohead .fo-act')].map((b) => ({ l: b.getAttribute('aria-label'), w: b.offsetWidth, h: b.offsetHeight, shown: b.offsetParent !== null }));
    return { pressed, acts };
  });
  h.assert.equal(r.pressed.join('|'), 'Holiday photos', 'only the folder is chosen: ' + r.pressed);
  h.assert(r.acts.length === 2 && r.acts.every((a) => a.shown && a.w >= 44 && a.h >= 44) && /again/.test(r.acts[0].l) && /Remove/.test(r.acts[1].l), 'Read again and Remove at 44 px: ' + JSON.stringify(r.acts));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  /* A collection chip leaves the folder: one chosen chip, and the collection's photos. */
  await page.click('.lsg-ov .lsg-cats .lsg-chip:first-child');
  await page.waitForFunction(() => !document.querySelector('.lsg-ov .lsg-fohead .fo-head'));
  const p2 = await page.evaluate(() => ({ pressed: [...document.querySelectorAll('.lsg-ov .lsg-chips [aria-pressed="true"]')].map((b) => b.textContent.trim()), folder: document.querySelectorAll('.lsg-ov .lsg-tile[data-provider="folder"]').length }));
  h.assert(p2.pressed.indexOf('Holiday photos') < 0 && p2.pressed.indexOf('Featured') >= 0 && p2.folder === 0, 'Featured, not the folder: ' + JSON.stringify(p2));
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* Storage that says no (LE.safe in app.js, the stores in le-project.js and every other module that keeps something).
   Safari private windows and other short-lived profiles refuse Blobs in IndexedDB; IndexedDB can be missing, throw when
   opened, be full, or leave its first open unanswered; localStorage can throw. None of that may stop a photo opening,
   and no failure may be silent or reject with nothing. The stand-ins below make Chromium behave like those browsers. */
const cases = {};

/* ---- stand-ins, installed before any page script runs ---- */
/* WebKit's refusal: a put/add of a value holding a Blob fails later, on the request ("Error preparing Blob/File data to
   be stored in object store"); the error reaches transaction.onerror while transaction.error is still null, then the
   transaction aborts and nothing of it is kept. */
function refuseBlobs() {
  const holds = (v, d) => {
    d = d || 0;
    if (v instanceof Blob) return true;
    if (!v || typeof v !== 'object' || d > 6 || v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return false;
    return Object.keys(v).some((k) => holds(v[k], d + 1));
  };
  const strip = (v, d) => {
    d = d || 0;
    if (v instanceof Blob) return null;
    if (!v || typeof v !== 'object' || d > 6 || v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return v;
    const o = Array.isArray(v) ? [] : {};
    Object.keys(v).forEach((k) => { o[k] = strip(v[k], d + 1); });
    return o;
  };
  window.__refused = 0;
  ['put', 'add'].forEach((m) => {
    const real = IDBObjectStore.prototype[m], add = IDBObjectStore.prototype.add, put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype[m] = function (value, key) {
      if (!holds(value)) return real.apply(this, arguments);
      window.__refused++;
      const bare = strip(value), args = arguments.length > 1 ? [bare, key] : [bare];
      put.apply(this, args);
      return add.apply(this, args);   /* the same key again: fails on the request and aborts the transaction */
    };
  });
}
function noIndexedDB() { Object.defineProperty(window, 'indexedDB', { configurable: true, get() { return undefined; } }); }
function openThrows() { IDBFactory.prototype.open = function () { throw new DOMException('The operation is insecure.', 'SecurityError'); }; }
/* A full device: every write aborts with QuotaExceededError until window.__full is set to false. */
function fullDevice() {
  window.__full = true;
  ['put', 'add'].forEach((m) => {
    const real = IDBObjectStore.prototype[m];
    IDBObjectStore.prototype[m] = function () {
      const r = real.apply(this, arguments);
      if (window.__full) {
        const t = this.transaction;
        try { Object.defineProperty(t, 'error', { configurable: true, get() { return new DOMException('The quota has been exceeded.', 'QuotaExceededError'); } }); } catch (e) {}
        try { t.abort(); } catch (e) {}
      }
      return r;
    };
  });
}
/* Safari's silent first open: the first request for each database never answers; later ones do. */
function firstOpenSilent() {
  const real = IDBFactory.prototype.open, seen = {};
  window.__silent = 0;
  IDBFactory.prototype.open = function (name) {
    if (!seen[name]) { seen[name] = 1; window.__silent++; return { onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null, result: null, error: null, addEventListener() {} }; }
    return real.apply(this, arguments);
  };
}
/* The designs database is there but the browser will not open it (a damaged or busy profile): its open errors while
   sessionStorage 't-openfail' is '1'. */
function openFails() {
  const real = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (name) {
    let on = false;
    try { on = sessionStorage.getItem('t-openfail') === '1'; } catch (e) {}
    if (name !== 'le-projects' || !on) return real.apply(this, arguments);
    const r = { onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null, result: null, error: new DOMException('Internal error opening backing store', 'UnknownError') };
    setTimeout(() => { if (r.onerror) r.onerror({ target: r, preventDefault() {} }); }, 20);
    return r;
  };
}
async function failedOpen(browser, base, h) {
  const page = await studio(browser, base, h, openFails);
  await openPhoto(page, h);
  const s = await state(page);
  h.assert(s.designs === 1 && s.storage === 'device', 'a design is saved on the device first: ' + JSON.stringify(s));
  await page.evaluate(() => sessionStorage.setItem('t-openfail', '1'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project && LE.project.unopened && LE.project.unopened());
  return page;
}
function localStorageThrows() {
  ['getItem', 'setItem', 'removeItem', 'clear', 'key'].forEach((m) => { Storage.prototype[m] = function () { throw new DOMException('The operation is insecure.', 'SecurityError'); }; });
}

async function studio(browser, base, h, stub, vp) {
  const page = await h.open(browser, base, '/404.html', vp || 'desktop');
  if (stub) await page.context().addInitScript(stub);
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project);
  return page;
}
async function openPhoto(page, h, file) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(file || h.PHOTO(0));
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
  await page.waitForTimeout(300);
}
const state = (page) => page.evaluate(async () => {
  await LEStudio.saveNow();
  const l = await LE.project.list(), a = await LE.project.assets();
  const blob = a[0] ? await LE.project.getAsset(a[0].id) : null;
  return {
    designs: l.length, thumb: !!(l[0] && l[0].thumb instanceof Blob && l[0].thumb.size > 100), assets: a.length,
    assetThumb: !!(a[0] && a[0].thumb instanceof Blob), photo: blob instanceof Blob ? blob.size : 0, type: blob ? blob.type : '',
    storage: LE.project.storage ? LE.project.storage() : 'device', notice: !!document.querySelector('.lp-notice-unsaved'), quota: !!document.querySelector('.lp-notice-quota'),
    noticeText: (document.querySelector('.lp-notice-unsaved') || { textContent: '' }).textContent
  };
});
const noDash = (s) => !/[—–]/.test(s);

cases['Blobs refused (Safari private windows): Open a photo adds the layer, the design saves, lists with its picture and survives a reload'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(browser, base, h, refuseBlobs, vp);
    await openPhoto(page, h);
    const s = await state(page);
    h.assert(s.designs === 1 && s.thumb && s.assets === 1 && s.assetThumb && s.photo > 1000 && s.type === 'image/jpeg', vp + ': saved and read back as Blobs: ' + JSON.stringify(s));
    h.assert(s.storage === 'device' && !s.notice && !s.quota, vp + ': it IS kept on this device, so no warning: ' + JSON.stringify(s));
    h.assert((await page.evaluate(() => window.__refused)) > 0, 'the stand-in refused a Blob');
    /* What is in the store: bytes, with the type beside them. */
    const raw = await page.evaluate(() => new Promise((res) => {
      const q = indexedDB.open('le-projects');
      q.onsuccess = () => { const d = q.result; d.transaction('assets').objectStore('assets').getAll().onsuccess = (e) => { const a = e.target.result[0]; d.close(); res({ kind: a.blob.leKind, type: a.blob.type, bytes: a.blob.buf instanceof ArrayBuffer && a.blob.buf.byteLength, thumb: a.thumb && a.thumb.leKind }); }; };
    }));
    h.assert(raw.kind === 'bytes' && raw.type === 'image/jpeg' && raw.bytes === s.photo && raw.thumb === 'bytes', 'stored as bytes + type: ' + JSON.stringify(raw));
    /* A version, the history list, a duplicate and a rename all work on the byte form. */
    const more = await page.evaluate(async () => {
      const id = LEStudio.S.project.id;
      await LE.project.snapshot(id, 'Named', { project: LEStudio.S.project, thumb: LEStudio.S.thumbs[id] });
      const vl = await LE.project.versionList(id);
      const copy = await LE.project.duplicate(id);
      await LE.project.rename(copy.id, 'Second');
      const l = await LE.project.list();
      const u = await LE.project.usage();
      return { versions: vl.length, vthumb: vl.some((v) => v.thumb instanceof Blob), designs: l.length, named: l.some((x) => x.name === 'Second' && x.thumb instanceof Blob), bytes: u.assets > 1000 && u.projects > 0 };
    });
    h.assert(more.versions >= 1 && more.vthumb && more.designs === 2 && more.named && more.bytes, vp + ': versions, duplicate, rename, usage: ' + JSON.stringify(more));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LEStudio && LEStudio.S.project && LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
    const drawn = await page.evaluate(() => { const m = LEStudio.S.mem, k = Object.keys(m)[0]; return !!(k && m[k].canvas && m[k].canvas.width > 10); });
    h.assert(drawn, vp + ': the photo is decoded again after the reload');
    h.assert.noErrors(page, [/interactive-widget/]);
    await page.context().close();
  }
};

cases['a browser that takes Blobs keeps writing Blobs: records are not changed and older tabs read them as before'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, null);
  await openPhoto(page, h);
  await page.evaluate(() => LEStudio.saveNow());
  const raw = await page.evaluate(() => new Promise((res) => {
    const q = indexedDB.open('le-projects');
    q.onsuccess = () => {
      const d = q.result, t = d.transaction(['assets', 'projects']), out = { version: d.version };
      t.objectStore('assets').getAll().onsuccess = (e) => { const a = e.target.result[0]; out.blob = a.blob instanceof Blob; out.thumb = a.thumb instanceof Blob; };
      t.objectStore('projects').getAll().onsuccess = (e) => { out.pthumb = e.target.result[0].thumb instanceof Blob; };
      t.oncomplete = () => { d.close(); res(out); };
    };
  }));
  h.assert(raw.version === 1 && raw.blob && raw.thumb && raw.pthumb && !(await page.evaluate(() => LE.safe.refusesBlobs())), JSON.stringify(raw));
};

for (const [name, stub] of [['no IndexedDB at all', noIndexedDB], ['IndexedDB that throws when opened (blocked site data)', openThrows]]) {
  cases[name + ': the studio works in memory, lists and history included, and says once that nothing is saved here, with Download'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, stub);
    await openPhoto(page, h);
    const s = await state(page);
    h.assert(s.designs === 1 && s.thumb && s.assets === 1 && s.photo > 1000 && s.storage === 'memory', 'works in memory: ' + JSON.stringify(s));
    await page.waitForSelector('.lp-notice-unsaved', { timeout: 15000 });
    const n = await page.evaluate(() => ({ n: document.querySelectorAll('.lp-notice-unsaved').length, text: document.querySelector('.lp-notice-unsaved').textContent, btn: [...document.querySelectorAll('.lp-notice-unsaved .lp-btn')].map((b) => b.textContent) }));
    h.assert(n.n === 1 && /not being saved on this device/.test(n.text) && /Download/.test(n.text) && noDash(n.text), 'says so in plain words: ' + JSON.stringify(n));
    h.assert(n.btn.includes('Download'), 'offers Download: ' + JSON.stringify(n.btn));
    /* More work, another save, a version, the brand kit: still one notice, nothing thrown. */
    const more = await page.evaluate(async () => {
      LEStudio.addText({ text: 'Hi', size: 80, color: '#111111' });
      await LEStudio.saveNow();
      const id = LEStudio.S.project.id;
      await LE.project.snapshot(id, 'Named', { project: LEStudio.S.project });
      await LE.project.saveBrandKit({ name: 'Mine', colors: ['#ff0000'] });
      const kit = await LE.project.brandKit();
      const doc = await LE.project.open(id);
      LE.safe.unsaved('off');
      return { versions: (await LE.project.versionList(id)).length, kit: kit.colors.length, layers: doc.pages[0].layers.length, notices: document.querySelectorAll('.lp-notice-unsaved').length };
    });
    h.assert(more.versions >= 1 && more.kit === 1 && more.layers === 2 && more.notices === 1, JSON.stringify(more));
    await page.click('.lp-notice-unsaved .lp-btn');
    await page.waitForFunction(() => LEStudio.S.panel === 'export');
    h.assert.noErrors(page, [/interactive-widget/]);
  };
}

cases['a full device: the photo still opens and is kept in memory, the person is told with a way out, and it is stored once there is room'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, fullDevice);
  await openPhoto(page, h);
  const s = await page.evaluate(async () => {
    const before = LEStudio.scene.layers().length;
    await LEStudio.saveNow();
    const a = await LE.project.assets();
    const blob = await LE.project.getAsset(a[0].id);
    let err = null;
    try { await LE.project.save(LEStudio.S.project); } catch (e) { err = { isError: e instanceof Error, quota: !!e.quota, name: e.name, msg: e.message }; }
    return { before, assets: a.length, photo: blob instanceof Blob && blob.size, err };
  });
  h.assert(s.before === 1 && s.assets === 1 && s.photo > 1000, 'the photo is there: ' + JSON.stringify(s));
  h.assert(s.err && s.err.isError && s.err.quota && /out of space/.test(s.err.msg) && noDash(s.err.msg), 'save says the device is full: ' + JSON.stringify(s.err));
  await page.waitForSelector('.lp-notice-quota', { timeout: 15000 });
  const btns = await page.$$eval('.lp-notice-quota .lp-btn', (b) => b.map((x) => x.textContent));
  h.assert(btns.includes('Free up space') && btns.includes('Download'), 'Free up space and Download: ' + JSON.stringify(btns));
  /* Room again: the next save goes through and the photo held in memory is written with it. */
  await page.evaluate(() => { window.__full = false; return LEStudio.saveNow(); });
  await h.waitForAsync(page, () => new Promise((res) => {
    const q = indexedDB.open('le-projects');
    q.onsuccess = () => { const d = q.result, t = d.transaction(['assets', 'projects']), o = {}; t.objectStore('assets').count().onsuccess = (e) => { o.a = e.target.result; }; t.objectStore('projects').count().onsuccess = (e) => { o.p = e.target.result; }; t.oncomplete = () => { d.close(); res(o.a === 1 && o.p === 1); }; };
  }), null, 15000);
  h.assert.noErrors(page, [/interactive-widget/, /Photo kept in memory/]);
};

cases['Safari\'s silent first open: the designs still list and a photo still opens, without the 8 second wait'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, firstOpenSilent);
  const t0 = Date.now();
  const n = await page.evaluate(() => LE.project.list().then((l) => l.length));
  h.assert(n === 0 && Date.now() - t0 < 6000, 'list answered in ' + (Date.now() - t0) + ' ms');
  h.assert((await page.evaluate(() => window.__silent)) >= 1, 'the stand-in swallowed an open');
  await openPhoto(page, h);
  const s = await state(page);
  h.assert(s.designs === 1 && s.storage === 'device' && !s.notice, JSON.stringify(s));
  h.assert.noErrors(page, [/interactive-widget/]);
};

cases['a request that fails never rejects with nothing: every LE.project rejection is an Error with words'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, null);
  const r = await page.evaluate(async () => {
    /* Any write fails on the request (the error reaches transaction.onerror while transaction.error is still null). */
    const add = IDBObjectStore.prototype.add, put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) { const a = arguments.length > 1 ? [v, k] : [v]; if (this.autoIncrement) return put.apply(this, a); put.apply(this, a); return add.apply(this, a); };
    const out = [];
    const tryIt = async (name, fn) => { try { await fn(); out.push({ name, settled: 'ok' }); } catch (e) { out.push({ name, isError: e instanceof Error, msg: e && e.message, type: Object.prototype.toString.call(e) }); } };
    const d = LE.project.create({ name: 'X' });
    await tryIt('save', () => LE.project.save(d));
    await tryIt('snapshot', () => LE.project.snapshot(d.id, 'v', { project: d }));
    await tryIt('putAsset', () => LE.project.putAsset({ blob: new Blob(['abc'], { type: 'text/plain' }), name: 'a.txt' }));
    IDBObjectStore.prototype.put = put;
    return out;
  });
  const save = r.find((x) => x.name === 'save'), snap = r.find((x) => x.name === 'snapshot'), asset = r.find((x) => x.name === 'putAsset');
  h.assert(save.isError && save.msg && save.msg.length > 10 && !/ConstraintError|object store|Key already/i.test(save.msg) && noDash(save.msg), 'save rejects with words: ' + JSON.stringify(save));
  h.assert(snap.isError && snap.msg, 'snapshot rejects with words: ' + JSON.stringify(snap));
  h.assert.equal(asset.settled, 'ok', 'a photo is held in memory instead of failing: ' + JSON.stringify(asset));
  h.assert.noErrors(page, [/interactive-widget/, /Photo kept in memory/]);
};

cases['LE.safe.err: null, an event, a DOMException and a quota error all become an Error a person can read'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  const r = await page.evaluate(() => {
    const S = LE.safe, mine = new Error('My own words.');
    const q = S.err(new DOMException('x', 'QuotaExceededError'));
    return {
      nul: S.err(null).message, undef: S.say(undefined), ev: S.err({ target: { error: new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError') } }).message,
      keep: S.err(mine) === mine, text: S.err(null, 'Custom words.').message, quota: q.quota && q.name === 'QuotaExceededError' && /out of space/.test(q.message), isQ: S.isQuota(q) && !S.isQuota(null),
      all: [S.err(null), S.err('x'), S.err(0), S.err({}), q].every((e) => e instanceof Error && e.message.length > 10)
    };
  });
  h.assert(r.all && r.keep && r.quota && r.isQ && r.text === 'Custom words.' && !/Blob|object store/.test(r.ev) && /could not be saved/.test(r.nul) && r.undef.length > 10, JSON.stringify(r));
};

cases['LE.safe.pack and unpack: Blobs and Files become bytes and come back the same, nested, with name and type'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  const r = await page.evaluate(async () => {
    const S = LE.safe;
    const f = new File(['hello'], 'a.png', { type: 'image/png', lastModified: 1700000000000 });
    const rec = { blob: f, meta: { name: 'a.png', files: [{ blob: new Blob(['xy'], { type: 'image/jpeg' }), name: 'b.jpg' }] }, at: 5, bytes: new Uint8Array([1, 2]) };
    const p = await S.pack(rec);
    const packedOk = p !== rec && p.blob.leKind === 'bytes' && p.blob.buf instanceof ArrayBuffer && p.meta.files[0].blob.leKind === 'bytes' && rec.blob === f && p.bytes === rec.bytes && !S.hasBlob(p) && S.hasBlob(rec);
    const u = S.unpack(p);
    return {
      packedOk, file: u.blob instanceof File && u.blob.name === 'a.png' && u.blob.type === 'image/png' && u.blob.lastModified === 1700000000000 && (await u.blob.text()) === 'hello',
      nested: u.meta.files[0].blob instanceof Blob && u.meta.files[0].blob.type === 'image/jpeg' && (await u.meta.files[0].blob.text()) === 'xy',
      same: S.unpack(rec) === rec && rec.blob === f, plain: (await S.pack({ a: 1 })).a === 1, size: S.size(p.blob) === 5 && S.size(f) === 5 && S.size(null) === 0
    };
  });
  h.assert(r.packedOk && r.file && r.nested && r.same && r.plain && r.size, JSON.stringify(r));
};

cases['Blobs refused: a tool hands its picture to the studio (hand-over record written as bytes, read back as a Blob)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  await page.context().addInitScript(refuseBlobs);
  await page.goto(base + '/image-compressor/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LE);
  const put = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 64, 48);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await LE.safe.kv.set('handoff', { blob, meta: { name: 'red.png', files: [{ blob, name: 'red.png', type: 'image/png' }] }, at: Date.now() });
    try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {}
    return window.__refused;
  });
  h.assert(put > 0, 'the Blob was refused first');
  await page.goto(base + '/studio/?from=mockup', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
  const l = await page.evaluate(() => { const L = LEStudio.scene.layers()[0]; return { type: L.type, left: null }; });
  h.assert.equal(l.type, 'image');
  h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null, 'the record is taken once');
  h.assert.noErrors(page, [/interactive-widget/]);
};

cases['localStorage that throws: the studio starts, a photo opens and saves, nothing is thrown'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, localStorageThrows);
  await openPhoto(page, h);
  const s = await state(page);
  h.assert(s.designs === 1 && s.photo > 1000 && s.storage === 'device', JSON.stringify(s));
  h.assert(LEsafeLs(await page.evaluate(() => ({ get: LE.safe.ls.get('x'), set: LE.safe.ls.set('x', '1'), del: LE.safe.ls.del('x') }))), 'LE.safe.ls never throws');
  h.assert.noErrors(page, [/interactive-widget/]);
};
function LEsafeLs(r) { return r.get === null && r.set === false && r.del === false; }

cases['PDF Studio with no IndexedDB: a PDF opens, edits stay, and it says once that the work is not kept, with Download'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  await page.context().addInitScript(noIndexedDB);
  page.errors.length = 0;
  await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.PS && window.LE && LE.pdf);
  const made = await page.evaluate(async () => {
    await LE.pdf.ready();
    const doc = await PDFLib.PDFDocument.create(); doc.addPage([300, 400]); doc.addPage([300, 400]);
    const bytes = await doc.save();
    await PS.addFiles([new File([bytes], 'two.pdf', { type: 'application/pdf' })]);
    return true;
  }).catch((e) => String(e));
  h.assert.equal(made, true, 'opened: ' + made);
  await page.waitForFunction(() => PS.S && PS.S.pages && PS.S.pages.length === 2, null, { timeout: 20000 });
  await page.evaluate(() => PS.autosave());
  await page.waitForSelector('.lp-notice-unsaved', { timeout: 15000 });
  const n = await page.evaluate(() => ({ n: document.querySelectorAll('.lp-notice-unsaved').length, btn: [...document.querySelectorAll('.lp-notice-unsaved .lp-btn')].map((b) => b.textContent), saved: (document.querySelector('#ps-saved') || { textContent: '' }).textContent }));
  h.assert(n.n === 1 && n.btn.includes('Download'), JSON.stringify(n));
  h.assert.noErrors(page, [/interactive-widget/]);
};

cases['the designs database will not open: it says the saved designs are there, never "Nothing here yet"; Try again brings them back with what was made meanwhile'] = async ({ browser, base, h }) => {
  const page = await failedOpen(browser, base, h);
  await page.waitForSelector('.lp-notice-unsaved', { timeout: 15000 });
  await page.waitForSelector('.sh-err', { timeout: 15000 });
  const a = await page.evaluate(() => ({
    notice: document.querySelector('.lp-notice-unsaved').textContent, btns: [...document.querySelectorAll('.lp-notice-unsaved .lp-btn')].map((b) => b.textContent),
    box: document.querySelector('.sh-err').textContent, body: document.body.innerText
  }));
  h.assert(/saved designs could not be opened/.test(a.notice) && /still on this device/.test(a.notice) && noDash(a.notice), 'the notice says the designs are there: ' + a.notice);
  h.assert(a.btns[0] === 'Try again', 'with Try again: ' + JSON.stringify(a.btns));
  h.assert(/could not be read/.test(a.box) && /still on this device/.test(a.box) && /Try again/.test(a.box), 'the list says so too: ' + a.box);
  h.assert(!/Nothing here yet/.test(a.body), 'the list never looks empty');
  /* Work goes on in memory. */
  await openPhoto(page, h);
  const mem = await page.evaluate(async () => { LEStudio.addText({ text: 'Made meanwhile', size: 80, color: '#111111' }); await LEStudio.saveNow(); return { n: (await LE.project.list()).length, storage: LE.project.storage(), id: LEStudio.S.project.id }; });
  h.assert(mem.n === 1 && mem.storage === 'memory', 'a new design is kept in memory: ' + JSON.stringify(mem));
  /* Still refused: Try again says so and the notice stays. */
  h.assert.equal(await page.evaluate(() => LE.project.retry()), false, 'still refused');
  /* The browser opens it now. */
  await page.evaluate(() => sessionStorage.removeItem('t-openfail'));
  await page.waitForSelector('.lp-notice-unsaved .lp-btn', { timeout: 15000 });
  await page.evaluate(() => [...document.querySelectorAll('.lp-notice-unsaved .lp-btn')].filter((b) => b.textContent === 'Try again')[0].click());
  await page.waitForFunction(() => !LE.project.unopened(), null, { timeout: 15000 });
  const back = await page.evaluate(async (id) => {
    await LEStudio.saveNow();
    const l = await LE.project.list(), doc = await LE.project.open(id), as = await LE.project.assets();
    const photo = as.length ? await LE.project.getAsset(as[as.length - 1].id) : null;
    return { n: l.length, storage: LE.project.storage(), layers: doc.pages[0].layers.length, assets: as.length, photo: photo instanceof Blob && photo.size > 1000, state: LE.safe.state, notice: !!document.querySelector('.lp-notice-unsaved.show') };
  }, mem.id);
  h.assert(back.n === 2 && back.storage === 'device', 'the old design and the new one are both listed, on the device: ' + JSON.stringify(back));
  h.assert(back.layers === 2 && back.assets >= 1 && back.photo, 'what was made in memory was written to the device whole: ' + JSON.stringify(back));
  h.assert(!back.notice && !back.state, 'the notice is gone: ' + JSON.stringify(back));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LE && LE.project && LE.project.list);
  h.assert.equal(await page.evaluate(async () => (await LE.project.list()).length), 2, 'both are there after a reload');
  h.assert.noErrors(page);
};

cases['the designs database will not open, then does: the page recovers by itself and the list draws the designs'] = async ({ browser, base, h }) => {
  const page = await failedOpen(browser, base, h);
  await page.waitForSelector('.sh-err', { timeout: 15000 });
  await page.evaluate(() => sessionStorage.removeItem('t-openfail'));
  await page.waitForFunction(() => !LE.project.unopened(), null, { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('.sh-err') && document.querySelector('.sh-design'), null, { timeout: 15000 });
  const r = await page.evaluate(async () => ({ n: (await LE.project.list()).length, storage: LE.project.storage(), notice: !!document.querySelector('.lp-notice-unsaved.show') }));
  h.assert(r.n === 1 && r.storage === 'device' && !r.notice, JSON.stringify(r));
  h.assert.noErrors(page);
};

module.exports = cases;

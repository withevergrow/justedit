/* What leaves in an editable file (assets/js/le-files-out.js): unused photos, earlier sizes, photo details, notes, names and
   hidden parts, in a design pack and a design file. The open design and the stored photos never change. */
'use strict';
const fs = require('fs');
const path = require('path');
const F = require('../assets/js/le-files.js');
const FIX = path.join(__dirname, 'fixtures', 'privacy');
const fixture = (n) => fs.readFileSync(path.join(FIX, n));
/* Text planted in full.jpg (tests/fixtures/privacy/expected.json); the GPS position is checked with LE.privacy. */
const PLANTED = ['Pixelfone', 'PF-7', 'SN-0042-TEST', 'Test Owner', 'XMP Test Creator', 'IPTC Test Author', 'Testville', 'Synthetic', 'http://ns.adobe.com/xap'];
const DIALOG = '#sx-modal .sxo-save', GO = '#sx-modal [data-go]';

const planted = (buf) => PLANTED.filter((s) => buf.includes(s));
async function opened(buf) {
  const files = await F.unzip(buf), json = Buffer.from(files['project.json']).toString();
  return { files, json, project: JSON.parse(json), photos: Object.keys(files).filter((n) => /^assets\//.test(n)) };
}
async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => LEStudio.newDesign(800, 600, 'Summer sale'));
  return page;
}
const add = (page, name, buf, type) => page.evaluate(async ([n, b, t]) => {
  await LEStudio.addFiles([new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n, { type: t })]);
  return LEStudio.scene.layers().slice(-1)[0].id;
}, [name, buf.toString('base64'), type || 'image/jpeg']);
/* Starts the download and says what the person sees: the dialog's text, or '' when the file came straight away. */
async function start(page) {
  await page.evaluate(() => { window.__out = undefined; LEStudio.exportProject().then((b) => { window.__out = b || null; }); });
  await page.waitForFunction((d) => window.__out !== undefined || document.querySelector(d), DIALOG, { timeout: 20000 });
  return page.evaluate((d) => { const e = document.querySelector(d); return e ? e.innerText : ''; }, DIALOG);
}
/* The open design, without what an ordinary save moves by itself (the time, empty guides). */
const doc = (page) => page.evaluate(() => { LEStudio.syncProject(); const p = JSON.parse(JSON.stringify(LEStudio.S.project)); delete p.updatedAt; delete p.meta.studio.guides; return JSON.stringify(p); });
const pack = async (page, h) => opened((await h.capture(page, () => page.click(GO))).buf);

const cases = {};

cases['a photo that was added and deleted stays out of the pack, unless it is ticked'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await add(page, 'one.jpg', fixture('clean.jpg'));
  const gone = await add(page, 'two.png', await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; return c.toDataURL().split(',')[1]; }).then((s) => Buffer.from(s, 'base64')), 'image/png');
  const id = await page.evaluate((l) => { const src = LEStudio.L(l).src; LEStudio.scene.remove(l); return src; }, gone);
  const before = await doc(page);
  let text = await start(page);
  h.assert(/What goes in this file/.test(text) && /Left out: 1 photo you did not use\./.test(text), text);
  h.assert(!(await page.isVisible('#sx-modal [data-keep="unused"]')), 'the ticks wait behind one button');
  let p = await pack(page, h);
  h.assert.equal(p.photos.length, 1, 'one photo in the file');
  h.assert(!p.json.includes(id), 'the deleted photo is not even named');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  await start(page);
  await page.click('#sx-modal .sxo-more');
  await page.check('#sx-modal [data-keep="unused"]');
  text = await page.textContent('#sx-modal .sxo-sum');
  h.assert(/Included: 1 photo you did not use\./.test(text), text);
  p = await pack(page, h);
  h.assert(p.photos.length === 2 && p.json.includes(id), 'ticked: it goes along');
  h.assert.equal(await doc(page), before, 'the open design did not change');
  h.assert.noErrors(page);
};

cases['closing the dialog makes no file'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await add(page, 'a.jpg', fixture('full.jpg'));
  let downloads = 0;
  page.on('download', () => { downloads++; });
  await start(page);
  await page.click('#sx-modal [data-close]');
  await page.waitForFunction(() => window.__out !== undefined);
  h.assert((await page.evaluate(() => window.__out)) === null && downloads === 0, 'nothing was downloaded');
};

cases['earlier sizes and what is remembered about deleted layers stay out'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(async () => {
    const c = LEStudio, t = c.scene.add({ type: 'text', text: 'DELETED-SECRET-TEXT', x: 10, y: 10, w: 300, h: 60 });
    c.scene.add({ type: 'text', text: 'Shown', x: 10, y: 200, w: 300, h: 60 });
    c.size.apply(600, 600, 'Square');
    c.scene.remove(t.id || t);
    c.studio().qr = { gone1: { text: 'WIFI-SECRET', fg: '#000000', bg: '#ffffff', ec: 'M' } };
    await new Promise((r) => setTimeout(r, 300));
    c.syncProject();
  });
  h.assert(await page.evaluate(() => JSON.stringify(LEStudio.S.project).includes('DELETED-SECRET-TEXT')), 'the open design keeps its earlier size');
  h.assert(/Left out: earlier sizes\./.test(await start(page)), 'said');
  const p = await pack(page, h);
  h.assert(p.project.sizeHistory.length === 0 && !p.project.meta.studio.anchor, 'no earlier pages');
  h.assert(!/DELETED-SECRET-TEXT|WIFI-SECRET/.test(p.json) && /Shown/.test(p.json), 'only what is on the page');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  await start(page);
  await page.click('#sx-modal .sxo-more');
  await page.click('#sx-modal .sxo-all');
  const all = await pack(page, h);
  h.assert(all.json.includes('DELETED-SECRET-TEXT') && all.project.sizeHistory.length > 0, 'Include everything keeps them');
};

cases['photo details leave the pack and the design file; ids follow everywhere, the picture stays the same'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const layer = await add(page, 'IMG home address.jpg', fixture('full.jpg'));
  await add(page, 'turned.jpg', fixture('orient6.jpg'));
  const made = await page.evaluate(async (id) => {
    const c = LEStudio, l = c.L(id), old = l.src;
    /* a cut-out mask, an effect that points at the photo itself, and an earlier size */
    const m = document.createElement('canvas'); m.width = l.w > 0 ? c.mem[old].canvas.width : 1; m.height = c.mem[old].canvas.height;
    const x = m.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, m.width / 2, m.height);
    const mask = await c.ingest(new File([await LE.toBlob(m, 'image/png')], 'mask.png', { type: 'image/png' }));
    c.patch(id, { cutout: { asset: mask.id, enabled: true, model: '', feather: 0, refine: 'none', version: 1 } });
    c.studio().fx = { [id]: { src: old, kind: 'duotone', a: '#000000', b: '#ffffff' } };
    c.size.apply(700, 600, 'x');
    await new Promise((r) => setTimeout(r, 600));
    c.syncProject();
    await LE.modules.need('filesout');
    const still = () => JSON.stringify(Object.assign({}, c.S.project, { updatedAt: 0 })), before = still(), shot = (await c.scene.render(1)).toDataURL();
    const details = await LE.filesOut.photoDetails(c.S.project);
    const out = await LE.filesOut.clean(c.S.project, { history: true });
    const json = JSON.stringify(out.project), l2 = out.project.pages[0].layers.find((q) => q.id === id);
    const stored = new Uint8Array(await (await LE.project.getAsset(old)).arrayBuffer());
    const ids = Object.keys(out.project.assets), hashes = await Promise.all(ids.map((i) => (out.blobs[i] ? LE.project.hash(out.blobs[i]) : i)));
    await LE.modules.need('design');
    const file = await LE.design.exportText(out.project, { images: 'embed', blobs: out.blobs });
    const uris = (file.text.match(/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g) || []);
    const reports = await Promise.all(uris.map((u) => fetch(u).then((r) => r.blob()).then((b) => LE.privacy.inspect(b))));
    return {
      old, details, removed: out.removed, left: out.left, gone: json.indexOf(old) < 0, history: out.project.sizeHistory.length, shot,
      layer: l2.src !== old && !!out.project.assets[l2.src], mask: l2.cutout.asset === mask.id && !!out.project.assets[mask.id],
      fx: out.project.meta.studio.fx[id].src === l2.src, before: out.project.sizeHistory[0].before.layers.find((q) => q.id === id).src === l2.src,
      names: ids.map((i) => out.project.assets[i].name).sort(), label: l2.name, match: ids.join() === hashes.join(),
      same: still() === before, stored: new TextDecoder('latin1').decode(stored).includes('SN-0042-TEST'),
      file: file.text.includes('home address') || atob(uris[0].split(',')[1]).includes('SN-0042-TEST'), uris: uris.length, found: reports.map((r) => r.sensitiveCount)
    };
  }, layer);
  h.assert(made.details.located >= 1 && made.details.detailed >= 1 && made.details.left === 0, 'found: ' + JSON.stringify(made.details));
  h.assert(made.gone && made.layer && made.mask && made.fx && made.before && made.history === 1, 'ids follow: ' + JSON.stringify(made).slice(0, 900));
  h.assert(made.match, 'every id is the SHA-256 of its photo');
  h.assert(made.stored, 'the stored photo is untouched');
  h.assert(made.same, 'the open design is untouched');
  h.assert.equal(made.names.join(), 'photo-1.jpg,photo-2.jpg,photo-3.png');
  h.assert.equal(made.label, 'Photo 1', 'a layer named after the file is renamed too');
  h.assert(!made.file && made.uris >= 2 && made.found.every((n) => n === 0), 'the design file has none either: ' + JSON.stringify(made.found));

  const text = await start(page);
  h.assert(/Left out: .*where and when photos were taken/.test(text), text);
  const f = await h.capture(page, () => page.click(GO));
  h.assert.equal(f.name, 'summer-sale.jepack');
  h.assert.equal(planted(f.buf).join(), '', 'nothing planted is left in the file');
  h.assert(!f.buf.includes('home address'), 'nor the file name');
  /* Opened again it draws the same: pixels, the turned photo, the cut-out. */
  const shot = await page.evaluate(async (b) => {
    await LEStudio.importProject(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], 'x.jepack'));
    await new Promise((r) => setTimeout(r, 900));
    return (await LEStudio.scene.render(1)).toDataURL();
  }, f.buf.toString('base64'));
  h.assert(shot === made.shot, 'pixel for pixel the same picture');
  h.assert.noErrors(page);
};

cases['pictures inside an SVG or a brand logo are cleaned too'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const r = await page.evaluate(async (b) => {
    await LE.modules.need('filesout');
    const c = LEStudio, u = 'data:image/jpeg;base64,' + b;
    c.scene.add({ type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><image width="9" height="9" href="' + u + '"/></svg>', x: 0, y: 0, w: 90, h: 90 });
    c.studio().brand = { data: { format: 'justedit-brand', version: 1, name: 'B', logos: [{ src: u }], tone: ['warm'], do: ['x'], dont: ['y'] } };
    c.syncProject();
    const d = await LE.filesOut.photoDetails(c.S.project), out = await LE.filesOut.clean(c.S.project, LE.filesOut.PROFILES.link);
    const uris = JSON.stringify(out.project).match(/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g), st = out.project.meta.studio.brand.data;
    const audit = LE.filesOut.audit(c.S.project);
    return { d, n: uris.length, bad: uris.filter((x) => atob(x.split(',')[1]).includes('SN-0042-TEST')).length, notes: !!(st.tone || st.do || st.dont), brandNotes: audit.brandNotes };
  }, fixture('full.jpg').toString('base64'));
  h.assert(r.d.detailed === 1 && r.n === 2 && r.bad === 0, JSON.stringify(r));
  h.assert(r.brandNotes && !r.notes, 'a link profile takes the brand notes out');
};

cases['a photo that cannot be rewritten is reported; a RAW original and HDR data are never damaged'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  const note = Buffer.concat([gif.subarray(0, 19), Buffer.from([0x21, 0xfe, 6]), Buffer.from('SECRET'), Buffer.from([0]), gif.subarray(19)]);
  await add(page, 'plain.gif', gif, 'image/gif');
  let d = await page.evaluate(() => LE.modules.need('filesout').then(() => LE.filesOut.photoDetails(LEStudio.S.project)));
  h.assert.equal(d.left, 0, 'an ordinary GIF has nowhere to hide anything, so nothing is said');
  await add(page, 'note.gif', note, 'image/gif');
  const r = await page.evaluate(async () => {
    LEStudio.syncProject();
    const ids = Object.keys(LEStudio.S.project.assets), out = await LE.filesOut.clean(LEStudio.S.project);
    const enc = new TextEncoder(), png = new Uint8Array(await (await LE.toBlob(Object.assign(document.createElement('canvas'), { width: 4, height: 4 }), 'image/png')).arrayBuffer());
    const chunk = (t, data) => { const u = new Uint8Array(12 + data.length), dv = new DataView(u.buffer); dv.setUint32(0, data.length); u.set(enc.encode(t), 4); u.set(data, 8); return u; };
    const wrap = async (parts) => { const b = new Blob([png.subarray(0, png.length - 12), ...parts, png.subarray(png.length - 12)], { type: 'image/png' }), id = await LE.project.hash(b); return { b, id }; };
    const raw = await wrap([chunk('tEXt', enc.encode('le-raw\0{"v":1}')), chunk('leRw', enc.encode('RAWBYTES'))]);
    const p = { name: 'x', pages: [{ width: 9, height: 9, layers: [{ id: 'a', type: 'image', src: raw.id, name: 'a' }] }], assets: { [raw.id]: { id: raw.id, type: 'image/png', name: 'a.png' } }, meta: { studio: {} } };
    const rc = await LE.filesOut.clean(p, null, { blobs: { [raw.id]: raw.b } }), rd = await LE.filesOut.photoDetails(p, { blobs: { [raw.id]: raw.b } });
    return { left: out.left, kept: ids.every((i) => out.project.assets[i]), raw: { same: !!rc.project.assets[raw.id], left: rc.left, rd } };
  });
  h.assert(r.left === 1 && r.kept, 'one photo is reported and goes as it is: ' + JSON.stringify(r));
  h.assert(r.raw.same && r.raw.left === 1 && r.raw.rd.raw === 1, 'the RAW original is whole, and reported: ' + JSON.stringify(r.raw));
  const text = await start(page);
  h.assert(/1 photo is in a format that keeps its details\. Use Photo privacy on it first\./.test(text), text);
};

cases['notes go along unless unticked; hidden pages, layers and covers are named, with a way out'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await add(page, 'a.jpg', fixture('clean.jpg'));
  await page.evaluate(() => {
    const c = LEStudio, l = c.scene.layers()[0];
    c.studio().notes = [{ id: 'n1', page: 0, x: 1, y: 1, text: 'NOTE-SECRET', status: 'open', at: 1 }];
    c.scene.add({ type: 'shape', shape: 'rect', x: l.x + 5, y: l.y + 5, w: 60, h: 60, redact: { mode: 'solid', amount: 0, color: '#17131F' } });
    c.scene.add({ type: 'text', text: 'HIDDEN', x: 0, y: 0, w: 90, h: 30, visible: false });
  });
  const text = await start(page);
  h.assert(/Included: 1 note to your assistant\./.test(text), text);
  h.assert(/Hidden layers and covered parts stay in this file, and the person you send it to can show them again\./.test(text), text);
  h.assert(await h.noOverflow(page) !== false, 'fits a phone');
  const small = await page.evaluate(() => [...document.querySelectorAll('#sx-modal .sxo button, #sx-modal [data-go]')].filter((b) => b.offsetParent && b.offsetHeight < 44).map((b) => b.textContent));
  h.assert.equal(small.join(), '', 'touch targets');
  await page.click('#sx-modal .sxo-more');
  await page.uncheck('#sx-modal [data-keep="notes"]');
  h.assert(!(await pack(page, h)).json.includes('NOTE-SECRET'), 'unticked notes stay here');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  await start(page);
  await page.click('#sx-modal [data-covers]');
  await page.waitForSelector('#sx-modal .sxp-danger');
  await page.click('#sx-modal .sxp-danger');
  await page.waitForFunction(() => Object.values(LEStudio.S.project.assets).some((a) => /-redacted/.test(a.name)), null, { timeout: 15000 });
  const a = await page.evaluate(() => { LEStudio.syncProject(); return LE.filesOut.audit(LEStudio.S.project); });
  h.assert(a.covers === 0 && a.hiddenLayers === 1 && a.unused.length === 0, 'applied covers hide nothing any more: ' + JSON.stringify(a));
  await start(page);
  await page.click('#sx-modal [data-picture]');
  await page.waitForFunction(() => LEStudio.S.panel === 'export');
};

cases['a design with nothing private downloads at once, the same file as before'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => { LEStudio.scene.add({ type: 'text', text: 'Hello', x: 10, y: 10, w: 300, h: 60 }); LEStudio.syncProject(); });
  const f = await h.capture(page, () => page.evaluate(() => { LEStudio.exportProject(); }));
  h.assert(/\.jepack$/.test(f.name) && !(await page.isVisible(DIALOG)), 'no dialog');
  const plain = await page.evaluate(async () => { const u = new Uint8Array(await (await LE.project.exportFile(LEStudio.S.project)).arrayBuffer()); return btoa(String.fromCharCode.apply(null, u)); });
  const a = await opened(f.buf), b = await opened(Buffer.from(plain, 'base64'));
  const still = (s) => s.replace(/"updatedAt": \d+/, '').replace(/,\s*"guides": \{[^}]*\}/, '');
  h.assert.equal(still(a.json), still(b.json), 'project.json is the same');
  h.assert.equal(Buffer.from(a.files.mimetype).toString(), 'application/vnd.justedit.pack+zip');
  h.assert.noErrors(page);
};

cases['saved designs in the lists go through the same gate'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await add(page, 'a.jpg', fixture('full.jpg'));
  await page.evaluate(async () => { await LEStudio.saveNow(); await LEStudio.newDesign(300, 300, 'Other'); await LEStudio.saveNow(); });
  await h.openPanel(page, 'projects');
  await page.locator('.sx-proj', { hasText: 'Summer sale' }).locator('.sx-proj-more').click();
  await page.locator('#sx-pop button', { hasText: 'Download design pack' }).click();
  await page.waitForSelector(GO);
  h.assert(!(await page.locator('#sx-modal [data-picture]').count()), 'no offer that only works on the open design');
  const f = await h.capture(page, () => page.click(GO));
  h.assert(f.name === 'summer-sale.jepack' && !planted(f.buf).length, f.name + ' ' + planted(f.buf));
};

cases['keys, bank details and saved details are in no file; a whole backup keeps every photo as it was'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await add(page, 'IMG home address.jpg', fixture('full.jpg'));
  const out = await page.evaluate(async () => {
    localStorage.setItem('le-stock-keys', JSON.stringify({ pexels: 'APIKEY-PROBE-123' }));
    localStorage.setItem('le-business-profile', JSON.stringify({ name: 'Me', bank: { account: 'BANK-PROBE-123' } }));
    localStorage.setItem('le-my-details', JSON.stringify({ phone: 'DETAILS-PROBE-123' }));
    const c = LEStudio, b64 = async (bl) => { const u = new Uint8Array(await bl.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(t); };
    await c.saveNow(); await LE.modules.need('filesout'); await LE.modules.need('design');
    const r = await LE.filesOut.clean(c.S.project, LE.filesOut.PROFILES.keep);
    const file = await LE.design.exportText(r.project, { images: 'embed', blobs: r.blobs }), link = await LE.design.toLink(c.S.project, { compress: false });
    return { pack: await b64(await LE.project.exportFile(r.project, { blobs: r.blobs })), file: file.text, link: atob(link.payload.slice(1).replace(/-/g, '+').replace(/_/g, '/')), backup: await b64((await LEPwa.backup()).blob) };
  });
  const zip = await F.unzip(Buffer.from(out.backup, 'base64'), { what: 'backup' }), name = Object.keys(zip).find((n) => /^designs\//.test(n));
  h.assert.equal(name, 'designs/summer-sale.jepack');
  const inside = Buffer.from(zip[name]);
  [Buffer.from(out.pack, 'base64'), Buffer.from(out.file), Buffer.from(out.link), Buffer.from(out.backup, 'base64'), inside].forEach((b, i) => h.assert(!/PROBE-123/.test(b.toString('latin1')), 'file ' + i + ' has no secret'));
  h.assert(planted(inside).length >= 6 && inside.includes('IMG home address.jpg'), 'the backup is complete: details and file names');
  h.assert(/\.jepack/.test(Buffer.from(zip['README.txt']).toString()), 'the note in the backup says which files');
};

module.exports = cases;

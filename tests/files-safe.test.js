/* Files from other people, through the real menus: nothing calls home, nothing runs, nothing half opens, old names open. */
'use strict';
const http = require('http');
const zlib = require('zlib');
const crypto = require('crypto');
const F = require('../assets/js/le-files.js');
const MB = 1024 * 1024, FAR = 'https://tracker.invalid', EVIL = '<img src=x onerror=window.__x=1>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/* A zip from [{ name, data, size }]: size can lie. */
function zip(list) {
  const parts = [], dir = [];
  let at = 0;
  list.forEach((e) => {
    const name = Buffer.from(e.name), data = Buffer.from(e.data), raw = zlib.deflateRawSync(data), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(raw.length, 20); c.writeUInt32LE(e.size == null ? data.length : e.size, 24);
    c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, name, raw); dir.push(c, name);
    at += 30 + name.length + raw.length;
  });
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(list.length, 8); e.writeUInt16LE(list.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat(parts.concat(d, e));
}
const project = (o) => Object.assign({
  schema: 'localeditor.project', v: 1, id: 'dfromafar', name: 'From afar', kind: 'design', createdAt: 1, updatedAt: 1,
  pages: [{ v: 1, width: 400, height: 300, background: { type: 'color', color: '#ffffff' }, layers: [] }], activePage: 0, assets: {}, sizeHistory: [], meta: { studio: {} }
}, o);
const photoPack = (o, bytes) => {
  const id = sha(PNG);
  const p = project(Object.assign({ assets: { [id]: { id, type: 'image/png', name: 'a.png', width: 1, height: 1, bytes: PNG.length } } }, o));
  if (!o || !o.pages) p.pages[0].layers = [{ id: 'p1', type: 'image', name: 'Photo', src: id, x: 10, y: 10, w: 90, h: 90 }];
  return zip([{ name: 'project.json', data: JSON.stringify(p) }, { name: 'assets/' + id + '.png', data: bytes || PNG }]);
};
async function studio(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  page.far = [];
  const own = new URL(base).host;
  page.on('request', (r) => { if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).host !== own) page.far.push(r.url()); });
  return page;
}
/* The menu's "Import a design file…", or the button on the start screen, with the real file chooser. */
async function viaMenu(page, name, buffer) {
  const start = await page.isVisible('[data-s=import]');
  if (!start) { await page.click('.sx-file-btn'); await page.waitForSelector('[data-cmd="importProject"]'); }
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(start ? '[data-s=import]' : '[data-cmd="importProject"]')]);
  await fc.setFiles({ name, mimeType: '', buffer });
}
const stored = (page) => page.evaluate(async () => {
  const out = {};
  for (const d of await indexedDB.databases()) {
    if (!/project|card/.test(d.name)) continue;
    const db = await new Promise((res, rej) => { const q = indexedDB.open(d.name); q.onsuccess = () => res(q.result); q.onerror = rej; });
    for (const s of db.objectStoreNames) if (/project|asset|card/.test(s)) out[d.name + '/' + s] = await new Promise((res) => { const q = db.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => res(q.result.map(String).sort().join()); });
    db.close();
  }
  return JSON.stringify(out);
});
const cases = {};

cases['a hostile design file calls nobody before the question, nor after Skip'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const svg = (a, i) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" ' + a + '>' + i + '<rect width="9" height="9"/></svg>';
  const at = { x: 0, y: 0, w: 90, h: 90 };
  const d = { format: 'justedit-design', version: 1, name: 'Far', pages: [{ width: 400, height: 300, layers: [
    Object.assign({ type: 'image', id: 'i1', src: FAR + '/photo.png' }, at),
    Object.assign({ type: 'image', id: 'i2', src: 'data:image/png;base64,' + PNG.toString('base64'), cutout: { src: FAR + '/mask.png' }, fx: [{ id: 'overlay.image', params: { image: FAR + '/fx.png' } }] }, at),
    Object.assign({ type: 'svg', id: 's1', svg: svg('style="background-image:u\\72l(' + FAR + '/esc)"', '<image href="' + FAR + '/img" width="9" height="9"/>') }, at),
    Object.assign({ type: 'svg', id: 's2', svg: svg('', '<style>@import "' + FAR + '/css";*{fill:url(' + FAR + '/f#a)}</style>') }, at)] }] };
  /* With a script inside, or a brand logo from the web, it does not open at all. */
  for (const [where, spoil] of [['/pages/0/layers/3/svg', (x) => { x.pages[0].layers[3].svg = svg('onload="window.__x=1"', '<script>window.__x=1</script>'); }],
    ['/brand/logos/0/src', (x) => { x.brand = { format: 'justedit-brand', version: 1, name: 'B', logos: [{ src: FAR + '/logo.png' }] }; }]]) {
    const bad = JSON.parse(JSON.stringify(d));
    spoil(bad);
    await viaMenu(page, 'bad.jedesign.json', Buffer.from(JSON.stringify(bad)));
    await page.waitForSelector('#sx-modal .sxd-errs', { timeout: 15000 });
    h.assert((await page.textContent('#sx-modal .sxd-errs')).includes(where), where);
    await page.click('#sx-modal [data-ok]');
  }
  await viaMenu(page, 'far.jedesign.json', Buffer.from(JSON.stringify(d)));
  await page.waitForSelector('#sx-modal [data-no], #sx-modal .sxd-errs', { timeout: 15000 });
  h.assert(await page.locator('#sx-modal [data-no]').count(), 'asked: ' + await page.textContent('#sx-modal'));
  h.assert.equal(page.far.join(), '', 'nothing asked for before the question');
  await page.click('#sx-modal [data-no]');
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.project.name === 'Far', null, { timeout: 15000 });
  for (const p of ['layers', 'projects', 'export']) { await h.openPanel(page, p); await page.waitForTimeout(250); }
  h.assert.equal(page.far.join(), '', 'nothing after Skip either');
  h.assert((await page.evaluate(() => window.__x)) === undefined, 'no script ran');
};

cases['a photo server that never stops is cut off; the design opens with an empty slot'] = async ({ browser, base, h }) => {
  let sent = 0;
  const srv = http.createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' });
    r.write(PNG);
    const bit = Buffer.alloc(MB), go = () => { while (!r.destroyed && sent < 400 * MB) { sent += MB; if (!r.write(bit)) { r.once('drain', go); return; } } r.end(); };
    r.on('error', () => {});
    go();
  });
  await new Promise((res) => srv.listen(0, '127.0.0.1', res));
  try {
    const page = await studio(browser, base, h);
    const r = await page.evaluate(async (src) => {
      await LE.modules.need('design');
      const d = { format: 'justedit-design', version: 1, name: 'Big', pages: [{ width: 400, height: 300, layers: [{ type: 'image', id: 'i', src: 'https://big.invalid/a.png', x: 0, y: 0, w: 90, h: 90 }] }] };
      const res = await LE.design.parse(JSON.stringify(d)), real = window.fetch;
      window.fetch = (u, o) => real(/big\.invalid/.test(String(u && u.url || u)) ? src : u, o);   /* https has no certificate here */
      try { const out = await LE.design.fetchRemote(res, ['big.invalid']); return { assets: Object.keys(out.project.assets).length, src: out.project.pages[0].layers[0].src || '', warn: out.warnings.map((w) => w.kind).join() }; } finally { window.fetch = real; }
    }, 'http://127.0.0.1:' + srv.address().port + '/a.png');
    h.assert(r.assets === 0 && !r.src && /remote-failed/.test(r.warn), JSON.stringify(r));
    h.assert(sent > 60 * MB && sent < 200 * MB, 'stopped near the limit, after ' + Math.round(sent / MB) + ' MB');
  } finally { srv.closeAllConnections(); srv.close(); }
};

cases['a pack with a wrong photo, a huge design or a zip bomb is refused: the open design and the store stay as they were'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(async () => { await LEStudio.newDesign(500, 400, 'Mine'); LEStudio.scene.add({ type: 'text', text: 'Keep me', x: 5, y: 5, w: 200, h: 50 }); await LEStudio.saveNow(); });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.__most = 0;
    const read = ReadableStreamDefaultReader.prototype.read; let sum = 0;
    ReadableStreamDefaultReader.prototype.read = function () { return read.call(this).then((r) => { if (r.value) { sum += r.value.length; window.__most = sum; } return r; }); };
    window.__zero = () => { sum = 0; window.__most = 0; };
  });
  const look = async () => JSON.stringify(await h.doc(page)) + await page.evaluate(() => LEStudio.S.project.id + LEStudio.S.project.name) + await stored(page);
  const before = await look();
  h.assert(/projects":"[^"]/.test(before), 'the store was read: ' + before.slice(-300));
  const bomb = zip([{ name: 'project.json', data: JSON.stringify(project()) }, { name: 'assets/' + sha(PNG) + '.png', data: Buffer.alloc(300 * MB), size: 100 }]);
  h.assert(bomb.length < MB, 'a small file: ' + bomb.length);
  const files = [
    ['wrong.jepack', photoPack(null, Buffer.concat([PNG, Buffer.from('changed')]))],
    ['huge.jepack', zip([{ name: 'project.json', data: JSON.stringify(project({ name: 'x' })) + ' '.repeat(12 * MB + 1) }])],
    ['bomb.leproject', bomb]
  ];
  for (const [name, buf] of files) {
    await page.evaluate(() => { document.getElementById('sx-toast').textContent = ''; window.__zero(); });
    const t0 = Date.now();
    await viaMenu(page, name, buf);
    await page.waitForFunction(() => /was not changed/.test(document.getElementById('sx-toast').textContent), null, { timeout: 20000 });
    const text = await page.textContent('#sx-toast');
    h.assert(/Your open design was not changed\./.test(text) && text.length > 45, name + ': ' + text);
    if (/bomb/.test(name)) h.assert((await page.evaluate(() => window.__most)) > 0 && (await page.evaluate(() => window.__most)) < 2 * MB && Date.now() - t0 < 8000, 'the bomb stops early: ' + await page.evaluate(() => window.__most) + ' bytes, ' + (Date.now() - t0) + ' ms');
    h.assert.equal(await look(), before, name + ' changed nothing');
  }
  h.assert.noErrors(page);
};

cases['markup in names stays text in every list, panel and dialog'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const id = sha(PNG);
  const layers = [{ id: 'p1', type: 'image', name: EVIL, src: id, x: 10, y: 10, w: 90, h: 90 }, { id: 't1', type: 'text', name: EVIL, text: EVIL, x: 10, y: 120, w: 200, h: 40, visible: false }];
  const buf = photoPack({
    name: EVIL, assets: { [id]: { id, type: 'image/png', name: EVIL + '.png', width: 1, height: 1, bytes: PNG.length } },
    pages: [1, 2].map(() => ({ v: 1, name: EVIL, width: 400, height: 300, background: { type: 'color', color: '#ffffff' }, layers })),
    meta: { studio: { notes: [{ id: 'n1', page: 0, x: 5, y: 5, text: EVIL, status: 'open', at: 1 }], brand: { name: EVIL, data: { format: 'justedit-brand', version: 1, name: EVIL } } } }
  });
  await viaMenu(page, 'evil.jepack', buf);
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.scene.layers().length === 2, null, { timeout: 15000 });
  for (const p of ['layers', 'pages', 'uploads', 'projects', 'history', 'brand', 'variables', 'recipes', 'export']) {
    await page.evaluate((x) => { try { LEStudio.openPanel(x); } catch (e) { /* not a panel here */ } }, p);
    await page.waitForTimeout(350);
  }
  await page.evaluate(async (n) => {
    const wf = JSON.parse(JSON.stringify(LE.recipes.builtins[0])); wf.metadata.name = n; wf.metadata.description = n;
    LEStudio.openPanel('recipes'); await new Promise((r) => setTimeout(r, 700));
    if (LEStudio.S.onRecipeFile) LEStudio.S.onRecipeFile(new File([JSON.stringify(wf)], 'x.jerecipe'));
  }, EVIL);
  await page.waitForTimeout(700);
  await page.evaluate(() => { LEStudio.closeModal(); LEStudio.exportProject(); });
  await page.waitForSelector('#sx-modal .sxo-save');
  await page.click('#sx-modal [data-close]');
  await page.evaluate(() => LEStudio.saveNow());
  await page.reload();
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => [window.__x, document.querySelectorAll('img[src="x"]').length]);
  h.assert(r[0] === undefined && r[1] === 0, 'nothing ran: ' + r);
  h.assert.equal(page.far.join(), '', 'and nothing was called');
};

cases['files with the old names and ids open; the next download has the new ones'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await viaMenu(page, 'old.leproject', photoPack());
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.project.name === 'From afar', null, { timeout: 15000 });
  const started = h.capture(page, async () => {
    await page.evaluate(() => { LEStudio.exportProject(); });
    await page.waitForTimeout(1200);
    if (await page.locator('#sx-modal [data-go]').isVisible()) await page.click('#sx-modal [data-go]');
  });
  const f = await started, files = await F.unzip(f.buf);
  h.assert.equal(f.name, 'from-afar.jepack');
  h.assert(Buffer.from(files.mimetype).toString() === 'application/vnd.justedit.pack+zip' && JSON.parse(Buffer.from(files['project.json'])).schema === 'justedit.project', 'new ids inside');
  await page.evaluate(() => LEStudio.closeModal());
  await viaMenu(page, 'old.ledesign.json', Buffer.from(JSON.stringify({ format: 'localeditor-design', version: 1, name: 'Old design', pages: [{ width: 300, height: 200, layers: [] }] })));
  await page.waitForFunction(() => LEStudio.S.project.name === 'Old design', null, { timeout: 15000 });
  const t = await page.evaluate(() => JSON.parse(LE.design.stringify(LEStudio.S.project, {}).text).format);
  h.assert.equal(t, 'justedit-design');
  h.assert.noErrors(page);
};

module.exports = cases;

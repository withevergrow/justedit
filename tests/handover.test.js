'use strict';
/* "Open in my studio" hand-over (assets/js/le-handover.js). Two loopback origins stand in for the two hosts:
   MAIN for https://justedit.io and AGENTS for https://agents.justedit.io (window.LE_HANDOVER_PEERS, honoured on
   loopback only). A third origin, EVIL, plays a site that is neither. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const staticServer = require(path.join(ROOT, 'tools', 'le-cli', 'lib', 'static-server.js'));
const cases = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let S = null;
/* The CLI's static server refuses cross-site navigations (Sec-Fetch-Site), which is right for it but not for two
   stand-in public hosts: these serve the repo through its serveFile (same path rules), with no Host/Origin gate. */
function host() {
  const http = require('http');
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      if ((req.url || '').split('?')[0] === '/sw.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end("self.addEventListener('activate',function(e){e.waitUntil(self.registration.unregister())});"); return; }
      staticServer.serveFile(ROOT, req.url || '/', req, res, { prefix: '' });
    });
    server.keepAliveTimeout = 2000;
    server.listen(0, '127.0.0.1', () => resolve({ port: server.address().port, close: () => new Promise((r) => { server.close(() => r()); if (server.closeAllConnections) server.closeAllConnections(); }) }));
  });
}
async function sites() {
  if (!S) {
    const a = await host(), b = await host(), c = await host();
    S = { a, b, c, MAIN: 'http://127.0.0.1:' + a.port, AGENTS: 'http://127.0.0.1:' + b.port, EVIL: 'http://127.0.0.1:' + c.port };
  }
  return S;
}
async function context(browser) {
  const s = await sites();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', colorScheme: 'light' });
  await ctx.addInitScript(([main, agents]) => {
    const o = location.origin;
    if (o === main) window.LE_HANDOVER_PEERS = { role: 'main', peer: agents };
    else if (o === agents) window.LE_HANDOVER_PEERS = { role: 'agents', peer: main };
    try { if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* blocked */ }
  }, [s.MAIN, s.AGENTS]);
  return ctx;
}
function watch(page) {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  return page;
}
async function studio(ctx, origin, q) {
  const page = watch(await ctx.newPage());
  await page.goto(origin + '/studio/' + (q || ''), { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 30000 });
  return page;
}
async function withDesign(page) {
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.LEStudio.saveNow());
}
async function loadModule(page) {
  await page.evaluate(() => (window.LE.handover ? null : new Promise((res) => { const s = document.createElement('script'); s.src = '/assets/js/le-handover.js'; s.onload = res; document.head.appendChild(s); })));
  await page.waitForFunction(() => window.LE.handover && window.LE.design, null, { timeout: 20000 });
}
/* Click the menu command in the sender, return the receiving page (a new tab the first time, else the same one). */
async function sendFrom(page, ctx, existing) {
  const pop = existing ? null : ctx.waitForEvent('page', { timeout: 20000 });
  await page.evaluate(() => window.LEStudio.cmd('handoverSend'));
  const rx = existing || watch(await pop);
  await rx.waitForSelector('[data-le-handover]', { timeout: 30000 });
  return rx;
}
async function sheetText(rx) { return rx.evaluate(() => document.querySelector('[data-le-handover]').textContent); }
async function click(rx, act) { await rx.click('[data-le-handover] [data-act="' + act + '"]'); }
async function logOf(page) { return page.evaluate(() => window.LE.handover ? window.LE.handover.log() : []); }

/* A tiny valid PNG (1x1). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
function design(extra) {
  return Object.assign({ format: 'justedit-design', version: 1, name: 'Card', pages: [{ id: 'p1', width: 600, height: 400, background: '#ffffff', layers: [
    { id: 'r', type: 'shape', shape: 'rectangle', fill: '#ff0000', x: 20, y: 20, w: 100, h: 100 },
    { id: 't', type: 'text', text: 'Hello', font: 'Inter', size: 40, color: '#17131F', x: 200, y: 40, w: 300 }
  ] }] }, extra || {});
}
/* Runs LE.handover.verify in the page with a message built there (Blobs are made in the page). */
async function verifyIn(page, spec) {
  return page.evaluate(async (sp) => {
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const hex = async (u8) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u8))).map((x) => x.toString(16).padStart(2, '0')).join('');
    const assets = [];
    for (const a of sp.assets || []) {
      const bytes = a.text != null ? new TextEncoder().encode(a.text) : a.zeros ? new Uint8Array(a.zeros) : b64(a.b64);
      const sha = a.sha || await hex(bytes);
      assets.push({ sha256: sha, mime: a.mime, blob: new Blob([bytes], { type: a.blobType || a.mime }) });
    }
    const d = JSON.parse(JSON.stringify(sp.design).replace(/"@A(\d)"/g, (m, i) => JSON.stringify(assets[+i] ? assets[+i].sha256 : '0'.repeat(64))));
    const R = await window.LE.handover.verify({ type: 'le-handover', v: sp.v || 1, nonce: 'x', from: { id: 'd-1', name: 'Card' }, design: d, assets }, { origin: 'http://test' });
    const L = R.project ? R.project.pages[0].layers : [];
    return { ok: R.ok, errors: R.errors, unknown: R.unknown, removed: R.removed, changed: R.changed, flagged: R.flagged, rejected: R.rejected, stripped: R.stripped, assets: R.assets.length, files: Object.keys(R.files).length,
      layers: L.map((l) => ({ id: l.id, type: l.type, text: l.text, link: l.link, src: l.src })), design: R.design };
  }, spec);
}

cases['happy path: main -> agents, imported as a new copy'] = async ({ browser, h }) => {
  const s = await sites();
  const ctx = await context(browser);
  try {
    const main = await studio(ctx, s.MAIN);
    await withDesign(main);
    const want = await main.evaluate(() => ({ name: window.LEStudio.S.project.name, n: window.LEStudio.scene.layers().length }));
    const rx = await sendFrom(main, ctx);
    h.assert(rx.url().indexOf(s.AGENTS + '/studio/') === 0, 'opened the agents studio: ' + rx.url());
    h.assert(!/#|lt=|la=|token/.test(rx.url()), 'nothing secret in the address');
    const t = await sheetText(rx);
    h.assert(t.indexOf(s.MAIN.replace(/^https?:\/\//, '')) >= 0, 'sheet names the sender origin');
    h.assert(await rx.evaluate(() => window.LE.project.list().then((l) => l.length)) === 0, 'nothing stored before Import');
    await click(rx, 'import');
    await h.waitForAsync(rx, (n) => window.LE.project.list().then((l) => l.some((d) => d.name === n)), want.name, 15000);
    const got = await rx.evaluate(() => window.LEStudio.scene.layers().length);
    h.assert.equal(got, want.n, 'same layer count');
    h.assert(main.errors.length === 0 && rx.errors.length === 0, 'no page errors: ' + main.errors.concat(rx.errors).join(' | '));
  } finally { await ctx.close(); }
};

cases['happy path: agents -> main, edit, send again updates the copy and the previous version restores'] = async ({ browser, h }) => {
  const s = await sites();
  const ctx = await context(browser);
  try {
    const ag = await studio(ctx, s.AGENTS);
    await withDesign(ag);
    const rx = await sendFrom(ag, ctx);
    h.assert(rx.url().indexOf(s.MAIN + '/studio/') === 0, 'opened the main studio');
    h.assert(!(await rx.$('[data-le-handover] [data-mode]')), 'first send has no update choice');
    await click(rx, 'import');
    await h.waitForAsync(rx, () => window.LE.project.list().then((l) => l.length === 1), null, 15000);
    const first = await rx.evaluate(() => ({ id: window.LEStudio.S.project.id, n: window.LEStudio.scene.layers().length }));
    /* The agent keeps editing: one more layer. */
    await ag.evaluate(() => window.LEStudio.addText ? window.LEStudio.addText('Edited by the agent') : window.LEStudio.cmd('addText'));
    await ag.waitForTimeout(400);
    await ag.evaluate(() => window.LEStudio.saveNow());
    const n2 = await ag.evaluate(() => window.LEStudio.scene.layers().length);
    h.assert(n2 === first.n + 1, 'agent added a layer (' + n2 + ')');
    /* Second click: same tab, fresh nonce. */
    await sendFrom(ag, ctx, rx);
    const t = await sheetText(rx);
    h.assert(/already have a copy/.test(t) && /1 layer added/.test(t), 'sheet shows what changed: ' + t.slice(0, 300));
    h.assert(await rx.$('[data-le-handover] [data-mode="update"]:checked'), 'Update my copy is the default');
    await click(rx, 'import');
    await h.waitForAsync(rx, (n) => window.LEStudio.scene.layers().length === n, n2, 15000);
    const after = await rx.evaluate(async () => ({ id: window.LEStudio.S.project.id, list: (await window.LE.project.list()).length, versions: await window.LE.project.versionList(window.LEStudio.S.project.id) }));
    h.assert.equal(after.id, first.id, 'same local copy updated');
    h.assert.equal(after.list, 1, 'no other design created or touched');
    const v = after.versions.find((x) => /Before the update/.test(x.label || ''));
    h.assert(v, 'previous version kept: ' + JSON.stringify(after.versions.map((x) => x.label)));
    const restored = await rx.evaluate(([id, vid]) => window.LE.project.restore(id, vid).then((d) => d.pages[0].layers.length), [first.id, v.id]);
    h.assert.equal(restored, first.n, 'previous version restores');
    /* Replay: the old message (its nonce is spent) is refused. */
    await ag.evaluate(() => { const T = window.LE.handover._test.tx; T.win.postMessage(T.last, window.LE_HANDOVER_PEERS.peer); });
    await sleep(600);
    const log = await logOf(rx);
    h.assert(log.some((e) => e.kind === 'rejected' && e.why === 'nonce'), 'replayed nonce rejected: ' + JSON.stringify(log.slice(-3)));
    h.assert.equal(await rx.$$eval('[data-le-handover]', (x) => x.length), 0, 'no sheet for the replay');
    /* Save as new copy on a third send. */
    await sendFrom(ag, ctx, rx);
    await rx.check('[data-le-handover] [data-mode="new"]');
    await click(rx, 'import');
    await h.waitForAsync(rx, () => window.LE.project.list().then((l) => l.length === 2), null, 15000);
  } finally { await ctx.close(); }
};

cases['wrong origin and wrong source window are rejected'] = async ({ browser, h }) => {
  const s = await sites();
  const ctx = await context(browser);
  try {
    /* EVIL opens the main studio as if it were the agents site; main never offers it a nonce and refuses its message. */
    const evil = watch(await ctx.newPage());
    await evil.goto(s.EVIL + '/robots.txt');
    const popP = ctx.waitForEvent('page');
    await evil.evaluate((u) => { window.w = window.open(u + '/studio/?handover=1', 'x'); }, s.MAIN);
    const rx = watch(await popP);
    await rx.waitForFunction(() => window.LE && window.LE.handover, null, { timeout: 30000 });
    await evil.evaluate((u) => { window.w.postMessage({ type: 'le-handover', v: 1, nonce: 'a'.repeat(32), design: {}, assets: [] }, u); }, s.MAIN);
    await sleep(500);
    let log = await logOf(rx);
    h.assert(log.some((e) => e.kind === 'rejected' && e.why === 'origin'), 'wrong origin rejected: ' + JSON.stringify(log));
    /* Right origin, wrong window: a second AGENTS tab (not the opener) posts to the tab AGENTS opened. */
    const ag = await studio(ctx, s.AGENTS);
    await withDesign(ag);
    const rx2 = await sendFrom(ag, ctx);
    await click(rx2, 'cancel');
    const otherP = ctx.waitForEvent('page');
    await ag.evaluate((u) => { window.open(u + '/robots.txt', 'other'); }, s.AGENTS);
    const other = await otherP;
    await other.waitForLoadState();
    await other.evaluate((u) => { const T = window.opener.LE.handover._test.tx; T.win.postMessage(Object.assign({}, T.last, { nonce: 'b'.repeat(32) }), u); }, s.MAIN);
    await sleep(500);
    log = await logOf(rx2);
    h.assert(log.some((e) => e.kind === 'rejected' && e.why === 'source'), 'wrong source window rejected: ' + JSON.stringify(log.slice(-3)));
    h.assert(log.some((e) => e.kind === 'cancelled'), 'cancel recorded');
    h.assert.equal(await rx2.evaluate(() => window.LE.project.list().then((l) => l.length)), 0, 'Cancel stored nothing');
  } finally { await ctx.close(); }
};

cases['verify: sizes, MIME, sha, SVG, links, bidi, unknown keys, remote src'] = async ({ browser, h }) => {
  const s = await sites();
  const ctx = await context(browser);
  try {
    const page = await studio(ctx, s.MAIN);
    await loadModule(page);
    const png = PNG.toString('base64');
    const img = (src, id) => ({ id: id || 'i', type: 'image', src, x: 0, y: 0, w: 100, h: 100 });
    /* Good picture by hash. */
    let r = await verifyIn(page, { design: design({ pages: [{ id: 'p1', width: 600, height: 400, layers: [img('@A0')] }] }), assets: [{ b64: png, mime: 'image/png' }] });
    h.assert(r.ok && r.files === 1 && r.rejected.length === 0, 'valid PNG accepted: ' + JSON.stringify(r.errors.concat(r.rejected)));
    /* Mismatched sha. */
    r = await verifyIn(page, { design: design({ pages: [{ id: 'p1', width: 600, height: 400, layers: [img('@A0')] }] }), assets: [{ b64: png, mime: 'image/png', sha: 'f'.repeat(64) }] });
    h.assert(r.rejected.some((x) => /hash does not match/.test(x.why)) && r.files === 0, 'sha mismatch rejected: ' + JSON.stringify(r.rejected));
    /* Bad MIME, and HTML disguised as PNG. */
    r = await verifyIn(page, { design: design(), assets: [{ text: '<html>x</html>', mime: 'text/html' }, { text: '<html><script>1</script></html>', mime: 'image/png' }] });
    h.assert(r.rejected.length === 2 && /not allowed/.test(r.rejected[0].why) && /content is not image\/png/.test(r.rejected[1].why), 'bad MIME and disguised file rejected: ' + JSON.stringify(r.rejected));
    /* Malicious SVG asset and inline SVG layer. */
    r = await verifyIn(page, { design: design({ pages: [{ id: 'p1', width: 600, height: 400, layers: [
      { id: 's', type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div onclick="x()"/></foreignObject></svg>', x: 0, y: 0, w: 10, h: 10 },
      { id: 'ok', type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: 10, h: 10 }] }] }),
      assets: [{ text: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', mime: 'image/svg+xml' }, { text: '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>', mime: 'image/svg+xml' }] });
    h.assert(r.rejected.filter((x) => /SVG/.test(x.why)).length === 2, 'malicious SVG assets rejected: ' + JSON.stringify(r.rejected));
    h.assert(r.ok && !r.layers.some((l) => l.id === 's') && r.removed.some((x) => /\/svg$/.test(x.path)), 'malicious inline SVG removed: ' + JSON.stringify(r.removed));
    /* Pre-filter bypasses from review: slash-separated handler, protocol-relative url(), entity-encoded scheme. */
    r = await verifyIn(page, { design: design(), assets: [
      { text: '<svg/onload=alert(1) xmlns="http://www.w3.org/2000/svg"></svg>', mime: 'image/svg+xml' },
      { text: '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(//evil.example/x)"/></svg>', mime: 'image/svg+xml' },
      { text: '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#115;cript:x()"><rect/></a></svg>', mime: 'image/svg+xml' }] });
    h.assert(r.rejected.length === 3 && r.files === 0, 'SVG bypasses rejected: ' + JSON.stringify(r.rejected));
    /* javascript:, data:text/html and http: links go; https, mailto and #page- stay. */
    const L = (id, link) => ({ id, type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: 10, h: 10, link });
    r = await verifyIn(page, { design: design({ pages: [{ id: 'p1', width: 600, height: 400, layers: [L('a', 'javascript:alert(1)'), L('b', 'data:text/html,<b>x</b>'), L('c', 'https://example.com/'), L('d', 'mailto:a@b.c'), L('e', '#page-p1'), L('f', 'tel:+123456'), L('g', { url: 'JaVaScRiPt:alert(1)' })] }] }) });
    const links = {}; r.layers.forEach((l) => { links[l.id] = l.link; });
    h.assert(r.ok && !links.a && !links.b && !links.f && !links.g, 'bad links removed: ' + JSON.stringify(links));
    h.assert(links.c && links.d && links.e, 'good links kept: ' + JSON.stringify(links));
    /* Bidi override and control characters stripped. */
    r = await verifyIn(page, { design: design({ name: 'Evil‮gnp.exe', pages: [{ id: 'p1', width: 600, height: 400, layers: [{ id: 't', type: 'text', text: 'Pay‮⁦ now\u0007', x: 0, y: 0, w: 300 }] }] }) });
    h.assert(r.ok && r.stripped >= 4 && r.layers[0].text === 'Pay now' && r.design.name === 'Evilgnp.exe', 'bidi/control stripped: ' + JSON.stringify(r.layers));
    /* Unknown keys dropped and reported; numbers clamped. */
    r = await verifyIn(page, { design: design({ evil: 1, pages: [{ id: 'p1', width: 999999, height: 400, secret: 'x', layers: [{ id: 'r', type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: 10, h: 10, opacity: 7, onload: 'x()' }] }] }) });
    h.assert(r.ok && ['/evil', '/pages/0/secret', '/pages/0/layers/0/onload'].every((k) => r.unknown.indexOf(k) >= 0), 'unknown keys reported: ' + JSON.stringify(r.unknown));
    h.assert(!('evil' in r.design) && !('onload' in r.design.pages[0].layers[0]), 'unknown keys dropped');
    h.assert(r.design.pages[0].width === 20000 && r.design.pages[0].layers[0].opacity === 1, 'numbers clamped');
    /* Remote src kept but flagged, never fetched. */
    let fetched = false;
    await page.route('https://evil.example/**', (route) => { fetched = true; route.abort(); });
    r = await verifyIn(page, { design: design({ pages: [{ id: 'p1', width: 600, height: 400, layers: [img('https://evil.example/a.png'), img('file:///etc/passwd', 'i2'), img('../../x.png', 'i3')] }] }) });
    h.assert(r.ok && r.flagged.some((x) => /evil\.example/.test(x.why)), 'remote src flagged: ' + JSON.stringify(r.flagged.concat(r.errors)));
    h.assert(r.removed.filter((x) => /\/src$/.test(x.path)).length >= 2, 'non-https srcs removed: ' + JSON.stringify(r.removed));
    await sleep(300);
    h.assert(!fetched, 'remote picture not fetched');
    /* Oversized: too many pages, too many layers, too much data, wrong version. */
    const many = []; for (let i = 0; i < 51; i++) many.push({ id: 'p' + i, width: 100, height: 100, layers: [] });
    r = await verifyIn(page, { design: design({ pages: many }) });
    h.assert(!r.ok && /pages/.test(r.errors[0]), 'too many pages refused');
    const lay = []; for (let i = 0; i < 601; i++) lay.push({ id: 'l' + i, type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: 1, h: 1 });
    r = await verifyIn(page, { design: design({ pages: [{ id: 'p', width: 100, height: 100, layers: lay }] }) });
    h.assert(!r.ok && /layers/.test(r.errors[0]), 'too many layers refused');
    r = await verifyIn(page, { design: design({ name: 'x'.repeat(13 * 1024 * 1024) }) });
    h.assert(!r.ok && /larger than/.test(r.errors[0]), 'oversized JSON refused');
    r = await verifyIn(page, { design: design(), assets: [{ zeros: 81 * 1024 * 1024, mime: 'image/png' }] });
    h.assert(r.rejected.some((x) => /larger than/.test(x.why)), 'oversized asset refused: ' + JSON.stringify(r.rejected));
    r = await verifyIn(page, { v: 2, design: design() });
    h.assert(!r.ok && /version/.test(r.errors[0]), 'unknown message version refused');
    h.assert(page.errors.length === 0, 'no page errors: ' + page.errors.join(' | '));
  } finally { await ctx.close(); }
};

cases['end to end: a mismatched picture is dropped before the sheet, cancel stores nothing'] = async ({ browser, h }) => {
  const s = await sites();
  const ctx = await context(browser);
  try {
    const ag = await studio(ctx, s.AGENTS);
    await withDesign(ag);
    const rx = await sendFrom(ag, ctx);
    await click(rx, 'cancel');
    /* Ask for a fresh nonce, then send a tampered copy (picture bytes changed, hash kept). */
    await ag.evaluate(() => new Promise((res) => {
      const T = window.LE.handover._test.tx, peer = window.LE_HANDOVER_PEERS.peer;
      function on(e) {
        if (e.source !== T.win || !e.data || e.data.type !== 'le-handover-ready') return;
        window.removeEventListener('message', on);
        const m = Object.assign({}, T.last, { nonce: e.data.nonce });
        m.assets = (T.last.assets || []).map((a) => ({ sha256: a.sha256, mime: a.mime, blob: new Blob([a.blob, new Uint8Array([1])], { type: a.mime }) }));
        if (!m.assets.length) m.assets = [{ sha256: 'a'.repeat(64), mime: 'image/png', blob: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }) }];
        T.win.postMessage(m, peer); res();
      }
      window.addEventListener('message', on);
      T.win.postMessage({ type: 'le-handover-request', v: 1 }, peer);
    }));
    await rx.waitForSelector('[data-le-handover]', { timeout: 20000 });
    const log = await logOf(rx);
    const t = await sheetText(rx);
    h.assert(/hash does not match|could not be decoded|not sent or not verified/.test(t) || log.some((e) => e.kind === 'rejected' && e.why === 'verify'), 'tampered picture dropped: ' + t.slice(0, 300));
    const b = await rx.$('[data-le-handover] [data-act="cancel"], [data-le-handover] [data-act="close"]');
    await b.click();
    h.assert.equal(await rx.evaluate(() => window.LE.project.list().then((l) => l.length)), 0, 'nothing stored');
  } finally { await ctx.close(); }
};

cases['close the stand-in sites'] = async () => { if (S) { await S.a.close(); await S.b.close(); await S.c.close(); S = null; } };
module.exports = cases;

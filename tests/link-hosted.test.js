'use strict';
/* Hosted studio client (assets/js/le-link.js): the studio is served from a second loopback origin, standing in for
   https://justedit.io, and talks to `justedit link --studio http://127.0.0.1:<p2>` across origins.
   Checks the fragment rules (la/ln/lo), the memory-only token, the nonce check before any token is sent, the
   protocol skew banner, the 3 s fallback link, the consent prompt for pasted links and the frame-bust. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const staticServer = require(path.join(ROOT, 'tools', 'le-cli', 'lib', 'static-server.js'));
const cases = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DESIGN = () => ({ format: 'justedit-design', version: 1, name: 'Hosted', pages: [{ id: 'p', width: 600, height: 400, background: '#ffffff', layers: [
  { id: 'a', type: 'shape', shape: 'rectangle', fill: '#ff0000', x: 20, y: 20, w: 100, h: 100 },
  { id: 'b', type: 'text', text: 'Hello', font: 'Inter', size: 40, color: '#17131F', x: 200, y: 40, w: 300 }
] }] });

let hostSite = null;
async function site() {
  if (!hostSite) hostSite = await staticServer.start({ root: ROOT, port: 0, swNoop: true });
  return hostSite;
}
async function until(fn, ms, what) {
  const end = Date.now() + (ms || 15000);
  let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(100); }
  throw new Error('Timed out waiting for ' + (what || 'condition') + (last ? ' (last: ' + JSON.stringify(last).slice(0, 200) + ')' : ''));
}
async function start(tag) {
  const hs = await site();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-hosted-' + tag + '-'));
  fs.mkdirSync(path.join(dir, 'tmp'));
  const file = path.join(dir, 'd.jedesign.json');
  fs.writeFileSync(file, JSON.stringify(DESIGN(), null, 2));
  const proc = spawn(process.execPath, [BIN, 'link', 'd.jedesign.json', '--no-open', '--json', '--exit-on-stdin-end', '--studio', 'http://127.0.0.1:' + hs.port], {
    cwd: dir, env: Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), LE_RUNTIME_DIR: path.join(dir, 'tmp', 'run'), LE_STUDIO_URL: '' }, require('./lib/procs').tempEnv(path.join(dir, 'tmp'))), stdio: ['pipe', 'pipe', 'pipe']
  });
  let err = '', out = '';
  proc.stderr.on('data', (d) => { err += d; });
  const info = await new Promise((resolve, reject) => {
    let buf = '', got = false;
    const t = setTimeout(() => reject(new Error('link did not start: ' + err)), 40000);
    proc.stdout.on('data', (d) => { out += d; buf += d; const i = buf.indexOf('\n'); if (i >= 0 && !got) { got = true; clearTimeout(t); try { resolve(JSON.parse(buf.slice(0, i))); } catch (e) { reject(new Error(buf)); } } });
    proc.on('close', () => reject(new Error('link exited: ' + err)));
  });
  const stop = async () => {
    if (proc.exitCode != null) return;
    const closed = new Promise((r) => proc.on('close', r));
    try { proc.stdin.end(); } catch (e) { /* closed */ }
    if (await Promise.race([closed.then(() => true), sleep(10000).then(() => false)])) return;
    proc.kill('SIGTERM');
    await Promise.race([closed, sleep(10000)]);
  };
  return { dir, file, info, proc, stop, logs: () => out + err, status: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'd.jestatus', 'status.json'), 'utf8')); } catch (e) { return null; } } };
}
async function newPage(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.reqs = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('request', (r) => page.reqs.push(r.url()));
  return page;
}
const frag = (url) => { const i = url.indexOf('#'); const o = {}; url.slice(i + 1).split('&').forEach((kv) => { const j = kv.indexOf('='); o[kv.slice(0, j)] = kv.slice(j + 1); }); return o; };
const linked = (page) => page.waitForFunction(() => window.LE && LE.link && LE.link.client && LE.link.client.ready && window.LEStudio.scene.layers().length === 2, null, { timeout: 30000 });
const layer = (page, id) => page.evaluate((i) => (window.LEStudio.scene.layers().find((l) => l.id === i) || null), id);
const readFile = (s) => JSON.parse(fs.readFileSync(s.file, 'utf8'));
const L = (doc, id) => doc.pages[0].layers.find((l) => l.id === id);
const loopbackOther = (page, hs) => page.reqs.filter((u) => { try { const x = new URL(u); return x.origin !== 'http://127.0.0.1:' + hs.port && !/^(data|blob|about):/.test(u); } catch (e) { return false; } });

cases['hosted round trip: file → tab → file → status.json; no consent prompt; hash and storage clean'] = async ({ browser, h }) => {
  const s = await start('rt');
  const hs = await site();
  try {
    const f = frag(s.info.url);
    h.assert(s.info.url.indexOf('http://127.0.0.1:' + hs.port + '/studio/?link=') === 0, 'hosted url: ' + s.info.url.split('#')[0]);
    h.assert(f.lt && /^127\.0\.0\.1:\d+$/.test(f.la) && f.ln && f.lo, 'fragment has lt, la, ln, lo');
    const page = await newPage(browser);
    await page.goto(s.info.url, { waitUntil: 'load' });
    await linked(page);
    h.assert(!(await page.evaluate(() => document.getElementById('le-link-consent'))), 'a CLI-opened tab shows no consent prompt');
    const href = await page.evaluate(() => location.href);
    h.assert(!/#|lt=/.test(href), 'the hash is cleared: ' + href);
    const stored = await page.evaluate(() => JSON.stringify(Object.keys(sessionStorage).map((k) => k + '=' + sessionStorage.getItem(k)).concat(Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k)))));
    h.assert(stored.indexOf(f.lt) < 0, 'no token in sessionStorage or localStorage');
    h.assert(await page.evaluate(() => history.length >= 1 && !/lt=/.test(location.hash)), 'history entry has no token');
    /* file → tab */
    const d = readFile(s); L(d, 'a').x = 310; fs.writeFileSync(s.file, JSON.stringify(d, null, 2));
    await until(async () => (await layer(page, 'a')).x === 310, 15000, 'tab shows the file change');
    /* tab → file */
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'From the hosted tab' }));
    await until(() => L(readFile(s), 'b').text === 'From the hosted tab', 15000, 'file has the tab edit');
    await until(() => s.status() && s.status().ok && s.status().tabs === 1, 15000, 'status.json ok with one tab');
    h.assert(s.logs().indexOf(f.lt) < 0 || /"url"/.test(s.logs()), 'token only in the URL line the CLI printed');
    h.assert.equal(page.errors.length, 0, 'no page errors: ' + page.errors.join(' | '));
    /* Pasted link: the same URL again (lo already used) asks first. */
    const p2 = await newPage(browser);
    await p2.goto(s.info.url, { waitUntil: 'load' });
    await p2.waitForSelector('#le-link-consent', { timeout: 15000 });
    h.assert(!(await p2.evaluate(() => LE.link.client.ready)), 'not linked before the person answers');
    await p2.click('#le-link-consent [data-act=connect]');
    await linked(p2);
    await p2.context().close();
    /* Token after end: the server says goodbye, the tab forgets the token and shows a clean end state. */
    await s.stop();
    await until(() => page.evaluate(() => LE.link.client.tok === null && /stopped|ended|not reachable/.test(document.getElementById('le-link-chip').textContent)), 20000, 'token wiped and end state shown');
    await page.context().close();
  } finally { await s.stop(); }
};

cases['refused consent sends nothing more; the token is wiped'] = async ({ browser, h }) => {
  const s = await start('refuse');
  try {
    const page = await newPage(browser);
    const used = s.info.url.replace(/&lo=[\w-]+/, '&lo=aaaaaaaaaaaaaaaa');
    await page.goto(used, { waitUntil: 'load' });
    await page.waitForSelector('#le-link-consent', { timeout: 15000 });
    const n0 = page.reqs.filter((u) => /\/link\//.test(u)).length;
    await page.click('#le-link-consent [data-act=refuse]');
    await sleep(800);
    h.assert.equal(page.reqs.filter((u) => /\/link\//.test(u)).length, n0, 'no link request after Cancel');
    h.assert.equal(await page.evaluate(() => LE.link.client.tok), null, 'token wiped');
    await page.context().close();
  } finally { await s.stop(); }
};

cases['foreign or malformed la: no request leaves the page'] = async ({ browser, h }) => {
  const hs = await site();
  const bad = ['evil.com:80', '127.0.0.1.evil.com:80', '127.0.0.1:80', '127.0.0.1:99999', 'localhost:8000', '[::1]:8000', '127.0.0.2:8000'];
  const page = await newPage(browser);
  for (const la of bad) {
    page.reqs.length = 0;
    await page.goto('http://127.0.0.1:' + hs.port + '/studio/?link=abcd' + (1000 + bad.indexOf(la)) + '#lt=' + 'x'.repeat(24) + '&la=' + la + '&ln=nonce12345678&lo=onceonceonce', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.link, null, { timeout: 30000 });
    await page.waitForSelector('#le-link-notice', { timeout: 10000 });
    await sleep(300);
    const other = loopbackOther(page, hs);
    h.assert.equal(other.length, 0, 'la ' + la + ' sent requests: ' + other.join(', '));
    h.assert(!(await page.evaluate(() => LE.link.client)), 'no client for ' + la);
    h.assert(!/lt=/.test(await page.evaluate(() => location.href)), 'hash cleared for ' + la);
  }
  await page.context().close();
};

cases['squatter on la with the wrong /health id never sees the token'] = async ({ browser, h }) => {
  const hs = await site();
  const seen = [];
  const sq = http.createServer((req, res) => {
    seen.push(req.url + ' ' + JSON.stringify(req.headers));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ name: 'justedit', id: 'someone-else-nonce', protocol: 1 }));
  });
  await new Promise((r) => sq.listen(0, '127.0.0.1', r));
  const tok = 'SECRETtoken' + 'z'.repeat(16);
  try {
    const page = await newPage(browser);
    await page.goto('http://127.0.0.1:' + hs.port + '/studio/?link=abcd1234#lt=' + tok + '&la=127.0.0.1:' + sq.address().port + '&ln=realnonce1234567&lo=onceonceonce', { waitUntil: 'load' });
    await page.waitForSelector('#le-link-notice', { timeout: 30000 });
    await sleep(500);
    h.assert(seen.length >= 1, 'the health check reached the squatter');
    h.assert(seen.every((x) => x.indexOf(tok) < 0), 'the token never reached the squatter: ' + seen.join(' | '));
    h.assert(page.reqs.every((u) => u.indexOf(tok) < 0), 'no request carries the token');
    h.assert(/not the JustEdit/.test(await page.textContent('#le-link-notice')), 'error shown');
    await page.context().close();
  } finally { sq.close(); }
};

cases['protocol skew banner; 3 s fallback link without the token in the address'] = async ({ browser, h }) => {
  const hs = await site();
  /* A fake server that proves the nonce but answers another protocol. */
  const sk = http.createServer((req, res) => {
    const cors = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': 'http://127.0.0.1:' + hs.port };
    if (req.url === '/api/health') { res.writeHead(200, cors); res.end(JSON.stringify({ name: 'justedit', id: 'skewnonce1234567', protocol: 99 })); return; }
    if (/\/hello/.test(req.url)) { res.writeHead(200, cors); res.end(JSON.stringify({ ok: true, protocol: 99, cliOpened: true })); return; }
    res.writeHead(404, cors); res.end('{}');
  });
  await new Promise((r) => sk.listen(0, '127.0.0.1', r));
  /* A port with nothing behind it: unreachable. */
  const dead = http.createServer(); await new Promise((r) => dead.listen(0, '127.0.0.1', r)); const deadPort = dead.address().port; await new Promise((r) => dead.close(r));
  try {
    const page = await newPage(browser);
    await page.goto('http://127.0.0.1:' + hs.port + '/studio/?link=abcd1234#lt=' + 'k'.repeat(24) + '&la=127.0.0.1:' + sk.address().port + '&ln=skewnonce1234567&lo=onceonceonce', { waitUntil: 'load' });
    await page.waitForSelector('#le-link-notice[data-kind=skew]', { timeout: 30000 });
    h.assert(/different versions/.test(await page.textContent('#le-link-notice')), 'skew banner text');
    const p2 = await newPage(browser);
    const t0 = Date.now();
    await p2.goto('http://127.0.0.1:' + hs.port + '/studio/?link=abcd1234#lt=' + 'q'.repeat(24) + '&la=127.0.0.1:' + deadPort + '&ln=deadnonce1234567&lo=onceonceonce', { waitUntil: 'load' });
    await p2.waitForSelector('#le-link-notice [data-act=open-local]', { timeout: 15000 });
    const href = await p2.getAttribute('#le-link-notice [data-act=open-local]', 'href');
    h.assert(href.indexOf('http://127.0.0.1:' + deadPort + '/studio/?link=abcd1234#lt=') === 0, 'fallback goes to the local studio with the token in the fragment: ' + href.replace(/#.*/, '#…'));
    h.assert(!/lt=/.test(await p2.evaluate(() => location.href)), 'the page address still has no token');
    h.assert(Date.now() - t0 < 15000, 'fallback in time');
    /* A port that accepts but never answers: the link appears after about 3 s. */
    const hang = http.createServer(() => {}); await new Promise((r) => hang.listen(0, '127.0.0.1', r));
    const p3 = await newPage(browser);
    await p3.goto('http://127.0.0.1:' + hs.port + '/studio/?link=abcd5678#lt=' + 'w'.repeat(24) + '&la=127.0.0.1:' + hang.address().port + '&ln=hangnonce1234567&lo=onceonceonce', { waitUntil: 'load' });
    const t1 = Date.now();
    await p3.waitForSelector('#le-link-notice [data-act=open-local]', { timeout: 15000 });
    h.assert(Date.now() - t1 < 8000, 'fallback within about 3 s of a hung server');
    await p3.context().close(); hang.closeAllConnections && hang.closeAllConnections(); hang.close();
    await page.context().close(); await p2.context().close();
  } finally { sk.close(); }
};

cases['framed: the link does not start inside an iframe'] = async ({ browser, h }) => {
  const s = await start('frame');
  const hs = await site();
  try {
    const page = await newPage(browser);
    await page.goto('http://127.0.0.1:' + hs.port + '/', { waitUntil: 'load' });
    await page.evaluate((u) => { const f = document.createElement('iframe'); f.id = 'fr'; f.src = u; f.style.width = '800px'; f.style.height = '600px'; document.body.appendChild(f); }, s.info.url);
    const fr = await until(() => page.frames().find((x) => /\/studio\//.test(x.url())), 15000, 'frame');
    await fr.waitForFunction(() => window.LE && LE.link, null, { timeout: 30000 });
    await sleep(1500);
    h.assert(!(await fr.evaluate(() => LE.link.client)), 'no client in a frame');
    h.assert(page.reqs.every((u) => u.indexOf('/hello') < 0 && u.indexOf('/api/health') < 0), 'no handshake from a frame');
    await page.context().close();
  } finally { await s.stop(); }
};

cases['fragment parser unit rules'] = async ({ h }) => {
  const core = require(path.join(ROOT, 'assets', 'js', 'le-link.js'));
  const ok = core.parseFragment('#lt=' + 'a'.repeat(20) + '&la=127.0.0.1:8765&ln=abcdefgh12&lo=abcdefgh12');
  h.assert(ok.hosted && !ok.bad && ok.la === '127.0.0.1:8765', 'valid');
  for (const la of ['127.0.0.1:80', '127.0.0.1:1023', '127.0.0.1:65536', '127.0.0.1:99999', '127.0.0.1:08765x', 'localhost:8000', '[::1]:8000', '127.0.0.2:8000', 'evil.com:80', '127.0.0.1.evil.com:80', '127.0.0.1:8000/x']) {
    h.assert(core.parseFragment('#lt=' + 'a'.repeat(20) + '&la=' + la + '&ln=abcdefgh12').bad, 'refused ' + la);
  }
  h.assert(core.parseFragment('#lt=' + 'a'.repeat(20) + '&la=127.0.0.1:8765').bad, 'la without ln refused');
  h.assert(!core.parseFragment('#lt=' + 'a'.repeat(20)).hosted, 'local fragment');
};

cases['close the stand-in hosted site'] = async () => { if (hostSite) { await hostSite.close(); hostSite = null; } };
module.exports = cases;

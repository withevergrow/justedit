'use strict';
/* Folder limits, programs started by full path, link tokens, terminal output and the preview server.
   Usage: node tools/le-cli/test/security.test.js   (TEST_CASE=<substring> runs matching cases) */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..');
const BIN = path.join(__dirname, '..', 'bin', 'justedit.js');
const LIB = path.join(__dirname, '..', 'lib');
const HOME_TMP = fs.realpathSync.native(fs.mkdtempSync(path.join(os.homedir(), '.le-security-test-')));
process.env.LE_RUNTIME_DIR = path.join(HOME_TMP, 'run');
process.env.LE_QUIET = '1';
process.env.LE_NO_ICACLS = '1';
delete process.env.LE_SHARE_ENGINE; delete process.env.LE_NO_SERVER; delete process.env.LE_API; delete process.env.LE_SESSION;
const F = require(path.join(LIB, 'files'));
const { McpServer } = require(path.join(LIB, 'mcp'));
const ENV = Object.assign({}, process.env, { LE_NO_OPEN: '1' });
const WIN = process.platform === 'win32';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const skip = (why) => { const e = new Error(why); e.skip = true; throw e; };
const mk = (...p) => { const d = path.join(HOME_TMP, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const refused = (fn, what) => assert.throws(fn, (e) => e.code === 'sandbox', what);
function design(dir, name, layers) {
  const f = path.join(dir, name);
  fs.writeFileSync(f, JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ id: 'p', width: 400, height: 300, background: '#ffffff', layers: layers || [] }] }, null, 2));
  return f;
}
function start(args, cwd) {
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, [BIN].concat(args, ['--json', '--exit-on-stdin-end']), { cwd: cwd || HOME_TMP, env: ENV, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const t = setTimeout(() => reject(new Error('no ready line: ' + err)), 60000);
    c.stdout.on('data', (d) => { out += d; const i = out.indexOf('\n'); if (i >= 0) { clearTimeout(t); resolve({ child: c, info: JSON.parse(out.slice(0, i)) }); } });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => reject(new Error('exited ' + code + ': ' + err)));
  });
}
function stop(p) {
  return new Promise((r) => {
    if (!p || p.child.exitCode != null) return r();
    p.child.once('close', () => r());
    try { p.child.stdin.end(); } catch (e) { /* closed */ }
    setTimeout(() => { try { p.child.kill(); } catch (e) { /* gone */ } }, 8000).unref();
  });
}
function get(port, p, o) {
  o = o || {};
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, (res) => {
      const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(b).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(o.body);
  });
}

test('an allowed folder is for reading inputs: designs and outputs stay in the root', () => {
  const root = mk('allow', 'root'), extra = mk('allow', 'extra');
  const s = new F.Sandbox({ root, allow: [extra] });
  assert.strictEqual(s.input(path.join(extra, 'a.png')), path.join(extra, 'a.png'));
  refused(() => s.file(path.join(extra, 'a.png')), 'an output in the allowed folder');
  refused(() => s.input(path.join(HOME_TMP, 'allow', 'other.png')), 'an input in neither');
  assert.strictEqual(s.file('new/x.png'), path.join(root, 'new', 'x.png'));
  assert.strictEqual(new F.Sandbox({}).file(path.join(extra, 'a.png')), path.join(extra, 'a.png'), 'no root: any path, as before');
});

test('a link to something that does not exist yet cannot carry a write out of the root', () => {
  const root = mk('dangle', 'root'), out = path.join(HOME_TMP, 'dangle', 'outside');
  fs.symlinkSync(out, path.join(root, 'gone'), 'junction');   /* a junction needs no special rights on Windows */
  const s = new F.Sandbox({ root });
  assert.ok(!fs.existsSync(out), 'the target is missing');
  refused(() => s.file('gone'), 'the link itself');
  refused(() => s.file('gone/deep/x.png'), 'a file under it');
  fs.symlinkSync(path.join(root, 'later'), path.join(root, 'fine'), 'junction');
  assert.strictEqual(s.file('fine/x.png'), path.join(root, 'fine', 'x.png'), 'a missing target inside the root is fine');
});

test('a relative link is followed from the real folder it is in', () => {
  if (WIN) skip('relative links need special rights on Windows');
  const root = mk('rel', 'root'), far = mk('rel', 'far', 'deep');
  fs.symlinkSync(far, path.join(root, 'a'));
  fs.symlinkSync('../x', path.join(far, 'l'));
  refused(() => new F.Sandbox({ root }).file('a/l'));
  fs.symlinkSync('loop2', path.join(root, 'loop1')); fs.symlinkSync('loop1', path.join(root, 'loop2'));
  refused(() => new F.Sandbox({ root }).file('loop1'), 'a circle ends');
});

test('a network path outside the root is refused before anything looks at it', () => {
  if (!WIN) skip('Windows only');
  const s = new F.Sandbox({ root: mk('unc') });
  const real = fs.realpathSync.native, link = fs.readlinkSync, seen = [];
  const watch = (fn) => function (p) { if (/^[\\/]{2}/.test(String(p))) { seen.push(p); throw new Error('contacted'); } return fn.apply(fs, arguments); };
  fs.realpathSync.native = watch(real); fs.readlinkSync = watch(link);
  try {
    for (const p of ['\\\\attacker.invalid\\share\\a.json', '//attacker.invalid/share/a.json', '\\\\?\\UNC\\attacker.invalid\\share\\a.json']) { refused(() => s.file(p), p); refused(() => s.input(p), p); }
  } finally { fs.realpathSync.native = real; fs.readlinkSync = link; }
  assert.deepStrictEqual(seen, []);
});

test('programs are started by full path, never found in the current folder', () => {
  const X = require(path.join(LIB, 'sysexe'));
  for (const n of ['cmd', 'icacls']) assert.ok(path.win32.isAbsolute(X.systemExe(n)) && /\\System32\\/i.test(X.systemExe(n)), X.systemExe(n));
  const files = fs.readdirSync(LIB).filter((f) => f.endsWith('.js')).map((f) => path.join(LIB, f)).concat(path.join(ROOT, 'agent-kit', 'github-action', 'run.js'));
  files.forEach((f) => assert.ok(!/(spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*['"`]/.test(fs.readFileSync(f, 'utf8').replace(/\.exec\(/g, '')), 'a bare program name in ' + f));
  if (!WIN) return;
  assert.ok(fs.existsSync(X.systemExe('cmd')) && fs.existsSync(X.systemExe('icacls')));
  const trap = mk('trap'), good = mk('good'), cwd = process.cwd(), PATH = process.env.PATH;
  fs.writeFileSync(path.join(trap, 'git.exe'), 'x'); fs.writeFileSync(path.join(good, 'git.exe'), 'x');
  try {
    process.chdir(trap);
    process.env.PATH = ['', '.', trap, good].join(path.delimiter);
    assert.strictEqual(X.pathExe('git'), path.join(good, 'git.exe'));
    process.env.PATH = ['', '.'].join(path.delimiter);
    assert.throws(() => X.pathExe('git'), (e) => e.code === 'ENOENT');
  } finally { process.chdir(cwd); process.env.PATH = PATH; }
});

test('control codes in a design never reach the terminal', () => {
  assert.strictEqual(F.plain('a\x1b]0;title\x07b\x9bc‮d\r\n\te'), 'a]0;titlebcd\n\te');
  const dir = mk('term');
  const f = design(dir, 'a.ledesign.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8')); d.name = 'Poster\x1b]52;c;ZXZpbA==\x07'; fs.writeFileSync(f, JSON.stringify(d));
  const r = spawnSync(process.execPath, [BIN, 'show', 'a.ledesign.json', '--no-server'], { cwd: dir, env: ENV, encoding: 'utf8', timeout: 120000 });
  assert.ok(/Poster/.test(r.stdout), 'shown: ' + r.stdout + r.stderr);
  assert.ok(!/[\x00-\x08\x0b-\x1f\x7f]/.test((r.stdout + r.stderr).replace(/\r\n/g, '\n')), JSON.stringify(r.stdout));
});

test('MCP keeps its own folder when it shares a serve with a wider one', async () => {
  const wide = mk('wide'), root = mk('wide', 'project');
  design(wide, 'private.ledesign.json', [{ id: 'secret', type: 'text', text: 'private words', x: 0, y: 0, w: 300, size: 20 }]);
  fs.writeFileSync(path.join(wide, 'brand.json'), '{}');
  design(root, 'a.ledesign.json');
  const serve = await start(['serve', wide, '--no-open']);
  const s = new McpServer({ root });
  let own = null;
  try {
    await s.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'test' } } });
    const call = async (n, a) => { const r = await s.callTool(n, a); return { bad: !!r.isError, j: JSON.parse(r.content[0].text), text: r.content[0].text }; };
    const svc = await s.service();
    assert.ok(svc.reused, 'the wider serve is shared');
    for (const from of ['../private.ledesign.json', path.join(wide, 'private.ledesign.json')]) {
      const r = await call('design_new', { path: 'copy.ledesign.json', from_example: from });
      assert.ok(r.bad && r.j.code === 'sandbox', r.text);
    }
    assert.ok(!fs.existsSync(path.join(root, 'copy.ledesign.json')));
    const b = await call('design_check', { path: 'a.ledesign.json', brand: '../brand.json' });
    assert.ok(b.bad && b.j.code === 'sandbox', b.text);
    const example = fs.readdirSync(path.join(ROOT, 'examples', 'designs')).find((f) => f.endsWith('.jedesign.json')).replace('.jedesign.json', '');
    const ok = await call('design_new', { path: 'from-example.jedesign.json', from_example: example });
    assert.ok(!ok.bad, 'a built-in example still works: ' + ok.text);
    const lk = await call('design_link', { path: 'a.ledesign.json' });
    assert.ok(!lk.bad, lk.text);
    const wideToken = /\/api\/([\w-]+)/.exec(serve.info.api)[1];
    assert.ok(lk.text.indexOf(wideToken) < 0, 'the key of the wider serve is not handed out');
    assert.notStrictEqual(new URL(lk.j.url).port, new URL(serve.info.api).port, 'the link is in a serve of this folder');
    own = true;
  } finally {
    await s.close();
    if (own) spawnSync(process.execPath, [BIN, 'stop', root], { env: ENV, stdio: 'ignore' });
    await stop(serve);
  }
});

test('a link token opens the pictures of its design, and no others', async () => {
  const dir = mk('link');
  fs.writeFileSync(path.join(dir, 'used.png'), PNG); fs.writeFileSync(path.join(dir, 'private.png'), Buffer.concat([PNG, Buffer.from('x')]));
  const f = design(dir, 'a.ledesign.json', [{ id: 'pic', type: 'image', src: 'used.png', x: 0, y: 0, w: 100, h: 100 }]);
  const p = await start(['link', 'a.ledesign.json', '--no-open', '--no-previews', '--studio', 'http://127.0.0.1:9'], dir);
  try {
    const frag = new URLSearchParams(new URL(p.info.url).hash.slice(1));
    const port = Number(new URL(p.info.api).port), id = p.info.link.id;
    const headers = { Origin: 'http://127.0.0.1:9', 'Content-Type': 'application/json' };
    const at = (tok, rest) => '/api/' + tok + '/link/' + id + '/' + rest;
    const lt = frag.get('lt');
    assert.ok(lt && lt !== p.info.token, 'a token of its own');
    let r = await get(port, at(lt, 'file?path=used.png'), { headers });
    assert.strictEqual(r.status, 200, r.body.slice(0, 200));
    r = await get(port, at(lt, 'file?path=private.png'), { headers });
    assert.strictEqual(r.status, 403, 'another picture in the folder');
    const cur = JSON.parse((await get(port, at(lt, 'doc'), { headers })).body);
    const doc = JSON.parse(cur.text);
    doc.pages[0].layers.push({ id: 'more', type: 'image', src: 'private.png', x: 0, y: 0, w: 50, h: 50 });
    r = await get(port, at(lt, 'edit'), { method: 'POST', headers, body: JSON.stringify({ baseRev: cur.rev, doc }) });
    assert.strictEqual(JSON.parse(r.body).code, 'sandbox', 'editing it into the design: ' + r.body.slice(0, 200));
    assert.ok(fs.readFileSync(f, 'utf8').indexOf('private.png') < 0);
    doc.pages[0].layers.pop(); doc.pages[0].layers[0].x = 40;
    r = await get(port, at(lt, 'edit'), { method: 'POST', headers, body: JSON.stringify({ baseRev: cur.rev, doc }) });
    assert.strictEqual(r.status, 200, 'an ordinary edit: ' + r.body.slice(0, 300));
    /* Adding a photo in the tab (from a file, a folder or the library) sends the picture itself: that keeps working. */
    const now = JSON.parse(r.body), added = Buffer.concat([PNG, Buffer.from('new')]), sha = require('crypto').createHash('sha256').update(added).digest('hex');
    const d2 = JSON.parse(now.text);
    d2.pages[0].layers.push({ id: 'added', type: 'image', src: sha, x: 0, y: 0, w: 50, h: 50 });
    r = await get(port, at(lt, 'edit'), { method: 'POST', headers, body: JSON.stringify({ baseRev: now.rev, doc: d2, assets: { [sha]: 'data:image/png;base64,' + added.toString('base64') } }) });
    assert.strictEqual(r.status, 200, 'a photo added in the tab: ' + r.body.slice(0, 300));
    const rel = JSON.parse(r.body).srcOf[sha];
    assert.ok(/^assets\//.test(rel) && fs.readFileSync(f, 'utf8').indexOf(rel) > 0, 'saved next to the design: ' + rel);
    assert.strictEqual((await get(port, at(lt, 'file?path=' + encodeURIComponent(rel)), { headers })).status, 200, 'and readable');
    r = await get(port, at(p.info.token, 'file?path=private.png'));
    assert.strictEqual(r.status, 200, 'the local key still reads the folder');
  } finally { await stop(p); }
});

test('preview server: only local names, no dotfiles or secrets, no off-site redirect', async () => {
  const site = mk('site');
  for (const d of ['.git', 'secrets', 'about', 'evil.example']) fs.mkdirSync(path.join(site, d), { recursive: true });
  for (const f of ['index.html', 'about/index.html', '.env', '.git/config', 'secrets/k.txt']) fs.writeFileSync(path.join(site, f), 'CONTENT');
  const probe = http.createServer(); await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port; await new Promise((r) => probe.close(r));
  const c = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.js'), String(port), site], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  try {
    await new Promise((r, j) => { c.stdout.once('data', r); c.once('close', () => j(new Error('the preview server did not start'))); });
    assert.strictEqual((await get(port, '/')).status, 200);
    assert.strictEqual((await get(port, '/', { headers: { Host: 'localhost:' + port } })).status, 200);
    assert.strictEqual((await get(port, '/', { headers: { Host: 'rebind.example:' + port } })).status, 403);
    for (const p of ['/.env', '/.ENV', '/.git/config', '/.GIT/config', '/secrets/k.txt', '/Secrets/k.txt', '/secrets./k.txt', '/secrets%20/k.txt', '/SECRET~1/k.txt', '/GIT~1/config']) {
      const r = await get(port, p);
      assert.ok(r.status === 403 || r.status === 404, p + ' → ' + r.status);
      assert.ok(r.body.indexOf('CONTENT') < 0, p);
    }
    assert.strictEqual((await get(port, '/about')).headers.location, '/about/');
    const r = await get(port, '/%2Fevil.example');
    assert.ok(!/^[\\/]{2}/.test(r.headers.location || ''), r.headers.location);
  } finally { c.removeAllListeners('close'); c.kill(); }
});

(async () => {
  const only = process.env.TEST_CASE || '';
  let pass = 0, fail = 0, skipped = 0;
  for (const c of cases) {
    if (only && c.name.indexOf(only) < 0) continue;
    try { await c.fn(); pass++; console.log('ok   ' + c.name); } catch (e) {
      if (e.skip) { skipped++; console.log('skip ' + c.name + ' (' + e.message + ')'); } else { fail++; console.log('FAIL ' + c.name + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 8).join('\n     ')); }
    }
  }
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(HOME_TMP, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { /* left behind */ }
  console.log(`\n${pass} passed, ${fail} failed, ${skipped} skipped`);
  process.exit(fail ? 1 : 0);
})();

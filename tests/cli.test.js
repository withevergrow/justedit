'use strict';
/* The fast path for agents: tools/le-cli (the `justedit` command). Every case spawns the real command, pointed at
   Playwright's Chromium through LE_BROWSER, in a throwaway folder with its own TMPDIR (so engine profiles can be
   counted). Asserts on files, exit codes, JSON output and rendered pixels. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const BROWSER = () => require('./lib/cli-browser').browserPath();
const cases = {};

function workdir(tag) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'le-cli-' + tag + '-'));
  fs.mkdirSync(path.join(d, 'tmp'));
  return d;
}
function env(dir, extra) { return Object.assign({}, process.env, { LE_BROWSER: BROWSER(), LE_NO_OPEN: '1', LE_RUNTIME_DIR: path.join(dir, 'tmp', 'run') }, require('./lib/procs').tempEnv(path.join(dir, 'tmp')), extra || {}); }
/* run(['apply', …], { cwd, input }) → { code, stdout, stderr, json } */
function run(args, o) {
  o = o || {};
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const c = spawn(o.node || process.execPath, [BIN].concat(args), { cwd: o.cwd, env: env(o.cwd, o.env), stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [], err = [];
    c.stdout.on('data', (d) => out.push(d));
    c.stderr.on('data', (d) => err.push(d));
    const timer = setTimeout(() => { c.kill('SIGKILL'); reject(new Error('justedit ' + args.join(' ') + ' timed out')); }, o.timeout || 80000);
    c.on('close', (code) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(out);
      let json = null;
      try { json = JSON.parse(stdout.toString('utf8')); } catch (e) { /* not JSON */ }
      resolve({ code, stdout: o.binary ? stdout : stdout.toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), json, ms: Date.now() - t0 });
    });
    c.stdin.end(o.input || '');
  });
}
const engineProfiles = (dir) => fs.readdirSync(path.join(dir, 'tmp')).filter((f) => f.startsWith('localeditor-engine-'));
function chromeProcs(dir) { return require('./lib/procs').procsMatching(path.join(dir, 'tmp', 'localeditor-engine-')); }

/* Pixel colour at (x, y) of a PNG, decoded by the test browser. */
async function pixel(browser, png, x, y) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    return await page.evaluate(async ([b64, X, Y]) => {
      const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const bmp = await createImageBitmap(new Blob([u], { type: 'image/png' }));
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
      return Array.from(x.getImageData(X, Y, 1, 1).data);
    }, [png.toString('base64'), x, y]);
  } finally { await ctx.close(); }
}
const near = (a, b, tol) => a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= (tol || 6));

cases['doctor passes with the pre-installed Chromium (pipe and port transports)'] = async ({ h }) => {
  const dir = workdir('doctor');
  const r = await run(['doctor', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'doctor exit code (' + r.stderr + r.stdout.slice(0, 400) + ')');
  h.assert(r.json && r.json.ok, 'doctor ok');
  const names = r.json.checks.map((c) => c.name).join(' | ');
  h.assert(/Renders hello-world/.test(names) && /Network sealed/.test(names), 'doctor checks rendering and the network seal: ' + names);
  h.assert(r.json.checks.every((c) => c.ok), 'every doctor check passes: ' + JSON.stringify(r.json.checks.filter((c) => !c.ok)));
  h.assert(/pipe transport/.test(names), 'default transport is the debugging pipe');
  const p = await run(['doctor', '--json', '--transport', 'port'], { cwd: dir });
  h.assert.equal(p.code, 0, 'doctor over the port transport: ' + p.stdout.slice(0, 300));
  h.assert(/port transport/.test(p.json.checks.map((c) => c.name).join(' ')), 'port transport used');
  h.assert.equal(engineProfiles(dir).length, 0, 'temp profiles removed');
  h.assert.equal(chromeProcs(dir).length, 0, 'no browser left running');
  console.log('       doctor (cold start incl. browser launch and a render): ' + r.ms + ' ms');
};

cases['new → apply (text with fit shrink, shape, photo slot) → update → remove → check → render reflects each change'] = async ({ browser, h }) => {
  const dir = workdir('flow');
  const f = 'post.jedesign.json';
  let r = await run(['new', f, '--size', '1080x1350', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'new: ' + r.stderr);
  h.assert(fs.existsSync(path.join(dir, f)), 'file created');
  const ops = [
    { op: 'page.background', background: '#FFFFFF' },
    { op: 'add', layer: { id: 'title', type: 'text', text: 'A long headline that has to shrink to fit', font: 'Inter', size: 400, color: '#17131F', x: 'center', y: 60, w: '80%', h: 260, fit: 'shrink' } },
    { op: 'add', layer: { id: 'block', type: 'shape', shape: 'rectangle', fill: '#FF0000', x: 100, y: 500, w: 300, h: 300 } },
    { op: 'add', layer: { id: 'hero', type: 'image', slot: true, x: 600, y: 500, w: 400, h: 400 } }
  ];
  r = await run(['apply', f, '-', '--json'], { cwd: dir, input: JSON.stringify(ops) });
  h.assert.equal(r.code, 0, 'apply: ' + r.stdout.slice(0, 500) + r.stderr);
  h.assert(r.json.written && r.json.applied === 4, 'four operations applied and written');
  const doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const L = (id) => doc.pages[0].layers.find((l) => l.id === id);
  h.assert(L('title').size < 400 && L('title').size > 20, 'fit:"shrink" chose a smaller size: ' + L('title').size);
  h.assert.equal(L('title').x, 108, '"x":"center" with "w":"80%" is normalised to pixels');
  h.assert(!('fit' in L('title')), 'the long form has no fit shorthand');
  h.assert(L('hero').slot, 'photo slot kept');
  r = await run(['render', f, '-o', 'a.png', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'render: ' + r.stderr);
  const a = fs.readFileSync(path.join(dir, 'a.png'));
  const info = h.imageInfo(a);
  h.assert(info.type === 'png' && info.w === 1080 && info.h === 1350, 'PNG at the page size: ' + JSON.stringify(info));
  h.assert(near(await pixel(browser, a, 250, 650), [255, 0, 0]), 'the red block is drawn');
  r = await run(['apply', f, JSON.stringify([{ op: 'update', id: 'block', set: { fill: '#0000FF' } }]), '--render', 'b.png', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'update: ' + r.stderr + r.stdout.slice(0, 300));
  h.assert(near(await pixel(browser, fs.readFileSync(path.join(dir, 'b.png')), 250, 650), [0, 0, 255]), 'the update shows in the render');
  r = await run(['apply', f, JSON.stringify([{ op: 'remove', id: 'block' }]), '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'remove');
  r = await run(['render', f, '-o', 'c.png', '--scale', '0.5', '--json'], { cwd: dir });
  const c = fs.readFileSync(path.join(dir, 'c.png'));
  h.assert.equal(h.imageInfo(c).w, 540, '--scale 0.5 halves the size');
  h.assert(near(await pixel(browser, c, 125, 325), [255, 255, 255]), 'the removed block is gone');
  h.assert.equal(engineProfiles(dir).length, 0, 'temp profiles removed after every command');
};

cases['check, show and find; apply reports new problems; bad batches are atomic and name the operation'] = async ({ h }) => {
  const dir = workdir('check');
  const f = 'post.jedesign.json';
  fs.writeFileSync(path.join(dir, f), JSON.stringify({ format: 'justedit-design', version: 1, name: 'C', pages: [{ width: 1080, height: 1350, background: '#ffffff', layers: [
    { id: 'title', type: 'text', text: 'A long headline that has to shrink to fit', font: 'Inter', size: 400, color: '#17131F', x: 'center', y: 60, w: '80%', h: 260, fit: 'shrink' },
    { id: 'hero', type: 'image', slot: true, x: 600, y: 500, w: 400, h: 400 }] }] }));
  let r = await run(['check', f, '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'check passes on a clean design: ' + JSON.stringify(r.json && r.json.problems));
  r = await run(['apply', f, JSON.stringify([{ op: 'add', layer: { id: 'pale', type: 'text', text: 'Pale words that nobody can read at all', color: '#F4F4F4', size: 40, x: 100, y: 1000, w: 800 } }, { op: 'add', layer: { id: 'lost', type: 'shape', shape: 'ellipse', fill: '#000', x: 3000, y: 3000, w: 50, h: 50 } }]), '--json'], { cwd: dir });
  h.assert(r.json.newProblems.some((p) => p.kind === 'low-contrast' && p.layer === 'pale'), 'apply reports the new low-contrast problem');
  r = await run(['check', f, '--json'], { cwd: dir });
  h.assert.equal(r.code, 1, 'check exits 1 with problems');
  const kinds = r.json.problems.map((p) => p.kind + ':' + p.layer);
  h.assert(kinds.includes('low-contrast:pale') && kinds.includes('off-page:lost'), 'problems: ' + kinds.join(', '));
  h.assert(r.json.problems.every((p) => /^\/pages\/0\/layers\/\d+/.test(p.path)), 'problems carry JSON pointers');
  r = await run(['check', f, '--max-warnings', '5', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, '--max-warnings allows them');
  r = await run(['show', f, '--json'], { cwd: dir });
  h.assert(r.json.outline.pages[0].layers.map((l) => l.id).join(',') === 'title,hero,pale,lost', 'show lists layer ids in order');
  r = await run(['find', f, 'headline', '--json'], { cwd: dir });
  h.assert(r.json.matches.length === 1 && r.json.matches[0].id === 'title', 'find by text');
  r = await run(['apply', f, JSON.stringify([{ op: 'update', id: 'nope', set: { x: 1 } }, { op: 'remove', id: 'title' }]), '--json'], { cwd: dir });
  h.assert.equal(r.code, 1, 'a bad batch fails');
  h.assert(r.json.code === 'not-found' && r.json.errors[0].path === '/ops/0/id', 'error names the operation: ' + JSON.stringify(r.json.errors));
  h.assert(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).pages[0].layers.some((l) => l.id === 'title'), 'atomic: nothing applied');
  r = await run(['apply', f, JSON.stringify([{ op: 'update', id: 'title', set: { opacity: 'half' } }]), '--json'], { cwd: dir });
  h.assert(r.code === 1 && r.json.errors.some((e) => /opacity/.test(e.path)), 'validation errors after an operation carry the field path: ' + JSON.stringify(r.json.errors));
};

cases['the file is normalised and byte-stable across two no-op applies; --dry-run writes nothing'] = async ({ h }) => {
  const dir = workdir('stable');
  fs.writeFileSync(path.join(dir, 'd.ledesign.json'), JSON.stringify({ format: 'localeditor-design', version: 1, name: 'S', pages: [{ width: 800, height: 600, background: '#123456', layers: [
    { id: 't', type: 'text', text: 'Hi', x: 'center', y: 'center', w: '50%' }, { id: 's', type: 'shape', shape: 'star', fill: '#E0B354', x: 10, y: 10, w: 100, h: 100 }, { id: 'i', type: 'icon', icon: 'lucide:sun', x: 700, y: 10, w: 64 }
  ] }] }));
  let r = await run(['apply', 'd.ledesign.json', '[]', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'first apply normalises: ' + r.stderr);
  const one = fs.readFileSync(path.join(dir, 'd.ledesign.json'), 'utf8');
  h.assert(/\n {2}"pages": \[\n/.test(one) && /"x": 200/.test(one), 'long form, two-space indent, positions in pixels');
  r = await run(['apply', 'd.ledesign.json', '[]', '--json'], { cwd: dir });
  const two = fs.readFileSync(path.join(dir, 'd.ledesign.json'), 'utf8');
  h.assert.equal(r.json.written, false, 'second no-op apply does not write');
  r = await run(['apply', 'd.ledesign.json', '[]', '--json'], { cwd: dir });
  h.assert.equal(fs.readFileSync(path.join(dir, 'd.ledesign.json'), 'utf8'), one, 'byte-stable');
  h.assert.equal(two, one, 'byte-stable (2)');
  r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'remove', id: 's' }]), '--dry-run', '--json'], { cwd: dir });
  h.assert(r.code === 0 && r.json.dryRun && !r.json.written, 'dry run');
  h.assert.equal(fs.readFileSync(path.join(dir, 'd.ledesign.json'), 'utf8'), one, 'dry run leaves the file alone');
  r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'remove', id: 's' }]), '--if-rev', 'deadbeefdeadbeef', '--json'], { cwd: dir });
  h.assert(r.code === 1 && r.json && r.json.code === 'conflict', '--if-rev with a stale revision is a conflict: ' + r.stdout.slice(0, 300) + r.stderr.slice(0, 300));
};

cases['validate refuses hostile files with JSON-pointer paths'] = async ({ h }) => {
  const dir = workdir('hostile');
  const base = (layers, extra) => JSON.stringify(Object.assign({ format: 'justedit-design', version: 1, name: 'H', pages: [{ width: 500, height: 500, layers }] }, extra || {}));
  fs.writeFileSync(path.join(dir, 'script.jedesign.json'), base([{ id: 't', type: 'text', text: '<script>alert(1)</script>' }]));
  fs.writeFileSync(path.join(dir, 'proto.jedesign.json'), '{"format":"justedit-design","version":1,"pages":[{"layers":[{"id":"a","type":"shape","w":10,"h":10,"__proto__":{"x":1}}]}]}');
  fs.writeFileSync(path.join(dir, 'jsurl.jedesign.json'), base([{ id: 'p', type: 'image', src: 'javascript:alert(1)', x: 0, y: 0, w: 10, h: 10 }]));
  fs.writeFileSync(path.join(dir, 'svg.jedesign.json'), base([{ id: 'v', type: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="5" height="5"/></svg>', x: 0, y: 0, w: 10, h: 10 }]));
  fs.writeFileSync(path.join(dir, 'big.jedesign.json'), base([{ id: 't', type: 'text', text: 'x' }], { name: 'x'.repeat(13 * 1024 * 1024) }));
  fs.writeFileSync(path.join(dir, 'ok.jedesign.json'), base([{ id: 't', type: 'text', text: 'Fine' }]));
  const r = await run(['validate', 'script.jedesign.json', 'proto.jedesign.json', 'jsurl.jedesign.json', 'svg.jedesign.json', 'big.jedesign.json', 'ok.jedesign.json', '--json'], { cwd: dir });
  h.assert.equal(r.code, 1, 'validate exits 1');
  const by = {};
  r.json.files.forEach((f) => { by[f.file] = f; });
  h.assert(!by['script.jedesign.json'].ok && by['script.jedesign.json'].errors[0].path === '/pages/0/layers/0/text', 'script string refused at its path: ' + JSON.stringify(by['script.jedesign.json'].errors));
  h.assert(!by['proto.jedesign.json'].ok && /__proto__/.test(by['proto.jedesign.json'].errors[0].path), 'forbidden key refused: ' + JSON.stringify(by['proto.jedesign.json'].errors));
  h.assert(!by['jsurl.jedesign.json'].ok && /\/src$/.test(by['jsurl.jedesign.json'].errors[0].path), 'javascript: URL refused: ' + JSON.stringify(by['jsurl.jedesign.json'].errors));
  h.assert(!by['svg.jedesign.json'].ok && /svg/.test(by['svg.jedesign.json'].errors[0].path), 'SVG with a handler refused');
  h.assert(!by['big.jedesign.json'].ok && /12 MB/.test(by['big.jedesign.json'].errors[0].message), 'oversize refused: ' + JSON.stringify(by['big.jedesign.json'].errors));
  h.assert(by['ok.jedesign.json'].ok, 'a clean file passes');
  const human = await run(['validate', 'script.jedesign.json'], { cwd: dir });
  h.assert(/\/pages\/0\/layers\/0\/text: /.test(human.stdout), 'human output shows the pointer');
  const ops = await run(['apply', 'ok.jedesign.json', JSON.stringify([{ op: 'update', id: 't', set: { text: '<img src=x onerror=alert(1)>' } }]), '--json'], { cwd: dir });
  h.assert(ops.code === 1 && ops.json.errors.some((e) => /text/.test(e.path)), 'operations cannot smuggle HTML in');
};

cases['convert round trips .ledesign.json ↔ .leproject and embedded ↔ assets-folder images'] = async ({ browser, h }) => {
  const dir = workdir('convert');
  const png = await (async () => {
    const ctx = await browser.newContext(); const pg = await ctx.newPage();
    const u = await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 8; c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#2f9e5b'; x.fillRect(0, 0, 8, 4); return c.toDataURL('image/png'); });
    await ctx.close(); return u;
  })();
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'green.png'), Buffer.from(png.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(dir, 'd.ledesign.json'), JSON.stringify({ format: 'localeditor-design', version: 1, name: 'Conv', pages: [{ id: 'one', width: 400, height: 200, layers: [
    { id: 'pic', type: 'image', src: 'assets/green.png', x: 0, y: 0, w: 400, h: 200 }, { id: 't', type: 'text', text: 'Round trip', x: 20, y: 20, w: 300 }] }] }));
  let r = await run(['convert', 'd.ledesign.json', 'd.leproject', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'to .leproject: ' + r.stderr + r.stdout.slice(0, 300));
  h.assert.equal(fs.readFileSync(path.join(dir, 'd.leproject')).slice(0, 2).toString(), 'PK', 'a zip');
  r = await run(['convert', 'd.leproject', 'back.ledesign.json', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'back to .ledesign.json: ' + r.stderr + r.stdout.slice(0, 300));
  const back = JSON.parse(fs.readFileSync(path.join(dir, 'back.ledesign.json'), 'utf8'));
  h.assert(/^data:image\/png;base64,/.test(back.pages[0].layers[0].src), 'images embedded by default');
  h.assert.equal(back.pages[0].layers[1].text, 'Round trip', 'text survives');
  h.assert.equal(back.pages[0].id, 'one', 'page id survives');
  r = await run(['convert', 'back.ledesign.json', 'out/split.ledesign.json', '--images', 'assets', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'embed → assets folder');
  const split = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'split.ledesign.json'), 'utf8'));
  const rel = split.pages[0].layers[0].src;
  h.assert(/^assets\/[\w.-]+\.png$/.test(rel) && fs.existsSync(path.join(dir, 'out', rel)), 'image written next to the design: ' + rel);
  r = await run(['convert', 'out/split.ledesign.json', 'again.ledesign.json', '--json'], { cwd: dir });
  const again = JSON.parse(fs.readFileSync(path.join(dir, 'again.ledesign.json'), 'utf8'));
  h.assert.equal(again.pages[0].layers[0].src, back.pages[0].layers[0].src, 'assets folder → embedded gives the same bytes');
  r = await run(['render', 'again.ledesign.json', '-o', 'g.png', '--json'], { cwd: dir });
  h.assert(near(await pixel(browser, fs.readFileSync(path.join(dir, 'g.png')), 300, 150), [47, 158, 91], 8), 'the photo renders after the round trip');
};

cases['remote images are reported and never fetched; the URL stays in the file'] = async ({ h }) => {
  const dir = workdir('remote');
  let hits = 0;
  const srv = require('net').createServer((sock) => { hits++; sock.destroy(); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    fs.writeFileSync(path.join(dir, 'r.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, name: 'R', pages: [{ width: 400, height: 400, layers: [
      { id: 'web', type: 'image', src: 'https://images.example.com/beach.jpg', x: 0, y: 0, w: 400, h: 300 },
      { id: 'local', type: 'image', src: 'https://127.0.0.1:' + srv.address().port + '/x.png', x: 0, y: 300, w: 100, h: 100 }] }] }));
    let r = await run(['check', 'r.jedesign.json', '--json'], { cwd: dir });
    h.assert.equal(r.code, 1, 'check flags remote images');
    const remote = r.json.problems.filter((p) => p.kind === 'remote-image');
    h.assert(remote.length === 2 && remote.some((p) => p.layer === 'web' && /images\.example\.com/.test(p.message)), 'both reported with layer and host: ' + JSON.stringify(remote));
    h.assert(r.json.remote.some((x) => x.host === 'images.example.com'), 'hosts listed');
    r = await run(['render', 'r.jedesign.json', '-o', 'r.png', '--json', '--verbose'], { cwd: dir });
    h.assert.equal(r.code, 0, 'renders with empty frames');
    r = await run(['apply', 'r.jedesign.json', '[]', '--json'], { cwd: dir });
    const doc = JSON.parse(fs.readFileSync(path.join(dir, 'r.jedesign.json'), 'utf8'));
    h.assert.equal(doc.pages[0].layers[0].src, 'https://images.example.com/beach.jpg', 'the URL is kept when the file is written back');
    h.assert.equal(hits, 0, 'no connection reached the local "remote" server');
  } finally { srv.close(); }
};

cases['path traversal and symlink escapes are refused; --allow-path permits a folder'] = async ({ browser, h }) => {
  const dir = workdir('sandbox');
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'le-outside-'));
  const ctx = await browser.newContext(); const pg = await ctx.newPage();
  const png = await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 4; c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#ff00ff'; x.fillRect(0, 0, 4, 4); return c.toDataURL('image/png'); });
  await ctx.close();
  fs.writeFileSync(path.join(outside, 'secret.png'), Buffer.from(png.split(',')[1], 'base64'));
  fs.mkdirSync(path.join(dir, 'assets'));
  /* A folder link out to the secret (a junction on Windows, which needs no admin rights; the type is ignored elsewhere). */
  fs.symlinkSync(outside, path.join(dir, 'assets', 'out'), 'junction');
  fs.writeFileSync(path.join(dir, 'up.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ width: 100, height: 100, layers: [{ id: 'p', type: 'image', src: '../secret.png', x: 0, y: 0, w: 100, h: 100 }] }] }));
  fs.writeFileSync(path.join(dir, 'sym.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ width: 100, height: 100, background: '#ffffff', layers: [{ id: 'p', type: 'image', src: 'assets/out/secret.png', x: 0, y: 0, w: 100, h: 100 }] }] }));
  let r = await run(['validate', 'up.jedesign.json', '--json'], { cwd: dir });
  h.assert(r.code === 1 && /\/src$/.test(r.json.files[0].errors[0].path), '".." in an image path is refused: ' + JSON.stringify(r.json.files[0].errors));
  r = await run(['check', 'sym.jedesign.json', '--json'], { cwd: dir });
  h.assert(r.json.problems.some((p) => p.kind === 'refused-path'), 'a symlink out of the folder is refused: ' + JSON.stringify(r.json.problems));
  r = await run(['render', 'sym.jedesign.json', '-o', 's.png'], { cwd: dir });
  const px = await pixel(browser, fs.readFileSync(path.join(dir, 's.png')), 50, 50);
  h.assert(!near(px, [255, 0, 255], 20), 'the outside image was not read');
  r = await run(['render', 'sym.jedesign.json', '-o', 's2.png', '--allow-path', outside], { cwd: dir });
  h.assert(near(await pixel(browser, fs.readFileSync(path.join(dir, 's2.png')), 50, 50), [255, 0, 255], 20), '--allow-path lets it through');
};

cases['make builds a design from a quick maker; catalog lists fonts, icons, shapes, sizes and makers'] = async ({ h }) => {
  const dir = workdir('make');
  let r = await run(['catalog', 'makers', '--json'], { cwd: dir });
  h.assert(r.code === 0 && r.json.items.length >= 6, 'makers listed');
  const m = r.json.items.find((x) => x.inputs.some((i) => i.type === 'text' && i.required)) || r.json.items[0];
  const values = {};
  m.inputs.forEach((i) => { if (i.type === 'text' || i.type === 'longtext') values[i.key] = 'Hello there'; });
  r = await run(['make', m.id, '-o', 'made.jedesign.json', '--values', JSON.stringify(values), '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'make ' + m.id + ': ' + r.stdout.slice(0, 400) + r.stderr);
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'made.jedesign.json'), 'utf8'));
  h.assert(d.pages[0].layers.length > 1, 'the maker made layers');
  r = await run(['catalog', 'fonts', 'serif', '--json'], { cwd: dir });
  h.assert(r.json.items.some((f) => f.family === 'Playfair Display'), 'fonts');
  r = await run(['catalog', 'icons', 'sun', '--json'], { cwd: dir });
  h.assert(r.json.items.some((i) => /^lucide:sun/.test(i.id)), 'icons: ' + JSON.stringify(r.json.items.slice(0, 3)));
  r = await run(['catalog', 'sizes', 'story', '--json'], { cwd: dir });
  h.assert(r.json.items.some((s) => s.height === 1920), 'sizes');
  r = await run(['catalog', 'sizes', 'instagram-portrait'], { cwd: dir });
  h.assert(/^instagram-portrait +1080/.test(r.stdout), 'a preset name finds itself: ' + r.stdout);
  r = await run(['catalog', 'sizes', 'instagram', 'billboard'], { cwd: dir });
  h.assert(/No sizes match "instagram billboard"\. Near ones: instagram-/.test(r.stdout) && /justedit catalog sizes/.test(r.stdout), 'no match: near ones: ' + r.stdout);
  r = await run(['catalog', 'sizes', 'zzqqxx'], { cwd: dir });
  h.assert(r.code === 0 && /No sizes match "zzqqxx"\. See them all/.test(r.stdout), 'no match at all: ' + r.stdout);
  r = await run(['catalog', 'shapes', '--json'], { cwd: dir });
  h.assert(r.json.items.some((s) => s.id === 'star'), 'shapes');
  r = await run(['new', 'story.jedesign.json', '--preset', 'story', '--json'], { cwd: dir });
  h.assert.equal(r.code, 0, 'new with a preset');
  h.assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'story.jedesign.json'), 'utf8')).pages[0].height, 1920, 'preset size');
  r = await run(['new', 'ex.jedesign.json', '--from', 'quote-card', '--json'], { cwd: dir });
  h.assert(r.code === 0 && JSON.parse(fs.readFileSync(path.join(dir, 'ex.jedesign.json'), 'utf8')).pages[0].layers.length > 0, 'new --from an example');
  r = await run(['new', 'ex.jedesign.json', '--json'], { cwd: dir });
  h.assert(r.code === 1 && r.json.code === 'exists', 'new refuses to overwrite');
  r = await run(['bogus'], { cwd: dir });
  h.assert.equal(r.code, 2, 'unknown command is a usage error');
  r = await run(['--help'], { cwd: dir });
  h.assert(r.code === 0 && /apply <file>/.test(r.stdout) && /Docs: https:\/\/justedit\.io\/docs\/AGENT-CLI\.md/.test(r.stdout) && !/tools\/le-cli/.test(r.stdout), 'help, with the docs on the site');
};

cases['local API: token required, foreign Host/Origin refused, apply works, SSE delivers file changes; engine gone after SIGTERM'] = async ({ h }) => {
  const dir = workdir('api');
  fs.writeFileSync(path.join(dir, 'a.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, name: 'A', pages: [{ width: 300, height: 300, layers: [{ id: 's', type: 'shape', fill: '#ff0000', x: 0, y: 0, w: 100, h: 100 }] }] }));
  const c = spawn(process.execPath, [BIN, 'serve', '.', '--json', '--exit-on-stdin-end'], { cwd: dir, env: env(dir), stdio: ['pipe', 'pipe', 'pipe'] });
  let errText = '';
  c.stderr.on('data', (d) => { errText += d; });
  try {
    const info = await new Promise((resolve, reject) => {
      let buf = '';
      const t = setTimeout(() => reject(new Error('serve did not start: ' + errText)), 30000);
      c.stdout.on('data', (d) => { buf += d; const i = buf.indexOf('\n'); if (i >= 0) { clearTimeout(t); resolve(JSON.parse(buf.slice(0, i))); } });
    });
    const port = new URL(info.app).port;
    const req = (p, o) => new Promise((resolve, reject) => {
      o = o || {};
      const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: Object.assign({ Host: '127.0.0.1:' + port }, o.headers || {}) }, (res) => {
        const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => { const body = Buffer.concat(b); let j = null; try { j = JSON.parse(body.toString()); } catch (e) {} resolve({ status: res.statusCode, body, json: j, headers: res.headers }); });
      });
      r.on('error', reject);
      if (o.body) r.end(o.body); else r.end();
    });
    const api = '/api/' + info.token;
    const t0 = Date.now();
    h.assert.equal((await req(api + '/check?file=a.jedesign.json')).status, 200, 'first call starts the engine');
    const coldMs = Date.now() - t0;
    h.assert.equal((await req('/api/wrong-token-wrong-token/state?file=a.jedesign.json')).status, 401, 'wrong token refused');
    h.assert.equal((await req(api + '/state?file=a.jedesign.json', { headers: { Host: 'evil.example:' + port } })).status, 403, 'foreign Host refused (DNS rebinding)');
    h.assert.equal((await req(api + '/state?file=a.jedesign.json', { headers: { Origin: 'https://evil.example' } })).status, 403, 'foreign Origin refused');
    h.assert.equal((await req(api + '/state?file=a.jedesign.json', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403, 'cross-site fetch refused');
    h.assert.equal((await req('/studio/', { headers: { Host: 'localhost:' + port } })).status, 200, 'the app is served for people');
    const st = await req(api + '/state?file=a.jedesign.json');
    h.assert(st.status === 200 && st.json.outline.pages[0].layers[0].id === 's', 'state');
    h.assert.equal((await req(api + '/state?file=../../etc/passwd')).status, 403, 'path traversal through the API refused');
    h.assert.equal((await req(api + '/apply', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status, 422, 'non-JSON body refused');
    const events = [];
    const sseReq = http.request({ host: '127.0.0.1', port, path: api + '/events?file=a.jedesign.json', headers: { Host: '127.0.0.1:' + port } }, (res) => {
      res.on('data', (d) => { String(d).split('\n\n').forEach((blk) => { const m = /event: (\w+)\ndata: (.*)/.exec(blk); if (m) events.push([m[1], JSON.parse(m[2])]); }); });
    });
    sseReq.end();
    await new Promise((r) => setTimeout(r, 400));
    let ap = await req(api + '/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: 'a.jedesign.json', ops: [{ op: 'update', id: 's', set: { x: 50 } }] }) });
    h.assert(ap.status === 200 && ap.json.written, 'apply over HTTP: ' + ap.body.toString().slice(0, 300));
    const t2 = Date.now();
    ap = await req(api + '/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: 'a.jedesign.json', ops: [{ op: 'update', id: 's', set: { x: 60 } }] }) });
    const warm = Date.now() - t2;
    const t3 = Date.now();
    const png = await req(api + '/render?file=a.jedesign.json');
    const renderMs = Date.now() - t3;
    h.assert(png.status === 200 && png.headers['content-type'] === 'image/png' && h.imageInfo(png.body).w === 300, 'render over HTTP');
    for (let i = 0; i < 40 && !events.some((e) => e[0] === 'change'); i++) await new Promise((r) => setTimeout(r, 100));
    h.assert(events.some((e) => e[0] === 'change' && e[1].rev), 'SSE delivered the change: ' + JSON.stringify(events));
    fs.writeFileSync(path.join(dir, 'a.jedesign.json'), '{ broken');
    for (let i = 0; i < 40 && !events.some((e) => e[0] === 'invalid'); i++) await new Promise((r) => setTimeout(r, 100));
    h.assert(events.some((e) => e[0] === 'invalid'), 'SSE reports an invalid file');
    sseReq.destroy();
    console.log('       speed: API first call ' + coldMs + ' ms (engine start + studio + load), warm apply ' + warm + ' ms; render ' + renderMs + ' ms');
    h.assert(engineProfiles(dir).length === 1 && chromeProcs(dir).length > 0, 'engine running while serving: ' + JSON.stringify([engineProfiles(dir), chromeProcs(dir), errText.slice(-300)]));
    /* While it runs, the command line reuses its engine: no second browser, an answer in well under a second. */
    fs.writeFileSync(path.join(dir, 'a.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, name: 'A', pages: [{ width: 300, height: 300, layers: [{ id: 's', type: 'shape', fill: '#ff0000', x: 0, y: 0, w: 100, h: 100 }] }] }));
    const ru = await run(['apply', 'a.jedesign.json', '[{"op":"update","id":"s","set":{"x":70}}]', '--json'], { cwd: dir });
    h.assert(ru.code === 0 && ru.json && ru.json.reused === true && ru.json.written, 'apply reused the running server: ' + ru.stdout.slice(0, 300) + ru.stderr);
    h.assert.equal(ru.json.file, path.join(dir, 'a.jedesign.json'), 'the command line still names the file by its full path');
    h.assert.equal(engineProfiles(dir).length, 1, 'no second engine was started');
    const rr = await run(['render', 'a.jedesign.json', '-o', 'reused.png', '--json'], { cwd: dir });
    h.assert(rr.code === 0 && rr.json.files[0].width === 300 && fs.existsSync(path.join(dir, 'reused.png')), 'render reused the server: ' + rr.stdout.slice(0, 200));
    const rbad = await run(['apply', 'a.jedesign.json', '[{"op":"update","id":"t","set":{"x":1}},{"op":"udpate","id":"s"}]', '--json'], { cwd: dir });
    h.assert(rbad.code === 1 && rbad.json.code && rbad.json.errors.length === 2 && /Did you mean "s"|Use find/.test(rbad.json.errors[0].message) && /Did you mean "update"/.test(rbad.json.errors[1].message), 'errors come back the same way, all of them: ' + rbad.stdout.slice(0, 500));
    const cold = await run(['show', 'a.jedesign.json', '--json', '--no-server'], { cwd: dir });
    h.assert(cold.code === 0 && !cold.json.reused, '--no-server starts its own engine');
    console.log('       speed: apply through the running server ' + ru.ms + ' ms (process start included), render ' + rr.ms + ' ms; --no-server show ' + cold.ms + ' ms');
    /* The browser dies: the next call restarts it cleanly. */
    chromeProcs(dir).forEach((pid) => { try { process.kill(Number(pid), 'SIGKILL'); } catch (e) { /* already gone */ } });
    await new Promise((r) => setTimeout(r, 300));
    fs.writeFileSync(path.join(dir, 'a.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, name: 'A', pages: [{ width: 300, height: 300, layers: [{ id: 's', type: 'shape', fill: '#ff0000', x: 60, y: 0, w: 100, h: 100 }] }] }));
    const again = await req(api + '/state?file=a.jedesign.json');
    h.assert(again.status === 200 && again.json.outline.pages[0].layers[0].x === 60, 'works again after the browser was killed: ' + again.body.toString().slice(0, 200));
    h.assert.equal(engineProfiles(dir).length, 1, 'the dead profile was replaced, not left behind');
  } finally {
    /* SIGTERM on macOS and Linux. On Windows a signal from another process ends it at once with no clean-up, so the
       parent closes stdin instead (--exit-on-stdin-end), which takes the same clean-up path. */
    const closed = new Promise((r) => c.on('close', r));
    if (process.platform === 'win32') c.stdin.end(); else c.kill('SIGTERM');
    await Promise.race([closed, new Promise((r) => setTimeout(r, 15000))]);
    if (c.exitCode == null) { c.kill('SIGKILL'); await closed; }
  }
  for (let i = 0; i < 30 && chromeProcs(dir).length; i++) await new Promise((r) => setTimeout(r, 100));
  h.assert.equal(chromeProcs(dir).length, 0, 'browser processes gone after SIGTERM');
  h.assert.equal(engineProfiles(dir).length, 0, 'temp profile removed after SIGTERM');
  h.assert.equal(fs.existsSync(path.join(dir, 'tmp', 'run')) ? fs.readdirSync(path.join(dir, 'tmp', 'run')).length : 0, 0, 'the server took its address file with it');
};

/* A solid-colour PNG made by the test browser (no image files in the repo for this). */
async function solidPng(browser, color, w, hgt) {
  const ctx = await browser.newContext(); const pg = await ctx.newPage();
  const url = await pg.evaluate(([c, W, H]) => { const k = document.createElement('canvas'); k.width = W; k.height = H; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, W, H); return k.toDataURL('image/png'); }, [color, w || 40, hgt || 40]);
  await ctx.close();
  return Buffer.from(url.split(',')[1], 'base64');
}
const srcOf = (file, id) => { const d = JSON.parse(fs.readFileSync(file, 'utf8')); for (const p of d.pages) for (const l of p.layers) if (l.id === id) return l.src; return undefined; };
/* serve in dir; → { info, req(path, opts), stop() } */
async function startServe(dir, extra) {
  const c = spawn(process.execPath, [BIN, 'serve', '.', '--json', '--exit-on-stdin-end'].concat(extra || []), { cwd: dir, env: env(dir), stdio: ['pipe', 'pipe', 'pipe'] });
  let errText = '';
  c.stderr.on('data', (d) => { errText += d; });
  const info = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('serve did not start: ' + errText)), 30000);
    c.stdout.on('data', (d) => { buf += d; const i = buf.indexOf('\n'); if (i >= 0) { clearTimeout(t); resolve(JSON.parse(buf.slice(0, i))); } });
    c.on('close', (code) => { clearTimeout(t); reject(new Error('serve exited ' + code + ': ' + errText)); });
  });
  const port = new URL(info.app).port;
  const req = (p, o) => new Promise((resolve, reject) => {
    o = o || {};
    const body = o.json ? JSON.stringify(o.json) : o.body;
    const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || (o.json ? 'POST' : 'GET'), headers: Object.assign({ Host: '127.0.0.1:' + port }, o.json ? { 'Content-Type': 'application/json' } : {}, o.headers || {}) }, (res) => {
      const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => { const buf = Buffer.concat(b); let j = null; try { j = JSON.parse(buf.toString()); } catch (e) {} resolve({ status: res.statusCode, body: buf, json: j, headers: res.headers }); });
    });
    r.on('error', reject);
    if (body) r.end(body); else r.end();
  });
  const closed = new Promise((r) => c.on('close', r));
  const stop = async () => { if (c.exitCode != null) return; c.stdin.end(); await Promise.race([closed, new Promise((r) => setTimeout(r, 15000))]); if (c.exitCode == null) { c.kill('SIGKILL'); await closed; } };
  return { info, req, stop, proc: c, closed, api: '/api/' + info.token };
}

cases['relative images survive later applies (cold and through serve), in a subfolder too; a missing one is kept and reported'] = async ({ browser, h }) => {
  const dir = workdir('relimg');
  const red = await solidPng(browser, '#ff0000');
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'red.png'), red);
  fs.mkdirSync(path.join(dir, 'sub', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sub', 'assets', 'red.png'), red);
  /* Cold commands: the friction case (coffee poster) — the photo added once, then a batch that does not name it. */
  let r = await run(['new', 'd.ledesign.json', '--size', '200x200', '--no-server'], { cwd: dir });
  h.assert.equal(r.code, 0, 'new');
  r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'add', layer: { id: 'photo', type: 'image', src: 'assets/red.png', fit: 'cover', x: 0, y: 0, w: 200, h: 200 } }, { op: 'add', layer: { id: 't', type: 'text', text: 'Hi', size: 20, color: '#ffffff', x: 10, y: 10, w: 100, h: 40 } }]), '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0 && r.json.written, 'first apply: ' + r.stdout.slice(0, 300));
  for (let i = 0; i < 2; i++) {
    r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'update', id: 't', set: { x: 20 + i } }]), '--json', '--no-server'], { cwd: dir });
    h.assert(r.code === 0 && !r.json.newProblems.some((p) => p.kind === 'missing-image'), 'a later apply finds the image: ' + JSON.stringify(r.json.newProblems));
    h.assert.equal(srcOf(path.join(dir, 'd.ledesign.json'), 'photo'), 'assets/red.png', 'the relative src is still in the file after apply ' + (i + 2));
  }
  r = await run(['check', 'd.ledesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0 && r.json.problems.length === 0, 'check agrees with apply: ' + JSON.stringify(r.json.problems));
  r = await run(['render', 'd.ledesign.json', '-o', 'd.png', '--no-server'], { cwd: dir });
  h.assert(near(await pixel(browser, fs.readFileSync(path.join(dir, 'd.png')), 150, 150), [255, 0, 0], 12), 'render draws the photo');
  /* A design in a subfolder, named from the parent: its images are relative to its own folder. */
  r = await run(['new', 'sub/s.ledesign.json', '--size', '100x100', '--no-server'], { cwd: dir });
  r = await run(['apply', 'sub/s.ledesign.json', JSON.stringify([{ op: 'add', layer: { id: 'photo', type: 'image', src: 'assets/red.png', x: 0, y: 0, w: 100, h: 100 } }]), '--json', '--no-server'], { cwd: dir });
  r = await run(['apply', 'sub/s.ledesign.json', JSON.stringify([{ op: 'page.background', background: '#000000' }]), '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0 && srcOf(path.join(dir, 'sub', 's.ledesign.json'), 'photo') === 'assets/red.png', 'subfolder design keeps its relative src: ' + r.stdout.slice(0, 300));
  /* A path that does not exist: kept as written, reported as an error-level problem, check fails. */
  r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'add', layer: { id: 'ghost', type: 'image', src: 'assets/none.png', x: 150, y: 150, w: 50, h: 50 } }]), '--json', '--no-server'], { cwd: dir });
  const np = (r.json.newProblems || []).find((p) => p.kind === 'missing-image');
  h.assert(r.code === 0 && np && np.layer === 'ghost' && np.severity === 'error', 'a missing image is reported: ' + r.stdout.slice(0, 400));
  h.assert.equal(srcOf(path.join(dir, 'd.ledesign.json'), 'ghost'), 'assets/none.png', 'an unresolved src is kept, not dropped');
  r = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'update', id: 't', set: { x: 30 } }]), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(srcOf(path.join(dir, 'd.ledesign.json'), 'ghost'), 'assets/none.png', 'and stays through the next apply');
  r = await run(['check', 'd.ledesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 1 && r.json.problems.some((p) => p.kind === 'missing-image' && p.layer === 'ghost'), 'check reports it: ' + JSON.stringify(r.json.problems));
  fs.writeFileSync(path.join(dir, 'assets', 'none.png'), red);
  r = await run(['check', 'd.ledesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0, 'once the file is there the problem is gone: ' + JSON.stringify(r.json.problems));

  /* Through serve (its own token), then the command line reusing it: the same answers, images drawn. */
  r = await run(['serve', '.', '--token', 'short'], { cwd: dir });
  h.assert(r.code === 2 && /--token/.test(r.stderr), 'a token that is too short is refused, not replaced: ' + r.stderr);
  const s = await startServe(dir, ['--token', 'agent-token-0123456789']);
  try {
    h.assert.equal(s.info.token, 'agent-token-0123456789', '--token is used');
    const api = s.api;
    h.assert.equal(s.info.api.replace(/\/$/, '').split('/').pop(), 'agent-token-0123456789', 'the printed API address carries it');
    let a = await s.req(api + '/apply', { json: { file: 'd.ledesign.json', ops: [{ op: 'update', id: 't', set: { x: 40 } }] } });
    h.assert(a.status === 200 && !a.json.newProblems.some((p) => p.kind === 'missing-image'), 'API apply: ' + a.body.toString().slice(0, 300));
    a = await s.req(api + '/apply', { json: { file: 'd.ledesign.json', ops: [{ op: 'update', id: 't', set: { x: 41 } }] } });
    h.assert.equal(srcOf(path.join(dir, 'd.ledesign.json'), 'photo'), 'assets/red.png', 'src kept through API applies');
    const ck = await s.req(api + '/check?file=d.ledesign.json');
    h.assert(ck.status === 200 && ck.json.problems.length === 0, 'API check agrees: ' + JSON.stringify(ck.json.problems));
    const png = await s.req(api + '/render?file=d.ledesign.json');
    h.assert(png.status === 200 && near(await pixel(browser, png.body, 150, 150), [255, 0, 0], 12), 'API render draws the image, not a placeholder');
    a = await s.req(api + '/apply', { json: { file: 'sub/s.ledesign.json', ops: [{ op: 'page.background', background: '#222222' }] } });
    h.assert(a.status === 200 && srcOf(path.join(dir, 'sub', 's.ledesign.json'), 'photo') === 'assets/red.png', 'API: subfolder design keeps its src');
    const cr = await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'update', id: 't', set: { x: 42 } }]), '--json'], { cwd: dir });
    h.assert(cr.code === 0 && cr.json.reused && srcOf(path.join(dir, 'd.ledesign.json'), 'photo') === 'assets/red.png', 'CLI through the server keeps it: ' + cr.stdout.slice(0, 200));
    /* check through the server with a problem: a result (exit 1 and the list), not an error */
    await run(['apply', 'd.ledesign.json', JSON.stringify([{ op: 'add', layer: { id: 'tall', type: 'text', text: 'Too\nmany\nlines', size: 30, color: '#ffffff', x: 10, y: 120, w: 150, h: 30 } }]), '--json'], { cwd: dir });
    const ck2 = await run(['check', 'd.ledesign.json', '--json'], { cwd: dir });
    h.assert(ck2.code === 1 && ck2.json && ck2.json.reused && ck2.json.problems.some((p) => p.kind === 'overflow' && p.layer === 'tall'), 'check through the server lists problems: ' + ck2.stdout.slice(0, 300) + ck2.stderr);
    const ck3 = await run(['check', 'd.ledesign.json'], { cwd: dir });
    h.assert(ck3.code === 1 && /overflow/.test(ck3.stdout) && !/^Error/m.test(ck3.stderr), 'and in plain text: ' + ck3.stdout.slice(0, 200) + ck3.stderr);
    const rr = await run(['render', 'd.ledesign.json', '-o', 'via.png', '--json'], { cwd: dir });
    h.assert.equal(rr.code, 0, 'render through the server exits cleanly (no libuv abort at exit): ' + rr.stderr.slice(0, 200));
    h.assert(rr.json.reused !== false && near(await pixel(browser, fs.readFileSync(path.join(dir, 'via.png')), 150, 150), [255, 0, 0], 12), 'CLI render through the server draws the image');
    /* justedit stop: asks the server for this folder to stop; it goes with its browser and address file. */
    const st = await run(['stop', '--json'], { cwd: dir });
    h.assert(st.code === 0 && st.json.stopped.length === 1 && st.json.stopped[0].how === 'stopped', 'stop: ' + st.stdout + st.stderr);
    await Promise.race([s.closed, new Promise((res) => setTimeout(res, 10000))]);
    h.assert(s.proc.exitCode != null, 'the server process ended');
    const again = await run(['stop', '--json'], { cwd: dir });
    h.assert(again.code === 0 && again.json.stopped.length === 0, 'nothing left to stop');
  } finally { await s.stop(); }
  for (let i = 0; i < 30 && chromeProcs(dir).length; i++) await new Promise((res) => setTimeout(res, 100));
  h.assert.equal(chromeProcs(dir).length, 0, 'no browser left after stop');
  h.assert.equal(fs.existsSync(path.join(dir, 'tmp', 'run')) ? fs.readdirSync(path.join(dir, 'tmp', 'run')).length : 0, 0, 'no address file left after stop');
};

cases['check sees layout problems: text over text, a shape in front of text, text out of its pill, an icon cut by the edge'] = async ({ h }) => {
  const dir = workdir('layout');
  await run(['new', 'l.jedesign.json', '--size', '1080x1350', '--no-server'], { cwd: dir });
  const ops = [
    { op: 'page.background', background: '#0A0A0A' },
    /* nike: the headline's three lines run into the line under it */
    { op: 'add', layer: { id: 'headline', type: 'text', text: 'RUN LIKE\nYOU WEIGH\nNOTHING.', font: 'Anton', size: 150, lineHeight: 0.95, color: '#FFFFFF', x: 60, y: 600, w: 960, h: 440 } },
    { op: 'add', layer: { id: 'sub', type: 'text', text: 'Built for the first mile and the last.', font: 'Inter', weight: 500, size: 28, color: '#CFCFCF', x: 60, y: 900, w: 620, h: 40 } },
    /* coffee: a badge added later, over the prices */
    { op: 'add', layer: { id: 'price', type: 'text', text: '$4.50', font: 'Inter', weight: 600, size: 30, color: '#FFFFFF', align: 'right', x: 420, y: 100, w: 120, h: 40 } },
    { op: 'add', layer: { id: 'badge', type: 'shape', shape: 'burst', fill: '#B4572B', x: 400, y: 60, w: 200, h: 200 } },
    /* startup: a URL wider than its pill */
    { op: 'add', layer: { id: 'url-bg', type: 'shape', shape: 'pill', fill: '#FFFFFF', x: 70, y: 1200, w: 180, h: 54 } },
    { op: 'add', layer: { id: 'url', type: 'text', text: 'plumb.so/launch', font: 'Inter', weight: 600, size: 26, color: '#16120F', x: 70, y: 1212, w: 260, h: 34 } },
    /* an icon half off the right edge */
    { op: 'add', layer: { id: 'arrow', type: 'icon', icon: 'lucide:arrow-right', color: '#FFFFFF', x: 1050, y: 60, w: 60, h: 60 } },
    /* fine: text inside a big enough pill, a see-through shape over text */
    { op: 'add', layer: { id: 'ok-bg', type: 'shape', shape: 'pill', fill: '#C8F31D', x: 600, y: 1200, w: 300, h: 64 } },
    { op: 'add', layer: { id: 'ok', type: 'text', text: 'SHOP', font: 'Inter', weight: 800, size: 24, color: '#0A0A0A', align: 'center', x: 600, y: 1214, w: 300, h: 36 } },
    { op: 'add', layer: { id: 'veil', type: 'shape', shape: 'rectangle', fill: '#FFFFFF', opacity: 0.1, x: 580, y: 1180, w: 340, h: 110 } }
  ];
  let r = await run(['apply', 'l.jedesign.json', JSON.stringify(ops), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(r.code, 0, 'apply: ' + r.stdout.slice(0, 300) + r.stderr);
  r = await run(['check', 'l.jedesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert.equal(r.code, 1, 'check fails on layout problems');
  const by = (kind) => r.json.problems.filter((p) => p.kind === kind);
  const all = JSON.stringify(r.json.problems.map((p) => [p.kind, p.layer, p.other]));
  const ov = by('text-overlap');
  h.assert(ov.length === 1 && ov[0].layer === 'sub' && ov[0].other === 'headline' && ov[0].severity === 'warning', 'text over text, once, on the front layer: ' + all);
  h.assert(ov[0].fix && ov[0].fix.op === 'update' && ov[0].fix.id === 'sub' && ov[0].fix.set.y > 900, 'with a fix that moves it down: ' + JSON.stringify(ov[0].fix));
  const cv = by('covered-text');
  h.assert(cv.length === 1 && cv[0].layer === 'price' && cv[0].other === 'badge', 'the badge in front of the price: ' + all);
  h.assert(cv[0].fix && cv[0].fix.op === 'reorder' && cv[0].fix.id === 'badge' && cv[0].fix.to.below === 'price', 'fix: put it behind the text');
  const os2 = by('text-outside-shape');
  h.assert(os2.length === 1 && os2[0].layer === 'url' && os2[0].other === 'url-bg', 'the URL runs out of its pill (and SHOP does not): ' + all);
  h.assert(os2[0].fix && os2[0].fix.id === 'url-bg' && os2[0].fix.set.w > 180, 'fix widens the pill: ' + JSON.stringify(os2[0].fix));
  const off = by('partly-off-page');
  h.assert(off.length === 1 && off[0].layer === 'arrow' && off[0].fix.set.x <= 1020, 'the icon cut by the edge: ' + all);
  h.assert(!r.json.problems.some((p) => p.layer === 'ok' || p.layer === 'veil' || p.layer === 'ok-bg'), 'no false alarms on the parts that are fine: ' + all);
  /* Applying the fixes clears them. */
  const fixes = r.json.problems.filter((p) => p.fix && /^(text-overlap|covered-text|text-outside-shape|partly-off-page)$/.test(p.kind)).map((p) => p.fix);
  r = await run(['apply', 'l.jedesign.json', JSON.stringify(fixes), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(r.code, 0, 'the fixes apply: ' + r.stdout.slice(0, 300));
  r = await run(['check', 'l.jedesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(!r.json.problems.some((p) => /^(text-overlap|covered-text|text-outside-shape|partly-off-page)$/.test(p.kind)), 'and the layout problems are gone: ' + JSON.stringify(r.json.problems));
};

cases['options are checked; make --render; qrinvite shapes; both gradient spellings; Windows paths; stock photos'] = async ({ browser, h }) => {
  const dir = workdir('opts');
  let r = await run(['make', 'qrinvite', '-o', 'q.jedesign.json', '--rendr', 'q.png'], { cwd: dir });
  h.assert(r.code === 2 && /--rendr/.test(r.stderr) && /Did you mean --render/.test(r.stderr), 'an unknown option is refused with a suggestion: ' + r.stderr);
  r = await run(['check', 'x.jedesign.json', '--full'], { cwd: dir });
  h.assert(r.code === 2 && /check/.test(r.stderr), 'an option of another command is refused: ' + r.stderr);
  r = await run(['make', 'qrinvite', '-o', 'q.jedesign.json', '--render', 'q.png', '--json', '--values', JSON.stringify({ names: 'Asha & Rohan', link: 'https://example.com/rsvp', linkKind: 'rsvp' })], { cwd: dir });
  h.assert(r.code === 0 && r.json.rendered && fs.existsSync(path.join(dir, 'q.png')) && h.imageInfo(fs.readFileSync(path.join(dir, 'q.png'))).w > 500, 'make --render draws the design: ' + r.stdout.slice(0, 300) + r.stderr);
  h.assert(!r.json.problems.some((p) => p.kind === 'unknown-shape'), 'qrinvite makes no unknown shape: ' + JSON.stringify(r.json.problems));
  const q = fs.readFileSync(path.join(dir, 'q.jedesign.json'), 'utf8');
  h.assert(/"rounded-rectangle"/.test(q) && !/"rounded-rect"/.test(q), 'its code tile is a rounded-rectangle');
  /* Gradients: { type: "linear" } and { type: "gradient", kind } both work for shapes and page backgrounds. */
  await run(['new', 'g.jedesign.json', '--size', '200x200', '--no-server'], { cwd: dir });
  r = await run(['apply', 'g.jedesign.json', JSON.stringify([
    { op: 'page.background', background: { type: 'linear', colors: ['#ff0000', '#0000ff'], angle: 0 } },
    { op: 'add', layer: { id: 'a', type: 'shape', fill: { type: 'gradient', kind: 'linear', colors: ['#00ff00', '#00ff00'] }, x: 0, y: 0, w: 100, h: 100 } },
    { op: 'add', layer: { id: 'b', type: 'shape', fill: { type: 'gradient', kind: 'radial', colors: ['#ffffff', '#000000'] }, x: 100, y: 100, w: 100, h: 100 } }
  ]), '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0, 'both spellings accepted: ' + r.stdout.slice(0, 300));
  const g = JSON.parse(fs.readFileSync(path.join(dir, 'g.jedesign.json'), 'utf8')).pages[0];
  h.assert(g.background.type === 'gradient' && !g.background.kind, 'background written as gradient (linear): ' + JSON.stringify(g.background));
  h.assert(g.layers[0].fill.type === 'linear' && g.layers[1].fill.type === 'radial' && !g.layers[0].fill.kind, 'fills written as linear / radial: ' + JSON.stringify(g.layers.map((l) => l.fill)));
  await run(['render', 'g.jedesign.json', '-o', 'g.png', '--no-server'], { cwd: dir });
  const gp = fs.readFileSync(path.join(dir, 'g.png'));
  h.assert(near(await pixel(browser, gp, 50, 50), [0, 255, 0], 10) && near(await pixel(browser, gp, 195, 20), [0, 0, 255], 60), 'drawn as gradients');
  /* Windows spellings of a path (Git Bash, Cygwin, WSL) */
  const { normPath } = require('../tools/le-cli/lib/files');
  h.assert.equal(normPath('/c/Users/x/assets', 'win32'), 'C:\\Users\\x\\assets', '/c/… on Windows');
  h.assert.equal(normPath('/cygdrive/d/a/b', 'win32'), 'D:\\a\\b', '/cygdrive/d/…');
  h.assert.equal(normPath('/mnt/c/a', 'win32'), 'C:\\a', '/mnt/c/…');
  h.assert.equal(normPath('C:\\a\\b', 'win32'), 'C:\\a\\b', 'C:\\ unchanged');
  h.assert.equal(normPath('assets/x.png', 'win32'), 'assets/x.png', 'relative unchanged');
  h.assert.equal(normPath('/c/Users', 'linux'), '/c/Users', 'other systems unchanged');
  if (process.platform === 'win32') {
    const msys = '/' + dir[0].toLowerCase() + dir.slice(2).replace(/\\/g, '/');
    r = await run(['new', msys + '/w.jedesign.json', '--no-server', '--json'], { cwd: dir });
    h.assert(r.code === 0 && fs.existsSync(path.join(dir, 'w.jedesign.json')), 'a /c/… design path works: ' + r.stdout.slice(0, 200) + r.stderr);
  }
  /* Stock photos: offline search, "stock:<id>" in an operation becomes a copy next to the design. */
  r = await run(['catalog', 'photos', 'coffee', '--json'], { cwd: dir });
  h.assert(r.code === 0 && r.json.items.length > 0 && r.json.items.every((i) => i.id && i.width && i.height && /^stock:/.test(i.ref) && /^assets\/stock\//.test(i.src)), 'catalog photos: ' + r.stdout.slice(0, 300));
  const id = r.json.items[0].id;
  r = await run(['catalog', 'photos', 'portrait', '--json', '--limit', '3'], { cwd: dir });
  h.assert(r.json.items.length === 3 && r.json.items.every((i) => i.orientation === 'portrait'), 'shape filter');
  await run(['new', 'p.jedesign.json', '--size', '200x200', '--no-server'], { cwd: dir });
  r = await run(['apply', 'p.jedesign.json', JSON.stringify([{ op: 'add', layer: { id: 'ph', type: 'image', src: 'stock:' + id, fit: 'cover', x: 0, y: 0, w: 200, h: 200 } }]), '--json', '--no-server', '--dry-run'], { cwd: dir });
  h.assert(r.code === 0 && !fs.existsSync(path.join(dir, 'assets')), 'a dry run copies nothing: ' + r.stdout.slice(0, 300));
  r = await run(['apply', 'p.jedesign.json', JSON.stringify([{ op: 'add', layer: { id: 'ph', type: 'image', src: 'stock:' + id, fit: 'cover', x: 0, y: 0, w: 200, h: 200 } }]), '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0 && !r.json.newProblems.some((p) => p.kind === 'missing-image'), 'stock photo applied: ' + r.stdout.slice(0, 300));
  h.assert(srcOf(path.join(dir, 'p.jedesign.json'), 'ph') === 'assets/stock/' + id + '.webp' && fs.existsSync(path.join(dir, 'assets', 'stock', id + '.webp')), 'the file holds the relative copy');
  r = await run(['apply', 'p.jedesign.json', '[{"op":"update","id":"ph","set":{"x":1}}]', '--json', '--no-server'], { cwd: dir });
  h.assert(srcOf(path.join(dir, 'p.jedesign.json'), 'ph') === 'assets/stock/' + id + '.webp', 'and keeps it');
  r = await run(['apply', 'p.jedesign.json', '[{"op":"add","layer":{"id":"x","type":"image","src":"stock:no-such-photo","x":0,"y":0,"w":10,"h":10}}]', '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 1 && r.json.code === 'not-found' && /catalog photos/.test(r.json.message), 'an unknown stock photo is refused with a pointer: ' + r.stdout.slice(0, 300));
  r = await run(['catalog', 'photos', id, '--use', 'other/o.jedesign.json', '--json'], { cwd: dir });
  h.assert(r.code === 0 && r.json.src === 'assets/stock/' + id + '.webp' && fs.existsSync(path.join(dir, 'other', 'assets', 'stock', id + '.webp')), '--use copies one next to a design: ' + r.stdout.slice(0, 300));
};

/* Every link annotation of a PDF, read back with the site's pdf-lib: [{ w, h, annots: [{ rect, uri, destPage }] }]. */
async function pdfAnnots(browser, buf) {
  const ctx = await browser.newContext();
  try {
    const page = await ctx.newPage();
    await page.addScriptTag({ path: path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js') });
    return await page.evaluate(async (b64) => {
      const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const PL = window.PDFLib, N = (n) => PL.PDFName.of(n);
      const doc = await PL.PDFDocument.load(u);
      const pages = doc.getPages();
      return pages.map((pg) => {
        const arr = pg.node.Annots(), out = [];
        for (let i = 0; arr && i < arr.size(); i++) {
          const d = arr.lookup(i, PL.PDFDict), A = d.lookupMaybe(N('A'), PL.PDFDict), dest = d.lookupMaybe(N('Dest'), PL.PDFArray);
          out.push({ rect: d.lookup(N('Rect'), PL.PDFArray).asArray().map((n) => n.asNumber()), uri: A ? A.lookup(N('URI')).decodeText() : null, destPage: dest ? pages.findIndex((p) => String(p.ref) === String(dest.get(0))) : -1 });
        }
        return { w: pg.getWidth(), h: pg.getHeight(), annots: out };
      });
    }, buf.toString('base64'));
  } finally { await ctx.close(); }
}

cases['render --format pdf: every page by default, a clickable area for each element link (web and #page); a picture is page 0'] = async ({ browser, h }) => {
  const dir = workdir('pdflinks');
  const doc = { format: 'justedit-design', version: 1, name: 'Links', pages: [
    { id: 'cover', width: 1000, height: 1000, background: '#ffffff', layers: [
      { id: 'site', type: 'text', text: 'Visit us', size: 40, color: '#111111', x: 100, y: 100, w: 300, h: 60, link: { url: 'https://example.com/tickets' } },
      { id: 'next', type: 'shape', shape: 'pill', fill: '#ffcc00', x: 100, y: 800, w: 400, h: 100, link: { url: '#page-programme' } }
    ] },
    { id: 'programme', width: 1000, height: 1000, background: '#ffffff', layers: [
      { id: 'back', type: 'text', text: 'Back', size: 30, color: '#111111', x: 50, y: 50, w: 200, h: 50, link: { url: '#page-cover' } },
      { id: 'mail', type: 'text', text: 'Write to us', size: 30, color: '#111111', x: 50, y: 900, w: 300, h: 50, link: { url: 'mailto:hi@example.com' } }
    ] }
  ] };
  fs.writeFileSync(path.join(dir, 'd.jedesign.json'), JSON.stringify(doc));
  const r = await run(['render', 'd.jedesign.json', '-o', 'd.pdf', '--json', '--no-server'], { cwd: dir });
  h.assert(r.code === 0 && r.json.files.length === 1, 'one PDF: ' + r.stdout + r.stderr);
  const pdf = await pdfAnnots(browser, fs.readFileSync(path.join(dir, 'd.pdf')));
  h.assert.equal(pdf.length, 2, 'both pages are in the PDF without --page');
  const web = pdf[0].annots.find((a) => a.uri === 'https://example.com/tickets');
  h.assert(web, 'page 1 has the web link: ' + JSON.stringify(pdf[0].annots));
  const k = pdf[0].w / 1000;
  h.assert(Math.abs(web.rect[0] - 100 * k) < 2 && Math.abs(web.rect[3] - (1000 - 100) * k) < 2, 'over the layer, y flipped: ' + JSON.stringify(web.rect));
  h.assert(pdf[0].annots.some((a) => a.destPage === 1), 'page 1 jumps to page 2');
  h.assert(pdf[1].annots.some((a) => a.destPage === 0) && pdf[1].annots.some((a) => a.uri === 'mailto:hi@example.com'), 'page 2 jumps back and has the mail link: ' + JSON.stringify(pdf[1].annots));
  /* One page asked for: that page only, and its #page link has nowhere to go. */
  const one = await run(['render', 'd.jedesign.json', '--page', 'programme', '-o', 'p2.pdf', '--json', '--no-server'], { cwd: dir });
  h.assert.equal(one.code, 0, 'render --page');
  const p2 = await pdfAnnots(browser, fs.readFileSync(path.join(dir, 'p2.pdf')));
  h.assert(p2.length === 1 && p2[0].annots.length === 1 && p2[0].annots[0].uri === 'mailto:hi@example.com', 'one page, only the mail link: ' + JSON.stringify(p2));
  /* A picture without --page is page 0. */
  const png = await run(['render', 'd.jedesign.json', '-o', 'd.png', '--json', '--no-server'], { cwd: dir });
  h.assert(png.code === 0 && png.json.files.length === 1 && fs.existsSync(path.join(dir, 'd.png')) && !fs.existsSync(path.join(dir, 'd-1.png')), 'PNG: page 0 only');
};

cases['apply and check: "rect" with radius rounds, ignored keys warn with the key meant, a fitted text height follows new text'] = async ({ browser, h }) => {
  const dir = workdir('keys');
  await run(['new', 'k.jedesign.json', '--size', '800x600', '--no-server'], { cwd: dir });
  const ops = [
    { op: 'add', layer: { id: 'r', type: 'shape', shape: 'rect', radius: 40, fill: '#ff0000', x: 10, y: 10, w: 200, h: 100 } },
    { op: 'add', layer: { id: 'e', type: 'shape', shape: 'ellipse', radius: 30, fill: '#00ff00', x: 300, y: 10, w: 100, h: 100 } },
    { op: 'add', layer: { id: 't', type: 'text', text: 'Hello', font: 'Inter', size: 40, color: '#111111', x: 10, y: 200, w: 400, fontSize: 80 } },
    { op: 'add', layer: { id: 'fixed', type: 'text', text: 'Box', font: 'Inter', size: 30, color: '#111111', x: 450, y: 200, w: 300, h: 300 } }
  ];
  const a = await run(['apply', 'k.jedesign.json', JSON.stringify(ops), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(a.code, 0, 'applied: ' + a.stdout + a.stderr);
  const w = a.json.warnings || [];
  h.assert(w.some((x) => x.kind === 'unknown-key' && /fontSize/.test(x.message) && /Did you mean "size"/.test(x.message)), 'fontSize → did you mean "size": ' + JSON.stringify(w));
  h.assert(w.some((x) => x.layer === 'e' && /radius/.test(x.message) && /rounded-rectangle/.test(x.message)), 'radius on an ellipse is reported: ' + JSON.stringify(w));
  h.assert(!(a.json.newProblems || []).some((x) => x.kind === 'unknown-key'), 'told once, as warnings, not again as new problems');
  let d = JSON.parse(fs.readFileSync(path.join(dir, 'k.jedesign.json'), 'utf8'));
  const L = (id) => d.pages[0].layers.find((l) => l.id === id);
  h.assert(L('r').shape === 'rounded-rectangle' && L('r').radius === 40, 'rect + radius is a rounded rectangle: ' + JSON.stringify(L('r')));
  h.assert(L('e').radius == null, 'the ignored radius is not kept');
  const ren = await run(['render', 'k.jedesign.json', '-o', 'k.png', '--no-server'], { cwd: dir });
  h.assert.equal(ren.code, 0, 'rendered');
  const png = fs.readFileSync(path.join(dir, 'k.png'));
  h.assert(near(await pixel(browser, png, 12, 12), [255, 255, 255]) && near(await pixel(browser, png, 110, 60), [255, 0, 0]), 'the corner is round');
  /* check on a hand-written file: an ignored key is a warning, with the key meant */
  d.pages[0].layers.push({ id: 'typo', type: 'shape', shape: 'rectangle', colour: '#00ff00', x: 10, y: 450, w: 50, h: 50 });
  fs.writeFileSync(path.join(dir, 'k.jedesign.json'), JSON.stringify(d));
  const ck = await run(['check', 'k.jedesign.json', '--json', '--no-server'], { cwd: dir });
  const uk = (ck.json && ck.json.problems || []).find((p) => p.kind === 'unknown-key');
  h.assert(ck.code === 1 && uk && uk.layer === 'typo' && /Did you mean "fill"/.test(uk.message) && uk.severity === 'warning', 'check names the ignored key: ' + ck.stdout.slice(0, 400));
  await run(['apply', 'k.jedesign.json', '[]', '--no-server'], { cwd: dir });   /* the normalised file drops it */
  /* A text box whose height was fitted to its text is fitted again when the text or width changes; a set height stays. */
  d = JSON.parse(fs.readFileSync(path.join(dir, 'k.jedesign.json'), 'utf8'));
  const h0 = L('t').h;
  const up = await run(['apply', 'k.jedesign.json', JSON.stringify([{ op: 'update', id: 't', set: { text: 'Hello there, this is a much longer line that wraps', w: 200 } }, { op: 'update', id: 'fixed', set: { text: 'Box two' } }]), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(up.code, 0, 'updated: ' + up.stderr);
  d = JSON.parse(fs.readFileSync(path.join(dir, 'k.jedesign.json'), 'utf8'));
  h.assert(L('t').h > h0 * 2 && !(up.json.newProblems || []).some((p) => p.kind === 'overflow' && p.layer === 't'), 'the fitted height grew with the text: ' + h0 + ' → ' + L('t').h);
  h.assert.equal(L('fixed').h, 300, 'a height that was set by hand stays');
  /* An overflow says how to fit the box */
  const ov = await run(['apply', 'k.jedesign.json', JSON.stringify([{ op: 'update', id: 'fixed', set: { text: 'Many\nlines\nof\ntext\nhere\nnow\nand\nmore', h: 60 } }]), '--json', '--no-server'], { cwd: dir });
  const o = (ov.json.newProblems || []).find((p) => p.kind === 'overflow' && p.layer === 'fixed');
  h.assert(o && /"h": "auto"/.test(o.message), 'the overflow message suggests "h": "auto": ' + JSON.stringify(ov.json.newProblems));
};

cases['check: text across a picture edge and text touching a picture are warnings with fixes; a faded edge and text on a photo pass'] = async ({ browser, h }) => {
  const dir = workdir('edges');
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'dark.png'), await solidPng(browser, '#141838', 80, 40));
  const doc = { format: 'justedit-design', version: 1, name: 'Edges', pages: [{ width: 1000, height: 1000, background: '#ffffff', layers: [
    { id: 'photo', type: 'image', src: 'assets/dark.png', x: 0, y: 0, w: 1000, h: 500 },
    { id: 'cross', type: 'text', text: 'Crossing', font: 'Inter', size: 80, color: '#111111', x: 60, y: 440, w: 600, h: 110 },
    { id: 'inside', type: 'text', text: 'On the photo', font: 'Inter', size: 60, color: '#ffffff', x: 60, y: 100, w: 600, h: 90 },
    { id: 'photo2', type: 'image', src: 'assets/dark.png', x: 600, y: 600, w: 300, h: 300 },
    { id: 'touch', type: 'text', text: 'Touching', font: 'Inter', size: 40, color: '#111111', x: 600, y: 902, w: 300, h: 60 }
  ] }] };
  fs.writeFileSync(path.join(dir, 'e.jedesign.json'), JSON.stringify(doc));
  const ck = await run(['check', 'e.jedesign.json', '--json', '--no-server'], { cwd: dir });
  const P = (ck.json && ck.json.problems) || [];
  const edge = P.find((p) => p.kind === 'text-over-edge');
  h.assert(edge && edge.layer === 'cross' && edge.other === 'photo' && edge.severity === 'warning' && edge.fix && edge.fix.set.y >= 500, 'text across the picture edge: ' + JSON.stringify(P));
  const touch = P.find((p) => p.kind === 'text-touches-image');
  h.assert(touch && touch.layer === 'touch' && touch.other === 'photo2' && touch.fix.set.y > 902, 'text touching a picture: ' + JSON.stringify(P));
  h.assert(!P.some((p) => p.layer === 'inside'), 'text on the photo is a choice, not a problem');
  /* The fixes clear them */
  const fixed = await run(['apply', 'e.jedesign.json', JSON.stringify([edge.fix, touch.fix]), '--json', '--no-server'], { cwd: dir });
  h.assert.equal(fixed.code, 0, 'fixes apply');
  const ck2 = await run(['check', 'e.jedesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(!ck2.json.problems.some((p) => /text-over-edge|text-touches-image/.test(p.kind)), 'clear after the fixes: ' + JSON.stringify(ck2.json.problems));
  /* A fade that carries the photo into the page colour: white text across the edge reads on both sides. */
  const faded = { format: 'justedit-design', version: 1, name: 'Faded', pages: [{ width: 1000, height: 1000, background: '#141838', layers: [
    { id: 'photo', type: 'image', src: 'assets/dark.png', x: 0, y: 0, w: 1000, h: 500 },
    { id: 'fade', type: 'shape', shape: 'rectangle', fill: { type: 'linear', colors: ['#14183800', '#141838'], angle: 90 }, x: 0, y: 300, w: 1000, h: 200 },
    { id: 'title', type: 'text', text: 'Sunset', font: 'Inter', size: 120, color: '#ffffff', x: 60, y: 420, w: 800, h: 160 }
  ] }] };
  fs.writeFileSync(path.join(dir, 'f.jedesign.json'), JSON.stringify(faded));
  const ck3 = await run(['check', 'f.jedesign.json', '--json', '--no-server'], { cwd: dir });
  h.assert(ck3.code === 0 && !ck3.json.problems.length, 'a faded edge passes: ' + ck3.stdout.slice(0, 400));
};

cases['stop <file> stops only the server that owns it; serve and link print no token unless --show-token'] = async ({ h }) => {
  const dir = workdir('stopfile');
  for (const n of ['a', 'b']) await run(['new', n + '.jedesign.json', '--no-server'], { cwd: dir });
  const TOKEN = 'show-me-not-0123456789';
  /* serve (plain output): the token stays out of the log; the address with … and where the run file is */
  const sv = spawn(process.execPath, [BIN, 'serve', '.', '--token', TOKEN, '--exit-on-stdin-end'], { cwd: dir, env: env(dir), stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  sv.stdout.on('data', (d) => { out += d; });
  const svClosed = new Promise((r) => sv.on('close', r));
  const lk = spawn(process.execPath, [BIN, 'link', 'a.jedesign.json', '--no-open', '--exit-on-stdin-end'], { cwd: dir, env: env(dir), stdio: ['pipe', 'pipe', 'pipe'] });
  let lout = '';
  lk.stdout.on('data', (d) => { lout += d; });
  const lkClosed = new Promise((r) => lk.on('close', r));
  try {
    for (let i = 0; i < 300 && !(/Stop with/.test(out) && /Stop with/.test(lout)); i++) await new Promise((r) => setTimeout(r, 100));
    h.assert(/Stop with/.test(out) && /Stop with/.test(lout), 'both started: ' + out + lout);
    h.assert(!out.includes(TOKEN) && /api\/…\//.test(out) && /--show-token/.test(out), 'serve does not print the token: ' + out);
    const tokL = /api\/([\w-]{16,64})/.exec(lout);
    h.assert(!tokL && /justedit stop a\.jedesign\.json/.test(lout), 'link does not print its token either and names its stop: ' + lout);
    /* stop b.jedesign.json: no link owns b, so the serve for the folder; the link for a keeps running */
    let st = await run(['stop', 'a.jedesign.json', '--json'], { cwd: dir });
    h.assert(st.code === 0 && st.json.stopped.length === 1 && st.json.stopped[0].kind === 'link', 'stop a: only its link: ' + st.stdout + st.stderr);
    await Promise.race([lkClosed, new Promise((r) => setTimeout(r, 10000))]);
    h.assert(lk.exitCode != null && sv.exitCode == null, 'the link stopped, the serve still runs');
    st = await run(['stop', 'b.jedesign.json', '--json'], { cwd: dir });
    h.assert(st.code === 0 && st.json.stopped.length === 1 && st.json.stopped[0].kind === 'serve', 'stop b: the serve for its folder: ' + st.stdout + st.stderr);
    await Promise.race([svClosed, new Promise((r) => setTimeout(r, 10000))]);
    h.assert(sv.exitCode != null, 'the serve stopped');
  } finally {
    if (sv.exitCode == null) { sv.stdin.end(); await Promise.race([svClosed, new Promise((r) => setTimeout(r, 10000))]); }
    if (lk.exitCode == null) { lk.stdin.end(); await Promise.race([lkClosed, new Promise((r) => setTimeout(r, 10000))]); }
  }
  /* --show-token prints it */
  const s2 = spawn(process.execPath, [BIN, 'serve', '.', '--token', TOKEN, '--show-token', '--exit-on-stdin-end'], { cwd: dir, env: env(dir), stdio: ['pipe', 'pipe', 'pipe'] });
  let out2 = '';
  s2.stdout.on('data', (d) => { out2 += d; });
  const s2Closed = new Promise((r) => s2.on('close', r));
  try {
    for (let i = 0; i < 300 && !/Stop with/.test(out2); i++) await new Promise((r) => setTimeout(r, 100));
    h.assert(out2.includes('/api/' + TOKEN + '/'), '--show-token prints the address with the token: ' + out2);
  } finally { s2.stdin.end(); await Promise.race([s2Closed, new Promise((r) => setTimeout(r, 10000))]); }
};

cases['speed: cold apply, warm render through one engine (reported, not asserted)'] = async ({ h }) => {
  const dir = workdir('speed');
  await run(['new', 'p.jedesign.json'], { cwd: dir });
  const a = await run(['apply', 'p.jedesign.json', JSON.stringify([{ op: 'add', layer: { id: 't', type: 'text', text: 'Speed', size: 120, x: 'center', y: 'center' } }]), '--json'], { cwd: dir });
  const r = await run(['render', 'p.jedesign.json', '-o', 'p.png', '--json'], { cwd: dir });
  h.assert(a.code === 0 && r.code === 0, 'ran');
  console.log('       speed: cold CLI apply ' + a.ms + ' ms (in-engine ' + a.json.ms + ' ms); cold CLI render ' + r.ms + ' ms (in-engine ' + r.json.ms + ' ms)');
};

cases['pdf: merge, compress, split, fill, sign, protect / unlock (password never on the command line); bulk makes one design per CSV row; page.sizes'] = async ({ h }) => {
  const dir = workdir('pdf');
  const S = path.join(ROOT, 'assets', 'samples', 'pdf');
  ['invoice.pdf', 'offer-letter.pdf', 'tenancy-agreement.pdf'].forEach((f) => fs.copyFileSync(path.join(S, f), path.join(dir, f)));
  fs.copyFileSync(path.join(ROOT, 'tests', 'fixtures', 'pdf-bulk', 'form-template.pdf'), path.join(dir, 'form.pdf'));
  const ok = async (args, extra) => { const r = await run(args.concat('--json'), Object.assign({ cwd: dir }, extra || {})); h.assert(r.code === 0 && r.json && r.json.ok, args.join(' ') + ': ' + r.stdout + r.stderr); return r.json; };
  let r = await ok(['pdf', 'merge', 'invoice.pdf', 'offer-letter.pdf', 'tenancy-agreement.pdf', '-o', 'all.pdf']);
  h.assert.equal(r.files[0].pages, 4, 'merged pages');
  r = await ok(['pdf', 'compress', 'all.pdf', '--preset', 'lossless', '-o', 'small.pdf']);
  h.assert(r.report && r.report.originalBytes > 0, JSON.stringify(r.report));
  r = await ok(['pdf', 'split', 'all.pdf', '--pages', '1-2,3-4', '-o', 'part.pdf']);
  h.assert(r.files.length === 2 && fs.existsSync(path.join(dir, 'part-2.pdf')), JSON.stringify(r.files));
  r = await ok(['pdf', 'info', 'form.pdf']);
  h.assert(r.report.files[0].fields.some((f) => f.name === 'name'), JSON.stringify(r.report));
  await ok(['pdf', 'fill', 'form.pdf', '--values', '{"name":"Ana Silva"}', '-o', 'filled.pdf']);
  r = await ok(['pdf', 'sign', 'offer-letter.pdf', '--text', 'Ana Silva', '-o', 'signed.pdf']);
  h.assert(r.report.signed && r.report.signed.page === 1, JSON.stringify(r.report));
  const pw = await run(['pdf', 'protect', 'all.pdf', '--password', 'x', '-o', 'l.pdf'], { cwd: dir });
  h.assert(pw.code === 2 && /--password-file/.test(pw.stderr), 'a password on the command line is refused: ' + pw.stderr);
  fs.writeFileSync(path.join(dir, 'pw.txt'), 'open-sesame\n');
  await ok(['pdf', 'protect', 'all.pdf', '--password-file', 'pw.txt', '-o', 'locked.pdf']);
  r = await ok(['pdf', 'info', 'locked.pdf']);
  h.assert(r.report.files[0].encrypted === true, 'locked: ' + JSON.stringify(r.report));
  await ok(['pdf', 'unlock', 'locked.pdf', '-o', 'open.pdf'], { env: { LE_PDF_PASSWORD: 'open-sesame' } });
  const wrong = await run(['pdf', 'unlock', 'locked.pdf', '-o', 'x.pdf', '--json'], { cwd: dir, env: { LE_PDF_PASSWORD: 'nope' } });
  h.assert(wrong.code === 1 && /does not open/.test(wrong.json.message) && !/nope/.test(wrong.stdout + wrong.stderr), 'wrong password: ' + wrong.stdout);
  const typo = await run(['pdf', 'mrege', 'a.pdf', '--json'], { cwd: dir });
  h.assert(typo.code === 1 && /Did you mean "merge"/.test(typo.json.message), typo.stdout);
  const over = await run(['pdf', 'rotate', 'all.pdf', '-o', 'all.pdf', '--json'], { cwd: dir });
  h.assert(over.json && over.json.code === 'exists', 'never overwrites an input: ' + over.stdout);
  /* Create many: twelve certificates from a CSV */
  await ok(['new', 'cert.jedesign.json', '--from', 'certificate']);
  fs.writeFileSync(path.join(dir, 'people.csv'), 'Name,Course,Date\n' + Array.from({ length: 12 }, (_, i) => 'Person ' + (i + 1) + ',Typography,26 Nov 2026').join('\n') + '\n');
  r = await ok(['bulk', 'cert.jedesign.json', '--csv', 'people.csv', '--dry-run']);
  h.assert(r.rows === 12 && r.mapping.name === 'Name', JSON.stringify(r));
  r = await ok(['bulk', 'cert.jedesign.json', '--csv', 'people.csv', '--output', 'pdf', '-o', 'certs.pdf']);
  h.assert(r.count === 12 && fs.statSync(path.join(dir, 'certs.pdf')).size > 1000, JSON.stringify(r));
  r = await ok(['pdf', 'info', 'certs.pdf']);
  h.assert.equal(r.report.files[0].pages, 12, 'twelve pages');
  /* Copy to more sizes, then every page */
  await ok(['apply', 'cert.jedesign.json', '[{"op":"page.sizes","sizes":["1080x1350","story-reel"]}]']);
  r = await ok(['render', 'cert.jedesign.json', '--page', 'all', '-o', 'c.png']);
  h.assert(r.files.length === 3 && r.files[2].height === 1920, JSON.stringify(r.files));
};

cases['batch: a recipe, effects and a watermark on many photos; qr.add and shape.generate in a file; text re-flows on a wide copy; OCR report per page'] = async ({ h }) => {
  const dir = workdir('batch');
  fs.mkdirSync(path.join(dir, 'shots'));
  ['travel-01.jpg', 'travel-02.jpg', 'people-02.jpg'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', f), path.join(dir, 'shots', f)));
  fs.writeFileSync(path.join(dir, 'shots', 'notes.txt'), 'not a photo');
  const ok = async (args, extra) => { const r = await run(args.concat('--json'), Object.assign({ cwd: dir }, extra || {})); h.assert(r.code === 0 && r.json && r.json.ok, args.join(' ') + ': ' + r.stdout + r.stderr); return r.json; };
  let r = await ok(['batch', 'shots/travel-01.jpg', 'shots/travel-02.jpg', 'shots/people-02.jpg', '--recipe', 'golden-hour', '--max-edge', '400', '--format', 'webp',
    '--ops', '[{"op":"add","layer":{"type":"text","text":"(c) Ana","size":30,"color":"#FFFFFF","x":"right","y":"bottom","w":200}}]', '-o', 'edited']);
  h.assert(r.count === 3 && r.files.every((f) => /\.webp$/.test(f.file) && Math.max(f.width, f.height) <= 400), JSON.stringify(r.files));
  const bad = await run(['batch', 'shots/notes.txt', '--recipe', 'golden-hour', '-o', 'x', '--json'], { cwd: dir });
  h.assert(bad.code === 1 && /not a photo/.test(bad.stdout), bad.stdout);
  const none = await run(['batch', 'shots/travel-01.jpg', '-o', 'x', '--json'], { cwd: dir });
  h.assert(none.code === 1 && /Nothing to do/.test(none.stdout), none.stdout);
  /* QR and the shape generator in a design file, drawn on render */
  await ok(['new', 'p.jedesign.json', '--size', '1080x1080']);
  r = await ok(['apply', 'p.jedesign.json', JSON.stringify([{ op: 'qr.add', id: 'qr', text: 'https://example.com', size: 300 }, { op: 'shape.generate', id: 'art', preset: 'tiles-cobalt', w: 400, x: 40, y: 40 },
    { op: 'add', layer: { id: 'head', type: 'text', text: 'A headline that wraps', size: 120, x: 90, y: 600, w: 900, h: 300 } }])]);
  r = await ok(['show', 'p.jedesign.json']);
  const ids = JSON.stringify(r);
  h.assert(/"qr"/.test(ids) && /"art"/.test(ids), ids.slice(0, 300));
  const bad2 = await run(['apply', 'p.jedesign.json', '[{"op":"shape.generate","mix":"bauhaus"},{"op":"qr.add"}]', '--json'], { cwd: dir });
  h.assert(bad2.code === 1 && bad2.json.errors.length === 2 && /Did you mean "mix-bauhaus-burst"/.test(bad2.json.errors[0].message) && /qr.add/.test(bad2.json.errors[1].message), bad2.stdout);
  r = await ok(['apply', 'p.jedesign.json', '[{"op":"page.sizes","sizes":["1280x720"]}]']);
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'p.jedesign.json'), 'utf8'));
  const head = doc.pages[1].layers.find((l) => l.id === 'head-2');
  h.assert(head && head.w > 900 * 1.1 && head.size > 120 * 0.8, 'text re-flows wider and keeps more of its size: ' + JSON.stringify(head && { w: head.w, size: head.size }));
  r = await ok(['render', 'p.jedesign.json', '--page', 'all', '-o', 'p.png']);
  h.assert.equal(r.files.length, 2, 'both pages draw');
  /* OCR: per-page totals unless --full-report */
  fs.copyFileSync(path.join(ROOT, 'scripts', 'fixtures', 'scanned.pdf'), path.join(dir, 'scan.pdf'));
  r = await ok(['pdf', 'ocr', 'scan.pdf', '-o', 'searchable.pdf'], { timeout: 180000 });
  h.assert(r.report.pages.length >= 1 && r.report.pages[0].words > 0 && !r.report.pages[0].lines && r.report.words > 0, JSON.stringify(r.report).slice(0, 300));
};

module.exports = cases;

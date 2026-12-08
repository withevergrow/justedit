'use strict';
/* Live link: a design file on disk ↔ an open studio tab, through `justedit link`. The tab is a real studio page
   in the test browser; the file is changed the way an agent would (plain writes, atomic renames). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const cases = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DESIGN = () => ({ format: 'justedit-design', version: 1, name: 'Linked', pages: [{ id: 'p', width: 600, height: 400, background: '#ffffff', layers: [
  { id: 'a', type: 'shape', shape: 'rectangle', fill: '#ff0000', x: 20, y: 20, w: 100, h: 100 },
  { id: 'b', type: 'text', text: 'Hello', font: 'Inter', size: 40, color: '#17131F', x: 200, y: 40, w: 300 }
] }] });

async function start(tag, prepare, name) {
  name = name || 'd.jedesign.json';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-link-' + tag + '-'));
  fs.mkdirSync(path.join(dir, 'tmp'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify(DESIGN(), null, 2));
  if (prepare) await prepare(dir, file);
  const proc = spawn(process.execPath, [BIN, 'link', name, '--no-open', '--json', '--exit-on-stdin-end'], {
    cwd: dir, env: Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), LE_RUNTIME_DIR: path.join(dir, 'tmp', 'run') }, require('./lib/procs').tempEnv(path.join(dir, 'tmp'))), stdio: ['pipe', 'pipe', 'pipe']
  });
  let err = '';
  proc.stderr.on('data', (d) => { err += d; });
  const info = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('link did not start: ' + err)), 40000);
    proc.stdout.on('data', (d) => { buf += d; const i = buf.indexOf('\n'); if (i >= 0) { clearTimeout(t); try { resolve(JSON.parse(buf.slice(0, i))); } catch (e) { reject(new Error(buf)); } } });
    proc.on('close', () => reject(new Error('link exited: ' + err)));
  });
  /* Closing stdin stops it cleanly everywhere (on Windows a signal ends a process at once, with no clean-up); a signal
     follows if it is still running. */
  const stop = async () => {
    if (proc.exitCode != null) return;
    const closed = new Promise((r) => proc.on('close', r));
    try { proc.stdin.end(); } catch (e) { /* closed */ }
    if (await Promise.race([closed.then(() => true), sleep(10000).then(() => false)])) return;
    proc.kill('SIGTERM');
    await Promise.race([closed, sleep(10000)]);
  };
  return { dir, file, info, proc, stop, status: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'd.jestatus', 'status.json'), 'utf8')); } catch (e) { return null; } } };
}
async function tab(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && LE.link && LE.link.client && LE.link.client.ready && window.LEStudio.scene.layers().length === 2, null, { timeout: 30000 });
  return page;
}
const layer = (page, id) => page.evaluate((i) => (window.LEStudio.scene.layers().find((l) => l.id === i) || null), id);
const readFile = (s) => JSON.parse(fs.readFileSync(s.file, 'utf8'));
const L = (doc, id) => doc.pages[0].layers.find((l) => l.id === id);
async function until(fn, ms, what) {
  const end = Date.now() + (ms || 15000);
  let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(100); }
  throw new Error('Timed out waiting for ' + (what || 'condition') + (last ? ' (last: ' + JSON.stringify(last).slice(0, 200) + ')' : ''));
}
/* An agent-style edit: read the file, change it, write it back (optionally with write-then-rename, as editors do). */
function agentEdit(s, fn, atomic) {
  const d = readFile(s);
  fn(d);
  const text = JSON.stringify(d, null, 2);
  if (atomic) { const tmp = s.file + '.tmp~'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, s.file); } else fs.writeFileSync(s.file, text);
}

cases['file change → the tab updates as one undo step; status.json and preview update'] = async ({ browser, h }) => {
  const s = await start('a2t');
  try {
    h.assert(s.info.url.indexOf('/studio/?link=') > 0 && /#lt=/.test(s.info.url), 'link URL: ' + s.info.url);
    const page = await tab(browser, s.info.url);
    h.assert(!/lt=/.test(await page.evaluate(() => location.href)), 'the token is removed from the address bar');
    await until(() => s.status() && s.status().ok, 15000, 'first status.json');
    const prev = path.join(s.dir, 'd.jestatus', 'preview-0.png');
    await until(() => fs.existsSync(prev), 15000, 'first preview');
    const m0 = fs.statSync(prev).mtimeMs;
    const rev0 = s.status().rev;
    agentEdit(s, (d) => { L(d, 'a').x = 300; L(d, 'a').fill = '#0000ff'; }, true);
    await until(async () => (await layer(page, 'a')).x === 300, 15000, 'tab shows x 300');
    h.assert.equal((await layer(page, 'a')).fill.color.toLowerCase(), '#0000ff', 'fill updated too');
    await until(() => s.status().rev !== rev0 && fs.statSync(prev).mtimeMs > m0, 15000, 'status.json rev and preview updated');
    h.assert(s.status().ok && s.status().tabs === 1, 'status says ok, one tab');
    h.assert.equal(h.imageInfo(fs.readFileSync(prev)).w, 600, 'preview at page size');
    await page.evaluate(() => window.LEStudio.scene.undo());
    let a = await layer(page, 'a');
    h.assert(a.x === 20 && a.fill.color.toLowerCase() === '#ff0000', 'one undo step takes the whole agent change back: ' + JSON.stringify(a));
    await page.evaluate(() => window.LEStudio.scene.redo());
    a = await layer(page, 'a');
    h.assert.equal(a.x, 300, 'redo');
    h.assert.equal(page.errors.length, 0, 'console clean: ' + page.errors.join(' | '));
  } finally { await s.stop(); }
};

cases['tab edit → the file changes (normalised, atomic); invalid file is not applied and errors are written'] = async ({ browser, h }) => {
  const s = await start('t2a');
  try {
    const page = await tab(browser, s.info.url);
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Person typed this' }));
    await until(() => L(readFile(s), 'b').text === 'Person typed this', 15000, 'file has the edit');
    const text = fs.readFileSync(s.file, 'utf8');
    h.assert(/^\{\n {2}"\$schema"/.test(text), 'written in the normalised long form');
    h.assert(!fs.readdirSync(s.dir).some((f) => /\.tmp$/.test(f)), 'no temp files left behind');
    fs.writeFileSync(s.file, '{ "format": "justedit-design", "version": 1, "pages": [ { "layers": [ { "id": "x", "type": "blob" } ] } ] }');
    await until(() => s.status() && s.status().ok === false && s.status().errors[0].path === '/pages/0/layers/0/type', 15000, 'status.json reports the error');
    const st = s.status();
    h.assert(st.errors[0].path === '/pages/0/layers/0/type', 'error with a JSON pointer: ' + JSON.stringify(st.errors));
    await sleep(500);
    h.assert.equal((await layer(page, 'b')).text, 'Person typed this', 'the last good state stays in the tab');
    h.assert(/errors/.test(await page.textContent('#le-link-chip')), 'the tab shows the problem');
    fs.writeFileSync(s.file, JSON.stringify(DESIGN(), null, 2));
    await until(async () => (await layer(page, 'b')).text === 'Hello', 15000, 'a fixed file applies again');
    await until(() => s.status().ok === true, 10000, 'status ok again');
  } finally { await s.stop(); }
};

cases['an old file keeps its name, its ids and its revision: opening changes nothing, an edit changes one line'] = async ({ browser, h }) => {
  const old = () => Object.assign(DESIGN(), { format: 'localeditor-design', brand: { format: 'localeditor-brand', version: 1, name: 'B', colors: { primary: '#14213D', text: '#17131F' } } });
  const s = await start('old', (dir, file) => fs.writeFileSync(file, JSON.stringify(old(), null, 2)), 'd.ledesign.json');
  try {
    const first = fs.readFileSync(s.file, 'utf8');
    const page = await tab(browser, s.info.url);
    await sleep(1500);
    h.assert.equal(fs.readFileSync(s.file, 'utf8'), first, 'opening writes nothing');
    h.assert.equal(await page.evaluate(() => LE.link.client.dirty()), false, 'the tab has nothing to save');
    await page.evaluate(() => window.LEStudio.patch('a', { x: 111 }));
    await until(() => L(readFile(s), 'a').x === 111, 15000, 'first edit');
    const long = fs.readFileSync(s.file, 'utf8'), d = JSON.parse(long);
    h.assert.equal(d.format + ' ' + d.brand.format, 'localeditor-design localeditor-brand', 'both ids stay');
    await sleep(800);
    await page.evaluate(() => window.LEStudio.patch('a', { x: 112 }));
    await until(() => L(readFile(s), 'a').x === 112, 15000, 'second edit');
    const now = fs.readFileSync(s.file, 'utf8').split('\n');
    h.assert.equal(long.split('\n').filter((l, i) => l !== now[i]).length, 1, 'one line changed');
    agentEdit(s, (x) => { L(x, 'b').text = 'Agent'; });
    await until(async () => (await layer(page, 'b')).text === 'Agent', 15000, 'an agent edit reaches the tab');
    await sleep(800);
    h.assert.equal(await page.evaluate(() => LE.link.client.dirty() + ' ' + LE.link.client.base.format), 'false localeditor-design');
    h.assert.equal(fs.readdirSync(s.dir).filter((f) => /design/.test(f)).join(), 'd.ledesign.json', 'no second file');
    h.assert.equal(page.errors.length, 0, 'console clean: ' + page.errors.join(' | '));
  } finally { await s.stop(); }
};

cases['the old and the new format id are never a change or a conflict (Node core)'] = async ({ h }) => {
  const core = require('../assets/js/le-link.js');
  const doc = (old, fn) => { const d = Object.assign(DESIGN(), { format: (old ? 'localeditor' : 'justedit') + '-design', brand: { format: (old ? 'localeditor' : 'justedit') + '-brand', name: 'B' } }); if (fn) fn(d); return d; };
  h.assert.equal(core.diff(doc(true), doc(false)).length, 0, 'no operations');
  const m = core.merge(doc(false), doc(false, (d) => { L(d, 'a').x = 5; }), doc(true, (d) => { L(d, 'b').text = 'T'; }));
  h.assert(m.conflicts.length === 0 && L(m.doc, 'a').x === 5 && L(m.doc, 'b').text === 'T', 'both edits, no conflict');
  h.assert.equal(m.doc.format + ' ' + m.doc.brand.format, 'localeditor-design localeditor-brand', 'the file decides the ids');
  const rep = (from, design) => core.applyOps(from, [{ op: 'replace', design }]).doc.format;
  h.assert.equal(rep(doc(true), doc(false)), 'localeditor-design', 'replacing the content keeps the file\'s id');
  h.assert.equal(rep(doc(true), { pages: [] }), 'localeditor-design');
  h.assert.equal(rep(doc(false), doc(true)), 'justedit-design');
  h.assert.equal(rep({}, { pages: [] }), 'justedit-design', 'a new document gets the new id');
  h.assert.equal(rep(doc(true), { format: 'other', pages: [] }), 'other', 'a wrong id is left for the reader to refuse');
};

cases['simultaneous edits to different layers merge; same layer → the person wins and the agent change is reported'] = async ({ browser, h }) => {
  const s = await start('merge');
  try {
    const page = await tab(browser, s.info.url);
    /* Different layers: the person moves "a", the agent rewrites "b" before the tab has saved. */
    await page.evaluate(() => window.LEStudio.patch('a', { x: 222 }));
    agentEdit(s, (d) => { L(d, 'b').text = 'Agent wrote this'; });
    await until(() => { const d = readFile(s); return L(d, 'a').x === 222 && L(d, 'b').text === 'Agent wrote this'; }, 20000, 'file has both edits');
    await until(async () => (await layer(page, 'b')).text === 'Agent wrote this' && (await layer(page, 'a')).x === 222, 15000, 'tab has both edits');
    await sleep(800);
    /* Same layer: both move "a". */
    await page.evaluate(() => window.LEStudio.patch('a', { x: 333 }));
    agentEdit(s, (d) => { L(d, 'a').x = 444; });
    await until(() => L(readFile(s), 'a').x === 333 && s.status() && s.status().conflicts && s.status().conflicts.length, 20000, 'person wins, conflict reported');
    const c = s.status().conflicts.find((x) => x.layer === 'a');
    h.assert(c && c.kept === 'person' && c.agent && c.agent.x === 444, 'the agent version is in status.json: ' + JSON.stringify(s.status().conflicts));
    await sleep(800);
    h.assert.equal((await layer(page, 'a')).x, 333, 'the tab keeps the person\'s value');
  } finally { await s.stop(); }
};

cases['notes, two tabs, tab closing, file deleted and replaced, server stopping'] = async ({ browser, h }) => {
  const s = await start('life');
  try {
    const one = await tab(browser, s.info.url);
    const two = await tab(browser, s.info.url);
    await until(() => s.status() && s.status().tabs === 2, 10000, 'two tabs connected');
    await one.evaluate(() => window.LEStudio.patch('b', { text: 'From tab one' }));
    await until(async () => (await layer(two, 'b')).text === 'From tab one', 15000, 'tab two follows tab one');
    await one.evaluate(() => LE.link.client.addNote('Make this warmer', 'a'));
    await until(() => (readFile(s).notes || []).some((n) => n.text === 'Make this warmer' && n.layer === 'a' && n.by === 'person' && n.status === 'open'), 10000, 'note in the file');
    h.assert.equal(s.status().notes.open, 1, 'status.json counts open notes');
    await two.context().close();
    await until(() => s.status().tabs === 1, 10000, 'closing a tab is noticed');
    fs.unlinkSync(s.file);
    await until(() => s.status().ok === false && /deleted/.test(s.status().errors[0].message), 10000, 'deletion reported');
    await until(async () => /deleted/.test(await one.textContent('#le-link-chip')), 10000, 'the tab says the file was deleted');
    h.assert.equal((await layer(one, 'b')).text, 'From tab one', 'the design stays open in the tab');
    const d = DESIGN(); d.pages[0].layers[0].x = 77;
    const tmp = s.file + '.swp'; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, s.file);
    await until(async () => (await layer(one, 'a')).x === 77, 15000, 'the replaced file applies');
    const procs = () => require('./lib/procs').procsMatching(path.join(s.dir, 'tmp', 'localeditor-engine-'));
    h.assert(procs().length > 0, 'engine running');
    await s.stop();
    /* The goodbye event normally arrives ("stopped"); when the stream is mid-reconnect it is missed, and the tab says
       "not reachable" after four failed retries (about 12 s). Either tells the person the same thing. */
    await until(async () => /stopped|not reachable/.test(await one.textContent('#le-link-chip')), 25000, 'the tab says the server stopped');
    await until(() => procs().length === 0, 10000, 'engine gone after SIGTERM');
    h.assert.equal(fs.readdirSync(path.join(s.dir, 'tmp')).filter((f) => f.startsWith('localeditor-engine-')).length, 0, 'temp profile removed');
    h.assert.equal(s.status().linked, false, 'status.json says the link ended');
    await one.evaluate(() => window.LEStudio.patch('b', { text: 'Offline edit' }));
    h.assert.equal((await layer(one, 'b')).text, 'Offline edit', 'the tab keeps working without the server');
  } finally { await s.stop(); }
};

cases['a brand the agent names in the file reaches the tab and is not taken out again by the tab'] = async ({ browser, h }) => {
  const s = await start('brandref');
  try {
    fs.writeFileSync(path.join(s.dir, 'brand.jebrand.json'), JSON.stringify({ format: 'justedit-brand', version: 1, name: 'B', colors: { primary: '#14213D', text: '#17131F' } }));
    const page = await tab(browser, s.info.url);
    agentEdit(s, (d) => { d.brand = 'brand.jebrand.json'; L(d, 'a').x = 44; });
    await until(async () => (await layer(page, 'a')).x === 44, 15000, 'the change reaches the tab');
    await until(() => page.evaluate(() => LE.link.client.applying === 0 && ((LEStudio.S.project.meta.studio.brand || {}).ref === 'brand.jebrand.json')), 15000, 'the tab holds the brand reference');
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Edited in the tab' }));
    await until(() => L(readFile(s), 'b').text === 'Edited in the tab', 15000, 'the tab edit is written');
    h.assert.equal(readFile(s).brand, 'brand.jebrand.json', 'the brand reference is still in the file');
    agentEdit(s, (d) => { delete d.brand; });
    await until(() => page.evaluate(() => LE.link.client.applying === 0 && !LEStudio.S.project.meta.studio.brand), 15000, 'removing it reaches the tab too');
  } finally { await s.stop(); }
};

cases['a broken file put back exactly as it was clears the error in the tab and in status.json'] = async ({ browser, h }) => {
  const s = await start('heal');
  try {
    const page = await tab(browser, s.info.url);
    await until(() => s.status() && s.status().ok, 15000, 'first status.json');
    const good = fs.readFileSync(s.file, 'utf8');
    fs.writeFileSync(s.file, '{bad');
    await until(async () => /errors|typo/.test(await page.textContent('#le-link-chip')), 15000, 'the tab shows the error');
    await until(() => s.status().ok === false, 10000, 'status.json says not ok');
    fs.writeFileSync(s.file, good);
    await until(() => s.status().ok === true && !s.status().errors.length, 10000, 'status.json ok again');
    await until(async () => !/errors|typo/.test(await page.textContent('#le-link-chip')), 10000, 'the error pill clears (same revision as before)');
    h.assert.equal(await page.getAttribute('#le-link-chip', 'data-s'), 'ok', 'the chip is back to ok: ' + await page.textContent('#le-link-chip'));
    /* A broken file after a tab edit, put back to what the tab wrote: also clears. */
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Tab wrote this' }));
    await until(() => L(readFile(s), 'b').text === 'Tab wrote this', 15000, 'tab edit in the file');
    const written = fs.readFileSync(s.file, 'utf8');
    fs.writeFileSync(s.file, '{"format": 1');
    await until(async () => /errors|typo/.test(await page.textContent('#le-link-chip')), 15000, 'error again');
    fs.writeFileSync(s.file, written);
    await until(async () => !/errors|typo/.test(await page.textContent('#le-link-chip')), 10000, 'cleared after restoring the tab\'s own version');
    h.assert.equal(page.errors.length, 0, 'console clean: ' + page.errors.join(' | '));
  } finally { await s.stop(); }
};

cases["a failed save keeps the tab edit and its error; the selection goes when its tab closes"] = async ({ browser, h }) => {
  const s = await start('failsave');
  try {
    const page = await tab(browser, s.info.url);
    await until(() => s.status() && s.status().ok, 15000, 'first status.json');
    await page.evaluate(() => window.LEStudio.scene.select(['b']));
    await until(() => JSON.stringify(s.status().selection) === '["b"]', 10000, 'selection reported');
    await page.route('**/edit*', (route) => route.abort());
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Unsaved edit' }));
    agentEdit(s, (d) => { L(d, 'a').x = 321; });
    await until(async () => /Could not save/.test(await page.textContent('#le-link-chip')), 15000, 'the tab says the save failed');
    await new Promise((r) => setTimeout(r, 1500));
    h.assert.equal((await layer(page, 'b')).text, 'Unsaved edit', 'the unsaved edit is kept');
    h.assert(/Could not save/.test(await page.textContent('#le-link-chip')), 'the error stays on screen');
    await page.unroute('**/edit*');
    await page.context().close();
    await until(() => s.status().tabs === 0 && s.status().selection.length === 0, 10000, 'the selection of a closed tab is dropped: ' + JSON.stringify(s.status().selection));
  } finally { await s.stop(); }
};

cases['status.json and the API say what the person selected; changes since a revision; relative paths only'] = async ({ browser, h }) => {
  const s = await start('point');
  try {
    const page = await tab(browser, s.info.url);
    await until(() => s.status() && s.status().ok, 15000, 'first status.json');
    const rev0 = s.status().rev;
    await page.evaluate(() => window.LEStudio.scene.select(['b']));
    await until(() => JSON.stringify(s.status().selection) === '["b"]' && s.status().page === 0, 10000, 'status.json has the selection');
    const st = await (await fetch(s.info.api + 'state?file=d.jedesign.json')).json();
    h.assert(st.ok && st.linked && JSON.stringify(st.linked.selection) === '["b"]', 'state carries what the person points at: ' + JSON.stringify(st.linked));
    h.assert.equal(st.file, 'd.jedesign.json', 'state names the file relative to the folder, not as an absolute path');
    const viaPath = await (await fetch(s.info.api + 'state?path=d.jedesign.json')).json();
    h.assert(viaPath.ok, '"path" works where "file" does');
    agentEdit(s, (d) => { L(d, 'a').x = 250; });
    await until(async () => (await layer(page, 'a')).x === 250, 15000, 'the tab follows');
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Person edit' }));
    await until(() => L(readFile(s), 'b').text === 'Person edit', 15000, 'the person edit is written');
    const ch = await (await fetch(s.info.api + 'changes?file=d.jedesign.json&since=' + rev0)).json();
    h.assert(ch.ok && ch.known, 'the server remembers the revision: ' + JSON.stringify(ch).slice(0, 300));
    h.assert(ch.changes.some((c) => c.layer === 'a' && c.change === 'changed' && c.fields.indexOf('x') >= 0), 'the move of "a" is listed: ' + JSON.stringify(ch.changes));
    h.assert(ch.changes.some((c) => c.layer === 'b' && c.change === 'changed'), 'the text edit of "b" is listed');
    h.assert(ch.steps.some((x) => x.by === 'person'), 'a step says the person made it: ' + JSON.stringify(ch.steps.map((x) => x.by)));
    const stale = await fetch(s.info.api + 'apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: 'd.jedesign.json', ifRev: rev0, ops: [{ op: 'update', id: 'a', set: { x: 1 } }] }) });
    const sj = await stale.json();
    h.assert(stale.status === 409 && sj.code === 'conflict' && Array.isArray(sj.changes) && sj.changes.length >= 2, 'a stale ifRev answers with what changed: ' + JSON.stringify(sj).slice(0, 300));
    const ok = await (await fetch(s.info.api + 'apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'd.jedesign.json', ops: [{ op: 'update', id: 'a', set: { x: 5 } }] }) })).json();
    h.assert(ok.ok && ok.file === 'd.jedesign.json' && !/[\\/]/.test(ok.file), 'apply answers with a relative path: ' + ok.file);
  } finally { await s.stop(); }
};

cases['phone: the link chip sits above the bottom bar, one line, 44 px, and goes quiet when all is well'] = async ({ browser, h }) => {
  const s = await start('phone');
  try {
    for (const width of [360, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 760 }, serviceWorkers: 'block', deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.goto(s.info.url, { waitUntil: 'load' });
      await page.waitForFunction(() => window.LE && LE.link && LE.link.client && LE.link.client.ready, null, { timeout: 30000 });
      const m = await page.evaluate(() => {
        const chip = document.getElementById('le-link-chip').getBoundingClientRect();
        const tops = ['.sx-tabs', '.sx-tool'].map((q) => document.querySelector(q)).filter((n) => n && n.offsetHeight).map((n) => n.getBoundingClientRect().top);
        const btn = document.querySelector('#le-link-chip button');
        return { bottom: chip.bottom, right: chip.right, h: document.getElementById('le-link-chip').offsetHeight, btnH: btn.offsetHeight, barTop: Math.min.apply(null, tops), sw: document.documentElement.scrollWidth, vw: innerWidth };
      });
      h.assert(m.bottom <= m.barTop + 1, width + ' px: the chip ends above the toolbar and tabs: ' + JSON.stringify(m));
      h.assert(m.h >= 44 && m.btnH >= 44 && m.h < 70, width + ' px: one line, 44 px targets: ' + JSON.stringify(m));
      h.assert(m.right <= m.vw && m.sw <= m.vw, width + ' px: no sideways scroll');
      await page.waitForFunction(() => document.getElementById('le-link-chip').classList.contains('is-quiet'), null, { timeout: 8000 });
      await page.click('#le-link-chip .dot', { force: true }).catch(() => page.evaluate(() => document.getElementById('le-link-chip').click()));
      h.assert(!(await page.evaluate(() => document.getElementById('le-link-chip').classList.contains('is-quiet'))), 'a tap shows the message again');
      await ctx.close();
    }
  } finally { await s.stop(); }
};

/* ---------- consent: a tool asks to show another design in a tab that is already open ---------- */
const OTHER = () => { const d = DESIGN(); d.name = 'Other'; d.pages[0].layers[1].text = 'Other file'; return d; };
/* The tool's side: POST <api>attach and wait for the person's answer. → { status, body } */
const attach = (s, file, extra) => fetch(s.info.api + 'attach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ file, tool: 'Test tool' }, extra || {})) })
  .then(async (r) => ({ status: r.status, body: await r.json() }));
/* The server sees the tab (its event stream is connected) on the link for this file. */
const seen = (s, file) => until(async () => (await (await fetch(s.info.api + 'links')).json()).links.some((l) => l.file === file && l.tabs > 0), 15000, 'the tab is connected on ' + file);
const sheet = (page) => page.waitForSelector('#sx-modal .sxa-ask [data-a="once"]', { timeout: 15000 });
const noSheet = (page) => page.waitForFunction(() => !document.querySelector('#sx-modal .sxa-ask [data-a]'), null, { timeout: 15000 });

cases['consent: an open tab is asked before a tool switches it; allow once asks again, allow for this session does not; changes made while waiting are kept'] = async ({ browser, h }) => {
  const s = await start('consent');
  try {
    const other = path.join(s.dir, 'e.jedesign.json');
    fs.writeFileSync(other, JSON.stringify(OTHER(), null, 2));
    const page = await tab(browser, s.info.url);
    await seen(s, 'd.jedesign.json');
    const waiting = attach(s, 'e.jedesign.json');
    await sheet(page);
    const text = await page.textContent('#sx-modal');
    h.assert(/Test tool/.test(text) && /e\.jedesign\.json/.test(text) && text.includes(fs.realpathSync(s.dir)), 'the sheet names the tool, the file and the folder: ' + text.slice(0, 300));
    h.assert.equal((await page.$$eval('#sx-modal [data-a]', (b) => b.map((x) => x.textContent))).join('|'), 'Refuse|Allow for this session|Allow once');
    await page.waitForSelector('.sxa-bar [data-rid]');
    h.assert(/Test tool is asking to use this tab/.test(await page.textContent('.sxa-bar')), 'the request shows in the banner');
    /* The tool keeps working while it waits: its change to the file is held, not dropped. */
    const d = OTHER(); d.pages[0].layers[1].text = 'Written while waiting';
    fs.writeFileSync(other, JSON.stringify(d, null, 2));
    await sleep(800);
    h.assert.equal((await layer(page, 'b')).text, 'Hello', 'nothing changes in the tab before the person answers');
    await page.click('#sx-modal [data-a="once"]');
    const r = await waiting;
    h.assert(r.status === 200 && r.body.ok && r.body.consent === 'once' && r.body.file === 'e.jedesign.json', JSON.stringify(r.body));
    await until(async () => (await layer(page, 'b')).text === 'Written while waiting', 20000, 'the tab shows the other file with the change made while waiting');
    await page.waitForFunction(() => !document.querySelector('.sxa-bar [data-rid]'));
    h.assert(new URL(page.url()).searchParams.get('link') === r.body.link && !/lt=/.test(page.url()), 'the address names the new link, without the token');
    h.assert(await page.evaluate(() => Object.keys(sessionStorage).concat(Object.keys(localStorage)).every((k) => !/consent|allow/i.test(k))), 'no allowance is stored');
    /* The new link is live both ways. */
    await until(() => page.evaluate(() => !!(LE.link.client && LE.link.client.ready)), 15000, 'new link ready');
    const d2 = JSON.parse(fs.readFileSync(other, 'utf8')); d2.pages[0].layers[0].x = 66; fs.writeFileSync(other, JSON.stringify(d2, null, 2));
    await until(async () => (await layer(page, 'a')).x === 66, 15000, 'file → tab on the new link');
    await until(() => page.evaluate(() => LE.link.client.applying === 0 && /Updated|Up to date|Linked/.test(document.getElementById('le-link-chip').textContent)), 15000, 'the file change has settled');
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'From the tab' }));
    await until(() => JSON.parse(fs.readFileSync(other, 'utf8')).pages[0].layers[1].text === 'From the tab', 15000, 'tab → file on the new link');
    h.assert.equal(L(readFile(s), 'b').text, 'Hello', 'the first file was not touched');

    /* "Once" was once: the next request asks again. "For this session" then covers the one after. */
    await seen(s, 'e.jedesign.json');
    const back = attach(s, 'd.jedesign.json');
    await sheet(page);
    await page.click('#sx-modal [data-a="session"]');
    const r2 = await back;
    h.assert(r2.body.ok && r2.body.consent === 'session', JSON.stringify(r2.body));
    await until(async () => (await layer(page, 'b')).text === 'Hello', 20000, 'back on the first file');
    await seen(s, 'd.jedesign.json');
    const r3 = await attach(s, 'e.jedesign.json');
    h.assert(r3.body.ok && r3.body.consent === 'session', 'allowed for the session: no sheet. ' + JSON.stringify(r3.body));
    await until(async () => (await layer(page, 'b')).text === 'From the tab', 20000, 'switched without asking');
    h.assert(!(await page.$('#sx-modal .sxa-ask [data-a]')), 'no sheet was shown');
    await seen(s, 'e.jedesign.json');
    const again = await attach(s, 'e.jedesign.json');
    h.assert(again.body.ok && again.body.consent === 'linked', 'a design that is already open needs no question: ' + JSON.stringify(again.body));
    /* A reload forgets the session allowance. */
    await page.reload({ waitUntil: 'load' });
    await until(() => page.evaluate(() => !!(window.LE && LE.link && LE.link.client && LE.link.client.ready)), 30000, 'reloaded tab linked again');
    await seen(s, 'e.jedesign.json');
    const after = attach(s, 'd.jedesign.json', { timeout: 20 });
    await sheet(page);
    await page.click('#sx-modal [data-a="refuse"]');
    h.assert.equal((await after).body.code, 'consent-refused', 'after a reload the person is asked again');
    h.assert(!page.errors.length, page.errors.join(' | '));
  } finally { await s.stop(); }
};

cases['consent: refuse, time out, cancel from the banner, tab closed while waiting, no tab at all: each has its own code'] = async ({ browser, h }) => {
  const s = await start('refuse');
  try {
    fs.writeFileSync(path.join(s.dir, 'e.jedesign.json'), JSON.stringify(OTHER(), null, 2));
    const none = await attach(s, 'e.jedesign.json');
    h.assert(none.status === 409 && none.body.code === 'consent-no-tab' && /\/studio\/\?link=/.test(none.body.url), 'no tab: ' + JSON.stringify(none.body));
    const page = await tab(browser, s.info.url);
    await seen(s, 'd.jedesign.json');

    const refused = attach(s, 'e.jedesign.json');
    await sheet(page);
    await page.click('#sx-modal [data-a="refuse"]');
    const r1 = await refused;
    h.assert(r1.status === 403 && r1.body.ok === false && r1.body.code === 'consent-refused', JSON.stringify(r1.body));
    h.assert.equal((await layer(page, 'b')).text, 'Hello', 'a refused request changes nothing');
    await noSheet(page);

    const slow = attach(s, 'e.jedesign.json', { timeout: 2 });
    await sheet(page);
    const r2 = await slow;
    h.assert(r2.status === 504 && r2.body.code === 'consent-timeout', JSON.stringify(r2.body));
    await noSheet(page);
    await page.waitForFunction(() => !document.querySelector('.sxa-bar [data-rid]'));

    const cancelled = attach(s, 'e.jedesign.json');
    await sheet(page);
    await page.keyboard.press('Escape');
    await noSheet(page);
    await page.waitForSelector('.sxa-bar [data-rid]');
    h.assert(/Cancel request/.test(await page.textContent('.sxa-bar')), 'closing the sheet leaves the request in the banner');
    await page.click('.sxa-bar [data-act="link-review"]');
    await sheet(page);
    await page.keyboard.press('Escape');
    await page.click('.sxa-bar [data-act="link-cancel"]');
    const r3 = await cancelled;
    h.assert(r3.status === 403 && r3.body.code === 'consent-cancelled', JSON.stringify(r3.body));
    await page.waitForFunction(() => !document.querySelector('.sxa-bar [data-rid]'));
    h.assert(!page.errors.length, page.errors.join(' | '));

    /* The command line waits the same way; closing the tab while it waits ends it with its own code. */
    const cli = spawn(process.execPath, [BIN, 'link', 'e.jedesign.json', '--attach', s.info.api, '--timeout', '40', '--json'], { cwd: s.dir, env: Object.assign({}, process.env, { TMPDIR: path.join(s.dir, 'tmp') }), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    cli.stdout.on('data', (d) => { out += d; });
    const exited = new Promise((r) => cli.on('close', r));
    await sheet(page);
    await page.context().close();
    const code = await exited;
    h.assert(code === 1 && JSON.parse(out).code === 'consent-tab-closed', 'exit ' + code + ': ' + out);
    h.assert.equal(L(readFile(s), 'b').text, 'Hello', 'the file was not touched');
  } finally { await s.stop(); }
};

cases['relative image paths survive the live link both ways, and a command run while it is open; a missing one stays in the file'] = async ({ browser, h }) => {
  const ctx0 = await browser.newContext(); const p0 = await ctx0.newPage();
  const png = await p0.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#00ff00'; x.fillRect(0, 0, 40, 40); return c.toDataURL('image/png'); });
  await ctx0.close();
  const s = await start('relimg', (dir, file) => {
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'green.png'), Buffer.from(png.split(',')[1], 'base64'));
    const d = DESIGN();
    d.pages[0].layers.splice(1, 0, { id: 'photo', type: 'image', src: 'assets/green.png', x: 20, y: 200, w: 150, h: 150 }, { id: 'ghost', type: 'image', src: 'assets/later.png', x: 400, y: 200, w: 100, h: 100 });
    fs.writeFileSync(file, JSON.stringify(d, null, 2));
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block', deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(s.info.url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.link && LE.link.client && LE.link.client.ready && window.LEStudio.scene.layers().length === 4, null, { timeout: 30000 });
    const srcs = () => { const d = readFile(s); return [L(d, 'photo').src, L(d, 'ghost').src]; };
    const want = JSON.stringify(['assets/green.png', 'assets/later.png']);
    await until(async () => (await layer(page, 'photo')).src, 15000, 'the tab loaded the photo');
    /* The agent changes another layer in the file: the paths stay. */
    agentEdit(s, (d) => { L(d, 'a').x = 300; }, true);
    await until(async () => (await layer(page, 'a')).x === 300, 15000, 'tab shows the agent edit');
    h.assert.equal(JSON.stringify(srcs()), want, 'agent edit keeps both paths');
    /* The person edits in the tab: the file is rewritten from the tab, still with both paths. */
    await page.evaluate(() => window.LEStudio.patch('b', { text: 'Person typed this' }));
    await until(() => L(readFile(s), 'b').text === 'Person typed this', 15000, 'file has the tab edit');
    h.assert.equal(JSON.stringify(srcs()), want, 'tab edit keeps both paths: ' + JSON.stringify(srcs()));
    /* The agent adds a new picture by a relative path: it shows in the tab (agent mode gets it by id, nobody is asked for a file). */
    fs.copyFileSync(path.join(s.dir, 'assets', 'green.png'), path.join(s.dir, 'assets', 'new.png'));
    agentEdit(s, (d) => { d.pages[0].layers.push({ id: 'added', type: 'image', src: 'assets/new.png', x: 200, y: 250, w: 80, h: 80 }); }, true);
    await until(async () => { const l = await layer(page, 'added'); return l && l.src; }, 15000, 'the tab shows the new picture');
    h.assert.equal(L(readFile(s), 'added').src, 'assets/new.png', 'the file keeps its path');
    /* A command while the link is open reuses it: still both paths, and the photo is drawn. */
    const env = Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), LE_RUNTIME_DIR: path.join(s.dir, 'tmp', 'run'), LE_NO_TIP: '1' }, require('./lib/procs').tempEnv(path.join(s.dir, 'tmp')));
    const out = execFileSync(process.execPath, [BIN, 'apply', 'd.jedesign.json', '[{"op":"update","id":"a","set":{"y":30}}]', '--json'], { cwd: s.dir, env }).toString();
    const j = JSON.parse(out);
    h.assert(j.ok && j.reused && !j.newProblems.some((p) => p.kind === 'missing-image' && p.layer === 'photo'), 'apply through the link: ' + out.slice(0, 300));
    h.assert.equal(JSON.stringify(srcs()), want, 'apply through the link keeps both paths');
    await until(async () => (await layer(page, 'a')).y === 30, 15000, 'tab shows the command edit');
    await until(() => s.status() && s.status().rev && s.status().warnings.some((w) => w.kind === 'missing-image' && w.layer === 'ghost'), 15000, 'status.json names the missing image');
    const prev = fs.readFileSync(path.join(s.dir, 'd.jestatus', 'preview-0.png'));
    const px = await page.evaluate(async (b64) => {
      const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const bmp = await createImageBitmap(new Blob([u], { type: 'image/png' }));
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
      return Array.from(x.getImageData(95, 275, 1, 1).data);
    }, prev.toString('base64'));
    h.assert(px[1] > 200 && px[0] < 60 && px[2] < 60, 'the preview draws the photo: ' + JSON.stringify(px));
    await ctx.close();
  } finally { await s.stop(); }
};

cases['typing in the tab during a live link: the view stays put, the words go into the text box, letters typed into nothing add no shapes, and a file change made meanwhile is kept'] = async ({ browser, h }) => {
  const s = await start('typing');
  try {
    const page = await tab(browser, s.info.url);
    const view = () => page.evaluate(() => { const v = window.LEStudio.scene.view(); return [Math.round(v.zoom * 1000), Math.round(v.panX), Math.round(v.panY)].join(','); });
    const before = await view();
    /* The agent adds a shape that bleeds off the page and recolours it: the change is shown where it is, the page does
       not move (it used to pan to the off-page middle, so the person's next double-click missed the text). */
    agentEdit(s, (d) => { d.pages[0].layers.unshift({ id: 'swoosh', type: 'shape', shape: 'ellipse', fill: '#ffcc00', x: -300, y: 250, w: 600, h: 500 }); });
    await until(async () => !!(await layer(page, 'swoosh')), 15000, 'the tab shows the new shape');
    agentEdit(s, (d) => { L(d, 'swoosh').fill = '#00aaff'; L(d, 'a').x = 30; });
    await until(async () => (await layer(page, 'a')).x === 30, 15000, 'the tab shows the second change');
    await sleep(1500);
    h.assert.equal(await view(), before, 'the view did not move');
    /* Double-click the text and type: it edits the text. */
    const r = await page.evaluate(() => window.LEStudio.scene.screenRect('b'));
    await page.mouse.dblclick(r.left + r.width / 2, r.top + r.height / 2);
    await page.waitForFunction(() => document.activeElement && document.activeElement.isContentEditable, null, { timeout: 5000 });
    await page.keyboard.press('Control+A');
    /* While the person types, the agent changes another layer. */
    const typing = page.keyboard.type('Fizzo Zero rocks', { delay: 90 });
    await sleep(500);
    agentEdit(s, (d) => { L(d, 'a').y = 66; });
    await typing;
    await sleep(1500);
    await page.keyboard.type(' more', { delay: 60 });
    await page.mouse.click(5, 5);
    await until(() => { const d = readFile(s); return L(d, 'b').text === 'Fizzo Zero rocks more' && L(d, 'a').y === 66; }, 20000, 'the file has the typed words and the agent change');
    h.assert.equal(readFile(s).pages[0].layers.length, 3, 'no stray layers in the file');
    /* Letters typed with no text box open (the click missed) are words, not shortcuts: no rectangle, ellipse or line. */
    await page.evaluate(() => { window.LEStudio.scene.select([]); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.keyboard.type('carol rules', { delay: 40 });
    await sleep(600);
    h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), n0, 'typing into nothing adds no shapes');
    /* One key on its own is still a shortcut. */
    await page.keyboard.press('r');
    await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0, { timeout: 3000 });
    await page.context().close();
  } finally { await s.stop(); }
};

module.exports = cases;

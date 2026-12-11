'use strict';
/* `justedit mcp`: the Model Context Protocol server over stdio, driven as a client would drive it
   (newline-delimited JSON-RPC 2.0). Pointed at Playwright's Chromium through LE_BROWSER. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const cases = {};

function workdir(tag) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'le-mcp-' + tag + '-'));
  fs.mkdirSync(path.join(d, 'tmp'));
  fs.mkdirSync(path.join(d, 'root'));
  return d;
}

/* A tiny MCP client over the child's stdio. */
function client(dir, extraArgs) {
  const c = spawn(process.execPath, [BIN, 'mcp', '--root', path.join(dir, 'root')].concat(extraArgs || []), {
    cwd: dir, env: Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), TMPDIR: path.join(dir, 'tmp') }), stdio: ['pipe', 'pipe', 'pipe']
  });
  const waiting = new Map();
  const lines = [];
  let buf = '', stderr = '';
  c.stderr.on('data', (d) => { stderr += d; });
  c.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch (e) { lines.push({ bad: line }); continue; }
      lines.push(msg);
      const key = Array.isArray(msg) ? 'batch' : msg.id;
      if (waiting.has(key)) { waiting.get(key)(msg); waiting.delete(key); }
    }
  });
  let id = 0;
  const api = {
    proc: c, lines, stderr: () => stderr,
    raw(text, key) { return new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('no answer to ' + text.slice(0, 80) + '\n' + stderr.slice(-500))), 90000); waiting.set(key, (m) => { clearTimeout(t); resolve(m); }); c.stdin.write(text + '\n'); }); },
    req(method, params) { const n = ++id; return api.raw(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }), n); },
    notify(method, params) { c.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n'); },
    async call(name, args) { const r = await api.req('tools/call', { name, arguments: args }); if (r.error) throw new Error('RPC error ' + JSON.stringify(r.error)); return r.result; },
    data(result) { return JSON.parse(result.content[0].text); },
    async close() { c.stdin.end(); await new Promise((r) => { const t = setTimeout(() => { c.kill('SIGKILL'); r(); }, 15000); c.on('close', () => { clearTimeout(t); r(); }); }); }
  };
  return api;
}

/* A minimal JSON Schema sanity check: what a client validator needs from each tool. */
function schemaOk(s, where) {
  if (!s || s.type !== 'object' || typeof s.properties !== 'object') return where + ': inputSchema must be an object schema with properties';
  for (const [k, v] of Object.entries(s.properties)) {
    const types = [].concat(v.type || []);
    if (!types.length) return where + '.' + k + ': missing type';
    if (types.some((t) => !['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'].includes(t))) return where + '.' + k + ': bad type';
    if (types.includes('array') && !v.items) return where + '.' + k + ': array without items';
  }
  for (const r of s.required || []) if (!s.properties[r]) return where + ': required "' + r + '" is not a property';
  return null;
}

cases['initialize handshake, version negotiation, tools/list with valid schemas, resources and prompts'] = async ({ h }) => {
  const dir = workdir('init');
  const c = client(dir);
  try {
    const init = await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    h.assert(init.result && init.result.protocolVersion === '2025-06-18', 'echoes a supported version');
    h.assert(init.result.serverInfo.name === 'justedit' && init.result.capabilities.tools, 'server info and capabilities');
    c.notify('notifications/initialized', {});
    const old = await c.req('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    h.assert.equal(old.result.protocolVersion, '2024-11-05', 'older version accepted');
    const fut = await c.req('initialize', { protocolVersion: '2099-01-01', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    h.assert.equal(fut.result.protocolVersion, '2025-06-18', 'unknown version → our latest');
    const tl = await c.req('tools/list', {});
    const names = tl.result.tools.map((t) => t.name);
    ['design_new', 'design_read', 'design_apply', 'design_check', 'design_render', 'design_find', 'catalog_search', 'design_make', 'design_validate', 'design_link_status', 'notes_read', 'notes_resolve']
      .forEach((n) => h.assert(names.includes(n), 'tool ' + n));
    tl.result.tools.forEach((t) => { const bad = schemaOk(t.inputSchema, t.name); h.assert(!bad, bad); h.assert(t.description && t.description.length > 40, t.name + ' has a real description'); });
    const rl = await c.req('resources/list', {});
    const uris = rl.result.resources.map((r) => r.uri);
    h.assert(uris.includes('justedit://docs/format') && uris.includes('justedit://schema/design-1.json') && uris.some((u) => /examples\/hello-world/.test(u)), 'resources: ' + uris.join(', '));
    const rr = await c.req('resources/read', { uri: 'justedit://schema/design-1.json' });
    const legacy = await c.req('resources/read', { uri: 'localeditor://schema/design-1.json' });
    h.assert.equal(legacy.result.contents[0].text, rr.result.contents[0].text, 'existing resource URLs still resolve');
    h.assert(JSON.parse(rr.result.contents[0].text).$schema, 'schema readable');
    const missing = await c.req('resources/read', { uri: 'justedit://nope' });
    h.assert(missing.error && missing.error.code === -32002, 'unknown resource is an error');
    const pl = await c.req('prompts/list', {});
    h.assert(pl.result.prompts.length >= 2, 'prompts');
    const pg = await c.req('prompts/get', { name: 'design_from_brief', arguments: { brief: 'A bake sale poster' } });
    h.assert(/bake sale/.test(pg.result.messages[0].content.text), 'prompt text');
    h.assert.equal((await c.req('ping', {})).result && 'ok', 'ok', 'ping');
  } finally { await c.close(); }
};

cases['malformed JSON-RPC is answered with proper error objects'] = async ({ h }) => {
  const dir = workdir('bad');
  const c = client(dir);
  try {
    const pe = await c.raw('{ not json', null);
    h.assert(pe.error && pe.error.code === -32700 && pe.id === null, 'parse error');
    const ir = await c.raw(JSON.stringify({ jsonrpc: '1.0', id: 7, method: 'tools/list' }), 7);
    h.assert(ir.error && ir.error.code === -32600, 'invalid request');
    const mn = await c.req('nope/nothing', {});
    h.assert(mn.error && mn.error.code === -32601, 'method not found');
    const ip = await c.req('tools/call', { name: 'no_such_tool', arguments: {} });
    h.assert(ip.error && ip.error.code === -32602, 'unknown tool → invalid params');
    const bp = await c.raw(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/list', params: [1, 2] }), 9);
    h.assert(bp.error && bp.error.code === -32602, 'array params refused');
    const badArgs = await c.call('design_read', { path: 'x.jedesign.json', colour: 'red' });
    h.assert(badArgs.isError && /Unknown argument/.test(badArgs.content[0].text), 'tool argument errors are tool results with isError');
    const batch = await c.raw(JSON.stringify([{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]), 'batch');
    h.assert(Array.isArray(batch) && batch.length === 1 && batch[0].id === 'a', 'batch: one answer for the one request');
    const still = await c.req('ping', {});
    h.assert(still.result, 'server still alive after bad input');
  } finally { await c.close(); }
};

cases['every tool end to end over stdio; render returns an image block; notes round trip'] = async ({ h }) => {
  const dir = workdir('tools');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    c.notify('notifications/initialized', {});
    let r = await c.call('design_new', { path: 'poster.jedesign.json', preset: 'instagram-portrait', name: 'Poster' });
    h.assert(!r.isError && c.data(r).file === 'poster.jedesign.json', 'design_new: ' + r.content[0].text);
    r = await c.call('catalog_search', { kind: 'fonts', query: 'display' });
    h.assert(!r.isError && c.data(r).items.length > 0, 'catalog fonts');
    r = await c.call('catalog_search', { kind: 'icons', query: 'heart', limit: 5 });
    h.assert(c.data(r).items.length > 0 && c.data(r).items.length <= 5, 'catalog icons with a limit');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [
      { op: 'page.background', background: '#14213D' },
      { op: 'add', layer: { id: 'title', type: 'text', text: 'Bake sale', font: 'Anton', size: 160, color: '#FFFFFF', x: 'center', y: 100, w: '86%', h: 240, fit: 'shrink', align: 'center' } },
      { op: 'add', layer: { id: 'badge', type: 'shape', shape: 'ellipse', fill: '#E0B354', x: 800, y: 1100, w: 200, h: 200 } }
    ], render: true });
    h.assert(!r.isError, 'design_apply: ' + r.content[0].text.slice(0, 300));
    const d = c.data(r);
    h.assert(d.applied === 3 && d.rev, 'applied with a rev');
    const img = r.content.find((x) => x.type === 'image');
    h.assert(img && img.mimeType === 'image/png' && Buffer.from(img.data, 'base64').length > 1000, 'render:true returns an image block');
    r = await c.call('design_read', { path: 'poster.jedesign.json' });
    h.assert.equal(c.data(r).outline.pages[0].layers.map((l) => l.id).join(','), 'title,badge', 'design_read outline');
    const rev = c.data(r).rev;
    r = await c.call('design_read', { path: 'poster.jedesign.json', mode: 'full' });
    h.assert(JSON.parse(c.data(r).text).format === 'justedit-design', 'design_read full');
    /* "file", as the HTTP API and the command line say it, works for "path"; a missing one says both names. */
    r = await c.call('design_read', { file: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).rev === rev, '"file" is accepted for "path": ' + r.content[0].text.slice(0, 200));
    r = await c.call('design_read', {});
    h.assert(r.isError && /"path".*"file"/.test(JSON.parse(r.content[0].text).message), 'the error names both: ' + r.content[0].text);
    /* A batch with several mistakes answers with every one of them, each at its operation; nothing is written. */
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [
      { op: 'update', id: 'titel', set: { size: 100 } },
      { op: 'update', id: 'title', set: { colour: '#FFFFFF', size: 'big' } },
      { op: 'add', layer: { id: 'neg', type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: -5, h: 10 } }
    ] });
    const bad = JSON.parse(r.content[0].text);
    const paths = (bad.errors || []).map((e) => e.path).join(' ');
    h.assert(r.isError && /Did you mean "title"/.test(bad.errors[0].message), 'a typo in an id names the layer meant: ' + r.content[0].text.slice(0, 400));
    h.assert(/\/ops\/1\/set\/size/.test(paths) && /\/ops\/1\/set\/colour/.test(paths) && /\/ops\/2\/layer\/w/.test(paths), 'every mistake, with its path: ' + paths + ' ' + r.content[0].text.slice(0, 900));
    h.assert(bad.errors.some((e) => /Did you mean "color"/.test(e.message)), 'colour → color');
    h.assert(!(bad.results || []).some((x) => x.ok), 'no operation reads as applied when nothing was written: ' + JSON.stringify(bad.results));
    r = await c.call('design_read', { path: 'poster.jedesign.json' });
    h.assert.equal(c.data(r).rev, rev, 'nothing was written');
    r = await c.call('design_find', { path: 'poster.jedesign.json', query: 'bake' });
    h.assert.equal(c.data(r).matches[0].id, 'title', 'design_find');
    r = await c.call('design_check', { path: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).problems.length === 0, 'design_check clean: ' + r.content[0].text.slice(0, 300));
    r = await c.call('design_render', { path: 'poster.jedesign.json', max_edge: 512, save_to: 'out/poster.png' });
    const block = r.content.find((x) => x.type === 'image');
    h.assert(block && block.mimeType === 'image/png', 'design_render returns an image block');
    const buf = Buffer.from(block.data, 'base64');
    h.assert.equal(h.imageInfo(buf).h, 512, 'downscaled to max_edge');
    h.assert.equal(h.imageInfo(fs.readFileSync(path.join(dir, 'root', 'out', 'poster.png'))).h, 1350, 'save_to writes full size');
    const sv = c.data(r);
    h.assert(sv.saved.length === 1 && sv.saved[0].file === path.join('out', 'poster.png') && sv.saved[0].height === 1350 && sv.saved[0].pages === 1 && sv.preview.height === 512 && sv.height === undefined, 'the saved file and the preview report their own sizes: ' + JSON.stringify(sv));
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'update', id: 'title', set: { x: 0 } }], if_rev: 'stale0000000000' });
    h.assert(r.isError && c.data(r).code === 'conflict', 'if_rev conflict');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'update', id: 'title', set: { color: '#FEFEFE' } }], if_rev: rev });
    h.assert(!r.isError, 'if_rev current works');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'remove', id: 'ghost' }] });
    h.assert(r.isError && c.data(r).errors[0].path === '/ops/0/id', 'operation errors name the op');
    r = await c.call('design_validate', { text: JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ layers: [{ id: 'x', type: 'text', text: '<script>' }] }] }) });
    h.assert(!c.data(r).ok && c.data(r).errors[0].path === '/pages/0/layers/0/text', 'design_validate text');
    r = await c.call('design_validate', { path: 'poster.jedesign.json' });
    h.assert(c.data(r).ok, 'design_validate file');
    r = await c.call('catalog_search', { kind: 'makers' });
    const maker = c.data(r).items[0];
    const values = {};
    maker.inputs.forEach((i) => { if (i.type === 'text' || i.type === 'longtext') values[i.key] = 'Hi'; });
    r = await c.call('design_make', { maker: maker.id, path: 'made.jedesign.json', values });
    h.assert(!r.isError && fs.existsSync(path.join(dir, 'root', 'made.jedesign.json')), 'design_make: ' + r.content[0].text.slice(0, 300));
    /* A note the person pinned (written into the file as the bridge does), read and resolved by the agent. */
    const f = path.join(dir, 'root', 'poster.jedesign.json');
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    doc.notes = [{ id: 'note-1', text: 'Make the badge bigger', layer: 'badge', status: 'open', by: 'person' }];
    fs.writeFileSync(f, JSON.stringify(doc, null, 2));
    r = await c.call('notes_read', { path: 'poster.jedesign.json' });
    h.assert(c.data(r).notes.length === 1 && c.data(r).notes[0].layer === 'badge', 'notes_read');
    r = await c.call('notes_resolve', { path: 'poster.jedesign.json', id: 'note-1', reply: 'Done, 260 px now' });
    h.assert(!r.isError, 'notes_resolve: ' + r.content[0].text);
    r = await c.call('notes_read', { path: 'poster.jedesign.json', status: 'all' });
    h.assert(c.data(r).notes[0].status === 'done' && c.data(r).notes[0].reply.untrusted === true && /260/.test(c.data(r).notes[0].reply.text), 'note done with reply (marked untrusted)');
    r = await c.call('design_link_status', { path: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).linked === false, 'link status without a link');
  } finally { await c.close(); }
  h.assert.equal(fs.readdirSync(path.join(dir, 'tmp')).filter((x) => x.startsWith('localeditor-engine-')).length, 0, 'engine profile removed when the client closes stdin');
};

cases['the sandbox root is enforced: traversal, absolute paths and symlink escapes are refused'] = async ({ h }) => {
  const dir = workdir('sandbox');
  fs.writeFileSync(path.join(dir, 'outside.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ layers: [] }] }));
  fs.symlinkSync(dir, path.join(dir, 'root', 'escape'), 'junction');   /* a junction on Windows needs no admin rights; the type is ignored elsewhere */
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    for (const p of ['../outside.jedesign.json', path.join(dir, 'outside.jedesign.json'), 'escape/outside.jedesign.json', 'escape/new.jedesign.json']) {
      const r = await c.call(p.endsWith('new.jedesign.json') ? 'design_new' : 'design_read', { path: p });
      h.assert(r.isError && c.data(r).code === 'sandbox', p + ' refused: ' + r.content[0].text.slice(0, 200));
    }
    h.assert(!fs.existsSync(path.join(dir, 'new.jedesign.json')), 'nothing written outside the root');
    await c.call('design_new', { path: 'x.jedesign.json' });
    const r = await c.call('design_render', { path: 'x.jedesign.json', save_to: '../x.png' });
    h.assert(r.isError && c.data(r).code === 'sandbox' && !fs.existsSync(path.join(dir, 'x.png')), 'outputs outside the root refused too');
  } finally { await c.close(); }
};

cases['stock photos: catalog_search kind photos, "stock:<id>" in design_apply, layout problems in design_check'] = async ({ h }) => {
  const dir = workdir('photos');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    let r = await c.call('catalog_search', { kind: 'photos', query: 'coffee', limit: 3 });
    const items = c.data(r).items;
    h.assert(!r.isError && items.length === 3 && items.every((i) => /^stock:/.test(i.ref) && !i.file), 'photos listed without local paths: ' + r.content[0].text.slice(0, 300));
    await c.call('design_new', { path: 'p.jedesign.json', width: 400, height: 400 });
    r = await c.call('design_apply', { path: 'p.jedesign.json', ops: [
      { op: 'add', layer: { id: 'ph', type: 'image', src: items[0].ref, fit: 'cover', x: 0, y: 0, w: 400, h: 400 } },
      { op: 'add', layer: { id: 'over', type: 'text', text: 'One', font: 'Inter', size: 40, color: '#ffffff', x: 20, y: 20, w: 200, h: 50 } },
      { op: 'add', layer: { id: 'under', type: 'text', text: 'Two', font: 'Inter', size: 40, color: '#ffffff', x: 30, y: 30, w: 200, h: 50 } }
    ] });
    h.assert(!r.isError, 'design_apply with a stock photo: ' + r.content[0].text.slice(0, 300));
    const d = JSON.parse(fs.readFileSync(path.join(dir, 'root', 'p.jedesign.json'), 'utf8'));
    h.assert(d.pages[0].layers[0].src === 'assets/stock/' + items[0].id + '.webp' && fs.existsSync(path.join(dir, 'root', 'assets', 'stock', items[0].id + '.webp')), 'copied next to the design, kept as a relative path');
    r = await c.call('design_check', { path: 'p.jedesign.json' });
    const probs = c.data(r).problems;
    h.assert(probs.some((p) => p.kind === 'text-overlap' && p.layer === 'under' && p.fix) && !probs.some((p) => p.kind === 'missing-image'), 'design_check: ' + JSON.stringify(probs));
  } finally { await c.close(); }
};

cases['design_new takes size like the command line; design_apply takes a label; design_render at full size and a PDF of every page'] = async ({ h }) => {
  const dir = workdir('args');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    c.notify('notifications/initialized', {});
    let r = await c.call('design_new', { path: 'a.ledesign.json', size: '1200x628' });
    h.assert(!r.isError, 'size WxH: ' + r.content[0].text);
    r = await c.call('design_read', { path: 'a.ledesign.json' });
    let pg = c.data(r).outline.pages[0];
    h.assert(pg.width === 1200 && pg.height === 628, 'the page is 1200×628: ' + JSON.stringify(pg).slice(0, 200));
    r = await c.call('design_new', { path: 'b.ledesign.json', size: 'instagram-portrait' });
    h.assert(!r.isError, 'size as a preset name: ' + r.content[0].text);
    r = await c.call('design_read', { path: 'b.ledesign.json' });
    pg = c.data(r).outline.pages[0];
    h.assert(pg.width === 1080 && pg.height === 1350, 'the preset size: ' + pg.width + '×' + pg.height);
    const tools = (await c.req('tools/list', {})).result.tools;
    const props = (n) => Object.keys(tools.find((t) => t.name === n).inputSchema.properties);
    h.assert(props('design_new').includes('size') && props('design_apply').includes('label') && props('design_render').includes('scale'), 'the schemas list size, label and scale');
    r = await c.call('design_apply', { path: 'a.ledesign.json', label: 'Hero block', ops: [
      { op: 'page.add', page: { id: 'two', width: 1200, height: 628, background: '#ffffff' } },
      { op: 'add', page: 0, layer: { id: 'go', type: 'text', text: 'Go', size: 60, color: '#111111', x: 40, y: 40, w: 300, link: { url: '#page-two' } } }
    ] });
    h.assert(!r.isError && c.data(r).applied === 2, 'design_apply with a label: ' + r.content[0].text.slice(0, 300));
    /* full size: scale 1 returns the page's own pixels (max_edge would downscale to 1024) */
    r = await c.call('design_render', { path: 'a.ledesign.json', scale: 1 });
    let d = c.data(r);
    h.assert(!r.isError && d.width === 1200 && d.height === 628, 'scale 1 is full size: ' + JSON.stringify(d));
    r = await c.call('design_render', { path: 'a.ledesign.json', max_edge: 2400, scale: 2 });
    d = c.data(r);
    h.assert(d.width === 2400, 'scale 2 within max_edge 2400: ' + d.width);
    r = await c.call('design_render', { path: 'a.ledesign.json' });
    h.assert.equal(c.data(r).width, 1024, 'the default is still downscaled to 1024');
    r = await c.call('design_render', { path: 'a.ledesign.json', save_to: 'a.pdf' });
    h.assert(!r.isError && c.data(r).saved.length === 1, 'saved one PDF: ' + r.content[0].text);
    const sv = c.data(r);
    h.assert(sv.saved[0].file === 'a.pdf' && sv.saved[0].pages === 2 && sv.saved[0].width === 1200 && sv.saved[0].height === 628 && sv.preview.width === 1024, 'the PDF reports its pages and size: ' + JSON.stringify(sv));
    const PL = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));
    const doc = await PL.PDFDocument.load(fs.readFileSync(path.join(dir, 'root', 'a.pdf')));
    h.assert.equal(doc.getPageCount(), 2, 'the PDF has both pages');
    const annots = doc.getPages()[0].node.Annots();
    h.assert(annots && annots.size() === 1, 'and the page link is clickable');
  } finally { await c.close(); }
};

cases['pdf_tools, design_bulk and page.sizes over stdio, inside the sandbox'] = async ({ h }) => {
  const dir = workdir('pdftools'), R = path.join(dir, 'root');
  ['invoice.pdf', 'offer-letter.pdf'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'samples', 'pdf', f), path.join(R, f)));
  fs.writeFileSync(path.join(dir, 'outside.pdf'), '%PDF-1.4\n');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    const names = (await c.req('tools/list', {})).result.tools.map((t) => t.name);
    h.assert(names.includes('pdf_tools') && names.includes('design_bulk'), names.join());
    let res = await c.call('pdf_tools', { action: 'merge', inputs: ['invoice.pdf', 'offer-letter.pdf'], out: 'all.pdf' });
    let d = c.data(res);
    h.assert(!res.isError && d.files[0].file === 'all.pdf' && d.files[0].pages === 2, JSON.stringify(d));
    res = await c.call('pdf_tools', { action: 'compress', inputs: ['all.pdf'], preset: 'email', out: 'small.pdf' });
    h.assert(!res.isError, JSON.stringify(c.data(res)));
    res = await c.call('pdf_tools', { action: 'protect', inputs: ['all.pdf'], password: 'pw-123', out: 'locked.pdf' });
    h.assert(!res.isError && !/pw-123/.test(JSON.stringify(res)), 'protect, and the password is not echoed');
    res = await c.call('pdf_tools', { action: 'merge', inputs: ['../outside.pdf', 'all.pdf'], out: 'x.pdf' });
    h.assert(res.isError && c.data(res).code === 'sandbox', JSON.stringify(c.data(res)));
    res = await c.call('pdf_tools', { action: 'merge', inputs: ['all.pdf', 'invoice.pdf'], out: '../x.pdf' });
    h.assert(res.isError && c.data(res).code === 'sandbox', 'output outside the root: ' + JSON.stringify(c.data(res)));
    res = await c.call('design_new', { path: 'cert.jedesign.json', from_example: 'certificate' });
    h.assert(!res.isError, JSON.stringify(c.data(res)));
    res = await c.call('design_bulk', { path: 'cert.jedesign.json', rows: [{ name: 'Ana' }, { name: 'Ben' }, { name: 'Chen' }], output: 'png', out: 'certs.zip', name: '{{name}}' });
    d = c.data(res);
    h.assert(!res.isError && d.count === 3 && d.file.file === 'certs.zip', JSON.stringify(d));
    res = await c.call('design_apply', { path: 'cert.jedesign.json', ops: [{ op: 'page.sizes', sizes: ['1080x1080'] }] });
    d = c.data(res);
    h.assert(!res.isError && d.results[0].pages[0].ids.recipient === 'recipient-2', JSON.stringify(d.results));
    res = await c.call('design_render', { path: 'cert.jedesign.json', page: 1, max_edge: 256 });
    h.assert(!res.isError && res.content[1].type === 'image', 'renders the new page');
  } finally { await c.close(); }
};

cases['photos_batch and catalog_search shapegen over stdio'] = async ({ h }) => {
  const dir = workdir('batch'), R = path.join(dir, 'root');
  fs.mkdirSync(path.join(R, 'shots'));
  ['travel-01.jpg', 'travel-02.jpg'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', f), path.join(R, 'shots', f)));
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let res = await c.call('photos_batch', { inputs: ['shots/travel-01.jpg', 'shots/travel-02.jpg'], recipe: 'golden-hour', fx: [{ type: 'exposure', p: { ev: 0.2 } }], max_edge: 300, format: 'jpg', out: 'edited' });
    let d = c.data(res);
    h.assert(!res.isError && d.count === 2 && d.files[0].file === path.join('edited', 'travel-01.jpg'), JSON.stringify(d));
    res = await c.call('photos_batch', { inputs: ['shots/travel-01.jpg'], recipe: 'golden-hour', out: '../out' });
    h.assert(res.isError && c.data(res).code === 'sandbox', JSON.stringify(c.data(res)));
    res = await c.call('catalog_search', { kind: 'shapegen', query: 'bauhaus' });
    d = c.data(res);
    h.assert(!res.isError && d.mixes && d.mixes[0].id === 'mix-bauhaus-burst', JSON.stringify(d).slice(0, 300));
    /* photos_cutout: the background removed on this computer (skips the run when the model file is not on disk) */
    const tools = (await c.req('tools/list', {})).result.tools.map((t) => t.name);
    h.assert(tools.indexOf('photos_cutout') >= 0, tools.join(' '));
    if (!fs.existsSync(path.join(ROOT, 'assets', 'models', 'u2netp.onnx'))) { console.log('skip: u2netp.onnx not on disk (photos_cutout run)'); return; }
    res = await c.call('photos_cutout', { inputs: ['shots/travel-01.jpg'], out: 'cut', max_edge: 400 });
    d = c.data(res);
    h.assert(!res.isError && d.files[0].file === path.join('cut', 'travel-01.png') && d.files[0].cutout && d.files[0].cutout.model === 'u2netp' && d.files[0].cutout.verdict, JSON.stringify(d).slice(0, 400));
    res = await c.call('photos_cutout', { inputs: ['shots/travel-01.jpg'], out: 'cut', model: 'nope', overwrite: true });
    h.assert(res.isError && /u2netp/.test(c.data(res).message), JSON.stringify(c.data(res)).slice(0, 300));
  } finally { await c.close(); }
};

module.exports = cases;

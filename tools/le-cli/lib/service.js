'use strict';
/* The operations every front end shares (command line, MCP server, local HTTP API, live-link bridge).
   Each returns plain JSON or throws an LEError { code, message, errors }. Designs stay warm in the engine:
   a file is (re)loaded only when its bytes changed since the last call. */
const fs = require('fs');
const path = require('path');
const { Engine } = require('./engine');
const F = require('./files');
const { LEError } = F;
const linkCore = require('./link-core');
const K = require('./kinds');

const PROBLEM_KINDS = ['overflow', 'clipped', 'off-page', 'missing-image', 'unknown-font', 'low-contrast', 'unknown-icon', 'unknown-shape', 'shrink-needs-height', 'remote-image', 'refused-path', 'text-overlap', 'covered-text', 'text-outside-shape', 'partly-off-page'];

/* Session ids are for attribution only ("by"), never authorisation: [\w-]{1,40} or nothing. */
function sessionId(v) {
  const m = /^[\w-]{1,40}$/.exec(String(v == null ? '' : v).trim());
  return m ? m[0] : '';
}
/* Render limits (S22): scale 0 < s <= 4, maxEdge 1..8192 px. NaN, zero or negative values are refused. */
const MAX_SCALE = 4, MAX_EDGE = 8192;
function renderParams(o) {
  let scale = o.scale == null || o.scale === '' ? 1 : Number(o.scale);
  if (!Number.isFinite(scale) || scale <= 0) throw new LEError('invalid', 'scale must be a number above 0 (at most ' + MAX_SCALE + ').', { errors: [{ path: 'scale', message: 'scale must be a number above 0.' }] });
  const notes = [];
  if (scale > MAX_SCALE) { notes.push({ kind: 'clamped', path: 'scale', message: 'scale ' + o.scale + ' was lowered to ' + MAX_SCALE + '.' }); scale = MAX_SCALE; }
  let maxEdge = o.maxEdge == null || o.maxEdge === '' ? MAX_EDGE : Number(o.maxEdge);
  if (!Number.isFinite(maxEdge) || maxEdge < 1) throw new LEError('invalid', 'maxEdge must be a whole number of pixels from 1 to ' + MAX_EDGE + '.', { errors: [{ path: 'maxEdge', message: 'maxEdge must be at least 1.' }] });
  if (maxEdge > MAX_EDGE) { notes.push({ kind: 'clamped', path: 'maxEdge', message: 'maxEdge ' + o.maxEdge + ' was lowered to ' + MAX_EDGE + '.' }); maxEdge = MAX_EDGE; }
  return { scale, maxEdge: Math.floor(maxEdge), notes };
}

function fail(r, fallbackCode) {
  const errors = (r && r.errors) || [];
  const first = errors[0] || {};
  throw new LEError((r && r.code) || fallbackCode || 'invalid', (first.path ? first.path + ': ' : '') + (first.message || 'The design could not be read.'), { errors, warnings: (r && r.warnings) || [] });
}

class Service {
  /* opts: { browser, transport, allowHosts, allowPaths, root, verbose, adapter } */
  constructor(opts) {
    this.opts = opts || {};
    this.sandbox = new F.Sandbox({ root: this.opts.root || null, allow: this.opts.allowPaths || [] });
    /* One model store for every page of this engine (and every other engine on the machine): verified files only. */
    this.models = this.opts.models !== undefined ? this.opts.models : Service.defaultModels(this.opts.verbose);
    this.engine = new Engine({ browser: this.opts.browser, transport: this.opts.transport, allowHosts: this.opts.allowHosts || [], verbose: this.opts.verbose, adapter: this.opts.adapter,
      maxPages: this.opts.maxPages, queueMax: this.opts.queueMax, queueWaitMs: this.opts.queueWaitMs, models: this.models });
    this.sessions = new Map(); /* session id -> { first, last, calls } (attribution and stats only) */
    this.loaded = new Map(); /* abs → { rev, srcOf } */
    this.queue = new Map(); /* abs → Promise (one operation at a time per design) */
    this.history = new Map(); /* abs → [{ rev, text, by, at }] (the last 30 versions this process saw) */
  }

  static defaultModels(verbose) {
    try { return require('./models').createStore({ log: verbose ? (m) => process.stderr.write('[models] ' + m + '\n') : undefined }); } catch (e) { return null; }
  }
  /* Records a caller's session id (X-LE-Session, LE_SESSION, MCP initialize); returns the sanitised id or ''. */
  touchSession(sid) {
    sid = sessionId(sid);
    if (!sid) return '';
    const now = new Date().toISOString();
    const s = this.sessions.get(sid) || { first: now, calls: 0 };
    s.last = now; s.calls++;
    this.sessions.delete(sid);
    this.sessions.set(sid, s);
    while (this.sessions.size > 200) this.sessions.delete(this.sessions.keys().next().value);
    return sid;
  }
  /* by: "cli:<sid>" / "mcp:<sid>" / "api:<sid>" when a session id is known, else the caller's own label. */
  static by(kind, sid, fallback) {
    sid = sessionId(sid);
    return sid ? (/^(cli|mcp|api|link)$/.test(kind) ? kind : 'agent') + ':' + sid : (fallback || 'agent');
  }
  stats() {
    const sessions = [...this.sessions.entries()].reverse().slice(0, 50).map(([id, v]) => ({ id, first: v.first, last: v.last, calls: v.calls }));
    return Object.assign({ ok: true, files: this.queue.size, loaded: this.loaded.size, sessions }, { engine: this.engine.stats() });
  }

  /* ---------- versions: what changed since a revision ---------- */
  /* text: the normalised form (what diffs compare); rev: the revision of the bytes on disk, when they differ from it. */
  remember(abs, text, by, rev) {
    if (typeof text !== 'string') return;
    const nrev = F.rev(text);
    rev = rev || nrev;
    const list = this.history.get(abs) || [];
    if (list.length && (list[list.length - 1].rev === rev || list[list.length - 1].nrev === nrev)) return;
    list.push({ rev, nrev, text, by: by || 'file', at: new Date().toISOString() });
    while (list.length > 30) list.shift();
    this.history.set(abs, list);
  }
  /* Layer-level changes between two texts: [{ page, layer, change: added|removed|changed|moved, fields }] and page changes. */
  static changeList(aText, bText) {
    let a, b;
    try { a = JSON.parse(aText); b = JSON.parse(bText); } catch (e) { return []; }
    const out = [];
    for (const op of linkCore.diff(a, b)) {
      if (op.op === 'add') out.push({ page: op.page, layer: op.layer && op.layer.id, change: 'added' });
      else if (op.op === 'remove') out.push({ layer: op.id, change: 'removed' });
      else if (op.op === 'update') out.push({ layer: op.id, change: 'changed', fields: Object.keys(op.set || {}) });
      else if (op.op === 'move') out.push({ layer: op.id, change: 'moved' });
      else if (op.op === 'page.update') out.push({ page: op.page, change: 'page', fields: Object.keys(op.set || {}) });
      else if (op.op === 'page.add' || op.op === 'page.remove' || op.op === 'page.move') out.push({ page: op.page != null ? op.page : op.index, change: op.op });
      else if (op.op === 'doc.update') out.push({ change: 'document', fields: Object.keys(op.set || {}) });
    }
    return out;
  }
  /* changes(file, sinceRev) → { ok, rev, since, known, steps: [{ rev, by, at, changes }], changes } (changes: all steps together). */
  async changes(file, since) {
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      const o = await this.open(abs);
      if (o.state.normalized) this.remember(abs, o.state.normalized, 'file', o.rev);
      return Object.assign({ ok: true, file: abs }, this.changesSince(abs, String(since || ''), o.rev));
    });
  }
  changesSince(abs, since, rev) {
    const list = this.history.get(abs) || [];
    let i = -1;
    list.forEach((x, k) => { if (x.rev === since || x.nrev === since) i = k; });
    const last = list[list.length - 1];
    if (!since || since === rev || (last && last.nrev === since && i === list.length - 1)) return { rev, since, known: true, steps: [], changes: [] };
    if (i < 0) return { rev, since, known: false, steps: [], changes: [], message: 'Revision ' + since + ' is older than this server remembers (or was never seen). Read the whole design again.' };
    const steps = [];
    for (let k = i + 1; k < list.length; k++) steps.push({ rev: list[k].rev, by: list[k].by, at: list[k].at, changes: Service.changeList(list[k - 1].text, list[k].text) });
    return { rev, since, known: true, steps, changes: Service.changeList(list[i].text, list[list.length - 1].text) };
  }
  async close() { await this.engine.close(); }

  /* Serialises operations per file, and keeps the file's engine page for the whole operation (so a page is never
     reused for another design between open() and the call that follows it). */
  exclusive(abs, fn) {
    const prev = this.queue.get(abs) || Promise.resolve();
    this.engine.want(abs, 1);
    const next = prev.catch(() => {}).then(() => this.engine.hold(abs, () => fn())).finally(() => this.engine.want(abs, -1));
    const tail = next.then(() => {}, () => {});
    this.queue.set(abs, tail);
    tail.then(() => { if (this.queue.get(abs) === tail) this.queue.delete(abs); });
    return next;
  }

  /* ---------- loading ---------- */
  async loadText(key, text, designFile, extraRefs) {
    let doc;
    try { doc = JSON.parse(text); } catch (e) { throw new LEError('invalid', 'This is not valid JSON: ' + String(e.message).slice(0, 160), { errors: [{ path: '', message: 'This is not valid JSON: ' + String(e.message).slice(0, 160) }] }); }
    const refs = F.imageRefs(doc).concat(extraRefs || []);
    const img = designFile ? F.collectImages(this.sandbox, designFile, refs) : { files: {}, notes: [] };
    const r = await this.engine.call(key, 'load', { text, files: img.files, allowHosts: this.engine.opts.allowHosts });
    if (!r || !r.ok) fail(r);
    r.text = K.keepIds(r.text, text);
    r.problems = (r.problems || []).concat(img.notes.filter((n) => n.kind === 'refused-path'));
    r.fileNotes = img.notes;
    return r;
  }
  /* Opens a design file in its warm page; reloads only if the bytes changed. */
  async open(file) {
    const abs = this.sandbox.file(file, 'the design');
    const text = F.readDesign(abs);
    const rev = F.rev(text);
    const have = this.loaded.get(abs);
    if (have && have.rev === rev && this.engine.has(abs) && have.gen === this.engine.gen(abs)) return { abs, text, rev, state: have, warm: true };
    const r = await this.loadText(abs, text, abs);
    const state = { gen: this.engine.gen(abs), rev, srcOf: r.srcOf, problems: r.problems, warnings: r.warnings, remote: r.remote, normalized: r.text, fileNotes: r.fileNotes };
    this.loaded.set(abs, state);
    this.remember(abs, r.text, 'file', rev);
    return { abs, text, rev, state, warm: false, load: r };
  }

  /* ---------- commands ---------- */
  async newDesign(file, o) {
    o = o || {};
    const abs = this.sandbox.file(K.newName(file), 'the new design');
    if (fs.existsSync(abs) && !o.force) throw new LEError('exists', abs + ' already exists (use --force to replace it).');
    let text;
    if (o.from) {
      const ex = K.example(o.from);
      /* A copy is a new file: it gets the new ids even when the original is an older file. */
      text = K.keepIds(ex ? fs.readFileSync(ex, 'utf8') : F.readDesign(this.sandbox.file(o.from, '--from')), null);
    } else {
      let w = 1080, h = 1080;
      if (o.size) {
        const m = /^(\d{2,5})\s*[x×]\s*(\d{2,5})$/i.exec(String(o.size));
        if (!m) throw new LEError('invalid', '--size is WIDTHxHEIGHT in pixels, e.g. 1080x1350.');
        w = Number(m[1]); h = Number(m[2]);
      } else if (o.preset) {
        const sizes = await this.catalog('sizes', '');
        const want = String(o.preset).toLowerCase();
        const hit = sizes.items.find((s) => s.id === want || s.preset === want) || sizes.items.find((s) => s.preset.indexOf(want) >= 0);
        if (!hit) throw new LEError('invalid', 'Unknown preset "' + o.preset + '". See: justedit catalog sizes');
        w = hit.width; h = hit.height;
      }
      text = JSON.stringify({ format: K.files.KINDS.design.id, version: 1, name: o.name || K.stem(path.basename(abs)), pages: [{ id: 'page-1', width: w, height: h, background: o.background || '#ffffff', layers: [] }] });
    }
    if (o.name && o.from) { const d = JSON.parse(text); d.name = o.name; text = JSON.stringify(d); }
    const r = await this.loadText(abs, text, o.from ? null : abs);
    F.writeAtomic(abs, r.text);
    this.loaded.set(abs, { gen: this.engine.gen(abs), rev: F.rev(r.text), srcOf: r.srcOf, problems: r.problems, warnings: r.warnings, remote: r.remote, normalized: r.text });
    return { ok: true, file: abs, rev: F.rev(r.text), pages: r.pages, problems: r.problems };
  }

  async validate(files) {
    const out = [];
    for (const f of files) {
      let abs;
      try {
        abs = f === '-' ? '-' : this.sandbox.file(f, 'the design');
        const text = f === '-' ? fs.readFileSync(0, 'utf8') : F.readDesign(abs);
        let doc = null;
        try { doc = JSON.parse(text); } catch (e) { out.push({ file: f, ok: false, errors: [{ path: '', message: 'This is not valid JSON: ' + String(e.message).slice(0, 160) }], warnings: [] }); continue; }
        const img = abs === '-' ? { files: {}, notes: [] } : F.collectImages(this.sandbox, abs, F.imageRefs(doc));
        const r = await this.engine.call('validate', 'validate', { text, files: img.files });
        out.push({ file: f, ok: !!r.ok, errors: r.errors || [], warnings: (r.warnings || []).concat(img.notes), problems: (r.problems || []).concat(img.notes.filter((n) => n.kind === 'refused-path')), remote: r.remote || [] });
      } catch (e) {
        out.push({ file: f, ok: false, errors: e.errors || [{ path: '', message: e.message }], warnings: [] });
      }
    }
    return { ok: out.every((x) => x.ok), files: out };
  }

  /* The brand a design follows: an explicit brand file, else the design's own "brand" (a path next to it, or inline).
     → null | { source, text } (text: null for an inline brand, which the engine already holds). */
  resolveBrand(abs, text, brandFile) {
    if (brandFile) { const b = this.sandbox.file(brandFile, 'the brand file'); return { source: b, text: F.readDesign(b) }; }
    let doc = null;
    try { doc = JSON.parse(text); } catch (e) { return null; }
    if (doc && typeof doc.brand === 'string') {
      const r = this.sandbox.image(abs, doc.brand);
      if (r.error) throw new LEError(r.missing ? 'not-found' : 'sandbox', r.missing ? 'The brand file "' + doc.brand + '" named by the design was not found next to it.' : 'The brand file "' + doc.brand + '" must be in the design\'s folder (or pass --brand).');
      return { source: r.abs, text: F.readDesign(r.abs) };
    }
    return doc && doc.brand && typeof doc.brand === 'object' ? { source: 'inline', text: null } : null;
  }
  /* check(file, { brand?, brandOnly? }): lint problems, plus brand problems (each with a "fix" operation) when the design
     names a brand or one is given. */
  async check(file, opt) {
    opt = opt || {};
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      const o = await this.open(abs);
      let problems = opt.brandOnly ? [] : (o.state.problems || []);
      const out = { ok: true, file: abs, rev: o.rev, problems, warnings: (o.state.warnings || []).filter((w) => PROBLEM_KINDS.indexOf(w.kind) < 0 && !/^brand-/.test(w.kind)), remote: o.state.remote || [] };
      const b = this.resolveBrand(abs, o.text, opt.brand);
      if (opt.brandOnly && !b) throw new LEError('not-found', 'This design names no brand. Pass --brand <brand.jebrand.json>, or add "brand": "brand.jebrand.json" to the design.');
      if (b) {
        const r = await this.engine.call(abs, 'brand', { brand: b.text });
        if (!r.ok) fail(r);
        out.problems = problems = problems.concat(r.problems || []);
        out.brand = { source: b.source, name: r.brand ? r.brand.name : null, summary: r.summary || '' };
        out.fixes = r.fixes || [];
        if (r.notes && r.notes.length) out.warnings = out.warnings.concat(r.notes);
      }
      out.ok = problems.length === 0;
      return out;
    });
  }
  /* diff(a, b, { pixels?, page? }) → what changed from design a to design b, by page and layer id; with pixels, also a
     picture per page that marks the pixels that differ. Both files are compared in their normalised form. */
  async diff(a, b, o) {
    o = o || {};
    const B = require('./build');
    const A = await this.show(a, { full: true }), Z = await this.show(b, { full: true });
    const da = JSON.parse(A.text), db = JSON.parse(Z.text);
    const ops = linkCore.diff(da, db);
    const out = Object.assign({ ok: true, a: A.file, b: Z.file }, B.describe(da, db, ops), { ops });
    if (o.pixels) {
      const n = Math.min(da.pages.length, db.pages.length);
      out.pixels = [];
      for (let i = 0; i < n; i++) {
        if (o.page != null && Number(o.page) !== i) continue;
        const edge = (d) => 1024 / Math.max(d.pages[i].width, d.pages[i].height, 1024);
        const ra = await this.render(a, { page: i, format: 'png', scale: edge(da) }), rb = await this.render(b, { page: i, format: 'png', scale: edge(db) });
        const r = await this.engine.call('validate', 'pixelDiff', { a: ra.pages[0].data, b: rb.pages[0].data }, 120000);
        if (!r.ok) fail(r);
        out.pixels.push({ page: i, changed: r.changed, total: r.total, share: r.share, sameSize: r.sameSize, width: r.width, height: r.height, data: r.data });
      }
      if (out.pixels.some((p) => p.changed > 0)) out.same = false;
    }
    return out;
  }
  /* Reads and checks a brand file on its own: the normalised brand and a short summary for an agent. */
  async brandRead(file) {
    const abs = this.sandbox.file(file, 'the brand file');
    const r = await this.engine.call('validate', 'brand', { brand: F.readDesign(abs), only: true });
    if (!r.ok) fail(r);
    return { ok: true, file: abs, brand: r.brand, summary: r.summary, warnings: r.notes || [] };
  }
  /* Brand problems only; { fix: true } applies every suggested fix in one batch and checks again. */
  async brandCheck(file, opt) {
    opt = opt || {};
    let r = await this.check(file, { brand: opt.brand, brandOnly: true });
    if (opt.fix && r.fixes && r.fixes.length) {
      const fixes = r.fixes;
      const ap = await this.apply(file, fixes, { label: 'Brand fixes', partial: true });
      r = await this.check(file, { brand: opt.brand, brandOnly: true });
      r.fixed = ap.applied; r.written = ap.written;
    }
    return r;
  }

  async show(file, o) {
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      const op = await this.open(abs);
      const r = await this.engine.call(abs, 'state', { full: !!(o && o.full) });
      if (!r.ok) fail(r);
      return Object.assign({ ok: true, file: abs, rev: op.rev, mode: r.mode }, (o && o.full) ? { text: K.keepIds(r.text, op.text) } : { outline: r.outline }, { problems: r.problems });
    });
  }

  /* pdf(action, inputs, { out, ...opts }): the PDF Studio's tools on files (merge, split, extract, delete, rotate,
     compress, fill, watermark, sign, protect, unlock, ocr, info). Every path goes through the sandbox. */
  async pdf(action, inputs, o) {
    o = Object.assign({}, o || {});
    const ACTIONS = ['info', 'merge', 'split', 'extract', 'delete', 'rotate', 'compress', 'fill', 'watermark', 'sign', 'protect', 'unlock', 'ocr'];
    if (!ACTIONS.includes(action)) {
      const w = String(action || '').toLowerCase(), near = ACTIONS.find((a) => a.slice(0, 3) === w.slice(0, 3)) || ACTIONS.find((a) => a.length > 2 && [...a].sort().join('') === [...w].sort().join(''));
      throw new F.LEError('invalid', 'Unknown PDF action "' + action + '". Actions: ' + ACTIONS.join(', ') + '.' + (near ? ' Did you mean "' + near + '"?' : ''));
    }
    if (!Array.isArray(inputs) || !inputs.length) throw new F.LEError('invalid', 'Give the PDF file(s) to work on.');
    if (inputs.length > 100) throw new F.LEError('too-large', 'At most 100 files at a time.');
    let total = 0;
    const files = inputs.map((p, i) => {
      const abs = this.sandbox.input(p, 'input ' + (i + 1));
      let st;
      try { st = fs.statSync(abs); } catch (e) { throw new F.LEError('not-found', 'There is no file ' + p + '.'); }
      if (st.size > 80 * 1024 * 1024) throw new F.LEError('too-large', p + ' is over 80 MB.');
      total += st.size;
      if (total > 200 * 1024 * 1024) throw new F.LEError('too-large', 'The inputs are over 200 MB together.');
      const buf = fs.readFileSync(abs);
      const isPdf = buf.slice(0, 5).toString('latin1') === '%PDF-';
      const isPic = (buf[0] === 0x89 && buf[1] === 0x50) || (buf[0] === 0xFF && buf[1] === 0xD8);
      if (!isPdf && !(action === 'sign' && i === 1 && isPic)) throw new F.LEError('invalid', p + ' is not a PDF' + (action === 'sign' && i === 1 ? ', PNG or JPEG' : '') + '.');
      return { name: path.basename(abs), data: buf.toString('base64') };
    });
    const out = o.out; delete o.out;
    const t0 = Date.now();
    const r = await this.engine.call('pdf-tools', 'pdf', { action, files, opts: o }, 600000);
    if (!r.ok) fail(r);
    const written = [];
    if (r.outputs.length) {
      if (!out) throw new F.LEError('invalid', 'Give "out": where to write the result' + (r.outputs.length > 1 ? 's (a folder, or a name like parts.pdf that becomes parts-1.pdf, parts-2.pdf …)' : ' (a .pdf path)') + '.');
      r.outputs.forEach((x, i) => {
        let target = out;
        if (r.outputs.length > 1) target = /\.pdf$/i.test(out) ? out.replace(/\.pdf$/i, '-' + (i + 1) + '.pdf') : path.join(out, x.name);
        const abs = this.sandbox.file(target, 'the output');
        if (inputs.some((p) => this.sandbox.input(p) === abs) && !o.overwrite) throw new F.LEError('exists', 'The output would overwrite the input ' + target + '. Choose another name (or overwrite: true).');
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, Buffer.from(x.data, 'base64'));
        written.push({ file: abs, bytes: x.bytes, pages: x.pages });
      });
    }
    return { ok: true, action, files: written, report: r.report, ms: Date.now() - t0 };
  }
  /* bulk(file, { rows | csv, output: png|jpg|pdf|designs, name, out }): Create many. One design per row, written as a zip
     (png, jpg, designs) or one PDF. The design's fields are its {{key}} texts and bound layers (docs/VARIABLES.md). */
  async bulk(file, o) {
    o = Object.assign({}, o || {});
    const abs = this.sandbox.file(file, 'the design');
    if (o.csvFile) {
      const c = this.sandbox.input(o.csvFile, 'the CSV');
      try { o.csv = fs.readFileSync(c, 'utf8'); } catch (e) { throw new F.LEError('not-found', 'There is no file ' + o.csvFile + '.'); }
      delete o.csvFile;
    }
    if (o.csv == null && !Array.isArray(o.rows)) throw new F.LEError('invalid', 'Give the rows: "rows": [{ "name": "Ana" }, …], "csv" text, or a CSV file.');
    const output = o.output || 'pdf';
    if (!['png', 'jpg', 'pdf', 'designs'].includes(output)) throw new F.LEError('invalid', '"output" is png, jpg, pdf or designs (a zip of .jedesign.json files). To add the rows as pages of this design, use apply with {"op":"bulk.create"} in the studio.');
    o.output = output;
    const out = o.out; delete o.out;
    if (!out && !o.dryRun) throw new F.LEError('invalid', 'Give "out": where to write the result (' + (output === 'pdf' ? 'a .pdf file' : 'a .zip file') + ').');
    return this.exclusive(abs, async () => {
      await this.open(abs);
      const t0 = Date.now();
      const r = await this.engine.call(abs, 'bulk', o, 600000);
      if (!r.ok) fail(r);
      const res = { ok: true, rows: r.rows, count: r.count, mapping: r.mapping, problems: r.problems, skipped: r.skipped, warnings: r.warnings, ms: Date.now() - t0 };
      if (r.file && out) {
        const target = this.sandbox.file(out, 'the output');
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(r.file.data, 'base64'));
        res.file = { file: target, bytes: r.bytes, type: r.file.type };
      }
      if (o.dryRun) res.dryRun = true;
      return res;
    });
  }

  /* batch(inputs, { recipe, strength, fx, ops, format, maxEdge, quality, out }): the Batch wizard headless. Each photo gets
     the same look and is written to the out folder under its own name (and the new extension). */
  async batch(inputs, o) {
    o = Object.assign({}, o || {});
    if (!Array.isArray(inputs) || !inputs.length) throw new F.LEError('invalid', 'Give the photos to edit.');
    inputs = this.photoList(inputs);
    if (inputs.length > 500) throw new F.LEError('too-large', 'At most 500 photos at a time.');
    if (!o.recipe && !(o.fx && o.fx.length) && !(o.ops && o.ops.length) && !o.maxEdge && !o.format) throw new F.LEError('invalid', 'Nothing to do: give a "recipe" (catalog recipes), "fx" entries (catalog fx), "ops", or a new "format" / "maxEdge".');
    if (o.format && !['jpg', 'jpeg', 'png', 'webp'].includes(o.format)) throw new F.LEError('invalid', '"format" is jpg, png or webp (or leave it out to keep each photo\'s own).');
    if (o.background != null && !/^#[0-9a-f]{3,8}$/i.test(String(o.background))) throw new F.LEError('invalid', '"background" is a colour like #FFFFFF (leave it out for a see-through background behind a cut-out).');
    if (!o.out) throw new F.LEError('invalid', 'Give "out": the folder to write the edited photos to.');
    const outDir = this.sandbox.file(o.out, 'the output folder');
    const abs = inputs.map((p, i) => {
      const a = this.sandbox.input(p, 'photo ' + (i + 1));
      let st; try { st = fs.statSync(a); } catch (e) { throw new F.LEError('not-found', 'There is no file ' + p + '.'); }
      if (st.size > 80 * 1024 * 1024) throw new F.LEError('too-large', p + ' is over 80 MB.');
      if (!/\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(a)) throw new F.LEError('invalid', p + ' is not a photo (JPEG, PNG, WebP, GIF, AVIF, BMP).');
      return a;
    });
    fs.mkdirSync(outDir, { recursive: true });
    const t0 = Date.now(), files = [], failed = [], used = new Set();
    for (const a of abs) {
      const r = await this.engine.call('batch-photos', 'batchPhoto', { name: path.basename(a), data: fs.readFileSync(a).toString('base64'), recipe: o.recipe, strength: o.strength, fx: o.fx, ops: o.ops, format: o.format, maxEdge: o.maxEdge, quality: o.quality, background: o.background }, 600000);
      if (!r.ok) {
        failed.push({ file: path.basename(a), code: r.code, message: (r.errors && r.errors[0] && r.errors[0].message) || 'failed' });
        /* A missing model fails every photo the same way: say it once. */
        if (o.stopOnError || r.code === 'model-missing') break;
        continue;
      }
      let name = path.basename(a).replace(/\.[a-z0-9]+$/i, '') + '.' + r.format;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = path.basename(a).replace(/\.[a-z0-9]+$/i, '') + '-' + n + '.' + r.format;
      used.add(name.toLowerCase());
      const target = this.sandbox.file(path.join(outDir, name), 'the output');
      if (abs.includes(target) && !o.overwrite) { failed.push({ file: path.basename(a), code: 'exists', message: 'The output would overwrite the photo itself; write to another folder.' }); continue; }
      fs.writeFileSync(target, Buffer.from(r.data, 'base64'));
      files.push({ file: target, width: r.width, height: r.height, bytes: r.bytes, cutout: r.cutout, warning: r.warning });
    }
    return { ok: !failed.length, partial: failed.length > 0 && files.length > 0, count: files.length, files, failed, ms: Date.now() - t0 };
  }

  /* Photos given as files, a folder (its photos, not sub-folders) or a pattern with * and ? in the file name
     ("shots/*.jpg": shells that do not expand patterns, like PowerShell and cmd, pass it as it is). */
  photoList(inputs) {
    const PHOTO = /\.(jpe?g|png|webp|gif|avif|bmp)$/i, out = [];
    for (const p of inputs) {
      const s = String(p);
      if (/[*?]/.test(path.basename(s)) && !/[*?]/.test(path.dirname(s))) {
        const dir = this.sandbox.input(path.dirname(s) || '.', 'the folder of ' + s);
        const re = new RegExp('^' + path.basename(s).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
        let names = []; try { names = fs.readdirSync(dir); } catch (e) { throw new F.LEError('not-found', 'There is no folder ' + path.dirname(s) + '.'); }
        const hit = names.filter((n) => re.test(n) && PHOTO.test(n)).sort().map((n) => path.join(path.dirname(s), n));
        if (!hit.length) throw new F.LEError('not-found', 'No photo matches ' + s + '.');
        out.push(...hit);
        continue;
      }
      let st = null; try { st = fs.statSync(this.sandbox.input(s, 'a photo')); } catch (e) { st = null; }
      if (st && st.isDirectory()) {
        const hit = fs.readdirSync(this.sandbox.input(s, 'a folder')).filter((n) => PHOTO.test(n)).sort().map((n) => path.join(s, n));
        if (!hit.length) throw new F.LEError('not-found', 'The folder ' + s + ' has no photos (JPEG, PNG, WebP, GIF, AVIF, BMP).');
        out.push(...hit);
      } else out.push(s);
    }
    return out;
  }

  /* cutout(photos, { out, model, matte, box, format, background, maxEdge, quality, ops }): removes the background of each
     photo on this computer (the studio's own remover; the model comes from the local store) and writes a PNG with a
     see-through background (or on "background"). Each file carries the cut-out's report: model, coverage, verdict,
     issues, next. "ops": more operations on the layer "photo" after the cut-out (cutout.clean, cutout.refine …). */
  async cutout(inputs, o) {
    o = Object.assign({}, o || {});
    const op = { op: 'image.cutout', id: 'photo' };
    if (o.model != null) op.model = o.model;
    if (o.matte != null) op.matte = !!o.matte;
    if (o.box != null) { op.box = o.box; op.units = o.units || 'page'; /* the page is the photo, so page units are its pixels */ }
    const more = Array.isArray(o.ops) ? o.ops : [];
    return this.batch(inputs, { out: o.out, ops: [op].concat(more), format: o.format || 'png', background: o.background, maxEdge: o.maxEdge, quality: o.quality, overwrite: o.overwrite, stopOnError: o.stopOnError });
  }

  async find(file, query) {
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      const op = await this.open(abs);
      const r = await this.engine.call(abs, 'find', { query });
      if (!r.ok) fail(r);
      return { ok: true, file: abs, rev: op.rev, query, matches: r.matches };
    });
  }

  async render(file, o) {
    o = o || {};
    renderParams(o);
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      await this.open(abs);
      const t0 = Date.now();
      let AS = null;
      try { AS = require('./assets'); } catch (x) { AS = null; }
      const miss0 = AS ? AS.missedCount() : 0;
      const page = o.page == null ? (o.format === 'pdf' ? 'all' : 0) : (o.page === 'all' ? 'all' : (/^\d+$/.test(String(o.page)) ? Number(o.page) : String(o.page)));
      const rp = renderParams(o);
      const r = await this.engine.call(abs, 'render', { page, scale: rp.scale, format: o.format || 'png', maxEdge: rp.maxEdge, transparent: !!o.transparent, quality: o.quality }, 180000);
      if (!r.ok) fail(r);
      if (rp.notes.length) r.warnings = (r.warnings || []).concat(rp.notes);
      /* Heavy files (fonts, photos) the server could not supply during this render: the picture used a fallback. */
      const missed = AS ? AS.missedSince(miss0) : [];
      const seen = new Set();
      for (const m of missed) {
        if (seen.has(m.key)) continue;
        seen.add(m.key);
        const font = /^assets\/fonts\//.test(m.key);
        r.warnings = (r.warnings || []).concat({ code: 'asset-missing', path: m.key,
          message: (font ? 'A font file was not available, so a fallback font was drawn: ' : 'A file was not available, so it is missing from the picture: ') + m.key +
            (m.code === 'asset-missing' ? ' (offline). Fetch it with: justedit assets pull ' + m.key + ' (without --offline / LE_OFFLINE=1)' : ' (' + m.code + '). Retry, or fetch it with: justedit assets pull ' + m.key) });
      }
      r.ms = Date.now() - t0;
      return r;
    });
  }
  /* Writes render output: -o out.png → out.png (one page) or out-<n>.png (several). */
  writeRender(r, out, format) {
    const files = [];
    const ext = { png: '.png', jpg: '.jpg', jpeg: '.jpg', webp: '.webp', pdf: '.pdf' }[format || 'png'];
    r.pages.forEach((p) => {
      let target = out;
      if (r.pages.length > 1) target = out.replace(/(\.[a-z0-9]+)?$/i, (m) => '-' + p.index + (m || ext));
      const abs = this.sandbox.file(target, 'the output');
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, Buffer.from(p.data, 'base64'));
      files.push({ file: abs, page: p.index, width: p.width, height: p.height, bytes: p.bytes, mime: p.mime, pages: p.pages });
    });
    return files;
  }

  /* apply(file, ops, { dryRun, partial, ifRev, label }) — the same operations as LEAgent.apply. */
  async apply(file, ops, o) {
    o = o || {};
    const abs = this.sandbox.file(file, 'the design');
    return this.exclusive(abs, async () => {
      const t0 = Date.now();
      const op = await this.open(abs);
      if (o.ifRev && o.ifRev !== op.rev) {
        const ch = this.changesSince(abs, String(o.ifRev), op.rev);
        throw new LEError('conflict', 'The design changed since revision ' + o.ifRev + ' (it is now ' + op.rev + '). ' + (ch.known ? '"changes" lists what changed; read it again and retry.' : 'Read it again and retry.'), { rev: op.rev, changes: ch.known ? ch.changes : undefined, steps: ch.known ? ch.steps.map((x) => ({ rev: x.rev, by: x.by, changes: x.changes })) : undefined });
      }
      /* "src": "stock:<id>" → the photo copied next to the design, written as its relative path. */
      let stockFiles = null;
      if (JSON.stringify(ops).indexOf('"stock:') >= 0) {
        await require('./photos').prefetch(require('./photos').refsIn(ops));
        const st = require('./photos').rewriteOps(ops, abs, this.sandbox, { dryRun: !!o.dryRun });
        if (st.errors.length) throw new LEError('not-found', st.errors[0].path + ': ' + st.errors[0].message, { errors: st.errors });
        ops = st.ops;
        stockFiles = st.files;
      }
      const img = F.collectImages(this.sandbox, abs, F.opsImageRefs(ops).filter((x) => !stockFiles || !stockFiles[x.src]));
      for (const rel of Object.keys(stockFiles || {})) img.files[rel] = fs.readFileSync(stockFiles[rel]).toString('base64');
      /* A cut-out without a mask runs the remover model in the engine: give it time (first load of a model included). */
      const cutting = (Array.isArray(ops) ? ops : [ops]).some((x) => x && typeof x === 'object' && /^(image\.cutout|text\.behind)$/.test(String(x.op)) && x.mask == null);
      const r = await this.engine.call(abs, 'apply', { ops, files: img.files, partial: !!o.partial, dryRun: !!o.dryRun, label: o.label }, cutting ? 600000 : undefined);
      if (!r || !r.ok) {
        const errs = (r && r.errors) || [];
        const head = errs[0] ? (errs[0].path ? errs[0].path + ': ' : '') + errs[0].message : 'The operations were refused.';
        /* Nothing was written: no operation may read as applied. */
        const results = (r && r.results || []).map((x) => (x && x.ok ? Object.assign({}, x, { ok: false, code: 'not-applied' }) : x));
        throw new LEError((r && r.code) || 'invalid', head + (errs.length > 1 ? ' (and ' + (errs.length - 1) + ' more: see "errors")' : ''), { errors: errs, warnings: (r && r.warnings) || undefined, results });
      }
      /* A file edited in place keeps the "format" it had, whatever the operations brought with them. */
      r.text = K.keepIds(r.text, op.text);
      const rev = F.rev(r.text);
      const changed = r.text !== op.text;
      const by = o.by || Service.by(o.kind, o.session, 'agent');
      if (!o.dryRun && changed) {
        /* One writer per file across processes; the bytes on disk must still be the ones this apply started from. */
        await F.withFileLock(abs, async () => {
          let now = null;
          try { now = F.rev(F.readDesign(abs)); } catch (e) { now = null; }
          if (now !== op.rev) {
            this.loaded.delete(abs);
            throw new LEError('conflict', 'The design changed on disk while these operations ran (it is now ' + now + '). Read it again and retry.', { rev: now || undefined });
          }
          F.writeAtomic(abs, r.text);
        });
      }
      if (!o.dryRun) { this.loaded.set(abs, { gen: this.engine.gen(abs), rev, srcOf: r.srcOf, problems: r.problems, warnings: r.warnings, remote: r.remote, normalized: r.text }); this.remember(abs, r.text, by); }
      const failed = r.errors && r.errors.length ? r.errors : undefined;
      return {
        ok: true, file: abs, dryRun: !!o.dryRun, written: !o.dryRun && changed, rev: o.dryRun ? op.rev : rev, previousRev: op.rev, applied: r.applied,
        /* partial: true with failures → say so before anything else, so a caller that only reads "ok" is not misled. */
        partial: failed ? true : undefined, failedCount: failed ? failed.length : undefined, failed,
        results: r.results, problems: r.problems, newProblems: r.newProblems, warnings: r.opWarnings && r.opWarnings.length ? r.opWarnings : undefined, mode: r.mode, ms: Date.now() - t0,
        text: o.returnText ? r.text : undefined
      };
    });
  }

  async catalog(kind, query, o) {
    /* Stock photos are read from the manifest here: no browser needed. { use: design } copies one next to that design. */
    if (kind === 'photos' || kind === 'photo' || kind === 'stock') {
      const P = require('./photos');
      if (o && o.use) await P.prefetch([String(query || '').trim()]).catch((e) => { if (e.code !== 'not-found') throw e; });
      if (o && o.use) return Object.assign({ kind: 'photos', query: query || '' }, P.use(query, this.sandbox.file(o.use, 'the design'), this.sandbox));
      return Object.assign({ kind: 'photos', query: query || '' }, P.search(query, { limit: (o && o.limit) || 40 }));
    }
    const r = await this.engine.call('catalog', 'catalog', { kind, query: query || '', limit: (o && o.limit) || 60 });
    if (!r.ok) fail(r);
    if (query && Array.isArray(r.items) && !r.items.length && !r.effect && !r.schema && !r.actions && kind !== 'icons') r.near = await this.nearest(kind, query).catch(() => []);
    return Object.assign({ kind, query: query || '' }, r);
  }
  /* The catalogue entries whose names come nearest to words that matched nothing (at most 6). */
  async nearest(kind, query) {
    const r = await this.engine.call('catalog', 'catalog', { kind, query: '', limit: 1000 });
    const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
    const want = words(query);
    if (!r.ok || !want.length) return [];
    const score = (i) => {
      const have = words([i.id, i.preset, i.family, i.name, i.group, i.category, i.width ? i.width + 'x' + i.height : ''].join(' '));
      return want.reduce((t, w) => t + Math.max(0, ...have.map((h) => (h === w ? 3 : w.length > 2 && h.length > 2 && (h.startsWith(w) || w.startsWith(h)) ? 2 : w.length > 3 && F.editDistance(h, w) <= 2 ? 1 : 0))), 0);
    };
    return (r.items || []).map((i) => [score(i), i]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]);
  }

  async make(id, values, out, o) {
    o = o || {};
    const abs = this.sandbox.file(K.newName(out), 'the new design');
    if (fs.existsSync(abs) && !o.force) throw new LEError('exists', abs + ' already exists (use --force to replace it).');
    const r = await this.engine.call('make', 'make', { id, values: values || {}, style: o.style, size: o.size });
    if (!r.ok) fail(r);
    const loaded = await this.loadText(abs, K.keepIds(r.text, null), abs);
    F.writeAtomic(abs, loaded.text);
    this.loaded.set(abs, { gen: this.engine.gen(abs), rev: F.rev(loaded.text), srcOf: loaded.srcOf, problems: loaded.problems, warnings: loaded.warnings, remote: loaded.remote, normalized: loaded.text });
    return { ok: true, file: abs, maker: id, rev: F.rev(loaded.text), problems: loaded.problems, warnings: r.warnings };
  }

  /* convert: design file (.jedesign.json) ↔ design pack (.jepack), old names included; images embedded (data URIs) or as an
     assets/ folder next to the output. Without an output the other kind is written next to the input. The output is a new
     file, so it gets the new ids. clean: the output leaves out what others do not need (LE.filesOut.clean: unused photos,
     earlier sizes, where and when photos were taken, their file names). Else "holds" says what of that is inside. */
  async convert(input, output, o) {
    o = o || {};
    const src = this.sandbox.input(input, 'the input');
    const fromPack = K.isKind(src, 'pack') || require('./inspect').isZip(src);
    if (output == null) output = path.join(path.dirname(src), K.files.nameFor(path.basename(K.stem(src)).replace(/\.zip$/i, ''), fromPack ? 'design' : 'pack'));
    const dst = this.sandbox.file(output, 'the output');
    if (fs.existsSync(dst) && !o.force) throw new LEError('exists', dst + ' already exists (use --force to replace it).');
    const key = 'convert:' + src;
    try {
      if (fromPack) {
        let st;
        try { st = fs.statSync(src); } catch (e) { throw new LEError('not-found', 'There is no file at ' + src + '.'); }
        if (st.size > 400 * 1024 * 1024) throw new LEError('too-large', 'This design pack is larger than 400 MB.');
        const r = await this.engine.call(key, 'importProject', { data: fs.readFileSync(src).toString('base64'), name: path.basename(src) });
        if (!r.ok) fail(r);
      } else await this.loadText(key, F.readDesign(src), src);
      if (K.isKind(dst, 'pack')) {
        const r = await this.engine.call(key, 'exportProject', { clean: !!o.clean }, 600000);
        if (!r.ok) fail(r);
        const data = Buffer.from(r.data, 'base64');
        F.writeAtomic(dst, data);
        return { ok: true, from: src, to: dst, format: 'jepack', bytes: data.length, removed: r.removed, left: r.left, holds: r.holds };
      }
      const images = o.images === 'paths' || o.images === 'assets' ? 'paths' : 'embed';
      const r = await this.engine.call(key, 'exportText', { images, clean: !!o.clean }, 600000);
      if (!r.ok) fail(r);
      const written = [];
      for (const a of r.assets || []) {
        if (a.missing || !a.path) continue;
        const target = path.join(path.dirname(dst), a.path);
        if (!F.inside(path.resolve(target), path.dirname(dst))) continue;
        const abs = this.sandbox.file(target, 'the picture');
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, Buffer.from(a.data, 'base64'));
        written.push(path.relative(process.cwd(), abs));
      }
      const text = K.keepIds(r.text, null);
      F.writeAtomic(dst, text);
      return { ok: true, from: src, to: dst, format: 'jedesign', images, assets: written, bytes: Buffer.byteLength(text), removed: r.removed, left: r.left, holds: r.holds };
    } finally { await this.engine.closePage(key).catch(() => {}); }
  }

  /* doctor: is a browser there, which versions, can it render the hello-world example, is the network sealed. */
  async doctor() {
    const out = { ok: false, node: process.version, platform: process.platform + ' ' + process.arch, checks: [] };
    const add = (name, ok, detail) => { out.checks.push({ name, ok, detail }); return ok; };
    add('Node 20 or later', Number(process.versions.node.split('.')[0]) >= 20, process.version);
    let browser;
    try { browser = require('./browser-find').findBrowser(this.opts.browser); add('Browser found', true, browser.name + ' at ' + browser.path + ' (' + browser.source + ')'); } catch (e) { add('Browser found', false, e.message); return out; }
    let site;
    try { site = require('./static-server').siteRoot(); add('App files', true, site); } catch (e) { add('App files', false, e.message); return out; }
    const t0 = Date.now();
    try { await this.engine.start(); add('Browser starts headless (' + this.engine.cdp.transport + ' transport)', true, (this.engine.version.product || '') + ' in ' + (Date.now() - t0) + ' ms'); } catch (e) { add('Browser starts headless', false, e.message); return out; }
    const t1 = Date.now();
    let info;
    try { info = await this.engine.call('doctor', 'info'); add('Editor loads', !!info.ready, 'adapter: ' + info.mode + (info.agent ? ', LEAgent protocol ' + JSON.stringify(info.agent.protocol) : ', LEAgent not present (fallback adapter)') + ' in ' + (Date.now() - t1) + ' ms'); } catch (e) { add('Editor loads', false, e.message); return out; }
    try {
      const text = fs.readFileSync(K.example('hello-world'), 'utf8');
      const t2 = Date.now();
      await this.loadText('doctor', text, null);
      const r = await this.engine.call('doctor', 'render', { format: 'png', maxEdge: 540 });
      add('Renders hello-world', !!(r.ok && r.pages && r.pages[0] && r.pages[0].bytes > 1000), r.ok ? r.pages[0].width + '×' + r.pages[0].height + ' PNG, ' + r.pages[0].bytes + ' bytes in ' + (Date.now() - t2) + ' ms' : JSON.stringify(r.errors));
    } catch (e) { add('Renders hello-world', false, e.message); }
    try {
      const s = await this.engine.call('doctor', 'selfTest');
      add('Network sealed (outside requests refused)', !!s.sealed, s.sealed ? 'a test request to example.com was refused' : 'a request left the page!');
    } catch (e) { add('Network sealed', false, e.message); }
    out.ok = out.checks.every((c) => c.ok);
    out.browser = browser;
    out.version = this.engine.version;
    return out;
  }
}

module.exports = { Service, PROBLEM_KINDS, linkCore, sessionId, renderParams, MAX_SCALE, MAX_EDGE };

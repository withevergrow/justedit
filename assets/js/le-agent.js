/* JustEdit: agent control API (window.LEAgent). One operation vocabulary for every agent:
   - in the browser, where a person watches each change (le-studio-agent.js draws the live view), and
   - headless, where a CLI / MCP server / local API drives the same engine with no UI (window.LE_AGENT_HEADLESS = true).
   Every change goes through LE.design.parse (shorthand, safety scan) and LE.project.validate (the one safety gate).
   Batches are atomic: fully applied as one step, or not at all. Results are plain JSON.
   Guide: docs/AGENT-GUIDE.md. Format: docs/FORMAT-DESIGN.md. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var HEADLESS = window.LE_AGENT_HEADLESS === true;
  var VERSION = '1.0.0';
  var PROTOCOL = 1;
  var INITIAL = { hash: String(location.hash || ''), search: String(location.search || '') };
  var SS_KEY = 'le-agent';
  var BAD_KEYS = { __proto__: 1, constructor: 1, prototype: 1 };
  var LIMITS = { opsPerBatch: 200, queue: 50, batchJson: 12 * 1024 * 1024, exportBytes: 20 * 1024 * 1024, changes: 400, feed: 200 };
  var CODES = {
    invalid: 'The input is wrong. The message and path say what and where; nothing was changed (unless partial: true).',
    conflict: 'The document changed under you (the person edited, deleted or undid something, or ifRev is stale). Read state(), then decide again.',
    interrupted: 'The person pressed Stop. Queued batches were cancelled. A fresh state is attached; re-plan from it.',
    paused: 'The person paused you, or is editing. Your batch is queued (or refused with whenPaused: "reject"). Poll state().paused or wait for on("resume").',
    'no-session': 'There is no active session: call begin({ name, task }). Sessions end on Take over, Turn off, end(), reload or a crash.',
    consent: 'The person has not allowed this (agent mode, a remote image host, a file). Ask them in chat; never click consent buttons yourself.',
    unsupported: 'Not available here (for example remote images in headless mode, or a missing studio module).',
    'too-large': 'Over a size limit (batch, export, image). Use smaller images, a lower scale, or download: true.'
  };

  /* ---------- small helpers ---------- */
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function now() { return Date.now(); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function str(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f<>]/g, '').trim().slice(0, max || 200); }
  function rid(p) { return (p || 'x') + now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function C() { return window.LEStudio || null; }
  function ssGet() { try { return JSON.parse(sessionStorage.getItem(SS_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function ssSet(o) { try { sessionStorage.setItem(SS_KEY, JSON.stringify(o)); } catch (e) {} }
  function AgentError(code, message, path, extra) { this.code = code; this.message = message; this.path = path || ''; this.extra = extra || null; }
  function err(code, message, path, extra) { return new AgentError(code, message, path, extra); }
  function quote(s) { return '“' + String(s).slice(0, 48) + '”'; }
  function timeStr(t) { try { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* A typo's likely target (layer ids, operations, fields): LE.design.closest when it is loaded. */
  function closest(word, list) { try { return LE.design && LE.design.closest ? LE.design.closest(word, list) : null; } catch (e) { return null; } }
  function meant(word, list) { var c = closest(word, list); return c ? ' Did you mean ' + quote(c) + '?' : ''; }

  /* ---------- state ---------- */
  var saved = ssGet();
  var A = {
    mode: HEADLESS, askNext: !HEADLESS, session: null, ended: null, rev: Number(saved.rev) || 0, changes: [], lastSig: null, lastPages: null, projectId: null,
    queue: [], running: null, paused: false, pauseReason: null, stopped: null, speed: HEADLESS ? 'instant' : (saved.speed || 'normal'),
    results: {}, unseen: [], newNotes: [], listeners: {}, feed: [], hosts: { allowed: {}, declined: {} }, ui: null, blobs: {}, busyUntil: 0,
    committing: false, consentWait: null, config: {}, ready: false, normScene: null
  };
  if (saved.session && !HEADLESS) {
    A.ended = { reason: 'reload', name: saved.session.name, task: saved.session.task, at: now() };
    saved.session = null;
    ssSet(saved);
  }
  function persist() { var s = ssGet(); s.rev = A.rev; s.speed = A.speed; s.session = A.session ? { name: A.session.name, task: A.session.task, id: A.session.id } : null; ssSet(s); }

  function emit(name, data) {
    (A.listeners[name] || []).slice().forEach(function (fn) { try { fn(clone(data)); } catch (e) { console.error(e); } });
    (A.listeners['*'] || []).slice().forEach(function (fn) { try { fn(name, clone(data)); } catch (e) { console.error(e); } });
  }
  function on(name, fn) {
    if (typeof fn !== 'function') return function () {};
    var arr = A.listeners[name] = A.listeners[name] || [];
    arr.push(fn);
    return function () { var i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); };
  }

  /* ---------- studio access ---------- */
  var readyWaiters = [];
  function whenReady() {
    if (A.ready && C()) return Promise.resolve(C());
    return new Promise(function (res) { readyWaiters.push(res); });
  }
  function markReady() {
    if (A.ready) return;
    A.ready = true;
    readyWaiters.splice(0).forEach(function (f) { f(C()); });
  }
  function project() { var c = C(); return c && c.S ? c.S.project : null; }
  function studioMeta(p) { p = p || project(); return p ? (p.meta.studio = p.meta.studio || {}) : {}; }
  function ensureProject() {
    var c = C();
    if (!c) throw err('unsupported', 'The studio is not ready yet. Wait a moment and try again.');
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    return c.S.project;
  }

  /* ---------- revisions and change tracking ---------- */
  function bbox(l) { return { x: l.x || 0, y: l.y || 0, w: l.w || 0, h: l.h || 0 }; }
  function layerKind(a, b) {
    var keys = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) { if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) keys[k] = 1; });
    var ks = Object.keys(keys);
    if (!ks.length) return null;
    var geo = ks.every(function (k) { return k === 'x' || k === 'y' || k === 'points'; });
    if (geo) return 'moved';
    if (ks.every(function (k) { return /^(x|y|w|h|size|points)$/.test(k); })) return 'resized';
    if (ks.indexOf('text') >= 0 && ks.every(function (k) { return /^(text|h|w|x|y|size)$/.test(k); })) return 'text';
    if (ks.indexOf('src') >= 0 || ks.indexOf('crop') >= 0) return 'image';
    return 'restyled';
  }
  /* Diff two page lists by layer id. Pages are matched by position. */
  function diffPages(a, b) {
    var out = { items: [], pagesAdded: 0, pagesRemoved: 0, background: [], resized: [] };
    a = a || []; b = b || [];
    if (b.length > a.length) out.pagesAdded = b.length - a.length;
    if (a.length > b.length) out.pagesRemoved = a.length - b.length;
    var n = Math.min(a.length, b.length);
    for (var pi = 0; pi < n; pi++) {
      var pa = a[pi], pb = b[pi];
      if (JSON.stringify(pa.background) !== JSON.stringify(pb.background)) out.background.push(pi);
      if (pa.width !== pb.width || pa.height !== pb.height) out.resized.push(pi);
      var ma = {}, mb = {};
      (pa.layers || []).forEach(function (l, i) { ma[l.id] = { l: l, i: i }; });
      (pb.layers || []).forEach(function (l, i) { mb[l.id] = { l: l, i: i }; });
      (pb.layers || []).forEach(function (l) {
        if (!ma[l.id]) out.items.push({ page: pi, id: l.id, kind: 'added', type: l.type, name: l.name || '', text: l.type === 'text' ? String(l.text || '').slice(0, 60) : undefined, after: bbox(l) });
        else {
          var k = layerKind(ma[l.id].l, l);
          if (k) out.items.push({ page: pi, id: l.id, kind: k, type: l.type, name: l.name || '', text: l.type === 'text' ? String(l.text || '').slice(0, 60) : undefined, before: bbox(ma[l.id].l), after: bbox(l) });
        }
      });
      (pa.layers || []).forEach(function (l) {
        if (!mb[l.id]) out.items.push({ page: pi, id: l.id, kind: 'removed', type: l.type, name: l.name || '', before: bbox(l) });
      });
      var orderA = (pa.layers || []).filter(function (l) { return mb[l.id]; }).map(function (l) { return l.id; }).join('|');
      var orderB = (pb.layers || []).filter(function (l) { return ma[l.id]; }).map(function (l) { return l.id; }).join('|');
      if (orderA !== orderB) out.items.push({ page: pi, id: '', kind: 'reordered', type: '', name: '' });
    }
    out.empty = !out.items.length && !out.pagesAdded && !out.pagesRemoved && !out.background.length && !out.resized.length;
    return out;
  }
  function compactChange(ch) {
    return {
      rev: ch.rev, by: ch.by, at: ch.at, label: ch.label || undefined,
      layers: ch.diff.items.filter(function (i) { return i.id; }).map(function (i) { return { page: i.page, id: i.id, change: i.kind }; }),
      pages: ch.diff.pagesAdded || ch.diff.pagesRemoved ? { added: ch.diff.pagesAdded, removed: ch.diff.pagesRemoved } : undefined,
      background: ch.diff.background.length ? ch.diff.background : undefined
    };
  }
  function recordChange(by, diff, extra) {
    A.rev++;
    var ch = Object.assign({ rev: A.rev, by: by, at: now(), diff: diff }, extra || {});
    A.changes.push(ch);
    if (A.changes.length > LIMITS.changes) A.changes.splice(0, A.changes.length - LIMITS.changes);
    persist();
    if (by === 'person') emit('person-edit', compactChange(ch));
    emit('change', compactChange(ch));
    return ch;
  }
  function changesSince(rev) {
    return A.changes.filter(function (c) { return c.rev > rev; }).map(compactChange);
  }
  /* Reads the studio document; any difference from the last known state is the person's edit. */
  function sync() {
    if (A.ui && A.ui.finish) A.ui.finish();
    var c = C();
    var p = c && c.S ? c.S.project : null;
    if (!p) { A.lastSig = null; A.lastPages = null; A.projectId = null; return null; }
    /* Read-only: the open page comes from the scene; the project object is not touched here. */
    var pages = p.pages.slice();
    if (!c.S.preview) pages[p.activePage || 0] = c.doc();
    if (A.projectId !== p.id) {
      if (A.projectId) {
        recordChange('person', { items: [], pagesAdded: 0, pagesRemoved: 0, background: [], resized: [], empty: false, project: true }, { label: 'Opened another design' });
      }
      A.projectId = p.id;
      A.lastSig = JSON.stringify(pages);
      A.lastPages = JSON.parse(A.lastSig);
      return p;
    }
    var s = JSON.stringify(pages);
    if (s !== A.lastSig) {
      var next = JSON.parse(s);
      var d = diffPages(A.lastPages, next);
      A.lastSig = s;
      A.lastPages = next;
      if (!d.empty) recordChange('person', d);
    }
    return p;
  }
  /* sync() plus writing the open page into the project, for actions that read or change the project. */
  function syncP() {
    var p = sync(), c = C();
    if (p && !c.S.preview) c.syncProject();
    return p;
  }
  function settleKnown() {
    var c = C(), p = project();
    if (!p) return;
    var pages = p.pages.slice();
    if (!c.S.preview) pages[p.activePage || 0] = c.doc();
    A.projectId = p.id;
    A.lastSig = JSON.stringify(pages);
    A.lastPages = JSON.parse(A.lastSig);
  }
  function personChangedSince(rev, pi, id) {
    for (var i = A.changes.length - 1; i >= 0; i--) {
      var ch = A.changes[i];
      if (ch.rev <= rev) break;
      if (ch.by !== 'person') continue;
      if (ch.diff.project) return { change: 'opened another design', rev: ch.rev };
      for (var j = 0; j < ch.diff.items.length; j++) {
        var it = ch.diff.items[j];
        if (it.id === id && it.page === pi) return { change: it.kind, rev: ch.rev };
      }
    }
    return null;
  }

  /* ---------- notes (meta.studio.notes) ---------- */
  function notesList(p) { var st = studioMeta(p); if (!Array.isArray(st.notes)) st.notes = []; return st.notes; }
  function addNote(spec) {
    var c = C(), p = project();
    if (!p) return null;
    var text = str(spec.text, 1000);
    if (!text) return null;
    var n = { id: rid('n'), page: p.activePage || 0, x: r2(Number(spec.x) || 0), y: r2(Number(spec.y) || 0), text: text, status: 'open', at: now() };
    if (spec.page != null) n.page = Math.max(0, Math.min(p.pages.length - 1, Number(spec.page) || 0));
    if (spec.layer && /^[\w:.-]{1,48}$/.test(spec.layer)) n.layer = spec.layer;
    notesList(p).push(n);
    A.newNotes.push(n.id);
    c.markDirty();
    emit('note', n);
    emit('notes', notesList(p));
    return n;
  }
  function setNote(id, patch) {
    var p = project();
    if (!p) return null;
    var list = notesList(p);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id !== id) continue;
      if (patch.remove) { list.splice(i, 1); C().markDirty(); emit('notes', list); return { id: id, removed: true }; }
      Object.keys(patch).forEach(function (k) { list[i][k] = patch[k]; });
      C().markDirty();
      emit('notes', list);
      return list[i];
    }
    return null;
  }

  /* ---------- the safety scan for raw op payloads ---------- */
  var DANGER = /<\s*\/?\s*(?:script|iframe|object|embed|style|link|meta|html|body|svg|img|foreignobject|form|input|textarea|button|a)\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i;
  function scan(v, path, depth) {
    if (depth > 40) throw err('invalid', 'Nesting is deeper than 40 levels.', path);
    if (typeof v === 'string') {
      if (/^data:image\//i.test(v) && /\/src$|\/design\/.*\/src$/.test(path)) return;
      if (/\/svg$/.test(path)) return;
      if (DANGER.test(v)) throw err('invalid', 'Text may not contain HTML, script or script URLs. Write plain text.', path);
      return;
    }
    if (Array.isArray(v)) { v.forEach(function (x, i) { scan(x, path + '/' + i, depth + 1); }); return; }
    if (v && typeof v === 'object') {
      Object.keys(v).forEach(function (k) {
        if (BAD_KEYS[k]) throw err('invalid', 'The key "' + k + '" is not allowed.', path + '/' + k);
        scan(v[k], path + '/' + k, depth + 1);
      });
    }
  }
  function safeJson(text) {
    return JSON.parse(text, function (k, v) { if (BAD_KEYS[k]) throw err('invalid', 'The key "' + k + '" is not allowed.', '/' + k); return v; });
  }

  /* ---------- open-format bridges ---------- */
  function mapPath(p, single) {
    if (single === 'raw') return String(p || '');
    return String(p || '').replace(/^\/pages\/0\/layers\/(\d+)/, function (m, i) { return single === 'self' ? '' : single ? '/layer' : '/layers/' + i; }).replace(/^\/pages\/0/, '');
  }
  function resolver() {
    if (HEADLESS) return A.config.resolve || null;
    return function (path) {
      if (!A.ui || !A.ui.askFile) return Promise.resolve(null);
      return A.ui.askFile(path, A.session ? A.session.name : 'The assistant');
    };
  }
  function askHosts(hosts) {
    var need = hosts.filter(function (h) { return !A.hosts.allowed[h] && !A.hosts.declined[h]; });
    if (HEADLESS || !need.length || !A.ui || !A.ui.askRemote) {
      if (HEADLESS) need.forEach(function (h) { A.hosts.declined[h] = 'headless'; });
      return Promise.resolve();
    }
    var chain = Promise.resolve();
    need.forEach(function (h) {
      chain = chain.then(function () { return A.ui.askRemote(h, A.session ? A.session.name : 'The assistant'); }).then(function (yes) { if (yes) A.hosts.allowed[h] = 1; else A.hosts.declined[h] = 'declined'; });
    });
    return chain;
  }
  /* Parses an open-format document (or a mini one) through LE.design.parse and pulls its assets into W. */
  function parseInto(W, doc, basePath, single, opts) {
    opts = opts || {};
    /* opts.layer: parse one layer with LE.design.parseLayer (paths come back relative to the layer). */
    var parsed = opts.layer ? LE.design.parseLayer(opts.layer, { width: opts.page.width, height: opts.page.height, assets: W.assets }, { resolve: resolver() })
      : LE.design.parse(doc, { assets: W.assets, resolve: resolver() });
    return parsed.then(function (res) {
      /* Fields the reader does not know, in what the agent wrote: a near miss ("colour") fails with the field that was
         meant, every one in one answer; anything else is a warning in the result. */
      var typos = [];
      (res.warnings || []).forEach(function (w) {
        if (w.kind !== 'unknown-key' && w.kind !== 'negative-size') return;
        var k = String(w.path || '').split('/').pop();
        if (opts.ownKeys && opts.ownKeys.indexOf(k) < 0) return;
        var wp = basePath + mapPath(w.path, single);
        /* A negative size written by an agent is a mistake to fix (files from people still open: the reader only warns). */
        if (w.kind === 'negative-size') { typos.push({ path: wp, message: w.message.replace(/, so it was read as [\d.]+/, '') }); return; }
        if (w.suggest) typos.push({ path: wp, message: w.message });
        else W.warnings.push({ path: wp, kind: 'unknown-key', message: w.message });
      });
      if (!res.ok || typos.length) {
        /* Every mistake at once: the reader's errors and the misspelt fields. */
        var all = (res.ok ? [] : res.errors.slice(0, 20).map(function (e) { return { path: basePath + mapPath(e.path, single), message: e.message }; })).concat(typos);

        throw err('invalid', all[0] ? all[0].message : 'Not valid.', all[0] ? all[0].path : basePath, { errors: all });
      }
      var remote = res.remote || [];
      var hosts = [];
      remote.forEach(function (r) { if (hosts.indexOf(r.host) < 0) hosts.push(r.host); });
      return askHosts(hosts).then(function () {
        var allowed = hosts.filter(function (h) { return A.hosts.allowed[h]; });
        return allowed.length ? LE.design.fetchRemote(res, allowed) : res;
      }).then(function (r) {
        var bad = remote.filter(function (x) { return !x.done; });
        if (bad.length && !opts.allowEmpty) {
          var b = bad[0];
          var why = A.hosts.declined[b.host] === 'headless' ? err('unsupported', 'Images from the web are not downloaded in headless mode. Pass the image as a data: URI.', basePath + mapPath(b.refs[0].path, single))
            : A.hosts.declined[b.host] ? err('consent', 'The person did not allow downloading images from ' + b.host + '. Use a data: URI, ask them in chat, or pass allowEmpty: true to keep an empty photo slot.', basePath + mapPath(b.refs[0].path, single), { host: b.host })
              : err('invalid', 'The image from ' + b.host + ' could not be downloaded.', basePath + mapPath(b.refs[0].path, single), { host: b.host });
          throw why;
        }
        Object.keys(r.project.assets || {}).forEach(function (id) { if (!W.assets[id]) W.assets[id] = r.project.assets[id]; });
        Object.keys(r.assets || {}).forEach(function (id) { W.blobs[id] = r.assets[id]; });
        var st = r.project.meta.studio || {};
        ['icons', 'qr', 'fx'].forEach(function (k) { if (st[k]) { W.studio[k] = W.studio[k] || {}; Object.keys(st[k]).forEach(function (id) { W.studio[k][id] = st[k][id]; }); } });
        W.warnings = W.warnings.concat((r.warnings || []).filter(function (w) { return /missing-image|unknown-icon|unknown-shape|shrink-needs-height|remote-failed|^qr-/.test(w.kind); }).map(function (w) { return { path: basePath + mapPath(w.path, single), kind: w.kind, message: w.message }; }));
        if (r.regenerate && r.regenerate.length) W.regen = true;
        return r;
      });
    });
  }
  function miniDoc(page, layers, bg) {
    return { format: LE.files.KINDS.design.id, version: 1, name: 'agent', pages: [{ width: page.width, height: page.height, background: bg || '#ffffff', layers: layers }] };
  }
  /* The long (open-format) form of one studio layer, for merging a patch onto. */
  function longForm(W, page, layer) {
    return LE.design.layerToLong(layer, { width: page.width, height: page.height, assets: W.assets, studio: W.studio });
  }
  function pageLong(W, pi) {
    var page = W.pages[pi];
    var mini = { schema: LE.project.SCHEMA, v: LE.project.VERSION, name: 'x', kind: 'design', pages: [clone(page)], activePage: 0, assets: W.assets, meta: { studio: { icons: W.studio.icons, qr: W.studio.qr, fx: W.studio.fx } } };
    return JSON.parse(LE.design.stringify(mini, { images: 'ids' }).text).pages[0];
  }

  /* ---------- working copy ---------- */
  function makeWork(p) {
    var st = p.meta.studio || {};
    return {
      pages: clone(p.pages), active: p.activePage || 0, assets: clone(p.assets || {}), blobs: {}, name: p.name,
      studio: { icons: clone(st.icons || {}), qr: clone(st.qr || {}), fx: clone(st.fx || {}), pageIds: (p.pages || []).map(function (pg, i) { return pg.id || (st.pageIds || [])[i] || ''; }), variables: clone(st.variables || null), remix: clone(st.remix || null) },
      touched: {}, pagesTouched: {}, replacedPages: {}, select: null, warnings: [], regen: false, structural: false, renamed: false
    };
  }
  function touch(W, pi, id) { W.touched[pi + '\u0000' + id] = 1; }
  function pageIndex(W, ref, path) {
    if (ref == null || ref === 'current' || ref === '') return W.active;
    if (typeof ref === 'number') {
      if (ref % 1 !== 0 || ref < 0 || ref >= W.pages.length) throw err('invalid', 'There is no page ' + ref + '. Pages are numbered from 0; this design has ' + W.pages.length + '.', path);
      return ref;
    }
    if (typeof ref === 'string') {
      var i = (W.studio.pageIds || []).indexOf(ref);
      if (i >= 0 && i < W.pages.length) return i;
      if (/^\d+$/.test(ref) && Number(ref) < W.pages.length) return Number(ref);
    }
    throw err('invalid', 'No page ' + quote(ref) + '. Use a page number (0 = first) or a page id from state().pages.', path);
  }
  function layerList(page) { return page.layers || (page.layers = []); }
  function findOn(page, ref) {
    var ls = layerList(page);
    for (var i = 0; i < ls.length; i++) if (ls[i].id === ref) return i;
    var low = String(ref).toLowerCase(), hit = -1, n = 0;
    for (var j = 0; j < ls.length; j++) if (String(ls[j].name || '').toLowerCase() === low) { hit = j; n++; }
    return n === 1 ? hit : (n > 1 ? -2 : -1);
  }
  /* The layers of a page for an error message. Layers this batch added are named apart: they do not exist yet, and
     nothing of a failed batch is kept. */
  function suggest(page, W, pi) {
    var fresh = {};
    ((W && W.added) || []).forEach(function (a) { if (a.page === pi) fresh[a.id] = 1; });
    var real = layerList(page).filter(function (l) { return !fresh[l.id]; }), mine = layerList(page).filter(function (l) { return fresh[l.id]; });
    var txt = real.slice(0, 14).map(function (l) { return l.id + (l.name && l.name !== l.id ? ' (' + l.name + ')' : ''); }).join(', ') || 'none';
    if (real.length > 14) txt += ' and ' + (real.length - 14) + ' more';
    if (mine.length) txt += '; added earlier in this batch: ' + mine.slice(0, 8).map(function (l) { return l.id; }).join(', ');
    return txt;
  }
  /* Finds a layer by id (or unique name): the given page, else the current page, else the only page that has it. */
  function findLayer(W, ref, pageRef, path, B) {
    if (typeof ref !== 'string' || !ref) throw err('invalid', 'Give the layer "id" (a string). state().design lists every id.', path);
    var pi = pageRef != null ? pageIndex(W, pageRef, path) : W.active;
    var idx = findOn(W.pages[pi], ref);
    if (idx === -2) throw err('invalid', 'More than one layer is named ' + quote(ref) + '. Use its id.', path);
    if (idx < 0 && pageRef == null) {
      var found = [];
      W.pages.forEach(function (pg, i) { if (i !== pi) { var k = findOn(pg, ref); if (k >= 0) found.push([i, k]); } });
      if (found.length === 1) { pi = found[0][0]; idx = found[0][1]; }
      else if (found.length > 1) throw err('invalid', 'The layer ' + quote(ref) + ' is on pages ' + found.map(function (f) { return f[0]; }).join(' and ') + '. Pass "page".', path);
    }
    if (idx < 0) {
      if (B) {
        var gone = personChangedSince(B.knownRev, pi, ref);
        if (gone) throw err('conflict', 'The person ' + (gone.change === 'removed' ? 'deleted' : 'changed') + ' the layer ' + quote(ref) + ' (rev ' + gone.rev + ') after you last read the design. Read state() and decide again.', path, { layer: ref, change: gone.change });
      }
      var ids = [];
      W.pages.forEach(function (pg) { layerList(pg).forEach(function (l) { ids.push(l.id); }); });
      throw err('invalid', 'No layer ' + quote(ref) + ' on page ' + pi + '.' + meant(ref, ids) + ' Layers there: ' + suggest(W.pages[pi], W, pi) + '.', path, closest(ref, ids) ? { suggest: closest(ref, ids) } : null);
    }
    var layer = W.pages[pi].layers[idx];
    if (B && !B.ignoreConflicts) {
      var ch = personChangedSince(B.knownRev, pi, layer.id);
      if (ch) throw err('conflict', 'The person ' + (ch.change === 'moved' ? 'moved' : ch.change === 'text' ? 'edited the text of' : 'changed') + ' ' + quote(layer.name || layer.id) + ' (rev ' + ch.rev + ') after you last read the design (your rev ' + B.knownRev + '). Their edit wins: read state(), then decide again.', path, { layer: layer.id, change: ch.change, rev: ch.rev });
    }
    return { page: pi, index: idx, layer: layer };
  }
  function freshId(page, base) {
    base = String(base || 'layer').replace(/[^\w:.-]+/g, '-').slice(0, 40) || 'layer';
    var ids = {};
    layerList(page).forEach(function (l) { ids[l.id] = 1; });
    if (!ids[base]) return base;
    for (var n = 2; n < 10000; n++) if (!ids[base + '-' + n]) return base + '-' + n;
    return rid(base);
  }
  function descendants(page, gid, out) {
    out = out || [];
    layerList(page).forEach(function (l) { if (l.groupId === gid) { out.push(l); if (l.type === 'group') descendants(page, l.id, out); } });
    return out;
  }
  function shift(l, dx, dy) {
    l.x = r2((l.x || 0) + dx); l.y = r2((l.y || 0) + dy);
    if (l.type === 'path' && Array.isArray(l.points)) l.points.forEach(function (p) { p[0] += dx; p[1] += dy; });
  }
  function union(list) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(function (l) { if (l.type === 'group') return; x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.w); y1 = Math.max(y1, l.y + l.h); });
    if (!isFinite(x0)) return null;
    return { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) };
  }
  function syncGroups(page) {
    layerList(page).forEach(function (g) {
      if (g.type !== 'group') return;
      var b = union(descendants(page, g.id));
      if (b) { g.x = b.x; g.y = b.y; g.w = b.w; g.h = b.h; }
    });
  }
  function idsOf(op, path) {
    var ids = op.ids != null ? op.ids : op.id != null ? [op.id] : null;
    if (typeof ids === 'string') ids = [ids];
    if (!Array.isArray(ids) || !ids.length) throw err('invalid', 'Give "id" or "ids".', path);
    return ids;
  }

  /* Update one layer from a patch in open-format shorthand. */
  function updateLayer(W, hit, set, path, B) {
    var page = W.pages[hit.page], layer = hit.layer;
    if (!isObj(set)) throw err('invalid', '"set" must be an object of fields, for example { "color": "#FFFFFF" }.', path + '/set');
    var keys = Object.keys(set);
    if (!keys.length) throw err('invalid', '"set" is empty.', path + '/set');
    if (set.id != null && set.id !== layer.id) throw err('invalid', 'Ids cannot be changed. Remove the layer and add a new one.', path + '/set/id');
    if (set.type != null && set.type !== layer.type && !(set.type === 'icon' && layer.type === 'svg')) throw err('invalid', 'A ' + layer.type + ' layer cannot become a ' + set.type + ' layer. Remove it and add a new one.', path + '/set/type');
    if (layer.type === 'group' && keys.some(function (k) { return k !== 'x' && k !== 'y' && k !== 'name' && k !== 'visible' && k !== 'locked' && k !== 'opacity' && k !== 'link'; })) throw err('invalid', 'A group only takes x, y, name, visible, locked, opacity and link; change its members instead.', path + '/set');
    if (layer.type === 'group' && set.link != null) {   /* a link on the whole group (docs/FORMAT-DESIGN.md "Links") */
      var gl = LE.Scene && LE.Scene.linkOf ? LE.Scene.linkOf(set.link) : null;
      if (!gl) throw err('invalid', 'Links can start with https://, http://, mailto: or tel:, or be "#page-<page id>" for a page of this design.', path + '/set/link');
    }
    if (layer.type === 'group') {
      var gx = set.x != null ? resolveNum(set.x, page.width, layer.w, path + '/set/x') : layer.x;
      var gy = set.y != null ? resolveNum(set.y, page.height, layer.h, path + '/set/y') : layer.y;
      var dx = gx - layer.x, dy = gy - layer.y;
      descendants(page, layer.id).forEach(function (m) { shift(m, dx, dy); touch(W, hit.page, m.id); });
      layer.x = r2(gx); layer.y = r2(gy);
      ['name', 'visible', 'locked', 'opacity'].forEach(function (k) { if (set[k] != null) layer[k] = set[k]; });
      if (gl) layer.link = gl; else if (own(set, 'link') && set.link === null) delete layer.link;
      touch(W, hit.page, layer.id);
      return Promise.resolve(layer);
    }
    var long = longForm(W, page, layer);
    keys.forEach(function (k) { if (set[k] === null) delete long[k]; else long[k] = set[k]; });
    if (own(set, 'src') && !own(set, 'crop')) delete long.crop;
    if (set.type === 'icon') long.type = 'icon';
    long.id = layer.id;
    return parseInto(W, null, path + '/set', 'raw', { allowEmpty: B && B.allowEmpty, layer: long, page: page, ownKeys: keys }).then(function (r) {
      var nl = r.layer;
      var out = clone(layer);
      Object.keys(nl).forEach(function (k) { out[k] = nl[k]; });
      keys.forEach(function (k) { if (set[k] === null && k !== 'x' && k !== 'y' && k !== 'w' && k !== 'h') delete out[k]; });
      out.id = layer.id;
      if (layer.groupId) out.groupId = layer.groupId; else delete out.groupId;
      page.layers[hit.index] = out;
      touch(W, hit.page, out.id);
      if (out.groupId) syncGroups(page);
      return out;
    });
  }
  function resolveNum(v, total, size, path) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (v === 'left' || v === 'top') return 0;
    if (v === 'center' || v === 'middle') return (total - size) / 2;
    if (v === 'right' || v === 'bottom') return total - size;
    var m = /^(-?\d+(?:\.\d+)?)%$/.exec(String(v));
    if (m) return total * Number(m[1]) / 100;
    throw err('invalid', 'Use a number, a percentage like "10%", or left / center / right (top / center / bottom).', path);
  }

  /* ---------- operations ---------- */
  var OPS = {};
  function qrLayer(op, path, E) {
    var text = op.text != null ? op.text : op.url;
    if (typeof text !== 'string' || !text.trim()) throw E('invalid', '"qr.add" needs "text": what the code holds (a link, plain text, a phone number), e.g. "https://example.com".', path + '/text');
    if (text.length > 1200) throw E('too-large', 'A QR code holds up to 1200 characters here; use a shorter link.', path + '/text');
    if (op.ec != null && ['L', 'M', 'Q', 'H'].indexOf(op.ec) < 0) throw E('invalid', '"ec" (error correction) is L, M, Q or H; H when a picture sits in the middle.', path + '/ec');
    var size = op.size != null ? op.size : op.w != null ? op.w : 300;
    if (typeof size !== 'number' || size < 48 || size > 4000) throw E('invalid', '"size" is the side in page units, 48 to 4000 (a code under about 200 is hard to scan when printed small).', path + '/size');
    var qr = { text: text };
    ['fg', 'bg', 'ec', 'shape', 'eye', 'quiet', 'radius'].forEach(function (k) { if (op[k] != null) qr[k] = op[k]; });
    var layer = { type: 'svg', qr: qr, x: op.x != null ? op.x : 'center', y: op.y != null ? op.y : 'center', w: size, h: size };
    if (op.id != null) layer.id = op.id;
    if (op.name != null) layer.name = op.name;
    return layer;
  }
  /* shape.generate: the Shape studio's generator (le-shapes.js, shapes from equations) as an svg layer. One of: "mix" (a
     ready poster from catalog shapegen), "preset" (a starting point), or "family" with "p" (its controls), "seed" and
     "palette"; "random": a number shuffles the controls inside their ranges, the same number giving the same shape. */
  function shapeGenLayer(S, op, path, E) {
    if (!S || !S.svg) throw E('unsupported', 'The shape generator is not loaded here.', path + '/op');
    var svg, name, list = function (a) { return a.slice(0, 12).map(function (x) { return x.id; }).join(', '); };
    var near = function (a, v) { var k = String(v).toLowerCase(); return a.filter(function (x) { return x.id.indexOf(k) >= 0 || k.indexOf(x.id) >= 0; })[0]; };
    if (op.mix != null) {
      var m = S.mixes.filter(function (x) { return x.id === op.mix; })[0];
      if (!m) { var nm = near(S.mixes, op.mix); throw E('invalid', 'No shape poster "' + String(op.mix).slice(0, 40) + '".' + (nm ? ' Did you mean "' + nm.id + '"?' : '') + ' Mixes: ' + list(S.mixes) + ' (catalog shapegen).', path + '/mix'); }
      svg = S.compose(m.mix || m); name = m.name;   /* a catalog entry holds its poster in .mix: passing the entry drew one default shape */
    } else {
      var spec;
      if (op.preset != null) {
        var pr = S.presets.filter(function (x) { return x.id === op.preset; })[0];
        if (!pr) { var np = near(S.presets, op.preset); throw E('invalid', 'No shape preset "' + String(op.preset).slice(0, 40) + '".' + (np ? ' Did you mean "' + np.id + '"?' : '') + ' catalog shapegen lists them.', path + '/preset'); }
        spec = S.presetSpec(pr); name = pr.name;
      } else if (op.family != null) {
        if (!S.byId[op.family]) { var nf = near(S.families, op.family); throw E('invalid', 'No shape family "' + String(op.family).slice(0, 40) + '".' + (nf ? ' Did you mean "' + nf.id + '"?' : '') + ' Families: ' + S.families.map(function (x) { return x.id; }).join(', ') + '.', path + '/family'); }
        spec = S.spec(op.family, { p: op.p, seed: typeof op.seed === 'number' ? op.seed : undefined, style: op.style }); name = S.byId[op.family].name;
      } else throw E('invalid', 'shape.generate needs "mix" (a ready poster), "preset", or "family" (with "p", "seed", "palette"). catalog shapegen lists them.', path + '/family');
      if (op.palette != null) {
        var pal = S.palettes.filter(function (x) { return x.id === op.palette; })[0];
        if (!pal) throw E('invalid', 'No palette "' + String(op.palette).slice(0, 40) + '". Palettes: ' + S.palettes.map(function (x) { return x.id; }).join(', ') + '.', path + '/palette');
        spec = S.clean(Object.assign({}, spec, { style: Object.assign({}, spec.style, { palette: pal.id }) }));
      }
      if (typeof op.random === 'number') spec = S.random(spec, S.rng(Math.abs(Math.round(op.random)) || 1));
      svg = S.svg(spec);
    }
    if (svg.length > 200000) throw E('too-large', 'That shape draws over 200 KB of SVG; choose fewer repeats or another family.', path);
    var vb = /viewBox="([\d.\-]+) ([\d.\-]+) ([\d.]+) ([\d.]+)"/.exec(svg), ar = vb ? +vb[3] / +vb[4] : 1;
    var w = typeof op.w === 'number' ? op.w : null, h = typeof op.h === 'number' ? op.h : null;
    var layer = { type: 'svg', svg: svg, name: op.name || name };
    if (op.id != null) layer.id = op.id;
    if (w == null && h == null && op.mix != null) { layer.x = 0; layer.y = 0; layer.w = '100%'; layer.h = '100%'; }
    else { layer.w = w != null ? w : h != null ? Math.round(h * ar) : '60%'; if (h != null) layer.h = h; else if (w != null) layer.h = Math.round(w / ar); layer.x = op.x != null ? op.x : 'center'; layer.y = op.y != null ? op.y : 'center'; }
    if (layer.h == null) layer.aspect = ar;
    return layer;
  }
  /* catalog shapegen: the generator's ready posters (mixes), presets, families with their controls, palettes. */
  function shapeGenCatalog(S, q) {
    var k = String(q || '').toLowerCase(), hit = function (s) { return !k || s.toLowerCase().indexOf(k) >= 0; };
    return {
      mixes: S.mixes.filter(function (m) { return hit(m.id + ' ' + m.name + ' ' + (m.tags || '')); }).map(function (m) { var cm = S.cleanMix(m); return { id: m.id, name: m.name, size: cm.w + 'x' + cm.h, use: { op: 'shape.generate', mix: m.id } }; }),
      presets: S.presets.filter(function (p) { return hit(p.id + ' ' + p.name + ' ' + p.family + ' ' + [].concat(p.tags || []).join(' ')); }).map(function (p) { return { id: p.id, name: p.name, family: p.family, use: { op: 'shape.generate', preset: p.id } }; }),
      families: S.families.filter(function (f) { return hit(f.id + ' ' + f.name + ' ' + f.group); }).map(function (f) { return { id: f.id, name: f.name, group: f.group, params: (f.params || []).map(function (x) { return x.options ? { id: x.id, options: x.options.map(function (o) { return o[0]; }), def: x.def } : { id: x.id, min: x.min, max: x.max, def: x.def }; }) }; }),
      palettes: S.palettes.map(function (p) { return { id: p.id, name: p.name, bg: p.bg, colors: p.colors }; })
    };
  }
  function shapesReady() {
    if (LE.shapes && LE.shapes.mixes) return Promise.resolve(LE.shapes);
    return Promise.resolve(LE.shapesCool ? null : LE.lazy(HERE + 'le-shapes-cool.js')).then(function () { return LE.lazy(HERE + 'le-shapes.js'); }).then(function () { return LE.shapes; });
  }
  OPS['shape.generate'] = function (W, op, path, B) {
    return shapesReady().then(function (S) {
      var l = shapeGenLayer(S, op, path, err);
      if (l.aspect) { var pg = W.pages[pageIndex(W, op.page, path + '/page')], wv = typeof l.w === 'string' ? parseFloat(l.w) / 100 * pg.width : l.w; l.w = Math.round(wv); l.h = Math.round(wv / l.aspect); delete l.aspect; }
      return OPS.add(W, { op: 'add', layer: l, page: op.page, at: op.at }, path, B);
    }, function () { throw err('unsupported', 'The shape generator could not be loaded.', path); });
  };
  /* catalog("stock", q, { source, kind, page, orientation, color }): the online libraries the studio's Photos panel searches
     (Openverse, Iconify, Pixabay, Pexels, Unsplash), through the same module, cache and budgets. Only after the person
     turned "Search online libraries" on (Settings, or the question the panel asks once); an agent never turns it on.
     Nothing is fetched here but the search; a picture is fetched when it is used, after the person allows that host. */
  function stockSearch(q, o) {
    o = o || {};
    var need = LE.stock ? Promise.resolve() : LE.modules && LE.modules.need ? LE.modules.need('stock') : LE.lazy(HERE + 'le-stock.js');
    return need.then(function () {
      var S = LE.stock;
      if (!S) return fail('unsupported', 'Online libraries are not available on this page.');
      if (S.consent() !== 'allow') return fail('consent', 'Online libraries are off on this device' + (S.consent() === 'deny' ? ' (the person said no)' : '') + ', so nothing was searched. Ask the person in chat to turn on "Search online libraries" in Settings if they want them; until then use catalog("icons") and the stock photos that ship (catalog("photos")).');
      var source = o.source || (o.kind === 'vector' || o.kind === 'icon' ? 'iconify' : 'openverse');
      var meta = S.providers ? S.providers() : null;
      return S.search(q || '', { provider: source, kind: o.kind === 'icon' ? 'vector' : o.kind, page: o.page, perPage: o.limit, orientation: o.orientation, color: o.color }).then(function (r) {
        var items = (r.hits || []).slice(0, o.limit || 20).map(function (h) {
          var src = h.svgUrl || h.importUrl || h.full || h.large || h.src || h.preview || h.thumb;
          return { id: h.id, source: h.provider || source, kind: h.kind || 'photo', title: h.alt || '', width: h.w, height: h.h, thumb: h.thumb, src: src,
            author: h.photographer || '', license: h.license || '', licenseUrl: h.licenseUrl || '', attribution: h.attribution || '', page: h.pageUrl || '',
            use: { op: 'add', layer: { type: 'image', src: src, x: 'center', y: 'center', w: '60%' } } };
        });
        return wrap({ ok: true, kind: 'stock', source: source, query: q || '', total: r.total, page: r.page, end: !!r.end, cached: !!r.cached, items: items,
          hint: 'Using one fetches it after the person allows that host (a question in the tab). Keep the attribution: put it in a small text layer or tell the person.' });
      }, function (e) { return fail(e && e.unsupported ? 'unsupported' : e && e.status === 429 ? 'busy' : 'invalid', String(e && e.message || e).slice(0, 240)); });
    }, function () { return fail('unsupported', 'The online libraries could not be loaded.'); });
  }
  OPS['qr.add'] = function (W, op, path, B) { return OPS.add(W, { op: 'add', layer: qrLayer(op, path, err), page: op.page, at: op.at }, path, B); };
  OPS.add = function (W, op, path, B) {
    var list = op.layers || (op.layer ? [op.layer] : null);
    if (!list && op.type) { list = [Object.assign({}, op)]; delete list[0].op; delete list[0].page; delete list[0].at; }
    if (!Array.isArray(list) || !list.length) throw err('invalid', '"add" needs "layer": { "type": "text", … } (or "layers": [ … ]).', path + '/layer');
    if (list.length > 600) throw err('too-large', 'Add at most 600 layers in one operation.', path + '/layers');
    var single = !op.layers;
    var base = path + (single ? '' : '');
    var pi = pageIndex(W, op.page, path + '/page');
    var page = W.pages[pi];
    var groupLink = {};
    var mine = {};
    list = list.map(function (l, i) {
      if (!isObj(l)) throw err('invalid', 'A layer is an object with a "type".', path + (single ? '/layer' : '/layers/' + i));
      l = clone(l);
      if (l.id != null) {
        if (typeof l.id !== 'string') throw err('invalid', 'A layer id is a string.', path + (single ? '/layer/id' : '/layers/' + i + '/id'));
        if (findOn(page, l.id) >= 0 && layerList(page).some(function (x) { return x.id === l.id; })) throw err('invalid', 'The id "' + l.id + '" is already used on this page. Use {"op":"update","id":"' + l.id + '","set":{…}} to change it, or choose a new id.', path + (single ? '/layer/id' : '/layers/' + i + '/id'));
      } else {
        var baseId = l.type === 'icon' ? 'icon' : (l.type || 'layer');
        var id = freshId({ layers: layerList(page).concat(Object.keys(mine).map(function (k) { return { id: k }; })) }, baseId);
        l.id = id;
      }
      mine[l.id] = 1;
      if (l.groupId && !list.some(function (o) { return o && o.id === l.groupId; })) {
        var gi = findOn(page, l.groupId);
        if (gi < 0 || page.layers[gi].type !== 'group') throw err('invalid', 'No group layer "' + l.groupId + '" on this page.', path + (single ? '/layer/groupId' : '/layers/' + i + '/groupId'));
        groupLink[l.id] = page.layers[gi].id;
        delete l.groupId;
      }
      return l;
    });
    return parseInto(W, miniDoc(page, list), base, single, { allowEmpty: op.allowEmpty }).then(function (r) {
      var made = r.project.pages[0].layers;
      made.forEach(function (l) { if (groupLink[l.id]) l.groupId = groupLink[l.id]; touch(W, pi, l.id); });
      var at = layerList(page).length;
      if (op.at === 'back') at = 0;
      else if (typeof op.at === 'number') at = Math.max(0, Math.min(layerList(page).length, Math.round(op.at)));
      else if (isObj(op.at) && (op.at.above || op.at.below)) {
        var ref = findOn(page, op.at.above || op.at.below);
        if (ref < 0) throw err('invalid', 'No layer ' + quote(op.at.above || op.at.below) + ' to place next to.', path + '/at');
        at = op.at.above ? ref + 1 : ref;
      }
      Array.prototype.splice.apply(page.layers, [at, 0].concat(made));
      syncGroups(page);
      W.added = (W.added || []).concat(made.map(function (l) { return { page: pi, id: l.id }; }));
      return { added: made.map(function (l) { return l.id; }) };
    });
  };
  OPS.update = function (W, op, path, B) {
    var set = op.set || op.patch;
    if (!set) { set = Object.assign({}, op); ['op', 'id', 'ids', 'page'].forEach(function (k) { delete set[k]; }); }
    var ids = idsOf(op, path);
    var chain = Promise.resolve();
    ids.forEach(function (ref, i) {
      chain = chain.then(function () {
        var hit;
        try { hit = findLayer(W, ref, op.page, path + (op.ids ? '/ids/' + i : '/id'), B); } catch (e) {
          /* A missing layer must not hide the other mistakes in this operation: misspelt fields and negative sizes are listed too. */
          if (e instanceof AgentError && e.code === 'invalid' && isObj(set)) {
            var more = [], known = LE.design && LE.design.layerKeys ? LE.design.layerKeys() : null;
            Object.keys(set).forEach(function (k) {
              if (known && known.indexOf(k) < 0) { var near = closest(k, known); if (near) more.push({ path: path + '/set/' + k, message: 'The field "' + k + '" is not a layer field. Did you mean "' + near + '"?' }); }
              if ((k === 'w' || k === 'h') && typeof set[k] === 'number' && set[k] < 0) more.push({ path: path + '/set/' + k, message: k + ' cannot be negative.' });
            });
            if (more.length) throw err(e.code, e.message, e.path, Object.assign({}, e.extra || {}, { errors: [{ path: e.path, message: e.message }].concat(more) }));
          }
          throw e;
        }
        return updateLayer(W, hit, set, path, B);
      });
    });
    return chain.then(function () { return { updated: ids.length }; });
  };
  OPS.remove = function (W, op, path, B) {
    idsOf(op, path).forEach(function (ref, i) {
      var hit = findLayer(W, ref, op.page, path + (op.ids ? '/ids/' + i : '/id'), B);
      var page = W.pages[hit.page];
      var drop = {};
      drop[hit.layer.id] = 1;
      descendants(page, hit.layer.id).forEach(function (m) { drop[m.id] = 1; });
      page.layers = page.layers.filter(function (l) { return !drop[l.id]; });
      Object.keys(drop).forEach(function (id) { touch(W, hit.page, id); });
      syncGroups(page);
    });
  };
  OPS.reorder = function (W, op, path, B) {
    var hit = findLayer(W, op.id, op.page, path + '/id', B);
    var page = W.pages[hit.page];
    var arr = page.layers;
    var item = arr.splice(hit.index, 1)[0];
    var to = op.to != null ? op.to : op.position;
    var at;
    if (to === 'front') at = arr.length;
    else if (to === 'back') at = 0;
    else if (to === 'forward') at = Math.min(arr.length, hit.index + 1);
    else if (to === 'backward') at = Math.max(0, hit.index - 1);
    else if (typeof to === 'number') at = Math.max(0, Math.min(arr.length, Math.round(to)));
    else if (isObj(to) && (to.above || to.below)) {
      var ref = findOn(page, to.above || to.below);
      if (ref < 0) { arr.splice(hit.index, 0, item); throw err('invalid', 'No layer ' + quote(to.above || to.below) + '.', path + '/to'); }
      at = to.above ? ref + 1 : ref;
    } else { arr.splice(hit.index, 0, item); throw err('invalid', '"to" is front, back, forward, backward, an index, or { "above": id } / { "below": id }.', path + '/to'); }
    arr.splice(at, 0, item);
    touch(W, hit.page, item.id);
  };
  OPS.group = function (W, op, path, B) {
    var ids = idsOf(op, path);
    if (ids.length < 2) throw err('invalid', 'Group at least two layers.', path + '/ids');
    var hits = ids.map(function (r, i) { return findLayer(W, r, op.page, path + '/ids/' + i, B); });
    var pi = hits[0].page;
    if (hits.some(function (h) { return h.page !== pi; })) throw err('invalid', 'All layers in a group must be on the same page.', path + '/ids');
    var page = W.pages[pi];
    var members = [];
    hits.forEach(function (h) { members.push(h.layer); if (h.layer.type === 'group') descendants(page, h.layer.id, members); });
    var b = union(members);
    var gid = op.groupId || op.as || freshId(page, 'group');
    if (findOn(page, gid) >= 0 && layerList(page).some(function (l) { return l.id === gid; })) throw err('invalid', 'The id "' + gid + '" is already used.', path + '/groupId');
    if (!/^[\w:.-]{1,48}$/.test(gid)) throw err('invalid', 'Ids use letters, numbers, "-", "_", "." or ":" (up to 48).', path + '/groupId');
    var g = { id: gid, type: 'group', name: str(op.name || 'Group', 120), x: b.x, y: b.y, w: b.w, h: b.h, rotation: 0, opacity: 1, visible: true, locked: false };
    var parent = hits[0].layer.groupId || null;
    if (parent) g.groupId = parent;
    hits.forEach(function (h) { h.layer.groupId = gid; touch(W, pi, h.layer.id); });
    page.layers.push(g);
    touch(W, pi, gid);
    syncGroups(page);
    return { group: gid };
  };
  OPS.ungroup = function (W, op, path, B) {
    var hit = findLayer(W, op.id, op.page, path + '/id', B);
    if (hit.layer.type !== 'group') throw err('invalid', quote(hit.layer.id) + ' is not a group.', path + '/id');
    var page = W.pages[hit.page];
    page.layers.forEach(function (l) { if (l.groupId === hit.layer.id) { if (hit.layer.groupId) l.groupId = hit.layer.groupId; else delete l.groupId; touch(W, hit.page, l.id); } });
    page.layers = page.layers.filter(function (l) { return l.id !== hit.layer.id; });
    touch(W, hit.page, hit.layer.id);
  };
  function rootsOf(W, op, path, B) {
    var hits = idsOf(op, path).map(function (r, i) { return findLayer(W, r, op.page, path + '/ids/' + i, B); });
    var pi = hits[0].page;
    if (hits.some(function (h) { return h.page !== pi; })) throw err('invalid', 'All layers must be on the same page.', path + '/ids');
    return { pi: pi, page: W.pages[pi], hits: hits };
  }
  function inkOf(page, l) { var b = boxOf(page, l), T = LE.textFx; if (l.type !== 'text' || !T || !T.inkPad || (l.tfx && l.tfx.contain)) return b; var e = T.inkPad(l); return { x: b.x - e.l, y: b.y - e.t, w: b.w + e.l + e.r, h: b.h + e.t + e.b }; }
  function boxOf(page, l) { return l.type === 'group' ? (union(descendants(page, l.id)) || bbox(l)) : bbox(l); }
  function moveTree(W, pi, page, l, dx, dy) {
    shift(l, dx, dy); touch(W, pi, l.id);
    if (l.type === 'group') descendants(page, l.id).forEach(function (m) { shift(m, dx, dy); touch(W, pi, m.id); });
  }
  OPS.align = function (W, op, path, B) {
    var R = rootsOf(W, op, path, B);
    var edge = op.edge || op.to;
    if (['left', 'center', 'right', 'top', 'middle', 'bottom'].indexOf(edge) < 0) throw err('invalid', '"edge" is left, center, right, top, middle or bottom.', path + '/edge');
    var rel = op.relativeTo || op.within || (R.hits.length < 2 ? 'page' : 'selection');
    var box = rel === 'page' ? { x: 0, y: 0, w: R.page.width, h: R.page.height } : union(R.hits.map(function (h) { return boxOf(R.page, h.layer); }));
    R.hits.forEach(function (h) {
      var b = boxOf(R.page, h.layer), dx = 0, dy = 0;
      if (edge === 'left') dx = box.x - b.x; else if (edge === 'center') dx = box.x + box.w / 2 - (b.x + b.w / 2); else if (edge === 'right') dx = box.x + box.w - (b.x + b.w);
      else if (edge === 'top') dy = box.y - b.y; else if (edge === 'middle') dy = box.y + box.h / 2 - (b.y + b.h / 2); else dy = box.y + box.h - (b.y + b.h);
      moveTree(W, R.pi, R.page, h.layer, dx, dy);
    });
    syncGroups(R.page);
  };
  OPS.distribute = function (W, op, path, B) {
    var R = rootsOf(W, op, path, B);
    if (R.hits.length < 3) throw err('invalid', 'Distribute needs at least three layers.', path + '/ids');
    var v = op.axis === 'v' || op.axis === 'vertical' || op.axis === 'y';
    var items = R.hits.map(function (h) { return { l: h.layer, b: boxOf(R.page, h.layer) }; }).sort(function (a, b) { return v ? a.b.y - b.b.y : a.b.x - b.b.x; });
    var first = items[0].b, last = items[items.length - 1].b;
    var span = v ? last.y + last.h - first.y : last.x + last.w - first.x;
    var size = items.reduce(function (s, it) { return s + (v ? it.b.h : it.b.w); }, 0);
    var gap = (span - size) / (items.length - 1);
    var cur = v ? first.y : first.x;
    items.forEach(function (it, i) {
      if (i > 0 && i < items.length - 1) { var d = cur - (v ? it.b.y : it.b.x); moveTree(W, R.pi, R.page, it.l, v ? 0 : d, v ? d : 0); }
      cur += (v ? it.b.h : it.b.w) + gap;
    });
    syncGroups(R.page);
  };
  OPS.select = function (W, op, path, B) {
    var ids = op.ids == null && op.id == null ? [] : idsOf(op, path);
    W.select = ids.map(function (r, i) { var h = findLayer(W, r, op.page, path + '/ids/' + i, null); W.active = h.page; return h.layer.id; });
  };
  OPS['page.select'] = function (W, op, path) { W.active = pageIndex(W, op.page, path + '/page'); W.select = []; };
  OPS['page.add'] = function (W, op, path) {
    if (W.pages.length >= 50) throw err('too-large', 'A design can have up to 50 pages.', path);
    var at = op.at == null ? W.active + 1 : Math.max(0, Math.min(W.pages.length, Number(op.at) || 0));
    if (op.id != null && (typeof op.id !== 'string' || !/^[\w:.-]{1,48}$/.test(op.id) || (W.studio.pageIds || []).indexOf(op.id) >= 0)) throw err('invalid', 'A page id is unique and uses letters, numbers, "-", "_", "." or ":".', path + '/id');
    var ids = W.studio.pageIds || [];
    while (ids.length < W.pages.length) ids.push('');
    if (op.duplicate != null) {
      var src = pageIndex(W, op.duplicate, path + '/duplicate');
      W.pages.splice(at, 0, clone(W.pages[src]));
      ids.splice(at, 0, op.id || '');
      W.studio.pageIds = ids; W.active = at; W.structural = true; W.replacedPages[at] = 1;
      return Promise.resolve({ page: at });
    }
    var cur = W.pages[W.active];
    var pg = { width: op.width || cur.width, height: op.height || cur.height, background: op.background || (cur.background && cur.background.type === 'color' ? cur.background.color : '#ffffff'), layers: op.layers || [] };
    var doc = { format: LE.files.KINDS.design.id, version: 1, name: 'agent', pages: [pg] };
    return parseInto(W, doc, path, false).then(function (r) {
      W.pages.splice(at, 0, r.project.pages[0]);
      ids.splice(at, 0, op.id || '');
      W.studio.pageIds = ids; W.active = at; W.structural = true; W.replacedPages[at] = 1;
      return { page: at };
    });
  };
  OPS['page.remove'] = function (W, op, path) {
    if (W.pages.length < 2) throw err('invalid', 'A design needs at least one page.', path);
    var pi = pageIndex(W, op.page, path + '/page');
    W.pages.splice(pi, 1);
    if (W.studio.pageIds) W.studio.pageIds.splice(pi, 1);
    W.active = Math.min(W.active > pi ? W.active - 1 : W.active, W.pages.length - 1);
    W.structural = true;
  };
  OPS['page.resize'] = function (W, op, path) {
    var pi = pageIndex(W, op.page, path + '/page');
    var page = W.pages[pi];
    ['width', 'height'].forEach(function (k) { if (typeof op[k] !== 'number' || op[k] < 16 || op[k] > 20000) throw err('invalid', k + ' must be a number of pixels from 16 to 20000.', path + '/' + k); });
    var sx = op.width / page.width, sy = op.height / page.height, k = (Math.abs(sx) + Math.abs(sy)) / 2;
    if (op.scaleContent !== false) {
      layerList(page).forEach(function (l) {
        l.x = r2(l.x * sx); l.y = r2(l.y * sy); l.w = r2(l.w * sx); l.h = r2(l.h * sy);
        if (l.type === 'text') l.size = Math.max(1, r2(l.size * k));
        if (l.type === 'path') { (l.points || []).forEach(function (p) { p[0] *= sx; p[1] *= sy; }); l.width = r2(l.width * k); }
        touch(W, pi, l.id);
      });
    }
    page.width = Math.round(op.width); page.height = Math.round(op.height);
    W.pagesTouched[pi] = 1;
    if (pi === W.active) W.resizedActive = true;
  };
  /* After a resize: a layer that touched page edges stays on them (a bottom band stays at the bottom, a full-width strip
     stays full width). o: the layer before (page w0 × h0); l: after (page W × H). Text keeps its width. */
  function pinEdges(o, l, w0, h0, W, H) {
    if (typeof o.x !== 'number' || typeof o.y !== 'number' || typeof o.w !== 'number' || typeof o.h !== 'number' || typeof l.w !== 'number' || typeof l.h !== 'number') return;
    var ex = w0 * 0.01, ey = h0 * 0.01, L = o.x <= ex, R = o.x + o.w >= w0 - ex, T = o.y <= ey, B = o.y + o.h >= h0 - ey, wide = l.type !== 'text' && l.type !== 'icon';
    if (L && R && wide) { l.x = 0; l.w = W; } else if (L && !R) l.x = Math.round(o.x / w0 * W * 100) / 100; else if (R && !L) l.x = Math.round((W - l.w - (w0 - o.x - o.w) / w0 * W) * 100) / 100;
    if (T && B && wide) { l.y = 0; l.h = H; } else if (T && !B) l.y = Math.round(o.y / h0 * H * 100) / 100; else if (B && !T) l.y = Math.round((H - l.h - (h0 - o.y - o.h) / h0 * H) * 100) / 100;
  }
  /* Copy to more sizes (the studio's Resize engine, as the "Copy to more sizes" panel uses it): one adapted copy of a page
     per size, after it. Ids on the copies end in -2, -3 … (the same as in a design file), so later operations can name them. */
  OPS['page.sizes'] = function (W, op, path) {
    var c = C(), pi = pageIndex(W, op.page, path + '/page'), src = W.pages[pi];
    if (!c || !c.size || typeof c.size.compute !== 'function') throw err('unsupported', 'page.sizes needs the studio.', path);
    var list = Array.isArray(op.sizes) ? op.sizes : op.sizes != null ? [op.sizes] : [];
    if (!list.length) throw err('invalid', '"sizes" lists the sizes to copy the page to: preset ids from catalog("sizes") ("ig-story"), "1200x628", or { "w": 1200, "h": 628, "name": "Link preview" }.', path + '/sizes');
    if (list.length > 40) throw err('too-large', 'At most 40 sizes at a time.', path + '/sizes');
    var slug = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
    var sizes = list.map(function (z, i) {
      var w, h, name = null, m;
      if (isObj(z)) { w = z.w != null ? z.w : z.width; h = z.h != null ? z.h : z.height; name = typeof z.name === 'string' ? z.name.slice(0, 60) : null; }
      else if (typeof z === 'string' && (m = /^\s*(\d{2,5})\s*[x×]\s*(\d{2,5})\s*$/i.exec(z))) { w = +m[1]; h = +m[2]; }
      else if (typeof z === 'string') {
        var hit = (c.SIZES || []).filter(function (s) { return s.id === z || slug(s.name) === slug(z); })[0];
        if (!hit) { var near = (c.SIZES || []).filter(function (s) { return slug(s.name).indexOf(slug(z)) >= 0 || slug(z).indexOf(s.id) >= 0; })[0]; throw err('invalid', 'No size ' + quote(String(z).slice(0, 40)) + '.' + (near ? ' Did you mean ' + quote(near.id) + '?' : '') + ' catalog("sizes") lists them.', path + '/sizes/' + i); }
        w = hit.w; h = hit.h; name = hit.name;
      }
      if (typeof w !== 'number' || typeof h !== 'number' || w < 16 || h < 16 || w > 20000 || h > 20000) throw err('invalid', 'A size is 16 to 20000 pixels a side: "1080x1920", a preset id, or { "w", "h" }.', path + '/sizes/' + i);
      return { w: Math.round(w), h: Math.round(h), name: name };
    });
    if (W.pages.length + sizes.length > 50) throw err('too-large', 'A design can have up to 50 pages; there is room for ' + (50 - W.pages.length) + ' more.', path + '/sizes');
    var taken = {};
    W.pages.forEach(function (pg) { layerList(pg).forEach(function (l) { taken[l.id] = 1; }); });
    var cover = layerList(src).filter(function (l) { return l.type === 'image' && l.x <= src.width * 0.02 && l.y <= src.height * 0.02 && l.x + l.w >= src.width * 0.98 && l.y + l.h >= src.height * 0.98; })[0];
    var ids = W.studio.pageIds || [];
    while (ids.length < W.pages.length) ids.push('');
    var made = [];
    sizes.forEach(function (z, i) {
      var d = c.size.compute(clone(src), z.w, z.h, { fit: 'cover', focal: { x: 0.5, y: 0.5 }, scaleContent: true, baseId: cover ? cover.id : null });
      delete d.carousel; delete d.id; delete d.hidden;
      var before = layerList(src);
      layerList(d).forEach(function (l, li) { var o = before[li]; if (o && l.type !== 'group' && l.type !== 'path' && !(cover && l.id === cover.id)) pinEdges(o, l, src.width, src.height, z.w, z.h); });
      d.name = z.name ? z.name + ' · ' + z.w + ' × ' + z.h : z.w + ' × ' + z.h;
      var map = {};
      layerList(d).forEach(function (l) { var n = 2; while (taken[l.id + '-' + n]) n++; var nid = (l.id + '-' + n).slice(0, 48); taken[nid] = 1; map[l.id] = nid; });
      layerList(d).forEach(function (l) { l.id = map[l.id] || l.id; if (l.groupId && map[l.groupId]) l.groupId = map[l.groupId]; });
      var at = pi + 1 + i;
      W.pages.splice(at, 0, d);
      ids.splice(at, 0, '');
      W.replacedPages[at] = 1;
      made.push({ page: at, width: z.w, height: z.h, name: z.name, ids: map });
    });
    W.studio.pageIds = ids; W.active = pi + 1; W.structural = true;
    return { page: pi + 1, pages: made, note: 'Layer ids on the new pages end in -2, -3 …; "ids" maps each original id to its copy.' };
  };
  OPS['page.background'] = function (W, op, path) {
    var pi = pageIndex(W, op.page, path + '/page');
    var page = W.pages[pi];
    var bg = op.background != null ? op.background : op.color;
    if (bg == null) throw err('invalid', 'Give "background": a colour like "#14213D", or a gradient / pattern / image object.', path + '/background');
    return parseInto(W, miniDoc(page, [], bg), path, false).then(function (r) {
      page.background = r.project.pages[0].background;
      W.pagesTouched[pi] = 1;
      if (r.regenerate && r.regenerate.length) (W.regenPages = W.regenPages || []).push(pi);
    });
  };
  OPS.replace = function (W, op, path) {
    var design = op.design || op.document;
    if (typeof design === 'string') { try { design = safeJson(design); } catch (e) { throw err('invalid', e instanceof AgentError ? e.message : 'design is not valid JSON.', path + '/design'); } }
    if (!isObj(design)) throw err('invalid', '"replace" needs "design": an open-format document { "format": "justedit-design", "version": 1, "pages": [ … ] }.', path + '/design');
    if (!design.format) design = Object.assign({ format: LE.files.KINDS.design.id, version: 1 }, design);
    return parseInto(W, design, path + '/design', 'raw', { allowEmpty: op.allowEmpty }).then(function (r) {
      var P = r.project, st = P.meta.studio || {};
      if (op.page != null) {
        var pi = pageIndex(W, op.page, path + '/page');
        W.pages[pi] = P.pages[0];
        W.replacedPages[pi] = 1;
        if (W.pages[pi].width !== (r.project.pages[0].width)) W.structural = true;
        W.structural = true;
      } else {
        W.pages = P.pages;
        W.active = 0;
        W.name = P.name;
        W.renamed = true;
        W.studio.pageIds = P.pages.map(function (pg, i) { return pg.id || (st.pageIds || [])[i] || ''; });
        W.studio.variables = st.variables || null;
        W.studio.remix = st.remix || null;
        W.pages.forEach(function (p, i) { W.replacedPages[i] = 1; });
        W.structural = true;
      }
      if (r.regenerate && r.regenerate.length) W.regenPages = (W.regenPages || []).concat(op.page != null ? [pageIndex(W, op.page)] : r.regenerate);
    });
  };
  OPS.rename = function (W, op, path) {
    var n = str(op.name, 160);
    if (!n) throw err('invalid', '"name" is the design name (plain text).', path + '/name');
    W.name = n; W.renamed = true;
  };
  OPS['text.replace'] = function (W, op, path, B) {
    if (typeof op.find !== 'string' || !op.find) throw err('invalid', '"find" is the text to look for.', path + '/find');
    if (typeof op.replace !== 'string') throw err('invalid', '"replace" is the new text (it can be "").', path + '/replace');
    var pages = op.page === 'all' ? W.pages.map(function (p, i) { return i; }) : [pageIndex(W, op.page, path + '/page')];
    var only = op.ids ? (Array.isArray(op.ids) ? op.ids : [op.ids]) : null;
    var esc = op.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var rx = new RegExp(esc, op.matchCase ? 'g' : 'gi');
    var targets = [];
    pages.forEach(function (pi) {
      layerList(W.pages[pi]).forEach(function (l, idx) {
        if (l.type !== 'text' || (only && only.indexOf(l.id) < 0 && only.indexOf(l.name) < 0)) return;
        rx.lastIndex = 0;
        if (rx.test(String(l.text || ''))) targets.push({ page: pi, index: idx, layer: l });
      });
    });
    if (!targets.length) throw err('invalid', 'No text contains ' + quote(op.find) + '.', path + '/find');
    var chain = Promise.resolve();
    targets.forEach(function (t) {
      chain = chain.then(function () {
        var hit = findLayer(W, t.layer.id, t.page, path, B);
        return updateLayer(W, hit, { text: String(hit.layer.text).replace(rx, function () { return op.replace; }) }, path, B);
      });
    });
    return chain.then(function () { return { replaced: targets.length, ids: targets.map(function (t) { return t.layer.id; }) }; });
  };
  OPS['image.fill'] = function (W, op, path, B) {
    var hit = findLayer(W, op.id, op.page, path + '/id', B);
    if (hit.layer.type !== 'image') throw err('invalid', quote(hit.layer.id) + ' is a ' + hit.layer.type + ' layer; image.fill needs an image layer or photo slot.', path + '/id');
    if (typeof op.src !== 'string' || !op.src) throw err('invalid', '"src" is a data:image/… URI, an https:// URL (the person is asked), or a relative path (the person picks the file).', path + '/src');
    var set = { src: op.src };
    if (op.fit) set.fit = op.fit;
    return updateLayer(W, hit, set, path, Object.assign({}, B, { allowEmpty: false }));
  };
  OPS.recipe = function (W, op, path, B) {
    var hit = findLayer(W, op.id, op.page, path + '/id', B);
    if (hit.layer.type !== 'image') throw err('invalid', 'Recipes apply to image layers.', path + '/id');
    var rec = op.recipe;
    if (rec === null) return updateLayer(W, hit, { recipe: null }, path, B);
    if (typeof rec !== 'string') throw err('invalid', '"recipe" is a recipe id (see catalog("recipes")).', path + '/recipe');
    return updateLayer(W, hit, { recipe: op.strength != null ? { id: rec, strength: op.strength } : rec }, path, B);
  };
  OPS.collage = function (W, op, path) {
    var pi = pageIndex(W, op.page, path + '/page');
    var long = pageLong(W, pi);
    var meta = {};
    ['layout', 'template', 'count', 'spacing', 'margin', 'radius', 'border', 'aspect'].forEach(function (k) { if (op[k] != null) meta[k] = op[k]; });
    if (!meta.layout && !meta.template && !meta.count) throw err('invalid', '"collage" needs "layout" (e.g. "r-2.3"), "template" or "count".', path);
    long.collage = meta;
    long.layers = (long.layers || []).filter(function (l) { return !(meta.template && l.type === 'image' && l.slot); }).map(function (l) {
      if (l.type === 'image' && l.slot) { var o = clone(l); delete o.x; delete o.y; delete o.w; delete o.h; delete o.crop; return o; }
      return l;
    });
    return parseInto(W, { format: LE.files.KINDS.design.id, version: 1, name: 'agent', pages: [long] }, path, false).then(function (r) {
      W.pages[pi] = r.project.pages[0];
      W.replacedPages[pi] = 1;
    });
  };
  OPS.make = function (W, op, path) {
    if (!LE.makers || !LE.makers.build) throw err('unsupported', 'Quick makers are not loaded on this page.', path);
    var id = op.maker || op.id;
    return LE.makers.ready().then(function () {
      if (!LE.makers.get(id)) throw err('invalid', 'No maker ' + quote(id) + '. See catalog("makers").', path + '/maker');
      var v = LE.makers.validate(id, op.values || {});
      if (!v.ok) { var e0 = v.errors[0]; throw err('invalid', e0.message, path + '/values/' + (e0.key || ''), { errors: v.errors }); }
      return LE.makers.build(id, op.values || {}, { size: op.size, style: op.style, qrStyle: op.qrStyle });
    }).then(function (res) {
      var pg = res.pages && res.pages[0];
      if (!pg) throw err('invalid', 'The maker made no page.', path);
      layerList(pg).forEach(function (l) { if (l.type === 'image' && l.src && !W.assets[l.src]) l.src = ''; });
      var pi;
      if (op.newPage) { pi = W.active + 1; W.pages.splice(pi, 0, pg); (W.studio.pageIds || []).splice(pi, 0, ''); W.active = pi; }
      else { pi = pageIndex(W, op.page, path + '/page'); W.pages[pi] = pg; }
      W.replacedPages[pi] = 1;
      W.structural = true;
      W.warnings = W.warnings.concat((res.warnings || []).map(function (w) { return { path: path, kind: w.kind || 'maker', message: w.message || String(w) }; }));
    });
  };
  var OP_ALIASES = { 'add-layer': 'add', set: 'update', patch: 'update', delete: 'remove', order: 'reorder', 'page.background': 'page.background', background: 'page.background', 'replace-text': 'text.replace', fill: 'image.fill', maker: 'make' };

  /* ---------- the gate and the commit ---------- */
  function gate(W, p) {
    var studio = Object.assign({}, p.meta.studio || {}, { icons: W.studio.icons, qr: W.studio.qr, fx: W.studio.fx });
    delete studio.pageIds;
    /* Page ids live on the pages (open format): the working list by position is written onto them here. */
    W.pages.forEach(function (pg, i) { var pid = (W.studio.pageIds || [])[i]; if (pid) pg.id = pid; else delete pg.id; });
    if (W.studio.variables) studio.variables = W.studio.variables; else delete studio.variables;
    if (W.studio.remix) studio.remix = W.studio.remix; else delete studio.remix;
    var raw = { schema: LE.project.SCHEMA, v: LE.project.VERSION, id: p.id, name: W.name, kind: p.kind || 'design', createdAt: p.createdAt, updatedAt: p.updatedAt, pages: W.pages, activePage: W.active, assets: W.assets, meta: { app: (p.meta && p.meta.app) || '2.0', studio: studio } };
    var check = LE.project.validate(raw);
    if (!check.ok) throw err('invalid', (check.errors || ['The result is not a valid design.'])[0], '', { errors: check.errors });
    var out = check.project;
    /* Untouched layers keep their exact objects; touched layers and replaced pages take the sanitised form. */
    var pages = W.pages.map(function (pg, pi) {
      var sp = out.pages[pi];
      if (W.replacedPages[pi]) return sp;
      var byId = {};
      sp.layers.forEach(function (l) { byId[l.id] = l; });
      var res = Object.assign({}, pg);
      if (W.pagesTouched[pi]) { res.background = sp.background; res.width = sp.width; res.height = sp.height; }
      res.layers = layerList(pg).map(function (l) { return W.touched[pi + '\u0000' + l.id] ? byId[l.id] || l : l; }).filter(function (l) { return !W.touched[pi + '\u0000' + l.id] || byId[l.id]; });
      return res;
    });
    var warn = (check.errors || []).map(function (m) { return { path: '', kind: 'sanitised', message: m }; });
    return { pages: pages, active: W.active, name: W.name, assets: out.assets, studio: out.meta.studio, warnings: W.warnings.concat(warn) };
  }
  function normScene() {
    if (A.normScene) return A.normScene;
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:64px;height:64px;pointer-events:none;visibility:hidden';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
    A.normScene = new LE.Scene({ el: host, width: 64, height: 64 });
    return A.normScene;
  }
  function normalizePage(pg) {
    try { var s = normScene(); s.load(pg); var o = s.toJSON(); if (pg.id) o.id = pg.id; return o; } catch (e) { return clone(pg); }
  }
  function decodeBlob(blob, name) { return LE.load(new File([blob], name || 'image', { type: blob.type || 'image/png' })); }
  /* New images: into this device's asset store (browser) or memory only (headless), and onto the canvas. */
  function ingestAssets(W, metaOut) {
    var c = C();
    var ids = Object.keys(W.blobs).filter(function (id) { return !c.S.mem[id]; });
    return Promise.all(ids.map(function (id) {
      var blob = W.blobs[id], m = W.assets[id] || metaOut[id] || {};
      var put = HEADLESS ? Promise.resolve({ id: id }) : LE.project.putAsset({ blob: blob, name: m.name, type: m.type || blob.type, width: m.width, height: m.height, source: m.source });
      return put.then(function (meta) {
        if (meta && meta.id && meta.id !== id) throw err('invalid', 'An image could not be stored.');
        return decodeBlob(blob, m.name);
      }).then(function (canvas) {
        var meta = Object.assign({}, W.assets[id] || {}, { id: id });
        c.S.mem[id] = { meta: meta, canvas: canvas };
        c.scene.addAsset(id, canvas);
        A.blobs[id] = blob;
      });
    }));
  }
  /* Swaps the computed pages in. Synchronous: no person edit can land in the middle. */
  function swapIn(final, label) {
    var c = C(), p = c.S.project;
    var before = clone(p.pages), beforeActive = p.activePage || 0;
    var structural = final.pages.length !== before.length || final.active !== beforeActive;
    Object.keys(final.assets || {}).forEach(function (id) { if (!p.assets[id]) p.assets[id] = c.S.mem[id] ? c.S.mem[id].meta : final.assets[id]; });
    if (final.studio) ['icons', 'qr', 'fx', 'pageIds', 'variables', 'remix', 'brand'].forEach(function (k) { if (final.studio[k] != null) p.meta.studio[k] = final.studio[k]; else if (k === 'variables' || k === 'remix' || k === 'pageIds') delete p.meta.studio[k]; });
    if (final.name && final.name !== p.name) p.name = final.name;
    A.committing = true;
    try {
      if (structural) {
        p.pages = final.pages.map(function (pg, i) { return i === final.active ? normalizePage(pg) : pg; });
        c.loadPage(final.active);
      } else {
        final.pages.forEach(function (pg, i) { if (i !== beforeActive) p.pages[i] = pg; });
        var act = final.pages[beforeActive];
        if (act.id) p.pages[beforeActive].id = act.id; else delete p.pages[beforeActive].id;
        if (JSON.stringify(act) !== JSON.stringify(before[beforeActive])) {
          var norm = normalizePage(act);
          c.replaceDoc(norm, true);
          if (norm.width !== before[beforeActive].width || norm.height !== before[beforeActive].height) c.fit();
        }
      }
      if (c.renderHead) try { c.renderHead(); } catch (e) {}
    } finally { A.committing = false; }
    c.syncProject();
    var after = clone(p.pages);
    var diff = diffPages(before, after);
    A.lastSig = JSON.stringify(p.pages);
    A.lastPages = JSON.parse(A.lastSig);
    A.projectId = p.id;
    c.markDirty();
    return { before: before, after: after, beforeActive: beforeActive, afterActive: p.activePage || 0, diff: diff, structural: structural };
  }

  /* ---------- plain-language summaries ---------- */
  var TYPE_WORD = { text: ['text', 'text layers'], image: ['photo', 'photos'], shape: ['shape', 'shapes'], svg: ['graphic', 'graphics'], path: ['drawing', 'drawings'], group: ['group', 'groups'] };
  function colorWord(bg) {
    if (!bg) return '';
    var c = bg.type === 'color' ? bg.color : bg.type === 'gradient' ? (bg.colors || [])[0] : null;
    if (!c) return bg.type === 'image' ? 'a photo' : 'a new look';
    var name = '';
    try { if (LE.makers && LE.makers.colorName) name = LE.makers.colorName(c); } catch (e) {}
    return (bg.type === 'gradient' ? 'a gradient from ' : '') + (name ? name.toLowerCase() + ' (' + c + ')' : c);
  }
  /* Template fields (docs/VARIABLES.md): a batch that only defines, fills or multiplies them is named for that. */
  function fieldLabel(ops) {
    var tf = (ops || []).map(function (o) { return o && (OP_ALIASES[o.op] || o.op); }), tn = tf[tf.length - 1];
    if (!tf.length || !tf.every(function (n) { return n === 'variables.set' || n === 'values.set' || n === 'bulk.create'; })) return '';
    return tn === 'variables.set' ? 'Define fields' : tn === 'values.set' ? 'Fill in fields' : 'Add ' + (ops[ops.length - 1].rows || []).length + ' pages from a list';
  }
  function summarize(diff, afterPages, ops) {
    if (fieldLabel(ops)) return fieldLabel(ops);
    var parts = [];
    var groups = {};
    diff.items.forEach(function (it) { if (!it.id) return; (groups[it.kind] = groups[it.kind] || []).push(it); });
    function nameOf(it) {
      if (it.type === 'text' && it.text) return 'text “' + it.text.replace(/\s+/g, ' ').slice(0, 28) + (it.text.length > 28 ? '…' : '') + '”';
      var w = (TYPE_WORD[it.type] || ['layer'])[0];
      return it.name && it.name !== it.id && !/^(Image|Text|Shape|Graphic|Drawing|Group)( \d+)?$/.test(it.name) ? w + ' “' + it.name + '”' : 'a ' + w;
    }
    function many(list) {
      if (list.length === 1) return nameOf(list[0]);
      var types = {};
      list.forEach(function (i) { types[i.type] = (types[i.type] || 0) + 1; });
      var ks = Object.keys(types);
      if (ks.length === 1) return list.length + ' ' + (TYPE_WORD[ks[0]] || ['layer', 'layers'])[1];
      return list.length + ' layers';
    }
    var VERB = { added: 'Added', removed: 'Removed', moved: 'Moved', resized: 'Resized', text: 'Edited', restyled: 'Restyled', image: 'Changed the photo in' };
    ['added', 'text', 'restyled', 'image', 'moved', 'resized', 'removed'].forEach(function (k) {
      if (groups[k]) parts.push(VERB[k] + ' ' + many(groups[k]));
    });
    diff.background.forEach(function (pi) { parts.push('Changed the background to ' + colorWord(afterPages[pi] && afterPages[pi].background)); });
    diff.resized.forEach(function (pi) { var pg = afterPages[pi]; parts.push('Resized the page to ' + pg.width + ' × ' + pg.height); });
    if (diff.pagesAdded) parts.push('Added ' + (diff.pagesAdded > 1 ? diff.pagesAdded + ' pages' : 'a page'));
    if (diff.pagesRemoved) parts.push('Removed ' + (diff.pagesRemoved > 1 ? diff.pagesRemoved + ' pages' : 'a page'));
    if (!parts.length && diff.items.some(function (i) { return i.kind === 'reordered'; })) parts.push('Changed the layer order');
    if (!parts.length) return 'No visible change';
    var s = parts.slice(0, 3).join(', ');
    if (parts.length > 3) s += ' and ' + (parts.length - 3) + ' more';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- feed and undo ---------- */
  function touchedKeys(diff) {
    var out = {};
    diff.items.forEach(function (it) { if (it.id) out[it.page + '\u0000' + it.id] = it; });
    return out;
  }
  function layerAt(pages, pi, id) {
    var pg = pages[pi];
    if (!pg) return null;
    for (var i = 0; i < pg.layers.length; i++) if (pg.layers[i].id === id) return { i: i, l: pg.layers[i] };
    return null;
  }
  /* Reverts one feed entry on a page list. Returns the new pages, or null when a later change touched the same things. */
  function revertOn(pages, e) {
    if (e.structural || e.diff.pagesAdded || e.diff.pagesRemoved) return JSON.stringify(pages) === e.afterSig ? clone(e.before) : null;
    if (pages.length !== e.after.length) return null;
    var out = clone(pages);
    var keys = touchedKeys(e.diff);
    var ok = true;
    Object.keys(keys).forEach(function (k) {
      var it = keys[k], pi = it.page;
      var nowL = layerAt(pages, pi, it.id), afterL = layerAt(e.after, pi, it.id);
      if (JSON.stringify(nowL && nowL.l) !== JSON.stringify(afterL && afterL.l)) ok = false;
    });
    e.diff.background.forEach(function (pi) { if (JSON.stringify(pages[pi].background) !== JSON.stringify(e.after[pi].background)) ok = false; });
    e.diff.resized.forEach(function (pi) { if (pages[pi].width !== e.after[pi].width || pages[pi].height !== e.after[pi].height) ok = false; });
    if (!ok) return null;
    if (e.diff.items.some(function (i) { return i.kind === 'reordered'; })) {
      var pis = {};
      e.diff.items.forEach(function (i) { if (i.kind === 'reordered') pis[i.page] = 1; });
      for (var pk in pis) if (JSON.stringify(pages[pk].layers.map(function (l) { return l.id; })) !== JSON.stringify(e.after[pk].layers.map(function (l) { return l.id; }))) return null;
    }
    Object.keys(keys).forEach(function (k) {
      var it = keys[k], pi = it.page, pg = out[pi];
      var cur = layerAt(out, pi, it.id), was = layerAt(e.before, pi, it.id);
      if (cur && !was) pg.layers.splice(cur.i, 1);
      else if (cur && was) pg.layers[cur.i] = clone(was.l);
      else if (!cur && was) pg.layers.splice(Math.min(was.i, pg.layers.length), 0, clone(was.l));
    });
    e.diff.items.forEach(function (i) {
      if (i.kind !== 'reordered') return;
      var order = {};
      e.before[i.page].layers.forEach(function (l, n) { order[l.id] = n; });
      out[i.page].layers.sort(function (a, b) { return (order[a.id] == null ? 1e6 : order[a.id]) - (order[b.id] == null ? 1e6 : order[b.id]); });
    });
    e.diff.background.forEach(function (pi) { out[pi].background = clone(e.before[pi].background); });
    e.diff.resized.forEach(function (pi) { out[pi].width = e.before[pi].width; out[pi].height = e.before[pi].height; });
    return out;
  }
  function feedEntry(id) { for (var i = 0; i < A.feed.length; i++) if (A.feed[i].id === id) return A.feed[i]; return null; }
  function undoInfo(id) {
    var e = feedEntry(id);
    if (!e || e.undone) return { ok: false, code: 'invalid', message: 'Nothing to undo.' };
    var p = syncP();
    if (!p || p.id !== e.projectId) return { ok: false, code: 'conflict', message: 'That change was made in another design.' };
    var sel = revertOn(p.pages, e);
    var later = A.changes.filter(function (c) { return c.rev > e.rev; });
    return { ok: true, selective: !!sel, later: later.length, laterByPerson: later.filter(function (c) { return c.by === 'person'; }).length };
  }
  /* mode: 'selective' (only this change, when sound) or 'toHere' (the whole design back to just before it). */
  /* The agent takes back one of its own batches from this session (LEAgent.undo). Only when it can be undone on its
     own; when later changes touched the same layers the answer is "conflict" and nothing changes. */
  function agentUndo(ref) {
    var bad = entry(true, true);
    if (bad) return Promise.resolve(bad);
    var id = isObj(ref) ? (ref.entry || ref.batch) : ref;
    var mine = A.feed.filter(function (x) { return x.by === 'agent' && x.session === A.session.id && !x.undoOf; });
    var e = id == null ? mine.filter(function (x) { return !x.undone; }).pop() : mine.filter(function (x) { return x.id === id || x.batch === id; })[0];
    if (!e) return Promise.resolve(fail('invalid', id == null ? 'You have not changed anything in this session yet.' : 'No change of yours is called ' + quote(id) + '. Pass the "entry" or "batch" from an apply() answer.'));
    if (e.undone) return Promise.resolve(fail('invalid', 'That change was already undone.'));
    if (A.paused) return Promise.resolve(fail('paused', 'The person paused you. Undo when they resume.'));
    var info = undoInfo(e.id);
    if (!info.ok) return Promise.resolve(fail(info.code || 'invalid', info.message));
    if (!info.selective) return Promise.resolve(fail('conflict', 'Later changes touched the same layers, so this change cannot be taken back on its own. Read state() and change it back with a new batch instead.', { later: info.later }));
    return undoEntry(e.id, 'selective', 'agent').then(function (r) {
      if (!r.ok) return fail(r.code || 'conflict', r.message);
      return wrap({ ok: true, undone: e.id, batch: e.batch, entry: r.entry, summary: 'Undid: ' + e.summary, problems: problems() });
    });
  }
  function undoEntry(id, mode, by) {
    var e = feedEntry(id);
    if (!e || e.undone) return Promise.resolve({ ok: false, code: 'invalid', message: 'Nothing to undo.' });
    var p = syncP();
    if (!p || p.id !== e.projectId) return Promise.resolve({ ok: false, code: 'conflict', message: 'That change was made in another design.' });
    var target = mode === 'toHere' ? clone(e.before) : revertOn(p.pages, e);
    if (!target) return Promise.resolve({ ok: false, code: 'conflict', message: 'Later changes touched the same layers, so this change cannot be undone on its own. Use “Undo back to here”.' });
    var active = Math.min(mode === 'toHere' ? e.beforeActive : (p.activePage || 0), target.length - 1);
    var r = swapIn({ pages: target, active: active, assets: {}, studio: null }, 'Undo');
    if (mode === 'toHere') A.feed.forEach(function (x) { if (x.projectId === e.projectId && x.rev >= e.rev) x.undone = true; });
    else e.undone = true;
    var label = (mode === 'toHere' ? 'Undid back to before: ' : 'Undid: ') + e.summary;
    var who = by === 'agent' ? 'agent' : 'person';
    var ch = recordChange(who, r.diff, { label: label, undo: e.id, session: who === 'agent' && A.session ? A.session.id : null });
    var undoE = addFeed({ by: who, session: who === 'agent' && A.session ? A.session.id : null, agent: who === 'agent' && A.session ? A.session.name : null, label: label, summary: label, diff: r.diff, swap: r, rev: ch.rev, undoOf: e.id });
    if (who === 'agent' && A.session) A.session.seenRev = A.rev;
    emit('undo', { entry: e.id, mode: mode, rev: A.rev });
    return Promise.resolve({ ok: true, mode: mode, rev: A.rev, entry: undoE.id });
  }
  function undoSession(sessionId) {
    var p = syncP();
    if (!p) return Promise.resolve({ ok: false, code: 'invalid', message: 'No design open.' });
    var list = A.feed.filter(function (e) { return e.by === 'agent' && !e.undone && (!sessionId || e.session === sessionId) && e.projectId === p.id; });
    if (!list.length) return Promise.resolve({ ok: false, code: 'invalid', message: 'The assistant has not changed this design.' });
    var pages = p.pages;
    for (var i = list.length - 1; i >= 0 && pages; i--) pages = revertOn(pages, list[i]);
    var mode = pages ? 'selective' : 'toHere';
    var target = pages || clone(list[0].before);
    var r = swapIn({ pages: target, active: Math.min(p.activePage || 0, target.length - 1), assets: {}, studio: null }, 'Undo all');
    list.forEach(function (e) { e.undone = true; });
    var label = 'Undid everything the assistant did' + (mode === 'toHere' ? ' (back to before it started)' : '');
    var ch = recordChange('person', r.diff, { label: label });
    addFeed({ by: 'person', label: label, summary: label, diff: r.diff, swap: r, rev: ch.rev });
    return Promise.resolve({ ok: true, mode: mode, rev: A.rev });
  }
  function undoAllInfo(sessionId) {
    var p = syncP();
    if (!p) return { ok: false };
    var list = A.feed.filter(function (e) { return e.by === 'agent' && !e.undone && (!sessionId || e.session === sessionId) && e.projectId === p.id; });
    var pages = p.pages;
    for (var i = list.length - 1; i >= 0 && pages; i--) pages = revertOn(pages, list[i]);
    return { ok: !!list.length, count: list.length, selective: !!pages };
  }
  function addFeed(o) {
    var p = project();
    var e = {
      id: rid('f'), at: now(), by: o.by, source: o.source || null, session: o.session || null, agent: o.agent || null, label: o.label || '', summary: o.summary,
      ops: o.ops || null, batch: o.batch || null, rev: o.rev, diff: o.diff, before: o.swap.before, after: o.swap.after, afterSig: JSON.stringify(o.swap.after),
      beforeActive: o.swap.beforeActive, structural: o.swap.structural, projectId: p ? p.id : null, undone: false, undoOf: o.undoOf || null, thumb: null
    };
    A.feed.push(e);
    if (A.feed.length > LIMITS.feed) A.feed.splice(0, A.feed.length - LIMITS.feed);
    emit('feed', publicFeedEntry(e));
    return e;
  }
  function publicFeedEntry(e) {
    return { id: e.id, at: e.at, by: e.by, source: e.source, agent: e.agent, label: e.label, summary: e.summary, rev: e.rev, undone: e.undone, ops: e.ops, structural: e.structural };
  }

  /* ---------- sessions, consent, pause ---------- */
  var COLORS = ['#B3510B', '#2F6BFF', '#D07A45', '#E0668E']; /* the first is the agent colour: Apricot 600, distinct from the blue of selection */
  function sessionInfo() {
    var s = A.session;
    return s ? { id: s.id, name: s.name, task: s.task, startedAt: s.startedAt, color: s.color, batches: s.batches } : null;
  }
  function personBusy() { return now() < A.busyUntil || (A.ui && A.ui.busy && A.ui.busy()); }
  function setPaused(on, reason) {
    if (on === A.paused && reason === A.pauseReason) return;
    A.paused = !!on;
    A.pauseReason = on ? reason || 'person' : null;
    if (on) {
      if (A.ui && A.ui.finish) A.ui.finish();
      A.queue.forEach(function (b) { settleQueued(b); });
      emit('pause', { reason: A.pauseReason, queued: A.queue.length });
    } else {
      emit('resume', { queued: A.queue.length });
      pump();
    }
  }
  function settleQueued(b) {
    if (b.answered) return;
    b.answered = true;
    b.resolve(wrap({ ok: true, queued: true, paused: true, code: 'paused', batch: b.id, position: A.queue.indexOf(b) + 1, reason: A.pauseReason,
      message: A.pauseReason === 'person-editing' ? 'The person is editing. Your batch is queued and runs when they press Resume. Poll state().paused or wait for on("resume"); result(batch) has the outcome.' : 'The person paused you. Your batch is queued and runs when they resume. result(batch) has the outcome.' }, b.session));
  }
  function stopAll(reason, code) {
    if (A.running) A.running.cancelled = { reason: reason, code: code || 'interrupted' };
    var q = A.queue.splice(0);
    q.forEach(function (b) {
      var res = { ok: false, code: code || 'interrupted', reason: reason, batch: b.id, message: reason };
      A.results[b.id] = res;
      if (b.session) A.unseen.push(b.id);
      if (!b.answered) { b.answered = true; b.resolve(wrap(Object.assign({ state: stateLite() }, res), b.session)); }
    });
    return q.length;
  }

  /* ---------- the queue ---------- */
  function enqueue(b) {
    return new Promise(function (resolve) {
      b.resolve = resolve;
      if (A.queue.length >= LIMITS.queue) { resolve(wrap({ ok: false, code: 'too-large', message: 'Too many queued batches (' + LIMITS.queue + '). Wait for them to finish.' }, b.session)); return; }
      A.queue.push(b);
      /* A new batch while the last one is still being shown: end that animation on its committed values (not when the
         person chose to watch slowly), so a quick agent is not slowed down by its own history. */
      if (A.running && A.running.presenting && A.speed !== 'slow' && A.ui && A.ui.finish) A.ui.finish();
      emit('queue', { queued: A.queue.length });
      if (A.paused) settleQueued(b);
      pump();
    });
  }
  function pump() {
    if (A.running || A.paused || !A.queue.length) return;
    /* Never land inside the person's gesture: wait until they let go (an edit while batches are queued pauses instead). */
    if (personBusy() && !HEADLESS) { clearTimeout(A.waitT); A.waitT = setTimeout(pump, 200); return; }
    var b = A.queue.shift();
    A.running = b;
    emit('queue', { queued: A.queue.length, running: b.id });
    runBatch(b).then(function (res) {
      var present = res._present || null;
      delete res._present;
      A.results[b.id] = res;
      if (b.answered && b.session) A.unseen.push(b.id);
      if (present && A.ui && A.ui.present && !HEADLESS) {
        /* The data is committed: answer now and show the change after, unless the agent asked to wait (wait: true) or
           the person chose to watch slowly. */
        var waitShown = b.wait === true || (A.speed === 'slow' && b.wait !== false);
        if (!waitShown && !b.answered) { b.answered = true; b.resolve(wrap(res, b.session)); }
        b.presenting = true;
        return present().catch(function (e) { console.error(e); }).then(function () { b.presenting = false; finishRun(b, res); });
      }
      finishRun(b, res);
    }).catch(function (e) {
      console.error(e);
      finishRun(b, { ok: false, code: 'invalid', message: 'Something went wrong while applying the batch: ' + String(e && e.message || e).slice(0, 200), batch: b.id });
    });
  }
  function finishRun(b, res) {
    A.running = null;
    if (!b.answered) { b.answered = true; b.resolve(wrap(res, b.session)); }
    emit('batch', { batch: b.id, ok: res.ok, code: res.code || null, applied: res.applied || 0, rev: A.rev, source: b.source || 'agent' });
    pump();
  }

  /* Runs one batch: compute on a working copy, gate it, then swap it in at once. */
  function runBatch(b) {
    var attempt = 0;
    function once() {
      attempt++;
      var c = C();
      try { ensureProject(); } catch (e) { return Promise.resolve(failRes(b, e)); }
      var p = syncP();
      if (b.ifRev != null && b.ifRev !== A.rev) {
        return Promise.resolve({ ok: false, code: 'conflict', batch: b.id, applied: 0, message: 'The design changed since rev ' + b.ifRev + ' (now ' + A.rev + '). Nothing was applied. "changes" lists what changed; read state() and send the batch again.', changes: changesSince(b.ifRev), errors: [] });
      }
      var sigBase = A.lastSig;
      var W = makeWork(p);
      var errors = [], applied = 0, results = [];
      var chain = Promise.resolve();
      b.ops.forEach(function (op, i) {
        chain = chain.then(function () {
          var path = '/ops/' + i;
          var snap = JSON.stringify({ pages: W.pages, active: W.active, studio: W.studio, name: W.name, select: W.select });
          var fn;
          return Promise.resolve().then(function () {
            if (!isObj(op)) throw err('invalid', 'Each operation is an object like { "op": "add", … }.', path);
            var name = OP_ALIASES[op.op] || op.op;
            fn = OPS[name];
            if (!fn) throw err('invalid', 'Unknown operation ' + quote(op.op) + '.' + (meant(op.op, Object.keys(OPS).concat(Object.keys(OP_ALIASES))) || ' Operations: ' + Object.keys(OPS).join(', ') + '.'), path + '/op');
            return fn(W, op, path, b);
          }).then(function (out) {
            applied++;
            results.push(Object.assign({ op: i, ok: true }, out || {}));
          }, function (e) {
            if (!(e instanceof AgentError)) e = err('invalid', String(e && e.message || e).slice(0, 300), path);
            var s = JSON.parse(snap);
            W.pages = s.pages; W.active = s.active; W.studio = s.studio; W.name = s.name; W.select = s.select;
            var o = { op: i, path: e.path || path, code: e.code, message: e.message };
            var more = e.extra && Array.isArray(e.extra.errors) ? e.extra.errors.slice(1) : [];
            if (e.extra) Object.keys(e.extra).forEach(function (k) { if (k !== 'errors') o[k] = e.extra[k]; });
            errors.push(o);
            /* Every mistake in this operation, each with its own path, so one answer is enough to fix them all. */
            more.forEach(function (x) { if (errors.length < 40) errors.push({ op: i, path: x.path || o.path, code: e.code, message: typeof x === 'string' ? x : x.message }); });
            results.push({ op: i, ok: false, code: e.code });
          });
        });
      });
      return chain.then(function () {
        if (errors.length && !b.partial) {
          var code = errors.every(function (x) { return x.code === 'conflict'; }) ? 'conflict' : errors[0].code;
          return { ok: false, code: code, batch: b.id, applied: 0, errors: errors, message: 'Nothing was changed: ' + errors.length + ' operation' + (errors.length > 1 ? 's' : '') + ' failed. Fix them and send the batch again (or pass partial: true).', changes: code === 'conflict' ? changesSince(b.knownRev) : undefined };
        }
        if (!applied) return { ok: errors.length === 0, code: errors.length ? errors[0].code : undefined, batch: b.id, applied: 0, errors: errors, message: errors.length ? 'No operation could be applied.' : 'Nothing to do.' };
        var final;
        try { final = gate(W, project()); } catch (e) { return failRes(b, e); }
        if (b.dryRun) return dryResult(b, p, final, applied, errors, results);
        return ingestAssets(W, final.assets).then(function () {
          syncP();
          if (A.lastSig !== sigBase || project() !== p) {
            if (attempt < 3) return once();
            return { ok: false, code: 'conflict', batch: b.id, applied: 0, message: 'The person kept editing while this batch was prepared. Nothing was applied; read state() and try again.', errors: [] };
          }
          if (b.cancelled) return { ok: false, code: b.cancelled.code, reason: b.cancelled.reason, batch: b.id, applied: 0, message: b.cancelled.reason + ' before this batch was applied. Nothing was changed.', state: stateLite() };
          var regen = W.regenPages || [];
          var r = swapIn(final, b.label);
          if (W.select && C()) { try { C().scene.select(W.select.filter(function (id) { return layerAt(r.after, r.afterActive, id); })); } catch (e) {} }
          if (r.diff.empty) {
            var plain = { ok: true, batch: b.id, applied: applied, errors: errors, results: results, message: W.after && W.after.length ? 'Applied; the follow-up jobs ran after it.' : 'Applied, but nothing visible changed.', summary: fieldLabel(b.ops) || undefined, problems: problems() };
            return W.after && W.after.length ? runAfterJobs(W.after, plain) : plain;
          }
          var summary = summarize(r.diff, r.after, b.ops);
          var ch = recordChange(b.by || 'agent', r.diff, { label: b.label || summary, batch: b.id, session: b.session ? b.session.id : null });
          var e = addFeed({ by: b.by || 'agent', source: b.source, session: b.session ? b.session.id : null, agent: b.session ? b.session.name : (b.sourceName || null), label: b.label || '', summary: summary, ops: clone(b.ops).slice(0, 60), batch: b.id, rev: ch.rev, diff: r.diff, swap: r });
          if (b.session) { b.session.batches++; b.session.seenRev = A.rev; }
          if (!HEADLESS && C() && !C().S.noSave) C().saveNow();
          regenAfter(regen);
          var out = { ok: true, batch: b.id, applied: applied, errors: errors, results: results, summary: summary, entry: e.id, changed: compactChange(ch).layers, problems: problems(), warnings: final.warnings.length ? final.warnings.slice(0, 20) : undefined };
          if (errors.length) { out.partial = true; out.failed = errors.length; out.message = errors.length + ' operation' + (errors.length > 1 ? 's' : '') + ' failed and ' + (errors.length > 1 ? 'were' : 'was') + ' left out (partial: true). See "errors".'; }
          var speed = paceOf(b);
          out._present = function () { return A.ui && A.ui.present ? A.ui.present({ entry: publicFeedEntry(e), diff: r.diff, before: r.before, after: r.after, afterActive: r.afterActive, speed: speed, session: sessionInfo() }) : Promise.resolve(); };
          return runAfterJobs(W.after, out).then(function () {
            if (!b.image) return out;
            return pageImage(typeof b.image === 'number' ? b.image : 512).then(function (img) { out.image = img; return out; });
          });
        });
      });
    }
    return once();
  }
  /* How a batch is shown: the person's speed, except that a batch the agent marks pace: "instant" (a tiny property
     change) skips the animation, unless the person asked to watch slowly. */
  function paceOf(b) { return A.speed === 'slow' ? 'slow' : (b && b.pace === 'instant' ? 'instant' : A.speed); }
  /* dryRun: everything checked and computed on the working copy, nothing changed. → what would change and the problems it would leave. */
  function dryResult(b, p, final, applied, errors, results) {
    var c = C();
    var nowPages = clone(p.pages);
    if (c && !c.S.preview) nowPages[p.activePage || 0] = c.doc();
    var diff = diffPages(nowPages, final.pages);
    var before = problems();
    var after = [];
    try {
      var tmp = { schema: LE.project.SCHEMA, v: LE.project.VERSION, id: p.id, name: final.name, kind: p.kind || 'design', pages: final.pages, activePage: final.active, assets: Object.assign({}, p.assets, final.assets), meta: { app: '2.0', studio: final.studio } };
      after = LE.design.lint(tmp).map(function (w) { var m = /^\/pages\/(\d+)/.exec(w.path || ''); return { page: m ? Number(m[1]) : 0, layer: w.layer || null, kind: w.kind, message: w.message }; });
    } catch (e) { after = []; }
    var had = {};
    before.forEach(function (x) { had[x.kind + '|' + x.layer + '|' + x.page] = 1; });
    return { ok: true, dryRun: true, batch: b.id, applied: applied, errors: errors, results: results, partial: errors.length ? true : undefined,
      summary: diff.empty ? 'No visible change' : summarize(diff, final.pages, b.ops), changed: diff.items.filter(function (i) { return i.id; }).map(function (i) { return { page: i.page, id: i.id, change: i.kind }; }),
      problems: after, newProblems: after.filter(function (x) { return !had[x.kind + '|' + x.layer + '|' + x.page]; }), warnings: final.warnings.length ? final.warnings.slice(0, 20) : undefined,
      message: 'Dry run: nothing was changed.' };
  }
  function regenAfter(list) {
    var Col = window.LEStudioColor, c = C();
    if (!list || !list.length || !Col || typeof Col.specToBg !== 'function' || !c) return;
    var p = c.S.project;
    list.forEach(function (i) {
      var pg = p.pages[i];
      if (!pg || !pg.background || !pg.background.spec) return;
      Col.specToBg(c, pg.background.spec, { width: pg.width, height: pg.height }).then(function (bg) {
        if (!bg) return;
        if (i === p.activePage) { A.committing = true; try { c.scene.setBackground(bg, { history: false }); } finally { A.committing = false; } c.syncProject(); }
        else p.pages[i] = Object.assign({}, pg, { background: bg });
        settleKnown();
        c.markDirty();
      }).catch(function () {});
    });
  }
  function failRes(b, e) {
    if (!(e instanceof AgentError)) e = err('invalid', String(e && e.message || e).slice(0, 300));
    var o = { ok: false, code: e.code, batch: b.id, applied: 0, message: e.message, errors: [{ op: -1, path: e.path, code: e.code, message: e.message }] };
    if (e.extra && e.extra.errors) o.errors = o.errors.concat(e.extra.errors.slice(1).map(function (x) { return { op: -1, path: x.path || '', code: 'invalid', message: typeof x === 'string' ? x : x.message }; }));
    return o;
  }

  /* ---------- responses ---------- */
  function wrap(res, session) {
    res = res || {};
    res.protocol = PROTOCOL;
    res.rev = A.rev;
    res.paused = A.paused;
    if (A.paused) res.pauseReason = A.pauseReason;
    var s = session || A.session;
    var pend = { notes: [], interrupted: null, results: [], changes: [] };
    var p = project();
    if (p && A.newNotes.length && (session || A.session)) {
      var ids = A.newNotes.splice(0);
      pend.notes = notesList(p).filter(function (n) { return ids.indexOf(n.id) >= 0 && n.status === 'open'; });
    }
    if (p) pend.openNotes = notesList(p).filter(function (n) { return n.status === 'open'; }).length;
    if (A.stopped) pend.interrupted = { reason: A.stopped.reason, at: A.stopped.at };
    if (A.unseen.length && s) {
      pend.results = A.unseen.splice(0).map(function (id) { var r = A.results[id] || {}; return { batch: id, ok: !!r.ok, code: r.code || null, applied: r.applied || 0, summary: r.summary || r.message || '' }; });
    }
    if (s && s.seenRev != null && s.seenRev < A.rev) pend.changes = changesSince(s.seenRev).filter(function (c) { return c.by === 'person'; });
    res.pending = pend;
    if (s && A.session === s) s.seenRev = A.rev;
    return JSON.parse(JSON.stringify(res));
  }
  function fail(code, message, extra) { return wrap(Object.assign({ ok: false, code: code, message: message }, extra || {})); }
  function noSession() {
    var e = A.ended;
    var why = !e ? 'There is no agent session. Call LEAgent.begin({ name, task }) first (the person is asked once).'
      : e.reason === 'taken-over' ? 'The person took over at ' + timeStr(e.at) + ' and ended your session. Stop editing and tell them in chat what you were doing. If they want you to continue, call begin({ name, task }) again — they will be asked.'
        : e.reason === 'off' ? 'The person turned agent mode off at ' + timeStr(e.at) + '. Ask them in chat before calling begin again.'
          : e.reason === 'reload' ? 'The page was reloaded, so your session ended. Committed changes are saved. Call begin({ name, task }) again to continue.'
            : 'Your session has ended. Call begin({ name, task }) to start a new one.';
    return fail('no-session', why, { reason: e ? e.reason : 'none' });
  }
  /* Common entry checks: a Stop is reported once, with a fresh state; mutating calls need a session. */
  function entry(needSession, needMode) {
    if (A.stopped && A.session && !A.stopped.reported) {
      A.stopped.reported = true;
      return fail('interrupted', 'The person stopped the session' + (A.stopped.cancelled ? ' and cancelled ' + A.stopped.cancelled + ' queued batch' + (A.stopped.cancelled > 1 ? 'es' : '') : '') + '. Re-plan from this state; nothing queued will run.', { reason: 'The person stopped the session', state: stateLite() });
    }
    if (needSession && !A.session) return noSession();
    if (needMode && !A.mode && !A.session && A.ended) return noSession();
    if (needMode && !A.mode && !A.session) return fail('consent', 'Agent mode is off. Call LEAgent.begin({ name, task }) to ask the person, or ask them to open the studio with ?agent=1.');
    if (!C()) return fail('unsupported', 'The studio is still loading. Try again in a moment.');
    return null;
  }

  /* ---------- reading ---------- */
  function designOf(p) {
    try { return JSON.parse(LE.design.stringify(p, { images: 'ids' }).text); } catch (e) { return null; }
  }
  function problems(all) {
    var p = project();
    if (!p || !LE.design) return [];
    try {
      return LE.design.lint(p).map(function (w) {
        var m = /^\/pages\/(\d+)/.exec(w.path || '');
        return { page: m ? Number(m[1]) : 0, layer: w.layer || null, kind: w.kind, message: w.message };
      });
    } catch (e) { return []; }
  }
  function pagesInfo(p) {
    var ids = (p.meta.studio && p.meta.studio.pageIds) || [];
    return p.pages.map(function (pg, i) { return { index: i, id: pg.id || ids[i] || null, width: pg.width, height: pg.height, layers: (pg.layers || []).length, current: i === (p.activePage || 0) }; });
  }
  function stateLite() {
    var p = project();
    if (!p) return { design: null, page: 0, pages: [], selection: [] };
    return { design: designOf(p), page: p.activePage || 0, pages: pagesInfo(p), selection: C().scene.selection(), rev: A.rev };
  }
  function pageImage(maxEdge) {
    var c = C(), p = project();
    if (!p) return Promise.resolve(null);
    var pg = p.pages[p.activePage || 0];
    var scale = Math.min(1, (maxEdge || 512) / Math.max(pg.width, pg.height));
    return c.hiddenRender(pg, scale).then(function (cv) { return cv.toDataURL('image/png'); }).catch(function () { return null; });
  }
  function fontsInfo() {
    var n = 0;
    try { n = LE.fonts && LE.fonts.list ? LE.fonts.list().length : 0; } catch (e) {}
    return { count: n, search: 'LEAgent.catalog("fonts", "serif")  — or {"op":"catalog","kind":"fonts","q":"serif"} in the console' };
  }

  /* ---------- check: problems with suggested fixes ---------- */
  function hexOf(c) { var m = /^#([0-9a-f]{6})$/i.exec(String(c || '')); return m ? c : null; }
  function lum(hex) {
    var n = parseInt(hex.slice(1), 16);
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255);
  }
  function behindColor(page, idx) {
    for (var i = idx - 1; i >= 0; i--) {
      var l = page.layers[i], t = page.layers[idx];
      if (l.type === 'shape' && l.fill && l.fill.type === 'solid' && l.x <= t.x && l.y <= t.y && l.x + l.w >= t.x + t.w && l.y + l.h >= t.y + t.h) return hexOf(l.fill.color);
    }
    return page.background && page.background.type === 'color' ? hexOf(page.background.color) : null;
  }
  function fixFor(pr, p) {
    var pg = p.pages[pr.page];
    if (!pg || !pr.layer) return null;
    var idx = -1;
    pg.layers.forEach(function (l, i) { if (l.id === pr.layer) idx = i; });
    if (idx < 0) return null;
    var l = pg.layers[idx];
    var base = { op: 'update', id: l.id };
    if (pr.page !== (p.activePage || 0)) base.page = pr.page;
    if (pr.kind === 'overflow') return Object.assign(base, { set: { fit: 'shrink', h: Math.round(l.h) } });
    if (pr.kind === 'clipped') {
      var set = {};
      if (l.x < 0 || l.x + l.w > pg.width) { set.w = Math.min(Math.round(l.w), Math.round(pg.width * 0.9)); set.x = 'center'; }
      if (l.y < 0) set.y = Math.round(pg.height * 0.05);
      if (l.y + l.h > pg.height) set.y = Math.max(0, Math.round(pg.height - l.h - pg.height * 0.05));
      return Object.assign(base, { set: set });
    }
    if (pr.kind === 'off-page') return Object.assign(base, { set: { x: 'center', y: 'center' } });
    if (pr.kind === 'low-contrast') {
      var bg = behindColor(pg, idx);
      var col = bg && lum(bg) > 0.35 ? '#17131F' : '#FFFFFF';
      return Object.assign(base, { set: { color: col } });
    }
    if (pr.kind === 'unknown-font') return Object.assign(base, { set: { font: 'Plus Jakarta Sans' }, note: 'or pick one from catalog("fonts")' });
    if (pr.kind === 'missing-image') return { op: 'image.fill', id: l.id, src: 'data:image/png;base64,…', note: 'or { "op": "update", "id": "' + l.id + '", "set": { "src": null } } to leave an empty slot' };
    return null;
  }

  /* ---------- catalog ---------- */
  function paged(kind, items, o, total) {
    var off = Math.max(0, Number(o.offset) || 0), lim = Math.max(1, Math.min(200, Number(o.limit) || 50));
    var slice = items.slice(off, off + lim);
    return { ok: true, kind: kind, total: total != null ? total : items.length, offset: off, items: slice, next: off + lim < items.length ? off + lim : null };
  }
  function match(q, hay) { if (!q) return true; q = q.toLowerCase(); return hay.toLowerCase().indexOf(q) >= 0; }
  function catalog(kind, q, o) {
    o = isObj(q) ? q : (o || {});
    if (isObj(q)) q = q.q;
    q = q == null ? '' : String(q).trim();
    var K = String(kind || '').toLowerCase();
    if (K === 'font') K = 'fonts'; if (K === 'icon') K = 'icons'; if (K === 'shape') K = 'shapes'; if (K === 'recipe') K = 'recipes'; if (K === 'maker') K = 'makers';
    if (K === 'collage' || K === 'layouts') K = 'collages'; if (K === 'size' || K === 'page-sizes' || K === 'presets') K = 'sizes'; if (K === 'pattern') K = 'patterns'; if (K === 'filter') K = 'filters';
    try {
      if (K === 'fonts') {
        var fl = (LE.fonts && LE.fonts.list ? LE.fonts.list() : []).map(function (f) { return { id: f.family, name: f.family, category: f.category, weights: f.weights, italic: !!f.italic }; });
        return Promise.resolve(paged(K, fl.filter(function (f) { return match(q, f.name + ' ' + f.category); }), o, null));
      }
      if (K === 'icons') {
        if (!LE.assets) return Promise.resolve({ ok: false, code: 'unsupported', message: 'Icons are not loaded on this page.' });
        if (!q) return Promise.resolve(paged(K, LE.assets.sets().filter(function (s) { return s.kind !== 'shape'; }).map(function (s) { return { id: s.id + ':', name: s.name + ' (' + s.count + ')', hint: 'search with a word: catalog("icons", "sun")' }; }), o));
        var setsWanted = o.set ? [o.set] : ['lucide', 'phosphor', 'emoji', 'stickers'];
        return Promise.all(setsWanted.map(function (s) { return LE.assets.load(s).catch(function () {}); })).then(function () {
          var hits = LE.assets.search(q, { limit: 200, set: o.set });
          return paged(K, hits.map(function (h) { return { id: h.id, name: h.name, set: h.set }; }), o);
        });
      }
      if (K === 'shapes') {
        var sh = (LE.assets ? LE.assets.shapes() : []).map(function (s) { return { id: s.id, name: s.name || s.id }; });
        return Promise.resolve(paged(K, sh.filter(function (s) { return match(q, s.id + ' ' + s.name); }), o));
      }
      if (K === 'recipes') {
        var rl = (LE.recipes && LE.recipes.builtins ? LE.recipes.builtins : []).map(function (r) { var m = r.metadata || {}; return { id: m.id, name: m.name, category: m.category, tags: m.tags }; });
        return Promise.resolve(paged(K, rl.filter(function (r) { return match(q, r.id + ' ' + r.name + ' ' + r.category + ' ' + (r.tags || []).join(' ')); }), o));
      }
      if (K === 'makers') {
        if (!LE.makers) return Promise.resolve({ ok: false, code: 'unsupported', message: 'Makers are not loaded on this page.' });
        return LE.makers.ready().then(function () {
          var ml = LE.makers.list().map(function (m) {
            return { id: m.id, name: m.name, category: m.category, summary: m.summary, styles: (m.styles || []).map(function (s) { return s.id; }),
              sizes: (m.sizes || ['square', 'portrait', 'story']).map(function (s) { return typeof s === 'string' ? s : s.id; }),
              inputs: (m.inputs || []).map(function (i) { return { key: i.key, type: i.type, required: !!i.required, max: i.max, options: i.options }; }) };
          });
          return paged(K, ml.filter(function (m) { return match(q, m.id + ' ' + m.name + ' ' + m.category + ' ' + m.summary); }), o);
        });
      }
      if (K === 'collages') {
        var G = LE.collage && LE.collage.layouts ? LE.collage : null;
        if (!G) return Promise.resolve({ ok: false, code: 'unsupported', message: 'Collage layouts are not loaded on this page.' });
        if (/^\d+$/.test(q)) {
          var p = project(), pg = p ? p.pages[p.activePage || 0] : { width: 1080, height: 1080 };
          return Promise.resolve(paged(K, G.layouts(Number(q), pg.width / pg.height).map(function (l) { return { id: l.id, name: l.name || l.id, cells: l.cells.length, use: { op: 'collage', layout: l.id } }; }), o));
        }
        return G.index().then(function (ix) {
          var st = (ix.styles || []).filter(function (s) { return match(q, s.id + ' ' + s.name + ' ' + (s.tags || []).join(' ')); });
          if (st.length === 1 || o.style) {
            return G.loadStyle(o.style || st[0].id).then(function (pack) {
              return paged(K, (pack.templates || []).map(function (t) { return { id: t.id, name: t.name || t.id, style: pack.id, use: { op: 'collage', template: t.id } }; }), o);
            });
          }
          return paged(K, st.map(function (s) { return { id: s.id, name: s.name, slots: s.slotCount, templates: s.count, kind: 'style', hint: 'catalog("collages", "' + s.id + '") lists its templates; a number like catalog("collages", "4") lists layouts for 4 photos' }; }), o);
        });
      }
      if (K === 'stock' || K === 'online') return stockSearch(q, o);
      if (K === 'shapegen' || K === 'shape-generator' || K === 'generators') {
        return shapesReady().then(function (S) { var g = shapeGenCatalog(S, q); return { ok: true, kind: 'shapegen', mixes: g.mixes, presets: g.presets, families: g.families, palettes: g.palettes, hint: 'Use one with { op: "shape.generate", mix | preset | family, p, seed, palette, random, x, y, w }.' }; });
      }
      if (K === 'sizes') {
        var sz = ((C() && C().SIZES) || []).map(function (s) { return { id: s.id, name: s.name, group: s.group, width: s.w, height: s.h }; });
        return Promise.resolve(paged(K, sz.filter(function (s) { return match(q, s.id + ' ' + s.name + ' ' + s.group); }), o));
      }
      if (K === 'patterns') {
        var pt = (LE.assets && LE.assets.patterns ? LE.assets.patterns() : []).map(function (x) { return { id: x.id || x[0], name: x.name || x[1] }; });
        return Promise.resolve(paged(K, pt.filter(function (x) { return match(q, x.id + ' ' + x.name); }), o));
      }
      if (K === 'filters') {
        var fk = LE.presets && LE.presets.filters ? Object.keys(LE.presets.filters) : [];
        return Promise.resolve(paged(K, fk.filter(function (k) { return match(q, k); }).map(function (k) { return { id: k, name: k }; }), o));
      }
    } catch (e) { return Promise.resolve({ ok: false, code: 'invalid', message: String(e && e.message || e) }); }
    return Promise.resolve({ ok: false, code: 'invalid', message: 'Unknown catalog ' + quote(kind) + '. Kinds: fonts, icons, shapes, recipes, makers, collages, sizes, patterns, filters.' });
  }

  /* ---------- find ---------- */
  var TYPE_SYN = { photo: 'image', photos: 'image', image: 'image', images: 'image', picture: 'image', pictures: 'image', slot: 'image', slots: 'image',
    text: 'text', texts: 'text', words: 'text', label: 'text', labels: 'text', shape: 'shape', shapes: 'shape', box: 'shape', boxes: 'shape',
    icon: 'svg', icons: 'svg', sticker: 'svg', stickers: 'svg', graphic: 'svg', graphics: 'svg', svg: 'svg', drawing: 'path', drawings: 'path', group: 'group', groups: 'group' };
  function find(query) {
    var p = project();
    if (!p) return [];
    var q = isObj(query) ? query : { q: String(query == null ? '' : query) };
    var pages = q.page === 'all' || q.page == null ? p.pages.map(function (x, i) { return i; }) : [Number(q.page) || 0];
    var all = [];
    pages.forEach(function (pi) { (p.pages[pi] ? p.pages[pi].layers : []).forEach(function (l, z) { all.push({ l: l, page: pi, z: z }); }); });
    function out(x, score) {
      var l = x.l;
      return { id: l.id, name: l.name || '', type: l.type, page: x.page, z: x.z, text: l.type === 'text' ? String(l.text || '').slice(0, 200) : undefined, x: r2(l.x), y: r2(l.y), w: r2(l.w), h: r2(l.h), slot: l.type === 'image' && l.slot ? true : undefined, empty: l.type === 'image' && !l.src ? true : undefined, score: score };
    }
    if (q.id) return all.filter(function (x) { return x.l.id === q.id; }).map(function (x) { return out(x, 100); });
    var res = all;
    if (q.type) { var t = TYPE_SYN[q.type] || q.type; res = res.filter(function (x) { return x.l.type === t; }); }
    if (q.name) res = res.filter(function (x) { return String(x.l.name || '').toLowerCase().indexOf(String(q.name).toLowerCase()) >= 0; });
    if (q.text) res = res.filter(function (x) { return x.l.type === 'text' && String(x.l.text || '').toLowerCase().indexOf(String(q.text).toLowerCase()) >= 0; });
    if (!q.q) return res.map(function (x) { return out(x, 50); });
    var s = q.q.toLowerCase().trim();
    /* What the person has selected: "make this bigger" → find("selection"). */
    if (/^(the )?(selection|selected( layers?)?|current selection|this|these|that|those)$/.test(s)) {
      var sel = C() && C().scene ? C().scene.selection() : [];
      return res.filter(function (x) { return sel.indexOf(x.l.id) >= 0; }).map(function (x) { return out(x, 100); });
    }
    var exact = res.filter(function (x) { return x.l.id === q.q || String(x.l.name || '').toLowerCase() === s; });
    if (exact.length) return exact.map(function (x) { return out(x, 100); });
    var one = /^(the|a|an)\s+/.test(s);
    var allWord = /^(all|every)\s+(the\s+)?/.test(s);
    s = s.replace(/^(the|a|an|all|every)\s+(the\s+)?/, '').replace(/\s+(layers?|ones?)$/, '');
    var type = TYPE_SYN[s];
    var scored;
    if (/^(title|headline|heading|header|main text)$/.test(s)) {
      scored = res.filter(function (x) { return x.l.type === 'text'; }).map(function (x) {
        var named = /title|headline|heading/i.test(x.l.id + ' ' + (x.l.name || '')) ? 1000 : 0;
        return { x: x, sc: named + (x.l.size || 0) };
      }).sort(function (a, b) { return b.sc - a.sc; });
      if (scored.length) return (allWord ? scored : scored.slice(0, 1)).map(function (o) { return out(o.x, 90); });
    }
    if (/^(background|backdrop)$/.test(s)) return [{ id: '@background', type: 'background', page: p.activePage || 0, background: clone(p.pages[p.activePage || 0].background), hint: 'change it with { "op": "page.background", "background": "#14213D" }' }];
    if (type) {
      var list = res.filter(function (x) { return x.l.type === type; });
      if (type === 'image' && /slot/.test(s)) list = list.filter(function (x) { return x.l.slot; });
      return (one && !allWord ? list.slice(-1) : list).map(function (x) { return out(x, 80); });
    }
    scored = res.map(function (x) {
      var hay = (x.l.id + ' ' + (x.l.name || '') + ' ' + (x.l.type === 'text' ? x.l.text || '' : '')).toLowerCase();
      var sc = 0;
      s.split(/\s+/).forEach(function (tok) { if (tok && hay.indexOf(tok) >= 0) sc += 20; });
      return { x: x, sc: sc };
    }).filter(function (o) { return o.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; });
    return (one ? scored.slice(0, 1) : scored).map(function (o) { return out(o.x, o.sc); });
  }

  /* ---------- link channel (#ops=) ---------- */
  function b64urlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function streamBytes(bytes, t, cap) {
    var reader = new Blob([bytes]).stream().pipeThrough(t).getReader(), chunks = [], total = 0;
    function next() {
      return reader.read().then(function (r) {
        if (r.done) { var o = new Uint8Array(total), at = 0; chunks.forEach(function (c) { o.set(c, at); at += c.length; }); return o; }
        total += r.value.length;
        if (cap && total > cap) { reader.cancel().catch(function () {}); throw new Error('too large'); }
        chunks.push(r.value);
        return next();
      });
    }
    return next();
  }
  function canDeflate() { try { return typeof CompressionStream !== 'undefined' && !!new CompressionStream('deflate-raw'); } catch (e) { return false; } }
  function opsFromHash(h) {
    var m = /(?:^#|[#&])ops=([zj][A-Za-z0-9_-]+)/.exec(String(h || ''));
    return m ? m[1] : null;
  }
  function decodeOps(payload) {
    if (!payload || payload.length > 60000) return Promise.resolve({ ok: false, message: 'This assistant link is too large or damaged.' });
    var bytes;
    try { bytes = b64urlToBytes(payload.slice(1)); } catch (e) { return Promise.resolve({ ok: false, message: 'This assistant link is damaged.' }); }
    var raw = payload.charAt(0) === 'z' ? (canDeflate() ? streamBytes(bytes, new DecompressionStream('deflate-raw'), 2 * 1024 * 1024) : Promise.reject(new Error('This browser cannot open compressed links.'))) : Promise.resolve(bytes);
    return raw.then(function (out) {
      var text = new TextDecoder('utf-8', { fatal: true }).decode(out);
      var data = safeJson(text);
      if (Array.isArray(data)) data = { ops: data };
      if (!isObj(data) || !Array.isArray(data.ops) || !data.ops.length) return { ok: false, message: 'This assistant link has no operations.' };
      scan(data, '', 0);
      return { ok: true, ops: data.ops, name: str(data.name || data.agent || 'An assistant', 60), task: str(data.task || data.label || '', 200), label: str(data.label || '', 120) };
    }).catch(function (e) { return { ok: false, message: e instanceof AgentError ? e.message : 'This assistant link is damaged (' + String(e && e.message || e).slice(0, 80) + ').' }; });
  }
  function toLink(ops, o) {
    o = o || {};
    var json = JSON.stringify({ name: o.name, task: o.task, label: o.label, ops: ops });
    var bytes = new TextEncoder().encode(json);
    var base = o.base || (location.origin + location.pathname.replace(/[^/]*$/, ''));
    var make = canDeflate() && o.compress !== false ? streamBytes(bytes, new CompressionStream('deflate-raw')).then(function (z) { return 'z' + bytesToB64url(z); }) : Promise.resolve('j' + bytesToB64url(bytes));
    return make.then(function (payload) { return { ok: true, url: base + '?agent=1#ops=' + payload, payload: payload, chars: payload.length }; });
  }
  /* Human list of what a batch will do, for the confirmation sheet. */
  function describeOps(ops) {
    return (ops || []).slice(0, 40).map(function (op) {
      if (!isObj(op)) return 'Unreadable operation';
      var n = OP_ALIASES[op.op] || op.op;
      var L = op.layer || (op.layers && op.layers[0]) || {};
      switch (n) {
        case 'add': return op.layers && op.layers.length > 1 ? 'Add ' + op.layers.length + ' layers' : 'Add ' + (L.type === 'text' ? 'text “' + str(L.text, 40).replace(/^[“"']+|[”"']+$/g, '') + '”' : 'a ' + (L.type === 'icon' ? 'icon' : (TYPE_WORD[L.type] || ['layer'])[0]));
        case 'update': return 'Change ' + str(op.id || (op.ids || []).join(', '), 60) + (op.set ? ' (' + Object.keys(op.set).slice(0, 4).join(', ') + ')' : '');
        case 'remove': return 'Remove ' + str(op.id || (op.ids || []).join(', '), 60);
        case 'page.background': return 'Change the background';
        case 'page.add': return 'Add a page';
        case 'page.remove': return 'Remove page ' + str(op.page, 8);
        case 'page.resize': return 'Resize the page to ' + op.width + ' × ' + op.height;
        case 'page.sizes': return 'Copy the page to ' + (Array.isArray(op.sizes) ? op.sizes.length : 1) + ' more size' + (Array.isArray(op.sizes) && op.sizes.length > 1 ? 's' : '');
        case 'replace': return op.page != null ? 'Replace page ' + str(op.page, 8) : 'Replace the whole design';
        case 'text.replace': return 'Replace “' + str(op.find, 30) + '” with “' + str(op.replace, 30) + '”';
        case 'image.fill': return 'Put an image into ' + str(op.id, 40) + (/^https?:/i.test(op.src || '') ? ' from ' + (function () { try { return new URL(op.src).host; } catch (e) { return 'the web'; } })() : '');
        case 'make': return 'Make a ' + str(op.maker || op.id, 30) + ' design';
        case 'collage': return 'Lay out a collage';
        case 'recipe': return 'Apply the ' + str(op.recipe, 30) + ' look to ' + str(op.id, 30);
        default: return str(n, 30) + (op.id ? ' ' + str(op.id, 40) : '');
      }
    });
  }

  /* ---------- public API ---------- */
  function normalizeOps(ops) {
    if (typeof ops === 'string') ops = safeJson(ops);
    if (isObj(ops) && Array.isArray(ops.ops)) ops = ops.ops;
    if (isObj(ops)) ops = [ops];
    if (!Array.isArray(ops)) throw err('invalid', 'apply takes a list of operations: [ { "op": "add", … }, … ].', '/ops');
    if (ops.length > LIMITS.opsPerBatch) throw err('too-large', 'Send at most ' + LIMITS.opsPerBatch + ' operations per batch.', '/ops');
    var json = JSON.stringify(ops);
    if (json.length > LIMITS.batchJson) throw err('too-large', 'This batch is larger than 12 MB. Use smaller images.', '/ops');
    scan(ops, '/ops', 0);
    return JSON.parse(json);
  }
  function apply(ops, o) {
    o = o || {};
    var bad = entry(true, true);
    if (bad) return Promise.resolve(bad);
    try { ops = normalizeOps(ops); } catch (e) { return Promise.resolve(fail(e.code || 'invalid', e.message, { errors: [{ op: -1, path: e.path || '', code: e.code || 'invalid', message: e.message }], applied: 0 })); }
    var s = A.session;
    var b = { id: rid('b'), ops: ops, label: str(o.label, 120), partial: !!o.partial, ifRev: o.ifRev != null ? Number(o.ifRev) : null, knownRev: s.seenRev != null ? s.seenRev : A.rev, session: s, by: 'agent', source: 'agent',
      wait: o.wait === true ? true : o.wait === false ? false : null, allowEmpty: !!o.allowEmpty, pace: o.pace === 'instant' ? 'instant' : null, image: o.image ? (typeof o.image === 'number' ? Math.max(64, Math.min(2048, o.image)) : true) : null, dryRun: !!o.dryRun };
    /* A dry run changes nothing, so it neither waits in the queue nor for a pause. */
    if (b.dryRun) return runBatch(b).then(function (res) { return wrap(res, s); });
    if (A.paused && o.whenPaused === 'reject') return Promise.resolve(fail('paused', 'The person paused you (' + (A.pauseReason || 'paused') + '). Nothing was queued. Poll state().paused or wait for on("resume").'));
    return enqueue(b);
  }
  function applyExternal(docOrOps, o) {
    o = o || {};
    if (!C()) return Promise.resolve(fail('unsupported', 'The studio is still loading.'));
    var ops;
    try {
      if (typeof docOrOps === 'string') docOrOps = safeJson(docOrOps);
      ops = isObj(docOrOps) && (LE.files.is(docOrOps, 'design') || Array.isArray(docOrOps.pages)) ? [{ op: 'replace', design: docOrOps }] : normalizeOps(docOrOps);
      scan(ops, '/ops', 0);
    } catch (e) { return Promise.resolve(fail(e.code || 'invalid', e.message)); }
    return enqueue({ id: rid('b'), ops: ops, label: str(o.label || '', 120), partial: !!o.partial, ifRev: null, knownRev: A.rev, session: null, by: 'agent', source: str(o.source || 'external', 40), sourceName: str(o.name || o.source || 'Linked file', 60), ignoreConflicts: o.force === true });
  }
  function begin(o) {
    o = o || {};
    var name = str(o.name || 'Assistant', 40) || 'Assistant';
    var task = str(o.task || '', 200);
    if (!C()) return whenReady().then(function () { return begin(o); });
    if (A.session) {
      if (A.session.name === name) { if (task) A.session.task = task; return Promise.resolve(wrap({ ok: true, session: sessionInfo(), resumed: true, state: stateLite(), message: 'Your session is already active.' })); }
      return Promise.resolve(fail('consent', A.session.name + ' is already editing. Only one assistant at a time; ask the person to end that session first.'));
    }
    function start() {
      A.mode = true;
      A.askNext = false;
      A.ended = null;
      A.stopped = null;
      setPaused(false);
      syncP();
      A.session = { id: rid('s'), name: name, task: task, startedAt: now(), color: COLORS[0], batches: 0, seenRev: A.rev };
      A.newNotes = [];
      persist();
      emit('session', { active: true, session: sessionInfo() });
      return wrap({ ok: true, session: sessionInfo(), state: stateLite(), notes: project() ? notesList().filter(function (n) { return n.status === 'open'; }) : [], help: 'LEAgent.help() lists every operation. Read state(), apply small batches, check(), then end({ summary }).' });
    }
    if (HEADLESS || (A.mode && !A.askNext)) return Promise.resolve(start());
    if (!A.ui || !A.ui.askConsent) return Promise.resolve(fail('consent', 'Agent mode cannot be turned on here (the studio agent module is missing).'));
    if (!A.consentWait) {
      A.consentWait = A.ui.askConsent({ name: name, task: task }).then(function (yes) { A.consentWait = null; A.consentAnswer = yes ? 'yes' : 'no'; return yes; });
    }
    var waitMs = o.wait == null ? 120000 : Math.max(0, Math.min(600000, Number(o.wait) || 0));
    var timeout = new Promise(function (r) { setTimeout(function () { r('timeout'); }, waitMs); });
    return Promise.race([A.consentWait, timeout]).then(function (ans) {
      if (ans === 'timeout') return fail('consent', 'Waiting for the person to tap Allow in the studio. Ask them in chat, then call begin again (the request stays open).', { consentPending: true });
      if (!ans) return fail('consent', 'The person said no to agent mode for now. Do not ask again unless they tell you to.');
      return start();
    });
  }
  function end(o) {
    o = o || {};
    if (!A.session) return Promise.resolve(noSession());
    var s = A.session;
    var summary = str(o.summary || '', 400);
    finishSession('ended', summary);
    return Promise.resolve(wrap({ ok: true, ended: true, summary: summary, batches: s.batches }, null));
  }
  function finishSession(reason, summary) {
    var s = A.session;
    if (!s) return;
    var cancelled = stopAll(reason === 'taken-over' ? 'The person took over' : 'The session ended', 'no-session');
    A.session = null;
    A.ended = { reason: reason, at: now(), name: s.name, summary: summary || '', cancelled: cancelled };
    A.stopped = null;
    if (reason !== 'ended') A.askNext = true;
    setPaused(false);
    persist();
    emit('session', { active: false, reason: reason, summary: summary || '', name: s.name });
  }
  function state(o) {
    o = o || {};
    var bad = entry(false, true);
    if (bad) return Promise.resolve(bad);
    var p = syncP();
    var c = C();
    var res = {
      ok: true, version: VERSION, session: sessionInfo(), speed: A.speed, queued: A.queue.length + (A.running ? 1 : 0),
      design: p ? designOf(p) : null, page: p ? p.activePage || 0 : 0, pages: p ? pagesInfo(p) : [], selection: c.scene.selection(),
      fonts: fontsInfo(), problems: problems(), notes: p ? notesList(p).filter(function (n) { return n.status === 'open'; }) : [],
      catalogs: 'LEAgent.catalog(kind, q): fonts icons shapes recipes makers collages sizes patterns filters'
    };
    if (!p) res.hint = 'No design is open. apply() with { "op": "replace", "design": { … } } or { "op": "page.resize", … } starts one.';
    if (!o.image) return Promise.resolve(wrap(res));
    return pageImage(typeof o.image === 'number' ? o.image : 512).then(function (img) { res.image = img; return wrap(res); });
  }
  function check() {
    var bad = entry(false, true);
    if (bad) return Promise.resolve(bad);
    var p = syncP();
    if (!p) return Promise.resolve(wrap({ ok: true, problems: [], count: 0 }));
    var list = problems().map(function (pr) { var f = fixFor(pr, p); if (f) pr.fix = f; return pr; });
    return Promise.resolve(wrap({ ok: true, count: list.length, problems: list, clean: !list.length,
      next: list.length ? 'Apply the suggested "fix" operations (or better ones) in one batch, then check() again.' : 'No problems found. Look at state({ image: true }) once before you end.' }));
  }
  function exportImage(o) {
    o = o || {};
    var bad = entry(false, true);
    if (bad) return Promise.resolve(bad);
    var c = C(), p = syncP();
    if (!p) return Promise.resolve(fail('invalid', 'No design is open.'));
    var fmt = String(o.format || 'png').toLowerCase().replace('jpg', 'jpeg');
    if (['png', 'jpeg', 'webp', 'pdf'].indexOf(fmt) < 0) return Promise.resolve(fail('invalid', 'format is png, jpeg, webp or pdf.'));
    var scale = Math.max(0.05, Math.min(4, Number(o.scale) || 1));
    var opts = { format: fmt, scale: scale, pages: o.pages === 'all' ? 'all' : 'current', quality: o.quality || 0.92, transparent: !!o.transparent, dryRun: !o.download };
    if (o.download && fmt !== 'pdf' && opts.pages === 'all') opts.pages = 'all';
    return c.exportImage(opts).then(function (blob) {
      if (!blob) return fail('invalid', 'Export failed.');
      if (o.download) return wrap({ ok: true, downloaded: true, format: fmt, bytes: blob.size, message: 'The normal download started in the person’s browser.' });
      if (blob.size > LIMITS.exportBytes) return fail('too-large', 'The export is ' + Math.round(blob.size / 1048576) + ' MB; use a smaller scale or download: true.');
      return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.readAsDataURL(blob); }).then(function (url) {
        var last = c.S.lastExport || {};
        return wrap({ ok: true, format: fmt, bytes: blob.size, width: last.width, height: last.height, dataUrl: url });
      });
    });
  }
  function notes(o) {
    o = o || {};
    var bad = entry(false, true);
    if (bad) return Promise.resolve(bad);
    var p = project();
    var list = p ? notesList(p) : [];
    if (o.status) list = list.filter(function (n) { return n.status === o.status; });
    A.newNotes = [];
    return Promise.resolve(wrap({ ok: true, notes: clone(list) }));
  }
  function resolveNote(id, reply) {
    var bad = entry(true, false);
    if (bad) return Promise.resolve(bad);
    if (isObj(id)) { reply = id.reply; id = id.id; }
    var r = typeof reply === 'string' ? str(reply, 1000) : '';
    var n = setNote(String(id || ''), Object.assign({ status: 'done', doneAt: now() }, r ? { reply: r } : {}));
    if (!n) return Promise.resolve(fail('invalid', 'No note ' + quote(id) + '. notes() lists them.'));
    emit('note-resolved', n);
    return Promise.resolve(wrap({ ok: true, note: clone(n) }));
  }
  function load(design, o) {
    o = o || {};
    if (HEADLESS && !A.session) return begin({ name: o.name || 'CLI', task: o.task || 'load' }).then(function () { return load(design, o); });
    if (o.resolve) A.config.resolve = o.resolve;
    return apply([{ op: 'replace', design: design, allowEmpty: o.allowEmpty !== false }], { label: o.label || 'Loaded a design file', partial: false }).then(function (res) {
      if (!res.ok) return res;
      return state({ image: !!o.image }).then(function (st) { st.loaded = true; st.summary = res.summary; st.batch = res.batch; st.warnings = res.warnings; return st; });
    });
  }
  function save(o) {
    o = o || {};
    var bad = entry(false, true);
    if (bad) return Promise.resolve(bad);
    var p = syncP();
    if (!p) return Promise.resolve(fail('invalid', 'No design is open.'));
    var images = ['embed', 'paths', 'ids', 'none'].indexOf(o.images) >= 0 ? o.images : 'embed';
    return LE.design.exportText(p, { images: images, blobs: A.blobs }).then(function (r) {
      var assets = (r.assets || []).map(function (a) { return { id: a.id, path: a.path, name: a.name, type: a.type, bytes: a.bytes, blob: a.blob }; });
      return Promise.all(assets.map(function (a) {
        if (!a.blob) { delete a.blob; return a; }
        return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { a.dataUrl = fr.result; delete a.blob; res(a); }; fr.readAsDataURL(a.blob); });
      })).then(function (list) { return wrap({ ok: true, text: r.text, bytes: r.bytes, images: images, assets: list, missing: r.missing || [] }); });
    });
  }
  function result(batchId) {
    var r = A.results[batchId];
    if (!r) {
      var q = A.queue.filter(function (b) { return b.id === batchId; })[0];
      if (q || (A.running && A.running.id === batchId)) return Promise.resolve(wrap({ ok: true, queued: true, batch: batchId, position: q ? A.queue.indexOf(q) + 1 : 0 }));
      return Promise.resolve(fail('invalid', 'No batch ' + quote(batchId) + '.'));
    }
    var i = A.unseen.indexOf(batchId);
    if (i >= 0) A.unseen.splice(i, 1);
    return Promise.resolve(wrap(clone(r)));
  }
  function feed() { return A.feed.map(publicFeedEntry); }

  /* Console channel: one JSON command → one JSON result (same as calling the method). */
  function command(input) {
    var cmd;
    try { cmd = typeof input === 'string' ? safeJson(input) : clone(input); } catch (e) { return Promise.resolve(fail('invalid', e instanceof AgentError ? e.message : 'That is not valid JSON. Example: {"op":"state"}')); }
    if (Array.isArray(cmd)) cmd = { op: 'apply', ops: cmd };
    if (!isObj(cmd) || typeof cmd.op !== 'string') return Promise.resolve(fail('invalid', 'A command is a JSON object with "op", for example {"op":"help"}, {"op":"begin","name":"Claude","task":"…"} or {"op":"apply","ops":[…]}.'));
    var o = cmd;
    switch (o.op) {
      case 'help': return Promise.resolve(help());
      case 'version': return Promise.resolve({ ok: true, version: VERSION, protocol: PROTOCOL });
      case 'begin': return begin(o);
      case 'end': return end(o);
      case 'state': return state(o);
      case 'apply': return apply(o.ops, o);
      case 'find': return Promise.resolve(findApi(o.query != null ? o.query : o.q != null ? o.q : o));
      case 'catalog': return catalog(o.kind, o.q, o);
      case 'check': return check();
      case 'cutout.preview': return cutoutPreview(o);
      case 'image.detect': return detectImage(o);
      case 'cutout.subjects': return cutoutSubjects(o);
      case 'cutout.inspect': return cutoutKitQuery('inspect', o);
      case 'cutout.compare': return cutoutKitQuery('compare', o);
      case 'export': return exportImage(o);
      case 'notes': return notes(o);
      case 'resolveNote': case 'resolve': return resolveNote(o.id, o.reply);
      case 'result': return result(o.batch);
      case 'undo': return agentUndo(o.entry || o.batch || null);
      case 'save': return save(o);
      case 'load': return load(o.design, o);
      default:
        if (OPS[OP_ALIASES[o.op] || o.op]) return apply([o], {});
        return Promise.resolve(fail('invalid', 'Unknown command ' + quote(o.op) + '. Commands: help, begin, state, apply, find, catalog, check, cutout.preview, cutout.inspect, cutout.compare, cutout.subjects, image.detect, export, notes, resolveNote, result, save, load, end — or any single operation (add, update, …).'));
    }
  }
  function findApi(q) {
    var bad = entry(false, true);
    if (bad) return bad;
    syncP();
    var list = find(q);
    return wrap({ ok: true, count: list.length, layers: list });
  }

  /* ---------- help: everything an agent needs, in one call ---------- */
  function help() {
    return {
      ok: true, protocol: PROTOCOL, version: VERSION, headless: HEADLESS,
      firstSteps: [
        '1. await LEAgent.begin({ name: "Claude", task: "…" })   // needed first: state, apply, check, find and notes answer code "consent" or "no-session" until it resolves. The person taps Allow in "Let an assistant edit?".',
        '2. const s = await LEAgent.state()                       // the design (ids), problems, notes, rev, selection',
        '3. await LEAgent.apply([ … ], { label: "…" })           // one batch = one undo step; answers as soon as it is committed',
        '4. await LEAgent.check()                                 // problems, each with a ready "fix" operation',
        '5. await LEAgent.end({ summary: "…" })'
      ],
      needsSession: 'begin() first. Without a session apply, undo and resolveNote answer "no-session"; state, find, check, notes, export and save answer "consent" while agent mode is off. help, catalog and toLink work any time.',
      what: 'JustEdit studio control API. One design = pages of layers, back to front, each with a readable id. You change it with batches of operations; each batch is one undo step, applied completely or not at all, and checked by the same safety gate as file imports. A person may be watching and can pause, stop, take over, undo, edit and leave you notes.',
      happyPath: [
        'await LEAgent.begin({ name: "Claude", task: "Launch post for the repo" })   // the person is asked once',
        'const s = await LEAgent.state({ image: true })   // design (open format), problems, notes, rev; image = PNG data URL',
        'await LEAgent.apply([ { op: "page.background", background: "#14213D" }, { op: "add", layer: { id: "title", type: "text", text: "Launch day", font: "Anton", size: 160, color: "#FFFFFF", x: "center", y: 120, w: "86%", h: 360, fit: "shrink", align: "center" } } ], { label: "Background and title" })',
        'const c = await LEAgent.check()   // problems with ready-made "fix" operations',
        'await LEAgent.apply(c.problems.map(p => p.fix).filter(Boolean), { label: "Fix problems" })',
        'await LEAgent.end({ summary: "Made a launch post" })'
      ],
      channels: {
        javascript: 'Evaluate window.LEAgent.<method>(…) in the page; every method returns a Promise of plain JSON.',
        console: 'No JavaScript? Open /studio/?agent=1, find the textbox labelled "Agent command", type one JSON command such as {"op":"state"} or {"op":"apply","ops":[…]}, press the "Run" button, then read the latest result in the "Agent result" region (role=log keeps a history).',
        link: '/studio/?agent=1#ops=<z|j><base64url of {"name","task","ops":[…]}> — the person sees what will change and must confirm. LEAgent.toLink(ops, { name, task }) builds one.',
        readable: 'In agent mode the page has a hidden "Design outline" list (one item per layer: id, type, text, position) and transparent buttons over the canvas with data-le-layer="<id>" so "click the title" selects it. Prefer the select operation.',
        headless: 'Set window.LE_AGENT_HEADLESS = true before the scripts load (the CLI does): no consent sheet, no animation, nothing saved to the person\'s designs. load(design) and save({ images }) move files in and out.'
      },
      methods: {
        'help()': 'This description.',
        'begin({ name, task, wait? })': 'Starts a visible session. Asks the person the first time (waits up to wait ms, default 120000; if unanswered returns code "consent" — call again). → { session, state }.',
        'end({ summary })': 'Ends your session; the person sees the summary.',
        'state({ image? })': '→ { design (open format, long form; images by asset id), page, pages, selection, fonts, problems, notes, rev, paused, queued, image? }. image: true or a max edge in px.',
        'apply(ops, { label?, ifRev?, partial?, dryRun?, image?, pace?: "instant", whenPaused?: "queue"|"reject", wait? })': 'Applies a batch as ONE undo step. → { ok, applied, errors: [{ op, path, code, message }], summary, changed, problems, rev, entry, batch, image? }. Every mistake in the batch is listed at once; an invalid batch changes nothing unless partial: true (then partial: true and failed: n). dryRun: checks and reports what would change, changes nothing. image: true (or a max edge) adds a PNG of the page. pace: "instant" skips the animation for a tiny change. The call answers as soon as the change is committed; wait: true waits until it has been shown. ifRev refuses a stale batch with the changes since. While paused the batch is queued and the call returns at once with queued: true.',
        'undo(entry | batch?)': 'Takes back one of your own batches from this session (the last one without an argument), when it can be undone on its own; else code "conflict" and nothing changes.',
        'find(query)': 'Layers by id, name, type or text: "the title", "all photos", "photo slots", "selection" (what the person selected: "make this bigger"), { type: "text", text: "sale" }. → { layers: [{ id, name, type, page, text, x, y, w, h }] }.',
        'catalog(kind, q?, { offset, limit })': 'Names and ids, paged. kinds: fonts, icons (needs q), shapes, recipes, makers, collages (q = photo count for layouts, or a style id for its templates), sizes, patterns, filters.',
        'check()': 'Problems (overflow, clipped, off-page, low-contrast, missing-image, unknown-font) with layer ids and a suggested fix operation each.',
        'export({ format: png|jpeg|webp|pdf, scale?, download? })': 'A data URL of the current page, or the normal download when download: true.',
        'notes({ status? }) / resolveNote(id, reply?)': 'The person\'s pinned notes { id, page, layer?, x, y, text, status, reply? }; mark one done with a short reply.',
        'on(event, fn) → unsubscribe': 'Events: note, notes, note-resolved, person-edit, change, pause, resume, stop, session, batch, feed, queue, undo.',
        'result(batchId)': 'The outcome of a queued batch.',
        'load(design, { resolve? }) / save({ images: embed|paths|ids|none })': 'Replace the document from an open-format file (one undo step) / write it out → { text, assets: [{ path, dataUrl }] }.',
        'applyExternal(docOrOps, { source, label })': 'For live links and local bridges: a whole design or ops from outside, shown in the feed like any batch, obeying pause and stop. No session needed.',
        'toLink(ops, { name, task })': 'Builds an #ops= link for agents that can only open URLs.'
      },
      operations: {
        add: { example: { op: 'add', layer: { id: 'badge', type: 'shape', shape: 'ellipse', fill: '#E0B354', x: 820, y: 60, w: 200, h: 200 } }, fields: 'layer (one) or layers (several, back to front); page?; at?: front|back|index|{ above: id }|{ below: id }; allowEmpty?' },
        update: { example: { op: 'update', id: 'title', set: { color: '#FFF3E2', size: 180, y: 'center' } }, fields: 'id or ids, set: open-format fields (shorthand allowed). null removes a field. Ids and types cannot change. h: "auto" re-measures text.' },
        remove: { example: { op: 'remove', ids: ['old-logo'] } },
        reorder: { example: { op: 'reorder', id: 'badge', to: 'front' }, fields: 'to: front|back|forward|backward|index|{ above: id }|{ below: id }' },
        group: { example: { op: 'group', ids: ['badge', 'badge-text'], groupId: 'badge-group', name: 'Badge' } },
        ungroup: { example: { op: 'ungroup', id: 'badge-group' } },
        align: { example: { op: 'align', ids: ['title', 'subtitle'], edge: 'center', relativeTo: 'page' }, fields: 'edge: left|center|right|top|middle|bottom; relativeTo: page|selection' },
        distribute: { example: { op: 'distribute', ids: ['a', 'b', 'c'], axis: 'h' } },
        select: { example: { op: 'select', ids: ['title'] } },
        'page.add': { example: { op: 'page.add', width: 1080, height: 1350, background: '#FFFFFF', layers: [], id: 'slide-2' }, fields: 'or { duplicate: <page> }. The new page becomes current.' },
        'page.remove': { example: { op: 'page.remove', page: 1 } },
        'page.resize': { example: { op: 'page.resize', width: 1080, height: 1920, scaleContent: true } },
        'page.sizes': { example: { op: 'page.sizes', sizes: ['ig-story', '1280x720', { w: 1200, h: 628, name: 'Link preview' }] }, fields: 'Copy to more sizes: one adapted, editable copy of the page per size, after it (the Resize engine: one scale for the content, the photo that covers the page reframed). Ids on the copies end in -2, -3 …; the answer maps them. page: which page (default current).' },
        'page.background': { example: { op: 'page.background', background: { type: 'linear', colors: ['#14213D', '#2F6BFF'], angle: 90 } }, fields: 'a colour, gradient ({ type: "linear" | "radial", colors, angle }, as shape fills), pattern { type: "pattern", id: "dots", fg, bg } or image { type: "image", src }' },
        'page.select': { example: { op: 'page.select', page: 0 } },
        replace: { example: { op: 'replace', design: { format: 'justedit-design', version: 1, pages: [{ width: 1080, height: 1080, background: '#FFF3E2', layers: [] }] } }, fields: 'design: a whole open-format document (replaces every page), or with page: replaces only that page with design.pages[0].' },
        make: { example: { op: 'make', maker: 'quote', style: 'editorial', size: 'square', values: { quote: 'Ship small, ship often.', author: 'The team' } }, fields: 'Replaces the current page (or newPage: true). catalog("makers") lists ids, styles, sizes and inputs. qrStyle?: a QR look (preset id or style spec, docs/QR.md) for makers that draw a code.' },
        recipe: { example: { op: 'recipe', id: 'hero', recipe: 'golden-hour', strength: 80 }, fields: 'recipe: null removes it. catalog("recipes").' },
        collage: { example: { op: 'collage', layout: 'r-2.3', count: 5, spacing: 16, margin: 40, radius: 18 }, fields: 'or template: <id>. Lays out the page\'s photo slots (creates count slots if there are none).' },
        'text.replace': { example: { op: 'text.replace', find: '2025', replace: '2026', page: 'all' } },
        'image.fill': { example: { op: 'image.fill', id: 'hero', src: 'data:image/jpeg;base64,…' }, fields: 'src: data:image URI (best), https:// URL (the person is asked, naming the host), or a relative path (the person picks the file).' },
        rename: { example: { op: 'rename', name: 'Launch post' } }
      },
      layers: {
        common: 'id (letters, digits, - _ . :), name, type: text|image|shape|icon|svg|path|group, x, y (number, "50%", left|center|right / top|center|bottom), w, h (number or "90%"), rotation, opacity 0–1, visible, locked, blend, shadow { color, blur, x, y }, groupId',
        text: 'text (\\n breaks lines), font (catalog fonts), weight 100–900, italic, size, color, fill (gradient), align left|center|right, lineHeight, letterSpacing, uppercase, underline, strike, stroke { width, color }, background (highlight pill), curve, fit: "shrink" (needs a fixed h). Leave h out to measure it.',
        image: 'src (data: URI, https URL with consent, asset id) or slot: true for an empty photo slot; fit cover|contain|stretch; crop; radius; border { width, color }; mask (shape id); adjust { brightness … }; filter; recipe',
        shape: 'shape (catalog shapes: rectangle rounded-rectangle ellipse star …), fill (colour or gradient; none unless given), stroke (colour or { width, color, dash }), radius, params',
        icon: 'icon: "lucide:sun" (catalog icons), color, strokeWidth, w (h follows)',
        path: 'points [[x, y, pressure?], …], width, color, mode pen|marker|highlighter',
        group: 'a box; members point at it with groupId'
      },
      errors: CODES,
      rules: [
        'Use ids for everything; give new layers short readable ids ("title", "hero-photo").',
        'Prefer shorthand positions ("center", "90%") over guessed pixels; let text fit: "shrink" inside a fixed box.',
        'Never guess fonts or icon ids: search catalog() first.',
        'Small batches with a label each, so the person can follow and undo one at a time.',
        'Read pending on every response: notes from the person, interruptions, results of queued batches, the person\'s edits since your last call.',
        'The person\'s edits always win. On code "conflict" read state() and re-plan; never re-send blindly.',
        'Never click consent, Allow, Pause, Stop or Take over buttons yourself; they belong to the person.',
        'No HTML, script or remote URLs in text. Images are data: URIs; remote URLs need the person\'s consent.',
        'Run check() after every few batches and fix what it reports; look at state({ image: true }) before end().'
      ],
      pacing: 'The person sets the speed (Watch slowly, Normal, Instant); state().speed reads it. apply() answers once the change is committed and the person sees it animate after (at most about 0.4 s at Normal); with Watch slowly it waits until it has been shown. pace: "instant" on a call skips the animation for a tiny change (not when the person watches slowly). configure({ speed }) changes the person\'s setting, visibly in their banner: use it only when they ask.',
      docs: { guide: '/docs/AGENT-GUIDE.md', format: '/docs/FORMAT-DESIGN.md', schema: '/schema/design-1.json', examples: '/examples/designs/' }
    };
  }

  /* ---------- person-side controls (used by le-studio-agent.js) ---------- */
  var person = {
    turnOn: function () { A.mode = true; A.askNext = false; persist(); emit('mode', { on: true }); },
    turnOff: function () { if (A.session) finishSession('off'); A.mode = false; A.askNext = true; stopAll('Agent mode was turned off', 'no-session'); setPaused(false); emit('mode', { on: false }); },
    pause: function (reason) { setPaused(true, reason || 'person'); },
    resume: function () { A.busyUntil = 0; setPaused(false); },
    stop: function () {
      var n = stopAll('The person stopped the session', 'interrupted');
      if (A.ui && A.ui.finish) A.ui.finish();
      A.stopped = { at: now(), reason: 'The person stopped the session', cancelled: n, reported: false };
      setPaused(false);
      emit('stop', { cancelled: n });
      return n;
    },
    takeOver: function () { finishSession('taken-over'); },
    activity: function (kind) {
      if (HEADLESS) return;
      A.busyUntil = now() + 700;
      if ((A.queue.length || A.running) && !A.paused) setPaused(true, 'person-editing');
    },
    setSpeed: function (s) { if (['slow', 'normal', 'instant'].indexOf(s) >= 0) { A.speed = s; persist(); emit('speed', { speed: s }); } },
    addNote: addNote, setNote: setNote, undoInfo: undoInfo, undoEntry: undoEntry, undoSession: undoSession, undoAllInfo: undoAllInfo,
    undoLastAndPause: function () {
      setPaused(true, 'person');
      var list = A.feed.filter(function (e) { return e.by === 'agent' && !e.undone; });
      var e = list[list.length - 1];
      if (!e) return Promise.resolve({ ok: false, message: 'Nothing to undo.' });
      var info = undoInfo(e.id);
      return undoEntry(e.id, info.selective ? 'selective' : 'toHere');
    }
  };

  /* ---------- Expert effects (LE.fx; docs/FX-AUTHORING.md "Agent plumbing") ----------
     One contained block. The operations are LE.fx.ops, run on the batch's working copy like every other operation, so they share
     its atomic commit, conflict checks, change feed and undo. Layers are named by id or unique name ("layer"); an effect entry by
     its id or, when the layer has only one of that kind, by its type ("id"). The renderer loads on first use. */
  var FX_OPS = { 'fx.add': 'layer', 'fx.update': 'layer', 'fx.remove': 'layer', 'fx.reorder': 'layer', 'mask.set': 'layer', 'transform.set': 'layer', 'adjust.add': 'above' };
  function fxLoad(path) {
    if (!LE.fxBoot) return Promise.reject(err('unsupported', 'Expert effects are not available on this page.', path));
    return LE.fxBoot.load().catch(function () { throw err('unsupported', 'The effect renderer could not be loaded.', path); });
  }
  Object.keys(FX_OPS).forEach(function (name) {
    OPS[name] = function (W, op, path, B) {
      var o = clone(op), key = FX_OPS[name], pi, hit = null;
      delete o.page;
      if (o[key] != null) { hit = findLayer(W, String(o[key]), op.page, path + '/' + key, B); pi = hit.page; o[key] = hit.layer.id; }
      else if (name === 'adjust.add') pi = pageIndex(W, op.page, path + '/page');
      else throw err('invalid', '"' + name + '" needs "layer": the id or name of a layer.', path + '/layer');
      return fxLoad(path).then(function (fx) {
        var r = fx.ops.apply(W.pages[pi], o);
        if (!r.ok) throw err('invalid', r.errors[0].message + (name === 'fx.add' && r.errors[0].code === 'unknown-type' ? ' See catalog("fx").' : ''), path + (r.errors[0].path || ''));
        W.pages[pi] = r.doc;
        if (name === 'adjust.add') { W.added = (W.added || []).concat([{ page: pi, id: r.id }]); touch(W, pi, r.id); return { added: [r.id], warnings: r.warnings }; }
        touch(W, pi, hit.layer.id);
        return { layer: hit.layer.id, id: r.id, warnings: r.warnings };
      });
    };
  });
  /* A page resized with its content: lengths that effects keep in document pixels (blur radii, mask blurs) follow. */
  var resizeBase = OPS['page.resize'];
  OPS['page.resize'] = function (W, op, path) {
    var pi = pageIndex(W, op.page, path + '/page'), page = W.pages[pi], w0 = page.width, h0 = page.height;
    var out = resizeBase(W, op, path);
    var expert = op.scaleContent !== false && layerList(page).filter(function (l) { return Array.isArray(l.fx) || l.layerMask; });
    if (!expert || !expert.length) return out;
    var k = (Math.abs(page.width / w0) + Math.abs(page.height / h0)) / 2;
    return fxLoad(path).then(function (fx) { expert.forEach(function (l) { fx.rescale(l, k); }); return out; }, function () { return out; });
  };
  /* fx.call: a registered helper (LE.fx.actions, kind "call" or any button action) answers with operations, which are applied
     here like any others. Only what a pack registered can be called; the name is looked up, never evaluated. */
  OPS['fx.call'] = function (W, op, path, B) {
    if (typeof op.name !== 'string') throw err('invalid', '"fx.call" needs "name": a helper such as "composite.stage". catalog("fx", "actions") lists them.', path + '/name');
    var hit = findLayer(W, String(op.layer), op.page, path + '/layer', B), pi = hit.page, c = C(), args = isObj(op.args) ? clone(op.args) : {};
    return fxLoad(path).then(function (fx) {
      var info = fx.actions.get(op.name);
      if (!info) throw err('invalid', 'No helper named ' + quote(op.name) + '. Helpers: ' + fx.actions.list().map(function (x) { return x.id; }).join(', ') + '.', path + '/name');
      var stack = Array.isArray(hit.layer.fx) ? hit.layer.fx : [], entry = null;
      if (op.entry != null) entry = stack.filter(function (e) { return e.id === op.entry; })[0] || stack.filter(function (e) { return e.type === op.entry; })[0] || null;
      var ctx = { layer: hit.layer, stack: stack, entry: entry, doc: W.pages[pi], args: args, pick: args.pick || null, text: args.text == null ? null : args.text, name: args.name || null };
      var rec = c && c.scene && c.scene._assets ? c.scene._assets[hit.layer.src] : null;
      if (info.needs.indexOf('image') >= 0 && rec) ctx.image = rec.canvas || rec.image || null;
      if (info.needs.indexOf('scene') >= 0 && c && pi === (project().activePage || 0)) ctx.scene = c.scene;
      var ready = info.needs.indexOf('stats') >= 0 && c ? Promise.resolve(fx.analyze({ scene: c.scene, layer: hit.layer.id })).then(function (st) { ctx.stats = st; }, function () {}) : Promise.resolve();
      return ready.then(function () { return fx.actions.run(op.name, ctx); }).then(function (r) {
        if (!r.ok) throw err('invalid', r.message || 'The helper could not do that.', path);
        var ids = [], added = [], warnings = [];
        r.ops.forEach(function (o, i) {
          var x = fx.ops.apply(W.pages[pi], o);
          if (!x.ok) throw err('invalid', op.name + ': ' + x.errors[0].message, path);
          W.pages[pi] = x.doc;
          warnings = warnings.concat(x.warnings || []);
          if (o.op === 'adjust.add') { added.push(x.id); W.added = (W.added || []).concat([{ page: pi, id: x.id }]); touch(W, pi, x.id); }
          else { touch(W, pi, o.layer); if (x.id) ids.push(x.id); }
        });
        var out = { layer: hit.layer.id, applied: r.ops.length, entries: ids, message: r.message || undefined };
        if (added.length) out.added = added;
        if (r.data) out.data = r.data;
        if (r.download) out.download = { name: r.download.name, type: r.download.type, text: r.download.text.slice(0, 400000) };
        if (warnings.length) out.warnings = warnings.slice(0, 20);
        return out;
      });
    });
  };
  /* Files for raw.open and hdr.merge: a File or Blob, a data: URI, or a path the person (or the command line) resolves. */
  var HERE = (function () { var el = document.querySelector('script[src*="le-agent.js"]'); return el ? el.src.replace(/le-agent\.js.*$/, '') : '../assets/js/'; })();
  /* Operations are plain data, so a File cannot ride in one: LEAgent.file(blob, name) keeps it and answers with a short reference
     ("file:3") to put in the operation. The last 16 are kept. */
  var FILES = {}, fileOrder = [], fileN = 0;
  function fileRef(blob, name) {
    if (!(typeof Blob !== 'undefined' && blob instanceof Blob)) return null;
    var k = 'file:' + (++fileN);
    FILES[k] = { blob: blob, name: String(name || blob.name || 'photo') };
    fileOrder.push(k);
    if (fileOrder.length > 16) delete FILES[fileOrder.shift()];
    return k;
  }
  function fileOf(v, name, path) {
    var named = function (b, n) { n = String(n || b.name || 'photo').replace(/[^\w .()-]/g, '_').slice(0, 100); try { return new File([b], n, { type: b.type || '' }); } catch (e) { b.name = n; return b; } };
    if (typeof Blob !== 'undefined' && v instanceof Blob) return Promise.resolve(named(v, name));
    if (typeof v === 'string' && /^file:\d+$/.test(v)) return FILES[v] ? Promise.resolve(named(FILES[v].blob, name || FILES[v].name)) : Promise.reject(err('invalid', 'The file reference ' + v + ' is no longer kept. Pass the file to LEAgent.file() again.', path));
    if (isObj(v) && typeof v.data === 'string') return fileOf(v.data, v.name || name, path);
    if (typeof v !== 'string' || !v) return Promise.reject(err('invalid', 'Give the file as a data: URI, a reference from LEAgent.file(blob, name), or a path next to the design.', path));
    if (/^data:/i.test(v)) { if (v.length > 140e6) return Promise.reject(err('too-large', 'This file is too large to pass as a data: URI.', path)); return fetch(v).then(function (r) { return r.blob(); }).then(function (b) { return named(b, name); }); }
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return Promise.reject(err('invalid', 'Files are not fetched from the network. Give a data: URI or a local path.', path));
    var rs = resolver();
    return Promise.resolve(rs ? rs(v) : null).then(function (b) { if (!b) throw err('invalid', 'The file ' + quote(v) + ' was not provided.', path); return named(b, name || v.split('/').pop()); });
  }
  function rawLib(path) {
    return (LE.rawLayer ? Promise.resolve() : LE.lazy(HERE + 'raw/le-raw-layer.js')).then(function () { return LE.rawLayer.ready(); }).then(function () { return LE.raw; }, function () { throw err('unsupported', 'RAW and HDR support could not be loaded.', path); });
  }
  /* The result of LE.raw.open / LE.hdr.mergeFiles joins the batch: its assets, then a photo layer fitted to the page. */
  function rawPlace(W, op, res, path) {
    var pi = pageIndex(W, op.page, path + '/page'), page = W.pages[pi], a = res.assets;
    [a.src, a.raw || a.hdr].forEach(function (x) { if (x && x.id && x.blob) { W.blobs[x.id] = x.blob; W.assets[x.id] = { id: x.id, type: x.type || 'image/png', name: String(x.name || 'photo').slice(0, 100), width: x.width, height: x.height, bytes: x.blob.size }; } });
    var L = clone(res.layer), k = Math.min(page.width / L.w, page.height / L.h, 1) || 1;
    if (typeof op.w === 'number' && op.w > 0) k = op.w / L.w;
    L.id = typeof op.id === 'string' && findOn(page, op.id) === -1 ? op.id : freshId({ layers: layerList(page) }, res.layer.raw && res.layer.raw.kind === 'hdr' ? 'hdr' : 'raw');
    L.w = r2(L.w * k); L.h = r2(L.h * k);
    L.x = typeof op.x === 'number' ? op.x : r2((page.width - L.w) / 2); L.y = typeof op.y === 'number' ? op.y : r2((page.height - L.h) / 2);
    page.layers.push(L);
    W.added = (W.added || []).concat([{ page: pi, id: L.id }]);
    touch(W, pi, L.id);
    return { added: [L.id], info: res.info ? { format: res.info.format, width: res.info.width, height: res.info.height, limit: res.info.limit, camera: res.info.camera } : undefined };
  }
  OPS['raw.open'] = function (W, op, path) {
    return fileOf(op.file, op.name, path + '/file').then(function (f) {
      /* Camera RAW other than DNG needs the person's one-time agreement to the decoder's licence, as in the File menu. */
      var gate = !/\.dng$/i.test(f.name) && !HEADLESS && LE.support && LE.support.gate ? function (run) { return LE.support.gate('raw.camera', { title: 'Camera RAW support', run: run, onCancel: function () {} }); } : function (run) { return run(); };
      return Promise.resolve(gate(function () { return rawLib(path); })).then(function () {
        if (!LE.raw || !LE.raw.open) throw err('consent', 'Camera RAW support was not turned on.', path);
        return LE.raw.open(f, {});
      }).then(function (res) { return rawPlace(W, op, res, path); }, function (e) { throw e instanceof AgentError ? e : err('invalid', String(e && e.message || e).slice(0, 300), path); });
    });
  };
  OPS['hdr.merge'] = function (W, op, path) {
    var list = Array.isArray(op.files) ? op.files : [];
    if (list.length < 2 || list.length > 9) throw err('invalid', '"files" is a list of 2 to 9 bracketed photos of the same scene.', path + '/files');
    return Promise.all(list.map(function (v, i) { return fileOf(v, Array.isArray(op.names) ? op.names[i] : null, path + '/files/' + i); })).then(function (files) {
      return rawLib(path).then(function () { return LE.hdr.mergeFiles(files, { deghost: op.deghost, mode: op.mode, align: op.align }); })
        .then(function (res) { return rawPlace(W, op, res, path); }, function (e) { throw e instanceof AgentError ? e : err('invalid', String(e && e.message || e).slice(0, 300), path); });
    });
  };
  /* raw.settings: develop settings (LE.raw.settings.copy of another layer, or a preset id) onto a RAW or HDR layer. */
  OPS['raw.settings'] = function (W, op, path, B) {
    var hit = findLayer(W, String(op.layer), op.page, path + '/layer', B);
    if (!hit.layer.raw) throw err('invalid', quote(hit.layer.id) + ' is not a RAW or HDR layer.', path + '/layer');
    return rawLib(path).then(function (raw) {
      var st = op.settings;
      if (typeof op.preset === 'string') { var pr = raw.presets.get(op.preset); if (!pr) throw err('invalid', 'No develop preset ' + quote(op.preset) + '. catalog("raw") lists them.', path + '/preset'); st = pr.settings; }
      if (typeof op.from === 'string') st = raw.settings.copy(findLayer(W, op.from, op.page, path + '/from', B).layer);
      if (!isObj(st) || !Array.isArray(st.fx)) throw err('invalid', 'Give "settings" ({ kind: "develop-settings", fx: [...] }), "preset" (an id) or "from" (a layer to copy from).', path + '/settings');
      var patch = raw.settings.paste(hit.layer, st, { whiteBalance: op.whiteBalance !== false, only: Array.isArray(op.only) ? op.only : undefined });
      hit.layer.fx = patch.fx;
      touch(W, hit.page, hit.layer.id);
      return { layer: hit.layer.id, entries: (patch.fx || []).map(function (e) { return e.type; }) };
    });
  };
  /* raw.autoTone: exposure, highlights, shadows, whites and blacks from the picture's own luminance, set on develop.basic. */
  OPS['raw.autoTone'] = function (W, op, path, B) {
    var hit = findLayer(W, String(op.layer), op.page, path + '/layer', B);
    if (!hit.layer.raw) throw err('invalid', quote(hit.layer.id) + ' is not a RAW or HDR layer.', path + '/layer');
    return rawLib(path).then(function (raw) { return raw.autoTone(hit.layer); }).then(function (v) {
      return fxLoad(path).then(function (fx) {
        var has = (hit.layer.fx || []).some(function (e) { return e.type === 'develop.basic'; });
        var r = fx.ops.apply(W.pages[hit.page], has ? { op: 'fx.update', layer: hit.layer.id, id: 'develop.basic', p: v } : { op: 'fx.add', layer: hit.layer.id, entry: { type: 'develop.basic', p: v } });
        if (!r.ok) throw err('invalid', r.errors[0].message, path);
        W.pages[hit.page] = r.doc;
        touch(W, hit.page, hit.layer.id);
        return { layer: hit.layer.id, values: v };
      });
    }, function (e) { throw e instanceof AgentError ? e : err('invalid', String(e && e.message || e).slice(0, 300), path); });
  };
  /* map.generate: depth, face landmarks or person segments for a photo layer, made on this device (LE.maps) and kept in layer.maps. */
  OPS['map.generate'] = function (W, op, path, B) {
    var hit = findLayer(W, String(op.layer), op.page, path + '/layer', B), c = C();
    return (LE.maps && LE.maps.ops ? Promise.resolve() : LE.lazy(HERE + 'le-maps.js')).then(function () { return LE.maps; }, function () { throw err('unsupported', 'The maps module could not be loaded.', path); }).then(function (mp) {
      return mp.ops.run({ op: 'map.generate', kind: op.kind, model: op.model, force: op.force === true, maxSide: op.maxSide }, {
        layer: hit.layer, quiet: HEADLESS, confirmed: HEADLESS && op.download === true,
        image: function (layer) { var rec = c && c.scene._assets ? c.scene._assets[layer.src] : null; return Promise.resolve(rec && rec.ready ? rec.ready : rec).then(function (x) { x = x || rec; return x ? x.canvas || x.image || null : null; }, function () { return null; }); },
        store: function (canvas, name) {
          return new Promise(function (res) { canvas.toBlob(res, 'image/png'); }).then(function (blob) {
            return LE.project.hash(blob).then(function (id) { W.blobs[id] = blob; W.assets[id] = { id: id, type: 'image/png', name: name, width: canvas.width, height: canvas.height, bytes: blob.size }; return id; });
          });
        }
      });
    }).then(function (r) {
      if (!r.ok) throw err(r.code === 'unsupported' ? 'unsupported' : r.code === 'declined' ? 'consent' : 'invalid', r.message, path, { canForce: r.canForce });
      hit.layer.maps = r.maps;
      touch(W, hit.page, hit.layer.id);
      return { layer: hit.layer.id, kind: r.kind, asset: r.asset, count: r.count, info: r.info };
    });
  };
  /* LEAgent.analyze(target?, { region, kinds }): the numbers to grade by. target: nothing or "page" (the whole page), or a layer id or name. */
  function analyze(target, o) {
    if (isObj(target) && !o) { o = target; target = o.target != null ? o.target : o.layer; }
    o = o || {};
    var c = C();
    if (!c || !c.scene) return Promise.resolve(fail('invalid', 'No design is open.'));
    var layerId = null;
    if (target != null && target !== 'page' && target !== '') {
      var doc = c.scene.toJSON(), i = findOn(doc, String(target));
      if (i < 0) return Promise.resolve(fail('invalid', i === -2 ? 'More than one layer is named ' + quote(target) + '. Use its id.' : 'No layer ' + quote(target) + ' on this page. Layers: ' + (suggest(doc) || 'none') + '.'));
      layerId = doc.layers[i].id;
    }
    return fxLoad('').then(function (fx) {
      return fx.analyze(layerId ? { scene: c.scene, layer: layerId } : c.scene, { region: o.region, kinds: o.kinds });
    }).then(function (stats) { return { ok: true, target: layerId || 'page', stats: stats }; }, function (e) { return fail(e && e.code ? e.code : 'invalid', String(e && e.message || e).slice(0, 300)); });
  }
  /* catalog("fx"): the index; catalog("fx", "<effect id>"): one effect in full; "schema" and "actions" for the rest; any other word searches. */
  var catalogBase = catalog;
  catalog = function (kind, q, o) {
    var K = String(kind || '').toLowerCase();
    if (K === 'raw' || K === 'hdr') return rawLib('').then(function (raw) {
      return { ok: true, kind: 'raw', formats: raw.formats(), presets: raw.presets.list().map(function (x) { return { id: x.id, name: x.name }; }), effects: ['develop.basic', 'develop.tonemap', 'develop.detail', 'develop.lens'].filter(function (id) { return LE.fx && LE.fx.get && LE.fx.get(id); }),
        hint: 'raw.open adds a RAW photo as a layer; its develop settings are ordinary effect entries (catalog("fx", "develop.basic")). raw.settings applies a preset; raw.autoTone sets the tone.' };
    }, function (e) { return fail(e.code || 'unsupported', e.message); });
    if (K !== 'fx' && K !== 'effects' && K !== 'effect') return catalogBase(kind, q, o);
    o = isObj(q) ? q : (o || {});
    if (isObj(q)) q = q.q;
    q = q == null ? '' : String(q).trim();
    return fxLoad('').then(function (fx) {
      if (q === 'schema') return { ok: true, kind: 'fx', schema: fx.schema() };
      if (q === 'actions') return { ok: true, kind: 'fx', actions: fx.actions.list() };
      var one = q ? fx.describe(q) : null;
      if (one) return { ok: true, kind: 'fx', effect: one };
      var items = fx.describe().filter(function (e) { return match(q, e.id + ' ' + e.name + ' ' + e.group + ' ' + e.section + ' ' + e.summary); });
      var out = paged('fx', items, o, null);
      out.hint = 'catalog("fx", "<id>") gives one effect in full (parameters, ranges, tips, an example entry); catalog("fx", "schema") the blends, mask kinds and limits.';
      return out;
    }, function (e) { return fail(e.code || 'unsupported', e.message); });
  };
  /* Template fields (docs/VARIABLES.md): the operations live in the variables module, which loads on first use. */
  function varOp(name) { return function (W, op, path) { if (!LE.varBoot) throw err('unsupported', 'Template fields are not available on this page.', path); return LE.varBoot.ready().then(function (V) { return V.agent.op(name, W, op, path, err); }); }; }
  OPS['variables.set'] = varOp('variables.set');
  OPS['values.set'] = varOp('values.set');
  OPS['bulk.create'] = varOp('bulk.create');
  OP_ALIASES.variables = 'variables.set'; OP_ALIASES.values = 'values.set'; OP_ALIASES.bulk = 'bulk.create';
  function bulk(o) {
    o = o || {};
    if (!o.output || o.output === 'pages') return apply([Object.assign({}, o, { op: 'bulk.create' })], {});
    if (!LE.varBoot) return Promise.resolve(fail('unsupported', 'Template fields are not available on this page.'));
    return LE.varBoot.ready().then(function (V) { var c = C(); syncP(); return V.agent.bulk(o, project(), { asset: function (id) { return c && c.S.mem[id] ? c.S.mem[id].canvas : LE.project.assetRecord(id).then(function (r) { return r && r.blob; }); } }); }).then(function (r) { return wrap(r); }, function (e) { return fail(e && e.code || 'invalid', String(e && e.message || e).slice(0, 300)); });
  }
  /* state(): the theme and light or dark choice the person sees, read-only. */
  var stateBase = state;
  state = function (o) {
    return Promise.resolve(stateBase(o)).then(function (r) {
      if (r && r.ok !== false) { try { r.appearance = LE.appearance && LE.appearance.state ? LE.appearance.state() : null; } catch (e) { r.appearance = null; } }
      return r;
    });
  };
  var commandBase = command;
  command = function (o) { return isObj(o) && o.op === 'analyze' ? analyze(o.target != null ? o.target : o.layer, o) : isObj(o) && (o.op === 'bulk' || o.op === 'bulk.create') && o.output && o.output !== 'pages' ? bulk(o) : commandBase(o); };
  var helpBase = help;
  help = function () {
    var r = helpBase();
    try {
      r.methods = r.methods || {};
      r.methods['analyze(target?, { region, kinds })'] = 'Numbers to grade by: histogram and percentiles, clipping, white-balance estimate and suggestion, saturation, sharpness, hue. target: nothing (the page) or a layer id or name.';
      r.methods['catalog("fx", q?)'] = 'Expert effects: the index, or one effect in full by id; "schema" for blends, mask kinds and limits; "actions" for auto and import/export helpers.';
      r.operations = r.operations || {};
      r.operations['fx.add'] = { example: { op: 'fx.add', layer: 'photo', entry: { type: 'exposure', p: { ev: 0.4 } } }, fields: 'Adds an effect to a layer\'s stack (index optional). Types and parameters: catalog("fx").' };
      r.operations['fx.update'] = { example: { op: 'fx.update', layer: 'photo', id: 'exposure', p: { ev: 0.2 }, amount: 0.8 }, fields: 'id is the entry id, or its type when the layer has one of that kind. p is merged; on, amount, blend, mask can be set.' };
      r.operations['fx.remove'] = { example: { op: 'fx.remove', layer: 'photo', id: 'exposure' }, fields: 'Removes one entry.' };
      r.operations['fx.reorder'] = { example: { op: 'fx.reorder', layer: 'photo', id: 'grain', index: 0 }, fields: 'Moves an entry inside its stack; the first runs first.' };
      r.operations['mask.set'] = { example: { op: 'mask.set', layer: 'photo', fx: 'gaussian-blur', mask: { parts: [{ kind: 'radial', cx: 0.5, cy: 0.4, rx: 0.3, ry: 0.3, feather: 0.5, invert: true }] } }, fields: 'Without fx it sets the layer mask; mask: null clears.' };
      r.operations['adjust.add'] = { example: { op: 'adjust.add', fx: [{ type: 'contrast', p: { amount: 15 } }], name: 'Grade', above: 'photo' }, fields: 'An adjustment layer over the page (or x, y, w, h); clip: true limits it to the layer below.' };
      r.methods['bulk({ rows | csv, output, name, photos, dryRun })'] = 'One design per row of a list: output "pages" adds pages (one undo step); "png", "jpg", "pdf" or "designs" answers with a zip.';
      r.operations['variables.set'] = { example: { op: 'variables.set', variables: [{ key: 'name', label: 'Name', required: true }, { key: 'price', type: 'number' }] }, fields: 'Defines the template fields of the design. rename: { from, to } renames one everywhere. Layers use them through bind or {{key}} in text.' };
      r.operations['values.set'] = { example: { op: 'values.set', values: { name: 'Ana', price: '12.50' }, page: 'all' }, fields: 'Fills the fields on one page or all (default).' };
      r.operations['bulk.create'] = { example: { op: 'bulk.create', rows: [{ name: 'Ana' }, { name: 'Ben' }], page: 0 }, fields: 'One page per row after the template page, in this batch.' };
      r.methods['file(blob, name)'] = 'Keeps a File or Blob and answers with a reference ("file:1") for raw.open and hdr.merge.';
      r.methods['catalog("raw")'] = 'RAW formats this copy opens and the develop presets.';
      r.operations['fx.call'] = { example: { op: 'fx.call', layer: 'product', name: 'composite.stage', args: { preset: 'soft-table-reflection' } }, fields: 'Runs a registered helper that answers with effect operations (presets, looks, staging, retouch strokes, relighting). catalog("fx", "actions") lists the names and their args.' };
      r.operations['map.generate'] = { example: { op: 'map.generate', layer: 'photo', kind: 'depth' }, fields: 'kind: depth, faces or segments. Made on this device and kept in layer.maps; depth and face masks and the relight effects need them. A model may have to download first (the person is asked).' };
      r.operations['raw.open'] = { example: { op: 'raw.open', file: 'data:application/octet-stream;base64,…', name: 'IMG_0001.dng' }, fields: 'Adds a RAW photo as a developed layer. file: a data: URI, a reference from LEAgent.file(blob, name), or a local path; name gives the format. x, y, w, id, page optional.' };
      r.operations['hdr.merge'] = { example: { op: 'hdr.merge', files: ['a.jpg', 'b.jpg', 'c.jpg'], deghost: 'medium' }, fields: '2 to 9 bracketed photos of one scene, all RAW or all JPEG. deghost: off, low, medium, high.' };
      r.operations['raw.settings'] = { example: { op: 'raw.settings', layer: 'raw', preset: 'night-city' }, fields: 'Develop settings onto a RAW or HDR layer: preset (catalog("raw")), from (another layer) or settings. whiteBalance: false keeps the layer\'s own.' };
      r.operations['raw.autoTone'] = { example: { op: 'raw.autoTone', layer: 'raw' }, fields: 'Sets exposure, highlights, shadows, whites and blacks from the picture.' };
      r.operations['image.cutout'] = { example: { op: 'image.cutout', id: 'photo', subjects: 'all', preview: true }, fields: 'Removes the background of the photo layer on this device after the batch; followUp has feedback (verdict, issues with a ready op, a preview). model, box, matte: false. docs/AGENT-GUIDE.md "Cut-out loop".' };
      r.operations['cutout.clean'] = { example: { op: 'cutout.clean', id: 'photo' }, fields: 'The last polish in one step: drops loose specks (islands: true or the largest share of the photo, 0.004), fills pinholes (holes: true or the largest share, 0.0015; backdrop-coloured gaps stay open unless gaps: true), faint: true clears a haze, keep: "largest" or n keeps only the biggest parts.' };
      r.operations['cutout.brush'] = { example: { op: 'cutout.brush', id: 'photo', strokes: [{ mode: 'erase', size: 18, hard: true, points: [[520, 300], [560, 310]] }] }, fields: 'Paints the mask: mode erase or keep (restore), size = diameter in page units, hard, points. units: "photo" with a tiny size for single pixels.' };
      r.operations['cutout.refine'] = { example: { op: 'cutout.refine', id: 'photo', matte: true, shift: -1 }, fields: 'Edges: matte (hair), shift (- contract, + expand), smooth, feather, decontaminate.' };
      r.operations['shape.generate'] = { example: { op: 'shape.generate', mix: 'mix-bauhaus-burst' }, fields: 'The Shape studio generator as an svg layer: mix (a ready poster, fills the page), preset, or family with p, seed, palette; random: a number shuffles the controls. x, y, w (or h; the other follows the drawing). catalog("shapegen") lists them.' };
      r.operations['qr.add'] = { example: { op: 'qr.add', id: 'qr', text: 'https://example.com/menu', size: 280, x: 'right', y: 'bottom', fg: '#17131F', ec: 'M' }, fields: 'A QR code layer drawn from its settings: text (what it holds), size (side), fg, bg, ec (L M Q H), shape, eye, quiet, radius (docs/QR.md). Change it later with update set: { qr: { … } }.' };
      r.operations['transform.set'] = { example: { op: 'transform.set', layer: 'photo', quad: [[0, 40], [1000, 0], [1000, 800], [0, 760]] }, fields: 'Perspective: four corners in page units; quad: null clears.' };
    } catch (e) { /* help keeps its own shape */ }
    return r;
  };

  /* ---------- Charts (LE.charts; docs/CHARTS.md) ----------
     One contained block, like Expert effects above. The operations are LE.charts.ops, run on the batch's working copy, so
     they share its atomic commit, change feed and undo (one step per batch). A chart is a group layer that carries its data
     (layer.chart) and ordinary child layers drawn from it; "layer" is the group's id or name. The engine loads on first use. */
  function chartsLoad(path) {
    var p = LE.charts ? null : LE.modules && LE.modules.need ? LE.modules.need('chartslib') : LE.lazy('../assets/js/le-charts.js');
    return Promise.resolve(p).then(function () { if (!LE.charts) throw new Error('missing'); return LE.charts; }).catch(function () { throw err('unsupported', 'The chart maker could not be loaded.', path); });
  }
  ['chart.add', 'chart.update', 'chart.data'].forEach(function (name) {
    OPS[name] = function (W, op, path) {
      var pi = pageIndex(W, op.page, path + '/page'), o = clone(op), cx = { brand: W.studio && W.studio.brand && W.studio.brand.data || null };
      delete o.page;
      return chartsLoad(path).then(function (ch) {
        var old = layerList(W.pages[pi]).filter(function (l) { return l.chart && (o.layer == null || l.id === o.layer || l.name === o.layer); })[0];
        return Promise.all([typeof o.csv === 'string' && !LE.variables && LE.varBoot ? LE.varBoot.ready() : null, ch.ready({ theme: o.theme || (old && old.chart.theme) || 'clean' }, cx)]).then(function () {
          var r = ch.ops.apply(W.pages[pi], o, cx);
          if (!r.ok) throw err('invalid', r.errors[0].message + (/^unknown-/.test(r.errors[0].code) ? ' See catalog("charts").' : ''), path + (r.errors[0].path || ''));
          W.pages[pi] = r.doc;
          if (name === 'chart.add') W.added = (W.added || []).concat([{ page: pi, id: r.id }]);
          touch(W, pi, r.id);
          return name === 'chart.add' ? { added: [r.id], layers: r.layers, summary: r.summary, warnings: r.warnings } : { layer: r.id, layers: r.layers, summary: r.summary, warnings: r.warnings };
        });
      });
    };
  });
  var catalogCharts = catalog;
  catalog = function (kind, q, o) {
    if (!/^charts?$/i.test(String(kind || ''))) return catalogCharts(kind, q, o);
    return chartsLoad('').then(function (ch) { return Object.assign({ ok: true, kind: 'charts' }, ch.catalog()); }, function (e) { return fail(e.code || 'unsupported', e.message); });
  };
  var helpCharts = help;
  help = function () {
    var r = helpCharts();
    try {
      r.methods['catalog("charts")'] = 'Chart types with their options, themes, the mapping keys and example operations.';
      r.operations['chart.add'] = { example: { op: 'chart.add', type: 'bar', data: { columns: ['Room', 'Seats'], rows: [['Hall', 620], ['Lounge', 450]] }, theme: 'paper', options: { title: 'Seats by room', highlight: 'Hall' } }, fields: 'data { columns, rows } or rows or csv. type left out: the best fit for the data. map, theme, options, box { x, y, w, h }, id optional. Answers with a one-sentence summary.' };
      r.operations['chart.update'] = { example: { op: 'chart.update', layer: 'chart', type: 'column', theme: 'dark', options: { sort: 'desc', highlight: null } }, fields: 'layer: the chart group. type, theme, map, box; options are merged (null removes one). The chart is redrawn; hand edits to its parts are replaced.' };
      r.operations['chart.data'] = { example: { op: 'chart.data', layer: 'chart', csv: 'Room,Seats\nHall,640\nLounge,455' }, fields: 'New data for a chart (data, rows or csv); the mapping is kept when the column names still match.' };
    } catch (e) { /* help keeps its own shape */ }
    return r;
  };

  /* ---------- Poster helpers (docs/AGENT-GUIDE.md "Posters") ----------
     High-level operations for ad posters: type effects merged onto text (highlight, curve, bend, stack, ring, echo, presets),
     a ghost echo of any layer, text behind the subject, generated art (wavy stripes, burst, wave band, rings, dots), stickers
     and badges, an icon feature row, and layout helpers (stack, safe margins). Each one expands into ordinary layers on the
     batch's working copy, so the whole batch stays one undo step and passes the same gate. poster.make runs a whole recipe. */
  function num0(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function colorOk(c) { return typeof c === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s%]+\)|[a-z]{3,24})$/.test(c); }
  function needColor(c, path, d) {
    if (c == null) return d;
    if (!colorOk(c)) throw err('invalid', 'Colours are "#RRGGBB" (or rgb()/rgba()). Got ' + quote(String(c).slice(0, 30)) + '.', path);
    return c;
  }
  function colorsOf(v, path, d) {
    if (v == null) return d;
    if (!Array.isArray(v) || !v.length || v.length > 12) throw err('invalid', '"colors" is a list of 1 to 12 colours, back to front.', path);
    return v.map(function (c, i) { return needColor(c, path + '/' + i); });
  }
  function boxOp(op, page, d) {
    function v(k, total, def) { var x = op[k] != null ? op[k] : def; return typeof x === 'number' ? x : resolveNum(x, total, 0, '/' + k); }
    var w = v('w', page.width, d.w), h = v('h', page.height, d.h);
    function pos(k, total, size, def) { var x = op[k] != null ? op[k] : def; return typeof x === 'number' ? x : resolveNum(x, total, size, '/' + k); }
    return { x: r2(pos('x', page.width, w, d.x)), y: r2(pos('y', page.height, h, d.y)), w: r2(w), h: r2(h) };
  }
  function f1(v) { return Math.round(v * 10) / 10; }

  /* Generated art as SVG markup (sanitised by the gate like any SVG). w, h: the layer box in page units. */
  var ART = {
    /* Psychedelic wavy stripes that pour out of one point (ox, oy are 0–1 of the box): the bands are wavy curves stacked
       from the top edge, pinched together at the origin. */
    stripes: function (o, w, h) {
      var cols = o.colors, n = Math.max(2, Math.min(24, Math.round(num0(o.count, cols.length * 2)))), amp = num0(o.amplitude, 0.06) * h;
      var ox = num0(o.ox, 0.5) * w, oy = num0(o.oy, 1) * h, waves = num0(o.waves, 2.2), pinch = num0(o.pinch, 0.22);
      var out = '', steps = 64;
      for (var i = n - 1; i >= 0; i--) {
        var base = (i + 1) / (n + 1) * oy * 1.05, d = 'M0 0 L' + f1(w) + ' 0';
        for (var s = steps; s >= 0; s--) {
          var x = s / steps * w, dx = (x - ox) / w;
          var y = base + amp * Math.sin(Math.PI * 2 * waves * x / w + i * 0.75) * (0.5 + Math.abs(dx));
          var k = Math.exp(-Math.pow(dx / pinch, 2));
          y = y + (oy - y) * k * (0.35 + 0.65 * (1 - i / n));
          d += ' L' + f1(x) + ' ' + f1(Math.max(0, y));
        }
        out += '<path d="' + d + ' Z" fill="' + cols[i % cols.length] + '"/>';
      }
      return out;
    },
    /* Sun rays from one point, alternating two colours. */
    burst: function (o, w, h) {
      var cols = o.colors, n = Math.max(6, Math.min(72, Math.round(num0(o.count, 24)))), ox = num0(o.ox, 0.5) * w, oy = num0(o.oy, 0.5) * h, R = Math.hypot(w, h) * 1.2;
      var out = '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="' + cols[0] + '"/>';
      for (var i = 0; i < n; i++) {
        if (i % 2) continue;
        var a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
        out += '<path d="M' + f1(ox) + ' ' + f1(oy) + ' L' + f1(ox + R * Math.cos(a0)) + ' ' + f1(oy + R * Math.sin(a0)) + ' L' + f1(ox + R * Math.cos(a1)) + ' ' + f1(oy + R * Math.sin(a1)) + ' Z" fill="' + (cols[1] || cols[0]) + '"/>';
      }
      return out;
    },
    /* A band with a wavy top edge (the bottom of the box is straight); outline: an extra wavy stripe along the edge. */
    wave: function (o, w, h) {
      var cols = o.colors, waves = num0(o.waves, 3), amp = num0(o.amplitude, 0.12) * h, edge = Math.max(amp * 1.2, 2), steps = 80, line = num0(o.outline, 0);
      function top(off) {
        var d = '';
        for (var s = 0; s <= steps; s++) { var x = s / steps * w; d += (s ? ' L' : 'M') + f1(x) + ' ' + f1(edge + off + amp * Math.sin(Math.PI * 2 * waves * x / w + num0(o.phase, 0) * Math.PI / 180)); }
        return d;
      }
      var out = '';
      if (line > 0 && cols[1]) out += '<path d="' + top(-line) + ' L' + f1(w) + ' ' + f1(h) + ' L0 ' + f1(h) + ' Z" fill="' + cols[1] + '"/>';
      out += '<path d="' + top(0) + ' L' + f1(w) + ' ' + f1(h) + ' L0 ' + f1(h) + ' Z" fill="' + cols[0] + '"/>';
      return out;
    },
    /* Concentric rings, outside in. */
    rings: function (o, w, h) {
      var cols = o.colors, n = Math.max(2, Math.min(30, Math.round(num0(o.count, 8)))), cx = num0(o.ox, 0.5) * w, cy = num0(o.oy, 0.5) * h, R = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)), out = '';
      for (var i = 0; i < n; i++) out += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R * (1 - i / n)) + '" fill="' + cols[i % cols.length] + '"/>';
      return out;
    },
    /* Scattered dots (a seeded scatter, the same every time). */
    dots: function (o, w, h) {
      var cols = o.colors, n = Math.max(1, Math.min(200, Math.round(num0(o.count, 12)))), seed = Math.round(num0(o.seed, 7)), r = num0(o.size, 0.04) * Math.min(w, h), out = '';
      function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
      for (var i = 0; i < n; i++) out += '<circle cx="' + f1(r + rnd() * (w - 2 * r)) + '" cy="' + f1(r + rnd() * (h - 2 * r)) + '" r="' + f1(r * (0.6 + rnd() * 0.6)) + '" fill="' + cols[i % cols.length] + '"/>';
      return out;
    },
    /* A drinks can, as a stand-in until the real product photo is placed (label: the product name, no brand art). */
    can: function (o, w, h) {
      var c = o.colors, body = c[0], band = c[1] || '#FFFFFF', ink = c[2] || '#17131F', lid = '#D9DDE3';
      var label = String(o.label || '').replace(/[<>&"]/g, '').slice(0, 24);
      var rx = w / 2, ry = Math.max(4, w * 0.12);
      return '<defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".22" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>' +
        '<rect x="0" y="' + f1(ry) + '" width="' + f1(w) + '" height="' + f1(h - 2 * ry) + '" fill="' + body + '"/>' +
        '<ellipse cx="' + f1(rx) + '" cy="' + f1(h - ry) + '" rx="' + f1(rx) + '" ry="' + f1(ry) + '" fill="' + body + '"/>' +
        '<rect x="0" y="' + f1(h * 0.38) + '" width="' + f1(w) + '" height="' + f1(h * 0.24) + '" fill="' + band + '"/>' +
        (label ? '<text x="' + f1(rx) + '" y="' + f1(h * 0.53) + '" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="' + f1(Math.min(w * 0.18, w * 1.12 / Math.max(4, label.length))) + '" fill="' + ink + '">' + label + '</text>' : '') +
        '<rect x="0" y="' + f1(ry) + '" width="' + f1(w) + '" height="' + f1(h - 2 * ry) + '" fill="url(#cg)"/>' +
        '<ellipse cx="' + f1(rx) + '" cy="' + f1(ry) + '" rx="' + f1(rx) + '" ry="' + f1(ry) + '" fill="' + lid + '"/>' +
        '<ellipse cx="' + f1(rx) + '" cy="' + f1(ry) + '" rx="' + f1(rx * 0.82) + '" ry="' + f1(ry * 0.7) + '" fill="#BFC4CC"/>';
    },
    /* A bottle, as a stand-in for a juice or soda bottle photo. */
    bottle: function (o, w, h) {
      var c = o.colors, body = c[0], band = c[1] || '#FFFFFF', ink = c[2] || '#17131F', cap = c[3] || ink;
      var label = String(o.label || '').replace(/[<>&"]/g, '').slice(0, 24), nw = w * 0.36, nx = (w - nw) / 2;
      var bodyD = 'M' + f1(nx) + ' ' + f1(h * 0.08) + ' L' + f1(nx + nw) + ' ' + f1(h * 0.08) + ' L' + f1(nx + nw) + ' ' + f1(h * 0.16) + ' C' + f1(w) + ' ' + f1(h * 0.24) + ' ' + f1(w) + ' ' + f1(h * 0.28) + ' ' + f1(w) + ' ' + f1(h * 0.34) + ' L' + f1(w) + ' ' + f1(h * 0.95) + ' Q' + f1(w) + ' ' + f1(h) + ' ' + f1(w * 0.9) + ' ' + f1(h) + ' L' + f1(w * 0.1) + ' ' + f1(h) + ' Q0 ' + f1(h) + ' 0 ' + f1(h * 0.95) + ' L0 ' + f1(h * 0.34) + ' C0 ' + f1(h * 0.28) + ' 0 ' + f1(h * 0.24) + ' ' + f1(nx) + ' ' + f1(h * 0.16) + ' Z';
      return '<defs><linearGradient id="bgl" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".25" stop-color="#fff" stop-opacity=".4"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>' +
        '<rect x="' + f1(nx) + '" y="0" width="' + f1(nw) + '" height="' + f1(h * 0.08) + '" rx="' + f1(nw * 0.12) + '" fill="' + cap + '"/>' +
        '<path d="' + bodyD + '" fill="' + body + '"/>' +
        '<rect x="0" y="' + f1(h * 0.48) + '" width="' + f1(w) + '" height="' + f1(h * 0.26) + '" fill="' + band + '"/>' +
        (label ? '<text x="' + f1(w / 2) + '" y="' + f1(h * 0.64) + '" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="' + f1(Math.min(w * 0.18, w * 1.12 / Math.max(4, label.length))) + '" fill="' + ink + '">' + label + '</text>' : '') +
        '<path d="' + bodyD + '" fill="url(#bgl)" opacity=".8"/>';
    }
  };
  var ART_HELP = { stripes: 'wavy psychedelic stripes pouring out of one point (ox, oy 0–1; count, amplitude, waves, pinch)', burst: 'sun rays from one point (count; colors: [base, ray])', wave: 'a band with a wavy top edge (waves, amplitude, phase; outline: px of a second colour along the edge)', rings: 'concentric rings (count, ox, oy)', dots: 'scattered dots (count, size, seed)', can: 'a placeholder drinks can (colors: [body, band, ink], label)', bottle: 'a placeholder bottle (colors: [body, band, ink, cap], label)' };
  OPS['art.add'] = function (W, op, path, B) {
    var pi = pageIndex(W, op.page, path + '/page'), a = artLayer(op, W.pages[pi], path);
    return OPS.add(W, { op: 'add', page: pi, layer: a.layer, at: op.at != null ? op.at : (a.full ? 'back' : undefined) }, path, B);
  };
  /* The svg layer art.add adds (page: { width, height }); full: a whole-page art that goes to the back. */
  function artLayer(op, page, path) {
    var kind = op.kind || op.art;
    if (!ART[kind]) throw err('invalid', '"kind" is one of ' + Object.keys(ART).join(', ') + '.' + (meant(kind, Object.keys(ART)) || ''), path + '/kind', { kinds: ART_HELP });
    var full = kind === 'stripes' || kind === 'burst' || kind === 'rings';
    var b = boxOp(op, page, full ? { x: 0, y: 0, w: page.width, h: page.height } : kind === 'wave' ? { x: 0, y: 'bottom', w: page.width, h: page.height * 0.22 } : kind === 'can' ? { x: 'center', y: 'center', w: page.width * 0.2, h: page.width * 0.37 } : kind === 'bottle' ? { x: 'center', y: 'center', w: page.width * 0.2, h: page.width * 0.5 } : { x: 0, y: 0, w: page.width, h: page.height });
    var o = Object.assign({}, op, { colors: colorsOf(op.colors, path + '/colors', kind === 'stripes' ? ['#B5121B', '#FFFFFF', '#FFE14D', '#29E3E0', '#FF7A00'] : kind === 'wave' ? ['#B5121B', '#FFFFFF'] : kind === 'can' ? ['#FF7A00', '#FFFFFF', '#B5121B'] : kind === 'bottle' ? ['#2E9E4B', '#FFFFFF', '#14532D', '#14532D'] : ['#FF7A00', '#FFA53D']) });
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(b.w) + ' ' + f1(b.h) + '" width="' + f1(b.w) + '" height="' + f1(b.h) + '" preserveAspectRatio="none">' + ART[kind](o, b.w, b.h) + '</svg>';
    var layer = { id: op.id, type: 'svg', name: op.name || (kind.charAt(0).toUpperCase() + kind.slice(1)), svg: svg, x: b.x, y: b.y, w: b.w, h: b.h };
    ['rotation', 'opacity', 'blend', 'shadow'].forEach(function (k) { if (op[k] != null) layer[k] = op[k]; });
    if (layer.id == null) delete layer.id;
    return { layer: layer, full: full };
  }

  /* Text effect presets: each is a function of the layer (its size and colour) to open-format fields. */
  var TEXT_PRESETS = {
    puffy: function (l, o) { var s = l.size || 100; return { stroke: { width: r2(s * 0.07), color: o.accent || '#FFFFFF' }, tfx: { echo: { count: 6, dx: 0, dy: 0.016, color: o.depth || '#14532D', fade: false } }, shadow: { color: 'rgba(0,0,0,.28)', blur: r2(s * 0.12), x: 0, y: r2(s * 0.08) } }; },
    retro: function (l, o) { var s = l.size || 100; return { stroke: { width: r2(s * 0.05), color: o.accent || '#7A0010' }, tfx: { echo: { count: 5, dx: 0.012, dy: 0.02, color: o.depth || '#7A0010', fade: false } } }; },
    sticker: function (l, o) { var s = l.size || 100; return { stroke: { width: r2(s * 0.12), color: o.accent || '#FFFFFF' }, shadow: { color: 'rgba(0,0,0,.25)', blur: r2(s * 0.06), x: r2(s * 0.03), y: r2(s * 0.05) } }; },
    ghost: function (l, o) { return { tfx: { echo: { count: 4, dx: 0.06, dy: 0, outline: true, fade: true, color: o.depth || null } } }; },
    outline: function (l, o) { var s = l.size || 100; return { color: 'rgba(0,0,0,0)', stroke: { width: r2(Math.max(2, s * 0.025)), color: o.accent || l.color || '#FFFFFF' } }; },
    stack: function () { return { tfx: { stack: true } }; },
    ring: function () { return { tfx: { ring: true } }; },
    arch: function (l, o) { return { tfx: { warp: { kind: 'arch', amount: o.amount != null ? o.amount : 0.45 } } }; },
    wave: function (l, o) { return { tfx: { warp: { kind: 'wave', amount: o.amount != null ? o.amount : 0.35, waves: 1.5 } } }; },
    marker: function (l, o) { return { background: { color: o.accent || '#FFE14D', shape: 'marker', tilt: -2, padding: 12, padY: 4 } }; },
    pill: function (l, o) { return { background: { color: o.accent || '#FFFFFF', radius: 999, padding: 24, padY: 8 } }; },
    clean: function () { return { tfx: null, stroke: null, shadow: null, background: null, curve: null }; }
  };
  var TFX_KEYS = ['warp', 'stack', 'ring', 'skew', 'rough', 'repeat', 'echo', 'contain'];
  function textFxCheck(op, path) {
    var presets = op.preset == null ? [] : Array.isArray(op.preset) ? op.preset : [op.preset];
    presets.forEach(function (p, i) { if (!TEXT_PRESETS[p]) throw err('invalid', 'No text preset ' + quote(p) + '.' + (meant(p, Object.keys(TEXT_PRESETS)) || ' Presets: ' + Object.keys(TEXT_PRESETS).join(', ') + '.'), path + '/preset' + (Array.isArray(op.preset) ? '/' + i : '')); });
    if (op.highlight != null && typeof op.highlight !== 'string' && !isObj(op.highlight)) throw err('invalid', '"highlight" is a colour or { color, shape: line|block|marker, radius, padding, padY, soft, opacity, tilt }; null removes it.', path + '/highlight');
    if (op.highlight != null) needColor(typeof op.highlight === 'string' ? op.highlight : op.highlight.color, path + '/highlight' + (typeof op.highlight === 'string' ? '' : '/color'));
    return presets;
  }
  /* The open-format fields text.fx sets on a text layer (l: the layer, cur: its long form). Shared with the file
     operations (LE.link, through LE.posterKit). */
  function textFxSet(l, cur, op, path) {
    var presets = textFxCheck(op, path), set = {}, tfx = isObj(cur.tfx) ? clone(cur.tfx) : {};
    presets.forEach(function (p) {
      var f = TEXT_PRESETS[p](l, op);
      Object.keys(f).forEach(function (k) {
        if (k === 'tfx') { if (f.tfx === null) tfx = {}; else Object.keys(f.tfx).forEach(function (t) { tfx[t] = f.tfx[t]; }); }
        else set[k] = f[k];
      });
    });
    TFX_KEYS.forEach(function (k) { if (own(op, k)) { if (op[k] === null || op[k] === false) delete tfx[k]; else tfx[k] = op[k]; } });
    if (tfx.echo && tfx.echo.color == null) delete tfx.echo.color;
    if (own(op, 'highlight')) set.background = op.highlight === null ? null : typeof op.highlight === 'string' ? { color: op.highlight } : op.highlight;
    ['curve', 'stroke', 'shadow', 'color', 'fill', 'font', 'weight', 'size', 'letterSpacing', 'lineHeight', 'uppercase', 'align', 'opacity', 'rotation', 'blend'].forEach(function (k) { if (own(op, k)) set[k] = op[k]; });
    set.tfx = Object.keys(tfx).length ? tfx : null;
    if (set.tfx === null && !cur.tfx) delete set.tfx;
    if (!Object.keys(set).length) throw err('invalid', 'Nothing to change: give a preset (' + Object.keys(TEXT_PRESETS).join(', ') + ') or fields such as highlight, curve, warp, stack, ring, skew, rough, repeat, echo, stroke, shadow.', path);
    return set;
  }
  OPS['text.fx'] = function (W, op, path, B) {
    var ids = idsOf(op, path), chain = Promise.resolve();
    textFxCheck(op, path);
    ids.forEach(function (ref, n) {
      chain = chain.then(function () {
        var hit = findLayer(W, ref, op.page, path + (op.ids ? '/ids/' + n : '/id'), B);
        if (hit.layer.type !== 'text') throw err('invalid', quote(hit.layer.id) + ' is a ' + hit.layer.type + ' layer; text.fx needs a text layer.', path + '/id');
        return updateLayer(W, hit, textFxSet(hit.layer, longForm(W, W.pages[hit.page], hit.layer), op, path), path, B);
      });
    });
    return chain.then(function () { return { updated: ids.length }; });
  };

  /* The copies layer.echo adds under src (base: its long form; page: for fresh ids). */
  function echoLayers(src, base, page, op, path) {
    if (src.type === 'group') throw err('invalid', 'Echo a single layer, not a group.', path + '/id');
    var n = Math.round(num0(op.count, 3));
    if (n < 1 || n > 8) throw err('invalid', '"count" is 1 to 8 copies.', path + '/count');
    ['dx', 'dy', 'opacity', 'blur'].forEach(function (k) { if (op[k] != null && !isFinite(Number(op[k]))) throw err('invalid', quote(k) + ' is a number.', path + '/' + k); });
    var dx = num0(op.dx, -0.06 * src.w), dy = num0(op.dy, 0), op0 = num0(op.opacity, 0.45), blur = num0(op.blur, src.type === 'image' ? 8 : 0);
    if (op0 <= 0 || op0 > 1) throw err('invalid', '"opacity" is the first copy\'s opacity, above 0 up to 1.', path + '/opacity');
    var layers = [];
    for (var i = n; i >= 1; i--) {
      var c = clone(base);
      c.id = freshId({ layers: layerList(page).concat(layers) }, (op.as || src.id + '-echo') + '-' + i);
      c.name = (src.name || src.id) + ' echo ' + i;
      delete c.slot; delete c.link; delete c.groupId; delete c.anim;
      c.x = r2(src.x + dx * i); c.y = r2(src.y + dy * i);
      c.opacity = r2(op0 * Math.pow(op.fade === false ? 1 : 0.62, i - 1) * (src.opacity == null ? 1 : src.opacity));
      if (blur && c.type === 'image') c.adjust = Object.assign({}, c.adjust || {}, { blur: Math.min(40, r2(blur * (op.fade === false ? 1 : (1 + (i - 1) * 0.5)))) });
      if (op.color && c.type === 'text') c.color = needColor(op.color, path + '/color');
      if (op.blend) c.blend = op.blend;
      layers.push(c);
    }
    return layers;
  }
  /* A ghost echo: copies of a layer under it, stepped by dx, dy (page units), fading out and softened (images: blur). */
  OPS['layer.echo'] = function (W, op, path, B) {
    var hit = findLayer(W, op.id || op.layer, op.page, path + '/id', B), page = W.pages[hit.page];
    var layers = echoLayers(hit.layer, longForm(W, page, hit.layer), page, op, path);
    return OPS.add(W, { op: 'add', page: hit.page, layers: layers, at: { below: hit.layer.id } }, path, B).then(function (r) { return { added: r.added, echo: hit.layer.id }; });
  };

  /* Text behind the subject: a copy of the photo above the text, cut out on this device after the batch (or at once with
     "mask": a data: URI of a black-and-white subject mask). */
  function overlaps(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  OPS['text.behind'] = function (W, op, path, B) {
    var refs = op.text != null ? (Array.isArray(op.text) ? op.text : [op.text]) : op.ids || (op.id ? [op.id] : null);
    if (!refs || !refs.length) throw err('invalid', 'Give "text": the headline id (or a list of ids) to put behind the subject.', path + '/text');
    var hits = refs.map(function (r, i) { var h = findLayer(W, r, op.page, path + '/text' + (refs.length > 1 ? '/' + i : ''), B); if (h.layer.type !== 'text') throw err('invalid', quote(h.layer.id) + ' is not a text layer.', path + '/text'); return h; });
    var pi = hits[0].page, page = W.pages[pi], top = hits.reduce(function (a, h) { return h.index > a.index ? h : a; }, hits[0]), ph = null;
    if (op.photo != null) {
      ph = findLayer(W, op.photo, pi, path + '/photo', B);
      if (ph.layer.type !== 'image') throw err('invalid', quote(ph.layer.id) + ' is not a photo layer.', path + '/photo');
    } else {
      for (var j = Math.min.apply(null, hits.map(function (h) { return h.index; })) - 1; j >= 0 && !ph; j--) {
        var l = page.layers[j];
        if (l.type === 'image' && hits.some(function (h) { return overlaps(l, h.layer); })) ph = { page: pi, index: j, layer: l };
      }
      if (!ph) throw err('invalid', 'No photo under ' + quote(hits[0].layer.id) + '. Put the photo below the text (reorder) or pass "photo": its id.', path + '/photo');
    }
    if (ph.index > top.index) throw err('invalid', 'The photo ' + quote(ph.layer.id) + ' is above the text. Move the text above it first: { "op": "reorder", "id": "' + top.layer.id + '", "to": { "above": "' + ph.layer.id + '" } }.', path + '/photo');
    if (!ph.layer.src) throw err('invalid', 'The photo slot ' + quote(ph.layer.id) + ' is empty. Fill it first (image.fill), in an earlier batch.', path + '/photo');
    var c = longForm(W, page, ph.layer);
    delete c.slot; delete c.cutout; delete c.groupId; delete c.link;
    c.id = op.as || freshId(page, ph.layer.id + '-front');
    c.name = 'Subject (in front of the text)';
    if (op.mask) c.cutout = { src: op.mask };
    return OPS.add(W, { op: 'add', page: pi, layer: c, at: { above: top.layer.id } }, path, B).then(function (r) {
      if (!op.mask) (W.after = W.after || []).push({ kind: 'cutout', id: c.id, model: op.model, page: pi });
      return { added: r.added, copy: c.id, photo: ph.layer.id, cutout: op.mask ? 'mask' : 'after-commit' };
    });
  };
  /* Background removal on an existing photo layer (no copy): after the batch on this device, or at once with "mask". */
  OPS['image.cutout'] = function (W, op, path, B) {
    if (op.id == null) throw err('invalid', 'Give "id": the photo layer to cut out.', path + '/id');
    var h = findLayer(W, op.id, op.page, path + '/id', B);
    if (h.layer.type !== 'image') throw err('invalid', quote(h.layer.id) + ' is not a photo layer.', path + '/id');
    if (!h.layer.src) throw err('invalid', 'The photo slot ' + quote(h.layer.id) + ' is empty. Fill it first (image.fill), in an earlier batch.', path + '/id');
    if (op.mask != null) {
      if (typeof op.mask !== 'string' || !/^data:image\//.test(op.mask)) throw err('invalid', '"mask" must be a data:image/… URI of a black-and-white subject mask (white = subject).', path + '/mask');
      return Promise.resolve(updateLayer(W, h, { cutout: { src: op.mask } }, path, B)).then(function (r) { return Object.assign({}, r, { cutout: 'mask' }); });
    }
    if (op.matte != null && typeof op.matte !== 'boolean') throw err('invalid', '"matte" is true (the default: soft edges and hair get partial transparency) or false (a hard edge).', path + '/matte');
    if (op.units != null && ['page', 'photo', 'layer'].indexOf(op.units) < 0) throw err('invalid', '"units" is "page" (design units, the default), "photo" (0…1 over the whole photo) or "layer" (0…1 over the frame as shown).', path + '/units');
    if (op.subjects != null && op.subjects !== 'all' && !(Array.isArray(op.subjects) && op.subjects.length && op.subjects.every(function (v) { return typeof v === 'string' || typeof v === 'number'; }))) throw err('invalid', '"subjects" is "all" (find each person and object and keep them all) or a list of labels / ids to keep (["person"], ["s1", "s3"]).', path + '/subjects');
    if (op.preview != null && op.preview !== true && op.preview !== false && !(op.preview && typeof op.preview === 'object' && !Array.isArray(op.preview))) throw err('invalid', '"preview" is true or { "max": 64…2048, "show": "tint" | "checker" | "mask" }: followUp then carries a picture of the result.', path + '/preview');
    var job = { kind: 'cutout', id: h.layer.id, model: op.model, page: h.page, plain: true, matte: op.matte, subjects: op.subjects, preview: op.preview || null, feedback: op.feedback !== false, download: op.download === true };
    var boxed = op.box == null ? Promise.resolve(null) : cutKit().then(function (K) {
      var b = K.boxSpec(op.box, path + '/box', err);
      return K.boxToPhoto(K.frame(h.layer), b, op.units || 'page', path + '/box', err);
    });
    return boxed.then(function (pb) {
      if (pb) job.box = pb;
      (W.after = W.after || []).push(job);
      return pb ? { updated: [h.layer.id], cutout: 'after-commit', box: Object.assign({ units: 'photo' }, pb) } : { updated: [h.layer.id], cutout: 'after-commit' };
    });
  };
  /* Jobs that need the committed canvas (the subject cut-out). Each reports into out.followUp; failures remove the copy. */
  function runAfterJobs(list, out) {
    if (!list || !list.length) return Promise.resolve(out);
    out.followUp = [];
    return list.reduce(function (p, job) {
      return p.then(function () {
        var c = C(), M = LE.modules;
        if (typeof job.run === 'function') return Promise.resolve(job.run(out)).then(function () {   /* le-cutout-kit.js jobs (cutout.points) */
          var e = out.followUp[out.followUp.length - 1], cc = C();
          if (!e || !e.ok || e.id !== job.id || !cc || !cc.L(job.id)) return;
          settleKnown();
          return cutKit().then(function (K) { return K.feedbackLive(cc, cc.L(job.id), { preview: true }); }).then(function (fb) { if (fb) e.feedback = fb; }, function () { /* a convenience */ });
        });
        if (job.kind !== 'cutout') return;
        if (HEADLESS || !c) { out.followUp.push({ kind: 'cutout', id: job.id, ok: false, message: 'The subject cut-out runs in the studio only; pass "mask" (a data: URI) here, or remove ' + quote(job.id) + '.' }); return; }
        var need = window.LEStudioCutout ? Promise.resolve() : (M && M.need ? M.need('cutout') : Promise.reject(new Error('The background remover is not available.')));
        var timer;
        return Promise.race([
          need.then(function () {
            var o = { quiet: true, download: job.download };
            if (job.model) o.model = job.model;
            if (job.matte != null) o.matte = job.matte;
            if (job.box) o.box = job.box;
            return window.LEStudioCutout.run(job.id, o);
          }),
          new Promise(function (res, rej) { timer = setTimeout(function () { rej(new Error('The cut-out took longer than 3 minutes.')); }, 180000); })
        ]).then(function (res) {
          clearTimeout(timer);
          settleKnown();
          var why = !res && window.LEStudioCutout && LEStudioCutout.state ? LEStudioCutout.state().error : null;
          if (why && why.layerId !== job.id) why = null;
          var entry = res ? { kind: 'cutout', id: job.id, ok: true, matte: !!res.matte, box: res.box || undefined, mask: res.mask, coverage: res.coverage != null ? Math.round(res.coverage * 1e4) / 1e4 : undefined, message: job.plain ? 'The background is removed' + (res.box ? ' (only what is inside the box is kept)' : '') + '.' : 'The subject is cut out; the text sits behind it.' } : { kind: 'cutout', id: job.id, ok: false, message: job.plain ? 'The cut-out did not finish; ' + quote(job.id) + ' is unchanged. Try image.cutout again.' : 'The cut-out did not finish; ' + quote(job.id) + ' is a plain copy. Remove it or try text.behind again.' };
          if (!res && why) {
            entry.code = why.code;
            if (why.model) entry.model = why.model;
            if (why.downloadMB) entry.downloadMB = why.downloadMB;
            entry.message = why.code === 'needs-download' ? (why.message || 'The model needs a download.') + ' Nothing changed. Use a model on this device (image.detect lists them with "cached"), or send the op again with "download": true to ask the person.'
              : why.code === 'quota' ? 'Not enough free space on this device for the ' + (why.model || '') + ' model. Nothing changed; try a smaller "model" (u2netp).'
              : why.code === 'no-subject' ? 'The ' + (why.model || '') + ' model found no clear subject. Nothing changed; try another "model" or a "box" around the subject.'
              : 'The cut-out did not finish (' + (why.code || 'engine') + (why.message ? ': ' + String(why.message).slice(0, 140) : '') + '). Nothing changed; try another "model" (u2netp is the most reliable).';
          }
          out.followUp.push(entry);
          if (!res) return;
          return afterFeedback(job, entry).then(function () { settleKnown(); });
        }, function (e) {
          clearTimeout(timer);
          out.followUp.push({ kind: 'cutout', id: job.id, ok: false, message: 'The subject could not be cut out: ' + String(e && e.message || e).slice(0, 160) });
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }

  /* What an agent sees after a cut-out: the subjects (image.cutout "subjects"), a picture of the result ("preview") and a
     suggested next step, so it can check and correct without asking separately. */
  function afterFeedback(job, entry) {
    var c = C();
    return cutKit().then(function (K) {
      var step = job.subjects != null ? K.subjectsLive(c, job.id, job.subjects).then(function (r) {
        if (r) { entry.subjects = r.subjects; entry.kind = r.kind; entry.next = r.next; if (r.missing) entry.missing = r.missing; }
      }, function (e) { entry.subjectsError = String(e && e.message || e).slice(0, 200); }) : Promise.resolve();
      return step.then(function () {
        if (entry.next == null) entry.next = entry.coverage != null && entry.coverage < 0.02 ? 'Almost nothing was kept: try another "model", or a "box" around the subject.' : entry.coverage != null && entry.coverage > 0.9 ? 'Almost everything was kept: check with cutout.preview; cutout.color or cutout.points remove the backdrop.' : 'Check the edge with cutout.preview (a "region" zooms in at 1:1); cutout.refine { "matte": true } for hair, cutout.points to drop stray parts.';
        var fbStep = job.feedback === false ? Promise.resolve() : K.feedbackLive(c, c.L(job.id), { preview: job.preview === false ? false : job.preview && job.preview.max ? { max: job.preview.max } : true }).then(function (fb) {
          if (fb && entry.missing && K.withMissing) fb = K.withMissing(fb, job.id, entry.missing);
          if (fb) { entry.feedback = fb; if (fb.verdict !== 'good' && fb.issues[0]) entry.next = fb.issues[0].why + ' Suggested: ' + JSON.stringify(fb.issues[0].op) + '. ' + (entry.next || ''); }
        }, function () { /* feedback is a convenience */ });
        if (!job.preview) return fbStep;
        var po = job.preview === true ? {} : job.preview;
        return fbStep.then(function () { return K.preview({ id: job.id, max: typeof po.max === 'number' ? po.max : 768, show: po.show || 'checker', subjects: true }); }).then(function (p) {
          if (p && p.ok) entry.preview = { image: p.image, width: p.width, height: p.height, kept: p.kept, soft: p.soft, legend: p.legend + (entry.subjects ? ' Boxes: green = kept subject, red dashed = erased.' : '') };
        }, function () { /* the preview is a convenience */ });
      });
    }, function () { /* the kit did not load: the plain answer stands */ });
  }
  function cutoutSubjects(o) { syncP(); return cutKit().then(function (K) { return K.subjectsQuery(o); }).then(function (r) { return wrap(r); }, function (e) { return fail(e.code || 'invalid', e.message || String(e)); }); }
  /* cutout.inspect / cutout.compare (queries, le-cutout-kit.js) and cutout.choose (applies a compare result). */
  function cutoutKitQuery(name, o) { syncP(); return cutKit().then(function (K) { return K[name](o || {}); }).then(function (r) { return wrap(r); }, function (e) { return fail(e.code || 'invalid', e.message || String(e)); }); }
  OPS['cutout.choose'] = function (W, op, path, B) { return cutKit().then(function (K) { return K.chooseOp(W, op, path, B); }); };
  OPS['cutout.keep'] = function (W, op, path, B) { return cutKit().then(function (K) { return K.keepOp(W, op, path, B); }); };
  /* Precise manual cut-out (le-cutout-kit.js, loaded on first use): image.crop, cutout.shape / brush / points / color /
     refine, and the read-only cutout.preview query. */
  function cutKit() {
    return (LE.cutoutKit && LE.cutoutKit.agentOp ? Promise.resolve() : LE.lazy(HERE + 'le-cutout-kit.js')).then(function () {
      return LE.cutoutKit.bind({ err: err, findLayer: findLayer, touch: touch, C: C, quote: quote, HEADLESS: HEADLESS });
    }, function () { throw err('unsupported', 'The cut-out tools could not be loaded.'); });
  }
  ['image.crop', 'cutout.shape', 'cutout.brush', 'cutout.points', 'cutout.color', 'cutout.refine', 'cutout.clean'].forEach(function (name) {
    OPS[name] = function (W, op, path, B) { return cutKit().then(function (K) { return K.agentOp(name)(W, op, path, B); }); };
  });
  /* image.detect (a query): what is in a photo layer: people (with faces), faces, objects, animals, a kind and the remover to use.
     Boxes are photo units 0..1 of the whole photo (not the crop). Reads the page that is open; downloads the object finder once. */
  function detectImage(o) {
    syncP();
    var c = C(), ref = o && (o.id != null ? o.id : o.layer);
    if (!c) return Promise.resolve(fail('unsupported', 'image.detect needs the studio (agent mode, window.LEAgent).'));
    if (typeof ref !== 'string') return Promise.resolve(fail('invalid', 'Give "id": the photo layer to look at.', '/id'));
    var l = c.L(ref) || (c.scene.layers ? c.scene.layers().filter(function (x) { return x.name === ref; })[0] : null);
    if (!l) return Promise.resolve(fail('invalid', 'No layer ' + quote(ref) + ' on the current page (image.detect reads the page that is open; page.select first).', '/id'));
    if (l.type !== 'image' || !l.src) return Promise.resolve(fail('invalid', quote(l.id) + ' is not a photo layer with a photo.', '/id'));
    var load = LE.detect ? Promise.resolve() : LE.lazy(HERE + 'le-detect.js');
    return Promise.all([load, cutKit()]).then(function (got) { return got[1].photoCanvas(l.src); }).then(function (photo) {
      if (!photo) return fail('invalid', 'The photo is not loaded yet. Try again in a moment.', '/id');
      return LE.detect.analyze(photo, { quiet: o.download !== true, faces: o.faces !== false, minScore: typeof o.minScore === 'number' ? o.minScore : undefined }).then(function (r) {
        r.id = l.id;
        r.next = r.people.length > 1 ? 'Several people: image.cutout with "subjects": "all" keeps each as a subject (s1…); then cutout.keep { "keep": [...] } or { "erase": [...] } chooses who stays.'
          : r.kind === 'product' ? 'Product shot: image.cutout with model "' + r.suggestModel + '"; a box around the product gives a sharper edge.'
          : 'image.cutout with model "' + r.suggestModel + '".';
        return suggestInfo(r).then(function () { return wrap(r); });
      });
    }).then(null, function (e) { return fail(e.code === 'offline' || e.code === 'download' ? 'unsupported' : (e.code || 'invalid'), e.message || String(e) + (e.code === 'needs-download' ? ' Ask again with "download": true to let the person approve it.' : '')); });
  }
  /* detect's suggestion with what the first run costs: { model, downloadMB, cached } per option, and a usable pick now. */
  function suggestInfo(r) {
    var bgP = LE.bgRemove ? Promise.resolve(LE.bgRemove) : LE.lazy(HERE + 'le-bgremove.js').then(function () { return LE.bgRemove; });
    return bgP.then(function (bg) {
      if (!bg || !bg.model) return;
      return Promise.all((r.suggestModels || []).map(function (id) {
        var m = bg.model(id);
        if (!m) return null;
        return Promise.resolve(bg.isCached ? bg.isCached(id) : false).then(function (have) { return { model: id, downloadMB: Math.round((m.bytes || 0) / 1048576), cached: !!have }; }, function () { return { model: id, downloadMB: Math.round((m.bytes || 0) / 1048576), cached: false }; });
      })).then(function (list) {
        r.suggestions = list.filter(Boolean);
        var ready = r.suggestions.filter(function (s) { return s.cached || s.downloadMB <= 12; })[0];
        r.readyModel = ready ? ready.model : 'u2netp';
        var top = r.suggestions[0];
        if (top && !top.cached && top.downloadMB > 12) r.next += ' "' + top.model + '" is a ' + top.downloadMB + ' MB download the person must approve ("download": true); "' + r.readyModel + '" runs now.';
      });
    }).then(null, function () { /* sizes are a convenience */ });
  }
  function cutoutPreview(o) { syncP(); return cutKit().then(function (K) { return K.preview(o); }).then(function (r) { return wrap(r); }, function (e) { return fail(e.code || 'invalid', e.message); }); }

  /* A round sticker or badge: a disc (or a scalloped seal, a star burst) with centred words and an optional ring of words. */
  function sealPath(cx, cy, r, n, depth, spiky) {
    var d = '', steps = n * (spiky ? 2 : 8);
    for (var i = 0; i <= steps; i++) {
      var a = i / steps * Math.PI * 2 - Math.PI / 2, rr = spiky ? (i % 2 ? r * (1 - depth) : r) : r * (1 - depth * (0.5 - 0.5 * Math.cos(a * n)));
      d += (i ? ' L' : 'M') + f1(cx + rr * Math.cos(a)) + ' ' + f1(cy + rr * Math.sin(a));
    }
    return d + ' Z';
  }
  OPS['badge.add'] = function (W, op, path, B) {
    var pi = pageIndex(W, op.page, path + '/page'), g = badgeLayers(op, W.pages[pi], path);
    return OPS.add(W, { op: 'add', page: pi, layers: g.layers }, path, B).then(function (r) {
      OPS.group(W, { ids: r.added, groupId: g.id, name: g.name, page: pi }, path, B);
      return { added: r.added, group: g.id };
    });
  };
  /* The layers of a badge (page: { width, height, layers }) → { id, name, layers }; they are grouped as id. */
  function badgeLayers(op, page, path) {
    var size = num0(op.size, Math.round(page.width * 0.22));
    if (size < 24 || size > 4000) throw err('invalid', '"size" is the badge diameter in page units, 24 to 4000.', path + '/size');
    var b = boxOp(Object.assign({}, op, { w: size, h: size }), page, { x: page.width - size - page.width * 0.06, y: page.height - size - page.width * 0.06, w: size, h: size });
    var shape = op.shape || 'circle';
    if (['circle', 'seal', 'burst'].indexOf(shape) < 0) throw err('invalid', '"shape" is circle, seal or burst.', path + '/shape');
    var fill = needColor(op.fill, path + '/fill', '#FFE14D'), color = needColor(op.color, path + '/color', '#B5121B'), ring = needColor(op.ring, path + '/ring', color);
    var id = op.id || freshId(page, 'badge'), s = size, h2 = s / 2;
    var outer = shape === 'circle' ? '<circle cx="' + h2 + '" cy="' + h2 + '" r="' + f1(h2 * 0.98) + '" fill="' + fill + '"/>' : '<path d="' + sealPath(h2, h2, h2 * 0.98, shape === 'seal' ? 14 : 18, shape === 'seal' ? 0.07 : 0.18, shape === 'burst') + '" fill="' + fill + '"/>';
    var inner = op.ringWidth === 0 ? '' : '<circle cx="' + h2 + '" cy="' + h2 + '" r="' + f1(h2 * (op.words ? 0.62 : 0.84)) + '" fill="none" stroke="' + ring + '" stroke-width="' + f1(num0(op.ringWidth, s * 0.025)) + '"/>';
    var layers = [{ id: id + '-disc', type: 'svg', name: 'Badge', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" width="' + s + '" height="' + s + '">' + outer + inner + '</svg>', x: b.x, y: b.y, w: s, h: s }];
    var text = op.text != null ? String(op.text) : 'NEW';
    var lines = text.split('\n').length, ts = num0(op.textSize, s * (op.words ? 0.2 : 0.3) / Math.max(1, lines * 0.8));
    layers.push({ id: id + '-text', type: 'text', name: 'Badge text', text: text, font: op.font || 'Luckiest Guy', size: r2(ts), color: color, align: 'center', lineHeight: 0.9, x: b.x + s * 0.12, y: b.y + s / 2 - ts * lines * 0.5, w: s * 0.76, h: r2(ts * lines * 1.05) });
    if (op.words) layers.push({ id: id + '-ring', type: 'text', name: 'Badge ring', text: String(op.words), font: op.wordsFont || op.font || 'Archivo Black', size: r2(s * 0.085), color: color, align: 'center', uppercase: true, letterSpacing: 2, x: b.x + s * 0.09, y: b.y + s * 0.09, w: s * 0.82, h: s * 0.82, tfx: { ring: true } });
    var rot = op.rotation;
    if (rot != null) layers.forEach(function (l) { l.rotation = rot; });
    return { id: id, name: op.name || 'Badge', layers: layers };
  }

  /* A row of features: an icon over a short label each, spread evenly across a width (dividers optional). */
  OPS['features.add'] = function (W, op, path, B) {
    var pi = pageIndex(W, op.page, path + '/page'), g = featureLayers(op, W.pages[pi], path);
    return OPS.add(W, { op: 'add', page: pi, layers: g.layers }, path, B).then(function (r) {
      OPS.group(W, { ids: r.added, groupId: g.id, name: g.name, page: pi }, path, B);
      return { added: r.added, group: g.id };
    });
  };
  function featureLayers(op, page, path) {
    var items = op.items;
    if (!Array.isArray(items) || items.length < 1 || items.length > 8) throw err('invalid', '"items" is 1 to 8 features: [{ "icon": "lucide:leaf", "label": "Zero sugar" }, …]. catalog("icons", "<word>") finds icons.', path + '/items');
    var margin = page.width * 0.06, b = boxOp(op, page, { x: margin, y: page.height * 0.78, w: page.width - margin * 2, h: page.width * 0.14 });
    var color = needColor(op.color, path + '/color', '#17131F'), n = items.length, cell = b.w / n, ic = num0(op.iconSize, Math.min(cell * 0.38, b.h * 0.5)), ls = num0(op.labelSize, Math.max(12, ic * 0.32));
    var id = op.id || freshId(page, 'features'), layers = [];
    items.forEach(function (it, i) {
      if (!isObj(it) || typeof it.label !== 'string') throw err('invalid', 'Each item is { "icon": "lucide:…", "label": "…" }.', path + '/items/' + i);
      var cx = b.x + cell * (i + 0.5);
      if (it.icon) layers.push({ id: id + '-icon-' + (i + 1), type: 'icon', icon: it.icon, color: needColor(it.color || op.iconColor, path + '/items/' + i + '/color', color), strokeWidth: op.strokeWidth || 1.75, x: r2(cx - ic / 2), y: b.y, w: r2(ic), h: r2(ic) });
      layers.push({ id: id + '-label-' + (i + 1), type: 'text', text: it.label, font: op.font || 'Inter', weight: op.weight || 700, size: r2(ls), color: color, align: 'center', uppercase: op.uppercase !== false, letterSpacing: op.letterSpacing != null ? op.letterSpacing : 1, lineHeight: 1.1, x: r2(cx - cell * 0.46), y: r2(b.y + (it.icon ? ic + ls * 0.6 : 0)), w: r2(cell * 0.92) });
      if (op.dividers && i > 0) layers.push({ id: id + '-rule-' + i, type: 'shape', shape: 'rectangle', fill: needColor(op.dividers === true ? null : op.dividers, path + '/dividers', color), opacity: 0.35, x: r2(b.x + cell * i - 1), y: b.y, w: 2, h: r2(ic + ls * 2.6) });
    });
    return { id: id, name: op.name || 'Features', layers: layers };
  }

  /* Stack layers top to bottom against one side of the page (or a column), with a gap; text alignment follows the side. */
  OPS['layout.stack'] = function (W, op, path, B) {
    var ids = idsOf(op, path), hits = ids.map(function (r, i) { return findLayer(W, r, op.page, path + '/ids/' + i, B); }), pi = hits[0].page, page = W.pages[pi];
    if (hits.some(function (h) { return h.page !== pi; })) throw err('invalid', 'All layers must be on the same page.', path + '/ids');
    var side = op.align || op.side || 'left';
    if (['left', 'right', 'center'].indexOf(side) < 0) throw err('invalid', '"align" is left, right or center.', path + '/align');
    var margin = op.margin != null ? resolveNum(op.margin, page.width, 0, path + '/margin') : r2(page.width * 0.07);
    var gap = op.gap != null ? num0(op.gap, 0) : r2(page.width * 0.012);
    var total = hits.reduce(function (s, h) { return s + inkOf(page, h.layer).h; }, 0) + gap * (hits.length - 1);
    var y = op.y == null || op.y === 'top' ? margin : op.y === 'bottom' ? page.height - margin - total : op.y === 'center' || op.y === 'middle' ? (page.height - total) / 2 : resolveNum(op.y, page.height, total, path + '/y');
    var right = op.right != null ? resolveNum(op.right, page.width, 0, path + '/right') : page.width - margin, left = op.left != null ? resolveNum(op.left, page.width, 0, path + '/left') : margin;
    var chain = Promise.resolve();
    hits.forEach(function (h) {
      var bx = inkOf(page, h.layer), nx = side === 'left' ? left : side === 'right' ? right - bx.w : left + (right - left - bx.w) / 2, ny = y;
      y += bx.h + gap;
      chain = chain.then(function () {
        moveTree(W, pi, page, h.layer, nx - bx.x, ny - bx.y);
        if (h.layer.type === 'text' && h.layer.align !== side && op.textAlign !== false) { var hh = findLayer(W, h.layer.id, pi, path, B); return updateLayer(W, hh, { align: side }, path, B); }
      });
    });
    return chain.then(function () { syncGroups(page); return { stacked: ids.length, bottom: r2(y - gap) }; });
  };
  /* Pull layers inside a safe margin (layers wider than the safe box, like a full-bleed photo, are left alone). */
  OPS['layout.safe'] = function (W, op, path, B) {
    var pi = pageIndex(W, op.page, path + '/page'), page = W.pages[pi];
    var m = op.margin != null ? resolveNum(op.margin, page.width, 0, path + '/margin') : r2(page.width * 0.05);
    var list = op.ids || op.id ? idsOf(op, path).map(function (r, i) { return findLayer(W, r, pi, path + '/ids/' + i, B).layer; }) : layerList(page).filter(function (l) { return !l.groupId && !l.locked; });
    var moved = [];
    list.forEach(function (l) {
      var b = inkOf(page, l);
      if (b.w > page.width - 2 * m || b.h > page.height - 2 * m) return;
      var dx = b.x < m ? m - b.x : b.x + b.w > page.width - m ? page.width - m - b.x - b.w : 0;
      var dy = b.y < m ? m - b.y : b.y + b.h > page.height - m ? page.height - m - b.y - b.h : 0;
      if (dx || dy) { moveTree(W, pi, page, l, dx, dy); moved.push(l.id); }
    });
    syncGroups(page);
    return { moved: moved, margin: m };
  };

  /* ---------- poster recipes ---------- */
  var POSTERS = {
    'citrus-zero': {
      title: 'Bold stacked headline beside the hero (yellow, right-aligned headline, icon feature row, logo lockup)',
      inspired: 'a premium cola-style zero-sugar ad',
      slots: { hero: 'a person holding the can (cut-out or studio photo)', product: 'the product photo, cut out (a placeholder can is drawn when left out)', logo: 'the brand mark (a text lockup is used when left out)' },
      values: { brand: 'Lemon Zero', label: '', line1: 'REAL TASTE.', line2: 'ZERO', line3: 'COMPROMISE.', tag: 'Zero sugar. All the fizz.', features: [['lucide:leaf', 'Zero sugar'], ['lucide:zap', 'Bold taste'], ['lucide:snowflake', 'Ice cold'], ['lucide:sparkles', 'Real lemon']] },
      colors: { bg: '#FFD21F', ink: '#141414', accent: '#E3121B', can: '#141414', canBand: '#FFD21F' },
      build: function (v, c, P) {
        return [
          { op: 'page.resize', width: 1080, height: 1350, scaleContent: false },
          { op: 'page.background', background: { type: 'radial', colors: [shade(c.bg, 0.18), c.bg], cx: 0.3, cy: 0.45 } },
          { op: 'art.add', id: 'glow', kind: 'rings', colors: [c.bg, shade(c.bg, 0.06), shade(c.bg, 0.1)], count: 3, ox: 0.28, oy: 0.55, opacity: 0.6 },
          { op: 'add', layer: P.hero ? { id: 'hero', type: 'image', src: P.hero, fit: 'cover', x: -40, y: 170, w: 640, h: 1180 } : { id: 'hero', type: 'image', slot: true, name: 'Hero photo', x: -40, y: 170, w: 640, h: 1180 } },
          P.product ? { op: 'add', layer: { id: 'product', type: 'image', src: P.product, fit: 'contain', x: 600, y: 640, w: 220, h: 420, shadow: { color: 'rgba(0,0,0,.35)', blur: 40, x: 12, y: 24 } } }
            : { op: 'art.add', id: 'product', kind: 'can', colors: [c.can, c.canBand, c.can], label: v.brand.toUpperCase(), x: 330, y: 760, w: 210, h: 400, rotation: -8, shadow: { color: 'rgba(0,0,0,.35)', blur: 40, x: 12, y: 24 } },
          P.product && v.label ? { op: 'add', layers: [
            { id: 'product-band', type: 'shape', shape: 'rectangle', fill: c.can, x: 605, y: 776, w: 210, h: 146 },
            { id: 'product-stripe', type: 'shape', shape: 'rectangle', fill: c.accent, x: 605, y: 922, w: 210, h: 12 },
            { id: 'product-label', type: 'text', text: v.label, font: 'Anton', size: 54, color: c.canBand, align: 'center', lineHeight: 0.95, x: 605, y: 793, w: 210, h: 112 }
          ] } : null,
          { op: 'add', layers: [
            { id: 'line1', type: 'text', text: v.line1, font: 'Anton', size: 132, color: c.ink, align: 'right', lineHeight: 0.92, w: 520, x: 470, y: 150 },
            { id: 'line2', type: 'text', text: v.line2, font: 'Anton', size: 210, color: c.accent, align: 'right', lineHeight: 0.9, w: 520, x: 470, y: 290 },
            { id: 'line3', type: 'text', text: v.line3, font: 'Anton', size: 96, color: c.ink, align: 'right', lineHeight: 0.92, w: 520, x: 470, y: 500 },
            { id: 'tag', type: 'text', text: v.tag, font: 'Inter', weight: 600, size: 30, color: c.ink, align: 'right', w: 420, x: 570, y: 630 }
          ] },
          { op: 'text.fx', id: 'line1', stack: true },
          { op: 'text.fx', id: 'line3', stack: true },
          { op: 'text.fx', id: 'tag', highlight: { color: '#FFFFFF', shape: 'marker', tilt: -1.5, padding: 14, padY: 6 } },
          { op: 'layout.stack', ids: ['line1', 'line2', 'line3', 'tag'], align: 'right', margin: 72, y: 130, gap: -18 },
          { op: 'features.add', id: 'features', items: v.features.map(function (f) { return { icon: f[0], label: f[1] }; }), x: 640, y: 900, w: 380, h: 220, color: c.ink, iconSize: 64, labelSize: 20, font: 'Inter' },
          { op: 'layout.stack', ids: ['features'], align: 'right', margin: 60, y: P.product ? 1090 : 1030 },
          P.logo ? { op: 'add', layer: { id: 'logo', type: 'image', src: P.logo, fit: 'contain', x: 'right', y: 'bottom', w: 260, h: 110 } }
            : { op: 'add', layers: [
              { id: 'logo-bar', type: 'shape', shape: 'rounded-rectangle', fill: c.accent, radius: 999, x: 690, y: 1222, w: 330, h: 74 },
              { id: 'logo', type: 'text', text: v.brand.toUpperCase(), font: 'Archivo Black', size: 36, color: '#FFFFFF', align: 'center', letterSpacing: 3, x: 690, y: 1240, w: 330, h: 40 }
            ] }
        ];
      }
    },
    'fresh-ring': {
      title: 'Puffy 3D words arching in a ring around a person (FRESH / YOUR DAY)',
      inspired: 'a bright fresh-juice ad',
      slots: { hero: 'a person facing the camera, ideally on a plain background', product: 'the bottle or carton (a placeholder bottle is drawn when left out)' },
      values: { brand: 'Fresh Juice', top: 'FRESH', bottom: 'YOUR DAY', tag: '100% squeezed. Nothing added.' },
      colors: { bg: '#CFF5B8', bg2: '#7FD860', letters: '#3DBE3A', light: '#E9FFD9', depth: '#14632B', ink: '#0F3D1A', bottle: '#FF9A1F' },
      build: function (v, c, P) {
        return [
          { op: 'page.resize', width: 1080, height: 1350, scaleContent: false },
          { op: 'page.background', background: { type: 'radial', colors: ['#FFFFFF', c.bg, c.bg2], cx: 0.5, cy: 0.42 } },
          { op: 'art.add', id: 'halo', kind: 'rings', colors: [c.bg2, shade(c.bg2, -0.06), c.bg, '#F4FFEC'], count: 4, ox: 0.5, oy: 0.46, opacity: 0.55 },
          { op: 'add', layer: P.hero ? { id: 'hero', type: 'image', src: P.hero, fit: 'cover', x: 'center', y: 260, w: 720, h: 1090 } : { id: 'hero', type: 'image', slot: true, name: 'Hero photo', x: 'center', y: 260, w: 720, h: 1090 } },
          { op: 'add', layers: [
            { id: 'word-top', type: 'text', text: v.top, font: 'Luckiest Guy', size: 250, color: c.letters, align: 'center', x: 'center', y: 120, w: 980, h: 290 },
            { id: 'word-bottom', type: 'text', text: v.bottom, font: 'Luckiest Guy', size: 170, color: c.letters, align: 'center', x: 'center', y: 820, w: 980, h: 210 }
          ] },
          { op: 'text.fx', id: 'word-top', preset: ['puffy', 'arch'], accent: c.light, depth: c.depth, amount: 0.55 },
          { op: 'text.fx', id: 'word-bottom', preset: 'puffy', accent: c.light, depth: c.depth, warp: { kind: 'valley', amount: 0.45 } },
          P.product ? { op: 'add', layer: { id: 'product', type: 'image', src: P.product, fit: 'contain', x: 850, y: 1020, w: 150, h: 310, rotation: 6, shadow: { color: 'rgba(0,0,0,.3)', blur: 30, x: 8, y: 18 } } }
            : { op: 'art.add', id: 'product', kind: 'bottle', colors: [c.bottle, '#FFFFFF', c.ink, c.depth], label: 'FRESH', x: 850, y: 990, w: 150, h: 290, rotation: 8, shadow: { color: 'rgba(0,0,0,.3)', blur: 30, x: 8, y: 18 } },
          { op: 'add', layers: [
            { id: 'tag', type: 'text', text: v.tag, font: 'Fredoka', weight: 600, size: 34, color: '#FFFFFF', align: 'left', x: 84, y: 1240, w: 640, h: 50, background: { color: c.depth, radius: 999, padding: 22, padY: 10 } },
            { id: 'brand', type: 'text', text: v.brand.toUpperCase(), font: 'Archivo Black', size: 30, color: c.ink, align: 'left', letterSpacing: 4, x: 64, y: 1176, w: 500, h: 40 }
          ] }
        ];
      }
    },
    'loud-pop': {
      title: 'Psychedelic wavy stripes bursting from the can, curved retro words, stickers, wavy bottom band, SIP badge',
      inspired: 'a loud orange-soda ad',
      slots: { hero: 'a person, cut out (stands in front of the stripes, left of centre)', product: 'the can, cut out (beside the person; a placeholder can is drawn when left out)' },
      values: { brand: 'Orange Pop', left: 'LIVE LOUD', right: 'SMILE BRIGHT', badge: 'SIP\n& GO', tag: 'ORANGE POP' },
      colors: { bg: '#FF6A00', stripes: ['#B5121B', '#FFFFFF', '#FFE14D', '#29E3E0', '#FF8A1F', '#FFE14D'], ink: '#FFE14D', depth: '#8A0A10', band: '#C8101A', can: '#FF7A00' },
      build: function (v, c, P) {
        return [
          { op: 'page.resize', width: 1080, height: 1350, scaleContent: false },
          { op: 'page.background', background: c.bg },
          { op: 'art.add', id: 'stripes', kind: 'stripes', colors: c.stripes, count: 12, ox: 0.5, oy: 0.22, amplitude: 0.05, waves: 2.4, pinch: 0.08, x: 0, y: 0, w: 1080, h: 1350 },
          { op: 'add', layer: P.hero ? { id: 'hero', type: 'image', src: P.hero, fit: 'contain', x: 0, y: 440, w: 680, h: 1020 } : { id: 'hero', type: 'image', slot: true, name: 'Hero photo', x: 0, y: 440, w: 680, h: 1020 } },
          P.product ? { op: 'add', layer: { id: 'product', type: 'image', src: P.product, fit: 'contain', x: 700, y: 520, w: 280, h: 520, rotation: 10, shadow: { color: 'rgba(80,0,0,.4)', blur: 36, x: -10, y: 22 } } }
            : { op: 'art.add', id: 'product', kind: 'can', colors: [c.can, '#FFFFFF', c.band], label: v.tag, x: 730, y: 560, w: 220, h: 420, rotation: 10, shadow: { color: 'rgba(0,0,0,.3)', blur: 24, x: 0, y: 12 } },
          { op: 'add', layers: [
            { id: 'word-left', type: 'text', text: v.left, font: 'Luckiest Guy', size: 88, color: c.ink, align: 'center', x: 10, y: 320, w: 460, h: 110, rotation: -24 },
            { id: 'word-right', type: 'text', text: v.right, font: 'Luckiest Guy', size: 80, color: c.ink, align: 'center', x: 560, y: 360, w: 490, h: 100, rotation: 24 }
          ] },
          { op: 'text.fx', ids: ['word-left', 'word-right'], preset: 'retro', accent: c.depth, depth: c.depth },
          { op: 'text.fx', id: 'word-left', warp: { kind: 'arch', amount: 0.3 } },
          { op: 'text.fx', id: 'word-right', warp: { kind: 'arch', amount: 0.3 } },
          { op: 'art.add', id: 'band', kind: 'wave', colors: [c.band, '#FFFFFF'], outline: 10, waves: 5, amplitude: 0.05, x: 0, y: 1080, w: 1080, h: 270 },
          { op: 'reorder', id: 'band', to: { below: 'hero' } },
          { op: 'art.add', id: 'dots-a', kind: 'dots', colors: [c.ink], count: 4, size: 0.18, seed: 3, x: 560, y: 470, w: 140, h: 90 },
          { op: 'art.add', id: 'dots-b', kind: 'dots', colors: [c.band], count: 3, size: 0.2, seed: 11, x: 40, y: 560, w: 110, h: 80 },
          { op: 'add', layer: { id: 'sticker-cam', type: 'icon', icon: 'lucide:camera', color: c.ink, strokeWidth: 2.4, x: 600, y: 1150, w: 140, h: 140, rotation: -12 } },
          { op: 'badge.add', id: 'sip', text: v.badge, shape: 'circle', fill: c.band, color: c.ink, ring: c.ink, size: 220, x: 810, y: 1080, rotation: 10, font: 'Luckiest Guy' }
        ];
      }
    },
    'chill-echo': {
      title: 'Cool blue poster with a motion ghost echo of the subject and a two-tone headline (TASTE / THE CHILL)',
      inspired: 'a crisp lime-soda ad',
      slots: { hero: 'a person mid-motion, cut out or on a plain background', product: 'the can or bottle (a placeholder can is drawn when left out)' },
      values: { brand: 'Lime Chill', top: 'TASTE', bottom: 'THE CHILL', micro: ['ICE COLD', 'ZERO SUGAR', 'LIMITED DROP', 'LIME CHILL®'] },
      colors: { bg: '#0A5BD8', bg2: '#06307A', ink: '#FFFFFF', accent: '#C8FF3D', can: '#18A34A' },
      build: function (v, c, P) {
        var ops = [
          { op: 'page.resize', width: 1080, height: 1350, scaleContent: false },
          { op: 'page.background', background: { type: 'radial', colors: [shade(c.bg, 0.18), c.bg, c.bg2], cx: 0.5, cy: 0.45 } },
          { op: 'add', layers: [
            { id: 'word-top', type: 'text', text: v.top, font: 'Anton', size: 270, color: c.ink, align: 'center', letterSpacing: 8, x: 'center', y: 90, w: 940, h: 330 },
            { id: 'word-bottom', type: 'text', text: v.bottom, font: 'Anton', size: 190, color: c.accent, align: 'center', letterSpacing: 4, x: 'center', y: 1040, w: 980, h: 220, shadow: { color: 'rgba(0,20,80,.45)', blur: 30, x: 0, y: 12 } }
          ] },
          { op: 'text.fx', id: 'word-top', preset: 'ghost', depth: 'rgba(255,255,255,.55)' },
          { op: 'add', layer: P.hero ? { id: 'hero', type: 'image', src: P.hero, fit: 'contain', x: 'center', y: 260, w: 700, h: 920 } : { id: 'hero', type: 'image', slot: true, name: 'Hero photo', x: 'center', y: 260, w: 700, h: 920 } }
        ];
        if (P.hero) ops.push({ op: 'layer.echo', id: 'hero', count: 3, dx: -70, dy: 0, opacity: 0.4, blur: 10 });
        ops.push({ op: 'reorder', id: 'word-bottom', to: 'front' });
        ops.push(
          P.product ? { op: 'add', layer: { id: 'product', type: 'image', src: P.product, fit: 'contain', x: 800, y: 600, w: 220, h: 420 } }
            : { op: 'art.add', id: 'product', kind: 'can', colors: [c.can, '#FFFFFF', c.bg2], label: v.brand.toUpperCase(), x: 820, y: 620, w: 180, h: 340, rotation: 12, shadow: { color: 'rgba(0,0,0,.35)', blur: 40, x: -10, y: 20 } },
          { op: 'add', layers: v.micro.map(function (t, i) {
            return { id: 'micro-' + (i + 1), type: 'text', text: t, font: 'Inter', weight: 700, size: 22, color: c.ink, letterSpacing: 3, align: i % 2 ? 'right' : 'left', x: i % 2 ? 694 : 54, y: i < 2 ? 54 : 1268, w: 332, h: 28 };
          }) }
        );
        return ops;
      }
    }
  };
  /* A colour made lighter (k > 0) or darker (k < 0). */
  function shade(hex, k) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return hex;
    var n = parseInt(m[1], 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); });
    return '#' + ch.map(function (v) { return ('0' + Math.max(0, Math.min(255, v)).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function posterInfo(id) {
    var p = POSTERS[id];
    return { id: id, title: p.title, inspiredBy: p.inspired, slots: p.slots, values: p.values, colors: p.colors, example: { op: 'poster.make', recipe: id, values: { brand: p.values.brand }, photos: { hero: 'data:image/png;base64,…' } } };
  }
  /* poster.make: replaces the current page's layers with a recipe, filled with values, colours and photos. Every step is an
     ordinary operation in this batch (one undo step); "expand": true answers with the operations instead, to edit and send. */
  OPS['poster.make'] = function (W, op, path, B) {
    var R = posterOps(op, path), id = R.recipe, ops = R.ops;
    if (op.expand) return { recipe: id, ops: ops };
    var pi = pageIndex(W, op.page, path + '/page');
    W.active = pi;
    W.pages[pi].layers = [];
    W.replacedPages[pi] = 1;
    W.structural = true;
    var chain = Promise.resolve();
    ops.forEach(function (o, i) {
      chain = chain.then(function () {
        var fn = OPS[OP_ALIASES[o.op] || o.op];
        return fn(W, Object.assign({ page: pi }, o), path + '/recipe/' + i, B);
      });
    });
    return chain.then(function () { return { recipe: id, page: pi, layers: layerList(W.pages[pi]).map(function (l) { return l.id; }) }; });
  };
  /* A recipe's operations, filled with the op's values, colours and photos → { recipe, ops }. */
  function posterOps(op, path) {
    var id = op.recipe || op.id;
    if (!POSTERS[id]) throw err('invalid', 'No poster recipe ' + quote(id) + '.' + (meant(id, Object.keys(POSTERS)) || '') + ' Recipes: ' + Object.keys(POSTERS).join(', ') + ' (catalog("posters")).', path + '/recipe');
    var R = POSTERS[id];
    if (op.values != null && !isObj(op.values)) throw err('invalid', '"values" is an object such as { "brand": "Lemon Zero" }.', path + '/values');
    if (op.colors != null && !isObj(op.colors)) throw err('invalid', '"colors" is an object such as { "bg": "#FFD21F" }. Keys: ' + Object.keys(R.colors).join(', ') + '.', path + '/colors');
    if (op.photos != null && !isObj(op.photos)) throw err('invalid', '"photos" is an object of slot → image src: ' + Object.keys(R.slots).join(', ') + '.', path + '/photos');
    var v = Object.assign({}, R.values, op.values || {}), c = Object.assign({}, R.colors), P = op.photos || {};
    Object.keys(v).forEach(function (k) { if (!own(R.values, k)) throw err('invalid', 'Unknown value ' + quote(k) + '. Values: ' + Object.keys(R.values).join(', ') + '.', path + '/values/' + k); });
    Object.keys(op.colors || {}).forEach(function (k) {
      if (!own(R.colors, k)) throw err('invalid', 'Unknown colour ' + quote(k) + '. Colours: ' + Object.keys(R.colors).join(', ') + '.', path + '/colors/' + k);
      c[k] = Array.isArray(R.colors[k]) ? colorsOf(op.colors[k], path + '/colors/' + k) : needColor(op.colors[k], path + '/colors/' + k);
    });
    Object.keys(P).forEach(function (k) { if (!own(R.slots, k)) throw err('invalid', 'Unknown photo slot ' + quote(k) + '. Slots: ' + Object.keys(R.slots).join(', ') + '.', path + '/photos/' + k); });
    return { recipe: id, ops: R.build(v, c, P).filter(Boolean) };
  }
  /* The pure halves of the poster operations, for LE.link's file operations (the command line, MCP, the live link). */
  LE.posterKit = { textFxCheck: textFxCheck, textFxSet: textFxSet, artLayer: artLayer, echoLayers: echoLayers, badgeLayers: badgeLayers, featureLayers: featureLayers, posterOps: posterOps, resolveNum: resolveNum, needColor: needColor, ART_HELP: ART_HELP, presets: Object.keys(TEXT_PRESETS), recipes: Object.keys(POSTERS) };
  var catalogPosters = catalog;
  catalog = function (kind, q, o) {
    if (/^posters?$/i.test(String(kind || ''))) return Promise.resolve({ ok: true, kind: 'posters', items: Object.keys(POSTERS).filter(function (k) { return q == null || q === '' || k === q || (POSTERS[k].title + ' ' + POSTERS[k].inspired).toLowerCase().indexOf(String(q).toLowerCase()) >= 0; }).map(posterInfo) });
    if (/^(art|text-?presets?|text\.fx)$/i.test(String(kind || ''))) return Promise.resolve({ ok: true, kind: String(kind).toLowerCase(), art: ART_HELP, textPresets: Object.keys(TEXT_PRESETS) });
    return catalogPosters(kind, q, o);
  };
  var helpPosters = help;
  help = function () {
    var r = helpPosters();
    try {
      r.methods['catalog("posters")'] = 'Poster recipes (soda and juice ad looks) with their values, colours and photo slots; catalog("art") lists generated art and text presets.';
      r.layers.text = 'text (\\n breaks lines), font (catalog fonts), weight 100–900, italic, size, color, fill (gradient), align left|center|right, lineHeight, letterSpacing, uppercase, underline, strike, stroke { width, color }, background (highlight: { color, shape: line|block|marker, radius, padding, padY, soft, opacity, tilt }), curve (-100…100 bends the line on an arc), tfx { warp { kind: flag|wave|arch|valley|bulge|rise, amount -1…1, waves, phase }, stack, ring, skew, rough { amount, size, seed }, repeat { sep, rows, gap, offset, shift }, echo { count, dx, dy, color, outline, fade } } (they stack), fit: "shrink" (needs a fixed h). Leave h out to measure it.';
      r.operations['text.fx'] = { example: { op: 'text.fx', id: 'title', preset: ['puffy', 'arch'], accent: '#E9FFD9', depth: '#14632B' }, fields: 'id or ids. Merges into the text\'s effects (other effects stay): preset (one or a list: ' + Object.keys(TEXT_PRESETS).join(', ') + '; accent and depth colour them, amount for arch/wave), highlight (colour or { color, shape: line|block|marker, padding, padY, radius, soft, opacity, tilt }), curve, warp, stack, ring, skew, rough, repeat, echo (null or false removes one), and stroke, shadow, color, font, size, align …' };
      r.operations['layer.echo'] = { example: { op: 'layer.echo', id: 'hero', count: 3, dx: -70, dy: 0, opacity: 0.4, blur: 10 }, fields: 'Ghost / motion echo: count (1–8) copies under the layer, each dx, dy page units further, fading (fade: false keeps one opacity); images are blurred (blur px, 0 for sharp). Copies are "<id>-echo-<n>".' };
      r.operations['text.behind'] = { example: { op: 'text.behind', text: ['title'], photo: 'hero' }, fields: 'Puts a copy of the photo above the text and cuts the subject out of it (on this device, after the batch; the answer\'s followUp says how it went). photo left out: the photo under the text. mask: a data: URI subject mask skips the cut-out (headless / CLI). The photo must already hold an image.' };
      r.operations['art.add'] = { example: { op: 'art.add', kind: 'stripes', colors: ['#B5121B', '#FFFFFF', '#FFE14D', '#29E3E0'], ox: 0.5, oy: 0.3 }, fields: 'Generated vector art as an svg layer. kind: ' + Object.keys(ART_HELP).map(function (k) { return k + ' (' + ART_HELP[k] + ')'; }).join('; ') + '. x, y, w, h, id, opacity, rotation, shadow, at optional; backgrounds go to the back.' };
      r.operations['badge.add'] = { example: { op: 'badge.add', text: 'SIP\n& GO', words: 'ICE COLD • ICE COLD •', shape: 'seal', fill: '#C8101A', color: '#FFE14D', size: 220, x: 'right', y: 'bottom', rotation: 10 }, fields: 'A sticker: a disc (shape circle, seal or burst) with centred text and an optional ring of words; grouped as id. fill, color, ring, ringWidth, font, textSize.' };
      r.operations['features.add'] = { example: { op: 'features.add', items: [{ icon: 'lucide:leaf', label: 'Zero sugar' }, { icon: 'lucide:zap', label: 'Bold taste' }], x: 60, y: 1100, w: 960, dividers: true }, fields: 'An icon feature row (1–8 items), evenly spread over w; color, iconColor, iconSize, labelSize, font, uppercase. Grouped as id.' };
      r.operations['layout.stack'] = { example: { op: 'layout.stack', ids: ['line1', 'line2', 'line3'], align: 'right', margin: 72, y: 110, gap: 12 }, fields: 'Stacks layers top to bottom against the left, right or centre of the page (or between left and right), with a gap; y: number, %, top, center or bottom. Text alignment follows (textAlign: false keeps it).' };
      r.operations['layout.safe'] = { example: { op: 'layout.safe', margin: 54 }, fields: 'Pulls layers (ids, or all) inside a safe margin; full-bleed layers stay.' };
      r.operations['poster.make'] = { example: { op: 'poster.make', recipe: 'citrus-zero', values: { brand: 'Lemon Zero' }, photos: { hero: 'data:image/png;base64,…' } }, fields: 'A whole ad poster from a recipe (catalog("posters")): ' + Object.keys(POSTERS).join(', ') + '. values, colors, photos (slots) optional; replaces the current page\'s layers in one undo step. expand: true answers with the operations to edit instead.' };
    } catch (e) { /* help keeps its own shape */ }
    return r;
  };

  window.LEAgent = {
    version: VERSION, protocol: PROTOCOL, headless: HEADLESS, codes: Object.keys(CODES),
    help: help, begin: begin, end: end, state: state, apply: apply, applyExternal: applyExternal,
    find: function (q) { return Promise.resolve(findApi(q)); }, catalog: catalog, check: check, export: exportImage,
    analyze: analyze, cutoutPreview: cutoutPreview, cutoutSubjects: cutoutSubjects, detect: detectImage, cutoutInspect: function (o) { return cutoutKitQuery('inspect', o); }, cutoutCompare: function (o) { return cutoutKitQuery('compare', o); }, bulk: bulk, file: fileRef, notes: notes, resolveNote: resolveNote, on: on, result: result, load: load, save: save, toLink: toLink, command: command,
    undo: agentUndo, revert: agentUndo,
    /* Every operation name apply() takes (aliases not included). */
    get ops() { return Object.keys(OPS).sort(); },
    configure: function (o) { o = o || {}; if (typeof o.resolve === 'function') A.config.resolve = o.resolve; if (o.speed) person.setSpeed(o.speed); return { ok: true }; },
    get paused() { return A.paused; },
    get rev() { return A.rev; },
    _person: person,
    _internal: {
      A: A, register: function (ui) { A.ui = ui; }, feed: feed, feedEntry: function (id) { var e = feedEntry(id); return e ? publicFeedEntry(e) : null; }, entryThumb: function (id, url) { var e = feedEntry(id); if (e) e.thumb = url; },
      thumbOf: function (id) { var e = feedEntry(id); return e ? e.thumb : null; }, session: sessionInfo, notesList: function () { return project() ? notesList() : []; },
      describeOps: describeOps, decodeOps: decodeOps, opsFromHash: opsFromHash, initial: INITIAL, sync: sync, settle: settleKnown, find: find, markReady: markReady, isHeadless: HEADLESS,
      committing: function () { return A.committing; }, diffPages: diffPages, summarize: summarize, colorWord: colorWord
    }
  };

  /* Studio hooks: ready, person edits (debounced), notes and headless setup. */
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  function hook(name, fn) { (H[name] = H[name] || []).push(fn); }
  var syncSoon = (function () { var t; return function soon() { clearTimeout(t); t = setTimeout(function () { if (A.ui && A.ui.animating && A.ui.animating()) { soon(); return; } if (!A.committing) sync(); }, 350); }; })();
  hook('init', function (c) {
    if (HEADLESS) { c.S.noSave = true; document.documentElement.setAttribute('data-le-headless', ''); }
  });
  hook('ready', function () { settleKnown(); markReady(); });
  hook('change', function () { if (!A.committing && (A.mode || A.session || A.queue.length)) syncSoon(); });
  hook('page', function () { if (!A.committing && (A.mode || A.session || A.queue.length)) syncSoon(); });
  (P._cmds = P._cmds || {}).agentMode = function (c) { c.closePop(); if (A.ui && A.ui.openPanel) A.ui.openPanel(); };
})();

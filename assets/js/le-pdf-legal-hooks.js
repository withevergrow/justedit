/* JustEdit PDF Studio: Legal pack hooks (small; loads with the inspector or with Protect, before any redaction runs).
   1. The redaction log recorder (LE.legalLog): where redactions are applied it writes one entry per box (page, area,
      method, verified), never the removed text. Two places apply redactions:
        - Protect, "Redact and verify" (LE.pdfSecurity.redact, which removes what is under the boxes and re-reads the file);
        - the Redact tool in Edit, burned in when the PDF is saved (the save report lists the pages it rebuilt).
      Reasons and notes typed in the Redaction log panel live in LOG.meta, keyed by the box id, before or after applying.
   2. The inspector's Legal category: one card per Legal tool (their panels load le-pdf-legal-studio.js on demand). */
(function (global) {
  'use strict';
  var LE = global.LE, PS = global.PS, d = document;
  if (!LE || !PS || !PS.S || LE.legalLog) return;
  var S = PS.S;
  var REASONS_KEY = 'le-legal-reasons';
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var DEFAULT_REASONS = [
    { code: 'AC', label: 'Attorney-client privilege' }, { code: 'WP', label: 'Attorney work product' }, { code: 'PII', label: 'Personal information' },
    { code: 'CONF', label: 'Confidential' }, { code: 'TS', label: 'Trade secret' }, { code: 'PHI', label: 'Health information' },
    { code: 'FIN', label: 'Financial account' }, { code: 'NR', label: 'Not relevant' }
  ];
  function cleanReasons(list) {
    if (!Array.isArray(list)) return null;
    var seen = {}, out = [];
    list.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var code = String(r.code || '').replace(/[^\w.\-]/g, '').slice(0, 12), label = String(r.label || '').slice(0, 60).trim();
      if (!code || !label || seen[code.toUpperCase()] || code === '__proto__' || code === 'constructor' || code === 'prototype') return;
      seen[code.toUpperCase()] = 1;
      out.push({ code: code, label: label });
    });
    return out.length ? out.slice(0, 40) : null;
  }
  var KIND_REASON = { email: 'PII', phone: 'PII', dob: 'PII', ssn: 'PII', aadhaar: 'PII', pan: 'PII', passport: 'PII', id: 'PII', ip: 'PII', url: 'PII', name: 'PII', term: '', card: 'FIN', iban: 'FIN', bank: 'FIN', aba: 'FIN', account: 'FIN' };

  var LOG = LE.legalLog = {
    entries: [],             /* applied redactions: { id, page, area, size, source, kind, method, verified, at } */
    meta: Object.create(null), /* id → { reason, note } typed by the person */
    header: { document: '', preparedBy: '', date: '' },
    reasons: cleanReasons(lsGet(REASONS_KEY, null)) || DEFAULT_REASONS.slice(),
    listeners: [],
    on: function (fn) { LOG.listeners.push(fn); return function () { LOG.listeners = LOG.listeners.filter(function (f) { return f !== fn; }); }; },
    setMeta: function (id, patch) {
      id = String(id);
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') return;
      var m = LOG.meta[id] || (LOG.meta[id] = { reason: '', note: '' });
      if (patch && patch.reason != null) m.reason = String(patch.reason).slice(0, 12);
      if (patch && patch.note != null) m.note = String(patch.note).slice(0, 500);
    },
    setReasons: function (list) { var c = cleanReasons(list); if (c) { LOG.reasons = c; lsSet(REASONS_KEY, c); } return LOG.reasons; },
    resetReasons: function () { LOG.reasons = DEFAULT_REASONS.slice(); try { localStorage.removeItem(REASONS_KEY); } catch (e) {} return LOG.reasons; },
    defaults: DEFAULT_REASONS,
    /* Boxes on the pages now (Protect boxes and Edit redactions), applied or not. */
    pending: pending,
    /* Applied entries and boxes still waiting, merged with their reasons and notes, in page order. */
    list: list,
    /* The log as plain data for LE.pdfLegal.log.csv / .pdf. */
    snapshot: function (opts) {
      opts = opts || {};
      var rows = list().filter(function (e) { return opts.all || e.status === 'applied'; });
      return { header: Object.assign({}, LOG.header, { document: LOG.header.document || S.name || '' }), reasons: LOG.reasons.slice(), entries: rows };
    },
    clear: function () { LOG.entries = []; notify(); },
    record: record
  };
  function notify() { LOG.listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function sizeOf(ref) { try { return PS.refSize ? PS.refSize(ref) : null; } catch (e) { return null; } }
  function isRedLayer(l) { return l && l.visible !== false && (l.redact || l.type === 'redaction' || /^Redaction/.test(l.name || '')); }
  function pending() {
    var out = [], marks = (PS.security && PS.security.marks) || {};
    S.pages.forEach(function (r, i) {
      var size = sizeOf(r);
      (marks[r.uid] || []).forEach(function (m) {
        out.push({ id: m.id, page: i + 1, area: { x: m.x, y: m.y, w: m.w, h: m.h }, size: size, source: m.source === 'find' ? 'Found by Find sensitive data' : 'Box drawn in Protect', kind: m.kind || '', tool: 'protect' });
      });
      ((r.scene && r.scene.layers) || []).forEach(function (l) {
        if (isRedLayer(l)) out.push({ id: l.id, page: i + 1, area: { x: l.x, y: l.y, w: l.w, h: l.h }, size: size, source: 'Redact tool in Edit', kind: '', tool: 'edit' });
      });
    });
    return out;
  }
  function withMeta(e) {
    var m = LOG.meta[e.id];
    if (!m && e.kind && KIND_REASON[e.kind]) { LOG.setMeta(e.id, { reason: KIND_REASON[e.kind] }); m = LOG.meta[e.id]; }
    return Object.assign({}, e, { reason: m ? m.reason : '', note: m ? m.note : '' });
  }
  function list() {
    var done = {}, out = LOG.entries.map(function (e) { done[e.id] = 1; return withMeta(Object.assign({ status: 'applied' }, e)); });
    pending().forEach(function (e) { if (!done[e.id]) out.push(withMeta(Object.assign({ status: 'pending', method: '', verified: null }, e))); });
    out.sort(function (a, b) { return a.page - b.page || a.area.y - b.area.y || a.area.x - b.area.x; });
    return out;
  }
  function record(list) {
    list.forEach(function (e) {
      LOG.entries = LOG.entries.filter(function (x) { return x.id !== e.id; });
      LOG.entries.push(e);
    });
    if (!LOG.header.document) LOG.header.document = S.name || '';
    notify();
  }
  function near(a, b) { return Math.abs(a - b) < 0.01; }

  /* ---------- 1a. Protect: "Redact and verify" ---------- */
  function hookSecurity() {
    var API = LE.pdfSecurity;
    if (!API || API.__legalLog || typeof API.redact !== 'function') return;
    var orig = API.redact;
    API.redact = function (input, marks) {
      var snap = [], when = new Date().toISOString();
      try {
        var sec = (PS.security && PS.security.marks) || {};
        (marks || []).forEach(function (m) {
          var p = m && (m.page != null ? m.page : m.pageIndex);
          if (p == null) return;
          var ref = S.pages[p], own = ref ? (sec[ref.uid] || []) : [];
          (m.rects && m.rects.length ? m.rects : [m]).forEach(function (r, j) {
            var w = r.w != null ? r.w : r.width, h = r.h != null ? r.h : r.height;
            var hit = own.filter(function (k) { return near(k.x, r.x) && near(k.y, r.y) && near(k.w, w) && near(k.h, h); })[0];
            snap.push({ id: hit ? hit.id : 'p' + p + '-' + j + '-' + when, page: p + 1, area: { x: +r.x, y: +r.y, w: +w, h: +h }, size: ref ? sizeOf(ref) : null,
              source: hit ? (hit.source === 'find' ? 'Found by Find sensitive data' : 'Box drawn in Protect') : 'Redaction box', kind: hit && hit.kind || '', tool: 'protect' });
          });
        });
      } catch (e) { snap = []; }
      return orig.apply(this, arguments).then(function (out) {
        try {
          if (out && out.length && out.report && snap.length) {
            var modes = out.report.pageModes || {}, ok = out.report.verify ? !!out.report.verify.ok : null;
            record(snap.map(function (e) {
              return Object.assign(e, { at: when, verified: ok, method: modes[e.page - 1] === 'searchable' ? 'Letters under the box deleted; other text kept' : 'Page rebuilt as an image with the box burned in' });
            }));
          }
        } catch (e2) {}
        return out;
      });
    };
    API.__legalLog = true;
  }
  /* ---------- 1b. Edit: the Redact tool, burned in when the PDF is saved ---------- */
  var prevSaved = PS.onSaved;
  PS.onSaved = function (x) {
    if (prevSaved) { try { prevSaved.apply(this, arguments); } catch (e) {} }
    try {
      var rep = x && x.report, pages = rep && rep.redactedPages;
      if (!pages || !pages.length) return;
      var when = new Date().toISOString(), add = [];
      pages.forEach(function (i) {
        var ref = S.pages[i];
        if (!ref) return;
        ((ref.scene && ref.scene.layers) || []).forEach(function (l) {
          if (isRedLayer(l)) add.push({ id: l.id, page: i + 1, area: { x: l.x, y: l.y, w: l.w, h: l.h }, size: sizeOf(ref), source: 'Redact tool in Edit', kind: '', tool: 'edit', at: when, verified: null, method: 'Page rebuilt as an image when saved' });
        });
      });
      if (add.length) record(add);
    } catch (e) {}
  };

  /* ---------- 2. Inspector cards (category "Legal") ---------- */
  var CARDS = [
    { id: 'legal-bates', title: 'Bates numbering', desc: 'Number one or many PDFs, with a production index.', icon: 'hash', panel: 'bates', k: 'bates production numbering stamp index csv legal discovery' },
    { id: 'legal-exhibits', title: 'Exhibits and bundle', desc: 'Exhibit stamps, slip-sheets and an indexed bundle.', icon: 'stamp', panel: 'exhibits', k: 'exhibit sticker slip sheet tab bundle index table of contents bookmarks plaintiff defendant' },
    { id: 'legal-redactlog', title: 'Redaction log', desc: 'Page, area and reason for every redaction, as CSV or PDF.', icon: 'redact', panel: 'redactlog', k: 'privilege log redaction log reasons attorney client work product pii' },
    { id: 'legal-pdfa', title: 'PDF/A check', desc: 'What blocks PDF/A-2b, and fix what can be fixed.', icon: 'checklist', panel: 'pdfa', k: 'pdf/a pdfa archive court e-filing efiling xmp output intent fonts embed' },
    { id: 'legal-compare', title: 'Compare versions', desc: 'Every changed word between two versions.', icon: 'compare', panel: 'compare', k: 'compare diff redline markup versions changes contract' }
  ];
  function addCards() {
    if (!PS.inspector || !PS.inspector.add || addCards.done) return;
    addCards.done = true;
    CARDS.forEach(function (c) {
      PS.inspector.add({ id: c.id, cat: 'legal', title: c.title, desc: c.desc, icon: c.icon, k: c.k, panel: true, noDoc: true, panelId: c.panel, run: function () { PS.openPanel(c.panel); } });
    });
  }
  LOG.cards = CARDS;

  hookSecurity();
  addCards();
  global.addEventListener('le-load', function (e) {
    var id = e.detail && e.detail.id, st = e.detail && e.detail.state;
    if (st !== 'loaded') return;
    if (id === 'security') hookSecurity();
    if (id === 'inspector') addCards();
  });
})(window);

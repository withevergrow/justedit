/* JustEdit PDF Studio: the form builder (roadmap item 24). The Forms panel gains two tabs, Fill and Build.
   Build: draw fields on any PDF (text, paragraph, number boxes, date, tick box, choice, dropdown, list, signature, and
   Reset / Print buttons with no script), let the studio suggest fields from lines, boxes, table cells and "Label:" text,
   set each field's properties and the tab order, then make the PDF fillable: real AcroForm fields written by
   LE.pdfForms (le-pdf-forms.js) into the document, which the Fill tab and every PDF viewer can fill.
   Teachers: answer lines, multiple-choice bubbles, and fillable worksheet templates (le-pdf-worksheets.js).
   Data: import and export answers as FDF, XFDF or CSV; fill many copies from a spreadsheet through Bulk's mail-merge.

   Where the design lives: on each page reference as plain data (ref.pfb = { fields: [...] }), so undo, redo, page
   moves and the autosaved session carry it. A page without ref.pfb shows the fields its PDF already has. Before any
   save or export (PS.beforeBuild) and when leaving Build, the designs are written into their PDFs and the pages point
   at the new copy (one undo step). Loaded on demand (le-pdf-studio-lazy.js, module "forms"). */
(function (global) {
  'use strict';
  var PS = global.PS, LE = global.LE, d = document;
  if (!PS || !PS.panels || !PS.panels.forms || PS.formBuilder) return;
  var S = PS.S, F = LE.pdfForms, ui = PS.ui, esc = PS.esc, el = PS.el, $ = PS.$, $$ = PS.$$, icon = PS.icon;
  if (!F) return;

  /* ---------- icons ---------- */
  var STROKE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var IC = {
    text: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 10v4M6 10h2M6 14h2"/>',
    para: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
    comb: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7.5 8v8M12 8v8M16.5 8v8"/>',
    date: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    checkbox: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
    radio: '<circle cx="7" cy="12" r="3.2"/><circle cx="17" cy="12" r="3.2"/><circle cx="17" cy="12" r="1.2" fill="currentColor"/>',
    dropdown: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="m14 11 2 2 2-2"/>',
    list: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    signature: '<path d="M3 17c3 0 4-8 6-8s0 7 2 7 3-4 4-4 1 3 3 3h3"/><path d="M3 21h18"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    wand: '<path d="m4 20 10-10M14 4v2M14 14v2M9 9H7M21 9h-2M17.5 5.5l-1.4 1.4M17.5 12.5l-1.4-1.4"/>',
    lines: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bubbles: '<circle cx="6" cy="7" r="2"/><circle cx="12" cy="7" r="2"/><circle cx="18" cy="7" r="2" fill="currentColor"/><circle cx="6" cy="17" r="2" fill="currentColor"/><circle cx="12" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
    sheet: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h4M8 16h6"/><circle cx="15.5" cy="12" r="1.2"/>',
    grip: '<circle cx="9" cy="6" r="1.2" fill="currentColor"/><circle cx="15" cy="6" r="1.2" fill="currentColor"/><circle cx="9" cy="12" r="1.2" fill="currentColor"/><circle cx="15" cy="12" r="1.2" fill="currentColor"/><circle cx="9" cy="18" r="1.2" fill="currentColor"/><circle cx="15" cy="18" r="1.2" fill="currentColor"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    data: '<path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    hash: '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>'
  };
  function ic(n) { return STROKE + (IC[n] || IC.text) + '</svg>'; }

  /* The kinds a person can draw. type is the field type; the rest are presets. */
  var KINDS = {
    text: { type: 'text', label: 'Text', w: 170, h: 20, help: 'pdf.forms.add.text' },
    para: { type: 'text', label: 'Paragraph', w: 240, h: 64, multiline: true, help: 'pdf.forms.add.para' },
    comb: { type: 'text', label: 'Number boxes', w: 132, h: 22, comb: true, maxLength: 6, align: 'center', help: 'pdf.forms.add.comb' },
    date: { type: 'date', label: 'Date', w: 104, h: 20, help: 'pdf.forms.add.date' },
    checkbox: { type: 'checkbox', label: 'Tick box', w: 14, h: 14, square: true, help: 'pdf.forms.add.checkbox' },
    radio: { type: 'radio', label: 'Choice', w: 110, h: 16, help: 'pdf.forms.add.radio' },
    dropdown: { type: 'dropdown', label: 'Dropdown', w: 150, h: 20, help: 'pdf.forms.add.dropdown' },
    signature: { type: 'signature', label: 'Signature', w: 190, h: 42, help: 'pdf.forms.add.signature' },
    list: { type: 'list', label: 'List box', w: 150, h: 64, help: 'pdf.forms.add.list' },
    reset: { type: 'button', label: 'Clear button', w: 92, h: 24, action: 'reset', help: 'pdf.forms.add.reset' },
    print: { type: 'button', label: 'Print button', w: 92, h: 24, action: 'print', help: 'pdf.forms.add.print' },
    lines: { tool: true, label: 'Answer lines', help: 'pdf.forms.teach.lines' },
    mcq: { tool: true, label: 'Choice bubbles', help: 'pdf.forms.teach.mcq' }
  };
  var MAIN = ['text', 'para', 'date', 'checkbox', 'radio', 'dropdown', 'signature', 'comb'];
  var MORE = ['list', 'reset', 'print'];
  var TYPE_ICON = { text: 'text', date: 'date', checkbox: 'checkbox', radio: 'radio', dropdown: 'dropdown', list: 'list', signature: 'signature', button: 'reset' };
  var TYPE_LABEL = { text: 'Text', date: 'Date', checkbox: 'Tick box', radio: 'Choice', dropdown: 'Dropdown', list: 'List box', signature: 'Signature', button: 'Button' };
  function kindIcon(f) {
    if (f.type === 'text') return f.comb ? 'comb' : f.multiline ? 'para' : 'text';
    if (f.type === 'button') return f.action === 'print' ? 'print' : 'reset';
    return TYPE_ICON[f.type] || 'text';
  }
  function kindLabel(f) {
    if (f.type === 'text') return f.comb ? 'Number boxes' : f.multiline ? 'Paragraph' : 'Text';
    if (f.type === 'button') return f.action === 'print' ? 'Print button' : 'Clear button';
    return TYPE_LABEL[f.type] || 'Field';
  }

  /* ---------- state ---------- */
  var B = {
    mode: 'fill',          /* the Forms panel's tab */
    on: false,             /* Build is drawing on the pages */
    arm: null,             /* a KINDS id waiting for a box */
    sel: null,             /* { uid, id } */
    sugg: [],              /* suggestions: { id, uid, type, rect, name, source, multiline } */
    read: {},              /* docId -> Promise<{ fields, skipped }> (fields the PDF already has) */
    got: {},               /* docId -> resolved read */
    order: lsGet('le-pdf-forms-order', true),
    style: lsGet('le-pdf-forms-style', 'fill'),
    busy: false,
    mcq: { count: 10, choices: 4, mode: 'grid', text: '' },
    linesGap: 24
  };
  function lsGet(k, d0) { try { var v = localStorage.getItem(k); return v == null ? d0 : JSON.parse(v); } catch (e) { return d0; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function refByUid(u) { return PS.refByUid(u); }
  function usedDocs() { var o = {}; S.pages.forEach(function (r) { if (r.docId && S.docs[r.docId]) o[r.docId] = 1; }); return Object.keys(o); }
  function docRefs(docId) { return S.pages.filter(function (r) { return r.docId === docId; }); }

  /* ---------- reading what a PDF already has ---------- */
  function readDoc(docId) {
    if (B.read[docId]) return B.read[docId];
    var doc = S.docs[docId];
    if (!doc || doc.encrypted) { B.got[docId] = { fields: [], skipped: [] }; return (B.read[docId] = Promise.resolve(B.got[docId])); }
    B.read[docId] = F.readFields(doc.bytes()).then(function (r) { B.got[docId] = r; return r; }, function () { B.got[docId] = { fields: [], skipped: [] }; return B.got[docId]; });
    return B.read[docId];
  }
  function readAll() { return Promise.all(usedDocs().map(readDoc)); }
  /* The fields shown on a page: its own design, or what its PDF has on that page. */
  function pageFields(ref) {
    if (!ref || !ref.docId) return [];
    if (ref.pfb && Array.isArray(ref.pfb.fields)) return ref.pfb.fields;
    var g = B.got[ref.docId];
    return g ? g.fields.filter(function (f) { return f.page === ref.pageIndex; }) : [];
  }
  /* The first page reference shows each PDF page; a duplicate of a page shares its fields. */
  function primary(ref) {
    for (var i = 0; i < S.pages.length; i++) { var r = S.pages[i]; if (r.docId === ref.docId && r.pageIndex === ref.pageIndex) return r; }
    return ref;
  }
  function namesInDoc(docId, exceptId) {
    var t = {};
    var seen = {};
    docRefs(docId).forEach(function (r) {
      var p = primary(r);
      if (seen[p.uid]) return;
      seen[p.uid] = 1;
      pageFields(p).forEach(function (f) { if (f.id !== exceptId) t[f.name.toLowerCase()] = 1; });
    });
    (B.got[docId] && B.got[docId].skipped || []).forEach(function (n) { t[String(n).toLowerCase()] = 1; });
    return t;
  }
  function findField(sel) {
    if (!sel) return null;
    var ref = refByUid(sel.uid);
    if (!ref) return null;
    var list = pageFields(ref);
    for (var i = 0; i < list.length; i++) if (list[i].id === sel.id) return { ref: ref, f: list[i], i: i };
    return null;
  }
  function allInOrder() {
    var out = [], seen = {};
    S.pages.forEach(function (r, pi) {
      if (!r.docId) return;
      var p = primary(r);
      if (p !== r || seen[r.uid]) return;
      seen[r.uid] = 1;
      pageFields(r).forEach(function (f) { out.push({ ref: r, f: f, pageNo: pi + 1 }); });
    });
    return out;
  }

  /* ---------- edits (one undo step each) ---------- */
  function keep(f, page) {
    var s = F.sanitize(Object.assign({}, f, { page: page }));
    return s;
  }
  /* edit([{ ref, fn(list) }], label): copies each page's list, lets fn change it, stores it on the page in one step. */
  function edit(changes, label) {
    var next = changes.map(function (c) {
      var list = clone(pageFields(c.ref));
      c.fn(list);
      return { ref: c.ref, list: list.map(function (f) { return keep(f, c.ref.pageIndex); }) };
    });
    PS.commitPages(function () { next.forEach(function (n) { n.ref.pfb = { v: 1, fields: n.list }; }); }, label || 'Form fields');
    changed();
  }
  function editOne(ref, label, fn) { edit([{ ref: ref, fn: fn }], label); }
  function changed() {
    PS.refreshOverlays();
    renderPanel();
    renderBar();
  }
  var renderTimer = 0;
  function renderPanel() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(function () { if (S.panel === 'forms' && PS.panels.forms.pane) PS.panels.forms.render(); }, 0);
  }

  /* ---------- making the PDFs fillable ---------- */
  function pending() { return S.pages.some(function (r) { return r.docId && r.pfb; }); }
  var applying = null;
  function applyAll(label) {
    if (applying) return applying;
    if (!pending()) return Promise.resolve(false);
    applying = (async function () {
      var ids = usedDocs().filter(function (id) { return docRefs(id).some(function (r) { return r.pfb; }); });
      var swaps = [];
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i], doc = S.docs[id];
        if (doc.encrypted) { say('This PDF is locked with a password. Unlock it first (Bulk, then Password-protect or unlock).', 5000); continue; }
        var pagesIdx = [], list = [];
        docRefs(id).forEach(function (r) {
          if (!r.pfb || pagesIdx.indexOf(r.pageIndex) >= 0) return;
          pagesIdx.push(r.pageIndex);
          list = list.concat(r.pfb.fields.map(function (f) { return Object.assign({}, f, { page: r.pageIndex }); }));
        });
        var bytes = await F.writeFields(doc.bytes(), list, { pages: pagesIdx });
        var nd = await LE.pdf.open(bytes, { name: doc.name });
        var fields = await nd.formFields();
        swaps.push({ old: id, doc: nd, fields: fields, warnings: (bytes.report && bytes.report.warnings) || [] });
      }
      if (!swaps.length) return false;
      swaps.forEach(function (s) {
        S.docs[s.doc.id] = s.doc;
        S.docNames[s.doc.id] = S.docNames[s.old] || s.doc.name;
        var names = {};
        s.fields.forEach(function (f) { f.docId = s.doc.id; f.key = s.doc.id + '|' + f.name; names[f.name] = 1; });
        S.fields = S.fields.concat(s.fields.filter(function (f) { return f.type !== 'button' && f.name; }));
        if (S.formValues[s.old]) {
          var fv = {};
          Object.keys(S.formValues[s.old]).forEach(function (k) { if (names[k]) fv[k] = S.formValues[s.old][k]; });
          S.formValues[s.doc.id] = fv;
        }
        delete B.read[s.old]; delete B.got[s.old];
        readDoc(s.doc.id);
      });
      PS.commitPages(function () {
        swaps.forEach(function (s) { S.pages.forEach(function (r) { if (r.docId === s.old) { r.docId = s.doc.id; delete r.pfb; } }); });
      }, label || 'Make fillable');
      if (B.sel) { var r0 = refByUid(B.sel.uid); if (!r0 || !findField(B.sel)) B.sel = null; }
      if (PS.onFields) PS.onFields();
      PS.refreshOverlays();
      var warn = [].concat.apply([], swaps.map(function (s) { return s.warnings; }));
      if (warn.length && PS.showReport) PS.showReport({ warnings: warn });
      return true;
    })();
    var done = function () { applying = null; };
    applying.then(done, done);
    return applying;
  }
  var prevBefore = PS.beforeBuild;
  PS.beforeBuild = function (opts) {
    var p = prevBefore && !prevBefore.__leStub ? Promise.resolve(prevBefore(opts)) : Promise.resolve();
    return p.then(function () { return applyAll('Make fillable'); });
  };

  /* ---------- Build on / off ---------- */
  async function enter() {
    if (!S.pages.length) { say('Open a PDF first.'); return; }
    B.mode = 'build';
    if (B.on) { renderPanel(); return; }
    await readAll();
    B.on = true;
    d.body.classList.add('pfb-on');
    if (S.tool !== 'select') PS.setTool('select');
    Object.keys(PS.scenes || {}).forEach(function (k) { try { PS.scenes[k].select([]); } catch (e) {} });
    PS.refreshOverlays();
    renderPanel();
    renderBar();
  }
  async function exit(toFill) {
    disarm();
    B.sel = null; B.sugg = [];
    B.on = false;
    d.body.classList.remove('pfb-on');
    renderBar();
    PS.refreshOverlays();
    try { await applyAll('Make fillable'); } catch (e) { console.error(e); say('The fields could not be written: ' + (e && e.message ? e.message : e), 5000); }
    if (toFill !== false) { B.mode = 'fill'; renderPanel(); }
  }
  function arm(kind) {
    if (!B.on) { enter().then(function () { arm(kind); }); return; }
    B.arm = B.arm === kind ? null : kind;
    d.body.classList.toggle('pfb-arming', !!B.arm);
    d.body.setAttribute('data-pfb-arm', B.arm || '');
    $$('[data-pfb-kind]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-pfb-kind') === B.arm)); });
    if (B.arm) say(KINDS[B.arm].tool ? 'Drag across the page where the ' + KINDS[B.arm].label.toLowerCase() + ' go.' : 'Drag a box on the page, or tap to place a ' + KINDS[B.arm].label.toLowerCase() + '.', 3200);
    if (B.arm && PS.isPhone() && S.panel === 'forms') PS.setSheet('closed');
    renderBar();
  }
  function disarm() { if (B.arm) { B.arm = null; d.body.classList.remove('pfb-arming'); d.body.setAttribute('data-pfb-arm', ''); $$('[data-pfb-kind]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); } }

  /* ---------- geometry: page display space <-> PDF page viewport space ---------- */
  function base(ref) { return PS.geom.baseSize(ref); }
  function toBase(pt, ref) {
    var b = base(ref), rot = ((ref.rotation || 0) % 360 + 360) % 360;
    if (rot === 90) return { x: pt.y, y: b.h - pt.x };
    if (rot === 180) return { x: b.w - pt.x, y: b.h - pt.y };
    if (rot === 270) return { x: b.w - pt.y, y: pt.x };
    return { x: pt.x, y: pt.y };
  }
  function clampRect(r, ref) {
    var b = base(ref);
    var w = Math.min(Math.max(4, r.w), b.w), h = Math.min(Math.max(4, r.h), b.h);
    return { x: Math.round(PS.clamp(r.x, 0, b.w - w) * 10) / 10, y: Math.round(PS.clamp(r.y, 0, b.h - h) * 10) / 10, w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10 };
  }

  /* ---------- the page overlay ---------- */
  function boxStyle(rect, ref) { return PS.geom.pct(PS.geom.rotateBox(rect, ref, base(ref)), PS.refSize(ref)); }
  function numbering() { var m = {}, n = 0; allInOrder().forEach(function (x) { m[x.ref.uid + '|' + x.f.id] = ++n; }); return m; }
  PS.overlays.formsBuild = function (slot, ref) {
    if (!B.on || !ref.docId) { if (slot.childNodes.length) slot.innerHTML = ''; slot._k = ''; return; }
    var p = primary(ref), fields = pageFields(p), nums = B.order ? numbering() : {};
    var sugg = B.sugg.filter(function (s) { return s.uid === ref.uid; });
    var key = JSON.stringify([ref.rotation, fields, sugg, B.sel, B.order, nums && Object.keys(nums).length, p === ref]) + JSON.stringify(nums);
    if (slot._k === key) return;
    slot._k = key;
    var html = '';
    if (p !== ref) html += '<p class="pfb-dup">' + esc('A copy of page ' + (S.pages.indexOf(p) + 1) + ': its fields are edited there.') + '</p>';
    fields.forEach(function (f) {
      var on = B.sel && B.sel.uid === p.uid && B.sel.id === f.id && p === ref;
      var inner = '';
      if (f.type === 'radio') f.options.forEach(function (op) { var q = op.rel || { x: 0, y: 0, w: 1, h: 1 }; inner += '<i class="pfb-opt' + (f.value === op.value ? ' is-on' : '') + '" style="left:' + q.x * 100 + '%;top:' + q.y * 100 + '%;width:' + q.w * 100 + '%;height:' + q.h * 100 + '%"></i>'; });
      if (f.type === 'text' && f.comb && f.maxLength) inner += '<i class="pfb-comb" style="--n:' + f.maxLength + '"></i>';
      if (f.type === 'button') inner += '<span class="pfb-cap">' + esc(f.label) + '</span>';
      var n = nums[p.uid + '|' + f.id];
      html += '<div class="pfb-box t-' + f.type + (on ? ' is-sel' : '') + (f.required ? ' is-req' : '') + '" data-fid="' + esc(f.id) + '" data-uid="' + esc(p.uid) + '" tabindex="' + (p === ref ? 0 : -1) + '" role="button" aria-pressed="' + on + '" aria-label="' + esc(kindLabel(f) + ' field: ' + f.name + (n ? ', tab stop ' + n : '')) + '" style="' + boxStyle(f.rect, ref) + '">' + inner +
        '<span class="pfb-tag">' + ic(kindIcon(f)) + '<span>' + esc(f.name) + '</span></span>' +
        (B.order && n ? '<span class="pfb-n" aria-hidden="true">' + n + '</span>' : '') +
        (on ? '<b class="pfb-h" data-h="nw"></b><b class="pfb-h" data-h="ne"></b><b class="pfb-h" data-h="sw"></b><b class="pfb-h" data-h="se"></b>' : '') + '</div>';
    });
    sugg.forEach(function (s) {
      html += '<div class="pfb-sug" data-sid="' + esc(s.id) + '" style="' + boxStyle(s.rect, ref) + '"><span class="pfb-sug-t">' + ic(s.type === 'checkbox' ? 'checkbox' : s.type === 'date' ? 'date' : s.type === 'signature' ? 'signature' : s.multiline ? 'para' : 'text') + '<span>' + esc(s.name || TYPE_LABEL[s.type]) + '</span></span>' +
        '<span class="pfb-sug-acts"><button type="button" class="pfb-sug-ok" data-sug="ok" aria-label="' + esc('Add the suggested field ' + (s.name || TYPE_LABEL[s.type])) + '" title="Add this field">' + ic('check') + '</button>' +
        '<button type="button" class="pfb-sug-no" data-sug="no" aria-label="' + esc('Dismiss the suggestion ' + (s.name || TYPE_LABEL[s.type])) + '" title="Dismiss">' + ic('close') + '</button></span></div>';
    });
    slot.innerHTML = html;
  };

  /* Pointer: draw a new field, move or resize one, pick suggestions. Captured at the window so the page's own
     annotation layer and touch scrolling never see these presses. */
  var drag = null;
  function pageOf(t) { return t && t.closest && t.closest('.pv-page'); }
  function onDown(e) {
    if (!B.on || e.button > 0) return;
    var t = e.target;
    if (!t.closest || !t.closest('.pv-ov-formsBuild')) return;
    if (t.closest('.pfb-sug')) return;   /* its buttons are clicks */
    var p = pageOf(t);
    if (!p) return;
    var ref = refByUid(p.getAttribute('data-uid'));
    if (!ref) return;
    e.preventDefault(); e.stopPropagation();
    if (!ref.docId) { say('This page is not part of a PDF. Add fields to pages from a PDF, or start from a worksheet.', 4200); return; }
    var pt = toBase(PS.pagePoint(p, e), ref);
    var box = t.closest('.pfb-box'), h = t.closest('.pfb-h');
    if (box && !B.arm) {
      var u = box.getAttribute('data-uid'), id = box.getAttribute('data-fid');
      var pr = refByUid(u);
      if (pr !== ref) { say('This page is a copy. Its fields are edited on page ' + (S.pages.indexOf(pr) + 1) + '.'); return; }
      select({ uid: u, id: id }, true);
      var hit = findField(B.sel);
      if (!hit) return;
      drag = { kind: h ? 'resize' : 'move', h: h ? h.getAttribute('data-h') : null, ref: ref, p: p, start: pt, rect: clone(hit.f.rect), id: id, el: box, moved: false, pid: e.pointerId };
    } else if (B.arm) {
      drag = { kind: 'draw', ref: ref, p: p, start: pt, cur: pt, ghost: null, pid: e.pointerId };
    } else {
      if (B.sel) { B.sel = null; changed(); }
      return;
    }
    try { p.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function rectFrom(a, b2) { return { x: Math.min(a.x, b2.x), y: Math.min(a.y, b2.y), w: Math.abs(a.x - b2.x), h: Math.abs(a.y - b2.y) }; }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    e.preventDefault(); e.stopPropagation();
    var pt = toBase(PS.pagePoint(drag.p, e), drag.ref);
    var dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    if (drag.kind === 'draw') {
      drag.cur = pt;
      if (!drag.ghost) { drag.ghost = el('div', 'pfb-ghost'); drag.p.querySelector('.pv-ov-formsBuild').appendChild(drag.ghost); }
      drag.ghost.setAttribute('style', boxStyle(rectFrom(drag.start, pt), drag.ref));
      return;
    }
    var r = clone(drag.rect);
    if (drag.kind === 'move') { r.x += dx; r.y += dy; }
    else {
      /* handles are named in display space; convert the change to base space by mapping both corners */
      var hn = drag.h, rot = ((drag.ref.rotation || 0) % 360 + 360) % 360;
      var map = { 0: hn, 90: { nw: 'sw', ne: 'nw', se: 'ne', sw: 'se' }[hn], 180: { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' }[hn], 270: { nw: 'ne', ne: 'se', se: 'sw', sw: 'nw' }[hn] };
      var hb = map[rot] || hn;
      if (hb.indexOf('w') >= 0) { r.x += dx; r.w -= dx; } else r.w += dx;
      if (hb.indexOf('n') >= 0) { r.y += dy; r.h -= dy; } else r.h += dy;
      if (r.w < 6) { if (hb.indexOf('w') >= 0) r.x -= 6 - r.w; r.w = 6; }
      if (r.h < 6) { if (hb.indexOf('n') >= 0) r.y -= 6 - r.h; r.h = 6; }
    }
    drag.next = clampRect(r, drag.ref);
    drag.el.setAttribute('style', boxStyle(drag.next, drag.ref));
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    e.preventDefault(); e.stopPropagation();
    var g = drag; drag = null;
    try { g.p.releasePointerCapture(e.pointerId); } catch (err) {}
    if (g.ghost && g.ghost.parentNode) g.ghost.parentNode.removeChild(g.ghost);
    if (g.kind === 'draw') {
      var r = g.moved ? rectFrom(g.start, g.cur) : null;
      var kind = B.arm;
      if (!kind) return;
      if (KINDS[kind].tool) { if (!r || r.w < 30 || r.h < 16) { say('Drag across the area where they should go.'); return; } toolRegion(kind, g.ref, clampRect(r, g.ref)); }
      else addField(kind, g.ref, r, g.start);
      if (!e.shiftKey) disarm();
      renderBar();
      return;
    }
    if (g.next && g.moved) {
      var id = g.id;
      editOne(g.ref, g.kind === 'move' ? 'Move field' : 'Resize field', function (list) {
        list.forEach(function (f) {
          if (f.id !== id) return;
          f.rect = g.next;
          if (f.type === 'radio' && f.layout !== 'free') F.layoutRadio(f);
        });
      });
    } else PS.refreshOverlays();
  }
  d.addEventListener('pointerdown', onDown, true);
  global.addEventListener('pointermove', onMove, true);
  global.addEventListener('pointerup', onUp, true);
  global.addEventListener('pointercancel', onUp, true);
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sug]');
    if (!b || !B.on) return;
    e.preventDefault(); e.stopPropagation();
    var s = b.closest('.pfb-sug'), id = s && s.getAttribute('data-sid');
    if (b.getAttribute('data-sug') === 'ok') acceptSugg([id]); else { B.sugg = B.sugg.filter(function (x) { return x.id !== id; }); changed(); }
  }, true);

  /* Keyboard on a selected field: arrows nudge (Shift: 10 pt), Delete removes, Ctrl+D duplicates, Escape lets go. */
  global.addEventListener('keydown', function (e) {
    if (!B.on) return;
    var t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (e.key === 'Escape' && (B.arm || B.sel)) { e.stopPropagation(); if (B.arm) disarm(); else { B.sel = null; changed(); } renderBar(); return; }
    var hit = findField(B.sel);
    if (!hit) return;
    var onBox = t && t.closest && (t.closest('.pfb-box') || t === d.body || t.closest('.pfb-bar'));
    if (!onBox) return;
    var step = e.shiftKey ? 10 : 1, dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step; else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
    if (dx || dy) {
      e.preventDefault(); e.stopPropagation();
      var b0 = toBase({ x: 0, y: 0 }, hit.ref), b1 = toBase({ x: dx, y: dy }, hit.ref);
      var id = hit.f.id;
      editOne(hit.ref, 'Move field', function (list) { list.forEach(function (f) { if (f.id === id) { f.rect = clampRect({ x: f.rect.x + b1.x - b0.x, y: f.rect.y + b1.y - b0.y, w: f.rect.w, h: f.rect.h }, hit.ref); } }); });
      focusBox();
    } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); removeSel(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); e.stopPropagation(); duplicateSel(); }
  }, true);
  function focusBox() {
    setTimeout(function () {
      if (!B.sel) return;
      var n = d.querySelector('.pfb-box[data-uid="' + B.sel.uid + '"][data-fid="' + B.sel.id + '"]');
      if (n && d.activeElement !== n) n.focus({ preventScroll: true });
    }, 40);
  }
  d.addEventListener('focusin', function (e) {
    var box = e.target.closest && e.target.closest('.pfb-box');
    if (!box || !B.on) return;
    var s = { uid: box.getAttribute('data-uid'), id: box.getAttribute('data-fid') };
    if (!B.sel || B.sel.uid !== s.uid || B.sel.id !== s.id) select(s, false);
  });

  function select(s, fromPage) {
    B.sel = s;
    PS.refreshOverlays();
    renderPanel();
    if (fromPage && PS.isPhone() && S.panel !== 'forms') renderBar();
    focusBox();
  }

  /* ---------- adding fields ---------- */
  function today(fmt) {
    var dt = new Date(), dd = ('0' + dt.getDate()).slice(-2), mm = ('0' + (dt.getMonth() + 1)).slice(-2), yy = dt.getFullYear();
    return { 'DD/MM/YYYY': dd + '/' + mm + '/' + yy, 'MM/DD/YYYY': mm + '/' + dd + '/' + yy, 'YYYY-MM-DD': yy + '-' + mm + '-' + dd, 'DD.MM.YYYY': dd + '.' + mm + '.' + yy }[fmt] || dd + '/' + mm + '/' + yy;
  }
  function defaultDateFormat() { try { return /^en-US|^en-PH|^es-US/.test(navigator.language || '') ? 'MM/DD/YYYY' : 'DD/MM/YYYY'; } catch (e) { return 'DD/MM/YYYY'; } }
  var textCache = {};
  function pageText(ref) {
    var k = ref.docId + ':' + ref.pageIndex;
    if (!textCache[k]) textCache[k] = S.docs[ref.docId].text(ref.pageIndex).then(function (t) { return t.items || []; }, function () { return []; });
    return textCache[k];
  }
  function makeField(kind, ref, r, at, name) {
    var K = KINDS[kind], b = base(ref);
    var rect = r && r.w > 5 && r.h > 5 ? r : { x: at.x - (K.square ? K.w / 2 : 4), y: at.y - K.h / 2, w: K.w, h: K.h };
    if (K.square) { var s = Math.max(10, Math.min(rect.w, rect.h, 28)); rect = { x: rect.x, y: rect.y, w: s, h: s }; }
    rect = clampRect(rect, ref);
    var f = { id: 'f' + Math.random().toString(36).slice(2, 9), type: K.type, page: ref.pageIndex, rect: rect, style: B.style, name: name || K.label };
    if (K.multiline) f.multiline = true;
    if (K.comb) { f.comb = true; f.maxLength = K.maxLength; f.align = 'center'; }
    if (K.type === 'date') f.format = defaultDateFormat();
    if (K.type === 'radio') { f.options = ['A', 'B', 'C']; f.layout = rect.h > rect.w * 1.4 ? 'column' : 'row'; }
    if (K.type === 'dropdown' || K.type === 'list') f.options = ['Option 1', 'Option 2', 'Option 3'];
    if (K.type === 'button') { f.action = K.action; f.label = K.action === 'print' ? 'Print' : 'Clear form'; }
    void b;
    return F.sanitize(f);
  }
  function addField(kind, ref, r, at) {
    var f = makeField(kind, ref, r, at);
    pageText(ref).then(function (items) {
      var guess = F.nameNear(items, f.rect);
      var taken = namesInDoc(ref.docId);
      f.name = F.uniqueName(guess || KINDS[kind].label, taken);
      if (!r && guess && kind === 'text' && F.guessType(guess) === 'date') { f = F.sanitize(Object.assign({}, f, { type: 'date', format: defaultDateFormat() })); }
      editOne(ref, 'Add ' + KINDS[kind].label.toLowerCase(), function (list) { list.push(f); });
      B.sel = { uid: ref.uid, id: f.id };
      changed();
      focusBox();
    });
  }
  function removeSel() {
    var hit = findField(B.sel);
    if (!hit) return;
    var id = hit.f.id;
    B.sel = null;
    editOne(hit.ref, 'Delete field', function (list) { for (var i = list.length - 1; i >= 0; i--) if (list[i].id === id) list.splice(i, 1); });
    say('Field deleted. Undo brings it back.');
  }
  function duplicateSel() {
    var hit = findField(B.sel);
    if (!hit) return;
    var c = clone(hit.f);
    c.id = 'f' + Math.random().toString(36).slice(2, 9);
    c.name = F.uniqueName(hit.f.name, namesInDoc(hit.ref.docId));
    c.rect = clampRect({ x: c.rect.x, y: c.rect.y + c.rect.h + 8, w: c.rect.w, h: c.rect.h }, hit.ref);
    editOne(hit.ref, 'Duplicate field', function (list) { list.splice(hit.i + 1, 0, c); });
    B.sel = { uid: hit.ref.uid, id: c.id };
    changed();
  }

  /* ---------- suggestions ---------- */
  async function detect(scope) {
    if (B.busy) return;
    await enter();
    var refs = scope === 'all' ? S.pages.filter(function (r) { return r.docId && primary(r) === r; }) : [S.pages[S.current]].filter(function (r) { return r && r.docId; });
    if (!refs.length) { say('This page is not part of a PDF.'); return; }
    B.busy = true; renderPanel();
    var found = [], pr = refs.length > 3 && PS.progress ? PS.progress('Finding fields', false) : null;
    try {
      for (var i = 0; i < refs.length; i++) {
        var ref = refs[i], doc = S.docs[ref.docId];
        if (!doc || !doc._pdfjs) continue;
        if (pr) pr.set(i, refs.length, 'Page ' + (i + 1) + ' of ' + refs.length);
        var list = await F.detect(doc._pdfjs, ref.pageIndex, { existing: pageFields(ref).map(function (f) { return f.rect; }) });
        list.forEach(function (s) { s.uid = ref.uid; s.id = ref.uid + '-' + s.id; });
        found = found.concat(list);
      }
    } catch (e) { console.error(e); say('The pages could not be read for fields.'); }
    finally { if (pr) pr.end(); B.busy = false; }
    var keepOld = B.sugg.filter(function (s) { return !refs.some(function (r) { return r.uid === s.uid; }); });
    B.sugg = keepOld.concat(found);
    changed();
    say(found.length ? plural(found.length, 'suggested field') + '. Tick the ones you want, or add them all.' : 'No blanks, boxes or labelled gaps were found. Draw fields where you need them.', 4200);
    if (found.length) { var first = S.pages.findIndex(function (r) { return r.uid === found[0].uid; }); if (first >= 0 && first !== S.current) PS.goTo(first); }
    return found.length;
  }
  function acceptSugg(ids) {
    var by = {};
    B.sugg.forEach(function (s) { if (ids.indexOf(s.id) >= 0) (by[s.uid] = by[s.uid] || []).push(s); });
    var uids = Object.keys(by);
    if (!uids.length) return;
    var taken = {};
    var changes = uids.map(function (u) {
      var ref = refByUid(u);
      if (!taken[ref.docId]) taken[ref.docId] = namesInDoc(ref.docId);
      return { ref: ref, fn: function (list) {
        by[u].forEach(function (s) {
          var f = { id: 'f' + Math.random().toString(36).slice(2, 9), type: s.type, page: ref.pageIndex, rect: s.rect, style: s.source === 'cell' || s.source === 'box' ? 'clear' : B.style, multiline: !!s.multiline };
          if (s.type === 'date') f.format = defaultDateFormat();
          f.name = F.uniqueName(s.name || TYPE_LABEL[s.type], taken[ref.docId]);
          list.push(F.sanitize(f));
        });
        list.sort(function (a, b) { return Math.abs(a.rect.y - b.rect.y) > 6 ? a.rect.y - b.rect.y : a.rect.x - b.rect.x; });
      } };
    });
    B.sugg = B.sugg.filter(function (s) { return ids.indexOf(s.id) < 0; });
    edit(changes, ids.length === 1 ? 'Add suggested field' : 'Add suggested fields');
    if (ids.length > 1) say(plural(ids.length, 'field') + ' added. Check their names in the list.');
  }

  /* ---------- teacher tools on a region ---------- */
  function sceneFor(ref) { var sc = PS.mountScene && PS.mountScene(ref.uid); return sc; }
  function displayRect(r, ref) { return PS.geom.rotateBox(r, ref, base(ref)); }
  function addDecor(ref, layers) {
    if (((ref.rotation || 0) % 360) !== 0) return false;
    var sc = sceneFor(ref);
    if (!sc) return false;
    layers.forEach(function (l) { sc.add(l); });
    return true;
  }
  function line(x, y, w) { return { type: 'shape', name: 'Answer line', shape: 'rect', x: x, y: y - 0.4, w: w, h: 0.8, fill: { type: 'solid', color: '#8C93A3' }, stroke: null }; }
  function label(text, x, y, w, size, weight) { return { type: 'text', name: 'Label', text: text, x: x, y: y, w: w, h: Math.round(size * 1.35), size: size, font: 'Inter', weight: weight || 500, color: '#2B3040', lineHeight: 1.2 }; }
  function toolRegion(kind, ref, r) {
    if (kind === 'lines') return answerLines(ref, r);
    if (kind === 'mcq') return bubbles(ref, r);
  }
  function answerLines(ref, r) {
    var gap = Math.max(16, B.linesGap), n = Math.max(1, Math.floor((r.h + 2) / gap));
    var taken = namesInDoc(ref.docId), fields = [], decor = [];
    for (var i = 0; i < n; i++) {
      var y = r.y + (i + 1) * gap;
      if (y > r.y + r.h + 2) break;
      fields.push(F.sanitize({ id: 'f' + Math.random().toString(36).slice(2, 9), type: 'text', page: ref.pageIndex, rect: { x: r.x, y: y - Math.min(18, gap - 4), w: r.w, h: Math.min(18, gap - 4) }, style: 'clear', name: F.uniqueName('Answer', taken) }));
      var dr = displayRect({ x: r.x, y: y, w: r.w, h: 0 }, ref);
      decor.push(line(dr.x, dr.y, dr.w));
    }
    var drew = addDecor(ref, decor);
    editOne(ref, 'Answer lines', function (list) { fields.forEach(function (f) { list.push(f); }); });
    say(plural(fields.length, 'answer line') + ' added' + (drew ? '.' : ' (the lines themselves are drawn only on upright pages).'));
  }
  function parseMcq(text) {
    var qs = [], cur = null;
    String(text || '').split(/\r?\n/).forEach(function (ln) {
      var s = ln.trim();
      if (!s) return;
      var opt = /^([A-Ha-h])[).:\]]\s*(.+)$/.exec(s);
      if (opt && cur) { cur.options.push({ letter: opt[1].toUpperCase(), text: opt[2] }); return; }
      cur = { q: s.replace(/^\d+[).:]\s*/, ''), options: [] };
      qs.push(cur);
    });
    return qs.filter(function (q) { return q.q; });
  }
  function bubbles(ref, r) {
    var M = B.mcq, taken = namesInDoc(ref.docId), fields = [], decor = [];
    var letters = 'ABCDEFGH'.slice(0, Math.max(2, Math.min(8, M.choices))).split('');
    if (M.mode === 'questions' && parseMcq(M.text).length) {
      var qs = parseMcq(M.text), y = r.y, sz = 10.5;
      qs.forEach(function (q, qi) {
        var opts = q.options.length ? q.options : letters.map(function (l) { return { letter: l, text: '' }; });
        if (y + 16 + opts.length * 16 > r.y + r.h + 40) return;
        var qd = displayRect({ x: r.x, y: y, w: r.w, h: 16 }, ref);
        decor.push(label((qi + 1) + '. ' + q.q, qd.x, qd.y, qd.w, sz, 650));
        y += 18;
        var rect = { x: r.x + 14, y: y, w: 12, h: opts.length * 16 - 4 };
        var rel = opts.map(function (o, i) { return { value: o.letter, rel: { x: 0, y: (i * 16) / rect.h, w: 1, h: 12 / rect.h } }; });
        fields.push(F.sanitize({ id: 'f' + Math.random().toString(36).slice(2, 9), type: 'radio', page: ref.pageIndex, rect: rect, layout: 'free', options: rel, style: 'fill', name: F.uniqueName('Question ' + (qi + 1), taken) }));
        opts.forEach(function (o, i) { var od = displayRect({ x: r.x + 32, y: y + i * 16 - 1, w: r.w - 32, h: 14 }, ref); decor.push(label(o.letter + (o.text ? '   ' + o.text : ''), od.x, od.y, od.w, sz - 0.5, 400)); });
        y += opts.length * 16 + 10;
      });
    } else {
      var n = Math.max(1, M.count), rowH = Math.max(16, Math.min(26, r.h / (n + 1))), size = Math.min(14, rowH * 0.62);
      var cols = Math.max(1, Math.ceil((n * rowH + rowH) / Math.max(rowH * 2, r.h)));
      var per = Math.ceil(n / cols), colW = r.w / cols;
      for (var c = 0; c < cols; c++) {
        var hx = r.x + c * colW + 28;
        letters.forEach(function (l, li) { var hd = displayRect({ x: hx + li * (size + 10) - 2, y: r.y, w: size + 6, h: rowH }, ref); decor.push(label(l, hd.x, hd.y + rowH * 0.15, hd.w, Math.max(7, size * 0.8), 650)); });
      }
      for (var q = 0; q < n; q++) {
        var col = Math.floor(q / per), row = q % per;
        var x0 = r.x + col * colW + 28, y0 = r.y + (row + 1) * rowH;
        if (y0 + size > r.y + r.h + 2) continue;
        var nd = displayRect({ x: x0 - 28, y: y0, w: 24, h: rowH }, ref);
        decor.push(label(String(q + 1), nd.x, nd.y + (rowH - size) / 2 - 1, nd.w, Math.max(7, size * 0.8), 600));
        var w = letters.length * (size + 10) - 10;
        var rect2 = { x: x0, y: y0 + (rowH - size) / 2, w: w, h: size };
        fields.push(F.sanitize({ id: 'f' + Math.random().toString(36).slice(2, 9), type: 'radio', page: ref.pageIndex, rect: rect2, layout: 'free', style: 'fill', name: F.uniqueName('Question ' + (q + 1), taken),
          options: letters.map(function (l, li) { return { value: l, rel: { x: li * (size + 10) / w, y: 0, w: size / w, h: 1 } }; }) }));
      }
    }
    if (!fields.length) { say('That area is too small for the questions. Drag a bigger one.'); return; }
    var drew = addDecor(ref, decor);
    editOne(ref, 'Choice bubbles', function (list) { fields.forEach(function (f) { list.push(f); }); });
    say(plural(fields.length, 'question') + ' with bubbles added' + (drew ? '.' : ' (labels are drawn only on upright pages).'));
  }

  /* ---------- tab order ---------- */
  function move(uid, id, delta) {
    var ref = refByUid(uid);
    if (!ref) return;
    editOne(ref, 'Tab order', function (list) {
      var i = list.findIndex(function (f) { return f.id === id; }), j = i + delta;
      if (i < 0 || j < 0 || j >= list.length) return;
      var x = list.splice(i, 1)[0];
      list.splice(j, 0, x);
    });
  }
  function reorder(uid, ids) {
    var ref = refByUid(uid);
    editOne(ref, 'Tab order', function (list) { list.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); }); });
  }
  function autoOrder() {
    var changes = S.pages.filter(function (r) { return r.docId && primary(r) === r && pageFields(r).length > 1; }).map(function (r) {
      return { ref: r, fn: function (list) { list.sort(function (a, b) { return Math.abs(a.rect.y - b.rect.y) > Math.min(a.rect.h, b.rect.h) * 0.6 ? a.rect.y - b.rect.y : a.rect.x - b.rect.x; }); } };
    });
    if (changes.length) edit(changes, 'Tab order by position');
    say('Fields now go left to right, top to bottom.');
  }

  /* ---------- the panel ---------- */
  var origRender = PS.panels.forms.render, origShow = PS.panels.forms.show;
  PS.panels.forms.title = 'Fill';
  PS.panels.forms.render = function () {
    var pane = this.pane;
    if (!pane) return;
    var keepScroll = pane.parentNode ? pane.parentNode.scrollTop : 0;
    if (B.mode === 'build' && S.pages.length) {
      pane.innerHTML = '';
      pane.appendChild(tabs());
      buildPane(pane);
    } else {
      origRender.call(this);
      pane.insertBefore(tabs(), pane.firstChild);
      fillExtras(pane);
    }
    if (pane.parentNode) pane.parentNode.scrollTop = keepScroll;
  };
  PS.panels.forms.show = function (pane) {
    if (B.on) B.mode = 'build';
    if (origShow) origShow.call(this, pane); else this.render();
  };
  PS.panels.forms.hide = function () {
    /* Another panel takes over: the pages go back to normal. Closing the panel keeps Build (the bar at the bottom). */
    setTimeout(function () { if (B.on && S.panel && S.panel !== 'forms') exit(false); renderBar(); }, 0);
  };
  function tabs() {
    var w = el('div', 'pfb-tabs');
    w.setAttribute('role', 'tablist');
    w.setAttribute('aria-label', 'Fill or build');
    [['fill', 'Fill in', 'pdf.forms.tab.fill'], ['build', 'Build a form', 'pdf.forms.tab.build']].forEach(function (t) {
      var b = ui.btn('pfb-tab', esc(t[1]), { role: 'tab', 'aria-selected': String(B.mode === t[0]), 'data-pfb-tab': t[0], 'data-le-help': t[2] });
      b.addEventListener('click', function () {
        if (t[0] === B.mode) return;
        if (t[0] === 'build') enter(); else exit(true);
      });
      w.appendChild(b);
    });
    return w;
  }
  function fillExtras(pane) {
    if (!S.pages.length) return;
    var fields = PS.fieldsOnDoc ? PS.fieldsOnDoc() : [];
    if (!fields.length) {
      var s = ui.section('Make this PDF fillable');
      s.setAttribute('data-le-help', 'pdf.forms.make');
      s.appendChild(el('p', 'ps-note', 'Add real form fields that anyone can type into, in this studio, a browser or Acrobat.'));
      var row = el('div', 'pfb-row');
      var go = ui.btn('btn btn-sm btn-primary', ic('text') + '<span>Build a form</span>', { 'data-le-help': 'pdf.forms.make' });
      go.addEventListener('click', function () { enter(); });
      var find = ui.btn('btn btn-sm', ic('wand') + '<span>Find fields for me</span>', { 'data-le-help': 'pdf.forms.detect' });
      find.addEventListener('click', function () { detect('all'); });
      row.appendChild(go); row.appendChild(find);
      s.appendChild(row);
      pane.appendChild(s);   /* below Type on the page: filling one in comes first */
    }
    pane.appendChild(dataFold(fields.length > 0));
  }
  function tile(kind) {
    var K = KINDS[kind];
    var b = ui.btn('ps-tile pfb-kind', '<span class="ps-tile-ic">' + ic(kind === 'checkbox' ? 'checkbox' : kind === 'radio' ? 'radio' : kind === 'mcq' ? 'bubbles' : kind) + '</span><span>' + esc(K.label) + '</span>', { 'data-pfb-kind': kind, 'aria-pressed': String(B.arm === kind), 'data-le-help': K.help, 'aria-label': 'Add ' + K.label.toLowerCase() });
    b.addEventListener('click', function () { arm(kind); });
    return b;
  }
  function buildPane(pane) {
    var s1 = ui.section('Add a field', B.arm ? 'Drag a box on the page' : 'Pick one, then drag a box on the page');
    s1.setAttribute('data-le-help', 'pdf.forms.add');
    var g = el('div', 'ps-tiles pfb-tiles');
    MAIN.forEach(function (k) { g.appendChild(tile(k)); });
    s1.appendChild(g);
    pane.appendChild(s1);
    var more = ui.fold('Lists and buttons', 'pfb-more', { help: 'pdf.forms.more' });
    var g2 = el('div', 'ps-tiles pfb-tiles');
    MORE.forEach(function (k) { g2.appendChild(tile(k)); });
    more.appendChild(g2);
    more.appendChild(el('p', 'ps-note', 'Buttons only clear the form or print it. They never run scripts.'));
    pane.appendChild(more);

    /* Find fields */
    var s2 = ui.section('Find fields for me');
    s2.setAttribute('data-le-help', 'pdf.forms.detect');
    s2.appendChild(el('p', 'ps-note', 'Looks for blank lines, boxes, empty table cells, “____” and labels ending in “:”.'));
    var r2 = el('div', 'pfb-row');
    var dp = ui.btn('btn btn-sm', ic('wand') + '<span>' + (B.busy ? 'Looking…' : 'This page') + '</span>', { 'data-le-help': 'pdf.forms.detect.page' });
    dp.disabled = B.busy;
    dp.addEventListener('click', function () { detect('page'); });
    var da = ui.btn('btn btn-sm', '<span>All pages</span>', { 'data-le-help': 'pdf.forms.detect.all' });
    da.disabled = B.busy;
    da.addEventListener('click', function () { detect('all'); });
    r2.appendChild(dp); r2.appendChild(da);
    s2.appendChild(r2);
    if (B.sugg.length) {
      var sb = el('div', 'pfb-sugbar', '<span>' + esc(plural(B.sugg.length, 'suggestion')) + ' on the pages</span>');
      sb.setAttribute('role', 'status');
      var all = ui.btn('btn btn-sm btn-primary', ic('check') + '<span>Add all</span>', { 'data-le-help': 'pdf.forms.detect.accept' });
      all.addEventListener('click', function () { acceptSugg(B.sugg.map(function (x) { return x.id; })); });
      var none = ui.btn('btn btn-sm btn-ghost', 'Dismiss all', { 'data-le-help': 'pdf.forms.detect.reject' });
      none.addEventListener('click', function () { B.sugg = []; changed(); });
      sb.appendChild(all); sb.appendChild(none);
      s2.appendChild(sb);
    }
    pane.appendChild(s2);

    /* Selected field */
    var hit = findField(B.sel);
    if (hit) pane.appendChild(props(hit));

    /* Field list in tab order */
    pane.appendChild(orderList());

    /* Teachers */
    var tf = ui.fold('For teachers', 'pfb-teach', { help: 'pdf.forms.teach', active: B.arm === 'lines' || B.arm === 'mcq' });
    var tg = el('div', 'ps-tiles pfb-tiles');
    tg.appendChild(tile('lines'));
    tg.appendChild(tile('mcq'));
    var ws = ui.btn('ps-tile pfb-kind', '<span class="ps-tile-ic">' + ic('sheet') + '</span><span>Worksheets</span>', { 'data-le-help': 'pdf.forms.teach.sheets', 'aria-label': 'Fillable worksheet templates' });
    ws.addEventListener('click', openWorksheets);
    tg.appendChild(ws);
    tf.appendChild(tg);
    var gapIn = ui.inputEl('number', B.linesGap, { min: 16, max: 48, step: 1, 'data-le-help': 'pdf.forms.teach.gap' });
    gapIn.addEventListener('change', function () { B.linesGap = PS.clamp(+gapIn.value || 24, 16, 48); });
    tf.appendChild(ui.field('Answer line spacing (pt)', gapIn, 'pfb-gap'));
    var mq = el('div', 'pfb-mcq');
    mq.setAttribute('data-le-help', 'pdf.forms.teach.mcq');
    var mode = ui.seg([['grid', 'Answer grid'], ['questions', 'Questions']], B.mcq.mode, function (v) { B.mcq.mode = v; renderPanel(); });
    mode.setAttribute('aria-label', 'Bubble layout');
    mq.appendChild(mode);
    if (B.mcq.mode === 'grid') {
      var cnt = ui.inputEl('number', B.mcq.count, { min: 1, max: 100, step: 1 });
      cnt.addEventListener('change', function () { B.mcq.count = PS.clamp(+cnt.value | 0 || 10, 1, 100); });
      var ch = ui.selectEl([['2', 'A–B'], ['3', 'A–C'], ['4', 'A–D'], ['5', 'A–E'], ['6', 'A–F']], String(B.mcq.choices));
      ch.addEventListener('change', function () { B.mcq.choices = +ch.value; });
      var two = el('div', 'pfb-two');
      two.appendChild(ui.field('Questions', cnt, 'pfb-mcq-n'));
      two.appendChild(ui.field('Choices', ch, 'pfb-mcq-c'));
      mq.appendChild(two);
    } else {
      var ta = d.createElement('textarea');
      ta.className = 'input pfb-ta';
      ta.rows = 6;
      ta.placeholder = '1. Which gas do plants take in?\nA) Oxygen\nB) Carbon dioxide\nC) Nitrogen';
      ta.value = B.mcq.text;
      ta.addEventListener('input', function () { B.mcq.text = ta.value; });
      mq.appendChild(ui.field('Questions and choices', ta, 'pfb-mcq-t'));
    }
    mq.appendChild(el('p', 'ps-note', 'Pick “Choice bubbles”, then drag across the page where the questions go.'));
    tf.appendChild(mq);
    pane.appendChild(tf);

    /* Look */
    var lf = ui.fold('Look', 'pfb-look', { help: 'pdf.forms.style' });
    var st = ui.seg([['fill', 'Light fill'], ['outline', 'Outline'], ['clear', 'Clear']], B.style, function (v) { B.style = v; lsSet('le-pdf-forms-style', v); });
    st.setAttribute('aria-label', 'Style for new fields');
    st.setAttribute('data-le-help', 'pdf.forms.style');
    lf.appendChild(st);
    var allSt = ui.btn('btn btn-sm btn-ghost', 'Use this style on every field', { 'data-le-help': 'pdf.forms.style.all' });
    allSt.addEventListener('click', function () {
      var changes = S.pages.filter(function (r) { return r.docId && primary(r) === r && pageFields(r).length; }).map(function (r) { return { ref: r, fn: function (list) { list.forEach(function (f) { if (f.type !== 'button') f.style = B.style; }); } }; });
      if (changes.length) edit(changes, 'Field style');
    });
    lf.appendChild(allSt);
    pane.appendChild(lf);

    pane.appendChild(dataFold(true));

    /* Finish */
    var foot = el('div', 'pfb-foot');
    var done = ui.btn('btn btn-primary', ic('check') + '<span>Done: make fillable</span>', { 'data-le-help': 'pdf.forms.done' });
    done.addEventListener('click', function () { exit(true).then(function () { say('The PDF is fillable. Try it in the Fill in tab, then save.', 3600); }); });
    var save = ui.btn('btn', '<span>Save fillable PDF</span>', { 'data-le-help': 'pdf.forms.save' });
    save.addEventListener('click', function () { PS.save(); });
    var flat = ui.btn('btn btn-ghost', '<span>Save a flat copy</span>', { 'data-le-help': 'pdf.forms.flatcopy' });
    flat.addEventListener('click', saveFlat);
    foot.appendChild(done); foot.appendChild(save); foot.appendChild(flat);
    pane.appendChild(foot);
  }

  function props(hit) {
    var f = hit.f, ref = hit.ref;
    var s = el('section', 'ps-sec pfb-props');
    s.setAttribute('aria-label', 'Selected field');
    s.setAttribute('data-le-help', 'pdf.forms.props');
    var head = el('div', 'pfb-props-h', '<span class="pfb-props-ic">' + ic(kindIcon(f)) + '</span><div><strong>' + esc(kindLabel(f)) + '</strong><small>Page ' + (S.pages.indexOf(ref) + 1) + '</small></div>');
    var dup = ui.btn('ps-ib has-label', ic('copy') + '<span>Duplicate</span>', { 'aria-label': 'Duplicate this field', title: 'Duplicate (Ctrl+D)', 'data-le-help': 'pdf.forms.duplicate' });
    dup.addEventListener('click', duplicateSel);
    var del = ui.btn('ps-ib has-label', ic('trash') + '<span>Delete</span>', { 'aria-label': 'Delete this field', title: 'Delete', 'data-le-help': 'pdf.forms.delete' });
    del.addEventListener('click', removeSel);
    var x = ui.btn('ps-ib has-label', ic('close') + '<span>Done</span>', { 'aria-label': 'Done with this field', title: 'Done' });
    x.addEventListener('click', function () { B.sel = null; changed(); });
    head.appendChild(dup); head.appendChild(del); head.appendChild(x);
    s.appendChild(head);
    var id = f.id;
    var set = function (label, fn) { editOne(ref, label, function (list) { list.forEach(function (g) { if (g.id === id) fn(g); }); }); };
    var uidp = 'pfb-' + f.id;
    /* Name */
    var nameIn = ui.inputEl('text', f.name, { maxlength: 120, autocomplete: 'off', spellcheck: 'false', 'data-le-help': 'pdf.forms.prop.name' });
    nameIn.addEventListener('change', function () {
      var v = nameIn.value.trim();
      if (!v || v === f.name) { nameIn.value = f.name; return; }
      var n = F.uniqueName(v, namesInDoc(ref.docId, id));
      if (n !== F.cleanName(v)) say('That name is used by another field, so it is “' + n + '”.');
      set('Rename field', function (g) { g.name = n; });
    });
    s.appendChild(ui.field('Name', nameIn, uidp + '-n'));
    var tipIn = ui.inputEl('text', f.tooltip, { maxlength: 300, autocomplete: 'off', placeholder: 'Shown when someone points at the field', 'data-le-help': 'pdf.forms.prop.tooltip' });
    tipIn.addEventListener('change', function () { set('Tooltip', function (g) { g.tooltip = tipIn.value; }); });
    s.appendChild(ui.field('Tooltip', tipIn, uidp + '-t'));
    /* Type-specific */
    if (f.type === 'text' || f.type === 'date') {
      if (f.type === 'date') {
        var fmt = ui.selectEl(F.DATE_FORMATS.map(function (x) { return [x, x + '  ·  ' + today(x)]; }), f.format);
        fmt.setAttribute('data-le-help', 'pdf.forms.prop.format');
        fmt.addEventListener('change', function () { set('Date format', function (g) { g.format = fmt.value; }); });
        s.appendChild(ui.field('Date format', fmt, uidp + '-f'));
      } else {
        var ml = ui.toggle('Several lines', f.multiline, function (v) { set('Several lines', function (g) { g.multiline = v; if (v) g.comb = false; }); }, 'Text wraps inside the box');
        ml.setAttribute('data-le-help', 'pdf.forms.prop.multiline');
        s.appendChild(ml);
        var cb = ui.toggle('Number boxes (comb)', f.comb, function (v) { set('Number boxes', function (g) { g.comb = v; if (v) { g.multiline = false; if (!g.maxLength) g.maxLength = 6; g.align = 'center'; } }); }, 'One character per box, for digits and codes');
        cb.setAttribute('data-le-help', 'pdf.forms.prop.comb');
        s.appendChild(cb);
      }
      var two = el('div', 'pfb-two');
      var mx = ui.inputEl('number', f.maxLength || '', { min: 0, max: 10000, step: 1, placeholder: 'Any', 'data-le-help': 'pdf.forms.prop.maxlength' });
      mx.addEventListener('change', function () { set('Maximum length', function (g) { g.maxLength = Math.max(0, +mx.value | 0); }); });
      two.appendChild(ui.field(f.comb ? 'Boxes' : 'Max characters', mx, uidp + '-m'));
      var fs = ui.selectEl([['0', 'Auto'], ['8', '8 pt'], ['9', '9 pt'], ['10', '10 pt'], ['11', '11 pt'], ['12', '12 pt'], ['14', '14 pt'], ['16', '16 pt'], ['18', '18 pt'], ['24', '24 pt']], String(f.fontSize || 0));
      fs.setAttribute('data-le-help', 'pdf.forms.prop.fontsize');
      fs.addEventListener('change', function () { set('Text size', function (g) { g.fontSize = +fs.value; }); });
      two.appendChild(ui.field('Text size', fs, uidp + '-s'));
      s.appendChild(two);
      var al = ui.seg([['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], f.align, function (v) { set('Alignment', function (g) { g.align = v; }); });
      al.setAttribute('aria-label', 'Alignment');
      al.setAttribute('data-le-help', 'pdf.forms.prop.align');
      s.appendChild(al);
      var dv = f.multiline ? d.createElement('textarea') : ui.inputEl('text', '', { autocomplete: 'off' });
      if (f.multiline) { dv.className = 'input'; dv.rows = 2; }
      dv.value = f.value || '';
      dv.placeholder = f.type === 'date' ? f.format : 'Empty';
      dv.setAttribute('data-le-help', 'pdf.forms.prop.default');
      dv.addEventListener('change', function () { set('Default value', function (g) { g.value = dv.value; }); });
      s.appendChild(ui.field('Default value', dv, uidp + '-v'));
    } else if (f.type === 'checkbox') {
      var on = ui.toggle('Ticked to begin with', f.value, function (v) { set('Default value', function (g) { g.value = v; }); });
      on.setAttribute('data-le-help', 'pdf.forms.prop.default');
      s.appendChild(on);
    } else if (f.type === 'radio' || f.type === 'dropdown' || f.type === 'list') {
      var ta = d.createElement('textarea');
      ta.className = 'input';
      ta.rows = Math.min(6, Math.max(3, f.options.length));
      ta.value = f.options.map(function (o) { return typeof o === 'object' ? o.value : o; }).join('\n');
      ta.setAttribute('data-le-help', 'pdf.forms.prop.options');
      ta.addEventListener('change', function () {
        var list = ta.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
        if (!list.length) return;
        set('Choices', function (g) {
          if (g.type === 'radio') { g.options = list.map(function (v) { return { value: v }; }); if (g.layout === 'free') g.layout = 'row'; F.layoutRadio(g); }
          else g.options = list;
        });
      });
      s.appendChild(ui.field(f.type === 'radio' ? 'Choices (one per line, one bubble each)' : 'Choices (one per line)', ta, uidp + '-o'));
      if (f.type === 'radio') {
        var lay = ui.seg([['row', 'In a row'], ['column', 'In a column'], ['free', 'As placed']], f.layout, function (v) { set('Layout', function (g) { if (v === 'free' && g.layout === 'free') return; g.layout = v; if (v !== 'free') F.layoutRadio(g); }); });
        lay.setAttribute('aria-label', 'Bubble layout');
        lay.setAttribute('data-le-help', 'pdf.forms.prop.layout');
        s.appendChild(lay);
      }
      var vals = f.options.map(function (o) { return typeof o === 'object' ? o.value : o; });
      if (f.type === 'list' && f.multi) {
        var ms = d.createElement('select');
        ms.className = 'input'; ms.multiple = true; ms.size = Math.min(5, vals.length);
        vals.forEach(function (v) { var o = d.createElement('option'); o.value = o.textContent = v; o.selected = f.value.indexOf(v) >= 0; ms.appendChild(o); });
        ms.addEventListener('change', function () { var sel = [].filter.call(ms.options, function (o) { return o.selected; }).map(function (o) { return o.value; }); set('Default value', function (g) { g.value = sel; }); });
        ms.setAttribute('data-le-help', 'pdf.forms.prop.default');
        s.appendChild(ui.field('Chosen to begin with', ms, uidp + '-v'));
      } else {
        var dsel = ui.selectEl([['', 'Nothing chosen']].concat(vals.map(function (v) { return [v, v]; })), f.type === 'list' ? (f.value[0] || '') : f.value);
        dsel.setAttribute('data-le-help', 'pdf.forms.prop.default');
        dsel.addEventListener('change', function () { set('Default value', function (g) { g.value = g.type === 'list' ? (dsel.value ? [dsel.value] : []) : dsel.value; }); });
        s.appendChild(ui.field('Chosen to begin with', dsel, uidp + '-v'));
      }
      if (f.type === 'dropdown') { var ed = ui.toggle('People can type their own answer', f.editable, function (v) { set('Editable', function (g) { g.editable = v; }); }); ed.setAttribute('data-le-help', 'pdf.forms.prop.editable'); s.appendChild(ed); }
      if (f.type === 'list') { var mu = ui.toggle('Allow several choices', f.multi, function (v) { set('Several choices', function (g) { g.multi = v; }); }); mu.setAttribute('data-le-help', 'pdf.forms.prop.multi'); s.appendChild(mu); }
    } else if (f.type === 'button') {
      var act = ui.seg([['reset', 'Clear the form'], ['print', 'Print']], f.action, function (v) { set('Button action', function (g) { g.action = v; g.label = v === 'print' ? 'Print' : 'Clear form'; }); });
      act.setAttribute('aria-label', 'What the button does');
      act.setAttribute('data-le-help', 'pdf.forms.prop.action');
      s.appendChild(act);
      var lb = ui.inputEl('text', f.label, { maxlength: 40, autocomplete: 'off' });
      lb.setAttribute('data-le-help', 'pdf.forms.prop.label');
      lb.addEventListener('change', function () { set('Button label', function (g) { g.label = lb.value || g.label; }); });
      s.appendChild(ui.field('Label', lb, uidp + '-l'));
    } else if (f.type === 'signature') {
      s.appendChild(el('p', 'ps-note', 'People sign here in Acrobat or another PDF app. In this studio, the Sign panel places a signature on it.'));
    }
    if (f.type !== 'button') {
      var rq = ui.toggle('Required', f.required, function (v) { set('Required', function (g) { g.required = v; }); }, 'Viewers ask for it before the form is sent');
      rq.setAttribute('data-le-help', 'pdf.forms.prop.required');
      s.appendChild(rq);
      var ro = ui.toggle('Read-only', f.readOnly, function (v) { set('Read-only', function (g) { g.readOnly = v; }); }, 'Shows its value; nobody can change it');
      ro.setAttribute('data-le-help', 'pdf.forms.prop.readonly');
      s.appendChild(ro);
    }
    var stl = ui.seg([['fill', 'Light fill'], ['outline', 'Outline'], ['clear', 'Clear']], f.style, function (v) { set('Field style', function (g) { g.style = v; }); });
    stl.setAttribute('aria-label', 'Field style');
    stl.setAttribute('data-le-help', 'pdf.forms.style');
    s.appendChild(stl);
    return s;
  }

  function orderList() {
    var all = allInOrder();
    var s = el('section', 'ps-sec pfb-order');
    s.setAttribute('data-le-help', 'pdf.forms.order');
    var head = el('div', 'pfb-order-h', '<h3 class="ps-sec-title">Fields and tab order<small>' + esc(all.length ? plural(all.length, 'field') + ' · drag to reorder' : 'None yet') + '</small></h3>');
    s.appendChild(head);
    var tg = ui.toggle('Show the order on the pages', B.order, function (v) { B.order = v; lsSet('le-pdf-forms-order', v); PS.refreshOverlays(); });
    tg.setAttribute('data-le-help', 'pdf.forms.order.show');
    s.appendChild(tg);
    if (all.length > 1) {
      var ao = ui.btn('btn btn-sm btn-ghost', ic('hash') + '<span>Order by position</span>', { 'data-le-help': 'pdf.forms.order.auto' });
      ao.addEventListener('click', autoOrder);
      s.appendChild(ao);
    }
    var lastUid = null, ol = null, n = 0;
    all.forEach(function (x) {
      if (x.ref.uid !== lastUid) {
        lastUid = x.ref.uid;
        s.appendChild(el('p', 'pfb-page-h', 'Page ' + x.pageNo));
        ol = el('ol', 'pfb-list');
        ol.setAttribute('data-uid', x.ref.uid);
        ol.setAttribute('aria-label', 'Fields on page ' + x.pageNo + ' in tab order');
        s.appendChild(ol);
      }
      n++;
      var on = B.sel && B.sel.uid === x.ref.uid && B.sel.id === x.f.id;
      var li = el('li', 'pfb-item' + (on ? ' is-sel' : ''));
      li.setAttribute('data-fid', x.f.id);
      li.innerHTML = '<span class="pfb-grip" aria-hidden="true">' + ic('grip') + '</span><span class="pfb-num">' + n + '</span>' +
        '<button type="button" class="pfb-item-go" aria-pressed="' + on + '"><span class="pfb-item-ic">' + ic(kindIcon(x.f)) + '</span><span class="pfb-item-t"><strong>' + esc(x.f.name) + '</strong><small>' + esc(kindLabel(x.f) + (x.f.required ? ' · required' : '')) + '</small></span></button>' +
        '<span class="pfb-item-mv"><button type="button" class="ps-ib" data-mv="-1" aria-label="' + esc('Move ' + x.f.name + ' earlier') + '">' + ic('up') + '</button><button type="button" class="ps-ib" data-mv="1" aria-label="' + esc('Move ' + x.f.name + ' later') + '">' + ic('down') + '</button></span>';
      li.querySelector('.pfb-item-go').addEventListener('click', function () {
        B.sel = { uid: x.ref.uid, id: x.f.id };
        var at = S.pages.indexOf(x.ref);
        if (at >= 0 && at !== S.current) PS.goTo(at);
        changed();
        focusBox();
      });
      [].forEach.call(li.querySelectorAll('[data-mv]'), function (b) { b.addEventListener('click', function () { move(x.ref.uid, x.f.id, +b.getAttribute('data-mv')); }); });
      dragSort(li.querySelector('.pfb-grip'), li);
      ol.appendChild(li);
    });
    if (!all.length) s.appendChild(el('p', 'ps-note', 'Fields you add appear here. Tab moves through them in this order.'));
    return s;
  }
  /* Drag a row by its grip to reorder within its page (pointer, so it works with a finger too). */
  function dragSort(grip, li) {
    grip.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var ol = li.parentNode, startY = e.clientY;
      li.classList.add('is-drag');
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
      var mv = function (ev) {
        if (Math.abs(ev.clientY - startY) < 3) return;
        var after = null;
        [].forEach.call(ol.children, function (x) { if (x === li) return; var r = x.getBoundingClientRect(); if (ev.clientY > r.top + r.height / 2) after = x; });
        var ref = after ? after.nextSibling : ol.firstChild;
        if (ref !== li && li.nextSibling !== ref) ol.insertBefore(li, ref);
      };
      var up = function () {
        grip.removeEventListener('pointermove', mv);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
        li.classList.remove('is-drag');
        reorder(ol.getAttribute('data-uid'), [].map.call(ol.children, function (x) { return x.getAttribute('data-fid'); }));
      };
      grip.addEventListener('pointermove', mv);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    });
  }

  /* ---------- data: import, export, fill many ---------- */
  function dataFold(hasFields) {
    var f = ui.fold('Answers and data', 'pfb-data', { help: 'pdf.forms.data' });
    var row = el('div', 'pfb-row pfb-wrap');
    var imp = ui.btn('btn btn-sm', ic('data') + '<span>Import answers</span>', { 'data-le-help': 'pdf.forms.data.import' });
    imp.addEventListener('click', importData);
    row.appendChild(imp);
    var ex = ui.selectEl([['', 'Export answers…'], ['xfdf', 'XFDF (Acrobat, XML)'], ['fdf', 'FDF (Acrobat)'], ['csv', 'CSV (spreadsheet)']], '');
    ex.className = 'input pfb-export';
    ex.setAttribute('aria-label', 'Export answers as');
    ex.setAttribute('data-le-help', 'pdf.forms.data.export');
    ex.disabled = !hasFields;
    ex.addEventListener('change', function () { var v = ex.value; ex.value = ''; if (v) exportData(v); });
    row.appendChild(ex);
    f.appendChild(row);
    var many = ui.btn('btn btn-sm', ic('table') + '<span>Fill many from a spreadsheet</span>', { 'data-le-help': 'pdf.forms.data.bulk' });
    many.addEventListener('click', fillMany);
    f.appendChild(many);
    f.appendChild(el('p', 'ps-note', 'One PDF per row: column names match field names. The files are made on this device.'));
    return f;
  }
  function currentValues() {
    var out = {};
    (PS.fieldsOnDoc ? PS.fieldsOnDoc() : []).forEach(function (f) {
      if (f.type === 'signature' || f.type === 'button') return;
      var v = PS.fieldValue(f);
      out[f.name] = f.type === 'checkbox' ? !!v : v == null ? '' : v;
    });
    return out;
  }
  async function exportData(kind) {
    await applyAll('Make fillable');
    var vals = currentValues();
    if (!Object.keys(vals).length) { say('This PDF has no fields to export.'); return; }
    var name = PS.baseName(PS.outName ? PS.outName() : S.name);
    var text = kind === 'xfdf' ? F.toXFDF(vals, name + '.pdf') : kind === 'fdf' ? F.toFDF(vals) : '﻿' + F.toCSV(vals);
    var type = kind === 'xfdf' ? 'application/vnd.adobe.xfdf' : kind === 'fdf' ? 'application/vnd.fdf' : 'text/csv';
    IT.download(new Blob([text], { type: type }), name + '-answers.' + kind);
  }
  function importData() {
    PS.pickFiles('.fdf,.xfdf,.xml,.csv,.json,application/vnd.fdf,application/vnd.adobe.xfdf,text/csv', false).then(async function (files) {
      if (!files.length) return;
      await applyAll('Make fillable');
      var file = files[0], text;
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error('That file is too large for form answers.');
        text = await file.text();
        var vals = /\.fdf$/i.test(file.name) || /^%FDF/.test(text) ? F.fromFDF(text) : /\.x?fdf$|\.xml$/i.test(file.name) || /^\s*<\?xml|<xfdf/i.test(text) ? F.fromXFDF(text) : /\.json$/i.test(file.name) ? JSON.parse(text) : F.fromCSV(text);
        var n = setValues(vals);
        say(n ? plural(n, 'answer') + ' filled in from ' + file.name + '.' : 'None of the names in that file match this form’s fields.', 4200);
      } catch (e) { say(e && e.message ? e.message : 'That file could not be read.', 4200); }
    });
  }
  function setValues(vals) {
    if (!vals || typeof vals !== 'object') return 0;
    var n = 0, fields = PS.fieldsOnDoc ? PS.fieldsOnDoc() : [];
    Object.keys(vals).forEach(function (k) {
      if (/^(__proto__|constructor|prototype)$/.test(k)) return;
      fields.filter(function (f) { return f.name === k; }).forEach(function (f) {
        var v = vals[k];
        if (f.type === 'checkbox') v = v === true || /^(yes|on|true|1|x)$/i.test(String(v));
        else if (Array.isArray(v)) v = f.type === 'option-list' ? v : v.join('; ');
        else v = v == null ? '' : String(v);
        var o = S.formValues[f.docId] || (S.formValues[f.docId] = {});
        o[f.name] = v;
        n++;
      });
    });
    if (n) { PS.markDirty(); PS.refreshOverlays(); renderPanel(); }
    return n;
  }
  async function fillMany() {
    await applyAll('Make fillable');
    if (!(PS.fieldsOnDoc ? PS.fieldsOnDoc() : []).length) { say('Add fields first: Build form, then Done.'); return; }
    var M = LE.modules;
    var go = function () { if (PS.bulk && PS.bulk.open) PS.bulk.open('merge'); else PS.openPanel('bulk'); };
    if (M && M.need) M.need('bulk').then(go, function () { say('Bulk did not download. Check your connection and try again.'); });
    else go();
  }
  async function saveFlat() {
    var pr = PS.progress ? PS.progress('Saving a flat copy', false) : null;
    try {
      await applyAll('Make fillable');
      var bytes = await PS.buildPdf({ progress: pr });
      var flat = await F.flatten(bytes);
      if (pr) pr.end();
      IT.download(new Blob([flat], { type: 'application/pdf' }), PS.baseName(PS.outName()) + '-flat.pdf');
      say('Flat copy saved: the answers are part of the page and the fields are gone.', 3600);
    } catch (e) {
      if (pr) pr.end();
      say('Could not save: ' + (e && e.message ? e.message : e), 5000);
    }
  }

  /* ---------- worksheets ---------- */
  function openWorksheets() {
    var M = LE.modules;
    var go = function () { if (PS.worksheets && PS.worksheets.open) PS.worksheets.open(); };
    if (M && M.need && !PS.worksheets) M.need('worksheets').then(go, function () { say('Worksheets did not download. Check your connection and try again.'); });
    else go();
  }

  /* ---------- the bar (Build with the panel closed, and on phones) ---------- */
  var bar = null;
  function renderBar() {
    var show = B.on && S.panel !== 'forms';
    if (!show) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = el('div', 'pfb-bar');
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Form fields');
      (d.getElementById('ps-app') || d.body).appendChild(bar);
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var k = b.getAttribute('data-pfb-kind'), a = b.getAttribute('data-bar');
        if (k) arm(k);
        else if (a === 'find') detect('page');
        else if (a === 'panel') PS.openPanel('forms');
        else if (a === 'done') exit(true).then(function () { say('The PDF is fillable. Save it with the Save button.', 3200); });
      });
    }
    var hit = findField(B.sel);
    bar.hidden = false;
    bar.innerHTML = (hit ? '<span class="pfb-bar-sel">' + ic(kindIcon(hit.f)) + '<span>' + esc(hit.f.name) + '</span></span>' : '') +
      ['text', 'checkbox', 'date', 'signature'].map(function (k) { return '<button type="button" class="pfb-bar-k" data-pfb-kind="' + k + '" aria-pressed="' + (B.arm === k) + '" aria-label="Add ' + esc(KINDS[k].label.toLowerCase()) + '" title="' + esc(KINDS[k].label) + '">' + ic(k) + '</button>'; }).join('') +
      '<button type="button" class="pfb-bar-k" data-bar="find" aria-label="Find fields on this page" title="Find fields">' + ic('wand') + '</button>' +
      '<button type="button" class="pfb-bar-b" data-bar="panel">' + (hit ? 'Edit field' : 'More') + '</button>' +
      '<button type="button" class="pfb-bar-b is-primary" data-bar="done">Done</button>';
  }

  /* After undo or redo, the pages carry an older design. */
  var prevHist = PS.onAfterHistory;
  PS.onAfterHistory = function () {
    if (prevHist) prevHist.apply(this, arguments);
    if (B.sel && !findField(B.sel)) B.sel = null;
    usedDocs().forEach(function (id) { if (!B.read[id]) readDoc(id).then(function () { PS.refreshOverlays(); }); });
    if (B.on || S.panel === 'forms') changed();
  };
  var prevClosed = PS.onClosed;
  PS.onClosed = function () {
    if (prevClosed) prevClosed.apply(this, arguments);
    B.on = false; B.sel = null; B.sugg = []; B.read = {}; B.got = {}; textCache = {}; disarm();
    d.body.classList.remove('pfb-on');
    renderBar();
  };
  global.addEventListener('resize', function () { renderBar(); });

  /* Deep link: ?panel=forms&mode=build opens Build once a document is open. */
  (function () {
    var want = null;
    try { want = new URLSearchParams(location.search).get('mode'); } catch (e) { want = null; }
    if (want !== 'build') return;
    var tries = 0;
    var t = setInterval(function () {
      if (S.pages.length) { clearInterval(t); if (S.panel !== 'forms') PS.openPanel('forms'); enter(); }
      else if (++tries > 600) clearInterval(t);
    }, 500);
  })();

  PS.formBuilder = {
    state: B,
    enter: enter,
    exit: exit,
    arm: arm,
    detect: detect,
    accept: acceptSugg,
    apply: applyAll,
    pageFields: function (i) { var r = S.pages[i]; return r ? clone(pageFields(primary(r))) : []; },
    add: function (pageNo, spec) {
      var ref = S.pages[pageNo];
      if (!ref || !ref.docId) return null;
      var f = F.sanitize(Object.assign({ id: 'f' + Math.random().toString(36).slice(2, 9), style: B.style }, spec, { page: ref.pageIndex }));
      f.name = F.uniqueName(f.name, namesInDoc(ref.docId));
      editOne(ref, 'Add field', function (list) { list.push(f); });
      return f.id;
    },
    update: function (pageNo, id, patch) { var ref = S.pages[pageNo]; editOne(ref, 'Edit field', function (list) { list.forEach(function (f) { if (f.id === id) Object.assign(f, patch); }); }); },
    reorder: function (pageNo, ids) { reorder(S.pages[pageNo].uid, ids); },
    select: function (pageNo, id) { select({ uid: S.pages[pageNo].uid, id: id }, false); },
    remove: function () { removeSel(); },
    values: currentValues,
    setValues: setValues,
    exportText: function (kind) { var v = currentValues(); return kind === 'xfdf' ? F.toXFDF(v) : kind === 'fdf' ? F.toFDF(v) : F.toCSV(v); },
    saveFlat: saveFlat,
    fillMany: fillMany,
    worksheets: openWorksheets,
    pending: pending
  };

  /* If the panel was already open (deep link), draw it again with the tabs. */
  if (S.panel === 'forms') PS.panels.forms.render();
})(window);

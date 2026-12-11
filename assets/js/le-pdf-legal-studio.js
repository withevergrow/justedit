/* JustEdit PDF Studio: the Legal pack panels (item 18 of docs/research/ICP-AND-ROADMAP-2026-11.md).
   Five panels, each reachable by ?panel=<id> and from the inspector's Legal category:
     bates      Bates numbering across one or many PDFs, with a preview and a production index (CSV)
     exhibits   exhibit stamps and slip-sheets; a bundle with an index (table of contents) and bookmarks
     redactlog  the redaction log: page, area, reason and note for every redaction; CSV or a PDF table
     pdfa       a best-effort PDF/A-2b check, and the repairs a browser can make
     compare    opens Compare two versions (Office kit) from the Legal category
   The byte work is LE.pdfLegal (le-pdf-legal.js); the log recorder is LE.legalLog (le-pdf-legal-hooks.js). */
(function (global) {
  'use strict';
  var LE = global.LE, PS = global.PS, d = document;
  if (!LE || !PS || !PS.panels || !LE.pdfLegal || PS.legal) return;
  var S = PS.S, ui = PS.ui, el = PS.el, esc = PS.esc, L = LE.pdfLegal;
  var LOG = LE.legalLog;

  /* ---------- helpers ---------- */
  var STROKE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var OWN = {
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
    pass: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 10"/>',
    block: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
    warn: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    wand: '<path d="m4 20 11-11M14 4v3M18.5 5.5l-2 2M20 10h-3M12.5 2.5"/><path d="m13 8 3 3"/>'
  };
  function ic(name) { return OWN[name] ? STROKE + OWN[name] + '</svg>' : PS.icon(name); }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function help(n, id) { if (n) n.setAttribute('data-le-help', id); return n; }
  function btn(cls, html, attrs, onClick) {
    var b = ui.btn ? ui.btn(cls, html, attrs) : el('button', cls, html);
    b.type = 'button';
    if (!ui.btn) Object.keys(attrs || {}).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function field(label, input, id, helpId) { var f = ui.field(label, input, id); if (helpId) help(f, helpId); return f; }
  function input(type, value, attrs) { return ui.inputEl(type, value, Object.assign({ autocomplete: 'off', spellcheck: 'false' }, attrs || {})); }
  function section(title, helpId, cls) {
    var s = el('section', 'ps-sec lg-sec' + (cls ? ' ' + cls : ''));
    s.appendChild(el('h3', 'ps-sec-title', esc(title)));
    if (helpId) help(s, helpId);
    return s;
  }
  function note(t, cls) { return el('p', 'ps-note lg-note' + (cls ? ' ' + cls : ''), t); }
  function download(data, name, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/pdf' });
    if (global.IT && IT.download) IT.download(blob, name);
    else { var a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  }
  function safeName(n) { return String(n || 'document').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120); }
  function base(n) { return String(n || 'document').replace(/\.[^.]+$/, ''); }
  function niceDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    try { return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return iso; }
  }
  function readFile(f) { return f.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  async function countPages(bytes) {
    await LE.pdf.ready();
    try { var doc = await PDFLib.PDFDocument.load(bytes.slice(0), { updateMetadata: false }); return { pages: doc.getPageCount() }; }
    catch (e) { return { pages: 0, error: /encrypt/i.test(String(e && e.message)) ? 'Locked with a password' : 'Not a readable PDF' }; }
  }
  /* The open document as it would be saved (without the page-mark tools, which the Legal tools add themselves). */
  async function openDocument() {
    if (!S.pages.length) return null;
    var ids = [];
    S.pages.forEach(function (r) { if (r.docId && ids.indexOf(r.docId) < 0) ids.push(r.docId); });
    var plain = ids.length === 1 && S.docs[ids[0]] && S.pages.length === S.docs[ids[0]].pageCount && !S.docs[ids[0]].encrypted &&
      S.pages.every(function (r, i) { return r.docId === ids[0] && r.pageIndex === i && !((r.rotation || 0) % 360) && !(r.scene && r.scene.layers && r.scene.layers.length); }) &&
      !(S.formValues && S.formValues[ids[0]] && Object.keys(S.formValues[ids[0]]).length);
    var bytes = plain ? S.docs[ids[0]]._bytes : await PS.buildPdf({ noTools: true });
    return { name: (PS.outName ? PS.outName() : S.name) || 'document.pdf', bytes: new Uint8Array(bytes) };
  }
  /* Draws page 1 of a PDF into a canvas at the host's width. */
  async function paint(host, bytes, tokenBox) {
    var my = (tokenBox.n = (tokenBox.n || 0) + 1);
    await LE.pdf.ready();
    var pdf = await pdfjsLib.getDocument({ data: new Uint8Array(bytes).slice(0), isEvalSupported: false }).promise;
    try {
      if (my !== tokenBox.n) return;
      var p = await pdf.getPage(1), v1 = p.getViewport({ scale: 1 });
      var cssW = Math.max(160, Math.min(host.clientWidth || 300, 520)), dpr = Math.min(2, global.devicePixelRatio || 1);
      var vp = p.getViewport({ scale: cssW / v1.width * dpr });
      var c = d.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      c.style.width = cssW + 'px'; c.style.aspectRatio = v1.width + ' / ' + v1.height;
      var g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: g, viewport: vp }).promise;
      p.cleanup();
      if (my !== tokenBox.n) return;
      c.setAttribute('role', 'img');
      host.innerHTML = '';
      host.appendChild(c);
    } finally { try { pdf.destroy(); } catch (e) {} }
  }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  async function job(label, fn) {
    var pr = PS.progress ? PS.progress(label, true) : null;
    try {
      var r = await fn(function (done, total, sub) { if (pr) pr.set(done, total, sub); });
      if (pr) pr.end();
      return r;
    } catch (e) {
      if (pr) pr.end();
      if (e && e.cancelled) say('Stopped'); else say((e && e.message) || 'That did not work. Try again.', 6000);
      return null;
    }
  }

  /* ---------- the frame every Legal panel shares ---------- */
  var TOOLS = [['bates', 'Bates', 'hash'], ['exhibits', 'Exhibits', 'stamp'], ['redactlog', 'Redaction log', 'redact'], ['pdfa', 'PDF/A', 'checklist'], ['compare', 'Compare', 'compare']];
  function frame(pane, id, title, sub) {
    pane.innerHTML = '';
    pane.classList.add('lg-pane');
    var nav = el('nav', 'lg-nav');
    nav.setAttribute('aria-label', 'Legal tools');
    help(nav, 'legal.nav');
    TOOLS.forEach(function (t) {
      var b = btn('lg-tab' + (t[0] === id ? ' is-on' : ''), ic(t[2]) + '<span>' + esc(t[1]) + '</span>', { 'data-lg-go': t[0] }, function () { if (t[0] !== id) PS.openPanel(t[0]); });
      if (t[0] === id) b.setAttribute('aria-current', 'page');
      nav.appendChild(b);
    });
    pane.appendChild(nav);
    var h = el('header', 'lg-head');
    h.appendChild(el('p', 'lg-eyebrow', 'Legal pack'));
    h.appendChild(el('h3', 'lg-title', esc(title)));
    if (sub) h.appendChild(el('p', 'lg-sub', esc(sub)));
    h.appendChild(el('p', 'lg-private', ic('lock') + '<span>Works offline. Your bills, IDs, and photos never leave your device.</span>'));
    pane.appendChild(h);
    var body = el('div', 'lg-body');
    pane.appendChild(body);
    return body;
  }
  /* A list of PDFs with order, remove and an optional editable title. */
  function fileList(state, opts) {
    var wrap = el('div', 'lg-files');
    var list = el('ol', 'lg-filelist');
    list.setAttribute('aria-label', opts.label || 'Files');
    wrap.appendChild(list);
    var acts = el('div', 'lg-row');
    var add = btn('btn lg-add', PS.icon('filePlus') + '<span>' + esc(opts.addLabel || 'Add PDFs') + '</span>', { 'data-lg-add': '1' }, function () {
      PS.pickFiles('.pdf,application/pdf', true).then(addFiles);
    });
    help(add, opts.help + '.add');
    acts.appendChild(add);
    var cur = btn('btn btn-ghost lg-cur', PS.icon('file') + '<span>Use the open document</span>', { 'data-lg-current': '1' }, async function () {
      var doc = await job('Preparing the open document', function () { return openDocument(); });
      if (doc) addOne(doc.name, doc.bytes);
    });
    help(cur, opts.help + '.current');
    cur.hidden = !S.pages.length;
    acts.appendChild(cur);
    wrap.appendChild(acts);
    async function addOne(name, bytes) {
      var info = await countPages(bytes);
      state.files.push({ id: 'f' + Math.random().toString(36).slice(2, 8), name: name, bytes: bytes, pages: info.pages, error: info.error || '', title: base(name) });
      draw(); opts.onChange();
    }
    async function addFiles(files) {
      for (var i = 0; i < files.length; i++) await addOne(files[i].name, await readFile(files[i]));
    }
    function draw() {
      list.innerHTML = '';
      if (!state.files.length) { list.appendChild(el('li', 'lg-empty', esc(opts.empty || 'No files yet.'))); return; }
      state.files.forEach(function (f, i) {
        var li = el('li', 'lg-file' + (f.error ? ' is-bad' : ''));
        li.setAttribute('data-lg-file', f.id);
        var main = el('div', 'lg-file-main');
        var lead = opts.lead ? opts.lead(f, i) : '';
        main.appendChild(el('div', 'lg-file-top', (lead ? '<span class="lg-badge">' + esc(lead) + '</span>' : '') + '<span class="lg-file-name" title="' + esc(f.name) + '">' + esc(f.name) + '</span>'));
        main.appendChild(el('div', 'lg-file-meta', esc(f.error || (plural(f.pages, 'page') + (opts.meta ? ' · ' + opts.meta(f, i) : '')))));
        if (opts.titles) {
          var t = input('text', f.title, { maxlength: '200', 'aria-label': 'Description of ' + (lead || f.name), placeholder: 'Description', 'data-lg-title': f.id });
          t.className = 'input lg-file-title';
          t.addEventListener('input', function () { f.title = t.value; opts.onChange(true); });
          help(t, opts.help + '.title');
          main.appendChild(t);
        }
        li.appendChild(main);
        var tools = el('div', 'lg-file-acts');
        var up = btn('ps-ib lg-mini', ic('up'), { 'aria-label': 'Move ' + f.name + ' up', title: 'Move up' }, function () { if (i) { state.files.splice(i - 1, 0, state.files.splice(i, 1)[0]); draw(); opts.onChange(); } });
        up.disabled = i === 0;
        var dn = btn('ps-ib lg-mini', ic('down'), { 'aria-label': 'Move ' + f.name + ' down', title: 'Move down' }, function () { if (i < state.files.length - 1) { state.files.splice(i + 1, 0, state.files.splice(i, 1)[0]); draw(); opts.onChange(); } });
        dn.disabled = i === state.files.length - 1;
        var rm = btn('ps-ib lg-mini', ic('x'), { 'aria-label': 'Remove ' + f.name, title: 'Remove' }, function () { state.files.splice(i, 1); draw(); opts.onChange(); });
        tools.appendChild(up); tools.appendChild(dn); tools.appendChild(rm);
        li.appendChild(tools);
        list.appendChild(li);
      });
    }
    draw();
    wrap.redraw = draw;
    wrap.addOne = addOne;
    return wrap;
  }
  function posGroup(value, onPick, helpId, withCustom) {
    var w = el('div', 'lg-pos');
    help(w, helpId);
    var grid = ui.posPicker(value === 'custom' ? '' : value, function (v) { if (custom) custom.setAttribute('aria-pressed', 'false'); onPick(v); });
    w.appendChild(grid);
    var custom = null;
    if (withCustom) {
      custom = btn('btn btn-sm lg-custom', 'Custom', { 'aria-pressed': String(value === 'custom'), 'data-lg-pos': 'custom' }, function () {
        custom.setAttribute('aria-pressed', 'true');
        [].forEach.call(grid.querySelectorAll('[data-v]'), function (x) { x.setAttribute('aria-checked', 'false'); });
        onPick('custom');
      });
      help(custom, helpId + '-custom');
      w.appendChild(custom);
    }
    return w;
  }
  function colorRow(label, colors, value, onPick, helpId) {
    var box = el('div', 'lg-color');
    help(box, helpId);
    box.appendChild(el('h4', 'ps-eyebrow lg-label', esc(label)));
    box.appendChild(ui.swatches(colors, value, onPick, true, { title: label, label: label }));
    return box;
  }

  /* =====================================================================
     Bates numbering
     ===================================================================== */
  var BKEY = 'le-legal-bates';
  var BS = Object.assign({ prefix: 'ABC', suffix: '', start: 1, digits: 6, continuous: true, position: 'br', x: 50, y: 96, marginX: 28, marginY: 20, font: 'Inter', bold: true, size: 10, color: '#111111', box: true }, lsGet(BKEY, {}) || {});
  BS.files = []; BS.result = null;
  function batesSettings() { var o = {}; ['prefix', 'suffix', 'start', 'digits', 'continuous', 'position', 'x', 'y', 'marginX', 'marginY', 'font', 'bold', 'size', 'color', 'box'].forEach(function (k) { o[k] = BS[k]; }); return o; }
  function saveBates() { lsSet(BKEY, batesSettings()); }
  function ranges() {
    var n = BS.start, out = [];
    BS.files.forEach(function (f) { if (!BS.continuous) n = BS.start; var first = n; n += f.pages || 0; out.push(f.pages ? [L.batesLabel(first, BS), L.batesLabel(n - 1, BS)] : null); });
    return out;
  }
  var BV = { pane: null, tok: {} };
  function buildBates(pane) {
    BV.pane = pane;
    var body = frame(pane, 'bates', 'Bates numbering', 'Number every page of one or many PDFs in sequence, and keep an index of the production.');
    var preview = el('div', 'lg-preview'), stage = el('div', 'lg-stage', '<p class="lg-stage-empty">Add a PDF to see the first page here.</p>'), cap = el('p', 'lg-cap');
    preview.appendChild(stage); preview.appendChild(cap);
    var sample = el('output', 'lg-sample');
    var refreshPreview = debounce(function () {
      var f = BS.files.filter(function (x) { return !x.error; })[0];
      if (!f) { stage.innerHTML = '<p class="lg-stage-empty">Add a PDF to see the first page here.</p>'; cap.textContent = ''; return; }
      cap.textContent = 'First page of ' + f.name;
      L.batesPreview(f.bytes, Object.assign(batesSettings(), { number: BS.start }), 0).then(function (b) { return paint(stage, b, BV.tok); }).catch(function (e) { stage.innerHTML = '<p class="lg-stage-empty">' + esc((e && e.message) || 'No preview') + '</p>'; });
    }, 260);
    function changed(noPreview) {
      BS.result = null; saveBates();
      sample.textContent = L.batesLabel(BS.start, BS) + '  …  ' + L.batesLabel(BS.start + Math.max(0, total() - 1), BS);
      files.redraw();
      results.innerHTML = '';
      run.querySelector('span').textContent = BS.files.length > 1 ? 'Number ' + plural(BS.files.length, 'file') : 'Number the pages';
      run.disabled = !BS.files.some(function (f) { return !f.error; });
      if (!noPreview) refreshPreview();
    }
    function total() { return BS.files.reduce(function (s, f) { return s + (f.pages || 0); }, 0); }

    var s1 = section('1. Files', 'legal.bates.files');
    var files = fileList(BS, { help: 'legal.bates.files', label: 'Files to number', empty: 'Add the PDFs of the production, in order.', onChange: function () { changed(); },
      meta: function (f, i) { var r = ranges()[i]; return r ? r[0] + ' – ' + r[1] : ''; } });
    s1.appendChild(files);
    body.appendChild(s1);

    var s2 = section('2. Number', 'legal.bates.format');
    var row = el('div', 'lg-grid lg-grid-2');
    var pre = input('text', BS.prefix, { maxlength: '40', 'data-lg-b': 'prefix' }); pre.addEventListener('input', function () { BS.prefix = pre.value; changed(); });
    var st = input('number', BS.start, { min: '0', inputmode: 'numeric', 'data-lg-b': 'start' }); st.addEventListener('input', function () { BS.start = Math.max(0, parseInt(st.value, 10) || 0); changed(); });
    var dg = input('number', BS.digits, { min: '1', max: '12', inputmode: 'numeric', 'data-lg-b': 'digits' }); dg.addEventListener('input', function () { BS.digits = Math.min(12, Math.max(1, parseInt(dg.value, 10) || 6)); changed(); });
    var su = input('text', BS.suffix, { maxlength: '40', 'data-lg-b': 'suffix' }); su.addEventListener('input', function () { BS.suffix = su.value; changed(); });
    row.appendChild(field('Prefix', pre, 'lg-b-pre', 'legal.bates.prefix'));
    row.appendChild(field('First number', st, 'lg-b-start', 'legal.bates.start'));
    row.appendChild(field('Digits', dg, 'lg-b-dig', 'legal.bates.digits'));
    row.appendChild(field('Suffix', su, 'lg-b-suf', 'legal.bates.suffix'));
    s2.appendChild(row);
    var sw = el('div', 'lg-samplebox', '<span>Runs</span>'); sw.appendChild(sample); s2.appendChild(sw);
    var seqBox = el('div', 'lg-field'); help(seqBox, 'legal.bates.sequence');
    seqBox.appendChild(el('h4', 'ps-eyebrow lg-label', 'Across several files'));
    var seq = ui.seg([['on', 'Continuous'], ['off', 'Restart per file']], BS.continuous ? 'on' : 'off', function (v) { BS.continuous = v === 'on'; changed(true); });
    seq.classList.add('lg-seg');
    seqBox.appendChild(seq);
    s2.appendChild(seqBox);
    body.appendChild(s2);

    var s3 = section('3. Place', 'legal.bates.place');
    var customBox = el('div', 'lg-sub');
    s3.appendChild(posGroup(BS.position, function (v) { BS.position = v; customBox.hidden = v !== 'custom'; changed(); }, 'legal.bates.position', true));
    customBox.hidden = BS.position !== 'custom';
    help(customBox, 'legal.bates.custom');
    customBox.appendChild(ui.slider('Across (centre)', 0, 100, 1, BS.x, function (v) { return v + '%'; }, function (v) { BS.x = v; changed(); }));
    customBox.appendChild(ui.slider('Down (centre)', 0, 100, 1, BS.y, function (v) { return v + '%'; }, function (v) { BS.y = v; changed(); }));
    s3.appendChild(customBox);
    var mBox = el('div', 'lg-sub'); help(mBox, 'legal.bates.margins');
    mBox.appendChild(ui.slider('Side margin', 0, 108, 1, BS.marginX, function (v) { return v + ' pt'; }, function (v) { BS.marginX = v; changed(); }));
    mBox.appendChild(ui.slider('Top or bottom margin', 0, 108, 1, BS.marginY, function (v) { return v + ' pt'; }, function (v) { BS.marginY = v; changed(); }));
    s3.appendChild(mBox);
    body.appendChild(s3);

    var s4 = section('4. Look', 'legal.bates.look');
    var fsel = ui.selectEl(L.fonts.map(function (f) { return [f.id, f.label]; }), BS.font);
    fsel.setAttribute('data-lg-b', 'font');
    fsel.addEventListener('change', function () { BS.font = fsel.value; fontNote.hidden = !/^(Helvetica|Courier|Times)$/.test(BS.font); changed(); });
    s4.appendChild(field('Font', fsel, 'lg-b-font', 'legal.bates.font'));
    var fontNote = note('Built-in fonts are not embedded in the file. Court systems that require PDF/A reject them; pick an embedded font.', 'ps-warn');
    fontNote.hidden = !/^(Helvetica|Courier|Times)$/.test(BS.font);
    s4.appendChild(fontNote);
    s4.appendChild(help(ui.toggle('Bold', BS.bold, function (v) { BS.bold = v; changed(); }), 'legal.bates.bold'));
    s4.appendChild(help(ui.slider('Size', 6, 24, 0.5, BS.size, function (v) { return v + ' pt'; }, function (v) { BS.size = v; changed(); }), 'legal.bates.size'));
    s4.appendChild(colorRow('Colour', [['#111111', 'Black'], ['#1B2A4A', 'Navy'], ['#9B1C1C', 'Red'], ['#1D4ED8', 'Blue'], ['#505050', 'Grey']], BS.color, function (c) { BS.color = c; changed(); }, 'legal.bates.color'));
    s4.appendChild(help(ui.toggle('White box behind the number', BS.box, function (v) { BS.box = v; changed(); }, 'Keeps it readable over text, photos and dark pages'), 'legal.bates.box'));
    body.appendChild(s4);

    var s5 = section('Preview', 'legal.bates.preview', 'lg-sec-preview');
    s5.appendChild(preview);
    body.appendChild(s5);

    var run = btn('btn btn-primary btn-block lg-run', ic('hash') + '<span>Number the pages</span>', { 'data-lg-run': 'bates' }, runBates);
    help(run, 'legal.bates.run');
    body.appendChild(run);
    var results = el('div', 'lg-results');
    results.setAttribute('aria-live', 'polite');
    body.appendChild(results);

    async function runBates() {
      var list = BS.files.filter(function (f) { return !f.error; });
      if (!list.length) return;
      var res = await job('Numbering pages', function (pr) { return L.bates(list.map(function (f) { return { name: f.name, bytes: f.bytes }; }), Object.assign(batesSettings(), { onProgress: pr })); });
      if (!res) return;
      BS.result = res;
      showResult(res);
      deliver(res);
    }
    function deliver(res) {
      if (res.files.length === 1) download(res.files[0].bytes, safeName(L.batesName(res.files[0])));
      else {
        var csv = new TextEncoder().encode(L.batesIndexCsv(res));
        var z = res.files.map(function (f) { return { name: safeName(L.batesName(f)), data: f.bytes }; }).concat([{ name: 'Bates index.csv', data: csv }]);
        download(LE.zip(z), 'Bates ' + res.files[0].first + '-' + res.files[res.files.length - 1].last + '.zip');
      }
    }
    function showResult(res) {
      results.innerHTML = '';
      var card = el('div', 'lg-card lg-card-ok', ic('pass') + '<div><strong>' + esc(plural(res.files.reduce(function (s, f) { return s + f.pages; }, 0), 'page') + ' numbered, ' + res.files[0].first + ' to ' + res.files[res.files.length - 1].last) + '</strong><p>' + esc(res.files.length > 1 ? 'The numbered PDFs and the index are in one zip file.' : 'The numbered PDF was downloaded. Your original is unchanged.') + '</p></div>');
      results.appendChild(card);
      var t = el('table', 'lg-table');
      t.innerHTML = '<caption class="ps-sr">Production index</caption><thead><tr><th scope="col">File</th><th scope="col">First</th><th scope="col">Last</th><th scope="col">Pages</th></tr></thead>';
      var tb = el('tbody');
      res.files.forEach(function (f) { var tr = el('tr'); tr.innerHTML = '<td>' + esc(f.name) + '</td><td>' + esc(f.first) + '</td><td>' + esc(f.last) + '</td><td>' + f.pages + '</td>'; tb.appendChild(tr); });
      t.appendChild(tb);
      var scroll = el('div', 'lg-table-wrap'); scroll.appendChild(t); results.appendChild(scroll);
      var acts = el('div', 'lg-row');
      acts.appendChild(help(btn('btn', ic('table') + '<span>Index (CSV, opens in Excel)</span>', { 'data-lg-csv': 'bates' }, function () { download(new Blob([L.batesIndexCsv(res)], { type: 'text/csv;charset=utf-8' }), 'Bates index ' + res.files[0].first + '.csv'); }), 'legal.bates.index'));
      acts.appendChild(btn('btn btn-ghost', PS.icon('download') + '<span>Download again</span>', null, function () { deliver(res); }));
      results.appendChild(acts);
    }
    changed();
    if (!BS.files.length && S.pages.length && !buildBates.auto) {
      buildBates.auto = true;
      openDocument().then(function (doc) { if (doc && !BS.files.length) files.addOne(doc.name, doc.bytes); }).catch(function () {});
    }
  }

  /* =====================================================================
     Exhibits
     ===================================================================== */
  var EKEY = 'le-legal-exhibits';
  var ES = Object.assign({ scheme: 'letters', start: 'A', prefix: '', party: 'plaintiff', partyText: '', caseNo: '', caption: '', color: 'yellow', stamp: 'first', position: 'br', scale: 1, slips: true, mode: 'bundle', toc: true, title: 'Index of Exhibits', paper: /^en-US/i.test(navigator.language || '') ? 'letter' : 'a4', bates: false, batesPrefix: '' }, lsGet(EKEY, {}) || {});
  ES.files = []; ES.date = L.isoDate(); ES.view = 'stamp';
  function exPlan() {
    return {
      items: ES.files.filter(function (f) { return !f.error; }).map(function (f) { return { name: f.name, bytes: f.bytes, title: f.title }; }),
      scheme: ES.scheme, start: ES.scheme === 'numbers' ? (parseInt(ES.start, 10) || 1) : (String(ES.start || 'A').toUpperCase().replace(/[^A-Z]/g, '') || 'A'), prefix: ES.prefix,
      party: ES.party, partyText: ES.partyText, caseNo: ES.caseNo, caption: ES.caption, date: niceDate(ES.date), color: ES.color, stamp: ES.stamp, position: ES.position,
      scale: ES.scale, slips: ES.slips, mode: ES.mode, toc: ES.toc, title: ES.title, paper: ES.paper, bates: ES.bates ? { prefix: ES.batesPrefix, start: 1, digits: 6, position: ES.position === 'br' ? 'bc' : 'br', size: 9, font: 'Inter' } : null
    };
  }
  function saveEx() { var o = {}; ['scheme', 'start', 'prefix', 'party', 'partyText', 'caseNo', 'caption', 'color', 'stamp', 'position', 'scale', 'slips', 'mode', 'toc', 'title', 'paper', 'bates', 'batesPrefix'].forEach(function (k) { o[k] = ES[k]; }); lsSet(EKEY, o); }
  var EV = { tok: {} };
  function buildExhibits(pane) {
    var body = frame(pane, 'exhibits', 'Exhibits and bundle', 'Stamp each exhibit, put a slip-sheet before it, and merge them in order with an index and bookmarks.');
    function label(i) { var p = exPlan(); return 'Exhibit ' + L.exhibitLabel(i, { scheme: p.scheme, start: p.start, prefix: p.prefix }); }
    var preview = el('div', 'lg-preview'), stage = el('div', 'lg-stage', '<p class="lg-stage-empty">Add an exhibit to see it here.</p>');
    var refresh = debounce(function () {
      var p = exPlan(), f = p.items[0];
      if (!f) { stage.innerHTML = '<p class="lg-stage-empty">Add an exhibit to see it here.</p>'; return; }
      var which = ES.view === 'slip' && ES.slips ? 'slip' : 'stamp';
      L.exhibitPreview(Object.assign({ index: 0 }, f), p, which).then(function (b) { return paint(stage, b, EV.tok); }).catch(function (e) { stage.innerHTML = '<p class="lg-stage-empty">' + esc((e && e.message) || 'No preview') + '</p>'; });
    }, 260);
    function changed(noPreview) { saveEx(); files.redraw(); results.innerHTML = ''; run.disabled = !exPlan().items.length; runLabel(); if (!noPreview) refresh(); }

    var s1 = section('1. Exhibits, in order', 'legal.ex.files');
    var files = fileList(ES, { help: 'legal.ex.files', label: 'Exhibits', addLabel: 'Add exhibits', empty: 'Add one PDF per exhibit, in the order they should appear.', titles: true, lead: function (f, i) { return label(i).replace('Exhibit ', ''); },
      onChange: function (typing) { changed(typing && ES.view !== 'slip'); } });
    s1.appendChild(files);
    body.appendChild(s1);

    var s2 = section('2. Labels', 'legal.ex.labels');
    var schemeBox = el('div', 'lg-field'); help(schemeBox, 'legal.ex.scheme');
    schemeBox.appendChild(el('h4', 'ps-eyebrow lg-label', 'Numbering'));
    var startIn = input('text', ES.start, { maxlength: '6', 'data-lg-e': 'start' });
    var sc = ui.seg([['letters', 'A, B, C'], ['numbers', '1, 2, 3']], ES.scheme, function (v) { ES.scheme = v; ES.start = v === 'numbers' ? '1' : 'A'; startIn.value = ES.start; changed(); });
    sc.classList.add('lg-seg');
    schemeBox.appendChild(sc);
    s2.appendChild(schemeBox);
    var r2 = el('div', 'lg-grid lg-grid-2');
    startIn.addEventListener('input', function () { ES.start = startIn.value; changed(); });
    var prefIn = input('text', ES.prefix, { maxlength: '12', placeholder: 'e.g. PX-', 'data-lg-e': 'prefix' });
    prefIn.addEventListener('input', function () { ES.prefix = prefIn.value; changed(); });
    r2.appendChild(field('Start at', startIn, 'lg-e-start', 'legal.ex.start'));
    r2.appendChild(field('Prefix (optional)', prefIn, 'lg-e-prefix', 'legal.ex.prefix'));
    s2.appendChild(r2);
    var partySel = ui.selectEl([['plaintiff', 'Plaintiff'], ['defendant', 'Defendant'], ['joint', 'Joint'], ['petitioner', 'Petitioner'], ['respondent', 'Respondent'], ['claimant', 'Claimant'], ['government', 'Government'], ['none', 'None (just “Exhibit”)'], ['custom', 'Your own words']], ES.party);
    partySel.setAttribute('data-lg-e', 'party');
    var partyIn = input('text', ES.partyText, { maxlength: '40', placeholder: "e.g. RESPONDENT NO. 2'S", 'aria-label': 'Party wording' });
    partyIn.hidden = ES.party !== 'custom';
    partySel.addEventListener('change', function () {
      ES.party = partySel.value; partyIn.hidden = ES.party !== 'custom';
      var auto = { plaintiff: 'yellow', defendant: 'blue', joint: 'white' }[ES.party];
      if (auto && ['yellow', 'blue', 'white'].indexOf(ES.color) >= 0) { ES.color = auto; if (colors.setValue) colors.setValue(L.stickerColors[auto]); }
      changed();
    });
    partyIn.addEventListener('input', function () { ES.partyText = partyIn.value; changed(); });
    var pf = field('Party', partySel, 'lg-e-party', 'legal.ex.party'); pf.appendChild(partyIn);
    s2.appendChild(pf);
    var r3 = el('div', 'lg-grid lg-grid-2');
    var caseIn = input('text', ES.caseNo, { maxlength: '60', placeholder: '2:26-cv-01234', 'data-lg-e': 'case' });
    caseIn.addEventListener('input', function () { ES.caseNo = caseIn.value; changed(); });
    var dateIn = input('date', ES.date, { 'data-lg-e': 'date' });
    dateIn.addEventListener('input', function () { ES.date = dateIn.value; changed(); });
    r3.appendChild(field('Case number', caseIn, 'lg-e-case', 'legal.ex.case'));
    r3.appendChild(field('Date', dateIn, 'lg-e-date', 'legal.ex.date'));
    s2.appendChild(r3);
    var capIn = input('text', ES.caption, { maxlength: '90', placeholder: 'e.g. Northwind Capital v. Maison Ardent', 'data-lg-e': 'caption' });
    capIn.addEventListener('input', function () { ES.caption = capIn.value; changed(); });
    s2.appendChild(field('Case name (optional)', capIn, 'lg-e-caption', 'legal.ex.caption'));
    var SC = L.stickerColors;
    var colors = ui.swatches([[SC.yellow, 'Yellow'], [SC.blue, 'Blue'], [SC.white, 'White'], [SC.green, 'Green'], [SC.pink, 'Pink'], [SC.lilac, 'Lilac']], SC[ES.color] || ES.color, function (c) {
      var named = Object.keys(SC).filter(function (k) { return SC[k].toLowerCase() === c.toLowerCase(); })[0];
      ES.color = named || c; changed();
    }, true, { title: 'Sticker colour', label: 'Sticker colour' });
    var cbox = el('div', 'lg-color'); help(cbox, 'legal.ex.color');
    cbox.appendChild(el('h4', 'ps-eyebrow lg-label', 'Sticker colour'));
    cbox.appendChild(colors);
    s2.appendChild(cbox);
    body.appendChild(s2);

    var s3 = section('3. Stamps and slip-sheets', 'legal.ex.stamps');
    var stampBox = el('div', 'lg-field'); help(stampBox, 'legal.ex.stamp');
    stampBox.appendChild(el('h4', 'ps-eyebrow lg-label', 'Exhibit stamp'));
    var sg = ui.seg([['first', 'First page'], ['every', 'Every page'], ['none', 'None']], ES.stamp, function (v) { ES.stamp = v; posBox.hidden = v === 'none'; changed(); });
    sg.classList.add('lg-seg');
    stampBox.appendChild(sg);
    s3.appendChild(stampBox);
    var posBox = el('div', 'lg-sub');
    posBox.hidden = ES.stamp === 'none';
    posBox.appendChild(posGroup(ES.position, function (v) { ES.position = v; changed(); }, 'legal.ex.position', false));
    posBox.appendChild(help(ui.slider('Stamp size', 0.7, 1.6, 0.05, ES.scale, function (v) { return Math.round(v * 100) + '%'; }, function (v) { ES.scale = v; changed(); }), 'legal.ex.size'));
    s3.appendChild(posBox);
    s3.appendChild(help(ui.toggle('Slip-sheet before each exhibit', ES.slips, function (v) { ES.slips = v; viewSeg.hidden = !v; if (!v) ES.view = 'stamp'; changed(); }, 'A page that says “Exhibit A” on its own'), 'legal.ex.slips'));
    body.appendChild(s3);

    var s4 = section('4. Output', 'legal.ex.output');
    var modeBox = el('div', 'lg-field'); help(modeBox, 'legal.ex.mode');
    var md = ui.seg([['bundle', 'One bundle'], ['separate', 'Separate files']], ES.mode, function (v) { ES.mode = v; bundleBox.hidden = v !== 'bundle'; changed(true); });
    md.classList.add('lg-seg');
    modeBox.appendChild(md);
    s4.appendChild(modeBox);
    var bundleBox = el('div', 'lg-sub');
    bundleBox.hidden = ES.mode !== 'bundle';
    bundleBox.appendChild(help(ui.toggle('Index with page numbers', ES.toc, function (v) { ES.toc = v; titleF.hidden = !v; changed(true); }, 'A contents page at the front; each line links to its exhibit'), 'legal.ex.toc'));
    var titleIn = input('text', ES.title, { maxlength: '90', 'data-lg-e': 'title' });
    titleIn.addEventListener('input', function () { ES.title = titleIn.value; saveEx(); });
    var titleF = field('Index title', titleIn, 'lg-e-title', 'legal.ex.title'); titleF.hidden = !ES.toc;
    bundleBox.appendChild(titleF);
    var paperSel = ui.selectEl([['letter', 'US Letter'], ['a4', 'A4'], ['legal', 'US Legal']], ES.paper);
    paperSel.addEventListener('change', function () { ES.paper = paperSel.value; saveEx(); });
    bundleBox.appendChild(field('Index page size', paperSel, 'lg-e-paper', 'legal.ex.paper'));
    var batesIn = input('text', ES.batesPrefix, { maxlength: '30', placeholder: 'e.g. SMITH', 'aria-label': 'Bates prefix for the bundle' });
    batesIn.hidden = !ES.bates;
    batesIn.addEventListener('input', function () { ES.batesPrefix = batesIn.value; saveEx(); });
    bundleBox.appendChild(help(ui.toggle('Bates numbers on the bundle', ES.bates, function (v) { ES.bates = v; batesIn.hidden = !v; saveEx(); }, 'Every page after the index, from 000001'), 'legal.ex.bates'));
    bundleBox.appendChild(batesIn);
    s4.appendChild(bundleBox);
    body.appendChild(s4);

    var s5 = section('Preview', 'legal.ex.preview', 'lg-sec-preview');
    var viewSeg = ui.seg([['stamp', 'Stamped page'], ['slip', 'Slip-sheet']], ES.view, function (v) { ES.view = v; refresh(); });
    viewSeg.classList.add('lg-seg', 'lg-seg-sm');
    viewSeg.hidden = !ES.slips;
    s5.appendChild(viewSeg);
    s5.appendChild(preview);
    preview.appendChild(stage);
    body.appendChild(s5);

    var run = btn('btn btn-primary btn-block lg-run', ic('stamp') + '<span>Build the bundle</span>', { 'data-lg-run': 'exhibits' }, runEx);
    help(run, 'legal.ex.run');
    function runLabel() { run.querySelector('span').textContent = ES.mode === 'bundle' ? 'Build the bundle' : 'Stamp ' + plural(exPlan().items.length || 0, 'exhibit'); }
    body.appendChild(run);
    var results = el('div', 'lg-results'); results.setAttribute('aria-live', 'polite');
    body.appendChild(results);

    async function runEx() {
      var p = exPlan();
      if (!p.items.length) return;
      var res = await job(p.mode === 'bundle' ? 'Building the bundle' : 'Stamping exhibits', function (pr) { return L.exhibits(p, { onProgress: pr }); });
      if (!res) return;
      results.innerHTML = '';
      if (res.mode === 'bundle') {
        var name = safeName((p.caseNo ? p.caseNo + ' ' : '') + (p.title || 'Exhibits')) + '.pdf';
        download(res.bytes, name);
        results.appendChild(el('div', 'lg-card lg-card-ok', ic('pass') + '<div><strong>' + esc('Bundle of ' + plural(p.items.length, 'exhibit') + ', ' + plural(res.report.pages, 'page')) + '</strong><p>' + esc('Downloaded as ' + name + '. Bookmarks open each exhibit; the index lines are links.') + '</p></div>'));
        if (res.report.toc.length) {
          var t = el('table', 'lg-table');
          t.innerHTML = '<caption class="ps-sr">Index of the bundle</caption><thead><tr><th scope="col">Exhibit</th><th scope="col">Description</th><th scope="col">Page</th></tr></thead>';
          var tb = el('tbody');
          res.report.toc.forEach(function (r) { var tr = el('tr'); tr.innerHTML = '<td>' + esc(r.exhibit) + '</td><td>' + esc(r.title) + '</td><td>' + r.page + '</td>'; tb.appendChild(tr); });
          t.appendChild(tb);
          var w = el('div', 'lg-table-wrap'); w.appendChild(t); results.appendChild(w);
        }
        results.appendChild(btn('btn btn-ghost', PS.icon('download') + '<span>Download again</span>', null, function () { download(res.bytes, name); }));
      } else {
        var z = res.files.map(function (f) { return { name: safeName(f.name), data: f.bytes }; });
        if (z.length === 1) download(res.files[0].bytes, z[0].name); else download(LE.zip(z), 'Exhibits.zip');
        results.appendChild(el('div', 'lg-card lg-card-ok', ic('pass') + '<div><strong>' + esc(plural(z.length, 'exhibit') + ' stamped') + '</strong><p>' + esc(z.length > 1 ? 'They are in one zip file, one PDF per exhibit.' : 'Downloaded as ' + z[0].name + '.') + '</p></div>'));
      }
    }
    changed();
    if (!ES.files.length && S.pages.length && !buildExhibits.auto) {
      buildExhibits.auto = true;
      openDocument().then(function (doc) { if (doc && !ES.files.length) files.addOne(doc.name, doc.bytes); }).catch(function () {});
    }
  }

  /* =====================================================================
     Redaction log
     ===================================================================== */
  var RV = { pane: null };
  function buildLog(pane) {
    RV.pane = pane;
    var body = frame(pane, 'redactlog', 'Redaction log', 'For each redaction: the page, where it is, why it was made and a note. Export it for a privilege log, the court or opposing counsel.');
    if (!LOG) { body.appendChild(note('The log is not available on this copy.')); return; }
    if (!LOG.header.date) LOG.header.date = niceDate(L.isoDate());
    var all = LOG.list(), applied = all.filter(function (e) { return e.status === 'applied'; }), waiting = all.length - applied.length;

    var s1 = section('Who and when', 'legal.log.header');
    var docIn = input('text', LOG.header.document || S.name || '', { maxlength: '160', 'data-lg-l': 'document' });
    docIn.addEventListener('input', function () { LOG.header.document = docIn.value; });
    s1.appendChild(field('Document', docIn, 'lg-l-doc', 'legal.log.document'));
    var r = el('div', 'lg-grid lg-grid-2');
    var whoIn = input('text', LOG.header.preparedBy, { maxlength: '120', placeholder: 'Your name', autocomplete: 'name', 'data-lg-l': 'who' });
    whoIn.addEventListener('input', function () { LOG.header.preparedBy = whoIn.value; });
    var whenIn = input('text', LOG.header.date, { maxlength: '60', 'data-lg-l': 'date' });
    whenIn.addEventListener('input', function () { LOG.header.date = whenIn.value; });
    r.appendChild(field('Prepared by', whoIn, 'lg-l-who', 'legal.log.who'));
    r.appendChild(field('Date', whenIn, 'lg-l-date', 'legal.log.date'));
    s1.appendChild(r);
    body.appendChild(s1);

    var s2 = section('Redactions', 'legal.log.entries');
    var summary = el('p', 'lg-summary', esc(all.length ? plural(applied.length, 'redaction') + ' applied' + (waiting ? ', ' + plural(waiting, 'box', 'boxes') + ' not applied yet' : '') : 'No redactions yet.'));
    summary.setAttribute('role', 'status');
    s2.appendChild(summary);
    if (!all.length) {
      s2.appendChild(note('Mark what to hide in Protect (draw boxes or Find sensitive data) or with the Redact tool in Edit. Each box appears here, and is logged when the redaction is applied.'));
      s2.appendChild(help(btn('btn', PS.icon('shield') + '<span>Open Protect, Redact</span>', { 'data-lg-protect': '1' }, goProtect), 'legal.log.apply'));
    }
    if (waiting) {
      var w = el('div', 'lg-card lg-card-warn', ic('warn') + '<div><strong>' + esc(plural(waiting, 'box', 'boxes') + ' not applied yet') + '</strong><p>Nothing is removed until you apply them. Only applied redactions go into the exported log.</p></div>');
      s2.appendChild(w);
      s2.appendChild(help(btn('btn', PS.icon('shield') + '<span>Apply in Protect: Redact and verify</span>', { 'data-lg-protect': '1' }, goProtect), 'legal.log.apply'));
    }
    if (all.length) {
      var bulk = el('div', 'lg-bulk'); help(bulk, 'legal.log.bulk');
      var bsel = reasonSelect('', 'Reason for every redaction without one');
      var bgo = btn('btn btn-sm', 'Apply', null, function () { if (!bsel.value) return; LOG.list().forEach(function (e) { if (!e.reason) LOG.setMeta(e.id, { reason: bsel.value }); }); buildLog(pane); });
      bulk.appendChild(field('Reason for all without one', bsel, 'lg-l-bulk'));
      bulk.appendChild(bgo);
      s2.appendChild(bulk);
      var ul = el('ol', 'lg-log');
      all.forEach(function (e, i) {
        var li = el('li', 'lg-entry' + (e.status === 'applied' ? ' is-applied' : ''));
        li.setAttribute('data-lg-entry', e.id);
        var where = L.log.region(e.area, e.size);
        var stat = e.status === 'applied' ? (e.verified === true ? 'Removed · verified' : e.verified === false ? 'Removed · not verified' : 'Removed when saved') : 'Not applied yet';
        li.appendChild(el('div', 'lg-entry-top', '<span class="lg-entry-n">' + (i + 1) + '</span><span class="lg-entry-t"><strong>Page ' + e.page + (where ? ' · ' + esc(where) : '') + '</strong><small>' + esc(L.log.areaText(e.area) + ' · ' + e.source) + '</small></span><span class="lg-pill' + (e.status === 'applied' ? (e.verified === false ? ' is-bad' : ' is-ok') : '') + '">' + esc(stat) + '</span>'));
        var row = el('div', 'lg-entry-fields');
        var rs = reasonSelect(e.reason, 'Reason for redaction ' + (i + 1));
        rs.setAttribute('data-lg-reason', e.id);
        rs.addEventListener('change', function () { LOG.setMeta(e.id, { reason: rs.value }); });
        var nt = input('text', e.note, { maxlength: '500', placeholder: 'Note (optional)', 'aria-label': 'Note for redaction ' + (i + 1), 'data-lg-note': e.id });
        nt.className = 'input';
        nt.addEventListener('input', function () { LOG.setMeta(e.id, { note: nt.value }); });
        row.appendChild(help(rs, 'legal.log.reason'));
        row.appendChild(help(nt, 'legal.log.note'));
        li.appendChild(row);
        ul.appendChild(li);
      });
      s2.appendChild(ul);
    }
    body.appendChild(s2);

    var s3 = el('details', 'le-fold ps-sec lg-sec');
    s3.setAttribute('data-le-fold', 'legal.log.reasons');
    s3.appendChild(help(el('summary', null, '<span class="le-fold-t">Reason codes</span>'), 'legal.log.reasons'));
    var rl = el('ul', 'lg-reasons');
    LOG.reasons.forEach(function (rr, i) {
      var li = el('li', 'lg-reason', '<code>' + esc(rr.code) + '</code><span>' + esc(rr.label) + '</span>');
      li.appendChild(btn('ps-ib lg-mini', ic('x'), { 'aria-label': 'Remove reason ' + rr.label, title: 'Remove' }, function () { var l = LOG.reasons.slice(); l.splice(i, 1); if (l.length) LOG.setReasons(l); buildLog(pane); }));
      rl.appendChild(li);
    });
    s3.appendChild(rl);
    var addRow = el('div', 'lg-grid lg-grid-code');
    var cIn = input('text', '', { maxlength: '12', placeholder: 'Code', 'aria-label': 'New reason code' });
    var lIn = input('text', '', { maxlength: '60', placeholder: 'e.g. Joint defence privilege', 'aria-label': 'New reason label' });
    addRow.appendChild(cIn); addRow.appendChild(lIn);
    addRow.appendChild(btn('btn btn-sm', PS.icon('plus') + '<span>Add</span>', { 'data-lg-addreason': '1' }, function () {
      if (!cIn.value.trim() || !lIn.value.trim()) { say('Type a short code and what it means.'); return; }
      LOG.setReasons(LOG.reasons.concat([{ code: cIn.value.trim(), label: lIn.value.trim() }])); buildLog(pane);
    }));
    s3.appendChild(addRow);
    s3.appendChild(btn('btn btn-ghost btn-sm', 'Back to the standard list', null, function () { LOG.resetReasons(); buildLog(pane); }));
    body.appendChild(s3);

    var s4 = section('Export', 'legal.log.export');
    s4.appendChild(note('The log lists where and why content was removed. It never contains the removed text itself.'));
    var acts = el('div', 'lg-row');
    var csvB = btn('btn btn-primary', ic('table') + '<span>CSV (Excel)</span>', { 'data-lg-export': 'csv' }, function () {
      var snap = LOG.snapshot();
      if (!snap.entries.length) { say('Apply the redactions first; only applied ones are logged.'); return; }
      download(new Blob([L.log.csv(snap)], { type: 'text/csv;charset=utf-8' }), safeName('Redaction log - ' + base(snap.header.document || 'document')) + '.csv');
    });
    var pdfB = btn('btn', PS.icon('file') + '<span>PDF table</span>', { 'data-lg-export': 'pdf' }, async function () {
      var snap = LOG.snapshot();
      if (!snap.entries.length) { say('Apply the redactions first; only applied ones are logged.'); return; }
      var b = await job('Making the log', function () { return L.log.pdf(snap); });
      if (b) download(b, safeName('Redaction log - ' + base(snap.header.document || 'document')) + '.pdf');
    });
    acts.appendChild(help(csvB, 'legal.log.csv'));
    acts.appendChild(help(pdfB, 'legal.log.pdf'));
    csvB.disabled = pdfB.disabled = !applied.length;
    s4.appendChild(acts);
    body.appendChild(s4);
  }
  function reasonSelect(value, label) {
    var opts = [['', 'Choose a reason']].concat(LOG.reasons.map(function (r) { return [r.code, r.code + ' · ' + r.label]; }));
    if (value && !LOG.reasons.some(function (r) { return r.code === value; })) opts.push([value, value]);
    var s = ui.selectEl(opts, value || '');
    s.setAttribute('aria-label', label);
    return s;
  }
  function goProtect() {
    var M = LE.modules;
    var open = function () { PS.openPanel('security'); if (PS.security && PS.security.go) PS.security.go('redact'); };
    if (M && M.need) M.need('security').then(open, function () { say('Protect did not download. Check your connection and try again.'); }); else open();
  }
  if (LOG) LOG.on(function () { if (RV.pane && S.panel === 'redactlog' && !RV.pane.hidden) buildLog(RV.pane); });

  /* =====================================================================
     PDF/A
     ===================================================================== */
  var AS = { src: null, check: null, fix: null, rerender: true, attachments: true };
  function buildPdfa(pane) {
    var body = frame(pane, 'pdfa', 'PDF/A check', 'Court e-filing systems and archives often ask for PDF/A. See what stops this file from being PDF/A-2b, and fix what can be fixed here.');
    var honest = el('div', 'lg-card lg-card-info', PS.icon('info') + '<div><strong>A best-effort check, not a certified validator</strong><p>It looks for the problems that most often block PDF/A-2b. Before you file, confirm with a validator such as veraPDF (free and open source) or your court’s own checker.</p></div>');
    help(honest, 'legal.pdfa.about');
    body.appendChild(honest);

    var s1 = section('1. The file', 'legal.pdfa.source');
    var srcLine = el('p', 'lg-summary', esc(AS.src ? AS.src.name : 'No file chosen yet.'));
    s1.appendChild(srcLine);
    var row = el('div', 'lg-row');
    var useCur = btn('btn', PS.icon('file') + '<span>The open document</span>', { 'data-lg-pdfa': 'current' }, async function () {
      var doc = await job('Preparing the open document', function () { return openDocument(); });
      if (doc) { AS.src = doc; AS.check = AS.fix = null; await runCheck(); }
    });
    useCur.disabled = !S.pages.length;
    var pick = btn('btn btn-ghost', PS.icon('filePlus') + '<span>Choose a PDF</span>', { 'data-lg-pdfa': 'pick' }, function () {
      PS.pickFiles('.pdf,application/pdf', false).then(async function (f) { if (!f[0]) return; AS.src = { name: f[0].name, bytes: await readFile(f[0]) }; AS.check = AS.fix = null; await runCheck(); });
    });
    row.appendChild(help(useCur, 'legal.pdfa.current'));
    row.appendChild(help(pick, 'legal.pdfa.pick'));
    s1.appendChild(row);
    body.appendChild(s1);

    async function runCheck() {
      var r = await job('Checking for PDF/A-2b', function () { return L.pdfa.check(AS.src.bytes); });
      if (r) AS.check = r;
      buildPdfa(pane);
    }
    if (AS.check) {
      var c = AS.check, s2 = section('2. What we found', 'legal.pdfa.report');
      s2.appendChild(el('div', 'lg-card ' + (c.ok ? 'lg-card-ok' : 'lg-card-warn'), ic(c.ok ? 'pass' : 'warn') + '<div><strong>' + esc(c.ok ? 'No PDF/A-2b blockers found' : plural(c.blockers, 'problem') + ' block PDF/A-2b') + '</strong><p>' + esc((c.claims ? 'The file says it is PDF/A-' + c.claims.part + (c.claims.conformance || '').toLowerCase() + '. ' : '') + (c.ok ? 'Confirm with a validator before filing.' : c.items.filter(function (x) { return x.severity === 'blocker' && x.fixable; }).length + ' of them can be fixed here.')) + '</p></div>'));
      s2.appendChild(report(c.items));
      body.appendChild(s2);
      if (!c.encrypted && (c.blockers || c.warnings)) {
        var s3 = section('3. Fix what can be fixed', 'legal.pdfa.fixsec');
        var fontItem = c.items.filter(function (x) { return x.id === 'fonts' && x.severity === 'blocker'; })[0];
        if (fontItem) s3.appendChild(help(ui.toggle('Redraw pages with missing fonts', AS.rerender, function (v) { AS.rerender = v; }, plural((fontItem.pages || []).length, 'page') + ' become a picture of the page, so their text can no longer be selected or searched'), 'legal.pdfa.rerender'));
        if (c.items.some(function (x) { return x.id === 'attachments'; })) s3.appendChild(help(ui.toggle('Remove attached files', AS.attachments, function (v) { AS.attachments = v; }), 'legal.pdfa.attachments'));
        s3.appendChild(note('Also added: XMP metadata that names PDF/A-2b, an sRGB colour profile (output intent) and a file identifier. Scripts and automatic actions are removed. Your original file is not changed.'));
        var fixB = btn('btn btn-primary btn-block lg-run', ic('wand') + '<span>Fix and download</span>', { 'data-lg-run': 'pdfa' }, async function () {
          var out = await job('Making a PDF/A-2b copy', function (pr) { return L.pdfa.fix(AS.src.bytes, { rerender: AS.rerender, removeAttachments: AS.attachments, onProgress: pr }); });
          if (!out) return;
          AS.fix = out;
          download(out, safeName(base(AS.src.name) + ' (PDF-A)') + '.pdf');
          buildPdfa(pane);
        });
        help(fixB, 'legal.pdfa.fix');
        s3.appendChild(fixB);
        body.appendChild(s3);
      }
      if (AS.fix) {
        var a = AS.fix.report.after, s4 = section('After fixing', 'legal.pdfa.after');
        s4.appendChild(el('div', 'lg-card ' + (a.ok ? 'lg-card-ok' : 'lg-card-warn'), ic(a.ok ? 'pass' : 'warn') + '<div><strong>' + esc(a.ok ? 'The copy passes this check' : plural(a.blockers, 'problem') + ' could not be fixed here') + '</strong><p>' + esc((AS.fix.report.rerendered.length ? plural(AS.fix.report.rerendered.length, 'page') + ' were redrawn as pictures. ' : '') + 'Downloaded. Confirm with a validator before filing.') + '</p></div>'));
        s4.appendChild(report(a.items.filter(function (x) { return x.severity !== 'pass'; })));
        s4.appendChild(btn('btn btn-ghost', PS.icon('download') + '<span>Download again</span>', null, function () { download(AS.fix, safeName(base(AS.src.name) + ' (PDF-A)') + '.pdf'); }));
        body.appendChild(s4);
      }
    } else if (!AS.src && S.pages.length && !buildPdfa.auto) {
      buildPdfa.auto = true;
      openDocument().then(function (doc) { if (doc && !AS.src) { AS.src = doc; runCheck(); } }).catch(function () {});
    }
  }
  function report(items) {
    var ul = el('ul', 'lg-checks');
    var order = { blocker: 0, warning: 1, pass: 2 };
    items.slice().sort(function (a, b) { return order[a.severity] - order[b.severity]; }).forEach(function (x) {
      var li = el('li', 'lg-check is-' + x.severity, ic(x.severity === 'pass' ? 'pass' : x.severity === 'blocker' ? 'block' : 'warn') + '<div><strong>' + esc(x.title) + (x.severity !== 'pass' ? '<span class="lg-pill' + (x.fixable ? ' is-ok' : '') + '">' + (x.fixable ? 'Fixable here' : 'Not fixable here') + '</span>' : '') + '</strong>' + (x.detail ? '<small>' + esc(x.detail) + '</small>' : '') + '</div>');
      li.setAttribute('data-lg-check', x.id);
      ul.appendChild(li);
    });
    return ul;
  }

  /* =====================================================================
     Compare (the Office kit's Compare two versions)
     ===================================================================== */
  function buildCompare(pane) {
    var body = frame(pane, 'compare', 'Compare versions', 'Every changed word, amount and date between two versions of a document, with a page-by-page picture view and a report you can send.');
    var s = section('Two versions', 'legal.compare.about');
    s.appendChild(note('Pick the earlier and the later version. Changes are listed by page; a PDF report of the changes can be saved. Scanned pages are compared as pictures.'));
    var go = btn('btn btn-primary btn-block lg-run', ic('compare') + '<span>Compare two versions</span>', { 'data-lg-run': 'compare' }, openCompare);
    help(go, 'legal.compare.open');
    s.appendChild(go);
    body.appendChild(s);
    if (!buildCompare.auto) { buildCompare.auto = true; setTimeout(openCompare, 0); }
  }
  function openCompare() {
    var M = LE.modules;
    var open = function () { if (PS.office && PS.office.open && !PS.office.__leStub) PS.office.open('compare'); else if (PS.office && PS.office.open) PS.office.open('compare'); };
    if (M && M.need) M.need('office').then(open, function () { say('Compare did not download. Check your connection and try again.'); }); else open();
  }

  /* ---------- registration ---------- */
  var SPECS = {
    bates: { title: 'Bates numbering', icon: 'hash', build: buildBates, noDoc: true },
    exhibits: { title: 'Exhibits', icon: 'stamp', build: buildExhibits, noDoc: true },
    redactlog: { title: 'Redaction log', icon: 'redact', build: buildLog, noDoc: true, show: function (pane) { buildLog(pane); } },
    pdfa: { title: 'PDF/A check', icon: 'checklist', build: buildPdfa, noDoc: true },
    compare: { title: 'Compare versions', icon: 'compare', build: buildCompare, noDoc: true }
  };
  Object.keys(SPECS).forEach(function (id) {
    var sp = SPECS[id];
    PS.panels[id] = { title: sp.title, icon: sp.icon, tone: 'sapphire', snap: 'full', noDoc: sp.noDoc, desc: 'Legal pack', build: sp.build, show: sp.show };
  });
  PS.legal = { state: { bates: BS, exhibits: ES, pdfa: AS }, open: function (id) { PS.openPanel(id); }, ids: Object.keys(SPECS) };
})(window);

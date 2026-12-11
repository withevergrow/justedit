/* JustEdit: PDF tools for agents. ES2018 IIFE, no network.

   1. LE.pdfAgent.run(action, files, opts) -> { ok, action, outputs: [{ name, bytes, pages }], report }
      The PDF Studio's own functions, bytes in, bytes out: info, merge, split, extract, delete, rotate, compress, fill,
      watermark, sign, protect, unlock, ocr. One implementation for the command line and MCP (tools/le-cli page-adapter
      loads this file in its headless engine) and for agent mode in the PDF Studio.

   2. window.LEPdfAgent: agent mode in the PDF Studio (/pdf-studio/), so a person can watch and undo what an assistant does
      to the PDF they have open. begin() asks the person once ("Let an assistant work on this PDF?"); every change is one
      step in the studio's own Undo, and a bar at the bottom names it with "Undo this change" and "Stop assistant".
      docs/AGENT-GUIDE.md "PDF Studio". */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pdfAgent && global.LEPdfAgent && !global.LEPdfAgent.__stub) return;
  var d = global.document;

  var ACTIONS = ['info', 'merge', 'split', 'extract', 'delete', 'rotate', 'compress', 'fill', 'watermark', 'sign', 'protect', 'unlock', 'ocr'];
  var HERE = (function () {
    var el = d && d.querySelector('script[src*="le-pdf-agent.js"]');
    if (el) return el.src.replace(/le-pdf-agent\.js.*$/, '');
    var r = (d && d.documentElement.getAttribute('data-root')) || '../';
    return (r.charAt(r.length - 1) === '/' ? r : r + '/') + 'assets/js/';
  })();
  function E(code, message, p) { return Object.assign(new Error(message), { code: code, path: p || '' }); }
  function need(file, ok) { return ok() ? Promise.resolve() : Promise.resolve(LE.lazy(HERE + file)); }
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }
  function pageCount(bytes) {
    return global.PDFLib.PDFDocument.load(bytes.slice(0), { ignoreEncryption: true, updateMetadata: false }).then(function (doc) { return doc.getPageCount(); }, function () { return null; });
  }
  /* "1,3-5" or "2-end" (pages from 1) -> [0, 2, 3, 4] */
  function pageList(spec, n) {
    if (Array.isArray(spec)) return spec.map(function (v) { return (v | 0) - 1; });
    var out = [];
    String(spec).split(',').forEach(function (part) {
      var m = /^\s*(\d+)\s*(?:-\s*(\d+|end)\s*)?$/.exec(part);
      if (!m) throw E('invalid', '"pages" is a list like "1,3-5" or "2-end" (pages count from 1).', '/pages');
      var a = +m[1], b = m[2] == null ? a : m[2] === 'end' ? n : +m[2];
      for (var i = a; i <= Math.min(b, n); i++) out.push(i - 1);
    });
    return out;
  }
  function plain(r) { try { return JSON.parse(JSON.stringify(r || {}, function (k, v) { return v instanceof Uint8Array || (typeof Blob !== 'undefined' && v instanceof Blob) ? undefined : v; })); } catch (e) { return {}; } }

  /* A signature (a picture, or typed text drawn in a handwriting font) on one page. x, y, w in PDF points from the top left. */
  function sign(bytes, image, o, report) {
    if (!image && !o.text) return Promise.reject(E('invalid', 'sign needs "text" (drawn as a handwritten signature) or a signature picture (PNG or JPEG) as the second input.', '/text'));
    var pic = image ? Promise.resolve(u8(image)) : Promise.resolve(LE.pdf.signatureFromText(String(o.text).slice(0, 80), o.font, o.color || '#1a2a6c')).then(function (cv) {
      return new Promise(function (res) { cv.toBlob(function (bl) { bl.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }); }, 'image/png'); });
    });
    return Promise.all([pic, global.PDFLib.PDFDocument.load(bytes.slice(0), { updateMetadata: false })]).then(function (got) {
      var img = got[0], doc = got[1], isPng = img[0] === 0x89 && img[1] === 0x50;
      if (!isPng && !(img[0] === 0xFF && img[1] === 0xD8)) throw E('invalid', 'The signature picture must be a PNG or JPEG.', '/inputs/1');
      return (isPng ? doc.embedPng(img) : doc.embedJpg(img)).then(function (em) {
        var pages = doc.getPages(), n = pages.length, pi = o.page == null || o.page === 'last' ? n - 1 : (o.page | 0) - 1;
        if (pi < 0 || pi >= n) throw E('invalid', 'The PDF has ' + n + ' page' + (n === 1 ? '' : 's') + '; "page" counts from 1 (or "last").', '/page');
        var pg = pages[pi], sz = pg.getSize(), w = o.w != null ? Number(o.w) : Math.min(180, sz.width * 0.3), h = w * em.height / em.width;
        var x = o.x != null ? Number(o.x) : sz.width - w - 48, y = o.y != null ? Number(o.y) : sz.height - h - 64;
        pg.drawImage(em, { x: x, y: sz.height - y - h, width: w, height: h });
        report.signed = { page: pi + 1, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
        return doc.save();
      });
    });
  }

  /* files: [{ name, bytes }] (bytes: Uint8Array or ArrayBuffer). */
  function run(action, files, o) {
    o = o || {};
    files = (files || []).map(function (f) { return { name: f.name || 'document.pdf', bytes: u8(f.bytes) }; });
    if (ACTIONS.indexOf(action) < 0) return Promise.reject(E('invalid', 'Unknown PDF action "' + String(action).slice(0, 40) + '". Actions: ' + ACTIONS.join(', ') + '.', '/action'));
    if (!files.length) return Promise.reject(E('invalid', 'Give at least one PDF.', '/inputs'));
    if (action === 'merge' && files.length < 2) return Promise.reject(E('invalid', 'merge needs two or more PDFs, in the order you want them.', '/inputs'));
    if (action !== 'merge' && action !== 'sign' && action !== 'info' && files.length > 1) return Promise.reject(E('invalid', action + ' takes one PDF. Merge them first if you need one file.', '/inputs'));
    var one = files[0].bytes, report = {};
    function single(b, name) { return [{ name: name, bytes: b }]; }
    return need('le-pdf.js', function () { return LE.pdf && LE.pdf.split; }).then(function () { return LE.pdf.ready(); }).then(function () {
      switch (action) {
        case 'info':
          return need('le-pdf-forms.js', function () { return LE.pdfForms; }).then(function () {
            return Promise.all(files.map(function (f) {
              return Promise.all([pageCount(f.bytes), LE.pdfForms.readFields(f.bytes).then(null, function () { return null; }),
                global.PDFLib.PDFDocument.load(f.bytes.slice(0), { ignoreEncryption: true, updateMetadata: false }).then(function (x) { return x.isEncrypted; }, function () { return null; })]).then(function (got) {
                var fl = got[1] && (got[1].fields || got[1]) || [];
                if (!Array.isArray(fl)) fl = [];
                return { name: f.name, bytes: f.bytes.length, pages: got[0], encrypted: got[2] === true, fields: fl.slice(0, 500).map(function (x) { return { name: x.name, type: x.type, value: x.value, options: x.options, page: x.page }; }) };
              });
            }));
          }).then(function (list) { report.files = list; return []; });
        case 'merge':
          return files.slice(1).reduce(function (p, f) { return p.then(function (acc) { return LE.pdf.insert(acc, f.bytes); }); }, Promise.resolve(one)).then(function (b) { return single(b, 'merged.pdf'); });
        case 'split':
          if (o.pages == null) return Promise.reject(E('invalid', 'split needs "pages": ranges from 1, one file per range, e.g. "1-3,4-6" or "each" for one file per page.', '/pages'));
          return pageCount(one).then(function (n) { return LE.pdf.split(one, o.pages === 'each' ? Array.from({ length: n }, function (_, i) { return [i + 1]; }) : o.pages); })
            .then(function (parts) { return parts.map(function (b, i) { return { name: 'part-' + (i + 1) + '.pdf', bytes: b }; }); });
        case 'extract':
          if (o.pages == null) return Promise.reject(E('invalid', 'extract needs "pages": e.g. "2,5-7" (pages count from 1).', '/pages'));
          return LE.pdf.extract(one, String(o.pages)).then(function (b) { return single(b, 'extract.pdf'); });
        case 'delete':
          if (o.pages == null) return Promise.reject(E('invalid', 'delete needs "pages": e.g. "1,3" (pages count from 1).', '/pages'));
          return pageCount(one).then(function (n) { return LE.pdf.deletePages(one, pageList(o.pages, n)); }).then(function (b) { return single(b, 'deleted.pdf'); });
        case 'rotate':
          return pageCount(one).then(function (n) { return LE.pdf.rotate(one, o.angle == null ? 90 : Number(o.angle), o.pages == null ? null : pageList(o.pages, n)); }).then(function (b) { return single(b, 'rotated.pdf'); });
        case 'compress':
          return need('le-pdf-bulk.js', function () { return LE.pdfBulk && LE.pdfBulk.compress; }).then(function () {
            var co = { allowRaster: o.allowRaster === true, stripMetadata: o.stripMetadata !== false };
            if (o.targetBytes) co.targetBytes = Number(o.targetBytes); else co.preset = o.preset || 'email';
            return LE.pdfBulk.compress(one, co);
          }).then(function (r) { report = r.report || {}; return single(r.bytes, 'compressed.pdf'); });
        case 'fill':
          if (!o.values || typeof o.values !== 'object') return Promise.reject(E('invalid', 'fill needs "values": { "field name": "value" }. List the fields with the info action.', '/values'));
          return LE.pdf.fillForm(one, o.values, { flatten: o.flatten === true }).then(function (b) { report = b.report || {}; return single(b, 'filled.pdf'); });
        case 'watermark':
          if (!o.text) return Promise.reject(E('invalid', 'watermark needs "text".', '/text'));
          return LE.pdf.watermark(one, { text: String(o.text).slice(0, 200), opacity: o.opacity, rotation: o.rotation, size: o.size, color: o.color, tiled: o.tiled === true }).then(function (b) { return single(b, 'watermarked.pdf'); });
        case 'sign':
          return sign(one, files[1] ? files[1].bytes : null, o, report).then(function (b) { return single(b, 'signed.pdf'); });
        case 'protect':
          if (!o.password) return Promise.reject(E('invalid', 'protect needs "password": the password to open the PDF.', '/password'));
          return need('le-pdf-bulk.js', function () { return LE.pdfBulk && LE.pdfBulk.protect; }).then(function () { return LE.pdfBulk.protect(one, { userPassword: String(o.password), ownerPassword: o.ownerPassword ? String(o.ownerPassword) : undefined }); }).then(function (b) { return single(b, 'protected.pdf'); });
        case 'unlock':
          if (o.password == null) return Promise.reject(E('invalid', 'unlock needs "password".', '/password'));
          return need('le-pdf-bulk.js', function () { return LE.pdfBulk && LE.pdfBulk.unlock; }).then(function () { return LE.pdfBulk.unlock(one, String(o.password)); }).then(function (b) { return single(b, 'unlocked.pdf'); }, function (e) {
            throw e && e.code === 'password' ? E('invalid', 'That password does not open this PDF.', '/password') : e;
          });
        case 'ocr':
          return need('le-pdf-ocr.js', function () { return LE.ocr && LE.ocr.makeSearchable; }).then(function () {
            return LE.ocr.makeSearchable(one, { lang: o.lang || 'eng', pages: o.pages ? pageList(o.pages, 100000).map(function (i) { return i + 1; }) : undefined, confirmed: o.download === true });
          }).then(function (b) {
            report = b.report || {};
            /* Per-page totals by default; the recognised lines (with boxes) only with fullReport. */
            if (!o.fullReport && Array.isArray(report.pages)) {
              report = Object.assign({}, report, { pages: report.pages.map(function (pg) { return { page: pg.page, words: pg.words, uncertain: pg.uncertain, confidence: pg.confidence, weak: pg.weak, engine: pg.engine, tier: pg.tier, ms: pg.ms }; }) });
              report.words = report.pages.reduce(function (n, pg) { return n + (pg.words || 0); }, 0);
              report.note = 'Per-page totals. fullReport: true (CLI --full-report) adds the recognised lines and their boxes.';
            }
            return single(b, 'searchable.pdf');
          }, function (e) {
            if (e && e.code === 'needs-download') throw E('model-missing', 'The text recognition files are not on this device yet. Command line: justedit models pull --for pdf-ocr. Otherwise pass "download": true.', '/download');
            throw e;
          });
      }
    }).then(function (outs) {
      return Promise.all(outs.map(function (x) {
        var b = u8(x.bytes);
        return pageCount(b).then(function (n) { return { name: x.name, bytes: b, pages: n }; });
      })).then(function (list) { return { ok: true, action: action, outputs: list, report: plain(report) }; });
    });
  }
  LE.pdfAgent = { ACTIONS: ACTIONS, run: run, pageList: pageList };

  /* ================================================================ agent mode in the PDF Studio */
  if (!d || !global.PS) return;
  var PS = global.PS;
  var STUDIO = ['info', 'merge', 'extract', 'delete', 'rotate', 'compress', 'fill', 'watermark', 'sign', 'ocr'];
  var LABEL = { merge: 'Added pages from another PDF', extract: 'Kept only some pages', delete: 'Deleted pages', rotate: 'Rotated pages', compress: 'Made the file smaller', fill: 'Filled in the form', watermark: 'Added a watermark', sign: 'Signed', ocr: 'Made the text searchable' };
  var session = null, files = {}, fileN = 0, bar = null, asking = null;

  function res(o) { return Object.assign({ protocol: 1, session: session ? { name: session.name, task: session.task } : null }, o); }
  function fail(code, message, extra) { return res(Object.assign({ ok: false, code: code, message: message }, extra || {})); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, ' ').slice(0, n || 80); }

  /* The bar: who is working, the last change, and the person's two buttons. */
  function showBar(text, entry) {
    if (!bar) {
      bar = d.createElement('div');
      bar.className = 'ps-agentbar';
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      var phone = PS.isPhone && PS.isPhone();
      bar.style.cssText = 'position:fixed;left:50%;bottom:' + (phone ? 'calc(120px + env(safe-area-inset-bottom, 0px))' : '64px') + ';transform:translateX(-50%);z-index:60;display:flex;flex-wrap:' + (phone ? 'wrap' : 'nowrap') + ';gap:8px;align-items:center;width:max-content;max-width:calc(100vw - 32px);padding:10px 12px;border-radius:12px;background:var(--surface,var(--bg,#fff));color:var(--text,inherit);border:1px solid var(--line,rgba(0,0,0,.18));box-shadow:0 8px 28px rgba(0,0,0,.18);font-size:14px';
      bar.innerHTML = '<span data-agent-orb hidden style="flex:none"></span><span data-agent-text style="flex:1 1 ' + (phone ? '100%' : 'auto') + ';min-width:0;padding:0 4px"></span>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-agent-undo>Undo this change</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-agent-stop>Stop assistant</button>';
      bar.querySelector('[data-agent-undo]').addEventListener('click', function () { personUndo(); });
      bar.querySelector('[data-agent-stop]').addEventListener('click', function () { stop('The person stopped the assistant'); });
      d.body.appendChild(bar);
    }
    bar.querySelector('[data-agent-text]').textContent = text;
    var orb = bar.querySelector('[data-agent-orb]');
    orb.hidden = !session;
    orb.style.display = session ? '' : 'none';
    if (session && LE.fb && LE.fb.think && !orb.firstChild) LE.fb.think(orb, '', 18);   /* the thinking orb */
    var u = bar.querySelector('[data-agent-undo]');
    u.hidden = !entry;
    bar._entry = entry || null;
    bar.querySelector('[data-agent-stop]').hidden = !session;
  }
  function hideBar() { if (bar) { bar.remove(); bar = null; } }
  function topEntry() { var H = PS.H; return H && H.undo.length ? H.undo[H.undo.length - 1] : null; }
  function personUndo() {
    if (!bar || !bar._entry) return;
    if (topEntry() !== bar._entry) { PS.say('Something changed after this. Use Undo at the top to step back.', 4200); return; }
    var entry = bar._entry;
    PS.undo();
    var who = session ? session.name : 'The assistant';
    if (session) session.undone.push(entry.label || 'change');
    showBar('You undid the last change by ' + who + '.', null);
  }
  function stop(reason) {
    if (!session) return;
    var who = session.name;
    session = null;
    showBar(who + ' stopped. ' + (reason === 'The person stopped the assistant' ? 'You stopped the assistant.' : ''), null);
    setTimeout(function () { if (!session) hideBar(); }, 6000);
  }

  function ask(name, task) {
    var body = d.createElement('div');
    body.innerHTML = '<p></p><p class="ps-note">It works on this device and uploads nothing. Each change it makes is one step you can undo, and you can stop it at any time.</p>';
    body.firstChild.textContent = name + (task ? ' wants to: ' + task : ' wants to work on this PDF.');
    return PS.dialog({ title: 'Let an assistant work on this PDF?', body: body, ok: 'Allow', cancel: 'Not now' });
  }

  var API = {
    protocol: 1,
    help: function () {
      return res({ ok: true, methods: {
        'begin({ name, task })': 'Asks the person once ("Let an assistant work on this PDF?"). Call it first; everything else needs it.',
        'state()': 'The open PDF: name, pages, form fields, whether it is locked, and what the person undid.',
        'run(action, opts)': 'Changes the open PDF as one undo step the person can see and undo: ' + STUDIO.filter(function (a) { return a !== 'info'; }).join(', ') + '. info reads only. Pages count from 1.',
        'file(blobOrDataUrl, name)': 'Keeps a PDF or picture for merge (opts.files) or sign (opts.image): answers "file:1".',
        'open(blobOrDataUrl, name)': 'Opens a PDF when none is open.',
        'export({ download })': 'The PDF as it is now: { dataUrl } or the person\'s normal download.',
        'undo()': 'Takes back your last change if nothing came after it.',
        'end({ summary })': 'Ends the session; the person sees the summary.'
      }, actions: {
        sign: { example: { text: 'Ana Silva', page: 'last' }, fields: 'text (drawn in a handwriting font) or image ("file:1", a PNG or JPEG); page (from 1, or "last"), x, y, w in PDF points from the top left.' },
        fill: { example: { values: { name: 'Ana Silva' }, flatten: false }, fields: 'values by field name (state().fields); true / false for check boxes.' },
        merge: { example: { files: ['file:1'] }, fields: 'PDFs added after the open one, in order.' },
        extract: { example: { pages: '1-3' }, fields: 'Keeps only these pages.' },
        delete: { example: { pages: '2' } }, rotate: { example: { angle: 90, pages: '1' } },
        watermark: { example: { text: 'DRAFT', opacity: 0.15, tiled: true } },
        compress: { example: { preset: 'email' }, fields: 'preset email, 2mb, 500kb, lossless; or targetBytes; allowRaster.' },
        ocr: { example: { lang: 'eng' } }
      }, notes: 'protect, unlock and split make files, not a change to the open PDF: use the command line or MCP (pdf_tools). Never press Allow, Not now, Undo this change or Stop assistant yourself.' });
    },
    begin: function (o) {
      o = o || {};
      var name = clean(o.name || 'An assistant', 40), task = clean(o.task, 120);
      if (session) { session.task = task || session.task; return Promise.resolve(res({ ok: true, already: true })); }
      if (asking) return asking;
      asking = ask(name, task).then(function (yes) {
        asking = null;
        if (!yes) return fail('consent', 'The person chose Not now. Ask in chat before trying again.');
        session = { name: name, task: task, changes: [], undone: [] };
        showBar(name + ' is working on this PDF' + (task ? ': ' + task : '') + '.', null);
        return res({ ok: true });
      });
      return asking;
    },
    end: function (o) {
      if (!session) return Promise.resolve(fail('no-session', 'There is no session to end.'));
      var who = session.name, sum = clean(o && o.summary, 240);
      session = null;
      showBar(who + ' is done' + (sum ? ': ' + sum : '.'), null);
      setTimeout(function () { if (!session) hideBar(); }, 12000);
      return Promise.resolve(res({ ok: true }));
    },
    file: function (src, name) {
      var n = 'file:' + (++fileN);
      files[n] = { src: src, name: name || n };
      return n;
    },
    state: function () {
      if (!session) return Promise.resolve(fail('no-session', 'Call begin() first.'));
      var S = PS.S;
      if (!S.pages.length) return Promise.resolve(res({ ok: true, open: false, message: 'No PDF is open. Ask the person to open one, or open(dataUrl, name).', undone: session.undone.slice() }));
      return PS.buildPdf({}).then(function (bytes) { return run('info', [{ name: S.name, bytes: bytes }]); }).then(function (r) {
        var f = r.report.files[0];
        return res({ ok: true, open: true, name: S.name, pages: f.pages, fields: f.fields, encrypted: f.encrypted, changes: session.changes.slice(), undone: session.undone.slice() });
      }, function (e) { return fail(e.code || 'invalid', String((e && e.message) || e)); });
    },
    open: function (src, name) {
      if (!session) return Promise.resolve(fail('no-session', 'Call begin() first.'));
      if (PS.S.pages.length) return Promise.resolve(fail('invalid', 'A PDF is already open. Use run("merge", { files }) to add pages.'));
      return bytesOf(src).then(function (b) {
        var file = new File([b], clean(name || 'document.pdf', 80), { type: 'application/pdf' });
        return PS.addFiles([file]);
      }).then(function (n) { return n ? res({ ok: true, pages: n }) : fail('invalid', 'That did not open as a PDF.'); });
    },
    run: function (action, o) {
      o = o || {};
      if (!session) return Promise.resolve(fail('no-session', 'Call begin() first; the person is asked once.'));
      if (STUDIO.indexOf(action) < 0) return Promise.resolve(fail(ACTIONS.indexOf(action) >= 0 ? 'unsupported' : 'invalid', ACTIONS.indexOf(action) >= 0 ? action + ' makes a separate file, so it is not a change to the open PDF here. Use the command line or MCP (pdf_tools), or ask the person to use Save.' : 'Unknown action "' + clean(action, 30) + '". Here: ' + STUDIO.join(', ') + '.'));
      var S = PS.S;
      if (!S.pages.length) return Promise.resolve(fail('no-document', 'No PDF is open. Ask the person to open one, or open(dataUrl, name).'));
      var extra = [];
      return PS.buildPdf({}).then(function (bytes) {
        var list = [{ name: S.name, bytes: bytes }];
        if (action === 'merge') extra = [].concat(o.files || []);
        if (action === 'sign' && o.image) extra = [o.image];
        return Promise.all(extra.map(function (ref) { return bytesOf(files[ref] ? files[ref].src : ref).then(function (b) { return { name: files[ref] ? files[ref].name : 'file.pdf', bytes: b }; }); })).then(function (more) {
          return run(action, list.concat(more), o);
        });
      }).then(function (r) {
        if (action === 'info') return res({ ok: true, report: r.report });
        var out = r.outputs[0];
        return LE.pdf.open(out.bytes, { name: S.name }).then(function (doc) {
          PS.registerDoc(doc, S.name);
          var refs = PS.refsFor(doc), label = (LABEL[action] || action) + ' (' + session.name + ')';
          PS.commitPages(function () { S.pages.splice.apply(S.pages, [0, S.pages.length].concat(refs)); }, label);
          var entry = topEntry();
          var what = action === 'sign' && r.report.signed ? 'Signed page ' + r.report.signed.page : action === 'fill' ? 'Filled in ' + Object.keys(o.values || {}).length + ' field' + (Object.keys(o.values || {}).length === 1 ? '' : 's') : LABEL[action];
          session.changes.push({ action: action, label: what });
          showBar(session.name + ': ' + what + '.', entry);
          return res({ ok: true, action: action, pages: out.pages, bytes: out.bytes.length, report: r.report, undo: 'The person can undo it; you can with undo().' });
        });
      }).then(null, function (e) { return fail(e.code || 'invalid', String(e && e.message || e).slice(0, 300), e.path ? { path: e.path } : null); });
    },
    undo: function () {
      if (!session) return Promise.resolve(fail('no-session', 'Call begin() first.'));
      if (!bar || !bar._entry || topEntry() !== bar._entry) return Promise.resolve(fail('conflict', 'Your last change is not the latest step any more (the person changed something after it). Change it back with another action instead.'));
      PS.undo();
      showBar(session.name + ' undid its last change.', null);
      return Promise.resolve(res({ ok: true }));
    },
    export: function (o) {
      if (!session) return Promise.resolve(fail('no-session', 'Call begin() first.'));
      if (o && o.download) return Promise.resolve(PS.save(false)).then(function (b) { return b ? res({ ok: true, downloaded: true }) : fail('invalid', 'Nothing was saved.'); });
      return PS.buildPdf({}).then(function (b) {
        return new Promise(function (r) { var fr = new FileReader(); fr.onload = function () { r(res({ ok: true, bytes: b.length, dataUrl: fr.result })); }; fr.readAsDataURL(new Blob([b], { type: 'application/pdf' })); });
      });
    }
  };
  function bytesOf(src) {
    if (src instanceof Uint8Array || src instanceof ArrayBuffer) return Promise.resolve(u8(src));
    if (typeof Blob !== 'undefined' && src instanceof Blob) return src.arrayBuffer().then(u8);
    if (typeof src === 'string' && /^data:[\w/+.-]+;base64,/.test(src)) {
      var bin = global.atob(src.slice(src.indexOf(',') + 1)), b = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return Promise.resolve(b);
    }
    return Promise.reject(E('invalid', 'Give a Blob, bytes, a data: URI, or a "file:N" reference from file(). Web addresses are not fetched.', '/files'));
  }
  global.LEPdfAgent = API;
})(typeof window !== 'undefined' ? window : this);

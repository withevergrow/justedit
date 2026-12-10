/* JustEdit "Convert PDF to anything" page (convert-pdf/): a PDF to Word, Excel, CSV, PowerPoint, JPG/PNG images or text.
   Word, Excel, CSV and PowerPoint use the PDF Studio's own converter (LE.pdfToOffice in le-pdf-to-office.js, with
   LE.pdfDocs for borderless tables); images and text use pdf.js directly. Nothing loads until a PDF is chosen, and nothing
   leaves the device: every library is a file of this site. pdf.js is always opened with isEvalSupported: false.
   "All options in the PDF Studio" hands the chosen PDF over (LE.handoff, as Convert to PDF does) and opens
   pdf-studio/?from=convert&panel=export-office&job=<word|excel|ppt>. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var d = global.document;
  var MAX_BYTES = 300 * 1024 * 1024;
  var MAX_SIDE = 8000, MAX_PIXELS = 40e6;   /* canvas caps for page images */

  var TARGETS = {
    word: { label: 'Word', job: 'word' },
    excel: { label: 'Excel', job: 'excel' },
    csv: { label: 'CSV', job: 'excel' },
    ppt: { label: 'PowerPoint', job: 'ppt' },
    image: { label: 'images', job: null },
    text: { label: 'text', job: null }
  };

  var S = { file: null, bytes: null, pdf: null, pages: 0, busy: false, signal: null, last: null };
  var E = {};

  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function el(tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function root() { var r = d.documentElement.getAttribute('data-root') || ''; return r && r.charAt(r.length - 1) !== '/' ? r + '/' : r; }
  function say(msg, ms) { if (global.IT && IT.say) IT.say(msg, ms); }
  function size(n) { return global.IT && IT.formatBytes ? IT.formatBytes(n) : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function baseName(n) { return String(n || 'document').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 120) || 'document'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function cancelled() { var e = new Error('Cancelled'); e.cancelled = true; return e; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ---------- loading the libraries on first use ---------- */

  var scripts = {};
  function load(path) { return LE.lazy ? Promise.resolve(LE.lazy(root() + path)) : inject(root() + path); }
  function inject(src) {
    src = String(src);
    if (scripts[src]) return scripts[src];
    scripts[src] = new Promise(function (resolve, reject) {
      var s = d.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { delete scripts[src]; s.remove(); reject(new Error('Could not load ' + src)); };
      d.head.appendChild(s);
    });
    return scripts[src];
  }
  /* le-pdf-to-office.js and le-pdf-docs.js load their own helpers through LE.lazy (a full path from the page) */
  if (typeof LE.lazy !== 'function') LE.lazy = inject;

  function pdfjs() {
    if (global.pdfjsLib && global.pdfjsLib.getDocument) return Promise.resolve(global.pdfjsLib);
    return load('assets/vendor/pdf.min.js').then(function () {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = root() + 'assets/vendor/pdf.worker.min.js';
      return global.pdfjsLib;
    });
  }
  function zipLib() { return global.JSZip ? Promise.resolve(global.JSZip) : load('assets/vendor/jszip.min.js').then(function () { return global.JSZip; }); }
  function office() {
    if (LE.pdfToOffice) return Promise.resolve(LE.pdfToOffice);
    return pdfjs().then(zipLib).then(function () {
      /* borderless tables come from LE.pdfDocs; the converter still works without it */
      return load('assets/js/le-pdf-docs.js').catch(function () {});
    }).then(function () { return load('assets/js/le-pdf-to-office.js'); }).then(function () {
      if (!LE.pdfToOffice) throw new Error('The converter did not load.');
      return LE.pdfToOffice;
    });
  }

  /* ---------- options ---------- */

  function target() { var r = $('input[name="cvf-to"]:checked', E.tool); return r ? r.value : 'word'; }
  function opt(name) {
    var b = $('[data-opt="' + name + '"] [aria-pressed="true"]', E.opts);
    return b ? b.getAttribute('data-v') : null;
  }
  function syncTarget() {
    var t = target();
    $$('.cvf-target', E.tool).forEach(function (l) { l.classList.toggle('is-on', $('input', l).checked); });
    $$('.cvf-opt', E.opts).forEach(function (o) { o.hidden = o.getAttribute('data-for') !== t; });
    var label = t === 'image' ? (opt('format') === 'png' ? 'PNG images' : 'JPG images') : t === 'text' ? 'text' : TARGETS[t].label;
    E.goLabel.textContent = 'Convert to ' + label;
    var badge = $('.cvf-target input[value="image"] ~ .cv-badge', E.tool);
    if (badge) badge.textContent = opt('format') === 'png' ? 'PNG' : 'JPG';
    var job = TARGETS[t].job;
    E.studio.hidden = !job;
    if (job) E.studio.href = root() + 'pdf-studio/?panel=export-office&job=' + job;
    try { global.localStorage.setItem('le-cvf', JSON.stringify(saved())); } catch (e) {}
  }
  function saved() {
    var o = { to: target() };
    $$('[data-opt]', E.opts).forEach(function (g) { o[g.getAttribute('data-opt')] = opt(g.getAttribute('data-opt')); });
    return o;
  }
  function restore() {
    var o = null;
    try { o = JSON.parse(global.localStorage.getItem('le-cvf') || 'null'); } catch (e) {}
    var q = null;
    try { q = new URLSearchParams(global.location.search).get('to'); } catch (e) {}   /* ?to=word|excel|csv|ppt|image|text */
    if (o && typeof o === 'object') {
      Object.keys(o).forEach(function (k) {
        if (k === 'to' || typeof o[k] !== 'string') return;
        var g = $('[data-opt="' + k + '"]', E.opts);
        var b = g && $$('button', g).filter(function (x) { return x.getAttribute('data-v') === o[k]; })[0];
        if (b) $$('button', g).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
    }
    var to = q && TARGETS[q] ? q : o && TARGETS[o.to] ? o.to : null;
    if (to) { var r = $('input[name="cvf-to"][value="' + to + '"]', E.tool); if (r) r.checked = true; }
  }

  /* ---------- the PDF ---------- */

  function askPassword(wrong) {
    return new Promise(function (resolve) {
      var dlg = E.pw, input = $('#cvf-pw-in');
      $('#cvf-pw-msg').textContent = wrong ? 'That password did not open it. Try again.' : 'Type it to open the file on this device.';
      input.value = '';
      if (typeof dlg.showModal !== 'function') { resolve(global.prompt('This PDF has a password') || null); return; }
      dlg.returnValue = '';
      dlg.addEventListener('close', function done() {
        dlg.removeEventListener('close', done);
        var v = dlg.returnValue === 'ok' ? input.value : null;
        input.value = '';
        resolve(v);
      });
      dlg.showModal();
      input.focus();
    });
  }

  function openPdf(bytes) {
    return pdfjs().then(function (lib) {
      var task = lib.getDocument({ data: bytes.slice(0), isEvalSupported: false, isOffscreenCanvasSupported: false });
      var refused = false;
      task.onPassword = function (update, reason) {
        askPassword(reason === lib.PasswordResponses.INCORRECT_PASSWORD).then(function (pw) {
          if (pw == null) { refused = true; task.destroy(); } else update(pw);
        });
      };
      return task.promise.catch(function (err) {
        if (refused) throw cancelled();
        throw err;
      });
    });
  }

  function choose(file) {
    if (!file || S.busy) return;
    var isPdf = /\.pdf$/i.test(file.name || '') || file.type === 'application/pdf';
    if (!isPdf) { notPdf(file); return; }
    if (file.size > MAX_BYTES) { showError('That PDF is ' + size(file.size) + '. Files up to ' + size(MAX_BYTES) + ' convert here.', true); return; }
    var old = S.pdf;
    S.file = file; S.bytes = null; S.pdf = null; S.pages = 0; S.last = null;
    if (old) { try { old.destroy(); } catch (e) {} }
    E.result.hidden = true;
    E.name.textContent = file.name || 'document.pdf';
    E.meta.textContent = size(file.size) + ' · opening…';
    E.drop.hidden = true;
    E.chip.hidden = false;
    E.go.disabled = true;
    var mine = file;
    file.arrayBuffer().then(function (buf) {
      if (S.file !== mine) return null;
      S.bytes = new Uint8Array(buf);
      return openPdf(S.bytes);
    }).then(function (pdf) {
      if (!pdf) return;
      if (S.file !== mine) { try { pdf.destroy(); } catch (e) {} return; }
      S.pdf = pdf;
      S.pages = pdf.numPages;
      E.meta.textContent = size(file.size) + ' · ' + plural(pdf.numPages, 'page');
      E.go.disabled = false;
    }).catch(function (err) {
      if (S.file !== mine) return;
      S.file = null;
      E.chip.hidden = true;
      E.drop.hidden = false;
      if (err && err.cancelled) return;
      say(err && /password/i.test(err.name || '') ? 'The PDF could not be opened without its password.' : 'This file could not be opened as a PDF.', 4200);
    });
  }

  /* ---------- converting ---------- */

  function progress(done, total, label) {
    if (label) E.statusL.textContent = label;
    var f = total ? Math.max(0.04, Math.min(1, done / total)) : 0.08;
    E.bar.style.transform = 'scaleX(' + f.toFixed(3) + ')';
  }
  /* Keep what just changed in sight: on a phone the status and the result sit below the Convert button, off screen. */
  function reveal(node) {
    if (!node || node.hidden || !node.scrollIntoView) return;
    var r = node.getBoundingClientRect();
    var top = parseFloat(global.getComputedStyle(d.documentElement).scrollPaddingTop) || 72;
    if (r.top >= top && r.bottom <= global.innerHeight - 8) return;
    var calm = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({ block: r.height > global.innerHeight * 0.6 ? 'start' : 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }
  function busy(on) {
    S.busy = on;
    E.go.disabled = on || !S.pdf;
    E.status.hidden = !on;
    E.tool.classList.toggle('is-busy', on);
    $$('input[name="cvf-to"], [data-cvf="pick"], .cvf-opts button', E.tool).forEach(function (x) { x.disabled = on; });
    if (on) { progress(0, 0, 'Converting…'); reveal(E.status); }
  }

  function toOffice(t) {
    var opts = { format: t === 'csv' ? 'excel' : t, ocr: false, title: baseName(S.file.name), signal: S.signal, onProgress: progress };
    if (t === 'word') opts.word = { layout: opt('layout') === 'exact' ? 'exact' : 'editable' };
    if (t === 'excel') opts.excel = { format: 'xlsx', sheets: opt('sheets') === 'page' ? 'page' : 'table' };
    if (t === 'csv') opts.excel = { format: 'csv', csvSep: opt('sep') === 'tab' ? '\t' : opt('sep') === ';' ? ';' : ',', csvFiles: 'per-table' };
    if (t === 'ppt') opts.ppt = { slides: opt('slides') === 'picture-text' ? 'picture-text' : 'editable' };
    progress(0, 0, 'Loading the converter…');
    return office().then(function (X) {
      if (S.signal.aborted) throw cancelled();
      return X.convert(S.pdf, opts);
    }).then(function (res) {
      var r = res.report || {};
      var notes = [];
      var bits = [];
      if (r.tables) bits.push(plural(r.tables, 'table'));
      if (r.images) bits.push(plural(r.images, 'picture'));
      if (r.slides) bits.push(plural(r.slides, 'slide'));
      if (bits.length) notes.push(bits.join(' · '));
      if ((t === 'excel' || t === 'csv') && !r.tables) notes.push('No tables were found, so the text is laid out in rows.');
      return { blob: new Blob([res.bytes], { type: res.mime }), name: baseName(S.file.name) + '.' + res.ext, notes: notes, scanned: (r.scanned || []).length };
    });
  }

  function scaleFor(page, dpi) {
    var v = page.getViewport({ scale: 1 });
    var s = dpi / 72;
    s = Math.min(s, MAX_SIDE / Math.max(v.width, v.height), Math.sqrt(MAX_PIXELS / (v.width * v.height)));
    return Math.max(0.1, s);
  }
  function toImages() {
    var png = opt('format') === 'png', dpi = +opt('dpi') || 150;
    var type = png ? 'image/png' : 'image/jpeg', ext = png ? 'png' : 'jpg';
    var n = S.pages, pad = String(n).length < 2 ? 2 : String(n).length, files = [], base = baseName(S.file.name);
    var chain = Promise.resolve();
    for (var i = 1; i <= n; i++) {
      (function (i) {
        chain = chain.then(function () {
          if (S.signal.aborted) throw cancelled();
          progress(i - 1, n, 'Drawing page ' + i + ' of ' + n);
          return S.pdf.getPage(i);
        }).then(function (page) {
          var vp = page.getViewport({ scale: scaleFor(page, dpi) });
          var c = d.createElement('canvas');
          c.width = Math.max(1, Math.floor(vp.width));
          c.height = Math.max(1, Math.floor(vp.height));
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
            page.cleanup();
            return new Promise(function (res) { c.toBlob(res, type, png ? undefined : 0.9); });
          }).then(function (blob) {
            c.width = c.height = 0;
            if (!blob) throw new Error('A page could not be drawn.');
            files.push({ name: base + '-page-' + String(i).padStart(pad, '0') + '.' + ext, blob: blob });
          });
        });
      })(i);
    }
    return chain.then(function () {
      if (files.length === 1) return { blob: files[0].blob, name: files[0].name, notes: [] };
      progress(n, n, 'Packing ' + n + ' images');
      return zipLib().then(function (Z) {
        var z = new Z();
        files.forEach(function (f) { z.file(f.name, f.blob); });
        return z.generateAsync({ type: 'blob', compression: 'STORE' });
      }).then(function (zip) { return { blob: zip, name: base + '-' + ext + '.zip', notes: [plural(n, 'image') + ' in one ZIP'] }; });
    });
  }

  function toText() {
    var n = S.pages, out = [], chars = 0, empty = 0;
    var chain = Promise.resolve();
    for (var i = 1; i <= n; i++) {
      (function (i) {
        chain = chain.then(function () {
          if (S.signal.aborted) throw cancelled();
          progress(i - 1, n, 'Reading page ' + i + ' of ' + n);
          return S.pdf.getPage(i);
        }).then(function (page) {
          return page.getTextContent().then(function (tc) {
            var s = '';
            tc.items.forEach(function (it) { if (typeof it.str === 'string') { s += it.str; if (it.hasEOL) s += '\n'; } });
            s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
            if (!s) empty++;
            chars += s.length;
            out.push(s);
            page.cleanup();
            if (i % 10 === 0) return tick();
          });
        });
      })(i);
    }
    return chain.then(function () {
      if (!chars) { var e = new Error('notext'); e.noText = true; throw e; }
      var notes = [];
      if (empty) notes.push(plural(empty, 'page') + ' had no text to take' + (empty === n ? '' : ', probably scans') + '.');
      return { blob: new Blob([out.join('\n\n') + '\n'], { type: 'text/plain;charset=utf-8' }), name: baseName(S.file.name) + '.txt', notes: notes, scanned: empty };
    });
  }

  function convert() {
    if (!S.pdf || S.busy) return;
    var t = target();
    S.signal = { aborted: false };
    E.result.hidden = true;
    busy(true);
    var started = Date.now();
    var job = t === 'image' ? toImages() : t === 'text' ? toText() : toOffice(t);
    job.then(function (res) {
      S.last = res;
      progress(1, 1, 'Done');
      if (global.IT && IT.download) IT.download(res.blob, res.name, { quiet: true });
      showResult(res, t, Date.now() - started);
    }).catch(function (err) {
      if (err && err.cancelled) { say('Stopped. Nothing was saved.', 2400); return; }
      if (err && err.noText) { showNoText(); return; }
      if (global.console) console.warn(err);
      showError(err && err.message);
    }).then(function () { busy(false); });
  }

  function studioLink(text, job, panel) {
    var a = el('a', 'cvf-inline', text);
    a.href = root() + 'pdf-studio/?panel=' + (panel || 'export-office') + (job ? '&job=' + job : '');
    if (job) a.setAttribute('data-cvf', 'studio');
    return a;
  }
  function showResult(res, t, ms) {
    var box = E.result;
    box.innerHTML = '';
    box.className = 'cvf-result';
    var head = el('div', 'cvf-result-head');
    var ok = el('span', 'cvf-ok');
    ok.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
    head.appendChild(ok);
    var tx = el('div', 'cvf-result-t');
    tx.appendChild(el('strong', null, res.name));
    tx.appendChild(el('small', null, size(res.blob.size) + ' · saved to your downloads'));
    head.appendChild(tx);
    box.appendChild(head);
    var acts = el('div', 'cvf-result-acts');
    var file = null;
    try { file = new File([res.blob], res.name, { type: res.blob.type }); } catch (e) {}
    if (file && global.navigator.share && global.navigator.canShare && global.navigator.canShare({ files: [file] })) {
      var share = el('button', 'btn btn-sm btn-primary', 'Share');
      share.type = 'button';
      share.setAttribute('data-cvf', 'share');
      acts.appendChild(share);
    }
    var again = el('button', 'btn btn-sm', 'Download again');
    again.type = 'button';
    again.setAttribute('data-cvf', 'again');
    acts.appendChild(again);
    var next = el('button', 'btn btn-sm btn-ghost', 'Convert another PDF');
    next.type = 'button';
    next.setAttribute('data-cvf', 'pick');
    acts.appendChild(next);
    box.appendChild(acts);
    (res.notes || []).forEach(function (n) { box.appendChild(el('p', 'cvf-note', n)); });
    if (res.scanned) {
      var p = el('p', 'cvf-note cvf-note-warn');
      p.appendChild(d.createTextNode((t === 'text' ? '' : plural(res.scanned, 'page') + (res.scanned === 1 ? ' looks' : ' look') + ' scanned: ' + (res.scanned === 1 ? 'its' : 'their') + ' words came across as pictures. ') + 'To read scanned words as text, use '));
      p.appendChild(studioLink('Scan and read text', null, 'scan'));
      p.appendChild(d.createTextNode(' in the PDF Studio.'));
      box.appendChild(p);
    }
    box.hidden = false;
    if (ms > 1500 || !box.contains(d.activeElement)) box.focus({ preventScroll: true });
    reveal(box);
  }
  /* a button that takes this PDF on to the PDF Studio (the scan reader or the full converter) */
  function studioButton(text, panel, job) {
    var b = el('button', 'btn btn-sm btn-primary', text);
    b.type = 'button';
    b.setAttribute('data-cvf', 'studio-go');
    b.setAttribute('data-panel', panel);
    if (job) b.setAttribute('data-job', job);
    return b;
  }
  function boxActs(box, nodes) {
    var acts = el('div', 'cvf-result-acts');
    nodes.forEach(function (n) { if (n) acts.appendChild(n); });
    box.appendChild(acts);
  }
  /* Not a PDF: say what it is and offer the other direction, with the file carried over. */
  function notPdf(file) {
    var box = E.result;
    box.innerHTML = '';
    box.className = 'cvf-result is-warn';
    var ext = (/\.([a-z0-9]{1,5})$/i.exec(file.name || '') || [])[1];
    box.appendChild(el('strong', null, (file.name || 'That file') + ' is not a PDF'));
    box.appendChild(el('p', 'cvf-note', 'This page turns a PDF into other files. To turn ' + (ext ? 'a ' + ext.toUpperCase() + ' file' : 'this file') + ' into a PDF, use Convert to PDF. Your file comes along, nothing is uploaded.'));
    var go = el('button', 'btn btn-sm btn-primary', 'Turn it into a PDF');
    go.type = 'button';
    go.addEventListener('click', function () { handTo(root() + 'convert-to-pdf/?from=hub', file, file.name, root() + 'convert-to-pdf/'); });
    var other = el('button', 'btn btn-sm btn-ghost', 'Choose a PDF instead');
    other.type = 'button';
    other.setAttribute('data-cvf', 'pick');
    boxActs(box, [go, other]);
    box.hidden = false;
    box.focus({ preventScroll: true });
    reveal(box);
  }
  function showNoText() {
    var box = E.result;
    box.innerHTML = '';
    box.className = 'cvf-result is-warn';
    box.appendChild(el('strong', null, 'This PDF has no text to take'));
    var p = el('p', 'cvf-note');
    p.appendChild(d.createTextNode('Its pages are probably scans or photos. The PDF Studio can read the words on this device, nothing is uploaded.'));
    box.appendChild(p);
    boxActs(box, [studioButton('Read the scanned words', 'scan')]);
    box.hidden = false;
    box.focus({ preventScroll: true });
    reveal(box);
  }
  function showError(msg, tooBig) {
    var box = E.result;
    box.innerHTML = '';
    box.className = 'cvf-result is-warn';
    if (tooBig) {
      box.appendChild(el('strong', null, 'This PDF is too large to convert here'));
      box.appendChild(el('p', 'cvf-note', msg + ' Split it into smaller PDFs first, then convert each part.'));
      var split = el('a', 'btn btn-sm btn-primary', 'Split the PDF');
      split.href = root() + 'split-pdf/';
      var other = el('button', 'btn btn-sm btn-ghost', 'Choose another PDF');
      other.type = 'button';
      other.setAttribute('data-cvf', 'pick');
      boxActs(box, [split, other]);
    } else {
      var t = target();
      var scan = /scan|no text|No tables or text/i.test(msg || '');
      box.appendChild(el('strong', null, scan ? 'No text could be taken from this PDF' : 'This PDF could not be converted here'));
      box.appendChild(el('p', 'cvf-note', (msg && msg.length < 160 ? msg + ' ' : '') + (scan ? 'If its pages are scans or photos, the PDF Studio can read the words first, on this device.' : 'The PDF Studio has more ways to read a difficult file. Your PDF comes along, nothing is uploaded.')));
      boxActs(box, [scan ? studioButton('Read the scanned words', 'scan') : studioButton('Open it in the PDF Studio', 'export-office', TARGETS[t] && TARGETS[t].job)]);
    }
    box.hidden = false;
    box.focus({ preventScroll: true });
    reveal(box);
  }

  /* "All options in the PDF Studio": take the chosen PDF along (Convert to PDF's hand-off), else a plain deep link */
  function toStudio(a, e) {
    var job = /[?&]job=(word|excel|ppt)\b/.exec(a.getAttribute('href') || '');
    if (!S.bytes || !job || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    handTo(root() + 'pdf-studio/?from=convert&panel=export-office&job=' + job[1], new Blob([S.bytes], { type: 'application/pdf' }), S.file.name, a.href);
  }
  /* carry a file to another page of this site (LE.handoff, on this device) and go there; without it, the plain page */
  function handTo(go, blob, name, fallback) {
    var put = LE.handoff ? Promise.resolve() : load('assets/js/le-engine.js');
    put.then(function () {
      if (!LE.handoff) throw new Error('no handoff');
      return LE.handoff.put(blob, { name: name, from: 'convert-pdf' });
    }).then(function () { global.location.href = go; }, function () { global.location.href = fallback; });
  }
  function studioGo(b) {
    var panel = b.getAttribute('data-panel') || 'export-office', job = b.getAttribute('data-job');
    var url = root() + 'pdf-studio/?panel=' + panel + (job ? '&job=' + job : '');
    if (!S.bytes) { global.location.href = url; return; }
    handTo(root() + 'pdf-studio/?from=convert&panel=' + panel + (job ? '&job=' + job : ''), new Blob([S.bytes], { type: 'application/pdf' }), S.file.name, url);
  }
  function share() {
    if (!S.last) return;
    var f = new File([S.last.blob], S.last.name, { type: S.last.blob.type });
    global.navigator.share({ files: [f], title: S.last.name }).catch(function () {});
  }

  /* ---------- boot ---------- */

  var picker;
  function pick() {
    if (S.busy) return;
    if (!picker) {
      picker = d.createElement('input');
      picker.type = 'file';
      picker.accept = '.pdf,application/pdf';
      picker.hidden = true;
      picker.addEventListener('change', function () { if (picker.files[0]) choose(picker.files[0]); picker.value = ''; });
      d.body.appendChild(picker);
    }
    picker.click();
  }

  function boot() {
    E.tool = $('#cvf-tool');
    if (!E.tool) return;
    E.opts = $('#cvf-opts');
    E.drop = $('.cvf-drop', E.tool);
    E.chip = $('#cvf-chip');
    E.name = $('#cvf-name');
    E.meta = $('#cvf-meta');
    E.go = $('[data-cvf="convert"]', E.tool);
    E.goLabel = $('#cvf-go-label');
    E.studio = $('#cvf-studio');
    E.status = $('#cvf-status');
    E.statusL = $('#cvf-status-l');
    E.bar = $('#cvf-bar');
    E.result = $('#cvf-result');
    E.pw = $('#cvf-pw');
    restore();
    syncTarget();

    E.tool.addEventListener('change', function (e) { if (e.target.name === 'cvf-to') { syncTarget(); E.result.hidden = true; } });
    E.opts.addEventListener('click', function (e) {
      var b = e.target.closest('.cv-seg button');
      if (!b || b.disabled) return;
      $$('button', b.parentNode).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      syncTarget();
    });
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cvf]');
      if (!b || b.disabled) return;
      var a = b.getAttribute('data-cvf');
      if (a === 'pick') pick();
      else if (a === 'convert') convert();
      else if (a === 'cancel') { if (S.signal) S.signal.aborted = true; E.statusL.textContent = 'Stopping…'; }
      else if (a === 'again' && S.last && global.IT && IT.download) IT.download(S.last.blob, S.last.name, { quiet: true });
      else if (a === 'studio') toStudio(b, e);
      else if (a === 'studio-go') studioGo(b);
      else if (a === 'share') share();
    });

    var depth = 0;
    var files = function (e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; };
    d.addEventListener('dragenter', function (e) { if (!files(e) || S.busy) return; depth++; d.body.classList.add('cv-dragging'); });
    d.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) d.body.classList.remove('cv-dragging'); });
    d.addEventListener('dragover', function (e) { if (files(e)) e.preventDefault(); });
    d.addEventListener('drop', function (e) {
      depth = 0;
      d.body.classList.remove('cv-dragging');
      if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
      e.preventDefault();
      choose(e.dataTransfer.files[0]);
    });
    d.addEventListener('paste', function (e) {
      var f = e.clipboardData && e.clipboardData.files;
      if (!f || !f.length || (e.target && e.target.matches && e.target.matches('input, textarea'))) return;
      e.preventDefault();
      choose(f[0]);
    });
    d.body.classList.add('cvf-ready');
  }

  global.CVF = { S: S, choose: choose, convert: convert, target: target };

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);

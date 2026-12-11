/* JustEdit: one-tap sharing of finished files (Web Share API level 2: navigator.share({ files })), with honest
   fallbacks. Used by the Design Studio's Download panel, the PDF Studio's Save & export panel and Documents.
   See docs/DOWNLOADS.md "Sharing files".

   LE.share.send(items, opts)  → Promise<'shared' | 'cancelled' | 'downloaded' | 'sheet'>
       items: File, Blob, { blob, name } or a list of them. opts: { title, text (the caption), zipName, guard (default
       true: the WhatsApp size check), say(msg), download(blob, name) }.
       1. Over WhatsApp's limits → a sheet: "Make it smaller" (PDF compression, image resize), "Share anyway", "Download".
       2. The browser can share these files → the system share sheet (WhatsApp, Mail, AirDrop…). If the browser refuses
          because the tap is too old (the file took a while to make), a "Your file is ready" sheet asks for one more tap.
       3. It cannot (desktop Firefox, some desktop browsers) → the file downloads (several as one .zip) and a sheet offers
          "Copy image" for a single image and explains how to send it with WhatsApp on a computer.
   LE.share.supported(files?)  LE.share.whatsapp(files)  LE.share.smaller(file, opts)  LE.share.fileName(base, ext)
   LE.share.toFiles(items, base)  LE.share.data(files, opts)  LE.share.LIMITS
   Nothing is uploaded: the files go from this page to the app the person picks. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.share && LE.share.version) return;
  var d = document;
  var MB = 1048576;
  /* WhatsApp (2026): photos and videos up to 16 MB are sent as media; documents up to 2 GB on current apps, 100 MB on
     older ones and some WhatsApp Web sessions, so 100 MB is the safe line. A document over 16 MB is allowed but slow on
     mobile data: the sheet offers to make it smaller without blocking. At most 30 files in one share. */
  var LIMITS = { image: 16 * MB, video: 16 * MB, document: 100 * MB, chat: 16 * MB, files: 30 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) {
    if (!(n >= 0)) return '';
    if (n < 1024) return n + ' B';
    if (n < MB) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return (n / MB).toFixed(n < 10 * MB ? 1 : 0) + ' MB';
  }
  function tryOr(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
  var MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', zip: 'application/zip', svg: 'image/svg+xml', txt: 'text/plain', csv: 'text/csv' };
  var EXT = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/zip': 'zip', 'image/svg+xml': 'svg', 'text/plain': 'txt', 'text/csv': 'csv' };

  /* A file name people recognise: letters in any script, digits, spaces and . - _ ( ) & , kept; anything a phone or
     Windows refuses dropped; at most 90 characters before the extension. */
  function fileName(base, ext) {
    var b = String(base == null ? '' : base).replace(/\.[A-Za-z0-9]{2,4}$/, '');
    b = b.replace(/[\\/:*?"<>|#%{}^~[\]`\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
    if (b.length > 90) b = b.slice(0, 90).replace(/\s+\S*$/, '') || b.slice(0, 90);
    return (b || 'JustEdit file') + '.' + String(ext || 'pdf').replace(/^\./, '').toLowerCase();
  }
  function extOf(name) { var m = /\.([A-Za-z0-9]{2,4})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
  function typeOf(name, type) { return type || MIME[extOf(name)] || 'application/octet-stream'; }
  function kindOf(f) {
    var t = String(f && f.type || '');
    if (/^image\//.test(t)) return 'image';
    if (/^video\//.test(t)) return 'video';
    return 'document';
  }
  /* Files with a name and a type (a share target uses both: WhatsApp sends a PDF as a document, a JPEG as a photo). */
  function toFiles(items, base) {
    var list = items == null ? [] : Array.isArray(items) ? items : [items];
    return list.filter(Boolean).map(function (it, i) {
      var blob = it.blob || it;
      var name = it.name || blob.name || fileName((base || 'JustEdit') + (list.length > 1 ? ' ' + (i + 1) : ''), EXT[blob.type] || 'bin');
      var type = typeOf(name, blob.type);
      if (global.File && blob instanceof File && blob.name === name && blob.type === type) return blob;
      return new File([blob], name, { type: type, lastModified: Date.now() });
    });
  }

  function isIOS() {
    var n = global.navigator || {};
    return /iPad|iPhone|iPod/.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
  }
  function probe() { return tryOr(function () { return new File(['x'], 'probe.png', { type: 'image/png' }); }, null); }
  /* Can this browser hand these files (or files in general) to another app? */
  function supported(files) {
    var n = global.navigator;
    if (!n || typeof n.share !== 'function' || typeof n.canShare !== 'function' || typeof global.File !== 'function') return false;
    var list = files && files.length ? files : [probe()];
    return !!tryOr(function () { return n.canShare({ files: list }); }, false);
  }
  /* The share data. title names the share on Android; text is the caption WhatsApp, Mail and Messages show with the
     file. On iPhone and iPad some apps (WhatsApp among them) keep only the text when text and files arrive together, so
     there the caption is left out and the file name carries the meaning. */
  function data(files, opts) {
    opts = opts || {};
    var out = { files: files };
    if (opts.title) out.title = String(opts.title).slice(0, 120);
    if (opts.text && !(isIOS() && opts.iosText !== true)) out.text = String(opts.text).slice(0, 600);
    return out;
  }

  /* The WhatsApp guard: { ok, over: [{ name, size, limit, kind }], large: [...], total, tooMany }. */
  function whatsapp(files) {
    var list = toFiles(files);
    var over = [], large = [], total = 0;
    list.forEach(function (f) {
      var k = kindOf(f), limit = LIMITS[k] || LIMITS.document;
      total += f.size;
      if (f.size > limit) over.push({ name: f.name, size: f.size, limit: limit, kind: k });
      else if (k === 'document' && f.size > LIMITS.chat) large.push({ name: f.name, size: f.size, limit: LIMITS.chat, kind: k });
    });
    var tooMany = list.length > LIMITS.files;
    return { ok: !over.length && !tooMany, over: over, large: large, total: total, count: list.length, tooMany: tooMany };
  }

  /* ---------- Make it smaller ---------- */
  function rootUrl() {
    var r = d.documentElement.getAttribute('data-root');
    if (r == null) { var s = d.querySelector('script[src*="assets/js/le-share.js"]'); r = s ? s.getAttribute('src').replace(/assets\/js\/le-share\.js.*$/, '') : ''; }
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    return r;
  }
  function script(src) {
    return new Promise(function (res, rej) { var s = d.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); }; d.head.appendChild(s); });
  }
  function pdfLib() {
    if (LE.pdf && LE.pdf.compress) return (LE.pdf.ready ? LE.pdf.ready() : Promise.resolve()).then(function () { return LE.pdf; });
    var go = LE.modules && LE.modules.has && LE.modules.has('pdf') ? LE.modules.need('pdf') : (LE.lazy ? LE.lazy(rootUrl() + 'assets/js/le-pdf.js') : script(rootUrl() + 'assets/js/le-pdf.js'));
    return Promise.resolve(go).then(function () { return LE.pdf.ready(); }).then(function () { return LE.pdf; });
  }
  function canvasBlob(cv, type, q) {
    return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error('This browser could not encode the image.')); }, type, q); });
  }
  function bitmap(blob) {
    if (global.createImageBitmap) return createImageBitmap(blob);
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('That image could not be read.')); };
      im.src = u;
    });
  }
  function hasAlpha(img) {
    var c = d.createElement('canvas'); c.width = 48; c.height = 48;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0, 48, 48);
    var a = x.getImageData(0, 0, 48, 48).data;
    for (var i = 3; i < a.length; i += 4) if (a[i] < 250) return true;
    return false;
  }
  /* Image: the same picture, scaled and re-encoded until it is under target (JPEG at 85 %, or PNG when it has
     transparency). The long edge never goes under 1080 px, the size WhatsApp itself shows. */
  function smallerImage(file, target) {
    return bitmap(file).then(function (img) {
      var w0 = img.width, h0 = img.height, alpha = /png|webp/.test(file.type) && hasAlpha(img);
      var type = alpha ? 'image/png' : 'image/jpeg', ext = alpha ? 'png' : 'jpg';
      var scale = Math.min(1, Math.sqrt(target / Math.max(1, file.size)) * (alpha ? 0.95 : 1.6), 4096 / Math.max(w0, h0));
      var floor = Math.min(1, 1080 / Math.max(w0, h0));
      scale = Math.max(floor, scale);
      var tries = 0;
      function attempt() {
        var w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
        var c = d.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d');
        if (!alpha) { x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h); }
        x.imageSmoothingQuality = 'high';
        x.drawImage(img, 0, 0, w, h);
        return canvasBlob(c, type, 0.85).then(function (b) {
          c.width = 1; c.height = 1;
          tries++;
          if (b.size <= target || tries >= 6 || scale <= floor) return b;
          scale = Math.max(floor, scale * Math.sqrt(target / b.size) * 0.92);
          return attempt();
        });
      }
      return attempt().then(function (b) { if (img.close) img.close(); return new File([b], fileName(file.name, ext), { type: type }); });
    });
  }
  /* PDF: LE.pdf.compress (pages with big pictures become JPEG pages; text-only pages stay as they are), balanced first,
     then smallest if that is still over. */
  function smallerPdf(file, target, onStep) {
    return file.arrayBuffer().then(function (buf) {
      return pdfLib().then(function (P) {
        if (onStep) onStep('Compressing the PDF');
        return P.compress(new Uint8Array(buf), 'balanced').then(function (a) {
          if (a.length <= target) return a;
          if (onStep) onStep('Compressing harder');
          return P.compress(new Uint8Array(buf), 'small').then(function (b) { return b.length < a.length ? b : a; });
        });
      });
    }).then(function (bytes) {
      var best = bytes.length < file.size ? bytes : null;
      return best ? new File([best], file.name, { type: 'application/pdf' }) : file;
    });
  }
  /* smaller(file, { target, onStep }) → Promise<File> (the original when nothing smaller could be made). */
  function smaller(file, opts) {
    opts = opts || {};
    var k = kindOf(file);
    var target = opts.target || (k === 'document' ? Math.min(file.size * 0.6, LIMITS.chat) : Math.min(LIMITS.image * 0.9, Math.max(1.5 * MB, file.size * 0.5)));
    if (file.type === 'application/pdf') return smallerPdf(file, target, opts.onStep);
    if (k === 'image' && !/svg|gif/.test(file.type)) return smallerImage(file, target);
    return Promise.resolve(file);
  }

  /* ---------- Talking to the page ---------- */
  function say(opts, msg) {
    if (opts && typeof opts.say === 'function') return opts.say(msg);
    if (global.PS && typeof PS.say === 'function') return PS.say(msg, 3600);
    if (global.LEStudio && typeof LEStudio.toast === 'function') return LEStudio.toast(msg);
    if (global.IT && typeof IT.toast === 'function') return IT.toast(msg);
    var r = d.getElementById('lsh-live');
    if (!r) { r = d.createElement('div'); r.id = 'lsh-live'; r.className = 'lsh-live'; r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite'); d.body.appendChild(r); }
    r.textContent = msg;
  }
  function download(opts, blob, name) {
    if (opts && typeof opts.download === 'function') return opts.download(blob, name);
    if (global.IT && typeof IT.download === 'function') return IT.download(blob, name);
    if (global.LEStudio && typeof LEStudio.download === 'function') return LEStudio.download(blob, name);
    var u = URL.createObjectURL(blob), a = d.createElement('a');
    a.href = u; a.download = name; a.rel = 'noopener'; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function zip(files) {
    if (!LE.zip) return Promise.reject(new Error('Zip is not available on this page.'));
    return Promise.all(files.map(function (f) { return f.arrayBuffer().then(function (b) { return { name: f.name, data: new Uint8Array(b) }; }); })).then(function (list) { return LE.zip(list); });
  }
  function saveAll(files, opts) {
    if (files.length === 1) { download(opts, files[0], files[0].name); return Promise.resolve(files[0].name); }
    var zn = fileName(opts.zipName || opts.title || 'JustEdit files', 'zip');
    return zip(files).then(function (z) { download(opts, z, zn); return zn; }, function () { files.forEach(function (f) { download(opts, f, f.name); }); return files.length + ' files'; });
  }
  function report(id) { if (LE.support && LE.support.reportSuccess) tryOr(function () { LE.support.reportSuccess(id); }); }

  /* The system share sheet. 'shared' | 'cancelled' | 'blocked' (no fresh tap: ask for one) | 'unsupported' | 'failed' */
  function shareNow(files, opts) {
    if (!supported(files)) return Promise.resolve('unsupported');
    var p;
    try { p = global.navigator.share(data(files, opts)); }
    catch (e) { return Promise.resolve(e && e.name === 'NotAllowedError' ? 'blocked' : 'failed'); }
    return Promise.resolve(p).then(function () { report('export.share'); return 'shared'; }, function (err) {
      var n = err && err.name;
      if (n === 'AbortError') return 'cancelled';
      if (n === 'NotAllowedError') return 'blocked';
      return 'failed';
    });
  }

  /* ---------- The sheet ---------- */
  var SV = '<svg viewBox="0 0 24 24" aria-hidden="true">';
  var I = {
    x: SV + '<path d="M18 6 6 18M6 6l12 12"/></svg>',
    share: SV + '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/></svg>',
    down: SV + '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    copy: SV + '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
    shrink: SV + '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
    chat: SV + '<path d="M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z"/></svg>',
    file: SV + '<path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 3v5h5"/></svg>',
    img: SV + '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 16-5-5-8 8.5"/></svg>',
    warn: SV + '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>',
    ok: SV + '<path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  var openSheet = null;
  function closeSheet() { if (openSheet && openSheet.open) openSheet.close(); openSheet = null; }
  function sheet(label) {
    closeSheet();
    var dl = d.createElement('dialog');
    dl.className = 'lp-sheet lp-confirm lsh-sheet';
    dl.setAttribute('aria-label', label);
    dl.innerHTML = '<div class="lp-sheet-in" tabindex="-1"></div>';
    dl.addEventListener('click', function (e) { if (e.target === dl) dl.close(); });
    dl.addEventListener('close', function () { setTimeout(function () { dl.remove(); }, 0); if (openSheet === dl) openSheet = null; });
    d.body.appendChild(dl);
    openSheet = dl;
    return dl;
  }
  function show(dl) { try { dl.showModal(); } catch (e) { dl.setAttribute('open', ''); } var f = dl.querySelector('[data-lsh-first]') || dl.querySelector('.lp-primary') || dl.querySelector('button'); if (f) tryOr(function () { f.focus({ preventScroll: true }); }); [dl, dl.firstElementChild].forEach(function (n) { if (n) n.scrollTop = 0; });   /* (on a phone on its side the first button is far down: it opened in the middle) */ }
  function head(title, sub) {
    return '<div class="lp-head"><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><button type="button" class="lp-x" data-lsh-close aria-label="Close">' + I.x + '</button></div>';
  }
  function fileRows(files, guard) {
    var bad = {}; ((guard && guard.over) || []).forEach(function (o) { bad[o.name] = 'over'; }); ((guard && guard.large) || []).forEach(function (o) { bad[o.name] = bad[o.name] || 'large'; });
    var shown = files.slice(0, 4);
    return '<ul class="lsh-files">' + shown.map(function (f) {
      var st = bad[f.name];
      return '<li class="lsh-file' + (st ? ' is-' + st : '') + '"><span class="lsh-file-ic">' + (kindOf(f) === 'image' ? I.img : I.file) + '</span><span class="lsh-file-t"><b>' + esc(f.name) + '</b><small>' + esc(fmt(f.size)) + (st === 'over' ? ' · over the WhatsApp limit' : st === 'large' ? ' · large for a chat' : '') + '</small></span></li>';
    }).join('') + (files.length > shown.length ? '<li class="lsh-more">and ' + (files.length - shown.length) + ' more</li>' : '') + '</ul>';
  }
  function clipboardOk(files) {
    return files.length === 1 && kindOf(files[0]) === 'image' && !!(global.navigator.clipboard && global.navigator.clipboard.write && global.ClipboardItem);
  }
  /* Copy a single image (as PNG, the type every browser's clipboard takes). The promise goes to ClipboardItem inside the
     tap so Safari keeps the gesture. */
  function copyImage(file) {
    var png = file.type === 'image/png' ? Promise.resolve(file) : bitmap(file).then(function (img) {
      var c = d.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
      return canvasBlob(c, 'image/png');
    });
    var w;
    try { w = global.navigator.clipboard.write([new global.ClipboardItem({ 'image/png': png })]); }
    catch (e) { w = png.then(function (b) { return global.navigator.clipboard.write([new global.ClipboardItem({ 'image/png': b })]); }); }
    return w.then(function () { report('export.copy'); return true; });
  }
  function waHint(files) {
    var img = files.length === 1 && kindOf(files[0]) === 'image';
    return '<div class="lsh-hint" data-le-help="share.whatsapp-web"><span class="lsh-hint-ic">' + I.chat + '</span><div><b>Sending it on WhatsApp from a computer?</b>' +
      '<p>Open WhatsApp Web or the WhatsApp app, open the chat, then drag the file from your downloads into it' + (img ? ', or paste the copied image with Ctrl+V (⌘V on a Mac)' : ', or use the paperclip') + '.</p>' +
      '<a class="lsh-link" href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" data-lsh-wa>Open WhatsApp Web</a></div></div>';
  }

  /* mode: 'fallback' (downloaded; copy and the WhatsApp hint), 'ready' (one more tap to share), 'big' (over a limit),
     'large' (fine, but heavy for a chat). Resolves when the sheet closes with what happened. */
  function showSheet(mode, files, opts) {
    return new Promise(function (resolve) {
      var result = mode === 'fallback' ? 'downloaded' : 'sheet';
      var guard = whatsapp(files);
      var can = supported(files);
      var dl = sheet(mode === 'fallback' ? 'Downloaded' : mode === 'ready' ? 'Ready to share' : 'File size');
      dl.setAttribute('data-lsh-mode', mode);
      var total = files.reduce(function (n, f) { return n + f.size; }, 0);
      var title, sub;
      if (mode === 'fallback') {
        title = files.length === 1 ? 'Saved to your downloads' : files.length + ' files saved to your downloads';
        sub = esc(opts.why || 'This browser cannot hand files to other apps, so ' + (files.length === 1 ? 'the file was downloaded' : 'they were downloaded' + (opts.zipped ? ' as one .zip' : '')) + ' instead.');
      } else if (mode === 'ready') {
        title = files.length === 1 ? 'Your file is ready' : 'Your ' + files.length + ' files are ready';
        sub = 'Tap Share to choose WhatsApp, Mail or another app.';
      } else if (mode === 'big') {
        var o = guard.over[0];
        title = guard.tooMany ? 'Too many files for one message' : 'Too big for WhatsApp';
        sub = guard.tooMany ? esc('WhatsApp takes up to ' + LIMITS.files + ' files at a time. Share them as one PDF, or in smaller groups.')
          : esc(fmt(o.size) + '. WhatsApp sends ' + (o.kind === 'document' ? 'documents up to ' + fmt(o.limit) : 'photos up to ' + fmt(o.limit)) + '. Make it smaller first: it stays sharp enough for a phone screen.');
      } else {
        title = 'Large for a chat';
        sub = esc(fmt(total) + '. It will send, but it is slow on mobile data. A smaller copy usually looks the same on a phone.');
      }
      var acts = [];
      if (mode === 'big' || mode === 'large') acts.push('<button type="button" class="lp-btn lp-primary" data-lsh-act="smaller" data-le-help="share.smaller" data-lsh-first>' + I.shrink + '<span>Make it smaller</span></button>');
      if (mode === 'ready' || ((mode === 'big' || mode === 'large') && can)) acts.push('<button type="button" class="lp-btn' + (mode === 'ready' ? ' lp-primary' : '') + '" data-lsh-act="share" data-le-help="share.share"' + (mode === 'ready' ? ' data-lsh-first' : '') + '>' + I.share + '<span>' + (mode === 'ready' ? 'Share' : 'Share anyway') + '</span></button>');
      if (mode !== 'fallback') acts.push('<button type="button" class="lp-btn" data-lsh-act="download" data-le-help="share.download">' + I.down + '<span>Download</span></button>');
      if (mode === 'fallback' && clipboardOk(files)) acts.push('<button type="button" class="lp-btn lp-primary" data-lsh-act="copy" data-le-help="share.copy" data-lsh-first>' + I.copy + '<span>Copy image</span></button>');
      if (mode === 'fallback') acts.push('<button type="button" class="lp-btn" data-lsh-act="done"' + (clipboardOk(files) ? '' : ' data-lsh-first') + '>Done</button>');
      dl.firstChild.innerHTML = head(title, sub) +
        fileRows(files, guard) +
        (mode === 'fallback' ? waHint(files) : '') +
        (mode === 'big' || mode === 'large' ? '<p class="lsh-note" data-le-help="share.whatsapp-limits">' + I.warn + '<span>WhatsApp limits: photos 16 MB, documents 100 MB on older apps (2 GB on current ones), ' + LIMITS.files + ' files at a time.</span></p>' : '') +
        '<p class="lsh-status" role="status" aria-live="polite"></p>' +
        '<div class="lp-actions lsh-acts">' + acts.join('') + '</div>';
      var status = dl.querySelector('.lsh-status');
      function busy(b, on, label) {
        [].forEach.call(dl.querySelectorAll('[data-lsh-act]'), function (x) { x.disabled = !!on; });
        if (b) { var s = b.querySelector('span'); if (on) { b.setAttribute('data-label', s.textContent); s.textContent = label; } else if (b.getAttribute('data-label')) s.textContent = b.getAttribute('data-label'); }
      }
      dl.addEventListener('click', function (e) {
        var t = e.target.closest('[data-lsh-close]');
        if (t) { dl.close(); return; }
        var b = e.target.closest('[data-lsh-act]');
        if (!b) return;
        var act = b.getAttribute('data-lsh-act');
        if (act === 'done') { dl.close(); return; }
        if (act === 'download') { saveAll(files, opts).then(function (n) { result = 'downloaded'; say(opts, 'Downloaded ' + n); dl.close(); }); return; }
        if (act === 'copy') {
          busy(b, true, 'Copying…');
          copyImage(files[0]).then(function () { busy(b, false); status.textContent = 'Copied. Paste it into the chat.'; say(opts, 'Image copied'); },
            function (err) { busy(b, false); status.textContent = err && err.name === 'NotAllowedError' ? 'The browser blocked the clipboard. Drag the downloaded file instead.' : 'This browser refused the image. Drag the downloaded file instead.'; });
          return;
        }
        if (act === 'share') {
          shareNow(files, opts).then(function (r) {
            if (r === 'shared') { result = 'shared'; say(opts, 'Shared'); dl.close(); }
            else if (r === 'cancelled') status.textContent = 'Not shared. Tap Share to try again.';
            else { status.textContent = 'Sharing did not work here. Use Download instead.'; }
          });
          return;
        }
        if (act === 'smaller') {
          busy(b, true, 'Making it smaller…');
          var before = total;
          Promise.all(files.map(function (f) {
            var g = whatsapp([f]);
            return g.over.length || g.large.length || mode === 'large' ? smaller(f, { onStep: function (s) { status.textContent = s + '…'; } }) : f;
          })).then(function (out) {
            var after = out.reduce(function (n, f) { return n + f.size; }, 0);
            files = out;
            if (after >= before * 0.98) { busy(b, false); status.textContent = 'This is already as small as it can be without losing quality.'; return; }
            say(opts, 'Now ' + fmt(after) + ' (was ' + fmt(before) + ')');
            dl.close();
            /* A fresh sheet: the next tap shares the smaller copy (sharing needs a tap of its own). */
            var g2 = whatsapp(out), o2 = Object.assign({}, opts, { smallerFrom: before });
            if (g2.ok && !supported(out)) resolve(saveAll(out, opts).then(function () { return showSheet('fallback', out, Object.assign(o2, { zipped: out.length > 1 })); }));
            else resolve(showSheet(g2.ok ? 'ready' : 'big', out, o2));
            resolve = function () {};
          }, function (err) { busy(b, false); status.textContent = (err && err.message) || 'That could not be made smaller here.'; });
        }
      });
      dl.addEventListener('close', function () { resolve(result); });
      if (opts.smallerFrom) status.textContent = 'Made smaller: ' + fmt(opts.smallerFrom) + ' → ' + fmt(total) + '.';
      show(dl);
      try { global.dispatchEvent(new CustomEvent('le-share:sheet', { detail: { mode: mode } })); } catch (e) {}
      LE.share._last = { mode: mode, files: files.map(function (f) { return { name: f.name, type: f.type, size: f.size }; }) };
    });
  }

  /* ---------- The one call ---------- */
  function send(items, opts) {
    opts = opts || {};
    var files = toFiles(items, opts.base || opts.title);
    if (!files.length) return Promise.resolve('cancelled');
    var guard = whatsapp(files);
    if (opts.guard !== false && !guard.ok) return showSheet('big', files, opts);
    if (!supported(files)) {
      var many = files.length > 1;
      return saveAll(files, opts).then(function () { return showSheet('fallback', files, Object.assign({}, opts, { zipped: many })); });
    }
    return shareNow(files, opts).then(function (r) {
      if (r === 'shared') { say(opts, 'Shared'); return r; }
      if (r === 'cancelled') return r;
      if (r === 'blocked') return showSheet('ready', files, opts);
      return saveAll(files, opts).then(function () { return showSheet('fallback', files, Object.assign({}, opts, { zipped: files.length > 1, why: 'Sharing did not work here, so it was downloaded instead.' })); });
    });
  }

  LE.share = {
    version: 1,
    LIMITS: LIMITS,
    send: send,
    supported: supported,
    whatsapp: whatsapp,
    smaller: smaller,
    fileName: fileName,
    toFiles: toFiles,
    data: data,
    isIOS: isIOS,
    sheet: function (mode, items, opts) { return showSheet(mode, toFiles(items), opts || {}); },
    close: closeSheet,
    copyImage: copyImage,
    fmt: fmt
  };
})(window);

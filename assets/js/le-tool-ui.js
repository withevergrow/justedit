/* JustEdit tool pages: shared behaviour for the tool-page system (assets/css/tools.css, docs/redesign/tools-system.md).
   Load after app.js (it uses window.IT). Exposes window.LETool. ES2018, no dependencies.

   LETool.app(el)            -> a controller for one .tl-app: state(), step(), status(), progress(), done(), error(), clear()
   LETool.drop(zone, opts)   -> IT.dropzone on a .tl-drop, plus a drop anywhere on the page; returns the <input type=file>.
                                A file the tool cannot take gets a message in the zone with a link to the tool that can;
                                files it takes scroll the work area into view (LETool.reveal). Touch screens read "Add", not "Drop".
   LETool.accepts(acc, t, n) -> does a file type/name fit an accept list
   LETool.shareRecent(btn)   -> the files saved in the last minute to the system share sheet (done cards add the button)
   LETool.prefs(key, defs)   -> { get(), set(patch) } remembered on this device as localStorage "le-tool-<key>" (JSON)
   LETool.chips(group, cb)   -> one-of-many chips (role=radiogroup, aria-checked) with arrow keys; returns { get, set }
   LETool.copy(btn, text)    -> copies, the button label morphs to "Copied" for 1.5 s
   LETool.saving(a, b)       -> { pct, smaller, text } for a before/after byte size
   LETool.countUp(el, to, f) -> a number that counts up (instant under reduced motion)
   LETool.compare(el)        -> wires a .tl-compare slider
   LETool.saveAll(files, zip)-> saves [{ blob, name }]: one by one, or as one ZIP called `zip` from LETool.ZIP_FROM files up
   LETool.announce(msg)      -> one polite sentence for screen readers
   LETool.media()            -> loads published pictures and clips (assets/photos/tools/media.json); runs on its own */
(function (global) {
  'use strict';
  var T = global.LETool = global.LETool || {};
  var doc = document;
  var IT = global.IT || {};
  var reduced = function () { return !!(global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var root = function () { return doc.documentElement.getAttribute('data-root') || ''; };
  T.reduced = reduced;

  /* ---------- Remembered settings ---------- */
  T.prefs = function (key, defs) {
    var k = 'le-tool-' + key;
    var read = function () {
      var v = {};
      try { v = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { v = {}; }
      var out = {};
      Object.keys(defs || {}).forEach(function (n) { out[n] = (v[n] !== undefined && typeof v[n] === typeof defs[n]) ? v[n] : defs[n]; });
      return out;
    };
    return {
      get: read,
      set: function (patch) {
        var cur = read();
        Object.keys(patch || {}).forEach(function (n) { if (Object.prototype.hasOwnProperty.call(defs, n)) cur[n] = patch[n]; });
        try { localStorage.setItem(k, JSON.stringify(cur)); } catch (e) {}
        return cur;
      },
      clear: function () { try { localStorage.removeItem(k); } catch (e) {} }
    };
  };

  /* ---------- Screen reader announcements ---------- */
  var live;
  T.announce = function (msg) {
    if (!live) {
      live = doc.createElement('p');
      live.className = 'tl-sr';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      doc.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 30);
  };

  /* ---------- Numbers ---------- */
  T.saving = function (before, after) {
    var pct = before > 0 ? Math.round((1 - after / before) * 100) : 0;
    var smaller = after < before;
    return { pct: pct, smaller: smaller, text: smaller ? '−' + pct + '%' : (after === before ? 'Same size' : '+' + Math.abs(pct) + '%') };
  };
  T.countUp = function (el, to, fmt) {
    fmt = fmt || function (n) { return Math.round(n).toLocaleString(); };
    var from = parseFloat(el.getAttribute('data-n') || '0') || 0;
    el.setAttribute('data-n', String(to));
    if (reduced() || !global.requestAnimationFrame || from === to) { el.textContent = fmt(to); return; }
    var t0 = 0, dur = 520;
    var tick = function (t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1 && el.getAttribute('data-n') === String(to)) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /* ---------- Chips ---------- */
  T.chips = function (group, onChange) {
    var items = function () { return Array.prototype.slice.call(group.querySelectorAll('[role="radio"]')); };
    var set = function (v, quiet) {
      items().forEach(function (b) {
        var on = b.getAttribute('data-v') === String(v);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      if (!quiet && onChange) onChange(String(v));
    };
    group.addEventListener('click', function (e) {
      var b = e.target.closest('[role="radio"]');
      if (!b || b.disabled || !group.contains(b)) return;
      set(b.getAttribute('data-v'));
    });
    group.addEventListener('keydown', function (e) {
      var list = items().filter(function (b) { return !b.disabled; });
      var i = list.indexOf(doc.activeElement);
      if (i < 0) return;
      var d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var n = list[(i + d + list.length) % list.length];
      n.focus();
      set(n.getAttribute('data-v'));
    });
    var cur = group.querySelector('[aria-checked="true"]');
    if (cur) set(cur.getAttribute('data-v'), true);
    return {
      get: function () { var b = group.querySelector('[aria-checked="true"]'); return b && b.getAttribute('data-v'); },
      set: set
    };
  };

  /* ---------- Copy with a morphing label ---------- */
  T.copy = function (btn, text) {
    if (!text) { if (IT.say) IT.say('Nothing to copy yet'); return; }
    if (IT.copy) IT.copy(text);
    var lab = btn.querySelector('.tl-morph') || btn;
    if (!btn._label) btn._label = lab.textContent;
    btn.classList.add('is-morphing');
    clearTimeout(btn._t1); clearTimeout(btn._t2);
    btn._t1 = setTimeout(function () { lab.textContent = 'Copied'; btn.classList.remove('is-morphing'); }, 90);
    btn._t2 = setTimeout(function () {
      btn.classList.add('is-morphing');
      setTimeout(function () { lab.textContent = btn._label; btn.classList.remove('is-morphing'); }, 90);
    }, 1500);
  };

  /* ---------- Saving a batch ----------
     Browsers ask about, or block, a long run of separate downloads, so two files or more become one ZIP (LE.zip in
     le-engine.js, loaded then). Each file's own card still downloads just that file. If the ZIP cannot be made, the files are saved one by one as before. */
  T.ZIP_FROM = 2;
  T.zips = function (n) { return n >= T.ZIP_FROM; };
  var zipJob = null;
  function zipper() {
    if (global.LE && global.LE.zip) return Promise.resolve(global.LE.zip);
    if (!zipJob) {
      zipJob = new Promise(function (res, rej) {
        var r = root(), s = doc.createElement('script');
        s.src = (r && r.charAt(r.length - 1) !== '/' ? r + '/' : r) + 'assets/js/le-engine.js';
        s.onload = function () { if (global.LE && global.LE.zip) res(global.LE.zip); else rej(new Error('zip')); };
        s.onerror = function () { rej(new Error('zip')); };
        doc.head.appendChild(s);
      }).catch(function (e) { zipJob = null; throw e; });
    }
    return zipJob;
  }
  /* A number the way this visitor writes it (20,000, 20.000, 20 000): never one country's grouping for everyone. */
  T.num = function (n) { try { return Math.round(n).toLocaleString(); } catch (e) { return String(Math.round(n)); } };
  /* What the note after a save says about where the files are. */
  T.where = function (n) { return T.zips(n) ? 'They are together in one ZIP file in your Downloads folder. Open it to see each one.' : 'Check your Downloads folder.'; };
  T.saveAll = function (files, zipName) {
    files = (files || []).filter(function (f) { return f && f.blob; });
    var one = function () {
      files.forEach(function (f, i) { setTimeout(function () { IT.download(f.blob, f.name, { quiet: true }); }, i * 350); });
      return { zip: false };
    };
    var total = files.reduce(function (n, f) { return n + f.blob.size; }, 0);
    if (!T.zips(files.length) || total > 1e9) return Promise.resolve(one());
    var used = {};
    return zipper().then(function (zip) {
      return Promise.all(files.map(function (f) {
        /* two photos may share a name (IMG_0001 from two phones): the second becomes "IMG_0001 (2)" */
        var name = f.name, k = name.toLowerCase(), n = 1;
        while (used[k]) { n++; name = f.name.replace(/(\.[^.]+)?$/, ' (' + n + ')$1'); k = name.toLowerCase(); }
        used[k] = 1;
        return f.blob.arrayBuffer().then(function (b) { return { name: name, data: new Uint8Array(b) }; });
      })).then(function (list) {
        var z = zipName || 'pictures.zip';
        IT.download(zip(list), z, { quiet: true });
        shareInstead(z, files, list);
        return { zip: true };
      });
    }).catch(one);
  };

  /* ---------- Before/after compare ---------- */
  T.compare = function (el) {
    var r = el.querySelector('input[type="range"]');
    if (!r) return;
    var upd = function () { el.style.setProperty('--x', r.value + '%'); };
    r.addEventListener('input', upd);
    upd();
  };

  /* ---------- Drop zone ---------- */
  /* opts: accept, multiple, paste, onFiles(files), app (the .tl-app, gets .is-drag while files hover the page). */
  T.drop = function (zone, opts) {
    opts = opts || {};
    var app0 = opts.app || zone.closest('.tl-app');
    /* Every way in (choose, drop, paste, hand-off) passes here: a file this tool cannot take gets a message that stays
       in the drop zone and points to the tool that can; files it takes bring the work area into view. */
    var given = opts.onFiles;
    if (given) {
      opts = Object.assign({}, opts, {
        onFiles: function (list) {
          var acc = input ? input.accept : (opts.accept || '');
          var fit = list.filter(function (f) { return T.accepts(acc, f.type || '', f.name || '') || (!f.type && !/\.[a-z0-9]{2,5}$/i.test(f.name || '')); });
          if (!fit.length) { wrongFile(zone, list[0], acc); return; }
          wrongFile(zone, null);
          var before = app0 && app0.getAttribute('data-state');
          given(list);
          if (app0) setTimeout(function () { if (app0.getAttribute('data-state') !== 'empty' || before !== 'empty') T.reveal(app0); }, 80);
        }
      });
    }
    var input = IT.dropzone(zone, { accept: opts.accept, multiple: opts.multiple, paste: opts.paste, onFiles: opts.onFiles, heic: opts.heic });
    touchWords(zone);
    /* IT.dropzone makes the zone itself a button; with a real button inside, the zone is a plain region instead. */
    var inner = zone.querySelector('[data-tl-choose]');
    if (inner) {
      zone.removeAttribute('role');
      zone.setAttribute('tabindex', '-1');
      inner.addEventListener('click', function (e) { e.stopPropagation(); input.click(); });
    }
    var app = opts.app || zone.closest('.tl-app');
    var depth = 0;
    var hasFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; };
    doc.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; depth++; if (app) app.classList.add('is-drag'); });
    doc.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth && app) app.classList.remove('is-drag'); });
    doc.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    doc.addEventListener('drop', function (e) {
      depth = 0;
      if (app) app.classList.remove('is-drag');
      if (!hasFiles(e) || zone.contains(e.target)) return;
      e.preventDefault();
      var list = Array.prototype.slice.call(e.dataTransfer.files || []);
      if (!list.length || !opts.onFiles) return;
      /* The same HEIC step as the zone itself (app.js IT.heicReady): an iPhone photo arrives as a JPEG where needed. */
      var photos = opts.heic !== 'keep' && /(^|,)\s*image\//.test(input.accept || '') && IT.heicReady;
      if (photos) IT.heicReady(list).then(function (out) { if (out.length) opts.onFiles(out); });
      else opts.onFiles(list);
    });
    /* Files handed over by a hub's drop zone (/tools/, /photo/, /pdf/: ?from=hub, assets/js/le-hub-hero.js) open here once. */
    if (opts.onFiles && /[?&]from=hub(&|$)/.test(location.search)) {
      T.takeHandoff(input.accept || '').then(function (list) {
        if (!list.length) return;
        var photos = opts.heic !== 'keep' && /(^|,)\s*image\//.test(input.accept || '') && IT.heicReady;
        if (photos) IT.heicReady(list).then(function (out) { if (out.length) opts.onFiles(out); });
        else opts.onFiles(list);
      });
    }
    return input;
  };

  /* Does a file fit an accept list ("image/*,.heic", "application/pdf,.pdf")? An empty list takes anything. */
  T.accepts = function (accept, type, name) {
    var a = String(accept || '').toLowerCase();
    if (!a) return true;
    type = String(type || '').toLowerCase(); name = String(name || '').toLowerCase();
    return a.split(',').some(function (p) {
      p = p.trim();
      if (!p) return false;
      if (p.charAt(0) === '.') return name.slice(-p.length) === p;
      if (/\/\*$/.test(p)) return type.indexOf(p.slice(0, -1)) === 0;
      return type === p;
    });
  };

  /* Bring the work area into view after files arrive, when it starts below the middle of the screen or above it
     (a phone shows the hero first, so the result would otherwise be out of sight). */
  T.reveal = function (app) {
    if (!app || !app.getBoundingClientRect) return;
    var top = app.getBoundingClientRect().top, vh = global.innerHeight || 800;
    if (top >= 0 && top < vh * 0.3) return;
    var head = doc.querySelector('.lh-nav, .site-header, header');
    var off = head && getComputedStyle(head).position.match(/fixed|sticky/) ? head.getBoundingClientRect().bottom + 8 : 12;
    var y = Math.max(0, top + (global.scrollY || global.pageYOffset || 0) - off);
    try { global.scrollTo({ top: y, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { global.scrollTo(0, y); }
  };

  /* What kind of file is it, in plain words, and which tool takes it. */
  function kindOf(f) {
    var t = String(f && f.type || '').toLowerCase(), n = String(f && f.name || '').toLowerCase();
    if (t === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
    if (/^image\//.test(t) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg|tiff?)$/.test(n)) return 'image';
    if (/word|msword/.test(t) || /\.(docx?|odt|rtf)$/.test(n)) return 'word';
    if (/sheet|excel|presentation|powerpoint/.test(t) || /\.(xlsx?|ods|csv|pptx?|odp)$/.test(n)) return 'office';
    if (/^video\//.test(t)) return 'video';
    return 'other';
  }
  var KIND_WORDS = { pdf: 'a PDF', image: 'a picture', word: 'a Word document', office: 'an office document', video: 'a video', other: '' };
  function wrongFile(zone, f, accept) {
    var box = zone.querySelector('.tl-drop-err');
    if (!f) { if (box) box.remove(); return; }
    var takesPdf = /pdf/.test(accept || ''), takesImg = /image\//.test(accept || '');
    var kind = kindOf(f), base = root(), slug = (location.pathname.match(/\/([^\/]+)\/?$/) || [])[1] || '';
    var go = null;
    if (kind === 'pdf' && takesImg) go = /compress/.test(slug) ? ['compress-pdf/', 'Compress a PDF instead'] : ['pdf-to-jpg/', 'Turn PDF pages into pictures'];
    else if (kind === 'image' && takesPdf) go = ['jpg-to-pdf/', 'Turn photos into a PDF'];
    else if (kind === 'word' && takesPdf) go = ['word-to-pdf/', 'Turn Word into a PDF first'];
    else if (kind === 'office' && takesPdf) go = ['convert-to-pdf/', 'Turn it into a PDF first'];
    if (!box) {
      box = doc.createElement('div'); box.className = 'tl-drop-err'; box.setAttribute('role', 'alert');
      /* Right under the button that was just pressed, where the eyes are. */
      var btn = zone.querySelector('[data-tl-choose]');
      if (btn && btn.parentNode === zone) zone.insertBefore(box, btn.nextSibling); else zone.appendChild(box);
    }
    box.innerHTML = '';
    var p = doc.createElement('p');
    var b = doc.createElement('b'); b.textContent = String(f.name || 'That file').slice(0, 60);
    p.appendChild(b);
    var wants = takesPdf && !takesImg ? 'This tool takes PDF files.' : takesImg && !takesPdf ? 'This tool takes pictures.' : 'This tool cannot open it.';
    p.appendChild(doc.createTextNode((kind === 'other' ? ' cannot be opened here. ' : ' is ' + KIND_WORDS[kind] + '. ') + wants));
    box.appendChild(p);
    if (go) {
      var a = doc.createElement('a');
      a.className = 'btn btn-sm'; a.href = base + go[0]; a.textContent = go[1];
      box.appendChild(a);
    }
    /* A tap on the message is not a tap on the drop zone (that would open the file picker again). */
    box.onclick = function (e) { e.stopPropagation(); };
    try { box.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) {}
  }

  /* Phones and tablets cannot drag files: say "Add", not "Drop", and drop the keyboard paste hint. Macs paste with ⌘ V. */
  function touchWords(zone) {
    var touch = !!(global.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
    var title = zone.querySelector('.tl-drop-title'), hint = zone.querySelector('.tl-drop-hint');
    if (touch) {
      if (title && /^Drop /.test(title.textContent)) title.textContent = title.textContent.replace(/^Drop /, 'Add ').replace(/ here$/, '');
      if (hint) {
        var k = hint.querySelector('kbd');
        if (k) {
          /* "… · paste with <kbd>Ctrl</kbd> <kbd>V</kbd>": remove the text from the last " · " before the keys to the end of the keys. */
          var html = hint.innerHTML.replace(/\s*·\s*paste with\s*<kbd>[^<]*<\/kbd>\s*<kbd>[^<]*<\/kbd>/i, '');
          hint.innerHTML = html;
        }
      }
      var more = zone.querySelector('.tl-drop-more');
      if (more && /drop/i.test(more.textContent)) more.textContent = more.textContent.replace(/^or drop more/i, 'or add more').replace(/ here$/, '');
    } else if (/Mac|iPhone|iPad/.test(navigator.platform || '') && hint) {
      Array.prototype.forEach.call(hint.querySelectorAll('kbd'), function (k) { if (k.textContent === 'Ctrl') { k.textContent = '⌘'; k.setAttribute('title', 'Command'); } });
    }
  }

  /* The hand-off store the studios use (LE.handoff in le-engine.js: IndexedDB "localeditor", store "kv", key "handoff"),
     read without the engine: the files that match accept, as File objects; the entry is removed once read. */
  T.takeHandoff = function (accept) {
    var clean = function () {
      try { localStorage.removeItem('le-handoff-at'); } catch (e) {}
      try { if (global.history && history.replaceState) history.replaceState(history.state, '', location.pathname + location.search.replace(/([?&])from=hub(&|$)/, function (m, a, b) { return b ? a : ''; }).replace(/[?&]$/, '') + location.hash); } catch (e) {}
    };
    var ok = function (type, name) {
      var a = String(accept || '').toLowerCase();
      if (!a) return true;
      return a.split(',').some(function (p) {
        p = p.trim();
        if (!p) return false;
        if (p.charAt(0) === '.') return String(name).toLowerCase().slice(-p.length) === p;
        if (/\/\*$/.test(p)) return type.indexOf(p.slice(0, -1)) === 0;
        return type === p;
      });
    };
    return new Promise(function (res) {
      if (!global.indexedDB) { res([]); return; }
      var req;
      try { req = indexedDB.open('localeditor', 1); } catch (e) { res([]); return; }
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { res([]); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite'), store = tx.objectStore('kv'), get = store.get('handoff');
          get.onsuccess = function () {
            var v = get.result;
            /* pictures written as bytes (a browser that refuses Blobs) come back as Blobs */
            if (global.LE && global.LE.safe) v = global.LE.safe.unpack(v);
            store.delete('handoff');
            var raw = v && v.meta && Array.isArray(v.meta.files) ? v.meta.files : v && v.blob ? [{ blob: v.blob, name: (v.meta && v.meta.name) || 'file', type: v.blob.type }] : [];
            var out = raw.filter(function (x) { return x && x.blob && ok(String(x.type || x.blob.type || ''), x.name || ''); }).slice(0, 200).map(function (x) {
              return new File([x.blob], String(x.name || 'file').slice(0, 120), { type: x.type || x.blob.type || '' });
            });
            tx.oncomplete = function () { db.close(); clean(); res(out); };
          };
          tx.onerror = tx.onabort = function () { db.close(); res([]); };
        } catch (e) { db.close(); res([]); }
      };
    });
  };

  /* ---------- The app controller ---------- */
  T.app = function (el) {
    var steps = Array.prototype.slice.call(el.querySelectorAll('.tl-steps li'));
    var statusEl = el.querySelector('.tl-status');
    var bar = el.querySelector('.tl-progress');
    var c = {
      el: el,
      state: function (s) { el.setAttribute('data-state', s); return c; },
      step: function (n) {
        steps.forEach(function (li, i) {
          if (i + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
          li.classList.toggle('is-done', i + 1 < n);
        });
        return c;
      },
      status: function (msg) { if (statusEl) statusEl.textContent = msg || ''; return c; },
      /* done/total, or done === null for an indeterminate bar; pass false to hide. */
      progress: function (done, total) {
        if (window.LE && LE.fb) LE.fb.progress(null, done === false || done === null || !total ? null : done / total);   /* the pressed button shows the same share (docs/FEEDBACK.md) */
        if (!bar) return c;
        if (done === false) { bar.hidden = true; return c; }
        bar.hidden = false;
        bar.classList.toggle('is-indet', done === null);
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuemin', '0');
        bar.setAttribute('aria-valuemax', String(total || 100));
        if (done !== null) { bar.setAttribute('aria-valuenow', String(done)); bar.style.setProperty('--p', String(total ? done / total : 0)); }
        else bar.removeAttribute('aria-valuenow');
        return c;
      }
    };
    /* The wave over the picture of every file card that is being worked on (docs/FEEDBACK.md): the first six at once. */
    if (global.MutationObserver) {
      var lit = [], soon = 0;
      new MutationObserver(function () {
        if (soon) return;
        soon = setTimeout(function () {
          soon = 0;
          if (!(global.LE && LE.fb)) return;
          var now = [].slice.call(el.querySelectorAll('.tl-card.is-busy .tl-card-media'), 0, 6);
          lit.forEach(function (m) { if (now.indexOf(m) < 0) LE.fb.work(m, false); });
          now.forEach(function (m) { if (lit.indexOf(m) < 0) LE.fb.work(m, true); });
          lit = now;
        }, 30);
      }).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    return c;
  };

  /* ---------- Share what was just saved (phones: WhatsApp, Mail, Save to Photos) ----------
     Every download on a tool page goes through IT.download, so the files of the last minute are kept here; a done card
     offers them to the system share sheet where the device can share files. */
  var recent = [];
  if (IT.download && !IT._tlRecent) {
    IT._tlRecent = true;
    var dl0 = IT.download;
    IT.download = function (blob, name) {
      if (blob && typeof blob !== 'string' && global.File) {
        var now = Date.now();
        recent = recent.filter(function (r) { return now - r.at < 60000; });
        try { recent.push({ at: now, file: blob instanceof File && blob.name === name ? blob : new File([blob], name || 'download', { type: blob.type || '' }) }); } catch (e) {}
        if (recent.length > 20) recent = recent.slice(-20);
      }
      return dl0.apply(IT, arguments);
    };
  }
  /* A few photos saved as one ZIP: Share still offers the photos themselves, so a phone can save them to Photos. */
  function shareInstead(zipName, files, list) {
    if (files.length > 10 || !files.every(function (f) { return /^image\//.test(f.blob.type); })) return;
    try {
      var own = files.map(function (f, i) { return { at: Date.now(), file: new File([f.blob], list[i].name, { type: f.blob.type }) }; });
      recent = recent.filter(function (r) { return r.file.name !== zipName; }).concat(own);
    } catch (e) { /* no File here: the ZIP is what is shared */ }
  }
  function recentFiles(since) {
    var now = Date.now(), seen = {};
    return recent.filter(function (r) { return now - r.at < 60000 && r.at >= (since || 0); }).map(function (r) { return r.file; })
      .filter(function (f) { if (seen[f.name]) return false; seen[f.name] = 1; return true; }).slice(-10);
  }
  var shareProbe = null;
  T.canShareFiles = function () {
    if (shareProbe !== null) return shareProbe;
    try { shareProbe = !!(navigator.share && navigator.canShare && global.File && navigator.canShare({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] })); } catch (e) { shareProbe = false; }
    return shareProbe;
  };
  T.shareRecent = function (btn, since) {
    var files = recentFiles(since);
    if (!files.length) { if (IT.say) IT.say('Download the file first, then share it'); return Promise.resolve(false); }
    var ok = false;
    try { ok = navigator.canShare({ files: files }); } catch (e) { ok = false; }
    if (!ok) { if (IT.say) IT.say('This device cannot share these files. They are in your Downloads.'); return Promise.resolve(false); }
    if (btn) btn.disabled = true;
    return navigator.share({ files: files }).then(function () { return true; }, function (e) {
      if (e && e.name !== 'AbortError' && IT.say) IT.say('Sharing did not work here. The files are in your Downloads.');
      return false;
    }).then(function (r) { if (btn) btn.disabled = false; return r; });
  };

  /* A done or error card: { kind: 'done'|'error', title, text, actions: [{ label, primary, onClick, href }], share }.
     Done cards also offer "Share or save to Photos" where the device can share files (share: false leaves it out). */
  var ICONS = {
    done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>'
  };
  var doneAt = 0;
  T.notice = function (host, o) {
    host.innerHTML = '';
    if (!o) { host.hidden = true; return null; }
    if (o.kind !== 'error') {
      doneAt = Date.now();
      /* A "done" toast shown just before the card goes away; the card says the same thing. */
      var tst = doc.querySelector('.toast.is-done.show');
      if (tst) tst.classList.remove('show');
    }
    var box = doc.createElement('div');
    box.className = o.kind === 'error' ? 'tl-error' : 'tl-done';
    box.setAttribute('role', o.kind === 'error' ? 'alert' : 'status');
    var ic = doc.createElement('span');
    ic.className = o.kind === 'error' ? 'tl-error-ic' : 'tl-done-ic';
    ic.innerHTML = ICONS[o.kind === 'error' ? 'error' : 'done'];
    var txt = doc.createElement('div');
    var h = doc.createElement('h3'); h.textContent = o.title || '';
    var p = doc.createElement('p'); p.textContent = o.text || '';
    txt.appendChild(h); txt.appendChild(p);
    box.appendChild(ic); box.appendChild(txt);
    if (o.actions && o.actions.length) {
      var acts = doc.createElement('div');
      acts.className = 'tl-done-actions';
      o.actions.forEach(function (a) {
        var b = doc.createElement(a.href ? 'a' : 'button');
        if (a.href) b.href = a.href; else b.type = 'button';
        b.className = 'btn' + (a.primary ? ' btn-primary' : '');
        b.textContent = a.label;
        if (a.id) b.id = a.id;
        if (a.onClick) b.addEventListener('click', a.onClick);
        acts.appendChild(b);
      });
      box.appendChild(acts);
    }
    if (o.kind !== 'error' && o.share !== false && T.canShareFiles()) {
      var row = box.querySelector('.tl-done-actions');
      if (!row) { row = doc.createElement('div'); row.className = 'tl-done-actions'; box.appendChild(row); }
      /* Only files saved with this card (from 5 s before it): a card for copied text gets no Share button. */
      var since = Date.now() - 5000;
      var sh = doc.createElement('button');
      sh.type = 'button'; sh.className = 'btn tl-share-btn'; sh.hidden = true;
      sh.addEventListener('click', function () { T.shareRecent(sh, since); });
      row.insertBefore(sh, row.firstChild);
      var check = function () {
        var r = recentFiles(since);
        if (!r.length || !sh.isConnected) return;
        sh.hidden = false;
        sh.textContent = r.every(function (f) { return /^image\//.test(f.type); }) ? 'Share or save to Photos' : 'Share';
      };
      check(); setTimeout(check, 60); setTimeout(check, 1500);
    }
    host.appendChild(box);
    host.hidden = false;
    return box;
  };

  /* ---------- Published media (pictures and clips) ----------
     Pictures are made by the media session and land in assets/photos/tools/<slug>/ (hero.webp, card.webp, og.jpg,
     clip.jpg); clips in assets/media/tools/<slug>/ (clip.webm, clip.mp4). Both folders are left out of the offline
     precache (scripts/build.js ON_DEMAND). assets/photos/tools/media.json lists the files that exist,
     so a page never asks for a file that is not there (a 404 is a console error, and the tests keep the console clean).
     Markup: <img data-tl-src="image-compressor/hero.webp" alt=""> inside .tl-art or .tl-rel-pic;
             <figure class="tl-clip" data-tl-clip="image-compressor/clip" hidden> ... </figure>. */
  var mediaList = null;
  T.media = function () {
    if (mediaList) return mediaList;
    var url = root() + 'assets/photos/tools/media.json';
    mediaList = (global.fetch ? fetch(url, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { files: [] }; }) : Promise.resolve({ files: [] }))
      .catch(function () { return { files: [] }; })
      .then(function (j) { var set = {}; (j && j.files || []).forEach(function (f) { set[f] = true; }); return set; });
    mediaList.then(apply);
    return mediaList;
  };
  function apply(has) {
    var base = root() + 'assets/photos/tools/';
    var near = function (el, fn) {
      if (!('IntersectionObserver' in global)) { fn(); return; }
      var io = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fn(); } }, { rootMargin: '600px 0px' });
      io.observe(el);
    };
    Array.prototype.forEach.call(doc.querySelectorAll('img[data-tl-src]'), function (img) {
      var f = img.getAttribute('data-tl-src');
      if (!has[f]) { img.classList.remove('le-iw'); if (img.parentNode) img.parentNode.classList.remove('le-iwp'); return; }   /* no picture coming: the drawing under it shows, without the loading shimmer (app.js) */
      var go = function () {
        img.addEventListener('load', function () { img.parentNode.classList.add('has-img'); }, { once: true });
        img.src = base + f;
      };
      var art = img.closest('.tl-art');
      /* The hero art is hidden on narrow phones: do not download it there (it loads if the window widens). */
      if (art && getComputedStyle(art).display === 'none') {
        if (global.matchMedia) { var mq = matchMedia('(min-width: 560px)'); var once = function () { if (mq.matches) { (mq.removeEventListener ? mq.removeEventListener('change', once) : mq.removeListener(once)); go(); } }; if (mq.addEventListener) mq.addEventListener('change', once); else mq.addListener(once); }
        return;
      }
      if (img.closest('.tl-hero')) go(); else near(img, go);
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-tl-clip]'), function (fig) { clip(fig, has, base, root() + 'assets/media/tools/'); });
  }
  function clip(fig, has, base, vbase) {
    var stem = fig.getAttribute('data-tl-clip');
    /* Phones: a 640 px poster and video (clip-sm.*) when published, and no autoplay (the video loads on Play only). */
    var small = !!(global.matchMedia && matchMedia('(max-width: 699px)').matches);
    var pick = function (ext) { return small && has[stem + '-sm.' + ext] ? stem + '-sm.' + ext : (has[stem + '.' + ext] ? stem + '.' + ext : ''); };
    var poster = pick('jpg') ? base + pick('jpg') : '';
    var srcs = ['webm', 'mp4'].map(pick).filter(Boolean);
    if (!poster && !srcs.length) return;
    fig.hidden = false;
    var v = fig.querySelector('video');
    var btn = fig.querySelector('.tl-clip-btn');
    if (!v) return;
    if (poster) v.poster = poster;
    var save = !!(navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || '')));
    if (!srcs.length) { if (btn) btn.hidden = true; return; }
    var loaded = false;
    var load = function () {
      if (loaded) return; loaded = true;
      srcs.forEach(function (f) { var s = doc.createElement('source'); s.src = vbase + f; s.type = 'video/' + f.split('.').pop(); v.appendChild(s); });
      v.load();
    };
    var playing = false;
    var setBtn = function () { if (btn) { btn.querySelector('span').textContent = playing ? 'Pause' : 'Play'; btn.setAttribute('aria-pressed', playing ? 'false' : 'true'); } };
    var play = function () { load(); var p = v.play(); playing = true; setBtn(); if (p && p.catch) p.catch(function () { playing = false; setBtn(); }); };
    var pause = function () { v.pause(); playing = false; setBtn(); };
    var auto = !reduced() && !save && !small;
    if (btn) { btn.hidden = false; btn.addEventListener('click', function () { if (playing) { fig._user = 'pause'; pause(); } else { fig._user = 'play'; play(); } }); }
    setBtn();
    if (!('IntersectionObserver' in global)) return;
    new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        if (x.isIntersecting && auto && fig._user !== 'pause') play();
        else if (!x.isIntersecting && playing) pause();
      });
    }, { threshold: 0.35 }).observe(fig);
  }

  /* ---------- Toasts: 2 s on tool pages (tools.css moves them under the header, clear of the actions) ---------- */
  if (IT.say && doc.body && doc.body.classList.contains('tl-page') && !IT._tlShort) {
    IT._tlShort = true;
    var say = IT.say, cel = IT.celebrate;
    IT.say = function (msg, ms) { return say.call(IT, msg, ms || 2000); };
    /* A done card already says it where the person is looking: no second "Downloaded" toast over the page header
       (UI-CRAFT 18). Screen readers still hear it. */
    if (cel) IT.celebrate = function (msg, ms) { if (Date.now() - doneAt < 600) { T.announce(msg); return; } return cel.call(IT, msg, ms || 2000); };
  }

  /* ---------- Start ---------- */
  var start = function () { if (doc.querySelector('[data-tl-src], [data-tl-clip]')) T.media(); };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);

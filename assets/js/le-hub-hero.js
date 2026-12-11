/* The working tops of /photo/, /pdf/ and /tools/ (markup: scripts/build-pages.js showcaseHero and toolsHero; styles:
   assets/css/hub-hero.css). Loaded with defer. ES2018, no dependencies; it fetches only the samples it is asked for and
   the pet drawing (assets/js/pets/cat.js).

   - The drop zone: a file dropped (anywhere on the page) or chosen, or a sample, is shown with the jobs it can go to; a
     job then hands the file over and opens its tool. The hand-off is the same store the studios already read
     (LE.handoff in le-engine.js: IndexedDB "localeditor", store "kv", key "handoff"): the Design Studio opens the photo,
     the PDF Studio (?from=convert) and the tool pages (?from=hub, le-tool-ui.js; convert-to-pdf, le-convert-ui.js) open
     the files. Nothing leaves the device. A job clicked before a file asks for one; cancelling the picker opens the tool.
     On /tools/ the jobs offered follow the file's kind (photo, PDF, Office, text).
   - Search (in the sticky bar) on /photo/ and /pdf/: typing hides the demos and the studio section ([data-hs-show]) and
     filters the listing (cards carry data-k words and data-hc kinds); the kinds filter by kind. On /tools/ app.js's
     [data-tool-dir] filter does the filtering; here the featured row steps aside while it is on.
   - The sticky bar takes the header's place while scrolling down (html.hs-nav-off); scrolling up brings it back.
   - The cat: the footer's pet drawing rises from behind the drop card and watches the pointer.
   - The demo loops pause off screen and in a hidden tab (.is-off). */
(function () {
  'use strict';
  var doc = document, W = window;
  var hero = doc.querySelector('[data-hs]');
  if (!hero) return;
  var page = hero.getAttribute('data-hs');
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || doc).querySelectorAll(s)); };

  /* ---------- Kinds of file ---------- */
  function kindOf(f) {
    var n = String(f.name || '').toLowerCase(), t = String(f.type || '');
    if (/^image\//.test(t) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/.test(n)) return 'image';
    if (t === 'application/pdf' || /\.pdf$/.test(n)) return 'pdf';
    if (/\.(docx|doc|xlsx|xlsm|xls|ods|pptx|pptm|odt|rtf|epub)$/.test(n)) return 'office';
    if (/^text\//.test(t) || /\.(txt|log|md|markdown|csv|tsv|json|html?|xml|ya?ml)$/.test(n)) return 'text';
    return '';
  }
  var WANT = { photo: 'image', pdf: 'pdf' };
  var NAMES = { image: 'photo', pdf: 'PDF', office: 'Office file', text: 'text file' };
  var size = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; };
  var ext = function (f) { var m = /\.([a-z0-9]{1,5})$/i.exec(f.name || ''); return m ? m[1].toUpperCase() : (NAMES[kindOf(f)] || 'File'); };

  /* ---------- The hand-off ---------- */
  function handOff(files) {
    var kv = window.LE && window.LE.safe && window.LE.safe.kv;
    /* The shared store writes pictures as bytes where the browser refuses Blobs (Safari private windows). */
    if (kv) return kv.set('handoff', { blob: files[0], meta: { name: files[0].name, from: 'hub', files: files.map(function (f) { return { blob: f, name: f.name, type: f.type }; }) }, at: Date.now() });
    return new Promise(function (res, rej) {
      if (!W.indexedDB) { rej(new Error('no IndexedDB')); return; }
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error || new Error('no IndexedDB')); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({
            blob: files[0],
            meta: { name: files[0].name, from: 'hub', files: files.map(function (f) { return { blob: f, name: f.name, type: f.type }; }) },
            at: Date.now()
          }, 'handoff');
          tx.oncomplete = function () { db.close(); res(); };
          tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('not stored')); };
        } catch (e) { db.close(); rej(e); }
      };
    });
  }

  /* ---------- The drop zone ---------- */
  var drop = $('[data-hs-drop]', hero);
  var files = [];
  if (drop) (function () {
    var any = drop.getAttribute('data-hs-drop') === 'any';
    var want = WANT[drop.getAttribute('data-hs-drop')] || '';
    var zone = $('[data-hs-zone]', drop), input = $('[data-hs-input]', drop), live = $('[data-hs-live]', drop);
    var fileBox = $('[data-hs-file]', drop), thumb = $('[data-hs-thumb]', drop), docIc = $('[data-hs-doc]', drop);
    var nameEl = $('[data-hs-name]', drop), metaEl = $('[data-hs-meta]', drop), actsK = $('[data-hs-acts-k]', drop);
    var acts = $$('[data-hs-act]', drop);
    var pending = null, url = '', defaultAccept = input.getAttribute('accept') || '';
    var actsKText = actsK ? actsK.textContent : '';
    acts.forEach(function (a, i) { a.style.setProperty('--n', i); });

    /* /tools/: before a file only the jobs marked idle show; after, the jobs for its kind. */
    function showActs(kind) {
      if (!any) return;
      var n = 0;
      acts.forEach(function (a) {
        var k = a.getAttribute('data-kind') || '';
        var on = kind ? k.split(' ').indexOf(kind) >= 0 : k.indexOf('idle') >= 0;
        a.parentNode.hidden = !on;
        if (on) a.style.setProperty('--n', n++);
      });
      if (actsK) actsK.textContent = kind ? (n ? 'What to do with this ' + NAMES[kind] : '') : actsKText;
    }
    showActs('');

    function say(t) { if (live) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); } }

    function take(list, from) {
      list = [].slice.call(list || []).filter(Boolean);
      if (!list.length) return;
      var kind = any ? kindOf(list[0]) : want;
      var good = list.filter(function (f) { return kindOf(f) === kind; });
      if (!kind || !good.length) {
        say(any ? 'That kind of file has no tool here yet. Try the search above.' : 'That is not a ' + NAMES[want] + '. Choose a ' + NAMES[want] + ' file.');
        $('[data-hs-state]', drop).textContent = any ? 'That kind of file has no tool here yet. Try the search above.' : 'That is not a ' + NAMES[want] + '. Try another file.';
        return;
      }
      if (want === 'image' || (any && kind === 'image')) good = good.slice(0, 1);
      files = good;
      if (url) { URL.revokeObjectURL(url); url = ''; }
      var f = files[0];
      if (kind === 'image') { url = URL.createObjectURL(f); thumb.src = url; thumb.hidden = false; docIc.hidden = true; }
      else { thumb.hidden = true; thumb.removeAttribute('src'); docIc.hidden = false; docIc.setAttribute('data-ext', ext(f)); }
      nameEl.textContent = files.length > 1 ? files.length + ' files: ' + f.name + ' and more' : f.name;
      metaEl.textContent = size(files.reduce(function (t, x) { return t + (x.size || 0); }, 0)) + ' · ' + (from === 'sample' ? 'a sample, ' : '') + 'stays on this device';
      fileBox.hidden = false;
      drop.classList.add('has-file');
      showActs(kind);
      drop.classList.remove('is-fresh'); void drop.offsetWidth; drop.classList.add('is-fresh');
      setTimeout(function () { drop.classList.remove('is-fresh'); }, 900);
      if (pending) { var p = pending; pending = null; go(p); return; }
      say((files.length > 1 ? files.length + ' files are' : f.name + ' is') + ' ready. Pick what to do with ' + (files.length > 1 ? 'them.' : 'it.'));
      var first = acts.filter(function (a) { return !a.parentNode.hidden; })[0];
      if (first && from !== 'drop') { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
    }
    function clear() {
      files = []; pending = null;
      if (url) { URL.revokeObjectURL(url); url = ''; }
      fileBox.hidden = true; drop.classList.remove('has-file');
      showActs('');
      input.value = '';
      try { zone.focus({ preventScroll: true }); } catch (e) {}
    }
    function pick(accept) {
      input.setAttribute('accept', accept || defaultAccept);
      input.click();
    }
    function go(a, to) {
      var href = to || a.getAttribute('href');
      if (!files.length) { location.href = href; return; }
      drop.classList.add('is-busy'); a.classList.add('is-go');
      var studio = /\/studio\/(\?|$)/.test(href);
      handOff(files).then(function () {
        if (studio) { try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {} }
        location.href = href;
      }, function () {
        /* Not silent: the file did not travel (a browser that keeps nothing), so say so before the editor opens empty. */
        var IT = W.IT;
        if (IT && IT.toast) IT.toast('This browser could not pass your file on. Choose it again in the editor.', 2600);
        setTimeout(function () { location.href = href; }, IT && IT.toast ? 1500 : 0);
      });
    }

    zone.setAttribute('tabindex', '0');
    zone.setAttribute('role', 'button');
    zone.setAttribute('aria-label', ($('.hs-drop-h', drop) || zone).textContent.replace(/\s+/g, ' ').trim());
    zone.addEventListener('click', function (e) {
      if (e.target.closest('[data-hs-clear]')) { clear(); return; }
      if (drop.classList.contains('has-file')) return;
      pick();
    });
    zone.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === zone) { e.preventDefault(); if (!drop.classList.contains('has-file')) pick(); } });
    input.addEventListener('change', function () { if (input.files && input.files.length) take(input.files, 'pick'); input.value = ''; });
    /* Cancelling the picker that a job asked for opens that job's tool anyway. */
    input.addEventListener('cancel', function () { if (pending) { var p = pending; pending = null; location.href = p.getAttribute('href'); } });

    /* With a file in hand the studio's own links carry it too (the hero's "Open the Design Studio", the studio section's
       call, the header's button): a photo goes to /studio/, a PDF to /pdf-studio/?from=convert. */
    doc.addEventListener('click', function (e) {
      if (!files.length || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.hasAttribute('data-hs-act')) return;
      var u;
      try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
      if (u.origin !== location.origin) return;
      var kind = kindOf(files[0]), photoStudio = /\/studio\/$/.test(u.pathname), pdfStudio = /\/pdf-studio\/$/.test(u.pathname);
      if (!(kind === 'image' && photoStudio) && !(kind === 'pdf' && pdfStudio)) return;
      e.preventDefault();
      if (pdfStudio && !u.searchParams.get('from')) u.searchParams.set('from', 'convert');
      go(a, u.pathname + u.search + u.hash);
    }, true);

    acts.forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (files.length) { go(a); return; }
        pending = a;
        var k = (a.getAttribute('data-kind') || '').split(' ')[0];
        pick(any ? (k === 'image' ? 'image/*,.heic,.heif' : k === 'pdf' ? 'application/pdf,.pdf' : k === 'office' ? '.docx,.doc,.xlsx,.xls,.pptx,.odt,.ods,.rtf' : '') : '');
      });
    });

    function useSample(b) {
      if (b.classList.contains('is-loading')) return;
      b.classList.add('is-loading');
      var src = b.getAttribute('data-hs-sample'), name = b.getAttribute('data-name') || 'sample';
      fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (blob) {
        b.classList.remove('is-loading');
        var type = blob.type || (/\.pdf$/i.test(name) ? 'application/pdf' : 'image/webp');
        take([new File([blob], name, { type: type })], 'sample');
      }).catch(function () { b.classList.remove('is-loading'); say('The sample could not be opened. Check the connection and try again.'); });
    }
    $$('[data-hs-sample]', drop).forEach(function (b) { b.addEventListener('click', function () { useSample(b); }); });

    /* Preview a sample PDF before using it: a modal dialog with every page drawn by the bundled pdf.js (isEvalSupported
       off), scrollable; Close, Esc and a click on the backdrop close it, Tab stays inside, focus returns to the button.
       "Use this sample" picks the sample as a click on it would. */
    var modal = null, from = null, pdfjs = null;
    function loadPdfjs() {
      if (pdfjs) return pdfjs;
      pdfjs = new Promise(function (res, rej) {
        if (W.pdfjsLib) { res(W.pdfjsLib); return; }
        var s = doc.createElement('script');
        s.src = base + '../vendor/pdf.min.js';
        s.onload = function () { if (!W.pdfjsLib) { rej(new Error('pdf.js')); return; } W.pdfjsLib.GlobalWorkerOptions.workerSrc = base + '../vendor/pdf.worker.min.js'; res(W.pdfjsLib); };
        s.onerror = function () { pdfjs = null; rej(new Error('pdf.js')); };
        doc.head.appendChild(s);
      });
      return pdfjs;
    }
    var me = doc.querySelector('script[src*="le-hub-hero.js"]');
    var base = me ? me.getAttribute('src').replace(/le-hub-hero\.js.*$/, '') : '../assets/js/';
    function build() {
      modal = doc.createElement('dialog');
      modal.className = 'hs-modal';
      modal.setAttribute('aria-labelledby', 'hs-modal-title');
      modal.setAttribute('data-hs-modal', '');
      modal.innerHTML = '<div class="hs-modal-box"><header class="hs-modal-head"><div><p class="hs-modal-k">Sample PDF</p><h2 id="hs-modal-title" class="hs-modal-title"></h2><p class="hs-modal-meta" data-hs-modal-meta></p></div>' +
        '<button type="button" class="hs-modal-x" data-hs-modal-close aria-label="Close the preview"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>' +
        '<div class="hs-modal-pages" data-hs-modal-pages tabindex="0" aria-label="Pages"></div>' +
        '<footer class="hs-modal-foot"><button type="button" class="btn btn-lg" data-hs-modal-close>Close</button><button type="button" class="btn btn-primary btn-lg" data-hs-modal-use>Use this sample</button></footer></div>';
      doc.body.appendChild(modal);
      $$('[data-hs-modal-close]', modal).forEach(function (b) { b.addEventListener('click', close); });
      modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
      modal.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
      modal.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (e.key !== 'Tab') return;
        var f = $$('button, [tabindex="0"], a[href]', modal).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
        if (!f.length) return;
        var i = f.indexOf(doc.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      });
      $('[data-hs-modal-use]', modal).addEventListener('click', function () {
        var b = from && $('[data-hs-sample="' + from.getAttribute('data-hs-preview') + '"]', drop);
        close();
        if (b) useSample(b);
      });
    }
    function close() {
      if (!modal || !modal.open) return;
      modal.close();
      doc.documentElement.classList.remove('hs-modal-on');
      var pages = $('[data-hs-modal-pages]', modal);
      pages.innerHTML = '';
      if (from) { try { from.focus({ preventScroll: true }); } catch (e) { from.focus(); } }
    }
    function preview(btn) {
      if (!modal) build();
      from = btn;
      var src = btn.getAttribute('data-hs-preview');
      $('#hs-modal-title', modal).textContent = (btn.getAttribute('data-title') || '').split(',')[0];
      var meta = $('[data-hs-modal-meta]', modal), pages = $('[data-hs-modal-pages]', modal);
      meta.textContent = 'Loading…';
      pages.innerHTML = '';
      pages.scrollTop = 0;
      if (modal.showModal) modal.showModal(); else modal.setAttribute('open', '');
      doc.documentElement.classList.add('hs-modal-on');
      $('[data-hs-modal-use]', modal).focus();
      Promise.all([loadPdfjs(), fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })]).then(function (x) {
        return x[0].getDocument({ data: new Uint8Array(x[1]), isEvalSupported: false }).promise;
      }).then(function (pdf) {
        if (from !== btn || !modal.open) return;
        meta.textContent = pdf.numPages + (pdf.numPages === 1 ? ' page' : ' pages') + ' · opens on this device';
        var width = Math.min(760, pages.clientWidth - 32), dpr = Math.min(2, W.devicePixelRatio || 1);
        var chain = Promise.resolve();
        for (var n = 1; n <= pdf.numPages; n++) (function (n) {
          chain = chain.then(function () { return pdf.getPage(n); }).then(function (pg) {
            if (from !== btn || !modal.open) return;
            var v1 = pg.getViewport({ scale: 1 }), scale = width / v1.width, v = pg.getViewport({ scale: scale * dpr });
            var c = doc.createElement('canvas');
            c.width = Math.round(v.width); c.height = Math.round(v.height);
            c.style.width = Math.round(v.width / dpr) + 'px';
            c.className = 'hs-modal-page';
            c.setAttribute('role', 'img');
            c.setAttribute('aria-label', 'Page ' + n + ' of ' + pdf.numPages);
            pages.appendChild(c);
            return pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
          });
        })(n);
        return chain;
      }).catch(function () { if (from === btn) meta.textContent = 'The preview could not be shown. You can still use the sample.'; });
    }
    $$('[data-hs-preview]', drop).forEach(function (b) { b.addEventListener('click', function () { preview(b); }); });

    /* Files dragged anywhere over the page land here (inputs keep their own drops). */
    var depth = 0;
    var hasFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return !!t && [].indexOf.call(t, 'Files') >= 0; };
    doc.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; depth++; drop.classList.add('is-over'); });
    doc.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove('is-over'); });
    doc.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    doc.addEventListener('drop', function (e) {
      depth = 0; drop.classList.remove('is-over');
      if (!hasFiles(e)) return;
      e.preventDefault();
      take(e.dataTransfer.files, 'drop');
      if (hero.getBoundingClientRect().bottom < 80) { try { drop.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); } catch (err) {} }
    });
    W.addEventListener('pagehide', function () { drop.classList.remove('is-busy'); $$('.is-go', drop).forEach(function (a) { a.classList.remove('is-go'); }); });
    W.addEventListener('pageshow', function (e) { if (e.persisted) drop.classList.remove('is-busy'); });
  })();

  var reduced = function () { return !!(W.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };

  /* ---------- Search and kinds: /photo/ and /pdf/ ---------- */
  var q = $('[data-hs-q]');
  var list = $('[data-hs-list]');
  if (q && list) (function () {
    var cards = $$('li[data-hc]', list);
    var groups = $$('.pg-group', list);
    var pills = $$('[data-hs-cat]', list);
    var shows = $$('[data-hs-show]');
    var empty = $('[data-hs-empty]', list), found = $('[data-hs-found]', list);
    var bar = $('[data-hs-pillbar]', list);
    var BANDS = ['plain', 'grid', 'ink', 'steel', 'blue'];
    var cat = 'all';
    function press() { pills.forEach(function (p) { p.setAttribute('aria-pressed', p.getAttribute('data-hs-cat') === cat ? 'true' : 'false'); }); }
    function apply() {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var searching = words.length > 0, was = list.classList.contains('is-searching');
      list.classList.toggle('is-searching', searching);
      shows.forEach(function (s) { s.hidden = searching; });
      /* The demos and the studio section fold away above the bar: keep the bar where the reader is typing. */
      if (searching !== was) toBar();
      var total = 0;
      cards.forEach(function (li) {
        var hay = li.getAttribute('data-k') || '';
        var inCat = cat === 'all' || (' ' + li.getAttribute('data-hc') + ' ').indexOf(' ' + cat + ' ') >= 0;
        var ok = inCat && words.every(function (w) { return hay.indexOf(w) >= 0; });
        li.hidden = !ok;
        if (ok) total++;
      });
      var b = 0;
      groups.forEach(function (g) {
        var n = $$('li[data-hc]', g).filter(function (li) { return !li.hidden; }).length;
        g.hidden = n === 0;
        var c = $('.pg-sub span', g);
        if (c) c.textContent = n;
        if (n) g.setAttribute('data-band', BANDS[b++ % BANDS.length]);
      });
      if (empty) { empty.hidden = total > 0; var e = $('[data-hs-query]', empty); if (e) e.textContent = q.value.trim(); }
      if (found) {
        found.hidden = !searching;
        found.innerHTML = '';
        if (searching) { var bb = doc.createElement('b'); bb.textContent = total; found.appendChild(bb); found.appendChild(doc.createTextNode(total === 1 ? ' tool matches. Clear the search to see everything.' : ' tools match. Clear the search to see everything.')); }
      }
    }
    function toBar() {
      var pin = $('[data-hs-pin]', list);
      if (!pin) return;
      var top = pin.getBoundingClientRect().top + W.pageYOffset - (parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--header-h')) || 64) - 8;
      if (W.pageYOffset > top || (q === doc.activeElement && pin.getBoundingClientRect().top > innerHeight * 0.6)) W.scrollTo(0, Math.max(0, top));
    }
    q.addEventListener('input', function () {
      if (q.value.trim() && cat !== 'all') { cat = 'all'; press(); }
      apply();
    });
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && q.value) { q.value = ''; apply(); } });
    /* Enter jumps to the first result. */
    q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var first = cards.filter(function (li) { return !li.hidden; })[0];
      var a = first && first.querySelector('a');
      if (a && q.value.trim()) { e.preventDefault(); a.focus(); }
    });
    pills.forEach(function (p) {
      p.addEventListener('click', function () {
        var pinEl = $('[data-hs-pin]', list);
        var wasStuck = !!(bar && pinEl && pinEl.getBoundingClientRect().top < bar.getBoundingClientRect().top + 1);
        cat = p.getAttribute('data-hs-cat');
        if (q.value) q.value = '';
        press(); apply();
        /* A kind picked while the bar is stuck starts its list from the top, just under the bar (which stays stuck). */
        if (wasStuck) {
          var align = function () { W.scrollTo(0, pinEl.getBoundingClientRect().top + W.pageYOffset - (parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--header-h')) || 64) - 8); };
          align(); requestAnimationFrame(align);
        }
        if (p.parentNode.scrollTo) p.parentNode.scrollTo({ left: Math.max(0, p.offsetLeft - 24), behavior: reduced() ? 'auto' : 'smooth' });
      });
    });
    if (q.value.trim()) apply();
  })();

  /* ---------- /tools/: app.js filters; the featured row and the drop zone step aside while it does ---------- */
  var dir = doc.querySelector('main[data-tool-dir]');
  if (page === 'tools' && dir) (function () {
    var tp = $('[data-tp]');
    var input = $('[data-dir-search]');
    function sync() {
      var now = dir.getAttribute('data-dir-now') || 'all';
      var searching = !!(input && input.value.trim());
      if (tp) tp.hidden = searching || now !== 'all';
    }
    if (W.MutationObserver) new MutationObserver(sync).observe(dir, { attributes: true, attributeFilter: ['data-dir-now'] });
    if (input) {
      input.addEventListener('input', function () { setTimeout(sync, 0); });
      input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && input.value) { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); } });
    }
    sync();
  })();

  /* ---------- The hero's search and the bar's search: one index, two fields ----------
     Typing in either carries over to the other (the bar's field drives the filter: le-hub-hero.js on /photo/ and /pdf/,
     app.js on /tools/). The hero's field says how many tools match; Enter takes the reader to the results, with the
     caret in the bar's field; Escape clears both. */
  var hq = $('[data-hs-hq]', hero);
  var bq = $('[data-hs-pillbar] input[type="search"]');
  if (hq && bq) (function () {
    var hint = $('[data-hs-hfound]', hero);
    var shown = function () { return $$(page === 'tools' ? '.tl-grid > li' : 'li[data-hc]').filter(function (li) { return !li.hidden && !li.closest('[hidden]'); }).length; };
    function sayCount() {
      if (!hint) return;
      var v = hq.value.trim();
      hint.hidden = !v;
      if (!v) return;
      var n = shown();
      hint.innerHTML = '';
      var b = doc.createElement('b'); b.textContent = n;
      hint.appendChild(b);
      hint.appendChild(doc.createTextNode(n === 1 ? ' tool matches. ' : ' tools match. '));
      if (n) { var k = doc.createElement('kbd'); k.textContent = 'Enter'; hint.appendChild(doc.createTextNode('Press ')); hint.appendChild(k); hint.appendChild(doc.createTextNode(' to see them')); }
    }
    hq.addEventListener('input', function () {
      bq.value = hq.value;
      bq.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(sayCount, 0);
    });
    bq.addEventListener('input', function (e) { if (e.isTrusted && hq.value !== bq.value) hq.value = bq.value; if (e.isTrusted) sayCount(); });
    hq.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && hq.value) { hq.value = ''; bq.value = ''; bq.dispatchEvent(new Event('input', { bubbles: true })); sayCount(); return; }
      if (e.key !== 'Enter' || !hq.value.trim()) return;
      e.preventDefault();
      var pinEl = $('[data-hs-pin]');
      if (pinEl) W.scrollTo(0, Math.max(0, pinEl.getBoundingClientRect().top + W.pageYOffset - (parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--header-h')) || 64) - 8));
      try { bq.focus({ preventScroll: true }); var l = bq.value.length; bq.setSelectionRange(l, l); } catch (err) { bq.focus(); }
    });
    if (bq.value && !hq.value) hq.value = bq.value;
  })();

  /* ---------- The sticky bar takes the header's place ----------
     While the bar is stuck (its pin has passed under the header) and the reader scrolls down, the site header slides
     away and the bar moves up into its band (html.hs-nav-off, CSS); scrolling up brings the header back. An open menu in
     the header, or focus inside it, keeps it. */
  var pin = $('[data-hs-pin]'), sbar = $('[data-hs-pillbar]');
  var topBar = doc.querySelector('.le-top');
  if (pin && sbar && topBar) (function () {
    var root = doc.documentElement, lastY = W.pageYOffset, raf = 0;
    root.classList.add('hs-bars');
    var headH = function () { return parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) || 64; };
    function menuOpen() { return !!topBar.querySelector('[aria-expanded="true"]') || topBar.contains(doc.activeElement); }
    function tick() {
      raf = 0;
      var y = W.pageYOffset, dy = y - lastY;
      var stuck = pin.getBoundingClientRect().top < headH() + 8 + 0.5;
      sbar.classList.toggle('is-stuck', stuck);
      if (!stuck || menuOpen()) root.classList.remove('hs-nav-off');
      else if (dy > 4) root.classList.add('hs-nav-off');
      else if (dy < -4) root.classList.remove('hs-nav-off');
      if (Math.abs(dy) > 4 || !stuck) lastY = y;
    }
    W.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
    topBar.addEventListener('focusin', function () { root.classList.remove('hs-nav-off'); });
    tick();
  })();

  /* ---------- The pet: the footer's own drawing (assets/js/pets/cat.js), rising from behind the drop card ----------
     Pet files call window.LEFootPet.define(id, def); the footer (le-footer.js) may own that hook already, so each define
     is passed on to it. The pet loads after the page has painted. It watches the pointer, blinks, and stretches up while
     a file is dragged over the card; under reduced motion it simply sits there. */
  var petBox = $('[data-hs-pet]', hero);
  if (petBox) (function () {
    var still = reduced();
    var me = doc.querySelector('script[src*="le-hub-hero.js"]');
    var base = me ? me.getAttribute('src').replace(/le-hub-hero\.js.*$/, '') : '../assets/js/';
    var prev = W.LEFootPet;
    W.LEFootPet = { define: function (id, d) { if (id === 'cat' && !petBox.firstChild) show(d); if (prev && prev.define) prev.define(id, d); } };
    var eyes = [], head = null, px = null, py = null, raf = 0, blinkT = 0, on = false;
    function show(d) {
      petBox.innerHTML = d.svg;
      [].forEach.call(petBox.querySelectorAll('[data-origin]'), function (el) { var o = (el.getAttribute('data-origin') || '').split(' '); if (o.length === 2) el.style.transformOrigin = o[0] + 'px ' + o[1] + 'px'; });
      eyes = [].map.call(petBox.querySelectorAll('.fp-eye'), function (e) { return { el: e, p: e.querySelector('.fp-pupil'), r: +e.getAttribute('data-r') || 4 }; });
      head = petBox.querySelector('.fp-head');
      if (still) return;
      petBox.classList.add('is-in');
      petBox.classList.toggle('is-live', on);
      blink();
    }
    function track() {
      raf = 0;
      if (!on || px === null || still) return;
      eyes.forEach(function (e) {
        if (!e.p) return;
        var b = e.el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        var dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy) || 1, k = Math.min(1, dist / 260) * e.r / dist;
        e.p.style.transform = 'translate(' + (dx * k).toFixed(2) + 'px,' + (dy * k).toFixed(2) + 'px)';
      });
      if (head) {
        var r = petBox.getBoundingClientRect(), hx = (px - (r.left + r.width / 2)) / innerWidth, hy = (py - (r.top + r.height / 2)) / innerHeight;
        head.style.transform = 'rotate(' + Math.max(-6, Math.min(6, hx * 12)).toFixed(2) + 'deg) translate(' + (hx * 5).toFixed(1) + 'px,' + (hy * 3).toFixed(1) + 'px)';
      }
    }
    function blink() {
      clearTimeout(blinkT);
      if (still) return;
      if (on) { petBox.classList.remove('is-blink'); void petBox.offsetWidth; petBox.classList.add('is-blink'); }
      blinkT = setTimeout(blink, 2600 + Math.random() * 3400);
    }
    doc.addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(track); }, { passive: true });
    var wrap = petBox.parentNode, dropEl = $('[data-hs-drop]', wrap);
    if (dropEl && W.MutationObserver) new MutationObserver(function () {
      var over = dropEl.classList.contains('is-over');
      wrap.classList.toggle('is-over', over);
      petBox.classList.toggle('is-joy', over || dropEl.classList.contains('has-file'));
    }).observe(dropEl, { attributes: true, attributeFilter: ['class'] });
    function live() { petBox.classList.toggle('is-live', on && !still && !!petBox.firstChild); }
    if ('IntersectionObserver' in W) new IntersectionObserver(function (xs) { on = xs[0].isIntersecting && !doc.hidden; live(); }).observe(wrap);
    else on = true;
    doc.addEventListener('visibilitychange', function () { on = !doc.hidden && on; live(); });
    function load() { var s = doc.createElement('script'); s.src = base + 'pets/cat.js'; s.async = true; doc.body.appendChild(s); }
    if (doc.readyState === 'complete') setTimeout(load, 60); else W.addEventListener('load', function () { setTimeout(load, 60); });
  })();

  /* ---------- Loops pause off screen and in a hidden tab ---------- */
  var loops = $$('.hs-demos, .tp-row');
  if (loops.length && 'IntersectionObserver' in W) {
    var seen = new Map();
    var paint = function () { loops.forEach(function (el) { el.classList.toggle('is-off', doc.hidden || !seen.get(el)); }); };
    var io = new IntersectionObserver(function (xs) { xs.forEach(function (x) { seen.set(x.target, x.isIntersecting); }); paint(); }, { rootMargin: '80px 0px' });
    loops.forEach(function (el) { io.observe(el); });
    doc.addEventListener('visibilitychange', paint);
  }
})();

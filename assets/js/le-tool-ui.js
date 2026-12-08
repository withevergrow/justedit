/* JustEdit tool pages: shared behaviour for the tool-page system (assets/css/tools.css, docs/redesign/tools-system.md).
   Load after app.js (it uses window.IT). Exposes window.LETool. ES2018, no dependencies.

   LETool.app(el)            -> a controller for one .tl-app: state(), step(), status(), progress(), done(), error(), clear()
   LETool.drop(zone, opts)   -> IT.dropzone on a .tl-drop, plus a drop anywhere on the page; returns the <input type=file>
   LETool.prefs(key, defs)   -> { get(), set(patch) } remembered on this device as localStorage "le-tool-<key>" (JSON)
   LETool.chips(group, cb)   -> one-of-many chips (role=radiogroup, aria-checked) with arrow keys; returns { get, set }
   LETool.copy(btn, text)    -> copies, the button label morphs to "Copied" for 1.5 s
   LETool.saving(a, b)       -> { pct, smaller, text } for a before/after byte size
   LETool.countUp(el, to, f) -> a number that counts up (instant under reduced motion)
   LETool.compare(el)        -> wires a .tl-compare slider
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
    var input = IT.dropzone(zone, { accept: opts.accept, multiple: opts.multiple, paste: opts.paste, onFiles: opts.onFiles, heic: opts.heic });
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
    return c;
  };

  /* A done or error card: { kind: 'done'|'error', title, text, actions: [{ label, primary, onClick, href }] } */
  var ICONS = {
    done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>'
  };
  T.notice = function (host, o) {
    host.innerHTML = '';
    if (!o) { host.hidden = true; return null; }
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
      if (!has[f]) return;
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
    if (cel) IT.celebrate = function (msg, ms) { return cel.call(IT, msg, ms || 2000); };
  }

  /* ---------- Start ---------- */
  var start = function () { if (doc.querySelector('[data-tl-src], [data-tl-clip]')) T.media(); };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(window);

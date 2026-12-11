/* JustEdit: the Word art studio. A dialog over LE.wordart (le-wordart.js, docs/WORDART.md) built on the shared studio
   dialog shell (LE.lab, le-studio-lab.js, docs/STUDIO-LAB.md):
     Library (left)    the ten styles as list tiles, then the chosen style's ready-made looks as picture tiles
     Stage (middle)    the live picture; the stage bar: Shuffle the look, Undo, Redo, light or dark page, zoom
     Settings (right)  "Your words" first (the key section), then Font (any family in the font library), Colours, the
                       style's own settings in sections, and "More settings" closed
     Footer            Download picture (left), Add to design or Replace (right)
   The settings are drawn from each style's `controls`, so a style file needs no UI code of its own (a `custom` control
   mounts its own). On a phone the stage sits on top and two tabs, Library and Settings, share the rest.

   window.LEWordArtStudio.mount(shell, opts) → { state(), setStyle(id), set(patch), say(text, bad), undo(), redo(), ready, destroy() }
     shell           what LE.lab.open gave (lib, stage, canvas, stagebar, insp, footLeft, footRight, primary, setSub, tab, root)
     opts.style      the style to open with ('brush'); opts.initial: a spec to open with (Edit word art)
     opts.words      words to start with (the selected text layer), when there is no opts.initial
     opts.onAdd(canvas, meta)   "Add to design" / "Replace": the picture at page size; meta = { name, style, spec }
     opts.addLabel   the primary button's words
     opts.designPhotos()        → [{ name, thumb (url), load() → Promise<canvas | image> }]: photos already in the design
   Nothing leaves the device. localStorage "le-wordart-studio" keeps the last style, its settings and the page colour. */
(function (global) {
  'use strict';
  var doc = document, LE = global.LE;
  if (!LE || !LE.wordart) return;
  var W = LE.wordart, KEY = 'le-wordart-studio';
  var GROUP_ORDER = ['Words', 'Shape', 'Photo', 'Letters', 'Look', 'Backdrop'];
  var GROUP_TITLE = { Words: 'Word options', Shape: 'Shape', Photo: 'Photo', Letters: 'Letters', Look: 'Look', Backdrop: 'Backdrop' };

  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage full or blocked: the studio still works */ } }
  var uid = 0;
  /* The words the person typed, kept for this visit (this tab) so a reopened studio starts from them. null: nothing typed
     yet, so every style shows its own sample words. */
  var WORDS_KEY = 'le-wordart-words', sessionWords;
  function typedWords() {
    if (sessionWords !== undefined) return sessionWords;
    try { var v = global.sessionStorage.getItem(WORDS_KEY); sessionWords = typeof v === 'string' && v.trim() ? v.slice(0, 4000) : null; } catch (e) { sessionWords = null; }
    return sessionWords;
  }
  function keepWords(v) {
    sessionWords = typeof v === 'string' && v.trim() ? v : null;
    try { if (sessionWords == null) global.sessionStorage.removeItem(WORDS_KEY); else global.sessionStorage.setItem(WORDS_KEY, sessionWords); } catch (e) { /* storage blocked: kept in memory for this page */ }
  }
  function nid(p) { return 'wa-' + p + '-' + (++uid); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function typingIn(t) { return t && (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button)$/.test(t.type)) || t.isContentEditable); }

  function mount(shell, opts) {
    opts = opts || {};
    var lab = LE.lab;
    if (!lab || !shell || !shell.insp) return null;
    var saved = load();
    var st = { style: null, spec: null, def: null, kept: saved.specs || {}, page: saved.page === 'dark' || saved.page === 'light' ? saved.page : (doc.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'), alive: true, sig: '', syncs: [], customs: [], zoom: 1 };
    var root = shell.root;
    root.classList.add('sxwa');

    /* ---------- Stage ---------- */
    var art = el('canvas', 'sx-lab-art sxwa-art');
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', 'Word art preview');
    var poster = el('img', 'sx-lab-art sxwa-poster');
    poster.alt = ''; poster.decoding = 'async';
    poster.addEventListener('load', function () { fit(); });
    poster.addEventListener('error', function () { poster.removeAttribute('src'); });
    var frame = el('div', 'sxwa-frame');
    frame.appendChild(poster); frame.appendChild(art);
    shell.canvas.appendChild(frame);
    var note = el('p', 'sx-lab-stage-note sxwa-note');
    note.setAttribute('aria-live', 'polite');
    shell.stage.appendChild(note);
    /* a picture that could not be drawn says so on the stage itself (the footer line is hidden on a phone), with Try again */
    var oops = el('div', 'sxwa-oops');
    oops.hidden = true;
    oops.setAttribute('role', 'alert');
    var oopsText = el('p'), oopsBtn = lab.btn('Try again', { kind: 'primary', run: function () { retry(); } });
    oops.appendChild(oopsText); oops.appendChild(oopsBtn);
    shell.stage.appendChild(oops);
    var retry = function () {};
    var oopsKind = '';
    function fail(text, again, kind) { oopsKind = kind || 'draw'; oopsText.textContent = text; retry = again || function () {}; oopsBtn.hidden = !again; oops.hidden = false; say(text, true); }
    /* fine(): the message goes. fine('draw'): only a message about drawing goes (a redraw must not hide "could not be added") */
    function fine(kind) { if (!oops.hidden && (!kind || kind === oopsKind)) { oops.hidden = true; say(''); } }
    var bar = shell.stagebar;
    var bShuffle = lab.btn('Shuffle the look', { icon: 'shuffle', run: shuffle, title: 'A new designed look in this style. Your words stay.' });
    var bUndo = lab.btn('Undo', { icon: 'undo', run: function () { undo(); }, title: 'Undo (Ctrl+Z)' });
    var bRedo = lab.btn('Redo', { icon: 'redo', run: function () { redo(); }, title: 'Redo (Ctrl+Shift+Z)' });
    bar.appendChild(bShuffle); bar.appendChild(sep()); bar.appendChild(bUndo); bar.appendChild(bRedo); bar.appendChild(sep());
    var pageSeg = lab.seg(bar, [['light', 'Light page'], ['dark', 'Dark page']], st.page, function (v) { page(v); });
    pageSeg.el.classList.add('sxwa-pageseg');
    pageSeg.el.setAttribute('aria-label', 'Preview on');
    bar.appendChild(sep());
    /* one button: Zoom in (twice the size, the stage scrolls), then Zoom to fit */
    var bZoom = lab.btn('Zoom in', { run: function () { zoom(st.zoom > 1.01 ? 1 : 2); draw(false); } });
    bZoom.classList.add('sxwa-zoom');
    bar.appendChild(bZoom);
    function sep() { return el('span', 'sx-lab-sep'); }
    /* The picture's size is set here in pixels, from the room the stage has and the picture's own shape. Left to the
       stylesheet (max-height: 100% inside a stage whose height comes from its top and bottom edges) Safari on an iPhone
       gave the picture no height at all, so nothing showed. */
    function fit() {
      var w = Math.round(fitW() * (st.zoom > 1.01 ? st.zoom : 1));
      if (w > 0) { frame.style.width = w + 'px'; frame.classList.add('is-sized'); }
    }
    function zoom(z) {
      st.zoom = Math.max(1, Math.min(2, z));
      var on = st.zoom > 1.01;
      shell.canvas.classList.toggle('sxwa-zoomed', on);
      fit();
      bZoom.lastChild.textContent = on ? 'Zoom to fit' : 'Zoom in';
      bZoom.setAttribute('aria-pressed', String(on));
    }
    function fitW() {
      var r = shell.canvas.getBoundingClientRect(), cs = global.getComputedStyle(shell.canvas);
      var aw = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ah = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var live = frame.classList.contains('is-on') && art.width && art.height;
      var ar = live ? art.width / art.height : (poster.naturalWidth && poster.naturalHeight ? poster.naturalWidth / poster.naturalHeight : 4 / 3);
      if (!(aw > 0) || !(ah > 0)) return 0;
      if (!live) ah = Math.min(ah, 420);
      return Math.max(80, Math.min(aw, ah * ar));
    }
    function page(p) {
      st.page = p === 'dark' ? 'dark' : 'light';
      root.dataset.page = st.page;
      pageSeg.set(st.page);
      persist();
    }

    /* ---------- Footer and head ---------- */
    var status = el('span', 'sx-lab-status sxwa-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    var bSave = lab.btn('Download picture', { icon: 'download', run: download });
    shell.footLeft.appendChild(bSave);
    shell.footLeft.appendChild(status);
    var addLabel = opts.addLabel || 'Add to design';
    var bAdd = lab.btn(addLabel, { icon: 'plus', kind: 'primary', size: 'lg', run: add });
    bAdd.classList.add('sxwa-add');
    shell.footRight.appendChild(bAdd);
    if (!opts.onAdd) bAdd.hidden = true;
    var headSave = shell.actions ? shell.actions.querySelector('.sx-lab-btn:not(.is-primary)') : null;
    if (shell.actions) {
      var bLibrary = lab.btn('Library', { run: function () { tabletLibrary(!root.classList.contains('lib-open')); } });
      bLibrary.classList.add('sxwa-tablet-library');
      bLibrary.setAttribute('aria-expanded', String(root.classList.contains('lib-open')));
      shell.actions.prepend(bLibrary);
    }
    function tabletLibrary(open) {
      shell.openLib(open);
      if (bLibrary) bLibrary.setAttribute('aria-expanded', String(open));
    }
    var sayT = 0;
    function say(text, bad) {
      status.textContent = text || ''; status.classList.toggle('is-bad', !!bad);
      clearTimeout(sayT);
      /* on a phone the line floats over the sheet: it leaves after a few seconds */
      if (text && !bad && global.matchMedia && global.matchMedia('(max-width: 760px)').matches) sayT = setTimeout(function () { if (status.textContent === text) status.textContent = ''; }, 3500);
    }

    /* ---------- Library: the styles, then the looks of the chosen style ---------- */
    var libStyles = el('section', 'sx-lab-group sxwa-styles');
    libStyles.appendChild(el('h3', null, 'Styles'));
    var styleTiles = lab.tiles(libStyles, W.catalog.map(function (c) { return { id: c.id, name: c.name, sub: c.desc, pic: W.root + 'assets/photos/wordart/' + c.id + '.webp' }; }), {
      list: true, onPick: function (it) { if (it.id !== st.style) { remember(); setStyle(it.id); } }
    });
    Array.prototype.forEach.call(styleTiles.el.children, function (t, i) { var c = W.catalog[i]; t.querySelector('.sx-lab-tile-pic').style.background = 'linear-gradient(135deg, ' + c.tint[0] + ', ' + c.tint[1] + ')'; var im = t.querySelector('img'); if (im) im.onerror = function () { im.remove(); }; });
    var libLooks = el('section', 'sx-lab-group sxwa-looks');
    var looksHead = el('h3');
    libLooks.appendChild(looksHead);
    var looksHost = el('div');
    libLooks.appendChild(looksHost);
    var libPhotos = el('section', 'sx-lab-group sxwa-rebus-photos');
    var libTab = 'posters';
    var libTabs = lab.seg(shell.lib, [['posters', 'Posters'], ['puzzles', 'Puzzles'], ['photos', 'Photos'], ['styles', 'Styles']], libTab, function (tab) {
      libTab = tab;
      looks();
    });
    libTabs.el.classList.add('sxwa-rebus-tabs');
    libTabs.el.setAttribute('aria-label', 'Rebus library');
    libTabs.el.hidden = true;
    libPhotos.hidden = true;
    shell.lib.appendChild(libStyles);
    shell.lib.appendChild(libLooks);
    shell.lib.appendChild(libPhotos);

    var thumbs = {}, io = null;
    function looks() {
      var def = st.def, sid = st.style;
      var rebus = sid === 'rebus';
      libTabs.el.hidden = !rebus;
      libStyles.hidden = rebus && libTab !== 'styles';
      libPhotos.hidden = !rebus || libTab !== 'photos';
      libLooks.hidden = rebus && libTab !== 'posters' && libTab !== 'puzzles';
      if (io) io.disconnect();
      if (libLooks.hidden) return;
      var presets = rebus ? def.presets.filter(function (p) { return (p.spec.mode === 'poster') === (libTab === 'posters'); }) : def.presets;
      looksHost.textContent = '';
      looksHead.textContent = '';
      looksHead.appendChild(doc.createTextNode(rebus ? (libTab === 'posters' ? 'Poster templates' : 'Classic rebuses') : 'Ready-made looks'));
      if (!rebus) looksHead.appendChild(el('small', null, W.info(sid).name));
      var t = lab.tiles(looksHost, presets.map(function (p) {
        var pic = rebus && p.spec.mode === 'poster' ? W.root + 'assets/photos/wordart/rebus/' + p.id + '.webp' : '';
        return { id: p.id, name: p.name, pic: pic };
      }), { onPick: function (it) { usePreset(it.id); } });
      var queue = [];
      Array.prototype.forEach.call(t.el.children, function (tile, i) {
        var p = presets[i], k = sid + ':' + p.id, pic = tile.querySelector('.sx-lab-tile-pic');
        var staticImage = pic.querySelector('img');
        tile.title = p.name;
        if (staticImage) {
          staticImage.onerror = function () { staticImage.remove(); ready.push({ p: p, pic: pic, k: k, tile: tile }); next(); };
        } else if (thumbs[k]) { pic.classList.remove('is-loading'); var im = new Image(); im.alt = ''; im.src = thumbs[k]; pic.appendChild(im); }
        else { tile.dataset.k = k; queue.push({ p: p, pic: pic, k: k, tile: tile }); }
      });
      /* drawn small, one at a time, as they come into view */
      var waiting = {};
      queue.forEach(function (q) { waiting[q.k] = q; });
      var busy = false, ready = [];
      function next() {
        if (busy || !st.alive || st.style !== sid) return;
        var q = ready.shift();
        if (!q || !q.tile.isConnected || libLooks.hidden) return;
        busy = true;
        W.render(W.presetSpec(def, q.p.id), { size: 280, fast: true }).then(function (cv) {
          try { thumbs[q.k] = cv.toDataURL('image/png'); } catch (e) { return; }
          q.pic.classList.remove('is-loading');
          var im = new Image(); im.alt = ''; im.src = thumbs[q.k];
          q.pic.appendChild(im);
        }, function () { q.pic.classList.remove('is-loading'); }).then(function () { busy = false; (global.requestIdleCallback || setTimeout)(next, { timeout: 300 }); });
      }
      if ('IntersectionObserver' in global) {
        io = new IntersectionObserver(function (ents) {
          ents.forEach(function (en) { if (!en.isIntersecting) return; io.unobserve(en.target); var q = waiting[en.target.dataset.k]; if (q) { ready.push(q); next(); } });
        }, { root: shell.lib, rootMargin: '200px' });
        queue.forEach(function (q) { io.observe(q.tile); });
      } else { ready = queue.slice(); next(); }
    }
    function usePreset(pid) {
      var def = st.def, next = W.presetSpec(def, pid);
      if (st.style === 'rebus') {
        apply(next, true);
        tabletLibrary(false);
        say('Template loaded.');
        return;
      }
      if (st.typed != null) next.text = st.typed;   /* typed words stay; until then a look shows the style's own */
      Object.keys(st.spec || {}).forEach(function (key) { if (typeof st.spec[key] === 'string' && /^mem:/.test(st.spec[key])) next[key] = st.spec[key]; });
      apply(W.clean(def, next), true);
      say(st.typed != null ? 'Look changed. Your words stay.' : 'Look changed.');
    }

    /* ---------- History: Undo and Redo inside the dialog ---------- */
    var past = [], future = [], lastPush = 0, lastKind = '';
    function snapshot() { return st.spec ? { style: st.style, spec: clone(st.spec), typed: st.typed } : null; }
    /* call before a change: the state before it goes on the stack (typing in one field within a second is one step) */
    function remember(kind) {
      var s = snapshot();
      if (!s) return;
      var now = Date.now();
      if (kind && kind === lastKind && (now - lastPush < 1000 || st.dragging)) { lastPush = now; return; }
      if (past.length && same(past[past.length - 1], s)) return;
      past.push(s); if (past.length > 80) past.shift();
      future = []; lastPush = now; lastKind = kind || '';
      histButtons();
    }
    function histButtons() { bUndo.disabled = !past.length; bRedo.disabled = !future.length; }
    function travel(from, to) {
      var s = from.pop();
      if (!s) return;
      var cur = snapshot();
      if (cur) to.push(cur);
      lastKind = '';
      setTyped(s.typed == null ? null : s.typed);
      if (s.style !== st.style) setStyle(s.style, s.spec, true);
      else apply(W.clean(st.def, s.spec), false);
      histButtons();
    }
    function undo() { travel(past, future); say(past.length || future.length ? 'Undone.' : ''); }
    function redo() { travel(future, past); say('Redone.'); }

    /* ---------- Drawing: one render at a time, the newest request wins ---------- */
    var want = null, running = false, lastFull = 0, slow = 0, turn = 0;
    var BUSY_AFTER = 140, GIVE_UP = 20000;
    var heavy = false;
    function working(on) { frame.classList.toggle('is-busy', on); if (LE.fb) LE.fb.work(art, on); else art.classList.toggle('is-busy', on); }
    function draw(fast) {
      want = { fast: !!fast, spec: st.spec };
      if (!running) pump();
    }
    /* a render that never answers (a font or a photo that hangs on a bad connection) must not hold up every later one */
    function within(p, ms) {
      return new Promise(function (resolve, reject) {
        var t = setTimeout(function () { reject(new Error('That is taking too long to draw. Check your connection and try again.')); }, ms);
        p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
      });
    }
    function previewSize() {
      var r = shell.canvas.getBoundingClientRect(), d = Math.min(2, global.devicePixelRatio || 1);
      return Math.max(360, Math.min(1400, Math.round(Math.max(r.width || 700, (r.height || 500)) * d * Math.min(st.zoom, 2))));
    }
    function pump() {
      if (!want || !st.alive) return;
      var job = want, t0 = Date.now(), mine = ++turn;
      want = null;
      running = true;
      clearTimeout(slow);
      /* the last picture stays, dimmed, until the new one is ready */
      slow = setTimeout(function () { working(true); }, BUSY_AFTER);
      var size = previewSize();
      var made = function () {
        var t1 = Date.now(), r = W.render(job.spec, { size: job.fast ? Math.min(640, size) : size, fast: job.fast });
        if (!job.fast) heavy = Date.now() - t1 > BUSY_AFTER;
        return r;
      };
      /* one that held the page up last time lets a frame out first, so the picture is seen waiting */
      if (heavy && !job.fast) { working(true); made = new Promise(function (res) { setTimeout(res, 40); }).then(made); }
      else try { made = made(); } catch (e) { made = Promise.reject(e); }
      within(Promise.resolve(made), GIVE_UP).then(function (cv) {
        if (!st.alive || mine !== turn || job.spec.style !== st.style) return;
        if (!cv.width || !cv.height) throw new Error('That could not be drawn. Try other words.');
        art.width = cv.width; art.height = cv.height;
        var ctx = art.getContext('2d');
        if (!ctx) throw new Error('This browser ran out of room for the picture. Close other tabs and try again.');
        ctx.drawImage(cv, 0, 0);
        art.style.aspectRatio = cv.width + ' / ' + cv.height;
        frame.classList.add('is-on');
        fit();
        fine('draw');
        note.textContent = job.spec.mode === 'poster' && st.style === 'rebus' ? '' : W.info(st.style).name;
        if (!job.fast) lastFull = Date.now();
      }).then(null, function (err) {
        if (!st.alive || mine !== turn) return;
        if (want) return;   /* a newer picture is already asked for: it speaks for itself */
        note.textContent = W.info(st.style) ? W.info(st.style).name : '';
        fail((err && err.message) || 'That could not be drawn. Try other words.', function () { fine(); draw(false); });
      }).then(function () {
        if (mine !== turn) return;
        clearTimeout(slow);
        working(false);
        running = false;
        if (Date.now() - t0 > 900 && job.fast) settleDelay = 400;
        if (want) pump();
      });
    }
    var settle = 0, settleDelay = 200;
    /* a change from a control: final false while a slider moves (a quick, coarse picture), true when it lands */
    function change(patch, final, kind) {
      if (!st.spec) return;
      if (final !== false || !st.dragging) { remember(kind || Object.keys(patch).join(',')); st.dragging = final === false; }
      /* the words set by the person (typed, pasted, dictated, a suggestion picked, Reset): from here they stay through every
         style and look. An empty box, or the style's own sample again, is "not typed": the next style shows its own words. */
      if (typeof patch.text === 'string') setTyped(patch.text.trim() && patch.text !== sample() ? patch.text : null);
      st.spec = W.clean(st.def, Object.assign({}, st.spec, patch));
      clearTimeout(settle);
      if (final === false) { draw(true); settle = setTimeout(function () { st.dragging = false; draw(false); }, settleDelay); }
      else { st.dragging = false; draw(false); persist(); refresh(); }
    }
    /* a whole new spec (a look, Shuffle, Undo): redraw everything */
    function apply(spec, record) {
      if (record) remember();
      st.spec = spec;
      draw(false); persist(); refresh(true);
    }

    function persist() {
      if (st.style && st.spec) st.kept[st.style] = portable(st.spec);
      save({ style: st.style, specs: st.kept, page: st.page });
    }
    /* what may be kept between visits: photos chosen in this visit live in memory only, so their keys are dropped */
    function portable(spec) { var o = clone(spec); Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string' && /^mem:/.test(o[k])) delete o[k]; }); return o; }

    /* ---------- Settings, drawn from the style's own controls ---------- */
    function controlsFor(spec, more) { return W.controls(st.def, Object.assign({}, spec, { more: more })).filter(function (c) { return c && (!c.when || c.when(Object.assign({}, spec, { more: more }))); }); }
    function plan() {
      var all = controlsFor(st.spec, true), base = controlsFor(st.spec, false), inBase = {};
      base.forEach(function (c) { inBase[c.id] = 1; });
      var hasMore = all.some(function (c) { return c.id === 'more'; });
      var list = all.filter(function (c) { return c.id !== 'more'; }).map(function (c) { return { c: c, more: hasMore && !inBase[c.id] }; });
      return list;
    }
    function signature(list) { return list.map(function (x) { return x.c.id + ':' + x.c.type + ':' + (x.c.options ? x.c.options.length : 0) + (x.more ? 'm' : ''); }).join('|'); }
    function refresh(force) {
      var list = plan(), sig = signature(list);
      if (force || sig !== st.sig) { build(list, sig); return; }
      st.customs.forEach(function (x) { if (x && x.update) try { x.update(st.spec); } catch (e) { /* a control's own redraw */ } });
      st.syncs.forEach(function (f) { f(st.spec); });
    }
    function sync(fn) { st.syncs.push(fn); fn(st.spec); }
    function resetKeys(keys, label) {
      var d = st.def.defaults, p = {}, any = false;
      keys.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(d, k) && !same(d[k], st.spec[k])) { p[k] = clone(d[k]); any = true; } });
      if (!any) { say(label + ' are already as they started.'); return; }
      change(p, true, 'reset');
      say(label + ' reset.');
    }

    var MAKE = {
      text: function (c, host) {
        var many = (c.rows || 1) > 1, inp = el(many ? 'textarea' : 'input', many ? 'sx-lab-textarea' : 'sx-lab-input');
        if (many) inp.rows = c.rows; else inp.type = 'text';
        inp.maxLength = c.max || 400;
        if (c.placeholder) inp.placeholder = c.placeholder;
        inp.id = nid('t');
        inp.value = st.spec[c.id];
        var t = 0;
        inp.addEventListener('input', function () { clearTimeout(t); var v = inp.value; t = setTimeout(function () { var p = {}; p[c.id] = v; change(p, true, 'type:' + c.id); }, 110); });
        lab.field(host, c.label, inp, { hint: c.help });
        sync(function (s) { if (doc.activeElement !== inp && inp.value !== s[c.id]) inp.value = s[c.id]; });
        return inp;
      },
      range: function (c, host) {
        var inp = el('input', 'sxwa-range');
        inp.type = 'range'; inp.min = c.min; inp.max = c.max; inp.step = c.step || (c.max - c.min) / 100; inp.id = nid('r');
        function fmt(v) { var s = c.step && c.step >= 1 ? Math.round(v) : Math.round(v * 100) / 100; return (c.unit === '%' && c.max <= 1 ? Math.round(v * 100) : s) + (c.unit || ''); }
        inp.value = st.spec[c.id];
        var f = lab.field(host, c.label, inp, { hint: c.help, value: fmt(st.spec[c.id]) });
        inp.addEventListener('input', function () { var p = {}; p[c.id] = Number(inp.value); f.setValue(fmt(p[c.id])); change(p, false, 'slide:' + c.id); });
        inp.addEventListener('change', function () { var p = {}; p[c.id] = Number(inp.value); change(p, true, 'slide:' + c.id); });
        sync(function (s) { if (doc.activeElement !== inp || !st.dragging) { inp.value = s[c.id]; f.setValue(fmt(s[c.id])); } });
      },
      select: function (c, host) {
        var ctl;
        if (c.options.length <= 3 || (c.options.length === 4 && c.options.every(function (o) { return String(o[1]).length <= 9; }))) {
          ctl = lab.seg(null, c.options, st.spec[c.id], function (v) { var p = {}; p[c.id] = v; change(p, true); });
        } else {
          var wrap = el('div', 'sxwa-opts');
          wrap.setAttribute('role', 'group');
          c.options.forEach(function (o) {
            var b = el('button', 'sx-lab-chip', o[1]); b.type = 'button'; b.dataset.v = o[0];
            b.addEventListener('click', function () { var p = {}; p[c.id] = o[0]; change(p, true); });
            wrap.appendChild(b);
          });
          ctl = { el: wrap, set: function (v) { Array.prototype.forEach.call(wrap.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); }); } };
        }
        ctl.el.setAttribute('aria-label', c.label);
        lab.field(host, c.label, ctl.el, { hint: c.help });
        sync(function (s) { ctl.set(s[c.id]); });
      },
      toggle: function (c, host) {
        var b = el('button', 'sxwa-switch');
        b.type = 'button';
        b.setAttribute('role', 'switch');
        b.appendChild(el('span', 'sxwa-switch-text', c.label));
        b.appendChild(el('span', 'sxwa-switch-knob'));
        b.addEventListener('click', function () { var p = {}; p[c.id] = !st.spec[c.id]; change(p, true); });
        var f = el('div', 'sx-lab-field');
        f.appendChild(b);
        if (c.help) f.appendChild(el('p', 'sx-lab-hint', c.help));
        host.appendChild(f);
        sync(function (s) { b.setAttribute('aria-checked', s[c.id] ? 'true' : 'false'); });
      },
      color: function (c, host) {
        var box = el('label', 'sxwa-color'), inp = el('input'), hx = el('span', 'sxwa-hex');
        inp.type = 'color'; inp.id = nid('c'); inp.value = st.spec[c.id];
        inp.setAttribute('aria-label', c.label);
        box.appendChild(inp); box.appendChild(hx);
        inp.addEventListener('input', function () { var p = {}; p[c.id] = inp.value.toUpperCase(); hx.textContent = p[c.id]; change(p, false, 'colour:' + c.id); });
        inp.addEventListener('change', function () { var p = {}; p[c.id] = inp.value.toUpperCase(); change(p, true, 'colour:' + c.id); });
        lab.field(host, c.label, box, { hint: c.help });
        sync(function (s) { if (doc.activeElement !== inp) inp.value = s[c.id]; hx.textContent = s[c.id]; });
      },
      colors: function (c, host) { colorList(c, null, host); },
      palette: function (c, host) { colorList(c, c.options || [], host); },
      font: function (c, host) { fontField(c, host); },
      image: function (c, host) { imageField(c, host); },
      seed: function (c, host) {
        var b = lab.btn(c.label || 'Shuffle', { icon: 'shuffle', run: function () { var p = {}; p[c.id] = 1 + Math.floor(Math.random() * 999998); change(p, true); } });
        b.classList.add('sxwa-seed');
        var f = el('div', 'sx-lab-field');
        f.appendChild(b);
        if (c.help) f.appendChild(el('p', 'sx-lab-hint', c.help));
        host.appendChild(f);
      },
      custom: function (c, host) {
        var box = el('div', 'sxwa-custom');
        lab.field(host, c.label, box, { hint: c.help });
        if (typeof c.mount === 'function') {
          try {
            st.customs.push(c.mount(box, { spec: function () { return st.spec; }, set: function (p, final) { change(p, final !== false); }, W: W, say: say }) || null);
          } catch (e) { box.appendChild(el('p', 'sx-lab-hint', 'This setting could not be shown.')); }
        }
      }
    };
    /* a list of colours: ready-made sets first (palette), then each colour as its own swatch to change */
    function colorList(c, options, host) {
      var box = el('div', 'sxwa-colors'), sets = el('div', 'sx-lab-palettes'), row = el('div', 'sx-lab-swatches sxwa-swatches');
      (options || []).forEach(function (o) {
        var b = el('button', 'sx-lab-palette'); b.type = 'button';
        b.title = o.name; b.setAttribute('aria-label', 'Colours: ' + o.name);
        o.colors.forEach(function (x) { var i = el('i'); i.style.background = x; b.appendChild(i); });
        b.dataset.v = o.colors.join(',');
        b.addEventListener('click', function () { var p = {}; p[c.id] = o.colors.slice(); change(p, true); });
        sets.appendChild(b);
      });
      var n = -1;
      function swatches(s) {
        row.textContent = '';
        var list = s[c.id] || [];
        list.forEach(function (v, i) {
          var lb = el('label', 'sxwa-swatch'); lb.title = 'Colour ' + (i + 1);
          var inp = el('input'); inp.type = 'color'; inp.value = v;
          inp.setAttribute('aria-label', c.label + ', colour ' + (i + 1));
          lb.style.background = v;
          inp.addEventListener('input', function () { var a = st.spec[c.id].slice(); a[i] = inp.value.toUpperCase(); lb.style.background = a[i]; var p = {}; p[c.id] = a; change(p, false, 'colour:' + c.id + i); });
          inp.addEventListener('change', function () { var a = st.spec[c.id].slice(); a[i] = inp.value.toUpperCase(); var p = {}; p[c.id] = a; change(p, true, 'colour:' + c.id + i); });
          lb.appendChild(inp);
          row.appendChild(lb);
        });
        var min = c.min || 1, max = c.max || (options ? list.length : 6);
        if (list.length < max) row.appendChild(lab.btn('Add colour', { size: 'sm', icon: 'plus', run: function () { var a = st.spec[c.id].slice(); a.push(a[a.length - 1] || '#888888'); var p = {}; p[c.id] = a; change(p, true); } }));
        if (list.length > min && list.length > 1 && (c.min != null || !options)) row.appendChild(lab.btn('Remove', { size: 'sm', run: function () { var a = st.spec[c.id].slice(0, -1); var p = {}; p[c.id] = a; change(p, true); } }));
      }
      if (options && options.length) box.appendChild(sets);
      box.appendChild(row);
      lab.field(host, c.label, box, { hint: c.help });
      sync(function (s) {
        var cur = (s[c.id] || []).join(',');
        Array.prototype.forEach.call(sets.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === cur)); });
        if (!row.contains(doc.activeElement) || (s[c.id] || []).length !== n) { n = (s[c.id] || []).length; swatches(s); }
      });
    }
    /* a font: the picker over every family in the library and the originals, and the families this style is tuned for */
    function fontField(c, host) {
      var f = lab.field(host, c.label, null, { hint: c.help });
      var pick = lab.fontPicker(f.el, { value: st.spec[c.id], sample: sampleOf(), onChange: function (fam) { choose(fam); } });
      f.el.insertBefore(pick.el, f.el.querySelector('.sx-lab-hint'));
      function choose(fam) {
        var p = Object.assign({}, c.also || {});
        p[c.id] = fam;
        say('Getting ' + fam + ' ready');
        change(p, true, 'font:' + c.id);
        /* a face fetched for the first time: draw again once it is in, so the picture never keeps a stand-in */
        var F = LE.fonts;
        if (F && F.load) Promise.resolve(F.load(fam, { weights: [400, 700] })).catch(function () {}).then(function () { if (st.alive && st.spec && st.spec[c.id] === fam) { draw(false); say(''); } });
      }
      var sug = (c.options || []).map(function (o) { return typeof o === 'string' ? o : o[0]; }).filter(Boolean);
      if (sug.length) {
        var row = el('div', 'sxwa-fontchips');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', 'Suggested for ' + W.info(st.style).name);
        var lb = el('span', 'sxwa-fontchips-label', 'Suggested');
        row.appendChild(lb);
        sug.forEach(function (fam) {
          var b = el('button', 'sx-lab-chip sxwa-fontchip', fam); b.type = 'button'; b.dataset.v = fam;
          b.addEventListener('click', function () { pick.set(fam); choose(fam); });
          row.appendChild(b);
          W.font(fam, 400).then(function () { b.style.fontFamily = '"' + fam + '", var(--font)'; });
        });
        f.el.insertBefore(row, f.el.querySelector('.sx-lab-hint'));
        sync(function (s) { Array.prototype.forEach.call(row.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === s[c.id])); }); });
      }
      sync(function (s) { pick.set(s[c.id]); });
      fontPanels.push(pick);
    }
    var fontPanels = [];
    function sampleOf() { var t = String((st.spec && st.spec.text) || '').replace(/\s+/g, ' ').trim(); return t.length > 1 && t.length <= 16 ? t : ''; }
    function imageField(c, host) {
      var box = el('div', 'sxwa-image'), cur = el('div', 'sxwa-image-cur'), grid = el('div', 'sxwa-image-grid'), btns = el('div', 'sx-lab-row');
      var pickF = el('input');
      pickF.type = 'file'; pickF.accept = 'image/*'; pickF.hidden = true;
      btns.appendChild(lab.btn('Choose a photo', { icon: 'image', run: function () { pickF.click(); } }));
      pickF.addEventListener('change', function () {
        var f = pickF.files && pickF.files[0];
        pickF.value = '';
        if (!f) return;
        var u = URL.createObjectURL(f);
        W.loadImage(u).then(function (im) { use(im, u); }, function () { URL.revokeObjectURL(u); say('That photo could not be opened. Try a JPG or PNG.', true); });
      });
      /* a chosen photo is kept at up to 2400 px on its long edge, in memory, for this visit */
      function use(im, revoke) {
        var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.min(1, 2400 / Math.max(iw, ih));
        var cv = W.canvas(iw * k, ih * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        if (revoke) URL.revokeObjectURL(revoke);
        var p = {}; p[c.id] = W.images.put(cv);
        change(p, true);
      }
      function tile(label, thumb, on) {
        var b = el('button', 'sxwa-image-tile'); b.type = 'button';
        b.title = label; b.setAttribute('aria-label', label);
        var im = new Image(); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = thumb;
        b.appendChild(im);
        b.addEventListener('click', on);
        return b;
      }
      (c.samples || []).forEach(function (name) {
        var key = 'sample:' + name, b = tile('Sample photo: ' + name.replace(/-\d+$/, ''), W.images.url(key), function () { var p = {}; p[c.id] = key; change(p, true); });
        b.dataset.v = key;
        grid.appendChild(b);
      });
      var mine = opts.designPhotos ? opts.designPhotos() : [];
      mine.slice(0, 8).forEach(function (ph) {
        grid.insertBefore(tile('From this design: ' + ph.name, ph.thumb, function () { Promise.resolve(ph.load()).then(function (im) { if (im) use(im); }); }), grid.firstChild);
      });
      /* a photo slot that may stay empty (its default is no photo) can be cleared again */
      if (st.def.defaults[c.id] === '') btns.appendChild(lab.btn('No photo', { run: function () { var p = {}; p[c.id] = ''; change(p, true); } }));
      box.appendChild(cur); box.appendChild(btns); box.appendChild(pickF); box.appendChild(grid);
      lab.field(host, c.label, box, { hint: c.help });
      function show(s) {
        var key = s[c.id], pic = W.images.get(key);
        cur.textContent = '';
        if (pic) { var t = W.canvas(120, 80); W.cover(t.getContext('2d'), pic, 0, 0, 120, 80); cur.appendChild(t); }
        cur.appendChild(el('span', '', /^mem:/.test(key || '') ? 'Your photo' : key ? 'Sample photo' : 'No photo yet'));
        Array.prototype.forEach.call(grid.children, function (b) { b.setAttribute('aria-pressed', String(!!b.dataset.v && b.dataset.v === key)); });
      }
      sync(function (s) {
        show(s);
        var key = s[c.id];
        if (key && !W.images.get(key)) W.images.load(key).then(function (im) {
          if (im && st.alive && box.isConnected && st.spec[c.id] === key) show(st.spec);
        });
      });
    }

    /* The panel: Your words (key), Shape (Words in a shape), Font, Colours, the style's sections, More settings (closed). */
    var openState = {}, focusedOnce = false;
    function build(list, sig) {
      var keepFocus = doc.activeElement && shell.insp.contains(doc.activeElement) ? doc.activeElement.closest('[data-cid]') : null, keepId = keepFocus ? keepFocus.dataset.cid : null;
      var scroll = shell.insp.scrollTop;
      Array.prototype.forEach.call(shell.insp.querySelectorAll('details.sx-lab-sec'), function (d) { if (d.dataset.sec) openState[st.style + ':' + d.dataset.sec] = d.open; });
      st.customs.forEach(function (x) { if (x && x.destroy) try { x.destroy(); } catch (e) { /* a control's own clean-up */ } });
      st.customs = []; st.syncs = []; fontPanels = [];
      st.sig = sig;
      shell.insp.textContent = '';
      var words = list.filter(function (x) { return x.c.id === 'text' && x.c.type === 'text'; })[0];
      var used = {};
      function put(host, x) {
        var make = MAKE[x.c.type];
        if (!make) return;
        var wrap = el('div', 'sxwa-ctl');
        wrap.dataset.cid = x.c.id;
        host.appendChild(wrap);
        var r = make(x.c, wrap);
        used[x.c.id] = 1;
        return r;
      }
      function sec(name, title, items, o) {
        if (!items.length) return null;
        o = o || {};
        var keys = [];
        items.forEach(function (x) { keys.push(x.c.id); if (x.c.also) keys = keys.concat(Object.keys(x.c.also)); });
        if (o.extraKeys) keys = keys.concat(o.extraKeys);
        var open = Object.prototype.hasOwnProperty.call(openState, st.style + ':' + name) ? openState[st.style + ':' + name] : o.open !== false;
        var body = lab.section(shell.insp, title, { key: !!o.key, open: open, reset: o.noReset ? null : function () { resetKeys(keys, o.what || title); } });
        var d = body.parentNode;
        d.dataset.sec = name;
        d.classList.add('sxwa-sec-' + name.toLowerCase());
        items.forEach(function (x) { put(body, x); });
        return body;
      }

      libPhotos.textContent = '';
      if (st.style === 'rebus') {
        var photos = list.filter(function (x) { return x.c.group === 'Photos' && x.c.type === 'image'; });
        libPhotos.appendChild(el('h3', null, 'Poster photos'));
        libPhotos.appendChild(el('p', 'sx-lab-hint', photos.length ? 'Use [1], [2] or [3] in your words to place a photo.' : 'Choose a poster template to use photo slots.'));
        photos.forEach(function (x) { put(libPhotos, x); });
      }
      /* 1. Your words */
      if (words) {
        var body = lab.section(shell.insp, 'Your words', { key: true, reset: function () { resetKeys(['text'], 'The words'); } });
        body.parentNode.dataset.sec = 'words';
        var wrap = el('div', 'sxwa-ctl'); wrap.dataset.cid = 'text'; body.appendChild(wrap);
        var ta = el('textarea', 'sx-lab-textarea is-hero sxwa-words');
        ta.id = nid('words'); ta.rows = Math.max(2, Math.min(5, words.c.rows || 3)); ta.maxLength = words.c.max || 400;
        ta.placeholder = words.c.placeholder || 'Type your words';
        ta.value = st.spec.text;
        ta.setAttribute('aria-label', 'Your words');
        ta.spellcheck = true;
        var count = el('output', 'sxwa-count');
        function counted(v) { count.textContent = Array.from(v).length + ' of ' + ta.maxLength; }
        counted(ta.value);
        var t = 0;
        /* the box still holding the style's sample is "not typed", whatever fired the event (focus, an IME that opened and
           closed, a script): change() compares the words with the sample */
        ta.addEventListener('input', function () { counted(ta.value); clearTimeout(t); var v = ta.value; t = setTimeout(function () { change({ text: v }, true, 'type:text'); }, 90); });
        var lb = el('label', 'sxwa-words-label'); lb.htmlFor = ta.id; lb.appendChild(el('span', null, 'Type what the picture should say')); lb.appendChild(count);
        wrap.appendChild(lb); wrap.appendChild(ta);
        if (words.c.help) wrap.appendChild(el('p', 'sx-lab-hint', words.c.help));
        sync(function (s) { if (doc.activeElement !== ta && ta.value !== s.text) { ta.value = s.text; counted(ta.value); } });
        used.text = 1;
        if (!focusedOnce && !(global.matchMedia && global.matchMedia('(max-width: 760px)').matches)) { focusedOnce = true; try { ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* focus is a nicety */ } }
      }
      var rest = list.filter(function (x) { return !used[x.c.id]; });
      var main = rest.filter(function (x) { return !x.more; }), more = rest.filter(function (x) { return x.more; });
      /* 2. Shape (Words in a shape: the one thing after the words) */
      sec('Shape', 'Shape', main.filter(function (x) { return x.c.group === 'Shape'; }), { what: 'The shape settings', extraKeys: ['source', 'shape', 'shapePath', 'shapeRule', 'shapeName', 'family'] });
      /* 3. Font */
      sec('Font', 'Font', main.filter(function (x) { return x.c.type === 'font'; }), { what: 'The fonts' });
      /* 4. Colours */
      var colourKeys = Object.keys(st.def.defaults).filter(function (k) { var v = st.def.defaults[k]; return k !== 'bg' && (W.hex(v) && typeof v === 'string' || (Array.isArray(v) && v.length && W.hex(v[0]))); });
      sec('Colours', 'Colours', main.filter(function (x) { return x.c.group === 'Colours' && x.c.type !== 'font'; }), { what: 'The colours', extraKeys: colourKeys });
      /* 5. The style's own sections, in a steady order */
      var groups = [];
      main.forEach(function (x) { var g = x.c.group || 'Look'; if (g === 'Shape' || g === 'Colours' || x.c.type === 'font') return; if (groups.indexOf(g) < 0) groups.push(g); });
      groups.sort(function (a, b) { var ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b); return (ia < 0 ? 50 : ia) - (ib < 0 ? 50 : ib); });
      groups.forEach(function (g) { sec(g, GROUP_TITLE[g] || g, main.filter(function (x) { return (x.c.group || 'Look') === g && x.c.type !== 'font' && x.c.group !== 'Shape' && x.c.group !== 'Colours'; }), { what: 'The ' + (GROUP_TITLE[g] || g).toLowerCase() + ' settings' }); });
      /* 6. More settings */
      sec('More', 'More settings', more, { open: false, what: 'The extra settings' });
      if (keepId) { var back = shell.insp.querySelector('[data-cid="' + keepId + '"] button, [data-cid="' + keepId + '"] input, [data-cid="' + keepId + '"] textarea'); if (back) back.focus({ preventScroll: true }); }
      shell.insp.scrollTop = scroll;
    }

    /* ---------- Opening a style ---------- */
    function setStyle(sid, spec, fromHistory) {
      if (!W.info(sid)) sid = W.catalog[0].id;
      if (st.style && st.spec) st.kept[st.style] = portable(st.spec);
      st.style = sid;
      var info = W.info(sid);
      shell.card.classList.toggle('is-rebus', sid === 'rebus');
      styleTiles.set(sid);
      shell.setSub(sid === 'rebus' ? 'Mix lettering, shapes and pictures.' : info.name + ': ' + info.desc + '.');
      /* something good at once: the style's own picture on a first open. After that the last picture stays, dimmed, until
         the new style has drawn (never an empty stage while a picture or a script downloads). */
      fine();
      if (!frame.classList.contains('is-on')) {
        var cover = sid === 'rebus' && !spec && !st.kept[sid] ? 'rebus/type-notes' : sid;
        poster.src = W.root + 'assets/photos/wordart/' + cover + '.webp';
        fit();
      } else { clearTimeout(slow); slow = setTimeout(function () { working(true); }, BUSY_AFTER); }
      note.textContent = 'Getting ' + info.name + ' ready';
      root.classList.add('is-loading');
      return within(W.load(sid), GIVE_UP).then(function (def) {
        if (!st.alive || st.style !== sid) return false;
        st.def = def;
        if (sid === 'rebus') {
          libTab = 'posters';
          libTabs.set(libTab);
        }
        var start = spec || st.kept[sid] || (def.startPreset ? W.presetSpec(def, def.startPreset) : null);
        st.spec = W.clean(def, start);
        if (spec && !fromHistory) {
          /* opened from a picture on the page: its words are the person's, unless they are still the style's sample */
          if (st.spec.text.trim() && st.spec.text !== def.defaults.text) setTyped(st.spec.text);
        } else if (!spec && !fromHistory) {
          if (st.typed != null) st.spec.text = st.typed;   /* typed words follow through every style */
          else if (sid !== 'rebus') st.spec.text = def.defaults.text;   /* nothing typed: this style's own sample (a rebus keeps its template's words) */
        }
        root.classList.remove('is-loading');
        st.sig = '';
        refresh(true);
        looks();
        draw(false);
        persist();
        return true;
      }, function (err) {
        if (!st.alive || st.style !== sid) return false;
        root.classList.remove('is-loading');
        clearTimeout(slow); working(false);
        note.textContent = info.name;
        fail((err && err.message) || 'That style did not load. Check your connection and try again.', function () { fine(); setStyle(sid, spec, fromHistory); });
        return false;
      });
    }
    /* the person's words: from the selected text layer, else what they typed earlier in this visit */
    function sample() { return st.def ? st.def.defaults.text : ''; }
    function setTyped(v) { st.typed = typeof v === 'string' && v.trim() ? v : null; keepWords(st.typed); }
    st.typed = opts.initial ? null : (typeof opts.words === 'string' && opts.words.trim() ? opts.words.slice(0, 4000) : typedWords());
    if (!opts.initial && st.typed != null) keepWords(st.typed);

    /* ---------- Actions ---------- */
    function shuffle() {
      if (!st.spec) return;
      W.randomise(st.spec).then(function (s) { if (!st.alive || s.style !== st.style) return; apply(s, true); say('A new look. Undo brings the last one back.'); });
    }
    function name() { var t = String(st.spec.text || '').replace(/\s+/g, ' ').trim().slice(0, 28); return W.info(st.style).name + (t ? ': ' + t : ''); }
    function full(size) { return W.render(st.spec, { size: size }); }
    function busy(b, on, text) {
      b.disabled = on;
      var s = b.lastChild;
      if (on) { b.dataset.label = s.textContent; s.textContent = text; } else if (b.dataset.label) s.textContent = b.dataset.label;
    }
    /* true when a canvas really holds a picture. A phone that has run out of canvas memory hands back a canvas that draws
       nothing (and reads back clear), with no error. */
    function drawn(cv) {
      try {
        if (!cv || !cv.width || !cv.height) return false;
        var t = W.canvas(48, 48), x = t.getContext('2d');
        x.drawImage(cv, 0, 0, 48, 48);
        var d = x.getImageData(0, 0, 48, 48).data;
        for (var i = 3; i < d.length; i += 4) if (d[i] > 8) return true;
        return false;
      } catch (e) { return true; }   /* cannot be read: let it through, the page shows the truth */
    }
    /* the picture at page size; a size the device cannot hold is tried again smaller */
    function fullSafe(sizes) {
      var size = sizes[0];
      return within(full(size), 45000).then(function (cv) {
        if (drawn(cv) || !String(st.spec.text || '').trim()) return cv;
        throw new Error('This device could not draw it that large.');
      }).then(null, function (err) { if (sizes.length > 1) return fullSafe(sizes.slice(1)); throw err; });
    }
    var adding = false;
    function add() {
      if (!st.spec || !opts.onAdd || adding) return;
      adding = true;
      fine();
      busy(bAdd, true, 'Adding');
      if (shell.primary) shell.primary.disabled = true;
      function done() { adding = false; busy(bAdd, false); if (shell.primary) shell.primary.disabled = false; }
      var top = opts.size || 2400;
      fullSafe([top, 1600, 1100].filter(function (v, i) { return i === 0 || v < top; })).then(function (cv) {
        return opts.onAdd(cv, { name: name(), style: st.style, spec: portable(st.spec), live: clone(st.spec) });
      }).then(function () { if (st.alive) done(); }, function (err) {
        done();
        fail((err && err.message) || 'That could not be added. Try again.', function () { fine(); add(); }, 'add');
      });
    }
    function download() {
      if (!st.spec) return;
      busy(bSave, true, 'Drawing it full size');
      full(2400).then(function (cv) {
        cv.toBlob(function (blob) {
          busy(bSave, false);
          if (!blob) { say('That picture could not be saved.', true); return; }
          var a = el('a'), u = URL.createObjectURL(blob);
          a.href = u; a.download = name().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() + '.png';
          doc.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
          say('Saved to Downloads');
        }, 'image/png');
      }, function (err) { busy(bSave, false); say((err && err.message) || 'That could not be drawn full size.', true); });
    }
    if (headSave) headSave.addEventListener('click', download);

    /* keys inside the dialog: Undo and Redo (a text box keeps its own), Escape closes an open font list first */
    function onKey(e) {
      var mod = e.ctrlKey || e.metaKey, k = e.key;
      if (k === 'Escape') {
        var openList = shell.insp.querySelector('.sx-lab-font[aria-expanded="true"]');
        if (openList) { e.stopPropagation(); e.preventDefault(); openList.click(); openList.focus(); }
        return;
      }
      if (!mod || typingIn(e.target)) return;
      if (k === 'z' || k === 'Z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y' || k === 'Y') { e.preventDefault(); e.stopPropagation(); redo(); }
    }
    var card = root.closest('.sx-modal-card') || root;
    card.addEventListener('keydown', onKey);

    var ro = null;
    if (global.ResizeObserver) { var rt = 0; ro = new ResizeObserver(function () { fit(); clearTimeout(rt); rt = setTimeout(function () { if (st.spec && Date.now() - lastFull > 400) draw(false); fit(); }, 200); }); ro.observe(shell.canvas); }
    else global.addEventListener('resize', fit);
    /* back from another app or tab: a phone may have thrown the canvas away while the page was hidden */
    function onShow() { if (doc.visibilityState !== 'hidden' && st.alive && st.spec) { fit(); draw(false); } }
    doc.addEventListener('visibilitychange', onShow);
    global.addEventListener('pageshow', onShow);
    global.addEventListener('orientationchange', fit);

    page(st.page);
    zoom(1);
    histButtons();
    /* the first thing in reach: the words box on a computer; the Settings tab on a phone (no keyboard popping up) */
    var phone = global.matchMedia && global.matchMedia('(max-width: 760px)').matches;
    var firstFocus = phone ? root.querySelector('.sx-lab-tabs [data-tab="' + (opts.style === 'rebus' && !opts.initial ? 'library' : 'settings') + '"]') : null;
    if (firstFocus) try { firstFocus.focus({ preventScroll: true }); } catch (e) { /* focus is a nicety */ }
    var first = opts.initial && opts.initial.style ? opts.initial.style : (opts.style || saved.style || W.catalog[0].id);
    var ready = setStyle(first, opts.initial || null);
    return {
      ready: ready, state: function () { return { style: st.style, spec: st.spec ? clone(st.spec) : null, typed: st.typed, page: st.page, undo: past.length, redo: future.length }; },
      setStyle: function (id) { remember(); return setStyle(id); }, set: function (patch) { change(patch, true); }, say: say, fail: fail, typed: function () { return st.typed; }, undo: undo, redo: redo, add: add, download: download,
      destroy: function () {
        st.alive = false; if (ro) ro.disconnect(); else global.removeEventListener('resize', fit); if (io) io.disconnect();
        clearTimeout(slow);
        doc.removeEventListener('visibilitychange', onShow); global.removeEventListener('pageshow', onShow); global.removeEventListener('orientationchange', fit);
        card.removeEventListener('keydown', onKey);
        st.customs.forEach(function (x) { if (x && x.destroy) try { x.destroy(); } catch (e) { /* a control's own clean-up */ } });
      }
    };
  }

  global.LEWordArtStudio = { mount: mount };
})(window);

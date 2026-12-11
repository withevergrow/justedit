/* JustEdit Design Studio: the loader map (docs/LOADING.md). After le-studio-panels.js, before le-studio.js. Data and tiny
   stubs only: what each deferred module is and what loads it. scripts/build.js follows the paths below (offline parts). */
(function () {
  'use strict';
  var LE = window.LE;
  var M = LE && LE.modules;
  var P = window.LEStudioPanels;
  if (!M || !P) return;
  var JS = '../assets/js/', CSS = '../assets/css/';
  function layersOf(pages) { var out = []; (pages || []).forEach(function (p) { (p && p.layers || []).forEach(function (l) { if (l) out.push(l); }); }); return out; }
  function anyLayer(pages, fn) { return layersOf(pages).some(fn); }
  function anyPage(pages, fn) { return (pages || []).some(function (p) { return !!p && fn(p); }); }
  function designTab(o) { return o.tab === 'templates'; }   /* Design → Layouts (the gallery is the first tab) */
  var readyAt = 0;
  (P._hooks = P._hooks || {}).ready = P._hooks.ready || [];
  P._hooks.ready.push(function () { readyAt = Date.now(); });
  function ss(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

  /* ---------- The map. `idle` ranks the warm-up (lower first; usage signals from LE.downloads reorder it). ---------- */
  /* Libraries the first paint does not need. Text and graphics in a document load them before it is drawn; the first edit
     or selection loads them too (the scene is redrawn so text picks up its font). */
  var redraw = function (c) { if (c && c.scene && c.scene._mark) c.scene._mark(); };
  var BASIC_SHAPES = { rect: 1, ellipse: 1, line: 1, 'dashed-line': 1 };
  M.defer({ id: 'fontlib', src: JS + 'le-fonts.js', label: 'fonts', on: ['change', 'select'], wrap: { text: function () { return true; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'text'; }); }, after: redraw, idle: 0 });
  M.defer({ id: 'fontorig', src: JS + 'le-fonts-originals.js', label: 'fonts', deps: ['fontlib'], on: ['change', 'select'], wrap: { text: function () { return true; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'text'; }); }, after: redraw, idle: 0 });
  M.defer({ id: 'assets', src: JS + 'le-assets.js', label: 'graphics', on: ['change', 'select'], wrap: { elements: function () { return true; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'svg' || l.assetId || (l.type === 'shape' && l.shape && !BASIC_SHAPES[l.shape]); }); }, after: redraw, idle: 0 });
  /* Panels most sessions never open (le-studio-panels-more.js): Design's tabs (views below), Position, Your designs, Version history, Performance, the small Apps. */
  var MORE_APPS = { watermark: 1, meme: 1, palette: 1, metadata: 1, compare: 1, contact: 1 };
  M.defer({ id: 'panels2', src: JS + 'le-studio-panels-more.js', css: CSS + 'studio-panels-more.css', label: 'this panel', panels: { layers: 'Layers', projects: '', history: '', settings: 'Settings' }, wrap: { apps: function (o) { return !o.app || MORE_APPS[o.app] === 1; } }, idle: 1, features: ['studio.design', 'studio.apps'] });   /* the Apps tiles are drawn by this module */
  /* Camera details of a re-saved large photo (le-studio.js reencode): only when a JPEG has to be reduced or compressed. */
  M.defer({ id: 'metacarry', src: JS + 'le-meta-carry.js', label: 'photo details' });
  /* Apps → Upscale: AI (Real-ESRGAN, model downloaded on first use) or standard enlargement (le-upscale.js, its worker). */
  M.defer({ id: 'upscalelib', src: JS + 'le-upscale.js', label: 'upscaler' });
  M.defer({ id: 'upscale', src: JS + 'le-studio-upscale.js', css: CSS + 'studio-upscale.css', label: 'upscaler', deps: ['upscalelib'], wrap: { apps: function (o) { return o.app === 'upscale'; } } });
  /* Remove objects (le-studio-eraser.js) and Enhance photo (le-studio-enhance.js): two full-screen editors on one workspace
     (le-studio-bench.js). Their AI models download on first use, never by themselves. */
  M.defer({ id: 'bench', src: JS + 'le-studio-bench.js', css: CSS + 'studio-bench.css', label: 'photo workspace' });
  M.defer({ id: 'inpaintcore', src: JS + 'le-inpaint-core.js', label: 'object remover' });
  M.defer({ id: 'inpaintlib', src: JS + 'le-inpaint.js', label: 'object remover', deps: ['inpaintcore'] });
  M.defer({ id: 'eraser', src: JS + 'le-studio-eraser.js', css: CSS + 'studio-upscale.css', label: 'object remover', deps: ['bench', 'inpaintlib'], cmds: ['eraseObjects'], wrap: { apps: function (o) { return o.app === 'erase'; } } });
  M.defer({ id: 'enhancecore', src: JS + 'le-enhance-core.js', label: 'photo enhancer' });
  M.defer({ id: 'enhancelib', src: JS + 'le-enhance.js', label: 'photo enhancer', deps: ['enhancecore', 'upscalelib'] });
  M.defer({ id: 'enhance', src: JS + 'le-studio-enhance.js', css: CSS + 'studio-upscale.css', label: 'photo enhancer', deps: ['bench', 'enhancelib'], cmds: ['enhancePhoto'], wrap: { apps: function (o) { return o.app === 'enhance'; } } });
  /* AI tools (le-studio-ai.js): every on-device AI tool in one panel; the rail item after Draw, the phone's More sheet. */
  M.defer({ id: 'aitools', src: JS + 'le-studio-ai.js', css: CSS + 'studio-ai.css', label: 'AI tools', panels: { ai: 'AI tools' } });
  /* The "working on this device" overlay (le-ai-shimmer.js) over a photo while an AI tool runs: loaded the first time one does.
     LE.aiWorking(target, opts) answers at once; the overlay appears once its file is here (opts: le-ai-shimmer.js).
     LE.aiWorkingLayer(c, id, opts) covers one layer on the canvas and follows zoom and pan. */
  M.defer({ id: 'aishimmer', src: JS + 'le-ai-shimmer.js', css: CSS + 'le-ai-shimmer.css', label: 'working overlay' });
  LE.aiWorking = function (target, opts) {
    var h = null, off = false, f = null, tx = null;
    var go = function () {
      if (off || !(LE.wave || LE.aiShimmer)) return;
      h = LE.wave ? LE.wave(target, opts) : LE.aiShimmer.attach(target, opts);
      if (tx) h.setText(tx);
      if (f != null) h.setProgress(f);
    };
    /* The shared wave (le-orb.js, docs/FEEDBACK.md) when the feedback script is here; else the older dotted overlay. */
    if (LE.fb && LE.fb.kit) LE.fb.kit(go); else M.need('aishimmer').then(go, function () {});
    return {
      setProgress: function (v) { f = v; if (h) h.setProgress(v); },
      setText: function (t) { tx = t; if (h) h.setText(t); },
      stop: function () { off = true; if (h) h.stop(); h = null; },
      /* the result is there: one last pass of the light, then it fades */
      done: function () { off = true; if (h) (h.done || h.stop)(); h = null; },
      place: function () { if (h && h.place) h.place(); }
    };
  };
  LE.aiWorkingLayer = function (c, id, opts) {
    var host = c && c.E && c.E.sceneEl;
    if (!host || !c.scene || !c.scene.screenRect) return LE.aiWorking(null);
    var l = c.scene.layer ? c.scene.layer(id) : null;
    /* pin: the wave lies in the scene's own layer over the layer and moves with the canvas in the same frame (le-objects.js pin) */
    var wv = LE.aiWorking(host, Object.assign({ rect: function () { return c.scene.screenRect(id); },
      pin: c.scene.pin ? function (el) { return c.scene.pin(el, id); } : null,
      /* the layer's own size, turn and corners */
      box: function () { var z = c.scene.zoom ? c.scene.zoom() : 0; return l && z && l.w > 0 && l.h > 0 ? { w: l.w * z, h: l.h * z, rot: l.rotation || 0, radius: (l.radius || 0) * z } : null; } }, opts || {}));
    /* It keeps to the layer when the view or the layer changes (zoom, pan, a turn, a sheet that moves the canvas). */
    var offs = c.scene.on ? ['zoom', 'change'].map(function (ev) { return c.scene.on(ev, function () { if (ev === 'change') l = c.scene.layer(id); wv.place(); }); }) : [];
    ['stop', 'done'].forEach(function (k) { var f = wv[k]; wv[k] = function () { offs.splice(0).forEach(function (o) { o(); }); f(); }; });
    return wv;
  };
  /* The wave over a photo for as long as a job (a promise) runs; it only fades when the job gave nothing or was quick.
     A job that keeps the page busy is given as a function: it starts once the wave has been painted, and is wv.job. */
  LE.aiWhile = function (c, id, text, job) {
    var heavy = typeof job === 'function', wv = LE.aiWorkingLayer(c, id, { text: text, delay: heavy ? 0 : 120 }), t0 = Date.now();
    if (heavy) job = new Promise(function (res) {
      var two = function () { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(res, 0); }); }); };
      if (LE.fb && LE.fb.kit) LE.fb.kit(two); else two();
      setTimeout(res, 400);
    }).then(job);
    job.then(function (r) { wv[r && r.ok !== false && Date.now() - t0 > 400 ? 'done' : 'stop'](); }, function () { wv.stop(); });
    wv.job = job;
    return wv;
  };
  (P._rail = P._rail || []).push({ id: 'ai', label: 'AI tools', icon: 'sparkle', order: 65 });
  M.defer({ id: 'stock', src: JS + 'le-stock.js', label: 'stock photos', rerender: ['apps', 'uploads'] /* (not Elements: it shows no stock photos; a redraw there lost the keyboard place) */, wrap: { uploads: function (o) { return o.tab === 'stock'; } }, idle: 9, features: ['studio.uploads'] });
  /* The stock gallery (le-studio-stock.js): the JustEdit collection, connected libraries, lightbox, connect guides. */
  M.defer({ id: 'stockui', src: JS + 'le-studio-stock.js', css: CSS + 'studio-stock.css', label: 'stock photos', deps: ['stock'], cmds: ['stockGallery', 'photoSetup'], wrap: { uploads: function (o) { return o.tab === 'stock'; } }, idle: 9, features: ['studio.uploads'] });
  /* The Photos panel (le-studio-photos.js): one search over your photos and the free photos, grouped results, See all pages;
     also Elements › Photos (registered below). The panel's own render is the stub P._photos until it arrives. */
  /* Set up photo libraries (le-studio-stock-setup.js): the first-run setup (its first step is the one question before any
     online search) and the connect guide of each library. Loaded when one of them opens. */
  M.defer({ id: 'stocksetup', src: JS + 'le-studio-stock-setup.js', css: CSS + 'studio-stock-setup.css', label: 'photo libraries', deps: ['stockui'] });
  M.defer({ id: 'photospanel', src: JS + 'le-studio-photos.js', css: CSS + 'studio-photos.css', label: 'photos', deps: ['stockui'], idle: 9, features: ['studio.uploads'] });
  /* Folders on this device as a photo source (le-studio-folders.js): Add folder in Photos and the large gallery. Loaded as
     the pointer nears Add folder, or when the Photos panel or the gallery opens and folders were added before. */
  M.defer({ id: 'folders', src: JS + 'le-studio-folders.js', css: CSS + 'studio-folders.css', label: 'folders' });
  M.defer({ id: 'color', src: JS + 'le-studio-color.js', css: CSS + 'studio-color.css', label: 'colour tools', deps: ['assets'], panels: { replace: 'Swap colours & fonts', brand: 'Brand kit' }, doc: function (pages) { return anyPage(pages, function (p) { return p.background && p.background.spec; }); }, idle: 2 });
  /* Find and replace text (le-studio-findtext.js): Replace all › Text. Ctrl+F opens Find and Ctrl+H Replace when focus is in
     the studio but not in a field; with no design open, or from a field, the browser's own find still runs. */
  M.defer({ id: 'findtext', src: JS + 'le-studio-findtext.js', css: CSS + 'studio-findtext.css', label: 'find and replace', deps: ['color'], cmds: ['findText'], idle: 5, features: ['studio.replace'] });
  P._hooks.key = P._hooks.key || [];
  P._hooks.key.push(function (c, e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !c.S.project) return;
    var k = String(e.key || '').toLowerCase();
    if (k !== 'f' && k !== 'h') return;
    var t = e.target, root = document.getElementById('sx');
    if (!(t === document.body || t === document.documentElement || (root && root.contains(t)))) return;
    e.preventDefault();
    c.cmd('findText:' + (k === 'h' ? 'replace' : 'find'));
    return true;
  });
  /* Links on layers (le-studio-links.js): Link in the More and right-click menus, Ctrl+K, the link popover, the toolbar
     chip of a linked layer; clickable areas in downloaded PDFs (P._pdfLinks below) and LE.studioLinks.boxes for Present.
     A design with a link loads it when it opens; a PDF download with a link waits for it. */
  M.defer({ id: 'links', src: JS + 'le-studio-links.js', css: CSS + 'studio-links.css', label: 'links', cmds: ['link', 'unlink'],
    doc: function (pages) { return anyLayer(pages, function (l) { return !!l.link; }); }, idle: 6 });
  P._pdfLinks = function (bytes, pages) {
    if (!anyLayer(pages, function (l) { return !!l.link; })) return bytes;
    return M.need('links').then(function () { return LE.studioLinks.pdf(bytes, pages); }, function () { return bytes; });
  };
  /* Ctrl+K with something selected (and not typing): Link. With nothing selected the site's search opens (app.js). */
  P._hooks.key.push(function (c, e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !c.S.project || !c.sel().length || String(e.key || '').toLowerCase() !== 'k') return;
    var t = e.target, root = document.getElementById('sx');
    if (!(t === document.body || t === document.documentElement || (root && root.contains(t)))) return;
    e.preventDefault();
    c.cmd('link');
    return true;
  });
  /* Pages (le-studio-pages.js): the page strip, the Pages panel (grid), page menus and page undo. It loads with the first
     page shown (any design), before the first draw of a multi-page design, and for the footer's Pages button. */
  M.defer({ id: 'pages', src: JS + 'le-studio-pages.js', css: CSS + 'studio-pages.css', label: 'pages', panels: { pages: 'Pages' }, cmds: ['pages'], on: ['page'],
    doc: function (pages) { return (pages || []).length > 1; }, idle: 0 });
  /* Copy to more sizes (le-studio-resizecopy.js): one editable page per size. Its card sits on Design → Resize (that view
     waits for it), its command is in the title menu, the app menu and Export → Every size. */
  M.defer({ id: 'resizecopy', src: JS + 'le-studio-resizecopy.js', css: CSS + 'studio-resizecopy.css', label: 'copy to more sizes', deps: ['pages'], cmds: ['resizeCopy'],
    wrap: { design: function (o) { return o.tab === 'sizes'; } }, idle: 4, features: ['studio.design', 'studio.export'] });
  M.defer({ id: 'tools', src: JS + 'le-studio-tools.js', css: CSS + 'studio-tools.css', label: 'studio tools', deps: ['color'], cmds: ['addQr', 'addQrSticker', 'copyStyle', 'editQr', 'guidesMenu', 'pasteQr', 'pasteStyle'], on: ['select'], replay: ['key'], retool: true,
    when: function () { try { var o = JSON.parse(localStorage.getItem('le-studio-ov') || 'null'); return !!(o && (o.rulers || o.grid)); } catch (e) { return false; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return (l.mask && l.mask !== 'none') || /cell/i.test(l.name || ''); }); }, idle: 1 });
  /* Round 4: the right-click menu (also long press, Shift+F10, the menu key) and the "change all" suggestion. The first
     selection loads it; a right-click before that loads it through the ctxMenu stub, kept below so it is listening from the start. */
  M.defer({ id: 'ctxmenu', src: JS + 'le-studio-ctxmenu.js', css: CSS + 'studio-ctxmenu.css', label: 'menus', deps: ['color'], cmds: ['ctxMenu', 'cut', 'copy', 'paste', 'selectAll'], on: ['select'], replay: ['key'], idle: 1 });
  document.addEventListener('contextmenu', function (e) {
    var c = window.LEStudio, t = e.target;
    if (!c || !c.S || !c.S.project || !t || !t.closest || !t.closest('#sx-stage')) return;
    if (t.closest('input, textarea, [contenteditable="true"], #sx-ra, .sx-stage-chips')) return;   /* text being edited keeps the browser's menu */
    e.preventDefault();
    c.cmd('ctxMenu', null, e);
  });
  /* The cut-out bar. A photo that fills the page, with its background removed and nothing behind it, downloads
     see-through. One slim line says so and offers what most people want next: a background. On a phone it is a strip
     above the tool strip (the canvas gives it the room and fits the page again, so it never covers the page), shown only
     while no sheet is open (studio.css: the sheet needs that room, and Remove background offers the same choices); on a
     wider screen it floats at the top of the canvas and the handles keep clear of it. "Keep see-through" makes the page
     itself see-through: part of the design, one undo step, and the bar is not offered again for it. Close hides the bar
     for this design on this device. Undo is there for as long as Remove background is the last thing done. */
  (P._hooks.init = P._hooks.init || []).push(function (c) {
    var sc = c && c.scene, bar = null, shown = false, raf = 0, fresh = -1, closed = {};
    if (!sc || !sc.on || !sc.cutPlain || !sc.el || !sc.el.parentNode) return;
    try { closed = JSON.parse(localStorage.getItem('le-cutbar-closed') || '{}') || {}; } catch (er) { closed = {}; }
    var stage = sc.el.parentNode, main = stage.parentNode, mq = window.matchMedia ? window.matchMedia('(max-width: 767px)') : { matches: false };
    function pid() { return c.S.project ? c.S.project.id : ''; }
    function depth() { return sc._hist && sc._hist.undo ? sc._hist.undo.length : -2; }
    function wanted() { return !!c.S.project && sc.cutPlain() && !closed[pid()] && !c.S.editing; }
    function make() {
      bar = document.createElement('div');
      bar.className = 'sx-cutbar';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'Background removed');
      bar.hidden = true;
      bar.innerHTML = '<div class="sx-cutbar-row"><span class="sx-cutbar-t"><strong>Background removed.</strong> Add a:</span>' +
        [['solid', 'Colour'], ['gradients', 'Gradient'], ['photos', 'Photo'], ['keep', 'Keep see-through'], ['undo', 'Undo']].map(function (o) {
          return '<button type="button" class="sx-cutbar-btn" data-cutbar="' + o[0] + '"' + (o[0] === 'keep' ? ' title="The download has no background"' : '') + '>' + o[1] + '</button>';
        }).join('') + '</div><button type="button" class="sx-cutbar-x" data-cutbar="close" aria-label="Close">' + c.ic('x') + '<span>Close</span></button>';
      bar.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-cutbar]'), k = b && b.getAttribute('data-cutbar');
        if (!k) return;
        if (k === 'keep') {
          sc.setBackground({ type: 'color', color: 'transparent' });
          c.toast('Kept see-through. The download has no background.');
        } else if (k === 'undo') { fresh = -1; sc.undo(); }
        else if (k === 'close') {
          closed[pid()] = 1;
          try { localStorage.setItem('le-cutbar-closed', JSON.stringify(closed)); } catch (er) { /* closed for this visit */ }
        } else c.openPanel('background', { tab: k });
        soon();
      });
    }
    function paint() {
      raf = 0;
      var want = wanted(), phone = !!mq.matches, host = phone ? main : stage;
      if (want && !bar) make();
      if (bar && want && bar.parentNode !== host) { host.appendChild(bar); shown = null; }
      if (bar) {
        var u = bar.querySelector('[data-cutbar=undo]'), fr = want && fresh === depth();
        if (u.hidden === fr) u.hidden = !fr;
      }
      if (want === shown) return;
      shown = want;
      if (bar) bar.hidden = !want;
      var over = want && !phone, a = over ? bar.getBoundingClientRect() : null, r = over ? sc.el.getBoundingClientRect() : null;
      if (sc.keepClear) sc.keepClear('cutbar', over && a.width ? [{ x: a.left - r.left, y: a.top - r.top, w: a.width, h: a.height }] : []);
    }
    function soon() { if (!raf) raf = requestAnimationFrame(paint); }
    /* le-studio-cutout.js asks before its "Background removed" toast: true when this bar says it instead (with Undo). */
    sc.cutBarNote = function () {
      if (!wanted()) return false;
      fresh = depth();
      shown = null;
      paint();
      /* a sheet other than the remover's own hides the strip: the toast says it instead */
      return !(mq.matches && c.S.panel && c.S.panel !== 'cutout');
    };
    ['change', 'history', 'select', 'edit-text'].forEach(function (n) { sc.on(n, soon); });
    function again() { shown = null; soon(); }
    window.addEventListener('resize', again);
    if (window.MutationObserver) new MutationObserver(again).observe(document.getElementById('sx'), { attributes: true, attributeFilter: ['data-panel'] });   /* a panel changes the room there is */
    soon();
  });
  /* A long press on the canvas: the scene says so when the finger lifts (a context menu opened on Android in the
     meantime wins: ctxMenu opens one menu per press). */
  (P._hooks.init = P._hooks.init || []).push(function (c) {
    if (c && c.scene && c.scene.on) c.scene.on('menu', function (m) { if (m && c.S && c.S.project) c.cmd('ctxMenu', null, { type: 'press', press: m }); });
  });
  /* Styled QR codes (docs/QR.md): the engine, then its editor (the QR dialog, a pasted code, a design with a "qr" layer). */
  M.defer({ id: 'qr', src: JS + 'le-qr.js', label: 'QR codes' });
  M.defer({ id: 'qrui', src: JS + 'le-qr-ui.js', css: CSS + 'qr.css', label: 'QR codes', deps: ['qr'] });
  M.defer({ id: 'icons', src: JS + 'le-studio-icons.js', css: CSS + 'studio-icons.css', label: 'icon styles', deps: ['color', 'assets'], cmds: ['iconColors', 'swapStyle', 'tintSticker'], idle: 6, features: ['studio.elements'] });
  /* Illustrations (docs/licenses/illustrations.md): 250 vector pictures with colour roles. Loaded when the Illustrations category is
     opened (stub below) or when a design already contains one (the Edit panel's Colours and Swap come from the module). Never idle-warmed. */
  M.defer({ id: 'illus', src: JS + 'le-illustrations.js', css: CSS + 'studio-illustrations.css', label: 'illustrations', deps: ['color', 'assets'],
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'svg' && /^illus:/.test(l.assetId || ''); }); } });
  /* Cool shapes (Grainy and Solid, 230 gradient shapes, MIT; le-coolshapes.js, data assets/data/illustrations/coolshapes/sets.json): loaded when one of
     the two Elements tiles is opened, a home search names a shape, or a design already has one. Never idle-warmed, never precached. */
  M.defer({ id: 'coolshapes', src: JS + 'le-coolshapes.js', css: CSS + 'studio-coolshapes.css', label: 'cool shapes', deps: ['illus'],
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'svg' && /^cshape:/.test(l.assetId || ''); }); } });
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    var icon = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2c3.4 0 4.6 2.6 6.6 4.4 2 1.8 2.8 4.4 1.2 7.2-1.6 2.8-4.4 5.6-8 5.6s-6.8-2.4-7.6-6S5.6 7 8.4 5C9.6 4.1 10.6 3.2 12 3.2z"/><path d="M9 11c1.6-1.4 3.6-1.4 6 .4"/></svg>';
    var WORDS = /^(cool|coolshape|coolshapes|shape|shapes|grain|grainy|noise|gradient|blur|solid|ellipse|circle|round|oval|flower|petal|bloom|moon|crescent|number|polygon|hexagon|rectangle|square|star|sparkle|triangle|wheel|gear|abstract|blob)/i;
    function put(c, a) { return M.need('coolshapes').then(function () { return LE.coolshapes.ready(); }).then(function () { var x = LE.coolshapes.item(a); return x ? LE.coolshapes.load(x.id).then(function (svg) { return c.addSvg('cshape:' + x.id, null, { markup: svg, name: x.title, size: 360 }); }) : null; }); }
    [['coolshapes-grainy', 'Cool shapes: Grainy', 'Soft gradient shapes with a film-grain texture.', ['#FBCFE8', '#C026D3'], 'cool shapes grainy grain noise gradient blob star flower moon'],
     ['coolshapes-solid', 'Cool shapes: Solid', 'Smooth blurred-gradient shapes in stars, flowers, moons and more.', ['#BAE6FD', '#2563EB'], 'cool shapes solid smooth gradient blob star flower moon']].forEach(function (d) {
      var set = d[0] === 'coolshapes-grainy' ? 'grainy' : 'solid';
      if (cats.some(function (x) { return x && x.id === d[0]; })) return;
      cats.push({ id: d[0], title: d[1], desc: d[2], tint: d[3], keywords: d[4], icon: icon, module: 'coolshapes',
        owns: function (a) { return String(a || '').indexOf('cshape:' + set + '-') === 0; },
        thumb: function (a) { return M.need('coolshapes').then(function () { var x = LE.coolshapes.item(a); return x ? LE.coolshapes.url(x) : ''; }); },
        insert: function (c, a) { return put(c, a); },
        search: function (q, n) {
          if (!String(q || '').toLowerCase().split(/[^a-z0-9]+/).some(function (w) { return w && WORDS.test(w); })) return Promise.resolve([]);
          return M.need('coolshapes').then(function () { return LE.coolshapes.list({ set: set, q: q, limit: n || 12 }); }).then(function (items) {
            return items.map(function (it) { return { id: 'cshape:' + it.id, name: it.title, thumb: LE.coolshapes.url(it), insert: function (c) { return put(c, it.id); } }; });
          });
        } });
    });
    /* A shape pasted or restored without the module: the Edit panel loads it, then draws again. */
    (P._hooks.editSvg = P._hooks.editSvg || []).push(function (c, body, l) {
      if (!l || !/^cshape:/.test(l.assetId || '') || M.loaded('coolshapes')) return;
      var sk = document.createElement('div');
      sk.className = 'le-load-wait';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<span class="skel skel-cards"></span>';
      body.appendChild(sk);
      M.need('coolshapes').then(function () { if (c.renderPanel) c.renderPanel(true); });
    });
  })();
  /* Shapes from maths (docs/SHAPES.md): the shape engine, the Shape studio (the same studio as /svg-shape-generator/studio/) mounted in a
     big dialog, and Elements › Shapes › Shapes from maths. Nothing loads until one of those is opened or a design has a generated shape
     selected (its toolbar's Edit shape). Shelf pictures are the generator's published family cards, so the shelf costs no script. */
  M.defer({ id: 'shapescool', src: JS + 'le-shapes-cool.js', label: 'shapes' });
  M.defer({ id: 'shapeslib', src: JS + 'le-shapes.js', label: 'shapes', deps: ['shapescool'] });
  M.defer({ id: 'shapestudio', src: JS + 'le-shape-studio.js', css: CSS + 'shape-studio.css', label: 'shape studio', deps: ['shapeslib'] });
  /* Studio dialogs (docs/STUDIO-LAB.md): the shared shell and controls of the big maker dialogs (Word art, Mockup, Shape studio, Pattern maker). */
  M.defer({ id: 'studiolab', src: JS + 'le-studio-lab.js', css: CSS + 'studio-lab.css', label: 'studio dialogs' });
  M.defer({ id: 'shapelab', src: JS + 'le-studio-shapelab.js', css: CSS + 'studio-shapelab.css', label: 'shape studio', deps: ['shapestudio', 'studiolab'], cmds: ['shapeLab'] });
  /* Mockups (docs/MOCKUPS.md): the mockup engine, the Mockup studio (the same studio as /mockup-generator/studio/) mounted in a big
     dialog. Nothing loads until it is opened (Apps, ?tool=mockup); scene pictures load one at a time as they are picked. */
  M.defer({ id: 'mockuplib', src: JS + 'le-mockup.js', label: 'mockups' });
  M.defer({ id: 'mockupstudio', src: JS + 'le-mockup-studio.js', css: CSS + 'mockup-studio.css', label: 'mockup studio', deps: ['mockuplib'] });
  M.defer({ id: 'mockuplab', src: JS + 'le-studio-mockuplab.js', css: CSS + 'studio-mockuplab.css', label: 'mockup studio', deps: ['mockupstudio', 'studiolab'], cmds: ['mockupLab'] });
  /* Word art (docs/WORDART.md): the engine (ten styles, each its own file in assets/js/wordart/, fetched when first picked), the Word art
     studio mounted in a big dialog, and Elements › Word art. Nothing loads until one of those is opened (Apps, Elements, ?tool=word-art)
     or Edit word art is used on a picture it made. Tile pictures are published files, so the tiles cost no script. */
  M.defer({ id: 'wordartlib', src: JS + 'le-wordart.js', label: 'word art', deps: ['fontorig'] });
  M.defer({ id: 'wordartstudio', src: JS + 'le-wordart-studio.js', css: CSS + 'wordart-studio.css', label: 'word art studio', deps: ['wordartlib'] });
  M.defer({ id: 'wordartlab', src: JS + 'le-studio-wordartlab.js', label: 'word art studio', deps: ['wordartstudio', 'studiolab'], cmds: ['wordArt'] });
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'wordart'; })) return;
    var PIC = JS.replace(/js\/$/, 'photos/wordart/');
    var icon = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 18 8.5 6h1L14 18"/><path d="M5.6 14h6.8"/><path d="M17 9.5c2-1.2 3.5-.4 3.5 1.3V18"/><path d="M20.5 13.2c-2.6-.2-4.3.7-4.3 2.4 0 1.3 1 2.4 2.3 2.4s2-.8 2-2"/></svg>';
    /* [id, name, the few words that should find it from the Elements search]: the same ten as le-wordart.js CATALOG */
    var STYLES = [['rebus', 'Rebus puzzle', 'rebus puzzle riddle'], ['water', 'Water and glass', 'water glass droplet liquid refraction'], ['brush', 'Brush lettering', 'brush paint painted lettering calligraphy'],
      ['cutout', 'Photo in text', 'cutout knockout clipping'], ['quote', 'Poster quote', 'quote slogan retro script lettering'], ['shapefit', 'Words in a shape', 'calligram wordcloud cloud typography'],
      ['neon', 'Neon sign', 'neon glow glowing'], ['block3d', '3D block letters', '3d block extrude'], ['foil', 'Foil and glitter', 'foil glitter gold metallic holographic'], ['sticker', 'Sticker letters', 'sticker bubble']];
    function item(s) { return { id: 'wordart:' + s[0], name: s[1], thumb: PIC + s[0] + '.webp', insert: function (c) { c.cmd('wordArt:' + s[0]); } }; }
    cats.push({ id: 'wordart', title: 'Word art', module: 'wordartlab', count: STYLES.length, tint: ['#FBCFE8', '#DB2777'], icon: icon,
      desc: 'Ten ways to turn words into a picture: brush lettering, neon, 3D blocks, foil, stickers, glass drops, a photo in the letters, words in a shape and rebus puzzles.',
      keywords: 'word art wordart lettering typography text effect fancy title headline brush neon 3d foil glitter sticker rebus quote',
      preview: function (n) { return Promise.resolve(STYLES.slice(0, n || 4).map(item)); },
      search: function (q) {
        var t = String(q || '').toLowerCase(), ws = t.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 1; });
        if (!ws.length) return Promise.resolve([]);
        if (/word ?art|lettering|typograph/.test(t)) return Promise.resolve(STYLES.map(item));
        return Promise.resolve(STYLES.filter(function (s) { var hay = (s[1] + ' ' + s[2]).toLowerCase().split(/[^a-z0-9]+/); return ws.some(function (w) { return hay.indexOf(w) >= 0; }); }).map(item));
      } });
    /* a picture the Word art studio made, selected: Edit word art reopens it with its settings (kept on this device) */
    var ids = null;
    P._wordartIds = function (fresh) {
      if (fresh) ids = fresh;
      if (!ids) { try { ids = JSON.parse(localStorage.getItem('le-wordart-layers') || '{}') || {}; } catch (e) { ids = {}; } }
      return ids;
    };
    (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) {
      return kind === 'image' && l && P._wordartIds()[l.id] ? '<button type="button" class="sx-tb sx-tb-chip has-text" data-cmd="wordArt:edit" data-pri="1" aria-label="Edit word art" title="Change the words or the look in the Word art studio">Edit word art</button>' : '';
    });
  })();
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'mathshapes'; })) return;
    var PIC = JS.replace(/js\/$/, 'photos/shapes/families/');
    var icon = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10a6 6 0 0 1 6-6v16z"/><circle cx="17" cy="7" r="3"/><path d="M14 20a6 6 0 0 1 6-6v6z"/></svg>';
    /* [family card, preset id, name]: the shelf's picks, one per family people reach for most */
    var PICKS = [['tiles', 'tiles-cobalt', 'Cobalt grid'], ['cool', 'cool-flower', 'Soft flower'], ['squircle', 'squircle', 'Squircle'], ['star', 'star-5', 'Rounded star'], ['flower', 'flower-daisy', 'Daisy'],
      ['blob', 'blob', 'Pebble blob'], ['phyllotaxis', 'phyllo', 'Sunflower'], ['pieces', 'pieces-set', 'The matching set'], ['superformula', 'sf-starfish', 'Starfish'], ['gear', 'gear', 'Gear'],
      ['rose', 'rose-5', 'Five-petal rose'], ['spiro', 'spiro-classic', 'Spirograph'], ['metaballs', 'metaballs', 'Mercury'], ['voronoi', 'voronoi', 'Pebbles'], ['reaction', 'rd-coral', 'Coral'], ['topo', 'topo', 'Topographic']];
    var WORDS = /\b(maths?|math|generat\w*|squircle|superellipse|spiral|spirograph|bauhaus|tiles?|blobs?|voronoi|phyllotaxis|sunflower|rose|petals?|gears?|metaballs?|coral|contours?|topographic|chladni|moire|fractal|koch|lissajous|harmonograph|superformula|pattern|geometric)\b/i;
    function put(c, presetId) { return M.need('shapelab').then(function () { return P._shapelab.insertPreset(c, presetId); }); }
    function items(n) {
      var out = [{ id: 'shapegen:studio', name: 'Open the shape studio', thumb: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="4" width="40" height="40" rx="12" fill="#4F46E5"/><path d="M14 34V22a8 8 0 0 1 8-8v20z" fill="#FFFFFF"/><circle cx="31" cy="19" r="5" fill="#FFC145"/><path d="M26 34a8 8 0 0 1 8-8v8z" fill="#A5B4FC"/></svg>', insert: function (c) { c.cmd('shapeLab'); } }];
      return out.concat(PICKS.map(function (p) { return { id: 'shapegen:' + p[1], name: p[2], thumb: PIC + p[0] + '.webp', insert: function (c) { return put(c, p[1]); } }; })).slice(0, n || 99);
    }
    cats.push({ id: 'mathshapes', title: 'Shapes from maths', parent: 'shapes', hidden: true, count: 68, module: 'shapelab', tint: ['#C7D2FE', '#4F46E5'], icon: icon,
      desc: 'Squircles, spirals, Bauhaus tiles, flat Cool shapes and 20 more families, each drawn from its own formula. Tap to add one, or open the Shape studio to change every setting.',
      keywords: 'shape shapes maths math generator squircle superellipse spiral spirograph bauhaus tiles blob voronoi phyllotaxis rose star gear flower pattern geometric',
      preview: function (n) { return Promise.resolve(items(n || 8)); },
      search: function (q) { return Promise.resolve(WORDS.test(q || '') ? items(9) : []); },
      owns: function (a) { return /^shapegen:/.test(a || ''); } });
    /* a generated shape selected: Edit shape reopens it in the Shape studio with its settings (kept on this device) */
    (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) {
      return kind === 'svg' && l && /^shapegen:/.test(l.assetId || '') ? '<button type="button" class="sx-tb sx-tb-chip has-text" data-cmd="shapeLab:edit" data-pri="1" aria-label="Edit shape" title="Edit this shape in the Shape studio">Edit shape</button>' : '';
    });
  })();
  M.defer({ id: 'collagelib', src: JS + 'le-collage.js', label: 'collages', deps: ['fontorig', 'assets'] });
  M.defer({ id: 'collage', src: JS + 'le-studio-collage.js', css: CSS + 'studio-collage.css', label: 'collages', deps: ['collagelib'], cmds: ['cellZoom', 'collageCredits'], on: ['select'], retool: true,
    wrap: { design: designTab, apps: function (o) { return o.app === 'collage'; } },   /* (not Photos: its free photos come from stockui, and a redraw there would close a See all page) */
    doc: function (pages) { return anyPage(pages, function (p) { return p.collage; }) || anyLayer(pages, function (l) { return l.slot; }); }, idle: 5, features: ['studio.design', 'studio.collage'] });
  /* Backgrounds stay editable (le-studio-bgkeep.js): Edit map / Edit gradient / … and Make it an element on the page
     toolbar, the Background panel and the Layers list. It rides with the background module. */
  M.defer({ id: 'bgkeep', src: JS + 'le-studio-bgkeep.js', label: 'background tools', cmds: ['bgkeep'] });
  M.defer({ id: 'background', src: JS + 'le-studio-background.js', css: CSS + 'studio-background.css', label: 'background tools', deps: ['color', 'bgkeep'], panels: { background: 'Background' }, cmds: ['bgDetach', 'bgEdit', 'bgPanel'], on: ['select'], retool: true,
    doc: function (pages) { return anyPage(pages, function (p) { return p.background && (p.background.spec || p.background.type === 'image'); }); }, idle: 4 });
  /* Icon and emoji patterns: the Background panel's Patterns tab, the pattern maker, patterned shapes. The drawing code,
     le-motif.js, loads on its own through LE.motifBoot when a page uses a pattern. */
  M.defer({ id: 'patterns', src: JS + 'le-studio-patterns.js', css: CSS + 'studio-patterns.css', label: 'patterns', deps: ['background', 'studiolab'], cmds: ['patternEdit', 'patternMaker'], retool: true,
    doc: function (pages) { return anyPage(pages, function (p) { return p.background && p.background.spec && p.background.spec.kind === 'motif'; }) || anyLayer(pages, function (l) { return l.type === 'shape' && (l.shape === 'glyph' || (l.fill && l.fill.type === 'pattern')); }); }, idle: 9 });
  /* The pattern maker (a studio dialog on LE.lab: library, stage, settings) and the gallery of patterns made from the icon packs: only when the
     Patterns tab or the maker is opened (le-studio-patterns.js asks for it). Never warmed up. */
  M.defer({ id: 'patternmaker', src: JS + 'le-pattern-maker.js', css: CSS + 'studio-pattern-maker.css', label: 'pattern maker', deps: ['patterns'] });
  /* Rich gradients (drawing: le-gradients.js through LE.gradBoot). */
  /* The gradient editor's controls (stop bar, angle dial, type switch, swatches, readability), shared with the /gradient-maker/ page. */
  M.defer({ id: 'gradeditor', src: JS + 'le-grad-editor.js', css: CSS + 'le-grad-editor.css', label: 'gradients' });
  M.defer({ id: 'gradients', src: JS + 'le-studio-gradients.js', css: CSS + 'studio-gradients.css', label: 'gradients', deps: ['background', 'gradeditor'], cmds: ['gradientEdit'], retool: true,
    doc: function (pages) { return anyLayer(pages, function (l) { return !!(l.fill && l.fill.type === 'rich'); }); }, idle: 9 });
  /* Gradients as shapes in Elements → Gradients (every background gradient as a tile; a tap adds a shape filled with it). Only when that page opens. */
  M.defer({ id: 'gradshapes', src: JS + 'le-studio-gradshapes.js', label: 'gradient shapes', deps: ['gradients'] });
  /* A selected shape's Fill control (Solid · Gradient · Pattern · Photo, le-studio-shapefill.js): the Edit panel waits for it
     when it draws a shape; the gradient and pattern presets it shows load with their tabs. */
  M.defer({ id: 'shapefill', src: JS + 'le-studio-shapefill.js', css: CSS + 'studio-shapefill.css', label: 'fill options',
    wrap: { edit: function (o, c) { var l = c && c.one && c.one(); return !!(l && l.type === 'shape'); } }, on: ['select'], idle: 1 });
  /* Round 3, Waves & shapes (le-generators.js draws, le-studio-generators.js edits): the "generate" panel, the tiles in
     Background → Gradient, generated layers (layer.gen). Never warmed: a tile, the panel or a page that has one loads it. */
  M.defer({ id: 'genlib', src: JS + 'le-generators.js', label: 'waves & shapes' });
  M.defer({ id: 'generators', src: JS + 'le-studio-generators.js', css: CSS + 'studio-generators.css', label: 'waves & shapes', deps: ['gradients', 'genlib'], panels: { generate: 'Waves & shapes' }, cmds: ['genEdit'], retool: true,
    doc: function (pages) { return anyLayer(pages, function (l) { return !!(l.gen && l.gen.kind === 'gen'); }); } });
  /* Round 4, Blurry blobs (le-blobs.js draws, le-studio-blobs.js is the creator): the "blobs" panel, blob layers
     (layer.gen.kind 'blob'), Elements → Blurry blobs. Never warmed: the category, the panel or a page with one loads it. */
  M.defer({ id: 'blobslib', src: JS + 'le-blobs.js', label: 'blurry blobs' });
  M.defer({ id: 'blobs', src: JS + 'le-studio-blobs.js', css: CSS + 'studio-blobs.css', label: 'blurry blobs', deps: ['gradients', 'blobslib'], panels: { blobs: 'Blurry blobs' }, cmds: ['blobEdit'], retool: true,
    doc: function (pages) { return anyLayer(pages, function (l) { return !!(l.gen && l.gen.kind === 'blob'); }); } });
  /* Glass and light (docs/BGFX.md): le-bgfx.js is the core, bgfx/*.js the looks, le-studio-bgfx.js the "bgfx" panel. Never
     warmed: Apps → Generate, a search hit, c.cmd('bgfx:<look>') or Edit photo → Filters (its row of tiles) loads them. */
  M.defer({ id: 'bgfxlib', src: JS + 'le-bgfx.js', label: 'glass and light', deps: ['shapeslib'] });   /* shares the shape generator's quality measure */
  /* scripts/build.js follows full paths (it misses JS + 'bgfx/...'), so the look files are named here for the offline part:
     'assets/js/bgfx/le-bgfx-glass.js' 'assets/js/bgfx/le-bgfx-photo.js' 'assets/js/bgfx/le-bgfx-forms.js' */
  M.defer({ id: 'bgfxglass', src: JS + 'bgfx/le-bgfx-glass.js', label: 'glass and light', deps: ['bgfxlib'] });
  M.defer({ id: 'bgfxphoto', src: JS + 'bgfx/le-bgfx-photo.js', label: 'glass and light', deps: ['bgfxlib'] });
  M.defer({ id: 'bgfxforms', src: JS + 'bgfx/le-bgfx-forms.js', label: 'glass and light', deps: ['bgfxlib'] });
  M.defer({ id: 'bgfx', src: JS + 'le-studio-bgfx.js', css: CSS + 'studio-bgfx.css', label: 'glass and light', deps: ['bgfxglass', 'bgfxphoto', 'bgfxforms'], panels: { bgfx: 'Glass and light' }, cmds: ['bgfx'] });
  (function () {
    /* Round 5: organic families (lobes, beans, drops, commas, pebbles, puffy clouds, soft stars, arches), grainy stipple and
       layered fluid compositions; the ids match le-studio-blobs.js GID. */
    var BLOB_GROUPS = [['all', 'All'], ['fluid', 'Fluid layers'], ['grainy', 'Grainy'], ['lobes', 'Lobes & peanuts'], ['beans', 'Beans'], ['drops', 'Drops & hearts'], ['commas', 'Commas'], ['pebbles', 'Pebbles'],
      ['puffy', 'Puffy clouds'], ['stars', 'Soft stars'], ['arches', 'Arches & L shapes'], ['duotone', 'Duotone'], ['posterglows', 'Poster glows'],
      ['clouds', 'Soft clouds'], ['swooshes', 'Swooshes'], ['rings', 'Rings'], ['glows', 'Glows'], ['orbs', 'Mesh orbs'], ['wisps', 'Wisps'], ['blobs', 'Blobs'], ['pastel', 'Pastel'], ['vivid', 'Vivid'], ['dark', 'Dark mode']];
    var cat = { id: 'blurry-blobs', title: 'Blurry blobs', tint: ['#C7D2FE', '#7C3AED'], filters: BLOB_GROUPS, count: 275, desc: 'Soft organic shapes with blur and grain: lobes, beans, drops, pebbles, clouds and stars, grainy noise gradients and layered fluid compositions.',
      keywords: 'blob blobs blurry blur gradient glow cloud swoosh ring loop orb mist soft grain grainy noise stipple aura organic fluid bean peanut drop heart comma pebble star arch glitch ripple contour outline duotone',
      icon: '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5c3.6 0 7.8 2.2 7.8 6.4 0 4.6-3.5 9.6-8.3 9.6-4.1 0-7.3-2.8-7.3-6.6 0-4.6 3.4-9.4 7.8-9.4z" stroke-dasharray="2 2.4"/><circle cx="12" cy="11.5" r="3.6"/></svg>',
      open: function (c, host, opts) {
        c = c || window.LEStudio;
        if (!host) { c.openPanel('blobs', { back: 'elements', backOpts: { tab: 'blurry-blobs' } }); return; }
        var sk = document.createElement('div');
        sk.className = 'le-load-wait'; sk.setAttribute('aria-busy', 'true'); sk.innerHTML = '<span class="skel skel-cards"></span>';
        host.appendChild(sk);
        return M.need('blobs').then(function () { if (sk.parentNode) sk.parentNode.removeChild(sk); P._blobsCategory(c, host, opts); }, function () { sk.innerHTML = '<p class="sx-note">Blurry blobs did not download. Check your connection and try again.</p>'; });
      },
      search: function (q, limit) { return M.need('blobs').then(function () { return window.LEStudioBlobs.search(q, limit); }, function () { return []; }); } };
    (LE.elementsCategories = LE.elementsCategories || []).push(cat);
  })();
  /* The Elements landing reads LE.elementsCategories (another module draws it): gradients and Waves & shapes. */
  LE.elementsCategories = LE.elementsCategories || [];
  LE.elementsCategories.push(
    { id: 'gradients', title: 'Gradients', icon: '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M3.8 15.5c4.5-1 7.7-4.6 9-11.6M8.5 20.3c5.4-2 8.8-6 11.6-11.4"/></svg>',
      open: function (c) { c = c || window.LEStudio; if (c) c.openPanel('background', { tab: 'gradients', back: 'elements' }); } },
    { id: 'generators', title: 'Waves & shapes', icon: '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9c2.5-2 4.5-2 7 0s4.5 2 7 0 3-1.5 4-1"/><path d="M3 15c2.5-2 4.5-2 7 0s4.5 2 7 0 3-1.5 4-1"/></svg>',
      open: function (c) { c = c || window.LEStudio; if (c) c.openPanel('generate', { back: 'elements', backOpts: { tab: 'waves' } }); } }
  );
  /* ---- Maps (docs/MAPS.md): Elements › Maps and the Map panel (Edit map). le-geomap.js (themes, style) and le-studio-maps.js load
     when Maps opens; MapLibre (assets/vendor/maplibre/, on demand, never precached) only once online maps are allowed. A map is an
     image layer with geomap. ---- */
  M.defer({ id: 'geomaplib', src: JS + 'le-geomap.js', label: 'maps' });
  M.defer({ id: 'mapcolors', src: JS + 'le-studio-maps-colors.js', label: 'maps' });   /* the map editor's Colours section */
  M.defer({ id: 'maps', src: JS + 'le-studio-maps.js', css: CSS + 'studio-maps.css', label: 'maps', deps: ['geomaplib', 'mapcolors'], panels: { maps: 'Map' }, cmds: ['geomap'] });
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'maps'; })) return;
    function real() { return M.need('maps').then(function () { if (!window.LEStudioMaps) throw new Error('maps'); return window.LEStudioMaps; }); }
    cats.push({ id: 'maps', title: 'Maps', help: 'maps', tint: ['#A7F3D0', '#0F766E'], count: 25, desc: 'Real maps from OpenStreetMap in 25 themes, cut to any shape. Search a place, then add it.',
      keywords: 'map maps street city town location place route travel wedding venue directions neighbourhood openstreetmap',
      icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 6-2.5 6 2.5 6-2.5v14.5L15 21l-6-2.5L3 21z"/><path d="M9 3.5v15M15 6v15"/></svg>',
      open: function (c, host, opts) {
        c = c || window.LEStudio;
        if (!host) { c.openPanel('maps', { back: 'elements' }); return; }
        var sk = document.createElement('div');
        sk.className = 'le-load-wait'; sk.setAttribute('aria-busy', 'true'); sk.innerHTML = '<span class="skel skel-cards"></span>';
        host.appendChild(sk);
        return real().then(function (X) { if (sk.parentNode) sk.parentNode.removeChild(sk); if (host.isConnected) X.open(c, host, opts); }, function () { sk.innerHTML = '<p class="sx-note">Maps did not download. Check your connection and try again.</p>'; });
      },
      preview: function (max) { return real().then(function (X) { return X.previewItems(max); }, function () { return []; }); },
      /* only for a search that is about maps: nothing loads for other words */
      search: function (q, n) { return /\b(maps?|street|city|location|route|travel|directions|venue|openstreetmap)\b/i.test(q || '') ? real().then(function (X) { return X.search(q, n); }, function () { return []; }) : Promise.resolve([]); } });
    (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) { return kind === 'image' && l && l.geomap ? '<button type="button" class="sx-tb sx-tb-chip has-text" data-cmd="geomap:edit" data-pri="1" aria-label="Edit map" title="Edit the map: place, theme, shape and pins">Edit map</button>' : ''; });
  })();
  /* Template fields and Create many (docs/VARIABLES.md). The model, le-variables.js, loads on its own through LE.varBoot when a page with values is drawn. */
  M.defer({ id: 'variables', src: JS + 'le-studio-variables.js', css: CSS + 'studio-variables.css', label: 'template fields', panels: { fields: 'Fill from a list', bulk: 'Create many' }, cmds: ['fields'], on: ['select'], rerender: ['design'],
    doc: function (pages) { return anyPage(pages, function (p) { return p.values || p.variables; }) || anyLayer(pages, function (l) { return typeof l.text === 'string' && l.text.indexOf('{{') >= 0; }); }, idle: 9 });
  /* Recipes 2.0 (Expert looks): the shared reader, also on the recipes page. */
  M.defer({ id: 'recipes2', src: JS + 'le-recipes-v2.js', label: 'recipes' });
  /* Recipe packs by occasion (wedding, holidays, travel, corporate, party, family): plain recipes added to the built-ins. */
  M.defer({ id: 'recipepacks', src: JS + 'le-recipes-packs.js', label: 'recipes' });
  M.defer({ id: 'recipes', src: JS + 'le-studio-recipes.js', css: CSS + 'studio-recipes.css', label: 'recipes', deps: ['recipes2', 'recipepacks', 'photo'], panels: { recipes: 'Recipes' }, wrap: { apps: function (o) { return o.app === 'batch'; } }, queue: 'onRecipeFile',
    doc: function (pages) { return anyLayer(pages, function (l) { return l.adjust && l.adjust.recipe; }); }, idle: 7 });
  /* Batch edit (le-studio-batch.js): the Import → Choose → Edit → Review → Export wizard that Apps → Batch and ?tool=batch open. */
  M.defer({ id: 'batch', src: JS + 'le-studio-batch.js', css: CSS + 'studio-batch.css', label: 'batch edit', deps: ['recipes', 'lookslib'], wrap: { apps: function (o) { return o.app === 'batch'; } } });
  /* Premium looks (Portrait, Scene, Product): the catalogue, then the Filters panel's view of it (it wraps that panel). */
  M.defer({ id: 'lookslib', src: JS + 'le-looks.js', label: 'looks', idle: 3 });
  M.defer({ id: 'looks', src: JS + 'le-studio-looks.js', css: CSS + 'studio-looks.css', label: 'looks', deps: ['lookslib', 'photo'], idle: 4, features: ['studio.filters'] });
  /* Edit photo (WP4, le-studio-photo.js): Adjust, Filters and Looks in one panel. The old ids (adjust, filters, recipes) become aliases of it
     when it loads, so it is declared after the recipes and looks modules (it wraps the recipes panel stub). The first line keeps the
     earlier Adjust and Filters panels as LEStudioPanels._classic (the Filters fallback). */
  P._classic = P._classic || { adjust: P.adjust, filters: P.filters };
  M.defer({ id: 'photo', src: JS + 'le-studio-photo.js', css: CSS + 'studio-photo.css', label: 'photo editing', panels: { photo: 'Edit photo' }, cmds: ['photoTextBehind'],
    wrap: { adjust: function () { return true; }, filters: function () { return true; }, recipes: function () { return true; },
      edit: function (o, c) { var l = c && c.one && c.one(); return !!(l && l.type === 'image' && !l.model3d); } }, idle: 0, features: ['studio.adjust'] });   /* a selected photo's Edit is the Edit photo home */
  M.defer({ id: 'export', src: JS + 'le-studio-export.js', css: CSS + 'studio-export.css', label: 'file types', panels: { export: 'Download' },
    doc: function (pages) { return anyPage(pages, function (p) { return p.carousel; }); }, idle: 0 });
  /* More ways to export (le-studio-export-more.js): SVG, Print quality and Small file PDFs, print resolution, selection only. Loaded when one is used. */
  M.defer({ id: 'exportmore', src: JS + 'le-studio-export-more.js', label: 'more export options', deps: ['export'] });
  /* Round 7, Animate (le-studio-animate.js): entrance animations as plain data (layer.anim, page.anim), the Animate panel, Play
     on the canvas, the "Animated" chip and Download › Video & GIF (MP4 or WebM, and GIF with its own encoder). */
  M.defer({ id: 'gif', src: JS + 'le-gif.js', label: 'GIF maker' });   /* the GIF encoder (own code), only when a GIF is made */
  M.defer({ id: 'animate', src: JS + 'le-studio-animate.js', css: CSS + 'studio-animate.css', label: 'animation', deps: ['export'], panels: { animate: 'Animate' }, cmds: ['animate', 'animPreview'], wrap: { apps: function (o) { return o.app === 'animate'; } },
    doc: function (pages) { return anyPage(pages, function (p) { return p.anim; }) || anyLayer(pages, function (l) { return l.anim; }); }, features: ['studio.export'] });
  P._apps.push(['animate', 'Animate', 'animate', 'Make it move: a video or a GIF', 'animation animated motion mp4 gif video reel story invite']);
  /* Round 7, Present (le-studio-present.js): the pages full screen as a slideshow. Command present (present:first from page 1),
     Ctrl+Alt+P, ?present=1. A browser allows full screen only inside the tap, so this stub asks for it at once and loads the
     module, which then opens over it (the module, once here, asks for full screen itself). */
  (P._cmds = P._cmds || {}).present = P._cmds.present || (function () {
    function stub(c, arg, el, e) {
      var de = document.documentElement, f = de.requestFullscreen || de.webkitRequestFullscreen;
      var fsOk = f && (document.fullscreenEnabled !== false || document.webkitFullscreenEnabled === true);
      if (fsOk && c && c.S && c.S.project && !(e && e.isTrusted === false) && !(document.fullscreenElement || document.webkitFullscreenElement)) {
        try { var r = f.call(de); if (r && r.catch) r.catch(function () {}); P._presentFs = Date.now(); } catch (err) {}
      }
      M.need('present').then(function () {
        var real = P._cmds.present;
        if (typeof real === 'function' && real !== stub) real(c, arg, el, e);
      }, function () {
        P._presentFs = 0;
        try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (err) {}
        if (c && c.toast) c.toast('Present did not download. Check your connection and try again.');
      });
    }
    stub.__leStub = 'present';
    return stub;
  })();
  M.defer({ id: 'present', src: JS + 'le-studio-present.js', css: CSS + 'studio-present.css', label: 'presenting', cmds: ['present'], param: ['present'] });
  P._hooks.key = P._hooks.key || [];
  P._hooks.key.push(function (c, e) {
    if (!(e.ctrlKey || e.metaKey) || !e.altKey || e.shiftKey || !c.S.project) return;
    if (e.code !== 'KeyP' && String(e.key || '').toLowerCase() !== 'p') return;
    e.preventDefault();
    c.cmd('present');
    return true;
  });   /* Apps › Animate (the fifth entry: search words) */
  /* Sharing files (Web Share API, WhatsApp size guard, fallbacks) and the print-shop PDF: from the Download panel. */
  M.defer({ id: 'share', src: JS + 'le-share.js', css: CSS + 'le-share.css', label: 'sharing' });
  /* The done card after a download (le-done.js: LE.done.show({ name, blob })): where the file went, Download again, Share. Loaded on the first download. */
  M.defer({ id: 'done', src: JS + 'le-done.js', label: 'sharing', idle: 8 });
  /* What leaves in an editable file (le-files-out.js): the download of a design pack, and the section the design file dialog shows. */
  M.defer({ id: 'privacylib', src: JS + 'le-privacy.js', label: 'photo details' });
  M.defer({ id: 'filesout', src: JS + 'le-files-out.js', css: CSS + 'studio-files-out.css', label: 'design packs', deps: ['privacylib'], idle: 9 });
  /* Where your work is kept (the save status popover), Save a backup file, Back up all designs: le-studio-backup.js. */
  M.defer({ id: 'backup', src: JS + 'le-studio-backup.js', label: 'backups', cmds: ['saveInfo', 'backupAll'], idle: 3 });
  M.defer({ id: 'printshop', src: JS + 'le-printshop.js', deps: ['share'], label: 'print shop file' });
  M.defer({ id: 'redactfx', src: JS + 'le-redact.js', label: 'redaction' });
  M.defer({ id: 'privacy', deps: ['redactfx'], src: JS + 'le-studio-privacy.js', css: CSS + 'studio-privacy.css', label: 'redaction', panels: { redact: 'Hide parts' }, cmds: ['redactAdd', 'redactBake', 'redactMode', 'redactPanel', 'redactShape', 'redactStart'], on: ['select'], retool: true,
    wrap: { elements: function () { return true; }, apps: function (o) { return o.app === 'metadata'; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.redact; }); }, idle: 3, features: ['studio.elements'] });
  M.defer({ id: 'cutout', src: JS + 'le-studio-cutout.js', css: CSS + 'studio-cutout.css', label: 'background remover', panels: { cutout: 'Remove background' }, cmds: ['cutBrush', 'cutCancel', 'cutDone', 'cutRedo', 'cutSoft', 'cutUndo', 'cutout'], on: ['select'], retool: true,
    wrap: { apps: function (o) { return o.app === 'thumbnail'; } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.cutout; }); }, idle: 6 });
  /* Round 5, campaign posters: Poster type on text (le-text-fx.js draws it, le-studio-textfx.js edits it, plus "Put text
     behind subject"), and the Campaign kit in Elements (le-studio-campaign.js: stickers and editable components). */
  M.defer({ id: 'textfxlib', src: JS + 'le-text-fx.js', label: 'poster type' });
  M.defer({ id: 'textfx', src: JS + 'le-studio-textfx.js', css: CSS + 'studio-textfx.css', label: 'poster type', deps: ['textfxlib'], cmds: ['textBehind', 'textBehindOpen'] });
  (P._hooks.textEffects = P._hooks.textEffects || []).push(function (c, body) {
    if (M.loaded('textfx')) return;
    var sk = document.createElement('div');
    sk.className = 'le-load-wait';
    sk.setAttribute('aria-busy', 'true');
    sk.innerHTML = '<span class="skel skel-cards"></span>';
    body.appendChild(sk);
    M.need('textfx').then(function () { if (c.renderPanel) c.renderPanel(true); });
  });
  M.defer({ id: 'campaignparts', src: JS + 'le-campaign-parts.js', label: 'campaign kit' });
  M.defer({ id: 'campaignkit', src: JS + 'le-studio-campaign.js', css: CSS + 'studio-campaign.css', label: 'campaign kit', deps: ['assets', 'campaignparts'] });
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'campaign'; })) return;
    var WORDS = /^(campaign|poster|review|testimonial|rating|stars?|chat|bubble|question|poll|emoji|slider|link|search|mention|hearts?|badge|wavy|burst|starburst|sparkles?|swoosh|scribble|receipt|label|peace|sticker|stamp|tape)/i;
    cats.push({ id: 'campaign', title: 'Campaign kit', module: 'campaignkit', tint: ['#D9F99D', '#4D7C0F'],
      filters: [['all', 'All'], ['reviews', 'Reviews & chat'], ['social', 'Social stickers'], ['badges', 'Badges'], ['doodles', 'Doodles'], ['labels', 'Labels']],
      search: function (q, n) {
        if (!String(q || '').toLowerCase().split(/[^a-z]+/).some(function (w) { return w && WORDS.test(w); })) return Promise.resolve([]);
        return M.need('campaignkit').then(function () { return window.LEStudioCampaign.search(q, n); }, function () { return []; });
      },
      desc: 'Review cards, chat bubbles, social stickers, wavy badges, starbursts, sparkles, swooshes and receipts for ad posters.',
      keywords: 'campaign poster ad review card rating stars testimonial chat bubble social sticker question poll emoji slider link search mention hearts badge wavy starburst sparkle swoosh scribble receipt label peace hand',
      icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 4v-4h0A2 2 0 0 1 4 14z"/><path d="m9 9.2.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/></svg>' });
  })();
  M.defer({ id: 'makerslib', src: JS + 'le-makers.js', label: 'quick makers', deps: ['fontorig', 'assets'] });
  M.defer({ id: 'makers', src: JS + 'le-studio-makers.js', css: CSS + 'studio-makers.css', label: 'quick makers', deps: ['makerslib'], param: ['make'],
    wrap: { apps: function (o) { return o.app === 'make'; } },
    doc: function (pages) { return anyPage(pages, function (p) { return p.maker; }); }, idle: 8, features: ['studio.make', 'studio.makers'] });
  /* Business profile (docs/FORMAT-BRAND.md "Business profile"): LE.profile (data) loads with a maker form or a
     [data-le-profile-open] button (Settings, makers gallery); the editor and its styles when it is opened. */
  M.defer({ id: 'profile', src: JS + 'le-profile.js', label: 'business profile' });
  M.defer({ id: 'profile-ui', src: JS + 'le-profile-ui.js', css: CSS + 'le-profile.css', deps: ['profile'], label: 'business profile' });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-le-profile-open]') : null;
    if (!b) return;
    e.preventDefault();
    M.need('profile').then(function () { return LE.profile.open({ where: 'studio', focus: b.getAttribute('data-le-profile-open') || undefined }); }).catch(function () { var c = window.LEStudio; if (c && c.toast) c.toast('That did not download. Check your connection and try again.'); });
  });
  /* Text layout library (Text panel): the module, then its data (assets/data/text-layouts.json) on first open. */
  M.defer({ id: 'textlayouts', src: JS + 'le-studio-textlayouts.js', css: CSS + 'studio-textlayouts.css', label: 'text layouts', deps: ['fontorig'], wrap: { text: function () { return true; } }, idle: 3, features: ['studio.text'] });
  /* The template gallery (Design → Templates): index, previews and designs under assets/data/templates/gallery/, fetched on use. */
  /* Pet companion (le-studio-pets.js): opt-in only. Nothing of it loads unless a pet was adopted (localStorage le-pet2),
     or the person chooses one in the first-visit welcome or Settings › Pet companion. Its smarter answers
     (le-pet-brain.js and a 23 MB model) load only after a second opt-in, from the pet itself. */
  M.defer({ id: 'pets', src: JS + 'le-studio-pets.js', css: CSS + 'studio-pets.css', label: 'pet companion' });
  var petSaved = function () { try { return JSON.parse(localStorage.getItem('le-pet2') || 'null') || {}; } catch (e) { return {}; } };
  P._petOn = function () { return !!petSaved().pet; };
  P._petPick = function () { return M.need('pets').then(function () { window.LEStudioPets.pick(); }); };
  P._hooks.ready.push(function () { if (P._petOn()) setTimeout(function () { (window.requestIdleCallback || setTimeout)(function () { M.warm('pets').catch(function () {}); }, { timeout: 1500 }); }, window.LE_PETS_MS || 300); });
  /* The paw: a quiet "add a pet" button at the right end of the header's empty strip (#sx-head .sx-grow), only while no
     pet lives here. It is a few lines of this file; the pet's own code loads on its click. renderHead replaces the
     header's children, so the paw is put back whenever that happens. */
  (function () {
    var paw = null;
    function make() {
      paw = document.createElement('button');
      paw.type = 'button';
      paw.className = 'sx-pet-paw sx-head-act has-label';
      paw.setAttribute('aria-label', 'Add a pet companion');
      paw.title = 'Add a pet companion';
      paw.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="4.4" ry="3.8" fill="currentColor"/><circle cx="6.4" cy="10.6" r="2" fill="currentColor"/><circle cx="17.6" cy="10.6" r="2" fill="currentColor"/><circle cx="9.5" cy="6.8" r="2" fill="currentColor"/><circle cx="14.5" cy="6.8" r="2" fill="currentColor"/></svg><span>Pet</span>';
      paw.onclick = function () {
        paw.setAttribute('aria-busy', 'true');
        P._petPick().then(function () { paw.removeAttribute('aria-busy'); }, function () { paw.removeAttribute('aria-busy'); var c = window.LEStudio; if (c && c.toast) c.toast('The pet could not load. Try again.'); });
      };
      return paw;
    }
    function sync() {
      var g = document.querySelector('#sx-head .sx-grow');
      if (!g) return;
      var want = !P._petOn();
      if (want && !(paw && paw.parentNode === g)) g.appendChild(paw || make());
      else if (!want && paw && paw.parentNode) paw.parentNode.removeChild(paw);
    }
    P._hooks.ready.push(function () {
      sync();
      var head = document.getElementById('sx-head');
      if (head && window.MutationObserver) new MutationObserver(sync).observe(head, { childList: true });
      window.addEventListener('le-pet', function () { setTimeout(sync, 0); });
    });
  })();
  /* Settings › Pet companion: on (opens the picker), switch, smarter answers, off. */
  P._petSettings = function (c, body) {
    var s = c.ui.section('Pet companion');
    s.classList.add('sx-pet-set');
    var b = s.querySelector('.sx-sec-body'), on = P._petOn(), saved = petSaved();
    b.appendChild(c.ui.toggle('Show a pet companion', on, function (v) {
      if (v) P._petPick().catch(function () { c.toast('The pet could not load. Try again.'); c.renderPanel(true); });
      else { if (window.LEStudioPets) window.LEStudioPets.release(); else { try { var o = petSaved(); o.pet = null; localStorage.setItem('le-pet2', JSON.stringify(o)); } catch (e) {} } c.toast('Your pet went home'); c.renderPanel(true); }
    }, 'A small pet in the top bar that checks your design, answers questions and likes a stroke now and then. Off unless you turn it on.'));
    if (on) {
      var sw = c.h('<button type="button" class="btn btn-ghost btn-sm sx-pet-switch">' + c.ic('more') + '<span>Switch pet</span></button>');
      sw.onclick = function () { P._petPick(); };
      b.appendChild(sw);
      b.appendChild(c.ui.toggle('Smarter answers', !!saved.brain, function (v) {
        M.need('pets').then(function () { return window.LEStudioPets.brain(v); }).then(function () { c.renderPanel(true); }, function () { c.renderPanel(true); });
        if (v) c.toast('Downloading the pet’s answers model (23 MB, once)…');
      }, 'Understands questions in your own words. A one-time 23 MB download from Hugging Face, then it runs on this device; your questions never leave it.'));
    }
    window.addEventListener('le-pet', function f() { window.removeEventListener('le-pet', f); if (c.S && c.S.panel === 'settings') c.renderPanel(true); });
    body.appendChild(s);
  };
  /* Its list: the published template catalog (le-template-catalog.js, docs/TEMPLATE-CATALOG.md), checked for new templates when online. */
  M.defer({ id: 'tplcatalog', src: JS + 'le-template-catalog.js', label: 'templates' });
  M.defer({ id: 'templates', src: JS + 'le-studio-templates.js', css: CSS + 'studio-templates.css', label: 'templates', deps: ['tplcatalog'], idle: 3, features: ['studio.design'] });
  M.defer({ id: 'fonts', src: JS + 'le-studio-fonts.js', css: CSS + 'studio-fonts.css', label: 'fonts', deps: ['fontorig'], panels: { fonts: 'Fonts' }, idle: 1, features: ['studio.text'] });
  M.defer({ id: 'design', src: JS + 'le-design.js', css: CSS + 'studio-design.css', label: 'design files', deps: ['fontorig', 'assets', 'collagelib', 'makerslib'], hash: /(?:^#|[#&])d=[A-Za-z0-9_-]/, idle: 10 });
  /* Charts (docs/CHARTS.md): only when asked. A design with a chart draws without them: its parts are ordinary layers. */
  M.defer({ id: 'chartslib', src: JS + 'le-charts.js', label: 'charts', deps: ['fontorig', 'assets'], when: function () { return window.LE_AGENT_HEADLESS === true; } });
  M.defer({ id: 'charts', src: JS + 'le-studio-charts.js', css: CSS + 'studio-charts.css', label: 'charts', deps: ['chartslib'], panels: { chart: 'Chart' }, cmds: ['chart'], wrap: { apps: function (o) { return o.app === 'chart'; } } });
  P._apps.push(['chart', 'Chart', 'chart', 'Bars, lines and pies from your numbers']);
  (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) { return l && l.chart ? '<button type="button" class="sx-tb sx-tb-chip" data-cmd="chart:edit" data-pri="1">Edit chart</button>' : ''; });
  /* Elements home (le-studio-elements.js): search, recently used, recommended for you, the category grid (Charts is a
     tile there) and every category view. Loads with the panel; LE.elementsCategories (le-assets.js) adds categories. */
  M.defer({ id: 'elements', src: JS + 'le-studio-elements.js', css: CSS + 'studio-elements.css', label: 'elements', deps: ['assets'], wrap: { elements: function () { return true; } }, idle: 2, features: ['studio.elements'] });
  /* Suggestions (le-recommend.js, LE.recommend): on-device, from the design's words, elements and colours. Warmed in idle
     time so Elements opens with them ready; "Suggested for this design" is a hidden Elements category (its page), and a
     selected text has "Suggestions" in its toolbar (and right-click menu, le-studio.js) for its own words. */
  M.defer({ id: 'recommend', src: JS + 'le-recommend.js', css: CSS + 'studio-recommend.css', label: 'suggestions', deps: ['elements'], cmds: ['suggestFor'], idle: 3 });
  LE.elementsCategories.push({ id: 'suggested', title: 'Suggested for this design', hidden: true, module: 'recommend' });
  P._hooks['toolbar-add'].push(function (c, kind, l) { return l && l.type === 'text' && !l.redact ? '<button type="button" class="sx-tb sx-tb-chip" data-cmd="suggestFor" data-pri="3" aria-label="Suggestions for this text" title="Elements that go with this text">' + c.ic('sparkle') + '<span>Suggestions</span></button>' : ''; });
  /* ---- 3D objects (docs/3D.md): le-studio-3d.js loads with Elements → 3D, a design that has one, or the first pick of one.
     A 3D object is an image layer with model3d; its Edit panel, toolbar and the "Rotate in 3D" handle live in the module. ---- */
  M.defer({ id: 'threed', src: JS + 'le-studio-3d.js', css: CSS + 'studio-3d.css', label: '3D objects', panels: { threed: '3D objects' }, cmds: ['threed'],
    doc: function (pages) { return anyLayer(pages, function (l) { return !!l.model3d; }); } });
  view('threed', '_threedEdit');
  LE.elementsCategories = LE.elementsCategories || [];
  LE.elementsCategories.push({ id: '3d', title: '3D', icon: '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>',
    /* With a host: the catalogue drawn into it (after the module loads); without: the 3D objects panel. */
    open: function (c, host, o) {
      c = c || window.LEStudio;
      if (!host) { c.openPanel('threed', { back: 'elements' }); return; }
      var sk = document.createElement('div');
      sk.className = 'le-load-wait'; sk.setAttribute('aria-busy', 'true'); sk.innerHTML = '<span class="skel skel-cards"></span>';
      host.appendChild(sk);
      /* o: Elements' options (q, and push for a category's own page) */
      return M.need('threed').then(function () { if (sk.parentNode) sk.parentNode.removeChild(sk); P._threedBrowse(c, host, o); }, function () { sk.innerHTML = '<p class="sx-note">3D objects did not download. Check your connection and try again.</p>'; });
    } });
  (function () {
    var ed = P.edit;
    if (!ed) return;
    var r0 = ed.render, t0 = ed.title;
    ed.render = function (c, body) { var l = c.one(); if (l && l.model3d) return P._threedEdit(c, body); return r0.apply(this, arguments); };
    ed.title = function (c) { var l = c.one(); return l && l.model3d ? '3D object' : (typeof t0 === 'function' ? t0.apply(this, arguments) : t0); };
  })();
  /* Its toolbar: turn it, edit it, then the usual layer tools. */
  (P._hooks.toolbar = P._hooks.toolbar || []).push(function (c, kind, l) {
    if (kind !== 'image' || !l || !l.model3d) return;
    var b = function (cmd, label, ic, o) { o = o || {}; return '<button type="button" class="sx-tb' + (o.text ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" data-pri="' + (o.pri == null ? 2 : o.pri) + '" aria-label="' + label + '" title="' + label + '"' + (o.popup ? ' aria-haspopup="' + o.popup + '" aria-expanded="false"' : '') + '>' + (ic ? c.ic(ic) : '') + (o.text ? '<span>' + (o.text === true ? label : o.text) + '</span>' : '') + '</button>'; };
    var sep = '<span class="sx-tb-sep" aria-hidden="true"></span>';
    return '<button type="button" class="sx-tb has-text is-primary" data-cmd="threed:rotate" data-pri="1" aria-label="Rotate in 3D" title="Rotate in 3D (or double-click the object)"><svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3a4 9 0 0 1 0 18"/></svg><span>Rotate in 3D</span></button>' +
      b('threed:edit', 'Views, light and colours', 'adjust', { text: '3D options', pri: 1 }) + b('effects', 'Effects', 'sparkle', { text: true, pri: 3 }) + sep +
      b('opacity', 'Transparency', 'opacity', { pri: 3, popup: 'dialog' }) + b('position', 'Position', 'position', { text: true, pri: 3 }) + sep +
      b(l.locked ? 'unlock' : 'lock', l.locked ? 'Unlock' : 'Lock', l.locked ? 'lock' : 'unlock', { pri: 2 }) + b('dup', 'Duplicate (Ctrl+D)', 'copy', { pri: 1 }) + b('del', 'Delete (Del)', 'trash', { pri: 1, cls: 'is-danger' }) +
      b('more', 'More options', 'more', { pri: 0, cls: 'sx-tb-more', popup: 'menu' });
  });
  /* Elements: a card with a few of them, until the Elements panel lists categories itself (LE.elementsCategories). */
  var elRender3d = P.elements.render;
  P.elements.render = function (c, body) {
    elRender3d.apply(this, arguments);
    if (LE.elementsCategories.__shown) return;
    var thumbs = ['face-smile', 'heart', 'rocket', 'gift'].map(function (id) { return '<img alt="" width="34" height="34" loading="lazy" src="../assets/data/3d/thumbs/' + id + '.webp" style="width:34px;height:34px;margin-left:-8px">'; }).join('');
    var card = c.h('<button type="button" class="btn sx-el-3d" data-le-help="el.3d" data-le-help-at="inline" style="width:100%;min-height:56px;justify-content:flex-start;gap:12px;margin:10px 0 2px;text-align:left"><span style="display:flex;padding-left:8px">' + thumbs + '</span><span><b>3D objects</b><small style="display:block;font-weight:500;color:var(--muted)">Turn them to any angle</small></span></button>');
    card.onclick = function () { c.openPanel('threed', { back: 'elements' }); };
    var top = body.querySelector('.sx-sticky');
    body.insertBefore(card, top ? top.nextSibling : body.firstChild);
  };
  /* Sneak-peek kit (le-wf-sneak.js): one look, a watermark, teaser collages and every size for 10-60 photos, in one zip.
     Apps → Sneak peek, the start-screen card, or /studio/?workflow=sneak-peek. */
  M.defer({ id: 'sneak', src: JS + 'le-wf-sneak.js', css: CSS + 'wf-kit.css', label: 'sneak peek kit', deps: ['recipes', 'lookslib', 'collagelib'], wrap: { apps: function (o) { return o.app === 'sneak'; } },
    when: function () { try { return new URLSearchParams(location.search).get('workflow') === 'sneak-peek'; } catch (e) { return false; } } });
  P._apps.push(['sneak', 'Sneak peek', 'sparkle', 'Same-day previews: look, mark, collages, every size']);
  if (P._appsTop) P._appsTop.sneak = 1;
  (function () {
    var s0 = P._start;
    if (typeof s0 !== 'function') return;
    P._start = function (c, host) {
      s0.apply(this, arguments);
      var inner = host.querySelector('.sx-start-inner');
      if (!inner || inner.querySelector('.wsp-start')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sx-start-sec wsp-start'; b.setAttribute('data-le-help', 'wf.sneak');
      b.innerHTML = '<span class="wsp-start-ic">' + c.ic('sparkle') + '</span><span class="wsp-start-t"><b>Sneak peek kit</b><small>For photographers: 10–60 photos, one look, your mark, teaser collages and every size in one zip</small></span>' + c.ic('right');
      b.onclick = function () { M.need('sneak').then(function () { LE.sneakPeek.open(c); }, function () { if (c.toast) c.toast('That did not download. Check your connection and try again.'); }); };
      var rec = inner.querySelector('.sx-start-recent');
      inner.insertBefore(b, rec || null);
    };
  })();
  /* Agent mode and live links: never warmed; ?agent, #ops=, ?link=, a session to resume, headless mode, the File menu entry
     or a call on window.LEAgent loads them. */
  var agentNow = function () { if (window.LE_AGENT_HEADLESS === true) return true; try { var s = JSON.parse(ss('le-agent') || 'null'); return !!(s && s.session); } catch (e) { return false; } };
  M.defer({ id: 'agent', src: JS + 'le-agent.js', label: 'agent mode', deps: ['design'], param: ['agent'], hash: /(?:^#|[#&])ops=/, when: agentNow });
  M.defer({ id: 'agentui', src: JS + 'le-studio-agent.js', css: CSS + 'studio-agent.css', label: 'agent mode', deps: ['agent'], param: ['agent'], hash: /(?:^#|[#&])ops=/, when: agentNow, cmds: ['agentMode'], retool: true });
  /* Hand-over between justedit.io and agents.justedit.io (le-handover.js): File menu, or ?handover=1 in the opened tab. */
  M.defer({ id: 'handover', src: JS + 'le-handover.js', label: 'hand-over', deps: ['design'], param: ['handover'], cmds: ['handoverSend'] });
  M.defer({ id: 'link', src: JS + 'le-link.js', label: 'live link', deps: ['design', 'agentui'], param: ['link'], when: function () { return window.LE_AGENT_HEADLESS === true; } });

  /* Panel UX (le-panelux.js): fold motion, counts and memory; the "i" explainers. After the first paint: when idle once the
     studio is interactive, or at the first tap or key, whichever is first. Folds work natively until it arrives. */
  M.defer({ id: 'panelux', src: JS + 'le-panelux.js', css: CSS + 'le-panelux.css', label: 'help' });
  (function () {
    var asked = false;
    var go = function () { if (asked) return; asked = true; document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true); M.warm('panelux').catch(function () { asked = false; }); };
    P._hooks.ready.push(function () {
      document.addEventListener('pointerdown', go, true);
      document.addEventListener('keydown', go, true);
      setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else go(); }, 1800);
    });
  })();

  /* The side panel's resize handle (le-panel-resize.js): after the first paint, with the panel UX. The saved width itself
     is applied by le-studio.js before the first panel draws. */
  M.defer({ id: 'panelresize', src: JS + 'le-panel-resize.js', label: 'panel width' });
  P._hooks.ready.push(function () {
    var go = function () { M.warm('panelresize').catch(function () {}); };
    document.addEventListener('pointerdown', function first() { document.removeEventListener('pointerdown', first, true); go(); }, true);
    setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 }); else go(); }, 1200);
  });

  /* Exports go through the Download module (print pages in millimetres, carousels); ctx.exportImage waits for it once. */
  (P._hooks.init = P._hooks.init || []).push(function (c) {
    var core = c.exportImage;
    if (typeof core !== 'function') return;
    c.exportImage = function () {
      var self = this, a = arguments;
      if (M.loaded('export')) return core.apply(self, a);
      return M.need('export').then(function () { return c.exportImage.apply(self, a); }, function () { return core.apply(self, a); });
    };
  });

  /* ---------- Registration data that stays in the core ---------- */
  if (P._apps && !P._apps.some(function (a) { return a[0] === 'thumbnail'; })) P._apps.splice(0, 0, ['thumbnail', 'Thumbnail', 'thumb', 'Cut-out + bold title, 1280×720']);

  /* ---------- Stubs: sync checks other code makes, forwarded once the module is there ---------- */
  function later(id, get, name) {
    return function () {
      var a = arguments, self = this;
      return M.need(id).then(function () { var o = get(); var f = o && o[name]; if (typeof f !== 'function' || f.__leStub) throw new Error(name + ' is not available'); return f.apply(o, a); });
    };
  }
  function stub(fn) { fn.__leStub = true; return fn; }
  /* A view inside a core panel (Elements → frames, the 34 icon styles): a skeleton, the module, then the panel again. */
  function view(id, key) {
    P[key] = stub(function (c, host) {
      var sk = document.createElement('div');
      sk.className = 'le-load-wait';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<span class="skel skel-cards"></span>';
      if (host && host.appendChild) host.appendChild(sk);
      var open = c && c.S && c.S.panel;
      M.need(id).then(function () { if (P[key] && !P[key].__leStub && c.S.panel === open && c.renderPanel) c.renderPanel(true); }, function () { sk.innerHTML = '<p class="sx-note">This did not download. Check your connection and open the panel again.</p>'; });
    });
  }
  view('templates', '_gallery');
  view('panels2', '_templates');
  view('panels2', '_sizes');
  view('panels2', '_sizeHistory');
  view('tools', '_grids');
  view('tools', '_stylesTab');
  view('icons', '_withIcons');
  view('icons', '_withIconsSearch');
  view('photospanel', '_photos');
  /* Elements › Photos (le-studio-photos.js): the same search as the Photos panel, a row of photos on the Elements home, and
     photo results in the Elements search. Each part loads the module first; nothing is fetched until Elements asks. */
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'photos'; })) return;
    function real() { return M.need('photospanel').then(function () { if (!window.LEStudioPhotos) throw new Error('photos'); return window.LEStudioPhotos; }); }
    cats.push({ id: 'photos', title: 'Photos', help: 'photos-elements', tint: ['#93C5FD', '#1D4ED8'], keywords: 'photo photos picture image stock free background',
      icon: '<svg viewBox="0 0 48 48"><rect class="g-a" x="7" y="10" width="34" height="28" rx="6"/><circle class="g-y" cx="31" cy="19" r="3.6"/><path class="g-c" d="M10.5 35.5l9-10.5 6.5 6.8 4-4.3 7.5 8z"/></svg>',
      desc: 'Your photos and free photos. Click to add, or drag onto a frame to fill it.',
      open: function (c, host, opts) {
        c = c || window.LEStudio;
        var sk = document.createElement('div');
        sk.className = 'le-load-wait'; sk.setAttribute('aria-busy', 'true'); sk.innerHTML = '<span class="skel skel-cards"></span>';
        if (host && host.appendChild) host.appendChild(sk);
        return real().then(function (X) { if (!sk.parentNode) return; /* drawn again meanwhile: that drawing fills the page */ sk.parentNode.removeChild(sk); if (host && host.isConnected) X.elOpen(c, host, opts); }, function () { sk.innerHTML = '<p class="sx-note">Photos did not download. Check your connection and try again.</p>'; });
      },
      search: function (q, n) { return real().then(function (X) { return X.elSearch(q, n); }, function () { return []; }); },      shelf: function (c, host) {
        var box = document.createElement('div');
        host.appendChild(box);
        real().then(function (X) { if (box.isConnected) { X.elShelf(c, box); } }, function () {});
      } });
    /* Free vectors online: after the bundled illustrations (le-illustrations.js calls LE.illusOnline for a typed search), and
       as a group in the Elements search once online libraries are allowed (a search-only entry: no tile). */
    LE.illusOnline = function (c, host, q) {
      if (!host) return;
      if (!q) { host.textContent = ''; return; }
      real().then(function (X) { if (host.isConnected) X.vectors(c, host, q); }, function () {});
    };
    cats.push({ id: 'vectors', title: 'Free vectors online', hidden: true, direct: function (c) { c.openPanel('elements', { tab: 'illustrations' }); },
      search: function (q, n) { return onlineAllowed() ? real().then(function (X) { return X.elVectors(q, n); }, function () { return []; }) : Promise.resolve([]); } });
  })();
  /* Online libraries (le-stock.js LE.stock.consent): asked once, kept in localStorage le-online-libs, changed here in Settings. */
  function onlineAllowed() { try { return JSON.parse(localStorage.getItem('le-online-libs') || 'null') === 'allow'; } catch (e) { return false; } }
  P._onlineLibs = function (c, body) {
    var v = '';
    try { v = JSON.parse(localStorage.getItem('le-online-libs') || 'null') || ''; } catch (e) {}
    var s = c.ui.section('Online photo libraries');
    s.setAttribute('data-le-help', 'stock-consent');
    s.classList.add('sx-online-libs');
    var b = s.querySelector('.sx-sec-body');
    b.appendChild(c.ui.seg([['allow', 'On'], ['deny', 'Off']], v, function (x) {
      try { localStorage.setItem('le-online-libs', JSON.stringify(x)); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('le-online-libs', { detail: { value: x } })); } catch (e2) {}
      c.toast(x === 'allow' ? 'Online libraries are on: searches you type also go to them.' : 'Online libraries are off: only the JustEdit collection is searched.');
      c.renderPanel(true);
    }));
    var n = document.createElement('p');
    n.className = 'sx-note';
    n.textContent = (v === 'allow' ? 'On. ' : v === 'deny' ? 'Off. ' : 'Not set up yet: Photos asks the first time you open it. ') + 'When on, the words of a search you type in Photos, Elements or Graphics are sent to Openverse and to any library you connected with a key, to find more free photos and vectors. Elements › Maps uses the same switch: map tiles come from OpenFreeMap and a place you search for goes to OpenStreetMap’s place search. Nothing is sent before you type or open a map, and nothing else leaves this device.';
    b.appendChild(n);
    var m = c.h('<button type="button" class="btn btn-ghost btn-sm sx-photo-setup" data-le-help="stock-connect">' + c.ic('image') + '<span>Set up photo libraries</span></button>');
    m.onclick = function () { var f = P._cmds && P._cmds.photoSetup; if (f) f(c); };
    b.appendChild(m);
    body.appendChild(s);
  };
  view('icons', '_stickerStyles');
  /* Elements categories: the Elements landing screen reads LE.elementsCategories ({ id, title, icon, open(ctx, host) }). This registers
     Illustrations at once; open() shows a skeleton, loads the module (which swaps its own open in) and then draws the browser. */
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'illustrations'; })) return;
    var cat = { id: 'illustrations', title: 'Graphics', icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.5" cy="8" r="2.6"/><path d="M3.5 19.5c.4-3.2 2.4-5 5-5s4.6 1.8 5 5"/><path d="M15 6.5h5.5M15 10.5h5.5M16.5 14.5h4"/></svg>' };
    cat.open = stub(function (c, host) {
      var sk = document.createElement('div');
      sk.className = 'le-load-wait';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<span class="skel skel-cards"></span>';
      if (host && host.appendChild) host.appendChild(sk);
      return M.need('illus').then(function () {
        if (sk.parentNode) sk.parentNode.removeChild(sk);
        if (cat.open && !cat.open.__leStub) return cat.open(c, host);
      }, function () { sk.innerHTML = '<p class="sx-note">Graphics did not download. Check your connection and try again.</p>'; });
    });
    cats.push(cat);
    /* An illustration pasted or restored without the module: the Edit panel loads it, then draws again. */
    (P._hooks.editSvg = P._hooks.editSvg || []).push(function (c, body, l) {
      if (!l || !/^illus:/.test(l.assetId || '') || M.loaded('illus')) return;
      var sk = document.createElement('div');
      sk.className = 'le-load-wait';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<span class="skel skel-cards"></span>';
      body.appendChild(sk);
      M.need('illus').then(function () { if (c.renderPanel) c.renderPanel(true); });
    });
  })();
  /* Flowers (Elements → Flowers): 90 or so flower illustrations in the illustrations module and its data; same loader as Illustrations. */
  (function () {
    var cats = LE.elementsCategories = LE.elementsCategories || [];
    if (cats.some(function (x) { return x && x.id === 'flowers'; })) return;
    var cat = { id: 'flowers', title: 'Flowers', icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C10.6 7.8 10.8 4.4 12 3c1.2 1.4 1.4 4.8 0 6.6zM14.4 12c1.8-1.4 5.2-1.2 6.6 0-1.4 1.2-4.8 1.4-6.6 0zM12 14.4c1.4 1.8 1.2 5.2 0 6.6-1.2-1.4-1.4-4.8 0-6.6zM9.6 12C7.8 13.4 4.4 13.2 3 12c1.4-1.2 4.8-1.4 6.6 0z"/></svg>' };
    cat.open = stub(function (c, host) {
      var sk = document.createElement('div');
      sk.className = 'le-load-wait';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<span class="skel skel-cards"></span>';
      if (host && host.appendChild) host.appendChild(sk);
      return M.need('illus').then(function () {
        if (sk.parentNode) sk.parentNode.removeChild(sk);
        if (cat.open && !cat.open.__leStub) return cat.open(c, host);
      }, function () { sk.innerHTML = '<p class="sx-note">Flowers did not download. Check your connection and try again.</p>'; });
    });
    cats.push(cat);
  })();
  /* Christmas & winter (le-studio-xmas.js, data assets/data/xmas/): the Elements shelf from 15 Nov to 6 Jan by the device
     date, the collection (Elements tab "xmas"), search results, Colours for its layers. Out of season: one entry button. */
  M.defer({ id: 'xmas', src: JS + 'le-studio-xmas.js', css: CSS + 'studio-xmas.css', label: 'holiday elements', cmds: ['xmasColors'], rerender: ['edit'],
    doc: function (pages) { return anyLayer(pages, function (l) { return /^xmas:/.test(l.assetId || ''); }); } });
  function xmasShelf() {
    var d = new Date(), m = d.getMonth() + 1, n = d.getDate();
    if (!((m === 11 && n >= 15) || m === 12 || (m === 1 && n <= 6))) return false;
    try { return JSON.parse(localStorage.getItem('le-xmas-shelf') || 'null') !== String(m === 1 ? d.getFullYear() - 1 : d.getFullYear()); } catch (e) { return true; }
  }
  P._xmasSeason = xmasShelf;   /* the Elements home asks before it draws the shelf (le-studio-elements.js) */
  P._elHook = stub(function (c, host, tab, q) {
    if (!q && tab !== 'xmas' && !(tab === 'all' && xmasShelf())) {
      if (tab !== 'all') return;
      var b = c.h('<button type="button" class="btn btn-ghost sx-block xm-entry" data-le-help="el.xmas" style="width:100%;min-height:44px;margin-top:14px">' + c.ic('sparkle') + '<span>Christmas &amp; winter collection</span></button>');
      b.onclick = function () { c.openPanel('elements', { tab: 'xmas' }); };
      host.appendChild(b);
      return;
    }
    var sk = q ? null : c.h('<div class="le-load-wait" aria-busy="true"><span class="skel skel-cards"></span></div>');
    if (sk) host.insertBefore(sk, host.firstChild);
    M.need('xmas').then(function () { if (sk) sk.remove(); if (host.isConnected && !P._elHook.__leStub) P._elHook(c, host, tab, q); }, function () { if (sk) sk.innerHTML = '<p class="sx-note">The holiday collection did not download. Check your connection and open Elements again.</p>'; });
  });
  P._colorPop = stub(function (c, anchor, o) { M.need('color').then(function () { if (P._colorPop && !P._colorPop.__leStub) P._colorPop(c, anchor, o); }, function () { if (c && c.colorPopBasic) c.colorPopBasic(anchor, o); }); });

  /* LE.design: the studio asks isDesignFile() synchronously (drops, the project picker) and shows the File menu entries. */
  if (!LE.design) {
    var D = function () { return LE.design; };
    LE.design = {
      __leStub: true,
      isDesignFile: function (f) { return !!f && (/\.json$/i.test(f.name || '') || f.type === 'application/json'); },
      studioImport: later('design', D, 'studioImport'), studioCmd: later('design', D, 'studioCmd'), openShare: later('design', D, 'openShare'),
      parse: later('design', D, 'parse'), stringify: later('design', D, 'stringify'), saveDialog: later('design', D, 'saveDialog'), openSharedLink: later('design', D, 'openSharedLink'),
      importText: later('design', D, 'importText'), exportText: later('design', D, 'exportText'), fetchRemote: later('design', D, 'fetchRemote'),   /* all three answer with a promise in the real module too */
      /* Template links (#d=…): the hash trigger above already loads the module; later links (hashchange) load it then. */
      studioBoot: function (c) {
        if (M.loaded('design') || /(?:^#|[#&])d=[A-Za-z0-9_-]/.test(location.hash || '')) return M.need('design').then(function () { return LE.design.studioBoot(c); });
        var onHash = function () {
          if (!/(?:^#|[#&])d=[A-Za-z0-9_-]/.test(location.hash || '')) return;
          window.removeEventListener('hashchange', onHash);
          M.need('design').then(function () { LE.design.studioBoot(c); });
        };
        window.addEventListener('hashchange', onHash);
        return Promise.resolve(null);
      }
    };
  }
  /* window.LEAgent: agents call it straight away (docs/AGENT-GUIDE.md); the first call loads agent mode. */
  if (!window.LEAgent) {
    var A = function () { return window.LEAgent; };
    var api = { __leStub: true, protocol: 1, headless: window.LE_AGENT_HEADLESS === true, paused: false, rev: 0 };
    ['help', 'begin', 'end', 'state', 'apply', 'applyExternal', 'find', 'catalog', 'check', 'export', 'notes', 'resolveNote', 'result', 'load', 'save', 'toLink', 'command', 'configure', 'analyze', 'bulk']
      .forEach(function (k) { api[k] = later('agentui', A, k); });
    api.on = function (name, fn) {
      var off = null, dead = false;
      M.need('agentui').then(function () { if (!dead && window.LEAgent.on && !window.LEAgent.__leStub) off = window.LEAgent.on(name, fn); });
      return function () { dead = true; if (typeof off === 'function') off(); };
    };
    window.LEAgent = api;
  }
  /* Collage replace sheet and background editing are reached from a selection (which loads them); forward if faster. */
  if (!window.LEStudioCollage) window.LEStudioCollage = { __leStub: true, openReplace: later('collage', function () { return window.LEStudioCollage; }, 'openReplace') };
  if (!window.LEStudioBackground) window.LEStudioBackground = { __leStub: true, fromLayer: later('background', function () { return window.LEStudioBackground; }, 'fromLayer') };

  /* ---------- Start screen: the makers row is a skeleton until the makers arrive (idle, or on scroll into view) ---------- */
  var start0 = P._start;
  if (typeof start0 === 'function') {
    P._start = function (c, host) {
      start0.apply(this, arguments);
      if (M.loaded('makers')) return;
      var inner = host.querySelector('.sx-start-inner');
      if (!inner || inner.querySelector('.mk-start')) return;
      var sec = document.createElement('div');
      sec.className = 'sx-start-sec mk-start le-load-stub';
      sec.setAttribute('aria-busy', 'true');
      sec.innerHTML = '<div class="sx-sec-head"><h2>Make something quick</h2></div><div class="mk-row-cards"><span class="skel skel-cards"></span></div>';
      var hero = inner.querySelector('.sx-hero');
      if (hero && hero.nextSibling) inner.insertBefore(sec, hero.nextSibling); else inner.appendChild(sec);
      var go = function () { M.need('makers').catch(function () { if (sec.parentNode) sec.parentNode.removeChild(sec); }); };
      /* On screen: it loads once the studio is interactive and the main thread is idle; below the fold: when scrolled to. */
      var r = sec.getBoundingClientRect();
      if (r.top < window.innerHeight || !window.IntersectionObserver) afterReady(go);
      else {
        var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); } });
        io.observe(sec);
      }
    };
  }
  function afterReady(fn) {
    var run = function () { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 300); };
    if (readyAt) setTimeout(run, 300);
    else (P._hooks.ready = P._hooks.ready || []).push(function () { setTimeout(run, 300); });
  }

  /* ---------- Private by design (le-trust.js) and "What are you making?" (le-start.js) ---------- */
  /* The badge and the Start button are drawn with the header; the trust module follows after the first paint (like the
     explainers), so opening its panel requests nothing. The first visit's start screen leads with the job tiles. */
  M.defer({ id: 'trustbrief', src: JS + 'le-trust-brief.js', label: 'privacy' });
  M.defer({ id: 'trust', src: JS + 'le-trust.js', css: CSS + 'le-trust.css', label: 'privacy', deps: ['trustbrief'], cmds: ['trustPanel'] });
  M.defer({ id: 'start', src: JS + 'le-start.js', css: CSS + 'le-start.css', label: 'start screens', param: ['start'], cmds: ['startChooser', 'startJob'] });
  (function () {
    var asked = false;
    var go = function () { if (asked) return; asked = true; document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true); M.warm('trust').catch(function () { asked = false; }); };
    P._hooks.ready.push(function () {
      document.addEventListener('pointerdown', go, true);
      document.addEventListener('keydown', go, true);
      setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else go(); }, 1800);
    });
  })();
  var SVG = function (p) { return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var SHIELD = '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>';
  /* WP1 (spec §5.3): the header no longer carries a Start button or a "Private by design" pill. The save status
     (#sx-save, data-cmd="trustPanel") opens the privacy proof, and the app menu lists "What are you making?" and
     "Privacy proof" itself (le-studio.js appMenu), so nothing is injected here any more. */
  /* The tiles (le-start.js has the full jobs; tests/trust.test.js keeps the lists in step): id, studio, title, line, icon. */
  var START_TILES = [
    ['pdf', 'pdf', 'Edit or sign a PDF', 'Fix text, sign, fill a form', '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="m9.5 17 4.8-4.8a1.3 1.3 0 0 1 1.8 1.8L11.3 18.8 9 19.3z"/>'],
    ['gst', 'pdf', 'GST invoice or quote', 'CGST, SGST or IGST worked out', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'],
    ['hra', 'pdf', 'Rent receipts for HRA', 'Twelve months in one PDF', '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'],
    ['shop', 'design', 'Shop poster, menu or offer', 'Menus, offers, signs for the counter', '<path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>'],
    ['party', 'design', 'Party invitation', 'With a scan-to-RSVP code', '<path d="M4 20 9 7l8 8z"/><path d="M14 4v2M19 9h2M16.5 6.5 18 5M12 3l.5 1M20 13l1 .5"/>'],
    ['wedding', 'design', 'Wedding invitations', 'A matching card for every function', '<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="m10 5 2-2 2 2-2 2z"/>'],
    ['legal', 'pdf', 'Legal PDF jobs', 'Redact, number, compare', '<path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7 2.5 13a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z"/>'],
    ['class', 'design', 'Certificates for a class', 'One for every name on your list', '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15"/>']
  ];
  LE.startTiles = START_TILES;
  function startSeen() { try { return !!(JSON.parse(localStorage.getItem('le-start') || 'null') || {}).seen; } catch (e) { return true; } }
  function startMark(last) { try { var o = JSON.parse(localStorage.getItem('le-start') || 'null') || {}; o.seen = 1; if (last) o.last = last; o.at = Date.now(); localStorage.setItem('le-start', JSON.stringify(o)); } catch (e) {} }
  var start1 = P._start;
  if (typeof start1 === 'function') {
    P._start = function (c, host) {
      start1.apply(this, arguments);
      var inner = host.querySelector('.sx-start-inner');
      if (!inner || inner.querySelector('.ls-first') || startSeen() || /[?&]start=/.test(location.search)) return;
      var sec = document.createElement('section');
      sec.className = 'ls-first';
      sec.setAttribute('aria-labelledby', 'ls-first-t');
      sec.innerHTML = '<div class="ls-first-head"><div><p class="ls-first-eyebrow">' + SVG(SHIELD) + 'Welcome. Everything stays on this device.</p><h2 id="ls-first-t">What are you <em>making?</em></h2>' +
        '<p>Pick one and the right tool opens, with templates ready.</p></div><button type="button" class="btn btn-ghost ls-skip" data-le-help="start.skip" data-le-help-at="none">Skip</button></div>' +
        '<div class="ls-tiles">' + START_TILES.map(function (t) {
          return '<a class="ls-tile" href="' + (t[1] === 'pdf' ? '../pdf-studio/' : './') + '?start=' + t[0] + '" data-start-job="' + t[0] + '" data-le-help="start.' + t[0] + '" data-le-help-at="none"><span class="ls-tile-ic">' + SVG(t[4]) + '</span>' +
            '<span class="ls-tile-t"><b>' + t[2] + '</b><small>' + t[3] + '</small></span>' + SVG('<path d="M5 12h14M13 6l6 6-6 6"/>').replace('sx-ic', 'ls-tile-go') + '</a>';
        }).join('') + '</div>';
      /* Right under the hero: "Open a photo" stays the first thing on a phone, the tiles follow on the same screen. */
      var hero1 = inner.querySelector('.sx-hero');
      inner.insertBefore(sec, hero1 ? hero1.nextSibling : inner.firstChild);
      sec.querySelector('.ls-skip').onclick = function () { startMark();sec.classList.add('is-gone'); setTimeout(function () { if (sec.parentNode) sec.parentNode.removeChild(sec); }, 220); };
      [].forEach.call(sec.querySelectorAll('[data-start-job]'), function (a) {
        a.addEventListener('click', function (e) {
          var id = a.getAttribute('data-start-job');
          startMark(id);
          if (a.getAttribute('href').indexOf('pdf-studio') >= 0) return;
          e.preventDefault();
          M.need('start').then(function () { LE.start.job(id); }, function () { location.href = a.href; });
        });
      });
    };
  }

  /* ---- Round 5, Draw: lines, arrows, curves, elbows, polylines, arcs, free lines and pens (le-studio-draw.js; the drawing
     itself is le-lines.js, which le-objects.js also loads on its own to draw or export a page that has one). The Draw
     panel, Elements › Lines & arrows ("Draw your own"), a selected line's toolbar and handles, and Edit for lines and strokes. ---- */
  M.defer({ id: 'lineslib', src: JS + 'le-lines.js', label: 'lines' });
  M.defer({ id: 'draw', src: JS + 'le-studio-draw.js', css: CSS + 'studio-draw.css', label: 'drawing tools', deps: ['lineslib'], panels: { draw: 'Draw' },
    cmds: ['drawStart', 'drawTools', 'drawInk', 'drawMore', 'lineColor', 'lineWidth', 'lineEnds', 'lineDash', 'lineFinish', 'lineSvg'], retool: true,
    wrap: { edit: function (o, c) { var l = c && c.one && c.one(); return !!(l && ((l.type === 'shape' && l.shape === 'pathline') || l.type === 'path')); } },
    doc: function (pages) { return anyLayer(pages, function (l) { return l.type === 'shape' && l.shape === 'pathline'; }); }, idle: 6, features: ['studio.draw'] });
  (P._hooks.select = P._hooks.select || []).push(function (c, ids) {
    if (M.loaded('draw') || !ids || ids.length !== 1 || !c.L) return;
    var l = c.L(ids[0]);
    if (l && l.type === 'shape' && l.shape === 'pathline') M.warm('draw').catch(function () {});
  });
  /* Elements › Lines & arrows draws "Draw your own" first: a placeholder in place until the module is here. */
  var linesStub = P._linesHead = function (c, host, o) {
    if (o && o.q) return;
    var box = document.createElement('div');
    box.className = 'le-load-wait';
    box.setAttribute('aria-busy', 'true');
    box.innerHTML = '<span class="skel skel-row"></span>';
    host.appendChild(box);
    M.need('draw').then(function () {
      if (P._linesHead === linesStub || !box.parentNode) return;
      var into = document.createElement('div');
      P._linesHead(c, into, o);
      while (into.firstChild) box.parentNode.insertBefore(into.firstChild, box);
      box.parentNode.removeChild(box);
    }, function () { if (box.parentNode) box.parentNode.removeChild(box); });
  };

  /* ---- Vector shapes (docs/VECTOR.md): le-vector.js is the shared path geometry (LE.vector). A vector shape is a shape
     layer with shape 'vector'; le-objects.js draws it, so a design that has one needs none of these to open. Never warmed. ---- */
  M.defer({ id: 'vector', src: JS + 'le-vector.js', label: 'vector shapes' });
  /* [vector:pen] the pen tool and Edit points (le-studio-pen.js) */
  M.defer({ id: 'pen', src: JS + 'le-studio-pen.js', css: CSS + 'studio-pen.css', label: 'the pen tool', deps: ['vector'], cmds: ['penStart', 'editPoints', 'toVector'], retool: true });
  /* A selected shape offers "Edit points" on its toolbar (the command loads the module): a vector shape first, any other
     shape with an outline after its own controls. Double-clicking a vector shape opens its points too. */
  var penEditable = function (l) {
    if (!l || l.type !== 'shape' || l.locked || l.redact || l.shape === 'glyph' || l.shape === 'pathline') return false;
    if (l.shape === 'vector') return !!(l.params && typeof l.params.d === 'string');
    var spec = LE.Scene && LE.Scene.shapeSpec ? LE.Scene.shapeSpec(l.shape) : null;
    return !!(spec && spec.path && !spec.strokeOnly);
  };
  (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) {
    if (kind !== 'shape' || !penEditable(l)) return '';
    if (c.I && !c.I['vp-points']) c.I['vp-points'] = '<path d="M5 18C6 10 12 6 19 6"/><rect x="3" y="16" width="4" height="4" rx=".6"/><rect x="17" y="4" width="4" height="4" rx=".6"/><path d="M9 9.5l4 5.5" opacity=".6"/><circle cx="13.6" cy="15.8" r="1.3"/>';
    return '<button type="button" class="sx-tb has-text" data-cmd="editPoints" data-pri="' + (l.shape === 'vector' ? 1 : 2) + '" aria-pressed="' + (c.scene.tool() === 'vpts') + '" aria-label="Edit points" title="Edit points: reshape this by moving its points">' + c.ic('vp-points') + '<span>Edit points</span></button>';
  });
  document.addEventListener('dblclick', function (e) {
    var c = window.LEStudio, t = e.target;
    if (!c || !c.S || !c.S.project || !c.scene || c.scene.tool() !== 'select' || !t || !t.closest || !t.closest('#sx-scene') || t.closest('button, input, textarea, [contenteditable="true"]')) return;
    var p = c.docPoint ? c.docPoint(e.clientX, e.clientY) : null, l = p ? c.L(c.scene.hitTest(p.x, p.y)) : null;
    if (!l || l.shape !== 'vector' || !penEditable(l)) return;
    c.scene.select([l.id]);
    c.cmd('editPoints');
  });
  /* [/vector:pen] */
  /* [vector:combine] Combine shapes: unite, subtract, intersect, exclude (le-vector-bool.js, le-studio-combine.js) */
  M.defer({ id: 'vectorbool', src: JS + 'le-vector-bool.js', label: 'combine shapes', deps: ['vector'] });
  M.defer({ id: 'combine', src: JS + 'le-studio-combine.js', css: CSS + 'studio-combine.css', label: 'combine shapes', deps: ['vector', 'vectorbool'], cmds: ['combine'], retool: true });
  /* Two or more things selected: the module brings the toolbar's Combine button and the right-click entries. */
  (P._hooks.select = P._hooks.select || []).push(function (c, ids) { if (ids && ids.length > 1 && !M.loaded('combine')) M.warm('combine').catch(function () {}); });
  /* [/vector:combine] */
  /* [vector:trace] Trace to vector (le-trace.js, le-studio-trace.js) */
  M.defer({ id: 'tracelib', src: JS + 'le-trace.js', label: 'trace to vector', deps: ['vector'] });
  M.defer({ id: 'trace', src: JS + 'le-studio-trace.js', css: CSS + 'studio-trace.css', label: 'trace to vector', deps: ['vector', 'tracelib'], panels: { trace: 'Trace to vector' }, cmds: ['trace'] });
  /* A selected photo's toolbar gets Trace; the button is drawn from here, so selecting a photo loads nothing. */
  (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) {
    return kind === 'image' && l && l.type === 'image' && !l.geomap && !l.redact ? '<button type="button" class="sx-tb has-text" data-cmd="trace" data-pri="3" aria-label="Trace to vector" title="Turn this photo into shapes you can recolour"><span>Trace</span></button>' : '';
  });
  /* [/vector:trace] */

  /* [art] Turn into art (docs/ART.md): the engine, the shared controls and the panel, all on first use */
  M.defer({ id: 'artlib', src: JS + 'le-art.js', label: 'photo to art' });
  M.defer({ id: 'artui', src: JS + 'le-art-ui.js', css: CSS + 'le-art.css', label: 'photo to art', deps: ['artlib'] });
  M.defer({ id: 'art', src: JS + 'le-studio-art.js', label: 'photo to art', deps: ['artlib', 'artui'], panels: { art: 'Turn into art' }, cmds: ['art', 'artBack'] });
  (P._hooks['toolbar-add'] = P._hooks['toolbar-add'] || []).push(function (c, kind, l) {
    return kind === 'image' && l && l.type === 'image' && l.art ? '<button type="button" class="sx-tb has-text" data-cmd="art" data-pri="3" aria-label="Edit the art again" title="Change the style, or go back to the photo"><span>Edit art</span></button>' : '';
  });
  /* [/art] */

  /* ---- Speed: the Download button starts fetching its panel's code when a pointer comes to rest on it (or a key focuses
     it), so the first Download opens as fast as later ones. It loads exactly what the click would. ---- */
  var dlWarm = function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-cmd="export"]') : null;
    if (!b || M.loaded('export')) return;
    document.removeEventListener('pointerover', dlWarm, true);
    document.removeEventListener('focusin', dlWarm, true);
    M.warm('export').catch(function () {});
  };
  document.addEventListener('pointerover', dlWarm, true);
  document.addEventListener('focusin', dlWarm, true);
})();

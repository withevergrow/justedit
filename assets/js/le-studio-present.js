/* JustEdit studio: Present. The design's pages full screen, one after another, as a slideshow (docs/PANEL-UX.md "Present").

   - One overlay (black, the page centred and letterboxed) that asks for full screen inside the tap that opened it, and stays
     an overlay where the browser has no full screen (iPhone Safari) or says no. Everything is drawn on this device.
   - Pages: the ones a download of "all pages" has (ctx.exportPages: hidden pages left out), read once when it opens. Each is
     drawn with ctx.hiddenRender at the screen's size times the pixel ratio, capped for very large pages. Only the page shown
     and the ones before and after it are kept (a canvas each); every other is released (width 1), so a 40-page deck never
     holds 40 canvases. A 250 ms crossfade between pages, off under "reduce motion".
   - Moves: arrows, Space, Page Up / Page Down (clicker remotes), Home / End, a number then Enter, N / P, a tap on the left or
     right third, a swipe, the wheel. B or . blacks the screen, F switches full screen, Esc leaves (also the browser's own Esc
     out of full screen). Controls (Previous, n / N, Next, All pages, Auto play Off / 3 / 5 / 10 s, Full screen, Exit) show
     on a move of the mouse or a tap in the middle and hide after 2 s. Focus stays inside and returns to the opener after.
   - Animate (le-studio-animate.js): a page with entrances plays them when it appears (not under "reduce motion"), through
     LEStudioAnimate.build, and the next page's player is made ahead.
   - Links (layer.link { url }, the links feature): every shown linked layer is a box over the page, a web, mail or phone
     link (new tab) or "#page-<id>" (that page). LE.studioLinks.boxes(page), when present, says where the boxes are;
     P._linkOf(layer) may also say what a layer links to. Without either, layer.link is read here.

   Loaded by le-studio-lazy.js (id 'present'): the command present (present:first starts at page 1), Ctrl+Alt+P, ?present=1. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var FADE = 250, IDLE_MS = 2000, AUTOS = [0, 3, 5, 10];
  var SVG = {
    prev: '<path d="M14.5 6l-6 6 6 6"/>',
    next: '<path d="M9.5 6l6 6-6 6"/>',
    grid: '<rect x="3.5" y="5" width="7.5" height="6" rx="1.4"/><rect x="13" y="5" width="7.5" height="6" rx="1.4"/><rect x="3.5" y="13" width="7.5" height="6" rx="1.4"/><rect x="13" y="13" width="7.5" height="6" rx="1.4"/>',
    timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.2V13l2.6 1.8M9.5 3h5"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    unfull: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>'
  };
  function svg(n) { return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[n] + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function release(cv) { if (cv) { try { cv.width = 1; cv.height = 1; } catch (e) {} } }
  function now() { return Date.now(); }

  /* ---------- Full screen: the standard API, Safari's prefixed one, or none (the overlay alone) ---------- */
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsCan() {
    var de = document.documentElement;
    if (!(de.requestFullscreen || de.webkitRequestFullscreen)) return false;
    return document.fullscreenEnabled !== false || document.webkitFullscreenEnabled === true;
  }
  function fsEnter(el) {
    try {
      if (el.requestFullscreen) return Promise.resolve(el.requestFullscreen({ navigationUI: 'hide' })).then(function () { return true; }, function () { return false; });
      if (el.webkitRequestFullscreen) { el.webkitRequestFullscreen(); return Promise.resolve(true); }
    } catch (e) {}
    return Promise.resolve(false);
  }
  function fsExit() {
    try {
      if (!fsEl()) return Promise.resolve();
      if (document.exitFullscreen) return Promise.resolve(document.exitFullscreen()).catch(function () {});
      if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) {}
    return Promise.resolve();
  }

  /* ---------- Links (layer.link, the links feature) ---------- */
  var LINK_OK = /^(https?:|mailto:|tel:)[^\s<>"']{1,2000}$/i, PAGE_LINK = /^#page-([\w-]{1,48})$/;
  function normLink(v) {
    if (!v) return null;
    var u = typeof v === 'string' ? v : (v.url || v.href);
    if (typeof u !== 'string') return null;
    u = u.trim();
    var m = PAGE_LINK.exec(u);
    if (m) return { page: m[1] };
    if (LINK_OK.test(u) && u.indexOf('{{') < 0) return { url: u };
    return null;
  }
  /* What a layer links to: P._linkOf(layer) when the links module gives one (undefined: no opinion), else layer.link. */
  function linkOf(l) {
    if (!l) return null;
    if (typeof P._linkOf === 'function') { try { var v = P._linkOf(l); if (v !== undefined) return normLink(v); } catch (e) {} }
    return normLink(l.link);
  }
  /* A layer's box in page units, turned boxes as their upright bounds; a group without a box covers its members. */
  function boundsOf(l, byId, kids, depth) {
    if (!l) return null;
    if (l.type === 'group' && !(l.w > 0 && l.h > 0)) {
      var u = null;
      (kids[l.id] || []).forEach(function (k) {
        var b = depth < 24 ? boundsOf(k, byId, kids, depth + 1) : null;
        if (!b) return;
        if (!u) u = { x: b.x, y: b.y, r: b.x + b.w, b: b.y + b.h };
        else { u.x = Math.min(u.x, b.x); u.y = Math.min(u.y, b.y); u.r = Math.max(u.r, b.x + b.w); u.b = Math.max(u.b, b.y + b.h); }
      });
      return u ? { x: u.x, y: u.y, w: u.r - u.x, h: u.b - u.y } : null;
    }
    var x = +l.x || 0, y = +l.y || 0, w = Math.abs(+l.w || 0), h = Math.abs(+l.h || 0);
    if (!(w > 0 || h > 0)) return null;
    var a = (+l.rotation || 0) * Math.PI / 180;
    if (!a) return { x: x, y: y, w: Math.max(w, 1), h: Math.max(h, 1) };
    var cx = x + w / 2, cy = y + h / 2, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    var bw = w * c + h * s, bh = w * s + h * c;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }
  /* The link boxes of a page: [{ x, y, w, h, url | page, name }] in page units, back to front. */
  function boxesOf(pg) {
    if (!pg) return [];
    var SL = LE.studioLinks;
    if (SL && typeof SL.boxes === 'function') {
      try {
        var given = SL.boxes(pg);
        if (Array.isArray(given)) {
          return given.map(function (b) {
            if (!b) return null;
            var k = normLink(b.link || b.url || b.href || (b.page ? '#page-' + b.page : null));
            var r = b.rect || b;
            if (!k || !(r.w > 0) || !(r.h > 0)) return null;
            return Object.assign({ x: +r.x || 0, y: +r.y || 0, w: +r.w, h: +r.h, name: b.name || '' }, k);
          }).filter(Boolean);
        }
      } catch (e) {}
    }
    var layers = pg.layers || [], byId = {}, kids = {};
    layers.forEach(function (l) { if (l && l.id) byId[l.id] = l; });
    layers.forEach(function (l) { if (l && l.groupId) (kids[l.groupId] = kids[l.groupId] || []).push(l); });
    function shown(l) { for (var n = 0; l && n < 24; n++) { if (l.visible === false) return false; l = l.groupId ? byId[l.groupId] : null; } return true; }
    var out = [];
    layers.forEach(function (l) {
      if (!l || !shown(l)) return;
      var k = linkOf(l);
      if (!k) return;
      var b = boundsOf(l, byId, kids, 0);
      if (!b) return;
      out.push(Object.assign({ x: b.x, y: b.y, w: b.w, h: b.h, name: l.type === 'text' ? String(l.text || '').slice(0, 80) : (l.name || '') }, k));
    });
    return out;
  }
  function linkLabel(b) {
    var what = b.name ? b.name.replace(/\s+/g, ' ').trim() : '';
    if (b.page) return (what ? what + ': ' : '') + 'go to ' + pageWord(b);
    var u = b.url, to = u;
    if (/^mailto:/i.test(u)) to = 'email ' + u.slice(7).split('?')[0];
    else if (/^tel:/i.test(u)) to = 'call ' + u.slice(4);
    else { try { to = new URL(u).hostname.replace(/^www\./, ''); } catch (e) {} }
    return (what ? what + ': ' : '') + 'link to ' + to + (/^https?:/i.test(u) ? ' (opens a new tab)' : '');
  }
  function pageWord(b) { var pos = posOfPage(b.page); return pos >= 0 ? 'page ' + (pos + 1) : 'a page'; }

  /* ---------- The show ---------- */
  var R = null;   /* the open presentation */
  var autoSec = 0;   /* Auto play, kept for this visit */

  function isAnimated(pg) {
    if (!pg) return false;
    if (typeof P._motionMoves === 'function') { try { return !!P._motionMoves(pg); } catch (e) { return false; } }
    return (pg.layers || []).some(function (l) { return l && l.anim && l.visible !== false; });
  }
  function posOfPage(id) {
    if (!R) return -1;
    var p = R.c.S.project || {}, ids = (p.meta && p.meta.studio && p.meta.studio.pageIds) || [];
    var at = -1;
    (p.pages || []).forEach(function (pg, i) { if (at < 0 && (pg.id === id || ids[i] === id)) at = i; });
    if (at < 0 && /^\d{1,4}$/.test(id)) at = +id - 1;
    for (var k = 0; k < R.list.length; k++) if (R.list[k].i === at) return k;
    return -1;
  }

  /* The scale a page is drawn at: the screen (the whole screen when full screen is on or asked for) times the pixel ratio,
     never past what this device can hold for a page that size. */
  function scaleFor(pg) {
    var st = R.stage;
    var tw = st.clientWidth || window.innerWidth, th = st.clientHeight || window.innerHeight;
    if (R.fsWanted && window.screen) { tw = Math.max(tw, screen.width || 0); th = Math.max(th, screen.height || 0); }
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var fit = Math.min(tw / pg.width, th / pg.height) * dpr;
    var cap = Math.min(4, 8192 / Math.max(pg.width, pg.height), Math.sqrt(16.7e6 / (pg.width * pg.height)));
    try { var d = R.c.doc(); if (R.c.maxScale && d && d.width === pg.width && d.height === pg.height) cap = Math.min(cap, R.c.maxScale()); } catch (e) {}
    return Math.max(0.02, Math.min(fit, cap));
  }
  /* Where a page sits on the screen (CSS pixels), letterboxed. */
  function rectFor(pg) {
    var st = R.stage, sw = st.clientWidth || window.innerWidth, sh = st.clientHeight || window.innerHeight;
    var z = Math.min(sw / pg.width, sh / pg.height), w = pg.width * z, h = pg.height * z;
    return { x: (sw - w) / 2, y: (sh - h) / 2, w: w, h: h };
  }

  /* The cache: the page shown and its neighbours, one canvas each, drawn one after another. */
  function want(pos) {
    var e = R.cache[pos];
    if (e) return e;
    e = R.cache[pos] = { pos: pos, cv: null, scale: 0 };
    var r = R;
    e.p = r.chain = r.chain.then(function () {
      if (R !== r || r.cache[pos] !== e) return e;
      var pg = r.list[pos].page, sc = scaleFor(pg);
      return Promise.resolve().then(function () { return r.c.hiddenRender(pg, sc, { includeBackground: true }); }).then(function (cv) {
        if (R !== r || r.cache[pos] !== e) { release(cv); return e; }
        /* A page without a background shows on white, as on the canvas and in the export. */
        try { var x = cv.getContext('2d'); x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height); x.restore(); } catch (err) {}
        cv.className = 'sxpr-page';
        cv.setAttribute('aria-hidden', 'true');
        cv._e = e;
        e.cv = cv; e.scale = sc;
        return e;
      });
    }).catch(function (err) { e.err = err; if (window.console) console.warn('Present: a page did not draw', err); return e; });
    return e;
  }
  function owned(e) { return !!(R && e && R.cache[e.pos] === e); }
  function dropPlayer(e) { if (e && e.pl) { try { e.pl.release(); } catch (err) {} e.pl = null; } if (e) e.plP = null; }
  function forget(e) {
    dropPlayer(e);
    if (e.cv && !e.cv.isConnected) { release(e.cv); e.cv = null; }
  }
  /* Keeps the page shown and the ones before and after it; the rest are released (a canvas still fading out goes after). */
  function prune() {
    Object.keys(R.cache).forEach(function (k) {
      var pos = +k, e = R.cache[k];
      if (Math.abs(pos - R.at) <= 1) { if (pos !== R.at && pos !== R.at + 1) dropPlayer(e); return; }
      delete R.cache[k];
      forget(e);
    });
  }
  function held() {
    if (!R) return 0;
    var n = 0, seen = [];
    Object.keys(R.cache).forEach(function (k) { var cv = R.cache[k].cv; if (cv && cv.width > 1) { n++; seen.push(cv); } });
    [].forEach.call(R.stage.querySelectorAll('canvas.sxpr-page'), function (cv) { if (seen.indexOf(cv) < 0 && cv.width > 1) n++; });
    return n;
  }

  /* The entrance player of an animated page (built once, kept for the page shown and the next). */
  function playerFor(e) {
    if (e.pl) return Promise.resolve(e.pl);
    if (e.plP) return e.plP;
    var r = R, pg = r.list[e.pos].page;
    e.plP = Promise.resolve(r.animP).then(function () {
      var A = window.LEStudioAnimate;
      if (R !== r || !owned(e) || !A || !A.build || !isAnimated(pg)) return null;
      /* The moving pictures are made at most 2560 px wide or tall (a 4K screen would make them slow to build); the page
         is drawn sharp again once its entrances are over. */
      var ps = Math.min(e.scale, 2560 / Math.max(pg.width, pg.height));
      return A.build(pg, ps, r.c, {}).then(function (pl) {
        if (R !== r || !owned(e) || (e.pos !== r.at && e.pos !== r.at + 1)) { pl.release(); return null; }
        e.pl = pl;
        return pl;
      });
    }).catch(function () { return null; });
    return e.plP;
  }
  function drawFrame(e, pl, t) {
    var x = e.cv.getContext('2d');
    x.save();
    x.setTransform(e.cv.width / pl.W, 0, 0, e.cv.height / pl.H, 0, 0);
    pl.draw(x, t);
    x.restore();
  }

  /* Puts a drawn page on the screen: on top, fading in over the one before (at once under reduce motion). */
  function place(cv, pg) {
    var r = rectFor(pg);
    cv.style.left = r.x + 'px'; cv.style.top = r.y + 'px'; cv.style.width = r.w + 'px'; cv.style.height = r.h + 'px';
  }
  function put(e, instant) {
    var st = R.stage, cv = e.cv;
    place(cv, R.list[e.pos].page);
    clearTimeout(cv._leaveT);
    var old = [].slice.call(st.querySelectorAll('canvas.sxpr-page')).filter(function (x) { return x !== cv; });
    var quick = instant || reduced() || !R.shown;
    st.appendChild(cv);
    if (quick) { cv.classList.add('is-on'); old.forEach(leave); }
    else {
      if (!cv.classList.contains('is-on')) { void cv.offsetWidth; }
      cv.classList.add('is-on');
      old.forEach(function (x) { x.classList.remove('is-on'); clearTimeout(x._leaveT); x._leaveT = setTimeout(function () { leave(x); }, FADE + 40); });
    }
    R.shown = e;
    paintLinks();
  }
  function leave(cv) {
    if (!cv) return;
    clearTimeout(cv._leaveT);
    cv.classList.remove('is-on');
    if (cv.parentNode) cv.parentNode.removeChild(cv);
    if (!owned(cv._e)) { release(cv); if (cv._e && cv._e.cv === cv) cv._e.cv = null; }
  }

  function show(pos, o) {
    o = o || {};
    if (!R) return Promise.resolve();
    var r = R;
    pos = clamp(pos, 0, r.list.length - 1);
    var same = pos === r.at && r.shown && r.shown.pos === pos && !o.redraw;
    if (r.black) setBlack(false);
    stopAnim();
    clearTimeout(r.autoT);
    r.at = pos;
    paintCount();
    announce();
    if (same) { scheduleAuto(); return Promise.resolve(); }
    if (o.redraw) Object.keys(r.cache).forEach(function (k) { var e0 = r.cache[k]; delete r.cache[k]; forget(e0); });
    prune();
    var my = ++r.tok;
    var e = want(pos);
    var waitT = setTimeout(function () { if (R === r && my === r.tok) r.wait.hidden = false; }, 180);
    var pg = r.list[pos].page;
    var moving = !o.still && !reduced() && isAnimated(pg);
    return e.p.then(function () {
      if (R !== r || my !== r.tok) return null;
      if (!e.cv) { r.wait.hidden = true; clearTimeout(waitT); say('This page did not draw. Try the next one.'); return null; }
      return (moving ? Promise.race([playerFor(e), new Promise(function (res) { setTimeout(function () { res(null); }, 6000); })]) : Promise.resolve(null)).then(function (pl) {
        if (R !== r || my !== r.tok) return null;
        clearTimeout(waitT);
        r.wait.hidden = true;
        if (pl) drawFrame(e, pl, 0);
        put(e, o.instant);
        if (pl) runAnim(e, pl, my); else scheduleAuto();
        return e;
      });
    }).then(function () { if (R === r && my === r.tok) warm(); });
  }
  /* After the page shown: the next page, then the one before, then the next page's entrance player. */
  function warm() {
    var r = R, at = r.at, n = r.list.length;
    if (at + 1 < n) want(at + 1);
    if (at - 1 >= 0) want(at - 1);
    if (at + 1 < n && !reduced() && isAnimated(r.list[at + 1].page)) { var e = r.cache[at + 1]; if (e) e.p.then(function () { if (R === r && owned(e) && e.cv) playerFor(e); }); }
  }
  function runAnim(e, pl, my) {
    var r = R, until = Math.min(pl.length, Math.max(pl.end + 0.25, 0.5)), t0 = performance.now();
    r.playing = true;
    (function tick() {
      if (R !== r || my !== r.tok || !e.cv) return;
      var t = (performance.now() - t0) / 1000;
      drawFrame(e, pl, Math.min(t, until));
      if (t >= until) { r.raf = 0; r.playing = false; sharpen(e, pl); scheduleAuto(); return; }
      r.raf = requestAnimationFrame(tick);
    })();
  }
  /* After the entrances: a player made smaller than the page is replaced by the page drawn sharp (into the same canvas). */
  function sharpen(e, pl) {
    var r = R;
    if (!e.cv || pl.W >= e.cv.width - 1) return;
    var pg = r.list[e.pos].page;
    r.chain = r.chain.then(function () {
      if (R !== r || !owned(e) || !e.cv) return;
      return r.c.hiddenRender(pg, e.cv.width / pg.width, { includeBackground: true }).then(function (cv) {
        if (R === r && owned(e) && e.cv && !(r.playing && r.shown === e)) {
          var x = e.cv.getContext('2d');
          x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#ffffff'; x.fillRect(0, 0, e.cv.width, e.cv.height);
          x.drawImage(cv, 0, 0, e.cv.width, e.cv.height); x.restore();
        }
        release(cv);
      });
    }).catch(function () {});
  }
  /* A page left mid-entrance shows finished if it is shown again without its player. */
  function stopAnim() {
    if (!R) return;
    if (R.raf) cancelAnimationFrame(R.raf);
    R.raf = 0;
    if (R.playing && R.shown && R.shown.pl && R.shown.cv) { try { drawFrame(R.shown, R.shown.pl, 1e4); } catch (e) {} sharpen(R.shown, R.shown.pl); }
    R.playing = false;
  }

  function next() { if (!R) return; if (R.black) { setBlack(false); return; } if (R.at < R.list.length - 1) show(R.at + 1); else { say('That was the last page. Esc leaves.'); bump(1); } }
  function prev() { if (!R) return; if (R.black) { setBlack(false); return; } if (R.at > 0) show(R.at - 1); else { say('This is the first page.'); bump(-1); } }
  function bump(dir) {
    var cv = R.shown && R.shown.cv;
    if (!cv || reduced() || !cv.animate) return;
    try { cv.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (-dir * 10) + 'px)' }, { transform: 'translateX(0)' }], { duration: 220, easing: 'ease-out' }); } catch (e) {}
  }

  /* ---------- Auto play: the next page every 3, 5 or 10 s (after its entrances), round to the first after the last ---------- */
  function scheduleAuto() {
    if (!R) return;
    clearTimeout(R.autoT);
    if (!autoSec || R.list.length < 2) return;
    var r = R;
    r.autoT = setTimeout(function () {
      if (R !== r || r.black || r.menuOpen) { if (R === r) scheduleAuto(); return; }
      show(r.at < r.list.length - 1 ? r.at + 1 : 0);
    }, autoSec * 1000);
  }
  function setAuto(s) {
    autoSec = s;
    paintAuto();
    say(s ? 'Auto play: the next page every ' + s + ' seconds.' : 'Auto play is off.');
    scheduleAuto();
  }

  /* ---------- Black screen, number jump, announcements ---------- */
  function setBlack(on) {
    R.black = !!on;
    R.blackEl.hidden = !on;
    if (on) { clearTimeout(R.autoT); stopAnim(); say('The screen is black. Press B or any arrow to come back.'); }
    else { announce(); scheduleAuto(); }
  }
  function typeDigit(d) {
    R.digits = (R.digits + d).slice(-4).replace(/^0+/, '');
    clearTimeout(R.digitT);
    if (!R.digits) { R.jump.hidden = true; return; }
    R.jump.textContent = 'Go to page ' + R.digits + ' · Enter';
    R.jump.hidden = false;
    var r = R;
    R.digitT = setTimeout(function () { if (R === r) clearDigits(); }, 3000);
  }
  function clearDigits() { R.digits = ''; R.jump.hidden = true; clearTimeout(R.digitT); }
  function jumpDigits() { var n = parseInt(R.digits, 10); clearDigits(); if (n >= 1) show(Math.min(n, R.list.length) - 1); }
  function pageLabel(pos) {
    var it = R.list[pos], name = it && it.page && it.page.name ? String(it.page.name) : '';
    return 'Page ' + (pos + 1) + ' of ' + R.list.length + (name ? ': ' + name : '');
  }
  function say(msg) {
    if (!R) return;
    var live = R.live;
    live.textContent = '';
    clearTimeout(R.sayT);
    R.sayT = setTimeout(function () { live.textContent = msg; }, 40);
  }
  function announce() {
    if (!R) return;
    var r = R;
    clearTimeout(r.annT);
    r.annT = setTimeout(function () { if (R === r) say(pageLabel(r.at)); }, 160);
    var pg = r.list[r.at].page, words = [];
    (pg.layers || []).forEach(function (l) { if (l && l.type === 'text' && l.visible !== false && l.text) words.push(String(l.text).replace(/\s+/g, ' ').trim()); });
    var txt = words.join('. ').slice(0, 400);
    r.stage.setAttribute('aria-label', pageLabel(r.at) + (txt ? '. ' + txt : ''));
  }
  function paintCount() {
    var r = R, n = r.list.length;
    r.count.textContent = (r.at + 1) + ' / ' + n;
    r.prevBtn.disabled = r.at <= 0;
    r.nextBtn.disabled = r.at >= n - 1;
    if (r.thumbs) {
      [].forEach.call(r.thumbs.querySelectorAll('.sxpr-thumb'), function (b) {
        var on = +b.getAttribute('data-pos') === r.at;
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        b.tabIndex = on ? 0 : -1;
      });
      if (r.stripOpen) revealThumb(r.at, false);
    }
  }

  /* ---------- Link boxes over the page shown ---------- */
  function paintLinks() {
    var r = R, box = r.links;
    box.innerHTML = '';
    if (!r.shown) { box.hidden = true; return; }
    var pg = r.list[r.shown.pos].page, list = boxesOf(pg);
    box.hidden = !list.length;
    if (!list.length) return;
    var rc = rectFor(pg);
    box.style.left = rc.x + 'px'; box.style.top = rc.y + 'px'; box.style.width = rc.w + 'px'; box.style.height = rc.h + 'px';
    list.forEach(function (b) {
      var x = clamp(b.x / pg.width, 0, 1), y = clamp(b.y / pg.height, 0, 1);
      var w = clamp((b.x + b.w) / pg.width, 0, 1) - x, h = clamp((b.y + b.h) / pg.height, 0, 1) - y;
      if (w <= 0 || h <= 0) return;
      var style = ' style="left:' + (x * 100) + '%;top:' + (y * 100) + '%;width:' + (w * 100) + '%;height:' + (h * 100) + '%"';
      var label = esc(linkLabel(b));
      var el;
      if (b.page) el = '<button type="button" class="sxpr-link" data-page="' + esc(b.page) + '" aria-label="' + label + '" title="' + label + '"' + style + '></button>';
      else el = '<a class="sxpr-link" href="' + esc(b.url) + '"' + (/^https?:/i.test(b.url) ? ' target="_blank" rel="noopener noreferrer"' : '') + ' aria-label="' + label + '" title="' + label + '"' + style + '></a>';
      box.insertAdjacentHTML('beforeend', el);
    });
  }

  /* ---------- Controls: shown on a move, hidden after 2 s ---------- */
  function showUi() {
    if (!R) return;
    R.root.classList.remove('is-idle');
    clearTimeout(R.idleT);
    var r = R;
    R.idleT = setTimeout(function () { maybeIdle(r); }, IDLE_MS);
  }
  function keyFocusInUi() {
    var a = document.activeElement;
    if (!a || !R.ui.contains(a)) return false;
    try { return a.matches(':focus-visible'); } catch (e) { return false; }
  }
  function maybeIdle(r) {
    if (R !== r) return;
    if (r.menuOpen || r.stripOpen || r.hover || keyFocusInUi()) { r.idleT = setTimeout(function () { maybeIdle(r); }, IDLE_MS); return; }
    r.root.classList.add('is-idle');
    /* A hidden control keeps no focus: Space and Enter then move pages again. */
    if (r.ui.contains(document.activeElement)) try { r.root.focus({ preventScroll: true }); } catch (e) {}
  }
  function hideUi() { if (!R || R.menuOpen || R.stripOpen) return; clearTimeout(R.idleT); R.root.classList.add('is-idle'); if (R.ui.contains(document.activeElement)) try { R.root.focus({ preventScroll: true }); } catch (e) {} }
  function idle() { return R.root.classList.contains('is-idle'); }

  /* ---------- All pages (the strip) ---------- */
  function buildThumbs() {
    var r = R;
    r.thumbs.innerHTML = r.list.map(function (it, k) {
      var pg = it.page, ar = (pg.width / pg.height).toFixed(4);
      return '<li><button type="button" class="sxpr-thumb" data-pos="' + k + '" tabindex="-1" aria-label="' + esc(pageLabel(k)) + '" style="aspect-ratio:' + ar + '">' +
        '<img alt="" hidden draggable="false"><span class="sxpr-tnum" aria-hidden="true">' + (k + 1) + '</span></button></li>';
    }).join('');
    r.thumbQ = [];
    if (window.IntersectionObserver) {
      r.io = new IntersectionObserver(function (list) {
        list.forEach(function (en) { if (en.isIntersecting) { r.io.unobserve(en.target); queueThumb(+en.target.getAttribute('data-pos')); } });
      }, { root: r.strip, rootMargin: '0px 240px' });
      [].forEach.call(r.thumbs.querySelectorAll('.sxpr-thumb'), function (b) { r.io.observe(b); });
    } else r.list.forEach(function (it, k) { queueThumb(k); });
  }
  function queueThumb(k) {
    var r = R;
    if (!r || r.thumbDone[k]) return;
    r.thumbDone[k] = 1;
    var b = r.thumbs.querySelector('.sxpr-thumb[data-pos="' + k + '"]');
    var img = b && b.querySelector('img');
    if (!img) return;
    var it = r.list[k];
    var url = r.c.pages && typeof r.c.pages.thumb === 'function' ? r.c.pages.thumb(it.i) : null;
    if (url) { img.src = url; img.hidden = false; return; }
    r.tchain = r.tchain.then(function () {
      if (R !== r || !r.stripOpen) { r.thumbDone[k] = 0; if (R === r && r.io) r.io.observe(b); return; }
      var pg = it.page, sc = Math.min(1, 200 / Math.max(pg.width, pg.height));
      return r.c.hiddenRender(pg, sc, { includeBackground: true, small: true }).then(function (cv) {
        var u = '';
        try { u = cv.toDataURL('image/jpeg', 0.8); } catch (e) {}
        release(cv);
        if (R === r && u) { img.src = u; img.hidden = false; }
      });
    }).catch(function () {});
  }
  function revealThumb(pos, focus) {
    var b = R.thumbs && R.thumbs.querySelector('.sxpr-thumb[data-pos="' + pos + '"]');
    if (!b) return;
    var s = R.strip, br = b.offsetLeft - s.clientWidth / 2 + b.offsetWidth / 2;
    s.scrollLeft = Math.max(0, br);
    if (focus) try { b.focus({ preventScroll: true }); } catch (e) {}
  }
  function setStrip(on, focus) {
    var r = R;
    if (!r.strip) return;
    r.stripOpen = !!on;
    r.strip.hidden = !on;
    r.stripBtn.setAttribute('aria-expanded', String(!!on));
    if (on) {
      if (!r.thumbsBuilt) { r.thumbsBuilt = true; buildThumbs(); }
      paintCount();
      revealThumb(r.at, focus);
      showUi();
    } else { if (r.strip.contains(document.activeElement)) r.stripBtn.focus(); showUi(); }
  }

  /* ---------- Auto play menu ---------- */
  function paintAuto() {
    var r = R;
    if (!r || !r.autoBtn) return;
    r.autoBtn.querySelector('.sxpr-auto-v').textContent = autoSec ? autoSec + ' s' : 'Off';
    r.autoBtn.setAttribute('aria-label', 'Auto play: ' + (autoSec ? 'every ' + autoSec + ' seconds' : 'off'));
    r.autoBtn.classList.toggle('is-on', !!autoSec);
    [].forEach.call(r.menu.querySelectorAll('[data-sec]'), function (b) { b.setAttribute('aria-checked', String(+b.getAttribute('data-sec') === autoSec)); });
  }
  function setMenu(on, focus) {
    var r = R;
    r.menuOpen = !!on;
    r.menu.hidden = !on;
    r.autoBtn.setAttribute('aria-expanded', String(!!on));
    if (on) {
      var bb = r.autoBtn.getBoundingClientRect(), ub = r.ui.getBoundingClientRect(), mw = r.menu.offsetWidth || 180;
      var left = clamp(bb.left + bb.width / 2 - mw / 2 - ub.left, 8 - ub.left, ub.width - mw - 8);
      r.menu.style.left = left + 'px';
      r.menu.style.bottom = (ub.bottom - bb.top + 8) + 'px';
      var cur = r.menu.querySelector('[aria-checked="true"]') || r.menu.querySelector('[data-sec]');
      if (focus !== false && cur) try { cur.focus({ preventScroll: true }); } catch (e) {}
      showUi();
    } else if (focus) try { r.autoBtn.focus({ preventScroll: true }); } catch (e) {}
  }

  /* ---------- Full screen switch ---------- */
  function paintFs() {
    var r = R;
    if (!r || !r.fsBtn) return;
    var on = !!fsEl();
    r.fsBtn.setAttribute('aria-pressed', String(on));
    r.fsBtn.setAttribute('aria-label', on ? 'Leave full screen (keep presenting)' : 'Full screen');
    r.fsBtn.title = on ? 'Leave full screen (F)' : 'Full screen (F)';
    r.fsBtn.innerHTML = svg(on ? 'unfull' : 'full') + '<span>' + (on ? 'Window' : 'Full screen') + '</span>';
  }
  function toggleFs() {
    var r = R;
    if (!r || !fsCan()) return;
    if (fsEl()) { r.fsLeaving = now(); fsExit().then(function () { if (R === r) paintFs(); }); return; }
    r.fsWanted = true;
    fsEnter(r.root).then(function (ok) { if (R !== r) return; if (!ok) say('Full screen is not allowed here. The pages still fill this window.'); paintFs(); });
  }
  function onFsChange() {
    var r = R;
    if (!r) return;
    if (fsEl()) { r.fsOn = true; paintFs(); resized(); return; }
    var was = r.fsOn;
    r.fsOn = false;
    paintFs();
    resized();
    /* The browser's own Esc (or its full-screen banner) ends full screen: that leaves the presentation too, unless it was
       our own switch, a link opened in a new tab, or the tab going to the background. */
    if (was && !(r.fsLeaving && now() - r.fsLeaving < 1500) && !(r.linkAt && now() - r.linkAt < 2500) && !document.hidden) close();
  }

  /* ---------- Size changes ---------- */
  function resized() {
    var r = R;
    if (!r) return;
    clearTimeout(r.rsT);
    [].forEach.call(r.stage.querySelectorAll('canvas.sxpr-page'), function (cv) { if (cv._e && r.list[cv._e.pos]) place(cv, r.list[cv._e.pos].page); });
    paintLinks();
    r.rsT = setTimeout(function () {
      if (R !== r || !r.shown) return;
      var pg = r.list[r.at].page, sc = scaleFor(pg);
      /* Drawn again only when the screen needs clearly more (or far fewer) pixels than the page has. */
      if (sc > r.shown.scale * 1.15 || sc < r.shown.scale * 0.5) show(r.at, { redraw: true, instant: true, still: true });
    }, 180);
  }

  /* ---------- Keys: every key stays with the presentation while it is open ---------- */
  function focusables() {
    return [].slice.call(R.root.querySelectorAll('button, a[href]')).filter(function (b) {
      if (b.disabled || b.tabIndex < 0) return false;
      for (var n = b; n && n !== R.root; n = n.parentNode) if (n.hidden) return false;
      return true;
    });
  }
  function trapTab(e) {
    e.preventDefault();
    showUi();
    var list = focusables();
    if (!list.length) { R.root.focus(); return; }
    var i = list.indexOf(document.activeElement);
    var j = i < 0 ? (e.shiftKey ? list.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + list.length) % list.length;
    try { list[j].focus(); } catch (err) {}
  }
  function onKey(e) {
    if (!R) return;
    var r = R, k = e.key, t = e.target, code = e.code || '';
    e.stopImmediatePropagation();
    var mod = e.ctrlKey || e.metaKey;
    if (mod && e.altKey && (code === 'KeyP' || String(k).toLowerCase() === 'p')) { e.preventDefault(); close(); return; }
    if (k === 'F5') { e.preventDefault(); return; }   /* clicker "start" key: never a reload in the middle of a talk */
    if (mod || e.altKey) return;   /* browser keys (zoom, tabs) keep working; the editor's do not */
    if (k === 'Tab') { trapTab(e); return; }
    var inMenu = r.menuOpen && r.menu.contains(t), inStrip = r.stripOpen && r.strip && r.strip.contains(t);
    if (k === 'Escape' || k === 'Esc') {
      e.preventDefault();
      if (r.menuOpen) setMenu(false, true);
      else if (r.digits) clearDigits();
      else if (r.stripOpen) setStrip(false);
      else close();
      return;
    }
    var onCtl = t && t !== r.root && t.closest && t.closest('button, a[href]') && r.root.contains(t) && !idle();
    if (inMenu && (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End')) {
      e.preventDefault();
      var items = [].slice.call(r.menu.querySelectorAll('[data-sec]')), i = items.indexOf(t);
      var j = k === 'Home' ? 0 : k === 'End' ? items.length - 1 : (i + (k === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[j].focus();
      return;
    }
    if (inStrip && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End')) {
      e.preventDefault();
      var th = [].slice.call(r.thumbs.querySelectorAll('.sxpr-thumb')), a = th.indexOf(t);
      var b = k === 'Home' ? 0 : k === 'End' ? th.length - 1 : clamp(a + (k === 'ArrowRight' ? 1 : -1), 0, th.length - 1);
      th.forEach(function (x, n) { x.tabIndex = n === b ? 0 : -1; });
      th[b].focus();
      revealThumb(b, false);
      return;
    }
    if ((k === 'Enter' || k === ' ' || k === 'Spacebar') && onCtl && !r.digits) return;   /* the control's own action */
    if (/^[0-9]$/.test(k)) { e.preventDefault(); typeDigit(k); return; }
    if (k === 'Enter' && r.digits) { e.preventDefault(); jumpDigits(); return; }
    if (r.digits && k === 'Backspace') { e.preventDefault(); r.digits = r.digits.slice(0, -1); if (r.digits) typeDigit(''); else clearDigits(); return; }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case 'Enter': case 'n': case 'N': case 'MediaTrackNext':
        e.preventDefault(); next(); return;
      case 'MediaTrackPrevious': e.preventDefault(); prev(); return;
      case ' ': case 'Spacebar':
        e.preventDefault(); if (e.shiftKey) prev(); else next(); return;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': case 'p': case 'P':
        e.preventDefault(); prev(); return;
      case 'Home': e.preventDefault(); show(0); return;
      case 'End': e.preventDefault(); show(r.list.length - 1); return;
      case 'b': case 'B': case '.': e.preventDefault(); setBlack(!r.black); return;
      case 'f': case 'F': e.preventDefault(); toggleFs(); return;
      case 'g': case 'G': if (r.strip) { e.preventDefault(); setStrip(!r.stripOpen, true); } return;
    }
  }

  /* ---------- Pointer: thirds, swipes, the wheel ---------- */
  function onDown(e) {
    var r = R;
    if (!r || (e.button != null && e.button > 0)) return;
    if (e.target.closest && e.target.closest('.sxpr-ui, .sxpr-link')) return;
    r.down = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType || 'mouse' };
  }
  function onUp(e) {
    var r = R;
    if (!r) return;
    var d = r.down;
    r.down = null;
    if (!d || d.id !== e.pointerId) return;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) { if (dx < 0) next(); else prev(); return; }
    if (Math.abs(dx) > 14 || Math.abs(dy) > 14) return;
    if (r.menuOpen) { setMenu(false); return; }
    if (r.black) { setBlack(false); return; }
    var rc = r.root.getBoundingClientRect(), x = e.clientX - rc.left, w = rc.width || 1;
    if (x < w / 3) prev();
    else if (x > w * 2 / 3) next();
    else if (d.type === 'mouse') next();
    else if (idle()) showUi(); else hideUi();
  }
  function onMove(e) {
    if (!R || e.pointerType === 'touch' || e.pointerType === 'pen') return;
    var m = R.lastMove;
    if (m && Math.abs(m.x - e.clientX) + Math.abs(m.y - e.clientY) < 3) return;
    R.lastMove = { x: e.clientX, y: e.clientY };
    showUi();
  }
  function onWheel(e) {
    var r = R;
    if (!r) return;
    if (e.target.closest && e.target.closest('.sxpr-strip')) return;
    e.preventDefault();
    var dv = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(dv) < 18 || now() - (r.wheelAt || 0) < 450) return;
    r.wheelAt = now();
    if (dv > 0) next(); else prev();
  }
  function onClick(e) {
    var r = R;
    if (!r) return;
    var b = e.target.closest && e.target.closest('[data-act], [data-sec], .sxpr-thumb, .sxpr-link');
    if (r.menuOpen && (!b || (b !== r.autoBtn && !r.menu.contains(b)))) setMenu(false);
    if (!b || !r.root.contains(b)) return;
    if (b.classList.contains('sxpr-link')) {
      r.linkAt = now();
      var pid = b.getAttribute('data-page');
      if (pid) { e.preventDefault(); var pos = posOfPage(pid); if (pos >= 0) show(pos); else say('That page is hidden from the presentation.'); }
      return;
    }
    if (b.hasAttribute('data-sec')) { setAuto(+b.getAttribute('data-sec')); setMenu(false, true); return; }
    if (b.classList.contains('sxpr-thumb')) { show(+b.getAttribute('data-pos')); return; }
    showUi();
    switch (b.getAttribute('data-act')) {
      case 'prev': prev(); break;
      case 'next': next(); break;
      case 'strip': setStrip(!r.stripOpen, e.detail === 0); break;
      case 'auto': setMenu(!r.menuOpen, e.detail === 0 ? true : false); break;
      case 'fs': toggleFs(); break;
      case 'exit': close(); break;
    }
  }
  function onFocusIn(e) {
    if (!R) return;
    if (!R.root.contains(e.target)) { try { R.root.focus({ preventScroll: true }); } catch (err) {} return; }
    if (R.ui.contains(e.target) && keyFocusInUi()) showUi();
  }
  function onVis() {
    if (!R) return;
    if (!document.hidden && R.wakeWanted && !R.wake) wakeOn();
  }
  function wakeOn() {
    var r = R;
    try {
      if (!navigator.wakeLock || !navigator.wakeLock.request) return;
      navigator.wakeLock.request('screen').then(function (l) {
        if (R !== r) { try { l.release(); } catch (e) {} return; }
        r.wake = l;
        l.addEventListener && l.addEventListener('release', function () { if (R === r) r.wake = null; });
      }, function () {});
    } catch (e) {}
  }

  /* ---------- Open and close ---------- */
  function open(c, o) {
    o = o || {};
    c = c || window.LEStudio;
    if (R) return true;
    if (!c || !c.S || !c.S.project) { if (c && c.toast) c.toast('Open or start a design first.'); return false; }
    if (c.scene && c.scene._commitEdit) try { c.scene._commitEdit(true); } catch (e) {}
    if (c.closePop) c.closePop();
    if (c.closeModal && c.E && c.E.modal && !c.E.modal.hidden) c.closeModal();
    var A = window.LEStudioAnimate;
    if (A && A.playing && A.playing()) try { A.stop(c); } catch (e) {}
    c.syncProject();
    var proj = c.S.project, all = proj.pages || [];
    var idx = c.exportPages ? c.exportPages() : all.map(function (x, i) { return i; });
    var list = idx.map(function (i) { return { i: i, page: all[i] }; }).filter(function (it) { return it.page && it.page.width > 0 && it.page.height > 0; });
    if (!list.length) { c.toast('There is no page to show yet.'); return false; }
    var cur = proj.activePage || 0, at = 0;
    if (o.page != null) at = clamp((+o.page || 1) - 1, 0, list.length - 1);
    else if (!o.first) {
      at = -1;
      for (var k = 0; k < list.length; k++) if (list[k].i >= cur) { at = k; break; }
      if (at < 0) at = list.length - 1;
    }
    var multi = list.length > 1, canFs = fsCan();
    var name = String(proj.name || 'your design');
    var root = document.createElement('div');
    root.className = 'sxpr';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Presenting ' + name);
    root.setAttribute('aria-describedby', 'sxpr-help');
    root.tabIndex = -1;
    root.innerHTML =
      '<div class="sxpr-stage" role="img" aria-roledescription="page"></div>' +
      '<div class="sxpr-links" hidden></div>' +
      '<div class="sxpr-wait" hidden aria-hidden="true"><span class="sxpr-spin"></span></div>' +
      '<div class="sxpr-black" hidden></div>' +
      '<div class="sxpr-jump" hidden aria-hidden="true"></div>' +
      '<div class="sxpr-ui">' +
        (multi ? '<div class="sxpr-strip" hidden><ol class="sxpr-thumbs" aria-label="All pages"></ol></div>' : '') +
        (multi ? '<div class="sxpr-menu" role="menu" aria-label="Auto play" hidden>' + AUTOS.map(function (s) {
          return '<button type="button" role="menuitemradio" class="sxpr-mi" data-sec="' + s + '" aria-checked="false">' + svg('check') + '<span>' + (s ? 'Every ' + s + ' seconds' : 'Off') + '</span></button>';
        }).join('') + '</div>' : '') +
        '<div class="sxpr-bar" role="toolbar" aria-label="Presentation controls">' +
          '<button type="button" class="sxpr-btn" data-act="prev" aria-label="Previous page" title="Previous page (←)">' + svg('prev') + '</button>' +
          '<span class="sxpr-count" aria-hidden="true"></span>' +
          '<button type="button" class="sxpr-btn" data-act="next" aria-label="Next page" title="Next page (→ or Space)">' + svg('next') + '</button>' +
          (multi ? '<span class="sxpr-sep" aria-hidden="true"></span>' +
            '<button type="button" class="sxpr-btn" data-act="strip" aria-label="All pages" aria-expanded="false" title="All pages (G)">' + svg('grid') + '<span>All pages</span></button>' +
            '<button type="button" class="sxpr-btn sxpr-auto" data-act="auto" aria-haspopup="menu" aria-expanded="false">' + svg('timer') + '<span class="sxpr-auto-v" aria-hidden="true">Off</span></button>' : '') +
          (canFs ? '<button type="button" class="sxpr-btn" data-act="fs" aria-pressed="false"></button>' : '') +
          '<button type="button" class="sxpr-btn sxpr-exit" data-act="exit" aria-label="Exit presentation" title="Exit (Esc)">' + svg('x') + '<span>Exit</span></button>' +
        '</div>' +
      '</div>' +
      '<p class="sr-only" id="sxpr-help">Arrow keys, Space or Page Down move between pages. Type a page number and press Enter to jump. G shows all pages. B blacks the screen. Esc leaves.</p>' +
      '<div class="sr-only sxpr-live" aria-live="polite" aria-atomic="true"></div>';
    var opener = o.from && o.from.isConnected ? o.from : (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    /* A card in the menu closes with it: the focus goes back to the menu's button. */
    if (opener && opener.closest && opener.closest('#sx-pop')) opener = document.querySelector('#sx-head .sx-file-btn') || opener;
    R = {
      c: c, root: root, list: list, at: at, cache: {}, chain: Promise.resolve(), tchain: Promise.resolve(), tok: 0, shown: null,
      stage: root.querySelector('.sxpr-stage'), links: root.querySelector('.sxpr-links'), wait: root.querySelector('.sxpr-wait'),
      blackEl: root.querySelector('.sxpr-black'), jump: root.querySelector('.sxpr-jump'), ui: root.querySelector('.sxpr-ui'),
      live: root.querySelector('.sxpr-live'), count: root.querySelector('.sxpr-count'),
      prevBtn: root.querySelector('[data-act="prev"]'), nextBtn: root.querySelector('[data-act="next"]'),
      strip: root.querySelector('.sxpr-strip'), thumbs: root.querySelector('.sxpr-thumbs'), stripBtn: root.querySelector('[data-act="strip"]'),
      autoBtn: root.querySelector('[data-act="auto"]'), menu: root.querySelector('.sxpr-menu'), fsBtn: root.querySelector('[data-act="fs"]'),
      opener: opener, digits: '', black: false, thumbDone: {}, fsOn: false,
      /* Full screen asked for in this tap, or already asked for by the loader stub in the same tap (le-studio-lazy.js). */
      fsWanted: !!(o.fs !== false && canFs && (o.gesture !== false)),
      animP: null
    };
    var r = R;
    if (list.some(function (it) { return (it.page.layers || []).some(function (l) { return l && l.anim; }); }) && LE.modules && LE.modules.need) {
      r.animP = Promise.race([LE.modules.need('animate').catch(function () {}), new Promise(function (res) { setTimeout(res, 5000); })]);
    }
    /* Linked layers: the links module says where the boxes go and fills {{field}} links; load it, then redraw the boxes. */
    if (list.some(function (it) { return (it.page.layers || []).some(function (l) { return l && l.link; }); }) && LE.modules && LE.modules.need) {
      LE.modules.need('links').then(function () {
        return LE.studioLinks && LE.studioLinks.ready ? LE.studioLinks.ready() : null;
      }).then(function () { if (R === r && r.shown) paintLinks(); }, function () {});
    }
    document.body.appendChild(root);
    document.documentElement.classList.add('sxpr-open');
    paintAuto();
    paintFs();
    /* Listeners */
    r.on = {
      key: onKey, focus: onFocusIn, fs: onFsChange, vis: onVis,
      resize: function () { resized(); }
    };
    window.addEventListener('keydown', r.on.key, true);
    document.addEventListener('focusin', r.on.focus, true);
    document.addEventListener('fullscreenchange', r.on.fs);
    document.addEventListener('webkitfullscreenchange', r.on.fs);
    document.addEventListener('visibilitychange', r.on.vis);
    window.addEventListener('resize', r.on.resize);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', function () { if (R) R.down = null; });
    root.addEventListener('pointermove', onMove);
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('click', onClick);
    root.addEventListener('contextmenu', function (e) { if (!(e.target.closest && e.target.closest('.sxpr-link'))) e.preventDefault(); });
    r.ui.addEventListener('pointerenter', function () { if (R) R.hover = true; });
    r.ui.addEventListener('pointerleave', function () { if (R) R.hover = false; });
    try { root.focus({ preventScroll: true }); } catch (e) {}
    /* Full screen: asked for inside the tap; where the loader already asked (a tap before the module was here), not again. */
    var pre = P._presentFs;
    P._presentFs = 0;
    if (r.fsWanted) {
      if (fsEl()) r.fsOn = true;
      else if (!(pre && now() - pre < 8000)) fsEnter(root).then(function (ok) { if (R === r) { if (!ok) r.fsWanted = false; paintFs(); } });
    }
    r.wakeWanted = true;
    wakeOn();
    if (c.fire) c.fire('present', true);
    showUi();
    show(at, { instant: true });
    return true;
  }
  function close() {
    var r = R;
    if (!r) return;
    R = null;
    if (r.raf) cancelAnimationFrame(r.raf);
    [r.autoT, r.idleT, r.digitT, r.sayT, r.annT, r.rsT].forEach(clearTimeout);
    window.removeEventListener('keydown', r.on.key, true);
    document.removeEventListener('focusin', r.on.focus, true);
    document.removeEventListener('fullscreenchange', r.on.fs);
    document.removeEventListener('webkitfullscreenchange', r.on.fs);
    document.removeEventListener('visibilitychange', r.on.vis);
    window.removeEventListener('resize', r.on.resize);
    if (r.io) try { r.io.disconnect(); } catch (e) {}
    Object.keys(r.cache).forEach(function (k) { var e = r.cache[k]; dropPlayer(e); release(e.cv); });
    [].forEach.call(r.root.querySelectorAll('canvas'), release);
    [].forEach.call(r.root.querySelectorAll('img'), function (img) { img.removeAttribute('src'); });
    r.cache = {};
    if (r.wake) try { r.wake.release(); } catch (e) {}
    if (fsEl()) fsExit();
    if (r.root.parentNode) r.root.parentNode.removeChild(r.root);
    document.documentElement.classList.remove('sxpr-open');
    var back = r.opener;
    function seen(el) { return !!(el && el.isConnected && el.getClientRects().length && !(el.closest && el.closest('[hidden]'))); }
    /* The opener, else a Present button still on the screen (a menu card that opened it has closed with its menu). */
    if (!seen(back)) back = [].filter.call(document.querySelectorAll('[data-cmd="present"]:not([disabled])'), seen)[0] || null;
    if (back) try { back.focus({ preventScroll: true }); } catch (e) {}
    if (r.c && r.c.fire) r.c.fire('present', false);
  }

  /* ---------- Commands, hooks, API ---------- */
  CMDS.present = function (c, arg, el, e) {
    if (R) { close(); return; }
    var o = { from: el || null };
    if (arg === 'first') o.first = true;
    else if (/^\d+$/.test(String(arg || ''))) o.page = +arg;
    if (e && e.isTrusted === false) o.gesture = false;
    open(c, o);
  };
  /* ?present=1 (from the first page) or ?present=<n> (from page n) opens the presentation once the studio is ready. Without a
     tap the browser keeps full screen for the button (or F). */
  hook('ready', function (c) {
    var q;
    try { q = new URLSearchParams(location.search).get('present'); } catch (e) { q = null; }
    if (q == null || !c.S.project || R) return;
    var n = parseInt(q, 10);
    setTimeout(function () { if (!R && c.S.project) open(c, n > 1 ? { page: n, gesture: false } : { first: true, gesture: false }); }, 0);
  });

  window.LEStudioPresent = {
    open: function (o, c) { return open(c || window.LEStudio, o || {}); },
    close: close,
    next: next, prev: prev,
    go: function (n) { if (R) return show(clamp((+n || 1) - 1, 0, R.list.length - 1)); },
    black: function (on) { if (R) setBlack(on == null ? !R.black : on); },
    auto: function (s) { if (AUTOS.indexOf(+s) >= 0) { if (R) setAuto(+s); else autoSec = +s; } return autoSec; },
    /* For tests and other modules: where the show is, what it holds. */
    state: function () {
      if (!R) return { open: false, auto: autoSec };
      return {
        open: true, at: R.at, total: R.list.length, page: R.list[R.at].i, pages: R.list.map(function (it) { return it.i; }),
        shown: R.shown ? R.shown.pos : -1, ready: !!(R.shown && R.shown.pos === R.at), playing: !!R.playing, black: R.black, auto: autoSec,
        fullscreen: !!fsEl(), strip: !!R.stripOpen, idle: idle(), canvases: held(), onScreen: R.stage.querySelectorAll('canvas.sxpr-page').length,
        cached: Object.keys(R.cache).map(Number).sort(function (a, b) { return a - b; })
      };
    },
    linkOf: linkOf,
    boxes: boxesOf
  };
})();

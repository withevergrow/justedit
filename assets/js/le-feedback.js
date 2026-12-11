/* JustEdit feedback: nothing a person presses ever looks dead. How it works, the API and the rules: docs/FEEDBACK.md.
   Loaded by app.js on every page after the first paint. Styles: assets/css/le-feedback.css. ES2018, no dependencies.
   LE.fb.busy(el, promise, { label, stop }) / run(el, fn) / track(promise, el) / progress(el, 0..1, text) / ok(el, word) /
   fail(el, words, retry) / stale(el, promise) / pop(el) / ring(rect) / clear(el). data-fb makes an element pressable; data-fb="off" opts out. */
(function (w) {
  'use strict';
  var d = w.document, LE = w.LE = w.LE || {};
  if (LE.fb || !d || !d.addEventListener || !w.Promise || !w.performance) return;
  var TAP = 'button,a[href],summary,label,[role="button"],[role="tab"],[role="menuitem"],[role="menuitemradio"],[role="option"],[role="switch"],[data-cmd],[data-act],[data-fb],input[type="button"],input[type="submit"]';
  var WAIT = 120, MIN = 300, WORDS = 450, LONG = 8000, DOG = 30000, DOG_X = 120000, GRACE = 90, TICK = 900;
  var SAY = { tool: 'Getting this ready', code: 'Getting this ready', net: 'Loading', file: 'Reading your file', save: 'Preparing your file', go: 'Opening the page' };
  var live = [], cur = null, last = null, down = null, note = null, noteFor = null, beatId = 0, touch = false;
  var stats = { busy: 0, dog: 0, land: 0, eaten: 0 }, OWN = /\bis-(busy|loading|wait|working)\b/;
  var mq = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function now() { return w.performance.now(); }
  function tap(t) {
    for (t = t && t.closest ? t.closest(TAP) : null; t; t = t.parentElement && t.parentElement.closest(TAP)) {
      if (t.tagName === 'LABEL' && !(t.control && /file|checkbox|radio/.test(t.control.type))) continue;
      return t.disabled || t.getAttribute('aria-disabled') === 'true' || t.closest('[data-fb="off"]') ? null : t;
    }
    return null;
  }
  function find(el) { for (var i = 0; i < live.length; i++) if (live[i].el === el) return live[i]; return null; }
  function press(el) {
    var P = find(el);
    if (!P) { P = { el: el, t0: now(), life: now(), n: 0 }; live.push(P); beat(); }
    return P;
  }
  function put(n, el) {
    ((el.closest && el.closest('dialog[open]')) || d.body).appendChild(n);
    if (n.showPopover) try { n.setAttribute('popover', 'manual'); n.showPopover(); } catch (e) { n.removeAttribute('popover'); }
  }
  /* A preview's overlay is not in the top layer: it lies right after the picture, so a sheet or a toolbar over the picture
     stays clear of it, and it is cut off and scrolled where the picture is. */
  function pin(o, r) {
    var s = o.style;
    s.position = 'absolute'; s.left = s.top = '0px'; s.width = s.height = '100px';
    var b = o.getBoundingClientRect(), kx = b.width / 100 || 1, ky = b.height / 100 || 1;
    s.left = (r.left - b.left) / kx + 'px'; s.top = (r.top - b.top) / ky + 'px'; s.width = r.width / kx + 'px'; s.height = r.height / ky + 'px';
  }
  function place(P) {
    var r = P.el.getBoundingClientRect(), s = P.o.style;
    if (P.o.parentNode === P.el) return r;
    if (s.position) { pin(P.o, r); return r; }
    s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    return r;
  }
  function show(P, delay, cls) {
    var el = P.el, o = P.o;
    if (o && o.isConnected && !cls) return o;
    if (!el.isConnected) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    var cs = getComputedStyle(el);
    if (o) o.remove();
    o = P.o = d.createElement('div');
    cls = cls || P.cls;
    /* a card (a tile, a picture, a wide row) or a button: where the spinner goes */
    var card = r.height >= 64 && r.width >= 64, css = '';
    o.className = 'le-fb' + (cls ? ' ' + cls : card ? ' is-card' + (Math.min(r.width, r.height) < 100 ? ' is-sm' : '') : '');
    o.innerHTML = cls ? '<i></i>' : '<i></i><s></s>';
    if (cs.direction === 'rtl') o.dir = 'rtl';
    if (!cls && card && r.width > r.height * 2.5) css = ';--x:' + (o.dir ? 32 : r.width - 32) + 'px';
    else if (!cls && !card) {
      var ic = el.querySelector('svg, img'), q = ic && ic.getBoundingClientRect(), x = r.width - 13, y = r.height / 2, t;
      if (q && q.width >= 10 && q.width <= 40 && q.height <= 40) { x = q.left + q.width / 2 - r.left; y = q.top + q.height / 2 - r.top; }
      else try {
        t = d.createRange(); t.selectNodeContents(el); t = t.getBoundingClientRect();
        if (t.width) x = t.left - r.left >= 26 ? t.left - r.left - 14 : r.right - t.right >= 26 ? t.right - r.left + 14 : 0;
        if (!x) { x = r.width / 2; o.className += ' is-mid'; }
      } catch (e) {}
      css = ';--x:' + x + 'px;--y:' + y + 'px;--c:' + paper(el);
    }
    o.style.cssText = 'border-radius:' + cs.borderRadius + ';color:' + cs.color + ';--d:' + Math.max(0, Math.round(delay)) + 'ms' + css;
    P.at = now() + Math.max(0, delay);
    if (!cls && (P.th = P.th || !!el.closest('.ai-card,[data-fb-think]'))) think(o.lastChild.appendChild(d.createElement('span')), '', card ? (r.height < 100 ? 22 : 28) : 16);
    if (/is-stale|is-sweep/.test(o.className)) {
      o.style.position = 'absolute';
      o.style.zIndex = /^-?\d+$/.test(cs.zIndex) ? cs.zIndex : 'auto';
      if (el.parentNode.className === 'le-pins') { o.style.cssText += ';inset:0;border-radius:inherit'; el.appendChild(o); }
      else (el.parentElement.tagName === 'PICTURE' ? el.parentElement : el).insertAdjacentElement('afterend', o);
      dress(o, r.width < 200);
    } else put(o, el);
    place(P);
    return o;
  }
  /* The colour behind a control's label: the disc under a button's spinner takes it, so the spinner reads on any button. */
  function paper(el) {
    for (var n = el, c, m; n && n.nodeType === 1; n = n.parentElement) {
      c = getComputedStyle(n).backgroundColor;
      m = /^rgba?\(([^)]+)\)/.exec(c);
      m = m && m[1].split(/[\s,\/]+/);
      if (m && (m.length < 4 || +m[3] > 0.5)) return c;
    }
    return 'transparent';
  }
  function clear(P) {
    var i = live.indexOf(P), o = P.o;
    if (i >= 0) live.splice(i, 1);
    P.dead = 1;
    P.o = null;
    if (P.sw) { clear(P.sw); P.sw.el.remove(); P.sw = null; }
    if (P.an) P.an.remove();
    if (P.top) P.top.remove();
    if (o) {
      /* once seen, it stays at least 300 ms: a flash reads as a fault */
      var seenFor = now() - P.at, hold = P.b && seenFor > 0 && seenFor < MIN && !P.tk ? MIN - seenFor : 0;
      var q = P.el.isConnected && !P.an && P.el.getBoundingClientRect(), z = q && o.getBoundingClientRect();
      if (seenFor <= 0 || P.pz || !q || Math.abs(q.top - z.top) + Math.abs(q.left - z.left) > 4) o.remove();
      else setTimeout(function () { o.classList.add('is-out'); setTimeout(function () { o.remove(); }, 120); }, hold);
    }
    if (P.aria) { P.el.removeAttribute('aria-busy'); P.el.removeAttribute('data-le-fb'); }
    if (P.tn) { if (P.tn.nodeValue === P.tx) P.tn.nodeValue = P.tv; P.el.style.minWidth = P.mw; P.tn = 0; }
    if (cur === P) cur = null;
    if (down === P) down = null;
    if (noteFor === P) words(null);
    if (P.end) P.end();
  }
  function words(P, text, more, btn, fn) {
    var n = note;
    if (!P) { if (n) n.remove(); noteFor = null; return; }
    if (!n) {
      n = note = d.createElement('div');
      n.setAttribute('role', 'status');
      n.setAttribute('aria-live', 'polite');
      n.addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON' && n.fn) { e.stopPropagation(); n.fn(); } });
    }
    var pill = P !== 1 && P.b && !P.dead, st = pill && stage(P);
    if (pill && d.querySelector('.le-wave-pill,.sx-photo-wait')) { P.w = 0; return; }   /* one pill: the job's own */
    n.className = 'le-fb-note' + (P === 1 ? ' is-sr' : pill ? ' is-pill' : '');
    n.textContent = '';
    if (pill) { var sp = n.appendChild(d.createElement('s')); if (P.th) think(sp.appendChild(d.createElement('span')), '', 18); }
    n.appendChild(d.createElement('span')).textContent = text;
    if (more) n.appendChild(d.createElement('small')).textContent = more;
    if (btn) { var b = n.appendChild(d.createElement('button')); b.type = 'button'; b.textContent = btn; b.setAttribute('data-fb', 'off'); }
    n.fn = fn;
    noteFor = P;
    try { n.hidePopover(); } catch (e) {}
    put(n, P === 1 ? d.body : P.el);
    if (P === 1) { setTimeout(function () { if (noteFor === 1) words(null); }, 4000); return; }
    spot(P, st);
  }
  function spot(P, st) {
    var n = note, r = P.el.getBoundingClientRect(), nw = n.offsetWidth, nh = n.offsetHeight, vw = d.documentElement.clientWidth, vh = w.innerHeight;
    var y = r.height > 140 ? r.bottom - nh - 12 : r.bottom + 8;
    if (y + nh > vh - 8) y = r.top - nh - 8;
    if (st) { st = foot(n) || st; r = { left: st.x, width: 0 }; y = st.y; sweep(P); }
    n.style.left = Math.max(8, Math.min(vw - nw - 8, r.left + r.width / 2 - nw / 2)) + 'px';
    n.style.top = Math.max(8, y) + 'px';
  }
  function stage(P) { return P.go || P.el.closest('#sx-rail,#sx-tabs,#ps-rail') ? null : foot(); }
  /* Where a pill goes in a studio: the foot of the canvas that can be seen, clear of the selection's handles. */
  function foot(n) {
    var el = d.querySelector('#sx-stage,#ps-stage,[data-fb="stage"]');
    if (!el) return null;
    var nw = n ? n.offsetWidth / 2 + 4 : 0, nh = n ? n.offsetHeight : 0, hs = n ? [].map.call(d.querySelectorAll('.le-h,.sx-mini,.sxk-act,.sxk-tip,#sx-stage>:not(.sx-scene)'), function (h) { return h.getBoundingClientRect(); }).filter(function (h) { return h.height < 120; }) : [], got = null;
    for (var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(r.bottom, w.innerHeight) - 8, t; y > r.top + nh + 8; y -= 8) {
      t = got || d.elementFromPoint(x, y);
      if (!got && !(t && el.contains(t))) continue;
      t = { x: x, y: y - nh };
      got = got || t;
      if (!hs.some(function (h) { return h.width && h.right > x - nw && h.left < x + nw && h.bottom > t.y - 4 && h.top < y + 4; })) return t;
    }
    return got;
  }
  function at(P, sel) {
    var c = w.LEStudio, sc = c && c.scene, r = null, id, n;
    if (!sc || !sc.el || !c.S || !c.S.project) return null;
    try { id = sc.selection()[0]; r = id && sel && P.el.closest('#sx-panel,#sx-tool,#sx-mini') ? sc.screenRect(id) : sc.pageRect(id = null); } catch (e) {}
    if (!r || !(r.width > 40)) return null;
    n = d.createElement('div');
    n.className = 'le-fb-at';
    n.style.pointerEvents = 'none';
    sc.pin(n, id);
    return n;
  }
  function sweep(P) {
    var n = !P.sw && !P.cls && !d.querySelector('.le-fb.is-stale,.le-shim') && at(P, 1);
    if (n) show(P.sw = { el: n }, 0, 'is-sweep');
  }
  function move(P) {
    var n = P.b && P.n > (P.pn || 0) && !P.cls && !P.go && at(P);
    if (!n) return 0;
    if (P.o) P.o.remove();
    if (P.sw) { clear(P.sw); P.sw.el.remove(); P.sw = null; }
    P.o = null; P.aria = P.w = 0; P.el = P.an = n; P.cls = 'is-sweep'; P.say = 1;
    show(P, 0);
    return 1;
  }
  /* The thinking orb and the wave (le-orb.js, le-orb.css) are asked for the first time one is wanted; until they are
     here the ring turns and the plain sweep runs. */
  var tq = [], layers = -1;
  function kit(fn) {
    var l = d.querySelector('link[data-le-feedback]'), css, sc;
    if (LE.orb) return fn();
    tq.push(fn);
    if (tq.length > 1 || !l) return;
    css = d.createElement('link'); css.rel = 'stylesheet'; css.href = l.href.replace('le-feedback', 'le-orb');
    sc = d.createElement('script'); sc.async = true; sc.src = css.href.replace('/css/', '/js/').replace('.css', '.js');
    sc.onload = function () { tq.splice(0).forEach(function (f) { f(); }); };
    if (!d.querySelector('link[href*="le-orb.css"]')) d.head.appendChild(css);
    d.head.appendChild(sc);
  }
  function think(el, state, size) {
    kit(function () { if (el.parentNode) { LE.orb(el, state, size); if (el.parentNode.tagName === 'S') el.parentNode.className = 'is-orb'; } });
  }
  function dress(o, sm) { kit(function () { LE.wave.dress(o, sm); }); }
  function label(P) { var t = P.pt || (P.label || SAY[P.kind === 'file' && !P.rf ? 'net' : P.kind] || 'Working on it') + '…'; return P.pv == null || /\d ?%/.test(t) ? t : t + ' ' + Math.round(P.pv * 100) + '%'; }
  /* A job that shows its own progress (the wave's pill, a progress bar, a panel that opened): the wait of the press that started it ends. One a
     feature vouched for keeps its spinner, says nothing. */
  var BAR = 'progress,[role="progressbar"],.le-load-wait';
  function bars() { return [].filter.call(d.querySelectorAll(BAR), shown); }
  function own() {
    all(function (P) {
      if (!P.b || P.go || P.keep || P.tk) return;
      if (!P.x && P.pv == null) return clear(P);
      P.w = 2;
      if (P.sw) { clear(P.sw); P.sw.el.remove(); P.sw = null; }
      if (noteFor === P) words(null);
    });
  }
  function add(P, p, kind, mine, soft) {
    if (!P || P.dead || P.tk || !p || typeof p.then !== 'function') return p;
    if (soft && P.pick) return p;
    P.n++;
    if (P.pz) { P.pz = 0; if (P.o) { P.o.style.animationPlayState = ''; P.at = now() + WAIT; } }
    if (soft) P.pn = (P.pn || 0) + 1;
    P.life = now();
    if (kind && (!P.kind || mine)) P.kind = kind;
    if (mine) P.x = 1;
    /* a second press is held back for a page change, and while the pressed command's own tool downloads (le-load.js) */
    if (kind === 'go') P.g = 1;
    if (p.leLoad) { P.g = 1; var ung = function () { P.g = 0; }; p.leLoad.then(ung, ung); }
    if (!P.b) {
      P.b = now();
      stats.busy++;
      if (!seenT) seenT = setTimeout(look, 30);
      /* A control that draws its own spinner keeps it; the wait is still followed. */
      if (OWN.test(P.el.className) || (P.el.hasAttribute('aria-busy') && P.el.matches('.btn'))) { if (P.o) P.o.remove(); P.o = null; }
      else { P.aria = 1; P.el.setAttribute('data-le-fb', ''); P.el.setAttribute('aria-busy', 'true'); show(P, WAIT - (now() - P.t0)); if (P.late && P.o && P.at > now()) again0(P, 0); if (P.o && /is-card/.test(P.o.className)) dress(P.o, 1); }
    }
    var end = function (bad) {
      return function (e) {
        P.life = now();
        slack(P, GRACE);
        if (soft) P.pn--;
        if (bad && mine && !(e && e.name === 'AbortError')) P.bad = e || 1;
        if (P.n <= 1 && P.o && now() < P.at) { P.o.style.animationPlayState = 'paused'; P.pz = 1; }
        if (--P.n <= 0) setTimeout(function () { if (P.n <= 0 && !P.dead) finish(P); }, P.quick ? 0 : GRACE);
      };
    };
    p.then(end(0), end(1));
    return p;
  }
  /* A press that has visibly done its job has no wait left to show. A dialog, menu or file picker that opened ends any
     wait; a sheet, panel or message that appeared ends a wait that holds nothing but a promise the dispatcher found.
     So a promise that settles only when that dialog closes never holds its button busy. */
  var mo = null, seen = [], seenT = 0, OV = 'dialog[open],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[popover]';
  function shown(n) { return !n.closest('.le-fb,.le-fb-note') && n.getClientRects().length && (!n.hasAttribute('popover') || n.matches(':popover-open')); }
  function overs() { return [].filter.call(d.querySelectorAll(OV), shown); }
  function big(n) {
    if (!n || n.nodeType !== 1 || !n.isConnected || n.closest('.le-fb,.le-fb-note,[data-fb="off"]')) return 0;
    if (live.some(function (P) { return P.el === n || P.el.contains(n); })) return 0;
    var r = n.getBoundingClientRect();
    if (r.width < 120 || r.height < 40 || r.bottom < 0 || r.top > w.innerHeight) return 0;
    var cs = getComputedStyle(n);
    return cs.visibility !== 'hidden' && +cs.opacity !== 0 && (n.parentNode === d.body || /fixed|absolute|sticky/.test(cs.position) || n.matches('[role="status"],[role="alert"],[aria-live]')) ? 1 : 0;
  }
  function land(P) { if (!P.dead && P.b && !P.go && !P.tk && !P.keep) { stats.land++; clear(P); } }
  function look() {
    seenT = 0;
    var busyOnes = live.filter(function (P) { return P.b && !P.dead; });
    if (!live.length) { seen.length = 0; if (mo) { mo.disconnect(); mo = null; } return; }
    if (!busyOnes.length) return;
    var ov = overs(), l = seen.splice(0, seen.length), isBig = -1;
    busyOnes.forEach(function (P) {
      if (!P.ov) P.ov = ov;
      if (P.pick || ov.some(function (o) { return P.ov.indexOf(o) < 0 && !o.contains(P.el); })) return land(P);
      if (P.n === P.pn) { if (isBig < 0) isBig = l.slice(-60).some(big) ? 1 : 0; if (isBig) land(P); }
    });
  }
  function watch(P) {
    P.ov = overs(); P.bars = bars();
    if (!live.some(function (x) { return x.b; })) seen.length = 0;
    if (mo || !w.MutationObserver || !d.body) return;
    mo = new MutationObserver(function (recs) {
      recs.forEach(function (r) {
        if (seen.length > 300) return;
        if (r.type === 'attributes') seen.push(r.target); else [].forEach.call(r.addedNodes, function (n) { seen.push(n); });
      });
      if (!seenT) seenT = setTimeout(look, 30);
    });
    mo.observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'class', 'aria-hidden'] });
  }
  w.addEventListener('hashchange', function () { all(land); });
  w.addEventListener('popstate', function () { all(land); });
  if (w.HTMLInputElement) ['click', 'showPicker'].forEach(function (k) {
    var f = w.HTMLInputElement.prototype[k];
    if (f) w.HTMLInputElement.prototype[k] = function () { if (this.type === 'file') { all(land); if (cur) { cur.pick = 1; if (cur.o) cur.o.remove(); cur.o = null; } } return f.apply(this, arguments); };
  });
  function finish(P) {
    if (P.ok) return tick(P);
    var bad = P.bad, el = P.el;
    clear(P);
    if (bad) fail(el, P.msg || (bad && bad.userMessage), P.retry);
  }
  function tick(P) {
    var el = P.el, msg = P.ok === 1 ? '' : P.ok;
    P.ok = P.n = 0;
    P.tk = 1;
    var o = show(P, 0, 'is-ok');
    if (P.aria) { P.aria = 0; el.removeAttribute('aria-busy'); el.removeAttribute('data-le-fb'); }
    if (noteFor === P) words(null);
    if (o) {
      var r = el.getBoundingClientRect(), ic = el.querySelector('svg, img'), q = ic && ic.getBoundingClientRect(), b = d.createElement('b');
      var onIcon = q && q.width >= 10 && q.width <= 40 && q.height <= 40;
      var mid = !onIcon && r.height >= 64 && r.width >= 64;
      if (mid) b.className = 'is-big';
      b.style.left = (onIcon ? q.left + q.width / 2 - r.left : mid ? r.width / 2 : o.dir === 'rtl' ? 8 : r.width - 8) + 'px';
      b.style.top = (onIcon ? q.top + q.height / 2 - r.top : mid ? r.height / 2 : 6) + 'px';
      b.innerHTML = '<svg viewBox="0 0 20 20"><path d="M6 10.4l2.7 2.7L14 7.4"/></svg>';
      o.appendChild(b);
    }
    if (touch && navigator.vibrate) try { navigator.vibrate(10); } catch (e) {}
    if (msg) setTimeout(function () { swap(el, msg); }, 0);
    setTimeout(function () { if (!P.dead) clear(P); }, TICK);
  }
  function swap(el, msg) {
    var tw = d.createTreeWalker(el, 4), t, one = null, n = 0;
    while ((t = tw.nextNode())) if (t.nodeValue.trim()) { one = t; n++; }
    if (n !== 1 || msg.length > 14 || el.textContent.toLowerCase().indexOf(msg.toLowerCase()) >= 0) { words(1, msg); return; }
    var old = one.nodeValue, wd = el.style.minWidth;
    el.style.minWidth = el.getBoundingClientRect().width + 'px';
    one.nodeValue = msg;
    words(1, msg);
    setTimeout(function () { if (one.nodeValue === msg) one.nodeValue = old; el.style.minWidth = wd; }, 1500);
  }
  function fail(el, msg, retry) {
    var P = find(el);
    if (P) clear(P);
    if (!el || !el.isConnected) return;
    P = { el: el, t0: 0 };
    show(P, 0, 'is-bad');
    setTimeout(function () { if (P.o) P.o.remove(); if (noteFor === P) words(null); }, msg || retry ? 6000 : 600);
    if (!mq.matches && el.animate) try { el.animate({ translate: ['0', '-5px', '4px', '-2px', '0'] }, { duration: 320, easing: 'ease-out' }); } catch (e) {}
    setTimeout(function () {
      if (!P.o || (!msg && d.querySelector('.toast.show, .sx-toast:not([hidden]), [role="alert"]:not(:empty)'))) return;
      words(P, msg || 'That did not work.', '', 'Try again', function () { words(null); if (retry) retry(); else el.click(); });
    }, msg ? 0 : 350);
  }
  function beat() {
    if (beatId) return;
    beatId = setInterval(function () {
      if (!live.length) { clearInterval(beatId); beatId = 0; return; }
      var t = now(), bs = bars();
      if (live.some(function (P) { return P.b && P.c && P.w !== 2 && (P.p0 !== panel() || bs.some(function (b) { return P.bars.indexOf(b) < 0; })); })) own();
      live.slice().forEach(function (P) {
        var el = P.el;
        if (!el.isConnected) {
          var c = P.b && (el.id || el.getAttribute('data-cmd')), twin = c && (el.id ? d.getElementById(c) : d.querySelector('[data-cmd="' + c.replace(/"/g, '') + '"]'));
          if (!twin || find(twin)) { if ((P.c && P.p0 !== panel()) || !move(P)) clear(P); return; }
          P.el = twin;
          if (P.aria) { twin.setAttribute('data-le-fb', ''); twin.setAttribute('aria-busy', 'true'); }
        }
        if (!P.b) { if (t - P.t0 > 2500 && P !== down && !P.tk) clear(P); return; }
        if (t - P.life > (P.x ? DOG_X : DOG)) { stats.dog++; if (w.console) console.warn('le-feedback: gave up waiting on', el); return clear(P); }
        if (P.o && OWN.test(el.className)) { P.o.remove(); P.o = null; }
        if (P.o) place(P);
        var age = P.cls && !P.say ? 0 : t - P.b;
        if (age > LONG && P.w !== 2 && P.n !== P.pn) {
          P.w = 2;
          words(P, label(P), 'Still working. A slow connection takes longer.', P.stop ? 'Stop' : '', function () { var s = P.stop; clear(P); if (s) s(); });
        } else if (age > WORDS && !P.w) { P.w = 1; words(P, label(P)); }
      });
    }, 250);
  }
  function all(fn) { live.slice().forEach(fn); }
  /* On a slow link a file that arrives is a sign of life: the watchdog only ends a wait when nothing at all has moved. */
  if (w.PerformanceObserver) try { new w.PerformanceObserver(function () { var t = now(); live.forEach(function (P) { P.life = t; }); }).observe({ type: 'resource' }); } catch (e) {}
  var cap = { capture: true, passive: true };
  d.addEventListener('touchstart', function () {}, cap);
  /* acted: the last thing the person did; sliding: a slider is held (its preview gets the bar only, so it can be judged). */
  var acted = -1e9, sliding = false;
  ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'change'].forEach(function (k) {
    w.addEventListener(k, function (e) { acted = now(); if (k.slice(0, 7) === 'pointer') sliding = k === 'pointerdown' && !!e.target && e.target.type === 'range'; }, cap);
  });
  w.addEventListener('pointerdown', function (e) {
    touch = e.pointerType === 'touch';
    if (e.button || !e.isPrimary) return;
    var t = tap(e.target);
    soft(t);
    if (!t || find(t)) return;
    var P = down = press(t);
    show(P, WAIT);
    /* A finger: browsers hold :active back in case it is a scroll. A button-sized control answers at once, a wide one
       30 ms later (a delay in the stylesheet, so a busy page cannot hold it up). */
    /* (a link in a line of text cannot be scaled: it dims) */
    t.setAttribute('data-le-down', getComputedStyle(t).display === 'inline' ? 'i' : t.offsetHeight < 200 && t.offsetWidth < w.innerWidth * 0.7 ? '' : 'w');
    P.h = setTimeout(function () {
      if (down !== P || P.c || !P.o) return;
      again0(P, 280);
      P.h = setTimeout(function () { if (down === P && !P.c && P.o) P.o.style.animationPlayState = 'paused'; }, 280);
    }, WAIT);
  }, cap);
  function again0(P, ms) {
    var o = P.o;
    o.style.setProperty('--d', ms + 'ms');
    o.style.animation = 'none';
    void o.offsetWidth;
    o.style.animation = '';
    P.at = now() + ms;
    P.late = ms > 0;
  }
  function soft(t) { all(function (P) { if (P.b && P.el !== t && P.n > 0 && P.n === P.pn) clear(P); }); }
  d.addEventListener('keydown', function () { soft(); }, cap);
  function up(e) {
    var P = down;
    if (!P) return;
    clearTimeout(P.h);
    setTimeout(function () { P.el.removeAttribute('data-le-down'); }, e.type === 'pointerup' ? 120 : 0);
    if (P.o) P.o.style.animationPlayState = '';
    setTimeout(function () { if (!P.c && !P.b && !P.tk && !P.dead) clear(P); if (down === P) down = null; }, 0);
  }
  w.addEventListener('pointerup', up, cap);
  w.addEventListener('pointercancel', up, cap);
  /* What belongs to a press (docs/FEEDBACK.md): the click's own task, the 400 ms after it, and what a piece of its work hands
     over to when it ends. Not work begun at idle, nor anything after the panel it opened is there. */
  var idling = 0, ric = w.requestIdleCallback;
  if (ric) w.requestIdleCallback = function (f, o) { return ric.call(w, function (t) { idling = 1; try { f(t); } finally { idling = 0; } }, o); };
  function panel() { var s = (w.LEStudio && w.LEStudio.S) || (w.PS && w.PS.S); return (s && s.panel) + '/' + d.getElementsByClassName('pk-page').length; }
  function slack(P, ms) { P.hold = (P.hold || 0) + 1; setTimeout(function () { P.hold--; P.till = Math.max(P.till || 0, now() + ms); P.pl = P.pl === 0 ? panel() : P.pl; }, 0); }
  function open(P) {
    P.c = 1;
    P.pl = 0;
    P.p0 = panel();
    slack(P, 400);
    P.pick = 0;
    cur = last = P;
    watch(P);
    setTimeout(function () { if (cur === P && !P.n) cur = live.filter(function (x) { return x.n > 0; }).pop() || null; }, 0);
    setTimeout(function () { if (!P.n && !P.b && !P.tk && !P.dead) clear(P); }, 50);
  }
  w.addEventListener('click', function (e) {
    if (!e.isTrusted) return;
    var t = tap(e.target), P = t && find(t);
    if (!t) return;
    if (P && P.b && P.n > 0 && now() - P.b < 1e4 && (P.g || (P.once && now() - P.t0 >= WAIT))) { stats.eaten++; e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!P) { P = press(t); show(P, WAIT); }
    open(P);
  }, true);
  function going(P) {
    if (!P || P.dead || P.go) return;
    P.go = 1;
    /* a slim line along the top edge until the next page paints */
    (P.top = d.body.appendChild(d.createElement('div'))).className = 'le-fb-top';
    P.stop = function () { w.stop(); };
    add(P, new Promise(function (res) { P.end = res; setTimeout(res, 12000); }), 'go');
  }
  w.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || !cur || cur.el !== tap(e.target) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== '_self') || a.hasAttribute('download') || !/^https?:$/.test(a.protocol)) return;
    if (a.origin === location.origin && a.pathname === location.pathname && a.search === location.search) return;
    going(cur);
  });
  if (w.navigation && w.navigation.addEventListener) w.navigation.addEventListener('navigate', function (e) {
    if (e.hashChange || e.downloadRequest != null || (e.destination && e.destination.sameDocument) || e.navigationType === 'reload') return;
    going(cur || (last && !last.dead ? last : null));
  });
  w.addEventListener('pageshow', function (e) { if (e.persisted) all(clear); });
  d.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || t.type !== 'file' || !t.files || !t.files.length) return;
    var el = last && last.el.isConnected && now() - last.t0 < 6e5 ? last.el : tap(t.parentElement) || t;
    var P = press(el), sc = w.LEStudio && w.LEStudio.scene;
    P.t0 = now(); P.mf = t.files[1]; P.rf = 1;
    if (sc && sc._doc && layers < 0) layers = sc._doc.layers.length;
    show(P, WAIT);
    open(P);
  }, true);
  d.addEventListener('drop', function (e) {
    var t = e.target && e.target.closest && (e.target.closest('.dropzone,.tl-drop,[data-fb]') || tap(e.target) || (e.target.parentElement && e.target.parentElement !== d.body ? e.target : null));
    if (!t || !e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    var P = press(t);
    P.t0 = now(); P.rf = 1;
    show(P, WAIT);
    open(P);
  }, true);
  var moved = 0, till = 0;
  function again(e) { if (!moved && live.length) moved = w.requestAnimationFrame(function () { moved = 0; all(function (P) { if (P.o) place(P); }); if (e && noteFor && noteFor !== 1) words(null); if (now() < till) again(); }); }
  w.addEventListener('scroll', again, cap);
  w.addEventListener('resize', again, cap);
  /* a sheet or panel on the move: the overlay keeps to its control every frame until it rests */
  function keep() { till = now() + 600; again(); }
  w.addEventListener('pointermove', keep, cap);
  d.addEventListener('transitionrun', keep, cap);
  /* A slider whose preview cannot keep up (a frame over 150 ms after a move): a bar on the preview, nothing otherwise. */
  var lag = null, lagT = 0;
  function lagEnd() { lagT = 0; if (lag && lag.o) lag.o.remove(); lag = null; }
  d.addEventListener('input', function (e) {
    if (!e.target || e.target.type !== 'range') return;
    var t0 = now();
    w.requestAnimationFrame(function () {
      if (now() - t0 < WAIT) return;
      clearTimeout(lagT);
      lagT = setTimeout(lagEnd, 500);
      if (lag) return;
      var best = null, a = 1e4;
      [].forEach.call(d.querySelectorAll('canvas'), function (c) { var r = c.getBoundingClientRect(), s = r.width * r.height; if (s > a && r.bottom > 0 && r.top < w.innerHeight) { a = s; best = c; } });
      if (best) show(lag = { el: best }, 0, 'is-lag');
    });
  }, cap);
  /* A change (a field, a switch, a slider let go) that starts work: the preview it feeds keeps its old picture, dimmed
     under a sweep, until the new one is ready. Work that starts within 400 ms of the change counts (previews debounce). */
  var chg = null;
  function who() {
    if (idling) return null;
    if (cur && !cur.dead) return cur.hold || (now() < cur.till && cur.pl === panel()) ? cur : null;
    return chg && !chg.dead && now() - chg.t0 < 400 ? chg : null;
  }
  function preview(t) {
    var root = t.closest('dialog[open],.sx-pop,[data-fb-root],main') || d, best = root.querySelector('[data-fb="preview"]'), a = 1e4;
    if (!best) [].forEach.call((root.querySelector('canvas,img[src^="blob:"],img[src^="data:"]') ? root : d).querySelectorAll('canvas,img[src^="blob:"],img[src^="data:"]'), function (c) {
      var r = c.getBoundingClientRect(), z = r.width * r.height;
      if (z > a && r.bottom > 0 && r.top < w.innerHeight) { a = z; best = c; }
    });
    return best;
  }
  function changed(e) {
    var t = e.target;
    if (!t || !t.closest || t.type === 'file' || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.closest('[data-fb="off"]')) return;
    if (chg && !chg.dead && now() - chg.t0 < 400) { chg.t0 = now(); return; }
    var el = preview(t);
    if (!el || find(el)) return;
    chg = press(el);
    chg.cls = 'is-stale';
    chg.soft = 1;
    setTimeout(function wait() { var P = chg; if (P && !P.dead && !P.n && !P.b) { if (now() - P.t0 < 450) setTimeout(wait, 200); else clear(P); } }, 450);
  }
  d.addEventListener('change', changed, cap);
  d.addEventListener('input', changed, cap);
  function hook(o, name, kind, done) {
    var f = o && o[name];
    if (typeof f !== 'function' || f.__fb) return;
    var g = o[name] = function () {
      var r, P, a = arguments[1];
      if (this && this.leLow) return f.apply(this, arguments);
      if (a && a.priority === 'low') return f.apply(this, arguments).then(function (x) { x.leLow = 1; return x; });   /* a background fetch */
      r = f.apply(this, arguments); P = (done && cur && !cur.dead ? cur : who()) || (done && last && last.el.isConnected && now() - last.t0 < 2e4 ? last : null);
      if (P) {
        if (done && r && r.then) r.then(function () { ok(P.el, done === 1 ? '' : done); }, function () {});
        else if (done) ok(P.el, done === 1 ? '' : done);
        else add(P, r, kind);
      }
      return r;
    };
    g.__fb = 1;
  }
  function until(node, kind) {
    var P = who();
    if (P) add(P, new Promise(function (res) { node.addEventListener('load', res, { once: true }); node.addEventListener('error', res, { once: true }); node.addEventListener('loadend', res, { once: true }); }), kind);
  }
  hook(w, 'fetch', 'net');
  hook(w, 'createImageBitmap', 'file');
  if (w.Response) ['json', 'text', 'blob', 'arrayBuffer'].forEach(function (n) { hook(w.Response.prototype, n, 'net'); });
  if (w.Blob) ['arrayBuffer', 'text'].forEach(function (n) { hook(w.Blob.prototype, n, 'file'); });
  if (w.OffscreenCanvas) hook(w.OffscreenCanvas.prototype, 'convertToBlob', 'save');
  if (w.HTMLImageElement) hook(w.HTMLImageElement.prototype, 'decode', 'file');
  if (w.FileReader) ['readAsDataURL', 'readAsArrayBuffer', 'readAsText'].forEach(function (n) {
    var f = w.FileReader.prototype[n];
    w.FileReader.prototype[n] = function () { until(this, 'file'); return f.apply(this, arguments); };
  });
  if (w.HTMLCanvasElement) (function (proto, f) {
    proto.toBlob = function (cb) {
      var a = arguments, res;
      var P = who();
      if (P && typeof cb === 'function') {
        add(P, new Promise(function (r) { res = r; }), 'save');
        a = [].slice.call(a);
        a[0] = function (b) { res(); cb(b); };
      }
      return f.apply(this, a);
    };
  })(w.HTMLCanvasElement.prototype, w.HTMLCanvasElement.prototype.toBlob);
  (function (proto, ds) {
    if (!ds || !ds.set || !ds.configurable) return;
    Object.defineProperty(proto, 'src', { configurable: true, enumerable: ds.enumerable, get: ds.get, set: function (v) {
      if (who() && typeof v === 'string' && /^(blob|data):/.test(v) && !this.isConnected) until(this, 'file');
      ds.set.call(this, v);
    } });
  })(w.HTMLImageElement && w.HTMLImageElement.prototype, w.HTMLImageElement && Object.getOwnPropertyDescriptor(w.HTMLImageElement.prototype, 'src'));
  if (w.MutationObserver) [d.head, d.body].forEach(function (n) { new MutationObserver(function (recs) {
    if (!who()) return;
    recs.forEach(function (r) {
      [].forEach.call(r.addedNodes, function (n) {
        if (/le-orb/.test(n.src || n.href)) return;   /* our own */
        if ((n.tagName === 'SCRIPT' && n.src && n.parentNode === d.head) || (n.tagName === 'LINK' && n.rel === 'stylesheet' && !n.hasAttribute('data-le-css'))) until(n, 'code');
      });
    });
  }).observe(n, { childList: true }); });
  var mods = {};
  w.addEventListener('le-load', function (e) {
    var x = e.detail || {}, P = who();
    if (x.ahead) return;
    if (x.state === 'loading' && P) {
      var m = LE.modules && LE.modules.list && LE.modules.list().filter(function (y) { return y.id === x.id; })[0];
      if (m && !P.lx) {
        /* name the tool that was asked for, not the parts it needs first */
        (P.ml = P.ml || []).push(m);
        var top = P.ml.filter(function (a) { return a.label && !P.ml.some(function (b) { return b.deps.indexOf(a.id) >= 0; }); })[0];
        if (top) P.label = 'Downloading ' + top.label;
      }
      add(P, new Promise(function (res) { (mods[x.id] = mods[x.id] || []).push(res); }), 'tool');
    } else if (x.state !== 'loading' && mods[x.id]) { mods[x.id].forEach(function (f) { f(); }); mods[x.id] = null; }
  });
  function wire() {
    var IT = w.IT;
    if (IT) { hook(IT, 'download', '', 1); hook(IT, 'celebrate', '', 1); hook(IT, 'copy', '', 'Copied'); hook(IT, 'loadImage', 'file'); hook(IT, 'loadPixels', 'file'); hook(IT, 'canvasToBlob', 'save'); }
    if (navigator.clipboard) hook(navigator.clipboard, 'writeText', '', 'Copied');
    if (LE.exportImage) hook(LE, 'exportImage', 'save');
    photos(LE.Scene && LE.Scene.prototype);
  }
  /* Filters, looks and adjustments on a photo in a design: the scene keeps the last picture until the new one is made; a
     change the person made that takes longer lies under the sweep, over that photo. A photo that took long last time lets
     a frame out first. */
  function photos(proto) {
    var f = proto && proto._processImage;
    if (!f || f.__fb) return;
    proto._processImage = function (layer, max, preview) {
      var s = this, a = arguments, c = preview && layer && !layer._fxRaw && s._imageCache && s._imageCache[layer.id], r = null;
      if (c && c.canvas && !s.__fbOn && now() - acted < 1500) try { r = s.screenRect(layer.id); } catch (e) {}
      if (!r || r.width < 40 || r.height < 40 || !s.el || !s.el.isConnected) return f.apply(s, a);
      var go = function () { var t = now(), p = Promise.resolve(f.apply(s, a)), end = function () { s.__fbMs = now() - t; }; p.then(end, end); return p; };
      var n = d.createElement('div'), out = (s.__fbMs || 0) < WAIT ? go() : frame().then(go);
      n.style.pointerEvents = 'none';
      n.className = 'le-fb-at';
      s.pin(n, layer.id);
      s.__fbOn = 1;
      var off = function () { s.__fbOn = 0; n.remove(); LE.fb.clear(n); };
      LE.fb.stale(n, out);
      out.then(off, off);
      return out;
    };
    proto._processImage.__fb = 1;
  }
  wire();
  w.addEventListener('load', wire);
  var SP = w.LEStudioPanels;
  if (SP) ((SP._hooks = SP._hooks || {}).history = SP._hooks.history || []).push(function (c) {
    var sc = c && c.scene, n = sc && sc._doc && sc._doc.layers ? sc._doc.layers.length : -1, was = layers;
    layers = n;
    /* the change it made is on the page */
    if (n === was && last && last.b && last.c && !last.x && !last.go && !last.tk && !last.mf) clear(last);
    if (was < 0 || n !== was + 1 || !last || (now() - last.t0 > 4000 && (last.dead || !last.b))) return;
    /* the card that waited: its result is here */
    if (last.b) { if (!last.mf) last.n = 0; if (last.el.isConnected && !last.an) ok(last.el); else clear(last); }
    setTimeout(function () { try { var id = sc.selection()[0], r = id && sc.screenRect(id); if (r && r.width > 4) LE.fb.ring(r); } catch (e) {} }, 60);
  });
  function ok(el, msg) {
    var P = el && (find(el) || (el.isConnected ? press(el) : null));
    if (!P) return;
    P.ok = msg || P.ok || 1;
    if (P.n <= 0) tick(P);
  }
  function busy(el, p, o) {
    o = o || {};
    if (!el || !el.isConnected) return p;
    var P = press(el);
    if (o.label) P.label = P.lx = o.label;
    if (o.stop) P.stop = o.stop;
    if (o.message) P.msg = o.message;
    if (o.retry) P.retry = o.retry;
    if (o.cls) P.cls = o.cls;
    if (o.now) P.t0 = now() - WAIT;
    if (o.once !== false) P.once = 1;
    if (o.keep) P.keep = 1;
    if (o.think) P.th = 1;
    return add(P, p, o.kind, 1);
  }
  function frame() { return new Promise(function (res) { w.requestAnimationFrame(function () { setTimeout(res, 0); }); setTimeout(res, 120); }); }
  function stale(el, p) {
    if (!el || !el.isConnected || !p || !p.then) return p;
    busy(el, p.then(function () {}, function () {}), { cls: sliding ? 'is-lag' : 'is-stale', keep: true, once: false });
    var P = find(el);
    if (P) P.quick = 1;
    return p;
  }
  var works = w.WeakMap && new WeakMap(), costs = w.WeakMap && new WeakMap(), later = w.WeakMap && new WeakMap();
  function work(el, on) {
    if (!works || !el) return;
    var end = works.get(el);
    if (on && !end) stale(el, new Promise(function (res) { works.set(el, res); }));
    else if (!on && end) { works.delete(el); end(); }
  }
  LE.fb = {
    busy: busy,
    /* A promise the dispatcher found, not one a feature vouched for: it is followed, never guarded, and a rejection is not shown. */
    track: function (p, el) { var P = el && el.isConnected ? find(el) || (cur && cur.el === el ? cur : press(el)) : cur; return add(P, p, '', 0, 1); },
    run: function (el, fn, o) {
      o = o || {};
      o.now = 1;
      return busy(el, new Promise(function (res, rej) {
        var go = function () { if (go) { var f = fn; go = fn = null; try { res(f()); } catch (e) { rej(e); } } };
        w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { if (go) go(); }); });
        setTimeout(function () { if (go) go(); }, 120);
      }), o);
    },
    progress: function (el, v, text) {
      var P = el ? find(el) : last;
      if (!P || !P.o || P.dead) return;
      P.life = now();
      if (v != null) { P.o.classList.add('is-p'); P.o.style.setProperty('--p', Math.max(0, Math.min(1, v))); } else P.o.classList.remove('is-p');
      if (text) P.pt = text;
      P.pv = v;
      if (P.w && noteFor === P) { note.querySelector('span').textContent = label(P); spot(P, /is-pill/.test(note.className) && stage(P)); }
      if (v != null && P.tn !== 0 && !/is-card/.test(P.o.className)) {
        if (!P.tn) {
          var tw = d.createTreeWalker(P.el, 4), t, n = 0;
          while ((t = tw.nextNode())) if (t.nodeValue.trim()) { P.tn = t; n++; }
          if (n !== 1) { P.tn = 0; return; }
          P.tv = P.tx = P.tn.nodeValue; P.mw = P.el.style.minWidth;
          P.el.style.minWidth = P.el.getBoundingClientRect().width + 'px';
        }
        if (P.tn.nodeValue !== P.tx) P.tn = 0;
        else {
          P.tn.nodeValue = P.tx = Math.round(v * 100) + '%';
          if (/is-mid/.test(P.o.className)) { t = d.createRange(); t.selectNode(P.tn); P.o.classList.remove('is-mid'); P.o.style.setProperty('--x', Math.max(13, t.getBoundingClientRect().left - P.el.getBoundingClientRect().left - 14) + 'px'); }
        }
      }
    },
    label: function (t) { var P = cur || (last && !last.dead && now() - last.t0 < 3000 ? last : null); if (P) P.label = P.lx = t; return !!P; },
    think: think,
    kit: kit,
    wave: function (t, o) {
      var h, q = [], me = {};
      ['setProgress', 'setText', 'done', 'stop', 'place'].forEach(function (k) { me[k] = function (v) { if (h) h[k](v); else q.push([k, v]); }; });
      kit(function () { h = LE.wave(t, o); q.forEach(function (a) { h[a[0]](a[1]); }); });
      return me;
    },
    own: own,
    foot: foot,
    ok: ok,
    fail: fail,
    stale: stale,
    work: work,
    /* A preview drawn on the page's own thread: at once while that is quick (no delay is added), and once it has taken over
       150 ms, after a frame that shows the old picture under the sweep. Calls that arrive in that frame become one. */
    redraw: function (el, fn) {
      var run = function (f) { var t = now(); try { return f(); } finally { if (costs) costs.set(el, now() - t); work(el, false); } };
      if (!costs || !el || !el.isConnected || !(costs.get(el) >= WAIT)) return run(fn);
      if (later.has(el)) { later.set(el, fn); return; }
      later.set(el, fn);
      work(el, true);
      frame().then(function () { var f = later.get(el); later.delete(el); run(f); });
    },
    ring: function (r) {
      var o = d.createElement('div');
      o.className = 'le-fb is-new';
      o.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:6px;--d:0ms';
      put(o, d.body);
      setTimeout(function () { o.remove(); }, TICK);
    },
    pop: function (el) {
      if (!el || !el.isConnected) return;
      var P = { el: el };
      if (show(P, 0, 'is-new')) setTimeout(function () { if (P.o) P.o.remove(); }, TICK);
      if (!mq.matches && el.animate) try { el.animate({ scale: ['0.96', '1'], opacity: ['0.6', '1'] }, { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }); } catch (e) {}
    },
    clear: function (el) { if (el) { var P = find(el); if (P) clear(P); } else all(clear); },
    pending: function () { return live.filter(function (P) { return P.b; }).map(function (P) { return P.el; }); },
    stats: stats
  };
})(window);

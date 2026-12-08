/* JustEdit site footer behaviour (every page; loaded with defer). The footer's pictures load only when it comes near;
   Aqua's link cards line up a pre-blurred copy of the sky instead of a live blur; and the stage: one big pet in a ring of
   tool cards. Each pet is its own file (assets/js/pets/<id>.js) and loads only when first shown. Nothing runs off
   screen, and motion stops under prefers-reduced-motion or the homepage's "Pause motion". */
(function () {
  'use strict';
  var root = document.documentElement, foot = document.querySelector('.lh-mega');
  if (!foot) return;
  var IO = 'IntersectionObserver' in window;
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var still = mq.matches;
  try { if (localStorage.getItem('le-home-still') === '1') still = true; } catch (e) { /* storage blocked */ }
  if (still) root.classList.add('lh-still');
  var me = document.currentScript && document.currentScript.src;
  var BASE = me ? me.replace(/[^/]*$/, '') : 'assets/js/';

  /* Pictures: when the footer comes within about a screen. */
  (function () {
    function near() {
      [].forEach.call(foot.querySelectorAll('img[data-src]'), function (im) {
        var d = im.classList.contains('lh-deco') ? im : im.closest('.lh-deco');
        if (d && getComputedStyle(d).display !== 'none') { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); }
      });
      [].forEach.call(foot.querySelectorAll('.lh-sky, .lh-scene'), function (el) { el.classList.add('is-near'); });
      foot.classList.add('is-near');
    }
    if (!IO) { near(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); near(); } }, { rootMargin: '800px 0px' });
    io.observe(foot);
  })();

  /* Aqua: the link cards show the sky's pre-blurred copy, lined up with the photo behind them. */
  (function () {
    if (root.getAttribute('data-skin') !== 'aqua') return;
    var sc = foot.querySelector('.lh-sky');
    if (!sc) return;
    var raf = 0;
    function run() {
      raf = 0;
      if (getComputedStyle(sc).display === 'none') return;
      var r = sc.getBoundingClientRect(), s = Math.max(r.width / 1280, r.height / 853), bw = 1280 * s, bh = 853 * s;
      var ox = r.left + (r.width - bw) / 2, oy = r.top + (r.height - bh) / 2;
      [].forEach.call(foot.querySelectorAll('.lh-lcard:not(.lh-promo)'), function (el) {
        var e = el.getBoundingClientRect();
        el.style.setProperty('--fw', bw.toFixed(1) + 'px'); el.style.setProperty('--fh', bh.toFixed(1) + 'px');
        el.style.setProperty('--fx', (ox - e.left - 1).toFixed(1) + 'px'); el.style.setProperty('--fy', (oy - e.top - 1).toFixed(1) + 'px');
      });
    }
    function soon() { if (!raf) raf = requestAnimationFrame(run); }
    soon();
    window.addEventListener('resize', soon);
    if ('ResizeObserver' in window) new ResizeObserver(soon).observe(foot);
  })();

  /* The wordmark in outline (the big footer words): the name drawn as its silhouette only. Variable-font letters are
     built from overlapping pieces and tight letters touch, so a plain stroke shows lines inside the letters. Here the
     stroke is drawn twice as wide and masked by the letters' own fill, so only its outer half shows: one clean edge
     around the whole word. "just" in the stroke colour, "edit" in the wordmark's warm colour (class lh-wm-ed).
     Returns [mask, text]; the caller appends both to its SVG. */
  var wmUid = 0;
  function wordmarkOutline(NS, word, attrs, box) {
    var split = word.toLowerCase().indexOf('edit'), id = 'lh-wm-m' + (++wmUid);
    function txt(a, cls) {
      var t = document.createElementNS(NS, 'text'), k;
      for (k in attrs) t.setAttribute(k, attrs[k]);
      for (k in a) t.setAttribute(k, a[k]);
      if (cls) t.setAttribute('class', cls);
      if (split > 0) {
        t.appendChild(document.createTextNode(word.slice(0, split)));
        var ts = document.createElementNS(NS, 'tspan'); ts.setAttribute('class', 'lh-wm-ed'); ts.textContent = word.slice(split); t.appendChild(ts);
      } else t.textContent = word;
      return t;
    }
    var mask = document.createElementNS(NS, 'mask'), r = document.createElementNS(NS, 'rect');
    mask.setAttribute('id', id); mask.setAttribute('maskUnits', 'userSpaceOnUse');
    ['x', 'y', 'width', 'height'].forEach(function (k, i) { mask.setAttribute(k, box[i]); r.setAttribute(k, box[i]); });
    r.setAttribute('fill', '#fff'); mask.appendChild(r);
    mask.appendChild(txt({ fill: '#000', stroke: 'none' }));
    return [mask, txt({ mask: 'url(#' + id + ')' })];
  }

  /* The big word behind the stage (skins without the scene): the outline above, once the wordmark face has loaded. It
     replaces the plain text, whose CSS stroke is the no-script look. */
  (function () {
    var el = foot.querySelector('.lh-stage-word');
    if (!el || !window.SVGElement) return;
    var NS = 'http://www.w3.org/2000/svg', FS = 200, word = el.textContent.trim(), font = '900 ' + FS + 'px "LE Wordmark"';
    function go() {
      if (el.querySelector('svg')) return;
      var c = document.createElement('canvas').getContext('2d');
      c.font = font;
      var asc = c.measureText('d').actualBoundingBoxAscent || FS * 0.74, pad = FS * 0.04;
      var w = c.measureText(word).width + pad * 2;
      var box = [-pad, -asc - pad, w, asc + pad * 2], f = function (n) { return n.toFixed(1); };
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', box.map(f).join(' ')); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
      svg.style.height = ((asc + pad * 2) / FS).toFixed(4) + 'em';
      var parts = wordmarkOutline(NS, word, { x: 0, y: 0, 'font-size': FS, 'class': 'lh-sw-t' }, box.map(f));
      var defs = document.createElementNS(NS, 'defs'); defs.appendChild(parts[0]); svg.appendChild(defs);
      parts[1].setAttribute('class', 'lh-sw-t lh-sw-line'); svg.appendChild(parts[1]);
      el.textContent = ''; el.appendChild(svg); el.classList.add('is-drawn');
    }
    if (document.fonts && document.fonts.load) document.fonts.load(font).then(go, go); else go();
  })();

  /* Phones: the four link cards become a row you swipe through, with tabs above them. The next card peeks in from the
     right edge so it is clear there is more to the side, and the tabs follow the swipe. On wider screens the tabs are
     hidden by CSS and the cards stay a grid; without script the cards stay a plain stack. */
  (function () {
    var row = foot.querySelector('.lh-lcards');
    if (!row) return;
    var cards = [].filter.call(row.children, function (c) { return c.classList.contains('lh-lcard'); });
    if (cards.length < 2) return;
    var bar = document.createElement('div'), tabs = [], cur = -1, raf = 0;
    var SHORT = { 'Photo tools': 'Photo', 'PDF tools': 'PDF', 'Make and learn': 'Learn' };
    bar.className = 'lh-ltabs';
    bar.setAttribute('aria-label', 'Footer sections');
    cards.forEach(function (c, i) {
      var h = c.querySelector('h3');
      if (!c.id) c.id = 'lh-lcard-' + i;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lh-ltab'; b.textContent = h ? SHORT[h.textContent] || h.textContent : 'Section ' + (i + 1);
      b.setAttribute('aria-controls', c.id);
      b.addEventListener('click', function () { show(i, true); });
      bar.appendChild(b); tabs.push(b);
    });
    var hint = document.createElement('span');
    hint.className = 'lh-lhint'; hint.setAttribute('aria-hidden', 'true'); hint.textContent = 'Swipe';
    bar.appendChild(hint);
    row.parentNode.insertBefore(bar, row);
    row.classList.add('has-tabs');
    function mark(i) {
      if (i === cur) return;
      cur = i;
      tabs.forEach(function (t, k) { t.classList.toggle('is-on', k === i); t.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      var t = tabs[i], bl = bar.scrollLeft, br = bl + bar.clientWidth;
      if (t.offsetLeft < bl || t.offsetLeft + t.offsetWidth > br) bar.scrollTo({ left: t.offsetLeft - 8, behavior: still ? 'auto' : 'smooth' });
    }
    function show(i, move) {
      mark(i);
      if (move) row.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: still ? 'auto' : 'smooth' });
    }
    /* the tab of the card nearest the row's left edge is the current one */
    function sync() {
      raf = 0;
      var x = row.scrollLeft, best = 0, d = Infinity;
      cards.forEach(function (c, i) { var dd = Math.abs(c.offsetLeft - cards[0].offsetLeft - x); if (dd < d) { d = dd; best = i; } });
      if (x > 8) row.classList.add('is-swiped');
      mark(best);
    }
    row.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    show(0, false);
  })();

  /* The footer stage: one big pet in a ring of tool tiles. Each pet is its own file (assets/js/pets/<id>.js, about
     10 KB) and loads only when it is first shown: the first when the stage comes near, the rest when the visitor
     switches. Eyes and head follow the pointer, it blinks, and it reacts to hover and press; nothing runs off screen. */
  (function () {
    var stage = document.querySelector('[data-lh-stage]');
    if (!stage || getComputedStyle(stage).display === 'none') return;
    var box = stage.querySelector('[data-lh-pet]'), nameEl = stage.querySelector('[data-lh-pet-name]');
    var IDS = ['cat', 'corgi', 'bunny', 'panda', 'fox', 'duck'];
    /* Same names as the studio's dock pets. */
    var NAMES = { cat: 'Miso the cat', corgi: 'Biscuit the corgi', bunny: 'Mochi the bunny', panda: 'Bao the panda', fox: 'Kit the fox', duck: 'Pip the duckling' };
    var FOOD = { cat: 'fish', corgi: 'bone', bunny: 'carrot', panda: 'bamboo', fox: 'berry', duck: 'seed' };
    var mid = stage.querySelector('.lh-stage-mid'), feedB = stage.querySelector('[data-lh-feed]'), playB = stage.querySelector('[data-lh-play]');
    var px0 = 0, busy = false, curId = 'cat';
    var defs = {}, waiting = null, cur = -1, on = false, eyes = [], head = null, px = null, py = null, raf = 0, blinkT = 0;
    window.LEFootPet = { define: function (id, d) { defs[id] = d; if (waiting === id) { waiting = null; show(id); } } };
    function load(i) {
      var id = IDS[i];
      if (defs[id]) { show(id); return; }
      waiting = id;
      var s = document.createElement('script'); s.src = BASE + 'pets/' + id + '.js'; s.async = true; document.body.appendChild(s);
    }
    function origin(el) { var o = (el.getAttribute('data-origin') || '').split(' '); if (o.length === 2) el.style.transformOrigin = o[0] + 'px ' + o[1] + 'px'; }
    function show(id) {
      var d = defs[id];
      box.classList.add('is-out');
      setTimeout(function () {
        box.innerHTML = d.svg;
        box.classList.remove('is-out', 'is-joy');
        [].forEach.call(box.querySelectorAll('[data-origin]'), origin);
        eyes = [].map.call(box.querySelectorAll('.fp-eye'), function (e) { return { el: e, p: e.querySelector('.fp-pupil'), r: +e.getAttribute('data-r') || 4 }; });
        head = box.querySelector('.fp-head');
        curId = id; var nm = NAMES[id] || d.name;
        nameEl.textContent = nm;
        box.setAttribute('aria-label', nm + ', the studio pet. It watches your pointer.');
        if (feedB) feedB.setAttribute('aria-label', 'Feed ' + nm.split(' ')[0]);
        if (playB) playB.setAttribute('aria-label', 'Play ball with ' + nm.split(' ')[0]);
        walkTo(0, true);
        if (d.tint) stage.style.setProperty('--pet-glow', d.tint);
        if (!still) { box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in'); setTimeout(function () { box.classList.remove('is-in'); }, 520); }
        measurePet(); wake();
      }, box.firstChild && !still ? 140 : 0);
    }
    function go(step) { cur = (cur + step + IDS.length) % IDS.length; load(cur); }
    /* Geometry is measured outside the animation loop (on show, resize, scroll and after a walk) and cached, so the loop
       only writes transforms. Coordinates are relative to the stage. */
    var G = { sx: 0, sy: 0, w: 0, h: 0, bx: 0, by: 0, eyes: [] }, loopT = 0, lastMove = 0, followT = 0;
    function measureStage() { var s = stage.getBoundingClientRect(); G.sx = s.left; G.sy = s.top; G.w = s.width; G.h = s.height; }
    function measurePet() {
      measureStage();
      var b = box.getBoundingClientRect();
      G.bx = b.left + b.width / 2 - G.sx - px0; G.by = b.top + b.height / 2 - G.sy; G.ph = b.height;
      G.eyes = eyes.map(function (e) { var r = e.el.getBoundingClientRect(); return { x: r.left + r.width / 2 - b.left - b.width / 2, y: r.top + r.height / 2 - b.top - b.height / 2 }; });
      critters.forEach(function (c) { c.x = c.el.offsetLeft + c.el.offsetWidth / 2; c.y = c.el.offsetTop + c.el.offsetHeight / 2; });
    }
    function wake() { if (!loopT && on && !still) loopT = requestAnimationFrame(tick); }
    /* One loop: the pet's eyes and head follow the pointer, and the bird and butterflies move away from it and drift back.
       It stops by itself once everything has settled and the pointer is still. */
    function tick(now) {
      loopT = 0;
      if (!on || still) return;
      var again = now - lastMove < 120;
      if (px !== null) {
        var mx = px - G.sx, my = py - G.sy, cx = G.bx + px0, cy = G.by;
        eyes.forEach(function (e, i) {
          var g = G.eyes[i];
          if (!e.p || !g) return;
          var dx = mx - (cx + g.x), dy = my - (cy + g.y), dist = Math.hypot(dx, dy) || 1, k = Math.min(1, dist / 260) / dist;
          e.p.style.transform = 'translate(' + (dx * k * e.r).toFixed(2) + 'px,' + (dy * k * e.r).toFixed(2) + 'px)';
        });
        if (head) {
          var hx = (mx - cx) / Math.max(600, G.w), hy = (my - cy) / Math.max(600, G.h);
          head.style.transform = 'rotate(' + Math.max(-7, Math.min(7, hx * 14)).toFixed(2) + 'deg) translate(' + (hx * 6).toFixed(1) + 'px,' + (hy * 4).toFixed(1) + 'px)';
        }
        critters.forEach(function (c) {
          var dx = c.x + c.cx - mx, dy = c.y + c.cy - my, d = Math.hypot(dx, dy) || 1, tx = 0, ty = 0;
          if (d < c.R && my > -40 && my < G.h + 40) { var push = (c.R - d) / c.R; tx = dx / d * push * c.reach; ty = dy / d * push * c.reach * 0.7 - push * c.lift; }
          c.tx = tx; c.ty = ty;
        });
      }
      critters.forEach(function (c) {
        c.cx += (c.tx - c.cx) * 0.07; c.cy += (c.ty - c.cy) * 0.07;
        if (Math.abs(c.tx - c.cx) > 0.3 || Math.abs(c.ty - c.cy) > 0.3) again = true;
        c.el.style.transform = 'translate3d(' + c.cx.toFixed(1) + 'px,' + c.cy.toFixed(1) + 'px,0)';
      });
      if (again) loopT = requestAnimationFrame(tick);
    }
    function move(e) {
      if (e.pointerType === 'touch') return; /* touch: no chasing (a finger is not a pointer to follow) */
      px = e.clientX; py = e.clientY; lastMove = performance.now(); wake();
      clearTimeout(followT); followT = setTimeout(follow, 260);
    }
    /* The pet walks slowly toward the spot under the pointer, within limits, once the pointer rests a moment; standing
       under it, it jumps up at it. */
    function follow() {
      if (still || busy || !on || px === null || !box.firstChild) return;
      var mx = px - G.sx, my = py - G.sy;
      if (my < -60 || my > G.h + 60) return;
      var t = Math.max(-range(), Math.min(range(), mx - G.w / 2));
      if (Math.abs(t - px0) > 48) walkTo(t, false, true); else reach();
    }
    /* The jump: one CSS animation (transform only) whose height comes from cached geometry, never a layout read. Only when
       the pointer is above the pet and roughly over it, and at most once every 1.4 s. */
    var jumpT = 0, lastJump = 0;
    function reach() {
      if (still || busy || !on || px === null || !G.ph) return;
      var mx = px - G.sx, my = py - G.sy, top = G.by - G.ph / 2, now = performance.now();
      if (now - lastJump < 1400 || Math.abs(mx - (G.bx + px0)) > G.ph * 0.45 || my > top + G.ph * 0.25 || my < -40) return;
      lastJump = now;
      box.style.setProperty('--jy', -Math.round(Math.max(18, Math.min(G.ph * 0.3, (top - my) * 0.6 + 24))) + 'px');
      box.classList.remove('is-jump', 'is-hop'); void box.offsetWidth; box.classList.add('is-jump');
      clearTimeout(jumpT); jumpT = setTimeout(function () { box.classList.remove('is-jump'); }, 720);
    }

    /* The scene: cut-out cartoon pieces (assets/img/footer/scene/), built when the stage first comes near. Back to front:
       clouds (drifting), the word justedit drawn as a type skeleton (a far landmark behind the hills), the hills,
       trees, the cottage and the fence standing in the field with bushes at their feet; then the pet; then, in the front
       layer, the meadow's grass and flowers (so they overlap the pet's paws), flowers and a mushroom, with the bird and
       the butterflies on top. Ground rule: every base sits below the meadow's solid
       grass line (87% of the stage height) or behind a bush, so nothing floats. Items: [file, left (% or a calc string),
       'b' bottom % or 't' top %, height in % of the stage height, extra class]; lh-sc-x pieces are left out on phones.
       Only the clouds, the bird and the butterflies move. */
    var SCENE = [
      { cls: 'lh-sc-sky', items: [['cloud-big', 6, 't', 9, 14, 'lh-sc-cloud'], ['cloud-long', 58, 't', 6, 7, 'lh-sc-cloud'], ['cloud-mid', 80, 't', 17, 10, 'lh-sc-cloud'], ['cloud-small', 33, 't', 21, 7, 'lh-sc-cloud lh-sc-x'], ['cloud-tiny', 46, 't', 3, 5, 'lh-sc-cloud lh-sc-x']] },
      { cls: 'lh-sc-wordl', word: 'justedit' },
      { cls: 'lh-sc-far', strip: 'hills' },
      { cls: 'lh-sc-mid', items: [
        ['tree-blossom', 1.5, 'b', 10, 38], ['bush', 8.5, 'b', 7.5, 11],
        ['tree-pine', 15, 'b', 10, 28, 'lh-sc-x'], ['tree-autumn', 23, 'b', 10, 21, 'lh-sc-x'], ['bush-flowers', 20.5, 'b', 7.5, 9, 'lh-sc-x'],
        ['fence', 31, 'b', 12, 9.5, 'lh-sc-x'],
        ['cottage', 69, 'b', 10, 25], ['bush', 66, 'b', 8, 9, 'lh-sc-x'],
        ['tree-green', 85.5, 'b', 10, 33], ['hedge', 82, 'b', 8, 6]] },
      { cls: 'lh-sc-near', front: 1, tile: 'meadow' },
      { cls: 'lh-sc-front', front: 1, items: [
        ['tulips', 1, 'b', 1, 13], ['daisies-white', 20, 'b', 3, 8, 'lh-sc-x'], ['grass-b', 34, 'b', 1, 6, 'lh-sc-x'],
        ['mushroom', 64, 'b', 4, 8, 'lh-sc-x'], ['grass-a', 64, 'b', 2, 5, 'lh-sc-x'],
        ['daisies-yellow', 85, 'b', 0, 12]] },
      { cls: 'lh-sc-air', front: 1, items: [['bird', 66, 't', 30, 7, 'lh-sc-bird lh-sc-critter lh-sc-day'], ['butterfly', 26, 't', 62, 5.5, 'lh-sc-fly lh-sc-critter lh-sc-day'], ['butterfly', 78, 't', 66, 4.5, 'lh-sc-fly lh-sc-critter lh-sc-flip lh-sc-x lh-sc-day'],
        /* the owl flaps in a looped GIF (the browser plays it; no script), still under reduced motion or Pause motion */
        [still ? 'owl' : 'owl.gif', 63.5, 't', 25, 10, 'lh-sc-owl lh-sc-critter lh-sc-night']],
        /* night: fireflies (CSS dots) in place of the butterflies: [left %, top %, extra class] */
        flies: [[14, 66], [24, 58, 'lh-sc-x'], [31, 72], [41, 63, 'lh-sc-x'], [60, 69], [72, 60, 'lh-sc-x'], [81, 71], [92, 64]] }
    ];
    /* Day and night pieces: the theme shows one set (CSS); hidden pieces are lazy images or idle spans, so they neither
       load nor animate. */
    var built = false, critters = [], words = [];
    /* The word as a type designer's construction drawing in the wordmark face: the letters as outlines only, over the metric
       lines (descender, baseline, x-height, ascender) with their names, every glyph's side bearings, the construction
       circles of the round letters and a faint grid in quarter x-heights. One SVG, measured once from the display face;
       it scales with the stage through CSS, so nothing is measured again. */
    function drawWord(wrap, word) {
      var NS = 'http://www.w3.org/2000/svg', FS = 200, fam = getComputedStyle(wrap).fontFamily, font = '900 ' + FS + 'px ' + fam;
      function go() {
        if (wrap.firstChild) return;
        var c = document.createElement('canvas').getContext('2d');
        c.font = font;
        var xh = c.measureText('u').actualBoundingBoxAscent || FS * 0.48, asc = c.measureText('d').actualBoundingBoxAscent || FS * 0.74;   /* letters the wordmark subset has */
        var dsc = c.measureText('j').actualBoundingBoxDescent || FS * 0.22, tw = c.measureText(word).width;
        var padX = FS * 0.7, base = FS * 0.34 + asc, W = tw + padX * 2, H = base + dsc + FS * 0.3, f = function (n) { return n.toFixed(1); };
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + f(W) + ' ' + f(H)); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
        function el(n, a, txt) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; svg.appendChild(e); return e; }
        var step = xh / 4, d = '', x, y;
        for (x = padX % step; x < W; x += step) d += 'M' + f(x) + ' 0V' + f(H);
        for (y = base % step; y < H; y += step) d += 'M0 ' + f(y) + 'H' + f(W);
        el('path', { d: d, 'class': 'lh-wd-grid' });
        [['ascender', base - asc], ['x-height', base - xh], ['baseline', base], ['descender', base + dsc]].forEach(function (m) {
          el('path', { d: 'M0 ' + f(m[1]) + 'H' + f(W), 'class': 'lh-wd-metric' + (m[0] === 'baseline' ? ' is-base' : '') });
          el('text', { x: f(padX * 0.18), y: f(m[1] - FS * 0.035), 'class': 'lh-wd-label' }, m[0]);
        });
        /* x-height and ascender measured at the right end, the way a spec sheet dimensions them */
        var rx = W - padX * 0.45;
        el('path', { d: 'M' + f(rx) + ' ' + f(base) + 'V' + f(base - xh) + 'M' + f(rx - 8) + ' ' + f(base) + 'H' + f(rx + 8) + 'M' + f(rx - 8) + ' ' + f(base - xh) + 'H' + f(rx + 8) +
          'M' + f(rx + 30) + ' ' + f(base) + 'V' + f(base - asc) + 'M' + f(rx + 22) + ' ' + f(base - asc) + 'H' + f(rx + 38), 'class': 'lh-wd-dim' });
        el('text', { x: f(rx - 14), y: f(base - xh / 2), 'class': 'lh-wd-label lh-wd-num' }, Math.round(xh / FS * 1000) + '');
        el('text', { x: f(rx + 44), y: f(base - asc / 2), 'class': 'lh-wd-label lh-wd-num lh-wd-start' }, Math.round(asc / FS * 1000) + '');
        var bear = el('path', { d: '', 'class': 'lh-wd-bear' });
        var fill = el('text', { x: f(padX), y: f(base), 'class': 'lh-wd-fill' }, word);
        fill.style.font = font;
        var ol = wordmarkOutline(NS, word, { x: f(padX), y: f(base) }, [0, 0, f(W), f(H)]), defs = document.createElementNS(NS, 'defs');
        defs.appendChild(ol[0]); svg.insertBefore(defs, svg.firstChild);
        ol[0].lastChild.style.font = font;
        var glyphs = ol[1]; glyphs.setAttribute('class', 'lh-wd-glyphs'); glyphs.style.font = font; svg.appendChild(glyphs);
        wrap.appendChild(svg);
        wrap.style.setProperty('--w-ar', (H / W).toFixed(4)); wrap.style.setProperty('--w-b', (base / H).toFixed(4));
        var m = '', i, e, last = null;
        try {
          for (i = 0; i < word.length; i++) {
            e = glyphs.getExtentOfChar(i); last = e;
            m += 'M' + f(e.x) + ' ' + f(base - asc - FS * 0.08) + 'V' + f(base + dsc + FS * 0.08);
            if (/[oed]/.test(word[i])) { var ci = document.createElementNS(NS, 'circle'); ci.setAttribute('cx', f(e.x + e.width * (word[i] === 'd' ? 0.42 : 0.5)));   /* the round letters' bowls; d's sits left of its stem */
               ci.setAttribute('cy', f(base - xh / 2)); ci.setAttribute('r', f(xh / 2)); ci.setAttribute('class', 'lh-wd-bowl'); svg.insertBefore(ci, glyphs); }
          }
          if (last) m += 'M' + f(last.x + last.width) + ' ' + f(base - asc - FS * 0.08) + 'V' + f(base + dsc + FS * 0.08);
        } catch (er) { /* not rendered (another theme): no bearings */ }
        bear.setAttribute('d', m);
      }
      if (document.fonts && document.fonts.load) document.fonts.load(font).then(go, go); else go();
    }
    function buildScene() {
      if (built || !IO) return;
      built = true;
      var dir = BASE.replace(/js\/$/, 'img/footer/scene/'), back = document.createElement('div'), front = document.createElement('div');
      back.className = 'lh-land'; front.className = 'lh-land lh-land-front';
      back.setAttribute('aria-hidden', 'true'); front.setAttribute('aria-hidden', 'true');
      function img(l, f, cls) { var im = document.createElement('img'); im.src = dir + f + (/\./.test(f) ? '' : '.webp'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false; if (cls) im.className = cls; l.appendChild(im); return im; }
      SCENE.forEach(function (g) {
        var l = document.createElement('div'); l.className = 'lh-sc-l ' + g.cls;
        if (g.word) { var w = document.createElement('div'); w.className = 'lh-sc-word'; l.appendChild(w); words.push([w, g.word]); }
        if (g.strip) img(l, g.strip, 'lh-sc-strip lh-sc-' + g.strip);
        if (g.tile) { var t = document.createElement('div'); t.className = 'lh-sc-tile lh-sc-' + g.tile; t.style.backgroundImage = 'url("' + dir + g.tile + '.webp")'; l.appendChild(t); }
        (g.items || []).forEach(function (it) {
          var im = img(l, it[0], it[5]);
          im.style.left = typeof it[1] === 'number' ? it[1] + '%' : it[1];
          im.style[it[2] === 't' ? 'top' : 'bottom'] = it[3] + '%';
          im.style.setProperty('--h', it[4]);
          if (/lh-sc-cloud/.test(it[5])) {
            var dur = 150 + it[4] * 6;
            im.style.setProperty('--xs', it[1] + 'cqw'); im.style.setProperty('--dur', dur + 's');
            im.style.setProperty('--del', (-(it[1] + 30) / 140 * dur).toFixed(1) + 's');
          }
          if (/lh-sc-critter/.test(it[5])) {
            var bird = /bird|owl/.test(it[0]);
            critters.push({ el: im, x: 0, y: 0, cx: 0, cy: 0, tx: 0, ty: 0, R: bird ? 190 : 150, reach: bird ? 110 : 70, lift: bird ? 50 : 30, flip: /lh-sc-flip/.test(it[5]) });
            im.addEventListener('load', measurePet);
          }
        });
        (g.flies || []).forEach(function (f, i) {
          var s = document.createElement('span');
          s.className = 'lh-sc-firefly lh-sc-critter lh-sc-night' + (f[2] ? ' ' + f[2] : '');
          s.style.left = f[0] + '%'; s.style.top = f[1] + '%';
          s.style.setProperty('--gd', (2.2 + (i * 0.37) % 1.4).toFixed(2) + 's'); s.style.setProperty('--gl', (-(i * 0.83) % 3).toFixed(2) + 's');
          s.style.setProperty('--wd', (6 + (i * 1.3) % 4).toFixed(1) + 's');
          l.appendChild(s);
          critters.push({ el: s, x: 0, y: 0, cx: 0, cy: 0, tx: 0, ty: 0, R: 110, reach: 46, lift: 20 });
        });
        (g.front ? front : back).appendChild(l);
      });
      stage.insertBefore(back, stage.firstChild); stage.appendChild(front);
      stage.classList.add('has-scene');
      words.forEach(function (w) { drawWord(w[0], w[1]); });
      /* Day to night swaps the flyers: measure the ones now shown (positions are cached, never read in the loop). */
      if ('MutationObserver' in window) new MutationObserver(function () { setTimeout(measurePet, 60); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    }
    function blink() {
      clearTimeout(blinkT);
      if (!on || still) return;
      box.classList.remove('is-blink'); void box.offsetWidth; box.classList.add('is-blink');
      blinkT = setTimeout(blink, 2600 + Math.random() * 3200);
    }
    function hearts() {
      if (still) return;
      for (var i = 0; i < 3; i++) (function (i) {
        var h = document.createElement('span'); h.className = 'lh-pet-heart'; h.style.setProperty('--hx', (i - 1) * 34 + 'px'); h.style.animationDelay = i * 90 + 'ms';
        h.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3.1 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 3 1.5-1.9 3.1-3 5.2-3 3.7 0 5.9 3.8 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
        box.parentNode.appendChild(h); setTimeout(function () { h.remove(); }, 1300);
      })(i);
    }
    function poke() {
      box.classList.add('is-joy'); hearts();
      if (!still) { box.classList.remove('is-hop'); void box.offsetWidth; box.classList.add('is-hop'); }
      setTimeout(function () { box.classList.remove('is-joy', 'is-hop'); }, 900);
    }
    box.addEventListener('pointerenter', function () { box.classList.add('is-joy'); });
    box.addEventListener('pointerleave', function () { box.classList.remove('is-joy'); });
    box.addEventListener('click', poke);
    stage.querySelector('[data-lh-pet-prev]').addEventListener('click', function () { go(-1); });
    stage.querySelector('[data-lh-pet-next]').addEventListener('click', function () { go(1); });

    /* Moving about: the pet walks toward the pointer's side, to food and after the ball. */
    function range() { return Math.max(0, Math.min(220, (stage.clientWidth - mid.clientWidth) / 2 - 110)); }
    var walkT = 0;
    function walkTo(x, now, slow) {
      x = Math.max(-range(), Math.min(range(), x));
      var dist = Math.abs(x - px0); px0 = x;
      if (now || still) { mid.style.transition = 'none'; mid.style.translate = x + 'px 0'; void mid.offsetWidth; mid.style.transition = ''; return 0; }
      var ms = slow ? Math.max(900, Math.min(3200, dist * 13)) : Math.max(500, Math.min(1800, dist * 9));
      mid.style.transitionDuration = ms + 'ms';
      mid.style.translate = x + 'px 0';
      box.classList.add('is-walk');
      clearTimeout(walkT);
      walkT = setTimeout(function () { box.classList.remove('is-walk'); measurePet(); if (slow) reach(); }, ms);
      return ms;
    }
    var FOOD_SVG = {
      fish: '<svg viewBox="0 0 48 28"><path d="M6 14c8-11 24-11 32 0-8 11-24 11-32 0z" fill="#7FB6E8"/><path d="M38 14l8-8v16z" fill="#5C97D0"/><circle cx="14" cy="12" r="2" fill="#1E2A55"/></svg>',
      bone: '<svg viewBox="0 0 48 24"><path d="M10 8a5 5 0 1 1 4-4h20a5 5 0 1 1 4 4 5 5 0 1 1-4 8H14a5 5 0 1 1-4-8z" fill="#F3E6CC" stroke="#D9C49C" stroke-width="2"/></svg>',
      carrot: '<svg viewBox="0 0 48 28"><path d="M8 14l30-9-6 18z" fill="#F08A2C"/><path d="M38 5l7-3M37 8l9 1M36 3l3-3" stroke="#4CAF50" stroke-width="3" stroke-linecap="round"/></svg>',
      bamboo: '<svg viewBox="0 0 48 24"><rect x="2" y="8" width="44" height="8" rx="4" fill="#7CC36A"/><path d="M16 8v8M32 8v8" stroke="#4E9A41" stroke-width="2.5"/><path d="M30 8c2-6 8-7 12-6-3 3-6 5-12 6z" fill="#5FB35A"/></svg>',
      berry: '<svg viewBox="0 0 40 32"><circle cx="13" cy="20" r="9" fill="#E2365B"/><circle cx="26" cy="20" r="9" fill="#C7244A"/><circle cx="10" cy="17" r="2.2" fill="#fff" opacity=".6"/><path d="M19 11c0-5 4-8 8-9" stroke="#3E8E41" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
      seed: '<svg viewBox="0 0 44 22"><ellipse cx="22" cy="16" rx="20" ry="6" fill="#C9A06A"/><g fill="#F1D59A"><ellipse cx="13" cy="12" rx="4" ry="2.4"/><ellipse cx="22" cy="10" rx="4" ry="2.4"/><ellipse cx="31" cy="12" rx="4" ry="2.4"/><ellipse cx="18" cy="14" rx="4" ry="2.4"/><ellipse cx="27" cy="14" rx="4" ry="2.4"/></g></svg>'
    };
    function feed() {
      if (busy || !box.firstChild) return;
      busy = true;
      var rg = range(), x = rg < 60 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * (rg - 40));
      var f = document.createElement('span'); f.className = 'lh-food'; f.innerHTML = FOOD_SVG[FOOD[curId]] || FOOD_SVG.bone;
      f.style.setProperty('--fx', x + 'px'); stage.appendChild(f);
      setTimeout(function () {
        var ms = walkTo(x);
        setTimeout(function () {
          box.classList.add('is-eat', 'is-joy');
          f.classList.add('is-eaten');
          setTimeout(function () {
            f.remove(); box.classList.remove('is-eat'); hearts();
            setTimeout(function () { box.classList.remove('is-joy'); busy = false; }, 700);
          }, still ? 300 : 1500);
        }, ms + 120);
      }, still ? 0 : 520);
    }
    function play() {
      if (busy || !box.firstChild) return;
      busy = true;
      var from = px0 > 0 ? -1 : 1, end = -from * range();
      var b = document.createElement('span'); b.className = 'lh-ball';
      b.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#FF5C8A"/><path d="M3 8c6 2 12 2 18 0M3 16c6-2 12-2 18 0" stroke="#fff" stroke-width="2" fill="none"/></svg>';
      b.style.setProperty('--bx0', (from * (range() + 80)) + 'px'); b.style.setProperty('--bx1', end + 'px');
      stage.appendChild(b);
      void b.offsetWidth; b.classList.add('is-rolling');
      setTimeout(function () {
        var ms = walkTo(end);
        setTimeout(function () {
          box.classList.add('is-joy');
          if (!still) { box.classList.remove('is-hop'); void box.offsetWidth; box.classList.add('is-hop'); }
          b.classList.add('is-caught'); hearts();
          setTimeout(function () { b.remove(); box.classList.remove('is-joy', 'is-hop'); busy = false; }, 900);
        }, ms + 60);
      }, still ? 0 : 380);
    }
    if (feedB) feedB.addEventListener('click', feed);
    if (playB) playB.addEventListener('click', play);
    function setOn(v) {
      if (v === on) return;
      on = v; stage.classList.toggle('is-on', v);
      if (v) { buildScene(); measurePet(); if (!still) { document.addEventListener('pointermove', move, { passive: true }); addEventListener('scroll', measureStage, { passive: true }); addEventListener('resize', measurePet); } blink(); if (cur < 0) go(1); }
      else { document.removeEventListener('pointermove', move); removeEventListener('scroll', measureStage); removeEventListener('resize', measurePet); cancelAnimationFrame(loopT); loopT = 0; clearTimeout(blinkT); clearTimeout(followT); }
    }
    if (!IO) { setOn(true); return; }
    new IntersectionObserver(function (es) { setOn(es[0].isIntersecting && !document.hidden); }, { rootMargin: '200px 0px' }).observe(stage);
  })();

  /* Languages (docs/I18N.md): the footer's language picker. The runtime loads when the footer comes near (or at once when a
     language is saved), so a page that is never scrolled that far does not fetch it. Pages built before the footer carried
     its data-i18n marks get them here, so they translate too. */
  (function () {
    var MARK = [['.lh-fb-safe', 'footer.privacy'], ['.lh-fb-links a[href$="about/"]', 'footer.privacyPolicy'], ['.lh-fb-links a[href$="terms/"]', 'footer.terms'],
      ['.lh-fb-links a[href$="licenses/"]', 'footer.licences'], ['.lh-fb-links a[href$="privacy-proof/"]', 'footer.checkIt'], ['.lh-fb-links a[href$="help/"]', 'drawer.help'],
      ['.lh-credits > summary', 'footer.credits']];
    MARK.forEach(function (m) {
      var el = foot.querySelector(m[0]);
      if (!el || el.hasAttribute('data-i18n') || el.querySelector('[data-i18n]')) return;
      if (m[1] === 'footer.privacy') {
        var t = [].filter.call(el.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); })[0];
        if (!t) return;
        var sp = document.createElement('span');
        sp.setAttribute('data-i18n', m[1]); sp.textContent = t.nodeValue;
        el.replaceChild(sp, t);
      } else el.setAttribute('data-i18n', m[1]);
    });
    var slot = foot.querySelector('[data-le-lang-slot]');
    if (!slot) {
      var links = foot.querySelector('.lh-fb-links');
      if (!links || !links.parentNode) return;
      slot = document.createElement('div'); slot.className = 'lh-fb-lang'; slot.setAttribute('data-le-lang-slot', '');
      links.parentNode.insertBefore(slot, links.nextSibling);
    }
    var done = false;
    function mount() {
      if (done) return; done = true;
      if (!window.IT || !IT.loadI18n) return;
      IT.loadI18n(function () { if (window.LE && LE.i18n) { LE.i18n.mountPicker(slot); LE.i18n.apply(foot); } });
    }
    if (!IO) { mount(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); mount(); } }, { rootMargin: '400px 0px' });
    io.observe(foot);
  })();
})();

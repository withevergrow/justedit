/* JustEdit home page behaviour (index.html only). Loaded with defer; the page reads and works without it.
   - One filled button in view: while a page call to action (hero or closing) is on screen the header's "Open studio" is grey.
   - The tool directory shows the twelve most used tools until "Show all", a search or a kind opens the rest.
   - Motion: the live editor demo, reveals, the template marquee, the rotating word, scroll-linked parts and the clips.
     All of it stops under prefers-reduced-motion or after "Pause motion" (remembered on this device).
   - Clips: load only when near the screen, never autoplay on Save-Data or a slow connection (a Play button shows instead). */
(function () {
  'use strict';
  var root = document.documentElement;
  var IO = 'IntersectionObserver' in window;
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var conn = navigator.connection || {};
  var lowData = !!(conn.saveData || /(^|-)2g$|^3g$/.test(conn.effectiveType || ''));
  var KEY = 'le-home-still';
  var still = mq.matches;
  try { if (localStorage.getItem(KEY) === '1') still = true; } catch (e) { /* storage blocked */ }
  var listeners = [];
  function onStill(fn) { listeners.push(fn); }
  function setStill(v) {
    still = v;
    root.classList.toggle('lh-still', v);
    listeners.forEach(function (fn) { fn(v); });
  }
  if (still) root.classList.add('lh-still');
  /* A moving part starts at load, or on the first "Play motion" after a still load (never when the system asks for
     reduced motion). Each part keeps itself in step with later Pause / Play presses. */
  function whenMoving(init) {
    if (mq.matches) return;
    if (!still) { init(); return; }
    var done = false;
    onStill(function (v) { if (!v && !done) { done = true; init(); } });
  }

  /* ---------- "Edit a photo" and "Remove a background": the photo is picked right here, then the studio opens with it ----------
     The same hand-off the hub pages use (LE.handoff in le-engine.js: IndexedDB "localeditor", store "kv", key "handoff").
     Cancelling stays here; a browser without IndexedDB opens the studio, which asks for the photo itself. */
  [].slice.call(document.querySelectorAll('a[data-lh-pick]')).forEach(function (a) {
    var input = null;
    a.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !window.indexedDB) return;
      e.preventDefault();
      if (!input) {
        input = document.createElement('input');
        input.type = 'file'; input.accept = 'image/*,.heic,.heif'; input.hidden = true;
        input.setAttribute('data-lh-pick-input', '');
        input.setAttribute('aria-label', a.textContent.trim());
        a.parentNode.appendChild(input);
        input.addEventListener('change', function () { var f = input.files && input.files[0]; if (f) carry(f, a.getAttribute('data-lh-pick')); input.value = ''; });
      }
      input.click();
    });
  });
  function carry(f, href) {
    var go = function () { location.href = href; };
    try {
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = go;
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ blob: f, meta: { name: f.name || 'photo.jpg', from: 'home' }, at: Date.now() }, 'handoff');
          tx.oncomplete = function () { db.close(); try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the studio still finds it */ } go(); };
          tx.onerror = tx.onabort = function () { db.close(); go(); };
        } catch (e) { db.close(); go(); }
      };
    } catch (e) { go(); }
  }

  /* ---------- One filled button in view ---------- */
  var ctas = [].slice.call(document.querySelectorAll('[data-lh-cta]'));
  if (ctas.length && IO) {
    var seen = new Map();
    var io0 = new IntersectionObserver(function (es) {
      es.forEach(function (e) { seen.set(e.target, e.isIntersecting); });
      var any = false; seen.forEach(function (v) { if (v) any = true; });
      root.classList.toggle('hp-hero-on', any);
    }, { rootMargin: '-64px 0px 0px 0px' });
    ctas.forEach(function (c) { io0.observe(c); });
    root.classList.add('hp-hero-on');
  }

  /* ---------- Tool directory: each group starts as a full bento, See all opens one group ---------- */
  (function () {
    var dir = document.querySelector('[data-tool-dir]'), tg = document.querySelector('[data-dir-toggle]');
    if (!dir || !tg) return;
    /* The phone-only Popular group repeats tools from the others, so it is not counted. */
    var all = [].slice.call(dir.querySelectorAll('.hp-dir-group:not([data-dir-group="popular"]) .hp-tool'));
    var groups = [].slice.call(dir.querySelectorAll('[data-dir-group]'));
    var CH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    var ARR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
    groups.forEach(function (g, gi) {
      var lis = [].slice.call(g.querySelectorAll('.hp-dir-list > li'));
      var layout = g.getAttribute('data-layout') || '';
      /* Bento, squares, carousels and the phone's Popular list show every tool of their group; only the 70/30 split
         keeps "See all". */
      if (/^(feature|squares|carousel|rail|pop)$/.test(layout)) {
        lis.forEach(function (li) { li.querySelector('.hp-tool').setAttribute('data-top', ''); });
        var lab = g.querySelector('.hp-dir-label'), ul = g.querySelector('.hp-dir-list');
        if (/^(carousel|rail)$/.test(layout) && lab && ul) {
          /* Previous and next scroll by one card; they hide at either end. */
          var nav = document.createElement('span'); nav.className = 'lh-cnav';
          var name0 = (lab.firstChild && lab.firstChild.textContent || '').trim();
          [['prev', -1], ['next', 1]].forEach(function (d) {
            var bt = document.createElement('button');
            bt.type = 'button'; bt.className = 'lh-cbtn lh-cbtn-' + d[0]; bt.innerHTML = ARR;
            bt.setAttribute('aria-label', (d[1] < 0 ? 'Previous ' : 'Next ') + name0 + ' tools');
            bt.addEventListener('click', function () {
              var li0 = ul.querySelector('li:not([hidden])'); var step = li0 ? li0.getBoundingClientRect().width + 16 : 240;
              ul.scrollBy({ left: d[1] * step * (window.innerWidth > 900 ? 2 : 1), behavior: still ? 'auto' : 'smooth' });
            });
            nav.appendChild(bt);
          });
          lab.appendChild(nav);
          var ends = function () {
            var max = ul.scrollWidth - ul.clientWidth - 2;
            nav.firstChild.disabled = ul.scrollLeft <= 2; nav.lastChild.disabled = ul.scrollLeft >= max;
            g.classList.toggle('is-scrolled', ul.scrollLeft > 2); g.classList.toggle('is-end', ul.scrollLeft >= max);
          };
          ul.addEventListener('scroll', ends, { passive: true }); window.addEventListener('resize', ends); setTimeout(ends, 0);
        }
        return;
      }
      var small = lis.filter(function (li) { return !li.classList.contains('lh-ft'); });
      // Featured tiles fill two rows; one row of three small tiles finishes the bento.
      lis.forEach(function (li) { if (li.classList.contains('lh-ft') || small.indexOf(li) < 3) li.querySelector('.hp-tool').setAttribute('data-top', ''); });
      var extra = small.length - 3, label = g.querySelector('.hp-dir-label'), list = g.querySelector('.hp-dir-list');
      if (extra < 1 || !label || !list) return;
      list.id = list.id || 'hp-dir-list-' + gi;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lh-gmore'; b.setAttribute('aria-controls', list.id);
      var name = (label.firstChild && label.firstChild.textContent || '').trim();
      function setG(open) {
        g.classList.toggle('is-open', open);
        b.setAttribute('aria-expanded', open);
        b.innerHTML = '<span>' + (open ? 'See less' : 'See all ' + lis.length) + '</span>' + CH;
        b.setAttribute('aria-label', (open ? 'Show fewer ' : 'Show all ' + lis.length + ' ') + name + ' tools');
      }
      setG(false);
      b.addEventListener('click', function () { setG(!g.classList.contains('is-open')); fill(); });
      label.appendChild(b);
    });
    dir.classList.add('has-top');
    // Close the last row: a lone small tile spans the row, two share it.
    function fill() {
      groups.forEach(function (g) {
        var vis = [].slice.call(g.querySelectorAll('.hp-dir-list > li:not(.lh-ft)')).filter(function (li) {
          li.classList.remove('lh-w3', 'lh-w6', 'lh-q4');
          return !li.hidden && getComputedStyle(li).display !== 'none';
        });
        var n = vis.length, r3 = n % 3, r2 = n % 2;
        if (r3 === 1) vis[n - 1].classList.add('lh-w6');
        if (r3 === 2) { vis[n - 1].classList.add('lh-w3'); vis[n - 2].classList.add('lh-w3'); }
        if (r2 === 1) vis[n - 1].classList.add('lh-q4');
      });
    }
    function set(open) { dir.classList.toggle('is-open', open); tg.setAttribute('aria-expanded', open); tg.textContent = open ? 'Show fewer tools' : 'Show all tools'; fill(); }
    set(false);
    tg.addEventListener('click', function () { set(!dir.classList.contains('is-open')); });
    function later() { setTimeout(fill, 0); }
    var q = dir.querySelector('[data-dir-search]');
    if (q) q.addEventListener('input', function () { if (q.value.trim()) set(true); later(); });
    [].forEach.call(dir.querySelectorAll('[data-dir-cat]'), function (c) { c.addEventListener('click', function () { if (c.getAttribute('data-dir-cat') !== 'all') set(true); later(); }); });
  })();

  /* ---------- Collage card: a mouse sees the finished post on hover; a touch screen gets a slow swap between the
     collage and the post while the card is on screen (never under reduced motion or Pause motion). ---------- */
  (function () {
    var hosts = [].slice.call(document.querySelectorAll('.lh-cx-host'));
    if (!hosts.length || !IO || !window.matchMedia || matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    whenMoving(function () {
      hosts.forEach(function (a) {
        var seen = false;
        new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.5 }).observe(a);
        setInterval(function () { if (seen && !still && !document.hidden) a.classList.toggle('is-alt'); }, 3200);
      });
      onStill(function (v) { if (v) hosts.forEach(function (a) { a.classList.remove('is-alt'); }); });
    });
  })();

  /* ---------- Reveal on scroll: only what starts below the fold waits ---------- */
  (function () {
    if (!IO || still) return;
    var items = [].slice.call(document.querySelectorAll('[data-rv], .lh-tpl .hp-head, .lh-feats .hp-head, .lh-make .hp-head, .lh-priv-head, .lh-vault, .hp-faq .hp-head, .lh-close-in'));
    var vh = window.innerHeight;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('lh-rv-in');
        e.target.classList.remove('lh-rv-wait');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) {
      if (el.getBoundingClientRect().top < vh) return;
      var sib = el.parentNode ? [].indexOf.call(el.parentNode.children, el) : 0;
      el.style.setProperty('--rv-d', Math.min(sib, 5) * 70 + 'ms');
      el.classList.add('lh-rv-wait');
      io.observe(el);
    });
    onStill(function (v) { if (v) items.forEach(function (el) { el.classList.remove('lh-rv-wait'); el.classList.add('lh-rv-in'); }); });
  })();

  /* ---------- The live editor demo ---------- */
  (function () {
    var demo = document.querySelector('[data-lh-demo]');
    if (!demo) return;
    var cursor = demo.querySelector('.lh-d-cursor');
    /* Letters of the title rise one by one. */
    [].forEach.call(demo.querySelectorAll('.lh-d-l1, .lh-d-l2'), function (line, li) {
      var t = line.textContent; line.textContent = '';
      for (var i = 0; i < t.length; i++) {
        var s = document.createElement('span'); s.className = 'lh-ch'; s.textContent = t[i] === ' ' ? ' ' : t[i];
        s.style.setProperty('--i', i + li * 8); line.appendChild(s);
      }
    });
    var STATES = ['is-cut', 'is-bg', 'is-title', 'is-fx', 'is-sticker', 'is-warm', 'is-saved'];
    /* [time ms, action, target] — at: move the pointer to a target; press: a click; state: turn a state on. */
    var STEPS = [
      [400, 'at', 'cut'], [1300, 'press'], [1500, 'state', 'is-cut'], [1550, 'tool', 'cut'],
      [3000, 'at', 'bg'], [3600, 'press'], [3800, 'state', 'is-bg'], [3800, 'tool', 'bg'],
      [5000, 'at', 'text'], [5500, 'press'], [5600, 'state', 'is-title'], [5600, 'tool', 'text'],
      [6800, 'at', 'fx'], [7300, 'press'], [7400, 'state', 'is-fx'],
      [8400, 'at', 'sticker'], [8900, 'press'], [9000, 'state', 'is-sticker'], [9000, 'tool', 'sticker'],
      [10000, 'at', 'warm'], [10500, 'press'], [10600, 'state', 'is-warm'], [10600, 'tool', 'look'],
      [11800, 'at', 'dl'], [12300, 'press'], [12400, 'state', 'is-saved'],
      [15200, 'out'], [16000, 'reset']
    ];
    var LOOP = 16200;
    /* Where the pointer goes for each target: the first one that is visible at this size. */
    var TARGETS = {
      cut: ['[data-lh-at="cut"]'], bg: ['[data-lh-tool="bg"]', '.lh-d-page'], text: ['[data-lh-tool="text"]', '.lh-d-page'],
      fx: ['[data-lh-at="fx"]', '[data-lh-at="title"]'], sticker: ['[data-lh-tool="sticker"]', '.lh-d-sticker'],
      warm: ['[data-lh-at="warm"] b', '.lh-d-page'], dl: ['[data-lh-at="dl"]']
    };
    /* Compact demo (phones, small laptops): the layer chips under the stage stand in for the tool strip and panel. */
    TARGETS.bg.splice(1, 0, '.lh-d-chips [data-l="bg"]');
    TARGETS.text.splice(1, 0, '.lh-d-chips [data-l="title"]');
    TARGETS.warm.splice(1, 0, '.lh-d-chips [data-l="photo"]');
    function moveTo(name) {
      var list = TARGETS[name] || [], el = null;
      for (var i = 0; i < list.length; i++) { var c = demo.querySelector(list[i]); if (c && c.getClientRects().length && c.offsetWidth) { el = c; break; } }
      if (!el) return;
      /* Layout offsets, not screen rectangles: the demo may be tilted and scaled while the page scrolls. */
      var x = el.offsetWidth * 0.55, y = el.offsetHeight * 0.6, n = el;
      while (n && n !== demo) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      if (n !== demo) return;
      demo.style.setProperty('--cx', x.toFixed(1) + 'px');
      demo.style.setProperty('--cy', y.toFixed(1) + 'px');
      demo.classList.add('has-cursor');
      demo.className = demo.className.replace(/\bat-\w+/g, '').trim() + ' at-' + name;
    }
    function tool(name) {
      [].forEach.call(demo.querySelectorAll('.lh-d-strip span'), function (s, i) { s.classList.toggle('on', name ? s.getAttribute('data-lh-tool') === name : i === 0); });
    }
    function layerOn(name) {
      [].forEach.call(demo.querySelectorAll('[data-l]'), function (li) { li.classList.toggle('on', li.getAttribute('data-l') === name); });
    }
    var LAYER = { 'is-cut': 'photo', 'is-bg': 'bg', 'is-title': 'title', 'is-fx': 'title', 'is-sticker': 'sticker', 'is-warm': 'photo' };
    function reset() {
      STATES.concat(['is-out', 'is-press', 'has-cursor']).forEach(function (c) { demo.classList.remove(c); });
      tool(null); layerOn('photo');
    }
    function finalState() {
      reset();
      STATES.slice(0, 6).forEach(function (c) { demo.classList.add(c); });
      layerOn('title');
    }
    function measure() {
      var page = demo.querySelector('.lh-d-page');
      if (page) demo.style.setProperty('--lh-ph', page.offsetHeight + 8 + 'px');
    }
    measure();
    window.addEventListener('resize', measure);
    var timers = [], running = false, visible = true;
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function run() {
      clear(); reset(); running = true;
      STEPS.forEach(function (s) {
        timers.push(setTimeout(function () {
          if (s[1] === 'at') moveTo(s[2]);
          else if (s[1] === 'press') { demo.classList.add('is-press'); timers.push(setTimeout(function () { demo.classList.remove('is-press'); }, 160)); }
          else if (s[1] === 'state') { demo.classList.add(s[2]); if (LAYER[s[2]]) layerOn(LAYER[s[2]]); }
          else if (s[1] === 'tool') tool(s[2]);
          else if (s[1] === 'out') { demo.classList.add('is-out'); demo.classList.remove('has-cursor'); }
          else if (s[1] === 'reset') reset();
        }, s[0]));
      });
      timers.push(setTimeout(function () { if (visible && !still && !under && !document.hidden) run(); else running = false; }, LOOP));
    }
    function stop() { clear(); running = false; }
    var under = false;
    function start() { if (!running && !still && visible && !under && !document.hidden) run(); }
    window.addEventListener('le-covered', function (e) { under = !!(e.detail && e.detail.on); if (under) stop(); else start(); });
    if (still) finalState();
    else {
      /* Start after the headline has landed. */
      setTimeout(start, 700);
    }
    if (IO) new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible) start(); /* a stopped loop restarts from the top when it comes back */
    }, { threshold: 0.15 }).observe(demo);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) start(); });
    onStill(function (v) { if (v) { stop(); finalState(); } else { reset(); start(); } });

    /* The pause button stops every moving part on the page, and is remembered. */
    var btn = document.querySelector('[data-lh-pause]');
    if (btn) {
      var label = btn.querySelector('span');
      /* The label says what a press does; no aria-pressed as well, or a screen reader hears "Play motion, pressed". */
      var sync = function () { label.textContent = still ? 'Play motion' : 'Pause motion'; };
      sync();
      btn.addEventListener('click', function () {
        setStill(!still); sync();
        try { if (still) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
      });
    }
  })();

  /* ---------- Rotating word ---------- */
  (function () {
    var rot = document.querySelector('[data-lh-rot]');
    if (!rot) return;
    /* Without this (no script, reduced motion, a still load) CSS shows only the first word. */
    whenMoving(function () {
      var words = [].slice.call(rot.children), i = 0;
      root.classList.add('lh-js-rot');
      words[0].classList.add('is-on');
      /* Size the slot to the widest word so the line does not jump; in em, so it follows the heading's size on a
         resize or a phone turn, and again once the web font has loaded. */
      function size() {
        rot.style.width = '';
        var w = 0; words.forEach(function (s) { w = Math.max(w, s.offsetWidth); });
        var fs = parseFloat(getComputedStyle(rot).fontSize) || 16;
        if (w) rot.style.width = (w / fs).toFixed(3) + 'em';
      }
      size();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
      function tick() {
        var cur = words[i], next = words[(i + 1) % words.length];
        cur.classList.remove('is-on'); cur.classList.add('is-off');
        next.classList.remove('is-off'); next.classList.add('is-on');
        /* Back below the slot without the transition, so the word never slides down through the line. */
        setTimeout(function () {
          cur.style.transition = 'none';
          cur.classList.remove('is-off');
          void cur.offsetWidth;
          cur.style.transition = '';
        }, 750);
        i = (i + 1) % words.length;
      }
      /* The timer keeps running and simply skips while the page is still, so Play motion picks the word up again. */
      setInterval(function () { if (!still && !document.hidden) tick(); }, 2200);
    });
  })();

  /* ---------- Templates: lazy rows, the marquee, keyboard focus, arrows when still ---------- */
  (function () {
    var box = document.querySelector('[data-lh-marquee]');
    if (!box) return;
    var rows = [].slice.call(box.querySelectorAll('.lh-row'));
    /* Previews load as the rows come near (half a screen ahead), not with the first screen; on Save-Data or a slow
       link the second row waits until the rows are actually on screen. Without the script a card shows its name. */
    function fill(row) {
      [].forEach.call(row.querySelectorAll('img[data-src]'), function (im) { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); });
    }
    if (IO) {
      var near = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        near.disconnect();
        rows.forEach(function (r, i) { if (!i || !lowData) fill(r); });
      }, { rootMargin: '0px 0px 50% 0px' });
      near.observe(box);
      if (lowData) {
        var on = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { on.disconnect(); rows.forEach(fill); } });
        on.observe(box);
      }
    } else rows.forEach(fill);

    /* The moving rows: each list is doubled and slides half its width, forever; a hover holds it. */
    whenMoving(function () {
      rows.forEach(function (row) {
        [].slice.call(row.children).forEach(function (li) {
          var c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true');
          var a = c.querySelector('a'); if (a) a.setAttribute('tabindex', '-1');
          row.appendChild(c);
        });
        row.style.setProperty('--lh-dur', Math.round(row.children.length * 4.2) + 's');
      });
      root.classList.toggle('lh-marquee-on', !still);
      /* Paused, the rows become plain rows again (with arrows for a mouse); Play sets them moving. */
      onStill(function (v) { rows.forEach(function (r) { r.classList.remove('is-held'); r.scrollLeft = 0; }); root.classList.toggle('lh-marquee-on', !v); upd(); });
      /* Off screen, the rows rest. */
      if (IO) new IntersectionObserver(function (es) { rows.forEach(function (r) { r.style.animationPlayState = es[0].isIntersecting ? '' : 'paused'; }); }).observe(box);
    });

    /* Keyboard: a moving card would take the focus off screen. Tabbing into a row stops it (a plain row that scrolls)
       and brings the focused card into view; leaving the row sets it moving again. Only for keyboard focus: a mouse
       press must not move the card it is clicking. */
    function kb(el) { try { return el.matches(':focus-visible'); } catch (e) { return true; } }
    box.addEventListener('focusin', function (e) {
      var row = e.target.closest && e.target.closest('.lh-row');
      if (!row || !kb(e.target)) return;
      if (root.classList.contains('lh-marquee-on') && !row.classList.contains('is-held')) { row.classList.add('is-held'); row.scrollLeft = 0; }
      /* Centre, which is also where the row snaps (a "nearest" scroll can be snapped back to the previous card). */
      e.target.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    box.addEventListener('focusout', function (e) {
      var row = e.target.closest && e.target.closest('.lh-row');
      if (!row || (e.relatedTarget && row.contains(e.relatedTarget))) return;
      if (row.classList.contains('is-held')) { row.classList.remove('is-held'); row.scrollLeft = 0; }
    });

    /* Still rows: a mouse wheel cannot scroll sideways, so two arrows move both rows by most of a screen. */
    function arrow(cls, name, d) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lh-rnav ' + cls; b.setAttribute('aria-label', name);
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
      box.appendChild(b);
      return b;
    }
    var prev = arrow('lh-rnav-p', 'Earlier templates', 'M15 5l-7 7 7 7'), next = arrow('lh-rnav-n', 'More templates', 'M9 5l7 7-7 7');
    function by(dir) { rows.forEach(function (r) { r.scrollBy({ left: dir * r.clientWidth * 0.8, behavior: mq.matches ? 'auto' : 'smooth' }); }); }
    function upd() {
      prev.disabled = rows.every(function (r) { return r.scrollLeft <= 2; });
      next.disabled = rows.every(function (r) { return r.scrollLeft + r.clientWidth >= r.scrollWidth - 2; });
    }
    prev.addEventListener('click', function () { by(-1); });
    next.addEventListener('click', function () { by(1); });
    rows.forEach(function (r) { r.addEventListener('scroll', upd, { passive: true }); });
    window.addEventListener('resize', upd);
    upd();
  })();

  /* ---------- Start tiles: the light follows the pointer ---------- */
  document.addEventListener('pointermove', function (e) {
    var a = e.target && e.target.closest && e.target.closest('.lh-make .hp-start');
    if (!a) return;
    var r = a.getBoundingClientRect();
    a.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    a.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------- Cut-out compare ---------- */
  (function () {
    var cmp = document.querySelector('[data-lh-cmp]');
    if (!cmp) return;
    var r = cmp.querySelector('[data-lh-cmp-r]');
    r.addEventListener('input', function () { cmp.classList.remove('is-hint'); cmp.style.setProperty('--x', r.value + '%'); });
    /* A one-time hint that the line moves, when it first comes into view. */
    if (IO && !still) {
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        cmp.classList.add('is-hint');
        setTimeout(function () { if (cmp.classList.contains('is-hint')) cmp.style.setProperty('--x', '30%'); }, 300);
        setTimeout(function () { if (cmp.classList.contains('is-hint')) { cmp.style.setProperty('--x', '56%'); r.value = 56; } }, 1300);
        setTimeout(function () { cmp.classList.remove('is-hint'); }, 2300);
      }, { threshold: 0.6 });
      io.observe(cmp);
    }
  })();

  /* ---------- Expert scope and agent code ---------- */
  (function () {
    var bars = document.querySelectorAll('.lh-scope i');
    var H = [18, 26, 34, 46, 58, 66, 72, 70, 62, 54, 50, 56, 64, 74, 82, 78, 66, 52, 40, 32, 26, 20, 14, 10];
    [].forEach.call(bars, function (b, i) { b.style.setProperty('--h', H[i % H.length]); b.style.setProperty('--n', i); });
    var code = document.querySelector('.lh-c-agent');
    if (!code) return;
    [].forEach.call(code.querySelectorAll('.lh-code span'), function (s, i) { s.style.setProperty('--n', i); });
    if (!IO || still) return;
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { code.classList.add('is-on'); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(code);
  })();

  /* ---------- Clips: lazy, muted, looping, never on Save-Data or slow links ---------- */
  (function () {
    var vids = [].slice.call(document.querySelectorAll('video[data-lh-video]'));
    if (!vids.length) return;
    var canAuto = !lowData && !mq.matches;
    /* Phones get the 480 x 600 cut of the studio and PDF clips (the desktop screen would have 4 px text). */
    var small = window.matchMedia ? matchMedia('(max-width: 600px)').matches : false;
    function cut(v) { return small && v.hasAttribute('data-lh-m') ? '-m' : ''; }
    function load(v) {
      if (v.getAttribute('data-loaded')) return;
      v.setAttribute('data-loaded', '1');
      if (v.getAttribute('data-poster')) v.poster = v.getAttribute('data-poster').replace(/\.webp$/, cut(v) + '.webp');
      var base = v.getAttribute('data-lh-video') + cut(v);
      var s1 = document.createElement('source'); s1.src = base + '.webm'; s1.type = 'video/webm; codecs="vp9"';
      var s2 = document.createElement('source'); s2.src = base + '.mp4'; s2.type = 'video/mp4';
      v.appendChild(s1); v.appendChild(s2);
      v.preload = 'auto';
      v.load();
    }
    /* Per clip: want = null (follows the page), true (the reader pressed Play), false (the reader paused it).
       The button shows whenever the reader is in charge of the clip (no autoplay here, a still page, a clip they
       paused, or a browser that refused to play), and it always offers the opposite of what the clip is doing,
       so a clip that plays can always be stopped (also under reduced motion, where "Pause motion" is hidden). */
    var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
    var PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    function btn(v) { return v.parentNode.querySelector('[data-lh-vplay]'); }
    function auto(v) { return v._want === true || (v._want == null && canAuto && !still); }
    function sync(v) {
      var b = btn(v); if (!b) return;
      var playing = !v.paused && !v.ended, name = v.getAttribute('data-lh-name') || 'this';
      b.hidden = !(!canAuto || still || v._want != null || v._fail);
      if (b._playing === playing) return;
      b._playing = playing;
      b.classList.toggle('is-playing', playing);
      b.innerHTML = playing ? PAUSE + '<span>Pause</span>' : PLAY + '<span>Play the ' + name + ' clip</span>';
      if (playing) b.setAttribute('aria-label', 'Pause the ' + name + ' clip'); else b.removeAttribute('aria-label');
    }
    function play(v) {
      v._fail = false;
      var p = v.play();
      if (p && p.catch) p.catch(function (err) { if (!err || err.name !== 'AbortError') { v._fail = true; sync(v); } });
    }
    function toggle(v) {
      if (v.paused) { v._want = true; load(v); play(v); } else { v._want = false; v.pause(); }
      sync(v);
    }
    vids.forEach(function (v) {
      v.muted = true;
      v._want = null;
      var b = btn(v);
      if (b) b.addEventListener('click', function () { toggle(v); });
      /* A tap on a playing clip pauses it, and a second tap plays it again. */
      v.addEventListener('click', function () { if (v.getAttribute('data-loaded')) toggle(v); });
      v.addEventListener('play', function () { sync(v); });
      v.addEventListener('pause', function () { sync(v); });
      sync(v);
    });
    onStill(function (s) {
      vids.forEach(function (x) {
        x._want = null;
        if (s) x.pause();
        else if (x._in && auto(x)) { load(x); play(x); } /* already on screen: the observer will not fire again */
        sync(x);
      });
    });
    window.addEventListener('le-covered', function (e) {
      var on = !!(e.detail && e.detail.on);
      vids.forEach(function (x) { if (on) { if (!x.paused) { x._rest = true; x.pause(); } } else if (x._rest) { x._rest = false; if (!still) play(x); } });
    });
    if (!IO) return;
    var near = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && canAuto && !still) { load(e.target); near.unobserve(e.target); } });
    }, { rootMargin: '300px 0px' });
    var vis = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        v._in = e.isIntersecting;
        if (e.isIntersecting && auto(v)) { load(v); play(v); }
        else if (!e.isIntersecting && !v.paused) v.pause();
      });
    }, { threshold: 0.35 });
    vids.forEach(function (v) { near.observe(v); vis.observe(v); });
  })();

  /* ---------- Scroll-linked: the hero tilt, the privacy story, the closing band ---------- */
  whenMoving(function () {
    var tilt = document.querySelector('.lh-demo'), priv = document.querySelector('[data-lh-priv] .lh-vault'), band = document.querySelector('.lh-band');
    var ticking = false;
    function prog(el, a, b) { var r = el.getBoundingClientRect(), vh = window.innerHeight; var p = (vh * a - r.top) / (vh * (a - b) + r.height * 0.5); return Math.max(0, Math.min(1, p)); }
    function frame() {
      ticking = false;
      if (still) return;
      if (tilt) { var r = tilt.getBoundingClientRect(); var p = Math.max(0, Math.min(1, 1 - (r.top - window.innerHeight * 0.25) / (window.innerHeight * 0.6))); tilt.style.setProperty('--lh-p', p.toFixed(3)); }
      if (priv) priv.style.setProperty('--p', prog(priv, 1, 0.45).toFixed(3));
      if (band) { var br = band.getBoundingClientRect(); var bp = 1 - (br.top + br.height) / (window.innerHeight + br.height); band.style.setProperty('--bp', Math.max(0, Math.min(1, bp)).toFixed(3)); }
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    frame();
    onStill(function (v) {
      if (v) { if (tilt) tilt.style.setProperty('--lh-p', 1); if (priv) priv.style.setProperty('--p', 1); if (band) band.style.setProperty('--bp', 0.5); }
      else frame();
    });
  });

  /* Aqua glass decorations below the hero: each section's cut-outs (data-src) and photo backdrop (.is-near) load when
     the section comes within about a screen, so the first screen pays only for the hero. Other skins hide them (and so
     never load them). */
  (function () {
    var secs = [].slice.call(document.querySelectorAll('.lh-home .home > section')).filter(function (sec) {
      return [].some.call(sec.querySelectorAll('.lh-deco'), function (d) { return getComputedStyle(d).display !== 'none'; });
    });
    function near(sec) {
      [].forEach.call(sec.querySelectorAll('img[data-src]'), function (im) {
        var d = im.classList.contains('lh-deco') ? im : im.closest('.lh-deco');
        if (d && getComputedStyle(d).display !== 'none') { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); }
      });
      [].forEach.call(sec.querySelectorAll('.lh-scene, .lh-fluted'), function (el) { el.classList.add('is-near'); });
      sec.classList.add('is-near');
    }
    if (!IO) { secs.forEach(near); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); near(e.target); } }); }, { rootMargin: '800px 0px' });
    secs.forEach(function (sec) { io.observe(sec); });
  })();

  /* The showcase (Aqua and Lapis): a floating menu over a track of huge cards. The menu's active pill is a clipped copy of
     the row (.lh-tabs-on), so the colour moves as one piece; scrolling the track moves the pill, and the pill moves the
     track. Other skins show the plain bento and hide the menu, so nothing here runs there. */
  (function () {
    var show = document.querySelector('[data-lh-show]'), tabs = show && show.querySelector('[data-lh-tabs]');
    if (!tabs || getComputedStyle(tabs).display === 'none') return;
    var track = show.querySelector('[data-lh-track]'), row = tabs.querySelector('.lh-tabs-row'), on = tabs.querySelector('.lh-tabs-on');
    var btns = [].slice.call(tabs.querySelectorAll('[data-lh-go]')), slides = [].slice.call(track.querySelectorAll('[data-lh-slide]'));
    var prev = show.querySelector('[data-lh-prev]'), next = show.querySelector('[data-lh-next]'), cur = -1, ticking = false;
    track.setAttribute('tabindex', '0'); track.setAttribute('role', 'region'); track.setAttribute('aria-label', 'What the studios do. Scroll sideways for more.');
    function x(i) { return slides[i].offsetLeft - slides[0].offsetLeft; }
    function clip() {
      if (cur < 0) return;
      var b = btns[cur], l = b.offsetLeft - row.scrollLeft, r = tabs.clientWidth - l - b.offsetWidth;
      on.scrollLeft = row.scrollLeft;
      on.style.clipPath = 'inset(8px ' + r.toFixed(1) + 'px 8px ' + l.toFixed(1) + 'px round 999px)';
    }
    function set(i) {
      if (i === cur) return;
      cur = i;
      var cs = getComputedStyle(slides[i]);
      on.style.setProperty('--ta', cs.getPropertyValue('--ta').trim()); on.style.setProperty('--tb', cs.getPropertyValue('--tb').trim());
      btns.forEach(function (b, k) { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      clip();
      var b = btns[i]; if (b.offsetLeft < row.scrollLeft || b.offsetLeft + b.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollTo({ left: b.offsetLeft - 16, behavior: mq.matches ? 'auto' : 'smooth' });
    }
    function sync() {
      ticking = false;
      var sl = track.scrollLeft, max = track.scrollWidth - track.clientWidth, best = 0, d = Infinity;
      slides.forEach(function (s, i) { var k = Math.abs(x(i) - sl); if (k < d) { d = k; best = i; } });
      if (sl >= max - 4) best = slides.length - 1;
      set(best);
      if (prev) prev.disabled = sl <= 4;
      if (next) next.disabled = sl >= max - 4;
    }
    function go(i) { i = Math.max(0, Math.min(slides.length - 1, i)); track.scrollTo({ left: x(i), behavior: mq.matches ? 'auto' : 'smooth' }); set(i); }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { go(i); }); });
    if (prev) prev.addEventListener('click', function () { go(cur - 1); });
    if (next) next.addEventListener('click', function () { go(cur + 1); });
    track.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(sync); } }, { passive: true });
    row.addEventListener('scroll', clip, { passive: true });
    window.addEventListener('resize', function () { clip(); sync(); });
    sync(); clip();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(clip);
  })();

  /* Aqua's frosted panels show a pre-blurred copy of the photo behind them instead of filtering live (a live blur
     repaints on every scroll frame). This lines the copy up with the photo: same cover box, offset by the panel. */
  (function () {
    if (root.getAttribute('data-skin') !== 'aqua') return;
    var sets = [['.lh-tools', '.lh-scene-clouds', '.hp-dir-group', 1280, 851], ['.lh-priv', '.lh-fluted', '.hp-tile', 1200, 760]];
    var raf = 0;
    function run() {
      raf = 0;
      sets.forEach(function (g) {
        var sec = document.querySelector(g[0]), sc = sec && sec.querySelector(g[1]);
        if (!sc || getComputedStyle(sc).display === 'none') return;
        var r = sc.getBoundingClientRect(), s = Math.max(r.width / g[3], r.height / g[4]), bw = g[3] * s, bh = g[4] * s;
        var ox = r.left + (r.width - bw) / 2, oy = r.top + (r.height - bh) / 2;
        [].forEach.call(sec.querySelectorAll(g[2]), function (el) {
          var e = el.getBoundingClientRect();
          el.style.setProperty('--fw', bw.toFixed(1) + 'px'); el.style.setProperty('--fh', bh.toFixed(1) + 'px');
          el.style.setProperty('--fx', (ox - e.left - 1).toFixed(1) + 'px'); el.style.setProperty('--fy', (oy - e.top - 1).toFixed(1) + 'px');
        });
      });
    }
    function soon() { if (!raf) raf = requestAnimationFrame(run); }
    soon();
    window.addEventListener('resize', soon);
    document.addEventListener('transitionend', function (e) { if (e.target.closest && e.target.closest('.lh-tools, .lh-priv, .lh-mega')) soon(); });
    if ('ResizeObserver' in window) sets.forEach(function (g) { var sec = document.querySelector(g[0]); if (sec) new ResizeObserver(soon).observe(sec); });
  })();

  /* Scroll performance: animations inside sections that are off screen pause (.lh-off), so the GPU only works on what
     can be seen. */
  (function () {
    if (!IO) return;
    var secs = document.querySelectorAll('.lh-home .home > section, .lh-home .home > footer');
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('lh-off', !e.isIntersecting); }); }, { rootMargin: '120px 0px' });
    [].forEach.call(secs, function (s) { io.observe(s); });
  })();

})();

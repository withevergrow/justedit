/* JustEdit panel UX (both studios): progressive disclosure and explainers. Loaded on demand by the loader maps
   (le-studio-lazy.js, le-pdf-studio-lazy.js) once the page is interactive, so it costs nothing on the first paint.

   1. Folds. Any <details class="le-fold" data-le-fold="<id>"> with a <summary> gets: a smooth open and close (off under
      reduced motion), a count of what is inside, and its open state remembered per id on this device (localStorage
      "le-folds"). A fold the panel marks data-le-active="1" (it holds a value that is in use) opens regardless.
   2. Explainers. Any element with data-le-help="<id>" that has an entry in the help files gets a small "i". Hovering the
      "i" (or resting keyboard focus on the option) shows a card with a before / after picture: effects render live on a
      small bundled sample photo from the entry's "demo" field; other entries show prerendered pictures. Clicking or
      tapping the "i" (or ? / F1 on a focused option) opens a dialog with the full explanation, where to use it and Try it.
      Chips (.pk-chip, .sx-chip, …) never carry an "i": right-click, a long press, Shift+F10 or the menu key opens a small
      popover with the explanation and "Learn more" (openInfo).
   Help files: assets/data/help/index.json lists them; a file that is missing is skipped. Entries are plain data:
   { title, short, long, where: [], demo, before, after }. Nothing in them is ever evaluated. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.panelux && LE.panelux.version) return;
  var d = document;
  var KEY = 'le-folds';
  var me = d.currentScript && d.currentScript.src;
  var ROOT = (function () { try { return new URL('../../', me || location.href).href; } catch (e) { return '../'; } })();
  var HELP = ROOT + 'assets/data/help/';
  var DATA = {};          /* id -> entry */
  var loaded = null;      /* Promise of the help files */
  var started = false;
  var mo = null;
  var opts = { roots: [] };

  function reduced() { try { return global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function touchOnly() { try { return global.matchMedia('(hover: none)').matches; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls, html, attrs) {
    var n = d.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  var uid = 0;
  function nid(p) { return (p || 'le-pu-') + (++uid); }
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICON = {
    chev: SVG + '<path d="m9 6 6 6-6 6"/></svg>',
    down: SVG.replace('<svg', '<svg data-icon="chevron-down"') + '<path d="m6 9 6 6 6-6"/></svg>',
    up: SVG.replace('<svg', '<svg data-icon="chevron-up"') + '<path d="m6 15 6-6 6 6"/></svg>',
    info: '<svg viewBox="0 0 16 16" aria-hidden="true" data-icon="info"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="4.9" r="1" fill="currentColor"/><path d="M8 7.2v4.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    close: SVG + '<path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: SVG + '<path d="m5 12 5 5 9-10"/></svg>'
  };

  /* ---------------------------------------------------------------- Folds */
  function state() { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  function remember(id, open) {
    if (!id) return;
    try {
      var s = state();
      delete s[id];
      s[id] = open ? 1 : 0;
      var keys = Object.keys(s);
      if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(function (k) { delete s[k]; });
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) { /* private mode or full: the fold still works, it just is not remembered */ }
  }
  function summaryOf(det) {
    for (var i = 0; i < det.children.length; i++) if (det.children[i].tagName === 'SUMMARY') return det.children[i];
    return null;
  }
  /* What a fold holds, for its badge: the explained options if it has them, otherwise its controls (a slider counts once). */
  function countOf(det) {
    var fixed = det.getAttribute('data-le-count');
    if (fixed != null && fixed !== '') return +fixed || 0;
    var own = function (n) { return n.closest('details.le-fold') === det && !n.closest('summary'); };
    var help = [].filter.call(det.querySelectorAll('[data-le-help]'), own);
    if (help.length) return help.length;
    var seen = [];
    [].forEach.call(det.querySelectorAll('button, select, textarea, input:not([type="hidden"]):not([type="file"])'), function (n) {
      if (!own(n) || n.classList.contains('le-help-i') || n.classList.contains('le-fold-less') || n.hidden || n.closest('[hidden]')) return;
      var unit = n.closest('.sx-slider, .ps-slider, .sx-toggle, .ps-toggle, .sx-select, .ps-field') || n;
      if (unit !== n && seen.indexOf(unit) >= 0) return;
      if (n.tagName === 'OUTPUT' || n.classList.contains('sx-val') || n.classList.contains('ps-slider-v')) return;
      seen.push(unit);
    });
    return seen.length;
  }
  /* A count the panel already wrote in its summary ("More looks <small>7</small>"): adopted, so a fold never shows two. */
  function ownCount(sum) {
    var tw = sum.querySelector('.le-fold-tw') || sum;
    for (var i = tw.children.length - 1; i >= 0; i--) {
      var c = tw.children[i];
      if (c.classList.contains('le-fold-own-n')) return c;
      if (/\ble-(fold|help)-/.test(c.className)) continue;
      if (/^(SMALL|SPAN|B|EM|I)$/.test(c.tagName) && /^\s*\d{1,5}\s*$/.test(c.textContent || '')) return c;
      break;
    }
    return null;
  }
  function setCount(det) {
    var sum = summaryOf(det);
    if (!sum) return;
    var badge = sum.querySelector('.le-fold-n');
    var own = ownCount(sum);
    if (own) { own.classList.add('le-fold-own-n'); own.setAttribute('aria-hidden', 'true'); }
    var n = det.hasAttribute('data-le-count') ? countOf(det) : own ? +own.textContent.trim() : countOf(det);
    if (!badge) {
      badge = el('span', 'le-fold-n');
      var head = sum.querySelector('.le-fold-head');
      var chev = sum.querySelector('.le-fold-chev');
      var hc = head && head.querySelector(':scope > .le-fold-chev');
      if (head) head.insertBefore(badge, hc || null); else if (chev) sum.insertBefore(badge, chev); else sum.appendChild(badge);
    }
    det.__leN = n;
    det.classList.toggle('is-long', n > 6);
    maybeFlat(det);
    if (det.__leCard) cardBits(det);
    if (badge.getAttribute('data-n') === String(n)) return;
    badge.setAttribute('data-n', String(n));
    badge.hidden = n < 2;   /* one item (a lone "See all" button) is not worth counting */
    badge.innerHTML = n ? '<span aria-hidden="true">' + n + '</span><span class="le-sr">, ' + n + (n === 1 ? ' option' : ' options') + '</span>' : '';
  }

  /* ---------------------------------------------------------------- Short folds are sections
     A fold that holds one or two controls is not worth a click: opening it would hardly take more room than its title.
     It is shown open as a plain section (title and "i" stay; chevron, count and description go) and its title stops
     being a button. It stays the same element, so a panel that fills it later still finds it. Decided only while the
     person has not touched the fold, so a fold never changes shape under their hand. data-le-fold-keep opts out; a fold
     with nothing in it yet (one that fills when opened) stays a fold. */
  var FLAT_MAX = 2;
  function maybeFlat(det) {
    if (det.classList.contains('le-fold--flat') || det.__leUser || det.hasAttribute('data-le-fold-keep')) return false;
    var n = det.__leN;
    if (!(n >= 1 && n <= FLAT_MAX)) return false;
    flatten(det);
    return true;
  }
  function flatten(det) {
    det.classList.add('le-fold--flat');
    det.open = true;
    var sum = summaryOf(det);
    if (sum && !sum.__leFlat) {
      sum.__leFlat = true;
      sum.setAttribute('tabindex', '-1');
      sum.setAttribute('role', 'heading');
      sum.setAttribute('aria-level', '3');
      if (!sum.__leClick) sum.addEventListener('click', function (e) { if (!(e.target.closest && e.target.closest('.le-help-i'))) e.preventDefault(); });
    }
  }

  /* ---------------------------------------------------------------- Fold cards
     A fold is drawn as a section with a title row (title, "i", count, chevron: the whole row opens it), one line on what
     is inside and, when the fold holds pictures, a strip of real examples. Open, it grows to the full grid; a long one
     (more than six items) ends in "Show less".
     The panel can say more (all optional; a plain <details class="le-fold"> already looks right):
       data-le-fold-desc="One line"        the description (otherwise the help entry's "short", if the fold has one)
       data-le-fold-preview="none"         no example strip (a fold of settings, say)
       data-le-fold-preview="a.webp b.webp" pictures for the strip
       details.leFoldPreview = function (max) { return [Node | url, ...] or a Promise of them }
                                           examples drawn on demand, called once when the card first scrolls into view
     Without any of these the strip copies the first few items of the fold's own grid once they exist, or names its first
     few settings. Folds inside a fold stay plain rows (no card inside a card). */
  var PV_MAX = 4;
  function plainFold(det) { return !!(det.parentElement && det.parentElement.closest('details.le-fold')) || det.getAttribute('data-le-fold-style') === 'row'; }
  function descOf(det, sum) {
    var t = det.getAttribute('data-le-fold-desc') || sum.getAttribute('data-le-fold-desc');
    if (t) return t;
    var e = entry(sum.getAttribute('data-le-help')) || entry(det.getAttribute('data-le-help'));
    if (e && e.short) {
      var title = ((sum.querySelector('.le-fold-t') || sum).textContent || '').trim().toLowerCase();
      if (e.short.trim().toLowerCase() !== title) return e.short;
    }
    return det.__leNames || '';
  }
  /* What a fold of named options holds, as a sentence ("Chiaroscuro, High-Key Studio and 5 more"): read, not clicked.
     Only when nothing better describes the fold, and never a colour code or a value. */
  function namesLine(det) {
    var words = labelsOf(det, 4).filter(function (w) { return !/#[0-9a-f]{3,8}\b|^\W+$/i.test(w); });
    if (words.length < 2) return '';
    var n = det.__leN || 0, more = n > words.length ? n - words.length : 0;
    var shown = more ? words.slice(0, 3) : words;
    if (more) more = n - shown.length;
    return more ? shown.join(', ') + ' and ' + more + ' more' : shown.slice(0, -1).join(', ') + ' and ' + shown[shown.length - 1];
  }
  function labelsOf(det, max) {
    var out = [];
    [].forEach.call(det.querySelectorAll('.sx-slider-row > label, .ps-slider-head > span, label, button, [role="button"], [role="switch"]'), function (n) {
      if (out.length >= max || n.closest('summary') || n.closest('details.le-fold') !== det || n.classList.contains('le-fold-less') || n.classList.contains('le-help-i')) return;
      if (n.matches('.sx-val, output, [class*="-val"], [class*="slider-v"]') || n.closest('.sx-val')) return;
      /* A tile with a name and a note (<b>Meme</b><span>Top & bottom captions</span>) reads as its name, not "MemeTop…". */
      var kids = n.tagName === 'LABEL' ? [] : [].filter.call(n.children, function (k) { return !k.classList.contains('le-help-i') && /\S/.test(k.textContent); });
      var lb = n.tagName === 'LABEL' ? (n.querySelector('b, strong, span:not([class*="toggle-ui"])') || n) : kids.length > 1 ? kids[0] : n;
      var t = (lb.textContent || n.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
      if (/value, click to type|^\d+%?$/i.test(t)) return;
      if (t && t.length < 40 && out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }
  function buildCard(det, sum) {
    if (det.__leCard) return;
    det.__leCard = true;
    det.classList.add('is-card');
    /* Title row: everything the panel wrote, in one line, then the count. */
    var tw = sum.querySelector(':scope > .le-fold-tw');
    if (!tw) {
      tw = el('span', 'le-fold-tw');
      [].slice.call(sum.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && /\ble-fold-(chev|n)\b/.test(n.className)) return;
        tw.appendChild(n);
      });
      var head = el('span', 'le-fold-head');
      head.appendChild(tw);
      sum.insertBefore(head, sum.firstChild);
      var badge = sum.querySelector(':scope > .le-fold-n');
      if (badge) head.appendChild(badge);
    }
    /* The chevron sits at the end of the title row: the whole row opens the fold, and the arrow says so. */
    var chev = sum.querySelector(':scope > .le-fold-chev');
    if (chev) sum.querySelector('.le-fold-head').appendChild(chev);
    if (!tw.querySelector('.le-fold-t')) {
      /* The title gets the title class (an ellipsis when long, the "i" right after it): bare text is wrapped, otherwise
         the first span of words is the title. */
      var txt = [].filter.call(tw.childNodes, function (n) { return n.nodeType === 3 && /\S/.test(n.textContent); });
      if (txt.length) { var t = el('span', 'le-fold-t'); tw.insertBefore(t, txt[0]); txt.forEach(function (n) { t.appendChild(n); }); }
      else {
        var first = [].filter.call(tw.children, function (n) { return /^(SPAN|B|STRONG)$/.test(n.tagName) && !/^\s*\d+\s*$/.test(n.textContent) && /\S/.test(n.textContent) && !/\ble-/.test(n.className); })[0];
        if (first) first.classList.add('le-fold-t');
      }
    }
    sum.appendChild(el('span', 'le-fold-d'));
    sum.appendChild(el('span', 'le-fold-strip', null, { 'aria-hidden': 'true', inert: '' }));
    var less = el('button', 'le-fold-less', '<span>Show less</span>' + ICON.up, { type: 'button' });
    less.addEventListener('click', function () {
      det.__leUser = true;
      animate(det, false);
      remember(det.getAttribute('data-le-fold'), false);
      det.dispatchEvent(new CustomEvent('le-fold', { bubbles: true, detail: { id: det.getAttribute('data-le-fold'), open: false } }));
      try { sum.focus({ preventScroll: true }); } catch (e) {}
      var r = sum.getBoundingClientRect();
      if (r.top < 0 || r.top > innerHeight) try { sum.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) {}
    });
    det.appendChild(less);
    det.__leLess = less;
    cardBits(det);
    watchPreview(det);
  }
  /* The description line, and the "Show less" button kept last. */
  function cardBits(det) {
    var sum = summaryOf(det);
    if (!sum) return;
    var d = sum.querySelector('.le-fold-d');
    if (d) { var t = descOf(det, sum); if (d.textContent !== t) d.textContent = t; d.hidden = !t; }
    if (det.__leLess && det.__leLess.parentNode === det && det.lastElementChild !== det.__leLess) det.appendChild(det.__leLess);
  }
  var pvIO = null;
  function watchPreview(det) {
    var mode = det.getAttribute('data-le-fold-preview');
    if (mode === 'none') { det.classList.add('no-preview'); return; }
    if (!global.IntersectionObserver) { fillPreview(det); return; }
    if (!pvIO) pvIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { pvIO.unobserve(e.target); e.target.__lePv = 0; fillPreview(e.target); } });
    }, { rootMargin: '200px 0px' });
    det.__lePv = 1;
    pvIO.observe(det);
    pvWatched.push(det);
    /* Folds that left the page are no longer watched (the observer kept them, and their panel, alive). */
    if (!pvSweep) pvSweep = setTimeout(function () {
      pvSweep = 0;
      pvWatched = pvWatched.filter(function (n) { if (n.isConnected && n.__lePv) return true; if (n.__lePv) { pvIO.unobserve(n); n.__lePv = 0; } return false; });
    }, 1000);
  }
  var pvWatched = [], pvSweep = 0;
  function stripClone(node) {
    var c = node.cloneNode(true);
    [c].concat([].slice.call(c.querySelectorAll('*'))).forEach(function (n) {
      /* A picture, not a second copy of the option: no name, role, command or id that a test, a screen reader or a click
         handler could mistake for the real one. */
      [].slice.call(n.attributes).forEach(function (a) {
        if (/^(id|for|name|title|role|tabindex|draggable|href|data-(le-help|cmd|panel-btn|tl|tpl|look|style-id|id))$|^aria-/.test(a.name)) n.removeAttribute(a.name);
      });
      if (n.classList) n.classList.remove('le-help-host');
      if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(n.tagName)) n.setAttribute('tabindex', '-1');
    });
    [].forEach.call(c.querySelectorAll('.le-help-i'), function (i) { i.parentNode.removeChild(i); });
    /* Canvases clone blank: copy what the original has drawn. */
    var src = [].slice.call(node.querySelectorAll('canvas')), dst = c.querySelectorAll('canvas');
    if (node.tagName === 'CANVAS') { src = [node]; dst = [c]; }
    src.forEach(function (s, i) { var t = dst[i]; if (!t || !s.width) return; t.width = s.width; t.height = s.height; try { t.getContext('2d').drawImage(s, 0, 0); } catch (e) {} });
    return c;
  }
  /* The first grid inside a fold: the first element with several children of the same kind. */
  function firstItems(det, max) {
    var nodes = det.querySelectorAll(':scope > :not(summary):not(.le-fold-less), :scope > :not(summary) *');
    for (var i = 0; i < nodes.length && i < 400; i++) {
      var g = nodes[i], kids = [].filter.call(g.children, function (k) { return !k.hidden && k.tagName !== 'TEMPLATE' && !/\ble-(fold|help)/.test(k.className); });
      if (kids.length < 2) continue;
      var tag = kids[0].tagName, same = kids.filter(function (k) { return k.tagName === tag; });
      if (same.length < 2) continue;
      return same.slice(0, max);
    }
    return [];
  }
  function blank(cv) {
    if (!cv.width || !cv.height) return true;
    try {
      var x = cv.getContext('2d'), w = cv.width, h = cv.height;
      for (var i = 1; i < 4; i++) for (var j = 1; j < 4; j++) if (x.getImageData(Math.floor(w * i / 4), Math.floor(h * j / 4), 1, 1).data[3]) return false;
      return true;
    } catch (e) { return false; }   /* a WebGL canvas: assume drawn */
  }
  function fillPreview(det) {
    if (!det.isConnected || det.__lePvDone) return;
    var sum = summaryOf(det), strip = sum && sum.querySelector('.le-fold-strip');
    if (!strip) return;
    var mode = det.getAttribute('data-le-fold-preview') || '';
    /* Three examples in a narrow panel, four from 380 px of card: big enough to read either way. */
    var max = det.getBoundingClientRect().width >= 380 ? PV_MAX : 3;
    strip.style.setProperty('--pv-n', max);
    var put = function (items) {
      if (!det.isConnected) return;
      items = (items || []).filter(Boolean).slice(0, max);
      if (!items.length) return false;
      det.__lePvDone = true;
      strip.innerHTML = '';
      strip.className = 'le-fold-strip is-pics';
      items.forEach(function (it) {
        var cell = el('span', 'le-fold-pv');
        if (typeof it === 'string') { var im = el('img', null, null, { alt: '', loading: 'lazy', decoding: 'async' }); im.src = it; cell.appendChild(im); }
        else cell.appendChild(it);
        strip.appendChild(cell);
      });
      det.__lePvN = items.length;
      det.classList.add('has-preview');
      cardBits(det);
      return true;
    };
    var fn = det.leFoldPreview;
    if (typeof fn === 'function') {
      var r;
      try { r = fn(max); } catch (e) { r = null; }
      Promise.resolve(r).then(function (items) { if (!put(items)) autoPreview(det, strip, put, max); }, function () { autoPreview(det, strip, put, max); });
      return;
    }
    if (mode && mode !== 'auto') { put(mode.split(/[\s|]+/).filter(function (u) { return /^[\w./-]+\.(webp|png|jpe?g|svg|avif|gif)$/i.test(u) && !/\.\./.test(u); }).map(function (u) { return /^(\.|\/|assets\/)/.test(u) ? (/^assets\//.test(u) ? ROOT + u : u) : u; })); return; }
    autoPreview(det, strip, put, max);
  }
  function autoPreview(det, strip, put, max) {
    var items = firstItems(det, max || PV_MAX);
    var visual = items.filter(function (k) {
      if (k.querySelector('input, select, textarea') || /^(INPUT|SELECT|TEXTAREA|LABEL)$/.test(k.tagName)) return false;
      var cv = k.tagName === 'CANVAS' ? k : k.querySelector('canvas');
      if (cv && !k.querySelector('img, svg') && blank(cv)) return false;   /* drawn later, when it scrolls into view */
      return !!(cv || k.querySelector('img, svg') || /^(IMG|SVG)$/i.test(k.tagName) || /background/.test(k.getAttribute('style') || '') || /background/.test((k.querySelector('[style]') || { getAttribute: function () { return ''; } }).getAttribute('style') || ''));
    });
    if (visual.length >= 2) {
      det.__lePvDone = true;
      put(visual.map(stripClone));
      /* Images that were still loading in the original: the clones load the same file. */
      return;
    }
    /* No pictures: no strip. A row of grey name chips reads as buttons that do nothing; when the fold has no description,
       its option names become the description line instead, as plain text. Pictures that draw when seen: tried again
       after the fold has been opened. */
    if (!det.__leNames) { var nl = namesLine(det); if (nl) { det.__leNames = nl; cardBits(det); } }
    if (!items.length || !items.some(function (k) { return k.querySelector('canvas, img') || /^(CANVAS|IMG)$/.test(k.tagName); })) { det.__lePvDone = true; return; }
    /* Nothing inside yet (a fold that fills when opened), or pictures still to draw: try again once it has been opened. */
    if (!det.__lePvWait) {
      det.__lePvWait = true;
      det.addEventListener('toggle', function again() {
        if (det.__lePvDone) { det.removeEventListener('toggle', again); return; }
        setTimeout(function () { if (!det.__lePvDone) autoPreview(det, strip, put, max); }, 400);
      });
    }
  }
  function animate(det, open) {
    var sum = summaryOf(det);
    if (det._leAnim) { det._leAnim.cancel(); det._leAnim = null; }
    if (reduced() || !det.animate || !sum) { det.open = open; det.classList.remove('is-closing'); return; }
    var start = det.getBoundingClientRect().height;
    var end;
    if (open) { det.open = true; end = det.getBoundingClientRect().height; }
    else {
      /* Closing shows the card's examples again: measure the summary with them. */
      det.classList.add('is-closing');
      var cs = getComputedStyle(det);
      end = sum.getBoundingClientRect().height + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    }
    if (Math.abs(end - start) < 2) { det.open = open; det.classList.remove('is-closing'); return; }
    det.style.overflow = 'hidden';
    var a = det.animate({ height: [start + 'px', end + 'px'] }, { duration: Math.min(320, 160 + Math.abs(end - start) * 0.25), easing: 'cubic-bezier(.32,.72,0,1)' });
    det._leAnim = a;
    var done = function () {
      if (det._leAnim !== a) return;
      det._leAnim = null;
      det.style.overflow = '';
      if (!open) det.open = false;
      det.classList.remove('is-closing');
    };
    a.onfinish = done;
    a.oncancel = function () { det.style.overflow = ''; det.classList.remove('is-closing'); };
  }
  function enhanceFold(det) {
    /* A short fold the PDF Studio shows open as a plain section (le-pdf-studio-panels.js flatFolds) gets no card or count. */
    if (det.classList.contains('le-fold--flat')) return;
    if (det.__leFold) { setCount(det); return; }
    var sum = summaryOf(det);
    if (!sum) return;
    det.__leFold = true;
    det.classList.add('is-enhanced');
    sum.classList.add('le-fold-sum');
    if (!sum.querySelector('.le-fold-chev')) sum.appendChild(el('span', 'le-fold-chev', ICON.chev));
    var n0 = countOf(det);
    if ((n0 >= 1 && n0 <= FLAT_MAX && !det.hasAttribute('data-le-fold-keep')) || plainFold(det)) det.classList.add('is-row');
    else buildCard(det, sum);
    var id = det.getAttribute('data-le-fold');
    if (det.getAttribute('data-le-active') === '1') det.open = true;
    else if (id) { var s = state(); if (Object.prototype.hasOwnProperty.call(s, id)) det.open = !!s[id]; }
    setCount(det);
    sum.__leClick = true;
    sum.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.le-help-i')) return;   /* the explainer handles its own clicks */
      e.preventDefault();
      if (det.classList.contains('le-fold--flat')) return;
      det.__leUser = true;
      var open = !(det.open && !det.classList.contains('is-closing'));
      animate(det, open);
      remember(id, open);
      det.dispatchEvent(new CustomEvent('le-fold', { bubbles: true, detail: { id: id, open: open } }));
    });
  }
  /* Open every fold around a node (Try it, a search hit, a deep link to an option). */
  function reveal(node) {
    var f = node && node.closest && node.closest('details.le-fold');
    while (f) { if (!f.open) { f.open = true; remember(f.getAttribute('data-le-fold'), true); } f = f.parentElement && f.parentElement.closest('details.le-fold'); }
  }

  /* ---------------------------------------------------------------- Help data */
  function loadHelp() {
    if (loaded) return loaded;
    var get = function (u) { return fetch(u, { credentials: 'same-origin', priority: 'low' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    loaded = get(HELP + 'index.json').then(function (ix) {
      /* "present" (written by scripts/build.js) lists the shipped files: a missing one is never requested. */
      var files = (ix && Array.isArray(ix.present) ? ix.present : ['core.json']).filter(function (f) { return typeof f === 'string' && /^[\w-]+\.json$/.test(f); });
      /* The studio's own controls first (core: the toolbar and panels; shell: the rail and header), shown at once; the rest six
         at a time (about 1.7 MB in all, so the page's own files still get room on a slow link), then shown together. */
      var FIRST = ['core.json', 'shell.json'];
      var first = Promise.all(FIRST.filter(function (f) { return files.indexOf(f) >= 0; }).map(function (f) { return get(HELP + f).then(add, function () {}); }))
        .then(function () { scan(d.body); });
      files = files.filter(function (f) { return FIRST.indexOf(f) < 0; });
      var at = 0;
      var lane = function () {
        if (at >= files.length) return Promise.resolve();
        var f = files[at++];
        return get(HELP + f).then(add, function () { /* not shipped yet: skipped */ }).then(lane);
      };
      return first.then(function () { return Promise.all([lane(), lane(), lane(), lane(), lane(), lane()]); });
    }).catch(function () {}).then(function () { scan(d.body); return DATA; });
    return loaded;
  }
  var BAD = { __proto__: 1, constructor: 1, prototype: 1 };
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function add(obj) {
    if (!obj || typeof obj !== 'object') return;
    Object.keys(obj).forEach(function (id) {
      if (BAD[id] || id.length > 120) return;
      var e = obj[id];
      if (!e || typeof e !== 'object' || !e.title) return;
      DATA[id] = {
        title: str(e.title, 120), short: str(e.short, 300), long: str(e.long, 2400),
        where: Array.isArray(e.where) ? e.where.filter(function (w) { return typeof w === 'string'; }).slice(0, 8).map(function (w) { return w.slice(0, 200); }) : [],
        demo: str(e.demo, 400), before: str(e.before, 300), after: str(e.after, 300), tip: str(e.tip, 400)
      };
    });
  }
  function entry(id) { return id && Object.prototype.hasOwnProperty.call(DATA, id) ? DATA[id] : null; }
  function imgUrl(p) {
    if (!p || /^(javascript|data|blob|https?):/i.test(p) || /\.\./.test(p)) return '';
    if (/^assets\//.test(p)) return ROOT + p;
    return HELP + 'img/' + p.replace(/^\/+/, '');
  }

  /* ---------------------------------------------------------------- Live demos on the sample photo */
  var sample = null, demoCache = {}, beforeUrl = null;
  function sampleCanvas() {
    if (sample) return sample;
    sample = new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () {
        var c = d.createElement('canvas');
        var s = Math.min(1, 360 / Math.max(im.naturalWidth, im.naturalHeight));
        c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c);
      };
      im.onerror = function () { sample = null; rej(new Error('sample')); };
      im.src = HELP + 'img/sample.webp';
    });
    return sample;
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : v === 'true' ? true : v === 'false' ? false : v; }
  /* "adjust:brightness=40,contrast=10 | filter:vivid | recipe:<id> | css:sepia(.6)" -> steps (or a CSS filter). */
  /* Engine operations a demo may name; any other prefix means "no live demo" (the card shows text, or still pictures). */
  var OPS = { adjust: 1, filter: 1, sharpen: 1, blur: 1, fade: 1, clarity: 1, 'split-tone': 1, levels: 1, grain: 1, vignette: 1 };
  function demoSteps(demo) {
    var steps = [], css = '';
    String(demo).split('|').forEach(function (part) {
      var m = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(part);
      if (!m) return;
      var op = m[1], rest = m[2];
      if (op !== 'css' && op !== 'recipe' && !OPS[op]) return;
      if (op === 'css') { if (/^[\w\s().,%#-]+$/.test(rest)) css += ' ' + rest; return; }
      if (op === 'filter' && rest.indexOf('=') < 0) { steps.push({ operation: 'filter', parameters: { name: rest, intensity: 100 } }); return; }
      if (op === 'recipe') {
        var R = LE.recipes, r = R && (R.builtins || []).filter(function (x) { return x && x.metadata && x.metadata.id === rest; })[0];
        if (r && R.prepare) { try { steps = steps.concat(R.prepare(r, { allowSkip: true }).steps || []); } catch (e) {} }
        return;
      }
      var p = {};
      rest.split(',').forEach(function (kv) { var q = kv.split('='); if (q.length === 2 && /^[\w-]+$/.test(q[0].trim())) p[q[0].trim()] = num(q[1].trim()); });
      steps.push({ operation: op, parameters: p });
    });
    return { steps: steps, css: css.trim() };
  }
  /* Premium looks (filters.json): "look:<id>" or a bare look id. A look is effect entries, drawn by the effect renderer.
     Anything missing (the looks catalogue, the renderer) rejects, and the card falls back to text. */
  function lookId(demo) {
    var m = /^\s*(?:look:)?([\w-]+)\s*$/.exec(String(demo));
    if (!m || /^[\w-]+:/.test(demo) && !/^\s*look:/.test(demo)) return null;
    return m[1];
  }
  function renderLook(src, id) {
    var M = LE.modules;
    var lib = LE.looks ? Promise.resolve() : M && M.list && M.list().some(function (x) { return x.id === 'lookslib'; }) ? M.need('lookslib') : Promise.reject(new Error('no looks'));
    return lib.then(function () {
      var K = LE.looks;
      if (!K || !K.has || !K.has(id) || !LE.fxBoot || !LE.fxBoot.load) throw new Error('no look');
      var scene = global.LEStudio && LEStudio.scene;
      return Promise.resolve(LE.fxBoot.load(scene)).then(function (FX) {
        var box = { w: src.width, h: src.height };
        var ents = K.entries(id, { box: box });
        return Promise.resolve(FX.needs ? FX.needs(ents) : null).then(function () { return FX.apply(src, { fx: ents, box: box, preview: true }); });
      });
    });
  }
  /* "gradient:<preset id>" (gradients.json): the ready-made rich gradient, drawn live by le-gradients.js. */
  function renderGradient(id) {
    var boot = LE.gradBoot;
    if (!boot || !boot.load) return Promise.reject(new Error('no gradients'));
    return boot.load(null).then(function (G) {
      var p = G && G.preset ? G.preset(id) : null;
      if (!p) throw new Error('no gradient');
      return G.canvasAsync(p.spec, 360, 240);
    }).then(function (cv) {
      var o = d.createElement('canvas'); o.width = cv.width; o.height = cv.height;
      o.getContext('2d').drawImage(cv, 0, 0);
      return { before: null, after: o.toDataURL('image/jpeg', 0.9), split: false };
    });
  }
  function renderDemo(demo) {
    if (demoCache[demo]) return demoCache[demo];
    var gm = /^\s*gradient:([\w-]{1,60})\s*$/.exec(String(demo));
    if (gm) { demoCache[demo] = renderGradient(gm[1]); return demoCache[demo]; }
    demoCache[demo] = sampleCanvas().then(function (src) {
      if (!beforeUrl) beforeUrl = src.toDataURL('image/jpeg', 0.86);
      var look = lookId(demo);
      if (look) return renderLook(src, look).then(function (cv) { return { before: beforeUrl, after: cv.toDataURL('image/jpeg', 0.86), split: true }; });
      var plan = demoSteps(demo);
      var run = plan.steps.length && LE.applySteps ? LE.applySteps(src, plan.steps).then(function (r) { return r.canvas; }) : Promise.resolve(src);
      return run.then(function (cv) {
        if (plan.css) {
          var o = d.createElement('canvas'); o.width = cv.width; o.height = cv.height;
          var x = o.getContext('2d'); x.filter = plan.css; x.drawImage(cv, 0, 0); cv = o;
        }
        if (cv === src && !plan.css) throw new Error('no demo');
        return { before: beforeUrl, after: cv.toDataURL('image/jpeg', 0.86), split: true };
      });
    });   /* a failure stays cached: the card shows text or still pictures, without asking again */
    return demoCache[demo];
  }
  /* The pictures for an entry: live (demo), prerendered (before/after), or none. */
  function pictures(e) {
    if (e.demo) return renderDemo(e.demo).catch(function () { return still(e); });
    return Promise.resolve(still(e));
  }
  function still(e) {
    var b = imgUrl(e.before), a = imgUrl(e.after);
    if (!a) return null;
    return { before: b, after: a, split: false };
  }

  /* ---------------------------------------------------------------- The "i" on options */
  var descs = null;
  function descBox() {
    if (descs && descs.isConnected) return descs;
    descs = el('div', 'le-sr', null, { id: 'le-help-descs', 'aria-hidden': 'false' });
    d.body.appendChild(descs);
    return descs;
  }
  /* One description per text, shared by every option that says the same (a gallery of 120 template cards has one, not 120):
     fewer nodes, and nothing to sweep one by one. */
  var srByText = {};
  function srFor(text) {
    var sr = Object.prototype.hasOwnProperty.call(srByText, text) ? srByText[text] : null;
    if (!sr || !sr.isConnected) { sr = el('span', 'le-help-sr', null, { id: nid('le-help-sr-') }); sr.textContent = text; descBox().appendChild(sr); srByText[text] = sr; }
    return sr;
  }
  /* Descriptions of options that left the page are dropped with the next scan: one pass over the options that still
     point at one (not one document query per description). */
  function sweepDescs() {
    if (!descs || !descs.firstChild) return;
    var used = {};
    [].forEach.call(d.querySelectorAll('[aria-describedby]'), function (n) { n.getAttribute('aria-describedby').split(/\s+/).forEach(function (x) { used[x] = 1; }); });
    [].slice.call(descs.children).forEach(function (s) {
      if (used[s.id]) return;
      descs.removeChild(s);
      if (srByText[s.textContent] === s) delete srByText[s.textContent];
    });
  }
  function isControl(n) { return /^(BUTTON|A|SUMMARY|LABEL|INPUT|SELECT|TEXTAREA|OUTPUT)$/.test(n.tagName) || /^(button|tab|switch|radio|checkbox|option|menuitem)$/.test(n.getAttribute('role') || ''); }
  /* A title of the wrapper itself: it has words, and no button, link or switch of the wrapper's sits around it. */
  function ownTitle(n, host) {
    if (!/\S/.test(n.textContent || '')) return false;
    for (var p = n; p && p !== host; p = p.parentElement) {
      if (/^(BUTTON|A|SUMMARY|SELECT|TEXTAREA)$/.test(p.tagName) || /^(button|tab|switch|menuitem|option|checkbox|radio)$/.test(p.getAttribute('role') || '')) return false;
    }
    return true;
  }
  /* The text field of a search wrapper (.sx-search, .ps-search, role=search or a wrapper around one search input). */
  function searchOf(host) {
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON|LABEL|SUMMARY)$/.test(host.tagName)) return null;
    var inputs = host.querySelectorAll('input:not([type="hidden"]), textarea, select');
    if (inputs.length !== 1) return null;
    var f = inputs[0];
    var isSearch = f.type === 'search' || /(^|\s)(sx|ps|tpg|lsg|tl)?-?search\b/.test(host.className) || host.getAttribute('role') === 'search';
    if (!isSearch) return null;
    return host.querySelectorAll('button:not(.le-help-i), [role="button"]').length > 1 ? null : f;
  }
  /* The inline "i" goes after the title's last word and travels with it: the word and the "i" never part over two lines,
     and in a title stacked over a note (a grid of title, <small>) it follows the title, not the note. */
  function attachInline(lab, i) {
    var nb = lab.querySelector(':scope > .le-help-nb');
    if (!nb) {
      var t = null;
      for (var n = lab.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { t = n; break; }
      var m = t && /^([\s\S]*?)(\S+)(\s*)$/.exec(t.nodeValue);
      if (!m) { lab.appendChild(i); return; }
      nb = el('span', 'le-help-nb');
      nb.textContent = m[2];
      t.nodeValue = m[1];
      t.parentNode.insertBefore(nb, t.nextSibling);
      if (m[3]) nb.parentNode.insertBefore(d.createTextNode(m[3]), nb.nextSibling);
    }
    nb.appendChild(i);
  }
  function decorate(host) {
    var id = host.getAttribute('data-le-help');
    var e = entry(id);
    if (!e) return;
    if (host.__leHelp === id && host.querySelector('.le-help-i')) return;
    var old = host.querySelector(':scope > .le-help-i, :scope .le-help-i[data-for="' + (host.__leHelpUid || '-') + '"]');
    if (old) old.parentNode.removeChild(old);
    host.__leHelp = id;
    host.__leHelpUid = host.__leHelpUid || nid('h');
    host.classList.add('le-help-host');
    var at = host.getAttribute('data-le-help-at');
    var interactive = isControl(host);
    var i;
    var chip = interactive && isChip(host);
    if (interactive) {
      /* Inside a button the "i" is a picture, not a second button: the option says what it is through aria-describedby,
         and ? or F1 opens the explanation from the keyboard. */
      i = el('span', 'le-help-i', ICON.info, { 'aria-hidden': 'true', 'data-for': host.__leHelpUid });
      /* The description lives outside the option, so it is not read as part of the option's name. */
      var prevSr = host.__leHelpSr;
      var sr = srFor((e.short || e.title) + (chip ? ' Press Shift F10 or question mark for more.' : ' Press question mark for more.'));
      host.__leHelpSr = sr;
      var desc = (host.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== sr.id && !(prevSr && x === prevSr.id); });
      desc.push(sr.id);
      host.setAttribute('aria-describedby', desc.join(' '));
      if (!at) at = host.tagName === 'SUMMARY' || host.tagName === 'LABEL' ? 'inline' : 'corner';
      /* A filled (primary) button carries no "i": on the fill it read as a stray white dot. Pause, ? and F1 still explain. */
      if (host.matches && host.matches('.btn-primary, .btn-gold, .is-primary')) at = 'none';
      /* A text field cannot hold one either (a search field included). */
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(host.tagName)) at = 'none';
      /* A chip carries no "i" either: in a small pill it sat on the label or on the chip's own × (a filter that is on).
         Its explanation opens on right-click, a long press, Shift+F10 or the menu key (openInfo below), and ? or F1. */
      if (chip) { at = 'none'; host.classList.add('le-help-chip'); if (host.getAttribute('data-le-help-at') !== 'none') host.setAttribute('data-le-help-at', 'none'); }
    } else {
      i = el('button', 'le-help-i', ICON.info, { type: 'button', 'aria-label': 'About ' + e.title, 'data-for': host.__leHelpUid, 'aria-haspopup': 'dialog' });
      if (!at) at = searchOf(host) ? 'field' : 'inline';
    }
    /* Inline "i" for a wrapper (a card, a list): its title must be words of its own, not text inside one of its controls
       (an "i" button inside a button or a switch is invalid markup and takes that control's clicks). A wrapper whose only
       titles are inside its controls (cards, chip rows, a list) goes quiet, like "none": its controls already say what
       they are. A wrapper with no title at all keeps the "i" at its end, as before. */
    var lab = null;
    /* A search field: the "i" sits inside the field's trailing edge, never on a line of its own. */
    if (!interactive && !at && searchOf(host)) at = 'field';
    if (!interactive && at === 'inline') {
      var cands = host.querySelectorAll('.le-fold-t, .sx-slider-row > label, .ps-slider-head > span, .sx-sec-head h3, .ps-sec-title, h3, h4, label > span:not(.ps-toggle-ui):not(.sx-toggle-ui), label, b, strong');
      for (var k = 0; k < cands.length && !lab; k++) if (ownTitle(cands[k], host)) lab = cands[k];
      /* No title of its own (a row of chips, a list, a grid): an "i" at its end would land on a line of its own, so the
         wrapper goes quiet; its controls say what they are, a pause over it shows the card, ? or F1 the dialog. */
      if (!lab) { at = 'none'; host.__leHelpAuto = true; host.setAttribute('data-le-help-at', 'none'); }
    }
    /* A search field carries no "i" inside it (panel kit, spec 6.2): its help id stays on the field, a pause over it shows
       the card and ? or F1 the dialog. */
    if (at === 'field') at = 'none';
    /* "none": a dense tool strip. No visible "i": a pause over the option shows the card, ? or F1 opens the dialog. */
    if (at === 'none') { host.__leHelpQuiet = true; return; }
    i.classList.add(at === 'corner' ? 'is-corner' : 'is-inline');
    if (at === 'corner') {
      /* Whether the option needs position: relative is read once per scan, after every write (corners() below): a read
         here, between writes, cost one full style pass per option (seconds for a gallery of cards). */
      cornerQ.push(host);
      host.appendChild(i);
    } else {
      /* Inline: after the option's own label (a slider's label, a toggle's text, a section title). */
      if (interactive) lab = host.querySelector('.le-fold-t, .sx-slider-row > label, .ps-slider-head > span, .sx-sec-head h3, .ps-sec-title, h3, h4, label > span:not(.ps-toggle-ui):not(.sx-toggle-ui), label, b, strong');
      if (host.tagName === 'SUMMARY' || host.tagName === 'LABEL') lab = host.querySelector('.le-fold-t') || host.querySelector('span:not(.le-fold-n):not(.le-fold-chev):not(.le-help-sr):not(.le-fold-head):not(.le-fold-tw):not([class*="toggle-ui"])') || null;
      /* A card's title shortens with an ellipsis: its "i" follows it rather than being cut off inside it. */
      if (lab && lab.classList.contains('le-fold-t') && lab.parentNode && lab.parentNode.classList.contains('le-fold-tw')) lab.parentNode.insertBefore(i, lab.nextSibling);
      else if (lab && lab !== host && !/^(INPUT|SELECT|TEXTAREA)$/.test(lab.tagName)) attachInline(lab, i);
      else host.appendChild(i);
    }
    i.__leHost = host;
  }
  function hostOf(i) {
    if (i.__leHost && i.__leHost.isConnected) return i.__leHost;
    return i.closest('[data-le-help]');
  }

  /* ---------------------------------------------------------------- Hover card */
  var card = null, cardFor = null, showT = 0, hideT = 0, token = 0;
  function cardNode() {
    if (card) return card;
    card = el('div', 'le-help-card', null, { role: 'tooltip', id: 'le-help-card', hidden: '' });
    d.body.appendChild(card);
    card.addEventListener('pointerenter', function () { clearTimeout(hideT); });
    card.addEventListener('pointerleave', function () { scheduleHide(); });
    return card;
  }
  function mediaHtml(p, big) {
    if (!p) return '';
    if (p.split) {
      return '<div class="le-help-media is-split' + (big ? ' is-big' : '') + '" style="--split:50%"><img class="le-help-b" alt="" src="' + esc(p.before) + '"><img class="le-help-a" alt="" src="' + esc(p.after) + '">' +
        '<span class="le-help-tag is-b">Before</span><span class="le-help-tag is-a">After</span><span class="le-help-rule" aria-hidden="true"></span>' +
        (big ? '<input class="le-help-range" type="range" min="0" max="100" value="50" aria-label="Compare before and after">' : '') + '</div>';
    }
    return '<div class="le-help-media is-pair' + (big ? ' is-big' : '') + '">' + (p.before ? '<figure><img alt="" src="' + esc(p.before) + '"><figcaption>Before</figcaption></figure>' : '') +
      '<figure><img alt="" src="' + esc(p.after) + '"><figcaption>' + (p.before ? 'After' : 'Example') + '</figcaption></figure></div>';
  }
  function placeCard(anchor) {
    var c = cardNode();
    var r = anchor.getBoundingClientRect();
    var vw = global.innerWidth, vh = global.innerHeight;
    var w = c.offsetWidth, h = c.offsetHeight, gap = 10;
    /* Beside the panel when there is room (the panel sits on the left), else below or above the option. */
    var panel = anchor.closest('#sx-panel, #ps-panel, .sx-pop, .ps-pop, aside');
    var pr = panel ? panel.getBoundingClientRect() : r;
    var x, y, side;
    if (pr.right + gap + w <= vw - 8 && panel) { x = pr.right + gap; y = r.top + r.height / 2 - h / 2; side = 'right'; }
    else if (r.left - gap - w >= 8) { x = r.left - gap - w; y = r.top + r.height / 2 - h / 2; side = 'left'; }
    else { x = r.left + r.width / 2 - w / 2; y = r.bottom + gap; side = 'below'; if (y + h > vh - 8) { y = r.top - gap - h; side = 'above'; } }
    x = Math.max(8, Math.min(vw - w - 8, x));
    y = Math.max(8, Math.min(vh - h - 8, y));
    c.style.left = Math.round(x) + 'px';
    c.style.top = Math.round(y) + 'px';
    c.setAttribute('data-side', side);
  }
  /* Info tips off (the studio's app menu or Settings: <html data-le-tips="off">): no "i" and no card on a pause.
     ? and F1 still open the full explanation. */
  function tipsOff() { return d.documentElement.getAttribute('data-le-tips') === 'off'; }
  function showCard(host, anchor, viaKey) {
    if (tipsOff()) return;
    var e = entry(host.getAttribute('data-le-help'));
    if (!e) return;
    clearTimeout(hideT);
    var c = cardNode();
    var my = ++token;
    cardFor = host;
    c.innerHTML = '<div class="le-help-media-slot">' + (e.demo || e.after ? '<div class="le-help-media is-wait"><span class="skel"></span></div>' : '') + '</div>' +
      '<div class="le-help-text"><strong>' + esc(e.title) + '</strong>' + (e.short ? '<p>' + esc(e.short) + '</p>' : '') +
      '<small>' + (host.classList.contains('le-help-chip') ? (touchOnly() ? 'Press and hold for more' : d.activeElement === host && viaKey ? 'Press Shift+F10 for more' : 'Right-click for more') : viaKey && !touchOnly() ? 'Press ? for the full explanation' : (touchOnly() ? 'Tap the i for the full explanation' : 'Click the i for the full explanation')) + '</small></div>';
    c.hidden = false;
    c.classList.remove('is-in');
    placeCard(anchor);
    void c.offsetWidth;
    c.classList.add('is-in');
    var a = host.querySelector('.le-help-i');
    if (a && a.tagName === 'BUTTON') a.setAttribute('aria-describedby', 'le-help-card');
    if (e.demo || e.after) {
      pictures(e).then(function (p) {
        if (my !== token || c.hidden) return;   /* left before it was ready: the result stays cached for next time */
        var slot = c.querySelector('.le-help-media-slot');
        if (!slot) return;
        slot.innerHTML = mediaHtml(p, false);
        placeCard(anchor);
      });
    }
  }
  function hideCard() {
    clearTimeout(showT); clearTimeout(hideT);
    token++;
    cardFor = null;
    if (card && !card.hidden) { card.classList.remove('is-in'); card.hidden = true; }
  }
  function scheduleHide() { clearTimeout(showT); clearTimeout(hideT); hideT = setTimeout(hideCard, 140); }

  /* ---------------------------------------------------------------- Dialog */
  var modal = null, lastFocus = null;
  function openModal(host) {
    var id = host && host.getAttribute('data-le-help');
    var e = entry(id);
    if (!e) return;
    hideCard();
    closeModal(true);
    lastFocus = d.activeElement && d.activeElement !== d.body ? d.activeElement : host;
    var titleId = nid('le-help-t-');
    modal = el('div', 'le-help-modal', null, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, 'data-help-id': id });
    var canTry = !!host.isConnected && !host.closest('[hidden]') && !host.hasAttribute('disabled') && host.getAttribute('aria-disabled') !== 'true';
    modal.innerHTML = '<div class="le-help-scrim" data-close></div>' +
      '<div class="le-help-sheet" tabindex="-1">' +
      '<div class="le-help-grab" aria-hidden="true"></div>' +
      '<header class="le-help-head"><h2 id="' + titleId + '">' + esc(e.title) + '</h2><button type="button" class="le-help-x" data-close aria-label="Close">' + ICON.close + '</button></header>' +
      '<div class="le-help-body">' +
      '<div class="le-help-media-slot">' + (e.demo || e.after ? '<div class="le-help-media is-big is-wait"><span class="skel"></span></div>' : '') + '</div>' +
      (e.short ? '<p class="le-help-lead">' + esc(e.short) + '</p>' : '') +
      (e.long ? e.long.split(/\n+/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') : '') +
      (e.where.length ? '<h3>Where to use it</h3><ul class="le-help-where">' + e.where.map(function (w) { return '<li>' + ICON.check + '<span>' + esc(w) + '</span></li>'; }).join('') + '</ul>' : '') +
      (e.tip ? '<p class="le-help-tip"><b>Tip</b> ' + esc(e.tip) + '</p>' : '') +
      '</div>' +
      '<footer class="le-help-foot">' + '<button type="button" class="btn le-help-close" data-close>Close</button>' +
      (canTry ? '<button type="button" class="btn btn-primary le-help-try">Try it</button>' : '') + '</footer>' +
      '</div>';
    d.body.appendChild(modal);
    d.documentElement.classList.add('le-help-open');
    var sheet = modal.querySelector('.le-help-sheet');
    modal.addEventListener('click', function (ev) { if (ev.target.closest('[data-close]')) closeModal(); });
    modal.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeModal(); return; }
      if (ev.key === 'Tab') {
        var f = [].filter.call(modal.querySelectorAll('button, input, [href], [tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && (d.activeElement === first || d.activeElement === sheet)) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && d.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    dragSheet(modal, sheet);
    var tryBtn = modal.querySelector('.le-help-try');
    if (tryBtn) tryBtn.addEventListener('click', function () { closeModal(true); tryIt(host, id); });
    requestAnimationFrame(function () { if (modal) modal.classList.add('is-in'); });
    var focusTo = modal.querySelector('.le-help-try') || modal.querySelector('.le-help-x');
    setTimeout(function () { if (focusTo && modal && modal.contains(focusTo)) focusTo.focus({ preventScroll: true }); }, 30);
    if (e.demo || e.after) {
      pictures(e).then(function (p) {
        if (!modal || modal.getAttribute('data-help-id') !== id) return;
        var slot = modal.querySelector('.le-help-media-slot');
        slot.innerHTML = mediaHtml(p, true);
        var r = slot.querySelector('.le-help-range'), m = slot.querySelector('.le-help-media');
        if (r && m) r.addEventListener('input', function () { m.style.setProperty('--split', r.value + '%'); });
      });
    }
    global.dispatchEvent(new CustomEvent('le-help', { detail: { id: id, open: true } }));
  }
  /* Phones show the dialog as a bottom sheet with a grab handle. With LE.motion (le-motion.js) it moves like the studio's
     sheets: from the handle and the header always, from the text by the iOS and Android rules (LE.motion.grab); it rests at
     its own height, at a peek when that is tall, or at full height; pulled or flicked down it closes. */
  function dragSheet(m, sh) {
    var M = global.LE && global.LE.motion;
    if (!M || !M.sheet || !M.grab || !global.matchMedia) return;
    var mq = global.matchMedia('(max-width: 640px)'), at = 'half', drv = null;
    function sizes() {
      var hs = sh.style.height, ms = sh.style.maxHeight, vh = global.innerHeight;
      sh.style.height = ''; sh.style.maxHeight = '';
      var nat = sh.offsetHeight;
      sh.style.height = hs; sh.style.maxHeight = ms;
      var full = vh - 8, half = Math.min(nat, full), out = { half: half };
      if (full > half + 24) out.full = full;
      if (half > vh * 0.3 + 64) out.peek = Math.round(vh * 0.3);
      return out;
    }
    drv = M.sheet(sh, { onRest: function (px) { if (px && at === 'half') { sh.style.height = ''; sh.style.maxHeight = ''; drv.forget(); } } });
    M.grab({
      sheet: drv, handles: [sh.querySelector('.le-help-grab'), sh.querySelector('.le-help-head')], host: sh, body: sh.querySelector('.le-help-body'),
      on: function () { return mq.matches && modal === m; },
      sizes: sizes, at: function () { return at; },
      shown: function () { if (!drv.moving()) drv.forget(); return drv.visible(); },
      begin: function () { sh.style.maxHeight = 'none'; },
      go: function (name, fl) { var s = sizes(); at = name; sh.style.maxHeight = 'none'; drv.snap(s[name] || s.half, { velocity: fl.velocity }); },
      close: function (fl) { drv.snap(0, { velocity: fl.velocity, done: function () { if (modal === m) closeModal(); } }); }
    });
  }
  function closeModal(silent) {
    if (!modal) return;
    var m = modal;
    modal = null;
    d.documentElement.classList.remove('le-help-open');
    if (reduced() || silent) m.parentNode && m.parentNode.removeChild(m);
    else { m.classList.remove('is-in'); m.classList.add('is-out'); setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 200); }
    /* the focus goes back to the "i" that opened it: that is not a person asking for the short card again (on a phone the
       card stayed over the panel after Close, with nothing to take it away) */
    if (!silent && lastFocus && lastFocus.isConnected) { backAt = Date.now(); try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    lastFocus = null;
    global.dispatchEvent(new CustomEvent('le-help', { detail: { open: false } }));
  }
  /* Try it: the option itself, as if it had been chosen (a slider gets focus, a fold opens, a button is pressed). */
  function tryIt(host, id) {
    if (!host || !host.isConnected) host = d.querySelector('[data-le-help="' + (global.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!host) return;
    reveal(host);
    try { host.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) {}
    var target = host.matches('input, select, textarea') ? host : isControl(host) ? host : (host.querySelector('input[type="range"]') || host.querySelector('select, input, textarea, button:not(.le-help-i)'));   /* a slider row: the track, not its value field */
    if (!target) return;
    if (target.tagName === 'INPUT' && target.type === 'range' || /^(SELECT|TEXTAREA)$/.test(target.tagName) || target.tagName === 'INPUT' && /^(text|number|search)$/.test(target.type)) { target.focus(); return; }
    if (target.tagName === 'SUMMARY') { var det = target.parentElement; if (det && !det.open) target.click(); target.focus(); return; }
    target.focus({ preventScroll: true });
    target.click();
  }

  /* ---------------------------------------------------------------- Events (delegated) */
  function onOver(ev) {
    var i = ev.target.closest && ev.target.closest('.le-help-i');
    /* No hover card on a touch screen: a tap's leftover hover would open it over the controls. */
    if (!i && ev.pointerType !== 'touch' && !touchOnly() && ev.target.closest) {
      var q = ev.target.closest('[data-le-help-at="none"]');
      if (q && q.__leHelpQuiet && !q.__leHelpPressed && cardFor !== q) {
        clearTimeout(hideT); clearTimeout(showT);
        /* not while the button's own menu is open: the card would sit on top of the menu it describes */
        showT = setTimeout(function () { if (q.matches(':hover') && q.getAttribute('aria-expanded') !== 'true') showCard(q, q, true); }, 900);
      }
      return;
    }
    if (!i || ev.pointerType === 'touch') return;
    var host = hostOf(i);
    if (!host) return;
    clearTimeout(hideT); clearTimeout(showT);
    if (cardFor === host && card && !card.hidden) return;
    showT = setTimeout(function () { showCard(host, i, false); }, cardFor ? 0 : 120);
  }
  function onOut(ev) {
    var i = ev.target.closest && ev.target.closest('.le-help-i');
    if (!i) {
      var q = ev.target.closest && ev.target.closest('[data-le-help-at="none"]');
      if (q && !(ev.relatedTarget && q.contains(ev.relatedTarget))) { q.__leHelpPressed = false; clearTimeout(showT); if (cardFor === q) scheduleHide(); }
      return;
    }
    var to = ev.relatedTarget;
    if (to && (to === card || (card && card.contains(to)) || i.contains(to))) return;
    scheduleHide();
  }
  function onDown(ev) {
    /* A pressed button has done its job: its quiet card stays away until the pointer leaves (it covered the panel just opened). */
    var q0 = ev.target.closest && ev.target.closest('[data-le-help-at="none"]');
    if (q0) { q0.__leHelpPressed = true; clearTimeout(showT); if (cardFor === q0) hideCard(); }
    var i = ev.target.closest && ev.target.closest('.le-help-i');
    if (!i) return;
    if (ev.type !== 'touchstart' && ev.pointerType !== 'touch') ev.stopPropagation();   /* not a drag of the tile; a finger that lands here can still pull the sheet */
    if (ev.type !== 'pointerdown' || ev.pointerType !== 'mouse') return;
  }
  function onClick(ev) {
    var i = ev.target.closest && ev.target.closest('.le-help-i');
    if (!i) return;
    ev.preventDefault();
    ev.stopPropagation();
    var host = hostOf(i);
    if (host) openModal(host);
  }
  var focusT = 0, keyAt = 0;
  /* A card opens on focus only when the person moved there with the keyboard, never because a script focused a field
     (a form opening, a step changing): it would sit over the field or heading they are about to use. */
  d.addEventListener('keydown', function () { keyAt = Date.now(); }, true);
  var backAt = 0;
  function onFocus(ev) {
    var t = ev.target;
    clearTimeout(focusT);
    if (Date.now() - backAt < 400) return;
    if (!(t && t.classList && t.classList.contains('le-help-i')) && Date.now() - keyAt > 1000) return;
    if (!t || !t.closest) return;
    if (t.classList && t.classList.contains('le-help-i')) { var h0 = hostOf(t); if (h0) showCard(h0, t, false); return; }
    var host = t.getAttribute && t.hasAttribute('data-le-help') ? t : null;
    if (!host || !entry(host.getAttribute('data-le-help'))) { if (cardFor) scheduleHide(); return; }
    var vis = true;
    try { vis = t.matches(':focus-visible'); } catch (e) {}
    if (!vis) return;
    focusT = setTimeout(function () { if (d.activeElement === host) showCard(host, host.querySelector('.le-help-i') || host, true); }, 700);
  }
  function onBlur(ev) {
    clearTimeout(focusT);
    var t = ev.target;
    if (cardFor && t && (t === cardFor || (t.classList && t.classList.contains('le-help-i')))) scheduleHide();
  }
  function onKey(ev) {
    /* Escape belongs to the dialog first (the studios close panels on Escape in their own capture handlers). */
    if (modal) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeModal(); } return; }
    var t = d.activeElement;
    if (!t || !t.closest) return;
    if (ev.key === 'Escape' && card && !card.hidden) { hideCard(); return; }
    if (ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey)) {
      var ch = chipHost(t);
      if (ch) { ev.preventDefault(); ev.stopPropagation(); openInfo(ch, true); }
      return;
    }
    if (!(ev.key === '?' || ev.key === 'F1')) return;
    if (/^(INPUT|TEXTAREA)$/.test(t.tagName) && ev.key === '?' && t.type !== 'range' && t.type !== 'checkbox') return;
    if (t.isContentEditable) return;
    var host = t.closest('[data-le-help]');
    if (!host || !entry(host.getAttribute('data-le-help'))) return;
    ev.preventDefault();
    ev.stopPropagation();
    openModal(host);
  }

  /* ---------------------------------------------------------------- Chips: the explanation on right-click
     Chips (filter pills, category rows) carry no "i". A right-click, a long press on touch, Shift+F10 or the menu key opens a
     small popover beside the chip with the option's name, its one-line explanation and "Learn more" (the full dialog).
     It uses the panel kit's popover (LE.pk.popover) where the page has it, else the dialog opens straight away. */
  var CHIPS = '.pk-chip, .sx-chip, .ps-chip, .tpg-chip, .wfk-chip, .ls-chip, .tl-mood, .chip';
  function isChip(n) { return !!(n && n.matches && n.matches(CHIPS)); }
  function chipHost(t) {
    var h = t && t.closest ? t.closest('[data-le-help]') : null;
    return h && isChip(h) && entry(h.getAttribute('data-le-help')) ? h : null;
  }
  var info = { at: 0, pop: null, host: null, lp: null, eatClick: 0 };
  function openInfo(host, viaKey) {
    var e = entry(host.getAttribute('data-le-help'));
    if (!e) return false;
    if (Date.now() - info.at < 450 && info.host === host && info.pop) return true;   /* a long press also fires contextmenu on Android */
    info.at = Date.now();
    clearTimeout(showT); hideCard();
    var pk = LE.pk;
    if (!pk || typeof pk.popover !== 'function') { openModal(host); return true; }
    var box = el('div', 'le-help-info', null, { 'data-help-id': host.getAttribute('data-le-help') });
    box.innerHTML = (e.short ? '<p class="le-help-info-tx">' + esc(e.short) + '</p>' : '') +
      '<button type="button" class="pk-menu-row le-help-info-more">' + ICON.info + '<span>Learn more</span><kbd>?</kbd></button>';
    var hadExp = host.hasAttribute('aria-expanded');
    var p = pk.popover(host, box, { title: e.title, menu: false, onClose: function () {
      if (!hadExp) host.removeAttribute('aria-expanded');   /* a filter chip is not a menu button */
      if (info.pop && info.pop.el === p.el) { info.pop = null; info.host = null; }
    } });
    p.el.classList.add('le-help-info-pop');
    var dlg = host.closest('dialog[open]');
    if (dlg) dlg.appendChild(p.el);   /* a modal dialog sits in the top layer, above anything on <body> */
    info.pop = p; info.host = host;
    box.querySelector('.le-help-info-more').addEventListener('click', function () { p.close(); openModal(host); });
    if (!viaKey) { try { p.el.focus({ preventScroll: true }); } catch (x) {} }
    global.dispatchEvent(new CustomEvent('le-help-info', { detail: { id: host.getAttribute('data-le-help') } }));
    return true;
  }
  function onContext(ev) {
    var h = chipHost(ev.target);
    if (!h || ev.defaultPrevented) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (info.lp) { lpCancel(); info.eatClick = Date.now(); }   /* Android: the long press arrives as contextmenu */
    openInfo(h, false);
  }
  /* Long press (iOS Safari fires no contextmenu): 500 ms without moving. The lift that follows is not a tap on the chip. */
  function lpCancel() { if (info.lp) { clearTimeout(info.lp.t); info.lp = null; } }
  function onChipDown(ev) {
    if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return;
    lpCancel();
    var h = chipHost(ev.target);
    if (!h) return;
    var x = ev.clientX, y = ev.clientY;
    info.lp = { x: x, y: y, t: setTimeout(function () {
      info.lp = null;
      if (!h.isConnected) return;
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
      info.eatClick = Date.now();
      openInfo(h, false);
    }, 500) };
  }
  function onChipMove(ev) { if (info.lp && Math.abs(ev.clientX - info.lp.x) + Math.abs(ev.clientY - info.lp.y) > 10) lpCancel(); }
  function onChipClick(ev) {
    if (!info.eatClick || Date.now() - info.eatClick > 800) return;
    if (!chipHost(ev.target)) return;
    info.eatClick = 0;
    ev.preventDefault();
    ev.stopPropagation();
  }

  /* ---------------------------------------------------------------- Scanning */
  function scanOne(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('details.le-fold')) enhanceFold(root);
    [].forEach.call(root.querySelectorAll('details.le-fold'), enhanceFold);
    if (root.matches && root.matches('[data-le-help]')) decorate(root);
    [].forEach.call(root.querySelectorAll('[data-le-help]'), decorate);
  }
  /* Corner "i"s: all reads first, then all writes (one style pass for the whole scan). */
  var cornerQ = [];
  function corners() {
    if (!cornerQ.length) return;
    var q = cornerQ; cornerQ = [];
    var flat = q.map(function (h) { return h.isConnected && getComputedStyle(h).position === 'static'; });
    q.forEach(function (h, k) { if (flat[k]) h.classList.add('le-help-rel'); });
  }
  function scan(root) { scanOne(root); corners(); }
  var pending = [], dirtyFolds = [], raf = 0;
  function flush() {
    raf = 0;
    var list = pending; pending = [];
    /* A node inside another queued node is scanned with it. */
    var set = new Set(list);
    list.forEach(function (n) {
      if (!n.isConnected) return;
      for (var p = n.parentNode; p; p = p.parentNode) if (set.has(p)) return;
      scanOne(n);
    });
    corners();
    var folds = dirtyFolds; dirtyFolds = [];
    folds.forEach(function (f) { if (f.isConnected && f.__leFold) setCount(f); });
    if (cardFor && !cardFor.isConnected) hideCard();
    if (list.length) markAll();
    clearTimeout(sweepT); sweepT = setTimeout(sweepDescs, 2000);
  }
  var sweepT = 0;
  function queue(n) { pending.push(n); if (!raf) raf = requestAnimationFrame(flush); }
  function watch() {
    if (mo || !global.MutationObserver) return;
    mo = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        var t = r.target;
        if (t.nodeType !== 1 || (t.closest && t.closest('.le-help-card, .le-help-modal, canvas, #sx-scene, #pv-stack, .pv-page'))) continue;
        for (var j = 0; j < r.addedNodes.length; j++) {
          var n = r.addedNodes[j];
          if (n.nodeType === 1 && !(n.classList && (n.classList.contains('le-help-i') || n.classList.contains('le-fold-n') || n.classList.contains('le-help-sr')))) queue(n);
        }
        var f = t.closest && t.closest('details.le-fold');
        if (f && r.addedNodes.length && dirtyFolds.indexOf(f) < 0) { dirtyFolds.push(f); if (!raf) raf = requestAnimationFrame(flush); }
      }
    });
    mo.observe(d.body, { childList: true, subtree: true });
  }

  /* Rows that scroll sideways (chip rows, tab strips) fade at the edge that has more, in both studios. */
  var SCROLLERS = '.tpg-chips, .ps-chips-scroll, .sx-chips.is-scroll, .sx-tabs-row, .sx-cg-chips, .sx-stock-provs, .sx-rep-tabs, .pk-chips.is-scroll';
  function markScroller(n) {
    var more = n.scrollWidth > n.clientWidth + 2;
    n.classList.toggle('sx-fade-r', more && n.scrollLeft + n.clientWidth < n.scrollWidth - 2);
    n.classList.toggle('sx-fade-l', more && n.scrollLeft > 2);
  }
  var markT = 0;
  function markAll() { clearTimeout(markT); markT = setTimeout(function () { [].forEach.call(d.querySelectorAll(SCROLLERS), markScroller); }, 120); }

  function init(o) {
    if (started) return api;
    started = true;
    Object.assign(opts, o || {});
    d.documentElement.classList.add('le-panelux');
    try { if (localStorage.getItem('le-help-tips') === '0') d.documentElement.setAttribute('data-le-tips', 'off'); } catch (e) {}
    global.addEventListener('le-tips', function () { if (tipsOff() && card && !card.hidden) hideCard(); });
    d.addEventListener('pointerover', onOver, true);
    d.addEventListener('pointerout', onOut, true);
    d.addEventListener('pointerdown', onDown, true);
    d.addEventListener('mousedown', onDown, true);
    d.addEventListener('touchstart', onDown, { capture: true, passive: true });
    d.addEventListener('click', onClick, true);
    d.addEventListener('contextmenu', onContext, true);
    d.addEventListener('pointerdown', onChipDown, true);
    d.addEventListener('pointermove', onChipMove, true);
    d.addEventListener('pointerup', lpCancel, true);
    d.addEventListener('pointercancel', lpCancel, true);
    d.addEventListener('click', onChipClick, true);
    d.addEventListener('focusin', onFocus, true);
    d.addEventListener('focusout', onBlur, true);
    global.addEventListener('keydown', onKey, true);
    global.addEventListener('scroll', function () { if (card && !card.hidden) hideCard(); }, true);
    global.addEventListener('resize', function () { if (card && !card.hidden) hideCard(); markAll(); });
    d.addEventListener('scroll', function (e) { var n = e.target; if (n && n.matches && n.matches(SCROLLERS)) markScroller(n); }, true);
    d.addEventListener('le-panel-resize', markAll);
    scan(d.body);
    markAll();
    watch();
    /* The explainers' words load once the page has gone quiet: no file of its own finished for 2 s (at most 20 s), then at
       the next idle moment. Asked for sooner (an "i" opened, a search), they load at once. Loading them as soon as this
       module ran held a slow link just as Expert mode and deep links fetched their own files. */
    var idle = global.requestIdleCallback || function (f) { return setTimeout(f, 200); };
    (function () {
      var fired = false, t = 0, cap = 0, po = null;
      var go = function () {
        if (fired) return;
        fired = true;
        clearTimeout(t); clearTimeout(cap);
        if (po) try { po.disconnect(); } catch (e) {}
        idle(function () { loadHelp(); }, { timeout: 2500 });
      };
      var arm = function () { if (fired) return; clearTimeout(t); t = setTimeout(go, 2000); };
      cap = setTimeout(go, 20000);
      try { po = new PerformanceObserver(arm); po.observe({ type: 'resource' }); } catch (e) { po = null; }
      /* someone using the page wants the "i" marks: the first tap or key starts them at once */
      var use = function () {
        d.removeEventListener('pointerdown', use, true); d.removeEventListener('keydown', use, true);
        if (fired) return;
        fired = true;
        clearTimeout(t); clearTimeout(cap);
        if (po) try { po.disconnect(); } catch (e) {}
        loadHelp();   /* at once: the person may hover a button for its card in a moment */
      };
      d.addEventListener('pointerdown', use, true);
      d.addEventListener('keydown', use, true);
      arm();
    })();
    return api;
  }

  var api = {
    version: 1,
    init: init,
    scan: scan,
    reveal: reveal,
    ready: function () { return loadHelp(); },
    entry: entry,
    entries: function () { return Object.keys(DATA); },
    register: function (obj) { add(obj); if (started) scan(d.body); },
    open: function (idOrNode) {
      var host = typeof idOrNode === 'string' ? d.querySelector('[data-le-help="' + (global.CSS && CSS.escape ? CSS.escape(idOrNode) : idOrNode) + '"]') : idOrNode;
      return loadHelp().then(function () { if (host) openModal(host); return !!(host && modal); });
    },
    close: function () { closeModal(); },
    demo: function (demo) { return renderDemo(demo); },
    folds: { state: state, remember: remember, open: function (id, open) { var f = d.querySelector('details.le-fold[data-le-fold="' + id + '"]'); if (f) { animate(f, open !== false); remember(id, open !== false); } return !!f; } }
  };
  LE.panelux = api;
  /* It is only ever loaded after the first paint (the loader maps), so it starts at once. */
  if (global.LE_PANELUX_MANUAL !== true) {
    if (d.body) init(); else d.addEventListener('DOMContentLoaded', function () { init(); });
  }
})(window);

/* The help centre (/help/): search on the help home, screen recordings that play while in view, pictures that
   enlarge, the topic list on phones and the "on this page" marker. No network use of its own. */
(function () {
  'use strict';
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || doc).querySelectorAll(s)); };
  var calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var saver = !!(navigator.connection && navigator.connection.saveData);

  /* ---------- Search (help home) ---------- */
  var form = $('[data-hc-search]');
  if (form) {
    var input = $('input', form), count = $('[data-hc-count]'), empty = $('[data-hc-empty]');
    var cards = $$('[data-hc-topics] [data-hc-card]'), topics = $('[data-hc-topics]');
    var extras = $$('[data-hc-featured], [data-hc-topics]');
    /* The same forgiving matching as the header search (assets/js/le-find.js, assets/data/apps.json): everyday words
       ("make my pdf smaller"), plurals, a typo or two. It loads on first use; until then, and if it cannot load, a plain
       word-by-word match on the card text answers. Matches are listed best first in one block above the topics. */
    var FIND = null, loading = false, results = null;
    var cardByHref = {};
    cards.forEach(function (c) { cardByHref[(c.getAttribute('href') || '').replace(/^(\.\.\/)+/, '')] = c; });
    var loadFind = function () {
      if (FIND || loading) return;
      loading = true;
      var go = function () { window.LEFind.load('../').then(function (ix) { FIND = ix; if (input.value.trim()) run(); }).catch(function () { loading = false; }); };
      if (window.LEFind) { go(); return; }
      var s = doc.createElement('script');
      s.src = '../assets/js/le-find.js'; s.onload = go; s.onerror = function () { loading = false; };
      doc.head.appendChild(s);
    };
    var plain = function (words) {
      return cards.filter(function (c) { var hay = c.getAttribute('data-search') || ''; return words.every(function (w) { return hay.indexOf(w) >= 0; }); });
    };
    var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    /* A match as a preview: the guide's first picture, its title, what it covers, and "area · 3 min · 5 steps". */
    var preview = function (e, card) {
      var a = doc.createElement('a');
      a.className = 'hc-row hc-hit';
      a.href = card.getAttribute('href');
      a.innerHTML = '<span class="hc-hit-pic"' + (e.pic ? ' style="background-image:url(&quot;../' + esc(e.pic) + '&quot;)"' : '') + ' aria-hidden="true"></span>' +
        '<span class="hc-row-t">' + esc(e.name) + '</span><span class="hc-row-s">' + esc(e.desc) + '</span><span class="hc-hit-meta">' + esc([e.catName, e.meta].filter(Boolean).join(' · ')) + '</span>';
      return a;
    };
    var pins = [];
    var run = function () {
      var q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean), hits = [];
      pins = [];
      if (words.length) {
        loadFind();
        if (FIND) {
          var r = window.LEFind.search(FIND, q, { limit: 400 });
          pins = r.pins || [];
          r.items.forEach(function (e) { var c = cardByHref[e.href]; if (c) hits.push(e.kind === 'guide' ? preview(e, c) : c); });
        } else hits = plain(words);
      }
      if (!results) {
        results = doc.createElement('section');
        results.className = 'hc-group'; results.hidden = true; results.setAttribute('data-hc-results', '');
        results.innerHTML = '<div class="hc-rows"></div>';
        topics.parentNode.insertBefore(results, topics);
      }
      var box = $('.hc-rows', results);
      box.innerHTML = '';
      /* A subject's own maker first ("gradient": Open Gradient maker), then the guides. */
      pins.forEach(function (p) {
        var a = doc.createElement('a');
        a.className = 'hc-row hc-pin';
        a.href = '../' + p.href;
        a.innerHTML = '<span class="hc-pin-art" aria-hidden="true"></span><span class="hc-row-t">' + esc(p.name) + '</span><span class="hc-row-s">' + esc(p.desc) + '</span>';
        box.appendChild(a);
      });
      hits.forEach(function (c) { var k = c.hasAttribute('data-hc-card') ? c.cloneNode(true) : c; k.hidden = false; k.removeAttribute('data-hc-card'); box.appendChild(k); });
      results.hidden = !hits.length && !pins.length;
      extras.forEach(function (e) { e.hidden = words.length > 0; });
      if (empty) empty.hidden = !words.length || hits.length > 0;
      if (count) count.textContent = words.length ? (hits.length === 1 ? '1 guide matches' : hits.length + ' guides match') : '';
    };
    input.addEventListener('focus', loadFind);
    input.addEventListener('input', run);
    form.addEventListener('submit', function (e) { e.preventDefault(); run(); var first = results && $('a', results); if (first && input.value.trim()) first.focus(); });
    var clear = $('[data-hc-clear]');
    if (clear) clear.addEventListener('click', function () { input.value = ''; run(); input.focus(); });
    try { var q = new URLSearchParams(location.search).get('q'); if (q) { input.value = q; run(); } } catch (e) { /* old browser */ }
    /* "/" and Ctrl+K stay with the site's tool search in the header (assets/js/app.js); Escape clears this field. */
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && input.value) { input.value = ''; run(); } });
  }

  /* A link to a topic (help/#pdf-tools) opens that topic. */
  var openHash = function () { var id = (location.hash || '').slice(1), d = id && doc.getElementById(id); if (d && d.tagName === 'DETAILS') { d.open = true; if (d.scrollIntoView) d.scrollIntoView(); } };
  openHash(); window.addEventListener('hashchange', openHash);

  /* ---------- Topic list on phones ---------- */
  var nav = $('[data-hc-nav]'), toggle = $('[data-hc-nav-toggle]');
  if (nav && toggle) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      $('span', toggle).textContent = open ? 'Hide topics' : (toggle.getAttribute('data-label') || 'Browse help topics');
    });
    var here = $('a[aria-current]', nav);
    if (here && here.scrollIntoView && nav.scrollHeight > nav.clientHeight) { var top = here.offsetTop - nav.clientHeight / 2; if (top > 0) nav.scrollTop = top; }
  }

  /* ---------- Screen recordings ---------- */
  $$('[data-hc-video]').forEach(function (fig) {
    var v = $('video', fig), btn = $('[data-hc-vbtn]', fig);
    if (!v || !btn) return;
    var label = $('span', btn), userPaused = false, seen = false;
    var poster = function () { if (!v.getAttribute('poster') && v.getAttribute('data-poster')) v.setAttribute('poster', v.getAttribute('data-poster')); };
    var paint = function () {
      var on = !v.paused;
      fig.classList.toggle('is-playing', on);
      label.textContent = on ? 'Pause' : 'Play';
      btn.setAttribute('aria-label', (on ? 'Pause' : 'Play') + ' the screen recording');
    };
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    v.removeAttribute('controls');
    btn.hidden = false;
    paint();
    v.addEventListener('play', paint); v.addEventListener('pause', paint);
    btn.addEventListener('click', function () { if (v.paused) { userPaused = false; play(); } else { userPaused = true; v.pause(); } });
    v.addEventListener('click', function () { btn.click(); });
    if (!('IntersectionObserver' in window)) { poster(); return; }
    new IntersectionObserver(function (x, o) { if (x[0].isIntersecting) { poster(); o.disconnect(); } }, { rootMargin: '600px 0px' }).observe(v);
    /* Plays only while on screen; never by itself with reduced motion or data saver. */
    new IntersectionObserver(function (x) {
      seen = x[0].isIntersecting;
      if (seen && !userPaused && !calm && !saver) play();
      else if (!seen && !v.paused) v.pause();
    }, { threshold: 0.4 }).observe(v);
  });

  /* ---------- Pictures enlarge ---------- */
  var box = $('[data-hc-lightbox]');
  if (box && box.showModal) {
    var big = $('img', box), cap = $('p', box), opener = null;
    doc.addEventListener('click', function (e) {
      var z = e.target.closest && e.target.closest('[data-hc-zoom]');
      if (!z) return;
      var img = $('img', z), fc = z.parentNode.querySelector('figcaption');
      big.src = img.currentSrc || img.src; big.alt = img.alt;
      cap.textContent = fc ? fc.textContent : img.alt;
      opener = z;
      box.showModal();
    });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    box.addEventListener('close', function () { if (opener) opener.focus(); opener = null; });
  } else $$('.hc-zoom-tag').forEach(function (t) { t.hidden = true; });

  /* ---------- On this page ---------- */
  var toc = $('[data-hc-toc]');
  if (toc && 'IntersectionObserver' in window) {
    var links = {}, order = [];
    $$('a', toc).forEach(function (a) { var id = a.getAttribute('href').slice(1); links[id] = a; order.push(id); });
    var visible = {};
    var mark = function () {
      var cur = order.filter(function (id) { return visible[id]; })[0];
      if (!cur) return;
      order.forEach(function (id) { links[id].classList.toggle('is-here', id === cur); });
    };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { visible[e.target.getAttribute('data-hc-sec')] = e.isIntersecting; }); mark(); }, { rootMargin: '-80px 0px -55% 0px' });
    order.forEach(function (id) { var h = doc.getElementById(id); if (!h) return; var el = h.closest('section') || h; el.setAttribute('data-hc-sec', id); io.observe(el); });
  }
})();

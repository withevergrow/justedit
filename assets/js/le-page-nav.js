/* JustEdit shared contents list for long reading pages (/about/, /licenses/, /tools/), and the lazy hero clips
   ([data-le-video], see heroVideos below; used by /photo/ and /pdf/). Styles: assets/css/le-page-nav.css.
   Markup: nav[data-le-toc] > details[data-le-toc-box] > summary.le-toc-bar + .le-toc-panel > .le-toc-group[data-le-toc-group]
   (button.le-toc-g[aria-controls] + .le-toc-fold > ol.le-toc-list > li > a[href="#id"]). Full example: docs/SITE.md.
   - From 1000 px the list stands open beside the text; narrower, it is a sticky bar whose menu folds after a pick, on
     Escape or on a tap outside, and the bar names the section being read.
   - The section being read is the last one whose top has passed a line under the header (and the bar, on phones).
   - Groups fold. Only the group holding that section is open and it follows the scroll; a group the reader opens by hand
     stays open until they close it. Folded lists are out of the tab order (visibility: hidden, see the CSS).
   - Items or groups carrying data-le-toc-hide are skipped (a page filter sets it, then calls LEToc.refresh()).
   API: window.LEToc.refresh() re-reads the position; nav fires 'le-toc:change' with detail { id } when the marked section
   changes. No network, no storage. ES2018, no dependencies. */
(function () {
  'use strict';
  var doc = document;
  var navs = [].slice.call(doc.querySelectorAll('[data-le-toc]'));
  var all = [];

  function setup(nav) {
    var box = nav.querySelector('[data-le-toc-box]') || nav.querySelector('details');
    if (!box) return null;
    var wide = window.matchMedia ? window.matchMedia('(min-width: ' + (nav.getAttribute('data-le-toc-wide') || '1000') + 'px)') : { matches: true };
    var summary = box.querySelector('summary');
    var panel = box.querySelector('.le-toc-panel') || box;
    var now = box.querySelector('[data-le-toc-now]');
    var links = [].slice.call(box.querySelectorAll('.le-toc-list a[href^="#"]'));
    var targets = links.map(function (a) { return doc.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); });
    var groups = [].slice.call(box.querySelectorAll('[data-le-toc-group]')).map(function (g) {
      return { el: g, btn: g.querySelector('.le-toc-g'), byHand: false, open: false };
    });
    var groupOf = function (a) { for (var i = 0; i < groups.length; i++) if (groups[i].el.contains(a)) return groups[i]; return null; };
    var current = null, lockUntil = 0, raf = 0, idle = 0, expandAll = false;

    function setGroup(g, open) {
      g.open = open;
      g.el.classList.toggle('is-open', open);
      if (g.btn) g.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    /* Only the current group (and any opened by hand) stands open. */
    function follow() {
      var cg = current ? groupOf(current) : null;
      /* Above the first section, the first group is the one in focus. */
      var focus = cg || (groups.length ? groups[0] : null);
      groups.forEach(function (g) {
        g.el.classList.toggle('is-current', g === cg);
        setGroup(g, expandAll ? !g.el.hasAttribute('data-le-toc-hide') : (g === focus || g.byHand));
      });
    }
    groups.forEach(function (g) {
      if (!g.btn) return;
      g.btn.addEventListener('click', function () {
        var open = !g.open;
        /* Opening by hand keeps a group open; closing by hand keeps it closed until the reader moves to another group. */
        g.byHand = open && g !== (current ? groupOf(current) : null);
        setGroup(g, open);
        if (!open && current && groupOf(current) === g) g.closedByHand = true;
      });
    });

    function fit() {
      box.open = !!wide.matches;
      /* Beside the text the list is always open: its heading is not a control there. */
      if (summary) { if (wide.matches) summary.setAttribute('tabindex', '-1'); else summary.removeAttribute('tabindex'); }
      panel.style.maxHeight = '';
    }
    fit();
    if (wide.addEventListener) wide.addEventListener('change', fit); else if (wide.addListener) wide.addListener(fit);
    if (summary) summary.addEventListener('click', function (e) { if (wide.matches) e.preventDefault(); });

    function keepInView(a, scroller) {
      if (!a || !scroller || scroller.scrollHeight <= scroller.clientHeight + 1) return;
      var box2 = scroller.getBoundingClientRect(), r = a.getBoundingClientRect();
      if (r.top < box2.top + 8) scroller.scrollTop -= box2.top + 8 - r.top;
      else if (r.bottom > box2.bottom - 8) scroller.scrollTop += r.bottom - box2.bottom + 8;
    }
    function setOn(a) {
      if (a === current) return;
      var was = current ? groupOf(current) : null;
      current = a;
      links.forEach(function (l) {
        var on = l === a;
        l.classList.toggle('is-on', on);
        if (on) l.setAttribute('aria-current', 'location'); else l.removeAttribute('aria-current');
      });
      if (now) now.textContent = a ? (a.querySelector('.le-toc-t') || a).textContent.trim() : '';
      var g = a ? groupOf(a) : null;
      if (g !== was) groups.forEach(function (x) { x.closedByHand = false; if (x === g) x.byHand = false; });
      if (!(g && g.closedByHand)) follow();
      /* After the fold has opened, bring the marked link into view inside the list (never by scrolling the page). */
      setTimeout(function () {
        if (wide.matches) keepInView(current, nav); else if (box.open) keepInView(current, panel);
      }, 240);
      nav.dispatchEvent(new CustomEvent('le-toc:change', { detail: { id: a ? a.getAttribute('href').slice(1) : null } }));
    }
    function lineY() {
      var h = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--header-h')) || 64;
      if (!wide.matches) h += nav.getBoundingClientRect().height;
      return h + Math.min(140, window.innerHeight * 0.2);
    }
    var hidden = function (i) { var li = links[i].closest ? links[i].closest('li') : null; var g = groupOf(links[i]); return !targets[i] || targets[i].hasAttribute('data-lg-hide') || targets[i].hasAttribute('data-le-toc-hide') || targets[i].hidden || (li && li.hasAttribute('data-le-toc-hide')) || (g && g.el.hasAttribute('data-le-toc-hide')); };
    function spy() {
      if (Date.now() < lockUntil) return;
      var line = lineY(), pick = null;
      for (var i = 0; i < targets.length; i++) {
        if (hidden(i)) continue;
        if (targets[i].getBoundingClientRect().top <= line) pick = links[i];
      }
      /* At the very bottom the last short sections can never reach the line: mark the last one on screen. */
      var se = doc.scrollingElement || doc.documentElement;
      if (se.scrollTop + window.innerHeight >= se.scrollHeight - 4) {
        for (var j = targets.length - 1; j >= 0; j--) { if (!hidden(j)) { if (targets[j].getBoundingClientRect().top < window.innerHeight) pick = links[j]; break; } }
      }
      setOn(pick);
      if (!pick && !current) follow();
    }
    var release = function () { lockUntil = 0; spy(); };
    function onScroll() {
      if (lockUntil) { clearTimeout(idle); idle = setTimeout(release, 160); }
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; spy(); });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    /* A pick marks its link at once and holds it while the page glides there (until the scroll goes quiet, 4 s at most). */
    box.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('.le-toc-list a[href^="#"]');
      if (!a) return;
      setOn(a);
      lockUntil = Date.now() + 4000;
      clearTimeout(idle);
      idle = setTimeout(release, 250);
      if (!wide.matches) box.open = false;
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !wide.matches && box.open) { box.open = false; if (summary) summary.focus(); }
    });
    doc.addEventListener('click', function (e) {
      if (!wide.matches && box.open && !box.contains(e.target)) box.open = false;
    });
    box.addEventListener('toggle', function () {
      if (wide.matches || !box.open) return;
      /* The menu fits the screen under the bar. With too little room and the bar not yet at the top, the page first
         moves so the bar sits under the header. */
      var room = function () { return window.innerHeight - box.getBoundingClientRect().bottom - 16; };
      if (room() < 320) {
        var se = doc.scrollingElement || doc.documentElement;
        var hh = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue('--header-h')) || 64;
        var dy = nav.getBoundingClientRect().top - hh;
        if (dy > 0) { var prev = se.style.scrollBehavior; se.style.scrollBehavior = 'auto'; window.scrollBy(0, dy); se.style.scrollBehavior = prev; }
      }
      panel.style.maxHeight = Math.max(200, Math.min(room(), 560)) + 'px';
      setTimeout(function () { keepInView(current, panel); }, 0);
    });
    nav.classList.add('is-ready');
    spy();
    return {
      refresh: function () { current = null; spy(); },
      expandAll: function (on) { expandAll = !!on; follow(); }
    };
  }

  /* Hero clips: <video data-le-video="path/without-extension" poster preload="none" muted loop playsinline>. Nothing is fetched
     with the page: after the load event (and an idle moment) a clip in view gets its webm and mp4 sources (the "-m" phone cut
     when one is named with data-le-video-m and the screen is narrow) and plays; it pauses off screen or in a hidden tab.
     Under reduced motion or Save-Data it stays its poster and never loads. */
  function heroVideos() {
    var vids = [].slice.call(doc.querySelectorAll('video[data-le-video]'));
    if (!vids.length) return;
    var still = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || (navigator.connection && navigator.connection.saveData) || !('IntersectionObserver' in window);
    if (still) { vids.forEach(function (v) { v.setAttribute('data-le-video-still', ''); }); return; }
    function attach(v) {
      if (v.getAttribute('data-le-video-on')) return;
      v.setAttribute('data-le-video-on', '');
      var base = v.getAttribute('data-le-video'), m = v.getAttribute('data-le-video-m');
      if (m && matchMedia('(max-width: 600px)').matches) base = m;
      [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(function (t) { var s = doc.createElement('source'); s.src = base + '.' + t[0]; s.type = t[1]; v.appendChild(s); });
      v.addEventListener('loadeddata', function () { v.classList.add('is-ready'); });
      v.load();
    }
    function play(v) { attach(v); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    var io = new IntersectionObserver(function (xs) {
      xs.forEach(function (x) {
        var v = x.target;
        v._leIn = x.isIntersecting;
        if (x.isIntersecting && !doc.hidden) play(v); else if (!v.paused) v.pause();
      });
    }, { threshold: 0.25 });
    vids.forEach(function (v) { io.observe(v); });
    doc.addEventListener('visibilitychange', function () { vids.forEach(function (v) { if (doc.hidden) { if (!v.paused) v.pause(); } else if (v._leIn) play(v); }); });
  }
  function afterPaint(fn) {
    var go = function () { (window.requestIdleCallback || function (f) { return setTimeout(f, 200); })(fn, { timeout: 1500 }); };
    if (doc.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }
  afterPaint(heroVideos);

  navs.forEach(function (n) { var t = setup(n); if (t) all.push(t); });
  window.LEToc = {
    refresh: function () { all.forEach(function (t) { t.refresh(); }); },
    /* While a page filter is on, every group that still has entries stands open; off, the list follows the scroll again. */
    expandAll: function (on) { all.forEach(function (t) { t.expandAll(on); }); }
  };
})();

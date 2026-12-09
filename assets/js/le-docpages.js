/* The docs pages (/docs/<slug>/, scripts/build-docs.js): Copy buttons on code blocks and the agent brief, the contents toggle on
   phones, and the contents link for the section on screen. Nothing here is needed to read a page. */
(function () {
  'use strict';
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };

  /* ---------- Copy ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, fail) {
      var ta = doc.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      var done = false;
      try { done = doc.execCommand('copy'); } catch (e) { done = false; }
      doc.body.removeChild(ta);
      if (done) ok(); else fail(new Error('copy'));
    });
  }
  var status = doc.createElement('p');
  status.className = 'dp-vh'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  doc.body.appendChild(status);
  $$('[data-dp-copy]').forEach(function (btn) {
    var label = $('span', btn), idle = label ? label.textContent : 'Copy', timer = 0;
    btn.addEventListener('click', function () {
      var box = btn.closest('.dp-code'), code = box && $('code', box);
      if (!code) return;
      copyText(code.textContent).then(function () {
        btn.classList.add('is-done');
        if (label) label.textContent = 'Copied!';
        status.textContent = 'Copied to the clipboard.';
      }, function () {
        if (label) label.textContent = 'Select and copy';
        status.textContent = 'Could not copy. Select the text and copy it.';
        var r = doc.createRange(); r.selectNodeContents(code);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      });
      clearTimeout(timer);
      timer = setTimeout(function () { btn.classList.remove('is-done'); if (label) label.textContent = idle; }, 1600);
    });
  });

  /* ---------- Contents: a toggle on phones ---------- */
  var toc = $('[data-dp-toc]'), toggle = $('[data-dp-toc-toggle]');
  if (toc && toggle) {
    var set = function (open) { toc.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    toggle.addEventListener('click', function () { set(!toc.classList.contains('is-open')); });
    /* A tap on a section closes the list on a phone, so the section is in view. */
    toc.addEventListener('click', function (e) {
      if (e.target.closest('a[href^="#"]') && toggle.offsetParent !== null) set(false);
    });
  }

  /* ---------- Contents: the section on screen ---------- */
  var list = $('[data-dp-toc-list]');
  if (list && 'IntersectionObserver' in window) {
    var links = {}, order = [], visible = {};
    $$('a', list).forEach(function (a) { var id = decodeURIComponent(a.getAttribute('href').slice(1)); links[id] = a; order.push(id); });
    var mark = function () {
      var cur = order.filter(function (id) { return visible[id]; })[0];
      if (!cur) return;
      order.forEach(function (id) { links[id].classList.toggle('is-here', id === cur); });
    };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      mark();
    }, { rootMargin: '-80px 0px -60% 0px' });
    order.forEach(function (id) { var h = doc.getElementById(id); if (h) io.observe(h); });
  }
})();

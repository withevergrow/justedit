/* JustEdit: the privacy policy (/about/) and open-source licences (/licenses/) pages.
   The contents list and hero are shared parts (assets/js/le-page-nav.js, assets/css/le-page-nav.css). This file adds:
   - a file fingerprint button that copies the full sha256;
   - the licence filter: search box and licence chips narrow the rows and sections (the filter box stays hidden without
     this script), and mark the contents list so it skips what is filtered out.
   No network, no storage. ES2018, no dependencies. */
(function () {
  'use strict';
  var doc = document;

  /* ---------- Copy a file fingerprint ---------- */
  var copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, no) {
      var ta = doc.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      try { if (doc.execCommand('copy')) ok(); else no(); } catch (err) { no(err); }
      doc.body.removeChild(ta);
    });
  };
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lg-copy]');
    if (!b) return;
    var label = b.getAttribute('aria-label');
    copyText(b.getAttribute('data-lg-copy')).then(function () {
      b.setAttribute('data-copied', '');
      b.setAttribute('aria-label', 'Copied');
      clearTimeout(b._lgT);
      b._lgT = setTimeout(function () { b.removeAttribute('data-copied'); b.setAttribute('aria-label', label === 'Copied' ? 'Copy the full sha256 fingerprint' : label); }, 1400);
    }, function () {});
  });

  /* ---------- Licence filter ---------- */
  var box = doc.querySelector('[data-lg-filter]');
  if (!box) return;
  var q = box.querySelector('[data-lg-q]');
  var chips = [].slice.call(box.querySelectorAll('[data-lg-fam]'));
  var result = box.querySelector('[data-lg-result]');
  var empty = doc.querySelector('[data-lg-empty]');
  var secs = [].slice.call(doc.querySelectorAll('[data-lg-sec]'));
  var fam = '';
  /* Each item: a table row, or a whole section that has no table. Text is read once. */
  var items = [];
  secs.forEach(function (s) {
    var rows = [].slice.call(s.querySelectorAll('tbody tr[data-lic]'));
    var head = (s.querySelector('h2') || {}).textContent || '';
    if (rows.length) rows.forEach(function (r) { items.push({ el: r, sec: s, fams: [r.getAttribute('data-lic')], text: (head + ' ' + r.textContent).toLowerCase() }); });
    else items.push({ el: null, sec: s, fams: (s.getAttribute('data-lic') || '').split(/\s+/), text: s.textContent.toLowerCase() });
  });
  var total = items.length;
  box.hidden = false;

  function apply() {
    var words = (q.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    var shown = 0, live = {};
    items.forEach(function (it) {
      var ok = (!fam || it.fams.indexOf(fam) >= 0) && words.every(function (w) { return it.text.indexOf(w) >= 0; });
      if (it.el) { if (ok) it.el.removeAttribute('data-lg-hide'); else it.el.setAttribute('data-lg-hide', ''); }
      if (ok) { shown++; live[it.sec.id] = (live[it.sec.id] || 0) + 1; }
    });
    var filtering = !!fam || words.length > 0;
    secs.forEach(function (s) {
      var n = live[s.id] || 0;
      if (n) s.removeAttribute('data-lg-hide'); else s.setAttribute('data-lg-hide', '');
      /* Hide whole tables in a section when none of their rows match (Models has three). */
      [].forEach.call(s.querySelectorAll('.lg-table-wrap'), function (w) {
        var any = w.querySelector('tbody tr:not([data-lg-hide])');
        if (any) w.removeAttribute('data-lg-hide'); else w.setAttribute('data-lg-hide', '');
      });
      var c = s.querySelector('[data-lg-count]');
      if (c) {
        if (!c.hasAttribute('data-all')) c.setAttribute('data-all', c.textContent);
        c.textContent = filtering ? n + ' of ' + c.getAttribute('data-all') : c.getAttribute('data-all');
      }
    });
    /* The shared contents list (le-page-nav.js) skips what carries data-le-toc-hide; a group goes when it has nothing left,
       and while filtering every group that still has entries stands open. */
    var toc = doc.querySelector('[data-le-toc]');
    if (toc) {
      [].forEach.call(toc.querySelectorAll('.le-toc-list a[href^="#"]'), function (a) {
        var s = doc.getElementById(a.getAttribute('href').slice(1));
        var li = a.closest('li');
        if (s && s.hasAttribute('data-lg-sec') && s.hasAttribute('data-lg-hide')) li.setAttribute('data-le-toc-hide', ''); else li.removeAttribute('data-le-toc-hide');
      });
      [].forEach.call(toc.querySelectorAll('[data-le-toc-group]'), function (g) {
        if (g.querySelector('li:not([data-le-toc-hide])')) g.removeAttribute('data-le-toc-hide'); else g.setAttribute('data-le-toc-hide', '');
      });
    }
    result.textContent = filtering ? (shown === 1 ? '1 entry matches' : shown + ' entries match') + ' out of ' + total + '.' : '';
    if (empty) empty.hidden = shown > 0;
    if (window.LEToc) { window.LEToc.expandAll(filtering); window.LEToc.refresh(); }
  }
  function setFam(f) {
    fam = f;
    chips.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-lg-fam') === f ? 'true' : 'false'); });
    apply();
  }
  chips.forEach(function (c) { c.addEventListener('click', function () { setFam(c.getAttribute('data-lg-fam') === fam ? '' : c.getAttribute('data-lg-fam')); }); });
  q.addEventListener('input', apply);
  q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && q.value) { q.value = ''; apply(); } });
  var clear = doc.querySelector('[data-lg-clear]');
  if (clear) clear.addEventListener('click', function () { q.value = ''; setFam(''); q.focus(); });
})();

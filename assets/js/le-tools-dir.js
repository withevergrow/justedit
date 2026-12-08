/* The All tools page (/tools/): keeps the shared contents list (le-page-nav.js) and the family headings in step with the
   tool search and kind chips. The filter itself is app.js's [data-tool-dir] (it hides cards and sections); this file only
   reads the result:
   - a section with no card left is skipped in the contents list (data-le-toc-hide on its item), a family with no section
     left is hidden here and skipped there too, and the counts follow what is shown;
   - while a search or chip is on, every group that still has entries stands open (LEToc.expandAll(true)); cleared, the
     list follows the scroll again;
   - "Find a tool" in the hero puts the cursor in the search field.
   Loaded with defer, on this page only. No network, no storage. ES2018. */
(function () {
  'use strict';
  var doc = document;
  var dir = doc.querySelector('[data-tool-dir]');
  if (!dir) return;
  var input = dir.querySelector('[data-dir-search]');
  var chips = [].slice.call(dir.querySelectorAll('[data-dir-cat]'));
  var fams = [].slice.call(dir.querySelectorAll('[data-tl-fam]'));
  var was = false;

  var hide = function (el, on) { if (!el) return; if (on) el.setAttribute('data-le-toc-hide', ''); else el.removeAttribute('data-le-toc-hide'); };
  var shownIn = function (el) { return [].filter.call(el.querySelectorAll('.tl-grid > li'), function (li) { return !li.hidden; }).length; };

  function sync() {
    var on = chips.filter(function (c) { return c.getAttribute('aria-pressed') === 'true'; })[0];
    var filtering = !!(input && input.value.trim()) || !!(on && on.getAttribute('data-dir-cat') !== 'all');
    fams.forEach(function (f) {
      var total = 0;
      [].forEach.call(f.querySelectorAll('[data-dir-group]'), function (s) {
        var n = s.hidden ? 0 : shownIn(s);
        total += n;
        var li = doc.querySelector('[data-tl-toc="' + s.id + '"]');
        hide(li, n === 0);
        var c = li && li.querySelector('.le-toc-count');
        if (c) c.textContent = n;
      });
      f.hidden = total === 0;
      var small = f.querySelector('.tl-fam-h small');
      if (small) small.textContent = total + (total === 1 ? ' tool' : ' tools');
      var g = doc.querySelector('[data-tl-toc-fam="' + f.getAttribute('data-tl-fam') + '"]');
      hide(g, total === 0);
      var gc = g && g.querySelector('.le-toc-g .le-toc-count');
      if (gc) gc.textContent = total;
    });
    if (window.LEToc && (filtering || was)) { window.LEToc.expandAll(filtering); window.LEToc.refresh(); }
    was = filtering;
  }
  /* app.js filters on the same events; read its result once it has run, whichever listener came first. */
  var later = function () { setTimeout(sync, 0); };
  if (input) input.addEventListener('input', later);
  chips.forEach(function (c) { c.addEventListener('click', later); });
  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#find"]');
    if (a && input) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); } }, 0);
  });
  /* A search the browser kept from the last visit (back button) is already applied by app.js. */
  if (input && input.value.trim()) later();
})();

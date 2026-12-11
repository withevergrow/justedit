/* Aqua's own line icons (assets/icons/aqua-symbols.svg). Loaded on demand by app.js when the Aqua theme is on.
   Each symbol becomes a CSS mask keyed by the theme, so the swap is CSS only: the existing <svg data-icon> elements stay in
   the page, their own drawing is hidden, and the Aqua drawing paints in currentColor. Other themes match none of these
   rules and keep their icons. The sprite is our own file, parsed with DOMParser and written into data: URLs only. */
(function () {
  'use strict';
  var LEX = window.LE = window.LE || {};
  if (LEX.skinIcons && LEX.skinIcons.ready) return;
  var root = document.documentElement;
  var me = document.currentScript && document.currentScript.src;
  var SPRITE = (me ? me.replace(/assets\/js\/le-skin-icons\.js.*$/, '') : '/') + 'assets/icons/aqua-symbols.svg';
  var ON = 'html[data-skin="aqua"].le-aq-icons ';
  /* PDF Studio rail tabs are named by panel, not by icon. */
  var PDF_RAIL = { pages: 'pages', edit: 'pen', sign: 'sign', forms: 'forms', fill: 'forms', protect: 'shield', tools: 'adjust', security: 'shield', convert: 'convert', bulk: 'bulk', documents: 'documents', docs: 'docs', scan: 'scan', export: 'share' };
  /* Icon names in the studios that draw the same idea under another name. */
  var ALIAS = { 'to-back': 'pages', back2: 'pages', front: 'copy', cross: 'x', close: 'x', sparkles: 'sparkle', settings: 'gear', zoomin: 'zoomIn', zoomout: 'zoomOut' };

  function maskUrl(sym) {
    var body = sym.innerHTML.replace(/currentColor/g, '#000');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + (sym.getAttribute('viewBox') || '0 0 24 24') + '" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")';
  }
  function rule(sel, url) {
    return sel + '{-webkit-mask:' + url + ' center/100% 100% no-repeat;mask:' + url + ' center/100% 100% no-repeat;background-color:currentColor}';
  }
  function build(text) {
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    var syms = {};
    Array.prototype.forEach.call(doc.querySelectorAll('symbol[id]'), function (s) { syms[s.getAttribute('id')] = s; });
    /* Two things kept every style change in the studio slow (60 to 130 ms on a computer, each): a rule per icon that ends in
       "> *" is tried on every element of the page, so all the hiding is one rule; and a rule that starts at [data-panel]
       made each change of the studio's open panel (#sx[data-panel]) restyle the whole page, so those are written only in
       the PDF Studio, whose rail they are for. */
    var css = [], names = Object.keys(syms), hide = [], pdf = !!document.querySelector('.ps-rail, .ps-body');
    names.forEach(function (n) {
      /* Only icons a renderer named; a name guessed by le-icon-motion.js (data-icon-auto) keeps its own drawing. */
      var sels = [ON + ':is(.sx-body,.ps-body) svg[data-icon="' + n + '"]:not([data-icon-auto])'];
      hide.push('[data-icon="' + n + '"]');
      Object.keys(ALIAS).forEach(function (a) { if (ALIAS[a] === n) hide.push('[data-icon="' + a + '"]'); });
      Object.keys(ALIAS).forEach(function (a) { if (ALIAS[a] === n) sels.push(ON + ':is(.sx-body,.ps-body) svg[data-icon="' + a + '"]:not([data-icon-auto])'); });
      if (pdf) Object.keys(PDF_RAIL).forEach(function (p) { if (PDF_RAIL[p] === n) sels.push(ON + '.ps-rail [data-panel="' + p + '"]>svg'); });
      css.push(rule(sels.join(','), maskUrl(syms[n])));
    });
    css.push(ON + ':is(.sx-body,.ps-body) svg:is(' + hide.join(',') + '):not([data-icon-auto])>*{visibility:hidden}');
    if (pdf) css.push(ON + '.ps-rail :is(' + Object.keys(PDF_RAIL).filter(function (p) { return syms[PDF_RAIL[p]]; }).map(function (p) { return '[data-panel="' + p + '"]'; }).join(',') + ')>svg>*{visibility:hidden}');
    var st = document.createElement('style');
    st.id = 'le-aq-icons';
    st.textContent = css.join('\n');
    document.head.appendChild(st);
    return names.length;
  }
  LEX.skinIcons = {
    ready: fetch(SPRITE, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('sprite ' + r.status); return r.text(); })
      .then(function (t) { var n = build(t); root.classList.add('le-aq-icons'); return n; })
      .catch(function () { root.classList.add('le-aq-icons-off'); return 0; })
  };
})();

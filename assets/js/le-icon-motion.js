/* JustEdit icon motion: names every interface icon so assets/css/le-icon-motion.css can give it its gesture.
   The renderers (studio, PDF Studio, shell, generated pages) already write <svg data-icon="name">; this names the rest
   (hand-written icons in pages and panels) from what their control says: its data-cmd, data-panel-btn, aria-label,
   title or text. It runs on the first hover, focus or touch of a control, and once when idle, so it never costs the
   first paint. Loaded after the load event by app.js. Icons that match nothing get "icon" (the generic lift). */
(function () {
  'use strict';
  var LEX = window.LE = window.LE || {};
  if (LEX.iconMotion) return;

  var HOST = 'a, button, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="radio"], [role="option"], [role="switch"], summary, label';
  /* First match wins, so specific words come before general ones. */
  var RULES = [
    [/zoom ?in|zoomin/i, 'zoomIn'], [/zoom ?out|zoomout/i, 'zoomOut'],
    [/undo/i, 'undo'], [/redo/i, 'redo'],
    [/download|export|save (a )?copy|save as|save pdf|install|get the app/i, 'download'],
    [/upload|import|add (a )?(photo|file|image|page)s?|choose (photo|file|image)s?|open (a )?file/i, 'upload'],
    [/delete|remove|trash|discard|clear all|bin\b/i, 'trash'],
    [/favou?rite|\bstar|rating/i, 'star'], [/\blike\b|\blove\b|heart/i, 'heart'],
    [/setting|preference|gear|configure/i, 'gear'], [/performance|speed|gauge/i, 'gauge'],
    [/refresh|reload|retry|sync/i, 'refresh'], [/reset|restore|revert|start over|history|version/i, 'reset'],
    [/search|find\b/i, 'search'],
    [/magic|auto ?(fix|enhance)|enhance|\bai\b|sparkle|smart|effect/i, 'sparkle'], [/wand/i, 'wand'],
    [/sign|signature|draw|annotate|\bpen\b|edit|rename|write|markup|highlight/i, 'pen'],
    [/erase|eraser|white-?out/i, 'eraser'],
    [/\bhide\b|\bshow\b|preview|visib|\beye\b|\bview\b/i, 'eye'],
    [/unlock|lock|protect|password|encrypt|private|privacy/i, 'lock'],
    [/notif|remind|\bbell\b/i, 'bell'],
    [/close|dismiss|cancel|\bx\b/i, 'x'], [/^(\+|add|new|create|insert)\b|\bplus\b/i, 'plus'],
    [/share|send/i, 'share'],
    [/layer|bring|send to back|arrange|stack/i, 'layers'], [/crop/i, 'crop'],
    [/copy|duplicate|clone/i, 'copy'], [/rotate|turn/i, 'rotate'], [/flip/i, 'flip'],
    [/\btext\b|typeface|\bfont|type\b/i, 'text'],
    [/filter/i, 'filters'], [/adjust|tune|slider/i, 'adjust'],
    [/theme|appearance|dark mode|light mode/i, 'moon'],
    [/more|options|overflow|…|\.\.\./i, 'more'], [/menu|navigation/i, 'menu'],
    [/next|forward|continue/i, 'right'], [/\bback\b|previous|prev\b/i, 'back'],
    [/expand|show more|open section/i, 'chev'],
    [/print/i, 'print'], [/help|about|info|learn/i, 'info'], [/home/i, 'home'],
    [/resize|fit|full ?screen|scale|compress/i, 'resize'], [/chart|graph|stats/i, 'chart'],
    [/colou?r|palette|swatch/i, 'palette'], [/offline|cloud|storage/i, 'cloud'],
    [/collage|grid|template|layout|design/i, 'grid'],
    [/image|photo|picture|background/i, 'image'], [/folder|project/i, 'projects'],
    [/check|verify|done|apply|ok\b/i, 'check'],
    [/file|document|\bpdf\b|page|recipe/i, 'file']
  ];
  /* A control's own id names the gesture best; then its words. */
  function words(host) {
    return [host.getAttribute('data-cmd'), host.getAttribute('data-panel-btn'), host.getAttribute('data-tool'), host.getAttribute('data-ps-tool'),
      host.getAttribute('aria-label'), host.getAttribute('title'), (host.textContent || '').trim().slice(0, 60)].filter(Boolean);
  }
  function nameFor(host) {
    var w = words(host);
    for (var i = 0; i < w.length; i++) for (var j = 0; j < RULES.length; j++) if (RULES[j][0].test(w[i])) return RULES[j][1];
    return 'icon';
  }
  /* Interface icons only: line icons of 12-40 px, never the brand mark or a picture inside someone's design. */
  function isIcon(svg) {
    if (svg.hasAttribute('data-icon') || svg.closest('.le-mark, .sx-mark, .sx-stage, .ps-page, .ps-stage canvas, [data-no-icon-motion]')) return false;
    var vb = svg.getAttribute('viewBox') || '';
    if (/^0 0 (512|1024|100|200)\b/.test(vb)) return false;
    var r = svg.getBoundingClientRect();
    return r.width > 0 ? r.width <= 40 && r.height <= 40 : /^0 0 (16|20|24|28|32) /.test(vb + ' ');
  }
  function tag(host) {
    if (!host) return;
    var list = host.querySelectorAll('svg:not([data-icon])');
    if (!list.length || list.length > 3) return;
    var n = null;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s.__leImNo) continue;
      /* data-icon-auto marks a name guessed here (not drawn by a renderer), so a theme never redraws it as something else. */
      if (isIcon(s)) { n = n || nameFor(host); s.setAttribute('data-icon', n); s.setAttribute('data-icon-auto', ''); } else s.__leImNo = 1;
    }
  }
  function onEvent(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var host = t.closest(HOST);
    if (host) tag(host);
  }
  /* Capture phase, so the name is on the icon before :hover / :focus-visible / :active styles are worked out. */
  ['pointerover', 'focusin', 'pointerdown'].forEach(function (k) { document.addEventListener(k, onEvent, { capture: true, passive: true }); });
  function sweep() {
    var hosts = document.querySelectorAll(HOST);
    for (var i = 0; i < hosts.length && i < 600; i++) if (hosts[i].querySelector('svg:not([data-icon])')) tag(hosts[i]);
  }
  var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 200); };
  idle(sweep);
  /* Panels and sheets render later: name their icons too, in one idle sweep after the DOM settles. */
  var pending = 0;
  if (window.MutationObserver) new MutationObserver(function () {
    if (pending) return;
    pending = setTimeout(function () { idle(function () { pending = 0; sweep(); }); }, 400);
  }).observe(document.body, { childList: true, subtree: true });
  LEX.iconMotion = { tag: tag, nameFor: nameFor, sweep: sweep };
})();

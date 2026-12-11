/* Every menu of the Design Studio on a phone, opened by a finger and looked at (tests/qa/studio-menu-crawl.js is the long
   run, tests/studio-menus.test.js the short one).

   A "surface" is anything that opens: a panel in the sheet, a page or tab inside it, a popover, an option sheet, a
   dialog, a full-screen editor, a mode on the canvas. The crawl finds them by tapping (nothing is listed by hand, so a new
   menu is found by itself), remembers the taps that led there, and checks each one as a person would meet it:

     seen     a screenshot shows it: inside the screen, opaque, on top, changed pixels, its first row and its way out;
     rests    it does not depend on an animation to be visible (the final state is the resting style);
     scroll   a real finger (Chromium's touch input through CDP) drags up from a 3 x 3 grid of points on the content and from
              every slider, chip row and picture: the content scrolls or the sheet rises, to the very end and back, the last
              row comes clear of the tab bar, and the page behind does not move;
     type     no field is under 16 px (iOS zooms the page for those) and a field can still be seen and typed in with the
              keyboard's share of the screen taken away;
     close    every way out leaves nothing behind (Close, the backdrop, Escape, a pull down), and five fast reopens end open;
     turn     it survives the phone being turned and turned back.

   WebKit has no touch drag in Playwright: there the finger's part is read instead (touch-action up the tree, a cancelled
   touchmove) and the list is moved by the wheel. */
'use strict';
const touch = require('./touch');

/* ---------- in the page ---------- */
function install() {
  if (window.__mc) return;
  var BASE = { 'sx-head': 1, 'sx-tabs': 1, 'sx-main': 1, 'sx-rail': 1, 'sx': 1, 'sx-toast': 1 };
  function cs(e) { return getComputedStyle(e); }
  function rectOf(e) { var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }
  function shown(e) {
    if (!e || !e.isConnected) return false;
    var r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var s = cs(e);
    if (s.visibility !== 'visible' || s.display === 'none') return false;
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }
  function text(e, n) { return (e.getAttribute('aria-label') || e.innerText || e.textContent || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, n || 40); }
  function fb(e) { return !!(e.closest && e.closest('.le-fb, .le-fb-note, .le-fb-top, [class*="le-fb-"], .le-wave, .le-orb, #sx-toast, .sx-coach, .skip')); }
  /* The outermost box that floats over the editor at a point: a fixed (or top-layer) ancestor that is not the editor itself. */
  function rootAt(n) {
    var out = null;
    for (var e = n; e && e !== document.body && e.nodeType === 1; e = e.parentElement) {
      if (e.id === 'sx') break;
      if (e.id && BASE[e.id]) { if (!out) out = null; continue; }
      var p = cs(e).position;
      if (p === 'fixed' || e.tagName === 'DIALOG' || e.hasAttribute('popover')) out = e;
    }
    return out;
  }
  function panelKey() {
    var C = window.LEStudio, id = C && C.S.panel;
    if (!id) return '';
    var b = document.getElementById('sx-panel-body');
    var tab = b && b.querySelector('[role="tab"][aria-selected="true"], .sx-tabs2 [aria-pressed="true"], .pk-tabs [aria-selected="true"]');
    var pg = b && b.querySelector('.pk-page:not([hidden]) > .pk-head .pk-title, .pk-crumb, .sx-back + h3, .sx-sub-title');
    var back = b && b.querySelector('.sx-back, [data-back], .pk-back');
    var h = document.querySelector('#sx-panel .sx-panel-title, #sx-panel-title, #sx-panel h2');
    return 'panel:' + id + (tab ? '/' + text(tab, 24) : '') + (pg && shown(pg) ? '>' + text(pg, 24) : '') + (back && shown(back) ? '<' : '') + (h ? ' "' + text(h, 28) + '"' : '');
  }
  function describe(el) {
    if (el.id === 'sx-panel') return panelKey();
    var t = el.querySelector('h1, h2, h3, [class*="title"], strong, legend');
    var cls = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(function (c) { return !/^(is-|le-moving|has-)/.test(c); }).slice(0, 2).join('.');
    var name = el.getAttribute('aria-label') || (t && t.getClientRects().length ? text(t, 32) : '');
    if (!name) { var bs = [].slice.call(el.querySelectorAll('button, a')).filter(function (b) { return !/close/i.test(text(b, 14)); }).slice(0, 3).map(function (b) { return text(b, 14); }); name = bs.join(','); }
    return (el.id === 'sx-pop' ? 'pop' : el.id === 'sx-modal' ? 'modal' : el.tagName === 'DIALOG' ? 'dialog' : 'box') + ':' + (el.id && !/^sx-(pop|modal)$/.test(el.id) ? '#' + el.id : cls) + ' "' + name + '"';
  }
  /* Everything open now, bottom to top. */
  function surfaces() {
    var seen = [], out = [], C = window.LEStudio;
    function add(el, kind) { if (!el || seen.indexOf(el) >= 0 || fb(el) || !shown(el)) return; seen.push(el); out.push({ key: describe(el), kind: kind || 'box', el: el }); }
    var st = document.getElementById('sx-start');
    if (st && !st.hidden && shown(st)) { seen.push(st); out.push({ key: 'start "' + text(st.querySelector('h1, h2') || st, 30) + '"', kind: 'start', el: st }); }
    /* a mode on the canvas lies under the panels and boxes opened while it is on; its bar's words tell one from another */
    var mode = C && C.modes && C.modes.active && C.modes.active(), bar = mode && document.querySelector('.sx-modebar:not([hidden])');
    if (mode) { var nm = bar && shown(bar) && bar.querySelector('.sx-modebar-t'); out.push({ key: 'mode:' + mode + (nm ? ' "' + text(nm, 24) + '"' : ''), kind: 'mode', el: bar || document.getElementById('sx-main') }); }
    if (C && C.S.panel) add(document.getElementById('sx-panel'), 'panel');
    for (var gy = 0; gy < 11; gy++) for (var gx = 0; gx < 5; gx++) {
      var n = document.elementFromPoint((gx + 0.5) * innerWidth / 5, (gy + 0.5) * innerHeight / 11);
      var r = n && rootAt(n);
      if (r && r.id !== 'sx-panel') add(r, 'box');
    }
    [].forEach.call(document.querySelectorAll('dialog[open], [popover]'), function (d) { try { if (d.tagName === 'DIALOG' || d.matches(':popover-open')) add(d, 'box'); } catch (e) {} });
    return out;
  }
  function keys() { return surfaces().map(function (s) { return s.key; }); }
  function topSurface() { var s = surfaces(); return s[s.length - 1] || null; }

  /* What can be tapped inside el (or on the resting editor when el is null). */
  function sigOf(e) {
    var a = ['data-cmd', 'data-panel-btn', 'data-s', 'data-act', 'data-tab', 'data-app', 'data-id', 'data-k', 'data-tool', 'data-mode-act', 'data-go', 'data-open', 'data-page'];
    for (var i = 0; i < a.length; i++) if (e.hasAttribute(a[i])) return a[i] + '=' + e.getAttribute(a[i]);
    return '';
  }
  function clsOf(e) { return e.tagName.toLowerCase() + '.' + (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).filter(function (c) { return c && !/^(is-|has-|le-)/.test(c); }).sort().join('.') + (e.getAttribute('role') ? '[' + e.getAttribute('role') + ']' : ''); }
  function hit(e) {
    var r = e.getBoundingClientRect(), x = Math.min(innerWidth - 2, Math.max(2, r.left + r.width / 2)), y = Math.min(innerHeight - 2, Math.max(2, r.top + r.height / 2));
    var n = document.elementFromPoint(x, y);
    return n && (e.contains(n) || n.contains(e)) ? { x: x, y: y } : null;
  }
  function tappables(scope) {
    var host = scope || document.getElementById('sx');
    var list = [].slice.call(host.querySelectorAll('button, [role="button"], [role="tab"], [role="menuitem"], [role="option"], summary, select, a[href^="#"], [data-cmd], [data-panel-btn]'));
    var out = [], groups = {}, helpSeen = false;
    list.forEach(function (e) {
      if (e.disabled || e.getAttribute('aria-disabled') === 'true' || !shown(e) || fb(e)) return;
      if (!scope && rootAt(e) && rootAt(e).id !== 'sx') return;
      var c = clsOf(e);
      (groups[c] = groups[c] || []).push(e);
    });
    Object.keys(groups).forEach(function (c) {
      var g = groups[c];
      /* a wall of like things (photos, fonts, swatches, templates): the first two stand for the rest, unless each has a name of its own */
      var named = g.filter(function (e) { return sigOf(e); }).length === g.length;
      var take = g.length > 8 && !named ? g.slice(0, 2) : g.length > 24 ? g.slice(0, 24) : g;
      var helps = g.filter(function (e) { return e.classList.contains('le-help-i'); });
      if (helps.length) take = take.filter(function (e) { return !e.classList.contains('le-help-i') || e === helps[0] && !helpSeen; });
      if (helps.length) helpSeen = true;   /* the "i" beside every control opens the same card: one stands for all */
      take.forEach(function (e) { out.push(e); });
    });
    return out.map(function (e) {
      var same = out.filter(function (x) { return clsOf(x) === clsOf(e) && text(x) === text(e) && sigOf(x) === sigOf(e); });
      return { cls: clsOf(e), sig: sigOf(e), label: text(e), nth: same.indexOf(e), tag: e.tagName, y: Math.round(e.getBoundingClientRect().top) };
    });
  }
  function find(d, scopeTop) {
    var top = scopeTop ? topSurface() : null;
    var host = (top && top.kind !== 'mode' && top.kind !== 'start' ? top.el : null) || document.body;
    function all(h) {
      return [].slice.call(h.querySelectorAll(d.tag ? d.tag.toLowerCase() + ', [role], [data-cmd], [data-panel-btn]' : '*')).filter(function (e) {
        return clsOf(e) === d.cls && sigOf(e) === d.sig && (d.sig || text(e) === d.label) && !e.disabled;
      });
    }
    var c = all(host);
    if (!c.length && host !== document.body) c = all(document.body);
    var vis = c.filter(shown);
    return (vis.length ? vis : c)[Math.min(d.nth || 0, Math.max(0, (vis.length ? vis : c).length - 1))] || null;
  }
  /* Where to put the finger for a control: scrolled into view first, and null when something lies over it. */
  function point(d, scopeTop) {
    var e = find(d, scopeTop);
    if (!e) return { err: 'gone' };
    if (!shown(e) || !hit(e)) { try { e.scrollIntoView({ block: 'center', inline: 'center' }); } catch (x) {} }
    var p = hit(e);
    if (!p) { var r = e.getBoundingClientRect(), n = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { err: 'covered', by: n ? clsOf(n) : 'nothing', x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    return p;
  }

  function opacityChain(e) { var o = 1; for (var n = e; n && n.nodeType === 1; n = n.parentElement) o *= parseFloat(cs(n).opacity); return o; }
  function scrollers(root) {
    var out = [];
    [root].concat([].slice.call(root.querySelectorAll('*'))).forEach(function (e) {
      if (e.scrollHeight <= e.clientHeight + 8 || e.clientHeight < 60 || e.clientWidth < 80) return;
      var oy = cs(e).overflowY;
      if ((oy !== 'auto' && oy !== 'scroll') || !shown(e)) return;
      out.push(e);
    });
    return out;
  }
  function visRect(e) {
    var r = e.getBoundingClientRect(), x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
    for (var p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      var s = cs(p);
      if (s.overflowY !== 'visible' || s.overflowX !== 'visible') { var q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom); }
    }
    var tb = document.getElementById('sx-tabs');   /* the tab bar lies over the foot of the sheet: not a place on the list */
    if (tb && shown(tb) && !tb.contains(e)) { var tr = tb.getBoundingClientRect(), on = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2); if (tr.top > y0 + 40 && on && tb.contains(on)) y1 = Math.min(y1, tr.top); }
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }
  function mainScroller(root) {
    var best = null, area = 0;
    scrollers(root).forEach(function (e) { var v = visRect(e), a = v.w * v.h; if (a > area) { area = a; best = e; } });
    return best;
  }
  /* Why a finger at a point could not scroll: the touch-action of everything from it up to the list. */
  function panY(n, stop) {
    for (; n && n.nodeType === 1; n = n.parentElement) {
      var ta = cs(n).touchAction;
      if (ta === 'none' || (/pan-x/.test(ta) && !/pan-y/.test(ta))) return clsOf(n) + ' has touch-action: ' + ta;
      if (n === stop) break;
    }
    return '';
  }
  /* The look of a surface, as numbers. */
  function measure() {
    var top = topSurface();
    if (!top) return null;
    var el = top.el, r = rectOf(el), m = { key: top.key, kind: top.kind, rect: r, faults: [], notes: [] };
    var W = innerWidth, H = innerHeight;
    if (top.kind === 'mode' || top.kind === 'start') { m.scroll = null; }
    if (r.y < -1 || r.b > H + 1 || r.x < -1 || r.r > W + 1) m.faults.push('off screen: ' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.w) + 'x' + Math.round(r.h) + ' in ' + W + 'x' + H);
    var op = opacityChain(el);
    if (op < 0.99) m.faults.push('see-through: opacity ' + op.toFixed(2));
    if (r.h < 60 && top.kind !== 'mode') m.faults.push('only ' + Math.round(r.h) + ' px tall');
    /* on top */
    var pts = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.8], [0.8, 0.8]], under = 0, by = '';
    pts.forEach(function (p) {
      var x = r.x + r.w * p[0], y = r.y + r.h * p[1];
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      var n = document.elementFromPoint(x, y);
      if (n && top.kind === 'panel' && n.closest('#sx-tabs')) return;   /* the sheet lies behind the tab bar by design; its last row is checked at the end of the list */
      if (n && !el.contains(n) && !fb(n) && cs(el).pointerEvents !== 'none') { under++; by = clsOf(n); }
    });
    if (under >= 2 && top.kind !== 'mode') m.faults.push('covered by ' + by);
    /* a way out that can be seen and touched */
    var outs = [].slice.call(el.querySelectorAll('[data-close], .sx-pop-x, [aria-label="Close"], [data-mode-act], [data-cmd="closePanel"], .sx-panel-x, .pk-close, button')).filter(function (b) { return /^(close|done|cancel|back|x|apply|finish|not now|got it|ok|save|use)/i.test(text(b)) || b.hasAttribute('data-close') || b.hasAttribute('data-mode-act'); });
    function rank(b) { var t = text(b, 20); return b.hasAttribute('data-close') || b.matches('.sx-pop-x, .sx-pop-gx, .sx-panel-x, .pk-close') || /^(close|x)\b/i.test(t) ? 0 : /^(done|cancel)\b/i.test(t) ? 1 : /^(not now|got it|ok)\b/i.test(t) ? 2 : 3; }
    outs.sort(function (a, b) { return rank(a) - rank(b); });
    var okOut = outs.filter(function (b) { return shown(b) && hit(b); });
    m.close = okOut[0] ? { label: text(okOut[0], 16), at: hit(okOut[0]), cls: clsOf(okOut[0]), sure: rank(okOut[0]) < 3 } : null;
    if (outs.length && !okOut.length && outs.some(shown)) m.faults.push('its Close cannot be seen or touched (' + text(outs[0], 16) + ')');
    if (!outs.length) m.notes.push('no close control of its own');
    /* starts at the top */
    var sc = top.kind === 'mode' ? null : mainScroller(el);
    if (sc) {
      var v = visRect(sc);
      m.scroll = { top: Math.round(sc.scrollTop), max: Math.round(sc.scrollHeight - sc.clientHeight), vis: v, cls: clsOf(sc) };
      if (sc.scrollTop > 2) m.faults.push('opens scrolled ' + Math.round(sc.scrollTop) + ' px down');
      if (v.h < 90) m.faults.push('its list shows only ' + Math.round(v.h) + ' px');
    }
    /* cut labels, small targets, things past the edge */
    var cut = [], tiny = [], past = [];
    [].forEach.call(el.querySelectorAll('button, [role="tab"], a, label, h2, h3, .sx-val, select'), function (b) {
      if (!shown(b) || fb(b)) return;
      var q = b.getBoundingClientRect();
      var inX = false;
      for (var p = b.parentElement; p && p !== el.parentElement; p = p.parentElement) { var ox = cs(p).overflowX; if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 2) { inX = true; break; } }
      if (!inX && (q.right > W + 1 || q.left < -1) && q.width < W * 1.5) past.push(text(b, 18));
      if (/BUTTON|A|SELECT/.test(b.tagName) || b.getAttribute('role') === 'tab') {
        if ((q.width < 30 || q.height < 30) && !b.closest('.sx-sw, [class*="swatch"]') && hit(b)) tiny.push(text(b, 14) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height));
      }
      var s = cs(b);
      [b].concat([].slice.call(b.querySelectorAll('span, strong, small, b'))).forEach(function (t) {
        if (t.children.length && t !== b) return;
        var st = t === b ? s : cs(t);
        if (t.scrollWidth > t.clientWidth + 2 && st.overflowX !== 'visible' && st.textOverflow !== 'ellipsis' && st.whiteSpace === 'nowrap' && t.clientWidth > 0 && text(t)) cut.push(text(t, 22));
      });
    });
    if (cut.length) m.notes.push('cut labels: ' + cut.slice(0, 4).join(' | '));
    if (tiny.length) m.notes.push('small targets: ' + tiny.slice(0, 5).join(' | ') + (tiny.length > 5 ? ' +' + (tiny.length - 5) : ''));
    if (past.length) m.faults.push('past the edge: ' + past.slice(0, 4).join(' | '));
    /* fields under 16 px make iOS zoom the page */
    var small = [];
    [].forEach.call(el.querySelectorAll('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="color"]):not([type="hidden"]):not([type="button"]), textarea, select, [contenteditable="true"]'), function (f) {
      if (!shown(f)) return;
      var fs = parseFloat(cs(f).fontSize);
      if (f.tagName === 'INPUT' && f.value && f.scrollWidth > f.clientWidth + 2) cut.push('the value "' + f.value.slice(0, 12) + '" in its ' + Math.round(f.clientWidth) + ' px box');
      if (fs < 16) small.push((f.getAttribute('aria-label') || f.placeholder || f.name || f.tagName).slice(0, 18) + ' ' + fs + 'px');
    });
    var cutV = cut.filter(function (c) { return /^the value/.test(c); });
    if (cutV.length) m.notes.push('cut values: ' + cutV.slice(0, 4).join(' | '));
    if (small.length) m.faults.push('fields under 16 px (iOS zooms): ' + small.slice(0, 4).join(' | ') + (small.length > 4 ? ' +' + (small.length - 4) : ''));
    return m;
  }
  /* Is it visible only because an animation holds it there? Ends the animations and looks again. */
  function rests() {
    var top = topSurface();
    if (!top || !top.el.getAnimations) return [];
    var out = [], anims = [];
    try { anims = top.el.getAnimations({ subtree: true }); } catch (e) { return []; }
    var paused = anims.filter(function (a) { return a.playState === 'paused' && a.effect && a.effect.target && !fb(a.effect.target) && !/sk|skel|orb|wave|spin/.test(String(a.animationName || '')); });
    if (paused.length) out.push('paused animation' + (paused.length > 1 ? 's' : '') + ': ' + paused.slice(0, 3).map(function (a) { return (a.animationName || 'transition') + ' on ' + clsOf(a.effect.target); }).join(', '));
    var el = top.el, before = opacityChain(el), r0 = el.getBoundingClientRect();
    var mine = anims.filter(function (a) { var t = a.effect && a.effect.target; return t && (t === el || (t.contains(el))) || (t && t.parentElement === el); });
    var infos = mine.map(function (a) { var t = a.effect.target; return { a: a, t: t, o: parseFloat(cs(t).opacity), r: t.getBoundingClientRect() }; });
    infos.forEach(function (i) { if (i.a.playState === 'finished' || i.a.playState === 'paused') try { i.a.cancel(); } catch (e) {} });
    infos.forEach(function (i) {
      if (i.a.playState !== 'idle') return;
      var o = parseFloat(cs(i.t).opacity), r = i.t.getBoundingClientRect();
      if (o < i.o - 0.05) out.push('rests at opacity ' + o + ' without its animation ' + (i.a.animationName || '') + ' (' + clsOf(i.t) + ')');
      if (Math.abs(r.top - i.r.top) > 8 || Math.abs(r.left - i.r.left) > 8) out.push('rests ' + Math.round(r.top - i.r.top) + ' px away without its animation ' + (i.a.animationName || '') + ' (' + clsOf(i.t) + ')');
    });
    void before; void r0;
    return out;
  }
  /* Points for the finger on the list: a 3 x 3 grid, plus one on each kind of thing that might take the drag for itself. */
  function dragPoints(keep) {
    var top = topSurface();
    if (!top || top.kind === 'mode') return null;
    var sc = mainScroller(top.el);
    if (!sc) return { none: true };
    if (!keep) sc.scrollTop = 0;
    var v = visRect(sc), pts = [];
    function what(x, y) {
      var n = document.elementFromPoint(x, y);
      if (!n || !top.el.contains(n)) return null;
      var k = n.closest('input[type="range"]') ? 'slider' : n.closest('input, textarea, select') ? 'field' : n.closest('img, canvas, video, picture') ? 'picture' : n.closest('button, a, [role="button"]') ? 'button' : 'row';
      return { x: Math.round(x), y: Math.round(y), on: k, cls: clsOf(n), inList: sc.contains(n), block: panY(n, sc) };
    }
    [0.18, 0.5, 0.82].forEach(function (fy) { [0.15, 0.5, 0.85].forEach(function (fx) { var p = what(v.x + v.w * fx, v.y + v.h * fy); if (p) { p.grid = true; pts.push(p); } }); });
    var kinds = {};
    [].forEach.call(sc.querySelectorAll('input[type="range"], img, canvas, button, [role="slider"], [draggable="true"], select, input[type="text"], textarea'), function (e) {
      var k = e.matches('input[type="range"], [role="slider"]') ? 'slider' : e.matches('img, canvas') ? 'picture' : e.matches('[draggable="true"]') ? 'draggable' : e.matches('select, input, textarea') ? 'field' : 'button';
      if ((kinds[k] || 0) >= (k === 'slider' ? 2 : 1)) return;
      var q = e.getBoundingClientRect();
      var x = q.left + q.width / 2, y = q.top + q.height / 2;
      if (x < v.x + 4 || x > v.x + v.w - 4 || y < v.y + 30 || y > v.y + v.h - 8) return;
      var p = what(x, y);
      if (p && (e.contains(document.elementFromPoint(x, y)))) { p.on = k; kinds[k] = (kinds[k] || 0) + 1; pts.push(p); }
    });
    [].forEach.call(sc.querySelectorAll('*'), function (e) {
      if (kinds.hrow || e.scrollWidth <= e.clientWidth + 12 || e.clientHeight < 24) return;
      var ox = cs(e).overflowX;
      if (ox !== 'auto' && ox !== 'scroll') return;
      var q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
      if (y < v.y + 30 || y > v.y + v.h - 8) return;
      var p = what(x, y);
      if (p) { p.on = 'chip row'; kinds.hrow = 1; pts.push(p); }
    });
    return { pts: pts, vis: v, max: Math.round(sc.scrollHeight - sc.clientHeight), cls: clsOf(sc) };
  }
  function scrollState() {
    var top = topSurface(), C = window.LEStudio;
    var sc = top && top.kind !== 'mode' ? mainScroller(top.el) : null;
    var r = top ? top.el.getBoundingClientRect() : null;
    var view = null;
    try { var v = C.scene.view(); view = [Math.round(v.panX), Math.round(v.panY), Math.round(v.zoom * 1000)].join(','); } catch (e) {}
    var vals = top ? [].map.call(top.el.querySelectorAll('input[type="range"]'), function (i) { return i.value; }).join(',') : '';
    return {
      key: top ? top.key : '', top: sc ? Math.round(sc.scrollTop) : -1, max: sc ? Math.round(sc.scrollHeight - sc.clientHeight) : -1,
      y: r ? Math.round(r.top) : 0, h: r ? Math.round(r.height) : 0, page: Math.round(window.scrollY + (document.scrollingElement ? document.scrollingElement.scrollTop : 0) + document.body.scrollTop),
      sx: Math.round(document.getElementById('sx').getBoundingClientRect().top), view: view, vals: vals, sheet: C && C.S.sheet, n: surfaces().length
    };
  }
  function setScroll(px) { var top = topSurface(); var sc = top && mainScroller(top.el); if (sc) sc.scrollTop = px < 0 ? sc.scrollHeight : px; }
  /* The last thing in the list, at the end of the scroll: is it clear of whatever lies over the foot of the screen? */
  function endReach() {
    var top = topSurface(), sc = top && mainScroller(top.el);
    if (!sc) return null;
    var v = visRect(sc), last = null, lb = -1;
    [].forEach.call(sc.querySelectorAll('button, input, select, textarea, a, img, p, li, label, [role]'), function (e) {
      if (fb(e)) return;
      var det = e.closest('details:not([open])'); if (det && !e.closest('summary')) return;   /* in a closed fold */
      var q = e.getBoundingClientRect();
      if (q.width < 2 || q.height < 2 || cs(e).visibility !== 'visible' || cs(e).position === 'sticky' || cs(e).position === 'fixed') return;
      for (var p = e.parentElement; p && p !== sc; p = p.parentElement) {
        var ps = cs(p), pp = ps.position;
        if (pp === 'sticky' || pp === 'fixed') return;
        if (ps.overflowY !== 'visible' && p.getBoundingClientRect().bottom < q.bottom - 1) return;   /* cut off by a box of its own */
      }
      if (q.bottom > lb) { lb = q.bottom; last = e; }
    });
    if (!last) return null;
    var q = last.getBoundingClientRect(), x = Math.min(innerWidth - 3, Math.max(3, q.left + q.width / 2)), y = q.bottom - Math.min(6, q.height / 2);
    var n = y < innerHeight ? document.elementFromPoint(x, y) : null;
    var ok = !!n && (last.contains(n) || n.contains(last) || sc.contains(n) && Math.abs(n.getBoundingClientRect().bottom - q.bottom) < 40);
    return { ok: ok && q.bottom <= v.y + v.h + 1, last: clsOf(last) + ' "' + text(last, 20) + '"', bottom: Math.round(q.bottom), listBottom: Math.round(v.y + v.h), by: n && !ok ? clsOf(n) : '', screen: innerHeight };
  }
  /* What is left behind once everything is closed. */
  function leftovers(baseline) {
    var out = [], C = window.LEStudio;
    var ks = keys().filter(function (k) { return (baseline || []).indexOf(k) < 0; });
    if (ks.length) out.push('still open: ' + ks.join('; '));
    try { var bad = C.panels.check(true); if (bad && bad.length) out.push('state: ' + bad.join('; ')); } catch (e) {}
    var inert = [].slice.call(document.querySelectorAll('[inert]')).filter(function (e) { return shown(e); });
    if (inert.length) out.push('left inert: ' + inert.slice(0, 3).map(clsOf).join(', '));
    ['html', 'body', '#sx', '#sx-main', '#sx-tabs', '#sx-head'].forEach(function (s) {
      var e = document.querySelector(s);
      if (e && cs(e).pointerEvents === 'none') out.push(s + ' takes no touches');
    });
    if (window.scrollY || document.body.scrollTop || document.documentElement.scrollTop) out.push('the page is scrolled ' + (window.scrollY || document.body.scrollTop || document.documentElement.scrollTop));
    var tabs = document.getElementById('sx-tabs');
    if (tabs && shown(tabs) && !keys().length) {   /* with something still open over it the tab bar is meant to be covered */
      var b = tabs.querySelector('[data-panel-btn]');
      if (b && !hit(b)) { var q = b.getBoundingClientRect(), n = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); out.push('the tab bar cannot be touched' + (n ? ' (under ' + clsOf(n) + ')' : '')); }
    }
    return out;
  }
  function fields() {
    var top = topSurface();
    if (!top) return [];
    return [].slice.call(top.el.querySelectorAll('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="color"]):not([type="hidden"]):not([type="button"]):not([readonly]):not([disabled]), textarea:not([disabled])')).filter(shown).slice(0, 2).map(function (f, i) {
      f.setAttribute('data-mc-field', String(i));
      if (!hit(f)) { try { f.scrollIntoView({ block: 'center' }); } catch (e) {} }
      var p = hit(f);
      return { i: i, at: p, name: (f.getAttribute('aria-label') || f.placeholder || f.type).slice(0, 24), type: f.type || 'textarea' };
    });
  }
  function fieldSeen(i) {
    var f = document.querySelector('[data-mc-field="' + i + '"]');
    if (!f) return { gone: true };
    var q = f.getBoundingClientRect(), vv = window.visualViewport;
    var bottom = vv ? vv.offsetTop + vv.height : innerHeight;
    return { focused: document.activeElement === f, top: Math.round(q.top), bottom: Math.round(q.bottom), room: Math.round(bottom), seen: q.top >= 0 && q.bottom <= bottom + 1, hit: !!hit(f), value: f.value };
  }
  window.__mc = { surfaces: surfaces, keys: keys, tappables: function (inTop) { var t = inTop ? topSurface() : null; return tappables(t && t.kind !== 'mode' && t.kind !== 'start' ? t.el : t && t.kind === 'start' ? t.el : null); },
    point: point, measure: measure, rests: rests, dragPoints: dragPoints, scrollState: scrollState, setScroll: setScroll, endReach: endReach, leftovers: leftovers, fields: fields, fieldSeen: fieldSeen,
    topRect: function () { var t = topSurface(); return t ? rectOf(t.el) : null; } };
}

/* ---------- in node ---------- */
const SIZES = { '390x844': [390, 844], '390x664': [390, 664], '375x667': [375, 667], '360x740': [360, 740], '844x390': [844, 390], '844x340': [844, 340], '667x331': [667, 331], '932x380': [932, 380] };
/* Controls the crawl does not press: they leave the page, throw the design away or ask the system for something. */
const SKIP = /^(data-cmd=(newDesign|delete|deleteAll|present|install|reload|signOut|print|fullscreen|mode:expert|undo|redo)|data-s=(open|photo))$/;
const SKIP_LABEL = /^(delete|remove$|start again|start over|new design|print|install|update now|reload|present|play|record|expert|sign in|open in|paste|use my camera|take a photo|upload|choose (a )?(file|photo)|add (a |your )?photo|browse)/i;

/* The same surface? A panel by its id, tab and page (its title can carry a name of the moment); a mode by its id; a box or a
   popover by its class and the first word of its name, so that one popover is never taken for another. */
function same(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const drop = (k) => k.replace(/\.le-sheet\b/, ''), [pa, na] = drop(a).split(' "'), [pb, nb] = drop(b).split(' "');
  if (pa.replace(/<$/, '') !== pb.replace(/<$/, '')) return false;
  if (/^(panel|mode|start)/.test(pa)) return true;
  const w = (x) => String(x || '').replace(/[\d"]/g, '').toLowerCase().split(/[\s,]+/).filter((t) => t.length > 2);
  const A = w(na), B = w(nb);
  return (!A.length && !B.length) || A.some((t) => B.indexOf(t) >= 0);   /* (a name of the moment around it: "QUICK MAKER Quote card" is "Quote card") */
}

/* Safari's keyboard on a phone changes one thing only: visualViewport gets shorter. Playwright has no keyboard, so this
   stands in for it: __kb(300) takes 300 px from the bottom, __kb(0) gives them back. */
function keyboard() {
  const real = window.visualViewport;
  if (!real || window.__kb) return;
  const t = new EventTarget(), st = { kb: 0 };
  const fake = { get height() { return window.innerHeight - st.kb; }, get width() { return window.innerWidth; }, get offsetTop() { return 0; }, get offsetLeft() { return 0; }, get pageTop() { return window.scrollY; }, get pageLeft() { return 0; }, get scale() { return 1; },
    addEventListener: t.addEventListener.bind(t), removeEventListener: t.removeEventListener.bind(t), dispatchEvent: t.dispatchEvent.bind(t) };
  real.addEventListener('resize', () => t.dispatchEvent(new Event('resize')));
  Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true });
  window.__kb = (px) => { st.kb = px; t.dispatchEvent(new Event('resize')); t.dispatchEvent(new Event('scroll')); };
}

function Crawler(o) {
  const self = this;
  self.o = Object.assign({ engine: 'chromium', size: '390x844', theme: 'light', base: '', depth: 3, level: 'full', out: null, log: () => {} }, o);
  self.found = {};       // key -> { key, path, ctx }
  self.results = [];
  self.n = 0;
  self.t0 = Date.now();
  self.taps = 0;
}
Crawler.prototype.open = async function (browser) {
  this.browser = browser || this.browser;
  if (this.ctx) await this.ctx.close().catch(() => {});
  this.page = null;
  const [w, h] = SIZES[this.o.size] || this.o.size.split('x').map(Number);
  this.w = w; this.h = h;
  this.ctx = await this.browser.newContext({ viewport: { width: w, height: h }, isMobile: this.o.engine === 'chromium', hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: this.o.theme,
    userAgent: this.o.engine === 'webkit' ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : undefined });
  const theme = this.o.theme;
  await this.ctx.addInitScript((t) => {
    try {
      if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}');
      if (!localStorage.getItem('le-photo-setup')) localStorage.setItem('le-photo-setup', '"seen"');
      localStorage.setItem('theme', t); localStorage.setItem('le-theme', t);
    } catch (e) {}
  }, theme);
  await this.ctx.addInitScript(keyboard);
  await this.load();
};
Crawler.prototype.load = async function () {
  if (this.page) await this.page.close().catch(() => {});
  const page = this.page = await this.ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.on('filechooser', () => {});
  page.on('download', (d) => d.cancel().catch(() => {}));
  page.setDefaultTimeout(15000);
  await page.goto(this.o.base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.useSample, null, { timeout: 30000 });
  if (this.o.theme === 'dark') await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); });
  await page.evaluate(install);
  this.fingers = this.o.engine === 'chromium' ? await touch.real(page) : touch.synth(page);
  this.g = touch.gestures(page, this.fingers);
};
Crawler.prototype.ev = function (name, ...args) { return this.page.evaluate(([n, a]) => { return window.__mc[n].apply(null, a); }, [name, args]); };
Crawler.prototype.wait = function (ms) { return this.page.waitForTimeout(ms); };
/* Until nothing moves: no sheet on its way, no pending panel. */
Crawler.prototype.settle = async function (ms) {
  await this.wait(Math.min(ms == null ? 160 : ms, 160));
  let last = null, same = 0;
  for (let i = 0; i < 28; i++) {
    const st = await this.page.evaluate(() => {
      const C = window.LEStudio, p = C.panels.state ? C.panels.state() : {};
      const busy = !!(p.pending || document.querySelector('.le-moving, .sheet-drag, .is-closing, .is-drag, #sx-panel-body .le-load-wait, .le-load-wait'));
      const an = document.getAnimations ? document.getAnimations().filter((x) => x.playState === 'running' && x.effect && x.effect.getTiming && x.effect.getTiming().iterations !== Infinity && x.effect.target && !(x.effect.target.closest && x.effect.target.closest('.le-fb, .le-orb, .le-wave, .le-skel, .skel, #sx-main'))).length : 0;
      return { busy: busy || an > 0, key: window.__mc ? window.__mc.keys().join('+') : '' };
    }).catch(() => null);
    if (!st) break;
    if (!st.busy && st.key === last) { if (++same >= 1) break; } else same = 0;
    last = st.key;
    await this.wait(70);
  }
};
/* The resting editor in one of five states. Soft first; a new page when anything is left open. */
/* A state can also be "photo|<script>": the resting editor, then the script (a way straight into a deep place, so the
   search goes on from there: "photo|LEStudio.openPanel('apps')"). What the script opens counts as the resting state. */
Crawler.prototype.reset = async function (ctxFull, hard) {
  const bar = ctxFull.indexOf('|'), ctxName = bar < 0 ? ctxFull : ctxFull.slice(0, bar), ctxJs = bar < 0 ? '' : ctxFull.slice(bar + 1);
  const soft = async () => {
    if (!/\/studio\/(\?|#|$)/.test(this.page.url())) return false;
    if (!(await this.page.evaluate(() => !!(window.__mc && window.LEStudio)).catch(() => false))) return false;
    const open = await this.ev('keys').catch(() => []);
    for (let i = 0; i < Math.min(3, open.length); i++) { await this.page.keyboard.press('Escape').catch(() => {}); await this.wait(50); }
    return this.page.evaluate(async (name) => {
      const C = window.LEStudio;
      try { C.closePop(); C.closeModal(); } catch (e) {}
      try { const m = C.modes.active(); if (m) C.modes.leave(m, 'cancel'); } catch (e) {}
      try { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); } catch (e) {}
      try { if (C.S.panel) C.closePanel(); } catch (e) {}
      try { C.scene.setTool && C.scene.setTool('select'); } catch (e) {}
      if (name === 'start') { try { C.showStart(); } catch (e) { return false; } return true; }
      try { C.useSample(); } catch (e) { return false; }
      await new Promise((r) => setTimeout(r, 120));
      try { if (C.S.panel) C.closePanel(); } catch (e) {}
      const sc = C.scene, ls = sc.layers();
      if (name === 'text') { C.addText({ text: 'Hello there' }); }
      else if (name === 'shape') { C.addShape('rect'); }
      else if (name === 'none') { sc.select([]); }
      else if (ls[0]) sc.select([ls[0].id]);
      await new Promise((r) => setTimeout(r, 150));
      if (name === 'text' && sc._commitEdit) { try { sc._commitEdit(true); } catch (e) {} }
      return true;
    }, ctxName).catch(() => false);
  };
  let ok = !hard && await soft();
  if (ok) {
    await this.settle(350);
    await this.page.evaluate(() => { const C = window.LEStudio; try { C.closePop(); C.closeModal(); if (C.S.panel) C.closePanel(); } catch (e) {} });
    await this.settle(300);
    const open = await this.ev('keys').catch(() => ['?']);
    const want = ctxName === 'start' ? 1 : 0;
    if (open.length > want || (ctxName === 'start') !== (open.length === 1 && /^start/.test(open[0]))) ok = false;
  }
  if (!ok) {
    await this.load();
    ok = await soft();
    await this.settle(500);
    await this.page.evaluate(() => { const C = window.LEStudio; try { C.closePop(); C.closeModal(); if (C.S.panel) C.closePanel(); } catch (e) {} });
    await this.settle(300);
  }
  if (ctxJs) { await this.page.evaluate(ctxJs).catch(() => {}); await this.settle(700); }
  this.baseline = await this.ev('keys').catch(() => []);
  return ok;
};
Crawler.prototype.tapAt = async function (p) {
  if (this.o.engine === 'chromium') await this.g.tap(p);
  else { await this.page.touchscreen.tap(p.x, p.y); await this.wait(60); }
};
/* One tap on a described control. */
Crawler.prototype.tap = async function (d, inTop) {
  let p = await this.ev('point', d, !!inTop);
  if (p.err) { await this.wait(250); p = await this.ev('point', d, !!inTop); }
  if (p.err) return p;
  await this.wait(40);
  p = await this.ev('point', d, !!inTop);
  if (p.err) return p;
  await this.tapAt(p);
  this.taps++;
  return p;
};
/* Opens a surface again by its taps. */
Crawler.prototype.replay = async function (s) {
  await this.reset(s.ctx);
  for (let i = 0; i < s.path.length; i++) {
    const r = await this.tap(s.path[i], i > 0 || s.ctx.indexOf('|') > 0);
    if (r.err) return { err: 'step ' + (i + 1) + ' (' + (s.path[i].label || s.path[i].sig) + '): ' + r.err + (r.by ? ' by ' + r.by : '') };
    await this.settle(i === s.path.length - 1 ? 520 : 420);
  }
  const keys = await this.ev('keys');
  if (!keys.some((k) => same(k, s.key))) return { err: 'opened ' + (keys.join(' + ') || 'nothing') + ' instead' };
  return { ok: true };
};
Crawler.prototype.shot = async function (name) {
  if (!this.o.out) return null;
  const f = require('path').join(this.o.out, name + '.png');
  await this.page.screenshot({ path: f }).catch(() => {});
  return f;
};

/* A finger dragged from a to b the way a thumb does it: a few moves, then a lift. Chromium only. */
Crawler.prototype.swipe = async function (a, dy, o) {
  o = o || {};
  await this.g.drag(a, { x: a.x + (o.dx || 0), y: a.y + dy }, { steps: o.steps || 7, pace: o.pace || 14, rest: o.rest == null ? 260 : o.rest });
};
/* The finger's part, read from the page (WebKit): would a touch here be allowed to scroll? */
Crawler.prototype.touchRead = function (p) {
  return this.page.evaluate((q) => {
    const n = document.elementFromPoint(q.x, q.y);
    if (!n) return { prevented: false };
    const mk = (type, y) => { const ev = new Event(type, { bubbles: true, cancelable: true, composed: true }); const t = [{ identifier: 7, target: n, clientX: q.x, clientY: y, pageX: q.x, pageY: y }]; Object.defineProperty(ev, 'touches', { value: t }); Object.defineProperty(ev, 'targetTouches', { value: t }); Object.defineProperty(ev, 'changedTouches', { value: t }); return ev; };
    const a = mk('touchstart', q.y); n.dispatchEvent(a);
    const b = mk('touchmove', q.y - 30); n.dispatchEvent(b);
    const c = mk('touchend', q.y - 30); n.dispatchEvent(c);
    return { prevented: a.defaultPrevented || b.defaultPrevented };
  }, p);
};

/* The checks on the surface that is open now. `s` is its record; faults and notes are added to it. */
Crawler.prototype.check = async function (s) {
  const self = this, chromium = this.o.engine === 'chromium';
  /* always the page of now: a check may open a fresh one on its way (reset, load), and the old one is closed */
  const page = new Proxy({}, { get: (t, k) => { const v = self.page[k]; return typeof v === 'function' ? v.bind(self.page) : v; } });
  const level = this.o.level;
  const slug = String(++this.n).padStart(3, '0') + '-' + s.key.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase();
  s.shot = await this.shot(slug);
  const m = await this.ev('measure');
  if (!m) { s.faults.push('nothing is open'); return; }
  s.rect = m.rect; s.kind = m.kind; s.closeBtn = m.close; s.scroll = m.scroll;
  m.faults.forEach((f) => s.faults.push(f));
  m.notes.forEach((f) => s.notes.push(f));
  if (level === 'look') { (await this.ev('rests')).forEach((f) => s.faults.push(f)); return; }

  /* --- the finger on the list --- */
  const dp = await this.ev('dragPoints');
  if (dp && dp.pts && dp.max > 12) {
    s.scrollMax = dp.max;
    const dead = [], blockedSlider = [];
    for (const p of dp.pts) {
      if (!p.inList) continue;
      await this.ev('setScroll', 0);
      const a = await this.ev('scrollState');
      if (!same(a.key, s.key)) break;
      let moved = false, why = p.block, lifted = false;
      if (chromium) {
        const dy = -Math.min(210, Math.max(120, p.y - 70));   /* a thumb's swipe: about 200 px in a fifth of a second */
        await this.swipe(p, dy, { steps: 6, pace: 9 });
        let b = await this.ev('scrollState');
        if (b.key !== a.key) { s.faults.push('a drag up from the ' + p.on + ' at ' + p.x + ',' + p.y + ' changed what is open (' + b.key + ')'); break; }
        if (b.page || b.sx) s.faults.push('the page behind moved ' + (b.page || b.sx) + ' px with a drag on the ' + p.on);
        if (b.vals !== a.vals && p.on !== 'slider') s.notes.push('a vertical drag on the ' + p.on + ' at ' + p.x + ',' + p.y + ' changed a slider');
        if (b.vals !== a.vals && p.on === 'slider') blockedSlider.push(p.x + ',' + p.y);
        if (b.view !== a.view && s.kind !== 'panel') s.notes.push('the canvas moved under a drag on the ' + p.on);
        lifted = b.h > a.h + 20 || b.y < a.y - 20;
        moved = b.top > a.top + 15 || lifted;
        if (!moved && b.max <= 12) moved = true;   /* it has risen to its full height and all of it shows */
        if (!moved && lifted === false && b.max > 12) {
          /* once more: the first drag may have been taken as the sheet's (already full) */
          await this.swipe(p, dy, { steps: 6, pace: 9 });
          b = await this.ev('scrollState');
          moved = b.top > a.top + 15 || b.h > a.h + 20;
        }
        if (lifted) {
          /* the sheet rose: from the same place the list must now scroll */
          await this.settle(300);
          const c0 = await this.ev('scrollState');
          if (c0.max > 12) {
            const q = Object.assign({}, p, { y: Math.min(p.y, this.h - 120) });
            await this.swipe(q, -150);
            const c1 = await this.ev('scrollState');
            if (!(c1.top > c0.top + 15) && !(c1.h > c0.h + 20)) s.notes.push('after the sheet rose, a second drag at ' + q.x + ',' + q.y + ' did not scroll');
          }
          /* back to where the sheet was for the next point */
          if (s.kind === 'panel') await this.restoreSheet(a.sheet);
          else { const re0 = await this.replay(s); if (re0.err) break; }
        }
      } else {
        const t = await this.touchRead(p);
        moved = !p.block && !t.prevented;
        if (t.prevented) why = (why ? why + '; ' : '') + 'touchmove is cancelled';
      }
      if (!moved) dead.push('the ' + p.on + ' at ' + p.x + ',' + p.y + ' (' + p.cls.slice(0, 40) + ')' + (why ? ': ' + why : ''));
    }
    if (blockedSlider.length) s.faults.push('a vertical drag starting on a slider moved the slider (' + blockedSlider.join(' ') + ')');
    if (dead.length) s.faults.push('a finger here does not scroll: ' + dead.slice(0, 4).join(' | ') + (dead.length > 4 ? ' +' + (dead.length - 4) : ''));

    /* to the very end, and back */
    await this.ev('setScroll', 0);
    const c = { x: dp.vis.x + dp.vis.w * 0.5, y: dp.vis.y + dp.vis.h * 0.7 };
    let st = await this.ev('scrollState'), stuck = 0, drags = 0;
    if (chromium) {
      while (drags < 60 && stuck < 3) {
        const before = st.top, hBefore = st.h;
        const v = await this.ev('dragPoints', true);
        if (!v || !v.vis) break;
        const from = { x: v.vis.x + v.vis.w * 0.5, y: v.vis.y + v.vis.h * 0.78 };
        await this.swipe(from, -Math.max(170, v.vis.h * 0.62), { steps: 5, pace: 10, rest: 200 });
        st = await this.ev('scrollState');
        drags++;
        if (process.env.MC_DEBUG) console.log('   drag', drags, JSON.stringify(from), JSON.stringify(st));
        if (drags === 6 && st.max - st.top > 1200 && st.top > 300) { await this.ev('setScroll', st.max - 500); st = await this.ev('scrollState'); }   /* a long list: the finger has shown it scrolls; on to its last screen */
        if (st.top <= before + 2 && st.h <= hBefore + 2) stuck++; else stuck = 0;
        if (st.max > 0 && st.top >= st.max - 2) break;
        if (!same(st.key, s.key)) break;
      }
      void c;
    } else {
      for (let i = 0; i < 40; i++) { await page.mouse.move(c.x, c.y); await page.mouse.wheel(0, 600); await this.wait(60); st = await this.ev('scrollState'); if (st.top >= st.max - 2) break; }
    }
    if (st.max > 2 && st.top < st.max - 4) s.faults.push('the end of the list cannot be reached: stops at ' + st.top + ' of ' + st.max);
    else {
      const er = await this.ev('endReach');
      s.endShot = await this.shot(slug + '-end');
      if (er && !er.ok) s.faults.push('the last row (' + er.last + ') ends at ' + er.bottom + ' px, the list at ' + er.listBottom + (er.by ? ', under ' + er.by : ''));
    }
    if (chromium) {
      /* back to the top with the finger */
      let back = 0;
      st = await this.ev('scrollState');
      while (st.top > 2 && back < 60) {
        const vis = (await this.page.evaluate(() => { const t = window.__mc.surfaces(); return t.length ? window.__mc.topRect() : null; }));
        if (!vis) break;
        const top0 = st.top;
        const from = { x: dp.vis.x + dp.vis.w * 0.5, y: Math.max(dp.vis.y + 24, Math.min(this.h - 140, dp.vis.y + dp.vis.h * 0.35)) };   /* on the list, not on a picture or a bar above it */
        await this.swipe(from, Math.min(this.h - from.y - 30, 300), { steps: 5, pace: 10, rest: 200 });
        st = await this.ev('scrollState');
        back++;
        if (!same(st.key, s.key)) { s.faults.push('scrolling back up closed it at ' + top0 + ' px from the top'); break; }
        if (st.top >= top0 - 2) { s.faults.push('scrolling back up stops at ' + st.top + ' px'); break; }
        if (back === 4 && st.top > 900) { await this.ev('setScroll', 400); st = await this.ev('scrollState'); }
      }
    }
  } else if (dp && dp.none && chromium && s.kind === 'panel') {
    /* nothing to scroll: a drag up still has to do something sensible (lift the sheet) and never move the page */
    const r = await this.ev('topRect'), a = await this.ev('scrollState');
    if (r && r.h > 160) {
      await this.swipe({ x: r.x + r.w / 2, y: r.y + Math.min(r.h * 0.6, r.h - 40) }, -120);
      const b = await this.ev('scrollState');
      if (b.page || b.sx) s.faults.push('the page behind moved with a drag on a sheet that has nothing to scroll');
      await this.restoreSheet(a.sheet);
    }
  }
  if (level === 'scroll') { (await this.ev('rests')).forEach((f) => s.faults.push(f)); return; }

  /* --- typing with the keyboard's share of the screen gone --- */
  let re = await this.replay(s);
  if (!re.err) {
    await this.ev('fields');   /* brings the first field into view; the panel's top row may fold away as it scrolls */
    await this.wait(500);
    const fs = await this.ev('fields');
    for (const f of fs.slice(0, 1)) {
      if (!f.at) { s.notes.push('the field "' + f.name + '" could not be brought under a finger'); continue; }
      await this.tapAt(f.at);
      await this.wait(250);
      await page.evaluate((px) => window.__kb(px), Math.min(300, Math.round(this.h * 0.55)));
      await this.settle(450);
      let fsn = await this.ev('fieldSeen', f.i);
      if (fsn.gone) { s.notes.push('the field "' + f.name + '" went away when the keyboard came'); }
      else {
        if (!fsn.focused) s.notes.push('the field "' + f.name + '" is not focused after a tap');
        if (!fsn.seen || !fsn.hit) { s.faults.push('with the keyboard up the field "' + f.name + '" is out of sight (' + fsn.top + ' to ' + fsn.bottom + ' of ' + fsn.room + ')'); s.kbShot = await this.shot(slug + '-kb'); }
        if (fsn.focused && /text|search|textarea|number|email|url|tel/.test(f.type)) {
          await page.keyboard.type(f.type === 'number' ? '7' : 'ab');
          const after = await this.ev('fieldSeen', f.i);
          if (!after.gone && after.value === fsn.value) s.notes.push('typing in "' + f.name + '" changed nothing');
        }
      }
      await page.evaluate(() => { window.__kb(0); if (document.activeElement) document.activeElement.blur(); });
      await this.settle(450);
      const back = await this.ev('measure');
      if (back) back.faults.filter((x) => /off screen|covered|Close cannot/.test(x)).forEach((x) => s.faults.push('after the keyboard went: ' + x));
    }
  }

  /* --- every way out, and nothing left behind --- */
  const base = s.path.length ? this.baseline : [];   /* opened straight by a script, the surface is itself part of where that leaves the page */
  const ways = ['escape', 'x', 'backdrop', 'pull', 'back'];
  for (const way of ways) {
    re = await this.replay(s);
    if (re.err) { s.notes.push('could not reopen for "' + way + '": ' + re.err); continue; }
    const mm = await this.ev('measure');
    if (!mm) continue;
    /* closed while scrolled down (the way before this one), it opens at its top again */
    if (mm.scroll && mm.scroll.top > 2) s.faults.push('closed and opened again it starts ' + mm.scroll.top + ' px down');
    await this.ev('setScroll', 400);
    await this.wait(120);
    if (way === 'escape') { await page.keyboard.press('Escape'); }
    else if (way === 'x') { if (!mm.close) continue; await this.tapAt(mm.close.at); }
    else if (way === 'backdrop') {
      if (mm.kind === 'mode' || mm.kind === 'start' || mm.rect.y < 70) continue;
      await this.tapAt({ x: this.w / 2, y: Math.max(60, Math.min(mm.rect.y - 24, 150)) });
    } else if (way === 'pull') {
      if (!chromium || mm.kind === 'mode' || mm.kind === 'start' || mm.rect.y < 40) continue;
      await this.swipe({ x: this.w / 2, y: mm.rect.y + 9 }, Math.min(this.h - mm.rect.y - 20, 420), { steps: 6, pace: 8, rest: 300 });
    }
    else if (way === 'back') {
      await this.wait(900);   /* the studio keeps one history entry while something is open (le-studio.js, "Back closes") */
      await page.evaluate(() => history.back());
      await this.wait(500);
      if (!/\/studio\//.test(page.url()) || !(await page.evaluate(() => !!window.__mc).catch(() => false))) { s.faults.push('Back left the studio instead of closing it'); await this.load(); continue; }
    }
    await this.settle(650);
    let left = [], still = [];
    for (let t = 0; t < 8; t++) {   /* a Done that renders a picture first takes its time */
      const open = (await this.ev('keys')).filter((k) => !base.some((b) => same(b, k)));
      left = await this.ev('leftovers', base);
      still = open.filter((k) => same(k, s.key));
      if (left.some((x) => /^state:/.test(x)) && t < 3) { await this.wait(700); continue; }   /* a sheet on its way is not at rest yet */
      if (!still.length) break;
      if (way !== 'x' && way !== 'back') break;
      await this.wait(400);
    }
    if (way === 'x' && still.length && !mm.close.sure) s.notes.push('its ' + mm.close.label + ' button did not close it');
    else if (way === 'x' && still.length) s.faults.push('its ' + mm.close.label + ' button did not close it');
    else if (way === 'escape' && still.length && mm.kind !== 'panel') s.notes.push('Escape does not close it');
    else if (way === 'pull' && still.length) s.notes.push('a pull down on its top edge does not close it');
    else if (way === 'backdrop' && still.length && mm.kind !== 'panel') s.notes.push('a tap outside does not close it');
    else if (way === 'back' && still.length) s.faults.push('Back does not close it');
    left.filter((x) => !/^still open/.test(x)).forEach((x) => s.faults.push('after ' + way + ': ' + x));
  }

  /* --- five fast reopens --- */
  if (s.closeBtn) {
    await this.reset(s.ctx);
    let ok = true;
    for (let i = 0; i < s.path.length - 1 && ok; i++) { const r = await this.tap(s.path[i], i > 0 || s.ctx.indexOf('|') > 0); if (r.err) ok = false; await this.settle(420); }
    const last = s.path[s.path.length - 1], js = s.path.length ? '' : s.ctx.slice(s.ctx.indexOf('|') + 1);
    if (ok && (last || js)) {
      for (let i = 0; i < 5; i++) {
        const r = js ? (await page.evaluate(js).catch(() => {}), {}) : await this.tap(last, s.path.length > 1 || s.ctx.indexOf('|') > 0);
        if (r.err) { await this.wait(200); continue; }
        await this.wait(90);
        if (i < 4) { const mm = await this.ev('measure'); if (mm && mm.close && same(mm.key, s.key)) { await this.tapAt(mm.close.at); await this.wait(70); } }
      }
      await this.settle(900);
      const keys = await this.ev('keys');
      const isOpen = keys.some((k) => same(k, s.key));
      const mm = isOpen ? await this.ev('measure') : null;
      if (!isOpen) s.notes.push('after five fast taps it is ' + (keys.length ? 'on ' + keys.join(' + ') : 'closed'));
      else if (mm) mm.faults.filter((x) => /off screen|see-through|covered|only \d+ px/.test(x)).forEach((x) => s.faults.push('after five fast reopens: ' + x));
      const bad = await page.evaluate(() => { try { return window.LEStudio.panels.check(true); } catch (e) { return []; } });
      if (bad.length) s.faults.push('after five fast reopens: ' + bad.join('; '));
      s.fastShot = await this.shot(slug + '-fast');
    }
  }

  /* --- A, then B: with this open, a tab of the tab bar (when it can be touched) opens that panel and nothing of this stays --- */
  re = await this.replay(s);
  if (!re.err) {
    const other = /panel:text/.test(s.key) ? 'elements' : 'text';
    const p = await page.evaluate((id) => { const b = document.querySelector('#sx-tabs [data-panel-btn="' + id + '"]'); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const n = document.elementFromPoint(x, y); return n && b.contains(n) ? { x, y } : null; }, other);
    if (p) {
      await this.tapAt(p);
      await this.settle(700);
      const keys = await this.ev('keys');
      const mine = keys.filter((k) => same(k, s.key));
      if (!keys.some((k) => k.indexOf('panel:' + other) === 0)) s.notes.push('with it open, the ' + other + ' tab opened ' + (keys.join(' + ') || 'nothing'));
      else if (mine.length && s.kind !== 'mode') s.faults.push('two things open at once: it stays open over the ' + other + ' panel');
      const bad = await page.evaluate(() => { try { return window.LEStudio.panels.check(true); } catch (e) { return []; } });
      if (bad.length) s.faults.push('after the ' + other + ' tab: ' + bad.join('; '));
    }
  }

  /* --- turned and turned back --- */
  re = await this.replay(s);
  if (!re.err) {
    await page.setViewportSize(this.h > this.w ? (this.w === 390 ? { width: 844, height: 340 } : { width: this.h, height: this.w }) : { width: 390, height: 664 });
    await this.settle(900);
    const t1 = await this.ev('measure');
    s.turnShot = await this.shot(slug + '-turned');
    if (!t1) s.notes.push('turning the phone closed it');
    else t1.faults.filter((x) => /off screen|see-through|covered|Close cannot|only \d+ px|shows only/.test(x)).forEach((x) => s.faults.push('turned: ' + x));
    await page.setViewportSize({ width: this.w, height: this.h });
    await this.settle(900);
    const t2 = await this.ev('measure');
    if (t2) t2.faults.filter((x) => /off screen|see-through|covered|Close cannot|only \d+ px|shows only/.test(x)).forEach((x) => s.faults.push('turned back: ' + x));
    const bad = await page.evaluate(() => { try { return window.LEStudio.panels.check(true); } catch (e) { return []; } });
    if (bad.length) s.faults.push('turned back: ' + bad.join('; '));
    (await this.ev('rests')).forEach((f) => s.faults.push(f));
  }
};
Crawler.prototype.restoreSheet = async function (name) {
  await this.page.evaluate((n) => { const C = window.LEStudio; try { if (C.S.panel && n && C.S.sheet !== n && C.sheet) C.sheet(n); } catch (e) {} }, name).catch(() => {});
  await this.settle(380);
};

/* Finds what opens from the surface at `path` (already open) and goes into each new one. */
Crawler.prototype.explore = async function (ctxName, path, depth, parentKey) {
  const self = this;
  const inTop = path.length > 0 || ctxName.indexOf('|') > 0;
  let list = await this.ev('tappables', inTop);
  list = list.filter((d) => !SKIP.test(d.sig) && !SKIP_LABEL.test(d.label) && !(d.tag === 'SELECT'));
  if (this.o.only && depth === 0) list = list.filter((d) => this.o.only.test(d.sig + ' ' + d.label));
  /* from the resting editor: the tab bar and the tool strip first, the header last (its search leads everywhere) */
  if (depth === 0) list.sort((a, b) => b.y - a.y);
  if (this.o.part && depth === 0) list = list.filter((d, i) => i % this.o.part[1] === this.o.part[0] - 1);
  const before = await this.ev('keys');
  let dirty = false;
  for (const d of list) {
    if (this.o.max && Object.keys(this.found).length >= this.o.max) return;
    if (this.stop && this.stop()) return;
    if (dirty) {
      await this.reset(ctxName);
      let ok = true;
      for (let i = 0; i < path.length && ok; i++) { const r = await this.tap(path[i], i > 0 || ctxName.indexOf('|') > 0); if (r.err) ok = false; await this.settle(420); }
      if (!ok) { this.o.log('  (lost the way back to ' + (parentKey || ctxName) + ')'); return; }
      dirty = false;
    }
    const url = this.page.url();
    const r = await this.tap(d, inTop).catch((e) => ({ err: String(e.message || e).split('\n')[0] }));
    if (r.err) { if (r.err === 'covered' && depth === 0) this.o.log('  covered: ' + (d.label || d.sig) + ' by ' + r.by); continue; }
    await this.settle(480);
    if (this.page.url().split('?')[0].split('#')[0] !== url.split('?')[0].split('#')[0] || !(await this.page.evaluate(() => !!window.__mc).catch(() => false))) {
      this.o.log('  left the page: ' + (d.label || d.sig));
      await this.load(); dirty = true; continue;
    }
    const after = await this.ev('keys');
    const fresh = after.filter((k) => before.indexOf(k) < 0);
    if (!fresh.length) {
      if (after.length < before.length) dirty = true;   /* it closed what we were in */
      continue;
    }
    dirty = true;
    const key = fresh[fresh.length - 1];
    if (this.found[key]) continue;
    if (this.o.claim && !this.o.claim(key)) { this.found[key] = { key }; continue; }   /* another process has it */
    const s = { key, ctx: ctxName, path: path.concat([d]), from: parentKey || ctxName, faults: [], notes: [], depth };
    this.found[key] = s;
    this.results.push(s);
    this.o.log('[' + this.results.length + '] ' + Math.round((Date.now() - this.t0) / 1000) + 's ' + key + '   <- ' + s.path.map((p) => p.label || p.sig).join(' > '));
    try { await this.check(s); } catch (e) { s.faults.push('the check threw: ' + String(e.message || e).split('\n')[0]); }
    s.faults = Array.from(new Set(s.faults)); s.notes = Array.from(new Set(s.notes));
    s.faults.forEach((f) => this.o.log('      FAULT ' + f));
    if (this.o.onResult) this.o.onResult(s);
    if (depth + 1 < this.o.depth) {
      const re = await this.replay(s);
      if (!re.err) await this.explore(ctxName, s.path, depth + 1, key);
    }
  }
};
/* Visits a list of surfaces found by an earlier crawl (their taps) and checks each. A page is used for a handful of
   surfaces of one way in, then thrown away; a page that dies is replaced and the surface tried again; and a fault counts
   when a fresh page shows it a second time (seen once only, it becomes a note). */
const shape = (f) => f.replace(/-?\d+(\.\d+)?/g, '#').replace(/"[^"]*"/g, '""').slice(0, 60);
Crawler.prototype.visit = async function (list) {
  let used = 0, ctx = null;
  for (const src of list) {
    if (this.stop && this.stop()) return;
    let s = null;
    const seen = [];
    for (let go = 0; go < 3; go++) {
      const r = { key: src.key, ctx: src.ctx, path: src.path, from: src.from, faults: [], notes: [], depth: src.depth, tries: go + 1 };
      let died = false;
      try {
        if (go || used >= 5 || ctx !== src.ctx || !this.page || this.page.isClosed()) { await this.open(); used = 0; ctx = src.ctx; }
        used++;
        const re = await this.replay(r);
        if (re.err) { r.missing = re.err; s = r; continue; }
        if (seen.length) this.n--;   /* the second look writes over the first one's pictures */
        await this.check(r);
      } catch (e) {
        const m = String(e.message || e).split('\n')[0];
        died = /closed|crash|Target|Timeout|timeout|context was destroyed/.test(m);
        r.faults.push('the check threw: ' + m);
      }
      r.faults = Array.from(new Set(r.faults)); r.notes = Array.from(new Set(r.notes));
      s = r;
      if (died) continue;
      if (this.page && this.page.errors.length) { this.page.errors.splice(0).forEach((m) => r.faults.push('an error: ' + m.slice(0, 120))); }
      if (!r.faults.length) { seen.forEach((f) => r.notes.push('once only: ' + f)); break; }
      if (seen.length) {
        const was = seen.map(shape);
        r.faults.filter((f) => was.indexOf(shape(f)) < 0).forEach((f) => r.notes.push('once only: ' + f));
        seen.filter((f) => !r.faults.some((x) => shape(x) === shape(f))).forEach((f) => r.notes.push('once only: ' + f));
        r.faults = r.faults.filter((f) => was.indexOf(shape(f)) >= 0);
        break;
      }
      if (this.o.level === 'look') break;
      seen.push.apply(seen, r.faults);
    }
    this.results.push(s);
    this.o.log('[' + this.results.length + '/' + list.length + '] ' + Math.round((Date.now() - this.t0) / 1000) + 's ' + s.key + (s.missing ? '   NOT OPENED: ' + s.missing : ''));
    s.faults.forEach((f) => this.o.log('      FAULT ' + f));
    if (this.o.onResult) this.o.onResult(s);
  }
};
Crawler.prototype.crawl = async function (ctxNames) {
  for (const c of ctxNames) {
    this.o.log('--- from: ' + c + ' ---');
    await this.reset(c, true);
    if (c.indexOf('|') > 0) {
      const keys = await this.ev('keys');
      const key = keys[keys.length - 1];
      if (!key) { this.o.log('  (opened nothing)'); continue; }
      if (!this.found[key] && (!this.o.claim || this.o.claim(key))) {
        const s = { key, ctx: c, path: [], from: c, faults: [], notes: [], depth: 0 };
        this.found[key] = s; this.results.push(s);
        this.o.log('[' + this.results.length + '] ' + Math.round((Date.now() - this.t0) / 1000) + 's ' + key);
        try { await this.check(s); } catch (e) { s.faults.push('the check threw: ' + String(e.message || e).split('\n')[0]); }
        s.faults = Array.from(new Set(s.faults)); s.notes = Array.from(new Set(s.notes));
        s.faults.forEach((x) => this.o.log('      FAULT ' + x));
        if (this.o.onResult) this.o.onResult(s);
        await this.reset(c);
      }
    }
    await this.explore(c, [], 0, null);
  }
};

module.exports = { install, Crawler, SIZES, same };

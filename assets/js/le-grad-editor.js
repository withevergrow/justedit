/* JustEdit: the gradient editing controls shared by the studio's Gradient maker (le-studio-gradients.js) and the
   /gradient-maker/ page (le-tool-gradient.js). No studio context needed: every part takes plain options and LE.grad.

   window.LEGradEditor
     stopBar(o)    -> { el, set(spec), select(i), selected() }
         o: { G, spec, max (9), slots (bool: even slots, drag reorders; mesh), onInput(spec) while dragging,
              onCommit(spec) on release or any discrete change, onSelect(i), pickColor(anchor, value, cb(v, live)) }
         Click the bar to add a colour (the colour under the pointer), drag a stop to move it (past a neighbour reorders),
         drag it well off the bar to remove it, double click to change its colour. Keys on a stop: Left/Right move 1%
         (Shift 10%), Home/End, Delete or Backspace remove, Enter or Space change the colour.
     angleDial(o)  -> { el, set(deg) }    o: { value, label, onInput(deg), onCommit(deg) }   0 = to the right, 90 = down
         Drag round the dial (snaps to 45 degree marks within 4 degrees, Shift snaps to 15), click a mark, or type.
     typeSwitch(o) -> { el, set(id) }     o: { value, items: [[id, label]], onChange(id), label }
     swatches(o)   -> { el, set(colors) } o: { colors, label, onPick(color), dropTarget: () => stopBar }
         A tap gives the selected stop that colour; dragging a swatch onto the stop bar adds a stop there.
     contrast(G, spec) -> Promise<{ white, ink, best }>   each { ratio, level: 'good' | 'large' | 'low' }
         Worst case over the rendered gradient (a small render, 5th and 95th percentiles of brightness).
     readable(o)   -> { el, update(spec) }  o: { G, label }  plain-words line plus "Aa" samples on the gradient
     cssOf(G, spec) -> string            CSS for linear, radial, conic and the CSS-able shapes ('' when there is none)
     svgOf(G, spec, w, h) -> string      SVG for linear, radial and conic ('' for the rest)
     colorAt(G, spec, t), stopsOf(spec), withColors(G, spec, colors, stops), INK
   Styles: assets/css/le-grad-editor.css (tokens only). */
(function () {
  'use strict';
  var INK = '#111113';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function r4(v) { return Math.round(v * 1e4) / 1e4; }
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function hex6(c) {
    c = String(c || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c);
    if (m) { var x = m[1]; if (x.length === 3) x = x.split('').map(function (k) { return k + k; }).join(''); return ('#' + x.slice(0, 6)).toUpperCase(); }
    var cx = hex6.cx || (hex6.cx = document.createElement('canvas').getContext('2d'));
    cx.fillStyle = '#000'; cx.fillStyle = c;
    return /^#/.test(cx.fillStyle) ? cx.fillStyle.toUpperCase() : '#000000';
  }
  function rgbOf(c) { var x = hex6(c); return [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]; }
  function lum(r, g, b) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function ratio(a, b) { var hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05); }
  var ICON = {
    linear: '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="lge-il" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity=".15"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="url(#lge-il)"/></svg>',
    radial: '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="lge-ir"><stop offset="0" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".12"/></radialGradient></defs><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="url(#lge-ir)"/></svg>',
    conic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="currentColor" fill-opacity=".14"/><path d="M12 12V3.5h4a4.5 4.5 0 0 1 4.5 4.5v4z" fill="currentColor"/><path d="M12 12h8.5v4a4.5 4.5 0 0 1-4.5 4.5h-4z" fill="currentColor" fill-opacity=".6"/><path d="M12 12v8.5H8A4.5 4.5 0 0 1 3.5 16v-4z" fill="currentColor" fill-opacity=".35"/></svg>',
    mesh: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="currentColor" fill-opacity=".12"/><circle cx="8.5" cy="8.5" r="4" fill="currentColor" fill-opacity=".85"/><circle cx="15.5" cy="15" r="4.5" fill="currentColor" fill-opacity=".5"/><circle cx="16" cy="7.5" r="2.5" fill="currentColor" fill-opacity=".3"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18" cy="12" r="1.8" fill="currentColor"/></svg>'
  };

  /* ---------- Stops: positions, the colour under a point, new specs ---------- */
  function stopsOf(spec) {
    var n = spec && spec.colors ? spec.colors.length : 0, s = spec && spec.stops;
    if (Array.isArray(s) && s.length === n && n > 1) return s.map(function (v) { return clamp(+v || 0, 0, 1); });
    var out = [];
    for (var i = 0; i < n; i++) out.push(n > 1 ? i / (n - 1) : 0);
    return out;
  }
  function even(st) { var n = st.length; return st.every(function (v, i) { return Math.abs(v - i / (n - 1)) < 1e-4; }); }
  function mixHex(a, b, t) {
    var A = rgbOf(a), B = rgbOf(b);
    return '#' + [0, 1, 2].map(function (k) { return ('0' + Math.round(A[k] + (B[k] - A[k]) * t).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function colorAt(G, spec, t) {
    if (G && typeof G.colorAt === 'function') { try { var v = G.colorAt(spec, t); if (v) return hex6(v); } catch (e) { /* fall back */ } }
    var st = stopsOf(spec), cs = spec.colors;
    if (t <= st[0]) return hex6(cs[0]);
    for (var i = 0; i < st.length - 1; i++) {
      if (t <= st[i + 1]) {
        var span = st[i + 1] - st[i], f = span > 0 ? (t - st[i]) / span : 0;
        if (G && G.mixLab && G.lab && G.hex) { try { return hex6(G.hex(G.mixLab(G.lab(cs[i]), G.lab(cs[i + 1]), f))); } catch (e) { /* plain mix */ } }
        return mixHex(cs[i], cs[i + 1], f);
      }
    }
    return hex6(cs[cs.length - 1]);
  }
  /* New colours (and positions) for a spec: mesh points take the colours in turn, the palette name goes. */
  function withColors(G, spec, colors, stops) {
    var n = clone(spec) || {};
    n.colors = colors.slice();
    if (stops && stops.length === colors.length && !even(stops)) n.stops = stops.map(r4); else delete n.stops;
    if (Array.isArray(n.points)) n.points = n.points.map(function (p, i) { return { x: p.x, y: p.y, color: n.colors[i % n.colors.length] }; });
    delete n.palette; delete n.id;
    var c = G && G.clean ? G.clean(n) : n;
    return c || n;
  }
  function trackCss(G, spec, slots) {
    var parts = [], N = 24;
    if (slots) return 'linear-gradient(90deg,' + spec.colors.map(function (c, i) { return c + ' ' + (i / (spec.colors.length - 1) * 100).toFixed(1) + '%'; }).join(',') + ')';
    for (var i = 0; i <= N; i++) parts.push(colorAt(G, spec, i / N) + ' ' + (i / N * 100).toFixed(2) + '%');
    return 'linear-gradient(90deg,' + parts.join(',') + ')';
  }

  /* ---------- The stop bar ---------- */
  function stopBar(o) {
    var G = o.G, spec = clone(o.spec), sel = 0, max = o.max || (G && G.maxColors) || 9, drag = null, raf = 0;
    var el = h('<div class="lge-bar' + (o.slots ? ' is-slots' : '') + '">' +
      '<div class="lge-track" data-lge-track><i class="lge-track-fill"></i><div class="lge-stops" role="group" aria-label="Colour stops"></div></div>' +
      '<p class="lge-hint">' + (o.slots ? 'Drag a colour along the bar to change the order. Tap the bar to add a colour.' : 'Tap the bar to add a colour. Drag a colour to move it, or pull it off the bar to remove it.') + '</p>' +
      '<div class="lge-sel">' +
        '<button type="button" class="lge-sel-sw" data-lge-pick><i></i><span>Colour</span></button>' +
        '<label class="lge-field lge-hex"><span class="lge-vh">Colour code</span><input type="text" inputmode="text" spellcheck="false" autocomplete="off" maxlength="9" aria-label="Colour code"></label>' +
        '<label class="lge-field lge-pos"' + (o.slots ? ' hidden' : '') + '><span class="lge-vh">Position</span><input type="number" min="0" max="100" step="1" inputmode="numeric" aria-label="Position in percent"><em aria-hidden="true">%</em></label>' +
        '<button type="button" class="lge-btn lge-rm" data-lge-rm><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Remove</span></button>' +
      '</div></div>');
    var track = el.querySelector('[data-lge-track]'), fill = el.querySelector('.lge-track-fill'), box = el.querySelector('.lge-stops');
    var pickBtn = el.querySelector('[data-lge-pick]'), hexIn = el.querySelector('.lge-hex input'), posIn = el.querySelector('.lge-pos input'), rmBtn = el.querySelector('[data-lge-rm]');

    function st() { return o.slots ? stopsOf({ colors: spec.colors }) : stopsOf(spec); }
    function emit(live) {
      var out = clone(spec);
      if (live) { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { if (o.onInput) o.onInput(clone(out)); }); }
      else { cancelAnimationFrame(raf); if (o.onCommit) o.onCommit(out); }
    }
    function setPairs(cols, pos) {
      spec = withColors(G, spec, cols, o.slots ? null : pos);
      if (o.slots) delete spec.stops;
    }
    function label(i) { return 'Colour ' + (i + 1) + ' of ' + spec.colors.length + ', ' + hex6(spec.colors[i]) + (o.slots ? '' : ', at ' + Math.round(st()[i] * 100) + '%'); }
    function draw() {
      var s = st(), n = spec.colors.length;
      fill.style.backgroundImage = trackCss(G, spec, o.slots);
      while (box.children.length > n) box.removeChild(box.lastChild);
      while (box.children.length < n) box.appendChild(mkStop());
      sel = clamp(sel, 0, n - 1);
      [].forEach.call(box.children, function (b, i) {
        b._i = i;
        b.style.left = (s[i] * 100) + '%';
        b.style.setProperty('--c', spec.colors[i]);
        b.setAttribute('aria-label', label(i));
        b.setAttribute('aria-valuenow', String(Math.round(s[i] * 100)));
        b.setAttribute('aria-valuetext', label(i));
        b.setAttribute('aria-pressed', String(i === sel));
        b.tabIndex = i === sel ? 0 : -1;
        b.classList.toggle('is-sel', i === sel);
      });
      pickBtn.querySelector('i').style.background = spec.colors[sel];
      pickBtn.setAttribute('aria-label', 'Change ' + label(sel));
      if (document.activeElement !== hexIn) hexIn.value = hex6(spec.colors[sel]);
      if (document.activeElement !== posIn) posIn.value = String(Math.round(s[sel] * 100));
      rmBtn.disabled = n <= 2;
      rmBtn.setAttribute('aria-label', 'Remove colour ' + (sel + 1));
    }
    function mkStop() {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lge-stop'; b.setAttribute('role', 'slider');
      b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '100');
      b.innerHTML = '<i aria-hidden="true"></i>';
      b.addEventListener('pointerdown', function (e) { startDrag(e, b._i); });
      b.addEventListener('keydown', function (e) { key(e, b._i); });
      b.addEventListener('dblclick', function () { pick(b._i, b); });
      b.addEventListener('focus', function () { if (sel !== b._i) { sel = b._i; draw(); if (o.onSelect) o.onSelect(sel); } });
      return b;
    }
    function select(i, focus) {
      sel = clamp(i, 0, spec.colors.length - 1); draw();
      if (focus && box.children[sel]) try { box.children[sel].focus({ preventScroll: true }); } catch (e) { /* old engines */ }
      if (o.onSelect) o.onSelect(sel);
    }
    function tAt(x) { var r = track.getBoundingClientRect(); return clamp((x - r.left) / Math.max(1, r.width), 0, 1); }
    /* Move stop i to t; past a neighbour it changes places, and the selection follows it. */
    function moveTo(i, t) {
      var s = st().slice(), cols = spec.colors.slice();
      if (o.slots) {
        var n = cols.length, to = clamp(Math.round(t * (n - 1)), 0, n - 1);
        if (to === i) return i;
        var c = cols.splice(i, 1)[0]; cols.splice(to, 0, c);
        setPairs(cols, null); return to;
      }
      s[i] = r4(t);
      var pairs = cols.map(function (c, k) { return { c: c, t: s[k], me: k === i }; });
      pairs.sort(function (a, b) { return a.t - b.t || (a.me ? 1 : 0) - (b.me ? 1 : 0); });
      setPairs(pairs.map(function (p) { return p.c; }), pairs.map(function (p) { return p.t; }));
      for (var k = 0; k < pairs.length; k++) if (pairs[k].me) return k;
      return i;
    }
    function add(t, color) {
      if (spec.colors.length >= max) { flash(); return -1; }
      var s = st().slice(), cols = spec.colors.slice(), col = hex6(color || colorAt(G, spec, t)), at = 0;
      if (o.slots) { at = clamp(Math.round(t * cols.length), 0, cols.length); cols.splice(at, 0, col); setPairs(cols, null); return at; }
      while (at < s.length && s[at] <= t) at++;
      cols.splice(at, 0, col); s.splice(at, 0, r4(t));
      setPairs(cols, s);
      return at;
    }
    function remove(i) {
      if (spec.colors.length <= 2) { flash(); return false; }
      var s = st().slice(), cols = spec.colors.slice();
      cols.splice(i, 1); s.splice(i, 1);
      setPairs(cols, s);
      sel = clamp(i > 0 ? i - 1 : 0, 0, cols.length - 1);
      return true;
    }
    function flash() { el.classList.remove('is-full'); void el.offsetWidth; el.classList.add('is-full'); }
    function startDrag(e, i) {
      if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); e.stopPropagation();
      var b = box.children[i];
      sel = i; draw();
      try { b.focus({ preventScroll: true }); } catch (x) { /* fine */ }
      drag = { id: e.pointerId, i: i, x0: e.clientX, y0: e.clientY, moved: false, off: false, wasSel: b.classList.contains('was-sel') };
      try { track.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      el.classList.add('is-dragging');
    }
    track.addEventListener('pointerdown', function (e) {
      if (drag || e.target.closest('.lge-stop') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      var at = add(tAt(e.clientX));
      if (at < 0) return;
      sel = at; draw(); emit(false);
      startDrag(e, at);
      drag.added = true;
    });
    track.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      drag.moved = true;
      var off = Math.abs(dy) > 40 && spec.colors.length > 2;
      if (off !== drag.off) { drag.off = off; box.children[drag.i].classList.toggle('is-leaving', off); el.classList.toggle('is-removing', off); }
      if (off) return;
      var at = moveTo(drag.i, tAt(e.clientX));
      drag.i = at; sel = at; draw();
      emit(true);
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      el.classList.remove('is-dragging', 'is-removing');
      [].forEach.call(box.children, function (b) { b.classList.remove('is-leaving'); });
      if (d.off) { remove(d.i); draw(); emit(false); if (box.children[sel]) try { box.children[sel].focus({ preventScroll: true }); } catch (x) { /* fine */ } return; }
      if (d.moved) { emit(false); return; }
      /* A tap on the selected stop opens its colour; on another stop it selects it. */
      if (!d.added && box.children[d.i] && box.children[d.i]._tapped) pick(d.i, box.children[d.i]);
      [].forEach.call(box.children, function (b, k) { b._tapped = k === d.i; });
      if (o.onSelect) o.onSelect(sel);
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', endDrag);
    function key(e, i) {
      var s = st(), step = e.shiftKey ? 0.1 : 0.01, k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowDown' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
        e.preventDefault();
        var t = k === 'Home' ? 0 : k === 'End' ? 1 : s[i] + ((k === 'ArrowLeft' || k === 'ArrowDown') ? -1 : 1) * (o.slots ? 1 / Math.max(1, s.length - 1) : step);
        var at = moveTo(i, clamp(t, 0, 1));
        select(at, true); emit(false);
      } else if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault();
        if (remove(i)) { draw(); emit(false); select(sel, true); }
      } else if (k === 'Enter' || k === ' ') {
        e.preventDefault(); pick(i, box.children[i]);
      } else if ((k === '+' || k === '=') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        var s2 = st(), a = s2[i], b = i < s2.length - 1 ? s2[i + 1] : (i > 0 ? s2[i - 1] : 1);
        var at2 = add((a + b) / 2); if (at2 >= 0) { select(at2, true); emit(false); }
      }
    }
    function pick(i, anchor) {
      var cur = spec.colors[i];
      var set = function (v, live) {
        if (!v) return;
        var cols = spec.colors.slice(); cols[i] = v;
        setPairs(cols, st()); sel = i; draw(); emit(!!live);
      };
      if (o.pickColor) { o.pickColor(anchor || pickBtn, cur, set); return; }
      var inp = el._native || (el._native = h('<input type="color" class="lge-native" tabindex="-1" aria-hidden="true">'));
      if (!inp.isConnected) el.appendChild(inp);
      inp.value = hex6(cur).toLowerCase();
      inp.oninput = function () { set(inp.value.toUpperCase(), true); };
      inp.onchange = function () { set(inp.value.toUpperCase(), false); };
      try { if (inp.showPicker) inp.showPicker(); else inp.click(); } catch (e) { inp.click(); }
    }
    pickBtn.addEventListener('click', function () { pick(sel, pickBtn); });
    rmBtn.addEventListener('click', function () { if (remove(sel)) { draw(); emit(false); } });
    hexIn.addEventListener('change', function () {
      var v = hexIn.value.trim(); if (v && v[0] !== '#') v = '#' + v;
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { hexIn.value = hex6(spec.colors[sel]); hexIn.setAttribute('aria-invalid', 'true'); return; }
      hexIn.removeAttribute('aria-invalid');
      var cols = spec.colors.slice(); cols[sel] = hex6(v); setPairs(cols, st()); draw(); emit(false);
    });
    hexIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') hexIn.blur(); });
    posIn.addEventListener('change', function () {
      var v = clamp(Math.round(+posIn.value || 0), 0, 100) / 100;
      var at = moveTo(sel, v); select(at); emit(false);
    });
    draw();
    var api = {
      el: el,
      set: function (s) { if (drag) return; var n = clone(s); if (!n || !n.colors) return; spec = n; draw(); },
      select: select,
      selected: function () { return sel; },
      spec: function () { return clone(spec); },
      /* Swatches: a colour for the selected stop, or a new stop where a swatch was dropped. */
      apply: function (color) { var cols = spec.colors.slice(); cols[sel] = hex6(color); setPairs(cols, st()); draw(); emit(false); },
      dropAt: function (x, y, color) {
        var r = track.getBoundingClientRect();
        if (y < r.top - 24 || y > r.bottom + 24 || x < r.left - 8 || x > r.right + 8) return false;
        var at = add(tAt(x), color); if (at < 0) return false;
        sel = at; draw(); emit(false); return true;
      },
      track: track
    };
    return api;
  }

  /* ---------- The angle dial ---------- */
  function angleDial(o) {
    var v = norm(o.value || 0), drag = null;
    function norm(d) { return ((Math.round(+d || 0) % 360) + 360) % 360; }
    var marks = '';
    for (var a = 0; a < 360; a += 45) marks += '<button type="button" class="lge-mark" data-a="' + a + '" tabindex="-1" aria-hidden="true" style="--a:' + a + 'deg"></button>';
    var el = h('<div class="lge-angle"><div class="lge-dial" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="359">' + marks +
      '<span class="lge-dial-arm" aria-hidden="true"><i></i></span><span class="lge-dial-hub" aria-hidden="true"></span></div>' +
      '<div class="lge-angle-side"><span class="lge-angle-l"></span><label class="lge-field lge-deg"><span class="lge-vh"></span><input type="number" min="0" max="359" step="1" inputmode="numeric"><em aria-hidden="true">°</em></label>' +
      '<div class="lge-angle-quick" role="group"></div></div></div>');
    var dial = el.querySelector('.lge-dial'), arm = el.querySelector('.lge-dial-arm'), inp = el.querySelector('input'), quick = el.querySelector('.lge-angle-quick');
    var lab = o.label || 'Angle';
    el.querySelector('.lge-angle-l').textContent = lab;
    el.querySelector('.lge-deg .lge-vh').textContent = lab + ' in degrees';
    inp.setAttribute('aria-label', lab + ' in degrees');
    dial.setAttribute('aria-label', lab);
    quick.setAttribute('aria-label', lab + ' presets');
    [[0, 'Right'], [90, 'Down'], [180, 'Left'], [270, 'Up']].forEach(function (q) {
      var b = h('<button type="button" class="lge-q"></button>');
      b.textContent = q[1]; b.setAttribute('aria-label', lab + ' ' + q[0] + ' degrees, ' + q[1].toLowerCase());
      b.onclick = function () { setV(q[0]); if (o.onCommit) o.onCommit(v); };
      quick.appendChild(b);
    });
    function paint() {
      arm.style.transform = 'rotate(' + v + 'deg)';
      dial.setAttribute('aria-valuenow', String(v));
      dial.setAttribute('aria-valuetext', v + ' degrees');
      if (document.activeElement !== inp) inp.value = String(v);
      [].forEach.call(quick.children, function (b, i) { b.setAttribute('aria-pressed', String(v === [0, 90, 180, 270][i])); });
    }
    function setV(d) { v = norm(d); paint(); }
    function fromPoint(e) {
      var r = dial.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var d = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;
      d = (d + 360) % 360;
      if (e.shiftKey) d = Math.round(d / 15) * 15;
      else { var near = Math.round(d / 45) * 45; if (Math.abs(near - d) <= 4) d = near; }
      return norm(d);
    }
    dial.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { dial.focus({ preventScroll: true }); } catch (x) { /* fine */ }
      drag = e.pointerId;
      try { dial.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      dial.classList.add('is-dragging');
      setV(fromPoint(e)); if (o.onInput) o.onInput(v);
    });
    dial.addEventListener('pointermove', function (e) { if (drag !== e.pointerId) return; var n = fromPoint(e); if (n !== v) { setV(n); if (o.onInput) o.onInput(v); } });
    function end(e) { if (drag == null || (e && e.pointerId !== drag)) return; drag = null; dial.classList.remove('is-dragging'); if (o.onCommit) o.onCommit(v); }
    dial.addEventListener('pointerup', end); dial.addEventListener('pointercancel', end); dial.addEventListener('lostpointercapture', end);
    dial.addEventListener('keydown', function (e) {
      var k = e.key, step = e.shiftKey ? 15 : 1, n = null;
      if (k === 'ArrowRight' || k === 'ArrowUp') n = v + step;
      else if (k === 'ArrowLeft' || k === 'ArrowDown') n = v - step;
      else if (k === 'PageUp') n = v + 45; else if (k === 'PageDown') n = v - 45;
      else if (k === 'Home') n = 0; else if (k === 'End') n = 315;
      if (n == null) return;
      e.preventDefault(); setV(n); if (o.onCommit) o.onCommit(v);
    });
    inp.addEventListener('change', function () { setV(inp.value); if (o.onCommit) o.onCommit(v); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
    paint();
    return { el: el, set: function (d) { if (drag == null) setV(d); } };
  }

  /* ---------- Type switch ---------- */
  function typeSwitch(o) {
    var el = h('<div class="lge-types" role="radiogroup"></div>');
    el.setAttribute('aria-label', o.label || 'Gradient type');
    var v = o.value;
    o.items.forEach(function (it) {
      var b = h('<button type="button" class="lge-type" role="radio"><span class="lge-type-ic" aria-hidden="true"></span><span class="lge-type-l"></span></button>');
      b.querySelector('.lge-type-ic').innerHTML = ICON[it[0]] || ICON.more;
      b.querySelector('.lge-type-l').textContent = it[1];
      b.setAttribute('data-type', it[0]);
      b.onclick = function () { if (v === it[0]) return; setV(it[0]); if (o.onChange) o.onChange(it[0]); };
      el.appendChild(b);
    });
    el.addEventListener('keydown', function (e) {
      var bs = [].slice.call(el.children), i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      var j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : null;
      if (j == null) return;
      e.preventDefault(); j = (j + bs.length) % bs.length; bs[j].focus(); bs[j].click();
    });
    function setV(id) {
      v = id;
      var any = false;
      [].forEach.call(el.children, function (b) { var on = b.getAttribute('data-type') === id; any = any || on; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      if (!any && el.children[0]) el.children[0].tabIndex = 0;
    }
    setV(v);
    return { el: el, set: setV };
  }

  /* ---------- Swatches (tap to colour the selected stop, drag onto the bar to add one) ---------- */
  function swatches(o) {
    var el = h('<div class="lge-sw"><span class="lge-sw-l"></span><div class="lge-sw-row" role="list"></div></div>');
    el.querySelector('.lge-sw-l').textContent = o.label || 'Swatches';
    var row = el.querySelector('.lge-sw-row');
    function set(colors) {
      row.innerHTML = '';
      (colors || []).forEach(function (c) {
        var b = h('<button type="button" class="lge-swatch" role="listitem"><i aria-hidden="true"></i></button>');
        b.querySelector('i').style.background = c;
        b.setAttribute('aria-label', 'Use ' + hex6(c) + ' for the selected colour');
        b.title = hex6(c);
        var st = null;
        b.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          st = { id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null };
          try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        });
        b.addEventListener('pointermove', function (e) {
          if (!st || st.id !== e.pointerId) return;
          if (!st.ghost && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) {
            st.ghost = h('<span class="lge-ghost" aria-hidden="true"></span>'); st.ghost.style.background = c; document.body.appendChild(st.ghost);
          }
          if (st.ghost) st.ghost.style.transform = 'translate(' + (e.clientX - 14) + 'px,' + (e.clientY - 14) + 'px)';
        });
        function up(e) {
          if (!st || (e && st.id !== e.pointerId)) return;
          var s = st; st = null;
          if (s.ghost) {
            s.ghost.remove();
            var bar = o.dropTarget && o.dropTarget();
            if (bar && e && e.type === 'pointerup') bar.dropAt(e.clientX, e.clientY, c);
            b._skip = true; setTimeout(function () { b._skip = false; }, 0);
          }
        }
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
        b.addEventListener('click', function () { if (b._skip) return; if (o.onPick) o.onPick(hex6(c)); });
        row.appendChild(b);
      });
      el.hidden = !(colors && colors.length);
    }
    set(o.colors);
    return { el: el, set: set };
  }

  /* ---------- Contrast: is text readable on this gradient? ---------- */
  function contrast(G, spec) {
    var get = G && G.pixelsAsync ? G.pixelsAsync(spec, 40, 40) : Promise.resolve(null);
    return get.then(function (px) {
      var Ls = [];
      if (px && px.length) { for (var i = 0; i < px.length; i += 4) Ls.push(lum(px[i], px[i + 1], px[i + 2])); }
      else spec.colors.forEach(function (c) { var p = rgbOf(c); Ls.push(lum(p[0], p[1], p[2])); });
      Ls.sort(function (a, b) { return a - b; });
      var lo = Ls[Math.floor(Ls.length * 0.05)], hi = Ls[Math.min(Ls.length - 1, Math.floor(Ls.length * 0.95))];
      var ink = rgbOf(INK), Lw = 1, Li = lum(ink[0], ink[1], ink[2]);
      var w = ratio(Lw, hi), k = ratio(Li, lo);
      var lv = function (r) { return r >= 4.5 ? 'good' : r >= 3 ? 'large' : 'low'; };
      var out = { white: { ratio: Math.round(w * 10) / 10, level: lv(w) }, ink: { ratio: Math.round(k * 10) / 10, level: lv(k) }, best: w >= k ? 'white' : 'ink' };
      if (px && px.length === 40 * 40 * 4) Object.defineProperty(out, 'px', { value: px });
      return out;
    });
  }
  /* The small render as a picture, for the "Aa" samples to sit on. */
  function pxUrl(px, w, hh) {
    try {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      var x = cv.getContext('2d'), img = x.createImageData(w, hh);
      img.data.set(px); x.putImageData(img, 0, 0);
      var u = cv.toDataURL('image/png');
      cv.width = cv.height = 0;   /* iPhones count every canvas until it is collected */
      return 'url("' + u + '")';
    } catch (e) { return ''; }
  }
  function readable(o) {
    var el = h('<div class="lge-read" aria-live="polite"><div class="lge-read-s"><span class="lge-aa is-w">Aa</span><span class="lge-aa is-k">Aa</span></div><p class="lge-read-t"><b></b><span></span></p></div>');
    var t = 0, seq = 0;
    function words(r) {
      var who = r.best === 'white' ? 'White text' : 'Dark text', x = r[r.best];
      if (x.level === 'good') return [who + ' reads well here', x.ratio + ':1 at the hardest spot. Good for any size.'];
      if (x.level === 'large') return [who + ' works for headings', x.ratio + ':1 at the hardest spot. Use large, bold text, or add a darker band.'];
      return ['Text will be hard to read', 'Best is ' + who.toLowerCase() + ' at ' + x.ratio + ':1. Put text on a solid band, or pick deeper or lighter colours.'];
    }
    function update(spec) {
      clearTimeout(t);
      var my = ++seq;
      t = setTimeout(function () {
        contrast(o.G, spec).then(function (r) {
          if (my !== seq) return;
          var w = words(r);
          el.setAttribute('data-best', r.best);
          el.setAttribute('data-level', r[r.best].level);
          el.querySelector('b').textContent = w[0];
          el.querySelector('.lge-read-t span').textContent = w[1];
          el.querySelector('.is-w').setAttribute('data-level', r.white.level);
          el.querySelector('.is-k').setAttribute('data-level', r.ink.level);
          el.querySelector('.is-w').title = 'White text ' + r.white.ratio + ':1';
          el.querySelector('.is-k').title = 'Dark text ' + r.ink.ratio + ':1';
          var bg = o.background ? o.background(spec) : r.px ? pxUrl(r.px, 40, 40) : '';
          if (bg) el.querySelector('.lge-read-s').style.backgroundImage = bg;
        }, function () { /* the line stays as it was */ });
      }, 140);
    }
    return { el: el, update: update };
  }

  /* ---------- CSS and SVG ---------- */
  function cssOf(G, spec) {
    if (G && G.css) { try { var c = G.css(spec); if (c) return c; } catch (e) { /* below */ } }
    return '';
  }
  function svgOf(G, spec, w, h) {
    var t = spec.type, st = stopsOf(spec), stops = spec.colors.map(function (c, i) { return '<stop offset="' + r4(st[i]) + '" stop-color="' + esc(hex6(c)) + '"/>'; }).join('');
    var head = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">';
    if (t === 'linear') {
      var a = (spec.angle || 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
      /* CSS-like length: the line through the centre that just covers the box. */
      var half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = w / 2, cy = h / 2;
      return head + '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="' + r4(cx - dx * half) + '" y1="' + r4(cy - dy * half) + '" x2="' + r4(cx + dx * half) + '" y2="' + r4(cy + dy * half) + '">' + stops + '</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>';
    }
    if (t === 'radial') {
      var r = Math.sqrt(w * w + h * h) / 2;
      return head + '<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="' + w / 2 + '" cy="' + h / 2 + '" r="' + r4(r) + '">' + stops + '</radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>';
    }
    return '';
  }

  window.LEGradEditor = { stopBar: stopBar, angleDial: angleDial, typeSwitch: typeSwitch, swatches: swatches, contrast: contrast, readable: readable,
    cssOf: cssOf, svgOf: svgOf, colorAt: colorAt, stopsOf: stopsOf, withColors: withColors, hex: hex6, INK: INK, ICON: ICON };
})();

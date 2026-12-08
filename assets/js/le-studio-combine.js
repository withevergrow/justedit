/* JustEdit Design Studio: Combine shapes (docs/VECTOR.md). Two or more shapes selected become one vector shape:
     Unite      merge into one shape
     Subtract   cut the top shapes out of the bottom one
     Intersect  keep only where they overlap
     Exclude    remove where they overlap
   Deferred module "combine" (le-studio-lazy.js; it loads when two or more things are selected); the geometry is
   LE.vector.boolean (le-vector-bool.js); styles studio-combine.css (prefix sxc-).

   - The selection toolbar gets a labelled Combine button that opens a menu of the four, each with a picture, a name and one
     plain line. Pointing at an option (or moving to it with the keyboard) shows the result on the canvas: no undo step,
     nothing saved, and it goes back when the pointer leaves or the menu closes. The right-click menu lists the same four.
   - Applying replaces the shapes with ONE vector shape where the bottom one was in the stack, with the bottom one's fill,
     border, transparency, blend, shadow and group. It is selected, it is one undo step, and a message with Undo confirms it.
   - What takes part: shape layers with an outline (rectangles, ellipses, stars, every library shape, vector shapes).
     Left as they are, and counted in the message: text, photos, graphics, drawings, lines, groups (ungroup first), and
     locked or hidden shapes. Photos are left out on purpose: a photo would be replaced by a plain shape, which reads as
     the photo being deleted; cropping a photo to a shape is what frames and masks are for.
   - Fewer than two shapes in the selection: the button looks unavailable and says why when pressed.
   Commands: combine:menu (the toolbar button), combine:unite, combine:subtract, combine:intersect, combine:exclude.
   Public: window.LEStudioCombine { ops, plan(), apply(op), preview(op), endPreview() }. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.vector || !LE.vector.boolean || !LE.vector.ofLayer) return;
  var V = LE.vector;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function C() { return window.LEStudio; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  var OPS = [
    { id: 'unite', label: 'Unite', sub: 'Merge into one shape' },
    { id: 'subtract', label: 'Subtract', sub: 'Cut the top shapes out of the bottom one' },
    { id: 'intersect', label: 'Intersect', sub: 'Keep only where they overlap' },
    { id: 'exclude', label: 'Exclude', sub: 'Remove where they overlap' }
  ];
  var BY = {};
  OPS.forEach(function (o) { BY[o.id] = o; });
  /* Two overlapping squares; the part that stays is tinted. */
  var SOFT = ' fill="currentColor" fill-opacity=".3"', GHOST = ' stroke-dasharray="2 2.6" opacity=".55"';
  var ICONS = {
    'cb-unite': '<path d="M3.5 3.5h11v6h6v11h-11v-6h-6z"' + SOFT + '/>',
    'cb-subtract': '<path d="M3.5 3.5h11v6h-5v5h-6z"' + SOFT + '/><path d="M14.5 9.5h6v11h-11v-6"' + GHOST + '/>',
    'cb-intersect': '<path d="M9.5 9.5h5v5h-5z"' + SOFT + '/><path d="M9.5 14.5h-6v-11h11v6"' + GHOST + '/><path d="M14.5 9.5h6v11h-11v-6"' + GHOST + '/>',
    'cb-exclude': '<path d="M3.5 3.5h11v6h-5v5h-6z"' + SOFT + '/><path d="M14.5 9.5h6v11h-11v-6h5z"' + SOFT + '/>'
  };
  function regIcons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }

  /* ---------- What in the selection can be combined ---------- */
  var KIND = { text: 'text', image: 'photo', svg: 'graphic', path: 'drawing', group: 'group', adjust: 'adjustment' };
  function spec(l) { return LE.Scene && LE.Scene.shapeSpec ? LE.Scene.shapeSpec(l.shape) : null; }
  /* 'shape' when the layer has an outline to combine, else the plain name of what it is. */
  function kindOf(l) {
    if (l.type !== 'shape') return KIND[l.type] || 'item';
    if (l.redact) return 'hidden area';
    if (l.shape === 'glyph') return 'letter';
    if (l.shape === 'pathline') return 'line';
    if (l.shape === 'vector') return V.isVector(l) ? 'shape' : 'item';
    var s = spec(l);
    return !s || !s.path || s.strokeOnly ? 'line' : 'shape';
  }
  /* { use: layers to combine, bottom first; other: [names of what else is selected]; groups, locked, hidden: counts } */
  function plan(c) {
    var sc = c.scene, ids = c.sel(), out = { use: [], other: [], groups: 0, locked: 0, hidden: 0, total: ids.length };
    var rows = [];
    ids.forEach(function (id) {
      var l = sc._find ? sc._find(id) : c.L(id);
      if (!l) return;
      var kind = kindOf(l);
      if (kind === 'group') { out.groups++; return; }
      if (kind !== 'shape') { out.other.push(kind); return; }
      if (sc._locked ? sc._locked(l) : l.locked) { out.locked++; return; }
      if (sc._hidden ? sc._hidden(l) : l.visible === false) { out.hidden++; return; }
      rows.push({ l: l, at: sc._index ? sc._index(id) : 0 });
    });
    rows.sort(function (a, b) { return a.at - b.at; });
    out.use = rows.map(function (r) { return r.l; });
    return out;
  }
  function count(n, one, many) { return n === 1 ? '1 ' + one : n + ' ' + many; }
  function list(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  /* Plain words for what the selection holds besides shapes: "1 text", "2 photos". */
  function others(p) {
    var n = {}, order = [];
    p.other.forEach(function (k) { if (!n[k]) { n[k] = 0; order.push(k); } n[k]++; });
    var plural = { text: 'texts', photo: 'photos', graphic: 'graphics', drawing: 'drawings', line: 'lines', letter: 'letters', item: 'items', adjustment: 'adjustments', 'hidden area': 'hidden areas' };
    return order.map(function (k) { return count(n[k], k, plural[k] || k + 's'); });
  }
  /* Why there is nothing to combine: shown when the unavailable button is pressed. */
  function why(p) {
    var s = p.use.length === 1 ? 'Combine needs two or more shapes, and only one is selected.' : 'Combine needs two or more shapes. Select them, then choose how to combine them.';
    if (p.other.length) s += ' Only shapes can be combined: text, photos, graphics, drawings and lines stay as they are.';
    if (p.groups) s += ' To combine the shapes in a group, ungroup it first.';
    if (p.locked) s += ' ' + (p.locked === 1 ? 'A locked shape is' : 'Locked shapes are') + ' left out. Unlock to use ' + (p.locked === 1 ? 'it' : 'them') + '.';
    if (p.hidden) s += ' Hidden shapes are left out.';
    return s;
  }
  /* What was left out, for the confirmation and the note in the menu. '' when everything selected takes part. */
  function leftOut(p) {
    var parts = [];
    var o = others(p);
    if (o.length) parts.push(list(o) + (p.other.length === 1 ? ' was' : ' were') + ' left out: only shapes can be combined.');
    if (p.groups) parts.push(count(p.groups, 'group was', 'groups were') + ' left out: ungroup first to combine what is inside.');
    if (p.locked) parts.push(count(p.locked, 'locked shape was', 'locked shapes were') + ' left out.');
    if (p.hidden) parts.push(count(p.hidden, 'hidden shape was', 'hidden shapes were') + ' left out.');
    return parts.join(' ');
  }
  var EMPTY = {
    unite: 'There is nothing to combine here. Nothing was changed.',
    subtract: 'The top shapes cover the bottom one completely, so nothing would be left. Nothing was changed.',
    intersect: 'These shapes do not overlap, so there is nothing to keep. Nothing was changed.',
    exclude: 'These shapes cover each other exactly, so nothing would be left. Nothing was changed.'
  };

  /* ---------- The combined layer ---------- */
  /* → { layer } to add, or { empty: true }, or { error: text } */
  function build(c, p, op) {
    var shapes = [], rules = [], used = [];
    p.use.forEach(function (l) {
      var paths = null;
      try { paths = V.ofLayer(l); } catch (e) { paths = null; }
      if (!paths || !paths.length) return;
      var s = l.shape === 'vector' ? null : spec(l);
      shapes.push(paths);
      rules.push(l.shape === 'vector' || (s && s.fillRule === 'evenodd') ? 'evenodd' : 'nonzero');
      used.push(l);
    });
    if (used.length < 2) return { error: why(p) };
    var paths;
    try { paths = V.boolean(op, shapes, { rules: rules }); } catch (e) { console.error(e); return { error: 'These shapes could not be combined. Nothing was changed.' }; }
    if (!paths.length) return { empty: true };
    /* shapes turned by the same angle keep that angle, so the new box sits as snugly as theirs did */
    var rot = Number(used[0].rotation) || 0;
    if (!used.every(function (l) { return Math.abs((Number(l.rotation) || 0) - rot) < 0.001; })) rot = 0;
    var box = V.toLayer(paths, { rotation: rot });
    if (!box) return { error: 'The combined shape has too much detail to keep as one shape. Nothing was changed.' };
    var b = used[0];
    box.name = 'Combined shape';
    box.fill = clone(b.fill);
    box.stroke = clone(b.stroke) || null;
    box.opacity = b.opacity == null ? 1 : b.opacity;
    box.blend = b.blend;
    box.shadow = clone(b.shadow) || null;
    box.groupId = b.groupId || null;
    return { layer: box, used: used };
  }

  /* ---------- Preview on the canvas: no undo step, nothing saved, until it is applied ---------- */
  var PV = null;
  function dropTemp(sc, pv) {
    if (!pv.temp) return;
    var id = pv.temp;
    pv.temp = null;
    sc._doc.layers = sc._doc.layers.filter(function (l) { return l.id !== id; });
  }
  function showAgain(sc, pv) {
    Object.keys(pv.vis).forEach(function (id) { var l = sc._find(id); if (l) l.visible = pv.vis[id]; });
  }
  function preview(c, op) {
    c = c || C();
    var sc = c && c.scene;
    if (!sc || !BY[op] || !sc._live || !sc._insert || !sc._find || !sc._doc) return false;
    if (PV && PV.op === op) return true;
    var p = PV ? PV.plan : plan(c);
    if (p.use.length < 2) return false;
    if (!PV) {
      /* an autosave that is due is written now, from the real design, so it can never catch the preview */
      if (c.S.dirty && c.saveNow) try { c.saveNow(); } catch (e) {}
      PV = { plan: p, op: null, vis: {}, temp: null, made: {} };
      c.S.silent = true;
    }
    var pv = PV;
    pv.op = op;
    var made = pv.made[op] || (pv.made[op] = build(c, p, op));
    try {
      sc._live(function () {
        dropTemp(sc, pv);
        showAgain(sc, pv);
        if (!made.layer) return;   /* nothing would be left, or it cannot be made: the design shows as it is */
        made.used.forEach(function (l) { if (!(l.id in pv.vis)) pv.vis[l.id] = l.visible !== false; l.visible = false; });
        var at = sc._index(made.used[0].id);
        pv.temp = sc._insert(clone(made.layer), at < 0 ? undefined : at).id;
      });
    } catch (e) { console.error(e); endPreview(c); return false; }
    return true;
  }
  function endPreview(c) {
    if (!PV) return false;
    c = c || C();
    var pv = PV, sc = c.scene;
    PV = null;
    try { sc._live(function () { dropTemp(sc, pv); showAgain(sc, pv); }); } catch (e) { console.error(e); } finally { c.S.silent = false; }
    return true;
  }
  /* Anything that could act on the design while a preview shows puts the real design back first. */
  document.addEventListener('pointerdown', function (e) { if (PV) { var c = C(); if (!c.E.pop.contains(e.target)) endPreview(c); } }, true);
  window.addEventListener('keydown', function (e) { if (PV && (e.ctrlKey || e.metaKey || e.key === 'Escape' || e.key === 'Tab')) endPreview(C()); }, true);
  window.addEventListener('pagehide', function () { endPreview(C()); }, true);
  window.addEventListener('blur', function () { endPreview(C()); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) endPreview(C()); }, true);

  /* ---------- Apply: one undo step ---------- */
  function apply(c, op) {
    c = c || C();
    if (!c || !c.scene || !BY[op]) return false;
    endPreview(c);
    if (c.S.tool && c.S.tool !== 'select') return false;
    var sc = c.scene, p = plan(c);
    if (p.use.length < 2) { c.toast(why(p), { ms: 5200 }); return false; }
    var made = build(c, p, op);
    if (made.error) { c.toast(made.error, { ms: 5200 }); return false; }
    if (made.empty) { c.toast(EMPTY[op], { ms: 5200 }); return false; }
    var ids = made.used.map(function (l) { return l.id; }), bottom = made.used[0];
    var groups = [];
    made.used.forEach(function (l) { if (l.groupId && groups.indexOf(l.groupId) < 0) groups.push(l.groupId); });
    var n = ids.length, id = null;
    sc._before(null);
    try {
      var at = sc._index(bottom.id);   /* everything else being removed sits above it, so this is where the new shape goes */
      sc._removeIds(ids);
      id = sc._insert(made.layer, at < 0 ? undefined : Math.min(at, sc._doc.layers.length)).id;
      /* a group that lost all its shapes goes too; one that keeps some is measured again */
      groups.forEach(function (gid) {
        var guard = 0;
        while (gid && guard++ < 16) {
          var g = sc._find(gid);
          if (!g) break;
          if (sc._direct(gid).length) { sc._syncGroup(gid); break; }
          var up = g.groupId || null;
          sc._removeIds([gid], true);
          gid = up;
        }
      });
    } finally { sc._after(); }
    if (sc._endHist) sc._endHist();
    if (id) sc.select([id]);
    var left = leftOut(p), skipped = p.use.length - n;
    var msg = 'Combined ' + n + ' shapes into one.' + (left ? ' ' + left : '') + (skipped > 0 ? ' ' + count(skipped, 'shape has', 'shapes have') + ' no outline to combine and stayed.' : '');
    c.toast(msg, { ms: left ? 9000 : 6500, action: { label: 'Undo', fn: function () { sc.undo(); } } });
    return id;
  }

  /* ---------- The toolbar button and its menu ---------- */
  hook('toolbar-add', function (c, kind) {
    if (kind !== 'multi') return '';
    regIcons(c);
    var p = plan(c), okay = p.use.length >= 2;
    return '<button type="button" class="sx-tb has-text sxc-tb' + (okay ? '' : ' is-off') + '" data-cmd="combine:menu" data-pri="' + (okay ? 1 : 3) + '" aria-label="Combine shapes" title="' +
      c.esc(okay ? 'Combine these shapes into one' : 'Combine needs two or more shapes') + '" aria-haspopup="' + (okay ? 'menu' : 'dialog') + '" aria-expanded="false"' + (okay ? '' : ' aria-disabled="true"') + '>' +
      c.ic('cb-unite') + '<span>Combine</span></button>';
  });

  function menu(c, el, e) {
    regIcons(c);
    endPreview(c);
    var p = plan(c);
    if (p.use.length < 2) {
      c.openPop(el, '<p class="sx-note sxc-why" role="status">' + c.esc(why(p)) + '</p>', { title: 'Combine shapes', cls: 'sxc-pop' });
      return;
    }
    var left = leftOut(p);
    var html = '<div class="sx-menu sxc-menu">' + OPS.map(function (o) {
      return '<button type="button" data-cmd="combine:' + o.id + '" data-op="' + o.id + '" aria-label="' + c.esc(o.label + ': ' + o.sub) + '">' + c.ic('cb-' + o.id) +
        '<span class="sxc-t"><b>' + c.esc(o.label) + '</b><small>' + c.esc(o.sub) + '</small></span></button>';
    }).join('') + '</div>' +
      '<p class="sx-note sxc-note">' + c.esc(count(p.use.length, 'shape', 'shapes') + ' will become one, in the colour of the bottom one.' + (left ? ' ' + left.replace(/ was left out/g, ' is left out').replace(/ were left out/g, ' are left out') : '')) + '</p>';
    var body = c.openPop(el, html, { cls: 'sx-pop-menu sxc-pop' });
    var pop = c.E.pop;
    pop.setAttribute('aria-label', 'Combine shapes');
    /* Pointing at an option, or moving to it with the keyboard, shows it on the canvas. */
    var keys = !!(e && e.type === 'click' && e.detail === 0);
    function opAt(t) { var b = t && t.closest ? t.closest('[data-op]') : null; return b && body.contains(b) ? b.getAttribute('data-op') : null; }
    body.addEventListener('pointerover', function (ev) { if (ev.pointerType === 'touch') return; var op = opAt(ev.target); if (op) preview(c, op); });
    body.addEventListener('pointerleave', function () { endPreview(c); });
    body.addEventListener('keydown', function (ev) { if (/^(Arrow|Home|End)/.test(ev.key)) keys = true; }, true);
    body.addEventListener('focusin', function (ev) { var op = opAt(ev.target); if (op && keys) preview(c, op); });
    if (keys) { var op0 = opAt(document.activeElement); if (op0) preview(c, op0); }
    /* The menu closing for any reason (Esc, a click elsewhere, another popover) ends the preview. */
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { if (pop.hidden || !body.isConnected) { mo.disconnect(); endPreview(c); } });
      mo.observe(pop, { attributes: true, attributeFilter: ['hidden'], childList: true });
    }
  }

  CMDS.combine = function (c, arg, el, e) {
    c = c || C();
    if (!c || !c.S || !c.S.project) return;
    if (BY[arg]) {
      endPreview(c);
      if (c.E.pop && !c.E.pop.hidden && el && c.E.pop.contains(el)) c.closePop({ keepFocus: true });
      apply(c, arg);
      return;
    }
    menu(c, el, e);
  };

  /* The right-click menu (le-studio-ctxmenu.js) lists the same four under "Combine shapes". */
  P._combineActions = function (c, ids) {
    if (!ids || ids.length < 2) return null;
    regIcons(c);
    var p = plan(c);
    if (p.use.length < 2) return { id: 'combine', label: 'Combine', items: [{ icon: 'cb-unite', label: 'Combine shapes: needs two or more shapes', disabled: true }] };
    return { id: 'combine', label: 'Combine', items: [{ icon: 'cb-unite', label: 'Combine shapes', sub: OPS.map(function (o) { return { cmd: 'combine:' + o.id, icon: 'cb-' + o.id, label: o.label, hint: o.sub }; }) }] };
  };

  hook('init', function (c) { regIcons(c); });
  hook('page', function (c) { endPreview(c); });
  if (C() && C().scene) regIcons(C());

  window.LEStudioCombine = {
    ops: OPS.map(function (o) { return { id: o.id, label: o.label, sub: o.sub }; }),
    plan: function () { var p = plan(C()); return { use: p.use.map(function (l) { return l.id; }), other: p.other.slice(), groups: p.groups, locked: p.locked, hidden: p.hidden }; },
    apply: function (op) { return apply(C(), op); },
    preview: function (op) { return preview(C(), op); },
    endPreview: function () { return endPreview(C()); },
    previewing: function () { return PV ? PV.op : null; }
  };
})();

/* JustEdit Expert: design tools (Text, Shape, Pen, Frame). They drive the scene engine's own text, shape and path
 * tools (le-objects.js), so layers they make are the same as the simple studio's.
 *
 * Keys follow Figma and Photoshop where they do not clash with the photo tools:
 *   T Text · U Shape (press U again: rectangle, ellipse, line) · E Ellipse · N Pencil · F Frame. P Pen and A Direct selection: tools/vector.js.
 *   R stays Red-eye; Patch gives up P and is picked from the strip (Photoshop keeps it in the J group too). */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X || !X.tools) return;
  var T = X.tools, h = X.h, esc = X.esc;
  var SHAPES = [{ v: 'rect', label: 'Rectangle' }, { v: 'ellipse', label: 'Ellipse' }, { v: 'line', label: 'Line' }];
  var shapeKind = X.lsGet('le-expert-shape', 'rect');
  if (!SHAPES.some(function (s) { return s.v === shapeKind; })) shapeKind = 'rect';
  var I = {
    text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    shape: '<rect x="3.5" y="3.5" width="10" height="10" rx="1"/><circle cx="15.5" cy="15.5" r="5"/>',
    pen: '<path d="M12 19l7-7 3 3-7 7-3-3Z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5Z"/><path d="M2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
    frame: '<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>'
  };

  /* After one drawing gesture the tool hands back to Move, as in Figma. Text stays on so typing can continue. */
  function watch(a, fn) {
    var s = a.ctx.scene, el = s.el, before = null;
    function down() { before = s.selection().join(','); }
    function up() { setTimeout(function () { var now = s.selection(); if (now.join(',') !== before && now.length === 1) fn(now[0]); }, 0); }
    el.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    return function () { el.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); };
  }
  function note(text) { return h('<span class="xp-opts"><span class="xp-opt-note">' + esc(text) + '</span></span>'); }
  function back() { setTimeout(function () { T.activate('move'); }, 0); }

  T.register({ id: 'text', key: 'T', label: 'Text', icon: I.text, group: 'design', order: 12, replace: true,
    activate: function (a) { a.ctx.scene.setTool('text'); },
    deactivate: function (a) { if (a.ctx.scene.tool() === 'text') a.ctx.scene.setTool('select'); },
    options: function () { return note('Click on the canvas to add text, then type. Esc when done.'); } });

  T.register({ id: 'shape', key: 'U', label: 'Shape', icon: I.shape, group: 'design', order: 13, replace: true,
    activate: function (a) {
      if (this._off) this._off();
      a.ctx.scene.setTool('shape:' + shapeKind);
      this._off = watch(a, back);
    },
    deactivate: function (a) { if (this._off) this._off(); if (a.ctx.scene.tool().indexOf('shape:') === 0) a.ctx.scene.setTool('select'); },
    /* U while the tool is on cycles the kind, like Shift+U in Photoshop. */
    onKey: function (e, a) {
      if ((e.key || '').toLowerCase() !== 'u' || e.shiftKey) return false;
      var i = SHAPES.map(function (s) { return s.v; }).indexOf(shapeKind);
      setKind(SHAPES[(i + 1) % SHAPES.length].v, a);
      return true;
    },
    options: function (a) {
      var wrap = h('<span class="xp-opts" role="group" aria-label="Shape kind"></span>');
      SHAPES.forEach(function (s) {
        var b = h('<button type="button" class="btn btn-sm" data-shape="' + s.v + '" aria-pressed="' + (s.v === shapeKind) + '">' + esc(s.label) + '</button>');
        b.addEventListener('click', function () { setKind(s.v, a); });
        wrap.appendChild(b);
      });
      wrap.appendChild(h('<span class="xp-opt-note">Drag to draw. U switches the kind.</span>'));
      return wrap;
    } });
  function setKind(v, a) {
    shapeKind = v; X.lsSet('le-expert-shape', v);
    if (a && a.ctx.scene.tool().indexOf('shape:') === 0) a.ctx.scene.setTool('shape:' + v);
    var s = global.document.querySelectorAll('[data-shape]');
    [].forEach.call(s, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-shape') === v)); });
  }
  T.shapeKind = function () { return shapeKind; };
  /* E: the ellipse straight away (Figma's O is Dodge here). No button of its own: it opens the Shape tool. */
  T.register({ id: 'ellipse', key: 'E', label: 'Ellipse', group: 'design', order: 13.5, hidden: true, replace: true,
    activate: function (a) { setKind('ellipse', a); setTimeout(function () { T.activate('shape'); }, 0); } });

  /* Freehand drawing. The bezier Pen (P) is in tools/vector.js. N as in Figma's pencil (Shift P there). */
  T.register({ id: 'pencil', key: 'N', label: 'Pencil (freehand)', icon: '<path d="M4 20l1-4L16 5l3 3L8 19Z"/><path d="M14 7l3 3"/>', group: 'design', order: 14.5, replace: true, noMode: true,   /* the studio's own Draw mode bar covers it */
    activate: function (a) { a.ctx.scene.setTool('pen'); },
    deactivate: function (a) { if (a.ctx.scene.tool() === 'pen') a.ctx.scene.setTool('select'); },
    options: function () { return note('Drag to draw freehand. Each stroke is its own layer.'); } });

  /* Frame: draws a rectangle that clips what goes in it. Layers selected when the tool starts move into the frame. */
  T.register({ id: 'frame', key: 'F', label: 'Frame', icon: I.frame, group: 'design', order: 15, replace: true,
    activate: function (a) {
      var s = a.ctx.scene, inside = s.selection().filter(function (id) { var l = s.layer(id); return l && l.type !== 'adjust' && l.type !== 'group'; });
      s.setTool('shape:rect');
      if (this._off) this._off();
      this._off = watch(a, function (id) {
        var l = s.layer(id); if (!l || l.type !== 'shape' || inside.indexOf(id) >= 0) return;
        T.makeFrame(a.ctx, id, inside); back();
      });
    },
    deactivate: function (a) { if (this._off) this._off(); if (a.ctx.scene.tool().indexOf('shape:') === 0) a.ctx.scene.setTool('select'); },
    options: function () { return note('Drag to draw a frame. Layers you had selected go inside it and are clipped to its edges.'); } });

  /* Turns shape `id` into a frame: white fill, named Frame, placed under `inside`, which are clipped to it. */
  T.makeFrame = function (ctx, id, inside) {
    var s = ctx.scene;
    function idx(x) { return s.layers().map(function (l) { return l.id; }).indexOf(x); }
    var run = function () {
      s.update(id, { name: 'Frame', fill: { type: 'solid', color: '#FFFFFF' }, stroke: null, frame: true });
      var ins = (inside || []).filter(function (x) { return idx(x) >= 0; }).sort(function (p, q) { return idx(p) - idx(q); });
      if (!ins.length) return;
      var lo = idx(ins[0]); s.order(id, lo);
      ins.forEach(function (x, k) { s.order(x, idx(id) + 1 + k); });
      ins.forEach(function (x) { s.update(x, { clip: true }); });
      s.select([id]);
    };
    if (ctx.batch) ctx.batch(run); else run();
  };
})(window);

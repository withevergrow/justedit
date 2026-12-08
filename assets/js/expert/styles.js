/* JustEdit Expert: named colour and text styles, kept in the brand kit (le-project.js cleanKit: kit.styles).
 * A layer links to a style by id (fillStyle on shapes, colorStyle and textStyle on text, see le-objects.js normalize).
 * Changing a style updates every linked layer in the open design, and linked layers are brought up to date when Expert
 * opens a design. Editing a linked property by hand keeps the link; "Update style" pushes the change to the rest.
 *   X.styles.ready() -> Promise · .list('colors' | 'text') · .add(kind, obj) -> id · .update(kind, id, patch) · .remove(kind, id)
 *   .link(layerId, kind, styleId) · .unlink(layerId, kind) · .sync() · WEIGHTS (named font weights) */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X) return;
  var S = X.styles = X.styles || {};
  var kit = null, loading = null;
  S.WEIGHTS = [[100, 'Thin'], [200, 'Extra light'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']];
  S.weightName = function (w) { var r = S.WEIGHTS.filter(function (x) { return x[0] === Math.round((w || 400) / 100) * 100; })[0]; return r ? r[1] : String(w); };
  var TEXT_KEYS = ['font', 'weight', 'italic', 'size', 'lineHeight', 'letterSpacing', 'paraSpacing'];

  function project() { return global.LE && global.LE.project; }
  function empty() { return { colors: [], text: [] }; }
  S.ready = function () {
    if (kit) return Promise.resolve(kit);
    if (!loading) loading = (project() && project().brandKit ? project().brandKit() : Promise.resolve({})).then(function (k) {
      kit = k || {}; kit.styles = kit.styles || empty(); return kit;
    }, function () { kit = { styles: empty() }; return kit; });
    return loading;
  };
  function save() {
    var p = project();
    return p && p.saveBrandKit ? p.saveBrandKit(kit).then(function (k) { kit = k; kit.styles = kit.styles || empty(); X.emit('styles'); return kit; }) : Promise.resolve(kit);
  }
  S.list = function (kind) { return kit && kit.styles ? (kit.styles[kind] || []).slice() : []; };
  S.get = function (kind, id) { return S.list(kind).filter(function (s) { return s.id === id; })[0] || null; };
  function newId(kind) { return (kind === 'colors' ? 'c-' : 't-') + Math.random().toString(36).slice(2, 9); }
  S.add = function (kind, obj) {
    return S.ready().then(function () {
      var o = Object.assign({ id: newId(kind) }, obj);
      kit.styles[kind] = (kit.styles[kind] || []).concat([o]);
      return save().then(function () { return o.id; });
    });
  };
  S.update = function (kind, id, patch) {
    return S.ready().then(function () {
      kit.styles[kind] = (kit.styles[kind] || []).map(function (s) { return s.id === id ? Object.assign({}, s, patch) : s; });
      return save().then(function () { return S.sync(); });
    });
  };
  S.remove = function (kind, id) {
    return S.ready().then(function () {
      kit.styles[kind] = (kit.styles[kind] || []).filter(function (s) { return s.id !== id; });
      var c = global.LEStudio, keys = kind === 'colors' ? ['fillStyle', 'colorStyle'] : ['textStyle'];
      if (c && c.scene) c.batch(function () { c.scene.layers().forEach(function (l) { keys.forEach(function (k) { if (l[k] === id) { var p = {}; p[k] = null; c.scene.update(l.id, p); } }); }); });
      return save();
    });
  };
  /* What a style writes into a layer. */
  function patchFor(l, k, st) {
    if (k === 'fillStyle') return { fill: { type: 'solid', color: st.value } };
    if (k === 'colorStyle') return { color: st.value, fill: null };
    var p = {}; TEXT_KEYS.forEach(function (x) { if (st[x] != null) p[x] = st[x]; }); return p;
  }
  function differs(l, p) { return Object.keys(p).some(function (k) { return JSON.stringify(l[k] == null ? null : l[k]) !== JSON.stringify(p[k]); }); }
  S.link = function (layerId, k, styleId) {
    var c = global.LEStudio, l = c.scene.layer(layerId), kind = k === 'textStyle' ? 'text' : 'colors', st = S.get(kind, styleId);
    if (!l || !st) return;
    var p = patchFor(l, k, st); p[k] = styleId;
    c.patch(layerId, p);
  };
  S.unlink = function (layerId, k) { var p = {}; p[k] = null; global.LEStudio.patch(layerId, p); };
  /* Brings every linked layer in the open design up to date. Returns how many changed. */
  S.sync = function () {
    var c = global.LEStudio; if (!c || !c.scene || !kit) return 0;
    var n = 0;
    var todo = [];
    c.scene.layers().forEach(function (l) {
      ['fillStyle', 'colorStyle', 'textStyle'].forEach(function (k) {
        if (!l[k]) return;
        var st = S.get(k === 'textStyle' ? 'text' : 'colors', l[k]); if (!st) return;
        var p = patchFor(l, k, st); if (differs(l, p)) todo.push([l.id, p]);
      });
    });
    if (todo.length) c.batch(function () { todo.forEach(function (t) { c.scene.update(t[0], t[1]); n++; }); });
    return n;
  };
  S.textOf = function (l) { var o = {}; TEXT_KEYS.forEach(function (k) { if (l[k] != null) o[k] = l[k]; }); o.paraSpacing = l.paraSpacing || 0; return o; };
  if (X.on) X.on('tool', function () { if (!kit) S.ready().then(function () { S.sync(); }); });
})(window);

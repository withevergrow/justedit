/* JustEdit Expert: panels generated from effect registrations, and the develop panel.
 *
 * X.panel.build(def, binding) turns one registration into controls:
 *   def      a registration from LE.fx.describe(): { id, name, params: { key: schema }, ui: { section, controls: [...] } }
 *   binding  { entry() -> fx entry | null, write(param, value, gestureKey, live), layerId() -> id, histogram() }
 * ui.controls items (all optional; without ui.controls every param gets its default control, in declaration order):
 *   'param'                                        the default control for that param's type
 *   { param, control, label, gradient, fine, when: { otherParam: value } }   override or decorate one control
 *   { heading: 'Tone' }                            a small sub-heading
 *   { control: 'wheels', params: [shadows, midtones, highlights, global], global, balance, blending }
 *   { control: 'mixer', rows: { r: [rr, rg, rb], g: [...], b: [...] } }   nine number params as a matrix
 *   { control: 'line', params: [a, b], style: 'gradient' | 'line', label }   two point params as one line on the canvas
 * Controls are created when a section opens; a value change updates controls in place (never re-renders the panel). */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X) return;
  var C = X.controls, h = X.h, esc = X.esc;
  var DEFAULT = { number: 'slider', bool: 'bool', choice: 'choice', color: 'color', point: 'point', angle: 'angle', curve: 'curve', wheel: 'wheel', bands: 'bands', lut: 'lut', seed: 'seed' };
  /* Gradient tracks by parameter name, so a registration gets them without saying so. */
  var GRAD_BY_NAME = { temperature: 'temperature', temp: 'temperature', warmth: 'temperature', tint: 'tint', hue: 'hue' };

  /* Read-only lines a registration can place with { info: name }: function (layer, entry) -> HTML (escaped here). */
  function fmtNum(v, d) { return Math.round(v * Math.pow(10, d)) / Math.pow(10, d); }
  var INFOS = {
    lens: function (l, e) {
      var raw = l && l.raw, cam = raw && raw.camera || {}, L = raw && raw.lens || {}, out = [];
      if (!raw) return esc('Lens profiles come from camera RAW files. For this photo, use the manual sliders below.');
      var who = [cam.make, cam.model].filter(Boolean).join(' ');
      if (who) out.push('<b>' + esc('Camera') + '</b> ' + esc(who) + (L.crop && Math.abs(L.crop - 1) > 0.05 ? esc(', crop ' + fmtNum(L.crop, 2) + 'x') : ''));
      var lens = L.model || L.spec || cam.lens, shot = [];
      if (cam.focalLength) shot.push(fmtNum(cam.focalLength, 1) + ' mm' + (L.focal35 && Math.abs(L.focal35 - cam.focalLength) > 0.5 ? ' (' + Math.round(L.focal35) + ' mm full frame)' : ''));
      if (cam.fNumber) shot.push('f/' + fmtNum(cam.fNumber, 1));
      if (lens || shot.length) out.push('<b>' + esc('Lens') + '</b> ' + esc([lens || 'Unknown lens'].concat(shot).join(', ')));
      var P = raw.lensProfile, has = P ? ['dist', 'vig', 'caR'].filter(function (k) { return P[k]; }).map(function (k) { return { dist: 'distortion', vig: 'vignetting', caR: 'colour fringes' }[k]; }) : [];
      var on = e && e.p && e.p.profile, db = P && P.source === 'lensfun';
      if (P && has.length && db) out.push(esc((on ? 'Corrected with the lensfun database profile for ' : 'The lensfun database has a profile for ') + (L.match || 'this lens') + ': ' + has.join(', ') + '.') + ' <a href="../licenses/#lensfun" target="_blank" rel="noopener">' + esc('Lens data: lensfun, CC BY-SA 3.0') + '</a>');
      else if (P && has.length) out.push(esc((on ? 'Corrected with the profile stored in the file: ' : 'The file has a lens profile: ') + has.join(', ') + '.'));
      else out.push(esc('This file has no lens profile. Use the manual sliders below.'));
      return out.join('<br>');
    }
  };
  function labelOf(key, ps) { return (ps && ps.label) || key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase(); }
  function val(entry, key, ps) { var p = entry && entry.p; return p && p[key] !== undefined ? p[key] : X.paramDefault(ps); }

  function build(def, B) {
    var el = h('<div class="xp-fxpanel" data-fx="' + esc(def.id) + '"></div>');
    var items = [];   /* { keys: [...], ctl, read(entry) -> value for ctl.set } */
    var params = def.params || {};
    var spec = (def.ui && def.ui.controls) || Object.keys(params);
    var used = {};
    function entry() { return B.entry(); }
    function single(it) {
      var key = typeof it === 'string' ? it : it.param;
      var ps = params[key];
      if (!ps) { console.warn('LE.expert: ' + def.id + ' ui names an unknown param "' + key + '"'); return; }
      used[key] = 1;
      var o = typeof it === 'object' ? it : {};
      var type = o.control || (ps.ui && ps.ui.control) || DEFAULT[ps.type];
      if (!type || !C.has(type)) {
        el.appendChild(h('<p class="xp-note">No control for “' + esc(ps.type) + '” (' + esc(key) + ').</p>'));
        console.warn('LE.expert: no control for param type ' + ps.type);
        return;
      }
      var sc = Object.assign({}, ps);
      var ctl = C.create(type, {
        label: o.label || labelOf(key, ps), schema: sc, value: val(entry(), key, ps),
        gradient: o.gradient || (ps.ui && ps.ui.gradient) || (ps.type === 'number' ? GRAD_BY_NAME[key] : null), fine: o.fine,
        control: o.control, style: o.style, hint: ps.help || ps.hint,
        layerId: B.layerId, histogram: B.histogram, channels: ps.ui && ps.ui.channels === false ? false : ps.channels,   /* ui.channels: false → one curve, no R/G/B tabs */
        onInput: function (v, k) { B.write(key, v, k, true); },
        onCommit: function (v, k) { B.write(key, v, k, false); }
      });
      ctl.el.setAttribute('data-param', key);
      items.push({ keys: [key], ctl: ctl, read: function (e) { return val(e, key, ps); }, when: o.when });
      el.appendChild(ctl.el);
    }
    /* { action: 'grade.auto', label }: a button for an action registered with LE.fx.actions (docs/FX-AUTHORING.md "Actions"). The
       action is a pure function in the registry; what it returns is applied here as ordinary operations, in one undo step. */
    function action(it) {
      var R = global.LE.fx, info = R && R.actions && R.actions.get(it.action);
      if (!info) { console.warn('LE.expert: ' + def.id + ' ui names an unknown action "' + it.action + '"'); return; }
      var btn = h('<button type="button" class="btn btn-sm xp-action" data-action="' + esc(info.id) + '"' + (it.args && it.args.preset ? ' data-preset="' + esc(String(it.args.preset)) + '"' : '') + '>' + esc(it.label || info.label) + '</button>');
      function finish(res) {
        var c = global.LEStudio, id = B.layerId(), doc, i, l;
        btn.disabled = false;
        if (!res || !res.ok) { if (c && c.toast && res && res.message) c.toast(res.message); return; }
        if (res.ops.length && c && id) {
          doc = c.scene.toJSON();
          for (i = 0; i < res.ops.length; i++) { var r = R.ops.apply(doc, res.ops[i]); if (r.ok) doc = r.doc; else if (c.toast) c.toast(r.errors[0].message); }
          l = doc.layers.filter(function (x) { return x.id === id; })[0];
          if (l) {
            var patch = { fx: l.fx || null }, was = c.scene.layer(id);
            if (JSON.stringify(l.transform || null) !== JSON.stringify((was && was.transform) || null)) { patch.transform = l.transform || null; patch.x = l.x; patch.y = l.y; patch.w = l.w; patch.h = l.h; }
            c.scene.update(id, patch, { coalesce: X.gesture() }); X.emit('fx', id);
          }
        }
        if (res.download && global.URL && URL.createObjectURL) {
          var a = document.createElement('a'), url = URL.createObjectURL(new Blob([res.download.text], { type: res.download.type }));
          a.href = url; a.download = res.download.name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        }
        if (res.message && c && c.toast) c.toast(res.message);
      }
      function go(extra) {
        var c = global.LEStudio, id = B.layerId(), layer = id && c ? c.scene.layer(id) : null, ctx = Object.assign({ layer: layer, entry: entry() }, extra || {});
        if (!layer) return;
        if (it.args) ctx.args = it.args;
        ctx.doc = c.scene.toJSON();
        if (info.needs.indexOf('scene') >= 0) ctx.scene = c.scene;
        if (info.needs.indexOf('image') >= 0) { var rec = c.scene._assets && c.scene._assets[layer.src]; ctx.image = rec ? rec.canvas || rec.image || null : null; }
        btn.disabled = true;
        var ready = info.needs.indexOf('stats') >= 0 ? R.analyze({ scene: c.scene, layer: id }).catch(function () { return null; }) : Promise.resolve(null);
        ready.then(function (stats) { ctx.stats = stats; return R.actions.run(info.id, ctx); }).then(finish, function () { btn.disabled = false; });
      }
      btn.addEventListener('click', function () {
        var c = global.LEStudio;
        if (info.kind === 'pick' && c && c.startPick) {
          c.startPick(function (hex) {
            var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(hex)) || [0, '80', '80', '80'], d = [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
            go({ pick: { display: d, linear: d.map(R.math.srgbToLinear) } });
          }, X.say('Click the photo to sample it', 'Tap the photo to sample it'));
        } else if (info.kind === 'import') {
          var inp = document.createElement('input');
          inp.type = 'file'; if (info.accept) inp.accept = info.accept;
          inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) f.text().then(function (t) { go({ text: t, file: f, name: f.name }); }); });
          inp.click();
        } else go();
      });
      el.appendChild(btn);
    }
    /* { info: 'lens' }: a read-only line about the layer (INFOS below), kept current like a control. */
    function info(it) {
      var fn = INFOS[it.info]; if (!fn) return;
      var box = h('<div class="xp-note xp-info" data-info="' + esc(it.info) + '" aria-live="polite"></div>'), last = null;
      var ctl = { el: box, set: function (v) { if (v !== last) { last = v; box.innerHTML = v; } } };
      var read = function () { var id = B.layerId(), l = id && X.doc && X.doc.layer ? X.doc.layer(id) : null; try { return fn(l, entry()); } catch (e) { return ''; } };
      ctl.set(read());
      items.push({ keys: [], ctl: ctl, read: read });
      el.appendChild(box);
    }
    function group(it) {
      if (it.info) { info(it); return; }
      if (it.action) { action(it); return; }
      if (it.heading) { el.appendChild(h('<h4 class="xp-subhead">' + esc(it.heading) + '</h4>')); return; }
      if (it.row) { it.row.forEach(function (k) { single(k); }); return; }
      if (it.control === 'wheels') {
        var keys = (it.params || []).filter(function (k) { return params[k]; });
        keys.forEach(function (k) { used[k] = 1; });
        var bal = it.balance && params[it.balance], bl = it.blending && params[it.blending];
        if (bal) used[it.balance] = 1;
        if (bl) used[it.blending] = 1;
        var wc = C.create('wheels', {
          globalKey: it.global,
          wheels: keys.map(function (k) { return { key: k, label: labelOf(k, params[k]), value: val(entry(), k, params[k]) }; }),
          balance: bal ? { key: it.balance, label: labelOf(it.balance, bal), value: val(entry(), it.balance, bal), schema: bal } : null,
          blending: bl ? { key: it.blending, label: labelOf(it.blending, bl), value: val(entry(), it.blending, bl), schema: bl } : null,
          onChange: function (k, v, gk, live) { B.write(k, v, gk, live); }
        });
        var all = keys.concat(bal ? [it.balance] : [], bl ? [it.blending] : []);
        items.push({ keys: all, ctl: wc, read: function (e) { var o = {}; all.forEach(function (k) { o[k] = val(e, k, params[k]); }); return o; } });
        el.appendChild(wc.el);
        return;
      }
      if (it.control === 'mixer') {
        var rows = it.rows || {}, flat = [];
        ['r', 'g', 'b'].forEach(function (r) { (rows[r] || []).forEach(function (k) { flat.push(k); used[k] = 1; }); });
        var ps0 = params[flat[0]] || {};
        var read = function (e) { var o = {}; ['r', 'g', 'b'].forEach(function (r) { o[r] = (rows[r] || []).map(function (k) { return val(e, k, params[k]); }); }); return o; };
        var mc = C.create('mixer', { label: it.label || def.name, schema: ps0, value: read(entry()),
          onInput: function (v, k) { B.writeMany(unpack(v), k, true); }, onCommit: function (v, k) { B.writeMany(unpack(v), k, false); } });
        var unpack = function (v) { var o = {}; ['r', 'g', 'b'].forEach(function (r) { (rows[r] || []).forEach(function (k, j) { o[k] = v[r][j]; }); }); return o; };
        items.push({ keys: flat, ctl: mc, read: read });
        el.appendChild(mc.el);
        return;
      }
      if (it.control === 'line') {
        var a = it.params[0], b = it.params[1];
        used[a] = used[b] = 1;
        var rd = function (e) { return { a: val(e, a, params[a]), b: val(e, b, params[b]) }; };
        var lc = C.create('line', { label: it.label || 'Line', style: it.style, labels: [labelOf(a, params[a]), labelOf(b, params[b])], layerId: B.layerId, value: rd(entry()),
          schema: { default: { a: X.paramDefault(params[a]), b: X.paramDefault(params[b]) } },
          onInput: function (v, k) { var o = {}; o[a] = v.a; o[b] = v.b; B.writeMany(o, k, true); }, onCommit: function (v, k) { var o = {}; o[a] = v.a; o[b] = v.b; B.writeMany(o, k, false); } });
        items.push({ keys: [a, b], ctl: lc, read: rd });
        el.appendChild(lc.el);
        return;
      }
      single(it);
    }
    spec.forEach(function (it) { if (typeof it === 'string') single(it); else group(it); });
    /* Params the ui list forgot still get a control, so nothing is unreachable. */
    if (def.ui && def.ui.controls) Object.keys(params).forEach(function (k) { if (!used[k] && !(params[k].ui && params[k].ui.hidden)) single(k); });
    function applyWhen(e) {
      items.forEach(function (it) {
        if (!it.when) return;
        var show = Object.keys(it.when).every(function (k) { var want = it.when[k], v = val(e, k, params[k]); return Array.isArray(want) ? want.indexOf(v) >= 0 : v === want; });
        it.ctl.el.hidden = !show;
      });
    }
    applyWhen(entry());
    /* Touching an effect's controls selects it: its on-canvas handles (ui.handles) show for that entry. */
    function pick() { var id = B.layerId(); if (id) X.emit('fx-select', { layerId: id, type: def.id, fxId: B.fxId || null }); }
    if (def.ui && def.ui.handles) { el.addEventListener('pointerdown', pick, true); el.addEventListener('focusin', pick); }
    return {
      el: el, items: items,
      refresh: function () { var e = entry(); items.forEach(function (it) { it.ctl.set(it.read(e)); }); applyWhen(e); },
      destroy: function () { items.forEach(function (it) { if (it.ctl.destroy) it.ctl.destroy(); }); }
    };
  }

  /* A binding to "the first entry of this type on this layer", created on the first edit (one undo step with the edit). */
  function bindFirst(def, layerId, extra) {
    var B = {
      layerId: function () { return layerId(); },
      entry: function () { return X.doc.firstOfType(layerId(), def.id); },
      write: function (k, v, key, live) { var o = {}; o[k] = v; B.writeMany(o, key, live); },
      writeMany: function (o, key) {
        var id = layerId(); if (!id) return;
        var e = X.doc.firstOfType(id, def.id);
        if (!e) { X.doc.addFx(id, def.id, { p: o }, key); return; }
        X.doc.setParams(id, e.id, o, key);
      },
      histogram: function () { return X.scopes && X.scopes.data ? X.scopes.data.hist : null; }
    };
    return Object.assign(B, extra || {});
  }
  /* A binding to one specific entry (the layers panel's effect rows). */
  function bindEntry(layerId, fxId) {
    var B = {
      fxId: fxId,
      layerId: function () { return layerId; },
      entry: function () { return X.doc.entry(layerId, fxId); },
      write: function (k, v, key) { X.doc.setParam(layerId, fxId, k, v, key); },
      writeMany: function (o, key) { X.doc.setParams(layerId, fxId, o, key); },
      histogram: function () { return X.scopes && X.scopes.data ? X.scopes.data.hist : null; }
    };
    return B;
  }
  X.panel = { build: build, bindFirst: bindFirst, bindEntry: bindEntry, labelOf: labelOf, DEFAULT: DEFAULT };

  /* ---------- Develop panel (the inspector) ----------
     Categories (X.inspector.cats(): Overview, Light, Colour, ... History) each have a page; a category's page holds its
     sections in the professional order, each with an on/off eye (all its entries), a reset, alt/option-click to solo (only
     that section open). Inside a section every registration is a card: open cards show their controls at full width, the
     others are tiles (icon, name, one line on what it does) that open with a click; past six tiles the rest wait in a fold.
     Bodies are built when their section first opens. The category nav is opts.rail (the workspace's rail on a computer) or
     a horizontal scroller at the top (tablet and phone). Search finds any effect; the active stack lists this layer's
     effects with switches and reorder. */
  var TILE_LIMIT = 6, devN = 0;
  function norm(s) { return String(s || '').trim().toLowerCase(); }
  X.develop = function (host, opts) {
    opts = opts || {};
    var I = X.inspector, ic = X.ic;
    var open = X.lsGet('le-expert-open', { Light: true });
    var solo = X.lsGet('le-expert-solo', false);
    var cardOpen = X.lsGet('le-expert-cards', {});
    var cat = X.lsGet('le-expert-cat', 'light');
    var built = {};   /* section -> [{ def, panel }] */
    var secEls = {}, cards = {}, pages = {}, secDefs = {}, catList = [];
    var targetId = null, lastSig = '', query = '', histSoon = 0;
    var el = h('<div class="xp-develop">' + (opts.rail ? '' : '<nav class="xp-cats is-h" aria-label="Develop categories"><div class="xp-cats-in" role="tablist" aria-orientation="horizontal"></div></nav>') +
      '<header class="xp-insp-head"><div class="xp-insp-top"><span class="xp-insp-ic" aria-hidden="true"></span><div class="xp-insp-t"><p class="xp-insp-eyebrow"></p><h2 class="xp-insp-title" tabindex="-1"></h2></div><span class="xp-insp-acts"></span></div>' +
      '<p class="xp-insp-desc"></p>' +
      '<label class="xp-search xp-insp-search" data-le-help="expert.search">' + ic('search') + '<input type="search" placeholder="Search effects" aria-label="Search effects and categories" autocomplete="off" spellcheck="false" aria-controls="xp-results-' + (++devN) + '"><kbd aria-hidden="true">/</kbd></label></header>' +
      '<div class="xp-dev-target"></div><div class="xp-results" id="xp-results-' + devN + '" role="region" aria-label="Search results" hidden></div><div class="xp-dev-secs"></div></div>');
    var secsHost = el.querySelector('.xp-dev-secs'), tgt = el.querySelector('.xp-dev-target'), results = el.querySelector('.xp-results');
    var navHost = opts.rail || el.querySelector('.xp-cats-in'), search = el.querySelector('.xp-insp-search input');
    host.appendChild(el);
    function target() { return targetId; }
    function pickTarget() {
      var c = global.LEStudio, ids = c ? c.sel() : [];
      var l = ids.length === 1 ? c.L(ids[0]) : null;
      if (l && (l.type === 'image' || l.type === 'adjust' || l.type === 'group')) return l.id;
      if (!ids.length && c) { var b = c.targetImage && c.targetImage(); return b ? b.id : null; }
      return null;
    }
    /* A text, shape, path or SVG layer selected alone: the develop panel shows its design properties instead. */
    var designId = null;
    function pickDesign() {
      var c = global.LEStudio, ids = c ? c.sel() : [];
      if (ids.length > 1 && ids.every(function (id) { var x = c.L(id); return x && /^(text|shape|path|svg)$/.test(x.type); })) return 'multi:' + ids.join(',');
      var l = ids.length === 1 ? c.L(ids[0]) : null;
      return l && /^(text|shape|path|svg)$/.test(l.type) ? l.id : null;
    }
    /* Two or more design layers: combine them (plain one-liners say what each does). */
    function renderMulti(ids) {
      var V = X.vector, box = h('<div class="xp-design" data-xp-design="multi"><div class="xp-dev-name">' + X.ic('layers') + '<span>' + ids.length + ' layers</span><small>Selection</small></div><h4 class="xp-subhead">Combine shapes</h4><div class="xp-design-body"></div></div>');
      var body = box.querySelector('.xp-design-body');
      var say = { unite: 'Unite: one shape covering everything selected.', subtract: 'Subtract: the bottom shape with the others cut out of it.', intersect: 'Intersect: only where all the shapes overlap.', exclude: 'Exclude: everything except where shapes overlap.' };
      Object.keys(say).forEach(function (op) {
        var b = h('<button type="button" class="btn btn-sm" data-xp-combine="' + op + '">' + esc(V ? V.OPS[op] : op) + '</button>');
        b.addEventListener('click', function () { if (V) V.combine(ids, op); });
        var row = h('<div class="xp-design-row"></div>'); row.appendChild(b); row.appendChild(h('<span class="xp-note">' + esc(say[op]) + '</span>'));
        body.appendChild(row);
      });
      body.appendChild(h('<p class="xp-note">The result takes the bottom layer\'s colour. Curves are traced closely; Undo brings the originals back.</p>'));
      box.appendChild(geometry(ids));
      if (X.precision) box.appendChild(distributeBlock(ids));
      tgt.appendChild(box);
    }
    function hex(v, d) { v = String(v || ''); if (/^#[0-9a-f]{8}$/i.test(v)) v = v.slice(0, 7); return /^#[0-9a-f]{6}$/i.test(v) ? v : (/^#[0-9a-f]{3}$/i.test(v) ? '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : d); }
    function renderDesign(l) {
      var c = global.LEStudio, key = null;
      function set(p) { if (!key) key = c.gesture(); c.patch(l.id, p, key); clearTimeout(set._t); set._t = setTimeout(function () { key = null; }, 600); }
      function colour(label, val, on) {
        var row = h('<label class="xp-design-row"><span>' + esc(label) + '</span><input type="color" value="' + hex(val, '#17131f') + '" aria-label="' + esc(label) + '"></label>');
        row.querySelector('input').addEventListener('input', function (e) { on(e.target.value); });
        return row;
      }
      function number(label, val, sc, on) { return T().opt(label, val, sc, on); }
      var kind = l.type === 'text' ? 'Text' : l.type === 'path' ? 'Path' : l.type === 'svg' ? 'Graphic' : (l.frame ? 'Frame' : 'Shape');
      var box = h('<div class="xp-design" data-xp-design="' + esc(l.type) + '"><div class="xp-dev-name">' + X.ic('layers') + '<span>' + esc(l.name || kind) + '</span><small>' + esc(kind) + ' layer</small></div><div class="xp-design-body"></div></div>');
      var body = box.querySelector('.xp-design-body');
      body.appendChild(geometry([l.id]));
      if (l.type === 'text') {
        body.appendChild(colour('Text colour', l.color, function (v) { set({ color: v, fill: null }); }));
        body.appendChild(number('Size', Math.round(l.size), { min: 4, max: 800, step: 1, unit: 'px' }, function (v) { set({ size: v }); }));
        var wt = h('<label class="xp-design-row"><span>Weight</span><select aria-label="Font weight">' + (X.styles ? X.styles.WEIGHTS : [[400, 'Regular'], [700, 'Bold']]).map(function (w) { return '<option value="' + w[0] + '"' + (w[0] === Math.round((l.weight || 400) / 100) * 100 ? ' selected' : '') + '>' + esc(w[1]) + ' (' + w[0] + ')</option>'; }).join('') + '</select></label>');
        wt.querySelector('select').addEventListener('change', function (e) { set({ weight: +e.target.value }); });
        body.appendChild(wt);
        body.appendChild(number('Line height', Math.round((l.lineHeight || 1.2) * 100), { min: 50, max: 300, step: 5, unit: '%' }, function (v) { set({ lineHeight: v / 100 }); }));
        body.appendChild(number('Letter spacing', l.letterSpacing || 0, { min: -20, max: 100, step: 0.5, unit: 'px' }, function (v) { set({ letterSpacing: v }); }));
        body.appendChild(number('Paragraph spacing', l.paraSpacing || 0, { min: 0, max: 400, step: 1, unit: 'px' }, function (v) { set({ paraSpacing: v }); }));
        body.appendChild(h('<p class="xp-note">Paragraph spacing adds room after each line break you type (Enter), not between wrapped lines.</p>'));
        body.appendChild(styleRow(l, 'textStyle'));
        body.appendChild(styleRow(l, 'colorStyle'));
        var al = h('<span class="xp-design-row" role="group" aria-label="Alignment"><span>Align</span></span>');
        ['left', 'center', 'right'].forEach(function (v) {
          var b = h('<button type="button" class="btn btn-sm" aria-pressed="' + (l.align === v) + '">' + (v === 'left' ? 'Left' : v === 'center' ? 'Centre' : 'Right') + '</button>');
          b.addEventListener('click', function () { set({ align: v }); [].forEach.call(al.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
          al.appendChild(b);
        });
        body.appendChild(al);
        var ot = h('<div class="xp-design-row"><button type="button" class="btn btn-sm" data-xp-outline>Outline text</button><span class="xp-note">Turns the letters into a shape you can edit. The text can no longer be retyped.</span></div>');
        ot.querySelector('button').addEventListener('click', function () { if (X.vector) X.vector.outline(l.id); });
        body.appendChild(ot);
      } else if (l.type === 'shape') {
        if (X.vector && X.vector.isPath(l)) {
          var ep = h('<div class="xp-design-row"><button type="button" class="btn btn-sm" data-xp-edit-points>Edit points (A)</button></div>');
          ep.querySelector('button').addEventListener('click', function () { T().activate('direct'); });
          body.appendChild(ep);
        }
        /* Fill: colour plus its own opacity, written as 8-digit hex (#RRGGBBAA) when below 100%. */
        var fc = l.fill && l.fill.color, fa = alphaOf(fc), fhex = hex(fc, '#7457f0');
        var hexOut = h('<p class="xp-note" data-xp-fill-hex></p>');
        function paintHex() { hexOut.textContent = 'Fill colour code: ' + withAlpha(fhex, fa).toUpperCase(); }
        function writeFill() { set({ fill: { type: 'solid', color: withAlpha(fhex, fa) } }); paintHex(); }
        body.appendChild(head('Fill'));
        body.appendChild(colour('Fill', fhex, function (v) { fhex = v; writeFill(); }));
        body.appendChild(number('Fill opacity', Math.round(fa * 100), { min: 0, max: 100, step: 1, unit: '%' }, function (v) { fa = v / 100; writeFill(); }));
        paintHex(); body.appendChild(hexOut);
        body.appendChild(styleRow(l, 'fillStyle'));
        var st = Object.assign({ width: 0, color: '#17131F', cap: 'butt', join: 'miter', dash: null }, l.stroke || {});
        function writeStroke(on) { if (on && !st.width) st.width = 2; set({ stroke: st.width ? Object.assign({}, st) : null }); }
        body.appendChild(head('Stroke'));
        body.appendChild(colour('Stroke', st.color, function (v) { st.color = v; if (!st.width) st.width = 2; writeStroke(); }));
        body.appendChild(number('Stroke width', st.width || 0, { min: 0, max: 200, step: 1, unit: 'px' }, function (v) { st.width = v; writeStroke(); }));
        body.appendChild(choice('Caps', [['butt', 'Flat'], ['round', 'Round'], ['square', 'Square']], st.cap, function (v) { st.cap = v; writeStroke(true); }));
        body.appendChild(choice('Corners', [['miter', 'Sharp'], ['round', 'Round'], ['bevel', 'Cut']], st.join, function (v) { st.join = v; writeStroke(true); }));
        var dashNow = !st.dash ? 'solid' : (st.dash[0] <= st.width ? 'dotted' : 'dashed');
        body.appendChild(choice('Line style', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], dashNow, function (v) {
          var w = Math.max(1, st.width || 2);
          st.dash = v === 'solid' ? null : v === 'dashed' ? [w * 3, w * 2] : [w * 0.01, w * 2];
          if (v === 'dotted') st.cap = 'round';
          writeStroke(true);
        }));
        body.appendChild(h('<p class="xp-note">The stroke is drawn centred on the edge: half inside, half outside.</p>'));
        if (l.shape === 'rect') body.appendChild(number('Corner radius', l.radius || 0, { min: 0, max: 1000, step: 1, unit: 'px' }, function (v) { set({ radius: v }); }));
      } else if (l.type === 'path') {
        body.appendChild(colour('Stroke', l.color, function (v) { set({ color: v }); }));
        body.appendChild(number('Stroke width', l.width || 4, { min: 0.5, max: 200, step: 0.5, unit: 'px' }, function (v) { set({ width: v }); }));
      } else {
        body.appendChild(colour('Colour', l.color, function (v) { set({ color: v }); }));
      }
      body.appendChild(head('Layer'));
      body.appendChild(number('Layer opacity', Math.round((l.opacity == null ? 1 : l.opacity) * 100), { min: 0, max: 100, step: 1, unit: '%' }, function (v) { set({ opacity: v / 100 }); }));
      body.appendChild(h('<p class="xp-note" data-xp-explain="opacity">' + (l.type === 'shape'
        ? 'Fill opacity fades only the fill. Layer opacity fades the whole layer, stroke included. Both apply: a 50% fill on a 50% layer shows at 25%.'
        : 'Layer opacity fades the whole layer.') + '</p>'));
      if (l.clip) body.appendChild(h('<p class="xp-note" data-xp-explain="clip">Clipped: this layer only shows inside the layer right below it.</p>'));
      if (l.frame) body.appendChild(h('<p class="xp-note" data-xp-explain="frame">Frame: layers clipped to it only show inside its edges.</p>'));
      body.appendChild(h('<p class="xp-note">Develop settings and masks apply to photos, groups and adjustment layers.</p>'));
      tgt.appendChild(box);
    }
    function T() { return X.tools; }
    /* Named style link for one property: pick a style, save the layer's value as a new style, or update the style from it
       (which updates every linked layer). k: 'fillStyle' | 'colorStyle' | 'textStyle'. */
    function styleRow(l, k) {
      var S = X.styles; if (!S) return h('<span></span>');
      var kind = k === 'textStyle' ? 'text' : 'colors', label = kind === 'text' ? 'Text style' : 'Colour style';
      var row = h('<div class="xp-style" data-xp-style="' + k + '"><label class="xp-design-row"><span>' + label + '</span><select aria-label="' + label + '"><option value="">None</option></select></label>' +
        '<div class="xp-design-row xp-style-acts"><button type="button" class="btn btn-sm" data-act="new">Save as ' + label.toLowerCase() + '</button><button type="button" class="btn btn-sm" data-act="update" hidden>Update style everywhere</button><button type="button" class="btn btn-sm" data-act="detach" hidden>Detach</button></div>' +
        '<div class="xp-design-row" data-act="name" hidden><input type="text" aria-label="Style name" placeholder="Style name" maxlength="40"><button type="button" class="btn btn-sm" data-act="save">Save</button></div>' +
        '<p class="xp-note" data-act="say"></p></div>');
      var sel = row.querySelector('select'), say = row.querySelector('[data-act="say"]');
      function value() { l = global.LEStudio.L(l.id) || l; return k === 'fillStyle' ? hex(l.fill && l.fill.color, '#7457f0') : k === 'colorStyle' ? hex(l.color, '#17131f') : S.textOf(l); }
      function paint() {
        var list = S.list(kind), cur = l[k] || '';
        sel.innerHTML = '<option value="">None</option>' + list.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
        sel.value = cur;
        var linked = !!(cur && S.get(kind, cur));
        row.querySelector('[data-act="update"]').hidden = !linked;
        row.querySelector('[data-act="detach"]').hidden = !linked;
        say.textContent = linked ? 'Linked: change the style and every layer using it changes too.' : 'Styles live in your brand kit, so every design can use them.';
      }
      S.ready().then(paint);
      sel.addEventListener('change', function () { if (sel.value) S.link(l.id, k, sel.value); else S.unlink(l.id, k); });
      row.querySelector('[data-act="new"]').addEventListener('click', function () { var n = row.querySelector('[data-act="name"]'); n.hidden = false; n.querySelector('input').focus(); });
      function saveNew() {
        var name = row.querySelector('[data-act="name"] input').value.trim() || (kind === 'text' ? 'Text style' : 'Colour');
        var o = kind === 'text' ? Object.assign({ name: name }, value()) : { name: name, value: value() };
        S.add(kind, o).then(function (id) { S.link(l.id, k, id); });
      }
      row.querySelector('[data-act="save"]').addEventListener('click', saveNew);
      row.querySelector('[data-act="name"] input').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } });
      row.querySelector('[data-act="update"]').addEventListener('click', function () {
        var cur = global.LEStudio.L(l.id) || l; l = cur;
        S.update(kind, l[k], kind === 'text' ? value() : { value: value() }).then(function (n) { global.LEStudio.toast('Style updated' + (n ? ' on ' + n + ' more layer' + (n === 1 ? '' : 's') : '') + '.'); });
      });
      row.querySelector('[data-act="detach"]').addEventListener('click', function () { S.unlink(l.id, k); });
      return row;
    }
    /* X, Y, W, H for one layer or the whole selection. Fields take maths: 120+40, *2, 50%. */
    function geometry(ids) {
      var P = X.precision; if (!P) return h('<span></span>');
      var c = global.LEStudio, b = P.box(ids) || { x: 0, y: 0, w: 0, h: 0 };
      var g = h('<div class="xp-geo" data-xp-geo><h4 class="xp-subhead">Position and size</h4><div class="xp-geo-grid"></div><p class="xp-note">Fields take maths: 120+40, *2 or 50%. Press Enter to apply.</p></div>');
      var grid = g.querySelector('.xp-geo-grid');
      [['x', 'X'], ['y', 'Y'], ['w', 'W'], ['h', 'H']].forEach(function (f) {
        var row = h('<label class="xp-design-row"><span>' + f[1] + '</span><input type="text" inputmode="decimal" data-geo="' + f[0] + '" aria-label="' + (f[0] === 'w' ? 'Width' : f[0] === 'h' ? 'Height' : f[1] + ' position') + '" value="' + (Math.round(b[f[0]] * 10) / 10) + '"></label>');
        var inp = row.querySelector('input');
        function apply() {
          var cur = P.box(ids); if (!cur) return;
          var v = X.calc(inp.value, Math.round(cur[f[0]] * 10) / 10);
          if (v == null || ((f[0] === 'w' || f[0] === 'h') && v < 1)) { inp.value = Math.round(cur[f[0]] * 10) / 10; c.toast('That is not a number this field can use.'); return; }
          var o = {}; o[f[0]] = v; P.setBox(ids, o);
          inp.value = Math.round(v * 10) / 10;
        }
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply(); } });
        inp.addEventListener('change', apply);
        grid.appendChild(row);
      });
      return g;
    }
    function distributeBlock(ids) {
      var P = X.precision, g = h('<div class="xp-dist"><h4 class="xp-subhead">Spacing</h4></div>');
      [['h', 'Across'], ['v', 'Down']].forEach(function (ax) {
        var now = P.gapOf(ids, ax[0]);
        var row = h('<div class="xp-design-row"><span>Gap ' + ax[1].toLowerCase() + '</span><input type="text" inputmode="decimal" data-gap="' + ax[0] + '" aria-label="Gap ' + ax[1].toLowerCase() + '" value="' + (now == null ? '' : now) + '" placeholder="Mixed"><button type="button" class="btn btn-sm" data-xp-space="' + ax[0] + '">Space ' + ax[1].toLowerCase() + '</button></div>');
        var inp = row.querySelector('input');
        function go() { var v = X.calc(inp.value, P.gapOf(ids, ax[0]) || 0); if (v == null) v = 0; P.distribute(ids, ax[0], v); inp.value = v; }
        row.querySelector('button').addEventListener('click', go);
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        g.appendChild(row);
      });
      g.appendChild(h('<p class="xp-note">Puts the same gap between neighbours, keeping the first one where it is. Hold Alt over a layer to see distances.</p>'));
      return g;
    }
    function head(t) { return h('<h4 class="xp-subhead">' + esc(t) + '</h4>'); }
    /* A row of labelled buttons; value is the pressed one. */
    function choice(label, opts, val, on) {
      var g = h('<span class="xp-design-row" role="group" aria-label="' + esc(label) + '"><span>' + esc(label) + '</span></span>');
      opts.forEach(function (o) {
        var b = h('<button type="button" class="btn btn-sm" data-v="' + esc(o[0]) + '" aria-pressed="' + (o[0] === val) + '">' + esc(o[1]) + '</button>');
        b.addEventListener('click', function () { [].forEach.call(g.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); on(o[0]); });
        g.appendChild(b);
      });
      return g;
    }
    /* Alpha of #RRGGBBAA or rgba(); 1 otherwise. */
    function alphaOf(c) {
      c = String(c || '');
      var m = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(c); if (m) return Math.round(parseInt(m[1], 16) / 2.55) / 100;
      m = /rgba\([^)]*,\s*([\d.]+)\s*\)/i.exec(c); if (m) return Math.max(0, Math.min(1, +m[1]));
      return 1;
    }
    function withAlpha(hx, a) { return a >= 1 ? hx : hx + ('0' + Math.round(a * 255).toString(16)).slice(-2); }
    function entriesIn(sec, list) { var d = secDefs[sec] || X.sectionTypes(sec); return (list || X.doc.fx(targetId)).filter(function (e) { return d.indexOf(e.type) >= 0; }); }
    function sig() {
      var l = targetId && X.doc.layer(targetId);
      return (targetId || '') + '|' + X.defs().length + '|' + (l && l.fx ? l.fx.map(function (e) { return e.id + e.type; }).join(',') : '') + '|' + (X.doc.mask(l) ? 1 : 0);
    }
    function headState(sec, list) {
      var s = secEls[sec]; if (!s) return;
      var es = entriesIn(sec, list);
      var any = es.length > 0, off = any && es.every(function (e) { return e.on === false; });
      s.classList.toggle('is-used', any);
      s.classList.toggle('is-off', off);
      var eye = s.querySelector('[data-act="eye"]');
      eye.disabled = !any; eye.setAttribute('aria-pressed', off ? 'false' : 'true');
      eye.innerHTML = X.ic(off ? 'eyeOff' : 'eye');
      eye.setAttribute('aria-label', (off ? 'Turn on ' : 'Turn off ') + sec);
      s.querySelector('[data-act="reset"]').disabled = !any;
    }
    /* ---------- Cards ---------- */
    function nameOf(d) { return d.name || d.id; }
    function entryKey(type, list) { var l = list || X.doc.fx(targetId); for (var i = 0; i < l.length; i++) if (l[i].type === type) return JSON.stringify(l[i]); return ''; }
    function cardDefault(d, n) { return n <= 2 || !!X.doc.firstOfType(targetId, d.id); }
    /* A binding that remembers the effect as recently used when a change is committed. */
    function binding(d) {
      var B = bindFirst(d, target), w = B.writeMany;
      B.writeMany = function (o, key, live) { if (!live) I.touch(d.id); return w.call(B, o, key, live); };
      return B;
    }
    function cardEl(d, n) {
      var sum = I.summary(d), fav = I.isFav(d.id), nm = esc(nameOf(d));
      var c = h('<article class="xp-card" data-card="' + esc(d.id) + '" data-le-help="expert.fx.' + esc(d.id) + '">' +
        '<div class="xp-card-head"><button type="button" class="xp-card-tog" aria-expanded="false"><span class="xp-card-ic">' + ic(I.iconOf(d)) + '</span><span class="xp-card-txt"><strong>' + nm + '</strong>' + (sum ? '<small>' + esc(sum) + '</small>' : '') + '</span><span class="xp-card-on">On</span>' + ic('chev', 'xp-chev') + '</button>' +
        '<span class="xp-card-acts"><button type="button" class="xp-ib" data-act="on" aria-pressed="true" aria-label="Turn off ' + nm + '" title="Turn off" hidden>' + ic('eye') + '</button>' +
        '<button type="button" class="xp-ib" data-act="remove" aria-label="Remove ' + nm + ' from this layer" title="Remove from this layer" hidden>' + ic('reset') + '</button>' +
        '<button type="button" class="xp-ib xp-card-fav" data-act="fav" aria-pressed="' + fav + '" aria-label="Favourite: ' + nm + '" title="' + (fav ? 'Remove from favourites' : 'Add to favourites') + '">' + ic(fav ? 'starFill' : 'star') + '</button></span></div>' +
        '<div class="xp-card-body" hidden></div></article>');
      c._open = cardOpen[d.id] != null ? !!cardOpen[d.id] : cardDefault(d, n);
      c._auto = cardOpen[d.id] == null;
      c.querySelector('.xp-card-tog').addEventListener('click', function () { setCardOpen(d.id, !c._open, true); });
      c.querySelector('[data-act="fav"]').addEventListener('click', function () { I.setFav(d.id, !I.isFav(d.id)); });
      c.querySelector('[data-act="on"]').addEventListener('click', function () {
        var e = X.doc.firstOfType(targetId, d.id); if (!e) return;
        X.doc.setEntry(targetId, e.id, { on: e.on === false }, X.gesture());
      });
      c.querySelector('[data-act="remove"]').addEventListener('click', function () {
        var e = X.doc.firstOfType(targetId, d.id); if (!e) return;
        X.doc.removeFx(targetId, e.id, X.gesture());
      });
      cards[d.id] = c;
      return c;
    }
    function favState(id) {
      var c = cards[id]; if (!c) return;
      var on = I.isFav(id), b = c.querySelector('[data-act="fav"]');
      c.classList.toggle('is-fav', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('title', on ? 'Remove from favourites' : 'Add to favourites');
      b.innerHTML = ic(on ? 'starFill' : 'star');
    }
    function cardState(id, list) {
      var c = cards[id]; if (!c) return;
      var e = null; (list || X.doc.fx(targetId)).some(function (x) { if (x.type === id) { e = x; return true; } return false; });
      var was = c.classList.contains('is-on');
      c.classList.toggle('is-on', !!e);
      c.classList.toggle('is-off', !!e && e.on === false);
      var eye = c.querySelector('[data-act="on"]'), rm = c.querySelector('[data-act="remove"]'), nm = nameOf(X.def(id) || { id: id });
      eye.hidden = rm.hidden = !e;
      if (e) { eye.setAttribute('aria-pressed', e.on === false ? 'false' : 'true'); eye.innerHTML = ic(e.on === false ? 'eyeOff' : 'eye'); eye.setAttribute('aria-label', (e.on === false ? 'Turn on ' : 'Turn off ') + nm); eye.title = e.on === false ? 'Turn on' : 'Turn off'; }
      /* A card the person never opened or closed by hand opens when its effect is added (the add-effect list, an agent). */
      if (e && !was && c._auto && !c._open) setCardOpen(id, true, false);
    }
    function setCardOpen(id, on, byHand) {
      var c = cards[id]; if (!c) return;
      c._open = !!on;
      if (byHand) { c._auto = false; cardOpen[id] = !!on; X.lsSet('le-expert-cards', cardOpen); }
      var sec = c._sec;
      if (sec) place(sec);
      if (on && byHand) { I.touch(id); var p = c.querySelector('.xp-card-body'); if (p) X.idle(function () { c.scrollIntoView({ block: 'nearest', behavior: X.reduced() ? 'auto' : 'smooth' }); }, 120); }
    }
    /* Open cards first (full width), then the tiles; past TILE_LIMIT tiles the rest wait in a fold. */
    function place(sec) {
      var s = secEls[sec]; if (!s || !s._cards) return;
      var openBox = s.querySelector('.xp-cards-open'), grid = s.querySelector('.xp-tiles-main'), fold = s.querySelector('.xp-more'), more = fold.querySelector('.xp-tiles');
      var n = 0, inFold = 0, hot = false;
      s._cards.forEach(function (d) {
        var c = cards[d.id]; if (!c) return;
        var o = c._open;
        c.classList.toggle('is-open', o);
        c.querySelector('.xp-card-tog').setAttribute('aria-expanded', o ? 'true' : 'false');
        c.querySelector('.xp-card-body').hidden = !o;
        if (o) openBox.appendChild(c);
        else if (n++ < TILE_LIMIT) grid.appendChild(c);
        else { more.appendChild(c); inFold++; if (c.classList.contains('is-on')) hot = true; }
      });
      fold.hidden = !inFold;
      fold.querySelector('.xp-more-n').textContent = String(inFold);
      if (hot) fold.open = true;
      grid.hidden = !grid.children.length;
      openBox.hidden = !openBox.children.length;
    }
    function buildBody(sec) {
      var s = secEls[sec], body = s.querySelector('.xp-sec-body');
      (built[sec] || []).forEach(function (b) { b.panel.destroy(); });
      body.innerHTML = '<div class="xp-cards-open"></div><div class="xp-tiles xp-tiles-main"></div><details class="le-fold xp-more" data-le-fold="xp-more-' + esc(norm(sec).replace(/[^a-z0-9]+/g, '-')) + '"><summary>More in ' + esc(sec) + ' <b class="xp-more-n"></b></summary><div class="xp-tiles"></div></details>';
      built[sec] = [];
      var ids = secDefs[sec] || [], list = ids.map(function (id) { return X.def(id); }).filter(Boolean);
      s._cards = list;
      var l = X.doc.fx(targetId);
      list.forEach(function (d) {
        var c = cardEl(d, list.length);
        c._sec = sec;
        var p = build(d, binding(d));
        c.querySelector('.xp-card-body').appendChild(p.el);
        built[sec].push({ def: d, panel: p, key: entryKey(d.id, l) });
        favState(d.id);
        cardState(d.id, l);
      });
      place(sec);
    }
    function toggle(sec, on, soloClick) {
      if (soloClick) { solo = !(solo && open[sec]); X.lsSet('le-expert-solo', solo); }
      if (solo && on) Object.keys(secEls).forEach(function (k) { if (k !== sec && open[k]) setOpen(k, false); });
      setOpen(sec, on);
      X.lsSet('le-expert-open', open);
    }
    function setOpen(sec, on) {
      open[sec] = on;
      var s = secEls[sec]; if (!s) return;
      s.classList.toggle('is-open', on);
      s.querySelector('.xp-sec-tog').setAttribute('aria-expanded', on ? 'true' : 'false');
      s.querySelector('.xp-sec-body').hidden = !on;
      if (on && sec === 'Mask' && !s._mask) buildMask(s);
      else if (on && !built[sec]) buildBody(sec);
    }
    /* ---------- Categories, pages, header ---------- */
    function scroller() { var n = el.parentNode; while (n && n !== document.body) { var o = getComputedStyle(n).overflowY; if (o === 'auto' || o === 'scroll') return n; n = n.parentNode; } return null; }
    function pageId(id) { return 'xp-pg-' + devN + '-' + id; }
    function catOfSec(sec) { for (var i = 0; i < catList.length; i++) if ((catList[i].sections || []).indexOf(sec) >= 0) return catList[i].id; return null; }
    function buildNav() {
      navHost.innerHTML = '';
      if (!opts.rail) navHost.parentNode.hidden = !catList.length;
      catList.forEach(function (c) {
        var b = h('<button type="button" class="xp-cat" role="tab" id="xp-tab-' + devN + '-' + esc(c.id) + '" data-cat="' + esc(c.id) + '" aria-selected="false" aria-controls="' + pageId(c.id) + '" data-le-help="expert.cat.' + esc(c.id) + '" title="' + esc(c.label + ': ' + c.desc) + '"><span class="xp-cat-ic">' + ic(c.icon) + '<i class="xp-cat-dot" hidden></i>' + (c.id === 'active' ? '<b class="xp-cat-n" hidden></b>' : '') + '</span><span class="xp-cat-lb">' + esc(c.label) + '</span></button>');
        b.addEventListener('click', function () { setCat(c.id, true); });
        navHost.appendChild(b);
      });
    }
    function navKeys(e) {
      var keys = opts.rail ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
      var i = keys.indexOf(e.key), all = [].slice.call(navHost.querySelectorAll('.xp-cat'));
      if ((i < 0 && e.key !== 'Home' && e.key !== 'End') || !all.length) return;
      e.preventDefault(); e.stopPropagation();
      var at = all.indexOf(document.activeElement), n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : X.clamp(at + (i ? 1 : -1), 0, all.length - 1);
      all[n].focus(); all[n].click();
    }
    navHost.addEventListener('keydown', navKeys);
    function paintNav(list) {
      list = list || (targetId ? X.doc.fx(targetId) : []);
      var on = {};
      list.forEach(function (e) { var d = X.def(e.type); if (d) on[I.catOf(d).id] = true; });
      var l = targetId && X.doc.layer(targetId); if (X.doc.mask(l)) on.mask = true;
      [].forEach.call(navHost.querySelectorAll('.xp-cat'), function (b) {
        var id = b.getAttribute('data-cat'), sel = id === cat && !query;
        b.setAttribute('aria-selected', sel ? 'true' : 'false');
        b.tabIndex = sel || (query && id === cat) ? 0 : -1;
        b.classList.toggle('has-on', !!on[id]);
        b.querySelector('.xp-cat-dot').hidden = !on[id];
        var n = b.querySelector('.xp-cat-n'); if (n) { n.hidden = !list.length; n.textContent = String(list.length); b.setAttribute('aria-label', 'Active: ' + list.length + (list.length === 1 ? ' effect' : ' effects')); }
      });
    }
    function paintHead() {
      var c = I.cat(cat) || { label: 'Develop', icon: 'develop', desc: '' };
      var l = targetId && X.doc.layer(targetId);
      el.querySelector('.xp-insp-ic').innerHTML = ic(query ? 'search' : c.icon);
      el.querySelector('.xp-insp-title').textContent = query ? 'Search' : c.label;
      el.querySelector('.xp-insp-eyebrow').textContent = l ? (l.type === 'adjust' ? 'Adjustment layer' : 'Develop') + ' · ' + (l.name || (l.type === 'image' ? 'Photo' : 'Layer')) : 'Develop';
      var meta = '';
      if (!query && c.n) { var nOn = 0; X.doc.fx(targetId).forEach(function (e) { var d = X.def(e.type); if (d && I.catOf(d).id === c.id) nOn++; }); meta = ' ' + c.n + (c.n === 1 ? ' effect.' : ' effects.'); void nOn; }
      el.querySelector('.xp-insp-desc').textContent = query ? 'Effects, categories and tools that match.' : (c.desc || '') + meta;
      el.setAttribute('data-cat', cat);
      measureHead();
    }
    /* The header stays at the top while the page scrolls, but only its search row: the title and the description scroll away. */
    function measureHead() { var s = el.querySelector('.xp-insp-search'); if (s && s.offsetParent) el.style.setProperty('--xp-head-off', Math.max(0, s.offsetTop - 12) + 'px'); }
    function setCat(id, byHand) {
      if (!I.cat(id) || (!pages[id] && targetId)) id = pages.light ? 'light' : (catList[1] || catList[0] || { id: 'home' }).id;
      cat = id;
      X.lsSet('le-expert-cat', id);
      if (byHand && query) clearSearch();
      Object.keys(pages).forEach(function (k) { pages[k].hidden = k !== id; });
      paintNav(); paintHead();
      var c = I.cat(id);
      if (id === 'home') renderHome();
      else if (id === 'active') renderStack();
      else if (id === 'history') renderHistory();
      else if (c && targetId) (c.sections || []).forEach(function (sec) { if (secEls[sec] && open[sec] !== false && !secEls[sec].classList.contains('is-open')) setOpen(sec, true); });
      if (byHand) { var sc = scroller(); if (sc) sc.scrollTop = 0; }
      if (!opts.rail) { var chip = navHost.querySelector('[aria-selected="true"]'); if (chip && navHost.scrollWidth > navHost.clientWidth) navHost.scrollLeft = Math.max(0, chip.offsetLeft - navHost.offsetLeft - 16); }
      X.emit('inspector-cat', id);
    }
    function shortcut(d, extra) {
      var c = I.cat(I.catOf(d).id), on = targetId && X.doc.firstOfType(targetId, d.id);
      return '<button type="button" class="xp-short' + (on ? ' is-on' : '') + '" data-go="' + esc(d.id) + '" data-le-help="expert.fx.' + esc(d.id) + '"><span class="xp-card-ic">' + ic(I.iconOf(d)) + '</span><span class="xp-card-txt"><strong>' + esc(nameOf(d)) + '</strong><small>' + esc(extra || (c ? c.label : d.section)) + '</small></span>' + (on ? '<span class="xp-card-on">On</span>' : '') + '</button>';
    }
    function homeBlock(title, iconName, body, help) {
      return '<section class="xp-hsec"' + (help ? ' data-le-help="' + help + '"' : '') + '><h3 class="xp-hsec-t">' + ic(iconName) + '<span>' + esc(title) + '</span></h3>' + body + '</section>';
    }
    function renderHome() {
      var p = pages.home; if (!p) return;
      var favs = I.favs(), rec = I.recent(), list = targetId ? X.doc.fx(targetId) : [];
      var html = list.length ? homeBlock('On this layer', 'stack', stackHtml(list)) : '';
      html += homeBlock('Favourites', 'star', favs.length ? '<div class="xp-shorts">' + favs.map(function (d) { return shortcut(d); }).join('') + '</div>' : '<p class="xp-hint">Star an effect on its card to keep it here.</p>', 'expert.favourites');
      html += homeBlock('Recently used', 'history', rec.length ? '<div class="xp-shorts">' + rec.map(function (d) { return shortcut(d); }).join('') + '</div>' : '<p class="xp-hint">Effects you adjust appear here.</p>', 'expert.recent');
      var cc = catList.filter(function (c) { return !c.virtual && (c.n || c.id === 'mask'); }).map(function (c) {
        var nOn = 0; list.forEach(function (e) { var d = X.def(e.type); if (d && I.catOf(d).id === c.id) nOn++; });
        var meta = c.id === 'mask' ? (X.doc.mask(X.doc.layer(targetId)) ? 'Mask on' : 'No mask yet') : c.n + (c.n === 1 ? ' effect' : ' effects') + (nOn ? ' · ' + nOn + ' on' : '');
        return '<button type="button" class="xp-catcard' + (nOn ? ' is-on' : '') + '" data-gocat="' + esc(c.id) + '" data-le-help="expert.cat.' + esc(c.id) + '"><span class="xp-catcard-ic">' + ic(c.icon) + '</span><strong>' + esc(c.label) + '</strong><small>' + esc(c.desc) + '</small><em>' + esc(meta) + '</em></button>';
      }).join('');
      html += homeBlock('Categories', 'grid', '<div class="xp-catcards">' + cc + '</div>');
      p.innerHTML = html;
    }
    function renderHistory() {
      var p = pages.history; if (!p) return;
      var c = global.LEStudio, sc = c && c.scene, hst = I.history(sc);
      var html = '<div class="xp-hist-bar"><button type="button" class="btn btn-sm" data-hist="undo"' + (sc && sc.canUndo() ? '' : ' disabled') + '>' + ic('reset') + '<span>Undo</span></button><button type="button" class="btn btn-sm" data-hist="redo"' + (sc && sc.canRedo() ? '' : ' disabled') + '><span>Redo</span></button><span class="xp-hist-n">' + Math.max(0, hst.steps.length - 1) + ' steps</span></div><ol class="xp-hist" aria-label="Steps">';
      hst.steps.forEach(function (s) {
        html += '<li><button type="button" class="xp-hist-step' + (s.future ? ' is-future' : '') + (s.i === hst.cur ? ' is-cur' : '') + '" data-step="' + s.i + '"' + (s.i === hst.cur ? ' aria-current="step"' : '') + '><span class="xp-hist-ic">' + ic(s.icon || 'develop') + '</span><span class="xp-card-txt"><strong>' + esc(s.label) + '</strong>' + (s.sub ? '<small>' + esc(s.sub) + '</small>' : '') + '</span></button></li>';
      });
      p.innerHTML = html + '</ol>' + (hst.steps.length < 2 ? '<p class="xp-hint">Nothing changed yet. Each edit you make is listed here.</p>' : '');
      var cur = p.querySelector('.is-cur'); if (cur && !p.hidden) cur.scrollIntoView({ block: 'nearest' });
    }
    secsHost.addEventListener('click', function (e) {
      var go = e.target.closest('[data-go]'), gc = e.target.closest('[data-gocat]'), st = e.target.closest('[data-step]'), hb = e.target.closest('[data-hist]');
      var sc = global.LEStudio && global.LEStudio.scene;
      if (go) reveal(go.getAttribute('data-go'), true);
      else if (gc) setCat(gc.getAttribute('data-gocat'), true);
      else if (st && sc) I.goTo(sc, +st.getAttribute('data-step'));
      else if (hb && sc) { if (hb.getAttribute('data-hist') === 'undo') sc.undo(); else sc.redo(); }
    });

    /* ---------- Active stack ----------
       This layer's effects in the order they run, with switches, reorder and remove. It has its own category (Active, with a
       count on the rail) and leads the Overview; it never sits above the cards, so adding the first effect by dragging a
       slider never moves the slider. */
    function stackHtml(list) {
      return '<ol class="xp-stack-list" aria-label="Effects on this layer, first runs first" data-le-help="expert.stack">' + (list.length ? list.map(function (e, i) {
        var d = X.def(e.type) || { id: e.type, name: e.type }, c = I.cat(I.catOf(d).id), nm = esc(nameOf(d));
        return '<li class="xp-stk' + (e.on === false ? ' is-off' : '') + '" data-fx="' + esc(e.id) + '" data-type="' + esc(e.type) + '">' +
          '<span class="xp-stk-i" aria-hidden="true">' + (i + 1) + '</span>' +
          '<label class="xp-fx-on" title="On or off"><input type="checkbox"' + (e.on === false ? '' : ' checked') + ' aria-label="' + nm + ' on"><i></i></label>' +
          '<button type="button" class="xp-stk-name" data-act="go" title="Show its settings"><span class="xp-stk-ic">' + ic(I.iconOf(d)) + '</span><span class="xp-card-txt"><strong>' + nm + '</strong><small>' + esc(c ? c.label : d.section || '') + (e.mask ? ' · masked' : '') + '</small></span></button>' +
          '<button type="button" class="xp-ib" data-act="up" aria-label="Move ' + nm + ' up" title="Move up (Alt ↑)"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button>' +
          '<button type="button" class="xp-ib" data-act="down" aria-label="Move ' + nm + ' down" title="Move down (Alt ↓)"' + (i === list.length - 1 ? ' disabled' : '') + '>' + ic('down') + '</button>' +
          '<button type="button" class="xp-ib" data-act="del" aria-label="Remove ' + nm + '" title="Remove">' + ic('x') + '</button></li>';
      }).join('') : '<li class="xp-stk-empty">No effects on this layer yet. Open a card in any category and move a slider to add one.</li>') + '</ol>';
    }
    function renderStack(list) {
      var p = pages.active; if (!p || !targetId) return;
      list = list || X.doc.fx(targetId);
      p.innerHTML = '<div class="xp-stack">' + stackHtml(list) + '</div>' + (list.length > 1 ? '<p class="xp-hint">Effects run from the top down. Alt ↑ and Alt ↓ move the focused one.</p>' : '');
    }
    function move(fxId, by, keepFocus) {
      var list = X.doc.fx(targetId), i = -1;
      list.forEach(function (e, k) { if (e.id === fxId) i = k; });
      if (i < 0 || i + by < 0 || i + by >= list.length) return;
      X.doc.moveFx(targetId, fxId, i + by, X.gesture());
      if (keepFocus) setTimeout(function () { sync(); var r = secsHost.querySelector('.xp-page:not([hidden]) [data-fx="' + fxId + '"] .xp-stk-name'); if (r) r.focus(); }, 0);
    }
    secsHost.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'), r = e.target.closest('.xp-stk[data-fx]');
      if (!b || !r) return;
      var id = r.getAttribute('data-fx'), a = b.getAttribute('data-act');
      if (a === 'go') { reveal(r.getAttribute('data-type'), false); X.emit('fx-select', { layerId: targetId, type: r.getAttribute('data-type'), fxId: id }); }
      else if (a === 'up' || a === 'down') move(id, a === 'up' ? -1 : 1, true);
      else if (a === 'del') X.doc.removeFx(targetId, id, X.gesture());
    });
    secsHost.addEventListener('change', function (e) {
      var r = e.target.closest('.xp-stk[data-fx]'); if (!r || !e.target.matches('input')) return;
      X.doc.setEntry(targetId, r.getAttribute('data-fx'), { on: e.target.checked }, X.gesture());
    });
    secsHost.addEventListener('keydown', function (e) {
      var r = e.target.closest('.xp-stk[data-fx]'); if (!r || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault(); e.stopPropagation();
      move(r.getAttribute('data-fx'), e.key === 'ArrowUp' ? -1 : 1, true);
    });
    /* ---------- Search ---------- */
    var found = [];
    function clearSearch() { search.value = ''; query = ''; renderResults(); }
    function renderResults() {
      var q = query;
      el.classList.toggle('is-searching', !!q);
      results.hidden = !q;
      secsHost.hidden = !!q;
      paintNav(); paintHead();
      if (!q) { found = []; results.innerHTML = ''; return; }
      found = X.fxSearch(q);
      var cs = catList.filter(function (c) { return norm(c.label).indexOf(norm(q)) === 0 || norm(c.id) === norm(q); });
      var html = '';
      if (cs.length) html += '<div class="xp-res-cats">' + cs.map(function (c) { return '<button type="button" class="xp-chip" data-gocat="' + esc(c.id) + '">' + ic(c.icon) + '<span>' + esc(c.label) + '</span></button>'; }).join('') + '</div>';
      html += '<p class="xp-res-n" role="status">' + (found.length ? found.length + (found.length === 1 ? ' effect' : ' effects') : 'No effect matches “' + esc(q) + '”.') + '</p>';
      html += '<div class="xp-shorts xp-res-list">' + found.slice(0, 60).map(function (d) { var c = I.cat(I.catOf(d).id); return shortcut(d, (c ? c.label : d.section) + (I.summary(d) ? ' · ' + I.summary(d) : '')); }).join('') + '</div>';
      results.innerHTML = html;
    }
    results.addEventListener('click', function (e) {
      var go = e.target.closest('[data-go]'), gc = e.target.closest('[data-gocat]');
      if (go) reveal(go.getAttribute('data-go'), true);
      else if (gc) setCat(gc.getAttribute('data-gocat'), true);
    });
    results.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var all = [].slice.call(results.querySelectorAll('button')), i = all.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'ArrowUp' && i === 0) { search.focus(); return; }
      var n = all[X.clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, all.length - 1)]; if (n) n.focus();
    });
    search.addEventListener('input', function () { query = search.value.trim(); renderResults(); });
    search.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); if (found[0]) reveal(found[0].id, true); }
      else if (e.key === 'Escape') { if (search.value) { e.preventDefault(); clearSearch(); } else search.blur(); }
      else if (e.key === 'ArrowDown') { var f = results.querySelector('button'); if (f) { e.preventDefault(); f.focus(); } }
    });

    /* Bring an effect's card forward: its category, its section open, the card open, scrolled to and flashed. */
    function reveal(id, focus) {
      var d = X.def(id); if (!d || !targetId) return false;
      var sec = I.secOf(d), cid = catOfSec(sec);
      if (query) clearSearch();
      if (cid && cid !== cat) setCat(cid);
      if (!secEls[sec]) return false;
      if (!secEls[sec].classList.contains('is-open')) toggle(sec, true, false);
      var c = cards[id]; if (!c) return false;
      if (!c._open) setCardOpen(id, true, false);
      c.scrollIntoView({ block: 'start', behavior: X.reduced() ? 'auto' : 'smooth' });
      c.classList.remove('is-flash'); void c.offsetWidth; c.classList.add('is-flash');
      setTimeout(function () { c.classList.remove('is-flash'); }, 1200);
      if (focus) c.querySelector('.xp-card-tog').focus({ preventScroll: true });
      return true;
    }

    /* ---------- Render ---------- */
    var defsN = -1, renderedReal = false;
    function buildSec(sec, page, l) {
      var isMask = sec === 'Mask', n = (secDefs[sec] || []).length;
      var s = h('<section class="xp-sec" data-sec="' + esc(sec) + '"><div class="xp-sec-head"><button type="button" class="xp-sec-tog" aria-expanded="false" title="' + esc(X.say('Alt-click: show only this section', 'Show or hide')) + '">' + ic('chev', 'xp-chev') + '<span>' + esc(isMask ? 'Layer mask' : sec) + '</span>' + (isMask ? '' : '<small class="xp-sec-n">' + n + '</small>') + '</button>' +
        (isMask ? '' : '<button type="button" class="xp-ib" data-act="eye" aria-pressed="true">' + ic('eye') + '</button><button type="button" class="xp-ib" data-act="reset" aria-label="Reset ' + esc(sec) + '" title="Reset ' + esc(sec) + '">' + ic('reset') + '</button>') +
        '</div><div class="xp-sec-body" hidden></div></section>');
      secEls[sec] = s;
      s.querySelector('.xp-sec-tog').addEventListener('click', function (e) { toggle(sec, !s.classList.contains('is-open'), e.altKey); });
      if (!isMask) {
        s.querySelector('[data-act="eye"]').addEventListener('click', function () {
          var es = entriesIn(sec); if (!es.length) return;
          var turnOn = es.every(function (e) { return e.on === false; });
          var list = X.clone(X.doc.fx(targetId)); var ids = es.map(function (e) { return e.id; });
          list.forEach(function (e) { if (ids.indexOf(e.id) >= 0) e.on = turnOn; });
          X.doc.setFx(targetId, list, X.gesture());
        });
        s.querySelector('[data-act="reset"]').addEventListener('click', function () {
          var ids = entriesIn(sec).map(function (e) { return e.id; });
          X.doc.setFx(targetId, X.doc.fx(targetId).filter(function (e) { return ids.indexOf(e.id) < 0; }), X.gesture());
        });
        headState(sec);
      } else {
        s.classList.toggle('is-used', !!X.doc.mask(l));
        built[sec] = [];
      }
      page.appendChild(s);
    }
    function render() {
      Object.keys(built).forEach(function (k) { built[k].forEach(function (b) { b.panel.destroy(); }); });
      built = {}; secEls = {}; cards = {}; pages = {}; secDefs = {};
      secsHost.innerHTML = '';
      tgt.innerHTML = '';
      el.querySelector('.xp-insp-acts').innerHTML = '';
      var defs = X.defs();
      defsN = defs.length; renderedReal = X.isReal();
      catList = I.cats();
      buildNav();
      var l = targetId && X.doc.layer(targetId);
      el.classList.toggle('is-empty', !l);
      if (!l && designId && designId.indexOf('multi:') === 0) { renderMulti(designId.slice(6).split(',')); lastSig = sig(); return; }
      if (!l && designId && global.LEStudio.L(designId)) { renderDesign(global.LEStudio.L(designId)); lastSig = sig(); return; }
      if (!l) {
        var c = global.LEStudio;
        tgt.appendChild(h('<div class="xp-empty"><strong>' + (c && c.S && c.S.project ? 'Select a photo or an adjustment layer' : 'Open a photo to start') + '</strong><p>' + esc(c && c.S && c.S.project ? 'Develop settings apply to photos, groups and adjustment layers.' : 'The develop panel, masks and scopes work on the photo you open.') + '</p></div>'));
        if (c && c.pickFiles) {
          var add = h('<button type="button" class="btn btn-sm" data-xp-add-photo>' + ic('image') + '<span>Add a photo</span></button>');
          add.addEventListener('click', function () { c.pickFiles('add'); });
          tgt.firstChild.appendChild(add);
        }
        if (c && c.S && c.S.project) {
          var b = h('<button type="button" class="btn btn-sm">' + ic('adjust') + '<span>New adjustment layer</span></button>');
          b.addEventListener('click', function () { if (X.layers && X.layers.addAdjustMenu) X.layers.addAdjustMenu(b); });
          tgt.firstChild.appendChild(b);
        }
        paintNav(); paintHead();
        lastSig = sig();
        return;
      }
      /* Recipes 2.0: this photo's effect stack as a shareable recipe (LEStudioRecipes.saveLook in le-studio-recipes.js). */
      if (l.type === 'image' && global.LE && global.LE.modules && global.LEStudio) {
        var sv = h('<button type="button" class="xp-ib xp-save-look" data-xp-save-look aria-label="Save look as a recipe" title="Save look as a recipe" data-le-help="expert.save-look">' + ic('save') + '</button>');
        sv.addEventListener('click', function () { global.LE.modules.need('recipes').then(function () { global.LEStudioRecipes.saveLook(global.LEStudio, targetId); }, function () {}); });
        el.querySelector('.xp-insp-acts').appendChild(sv);
      }
      if (!defs.length) tgt.appendChild(h('<p class="xp-note">The effect library is not loaded on this device yet.</p>'));
      defs.forEach(function (d) { var s = I.secOf(d); (secDefs[s] = secDefs[s] || []).push(d.id); });
      catList.forEach(function (c) {
        var p = h('<div class="xp-page" role="tabpanel" id="' + pageId(c.id) + '" aria-labelledby="xp-tab-' + devN + '-' + esc(c.id) + '" data-cat="' + esc(c.id) + '" hidden></div>');
        pages[c.id] = p;
        secsHost.appendChild(p);
        if (c.virtual) return;
        (c.sections || []).forEach(function (sec) { if (sec === 'Mask' || (secDefs[sec] || []).length) buildSec(sec, p, l); });
        if (!p.children.length) p.appendChild(h('<p class="xp-hint">Nothing in ' + esc(c.label) + ' on this device yet.</p>'));
      });
      renderStack();
      setCat(cat);
      lastSig = sig();
    }
    function buildMask(s) {
      if (s._mask) { s._mask.destroy(); }
      var body = s.querySelector('.xp-sec-body'); body.innerHTML = '';
      var id = targetId;
      s._mask = C.create('mask', {
        label: 'Layer mask', value: X.doc.mask(X.doc.layer(id)), layerId: function () { return id; }, fxId: null,
        sample: function () { return null; },
        onInput: function (m, k) { X.doc.setMask(id, null, m, k); },
        onCommit: function (m, k) { X.doc.setMask(id, null, m, k); },
        onPaint: function (i, erase) { X.emit('paint-mask', { layerId: id, fxId: null, part: i, erase: erase }); }
      });
      body.appendChild(s._mask.el);
    }
    /* Called on every document change (once per frame at most). Section heads, cards, the stack and the rail's dots update
       only when entries or their on/off state change; built controls get their values in place. */
    var lastHead = '';
    function sync() {
      var t = pickTarget(), dz = t ? null : pickDesign();
      /* A registration that arrives later (a pack of looks) rebuilds the pages, between gestures. A switch from the test mock to the
         real registry does not: the panel keeps what it built, as before. */
      var grew = renderedReal && X.isReal() && X.defs().length !== defsN && !(X.scopes && X.scopes.interactive);
      if (t !== targetId || grew || dz !== designId) { var was = targetId; targetId = t; designId = dz; render(); if (t !== was) X.emit('target-layer', t); return; }
      var l = targetId && X.doc.layer(targetId), list = (l && l.fx) || [];
      var hs = list.map(function (e) { return e.id + e.type + (e.on === false ? 0 : 1) + (e.mask ? 'm' : ''); }).join(',') + (X.doc.mask(l) ? 'm' : '');
      if (hs !== lastHead) {
        lastHead = hs;
        Object.keys(secEls).forEach(function (k) { if (k !== 'Mask') headState(k, list); });
        var ms = secEls.Mask; if (ms) ms.classList.toggle('is-used', !!X.doc.mask(l));
        Object.keys(cards).forEach(function (id) { cardState(id, list); });
        if (cat === 'active') renderStack(list);
        paintNav(list);
        if (!query) paintHead();
        if (cat === 'home') renderHome();
      }
      lastSig = sig();
      /* Only controls whose entry changed are refreshed (a drag on one slider never redraws a curve elsewhere). */
      Object.keys(built).forEach(function (k) { built[k].forEach(function (b) { var key = entryKey(b.def.id, list); if (key === b.key) return; b.key = key; b.panel.refresh(); }); });
      var m = secEls.Mask; if (m && m._mask) m._mask.set(X.doc.mask(l));
      if (cat === 'history' && !query) { clearTimeout(histSoon); histSoon = setTimeout(renderHistory, 160); }
    }
    var syncSoon = X.rafThrottle(sync);
    var offs = [
      X.on('favs', function () { Object.keys(cards).forEach(favState); if (cat === 'home') renderHome(); }),
      X.on('recent', function () { if (cat === 'home') renderHome(); }),
      X.on('fx-reveal', function (o) { if (o && o.type && (!o.layerId || o.layerId === targetId)) reveal(o.type, false); })
    ];
    var ro = global.ResizeObserver ? new ResizeObserver(function () { measureHead(); }) : null;
    if (ro) ro.observe(el.querySelector('.xp-insp-head'));
    targetId = pickTarget(); designId = targetId ? null : pickDesign();
    render();
    return {
      el: el, sync: syncSoon, syncNow: sync, target: target,
      /* Opens (or closes) a section; its category is shown first. */
      open: function (sec, on) { if (!secEls[sec]) return; var cid = catOfSec(sec); if (query) clearSearch(); if (cid && cid !== cat) setCat(cid); toggle(sec, on !== false, false); },
      isOpen: function (sec) { return !!(secEls[sec] ? secEls[sec].classList.contains('is-open') : open[sec]); },
      sections: function () { return Object.keys(secEls); },
      /* The inspector: categories, the shown one, an effect's card, search. */
      cats: function () { return catList.map(function (c) { return c.id; }); },
      cat: function (id) { if (id) setCat(id, true); return cat; },
      reveal: reveal,
      search: function (q) { search.value = q || ''; query = search.value.trim(); renderResults(); return found.map(function (d) { return d.id; }); },
      focusSearch: function () { if (el.classList.contains('is-empty')) return false; search.focus(); search.select(); return true; },
      card: function (id) { return cards[id] || null; },
      rebuild: function () { targetId = pickTarget(); designId = targetId ? null : pickDesign(); render(); },
      destroy: function () { if (ro) ro.disconnect(); offs.forEach(function (f) { f(); }); clearTimeout(histSoon); Object.keys(built).forEach(function (k) { built[k].forEach(function (b) { b.panel.destroy(); }); }); el.remove(); if (opts.rail) navHost.innerHTML = ''; navHost.removeEventListener('keydown', navKeys); }
    };
  };
})(window);

/* JustEdit studio: the text layout library in the Text panel (on demand, le-studio-lazy.js module "textlayouts").
   Data: assets/data/text-layouts.json (scripts/build-text-layouts.js), fetched the first time the Text panel opens.
   A layout is a typographic lockup in a 1000-unit box. It is inserted as ordinary, editable text and shape layers, grouped,
   centred and scaled to the page, in one undo step; colours are roles resolved against the page colour and the brand kit.
   Previews are drawn by the scene's own painter, so a card is a true miniature of what is inserted. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels;
  if (!LE || !P) return;
  var SRC = '../assets/data/text-layouts.json';
  var TL = window.LETextLayouts = { version: 1 };

  /* ---------- Data: fetch once, sanitise like any import ---------- */
  var data = null, job = null;
  var FORBIDDEN = { __proto__: 1, constructor: 1, prototype: 1 };
  var ROLE = { ink: 1, muted: 1, accent: 1, onaccent: 1, soft: 1, paper: 1, none: 1 };
  var COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  var RGBA_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i;
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function plain(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function poisoned(v, depth) {
    if (depth > 8) return true;
    if (Array.isArray(v)) return v.some(function (x) { return poisoned(x, depth + 1); });
    if (!plain(v)) return false;
    return Object.keys(v).some(function (k) { return FORBIDDEN[k] === 1 || poisoned(v[k], depth + 1); });
  }
  function num(v, lo, hi, d) { v = Number(v); if (!isFinite(v)) return d; return Math.max(lo, Math.min(hi, v)); }
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function color(v, d) { return typeof v === 'string' && (ROLE[v] === 1 || COLOR_RE.test(v) || RGBA_RE.test(v)) ? v : d; }
  function fontOk(f) {
    if (typeof f !== 'string' || !f || f.length > 60) return false;
    if (!LE.fonts || typeof LE.fonts.list !== 'function') return true;
    try { return !!(LE.fonts.find ? LE.fonts.find(f) : LE.fonts.list().some(function (x) { return (x.family || x) === f; })); } catch (e) { return true; }
  }
  /* Poster type (layer.tfx, le-text-fx.js) in a layout: known keys only, numbers clamped; echo colour may be a role.
     The scene cleans it again (LE.Scene.tfxOf) when the layer is added. */
  var WARPS = { flag: 1, wave: 1, arch: 1, valley: 1, bulge: 1, rise: 1 };
  function tfxClean(t) {
    var o = {};
    if (t.stack === true) o.stack = true;
    if (t.ring === true) o.ring = true;
    if (t.contain === true) o.contain = true;
    if (plain(t.warp) && WARPS[t.warp.kind] === 1) o.warp = { kind: t.warp.kind, amount: num(t.warp.amount, -1, 1, 0.5), waves: num(t.warp.waves, 0.5, 6, 1.5), phase: num(t.warp.phase, 0, 360, 0) };
    if (t.skew != null && num(t.skew, -40, 40, 0)) o.skew = num(t.skew, -40, 40, 0);
    if (plain(t.rough)) o.rough = { amount: num(t.rough.amount, 0, 1, 0.5), size: num(t.rough.size, 0.2, 4, 1), seed: Math.round(num(t.rough.seed, 0, 99999, 7)) };
    if (plain(t.repeat)) o.repeat = { sep: str(t.repeat.sep, 12).replace(/[<>\n\r]/g, '') || '  ◆  ', rows: Math.round(num(t.repeat.rows, 1, 12, 1)), gap: num(t.repeat.gap, 0, 2, 0), offset: num(t.repeat.offset, 0, 1, 0.5), shift: num(t.repeat.shift, 0, 1, 0) };
    if (plain(t.echo)) {
      o.echo = { count: Math.round(num(t.echo.count, 1, 10, 3)), dx: num(t.echo.dx, -2, 2, 0.04), dy: num(t.echo.dy, -2, 2, 0.04), outline: t.echo.outline === true, fade: t.echo.fade !== false };
      var ec = color(t.echo.color, null);
      if (ec) o.echo.color = ec;
    }
    return Object.keys(o).length ? o : null;
  }
  /* One layer in box units, or null. `issues` collects what was changed or dropped. */
  function cleanLayer(src, issues, at) {
    if (!plain(src)) { issues.push(at + ': not an object'); return null; }
    var t = src.t;
    var o = { t: t, x: num(src.x, -2000, 4000, 0), y: num(src.y, -2000, 4000, 0), w: num(src.w, 0.5, 4000, 100) };
    if (src.op != null) o.op = num(src.op, 0, 1, 1);
    if (src.rot != null) o.rot = num(src.rot, -360, 360, 0);
    if (t === 'text') {
      o.text = str(src.text, 600);
      if (!o.text) { issues.push(at + ': empty text'); return null; }
      o.role = str(src.role, 24) || null;
      o.font = fontOk(src.font) ? src.font : 'Inter';
      if (o.font !== src.font) issues.push(at + ': unknown font ' + src.font);
      o.weight = Math.round(num(src.weight, 100, 1000, 400));
      o.italic = src.italic === true;
      o.size = num(src.size, 2, 1200, 48);
      o.ls = num(src.ls, -0.2, 2, 0);
      o.lh = num(src.lh, 0.5, 3, 1.2);
      o.upper = src.upper === true;
      o.u = src.u === true;
      o.strike = src.strike === true;
      o.align = src.align === 'left' || src.align === 'right' ? src.align : 'center';
      o.c = color(src.c, 'ink');
      if (src.h != null) o.h = num(src.h, 1, 4000, 100);   /* a fixed box height (ring, stacked and repeated poster type) */
      if (plain(src.bg)) {
        o.bg = { c: color(src.bg.c, 'accent'), r: num(src.bg.r, 0, 999, 999), p: num(src.bg.p, 0, 200, 16) };
        if (src.bg.padY != null) o.bg.padY = num(src.bg.padY, 0, 400, 0);
        if (src.bg.soft != null) o.bg.soft = num(src.bg.soft, 0, 200, 0);
        if (src.bg.shape === 'block' || src.bg.shape === 'marker') o.bg.shape = src.bg.shape;
        if (src.bg.tilt != null) o.bg.tilt = num(src.bg.tilt, -15, 15, 0);
      }
      if (plain(src.fill) && (src.fill.type === 'linear' || src.fill.type === 'radial') && Array.isArray(src.fill.colors)) {
        var cols = src.fill.colors.slice(0, 5).map(function (v) { return color(v, null); }).filter(Boolean);
        if (cols.length >= 2) o.fill = { type: src.fill.type, colors: cols, angle: num(src.fill.angle, -360, 360, 90) };
      }
      if (plain(src.tfx)) { var fx = tfxClean(src.tfx); if (fx) o.tfx = fx; }
      if (plain(src.stroke)) o.stroke = { c: color(src.stroke.c, 'ink'), w: num(src.stroke.w, 0, 60, 2) };
      if (plain(src.shadow)) o.shadow = { c: color(src.shadow.c, 'rgba(0,0,0,.3)'), blur: num(src.shadow.blur, 0, 200, 0), x: num(src.shadow.x, -200, 200, 0), y: num(src.shadow.y, -200, 200, 0) };
      if (plain(src.arc)) {
        o.arc = { cx: num(src.arc.cx, -2000, 4000, 0), cy: num(src.arc.cy, -2000, 4000, 0), r: num(src.arc.r, 10, 3000, 200), dir: src.arc.dir === -1 ? -1 : 1 };
        o.text = o.text.replace(/\n/g, ' ');
      }
      return o;
    }
    if (t === 'rect' || t === 'pill' || t === 'ellipse') {
      o.h = num(src.h, 0.5, 4000, 100);
      if (src.fill != null) o.fill = color(src.fill, null);
      if (plain(src.stroke)) {
        o.stroke = { c: color(src.stroke.c, 'ink'), w: num(src.stroke.w, 0, 80, 2) };
        if (Array.isArray(src.stroke.dash)) o.stroke.dash = src.stroke.dash.slice(0, 6).map(function (d) { return num(d, 0, 5000, 4); });
      }
      if (!o.fill && !o.stroke) { issues.push(at + ': shape without fill or stroke'); return null; }
      if (src.r != null) o.r = num(src.r, 0, 999, 0);
      return o;
    }
    issues.push(at + ': unknown layer type ' + String(t).slice(0, 12));
    return null;
  }
  TL.sanitize = function (raw) {
    var issues = [];
    if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { return { ok: false, issues: ['not JSON'], groups: [], layouts: [] }; } }
    if (!plain(raw)) return { ok: false, issues: ['not an object'], groups: [], layouts: [] };
    if (poisoned(raw, 0)) return { ok: false, issues: ['forbidden key (__proto__, constructor or prototype)'], groups: [], layouts: [] };
    if (!/^(justedit|localeditor)-text-layouts$/.test(raw.format) || raw.version !== 1) return { ok: false, issues: ['not a text layout file (format/version)'], groups: [], layouts: [] };
    var groups = (Array.isArray(raw.groups) ? raw.groups : []).slice(0, 60).filter(plain).map(function (g) {
      return { id: str(g.id, 32).replace(/[^a-z0-9-]/g, ''), name: str(g.name, 60), hint: str(g.hint, 120) };
    }).filter(function (g) { return g.id && g.name; });
    var known = {};
    groups.forEach(function (g) { known[g.id] = 1; });
    var seen = {};
    var layouts = [];
    (Array.isArray(raw.layouts) ? raw.layouts : []).slice(0, 2000).forEach(function (l, i) {
      if (!plain(l)) { issues.push('#' + i + ': not an object'); return; }
      var id = str(l.id, 40);
      if (!/^[a-z0-9-]{2,40}$/.test(id) || seen[id]) { issues.push('#' + i + ': bad or duplicate id'); return; }
      if (!known[l.group]) { issues.push(id + ': unknown group'); return; }
      seen[id] = 1;
      var out = {
        id: id, name: str(l.name, 60) || id, group: l.group, popular: l.popular === true, rank: num(l.rank, 0, 9999, 0),
        tags: (Array.isArray(l.tags) ? l.tags : []).slice(0, 16).map(function (t) { return str(t, 30).toLowerCase(); }).filter(Boolean),
        w: num(l.w, 50, 3000, 1000), h: num(l.h, 10, 3000, 400),
        accent: l.accent && COLOR_RE.test(l.accent) ? l.accent : null, ink: l.ink && COLOR_RE.test(l.ink) ? l.ink : null,
        needs: l.needs === 'cjk' ? 'cjk' : null, layers: []
      };
      (Array.isArray(l.layers) ? l.layers : []).slice(0, 40).forEach(function (x, j) { var c = cleanLayer(x, issues, id + '#' + j); if (c) out.layers.push(c); });
      if (!out.layers.some(function (x) { return x.t === 'text'; })) { issues.push(id + ': no text'); return; }
      layouts.push(out);
    });
    return { ok: layouts.length > 0, issues: issues, groups: groups, layouts: layouts };
  };
  TL.load = function () {
    if (data) return Promise.resolve(data);
    if (job) return job;
    job = fetch(SRC, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (raw) {
      var d = TL.sanitize(raw);
      if (!d.ok) throw new Error('The layout library could not be read.');
      d.byId = {};
      d.layouts.forEach(function (l) { d.byId[l.id] = l; });
      data = d;
      TL.data = d;
      return d;
    });
    job.catch(function () { job = null; });
    return job;
  };
  /* CJK families are fetched at deploy time and may be missing on a copy: their layouts stay hidden until a check (made when
     the Multilingual group opens) finds them. */
  var cjkOk = null, cjkJob = null;
  TL.checkCjk = function () {
    if (cjkJob) return cjkJob;
    if (!LE.fonts || typeof LE.fonts.cjkAvailable !== 'function') { cjkOk = false; return (cjkJob = Promise.resolve(false)); }
    cjkJob = Promise.resolve().then(function () { return LE.fonts.cjkAvailable(); })
      .then(function (list) { cjkOk = Array.isArray(list) && list.length > 0; return cjkOk; }, function () { cjkOk = false; return false; });
    return cjkJob;
  };
  function usable(l) { return l.needs !== 'cjk' || cjkOk === true; }
  TL.list = function () { return data ? data.layouts.filter(usable) : []; };

  /* ---------- Colour: roles against the page and the brand kit ---------- */
  function rgbOf(c) {
    if (typeof c !== 'string') return null;
    var m = /^#([0-9a-f]{3,8})$/i.exec(c.trim());
    if (m) {
      var hx = m[1];
      if (hx.length === 3) hx = hx.replace(/./g, '$&$&');
      if (hx.length < 6) return null;
      return [parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16)];
    }
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function hexOf(rgb) { return '#' + rgb.map(function (v) { var s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('').toUpperCase(); }
  function lum(rgb) {
    var a = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function chroma(rgb) { return Math.max.apply(null, rgb) - Math.min.apply(null, rgb); }
  function pageColor(c) {
    var bg = null;
    try { bg = c && c.scene && c.S && c.S.project ? c.scene.background() : null; } catch (e) { bg = null; }
    if (!bg) return [255, 255, 255];
    if (bg.type === 'color' && rgbOf(bg.color)) return rgbOf(bg.color);
    var cols = (bg.colors || []).map(rgbOf).filter(Boolean);
    if (cols.length) return cols.reduce(function (s, x) { return [s[0] + x[0] / cols.length, s[1] + x[1] / cols.length, s[2] + x[2] / cols.length]; }, [0, 0, 0]);
    if (rgbOf(bg.color)) return rgbOf(bg.color);
    return [255, 255, 255];
  }
  var kit = null, kitJob = null;
  function loadKit() {
    if (kitJob) return kitJob;
    kitJob = (LE.project && LE.project.brandKit ? Promise.resolve(LE.project.brandKit()) : Promise.resolve(null)).then(function (k) {
      kit = k && Array.isArray(k.colors) ? k.colors.map(rgbOf).filter(Boolean) : [];
      return kit;
    }, function () { kit = []; return kit; });
    return kitJob;
  }
  TL.reloadKit = function () { kitJob = null; return loadKit(); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function useKit() { return lsGet('le-tl-brand', '1') === '1' && kit && kit.length > 0; }
  /* The palette for one layout: { paper, ink, muted, accent, onaccent, soft } as hex. */
  TL.palette = function (c, layout, opts) {
    opts = opts || {};
    var bg = opts.paper ? rgbOf(opts.paper) : pageColor(c);
    var dark = lum(bg) < 0.33;
    var ink = dark ? [246, 243, 238] : rgbOf(layout && layout.ink) || [22, 22, 26];
    var accent = rgbOf(layout && layout.accent) || null;
    var brand = opts.brand == null ? useKit() : opts.brand && kit && kit.length;
    if (brand) {
      var inks = kit.filter(function (k) { return contrast(k, bg) >= 7; }).sort(function (a, b) { return dark ? lum(b) - lum(a) : lum(a) - lum(b); });
      if (inks.length && chroma(inks[0]) < 90) ink = inks[0];
      var acc = kit.filter(function (k) { return contrast(k, bg) >= 2.6 && chroma(k) >= 40; }).sort(function (a, b) { return chroma(b) - chroma(a); });
      if (acc.length) accent = acc[0];
    }
    if (!accent) accent = ink;
    for (var i = 0; i < 10 && contrast(accent, bg) < 3; i++) accent = mix(accent, ink, 0.25);
    var white = [255, 255, 255], black = [20, 20, 22];
    var onaccent = contrast(white, accent) >= contrast(black, accent) ? white : black;
    var muted = mix(ink, bg, dark ? 0.32 : 0.4);
    return { paper: hexOf(bg), ink: hexOf(ink), muted: hexOf(muted), accent: hexOf(accent), onaccent: hexOf(onaccent), soft: hexOf(mix(accent, bg, 0.86)), dark: dark };
  };
  function paint(v, pal) {
    if (v == null) return null;
    if (v === 'none') return 'rgba(0,0,0,0)';
    return pal[v] || v;
  }

  /* ---------- Fonts and measuring ---------- */
  var fontDone = {};
  function fontKey(f) { return f[0] + '|' + f[1] + '|' + (f[2] ? 1 : 0); }
  function fontsOf(layout) {
    var map = {};
    layout.layers.forEach(function (x) {
      if (x.t !== 'text') return;
      var k = x.font + '|' + x.weight + '|' + (x.italic ? 1 : 0);
      if (!map[k]) map[k] = [x.font, x.weight, x.italic, ''];
      map[k][3] += (x.upper ? x.text.toUpperCase() : x.text);
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }
  function loadFont(f) {
    var key = fontKey(f);
    if (fontDone[key]) return fontDone[key];
    if (!LE.fonts || typeof LE.fonts.load !== 'function') return Promise.resolve(false);
    var p = Promise.resolve().then(function () { return LE.fonts.load(f[0], { weights: [f[1]], italic: !!f[2], text: f[3] }); })
      .then(function () { return true; }, function () { return false; });
    fontDone[key] = p;
    return p;
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (res) { setTimeout(function () { res(false); }, ms); })]); }
  TL.fonts = function (layout) { return Promise.all(fontsOf(layout).map(loadFont)); };
  var mctx = null;
  function measure(x, text, size) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    var fam = LE.fonts && LE.fonts.css ? LE.fonts.css(x.font) : '"' + x.font + '", sans-serif';
    mctx.font = (x.italic ? 'italic ' : 'normal ') + x.weight + ' ' + size + 'px ' + fam;
    var sp = (x.ls || 0) * size;
    if (!sp) return mctx.measureText(text).width;
    var w = 0;
    for (var i = 0; i < text.length; i++) w += mctx.measureText(text.charAt(i)).width + sp;
    return Math.max(0, w - sp);
  }
  /* A copy of the layout measured with its fonts (box units): a line that would not fit its box is shrunk to fit, text boxes
     hug their words (so a left-aligned lockup centres on what you see), curves get their sweep, and `bounds` is the visible box. */
  function measured(layout) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    function grow(x0, y0, x1, y1) { b.x0 = Math.min(b.x0, x0); b.y0 = Math.min(b.y0, y0); b.x1 = Math.max(b.x1, x1); b.y1 = Math.max(b.y1, y1); }
    var layers = layout.layers.map(function (x) {
      if (x.t !== 'text') {
        var sw = x.stroke ? x.stroke.w / 2 : 0;
        if (x.rot) {
          var a = x.rot * Math.PI / 180, cx = x.x + x.w / 2, cy = x.y + x.h / 2;
          var hw = (Math.abs(Math.cos(a)) * x.w + Math.abs(Math.sin(a)) * x.h) / 2, hh = (Math.abs(Math.sin(a)) * x.w + Math.abs(Math.cos(a)) * x.h) / 2;
          grow(cx - hw - sw, cy - hh - sw, cx + hw + sw, cy + hh + sw);
        } else grow(x.x - sw, x.y - sw, x.x + x.w + sw, x.y + x.h + sw);
        return x;
      }
      var y = Object.assign({}, x);
      var text = x.upper ? x.text.toUpperCase() : x.text;
      if (x.arc) {
        var tw = measure(x, text, x.size);
        var sweep = tw / x.arc.r;
        y.curve = Math.max(-360, Math.min(360, x.arc.dir * sweep * 180 / Math.PI));
        var half = Math.min(sweep / 2, Math.PI) , rr = x.arc.r + x.size / 2;
        var apex = x.arc.cy - x.arc.dir * x.arc.r;
        grow(x.arc.cx - rr * Math.sin(Math.min(half, Math.PI / 2)), Math.min(apex - x.size / 2, apex + x.arc.dir * x.arc.r * (1 - Math.cos(half))),
          x.arc.cx + rr * Math.sin(Math.min(half, Math.PI / 2)), Math.max(apex + x.size / 2, apex + x.arc.dir * x.arc.r * (1 - Math.cos(half))));
        return y;
      }
      if (x.tfx && (x.tfx.stack || x.tfx.ring || x.tfx.repeat)) {   /* the effect sizes the words to its box */
        y.natural = 0;
        grow(x.x, x.y, x.x + x.w, x.y + (x.h || text.split('\n').length * x.size * x.lh));
        return y;
      }
      var widest = 0;
      text.split('\n').forEach(function (line) { widest = Math.max(widest, measure(x, line, x.size)); });
      y.natural = widest;
      if (widest > x.w * 0.995) { y.size = x.size * (x.w * 0.99) / widest; widest = x.w * 0.99; }
      var nw = Math.min(x.w, widest * 1.04 + y.size * 0.12 + 2);
      if (nw < x.w) {
        if (x.align === 'center') y.x = x.x + (x.w - nw) / 2;
        else if (x.align === 'right') y.x = x.x + x.w - nw;
        y.w = nw;
      }
      var pad = x.bg ? x.bg.p : 0, padV = x.bg ? (x.bg.padY || 0) : 0;
      var lines = text.split('\n').length;
      grow(y.x - pad, y.y - padV, y.x + y.w + pad, y.y + (x.h || lines * y.size * x.lh) + padV);
      return y;
    });
    if (!isFinite(b.x0)) b = { x0: 0, y0: 0, x1: layout.w, y1: layout.h };
    return Object.assign({}, layout, { layers: layers, bounds: b });
  }
  var prepared = {};
  function prepare(layout, exact) {
    var hit = prepared[layout.id];
    if (hit && (hit.exact || !exact)) return hit.layout;
    var out = measured(layout);
    prepared[layout.id] = { layout: out, exact: !!exact };
    return out;
  }
  /* What would not fit as designed (for the contact sheet and the tests). */
  TL.audit = function (layout) {
    var p = prepare(layout, true);
    return p.layers.filter(function (x) { return x.t === 'text' && !x.arc && x.natural > x.w * 0.995; }).map(function (x) { return { text: x.text, w: x.w, natural: Math.round(x.natural) }; });
  };

  /* ---------- Layers in page units ---------- */
  function label(role) { return role ? role.charAt(0).toUpperCase() + role.slice(1).replace(/[0-9]+$/, '') : 'Text'; }
  /* box: { cx, cy, s } centre and scale (page units per box unit) */
  function toLayers(layout, pal, box) {
    var bd = layout.bounds || { x0: 0, y0: 0, x1: layout.w, y1: layout.h };
    var s = box.s, ox = box.cx - (bd.x0 + bd.x1) / 2 * s, oy = box.cy - (bd.y0 + bd.y1) / 2 * s;
    return layout.layers.map(function (x, i) {
      var base = { id: 'tl' + i, x: ox + x.x * s, y: oy + x.y * s, w: x.w * s, rotation: x.rot || 0 };
      if (x.op != null && x.op < 1) base.opacity = x.op;
      if (x.t === 'text') {
        var size = (x.size || 48) * s;
        var lines = String(x.text).split('\n').length;
        var l = Object.assign(base, {
          type: 'text', name: label(x.role), text: x.text, font: x.font, weight: x.weight, italic: !!x.italic, size: size,
          color: paint(x.c, pal) || pal.ink, align: x.align, lineHeight: x.lh, letterSpacing: (x.ls || 0) * size,
          uppercase: !!x.upper, underline: !!x.u, strike: !!x.strike, h: x.h ? x.h * s : Math.max(1, lines * size * x.lh)
        });
        if (x.bg) {
          l.background = { color: paint(x.bg.c, pal), radius: x.bg.r >= 999 ? 999 : x.bg.r * s, padding: x.bg.p * s };
          if (x.bg.padY) l.background.padY = x.bg.padY * s;
          if (x.bg.soft) l.background.soft = x.bg.soft * s;
          if (x.bg.shape) l.background.shape = x.bg.shape;
          if (x.bg.tilt) l.background.tilt = x.bg.tilt;
        }
        if (x.fill) l.fill = { type: x.fill.type, colors: x.fill.colors.map(function (v) { return paint(v, pal); }), angle: x.fill.angle };
        if (x.tfx) {
          l.tfx = JSON.parse(JSON.stringify(x.tfx));
          if (l.tfx.echo && l.tfx.echo.color) l.tfx.echo.color = paint(l.tfx.echo.color, pal);
        }
        if (x.stroke) l.stroke = { width: x.stroke.w * s, color: paint(x.stroke.c, pal) };
        if (x.shadow) l.shadow = { color: paint(x.shadow.c, pal), blur: x.shadow.blur * s, x: x.shadow.x * s, y: x.shadow.y * s };
        if (x.arc) {
          var r = x.arc.r * s, d = r * 2;
          l.curve = x.curve || 0;
          l.w = d; l.h = d;
          l.x = ox + x.arc.cx * s - r;
          l.y = oy + (x.arc.cy - x.arc.dir * x.arc.r) * s - r;
        }
        return l;
      }
      var shape = { type: 'shape', name: x.t === 'ellipse' ? 'Ring' : 'Rule', shape: x.t === 'ellipse' ? 'ellipse' : x.t === 'pill' ? 'rounded-rect' : 'rect', h: Math.max(0.5, x.h * s), params: {} };
      if (x.t === 'pill') shape.params.radius = Math.min((x.r == null ? 999 : x.r) * s, Math.min(x.w, x.h) * s / 2);
      shape.fill = x.fill ? { type: 'solid', color: paint(x.fill, pal) } : { type: 'none' };
      if (x.stroke) shape.stroke = { width: Math.max(0.5, x.stroke.w * s), color: paint(x.stroke.c, pal), dash: x.stroke.dash ? x.stroke.dash.map(function (v) { return v * s; }) : null, cap: 'butt', join: 'miter' };
      if (x.t === 'rect' && (x.h * s < 12 || x.w * s < 12)) shape.name = 'Rule';
      else if (x.t !== 'ellipse') shape.name = x.stroke && !x.fill ? 'Frame' : 'Panel';
      else shape.name = x.fill ? 'Disc' : 'Ring';
      return Object.assign(base, shape);
    });
  }
  TL.toLayers = function (layout, pal, box) { return toLayers(prepare(layout, false), pal, box); };

  /* ---------- Previews: the scene's painter on a small canvas ---------- */
  var painter = null;
  function getPainter() {
    if (painter) return painter;
    if (!LE.Scene || !LE.Scene.prototype || typeof LE.Scene.prototype._drawLayer !== 'function') return null;
    painter = Object.create(LE.Scene.prototype);
    painter._textCache = {};
    painter._fontEpoch = 0;
    painter._editing = null;
    painter._hidden = function () { return false; };
    painter._opacity = function (l) { return l.opacity == null ? 1 : l.opacity; };
    painter._level = function () { return 'high'; };
    return painter;
  }
  function draw(cv, layout, pal) {
    var cw = cv.clientWidth || 156, ch = cv.clientHeight || 117;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    var ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, cw, ch);
    var pr = getPainter();
    if (!pr) return;
    var p = prepare(layout, false);
    var bd = p.bounds;
    var s = Math.min(cw * 0.86 / Math.max(1, bd.x1 - bd.x0), ch * 0.78 / Math.max(1, bd.y1 - bd.y0), cw * 1.1 / Math.max(p.w, 700));
    pr._textCache = {};
    /* Lay out at box scale (the sizes the lines were measured at) and shrink with the canvas transform, so a line wraps
       exactly as it does on a page instead of at a few pixels high. */
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(s, s);
    toLayers(p, pal, { cx: 0, cy: 0, s: 1 }).forEach(function (l) {
      l.blend = 'source-over';
      try { pr._drawLayer(ctx, l, {}); } catch (e) { /* a broken preview layer should not stop the card */ }
    });
  }
  TL.draw = draw;

  /* ---------- Insert and swap ---------- */
  function fitBox(c, layout, at) {
    var d = c.doc();
    var W = d.width, H = d.height;
    var bd = layout.bounds || { x0: 0, y0: 0, x1: layout.w, y1: layout.h };
    var bw = Math.max(1, bd.x1 - bd.x0), bh = Math.max(1, bd.y1 - bd.y0);
    var s = Math.min(W * 0.82 / Math.max(layout.w, 1000), W * 0.86 / bw, H * 0.74 / bh);
    var cx = at ? at.x : W / 2, cy = at ? at.y : H / 2;
    var hw = bw * s / 2, hh = bh * s / 2;
    cx = Math.max(hw, Math.min(W - hw, cx));
    cy = Math.max(hh, Math.min(H - hh, cy));
    return { cx: cx, cy: cy, s: s };
  }
  function ready(layout) {
    return timeout(TL.fonts(layout), 6000).then(function () { delete prepared[layout.id]; return prepare(layout, true); });
  }
  function place(c, layout, list, name, remove, keepSel) {
    var scene = c.scene;
    return c.batch(function () {
      if (remove && remove.length) scene.remove(remove);
      var ids = list.map(function (l) { var o = Object.assign({}, l); delete o.id; return scene.add(o); });
      var gid = ids.length > 1 ? scene.group(ids) : null;
      if (gid) c.patch(gid, { name: name });
      scene.select(gid ? [gid] : ids);
      return gid || ids[0];
    });
  }
  /* Insert a layout (object or id) centred on the page. Resolves with the new group id. */
  TL.insert = function (c, layout, opts) {
    opts = opts || {};
    return TL.load().then(function () {
      if (typeof layout === 'string') layout = data.byId[layout];
      if (!layout) throw new Error('Unknown layout');
      if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
      return ready(layout).then(function (p) {
        var pal = TL.palette(c, layout, opts);
        var list = toLayers(p, pal, fitBox(c, p, opts.at));
        if (c.scene.setTool) c.scene.setTool('select');
        return place(c, layout, list, layout.name);
      });
    });
  };
  /* The text layers a swap can use: the selection's own text, or the text inside a selected group. */
  function selectedText(c) {
    var ids = c.sel ? c.sel() : [];
    if (!ids.length) return null;
    var all = c.scene.layers();
    var byId = {};
    all.forEach(function (l) { byId[l.id] = l; });
    var roots = ids.map(function (id) { return byId[id]; }).filter(Boolean);
    var texts = [];
    function walk(l) {
      if (!l) return;
      if (l.type === 'text') texts.push(l);
      else if (l.type === 'group') all.forEach(function (m) { if (m.groupId === l.id) walk(m); });
    }
    roots.forEach(walk);
    if (!texts.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    roots.forEach(function (l) { x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.w); y1 = Math.max(y1, l.y + l.h); });
    return { roots: roots.map(function (l) { return l.id; }), texts: texts, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
  }
  TL.canSwap = function (c) { return !!(c && c.S && c.S.project && selectedText(c)); };
  /* Swap a layout onto the selected text: its words go into the layout's lines (largest first), in its place, one undo. */
  TL.apply = function (c, layout, opts) {
    opts = opts || {};
    return TL.load().then(function () {
      if (typeof layout === 'string') layout = data.byId[layout];
      if (!layout) throw new Error('Unknown layout');
      var pick = selectedText(c);
      if (!pick) return TL.insert(c, layout, opts);
      return ready(layout).then(function () {
        var pal = TL.palette(c, layout, opts);
        var mine = pick.texts.slice().sort(function (a, b) { return (b.size || 0) - (a.size || 0) || a.y - b.y; });
        var slots = layout.layers.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return o.x.t === 'text'; })
          .sort(function (a, b) { return b.x.size - a.x.size || a.x.y - b.x.y; });
        var src = Object.assign({}, layout, { layers: layout.layers.slice() });
        mine.forEach(function (t, k) {
          var slot = slots[k];
          if (!slot) return;
          var words = String(t.text || '').slice(0, 600);
          src.layers[slot.i] = Object.assign({}, slot.x, { text: slot.x.arc ? words.replace(/\n/g, ' ') : words });
        });
        var copy = measured(src);
        var d = c.doc();
        var cx = pick.box.x + pick.box.w / 2, cy = pick.box.y + pick.box.h / 2;
        var box = fitBox(c, copy, { x: cx, y: cy });
        var bd = copy.bounds, bw = bd.x1 - bd.x0, bh = bd.y1 - bd.y0;
        var keepW = Math.max(pick.box.w, d.width * 0.3) / bw;
        box.s = Math.min(box.s, Math.max(keepW, box.s * 0.5));
        var hw = bw * box.s / 2, hh = bh * box.s / 2;
        box.cx = Math.max(hw, Math.min(d.width - hw, cx));
        box.cy = Math.max(hh, Math.min(d.height - hh, cy));
        return place(c, layout, toLayers(copy, pal, box), layout.name, pick.roots);
      });
    });
  };

  /* ---------- Search ---------- */
  var MOODS = [['luxury', 'Luxury'], ['minimal', 'Minimal'], ['bold', 'Bold'], ['script', 'Script'], ['sale', 'Sale'], ['wedding', 'Wedding'], ['business', 'Business'], ['event', 'Event'], ['quote', 'Quote'], ['hindi', 'Hindi']];
  function haystack(l) {
    if (l._hay) return l._hay;
    var g = data && data.groups.filter(function (x) { return x.id === l.group; })[0];
    l._hay = (l.name + ' ' + l.tags.join(' ') + ' ' + (g ? g.name : '') + ' ' + l.layers.map(function (x) { return x.font || ''; }).join(' ')).toLowerCase();
    return l._hay;
  }
  TL.search = function (q) {
    var words = String(q || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!words.length) return [];
    return TL.list().map(function (l) {
      var h = haystack(l), score = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (h.indexOf(w) < 0 && !(w.length > 3 && h.indexOf(w.replace(/s$/, '')) >= 0)) return null;
        if (l.tags.indexOf(w) >= 0) score += 3;
        if (l.name.toLowerCase().indexOf(w) >= 0) score += 2;
        if (l.group === w) score += 2;
        score += 1;
      }
      return { l: l, s: score + (l.popular ? 0.5 : 0) };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.l; });
  };

  /* ---------- Panel ---------- */
  var io = null, queue = [], busy = 0, lastOff = null;
  /* Poster type (worn texture, ring text, warp...) is drawn by le-text-fx.js, loaded on demand: a card that uses it
     waits for it, or its preview falls back to plain text. */
  function fxLib(layout) {
    if (LE.paintTextFx || !layout.layers.some(function (x) { return x.tfx || x.curve; })) return Promise.resolve();
    return LE.modules && LE.modules.need ? LE.modules.need('textfxlib').catch(function () {}) : Promise.resolve();
  }
  function pump() {
    while (busy < 3 && queue.length) {
      var job = queue.shift();
      if (!job.cv.isConnected) continue;
      busy++;
      (function (j) {
        timeout(Promise.all([TL.fonts(j.layout), fxLib(j.layout)]), 8000).then(function () {
          busy--;
          delete prepared[j.layout.id];
          if (j.cv.isConnected) { prepare(j.layout, true); draw(j.cv, j.layout, j.pal()); j.cv.parentNode.classList.remove('is-loading'); }
          pump();
        });
      })(job);
    }
  }
  function observe(cv, layout, pal) {
    var job = { cv: cv, layout: layout, pal: pal };
    if (!window.IntersectionObserver) { queue.push(job); pump(); return; }
    if (!io) io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var j = e.target.__tl;
        if (j) { queue.push(j); pump(); }
      });
    }, { rootMargin: '160px 0px' });
    cv.__tl = job;
    io.observe(cv);
  }
  function card(c, layout, st) {
    var b = c.h('<button type="button" class="tl-card" data-tl="' + c.esc(layout.id) + '" data-le-help="text.layouts.' + c.esc(layout.group) + '" aria-label="' + c.esc(layout.name) + ' text layout"><span class="tl-art is-loading"><canvas aria-hidden="true"></canvas></span><small>' + c.esc(layout.name) + '</small></button>');
    b.onclick = function () { pick(c, layout, st, b); };
    b.draggable = true;
    b.addEventListener('dragstart', function (e) {
      e.dataTransfer.setData('text/x-le-el', JSON.stringify({ kind: 'text', id: 'tl:' + layout.id }));
      e.dataTransfer.effectAllowed = 'copy';
    });
    var cv = b.querySelector('canvas');
    st.cards.push({ cv: cv, layout: layout });
    requestAnimationFrame(function () { if (cv.isConnected) draw(cv, layout, st.pal(layout)); });
    if (!LE.paintTextFx) fxLib(layout).then(function () { if (cv.isConnected && LE.paintTextFx) draw(cv, layout, st.pal(layout)); });
    observe(cv, layout, function () { return st.pal(layout); });
    return b;
  }
  function pick(c, layout, st, btn) {
    if (st.busy) return;
    st.busy = true;
    btn.setAttribute('aria-busy', 'true');
    /* With text selected, a layout restyles it in place (your words, this layout); the toast offers Undo. Otherwise it is added. */
    var swap = TL.canSwap(c);
    (swap ? TL.apply(c, layout) : TL.insert(c, layout)).then(function () {
      if (c.toast && swap) c.toast('Layout applied to your text.', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
    }, function (err) {
      if (c.toast) c.toast(err && /download|fetch|HTTP/i.test(String(err.message)) ? 'That layout did not download. Check your connection and try again.' : 'That layout could not be added.');
    }).then(function () { st.busy = false; btn.removeAttribute('aria-busy'); });
  }
  function grid(c, list, st) {
    var g = document.createElement('div');
    g.className = 'tl-grid';
    list.forEach(function (l) { g.appendChild(card(c, l, st)); });
    return g;
  }
  function mount(c, body) {
    var pk = LE.pk;
    var sec = c.h('<section class="tl-lib pk-sec" data-le-help="text.layouts" aria-label="Text layouts">' +
      '<div class="pk-sec-h sx-sec-head"><h3>Text layouts</h3><span class="tl-n" aria-live="polite"></span></div>' +
      '<div class="tl-host" aria-busy="true"><span class="skel skel-cards"></span></div></section>');
    var add = body.querySelector('.sx-text-add');
    /* The search and the mood chips are the panel's sticky region: they sit under the three "Add a…" buttons and stay put
       while the layouts scroll beneath them. */
    var sticky = pk ? pk.sticky(body) : null;
    var anchor = body.querySelector(':scope > .sx-fonts-row') || add;   /* the "Add a…" buttons, then the Fonts row */
    if (sticky && anchor && anchor.parentNode === body) body.insertBefore(sticky, anchor.nextSibling);
    sec.__sticky = sticky;
    var after = sticky || add;
    if (after && after.parentNode === body) body.insertBefore(sec, after.nextSibling); else body.insertBefore(sec, body.firstChild);
    var host = sec.querySelector('.tl-host');
    Promise.all([TL.load(), loadKit()]).then(function () {
      if (!sec.isConnected) return;
      host.removeAttribute('aria-busy');
      host.innerHTML = '';
      build(c, sec, host, sticky);
    }, function () {
      if (!sec.isConnected) return;
      host.removeAttribute('aria-busy');
      host.innerHTML = '<p class="sx-note">The layout library did not download. Check your connection and open Text again.</p>';
    });
  }
  function build(c, sec, host, sticky) {
    var pk = LE.pk;
    /* A new panel: the previous one's cards stop being watched (an observer that outlived them kept them all alive). */
    if (io) { io.disconnect(); io = null; }
    queue = [];
    var all = TL.list();
    var palCache = {};
    var st = {
      cards: [], busy: false,
      pal: function (l) { var k = (l.accent || '') + '|' + (l.ink || ''); return palCache[k] || (palCache[k] = TL.palette(c, l)); }
    };
    sec.querySelector('.tl-n').textContent = all.length + ' layouts';
    var input, moodRow;
    if (pk && sticky) {
      var s = pk.search(sticky, { placeholder: 'Search ' + all.length + ' layouts', label: 'Search text layouts', help: 'text.layouts.search', debounce: 140, onInput: function () { syncMoods(); run(); } });
      s.el.classList.add('tl-search');
      input = s.input;
      moodRow = pk.chips(sticky, MOODS.map(function (m) { return { id: m[0], label: m[1] }; }), { toggle: true, value: null, label: 'Moods', onChange: function (id) { input.value = id || ''; s.el.classList.toggle('has-value', !!input.value); run(); } });
      moodRow.el.classList.add('tl-moods');
      moodRow.el.setAttribute('data-le-help', 'text.layouts.moods');
      [].forEach.call(moodRow.el.children, function (b) { b.classList.add('tl-mood'); });
    } else {
      var search = c.h('<div class="sx-search tl-search" data-le-help="text.layouts.search">' + c.ic('search') + '<input type="search" placeholder="Search layouts: luxury, sale, menu…" aria-label="Search text layouts"></div>');
      host.appendChild(search);
      input = search.querySelector('input');
      input.addEventListener('input', c.debounce(function () { run(); }, 140));
    }
    function syncMoods() {
      if (!moodRow) return;
      var q = input.value.trim().toLowerCase();
      var hit = MOODS.filter(function (m) { return m[0].toLowerCase() === q; })[0];
      moodRow.set(hit ? hit[0] : null);
    }
    var opts = c.h('<div class="tl-opts"></div>');
    host.appendChild(opts);
    if (kit && kit.length) {
      var kt = c.ui.toggle('Brand kit colours', useKit(), function (on) {
        lsSet('le-tl-brand', on ? '1' : '0');
        palCache = {};
        repaint();
      }, 'Accent and ink from your brand kit');
      kt.setAttribute('data-le-help', 'text.layouts.brand');
      opts.appendChild(kt);
    }
    var offBg = c.scene && c.scene.on ? c.scene.on('change', c.debounce(function () {
      if (!sec.isConnected) { if (offBg) offBg(); return; }
      var paper = TL.palette(c, {}).paper;
      if (paper !== st.paper) { st.paper = paper; palCache = {}; repaint(); }
    }, 400)) : null;
    /* One live listener: the previous panel's goes now, not at the next change of the design (it kept that panel alive). */
    if (lastOff && !lastOff.node.isConnected) try { lastOff.off(); } catch (e) {}
    lastOff = offBg ? { off: offBg, node: sec } : null;
    st.paper = TL.palette(c, {}).paper;
    function repaint() { st.cards.forEach(function (k) { if (k.cv.isConnected) draw(k.cv, k.layout, st.pal(k.layout)); }); }

    var results = c.h('<div class="tl-results" hidden></div>');
    host.appendChild(results);
    var browse = c.h('<div class="tl-browse"></div>');
    host.appendChild(browse);
    var pop = all.filter(function (l) { return l.popular; }).sort(function (a, b) { return (a.rank || 999) - (b.rank || 999); }).slice(0, 12);
    browse.appendChild(c.h('<h4 class="tl-h">Popular</h4>'));
    browse.appendChild(grid(c, pop, st));
    data.groups.forEach(function (g) {
      if (g.id === 'popular') return;
      var list = all.filter(function (l) { return l.group === g.id; });
      if (!list.length) return;
      var d = c.h('<details class="le-fold tl-fold" data-le-fold="text-layouts-' + c.esc(g.id) + '"><summary data-le-help="text.layouts.' + c.esc(g.id) + '"><span class="tl-fold-t">' + c.esc(g.name) + '</span><span class="tl-fold-n">' + list.length + '</span></summary></details>');
      if (g.desc) d.setAttribute('data-le-fold-desc', g.desc);
      /* The fold card's example strip (le-panelux.js): the group's first layouts, drawn when the card scrolls into view. */
      d.leFoldPreview = function (max) {
        return list.slice(0, max).map(function (l) {
          var art = document.createElement('span');
          art.className = 'tl-art is-loading';
          var cv = document.createElement('canvas');
          art.appendChild(cv);
          requestAnimationFrame(function () { if (cv.isConnected) draw(cv, l, st.pal(l)); });
          if (!LE.paintTextFx) fxLib(l).then(function () { if (cv.isConnected && LE.paintTextFx) draw(cv, l, st.pal(l)); });
          observe(cv, l, function () { return st.pal(l); });
          st.cards.push({ cv: cv, layout: l });
          return art;
        });
      };
      var filled = false;
      var fill = function () {
        if (filled) return;
        filled = true;
        var g2 = grid(c, list, st);
        d.appendChild(g2);
        var later = data.layouts.filter(function (l) { return l.group === g.id && l.needs === 'cjk'; });
        if (later.length && cjkOk === null) TL.checkCjk().then(function (ok) { if (ok && g2.isConnected) later.forEach(function (l) { g2.appendChild(card(c, l, st)); }); });
      };
      d.addEventListener('toggle', function () { if (d.open) fill(); });
      if (d.open) fill();
      browse.appendChild(d);
      /* A fold that something else opens (a remembered state) gets its cards then. */
      setTimeout(function () { if (d.open) fill(); }, 0);
    });
    function run() {
      var q = input.value.trim();
      results.innerHTML = '';
      if (!q) { results.hidden = true; browse.hidden = false; return; }
      var hits = TL.search(q).slice(0, 60);
      results.hidden = false;
      browse.hidden = true;
      if (!hits.length) { pk ? pk.empty(results, { q: q, suggest: ['luxury', 'sale', 'wedding'], onSuggest: function (w) { input.value = w; input.dispatchEvent(new Event('input', { bubbles: true })); } }) : results.appendChild(c.ui.empty('No layouts match', 'Try luxury, sale, wedding, menu or quote.', [])); return; }
      results.appendChild(c.h('<h4 class="tl-h">' + hits.length + (hits.length === 60 ? '+' : '') + ' results</h4>'));
      results.appendChild(grid(c, hits, st));
    }
    if (input.value) { syncMoods(); run(); }
  }

  /* The Text panel draws the library under its add buttons. */
  var base = P.text;
  if (base && typeof base.render === 'function') {
    var render0 = base.render;
    P.text = Object.assign({}, base, {
      render: function (c, body) {
        var out = render0.apply(this, arguments);
        try { mount(c, body); } catch (e) { console.error(e); }
        return out;
      }
    });
  }
  /* Drag a layout card onto the page: the studio's drop handler calls P._textPreset with the card's id. */
  var preset0 = P._textPreset;
  P._textPreset = function (c, id, at) {
    if (typeof id === 'string' && id.indexOf('tl:') === 0) { TL.insert(c, id.slice(3), { at: at }).catch(function () {}); return; }
    return preset0 ? preset0.apply(this, arguments) : undefined;
  };
})();

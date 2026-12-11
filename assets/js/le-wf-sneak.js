/* JustEdit: the photographer's sneak-peek kit (Design Studio). Same-day previews from a wedding or an event: pick 10 to
   60 photos, put one look on all of them (one of the thirty premium looks, or a saved recipe), add a quiet watermark or logo,
   make two or three teaser collages in the collage builder's styles, export every size at once (Instagram post and portrait,
   story, WhatsApp Status, web 2048 px) and package everything as a zip with a contact sheet PDF.

   It runs one photo at a time and releases every canvas before the next, at a working size the device can afford (LE.perf),
   can be cancelled at any point, and needs no network. The settings are a declarative kit (format "justedit-kit", kind
   "sneak-peek": data only, checked field by field, never script), saved on this device and inside every zip, so the next
   wedding runs with the same look, mark, collages and sizes.

   LE.sneakPeek: SIZES, STYLES, kit(), validateKit(), kits(), saveKit(), removeKit(), prepLook(), compose(), watermark(),
   collage(), contactSheet(), run(files, kit, opts) → { done: Promise<result>, cancel() }, open(c, opts), renderApp(c, body) */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.sneakPeek && LE.sneakPeek.version) return;
  var d = document;
  var HERE = (d.currentScript && d.currentScript.src) || '';
  var VENDOR = HERE ? HERE.replace(/js\/le-wf-sneak\.js.*$/, 'vendor/') : '../assets/vendor/';

  /* ---------- the fixed lists ---------- */
  var SIZES = [
    { id: 'ig-post', name: 'Instagram post', w: 1080, h: 1080, fit: 'cover', dir: 'instagram-post', q: 0.88 },
    { id: 'ig-portrait', name: 'Instagram portrait', w: 1080, h: 1350, fit: 'cover', dir: 'instagram-portrait', q: 0.88 },
    { id: 'ig-story', name: 'Story', w: 1080, h: 1920, fit: 'story', dir: 'story', q: 0.86 },
    { id: 'wa-status', name: 'WhatsApp Status', w: 1080, h: 1920, fit: 'status', dir: 'whatsapp-status', q: 0.8 },
    { id: 'web-2048', name: 'Web 2048 px', w: 2048, h: 2048, fit: 'long', dir: 'web-2048', q: 0.9 }
  ];
  /* Teaser styles from the collage builder (le-collage.js), with how many photos each shows best. */
  var STYLES = [
    { id: 'hero', name: 'Hero', n: 4 }, { id: 'bento', name: 'Bento', n: 5 }, { id: 'prints', name: 'Instant prints', n: 3 },
    { id: 'soft', name: 'Soft tiles', n: 4 }, { id: 'taped', name: 'Taped prints', n: 4 }, { id: 'cascade', name: 'Cascade', n: 3 },
    { id: 'grid', name: 'Classic', n: 6 }, { id: 'film', name: 'Film strip', n: 4 }
  ];
  var POSITIONS = ['br', 'bl', 'bc', 'cc', 'tr', 'tl'];
  var KIT_FORMAT = 'justedit-kit', KIT_STORE = 'le-workflow-kits', MAX_PHOTOS = 60;
  var MARKUP = /<\s*(script|iframe|svg|img|a\s|style|object|embed|link|meta)|javascript:|vbscript:|data:text\/html|\bon[a-z]+\s*=/i;

  function str(v) { return v == null ? '' : String(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, dflt) { v = Number(v); return isFinite(v) ? v : dflt; }
  function slug(s) { return str(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); }
  function clean(s, max) { return str(s).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max); }
  function today() { return new Date().toISOString().slice(0, 10); }

  /* ---------- the kit (declarative, docs/FORMAT-WORKFLOW.md "Workflow kits") ---------- */
  function defaults() {
    return {
      format: KIT_FORMAT, version: '1.0', kind: 'sneak-peek',
      metadata: { id: 'sneak-peek', name: 'Sneak peek', event: '', created: today() },
      look: { source: 'look', id: 'luminous-skin', strength: 80 },
      watermark: { type: 'text', text: '', position: 'br', opacity: 0.8, size: 0.032, useProfile: true, image: '' },
      collages: { count: 3, styles: ['hero', 'bento', 'prints'] },
      sizes: ['ig-post', 'ig-portrait', 'ig-story', 'wa-status', 'web-2048'],
      contactSheet: true,
      export: { format: 'jpeg', quality: 88 }
    };
  }
  /* validateKit(textOrObject) → { ok, errors, warnings, kit (normalised) }. Nothing in a kit is ever evaluated. */
  function validateKit(input) {
    var errors = [], warnings = [];
    function fail(m) { errors.push(m); return { ok: false, errors: errors, warnings: warnings, kit: null }; }
    var r = LE.files.readJson(input, 'kit'), x = r.data;
    if (!r.ok) return fail(r.errors[0].message);
    var bad = null;
    (function walk(v) {
      if (bad) return;
      if (typeof v === 'string') { if (MARKUP.test(v)) bad = 'The file contains markup or script, which kits never allow.'; return; }
      if (Array.isArray(v)) { v.forEach(function (y) { walk(y); }); return; }
      if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { walk(v[k]); });
    })(x);
    if (bad) return fail(bad);
    if (x.kind !== 'sneak-peek') return fail('This kit is for something else (kind "' + clean(x.kind, 30) + '").');
    var ver = str(x.version); if (!/^\d+(\.\d+)?$/.test(ver)) return fail('The version is missing.');
    if (+ver.split('.')[0] > 1) return fail('This kit needs a newer JustEdit (version ' + ver + ').');
    var D = defaults(), k = defaults();
    var m = x.metadata && typeof x.metadata === 'object' ? x.metadata : {};
    k.metadata = { id: slug(m.id || m.name) || 'sneak-peek', name: clean(m.name, 80) || 'Sneak peek', event: clean(m.event, 80), created: /^\d{4}-\d{2}-\d{2}$/.test(str(m.created)) ? m.created : today() };
    var L = x.look && typeof x.look === 'object' ? x.look : D.look;
    if (['look', 'recipe', 'none'].indexOf(L.source) < 0) return fail('look.source must be "look", "recipe" or "none".');
    if (L.source !== 'none' && !/^[a-z0-9][a-z0-9-]{0,59}$/.test(str(L.id))) return fail('look.id must be a look or recipe id.');
    if (L.strength != null && (typeof L.strength !== 'number' || L.strength < 0 || L.strength > 100)) return fail('look.strength must be a number from 0 to 100.');
    k.look = { source: L.source, id: L.source === 'none' ? '' : L.id, strength: L.strength == null ? D.look.strength : L.strength };
    var W = x.watermark && typeof x.watermark === 'object' ? x.watermark : D.watermark;
    if (['none', 'text', 'logo'].indexOf(W.type) < 0) return fail('watermark.type must be "none", "text" or "logo".');
    if (W.position != null && POSITIONS.indexOf(W.position) < 0) return fail('watermark.position must be one of ' + POSITIONS.join(', ') + '.');
    if (W.opacity != null && (typeof W.opacity !== 'number' || W.opacity < 0.1 || W.opacity > 1)) return fail('watermark.opacity must be a number from 0.1 to 1.');
    if (W.size != null && (typeof W.size !== 'number' || W.size < 0.015 || W.size > 0.2)) return fail('watermark.size must be a number from 0.015 to 0.2.');
    var img = str(W.image);
    if (img && !(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(img) && img.length <= 400000)) { warnings.push('watermark.image is not a small PNG, JPEG or WebP and was left out.'); img = ''; }
    k.watermark = { type: W.type, text: clean(W.text, 60), position: W.position || 'br', opacity: W.opacity == null ? D.watermark.opacity : W.opacity, size: W.size == null ? D.watermark.size : W.size, useProfile: W.useProfile !== false, image: img };
    var C = x.collages && typeof x.collages === 'object' ? x.collages : D.collages;
    if (typeof C.count !== 'number' || [0, 1, 2, 3].indexOf(C.count) < 0) return fail('collages.count must be 0, 1, 2 or 3.');
    var styles = Array.isArray(C.styles) ? C.styles : [];
    var known = styles.filter(function (s) { return STYLES.some(function (t) { return t.id === s; }); });
    if (known.length !== styles.length) warnings.push('Unknown collage styles were left out.');
    k.collages = { count: C.count, styles: known.slice(0, 3) };
    while (k.collages.styles.length < k.collages.count) { var nx = STYLES.filter(function (t) { return k.collages.styles.indexOf(t.id) < 0; })[0]; k.collages.styles.push(nx.id); }
    var sz = Array.isArray(x.sizes) ? x.sizes : D.sizes;
    k.sizes = SIZES.map(function (s) { return s.id; }).filter(function (id) { return sz.indexOf(id) >= 0; });
    if (sz.some(function (id) { return !SIZES.some(function (s) { return s.id === id; }); })) warnings.push('Unknown sizes were left out.');
    if (!k.sizes.length) return fail('Choose at least one size.');
    if (x.contactSheet != null && typeof x.contactSheet !== 'boolean') return fail('contactSheet must be true or false.');
    k.contactSheet = x.contactSheet !== false;
    var E = x.export && typeof x.export === 'object' ? x.export : D.export;
    if (E.quality != null && (typeof E.quality !== 'number' || E.quality < 60 || E.quality > 100)) return fail('export.quality must be a number from 60 to 100.');
    k.export = { format: 'jpeg', quality: E.quality == null ? 88 : E.quality };
    Object.keys(x).forEach(function (key) { if (['format', 'version', 'kind', 'metadata', 'look', 'watermark', 'collages', 'sizes', 'contactSheet', 'export'].indexOf(key) < 0) warnings.push('“' + key + '” is not used and was dropped.'); });
    return { ok: true, errors: [], warnings: warnings, kit: k };
  }
  /* The text of a kit file. The event's name and the maker's own name and logo are left out unless personal is true: the
     zip goes to clients, and a kit is passed around. An empty name or logo is filled from the business profile. */
  function kitText(k, personal) {
    var v = validateKit(k);
    if (!v.ok) throw new Error(v.errors[0]);
    if (personal !== true) { v.kit.metadata.event = ''; v.kit.watermark.text = ''; v.kit.watermark.image = ''; }
    return JSON.stringify(v.kit, null, 2) + '\n';
  }
  function kit(o) { var v = validateKit(Object.assign(defaults(), o || {})); if (!v.ok) throw new Error(v.errors[0]); return v.kit; }
  function lsGet() { try { var a = JSON.parse(localStorage.getItem(KIT_STORE) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function kits() { return lsGet().map(function (x) { var v = validateKit(x); return v.ok ? v.kit : null; }).filter(Boolean); }
  function saveKit(k) {
    var v = validateKit(k); if (!v.ok) throw new Error(v.errors[0]);
    var list = kits().filter(function (x) { return x.metadata.id !== v.kit.metadata.id; });
    list.unshift(v.kit);
    try { localStorage.setItem(KIT_STORE, JSON.stringify(list.slice(0, 20))); } catch (e) { throw new Error('This device has no room left to save the kit.'); }
    return v.kit;
  }
  function removeKit(id) { try { localStorage.setItem(KIT_STORE, JSON.stringify(kits().filter(function (x) { return x.metadata.id !== id; }))); } catch (e) { /* ignore */ } }

  /* ---------- device budget (LE.perf) ---------- */
  function budget() {
    var level = LE.perf && LE.perf.level ? LE.perf.level() : 'high';
    var mem = navigator.deviceMemory || 8;
    if (mem <= 2) level = 'low';
    return { level: level, work: level === 'low' ? 1600 : 2048, batch: level === 'low' ? 3 : level === 'mid' ? 5 : 8 };
  }

  /* ---------- the look ---------- */
  /* → Promise<{ steps, fx, notes, name }> for a kit's look (a premium look, a saved recipe 1.x/2.0, or none). */
  function prepLook(c, look) {
    look = look || { source: 'none' };
    if (look.source === 'none' || !look.id) return Promise.resolve({ steps: [], fx: null, notes: [], name: 'No look' });
    var R = LE.recipes, R2 = LE.recipes2, SR = window.LEStudioRecipes;
    var wf = look.source === 'look' ? (R && R.find ? R.find('pro-' + look.id) : null) : (R && R.find ? R.find(look.id) : null);
    if (!wf && LE.userRecipes && LE.userRecipes.all) wf = LE.userRecipes.all().filter(function (r) { return r.metadata.id === look.id; })[0];
    if (!wf) return Promise.reject(new Error('That look is not on this device.'));
    var s = clamp(num(look.strength, 80), 0, 100);
    if (R2 && R2.isV2(wf)) {
      if (!SR || !SR.prepare) return Promise.reject(new Error('Looks need the studio’s recipes.'));
      return SR.prepare(c || window.LEStudio, wf).then(function (rec) {
        var free = rec.entries.filter(function (e) { return !rec.maps.some(function (m) { return R2.needsMap(e, m); }); });
        var left = rec.entries.length - free.length;
        return { steps: R.prepare(rec.wf, { intensity: s, allowSkip: true }).steps, fx: R2.scale(free, s), name: wf.metadata.name,
          notes: rec.notes.concat(left ? [(left === 1 ? 'One effect was' : left + ' effects were') + ' left out: a sneak peek has no depth or face map for each photo.'] : []) };
      });
    }
    return Promise.resolve({ steps: R.prepare(wf, { intensity: s, allowSkip: true }).steps, fx: null, notes: [], name: wf.metadata.name });
  }
  function canvas(w, h) { var cv = d.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); return cv; }
  function release(cv) { if (cv && cv.getContext && cv.width) { cv.width = 1; cv.height = 1; } else if (cv && cv.close) cv.close(); }
  /* source canvas → the look applied (steps, then the renderer's entries), a new canvas */
  function applyLook(src, prep) {
    var p = prep && prep.steps && prep.steps.length && LE.applySteps ? LE.applySteps(src, prep.steps).then(function (r) { return r.canvas; }) : Promise.resolve(src);
    return p.then(function (cv) {
      if (!prep || !prep.fx || !prep.fx.length || !(LE.fx && LE.fx.apply)) return cv;
      var out = LE.fx.apply(cv, { fx: prep.fx }), pad = (out._fx && out._fx.padPx) || 0;
      var res = canvas(cv.width, cv.height);
      res.getContext('2d').drawImage(out, -pad, -pad);
      if (cv !== src) release(cv);
      return res;
    });
  }

  /* ---------- sizes ---------- */
  function drawCover(g, img, x, y, w, h, fy) {
    var iw = img.width, ih = img.height, A = iw / ih, T = w / h, sx = 0, sy = 0, sw = iw, sh = ih;
    if (A > T) { sw = ih * T; sx = (iw - sw) / 2; } else { sh = iw / T; sy = clamp((ih - sh) * (fy == null ? 0.42 : fy), 0, ih - sh); }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  /* A soft, darkened, blurred fill of the photo behind it (stories with a landscape photo). */
  function backdrop(g, img, W, H) {
    var small = canvas(Math.max(8, W / 24), Math.max(8, H / 24));
    var sg = small.getContext('2d');
    sg.imageSmoothingQuality = 'high';
    drawCover(sg, img, 0, 0, small.width, small.height, 0.5);
    g.save();
    g.imageSmoothingQuality = 'high';
    if ('filter' in g) g.filter = 'blur(' + Math.round(W / 60) + 'px)';
    g.drawImage(small, -W * 0.06, -H * 0.06, W * 1.12, H * 1.12);
    g.restore();
    g.fillStyle = 'rgba(12, 10, 8, 0.32)';
    g.fillRect(0, 0, W, H);
    release(small);
  }
  /* The photo (already with its look) in one size: a new canvas. */
  function compose(img, size, cap) {
    var W = size.w, H = size.h;
    if (size.fit === 'long') {
      var lim = Math.min(size.w, cap || size.w), k = Math.min(1, lim / Math.max(img.width, img.height));
      var out = canvas(img.width * k, img.height * k), og = out.getContext('2d');
      og.imageSmoothingQuality = 'high'; og.drawImage(img, 0, 0, out.width, out.height);
      return out;
    }
    var cv = canvas(W, H), g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    var ar = img.width / img.height;
    if (size.fit === 'cover' || ar <= 0.68) { drawCover(g, img, 0, 0, W, H); return cv; }
    /* story and status: the whole photo over its own soft backdrop; status keeps clear of WhatsApp's top and bottom bars */
    backdrop(g, img, W, H);
    var top = size.fit === 'status' ? H * 0.14 : H * 0.08, bottom = size.fit === 'status' ? H * 0.2 : H * 0.12;
    var mx = size.fit === 'status' ? W * 0.06 : 0;
    var bw = W - 2 * mx, bh = H - top - bottom, fw = bw, fh = fw / ar;
    if (fh > bh) { fh = bh; fw = fh * ar; }
    var fx = (W - fw) / 2, fy = top + (bh - fh) / 2 - H * 0.02;
    g.save();
    g.shadowColor = 'rgba(0, 0, 0, 0.35)'; g.shadowBlur = W / 40; g.shadowOffsetY = W / 160;
    g.drawImage(img, fx, fy, fw, fh);
    g.restore();
    return cv;
  }

  /* ---------- watermark ---------- */
  var FONT = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif';
  function fontReady() {
    var p = [];
    if (LE.fonts && LE.fonts.load) p.push(Promise.resolve(LE.fonts.load('Cormorant Garamond', { weights: [500, 600] })).catch(function () {}));
    if (d.fonts && d.fonts.load) p.push(d.fonts.load('500 40px "Cormorant Garamond"').catch(function () {}));
    return Promise.all(p);
  }
  /* wm: { type, text, position, opacity, size }; logo: an image (CanvasImageSource) for type "logo" */
  function watermark(g, W, H, wm, logo, scale, ink) {
    if (!wm || wm.type === 'none') return;
    var S = Math.min(W, H), m = Math.round(S * 0.04), pos = wm.position || 'br';
    var size = clamp(num(wm.size, 0.032), 0.015, 0.2) * S * (scale || 1);
    var bw, bh;
    g.save();
    g.globalAlpha = clamp(num(wm.opacity, 0.8), 0.1, 1);
    if (wm.type === 'logo' && logo && logo.width) {
      bh = size * 2.2; bw = bh * logo.width / logo.height;
      if (bw > W * 0.32) { bw = W * 0.32; bh = bw * logo.height / logo.width; }
    } else {
      var text = str(wm.text).trim();
      if (!text) { g.restore(); return; }
      text = text.toUpperCase();
      g.font = '600 ' + Math.round(size) + 'px ' + FONT;
      if ('letterSpacing' in g) g.letterSpacing = Math.round(size * 0.22) + 'px';
      bw = g.measureText(text).width; bh = size;
    }
    var x = pos === 'bl' || pos === 'tl' ? m : pos === 'bc' || pos === 'cc' ? (W - bw) / 2 : W - m - bw;
    var y = pos === 'tl' || pos === 'tr' ? m : pos === 'cc' ? (H - bh) / 2 : H - m - bh;
    /* on a photo: white with a soft shadow; on a light collage paper: warm ink, no shadow */
    if (!ink) { g.shadowColor = 'rgba(0, 0, 0, 0.38)'; g.shadowBlur = Math.max(2, size * 0.35); g.shadowOffsetY = Math.max(1, size * 0.04); }
    if (wm.type === 'logo' && logo && logo.width) g.drawImage(logo, x, y, bw, bh);
    else { g.fillStyle = ink || '#FFFFFF'; g.textBaseline = 'top'; g.fillText(str(wm.text).trim().toUpperCase(), x, y); }
    g.restore();
  }

  /* ---------- teaser collages (the collage builder's layouts and looks, drawn straight onto a canvas) ---------- */
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function rotated(g, x, y, w, h, deg, fn) {
    g.save();
    if (deg) { g.translate(x + w / 2, y + h / 2); g.rotate(deg * Math.PI / 180); g.translate(-(x + w / 2), -(y + h / 2)); }
    fn(); g.restore();
  }
  function shape(g, s) {
    if (!s || s.type !== 'shape' || !s.fill || s.fill.type !== 'solid') return;
    if (s.shape !== 'rect' && s.shape !== 'line') return;
    rotated(g, s.x, s.y, s.w, s.h, s.rotation || 0, function () {
      if (s.shape === 'line' && s.stroke) {
        g.strokeStyle = s.stroke.color; g.lineWidth = s.stroke.width || 2;
        if (s.stroke.dash && g.setLineDash) g.setLineDash(s.stroke.dash);
        g.beginPath(); g.moveTo(s.x, s.y + s.h / 2); g.lineTo(s.x + s.w, s.y + s.h / 2); g.stroke();
        return;
      }
      if (s.shadow) { g.shadowColor = s.shadow.color; g.shadowBlur = s.shadow.blur; g.shadowOffsetX = s.shadow.x || 0; g.shadowOffsetY = s.shadow.y || 0; }
      g.fillStyle = s.fill.color; rrect(g, s.x, s.y, s.w, s.h, s.radius || 0); g.fill();
    });
  }
  /* images: CanvasImageSource[], style id, W×H → canvas */
  function collage(images, styleId, W, H, wm, logo) {
    var C = LE.collage;
    if (!C || !C.place) throw new Error('The collage builder is not loaded.');
    var n = clamp(images.length, 1, 20);
    var meta = { style: styleId, order: images.map(function (_, i) { return i; }).slice(0, n), layout: '' };
    var aspects = images.map(function (im) { return im.width / im.height; });
    var pl = C.place(meta, W, H, { aspects: aspects });
    var look = C.lookFor(styleId, W, H);
    var cv = canvas(W, H), g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = look.bg || '#FFFFFF'; g.fillRect(0, 0, W, H);
    pl.decor.filter(function (x) { return x.at === 'back'; }).forEach(function (x) { shape(g, x.spec); });
    pl.decor.filter(function (x) { return x.at === 'card'; }).forEach(function (x) { shape(g, x.spec); });
    pl.photos.forEach(function (p, i) {
      var img = images[i]; if (!img) return;
      rotated(g, p.x, p.y, p.w, p.h, p.rotation, function () {
        var bwid = p.border ? p.border.width : 0;
        if (p.shadow || bwid) {
          g.save();
          if (p.shadow) { g.shadowColor = p.shadow.color; g.shadowBlur = p.shadow.blur; g.shadowOffsetX = p.shadow.x || 0; g.shadowOffsetY = p.shadow.y || 0; }
          g.fillStyle = bwid ? p.border.color : (look.bg || '#FFFFFF');
          rrect(g, p.x - bwid, p.y - bwid, p.w + 2 * bwid, p.h + 2 * bwid, (p.radius || 0) + bwid); g.fill();
          g.restore();
        }
        g.save();
        if (p.maskPath && window.Path2D) { g.translate(p.x, p.y); g.clip(new Path2D(p.maskPath)); g.translate(-p.x, -p.y); }
        else if (p.mask === 'circle' || p.mask === 'ellipse') { g.beginPath(); g.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w / 2, p.h / 2, 0, 0, Math.PI * 2); g.clip(); }
        else { rrect(g, p.x, p.y, p.w, p.h, p.radius || 0); g.clip(); }
        drawCover(g, img, p.x, p.y, p.w, p.h);
        g.restore();
      });
    });
    pl.decor.filter(function (x) { return x.at === 'front'; }).forEach(function (x) { shape(g, x.spec); });
    var bgc = /^#([0-9a-f]{6})$/i.exec(look.bg || ''), lum = bgc ? (0.2126 * parseInt(bgc[1].slice(0, 2), 16) + 0.7152 * parseInt(bgc[1].slice(2, 4), 16) + 0.0722 * parseInt(bgc[1].slice(4, 6), 16)) / 255 : 1;
    /* the mark sits on the paper when the style leaves a margin there, otherwise on the photos */
    var onPaper = (look.margin || 0) >= Math.min(W, H) * 0.03 && lum > 0.6;
    watermark(g, W, H, wm, logo, 0.9, onPaper ? '#3A322B' : null);
    return cv;
  }
  /* Which photos go in the teasers: favourites first, then evenly spread picks; each teaser gets different photos where it can. */
  function teaserPicks(total, favs, k) {
    var stylesN = k.collages.styles.slice(0, k.collages.count).map(function (id) { return (STYLES.filter(function (s) { return s.id === id; })[0] || STYLES[0]).n; });
    var order = (favs || []).filter(function (i) { return i >= 0 && i < total; });
    var step = total / Math.max(1, stylesN.reduce(function (a, b) { return a + b; }, 0));
    for (var f = 0; order.length < total && f < total * 2; f++) { var i = Math.floor((f * step + step / 2) % total); if (order.indexOf(i) < 0) order.push(i); }
    for (var j = 0; j < total; j++) if (order.indexOf(j) < 0) order.push(j);
    var at = 0;
    return stylesN.map(function (n) {
      var pick = [];
      n = Math.min(n, total);
      for (var q = 0; q < n; q++) { pick.push(order[at % order.length]); at++; }
      return pick;
    });
  }

  /* ---------- contact sheet (pdf-lib, standard fonts) ---------- */
  var pdfLib = null;
  function needPdfLib() {
    if (window.PDFLib && window.PDFLib.PDFDocument) return Promise.resolve(window.PDFLib);
    if (!pdfLib) pdfLib = (LE.lazy ? Promise.resolve(LE.lazy(VENDOR + 'pdf-lib.min.js')) : Promise.reject(new Error('no loader'))).then(function () { return window.PDFLib; });
    pdfLib.catch(function () { pdfLib = null; });
    return pdfLib;
  }
  function ascii(s) { return str(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/·/g, '-').replace(/[^\x20-\x7E]/g, ''); }
  /* thumbs: [{ name, bytes (jpeg), w, h }] → Uint8Array */
  function contactSheet(thumbs, meta) {
    meta = meta || {};
    return needPdfLib().then(function (L) {
      return L.PDFDocument.create().then(function (pdf) {
        return Promise.all([pdf.embedFont(L.StandardFonts.Helvetica), pdf.embedFont(L.StandardFonts.HelveticaBold)]).then(function (F) {
          var PW = 595.28, PH = 841.89, M = 36, cols = 4, rows = 5, gap = 12, head = 64;
          var cw = (PW - 2 * M - (cols - 1) * gap) / cols, ch = (PH - 2 * M - head - 20 - (rows - 1) * gap) / rows, capH = 14;
          var per = cols * rows, pages = Math.max(1, Math.ceil(thumbs.length / per));
          var ink = L.rgb(0.09, 0.08, 0.1), soft = L.rgb(0.42, 0.4, 0.44), line = L.rgb(0.88, 0.87, 0.86);
          var title = ascii(meta.title || 'Sneak peek'), sub = ascii([meta.by, meta.date, thumbs.length + ' photos'].filter(Boolean).join('  -  '));
          return thumbs.reduce(function (pr, t, i) {
            return pr.then(function (pgs) {
              var pi = Math.floor(i / per);
              if (!pgs[pi]) {
                var pg = pdf.addPage([PW, PH]);
                pg.drawText(title, { x: M, y: PH - M - 20, size: 18, font: F[1], color: ink });
                pg.drawText(sub, { x: M, y: PH - M - 38, size: 9.5, font: F[0], color: soft });
                pg.drawLine({ start: { x: M, y: PH - M - head + 12 }, end: { x: PW - M, y: PH - M - head + 12 }, thickness: 0.6, color: line });
                pg.drawText('Contact sheet ' + (pi + 1) + ' of ' + pages + '  -  made with JustEdit', { x: M, y: M - 16, size: 7.5, font: F[0], color: soft });
                pgs[pi] = pg;
              }
              var page = pgs[pi], k = i % per, cx = M + (k % cols) * (cw + gap), cy = PH - M - head - Math.floor(k / cols) * (ch + gap) - ch;
              return pdf.embedJpg(t.bytes).then(function (im) {
                var bw = cw, bh = ch - capH, s = Math.min(bw / im.width, bh / im.height), w = im.width * s, h = im.height * s;
                page.drawRectangle({ x: cx, y: cy + capH, width: cw, height: bh, color: L.rgb(0.96, 0.95, 0.94) });
                page.drawImage(im, { x: cx + (bw - w) / 2, y: cy + capH + (bh - h) / 2, width: w, height: h });
                var cap = ('00' + (i + 1)).slice(-3) + '  ' + ascii(t.name);
                while (cap.length > 4 && F[0].widthOfTextAtSize(cap, 7) > cw) cap = cap.slice(0, -2);
                page.drawText(cap, { x: cx, y: cy + 3, size: 7, font: F[0], color: soft });
                return pgs;
              });
            });
          }, Promise.resolve([])).then(function () {
            try { pdf.setTitle(title); pdf.setCreator('JustEdit'); pdf.setProducer('JustEdit sneak-peek kit (pdf-lib)'); } catch (e) { /* metadata is optional */ }
            return pdf.save({ useObjectStreams: true });
          });
        });
      });
    });
  }

  /* ---------- zip: stored entries, data kept as Blobs (the browser may page them out of memory) ---------- */
  var CRC = null;
  function crc32(u8, c) {
    if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var v = n; for (var k = 0; k < 8; k++) v = (v & 1) ? (0xEDB88320 ^ (v >>> 1)) : (v >>> 1); CRC[n] = v >>> 0; } }
    c = c == null ? 0xFFFFFFFF : c;
    for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return c;
  }
  function Zip() { this.parts = []; this.central = []; this.offset = 0; this.count = 0; this.names = {}; this.bytes = 0; }
  Zip.prototype.add = function (name, data) {
    var self = this;
    var u = name, j = 2; while (self.names[u]) u = name.replace(/(\.[^.]+)?$/, '-' + (j++) + '$1'); self.names[u] = 1;
    var get = data instanceof Uint8Array ? Promise.resolve(data) : data.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return get.then(function (bytes) {
      var crc = (crc32(bytes) ^ 0xFFFFFFFF) >>> 0, nm = new TextEncoder().encode(u), len = bytes.length;
      var now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF, dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
      var loc = new DataView(new ArrayBuffer(30));
      loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(10, dt, true); loc.setUint16(12, dd, true);
      loc.setUint32(14, crc, true); loc.setUint32(18, len, true); loc.setUint32(22, len, true); loc.setUint16(26, nm.length, true);
      self.parts.push(new Uint8Array(loc.buffer), nm, data instanceof Uint8Array ? data : data);
      var cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(12, dt, true); cen.setUint16(14, dd, true);
      cen.setUint32(16, crc, true); cen.setUint32(20, len, true); cen.setUint32(24, len, true); cen.setUint16(28, nm.length, true); cen.setUint32(42, self.offset, true);
      self.central.push(new Uint8Array(cen.buffer), nm);
      self.offset += 30 + nm.length + len; self.count++; self.bytes += len;
      return u;
    });
  };
  Zip.prototype.blob = function () {
    var size = this.central.reduce(function (s, p) { return s + p.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, this.count, true); end.setUint16(10, this.count, true); end.setUint32(12, size, true); end.setUint32(16, this.offset, true);
    return new Blob(this.parts.concat(this.central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  };

  /* ---------- the profile (LE.profile, read defensively: it may not be there, or may answer later) ---------- */
  function profile() {
    var P = LE.profile;
    if (!P) return Promise.resolve(null);
    var v = null;
    try { v = typeof P.get === 'function' ? P.get() : typeof P.current === 'function' ? P.current() : P.data || P; } catch (e) { v = null; }
    return Promise.resolve(v).then(function (p) {
      if (!p || typeof p !== 'object') return null;
      var b = p.brand && typeof p.brand === 'object' ? p.brand : {};
      var name = clean(p.business || p.studio || b.name || p.brand && typeof p.brand === 'string' && p.brand || p.name || p.displayName || '', 60);
      var lg = p.logo || b.logo || p.mark || '';
      if (lg && typeof lg === 'object') lg = lg.src || lg.dataUrl || lg.url || '';
      lg = /^(data:image\/(png|jpeg|webp|svg\+xml);|blob:)/.test(str(lg)) ? str(lg) : '';
      return name || lg ? { name: name, logo: lg } : null;
    }, function () { return null; });
  }
  function loadImage(src) {
    return new Promise(function (res, rej) { if (!src) { res(null); return; } var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('The logo could not be read.')); }; im.src = src; });
  }

  /* ---------- the run ---------- */
  function baseName(f, i) { return (str(f && f.name).replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'photo') + ''; }
  function tick(ms) { return new Promise(function (r) { setTimeout(r, ms || 0); }); }
  function toJpeg(cv, q) {
    if (LE.exportImage) return LE.exportImage(cv, { format: 'jpeg', quality: q });
    return new Promise(function (r) { cv.toBlob(r, 'image/jpeg', q); });
  }
  /* run(files, kit, { c, onProgress(done, total, label), favourites: [indexes], logo: CanvasImageSource, wm overrides }) →
     { done: Promise<{ count, failed, cancelled, zip, name, files, teasers: [Blob], sheet: Blob, notes, bytes, workSize }>, cancel() } */
  function run(files, k, opts) {
    opts = opts || {};
    var v = validateKit(k);
    var state = { running: true, cancelled: false };
    var job = { state: state, cancel: function () { state.cancelled = true; } };
    if (!v.ok) { job.done = Promise.reject(new Error(v.errors[0])); state.running = false; return job; }
    k = v.kit;
    var list = (files || []).filter(function (f) { return f && (!f.type || /^image\//.test(f.type)); }).slice(0, MAX_PHOTOS);
    var B = budget();
    var sizes = SIZES.filter(function (s) { return k.sizes.indexOf(s.id) >= 0; });
    var teaserN = k.collages.count;
    var total = list.length * (sizes.length + 1) + teaserN + (k.contactSheet ? 1 : 0) + 1;
    var done = 0, notes = [], failed = [];
    function step(label) { done++; if (opts.onProgress) opts.onProgress(Math.min(done, total), total, label); }
    function stop() { if (state.cancelled) { var e = new Error('Cancelled'); e.cancelled = true; throw e; } }
    var zip = new Zip();
    var ev = slug(k.metadata.event || k.metadata.name) || 'sneak-peek';
    var root = ev + '/';
    var picks = teaserN ? teaserPicks(list.length, opts.favourites, k) : [];
    var want = {}; picks.forEach(function (p) { p.forEach(function (i) { want[i] = 1; }); });
    var keep = {}, thumbs = [], teasers = [], sheet = null;
    var prep = null, logo = opts.logo || null, wm = Object.assign({}, k.watermark, opts.watermark || {});
    job.done = Promise.resolve().then(function () {
      if (!list.length) throw new Error('Choose photos for the sneak peek.');
      return Promise.all([prepLook(opts.c, k.look).then(function (p) { prep = p; notes = notes.concat(p.notes || []); }), fontReady(),
        (!logo && wm.type === 'logo' && wm.image) ? loadImage(wm.image).then(function (im) { logo = im; }) : null]);
    }).then(function () {
      if (wm.type === 'logo' && !logo) { notes.push('No logo was given, so the photos have no watermark.'); wm.type = 'none'; }
      var i = 0;
      function next() {
        stop();
        if (i >= list.length) return Promise.resolve();
        var idx = i++, f = list[idx], nm = ('00' + (idx + 1)).slice(-3) + '-' + baseName(f, idx);
        step('Photo ' + (idx + 1) + ' of ' + list.length + ' · the look');
        var work = null;
        return LE.load(f).then(function (full) {
          work = LE.fit(full, B.work);
          if (work !== full) release(full);
          return applyLook(work, prep);
        }).then(function (graded) {
          if (graded !== work) release(work);
          work = graded;
          return sizes.reduce(function (p, s) {
            return p.then(function () {
              stop();
              var cv = compose(work, s, B.work);
              watermark(cv.getContext('2d'), cv.width, cv.height, wm, logo);
              return toJpeg(cv, Math.min(0.95, s.q * k.export.quality / 88)).then(function (blob) {
                release(cv);
                step('Photo ' + (idx + 1) + ' of ' + list.length + ' · ' + s.name);
                return zip.add(root + s.dir + '/' + nm + '.jpg', blob);
              });
            });
          }, Promise.resolve()).then(function () {
            /* a small copy for the contact sheet, a medium one for teasers */
            var tk = Math.min(1, 360 / Math.max(work.width, work.height)), t = canvas(work.width * tk, work.height * tk);
            t.getContext('2d').drawImage(work, 0, 0, t.width, t.height);
            var jobs = [toJpeg(t, 0.8).then(function (b) { release(t); return b.arrayBuffer(); }).then(function (buf) { thumbs[idx] = { name: f.name || nm, bytes: new Uint8Array(buf) }; })];
            if (want[idx]) {
              var mk = Math.min(1, 1100 / Math.max(work.width, work.height)), m = canvas(work.width * mk, work.height * mk);
              m.getContext('2d').drawImage(work, 0, 0, m.width, m.height);
              jobs.push(toJpeg(m, 0.9).then(function (b) { release(m); keep[idx] = b; }));
            }
            return Promise.all(jobs);
          });
        }).catch(function (e) {
          if (e && e.cancelled) throw e;
          failed.push(f.name || 'photo');
        }).then(function () {
          release(work); work = null;
          /* a breath between batches so the device can free memory and draw the progress */
          return tick((idx + 1) % B.batch === 0 ? 40 : 0);
        }).then(next);
      }
      return next();
    }).then(function () {
      return picks.reduce(function (p, pick, t) {
        return p.then(function () {
          stop();
          var style = k.collages.styles[t];
          var ims = pick.filter(function (ix) { return keep[ix]; });
          if (!ims.length) return null;
          return Promise.all(ims.map(function (ix) { return createImageBitmap(keep[ix]); })).then(function (bmps) {
            var cv = collage(bmps, style, 1080, 1350, wm, logo);
            bmps.forEach(release);
            return toJpeg(cv, 0.9).then(function (blob) {
              release(cv);
              teasers.push({ name: 'teaser-' + (t + 1) + '-' + style + '.jpg', blob: blob, style: style });
              step('Teaser ' + (t + 1) + ' · ' + (STYLES.filter(function (s) { return s.id === style; })[0] || {}).name);
              return zip.add(root + 'teasers/teaser-' + (t + 1) + '-' + style + '.jpg', blob);
            });
          });
        });
      }, Promise.resolve());
    }).then(function () {
      stop();
      keep = {};
      if (!k.contactSheet) return null;
      var list2 = thumbs.filter(Boolean);
      if (!list2.length) return null;
      return profile().then(function (pr) {
        return contactSheet(list2, { title: (k.metadata.event || k.metadata.name || 'Sneak peek'), by: wm.text || (pr && pr.name) || '', date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) });
      }).then(function (bytes) {
        sheet = new Blob([bytes], { type: 'application/pdf' });
        step('Contact sheet');
        return zip.add(root + 'contact-sheet.pdf', bytes);
      });
    }).then(function () {
      stop();
      return zip.add(root + LE.files.nameFor('sneak-peek', 'kit'), new TextEncoder().encode(kitText(k)));
    }).then(function () {
      step('Packing the zip');
      state.running = false;
      var count = thumbs.filter(Boolean).length;
      if (B.work < 2048 && k.sizes.indexOf('web-2048') >= 0) notes.push('This device made the web copies at ' + B.work + ' px to stay within its memory.');
      var out = { count: count, failed: failed, cancelled: false, zip: count ? zip.blob() : null, name: ev + '-sneak-peek.zip', files: Object.keys(zip.names), teasers: teasers, sheet: sheet, notes: notes, bytes: zip.bytes, workSize: B.work, look: prep && prep.name };
      zip = null; thumbs = null;
      state.result = out;
      return out;
    }).catch(function (e) {
      state.running = false;
      zip = null; thumbs = null; keep = {};
      if (e && e.cancelled) { var r = { count: 0, failed: failed, cancelled: true, zip: null, name: '', files: [], teasers: [], sheet: null, notes: [] }; state.result = r; return r; }
      throw e;
    });
    return job;
  }

  /* ====================================================================== the guided flow (a dialog in the Design Studio) */
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var IC = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>', spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/>', star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    check: '<path d="m5 12 5 5 9-10"/>', down: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M5 20h14"/>', save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    cam: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
  };
  function ic(n) { return SVG + (IC[n] || '') + '</svg>'; }
  function esc(s) { return str(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function h(html) { var t = d.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function fmtBytes(n) { return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function save(blob, name, c) {
    if (c && c.download) { c.download(blob, name); return; }
    var url = URL.createObjectURL(blob), a = d.createElement('a'); a.href = url; a.download = name; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  function lookOptions() {
    var out = [];
    if (LE.looks && LE.looks.groups) LE.looks.groups().forEach(function (g) { out.push({ group: g.name + ' looks', items: LE.looks.list(g.id).map(function (l) { return { value: 'look:' + l.id, label: l.name }; }) }); });
    var mine = LE.userRecipes && LE.userRecipes.all ? LE.userRecipes.all() : [];
    if (mine.length) out.push({ group: 'Your recipes', items: mine.map(function (r) { return { value: 'recipe:' + r.metadata.id, label: r.metadata.name }; }) });
    return out;
  }
  var UI = null;
  /* A modal dialog is drawn above everything else on the page, the studio's message bar included: while this one is open
     the bar moves inside it, so "Choose photos first" or "The zip could not be made" is seen, not hidden under it. */
  function liftToast(c, dlg) {
    var t = c && c.E && c.E.toast;
    if (!t || !dlg || t.parentNode === dlg) return;
    var home = t.parentNode, next = t.nextSibling;
    dlg.appendChild(t);
    dlg.addEventListener('close', function back() {
      dlg.removeEventListener('close', back);
      if (t.parentNode === dlg && home) home.insertBefore(t, next && next.parentNode === home ? next : null);
    });
  }
  function open(c, opts) {
    c = c || window.LEStudio;
    opts = opts || {};
    if (UI && UI.dlg.isConnected) { if (!UI.dlg.open) UI.dlg.showModal(); liftToast(c, UI.dlg); return UI; }
    var start = opts.kit ? validateKit(opts.kit) : null;
    var K = start && start.ok ? start.kit : (kits()[0] || defaults());
    var S = { kit: JSON.parse(JSON.stringify(K)), files: [], favs: [], urls: [], logo: null, job: null, result: null, remember: true };
    var B = budget();
    var dlg = h('<dialog class="wfk wfk-sneak" aria-labelledby="wfk-sp-title"></dialog>');
    var lookSel = '<option value="none">No look (as shot)</option>' + lookOptions().map(function (g) { return '<optgroup label="' + esc(g.group) + '">' + g.items.map(function (it) { return '<option value="' + esc(it.value) + '">' + esc(it.label) + '</option>'; }).join('') + '</optgroup>'; }).join('');
    dlg.innerHTML =
      '<div class="wfk-shell">' +
      '<header class="wfk-head"><span class="wfk-badge">' + ic('cam') + '</span><div class="wfk-titles"><h2 id="wfk-sp-title">Sneak peek kit</h2>' +
      '<p>Same-day previews: one look on every photo, your mark, teaser collages and every size, in one zip. On this device; nothing is uploaded.</p></div>' +
      '<button type="button" class="wfk-x" data-a="close" aria-label="Close">' + ic('x') + '</button></header>' +
      '<div class="wfk-body"><div class="wfk-main">' +
      '<section class="wfk-sec" aria-labelledby="wsp-h1"><h3 id="wsp-h1"><span class="wfk-num">1</span>Photos <small data-count></small></h3>' +
      '<button type="button" class="wfk-drop wsp-drop" data-a="pick" data-le-help="wf.sneak.photos">' + ic('up') + '<span><b>Choose 10 to 60 photos</b><small>or drop them here · tap ☆ on your favourites for the teasers</small></span></button>' +
      '<ul class="wsp-grid" aria-label="Chosen photos"></ul></section>' +
      '<section class="wfk-sec" aria-labelledby="wsp-h2"><h3 id="wsp-h2"><span class="wfk-num">2</span>Look</h3><div class="wfk-grid">' +
      '<label class="wfk-f" data-le-help="wf.sneak.look"><span>One look on every photo</span><select class="wfk-in" data-k="look">' + lookSel + '</select></label>' +
      '<label class="wfk-f" data-le-help="wf.sneak.strength"><span>Strength <b data-strength-v></b></span><input type="range" class="wsp-range" data-k="strength" min="0" max="100" step="1"></label>' +
      '</div></section>' +
      '<section class="wfk-sec" aria-labelledby="wsp-h3"><h3 id="wsp-h3"><span class="wfk-num">3</span>Watermark</h3>' +
      '<div class="wfk-seg" role="radiogroup" aria-label="Watermark" data-le-help="wf.sneak.watermark"><button type="button" role="radio" data-wm="none">None</button><button type="button" role="radio" data-wm="text">Name</button><button type="button" role="radio" data-wm="logo">Logo</button></div>' +
      '<div class="wfk-grid" data-wm-opts>' +
      '<label class="wfk-f" data-wm-text><span>Name on the photos</span><input class="wfk-in" data-k="wmText" maxlength="60" autocomplete="organization" placeholder="Your studio"></label>' +
      '<div class="wfk-f" data-wm-logo><span>Logo</span><div class="wfk-sig"><button type="button" class="btn btn-ghost btn-sm" data-a="logo">' + ic('up') + '<span>Choose a PNG</span></button><img alt="Your logo" hidden></div></div>' +
      '<details class="le-fold wfk-fold wfk-wide" data-le-fold="wf.sneak.wm-more"><summary>Position, opacity and size</summary><div class="wfk-grid">' +
      '<div class="wfk-f" data-le-help="wf.sneak.position"><span id="wsp-pos-l">Place</span><div class="wfk-seg wsp-pos" role="radiogroup" aria-labelledby="wsp-pos-l">' + [['bl', 'Bottom left'], ['bc', 'Bottom centre'], ['br', 'Bottom right'], ['cc', 'Centre']].map(function (p) { return '<button type="button" role="radio" data-pos="' + p[0] + '" aria-label="' + p[1] + '" title="' + p[1] + '"><i class="wsp-dot wsp-' + p[0] + '"></i></button>'; }).join('') + '</div></div>' +
      '<label class="wfk-f" data-le-help="wf.sneak.opacity"><span>Opacity <b data-op-v></b></span><input type="range" class="wsp-range" data-k="opacity" min="20" max="100" step="5"></label>' +
      '<label class="wfk-f" data-le-help="wf.sneak.wmsize"><span>Size</span><input type="range" class="wsp-range" data-k="wmSize" min="15" max="80" step="1"></label>' +
      '</div></details>' +
      '</div></section>' +
      '<section class="wfk-sec" aria-labelledby="wsp-h4"><h3 id="wsp-h4"><span class="wfk-num">4</span>Teaser collages</h3>' +
      '<div class="wfk-seg" role="radiogroup" aria-label="Number of teasers" data-le-help="wf.sneak.collages">' + [0, 1, 2, 3].map(function (n) { return '<button type="button" role="radio" data-cn="' + n + '">' + (n ? n : 'None') + '</button>'; }).join('') + '</div>' +
      '<div class="wfk-chips" data-styles aria-label="Collage styles, in order" data-le-help="wf.sneak.styles">' + STYLES.map(function (s) { return '<button type="button" class="wfk-chip" data-style="' + s.id + '" aria-pressed="false">' + esc(s.name) + '</button>'; }).join('') + '</div>' +
      '</section>' +
      '<section class="wfk-sec" aria-labelledby="wsp-h5"><h3 id="wsp-h5"><span class="wfk-num">5</span>Sizes</h3>' +
      '<div class="wfk-chips" data-le-help="wf.sneak.sizes">' + SIZES.map(function (s) { return '<button type="button" class="wfk-chip wsp-size" data-size="' + s.id + '" aria-pressed="false"><b>' + esc(s.name) + '</b><small>' + (s.fit === 'long' ? 'long edge ' + s.w : s.w + '×' + s.h) + '</small></button>'; }).join('') + '</div>' +
      '<details class="le-fold wfk-fold" data-le-fold="wf.sneak.more"><summary>Contact sheet and event name</summary><div class="wfk-sec-more">' +
      '<label class="wfk-check" data-le-help="wf.sneak.contact"><input type="checkbox" data-k="contactSheet"><span>Contact sheet PDF <small>(every photo on A4, numbered)</small></span></label>' +
      '<div class="wfk-grid"><label class="wfk-f" data-le-help="wf.sneak.event"><span>Event name <small>(names the zip and the contact sheet)</small></span><input class="wfk-in" data-k="event" maxlength="80" placeholder="Aarav &amp; Meera · Sangeet"></label></div>' +
      '</div></details>' +
      '</section>' +
      '</div>' +
      '<aside class="wfk-side" aria-label="Preview">' +
      '<div class="wfk-preview wsp-preview"><div class="wsp-canvas" aria-live="polite"><p class="wfk-note">Choose photos to see the look and your mark.</p></div>' +
      '<button type="button" class="wfk-chip wsp-compare" data-a="compare" aria-pressed="false">' + ic('eye') + '<span>Hold to compare</span></button></div>' +
      '<p class="wfk-sum" data-sum></p>' +
      '<p class="wfk-note" data-device></p>' +
      '</aside></div>' +
      '<footer class="wfk-foot">' +
      '<label class="wfk-check wfk-remember" data-le-help="wf.sneak.save"><input type="checkbox" data-k="remember" checked><span>Save these settings as a kit <small>(on this device)</small></span></label>' +
      '<div class="wfk-run" hidden><div class="wfk-bar"><i></i></div><span class="wfk-run-t" aria-live="polite"></span><button type="button" class="btn btn-ghost btn-sm" data-a="cancel">Cancel</button></div>' +
      '<button type="button" class="btn btn-gold wfk-go" data-a="go">' + ic('spark') + '<span>Make the sneak peek</span></button>' +
      '</footer>' +
      '<div class="wfk-result" hidden></div></div>';
    d.body.appendChild(dlg);
    UI = { dlg: dlg, S: S, c: c };
    var $ = function (s) { return dlg.querySelector(s); }, $$ = function (s) { return [].slice.call(dlg.querySelectorAll(s)); };
    /* defaults from the profile */
    profile().then(function (p) {
      if (!p) return;
      S.profile = p;
      if (!S.kit.watermark.text && p.name) { S.kit.watermark.text = p.name; $('[data-k="wmText"]').value = p.name; }
      if (p.logo && !S.kit.watermark.image) loadImage(p.logo).then(function (im) { S.logo = im; if (S.kit.watermark.type === 'logo') paint(); }).catch(function () {});
      paint();
    });
    if (S.kit.watermark.image) loadImage(S.kit.watermark.image).then(function (im) { S.logo = im; paint(); }).catch(function () {});
    /* fill */
    var lk = S.kit.look;
    $('[data-k="look"]').value = lk.source === 'none' ? 'none' : lk.source + ':' + lk.id;
    if (!$('[data-k="look"]').value) $('[data-k="look"]').value = 'none';
    $('[data-k="strength"]').value = lk.strength;
    $('[data-k="wmText"]').value = S.kit.watermark.text;
    $('[data-k="opacity"]').value = Math.round(S.kit.watermark.opacity * 100);
    $('[data-k="wmSize"]').value = Math.round(S.kit.watermark.size * 1000);
    $('[data-k="contactSheet"]').checked = S.kit.contactSheet;
    $('[data-k="event"]').value = S.kit.metadata.event;
    /* A saved kit that uses what is folded away opens the fold by itself. */
    if (S.kit.metadata.event) { var mf = $('[data-le-fold="wf.sneak.more"]'); if (mf) { mf.open = true; mf.setAttribute('data-le-active', '1'); } }
    $('[data-k="look"]').onchange = function () {
      var v = this.value;
      if (v === 'none') S.kit.look = { source: 'none', id: '', strength: S.kit.look.strength };
      else { var p = v.split(':'); var meta = p[0] === 'look' && LE.looks ? LE.looks.get(p[1]) : null; S.kit.look = { source: p[0], id: p[1], strength: meta ? meta.strength : S.kit.look.strength }; $('[data-k="strength"]').value = S.kit.look.strength; }
      paint(true);
    };
    $('[data-k="strength"]').oninput = function () { S.kit.look.strength = Number(this.value); paint(true); };
    $('[data-k="wmText"]').oninput = function () { S.kit.watermark.text = clean(this.value, 60); paint(); };
    $('[data-k="opacity"]').oninput = function () { S.kit.watermark.opacity = Number(this.value) / 100; paint(); };
    $('[data-k="wmSize"]').oninput = function () { S.kit.watermark.size = Number(this.value) / 1000; paint(); };
    $('[data-k="contactSheet"]').onchange = function () { S.kit.contactSheet = this.checked; paint(); };
    $('[data-k="event"]').oninput = function () { S.kit.metadata.event = clean(this.value, 80); paint(); };
    $('[data-k="remember"]').onchange = function () { S.remember = this.checked; };
    function radios(attr, fn) {
      $$('[' + attr + ']').forEach(function (b) {
        b.addEventListener('click', function () { fn(b.getAttribute(attr)); paint(); });
        b.addEventListener('keydown', function (e) {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) < 0) return;
          e.preventDefault();
          var all = $$('[' + attr + ']'), i = all.indexOf(b) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
          var n = all[(i + all.length) % all.length]; n.click(); n.focus();
        });
      });
    }
    radios('data-wm', function (v) { S.kit.watermark.type = v; if (v === 'logo' && !S.logo) pickLogo(); });
    radios('data-pos', function (v) { S.kit.watermark.position = v; });
    radios('data-cn', function (v) {
      S.kit.collages.count = Number(v);
      while (S.kit.collages.styles.length < S.kit.collages.count) { var nx = STYLES.filter(function (t) { return S.kit.collages.styles.indexOf(t.id) < 0; })[0]; S.kit.collages.styles.push(nx.id); }
    });
    $$('[data-style]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-style'), st = S.kit.collages.styles, at = st.indexOf(id);
        if (at >= 0) st.splice(at, 1); else { st.push(id); if (st.length > 3) st.shift(); }
        S.kit.collages.count = Math.max(S.kit.collages.count ? Math.min(3, st.length) : 0, 0);
        if (!st.length) S.kit.collages.count = 0; else if (!S.kit.collages.count) S.kit.collages.count = st.length;
        paint();
      };
    });
    $$('[data-size]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-size'), s = S.kit.sizes, at = s.indexOf(id);
        if (at >= 0) { if (s.length > 1) s.splice(at, 1); else if (c && c.toast) c.toast('Keep at least one size.'); }
        else S.kit.sizes = SIZES.map(function (x) { return x.id; }).filter(function (x) { return x === id || s.indexOf(x) >= 0; });
        paint();
      };
    });
    function pickLogo() {
      var inp = d.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/webp,image/jpeg';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          loadImage(r.result).then(function (im) {
            S.logo = im; S.kit.watermark.type = 'logo';
            /* kept in the kit when small (a PNG mark usually is) */
            S.kit.watermark.image = r.result.length <= 400000 && /^data:image\/(png|jpeg|webp);base64,/.test(r.result) ? r.result : '';
            paint();
          }, function (e) { if (c && c.toast) c.toast(e.message); });
        };
        r.readAsDataURL(f);
      };
      inp.click();
    }
    $('[data-a="logo"]').onclick = pickLogo;
    /* photos */
    function addFiles(list) {
      var room = MAX_PHOTOS - S.files.length, skipped = 0;
      [].slice.call(list || []).forEach(function (f) {
        if (!(/^image\//.test(f.type || '') || /\.(jpe?g|png|webp|heic|avif)$/i.test(f.name || ''))) { skipped++; return; }
        if (room-- <= 0) { skipped++; return; }
        S.files.push(f);
      });
      if (skipped && c && c.toast) c.toast(S.files.length >= MAX_PHOTOS ? 'A sneak peek takes up to ' + MAX_PHOTOS + ' photos.' : skipped + ' file' + (skipped === 1 ? ' was' : 's were') + ' not a photo.');
      drawGrid(); paint(true);
    }
    function pick() {
      var inp = d.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/*';
      inp.onchange = function () { addFiles(inp.files); };
      inp.click();
    }
    $('[data-a="pick"]').onclick = pick;
    dlg.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); dlg.classList.add('is-drop'); } });
    dlg.addEventListener('dragleave', function (e) { if (e.target === dlg) dlg.classList.remove('is-drop'); });
    dlg.addEventListener('drop', function (e) { e.preventDefault(); dlg.classList.remove('is-drop'); addFiles(e.dataTransfer.files); });
    function drawGrid() {
      S.urls.forEach(function (u) { URL.revokeObjectURL(u); }); S.urls = [];
      var ul = $('.wsp-grid'); ul.innerHTML = '';
      S.files.forEach(function (f, i) {
        var u = URL.createObjectURL(f); S.urls.push(u);
        var fav = S.favs.indexOf(i) >= 0;
        var li = h('<li class="wsp-ph' + (fav ? ' is-fav' : '') + '"><img alt="" loading="lazy" decoding="async"><button type="button" class="wsp-star" aria-pressed="' + fav + '" aria-label="Favourite for the teasers: ' + esc(f.name) + '">' + ic('star') + '</button><button type="button" class="wsp-rm" aria-label="Remove ' + esc(f.name) + '">' + ic('x') + '</button></li>');
        li.querySelector('img').src = u;
        li.querySelector('.wsp-star').onclick = function () { var at = S.favs.indexOf(i); if (at >= 0) S.favs.splice(at, 1); else S.favs.push(i); drawGrid(); paint(); };
        li.querySelector('.wsp-rm').onclick = function () { S.files.splice(i, 1); S.favs = S.favs.filter(function (x) { return x !== i; }).map(function (x) { return x > i ? x - 1 : x; }); drawGrid(); paint(i === 0); };
        ul.appendChild(li);
      });
      $('.wsp-drop b').textContent = S.files.length ? 'Add more photos' : 'Choose 10 to 60 photos';
    }
    /* preview: the first photo, with the look, in the portrait post size, with the mark */
    var pvTok = 0, pvTimer = 0, base = null, graded = null, pvLook = '';
    function paint(relook) {
      var k = S.kit, n = S.files.length;
      $$('[data-wm]').forEach(function (b) { var on = b.getAttribute('data-wm') === k.watermark.type; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
      $$('[data-pos]').forEach(function (b) { var on = b.getAttribute('data-pos') === k.watermark.position; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
      $$('[data-cn]').forEach(function (b) { var on = Number(b.getAttribute('data-cn')) === k.collages.count; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
      $$('[data-style]').forEach(function (b) { var at = k.collages.styles.indexOf(b.getAttribute('data-style')); var on = at >= 0 && at < Math.max(1, k.collages.count) && k.collages.count > 0; b.setAttribute('aria-pressed', on); b.classList.toggle('is-on', on); b.setAttribute('data-n', on ? at + 1 : ''); });
      $$('[data-size]').forEach(function (b) { var on = k.sizes.indexOf(b.getAttribute('data-size')) >= 0; b.setAttribute('aria-pressed', on); b.classList.toggle('is-on', on); });
      $('[data-wm-text]').hidden = k.watermark.type !== 'text';
      $('[data-wm-logo]').hidden = k.watermark.type !== 'logo';
      $('[data-wm-opts]').hidden = k.watermark.type === 'none';
      var lg = $('[data-wm-logo] img'); lg.hidden = !S.logo; if (S.logo) lg.src = S.logo.src;
      $('[data-strength-v]').textContent = k.look.source === 'none' ? '' : k.look.strength + '%';
      $('[data-k="strength"]').disabled = k.look.source === 'none';
      $('[data-op-v]').textContent = Math.round(k.watermark.opacity * 100) + '%';
      $('[data-count]').textContent = n ? n + ' chosen' + (S.favs.length ? ' · ' + S.favs.length + ' favourite' + (S.favs.length === 1 ? '' : 's') : '') : '';
      var files = n * k.sizes.length + (n ? k.collages.count : 0) + (n && k.contactSheet ? 1 : 0);
      $('[data-sum]').innerHTML = n ? '<b>' + files + ' files</b> · ' + n + ' photo' + (n === 1 ? '' : 's') + ' × ' + k.sizes.length + ' size' + (k.sizes.length === 1 ? '' : 's') + (k.collages.count ? ' + ' + k.collages.count + ' teaser' + (k.collages.count === 1 ? '' : 's') : '') + (k.contactSheet ? ' + contact sheet' : '') + (n < 10 ? '<br><span class="wsp-hint">Sneak peeks usually have 10 to 60 photos.</span>' : '') : 'Nothing chosen yet.';
      $('[data-device]').textContent = 'Works one photo at a time at ' + B.work + ' px' + (B.level === 'low' ? ' (this device is set to save memory)' : '') + '.';
      clearTimeout(pvTimer);
      pvTimer = setTimeout(function () { preview(relook); }, relook ? 120 : 30);
    }
    function preview(relook) {
      var tok = ++pvTok, box = $('.wsp-canvas'), f = S.files[0];
      if (!f) { base = graded = null; box.innerHTML = '<p class="wfk-note">Choose photos to see the look and your mark.</p>'; return; }
      var key = (f.name + f.size) + '|' + JSON.stringify(S.kit.look);
      var getBase = base && base.key === f.name + f.size ? Promise.resolve(base) : LE.load(f).then(function (full) { var cv = LE.fit(full, 900); if (cv !== full) release(full); base = { key: f.name + f.size, cv: cv }; return base; });
      getBase.then(function (b) {
        if (tok !== pvTok) return null;
        if (graded && pvLook === key) return graded;
        return prepLook(c, S.kit.look).then(function (p) { return applyLook(b.cv, p); }).then(function (g) { if (graded && graded !== b.cv) release(graded); graded = g; pvLook = key; return g; });
      }).then(function (g) {
        if (tok !== pvTok || !g) return;
        return fontReady().then(function () {
          if (tok !== pvTok) return;
          var size = { w: 540, h: 675, fit: 'cover' };
          var src = S.comparing ? base.cv : g;
          var cv = compose(src, size);
          if (!S.comparing) watermark(cv.getContext('2d'), cv.width, cv.height, S.kit.watermark, S.logo);
          cv.className = 'wsp-cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', S.comparing ? 'The first photo as shot' : 'The first photo with the look and your mark');
          box.innerHTML = ''; box.appendChild(cv);
        });
      }).catch(function (e) { if (tok === pvTok) box.innerHTML = '<p class="wfk-note">' + esc((e && e.message) || 'The preview is not available.') + '</p>'; });
    }
    var cmp = $('[data-a="compare"]');
    function setCmp(on) { if (!!S.comparing === on) return; S.comparing = on; cmp.setAttribute('aria-pressed', on); preview(); }
    cmp.addEventListener('pointerdown', function () { setCmp(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { cmp.addEventListener(ev, function () { setCmp(false); }); });
    cmp.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setCmp(true); } });
    cmp.addEventListener('keyup', function () { setCmp(false); });
    /* run */
    $('[data-a="go"]').onclick = go;
    function go() {
      if (S.job) return;
      if (!S.files.length) { if (c && c.toast) c.toast('Choose photos first.'); $('[data-a="pick"]').focus(); return; }
      var v = validateKit(S.kit);
      if (!v.ok) { if (c && c.toast) c.toast(v.errors[0]); return; }
      var start = function () {
        dlg.classList.add('is-running');
        $('.wfk-run').hidden = false; $('.wfk-go').hidden = true;
        var bar = $('.wfk-bar i'), txt = $('.wfk-run-t');
        bar.style.width = '2%'; txt.textContent = 'Getting the look ready…';
        var job = S.job = run(S.files, v.kit, { c: c, favourites: S.favs, logo: S.logo, onProgress: function (a, b, l) { bar.style.width = Math.max(2, Math.round(a / b * 100)) + '%'; txt.textContent = l; } });
        $('[data-a="cancel"]').onclick = function () { job.cancel(); txt.textContent = 'Stopping…'; };
        job.done.then(function (r) {
          if (r.cancelled) { if (c && c.toast) c.toast('Stopped. Nothing was saved.'); return; }
          if (S.remember) { try { saveKit(v.kit); } catch (e) { if (c && c.toast) c.toast(e.message); } }
          S.result = r;
          showResult(r);
          if (LE.support && LE.support.reportSuccess) LE.support.reportSuccess('studio.recipes');
        }, function (e) { if (c && c.toast) c.toast((e && e.message) || 'The sneak peek could not be made.'); }).then(function () {
          S.job = null; dlg.classList.remove('is-running');
          $('.wfk-run').hidden = true; $('.wfk-go').hidden = false;
        });
      };
      if (LE.support && LE.support.gate) LE.support.gate('studio.recipes', { title: 'Sneak peek', run: function () { start(); return Promise.resolve(); } }).catch(function (e) { if (c && c.toast) c.toast((e && e.message) || 'This device cannot run the sneak peek.'); });
      else start();
    }
    function showResult(r) {
      var box = $('.wfk-result');
      box.innerHTML = '<div class="wfk-done is-ok" role="status"><span class="wfk-done-ic">' + ic('check') + '</span><div><h3>Your sneak peek is ready</h3>' +
        '<p>' + r.count + ' photo' + (r.count === 1 ? '' : 's') + (r.look ? ' in “' + esc(r.look) + '”' : '') + ' · ' + r.files.length + ' files · <b>' + fmtBytes(r.zip ? r.zip.size : 0) + '</b>' + (r.failed.length ? ' · ' + r.failed.length + ' could not be read' : '') + '</p>' +
        (r.notes.length ? '<p class="wfk-note">' + esc(r.notes.join(' ')) + '</p>' : '') +
        (S.remember ? '<p class="wfk-note">The kit is saved on this device for the next event. The copy in the zip leaves out the event name, your name and your logo.</p>' : '') + '</div></div>' +
        '<div class="wfk-done-act"><button type="button" class="btn btn-gold" data-r="zip">' + ic('down') + '<span>Download zip</span></button>' +
        (r.sheet ? '<button type="button" class="btn btn-ghost" data-r="sheet">' + ic('file') + '<span>Contact sheet</span></button>' : '') +
        '<button type="button" class="btn btn-ghost" data-r="kit">' + ic('save') + '<span>Kit file</span></button>' +
        '<button type="button" class="wfk-link" data-r="back">Make another</button></div>' +
        '<label class="wfk-check wfk-inside"><input type="checkbox" data-r="mine"><span>Include my details in the kit file <small>(the event name, your name and your logo). Leave this off to share the file.</small></span></label>' +
        (r.teasers.length ? '<div class="wfk-thumbs wsp-teasers" aria-label="Teasers"></div>' : '');
      box.hidden = false; $('.wfk-body').hidden = true; $('.wfk-foot').hidden = true;
      var th = box.querySelector('.wsp-teasers');
      r.teasers.forEach(function (t) { var u = URL.createObjectURL(t.blob); S.urls.push(u); var im = h('<img alt="">'); im.alt = 'Teaser: ' + t.style; im.src = u; th.appendChild(im); });
      box.querySelector('[data-r="zip"]').onclick = function () { save(r.zip, r.name, c); };
      if (r.sheet) box.querySelector('[data-r="sheet"]').onclick = function () { save(r.sheet, r.name.replace(/\.zip$/, '-contact-sheet.pdf'), c); };
      box.querySelector('[data-r="kit"]').onclick = function () { save(new Blob([kitText(S.kit, box.querySelector('[data-r="mine"]').checked)], { type: 'application/json' }), LE.files.nameFor('sneak-peek', 'kit'), c); };
      box.querySelector('[data-r="back"]').onclick = function () { box.hidden = true; $('.wfk-body').hidden = false; $('.wfk-foot').hidden = false; };
      box.querySelector('[data-r="zip"]').focus();
    }
    function close() { if (S.job) S.job.cancel(); dlg.close(); }
    $('[data-a="close"]').onclick = close;
    dlg.addEventListener('close', function () {
      if (S.job) S.job.cancel();
      S.urls.forEach(function (u) { URL.revokeObjectURL(u); }); S.urls = [];
      if (graded && base && graded !== base.cv) release(graded); if (base) release(base.cv);
      dlg.remove(); if (UI && UI.dlg === dlg) UI = null;
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg && !S.job) close(); });
    if (opts.files) addFiles(opts.files);
    drawGrid(); paint(true);
    dlg.showModal();
    liftToast(c, dlg);
    setTimeout(function () { var b = $('[data-a="pick"]'); if (b) b.focus(); }, 40);
    UI.addFiles = addFiles; UI.go = go; UI.close = close; UI.paint = paint;
    return UI;
  }
  /* Apps → Sneak peek: what it does, saved kits, and the button that opens the flow. */
  function renderApp(c, body) {
    var w = h('<div class="wsp-app"><p class="sx-note">Same-day previews for weddings and events: one look on every photo, your mark, teaser collages and every size, packed in one zip with a contact sheet.</p></div>');
    var go = h('<button type="button" class="btn btn-gold wsp-open" data-le-help="wf.sneak">' + ic('cam') + '<span>Open the sneak peek kit</span></button>');
    go.onclick = function () { open(c); };
    w.appendChild(go);
    var list = kits();
    if (list.length) {
      w.appendChild(h('<p class="wsp-app-h">Your kits</p>'));
      list.slice(0, 5).forEach(function (k) {
        var b = h('<button type="button" class="wsp-kit"><b></b><small></small></button>');
        b.querySelector('b').textContent = k.metadata.event || k.metadata.name;
        b.querySelector('small').textContent = (k.look.source === 'none' ? 'No look' : (LE.looks && LE.looks.get(k.look.id) ? LE.looks.get(k.look.id).name : k.look.id)) + ' · ' + k.sizes.length + ' sizes · ' + k.collages.count + ' teasers';
        b.onclick = function () { open(c, { kit: k }); };
        w.appendChild(b);
      });
    }
    body.appendChild(w);
  }

  LE.sneakPeek = {
    version: 1, SIZES: SIZES, STYLES: STYLES, POSITIONS: POSITIONS, MAX_PHOTOS: MAX_PHOTOS, FORMAT: KIT_FORMAT,
    defaults: defaults, kit: kit, validateKit: validateKit, kitText: kitText, kits: kits, saveKit: saveKit, removeKit: removeKit, budget: budget,
    prepLook: prepLook, applyLook: applyLook, compose: compose, watermark: watermark, collage: collage, teaserPicks: teaserPicks,
    contactSheet: contactSheet, profile: profile, run: run, open: open, renderApp: renderApp, ui: function () { return UI; }
  };

  /* Apps → Sneak peek, and the deep link /studio/?workflow=sneak-peek */
  var P = window.LEStudioPanels;
  if (P) { P._appRender = P._appRender || {}; P._appRender.sneak = function (c, body) { renderApp(c, body); }; }
  try {
    if (new URLSearchParams(location.search).get('workflow') === 'sneak-peek' && !LE.sneakPeek._deep) {
      LE.sneakPeek._deep = true;
      var tries = 0;
      (function wait() { if (window.LEStudio && window.LEStudio.S) open(window.LEStudio); else if (tries++ < 100) setTimeout(wait, 100); })();
    }
  } catch (e) { /* no URL */ }
})();

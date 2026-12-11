/* JustEdit Gallery: bulk edits (G.bulk). docs/GALLERY.md has the contract.
   One photo at a time: decode upright (LE.load), run the chosen steps on one canvas, encode once, write through G.files.
   Nothing here replaces a file unless the job says output.mode 'replace' AND confirmed === true (the page asks first).
   Engines (looks, background removal, privacy, camera details) load on first use with script tags; a script that does not
   load fails only the steps that need it. Job state is kept in the `jobs` store after every photo so a closed tab can
   carry on later. Nothing is uploaded. */
(function () {
  'use strict';
  var G = window.LEGallery;
  if (!G || !G.core || G.bulk) return;
  var LE = window.LE = window.LE || {};

  var OPS = { resize: 1, rotate: 1, look: 1, watermark: 1, cutout: 1, convert: 1, compress: 1, strip: 1 };
  var MODES = { copies: 1, folder: 1, download: 1, replace: 1 };
  var FORMAT = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
  var LABEL = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/avif': 'AVIF' };
  /* Phones run out of memory long before desktops do: nothing larger than this is ever held as a canvas. */
  var limits = { pixels: 50e6 };

  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  /* A canvas keeps its pixels until it is collected; zero sizes give the memory back now. */
  function release(c) { if (c && c.getContext) { try { c.width = 0; c.height = 0; } catch (e) {} } }
  function plain(err, fallback) {
    var m = err && err.message ? String(err.message) : '';
    /* Browser errors ("NotAllowedError: ...", stack-like text) are not for people. */
    if (!m || /^[A-Za-z]*Error\b|undefined|null|is not a function|Cannot read/.test(m)) m = fallback || 'This photo could not be edited.';
    return m.replace(/\s*—\s*/g, ', ');
  }
  function stopped(signal) { if (signal && signal.aborted) throw coded('Stopped.', 'aborted'); }

  /* ---------- engines on demand ---------- */
  function root() {
    var r = document.documentElement.getAttribute('data-root') || '../';
    return r.charAt(r.length - 1) === '/' ? r : r + '/';
  }
  var scripts = {}, scriptFailed = {};
  function need(file, what) {
    if (!scripts[file]) {
      scripts[file] = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = root() + 'assets/js/' + file;
        s.onload = function () { res(); };
        s.onerror = function () { s.remove(); scriptFailed[file] = 1; rej(coded((what || 'A part of the editor') + ' could not be loaded. Check the connection and try again.', 'load')); };
        document.head.appendChild(s);
      });
    }
    return scripts[file];
  }
  /* A new job tries again what did not load last time (the connection may be back). */
  function forgetFailed() { Object.keys(scriptFailed).forEach(function (f) { delete scripts[f]; }); scriptFailed = {}; }
  /* le-fx-boot.js loads the effect renderer through LE.lazy, which only the studio defines. */
  function lazyShim() {
    if (typeof LE.lazy === 'function') return;
    var jobs = {};
    LE.lazy = function (src) {
      if (!jobs[src]) {
        jobs[src] = new Promise(function (res, rej) {
          var s = document.createElement('script');
          s.src = src; s.async = true;
          s.onload = function () { res(); };
          s.onerror = function () { s.remove(); delete jobs[src]; rej(new Error('Could not load ' + src)); };
          document.head.appendChild(s);
        });
      }
      return jobs[src];
    };
  }
  function expertScripts() {
    lazyShim();
    var what = 'Expert looks';
    /* le-files.js is the checker every recipe that is not built in goes through (saved looks, Expert looks). */
    return (LE.files ? Promise.resolve() : need('le-files.js', what)).then(function () { return need('le-recipes-v2.js', what); }).then(function () { return need('le-looks.js', what); }).then(function () { return need('le-fx-boot.js', what); })
      .then(function () { if (LE.recipes2 && LE.looks) LE.recipes2.addLooks(LE.looks); });
  }

  /* ---------- reading a photo ---------- */
  /* Pixel size from the first bytes (JPEG and PNG), so a photo over the limit is never decoded at full size. */
  function headerSize(file) {
    if (!file || !file.slice || !file.slice(0, 1).arrayBuffer) return Promise.resolve(null);
    return file.slice(0, 524288).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) {
        return { w: b[16] * 16777216 + ((b[17] << 16) | (b[18] << 8) | b[19]), h: b[20] * 16777216 + ((b[21] << 16) | (b[22] << 8) | b[23]) };
      }
      if (b.length > 4 && b[0] === 0xFF && b[1] === 0xD8) {
        var o = 2;
        while (o + 9 < b.length) {
          if (b[o] !== 0xFF) return null;
          var m = b[o + 1];
          if (m === 0xFF) { o++; continue; }
          if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { w: (b[o + 7] << 8) | b[o + 8], h: (b[o + 5] << 8) | b[o + 6] };
          if (m === 0xDA || m === 0xD9) return null;
          o += 2 + ((b[o + 2] << 8) | b[o + 3]);
        }
      }
      return null;
    }, function () { return null; });
  }
  var TOO_BIG = 'This photo could not be opened. JustEdit edits photos up to 50 megapixels here.';
  function decode(file, item, st) {
    var known = item && item.w > 0 && item.h > 0 ? Promise.resolve({ w: item.w, h: item.h }) : headerSize(file);
    return known.then(function (d) {
      var cap = limits.pixels;
      if (d && d.w * d.h > cap) return decodeReduced(file, d, cap, st);
      if (!LE.load) throw coded('The photo engine is not on this page.', 'load');
      return LE.load(file).then(function (cv) {
        if (cv.width * cv.height <= cap) return cv;
        /* The size was not readable up front: reduce now so every later step stays within the limit. */
        var k = Math.sqrt(cap / (cv.width * cv.height));
        var out = scale(cv, Math.floor(cv.width * k), Math.floor(cv.height * k));
        release(cv);
        st.notes.push('This photo is very large, so it was reduced to 50 megapixels.');
        return out;
      });
    });
  }
  /* The browser reduces while it decodes, so the full-size picture never sits in a canvas. */
  function decodeReduced(file, d, cap, st) {
    if (typeof createImageBitmap !== 'function') return Promise.reject(coded(TOO_BIG, 'memory'));
    var k = Math.sqrt(cap / (d.w * d.h));
    return (LE.exif ? LE.exif(file).catch(function () { return {}; }) : Promise.resolve({})).then(function (x) {
      var turned = x && x.orientation > 4 && x.orientation <= 8;
      return createImageBitmap(file, { resizeWidth: Math.max(1, Math.floor((turned ? d.h : d.w) * k)), resizeQuality: 'high' });
    }).then(function (bmp) {
      if (bmp.width * bmp.height > cap * 1.3) { if (bmp.close) bmp.close(); throw new Error('big'); }
      var c = canvas(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      st.notes.push('This photo is very large, so it was reduced to 50 megapixels.');
      return c;
    }).catch(function () { throw coded(TOO_BIG, 'memory'); });
  }

  /* ---------- pixel steps ---------- */
  /* Halving until the last step keeps fine detail that one big jump would turn to mush. Source rect -> w x h. */
  function scale(src, w, h, sx, sy, sw, sh) {
    sx = sx || 0; sy = sy || 0; sw = sw || src.width; sh = sh || src.height;
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    var cur = src;
    while (sw / 2 >= w && sh / 2 >= h) {
      var nw = Math.ceil(sw / 2), nh = Math.ceil(sh / 2), t = canvas(nw, nh), tc = t.getContext('2d');
      tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = 'high';
      tc.drawImage(cur, sx, sy, sw, sh, 0, 0, nw, nh);
      if (cur !== src) release(cur);
      cur = t; sx = 0; sy = 0; sw = nw; sh = nh;
    }
    var out = canvas(w, h), oc = out.getContext('2d');
    oc.imageSmoothingEnabled = true; oc.imageSmoothingQuality = 'high';
    oc.drawImage(cur, sx, sy, sw, sh, 0, 0, w, h);
    if (cur !== src) release(cur);
    return out;
  }
  function swap(st, next) { if (next && next !== st.cv) { release(st.cv); st.cv = next; } }

  function opResize(st, p) {
    var cv = st.cv, sw = cv.width, sh = cv.height;
    var w = Math.round(num(p.w, 0)), h = Math.round(num(p.h, 0));
    if (w <= 0 && h <= 0) return;
    if (p.fit === 'cover' && w > 0 && h > 0) {
      var k = Math.max(w / sw, h / sh);
      if (p.noUpscale && k > 1) {
        /* Too small to fill the box without inventing pixels: keep the box's shape at the largest size the photo has. */
        k = 1; var r = w / h;
        w = Math.round(Math.min(sw, sh * r)); h = Math.round(w / r);
      }
      var cw = Math.min(sw, w / k), ch = Math.min(sh, h / k);
      if (w === sw && h === sh) return;
      swap(st, scale(cv, w, h, (sw - cw) / 2, (sh - ch) / 2, cw, ch));
      return;
    }
    var f = Math.min(w > 0 ? w / sw : Infinity, h > 0 ? h / sh : Infinity);
    if (p.noUpscale && f > 1) f = 1;
    var nw = Math.max(1, Math.round(sw * f)), nh = Math.max(1, Math.round(sh * f));
    if (nw === sw && nh === sh) return;
    if (nw * nh > limits.pixels) throw coded('That size is over 50 megapixels, the largest JustEdit makes here.', 'memory');
    swap(st, scale(cv, nw, nh));
  }
  function opRotate(st, p) {
    var deg = ((Math.round(num(p.deg, 0) / 90) * 90) % 360 + 360) % 360, flip = p.flip === 'h' || p.flip === 'v' ? p.flip : '';
    if (!deg && !flip) return;
    var cv = st.cv, turned = deg === 90 || deg === 270;
    var out = canvas(turned ? cv.height : cv.width, turned ? cv.width : cv.height), c = out.getContext('2d');
    c.translate(out.width / 2, out.height / 2);
    /* Turn first, then mirror what the person now sees. */
    if (flip === 'h') c.scale(-1, 1); else if (flip === 'v') c.scale(1, -1);
    c.rotate(deg * Math.PI / 180);
    c.drawImage(cv, -cv.width / 2, -cv.height / 2);
    swap(st, out);
  }
  /* Drawn here, not with the engine's watermark step: that one only anchors bottom right and copies the whole canvas first. */
  function opWatermark(st, p) {
    var text = String(p.text == null ? '' : p.text).replace(/[\u0000-\u001f]+/g, ' ').slice(0, 200);
    if (!text.trim()) return;
    var cv = st.cv, c = cv.getContext('2d'), W = cv.width, H = cv.height;
    var px = Math.max(8, Math.round(W * clamp(num(p.size, 0.04), 0.01, 0.3)));
    var family = 'sans-serif';
    try { family = getComputedStyle(document.body).fontFamily || family; } catch (e) {}
    var pos = /^(br|bl|tr|tl|c|tile)$/.test(p.pos) ? p.pos : 'br';
    c.save();
    c.globalAlpha = clamp(num(p.opacity, 0.5), 0, 1);
    c.fillStyle = '#ffffff';
    if (typeof p.color === 'string' && p.color.length < 40) c.fillStyle = p.color;   /* the canvas ignores anything that is not a colour */
    c.font = '600 ' + px + 'px ' + family;
    var pad = Math.max(px * 0.6, W * 0.02), tw = c.measureText(text).width;
    if (pos !== 'tile' && tw > W - pad * 2) {
      /* Long text: smaller letters, never cut off. */
      px = Math.max(6, Math.floor(px * (W - pad * 2) / tw));
      c.font = '600 ' + px + 'px ' + family; tw = c.measureText(text).width;
    }
    /* A soft shadow keeps light text readable on a light photo. */
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = px * 0.15;
    if (pos === 'tile') {
      c.translate(W / 2, H / 2); c.rotate(-0.45);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      var dx = tw + px * 3, dy = px * 4, reach = Math.sqrt(W * W + H * H) / 2 + dx, row = 0;
      for (var y = -reach; y <= reach; y += dy, row++) {
        for (var x = -reach - (row % 2 ? dx / 2 : 0); x <= reach; x += dx) c.fillText(text, x, y);
      }
    } else if (pos === 'c') {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H / 2);
    } else {
      c.textAlign = pos.charAt(1) === 'r' ? 'right' : 'left';
      c.textBaseline = pos.charAt(0) === 'b' ? 'bottom' : 'top';
      c.fillText(text, pos.charAt(1) === 'r' ? W - pad : pad, pos.charAt(0) === 'b' ? H - pad : pad);
    }
    c.restore();
  }
  function opLook(st, p) {
    var R = LE.recipes, id = String(p.id || '');
    if (!R || !R.find) return Promise.reject(coded('Looks are not available on this page.', 'load'));
    var strength = p.strength == null ? undefined : clamp(num(p.strength, 100), 0, 100);
    var wf = R.find(id);
    var found = wf ? Promise.resolve(wf) : (/^(x-|pro-)/.test(id) ? Promise.resolve(null) : need('le-recipes-packs.js', 'This look').then(function () { return R.find(id); }, function () { return null; }))
      .then(function (w) { return w || expertScripts().then(function () { return LE.recipes.find(id); }); });
    return found.then(function (w) {
      if (!w) throw coded('That look is not available here.', 'missing');
      var expert = !!(LE.recipes2 && (w.expert || LE.recipes2.isV2(w)));
      return (expert ? LE.recipes2.fill(w) : Promise.resolve(w)).then(function (full) {
        var steps = (full.steps || []).filter(function (s) { return s.enabled !== false; });
        var first = steps.length ? R.apply(st.cv, full, { strength: strength }).then(function (res) {
          swap(st, res.canvas);
          (res.notices || []).forEach(function (n) { if (n.level !== 'optimized' && n.message) st.notes.push(n.message); });
        }) : Promise.resolve();
        return first.then(function () {
          var fx = (full.fx || []).filter(function (e) { return e.on !== false; });
          if (!expert || !fx.length) return;
          return LE.fxBoot.load().then(function (FX) {
            var R2 = LE.recipes2, r = R2.resolve({ fx: fx }, FX);
            /* Face, depth and people maps come from models the gallery does not run: those effects are left out, and said so. */
            var entries = r.entries.filter(function (e) { return !['depth', 'face', 'segments'].some(function (m) { return R2.needsMap(e, m); }); });
            if (entries.length < r.entries.length) st.notes.push('Some effects of this look need a map of the photo (face, depth or people) and were left out. Open the photo in the Design Studio for the full look.');
            (r.notes || []).forEach(function (n) { st.notes.push(n); });
            var dflt = full.parameters && full.parameters[0] && typeof full.parameters[0].default === 'number' ? full.parameters[0].default : 100;
            entries = R2.scale(entries, strength == null ? dflt : strength);
            if (!entries.length) return;
            return Promise.resolve(FX.needs ? FX.needs(entries) : null).then(function () {
              swap(st, FX.apply(st.cv, { fx: entries, box: { w: st.cv.width, h: st.cv.height } }));
            });
          });
        });
      });
    });
  }
  /* Errors that will be the same for every photo of the job: answer at once from then on, no second download attempt per photo. */
  var CUTOUT_FATAL = { download: 1, offline: 1, unsupported: 1, quota: 1, load: 1 };
  function opCutout(st, p, run) {
    if (run.cutoutError) return Promise.reject(run.cutoutError);
    return need('le-bgremove.js', 'Background removal').then(function () {
      var B = LE.bgRemove;
      if (!B || !B.cutout) throw coded('Background removal could not be loaded. Check the connection and try again.', 'load');
      if (!run.cutoutReady) { run.cutoutReady = true; try { B.config({ root: new URL(root(), location.href).href }); } catch (e) {} }
      /* The engine keeps its loaded model between calls, so only the first photo waits for it. */
      return B.cutout(st.cv, { model: 'u2netp', signal: run.signal });
    }).then(function (r) {
      var out = LE.bgRemove.applyMask(st.cv, r.mask);
      release(r.mask);
      swap(st, out);
    }).catch(function (err) {
      var code = (err && err.code) || 'failed';
      if (code === 'cancelled' && run.signal.aborted) throw coded('Stopped.', 'aborted');
      var e = coded(plain(err, 'The background could not be removed from this photo.'), code);
      if (CUTOUT_FATAL[code]) run.cutoutError = e;
      throw e;
    });
  }

  /* ---------- encode ---------- */
  function exportAs(cv, type, quality) { return LE.exportImage(cv, { format: FORMAT[type], quality: quality }); }
  function encode(st, type, comp) {
    var lossy = type !== 'image/png';
    var q = comp && comp.quality != null ? comp.quality : 0.9;
    var target = comp && comp.targetBytes;
    if (!target) return exportAs(st.cv, type, q);
    var kb = Math.round(target / 1024);
    /* The engine's search lands near the target; the promise here is "under", so check and search again below it. */
    var first = lossy ? LE.exportImage(st.cv, { format: FORMAT[type], targetBytes: target }) : exportAs(st.cv, type, q);
    return first.then(function (blob) {
      if (blob.size <= target) return blob;
      var under = function () {
        if (!lossy) return Promise.resolve(null);
        var lo = 0.05, hi = 0.9, best = null, i = 0;
        var step = function () {
          if (i++ >= 7) return Promise.resolve(best);
          var mid = (lo + hi) / 2;
          return exportAs(st.cv, type, mid).then(function (b) { if (b.size <= target) { best = b; lo = mid; } else hi = mid; return step(); });
        };
        return step();
      };
      return under().then(function (best) {
        if (best) return best;
        /* Quality alone is not enough (or PNG, which has none): fewer pixels until it fits. */
        var tries = 0, last = blob.size;
        var shrink = function () {
          if (tries++ >= 12 || (st.cv.width <= 16 && st.cv.height <= 16)) throw coded('This photo could not be made smaller than ' + kb + ' KB.', 'size');
          var f = clamp(Math.sqrt(target / last) * 0.9, 0.3, 0.9);
          swap(st, scale(st.cv, st.cv.width * f, st.cv.height * f));
          return exportAs(st.cv, type, 0.6).then(function (b) { last = b.size; return b.size <= target ? b : shrink(); });
        };
        return shrink().then(function (b) { st.notes.push('Made smaller in pixels to fit under ' + kb + ' KB.'); return b; });
      });
    });
  }

  /* ---------- one photo ---------- */
  function plan(ops) {
    var p = { strip: false, convert: null, comp: null, cutout: false, pixels: false };
    ops.forEach(function (o) {
      if (o.op === 'strip') p.strip = true;
      else if (o.op === 'convert') { if (FORMAT[o.type]) p.convert = o.type; }
      else if (o.op === 'compress') {
        p.comp = {};
        if (num(o.targetKB, 0) > 0) p.comp.targetBytes = Math.round(num(o.targetKB, 0) * 1024);
        else { var q = num(o.quality, 90); p.comp.quality = clamp(q > 1 ? q / 100 : q, 0.05, 1); }   /* 80 and 0.8 both mean 80% */
        p.pixels = true;
      } else { p.pixels = true; if (o.op === 'cutout') p.cutout = true; }
    });
    return p;
  }
  function baseOf(name) { var i = String(name).lastIndexOf('.'); return i > 0 ? name.slice(0, i) : String(name); }
  function nameFor(item, type, suffix) {
    var e = G.util.ext(item.name);
    /* A .jpeg stays .jpeg; only a real change of type changes the ending. */
    var ext = type === 'image/jpeg' && /^(jpg|jpeg|jpe)$/.test(e) ? e : (G.util.IMAGE_EXT[e] === type ? e : EXT[type]);
    return baseOf(item.name) + (suffix || '') + '.' + ext;
  }
  async function processOne(key, run) {
    var spec = run.spec, out = spec.output, p = run.plan, signal = run.signal;
    var st = { cv: null, notes: [] };
    var item = G.index && G.index.get ? G.index.get(key) : null;
    if (!item) throw coded('This photo is no longer in the gallery.', 'gone');
    if (item.type === 'image/x-raw') throw coded('Camera RAW photos cannot be edited in bulk. Open this one in Expert mode.', 'raw');
    var file = await G.files.get(item);
    stopped(signal);
    var sniff = LE.sniffImage ? await LE.sniffImage(file) : null;
    var orig = (sniff && sniff.mime) || file.type || item.type || '';
    var type = p.convert || (p.cutout ? 'image/png' : (FORMAT[orig] ? orig : (orig === 'image/svg+xml' ? 'image/png' : 'image/jpeg')));
    if (!p.convert && !p.cutout && type !== orig) st.notes.push('Saved as ' + LABEL[type] + ': this kind of photo cannot be saved in its own format here.');
    var blob = null, w = 0, h = 0;
    try {
      /* Only removing details: rewrite the file without them and leave every pixel as it is (no quality loss). */
      if (p.strip && !p.pixels && type === orig && /jpeg|png|webp/.test(type)) {
        var ok = await need('le-privacy.js', 'The privacy tool').then(function () { return true; }, function () { return false; });
        var res = ok && LE.privacy ? await LE.privacy.clean(file, { keep: 'none', keepIcc: true, reencode: false }).catch(function () { return null; }) : null;
        if (res && res.ok && res.blob && res.method === 'lossless' && res.verified !== false) blob = res.blob;
      }
      if (!blob) {
        st.cv = await decode(file, item, st);
        for (var i = 0; i < spec.ops.length; i++) {
          stopped(signal);
          var o = spec.ops[i];
          if (o.op === 'resize') opResize(st, o);
          else if (o.op === 'rotate') opRotate(st, o);
          else if (o.op === 'watermark') opWatermark(st, o);
          else if (o.op === 'look') await opLook(st, o);
          else if (o.op === 'cutout') await opCutout(st, o, run);
        }
        stopped(signal);
        blob = await encode(st, type, p.comp);
        if (blob.type && FORMAT[blob.type] && blob.type !== type) {
          /* The browser could not write the asked format and answered with another one. A photo as PNG is huge: use JPG then. */
          var want = LABEL[type];
          if (blob.type === 'image/png' && !p.cutout) blob = await exportAs(st.cv, 'image/jpeg', (p.comp && p.comp.quality) || 0.9);
          type = blob.type;
          st.notes.push('This browser cannot save ' + want + ', so this photo was saved as ' + LABEL[type] + '.');
        }
        w = st.cv.width; h = st.cv.height;
        /* A re-saved JPEG has no camera details of its own: carry the original's over (date, camera, lens, location),
           unless the job is there to remove them. */
        if (!p.strip && type === 'image/jpeg' && orig === 'image/jpeg') {
          var carried = await need('le-meta-carry.js', 'Camera details').then(function () { return LE.metaCarry ? LE.metaCarry(file, blob) : null; }, function () { return null; });
          if (carried) blob = carried; else st.notes.push('The camera details could not be kept for this photo.');
        }
      }
    } finally { release(st.cv); st.cv = null; }
    stopped(signal);   /* cancelled during the last step: nothing is written for this photo */

    var suffix = typeof out.suffix === 'string' ? out.suffix : '-edited';
    var result = { key: key, name: '', output: null, type: type, bytes: blob.size, w: w, h: h, notes: st.notes };
    if (out.mode === 'download') {
      var n = nameFor(item, type, typeof out.suffix === 'string' ? out.suffix : ''), b = baseOf(n), e = n.slice(b.length), k = 2;
      while (run.names[n.toLowerCase()]) n = b + ' (' + (k++) + ')' + e;
      run.names[n.toLowerCase()] = 1;
      run.files.push({ name: n, blob: blob });
      result.name = n;
      return result;
    }
    var name, written;
    if (out.mode === 'replace') {
      name = nameFor(item, type, '');
      if (name.toLowerCase() === String(item.name).toLowerCase()) written = await G.files.write(item.folder, item.dir || '', item.name, blob, { conflict: 'replace' });
      else {
        /* The type changed, so this is a new file. The original stays; deleting is never done here. */
        written = await G.files.write(item.folder, item.dir || '', name, blob, { conflict: 'keep-both' });
        result.keptOriginal = true;
        st.notes.push('The original was kept, because the new file has a different type.');
      }
    } else {
      name = nameFor(item, type, out.mode === 'folder' ? '' : suffix);
      if (!G.util.validName(name)) throw coded('"' + name + '" is not a name a file can have. Change the ending added to the names.', 'invalid');
      written = out.mode === 'folder'
        ? await G.files.write(out.folder, out.dir || '', name, blob, { conflict: 'keep-both' })
        : await G.files.write(item.folder, item.dir || '', name, blob, { conflict: 'keep-both' });
    }
    result.output = written && written.key || null;
    result.name = (written && written.name) || name;
    return result;
  }

  /* ---------- jobs ---------- */
  var live = {};   /* jobs running in this tab: pending() leaves them out */
  var WRITE_ERR = { denied: 'Access to this folder is not allowed right now. Allow it again and carry on.', readonly: 'This folder cannot be changed from here.',
    gone: 'This photo is no longer in its folder.', exists: 'A file with that name is already there.' };
  function persist(rec) { rec.at = Date.now(); return G.db.put('jobs', rec).catch(function () { /* storage full or blocked: the job still runs, it just cannot be carried on later */ }); }
  function validate(spec) {
    if (!spec || !Array.isArray(spec.keys) || !spec.keys.length) return coded('Choose at least one photo.', 'invalid');
    if (!Array.isArray(spec.ops)) return coded('Choose what to do with the photos.', 'invalid');
    for (var i = 0; i < spec.ops.length; i++) if (!spec.ops[i] || !OPS[spec.ops[i].op]) return coded('One of the steps is not known to this JustEdit.', 'invalid');
    var o = spec.output || {};
    if (!MODES[o.mode]) return coded('Choose where the edited photos go.', 'invalid');
    if (o.mode === 'folder' && !o.folder) return coded('Choose a folder for the edited photos.', 'invalid');
    if (o.mode === 'replace' && spec.confirmed !== true) return coded('Replacing the originals needs a clear yes first.', 'confirm');
    return null;
  }
  function cleanSpec(spec) {
    var s = JSON.parse(JSON.stringify(spec || {}));   /* plain data only: it is stored, and later changes by the page must not reach a running job */
    s.output = s.output || { mode: 'copies' };
    if (!s.output.mode) s.output.mode = 'copies';
    if (Array.isArray(s.keys)) s.keys = s.keys.filter(function (k, i, a) { return typeof k === 'string' && a.indexOf(k) === i; });
    return s;
  }
  /* loader -> Promise<record>. The Job object exists at once so the page can wire its buttons before any work starts. */
  function startJob(id, loader, opts) {
    opts = opts || {};
    var ac = new AbortController(), gate = null, open = null;
    var job = { id: id, state: 'running', total: 0,
      pause: function () {
        if (job.state !== 'running') return;
        job.state = 'paused';
        gate = new Promise(function (r) { open = r; });
      },
      resume: function () { if (job.state !== 'paused') return; job.state = 'running'; var o = open; gate = open = null; if (o) o(); },
      cancel: function () { if (job.state === 'done' || job.state === 'cancelled' || job.state === 'failed') return; job.state = 'cancelled'; ac.abort(); var o = open; gate = open = null; if (o) o(); }
    };
    live[id] = job;
    job.promise = (async function () {
      var rec = await loader;
      var spec = rec.spec, run = { spec: spec, plan: plan(spec.ops), signal: ac.signal, files: [], names: {} };
      /* A photo that failed before the tab closed gets one more try now (access may be back). */
      var again = (rec.failed || []).map(function (f) { return f.key; });
      rec.done = rec.done.filter(function (k) { return again.indexOf(k) < 0; });
      rec.failed = [];
      var todo = spec.keys.filter(function (k) { return rec.done.indexOf(k) < 0; });
      var details = [], notices = [];
      job.total = rec.total = spec.keys.length;
      forgetFailed();
      rec.status = job.state === 'paused' ? 'paused' : 'running';
      await persist(rec);
      var at = 0;
      for (; at < todo.length; at++) {
        if (gate) { rec.status = 'paused'; await persist(rec); await gate; if (!ac.signal.aborted) { rec.status = 'running'; await persist(rec); } }
        if (ac.signal.aborted) break;
        var key = todo[at], prog = { done: 0, total: rec.total, key: key, ok: false, error: null, output: null };
        /* the wave over this photo in the grid, when it is on screen (docs/FEEDBACK.md) */
        var pic = document.querySelector('.gg-tile[data-key="' + CSS.escape(key) + '"] .gg-pic');
        if (pic && LE.fb) LE.fb.work(pic, true);
        try {
          var r = await processOne(key, run);
          rec.done.push(key);
          if (r.output) rec.outputs.push(r.output);
          details.push(r);
          r.notes.forEach(function (n) { if (notices.indexOf(n) < 0) notices.push(n); });
          prog.ok = true; prog.output = r.output || r.name; prog.notes = r.notes;
        } catch (err) {
          if (err && err.code === 'aborted' && ac.signal.aborted) break;   /* stopped part way: this photo was not written */
          var code = (err && err.code) || 'failed';
          var f = { key: key, error: WRITE_ERR[code] || plain(err), code: code };
          rec.failed.push(f);
          rec.done.push(key);   /* handled in this run; `failed` says how */
          prog.error = f.error; prog.code = code;
        } finally { if (pic && LE.fb) LE.fb.work(pic, false); }
        prog.done = rec.done.length;
        await persist(rec);
        if (opts.onProgress) { try { opts.onProgress(prog); } catch (e) { setTimeout(function () { throw e; }); } }
        await tick();   /* let the page draw and react (pause, cancel) between photos */
      }
      var cancelled = ac.signal.aborted;
      var failedKeys = rec.failed.map(function (f) { return f.key; });
      var result = { id: id, status: cancelled ? 'cancelled' : 'done', cancelled: cancelled, total: rec.total, done: rec.done.length - rec.failed.length,
        ok: rec.done.filter(function (k) { return failedKeys.indexOf(k) < 0; }), failed: rec.failed, skipped: todo.slice(at), outputs: rec.outputs.slice(), files: details, notices: notices };
      if (spec.output.mode === 'download' && run.files.length) {
        if (run.files.length === 1) { result.blob = run.files[0].blob; result.name = run.files[0].name; }
        else {
          var parts = [];
          while (run.files.length) { var fl = run.files.shift(); parts.push({ name: fl.name, data: new Uint8Array(await fl.blob.arrayBuffer()) }); }
          result.blob = LE.zip(parts);
          result.name = (typeof spec.output.name === 'string' && G.util.validName(spec.output.name) ? spec.output.name.replace(/\.zip$/i, '') : 'JustEdit photos') + '.zip';
        }
      }
      /* Models hold a lot of memory; the job is over. */
      if (run.cutoutReady && LE.bgRemove && LE.bgRemove.unload) { try { LE.bgRemove.unload(); } catch (e) {} }
      await G.db.del('jobs', id).catch(function () {});
      job.state = cancelled ? 'cancelled' : 'done';
      delete live[id];
      G.emit('bulk', { id: id, status: result.status });
      return result;
    })().catch(function (err) { job.state = 'failed'; delete live[id]; throw err; });
    return job;
  }

  var bulk = {
    limits: limits,
    run: function (spec, opts) {
      var s = cleanSpec(spec), bad = validate(s), id = G.util.uid('job-');
      var rec = { id: id, spec: s, total: (s.keys || []).length, done: [], failed: [], outputs: [], at: Date.now(), started: Date.now(), status: 'running',
        resumable: s.output.mode !== 'download' };   /* downloads live in memory only: a closed tab loses them */
      return startJob(id, bad ? Promise.reject(bad) : Promise.resolve(rec), opts);
    },
    /* Jobs a closed tab left part way. Each: the stored record plus `left` (photos still to do) and, when it cannot carry on, `note`. */
    pending: function () {
      return G.db.all('jobs').then(function (rows) {
        return rows.filter(function (r) { return r && !live[r.id] && (r.status === 'running' || r.status === 'paused'); }).map(function (r) {
          r.left = Math.max(0, r.spec.keys.length - r.done.length);
          if (!r.resumable) r.note = 'This job made a download, which is lost when the tab closes. Start it again.';
          return r;
        }).sort(function (a, b) { return b.at - a.at; });
      });
    },
    resume: function (id, opts) {
      if (live[id]) return live[id];
      return startJob(id, G.db.get('jobs', id).then(function (rec) {
        if (!rec) throw coded('That job is no longer here.', 'gone');
        if (!rec.resumable) throw coded('A download cannot carry on after the tab was closed. Start it again.', 'not-resumable');
        var bad = validate(rec.spec);
        if (bad) throw bad;
        return rec;
      }), opts);
    },
    discard: function (id) { if (live[id]) live[id].cancel(); return G.db.del('jobs', id); },

    /* A short list for the page's picker. Expert and pro looks join it once their files are here (bulk.loadLooks()). */
    LOOKS: function () {
      var R = LE.recipes, out = [], seen = {};
      if (!R || !R.builtins) return out;
      var add = function (id, name, group) { if (!seen[id]) { seen[id] = 1; out.push({ id: id, name: name, group: group }); } };
      var pick = ['teal-dream', 'subway-gold', 'press-print', 'velvet-night', 'amber-glow', 'autumn-ember', 'frost-light', 'bleach-steel', 'colour-fix', 'moss-matte', 'teal-orange', 'golden-hour'];
      pick.forEach(function (id) { var w = R.builtins.filter(function (r) { return r.metadata.id === id; })[0]; if (w) add(id, w.metadata.name, 'Popular'); });
      if (LE.recipes2) LE.recipes2.builtins.forEach(function (w) { if (/^x-/.test(w.metadata.id)) add(w.metadata.id, w.metadata.name, 'Expert'); });
      if (LE.looks) {
        var names = {}; LE.looks.groups().forEach(function (g) { names[g.id] = g.name; });
        LE.looks.list().forEach(function (l) { if (l.popular) add(LE.looks.recipeId(l.id), l.name, names[l.group] || 'Pro'); });
      }
      return out;
    },
    loadLooks: function () { return expertScripts().then(function () { return bulk.LOOKS(); }); },

    /* What the job will write, in words the page can show before it starts. */
    estimate: function (spec) {
      var s = cleanSpec(spec), n = (s.keys || []).length, notes = [], p = plan(Array.isArray(s.ops) ? s.ops : []), mode = s.output.mode;
      var files = n === 1 ? '1 new file' : n + ' new files';
      if (mode === 'copies') notes.push(files + ' next to the ' + (n === 1 ? 'original' : 'originals') + '. Nothing is replaced.');
      else if (mode === 'folder') notes.push(files + ' in the folder you chose. Nothing is replaced.');
      else if (mode === 'download') notes.push(n === 1 ? 'One file to download.' : 'One ZIP file with ' + n + ' photos to download. Keep this tab open until it is ready.');
      else if (mode === 'replace') notes.push((n === 1 ? '1 original is' : n + ' originals are') + ' replaced. This cannot be undone.');
      if (p.cutout && !p.convert) notes.push('Saved as PNG, so the background stays see-through.');
      else if (p.convert) notes.push('Saved as ' + LABEL[p.convert] + '.');
      if (mode === 'replace' && (p.convert || p.cutout)) notes.push('Photos that change type become new files; those originals are kept.');
      if (p.strip) notes.push('Camera details and location are removed.' + (p.pixels || p.convert ? '' : ' The pictures themselves are not touched.'));
      else notes.push('JPG photos keep their camera details, date and location. Other formats are saved without them.');
      if (p.cutout) notes.push('Removing backgrounds needs a small download the first time.');
      if (p.comp && p.comp.targetBytes) notes.push('Each photo ends up under ' + Math.round(p.comp.targetBytes / 1024) + ' KB.');
      if (!p.convert && !p.cutout) notes.push('HEIC, TIFF, BMP and GIF photos are saved as JPG.');
      return { outputs: n, notes: notes };
    }
  };
  G.bulk = bulk;
})();

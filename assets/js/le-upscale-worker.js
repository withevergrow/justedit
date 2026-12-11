/* JustEdit upscaler: worker (loaded by assets/js/le-upscale.js only when someone upscales a photo).
 *
 * Two methods, both off the page's thread:
 *   'ai'       Real-ESRGAN general x4v3 (BSD-3-Clause) on onnxruntime-web: WebGPU when the device has a usable graphics adapter,
 *              WASM otherwise. The photo is cut into fixed-size tiles with an overlap; only the centre of each result is kept,
 *              so tiles join without seams and memory stays bounded whatever the photo size. 2x is the 4x result reduced
 *              2:1 (area average), per tile, so a 2x job never holds the 4x picture.
 *   'classic'  Lanczos-3 resampling with a light sharpen (no model, no download).
 * The alpha channel (transparent photos, cut-outs) is enlarged with Lanczos in both methods; the model only sees colour.
 *
 * Messages in:  { id, type: 'init', bytes, ep: 'auto'|'webgpu'|'wasm', ortBase, webgpuBase }
 *               { id, type: 'run', width, height, data (RGBA buffer), factor: 1|2|4, method: 'ai'|'classic', tile, pad }
 *                 (factor 1: the photo at its own size, cleaned by the model; le-enhance.js. feather: photo pixels over which
 *                 neighbouring tiles fade into each other, less than pad, for models that draw new texture)
 *               { id, type: 'infer', data (Float32 buffer), dims }   one run of any model (le-enhance.js: the face model)
 *               { id, type: 'speed', tile, pad }                     how long one tile takes here, in ms per photo pixel
 *               { id, type: 'dispose' }
 * Messages out: { id, ok, ... } and { type: 'progress', id, done, total }
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }
  var ort = null, session = null, ep = 'wasm', inName = 'input', outName = 'output';

  function post(id, ok, payload, transfer) { var m = payload || {}; m.id = id; m.ok = ok; self.postMessage(m, transfer || []); }
  function explain(e) { return typeof e === 'number' ? 'ONNX Runtime error code ' + e + ' (usually out of memory)' : String(e && e.message || e); }

  async function init(m) {
    var t0 = performance.now();
    var wantGpu = (m.ep === 'webgpu' || m.ep === 'auto') && !!self.navigator.gpu && !!m.webgpuBase;
    if (wantGpu) {
      try {
        var adapter = await self.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (!adapter) throw new Error('No WebGPU adapter');
        importScripts(m.webgpuBase + 'ort.webgpu.min.js');
        ort = self.ort;
        ort.env.wasm.wasmPaths = { mjs: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.module.js', wasm: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
        ep = 'webgpu';
      } catch (e) {
        if (m.ep === 'webgpu') throw e;
        ort = null;
      }
    }
    if (!ort) {
      importScripts(m.ortBase + 'ort.wasm.min.js');
      ort = self.ort;
      ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
      ep = 'wasm';
    }
    ort.env.wasm.simd = true;
    ort.env.wasm.proxy = false;
    ort.env.wasm.numThreads = (self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') ? Math.min(4, self.navigator.hardwareConcurrency || 1) : 1;
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
    try {
      session = await ort.InferenceSession.create(new Uint8Array(m.bytes), { executionProviders: [ep], graphOptimizationLevel: 'all' });
    } catch (e) {
      if (ep === 'webgpu' && m.ep === 'auto') {   /* a graphics adapter that cannot build this graph: fall back to the processor */
        importScripts(m.ortBase + 'ort.wasm.min.js');
        ort = self.ort;
        ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
        ep = 'wasm';
        if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
        session = await ort.InferenceSession.create(new Uint8Array(m.bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      } else throw new Error('session create failed: ' + explain(e));
    }
    inName = session.inputNames[0]; outName = session.outputNames[0];
    return { ep: ep, threads: ort.env.wasm.numThreads, ms: performance.now() - t0 };
  }

  /* ---------- Lanczos-3 resampling (separable; Uint8 in, Uint8 out; premultiplied when there is transparency) ---------- */
  function sinc(x) { if (x === 0) return 1; x *= Math.PI; return Math.sin(x) / x; }
  function lanczos(x) { return x > -3 && x < 3 ? sinc(x) * sinc(x / 3) : 0; }
  /* For each output index: first source index and normalised weights (scale >= 1 here, so the support is 3 source pixels). */
  function taps(srcN, dstN) {
    var scale = dstN / srcN, sup = scale >= 1 ? 3 : 3 / scale, f = scale >= 1 ? 1 : scale;
    var n = Math.ceil(sup) * 2 + 1, start = new Int32Array(dstN), w = new Float32Array(dstN * n);
    for (var i = 0; i < dstN; i++) {
      var c = (i + 0.5) / scale - 0.5, s0 = Math.floor(c - sup) + 1, sum = 0, k;
      start[i] = s0;
      for (k = 0; k < n; k++) { var v = lanczos((s0 + k - c) * f); w[i * n + k] = v; sum += v; }
      for (k = 0; k < n; k++) w[i * n + k] /= sum || 1;
    }
    return { start: start, w: w, n: n };
  }
  function lanczosResize(src, sw, sh, dw, dh, channels, onRow) {
    var tx = taps(sw, dw), ty = taps(sh, dh), C = channels;
    var x, y, k, c, i, acc = new Float32Array(C);
    /* Horizontal pass one source row at a time into a small ring (the vertical taps need ty.n rows), so memory is a few rows,
       not a whole widened picture. */
    var RING = ty.n + 2, ring = [], ringRow = new Int32Array(RING).fill(-1);
    for (i = 0; i < RING; i++) ring.push(new Float32Array(dw * C));
    function midRow(sy) {
      var slot = sy % RING, buf = ring[slot];
      if (ringRow[slot] === sy) return buf;
      var row = sy * sw;
      for (var x2 = 0; x2 < dw; x2++) {
        for (var c2 = 0; c2 < C; c2++) acc[c2] = 0;
        var s0 = tx.start[x2], wo = x2 * tx.n;
        for (var k2 = 0; k2 < tx.n; k2++) {
          var sx = s0 + k2; sx = sx < 0 ? 0 : sx >= sw ? sw - 1 : sx;
          var wt = tx.w[wo + k2];
          if (!wt) continue;
          var p = (row + sx) * C;
          for (c2 = 0; c2 < C; c2++) acc[c2] += src[p + c2] * wt;
        }
        var o = x2 * C;
        for (c2 = 0; c2 < C; c2++) buf[o + c2] = acc[c2];
      }
      ringRow[slot] = sy;
      return buf;
    }
    var out = new Uint8ClampedArray(dw * dh * C), rowsK = new Array(ty.n), wts = new Float32Array(ty.n);
    for (y = 0; y < dh; y++) {
      var t0 = ty.start[y], wy = y * ty.n;
      for (k = 0; k < ty.n; k++) { var yy = t0 + k; yy = yy < 0 ? 0 : yy >= sh ? sh - 1 : yy; rowsK[k] = midRow(yy); wts[k] = ty.w[wy + k]; }
      for (x = 0; x < dw; x++) {
        for (c = 0; c < C; c++) acc[c] = 0;
        var q = x * C;
        for (k = 0; k < ty.n; k++) {
          var wt2 = wts[k];
          if (!wt2) continue;
          var rk = rowsK[k];
          for (c = 0; c < C; c++) acc[c] += rk[q + c] * wt2;
        }
        i = (y * dw + x) * C;
        for (c = 0; c < C; c++) out[i + c] = acc[c];
      }
      if (onRow && (y & 63) === 63) onRow(y + 1, dh);
    }
    return out;
  }
  /* Light unsharp mask (3x3 blur, amount a) in place on RGBA, keeping alpha. Rolling copies of two rows only. */
  function sharpen(px, w, h, a) {
    var stride = w * 4, x, y, c;
    var above = new Uint8ClampedArray(px.subarray(0, stride));   /* the original row above (row 0 at the top) */
    var here = new Uint8ClampedArray(stride);                     /* the original row being written */
    for (y = 0; y < h; y++) {
      here.set(px.subarray(y * stride, (y + 1) * stride));
      /* The row below is still original in px (rows are written top-down); the last row uses itself. */
      var below = y + 1 < h ? px.subarray((y + 1) * stride, (y + 2) * stride) : here;
      for (x = 0; x < w; x++) {
        var l = (x > 0 ? x - 1 : x) * 4, m = x * 4, r = (x + 1 < w ? x + 1 : x) * 4;
        for (c = 0; c < 3; c++) {
          var blur = (above[l + c] + above[m + c] + above[r + c] + here[l + c] + here[m + c] + here[r + c] + below[l + c] + below[m + c] + below[r + c]) / 9;
          px[y * stride + m + c] = here[m + c] + (here[m + c] - blur) * a;
        }
      }
      above.set(here);
    }
  }
  function hasAlpha(px) { for (var i = 3; i < px.length; i += 4) if (px[i] < 255) return true; return false; }
  function premultiply(px, on) {
    for (var i = 0; i < px.length; i += 4) {
      var a = px[i + 3] / 255;
      if (on) { px[i] *= a; px[i + 1] *= a; px[i + 2] *= a; }
      else if (a > 0) { px[i] = Math.min(255, px[i] / a); px[i + 1] = Math.min(255, px[i + 1] / a); px[i + 2] = Math.min(255, px[i + 2] / a); }
    }
  }
  function alphaPlane(px) { var a = new Uint8ClampedArray(px.length / 4); for (var i = 0; i < a.length; i++) a[i] = px[i * 4 + 3]; return a; }

  function classic(id, px, w, h, f) {
    var dw = w * f, dh = h * f, alpha = hasAlpha(px);
    if (alpha) premultiply(px, true);
    var out = lanczosResize(px, w, h, dw, dh, 4, function (y, n) { self.postMessage({ type: 'progress', id: id, done: y, total: n }); });
    if (alpha) premultiply(out, false);
    sharpen(out, dw, dh, f >= 4 ? 0.7 : 0.5);
    return { width: dw, height: dh, data: out };
  }

  /* ---------- AI: tiled inference ---------- */
  async function ai(id, px, w, h, f, tile, pad, signalCheck, feather) {
    var S = 4, T = tile, P = pad, inSide = T + 2 * P;
    var dw = w * f, dh = h * f, out = new Uint8ClampedArray(dw * dh * 4), plane = inSide * inSide;
    var input = new Float32Array(3 * plane);
    var cols = Math.ceil(w / T), rows = Math.ceil(h / T), total = cols * rows, done = 0;
    var red = S / f;   /* 1 for 4x, 2 for 2x: output pixels averaged per kept pixel */
    /* Fading tiles together: each reaches F pixels into its neighbours, weighted 0 to 1 across the seam, summed in one band of
       rows (the height of a tile) that moves down the photo. */
    var F = Math.max(0, Math.min(feather || 0, P)), bandH = (T + 2 * F) * f, band = F ? new Float32Array(dw * bandH * 4) : null;
    function ramp(i, n, first, last) { var v = 1; if (!first) v = Math.min(v, (i + 0.5) / (2 * F * f)); if (!last) v = Math.min(v, (n - i - 0.5) / (2 * F * f)); return v; }
    function fade(d, tx, ty, x0, y0) {
      var oSide = inSide * S, oPlane = oSide * oSide, n = (T + 2 * F) * f, edge = (P - F) * S, nn = red * red, top = (y0 - F) * f, leftX = (x0 - F) * f;
      for (var oy = 0; oy < n; oy++) {
        if (top + oy < 0 || top + oy >= dh) continue;
        var wy = ramp(oy, n, ty === 0, ty === rows - 1);
        for (var ox = 0; ox < n; ox++) {
          var X = leftX + ox;
          if (X < 0 || X >= dw) continue;
          var r = 0, g = 0, b = 0, w1 = wy * ramp(ox, n, tx === 0, tx === cols - 1), ti = (oy * dw + X) * 4;
          for (var jy = 0; jy < red; jy++) for (var jx = 0; jx < red; jx++) { var q = (edge + oy * red + jy) * oSide + edge + ox * red + jx; r += d[q]; g += d[oPlane + q]; b += d[2 * oPlane + q]; }
          band[ti] += r / nn * w1; band[ti + 1] += g / nn * w1; band[ti + 2] += b / nn * w1; band[ti + 3] += w1;
        }
      }
    }
    function flush(ty) {   /* the rows no later tile touches */
      var top = (ty * T - F) * f, keep = ty === rows - 1 ? bandH : T * f;
      for (var y = 0; y < keep; y++) {
        if (top + y < 0 || top + y >= dh) continue;
        for (var x = 0; x < dw; x++) {
          var s = (y * dw + x) * 4, t = ((top + y) * dw + x) * 4, w1 = band[s + 3] || 1;
          out[t] = band[s] / w1 * 255; out[t + 1] = band[s + 1] / w1 * 255; out[t + 2] = band[s + 2] / w1 * 255; out[t + 3] = 255;
        }
      }
      band.copyWithin(0, dw * T * f * 4);
      band.fill(0, dw * 2 * F * f * 4);
    }
    for (var ty = 0; ty < rows; ty++) {
      for (var tx = 0; tx < cols; tx++) {
        var x0 = tx * T, y0 = ty * T, cw = Math.min(T, w - x0), ch = Math.min(T, h - y0);
        /* Input: the tile plus P pixels around it, edge pixels repeated past the photo's border, always inSide square. */
        for (var yy = 0; yy < inSide; yy++) {
          var sy = y0 - P + yy; sy = sy < 0 ? 0 : sy >= h ? h - 1 : sy;
          for (var xx = 0; xx < inSide; xx++) {
            var sx = x0 - P + xx; sx = sx < 0 ? 0 : sx >= w ? w - 1 : sx;
            var si = (sy * w + sx) * 4, di = yy * inSide + xx;
            input[di] = px[si] / 255; input[plane + di] = px[si + 1] / 255; input[2 * plane + di] = px[si + 2] / 255;
          }
        }
        var feeds = {}; feeds[inName] = new ort.Tensor('float32', input, [1, 3, inSide, inSide]);
        var res = await session.run(feeds);
        var o = res[outName], d = o.data, oSide = inSide * S, oPlane = oSide * oSide;
        /* Keep the centre (the tile itself), reduced to the asked factor. */
        var kw = cw * f, kh = ch * f;
        if (F) fade(d, tx, ty, x0, y0);
        else for (var oy = 0; oy < kh; oy++) {
          for (var ox = 0; ox < kw; ox++) {
            var r = 0, g = 0, b = 0;
            for (var jy = 0; jy < red; jy++) for (var jx = 0; jx < red; jx++) {
              var q = (P * S + oy * red + jy) * oSide + (P * S + ox * red + jx);
              r += d[q]; g += d[oPlane + q]; b += d[2 * oPlane + q];
            }
            var nn = red * red, ti = ((y0 * f + oy) * dw + (x0 * f + ox)) * 4;
            out[ti] = r / nn * 255; out[ti + 1] = g / nn * 255; out[ti + 2] = b / nn * 255; out[ti + 3] = 255;
          }
        }
        if (o.dispose) o.dispose();
        done++;
        self.postMessage({ type: 'progress', id: id, done: done, total: total });
        if (signalCheck()) throw new Error('Cancelled');
      }
      if (F) flush(ty);
    }
    if (hasAlpha(px)) {
      var a = lanczosResize(alphaPlane(px), w, h, dw, dh, 1);
      for (var i = 0; i < a.length; i++) out[i * 4 + 3] = a[i];
    }
    return { width: dw, height: dh, data: out };
  }

  async function infer(data, dims) {
    var feeds = {}; feeds[inName] = new ort.Tensor('float32', new Float32Array(data), dims);
    var res = await session.run(feeds), o = res[outName], out = new Float32Array(o.data);   /* a copy: the engine keeps its own memory */
    if (o.dispose) o.dispose();
    return out;
  }
  /* The first run also prepares the graphics card, so the second one is timed. */
  async function speed(tile, pad) {
    var side = tile + 2 * pad, n = 3 * side * side, t = 0;
    for (var i = 0; i < 2; i++) { t = performance.now(); await infer(new Float32Array(n).fill(0.5).buffer, [1, 3, side, side]); }
    return (performance.now() - t) / (tile * tile);
  }

  var cancelled = {};
  self.onmessage = function (e) {
    var m = e.data, job;
    if (m.type === 'cancel') { cancelled[m.job] = true; return; }
    if (m.type === 'init') job = init(m).then(function (r) { post(m.id, true, r); });
    else if (m.type === 'run') {
      job = Promise.resolve().then(function () {
        var px = new Uint8ClampedArray(m.data), f = m.factor === 4 ? 4 : m.factor === 1 && m.method === 'ai' ? 1 : 2;
        if (m.method === 'ai') {
          if (!session) throw new Error('The AI model is not loaded');
          return ai(m.id, px, m.width, m.height, f, m.tile || 128, m.pad || 10, function () { return !!cancelled[m.id]; }, m.feather);
        }
        return classic(m.id, px, m.width, m.height, f);
      }).then(function (r) { delete cancelled[m.id]; post(m.id, true, { width: r.width, height: r.height, data: r.data.buffer, ep: m.method === 'ai' ? ep : 'js' }, [r.data.buffer]); });
    } else if (m.type === 'infer' || m.type === 'speed') {
      job = Promise.resolve().then(function () {
        if (!session) throw new Error('The AI model is not loaded');
        return m.type === 'speed' ? speed(m.tile, m.pad).then(function (ms) { post(m.id, true, { perPixel: ms }); }) : infer(m.data, m.dims).then(function (o) { post(m.id, true, { data: o.buffer }, [o.buffer]); });
      });
    } else if (m.type === 'dispose') {
      job = (session && session.release ? session.release() : Promise.resolve()).then(function () { session = null; post(m.id, true, {}); });
    } else return;
    job.catch(function (err) { delete cancelled[m.id]; post(m.id, false, { error: explain(err) }); });
  };
})();

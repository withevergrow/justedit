/* JustEdit background remover: inference worker (loaded by assets/js/le-bgremove.js, only when a cut-out is asked for).
 *
 * Owns onnxruntime-web, the model session and every pixel-heavy step (resize, normalise, run, upscale the mask,
 * edge refinement, foreground decontamination, compose). The page only sends bytes and an ImageBitmap, so the UI
 * thread never blocks. Classic worker (importScripts) so it runs everywhere a worker does.
 *
 * Messages in:  { id, type: 'init' | 'run' | 'dispose', ... }
 * Messages out: { id, ok: true, ... } or { id, ok: false, error }, plus { type: 'progress', id, stage } before each long
 *               step (the page's watchdog counts from the last one) and { type: 'lost', error } when the graphics card goes.
 *
 * Memory (an iPhone ends a page that holds too much): the photo arrives already scaled to the working
 * size, the bitmap and both canvases are released as soon as their pixels are read, every plane is dropped when its step
 * is over, and a phone skips the warm-up run. The engine's own memory is set by the model (about 216 MB for Quick,
 * 410 MB for More detail, measured; the memory arena and memory pattern settings do not change it), and a WebAssembly
 * heap can only grow, so on a phone the page ends this worker after the run: that is what gives the memory back.
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }

  var ort = null, session = null, spec = null, ep = 'wasm', inName = '', outName = '', gpuDevice = null;
  function step(id, stage) { try { self.postMessage({ type: 'progress', id: id, stage: stage }); } catch (e) { /* closing */ } }
  function drop(c) { try { if (c) { c.width = 0; c.height = 0; } } catch (e) { /* already gone */ } }

  function post(id, ok, payload, transfer) {
    var msg = payload || {};
    msg.id = id; msg.ok = ok;
    self.postMessage(msg, transfer || []);
  }
  /* ORT-web sometimes throws a bare number (a wasm exception pointer); it almost always means the wasm heap ran out. */
  function explain(e) {
    if (typeof e === 'number') return 'ONNX Runtime error code ' + e + ' (usually out of memory in the 32-bit WASM heap)';
    return String(e && e.message || e);
  }
  function now() { return self.performance.now(); }

  /* ---------- model patch: float64 islands ----------
     onnxruntime-web is built with a reduced type set: no float64 kernels on either provider. BEN2_Base.onnx computes three
     decoder LayerNorms in float64 (Cast to double, Pow/ReduceMean/Sqrt, Cast back), so session create fails with
     "Provider type for Pow node '/dec_blk3/norm1/Pow' is not set". Rewrite those in place to float32: Cast to=11 becomes
     to=1, and each scalar double Constant becomes a float (8 raw bytes -> 4, padded with an unknown field so every
     enclosing length stays the same). Returns the number of patches; touches nothing when there are no doubles. */
  function patchDoubles(u8) {
    var n = 0;
    function vi(p) { var r = 0, s = 1, c; do { c = u8[p++]; r += (c & 127) * s; s *= 128; } while (c & 128); return [r, p]; }
    function each(a, z, cb) {
      var p = a;
      while (p < z) {
        var k = vi(p), f = Math.floor(k[0] / 8), w = k[0] & 7, s0 = p; p = k[1];
        if (w === 0) { var v = vi(p); cb(f, w, v[0], p, v[1], s0); p = v[1]; }
        else if (w === 2) { var l = vi(p); cb(f, w, l[1], l[1] + l[0], 0, s0); p = l[1] + l[0]; }
        else if (w === 5) p += 4; else if (w === 1) p += 8; else return false;
      }
      return true;
    }
    function name(a, z) { var t = ''; for (var i = a; i < z; i++) t += String.fromCharCode(u8[i]); return t; }
    var g = null;
    each(0, u8.length, function (f, w, a, z) { if (f === 7 && w === 2) g = [a, z]; });
    if (!g) return 0;
    each(g[0], g[1], function (f, w, na, nz) {
      if (f !== 1 || w !== 2) return;
      var op = '', attrs = [];
      each(na, nz, function (f2, w2, a, z) { if (f2 === 4 && w2 === 2) op = name(a, z); else if (f2 === 5 && w2 === 2) attrs.push([a, z]); });
      if (op === 'Cast') attrs.forEach(function (at) {
        var an = '', ip = -1;
        each(at[0], at[1], function (f3, w3, a, z, vend) { if (f3 === 1 && w3 === 2) an = name(a, z); else if (f3 === 3 && w3 === 0 && a === 11) ip = z; });
        if (an === 'to' && ip >= 0) { u8[ip] = 1; n++; }   /* varint 11 and 1 are both one byte */
      });
      else if (op === 'Constant') attrs.forEach(function (at) {
        each(at[0], at[1], function (f3, w3, ta, tz) {
          if (f3 !== 5 || w3 !== 2) return;
          var dtp = -1, dt = 0, raw = null, dims = 0;
          each(ta, tz, function (f4, w4, a, z, x, s0) { if (f4 === 2 && w4 === 0) { dt = a; dtp = z; } else if (f4 === 9 && w4 === 2) raw = [s0, a, z]; else if (f4 === 1) dims++; });
          if (dt !== 11 || !raw || raw[2] - raw[1] !== 8 || raw[1] - raw[0] !== 2 || dims) return;
          var v = new DataView(u8.buffer, u8.byteOffset + raw[1], 8).getFloat64(0, true);
          u8[dtp] = 1;
          u8[raw[0]] = 0x4a; u8[raw[0] + 1] = 4;
          new DataView(u8.buffer, u8.byteOffset + raw[0] + 2, 4).setFloat32(0, v, true);
          u8[raw[0] + 6] = 0x78; u8[raw[0] + 7] = 0; u8[raw[0] + 8] = 0x78; u8[raw[0] + 9] = 0;   /* field 15 = 0, twice */
          n++;
        });
      });
    });
    return n;
  }

  /* ---------- init ---------- */
  async function init(m) {
    var t0 = now();
    spec = m.model;
    var wantGpu = m.ep === 'webgpu' || (m.ep === 'auto' && !!self.navigator.gpu && !!m.webgpuBase);
    if (wantGpu) {
      try {
        /* onnxruntime-web 1.31 WebGPU build (native WebGPU provider, asyncify wasm). Ops it lacks run on its CPU side. */
        var adapter = self.navigator.gpu ? await self.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) : null;
        if (!adapter) throw new Error('No WebGPU adapter (this device has no usable graphics card for this option)');
        if (m.needF16 && !adapter.features.has('shader-f16')) throw new Error('This graphics card cannot run half-precision models (WebGPU shader-f16 missing)');
        importScripts(m.webgpuBase + 'ort.webgpu.min.js');
        ort = self.ort;
        ort.env.wasm.wasmPaths = { mjs: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.module.js', wasm: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
        ep = 'webgpu';
      } catch (e) {
        if (m.ep === 'webgpu') throw e;
        ort = null; wantGpu = false;
      }
    }
    if (!ort) {
      importScripts(m.ortBase + 'ort.wasm.min.js');
      ort = self.ort;
      /* The loader is hosted as .module.js (not .mjs) so every static host sends a JavaScript MIME type for it. */
      ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
      ep = 'wasm';
    }
    ort.env.wasm.simd = true;
    ort.env.wasm.proxy = false;
    var threads = (self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') ? Math.max(1, m.threads || 1) : 1;
    ort.env.wasm.numThreads = threads;
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);   /* the compressed copy of the engine, when there is a good one */
    var t1 = now();
    step(m.id, 'session');
    try {
      var u8 = new Uint8Array(m.bytes), patched = 0;
      m.bytes = null;
      try { patched = patchDoubles(u8); } catch (pe) { patched = 0; }
      var so = {
        /* WebGPU leaves some nodes (e.g. Pow in BEN2/BiRefNet decoders) unassigned unless the CPU provider is listed too:
           without 'wasm' here session create fails in transformer_memcpy ("Provider type for Pow node ... is not set"). */
        executionProviders: ep === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
        graphOptimizationLevel: m.graphOpt || 'all'
      };
      if (m.session) Object.keys(m.session).forEach(function (k2) { so[k2] = m.session[k2]; });
      session = await ort.InferenceSession.create(u8, so);
      u8 = null;
    } catch (e) { throw new Error('session create failed: ' + explain(e)); }
    if (ep === 'webgpu') watchDevice();
    inName = session.inputNames[0];
    outName = session.outputNames[0];
    var t2 = now();
    /* Warm-up: the first run pays one-off kernel set-up, so keep it out of the "inference" number. Large models skip it
       (m.warmup === false): one of their runs costs as much as the photo itself. */
    var s = spec.size, tw = now();
    if (m.warmup !== false) {
      step(m.id, 'warmup');
      var zero = new ort.Tensor('float32', new Float32Array(3 * s * s), [1, 3, s, s]);
      var feeds = {}; feeds[inName] = zero;
      try { await session.run(feeds); } catch (e) { throw new Error('warm-up run failed: ' + explain(e)); }
    }
    var t3 = now();
    return { ep: ep, threads: ep === 'wasm' ? threads : 1, isolated: !!self.crossOriginIsolated,
      patchedDoubles: patched, timings: { runtimeMs: t1 - t0, sessionMs: t2 - t1, warmupMs: t3 - tw } };
  }

  /* The graphics card can be taken away at any time (another app, the screen going off, a driver reset): say so at once,
     instead of leaving a run that never answers. */
  function watchDevice() {
    try {
      var d = ort.env.webgpu && ort.env.webgpu.device;
      Promise.resolve(d).then(function (dev) {
        if (!dev || !dev.lost || typeof dev.lost.then !== 'function') return;
        gpuDevice = dev;
        dev.lost.then(function (info) {
          if (gpuDevice !== dev) return;   /* we let it go ourselves */
          try { self.postMessage({ type: 'lost', error: 'GPU device was lost' + (info && info.message ? ': ' + info.message : '') }); } catch (e) { /* closing */ }
        });
      }, function () { /* no device to watch */ });
    } catch (e) { /* an engine without the hook */ }
  }

  /* ---------- pixel helpers ---------- */

  /* Sliding-window box blur, edge-clamped (divides by the real window size). src/dst are Float32Array w*h, can be the same. */
  function boxBlur(src, w, h, r, dst, tmp) {
    var x, y, i, sum, n, lo, hi;
    tmp = tmp || new Float32Array(w * h);
    for (y = 0; y < h; y++) {
      var row = y * w;
      sum = 0;
      for (x = 0; x <= Math.min(r, w - 1); x++) sum += src[row + x];
      for (x = 0; x < w; x++) {
        lo = Math.max(0, x - r); hi = Math.min(w - 1, x + r);
        tmp[row + x] = sum / (hi - lo + 1);
        if (x + r + 1 < w) sum += src[row + x + r + 1];
        if (x - r >= 0) sum -= src[row + x - r];
      }
    }
    var col = new Float32Array(h), colOut = new Float32Array(h);
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) col[y] = tmp[y * w + x];
      sum = 0;
      for (i = 0; i <= Math.min(r, h - 1); i++) sum += col[i];
      for (y = 0; y < h; y++) {
        lo = Math.max(0, y - r); hi = Math.min(h - 1, y + r);
        colOut[y] = sum / (hi - lo + 1);
        if (y + r + 1 < h) sum += col[y + r + 1];
        if (y - r >= 0) sum -= col[y - r];
      }
      for (y = 0; y < h; y++) dst[y * w + x] = colOut[y];
    }
    return dst;
  }

  /* Bilinear resample of a Float32 plane. */
  function resizePlane(src, sw, sh, dw, dh, dst) {
    dst = dst || new Float32Array(dw * dh);
    var xs = new Int32Array(dw), xf = new Float32Array(dw), x, y;
    var rx = sw / dw, ry = sh / dh;
    for (x = 0; x < dw; x++) {
      var fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * rx - 0.5));
      xs[x] = Math.min(sw - 2 < 0 ? 0 : sw - 2, Math.floor(fx)); xf[x] = fx - xs[x];
      if (sw < 2) xf[x] = 0;
    }
    for (y = 0; y < dh; y++) {
      var fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * ry - 0.5));
      var y0 = Math.min(sh - 2 < 0 ? 0 : sh - 2, Math.floor(fy)), wy = sh < 2 ? 0 : fy - y0;
      var y1 = Math.min(sh - 1, y0 + 1);
      var r0 = y0 * sw, r1 = y1 * sw, o = y * dw;
      for (x = 0; x < dw; x++) {
        var x0 = xs[x], x1 = Math.min(sw - 1, x0 + 1), wx = xf[x];
        var a = src[r0 + x0] + (src[r0 + x1] - src[r0 + x0]) * wx;
        var b = src[r1 + x0] + (src[r1 + x1] - src[r1 + x0]) * wx;
        dst[o + x] = a + (b - a) * wy;
      }
    }
    return dst;
  }

  /* One row of resizePlane: g = rowGrid(sw, dw), out a Float32Array(dw). */
  function rowGrid(sw, dw) {
    var xs = new Int32Array(dw), xf = new Float32Array(dw), rx = sw / dw;
    for (var x = 0; x < dw; x++) {
      var fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * rx - 0.5));
      xs[x] = Math.min(sw - 2 < 0 ? 0 : sw - 2, Math.floor(fx)); xf[x] = fx - xs[x];
      if (sw < 2) xf[x] = 0;
    }
    return { xs: xs, xf: xf };
  }
  function resizeRow(src, sw, sh, dw, dh, y, g, out) {
    var xs = g.xs, xf = g.xf, ry = sh / dh;
    var fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * ry - 0.5));
    var y0 = Math.min(sh - 2 < 0 ? 0 : sh - 2, Math.floor(fy)), wy = sh < 2 ? 0 : fy - y0;
    var y1 = Math.min(sh - 1, y0 + 1);
    var r0 = y0 * sw, r1 = y1 * sw;
    for (var x = 0; x < dw; x++) {
      var x0 = xs[x], x1 = Math.min(sw - 1, x0 + 1), wx = xf[x];
      var a = src[r0 + x0] + (src[r0 + x1] - src[r0 + x0]) * wx;
      var b = src[r1 + x0] + (src[r1 + x1] - src[r1 + x0]) * wx;
      out[x] = a + (b - a) * wy;
    }
  }

  /* Area-average downsample by an integer factor. */
  function downsample(src, w, h, s) {
    var dw = Math.max(1, Math.floor(w / s)), dh = Math.max(1, Math.floor(h / s));
    var out = new Float32Array(dw * dh), x, y, i, j;
    var inv = 1 / (s * s);
    for (y = 0; y < dh; y++) for (x = 0; x < dw; x++) {
      var sum = 0;
      for (j = 0; j < s; j++) {
        var row = Math.min(h - 1, y * s + j) * w;
        for (i = 0; i < s; i++) sum += src[row + Math.min(w - 1, x * s + i)];
      }
      out[y * dw + x] = sum * inv;
    }
    return { data: out, w: dw, h: dh };
  }

  /* Fast guided filter (He & Sun): luminance guide, mask as the input. Runs the heavy part at 1/s resolution. */
  function guidedFilter(I, p, w, h, radius, eps, s) {
    var Id = downsample(I, w, h, s), pd = downsample(p, w, h, s);
    var dw = Id.w, dh = Id.h, n = dw * dh, r = Math.max(1, Math.round(radius / s)), i;
    var tmp = new Float32Array(n);
    var mI = boxBlur(Id.data, dw, dh, r, new Float32Array(n), tmp);
    var mp = boxBlur(pd.data, dw, dh, r, new Float32Array(n), tmp);
    var II = new Float32Array(n), Ip = new Float32Array(n);
    for (i = 0; i < n; i++) { II[i] = Id.data[i] * Id.data[i]; Ip[i] = Id.data[i] * pd.data[i]; }
    var mII = boxBlur(II, dw, dh, r, II, tmp), mIp = boxBlur(Ip, dw, dh, r, Ip, tmp);
    var a = new Float32Array(n), b = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var varI = mII[i] - mI[i] * mI[i], cov = mIp[i] - mI[i] * mp[i];
      a[i] = cov / (varI + eps);
      b[i] = mp[i] - a[i] * mI[i];
    }
    var ma = boxBlur(a, dw, dh, r, a, tmp), mb = boxBlur(b, dw, dh, r, b, tmp);
    /* The two coefficient planes are read back at full size a row at a time (the same bilinear sums as resizePlane,
       kept in single precision as a plane would keep them): two full-size planes fewer in memory. */
    var q = new Float32Array(w * h), ra = new Float32Array(w), rb = new Float32Array(w), g = rowGrid(dw, w), x, y;
    for (y = 0; y < h; y++) {
      resizeRow(ma, dw, dh, w, h, y, g, ra); resizeRow(mb, dw, dh, w, h, y, g, rb);
      var o = y * w;
      for (x = 0; x < w; x++) { var v = ra[x] * I[o + x] + rb[x]; q[o + x] = v < 0 ? 0 : v > 1 ? 1 : v; }
    }
    return q;
  }

  /* Blur-fusion foreground estimate (Forte & Pitie 2021, one pass): removes the old background colour from edge pixels. */
  function decontaminate(rgba, alpha, w, h, r) {
    var n = w * h, c, i, tmp = new Float32Array(n);
    var inv = new Float32Array(n), ab = new Float32Array(n), ib = new Float32Array(n);
    for (i = 0; i < n; i++) inv[i] = 1 - alpha[i];
    boxBlur(alpha, w, h, r, ab, tmp);
    boxBlur(inv, w, h, r, ib, tmp);
    var plane = new Float32Array(n), fb = new Float32Array(n), bb = new Float32Array(n);
    var Fb = [], Bb = [];
    for (c = 0; c < 3; c++) {
      for (i = 0; i < n; i++) plane[i] = rgba[i * 4 + c] / 255 * alpha[i];
      boxBlur(plane, w, h, r, fb, tmp);
      var f = new Float32Array(n);
      for (i = 0; i < n; i++) f[i] = ab[i] > 1e-4 ? fb[i] / ab[i] : 0;
      Fb.push(f);
      for (i = 0; i < n; i++) plane[i] = rgba[i * 4 + c] / 255 * inv[i];
      boxBlur(plane, w, h, r, bb, tmp);
      var b = new Float32Array(n);
      for (i = 0; i < n; i++) b[i] = ib[i] > 1e-4 ? bb[i] / ib[i] : 0;
      Bb.push(b);
    }
    for (i = 0; i < n; i++) {
      var al = alpha[i];
      if (al >= 0.999 || al <= 0.001) continue; /* fully inside or outside: colour is already right (or invisible) */
      for (c = 0; c < 3; c++) {
        var I = rgba[i * 4 + c] / 255;
        var F = Fb[c][i] + al * (I - al * Fb[c][i] - (1 - al) * Bb[c][i]);
        rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round(F * 255)));
      }
    }
  }

  /* Mean image-gradient magnitude along the mask edge: higher = the cut follows real edges. */
  function edgeScore(lum, alpha, w, h) {
    var sum = 0, cnt = 0, x, y;
    for (y = 1; y < h - 1; y += 1) {
      for (x = 1; x < w - 1; x += 1) {
        var i = y * w + x;
        var ga = Math.abs(alpha[i + 1] - alpha[i - 1]) + Math.abs(alpha[i + w] - alpha[i - w]);
        if (ga < 0.04) continue;
        var gl = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + w] - lum[i - w]);
        sum += gl * ga; cnt += ga;
      }
    }
    return cnt ? sum / cnt : 0;
  }

  /* Drop small islands (stray blobs the model picked up away from the subject): connected components on a coarse grid,
     anything under `frac` of the largest component is cleared, with a one-cell margin for its soft edge. */
  function despeckle(alpha, w, h, frac) {
    var f = Math.max(1, Math.round(Math.max(w, h) / 480));
    var gw = Math.ceil(w / f), gh = Math.ceil(h / f), gn = gw * gh, x, y, i;
    var on = new Uint8Array(gn), lab = new Int32Array(gn), sizes = [0];
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
      var px = Math.min(w - 1, x * f + (f >> 1)), py = Math.min(h - 1, y * f + (f >> 1));
      on[y * gw + x] = alpha[py * w + px] > 0.5 ? 1 : 0;
    }
    var stack = new Int32Array(gn), next = 0;
    for (i = 0; i < gn; i++) {
      if (!on[i] || lab[i]) continue;
      next++; var top = 0, size = 0;
      stack[top++] = i; lab[i] = next;
      while (top) {
        var j = stack[--top]; size++;
        var jx = j % gw, jy = (j / gw) | 0;
        if (jx > 0 && on[j - 1] && !lab[j - 1]) { lab[j - 1] = next; stack[top++] = j - 1; }
        if (jx < gw - 1 && on[j + 1] && !lab[j + 1]) { lab[j + 1] = next; stack[top++] = j + 1; }
        if (jy > 0 && on[j - gw] && !lab[j - gw]) { lab[j - gw] = next; stack[top++] = j - gw; }
        if (jy < gh - 1 && on[j + gw] && !lab[j + gw]) { lab[j + gw] = next; stack[top++] = j + gw; }
      }
      sizes.push(size);
    }
    if (!next) return 0;
    var big = Math.max.apply(null, sizes), dropped = 0;
    var keep = new Uint8Array(gn);
    for (i = 0; i < gn; i++) if (lab[i] && sizes[lab[i]] >= big * frac) keep[i] = 1;
    for (i = 1; i <= next; i++) if (sizes[i] < big * frac) dropped++;
    /* Keep pixels within two cells of a kept component (its soft edge); clear faint haze and small islands elsewhere. */
    var near = new Uint8Array(gn), R = 2;
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
      if (!keep[y * gw + x]) continue;
      for (var yy = Math.max(0, y - R); yy <= Math.min(gh - 1, y + R); yy++) for (var xx = Math.max(0, x - R); xx <= Math.min(gw - 1, x + R); xx++) near[yy * gw + xx] = 1;
    }
    for (y = 0; y < h; y++) {
      var row = ((y / f) | 0) * gw;
      for (x = 0; x < w; x++) if (!near[row + ((x / f) | 0)]) alpha[y * w + x] = 0;
    }
    return dropped;
  }

  /* ---------- run ---------- */
  /* Where the model looks and at what size (the same sums as plan() in le-bgremove.js, which scales the photo before it
     is sent). o.box (0…1 over the photo): the box plus a margin only, at the cap's resolution for that region; everything
     outside the box is cleared and the result is pasted into a whole-photo mask (≤ 4096 px a side). */
  function plan(W, H, o) {
    var maxSide = o.maxSide || 2560;
    var bx = o.box, rx = 0, ry = 0, rw = W, rh = H, keep = null;
    if (bx) {
      var mg = 0.08 * Math.max(bx.w * W, bx.h * H);
      keep = { x0: bx.x * W, y0: bx.y * H, x1: (bx.x + bx.w) * W, y1: (bx.y + bx.h) * H };
      rx = Math.max(0, Math.floor(keep.x0 - mg)); ry = Math.max(0, Math.floor(keep.y0 - mg));
      rw = Math.max(1, Math.min(W, Math.ceil(keep.x1 + mg)) - rx); rh = Math.max(1, Math.min(H, Math.ceil(keep.y1 + mg)) - ry);
    }
    var k = Math.min(1, maxSide / Math.max(rw, rh), bx ? 4096 / Math.max(W, H) : 1);
    return { W: W, H: H, rx: rx, ry: ry, rw: rw, rh: rh, keep: keep, k: k, w: Math.max(1, Math.round(rw * k)), h: Math.max(1, Math.round(rh * k)) };
  }
  async function run(m) {
    var t = {}, T = now(), bmp = m.bitmap, o = m.opts || {};
    /* o.pre: the page has already cut the region out and scaled it (le-bgremove.js, plan()), so the photo itself never
       comes here: W and H are the whole photo's size, the bitmap is the w x h working picture. */
    var pre = o.pre || null;
    var g = plan(pre ? pre.W : bmp.width, pre ? pre.H : bmp.height, o);
    var W = g.W, H = g.H, rx = g.rx, ry = g.ry, rw = g.rw, rh = g.rh, keep = g.keep, k = g.k, w = g.w, h = g.h;
    if (pre && (bmp.width !== w || bmp.height !== h)) throw new Error('The working picture has the wrong size.');
    var s = spec.size, n = w * h, i;
    step(m.id, 'decode');

    /* 1. full-size pixels of the region (scaled down only when over the cap) */
    var full = new OffscreenCanvas(w, h);
    var fctx = full.getContext('2d', { willReadFrequently: true });
    fctx.imageSmoothingQuality = 'high';
    if (pre) fctx.drawImage(bmp, 0, 0); else fctx.drawImage(bmp, rx, ry, rw, rh, 0, 0, w, h);
    if (bmp.close) bmp.close();   /* the photo's copy leaves memory before anything else is made */
    bmp = m.bitmap = null;
    var img = fctx.getImageData(0, 0, w, h);
    var cutWanted = !(o.maskOnly || keep);
    t.decodeMs = now() - T; T = now();

    /* 2. resize + normalise to the model input */
    var small = new OffscreenCanvas(s, s);
    var sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(full, 0, 0, s, s);
    var px = sctx.getImageData(0, 0, s, s).data;
    drop(small); small = sctx = null;
    if (!cutWanted) { drop(full); full = fctx = null; }   /* only the mask goes back: the pixels are in img already */
    var plane = s * s, input = new Float32Array(3 * plane), mean = spec.mean, std = spec.std;
    for (i = 0; i < plane; i++) {
      input[i] = (px[i * 4] / 255 - mean[0]) / std[0];
      input[plane + i] = (px[i * 4 + 1] / 255 - mean[1]) / std[1];
      input[2 * plane + i] = (px[i * 4 + 2] / 255 - mean[2]) / std[2];
    }
    px = null;
    t.preMs = now() - T; T = now();
    step(m.id, 'infer');

    /* 3. inference */
    var feeds = {}; feeds[inName] = new ort.Tensor('float32', input, [1, 3, s, s]);
    var out = await session.run(feeds);
    var o0 = out[outName];
    var raw = o0.data;
    input = null; feeds = null;
    t.inferMs = now() - T; T = now();
    step(m.id, 'refine');

    /* 4. sigmoid (when the model outputs logits) + min-max normalise */
    var m0 = new Float32Array(plane), mn = Infinity, mx = -Infinity;
    for (i = 0; i < plane; i++) {
      var v = raw[i];
      if (spec.sigmoid) v = 1 / (1 + Math.exp(-v));
      m0[i] = v; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    /* Models that already output probabilities (spec.minmax === false, the large options) are not stretched: a photo with
       no clear subject then stays faint and the coverage check below can say so, instead of amplifying haze. */
    if (spec.minmax !== false) {
      var span = mx - mn || 1;
      for (i = 0; i < plane; i++) m0[i] = (m0[i] - mn) / span;
    }
    if (o.debugRaw) t.raw = { min: mn, max: mx, dims: o0.dims.slice() };
    if (o0.dispose) o0.dispose();
    raw = null; out = null; o0 = null;

    /* 5. upscale the mask (bilinear) */
    var alpha = resizePlane(m0, s, s, w, h);
    m0 = null;
    t.upMs = now() - T; T = now();

    /* 6. refinement */
    var lum = null;
    function getLum() {
      if (lum) return lum;
      lum = new Float32Array(n);
      var d = img.data;
      for (var j = 0; j < n; j++) lum[j] = (0.299 * d[j * 4] + 0.587 * d[j * 4 + 1] + 0.114 * d[j * 4 + 2]) / 255;
      return lum;
    }
    var st = {};
    if (o.stats) st.edgeBefore = edgeScore(getLum(), alpha, w, h);
    var refine = o.refine || 'none';
    if (refine === 'guided') {
      var rad = o.radius || Math.max(4, Math.round(Math.max(w, h) * 0.006));
      var sub = Math.max(1, Math.min(8, Math.round(Math.max(w, h) / 500)));
      alpha = guidedFilter(getLum(), alpha, w, h, rad, o.eps || 1e-4, sub);
    }
    if (o.feather > 0) {
      var tmp2 = new Float32Array(n);
      boxBlur(alpha, w, h, Math.max(1, Math.round(o.feather)), alpha, tmp2);
      boxBlur(alpha, w, h, Math.max(1, Math.round(o.feather)), alpha, tmp2);
    }
    var soft = o.matte && o.harden ? new Float32Array(alpha) : null;
    if (o.harden) { /* contrast curve: values under lo go to 0, over hi go to 1 */
      var lo = o.harden[0], hi = o.harden[1], inv = 1 / Math.max(1e-4, hi - lo);
      for (i = 0; i < n; i++) { var q = (alpha[i] - lo) * inv; q = q < 0 ? 0 : q > 1 ? 1 : q; alpha[i] = q * q * (3 - 2 * q); }
    }
    if (o.despeckle) despeckle(alpha, w, h, o.despeckle);
    /* Auto-matte: the hardened mask stays for the confident inside and outside; the uncertain edge band (hair, fur,
       soft edges) gets true partial alpha from the photo's colours (le-cutout-kit.js, loaded here on first use). */
    if (soft) {
      var Tm = now();
      lum = null;   /* made again below if the statistics ask: the matting step needs the room */
      step(m.id, 'matte');
      try {
        if (!self.LECutoutKit) self.importScripts('le-cutout-kit.js');
        var am = self.LECutoutKit.autoMatte(img.data, soft, alpha, w, h, o.matteRadius || Math.max(3, Math.round(Math.max(w, h) / 250)));
        for (i = 0; i < n; i++) if (alpha[i] === 0 && soft[i] >= 0.5) am.a[i] = 0;   /* islands despeckle dropped stay dropped */
        alpha = am.a; st.band = am.band; st.matte = true;
      } catch (e) { st.matte = false; st.matteError = String(e && e.message || e).slice(0, 120); }
      t.matteMs = now() - Tm;
      soft = null;
    }
    if (keep) { /* outside the box: removed */
      var kx0 = (keep.x0 - rx) * k, ky0 = (keep.y0 - ry) * k, kx1 = (keep.x1 - rx) * k, ky1 = (keep.y1 - ry) * k, yy2, xx2;
      for (yy2 = 0; yy2 < h; yy2++) for (xx2 = 0; xx2 < w; xx2++) {
        var cx2 = Math.max(0, Math.min(1, xx2 + 1 - kx0, kx1 - xx2)), cy2 = Math.max(0, Math.min(1, yy2 + 1 - ky0, ky1 - yy2));
        if (cx2 * cy2 < 1) alpha[yy2 * w + xx2] *= cx2 * cy2;
      }
    }
    if (o.stats) st.edgeAfter = edgeScore(getLum(), alpha, w, h);
    /* Coverage: the share of clearly opaque pixels. Under 3 % or over 97 % means "no clear subject". */
    var solid = 0, area = n;
    for (i = 0; i < n; i++) if (alpha[i] > 0.5) solid++;
    if (keep) area = Math.max(1, (keep.x1 - keep.x0) * (keep.y1 - keep.y0) * k * k);
    st.coverage = Math.min(1, solid / area);
    t.refineMs = now() - T; T = now();

    /* 7. compose */
    var rgba = img.data;
    if (o.maskOnly || keep) {
      var ow = keep ? Math.max(1, Math.round(W * k)) : w, oh = keep ? Math.max(1, Math.round(H * k)) : h;
      var ox = keep ? Math.max(0, Math.min(ow - w, Math.round(rx * k))) : 0, oy = keep ? Math.max(0, Math.min(oh - h, Math.round(ry * k))) : 0;
      var mOnly = new Uint8ClampedArray(ow * oh), yy3, xx3;
      for (yy3 = 0; yy3 < h; yy3++) for (xx3 = 0; xx3 < w; xx3++) mOnly[(yy3 + oy) * ow + xx3 + ox] = Math.round(alpha[yy3 * w + xx3] * 255);
      if (keep) st.box = { x: ox, y: oy, w: w, h: h, scale: k };
      t.composeMs = now() - T; t.totalMs = Object.keys(t).reduce(function (a2, kk) { return a2 + (typeof t[kk] === 'number' ? t[kk] : 0); }, 0);
      img = null; alpha = null; lum = null;
      return { payload: { width: ow, height: oh, mask: mOnly.buffer, cut: null, timings: t, stats: st, raw: t.raw }, transfer: [mOnly.buffer] };
    }
    if (o.decontaminate) decontaminate(rgba, alpha, w, h, Math.max(2, Math.round(Math.max(w, h) / 160)));
    var maskData = new Uint8ClampedArray(n);
    for (i = 0; i < n; i++) {
      var a = Math.round(alpha[i] * 255);
      maskData[i] = a;
      rgba[i * 4 + 3] = a;
    }
    fctx.putImageData(img, 0, 0);
    var cut = full.transferToImageBitmap();
    drop(full);
    t.composeMs = now() - T; t.totalMs = Object.keys(t).reduce(function (a2, kk) { return a2 + (typeof t[kk] === 'number' ? t[kk] : 0); }, 0);
    return { payload: { width: w, height: h, mask: maskData.buffer, cut: cut, timings: t, stats: st, raw: t.raw }, transfer: [maskData.buffer, cut] };
  }

  self.onmessage = function (e) {
    var m = e.data;
    var job;
    if (m.type === 'init') job = init(m).then(function (r) { post(m.id, true, r); });
    else if (m.type === 'run') job = run(m).then(function (r) { post(m.id, true, r.payload, r.transfer); });
    else if (m.type === 'dispose') {
      /* The session first, then the graphics device itself: its memory is the largest thing this worker holds. */
      job = Promise.resolve().then(function () { return session && session.release ? session.release() : null; }).catch(function () { /* it was mid-run */ }).then(function () {
        session = null;
        var dev = gpuDevice; gpuDevice = null;
        try { if (dev && dev.destroy) dev.destroy(); } catch (e) { /* gone already */ }
        post(m.id, true, {});
      });
    } else return;
    job.catch(function (err) { post(m.id, false, { error: explain(err) }); });
  };
})();

/* JustEdit: a small animated GIF encoder (GIF89a), written for JustEdit, no outside code. Loaded on demand by the
   Video & GIF export (le-studio-animate.js, module id 'gif').

   LE.gif.encoder(width, height, { loop }) → { add(rgba, delayCs), frames(), bytes(), finish() → Blob }
   - rgba: the whole frame as RGBA bytes (Uint8ClampedArray, width × height × 4), opaque.
   - Only the part that changed since the last frame is written (a sub-rectangle drawn over the previous one); a frame
     that did not change at all only lengthens the previous frame's delay. A still end costs nothing.
   - Each written part gets its own 256-colour palette (median cut over a 15-bit histogram), or one palette for every frame
     (palette()). Flat colours that cover 2% of the picture or more keep an exact entry and are never dithered.
   - loop: 0 plays forever (the default), 1 plays once (no loop block), n plays n times.
   LE.gif.quantize(rgba, maxColors) → { palette: Uint8Array(768), index: Uint8Array } and LE.gif.lzw(index, minCodeSize, out)
   are exposed for tests. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.gif) return;

  /* ---------- Growable byte list ---------- */
  function Bytes() { this.parts = []; this.buf = new Uint8Array(65536); this.n = 0; this.total = 0; }
  Bytes.prototype.u8 = function (v) {
    if (this.n === this.buf.length) { this.parts.push(this.buf); this.buf = new Uint8Array(65536); this.n = 0; }
    this.buf[this.n++] = v & 255; this.total++;
  };
  Bytes.prototype.u16 = function (v) { this.u8(v & 255); this.u8((v >> 8) & 255); };
  Bytes.prototype.str = function (s) { for (var i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); };
  Bytes.prototype.arr = function (a) { for (var i = 0; i < a.length; i++) this.u8(a[i]); };
  Bytes.prototype.blob = function () { return new Blob(this.parts.concat([this.buf.slice(0, this.n)]), { type: 'image/gif' }); };

  /* ---------- Colours: median cut over a 5-bit-per-channel histogram ---------- */
  /* makePalette(rgba, maxColors) → { palette (768 bytes), many (more colours than fit), map(rgba, width, x0, y0) → indexes }.
     When colours had to be merged, map() adds a light 4 × 4 ordered dither that softens bands in gradients and photos. The
     dither follows the pixel's place on the whole frame (x0, y0 is the part's corner), so a part that is written again with
     the same palette looks exactly as before: no seams around what changed. */
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function makePalette(px, maxColors) {
    maxColors = Math.max(2, Math.min(256, maxColors || 256));
    var n = px.length >> 2, i, j, k;
    var cnt = new Uint32Array(32768), sr = new Uint32Array(32768), sg = new Uint32Array(32768), sb = new Uint32Array(32768);
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var r = px[j], g = px[j + 1], b = px[j + 2];
      k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      cnt[k]++; sr[k] += r; sg[k] += g; sb[k] += b;
    }
    var used = [];
    for (k = 0; k < 32768; k++) if (cnt[k]) used.push(k);
    /* Flat colours that cover much of the picture (the page, big shapes) keep an exact entry of their own, taken out of the
       median cut, so a photo on the page cannot shift them. Each is the most common exact colour of its bucket, and a pixel
       of exactly that colour is never dithered. */
    var keep = [], many = used.length > maxColors;
    if (many) {
      used.forEach(function (kk) { if (cnt[kk] >= n * 0.02) keep.push(kk); });
      keep.sort(function (a, b) { return cnt[b] - cnt[a]; });
      keep = keep.slice(0, 24);
    }
    var keepAt = null, keepRgb = null;
    if (keep.length) {
      keepAt = new Int16Array(32768).fill(-1);
      keep.forEach(function (kk, q) { keepAt[kk] = q; });
      var tally = keep.map(function () { return new Map(); });
      for (i = 0, j = 0; i < n; i++, j += 4) {
        k = ((px[j] >> 3) << 10) | ((px[j + 1] >> 3) << 5) | (px[j + 2] >> 3);
        var q0 = keepAt[k];
        if (q0 < 0) continue;
        var rgb = (px[j] << 16) | (px[j + 1] << 8) | px[j + 2], m0 = tally[q0];
        m0.set(rgb, (m0.get(rgb) || 0) + 1);
      }
      keepRgb = new Int32Array(32768).fill(-1);
      keep.forEach(function (kk, q) { var best = -1, bn = -1; tally[q].forEach(function (v, key) { if (v > bn) { bn = v; best = key; } }); keepRgb[kk] = best; });
      used = used.filter(function (kk) { return keepAt[kk] < 0; });
      maxColors -= keep.length;
    }
    function chan(key, c) { return c === 0 ? key >> 10 : c === 1 ? (key >> 5) & 31 : key & 31; }
    function boxOf(ks) {
      var lo = [31, 31, 31], hi = [0, 0, 0], total = 0;
      for (var q = 0; q < ks.length; q++) {
        var kk = ks[q];
        for (var c = 0; c < 3; c++) { var v = chan(kk, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
        total += cnt[kk];
      }
      var ax = 0, span = -1;
      for (var c2 = 0; c2 < 3; c2++) if (hi[c2] - lo[c2] > span) { span = hi[c2] - lo[c2]; ax = c2; }
      return { ks: ks, count: total, axis: ax, span: span };
    }
    var boxes = [];
    if (used.length <= maxColors) used.forEach(function (kk) { boxes.push({ ks: [kk] }); });
    else {
      boxes.push(boxOf(used));
      while (boxes.length < maxColors) {
        var best = -1, score = 0;
        for (i = 0; i < boxes.length; i++) {
          var bx = boxes[i];
          if (bx.ks.length < 2 || bx.span < 1) continue;
          var s = bx.count * bx.span;
          if (s > score) { score = s; best = i; }
        }
        if (best < 0) break;
        var B = boxes[best], ax2 = B.axis;
        B.ks.sort(function (a, b2) { return chan(a, ax2) - chan(b2, ax2); });
        var half = B.count / 2, acc = 0, cut = 1;
        for (i = 0; i < B.ks.length - 1; i++) { acc += cnt[B.ks[i]]; if (acc >= half) { cut = i + 1; break; } cut = i + 1; }
        boxes.splice(best, 1, boxOf(B.ks.slice(0, cut)), boxOf(B.ks.slice(cut)));
      }
    }
    var palette = new Uint8Array(768), lut = new Int16Array(32768), nb = boxes.length;
    lut.fill(-1);
    boxes.forEach(function (bx, bi) {
      var tr = 0, tg = 0, tb = 0, tc = 0;
      bx.ks.forEach(function (kk) { tr += sr[kk]; tg += sg[kk]; tb += sb[kk]; tc += cnt[kk]; lut[kk] = bi; });
      palette[bi * 3] = Math.round(tr / tc); palette[bi * 3 + 1] = Math.round(tg / tc); palette[bi * 3 + 2] = Math.round(tb / tc);
    });
    keep.forEach(function (kk, q) {   /* the kept flat colours, after the cut ones */
      var bi = nb + q, rgb = keepRgb[kk];
      palette[bi * 3] = (rgb >> 16) & 255; palette[bi * 3 + 1] = (rgb >> 8) & 255; palette[bi * 3 + 2] = rgb & 255;
      lut[kk] = bi;
    });
    var NB = nb + keep.length;
    function nearest(kk) {
      var r0 = (kk >> 10) * 8 + 4, g0 = ((kk >> 5) & 31) * 8 + 4, b0 = (kk & 31) * 8 + 4, bi = 0, bd = Infinity;
      for (var q = 0; q < NB; q++) { var dr = palette[q * 3] - r0, dg = palette[q * 3 + 1] - g0, db = palette[q * 3 + 2] - b0, dd = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (dd < bd) { bd = dd; bi = q; } }
      return (lut[kk] = bi);
    }
    return {
      palette: palette, colors: NB, many: many,
      map: function (rgba, width, x0, y0) {
        var m = rgba.length >> 2, out = new Uint8Array(m), w = width || m, a, b4, kk, v, off = 0;
        x0 = x0 || 0; y0 = y0 || 0;
        for (a = 0, b4 = 0; a < m; a++, b4 += 4) {
          var rr = rgba[b4], gg = rgba[b4 + 1], bb = rgba[b4 + 2];
          if (keepRgb) {   /* exactly a kept flat colour: its own entry, no dither */
            kk = ((rr >> 3) << 10) | ((gg >> 3) << 5) | (bb >> 3);
            if (keepRgb[kk] === ((rr << 16) | (gg << 8) | bb)) { out[a] = lut[kk]; continue; }
          }
          if (many) {
            off = BAYER[((((a / w) | 0) + y0) & 3) << 2 | ((a % w + x0) & 3)] - 7.5;
            rr += off; gg += off; bb += off;
            rr = rr < 0 ? 0 : rr > 255 ? 255 : rr; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; bb = bb < 0 ? 0 : bb > 255 ? 255 : bb;
          }
          kk = ((rr >> 3) << 10) | ((gg >> 3) << 5) | (bb >> 3);
          v = lut[kk];
          out[a] = v >= 0 ? v : nearest(kk);
        }
        return out;
      }
    };
  }
  function quantize(px, maxColors, width) {
    var p = makePalette(px, maxColors);
    return { palette: p.palette, index: p.map(px, width || 0), colors: p.colors };
  }

  /* ---------- LZW (variable code size, clear at 4096) into 255-byte sub-blocks ---------- */
  var TABLE = null;
  function lzw(index, minCode, out) {
    out.u8(minCode);
    var clear = 1 << minCode, eoi = clear + 1;
    var size = minCode + 1, next = eoi + 1;
    if (!TABLE) TABLE = new Int16Array(4096 * 256);
    var table = TABLE;
    table.fill(-1);
    var block = new Uint8Array(255), bn = 0, cur = 0, bits = 0;
    function byte(v) { block[bn++] = v; if (bn === 255) { out.u8(255); out.arr(block); bn = 0; } }
    function emit(code) {
      cur |= code << bits; bits += size;
      while (bits >= 8) { byte(cur & 255); cur >>>= 8; bits -= 8; }
    }
    emit(clear);
    var n = index.length;
    if (!n) { emit(eoi); if (bits > 0) byte(cur & 255); if (bn) { out.u8(bn); out.arr(block.subarray(0, bn)); } out.u8(0); return; }
    var prefix = index[0];
    for (var i = 1; i < n; i++) {
      var k = index[i], key = (prefix << 8) | k, code = table[key];
      if (code >= 0) { prefix = code; continue; }
      emit(prefix);
      if (next === 4096) { emit(clear); table.fill(-1); next = eoi + 1; size = minCode + 1; }
      else { if (next >= (1 << size)) size++; table[key] = next++; }
      prefix = k;
    }
    emit(prefix);
    emit(eoi);
    if (bits > 0) byte(cur & 255);
    if (bn) { out.u8(bn); out.arr(block.subarray(0, bn)); }
    out.u8(0);
  }

  /* ---------- What changed between two frames (null: nothing) ---------- */
  function diffRect(a, b, w, h) {
    var A = new Uint32Array(a.buffer, a.byteOffset, w * h), Bv = new Uint32Array(b.buffer, b.byteOffset, w * h);
    var top = -1, bottom = -1, left = w, right = -1, x, y, row;
    for (y = 0; y < h && top < 0; y++) { row = y * w; for (x = 0; x < w; x++) if (A[row + x] !== Bv[row + x]) { top = y; break; } }
    if (top < 0) return null;
    for (y = h - 1; y >= top && bottom < 0; y--) { row = y * w; for (x = 0; x < w; x++) if (A[row + x] !== Bv[row + x]) { bottom = y; break; } }
    for (y = top; y <= bottom; y++) {
      row = y * w;
      for (x = 0; x < left; x++) if (A[row + x] !== Bv[row + x]) { left = x; break; }
      for (x = w - 1; x > right; x--) if (A[row + x] !== Bv[row + x]) { right = x; break; }
    }
    return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  }
  function crop(px, w, r) {
    if (r.x === 0 && r.y === 0 && r.w === w && r.h * w * 4 === px.length) return px;
    var out = new Uint8ClampedArray(r.w * r.h * 4);
    for (var y = 0; y < r.h; y++) out.set(px.subarray(((r.y + y) * w + r.x) * 4, ((r.y + y) * w + r.x + r.w) * 4), y * r.w * 4);
    return out;
  }

  function encoder(w, h, o) {
    o = o || {};
    w = Math.max(1, Math.min(65535, w | 0)); h = Math.max(1, Math.min(65535, h | 0));
    var out = new Bytes();
    out.str('GIF89a'); out.u16(w); out.u16(h);
    out.u8(0x70); out.u8(0); out.u8(0);   /* no global table, 8-bit colour resolution */
    var loop = o.loop == null ? 0 : Math.max(0, Math.min(65535, o.loop | 0));
    if (loop !== 1) { out.u8(0x21); out.u8(0xFF); out.u8(11); out.str('NETSCAPE2.0'); out.u8(3); out.u8(1); out.u16(loop === 0 ? 0 : loop - 1); out.u8(0); }
    var prev = null, pend = null, frames = 0, done = false, fixed = null;
    function write(f) {
      var pal = f.pal || makePalette(f.data, 256);
      var q = { palette: pal.palette, index: pal.map(f.data, f.rect.w, f.rect.x, f.rect.y) };
      out.u8(0x21); out.u8(0xF9); out.u8(4); out.u8(0x04);   /* graphic control: leave the frame in place */
      out.u16(Math.max(2, Math.min(65535, Math.round(f.delay)))); out.u8(0); out.u8(0);
      out.u8(0x2C); out.u16(f.rect.x); out.u16(f.rect.y); out.u16(f.rect.w); out.u16(f.rect.h);
      out.u8(0x87);   /* a local table of 256 colours */
      out.arr(q.palette);
      lzw(q.index, 8, out);
    }
    function flush() { if (pend) { write(pend); pend = null; } }
    return {
      /* Returns true when the frame was written (false: it matched the last one, which now lasts longer). */
      add: function (px, delay) {
        if (done) throw new Error('The GIF is already finished.');
        delay = delay > 0 ? delay : 10;
        var r = prev ? diffRect(prev, px, w, h) : { x: 0, y: 0, w: w, h: h };
        if (!r) { if (pend) pend.delay += delay; return false; }
        flush();
        pend = { rect: r, data: crop(px, w, r), delay: delay, pal: fixed };
        if (pend.data === px) pend.data = px.slice();
        if (!prev) prev = new Uint8ClampedArray(px.length);
        prev.set(px);
        frames++;
        return true;
      },
      /* One palette for the frames that follow (made from a reference frame, such as the finished page): the same
         colours everywhere, so parts written again match what is already shown. null goes back to one per frame. */
      palette: function (px) { fixed = px ? makePalette(px, 256) : null; },
      frames: function () { return frames; },
      bytes: function () { return out.total; },
      finish: function () { if (!done) { flush(); out.u8(0x3B); done = true; prev = null; } return out.blob(); }
    };
  }

  LE.gif = { encoder: encoder, quantize: quantize, palette: makePalette, lzw: function (index, minCode) { var b = new Bytes(); lzw(index, minCode, b); return b.blob(); }, version: 1 };
})();

/* JustEdit Gallery: thumbnails and photo details, off the main thread. docs/GALLERY.md has the contract.
   In: { id, file, want: 'thumb'|'details', max, type, name?, raw? }
   Out: { id, ok, blob?, tw, th, w, h, taken, exif, mime, reason? }
   The same file also loads as a plain script where workers or OffscreenCanvas are missing (older Safari): it then
   exposes LEGallery._thumbCore.run and decodes with an <img> and a canvas. Nothing here may throw out of a job. */
(function (root) {
  'use strict';
  var IS_WORKER = typeof document === 'undefined';
  var HEAD = 262144;            /* first read: enough for nearly every header and EXIF block */
  var MORE = 262144;            /* how far past a segment that ran off the end to read next time */
  var HEAD_CAP = 16777216;      /* never chase a broken JPEG header further than this */
  var RAW_SCAN = 8388608;       /* embedded previews of camera RAW files sit in the first megabytes */
  var BIG = 80 * 1048576;       /* past this a decode can take the tab down on a small phone */

  /* ---------- reading ---------- */
  function read(blob, from, to) {
    var s = blob.slice(from, to);
    if (s.arrayBuffer) return s.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(new Uint8Array(r.result)); };
      r.onerror = function () { rej(r.error || new Error('read')); };
      r.readAsArrayBuffer(s);
    });
  }
  /* Every read is bounds-checked: a cut-off or hostile file gives zeros, never an exception. */
  function u16(b, o, le) { if (o < 0 || o + 2 > b.length) return 0; return le ? (b[o] | b[o + 1] << 8) : (b[o] << 8 | b[o + 1]); }
  function u32(b, o, le) {
    if (o < 0 || o + 4 > b.length) return 0;
    return le ? (b[o] | b[o + 1] << 8 | b[o + 2] << 16) + b[o + 3] * 16777216 : b[o] * 16777216 + (b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]);
  }
  function tag(b, o) { if (o < 0 || o + 4 > b.length) return ''; return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }
  function find4(b, a, c, d, e, from, to) {
    var n = Math.min(b.length - 3, to || b.length), i = from || 0;
    while (i < n) {
      i = b.indexOf(a, i);
      if (i < 0 || i >= n) return -1;
      if (b[i + 1] === c && b[i + 2] === d && b[i + 3] === e) return i;
      i++;
    }
    return -1;
  }

  /* ---------- what the bytes really are (the extension is not trusted) ---------- */
  var HEIC_BRANDS = { heic: 1, heix: 1, hevc: 1, hevx: 1, heim: 1, heis: 1, hevm: 1, hevs: 1 };
  function sniff(b) {
    if (b.length < 4) return '';
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
    var t0 = tag(b, 0);
    if (t0 === 'RIFF' && tag(b, 8) === 'WEBP') return 'image/webp';
    if (tag(b, 4) === 'ftyp') {
      var end = Math.min(u32(b, 0), b.length, 256), brands = [tag(b, 8)], i;
      for (i = 16; i + 4 <= end; i += 4) brands.push(tag(b, i));
      if (brands[0] === 'crx ') return 'image/x-raw';
      if (brands.indexOf('avif') >= 0 || brands.indexOf('avis') >= 0) return 'image/avif';
      for (i = 0; i < brands.length; i++) if (HEIC_BRANDS[brands[i]]) return 'image/heic';
      if (brands.indexOf('mif1') >= 0 || brands.indexOf('msf1') >= 0) return 'image/heif';
      return '';
    }
    if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2A && b[3] === 0) || (b[0] === 0x4D && b[1] === 0x4D && b[2] === 0 && b[3] === 0x2A)) return 'image/tiff';
    if (t0 === 'IIRO' || t0 === 'IIRS' || t0 === 'IIU\u0000' || t0 === 'FOVb' || t0 === 'FUJI') return 'image/x-raw';
    if (b[0] === 0x42 && b[1] === 0x4D && b.length >= 26) {
      var dib = u32(b, 14, true);
      if (dib === 12 || dib === 40 || dib === 52 || dib === 56 || dib === 108 || dib === 124) return 'image/bmp';
    }
    if ((b[0] === 0xFF && b[1] === 0x0A) || (u32(b, 0) === 12 && tag(b, 4) === 'JXL ')) return 'image/jxl';
    var s = '', n = Math.min(b.length, 1024);
    for (var k = 0; k < n; k++) s += String.fromCharCode(b[k]);
    if (/<svg[\s>]/i.test(s)) return 'image/svg+xml';
    return '';
  }

  /* ---------- EXIF (a TIFF block: IFD0, the Exif sub IFD, and whether a GPS IFD has a latitude) ---------- */
  var TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
  function parseTiff(b, s, end, out) {
    end = Math.min(end, b.length);
    if (s < 0 || s + 8 > end) return;
    var le = b[s] === 0x49 && b[s + 1] === 0x49;
    if (!le && !(b[s] === 0x4D && b[s + 1] === 0x4D)) return;
    var ex = { make: '', model: '', lens: '', iso: 0, fnum: 0, exp: 0, focal: 0, gps: false, orient: 0 };
    var dt = '', dto = '', dtd = '', exifPtr = 0, gpsPtr = 0, any = false, tw = 0, th = 0;

    function ascii(vo, count) {
      var s2 = '', n = Math.min(count, 160);
      for (var i = 0; i < n; i++) { var c = b[vo + i]; if (!c) break; if (c >= 32 && c < 127) s2 += String.fromCharCode(c); }
      return s2.replace(/\s+/g, ' ').trim();
    }
    function num(type, vo) {
      if (type === 3 || type === 8) return u16(b, vo, le);
      if (type === 4 || type === 9) return u32(b, vo, le);
      if (type === 1 || type === 6 || type === 7) return b[vo] || 0;
      if (type === 5 || type === 10) { var d = u32(b, vo + 4, le); var v = d ? u32(b, vo, le) / d : 0; return isFinite(v) ? v : 0; }
      return 0;
    }
    function ifd(off, fn) {
      var p = s + off;
      if (off < 8 || p + 2 > end) return;
      var cnt = Math.min(u16(b, p, le), 400);
      for (var i = 0; i < cnt; i++) {
        var e = p + 2 + i * 12;
        if (e + 12 > end) break;
        var type = u16(b, e + 2, le), count = u32(b, e + 4, le);
        if (type < 1 || type > 12 || count < 1 || count > 65536) continue;
        var size = TYPE_SIZE[type] * count;
        var vo = size <= 4 ? e + 8 : s + u32(b, e + 8, le);
        if (vo < s || vo + size > end) continue;
        fn(u16(b, e, le), type, count, vo);
      }
    }
    ifd(u32(b, s + 4, le), function (t, type, count, vo) {
      if (t === 0x010F) { ex.make = ascii(vo, count); any = true; }
      else if (t === 0x0110) { ex.model = ascii(vo, count); any = true; }
      else if (t === 0x0112) { var o = num(type, vo); if (o >= 1 && o <= 8) { ex.orient = o; any = true; } }
      else if (t === 0x0132) dt = ascii(vo, count);
      else if (t === 0x8769) exifPtr = num(type, vo);
      else if (t === 0x8825) gpsPtr = num(type, vo);
      else if (t === 0x0100) tw = num(type, vo);
      else if (t === 0x0101) th = num(type, vo);
    });
    if (exifPtr) ifd(exifPtr, function (t, type, count, vo) {
      any = true;
      if (t === 0x9003) dto = ascii(vo, count);
      else if (t === 0x9004) dtd = ascii(vo, count);
      else if (t === 0x829A) ex.exp = +num(type, vo).toPrecision(4) || 0;
      else if (t === 0x829D) ex.fnum = Math.round(num(type, vo) * 10) / 10 || 0;
      else if (t === 0x8827) ex.iso = Math.round(num(type, vo)) || 0;
      else if (t === 0x920A) ex.focal = Math.round(num(type, vo) * 10) / 10 || 0;
      else if (t === 0xA434) ex.lens = ascii(vo, count);
    });
    /* Only that a place was recorded, for the "has location" filter. The coordinates are never read. */
    if (gpsPtr) ifd(gpsPtr, function (t) { if (t === 2) { ex.gps = true; any = true; } });
    var taken = date(dto) || date(dtd) || date(dt);
    if (taken) any = true;
    out.tiffW = tw; out.tiffH = th;
    if (any) { out.exif = ex; out.taken = taken; out.orient = ex.orient; }
  }
  /* "2024:06:01 14:03:22" is camera local time with no zone: keep it as local time. */
  function date(s) {
    var m = /^(\d{4})[:\-\/](\d{2})[:\-\/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s || '');
    if (!m) return 0;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1970 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return 0;
    var t = new Date(y, mo - 1, d, +m[4], +m[5], +m[6]).getTime();
    return isFinite(t) && t > 0 ? t : 0;
  }

  /* ---------- headers ---------- */
  function isSOF(m) { return m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC; }
  /* out.need > b.length means a segment ran past what was read: read that far and parse again. */
  function parseJpeg(b, out) {
    var o = 2, n = b.length, guard = 0;
    out.need = 0;
    while (guard++ < 4000) {
      if (o + 4 > n) { out.need = o + 4; break; }
      if (b[o] !== 0xFF) { o++; continue; }
      var m = b[o + 1];
      if (m === 0xFF) { o++; continue; }
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { o += 2; continue; }
      if (m === 0xD9 || m === 0xDA) break;
      var len = u16(b, o + 2);
      if (len < 2) break;
      if (isSOF(m)) {
        if (o + 9 > n) { out.need = o + 9; break; }
        out.h = u16(b, o + 5); out.w = u16(b, o + 7); out.sof = m;
        break;
      }
      if (m === 0xE1 && !out.exifRead && tag(b, o + 4) === 'Exif') {
        if (o + 2 + len > n) { out.need = o + 2 + len; break; }
        out.exifRead = true;
        parseTiff(b, o + 10, o + 2 + len, out);
      }
      o += 2 + len;
    }
    return out;
  }
  function parseWebp(b, out) {
    var c = tag(b, 12);
    if (c === 'VP8 ') {
      if (b[23] === 0x9D && b[24] === 0x01 && b[25] === 0x2A) { out.w = u16(b, 26, true) & 0x3FFF; out.h = u16(b, 28, true) & 0x3FFF; }
    } else if (c === 'VP8L') {
      if (b[20] === 0x2F) { var v = u32(b, 21, true); out.w = (v & 0x3FFF) + 1; out.h = ((v >>> 14) & 0x3FFF) + 1; }
    } else if (c === 'VP8X' && b.length >= 30) {
      out.w = 1 + (b[24] | b[25] << 8 | b[26] << 16); out.h = 1 + (b[27] | b[28] << 8 | b[29] << 16);
    }
  }
  /* AVIF and HEIC, best effort: the largest 'ispe' box is the whole picture (tiles and the small preview are smaller). */
  function parseIso(b, out) {
    var i = 0, best = 0, guard = 0;
    while (guard++ < 64) {
      i = find4(b, 0x69, 0x73, 0x70, 0x65, i);
      if (i < 0) break;
      var w = u32(b, i + 8), h = u32(b, i + 12);
      if (w > 0 && h > 0 && w <= 65535 && h <= 65535 && w * h > best) { best = w * h; out.w = w; out.h = h; }
      i += 4;
    }
    var r = find4(b, 0x69, 0x72, 0x6F, 0x74, 0);
    if (r > 0 && r + 4 < b.length && (b[r + 4] & 1) && out.w) { var t = out.w; out.w = out.h; out.h = t; }
  }
  function header(b, mime, out) {
    if (mime === 'image/jpeg') {
      parseJpeg(b, out);
      out.rawW = out.w; out.rawH = out.h;
      if (out.orient >= 5 && out.orient <= 8) { var t = out.w; out.w = out.h; out.h = t; }
    } else if (mime === 'image/png') { if (tag(b, 12) === 'IHDR') { out.w = u32(b, 16); out.h = u32(b, 20); } }
    else if (mime === 'image/gif') { out.w = u16(b, 6, true); out.h = u16(b, 8, true); }
    else if (mime === 'image/webp') parseWebp(b, out);
    else if (mime === 'image/bmp') {
      if (u32(b, 14, true) === 12) { out.w = u16(b, 18, true); out.h = u16(b, 20, true); }
      else { out.w = u32(b, 18, true); var bh = u32(b, 22, true) | 0; out.h = Math.abs(bh); }
    } else if (mime === 'image/avif' || mime === 'image/heic' || mime === 'image/heif') parseIso(b, out);
    else if (mime === 'image/tiff') { parseTiff(b, 0, b.length, out); out.w = out.tiffW || 0; out.h = out.tiffH || 0; }
    if (!(out.w > 0 && out.h > 0 && out.w < 1e6 && out.h < 1e6)) { out.w = 0; out.h = 0; }
  }

  /* ---------- camera RAW: the JPEG preview the camera put inside ---------- */
  /* Walks one JPEG from its start marker to its end marker. Lossless JPEG (the sensor data in CR2 and DNG) is refused:
     no browser decodes it. */
  function walkJpeg(b, s) {
    var o = s + 2, n = b.length, w = 0, h = 0, sof = 0, guard = 0;
    while (guard++ < 400) {
      if (o + 4 > n || b[o] !== 0xFF) return null;
      var m = b[o + 1];
      if (m === 0xFF) { o++; continue; }
      if (m === 0xD8 || m === 0xD9 || (m >= 0xD0 && m <= 0xD7)) return null;
      var len = u16(b, o + 2);
      if (len < 2) return null;
      if (isSOF(m)) { if (m > 0xC2) return null; h = u16(b, o + 5); w = u16(b, o + 7); sof = m; }
      o += 2 + len;
      if (m === 0xDA) break;
    }
    if (!sof || !w || !h) return null;
    /* Compressed data: FF00 and restart markers are part of it; progressive files carry more tables and scans. */
    guard = 0;
    while (guard++ < 5e6) {
      var j = b.indexOf(0xFF, o);
      if (j < 0 || j + 1 >= n) return null;
      var k = b[j + 1];
      if (k === 0 || (k >= 0xD0 && k <= 0xD7)) { o = j + 2; continue; }
      if (k === 0xFF) { o = j + 1; continue; }
      if (k === 0xD9) return { start: s, end: j + 2, w: w, h: h };
      if (k === 0xD8 || j + 4 > n) return null;
      var l2 = u16(b, j + 2);
      if (l2 < 2) return null;
      o = j + 2 + l2;
    }
    return null;
  }
  function findPreviews(b) {
    var out = [], i = 0, guard = 0;
    while (out.length < 16 && guard++ < 200000) {
      i = b.indexOf(0xFF, i);
      if (i < 0 || i + 3 >= b.length) break;
      if (b[i + 1] === 0xD8 && b[i + 2] === 0xFF) {
        var c = walkJpeg(b, i);
        if (c) { out.push(c); i = c.end; continue; }
      }
      i++;
    }
    out.sort(function (x, y) { return y.w * y.h - x.w * x.h; });
    return out;
  }

  /* ---------- drawing ---------- */
  function fit(w, h, max) {
    var s = Math.min(1, max / Math.max(w, h));
    return { tw: Math.max(1, Math.round(w * s)), th: Math.max(1, Math.round(h * s)) };
  }
  function mk(w, h) {
    if (IS_WORKER) return new OffscreenCanvas(w, h);
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function encode(c, type, q) {
    if (c.convertToBlob) return c.convertToBlob({ type: type, quality: q });
    return new Promise(function (res, rej) { c.toBlob(function (bl) { if (bl) res(bl); else rej(new Error('encode')); }, type, q); });
  }
  /* EXIF orientation as a canvas transform, for the cases where the browser did not turn the picture itself. */
  function orientTransform(ctx, rot, W, H) {
    if (rot === 2) ctx.transform(-1, 0, 0, 1, W, 0);
    else if (rot === 3) ctx.transform(-1, 0, 0, -1, W, H);
    else if (rot === 4) ctx.transform(1, 0, 0, -1, 0, H);
    else if (rot === 5) ctx.transform(0, 1, 1, 0, 0, 0);
    else if (rot === 6) ctx.transform(0, 1, -1, 0, W, 0);
    else if (rot === 7) ctx.transform(0, -1, -1, 0, W, H);
    else if (rot === 8) ctx.transform(0, -1, 1, 0, 0, H);
  }
  /* src (bitmap, img or canvas) of sw x sh -> a canvas whose longest side is max. One step down to twice the target
     first: a single big reduction skips pixels and looks gritty. */
  function scale(src, sw, sh, rot, max) {
    var turned = rot >= 5 && rot <= 8;
    var t = fit(turned ? sh : sw, turned ? sw : sh, max);
    var pw = turned ? t.th : t.tw, ph = turned ? t.tw : t.th;
    var from = src;
    if (sw > pw * 2.5) {
      var mid = mk(pw * 2, ph * 2), mx = mid.getContext('2d');
      mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'medium';
      mx.drawImage(src, 0, 0, pw * 2, ph * 2);
      from = mid;
    }
    var c = mk(t.tw, t.th), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (rot > 1) orientTransform(x, rot, t.tw, t.th);
    x.drawImage(from, 0, 0, pw, ph);
    if (from !== src) { from.width = 1; from.height = 1; }
    return { canvas: c, tw: t.tw, th: t.th };
  }
  function finish(r, type) {
    return encode(r.canvas, type || 'image/webp', 0.74).then(function (bl) {
      if (bl && bl.type === 'image/webp') return bl;
      /* Safari cannot write WebP and hands back PNG: use JPEG, on white because JPEG has no see-through. */
      var c = mk(r.tw, r.th), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, r.tw, r.th); x.drawImage(r.canvas, 0, 0);
      return encode(c, 'image/jpeg', 0.8);
    }).then(function (bl) {
      if (!bl || !bl.size) throw new Error('encode');
      return { blob: bl, tw: r.tw, th: r.th, sw: r.sw, sh: r.sh };
    });
  }
  /* The browser turned the picture when what it decoded has the turned size. Square pictures cannot tell. */
  function manualRot(info, gotW, gotH) {
    if (info.rot) return info.rot;
    if (info.orient >= 5 && info.rawW && info.rawW !== info.rawH && gotW === info.rawW && gotH === info.rawH) return info.orient;
    return 0;
  }

  /* Worker: createImageBitmap resizes while decoding where the browser can, so no full-size canvas is ever made. */
  function bitmapThumb(blob, info, max, type) {
    function full() {
      return createImageBitmap(blob, { imageOrientation: 'from-image' })
        .catch(function () { return createImageBitmap(blob); })
        .then(function (bm) {
          var r;
          try {
            var rot = manualRot(info, bm.width, bm.height);
            r = scale(bm, bm.width, bm.height, rot, max);
            r.sw = rot >= 5 ? bm.height : bm.width; r.sh = rot >= 5 ? bm.width : bm.height;
          } finally { bm.close(); }
          return finish(r, type);
        });
    }
    if (!(info.w && info.h) || info.rot) return full();
    var t = fit(info.w, info.h, max);
    return createImageBitmap(blob, { resizeWidth: t.tw, resizeHeight: t.th, resizeQuality: 'medium', imageOrientation: 'from-image' })
      .then(function (bm) {
        /* A browser that ignored the options, or sized before turning, gives another size: take the long way. */
        if (bm.width !== t.tw || bm.height !== t.th) { bm.close(); return full(); }
        var c = mk(t.tw, t.th);
        try { c.getContext('2d').drawImage(bm, 0, 0); } finally { bm.close(); }
        return finish({ canvas: c, tw: t.tw, th: t.th, sw: info.w, sh: info.h }, type);
      }, full);
  }
  /* Page fallback: an <img> decodes (off the main thread where img.decode exists), a canvas scales. */
  function imgThumb(blob, info, max, type) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      function done() { URL.revokeObjectURL(url); img.src = ''; }
      img.onload = function () {
        var go = function () {
          try {
            var sw = img.naturalWidth, sh = img.naturalHeight;
            if (!sw || !sh) { done(); rej(new Error('size')); return; }
            var rot = manualRot(info, sw, sh), r = scale(img, sw, sh, rot, max);
            r.sw = rot >= 5 ? sh : sw; r.sh = rot >= 5 ? sw : sh;
            done();
            res(finish(r, type));
          } catch (e) { done(); rej(e); }
        };
        if (img.decode) img.decode().then(go, go); else go();
      };
      img.onerror = function () { done(); rej(new Error('decode')); };
      img.src = url;
    });
  }
  function makeThumb(blob, info, max, type) {
    return IS_WORKER ? bitmapThumb(blob, info, max, type) : imgThumb(blob, info, max, type);
  }

  /* ---------- one job ---------- */
  function readHeader(file, mime, out) {
    return read(file, 0, Math.min(file.size, HEAD)).then(function loop(b) {
      var o = { w: 0, h: 0, exif: null, taken: 0, orient: 0, need: 0 };
      header(b, mime || sniff(b), o);
      /* A big EXIF block, colour profile or second picture can push the size past the first read. */
      if (o.need > b.length && b.length < file.size && b.length < HEAD_CAP) {
        return read(file, 0, Math.min(file.size, o.need + MORE, HEAD_CAP)).then(loop);
      }
      out.w = o.w; out.h = o.h; out.exif = o.exif; out.taken = o.taken;
      return { b: b, o: o };
    });
  }
  function rawThumb(file, head, tiffOrient, out, msg) {
    var size = file.size;
    var p = size <= head.length ? Promise.resolve(head) : read(file, 0, Math.min(size, RAW_SCAN));
    return p.then(function (b) {
      var all = findPreviews(b);
      if (!all.length) throw new Error('none');
      /* Decode the smallest preview that still fills the thumbnail: the full-size one can be 20 megapixels. */
      var order = all.filter(function (c) { return Math.max(c.w, c.h) >= msg.max; }).reverse().concat(all.filter(function (c) { return Math.max(c.w, c.h) < msg.max; }));
      var big = all[0], i = 0;
      function next() {
        if (i >= order.length || i >= 3) throw new Error('none');
        var c = order[i++], o = { w: 0, h: 0, exif: null, taken: 0, orient: 0 };
        header(b.subarray(c.start, c.end), 'image/jpeg', o);
        /* Fuji and others keep the camera details only inside the preview. */
        if (!out.exif && o.exif) { out.exif = o.exif; out.taken = o.taken; }
        var info = { w: o.w, h: o.h, rawW: o.rawW, rawH: o.rawH, orient: o.orient, rot: 0 };
        /* A preview with no orientation of its own lies the way the sensor does: turn it as the RAW says. */
        if (!o.orient && tiffOrient > 1) info.rot = tiffOrient;
        return makeThumb(file.slice(c.start, c.end, 'image/jpeg'), info, msg.max, msg.type).then(function (t) {
          var turned = (o.orient || tiffOrient) >= 5;
          out.w = turned ? big.h : big.w; out.h = turned ? big.w : big.h;
          return t;
        }, next);
      }
      return next();
    });
  }
  function run(msg) {
    var file = msg.file, out = { id: msg.id, ok: false, tw: 0, th: 0, w: 0, h: 0, taken: 0, exif: null, mime: '' };
    var thumb = msg.want === 'thumb', max = msg.max || 320;
    msg.max = max;
    return Promise.resolve().then(function () {
      if (!file || !file.slice || !file.size) throw new Error('empty');
      return read(file, 0, Math.min(file.size, 4096));
    }).then(function (first) {
      var mime = sniff(first);
      /* A RAW extension over TIFF-like or unknown bytes is a camera file; over JPEG bytes it is just a JPEG. */
      var raw = mime === 'image/x-raw' || (!!msg.raw && (mime === 'image/tiff' || mime === ''));
      out.mime = raw ? 'image/x-raw' : mime;
      if (raw) {
        return read(file, 0, Math.min(file.size, HEAD)).then(function (b) {
          var o = { exif: null, taken: 0, orient: 0 };
          parseTiff(b, 0, b.length, o);
          out.exif = o.exif; out.taken = o.taken;
          if (!thumb) { out.ok = true; return out; }
          if (file.size > BIG * 2) { out.reason = 'big'; return out; }
          return rawThumb(file, b, o.orient, out, msg).then(function (t) {
            out.ok = true; out.blob = t.blob; out.tw = t.tw; out.th = t.th; return out;
          }, function () { out.reason = 'raw'; return out; });
        });
      }
      return readHeader(file, mime, out).then(function (hd) {
        if (!thumb) { out.ok = true; return out; }
        if (file.size > BIG) { out.reason = 'big'; return out; }
        /* SVG has no decoder in a worker; the page draws it. */
        if (IS_WORKER && mime === 'image/svg+xml') { out.reason = 'main'; return out; }
        var o = hd.o, info = { w: o.w, h: o.h, rawW: o.rawW, rawH: o.rawH, orient: o.orient, rot: 0 };
        /* An <img> goes by the blob's type (an SVG with none will not load), so give it the type the bytes showed. */
        var pic = (!IS_WORKER && mime && file.type !== mime) ? file.slice(0, file.size, mime) : file;
        return makeThumb(pic, info, max, msg.type).then(function (t) {
          out.ok = true; out.blob = t.blob; out.tw = t.tw; out.th = t.th;
          if (!out.w && t.sw) { out.w = t.sw; out.h = t.sh; }
          return out;
        }, function () {
          out.reason = (mime === 'image/heic' || mime === 'image/heif') ? 'heic' : 'bad';
          return out;
        });
      });
    }).catch(function () { out.ok = false; out.reason = out.reason || 'bad'; return out; });
  }

  if (IS_WORKER) {
    root.onmessage = function (e) {
      var msg = e.data || {};
      run(msg).then(function (out) { root.postMessage(out); }, function () { root.postMessage({ id: msg.id, ok: false, reason: 'bad' }); });
    };
  } else {
    var G = root.LEGallery = root.LEGallery || {};
    G._thumbCore = { run: run, sniff: sniff };
  }
})(typeof self !== 'undefined' ? self : this);

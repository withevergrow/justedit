/* JustEdit RAW lens reader: our own code. Reads camera and lens metadata from the bytes of a RAW file and turns the
 * lens-correction data the camera embedded into one uniform radial profile.
 *
 * Pure functions on ArrayBuffers: runs in a Worker, a page or Node (UMD). Never throws on bad input: what could be read
 * is returned, problems go to `warnings`. The buffer is only read.
 *
 * Profile contract (v1): 33 knots at r_i = i/32, r = distance from the centre of the corrected picture divided by its
 * half-diagonal, before the extra zoom `scale` is applied (an output pixel at radius p of the final frame uses r = p / scale).
 *   dist[i]  the corrected pixel at r samples the uncorrected picture at radius r * dist(r) (green)
 *   caR/caB  extra factor for red / blue: red samples at r * dist(r) * caR(r)
 *   vig[i]   gain multiplied onto linear light for the corrected pixel at r (already moved from sensor radius to
 *            corrected radius through dist)
 *   scale    zoom >= 1 so that no pixel of the corrected frame samples outside the source frame
 * Linear interpolation between knots. A component the file does not carry (or that is neutral) is null.
 *
 * What each interpretation rests on (formats are undocumented by the makers; the meaning of the numbers is the published
 * reverse engineering below; no code was copied, darktable is GPL and was read only to learn what the numbers mean):
 *  - Containers and tag ids: TIFF 6.0, EXIF 2.32, ExifTool tag-name pages (Sony, FujiFilm, PanasonicRaw, Olympus, Canon,
 *    Nikon), ISO 14496-12 boxes for CR3 (CMT1/CMT2/CMT3 inside moov/uuid 85c0b687-820f-11e0-8111-f4ce462b6a48).
 *  - Sony (SubIFD tags 0x7037 distortion, 0x7035 chromatic aberration, 0x7032 vignetting; int16, first value = count):
 *    darktable src/common/exif.cc and src/iop/lens.cc (embedded metadata, algorithm v2). Knots at (i + 0.5) / (n - 1) of
 *    the half-diagonal; distortion factor 1 + v / 2^14 and CA factor 1 + v / 2^21, both corrected radius -> source radius;
 *    vignetting gain 2^(2^(v / 2^13 - 1) - 0.5) on the sensor radius.
 *  - Fujifilm (FujiIFD in the RAF's TIFF block: 0xf00b GeometricDistortionParams, 0xf00f ChromaticAberrationParams,
 *    0xf010 VignettingParams; rationals): same darktable sources. Layout: one header value, then the knot radii (9 on
 *    X-Trans IV/V, 11 on I-III; CA on I-III leaves out the first), then the values. Distortion in percent on the SOURCE
 *    radius (r_out = r_src / (1 + d / 100)), CA as a fraction, vignetting as percent of light remaining. Crop modes 2 and 4
 *    (maker note 0x104d) scale the knots by 1.25.
 *  - DNG: Adobe DNG specification 1.6/1.7, chapter 7: OpcodeList2/3, big-endian. WarpRectilinear (id 1) maps destination
 *    to source with kr0 + kr1 r^2 + kr2 r^4 + kr3 r^6, r normalised by the largest distance from the optical centre to a
 *    corner; FixVignetteRadial (id 3) gain 1 + k0 r^2 + ... + k4 r^10, same normalisation. WarpRectilinear2 (id 14) is read
 *    from the DNG 1.6 text (15 radial terms r^0..r^14, optional reciprocal); it had no sample to test against.
 *  - Panasonic (RW2 IFD0 0x0119 DistortionInfo, 16 int16): trou/panasonic-rw2 notes.txt (Rigo) and ExifTool PanasonicRaw.
 *    Ru = Rd + s (a Rd^3 + b Rd^5 + c Rd^7), s = 1 / (1 + w5 / 32768), a = w8 / 32768, b = w4 / 32768, c = w11 / 32768,
 *    word 7 low nibble 1 = apply. Word 12 equals the half-diagonal of the sensor area in pixels in our samples (2500 on a
 *    4000x3000 body, 6480 on a 10368x7776 frame), which confirms the half-diagonal normalisation.
 *  - Olympus / OM System (maker note ImageProcessing IFD 0x2040: 0x150a distortion k2 k4 k6 scale, 0x150c CA r0 r2 r4 b0 b2
 *    b4): darktable lens.cc. r_src = r s (1 + k2 (r s)^2 + k4 (r s)^4 + k6 (r s)^6), corner = 1; CA adds r0 + r2 Rd^2 + r4 Rd^4
 *    on the source radius. Vignetting is not documented for these files: left null.
 *  - Lensfun models (evalLensfun): lensfun manual, "distortion / TCA / vignetting models": ptlens, poly3 and poly5 use the
 *    Hugin convention (r = 1 at half the SHORT side of the calibration sensor); pa vignetting uses r = 1 at its corner.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.LERawLens = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KNOTS = 33;
  var MAX_ENTRIES = 1024, MAX_DEPTH = 4, MAX_CHAIN = 8, MAX_SUBIFDS = 8, MAX_STR = 160, MAX_VALS = 64, MAX_BOXES = 256, MAX_OPCODES = 64;
  var TSIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4, 0, 0, 8, 8, 8];

  /* ================================================================== safe byte reader */
  function Reader(input) {
    var dv = null;
    try {
      if (input && typeof input.byteLength === 'number') {
        if (input.buffer && typeof input.byteOffset === 'number') dv = new DataView(input.buffer, input.byteOffset, input.byteLength);
        else dv = new DataView(input);
      }
    } catch (e) { dv = null; }
    this.dv = dv || new DataView(new ArrayBuffer(0));
    this.n = this.dv.byteLength;
  }
  Reader.prototype = {
    ok: function (o, k) { return o >= 0 && k >= 0 && o + k <= this.n && o === Math.floor(o); },
    u8: function (o) { return this.ok(o, 1) ? this.dv.getUint8(o) : 0; },
    u16: function (o, le) { return this.ok(o, 2) ? this.dv.getUint16(o, !!le) : 0; },
    i16: function (o, le) { return this.ok(o, 2) ? this.dv.getInt16(o, !!le) : 0; },
    u32: function (o, le) { return this.ok(o, 4) ? this.dv.getUint32(o, !!le) : 0; },
    i32: function (o, le) { return this.ok(o, 4) ? this.dv.getInt32(o, !!le) : 0; },
    f32: function (o, le) { return this.ok(o, 4) ? this.dv.getFloat32(o, !!le) : 0; },
    f64: function (o, le) { return this.ok(o, 8) ? this.dv.getFloat64(o, !!le) : 0; },
    ascii: function (o, len) {
      var s = '', end = Math.min(this.n, o + Math.min(len, MAX_STR)), c;
      for (var p = Math.max(0, o); p < end; p++) { c = this.dv.getUint8(p); if (c === 0) break; if (c >= 32 && c < 127) s += String.fromCharCode(c); }
      return s.replace(/\s+/g, ' ').replace(/^ | $/g, '');
    }
  };

  /* ================================================================== TIFF directories */
  function readIFD(r, base, off, le) {
    var p = base + off;
    if (!(off > 0) || !r.ok(p, 2)) return null;
    var n = r.u16(p, le);
    if (n === 0 || n > MAX_ENTRIES) return null;
    if (!r.ok(p + 2, n * 12)) n = Math.floor((r.n - p - 2) / 12);
    if (n <= 0) return null;
    var tags = {};
    for (var i = 0; i < n; i++) {
      var e = p + 2 + i * 12, tag = r.u16(e, le), type = r.u16(e + 2, le), count = r.u32(e + 4, le), sz = TSIZE[type] || 0;
      if (!sz || count === 0 || count > 0x4000000) continue;
      var bytes = sz * count, pos = bytes <= 4 ? e + 8 : base + r.u32(e + 8, le);
      if (!r.ok(pos, bytes) || tags[tag]) continue;
      tags[tag] = { type: type, count: count, pos: pos, le: le };
    }
    return { tags: tags, next: r.ok(p + 2 + n * 12, 4) ? r.u32(p + 2 + n * 12, le) : 0 };
  }
  function nums(r, e, max) {
    var out = [];
    if (!e || e.type === 2) return out;
    var n = Math.min(e.count, max || MAX_VALS), sz = TSIZE[e.type], le = e.le, o, d, v;
    for (var i = 0; i < n; i++) {
      o = e.pos + i * sz;
      switch (e.type) {
        case 1: case 7: v = r.u8(o); break;
        case 6: v = r.u8(o); if (v > 127) v -= 256; break;
        case 3: v = r.u16(o, le); break;
        case 8: v = r.i16(o, le); break;
        case 4: case 13: v = r.u32(o, le); break;
        case 9: v = r.i32(o, le); break;
        case 5: d = r.u32(o + 4, le); v = d ? r.u32(o, le) / d : 0; break;
        case 10: d = r.i32(o + 4, le); v = d ? r.i32(o, le) / d : 0; break;
        case 11: v = r.f32(o, le); break;
        case 12: v = r.f64(o, le); break;
        default: v = 0;
      }
      out.push(isFinite(v) ? v : 0);
    }
    return out;
  }
  function num(r, e) { var a = nums(r, e, 1); return a.length ? a[0] : null; }
  function str(r, e) { return e && TSIZE[e.type] === 1 ? r.ascii(e.pos, e.count) : ''; }
  function setOnce(o, k, v) { if (o[k] == null && v != null && v !== '' && !(typeof v === 'number' && !isFinite(v))) o[k] = v; }
  function tiffOrder(r, base) {
    var a = r.u8(base), b = r.u8(base + 1);
    if (a === 0x49 && b === 0x49) return true;
    if (a === 0x4D && b === 0x4D) return false;
    return null;
  }

  /* ---- EXIF fields, wherever they sit (the Exif IFD, IFD0 of TIFF/EP style files, CMT2 of a CR3) */
  function takeExif(r, t, o, base, le, depth) {
    setOnce(o, 'exposureTime', pos1(num(r, t[0x829A])));
    setOnce(o, 'fNumber', pos1(num(r, t[0x829D])));
    var iso = num(r, t[0x8827]);
    if (iso === 65535 || !iso) iso = num(r, t[0x8832]) || num(r, t[0x8833]) || iso;
    if (iso && iso !== 65535) setOnce(o, 'iso', iso);
    setOnce(o, 'focalLength', pos1(num(r, t[0x920A])));
    setOnce(o, 'focal35', pos1(num(r, t[0xA405])));
    if (!o.lensSpec && t[0xA432]) { var ls = nums(r, t[0xA432], 4); if (ls.length === 4) o.lensSpec = ls; }
    setOnce(o, 'lensMake', str(r, t[0xA433]));
    setOnce(o, 'lensModel', str(r, t[0xA434]));
    if (!o.fp && t[0xA20E] && t[0xA20F]) {
      o.fp = { x: num(r, t[0xA20E]), y: num(r, t[0xA20F]), unit: num(r, t[0xA210]) || 2, w: num(r, t[0xA002]), h: num(r, t[0xA003]) };
    }
    if (!o.exifDims && t[0xA002] && t[0xA003]) o.exifDims = { w: num(r, t[0xA002]), h: num(r, t[0xA003]) };
    if (t[0x927C] && !o.mnDone) { o.mnDone = true; makerNote(r, t[0x927C].pos, t[0x927C].count, base, le, o, depth + 1); }
  }
  function pos1(v) { return v != null && v > 0 && isFinite(v) ? v : null; }

  /* ---- an image IFD (IFD0, a SubIFD, a chained IFD). `role`: 'main' reads everything, 'preview' (the EXIF of an
     embedded JPEG) skips picture sizes and correction data. */
  function imageIFD(r, base, off, le, o, role, depth) {
    var ifd = readIFD(r, base, off, le);
    if (!ifd) return 0;
    var t = ifd.tags, i, a;
    setOnce(o, 'rawMake', str(r, t[0x10F]));
    setOnce(o, 'rawModel', str(r, t[0x110]));
    a = num(r, t[0x112]); if (a >= 1 && a <= 8) setOnce(o, 'orientation', a);
    if (role === 'main') {
      var w = num(r, t[0x100]), h = num(r, t[0x101]), sub = t[0xFE] ? num(r, t[0xFE]) : 0;
      if (w > 0 && h > 0 && o.dims.length < 32) o.dims.push({ w: w, h: h, primary: (sub & 1) === 0 });
      if (t[0xC612]) o.isDNG = true;
      if (t[0xC620] && !o.cropSize) { a = nums(r, t[0xC620], 2); if (a.length === 2 && a[0] > 0 && a[1] > 0) o.cropSize = { w: a[0], h: a[1] }; }
      if (t[0xC630] && !o.dngLensInfo) { a = nums(r, t[0xC630], 4); if (a.length === 4) o.dngLensInfo = a; }
      if (t[0x7037] && !o.sonyDist) o.sonyDist = nums(r, t[0x7037], 33);
      if (t[0x7035] && !o.sonyCA) o.sonyCA = nums(r, t[0x7035], 33);
      if (t[0x7032] && !o.sonyVig) o.sonyVig = nums(r, t[0x7032], 33);
      var prim = (sub & 1) === 0;
      if (t[0xC741] && (!o.op2 || (prim && !o.op2.primary))) o.op2 = { pos: t[0xC741].pos, len: t[0xC741].count, primary: prim };
      if (t[0xC74E] && (!o.op3 || (prim && !o.op3.primary))) o.op3 = { pos: t[0xC74E].pos, len: t[0xC74E].count, primary: prim };
      if (o.rw2 && depth === 0) {
        var top = num(r, t[4]), left = num(r, t[5]), bottom = num(r, t[6]), right = num(r, t[7]);
        if (right > left && bottom > top) o.cropSize = { w: right - left, h: bottom - top };
        if (t[0x17]) setOnce(o, 'iso', pos1(num(r, t[0x17])));
        if (t[0x119] && t[0x119].count === 32) { o.panaDist = []; for (i = 0; i < 16; i++) o.panaDist.push(r.i16(t[0x119].pos + i * 2, true)); o.panaPos = t[0x119].pos; }
        if (t[0x2E]) o.jpgFromRaw = { pos: t[0x2E].pos, len: t[0x2E].count };
      }
    }
    takeExif(r, t, o, base, le, depth);
    if (t[0x8769] && depth < MAX_DEPTH) {
      var ex = readIFD(r, base, num(r, t[0x8769]), le);
      if (ex) takeExif(r, ex.tags, o, base, le, depth);
    }
    if (t[0x14A] && depth < MAX_DEPTH && role === 'main') {
      a = nums(r, t[0x14A], MAX_SUBIFDS);
      for (i = 0; i < a.length; i++) imageIFD(r, base, a[i], le, o, role, depth + 1);
    }
    return ifd.next;
  }
  function walkTiff(r, base, o, role) {
    var le = tiffOrder(r, base);
    if (le === null) { o.warnings.push('TIFF header not found'); return false; }
    var off = r.u32(base + 4, le), seen = {};
    for (var k = 0; k < MAX_CHAIN && off && !seen[off]; k++) { seen[off] = 1; off = imageIFD(r, base, off, le, o, role, 0); if (role !== 'main') break; }
    return true;
  }

  /* ================================================================== maker notes (lens names, Olympus data, Fuji crop mode) */
  function makerNote(r, pos, len, base, le, o, depth) {
    if (depth > MAX_DEPTH || !r.ok(pos, 12)) return;
    var sig = r.ascii(pos, 10), ifd, t, b, le2, a;
    if (sig === 'Nikon') {
      if (r.u8(pos + 6) === 2 && tiffOrder(r, pos + 10) !== null) { b = pos + 10; le2 = tiffOrder(r, b); ifd = readIFD(r, b, r.u32(b + 4, le2), le2); }
      else ifd = null;                                    // type 1 notes (old Coolpix) carry no lens tag
      if (ifd && ifd.tags[0x84]) { a = nums(r, ifd.tags[0x84], 4); if (a.length === 4) o.mnLensSpec = a; }
    } else if (sig === 'OM SYSTEM' || sig === 'OLYMPUS' || sig === 'OLYMP') {
      var io = sig === 'OM SYSTEM' ? 16 : sig === 'OLYMPUS' ? 12 : 8;
      b = sig === 'OLYMP' ? base : pos;
      le2 = sig === 'OM SYSTEM' ? tiffOrder(r, pos + 12) : sig === 'OLYMPUS' ? tiffOrder(r, pos + 8) : le;
      if (le2 === null) le2 = le;
      ifd = readIFD(r, b, pos + io - b, le2);
      if (!ifd) return;
      var sub = function (e) {
        if (!e) return null;
        var so = (e.type === 13 || (e.type === 4 && e.count === 1)) ? r.u32(e.pos, le2) : e.pos - b;
        return readIFD(r, b, so, le2);
      };
      var eq = sub(ifd.tags[0x2010]), ip = sub(ifd.tags[0x2040]);
      if (eq) { setOnce(o, 'mnLensModel', str(r, eq.tags[0x203])); setOnce(o, 'sensorDiag', pos1(num(r, eq.tags[0x103]))); }
      if (ip) {
        t = ip.tags;
        if (t[0x150A] && t[0x150A].count === 4) o.olyDist = nums(r, t[0x150A], 4);
        if (t[0x150C] && t[0x150C].count === 6) o.olyCA = nums(r, t[0x150C], 6);
      }
    } else if (sig === 'Panasonic') {
      ifd = readIFD(r, base, pos + 12 - base, le);
      if (ifd) setOnce(o, 'mnLensModel', str(r, ifd.tags[0x51]));
    } else if (sig === 'FUJIFILM') {
      ifd = readIFD(r, pos, r.u32(pos + 8, true), true);
      if (!ifd) return;
      t = ifd.tags;
      if (t[0x104D]) o.fujiCropMode = num(r, t[0x104D]);
      if (t[0x1404] && t[0x1405]) o.mnLensSpec = [num(r, t[0x1404]), num(r, t[0x1405]), num(r, t[0x1406]) || 0, num(r, t[0x1407]) || 0];
    } else if (/^canon/i.test(o.rawMake || '')) {
      canonNote(r, base, pos - base, le, o);
    } else if (/^nikon/i.test(o.rawMake || '')) {         // header-less notes of the first DSLRs
      ifd = readIFD(r, base, pos - base, le);
      if (ifd && ifd.tags[0x84]) { a = nums(r, ifd.tags[0x84], 4); if (a.length === 4) o.mnLensSpec = a; }
    }
  }
  function canonNote(r, base, off, le, o) {
    var ifd = readIFD(r, base, off, le);
    if (ifd) setOnce(o, 'mnLensModel', str(r, ifd.tags[0x95]));
  }

  /* ================================================================== containers */
  function jpegExif(r, pos, len) {                         // -> offset of the TIFF header inside APP1, or -1
    if (!r.ok(pos, 4) || r.u16(pos, false) !== 0xFFD8) return -1;
    var p = pos + 2, end = Math.min(r.n, pos + len);
    for (var g = 0; g < 64 && p + 4 <= end; g++) {
      if (r.u8(p) !== 0xFF) return -1;
      var m = r.u8(p + 1), L = r.u16(p + 2, false);
      if (m === 0xDA || m === 0xD9 || L < 2) return -1;
      if (m === 0xE1 && L >= 14 && r.u32(p + 4, false) === 0x45786966 && r.u16(p + 8, false) === 0) return p + 10;
      p += 2 + L;
    }
    return -1;
  }
  function eachBox(r, start, end, cb) {
    var p = start;
    for (var g = 0; g < MAX_BOXES && p + 8 <= end; g++) {
      var size = r.u32(p, false), type = r.u32(p + 4, false), head = 8;
      if (size === 1) { if (r.u32(p + 8, false) !== 0) return; size = r.u32(p + 12, false); head = 16; }
      else if (size === 0) size = end - p;
      if (size < head || p + size > end) return;
      if (cb(type, p + head, p + size) === false) return;
      p += size;
    }
  }
  function readCR3(r, o) {
    var UUID = [0x85c0b687, 0x820f11e0, 0x8111f4ce, 0x462b6a48], found = false;
    eachBox(r, 0, r.n, function (type, s, e) {
      if (type !== 0x6D6F6F76) return;                    // moov
      eachBox(r, s, e, function (t2, s2, e2) {
        if (t2 !== 0x75756964 || e2 - s2 < 16) return;    // uuid
        for (var i = 0; i < 4; i++) if (r.u32(s2 + i * 4, false) !== UUID[i]) return;
        eachBox(r, s2 + 16, e2, function (t3, s3) {
          var le = tiffOrder(r, s3), ifd;
          if (le === null) return;
          if (t3 === 0x434D5431) { found = true; walkTiff(r, s3, o, 'main'); }                       // CMT1: IFD0
          else if (t3 === 0x434D5432) { ifd = readIFD(r, s3, r.u32(s3 + 4, le), le); if (ifd) takeExif(r, ifd.tags, o, s3, le, 0); }   // CMT2: Exif
          else if (t3 === 0x434D5433) canonNote(r, s3, r.u32(s3 + 4, le), le, o);                    // CMT3: Canon maker note
        });
        return false;
      });
      return false;
    });
    if (!found) o.warnings.push('CR3: metadata boxes not found');
  }
  function readRAF(r, o) {
    var jpos = r.u32(84, false), jlen = r.u32(88, false), dpos = r.u32(92, false), dlen = r.u32(96, false), tpos = r.u32(100, false);
    var tb = jpegExif(r, jpos, jlen), i, a;
    if (tb >= 0) walkTiff(r, tb, o, 'preview'); else o.warnings.push('RAF: embedded JPEG has no EXIF');
    if (!o.rawModel) setOnce(o, 'rawModel', r.ascii(28, 32));
    if (!o.rawMake) o.rawMake = 'FUJIFILM';
    if (r.ok(dpos, 4) && dlen > 4) {                       // RAF directory: big-endian records (tag, size, data)
      var n = Math.min(r.u32(dpos, false), 256), p = dpos + 4, end = Math.min(r.n, dpos + dlen);
      for (i = 0; i < n && p + 4 <= end; i++) {
        var tag = r.u16(p, false), sz = r.u16(p + 2, false);
        if (tag === 0x111 && sz >= 4) { var hh = r.u16(p + 4, false), ww = r.u16(p + 6, false); if (ww > 0 && hh > 0) o.cropSize = { w: ww, h: hh }; }
        p += 4 + sz;
      }
    }
    var le = tiffOrder(r, tpos);
    if (le === null) { o.warnings.push('RAF: no TIFF block with lens data (older body)'); return; }
    var ifd = readIFD(r, tpos, r.u32(tpos + 4, le), le), f = ifd && ifd.tags[0xF000] ? readIFD(r, tpos, num(r, ifd.tags[0xF000]), le) : null;
    if (!f) { o.warnings.push('RAF: FujiIFD not found'); return; }
    if (f.tags[0xF00B]) o.fujiDist = nums(r, f.tags[0xF00B], 40);
    if (f.tags[0xF00F]) o.fujiCA = nums(r, f.tags[0xF00F], 40);
    if (f.tags[0xF010]) o.fujiVig = nums(r, f.tags[0xF010], 40);
    if (!o.cropSize) { a = [num(r, f.tags[0xF001]), num(r, f.tags[0xF002])]; if (a[0] > 0 && a[1] > 0) o.cropSize = { w: a[0], h: a[1] }; }
  }

  /* ================================================================== profile maths */
  function lerpKnots(xs, ys, x) {
    var n = xs.length;
    if (!n) return 0;
    if (!(x > xs[0])) return ys[0];
    for (var i = 1; i < n; i++) if (x <= xs[i]) { var d = xs[i] - xs[i - 1]; return d > 0 ? ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / d : ys[i]; }
    return ys[n - 1];
  }
  function solveUp(fn, target, lo, hi) {                   // fn increasing on [lo, hi]
    for (var i = 0; i < 48; i++) { var m = 0.5 * (lo + hi); if (fn(m) < target) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }
  function frameScale(g, aspect) {
    /* g: 33 knots of the largest source/output radius ratio over the three colours. Smallest zoom s >= 1 such that every
       point on the rays to the frame border lands inside the source frame. */
    var A = aspect >= 1 ? aspect : 1 / aspect, d = Math.sqrt(1 + A * A), hw = A / d, hh = 1 / d, pts = [], i;
    for (i = 0; i <= 24; i++) { pts.push(Math.sqrt(hw * hw * i * i / 576 + hh * hh)); pts.push(Math.sqrt(hw * hw + hh * hh * i * i / 576)); }
    var at = function (rr) { var x = Math.min(1, Math.max(0, rr)) * (KNOTS - 1), j = Math.min(KNOTS - 2, Math.floor(x)); return g[j] + (g[j + 1] - g[j]) * (x - j); };
    var worst = function (s) {
      var m = 0;
      for (var a = 0; a < pts.length; a++) for (var b = 8; b <= 16; b++) { var t = b / 16, v = t * at(t * pts[a] / s) / s; if (v > m) m = v; }
      return m;
    };
    if (worst(1) <= 1.00001) return 1;
    var lo = 1, hi = 4;
    for (i = 0; i < 40; i++) { var mid = 0.5 * (lo + hi); if (worst(mid) > 1) lo = mid; else hi = mid; }
    return Math.ceil(hi * 1e4) / 1e4;
  }
  function round6(v) { return Math.round(v * 1e6) / 1e6; }

  /* model: { source, aspect, dist(r), caR(r), caB(r), vig(radius), vigAt: 'source' (default) | 'output' }.
     Every function takes a radius in half-diagonals and returns a factor; missing ones stay null. dist / caR / caB take the
     corrected radius; vig takes the sensor radius unless vigAt is 'output'. */
  function profileFromModel(model, warnings) {
    warnings = warnings || [];
    if (!model || typeof model !== 'object') return null;
    var dist = null, caR = null, caB = null, vig = null, i, r, v;
    var sample = function (fn, lo, hi, name, mapR) {
      if (typeof fn !== 'function') return null;
      var out = [], flat = true, clamped = false;
      for (i = 0; i < KNOTS; i++) {
        r = i / (KNOTS - 1);
        try { v = +fn(mapR ? mapR(r, i) : r); } catch (e) { v = NaN; }
        if (!isFinite(v)) { warnings.push(name + ': values are not finite, left out'); return null; }
        if (v < lo) { v = lo; clamped = true; } else if (v > hi) { v = hi; clamped = true; }
        v = round6(v);
        if (Math.abs(v - 1) > 2e-5) flat = false;
        out.push(v);
      }
      if (clamped) warnings.push(name + ': values outside the plausible range were clamped');
      return flat ? null : out;
    };
    dist = sample(model.dist, 0.5, 2, 'distortion');
    caR = sample(model.caR, 0.98, 1.02, 'chromatic aberration (red)');
    caB = sample(model.caB, 0.98, 1.02, 'chromatic aberration (blue)');
    vig = sample(model.vig, 0.25, 16, 'vignetting', model.vigAt === 'output' ? null : function (rr, k) { return rr * (dist ? dist[k] : 1); });
    if (!dist && !caR && !caB && !vig) return null;
    var g = [];
    for (i = 0; i < KNOTS; i++) g.push((dist ? dist[i] : 1) * Math.max(1, caR ? caR[i] : 1, caB ? caB[i] : 1));
    var aspect = model.aspect > 0 && isFinite(model.aspect) ? model.aspect : 1.5;
    return { v: 1, source: String(model.source || 'lensfun'), n: KNOTS, dist: dist, caR: caR, caB: caB, vig: vig, scale: (dist || caR || caB) ? frameScale(g, aspect) : 1 };
  }

  /* ---- Sony */
  function sonyModel(o) {
    var m = { source: 'sony' }, d = o.sonyDist, c = o.sonyCA, v = o.sonyVig, n, i, xs, ys, yb;
    var knots = function (k) { var a = []; for (var j = 0; j < k; j++) a.push((j + 0.5) / (k - 1)); return a; };
    if (d && d[0] >= 2 && d[0] <= 16 && d.length > d[0]) {
      n = d[0]; xs = knots(n); ys = [];
      for (i = 0; i < n; i++) ys.push(1 + d[i + 1] / 16384);
      m.dist = (function (x, y) { return function (r) { return lerpKnots(x, y, r); }; })(xs, ys);
    }
    if (c && c[0] >= 4 && c[0] <= 32 && c[0] % 2 === 0 && c.length > c[0]) {
      n = c[0] / 2; xs = knots(n); ys = []; yb = [];
      for (i = 0; i < n; i++) { ys.push(1 + c[i + 1] / 2097152); yb.push(1 + c[n + i + 1] / 2097152); }
      m.caR = (function (x, y) { return function (r) { return lerpKnots(x, y, r); }; })(xs, ys);
      m.caB = (function (x, y) { return function (r) { return lerpKnots(x, y, r); }; })(xs, yb);
    }
    if (v && v[0] >= 2 && v[0] <= 16 && v.length > v[0]) {
      n = v[0]; xs = knots(n); ys = [];
      for (i = 0; i < n; i++) ys.push(Math.pow(2, Math.pow(2, v[i + 1] / 8192 - 1) - 0.5));
      m.vig = (function (x, y) { return function (r) { return lerpKnots(x, y, r); }; })(xs, ys);
    }
    return (m.dist || m.caR || m.vig) ? m : null;
  }

  /* ---- Fujifilm */
  function fujiTable(a, nk, firstKnot, valueAt, cropf, zero) {
    /* -> { x: knots, y: values } or null. `firstKnot` index of the first stored knot, `valueAt` of the first value. */
    var x = [], y = [], i;
    for (i = 0; i < nk; i++) { x.push(a[firstKnot + i] * cropf); y.push(a[valueAt + i]); }
    for (i = 0; i < nk; i++) if (!(x[i] >= 0) || !isFinite(y[i]) || (i && !(x[i] > x[i - 1]))) return null;
    if (x[0] > 0) { x.unshift(0); y.unshift(zero); }
    return { x: x, y: y };
  }
  function fujiModel(o, warnings) {
    var m = { source: 'fujifilm' }, D = o.fujiDist, C = o.fujiCA, V = o.fujiVig, td = null, tr = null, tb = null, tv = null;
    var cropf = (o.fujiCropMode === 2 || o.fujiCropMode === 4) ? 1.25 : 1;
    if (D && D.length === 19) td = fujiTable(D, 9, 1, 10, cropf, 0);
    else if (D && D.length === 23) td = fujiTable(D, 11, 1, 12, cropf, 0);
    else if (D) warnings.push('Fujifilm: distortion table of ' + D.length + ' values is not a known layout');
    if (C && C.length === 29) { tr = fujiTable(C, 9, 1, 10, cropf, 0); tb = fujiTable(C, 9, 1, 19, cropf, 0); }
    else if (C && C.length === 31) { tr = fujiTable(C, 10, 1, 11, cropf, 0); tb = fujiTable(C, 10, 1, 21, cropf, 0); }
    else if (C) warnings.push('Fujifilm: chromatic aberration table of ' + C.length + ' values is not a known layout');
    if (V && V.length === 19) tv = fujiTable(V, 9, 1, 10, cropf, 100);
    else if (V && V.length === 23) tv = fujiTable(V, 11, 1, 12, cropf, 100);
    else if (V) warnings.push('Fujifilm: vignetting table of ' + V.length + ' values is not a known layout');
    var mul = function (rin) { return td ? Math.max(0.2, 1 + lerpKnots(td.x, td.y, rin) / 100) : 1; };
    var out = function (rin) { return rin / mul(rin); };
    var rinOf = function (r) { return td ? solveUp(out, r, 0, 3) : r; };   // sensor radius that ends up at corrected radius r
    if (td) m.dist = function (r) { return r > 0 ? rinOf(r) / r : mul(0); };
    if (tr && tb) {
      m.caR = function (r) { return 1 + lerpKnots(tr.x, tr.y, rinOf(r)); };
      m.caB = function (r) { return 1 + lerpKnots(tb.x, tb.y, rinOf(r)); };
    }
    if (tv) m.vig = function (rs) { var p = lerpKnots(tv.x, tv.y, rs); return p > 1 ? 100 / p : 1; };
    return (m.dist || m.caR || m.vig) ? m : null;
  }

  /* ---- DNG opcodes */
  function eachOpcode(r, list, cb) {
    if (!list || list.len < 4) return;
    var n = Math.min(r.u32(list.pos, false), MAX_OPCODES), p = list.pos + 4, end = list.pos + list.len;
    for (var i = 0; i < n && p + 16 <= end; i++) {
      var id = r.u32(p, false), size = r.u32(p + 12, false);
      if (p + 16 + size > end || !r.ok(p + 16, size)) return;
      cb(id, p + 16, size);
      p += 16 + size;
    }
  }
  function dngModel(r, o, aspect, warnings) {
    var warp = null, vigs = [], k, i, inList3 = false;
    var visit = function (id, p, size) {
      var planes, pl, c, q;
      if (id === 1 && !warp) {
        planes = r.u32(p, false);
        if (planes < 1 || planes > 4 || size < 4 + planes * 48 + 16) { warnings.push('DNG: WarpRectilinear has an unexpected size'); return; }
        warp = { planes: [], tan: false, recip: false };
        for (pl = 0; pl < planes; pl++) {
          c = []; q = p + 4 + pl * 48;
          for (k = 0; k < 4; k++) { c[k * 2] = r.f64(q + k * 8, false); if (k < 3) c[k * 2 + 1] = 0; }
          if (r.f64(q + 32, false) !== 0 || r.f64(q + 40, false) !== 0) warp.tan = true;
          warp.planes.push(c);
        }
        warp.cx = r.f64(p + 4 + planes * 48, false); warp.cy = r.f64(p + 12 + planes * 48, false);
      } else if (id === 14 && !warp) {
        planes = r.u32(p, false);
        if (planes < 1 || planes > 4 || size !== 4 + planes * 152 + 20) { warnings.push('DNG: WarpRectilinear2 has an unexpected size, skipped'); return; }
        warp = { planes: [], tan: false, recip: false };
        for (pl = 0; pl < planes; pl++) {
          c = []; q = p + 4 + pl * 152;
          for (k = 0; k < 15; k++) c.push(r.f64(q + k * 8, false));
          if (r.f64(q + 120, false) !== 0 || r.f64(q + 128, false) !== 0) warp.tan = true;
          warp.planes.push(c);
        }
        warp.cx = r.f64(p + 4 + planes * 152, false); warp.cy = r.f64(p + 12 + planes * 152, false);
        warp.recip = r.u32(p + 20 + planes * 152, false) > 0;
      } else if (id === 3 && size >= 56 && !inList3) {
        /* raw-core.js applies OpcodeList2 gains (GainMap and FixVignetteRadial) while decoding: taking it again here
           would correct the vignetting twice. */
        if (o.applied.indexOf('vignette-list2') < 0) o.applied.push('vignette-list2');
      } else if (id === 3 && size >= 56 && vigs.length < 4) {
        c = []; for (k = 0; k < 5; k++) c.push(r.f64(p + k * 8, false));
        vigs.push({ k: c, cx: r.f64(p + 40, false), cy: r.f64(p + 48, false), afterWarp: !!warp });
      }
    };
    eachOpcode(r, o.op2, visit); inList3 = true; eachOpcode(r, o.op3, visit);
    if (!warp && !vigs.length) return null;
    var A = aspect >= 1 ? aspect : 1 / aspect, W = A, H = 1, hd = 0.5 * Math.sqrt(W * W + H * H), off = false;
    var norm = function (cx, cy) {                         // half-diagonal / (largest centre-to-corner distance)
      if (!isFinite(cx) || !isFinite(cy) || cx < 0 || cx > 1 || cy < 0 || cy > 1) { cx = 0.5; cy = 0.5; }
      if (Math.abs(cx - 0.5) > 0.002 || Math.abs(cy - 0.5) > 0.002) off = true;
      var mx = Math.max(cx, 1 - cx) * W, my = Math.max(cy, 1 - cy) * H;
      return hd / Math.sqrt(mx * mx + my * my);
    };
    var m = { source: 'dng' };
    if (warp) {
      var wn = norm(warp.cx, warp.cy);
      var ev = function (c) { return function (rr) { var x = rr * wn, s = 0; for (var j = c.length - 1; j >= 0; j--) s = s * x + c[j]; return warp.recip ? (s !== 0 ? 1 / s : NaN) : s; }; };
      var np = warp.planes.length, gi = np >= 3 ? 1 : 0, fg = ev(warp.planes[gi]);
      m.dist = fg;
      if (np >= 3) {
        var fr = ev(warp.planes[0]), fb = ev(warp.planes[2]);
        m.caR = function (rr) { return fr(rr) / fg(rr); };
        m.caB = function (rr) { return fb(rr) / fg(rr); };
      }
      if (warp.tan) warnings.push('DNG: tangential warp terms are ignored');
    }
    if (vigs.length) {
      for (i = 0; i < vigs.length; i++) vigs[i].n = norm(vigs[i].cx, vigs[i].cy);
      var gain = function (v, rr) { var x = rr * v.n, x2 = x * x, s = 0; for (var j = 4; j >= 0; j--) s = (s + v.k[j]) * x2; return 1 + s; };
      /* profileFromModel hands us the sensor radius r * dist(r); an opcode listed after the warp works on the corrected
         radius instead, so undo the mapping for those. */
      var allAfter = vigs.every(function (v) { return v.afterWarp; }), allBefore = vigs.every(function (v) { return !v.afterWarp; });
      if (allAfter) { m.vigAt = 'output'; m.vig = function (rr) { var s = 1; for (var j = 0; j < vigs.length; j++) s *= gain(vigs[j], rr); return s; }; }
      else {
        if (!allBefore) warnings.push('DNG: vignetting opcodes on both sides of the warp are treated as before it');
        m.vig = function (rs) { var s = 1; for (var j = 0; j < vigs.length; j++) s *= gain(vigs[j], rs); return s; };
      }
    }
    if (off) warnings.push('DNG: optical centre is not the picture centre; approximated with a centred profile');
    return m;
  }

  /* ---- Panasonic */
  function panaChecksum(r, pos, len, step) {
    var c = 0;
    for (var i = 0; i < len; i++) c = (73 * c + r.u8(pos + i * step)) % 0xFFEF;
    return c;
  }
  function panaModel(r, o, warnings) {
    var w = o.panaDist;
    if (!w || w.length !== 16) return null;
    if (o.panaPos != null && (panaChecksum(r, o.panaPos + 4, 12, 1) !== (w[1] & 0xFFFF) || panaChecksum(r, o.panaPos + 16, 12, 1) !== (w[14] & 0xFFFF))) {
      warnings.push('Panasonic: distortion data fails its checksum, ignored'); return null;
    }
    if ((w[7] & 0x0F) !== 1) { warnings.push('Panasonic: the camera marked the distortion data as not to be applied'); return null; }
    var den = 1 + w[5] / 32768;
    if (!(den > 0.25)) return null;
    var s = 1 / den, a = s * w[8] / 32768, b = s * w[4] / 32768, c = s * w[11] / 32768;
    var ru = function (rd) { var q = rd * rd; return rd * (1 + q * (a + q * (b + q * c))); };
    return { source: 'panasonic', dist: function (rr) { return rr > 0 ? solveUp(ru, rr, 0, 2) / rr : 1; } };
  }

  /* ---- Olympus / OM System */
  function olyModel(o) {
    var d = o.olyDist, c = o.olyCA, m = { source: 'olympus' };
    var hasD = d && d.length === 4 && (d[0] !== 0 || d[1] !== 0 || d[2] !== 0) && d[3] > 0.25 && d[3] < 4;
    var hasC = c && c.length === 6 && c.some(function (x) { return x !== 0; });
    if (!hasD && !hasC) return null;
    var dist = function (rr) { if (!hasD) return 1; var q = rr * d[3]; q *= q; return d[3] * (1 + q * (d[0] + q * (d[1] + q * d[2]))); };
    if (hasD) m.dist = dist;
    if (hasC) {
      m.caR = function (rr) { var q = rr * dist(rr); q *= q; return 1 + c[0] + q * (c[1] + q * c[2]); };
      m.caB = function (rr) { var q = rr * dist(rr); q *= q; return 1 + c[3] + q * (c[4] + q * c[5]); };
    }
    return m;
  }

  /* ---- Lensfun coefficient sets -> profile.
     opts.crop / opts.aspect describe the sensor the lens was CALIBRATED on (the lens entry's cropfactor and aspect-ratio,
     default aspect 1.5); opts.imageCrop / opts.imageAspect describe the picture (default: the same). */
  function evalLensfun(lf, opts) {
    lf = lf || {}; opts = opts || {};
    var cA = opts.aspect > 0 ? +opts.aspect : 1.5; if (cA < 1) cA = 1 / cA;
    var cCrop = opts.crop > 0 ? +opts.crop : 1, iCrop = opts.imageCrop > 0 ? +opts.imageCrop : cCrop;
    var iA = opts.imageAspect > 0 ? +opts.imageAspect : cA;
    var kc = cCrop / iCrop, kh = kc * Math.sqrt(1 + cA * cA);   // picture half-diagonal in calibration half-diagonals / half short sides
    var f = function (v) { v = +v; return isFinite(v) ? v : 0; };
    var m = { source: 'lensfun', aspect: iA }, d = lf.distortion, t = lf.tca, v = lf.vignetting, dist = null;
    if (d && d.model === 'ptlens') { var a = f(d.a), b = f(d.b), c = f(d.c); dist = function (x) { return a * x * x * x + b * x * x + c * x + 1 - a - b - c; }; }
    else if (d && d.model === 'poly3') { var k1 = f(d.k1); dist = function (x) { return 1 - k1 + k1 * x * x; }; }
    else if (d && d.model === 'poly5') { var p1 = f(d.k1), p2 = f(d.k2); dist = function (x) { return 1 + p1 * x * x + p2 * x * x * x * x; }; }
    if (dist) m.dist = function (r) { return dist(r * kh); };
    var dAt = function (r) { return dist ? dist(r * kh) : 1; };
    if (t && t.model === 'linear') {
      var kr = t.kr != null ? f(t.kr) : 1, kb = t.kb != null ? f(t.kb) : 1;
      m.caR = function () { return kr; }; m.caB = function () { return kb; };
    } else if (t && t.model === 'poly3') {
      var vr = t.vr != null ? f(t.vr) : 1, vb = t.vb != null ? f(t.vb) : 1, cr = f(t.cr), cb = f(t.cb), br = f(t.br), bb = f(t.bb);
      /* TCA is calibrated on the uncorrected picture, so it is evaluated at the sensor radius */
      m.caR = function (r) { var x = r * dAt(r) * kh; return br * x * x + cr * x + vr; };
      m.caB = function (r) { var x = r * dAt(r) * kh; return bb * x * x + cb * x + vb; };
    }
    if (v && v.model === 'pa') {
      var v1 = f(v.k1), v2 = f(v.k2), v3 = f(v.k3);
      m.vig = function (rs) { var q = rs * kc; q *= q; var fall = 1 + q * (v1 + q * (v2 + q * v3)); return fall > 0.05 ? 1 / fall : 20; };
    }
    return profileFromModel(m);
  }

  /* ================================================================== naming and summary */
  var MAKES = [[/^sony/i, 'Sony'], [/^nikon/i, 'Nikon'], [/^canon/i, 'Canon'], [/^fuji/i, 'Fujifilm'], [/^panasonic/i, 'Panasonic'], [/^om digital/i, 'OM System'],
    [/^olympus/i, 'Olympus'], [/^pentax/i, 'Pentax'], [/^ricoh/i, 'Ricoh'], [/^leica/i, 'Leica'], [/^samsung/i, 'Samsung'], [/^hasselblad/i, 'Hasselblad'],
    [/^apple/i, 'Apple'], [/^google/i, 'Google'], [/^sigma/i, 'Sigma'], [/^(eastman )?kodak/i, 'Kodak'], [/^konica/i, 'Konica Minolta'], [/^minolta/i, 'Minolta'],
    [/^phase one/i, 'Phase One'], [/^dji/i, 'DJI'], [/^huawei/i, 'Huawei'], [/^xiaomi/i, 'Xiaomi'], [/^oneplus/i, 'OnePlus'], [/^gopro/i, 'GoPro'], [/^(seiko )?epson/i, 'Epson']];
  function normMake(raw, model) {
    if (!raw) return null;
    if (/^ricoh/i.test(raw) && /^pentax/i.test(model || '')) return 'Pentax';
    for (var i = 0; i < MAKES.length; i++) if (MAKES[i][0].test(raw)) return MAKES[i][1];
    return raw;
  }
  function normModel(rawMake, make, model) {
    if (!model) return null;
    var first = (rawMake || '').split(' ')[0], cands = [make, first], i, c;
    for (i = 0; i < cands.length; i++) {
      c = cands[i];
      if (c && model.length > c.length + 1 && model.slice(0, c.length + 1).toLowerCase() === c.toLowerCase() + ' ') { model = model.slice(c.length + 1); break; }
    }
    return model;
  }
  function fmtNum(v) { return String(Math.round(v * 10) / 10); }
  function specString(a) {
    if (!a || a.length < 2 || !(a[0] > 0)) return null;
    var lo = a[0], hi = a[1] > lo ? a[1] : lo, s = fmtNum(lo) + (hi > lo * 1.001 ? '-' + fmtNum(hi) : '') + 'mm';
    var a0 = a[2], a1 = a[3];
    if (a0 > 0 && isFinite(a0)) s += ' f/' + fmtNum(a0) + (a1 > a0 * 1.001 && isFinite(a1) ? '-' + fmtNum(a1) : '');
    return s;
  }
  var CROP_CLASSES = [0.64, 0.68, 0.79, 1, 1.27, 1.3, 1.33, 1.5, 1.53, 1.56, 1.6, 1.62, 1.7, 1.74, 2, 2.7];
  function cropFactor(o, make, model, warnings) {
    if (o.focalLength > 0 && o.focal35 > 0) {
      var c = o.focal35 / o.focalLength;
      if (c > 0.3 && c < 20) return Math.round(c * 1000) / 1000;
    }
    var fp = o.fp;
    if (fp && fp.x > 0 && fp.y > 0 && fp.w > 0 && fp.h > 0) {
      var unit = fp.unit === 3 ? 10 : fp.unit === 4 ? 1 : fp.unit === 5 ? 0.001 : 25.4;
      var wmm = fp.w / fp.x * unit, hmm = fp.h / fp.y * unit, cf = 43.2666 / Math.sqrt(wmm * wmm + hmm * hmm);
      var okAspect = Math.abs((wmm / hmm) / (fp.w / fp.h) - 1) < 0.03;
      /* Some bodies write focal-plane figures that do not describe the sensor (Canon EOS 5D Mark IV gives 29.8 mm for
         a 36 mm sensor), so the result must land on a sensor size that exists. */
      if (okAspect) for (var i = 0; i < CROP_CLASSES.length; i++) if (Math.abs(cf / CROP_CLASSES[i] - 1) < 0.025) return Math.round(cf * 1000) / 1000;
    }
    if (o.sensorDiag > 3 && o.sensorDiag < 80) return Math.round(43.2666 / o.sensorDiag * 1000) / 1000;   // Olympus Equipment 0x0103 FocalPlaneDiagonal, mm
    if (make === 'Canon' && model) {
      var guess = /^EOS[- ]?(1Ds|5D|6D|1D X|1D C)/i.test(model) || /^EOS (R|RP|Ra|R[13568])( |$)/i.test(model) ? 1
        : /^EOS[- ]?1D/i.test(model) ? 1.3
          : /^EOS (Kiss|Rebel|M\d*( |$)|\d{2,4}D|D30|D60|R7|R10|R50|R100)/i.test(model) ? 1.6 : null;
      if (guess) { warnings.push('crop factor taken from the camera model, not measured from the file'); return guess; }
    }
    return null;
  }
  function pickAspect(o) {
    var d = o.cropSize, i, best = null;
    if (!d) {
      for (i = 0; i < o.dims.length; i++) if (o.dims[i].primary && o.dims[i].w >= 640 && (!best || o.dims[i].w * o.dims[i].h > best.w * best.h)) best = o.dims[i];
      d = best || (o.exifDims && o.exifDims.w > 0 && o.exifDims.h > 0 ? o.exifDims : null);
    }
    if (!d) for (i = 0; i < o.dims.length; i++) if (!d || o.dims[i].w * o.dims[i].h > d.w * d.h) d = o.dims[i];
    if (!d || !(d.w > 0) || !(d.h > 0)) return null;
    var a = d.w >= d.h ? d.w / d.h : d.h / d.w;
    return a >= 1 && a < 4 ? a : null;
  }

  /* ================================================================== read */
  function read(input, options) {
    var res = { format: null, make: null, model: null, lens: null, focalLength: null, focal35: null, fNumber: null, exposureTime: null, iso: null,
      crop: null, orientation: 1, profile: null, warnings: [] };
    try { readInto(res, input, options || {}); } catch (e) { res.warnings.push('reader stopped early: ' + (e && e.message ? e.message : 'error')); }
    return res;
  }
  function readInto(res, input, options) {
    var r = new Reader(input), w = res.warnings;
    var o = { dims: [], warnings: w, applied: [] };
    if (r.n < 16) { w.push('file is too short'); return; }
    var head = r.ascii(0, 15), le = tiffOrder(r, 0), magic = le === null ? 0 : r.u16(2, le), fmt = null;
    if (head === 'FUJIFILMCCD-RAW') { fmt = 'RAF'; readRAF(r, o); }
    else if (r.u32(4, false) === 0x66747970) {             // ftyp
      if (r.u32(8, false) === 0x63727820) { fmt = 'CR3'; readCR3(r, o); }
      else { w.push('not a RAW container this reader knows'); return; }
    } else if (le !== null) {
      if (magic === 0x55) { fmt = 'RW2'; o.rw2 = true; }
      else if (magic === 0x4F52 || magic === 0x5352) fmt = 'ORF';
      else if (magic !== 42 && magic !== 43) w.push('unusual TIFF magic number');
      if (magic === 43) { w.push('BigTIFF is not read'); return; }
      walkTiff(r, 0, o, 'main');
      if (o.rw2 && o.jpgFromRaw) { var tb = jpegExif(r, o.jpgFromRaw.pos, o.jpgFromRaw.len); if (tb >= 0) walkTiff(r, tb, o, 'preview'); }
      if (!fmt) {
        var mk = o.rawMake || '';
        fmt = o.isDNG ? 'DNG' : (r.u8(8) === 0x43 && r.u8(9) === 0x52 && r.u8(10) === 2) ? 'CR2'
          : /^sony/i.test(mk) ? 'ARW' : /^nikon/i.test(mk) ? (/coolpix/i.test(o.rawModel || '') ? 'NRW' : 'NEF') : /^(pentax|ricoh)/i.test(mk) ? 'PEF'
            : /^samsung/i.test(mk) ? 'SRW' : /^hasselblad/i.test(mk) ? '3FR' : /^phase one/i.test(mk) ? 'IIQ' : /^(seiko )?epson/i.test(mk) ? 'ERF'
              : /^(eastman )?kodak/i.test(mk) ? 'DCR' : /^canon/i.test(mk) ? 'CR2' : 'TIFF';
      }
    } else { w.push('not a RAW file this reader knows'); return; }

    res.format = fmt;
    res.make = normMake(o.rawMake, o.rawModel);
    res.model = normModel(o.rawMake, res.make, o.rawModel);
    res.focalLength = o.focalLength || null; res.focal35 = o.focal35 || null; res.fNumber = o.fNumber || null;
    res.exposureTime = o.exposureTime || null; res.iso = o.iso || null;
    if (o.orientation) res.orientation = o.orientation;
    res.crop = cropFactor(o, res.make, res.model, w);

    var lensModel = o.lensModel || o.mnLensModel || null;
    var spec = specString(o.lensSpec) || specString(o.dngLensInfo) || specString(o.mnLensSpec);
    if (lensModel || spec) res.lens = { make: o.lensMake || null, model: lensModel, spec: spec };

    var aspect = options.aspect > 0 && isFinite(options.aspect) ? +options.aspect : (pickAspect(o) || 1.5);
    var model = null;
    if (o.sonyDist || o.sonyCA || o.sonyVig) model = sonyModel(o);
    else if (o.fujiDist || o.fujiCA || o.fujiVig) model = fujiModel(o, w);
    else if (o.op2 || o.op3) model = dngModel(r, o, aspect, w);
    else if (o.panaDist) model = panaModel(r, o, w);
    else if (o.olyDist || o.olyCA) model = olyModel(o);
    if (model) {
      model.aspect = aspect;
      res.profile = profileFromModel(model, w);
      if (!res.profile) w.push('the embedded lens data is neutral: nothing to correct');
    }
    if (o.applied.length) {
      res.appliedByDecoder = o.applied;
      w.push('DNG: the vignetting opcode in OpcodeList2 is applied by the decoder and is not part of the profile');
    }
  }

  /* ================================================================== lensfun database (assets/models/lensfun/lensfun-db.json)
   * For a file without embedded corrections: find its lens in the compact lensfun database (CC BY-SA 3.0, built by
   * tools/lensfun/build-db.js) and turn that lens's calibration at the shot's focal length and aperture into a profile.
   * Matching follows the idea of lensfun's own lens search (our code): the focal range and maximum aperture written in the
   * lens name must agree exactly, the maker must be the one the name or the camera implies, the lens must fit the camera's
   * mount (or a mount it accepts), and among what is left the words of the name decide. A tie between different lenses is no
   * match: a wrong profile is worse than none. */
  var LF_BRANDS = ['canon', 'nikon', 'sony', 'fujifilm', 'fujinon', 'olympus', 'panasonic', 'lumix', 'leica', 'pentax', 'ricoh', 'samsung', 'sigma', 'tamron', 'tokina',
    'samyang', 'rokinon', 'walimex', 'zeiss', 'voigtlander', 'laowa', 'viltrox', 'yongnuo', 'irix', 'meike', '7artisans', 'ttartisan', 'hasselblad', 'minolta',
    'konica', 'contax', 'schneider', 'vivitar', 'soligor', 'mitakon', 'zhongyi', 'om'];
  var LF_SAME = { fujinon: 'fujifilm', lumix: 'panasonic', rokinon: 'samyang', walimex: 'samyang', om: 'olympus', konica: 'minolta' };
  var LF_STOP = { lens: 1, mm: 1, corporation: 1, co: 1, ltd: 1, imaging: 1, digital: 0, system: 1, solutions: 1, optical: 1, company: 1, inc: 1 };
  function lfNorm(s) { return String(s || '').toLowerCase().replace(/f\s*\/\s*(?=\d)/g, 'f').replace(/(\d)\s*mm\b/g, '$1mm').replace(/(\d)\s*-\s*(\d)/g, '$1-$2'); }
  function lfNums(s) {
    s = lfNorm(s);
    var o = { f0: null, f1: null, a0: null, a1: null };
    var m = /(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?mm/.exec(s);
    if (m) { o.f0 = +m[1]; o.f1 = m[2] ? +m[2] : +m[1]; }
    var a = /(?:^|[^a-z0-9])(?:f|1:)(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?/.exec(s);
    if (a) { o.a0 = +a[1]; o.a1 = a[2] ? +a[2] : +a[1]; }
    return o;
  }
  function lfBrand(w) { return LF_SAME[w] || w; }
  function lfWords(s) {
    var t = lfNorm(s).replace(/\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?mm/g, ' ').replace(/(^|[^a-z0-9])(?:f|1:)\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?/g, '$1 ');
    return t.split(/[^a-z0-9]+/).filter(function (w) { return w && !LF_STOP[w] && LF_BRANDS.indexOf(w) < 0; });
  }
  function lfBrandIn(s) { var ws = lfNorm(s).split(/[^a-z0-9]+/); for (var i = 0; i < ws.length; i++) if (LF_BRANDS.indexOf(ws[i]) >= 0) return lfBrand(ws[i]); return null; }
  function lfMakerKey(s) { var b = lfBrandIn(s); return b || lfNorm(s).split(/[^a-z0-9]+/)[0] || ''; }
  function lfSameNum(a, b) { return a != null && b != null && Math.abs(a - b) < 0.051; }
  /* The camera's row: maker must agree, the model (or an alias) equal once the maker's name is taken off. */
  var LF_LEAD = new RegExp('^(' + LF_BRANDS.join('|') + ')\\s+(corporation\\s+)?');
  function lfCamera(db, make, model) {
    if (!model) return null;
    var mk = lfMakerKey(make || ''), want = lfNorm(model).replace(/[^a-z0-9]+/g, ''), i, c, names, j, n;
    for (i = 0; i < db.cameras.length; i++) {
      c = db.cameras[i];
      if (mk && lfMakerKey(c[0]) !== mk) continue;
      names = [c[1]].concat(c[4] || []);
      for (j = 0; j < names.length; j++) {
        n = lfNorm(names[j]).replace(LF_LEAD, '').replace(/[^a-z0-9]+/g, '');
        if (n === want) return { maker: c[0], model: c[1], mount: c[2], crop: c[3] };
      }
    }
    return null;
  }
  function lfMountOk(db, cameraMount, lensMounts) {
    if (!cameraMount) return true;
    var ok = [cameraMount].concat(db.mounts[cameraMount] || []);
    for (var i = 0; i < lensMounts.length; i++) if (ok.indexOf(lensMounts[i]) >= 0) return true;
    return false;
  }
  /* q: { lensModel, lensSpec, lensMake, cameraMake, cameraModel, crop, fNumber } -> { index, name, matched, candidates } or { reason } */
  function lfMatch(db, q) {
    if (!db || !Array.isArray(db.lenses)) return { reason: 'no database' };
    var text = [q.lensModel, q.lensSpec].filter(Boolean).join(' ');
    var n = lfNums(q.lensModel || ''), sp = lfNums(q.lensSpec || '');
    if (n.f0 == null) { n.f0 = sp.f0; n.f1 = sp.f1; }
    if (n.a0 == null) { n.a0 = sp.a0; n.a1 = sp.a1; }
    if (n.f0 == null) return { reason: 'the lens name gives no focal length' };
    var brand = lfBrandIn(q.lensModel || '') || (q.lensMake && lfBrandIn(q.lensMake)) || lfBrandIn(q.cameraMake || '');
    var cam = lfCamera(db, q.cameraMake, q.cameraModel), qw = lfWords(q.lensModel || ''), list = [], i, L, ln, names, j, w, hit, extra, best;
    for (i = 0; i < db.lenses.length; i++) {
      L = db.lenses[i];
      if (brand && lfMakerKey(L[0]) !== brand) continue;
      if (cam && !lfMountOk(db, cam.mount, L[2])) continue;
      ln = lfNums(L[1]);
      if (ln.f0 !== n.f0 || ln.f1 !== n.f1) continue;
      if (n.a0 != null && ln.a0 != null && !lfSameNum(n.a0, ln.a0)) continue;
      if (n.a1 != null && ln.a1 != null && n.a1 !== n.a0 && ln.a1 !== ln.a0 && !lfSameNum(n.a1, ln.a1)) continue;
      if (n.a0 == null && ln.a0 != null && q.fNumber > 0 && q.fNumber < ln.a0 - 0.051) continue;   /* the shot is wider than this lens opens */
      var cropCam = q.crop > 0 ? q.crop : cam ? cam.crop : 0;
      if (cropCam && L[3] > cropCam * 1.04) continue;   /* calibrated on a smaller sensor: the picture's corners were never measured */
      names = [L[1]].concat(L[8] || []); best = null;
      for (j = 0; j < names.length; j++) {
        w = lfWords(names[j]); hit = 0; extra = 0;
        w.forEach(function (x) { if (qw.indexOf(x) >= 0) hit++; else extra++; });
        if (!best || hit > best.hit || (hit === best.hit && extra < best.extra)) best = { hit: hit, extra: extra };
      }
      list.push({ index: i, name: (String(L[1]).toLowerCase().indexOf(String(L[0]).toLowerCase()) === 0 ? '' : L[0] + ' ') + L[1], hit: best.hit, extra: best.extra, miss: qw.length - best.hit });
    }
    if (!list.length) return { reason: 'no lens in the database matches "' + text + '"' };
    list.sort(function (a, b) { return b.hit - a.hit || a.extra - b.extra; });
    /* the same lens listed twice (under its old and new maker name, with one calibration) is one lens */
    var key = function (x) { var L2 = db.lenses[x.index]; return lfWords(L2[1]).join(' ') + '|' + JSON.stringify(lfNums(L2[1])) + '|' + JSON.stringify(L2.slice(5, 8)); };
    list = list.filter(function (x, k) { for (var u = 0; u < k; u++) if (key(list[u]) === key(x)) return false; return true; });
    var top = list[0], next = list[1];
    var sure = !next || top.hit > next.hit || (top.hit > 0 && top.hit === qw.length && top.extra === 0 && next.extra > 0);
    if (!sure) return { reason: 'several lenses fit "' + text + '"', candidates: list.slice(0, 4).map(function (x) { return x.name; }) };
    return { index: top.index, name: top.name, matched: top.hit, of: qw.length, candidates: list.length, camera: cam };
  }
  /* One calibration row at a focal length: linear between the two nearest focal lengths when they use the same model. */
  function lfAt(rows, focal, from) {
    if (!rows || !rows.length) return null;
    var lo = null, hi = null, i;
    for (i = 0; i < rows.length; i++) { if (rows[i][0] <= focal) lo = rows[i]; if (rows[i][0] >= focal && !hi) hi = rows[i]; }
    if (!lo) return hi; if (!hi || lo === hi) return lo;
    if (lo[1] !== hi[1] || lo.length !== hi.length) return focal - lo[0] <= hi[0] - focal ? lo : hi;
    var t = (focal - lo[0]) / (hi[0] - lo[0]);
    return lo.map(function (v, k) { return k < from ? (k === 0 ? focal : v) : v + (hi[k] - v) * t; });
  }
  /* Vignetting at a focal length and aperture: linear in log2 of the aperture, then in focal length; clamped to the measured range. */
  function lfVig(rows, focal, ap) {
    if (!rows || !rows.length || !(ap > 0)) return null;
    var fs = [], i;
    rows.forEach(function (r) { if (fs.indexOf(r[0]) < 0) fs.push(r[0]); });
    fs.sort(function (a, b) { return a - b; });
    function atF(f) {
      var rs = rows.filter(function (r) { return r[0] === f; }).sort(function (a, b) { return a[1] - b[1]; }), lo = null, hi = null, x = Math.log(ap);
      for (var k = 0; k < rs.length; k++) { if (rs[k][1] <= ap) lo = rs[k]; if (rs[k][1] >= ap && !hi) hi = rs[k]; }
      if (!lo) return hi.slice(2); if (!hi || lo === hi) return lo.slice(2);
      var t = (x - Math.log(lo[1])) / (Math.log(hi[1]) - Math.log(lo[1]));
      return [0, 1, 2].map(function (j) { return lo[2 + j] + (hi[2 + j] - lo[2 + j]) * t; });
    }
    var f0 = null, f1 = null;
    for (i = 0; i < fs.length; i++) { if (fs[i] <= focal) f0 = fs[i]; if (fs[i] >= focal && f1 == null) f1 = fs[i]; }
    if (f0 == null) f0 = f1; if (f1 == null) f1 = f0;
    var a = atF(f0); if (f1 === f0) return a;
    var b = atF(f1), t = (focal - f0) / (f1 - f0);
    return [0, 1, 2].map(function (j) { return a[j] + (b[j] - a[j]) * t; });
  }
  /* det: what read() returned; opts: { imageAspect }. -> { profile, lens, camera, focal, aperture, notes } or { profile: null, reason } */
  function lensfun(db, det, opts) {
    opts = opts || {}; det = det || {};
    var lens = det.lens || {}, focal = det.focalLength;
    if (!(focal > 0)) return { profile: null, reason: 'the file gives no focal length' };
    var m = lfMatch(db, { lensModel: lens.model, lensSpec: lens.spec, lensMake: lens.make, cameraMake: det.make, cameraModel: det.model, crop: det.crop, fNumber: det.fNumber });
    if (m.index == null) return { profile: null, reason: m.reason, candidates: m.candidates };
    var L = db.lenses[m.index], d = lfAt(L[5], focal, 2), t = lfAt(L[6], focal, 2), v = lfVig(L[7], focal, det.fNumber), notes = [];
    var range = [].concat(L[5], L[6]).map(function (r) { return r[0]; });
    if (range.length && (focal < Math.min.apply(null, range) * 0.9 || focal > Math.max.apply(null, range) * 1.1)) notes.push('focal length outside the calibrated range: nearest calibration used');
    var model = {};
    if (d) model.distortion = d[1] === 0 ? { model: 'ptlens', a: d[2], b: d[3], c: d[4] } : d[1] === 1 ? { model: 'poly3', k1: d[2] } : { model: 'poly5', k1: d[2], k2: d[3] };
    if (t) model.tca = t[1] === 0 ? { model: 'linear', kr: t[2], kb: t[3] } : { model: 'poly3', vr: t[2], vb: t[3], cr: t[4], cb: t[5], br: t[6], bb: t[7] };
    if (v) model.vignetting = { model: 'pa', k1: v[0], k2: v[1], k3: v[2] };
    var cropCam = det.crop > 0 ? det.crop : m.camera ? m.camera.crop : L[3];
    var p = evalLensfun(model, { crop: L[3], aspect: L[4], imageCrop: cropCam, imageAspect: opts.imageAspect > 0 ? opts.imageAspect : L[4] });
    if (!p) return { profile: null, reason: 'the calibration of ' + m.name + ' is neutral here' };
    p.source = 'lensfun';
    return { profile: p, lens: m.name, camera: m.camera ? m.camera.maker + ' ' + m.camera.model : null, focal: focal, aperture: det.fNumber || null, notes: notes };
  }

  return { read: read, profileFromModel: profileFromModel, evalLensfun: evalLensfun, lensfun: lensfun, lensfunMatch: lfMatch, KNOTS: KNOTS };
});

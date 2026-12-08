/* JustEdit: keep a photo's camera details when the studio has to re-save it (a very large photo reduced to fit the device,
   or a heavy one compressed). Loaded on demand (module "metacarry" in le-studio-lazy.js) only in that case.

     LE.metaCarry(original, resaved) -> Promise<Blob>

   Copies the original JPEG's Exif and XMP segments (APP1) into the re-saved JPEG, right after its JFIF header, so the
   Metadata app and the photo privacy check still describe the photo the person opened. The pixels were already turned
   upright when the photo was decoded, so the Exif orientation is reset to 1 (otherwise the copy would be rotated twice);
   pixel sizes in the Exif block are left as they were (the original's), which is what the Metadata app reports as "taken
   at". Nothing else is touched. Downloads from the studio are drawn from the canvas and never carry any of this.
   Anything unexpected (not a JPEG, no segments, a malformed block) returns the re-saved blob unchanged. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.metaCarry) return;
  var MAX_SEGMENTS = 4;

  function u16(b, o) { return (b[o] << 8) | b[o + 1]; }
  function isJpeg(b) { return b.length > 4 && b[0] === 0xFF && b[1] === 0xD8; }
  function startsWith(b, o, s) { for (var i = 0; i < s.length; i++) if (b[o + i] !== s.charCodeAt(i)) return false; return true; }

  /* Exif and XMP APP1 segments of a JPEG (marker included), before the image data starts. */
  function app1Segments(b) {
    var out = [], off = 2;
    while (off + 4 <= b.length && out.length < MAX_SEGMENTS) {
      if (b[off] !== 0xFF) break;
      var marker = b[off + 1];
      if (marker === 0xDA || marker === 0xD9) break;
      if (marker === 0xFF) { off++; continue; }
      var len = u16(b, off + 2);
      if (len < 2 || off + 2 + len > b.length) break;
      if (marker === 0xE1 && (startsWith(b, off + 4, 'Exif\0\0') || startsWith(b, off + 4, 'http://ns.adobe.com/xap/1.0/\0'))) {
        out.push(b.slice(off, off + 2 + len));
      }
      off += 2 + len;
    }
    return out;
  }

  /* Orientation (tag 0x0112) in IFD0 of an Exif segment -> 1. seg starts at the 0xFFE1 marker. */
  function uprightExif(seg) {
    if (!startsWith(seg, 4, 'Exif\0\0')) return seg;
    var t = 10;
    if (t + 8 > seg.length) return seg;
    var le = seg[t] === 0x49 && seg[t + 1] === 0x49;
    var r16 = function (o) { return le ? seg[t + o] | (seg[t + o + 1] << 8) : (seg[t + o] << 8) | seg[t + o + 1]; };
    var r32 = function (o) { return le ? (seg[t + o] | (seg[t + o + 1] << 8) | (seg[t + o + 2] << 16)) + seg[t + o + 3] * 16777216 : seg[t + o] * 16777216 + ((seg[t + o + 1] << 16) | (seg[t + o + 2] << 8) | seg[t + o + 3]); };
    if (r16(2) !== 42) return seg;
    var ifd = r32(4);
    if (t + ifd + 2 > seg.length) return seg;
    var n = r16(ifd);
    for (var i = 0; i < n && i < 512; i++) {
      var e = ifd + 2 + i * 12;
      if (t + e + 12 > seg.length) break;
      if (r16(e) === 0x0112) {
        var v = t + e + 8;
        if (le) { seg[v] = 1; seg[v + 1] = 0; } else { seg[v] = 0; seg[v + 1] = 1; }
        break;
      }
    }
    return seg;
  }

  /* Where to insert: after SOI and any APP0 (JFIF) segment of the re-saved file. */
  function insertAt(b) {
    var off = 2;
    while (off + 4 <= b.length && b[off] === 0xFF && b[off + 1] === 0xE0) off += 2 + u16(b, off + 2);
    return off;
  }

  LE.metaCarry = function (original, resaved) {
    if (!original || !resaved || !original.arrayBuffer || !resaved.arrayBuffer) return Promise.resolve(resaved);
    return Promise.all([original.arrayBuffer(), resaved.arrayBuffer()]).then(function (ab) {
      var src = new Uint8Array(ab[0]), dst = new Uint8Array(ab[1]);
      if (!isJpeg(src) || !isJpeg(dst)) return resaved;
      if (app1Segments(dst).length) return resaved;   /* already has its own */
      var segs = app1Segments(src);
      if (!segs.length) return resaved;
      segs = segs.map(uprightExif);
      var at = insertAt(dst);
      var parts = [dst.subarray(0, at)].concat(segs, [dst.subarray(at)]);
      var out = new File(parts, resaved.name || 'photo.jpg', { type: resaved.type || 'image/jpeg' });
      ['source', '_leResized'].forEach(function (k) { if (resaved[k] !== undefined) out[k] = resaved[k]; });
      return out;
    }).catch(function () { return resaved; });
  };
  LE.metaCarry._segments = app1Segments;
})(window);

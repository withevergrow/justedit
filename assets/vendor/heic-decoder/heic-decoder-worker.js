/* HEIC/HEIF photo support module: the bridge worker. JustEdit's own code; libheif and libde265 (LGPL-3.0) are reached
   only through this worker's messages, never linked into the editor. Replaceable: see README.md in this folder.

   -> { cmd: 'init', wasm: ArrayBuffer }        <- { ok, version, module: { name, version, licence, ... } }
   -> { id, cmd: 'decode', buf: ArrayBuffer }   <- { id, ok, width, height, data: ArrayBuffer (RGBA, 8 bits), count }
   errors: { id, ok: false, error, why }

   The primary image of the file is decoded with its rotation, mirroring and crop applied (libheif's defaults), so the
   caller must not rotate it again. */
'use strict';
var heif = null;
var MODULE = { name: 'libheif', version: '1.23.5', licence: 'LGPL-3.0', hevc: 'libde265 1.0.15 (LGPL-3.0)', licenceUrl: 'licenses/#libheif', sourceUrl: 'https://github.com/strukturag/libheif/tree/v1.23.5' };

function fail(id, error, why) { self.postMessage({ id: id, ok: false, error: error, why: why || error }); }

function init(wasm) {
  importScripts('libheif.js');
  var made = self.libheif({ wasmBinary: wasm, locateFile: function (p) { return p; }, print: function () {}, printErr: function () {} });
  return Promise.resolve(made && made.ready ? made.ready : made).then(function (m) {
    heif = m && m.HeifDecoder ? m : made;
    if (!heif || !heif.HeifDecoder) throw new Error('libheif did not start');
    var v = '';
    try { v = heif.heif_get_version(); } catch (e) {}
    self.postMessage({ ok: true, version: v || MODULE.version, module: MODULE });
  });
}

function decode(id, buf) {
  var dec = new heif.HeifDecoder();
  var images = dec.decode(new Uint8Array(buf));
  if (!images || !images.length) { fail(id, 'unreadable', 'This HEIC file could not be read.'); return; }
  var img = images.filter(function (x) { try { return x.is_primary(); } catch (e) { return false; } })[0] || images[0];
  var w = img.get_width(), h = img.get_height();
  if (!(w > 0 && h > 0)) { fail(id, 'unreadable', 'This HEIC file has no picture.'); return; }
  if (w * h > 120e6) { fail(id, 'too-large', 'This photo is too large to open here.'); return; }
  var target = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  img.display(target, function (out) {
    try { images.forEach(function (x) { if (x.free) x.free(); }); } catch (e) {}
    try { if (dec.decoder && heif.heif_context_free) heif.heif_context_free(dec.decoder); } catch (e) {}
    if (!out) { fail(id, 'decode-failed', 'This HEIC photo could not be decoded.'); return; }
    var data = out.data.buffer;
    self.postMessage({ id: id, ok: true, width: w, height: h, data: data, count: images.length }, [data]);
  });
}

self.onmessage = function (ev) {
  var m = ev.data || {};
  if (m.cmd === 'init') {
    init(m.wasm).catch(function (e) { self.postMessage({ ok: false, error: String(e && e.message || e) }); });
    return;
  }
  if (m.cmd === 'decode') {
    if (!heif) { fail(m.id, 'not-ready', 'The HEIC module has not started.'); return; }
    try { decode(m.id, m.buf); } catch (e) { fail(m.id, 'decode-failed', String(e && e.message || e)); }
  }
};

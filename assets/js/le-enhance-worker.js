/* JustEdit photo enhancer: worker for the full-size light and colour pass (loaded by assets/js/le-enhance.js).
 * In:  { id, type: 'light', width, height, data (RGBA buffer), report, k }
 * Out: { id, ok, data } or { id, ok: false, error }
 * The AI models run in le-upscale-worker.js. */
(function () {
  'use strict';
  importScripts('le-enhance-core.js');
  self.onmessage = function (e) {
    var m = e.data;
    try {
      var px = new Uint8ClampedArray(m.data);
      self.LEEnhanceCore.light({ data: px, width: m.width, height: m.height }, m.report, m.k);
      self.postMessage({ id: m.id, ok: true, data: px.buffer }, [px.buffer]);
    } catch (err) { self.postMessage({ id: m.id, ok: false, error: String(err && err.message || err) }); }
  };
})();

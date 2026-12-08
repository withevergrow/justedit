/* JustEdit recipes: the "background-ai" step on the on-device background remover (assets/js/le-bgremove.js).
   Loaded by LE.capabilities (le-engine.js) the first time a recipe runs that step, after le-bgremove.js. Uses the "Quick"
   model (5 MB, downloaded once, then offline); if this device cannot run it, the step is left out with the reason. */
(function (global) {
  'use strict';
  var LE = global.LE;
  if (!LE || !LE.capabilities || typeof LE.capabilities.provide !== 'function') return;
  LE.capabilities.provide('background-ai', function (canvas) {
    var B = LE.bgRemove;
    if (!B || typeof B.cutout !== 'function') return Promise.resolve({ canvas: canvas, notice: { level: 'skipped', message: 'The background remover did not load, so that step was left out.' } });
    var id = B.recommend ? B.recommend({}) : 'u2netp';
    return B.support(id).then(function (s) {
      if (s && s.status === 'unsupported') return { canvas: canvas, notice: { level: 'skipped', message: (s.reasons && s.reasons[0]) || 'This browser cannot run the background remover.' } };
      return B.cutout(canvas, { model: id }).then(function (r) {
        return { canvas: B.applyMask(canvas, r.mask, canvas.width, canvas.height) };
      });
    }).catch(function (e) {
      var msg = e && e.code === 'no-subject' ? 'No clear subject was found, so the background was kept.' : 'The background could not be removed here (' + ((e && e.message) || 'unknown error') + ').';
      return { canvas: canvas, notice: { level: 'skipped', message: msg } };
    });
  });
})(window);

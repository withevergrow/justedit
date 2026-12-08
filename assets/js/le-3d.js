/* JustEdit 3D objects (docs/3D.md): the catalogue, views and the layer renderer. Loaded on first use by LE.threeBoot
   (le-objects.js) or the studio's 3D panel; it loads the WebGL part (le-3d-gl.js, an ES module with three.js) only when a
   model is drawn. Without WebGL a layer keeps its still picture. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.three3d) return;
  var JS = (function () { try { return document.currentScript.src.replace(/le-3d\.js.*$/, ''); } catch (e) { return '../assets/js/'; } })();
  var DATA = JS + '../data/3d/';
  var ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

  /* Views: tiles in the panel. Angles in degrees (x tilts towards you, y turns, z rolls). */
  var VIEWS = [
    { id: 'hero', name: 'Hero ¾', rx: 14, ry: -26, rz: 0 },
    { id: 'front', name: 'Front', rx: 0, ry: 0, rz: 0 },
    { id: 'left', name: 'Left', rx: 6, ry: 90, rz: 0 },
    { id: 'right', name: 'Right', rx: 6, ry: -90, rz: 0 },
    { id: 'top', name: 'Top', rx: 90, ry: 0, rz: 0 },
    { id: 'iso', name: 'Isometric', rx: 35.26, ry: -45, rz: 0 },
    { id: 'playful', name: 'Playful tilt', rx: 20, ry: 32, rz: -14 }
  ];
  var LIGHTS = [['studio', 'Studio'], ['soft', 'Soft'], ['dramatic', 'Dramatic'], ['flat', 'Flat']];
  var FINISHES = [['glossy', 'Glossy'], ['matte', 'Matte'], ['clay', 'Clay'], ['glass', 'Glass']];

  var man = null, glJob = null, ok = null;
  function manifest() {
    if (!man) {
      man = fetch(DATA + 'index.json').then(function (r) { if (!r.ok) throw new Error('3D catalogue ' + r.status); return r.json(); }).then(function (m) {
        m.byId = {};
        (m.models || []).forEach(function (x) { if (ID.test(x.id)) m.byId[x.id] = x; });
        return m;
      });
      man.catch(function () { man = null; });
    }
    return man;
  }
  function supported() {
    if (ok != null) return ok;
    try { var c = document.createElement('canvas'); ok = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { ok = false; }
    return ok;
  }
  /* The WebGL module: a <script type="module">, which sets LE.three3dGL. */
  function gl() {
    if (LE.three3dGL) return Promise.resolve(LE.three3dGL);
    if (!supported()) return Promise.reject(new Error('WebGL is not available'));
    if (!glJob) {
      glJob = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.type = 'module';
        s.src = JS + 'le-3d-gl.js';
        s.setAttribute('data-le-src', s.src);
        var done = function () { if (LE.three3dGL) res(LE.three3dGL); };
        window.addEventListener('le-3d-gl', done, { once: true });
        s.onload = function () { setTimeout(function () { if (LE.three3dGL) res(LE.three3dGL); else rej(new Error('The 3D renderer did not start')); }, 0); };
        s.onerror = function () { rej(new Error('The 3D renderer did not download')); };
        document.head.appendChild(s);
      });
      glJob.catch(function () { glJob = null; });
    }
    return glJob;
  }
  function modelUrl(id) { return ID.test(id) ? DATA + 'models/' + id + '.glb' : ''; }
  function thumbUrl(id) { return ID.test(id) ? DATA + 'thumbs/' + id + '.webp' : ''; }
  /* A new object's settings: its default view, the studio light, glossy. Colours stay the model's own until changed. */
  function defaults(entry) {
    var v = (entry && entry.view) || VIEWS[0];
    return { v: 1, id: entry ? entry.id : '', rx: v.rx, ry: v.ry, rz: v.rz || 0, fov: 30, zoom: 1, light: 'studio', finish: 'glossy', shadow: true };
  }

  /* While a layer is being turned it is drawn at half size; on release the full one follows (the cache key changes). */
  var drafting = {};
  function setDraft(id, on) { if (on) drafting[id] = 1; else delete drafting[id]; }
  function draftKey(l) { return drafting[l.id] ? '|draft' : ''; }

  /* Bitmap for LE.Scene: long edge targetMax (export asks the full size), the layer's own aspect. */
  function layerBitmap(layer, targetMax, preview) {
    var p = layer && layer.model3d;
    if (!p || !ID.test(p.id) || !supported()) return Promise.resolve(null);
    var w = Math.max(1, layer.w), h = Math.max(1, layer.h), k = Math.max(16, targetMax || 512) / Math.max(w, h);
    if (preview && drafting[layer.id]) k *= 0.5;
    return gl().then(function (G) { return G.draw(modelUrl(p.id), p, w * k, h * k); }).catch(function (e) { if (window.console) console.warn('3D object not drawn:', e && e.message); return null; });
  }
  /* A picture of params p, w×h, for the panel (view tiles). */
  function render(p, w, h) {
    if (!p || !ID.test(p.id)) return Promise.reject(new Error('Unknown 3D object'));
    return gl().then(function (G) { return G.draw(modelUrl(p.id), p, w, h); });
  }

  LE.three3d = {
    VIEWS: VIEWS, LIGHTS: LIGHTS, FINISHES: FINISHES, DATA: DATA,
    manifest: manifest, supported: supported, gl: gl, modelUrl: modelUrl, thumbUrl: thumbUrl, defaults: defaults,
    setDraft: setDraft, draftKey: draftKey, layerBitmap: layerBitmap, render: render
  };
})();

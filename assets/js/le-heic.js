/* HEIC/HEIF photo support (iPhone photos) for browsers that cannot decode them: Chrome, Edge, Firefox. Safari decodes
   HEIC itself and never loads this file.

   LE.heic.decode(blob)  -> Promise<HTMLCanvasElement> (rotation, mirroring and crop already applied)
   LE.heic.isCached()    -> Promise<boolean>
   LE.heic.load()        -> Promise (asks before the first download, then starts the worker)
   LE.heic.info()        -> { name, version, licence, licenceUrl, sourceUrl }
   LE.heic.unload()      -> stops the worker;  LE.heic.remove() -> also deletes the cached decoder

   Owner-approved exception to the licence rule (25 November 2026), on the same terms as Camera RAW support: libheif with
   the libde265 HEVC decoder (both LGPL-3.0) lives in assets/vendor/heic-decoder/, is downloaded only when a HEIC photo is
   opened in a browser that cannot decode it, runs in its own Worker and is reached only by postMessage; it is replaceable
   (assets/vendor/heic-decoder/README.md), kept in Cache Storage 'le-models-v1' (x-le-model: heic-decoder, shown in the
   storage manager as "HEIC photo support"), and its licence is shown once at first use and at /licenses/#libheif. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.heic) return;

  function siteRoot() {
    var d = global.document;
    var r = (d && d.documentElement && d.documentElement.getAttribute('data-root')) || '';
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    return r;
  }
  var DIR = global.LE_HEIC_DECODER_BASE || (siteRoot() + 'assets/vendor/heic-decoder/');
  var WASM = DIR + 'libheif.wasm';
  var CACHE = 'le-models-v1', MODEL_ID = 'heic-decoder', DL_ID = 'photo.heic', BYTES = 1463506;
  var NOTE_KEY = 'le-heic-licence-seen';
  var MODULE = {
    name: 'libheif', version: '1.23.5', licence: 'LGPL-3.0', hevc: 'libde265 1.0.15',
    licenceUrl: 'licenses/#libheif', sourceUrl: 'https://github.com/strukturag/libheif/tree/v1.23.5'
  };

  var defs = global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || [];
  var DEF = { id: DL_ID, name: 'Open iPhone photos (HEIC)', group: 'Design Studio', needs: ['wasm', 'worker'], wants: ['cache-storage'], memoryMB: 250, downloadMB: 1.4, note: 'Optional download (libheif with libde265, LGPL-3.0), only in browsers that cannot open HEIC themselves. About 250 MB for a 12-megapixel photo.' };
  if (!defs.some(function (x) { return x.id === DEF.id; })) defs.push(DEF);
  if (LE.support && LE.support.define) { try { LE.support.define(DEF); } catch (e) {} }

  function cached() {
    if (!global.caches) return Promise.resolve(false);
    return caches.open(CACHE).then(function (c) { return c.match(new Request(WASM)); }).then(function (r) { return !!r; }).catch(function () { return false; });
  }
  function fetchWasm() {
    return (global.caches ? caches.open(CACHE) : Promise.reject()).then(function (c) {
      return c.match(new Request(WASM)).then(function (hit) { return { c: c, hit: hit }; });
    }).catch(function () { return { c: null, hit: null }; }).then(function (st) {
      if (st.hit) return st.hit.arrayBuffer();
      var tracker = LE.downloads && LE.downloads.track ? LE.downloads.track(DL_ID, { name: 'HEIC photo support', bytes: BYTES }) : null;
      return fetch(WASM).then(function (r) {
        if (!r.ok) throw new Error('Could not download HEIC photo support (' + r.status + ')');
        return r.arrayBuffer();
      }).then(function (buf) {
        var head = new Uint8Array(buf, 0, 4);
        if (!(head[0] === 0 && head[1] === 0x61 && head[2] === 0x73 && head[3] === 0x6D)) throw new Error('The HEIC decoder download was not WebAssembly.');
        if (tracker) { try { tracker.progress(buf.byteLength); tracker.done(); } catch (e) {} }
        if (!st.c) return buf;
        var res = new Response(buf.slice(0), { headers: { 'content-type': 'application/wasm', 'content-length': String(buf.byteLength), 'x-le-model': MODEL_ID } });
        return st.c.put(new Request(WASM), res).then(function () { return buf; }, function () { return buf; });
      }, function (e) { if (tracker) { try { tracker.fail(e); } catch (x) {} } throw e; });
    });
  }
  function describe() {
    if (global.LEPwa && typeof global.LEPwa.describeModel === 'function') {
      global.LEPwa.describeModel(MODEL_ID, { name: 'HEIC photo support', about: 'Opens iPhone photos (HEIC and HEIF) in browsers that cannot. ' + MODULE.name + ' ' + MODULE.version + ' with ' + MODULE.hevc + ', ' + MODULE.licence + ' licence' });
    }
  }
  /* One calm line, once per device, with links to the licence and the source. Not blocking. */
  function licenceNotice() {
    var seen = false;
    try { seen = !!localStorage.getItem(NOTE_KEY); } catch (e) {}
    var detail = { text: 'iPhone photos open with ' + MODULE.name + ' and ' + MODULE.hevc + ', under the LGPL 3.0 licence.', links: [{ label: 'licence', href: MODULE.licenceUrl }, { label: 'source', href: MODULE.sourceUrl }], module: MODULE, firstTime: !seen };
    try { localStorage.setItem(NOTE_KEY, '1'); } catch (e) {}
    if (seen) return detail;
    var handled = false;
    try { handled = !global.dispatchEvent(new CustomEvent('le-heic:licence', { detail: detail, cancelable: true })); } catch (e) {}
    if (!handled && global.document && document.body) {
      var el = document.createElement('div');
      el.setAttribute('role', 'status');
      el.className = 'le-heic-licence';
      el.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:92vw;padding:10px 14px;border-radius:10px;background:var(--card,#fff);color:var(--ink,#17131f);border:1px solid var(--line,#ddd);font:14px/1.4 system-ui,sans-serif;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.15)';
      el.appendChild(document.createTextNode(detail.text + ' '));
      detail.links.forEach(function (l) {
        var a = document.createElement('a');
        a.href = /^https?:/.test(l.href) ? l.href : siteRoot() + l.href;
        a.textContent = l.label.charAt(0).toUpperCase() + l.label.slice(1);
        a.target = '_blank'; a.rel = 'noopener'; a.style.marginRight = '10px';
        el.appendChild(a);
      });
      document.body.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 12000);
    }
    return detail;
  }

  /* LE.downloads is loaded on every page by app.js; give it a moment if this page is still starting. */
  function policy() {
    var has = function () { return LE.downloads && typeof LE.downloads.request === 'function' ? LE.downloads : null; };
    if (has()) return Promise.resolve(has());
    return new Promise(function (res) {
      var t0 = Date.now();
      (function wait() { if (has() || Date.now() - t0 > 3000) res(has()); else setTimeout(wait, 50); })();
    });
  }

  var mod = null, loading = null, seq = 0, pending = {};
  function load() {
    if (mod) return Promise.resolve(mod);
    if (loading) return loading;
    var ask = cached().then(function (c) {
      if (c) return { ok: true };
      return policy().then(function (D) {
        if (D) return D.request({ id: DL_ID, name: 'HEIC photo support', bytes: BYTES, kind: 'feature', reason: 'Opens iPhone photos (HEIC) in this browser, which cannot open them by itself.' });
        /* No download policy on this page: never download without asking. */
        var yes = false;
        try { yes = global.confirm('Download HEIC photo support (1.4 MB) to open this iPhone photo? It is kept on this device.'); } catch (e) {}
        return { ok: yes };
      });
    });
    loading = ask.then(function (a) {
      if (a && a.ok === false) { var e = new Error('HEIC photo support was not downloaded, so this iPhone photo cannot be opened here.'); e.code = 'declined'; throw e; }
      return fetchWasm();
    }).then(function (buf) {
      var worker = new Worker(DIR + 'heic-decoder-worker.js');
      return new Promise(function (res, rej) {
        var started = false;
        worker.onmessage = function (ev) {
          var m = ev.data || {};
          if (!started) {
            started = true;
            if (!m.ok) { worker.terminate(); rej(new Error(m.error || 'HEIC photo support did not start.')); return; }
            mod = { worker: worker, version: m.version, info: m.module };
            worker.onmessage = onReply;
            describe();
            res(mod);
            return;
          }
        };
        worker.onerror = function (ev) {
          if (!started) { started = true; rej(new Error('HEIC photo support could not start: ' + (ev && ev.message || ''))); return; }
          Object.keys(pending).forEach(function (k) { pending[k].rej(new Error('HEIC photo support stopped.')); delete pending[k]; });
          mod = null;
        };
        worker.postMessage({ cmd: 'init', wasm: buf }, [buf]);
      });
    }).then(function (m) { loading = null; licenceNotice(); return m; }, function (e) { loading = null; throw e; });
    return loading;
  }
  function onReply(ev) {
    var m = ev.data || {}, p = pending[m.id];
    if (!p) return;
    delete pending[m.id];
    if (m.ok) p.res(m); else p.rej(new Error(m.why || m.error || 'This HEIC photo could not be opened.'));
  }
  /* iPhone photos are saved in the wider Display P3 colours, and the decoder hands back those numbers as they are. Read as
     plain sRGB they look washed out, so the file's colour box ('colr') decides how the pixels are labelled: nclx with
     primaries 12, or an ICC profile named "Display P3". The canvas then converts them. */
  function isP3(buf) {
    var b = new Uint8Array(buf, 0, Math.min(buf.byteLength, 262144)), i, j, n = b.length - 12;
    for (i = 4; i < n; i++) {
      if (b[i] !== 0x63 || b[i + 1] !== 0x6F || b[i + 2] !== 0x6C || b[i + 3] !== 0x72) continue;   /* colr */
      var kind = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (kind === 'nclx' && b[i + 8] === 0 && b[i + 9] === 12) return true;
      if (kind !== 'prof' && kind !== 'rICC') continue;
      var end = Math.min(b.length, i + ((b[i - 4] << 24 | b[i - 3] << 16 | b[i - 2] << 8 | b[i - 1]) >>> 0)), s = '';
      for (j = i + 8; j < end; j++) if (b[j] > 31 && b[j] < 127) s += String.fromCharCode(b[j]);
      if (/Display P3/.test(s)) return true;
    }
    return false;
  }
  function pixels(r, p3) {
    var px = new Uint8ClampedArray(r.data);
    if (p3) { try { return new ImageData(px, r.width, r.height, { colorSpace: 'display-p3' }); } catch (e) { /* an older browser: plain colours */ } }
    return new ImageData(px, r.width, r.height);
  }
  function decode(blob) {
    var p3 = false;
    return load().then(function (m) {
      return (blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer()).then(function (buf) {
        var id = ++seq;
        p3 = isP3(buf);
        return new Promise(function (res, rej) {
          pending[id] = { res: res, rej: rej };
          m.worker.postMessage({ id: id, cmd: 'decode', buf: buf }, [buf]);
        });
      });
    }).then(function (r) {
      var cv = document.createElement('canvas');
      cv.width = r.width; cv.height = r.height;
      cv.getContext('2d').putImageData(pixels(r, p3), 0, 0);
      return cv;
    });
  }

  LE.heic = {
    id: DL_ID,
    decode: decode,
    load: load,
    isCached: cached,
    _isP3: isP3,   /* for tests */
    info: function () { return MODULE; },
    licenceNotice: licenceNotice,
    unload: function () { if (mod) { mod.worker.terminate(); mod = null; } },
    remove: function () { this.unload(); return global.caches ? caches.open(CACHE).then(function (c) { return c.delete(new Request(WASM)); }) : Promise.resolve(false); }
  };
})(typeof window !== 'undefined' ? window : this);

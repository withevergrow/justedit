/* JustEdit mini apps: the studio (docs/MINIAPPS.md, "The studio"). One interface for every mini app: the library on the
   left (ready-made starting points as live page thumbnails, then the person's saved copies), the pages in the middle (real
   HTML at real proportions, scaled with a transform), the settings on the right (drawn from the app's `controls`), and the
   outputs in the Download menu (print, PDF, pictures, a settings file, the PDF Studio).

   LEMiniStudio.mount(host, { app, embed, onAdd(canvas, meta), addLabel, spec }) → { state(), set(patch), setTemplate(id),
   ready, destroy(), undo(), redo(), zoom(v), pdf(), picture(n) }. A page with <div class="ms" id="ms" data-app="<id>">
   mounts itself; window.LEMiniLab is that instance (tests).

   Storage, all on this device: localStorage "le-mini-<id>" (the last spec) and "le-mini-<id>-saved" (up to 30 named
   copies); IndexedDB "le-mini" / "pics" (photos a person chose, at most 1600 px). Deep link: ?template=<id>.
   Nothing leaves the device. ES2018. */
(function (global) {
  'use strict';
  var doc = document, LE = global.LE = global.LE || {};
  var PX = 96 / 25.4, DPI = 200, UID = 0, SVGNS = 'http://www.w3.org/2000/svg';
  var PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
  var ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2];
  function noop() {}
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- fonts a page uses, kept as bytes ----------
     A page is drawn to a picture through an SVG image, which cannot see the document's fonts. The font library adds its
     faces from bytes (new FontFace(family, buffer)), so the bytes are noted here as they pass, to be put inside that SVG. */
  var faces = [];
  (function () {
    var Native = global.FontFace;
    if (!Native || Native.__ms) return;
    function Face(family, source, desc) {
      var f = new Native(family, source, desc);
      try { if (source && typeof source !== 'string' && faces.length < 600) faces.push({ family: String(family), buf: source, desc: desc || {} }); } catch (e) { /* the face still loads */ }
      return f;
    }
    Face.prototype = Native.prototype;
    Face.__ms = true;
    try { global.FontFace = Face; } catch (e) { /* read-only: pictures fall back to the device's fonts */ }
  })();

  /* ---------- small DOM helpers ---------- */
  function h(tag, a, kids) {
    var n = doc.createElement(tag), k;
    if (a) for (k in a) {
      if (!Object.prototype.hasOwnProperty.call(a, k) || a[k] == null || a[k] === false) continue;
      if (k === 'class') n.className = a[k];
      else if (k === 'text') n.textContent = a[k];
      else n.setAttribute(k, a[k] === true ? '' : String(a[k]));
    }
    if (kids != null) [].concat(kids).forEach(function (c) { if (c != null && c !== false) n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    if (tag === 'button' && !n.getAttribute('type')) n.setAttribute('type', 'button');
    return n;
  }
  var ICON = {
    chev: '<path d="m6 9 6 6 6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    print: '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v6H7z"/>',
    pdf: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 13h5M10 17h5"/>',
    pics: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 5-4 3 2 3-3 3 3"/>',
    file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
    open: '<path d="M4 7h6l2 2h8v10H4z"/>',
    studio: '<path d="M5 4h9l5 5v11H5z"/><path d="M9 14h6M12 11v6"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'
  };
  function icon(name) {
    var s = doc.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.setAttribute('class', 'ms-ico ms-ico-' + name);
    s.innerHTML = ICON[name] || '';
    return s;
  }
  function store(k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; }
  }
  function fileSafe(s, fallback) {
    s = String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
    return s || fallback || 'pages';
  }
  function download(blob, name) {
    var I = global.IT;
    if (I && I.download) { I.download(blob, name, { quiet: true }); return; }
    var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  var scripts = {};
  function need(src, have) {
    if (have()) return Promise.resolve();
    if (!scripts[src]) scripts[src] = new Promise(function (res, rej) {
      var s = doc.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); };
      s.onerror = function () { delete scripts[src]; rej(new Error('A part of this maker did not load. Check your connection and try again.')); };
      doc.head.appendChild(s);
    });
    return scripts[src];
  }
  /* One page is laid out at a time: LE.mini measures in a shared off-screen area. */
  var chain = Promise.resolve();
  function lock(fn) { var p = chain.then(fn); chain = p.then(noop, noop); return p; }
  var idle = global.requestIdleCallback ? function (fn) { global.requestIdleCallback(fn, { timeout: 700 }); } : function (fn) { setTimeout(fn, 40); };

  /* ---------- photos a person chose: IndexedDB "le-mini" / "pics" ---------- */
  var pics = {
    db: null,
    open: function () {
      if (pics.db) return pics.db;
      pics.db = global.LE && global.LE.safe ? global.LE.safe.open('le-mini', 1, function (d) { if (!d.objectStoreNames.contains('pics')) d.createObjectStore('pics'); }) : new Promise(function (res, rej) {
        if (!global.indexedDB) { rej(new Error('no storage')); return; }
        var req = indexedDB.open('le-mini', 1);
        req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('pics')) req.result.createObjectStore('pics'); };
        req.onsuccess = function () { res(req.result); };
        req.onerror = function () { rej(req.error || new Error('no storage')); };
      });
      pics.db.catch(function () { pics.db = null; });
      return pics.db;
    },
    tx: function (mode, fn) {
      return pics.open().then(function (db) {
        return new Promise(function (res, rej) {
          var t, out;
          try { t = db.transaction('pics', mode); out = fn(t.objectStore('pics')); } catch (e) { pics.db = null; rej(e); return; }
          t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
          t.onerror = t.onabort = function () { rej(t.error || new Error('That photo could not be kept on this device.')); };
        });
      });
    },
    /* A browser that refuses Blobs (Safari private windows) keeps the photo as bytes; all() gives Blobs back either way. */
    put: function (key, rec) {
      var S = global.LE && global.LE.safe, write = function (v) { return pics.tx('readwrite', function (s) { s.put(v, key); }); };
      if (!S) return write(rec);
      if (S.refusesBlobs()) return S.pack(rec).then(write);
      return write(rec).catch(function () { return S.pack(rec).then(write).then(function (r) { S._refuse(); return r; }); });
    },
    del: function (key) { return pics.tx('readwrite', function (s) { s.delete(key); }); },
    all: function () {
      return pics.open().then(function (db) {
        return new Promise(function (res, rej) {
          var out = [], req = db.transaction('pics', 'readonly').objectStore('pics').openCursor();
          req.onsuccess = function () { var c = req.result; if (!c) { res(out); return; } out.push({ key: c.key, rec: global.LE && global.LE.safe ? global.LE.safe.unpack(c.value, 2) : c.value }); c.continue(); };
          req.onerror = function () { rej(req.error || new Error('no storage')); };
        });
      });
    }
  };
  /* A chosen photo, scaled so its longer side is at most 1600 px. PNG, WebP and GIF stay PNG (they may be see-through). */
  function shrinkPhoto(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, hgt = img.naturalHeight, k = Math.min(1, 1600 / Math.max(w, hgt, 1));
        var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hgt * k));
        var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var keep = /png|webp|gif|svg/i.test(file.type || '');
        c.toBlob(function (b) { if (b) res(b); else rej(new Error('That photo could not be read.')); }, keep ? 'image/png' : 'image/jpeg', 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That photo could not be opened. Try a JPG or PNG.')); };
      img.src = url;
    });
  }

  /* ---------- a page as a picture ----------
     The page's own HTML goes inside an SVG <foreignObject>, with the style rules that apply to it, its fonts and its
     pictures all inline, and that SVG is drawn to a canvas. So the browser itself sets the text: every script, every
     layout rule, exactly as on screen. If a browser refuses (the canvas comes back locked), html2canvas draws it instead. */
  function b64(buf) {
    var u = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fontMime(u8) {
    var t = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
    return t === 'wOF2' ? ['font/woff2', 'woff2'] : t === 'wOFF' ? ['font/woff', 'woff'] : t === 'OTTO' ? ['font/otf', 'opentype'] : ['font/ttf', 'truetype'];
  }
  function blobUrl(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(blob); }); }
  function grab(url, job) {
    if (!url || /^data:/i.test(url)) return Promise.resolve(url || null);
    if (!job.urls[url]) job.urls[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); }).then(blobUrl).catch(function () { return null; });
    return job.urls[url];
  }
  var URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  function inlineUrls(text, base, job) {
    if (text.indexOf('url(') < 0) return Promise.resolve(text);
    var found = {}, m;
    URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text))) if (!/^(data:|#)/i.test(m[2])) found[m[2]] = null;
    return Promise.all(Object.keys(found).map(function (u) {
      var abs; try { abs = new URL(u, base).href; } catch (e) { return null; }
      return grab(abs, job).then(function (d) { found[u] = d; });
    })).then(function () {
      return text.replace(URL_RE, function (all, q, u) { return typeof found[u] === 'string' ? 'url("' + found[u] + '")' : all; });
    });
  }
  var PSEUDO = /::?(before|after|first-line|first-letter|marker|placeholder|selection|backdrop|file-selector-button|-webkit-[a-z-]+|-moz-[a-z-]+)/g;
  var STATE = /:(hover|focus-visible|focus-within|focus|active|visited|link|checked|disabled|enabled|target)\b/g;
  /* The style rules that reach anything inside `scope` (a detached copy of the pages), in document order. */
  function rulesFor(scope) {
    var out = [];
    function hit(sel) { try { return !!scope.querySelector(sel.replace(PSEUDO, '').replace(STATE, '')); } catch (e) { return true; } }
    function walk(rules, base) {
      for (var i = 0; rules && i < rules.length; i++) {
        var r = rules[i], kind = r.constructor && r.constructor.name;
        if (r.selectorText != null && r.style) { if (hit(r.selectorText)) out.push({ text: r.cssText, base: base }); }
        else if (kind === 'CSSMediaRule') { var on = false; try { on = global.matchMedia(r.conditionText || r.media.mediaText).matches; } catch (e) { on = false; } if (on) walk(r.cssRules, base); }
        else if (kind === 'CSSSupportsRule') { var ok = true; try { ok = global.CSS.supports(r.conditionText); } catch (e) { ok = true; } if (ok) walk(r.cssRules, base); }
        else if (kind === 'CSSLayerBlockRule' || kind === 'CSSContainerRule' || kind === 'CSSScopeRule') walk(r.cssRules, base);
      }
    }
    [].forEach.call(doc.styleSheets, function (s) {
      var rules;
      if (s.disabled) return;
      try { if (s.media && s.media.mediaText && !global.matchMedia(s.media.mediaText).matches) return; rules = s.cssRules; } catch (e) { return; }
      walk(rules, s.href || doc.baseURI);
    });
    return out;
  }
  function rangeKey(s) {
    return String(s || 'U+0-10FFFF').split(',').map(function (p) {
      return p.trim().replace(/^u\+/i, '').split('-').map(function (x) { return (parseInt(x.replace(/\?/g, '0'), 16) || 0).toString(16); }).join('-');
    }).join(',');
  }
  function bare(f) { return String(f || '').replace(/^\s*["']|["']\s*$/g, '').trim().toLowerCase(); }
  /* @font-face rules for the families the pages really use: the font library's faces from their bytes, and the faces the
     site's own stylesheets declare (only those the document has loaded). */
  function fontCss(pages, job) {
    var used = {};
    pages.forEach(function (pg) {
      var all = [pg].concat([].slice.call(pg.querySelectorAll('*'))), seen = {};
      all.forEach(function (n) {
        if (n.namespaceURI === SVGNS && n.tagName !== 'text' && n.tagName !== 'tspan' && n.tagName !== 'svg') return;
        var f = getComputedStyle(n).fontFamily;
        if (seen[f]) return; seen[f] = 1;
        f.split(',').forEach(function (x) { used[bare(x)] = 1; });
      });
    });
    var out = [], jobs = [];
    faces.forEach(function (f) {
      if (!used[bare(f.family)]) return;
      if (!f.css) {
        var u8 = f.buf instanceof ArrayBuffer ? new Uint8Array(f.buf) : new Uint8Array(f.buf.buffer, f.buf.byteOffset, f.buf.byteLength), mime = fontMime(u8), d = f.desc || {};
        f.css = '@font-face{font-family:"' + f.family.replace(/"/g, '') + '";src:url(data:' + mime[0] + ';base64,' + b64(u8) + ') format("' + mime[1] + '");font-weight:' + (d.weight || '400') + ';font-style:' + (d.style || 'normal') + ';' + (d.unicodeRange ? 'unicode-range:' + d.unicodeRange + ';' : '') + (d.stretch ? 'font-stretch:' + d.stretch + ';' : '') + '}';
      }
      out.push(f.css);
    });
    var loaded = {};
    try { doc.fonts.forEach(function (f) { if (f.status === 'loaded') loaded[bare(f.family) + '|' + String(f.weight).replace(/\s+/g, ' ') + '|' + f.style + '|' + rangeKey(f.unicodeRange)] = 1; }); } catch (e) { /* no FontFaceSet */ }
    [].forEach.call(doc.styleSheets, function (s) {
      var rules; try { rules = s.cssRules; } catch (e) { return; }
      for (var i = 0; rules && i < rules.length; i++) {
        var r = rules[i];
        if (!r.style || (r.constructor && r.constructor.name) !== 'CSSFontFaceRule') continue;
        var fam = bare(r.style.getPropertyValue('font-family'));
        if (!used[fam]) continue;
        var weight = (r.style.getPropertyValue('font-weight') || '400').replace(/\s+/g, ' ').trim(), style = r.style.getPropertyValue('font-style') || 'normal', range = r.style.getPropertyValue('unicode-range');
        if (!loaded[fam + '|' + weight + '|' + style + '|' + rangeKey(range)]) continue;
        var src = /url\(\s*(['"]?)([^'")]+)\1\s*\)/.exec(r.style.getPropertyValue('src') || '');
        if (!src) continue;
        (function (famName, w, st, rg, href) {
          jobs.push(grab(href, job).then(function (d) {
            if (d) out.push('@font-face{font-family:"' + famName + '";src:url("' + d + '");font-weight:' + w + ';font-style:' + st + ';' + (rg ? 'unicode-range:' + rg + ';' : '') + '}');
          }));
        })(bare(r.style.getPropertyValue('font-family')), weight, style, range, new URL(src[2], s.href || doc.baseURI).href);
      }
    });
    return Promise.all(jobs).then(function () { return out.join('\n'); });
  }
  /* A copy of a page that keeps what cloneNode loses: the drawing on each <canvas>. */
  function copyPage(pg, asImages) {
    var copy = pg.cloneNode(true), a = pg.querySelectorAll('canvas'), b = copy.querySelectorAll('canvas');
    for (var i = 0; i < a.length && i < b.length; i++) {
      if (!asImages) { try { b[i].getContext('2d').drawImage(a[i], 0, 0); } catch (e) { /* stays blank */ } continue; }
      var im = doc.createElement('img'), cs = getComputedStyle(a[i]);
      if (a[i].className) im.className = a[i].className;
      if (a[i].id) im.id = a[i].id;
      im.setAttribute('style', (a[i].getAttribute('style') || '') + ';width:' + cs.width + ';height:' + cs.height + ';display:' + cs.display + ';');
      im.alt = '';
      try { im.src = a[i].toDataURL('image/png'); } catch (e) { /* stays blank */ }
      b[i].parentNode.replaceChild(im, b[i]);
    }
    return copy;
  }
  /* Everything one export shares: the style rules and the fonts are worked out once for all its pages. */
  function rasterJob(pages) {
    var job = { urls: {}, css: null };
    var scope = doc.createElement('div');
    pages.forEach(function (pg) { scope.appendChild(pg.cloneNode(true)); });
    var rules = rulesFor(scope);
    job.css = Promise.all(rules.map(function (r) { return inlineUrls(r.text, r.base, job); })).then(function (list) {
      return fontCss(pages, job).then(function (fonts) { return fonts + '\n' + list.join('\n'); });
    });
    return job;
  }
  var INHERIT = ['font-kerning', 'font-feature-settings', 'font-variant-ligatures', 'font-optical-sizing', 'text-rendering', '-webkit-font-smoothing', 'word-spacing', 'direction', 'font-synthesis', 'hyphens', 'tab-size', 'word-break', 'line-break', 'white-space', 'text-indent'];
  function pageSvg(pg, paper, scale, job) {
    var w = paper.w * PX, hgt = paper.h * PX, copy = copyPage(pg, true), jobs = [];
    [].forEach.call(copy.querySelectorAll('img'), function (im) {
      var src = im.getAttribute('src');
      im.removeAttribute('srcset'); im.removeAttribute('loading');
      if (src && !/^data:/i.test(src)) jobs.push(grab(new URL(src, doc.baseURI).href, job).then(function (d) { if (d) im.setAttribute('src', d); else im.removeAttribute('src'); }));
    });
    [].forEach.call(copy.querySelectorAll('image, use'), function (im) {
      var at = im.hasAttribute('href') ? 'href' : 'xlink:href', src = im.getAttribute(at);
      if (src && !/^(data:|#)/i.test(src)) jobs.push(grab(new URL(src, doc.baseURI).href, job).then(function (d) { if (d) im.setAttribute(at, d); }));
    });
    [copy].concat([].slice.call(copy.querySelectorAll('[style*="url("]'))).forEach(function (n) {
      var st = n.getAttribute('style');
      if (st && st.indexOf('url(') >= 0) jobs.push(inlineUrls(st, doc.baseURI, job).then(function (t) { n.setAttribute('style', t); }));
    });
    return Promise.all(jobs.concat(job.css)).then(function (r) {
      var wrap = doc.createElement('div'), st = doc.createElement('style'), cs = getComputedStyle(pg.parentNode || pg), inh = '';
      INHERIT.forEach(function (p) { var v = cs.getPropertyValue(p); if (v) inh += p + ':' + v + ';'; });
      wrap.setAttribute('style', 'width:' + w + 'px;height:' + hgt + 'px;margin:0;padding:0;overflow:hidden;' + inh);
      st.textContent = r[r.length - 1];
      wrap.appendChild(st); wrap.appendChild(copy);
      var xml = new XMLSerializer().serializeToString(wrap);
      var cw = Math.round(w * scale), ch = Math.round(hgt * scale);
      return { w: cw, h: ch, svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + cw + '" height="' + ch + '" viewBox="0 0 ' + w + ' ' + hgt + '"><foreignObject x="0" y="0" width="' + w + '" height="' + hgt + '">' + xml + '</foreignObject></svg>' };
    });
  }
  var WEBKIT = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent || '');
  function drawSvg(o) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var go = function () {
          try {
            var c = doc.createElement('canvas'); c.width = o.w; c.height = o.h;
            var g = c.getContext('2d');
            g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, o.w, o.h);
            g.drawImage(img, 0, 0, o.w, o.h);
            g.getImageData(0, 0, 1, 1);          /* throws when the browser has locked the canvas */
            res(c);
          } catch (e) { rej(e); }
        };
        /* Safari paints an SVG's inline fonts and pictures a moment after it reports the image as loaded. */
        var ready = img.decode ? img.decode().catch(noop) : Promise.resolve();
        ready.then(function () { return WEBKIT ? delay(160) : null; }).then(go);
      };
      img.onerror = function () { rej(new Error('The page could not be drawn.')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg);
    });
  }
  function drawOther(pg, scale, root) {
    return need(root + 'assets/vendor/html2canvas.min.js', function () { return !!global.html2canvas; }).then(function () {
      var hold = h('div', { 'aria-hidden': 'true', style: 'position:fixed;left:-100000px;top:0;pointer-events:none;' }), copy = copyPage(pg, false);
      hold.appendChild(copy); doc.body.appendChild(hold);
      var done = function () { hold.remove(); };
      return global.html2canvas(copy, { scale: scale, backgroundColor: '#FFFFFF', logging: false, useCORS: true }).then(function (c) { done(); return c; }, function (e) { done(); throw e; });
    });
  }
  /* raster(page, paper, scale, job) → Promise<canvas> */
  function raster(pg, paper, scale, job, root) {
    return pageSvg(pg, paper, scale, job).then(drawSvg).catch(function () { return drawOther(pg, scale, root); });
  }
  function canvasBlob(c, type, q) { return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res(b); else rej(new Error('This browser could not make the picture.')); }, type, q); }); }

  /* ====================================================================================================================
     mount
     ==================================================================================================================== */
  function mount(root, opts) {
    opts = opts || {};
    var M = LE.mini;
    if (!M || !root) return null;
    var id = opts.app || root.getAttribute('data-app') || '';
    var uid = ++UID, fseq = 0, info = M.app(id) || { id: id, name: id, slug: '' };
    var KEY = 'le-mini-' + id, SAVED = KEY + '-saved';
    var def = null, spec = null, tpl = '', last = null, dead = false;
    var undo = [], redo = [], lastTag = '', lastAt = 0;
    var zoom = 'fit', z = 1, drawing = false, again = null, drawTimer = 0, saveTimer = 0, drawP = Promise.resolve();
    var saved = [], folds = {}, rowsOpen = {}, binds = [], fresh = {}, customs = {}, lastSig = null, focusNext = '';
    var thumbs = {}, thumbQ = [], thumbBusy = false, thumbWait = 0, working = false;

    root.classList.add('ms');
    root.classList.toggle('is-embed', !!opts.embed);
    root.setAttribute('data-state', 'loading');
    root.setAttribute('data-tab', 'library');
    root.textContent = '';

    /* ---------- the frame ---------- */
    var statusEl = h('p', { class: 'ms-status', role: 'status', 'aria-live': 'polite' });
    var undoB = h('button', { class: 'btn ms-btn ms-undo', disabled: true, title: 'Undo (Ctrl+Z)' }, [icon('undo'), h('span', { text: 'Undo' })]);
    var redoB = h('button', { class: 'btn ms-btn ms-redo', disabled: true, title: 'Redo (Ctrl+Shift+Z)' }, [icon('redo'), h('span', { text: 'Redo' })]);
    var themeLabel = h('span', { 'data-theme-label': true, text: doc.documentElement.getAttribute('data-theme') === 'dark' ? 'Light theme' : 'Dark theme' });
    var themeB = h('button', { class: 'btn ms-btn ms-theme', 'data-theme-toggle': true }, [icon('moon'), themeLabel]);
    var addB = opts.onAdd ? h('button', { class: 'btn btn-primary ms-btn ms-addto' }, [h('span', { class: 'ms-morph', text: opts.addLabel || 'Add to design' })]) : null;

    function item(act, ico, name, sub, primary) {
      return h('button', { class: 'ms-item' + (primary ? ' is-primary' : ''), role: 'menuitem', 'data-act': act }, [h('span', { class: 'ms-item-ico' }, [icon(ico)]), h('span', { class: 'ms-item-t' }, [h('b', { text: name }), h('small', { text: sub })])]);
    }
    var picsItem = item('pictures', 'pics', 'Download pictures', 'A PNG picture of each page');
    var fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, tabindex: '-1', 'aria-hidden': 'true', class: 'ms-file' });
    var dlMenu = h('div', { class: 'ms-menu ms-menu-dl', role: 'menu', 'aria-label': 'Download and print', hidden: true }, [
      item('print', 'print', 'Print', 'Print, or save as a PDF with sharp text', true),
      item('pdf', 'pdf', 'Download PDF', 'Every page as a picture, in one PDF file'),
      picsItem,
      opts.embed ? null : item('pdfstudio', 'studio', 'Open in the PDF Studio', 'Add page numbers, merge with other files or sign'),
      h('div', { class: 'ms-menu-sep', role: 'separator' }),
      item('savefile', 'file', 'Save settings file', 'Keep or share this design. Photos are not included.'),
      item('openfile', 'open', 'Open settings file', 'Carry on from a file you saved')
    ]);
    var dlB = h('button', { class: 'btn ms-btn ms-dl' + (addB ? '' : ' btn-primary'), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, [icon('down'), h('span', { text: 'Download' }), icon('chev')]);
    var dlWrap = h('div', { class: 'ms-pop ms-pop-dl' }, [dlB, dlMenu, fileIn]);

    var moreMenu = h('div', { class: 'ms-menu ms-menu-more', role: 'menu', 'aria-label': 'More makers', hidden: true }, M.APPS.map(function (a) {
      var link = h('a', { class: 'ms-item', role: 'menuitem', href: M.root + a.slug + '/' }, [h('span', { class: 'ms-item-t' }, [h('b', { text: a.name }), h('small', { text: a.line })])]);
      if (a.id === id) link.setAttribute('aria-current', 'page');
      return link;
    }));
    var moreB = h('button', { class: 'btn ms-btn ms-more', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, [icon('grid'), h('span', { text: 'More makers' }), icon('chev')]);
    var moreWrap = h('div', { class: 'ms-pop ms-pop-more' }, [moreB, moreMenu]);
    var nameEl = h('p', { class: 'ms-name', text: info.name });

    var top = h('header', { class: 'ms-top' }, [
      h('a', { class: 'ms-brand', href: M.root, 'aria-label': 'JustEdit home' }, [h('img', { src: M.root + 'assets/icons/icon.svg', alt: '', width: '28', height: '28' })]),
      nameEl, moreWrap, h('span', { class: 'ms-grow' }), statusEl,
      h('div', { class: 'ms-acts', role: 'group', 'aria-label': 'History' }, [undoB, redoB, themeB]),
      addB, dlWrap
    ]);

    var tabs = h('nav', { class: 'ms-tabs', 'aria-label': 'Panels' }, [
      h('button', { 'data-tab': 'library', 'aria-pressed': 'true', text: 'Templates' }),
      h('button', { 'data-tab': 'settings', 'aria-pressed': 'false', text: 'Settings' })
    ]);

    var libBox = h('div', { class: 'ms-lib-box' });
    var left = h('aside', { class: 'ms-left ms-panel', 'aria-label': 'Templates and saved copies' }, [libBox]);

    var pagesBox = h('div', { class: 'ms-pages' });
    var stage = h('div', { class: 'ms-stage', id: opts.embed ? null : 'ms-stage', tabindex: '-1', 'aria-label': 'Your pages' }, [pagesBox]);
    var pageNo = h('span', { class: 'ms-pageno' });
    var paperEl = h('span', { class: 'ms-paper' });
    var noteEl = h('p', { class: 'ms-trunc', hidden: true });
    var zoomOut = h('output', { class: 'ms-zoom-v', 'aria-label': 'Zoom' });
    var zFit = h('button', { class: 'ms-zb', 'data-zoom': 'fit', 'aria-pressed': 'true', text: 'Fit width' });
    var zMinus = h('button', { class: 'ms-zb ms-zb-i', 'data-zoom': 'out', 'aria-label': 'Zoom out', title: 'Zoom out', text: '−' });
    var zPlus = h('button', { class: 'ms-zb ms-zb-i', 'data-zoom': 'in', 'aria-label': 'Zoom in', title: 'Zoom in', text: '+' });
    var zFull = h('button', { class: 'ms-zb', 'data-zoom': '1', 'aria-pressed': 'false', text: '100%' });
    var bar = h('div', { class: 'ms-bar' }, [
      h('div', { class: 'ms-bar-info' }, [pageNo, paperEl]), noteEl,
      h('div', { class: 'ms-zoom', role: 'group', 'aria-label': 'Zoom' }, [zFit, zMinus, zoomOut, zPlus, zFull])
    ]);
    var centre = h('main', { class: 'ms-centre' }, [stage, bar]);

    var setBox = h('div', { class: 'ms-controls' });
    var resetB = h('button', { class: 'btn ms-wide ms-reset', text: 'Start again from this template' });
    var aboutLink = !opts.embed && doc.getElementById('about') ? h('a', { class: 'ms-about-link', href: '#about', text: 'About this maker' }) : null;
    var right = h('aside', { class: 'ms-right ms-panel', 'aria-label': 'Settings' }, [
      setBox,
      h('footer', { class: 'ms-foot' }, [resetB, h('p', { class: 'ms-private', text: PRIVACY }), aboutLink])
    ]);
    [top, centre, tabs, left, right].forEach(function (n) { root.appendChild(n); });

    var printStyle = doc.getElementById('ms-print-style');
    if (!printStyle) { printStyle = h('style', { id: 'ms-print-style' }); doc.head.appendChild(printStyle); }

    function waitSheet(msg, bad) {
      var pp = paper0();
      pagesBox.textContent = '';
      var sh = h('div', { class: 'ms-sheet is-wait' + (bad ? ' is-bad' : '') }, [h('p', { text: msg })]);
      sh.style.width = Math.round(pp.w * PX * fitZoom(pp)) + 'px';
      sh.style.height = Math.round(pp.h * PX * fitZoom(pp)) + 'px';
      pagesBox.appendChild(sh);
    }
    function paper0() { return last ? last.paper : (spec ? M.paper(spec) : M.paper({ paper: 'a4' })); }

    /* ---------- status: plain words next to the actions ---------- */
    var statusTimer = 0;
    function say(msg, o) {
      o = o || {};
      clearTimeout(statusTimer);
      statusEl.textContent = msg || '';
      statusEl.classList.toggle('is-bad', !!o.bad);
      statusEl.classList.toggle('is-done', !!o.done);
      if (msg && !o.keep) statusTimer = setTimeout(function () { statusEl.textContent = ''; statusEl.classList.remove('is-bad', 'is-done'); }, o.bad ? 7000 : 3600);
    }
    function morph(b, text) {
      var span = b.querySelector('.ms-morph') || b, was = span.getAttribute('data-was') || span.textContent;
      span.setAttribute('data-was', was); span.textContent = text;
      clearTimeout(b._t); b._t = setTimeout(function () { span.textContent = was; }, 1500);
    }

    /* ---------- menus ---------- */
    var menus = [[dlB, dlMenu], [moreB, moreMenu]];
    function openMenu(b, m, on) {
      menus.forEach(function (p) { if (p[1] !== m || !on) { p[1].hidden = true; p[0].setAttribute('aria-expanded', 'false'); } });
      if (on) { m.hidden = false; b.setAttribute('aria-expanded', 'true'); }
    }
    function items(m) { return [].slice.call(m.querySelectorAll('.ms-item:not([disabled])')); }
    menus.forEach(function (p) {
      var b = p[0], m = p[1];
      b.addEventListener('click', function () { var on = m.hidden; openMenu(b, m, on); if (on && b.matches(':focus-visible')) { var f = items(m)[0]; if (f) f.focus(); } });
      b.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); openMenu(b, m, true); var f = items(m)[0]; if (f) f.focus(); } });
      m.addEventListener('keydown', function (e) {
        var list = items(m), i = list.indexOf(doc.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var n = list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]; if (n) n.focus(); }
        else if (e.key === 'Home' && list[0]) { e.preventDefault(); list[0].focus(); }
        else if (e.key === 'End' && list.length) { e.preventDefault(); list[list.length - 1].focus(); }
        else if (e.key === 'Tab') openMenu(b, m, false);
      });
    });
    function onDocDown(e) { menus.forEach(function (p) { if (!p[1].hidden && !p[0].parentNode.contains(e.target)) openMenu(p[0], p[1], false); }); }
    doc.addEventListener('pointerdown', onDocDown, true);

    /* ---------- spec, history, storage ---------- */
    function getAt(o, p) { for (var i = 0; i < p.length; i++) o = o == null ? undefined : o[p[i]]; return o; }
    function setAt(o, p, v) { for (var i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = v; }
    function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
    function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveTimer = 0; store(KEY, { v: 1, spec: spec, tpl: tpl }); }, 250); }
    function persistNow() { clearTimeout(saveTimer); saveTimer = 0; if (spec) store(KEY, { v: 1, spec: spec, tpl: tpl }); }
    function pushUndo(prev, tag) {
      var now = Date.now();
      if (tag && tag === lastTag && now - lastAt < 1200 && undo.length) { lastAt = now; return; }
      undo.push({ spec: prev, tpl: tpl });
      if (undo.length > 60) undo.shift();
      redo = []; lastTag = tag || ''; lastAt = now;
    }
    /* commit(next, { tag, fast, rebuild, force }): the one way the spec changes. `tag` joins a run of small changes to one
       control (typing, dragging) into a single undo step; `fast` asks for a quick draw while a slider moves. */
    function commit(next, o) {
      o = o || {};
      var prev = spec;
      next = M.clean(def, next);
      if (same(prev, next) && !o.rebuild) { focusNext = ''; if (!o.fast) schedule(false); return false; }
      if (!same(prev, next)) pushUndo(prev, o.tag);
      spec = next;
      after(o);
      return true;
    }
    function after(o) {
      o = o || {};
      var s = signature();
      if (s !== lastSig || o.rebuild) buildSettings(s); else { focusNext = ''; sync(!!o.force); }
      history();
      persist();
      schedule(!!o.fast);
    }
    function change(path, value, o) { var next = clone(spec); setAt(next, path, value); return commit(next, o); }
    function patch(p, o) { var next = clone(spec); Object.keys(p || {}).forEach(function (k) { if (Object.prototype.hasOwnProperty.call(next, k)) next[k] = clone(p[k]); }); return commit(next, o); }
    function history() { undoB.disabled = !undo.length; redoB.disabled = !redo.length; }
    function step(from, to) {
      if (!from.length || !def) return false;
      var s = from.pop();
      to.push({ spec: spec, tpl: tpl });
      spec = s.spec; tpl = s.tpl; lastTag = '';
      after({ force: true });
      markLibrary();
      return true;
    }
    function doUndo() { if (step(undo, redo)) say('Undone'); }
    function doRedo() { if (step(redo, undo)) say('Redone'); }
    undoB.addEventListener('click', doUndo);
    redoB.addEventListener('click', doRedo);
    function onKey(e) {
      if (dead || !root.isConnected) return;
      if (e.key === 'Escape') { var hit = false; menus.forEach(function (p) { if (!p[1].hidden) { openMenu(p[0], p[1], false); p[0].focus(); hit = true; } }); if (hit) e.stopPropagation(); return; }
      if (opts.embed && !root.contains(doc.activeElement)) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'z' && !e.shiftKey) { if (undo.length) { e.preventDefault(); doUndo(); } }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { if (redo.length) { e.preventDefault(); doRedo(); } }
    }
    doc.addEventListener('keydown', onKey);
    /* swap(next, template): a whole new spec (a template, a saved copy). One undo step back to what was there. */
    function swap(next, ntpl) {
      if (spec && (!same(spec, next) || ntpl !== tpl)) pushUndo(spec);
      spec = next; tpl = ntpl;
      after({ force: true, rebuild: true });
      markLibrary();
    }
    function useTemplate(tid, quiet) {
      var t = def.templates.filter(function (x) { return x.id === tid; })[0];
      if (!t) return false;
      swap(M.templateSpec(def, tid), tid);
      if (!quiet) say(t.name + ' opened. Undo brings your pages back.');
      return true;
    }
    resetB.addEventListener('click', function () {
      var tid = tpl || ((def && def.templates[0]) || {}).id;
      if (!def || !tid) return;
      var next = M.templateSpec(def, tid);
      if (same(spec, next)) { say('These pages are already the template as it started.'); return; }
      swap(next, tid);
      say('Back to the template as it started. Undo brings your changes back.');
    });

    /* ---------- drawing the pages ---------- */
    function fitZoom(pp) {
      var room = stage.clientWidth - (narrow() ? 24 : 56);
      return clamp(room / (pp.w * PX), 0.1, 1.6);
    }
    function narrow() { return !!(global.matchMedia && global.matchMedia('(max-width: 979px)').matches); }
    function layout(keep) {
      var pp = paper0(), w = pp.w * PX, hgt = pp.h * PX, ratio = stage.scrollHeight > stage.clientHeight ? stage.scrollTop / stage.scrollHeight : 0;
      z = zoom === 'fit' ? fitZoom(pp) : zoom;
      z = Math.round(z * 1000) / 1000;
      [].forEach.call(pagesBox.children, function (sh) {
        if (sh.classList.contains('is-wait')) { sh.style.width = Math.round(w * z) + 'px'; sh.style.height = Math.round(hgt * z) + 'px'; return; }
        sh.style.width = (w * z) + 'px'; sh.style.height = (hgt * z) + 'px';
        var inn = sh.firstElementChild;
        if (inn) { inn.style.width = w + 'px'; inn.style.height = hgt + 'px'; inn.style.transform = 'scale(' + z + ')'; }
      });
      zoomOut.textContent = Math.round(z * 100) + '%';
      zFit.setAttribute('aria-pressed', String(zoom === 'fit'));
      zFull.setAttribute('aria-pressed', String(zoom === 1));
      zMinus.disabled = z <= ZOOMS[0] + 0.001; zPlus.disabled = z >= ZOOMS[ZOOMS.length - 1] - 0.001;
      if (keep) stage.scrollTop = ratio * stage.scrollHeight;
      pageNow();
    }
    function setZoom(v) {
      if (v === 'in' || v === 'out') {
        var i, next = null;
        if (v === 'in') { for (i = 0; i < ZOOMS.length; i++) if (ZOOMS[i] > z + 0.005) { next = ZOOMS[i]; break; } }
        else { for (i = ZOOMS.length - 1; i >= 0; i--) if (ZOOMS[i] < z - 0.005) { next = ZOOMS[i]; break; } }
        if (next == null) return;
        zoom = next;
      } else zoom = v === 'fit' ? 'fit' : clamp(Number(v) || 1, ZOOMS[0], ZOOMS[ZOOMS.length - 1]);
      layout(true);
    }
    bar.addEventListener('click', function (e) { var b = e.target.closest('[data-zoom]'); if (b) setZoom(b.getAttribute('data-zoom')); });
    var pageRaf = 0;
    function pageNow() {
      var sheets = pagesBox.querySelectorAll('.ms-sheet:not(.is-wait)'), n = sheets.length, cur = 1;
      if (n) {
        var r = stage.getBoundingClientRect(), mid = r.top + Math.min(r.height, global.innerHeight) * 0.4;
        for (var i = 0; i < n; i++) { if (sheets[i].getBoundingClientRect().bottom > mid) { cur = i + 1; break; } cur = i + 1; }
      }
      pageNo.textContent = n ? 'Page ' + cur + ' of ' + n : '';
      return cur;
    }
    stage.addEventListener('scroll', function () { if (!pageRaf) pageRaf = requestAnimationFrame(function () { pageRaf = 0; pageNow(); }); }, { passive: true });
    var ro = global.ResizeObserver ? new ResizeObserver(function () { if (dead) return; if (zoom === 'fit') layout(true); fitThumbs(); }) : null;
    if (ro) { ro.observe(stage); ro.observe(left); }
    function onResize() { if (zoom === 'fit') layout(true); fitThumbs(); }
    if (!ro) global.addEventListener('resize', onResize);

    function schedule(fast) {
      clearTimeout(drawTimer);
      drawTimer = setTimeout(function () { drawTimer = 0; draw(fast); }, fast ? 30 : 150);
    }
    function draw(fast) {
      if (dead) return Promise.resolve();
      if (drawing) { again = { fast: !!fast }; return drawP; }
      drawing = true;
      stage.setAttribute('aria-busy', 'true');
      var s = spec;
      drawP = lock(function () { return M.render(id, s, { fast: !!fast }); }).then(show, function (e) {
        if (global.console) console.error(e);
        if (!last) waitSheet('These pages could not be drawn. Pick another template, or reload the page.', true);
        say('That could not be drawn. Undo takes you back.', { bad: true });
      }).then(function () {
        drawing = false;
        stage.removeAttribute('aria-busy');
        if (again && !dead) { var a = again; again = null; return draw(a.fast); }
        pumpThumbs();
        return null;
      });
      return drawP;
    }
    /* Waits for the pages on screen to be the pages of the current spec (every output starts here). */
    function flush() {
      if (drawTimer) { clearTimeout(drawTimer); drawTimer = 0; return draw(false).then(flush); }
      if (drawing) return drawP.then(flush);
      return Promise.resolve(last);
    }
    function show(r) {
      if (dead) return;
      var top0 = stage.scrollTop, left0 = stage.scrollLeft, frag = doc.createDocumentFragment();
      last = r;
      r.pages.forEach(function (pg, i) {
        var inn = h('div', { class: 'ms-sheet-in' }, [pg]);
        frag.appendChild(h('div', { class: 'ms-sheet', 'data-n': String(i + 1), role: 'group', 'aria-label': 'Page ' + (i + 1) + ' of ' + r.pages.length }, [inn]));
      });
      pagesBox.textContent = '';
      pagesBox.appendChild(frag);
      layout(false);
      stage.scrollTop = top0; stage.scrollLeft = left0;
      paperEl.textContent = r.paper.name + (r.paper.landscape ? ', sideways' : '') + ' · ' + trim(r.paper.w) + ' × ' + trim(r.paper.h) + ' mm';
      noteEl.hidden = !r.truncated;
      noteEl.textContent = r.truncated ? 'Showing the first ' + r.pages.length + ' pages. There is more than fits: shorten the content to see the rest.' : '';
      printStyle.textContent = '@page { size: ' + trim(r.paper.w) + 'mm ' + trim(r.paper.h) + 'mm; margin: 0; }';
      picsItem.querySelector('small').textContent = r.pages.length > 1 ? 'A zip of PNG pictures, one for each page' : 'A PNG picture of the page';
      pageNow();
      root.setAttribute('data-state', 'ready');
    }
    function trim(n) { return String(Math.round(n * 10) / 10); }

    /* ---------- library: templates and saved copies ---------- */
    var io = global.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); thumbQ.push(e.target); } });
      pumpThumbs();
    }, { root: null, rootMargin: '160px' }) : null;
    function fitThumb(box) { var inn = box.firstElementChild, w = box.clientWidth; if (inn && box._w && w) inn.style.transform = 'scale(' + (w / box._w) + ')'; }
    function fitThumbs() { [].forEach.call(left.querySelectorAll('.ms-thumb.is-in'), fitThumb); }
    function placeThumb(box, t) {
      var inn = h('span', { class: 'ms-thumb-in' }, [t.node]);
      inn.style.width = t.w + 'px'; inn.style.height = t.h + 'px';
      box.textContent = ''; box.appendChild(inn); box._w = t.w;
      box.classList.add('is-in');
      fitThumb(box);
    }
    function wantThumb(box, key, s) {
      box._key = key; box._spec = s;
      if (thumbs[key]) { placeThumb(box, thumbs[key]); return; }
      if (io) io.observe(box); else { thumbQ.push(box); pumpThumbs(); }
    }
    function pumpThumbs() {
      if (thumbBusy || dead || !thumbQ.length) return;
      if (drawing || drawTimer) { clearTimeout(thumbWait); thumbWait = setTimeout(pumpThumbs, 260); return; }
      thumbBusy = true;
      idle(function () {
        var box = thumbQ.shift();
        if (dead || !box || !box.isConnected || drawing || drawTimer) { if (box && box.isConnected && !dead) thumbQ.unshift(box); thumbBusy = false; if (!dead) { clearTimeout(thumbWait); thumbWait = setTimeout(pumpThumbs, 200); } return; }
        if (thumbs[box._key]) { placeThumb(box, thumbs[box._key]); thumbBusy = false; pumpThumbs(); return; }
        lock(function () { return M.render(id, box._spec, { thumb: true }); }).then(function (r) {
          var pg = r.pages[0];
          if (!pg || dead) return;
          pg.setAttribute('aria-hidden', 'true');
          thumbs[box._key] = { node: pg, w: r.paper.w * PX, h: r.paper.h * PX };
          if (box.isConnected) placeThumb(box, thumbs[box._key]);
        }, noop).then(function () { thumbBusy = false; pumpThumbs(); });
      });
    }
    function card(o) {
      var pp = M.paper(o.spec), thumb = h('span', { class: 'ms-thumb', 'aria-hidden': 'true' });
      thumb.style.aspectRatio = pp.w + ' / ' + pp.h;
      var pick = h('button', { class: 'ms-pick', 'data-pick': o.key }, [h('b', { text: o.name }), o.note ? h('small', { text: o.note }) : null]);
      var li = h('li', { class: 'ms-card', 'data-card': o.key }, [thumb, pick]);
      wantThumb(thumb, o.key, o.spec);
      return li;
    }
    function buildLibrary() {
      var groups = [], by = {};
      def.templates.forEach(function (t) { var g = t.group || 'Templates'; if (!by[g]) { by[g] = []; groups.push(g); } by[g].push(t); });
      libBox.textContent = '';
      groups.forEach(function (g) {
        var ul = h('ul', { class: 'ms-lib', role: 'list' });
        by[g].forEach(function (t) { ul.appendChild(card({ key: 't:' + t.id, name: t.name, note: t.note, spec: M.templateSpec(def, t.id) })); });
        libBox.appendChild(h('section', { class: 'ms-lib-sec' }, [h('h2', { class: 'ms-h', text: g }), ul]));
      });
      libBox.appendChild(savedBox);
      drawSaved();
      markLibrary();
      fitThumbs();
    }
    function markLibrary() {
      [].forEach.call(libBox.querySelectorAll('.ms-card'), function (c) { var on = c.getAttribute('data-card') === 't:' + tpl; c.classList.toggle('is-on', on); var b = c.querySelector('.ms-pick'); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    }
    var saveB = h('button', { class: 'btn ms-wide ms-save' }, [h('span', { class: 'ms-morph', text: 'Save a copy' })]);
    var savedList = h('ul', { class: 'ms-lib ms-saved', role: 'list' });
    var savedNote = h('p', { class: 'ms-empty' });
    var savedBox = h('section', { class: 'ms-lib-sec ms-lib-saved' }, [h('h2', { class: 'ms-h', text: 'Saved on this device' }), saveB, savedNote, savedList]);
    function keepSaved() { if (!store(SAVED, saved)) say('This browser could not save the copy. Its storage may be full.', { bad: true }); }
    function drawSaved(focusKey) {
      savedList.textContent = '';
      savedNote.hidden = saved.length > 0;
      savedNote.textContent = saved.length ? '' : 'Nothing saved yet. Save a copy to keep these pages and come back to them later.';
      saved.forEach(function (sv) {
        var key = 's:' + sv.id + ':' + sv.at, li = card({ key: key, name: sv.name, note: when(sv.at), spec: sv.spec });
        li.classList.add('is-saved');
        var ren = h('button', { class: 'ms-mini', 'data-ren': sv.id, text: 'Rename' }), del = h('button', { class: 'ms-mini ms-mini-del', 'data-del': sv.id, text: 'Delete' });
        li.appendChild(h('div', { class: 'ms-card-acts' }, [ren, del]));
        savedList.appendChild(li);
      });
      fitThumbs();
      fitThumbs();
      if (focusKey) { var f = savedList.querySelector(focusKey) || saveB; f.focus(); }
    }
    function when(at) { try { return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
    saveB.addEventListener('click', function () {
      if (!def) return;
      if (saved.length >= 30) { say('You can keep 30 copies. Delete one to save another.', { bad: true }); return; }
      var base = fileSafe(def.title ? def.title(spec) : info.name, info.name).slice(0, 60), name = base, n = 2;
      while (saved.some(function (x) { return x.name === name; })) name = base + ' ' + (n++);
      var sv = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: name, tpl: tpl, at: Date.now(), spec: clone(spec) };
      saved.unshift(sv);
      keepSaved(); drawSaved();
      morph(saveB, 'Saved');
      say('Copy saved on this device as “' + name + '”.', { done: true });
    });
    savedList.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var rid = b.getAttribute('data-ren'), did = b.getAttribute('data-del'), i;
      if (rid) {
        var sv = saved.filter(function (x) { return x.id === rid; })[0], li = b.closest('.ms-card'), acts = li.querySelector('.ms-card-acts');
        if (!sv) return;
        var inp = h('input', { class: 'input ms-rename', type: 'text', maxlength: '60', 'aria-label': 'Name of this copy' });
        inp.value = sv.name;
        var ok = h('button', { class: 'ms-mini', text: 'Save name' }), no = h('button', { class: 'ms-mini', text: 'Cancel' });
        var done = function (keep) { if (keep) { var v = inp.value.replace(/\s+/g, ' ').trim().slice(0, 60); if (v) { sv.name = v; keepSaved(); } } drawSaved('[data-ren="' + sv.id + '"]'); };
        ok.addEventListener('click', function (ev) { ev.stopPropagation(); done(true); });
        no.addEventListener('click', function (ev) { ev.stopPropagation(); done(false); });
        inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); done(true); } else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); done(false); } });
        acts.textContent = ''; acts.classList.add('is-edit');
        acts.appendChild(inp); acts.appendChild(ok); acts.appendChild(no);
        inp.focus(); inp.select();
        return;
      }
      if (did) {
        if (b.getAttribute('data-sure') !== '1') {
          b.setAttribute('data-sure', '1'); b.textContent = 'Yes, delete';
          clearTimeout(b._t); b._t = setTimeout(function () { if (b.isConnected) { b.removeAttribute('data-sure'); b.textContent = 'Delete'; } }, 3500);
          return;
        }
        for (i = 0; i < saved.length; i++) if (saved[i].id === did) { delete thumbs['s:' + saved[i].id + ':' + saved[i].at]; saved.splice(i, 1); break; }
        keepSaved(); drawSaved('.ms-pick');
        say('Copy deleted.');
      }
    });
    libBox.addEventListener('click', function (e) {
      var b = e.target.closest('.ms-pick'); if (!b || !def) return;
      var key = b.getAttribute('data-pick') || '';
      if (key.indexOf('t:') === 0) useTemplate(key.slice(2));
      else {
        var sid = key.split(':')[1], sv = saved.filter(function (x) { return x.id === sid; })[0];
        if (!sv) return;
        swap(M.clean(def, sv.spec), sv.tpl || tpl);
        say('“' + sv.name + '” opened. Undo brings your pages back.');
      }
      if (narrow()) { setTab('settings'); stage.scrollTop = 0; root.scrollIntoView({ block: 'start' }); }
    });

    /* ---------- settings, drawn from the app's controls ---------- */
    function vis(c, item) { if (!c || typeof c.when !== 'function') return !!c; try { return item ? !!c.when(item, spec) : !!c.when(spec); } catch (e) { return true; } }
    /* The shape of the control list. The panel is rebuilt only when this changes (a `when` flips, a row is added, a row is
       opened); otherwise the controls already on screen are just given their new values, so typing keeps its caret. */
    function signature() {
      fresh = {};
      function walk(list, path, item) {
        var out = '';
        (list || []).forEach(function (c) {
          if (!c || !c.id || !vis(c, item)) return;
          var p = path.concat(c.id);
          fresh[p.join('.')] = c;
          out += '|' + c.id + ':' + c.type + ':' + (c.label || '') + ':' + (item ? '' : c.group || '') + ':' + (c.help || '');
          if (c.options) out += JSON.stringify(c.options);
          if (c.samples) out += c.samples.join(',');
          if (c.type === 'number' || c.type === 'range') out += [c.min, c.max, c.step, c.unit].join(',');
          if (c.type === 'text' || c.type === 'lines') out += [c.rows, c.max, c.placeholder].join(',');
          if (c.type === 'rows') {
            var arr = getAt(spec, p), open = rowsOpen[p.join('.')] || [];
            arr = Array.isArray(arr) ? arr : [];
            out += '[' + arr.length + '/' + (c.max || '') + '/' + (c.addLabel || '');
            arr.forEach(function (it, i) { if (open[i]) out += '{' + i + walk(c.fields, p.concat(i), it) + '}'; });
            out += ']';
          }
        });
        return out;
      }
      return walk(M.controls(def, spec), [], null);
    }
    function ctl(key, c) { return fresh[key] || c; }
    function bind(key, node, set, opt) { var b = { key: key, path: key.split('.').map(function (x) { return /^\d+$/.test(x) ? +x : x; }), node: node, set: set, title: !!(opt && opt.title) }; binds.push(b); return b; }
    function typing(node) {
      var a = doc.activeElement;
      if (!a || !node.contains(a)) return false;
      if (a.tagName === 'TEXTAREA') return true;
      return a.tagName === 'INPUT' && /^(text|number|date|search|)$/.test(a.type || '');
    }
    function sync(force) {
      binds.forEach(function (b) {
        if (!force && !b.title && typing(b.node)) return;
        try { b.set(b.title ? getAt(spec, b.path) : getAt(spec, b.path)); } catch (e) { /* a control that cannot show a value keeps its last one */ }
      });
      Object.keys(customs).forEach(function (k) { var c = customs[k]; if (c.handle && typeof c.handle.update === 'function') { try { c.handle.update(clone(spec)); } catch (e) { /* the app's own control */ } } });
    }
    function finalDraw() { schedule(false); }
    function label(c, fid, group) {
      return group ? h('span', { class: 'ms-label', id: fid + '-l', text: c.label }) : h('label', { class: 'ms-label', for: fid, text: c.label });
    }
    function helpOf(c) { return c.help ? h('p', { class: 'ms-help', text: c.help }) : null; }
    function radios(box, pickAt) {
      box.addEventListener('keydown', function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        var all = [].slice.call(box.querySelectorAll('[role="radio"]')), i = all.indexOf(doc.activeElement); if (i < 0) return;
        e.preventDefault();
        var n = (i + d + all.length) % all.length;
        focusNext = all[n].getAttribute('data-k') || '';
        all[n].focus(); pickAt(n);
      });
    }
    function field(c, path, item) {
      var key = path.join('.'), fid = 'ms' + uid + '-' + (++fseq), kids = [], inp, set = noop;
      var wrap = h('div', { class: 'ms-field ms-f-' + c.type, 'data-f': key });
      function val() { return getAt(spec, path); }

      if (c.type === 'text' || c.type === 'lines') {
        var multi = c.type === 'lines' || c.rows > 1;
        inp = multi ? h('textarea', { class: 'textarea ms-input', id: fid, 'data-k': key, rows: String(clamp(Number(c.rows) || (c.type === 'lines' ? 4 : 2), 2, 8)), placeholder: c.placeholder || null })
          : h('input', { class: 'input ms-input', type: 'text', id: fid, 'data-k': key, placeholder: c.placeholder || null, autocomplete: 'off' });
        if (c.type === 'text' && c.max) inp.maxLength = c.max;
        if (c.type === 'lines') {
          inp.addEventListener('input', function () { change(path, inp.value.split('\n').slice(0, ctl(key, c).max || 400), { tag: key }); });
          set = function (v) { v = (Array.isArray(v) ? v : []).join('\n'); if (inp.value !== v) inp.value = v; };
        } else {
          inp.addEventListener('input', function () { change(path, inp.value, { tag: key }); });
          set = function (v) { v = v == null ? '' : String(v); if (inp.value !== v) inp.value = v; };
        }
        kids = [label(c, fid), helpOf(c), inp];
      } else if (c.type === 'number') {
        inp = h('input', { class: 'input ms-input ms-num', type: 'number', inputmode: 'decimal', id: fid, 'data-k': key, min: c.min, max: c.max, step: c.step || 1 });
        var bump = function (dir) {
          var cc = ctl(key, c), st = Number(cc.step) || 1, v = (Number(val()) || 0) + dir * st;
          v = Math.round(v / st) * st; v = Number(v.toFixed(6));
          if (cc.min != null) v = Math.max(cc.min, v); if (cc.max != null) v = Math.min(cc.max, v);
          change(path, v, { tag: key }); inp.value = String(val());
        };
        var less = h('button', { class: 'ms-stepb', 'data-k': key + ':less', 'aria-label': c.label + ': less', title: 'Less', text: '−' });
        var more = h('button', { class: 'ms-stepb', 'data-k': key + ':more', 'aria-label': c.label + ': more', title: 'More', text: '+' });
        less.addEventListener('click', function () { bump(-1); });
        more.addEventListener('click', function () { bump(1); });
        inp.addEventListener('input', function () { var v = parseFloat(inp.value); if (isFinite(v)) change(path, v, { tag: key }); });
        inp.addEventListener('change', function () { inp.value = String(val()); });
        set = function (v) { v = String(v == null ? '' : v); if (inp.value !== v) inp.value = v; };
        kids = [label(c, fid), helpOf(c), h('div', { class: 'ms-stepper' }, [less, inp, more])];
      } else if (c.type === 'range') {
        var out = h('output', { class: 'ms-out', for: fid });
        inp = h('input', { type: 'range', id: fid, 'data-k': key, min: c.min, max: c.max, step: c.step || 1 });
        var fmt = function (v) { var u = ctl(key, c).unit; return String(v) + (u ? (u === '%' || u === '°' ? u : ' ' + u) : ''); };
        inp.addEventListener('input', function () { out.textContent = fmt(+inp.value); change(path, +inp.value, { tag: key, fast: true }); });
        inp.addEventListener('change', finalDraw);
        set = function (v) { if (doc.activeElement !== inp || +inp.value !== v) inp.value = String(v); out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); };
        kids = [h('div', { class: 'ms-label-row' }, [label(c, fid), out]), helpOf(c), inp];
      } else if (c.type === 'select' && (c.options || []).length <= 4) {
        var len = 0; (c.options || []).forEach(function (o) { len += String(o[1]).length; });
        var seg = h('div', { class: 'ms-seg' + (len > 30 || ((c.options || []).length > 2 && len > 22) ? ' is-wrap' : ''), role: 'radiogroup', 'aria-labelledby': fid + '-l' });
        (c.options || []).forEach(function (o, i) {
          var b = h('button', { role: 'radio', 'aria-checked': 'false', 'data-k': key + ':' + i, text: String(o[1]) });
          b.addEventListener('click', function () { focusNext = key + ':' + i; change(path, o[0]); });
          seg.appendChild(b);
        });
        radios(seg, function (n) { change(path, c.options[n][0]); });
        set = function (v) { [].forEach.call(seg.children, function (b, i) { var on = c.options[i][0] === v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); if (!seg.querySelector('[tabindex="0"]') && seg.firstChild) seg.firstChild.tabIndex = 0; };
        kids = [label(c, fid, true), helpOf(c), seg];
      } else if (c.type === 'select' || (c.type === 'font' && (c.options || []).length > 8)) {
        inp = h('select', { class: 'select ms-input', id: fid, 'data-k': key });
        (c.options || []).forEach(function (o) { var v = Array.isArray(o) ? o : [o, o]; inp.appendChild(h('option', { value: String(v[0]), text: String(v[1]) })); });
        inp.addEventListener('change', function () { change(path, inp.value); });
        set = function (v) { inp.value = String(v); };
        kids = [label(c, fid), helpOf(c), inp];
      } else if (c.type === 'toggle') {
        inp = h('button', { class: 'ms-toggle', role: 'switch', 'aria-checked': 'false', 'data-k': key }, [h('span', { class: 'ms-knob', 'aria-hidden': 'true' }), h('span', { text: c.label })]);
        inp.addEventListener('click', function () { focusNext = key; change(path, !val()); });
        set = function (v) { inp.setAttribute('aria-checked', String(!!v)); };
        kids = [inp, helpOf(c)];
      } else if (c.type === 'color') {
        var hex = h('span', { class: 'ms-hex' }), sw = h('div', { class: 'ms-swatches' });
        inp = h('input', { type: 'color', id: fid, 'data-k': key, class: 'ms-color-in' });
        inp.addEventListener('input', function () { hex.textContent = inp.value.toUpperCase(); change(path, inp.value.toUpperCase(), { tag: key, fast: true }); });
        inp.addEventListener('change', finalDraw);
        (c.options || []).forEach(function (o, i) {
          var col = M.hex(o); if (!col) return;
          var b = h('button', { class: 'ms-sw', 'data-k': key + ':' + i, 'data-v': col, 'aria-label': 'Colour ' + col, title: col, 'aria-pressed': 'false' });
          b.style.backgroundColor = col;
          b.addEventListener('click', function () { change(path, col); });
          sw.appendChild(b);
        });
        set = function (v) { v = M.hex(v) || '#000000'; inp.value = v.toLowerCase(); hex.textContent = v; [].forEach.call(sw.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); }); };
        kids = [label(c, fid), helpOf(c), h('div', { class: 'ms-color' }, [inp, hex, sw.children.length ? sw : null])];
      } else if (c.type === 'font') {
        var fonts = h('div', { class: 'ms-fonts', role: 'radiogroup', 'aria-labelledby': fid + '-l' });
        (c.options || []).forEach(function (o, i) {
          var fam = String(Array.isArray(o) ? o[0] : o), b = h('button', { role: 'radio', 'aria-checked': 'false', 'data-k': key + ':' + i, 'data-v': fam, text: String(Array.isArray(o) ? o[1] : o) });
          b.style.fontFamily = '"' + fam.replace(/"/g, '') + '", var(--font)';
          M.font(fam, 400);
          b.addEventListener('click', function () { focusNext = key + ':' + i; change(path, fam); });
          fonts.appendChild(b);
        });
        radios(fonts, function (n) { change(path, fonts.children[n].getAttribute('data-v')); });
        set = function (v) { [].forEach.call(fonts.children, function (b) { var on = b.getAttribute('data-v') === v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); if (!fonts.querySelector('[tabindex="0"]') && fonts.firstChild) fonts.firstChild.tabIndex = 0; };
        kids = [label(c, fid, true), helpOf(c), fonts];
      } else if (c.type === 'image') {
        var pic = h('img', { class: 'ms-img-pic', alt: '' }), state = h('span', { class: 'ms-img-state' });
        var pickB = h('button', { class: 'btn ms-btn', 'data-k': key + ':choose', text: 'Choose a photo' });
        var dropB = h('button', { class: 'btn ms-btn', 'data-k': key + ':remove', text: 'Remove' });
        var file = h('input', { type: 'file', accept: 'image/*', hidden: true, tabindex: '-1', 'aria-hidden': 'true' });
        var tiles = h('div', { class: 'ms-img-tiles', role: 'group', 'aria-label': 'Sample photos' });
        pickB.addEventListener('click', function () { file.click(); });
        file.addEventListener('change', function () {
          var f = file.files && file.files[0]; file.value = '';
          if (!f) return;
          state.textContent = 'Reading the photo';
          shrinkPhoto(f).then(function (blob) {
            var k = 'pic:' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
            M.images.set(k, URL.createObjectURL(blob));
            pics.put(k, { app: id, blob: blob, at: Date.now() }).catch(function () { say('This browser could not keep the photo, so it will be gone after a reload.', { bad: true }); });
            focusNext = key + ':choose';
            change(path, k);
          }, function (e) { set(val()); say((e && e.message) || 'That did not work. Try again.', { bad: true }); });
        });
        dropB.addEventListener('click', function () { focusNext = key + ':choose'; change(path, ''); });
        (c.samples || []).forEach(function (name, i) {
          if (!/^[a-z0-9-]{1,40}$/.test(name)) return;
          var b = h('button', { class: 'ms-img-tile', 'data-k': key + ':s' + i, 'data-v': 'sample:' + name, 'aria-label': 'Sample photo ' + (i + 1), title: 'Sample photo ' + (i + 1), 'aria-pressed': 'false' }, [h('img', { src: M.root + 'assets/photos/collage/' + name + '.jpg', alt: '', loading: 'lazy', decoding: 'async' })]);
          b.addEventListener('click', function () { change(path, 'sample:' + name); });
          tiles.appendChild(b);
        });
        set = function (v) {
          var url = v ? M.images.url(v) : null;
          if (url) pic.src = url; else pic.removeAttribute('src');
          pic.hidden = !url; dropB.hidden = !v;
          state.textContent = !v ? 'No photo yet' : /^sample:/.test(v) ? 'A sample photo' : url ? 'Your photo, kept on this device' : 'This photo is not on this device. Choose it again.';
          [].forEach.call(tiles.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
        };
        kids = [label(c, fid, true), helpOf(c), h('div', { class: 'ms-img-cur' }, [pic, state]), h('div', { class: 'ms-img-acts', role: 'group', 'aria-labelledby': fid + '-l' }, [pickB, dropB, file]), tiles.children.length ? tiles : null];
      } else if (c.type === 'date') {
        inp = h('input', { class: 'input ms-input', type: 'date', id: fid, 'data-k': key });
        inp.addEventListener('input', function () { if (inp.value === '' || M.date(inp.value)) change(path, inp.value, { tag: key }); });
        set = function (v) { v = v || ''; if (inp.value !== v) inp.value = v; };
        kids = [label(c, fid), helpOf(c), inp];
      } else if (c.type === 'seed') {
        inp = h('button', { class: 'btn ms-wide', 'data-k': key, text: c.label });
        inp.addEventListener('click', function () { focusNext = key; change(path, 1 + Math.floor(Math.random() * 999999)); });
        kids = [inp, helpOf(c)];
      } else if (c.type === 'action') {
        inp = h('button', { class: 'btn ms-wide', 'data-k': key, text: c.label });
        inp.addEventListener('click', function () {
          var cc = ctl(key, c), p = null;
          try { p = typeof cc.run === 'function' ? cc.run(clone(spec)) : null; } catch (e) { if (global.console) console.error(e); }
          focusNext = key;
          if (p && typeof p === 'object') patch(p);
        });
        kids = [inp, helpOf(c)];
      } else if (c.type === 'rows') {
        kids = [label(c, fid, true), helpOf(c), rowsOf(c, path, fid)];
      } else if (c.type === 'custom' && !item) {
        var had = customs[c.id], host = had ? had.host : h('div', { class: 'ms-custom' });
        if (!had) {
          had = customs[c.id] = { host: host, handle: null };
          try {
            had.handle = c.mount(host, {
              spec: function () { return clone(spec); },
              set: function (p, final) { patch(p, { tag: 'custom:' + c.id, fast: final === false }); if (final !== false) finalDraw(); }
            }) || null;
          } catch (e) { if (global.console) console.error(e); }
        }
        had.live = true;
        kids = [c.label ? h('span', { class: 'ms-label', text: c.label }) : null, helpOf(c), host];
      } else return null;
      kids.forEach(function (k) { if (k) wrap.appendChild(k); });
      if (set !== noop) bind(key, wrap, set);
      return wrap;
    }
    function rowTitle(c, it, i) {
      var t = '';
      try { t = typeof c.itemLabel === 'function' ? c.itemLabel(it, i) : ''; } catch (e) { t = ''; }
      return String(t || (c.label || 'Row') + ' ' + (i + 1)).slice(0, 120);
    }
    function rowsOf(c, path, fid) {
      var pk = path.join('.'), list = getAt(spec, path), open = rowsOpen[pk] || (rowsOpen[pk] = []);
      list = Array.isArray(list) ? list : [];
      open.length = list.length;
      var full = c.max != null && list.length >= c.max;
      var box = h('div', { class: 'ms-rows', role: 'group', 'aria-labelledby': fid + '-l' });
      function op(fn, focus) {
        var next = clone(spec), arr = getAt(next, path);
        if (!Array.isArray(arr)) return;
        fn(arr, open);
        focusNext = focus;
        commit(next, { rebuild: true });
      }
      list.forEach(function (it, i) {
        var rk = pk + '.' + i, on = !!open[i], title = h('span', { class: 'ms-row-t' });
        var head = h('button', { class: 'ms-row-h', 'aria-expanded': String(on), 'data-k': rk + ':head' }, [icon('chev'), title]);
        var row = h('div', { class: 'ms-row' + (on ? ' is-open' : ''), 'data-row': rk }, [head]);
        head.addEventListener('click', function () { open[i] = !open[i]; focusNext = rk + ':head'; buildSettings(); });
        bind(rk, head, function (v) { title.textContent = rowTitle(ctl(pk, c), v || {}, i); }, { title: true });
        if (on) {
          var body = h('div', { class: 'ms-row-b' });
          (c.fields || []).forEach(function (f) { if (!f || f.type === 'custom' || !vis(f, it)) return; var n = field(f, path.concat(i, f.id), it); if (n) body.appendChild(n); });
          var act = function (text, k, off, fn) { var b = h('button', { class: 'ms-mini', 'data-k': rk + ':' + k, disabled: !!off, text: text }); b.addEventListener('click', fn); return b; };
          body.appendChild(h('div', { class: 'ms-row-acts', role: 'group', 'aria-label': 'This row' }, [
            act('Move up', 'up', i === 0, function () { op(function (arr, o) { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); o.splice(i - 1, 0, o.splice(i, 1)[0]); }, pk + '.' + (i - 1) + ':up'); }),
            act('Move down', 'down', i === list.length - 1, function () { op(function (arr, o) { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); o.splice(i + 1, 0, o.splice(i, 1)[0]); }, pk + '.' + (i + 1) + ':down'); }),
            act('Duplicate', 'dup', full, function () { op(function (arr, o) { arr.splice(i + 1, 0, clone(arr[i])); o.splice(i + 1, 0, true); }, pk + '.' + (i + 1) + ':head'); }),
            act('Remove', 'del', false, function () { op(function (arr, o) { arr.splice(i, 1); o.splice(i, 1); }, list.length > 1 ? pk + '.' + Math.min(i, list.length - 2) + ':head' : pk + ':add'); })
          ]));
          row.appendChild(body);
        }
        box.appendChild(row);
      });
      var add = h('button', { class: 'btn ms-wide ms-add', 'data-k': pk + ':add', disabled: full, text: c.addLabel || 'Add a row' });
      add.addEventListener('click', function () { op(function (arr, o) { arr.push(clone(ctl(pk, c).blank || {})); o[arr.length - 1] = true; }, pk + '.' + list.length + ':first'); });
      box.appendChild(add);
      if (full) box.appendChild(h('p', { class: 'ms-help', text: 'That is the most this list can hold (' + c.max + ').' }));
      return box;
    }
    function buildSettings(sig) {
      var act = doc.activeElement, keepK = focusNext || (act && setBox.contains(act) ? act.getAttribute('data-k') : ''), a = null, b = null, top0 = right.scrollTop;
      if (!focusNext && act && setBox.contains(act) && act.selectionStart != null) { try { a = act.selectionStart; b = act.selectionEnd; } catch (e) { a = null; } }
      focusNext = '';
      lastSig = sig || signature();
      binds = []; fseq = 0;
      Object.keys(customs).forEach(function (k) { customs[k].live = false; });
      var groups = [], by = {};
      M.controls(def, spec).forEach(function (c) {
        if (!c || !c.id || !vis(c, null)) return;
        var node = field(c, [c.id], null);
        if (!node) return;
        var g = c.group || 'Settings';
        if (!by[g]) { by[g] = []; groups.push(g); }
        by[g].push(node);
      });
      var frag = doc.createDocumentFragment();
      groups.forEach(function (g, i) {
        if (folds[g] == null) folds[g] = i === 0;
        var bid = 'ms' + uid + '-g' + i, body = h('div', { class: 'ms-fold-b', id: bid }, by[g]);
        var head = h('button', { class: 'ms-fold-h', 'aria-expanded': String(!!folds[g]), 'aria-controls': bid, 'data-k': 'fold:' + g }, [h('span', { text: g }), icon('chev')]);
        body.hidden = !folds[g];
        head.addEventListener('click', function () { folds[g] = !folds[g]; head.setAttribute('aria-expanded', String(folds[g])); body.hidden = !folds[g]; sec.classList.toggle('is-open', folds[g]); });
        var sec = h('section', { class: 'ms-fold' + (folds[g] ? ' is-open' : '') }, [h('h2', { class: 'ms-fold-t' }, [head]), body]);
        frag.appendChild(sec);
      });
      Object.keys(customs).forEach(function (k) { var c = customs[k]; if (c.live) return; if (c.handle && typeof c.handle.destroy === 'function') { try { c.handle.destroy(); } catch (e) { /* the app's own control */ } } delete customs[k]; });
      setBox.textContent = '';
      setBox.appendChild(frag);
      sync(true);
      right.scrollTop = top0;
      if (keepK) {
        var t = null;
        if (/:first$/.test(keepK)) { var row = setBox.querySelector('[data-row="' + keepK.replace(/:first$/, '') + '"]'); t = row && (row.querySelector('.ms-row-b input, .ms-row-b textarea, .ms-row-b select') || row.querySelector('.ms-row-h')); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); }
        else { [].some.call(setBox.querySelectorAll('[data-k]'), function (n) { if (n.getAttribute('data-k') === keepK) { t = n; return true; } return false; }); }
        if (t && t.disabled) { var r2 = t.closest('.ms-row'); t = r2 ? r2.querySelector('.ms-row-h') : null; }
        if (t) { t.focus({ preventScroll: !/:first$/.test(keepK) }); if (a != null && t.setSelectionRange) { try { t.setSelectionRange(a, b); } catch (e) { /* not a text box */ } } }
      }
    }

    /* ---------- phone tabs ---------- */
    function setTab(t) {
      root.setAttribute('data-tab', t);
      [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tab') === t)); });
      if (t === 'library') { fitThumbs(); pumpThumbs(); }
    }
    tabs.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) setTab(b.getAttribute('data-tab')); });

    /* ---------- outputs ---------- */
    function title() { var t = ''; try { t = def.title ? def.title(spec) : ''; } catch (e) { t = ''; } return fileSafe(t, info.name); }
    function busy(on) {
      working = on;
      root.classList.toggle('is-working', on);
      [].forEach.call(dlMenu.querySelectorAll('.ms-item'), function (b) { b.disabled = on; });
      if (addB) addB.disabled = on;
    }
    function run(job, done) {
      if (working || !def) return Promise.resolve(false);
      busy(true);
      return flush().then(job).then(function (v) { busy(false); if (done) say(done, { done: true }); return v; }, function (e) {
        busy(false);
        if (global.console) console.error(e);
        say(e && e.message && e.message.length < 140 ? e.message : 'That did not work. Try again.', { bad: true });
        return false;
      });
    }
    function eachPage(fn) {
      var pages = last.pages, job = rasterJob(pages), p = Promise.resolve();
      pages.forEach(function (pg, i) {
        p = p.then(function () { say('Preparing page ' + (i + 1) + ' of ' + pages.length, { keep: true }); return delay(0); })
          .then(function () { return raster(pg, last.paper, DPI / 96, job, M.root); })
          .then(function (cv) { return fn(cv, i, pg); });
      });
      return p;
    }
    function makePdf() {
      return need(M.root + 'assets/vendor/pdf-lib.min.js', function () { return !!global.PDFLib; }).then(function () { return global.PDFLib.PDFDocument.create(); }).then(function (pdf) {
        var pp = last.paper, w = pp.w * 72 / 25.4, hgt = pp.h * 72 / 25.4;
        pdf.setTitle(title()); pdf.setCreator('JustEdit'); pdf.setProducer('JustEdit');
        return eachPage(function (cv) {
          return canvasBlob(cv, 'image/jpeg', 0.94).then(function (b) { return b.arrayBuffer(); }).then(function (buf) { return pdf.embedJpg(buf); })
            .then(function (im) { pdf.addPage([w, hgt]).drawImage(im, { x: 0, y: 0, width: w, height: hgt }); });
        }).then(function () { say('Putting the PDF together', { keep: true }); return pdf.save(); });
      }).then(function (bytes) { return new Blob([bytes], { type: 'application/pdf' }); });
    }
    function makePictures() {
      var out = [], n = last.pages.length, base = title();
      return eachPage(function (cv, i) {
        return canvasBlob(cv, 'image/png').then(function (b) { out.push({ name: n > 1 ? base + ' page ' + (i < 9 && n > 9 ? '0' : '') + (i + 1) + '.png' : base + '.png', blob: b }); });
      }).then(function () { return out; });
    }
    function printBox(on) {
      var old = doc.getElementById('ms-printbox');
      if (old) old.remove();
      if (!on || !last) return null;
      var box = h('div', { id: 'ms-printbox', class: 'ms-printbox', 'aria-hidden': 'true' });
      last.pages.forEach(function (pg) { box.appendChild(copyPage(pg, false)); });
      doc.body.appendChild(box);
      return box;
    }
    function onBeforePrint() { if (!dead && root.isConnected && last) printBox(true); }
    function onAfterPrint() { printBox(false); }
    global.addEventListener('beforeprint', onBeforePrint);
    global.addEventListener('afterprint', onAfterPrint);
    function doPrint() {
      return run(function () {
        var box = printBox(true), imgs = [].slice.call(box.querySelectorAll('img'));
        return Promise.race([Promise.all(imgs.map(function (im) { return im.complete ? null : (im.decode ? im.decode().catch(noop) : null); })), delay(2500)]).then(function () {
          say('The print window is open. Choose your printer, or “Save as PDF”.', { keep: true });
          return delay(30);
        }).then(function () { global.print(); return true; });
      }).then(function (ok) { if (ok) say(''); return ok; });
    }
    function doPdf() { return run(function () { return makePdf().then(function (blob) { download(blob, title() + '.pdf'); return blob; }); }, 'Saved to Downloads'); }
    function doPictures() {
      return run(function () {
        return makePictures().then(function (list) {
          if (list.length === 1) { download(list[0].blob, list[0].name); return list; }
          return need(M.root + 'assets/vendor/jszip.min.js', function () { return !!global.JSZip; }).then(function () {
            say('Packing the pictures', { keep: true });
            var zip = new global.JSZip();
            list.forEach(function (f) { zip.file(f.name, f.blob, { compression: 'STORE' }); });
            return zip.generateAsync({ type: 'blob' });
          }).then(function (blob) { download(blob, title() + '.zip'); return list; });
        });
      }, 'Saved to Downloads');
    }
    function fileData() { return { kind: 'lemini', app: id, v: 1, spec: clone(spec) }; }
    function doSaveFile() {
      if (!def) return;
      download(new Blob([JSON.stringify(fileData(), null, 1)], { type: 'application/json' }), title() + '.json');
      say('Saved to Downloads. Photos are not in the file.', { done: true });
    }
    function openData(data) {
      if (!data || typeof data !== 'object' || data.kind !== 'lemini' || !data.spec || typeof data.spec !== 'object') throw new Error('That is not a JustEdit settings file.');
      if (data.app !== id) { var other = M.app(String(data.app || '')); throw new Error(other ? 'That file is for the ' + other.name + '. Open it there.' : 'That file is for another maker.'); }
      commit(M.clean(def, data.spec), { rebuild: true, force: true });
      say('Settings opened. Undo brings your pages back.', { done: true });
      return true;
    }
    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0]; fileIn.value = '';
      if (!f || !def) return;
      if (f.size > 4e6) { say('That file is too big to be a settings file.', { bad: true }); return; }
      f.text().then(function (t) { openData(JSON.parse(t)); }).catch(function (e) { say(e && /maker|settings file/.test((e && e.message) || '') ? e.message : 'That file could not be read. Pick a settings file saved from here.', { bad: true }); });
    });
    /* The PDF Studio reads one record on arrival (the same hand-off the convert tools use): IndexedDB "localeditor" / "kv" /
       "handoff", then pdf-studio/?from=convert. No engine file is loaded here for it. */
    function toPdfStudio() {
      return run(function () {
        return makePdf().then(function (blob) {
          var kv = global.LE && global.LE.safe && global.LE.safe.kv;
          if (kv) return kv.set('handoff', { blob: blob, meta: { name: title() + '.pdf' }, at: Date.now() }).catch(function () { throw new Error('The pages could not be passed on. Download the PDF and open it in the PDF Studio.'); });
          return new Promise(function (res, rej) {
            if (!global.indexedDB) { rej(new Error('This browser cannot pass the pages on. Download the PDF and open it in the PDF Studio.')); return; }
            var req = indexedDB.open('localeditor', 1);
            req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
            req.onerror = function () { rej(new Error('The pages could not be passed on. Download the PDF and open it in the PDF Studio.')); };
            req.onsuccess = function () {
              try {
                var db = req.result, t = db.transaction('kv', 'readwrite');
                t.objectStore('kv').put({ blob: blob, meta: { name: title() + '.pdf' }, at: Date.now() }, 'handoff');
                t.oncomplete = function () { db.close(); res(true); };
                t.onerror = function () { rej(new Error('The pages could not be passed on. Download the PDF and open it in the PDF Studio.')); };
              } catch (e) { rej(new Error('The pages could not be passed on. Download the PDF and open it in the PDF Studio.')); }
            };
          });
        }).then(function () {
          try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the studio still reads the record */ }
          persistNow();
          say('Opening the PDF Studio', { keep: true });
          global.location.assign(M.root + 'pdf-studio/?from=convert');
          return true;
        });
      });
    }
    dlMenu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      var act = b.getAttribute('data-act');
      openMenu(dlB, dlMenu, false); dlB.focus();
      if (act === 'print') doPrint();
      else if (act === 'pdf') doPdf();
      else if (act === 'pictures') doPictures();
      else if (act === 'pdfstudio') toPdfStudio();
      else if (act === 'savefile') doSaveFile();
      else if (act === 'openfile') fileIn.click();
    });
    function picture(n, scale) {
      return flush().then(function () {
        var pg = last.pages[clamp((n || 1) - 1, 0, last.pages.length - 1)];
        return raster(pg, last.paper, scale || DPI / 96, rasterJob([pg]), M.root);
      });
    }
    if (addB) addB.addEventListener('click', function () {
      var n = pageNow();
      run(function () {
        say('Preparing the page', { keep: true });
        return picture(n).then(function (cv) {
          say('');
          opts.onAdd(cv, { app: id, name: title(), page: n, pages: last.pages.length, paper: clone(last.paper), spec: clone(spec), template: tpl });
          return true;
        });
      });
    });

    /* ---------- start ---------- */
    function restorePics() {
      var raw = '';
      try { raw = (localStorage.getItem(KEY) || '') + (localStorage.getItem(SAVED) || ''); } catch (e) { raw = ''; }
      return pics.all().then(function (list) {
        list.forEach(function (x) {
          if (!x.rec || x.rec.app !== id || !x.rec.blob) return;
          if (raw.indexOf('"' + x.key + '"') < 0) { pics.del(x.key).catch(noop); return; }
          if (!M.images.url(x.key)) M.images.set(x.key, URL.createObjectURL(x.rec.blob));
        });
      }).catch(noop);
    }
    waitSheet('Getting your pages ready');
    var ready = Promise.all([M.load(id), restorePics()]).then(function (r) {
      if (dead) return null;
      def = r[0];
      if (def.name && !M.app(id)) nameEl.textContent = def.name;
      saved = (store(SAVED) || []).filter(function (x) { return x && x.id && x.name && x.spec; }).slice(0, 30);
      var kept = store(KEY), q = opts.embed ? null : new URLSearchParams(global.location.search), want = q && q.get('template');
      var first = (def.templates[0] || {}).id || '';
      if (opts.spec) { spec = M.clean(def, opts.spec); tpl = opts.template || first; }
      else if (want && def.templates.some(function (t) { return t.id === want; })) {
        spec = M.templateSpec(def, want); tpl = want;
        if (kept && kept.spec) undo.push({ spec: M.clean(def, kept.spec), tpl: kept.tpl || first });
        try { q.delete('template'); var qs = q.toString(); global.history.replaceState(null, '', global.location.pathname + (qs ? '?' + qs : '') + global.location.hash); } catch (e) { /* the link stays as it is */ }
      } else if (kept && kept.spec && typeof kept.spec === 'object') { spec = M.clean(def, kept.spec); tpl = def.templates.some(function (t) { return t.id === kept.tpl; }) ? kept.tpl : first; setTab('settings'); }
      else { spec = first ? M.templateSpec(def, first) : M.clean(def, null); tpl = first; }
      buildLibrary();
      buildSettings();
      history();
      persist();
      return draw(false);
    }).then(function () { return api; });
    ready.catch(function (e) {
      if (global.console) console.error(e);
      root.setAttribute('data-state', 'error');
      waitSheet('This maker did not load. Check your connection, then reload the page.', true);
    });

    var api = {
      ready: ready,
      state: function () {
        return { app: id, spec: clone(spec), template: tpl, pages: last ? last.pages.length : 0, paper: last ? clone(last.paper) : null, truncated: !!(last && last.truncated), zoom: z, zoomMode: zoom === 'fit' ? 'fit' : 'fixed',
          page: pageNow(), canUndo: undo.length > 0, canRedo: redo.length > 0, saved: saved.map(function (x) { return { id: x.id, name: x.name }; }), tab: root.getAttribute('data-tab'), busy: working };
      },
      set: function (p) { if (!def) return ready.then(function () { return api.set(p); }); patch(p, { force: true }); return flush().then(function () { return clone(spec); }); },
      setTemplate: function (tid) { if (!def) return ready.then(function () { return api.setTemplate(tid); }); useTemplate(tid, true); return flush().then(function () { return clone(spec); }); },
      undo: doUndo, redo: doRedo, zoom: setZoom, flush: flush,
      pdf: function () { return flush().then(makePdf).then(function (b) { say(''); return b; }); },
      picture: picture,
      file: fileData, openFile: openData,
      destroy: function () {
        dead = true;
        persistNow();
        clearTimeout(drawTimer); clearTimeout(statusTimer); clearTimeout(thumbWait);
        doc.removeEventListener('keydown', onKey); doc.removeEventListener('pointerdown', onDocDown, true);
        global.removeEventListener('beforeprint', onBeforePrint); global.removeEventListener('afterprint', onAfterPrint); global.removeEventListener('resize', onResize);
        if (io) io.disconnect(); if (ro) ro.disconnect();
        Object.keys(customs).forEach(function (k) { var c = customs[k]; if (c.handle && typeof c.handle.destroy === 'function') { try { c.handle.destroy(); } catch (e) { /* the app's own control */ } } });
        printBox(false);
        root.textContent = '';
      }
    };
    global.addEventListener('pagehide', persistNow);
    return api;
  }

  global.LEMiniStudio = { mount: mount };
  var page = doc.getElementById('ms');
  if (page && page.getAttribute('data-app')) global.LEMiniLab = mount(page, {});
})(window);

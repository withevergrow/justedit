/* JustEdit Design Studio: Maps (docs/MAPS.md). Elements › Maps and the "Map" panel (Edit map): find a place, pan and zoom a
   live preview, pick one of 25 themes, a shape, pins and what to show, then "Add to design" draws the view at twice its
   placed size into a picture layer with a frame shape (the studio's mask, so the shape can change later) and the map's
   settings in layer.geomap, so "Edit map" opens the same view again.
   Nothing goes online before the one question (LE.stock consent, localStorage le-online-libs). MapLibre GL JS (BSD-3) and
   its stylesheet load only when a map is first shown; tiles come from OpenFreeMap, a typed place goes to Nominatim (1 request
   a second at most, only when the person presses Search; Photon if Nominatim fails). Map data (c) OpenStreetMap contributors. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels;
  if (!LE || !P || P._mapsReady) return;
  P._mapsReady = true;
  var G = LE.geomap;
  var M = LE.modules;
  var VENDOR = '../assets/vendor/maplibre/';
  var NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  var PHOTON = 'https://photon.komoot.io/api/';
  var FONTS = ['Inter', 'Roboto', 'Nunito', 'Quicksand', 'Fredoka', 'Comfortaa', 'Chewy', 'Lobster', 'Pacifico', 'Caveat', 'Kalam', 'Permanent Marker',
    'Playfair Display', 'Lora', 'Libre Baskerville', 'Merriweather', 'Cinzel', 'UnifrakturMaguntia', 'Creepster', 'Bangers', 'Righteous', 'Audiowide',
    'Oswald', 'Space Mono', 'IBM Plex Mono'];
  var SHOW = [['labels', 'Labels'], ['roads', 'Roads'], ['buildings', 'Buildings'], ['water', 'Water'], ['parks', 'Parks and green'], ['pois', 'Places of interest']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  var SVG = function (p) { return '<svg class="sx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var IC = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    locate: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="7"/>',
    north: '<path d="m12 3 5 16-5-3.5L7 19z"/>', pin: '<path d="M12 21c-4-5.5-7-9-7-12a7 7 0 0 1 14 0c0 3-3 6.5-7 12z"/><circle cx="12" cy="9" r="2.4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', map: '<path d="m3 6 6-2.5 6 2.5 6-2.5v14.5L15 21l-6-2.5L3 21z"/><path d="M9 3.5v15M15 6v15"/>'
  };
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------- Online consent: the studio's one question (le-stock.js), worded for maps ---------- */
  function consent() { try { var v = JSON.parse(localStorage.getItem('le-online-libs') || 'null'); return v === 'allow' || v === 'deny' ? v : ''; } catch (e) { return ''; } }
  function askCard(c, host, onDone) {
    var draw = function () {
      var S = window.LEStudioStock;
      if (S && S.consentCard) return S.consentCard(c, host, { kind: 'map', onDone: onDone });
      /* (the gallery did not load: the same card, same key) */
      var card = c.h('<section class="lsg-consent gm-consent" role="group" aria-label="Show real maps"><h4>Show real maps?</h4><p></p><p class="lsg-fine gm-odbl">Map data comes from OpenStreetMap volunteers. You can use your map in anything you make. The small “© OpenStreetMap” credit must stay visible on it. Read the <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap terms</a> and the <a href="https://openfreemap.org/tos/" target="_blank" rel="noopener noreferrer">OpenFreeMap terms</a>.</p><div class="lsg-consent-acts"><button type="button" class="btn btn-secondary btn-sm" data-consent="allow">Allow</button><button type="button" class="btn btn-ghost btn-sm" data-consent="deny">Not now</button></div><p class="lsg-fine">We ask once. Change it any time in Settings.</p></section>');
      card.querySelector('p').textContent = MAP_WORDS;
      [].forEach.call(card.querySelectorAll('[data-consent]'), function (b) {
        b.onclick = function () {
          var v = b.getAttribute('data-consent');
          try { localStorage.setItem('le-online-libs', JSON.stringify(v)); window.dispatchEvent(new CustomEvent('le-online-libs', { detail: { value: v } })); } catch (e) {}
          card.remove();
          onDone(v);
        };
      });
      host.appendChild(card);
      return card;
    };
    var wait = M && M.need ? M.need('stockui').catch(function () {}) : Promise.resolve();
    return wait.then(function () { return host.isConnected ? draw() : null; });
  }
  var MAP_WORDS = 'To draw a real map, the area you look at is downloaded as map tiles from OpenFreeMap (OpenStreetMap data), and a place you search for is sent to OpenStreetMap’s place search (Nominatim). The same switch lets photo searches you type reach Openverse. Nothing else leaves this device.';

  /* ---------- MapLibre, on demand ---------- */
  var libJob = null;
  function lib() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (!libJob) {
      if (!document.querySelector('link[data-le-maplibre]')) {
        var ln = document.createElement('link');
        ln.rel = 'stylesheet'; ln.href = VENDOR + 'maplibre-gl.css'; ln.setAttribute('data-le-maplibre', '');
        document.head.appendChild(ln);
      }
      libJob = LE.lazy(VENDOR + 'maplibre-gl.js').then(function () { if (!window.maplibregl) throw new Error('maplibre'); return window.maplibregl; });
      libJob.catch(function () { libJob = null; });
    }
    return libJob;
  }
  function webgl() { try { var cv = document.createElement('canvas'); return !!(cv.getContext('webgl2') || cv.getContext('webgl')); } catch (e) { return false; } }
  /* The label font, before the map draws a glyph (MapLibre draws every glyph on this device with that font). */
  var fontJobs = {};
  function loadFont(f) {
    if (!f) return Promise.resolve();
    if (!fontJobs[f]) {
      fontJobs[f] = (M && M.need ? M.need('fontlib') : Promise.resolve()).then(function () {
        if (!LE.fonts || !LE.fonts.load) return null;
        return LE.fonts.load(f, { weights: [400, 700] });
      }).then(function () { return document.fonts && document.fonts.load ? Promise.all([document.fonts.load('400 24px "' + f + '"'), document.fonts.load('700 24px "' + f + '"')]) : null; })
        .catch(function () { return null; });
      /* a slow font never holds the map up for long */
      fontJobs[f] = Promise.race([fontJobs[f], new Promise(function (r) { setTimeout(r, 4000); })]);
    }
    return fontJobs[f];
  }
  function addImage(map, id) {
    if (!id || map.hasImage(id)) return;
    var im = G.image(id);
    if (im) { try { map.addImage(id, { width: im.width, height: im.height, data: im.data }, { pixelRatio: im.pixelRatio }); } catch (e) { /* already there */ } }
  }

  /* ---------- State of the open maker ---------- */
  function fresh() {
    return { theme: 'original', show: { labels: true, roads: true, buildings: true, water: true, parks: true, pois: true }, font: '', aspect: 'square', shape: 'ellipse',
      pins: [], pinStyle: 'classic', join: false, credit: true, center: [-0.1276, 51.5072], zoom: 12, bearing: 0, place: 'London', vw: 0, editId: null, brand: null,
      colors: null, thick: 1, bg: false, pageAr: 1 };
  }
  var ST = fresh();
  var live = null;   /* { map, host, stage, ... } of the preview on screen */
  var pending = null;   /* a theme picked on the Elements home row */

  function fontOf() { var t = G.theme(ST.theme); return ST.font || (t && t.font) || 'Inter'; }
  function styleNow() {
    var pinCol = G.palette(ST.theme, ST.brand, ST.colors).pin;
    var pinsGeo = G.pinsGeo(ST.pins, pinCol);
    return G.style(ST.theme, { show: ST.show, font: fontOf(), brand: ST.brand, colors: ST.colors, thick: ST.thick, pinColor: pinCol, pins: pinsGeo, route: ST.join && ST.pins.length > 1 ? G.routeLine(ST.pins) : null });
  }
  /* The page background as a map (le-studio-bgkeep.js keeps what an element was when it became the background):
     the maker then draws at the page's proportions and Update redraws the background, one undo step. */
  var BG = '@background';
  function bgMapOf(c) { var d = c.doc && c.doc(), b = d && d.background; return b && b.type === 'image' && b.from && b.from.layer && b.from.layer.geomap ? b.from.layer : null; }
  function aspectOf(id) { if (ST.bg) return ST.pageAr || 1; var a = G.ASPECTS.filter(function (x) { return x[0] === id; })[0]; return a ? a[2] : 1; }
  function hexColors(c) {
    var out = [];
    (c.docColors ? c.docColors() : []).forEach(function (x) { if (/^#[0-9a-f]{6}$/i.test(x)) out.push(x.toUpperCase()); else if (/^#[0-9a-f]{3}$/i.test(x)) out.push(('#' + x[1] + x[1] + x[2] + x[2] + x[3] + x[3]).toUpperCase()); });
    var bk = c.S && c.S.brand;
    if (bk && Array.isArray(bk.colors)) bk.colors.forEach(function (x) { var v = typeof x === 'string' ? x : x && x.hex; if (/^#[0-9a-f]{6}$/i.test(v || '')) out.push(v.toUpperCase()); });
    return out.filter(function (x, i) { return out.indexOf(x) === i; }).slice(0, 6);
  }

  /* ---------- Place search (explicit, throttled, cached) ---------- */
  var lastAsk = 0, cache = {};
  function geocode(q) {
    var key = q.toLowerCase();
    if (cache[key]) return Promise.resolve(cache[key]);
    var wait = Math.max(0, 1100 - (Date.now() - lastAsk));
    return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
      lastAsk = Date.now();
      var lang = (navigator.language || 'en').slice(0, 12);
      return fetch(NOMINATIM + '?format=jsonv2&limit=6&q=' + encodeURIComponent(q) + '&accept-language=' + encodeURIComponent(lang), { headers: { Accept: 'application/json' }, referrerPolicy: 'strict-origin-when-cross-origin' })
        .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .then(function (list) {
          return (Array.isArray(list) ? list : []).map(function (x) {
            var bb = (x.boundingbox || []).map(Number);
            return { name: String(x.display_name || x.name || '').slice(0, 200), short: String(x.name || x.display_name || '').split(',')[0].slice(0, 80), lat: +x.lat, lng: +x.lon,
              bbox: bb.length === 4 && bb.every(isFinite) ? [bb[2], bb[0], bb[3], bb[1]] : null, kind: String(x.type || x.category || '') };
          }).filter(function (x) { return isFinite(x.lat) && isFinite(x.lng); });
        })
        .catch(function () {
          return fetch(PHOTON + '?limit=6&q=' + encodeURIComponent(q)).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (j) {
            return ((j && j.features) || []).map(function (f) {
              var pr = f.properties || {}, co = (f.geometry && f.geometry.coordinates) || [];
              var parts = [pr.name, pr.city, pr.state, pr.country].filter(Boolean);
              var ex = Array.isArray(pr.extent) && pr.extent.length === 4 ? [pr.extent[0], pr.extent[3], pr.extent[2], pr.extent[1]] : null;
              return { name: parts.join(', ').slice(0, 200), short: String(pr.name || parts[0] || '').slice(0, 80), lat: +co[1], lng: +co[0], bbox: ex, kind: String(pr.osm_value || '') };
            }).filter(function (x) { return isFinite(x.lat) && isFinite(x.lng); });
          });
        });
    }).then(function (res) { cache[key] = res; return res; });
  }

  /* ---------- The maker ---------- */
  function destroy() {
    if (!live) return;
    try { if (live.ro) live.ro.disconnect(); } catch (e) {}
    clearInterval(live.watch);
    try { if (live.map) live.map.remove(); } catch (e2) {}
    live = null;
  }
  function open(c, host, opts) {
    opts = opts || {};
    destroy();
    var bgMode = (opts.edit === BG || opts.background === true) && !!c.S.project;
    var editL = bgMode ? bgMapOf(c) : opts.edit ? c.L(opts.edit) : null;
    if (bgMode && !editL && (ST.editId || ST.bg)) ST = fresh();
    if (editL && editL.geomap) {
      var gm = editL.geomap;
      ST = fresh();
      ST.editId = bgMode ? BG : editL.id;
      ST.colors = G.colorsOf(gm.colors);
      ST.thick = G.thickOf(gm.thick) || 1;
      ST.theme = G.theme(gm.theme) ? gm.theme : 'original';
      ST.show = Object.assign({}, ST.show, gm.show || {});
      ST.font = gm.font || '';
      ST.aspect = gm.aspect || 'square';
      ST.shape = editL.mask && editL.mask !== 'none' ? editL.mask : 'none';
      ST.pins = (gm.pins || []).map(function (q) { return Object.assign({}, q); });
      ST.pinStyle = ST.pins[0] ? ST.pins[0].style : 'none';
      ST.join = !!gm.join;
      ST.center = [gm.lng, gm.lat]; ST.zoom = gm.zoom; ST.bearing = gm.bearing || 0; ST.vw = gm.vw || 0;
      ST.place = gm.place || '';
      ST.brand = gm.brand || null;
      ST.credit = false;
    } else if (ST.editId || (ST.bg && !bgMode)) { var keep = ST; ST = fresh(); ST.theme = keep.theme; if (!keep.bg) { ST.shape = keep.shape; ST.aspect = keep.aspect; } }
    if (pending) { ST.theme = pending; pending = null; }
    if (opts.theme && G.theme(opts.theme)) ST.theme = opts.theme;
    if (ST.theme === 'brand' && !ST.brand) ST.brand = hexColors(c);
    ST.bg = bgMode;
    if (bgMode) { var pd = c.doc(); ST.pageAr = Math.max(0.2, Math.min(5, pd.width / Math.max(1, pd.height))); ST.shape = 'none'; }

    var root = c.h('<div class="gm" data-gm-mode="' + (ST.editId ? 'edit' : 'add') + '"' + (bgMode ? ' data-gm-target="background"' : '') + '></div>');
    if (bgMode) root.appendChild(c.h('<p class="sx-note gm-bgnote" role="note">' + (ST.editId ? 'This map is the page background. Change it here, then press Update background.' : 'Pick a place and a look. The map will fill the page as its background.') + '</p>'));
    host.appendChild(root);
    var form = c.h('<form class="gm-find" role="search" data-pk-noswipe><label class="gm-q">' + SVG(IC.search) + '<input type="search" class="sx-input" name="q" placeholder="Search a place" aria-label="Search a place, then press Enter" autocomplete="off" enterkeyhint="search"></label><button type="submit" class="btn btn-secondary gm-go">Search</button></form>');
    root.appendChild(form);
    var input = form.querySelector('input');
    if (ST.place && ST.editId) input.value = ST.place;
    var results = c.h('<div class="gm-results" role="list" aria-label="Places" hidden></div>');
    root.appendChild(results);
    var status = c.h('<p class="gm-status sx-note" role="status" aria-live="polite"></p>');
    root.appendChild(status);

    var stage = c.h('<div class="gm-stage" data-pk-noswipe><div class="gm-art" aria-hidden="true"></div><div class="gm-map" role="application" aria-label="Map preview: drag to move, scroll or pinch to zoom"></div></div>');
    root.appendChild(stage);
    var mapEl = stage.querySelector('.gm-map'), art = stage.querySelector('.gm-art');
    var tools = c.h('<div class="gm-tools" role="toolbar" aria-label="Map view">' +
      '<button type="button" class="sx-tb gm-zin" aria-label="Zoom in" title="Zoom in">' + SVG(IC.plus) + '</button>' +
      '<button type="button" class="sx-tb gm-zout" aria-label="Zoom out" title="Zoom out">' + SVG(IC.minus) + '</button>' +
      '<button type="button" class="sx-tb gm-north" aria-label="Point north up" title="Point north up">' + SVG(IC.north) + '</button>' +
      '<button type="button" class="sx-tb has-text gm-me" aria-label="Go to my location" title="Go to my location (asks the browser)">' + SVG(IC.locate) + '<span>My location</span></button>' +
      '<button type="button" class="sx-tb has-text gm-drop" aria-label="Put a pin at the centre" title="Put a pin at the centre of the map">' + SVG(IC.pin) + '<span>Pin centre</span></button></div>');
    root.appendChild(tools);
    var credit = c.h('<p class="gm-attr"><a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> · Data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></p>');
    root.appendChild(credit);
    root.appendChild(c.h('<p class="gm-attr gm-odbl">Map data comes from OpenStreetMap volunteers. You can use your map in anything you make. The small “© OpenStreetMap” credit must stay visible on it. Read the <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap terms</a> and the <a href="https://openfreemap.org/tos/" target="_blank" rel="noopener noreferrer">OpenFreeMap terms</a>.</p>'));
    var gate = c.h('<div class="gm-gate"></div>');
    root.appendChild(gate);

    /* geolocation: only where the page may ask (Permissions-Policy) and the browser has it */
    var fp = document.permissionsPolicy || document.featurePolicy;
    var geoOk = !!navigator.geolocation && !(fp && fp.allowsFeature && !fp.allowsFeature('geolocation'));
    if (!geoOk) tools.querySelector('.gm-me').hidden = true;

    /* Shape, size, theme, what to show, pins, credit */
    var secs = c.h('<div class="gm-secs"></div>');
    root.appendChild(secs);
    function section(title, cls, help) { var s = c.ui.section(title); s.classList.add('gm-sec'); if (cls) s.classList.add(cls); if (help) s.setAttribute('data-le-help', help); secs.appendChild(s); return s.querySelector('.sx-sec-body'); }

    /* Editing a map that is already made: its colours come first (one tap away); a new map starts with the themes. */
    var colorsBody = ST.editId ? section('Colours', 'gm-sec-colors', 'maps.colors') : null;
    var themeBody = section('Theme', 'gm-sec-theme', 'maps.theme');
    var themeGrid = c.h('<div class="gm-themes" role="radiogroup" aria-label="Map theme"></div>');
    themeBody.appendChild(themeGrid);
    function drawThemes() {
      themeGrid.innerHTML = '';
      G.themes().forEach(function (t) {
        var b = c.h('<button type="button" class="gm-theme" role="radio" data-theme="' + t.id + '" aria-checked="' + (t.id === ST.theme) + '" title="' + esc(t.name) + '"><span class="gm-theme-art">' + G.thumb(t.id, t.brand ? (ST.brand || hexColors(c)) : null) + '</span><span class="gm-theme-n">' + esc(t.name) + '</span></button>');
        b.onclick = function () { setTheme(t.id); };
        themeGrid.appendChild(b);
      });
    }
    drawThemes();

    /* Colours by part, ready-made sets and road thickness (le-studio-maps-colors.js). */
    var colorsUi = null;
    if (window.LEStudioMapColors) {
      colorsUi = window.LEStudioMapColors.section(c, colorsBody || section('Colours', 'gm-sec-colors', 'maps.colors'), {
        G: G, state: function () { return ST; }, designColors: function () { return hexColors(c); },
        change: function (colors, thick) { ST.colors = G.colorsOf(colors); ST.thick = G.thickOf(thick) || 1; art.innerHTML = G.thumb(ST.theme, ST.brand, ST.colors); syncPins(); restyle(true); }
      });
    }

    var shapeBody = section('Shape', 'gm-sec-shape', 'maps.shape');
    var shapeGrid = c.h('<div class="gm-shapes" role="radiogroup" aria-label="Map shape"></div>');
    shapeBody.appendChild(shapeGrid);
    G.SHAPES.forEach(function (s) {
      var sp = s[0] === 'none' ? null : c.shapeSpec(s[0]);
      if (s[0] !== 'none' && !sp) return;
      var d = sp && sp.path ? safePath(sp, 40, 40) : 'M4 4H36V36H4Z';
      var b = c.h('<button type="button" class="gm-shape" role="radio" data-shape="' + s[0] + '" aria-checked="' + (ST.shape === s[0]) + '" aria-label="' + esc(s[1]) + '" title="' + esc(s[1]) + '"><svg viewBox="-2 -2 44 44" aria-hidden="true"><path d="' + esc(d) + '"/></svg></button>');
      b.onclick = function () { ST.shape = s[0]; mark(shapeGrid, '[data-shape]', 'data-shape', s[0]); clip(); };
      shapeGrid.appendChild(b);
    });
    var aspectRow = c.ui.seg(G.ASPECTS.map(function (a) { return [a[0], a[1]]; }), ST.aspect, function (v) { ST.aspect = v; sizeStage(); });
    aspectRow.classList.add('gm-aspect');
    aspectRow.setAttribute('aria-label', 'Map proportions');
    shapeBody.appendChild(aspectRow);
    if (bgMode) shapeBody.parentNode.hidden = true;   /* the background has the page's own shape */

    var pinBody = section('Pins', 'gm-sec-pins');
    var pinRow = c.h('<div class="gm-pins" role="radiogroup" aria-label="Pin style"></div>');
    pinBody.appendChild(pinRow);
    [['none', 'No pin']].concat(G.PINS).forEach(function (pn) {
      var col = G.palette(ST.theme, ST.brand, ST.colors).pin;
      var b = c.h('<button type="button" class="gm-pin" role="radio" data-pin="' + pn[0] + '" aria-checked="' + (ST.pinStyle === pn[0]) + '" aria-label="' + esc(pn[1]) + '" title="' + esc(pn[1]) + '">' + (pn[0] === 'none' ? SVG(IC.x) : G.pinSvg(pn[0], col)) + '</button>');
      b.onclick = function () {
        ST.pinStyle = pn[0];
        mark(pinRow, '[data-pin]', 'data-pin', pn[0]);
        if (pn[0] === 'none') ST.pins = [];
        else { ST.pins.forEach(function (q) { q.style = pn[0]; }); if (!ST.pins.length) ST.pins.push({ lng: ST.center[0], lat: ST.center[1], style: pn[0] }); }
        restyle(); syncPins();
      };
      pinRow.appendChild(b);
    });
    var pinNote = c.h('<p class="sx-note gm-pin-note"></p>');
    pinBody.appendChild(pinNote);
    var joinT = c.ui.toggle('Join the pins with a line', ST.join, function (v) { ST.join = v; restyle(); }, 'A dotted trip line from pin to pin');
    joinT.classList.add('gm-join');
    pinBody.appendChild(joinT);
    var clearB = c.h('<button type="button" class="btn btn-ghost btn-sm gm-clear">Remove the pins</button>');
    clearB.onclick = function () { ST.pins = []; restyle(); syncPins(); };
    pinBody.appendChild(clearB);
    function syncPins() {
      var n = ST.pins.length;
      pinNote.textContent = n ? (n === 1 ? 'One pin. Search another place or press Pin centre to add more.' : n + ' pins.') : 'Search a place to pin it, or press Pin centre.';
      joinT.hidden = n < 2;
      clearB.hidden = !n;
      var col = G.palette(ST.theme, ST.brand, ST.colors).pin;
      [].forEach.call(pinRow.querySelectorAll('[data-pin]'), function (b) { var id = b.getAttribute('data-pin'); if (id !== 'none') b.innerHTML = G.pinSvg(id, col); });
    }
    syncPins();

    var showBody = section('Show', 'gm-sec-show');
    SHOW.forEach(function (s) {
      var t = c.ui.toggle(s[1], ST.show[s[0]] !== false, function (v) { ST.show[s[0]] = v; restyle(); });
      t.setAttribute('data-show', s[0]);
      showBody.appendChild(t);
    });
    var fontRow = c.h('<label class="gm-font"><span>Label font</span><select class="sx-input" aria-label="Label font"></select></label>');
    var sel = fontRow.querySelector('select');
    function fillFonts() {
      var th = G.theme(ST.theme);
      sel.innerHTML = '';
      var o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'The theme’s font (' + (th ? th.font : 'Inter') + ')'; sel.appendChild(o0);
      FONTS.forEach(function (f) { var o = document.createElement('option'); o.value = f; o.textContent = f; sel.appendChild(o); });
      sel.value = ST.font || '';
    }
    fillFonts();
    sel.onchange = function () { ST.font = sel.value; restyle(); };
    showBody.appendChild(fontRow);

    if (!ST.editId) {
      var crBody = section('Credit', 'gm-sec-credit', 'maps.credit');
      var crT = c.ui.toggle('Add the credit line under the map', ST.credit, function (v) { ST.credit = v; }, 'OpenStreetMap’s licence asks for “© OpenStreetMap contributors” where the map is shown. It is also kept in Credits.');
      crT.classList.add('gm-credit');
      crBody.appendChild(crT);
    }

    var foot = c.h('<div class="pk-footer gm-foot"></div>');
    var addB = c.h('<button type="button" class="btn btn-primary is-primary gm-add" disabled><span>' + (bgMode ? (ST.editId ? 'Update background' : 'Set as background') : ST.editId ? 'Update map' : 'Add to design') + '</span></button>');
    foot.appendChild(addB);
    /* A new map can also go straight to the page background. */
    var bgB = null;
    if (!ST.editId && !bgMode) {
      bgB = c.h('<button type="button" class="btn btn-ghost gm-asbg" disabled><span>Set as background</span></button>');
      foot.appendChild(bgB);
    }
    root.appendChild(foot);

    function mark(box, q, attr, v) { [].forEach.call(box.querySelectorAll(q), function (b) { b.setAttribute('aria-checked', String(b.getAttribute(attr) === v)); }); }
    function sizeStage() {
      var r = aspectOf(ST.aspect);
      stage.style.aspectRatio = String(Math.round(r * 1000) / 1000);
      if (bgMode) stage.style.maxWidth = 'calc(52vh * ' + (Math.round(r * 1000) / 1000) + ')';   /* a tall page: the preview stays on screen */
      clip();
      if (live && live.map) requestAnimationFrame(function () { if (live && live.map) live.map.resize(); });
    }
    function clip() {
      var w = stage.clientWidth, hh = stage.clientHeight;
      if (!w || !hh || ST.shape === 'none') { stage.style.clipPath = ''; stage.classList.toggle('is-shaped', false); return; }
      var sp = c.shapeSpec(ST.shape);
      var d = sp && sp.path ? safePath(sp, w, hh) : '';
      stage.style.clipPath = d ? 'path("' + d + '")' : '';
      stage.classList.toggle('is-shaped', !!d);
    }
    function setTheme(id) {
      if (!G.theme(id)) return;
      ST.theme = id;
      ST.colors = null;   /* a theme is a fresh look: colours picked by hand go back to the theme's */
      if (colorsUi) colorsUi.sync();
      if (id === 'brand') ST.brand = hexColors(c);
      mark(themeGrid, '[data-theme]', 'data-theme', id);
      art.innerHTML = G.thumb(id, ST.brand, ST.colors);
      fillFonts();
      syncPins();
      restyle();
    }
    /* soft: only colours or widths changed. The style is compared with the one on screen, so the tiles already here stay
       (nothing is downloaded again, and it works offline for the area already loaded). */
    function restyle(soft) {
      if (!live || !live.map) { art.innerHTML = G.thumb(ST.theme, ST.brand, ST.colors); return; }
      var mine = live;
      loadFont(fontOf()).then(function () { if (live === mine && mine.map) mine.map.setStyle(styleNow(), { diff: soft === true }); });
    }
    art.innerHTML = G.thumb(ST.theme, ST.brand, ST.colors);
    sizeStage();

    /* the view */
    tools.querySelector('.gm-zin').onclick = function () { if (live && live.map) live.map.zoomIn(); };
    tools.querySelector('.gm-zout').onclick = function () { if (live && live.map) live.map.zoomOut(); };
    tools.querySelector('.gm-north').onclick = function () { if (live && live.map) live.map.easeTo({ bearing: 0, pitch: 0, duration: reduced() ? 0 : 300 }); };
    tools.querySelector('.gm-drop').onclick = function () {
      if (!live || !live.map) return;
      var ce = live.map.getCenter();
      if (ST.pinStyle === 'none') { ST.pinStyle = 'classic'; mark(pinRow, '[data-pin]', 'data-pin', 'classic'); }
      ST.pins.push({ lng: ce.lng, lat: ce.lat, style: ST.pinStyle });
      ST.pins = ST.pins.slice(-20);
      restyle(); syncPins();
    };
    tools.querySelector('.gm-me').onclick = function () {
      if (!live || !live.map) return;
      var me = tools.querySelector('.gm-me'), nope = function (err) {
        me.disabled = false;
        status.textContent = err && err.code === 1 ? 'The browser did not share your location. Search a place instead.' : 'Your location could not be found. Search a place instead.';
      };
      status.textContent = 'Asking the browser for your location…';
      me.disabled = true;
      try {
        navigator.geolocation.getCurrentPosition(function (pos) {
          me.disabled = false;
          var ll = [pos.coords.longitude, pos.coords.latitude];
          if (live && live.map) live.map.jumpTo({ center: ll, zoom: 15 });
          ST.place = 'My location';
          status.textContent = 'Showing where you are. Your location stays on this device; only the map tiles around it are downloaded.';
        }, nope, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
      } catch (e) { nope(null); }
    };
    tools.hidden = true;

    function pick(r) {
      results.hidden = true;
      ST.place = r.short || r.name;
      input.value = r.short || r.name;
      if (live && live.map) {
        var dur = reduced() ? 0 : 700;
        if (r.bbox && Math.abs(r.bbox[2] - r.bbox[0]) < 60) live.map.fitBounds([[r.bbox[0], r.bbox[1]], [r.bbox[2], r.bbox[3]]], { padding: 24, maxZoom: 16, duration: dur });
        else live.map.flyTo({ center: [r.lng, r.lat], zoom: 13, duration: dur });
      } else { ST.center = [r.lng, r.lat]; ST.zoom = 13; }
      if (ST.pinStyle !== 'none') {
        var q = { lng: r.lng, lat: r.lat, style: ST.pinStyle };
        if (ST.pins.length <= 1) ST.pins = [q]; else ST.pins.push(q);
        restyle(); syncPins();
      }
      status.textContent = 'Showing ' + (r.short || r.name) + '.';
    }
    form.onsubmit = function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) return;
      if (consent() !== 'allow') { status.textContent = 'Allow online maps first: the place you type is sent to OpenStreetMap’s search.'; ask(); return; }
      status.textContent = 'Searching…';
      results.hidden = true;
      var found = geocode(q), gb = form.querySelector('button');
      if (LE.fb && gb) LE.fb.busy(gb, found.then(function () {}, function () {}), { label: 'Searching' });
      if (live) { busyMap(true); found.then(function () { busyMap(false); }, function () { busyMap(false); }); }
      found.then(function (list) {
        if (!root.isConnected) return;
        results.innerHTML = '';
        if (!list.length) { status.textContent = 'No place called “' + q + '” was found. Try a city, a street or a landmark.'; return; }
        status.textContent = list.length + ' places found.';
        list.forEach(function (r) {
          var b = c.h('<button type="button" class="gm-hit" role="listitem"><b></b><small></small></button>');
          b.querySelector('b').textContent = r.short || r.name;
          b.querySelector('small').textContent = r.name;
          b.onclick = function () { pick(r); };
          results.appendChild(b);
        });
        results.hidden = false;
        if (list.length === 1) pick(list[0]);
      }, function () { if (root.isConnected) status.textContent = 'Place search is not answering. Check your connection, or move the map by hand.'; });
    };

    /* the wave over the map while it opens, its tiles arrive or it is being drawn (docs/FEEDBACK.md) */
    function busyMap(on) { if (LE.fb) LE.fb.work(mapEl, on); }
    function start() {
      gate.innerHTML = '';
      if (!webgl()) { gate.appendChild(c.h('<p class="sx-note gm-nogl" role="note">This browser has 3D drawing (WebGL) turned off, so it cannot draw maps. Try another browser, or turn hardware acceleration on.</p>')); return; }
      stage.setAttribute('aria-busy', 'true');
      busyMap(true);
      Promise.all([lib(), loadFont(fontOf())]).then(function (r) {
        if (!root.isConnected) return;
        var ml = r[0];
        var z = ST.zoom;
        var w = mapEl.clientWidth || 320;
        if (ST.vw && w) z = ST.zoom + Math.log(w / ST.vw) / Math.LN2;   /* the same area as when it was made, at this width */
        var map = new ml.Map({ container: mapEl, style: styleNow(), center: ST.center, zoom: z, bearing: ST.bearing, attributionControl: false, fadeDuration: 0, dragRotate: false, pitchWithRotate: false,
          maxZoom: 19, canvasContextAttributes: { preserveDrawingBuffer: true } });
        if (map.touchZoomRotate && map.touchZoomRotate.disableRotation) map.touchZoomRotate.disableRotation();
        map.on('styleimagemissing', function (e) { addImage(map, e.id); });
        map.on('moveend', function () { var ce = map.getCenter(); ST.center = [ce.lng, ce.lat]; ST.zoom = map.getZoom(); ST.bearing = map.getBearing(); ST.vw = mapEl.clientWidth; });
        map.on('sourcedataloading', function () { busyMap(true); });
        map.on('idle', function () { busyMap(!!adding); });
        map.once('load', function () { stage.removeAttribute('aria-busy'); stage.classList.add('is-live'); addB.disabled = false; if (bgB) bgB.disabled = false; });
        map.on('error', function (e) { if (e && e.error && /Failed to fetch|NetworkError|40\d|50\d/.test(String(e.error.message || e.error))) status.textContent = 'Some map tiles did not download. Check your connection.'; });
        live = { map: map, host: root, stage: stage };
        /* The preview got wider or narrower after it was made (the panel settled, the phone turned): the same area stays in view. */
        var lastW = w;
        live.ro = window.ResizeObserver ? new ResizeObserver(function () {
          clip();
          try {
            map.resize();
            var nw = mapEl.clientWidth;
            if (nw && lastW && Math.abs(nw - lastW) > 0.5) map.jumpTo({ zoom: map.getZoom() + Math.log(nw / lastW) / Math.LN2 });
            if (nw) lastW = nw;
          } catch (er) { /* the map is going away */ }
        }) : null;
        if (live.ro) live.ro.observe(stage);
        live.watch = setInterval(function () { if (!root.isConnected) destroy(); }, 1500);
        tools.hidden = false;
      }, function () {
        stage.removeAttribute('aria-busy');
        busyMap(false);
        gate.appendChild(c.h('<p class="sx-note" role="note">The map drawing library did not download. Check your connection and open Maps again.</p>'));
      });
    }
    function ask() {
      if (gate.querySelector('.lsg-consent')) return;
      askCard(c, gate, function (v) { if (v === 'allow') { status.textContent = ''; start(); } else status.textContent = 'Maps stay off. Turn online maps on any time in Settings › Online photo libraries.'; });
    }
    if (consent() === 'allow') start(); else ask();

    var adding = false;
    function go(btn, asBg) {
      if (!live || !live.map || btn.disabled) return;
      [addB, bgB].forEach(function (b) { if (b) b.disabled = true; });
      btn.setAttribute('aria-busy', 'true');
      var was = btn.querySelector('span').textContent;
      btn.querySelector('span').textContent = 'Drawing the map…';
      adding = true;
      busyMap(true);
      /* starting the big map keeps a slow phone busy for seconds: the wait is painted first */
      new Promise(function (res) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(res, 0); }); }); setTimeout(res, 200); }).then(function () { return asBg ? placeBg(c) : place(c); }).then(null, function (err) {
        c.toast((err && err.message) || 'The map could not be drawn. Try again.');
      }).then(function () { adding = false; busyMap(false); [addB, bgB].forEach(function (b) { if (b && b.isConnected) b.disabled = false; }); if (btn.isConnected) { btn.removeAttribute('aria-busy'); btn.querySelector('span').textContent = bgMode && ST.editId === BG ? 'Update background' : was; } });
    }
    addB.onclick = function () { go(addB, bgMode); };
    if (bgB) bgB.onclick = function () { go(bgB, true); };
  }
  /* A shape's outline at w × h (the studio's own shapes), for the preview's clip and the picker. */
  function safePath(sp, w, h) {
    try {
      var d = sp.path(w, h, { radius: Math.min(w, h) * 0.12 });
      return typeof d === 'string' && /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.eE+-]+$/.test(d) ? d : '';
    } catch (e) { return ''; }
  }

  /* ---------- Drawing the view big, then placing it ---------- */
  function snapshot(longPx) {
    var m0 = live && live.map;
    if (!m0) return Promise.reject(new Error('There is no map to add yet.'));
    var el = m0.getContainer();
    var w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return Promise.reject(new Error('The map is not on screen.'));
    var ratio = Math.max(1, Math.min(longPx / Math.max(w, h), 4096 / Math.max(w, h)));
    var box = document.createElement('div');
    box.className = 'gm-offscreen';
    box.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + w + 'px;height:' + h + 'px;pointer-events:none;opacity:0';
    document.body.appendChild(box);
    var ml = window.maplibregl;
    var map = new ml.Map({ container: box, style: styleNow(), center: m0.getCenter(), zoom: m0.getZoom(), bearing: m0.getBearing(), pitch: m0.getPitch(), interactive: false,
      attributionControl: false, fadeDuration: 0, pixelRatio: ratio, canvasContextAttributes: { preserveDrawingBuffer: true } });
    map.on('styleimagemissing', function (e) { addImage(map, e.id); });
    return new Promise(function (resolve, reject) {
      var done = false;
      function grab() {
        if (done) return;
        done = true;
        clearTimeout(t);
        try {
          map.redraw && map.redraw();
          map.getCanvas().toBlob(function (b) {
            try { map.remove(); } catch (e) {}
            box.remove();
            if (b) resolve({ blob: b, w: w, h: h }); else reject(new Error('The map picture could not be made.'));
          }, 'image/png');
        } catch (e) { try { map.remove(); } catch (e2) {} box.remove(); reject(e); }
      }
      var t = setTimeout(grab, 25000);   /* tiles that never come: take what is drawn */
      map.once('load', function () { map.once('idle', grab); });
      map.on('error', function () {});
    });
  }
  function metaNow() {
    var map0 = live.map, ce = map0.getCenter();
    return { lat: ce.lat, lng: ce.lng, zoom: map0.getZoom(), bearing: map0.getBearing(), theme: ST.theme, aspect: ST.aspect, vw: map0.getContainer().clientWidth,
      show: ST.show, font: ST.font || undefined, place: ST.place || undefined, pins: ST.pins, join: ST.join, brand: ST.theme === 'brand' ? ST.brand : undefined,
      colors: ST.colors || undefined, thick: ST.thick !== 1 ? ST.thick : undefined };
  }
  /* The map as the page background: drawn at the page's proportions (when the maker is on the background) or cut to cover
     it, in one undo step. What it was drawn from stays with the background (background.from), so Edit map opens it again. */
  function placeBg(c) {
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    var d = c.doc(), W = d.width, H = d.height;
    var small = !!(window.matchMedia && window.matchMedia('(max-width: 760px), (pointer: coarse)').matches);
    var target = Math.round(Math.min(small ? 2560 : 4096, Math.max(800, 2 * Math.max(W, H))));
    var meta = metaNow();
    var name = ('Map' + (ST.place ? ' · ' + ST.place : '')).slice(0, 40);
    var wasEdit = ST.editId === BG;
    /* one credit line is enough: a page that already carries it gets no second one */
    var hasCredit = (d.layers || []).some(function (x) { return x.type === 'text' && /OpenStreetMap/i.test(String(x.text || '')); });
    var withCredit = !wasEdit && ST.credit && !hasCredit;
    return snapshot(target).then(function (shot) {
      var file = new File([shot.blob], 'map-' + ST.theme + '.png', { type: 'image/png' });
      file.source = G.source(ST.place);
      return c.ingest(file);
    }).then(function (asset) {
      var prev = c.scene.background ? c.scene.background() : JSON.parse(JSON.stringify(c.doc().background || {}));
      var keep = prev && prev.type === 'image' && prev.from && prev.from.layer && prev.from.layer.geomap ? prev : null;
      var layer = keep ? JSON.parse(JSON.stringify(prev.from.layer)) : { type: 'image', x: 0, y: 0, w: W, h: H, mask: 'none' };
      layer.geomap = meta; layer.name = name; layer.src = '';
      var plain = prev && prev.color && !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(prev.color) && prev.type !== 'gradient' ? prev.color : '#ffffff';
      var next = keep ? Object.assign({}, prev) : { type: 'image', fit: 'cover', color: plain };
      next.src = asset.id;
      /* a fresh picture: the old framing belonged to the old one */
      ['crop', 'x', 'y', 'scale', 'rotation', 'flipX', 'flipY'].forEach(function (k) { delete next[k]; });
      next.from = { layer: layer };
      c.batch(function () {
        c.scene.setBackground(next);
        if (withCredit) {
          var fs = Math.max(11, Math.round(Math.min(W, H) * 0.02));
          c.scene.add({ type: 'text', text: G.CREDIT, name: 'Map credit', font: 'Inter', weight: 500, size: fs, color: G.palette(ST.theme, ST.brand, ST.colors).label, align: 'right', x: W * 0.4 - fs, y: H - fs * 2.2, w: W * 0.6, h: Math.round(fs * 1.3), lineHeight: 1.2 });
        }
      });
      if (ST.bg) ST.editId = BG;
      c.toast(wasEdit ? 'Map background updated' : 'Map set as the background. Keep “© OpenStreetMap contributors” with it when you share.', { ms: wasEdit ? 3000 : 6000, action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
      c.markDirty();
      if (c.renderToolbar) c.renderToolbar();
      return BG;
    });
  }
  function place(c) {
    if (ST.bg) return placeBg(c);
    var editL = ST.editId ? c.L(ST.editId) : null;
    if (ST.editId && !editL) ST.editId = null;
    if (!c.S.project) c.newDesign(1080, 1080, 'Untitled design');
    var k = c.center();
    var ar = aspectOf(ST.aspect);
    var long = editL ? Math.max(editL.w, editL.w / ar) : Math.min(k.W, k.H) * 0.62;
    var w = editL ? editL.w : (ar >= 1 ? long : long * ar), h = w / ar;
    if (!editL && h > k.H * 0.8) { h = k.H * 0.8; w = h * ar; }
    var target = Math.round(Math.min(4096, Math.max(800, 2 * Math.max(w, h))));
    var map0 = live.map, ce = map0.getCenter();
    var meta = metaNow();
    return snapshot(target).then(function (shot) {
      var file = new File([shot.blob], 'map-' + ST.theme + '.png', { type: 'image/png' });
      file.source = G.source(ST.place);
      return c.ingest(file);
    }).then(function (asset) {
      var mask = ST.shape && ST.shape !== 'none' ? ST.shape : 'none';
      var radius = mask === 'rounded-rectangle' ? Math.min(w, h) * 0.12 : 0;
      var name = ('Map' + (ST.place ? ' · ' + ST.place : '')).slice(0, 40);
      var id;
      if (editL) {
        c.batch(function () {
          c.patch(editL.id, { src: asset.id, crop: { x: 0, y: 0, w: 1, h: 1 }, h: h, mask: mask, radius: radius, name: name, geomap: meta });
        });
        id = editL.id;
        c.toast('Map updated');
      } else {
        var x = k.x - w / 2, y = k.y - h / 2;
        var fs = Math.max(11, Math.round(w * 0.028));
        c.batch(function () {
          c.scene.setTool('select');
          id = c.scene.add({ type: 'image', src: asset.id, name: name, x: x, y: y, w: w, h: h, crop: { x: 0, y: 0, w: 1, h: 1 }, mask: mask, radius: radius, geomap: meta });
          if (ST.credit) {
            var ty = y + h + fs * 0.6;
            if (ty + fs * 1.6 > k.H) ty = y + h - fs * 1.7;
            c.scene.add({ type: 'text', text: G.CREDIT, name: 'Map credit', font: 'Inter', weight: 500, size: fs, color: '#5B6270', align: 'center', x: x, y: ty, w: w, h: Math.round(fs * 1.3), lineHeight: 1.2 });
          }
          c.scene.select([id]);
        });
        c.toast('Map added. Keep “© OpenStreetMap contributors” with it when you share.', { ms: 6000 });
      }
      c.markDirty();
      return id;
    });
  }

  /* ---------- Wiring ---------- */
  P.maps = {
    eyebrow: 'Elements', title: function (c) { var o = c.S.panelOpts || {}; return o.edit === BG ? 'Edit map background' : o.background ? 'Map background' : o.edit ? 'Edit map' : 'Map'; }, sheet: 'full',
    render: function (c, body, o) { o = o || c.S.panelOpts || {}; open(c, body, { edit: o.edit, theme: o.theme, background: o.background }); }
  };
  var CMDS = P._cmds = P._cmds || {};
  CMDS.geomap = function (c, arg) {
    var l = c.one();
    if (arg === 'edit' && l && l.geomap) { c.openPanel('maps', { edit: l.id, sheet: 'full' }); return; }
    if (arg === 'background') { c.openPanel('maps', bgMapOf(c) ? { edit: BG, sheet: 'full' } : { background: true, sheet: 'full' }); return; }
    c.openPanel('elements', { tab: 'maps' });
  };
  (P._hooks = P._hooks || {})['panel-close'] = P._hooks['panel-close'] || [];
  P._hooks['panel-close'].push(function () { if (live && !live.host.isConnected) destroy(); });

  window.LEStudioMaps = {
    open: open,
    /* Elements home row: four themes drawn as small maps; a tap opens Maps in that theme. */
    previewItems: function (max) {
      var pick = ['anime', 'christmas', 'pastel-kawaii', 'neon-night', 'vintage-paper', 'original'];
      return pick.slice(0, max || 4).map(function (id) {
        var t = G.theme(id);
        return { id: 'map:' + id, name: t.name + ' map', thumb: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(G.thumb(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')),
          insert: function (c) { pending = id; c.openPanel('elements', { tab: 'maps' }); } };
      });
    },
    search: function (q, n) {
      q = String(q || '').toLowerCase();
      return G.themes().filter(function (t) { return (t.name + ' ' + t.group + ' map').toLowerCase().indexOf(q.replace(/\bmaps?\b/g, '').trim()) >= 0; }).slice(0, n || 6).map(function (t) {
        return { id: 'map:' + t.id, name: t.name + ' map', thumb: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(G.thumb(t.id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')),
          insert: function (c) { pending = t.id; c.openPanel('elements', { tab: 'maps' }); } };
      });
    },
    /* for tests and agents */
    state: function () { return JSON.parse(JSON.stringify(ST)); },
    map: function () { return live && live.map; },
    setTheme: function (id) { var b = document.querySelector('.gm-theme[data-theme="' + id + '"]'); if (b) b.click(); },
    style: styleNow,
    snapshot: snapshot
  };
})();

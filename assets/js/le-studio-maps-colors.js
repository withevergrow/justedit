/* JustEdit maps: the map editor's Colours section (docs/MAPS.md "Colours"). One row of ready-made sets drawn as small
   maps (Light, Dark, Warm, Pastel, Mono, Sea, Night, the design's own colours, the brand kit), a colour for each part
   (land, water, roads, parks, buildings, labels, pin), road thickness, Match my design and Reset. Every change redraws
   the preview at once and keeps the place and the zoom: only the style changes, so tiles already on the device are used.
   The values are geomap.colors and geomap.thick (LE.Scene.geomapOf keeps exactly these keys). The same section serves a
   map element and a map that is the page background. */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels;
  if (!LE || !P) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function hex6(v) {
    if (typeof v !== 'string') return '';
    var m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(v.trim());
    if (m) return '#' + m[1].toUpperCase();
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v.trim());
    if (m) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
    m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(v.trim());   /* a map part is always solid */
    return m ? '#' + [m[1], m[2], m[3]].map(function (n) { n = Math.min(255, +n); return (n < 16 ? '0' : '') + n.toString(16); }).join('').toUpperCase() : '';
  }
  function same(a, b) { return JSON.stringify(a || null) === JSON.stringify(b || null); }
  /* What each part is called in the palette the style is built from. */
  var KEY = { land: 'land', water: 'water', roads: 'motorway', parks: 'park', buildings: 'building', labels: 'label', pin: 'pin' };

  function section(c, body, api) {
    var G = api.G;
    var st = api.state;
    var colors = st().colors ? Object.assign({}, st().colors) : null, thick = st().thick || 1;
    function shown(part) { return G.palette(st().theme, st().brand, colors)[KEY[part]]; }
    function push() { api.change(colors, thick); paint(); }

    /* Ready-made sets */
    var row = c.h('<div class="gmc-sets" role="radiogroup" aria-label="Ready-made colours" data-pk-noswipe></div>');
    body.appendChild(row);
    var sets = [{ id: 'theme', name: 'Theme', c: null }].concat(G.PALETTES);
    function addSet(s) {
      if (sets.some(function (x) { return x.id === s.id; })) { sets = sets.map(function (x) { return x.id === s.id ? s : x; }); } else sets.push(s);
      drawSets();
    }
    function drawSets() {
      row.innerHTML = '';
      sets.forEach(function (s) {
        var b = c.h('<button type="button" class="gmc-set" role="radio" data-set="' + esc(s.id) + '" aria-checked="' + same(colors, s.c) + '" title="' + esc(s.id === 'theme' ? 'The theme’s own colours' : s.name + ' colours') + '"><span class="gmc-set-art">' + G.thumb(st().theme, st().brand, s.c) + '</span><span class="gmc-set-n">' + esc(s.name) + '</span></button>');
        b.onclick = function () { colors = s.c ? Object.assign({}, s.c) : null; push(); };
        row.appendChild(b);
      });
    }
    var mine = G.matchColors(api.designColors());
    if (mine) sets.push({ id: 'design', name: 'My design', c: mine });
    drawSets();
    /* The brand kit, when there is one (read from this device; nothing is sent). */
    try {
      var kitP = P._kitColors ? P._kitColors() : (LE.project && LE.project.brandKit ? Promise.resolve(LE.project.brandKit()).then(function (k) { return (k && k.colors) || []; }) : null);
      if (kitP) Promise.resolve(kitP).then(function (kit) {
        var k = G.matchColors((kit || []).map(function (x) { return hex6(typeof x === 'string' ? x : x && x.hex); }).filter(Boolean));
        if (k && body.isConnected) addSet({ id: 'brand', name: 'Brand kit', c: k });
      }, function () { /* no kit: the row stays as it is */ });
    } catch (e) { /* the kit is optional */ }

    /* A colour for each part */
    var parts = c.h('<div class="gmc-parts" role="group" aria-label="Colour of each part"></div>');
    body.appendChild(parts);
    var btns = {};
    G.PARTS.forEach(function (q) {
      var part = q[0];
      var b = c.ui.swatchBtn(shown(part), q[1], function (btn) {
        c.colorPop(btn, { value: shown(part), title: q[1] + ' colour', alpha: false, onChange: function (v) {
          var hx = hex6(v);
          if (!hx) return;
          colors = Object.assign({}, colors || {});
          colors[part] = hx;
          push();
        } });
      });
      b.classList.add('gmc-part');
      b.setAttribute('data-part', part);
      b.setAttribute('aria-label', q[1] + ' colour');
      btns[part] = b;
      parts.appendChild(b);
    });

    /* Road thickness */
    var sl = c.ui.slider({ label: 'Road thickness', min: 40, max: 250, step: 5, value: Math.round(thick * 100), reset: 100, fmt: function (v) { return Math.round(v) + '%'; },
      onInput: function (v) { thick = Math.max(0.4, Math.min(2.5, v / 100)); api.change(colors, thick); } });
    sl.classList.add('gmc-thick');
    body.appendChild(sl);

    var acts = c.h('<div class="gmc-acts"></div>');
    var matchB = c.h('<button type="button" class="btn btn-ghost btn-sm gmc-match">Match my design</button>');
    matchB.title = 'Colour the map with the colours already in your design';
    matchB.onclick = function () {
      var m = G.matchColors(api.designColors());
      if (!m) { c.toast('Your design needs at least two colours first. Add a coloured shape or text, then try again.'); return; }
      colors = m; push();
    };
    var resetB = c.h('<button type="button" class="btn btn-ghost btn-sm gmc-reset">Reset colours</button>');
    resetB.title = 'Back to the theme’s own colours and thickness';
    resetB.onclick = function () { colors = null; thick = 1; setSlider(); push(); };
    acts.appendChild(matchB); acts.appendChild(resetB);
    body.appendChild(acts);
    body.appendChild(c.h('<p class="sx-note gmc-note">Labels, roads and buildings switch on and off under Show. The “© OpenStreetMap” credit stays whatever the colours.</p>'));

    function setSlider() {
      var inp = sl.querySelector('input[type=range]'), out = sl.querySelector('output');
      if (inp) { inp.value = String(Math.round(thick * 100)); var t = (inp.value - 40) / 210; inp.style.setProperty('--t', (t * 100) + '%'); }
      if (out) out.textContent = Math.round(thick * 100) + '%';
    }
    function paint() {
      G.PARTS.forEach(function (q) { var i = btns[q[0]].querySelector('i'); if (i) i.style.background = shown(q[0]); btns[q[0]].setAttribute('data-value', shown(q[0])); });
      [].forEach.call(row.querySelectorAll('.gmc-set'), function (b) {
        var s = sets.filter(function (x) { return x.id === b.getAttribute('data-set'); })[0];
        b.setAttribute('aria-checked', String(!!s && same(colors, s.c)));
      });
      resetB.disabled = !colors && thick === 1;
    }
    paint();
    return {
      /* the maker changed theme: the colours went back to the theme's; redraw the thumbnails in the new theme */
      sync: function () { colors = st().colors ? Object.assign({}, st().colors) : null; thick = st().thick || 1; drawSets(); setSlider(); paint(); }
    };
  }

  window.LEStudioMapColors = { section: section };
})();

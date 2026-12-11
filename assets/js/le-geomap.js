/* JustEdit maps (docs/MAPS.md): the map themes and the MapLibre style made from them. Plain data and pure functions; the
   studio part is le-studio-maps.js. Every theme is a palette plus a few effects, run through one style builder, so a new
   theme is one entry in THEMES. The tiles are OpenStreetMap data in the OpenMapTiles schema from OpenFreeMap (no key);
   labels are drawn on this device in a studio font (the style has no "glyphs" URL, so MapLibre draws every glyph locally),
   and patterns and pins are drawn here (no sprite is fetched). Map data (c) OpenStreetMap contributors, ODbL. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.geomap && LE.geomap.ready) return;

  var SOURCE_URL = 'https://tiles.openfreemap.org/planet';
  var ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap contributors</a>';
  var CREDIT = '© OpenStreetMap contributors';
  var CREDIT_LONG = 'Map data © OpenStreetMap contributors (ODbL) · © OpenMapTiles · OpenFreeMap';

  /* ---------- Colour helpers ---------- */
  function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); var n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(a) { var c = rgb(a).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function sat(a) { var c = rgb(a), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c); return mx ? (mx - mn) / mx : 0; }
  function dark(a, t) { return mix(a, '#000000', t); }
  function light(a, t) { return mix(a, '#FFFFFF', t); }
  function isDark(a) { return lum(a) < 0.18; }

  /* ---------- The themes ----------
     p: land, park, water, building, motorway, major, minor, label (required); the rest is derived when missing.
     fx: roads (width scale), casing, dash (paths), blur (soft edges), glow (neon), outline (park and water edges, px),
         upper (labels), spacing (em), land / park / water: a pattern "kind:RRGGBB:alpha" over the fill. */
  var THEMES = [
    { id: 'original', name: 'Original', group: 'Classic', font: 'Inter', p: { land: '#F2EFE9', urban: '#E8E2DA', park: '#C8FACC', wood: '#ADD19E', water: '#AAD3DF', building: '#D9D0C9', motorway: '#E892A2', major: '#FCD6A4', minor: '#FFFFFF', casing: '#C9BFB4', label: '#333333', rail: '#9A9A9A', pin: '#E03A3E' } },
    { id: 'clean-light', name: 'Clean light', group: 'Classic', font: 'Inter', p: { land: '#F6F6F4', park: '#E5EDE2', water: '#D2DCE0', building: '#ECECEA', motorway: '#FFFFFF', major: '#FFFFFF', minor: '#FFFFFF', casing: '#E2E2DE', label: '#6E7378', pin: '#2F6FEB' }, fx: { roads: 0.9 } },
    { id: 'clean-dark', name: 'Clean dark', group: 'Classic', font: 'Inter', p: { land: '#1D2126', park: '#22302A', water: '#11171D', building: '#262B31', motorway: '#4A5059', major: '#3A4048', minor: '#30353C', casing: '#1D2126', label: '#A7ADB4', halo: '#1D2126', pin: '#5AA9FF' }, fx: { roads: 0.9, casing: false } },
    { id: 'google-like', name: 'Street', group: 'Classic', font: 'Roboto', p: { land: '#F5F3F0', urban: '#EFEDEA', park: '#C3ECB2', wood: '#B4E2A0', water: '#9DD5F7', building: '#E8E6E3', motorway: '#F9DB79', major: '#FFFFFF', minor: '#FFFFFF', casing: '#DADCE0', label: '#5F6368', poi: '#7B8A99', pin: '#EA4335' }, fx: { roads: 1.1 } },
    { id: 'minimal-mono', name: 'Minimal mono', group: 'Classic', font: 'IBM Plex Mono', p: { land: '#FFFFFF', park: '#F1F1F1', water: '#E2E2E2', building: '#F4F4F4', motorway: '#111111', major: '#2B2B2B', minor: '#8E8E8E', casing: '#FFFFFF', label: '#111111', pin: '#111111' }, fx: { roads: 0.7, casing: false, upper: true, spacing: 0.12 } },
    { id: 'sepia', name: 'Sepia', group: 'Classic', font: 'Lora', p: { land: '#F1E3C8', park: '#DCCFA5', water: '#C8B28E', building: '#E4D2B0', motorway: '#7B5B3A', major: '#957252', minor: '#B89B78', casing: '#E9D9BC', label: '#4B3621', pin: '#7B3F1E' }, fx: { roads: 0.85, casing: false, land: 'grain:7B5B3A:12' } },
    { id: 'pastel-kawaii', name: 'Pastel kawaii', group: 'Cute', font: 'Fredoka', p: { land: '#FFF4F8', park: '#CDEFD6', wood: '#B9E7C6', water: '#BDE3FF', building: '#FFE3EE', buildingLine: '#F8C6D9', motorway: '#FFB3CF', major: '#FFC8DD', minor: '#FFFFFF', casing: '#F6CFDF', label: '#8A5A7A', halo: '#FFFFFF', pin: '#FF6FA5' }, fx: { roads: 1.25, outline: 1.5, park: 'hearts:FFFFFF:70', water: 'waves:FFFFFF:55', land: 'dots:FFC8DD:45' } },
    { id: 'anime', name: 'Anime', group: 'Cute', font: 'Fredoka', bold: true, p: { land: '#FDF8EC', urban: '#F7EFDC', park: '#8EDB7C', wood: '#6CC45A', grass: '#A6E393', water: '#5EC8F2', waterLine: '#2E9FD3', building: '#F3E6D8', buildingLine: '#B89F84', motorway: '#FFD25A', major: '#FFFFFF', minor: '#FFFFFF', casing: '#8C99A8', label: '#2B3A55', halo: '#FFFFFF', pin: '#FF4D6D' }, fx: { roads: 1.2, outline: 2, water: 'sparkle:FFFFFF:60' } },
    { id: 'candy', name: 'Candy', group: 'Cute', font: 'Chewy', p: { land: '#FFF7E6', park: '#B8F28C', water: '#7FD8FF', building: '#FFD6A5', motorway: '#FF5FA2', major: '#FF7AB6', minor: '#FFB3D9', casing: '#FFFFFF', label: '#6A2C70', halo: '#FFFFFF', pin: '#FF3D8B' }, fx: { roads: 1.35, outline: 1.5, land: 'dots:FFB3D9:40', park: 'stars:FFFFFF:60' } },
    { id: 'sakura', name: 'Sakura spring', group: 'Cute', font: 'Comfortaa', p: { land: '#FFF5F7', park: '#F9C5D5', wood: '#F4AFC4', water: '#A8D8EA', building: '#FBE4EA', motorway: '#E88FAE', major: '#FFFFFF', minor: '#FFFFFF', casing: '#F2C9D6', label: '#9B4F6B', halo: '#FFFFFF', pin: '#E0577F' }, fx: { roads: 1.1, outline: 1, park: 'petals:FFFFFF:75', land: 'petals:F4AFC4:28' } },
    { id: 'mint', name: 'Mint', group: 'Cute', font: 'Quicksand', bold: true, p: { land: '#EFFAF5', park: '#C9F0DD', water: '#9FE0CF', building: '#DFF3EA', motorway: '#6CCFB0', major: '#FFFFFF', minor: '#FFFFFF', casing: '#BFE6D8', label: '#2F6B5A', halo: '#FFFFFF', pin: '#1FA37A' } },
    { id: 'christmas', name: 'Christmas', group: 'Seasonal', font: 'Lobster', p: { land: '#FBFCFF', urban: '#F1F5FB', park: '#2E7D4F', wood: '#1F5E3B', grass: '#3E8E5D', water: '#9FD3E6', waterLine: '#6DB6D1', building: '#E8EEF6', buildingLine: '#C4D2E3', motorway: '#C8102E', major: '#D7263D', minor: '#2E8B57', casing: '#FFFFFF', label: '#8B1A2B', halo: '#FFFFFF', pin: '#C8102E' }, fx: { roads: 1.15, outline: 1, land: 'snow:9FB8D6:55', park: 'snow:FFFFFF:80', water: 'snow:FFFFFF:45' } },
    { id: 'halloween', name: 'Gothic Halloween', group: 'Seasonal', font: 'UnifrakturMaguntia', p: { land: '#1B1325', urban: '#21182D', park: '#2C2F1C', wood: '#232614', water: '#2A1E3D', waterLine: '#4B3470', building: '#2B1F38', buildingLine: '#3D2C4F', motorway: '#F28C28', major: '#E8DFC8', minor: '#B7AC93', casing: '#120C1A', label: '#E8DFC8', halo: '#120C1A', poi: '#F28C28', pin: '#F28C28' }, fx: { roads: 0.95, land: 'stars:6B4E8F:40', water: 'waves:6B4E8F:40' } },
    { id: 'neon-night', name: 'Neon night', group: 'Bold', font: 'Audiowide', p: { land: '#0B0B1A', park: '#0F1F1A', water: '#10163A', waterLine: '#3F5BFF', building: '#151530', buildingLine: '#2B2B5C', motorway: '#FF2BD6', major: '#00F0FF', minor: '#5B4BFF', casing: '#0B0B1A', label: '#F5F5FF', halo: '#0B0B1A', poi: '#FFE14D', pin: '#FF2BD6' }, fx: { roads: 0.9, casing: false, glow: true, upper: true, spacing: 0.1 } },
    { id: 'retro-80s', name: 'Retro 80s', group: 'Bold', font: 'Righteous', p: { land: '#241734', park: '#2B1F48', water: '#2E2157', waterLine: '#FF6AD5', building: '#2D1E44', motorway: '#FFD319', major: '#FF6AD5', minor: '#8C5CC7', casing: '#241734', label: '#94FFF2', halo: '#241734', pin: '#FFD319' }, fx: { roads: 1, casing: false, glow: true, upper: true, spacing: 0.08, land: 'grid:FF6AD5:22', water: 'grid:94FFF2:30' } },
    { id: 'comic-pop', name: 'Comic pop', group: 'Bold', font: 'Bangers', p: { land: '#FFF06A', urban: '#FFE94D', park: '#7BE36A', water: '#2FA4FF', waterLine: '#111111', building: '#FFFFFF', buildingLine: '#111111', motorway: '#FF3B3B', major: '#FFFFFF', minor: '#FFFFFF', casing: '#111111', label: '#111111', halo: '#FFFFFF', pin: '#FF3B3B' }, fx: { roads: 1.4, outline: 2, upper: true, spacing: 0.05, land: 'halftone:FF9F1C:45', water: 'halftone:FFFFFF:35' } },
    { id: 'blueprint', name: 'Blueprint', group: 'Bold', font: 'Space Mono', p: { land: '#1F4E8C', urban: '#22558F', park: '#24578F', water: '#173E70', waterLine: '#9CC3F0', building: '#2A5D99', buildingLine: '#BFD8F7', motorway: '#FFFFFF', major: '#E8F1FF', minor: '#A9C6EC', casing: '#1F4E8C', label: '#DCE8FF', halo: '#1F4E8C', pin: '#FFFFFF' }, fx: { roads: 0.6, casing: false, outline: 1, upper: true, spacing: 0.15, land: 'grid:DCE8FF:16', park: 'hatch:DCE8FF:35' } },
    { id: 'navy-gold', name: 'Navy & gold', group: 'Bold', font: 'Cinzel', p: { land: '#0E1B33', park: '#122440', water: '#0A1426', waterLine: '#C9A227', building: '#14223D', motorway: '#E3BC4A', major: '#C9A227', minor: '#7E6A30', casing: '#0E1B33', label: '#E8D28A', halo: '#0E1B33', pin: '#E3BC4A' }, fx: { roads: 0.75, casing: false, outline: 0.8, upper: true, spacing: 0.18 } },
    { id: 'vintage-paper', name: 'Vintage paper', group: 'Artsy', font: 'Libre Baskerville', p: { land: '#EADBC0', urban: '#E2CFAF', park: '#C9C79A', wood: '#B6B686', water: '#A9C3B8', waterLine: '#7E9C90', building: '#DCC8A6', buildingLine: '#B79C74', motorway: '#8C5A3C', major: '#A06A47', minor: '#C9A37E', casing: '#E5D3B3', label: '#5A3E2B', halo: '#EADBC0', pin: '#8C2F1C' }, fx: { roads: 0.85, casing: false, outline: 1, land: 'grain:5A3E2B:16', water: 'hatch:7E9C90:35' } },
    { id: 'watercolour', name: 'Watercolour', group: 'Artsy', font: 'Caveat', bold: true, p: { land: '#F7F1E3', park: '#B5D99C', wood: '#9CCB86', water: '#8EC5E8', building: '#EFE2CC', motorway: '#F2A65A', major: '#FFFFFF', minor: '#FFFFFF', casing: '#E8DCC4', label: '#4A4A6A', halo: '#F7F1E3', pin: '#D1495B' }, fx: { roads: 1.1, casing: false, blur: 1.4, land: 'grain:C9B48A:16' } },
    { id: 'ink-sketch', name: 'Ink sketch', group: 'Artsy', font: 'Kalam', p: { land: '#FFFEFA', park: '#FFFEFA', water: '#FFFEFA', waterLine: '#2E5E9E', building: '#FFFEFA', buildingLine: '#3B3B3B', motorway: '#1A1A1A', major: '#1A1A1A', minor: '#4A4A4A', casing: '#FFFEFA', label: '#1A1A1A', halo: '#FFFEFA', pin: '#C0392B' }, fx: { roads: 0.55, casing: false, outline: 1.2, park: 'hatch:3F7F3F:55', water: 'waves:2E5E9E:60' } },
    { id: 'ocean', name: 'Ocean', group: 'Nature', font: 'Nunito', bold: true, p: { land: '#E8F1F2', park: '#CFE6DA', water: '#1B6CA8', waterLine: '#0B3C5D', building: '#DCE8EA', motorway: '#FFFFFF', major: '#FFFFFF', minor: '#FFFFFF', casing: '#BFD3D8', label: '#0B3C5D', waterLabel: '#D6ECFA', halo: '#E8F1F2', pin: '#FF7F50' }, fx: { water: 'waves:FFFFFF:30' } },
    { id: 'forest', name: 'Forest', group: 'Nature', font: 'Merriweather', p: { land: '#E7EDDC', park: '#6E9F57', wood: '#4E7A3E', grass: '#8DB873', water: '#7FB3C9', building: '#D9E0CC', motorway: '#B5793C', major: '#F5F1E6', minor: '#F5F1E6', casing: '#C2CCB0', label: '#2F3E26', halo: '#E7EDDC', pin: '#B5452B' }, fx: { park: 'dots:3E6330:35' } },
    { id: 'desert', name: 'Desert', group: 'Nature', font: 'Oswald', p: { land: '#F3E1C7', urban: '#EBD5B5', park: '#C9C27A', sand: '#EED3A6', water: '#5FA8D3', building: '#E8D1AE', motorway: '#B5651D', major: '#D08C4A', minor: '#FFF4E3', casing: '#E0C49A', label: '#6B3E1B', halo: '#F3E1C7', pin: '#9B2C2C' }, fx: { upper: true, spacing: 0.06, land: 'grain:B5651D:12' } },
    { id: 'brand', name: 'Your colours', group: 'Yours', font: 'Inter', brand: true, p: { land: '#F4F2EE', park: '#DCE9D5', water: '#C9DCEB', building: '#E8E4DE', motorway: '#3D5AFE', major: '#FFFFFF', minor: '#FFFFFF', label: '#222222', pin: '#3D5AFE' } }
  ];
  var BY_ID = {};
  THEMES.forEach(function (t) { BY_ID[t.id] = t; });

  /* A palette from the design's own colours: the lightest becomes the land, the darkest the labels, the most colourful the
     main roads and the pins; the next two tint the water and the parks. */
  function brandPalette(colors) {
    var list = (colors || []).filter(function (c) { return /^#[0-9a-fA-F]{6}$/.test(c); }).map(function (c) { return c.toUpperCase(); });
    var base = BY_ID.brand.p;
    if (list.length < 2) return Object.assign({}, base);   /* one colour (a blank page) is not a palette */
    var byL = list.slice().sort(function (a, b) { return lum(b) - lum(a); });
    var bySat = list.slice().sort(function (a, b) { return sat(b) - sat(a); });
    var lightest = byL[0], darkest = byL[byL.length - 1];
    var accent = bySat[0], second = bySat[1] || accent, third = bySat[2] || second;
    var land = lum(lightest) > 0.75 ? lightest : light(lightest, 0.82);
    var label = lum(darkest) < 0.12 ? darkest : dark(darkest, 0.55);
    return { land: land, park: mix(land, third, 0.32), water: mix(land, second, 0.42), building: mix(land, label, 0.07), motorway: accent, major: '#FFFFFF', minor: '#FFFFFF',
      casing: mix(land, label, 0.16), label: label, halo: land, pin: accent };
  }

  /* The palette with every key filled in. */
  /* ---------- Colours by part (the map editor's Colours section) ----------
     colors: { land, water, roads, parks, buildings, labels, pin }, each "#RRGGBB" and each optional. A part that is set
     replaces the theme's colour for it, and the shades that hang off it (outlines, halos, minor roads) are worked out again. */
  var PARTS = [['land', 'Land'], ['water', 'Water'], ['roads', 'Roads'], ['parks', 'Parks'], ['buildings', 'Buildings'], ['labels', 'Labels'], ['pin', 'Pin']];
  var PART_KEYS = { land: ['land', 'urban', 'sand', 'ice', 'halo', 'casing', 'boundary', 'rail'], water: ['water', 'waterLine', 'waterLabel'], roads: ['motorway', 'major', 'minor', 'path'],
    parks: ['park', 'wood', 'grass'], buildings: ['building', 'buildingLine'], labels: ['label', 'poi', 'boundary', 'rail', 'waterLabel'], pin: ['pin'] };
  function hexOk(c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : ''; }
  function colorsOf(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var o = {}, n = 0;
    PARTS.forEach(function (q) { var c = hexOk(v[q[0]]); if (c) { o[q[0]] = c; n++; } });
    return n ? o : null;
  }
  function thickOf(v) { v = Number(v); return isFinite(v) && Math.abs(v - 1) > 0.004 ? Math.round(Math.max(0.4, Math.min(2.5, v)) * 100) / 100 : null; }
  /* Ready-made sets, shown as a row of small maps. */
  var PALETTES = [
    { id: 'light', name: 'Light', c: { land: '#F7F6F2', water: '#CFE3EE', roads: '#FFFFFF', parks: '#DCEBD3', buildings: '#EAE7E1', labels: '#4A4F57', pin: '#E5484D' } },
    { id: 'dark', name: 'Dark', c: { land: '#1B1F27', water: '#0F1722', roads: '#4B5361', parks: '#1F2E28', buildings: '#252B35', labels: '#C9CFD8', pin: '#5AA9FF' } },
    { id: 'warm', name: 'Warm', c: { land: '#F6E9D7', water: '#E3B98F', roads: '#C96F3B', parks: '#D9C58E', buildings: '#EBD8BC', labels: '#5B3520', pin: '#B3261E' } },
    { id: 'pastel', name: 'Pastel', c: { land: '#FFF6FA', water: '#BFE1FF', roads: '#FFC2D9', parks: '#CDEFD6', buildings: '#FFE6EF', labels: '#7A5C8A', pin: '#FF6FA5' } },
    { id: 'mono', name: 'Mono', c: { land: '#FFFFFF', water: '#DADADA', roads: '#1F1F1F', parks: '#EFEFEF', buildings: '#F3F3F3', labels: '#111111', pin: '#111111' } },
    { id: 'ocean', name: 'Sea', c: { land: '#EAF3F4', water: '#1F6FA9', roads: '#FFFFFF', parks: '#CBE5D8', buildings: '#DCE9EB', labels: '#0B3C5D', pin: '#FF7F50' } },
    { id: 'night', name: 'Night', c: { land: '#0C0C1D', water: '#131A45', roads: '#00E5F5', parks: '#10221C', buildings: '#17173A', labels: '#F2F2FF', pin: '#FF2BD6' } }
  ];
  /* A set made from a list of colours (the design's, or a brand kit's): the brand palette, said by part. */
  function matchColors(colors) {
    var list = (colors || []).map(hexOk).filter(Boolean);
    if (list.length < 2) return null;
    var b = brandPalette(list);
    return { land: b.land, water: b.water, roads: b.motorway, parks: b.park, buildings: b.building, labels: b.label, pin: b.pin };
  }
  function applyColors(p, colors) {
    var c = colorsOf(colors);
    if (!c) return p;
    Object.keys(c).forEach(function (part) { PART_KEYS[part].forEach(function (k) { if (k !== part) delete p[k]; }); });
    if (c.land) p.land = c.land;
    if (c.water) p.water = c.water;
    if (c.parks) p.park = c.parks;
    if (c.buildings) p.building = c.buildings;
    if (c.labels) p.label = c.labels;
    if (c.pin) p.pin = c.pin;
    if (c.roads) { p.motorway = c.roads; p.major = c.roads; p.minor = mix(c.roads, p.land, 0.35); }
    else if (c.land) { p.minor = p.minor || '#FFFFFF'; }
    return p;
  }
  function full(theme, brand, colors) {
    var p = Object.assign({}, theme.brand ? brandPalette(brand) : theme.p);
    if (colors) p = applyColors(p, colors);
    var dk = isDark(p.land);
    var d = function (k, v) { if (!p[k]) p[k] = v; };
    d('urban', mix(p.land, p.label, dk ? 0.05 : 0.035));
    d('wood', dark(p.park, 0.1));
    d('grass', mix(p.park, p.land, 0.3));
    d('sand', mix(p.land, dk ? '#4A4030' : '#F0DFB0', 0.45));
    d('ice', dk ? mix(p.land, '#FFFFFF', 0.12) : '#FFFFFF');
    d('waterLine', dark(p.water, dk ? -0 : 0.12));
    d('buildingLine', dk ? light(p.building, 0.08) : dark(p.building, 0.1));
    d('path', p.minor);
    d('rail', mix(p.label, p.land, 0.5));
    d('casing', dk ? p.land : dark(p.land, 0.14));
    d('halo', p.land);
    d('waterLabel', dk ? light(p.water, 0.5) : dark(p.water, 0.5));
    d('poi', p.label);
    d('boundary', mix(p.label, p.land, 0.55));
    d('pin', '#E63946');
    return p;
  }
  function fxOf(theme) { return Object.assign({ roads: 1, casing: true, dash: true, blur: 0, glow: false, outline: 0, upper: false, spacing: 0 }, theme.fx || {}); }

  /* ---------- The style ---------- */
  function zw(stops, k) { var e = ['interpolate', ['exponential', 1.5], ['zoom']]; stops.forEach(function (s) { e.push(s[0], Math.round(s[1] * k * 100) / 100); }); return e; }
  var W = { motorway: [[5, 0.5], [10, 1.6], [14, 4.5], [18, 24]], major: [[8, 0.4], [12, 1.3], [14, 3.2], [18, 18]], minor: [[12, 0.4], [14, 1.6], [18, 12]], path: [[14, 0.6], [18, 2.6]], rail: [[11, 0.6], [16, 2]] };
  var LINE = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  var POLY = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
  var CLS = {
    motorway: ['match', ['get', 'class'], ['motorway', 'trunk'], true, false],
    major: ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary'], true, false],
    minor: ['match', ['get', 'class'], ['minor', 'service', 'busway'], true, false],
    path: ['match', ['get', 'class'], ['path', 'track'], true, false],
    rail: ['match', ['get', 'class'], ['rail', 'transit'], true, false]
  };
  var NAME = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
  function pat(spec) { if (!spec) return null; var m = /^([a-z]+):([0-9A-Fa-f]{6}):(\d{1,3})$/.exec(spec); return m ? 'lep:' + m[1] + ':' + m[2].toUpperCase() + ':' + m[3] : null; }

  function style(themeId, opts) {
    opts = opts || {};
    var theme = BY_ID[themeId] || BY_ID.original;
    var p = full(theme, opts.brand, opts.colors), fx = fxOf(theme);
    var show = Object.assign({ labels: true, roads: true, buildings: true, water: true, parks: true, pois: true }, opts.show || {});
    var font = opts.font || theme.font || 'Inter';
    var reg = [font], bold = [font + ' Bold', font];
    var head = theme.bold ? bold : reg;
    var k = fx.roads * (thickOf(opts.thick) || 1);
    var L = [];
    var S = 'openmaptiles';
    function add(l) { L.push(l); return l; }
    function fill(id, layer, filter, color, extra) { var o = { id: id, type: 'fill', source: S, 'source-layer': layer, paint: Object.assign({ 'fill-color': color, 'fill-antialias': true }, extra || {}) }; if (filter) o.filter = filter; return add(o); }
    function patFill(id, layer, filter, spec, opacity) { var im = pat(spec); if (!im) return; var o = { id: id, type: 'fill', source: S, 'source-layer': layer, paint: { 'fill-pattern': im, 'fill-opacity': opacity == null ? 1 : opacity } }; if (filter) o.filter = filter; add(o); }
    function outline(id, layer, filter, color, w, minzoom) { if (!(w > 0)) return; var o = { id: id, type: 'line', source: S, 'source-layer': layer, minzoom: minzoom || 0, paint: { 'line-color': color, 'line-width': w, 'line-blur': fx.blur ? fx.blur * 2 : 0 } }; if (filter) o.filter = filter; add(o); }

    add({ id: 'land', type: 'background', paint: { 'background-color': p.land } });
    var lp = pat(fx.land);
    if (lp) add({ id: 'land-pattern', type: 'background', paint: { 'background-pattern': lp } });
    fill('urban', 'landuse', ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'industrial'], true, false], p.urban, { 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 0.9] });
    if (show.parks) {
      fill('sand', 'landcover', ['==', ['get', 'class'], 'sand'], p.sand);
      fill('ice', 'landcover', ['==', ['get', 'class'], 'ice'], p.ice);
      fill('grass', 'landcover', ['match', ['get', 'class'], ['grass', 'wetland'], true, false], p.grass, { 'fill-opacity': 0.8 });
      fill('wood', 'landcover', ['==', ['get', 'class'], 'wood'], p.wood, { 'fill-opacity': 0.85 });
      fill('park', 'park', POLY, p.park);
      fill('park-landuse', 'landuse', ['match', ['get', 'class'], ['park', 'cemetery', 'pitch', 'playground', 'garden'], true, false], p.park);
      patFill('park-pattern', 'park', POLY, fx.park, 1);
      outline('park-outline', 'park', POLY, dark(p.park, isDark(p.park) ? -0 : 0.22), fx.outline, 11);
    }
    if (show.water) {
      if (fx.blur) add({ id: 'water-bleed', type: 'line', source: S, 'source-layer': 'water', filter: POLY, paint: { 'line-color': p.water, 'line-width': 9, 'line-blur': 8, 'line-opacity': 0.55 } });
      if (fx.glow) add({ id: 'water-glow', type: 'line', source: S, 'source-layer': 'water', filter: POLY, paint: { 'line-color': p.waterLine, 'line-width': 6, 'line-blur': 5, 'line-opacity': 0.45 } });
      fill('water', 'water', POLY, p.water, { 'fill-opacity': fx.blur ? 0.9 : 1 });
      patFill('water-pattern', 'water', POLY, fx.water, 1);
      outline('water-outline', 'water', POLY, p.waterLine, fx.outline || (fx.glow ? 1.2 : 0), 0);
      add({ id: 'waterway', type: 'line', source: S, 'source-layer': 'waterway', filter: LINE, paint: { 'line-color': fx.outline ? p.waterLine : p.water, 'line-width': zw([[8, 0.5], [13, 1.5], [18, 6]], 1), 'line-blur': fx.blur || 0 } });
    }
    add({ id: 'boundary', type: 'line', source: S, 'source-layer': 'boundary', filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': p.boundary, 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.6, 10, 1.4], 'line-dasharray': [3, 2], 'line-opacity': 0.8 } });
    if (show.buildings) {
      fill('building', 'building', null, p.building, { 'fill-outline-color': p.buildingLine, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 1] });
      if (fx.outline) add({ id: 'building-line', type: 'line', source: S, 'source-layer': 'building', minzoom: 14, paint: { 'line-color': p.buildingLine, 'line-width': Math.min(1.2, fx.outline * 0.6) } });
    }
    if (show.roads) {
      var roads = [['path', p.path], ['rail', p.rail], ['minor', p.minor], ['major', p.major], ['motorway', p.motorway]];
      roads.forEach(function (r) {
        var id = r[0], col = r[1], f = ['all', LINE, CLS[id]];
        var w = zw(W[id], k);
        var min = id === 'minor' ? 12 : id === 'path' ? 14 : id === 'major' ? 8 : id === 'rail' ? 11 : 4;
        if (id === 'path' || id === 'rail') {
          var pp = { 'line-color': col, 'line-width': w, 'line-opacity': 0.9 };
          if (fx.dash) pp['line-dasharray'] = id === 'rail' ? [3, 3] : [1.5, 1.5];
          add({ id: 'road-' + id, type: 'line', source: S, 'source-layer': 'transportation', minzoom: min, filter: f, layout: { 'line-cap': id === 'rail' ? 'butt' : 'round' }, paint: pp });
          return;
        }
        if (fx.glow) add({ id: 'road-' + id + '-glow', type: 'line', source: S, 'source-layer': 'transportation', minzoom: min, filter: f, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': zw(W[id], k * 3.2), 'line-blur': zw(W[id], k * 2.4), 'line-opacity': 0.45 } });
        if (fx.casing) add({ id: 'road-' + id + '-case', type: 'line', source: S, 'source-layer': 'transportation', minzoom: Math.max(min, id === 'motorway' ? 6 : 10), filter: f, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': p.casing, 'line-gap-width': w, 'line-width': id === 'minor' ? 0.8 : 1.2, 'line-blur': fx.blur || 0 } });
        add({ id: 'road-' + id, type: 'line', source: S, 'source-layer': 'transportation', minzoom: min, filter: f, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': w, 'line-blur': fx.blur || 0 } });
      });
    }
    /* Pins and the line that joins them (le-studio-maps.js fills these sources). */
    var pinColor = opts.pinColor || p.pin;
    add({ id: 'le-route', type: 'line', source: 'le-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': pinColor, 'line-width': 3.2, 'line-dasharray': [1.2, 1.6] } });
    var tt = fx.upper ? 'uppercase' : 'none', sp = fx.spacing || 0;
    var halo = { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.6, 'text-halo-blur': 0.4 };
    if (show.labels) {
      add({ id: 'label-water', type: 'symbol', source: S, 'source-layer': 'water_name', filter: ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false], layout: { 'text-field': NAME, 'text-font': reg, 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 10, 12, 14], 'text-letter-spacing': 0.12 + sp, 'text-max-width': 6, 'text-transform': tt }, paint: { 'text-color': p.waterLabel, 'text-halo-color': fx.glow ? p.land : light(p.water, 0.3), 'text-halo-width': isDark(p.water) ? 0 : 0.8 } });
      if (show.roads) add({ id: 'label-road', type: 'symbol', source: S, 'source-layer': 'transportation_name', minzoom: 13, filter: LINE, layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': reg, 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 14], 'text-letter-spacing': sp, 'text-transform': tt, 'text-rotation-alignment': 'map' }, paint: halo });
    }
    if (show.pois) {
      var poiF = ['all', ['<=', ['to-number', ['get', 'rank'], 99], 18], ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false]];
      add({ id: 'poi-dot', type: 'circle', source: S, 'source-layer': 'poi', minzoom: 15, filter: poiF, paint: { 'circle-radius': 3.6, 'circle-color': p.poi, 'circle-stroke-color': p.halo, 'circle-stroke-width': 1.4 } });
      if (show.labels) add({ id: 'label-poi', type: 'symbol', source: S, 'source-layer': 'poi', minzoom: 15.5, filter: poiF, layout: { 'text-field': NAME, 'text-font': reg, 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-max-width': 8, 'text-letter-spacing': sp, 'text-transform': tt, 'text-optional': true }, paint: Object.assign({}, halo, { 'text-color': mix(p.poi, p.label, 0.4) }) });
    }
    if (show.labels) {
      add({ id: 'label-place-small', type: 'symbol', source: S, 'source-layer': 'place', minzoom: 11, filter: ['match', ['get', 'class'], ['village', 'suburb', 'neighbourhood', 'quarter', 'hamlet'], true, false], layout: { 'text-field': NAME, 'text-font': reg, 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 16, 15], 'text-max-width': 8, 'text-letter-spacing': 0.04 + sp, 'text-transform': tt }, paint: halo });
      add({ id: 'label-town', type: 'symbol', source: S, 'source-layer': 'place', minzoom: 7, filter: ['==', ['get', 'class'], 'town'], layout: { 'text-field': NAME, 'text-font': head, 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 11, 14, 18], 'text-max-width': 8, 'text-letter-spacing': sp, 'text-transform': tt }, paint: halo });
      add({ id: 'label-city', type: 'symbol', source: S, 'source-layer': 'place', minzoom: 3, filter: ['==', ['get', 'class'], 'city'], layout: { 'text-field': NAME, 'text-font': bold, 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 11, 8, 16, 14, 24], 'text-max-width': 8, 'text-letter-spacing': sp, 'text-transform': tt }, paint: halo });
      add({ id: 'label-state', type: 'symbol', source: S, 'source-layer': 'place', minzoom: 4, maxzoom: 8, filter: ['==', ['get', 'class'], 'state'], layout: { 'text-field': NAME, 'text-font': reg, 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': 0.2 }, paint: Object.assign({}, halo, { 'text-color': mix(p.label, p.land, 0.35) }) });
      add({ id: 'label-country', type: 'symbol', source: S, 'source-layer': 'place', maxzoom: 8, filter: ['==', ['get', 'class'], 'country'], layout: { 'text-field': NAME, 'text-font': bold, 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 10, 6, 16], 'text-max-width': 7, 'text-transform': tt, 'text-letter-spacing': 0.05 + sp }, paint: halo });
    }
    add({ id: 'le-pins', type: 'symbol', source: 'le-pins', layout: { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    var empty = { type: 'FeatureCollection', features: [] };
    return {
      version: 8,
      name: 'JustEdit ' + theme.name,
      metadata: { 'le:theme': theme.id, 'le:font': font },
      sources: {
        openmaptiles: { type: 'vector', url: opts.sourceUrl || SOURCE_URL, attribution: ATTRIBUTION },
        'le-pins': { type: 'geojson', data: opts.pins || empty },
        'le-route': { type: 'geojson', data: opts.route || empty }
      },
      layers: L
    };
  }

  /* ---------- Pictures drawn here: patterns and pins (MapLibre asks for them by id, styleimagemissing) ---------- */
  function rgba(hx, a) { var c = rgb(hx); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function heartPath(x, y, s) { var p = new Path2D(); p.moveTo(x, y + s * 0.3); p.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3); p.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s); p.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3); p.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); p.closePath(); return p; }
  function starPath(x, y, r, n, inner) { var p = new Path2D(); n = n || 5; inner = inner || 0.45; for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * inner : r; if (i) p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; }
  /* A seeded random, so a pattern is the same every time it is drawn. */
  function rnd(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function pattern(id) {
    var m = /^lep:([a-z]+):([0-9A-F]{6}):(\d{1,3})$/.exec(id || '');
    if (!m) return null;
    var kind = m[1], col = rgba('#' + m[2], Math.min(100, +m[3]) / 100);
    var S = 48, c = canvas(S, S), g = c.getContext('2d'), r = rnd(S * 7 + kind.length * 131);
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    var i;
    if (kind === 'dots') { [[12, 12], [36, 36]].forEach(function (q) { g.beginPath(); g.arc(q[0], q[1], 3.2, 0, 7); g.fill(); }); }
    else if (kind === 'halftone') { for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 12 + (y % 2 ? 12 : 6), y * 12 + 6, 2.6, 0, 7); g.fill(); } }
    else if (kind === 'snow') { for (i = 0; i < 7; i++) { g.beginPath(); g.arc(r() * S, r() * S, 1.2 + r() * 2.2, 0, 7); g.fill(); } }
    else if (kind === 'grain') { for (i = 0; i < 90; i++) g.fillRect(r() * S, r() * S, 1.4, 1.4); }
    else if (kind === 'grid') { g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0.75); g.lineTo(S, 0.75); g.moveTo(0.75, 0); g.lineTo(0.75, S); g.stroke(); }
    else if (kind === 'hatch') { g.lineWidth = 1.6; g.beginPath(); for (i = -1; i < 3; i++) { g.moveTo(i * 24, S); g.lineTo(i * 24 + S, 0); } g.stroke(); }
    else if (kind === 'waves') { g.lineWidth = 1.8; g.beginPath(); [14, 38].forEach(function (y0, j) { var o = j ? 12 : 0; g.moveTo(o, y0); g.quadraticCurveTo(o + 6, y0 - 5, o + 12, y0); g.quadraticCurveTo(o + 18, y0 + 5, o + 24, y0); }); g.stroke(); }
    else if (kind === 'hearts') { g.fill(heartPath(13, 8, 11)); g.fill(heartPath(37, 30, 9)); }
    else if (kind === 'stars') { g.fill(starPath(12, 13, 5.5)); g.fill(starPath(36, 35, 4)); }
    else if (kind === 'sparkle') { [[13, 13, 6], [35, 33, 4]].forEach(function (q) { g.fill(starPath(q[0], q[1], q[2], 4, 0.28)); }); }
    else if (kind === 'petals') { [[12, 14, 0.6], [36, 34, 2.2]].forEach(function (q) { g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); g.beginPath(); g.ellipse(0, 0, 5.5, 3, 0, 0, 7); g.fill(); g.restore(); }); }
    else return null;
    return { width: S, height: S, data: new Uint8Array(g.getImageData(0, 0, S, S).data.buffer), pixelRatio: 2 };
  }
  var PINS = [['classic', 'Pin'], ['heart', 'Heart'], ['star', 'Star'], ['dot', 'Dot'], ['flag', 'Flag'], ['paw', 'Paw']];
  function pinDraw(g, style, col, W, H) {
    var cx = W / 2;
    g.lineJoin = 'round';
    g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
    g.fillStyle = col; g.strokeStyle = '#FFFFFF'; g.lineWidth = 4;
    var p;
    if (style === 'heart') { p = heartPath(cx, 10, H - 18); }
    else if (style === 'star') { p = starPath(cx, H / 2 - 2, W / 2 - 6, 5, 0.48); }
    else if (style === 'dot') { p = new Path2D(); p.arc(cx, H - W / 2 + 4, W / 2 - 14, 0, 7); }
    else if (style === 'flag') { p = new Path2D(); p.rect(cx - 2, 8, 4, H - 12); p.moveTo(cx + 2, 8); p.lineTo(W - 8, 18); p.lineTo(cx + 2, 30); p.closePath(); }
    else if (style === 'paw') { p = new Path2D(); p.ellipse(cx, H - 22, 15, 12, 0, 0, 7); [[-15, -42, 6.5], [-5, -50, 6.5], [6, -50, 6.5], [16, -42, 6.5]].forEach(function (q) { p.moveTo(cx + q[0] + q[2], H + q[1]); p.arc(cx + q[0], H + q[1], q[2], 0, 7); }); }
    else { p = new Path2D(); var r = W / 2 - 7, cy = r + 6; p.moveTo(cx, H - 4); p.bezierCurveTo(cx - r * 0.35, H - 22, cx - r, cy + r * 0.55, cx - r, cy); p.arc(cx, cy, r, Math.PI, 0); p.bezierCurveTo(cx + r, cy + r * 0.55, cx + r * 0.35, H - 22, cx, H - 4); p.closePath(); }
    g.stroke(p); g.shadowColor = 'transparent'; g.fill(p);
    if (style === 'classic') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(cx, W / 2 - 1, (W / 2 - 7) * 0.4, 0, 7); g.fill(); }
    if (style === 'dot') { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(cx, H - W / 2 + 4, 6, 0, 7); g.fill(); }
  }
  function pin(id) {
    var m = /^lepin:([a-z]+):([0-9A-F]{6})$/.exec(id || '');
    if (!m) return null;
    var W = 64, H = 80, c = canvas(W, H), g = c.getContext('2d');
    pinDraw(g, m[1], '#' + m[2], W, H);
    return { width: W, height: H, data: new Uint8Array(g.getImageData(0, 0, W, H).data.buffer), pixelRatio: 2 };
  }
  function pinId(style, color) { return 'lepin:' + (PINS.some(function (x) { return x[0] === style; }) ? style : 'classic') + ':' + String(color || '#E63946').replace('#', '').toUpperCase(); }
  /* For a picker: the pin as a small inline SVG (no canvas). */
  function pinSvg(style, col) {
    var path = {
      heart: '<path d="M16 9c0-4-6-5-7.5-1.2C7 4 1 5 1 9.5 1 15 9 20 16 27c7-7 15-12 15-17.5C31 5 25 4 23.5 7.8 22 4 16 5 16 9z"/>',
      star: '<path d="m16 2 4.2 9 9.8 1.1-7.3 6.6 2 9.6L16 23.5l-8.7 4.8 2-9.6L2 12.1 11.8 11z"/>',
      dot: '<circle cx="16" cy="19" r="9"/><circle cx="16" cy="19" r="3.4" fill="#fff"/>',
      flag: '<path d="M8 3v26M8 4l18 6-18 7z"/>',
      paw: '<ellipse cx="16" cy="22" rx="7.5" ry="6"/><circle cx="8.5" cy="12" r="3.2"/><circle cx="13.5" cy="8" r="3.2"/><circle cx="18.5" cy="8" r="3.2"/><circle cx="23.5" cy="12" r="3.2"/>'
    }[style] || '<path d="M16 30C11 22 6 17.5 6 12a10 10 0 0 1 20 0c0 5.5-5 10-10 18z"/><circle cx="16" cy="12" r="3.8" fill="#fff"/>';
    return '<svg viewBox="0 0 32 32" aria-hidden="true" fill="' + col + '" stroke="#fff" stroke-width="1.5" stroke-linejoin="round">' + path + '</svg>';
  }

  /* ---------- A small picture of each theme (pickers, the Elements row): no network, no WebGL ---------- */
  function thumb(themeId, brand, colors) {
    var t = BY_ID[themeId] || BY_ID.original, p = full(t, brand, colors), fx = fxOf(t);
    var glow = fx.glow ? ' style="filter:drop-shadow(0 0 2px ' + p.major + ')"' : '';
    return '<svg viewBox="0 0 64 64" aria-hidden="true" preserveAspectRatio="xMidYMid slice">' +
      '<rect width="64" height="64" fill="' + p.land + '"/>' +
      '<path d="M40 5h19v17H40z" fill="' + p.park + '"' + (fx.outline ? ' stroke="' + dark(p.park, 0.22) + '" stroke-width="1"' : '') + '/>' +
      '<path d="M0 45c12-6 22 5 35 1s20-9 29-5v23H0z" fill="' + p.water + '"' + (fx.outline ? ' stroke="' + p.waterLine + '" stroke-width="1"' : '') + '/>' +
      '<g fill="' + p.building + '" stroke="' + p.buildingLine + '" stroke-width=".6"><rect x="6" y="7" width="9" height="7" rx="1"/><rect x="19" y="7" width="7" height="9" rx="1"/><rect x="6" y="34" width="8" height="6" rx="1"/></g>' +
      (fx.casing ? '<path d="M-2 30c22-5 40 5 68-8" fill="none" stroke="' + p.casing + '" stroke-width="6.4"/>' : '') +
      '<g fill="none" stroke-linecap="round"' + glow + '><path d="M-2 30c22-5 40 5 68-8" stroke="' + p.major + '" stroke-width="4.4"/>' +
      '<path d="M30 -2v66" stroke="' + p.minor + '" stroke-width="2.4"/>' +
      '<path d="M50 -2c-6 22 6 38-4 68" stroke="' + p.motorway + '" stroke-width="3.6"/></g>' +
      '<path d="M22 27c-2.6-4-5-6.2-5-8.8a5 5 0 0 1 10 0c0 2.6-2.4 4.8-5 8.8z" fill="' + p.pin + '" stroke="#fff" stroke-width="1"/>' +
      '</svg>';
  }

  /* ---------- Shapes a map can be cut to: image masks of the studio's shape library (le-assets.js) ---------- */
  var SHAPES = [['none', 'Rectangle'], ['rounded-rectangle', 'Rounded'], ['ellipse', 'Circle'], ['heart', 'Heart'], ['star', 'Star'], ['hexagon', 'Hexagon'],
    ['blob', 'Blob'], ['blob-3', 'Pebble'], ['arch', 'Arch'], ['cloud', 'Cloud'], ['squircle', 'Squircle'], ['drop', 'Drop'], ['seal-badge', 'Badge'], ['diamond', 'Diamond'], ['flower', 'Flower'], ['shield', 'Shield']];
  var ASPECTS = [['square', 'Square', 1], ['wide', 'Wide', 3 / 2], ['tall', 'Tall', 2 / 3], ['banner', 'Banner', 2]];

  /* A gentle arc through each pair of pins (lng/lat), for "Join the pins". */
  function routeLine(pins) {
    var coords = [];
    for (var i = 0; i + 1 < pins.length; i++) {
      var a = pins[i], b = pins[i + 1];
      var dx = b.lng - a.lng, dy = b.lat - a.lat;
      var mx = (a.lng + b.lng) / 2 - dy * 0.18, my = (a.lat + b.lat) / 2 + dx * 0.18;
      for (var s = 0; s <= 24; s++) {
        var t = s / 24, u = 1 - t;
        if (i && !s) continue;
        coords.push([u * u * a.lng + 2 * u * t * mx + t * t * b.lng, u * u * a.lat + 2 * u * t * my + t * t * b.lat]);
      }
    }
    return { type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] : [] };
  }
  function pinsGeo(pins, fallbackColor) {
    return { type: 'FeatureCollection', features: (pins || []).map(function (q) { return { type: 'Feature', properties: { icon: pinId(q.style, q.color || fallbackColor) }, geometry: { type: 'Point', coordinates: [q.lng, q.lat] } }; }) };
  }

  LE.geomap = {
    ready: true,
    SOURCE_URL: SOURCE_URL, ATTRIBUTION: ATTRIBUTION, CREDIT: CREDIT, CREDIT_LONG: CREDIT_LONG,
    themes: function () { return THEMES.map(function (t) { return { id: t.id, name: t.name, group: t.group, font: t.font, brand: !!t.brand }; }); },
    theme: function (id) { return BY_ID[id] || null; },
    palette: function (id, brand, colors) { var t = BY_ID[id] || BY_ID.original; return full(t, brand, colors); },
    PARTS: PARTS, PALETTES: PALETTES, colorsOf: colorsOf, thickOf: thickOf, matchColors: matchColors,
    style: style, brandPalette: brandPalette, thumb: thumb,
    pattern: pattern, pin: pin, pinId: pinId, pinSvg: pinSvg, PINS: PINS, SHAPES: SHAPES, ASPECTS: ASPECTS,
    routeLine: routeLine, pinsGeo: pinsGeo,
    /* The source record a map picture carries (Credits, design files): ODbL asks for the credit wherever the map is shown. */
    source: function (place) { return { provider: 'openstreetmap', photographer: 'OpenStreetMap contributors', license: 'ODbL 1.0 (map data)', attribution: CREDIT_LONG + (place ? ' · ' + String(place).slice(0, 120) : ''), pageUrl: 'https://www.openstreetmap.org/copyright' }; },
    image: function (id) { return /^lepin:/.test(id) ? pin(id) : pattern(id); },
    _color: { mix: mix, lum: lum }
  };
})(typeof window !== 'undefined' ? window : this);

/* JustEdit Expert: the inspector's categories, favourites, recently used effects, effect icons and the history list.
 * The develop panel (panel.js) and the workspace (workspace.js) build the right-hand inspector from this:
 *   a category rail (Overview, Light, Colour, Detail, Lens, Creative, Relight, Retouch, Composite, Mask, History; Layers and
 *   Scopes are the workspace's own panes), one page of big cards per category, a search across every effect, the active
 *   effect stack, favourites and recent effects.
 * Categories are data. A registration lands in a category by, in order:
 *   ui.category ('light', 'colour', 'creative', ... or a new name, which makes a new category),
 *   the relight rule (needs 'normals', or one of the relight effects),
 *   its section (ui.section or group; see X.SECTIONS). A section no category lists gets a category of its own,
 *   placed after Creative, so a new pack of effects shows up grouped without any change here. */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X || X.inspector) return;

  /* Icons for categories and effects: 24x24 strokes drawn for JustEdit. */
  Object.assign(X.I, {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    gem: '<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.5 4L12 20l2.5-16"/>',
    aperture: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 3.9L9 13.5M20.2 10.2H9.1M17.6 18.5L12 8.9M9.5 20.1l5.6-9.6M3.8 13.8h11.1M6.4 5.5L12 15.1"/>',
    bulb: '<path d="M9.2 17.5h5.6M10 20.5h4"/><path d="M12 3.5a5.8 5.8 0 0 0-3.4 10.5c.6.5.9 1.2.9 2v1.5h5v-1.5c0-.8.3-1.5.9-2A5.8 5.8 0 0 0 12 3.5z"/>',
    composite: '<rect x="6" y="3.5" width="12" height="12" rx="2.5"/><path d="M4 20c2.2-1.3 4.9-2 8-2s5.8.7 8 2"/>',
    history: '<path d="M3.8 12a8.2 8.2 0 1 0 2.4-5.8"/><path d="M3.8 4v4.2H8"/><path d="M12 7.5V12l3 2"/>',
    star: '<path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
    starFill: '<path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill="currentColor"/>',
    up: '<path d="M7 14.5l5-5 5 5"/>',
    down: '<path d="M7 9.5l5 5 5-5"/>',
    curves: '<path d="M4 4v16h16"/><path d="M4 20c6.5 0 6-13 16-15"/>',
    wheels: '<circle cx="12" cy="12" r="8.5"/><circle cx="14.5" cy="9.5" r="2.2"/><path d="M12 12l2.5-2.5" stroke-dasharray="1.5 2"/>',
    blur: '<circle cx="12" cy="12" r="2.8"/><circle cx="12" cy="12" r="6" stroke-dasharray="2.2 2.4"/><circle cx="12" cy="12" r="9" stroke-dasharray="1.2 3"/>',
    grain: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 8h.01M12 7h.01M16 9h.01M7.5 12.5h.01M11 11.5h.01M15 13h.01M8.5 16.5h.01M12.5 16h.01M16.5 16.5h.01"/>',
    glow: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.2" stroke-opacity=".55"/><circle cx="12" cy="12" r="9.2" stroke-opacity=".25"/>',
    shadow: '<rect x="4" y="4" width="10.5" height="10.5" rx="2"/><path d="M14.5 8.5h3a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1-2.5 2.5H11a2.5 2.5 0 0 1-2.5-2.5v-3" stroke-dasharray="2 2"/>',
    reflect: '<path d="M3.5 12.5h17"/><path d="M8 10.5v-5l4-2 4 2v5"/><path d="M8 14.5v4l4 2 4-2v-4" stroke-opacity=".45"/>',
    film: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M3.5 15h17M7.5 5v4M12 5v4M16.5 5v4M7.5 15v4M12 15v4M16.5 15v4"/>',
    perspective: '<path d="M5 19.5L8 4.5h8l3 15z"/><path d="M12 4.5v15M6.6 12h10.8"/>',
    temp: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 11v6.2"/>',
    sharpen: '<path d="M12 3.5l8 16h-16z"/><path d="M12 9.5v5.5"/>',
    portrait: '<circle cx="12" cy="9.5" r="4.2"/><path d="M4.5 20.5c1-3.8 4-5.7 7.5-5.7s6.5 1.9 7.5 5.7"/>',
    stack: '<rect x="4" y="3.5" width="16" height="5" rx="1.6"/><rect x="4" y="10" width="16" height="5" rx="1.6"/><path d="M5.5 18.5v.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-.5"/>',
    spark: '<path d="M12 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z"/>'
  });

  /* ---------- Categories ---------- */
  var BASE = [
    { id: 'home', label: 'Overview', short: 'All', icon: 'grid', desc: 'Favourites, recent effects and every category in one place.', virtual: true },
    { id: 'active', label: 'Active', icon: 'stack', desc: 'This layer’s effects in the order they run: switch them, reorder or remove them.', virtual: true },
    { id: 'light', label: 'Light', icon: 'sun', desc: 'Exposure, contrast, tone and curves.', sections: ['Light', 'Curves'] },
    { id: 'colour', label: 'Colour', icon: 'color', desc: 'White balance, colour mixer, grading and looks.', sections: ['Colour', 'Colour mixer', 'Colour grading'] },
    { id: 'detail', label: 'Detail', icon: 'gem', desc: 'Sharpening, clarity, texture and noise.', sections: ['Detail'] },
    { id: 'lens', label: 'Lens', icon: 'aperture', desc: 'Blur, vignette, lens character and perspective.', sections: ['Optics', 'Geometry'] },
    { id: 'creative', label: 'Creative', icon: 'fx', desc: 'Film grain, glow, light leaks and stylised effects.', sections: ['Effects'] },
    { id: 'relight', label: 'Relight', icon: 'bulb', desc: 'Add key, rim and fill light shaped by the photo’s depth.', sections: ['Relight'] },
    { id: 'retouch', label: 'Retouch', icon: 'heal', desc: 'Skin, eyes, blemishes, dodge and burn, liquify.', sections: ['Retouch'] },
    { id: 'composite', label: 'Composite', icon: 'composite', desc: 'Shadows, reflections and blending into a scene.', sections: ['Shadows & reflections', 'Compositing'] },
    { id: 'mask', label: 'Mask', icon: 'mask', desc: 'Limit this layer to an area: gradients, ranges, subject or a brush.', sections: ['Mask'] },
    { id: 'history', label: 'History', icon: 'history', desc: 'Every step on this design. Choose one to go back to it.', virtual: true }
  ];
  var RELIGHT_IDS = { relight: 1, 'rim-light': 1, catchlight: 1, 'light-rays': 1, 'depth-fog': 1 };
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'more'; }
  var SEC_CAT = {};
  BASE.forEach(function (c) { (c.sections || []).forEach(function (s) { SEC_CAT[s] = c.id; }); });
  var ALIAS = { color: 'colour', tone: 'light', basic: 'light', sharpen: 'detail', optics: 'lens', geometry: 'lens', effects: 'creative', effect: 'creative', creative: 'creative', grading: 'colour', shadows: 'composite', compositing: 'composite', masks: 'mask', retouching: 'retouch', lighting: 'relight' };
  function baseCat(id) { for (var i = 0; i < BASE.length; i++) if (BASE[i].id === id) return BASE[i]; return null; }
  function findCat(name) {
    var k = norm(name);
    if (!k) return null;
    for (var i = 0; i < BASE.length; i++) if (BASE[i].id === k || norm(BASE[i].label) === k) return BASE[i].id;
    return ALIAS[k] || null;
  }
  /* The category of one registration: { id, label } (label only for a new category). */
  function catOf(d) {
    var ui = (d && d.ui) || {};
    if (ui.category) { var k = findCat(ui.category); return k ? { id: k } : { id: 'x-' + slug(ui.category), label: String(ui.category) }; }
    var needs = d && d.needs || [];
    if (RELIGHT_IDS[d.id] || needs.indexOf('normals') >= 0 || norm(d.group) === 'relight') return { id: 'relight' };
    var sec = d.section || X.sectionOf(d);
    if (SEC_CAT[sec]) return { id: SEC_CAT[sec] };
    return { id: 'x-' + slug(sec), label: sec };
  }
  /* The section a registration's card sits in: its own, unless its category moved it (a relit "Light" effect sits in Relight). */
  function secOf(d) {
    var c = catOf(d), sec = d.section || X.sectionOf(d);
    if (SEC_CAT[sec] === c.id) return sec;
    var b = baseCat(c.id);
    if (b && b.sections) return b.sections[0];
    return c.label && SEC_CAT[sec] ? c.label : sec;
  }
  var cache = { list: null, src: null };
  /* Every category in rail order, with the sections each holds now ({ id, label, icon, desc, sections, n }). */
  function cats() {
    var defs = X.defs();
    if (cache.src === defs && cache.list) return cache.list;
    var extra = [], seen = {}, count = {}, secs = {};
    defs.forEach(function (d) {
      var c = catOf(d), s = secOf(d);
      count[c.id] = (count[c.id] || 0) + 1;
      (secs[c.id] = secs[c.id] || []);
      if (secs[c.id].indexOf(s) < 0) secs[c.id].push(s);
      if (!baseCat(c.id) && !seen[c.id]) { seen[c.id] = 1; extra.push({ id: c.id, label: c.label, icon: /look|film|preset|style/i.test(c.label) ? 'film' : /textur|paper|grain/i.test(c.label) ? 'grain' : 'spark', desc: /look|preset/i.test(c.label) ? 'Ready-made looks: one card, one finished grade.' : 'Effects in ' + c.label + '.', auto: true }); }
    });
    var out = [];
    BASE.forEach(function (b) {
      if (b.id === 'relight') extra.forEach(function (e) { e.sections = secs[e.id] || []; e.n = count[e.id] || 0; out.push(e); });
      var o = Object.assign({}, b);
      if (!o.virtual) {
        var order = (b.sections || []).slice();
        (secs[b.id] || []).forEach(function (s) { if (order.indexOf(s) < 0) order.push(s); });
        o.sections = order.filter(function (s) { return s === 'Mask' || (secs[b.id] || []).indexOf(s) >= 0; });
        o.n = count[b.id] || 0;
      }
      out.push(o);
    });
    cache = { src: defs, list: out };
    return out;
  }
  function cat(id) { var l = cats(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  /* Which category holds a section. */
  function catOfSection(sec) {
    var l = cats();
    for (var i = 0; i < l.length; i++) if ((l[i].sections || []).indexOf(sec) >= 0) return l[i].id;
    return SEC_CAT[sec] || null;
  }

  /* ---------- Icons for effects (by what they are called), else the category's ---------- */
  var ICON_RULES = [
    [/curve|levels/, 'curves'], [/hsl|mixer|selective|calibration|bw-mix|black/, 'develop'], [/grading|wheel|balance|lift|cdl|split-?ton|tone-?map|gradient-map/, 'wheels'],
    [/lut|look|filmic|teal|cinematic|noir|bleach|vintage|golden|nordic|airy|forest|cross|duotone|fade|matte/, 'film'],
    [/white-balance|temperature|kelvin|photo-filter|warm|cool/, 'temp'], [/exposure|bright|highlight|contrast|develop\.basic/, 'sun'],
    [/blur|bokeh|soft-focus|frosted/, 'blur'], [/grain|noise|dust|halftone|pixel/, 'grain'], [/glow|bloom|halation|leak|flare|sun-|ray|streak/, 'glow'],
    [/vignette/, 'radial'], [/sharpen|clarity|texture|high-pass|detail|dehaze|haze|fog/, 'sharpen'], [/perspective|distortion|geometry|warp|displace/, 'perspective'],
    [/shadow/, 'shadow'], [/reflection/, 'reflect'], [/liquify/, 'liquify'], [/dodge|burn/, 'dodge'], [/heal|spot|blemish|clone|red-eye/, 'heal'],
    [/skin|face|eye|lip|teeth|portrait|contour|shine/, 'portrait'], [/light|catch|rim|relight/, 'bulb'], [/blend|apply-image|match|ambient|wrap|edge/, 'composite'],
    [/saturation|vibrance|colou?r|hue|tint/, 'color']
  ];
  function iconOf(d) {
    var ui = d && d.ui || {};
    if (ui.icon && X.I[ui.icon]) return ui.icon;
    var k = norm(d.id) + ' ' + norm(d.name);
    for (var i = 0; i < ICON_RULES.length; i++) if (ICON_RULES[i][0].test(k)) return ICON_RULES[i][1];
    var c = cat(catOf(d).id);
    return (c && c.icon) || 'fx';
  }
  /* What a card says under its name. agent.summary is written for agents ("in linear light, in stops", "scene-referred"),
     so the effects a person meets first get a plain line here; a registration can give its own with ui.blurb. Search still
     reads agent.summary. */
  var PLAIN = {
    'develop.basic': 'The everyday fixes in one card: white balance, exposure, contrast, highlights and shadows.',
    'develop.tonemap': 'Fits a very bright and very dark scene (an HDR merge) into one natural-looking picture.',
    exposure: 'Makes the whole photo brighter or darker. +1 is twice as bright.',
    contrast: 'Makes darks darker and lights lighter, or flattens them.',
    'highlights-shadows': 'Brings back detail in bright skies and dark corners.',
    levels: 'Sets what counts as pure black and pure white, and the mid-tones.',
    curves: 'Fine control of brightness from shadows to highlights by bending a line.',
    'tone-curve': 'Shape the darks, mid-tones and lights with four simple sliders.',
    'hue-curves': 'Change one colour only, for example make the blues deeper.',
    temperature: 'Warmer or cooler, set as the colour of the light in Kelvin.',
    'white-balance': 'Fixes a yellow or blue cast so whites look white.',
    saturation: 'Stronger or softer colour overall.',
    vibrance: 'Boosts dull colours and leaves skin and bright colours alone.',
    'photo-filter': 'A warm, cool or coloured filter, like one on a camera lens.',
    'skin-tone': 'Evens out skin colour without touching the rest.',
    calibration: 'Shifts the camera\u2019s reds, greens and blues for a different colour feel.',
    hsl: 'Change the hue, strength and brightness of each colour on its own.',
    'selective-color': 'Add or remove ink in reds, yellows, greens and more, as in print.',
    'bw-mix': 'Black and white, with control over how light each colour turns.',
    'channel-mixer': 'Mix the red, green and blue channels for unusual colour or mono looks.',
    'color-grading': 'Colour wheels that tint the shadows, mid-tones and highlights.',
    'lift-gamma-gain': 'Film-style controls for the blacks, mid-tones and whites.',
    'color-balance': 'Push shadows, mid-tones or highlights towards a colour.',
    'gradient-map': 'Repaints the photo\u2019s tones with colours you choose.',
    lut: 'Apply a ready-made colour look, or your own .cube file.',
    'develop.detail': 'Sharpening and noise reduction for camera RAW photos.',
    sharpen: 'Crisper edges and detail.',
    'smart-sharpen': 'Rescues a slightly blurry or shaken photo.',
    clarity: 'Adds punch to mid-tones. Lower it for a softer, gentler look.',
    texture: 'Brings out or smooths fine detail such as skin, leaves and fabric.',
    dehaze: 'Cuts through haze and fog, or adds some.',
    'noise-reduction': 'Smooths the speckles in photos taken in low light.',
    'high-pass': 'Keeps only fine detail, for sharpening with a blend mode.',
    'develop.lens': 'Fixes lens bending, dark corners and colour fringes.',
    'gaussian-blur': 'A smooth, even blur.',
    vignette: 'Darkens or lightens the edges of the photo.',
    'lens-blur': 'A soft background blur like a camera with a wide aperture.',
    'tilt-shift': 'A sharp band with blur above and below: the miniature look.',
    'iris-blur': 'Keeps an oval area sharp and blurs around it.',
    'motion-blur': 'Blur in one direction, as if something moved.',
    liquify: 'Push, pull, twirl and pinch parts of the photo with a brush.',
    'face-liquify': 'Reshape a face with sliders: width, jaw, eyes, nose, smile.',
    grain: 'Adds fine film-like grain.',
    'film-grain': 'Realistic film grain that stays out of the highlights.',
    glow: 'A soft glow around bright parts, for neon and lights.',
    'light-leak': 'A warm streak of light from the edge, like old film.',
    fade: 'A faded, matte print look.',
    duotone: 'Two colours only, like a two-ink poster.',
    'drop-shadow': 'A shadow behind a cut-out or shape.',
    'contact-shadow': 'A soft dark line where an object touches the ground, so it sits there.',
    'cast-shadow': 'A shadow on the ground from a light you place.',
    'floating-shadow': 'A soft oval shadow under an object that seems to hover.',
    'studio-shadow': 'A soft product shadow with angle, distance and size.',
    'floor-reflection': 'A mirror reflection on a shiny floor.',
    'refine-edge': 'Cleans up the edge of a cut-out: smooths, softens or tightens it.',
    'light-wrap': 'Lets background light spill over a cut-out\u2019s edge so it blends in.',
    'match-color': 'Makes a pasted subject take on the background\u2019s colours.',
    'blend-options': 'How this layer mixes with the layers under it.',
    relight: 'Adds a light to the photo: sun, bulb or spotlight, with shadows.',
    'rim-light': 'A light from behind that outlines the subject.',
    catchlight: 'Small sparkles of light in the eyes.',
    'portrait-retouch': 'Skin, eyes, teeth and lips in one card with simple sliders.',
    'frequency-separation': 'Smooths skin tone and colour while keeping its texture.',
    'skin-smoothing': 'Softer skin that keeps its natural texture.',
    'blemish-removal': 'Reduces small spots on skin automatically.',
    'dodge-burn': 'Paint to lighten or darken parts of the photo.',
    'spot-heal': 'Removes spots and small objects you brush over.',
    'red-eye': 'Removes red eyes from a flash photo.'
  };
  function summary(d) { return (d && ((d.ui && d.ui.blurb) || PLAIN[d.id] || (d.agent && d.agent.summary) || d.summary || d.description)) || ''; }

  /* ---------- Favourites and recently used (this device) ---------- */
  var FAV = 'le-expert-favs', REC = 'le-expert-recent';
  function list(k) { var v = X.lsGet(k, []); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; }
  function isFav(id) { return list(FAV).indexOf(id) >= 0; }
  function setFav(id, on) {
    var l = list(FAV).filter(function (x) { return x !== id; });
    if (on) l.unshift(id);
    X.lsSet(FAV, l.slice(0, 40));
    X.emit('favs', l);
    return on;
  }
  function touch(id) {
    if (!id) return;
    var l = list(REC);
    if (l[0] === id) return;
    l = [id].concat(l.filter(function (x) { return x !== id; })).slice(0, 8);
    X.lsSet(REC, l);
    X.emit('recent', l);
  }
  function known(ids) { return ids.map(function (id) { return X.def(id); }).filter(Boolean); }

  /* ---------- History: the undo stack described in words ---------- */
  function index(layers) { var o = {}; (layers || []).forEach(function (l) { if (l && l.id) o[l.id] = l; }); return o; }
  function lname(l) { return (l && (l.name || (l.type === 'text' && l.text ? String(l.text).slice(0, 24) : '') || ({ image: 'Photo', adjust: 'Adjustment', text: 'Text', group: 'Group' }[l.type]) || 'Layer')) || 'Layer'; }
  function fxName(t) { var d = X.def(t); return (d && d.name) || t; }
  function paramLabel(t, k) { var d = X.def(t), ps = d && d.params && d.params[k]; return X.panel && X.panel.labelOf ? X.panel.labelOf(k, ps) : k; }
  var PROP = [['x', 'Moved'], ['y', 'Moved'], ['w', 'Resized'], ['h', 'Resized'], ['rotation', 'Rotated'], ['opacity', 'Opacity'], ['blend', 'Blend mode'], ['visible', 'Visibility'], ['locked', 'Lock'], ['name', 'Renamed'],
    ['text', 'Text'], ['crop', 'Crop'], ['adjust', 'Photo adjustments'], ['filter', 'Filter'], ['cutout', 'Background removed'], ['transform', 'Transform'], ['raw', 'RAW develop']];
  function same(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  function describe(a, b) {
    var A = index(a.layers), B = index(b.layers), k, i;
    for (k in B) if (!A[k]) return { label: 'Added ' + lname(B[k]).toLowerCase(), sub: lname(B[k]), icon: 'plus' };
    for (k in A) if (!B[k]) return { label: 'Deleted ' + lname(A[k]).toLowerCase(), sub: lname(A[k]), icon: 'trash' };
    for (k in B) {
      var la = A[k], lb = B[k];
      if (same(la, lb)) continue;
      if (!same(la.fx, lb.fx)) {
        var fa = la.fx || [], fb = lb.fx || [], ia = index(fa), ib = index(fb);
        for (i = 0; i < fb.length; i++) if (!ia[fb[i].id]) return { label: 'Added ' + fxName(fb[i].type), sub: lname(lb), icon: 'fx', type: fb[i].type };
        for (i = 0; i < fa.length; i++) if (!ib[fa[i].id]) return { label: 'Removed ' + fxName(fa[i].type), sub: lname(lb), icon: 'x', type: fa[i].type };
        for (i = 0; i < fb.length; i++) {
          var e1 = ia[fb[i].id], e2 = fb[i];
          if (same(e1, e2)) continue;
          if ((e1.on === false) !== (e2.on === false)) return { label: (e2.on === false ? 'Turned off ' : 'Turned on ') + fxName(e2.type), sub: lname(lb), icon: e2.on === false ? 'eyeOff' : 'eye', type: e2.type };
          var pa = e1.p || {}, pb = e2.p || {};
          var keys = Object.keys(pb).concat(Object.keys(pa));
          for (var j = 0; j < keys.length; j++) if (!same(pa[keys[j]], pb[keys[j]])) return { label: fxName(e2.type) + ': ' + paramLabel(e2.type, keys[j]), sub: lname(lb), icon: 'develop', type: e2.type };
          if (!same(e1.mask, e2.mask)) return { label: fxName(e2.type) + ' mask', sub: lname(lb), icon: 'mask', type: e2.type };
          return { label: fxName(e2.type) + ' settings', sub: lname(lb), icon: 'develop', type: e2.type };
        }
        return { label: 'Reordered effects', sub: lname(lb), icon: 'layers' };
      }
      var M = X.doc.MASK;
      if (!same(la[M], lb[M])) return { label: 'Layer mask', sub: lname(lb), icon: 'mask' };
      for (i = 0; i < PROP.length; i++) if (!same(la[PROP[i][0]], lb[PROP[i][0]])) return { label: PROP[i][1], sub: lname(lb), icon: 'move' };
      return { label: 'Edited ' + lname(lb).toLowerCase(), sub: lname(lb), icon: 'develop' };
    }
    var oa = (a.layers || []).map(function (l) { return l.id; }).join(), ob = (b.layers || []).map(function (l) { return l.id; }).join();
    if (oa !== ob) return { label: 'Layer order', sub: '', icon: 'layers' };
    if (!same(a.background, b.background)) return { label: 'Background', sub: '', icon: 'image' };
    if (a.width !== b.width || a.height !== b.height) return { label: 'Canvas size', sub: a.width + ' × ' + a.height + ' → ' + b.width + ' × ' + b.height, icon: 'fit' };
    return { label: 'Edit', sub: '', icon: 'develop' };
  }
  var MAX_STEPS = 60;
  /* { steps: [{ i, label, sub, icon, future }], cur } for the studio's scene; step 0 is the oldest state kept. */
  function history(scene) {
    if (!scene || !scene._hist || typeof scene._snapshot !== 'function') return { steps: [], cur: 0 };
    var H = scene._hist, undo = H.undo.slice(-MAX_STEPS), redo = H.redo.slice(-MAX_STEPS).reverse();
    var raw = undo.concat([scene._snapshot()]).concat(redo), docs = [];
    for (var i = 0; i < raw.length; i++) { try { docs.push(JSON.parse(raw[i])); } catch (e) { docs.push({ layers: [] }); } }
    var cur = undo.length, skipped = H.undo.length - undo.length, steps = [];
    steps.push({ i: 0, label: skipped ? 'Earlier steps (' + skipped + ')' : 'Opened', sub: skipped ? 'Older than the steps below' : 'Where this session started', icon: skipped ? 'more' : 'image', future: cur < 0 });
    for (i = 1; i < docs.length; i++) { var s = describe(docs[i - 1], docs[i]); s.i = i; s.future = i > cur; steps.push(s); }
    return { steps: steps, cur: cur };
  }
  /* Go to step i of history(scene): undo or redo the difference. */
  function goTo(scene, i) {
    var hst = history(scene), n = i - hst.cur;
    for (; n < 0; n++) scene.undo();
    for (; n > 0; n--) scene.redo();
  }

  X.inspector = {
    BASE: BASE, cats: cats, cat: cat, catOf: catOf, secOf: secOf, catOfSection: catOfSection, iconOf: iconOf, summary: summary,
    isFav: isFav, setFav: setFav, favs: function () { return known(list(FAV)); }, touch: touch, recent: function () { return known(list(REC)); },
    history: history, goTo: goTo, describe: describe
  };
})(window);

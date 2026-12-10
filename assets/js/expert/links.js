/* JustEdit Expert: deep links (docs/EXPERT-UI.md "Links"). The studio's boot hook reads the address once, opens Expert
 * for the visit and hands the rest here:
 *   /studio/?mode=expert&tab=develop|mask|layers|scopes     bring that panel forward (a pane on desktop, a tab elsewhere)
 *   /studio/?mode=expert&tool=heal|clone|patch|redeye|dodge|liquify|light|brush|gradient
 *   /studio/?mode=expert&add=<effect id>                    add that effect to the photo
 *   /studio/?mode=expert&tab=develop&cat=<category id>       show that page of the develop panel (light, colour, creative, composite...)
 * A tool or an effect needs a photo: with none open the link waits for the first one (the effect says so in one line).
 * Unknown values are ignored without a message. Nothing here is remembered.
 *
 * X.links.entries: the named features a link opens, as plain data for the site search ({ id, name, about, keywords, url }).
 * A develop effect a RAW photo already has (Lens corrections, Develop) is shown, not added a second time. */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X) return;
  var TOOLS = ['heal', 'clone', 'patch', 'redeye', 'dodge', 'liquify', 'light', 'brush', 'gradient'];
  /* Named Expert features for camera RAW work (Dec 2026 round), each with the link that opens it. */
  function E(id, name, about, keywords, q) { return { id: id, name: name, about: about, keywords: keywords, url: '/studio/?mode=expert&' + q }; }
  var ENTRIES = [
    E('lens-profile', 'Automatic lens corrections', 'Fixes distortion, dark corners and colour fringes with the lens data your camera stores in the RAW file.',
      ['lens correction', 'lens profile', 'distortion', 'barrel distortion', 'pincushion', 'vignetting', 'dark corners', 'chromatic aberration', 'colour fringes', 'purple fringing', 'defringe', 'camera raw', 'raw lens'], 'tab=develop&add=develop.lens'),
    E('raw-auto-tone', 'Auto tone for RAW photos', 'Sets exposure, highlights, shadows, whites and blacks from the RAW photo itself.',
      ['auto tone', 'auto exposure', 'raw exposure', 'develop raw', 'white balance as shot', 'camera raw', 'tone curve'], 'tab=develop&add=develop.basic'),
    E('perspective', 'Perspective and keystone correction', 'Straightens converging lines of buildings, tilted horizons and documents shot at an angle, automatically or by hand.',
      ['perspective correction', 'keystone', 'converging lines', 'straighten buildings', 'upright', 'architecture', 'straighten horizon', 'horizon', 'rotate', 'tilt', 'shear'], 'tab=develop&add=perspective'),
    E('tone-equalizer', 'Tone equalizer', 'Brightens or darkens each band of brightness separately while keeping local contrast, for backlit and high-contrast scenes.',
      ['tone equalizer', 'zones', 'shadows', 'highlights', 'backlit', 'high contrast', 'dynamic range', 'dodge and burn by tone', 'ev bands'], 'tab=develop&add=tone-equalizer'),
    E('film-negative', 'Film negative to positive', 'Turns a photographed or scanned film negative into a natural positive, with the film base and colour balance read for you.',
      ['film negative', 'invert negative', 'negative scan', 'film scanning', 'negadoctor', 'orange mask', 'colour negative', 'black and white negative'], 'tab=develop&add=film-negative'),
    E('hot-pixels', 'Hot pixel removal', 'Removes single bright or coloured points left by long exposures, high ISO or a warm sensor, and keeps small stars.',
      ['hot pixels', 'stuck pixels', 'dead pixels', 'long exposure dots', 'sensor dots', 'night sky specks', 'astro'], 'tab=develop&add=hot-pixels'),
    E('raw-noise', 'Noise reduction matched to the photo', 'Measures the noise in a camera RAW and sets the noise reduction to match, with a slower best-quality method.',
      ['noise reduction', 'denoise', 'profiled denoise', 'high iso', 'grain', 'non-local means', 'noisy photo', 'night photo noise'], 'tab=develop&add=develop.detail')
  ];
  var pending = null, timer = 0, hint = '';

  function photo() {
    var c = global.LEStudio, W = X.workspace, id = W && W.target && W.target(), l = id && X.doc.layer(id);
    if (l && l.type === 'image') return l;
    var b = c && c.S && c.S.project && c.targetImage && c.targetImage();
    return b && b.type === 'image' ? b : null;
  }
  function run() {
    var p = pending, l = photo();
    if (!p || !l || !X.workspace.active()) return;
    pending = null;
    /* The photo is open: the "Open a photo" line has done its job and would otherwise sit over the canvas for seconds. */
    if (hint && X.tools.dropToast) X.tools.dropToast(hint);
    hint = '';
    if (p.add) {
      /* A develop entry a RAW photo already has is shown rather than added twice (they run once, in a fixed order). */
      var have = /^develop\./.test(p.add) && X.doc.firstOfType ? X.doc.firstOfType(l.id, p.add) : null;
      var d = X.def(p.add), fxId = have ? have.id : X.doc.addFx(l.id, p.add, { append: true }, X.gesture());
      var dev = X.workspace.components().develop;
      if (dev && d) { if (dev.reveal) dev.syncNow(); if (!(dev.reveal && dev.reveal(d.id, false))) dev.open(d.section, true); }
      X.emit('fx-select', { layerId: l.id, type: p.add, fxId: fxId });
    }
    if (p.tool) X.tools.activate(p.tool);
  }
  /* A new design is announced before its photo is in place, so the wait is a light poll (two property reads) that ends
     with the first photo, or with the workspace. */
  function wait() {
    if (timer) return;
    timer = setInterval(function () { if (!pending || !X.workspace.active()) { clearInterval(timer); timer = 0; return; } run(); if (!pending) { clearInterval(timer); timer = 0; } }, 300);
  }
  X.links = function (o) {
    o = o || {};
    var W = X.workspace, c = global.LEStudio;
    if (!W || !W.active()) return;
    var tool = o.tool && TOOLS.indexOf(String(o.tool)) >= 0 && X.tools.get(String(o.tool)) && !X.tools.get(String(o.tool)).placeholder ? String(o.tool) : null;
    /* After the effect library: its arrival rebuilds the panels, which would undo a focus or a scroll. */
    var ready = global.LE.fxBoot && global.LE.fxBoot.load ? global.LE.fxBoot.load().catch(function () {}) : Promise.resolve();
    return ready.then(function () {
      if (!W.active()) return;
      if (o.tab) W.show(String(o.tab));
      /* &cat=<category id> shows that page of the develop panel (a page about shadows lands on Composite, not on Light). */
      var dev = o.cat && W.components().develop;
      if (dev && dev.cats && dev.cats().indexOf(String(o.cat)) >= 0) dev.cat(String(o.cat));
      var d = o.add ? X.def(String(o.add)) : null;
      if (!d && !tool) return;
      pending = { add: d ? d.id : null, tool: tool };
      if (photo()) { run(); return; }
      wait();
      if (d) hint = 'Open a photo: “' + (d.name || d.id) + '” will be added to it.';
      else if (tool) hint = 'Open a photo: the ' + ((X.tools.get(tool) || {}).label || (X.tools.get(tool) || {}).name || tool) + ' tool will be ready on it.';
      if (hint && c && c.toast) c.toast(hint, { ms: 7000 });
    });
  };
  X.links.entries = ENTRIES.map(function (e) { return { id: e.id, name: e.name, about: e.about, keywords: e.keywords.slice(), url: e.url }; });
  X.on('leave', function () { pending = null; });
})(window);

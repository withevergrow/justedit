/* JustEdit premium looks: thirty studio-grade grades for portraits, scenes and products, built from the effect renderer's
   own entries (assets/js/fx: curves, tone curve, colour grading, HSL, skin, clarity, glow, halation, grain, vignette, shaped
   light). Plain data, no renderer needed to read it: the Filters panel (le-studio-looks.js), the recipes catalogue
   (le-recipes-v2.js, "Expert looks") and agents (the looks.apply action, once LE.fx is loaded) all read this one list.

   A look on a photo is a run of ordinary entries in layer.fx with ids "look.<id>.<n>". Strength (0-100) is each entry's
   amount, so 0 draws the photo unchanged and the slider never re-plans the stack. Every look starts with a `curves` entry,
   one of the effects with a CPU path, so a device without WebGL2 still shows the look's tone and colour (the spatial and
   OKLab refinements need the graphics chip). Lengths scale with the layer box (reference 1,500 document pixels), so a look
   reads the same on a 600 px sticker and a 6,000 px print.

   LE.looks.list() / get(id) / entries(id, { strength, box }) / stack(fx, id, opts) / strip(fx) / current(layer) / attach(FX) */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.looks && LE.looks.version) return;

  var VERSION = 1;
  var ID = /^look\.([a-z][a-z0-9-]{1,30})\.(\d{1,2})$/;

  /* ---------- Small builders ---------- */
  function e(type, p, mask) { return { type: type, on: true, amount: 1, blend: 'normal', mask: mask || null, p: p }; }
  /* HSL mixer from eight [h, s, l] triples: red, orange, yellow, green, aqua, blue, purple, magenta. */
  function mix(rows) { return rows.map(function (r) { return { h: r[0], s: r[1], l: r[2] }; }); }
  var Z = [0, 0, 0];
  function wheel(h, a, l) { return { h: h, a: a, l: l || 0 }; }
  function linear(x0, y0, x1, y1, feather) { return { on: true, invert: false, parts: [{ kind: 'linear', mode: 'add', x0: x0, y0: y0, x1: x1, y1: y1, feather: feather == null ? 1 : feather }] }; }
  function radial(cx, cy, rx, ry, feather, invert) { return { on: true, invert: !!invert, parts: [{ kind: 'radial', mode: 'add', cx: cx, cy: cy, rx: rx, ry: ry, rotation: 0, feather: feather == null ? 0.8 : feather }] }; }
  function lumaMask(min, max, soft) { return { on: true, invert: false, parts: [{ kind: 'luma', mode: 'add', min: min, max: max, soft: soft }] }; }

  /* ---------- The catalogue ----------
     Each recipe is fn(L) → entries, where L.px(v) scales a length in document pixels to the layer box. Order inside a look:
     base curves (CPU-capable) → retouch → light → colour → local contrast → glow → vignette → sharpening → grain. */
  var LOOKS = [
    /* ===== Portrait ===== */
    { id: 'luminous-skin', name: 'Luminous Skin', group: 'portrait', popular: true, strength: 85, cover: 'people-02',
      summary: 'Beauty retouch: even, glowing skin that keeps its pores, softly lifted light and clean, flattering colour.',
      tags: ['beauty', 'skin', 'soft'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.015], [0.25, 0.27], [0.6, 0.64], [1, 0.99]], r: [[0, 0], [0.5, 0.51], [1, 1]], b: [[0, 0.01], [0.5, 0.49], [1, 0.99]] } }),
        e('skin-smoothing', { smoothness: 42, texture: -4, evenTone: 34, edges: 62, size: L.size(), skin: 'auto' }),
        e('shine-reduction', { amount: 38, size: L.size(), skin: 'auto' }),
        e('skin-tone', { uniformity: 30, evenness: 16, hue: 3, saturation: -3, lightness: 5 }),
        e('tone-curve', { lights: 7, shadows: 8, darks: -3, mode: 'luminosity' }),
        e('color-grading', { highlights: wheel(42, 0.07), shadows: wheel(250, 0.04), blending: 60 }),
        e('soft-focus', { amount: 16, style: 'diffusion', radius: L.px(22), brightness: 0 }),
        e('vibrance', { amount: 8, protect: 92 })
      ]; } },
    { id: 'editorial-matte', name: 'Editorial Matte', group: 'portrait', popular: true, strength: 90, cover: 'people-06',
      summary: 'Fashion-editorial print: lifted inky blacks, calm muted colour, cool shadows against warm skin, fine grain.',
      tags: ['matte', 'editorial', 'fashion'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.085], [0.2, 0.2], [0.55, 0.56], [0.85, 0.86], [1, 0.95]], b: [[0, 0.03], [0.5, 0.5], [1, 0.97]] } }),
        e('skin-smoothing', { smoothness: 22, texture: 0, evenTone: 24, edges: 60, size: L.size(), skin: 'auto' }),
        e('color-grading', { shadows: wheel(200, 0.2, -0.02), midtones: wheel(30, 0.03), highlights: wheel(40, 0.08), blending: 65, balance: -5 }),
        e('hsl', { mixer: mix([[0, -6, 0], [-2, -8, 3], [-8, -22, 0], [18, -38, -6], [-6, -20, -4], [-8, -18, -6], [0, -20, 0], [0, -18, 0]]) }),
        e('vibrance', { amount: -10, protect: 80 }),
        e('texture', { amount: -6, size: 1 }),
        e('film-grain', { amount: 14, size: L.px(1.1, 0.6), roughness: 45, color: 8, response: 80, seed: 11 })
      ]; } },
    { id: 'window-light', name: 'Window Light', group: 'portrait', popular: true, strength: 85, cover: 'people-04',
      summary: 'Soft north-window light: a gentle fall-off across the face, open shadows, quiet daylight colour.',
      tags: ['natural', 'soft', 'daylight'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.02], [0.3, 0.3], [0.7, 0.71], [1, 0.97]], b: [[0, 0.015], [0.5, 0.505], [1, 1]] } }),
        e('exposure', { ev: 0.36 }, linear(0, 0.35, 0.8, 0.6, 1)),
        e('exposure', { ev: -0.45 }, linear(1, 0.6, 0.35, 0.4, 1)),
        e('highlights-shadows', { highlights: -16, shadows: 18, whites: -4, blacks: -6 }),
        e('skin-smoothing', { smoothness: 20, texture: -2, evenTone: 22, edges: 60, size: L.size(), skin: 'auto' }),
        e('color-grading', { shadows: wheel(215, 0.07), highlights: wheel(44, 0.06), blending: 70 }),
        e('vibrance', { amount: -4, protect: 90 }),
        e('vignette', { amount: -14, style: 'highlight', midpoint: 45, roundness: 20, feather: 80, highlights: 20, color: '#000000', center: { x: 0.45, y: 0.45 } })
      ]; } },
    { id: 'chiaroscuro', name: 'Chiaroscuro', group: 'portrait', strength: 90, cover: 'people-08',
      summary: 'Warm low-key portrait in the old-master manner: one pool of light on the face, deep amber shadows.',
      tags: ['low key', 'dramatic', 'warm'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.18, 0.1], [0.45, 0.4], [0.75, 0.76], [1, 0.97]], r: [[0, 0.01], [0.5, 0.52], [1, 1]], b: [[0, 0], [0.5, 0.46], [1, 0.95]] } }),
        e('exposure', { ev: -0.42 }, radial(0.47, 0.38, 0.34, 0.42, 0.9, true)),
        e('exposure', { ev: 0.14 }, radial(0.45, 0.36, 0.26, 0.32, 0.9)),
        e('tone-curve', { darks: -14, shadows: -10, lights: 6, mode: 'luminosity' }),
        e('color-grading', { shadows: wheel(28, 0.16, -0.02), midtones: wheel(32, 0.06), highlights: wheel(42, 0.12), blending: 55 }),
        e('vibrance', { amount: -8, protect: 85 }),
        e('clarity', { amount: 10, radius: L.px(40), halo: 70, midtones: 75 }),
        e('vignette', { amount: -38, style: 'highlight', midpoint: 32, roundness: 10, feather: 85, highlights: 35, color: '#000000', center: { x: 0.47, y: 0.42 } }),
        e('film-grain', { amount: 12, size: L.px(1.2, 0.6), roughness: 50, color: 6, response: 75, seed: 23 })
      ]; } },
    { id: 'high-key-studio', name: 'High-Key Studio', group: 'portrait', strength: 85, cover: 'people-01',
      summary: 'Bright fashion studio: clean near-white backdrop, luminous skin, airy shadows and crisp eyes and hair.',
      tags: ['bright', 'fashion', 'clean'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.04], [0.25, 0.3], [0.6, 0.69], [0.9, 0.96], [1, 1]] } }),
        e('exposure', { ev: 0.18 }),
        e('skin-smoothing', { smoothness: 28, texture: -2, evenTone: 26, edges: 62, size: L.size(), skin: 'auto' }),
        e('tone-curve', { highlights: 10, lights: 8, darks: 6, shadows: 12, mode: 'luminosity' }),
        e('selective-color', { method: 'absolute', whitesY: -6, whitesK: -6, neutralsY: -2 }),
        e('hsl', { mixer: mix([[0, -6, 2], [0, -8, 6], [-4, -12, 4], [0, -10, 4], Z, [0, -6, 4], Z, Z]) }),
        e('vibrance', { amount: -4, protect: 90 }),
        e('sharpen', { amount: 45, radius: L.px(0.9, 0.5), threshold: 3, masking: 60, halo: 60 })
      ]; } },
    { id: 'silver-gelatin', name: 'Silver Gelatin', group: 'portrait', strength: 100, cover: 'people-03',
      summary: 'Fine-art black and white: luminous skin, a long rich tonal scale, deep blacks and a faint warm tone.',
      tags: ['black and white', 'fine art', 'mono'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.02], [0.18, 0.13], [0.5, 0.5], [0.82, 0.87], [1, 0.98]] } }),
        e('bw-mix', { convert: true, reds: 72, yellows: 88, greens: 38, cyans: 32, blues: -8, magentas: 62, tintHue: 38, tint: 7 }),
        e('tone-curve', { darks: -12, lights: 8, highlights: -6, mode: 'luminosity' }),
        e('clarity', { amount: 14, radius: L.px(35), halo: 65, midtones: 70 }),
        e('vignette', { amount: -20, style: 'highlight', midpoint: 42, roundness: 0, feather: 75, highlights: 25, color: '#000000', center: { x: 0.5, y: 0.45 } }),
        e('film-grain', { amount: 24, size: L.px(1.3, 0.7), roughness: 55, color: 0, response: 70, seed: 7 })
      ]; } },
    { id: 'golden-skin', name: 'Golden Skin Glow', group: 'portrait', strength: 80, cover: 'people-05',
      summary: 'Late-sun warmth on skin: honeyed highlights, a soft halo of light, rich but believable colour.',
      tags: ['warm', 'glow', 'sun'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.02], [0.3, 0.31], [0.7, 0.73], [1, 1]], r: [[0, 0.01], [0.5, 0.53], [1, 1]], g: [[0, 0], [0.5, 0.505], [1, 0.995]], b: [[0, 0.02], [0.5, 0.47], [1, 0.96]] } }),
        e('skin-smoothing', { smoothness: 24, texture: 0, evenTone: 24, edges: 60, size: L.size(), skin: 'auto' }),
        e('skin-tone', { uniformity: 24, evenness: 12, hue: 4, saturation: 4, lightness: 4 }),
        e('color-grading', { highlights: wheel(40, 0.12, 0.02), midtones: wheel(30, 0.06), shadows: wheel(24, 0.05), blending: 60, balance: 10 }),
        e('bloom', { amount: 18, threshold: 0.72, knee: 0.6, radius: L.px(60), color: '#ffd9a8' }),
        e('vibrance', { amount: 10, protect: 85 }),
        e('vignette', { amount: -12, style: 'highlight', midpoint: 50, roundness: 0, feather: 80, highlights: 30, color: '#000000', center: { x: 0.5, y: 0.45 } })
      ]; } },
    { id: 'cover-crisp', name: 'Cover Crisp', group: 'portrait', strength: 85, cover: 'people-07',
      summary: 'Magazine-cover finish: refined skin, sculpted mid-tone detail, clear eyes and print-ready sharpness.',
      tags: ['magazine', 'crisp', 'beauty'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.22, 0.19], [0.5, 0.51], [0.8, 0.83], [1, 1]] } }),
        e('skin-smoothing', { smoothness: 32, texture: 4, evenTone: 30, edges: 70, size: L.size(), skin: 'auto' }),
        e('shine-reduction', { amount: 30, size: L.size(), skin: 'auto' }),
        e('highlights-shadows', { highlights: -12, shadows: 10, whites: 10, blacks: -8 }),
        e('hsl', { mixer: mix([[0, -6, 0], [0, -4, 4], [-4, -6, 2], Z, [0, 6, 0], [0, 8, -4], Z, [0, -4, 0]]) }),
        e('vibrance', { amount: 12, protect: 90 }),
        e('clarity', { amount: 12, radius: L.px(30), halo: 70, midtones: 80 }),
        e('sharpen', { amount: 70, radius: L.px(0.8, 0.5), threshold: 4, masking: 55, halo: 60 })
      ]; } },
    { id: 'cinematic-portrait', name: 'Cinematic Portrait', group: 'portrait', strength: 85, cover: 'people-06',
      summary: 'A frame from a feature film: teal shadows against warm skin, soft filmic contrast, halation and grain.',
      tags: ['cinema', 'teal', 'film'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.035], [0.25, 0.22], [0.7, 0.72], [1, 0.97]], r: [[0, 0], [0.5, 0.51], [1, 1]], b: [[0, 0.05], [0.5, 0.5], [1, 0.95]] } }),
        e('skin-smoothing', { smoothness: 18, texture: 0, evenTone: 20, edges: 60, size: L.size(), skin: 'auto' }),
        e('color-grading', { shadows: wheel(195, 0.36, -0.03), midtones: wheel(200, 0.05), highlights: wheel(34, 0.2), blending: 55, balance: 10 }),
        e('hsl', { mixer: mix([[0, 0, 0], [0, 4, 3], [-10, -14, 0], [30, -40, -12], [-8, 10, -6], [-12, -4, -10], [0, -20, 0], [0, -20, 0]]) }),
        e('tone-curve', { darks: -10, lights: 6, mode: 'luminosity' }),
        e('halation', { amount: 16, threshold: 0.74, radius: L.px(10), color: '#ff4a14' }),
        e('vignette', { amount: -22, style: 'highlight', midpoint: 40, roundness: -20, feather: 80, highlights: 25, color: '#000000', center: { x: 0.5, y: 0.47 } }),
        e('film-grain', { amount: 16, size: L.px(1.2, 0.6), roughness: 50, color: 14, response: 75, seed: 41 })
      ]; } },
    { id: 'clamshell-drama', name: 'Clamshell Drama', group: 'portrait', strength: 85, cover: 'people-02',
      summary: 'Butterfly beauty light with bite: a bright frontal key from above, sculpted cheekbones, a dark falling frame.',
      tags: ['beauty', 'dramatic', 'studio'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.2, 0.15], [0.5, 0.5], [0.8, 0.84], [1, 1]] } }),
        e('skin-smoothing', { smoothness: 30, texture: 2, evenTone: 28, edges: 68, size: L.size(), skin: 'auto' }),
        e('exposure', { ev: 0.32 }, radial(0.5, 0.36, 0.36, 0.42, 0.85)),
        e('exposure', { ev: -0.42 }, radial(0.5, 0.42, 0.5, 0.56, 0.7, true)),
        e('tone-curve', { darks: -12, shadows: -6, lights: 10, highlights: -6, mode: 'luminosity' }),
        e('color-grading', { shadows: wheel(225, 0.08), highlights: wheel(35, 0.05), blending: 60 }),
        e('vibrance', { amount: 4, protect: 92 }),
        e('clarity', { amount: 8, radius: L.px(30), halo: 70, midtones: 80 }),
        e('sharpen', { amount: 55, radius: L.px(0.8, 0.5), threshold: 4, masking: 60, halo: 60 })
      ]; } },

    /* ===== Scene ===== */
    { id: 'late-sun', name: 'Late Sun', group: 'scene', popular: true, strength: 85, cover: 'travel-05',
      summary: 'Golden hour, made right: low warm sun, glowing highlights, cool clean shadows and a soft veil of light.',
      tags: ['golden hour', 'warm', 'sunset'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.02], [0.3, 0.29], [0.7, 0.72], [1, 0.99]], r: [[0, 0], [0.5, 0.53], [1, 1]], b: [[0, 0.03], [0.5, 0.46], [1, 0.9]] } }),
        e('temperature', { temp: 7300, tint: 6, method: 'bradford' }),
        e('color-grading', { highlights: wheel(38, 0.22, 0.03), midtones: wheel(28, 0.08), shadows: wheel(215, 0.1), blending: 55, balance: 10 }),
        e('sun-glow', { amount: 26, position: { x: 0.8, y: 0.16 }, size: 0.75, color: '#ffb35c', veil: 30 }),
        e('bloom', { amount: 12, threshold: 0.8, knee: 0.6, radius: L.px(70), color: '#ffcf96' }),
        e('tone-curve', { lights: 6, darks: -8, mode: 'luminosity' }),
        e('vibrance', { amount: 14, protect: 75 })
      ]; } },
    { id: 'teal-amber', name: 'Teal & Amber', group: 'scene', popular: true, strength: 85, cover: 'street-03',
      summary: 'The blockbuster grade, refined: steel-teal shadows, amber highlights, skin kept natural, filmic roll-off.',
      tags: ['cinema', 'teal', 'orange'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.03], [0.25, 0.22], [0.75, 0.79], [1, 0.97]], r: [[0, 0], [0.5, 0.52], [1, 1]], b: [[0, 0.06], [0.5, 0.49], [1, 0.93]] } }),
        e('color-grading', { shadows: wheel(192, 0.46, -0.04), midtones: wheel(195, 0.06), highlights: wheel(32, 0.34), blending: 55, balance: 6 }),
        e('hsl', { mixer: mix([[0, 0, 0], [0, 10, 4], [-12, -14, 0], [38, -45, -12], [-10, 14, -6], [-16, -4, -10], [0, -18, 0], [0, -15, 0]]) }),
        e('tone-curve', { darks: -12, lights: 8, mode: 'luminosity' }),
        e('halation', { amount: 10, threshold: 0.78, radius: L.px(12), color: '#ff5a1c' }),
        e('vignette', { amount: -18, style: 'highlight', midpoint: 45, roundness: -10, feather: 80, highlights: 25, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('film-grain', { amount: 14, size: L.px(1.2, 0.6), roughness: 50, color: 12, response: 75, seed: 5 })
      ]; } },
    { id: 'nordic-muted', name: 'Nordic Muted', group: 'scene', popular: true, strength: 90, cover: 'nature-02',
      summary: 'Scandinavian calm: pale cool light, softened greens and blues, gentle matte and quiet contrast.',
      tags: ['muted', 'cool', 'matte'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.08], [0.3, 0.32], [0.6, 0.62], [1, 0.95]], b: [[0, 0.03], [0.5, 0.51], [1, 0.99]] } }),
        e('temperature', { temp: 6100, tint: 0, method: 'bradford' }),
        e('hsl', { mixer: mix([[0, -15, 0], [0, -18, 4], [8, -30, 4], [18, -38, 6], [0, -25, 4], [-4, -22, 8], [0, -20, 0], [0, -20, 0]]) }),
        e('vibrance', { amount: -20, protect: 70 }),
        e('color-grading', { shadows: wheel(205, 0.1), highlights: wheel(50, 0.04), blending: 70 }),
        e('clarity', { amount: -6, radius: L.px(40), halo: 60, midtones: 70 }),
        e('film-grain', { amount: 8, size: L.px(1, 0.6), roughness: 40, color: 0, response: 80, seed: 3 })
      ]; } },
    { id: 'moody-forest', name: 'Moody Forest', group: 'scene', strength: 85, cover: 'garden-03',
      summary: 'Deep woodland mood: olive and pine greens, muted yellows, cool shadows and a soft inner glow.',
      tags: ['forest', 'moody', 'green'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.03], [0.25, 0.2], [0.6, 0.6], [1, 0.96]], g: [[0, 0], [0.5, 0.49], [1, 0.98]], b: [[0, 0.04], [0.5, 0.5], [1, 0.95]] } }),
        e('hsl', { mixer: mix([[0, -10, 0], [-4, -12, 0], [-18, -32, -10], [25, -38, -24], [10, -30, -16], [0, -12, -6], Z, Z]) }),
        e('color-grading', { shadows: wheel(195, 0.2, -0.04), highlights: wheel(45, 0.1), blending: 60 }),
        e('tone-curve', { darks: -14, shadows: 6, lights: 4, mode: 'luminosity' }),
        e('clarity', { amount: 14, radius: L.px(45), halo: 65, midtones: 70 }),
        e('soft-focus', { amount: 12, style: 'orton', radius: L.px(30), brightness: 0 }),
        e('vignette', { amount: -26, style: 'highlight', midpoint: 40, roundness: 0, feather: 80, highlights: 20, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('film-grain', { amount: 12, size: L.px(1.2, 0.6), roughness: 50, color: 6, response: 75, seed: 19 })
      ]; } },
    { id: 'blue-hour', name: 'Blue Hour City', group: 'scene', strength: 85, cover: 'arch-03',
      summary: 'Dusk over the city: deep indigo sky, warm windows and street lights that bloom, crisp architecture.',
      tags: ['city', 'dusk', 'blue'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.01], [0.25, 0.2], [0.7, 0.71], [1, 0.98]], r: [[0, 0], [0.5, 0.48], [1, 1]], b: [[0, 0.04], [0.5, 0.54], [1, 1]] } }),
        e('temperature', { temp: 5400, tint: 2, method: 'bradford' }),
        e('color-grading', { shadows: wheel(228, 0.3, -0.03), midtones: wheel(218, 0.1), highlights: wheel(38, 0.2), blending: 50 }),
        e('hsl', { mixer: mix([[0, 6, 0], [0, 16, 6], [-6, 10, 4], [10, -25, -10], [6, 4, -6], [-6, 12, -10], [0, 6, 0], Z]) }),
        e('tone-curve', { darks: -12, lights: 6, mode: 'luminosity' }),
        e('clarity', { amount: 12, radius: L.px(35), halo: 70, midtones: 70 }),
        e('bloom', { amount: 18, threshold: 0.72, knee: 0.5, radius: L.px(60), color: '#ffd2a0' }),
        e('vignette', { amount: -20, style: 'highlight', midpoint: 45, roundness: 0, feather: 80, highlights: 40, color: '#000000', center: { x: 0.5, y: 0.5 } })
      ]; } },
    { id: 'desert-warmth', name: 'Desert Warmth', group: 'scene', strength: 85, cover: 'travel-02',
      summary: 'Sun-baked travel grade: warm terracotta and sand, a pale dusty sky, soft heat in the shadows.',
      tags: ['warm', 'travel', 'sand'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.05], [0.3, 0.31], [0.65, 0.67], [1, 0.97]], r: [[0, 0.01], [0.5, 0.52], [1, 1]], b: [[0, 0.02], [0.5, 0.47], [1, 0.93]] } }),
        e('temperature', { temp: 7100, tint: 5, method: 'bradford' }),
        e('hsl', { mixer: mix([[2, 8, 0], [-4, 12, 4], [-12, -10, 2], [10, -30, -6], [-6, -25, 6], [-10, -28, 8], Z, Z]) }),
        e('color-grading', { shadows: wheel(22, 0.12, 0.02), highlights: wheel(42, 0.12), blending: 60 }),
        e('texture', { amount: 12, size: 1.2 }),
        e('dehaze', { amount: -6 }),
        e('film-grain', { amount: 12, size: L.px(1.2, 0.6), roughness: 50, color: 10, response: 75, seed: 29 })
      ]; } },
    { id: 'morning-mist', name: 'Morning Mist', group: 'scene', strength: 85, cover: 'nature-01',
      summary: 'A still, misty dawn: soft fog towards the horizon, pale warm light breaking through, hushed colour.',
      tags: ['mist', 'soft', 'dawn'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.06], [0.4, 0.43], [0.75, 0.77], [1, 0.97]], b: [[0, 0.03], [0.5, 0.51], [1, 0.98]] } }),
        e('temperature', { temp: 6300, tint: 2, method: 'bradford' }),
        e('haze', { amount: 15, color: '#d9dfe4', source: 'gradient', horizon: 0.45, softness: 60, near: 0, far: 1 }),
        e('soft-focus', { amount: 14, style: 'diffusion', radius: L.px(30), brightness: 0 }),
        e('sun-glow', { amount: 14, position: { x: 0.7, y: 0.28 }, size: 0.9, color: '#ffd6a0', veil: 50 }),
        e('color-grading', { shadows: wheel(210, 0.12), highlights: wheel(45, 0.08), blending: 70 }),
        e('vibrance', { amount: -16, protect: 70 })
      ]; } },
    { id: 'vivid-voyage', name: 'Vivid Voyage', group: 'scene', strength: 80, cover: 'travel-07',
      summary: 'Travel-magazine colour: haze cut, deep clean skies, lush but natural greens and crisp, open detail.',
      tags: ['vivid', 'travel', 'landscape'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.22], [0.75, 0.79], [1, 1]] } }),
        e('dehaze', { amount: 16 }),
        e('highlights-shadows', { highlights: -22, shadows: 16, whites: 6, blacks: -6 }),
        e('hsl', { mixer: mix([[0, 4, 0], [0, 6, 2], [-4, 4, 0], [8, 8, -4], [0, 16, -4], [-4, 14, -12], [0, 6, 0], Z]) }),
        e('vibrance', { amount: 26, protect: 70 }),
        e('clarity', { amount: 16, radius: L.px(35), halo: 65, midtones: 70 }),
        e('texture', { amount: 10, size: 1 }),
        e('vignette', { amount: -12, style: 'highlight', midpoint: 50, roundness: 0, feather: 80, highlights: 30, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('sharpen', { amount: 40, radius: L.px(0.9, 0.5), threshold: 3, masking: 40, halo: 60 })
      ]; } },
    { id: 'neon-nocturne', name: 'Neon Nocturne', group: 'scene', strength: 85, cover: 'street-01',
      summary: 'Night city in neon: magenta and cyan signs that bloom and halate, inky blue shadows, cinematic grain.',
      tags: ['night', 'neon', 'city'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.2, 0.13], [0.6, 0.62], [1, 1]], r: [[0, 0.01], [0.5, 0.5], [1, 1]], b: [[0, 0.05], [0.5, 0.54], [1, 1]] } }),
        e('color-grading', { shadows: wheel(232, 0.32, -0.04), midtones: wheel(270, 0.06), highlights: wheel(320, 0.07), blending: 50 }),
        e('hsl', { mixer: mix([[6, 10, 0], [-6, 10, 0], [-10, -12, -4], [20, -20, -10], [-6, 18, 0], [-6, 16, -6], [0, 18, 4], [0, 22, 4]]) }),
        e('tone-curve', { darks: -16, lights: 6, mode: 'luminosity' }),
        e('bloom', { amount: 28, threshold: 0.65, knee: 0.5, radius: L.px(70), color: '#ffffff' }),
        e('halation', { amount: 22, threshold: 0.6, radius: L.px(14), color: '#ff3d6e' }),
        e('chromatic-aberration', { redCyan: 12, blueYellow: -6, falloff: 2, shift: 0, angle: 0, center: { x: 0.5, y: 0.5 } }),
        e('vignette', { amount: -24, style: 'highlight', midpoint: 40, roundness: 0, feather: 80, highlights: 40, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('film-grain', { amount: 20, size: L.px(1.3, 0.7), roughness: 55, color: 18, response: 70, seed: 13 })
      ]; } },
    { id: 'classic-print', name: 'Classic Print', group: 'scene', strength: 90, cover: 'street-02',
      summary: 'Colour negative on paper: warm creamy highlights, soft blue-green blacks, gentle saturation, real grain.',
      tags: ['film', 'analog', 'print'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.03], [0.25, 0.22], [0.75, 0.79], [1, 0.97]], r: [[0, 0.02], [0.25, 0.24], [0.75, 0.79], [1, 0.98]], g: [[0, 0.02], [0.5, 0.5], [1, 0.97]], b: [[0, 0.07], [0.25, 0.26], [0.75, 0.72], [1, 0.9]] } }),
        e('hsl', { mixer: mix([[0, 6, 0], [-2, 4, 2], [-6, -8, 0], [20, -22, -6], [-6, -10, 0], [-6, -10, -4], Z, Z]) }),
        e('vibrance', { amount: -8, protect: 70 }),
        e('fade', { amount: 16, black: '#1f2422', whites: 0.96, desaturate: 6 }),
        e('halation', { amount: 18, threshold: 0.72, radius: L.px(10), color: '#ff4a14' }),
        e('vignette', { amount: -14, style: 'highlight', midpoint: 45, roundness: 0, feather: 80, highlights: 25, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('film-grain', { amount: 26, size: L.px(1.3, 0.7), roughness: 55, color: 18, response: 75, seed: 31 })
      ]; } },

    /* ===== Product ===== */
    { id: 'pure-white', name: 'Pure White', group: 'product', popular: true, strength: 90, cover: 'still-01',
      summary: 'Commercial white-sweep finish: a true white ground without casts, clean neutral shadows, crisp edges.',
      tags: ['white', 'commercial', 'clean'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.26], [0.75, 0.82], [0.93, 1], [1, 1]] } }),
        e('temperature', { temp: 6700, tint: -2, method: 'bradford' }),
        e('selective-color', { method: 'absolute', whitesC: -4, whitesM: -3, whitesY: -8, whitesK: -10, neutralsY: -3, neutralsM: -1 }),
        e('tone-curve', { highlights: 14, lights: 8, darks: -4, mode: 'luminosity' }),
        e('vibrance', { amount: 10, protect: 50 }),
        e('clarity', { amount: 8, radius: L.px(30), halo: 75, midtones: 70 }),
        e('sharpen', { amount: 60, radius: L.px(0.8, 0.5), threshold: 2, masking: 40, halo: 60 })
      ]; } },
    { id: 'noir-luxe', name: 'Noir Luxe', group: 'product', popular: true, strength: 90, cover: 'still-03',
      summary: 'Luxury dark gloss: deep velvet blacks, polished specular sheen, warm metal and a falling frame.',
      tags: ['luxury', 'dark', 'gloss'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.15], [0.6, 0.58], [0.9, 0.94], [1, 1]], b: [[0, 0.01], [0.5, 0.5], [1, 0.97]] } }),
        e('tone-curve', { highlights: 10, lights: 4, darks: -16, shadows: -12, mode: 'luminosity' }),
        e('color-grading', { shadows: wheel(220, 0.08, -0.02), highlights: wheel(40, 0.08), blending: 50 }),
        e('vibrance', { amount: -6, protect: 60 }),
        e('clarity', { amount: 16, radius: L.px(30), halo: 75, midtones: 65 }),
        e('bloom', { amount: 12, threshold: 0.88, knee: 0.4, radius: L.px(35), color: '#fff1d6' }),
        e('vignette', { amount: -38, style: 'highlight', midpoint: 35, roundness: 0, feather: 85, highlights: 35, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('sharpen', { amount: 50, radius: L.px(0.8, 0.5), threshold: 3, masking: 35, halo: 60 })
      ]; } },
    { id: 'clean-commerce', name: 'Clean Commerce', group: 'product', popular: true, strength: 85, cover: 'still-02',
      summary: 'Crisp e-commerce: accurate colour, balanced exposure, open shadows and surface detail that sells.',
      tags: ['e-commerce', 'crisp', 'accurate'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.25], [0.75, 0.78], [1, 1]] } }),
        e('highlights-shadows', { highlights: -14, shadows: 14, whites: 8, blacks: -6 }),
        e('tone-curve', { lights: 6, darks: -6, mode: 'luminosity' }),
        e('vibrance', { amount: 6, protect: 70 }),
        e('texture', { amount: 16, size: 1 }),
        e('clarity', { amount: 10, radius: L.px(30), halo: 75, midtones: 70 }),
        e('sharpen', { amount: 80, radius: L.px(0.7, 0.5), threshold: 2, masking: 30, halo: 60 })
      ]; } },
    { id: 'harvest-table', name: 'Harvest Table', group: 'product', strength: 85, cover: 'still-04',
      summary: 'Food editorial: warm appetising colour, glossy texture, rich reds and fresh greens, a soft dark edge.',
      tags: ['food', 'warm', 'appetising'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.01], [0.25, 0.22], [0.75, 0.79], [1, 1]], r: [[0, 0], [0.5, 0.52], [1, 1]], b: [[0, 0.01], [0.5, 0.48], [1, 0.96]] } }),
        e('temperature', { temp: 6900, tint: 3, method: 'bradford' }),
        e('hsl', { mixer: mix([[0, 12, -2], [0, 12, 4], [-6, 8, 2], [6, 10, -4], [0, -6, 0], [0, -10, 0], Z, Z]) }),
        e('vibrance', { amount: 14, protect: 40 }),
        e('texture', { amount: 18, size: 1 }),
        e('clarity', { amount: 10, radius: L.px(30), halo: 70, midtones: 70 }),
        e('vignette', { amount: -16, style: 'highlight', midpoint: 45, roundness: 0, feather: 80, highlights: 30, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('sharpen', { amount: 40, radius: L.px(0.8, 0.5), threshold: 3, masking: 30, halo: 60 })
      ]; } },
    { id: 'brilliant-facet', name: 'Brilliant Facet', group: 'product', strength: 85, cover: 'still-03',
      summary: 'Jewellery sparkle: icy clean metal, facet contrast, pin-point highlights that glint, a dark velvet ground.',
      tags: ['jewellery', 'sparkle', 'luxury'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.18], [0.6, 0.6], [0.88, 0.95], [1, 1]] } }),
        e('temperature', { temp: 6300, tint: -1, method: 'bradford' }),
        e('tone-curve', { highlights: 14, lights: 4, darks: -16, mode: 'luminosity' }),
        e('clarity', { amount: 20, radius: L.px(15), halo: 70, midtones: 50 }),
        e('texture', { amount: 14, size: 0.8 }),
        e('vibrance', { amount: 10, protect: 50 }),
        e('bloom', { amount: 16, threshold: 0.9, knee: 0.25, radius: L.px(14), color: '#ffffff' }),
        e('vignette', { amount: -20, style: 'highlight', midpoint: 45, roundness: 0, feather: 80, highlights: 40, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('sharpen', { amount: 100, radius: L.px(0.6, 0.4), threshold: 2, masking: 20, halo: 60 })
      ]; } },
    { id: 'powder-pastel', name: 'Powder Pastel', group: 'product', strength: 85, cover: 'soft-01',
      summary: 'Cosmetics clean pastel: soft powdery light, gentle rose and lilac tones, creamy smooth surfaces.',
      tags: ['cosmetics', 'pastel', 'soft'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.06], [0.35, 0.42], [0.7, 0.76], [1, 0.98]], r: [[0, 0.01], [0.5, 0.51], [1, 1]] } }),
        e('tone-curve', { lights: 8, shadows: 10, darks: 4, mode: 'luminosity' }),
        e('hsl', { mixer: mix([[6, -12, 6], [0, -14, 8], [-6, -20, 6], [8, -24, 6], [0, -16, 8], [0, -16, 10], [0, -8, 8], [0, -6, 6]]) }),
        e('vibrance', { amount: -8, protect: 70 }),
        e('color-grading', { shadows: wheel(330, 0.06), highlights: wheel(30, 0.05), blending: 70 }),
        e('texture', { amount: -6, size: 1 }),
        e('soft-focus', { amount: 10, style: 'diffusion', radius: L.px(25), brightness: 0 })
      ]; } },
    { id: 'cool-steel', name: 'Cool Steel', group: 'product', strength: 85, cover: 'screen-01',
      summary: 'Tech product finish: cool brushed-metal neutrals, glassy deep blacks, precise edges and restrained colour.',
      tags: ['tech', 'cool', 'metal'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.2], [0.75, 0.8], [1, 1]], r: [[0, 0], [0.5, 0.49], [1, 0.99]], b: [[0, 0.02], [0.5, 0.52], [1, 1]] } }),
        e('temperature', { temp: 5800, tint: -2, method: 'bradford' }),
        e('color-grading', { shadows: wheel(215, 0.18, -0.03), midtones: wheel(205, 0.05), highlights: wheel(200, 0.04), blending: 55 }),
        e('hsl', { mixer: mix([[0, -10, 0], [0, -18, 0], [0, -28, 0], [0, -20, 0], [0, 4, 0], [0, 8, -6], Z, Z]) }),
        e('vibrance', { amount: -14, protect: 60 }),
        e('tone-curve', { darks: -12, lights: 8, mode: 'luminosity' }),
        e('clarity', { amount: 16, radius: L.px(30), halo: 75, midtones: 65 }),
        e('vignette', { amount: -18, style: 'highlight', midpoint: 45, roundness: 0, feather: 80, highlights: 35, color: '#000000', center: { x: 0.5, y: 0.5 } }),
        e('sharpen', { amount: 70, radius: L.px(0.7, 0.5), threshold: 2, masking: 30, halo: 60 })
      ]; } },
    { id: 'ice-fresh', name: 'Ice Fresh', group: 'product', strength: 85, cover: 'garden-01',
      summary: 'Beverage freshness: chilled clarity, sparkling droplets, juicy colour and a bright, cool sheen.',
      tags: ['drinks', 'fresh', 'cool'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.25, 0.23], [0.75, 0.8], [1, 1]], b: [[0, 0.01], [0.5, 0.51], [1, 1]] } }),
        e('temperature', { temp: 6200, tint: -1, method: 'bradford' }),
        e('dehaze', { amount: 8 }),
        e('hsl', { mixer: mix([[0, 8, 0], [0, 10, 4], [-4, 8, 2], [4, 12, -2], [0, 18, 4], [0, 10, -2], Z, Z]) }),
        e('vibrance', { amount: 16, protect: 60 }),
        e('texture', { amount: 14, size: 0.9 }),
        e('clarity', { amount: 12, radius: L.px(25), halo: 70, midtones: 65 }),
        e('bloom', { amount: 10, threshold: 0.86, knee: 0.3, radius: L.px(20), color: '#ffffff' }),
        e('sharpen', { amount: 60, radius: L.px(0.7, 0.5), threshold: 2, masking: 30, halo: 60 })
      ]; } },
    { id: 'true-colour', name: 'True Colour', group: 'product', strength: 100, cover: 'travel-03',
      summary: 'Fashion catalogue fidelity: faithful garment colour, even light, open shadows and clear fabric texture.',
      tags: ['fashion', 'catalogue', 'accurate'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0], [0.5, 0.51], [1, 1]] } }),
        e('highlights-shadows', { highlights: -16, shadows: 14, whites: 6, blacks: -4 }),
        e('tone-curve', { lights: 4, darks: -4, mode: 'luminosity' }),
        e('vibrance', { amount: 4, protect: 85 }),
        e('texture', { amount: 12, size: 1 }),
        e('sharpen', { amount: 50, radius: L.px(0.7, 0.5), threshold: 3, masking: 35, halo: 60 })
      ]; } },
    { id: 'airy-lifestyle', name: 'Airy Lifestyle', group: 'product', strength: 85, cover: 'books-02',
      summary: 'Lifestyle brand light: bright, warm and open, soft shadows, natural creamy whites and calm greens.',
      tags: ['lifestyle', 'bright', 'airy'],
      fx: function (L) { return [
        e('curves', { curve: { master: [[0, 0.05], [0.3, 0.35], [0.7, 0.76], [1, 0.99]] } }),
        e('exposure', { ev: 0.12 }),
        e('temperature', { temp: 6750, tint: 2, method: 'bradford' }),
        e('highlights-shadows', { highlights: -12, shadows: 18, whites: 0, blacks: 4 }),
        e('hsl', { mixer: mix([[0, -4, 0], [0, 4, 5], [-4, -10, 4], [10, -18, 6], [0, -12, 6], [0, -12, 8], Z, Z]) }),
        e('vibrance', { amount: -6, protect: 80 }),
        e('color-grading', { highlights: wheel(42, 0.07), shadows: wheel(30, 0.04), blending: 70 }),
        e('soft-focus', { amount: 10, style: 'diffusion', radius: L.px(25), brightness: 0 })
      ]; } }
  ];

  var GROUPS = [
    { id: 'portrait', name: 'Portrait', summary: 'Skin, light and mood for people.' },
    { id: 'scene', name: 'Scene', summary: 'Landscapes, cities and travel.' },
    { id: 'product', name: 'Product', summary: 'Commercial, catalogue and still life.' }
  ];
  var BY = {};
  LOOKS.forEach(function (l) { BY[l.id] = l; });

  /* ---------- Entries ---------- */
  function lengths(box) {
    var side = box && box.w > 0 && box.h > 0 ? Math.max(box.w, box.h) : 1500;
    var k = Math.max(0.2, Math.min(8, side / 1500));
    return {
      k: k,
      /* A length in document pixels for the reference box, scaled to this one (at least `min`). */
      px: function (v, min) { return Math.round(Math.max(min || 0.5, v * k) * 10) / 10; },
      /* Skin-retouch detail size: about a face width / 60 for a head-and-shoulders frame. */
      size: function () { return Math.round(Math.max(1, Math.min(14, 3.2 * k)) * 10) / 10; }
    };
  }
  function clampStrength(s, d) { if (s == null || s === '') return d; s = Number(s); return isFinite(s) ? Math.max(0, Math.min(100, s)) : d; }
  /* The look's entries (fresh objects, no ids) at a strength, sized for a layer box ({ w, h } in document pixels). */
  function entries(id, opts) {
    var look = BY[id];
    if (!look) return null;
    opts = opts || {};
    var s = clampStrength(opts.strength, look.strength) / 100;
    return look.fx(lengths(opts.box)).map(function (x) {
      var c = JSON.parse(JSON.stringify(x));
      c.amount = Math.round(Math.max(0, Math.min(1, (x.amount == null ? 1 : x.amount) * s)) * 10000) / 10000;
      return c;
    });
  }
  /* ---------- Stacks: several looks on one photo ----------
     A look on a layer is the run of entries whose ids are "look.<id>.<n>"; its strength is their amount, its switch their `on`.
     Looks run in the order they sit in layer.fx, after the person's own entries. Every helper is pure: it takes a stack and
     answers with a new one, so a caller writes it in one scene update (one undo step). A look sits on a layer at most once. */
  function ours(x) { return !!x && typeof x.id === 'string' && ID.test(x.id); }
  function lookOf(x) { var m = ours(x) && ID.exec(x.id); return m && BY[m[1]] ? m[1] : null; }
  /* A stack without any look entries. */
  function strip(fx) { return (fx || []).filter(function (x) { return !ours(x); }); }
  /* The looks on a stack, in the order they run: [{ id, strength, on, count }]. */
  function applied(fx) {
    var out = [], at = {};
    (fx || []).forEach(function (x) {
      var id = lookOf(x);
      if (!id) return;
      if (!at[id]) { at[id] = { id: id, strength: Math.round((x.amount == null ? 1 : x.amount) * 100), on: x.on !== false, count: 0 }; out.push(at[id]); }
      at[id].count++;
    });
    return out;
  }
  /* The first look on a layer: { id, strength } or null. */
  function current(layer) { var a = applied(layer && layer.fx); return a.length ? { id: a[0].id, strength: a[0].strength } : null; }
  function blockOf(fx, id) { return (fx || []).filter(function (x) { return lookOf(x) === id; }); }
  function build(id, opts) { var add = entries(id, opts); return add ? add.map(function (x, i) { x.id = 'look.' + id + '.' + i; return x; }) : []; }
  /* Rebuilds a stack from the person's entries and an ordered list of look blocks, keeping within the 32-entry limit. */
  function join(own, blocks) {
    var out = own.slice();
    blocks.forEach(function (b) { if (out.length + b.length <= 32) out = out.concat(b); });
    return out;
  }
  function blocks(fx) { return applied(fx).map(function (a) { return blockOf(fx, a.id); }); }
  /* Adds a look after the others (or at `opts.index` among the looks). A look already there is left as it is. opts: { strength, box, index }. */
  function add(fx, id, opts) {
    if (!BY[id] || blockOf(fx, id).length) return (fx || []).slice();
    var bl = blocks(fx), i = opts && opts.index != null ? Math.max(0, Math.min(bl.length, opts.index)) : bl.length;
    bl.splice(i, 0, build(id, opts));
    return join(strip(fx), bl);
  }
  function remove(fx, id) { return (fx || []).filter(function (x) { return lookOf(x) !== id; }); }
  /* Moves a look to position `to` among the looks. */
  function move(fx, id, to) {
    var bl = blocks(fx), from = applied(fx).map(function (a) { return a.id; }).indexOf(id);
    if (from < 0) return (fx || []).slice();
    var b = bl.splice(from, 1)[0];
    bl.splice(Math.max(0, Math.min(bl.length, to)), 0, b);
    return join(strip(fx), bl);
  }
  /* Switches look `from` for look `to` in the same place. opts: { strength, box } (strength defaults to the new look's own). */
  function replace(fx, from, to, opts) {
    var ids = applied(fx).map(function (a) { return a.id; }), at = ids.indexOf(from);
    if (at < 0 || !BY[to]) return add(fx, to, opts);
    if (from === to) return (fx || []).slice();
    if (at < 0) return fx;
    var idx = ids.filter(function (x) { return x !== to; }).indexOf(from);
    return add(remove(remove(fx, from), to), to, Object.assign({}, opts || {}, { index: idx }));
  }
  function setStrength(fx, id, strength) {
    var a = Math.round(clampStrength(strength, 100) / 100 * 10000) / 10000;
    return (fx || []).map(function (x) { return lookOf(x) === id ? Object.assign({}, x, { amount: a }) : x; });
  }
  function setOn(fx, id, on) { return (fx || []).map(function (x) { return lookOf(x) === id ? Object.assign({}, x, { on: !!on }) : x; }); }
  /* Earlier single-look helpers, kept for callers: one look replacing every other, and all looks at one strength. */
  function stack(fx, id, opts) { return id ? add(strip(fx), id, opts) : strip(fx); }
  function restrength(fx, strength) { var out = fx; applied(fx).forEach(function (a) { out = setStrength(out, a.id, strength); }); return out; }

  function meta(l) { return { id: l.id, name: l.name, group: l.group, popular: !!l.popular, strength: l.strength, summary: l.summary, tags: l.tags.slice(), cover: l.cover }; }

  /* ---------- The renderer side (agents): an action that answers with the entries ---------- */
  function attach(FX) {
    if (!FX || FX.looks || !FX.actions || !FX.actions.register) return;
    FX.looks = { version: VERSION, list: API.list, entries: entries, add: add, remove: remove, applied: applied };
    try {
      FX.actions.register({ id: 'looks.apply', label: 'Premium look', kind: 'call',
        summary: 'Adds one of the thirty studio looks (portrait, scene, product) on top of the photo\'s other looks, at a strength 0–100; with replace: true it takes the other looks off first. Ids: ' + LOOKS.map(function (l) { return l.id; }).join(', ') + '.',
        args: { id: 'look id', strength: 'number 0-100 (optional)', replace: 'true to remove the other looks first (optional)' },
        run: function (ctx) {
          var a = (ctx && ctx.args) || {}, layer = (ctx && ctx.layer) || {}, id = a.id || a.preset;
          if (!BY[id]) return { ok: false, message: 'Unknown look. Known: ' + LOOKS.map(function (l) { return l.id; }).join(', ') + '.' };
          if (!a.replace && blockOf(layer.fx, id).length) return { ops: [], message: '"' + BY[id].name + '" is already on this photo.' };
          /* One undo step for the caller (ids "look.<id>.<n>"). */
          var ops = a.replace ? (layer.fx || []).filter(ours).map(function (x) { return { op: 'fx.remove', layer: layer.id, id: x.id }; }) : [];
          build(id, { strength: a.strength, box: { w: layer.w, h: layer.h } }).forEach(function (x) { ops.push({ op: 'fx.add', layer: layer.id, entry: x }); });
          return { ops: ops, message: 'Added "' + BY[id].name + '" at ' + clampStrength(a.strength, BY[id].strength) + '%.' };
        } });
    } catch (err) { /* registered already */ }
    /* The Expert inspector groups registrations by ui.category: three shelves under "Looks", one button per look. A shelf has no
       parameters and draws nothing; its buttons add the look's ordinary entries through the action above. */
    if (FX.register) GROUPS.forEach(function (g, gi) {
      try {
        FX.register({ id: 'looks-' + g.id, name: g.name + ' looks', group: 'looks', version: 1, space: 'display', params: {},
          passes: function (gg) { gg.color('vec3 $fx(vec3 c){ return c; }', {}); },
          support: { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 20 },
          ui: { category: 'Looks', section: g.name + ' looks', order: gi + 1, keywords: ['look', 'preset', 'filter', g.id],
            controls: LOOKS.filter(function (l) { return l.group === g.id; }).map(function (l) { return { action: 'looks.apply', label: l.name, args: { id: l.id, preset: l.id } }; }) },
          agent: { summary: 'Ten studio-grade ' + g.name.toLowerCase() + ' looks: tap one to add it to this photo. The shelf itself draws nothing; agents add a look with fx.call looks.apply { id }.', tips: ['Each look is several ordinary entries with ids "look.<id>.<n>"; edit them like any other.'], example: { type: 'looks-' + g.id, p: {} } }
        });
      } catch (err) { /* an older registry: the action alone */ }
    });
  }

  var API = {
    version: VERSION,
    ID: ID,
    groups: function () { return GROUPS.map(function (g) { return { id: g.id, name: g.name, summary: g.summary }; }); },
    list: function (group) { return LOOKS.filter(function (l) { return !group || l.group === group; }).map(meta); },
    get: function (id) { return BY[id] ? meta(BY[id]) : null; },
    has: function (id) { return !!BY[id]; },
    entries: entries, stack: stack, strip: strip, current: current, restrength: restrength, isLookEntry: ours, attach: attach,
    applied: applied, add: add, remove: remove, move: move, replace: replace, setStrength: setStrength, setOn: setOn, lookOf: lookOf,
    /* The recipe id each look has in the recipes catalogue (le-recipes-v2.js). */
    recipeId: function (id) { return 'pro-' + id; }
  };
  LE.looks = API;

  /* Recipes 2.0 lists the looks as "Expert looks" (when it is here first, it picks them up itself). */
  if (LE.recipes2 && LE.recipes2.addLooks) LE.recipes2.addLooks(API);
  /* The renderer: now, or when the boot loader brings it. */
  if (LE.fx && LE.fx.actions) attach(LE.fx);
  else if (LE.fxBoot && LE.fxBoot.load && !LE.fxBoot._looks) {
    var load0 = LE.fxBoot.load;
    LE.fxBoot._looks = true;
    LE.fxBoot.load = function () { return load0.apply(LE.fxBoot, arguments).then(function (fx) { attach(fx); return fx; }); };
  }
})(window);

/* Backgrounds for the /photo/ and /pdf/ showcase heroes, drawn by JustEdit's own SVG Shape Generator engine
   (assets/js/le-shapes.js, LE.shapes; the tool at /svg-shape-generator/). Nothing is hand-drawn or downloaded.

     node scripts/gen-media/hub-hero-bg.js      writes assets/photos/pages/hub/hero/:
       photo-field.svg   contour lines of a made-up landscape (family "topo"), one colour: the hero uses it as a mask, so
                         the theme picks the ink and it follows light and dark
       pdf-field.svg     a full grid of the engine's tile pieces (quarter and half circles) in soft colours, one per
                         column; drawn in colour, not used as a mask. CSS fades it around the text and dims it in dark mode.
       photo-blob.svg, pdf-blob.svg   one soft colour shape each (family "blob", gradient), set behind the cards

   The fields are composed on a 1600 x 900 frame (the PDF grid on 1600 x 1100) (LE.shapes.compose, "slice") so they cover a wide hero. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets/photos/pages/hub/hero');

const box = { window: {} };
box.window.window = box.window;
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-shapes.js'), 'utf8'), box, { filename: 'le-shapes.js' });
const S = box.window.LE.shapes;

const INK = { palette: 'ink', colors: ['#000000', '#000000', '#000000', '#000000'], fill: 'none', strokeOn: true, stroke: '#000000', bgOn: false };
function field(name, family, p, seed, sw, layout) {
  const spec = S.spec(family, { p, seed, style: Object.assign({}, INK, { sw }) });
  return S.compose({ name, w: 1600, h: 900, bgOn: false, layers: [Object.assign({ spec, x: 0, y: 0, w: 1, h: 1, fit: 'slice' }, layout || {})] }, { title: name });
}
function blob(name, p, seed, palette, angle, colors) {
  return S.svg(S.spec('blob', { p, seed, style: Object.assign({ palette, fill: 'linear', angle, strokeOn: false, bgOn: false }, colors ? { colors } : {}) }), { title: name });
}
/* PDF: a full grid of the Shape Generator's own tile pieces (LE.shapes.pieces), only quarter and half circles turned in
   quarter steps, so neighbours join into round shapes (a mid-century print). One soft colour per column, in turn. No
   squares or leaves. The hero fades it out around the headline and the copy (hub-hero.css). */
const SOFT = ['#E7B7A6', '#B4BEDB', '#F3D2A6', '#A9CEC4'];
function cell(id, x, y, s, turn) {
  const P = S.pieces[id];
  const tx = (u, v) => { let X = u, Y = v; for (let k = 0; k < turn; k++) { const t = X; X = 1 - Y; Y = t; } return [x + X * s, y + Y * s]; };
  const n = (v) => Math.round(v * 10) / 10;
  return P.cmds.map((c) => {
    if (c[0] === 'Z') return 'Z';
    if (c[0] === 'A') { const q = tx(c[4], c[5]); return 'A' + n(c[1] * s) + ' ' + n(c[1] * s) + ' 0 ' + c[2] + ' ' + c[3] + ' ' + n(q[0]) + ' ' + n(q[1]); }
    const q = tx(c[1], c[2]); return c[0] + n(q[0]) + ' ' + n(q[1]);
  }).join('');
}
function arcGrid(name, seed) {
  const W = 1600, H = 1100, size = 100, cols = W / size, rows = H / size, rnd = S.rng(seed);
  const paths = SOFT.map(() => '');
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const id = rnd() < 0.72 ? 'quarter' : 'half';
    paths[i % SOFT.length] += cell(id, i * size, j * size, size, Math.floor(rnd() * 4));
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><title>' + name + '</title>' +
    paths.map((d, k) => '<path fill="' + SOFT[k] + '" d="' + d + '"/>').join('') + '</svg>';
}

const files = {
  'photo-field.svg': field('Contour field', 'topo', { levels: 16, scale: 1.2, detail: 3, shape: 'square' }, 11, 1.6, { x: -0.05, y: -0.1, w: 1.1, h: 1.2 }),
  'pdf-field.svg': arcGrid('Soft arc grid', 7),
  'photo-blob.svg': blob('Colour blob', { points: 7, wobble: 0.45, layers: 1, stretch: 0.8 }, 21, 'sorbet', 30),
  'pdf-blob.svg': blob('Colour blob', { points: 6, wobble: 0.38, layers: 1, stretch: 0.85 }, 8, 'clay', 200, SOFT)
};
for (const [f, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, f), svg + '\n');
  console.log(f, (Buffer.byteLength(svg) / 1024).toFixed(1) + ' KB');
}

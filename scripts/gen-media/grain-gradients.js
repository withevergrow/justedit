#!/usr/bin/env node
/* Grainy gradient backdrops for the website, drawn with JustEdit's own gradient engine (assets/js/le-gradients.js,
   the studio's Gradient Studio shapes: blobs, stripes, glow, aurora) and its film grain.

     node scripts/gen-media/grain-gradients.js          writes assets/photos/landing/gg-*.webp

   Each entry is a plain gradient spec, the same data a design stores ({ type, colors, angle, spread, soft, grain, scale,
   seed, warp, vignette }), so any of these can be opened and tuned in the studio. The engine renders the colour field, the
   grain is baked in at the output size, and Python (Pillow) encodes WebP (raw RGB goes through a temporary PPM).
   Deterministic: the same specs give the same files. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'photos', 'landing');
const ctx = { console, Math, Date, JSON, Float32Array, Float64Array, Uint8ClampedArray, Uint8Array, Int32Array, Array, Object, Number, String, isFinite, parseInt, parseFloat, setTimeout };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets', 'js', 'le-gradients.js'), 'utf8'), ctx, { filename: 'le-gradients.js' });
const G = ctx.LE.grad;

/* name: [width, height, spec, grain, grain size, quality] */
const SETS = {
  /* Tool groups: light, saturated pools, visible grain; dark words stay readable on them. */
  'gg-studios': [1200, 760, { type: 'blobs', colors: ['#F4ECFF', '#C3A8FF', '#FFB8DA', '#9EE3F0', '#F8F2FF'], angle: 30, spread: 0.55, soft: 0.78, scale: 1.1, seed: 21, warp: 0.4 }, 0.3, 1.3, 62],
  'gg-image': [1200, 760, { type: 'blobs', colors: ['#FFF2EA', '#FFAE93', '#FFD08A', '#F6B2E4', '#FFF6EF'], angle: 140, spread: 0.55, soft: 0.78, scale: 1.1, seed: 22, warp: 0.4 }, 0.3, 1.3, 62],
  'gg-pdf': [1200, 760, { type: 'blobs', colors: ['#FFF4EE', '#FFB9A6', '#FF9DB8', '#FFDC9A', '#FFF7F2'], angle: 210, spread: 0.55, soft: 0.78, scale: 1.1, seed: 23, warp: 0.4 }, 0.3, 1.3, 62],
  'gg-text': [1200, 760, { type: 'blobs', colors: ['#FCF2FF', '#F6B6DC', '#B9CBFF', '#FFD9B3', '#FBF6FF'], angle: 300, spread: 0.55, soft: 0.78, scale: 1.1, seed: 24, warp: 0.4 }, 0.3, 1.3, 62],
  'gg-dev': [1200, 760, { type: 'blobs', colors: ['#EEFBF4', '#93E6C4', '#A9D6FF', '#D6F59A', '#F2FDF8'], angle: 60, spread: 0.55, soft: 0.78, scale: 1.1, seed: 25, warp: 0.4 }, 0.3, 1.3, 62],
  /* Dark sections: deep fields like the references (a fluted green, a teal-and-lime glow, a leaf-shadow green). */
  'gg-fluted': [1400, 900, { type: 'linear', colors: ['#103523', '#174A33', '#A9D9BC', '#2B6A4C', '#103523', '#0E3020'], angle: 115, spread: 0.12, soft: 0.6, scale: 1, seed: 31, flute: 64 }, 0.38, 1.5, 60],
  'gg-aurora': [1400, 900, { type: 'spot', colors: ['#0B1F1A', '#1E6B5F', '#B7E38A', '#0E2A22'], angle: 35, spread: 0.6, soft: 0.55, scale: 1.2, seed: 32, vignette: 0.45 }, 0.4, 1.5, 60],
  /* A violet night for the closing and privacy cards in Lumen and Lapis. */
  'gg-violet': [1400, 900, { type: 'spot', colors: ['#120E2A', '#4B3BB8', '#E59BE0', '#1A1438'], angle: 210, spread: 0.6, soft: 0.55, scale: 1.2, seed: 34, vignette: 0.4 }, 0.38, 1.5, 60]
};

/* Fluted glass: the field seen through vertical reeds. Each reed shows a stretched slice of what lies behind it (so a
   diagonal band of light breaks into steps) and is a little lighter on its leading edge. */
function flute(src, w, h, reed) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (x % reed) / reed;
      const sx = Math.max(0, Math.min(w - 1, Math.round(x - reed * 0.5 + k * reed * 0.35 + reed * 0.4)));
      const shade = 1 + 0.07 * Math.cos(k * Math.PI);
      const i = (y * w + x) * 4, j = (y * w + sx) * 4;
      out[i] = src[j] * shade; out[i + 1] = src[j + 1] * shade; out[i + 2] = src[j + 2] * shade; out[i + 3] = 255;
    }
  }
  return out;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-gg-'));
const only = process.argv.slice(2);
for (const [name, [w, h, spec, grain, size, q]] of Object.entries(SETS)) {
  if (only.length && !only.includes(name)) continue;
  let data = G.pixels(spec, w, h);
  if (spec.flute) data = flute(data, w, h, spec.flute);
  G.grainPixels(data, w, h, grain, spec.seed, false, 0, { size });
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) { rgb[j] = data[i]; rgb[j + 1] = data[i + 1]; rgb[j + 2] = data[i + 2]; }
  const ppm = path.join(tmp, name + '.ppm');
  fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), rgb]));
  const out = path.join(OUT, name + '.webp');
  execFileSync('python', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], "WEBP", quality=int(sys.argv[3]), method=6)', ppm, out, String(q)]);
  console.log(name, Math.round(fs.statSync(out).size / 1024) + ' KB');
}
fs.rmSync(tmp, { recursive: true, force: true });

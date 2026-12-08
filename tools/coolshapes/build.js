'use strict';
/* Builds assets/data/illustrations/coolshapes/sets.json: the manifest of the two Coolshapes sets (Grainy = noise, Solid), read by
   assets/js/le-coolshapes.js. Files stay as published (assets/data/illustrations/coolshapes/<set>/SVG/CS_<Family>_<n>.svg).
   Coolshapes by Vijay Verma, MIT licence: https://github.com/realvjy/coolshap.es . Run: node tools/coolshapes/build.js */
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', '..', 'assets', 'data', 'illustrations', 'coolshapes');
const SETS = [
  { id: 'grainy', dir: 'noise', title: 'Cool shapes — Grainy', blurb: 'Soft gradient shapes with a film-grain texture.', tags: ['grainy', 'grain', 'noise', 'texture', 'film', 'gradient'] },
  { id: 'solid', dir: 'solid', title: 'Cool shapes — Solid', blurb: 'Smooth blurred-gradient shapes, no grain.', tags: ['solid', 'smooth', 'clean', 'gradient'] }
];
const FAMILIES = {
  ellipse: ['Ellipse', 'circle round oval ball dot'], flower: ['Flower', 'petal bloom floral blossom nature'], misc: ['Misc', 'abstract blob organic squiggle'],
  moon: ['Moon', 'crescent night lunar sky'], number: ['Numbers', 'digit numeral count figure'], polygon: ['Polygon', 'hexagon pentagon octagon geometric'],
  rectangle: ['Rectangle', 'square box rounded block'], star: ['Star', 'sparkle burst shine twinkle'], triangle: ['Triangle', 'pyramid arrow corner'], wheel: ['Wheel', 'gear circle spin cog round']
};
const items = [];
SETS.forEach((s) => {
  const d = path.join(DIR, s.dir, 'SVG');
  fs.readdirSync(d).filter((f) => /^CS_([A-Za-z]+)_(\d+)\.svg$/.test(f)).forEach((f) => {
    const m = /^CS_([A-Za-z]+)_(\d+)\.svg$/.exec(f), fam = m[1].toLowerCase(), n = Number(m[2]);
    if (!FAMILIES[fam]) throw new Error('unknown family ' + fam);
    const label = FAMILIES[fam][0];
    const title = label + ' ' + n;
    const tags = ['cool shape', 'coolshapes', 'shape', 'gradient', 'blur', 'abstract', fam].concat(FAMILIES[fam][1].split(' '), s.tags);
    items.push({ id: s.id + '-' + fam + '-' + n, set: s.id, fam: fam, n: n, title: title, tags: Array.from(new Set(tags)), file: s.dir + '/SVG/' + f, bytes: fs.statSync(path.join(d, f)).size });
  });
});
const out = {
  version: 1, note: 'Built by tools/coolshapes/build.js. Files: <dir>/SVG/<file>. See le-coolshapes.js.',
  licence: 'MIT', author: 'Vijay Verma (realvjy)', source: 'https://github.com/realvjy/coolshap.es', credit: 'Coolshapes by Vijay Verma, MIT licence.',
  sets: SETS.map((s) => ({ id: s.id, dir: s.dir, title: s.title, blurb: s.blurb, count: items.filter((i) => i.set === s.id).length })),
  families: Object.keys(FAMILIES).map((k) => [k, FAMILIES[k][0]]),
  items: items
};
fs.writeFileSync(path.join(DIR, 'sets.json'), JSON.stringify(out));
console.log('coolshapes sets.json:', items.length, 'items,', fs.statSync(path.join(DIR, 'sets.json')).size, 'bytes');

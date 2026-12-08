'use strict';
/* Blob shape generator v2 (le-blobs.js, organic families): pure and seeded, so these run in Node without a page.
   For each family, 500 seeds with random settings: one outline, no thin necks (inside-distance saddles at least 35 % of
   the deepest point), no self-crossing, no kinks (smallest radius of curvature over size above the family's limit),
   area and aspect in range, centred; no fallback to the last-resort shape. Then: the measures catch a dumbbell, a figure
   eight and a spike; the same spec always draws the same markup; drawing is fast; layers and stipple are in the markup. */

const path = require('path');
const B = require(path.join(__dirname, '..', 'assets', 'js', 'le-blobs.js'));

function rnd(i) { let a = (i * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function specFor(fam, i) {
  const sh = B.shape(fam), r = rnd(i + fam.length * 1000);
  return { shape: fam, seed: i * 7 + 1, complexity: Math.round(r() * 100), smooth: Math.round(r() * 100), thick: Math.round(r() * 100), bend: Math.round(r() * 200 - 100),
    lobes: sh.lobes ? sh.lobes[0] + Math.floor(r() * (sh.lobes[1] - sh.lobes[0] + 1)) : 3, colors: ['#1F5CFF', '#35C9FF'] };
}
const FAMS = B.shapes.filter((s) => s.v2).map((s) => s.id);
const cases = {};

cases['shape families: eight organic families are registered with their controls'] = async ({ h }) => {
  h.assert.equal(FAMS.join(), 'lobed,bean,drop,comma,poly,bumpy,star,arch', 'families');
  FAMS.forEach((f) => h.assert(B.uses[f] && B.uses[f].length >= 3 && B.uses[f].includes('size'), f + ' has its sliders'));
};

FAMS.forEach((fam) => {
  cases['constraints over 500 seeds: ' + fam] = async ({ h }) => {
    const bad = [], worst = { neck: 1, radius: 1, area: 1 };
    let fallback = 0;
    for (let i = 1; i <= 500; i++) {
      const m = B.inspect(specFor(fam, i));
      if (m.fallback) fallback++;
      worst.neck = Math.min(worst.neck, m.neck); worst.radius = Math.min(worst.radius, m.radius); worst.area = Math.min(worst.area, m.area);
      if (!m.ok) bad.push(i + ':' + JSON.stringify(m));
    }
    h.assert(!bad.length, fam + ': every seed keeps the rules (' + bad.length + ' bad) ' + bad.slice(0, 3).join(' | '));
    h.assert.equal(fallback, 0, fam + ': never needs the last-resort shape');
    h.assert(worst.neck >= B.limits.neck, fam + ' worst neck ' + worst.neck);
    console.log('    ' + fam + ': worst neck ' + worst.neck.toFixed(2) + ', worst radius/size ' + worst.radius.toFixed(4) + ', worst area ' + worst.area.toFixed(2));
  };
});

cases['the measures bite: a dumbbell has a neck, a figure eight crosses, a spike is a kink'] = async ({ h }) => {
  /* Two discs of radius 1 joined by a bar 0.3 thick: the neck is 0.15 of a 1.0 half-width. */
  const ring = [];
  /* In order: round the left disc, along the bar's lower edge, round the right disc, back along the upper edge. */
  for (let i = 0; i <= 60; i++) { const a = Math.asin(0.15) + (2 * Math.PI - 2 * Math.asin(0.15)) * i / 60; ring.push([-2.2 + Math.cos(a), -Math.sin(a)]); }
  for (let i = 0; i <= 60; i++) { const a = Math.PI + Math.asin(0.15) + (2 * Math.PI - 2 * Math.asin(0.15)) * i / 60; ring.push([2.2 + Math.cos(a), -Math.sin(a)]); }
  const m1 = B.measure(ring);
  h.assert(m1.neck < B.limits.neck, 'dumbbell neck caught: ' + m1.neck.toFixed(3));
  const eight = [];
  for (let i = 0; i < 120; i++) { const t = i / 120 * Math.PI * 2; eight.push([Math.sin(t), Math.sin(t) * Math.cos(t)]); }
  h.assert(B.measure(eight).crosses, 'figure eight crosses itself');
  /* A square sampled as densely as a drawn outline: its corners are kinks. */
  const sq = [];
  for (let i = 0; i < 480; i++) { const e = Math.floor(i / 120), t = (i % 120) / 120 * 2 - 1; sq.push(e === 0 ? [t, -1] : e === 1 ? [1, t] : e === 2 ? [-t, 1] : [-1, -t]); }
  h.assert(B.measure(sq).radius < B.limits.soft, 'a corner is a kink: ' + B.measure(sq).radius.toFixed(4));
  const circle = [];
  for (let i = 0; i < 120; i++) { const t = i / 120 * Math.PI * 2; circle.push([Math.cos(t), Math.sin(t)]); }
  const mc = B.measure(circle);
  h.assert(mc.neck > 0.9 && !mc.crosses && mc.radius > 0.4, 'a circle passes: ' + JSON.stringify(mc));
};

cases['seeded and fast: same spec same markup; under 5 ms a drawing; layers and stipple in the markup'] = async ({ h }) => {
  const t0 = Date.now();
  let n = 0;
  FAMS.forEach((fam) => { for (let i = 1000; i < 1040; i++) { const s = specFor(fam, i); s.seed += 3; B.svg(s, { thumb: true }); n++; } });
  const ms = (Date.now() - t0) / n;
  h.assert(ms < 5, 'average drawing time ' + ms.toFixed(2) + ' ms');
  console.log('    average thumbnail drawing ' + ms.toFixed(2) + ' ms over ' + n);
  FAMS.forEach((fam) => {
    const s = specFor(fam, 77);
    h.assert.equal(B.svg(s), B.svg(JSON.parse(JSON.stringify(s))), fam + ': same spec, same markup');
    h.assert(B.svg(s) !== B.svg(B.reseed(s, 78)), fam + ': another seed, another outline');
  });
  const fx = B.svg({ shape: 'lobed', seed: 5, colors: ['#FF4FD8', '#8B5CF6'], fx: { echo: 3, ripple: 4, glitch: 1, sats: 2, geo: 2, lc: '#111111', gc: ['#FF00AA', '#00FFAA'] } });
  h.assert((fx.match(/stroke="#111111"/g) || []).length >= 9, 'echo, ripple and accent strokes in the line colour');
  h.assert(/stroke="#FF00AA"/.test(fx) && /stroke="#00FFAA"/.test(fx) && /translate\(/.test(fx), 'glitch outlines, offset');
  const st = B.svg({ shape: 'bean', seed: 5, colors: ['#1E3A8A', '#93C5FD'], noise: 'stipple', grain: 80, blur: 40, grad: 'radial' }, { thumb: true });
  h.assert(/<mask id="sm"/.test(st) && /feTurbulence/.test(st) && /feFuncA type="discrete"/.test(st), 'stipple: a dithered noise mask, kept in thumbnails');
  const mesh = B.svg({ shape: 'poly', seed: 5, colors: ['#34D399', '#60A5FA', '#C084FC'], grad: 'mesh' });
  h.assert(/clipPath id="mc"/.test(mesh) && (mesh.match(/<circle/g) || []).length >= 4, 'mesh glow: colour spots inside the outline');
  const c = B.clean({ shape: 'star', lobes: 99, fx: { echo: 50, ripple: -3, lc: 'nope' }, noise: 'zzz' });
  h.assert(c.lobes === 8 && c.fx.echo === 6 && !c.fx.ripple && !c.fx.lc && !c.noise, 'organic settings are cleaned: ' + JSON.stringify(c));
  h.assert(!B.clean({ shape: 'ring', fx: { echo: 3 } }).fx, 'layers only on organic shapes');
};

cases['presets: 100-200 new ones on top of the 113, all keep the rules; search finds the new looks'] = async ({ h }) => {
  const ids = new Set(B.presets.map((p) => p.id)), fresh = B.presets.filter((p) => B.shape(p.spec.shape).v2 || p.spec.noise === 'stipple' || p.spec.fx);
  h.assert.equal(ids.size, B.presets.length, 'unique ids');
  h.assert(B.presets.length - 113 >= 100 && B.presets.length - 113 <= 200, 'new presets: ' + (B.presets.length - 113));
  const bad = fresh.map((p) => [p.id, B.inspect(p.spec)]).filter((x) => x[1] && !x[1].ok).map((x) => x[0]);
  h.assert(!bad.length, 'every organic preset keeps the rules: ' + bad.join(', '));
  const big = Math.max.apply(null, B.presets.map((p) => B.svg(p.spec).length));
  h.assert(big < 30000, 'compact markup: ' + big);
  const counts = {};
  ['cloud', 'bean', 'grain', 'glitch', 'fluid', 'peanut', 'drop', 'heart', 'comma', 'pebble', 'triangle', 'star', 'arch', 'ripple', 'echo', 'duotone', 'stipple'].forEach((w) => { counts[w] = B.find(w).length; });
  h.assert(Object.values(counts).every((n) => n >= 3), 'search finds every new look: ' + JSON.stringify(counts));
  h.assert(B.find('glitch').every((p) => p.spec.fx && p.spec.fx.glitch), 'glitch finds glitch outlines');
  h.assert(B.find('grainy').length >= 20, 'grainy finds the stippled set');
  const groups = B.groups.slice(0, 12);
  groups.forEach((g) => h.assert(B.presets.filter((p) => p.group === g).length >= 10, g + ' has at least 10'));
  h.assert(B.chips.length === 12, 'twelve colour chips');
};

module.exports = cases;

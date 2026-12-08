'use strict';
/* Poster helpers through the agent API: text.fx (presets, highlight fields, merged tfx), layer.echo, text.behind (with a
   mask), art.add, badge.add, features.add, layout.stack / layout.safe and the poster.make recipes. Each batch is one undo
   step. LE_POSTER_SHOTS=<folder> also writes a PNG of every recipe there (to look at them). */
const fs = require('fs');
const path = require('path');
const cases = {};

async function ready(page) { await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready); }
async function session(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await ready(page);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Making a poster' }));
  await page.click('.sxa-ask [data-yes]');
  const r = await p;
  h.assert(r.ok, 'begin failed: ' + JSON.stringify(r));
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
/* A stand-in person on a transparent background (an already cut-out photo). */
const person = (page, shirt) => page.evaluate((shirt) => {
  const cv = document.createElement('canvas'); cv.width = 360; cv.height = 540;
  const x = cv.getContext('2d');
  x.fillStyle = '#3B2A20'; x.beginPath(); x.ellipse(180, 120, 78, 92, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#E8B48F'; x.beginPath(); x.ellipse(180, 138, 62, 76, 0, 0, Math.PI * 2); x.fill();
  x.fillRect(158, 200, 44, 40);
  x.fillStyle = shirt; x.beginPath(); x.moveTo(40, 540); x.quadraticCurveTo(40, 250, 180, 236); x.quadraticCurveTo(320, 250, 320, 540); x.fill();
  return cv.toDataURL('image/png');
}, shirt);
const depth = (page) => page.evaluate(() => LEStudio.scene._hist.undo.length);
const layerOf = (page, id) => page.evaluate((id) => LEStudio.scene.toJSON().layers.find((x) => x.id === id) || null, id);

/* People for the recipes: generated cut-outs (OpenAI gpt-image-2) kept as transparent WebP fixtures; fresh-ring uses the
   library's own cut-out 27. */
const RECIPES = { 'citrus-zero': 'fixtures/posters/person-29-cut.webp', 'fresh-ring': '../assets/photos/stock/people-photo/people-photo-27.webp', 'loud-pop': 'fixtures/posters/person-30-cut.webp', 'chill-echo': 'fixtures/posters/person-31-cut.webp' };
/* Product photos (generated, as campaign-drinks-11..14), cut out with justedit cutout. */
const PRODUCTS = { 'citrus-zero': 'fixtures/posters/product-can-white-cut.webp', 'fresh-ring': 'fixtures/posters/product-bottle-green-cut.webp', 'loud-pop': 'fixtures/posters/product-can-orange-cut.webp', 'chill-echo': 'fixtures/posters/product-can-green-cut.webp' };
const realPerson = (rel) => 'data:image/webp;base64,' + fs.readFileSync(path.join(__dirname, rel)).toString('base64');
cases['every poster recipe builds in one batch and one undo step, with photos in its slots'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const cat = await page.evaluate(() => LEAgent.catalog('posters'));
  h.assert(cat.ok && cat.items.length === 4, 'four poster recipes: ' + JSON.stringify(cat).slice(0, 300));
  const shots = process.env.LE_POSTER_SHOTS;
  for (const id of Object.keys(RECIPES)) {
    const hero = realPerson(RECIPES[id]), product = realPerson(PRODUCTS[id]);
    const d0 = await depth(page);
    const r = await page.evaluate(([id, hero, product]) => LEAgent.apply([{ op: 'poster.make', recipe: id, values: id === 'citrus-zero' ? { label: 'LEMON\nZERO' } : undefined, photos: { hero, product } }], { label: 'Poster ' + id }), [id, hero, product]);
    h.assert(r.ok && !r.errors.length, id + ': ' + JSON.stringify(r).slice(0, 600));
    h.assert.equal(await depth(page) - d0, 1, id + ' is one undo step');
    const ids = await page.evaluate(() => LEStudio.scene.toJSON().layers.map((l) => l.id));
    h.assert(ids.indexOf('hero') >= 0 && ids.indexOf('product') >= 0, id + ' has hero and product: ' + ids.join());
    if (shots) {
      await page.waitForTimeout(1500);   /* fonts */
      const png = await page.evaluate(() => LEAgent.export({ format: 'png' }));
      const url = png.dataUrl || png.url || png.data;
      fs.mkdirSync(shots, { recursive: true });
      fs.writeFileSync(path.join(shots, id + '.png'), Buffer.from(String(url).split(',')[1], 'base64'));
    }
  }
  const ex = await page.evaluate(() => LEAgent.apply([{ op: 'poster.make', recipe: 'citrus-zero', expand: true }], { dryRun: true }));
  h.assert(ex.ok && ex.results[0].ops.length > 5, 'expand answers with the operations: ' + JSON.stringify(ex).slice(0, 300));
};

cases['text.fx merges effects, keeps the new highlight fields and round-trips them through the open format'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  let r = await page.evaluate(() => LEAgent.apply([{ op: 'add', layer: { id: 'title', type: 'text', text: 'FRESH', font: 'Anton', size: 160, color: '#3DBE3A', x: 'center', y: 100, w: 900 } }]));
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  r = await page.evaluate(() => LEAgent.apply([
    { op: 'text.fx', id: 'title', preset: ['puffy', 'arch'], depth: '#14632B' },
    { op: 'text.fx', id: 'title', stack: true, highlight: { color: '#FFE14D', shape: 'marker', tilt: -2, padY: 6, soft: 4, opacity: 0.9 } }
  ], { label: 'Puffy title' }));
  h.assert(r.ok, JSON.stringify(r).slice(0, 400));
  const l = await layerOf(page, 'title');
  h.assert(l.tfx && l.tfx.warp && l.tfx.warp.kind === 'arch' && l.tfx.echo && l.tfx.stack === true, 'presets and fields merge: ' + JSON.stringify(l.tfx));
  h.assert(l.background && l.background.shape === 'marker' && l.background.tilt === -2 && l.background.padY === 6, 'highlight fields kept: ' + JSON.stringify(l.background));
  h.assert(l.stroke && l.stroke.width > 0, 'puffy adds a stroke');
  const s = await page.evaluate(() => LEAgent.state());
  const t = s.design.pages[s.page || 0].layers.find((x) => x.id === 'title');
  h.assert(t.background.shape === 'marker' && t.background.opacity === 0.9 && t.background.soft === 4, 'open format keeps the highlight: ' + JSON.stringify(t.background));
  r = await page.evaluate(() => LEAgent.apply([{ op: 'text.fx', id: 'title', warp: null, echo: false }]));
  const l2 = await layerOf(page, 'title');
  h.assert(r.ok && !l2.tfx.warp && !l2.tfx.echo && l2.tfx.stack, 'null removes one effect, others stay: ' + JSON.stringify(l2.tfx));
};

cases['poster helpers answer clear errors and change nothing'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  await page.evaluate(() => LEAgent.apply([{ op: 'add', layer: { id: 'title', type: 'text', text: 'Hi', x: 10, y: 10, w: 300 } }]));
  const d0 = await depth(page);
  const r = await page.evaluate(() => LEAgent.apply([
    { op: 'text.fx', id: 'title', preset: 'pufy' },
    { op: 'art.add', kind: 'stripe' },
    { op: 'badge.add', fill: 'reddish-ish!' },
    { op: 'poster.make', recipe: 'citrus-zero', values: { headline: 'x' } },
    { op: 'layer.echo', id: 'title', count: 20 },
    { op: 'text.behind', text: 'title' }
  ]));
  h.assert(!r.ok && r.errors.length === 6, 'six errors: ' + JSON.stringify(r.errors));
  h.assert(/puffy/.test(r.errors[0].message) && /stripes/.test(r.errors[1].message) && /#RRGGBB/.test(r.errors[2].message) && /Values: brand/.test(r.errors[3].message) && /1 to 8/.test(r.errors[4].message) && /No photo under/.test(r.errors[5].message), JSON.stringify(r.errors.map((e) => e.message)));
  h.assert.equal(await depth(page), d0, 'nothing changed');
};

cases['layer.echo, text.behind with a mask, features, badge and layout helpers'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const hero = await person(page, '#FFFFFF');
  const d0 = await depth(page);
  let r = await page.evaluate((hero) => LEAgent.apply([
    { op: 'page.resize', width: 1080, height: 1350, scaleContent: false },
    { op: 'art.add', kind: 'burst', colors: ['#0A5BD8', '#1C6FF0'] },
    { op: 'add', layers: [
      { id: 'a', type: 'text', text: 'TASTE', font: 'Anton', size: 140, x: 0, y: 0, w: 500 },
      { id: 'b', type: 'text', text: 'THE CHILL', font: 'Anton', size: 90, x: 0, y: 0, w: 500 }
    ] },
    { op: 'add', layer: { id: 'hero', type: 'image', src: hero, x: 300, y: 300, w: 480, h: 720 } },
    { op: 'layer.echo', id: 'hero', count: 3, dx: -60 },
    { op: 'layout.stack', ids: ['a', 'b'], align: 'right', margin: 60, y: 80, gap: 10 },
    { op: 'features.add', items: [{ icon: 'lucide:leaf', label: 'Zero sugar' }, { icon: 'lucide:zap', label: 'Bold' }], y: 1100, dividers: true },
    { op: 'badge.add', id: 'sip', text: 'SIP', words: 'ICE COLD • ICE COLD •', shape: 'seal', x: 'left', y: 'bottom' },
    { op: 'layout.safe', margin: 40 }
  ], { label: 'Parts' }), hero);
  h.assert(r.ok, JSON.stringify(r).slice(0, 600));
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  const L = await page.evaluate(() => LEStudio.scene.toJSON().layers);
  const by = (id) => L.find((l) => l.id === id);
  h.assert(by('hero-echo-1') && by('hero-echo-3') && by('hero-echo-1').opacity < 1 && by('hero-echo-1').x === 240, 'echo copies under the hero: ' + JSON.stringify(by('hero-echo-1')));
  h.assert(L.findIndex((l) => l.id === 'hero-echo-1') < L.findIndex((l) => l.id === 'hero'), 'echoes sit below');
  h.assert(Math.abs(by('a').x + by('a').w - 1020) < 1 && Math.abs(by('b').x + by('b').w - 1020) < 1 && by('a').align === 'right', 'right stack: ' + JSON.stringify([by('a'), by('b')].map((l) => [l.x, l.w, l.align])));
  h.assert(by('b').y > by('a').y + by('a').h, 'stacked top to bottom');
  h.assert(by('sip') && by('sip').type === 'group' && by('sip-ring').tfx.ring === true, 'badge grouped with a ring of words');
  h.assert(by('features') && by('features-icon-1'), 'feature row');
  r = await page.evaluate(() => LEAgent.apply([{ op: 'reorder', id: 'a', to: 'front' }, { op: 'reorder', id: 'hero', to: { below: 'a' } }]));
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  const mask = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 36; c.height = 54; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 36, 54); x.fillStyle = '#fff'; x.fillRect(4, 0, 28, 54); return c.toDataURL('image/png'); });
  r = await page.evaluate((mask) => LEAgent.apply([{ op: 'text.behind', text: 'a', photo: 'hero', mask }]), mask);
  h.assert(r.ok && r.results[0].copy === 'hero-front' && r.results[0].cutout === 'mask', JSON.stringify(r).slice(0, 400));
  const L2 = await page.evaluate(() => LEStudio.scene.toJSON().layers.map((l) => l.id));
  h.assert(L2.indexOf('hero-front') === L2.indexOf('a') + 1, 'the subject copy is right above the text: ' + L2.join());
  /* image.cutout: the photo itself, no copy. */
  r = await page.evaluate((mask) => LEAgent.apply([{ op: 'image.cutout', id: 'hero', mask }]), mask);
  h.assert(r.ok && r.results[0].cutout === 'mask', 'image.cutout with a mask: ' + JSON.stringify(r).slice(0, 400));
  const L3 = await page.evaluate(() => LEStudio.scene.toJSON().layers);
  h.assert(L3.length === L2.length && L3.find((l) => l.id === 'hero').cutout, 'image.cutout cuts the layer in place');
  r = await page.evaluate(() => LEAgent.apply([{ op: 'image.cutout', id: 'a' }]));
  h.assert(!r.ok, 'image.cutout refuses a text layer');
  await h.need(page, ['link']);
  await page.waitForFunction(() => window.LE && LE.link);
  const file = await page.evaluate((mask) => {
    const doc = { format: 'justedit-design', version: 1, pages: [{ width: 100, height: 100, layers: [{ id: 'p', type: 'image', src: mask, x: 0, y: 0, w: 50, h: 50 }] }] };
    const ok = LE.link.applyOps(doc, [{ op: 'image.cutout', id: 'p', mask }]);
    const no = LE.link.applyOps(doc, [{ op: 'image.cutout', id: 'p' }]);
    return { cut: ok.ok && !!ok.doc.pages[0].layers[0].cutout, n: ok.ok && ok.doc.pages[0].layers.length, err: no.errors && no.errors[0] };
  }, mask);
  h.assert(file.cut && file.n === 1, 'image.cutout on a file: ' + JSON.stringify(file));
  h.assert(file.err && file.err.path === '/ops/0/mask' && /studio/.test(file.err.message), 'image.cutout in a file asks for a mask: ' + JSON.stringify(file.err));
};

/* The command line, MCP and the live link apply operations to the file with LE.link.applyOps: the poster helpers work there
   too (same builders as agent mode), with the same clear errors, and a Node caller without the app is told why. */
cases['poster operations work on files (LE.link.applyOps: CLI / MCP) and fail clearly'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui', 'link']);
  await page.waitForFunction(() => window.LE && LE.link && LE.posterKit);
  const hero = await person(page, '#FFFFFF');
  const r = await page.evaluate((hero) => {
    const doc = { format: 'justedit-design', version: 1, pages: [{ width: 1080, height: 1350, background: '#ffffff', layers: [] }] };
    const mask = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 8; c.getContext('2d').fillRect(2, 2, 4, 4); return c.toDataURL('image/png'); })();
    const ops = [
      { op: 'add', layer: { id: 'hero', type: 'image', src: hero, fit: 'cover', x: 'center', y: 300, w: 600, h: 900 } },
      { op: 'add', layers: [{ id: 'a', type: 'text', text: 'BIG', font: 'Anton', size: 200, x: 0, y: 0, w: 500, h: 220 }, { id: 'b', type: 'text', text: 'small', size: 40, x: 0, y: 0, w: 400 }] },
      { op: 'text.fx', id: 'a', preset: ['puffy', 'arch'], highlight: '#FFE14D' },
      { op: 'layer.echo', id: 'hero', count: 2, dx: -40 },
      { op: 'art.add', id: 'bg-art', kind: 'stripes', colors: ['#B5121B', '#FFE14D'] },
      { op: 'badge.add', id: 'sip', text: 'SIP', words: 'ICE COLD •', shape: 'seal', x: 'right', y: 'bottom' },
      { op: 'features.add', id: 'feat', items: [{ icon: 'lucide:leaf', label: 'Zero sugar' }, { icon: 'lucide:zap', label: 'Bold' }], y: 1100 },
      { op: 'layout.stack', ids: ['a', 'b'], align: 'right', margin: 60, y: 80, gap: 10 },
      { op: 'add', layer: { id: 'off', type: 'shape', shape: 'rectangle', fill: '#000', x: 1060, y: 10, w: 100, h: 50 } },
      { op: 'layout.safe', ids: ['off'], margin: 54 },
      { op: 'reorder', id: 'a', to: 'front' },
      { op: 'text.behind', text: 'a', photo: 'hero', mask }
    ];
    const res = LE.link.applyOps(doc, ops);
    const L = res.ok ? res.doc.pages[0].layers : [];
    const by = (id) => L.find((l) => l.id === id);
    const bad = LE.link.applyOps(doc, [{ op: 'text.fx', id: 'x', preset: 'puffy' }, { op: 'art.add', kind: 'burts' }, { op: 'poster.make', recipe: 'citrus-zro' }, { op: 'layer.echo', id: 'nope' }]);
    const noMask = LE.link.applyOps(res.doc, [{ op: 'text.behind', text: 'b', photo: 'hero' }]);
    const poster = LE.link.applyOps(doc, [{ op: 'poster.make', recipe: 'loud-pop', values: { left: 'GO LOUD' } }]);
    const expand = LE.link.applyOps(doc, [{ op: 'poster.make', recipe: 'fresh-ring', expand: true }]);
    return {
      ok: res.ok, errors: res.errors, ids: L.map((l) => l.id), aTfx: by('a') && by('a').tfx, aBg: by('a') && by('a').background, aAlign: by('a') && by('a').align, aRight: by('a') && by('a').x + by('a').w,
      off: by('off') && [by('off').x, by('off').y], sip: by('sip') && by('sip').type, front: by('hero-front') && by('hero-front').cutout && 1,
      bad: bad.errors.map((e) => [e.index, e.path, e.message]), noMask: noMask.errors[0], listed: ['text.fx', 'poster.make', 'layout.safe'].every((n) => LE.link.OPS.indexOf(n) >= 0),
      poster: poster.ok && poster.doc.pages[0].layers.map((l) => l.id), posterText: poster.ok && poster.doc.pages[0].layers.find((l) => l.id === 'word-left').text, expand: expand.ok && expand.results[0].ops.length
    };
  }, hero);
  h.assert(r.ok, 'file batch: ' + JSON.stringify(r.errors).slice(0, 600));
  h.assert(r.aTfx && r.aTfx.warp && r.aTfx.echo && r.aBg && r.aBg.color === '#FFE14D', 'text.fx merged presets and highlight: ' + JSON.stringify([r.aTfx, r.aBg]));
  h.assert(r.aAlign === 'right' && Math.abs(r.aRight - 1020) < 1, 'stacked right: ' + r.aRight);
  h.assert(r.off[0] + 100 <= 1026 && r.off[1] >= 54, 'layout.safe pulled it in: ' + r.off);
  h.assert(r.sip === 'group' && r.ids.indexOf('feat') >= 0 && r.ids.indexOf('hero-echo-1') >= 0 && r.ids[0] === 'bg-art', 'badge, features, echo, art at the back: ' + r.ids.join());
  h.assert(r.front === 1 && r.ids.indexOf('hero-front') === r.ids.indexOf('a') + 1, 'text.behind with a mask: ' + r.ids.join());
  h.assert.equal(r.bad.length, 4, 'every bad operation is named: ' + JSON.stringify(r.bad));
  h.assert(/Presets|layer/.test(r.bad[0][2]) && r.bad[1][1] === '/ops/1/kind' && /burst/.test(r.bad[1][2]) && r.bad[2][1] === '/ops/2/recipe' && /citrus-zero/.test(r.bad[2][2]), JSON.stringify(r.bad));
  h.assert(r.noMask && r.noMask.path === '/ops/0/mask' && /studio/.test(r.noMask.message), 'text.behind in a file asks for a mask: ' + JSON.stringify(r.noMask));
  h.assert(r.listed, 'LE.link.OPS lists the poster operations');
  h.assert(r.poster && r.poster.indexOf('hero') >= 0 && r.poster.indexOf('sip') >= 0 && r.posterText === 'GO LOUD', 'poster.make on a file: ' + JSON.stringify(r.poster));
  h.assert(r.expand > 5, 'expand answers with the operations');
  /* Node (no app page): a clear reason, not "unknown operation". */
  const core = require('../assets/js/le-link.js');
  const n = core.applyOps({ pages: [{ width: 100, height: 100, layers: [] }] }, [{ op: 'art.add', kind: 'dots' }]);
  h.assert(!n.ok && n.errors[0].code === 'unsupported' && /app page/.test(n.errors[0].message), JSON.stringify(n.errors));
};

module.exports = cases;

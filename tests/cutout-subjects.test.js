'use strict';
/* Several subjects in one cut-out: image.cutout "subjects" splits the mask into people / objects, cutout.keep keeps or
   erases them without a new model run, cutout.subjects lists them, cutout.preview numbers them, and it is all undoable.
   LE_CUTOUT_SHOTS=<folder> writes before / after renders on #00FF66 and #FF00CC there. */
const fs = require('fs');
const path = require('path');
const cases = {};
const SHOTS = process.env.LE_CUTOUT_SHOTS;
function shot(name, dataUrl) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(String(dataUrl).split(',')[1], 'base64')); }

async function session(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Subjects' }));
  await page.click('.sxa-ask [data-yes]');
  h.assert((await p).ok, 'begin failed');
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
const apply = (page, ops) => page.evaluate((ops) => LEAgent.apply(ops), ops);
const dataUri = (page, url) => page.evaluate(async (u) => {
  const b = await (await fetch(u)).blob();
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}, url);
/* Mean mask alpha inside a photo-unit box (shrunk to its middle so neighbours do not count). */
const inside = (page, id, box) => page.evaluate(([id, b]) => {
  const l = LEStudio.L(id), m = (LEStudio.S.mem || LEStudio.mem)[l.cutout.asset], cv = m.canvas, x = cv.getContext('2d', { willReadFrequently: true });
  const x0 = Math.floor((b.x + b.w * 0.3) * cv.width), y0 = Math.floor((b.y + b.h * 0.25) * cv.height), w = Math.max(1, Math.floor(b.w * 0.4 * cv.width)), h = Math.max(1, Math.floor(b.h * 0.5 * cv.height));
  const d = x.getImageData(x0, y0, w, h).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i];
  return s / (d.length / 4) / 255;
}, [id, box]);
/* The cut-out composited on a flat colour, as a PNG data: URI (for the eye). */
const render = (page, id, color) => page.evaluate(([id, color]) => {
  const l = LEStudio.L(id), mem = LEStudio.S.mem || LEStudio.mem, ph = mem[l.src].canvas, mk = mem[l.cutout.asset].canvas;
  const s = Math.min(1, 1000 / Math.max(ph.width, ph.height)), w = Math.round(ph.width * s), h = Math.round(ph.height * s);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d');
  mx.drawImage(mk, 0, 0, w, h); const md = mx.getImageData(0, 0, w, h), opaque = md.data.every((v, i) => i % 4 !== 3 || v === 255);
  if (opaque) { for (let i = 0; i < md.data.length; i += 4) { md.data[i + 3] = md.data[i]; } mx.putImageData(md, 0, 0); }
  const p = document.createElement('canvas'); p.width = w; p.height = h; const px = p.getContext('2d');
  px.drawImage(ph, 0, 0, w, h); px.globalCompositeOperation = 'destination-in'; px.drawImage(m, 0, 0);
  x.fillStyle = color; x.fillRect(0, 0, w, h); x.drawImage(p, 0, 0);
  return cv.toDataURL('image/png');
}, [id, color]);

cases['a group photo splits into people that can be kept or erased one by one, with one undo step each'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUri(page, '/assets/photos/stock/campaign-people/campaign-people-06.webp');
  let r = await apply(page, [{ op: 'add', layer: { id: 'g', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'contain' } }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  r = await apply(page, [{ op: 'image.cutout', id: 'g', model: 'u2netp', subjects: 'all', preview: { max: 512 } }]);
  const f = r.followUp && r.followUp[0];
  h.assert(r.ok && f && f.ok, JSON.stringify(r).slice(0, 600));
  const people = (f.subjects || []).filter((s) => s.label === 'person');
  h.assert(people.length >= 2, 'two people: ' + JSON.stringify(f.subjects || f.subjectsError));
  h.assert(f.subjects.every((s) => s.keep && /^s\d+$/.test(s.id) && s.box.units === 'photo'), 'all kept by default');
  h.assert(f.preview && /^data:image\/png/.test(f.preview.image) && f.preview.width <= 512, 'a preview comes back');
  h.assert(typeof f.next === 'string' && /cutout\.keep/.test(f.next), 'a next step: ' + f.next);
  shot('subjects-before-green.png', await render(page, 'g', '#00FF66'));
  shot('subjects-before-pink.png', await render(page, 'g', '#FF00CC'));
  shot('subjects-preview-all.png', f.preview.image);
  const [a, b] = people;
  const a0 = await inside(page, 'g', a.box), b0 = await inside(page, 'g', b.box);
  h.assert(a0 > 0.5 && b0 > 0.5, 'both people are in the cut-out: ' + [a0, b0]);
  const stored = await page.evaluate(() => { const c = LEStudio.L('g').cutout; return { base: c.base, n: (c.subjects || []).length, asset: c.asset }; });
  h.assert(stored.base && stored.n === f.subjects.length, 'base mask and subjects stored on the layer');

  const d0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  r = await apply(page, [{ op: 'cutout.keep', id: 'g', erase: [b.id] }]);
  h.assert(r.ok && r.results[0].keptSubjects.indexOf(b.id) < 0 && r.results[0].keptSubjects.indexOf(a.id) >= 0, JSON.stringify(r).slice(0, 500));
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length) - d0, 1, 'one undo step');
  const a1 = await inside(page, 'g', a.box), b1 = await inside(page, 'g', b.box);
  h.assert(a1 > a0 - 0.05 && b1 < 0.15, 'the erased person is gone, the other stays: ' + [a1, b1]);
  shot('subjects-after-green.png', await render(page, 'g', '#00FF66'));
  shot('subjects-after-pink.png', await render(page, 'g', '#FF00CC'));
  const pv = await page.evaluate(() => LEAgent.command({ op: 'cutout.preview', id: 'g', subjects: true, max: 512 }));
  h.assert(pv.ok && pv.subjects.find((s) => s.id === b.id).keep === false, 'preview lists the choice');
  shot('subjects-preview-erased.png', pv.image);

  const q = await page.evaluate(() => LEAgent.command({ op: 'cutout.subjects', id: 'g' }));
  h.assert(q.ok && q.stored && q.subjects.length === f.subjects.length && q.subjects.find((s) => s.id === b.id).keep === false, JSON.stringify(q).slice(0, 400));

  /* back again without a model run: keep only b by label/id, then all */
  r = await apply(page, [{ op: 'cutout.keep', id: 'g', keep: [b.id] }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  const a2 = await inside(page, 'g', a.box), b2 = await inside(page, 'g', b.box);
  h.assert(a2 < 0.15 && b2 > b0 - 0.05, 'swapped: ' + [a2, b2]);
  shot('subjects-swapped-green.png', await render(page, 'g', '#00FF66'));
  r = await apply(page, [{ op: 'cutout.keep', id: 'g', all: true }]);
  h.assert(r.ok && Math.abs(await inside(page, 'g', a.box) - a0) < 0.05 && Math.abs(await inside(page, 'g', b.box) - b0) < 0.05, 'all back as before');

  /* undo restores the earlier choice (subjects travel with the layer) */
  await page.evaluate(() => LEAgent.undo());
  const u = await page.evaluate(() => LEStudio.L('g').cutout.subjects.filter((s) => s.keep).map((s) => s.id));
  h.assert(u.length === 1 && u[0] === b.id, 'undo brings back the earlier choice: ' + u);

  /* errors name the field */
  r = await apply(page, [{ op: 'cutout.keep', id: 'g', keep: ['unicorn'] }]);
  h.assert(!r.ok && /No subject "unicorn"/.test(r.errors[0].message) && r.errors[0].path === '/ops/0/keep', JSON.stringify(r.errors));
  r = await apply(page, [{ op: 'cutout.keep', id: 'g' }, { op: 'image.cutout', id: 'g', subjects: 3 }]);
  h.assert(!r.ok && r.errors.length === 2, JSON.stringify(r.errors));
  h.assert.noErrors(page);
};

cases['cutout.keep finds subjects on an existing cut-out, keeps manual edits elsewhere, and is a studio-only operation in files'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUri(page, '/assets/photos/stock/campaign-people/campaign-people-06.webp');
  let r = await apply(page, [{ op: 'add', layer: { id: 'g', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'contain' } }]);
  r = await apply(page, [{ op: 'image.cutout', id: 'g', model: 'u2netp' }]);
  h.assert(r.ok && r.followUp[0].ok && typeof r.followUp[0].next === 'string', JSON.stringify(r).slice(0, 400));
  /* a manual keep stroke in a corner, then erase a person: the stroke stays */
  r = await apply(page, [{ op: 'cutout.shape', id: 'g', units: 'photo', points: [[0.01, 0.01], [0.06, 0.01], [0.06, 0.06], [0.01, 0.06]], combine: 'add' }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  const q = await page.evaluate(() => LEAgent.command({ op: 'cutout.subjects', id: 'g' }));
  h.assert(q.ok && !q.stored && q.subjects.filter((s) => s.label === 'person').length >= 2, JSON.stringify(q).slice(0, 400));
  const p = q.subjects.filter((s) => s.label === 'person')[0];
  r = await apply(page, [{ op: 'cutout.keep', id: 'g', erase: ['s' + p.id.slice(1)] }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  h.assert(await inside(page, 'g', { x: 0.01, y: 0.01, w: 0.05, h: 0.05 }) > 0.9, 'the manual edit stays');
  h.assert(await inside(page, 'g', p.box) < 0.15, 'the person is erased');
  const LE = require(path.join(__dirname, '..', 'assets', 'js', 'le-link.js'));
  h.assert(LE.OPS.indexOf('cutout.keep') >= 0, 'file op listed');
  h.assert.noErrors(page);
};

module.exports = cases;

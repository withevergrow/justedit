'use strict';
/* LE.detect: people, faces and objects in real stock photos; image.detect through the agent; lazy and licence-clean. */
const cases = {};

async function studio(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.lazy && window.LEStudio && window.LEStudio.scene);
  return page;
}
const analyze = (page, url) => page.evaluate(async (u) => {
  if (!LE.detect) await LE.lazy('/assets/js/le-detect.js');
  const blob = await (await fetch(u)).blob();
  return LE.detect.analyze(blob, { quiet: true });
}, url);
/* The people photos come in two versions (tests/stock-local.test.js). The generated podcast photo also shows a laptop and
   mugs, and in the generated meeting the detector finds four of the five people. */
const original = (id) => require('../assets/data/stock-local.json').images.find((im) => im.id === id).model === 'photo/pixabay';
const inUnit = (b) => b.x >= 0 && b.y >= 0 && b.w > 0 && b.h > 0 && b.x + b.w <= 1.001 && b.y + b.h <= 1.001;

cases['nothing is fetched until asked; the model comes from this site when Hugging Face is unreachable'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const before = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  h.assert(!before.some((u) => /le-detect|yolos/.test(u)), 'Detector loaded before asked');
  await page.route(/huggingface\.co/, (r) => r.abort());
  const r = await analyze(page, '/assets/photos/stock/people-photo/people-photo-05.webp');
  h.assert.equal(r.model.from, 'site');
  h.assert.equal(r.kind, 'portrait');
  h.assert.equal(r.people.length, 1);
  h.assert(r.faces.length >= 1, 'no face found');
  h.assert(['ben2', 'u2net_human_seg-int8'].indexOf(r.suggestModel) >= 0, 'suggested ' + r.suggestModel);
  h.assert(r.people.every((p) => inUnit(p.box)) && r.faces.every((f) => inUnit(f.box)), 'boxes outside 0..1');
  /* The aborted Hugging Face request logs one ERR_FAILED; anything else is a real error. */
  if (Array.isArray(page.errors)) page.errors = page.errors.filter((e) => !/ERR_FAILED/.test(String(e)));
  h.assert.noErrors(page);
};

cases['a group photo lists each person, with faces inside their boxes'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const r = await analyze(page, '/assets/photos/stock/people-photo/people-photo-17.webp');
  h.assert.equal(r.kind, 'group');
  h.assert(r.people.length >= (original('people-photo-17') ? 5 : 4), 'people: ' + r.people.length);
  h.assert(r.objects.some((o) => o.label === 'cup'), 'no cup among ' + r.objects.map((o) => o.label));
  r.people.forEach((p) => p.faces.forEach((i) => {
    const f = r.faces[i].box, cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    h.assert(cx >= p.box.x - 0.05 && cx <= p.box.x + p.box.w + 0.05 && cy >= p.box.y - 0.05 && cy <= p.box.y + p.box.h + 0.05, 'face outside its person');
  }));
};

cases['a product shot is a product, without people'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const r = await analyze(page, '/assets/photos/stock/campaign-drinks/campaign-drinks-11.webp');
  h.assert.equal(r.people.length, 0);
  h.assert.equal(r.kind, 'product');
  h.assert(r.objects.length >= 1 && r.objects.every((o) => inUnit(o.box)), 'objects: ' + JSON.stringify(r.objects));
};

cases['image.detect answers through LEAgent.command for a photo layer, and is a studio-only query in files'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/stock/people-photo/people-photo-14.webp')).blob();
    await LEStudio.newFromPhoto(new File([b], 'p.webp', { type: 'image/webp' }));
  });
  await page.waitForFunction(() => window.LEAgent);
  const r = await page.evaluate(async () => {
    const l = LEStudio.scene.layers().find((x) => x.type === 'image');
    return LEAgent.command({ op: 'image.detect', id: l.id });
  });
  h.assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  h.assert.equal(r.kind, original('people-photo-14') ? 'group' : 'mixed');
  h.assert(r.people.length >= 2 && typeof r.next === 'string' && r.suggestModel, 'answer: ' + JSON.stringify(r).slice(0, 300));
  const bad = await page.evaluate(() => LEAgent.command({ op: 'image.detect', id: 'nope' }));
  h.assert.equal(bad.ok, false);
  await h.need(page, ['link']);
  await page.waitForFunction(() => window.LE && LE.link);
  const file = await page.evaluate(() => {
    const doc = { format: 'localeditor-design', version: 1, pages: [{ width: 100, height: 100, layers: [] }] };
    const r = LE.link.applyOps(doc, [{ op: 'image.detect', id: 'p' }]);
    return r.errors && r.errors[0];
  });
  h.assert(file && file.code === 'unsupported' && /studio/.test(file.message), 'file mode: ' + JSON.stringify(file));
};

module.exports = cases;

'use strict';
/* The agent's cut-out loop: every cut-out answer carries "feedback" (verdict, metrics, issues with ready operations and a
   small picture), cutout.inspect adds close-ups, cutout.compare tries models without changing the design and
   cutout.choose applies one. The suggested operations must actually fix what they name. */
const path = require('path');
const cases = {};

async function session(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Cut-out loop' }));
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
const issue = (fb, name) => (fb.issues || []).filter((q) => q.issue === name)[0];

cases['every cut-out answer carries feedback, and its suggested operations fix loose parts and holes'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUri(page, '/assets/photos/stock/campaign-people/campaign-people-06.webp');
  let r = await apply(page, [{ op: 'add', layer: { id: 'g', type: 'image', src, x: 0, y: 0, w: 1080, h: 1080, fit: 'contain' } }]);
  h.assert(r.ok, JSON.stringify(r).slice(0, 300));
  r = await apply(page, [{ op: 'image.cutout', id: 'g', model: 'u2netp' }]);
  const f = r.followUp && r.followUp[0];
  h.assert(r.ok && f && f.ok && f.feedback, JSON.stringify(r).slice(0, 600));
  const fb = f.feedback;
  h.assert(['good', 'check', 'fix'].indexOf(fb.verdict) >= 0 && fb.metrics.kept > 0.05 && fb.metrics.mask.width > 0, JSON.stringify(fb.metrics).slice(0, 400));
  h.assert(fb.preview && /^data:image\/(webp|png)/.test(fb.preview.image) && fb.preview.width <= 384 && fb.preview.image.length < 200000, 'a small picture by default');
  h.assert(Array.isArray(fb.issues) && fb.issues.every((q) => q.issue && q.severity && q.why), 'issues are named');

  /* a loose blob in a corner: named, circled and fixed by its own suggestion */
  r = await apply(page, [{ op: 'cutout.shape', id: 'g', units: 'photo', points: [[0.02, 0.9], [0.05, 0.9], [0.05, 0.93], [0.02, 0.93]], combine: 'add' }]);
  h.assert(r.ok && r.results[0].feedback, JSON.stringify(r).slice(0, 300));
  let isl = issue(r.results[0].feedback, 'islands');
  h.assert(isl && isl.op && isl.op.op === 'cutout.points' && isl.op.negative.some((p) => p[0] < 0.07 && p[1] > 0.88), 'the blob is found: ' + JSON.stringify(r.results[0].feedback.issues));
  const n0 = r.results[0].feedback.metrics.islands.count;
  r = await apply(page, [isl.op]);
  h.assert(r.ok && r.results[0].feedback.metrics.islands.count < n0, 'the suggestion removes it: ' + JSON.stringify(r).slice(0, 400));

  /* a hole punched into a person: the subject's colour shows it is not a gap; the brush suggestion fills it */
  const q = await page.evaluate(() => LEAgent.command({ op: 'cutout.subjects', id: 'g' }));
  const pb = q.subjects.filter((s) => s.label === 'person')[0].box, cx = pb.x + pb.w / 2, cy = pb.y + pb.h * 0.55, d = 0.012;
  r = await apply(page, [{ op: 'cutout.shape', id: 'g', units: 'photo', points: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]], combine: 'subtract' }]);
  const hole = issue(r.results[0].feedback, 'holes');
  h.assert(hole && hole.op.op === 'cutout.brush' && hole.op.strokes[0].mode === 'keep', 'the hole is found: ' + JSON.stringify(r.results[0].feedback.issues));
  r = await apply(page, [hole.op]);
  h.assert(r.ok && !issue(r.results[0].feedback, 'holes'), 'the brush fills it: ' + JSON.stringify(r.results[0].feedback.issues));
  /* opt-outs */
  r = await apply(page, [{ op: 'cutout.refine', id: 'g', smooth: 1, preview: false }]);
  h.assert(r.ok && r.results[0].feedback && !r.results[0].feedback.preview, 'preview: false keeps the numbers only');
  r = await apply(page, [{ op: 'cutout.refine', id: 'g', smooth: 1, feedback: false }]);
  h.assert(r.ok && !r.results[0].feedback, 'feedback: false');
  h.assert.noErrors(page);
};

cases['cutout.inspect gives close-ups; cutout.compare tries options without changes and cutout.choose applies one'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUri(page, '/assets/photos/stock/campaign-drinks/campaign-drinks-11.webp');
  let r = await apply(page, [{ op: 'add', layer: { id: 'p', type: 'image', src, x: 0, y: 0, w: 1080, h: 1350, fit: 'contain' } }]);
  r = await page.evaluate(() => LEAgent.command({ op: 'cutout.inspect', id: 'p' }));
  h.assert(!r.ok && /no cut-out yet/.test(r.message), JSON.stringify(r).slice(0, 200));
  r = await apply(page, [{ op: 'cutout.choose', id: 'p', pick: 1 }]);
  h.assert(!r.ok && /cutout\.compare/.test(r.errors[0].message), JSON.stringify(r.errors));

  const undo0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  const cmp = await page.evaluate(() => LEAgent.command({ op: 'cutout.compare', id: 'p', try: ['u2netp', { model: 'u2netp', matte: false }], bg: '#00FF66' }));
  h.assert(cmp.ok && cmp.tried.length === 2 && cmp.tried.every((t) => t.ok && t.preview && t.metrics && typeof t.score === 'number'), JSON.stringify(cmp).slice(0, 500));
  h.assert(cmp.best === 1 || cmp.best === 2, 'a best pick');
  h.assert(await page.evaluate(() => !LEStudio.L('p').cutout || !LEStudio.L('p').cutout.asset), 'compare changes nothing');
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), undo0, 'no undo step');
  r = await page.evaluate(() => LEAgent.command({ op: 'cutout.compare', id: 'p', try: ['nope'] }));
  h.assert(!r.ok && /No model "nope"/.test(r.message), JSON.stringify(r).slice(0, 200));

  r = await apply(page, [{ op: 'cutout.choose', id: 'p', pick: 2 }]);
  h.assert(r.ok && r.results[0].model === 'u2netp' && r.results[0].matte === false && r.results[0].feedback, JSON.stringify(r).slice(0, 400));
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length) - undo0, 1, 'one undo step');
  r = await apply(page, [{ op: 'cutout.choose', id: 'p', pick: 9 }]);
  h.assert(!r.ok && r.errors[0].path === '/ops/0/pick', JSON.stringify(r.errors));

  const ins = await page.evaluate(() => LEAgent.command({ op: 'cutout.inspect', id: 'p', regions: 2 }));
  h.assert(ins.ok && ins.verdict && ins.preview && ins.preview.width <= 768 && Array.isArray(ins.regions) && ins.regions.length <= 2, JSON.stringify(ins).slice(0, 400));
  h.assert(ins.regions.every((g) => g.why && /^data:image\/png/.test(g.image) && g.region.units === 'photo'), 'close-ups say why');

  /* files: cutout.choose / inspect are studio-only; manual ops still answer with shape feedback */
  const L = require(path.join(__dirname, '..', 'assets', 'js', 'le-link.js'));
  h.assert(L.OPS.indexOf('cutout.choose') >= 0, 'cutout.choose listed for files');
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* School segment for the profile wording (LE.profile.segment / words / segmentForMaker, ?for=school) and the
   home page's everyday PDF job buttons. */
const cases = {};

cases['home: five plain job buttons above the fold, each a labelled link'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp);
    const jobs = await page.evaluate(() => [...document.querySelectorAll('.hp-pdfjobs a')].map((a) => ({ t: a.textContent.trim(), href: a.getAttribute('href'), top: a.getBoundingClientRect().top, h: a.getBoundingClientRect().height })));
    h.assert.equal(jobs.map((j) => j.t).join('|'), 'Edit a photo|Make an invitation|Remove a background|Sign a PDF|Make an invoice', 'job labels at ' + vp);
    h.assert(jobs.every((j) => j.href && j.h >= 40), 'jobs have targets and are tappable at ' + vp);
    if (vp === 'desktop') h.assert(jobs.every((j) => j.top < 900), 'jobs sit above the fold on desktop');
    h.assert(await h.noOverflow(page), 'no sideways scroll at ' + vp);
    h.assert.noErrors(page);
  }
};

cases['business is the default segment and keeps business words'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['profile']);
  const r = await page.evaluate(() => ({ seg: LE.profile.segment(), w: LE.profile.words() }));
  h.assert.equal(r.seg, 'business');
  h.assert.equal(r.w.title, 'Business profile');
  h.assert.equal(r.w.nameLabel, 'Business name');
  h.assert(r.w.tax === true, 'business keeps tax');
};

cases['?for=school switches the words, is remembered, and ?for=business clears it'] = async ({ browser, base, h }) => {
  let page = await h.open(browser, base, '/studio/?for=school', 'desktop');
  await h.need(page, ['profile']);
  let r = await page.evaluate(() => ({ seg: LE.profile.segment(), w: LE.profile.words(), kept: localStorage.getItem('le-profile-segment') }));
  h.assert.equal(r.seg, 'school');
  h.assert.equal(r.w.title, 'Your school details');
  h.assert.equal(r.w.nameLabel, 'School or class name');
  h.assert.equal(r.w.signature, 'Teacher name and signature');
  h.assert(r.w.tax === false, 'no tax pitch');
  h.assert.equal(r.kept, 'school');
  /* a later visit without the param keeps it */
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await h.need(page, ['profile']);
  h.assert.equal(await page.evaluate(() => LE.profile.segment()), 'school', 'remembered');
  await page.goto(base + '/studio/?for=business', { waitUntil: 'networkidle' });
  await h.need(page, ['profile']);
  h.assert.equal(await page.evaluate(() => LE.profile.segment()), 'business', 'cleared');
};

cases['segmentForMaker maps certificate, worksheet and classroom makers to school'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['profile']);
  const r = await page.evaluate(() => {
    const f = LE.profile.segmentForMaker;
    return [f('certificate'), f({ id: 'worksheet' }), f({ kind: 'classroom' }), f('quote'), f({ id: 'invoice' }), f(), LE.profile.words('school').segment, LE.profile.words('teacher').segment];
  });
  h.assert.equal(r.join(','), 'school,school,school,business,business,business,school,school');
};

cases['editor and setup use school words and no tax fold when the segment is school'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['profile']);
  await page.evaluate(() => LE.profile.open({ segment: 'school' }));
  await page.waitForSelector('#bp-title');
  const r = await page.evaluate(() => {
    const t = document.querySelector('#bp-title').textContent;
    const labels = [...document.querySelectorAll('.bp-sheet label, .bp-sheet .bp-label, .bp-sheet summary')].map((e) => e.textContent.trim()).join('|');
    return { t, labels };
  });
  h.assert.equal(r.t, 'Your school details');
  h.assert(r.labels.includes('School or class name'), 'name label: ' + r.labels);
  h.assert(r.labels.includes('Teacher name and signature'), 'signature fold');
  h.assert(!/Tax and registration/.test(r.labels), 'no tax fold');
  await page.evaluate(() => LE.profileUI.close(true));
  await page.waitForTimeout(400);
  await page.evaluate(() => { LE.profile.setSegment('business'); return LE.profile.open({}); });
  await page.waitForSelector('#bp-title');
  h.assert.equal(await page.evaluate(() => document.querySelector('#bp-title').textContent), 'Business profile');
  h.assert.noErrors(page);
};

cases['setup asks only the school screen for a school segment'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['profile']);
  await page.evaluate(() => { LE.profile.clear(); LE.profile.setup({ segment: 'school', fresh: true }); });
  await page.waitForSelector('.bps-sheet');
  const r = await page.evaluate(() => ({ lab: document.querySelector('.bps-namebox label').textContent, title: document.querySelector('.bps-sheet h2, .bps-sheet .bps-title') && document.querySelector('.bps-sheet h2, .bps-sheet .bps-title').textContent, aria: document.querySelector('.bps-sheet').getAttribute('aria-label'), dots: document.querySelectorAll('.bps-dots i').length }));
  h.assert.equal(r.lab, 'School or class name');
  h.assert.equal(r.aria, 'Set up your school details');
  h.assert.equal(r.dots, 1);
  h.assert(!/tax/i.test(await page.evaluate(() => document.querySelector('.bps-sheet').textContent)), 'no tax wording');
};

module.exports = cases;

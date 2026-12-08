/* Photo privacy check page: the empty page, the findings for a photo, the keep options and the result. */
'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/photo-privacy/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.LEPhotoPrivacy);
    await t.pause(1000);
    await t.shot('privacy-page');
    await p.evaluate(() => { const e = document.querySelector('#tool'); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84 }); });
    await t.pause(600);
    await t.shot('privacy-choose', { ring: p.getByRole('button', { name: 'Choose photos' }).first() });
    await t.addFiles([t.sample.file('tests/fixtures/privacy/full.jpg'), t.sample.file('tests/fixtures/privacy/clean.jpg')]);
    await t.pause(2500);
    await p.evaluate(() => { const e = document.querySelector('#tool'); window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - 84 }); });
    await t.pause(600);
    await t.shot('privacy-findings', { ring: '#pp-list' });
    await p.evaluate(() => { const e = document.querySelector('#pp-keep'); e.scrollIntoView({ block: 'center' }); });
    await t.pause(600);
    await t.shot('privacy-options', { ring: ['#pp-keep', '#pp-icc'] });
    await p.evaluate(() => { const e = document.querySelector('#pp-go'); e.scrollIntoView({ block: 'center' }); });
    p.on('download', () => {});
    await t.pause(400);
    await p.locator('#pp-go').click();
    await t.pause(2500);
    await t.shot('privacy-cleaned');
  }
};

/* Mockup studio pictures: lighting, mood, effects, shape, file type, two surfaces and the downloads. */
'use strict';
const M = require('./_mockup.js');

const FILE = 'assets/photos/collage/travel-07.jpg';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await M.open(p, t);
    const tile = p.locator('.sx-lab-tile', { hasText: 'Neon desk' }).first();
    await tile.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await tile.click();
    await t.pause(2500);
    await p.setInputFiles('input[data-mu="file"]', t.sample.file(FILE));
    await t.pause(2800);
    await M.scrollText(p, 'Scene lighting', 8);
    await t.shot('mockup-lighting', { ring: [p.getByText('Scene lighting', { exact: true }).first(), p.getByText('Match design', { exact: true }).first()], ringPad: 6 });
    await p.getByText('Moody', { exact: true }).first().click();
    await t.pause(1500);
    await M.scrollText(p, 'Mood', 8);
    await t.shot('mockup-mood', { ring: [p.getByText('Mood', { exact: true }).first(), p.getByText('Moody', { exact: true }).first()], ringPad: 6 });
    await M.scrollText(p, 'Light on your design', 8);
    await t.shot('mockup-light-on-design', { ring: [p.getByText('Light on your design', { exact: true }).first()], ringPad: 6 });
    await M.head(p, 'Effects').click();
    await t.pause(800);
    await M.scrollText(p, 'Film grain', 120);
    await t.shot('mockup-effects', { ring: [p.getByText('Film grain', { exact: true })], ringPad: 8 });
    await p.getByText('Reset the whole look', { exact: true }).click();
    await t.pause(900);
    await M.scrollText(p, 'The whole scene', 280);
    await p.getByText('16:9', { exact: true }).first().click();
    await t.pause(1500);
    await t.shot('mockup-shape', { ring: [p.getByText('16:9', { exact: true }).first(), p.getByText('Original', { exact: true }).last()], ringPad: 6 });
    await M.head(p, 'More settings').click();
    await t.pause(800);
    await M.scrollText(p, 'File type', 120);
    await t.shot('mockup-file', { ring: [p.getByText('File type', { exact: true }), p.getByText('Standard is', { exact: false })], ringPad: 6 });
  }
};

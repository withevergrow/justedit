/* Mockup studio pictures: two surfaces, saving, and the Design Studio window. */
'use strict';
const M = require('./_mockup.js');
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await M.open(p, t);
    await p.locator('.sx-lab-tile', { hasText: 'Ember duet' }).first().click();
    await t.pause(2500);
    await t.shot('mockup-surfaces', { ring: [p.getByText('Put it on', { exact: true }).first(), p.getByText('Screen 2', { exact: true }).first()], ringPad: 6 });
    await p.getByText('Screen 2', { exact: true }).first().click();
    await t.pause(800);
    await p.setInputFiles('input[data-mu="file"]', t.sample.file('assets/photos/collage/travel-07.jpg'));
    await t.pause(2800);
    await t.shot('mockup-surfaces-result', { ring: [p.getByText('Screen 2', { exact: true }).first()], ringPad: 6 });
    await p.getByRole('button', { name: 'Download' }).first().click();
    await t.pause(1500);
    await t.shot('mockup-saved', { ring: ['button:has-text("Download"), button:has-text("Saved")', 'button:has-text("Copy picture") >> nth=0', 'button:has-text("Open in the Design Studio")'], ringPad: 4 });

    await L.blank(p, t, '1080x1080');
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app:has-text("Mockup studio")', 200);
    await t.shot('mockup-apps', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app:has-text("Mockup studio")'] });
    await p.locator('.sxm-app', { hasText: 'Mockup studio' }).first().click();
    await p.waitForSelector('.sx-modal .sx-lab-tile', { state: 'visible' });
    await t.pause(3500);
    await p.locator('.sx-modal .sx-lab-tile', { hasText: 'Ember pillar' }).first().click();
    await t.pause(2500);
    await t.shot('mockup-dialog', { ring: ['.sx-modal button:has-text("Add to design") >> nth=0', '.sx-modal button:has-text("Copy picture") >> nth=0'], ringPad: 3 });
    await p.locator('.sx-modal button:has-text("Add to design")').first().click();
    await p.waitForFunction(() => !document.querySelector('.sx-modal.is-on'), null, { timeout: 20000 }).catch(() => {});
    await t.pause(2000);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(1000);
    await t.shot('mockup-added');
  }
};

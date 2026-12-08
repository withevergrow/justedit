/* Mockup studio pictures (the stand-alone page). */
'use strict';
const M = require('./_mockup.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await M.open(p, t);
    await t.shot('mockup-tour', { ring: ['input[placeholder="Search scenes"]', '.sx-lab-stage, .sx-lab-canvas', '.sx-lab-insp'], ringPad: -4 });
    await p.locator('.sx-lab-chip', { hasText: 'Phones' }).first().click();
    await t.pause(900);
    await t.shot('mockup-scenes', { ring: ['input[placeholder="Search scenes"]', '.sx-lab-chip:has-text("Phones")'], ringPad: 4 });
    await p.locator('.sx-lab-chip', { hasText: 'All' }).first().click();
    await t.pause(700);
    await p.locator('.sx-lab-tile', { hasText: 'Studio laptop' }).first().scrollIntoViewIfNeeded();
    await p.locator('.sx-lab-tile', { hasText: 'Studio laptop' }).first().click();
    await t.pause(2500);

    await p.setInputFiles('input[data-mu="file"]', t.sample.file('assets/photos/collage/travel-07.jpg'));
    await t.pause(3000);
    await t.shot('mockup-picture', { ring: ['.sx-lab-insp >> nth=0'], ringPad: -3 });
    await M.inspector(p, '.sx-lab-insp [role=group], .sx-lab-insp .sx-lab-seg', 100);
    await t.shot('mockup-placement', { ring: [p.getByText('How it fills the surface')], ringPad: 6 });
  }
};

/* Photo metadata: Photo details for a photo with camera and location data, and one without. */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, t, '/tests/fixtures/privacy/full.jpg');
    await L.selectPhoto(p);
    await t.panel('apps');
    await t.pause(800);
    await t.shot('metadata-apps', { ring: p.locator('#sx-panel-body').getByText('Photo details', { exact: true }).first() });
    await t.panel('apps', { app: 'metadata' });
    await p.mouse.move(1150, 740);
    await t.pause(1500);
    await t.shot('metadata-details', { ring: '#sx-panel-body .sx-meta' });
    await t.shot('metadata-panel', { el: '#sx-panel', pad: 6 });
    await L.start(p, t, '/tests/fixtures/privacy/clean.jpg');
    await L.selectPhoto(p);
    await t.panel('apps', { app: 'metadata' });
    await p.mouse.move(1150, 740);
    await t.pause(1500);
    await t.shot('metadata-clean', { el: '#sx-panel', pad: 6 });
  }
};

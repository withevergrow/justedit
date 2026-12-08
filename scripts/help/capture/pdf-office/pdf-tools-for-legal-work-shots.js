/* PDF tools for legal work pictures: the Legal tools panel and its five tabs. */
'use strict';
const L = require('./_lib');

const tab = (p, id) => p.evaluate((i) => { document.querySelector('[data-lg-go="' + i + '"]').click(); }, id);
const panel = (p, y) => p.evaluate((v) => { const b = document.querySelector('#ps-panel-body'); b.scrollTop = v === 'end' ? 99999 : v; }, y);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, L.fx('contract-v1.pdf'));
    await L.noHint(p);
    const entry = await L.fromTools(p, t, 'Legal tools', false);
    await t.shot('legal-entry', { ring: entry, ringPad: 4 });
    await entry.click();
    await t.pause(1500);
    await t.shot('legal-bates', { ring: '.lg-tab:first-child', ringPad: 3, clip: { x: 0, y: 0, width: 640, height: 800 } });
    await tab(p, 'exhibits');
    await t.pause(900);
    await L.pick(p, t, p.getByRole('button', { name: 'Add exhibits' }), L.fx('contract-v2.pdf'), false);
    await t.pause(900);
    await t.shot('legal-exhibits', { clip: { x: 0, y: 0, width: 640, height: 800 } });
    await panel(p, 'end');
    await t.pause(900);
    await t.shot('legal-exhibits-build', { ring: '[data-lg-run="exhibits"]', ringPad: 4, clip: { x: 0, y: 0, width: 640, height: 800 } });
    await tab(p, 'redactlog');
    await t.pause(900);
    await panel(p, 0);
    await t.shot('legal-redaction-log', { clip: { x: 0, y: 0, width: 640, height: 800 } });
    await tab(p, 'pdfa');
    await t.pause(1500);
    await panel(p, 0);
    await t.shot('legal-pdfa', { clip: { x: 0, y: 0, width: 640, height: 800 } });
    await panel(p, 600);
    await t.pause(400);
    await t.shot('legal-pdfa-fix', { clip: { x: 0, y: 0, width: 640, height: 800 } });
    await tab(p, 'compare');
    await t.pause(900);
    await t.shot('legal-compare', { ring: '.lg-tab.is-on', ringPad: 3, clip: { x: 0, y: 0, width: 640, height: 800 } });
  }
};

/* Certificate maker pictures: the form, a filled form, signatures and details, looks, sizes, the finished design. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, t, 'certificate');
    await p.mouse.move(300, 760);
    await t.shot('cert-form', { ring: ['.mk-field[data-key="kind"]', '.mk-field[data-key="name"]'], ringPad: 4 });
    await p.locator('.mk-field[data-key="kind"] select').selectOption({ label: 'Completion' });
    await L.put(p, 'name', 'Asha Rao');
    await L.put(p, 'reason', 'for finishing the baking course with top marks');
    await L.put(p, 'issuer', 'Maple Street Bakery');
    await p.mouse.move(300, 760);
    await t.pause(1200);
    await t.shot('cert-filled', { ring: ['.mk-field[data-key="name"]', '.mk-field[data-key="reason"]', '.mk-field[data-key="issuer"]'], ringPad: 4 });
    /* Signatures live in More details. */
    await p.locator('details.mk-tier summary').first().click();
    await t.pause(600);
    await L.put(p, 'sig1name', 'Ben Carter');
    await L.put(p, 'sig1role', 'Head baker');
    await L.put(p, 'sig2name', 'Mina Shah');
    await L.put(p, 'sig2role', 'Course tutor');
    await L.reveal(p, '.mk-field[data-key="sig1name"]', 20);
    await t.pause(900);
    await t.shot('cert-signatures', { ring: ['.mk-field[data-key="sig1name"]', '.mk-field[data-key="sig2name"]'], ringPad: 4 });
    await L.reveal(p, '.mk-field[data-key="logo"]', 20);
    await t.shot('cert-details', { ring: ['.mk-field[data-key="logo"]', '.mk-field[data-key="seal"]', '.mk-field[data-key="title"]', '.mk-field[data-key="accent"]'], ringPad: 4 });
    /* Looks. */
    await L.reveal(p, '.mk-stylebox', 30);
    await L.settle(p, 8);
    await L.style(p, 'Noir and gilt').click();
    await p.mouse.move(300, 760);
    await t.pause(1200);
    await t.shot('cert-looks', { ring: L.style(p, 'Noir and gilt'), ringPad: 4 });
    await L.reveal(p, '.mk-sizebox', 300);
    await t.shot('cert-size', { ring: '.mk-sizebox', ringPad: 4 });
    await t.shot('cert-list-button', { ring: '.mk-many', ringPad: 5 });
    await L.make(p, t);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.shot('cert-made');
  }
};

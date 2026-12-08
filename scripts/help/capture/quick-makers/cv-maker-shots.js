/* CV on one page (the resume maker) pictures. */
'use strict';
const L = require('./_lib');
const f = (k) => '.mk-field[data-key="' + k + '"]';

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.open(p, t, 'resume');
    await p.mouse.move(300, 760);
    await t.shot('cv-form', { ring: [f('name'), f('title')], ringPad: 4 });
    await L.put(p, 'name', 'Asha Rao');
    await L.put(p, 'title', 'Bakery manager');
    await L.put(p, 'summary', 'Runs a busy neighbourhood bakery. Trains new staff, plans the weekly menu and keeps the shop on budget.');
    /* The sample rows are replaced one by one; spare rows are removed, missing ones added. */
    const setList = async (k, rows) => {
      const list = p.locator(f(k) + ' .mk-list');
      for (let i = 0; i < rows.length; i++) {
        if ((await list.locator('.mk-row').count()) <= i) await list.locator('button:has-text("Add a line")').click();
        const cells = [].concat(rows[i]);
        for (let c = 0; c < cells.length; c++) await list.locator('.mk-row').nth(i).locator('input').nth(c).fill(cells[c]);
      }
      while ((await list.locator('.mk-row').count()) > rows.length) await list.locator('.mk-row').last().locator('button[aria-label^="Remove"]').click();
    };
    await setList('contact', ['hello@example.com', '+44 113 496 0000', 'Leeds']);
    await setList('experience', [['Bakery manager', 'Maple Street Bakery', '2021 to now', 'Lead a team of six and doubled weekend sales.'], ['Baker', 'Riverside Cafe', '2018 to 2021', 'Baked bread and cakes for a busy morning trade.']]);
    await p.mouse.move(300, 760);
    await t.pause(1200);
    await L.reveal(p, f('contact'), 10);
    await t.shot('cv-contact', { ring: [f('contact'), f('summary')], ringPad: 4 });
    await L.reveal(p, f('experience'), 10);
    await t.shot('cv-experience', { ring: [f('experience')], ringPad: 4 });
    await p.locator('details.mk-tier summary').first().click();
    await t.pause(600);
    await setList('skills', ['Baking', 'Team training', 'Stock control']);
    await setList('education', [['Food safety certificate', 'Leeds College, 2018']]);
    await L.reveal(p, f('education'), 20);
    await t.pause(800);
    await t.shot('cv-more', { ring: [f('education'), f('skills')], ringPad: 4 });
    await L.reveal(p, '.mk-stylebox', 30);
    await L.settle(p, 8);
    await t.pause(300);
    const names = await p.evaluate(() => [...document.querySelectorAll('.mk-stylebox button')].map((b) => b.textContent.trim()).filter(Boolean).slice(0, 40));
    console.log('STYLES', JSON.stringify(names));
    await L.style(p, 'Maison').click();
    await p.mouse.move(300, 760);
    await t.pause(1200);
    await t.shot('cv-looks', { ring: L.style(p, 'Maison'), ringPad: 4 });
    await L.reveal(p, '.mk-sizebox', 300);
    await t.shot('cv-size', { ring: '.mk-sizebox', ringPad: 4 });
    await L.make(p, t);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.shot('cv-made');
  }
};

/* Design files, the brand file and recipe files in the studio: where to save and open them. */
'use strict';
const { BATCHES } = require('./_poster.js');
const { ringIn, unringIn } = require('./_ring.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await t.studio('/studio/?agent=1');
    await p.click('.sxa-ask [data-yes]');
    await t.pause(600);
    await p.evaluate(async (B) => {
      await LEAgent.begin({ name: 'Claude', task: 'Bake sale poster', wait: 5000 });
      LEAgent._person.setSpeed('instant');
      for (const b of B) await LEAgent.apply(b.ops, { label: b.label });
      await LEAgent.apply([{ op: 'rename', name: 'Bake sale poster' }], { label: 'Name' });
      await LEAgent.end({ summary: 'Made a bake sale poster' });
    }, BATCHES);
    await t.pause(1200);
    await p.click('.sxa-bar [data-act="more"]').catch(() => {});
    await p.click('.sxa-bar [data-act="off"]').catch(() => {});
    await p.keyboard.press('Escape');
    await t.pause(500);
    await p.mouse.move(700, 450);
    await p.getByRole('button', { name: 'Menu' }).first().click();
    await t.pause(900);
    await p.mouse.move(700, 450);
    await t.shot('fmt-menu-file', { ring: p.locator('button:has-text("Import a design file")').first(), ringPad: 5 });
    await p.locator('#sx-mm-tab-save').dispatchEvent('click');
    await t.pause(700);
    await t.shot('fmt-menu-save', { ring: p.locator('button:has-text("Save as an open design file")').first(), ringPad: 5 });
    await p.locator('button:has-text("Save as an open design file")').first().click();
    await t.pause(2000);
    await t.shot('fmt-save-dialog', { ring: ['.sxd-save .sxd-choices', '.sxd-save [data-go]'], ringPad: 4 });
    await p.keyboard.press('Escape');
    await t.pause(500);

    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await p.mouse.move(900, 500);
    /* The Brand kit's Brand file fold. */
    await p.evaluate(() => LEStudio.openPanel('brand'));
    await t.pause(1500);
    const fold = p.locator('summary:has-text("Brand file"), button:has-text("Brand file")').first();
    if (await fold.count()) { await fold.scrollIntoViewIfNeeded(); await fold.click().catch(() => {}); await t.pause(700); }
    await p.locator('button:has-text("Export brand file")').first().scrollIntoViewIfNeeded().catch(() => {});
    await t.pause(500);
    await t.shot('brand-kit-file', { ring: ['button:has-text("Import brand file")', 'button:has-text("Export brand file")'], ringPad: 4 });

    /* Recipes: Import. */
    await p.evaluate(() => LEStudio.openPanel('recipes'));
    await t.pause(1800);
    await t.pause(600);
    await p.locator('button[data-le-help="recipes.import"]').first().dispatchEvent('click');
    await t.pause(1200);
    await t.shot('recipes-import');
    await p.keyboard.press('Escape');

    /* PDF workflows. */
    await p.goto(base + '/pdf-studio/?panel=office&job=workflows', { waitUntil: 'networkidle' });
    await t.pause(2500);
    await t.shot('pdf-workflows', { ring: ['button:has-text("New workflow")'], ringPad: 4 });
  }
};

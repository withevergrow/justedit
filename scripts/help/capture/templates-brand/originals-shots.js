'use strict';
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await p.goto(base + '/fonts/', { waitUntil: 'load' });
    await t.pause(3500);
    await t.shot('originals-top');
    await p.locator('main input').first().fill('Maple Street Bakery');
    await t.pause(2000);
    await t.shot('originals-type', { ring: ['main input'] });
    await p.getByRole('button', { name: 'Bold' }).first().click().catch(() => {});
    await t.pause(1200);
    const chip = p.locator('button, a').filter({ hasText: /^Trust$/ }).first();
    await t.shot('originals-groups', { ring: chip });
    await chip.click();
    await t.pause(2500);
    await t.shot('originals-group');
    const use = p.locator('a[data-studio]').first();
    await use.scrollIntoViewIfNeeded();
    await t.pause(800);
    await t.shot('originals-use', { ring: use, ringPad: 6 });
    await use.click();
    await p.getByRole('button', { name: 'Use this template' }).waitFor({ timeout: 30000 });
    await t.pause(1500);
    await t.shot('originals-dialog', { ring: p.getByRole('button', { name: 'Use this template' }) });
    await p.getByRole('button', { name: 'Use this template' }).click();
    await p.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.project && window.LEStudio.scene.layers().length > 0, null, { timeout: 30000 });
    await t.pause(3000);
    await t.shot('originals-studio');
  }
};

/* Brand kit: Menu, Edit, Brand kit; colours from the design, fonts, a logo; then use a brand colour. */
'use strict';
const L = require('./_lib.js');
const logoFile = require('./_logo.js');
module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.blank(p, t);
    await L.applyTemplate(p, t, 'ig-quote-forest');
    await L.closePanel(p);
    await p.mouse.move(900, 600);
    await t.pause(900);
    t.mark('start');
    await t.tap(p.locator('button', { hasText: 'Menu' }).first());
    await t.pause(900);
    await t.tap(p.getByRole('tab', { name: 'Edit' }));
    await t.pause(800);
    await t.tap(p.locator('button', { hasText: 'Brand kit' }).first());
    await p.waitForSelector('#sx-panel-body .sx-kit-font', { timeout: 20000 });
    await t.pause(1200);
    await t.tap(p.getByRole('button', { name: 'Add all colours from this design' }));
    await t.pause(1500);
    await t.to(p.getByLabel('heading font', { exact: true }), 10);
    await p.getByLabel('heading font', { exact: true }).selectOption('Fraunces');
    await t.pause(900);
    await t.to(p.getByLabel('body font', { exact: true }), 10);
    await p.getByLabel('body font', { exact: true }).selectOption('Inter');
    await t.pause(900);
    await p.locator('#sx-panel-body input[type=file][accept*="svg"]').setInputFiles(logoFile());
    await p.waitForSelector('#sx-panel-body .sx-kit-logo', { timeout: 15000 });
    await t.pause(1500);
    await t.tap(p.locator('#sx-panel-body .sx-kit-logo .sx-thumb').first());
    await t.pause(1800);
    t.mark('end');
  }
};

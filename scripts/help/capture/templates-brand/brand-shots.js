'use strict';
const L = require('./_lib.js');
const logoFile = require('./_logo.js');
module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t);
    await L.applyTemplate(p, t, 'ig-quote-forest');
    await L.closePanel(p);
    await t.tap(p.locator('button', { hasText: 'Menu' }).first());
    await t.pause(900);
    await t.tap(p.getByRole('tab', { name: 'Edit' }));
    await t.pause(800);
    const card = p.locator('button', { hasText: 'Brand kit' }).first();
    await t.shot('brand-menu', { ring: card });
    await t.tap(card);
    await p.waitForSelector('#sx-panel-body .sx-kit-font', { timeout: 20000 });
    await t.pause(1200);
    await p.mouse.move(1100, 760);
    await t.shot('brand-empty');
    /* add a colour by hand */
    await t.tap(p.getByRole('button', { name: 'Add a brand colour' }));
    await t.pause(1200);
    await p.evaluate(() => { document.querySelectorAll('.sx-cp-body, .sx-pop, .sx-cp').forEach((e) => { e.scrollTop = 99999; }); });
    await t.pause(500);
    await t.shot('brand-add-colour', { ring: p.getByRole('button', { name: 'Add to brand kit' }) });
    await p.getByRole('button', { name: 'Add to brand kit' }).click();
    await t.pause(1000);
    await p.getByRole('button', { name: 'Add all colours from this design' }).click();
    await t.pause(1200);
    await p.mouse.move(1100, 760);
    await t.shot('brand-colours', { ring: ['#sx-panel-body .sx-sws', p.getByRole('button', { name: 'Add all colours from this design' })] });
    await p.getByLabel('heading font', { exact: true }).selectOption('Fraunces');
    await p.getByLabel('body font', { exact: true }).selectOption('Inter');
    await t.pause(800);
    await p.locator('#sx-panel-body input[type=file][accept*="svg"]').setInputFiles(logoFile());
    await p.waitForSelector('#sx-panel-body .sx-kit-logo', { timeout: 15000 });
    await t.pause(1500);
    await p.mouse.move(1100, 760);
    await t.shot('brand-fonts', { ring: '#sx-panel-body .sx-kit-font' });
    await t.shot('brand-logos', { ring: '#sx-panel-body .sx-kit-logo' });
    await p.getByRole('button', { name: 'Brand file' }).first().click().catch(() => {});
    await t.pause(800);
    await t.shot('brand-file', { ring: [p.getByRole('button', { name: 'Import brand file' }), p.getByRole('button', { name: 'Export brand file' })] });
    /* use a brand colour on selected text */
    const r = await p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter(x => x.type === 'text' && /Design is/.test(x.text || ''))[0]; const s = c.scene.screenRect(l.id); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await p.mouse.click(r.x, r.y);
    await t.pause(900);
    await p.evaluate(() => window.LEStudio.openPanel('brand'));
    await p.waitForSelector('#sx-panel-body .sx-sws', { timeout: 15000 });
    await t.pause(1200);
    const sw = p.locator('#sx-panel-body .sx-sws .sx-sw:not(.is-add)').nth(0);
    await t.tap(sw);
    await t.pause(1000);
    await p.mouse.move(1100, 760);
    await t.shot('brand-apply', { ring: sw });
    /* brand colours inside Swap colours */
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await t.tap(p.getByRole('button', { name: 'Swap colours, fonts & text' }));
    await t.pause(1500);
    await t.tap(p.locator('#sx-panel-body button', { hasText: /#[0-9a-f]{6}/i }).first());
    await t.pause(1200);
    await p.mouse.move(1100, 760);
    await t.shot('brand-in-picker', { ring: p.getByText('BRAND KIT', { exact: false }).first() });
  }
};

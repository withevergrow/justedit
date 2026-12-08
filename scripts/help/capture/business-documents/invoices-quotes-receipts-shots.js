/* The Documents panel end to end: the panel, all fields, designs, the check, the buttons, the finished page, drafts. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 120000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    /* The panel and the country picker */
    await L.open(p, base, '');
    await t.shot('docs-panel', { clip: L.PANEL, ring: ['.pdm-country-change', '.pdm-more-btn'], ringPad: 5 });
    await p.locator('.pdm-country-change').click();
    await p.selectOption('#pdm-panel-country', 'IN');
    await t.pause(900);
    await p.locator('.pdm-more-btn').click();
    await t.pause(500);
    await L.panelEnd(p);
    await t.shot('docs-panel-india', { clip: L.PANEL, ring: ['[data-kind="rent-receipt"]', '[data-kind="payslip"]'], ringPad: 4 });

    /* All fields, filled with a made-up bakery */
    await L.open(p, base, 'kind=invoice&country=GB', 'full');
    await L.fillSeller(p, null, { vat: 'GB000000000', company: '00000000', office: '12 Maple Street, Leeds LS1 1AA' });
    await L.fillBuyer(p);
    await L.fillLines(p, [['Birthday cake, chocolate', 2, 'cake', 24], ['Sourdough loaves', 30, 'loaf', 3.5], ['Cupcakes, box of six', 4, 'box', 12]]);
    await L.fillEnd(p, { payment: 'Account name: Maple Street Bakery\nSort code 00-00-00 · Account 00000000', 'sign.name': 'Ben Carter', 'sign.title': 'Owner', reference: 'ORDER-001' });
    await L.settle(p, 1800);
    await L.scrollTop(p);
    await t.shot('docs-form', { ring: '.pdm-top', ringPad: 6 });
    await L.fold(p, 'More design options');
    await L.field(p, '[data-path="watermark"]', 330);
    await t.shot('docs-design-options', { ring: '[data-path="watermark"]', ringPad: 6 });
    await L.section(p, 'Lines', 8);
    await t.shot('docs-lines');
    await L.section(p, 'Check before you send', 8);
    await t.shot('docs-check');
    await L.scrollTop(p);
    await t.shot('docs-bar', { clip: { x: 0, y: 1030, width: 1280, height: 70 }, ring: ['[data-act="docs-save"]', '[data-act="docs-share"]', '[data-act="docs-studio"]', '[data-act="docs-pdf"]'], ringPad: 4 });
    await t.shot('docs-finished', { el: '.pdm-page', pad: 10 });

    /* The design gallery */
    await p.locator('[data-act="gallery"]').click();
    await L.galleryReady(p);
    await t.shot('docs-gallery');
    await p.keyboard.press('Escape');
    await t.pause(600);

    /* A saved draft appears in the panel */
    await p.locator('[data-act="docs-save"]').click();
    await t.pause(900);
    await p.locator('.pdm-close').click();
    await t.pause(1200);
    await L.panelEnd(p);
    await t.shot('docs-drafts', { clip: L.PANEL, ring: '.pdm-drafts', ringPad: 5 });
  }
};

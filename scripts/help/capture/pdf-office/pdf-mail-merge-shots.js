/* Mail-merge pictures. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=bulk&job=merge');
    await t.shot('merge-open', { ring: '.pb-work .pb-source .btn:not(.btn-ghost)', ringPad: 5 });
    await L.mergeTemplate(p, t, null, false);
    await p.waitForSelector('.pb-info .pb-ok');
    await t.shot('merge-template', { ring: '.pb-info', ringPad: 4 });
    await p.getByRole('button', { name: 'Paste rows' }).click();
    await t.pause(600);
    await t.shot('merge-paste', { ring: '#pb-paste-ta', ringPad: 4 });
    await L.mergeSheet(p, t, null, false);
    await p.waitForSelector('.pb-map-row');
    await t.pause(1500);
    await p.evaluate(() => window.scrollTo(0, 0));
    await t.shot('merge-people');
    await L.into(p, '.pb-map-row');
    await t.pause(500);
    await t.shot('merge-match', { ring: '.pb-map', ringPad: 4 });
    await p.fill('#pb-merge-name', 'Payslip-{{Name}}');
    await L.into(p, '#pb-merge-name');
    await t.pause(500);
    await t.shot('merge-names', { ring: '#pb-merge-name', ringPad: 4 });
    await p.click('.pb-work .ps-seg button[data-v="pattern"]');
    await t.pause(600);
    await L.into(p, '#pb-merge-pwpat', 'center');
    await t.pause(500);
    await t.shot('merge-passwords', { ring: '.pb-work .ps-seg', ringPad: 4 });
    await p.locator('.pb-work .ps-switch, .pb-work label.ps-toggle, .pb-work .ps-toggle').last().click();
    await t.pause(500);
    await L.into(p, '.pb-work .ps-toggle:last-of-type', 'center');
    await p.evaluate(() => { const m = document.querySelector('.pb-body'); m.scrollTop = m.scrollHeight; });
    await t.pause(600);
    await t.shot('merge-watermark');
    await p.locator('.pb-preview-meta, .pb-side').first().scrollIntoViewIfNeeded();
    await p.evaluate(() => { const m = document.querySelector('.pb-body'); m.scrollTop = 0; });
    await p.locator('.pb-side button').last().click().catch(() => {});
    await t.pause(1000);
    await p.evaluate(() => { document.querySelector('.pb-body').scrollTop = 0; });
    await t.pause(400);
    await t.shot('merge-preview', { ring: '.pb-side', ringPad: 4 });
    await p.click('.pb-go');
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(1500);
    await p.evaluate(() => { document.querySelector('.pb-body').scrollTop = 0; });
    await t.pause(500);
    await t.shot('merge-done', { ring: '.pb-result', ringPad: 4 });
    await L.job(p, base, 'panel=bulk&job=merge');
    await L.mergeTemplate(p, t, L.bulk('form-template.pdf'), false);
    await t.pause(900);
    await t.shot('merge-form-template', { ring: '.pb-info', ringPad: 4 });
    await L.job(p, base, 'panel=bulk&job=merge');
    await L.mergeTemplate(p, t, null, false);
    await L.mergeSheet(p, t, L.bulk('bad-data.csv'), false);
    await t.pause(1500);
    await p.evaluate(() => { const m = document.querySelector('.pb-body'); m.scrollTop = m.scrollHeight; });
    await t.pause(500);
    await t.shot('merge-check');
  }
};

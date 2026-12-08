/* Mail-merge clip: template, spreadsheet, password pattern, preview, create. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.job(p, base, 'panel=bulk&job=merge');
    await p.mouse.move(640, 600);
    await t.pause(900);
    t.mark('start');
    await L.mergeTemplate(p, t);
    await p.waitForSelector('.pb-info .pb-ok');
    await t.pause(700);
    await L.mergeSheet(p, t);
    await p.waitForSelector('.pb-map-row');
    await t.pause(1500);
    await L.into(p, '.pb-map-row');
    await t.pause(1400);
    await t.tap(p.locator('.pb-work .ps-seg button[data-v="pattern"]'), 18);
    await t.pause(800);
    await t.tap(p.locator('.pb-preview-stage, .pb-side').first().locator('button').last(), 14).catch(() => {});
    await t.pause(900);
    await t.tap(p.locator('.pb-go'), 18);
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(2000);
    t.mark('end');
  }
};

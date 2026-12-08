/* Split by text clip: choose the long PDF, click the value that changes, find the parts, split. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'clip',
  posterAt: 0.9,
  async run(p, base, t) {
    await L.job(p, base, 'panel=bulk&job=split');
    await p.mouse.move(640, 600);
    await t.pause(900);
    t.mark('start');
    await L.pick(p, t, '.pb-work .pb-source .btn:not(.btn-ghost)', L.bulk('payslips-30.pdf'));
    await p.waitForSelector('.pb-hit');
    await t.pause(1200);
    await t.tap(p.locator('.pb-hit[title="Employee ID: 10001"]'), 18);
    await t.pause(1400);
    await p.getByRole('button', { name: 'Find the parts' }).scrollIntoViewIfNeeded();
    await t.pause(900);
    await t.tap(p.getByRole('button', { name: 'Find the parts' }), 16);
    await p.waitForSelector('.pb-glist');
    await t.pause(1200);
    await p.locator('.pb-body').evaluate((e) => e.scrollTo({ top: e.scrollHeight, behavior: 'smooth' }));
    await t.pause(2000);
    await t.tap(p.locator('.pb-go'), 18);
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await p.locator('.pb-body').evaluate((e) => e.scrollTo({ top: 0, behavior: 'smooth' }));
    await t.pause(2400);
    t.mark('end');
  }
};

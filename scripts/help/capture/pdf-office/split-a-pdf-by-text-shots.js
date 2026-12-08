/* Split by text pictures. */
'use strict';
const L = require('./_lib');

const top = (p) => p.evaluate(() => { document.querySelector('.pb-body').scrollTop = 0; });
const mode = (p, v) => p.locator('.pb-work .ps-seg button', { hasText: v }).first().click();

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.job(p, base, 'panel=bulk&job=split');
    await t.shot('split-open', { ring: '.pb-work .pb-source .btn:not(.btn-ghost)', ringPad: 5 });
    await L.pick(p, t, '.pb-work .pb-source .btn:not(.btn-ghost)', L.bulk('payslips-30.pdf'), false);
    await p.waitForSelector('.pb-hit');
    await t.pause(1200);
    await t.shot('split-modes', { ring: '.pb-work .ps-seg', ringPad: 4 });
    await p.click('.pb-hit[title="Employee ID: 10001"]');
    await t.pause(700);
    await t.shot('split-click-value', { ring: '.pb-hit[title="Employee ID: 10001"]', ringPad: 5 });
    await p.getByRole('button', { name: 'Find the parts' }).click();
    await p.waitForSelector('.pb-glist');
    await t.pause(800);
    await L.into(p, '.pb-glist', 'start');
    await t.pause(500);
    await t.shot('split-parts', { ring: '.pb-glist', ringPad: 3 });
    await p.locator('.pb-g').nth(1).getByText('Join with previous').click();
    await p.locator('.pb-g').first().locator('input').fill('Asha and Daniel');
    await p.locator('.pb-g').first().locator('input').press('Tab');
    await t.pause(500);
    await t.shot('split-fixed', { ring: '.pb-g:first-child', ringPad: 3 });
    await top(p);
    await p.click('.pb-go');
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await t.pause(1200);
    await top(p);
    await t.pause(400);
    await t.shot('split-done', { ring: '.pb-result', ringPad: 4 });

    await L.job(p, base, 'panel=bulk&job=split');
    await L.pick(p, t, '.pb-work .pb-source .btn:not(.btn-ghost)', L.bulk('payslips-30.pdf'), false);
    await p.waitForSelector('.pb-hit');
    await mode(p, 'Every N');
    await t.pause(700);
    await t.shot('split-every', { ring: '.pb-work .ps-seg', ringPad: 4 });
    await mode(p, 'Bookmarks');
    await t.pause(700);
    await t.shot('split-bookmarks', { ring: '.pb-work .ps-seg', ringPad: 4 });
    await mode(p, 'Blank pages');
    await t.pause(700);
    await t.shot('split-blank', { ring: '.pb-work .ps-seg', ringPad: 4 });
    await mode(p, 'File size');
    await t.pause(700);
    await t.shot('split-size', { ring: '.pb-work .ps-seg', ringPad: 4 });
  }
};

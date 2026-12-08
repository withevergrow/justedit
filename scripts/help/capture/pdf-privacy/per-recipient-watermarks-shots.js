/* Per-recipient watermark pictures: the job list, recipients, the watermark options, tracing, and the result. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addFile(p, t, t.sample.pdf('offer-letter'));
    await p.evaluate(async () => { await LE.modules.need('bulk'); PS.openPanel('bulk'); });
    const job = p.locator('.pb-job[data-job="watermark"]');
    await job.waitFor({ state: 'visible', timeout: 40000 });
    await p.mouse.move(700, 790);
    await t.pause(600);
    await t.shot('watermark-jobs', { ring: job, ringPad: 3 });
    await job.click();
    await p.waitForSelector('.pb-work:not([hidden]) .pb-ta', { timeout: 40000 });
    await t.pause(1500);

    await p.locator('.pb-ta').click();
    await p.keyboard.type('Priya Sharma\nDaniel Okafor\nMeera Joshi', { delay: 8 });
    await t.pause(1500);
    await p.mouse.move(640, 790);
    await t.shot('watermark-recipients', { ring: '.pb-ta', ringPad: 4 });

    const text = p.locator('.pb-step-title', { hasText: 'Watermark' }).first();
    await text.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(1000);
    await t.shot('watermark-look', { ring: ['.pb-work input[type=text]', '.pb-preview'], ringPad: 4 });

    const tiled = p.locator('.pb-work button[data-v="tiled"]'); await tiled.evaluate((e) => e.scrollIntoView({ block: 'center' })); await t.pause(400); await tiled.evaluate((e) => e.click());
    await t.pause(1500);
    await p.mouse.move(640, 790);
    await t.shot('watermark-tiled', { ring: '.pb-preview', ringPad: 4 });

    const tr = p.locator('.pb-work').getByText('Tracing and names').first();
    await tr.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(600);
    await t.shot('watermark-tracing', { ring: '.pb-callout', ringPad: 4 });

    await p.locator('.pb-go').click();
    await p.waitForSelector('.pb-result', { timeout: 90000 });
    await p.locator('.pb-result').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(900);
    await t.shot('watermark-result', { ring: ['.pb-result', '.pb-go'], ringPad: 4 });
  }
};

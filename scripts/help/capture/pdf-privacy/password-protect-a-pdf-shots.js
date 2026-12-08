/* Password protect pictures: the row, the page, the passwords, what readers may do, the result, and removing a password. */
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const L = require('./_lib');

const PASS = 'sample-pass-123';   /* an example only */

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addFile(p, t, t.sample.pdf('offer-letter'));
    await p.evaluate(() => PS.openPanel('security'));
    const row = p.locator('[data-pw-row]');
    await row.waitFor({ state: 'visible', timeout: 40000 });
    await p.mouse.move(700, 790);
    await t.pause(500);
    await t.shot('password-entry', { ring: row, ringPad: 3 });
    await row.click();
    await p.waitForSelector('.pb-work:not([hidden]) .pb-step-title', { timeout: 40000 });
    await t.pause(1200);
    await p.mouse.move(640, 790);
    await t.shot('password-start', { ring: ['.pb-mode', '.pb-source'], ringPad: 4 });

    const pws = p.locator('.pb-work input[type="password"]');
    await pws.nth(0).click();
    await p.keyboard.type(PASS, { delay: 15 });
    await pws.nth(1).click();
    await p.keyboard.type(PASS, { delay: 15 });
    await p.locator('.pb-pw .pb-eye').first().click();
    await t.pause(600);
    await p.mouse.move(640, 790);
    await t.shot('password-typed', { ring: ['.pb-pw:nth-of-type(1)'], ringPad: 4 });

    const rules = p.locator('.pb-work').getByText('What readers may do').first();
    await rules.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(600);
    await t.shot('password-rules', { ring: '.pb-callout', ringPad: 4 });

    await p.locator('.pb-go').click();
    await p.waitForSelector('.pb-result', { timeout: 60000 });
    await t.pause(1000);
    await p.locator('.pb-result').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await t.pause(400);
    await t.shot('password-result', { ring: ['.pb-result', '.pb-go'], ringPad: 4 });

    /* Save the protected copy, then open it again to show removing a password. */
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('.pb-go').click()]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-'));
    const saved = path.join(dir, 'offer-letter-protected.pdf');
    await dl.saveAs(saved);
    await t.pause(500);
    await p.locator('.pb-mode').getByText('Remove a password').click();
    await t.pause(500);
    const x = p.locator('.pb-file-x');
    if (await x.count()) await x.first().click();
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), p.getByRole('button', { name: 'Choose PDFs' }).click()]);
    await fc.setFiles(saved);
    await t.pause(600);
    await p.locator('.pb-work input[type="password"]:visible').first().click();
    await p.keyboard.type(PASS, { delay: 15 });
    await p.locator('.pb-pw:visible .pb-eye').first().click();
    await p.mouse.move(640, 790);
    await t.pause(700);
    await t.shot('password-remove', { ring: ['.pb-mode', '.pb-pw:visible'], ringPad: 4 });
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

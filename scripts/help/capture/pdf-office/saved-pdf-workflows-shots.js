/* Saved workflows pictures. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('./_lib');

const body = (p, y) => p.evaluate((v) => { document.querySelector('.po-body').scrollTop = v === 'end' ? 99999 : v; }, y);

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.choose(p, t, L.fx('contract-v1.pdf'));
    await L.noHint(p);
    const entry = await L.fromTools(p, t, 'Saved workflows', false);
    await t.shot('workflows-entry', { ring: entry, ringPad: 4 });
    await entry.click();
    await p.waitForSelector('.po-wf');
    await t.pause(900);
    await t.shot('workflows-list', { ring: '.po-wf[data-wf="numbered-draft"]', ringPad: 4 });
    await p.click('.po-wf[data-wf="numbered-draft"]');
    await t.pause(600);
    await body(p, 430);
    await t.pause(400);
    await t.shot('workflows-steps', { ring: '.po-wf-steps', ringPad: 4 });
    await p.locator('.po-wf-title').nth(2).click();
    await t.pause(600);
    await t.shot('workflows-step-settings', { ring: '.po-wf-step:nth-child(3)', ringPad: 4 });
    await p.locator('.po-wf-title').nth(2).click();
    await p.locator('.po-body details summary', { hasText: 'Name and file' }).click();
    await body(p, 'end');
    await t.pause(500);
    await t.shot('workflows-name-file', { ring: '.po-body details:has(summary)', ringPad: 4 });
    await t.shot('workflows-add-step', { ring: '[aria-label="Add a step"]', ringPad: 4 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }).catch(() => null), p.click('.po-go')]);
    await p.waitForFunction(() => { const g = document.getElementById('ps-progress'); return !g || g.hidden; }, null, { timeout: 90000 }).catch(() => {});
    await t.pause(1500);
    await body(p, 0);
    await t.shot('workflows-ran', { ring: '.po-side', ringPad: 4 });
    if (dl) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-wf-'));
      const file = path.join(dir, dl.suggestedFilename());
      await dl.saveAs(file);
      await L.start(p, base);
      await L.choose(p, t, file);
      await L.noHint(p);
      await L.rail(p, t, 'pages', true);
      await t.pause(1200);
      await t.shot('workflows-result');
      fs.rmSync(dir, { recursive: true, force: true });
    }

    await L.start(p, base);
    await L.choose(p, t, L.fx('contract-v1.pdf'));
    await L.noHint(p);
    await L.fromTools(p, t, 'Saved workflows');
    await p.click('.po-wf[data-wf="client-pack"]');
    await t.pause(600);
    await t.shot('workflows-import', { ring: '[data-po="wf-import"]', ringPad: 4 });
    await p.click('.po-go');
    await p.waitForSelector('#ps-dialog[open] #po-wf-pw');
    await t.pause(600);
    await t.shot('workflows-password', { ring: '#ps-dialog', ringPad: 6 });
  }
};

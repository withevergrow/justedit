/* Fingerprint receipt pictures: the job, the fingerprint and QR code, the copy options, and the receipt buttons. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.start(p, base);
    await L.addFile(p, t, t.sample.pdf('tenancy-agreement'));
    await p.evaluate(async () => { await LE.modules.need('office'); PS.openPanel('office'); });
    const job = p.locator('.po-job[data-office-job="fingerprint"]');
    await job.waitFor({ state: 'visible', timeout: 40000 });
    await p.mouse.move(700, 790);
    await t.pause(600);
    await t.shot('fingerprint-jobs', { ring: job, ringPad: 3 });
    await job.click();
    await p.waitForSelector('.po-fp', { timeout: 40000 });
    await t.pause(1500);
    await p.mouse.move(640, 790);
    await t.shot('fingerprint-code', { ring: ['.po-fp', '.po-qr'], ringPad: 4 });
    const acts = p.locator('.po-fp ~ .po-row-acts').first();
    await acts.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('fingerprint-buttons', { ring: acts, ringPad: 4 });
    await p.locator('.po-work details.po-group summary').first().click();
    await t.pause(500);
    const more = p.locator('.po-work details.po-group').first();
    await more.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.pause(500);
    await t.shot('fingerprint-copies', { ring: more, ringPad: 4 });
    await t.shot('fingerprint-receipt', { ring: '.po-foot .btn', ringPad: 4 });
  }
};

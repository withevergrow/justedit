/* QR code in the Design Studio: Apps, QR code, the dialog and the code on the page. */
'use strict';
const L = require('./_lib.js');

module.exports = {
  kind: 'shots',
  async run(p, base, t) {
    await L.blank(p, t, '1080x1080');
    await p.evaluate(() => window.LEStudio.openPanel('apps'));
    await p.waitForSelector('.sxm-app');
    await t.pause(1000);
    await L.reveal(p, '.sxm-app:has-text("QR code")', 200);
    await t.shot('qr-studio-apps', { ring: ['.sx-rail-btn:has-text("Apps")', '.sxm-app:has-text("QR code")'] });
    const tile = p.locator('.sxm-app', { hasText: 'QR code' }).first();
    await tile.click();
    await t.pause(1500);
    await t.shot('qr-studio-choice', { ring: [p.locator('#sx-panel-body button', { hasText: 'A code for a link' }).first(), p.locator('#sx-panel-body button', { hasText: 'A code with a frame' }).first()], ringPad: 2 });
    await p.locator('#sx-panel-body').getByText('QR code', { exact: true }).first().click();
    await p.waitForSelector('.sx-modal [data-qr-go]');
    await t.pause(2000);
    await p.fill('.sx-modal input[data-k="web-address"]', 'https://example.com/menu');
    await p.click('.sx-modal button[data-preset="forest"]');
    await t.pause(1800);
    await t.shot('qr-studio-dialog', { ring: ['.sx-modal [data-qr-go]', '.sx-modal [data-qr-many]', '.sx-modal input[data-k="web-address"]'], ringPad: 3 });
    await p.click('.sx-modal [data-qr-go]');
    await t.pause(1800);
    await p.evaluate(() => { window.LEStudio.cmd('fit'); document.querySelectorAll('.sx-toast').forEach((e) => e.remove()); });
    await t.pause(900);
    await t.shot('qr-studio-result', { ring: '[data-cmd="editQr"]', ringPad: 4 });
  }
};

/* Scan with a camera: the real screens, with a photo chosen from the device (a camera cannot run headless). */
'use strict';
const L = require('./_lib');
module.exports = {
  kind: 'shots',
  timeout: 60000,
  async run(p, base, t) {
    await p.goto(base + '/pdf-studio/?panel=scan&job=camera', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
    await p.waitForSelector('.psn-work:not([hidden])', { timeout: 40000 });
    await t.pause(1200);
    await t.shot('camera-start', { ring: '[data-psn="camera"]', ringPad: 4 });
    const photo = L.FX(t, 'ocr-bench/en-photo.jpg');
    await p.setInputFiles('[data-psn-input="pick"]', photo);
    await p.waitForSelector('.psn-work[data-view="corners"]', { timeout: 30000 });
    await t.pause(1500);
    await t.shot('camera-corners', {});
    await p.click('[data-psn="next"]');
    await p.waitForSelector('.psn-work[data-view="clean"]', { timeout: 30000 });
    await t.pause(1500);
    await t.shot('camera-clean', {});
    await p.click('.psn-mode[data-mode="bw"]');
    await t.pause(1200);
    await t.shot('camera-clean-bw', { ring: '.psn-mode[data-mode="bw"]', ringPad: 4 });
    await p.click('[data-psn="add"]');
    await p.waitForSelector('.psn-work[data-view="tray"]');
    await t.pause(1000);
    await t.shot('camera-tray', { ring: ['[data-psn="make"]', '[data-psn="download"]'], ringPad: 5 });
    await p.click('[data-psn="make"]');
    await p.waitForFunction(() => document.querySelector('.psn-work').hidden, null, { timeout: 40000 });
    await t.pause(2200);
    await t.shot('camera-made', {});
  }
};

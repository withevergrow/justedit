/* Enhance a photo: the card, the editor with what it found, and a real Quick run (before and after). Best needs WebGPU, so it is not shown. */
'use strict';
const fs = require('fs');
const L = require('./_lib');
const ROOT = require('path').resolve(__dirname, '../../../..');
module.exports = {
  kind: 'shots',
  timeout: 120000,
  async run(p, base, t) {
    /* Quick uses the same small model as Upscale; serve its pinned Hugging Face address from the copy in this repo. */
    await p.context().route('**/realesr-general-x4v3.onnx', (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(ROOT + '/assets/models/upscale/realesr-general-x4v3.onnx') }));
    await t.studio('/studio/');
    /* A photo that needs help: made soft, dark and grainy in the page (fixed noise), then added the normal way. */
    await p.evaluate(async () => {
      const img = new Image(); img.src = '/assets/photos/collage/people-07.jpg'; await img.decode();
      const W = 900, H = Math.round(900 * img.naturalHeight / img.naturalWidth);
      const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const small = mk(Math.round(W / 4), Math.round(H / 4)); small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
      const c = mk(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(small, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H); let seed = 12345;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - 0.5) * 20; for (let k = 0; k < 3; k++) d.data[i + k] = Math.max(0, Math.min(255, d.data[i + k] * 0.6 + n)); }
      x.putImageData(d, 0, 0);
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.65));
      await window.LEStudio.newFromPhoto(new File([b], 'family-park.jpg', { type: 'image/jpeg' }));
    });
    await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
    await t.pause(600);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await L.selectPhoto(p);
    await p.evaluate(() => window.LEStudio.cmd('editPhoto'));
    await t.pause(1200);
    await t.shot('enhance-card', { ring: p.locator('.ph-card[data-tool=enhance]') });
    await p.locator('.ph-card[data-tool=enhance] .ph-card-h').click();
    await p.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 20000 });
    await t.pause(1500);
    await p.mouse.move(1270, 790);
    await t.shot('enhance-editor', { ring: p.locator('[data-k=found]') });
    await p.evaluate(() => window.LEStudioEnhance.set({ tier: 'quick' }));
    await p.locator('[data-act=enhance]').click();
    await p.waitForFunction(() => { const s = window.LEStudioEnhance.state(); return !s.busy && s.done; }, null, { timeout: 240000 });
    await t.pause(800);
    await p.mouse.move(1270, 790);
    await t.shot('enhance-result', { ring: p.locator('.bench-acts [data-id=use]') });
  }
};

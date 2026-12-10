/* Remove objects: where the card is, the editor with paint on the photo, and a real Quick result (before and after). */
'use strict';
const fs = require('fs');
const L = require('./_lib');
/* The Quick model is not in git: its pinned Hugging Face address is served from a local copy when there is one (node scripts/fetch-models.js inpaint). */
const MODEL = process.env.HELP_MIGAN_FILE || require('path').join(__dirname, '../../../../assets/models/inpaint/migan-512.onnx');
module.exports = {
  kind: 'shots',
  timeout: 120000,
  async run(p, base, t) {
    if (fs.existsSync(MODEL)) {
      await p.context().route('**/migan_pipeline_v2.onnx', (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
    }
    await L.start(p, t, '/assets/photos/collage/garden-05.jpg');
    await L.selectPhoto(p);
    await p.evaluate(() => window.LEStudio.cmd('editPhoto'));
    await t.pause(1200);
    await t.shot('remove-objects-card', { ring: p.locator('.ph-card[data-tool=erase]') });
    await p.locator('.ph-card[data-tool=erase] .ph-card-h').click();
    await p.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 20000 });
    await t.pause(1200);
    await t.shot('remove-objects-editor');
    /* Paint over the footbridge on the left with the Brush. */
    const view = await p.evaluate(() => window.LEBench.current().view());
    const box = await p.locator('.bench-stage').boundingBox();
    const size = await p.evaluate(() => window.LEStudioEraser.state().size);
    const pt = (x, y) => [box.x + view.x + x * size[0] * view.s, box.y + view.y + y * size[1] * view.s];
    const rows = [0.42, 0.47, 0.52, 0.57, 0.62, 0.66];
    const a = pt(0.01, 0.42);
    await p.mouse.move(a[0], a[1]);
    await p.mouse.down();
    for (const y of rows) {
      for (const x of [0.01, 0.05, 0.1, 0.15]) { const q = pt(x, y); await p.mouse.move(q[0], q[1], { steps: 2 }); }
      const q = pt(0.01, y); await p.mouse.move(q[0], q[1], { steps: 3 });
    }
    await p.mouse.up();
    await t.pause(500);
    await t.shot('remove-objects-painted', { ring: p.locator('[data-act=remove]') });
    await p.locator('[data-act=remove]').click();
    await p.waitForFunction(() => { const s = window.LEStudioEraser.state(); return !s.busy && s.removed > 0; }, null, { timeout: 180000 });
    await t.pause(600);
    await p.locator('[data-act=compare]').click();
    await t.pause(500);
    /* Slide the divider over the spot where the footbridge was, so Before and After meet there. */
    await p.mouse.move(470, 398); await p.mouse.down(); await p.mouse.move(70, 398, { steps: 10 }); await p.mouse.up();
    await p.mouse.move(1270, 790);
    await t.shot('remove-objects-result', { ring: p.locator('.bench-acts [data-id=use]') });
  }
};

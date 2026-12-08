/* A product cut-out gets a soft shadow on a colour backdrop: Effects > Shadow presets None, Soft, Lift, then the blur slider. */
'use strict';
const { tap, slide, studio, panel } = require('./_util');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 395, y: 0 },
  about: 'Screen recording: a product cut-out of a mug gets a soft shadow on a warm colour backdrop, and the shadow is softened.',
  async run(p, base, mark) {
    await studio(p, base);
    await p.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Product post'));
    await p.waitForTimeout(600);
    await p.evaluate(async () => {
      const c = window.LEStudio;
      c.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#F6E7D6', '#EBD3C0'], angle: 160 });
      const b = await (await fetch('/scripts/gen-media/src/mug-noshadow.webp')).blob();
      await c.addFiles([new File([b], 'speckled-mug.webp', { type: 'image/webp' })]);
      await new Promise((r) => setTimeout(r, 1200));
      const img = c.scene.layers().filter((l) => l.type === 'image').pop();
      c.scene.update(img.id, { x: 190, y: 260, w: 700, h: Math.round(680 * img.h / img.w), shadow: null });
      c.scene.select([img.id]);
    });
    await panel(p, 'effects');
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.mouse.move(1100, 700);
    await p.waitForTimeout(1500);
    mark('start');
    const tile = (n) => p.locator('#sx-panel-body').getByText(n, { exact: true }).first();
    await tap(p, tile('Soft'), 22); await p.waitForTimeout(1100);
    await tap(p, tile('Lift'), 14); await p.waitForTimeout(1200);
    const blur = p.locator('#sx-panel-body input[type=range]').first();
    await slide(p, blur, 70, 30); await p.waitForTimeout(900);
    await p.mouse.move(1150, 720, { steps: 14 });
    await p.waitForTimeout(1400);
    mark('end');
  }
};

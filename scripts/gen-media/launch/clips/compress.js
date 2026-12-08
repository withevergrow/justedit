/* Image compressor tool page: two photos are added, Balanced is picked, the compare slider shows before and after, the saved stat reads out. */
'use strict';
const { to, tap, glide } = require('../lib');
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, fade: 0.25, ladder: [[10, 160], [8, 128], [8, 96], [6, 96]],
  init: () => { try { localStorage.setItem('le-skin', 'aqua'); localStorage.setItem('le-theme', 'light'); } catch (e) { /* blocked */ } },
  async run(p, base, mark) {
    await p.goto(base + '/image-compressor/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.evaluate(() => { const t = document.querySelector('main .tl-tool') || document.querySelector('main'); scrollTo({ top: t.getBoundingClientRect().top + scrollY - 84 }); });
    await p.mouse.move(900, 500); await p.waitForTimeout(900);
    mark('start');
    const btn = p.locator('main button:has-text("Choose photos")').first();
    await to(p, btn, 18); await p.waitForTimeout(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(['assets/photos/collage/people-07.jpg', 'assets/photos/collage/travel-07.jpg']);
    await p.waitForTimeout(1200);
    const ty = await p.evaluate(() => document.querySelector('main .tl-compare').getBoundingClientRect().top + scrollY - 330);
    await glide(p, ty, 700); await p.waitForTimeout(500);
    await tap(p, p.locator('main button.tl-chip:has-text("Smallest")'), 18); await p.waitForTimeout(600);
    await tap(p, p.locator('main button.tl-chip:has-text("Balanced")'), 12); await p.waitForTimeout(700);
    const b = await p.locator('main .tl-compare').first().boundingBox(); const y = b.y + b.height / 2;
    await p.mouse.move(b.x + b.width / 2, y, { steps: 14 }); await p.mouse.down();
    await p.mouse.move(b.x + b.width * 0.15, y, { steps: 16 }); await p.mouse.move(b.x + b.width * 0.8, y, { steps: 20 });
    await p.mouse.up(); await p.waitForTimeout(500);
    await p.mouse.move(1000, 400, { steps: 12 }); await p.waitForTimeout(1100);
    mark('end');
  }
};

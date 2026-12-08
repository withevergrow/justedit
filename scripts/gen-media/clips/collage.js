/* Collage: three photos are dropped into an empty three-cell collage, two cells are swapped by dragging, the corners are rounded. */
'use strict';
const { to, slide, studio } = require('./_util');

const PHOTOS = ['people-07', 'travel-07', 'garden-05'];

/* A thumbnail that follows the pointer while a photo is being dragged in (recording only, like the pointer). */
async function ghost(p, src) {
  await p.evaluate((s) => {
    let g = document.getElementById('__rec-ghost');
    if (!g) {
      g = document.createElement('div'); g.id = '__rec-ghost';
      g.style.cssText = 'position:fixed;left:0;top:0;width:92px;height:92px;border-radius:10px;background:#ddd center/cover;box-shadow:0 10px 26px rgba(0,0,0,.28);border:3px solid #fff;z-index:2147483646;pointer-events:none;opacity:.94;margin:-46px 0 0 -46px;transform:translate(-200px,-200px) rotate(-4deg)';
      document.documentElement.appendChild(g);
      addEventListener('mousemove', (e) => { g.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) rotate(-4deg)'; }, true);
    }
    g.style.backgroundImage = s ? 'url("' + s + '")' : 'none';
    g.style.display = s ? 'block' : 'none';
  }, src);
}
/* Drops a photo file on the canvas at a point, the way a file dragged from the desktop arrives. */
function drop(p, name, at) {
  return p.evaluate(async ([src, x, y]) => {
    const blob = await (await fetch('/assets/photos/collage/' + src + '.jpg')).blob();
    const dt = new DataTransfer(); dt.items.add(new File([blob], src + '.jpg', { type: 'image/jpeg' }));
    const t = document.elementFromPoint(x, y);
    for (const k of ['dragenter', 'dragover', 'drop']) t.dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
  }, [name, at.x, at.y]);
}
const cells = (p) => p.evaluate(() => {
  const c = window.LEStudio, m = window.LEStudioCollage.meta(c);
  return m.order.map((sid) => { const l = c.scene.layers().find((x) => x.slot && x.slot.id === sid); const r = c.scene.screenRect(l.id); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
});

const firstSrc = (p) => p.evaluate(() => { const c = window.LEStudio, m = window.LEStudioCollage.meta(c); return c.scene.layers().find((x) => x.slot && x.slot.id === m.order[0]).src; });

module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 405, y: 0 },
  about: 'Screen recording: three photos are dropped into an empty three-cell collage, two cells are swapped by dragging one onto the other, and the corners are rounded.',
  async run(p, base, mark) {
    await studio(p, base);
    await p.evaluate(() => LE.modules.needAll(['collage']));
    await p.evaluate(() => { window.LEStudioCollage.createGrid(window.LEStudio, ['', '', ''], { radius: 0 }); });
    await p.waitForTimeout(800);
    await p.evaluate(() => window.LEStudio.openPanel('apps', { app: 'collage' }));
    await p.waitForTimeout(1500);
    await p.evaluate(() => window.LEStudio.cmd('fit'));
    /* Warm the photo cache so each drop paints at once. */
    await p.evaluate((list) => Promise.all(list.map((s) => fetch('/assets/photos/collage/' + s + '.jpg').then((r) => r.blob()))), PHOTOS);
    await p.mouse.move(250, 520);
    await p.waitForTimeout(1500);
    /* "Image replaced" toasts from the file drops are noise here (the cells were empty). */
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    const at = await cells(p);
    mark('start');
    await p.waitForTimeout(500);
    for (let i = 0; i < 3; i++) {
      await p.mouse.move(250, 520, { steps: i ? 10 : 1 });
      await ghost(p, '/assets/photos/collage/' + PHOTOS[i] + '.jpg');
      await to(p, at[i], 16);
      await ghost(p, null);
      await drop(p, PHOTOS[i], at[i]);
      await p.waitForTimeout(300);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      await p.waitForTimeout(150);
    }
    await p.waitForTimeout(350);
    /* Swap: drag the family photo onto the wide bottom cell. */
    const before = await firstSrc(p);
    const A = { x: at[0].x - 50, y: at[0].y - 70 }, B = { x: at[2].x + 40, y: at[2].y - 40 };   /* off centre: the hover chip sits in the middle */
    await to(p, A, 14);
    await p.waitForTimeout(200);
    await p.mouse.down();
    await p.mouse.move(B.x, B.y, { steps: 26 });
    await p.waitForTimeout(250);
    await p.mouse.up();
    await p.waitForTimeout(400);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    if ((await firstSrc(p)) === before) throw new Error('collage: swap failed');
    await p.waitForTimeout(400);
    /* Round the corners with the panel's slider. */
    await p.evaluate(() => window.LEStudio.openPanel('apps', { app: 'collage' }));
    await p.waitForTimeout(800);
    await p.mouse.move(250, 560, { steps: 10 });
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(40); }
    await p.waitForTimeout(250);
    const radius = p.locator('#sx-panel-body input[aria-label="Corner radius"]:visible').first();
    await radius.scrollIntoViewIfNeeded({ timeout: 4000 });
    await slide(p, radius, 60, 26);
    await p.evaluate(() => window.LEStudio.scene.select([]));
    await p.mouse.move(1180, 740, { steps: 12 });
    await p.waitForTimeout(1100);
    mark('end');
  }
};

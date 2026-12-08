'use strict';
const { glide, caption } = require('../lib');
module.exports = {
  vw: 1920, vh: 1080, w: 1920, h: 1080, fmt: 'jpeg', speed: 1.3, pets: true,
  async run(p, base, mark) {
    await p.goto(base + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.mouse.move(1300, 560);
    const top = (sel, off) => p.evaluate(([s, o]) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY - o : 0; }, [sel, off]);
    const t1 = await top('.lh-tpl', 90), t2 = await top('.hp-hubs-lead', 200);
    mark('start'); await caption(p, 'A Design Studio that runs on your device');
    await p.waitForTimeout(1900);
    await glide(p, t1, 900); await p.waitForTimeout(1200);
    await glide(p, t2, 900); await p.waitForTimeout(1300);
    mark('end');
  }
};

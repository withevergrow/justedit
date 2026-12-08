/* PDF Studio: two PDFs are merged into one, then a signature is drawn and placed. */
'use strict';
const path = require('path');
const { to, tap } = require('../lib');
const FX = path.resolve(__dirname, '..', '..', '..', '..', 'tests', 'fixtures', 'pdf-office');
const SIGNATURE = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';
module.exports = {
  vw: 1280, vh: 800, w: 960, h: 600, fade: 0.25, ladder: [[20, 256], [15, 256], [12, 192]],
  async run(p, base, mark) {
    await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
    await p.mouse.move(640, 700);
    await p.waitForTimeout(900);
    mark('start');
    /* Merge: the tile opens the file chooser, two files come back as one document. */
    const merge = p.locator('button:visible,a:visible,[role=button]:visible').filter({ hasText: /^\s*Merge/ }).first();
    await to(p, merge, 16); await p.waitForTimeout(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), merge.click()]);
    await fc.setFiles([path.join(FX, 'contract-v1.pdf'), path.join(FX, 'bundle-invoice.pdf')]);
    await p.waitForFunction(() => PS.S.pages.length > 1, null, { timeout: 30000 });
    await p.waitForTimeout(1300);
    /* Sign: draw on the pad, place it on the page. */
    const rail = p.locator('#ps-rail [data-panel="sign"]');
    await tap(p, rail, 14);
    await p.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
    await p.waitForTimeout(500);
    const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
    const pts = await p.evaluate(([d, bx, by, bw, bh]) => {
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d); svg.appendChild(path); document.body.appendChild(svg);
      const L = path.getTotalLength(), out = [], sx = bw * 0.78 / 160, x0 = bx + bw * 0.1, y0 = by + bh * 0.5 - 24 * sx;
      for (let i = 0; i <= 60; i++) { const q = path.getPointAtLength(L * i / 60); out.push([x0 + q.x * sx, y0 + q.y * sx]); }
      svg.remove(); return out;
    }, [SIGNATURE, box.x, box.y, box.width, box.height]);
    await p.mouse.move(pts[0][0], pts[0][1], { steps: 8 });
    await p.mouse.down();
    for (const q of pts) { await p.mouse.move(q[0], q[1]); await p.waitForTimeout(10); }
    await p.mouse.up();
    await p.waitForTimeout(300);
    const place = p.locator('.ps-place');
    await tap(p, place, 12);
    await p.waitForTimeout(400);
    const pg = await p.locator('.pv-page').first().boundingBox();
    const tx = pg.x + pg.width * 0.62, ty = Math.min(pg.y + pg.height * 0.8, 600);
    await p.mouse.move(tx, ty, { steps: 14 });
    await p.waitForTimeout(250);
    await p.mouse.click(tx, ty);
    await p.waitForFunction(() => document.body.classList.contains('ps-signed'));
    await p.waitForTimeout(800);
    await p.mouse.move(tx + 140, ty - 80, { steps: 8 });
    await p.waitForTimeout(500);
    mark('end');
  }
};

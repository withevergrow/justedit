#!/usr/bin/env node
/* Real-app screenshots (1440 x 900 at 2x) for the social previews and gallery images -> .benchtmp/launch/shots/<name>.png
     node scripts/gen-media/launch/shots.js [name ...]       names: home studio cutout pdf privacy themes */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const U = require('../clips/_util');
const OUT = path.join(L.ROOT, '.benchtmp', 'launch', 'shots'); fs.mkdirSync(OUT, { recursive: true });
const FX = path.join(L.ROOT, 'tests', 'fixtures', 'pdf-office');
const PHOTO = path.join(L.ROOT, 'assets', 'photos', 'collage', 'people-08.jpg');
const SIGNATURE = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';

const S = {
  async home(p) { await p.goto(L.BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); },
  async studio(p) {
    await p.goto(L.BASE + '/studio/?tool=templates&q=aurelia', { waitUntil: 'networkidle' });
    await p.locator('#sx-panel-body .tpg-card[data-tpl="sig-aurelia-or"]').first().click();
    await p.waitForFunction(() => window.LEStudio.scene.layers().length > 4); await p.waitForTimeout(1500);
    await p.evaluate(() => window.LEStudio.cmd('fit')); await p.waitForTimeout(400);
    await p.mouse.dblclick(850, 185); await p.waitForTimeout(600); await p.keyboard.type('SOLENE'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.mouse.click(850, 430); await p.waitForTimeout(700);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('button:visible:has-text("Choose a photo")').first().click()]);
    await fc.setFiles(PHOTO);
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.id === 'photo'); return l && l.src; }); await p.waitForTimeout(1400);
    await p.evaluate(() => window.LEStudio.scene.select([])); await p.waitForTimeout(300);
    await U.panel(p, 'templates'); await p.mouse.move(1270, 790); await p.waitForTimeout(600);
  },
  async cutout(p) {
    await U.studio(p, L.BASE); await U.fromPhoto(p, '/assets/photos/collage/people-07.jpg');
    await p.evaluate(() => LE.modules.needAll(['cutout']));
    await p.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image'); c.scene.select([l.id]); });
    await U.panel(p, 'cutout'); await p.evaluate(() => window.LEStudio.cmd('fit'));
    await p.locator('#sx-panel-body .sxc-go:visible').first().click();
    await p.waitForFunction(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.cutout && l.cutout.enabled; }, null, { timeout: 90000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => window.LEStudio.scene.setBackground && window.LEStudio.scene.setBackground({ type: 'solid', color: '#FEB38C' }));
    await p.mouse.move(1270, 790); await p.waitForTimeout(1200);
  },
  async pdf(p) {
    await p.goto(L.BASE + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
    await p.evaluate(async () => { await LE.pdf.ready(); });
    const merge = p.locator('button:visible,a:visible,[role=button]:visible').filter({ hasText: /^\s*Merge/ }).first();
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), merge.click()]);
    await fc.setFiles([path.join(FX, 'contract-v1.pdf'), path.join(FX, 'bundle-invoice.pdf')]);
    await p.waitForFunction(() => PS.S.pages.length > 1); await p.waitForTimeout(1200);
    await p.locator('#ps-rail [data-panel="sign"]').click(); await p.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas'); await p.waitForTimeout(500);
    const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
    const pts = await p.evaluate(([d, bx, by, bw, bh]) => { const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); svg.appendChild(path); document.body.appendChild(svg); const Ln = path.getTotalLength(), out = [], sx = bw * 0.78 / 160, x0 = bx + bw * 0.1, y0 = by + bh * 0.5 - 24 * sx; for (let i = 0; i <= 60; i++) { const q = path.getPointAtLength(Ln * i / 60); out.push([x0 + q.x * sx, y0 + q.y * sx]); } svg.remove(); return out; }, [SIGNATURE, box.x, box.y, box.width, box.height]);
    await p.mouse.move(pts[0][0], pts[0][1]); await p.mouse.down(); for (const q of pts) await p.mouse.move(q[0], q[1]); await p.mouse.up();
    await p.locator('.ps-place').click(); await p.waitForTimeout(400);
    const pg = await p.locator('.pv-page').first().boundingBox();
    await p.mouse.click(pg.x + pg.width * 0.62, Math.min(pg.y + pg.height * 0.8, 600));
    await p.waitForFunction(() => document.body.classList.contains('ps-signed')); await p.waitForTimeout(900);
    await p.mouse.move(1430, 890); await p.waitForTimeout(500);
  },
  async pdfhome(p) { await p.goto(L.BASE + '/pdf-studio/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); },
  async privacy(p) {
    await p.goto(L.BASE + '/privacy-proof/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    /* The shot is taken on the dev server; the page's own host text is shown as the production site. */
    await p.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.indexOf('localhost:8790') > -1) n.nodeValue = n.nodeValue.replace('localhost:8790', 'justedit.io'); });
    await p.evaluate(() => scrollTo(0, 650)); await p.waitForTimeout(1500);
  },
};

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S);
  const b = await L.chromium.launch();
  for (const n of names) {
    if (!S[n]) { console.log('skip', n); continue; }
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.addInitScript(L.SEED); await ctx.addInitScript(L.HIDE);
    const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(n, 'pageerror', e.message.slice(0, 120)));
    await S[n](p);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
    console.log('shot', n); await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });

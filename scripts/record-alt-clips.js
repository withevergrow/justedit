#!/usr/bin/env node
/* Screen recordings for the three comparison pages (/canva-alternative/, /photoshop-alternative/, /ilovepdf-alternative/),
   made by driving the real app with Playwright, the same way as scripts/record-home-clips.js and
   scripts/gen-media/record-page-clips.js. Nothing in them is stock footage, and nothing needs a credit.

     node scripts/record-alt-clips.js                 all three: design, photo, pdf
     node scripts/record-alt-clips.js photo           one clip
     node scripts/record-alt-clips.js --phone photo   remake only the phone cut from the desktop file

   The clips:
     design  a template opens from the gallery, its headline is retyped, a photo of two people is added and its background
             is removed, then the design is downloaded as a PNG               (canva-alternative)
     photo   a portrait is cut out with soft edges for hair, a gradient goes behind it, and the colour is graded
                                                                               (photoshop-alternative)
     pdf     two more PDFs are added to an open letter, the terms are dragged in after it, the letter is signed, and the merged
             file is compressed and saved                                      (ilovepdf-alternative)

   Cut-outs use the high-quality path: the "Best for people" model (BEN2, WebGPU, half precision) with soft edges for hair,
   the same model and matte the agent guide asks for (`image.cutout { model: "ben2", matte: true }`). It is warmed up once
   before the recording so the recorded tap shows the real result without the model download. The model is not in the
   repository (docs/DOWNLOADS.md); this script serves it from assets/models/pro/ of this checkout or, in a git worktree,
   of the main checkout, or from LE_MODEL_ROOT (a folder that holds assets/models/pro/). Requests to Hugging Face are
   blocked during recording, so nothing large is downloaded. Without the model the clip fails loudly; record it on a
   machine that has `node scripts/fetch-models.js` output.

   Needs ffmpeg and ffprobe (VP9, H.264, WebP) on the PATH, installed Chrome or Edge for the two cut-out clips, and a graphics
   adapter WebGPU can use. Writes:
     assets/media/pages/clip-alt-<name>.webm/.mp4        960 x 600, muted (no audio track), 24 fps, fades, under 1.5 MB
     assets/media/pages/clip-alt-<name>-m.webm/.mp4      480 x 600 phone cut
     assets/photos/pages/clips/clip-alt-<name>(-m).webp  poster: the finished result, just before the fade out
     node scripts/record-alt-clips.js --posters           remake only the posters from the clips on disk
   None of these are precached (assets/media/ and assets/photos/ are ON_DEMAND in scripts/build.js). */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const MEDIA = path.join(ROOT, 'assets', 'media', 'pages');
const POSTERS = path.join(ROOT, 'assets', 'photos', 'pages', 'clips');
const LIMIT = 1100 * 1024;
const GPU_ARGS = ['--enable-unsafe-webgpu'];

/* ---------- A static server for the repo, with the large models served from wherever they are ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf', '.webm': 'video/webm', '.mp4': 'video/mp4', '.gz': 'application/gzip' };
function modelRoots() {
  const out = [ROOT];
  if (process.env.LE_MODEL_ROOT) out.push(path.resolve(process.env.LE_MODEL_ROOT));
  const g = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT });
  if (g.status === 0) { const main = path.resolve(ROOT, g.stdout.toString().trim(), '..'); if (main !== ROOT) out.push(main); }
  return out;
}
function serve() {
  const roots = modelRoots();
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      if (p.endsWith('/')) p += 'index.html';
      /* Only assets/models/ may come from another checkout; everything else is this one. */
      const list = /^\/assets\/models\//.test(p) ? roots : [ROOT];
      const file = list.map((r) => path.join(r, p)).find((f) => list.some((r) => f.startsWith(r)) && fs.existsSync(f) && fs.statSync(f).isFile());
      if (!file) { res.writeHead(404); res.end('Not found'); return; }
      const st = fs.statSync(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: 'http://127.0.0.1:' + server.address().port }));
  });
}

/* ---------- Recording helpers (as in scripts/gen-media/clips/_util.js) ---------- */
const CURSOR = `(function () {
  function make() {
    if (document.getElementById('__rec-cur')) return;
    var c = document.createElement('div'); c.id = '__rec-cur';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l14 7.5-6.2 1.6L9.6 18z" fill="#141414" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:scale .12s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3));margin:-3px 0 0 -4px';
    document.documentElement.appendChild(c);
    function mv(e) { c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }
    addEventListener('mousemove', mv, true); addEventListener('pointermove', mv, true);   /* pointermove too: a captured pointer (a dragged divider) sends no mousemove */
    addEventListener('mousedown', function () { c.style.scale = '0.82'; }, true);
    addEventListener('mouseup', function () { c.style.scale = '1'; }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', make); else make();
})();`;
/* Pets, their tips and first-use help cards are not part of the story: hidden in recordings. */
const HIDE = `(function () {
  function add() { var s = document.createElement('style'); s.textContent = '.pt-dock,.pt-bubble,.pt-show,.le-coach,.le-tour{display:none!important}'; document.head.appendChild(s); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;
async function to(p, target, steps) {
  let x, y;
  if (target && typeof target.boundingBox === 'function') { const b = await target.boundingBox(); if (!b) throw new Error('not on screen: ' + target); x = b.x + b.width / 2; y = b.y + b.height / 2; }
  else { x = target.x; y = target.y; }
  await p.mouse.move(x, y, { steps: steps || 16 });
  return { x, y };
}
async function tap(p, target, steps) { const at = await to(p, target, steps); await p.waitForTimeout(140); await p.mouse.click(at.x, at.y); return at; }
async function slide(p, input, value, steps) {
  const b = await input.boundingBox();
  const [min, max, cur] = await input.evaluate((e) => [Number(e.min || 0), Number(e.max || 100), Number(e.value)]);
  const xAt = (v) => b.x + 8 + (b.width - 16) * (v - min) / (max - min);
  const y = b.y + b.height / 2;
  await p.mouse.move(xAt(cur), y, { steps: 12 });
  await p.mouse.down();
  await p.mouse.move(xAt(value), y, { steps: steps || 20 });
  await p.mouse.up();
}
async function panel(p, id, opts) {
  await p.evaluate(([i, o]) => window.LEStudio.openPanel(i, o || {}), [id, opts || null]);
  await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(500);
}
async function photoFile(p, src) {
  return p.evaluateHandle(async (s) => { const b = await (await fetch(s)).blob(); return new File([b], s.split('/').pop(), { type: b.type || 'image/jpeg' }); }, src);
}
/* The high-quality cut-out, warmed up: loads the large-model module and runs BEN2 once on the selected photo, then undoes it. */
async function warmCutout(p, layerId) {
  await p.evaluate(() => LE.modules.needAll(['cutout']));
  await p.evaluate(() => LE.lazy('../assets/js/le-bgremove-pro.js').catch(() => LE.lazy('/assets/js/le-bgremove-pro.js')));
  const r = await p.evaluate(async (id) => {
    const c = window.LEStudio; c.scene.select([id]);
    const t0 = performance.now();
    const out = await window.LEStudioCutout.run(null, { model: 'ben2', matte: true, confirmed: true, quiet: true });
    if (!out) return { ok: false, err: (window.LEStudioCutout.state && window.LEStudioCutout.state().error) || 'no result' };
    c.scene.undo();
    return { ok: true, ms: Math.round(performance.now() - t0) };
  }, layerId);
  if (!r.ok) throw new Error('BEN2 warm-up cut-out failed: ' + JSON.stringify(r.err) + '. Is assets/models/pro/ben2-1024-fp16.onnx available and WebGPU on?');
  console.log('  BEN2 warm-up', r.ms + ' ms');
}
/* The same warm-up without a design open (the template gallery is on screen): BEN2 runs once on the photo through the shared
   engine the studio's Remove background uses, so the model is loaded when the recorded tap comes. */
async function warmEngine(p, src) {
  await p.evaluate(() => LE.modules.needAll(['cutout']));
  const r = await p.evaluate(async (s) => {
    await LE.lazy('../assets/js/le-bgremove.js'); await LE.lazy('../assets/js/le-bgremove-pro.js');
    const img = new Image(); img.src = s; await img.decode();
    const t0 = performance.now();
    try { await LE.bgRemove.cutout(img, { model: 'ben2', matte: true }); } catch (e) { return { ok: false, err: e.message }; }
    return { ok: true, ms: Math.round(performance.now() - t0) };
  }, src);
  if (!r.ok) throw new Error('BEN2 warm-up failed: ' + r.err);
  console.log('  BEN2 warm-up', r.ms + ' ms');
}
const imageLayer = (p, pick) => p.evaluate((k) => { const ls = window.LEStudio.scene.layers().filter((x) => x.type === 'image'); return (k === 'last' ? ls[ls.length - 1] : ls[0]).id; }, pick || 'first');
const cutDone = (p, id) => p.waitForFunction((i) => { const l = window.LEStudio.L(i); return l && l.cutout && l.cutout.enabled; }, id, { timeout: 90000 });

/* ---------- Sample PDFs for the PDF clip (invented sample data) ---------- */
async function makeDocs() {
  const P = window.PDFLib;
  const ink = P.rgb(0.1, 0.11, 0.16), soft = P.rgb(0.42, 0.44, 0.5), line = P.rgb(0.86, 0.87, 0.9);
  async function doc(title, colour, kind) {
    const d = await P.PDFDocument.create();
    d.setTitle(title);
    const f = await d.embedFont(P.StandardFonts.Helvetica), fb = await d.embedFont(P.StandardFonts.HelveticaBold);
    const pages = 1;
    for (let n = 0; n < pages; n++) {
      const pg = d.addPage([595.28, 841.89]);
      pg.drawRectangle({ x: 0, y: 781.89, width: 595.28, height: 60, color: colour });
      pg.drawText('Northwind Studio', { x: 56, y: 806, size: 18, font: fb, color: P.rgb(1, 1, 1) });
      pg.drawText(title + (pages > 1 ? ' (' + (n + 1) + ' of ' + pages + ')' : ''), { x: 56, y: 720, size: 24, font: fb, color: ink });
      pg.drawText('Issued 18 November 2026', { x: 56, y: 698, size: 11, font: f, color: soft });
      let y = 650;
      if (kind === 'invoice') {
        [['Design sprint, 3 days', '2,400.00'], ['Brand workshop', '900.00'], ['Print files', '300.00'], ['Total due', '3,600.00']].forEach(([a, b], i) => {
          pg.drawText(a, { x: 56, y, size: 12, font: i === 3 ? fb : f, color: ink }); pg.drawText(b, { x: 460, y, size: 12, font: i === 3 ? fb : f, color: ink });
          pg.drawLine({ start: { x: 56, y: y - 10 }, end: { x: 539, y: y - 10 }, thickness: 0.5, color: line }); y -= 34;
        });
      } else {
        const rows = kind === 'letter' ? 5 : 14;
        for (let i = 0; i < rows; i++) { pg.drawRectangle({ x: 56, y, width: i % 5 === 4 ? 260 : 483, height: 7, color: line }); y -= 22; if (i % 5 === 4) y -= 14; }
        /* The signing line sits high enough to be on screen at the studio's zoom, so the signature lands on it. */
        if (kind === 'letter') { pg.drawText('Signed for the client', { x: 56, y: 542, size: 11, font: f, color: soft }); pg.drawLine({ start: { x: 56, y: 500 }, end: { x: 300, y: 500 }, thickness: 0.8, color: soft }); }
      }
    }
    return Array.from(await d.save());
  }
  return [
    ['Engagement letter.pdf', await doc('Engagement letter', P.rgb(0.16, 0.33, 0.62), 'letter')],
    ['Invoice NW-1042.pdf', await doc('Invoice NW-1042', P.rgb(0.69, 0.07, 0.31), 'invoice')],
    ['Terms of business.pdf', await doc('Terms of business', P.rgb(0.2, 0.45, 0.35), 'terms')],
  ];
}
const SIGNATURE = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';

/* ---------- The clips ---------- */
const CLIPS = {
  design: {
    vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 400, y: 0 }, gpu: true,
    about: 'Screen recording: a template opens from the gallery in the Design Studio, its headline is retyped, a photo of two friends is added and its background removed, and the design is downloaded.',
    async run(p, base, mark) {
      await p.goto(base + '/studio/?tool=templates&q=retro+weekend', { waitUntil: 'networkidle' });
      const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
      await card.waitFor({ timeout: 30000 });
      await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await warmEngine(p, '/assets/photos/collage/people-08.jpg');
      await p.waitForTimeout(1600);
      mark('start');
      await tap(p, card, 18);
      await p.waitForFunction(() => window.LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
      await p.waitForTimeout(1100);
      const head = await p.evaluate(() => LEStudio.scene.layers().filter((l) => l.type === 'text').sort((a, b) => (b.size || 0) - (a.size || 0))[0].id);
      const r = await p.evaluate((i) => LEStudio.scene.screenRect(i), head);
      const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      await p.mouse.move(c.x, c.y, { steps: 14 });
      await p.mouse.dblclick(c.x, c.y);
      await p.waitForTimeout(350);
      await p.keyboard.press('Control+A');
      await p.keyboard.type('Friends', { delay: 85 });
      await p.keyboard.press('Shift+Enter');
      await p.keyboard.type('Club', { delay: 85 });
      await p.waitForTimeout(300);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(250);
      /* Add the photo the way the Add photo button does, and place it on the rainbow. */
      const file = await photoFile(p, '/assets/photos/collage/people-08.jpg');
      const had = await p.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length);
      await p.evaluate((f) => window.LEStudio.addFiles([f]), file);
      await p.waitForFunction((n) => window.LEStudio.scene.layers().filter((l) => l.type === 'image').length > n, had);
      await p.waitForTimeout(300);
      const photo = await imageLayer(p, 'last');
      await p.evaluate((id) => {
        const c = window.LEStudio, pg = c.doc(), l = c.L(id);
        const W = pg.width, H = pg.height, w = W * 0.62, h = w * l.h / l.w;
        c.patch([id], { x: (W - w) / 2, y: H - h, w, h });
        c.scene.select([id]);
      }, photo);
      await p.waitForTimeout(500);
      await panel(p, 'cutout');
      const rm = p.locator('#sx-panel-body .sxc-go:visible').first();
      await rm.waitFor({ timeout: 20000 });
      await tap(p, rm, 16);
      mark('wait');
      await cutDone(p, photo);
      mark('go');
      await p.waitForTimeout(900);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      const dl = p.locator('#sx-head .sx-download').first();
      await tap(p, dl, 18);
      const go = p.locator('#sx-panel-body .sxe-actions [data-act="download"]').first();
      await go.waitFor({ timeout: 15000 });
      await p.waitForTimeout(500);
      await to(p, go, 14);
      await p.waitForTimeout(120);
      await Promise.all([p.waitForEvent('download', { timeout: 30000 }).catch(() => {}), go.click()]);
      await p.waitForTimeout(1200);
      mark('end');
    },
  },
  photo: {
    vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 397, y: 0 }, gpu: true,
    speed: 3,
    about: 'Screen recording: a portrait is cut out with soft edges for hair, a peach gradient goes behind it as a new background, and warmth and contrast are raised with two sliders.',
    async run(p, base, mark) {
      const photo = await imageLayer(p);
      await p.evaluate((id) => { window.LEStudio.scene.select([id]); window.LEStudio.cmd('fit'); }, photo);
      await panel(p, 'cutout');
      const rm = p.locator('#sx-panel-body .sxc-go:visible').first();
      await rm.waitFor({ timeout: 20000 });
      await p.mouse.move(1150, 720);
      await p.waitForTimeout(1600);
      mark('start');
      await p.waitForTimeout(400);
      await tap(p, rm, 18);
      mark('wait');
      await cutDone(p, photo);
      mark('go');
      await p.waitForTimeout(700);
      const bg = p.locator('.sx-rail-btn:visible:has-text("Background")').first();
      await tap(p, bg, 14);
      await p.waitForTimeout(500);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      const grad = p.locator('#sx-panel-body .pk-tile:visible:has-text("Gradient")').first();
      await tap(p, grad, 12);
      await p.waitForTimeout(600);
      const t = p.locator('#sx-panel-body .sxg-tile:visible:has-text("Peach fuzz")').first();
      await tap(p, t, 14);
      await p.waitForTimeout(800);
      await p.evaluate((id) => window.LEStudio.scene.select([id]), photo);
      await panel(p, 'adjust');
      const row = (label) => p.locator('#sx-panel-body').locator('xpath=.//*[normalize-space(text())="' + label + '"]/ancestor::*[.//input[@type="range"]][1]//input[@type="range"]').first();
      await slide(p, row('Warmth'), 24, 20); await p.waitForTimeout(350);
      await slide(p, row('Contrast'), 16, 18); await p.waitForTimeout(400);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      await p.mouse.move(1150, 700, { steps: 12 });
      await p.waitForTimeout(1300);
      mark('end');
    },
    async before(p, base) {
      await p.goto(base + '/studio/', { waitUntil: 'networkidle' });
      await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      const file = await photoFile(p, '/assets/photos/collage/people-08.jpg');
      await p.evaluate((f) => window.LEStudio.newFromPhoto(f), file);
      await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
      await p.waitForTimeout(500);
      await warmCutout(p, await imageLayer(p));
    },
  },
  pdf: {
    vw: 1280, vh: 800, w: 960, h: 600, phone: { x: 430, y: 0 },
    about: 'Screen recording: an invoice and terms are added to an open letter in the PDF Studio, the terms page is dragged in after the letter, the letter is signed, and the merged file is compressed and saved.',
    async run(p, base, mark) {
      await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
      await p.waitForFunction(() => window.PS && window.LE && LE.pdf);
      await p.evaluate(() => LE.pdf.ready());
      const docs = await p.evaluate('(' + makeDocs.toString() + ')()');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-altpdf-'));
      const paths = docs.map(([n, bytes]) => { const f = path.join(dir, n); fs.writeFileSync(f, Buffer.from(bytes)); return f; });
      await p.evaluate(async ([n, b]) => { await PS.addFiles([new File([new Uint8Array(b)], n, { type: 'application/pdf' })]); }, docs[0]);
      await p.waitForFunction(() => PS.S.pages.length === 1);
      await p.evaluate(() => PS.openPanel('convert'));
      await p.waitForTimeout(900);
      await p.mouse.move(900, 600);
      await p.waitForTimeout(1500);
      mark('start');
      /* Merge: add the other two files at the end. */
      const add = p.locator('.ps-pane:visible').getByText('Add any other file').first();
      await to(p, add, 18);
      await p.waitForTimeout(150);
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), add.click()]);
      await fc.setFiles(paths.slice(1));
      await p.waitForFunction(() => PS.S.pages.length === 3, null, { timeout: 20000 });
      await p.waitForTimeout(500);
      /* Organize: the terms (last page) go straight after the letter. */
      await p.evaluate(() => PS.openOrganizer());
      await p.waitForTimeout(600);
      const cards = p.locator('.ps-org-grid .th');
      const n = await cards.count();
      const from = await cards.nth(n - 1).boundingBox(), dest = await cards.nth(1).boundingBox();
      await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2, { steps: 16 });
      await p.mouse.down();
      await p.mouse.move(dest.x + dest.width * 0.25, dest.y + dest.height / 2, { steps: 26 });
      await p.waitForTimeout(250);
      await p.mouse.up();
      await p.waitForTimeout(700);
      const done = p.getByRole('button', { name: 'Done' }).first();
      await tap(p, done, 14);
      await p.waitForTimeout(600);
      /* Sign the letter. */
      await p.evaluate(() => PS.goTo(0));
      const rail = p.locator('#ps-rail [data-panel="sign"]');
      await tap(p, rail, 18);
      await p.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
      await p.waitForTimeout(500);
      const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
      const pts = await p.evaluate(([d, bx, by, bw, bh]) => {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg'); const pa = document.createElementNS(NS, 'path');
        pa.setAttribute('d', d); svg.appendChild(pa); document.body.appendChild(svg);
        const L = pa.getTotalLength(), out = [], sx = bw * 0.78 / 160, x0 = bx + bw * 0.1, y0 = by + bh * 0.5 - 24 * sx;
        for (let i = 0; i <= 70; i++) { const q = pa.getPointAtLength(L * i / 70); out.push([x0 + q.x * sx, y0 + q.y * sx]); }
        svg.remove(); return out;
      }, [SIGNATURE, box.x, box.y, box.width, box.height]);
      await p.mouse.move(pts[0][0], pts[0][1], { steps: 12 });
      await p.mouse.down();
      for (const q of pts) { await p.mouse.move(q[0], q[1]); await p.waitForTimeout(9); }
      await p.mouse.up();
      await p.waitForTimeout(350);
      await tap(p, p.locator('.ps-place'), 16);
      await p.waitForTimeout(400);
      const pg = await p.locator('.pv-page').first().boundingBox();
      const tx = pg.x + pg.width * 0.24, ty = pg.y + pg.height * (841.89 - 510) / 841.89;
      await p.mouse.move(tx, ty, { steps: 22 });
      await p.waitForTimeout(250);
      await p.mouse.click(tx, ty);
      await p.waitForFunction(() => document.body.classList.contains('ps-signed'));
      await p.waitForTimeout(600);
      /* Compress and save. */
      await tap(p, p.locator('#ps-rail [data-panel="convert"]'), 18);
      await p.waitForTimeout(600);
      const small = p.locator('.ps-pane:visible [data-le-help="pdf.tools.compress"] button:has-text("Smallest")').first();
      await small.evaluate((e) => e.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await p.waitForTimeout(600);
      await tap(p, small, 14);
      await p.waitForTimeout(450);
      const save = p.locator('.ps-save').first();
      await to(p, save, 18);
      await p.waitForTimeout(120);
      await Promise.all([p.waitForEvent('download', { timeout: 60000 }).catch(() => {}), save.click()]);
      await p.waitForTimeout(1100);
      mark('end');
      fs.rmSync(dir, { recursive: true, force: true });
    },
  },
};

/* ---------- Expert mode clips (the Photoshop page's "Expert mode, recorded" section) ----------
   The pro workspace at studio/?mode=expert with a campaign photo (CC0, assets/photos/stock/campaign-*). Each opens the photo,
   switches to Expert, waits for the effect packs, then records real pointer work. No model is needed. */
async function expertSetup(p, base, photo) {
  await p.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const file = await photoFile(p, photo);
  await p.evaluate((f) => window.LEStudio.newFromPhoto(f), file);
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
  await p.evaluate(() => window.LEStudio.mode('expert'));
  await p.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await p.evaluate(() => window.LE.fxBoot.load());
  await p.waitForTimeout(2500);
  await p.evaluate(() => window.LEStudio.scene.select([]));
}
async function xpSlide(p, track, to) {
  const b = await track.boundingBox();
  const v0 = +(await track.getAttribute('aria-valuenow')), mn = +(await track.getAttribute('aria-valuemin')), mx = +(await track.getAttribute('aria-valuemax'));
  const xAt = (v) => b.x + b.width * (v - mn) / (mx - mn);
  await p.mouse.move(xAt(v0), b.y + b.height / 2, { steps: 14 }); await p.mouse.down();
  await p.mouse.move(xAt(to), b.y + b.height / 2, { steps: 24 }); await p.mouse.up();
}
/* Expert's split view (Scopes header): the divider is dragged across the photo, then the view is switched off again. */
async function holdCompare(p) {
  const btn = p.locator('#xp-right [data-xp-cmp="split"]').first();
  await tap(p, btn, 16);
  await p.waitForTimeout(600);
  const d = p.locator('.xp-divider:visible').first();
  const b = await d.boundingBox().catch(() => null);
  const r = await p.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return window.LEStudio.scene.screenRect(l.id); });
  if (b) {
    const y = r.top + r.height * 0.5;
    await p.mouse.move(b.x + b.width / 2, y, { steps: 14 }); await p.mouse.down();
    await p.mouse.move(r.left + r.width * 0.8, y, { steps: 26 });
    await p.mouse.move(r.left + r.width * 0.3, y, { steps: 34 });
    await p.mouse.up();
  }
  await p.waitForTimeout(900);
  await tap(p, btn, 16);
}
const EXPERT_CLIPS = {
  'xp-curves': {
    vw: 1280, vh: 800, w: 960, h: 600, phone: null, gpu: true,
    about: 'Screen recording: in Expert mode an S-curve is drawn on the RGB curve of a picnic photo, the blue channel is pulled down for warmth, and the before and after are compared.',
    async before(p, base) {
      await expertSetup(p, base, '/assets/photos/stock/campaign-drinks/campaign-drinks-05.webp');
      const lay = p.locator('#xp-right button.xp-pane-tog[aria-expanded="true"]', { hasText: 'Layers' }).first();
      if (await lay.count()) await lay.click();
      await p.locator('#xp-right button:has-text("Waveform")').first().click().catch(() => {});
      /* The curve entry exists before the recording (identity, so the photo is unchanged): the first drag then edits it in place. */
      await p.evaluate(() => { const id = window.LEStudio.targetImage().id; window.LE.expert.doc.addFx(id, 'curves', {}, 'pre'); });
      await p.waitForTimeout(800);
      await p.evaluate(() => window.LE.expert.workspace.components().develop.reveal('curves', true));
      await p.waitForTimeout(800);
      await p.evaluate(() => document.querySelector('#xp-right [data-card="curves"] .xp-curve-svg').scrollIntoView({ block: 'end' }));
      /* The first committed edit makes the inspector rebuild its page once; do it here, off the record (a point on the diagonal,
         which leaves the photo unchanged), then bring the curve back into view. */
      const b = await p.locator('#xp-right [data-card="curves"] .xp-curve-svg').boundingBox();
      await p.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.75); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.25 + 1, b.y + b.height * 0.75 - 1, { steps: 3 }); await p.mouse.move(b.x + b.width * 0.25, b.y + b.height * 0.75, { steps: 3 }); await p.mouse.up();
      await p.waitForTimeout(1500);
      await p.evaluate(() => window.LE.expert.workspace.components().develop.reveal('curves', true));
      await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelector('#xp-right [data-card="curves"] .xp-curve-svg').scrollIntoView({ block: 'end' }));
      await p.mouse.move(620, 740);
      await p.waitForTimeout(1200);
    },
    async run(p, base, mark) {
      const SVG = '#xp-right [data-card="curves"] .xp-curve-svg';
      async function drag(fx0, fy0, fx1, fy1) {
        /* The inspector may rebuild its page when the effect registry settles: bring the curve back into view first. */
        const seen = await p.evaluate((q) => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 50 && r.top >= 0 && r.bottom <= innerHeight; }, SVG);
        if (!seen) {
          console.log('  curves: brought the curve back into view');
          await p.evaluate(() => window.LE.expert.workspace.components().develop.reveal('curves', true));
          await p.waitForTimeout(300);
          await p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'end' }), SVG);
          await p.waitForTimeout(300);
        }
        const b = await p.locator(SVG).boundingBox();
        const x0 = b.x + b.width * fx0, y0 = b.y + b.height * (1 - fy0), x1 = b.x + b.width * fx1, y1 = b.y + b.height * (1 - fy1);
        await p.mouse.move(x0, y0, { steps: 18 }); await p.waitForTimeout(150); await p.mouse.down();
        await p.mouse.move(x1, y1, { steps: 26 }); await p.mouse.up();
        await p.waitForTimeout(650);
      }
      mark('start');
      await p.waitForTimeout(500);
      await drag(0.25, 0.25, 0.25, 0.17);
      await drag(0.75, 0.75, 0.75, 0.85);
      await tap(p, p.locator('#xp-right [data-card="curves"] .xp-curve-ch [data-ch="b"]'), 14);
      await p.waitForTimeout(400);
      await drag(0.5, 0.5, 0.5, 0.45);
      await p.waitForTimeout(500);
      await holdCompare(p);
      await p.mouse.move(620, 740, { steps: 14 });
      await p.waitForTimeout(1300);
      mark('end');
    },
  },
  'xp-layers': {
    vw: 1280, vh: 800, w: 960, h: 600, phone: null, gpu: true,
    about: 'Screen recording: in Expert mode an Exposure adjustment layer darkens a photo, a gradient mask limits it to the sky, its blend mode is set to Multiply and its opacity lowered in the Layers panel.',
    async before(p, base) {
      await expertSetup(p, base, '/assets/photos/stock/campaign-people/campaign-people-05.webp');
      await p.mouse.move(620, 740);
      await p.waitForTimeout(1200);
    },
    async run(p, base, mark) {
      mark('start');
      await p.waitForTimeout(400);
      await tap(p, p.locator('#xp-right .xp-lay-foot [data-act="adj"]'), 18);
      await p.waitForTimeout(500);
      await p.keyboard.type('exposure', { delay: 70 });
      await p.waitForTimeout(450);
      await p.keyboard.press('Enter');
      await p.waitForTimeout(1100);
      await xpSlide(p, p.locator('#xp-right [data-card="exposure"] .xp-track').first(), -1.4);
      await p.waitForTimeout(600);
      await tap(p, p.locator('#xp-left button[aria-label^="Gradient mask"], button[aria-label^="Gradient mask"]').first(), 16);
      await p.waitForTimeout(400);
      const r = await p.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return window.LEStudio.scene.screenRect(l.id); });
      const x = r.left + r.width * 0.5;
      await p.mouse.move(x, r.top + r.height * 0.08, { steps: 16 }); await p.mouse.down();
      await p.mouse.move(x, r.top + r.height * 0.55, { steps: 30 }); await p.mouse.up();
      await p.waitForTimeout(700);
      /* Done with the gradient: back to the move tool and the ends off the canvas. */
      await p.keyboard.press('v');
      const pk = p.locator('#xp-right .xp-mask-parts button[aria-pressed="true"]').first();
      if (await pk.count()) await tap(p, pk, 12);
      await p.waitForTimeout(500);
      await tap(p, p.locator('#xp-right .xp-lay.is-adjust .xp-lay-row').first(), 16);
      await p.waitForTimeout(500);
      const sel = p.locator('#xp-right .xp-lay-blend select');
      await to(p, sel, 14);
      await p.waitForTimeout(250);
      await sel.selectOption('multiply');
      await p.waitForTimeout(900);
      await xpSlide(p, p.locator('#xp-right .xp-lay-props [role="slider"]').first(), 0.8);
      await p.waitForTimeout(400);
      await p.evaluate(() => window.LEStudio.scene.select([]));
      await p.mouse.move(620, 740, { steps: 14 });
      await p.waitForTimeout(1300);
      mark('end');
    },
  },
  'xp-heal': {
    vw: 1280, vh: 800, w: 960, h: 600, phone: null, gpu: true,
    about: 'Screen recording: in Expert mode the Heal brush removes three bushes from a photo of desert dunes with three clicks, then the before and after are compared.',
    async before(p, base) {
      await expertSetup(p, base, '/assets/photos/stock/travel-landscape/travel-landscape-005.webp');
      await p.mouse.move(620, 740);
      await p.waitForTimeout(1200);
    },
    async run(p, base, mark) {
      mark('start');
      await p.waitForTimeout(400);
      await tap(p, p.locator('button[aria-label^="Heal ("]').first(), 18);
      await p.waitForTimeout(700);
      const r = await p.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().find((x) => x.type === 'image'); return c.scene.screenRect(l.id); });
      for (const [fx, fy] of [[0.845, 0.565], [0.2435, 0.472], [0.2055, 0.468]]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        await p.mouse.move(x, y, { steps: 22 }); await p.waitForTimeout(250);
        await p.mouse.click(x, y);
        await p.waitForTimeout(1100);
      }
      /* Done: back to the move tool (the options bar's Done), then the split view. */
      await tap(p, p.getByRole('button', { name: /^Done/ }).first(), 14);
      await p.evaluate(() => { const T = window.LE.expert.tools; if (T.active() !== 'move') T.activate('move'); window.LEStudio.scene.select([]); });
      await p.waitForTimeout(500);
      await holdCompare(p);
      await p.mouse.move(620, 740, { steps: 14 });
      await p.waitForTimeout(1200);
      mark('end');
    },
  },
};
Object.assign(CLIPS, EXPERT_CLIPS);

/* ---------- Encoding ---------- */
function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
}
const kb = (f) => Math.round(fs.statSync(f).size / 1024);
/* webm + mp4 under the limit: raises CRF until both fit. No audio track (-an). */
function encode(srcArgs, vf, out) {
  for (const [crfV, crfH] of [[33, 25], [36, 27], [40, 30], [44, 33], [48, 36]]) {
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crfV), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', out + '.webm']));
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crfH), '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', out + '.mp4']));
    if (fs.statSync(out + '.webm').size <= LIMIT && fs.statSync(out + '.mp4').size <= LIMIT) return [crfV, crfH];
  }
  throw new Error(out + ': still over ' + Math.round(LIMIT / 1024) + ' KB at the highest CRF; shorten the clip');
}

async function record(base, name) {
  const c = CLIPS[name];
  /* The cut-out clips run in installed Chrome (LE_CHANNEL=chrome by default, or msedge): Playwright's own Chromium on Windows
     ships without dxcompiler.dll, so WebGPU there has an adapter but no half-precision device. */
  const browser = await chromium.launch(c.gpu ? { channel: process.env.LE_CHANNEL || 'chrome', args: GPU_ARGS } : {});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-altclip-'));
  try {
    const ctx = await browser.newContext({ viewport: { width: c.vw, height: c.vh }, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light', acceptDownloads: true, recordVideo: { dir, size: { width: c.vw, height: c.vh } } });
    await ctx.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
    await ctx.addInitScript(CURSOR);
    await ctx.addInitScript(HIDE);
    await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-cutout-model', '"ben2"'); localStorage.setItem('le-cutout-matte', 'true'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); localStorage.setItem('le-studio-coach', '"done"'); localStorage.setItem('le-expert-spot', '{"size":85,"hardness":0.5,"opacity":1,"aligned":true}'); localStorage.setItem('le-expert-mask-view', '"off"'); localStorage.setItem('le-expert-recent', '["curves"]'); } catch (e) { /* storage blocked */ } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('  ' + name, 'pageerror', e.message.slice(0, 160)));
    const t0 = Date.now(), marks = {};   /* from the page's creation: the video starts there, before the warm-up */
    if (c.before) await c.before(page, base);
    try { await c.run(page, base, (k) => { marks[k] = (Date.now() - t0) / 1000; }); }
    catch (e) { const shot = path.join(os.tmpdir(), 'le-altclip-' + name + '-fail.png'); await page.screenshot({ path: shot }).catch(() => {}); console.error('  failed; screen at ' + shot); throw e; }
    if (marks.start == null || marks.end == null) throw new Error(name + ': run() must call mark("start") and mark("end")');
    const closedAt = (Date.now() - t0) / 1000;
    const video = page.video();
    await ctx.close();
    const raw = await video.path();
    const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).stdout.toString());
    const lag = Math.max(0, closedAt - dur);
    const ss = Math.max(0, marks.start - lag - 0.2), end = Math.min(dur, marks.end - lag + 0.2);
    /* The model's run ("Finding the subject…", between marks wait and go) plays at SPEED times real speed so the clip stays
       near 8 to 15 s; everything the pointer does is real time. */
    let d = end - ss, pts = '';
    if (marks.wait != null && marks.go != null) {
      const a = marks.wait - lag - ss + 0.3, b = marks.go - lag - ss - 0.1, k = c.speed || 2;
      if (b > a + 0.5) {
        pts = `setpts='(if(lt(T,${a.toFixed(2)}),T,if(lt(T,${b.toFixed(2)}),${a.toFixed(2)}+(T-${a.toFixed(2)})/${k},T-${((b - a) * (1 - 1 / k)).toFixed(3)})))/TB',`;
        d -= (b - a) * (1 - 1 / k);
        console.log('  model run ' + (b - a).toFixed(1) + ' s shown at ' + k + 'x');
      }
    }
    const vf = `${pts}scale=${c.w}:${c.h}:flags=lanczos,fps=24,fade=t=in:st=0:d=0.35:color=0xF2F2F2,fade=t=out:st=${(d - 0.5).toFixed(2)}:d=0.5:color=0xF2F2F2`;
    fs.mkdirSync(MEDIA, { recursive: true }); fs.mkdirSync(POSTERS, { recursive: true });
    const out = path.join(MEDIA, 'clip-alt-' + name), poster = path.join(POSTERS, 'clip-alt-' + name + '.webp');
    const crf = encode(['-ss', ss.toFixed(2), '-to', end.toFixed(2), '-i', raw], vf, out);
    posterOf(name);
    console.log(path.relative(ROOT, out), d.toFixed(1) + ' s', 'webm ' + kb(out + '.webm') + ' KB', 'mp4 ' + kb(out + '.mp4') + ' KB', 'crf ' + crf.join('/'));
    if (d < 7 || d > 16) console.log('  note: ' + name + ' is ' + d.toFixed(1) + ' s (aim for 8 to 15 s)');
  } finally {
    await browser.close().catch(() => {});
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* Windows may still hold the video file */ }
  }
  phone(name);
}

/* The poster is the finished result (the hero picture before the clip plays): a frame just before the fade out. */
function posterOf(name) {
  const src = path.join(MEDIA, 'clip-alt-' + name + '.mp4');
  const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]).stdout.toString());
  ffmpeg(['-ss', Math.max(0, dur - 0.8).toFixed(2), '-i', src, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '78', path.join(POSTERS, 'clip-alt-' + name + '.webp')]);
}

/* Phone cut: 480 x 600 from the desktop clip, so the part that matters is twice as large on a phone. */
function phone(name) {
  const c = CLIPS[name];
  if (!c.phone) return;   /* the Expert clips are shown whole, also on phones */
  const src = path.join(MEDIA, 'clip-alt-' + name + '.mp4'), out = path.join(MEDIA, 'clip-alt-' + name + '-m');
  const vf = `crop=480:600:${c.phone.x}:${c.phone.y || 0}`;
  const crf = encode(['-i', src], vf, out);
  ffmpeg(['-i', path.join(POSTERS, 'clip-alt-' + name + '.webp'), '-vf', vf, '-c:v', 'libwebp', '-quality', '78', path.join(POSTERS, 'clip-alt-' + name + '-m.webp')]);
  console.log('clip-alt-' + name + '-m', 'webm ' + kb(out + '.webm') + ' KB', 'mp4 ' + kb(out + '.mp4') + ' KB', 'crf ' + crf.join('/'));
}

module.exports = { CLIPS, serve };

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    if (args[0] === '--phone') { args.slice(1).forEach(phone); return; }
    if (args[0] === '--posters') { (args.length > 1 ? args.slice(1) : Object.keys(CLIPS)).forEach((n) => { posterOf(n); const c = CLIPS[n]; if (c.phone) ffmpeg(['-i', path.join(POSTERS, 'clip-alt-' + n + '.webp'), '-vf', `crop=480:600:${c.phone.x}:${c.phone.y || 0}`, '-c:v', 'libwebp', '-quality', '78', path.join(POSTERS, 'clip-alt-' + n + '-m.webp')]); console.log('poster', n); }); return; }
    const names = args.length ? args : Object.keys(CLIPS);
    names.forEach((n) => { if (!CLIPS[n]) throw new Error('unknown clip ' + n + ' (one of ' + Object.keys(CLIPS).join(', ') + ')'); });
    const { server, base } = await serve();
    try { for (const n of names) await record(base, n); }
    finally { server.close(); }
  })().catch((e) => { console.error(e); process.exit(1); });
}

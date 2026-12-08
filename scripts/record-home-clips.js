#!/usr/bin/env node
/* Records the home page's screen clips from the real app, and makes the hero's cut-out, so every moving picture on
   index.html is our own render (no stock footage, nothing to license).
     node scripts/record-home-clips.js            all three clips: studio, pdf, makers
     node scripts/record-home-clips.js pdf        one clip
     node scripts/record-home-clips.js cutout     the hero cut-out (assets/img/home/people-08-cut.webp), made by the
                                                  app's own background remover (People and portraits model)
   Needs ffmpeg on the PATH (VP9 + H.264 + WebP encoders). Writes:
     assets/media/home/clip-<name>.webm and .mp4   (muted, 24 fps, 0.35 s fade in, 0.5 s fade out; under 1.5 MB each)
     assets/img/home/clip-<name>.webp              (the still shown before the clip loads)
     ...-m.webm, -m.mp4, -m.webp for studio and pdf (480 x 600 phone cuts; `node scripts/record-home-clips.js phone`
                                                  remakes only these from the desktop files)
   The clips are not precached (ON_DEMAND in scripts/build.js); le-home.js loads them only when they scroll near,
   and never on Save-Data, a 2G/3G connection or with reduced motion. Check the frames after recording: the studio
   changes, and a step that no longer finds its button fails loudly here rather than recording an empty clip. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const h = require('../tests/lib/harness');

const MEDIA = path.join(h.ROOT, 'assets', 'media', 'home');
const STILLS = path.join(h.ROOT, 'assets', 'img', 'home');

/* A visible pointer for headless recordings (recording only; never shipped). */
const CURSOR = `(function () {
  function make() {
    if (document.getElementById('__rec-cur')) return;
    var c = document.createElement('div'); c.id = '__rec-cur';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l14 7.5-6.2 1.6L9.6 18z" fill="#141414" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:scale .12s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3));margin:-3px 0 0 -4px';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', function (e) { c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }, true);
    addEventListener('mousedown', function () { c.style.scale = '0.82'; }, true);
    addEventListener('mouseup', function () { c.style.scale = '1'; }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', make); else make();
})();`;

const SIGNATURE = 'M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2';

const CLIPS = {
  /* A template opens from the gallery, its headline is retyped, three gradient backgrounds are tried. */
  studio: { vw: 1280, vh: 800, w: 960, h: 600, async run(p, base, mark) {
    await p.goto(base + '/studio/?tool=templates&q=retro+weekend', { waitUntil: 'networkidle' });
    const card = p.locator('#sx-panel-body .tpg-card[data-tpl="ig-retro-diner"]');
    await card.waitFor({ timeout: 30000 });
    await p.waitForTimeout(1800);
    mark('start');
    const cb = await card.boundingBox();
    await p.mouse.move(cb.x + cb.width / 2 + 160, cb.y + cb.height / 2 + 120);
    await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2, { steps: 16 });
    await p.waitForTimeout(400);
    await card.click();
    await p.waitForFunction(() => window.LEStudio && LEStudio.scene.layers().length > 2, null, { timeout: 20000 });
    await p.waitForTimeout(1500);
    const head = await p.evaluate(() => LEStudio.scene.layers().filter((l) => l.type === 'text').sort((a, b) => (b.size || 0) - (a.size || 0))[0].id);
    const r = await p.evaluate((i) => LEStudio.scene.screenRect(i), head);
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    await p.mouse.move(c.x, c.y, { steps: 16 });
    await p.waitForTimeout(250);
    await p.mouse.dblclick(c.x, c.y);
    await p.waitForTimeout(500);
    await p.keyboard.press('Control+A');
    await p.waitForTimeout(200);
    await p.keyboard.type('Waffle', { delay: 110 });
    await p.keyboard.press('Shift+Enter');
    await p.keyboard.type('Club', { delay: 110 });
    await p.waitForTimeout(500);
    await p.keyboard.press('Escape');
    await p.mouse.click(1180, 600);
    await p.waitForTimeout(500);
    const bg = p.locator('.sx-rail-btn:has-text("Background")').first();
    const bb = await bg.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 18 });
    await bg.click();
    await p.waitForTimeout(1200);
    const grad = p.locator('#sx-panel-body .pk-tile:has-text("Gradient")').first();
    const gb = await grad.boundingBox();
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2, { steps: 14 });
    await grad.click();
    await p.waitForTimeout(900);
    for (const name of ['Peach fuzz', 'Blush', 'Iris haze']) {
      const t = p.locator('#sx-panel-body .sxg-tile:has-text("' + name + '")').first();
      const tb = await t.boundingBox();
      await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 16 });
      await t.click();
      await p.mouse.move(1060, 720, { steps: 6 });
      await p.waitForTimeout(1300);
    }
    await p.waitForTimeout(800);
    mark('end');
  } },
  /* An agreement is open in the PDF Studio; a signature is drawn and placed. */
  pdf: { vw: 1280, vh: 800, w: 960, h: 600, async run(p, base, mark) {
    await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
    const b64 = fs.readFileSync(path.join(h.ROOT, 'tests', 'fixtures', 'pdf-office', 'contract-v1.pdf')).toString('base64');
    await p.evaluate(async (bb) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(bb), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Services agreement.pdf', { type: 'application/pdf' })]); }, b64);
    await p.waitForFunction(() => PS.S.pages.length > 0);
    await p.mouse.move(900, 500);
    await p.waitForTimeout(2000);
    mark('start');
    const rail = p.locator('#ps-rail [data-panel="sign"]');
    const rb = await rail.boundingBox();
    await p.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2, { steps: 22 });
    await rail.click();
    await p.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
    await p.waitForTimeout(700);
    const box = await p.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
    const pts = await p.evaluate(([d, bx, by, bw, bh]) => {
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg'); const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d); svg.appendChild(path); document.body.appendChild(svg);
      const L = path.getTotalLength(), out = [], sx = bw * 0.78 / 160, x0 = bx + bw * 0.1, y0 = by + bh * 0.5 - 24 * sx;
      for (let i = 0; i <= 90; i++) { const q = path.getPointAtLength(L * i / 90); out.push([x0 + q.x * sx, y0 + q.y * sx]); }
      svg.remove(); return out;
    }, [SIGNATURE, box.x, box.y, box.width, box.height]);
    await p.mouse.move(pts[0][0], pts[0][1], { steps: 14 });
    await p.mouse.down();
    for (const q of pts) { await p.mouse.move(q[0], q[1]); await p.waitForTimeout(12); }
    await p.mouse.up();
    await p.waitForTimeout(500);
    const place = p.locator('.ps-place');
    const pb = await place.boundingBox();
    await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2, { steps: 18 });
    await place.click();
    await p.waitForTimeout(600);
    const pg = await p.locator('.pv-page').first().boundingBox();
    const tx = pg.x + pg.width * 0.66, ty = Math.min(pg.y + pg.height * 0.8, 560);
    await p.mouse.move(tx, ty, { steps: 26 });
    await p.waitForTimeout(400);
    await p.mouse.click(tx, ty);
    await p.waitForFunction(() => document.body.classList.contains('ps-signed'));
    await p.waitForTimeout(900);
    await p.mouse.move(tx + 140, ty - 60, { steps: 14 });
    await p.waitForTimeout(1500);
    mark('end');
  } },
  /* The quote card maker: the short form is filled in, the card follows, three styles are tried. */
  makers: { vw: 800, vh: 1000, w: 720, h: 900, async run(p, base, mark) {
    await p.goto(base + '/studio/?make=quote', { waitUntil: 'networkidle' });
    await p.waitForSelector('#mk-quote');
    await p.waitForTimeout(2500);
    mark('start');
    const to = async (loc, steps) => { const bb = await loc.boundingBox(); await p.mouse.move(bb.x + bb.width * 0.4, bb.y + bb.height / 2, { steps: steps || 16 }); };
    const fill = async (sel, text) => { await to(p.locator(sel)); await p.click(sel); await p.keyboard.press('Control+A'); await p.waitForTimeout(180); await p.keyboard.type(text, { delay: 70 }); await p.waitForTimeout(400); };
    await fill('#mk-quote', 'Good things take a little time.');
    await fill('#mk-author', 'Grandma');
    await fill('#mk-source', 'Sunday lunch');
    const looks = p.locator('.mk-style');
    for (const i of [1, 2, 9]) {
      const l = looks.nth(i);
      await l.scrollIntoViewIfNeeded();
      await to(l, 14);
      await l.click();
      await p.mouse.move(800 - 70, 150, { steps: 8 });
      await p.waitForTimeout(1300);
    }
    mark('end');
  } }
};

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
}

async function record(browser, base, name) {
  const c = CLIPS[name];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-clip-'));
  const ctx = await browser.newContext({ viewport: { width: c.vw, height: c.vh }, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light', recordVideo: { dir, size: { width: c.vw, height: c.vh } } });
  await ctx.addInitScript(CURSOR);
  await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  const t0 = Date.now(), marks = {};
  await c.run(page, base, (k) => { marks[k] = (Date.now() - t0) / 1000; });
  const closedAt = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  const raw = await video.path();
  /* The recording starts a moment after t0: line its end up with the moment the context closed. */
  const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).stdout.toString());
  const lag = Math.max(0, closedAt - dur);
  const ss = Math.max(0, marks.start - lag - 0.2), to = Math.min(dur, marks.end - lag + 0.2), d = to - ss;
  const vf = `scale=${c.w}:${c.h}:flags=lanczos,fps=24,fade=t=in:st=0:d=0.35:color=0xF2F2F2,fade=t=out:st=${(d - 0.5).toFixed(2)}:d=0.5:color=0xF2F2F2`;
  fs.mkdirSync(MEDIA, { recursive: true });
  const out = path.join(MEDIA, 'clip-' + name);
  ffmpeg(['-ss', ss.toFixed(2), '-to', to.toFixed(2), '-i', raw, '-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', out + '.webm']);
  ffmpeg(['-ss', ss.toFixed(2), '-to', to.toFixed(2), '-i', raw, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', out + '.mp4']);
  ffmpeg(['-ss', Math.max(0, to - 1.2).toFixed(2), '-i', raw, '-frames:v', '1', '-vf', `scale=${c.w}:${c.h}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '72', path.join(STILLS, 'clip-' + name + '.webp')]);
  fs.rmSync(dir, { recursive: true, force: true });
  ['webm', 'mp4'].forEach((x) => console.log('clip-' + name + '.' + x, Math.round(fs.statSync(out + '.' + x).size / 1024) + ' KB', d.toFixed(1) + ' s'));
}

/* Phone cuts: a 960 x 600 screen shown 330 px wide has 4 px text, so phones get the canvas (or the page) cropped from
   the desktop clip at 480 x 600, shown at the same size: about twice as large. Derived from the files written above,
   so run it after a recording: node scripts/record-home-clips.js phone */
const PHONE = { studio: { x: 398, y: 0 }, pdf: { x: 430, y: 0 } };
function phone(name) {
  const c = PHONE[name], src = path.join(MEDIA, 'clip-' + name + '.mp4'), out = path.join(MEDIA, 'clip-' + name + '-m');
  const vf = `crop=480:600:${c.x}:${c.y}`;
  ffmpeg(['-i', src, '-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', out + '.webm']);
  ffmpeg(['-i', src, '-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', out + '.mp4']);
  ffmpeg(['-i', path.join(STILLS, 'clip-' + name + '.webp'), '-vf', vf, '-c:v', 'libwebp', '-quality', '72', path.join(STILLS, 'clip-' + name + '-m.webp')]);
  ['webm', 'mp4'].forEach((x) => console.log('clip-' + name + '-m.' + x, Math.round(fs.statSync(out + '.' + x).size / 1024) + ' KB'));
}

/* The hero cut-out: the app's own background remover on the CC0 hero photo, saved as WebP with alpha. */
async function cutout(browser, base) {
  const page = await browser.newPage();
  await page.goto(base + '/offline.html');
  await page.addScriptTag({ url: base + '/assets/js/le-bgremove.js' });
  await page.waitForFunction(() => window.LE && LE.bgRemove);
  const png = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const r = await LE.bgRemove.cutout(img, { model: 'u2net_human_seg-int8', maxSide: 2048, refine: true });
    return LE.bgRemove.applyMask(img, r.mask).toDataURL('image/png');
  }, base + '/assets/img/home/people-08.webp');
  const tmp = path.join(os.tmpdir(), 'le-people-08-cut.png');
  fs.writeFileSync(tmp, Buffer.from(png.split(',')[1], 'base64'));
  ffmpeg(['-i', tmp, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', '-pix_fmt', 'yuva420p', path.join(STILLS, 'people-08-cut.webp')]);
  fs.rmSync(tmp, { force: true });
  await page.close();
  console.log('people-08-cut.webp', Math.round(fs.statSync(path.join(STILLS, 'people-08-cut.webp')).size / 1024) + ' KB');
}

(async () => {
  const want = process.argv.slice(2);
  if (want.length === 1 && want[0] === 'phone') { Object.keys(PHONE).forEach(phone); return; }
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  try {
    if (want.includes('cutout')) await cutout(browser, base);
    for (const name of (want.filter((w) => CLIPS[w]).length ? want.filter((w) => CLIPS[w]) : want.includes('cutout') ? [] : Object.keys(CLIPS))) { await record(browser, base, name); if (PHONE[name]) phone(name); }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

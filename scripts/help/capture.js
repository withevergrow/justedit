#!/usr/bin/env node
/* Media for the help centre (/help/), recorded from the real app. See scripts/help/README.md.

     node scripts/help/capture.js <area> [name ...]        default: every capture in scripts/help/capture/<area>/

   A capture is scripts/help/capture/<area>/<name>.js exporting { kind, run } (files starting with "_" are helpers):

     kind: 'clip'    run(p, base, t) drives the app with the visible pointer and calls t.mark('start') and t.mark('end')
                     around the part to keep. Writes
                       assets/media/help/<area>/<name>.webm and .mp4     1280 x 800, muted, 24 fps, under 800 KB each
                       assets/photos/help/<area>/<name>.webp             poster (a frame near the end, or posterAt: 0..1)
     kind: 'shots'   run(p, base, t) calls await t.shot('<shot-name>', opts) once per picture. Writes
                       assets/photos/help/<area>/<shot-name>.webp        2x pixels, at most 1600 px wide

   Every output also gets a JPEG copy for checking by eye in .benchtmp/help/<area>/ (never shipped): <name>.jpg for a
   picture, <name>-sheet.jpg (six frames) for a clip, <name>-error.jpg when a capture fails.

   Starts its own preview server (scripts/serve.js on a free port) unless LE_BASE=http://127.0.0.1:<port> names one, so
   several areas can be captured at the same time. Needs ffmpeg on the PATH. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, spawn } = require('child_process');
const { chromium } = require('playwright');
const U = require('../gen-media/clips/_util.js');

const ROOT = path.resolve(__dirname, '..', '..');
let BASE = (process.env.LE_BASE || '').replace(/\/$/, '');
const VW = 1280, VH = 800;
const LIMIT = 800 * 1024;
const RING = '#FF5A1F';

/* A visible pointer for headless recordings (clips only). Same drawing as the page clips. */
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
/* Pets, their tips and the install and update prompts are not part of a how-to picture. */
const HIDE = `(function () {
  function add() { var s = document.createElement('style'); s.textContent = '.pt-dock,.pt-bubble,.pt-show,.le-pwa-bar,.le-pwa-toast{display:none!important}'; document.head.appendChild(s); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;
/* The same starting point for every picture: Aqua, light, first-run coaching already seen. */
const PRESET = () => {
  try {
    localStorage.setItem('le-skin', 'aqua'); localStorage.setItem('le-theme', 'light');
    localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"');
    localStorage.setItem('le-business-profile-asked', '{"any":1}'); localStorage.setItem('le-studio-coach', '"done"');
    localStorage.setItem('le-expert-phone-note', '1'); localStorage.setItem('le-pwa', JSON.stringify({ offlineAt: 1, snoozes: 9 }));
  } catch (e) { /* storage blocked */ }
};

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
}
const kb = (f) => Math.round(fs.statSync(f).size / 1024);
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const mkdir = (d) => { fs.mkdirSync(d, { recursive: true }); return d; };
const safe = (n) => { if (!/^[a-z0-9][a-z0-9-]*$/.test(n)) throw new Error('Name must be lowercase letters, digits and hyphens: ' + n); return n; };

/* Sample files a capture can open. Nothing here is personal: stock photos, invented documents, sample lists. */
const sample = {
  photo: (n) => path.join(ROOT, 'assets', 'photos', 'collage', ['arch-01', 'arch-02', 'arch-03'][(n || 0) % 3] + '.jpg'),
  pdf: (name) => path.join(ROOT, 'assets', 'samples', 'pdf', (name || 'invoice') + '.pdf'),
  list: (name) => path.join(ROOT, 'assets', 'samples', name + '-list.csv'),
  fixture: (r) => path.join(ROOT, 'scripts', 'fixtures', r),
  file: (r) => path.join(ROOT, r)
};

/* Draws an orange ring around one or more elements so a picture points at the control it is about. */
async function ring(p, targets, pad) {
  const list = Array.isArray(targets) ? targets : [targets];
  const boxes = [];
  for (const t of list) {
    const loc = typeof t === 'string' ? p.locator(t).first() : t;
    const b = await loc.boundingBox();
    if (b) boxes.push(b);
  }
  await p.evaluate(([bs, color, pd]) => {
    bs.forEach((b) => {
      const d = document.createElement('div'); d.className = '__help-ring';
      d.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;border:3px solid ' + color + ';border-radius:12px;box-shadow:0 0 0 3px rgba(255,255,255,.9),0 6px 18px rgba(255,90,31,.35);left:' + (b.x - pd) + 'px;top:' + (b.y - pd) + 'px;width:' + (b.width + 2 * pd) + 'px;height:' + (b.height + 2 * pd) + 'px';
      document.documentElement.appendChild(d);
    });
  }, [boxes, RING, pad == null ? 6 : pad]);
  return boxes.length;
}
const unring = (p) => p.evaluate(() => document.querySelectorAll('.__help-ring').forEach((e) => e.remove()));
/* Types like a person, so the letters appear one by one in a clip. */
async function type(p, target, text, delay) {
  const loc = typeof target === 'string' ? p.locator(target).first() : target;
  await U.tap(p, loc);
  await p.keyboard.type(text, { delay: delay || 55 });
}

function toolkit(p, extra) {
  return Object.assign({
    root: ROOT, base: BASE, sample,
    pause: (ms) => p.waitForTimeout(ms),
    ring: (targets, pad) => ring(p, targets, pad),
    unring: () => unring(p),
    type: (target, text, delay) => type(p, target, text, delay),
    to: (target, steps) => U.to(p, target, steps),
    tap: (target, steps) => U.tap(p, target, steps),
    slide: (input, value, steps) => U.slide(p, input, value, steps),
    studio: (url) => U.studio(p, BASE, url),
    fromPhoto: (src) => U.fromPhoto(p, src),
    panel: (id, opts) => U.panel(p, id, opts),
    addFiles: (files) => U.addFiles(p, files)
  }, extra);
}

async function newPage(browser, c, video) {
  const vp = { width: (c.viewport && c.viewport.w) || VW, height: (c.viewport && c.viewport.h) || VH };
  const opts = { viewport: vp, deviceScaleFactor: video ? 1 : 2, serviceWorkers: 'block', colorScheme: 'light', locale: 'en-GB', timezoneId: 'Europe/London' };
  if (video) opts.recordVideo = { dir: video, size: vp };
  const ctx = await browser.newContext(opts);
  if (video) await ctx.addInitScript(CURSOR);
  await ctx.addInitScript(HIDE);
  await ctx.addInitScript(PRESET);
  if (c.init) await ctx.addInitScript(c.init);
  const page = await ctx.newPage();
  page.setDefaultTimeout(c.timeout || 20000);
  page.on('pageerror', (e) => console.log('  pageerror', e.message.slice(0, 160)));
  return { ctx, page, vp };
}

/* Encodes src to webm and mp4 under the byte limit: raises CRF until both fit. */
function encode(srcArgs, vf, out) {
  for (const [crfV, crfH] of [[36, 28], [40, 31], [44, 34], [48, 37], [52, 40]]) {
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crfV), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', out + '.webm']));
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crfH), '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', out + '.mp4']));
    if (fs.statSync(out + '.webm').size <= LIMIT && fs.statSync(out + '.mp4').size <= LIMIT) return [crfV, crfH];
  }
  return ['max', 'max'];
}

async function clip(browser, area, name, c, dirs) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-help-'));
  const { ctx, page, vp } = await newPage(browser, c, tmp);
  const t0 = Date.now(), marks = {};
  try {
    await c.run(page, BASE, toolkit(page, { mark: (k) => { marks[k] = (Date.now() - t0) / 1000; }, shot: () => { throw new Error('t.shot() is for kind "shots"; a clip writes its own poster'); } }));
    if (marks.start == null || marks.end == null) throw new Error('run() must call t.mark("start") and t.mark("end")');
  } catch (err) {
    await page.screenshot({ path: path.join(dirs.check, name + '-error.jpg'), type: 'jpeg', quality: 70 }).catch(() => {});
    await ctx.close(); fs.rmSync(tmp, { recursive: true, force: true });
    throw err;
  }
  const closedAt = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  const raw = await video.path();
  const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).stdout.toString());
  const lag = Math.max(0, closedAt - dur);
  const ss = Math.max(0, marks.start - lag - 0.2), to = Math.min(dur, marks.end - lag + 0.2), d = to - ss;
  if (!(d > 1)) throw new Error('The marked part is ' + d.toFixed(1) + ' s long; keep at least a second between the marks');
  const vf = `scale=${vp.width}:${vp.height}:flags=lanczos,fps=24,fade=t=in:st=0:d=0.3:color=0xF2F2F2,fade=t=out:st=${(d - 0.45).toFixed(2)}:d=0.45:color=0xF2F2F2`;
  const out = path.join(dirs.media, name), poster = path.join(dirs.photos, name + '.webp');
  const crf = encode(['-ss', ss.toFixed(2), '-to', to.toFixed(2), '-i', raw], vf, out);
  /* Poster: a frame from late in the clip (the result), or wherever the capture says with posterAt (0 to 1). */
  const at = Math.min(0.97, Math.max(0, c.posterAt == null ? 0.82 : c.posterAt));
  ffmpeg(['-ss', (ss + Math.max(0.4, d * at)).toFixed(2), '-i', raw, '-frames:v', '1', '-vf', `scale=${vp.width}:${vp.height}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '78', poster]);
  ffmpeg(['-i', out + '.mp4', '-vf', `fps=${(6 / d).toFixed(4)},scale=640:-1,tile=3x2`, '-frames:v', '1', '-q:v', '5', path.join(dirs.check, name + '-sheet.jpg')]);
  fs.rmSync(tmp, { recursive: true, force: true });
  const big = fs.statSync(out + '.webm').size > LIMIT || fs.statSync(out + '.mp4').size > LIMIT;
  console.log('  clip  ' + rel(out) + '  ' + d.toFixed(1) + ' s  webm ' + kb(out + '.webm') + ' KB  mp4 ' + kb(out + '.mp4') + ' KB  crf ' + crf.join('/') + (big ? '   OVER 800 KB: shorten the marked part' : ''));
  if (d > 30) console.log('        ' + d.toFixed(0) + ' s is long for a how-to clip; aim for 8 to 20 s');
}

async function shots(browser, area, name, c, dirs) {
  const { ctx, page, vp } = await newPage(browser, c, null);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-help-'));
  let n = 0;
  async function shot(shotName, o) {
    o = o || {};
    safe(shotName);
    if (o.ring) await ring(page, o.ring, o.ringPad);
    const png = path.join(tmp, shotName + '.png');
    const args = { path: png, type: 'png', animations: 'disabled', caret: 'hide' };
    if (o.el) {
      const loc = typeof o.el === 'string' ? page.locator(o.el).first() : o.el;
      const b = await loc.boundingBox();
      if (!b) throw new Error(shotName + ': the element for this picture is not on screen');
      const pad = o.pad == null ? 12 : o.pad;
      const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad);
      const x1 = Math.min(vp.width, b.x + b.width + pad), y1 = Math.min(vp.height, b.y + b.height + pad);
      if (x1 - x < 8 || y1 - y < 8) throw new Error(shotName + ': the element for this picture is outside the window; scroll it into view first');
      args.clip = { x, y, width: x1 - x, height: y1 - y };
    } else if (o.clip) args.clip = { x: o.clip.x, y: o.clip.y, width: o.clip.width || o.clip.w, height: o.clip.height || o.clip.h };
    else if (o.full) args.fullPage = true;
    await page.screenshot(args);
    if (o.ring) await unring(page);
    const out = path.join(dirs.photos, shotName + '.webp');
    ffmpeg(['-i', png, '-vf', "scale='min(1600,iw)':-2:flags=lanczos", '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', out]);
    ffmpeg(['-i', png, '-vf', "scale='min(1280,iw)':-2:flags=lanczos", '-q:v', '5', path.join(dirs.check, shotName + '.jpg')]);
    n++;
    console.log('  shot  ' + rel(out) + '  ' + kb(out) + ' KB');
  }
  try {
    await c.run(page, BASE, toolkit(page, { shot, mark: () => {} }));
    if (!n) throw new Error('run() took no picture: call await t.shot("name")');
  } catch (err) {
    await page.screenshot({ path: path.join(dirs.check, name + '-error.jpg'), type: 'jpeg', quality: 70 }).catch(() => {});
    throw err;
  } finally {
    await ctx.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* A private copy of the preview server on a free port, stopped when the run ends. */
async function ownServer() {
  const port = await new Promise((res, rej) => { const s = require('net').createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.js'), String(port)], { stdio: 'ignore' });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(base + '/robots.txt'); if (r.status < 500) return { base, stop: () => child.kill() }; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 125));
  }
  child.kill();
  throw new Error('The preview server did not start');
}

(async () => {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const headed = process.argv.includes('--headed');
  const area = args[0];
  if (!area) { console.error('Usage: node scripts/help/capture.js <area> [name ...]'); process.exit(2); }
  safe(area);
  const dir = path.join(__dirname, 'capture', area);
  if (!fs.existsSync(dir)) { console.error('No captures for this area: ' + rel(dir)); process.exit(2); }
  const names = args.length > 1 ? args.slice(1) : fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !f.startsWith('_')).map((f) => f.slice(0, -3)).sort();
  const dirs = { media: mkdir(path.join(ROOT, 'assets', 'media', 'help', area)), photos: mkdir(path.join(ROOT, 'assets', 'photos', 'help', area)), check: mkdir(path.join(ROOT, '.benchtmp', 'help', area)) };
  const failed = [];
  let server = null;
  if (!BASE) { server = await ownServer(); BASE = server.base; }
  const browser = await chromium.launch({ headless: !headed });
  try {
    for (const name of names) {
      safe(name);
      const file = path.join(dir, name + '.js');
      console.log(area + '/' + name);
      try {
        delete require.cache[require.resolve(file)];
        const c = require(file);
        if (c.kind === 'clip') await clip(browser, area, name, c, dirs);
        else if (c.kind === 'shots') await shots(browser, area, name, c, dirs);
        else throw new Error('kind must be "clip" or "shots"');
      } catch (err) {
        failed.push(name);
        console.log('  FAILED ' + String(err.message).split('\n').slice(0, 4).join('\n         ') + '\n         see ' + rel(path.join(dirs.check, name + '-error.jpg')));
      }
    }
  } finally { await browser.close(); if (server) server.stop(); }
  console.log(failed.length ? '\n' + failed.length + ' failed: ' + failed.join(', ') : '\nAll ' + names.length + ' captured. Check the copies in ' + rel(dirs.check) + '/');
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

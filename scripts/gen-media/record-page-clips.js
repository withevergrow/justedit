#!/usr/bin/env node
/* Product clips for the generated hub and feature pages, recorded from the real app (modelled on scripts/record-home-clips.js).
     node scripts/gen-media/record-page-clips.js [name ...]      default: every clip in scripts/gen-media/clips/
     node scripts/gen-media/record-page-clips.js --phone name     remake only the phone cut from the desktop files
   Each clip is scripts/gen-media/clips/<name>.js exporting { vw, vh, w, h, phone: { x, y } | null, about, run(page, base, mark) }.
   run() drives the app with the visible pointer and calls mark('start') and mark('end') around the part to keep.
   Needs a static server on :8790 serving the repo root, and ffmpeg (VP9, H.264, WebP) on the PATH. Writes:
     assets/media/pages/clip-<name>.webm/.mp4          960 x 600 (or the clip's w x h), muted, 24 fps, fades; target <= 400 KB each
     assets/media/pages/clip-<name>-m.webm/.mp4        480 x 600 phone crop
     assets/photos/pages/clips/clip-<name>(-m).webp    poster: the first frame after the fade in */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const BASE = process.env.LE_BASE || 'http://localhost:8790';
const MEDIA = path.join(ROOT, 'assets', 'media', 'pages');
const POSTERS = path.join(ROOT, 'assets', 'photos', 'pages', 'clips');
const CLIPDIR = path.join(__dirname, 'clips');
const LIMIT = 400 * 1024;

/* A visible pointer for headless recordings (recording only). Same as the home clips. */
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
/* Pets and their tips are not part of the product story: hidden in recordings. */
const HIDE = `(function () {
  function add() { var s = document.createElement('style'); s.textContent = '.pt-dock,.pt-bubble,.pt-show{display:none!important}'; document.head.appendChild(s); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '));
}
const kb = (f) => Math.round(fs.statSync(f).size / 1024);

/* Encodes src to webm + mp4 under the byte limit: raises CRF until both fit. */
function encode(srcArgs, vf, out, limit) {
  limit = limit || LIMIT;
  for (const [crfV, crfH] of [[36, 28], [40, 31], [44, 34], [48, 37], [52, 40]]) {
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crfV), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', out + '.webm']));
    ffmpeg(srcArgs.concat(['-vf', vf, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crfH), '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', out + '.mp4']));
    if (fs.statSync(out + '.webm').size <= limit && fs.statSync(out + '.mp4').size <= limit) return [crfV, crfH];
  }
  return ['max', 'max'];
}

async function record(browser, name) {
  const c = require(path.join(CLIPDIR, name + '.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-pclip-'));
  const ctx = await browser.newContext({ viewport: { width: c.vw, height: c.vh }, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light', recordVideo: { dir, size: { width: c.vw, height: c.vh } } });
  await ctx.addInitScript(CURSOR);
  await ctx.addInitScript(HIDE);
  await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(name, 'pageerror', e.message.slice(0, 160)));
  const t0 = Date.now(), marks = {};
  await c.run(page, BASE, (k) => { marks[k] = (Date.now() - t0) / 1000; });
  if (marks.start == null || marks.end == null) throw new Error(name + ': run() must call mark("start") and mark("end")');
  const closedAt = (Date.now() - t0) / 1000;
  const video = page.video();
  await ctx.close();
  const raw = await video.path();
  const dur = parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).stdout.toString());
  const lag = Math.max(0, closedAt - dur);
  const ss = Math.max(0, marks.start - lag - 0.2), to = Math.min(dur, marks.end - lag + 0.2), d = to - ss;
  const w = c.w || 960, h = c.h || 600;
  const vf = `scale=${w}:${h}:flags=lanczos,fps=24,fade=t=in:st=0:d=0.35:color=0xF2F2F2,fade=t=out:st=${(d - 0.5).toFixed(2)}:d=0.5:color=0xF2F2F2`;
  fs.mkdirSync(MEDIA, { recursive: true }); fs.mkdirSync(POSTERS, { recursive: true });
  /* A clip may name its own outputs (tool pages): c.out = repo path without extension, c.poster = repo path (.webp or .jpg). */
  const out = c.out ? path.join(ROOT, c.out) : path.join(MEDIA, 'clip-' + name);
  const poster = c.poster ? path.join(ROOT, c.poster) : path.join(POSTERS, 'clip-' + name + '.webp');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.mkdirSync(path.dirname(poster), { recursive: true });
  const crf = encode(['-ss', ss.toFixed(2), '-to', to.toFixed(2), '-i', raw], vf, out, c.limit);
  /* Poster: the first frame after the fade in, so the still matches what the loop starts with. */
  const pfmt = /\.jpe?g$/.test(poster) ? ['-q:v', '4'] : ['-c:v', 'libwebp', '-quality', '74'];
  ffmpeg(['-ss', (ss + 0.45).toFixed(2), '-i', raw, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=lanczos`].concat(pfmt, [poster]));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(path.relative(ROOT, out), d.toFixed(1) + ' s', 'webm ' + kb(out + '.webm') + ' KB', 'mp4 ' + kb(out + '.mp4') + ' KB', 'crf ' + crf.join('/'));
  if (c.phone) phone(name, c.phone);
}

/* Phone cut: 480 x 600 cropped from the desktop clip (the part that matters, twice as large on a phone). */
function phone(name, at) {
  const c = require(path.join(CLIPDIR, name + '.js'));
  const p = at || c.phone;
  const src = path.join(MEDIA, 'clip-' + name + '.mp4'), out = path.join(MEDIA, 'clip-' + name + '-m');
  const vf = `crop=480:600:${p.x}:${p.y || 0}`;
  const crf = encode(['-i', src], vf, out);
  ffmpeg(['-i', path.join(POSTERS, 'clip-' + name + '.webp'), '-vf', vf, '-c:v', 'libwebp', '-quality', '74', path.join(POSTERS, 'clip-' + name + '-m.webp')]);
  console.log('clip-' + name + '-m', 'webm ' + kb(out + '.webm') + ' KB', 'mp4 ' + kb(out + '.mp4') + ' KB', 'crf ' + crf.join('/'));
}

(async () => {
  const args = process.argv.slice(2);
  if (args[0] === '--phone') { args.slice(1).forEach((n) => phone(n)); return; }
  const names = args.length ? args : fs.readdirSync(CLIPDIR).filter((f) => f.endsWith('.js') && !f.startsWith('_')).map((f) => f.slice(0, -3));
  const browser = await chromium.launch();
  try { for (const n of names) await record(browser, n); }
  finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });

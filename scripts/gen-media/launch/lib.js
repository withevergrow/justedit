/* Shared pieces for the launch media (docs/launch/): recording the real app with Playwright and encoding with ffmpeg.
   Needs a static server on :8790 serving the repo root (python3 -m http.server 8790) and ffmpeg on the PATH. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const BASE = process.env.LE_BASE || 'http://localhost:8790';
const OUT = path.join(ROOT, 'docs', 'launch');

/* A visible pointer for headless recordings. */
const CURSOR = `(function () {
  function make() {
    if (document.getElementById('__rec-cur')) return;
    var c = document.createElement('div'); c.id = '__rec-cur';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M5 3l14 7.5-6.2 1.6L9.6 18z" fill="#141414" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:scale .12s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3));margin:-3px 0 0 -4px';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', function (e) { c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; }, true);
    addEventListener('mousedown', function () { c.style.scale = '0.82'; }, true);
    addEventListener('mouseup', function () { c.style.scale = '1'; }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', make); else make();
})();`;
/* The app's pets and tips are hidden in the product clips (the pets clip leaves them on). */
const HIDE = `(function () {
  function add() { var s = document.createElement('style'); s.textContent = '.pt-dock,.pt-bubble,.pt-show{display:none!important}'; document.head.appendChild(s); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;
const SEED = () => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-business-profile-asked', '{"any":1}'); } catch (e) { /* blocked */ } };

function ff(args, quiet) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y'].concat(args), { stdio: quiet ? 'pipe' : 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' ') + (r.stderr ? '\n' + r.stderr : ''));
}
const kb = (f) => Math.round(fs.statSync(f).size / 1024);
const dur = (f) => parseFloat(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout.toString());

/* Pointer helpers. */
async function to(p, target, steps) {
  let x, y;
  if (target && typeof target.boundingBox === 'function') { const b = await target.boundingBox(); x = b.x + b.width / 2; y = b.y + b.height / 2; } else { x = target.x; y = target.y; }
  await p.mouse.move(x, y, { steps: steps || 18 });
  return { x, y };
}
async function tap(p, target, steps) { const at = await to(p, target, steps); await p.waitForTimeout(170); await p.mouse.click(at.x, at.y); return at; }
/* Smooth page scroll to a y position (rAF, eased). */
async function glide(p, y, ms) {
  await p.evaluate(([to, t]) => new Promise((res) => {
    const from = scrollY, t0 = performance.now(), ease = (k) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    (function step(now) { const k = Math.min(1, (now - t0) / t); scrollTo(0, from + (to - from) * ease(k)); k < 1 ? requestAnimationFrame(step) : res(); })(t0);
  }), [y, ms || 1400]);
}

/* Records run(page, mark) in a fresh context. Frames come from the browser's screencast as lossless PNG (Playwright's own video
   is lossy and its noise makes GIFs huge). Returns { list, ss, to } for ffmpeg's concat demuxer; ss/to are seconds into that list. */
async function record(browser, c) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-launch-'));
  const ctx = await browser.newContext({ viewport: { width: c.vw, height: c.vh }, deviceScaleFactor: c.dpr || 1, serviceWorkers: 'block', colorScheme: c.dark ? 'dark' : 'light', acceptDownloads: true });
  await ctx.addInitScript(CURSOR);
  if (!c.pets) await ctx.addInitScript(HIDE);
  await ctx.addInitScript(SEED);
  if (c.init) await ctx.addInitScript(c.init);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(c.name, 'pageerror', e.message.slice(0, 160)));
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push({ t: Date.now() / 1000, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: c.fmt || 'png', quality: 92, maxWidth: c.vw * (c.dpr || 1), maxHeight: c.vh * (c.dpr || 1), everyNthFrame: 1 });
  const marks = {};
  await c.run(page, BASE, (k) => { marks[k] = Date.now() / 1000; });
  if (marks.start == null || marks.end == null) throw new Error(c.name + ': mark("start") and mark("end") are required');
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  /* A jump cut: mark('cut-a') .. mark('cut-b') is taken out (a slow wait the viewer need not sit through). */
  const ca = marks['cut-a'], cb = marks['cut-b'], gap = ca != null && cb != null ? cb - ca : 0;
  if (gap) { for (let i = frames.length - 1; i >= 0; i--) { const t = frames[i].t; if (t > ca && t < cb) frames.splice(i, 1); else if (t >= cb) frames[i].t -= gap; } }
  const adj = (t) => (gap && t >= cb ? t - gap : t);
  const t0 = adj(marks.start) - 0.1, t1 = adj(marks.end) + 0.1;
  const RAW = path.join(ROOT, '.benchtmp', 'launch', 'raw', c.name); fs.rmSync(RAW, { recursive: true, force: true }); fs.mkdirSync(RAW, { recursive: true });
  /* The frame on screen at t0 is the last one before it. Frames only arrive when the picture changes, so a still stretch holds the last frame. */
  let first = 0; while (first + 1 < frames.length && frames[first + 1].t <= t0) first++;
  const keep = frames.slice(first).filter((f, i) => i === 0 || f.t < t1);
  const lines = [];
  keep.forEach((f, i) => {
    const file = path.join(RAW, String(i).padStart(5, '0') + (c.fmt === 'jpeg' ? '.jpg' : '.png')); fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
    const start = Math.max(t0, f.t), end = i + 1 < keep.length ? keep[i + 1].t : t1;
    lines.push("file '" + file.split(path.sep).join('/') + "'", 'duration ' + Math.max(0.001, end - start).toFixed(4));
  });
  lines.push("file '" + path.join(RAW, String(keep.length - 1).padStart(5, '0') + (c.fmt === 'jpeg' ? '.jpg' : '.png')).split(path.sep).join('/') + "'");
  const list = path.join(RAW, 'list.txt'); fs.writeFileSync(list, lines.join('\n'));
  fs.writeFileSync(path.join(RAW, 'meta.json'), JSON.stringify({ d: t1 - t0 }));
  return { list, dir, ss: 0, to: t1 - t0 };
}

/* GIF (palettegen / paletteuse) + MP4 + WebM beside it. GIF fps and colours drop until it fits under maxMB.
   c.crop = { x, y, w, h } crops the frames (screen pixels) first; c.overlay = { file, x, y } lays a PNG over the scaled picture. */
function encodeAll(r, name, c) {
  const w = c.w, h = c.h, d = r.to - r.ss, fade = c.fade == null ? 0.35 : c.fade, bg = c.fadeColor || '0xF2F2F2';
  const pre = c.crop ? `crop=${c.crop.w}:${c.crop.h}:${c.crop.x}:${c.crop.y},` : '';
  const scale = `${pre}scale=${w}:${h}:flags=lanczos`;
  const fadeStr = fade ? `,fade=t=in:st=0:d=${fade}:color=${bg},fade=t=out:st=${(d - fade).toFixed(2)}:d=${fade}:color=${bg}` : '';
  const core = c.overlay ? `[0:v]${scale}[s];[s][1:v]overlay=${c.overlay.x}:${c.overlay.y}` : `[0:v]${scale}`;
  const graph = (tail) => `${core}${fadeStr}[b];[b]${tail}`;
  const src = ['-f', 'concat', '-safe', '0', '-i', r.list].concat(c.overlay ? ['-i', c.overlay.file] : []);
  const out = path.join(OUT, c.dir || 'gif', name); fs.mkdirSync(path.dirname(out), { recursive: true });
  let used = '';
  for (const [fps, colors] of (c.ladder || [[12, 192], [10, 192], [10, 128], [8, 128], [8, 96]])) {
    ff(src.concat(['-filter_complex', graph(`fps=${fps},split[a][c];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[c][p]paletteuse=dither=${c.dither || 'bayer:bayer_scale=5'}:diff_mode=rectangle`), '-loop', '0', out + '.gif']), true);
    used = fps + ' fps ' + colors + ' colours';
    if (fs.statSync(out + '.gif').size <= (c.maxMB || 3.85) * 1048576) break;
  }
  if (!c.noVideo) {
    ff(src.concat(['-filter_complex', graph('fps=30[o]'), '-map', '[o]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', out + '.mp4']), true);
    ff(src.concat(['-filter_complex', graph('fps=30[o]'), '-map', '[o]', '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p', out + '.webm']), true);
  }
  ff(src.concat(['-filter_complex', graph('trim=start=' + Math.min(d / 2, 3).toFixed(2) + ',setpts=PTS-STARTPTS[o]'), '-map', '[o]', '-frames:v', '1', '-q:v', '3', out + '.jpg']), true);
  const row = { name, seconds: +d.toFixed(1), gifKB: kb(out + '.gif'), mp4KB: c.noVideo ? 0 : kb(out + '.mp4'), webmKB: c.noVideo ? 0 : kb(out + '.webm'), gif: used, size: w + 'x' + h };
  console.log(JSON.stringify(row));
  return row;
}

async function run(clipsDir, names, onlyArgs) {
  const all = fs.readdirSync(clipsDir).filter((f) => f.endsWith('.js') && !f.startsWith('_')).map((f) => f.slice(0, -3));
  const list = onlyArgs.length ? onlyArgs : all;
  const browser = await chromium.launch();
  const rows = [];
  try {
    for (const n of list) {
      const c = Object.assign({ w: 960, h: 600, name: n }, require(path.join(clipsDir, n + '.js')));
      c.name = n;
      let r;
      const RAWD = path.join(ROOT, '.benchtmp', 'launch', 'raw', n);
      if (process.env.REENCODE && fs.existsSync(path.join(RAWD, 'list.txt'))) { const m = JSON.parse(fs.readFileSync(path.join(RAWD, 'meta.json'), 'utf8')); r = { list: path.join(RAWD, 'list.txt'), dir: fs.mkdtempSync(path.join(os.tmpdir(), 'le-launch-')), ss: 0, to: m.d }; }
      else r = await record(browser, c);
      rows.push(encodeAll(r, n, c));
      fs.rmSync(r.dir, { recursive: true, force: true });
    }
  } finally { await browser.close(); }
  return rows;
}

/* A caption pill at the bottom of the page (product video). */
async function caption(p, text) {
  await p.evaluate((t) => {
    let e = document.getElementById('__cap');
    if (!e) { e = document.createElement('div'); e.id = '__cap'; e.style.cssText = 'position:fixed;left:50%;bottom:48px;transform:translate(-50%,12px);z-index:2147483646;pointer-events:none;font:700 38px/1.2 "Plus Jakarta Sans",Inter,system-ui,sans-serif;letter-spacing:-.01em;color:#fff;background:rgba(21,29,69,.94);padding:16px 36px;border-radius:999px;box-shadow:0 18px 40px -12px rgba(8,10,30,.55),0 0 0 2px rgba(243,210,127,.7);opacity:0;transition:opacity .35s,transform .35s;white-space:nowrap'; document.documentElement.appendChild(e); }
    e.textContent = t; requestAnimationFrame(() => { e.style.opacity = '1'; e.style.transform = 'translate(-50%,0)'; });
  }, text);
}
/* Screen centre of a studio layer (canvas rect + pan + zoom). */
async function layerPoint(p, id) {
  return p.evaluate((i) => { const c = window.LEStudio, l = c.scene.layers().find((x) => x.id === i), r = document.querySelector('.le-view').getBoundingClientRect(), v = c.S.view; return { x: r.left + v.panX + (l.x + l.w / 2) * v.zoom, y: r.top + v.panY + (l.y + l.h / 2) * v.zoom }; }, id);
}

module.exports = { caption, layerPoint, ROOT, BASE, OUT, CURSOR, HIDE, SEED, ff, kb, dur, to, tap, glide, record, encodeAll, run, chromium };

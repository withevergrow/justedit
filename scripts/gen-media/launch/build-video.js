#!/usr/bin/env node
/* Product video (about 40 s, 1920 x 1080, no audio): title card, six recorded scenes with captions, end card.
     node scripts/gen-media/launch/build-video.js [--reuse]     --reuse re-encodes the frames of the last recording
   Needs the cards from render-stills.js (video-intro, video-outro). Writes docs/launch/ph/product-video.mp4 */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const DIR = path.join(__dirname, 'video');
const REUSE = process.argv.includes('--reuse');
const TMP = path.join(L.ROOT, '.benchtmp', 'launch', 'vid'); fs.mkdirSync(TMP, { recursive: true });
const FADE = 0.3;

function seg(list, d0, out, speed) {
  speed = speed || 1; const d = d0 / speed;
  L.ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `setpts=PTS/${speed},scale=1920:1080:flags=lanczos,fps=30,fade=t=in:st=0:d=${FADE}:color=black,fade=t=out:st=${(d - FADE).toFixed(2)}:d=${FADE}:color=black`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out]);
}
function card(png, secs, out) {
  L.ff(['-loop', '1', '-framerate', '30', '-t', String(secs), '-i', png, '-vf', `scale=1920:1080,fade=t=in:st=0:d=${FADE}:color=black,fade=t=out:st=${(secs - FADE).toFixed(2)}:d=${FADE}:color=black`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', out]);
}

(async () => {
  const parts = [];
  const png = (n) => path.join(L.ROOT, '.benchtmp', 'launch', n + '.png');
  const intro = path.join(TMP, '01-intro.mp4'); card(png('video-intro'), 2.6, intro); parts.push(intro);
  const names = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)).sort();
  const browser = REUSE ? null : await L.chromium.launch();
  try {
    for (const n of names) {
      const c = Object.assign({ name: n }, require(path.join(DIR, n + '.js')));
      let r;
      const RAWD = path.join(L.ROOT, '.benchtmp', 'launch', 'raw', n);
      if (REUSE) { const m = JSON.parse(fs.readFileSync(path.join(RAWD, 'meta.json'), 'utf8')); r = { list: path.join(RAWD, 'list.txt'), to: m.d }; }
      else r = await L.record(browser, c);
      const out = path.join(TMP, n + '.mp4'); seg(r.list, r.to, out, c.speed); parts.push(out);
      console.log(n, r.to.toFixed(1) + ' s');
    }
  } finally { if (browser) await browser.close(); }
  const outro = path.join(TMP, '99-outro.mp4'); card(png('video-outro'), 2.6, outro); parts.push(outro);
  const list = path.join(TMP, 'all.txt'); fs.writeFileSync(list, parts.map((f) => "file '" + f.split(path.sep).join('/') + "'").join('\n'));
  const out = path.join(L.OUT, 'ph', 'product-video.mp4'); fs.mkdirSync(path.dirname(out), { recursive: true });
  L.ff(['-f', 'concat', '-safe', '0', '-i', list, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', out]);
  console.log('video', L.dur(out).toFixed(1) + ' s', L.kb(out) + ' KB');
})().catch((e) => { console.error(e); process.exit(1); });

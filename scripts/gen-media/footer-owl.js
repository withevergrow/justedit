#!/usr/bin/env node
/* Renders the footer scene's night bird from scripts/gen-media/footer-owl.svg, with the preinstalled Playwright Chromium:
     assets/img/footer/scene/owl.webp  the still owl (reduced motion and Pause motion), 368x274, transparent
     assets/img/footer/scene/owl.gif   the wings flapping, 12 frames looped, half size (it shows about 60 px tall)
   The browser plays the GIF itself, so the page runs no code for the flapping; the pointer-shy move stays a transform
   set by le-footer.js. GIF transparency is all or nothing per pixel, so the soft edges are blended onto the night sky
   (#18204A, between Aqua's #1E2756 and Lapis's #121A3C) before the cut; the owl only shows at night.
   Frames are written as PNGs, then scripts/gen-media/footer-owl-gif.py (Pillow) builds the GIF.
     node scripts/gen-media/footer-owl.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const SCENE = path.join(ROOT, 'assets/img/footer/scene');
const svg = fs.readFileSync(path.join(__dirname, 'footer-owl.svg'), 'utf8');
const VB = [-24, 16, 368, 274]; /* room for the wing tips on the downstroke */
const N = 12;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  const frames = await page.evaluate(async ({ s, VB, N }) => {
    document.body.innerHTML = s;
    const el = document.querySelector('svg');
    el.setAttribute('viewBox', VB.join(' ')); el.setAttribute('width', VB[2]); el.setAttribute('height', VB[3]);
    const owl = el.querySelector('#owl'), wl = el.querySelector('#wl'), wr = el.querySelector('#wr');
    async function grab(w, h, type, q) {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
      await img.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      return c.toDataURL(type, q);
    }
    const out = { still: await grab(VB[2], VB[3], 'image/webp', 0.86), frames: [] };
    for (let i = 0; i < N; i++) {
      const t = i / N, a = 52 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t)), dy = -7 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t - 0.18)));
      owl.setAttribute('transform', 'translate(0 ' + dy.toFixed(2) + ')');
      wl.setAttribute('transform', 'rotate(' + (-a).toFixed(2) + ' 118 136)');
      wr.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' 202 136)');
      out.frames.push(await grab(VB[2] / 2, VB[3] / 2, 'image/png'));
    }
    return out;
  }, { s: svg, VB, N });
  await browser.close();
  const b64 = (d) => Buffer.from(d.split(',')[1], 'base64');
  fs.writeFileSync(path.join(SCENE, 'owl.webp'), b64(frames.still));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'le-owl-'));
  frames.frames.forEach((f, i) => fs.writeFileSync(path.join(tmp, 'f' + String(i).padStart(2, '0') + '.png'), b64(f)));
  cp.execFileSync('python', [path.join(__dirname, 'footer-owl-gif.py'), tmp, path.join(SCENE, 'owl.gif')], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const f of ['owl.webp', 'owl.gif']) console.log('wrote assets/img/footer/scene/' + f, fs.statSync(path.join(SCENE, f)).size, 'bytes');
})();

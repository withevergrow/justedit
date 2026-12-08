/* Shared steps for the image-tools captures (files starting with "_" are not captures). */
'use strict';
const path = require('path');

const PHOTO = (n) => 'assets/photos/collage/' + n + '.jpg';

/* Opens a tool page and scrolls its card a little under the sticky header. */
async function open(p, base, slug) {
  await p.goto(base + '/' + slug + '/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);
  await scroll(p);
}
async function scroll(p, off) {
  await p.evaluate((o) => { const t = document.querySelector('#tool'); if (t) window.scrollTo(0, t.getBoundingClientRect().top + scrollY - o); }, off == null ? 84 : off);
  await p.waitForTimeout(500);
}
/* Adds files without the pointer (for pictures). `files` are repo-relative paths or { name, mimeType, buffer }. */
async function add(t, p, files, wait) {
  const list = files.map((f) => (typeof f === 'string' ? path.join(t.root, f) : f));
  await p.locator('main input[type=file]').first().setInputFiles(list);
  await p.waitForTimeout(wait || 2200);
}
/* Adds files the way a person does (pointer, then the file chooser), for clips. */
async function pick(t, p, files, wait) {
  await t.addFiles(files.map((f) => (typeof f === 'string' ? path.join(t.root, f) : f)));
  await p.waitForTimeout(wait || 2000);
}
/* A made-up signature on plain paper, drawn in the page and returned as a PNG file for the file input. */
async function signature(p) {
  const b64 = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 420;
    const x = c.getContext('2d');
    x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, 900, 420);
    for (let i = 0; i < 1800; i++) { x.fillStyle = 'rgba(120,110,90,' + (Math.random() * 0.05) + ')'; x.fillRect(Math.random() * 900, Math.random() * 420, 3, 3); }
    x.strokeStyle = '#1b2a6b'; x.lineWidth = 7; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(120, 250); x.bezierCurveTo(160, 90, 230, 90, 240, 250); x.bezierCurveTo(250, 330, 300, 150, 340, 230);
    x.bezierCurveTo(370, 290, 400, 170, 440, 220); x.bezierCurveTo(480, 270, 520, 150, 560, 215); x.bezierCurveTo(600, 280, 650, 160, 700, 205);
    x.bezierCurveTo(740, 240, 760, 215, 790, 190); x.stroke();
    x.lineWidth = 5; x.beginPath(); x.moveTo(150, 320); x.bezierCurveTo(350, 290, 550, 340, 780, 285); x.stroke();
    return c.toDataURL('image/png').split(',')[1];
  });
  return { name: 'signature-sample.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}
module.exports = { PHOTO, open, scroll, add, pick, signature };

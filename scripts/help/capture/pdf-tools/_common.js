/* Shared steps for the pdf-tools captures (files starting with "_" are not captures). */
'use strict';
const path = require('path');

const PHOTO = (n) => 'assets/photos/collage/' + n + '.jpg';
const CONTRACT = 'tests/fixtures/pdf-office/contract-v1.pdf';
const BUNDLE = (n) => 'tests/fixtures/pdf-office/bundle-' + n + '.pdf';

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
/* Shrinks the page a little so a tall card and its preview fit in one picture (shows the whole preview page). */
async function zoom(p, z) {
  await p.evaluate((k) => { document.body.style.zoom = String(k); }, z || 0.72);
  await p.waitForTimeout(500);
  await scroll(p, 70);
}
module.exports = { zoom, PHOTO, CONTRACT, BUNDLE, open, scroll, add, pick };

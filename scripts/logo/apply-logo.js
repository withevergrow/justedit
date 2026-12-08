'use strict';
/* The JustEdit mark (the j and its dot: docs/logo-options/20-justedit*.svg, made by docs/logo-options/build-justedit.js)
 * as the site's icon files and inline marks. Run: node scripts/logo/apply-logo.js, then node scripts/screenshots.js
 * --icons-only for the PNGs and og.jpg, python scripts/logo/shrink-icons.py to bring the PNGs to 256 colours, and the
 * usual build for the generated pages.
 *   assets/icons/icon.svg        small cut (browsers draw it at 16-32 px: the favicon)
 *   assets/icons/icon-large.svg  full mark, the source for the PNGs from 192 px up
 *   assets/icons/icon-dark.svg   full mark (the lit indigo tile holds on dark pages too)
 *   assets/icons/logo-2026.svg   full mark (footer and og scene)
 *   assets/icons/logo-mark.svg, logo-mark-light.svg  full mark (older names, rewritten only where present)
 *   assets/icons/maskable.svg    full-bleed tile, glyph at 0.8 inside the safe zone
 *   assets/icons/icon-tinted.svg flat black and white small cut, for OS tinting
 *   assets/icons/mark-mono.svg   the glyph alone in currentColor
 * Inline marks: every <svg> in the source files that still draws an older mark (the JustEdit L, either cut) is
 * replaced. Each place gets its own id prefix, so two marks on one page never share a gradient id (a hidden first copy
 * would blank the second). */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const SRC = path.join(ROOT, 'docs', 'logo-options');
const J = require(path.join(SRC, 'build-justedit.js'));
const MAIN = J.full();
const SMALL = J.small();
const OLD_MARKS = ['M176 140v196a40 40 0 0 0 40 40h156', 'M100 110Q100 92 118 92L190 92', 'M136 130Q136 112 154 112L206 112'];   /* the JustEdit L cuts */
const NEW_MARK = 'class="je-glyph"';                                                                                                 /* so a rerun refreshes */

function prefixIds(svg, p) {
  return svg.replace(/id="([\w-]+)"/g, 'id="' + p + '$1"').replace(/url\(#([\w-]+)\)/g, 'url(#' + p + '$1)');
}
/* inline: no xmlns, no title (the wrapper carries the label), aria-hidden, prefixed ids */
function inline(svg, p) {
  return prefixIds(svg, p).replace('<svg xmlns="http://www.w3.org/2000/svg" ', '<svg ').replace(/<title>[^<]*<\/title>/, '').replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
}

/* ---------- icon files ---------- */
function icons() {
  const dir = path.join(ROOT, 'assets', 'icons');
  const w = (n, s) => fs.writeFileSync(path.join(dir, n), s + '\n');
  fs.writeFileSync(path.join(SRC, '20-justedit.svg'), J.auto(MAIN) + '\n');
  fs.writeFileSync(path.join(SRC, '20-justedit-small.svg'), J.auto(SMALL) + '\n');
  w('icon.svg', J.auto(SMALL));                                    /* the favicon follows the system theme */
  const LIGHT = J.full('', 'light');
  for (const n of ['icon-large.svg', 'logo-2026.svg']) w(n, LIGHT);
  for (const n of ['logo-mark.svg', 'logo-mark-light.svg']) if (fs.existsSync(path.join(dir, n))) w(n, LIGHT);   /* older names, only where present */
  w('icon-dark.svg', J.full('', 'dark'));
  /* maskable: square full-bleed ink tile (no clip, no frame: launchers crop to their own shape), glyph at 0.8 */
  const defs = LIGHT.slice(LIGHT.indexOf('<defs>'), LIGHT.indexOf('</defs>') + 7);
  const glyph = LIGHT.slice(LIGHT.indexOf('<g class="je-glyph">'), LIGHT.lastIndexOf('</svg>'));
  w('maskable.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>JustEdit</title>' + defs +
    '<rect width="512" height="512" fill="' + J.INK + '"/><rect width="512" height="512" fill="url(#gb)"/><rect width="512" height="512" fill="url(#sheen)"/>' +
    '<g transform="translate(256 256) scale(0.8) translate(-256 -256)">' + glyph + '</g></svg>');
  /* tinted and mono: the small cut's shapes, flat */
  const dot = '<path d="' + J.DOT_SMALL + '"/>';
  w('icon-tinted.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>JustEdit</title><path d="' + J.TILE + '" fill="#000"/><path d="' + J.J_SMALL + '" fill="#fff"/><g fill="#fff" fill-opacity="0.7">' + dot + '</g></svg>');
  w('mark-mono.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>JustEdit</title><g fill="currentColor"><path d="' + J.J_SMALL + '"/>' + dot + '</g></svg>');
}

/* ---------- inline marks ---------- */
/* which cut and id prefix each place uses, decided by the markup just before the <svg> */
const PLACES = [
  { re: /class="lh-mark26"[^<]*$/, big: true, p: 'lefa-' },     /* shared footer, large brand */
  { re: /class="lh-fb-mark"[^<]*$/, big: false, p: 'lefb-' },   /* shared footer, bottom bar */
  { re: /pg-brand-logo"[^<]*<span class="le-mark"[^<]*$/, big: true, p: 'lepb-' },
  { re: /class="pg-app"[^<]*<span class="le-mark"[^<]*$/, big: true, p: 'lepa-' },
  { re: /lh-d-bar"[^<]*<span class="le-mark"[^<]*$/, big: false, p: 'lehd-' },
  { re: /hp-foot-top"[^<]*<a class="le-brand"[^>]*>\s*<span class="le-mark"[^<]*$/, big: false, p: 'lepf-' }
];
function pick(before, file) {
  for (const pl of PLACES) if (pl.re.test(before)) return pl;
  if (/le-studio\.js$/.test(file)) return { big: false, p: 'lest-' };
  if (/app\.js$/.test(file)) return { big: false, p: 'leap-' };
  return { big: false, p: 'lemk-' };
}
function swap(text, file) {
  let n = 0;
  const out = text.replace(/<svg\b[^>]*>(?:(?!<\/svg>)[\s\S])*?<\/svg>/g, (m, off) => {
    if (!OLD_MARKS.some((o) => m.includes(o)) && !m.includes(NEW_MARK)) return m;
    if (m.includes('xmlns=')) return m;   /* a standalone file, not an inline mark */
    const pl = pick(text.slice(Math.max(0, off - 400), off), file);
    n++;
    return inline(pl.big ? MAIN : SMALL, pl.p);
  });
  return { out, n };
}
function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^(\.|node_modules|dist|docs|secrets)/.test(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, acc);
    else if (/\.(html|js)$/.test(e.name) && !/^(sw\.js|apply-logo\.js)$/.test(e.name) && !/[\\/]tests[\\/]/.test(f)) acc.push(f);
  }
  return acc;
}

if (require.main === module) {
  icons();
  let files = 0, marks = 0;
  for (const f of walk(ROOT, [])) {
    const t = fs.readFileSync(f, 'utf8');
    if (!OLD_MARKS.some((o) => t.includes(o)) && !t.includes(NEW_MARK)) continue;
    const r = swap(t, f);
    if (r.n && r.out !== t) { fs.writeFileSync(f, r.out); files++; marks += r.n; }
  }
  console.log('Icons written. Inline marks replaced: ' + marks + ' in ' + files + ' files.');
}
module.exports = { inline, MAIN, SMALL };

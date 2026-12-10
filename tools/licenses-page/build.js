#!/usr/bin/env node
/* Generates /licenses/index.html ("Open-source licences") from assets/vendor/LICENSES.md.
 *   node tools/licenses-page/build.js
 * The camera RAW decoder (id "libraw") and the HEIC decoder (id "libheif") get their own clearly marked sections with the written source offer, written here by hand because their wording matters.
 * Everything else is the markdown file's headings, paragraphs and tables, so the page cannot drift from the list the repository keeps.
 * The section HTML made here is laid out by render.js (page-kit design: assets/css/legal.css, assets/js/le-legal.js). The
 * shared footer between the "site footer" markers is kept from the current page. The build stops if a LICENSES.md table row
 * is missing from the page, or if the #libraw section loses its licence links or written offer.
 */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const md = fs.readFileSync(path.join(root, 'assets/vendor/LICENSES.md'), 'utf8').split('\n');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  s = esc(s);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(https?:\/\/[^\s<)·|]+)/g, (u) => { const t = u.replace(/[.,;]+$/, ''); return '<a href="' + t + '" rel="noopener">' + t + '</a>' + u.slice(t.length); });
  return s;
}
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let html = '', i = 0, inRaw = false, open = false;
while (i < md.length) {
  const line = md[i];
  if (/^## /.test(line) || /^### /.test(line)) {
    const lvl = line.startsWith('### ') ? 3 : 2, text = line.replace(/^#+ /, '');
    const isRaw = /Camera RAW support/.test(text), isHeic = lvl === 2 && /HEIC photo support/.test(text), isLens = lvl === 2 && /lens correction database/.test(text);
    if (lvl === 2 && open) { html += '</section>\n'; open = false; inRaw = false; }
    if (lvl === 2) open = true;
    if (lvl === 2) html += '<section class="card' + (isRaw || isHeic || isLens ? ' raw-exception' : '') + '" id="' + (isRaw ? 'libraw' : isHeic ? 'libheif' : isLens ? 'lensfun' : slug(text)) + '">\n';
    html += '<h' + lvl + '>' + inline(text) + '</h' + lvl + '>\n';
    if (isLens) {
      html += '<p class="exception"><b>Owner-approved exception.</b> This optional data file is licensed under Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0), which is outside the permissive-only rule the rest of the site follows. It is data, not code: a lens-correction database that is downloaded only when you open a camera RAW file that does not carry its own lens corrections, and it can be removed from the storage manager at any time.</p>\n';
      html += '<h3 id="lensfun-source">Where to get the licence and the source</h3><ul>' +
        '<li>Licence text: <a href="../assets/models/lensfun/LICENSE-CC-BY-SA-3.0.txt">CC BY-SA 3.0</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noopener">https://creativecommons.org/licenses/by-sa/3.0/</a>).</li>' +
        '<li>Attribution: lens data from the lensfun project database, by the lensfun contributors, <a href="https://github.com/lensfun/lensfun" rel="noopener">https://github.com/lensfun/lensfun</a> (data/db, commit f6becae1fff2016dd4efeaef9373b4d43b995a4c).</li>' +
        '<li>Changes: converted to a compact JSON file; fisheye and other non-rectilinear lenses and lenses without calibration data removed; vignetting kept at the farthest focus distance. The adapted file, <code>assets/models/lensfun/lensfun-db.json</code>, is under the same licence, and <code>tools/lensfun/build-db.js</code> rebuilds it from lensfun\'s files.</li></ul>\n';
    }
    if (isHeic) {
      html += '<p class="exception"><b>Owner-approved exception.</b> This optional component is licensed under the GNU Lesser General Public License, version 3, which is outside the permissive-only rule the rest of the site follows. It is a separate download that is fetched only when you open an iPhone photo (HEIC) in a browser that cannot open it by itself (Safari never needs it), runs in its own Web Worker, and can be removed from the storage manager at any time.</p>\n';
      html += '<h3 id="libheif-source">Where to get the licence and the source</h3><ul>' +
        '<li>Licence texts: <a href="../assets/vendor/licenses/libheif-LICENSE.txt">GNU LGPL 3.0 (libheif)</a> and <a href="../assets/vendor/licenses/libde265-COPYING.txt">GNU LGPL 3.0 (libde265)</a>; each file also carries the GNU GPL 3.0 that the LGPL builds on.</li>' +
        '<li>Source of the module: libheif 1.23.5, unmodified, <a href="https://github.com/strukturag/libheif/tree/v1.23.5" rel="noopener">https://github.com/strukturag/libheif/tree/v1.23.5</a>, with libde265 1.0.15, unmodified, <a href="https://github.com/strukturag/libde265/releases/tag/v1.0.15" rel="noopener">https://github.com/strukturag/libde265/releases/tag/v1.0.15</a>, built by libheif\'s own Emscripten recipe. Versions, build steps and every SHA-256 are in <code>tools/heic-decoder/</code> of the JustEdit source.</li>' +
        '<li><b>Written offer.</b> The complete corresponding source of the HEIC photo support module is available to anyone who has received it, for at least three years from the day that version was last served. Ask at <a href="mailto:hello@withevergrow.com">hello@withevergrow.com</a>.</li>' +
        '<li><b>Replacing it.</b> The editor talks to the module only through a small message interface, so you (or a host that embeds JustEdit) can swap in your own build of libheif or another decoder. See <code>assets/vendor/heic-decoder/README.md</code>.</li></ul>\n';
    }
    if (isRaw) {
      inRaw = true;
      html += '<p class="exception"><b>Owner-approved exception.</b> This one optional component is licensed under the GNU Lesser General Public License, version 2.1, which is outside the permissive-only rule the rest of the site follows. It is a separate download that is fetched only when you open a camera RAW file, runs in its own Web Worker, and can be removed from the storage manager at any time.</p>\n';
      html += '<h3 id="libraw-source">Where to get the licence and the source</h3><ul>' +
        '<li>Licence text: <a href="../assets/vendor/licenses/libraw-LICENSE.LGPL.txt">GNU LGPL 2.1</a> (LibRaw is also offered under the <a href="../assets/vendor/licenses/libraw-LICENSE.CDDL.txt">CDDL 1.0</a>; JustEdit uses it under the LGPL), and LibRaw\'s <a href="../assets/vendor/licenses/libraw-COPYRIGHT.txt">copyright notices</a>.</li>' +
        '<li>Source of the module: LibRaw 0.22.2, unmodified, <a href="https://github.com/LibRaw/LibRaw/tree/0.22.2" rel="noopener">https://github.com/LibRaw/LibRaw/tree/0.22.2</a>, plus JustEdit\'s glue and build recipe in <code>tools/raw-decoder/</code> of the JustEdit source. Every source file and its SHA-256 is listed in <code>tools/raw-decoder/sources.json</code>.</li>' +
        '<li><b>Written offer.</b> The complete corresponding source of the Camera RAW support module is available to anyone who has received it, for at least three years from the day that version was last served. Ask at <a href="mailto:hello@withevergrow.com">hello@withevergrow.com</a>.</li>' +
        '<li><b>Replacing it.</b> The editor talks to the module only through a small message interface, so you (or a host that embeds JustEdit) can swap in your own build of LibRaw or another decoder. See <code>assets/vendor/raw-decoder/README.md</code>.</li></ul>\n';
    }
    i++; continue;
  }
  if (/^\|/.test(line)) {
    const rows = []; while (i < md.length && /^\|/.test(md[i])) { rows.push(md[i]); i++; }
    const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const head = cells(rows[0]), body = rows.slice(2).map(cells);
    html += '<div class="tbl"><table><thead><tr>' + head.map((h) => '<th>' + inline(h) + '</th>').join('') + '</tr></thead><tbody>' +
      body.map((r) => '<tr>' + r.map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>\n';
    continue;
  }
  if (/^# /.test(line) || !line.trim()) { i++; continue; }
  let para = line; i++; while (i < md.length && md[i].trim() && !/^(#|\|)/.test(md[i])) { para += ' ' + md[i]; i++; }
  html += '<p>' + inline(para) + '</p>\n';
}
if (open) html += '</section>\n';

/* Checks: every table row of LICENSES.md reaches the page, and the RAW section keeps its licence links and written offer. */
const mdRows = md.reduce((a, l, k) => {
  if (!/^\|/.test(l)) return a;
  const first = k === 0 || !/^\|/.test(md[k - 1]);
  const sep = /^\|[\s:|-]+\|?\s*$/.test(l);
  return a + (first || sep ? 0 : 1);
}, 0);

/* The shared footer (scripts/build-pages.js writes it between the markers) is kept from the current page. */
const FB = '<!-- BEGIN site footer -->', FE = '<!-- END site footer -->';
const outFile = path.join(root, 'licenses/index.html');
const prev = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n') : '';
const fa = prev.indexOf(FB), fz = prev.indexOf(FE);
const footer = fa >= 0 && fz > fa ? prev.slice(fa, fz + FE.length) :
  FB + '\n        <footer class="site-footer"><div class="container"><span>© 2026 JustEdit · Files stay on this device.</span><span><a href="../">All tools</a> · <a href="../about/">About &amp; privacy</a> · <a href="../llms.txt">llms.txt</a></span></div></footer>\n        ' + FE;

const out = require('./render').render(html, footer);
const page = out.html;
if (out.rowCount !== mdRows) throw new Error('LICENSES.md has ' + mdRows + ' table rows, the page has ' + out.rowCount);
const pageRows = (page.match(/<tr data-lic="/g) || []).length;
if (pageRows !== mdRows) throw new Error('rendered ' + pageRows + ' rows, expected ' + mdRows);
const raw = page.slice(page.indexOf('id="libraw"'));
if (page.indexOf('id="libraw"') < 0 || !/Written offer/.test(raw) || !/libraw-LICENSE\.LGPL\.txt/.test(raw) || !/github\.com\/LibRaw\/LibRaw/.test(raw)) throw new Error('#libraw section or its source offer is missing');
const heic = page.slice(page.indexOf('id="libheif"'));
if (page.indexOf('id="libheif"') < 0 || !/Written offer/.test(heic) || !/libheif-LICENSE\.txt/.test(heic) || !/libde265-COPYING\.txt/.test(heic) || !/github\.com\/strukturag\/libheif/.test(heic)) throw new Error('#libheif section or its source offer is missing');

fs.mkdirSync(path.join(root, 'licenses'), { recursive: true });
fs.writeFileSync(outFile, page);
console.log('licenses/index.html', page.length, 'bytes,', out.rowCount, 'rows');

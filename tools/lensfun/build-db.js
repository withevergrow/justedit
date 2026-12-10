#!/usr/bin/env node
'use strict';
/* Builds assets/models/lensfun/lensfun-db.json, the compact lens-correction database Expert mode downloads for a camera RAW
 * file that carries no correction data of its own (most Canon, Nikon and Pentax files).
 *
 *   node tools/lensfun/build-db.js <lensfun checkout or extracted archive> [commit id]
 *
 * Input: the XML files in <dir>/data/db of the lensfun project (https://github.com/lensfun/lensfun). The database is licensed
 * CC BY-SA 3.0 (lensfun's README, data/COPYING.CC_BY-SA_3.0); this compact form is an adaptation and keeps that licence, with
 * the attribution in the file itself and in assets/models/lensfun/README.md. The owner approved it on 10 December 2026 as an
 * optional, on-demand data file (third exception to the licence rule, after LibRaw and libheif). This script is our own code.
 *
 * What is kept: rectilinear lenses that have at least one calibration (distortion, TCA or vignetting), their mounts, crop
 * factor and aspect ratio; cameras (maker, model, mount, crop factor) for the mount check; mount compatibilities. Vignetting
 * keeps the calibration at the largest focus distance for each focal length and aperture. Everything else is dropped.
 *
 * Output format "justedit-lensfun 1" (read by LERawLens.lensfun in assets/js/raw/raw-lens.js):
 *   { format, licence, attribution, source, commit, built, mounts: { name: [compatible names] },
 *     cameras: [[maker, model, mount, crop, [aliases]]],
 *     lenses:  [[maker, model, [mounts], crop, aspect, dist, tca, vig, [aliases]]]
 *       dist: [[focal, 0 ptlens, a, b, c] | [focal, 1 poly3, k1] | [focal, 2 poly5, k1, k2]]
 *       tca:  [[focal, 0 linear, kr, kb] | [focal, 1 poly3, vr, vb, cr, cb, br, bb]]
 *       vig:  [[focal, aperture, k1, k2, k3]]   (model pa)
 *   }
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = process.argv[2];
if (!SRC) { console.error('Usage: node tools/lensfun/build-db.js <lensfun dir> [commit]'); process.exit(2); }
const DB = fs.existsSync(path.join(SRC, 'data', 'db')) ? path.join(SRC, 'data', 'db') : SRC;
const COMMIT = process.argv[3] || '';
const OUT = path.join(__dirname, '..', '..', 'assets', 'models', 'lensfun', 'lensfun-db.json');

const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
function blocks(xml, tag) { const re = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'), out = []; let m; while ((m = re.exec(xml))) out.push(m[1]); return out; }
function texts(xml, tag) { const re = new RegExp('<' + tag + '(\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'), out = []; let m; while ((m = re.exec(xml))) out.push({ attrs: attrs(m[1] || ''), text: unesc(m[2]) }); return out; }
function attrs(s) { const o = {}, re = /([\w-]+)\s*=\s*"([^"]*)"/g; let m; while ((m = re.exec(s))) o[m[1]] = unesc(m[2]); return o; }
function empties(xml, tag) { const re = new RegExp('<' + tag + '(\\s[^>]*?)/?>', 'g'), out = []; let m; while ((m = re.exec(xml))) out.push(attrs(m[1])); return out; }
const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : null; };
function aspectOf(s) { if (!s) return 1.5; const m = /^\s*([\d.]+)\s*:\s*([\d.]+)\s*$/.exec(s); const v = m ? parseFloat(m[1]) / parseFloat(m[2]) : parseFloat(s); return isFinite(v) && v > 0 ? +(v < 1 ? 1 / v : v).toFixed(4) : 1.5; }
/* the primary (untranslated) name, plus English aliases */
function names(block, tag) {
  const all = texts(block, tag), main = all.filter((t) => !t.attrs.lang)[0] || all[0];
  return { main: main ? main.text : '', alias: all.filter((t) => t !== main && (!t.attrs.lang || /^en/.test(t.attrs.lang))).map((t) => t.text).filter((t) => t && t !== (main && main.text)) };
}

const mounts = {}, cameras = [], lenses = [];
let skippedType = 0, skippedEmpty = 0;
for (const f of fs.readdirSync(DB).filter((x) => /\.xml$/i.test(x)).sort()) {
  const xml = stripComments(fs.readFileSync(path.join(DB, f), 'utf8'));
  for (const b of blocks(xml, 'mount')) {
    if (/<maker|<lens/.test(b)) continue;   /* a lens's <mount> element, not a mount definition */
    const n = texts(b, 'name')[0]; if (!n) continue;
    mounts[n.text] = Array.from(new Set((mounts[n.text] || []).concat(texts(b, 'compat').map((c) => c.text))));
  }
  for (const b of blocks(xml, 'camera')) {
    const mk = names(b, 'maker'), md = names(b, 'model'), mt = texts(b, 'mount')[0], cf = num((texts(b, 'cropfactor')[0] || {}).text);
    if (!md.main) continue;
    const row = [mk.main, md.main, mt ? mt.text : '', cf || 1];
    if (md.alias.length) row.push(md.alias);
    cameras.push(row);
  }
  for (const b of blocks(xml, 'lens')) {
    const type = (texts(b, 'type')[0] || {}).text;
    if (type && type.trim() !== 'rectilinear') { skippedType++; continue; }
    const mk = names(b, 'maker'), md = names(b, 'model');
    const mts = texts(b, 'mount').map((m) => m.text), cf = num((texts(b, 'cropfactor')[0] || {}).text) || 1, asp = aspectOf((texts(b, 'aspect-ratio')[0] || {}).text);
    const cal = blocks(b, 'calibration').join('\n');
    const dist = empties(cal, 'distortion').map((a) => {
      const fo = num(a.focal); if (fo == null) return null;
      if (a.model === 'ptlens') return [fo, 0, num(a.a) || 0, num(a.b) || 0, num(a.c) || 0];
      if (a.model === 'poly3') return [fo, 1, num(a.k1) || 0];
      if (a.model === 'poly5') return [fo, 2, num(a.k1) || 0, num(a.k2) || 0];
      return null;
    }).filter(Boolean).sort((x, y) => x[0] - y[0]);
    const tca = empties(cal, 'tca').map((a) => {
      const fo = num(a.focal); if (fo == null) return null;
      if (a.model === 'linear') return [fo, 0, a.kr != null ? num(a.kr) : 1, a.kb != null ? num(a.kb) : 1];
      if (a.model === 'poly3') return [fo, 1, a.vr != null ? num(a.vr) : 1, a.vb != null ? num(a.vb) : 1, num(a.cr) || 0, num(a.cb) || 0, num(a.br) || 0, num(a.bb) || 0];
      return null;
    }).filter(Boolean).sort((x, y) => x[0] - y[0]);
    /* vignetting: the farthest focus distance for each (focal, aperture) */
    const far = {};
    empties(cal, 'vignetting').forEach((a) => {
      if (a.model !== 'pa') return;
      const fo = num(a.focal), ap = num(a.aperture), di = num(a.distance) || 1000; if (fo == null || ap == null) return;
      const k = fo + '|' + ap; if (!far[k] || far[k].d < di) far[k] = { d: di, row: [fo, ap, num(a.k1) || 0, num(a.k2) || 0, num(a.k3) || 0] };
    });
    const vig = Object.keys(far).map((k) => far[k].row).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    if (!dist.length && !tca.length && !vig.length) { skippedEmpty++; continue; }
    const row = [mk.main, md.main, mts, cf, asp, dist, tca, vig];
    if (md.alias.length) row.push(md.alias);
    lenses.push(row);
  }
}

const db = {
  format: 'justedit-lensfun 1',
  licence: 'CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/)',
  attribution: 'Lens data from the lensfun project database (https://github.com/lensfun/lensfun), by the lensfun contributors, licensed CC BY-SA 3.0. Adapted by JustEdit: converted to this compact form, fisheye and other non-rectilinear lenses and uncalibrated lenses removed, vignetting kept at the farthest focus distance. This file is available under the same licence.',
  source: 'https://github.com/lensfun/lensfun/tree/' + (COMMIT || 'master') + '/data/db',
  commit: COMMIT,
  built: new Date().toISOString().slice(0, 10),
  mounts, cameras, lenses
};
const text = JSON.stringify(db);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, text);
const buf = Buffer.from(text), gz = require('zlib').gzipSync(buf, { level: 9 }).length;
console.log('lenses ' + lenses.length + ' (skipped ' + skippedType + ' non-rectilinear, ' + skippedEmpty + ' uncalibrated), cameras ' + cameras.length + ', mounts ' + Object.keys(mounts).length);
console.log('wrote ' + path.relative(process.cwd(), OUT) + ': ' + buf.length + ' bytes (gzip ' + gz + '), sha256 ' + crypto.createHash('sha256').update(buf).digest('hex'));

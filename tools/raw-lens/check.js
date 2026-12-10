#!/usr/bin/env node
/* Runs LERawLens.read() on every RAW sample and prints what it found, so the numbers can be checked by eye against
 * physical expectations (barrel at the wide end: dist(1) < 1; corner vignetting gain about 1.3-3x wide open; CA within
 * about +-0.1 %). Usage: node tools/raw-lens/check.js [file-or-folder ...]   (default: labs/raw/samples and its pixls/ folder)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const L = require(path.join(root, 'assets', 'js', 'raw', 'raw-lens.js'));
const EXT = /\.(arw|sr2|raf|rw2|orf|dng|cr3|cr2|nef|nrw|pef|srw|3fr|erf|iiq)$/i;

let targets = process.argv.slice(2);
if (!targets.length) targets = [path.join(root, 'labs', 'raw', 'samples', 'pixls'), path.join(root, 'labs', 'raw', 'samples')];
const files = [];
for (const t of targets) {
  if (!fs.existsSync(t)) continue;
  if (fs.statSync(t).isDirectory()) fs.readdirSync(t).sort().forEach((f) => { if (EXT.test(f) && fs.statSync(path.join(t, f)).isFile()) files.push(path.join(t, f)); });
  else files.push(t);
}
if (!files.length) { console.log('no samples found (they are git-ignored; see labs/raw/samples)'); process.exit(0); }

const f4 = (v) => (v == null ? '-' : v.toFixed(4));
const pct = (v) => (v == null ? '-' : ((v - 1) * 100 >= 0 ? '+' : '') + ((v - 1) * 100).toFixed(3) + '%');
const at = (a, r) => (a ? a[Math.round(r * 32)] : null);
let bad = 0;
for (const file of files) {
  const buf = fs.readFileSync(file);
  const t0 = process.hrtime.bigint();
  const m = L.read(buf);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const lens = m.lens ? [m.lens.make, m.lens.model, m.lens.spec ? '[' + m.lens.spec + ']' : null].filter(Boolean).join(' ') : '(no lens)';
  const exp = m.exposureTime ? (m.exposureTime < 1 ? '1/' + Math.round(1 / m.exposureTime) : m.exposureTime + '') + 's' : '-';
  console.log(`${path.basename(file)}  ${m.format}  ${m.make} | ${m.model}  (${ms.toFixed(1)} ms)`);
  console.log(`   lens: ${lens}`);
  console.log(`   focal ${m.focalLength || '-'}mm  focal35 ${m.focal35 || '-'}  crop ${m.crop || '-'}  f/${m.fNumber || '-'}  ${exp}  ISO ${m.iso || '-'}  orientation ${m.orientation}`);
  const p = m.profile;
  if (p) {
    console.log(`   profile ${p.source}: dist(0.5) ${f4(at(p.dist, 0.5))}  dist(1) ${f4(at(p.dist, 1))}  caR(1) ${pct(at(p.caR, 1))}  caB(1) ${pct(at(p.caB, 1))}  vig(1) ${f4(at(p.vig, 1))}  scale ${p.scale}`);
    for (const k of ['dist', 'caR', 'caB', 'vig']) {
      const a = p[k];
      if (a && (a.length !== 33 || a.some((v) => typeof v !== 'number' || !isFinite(v)))) { bad++; console.log(`   !! ${k} is not 33 finite numbers`); }
    }
    if (!(p.scale >= 1)) { bad++; console.log('   !! scale below 1'); }
  } else console.log('   profile: none');
  for (const w of m.warnings) console.log(`   warning: ${w}`);
}

/* the reader must survive garbage: truncated and bit-flipped copies of every sample head */
let fuzz = 0;
for (const file of files) {
  const fd = fs.openSync(file, 'r'), head = Buffer.alloc(Math.min(fs.fstatSync(fd).size, 400000));
  fs.readSync(fd, head, 0, head.length, 0); fs.closeSync(fd);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 60; i++) {
    const b = Buffer.from(head.subarray(0, i < 20 ? Math.floor(rnd() * head.length) : head.length));
    if (i >= 20) for (let k = 0; k < 40; k++) b[Math.floor(rnd() * Math.min(b.length, 60000))] = Math.floor(rnd() * 256);
    try {
      const m = L.read(b);
      const p = m.profile;
      if (p) for (const k of ['dist', 'caR', 'caB', 'vig']) if (p[k] && p[k].some((v) => !isFinite(v))) throw new Error('non-finite ' + k);
      fuzz++;
    } catch (e) { bad++; console.log(`   !! threw on damaged ${path.basename(file)}: ${e.message}`); }
  }
}
for (const junk of [null, undefined, 42, 'x', new ArrayBuffer(0), new Uint8Array(7), {}]) { try { L.read(junk); fuzz++; } catch (e) { bad++; console.log('   !! threw on junk input'); } }
console.log(`\n${files.length} files, ${fuzz} damaged inputs survived, ${bad} problems`);
process.exit(bad ? 1 : 0);

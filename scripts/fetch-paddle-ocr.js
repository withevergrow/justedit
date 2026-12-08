#!/usr/bin/env node
/* Downloads the PaddleOCR text-reader models (Apache-2.0, huggingface.co/PaddlePaddle) used by assets/js/le-ocr-paddle.js,
 * checks each file's sha256 and byte size against the table below (the same values as the catalogue in le-ocr-paddle.js),
 * keeps a shared copy in node_modules/.cache/justedit/ocr-models/ (found by walking up from the repo, so every git
 * worktree of the repo shares one download), and copies it into assets/models/ocr/paddle/<id>.onnx (git-ignored; uploaded
 * to S3 by scripts/deploy.sh). For each recogniser it also downloads inference.yml, reads its `character_dict` list and
 * writes assets/models/ocr/paddle/<id>.dict.txt: one entry per line, the exact characters, no blank (index 0 of the CTC
 * output) and no trailing space (the decoder appends the space itself, use_space_char). The dictionaries are committed.
 *
 *   node scripts/fetch-paddle-ocr.js                       # list
 *   node scripts/fetch-paddle-ocr.js ppocr6-small-det ...  # fetch by id
 *   node scripts/fetch-paddle-ocr.js small                 # a group: small | medium | scripts | all
 *   node scripts/fetch-paddle-ocr.js all
 *   node scripts/fetch-paddle-ocr.js --dicts               # (re)write the dictionaries only, print their sha256 and bytes
 *
 * Every URL is a Hugging Face resolve URL pinned to a commit (never `main`). Spec section 2:
 * docs/superpowers/specs/2026-11-23-paddle-ocr-editable-office-design.md.
 */
'use strict';
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'assets', 'models', 'ocr', 'paddle');

/* The first node_modules folder above the repo (a worktree lives inside the main checkout, so it finds the main one). */
function cacheDir() {
  if (process.env.LE_OCR_MODEL_CACHE) return path.resolve(process.env.LE_OCR_MODEL_CACHE);
  let d = ROOT;
  for (;;) {
    if (fs.existsSync(path.join(d, 'node_modules'))) return path.join(d, 'node_modules', '.cache', 'justedit', 'ocr-models');
    const up = path.dirname(d);
    if (up === d) return path.join(ROOT, 'node_modules', '.cache', 'justedit', 'ocr-models');
    d = up;
  }
}

const HF = 'https://huggingface.co/';
const MODELS = [
  { id: 'ppocr6-small-det', group: 'small', label: 'Line finder, standard', repo: 'PaddlePaddle/PP-OCRv6_small_det_onnx', commit: '28fe5895c24fd108c19eb3e8479f4ab385fbfc62', bytes: 9880512, sha256: 'd73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e' },
  { id: 'ppocr6-small-rec', group: 'small', label: 'Reader, standard (Latin, Chinese, Japanese)', repo: 'PaddlePaddle/PP-OCRv6_small_rec_onnx', commit: 'b8f84f0b80c529de40b4fbb3544b84fa7233a513', bytes: 21159378, sha256: '5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634', dict: true },
  { id: 'ppocr6-medium-det', group: 'medium', label: 'Line finder, high accuracy', repo: 'PaddlePaddle/PP-OCRv6_medium_det_onnx', commit: '61323801669c338b7891481ec7bac61ce31b576a', bytes: 62032837, sha256: 'eb13b44b25bb36f89528b68720af8a61d9cf381176107f465db1757b65d086e1' },
  { id: 'ppocr6-medium-rec', group: 'medium', label: 'Reader, high accuracy', repo: 'PaddlePaddle/PP-OCRv6_medium_rec_onnx', commit: '50c7eacafc52fa7bcf4194e8cd08e46f8558504b', bytes: 76554979, sha256: '9c09abf0957f7968c7586464b7397b84ad2387a0497a351af40e9acc71b673ba', dict: true },
  { id: 'ppocr5-devanagari-rec', group: 'scripts', label: 'Reader, Devanagari (Hindi, Marathi, Nepali)', repo: 'PaddlePaddle/devanagari_PP-OCRv5_mobile_rec_onnx', commit: '251aec19e36739540d35e2cc943f6aa7503b98e5', bytes: 7912311, sha256: 'cb789212ce96c69d3e74728ae4309d179281d68cb3945d0616b67cafab41c986', dict: true },
  { id: 'ppocr5-korean-rec', group: 'scripts', label: 'Reader, Korean', repo: 'PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx', commit: '5c6f574b8e2230adf4287b33e736d71b9fabd28e', bytes: 13418787, sha256: '92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08', dict: true },
  { id: 'ppocr5-arabic-rec', group: 'scripts', label: 'Reader, Arabic script', repo: 'PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx', commit: '14aaedcd75825982689ecf5cd64ab33ee083215a', bytes: 7998947, sha256: '799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110', dict: true },
  { id: 'ppocr-textline-ori', group: 'small', label: 'Upside-down line check', repo: 'PaddlePaddle/PP-LCNet_x0_25_textline_ori_onnx', commit: 'aea1f18d97338aaf84b463f90192f2820524a00a', bytes: 1019454, sha256: '94a6a0a0425f2b5f08b5df72086f2d72abe40f1d22f6d12d2cd83674f11f2ff3' }
];
const urlOf = (m, file) => HF + m.repo + '/resolve/' + m.commit + '/' + file;

function get(url, redirects, onData) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== 'https:') return reject(new Error('Refusing a non-https hop: ' + url));
    https.get(url, { headers: { 'User-Agent': 'justedit-fetch-paddle-ocr' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if ((redirects || 0) >= 5) return reject(new Error('Too many redirects'));
        return resolve(get(new URL(res.headers.location, url).href, (redirects || 0) + 1, onData));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode + ' for ' + url)); }
      const chunks = [];
      let n = 0;
      res.on('data', (c) => { chunks.push(c); n += c.length; if (onData) onData(n); });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    }).on('error', reject);
  });
}
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/* ---------- inference.yml -> dictionary lines ----------
   Only the shape PaddleX writes is read: `  character_dict:` followed by `  - <scalar>` items, each a plain, single-quoted
   ('' escapes a quote) or double-quoted (backslash escapes) YAML scalar. Anything else ends the list. */
function yamlScalar(s) {
  if (s[0] === "'") {
    if (s.length < 2 || s[s.length - 1] !== "'") throw new Error('Unterminated quoted entry: ' + s);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s[0] === '"') {
    if (s.length < 2 || s[s.length - 1] !== '"') throw new Error('Unterminated quoted entry: ' + s);
    const body = s.slice(1, -1), map = { '0': '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', ' ': ' ', '"': '"', '/': '/', '\\': '\\', N: '\u0085', _: '\u00a0', L: '\u2028', P: '\u2029' };
    let out = '';
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c !== '\\') { out += c; continue; }
      const k = body[++i];
      if (k === 'x' || k === 'u' || k === 'U') {
        const len = k === 'x' ? 2 : k === 'u' ? 4 : 8, hex = body.substr(i + 1, len);
        if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length !== len) throw new Error('Bad escape in ' + s);
        out += String.fromCodePoint(parseInt(hex, 16)); i += len;
      } else if (k in map) out += map[k];
      else throw new Error('Unknown escape \\' + k + ' in ' + s);
    }
    return out;
  }
  /* YAML trims only space and tab around a plain scalar: an ideographic space (U+3000) is an entry of its own. */
  return s.replace(/[ \t]+#.*$/, '').replace(/^[ \t]+|[ \t]+$/g, '');
}
function parseDict(yml) {
  const lines = yml.replace(/\r\n?/g, '\n').split('\n');
  const at = lines.findIndex((l) => /^[ \t]*character_dict:[ \t]*$/.test(l));
  if (at < 0) throw new Error('No character_dict in inference.yml');
  const indent = /^( *)/.exec(lines[at])[1].length, out = [];
  for (let i = at + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!/[^ \t]/.test(l)) continue;
    const m = /^( *)- (.*)$/.exec(l) || /^( *)-()$/.exec(l);
    if (!m || m[1].length < indent) break;
    out.push(yamlScalar(m[2]));
  }
  return out;
}

function writeDict(m, yml) {
  const list = parseDict(yml.toString('utf8'));
  if (list.length < 50) throw new Error(m.id + ': dictionary has only ' + list.length + ' entries');
  list.forEach((ch, i) => { if (!ch.length || /[\n\r]/.test(ch)) throw new Error(m.id + ': entry ' + i + ' is empty or has a line break'); });
  const buf = Buffer.from(list.join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(DEST, m.id + '.dict.txt'), buf);
  return { entries: list.length, bytes: buf.length, sha256: sha(buf) };
}

async function fetchCached(cache, m, file, name, expect) {
  const p = path.join(cache, name);
  if (fs.existsSync(p)) {
    const b = fs.readFileSync(p);
    if (!expect || (b.length === expect.bytes && sha(b) === expect.sha256)) return { buf: b, cached: true };
    console.log('  stored copy of ' + name + ' does not match, downloading again');
  }
  let last = 0;
  const buf = await get(urlOf(m, file), 0, expect ? (n) => { if (n - last > 4 * 1048576) { last = n; process.stdout.write('.'); } } : null);
  if (expect) {
    if (buf.length !== expect.bytes) throw new Error(m.id + ': ' + buf.length + ' bytes, the table says ' + expect.bytes);
    const h = sha(buf);
    if (h !== expect.sha256) throw new Error(m.id + ': sha256 ' + h + ' does not match the table');
  }
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(p + '.part', buf);
  fs.renameSync(p + '.part', p);
  return { buf, cached: false };
}

async function main() {
  const args = process.argv.slice(2);
  const dictsOnly = args.includes('--dicts');
  const want = args.filter((a) => !a.startsWith('--'));
  const cache = cacheDir();
  if (!want.length && !dictsOnly) {
    console.log('PaddleOCR models (Apache-2.0), shared copy in ' + cache + ':');
    MODELS.forEach((m) => {
      const have = fs.existsSync(path.join(DEST, m.id + '.onnx'));
      console.log('  ' + m.id.padEnd(24) + m.group.padEnd(9) + (m.bytes / 1048576).toFixed(1).padStart(6) + ' MB  ' + (have ? 'present ' : '        ') + m.label);
    });
    console.log('\nUsage: node scripts/fetch-paddle-ocr.js <id ...> | small | medium | scripts | all   [--dicts]');
    return;
  }
  const pick = dictsOnly && !want.length ? MODELS.filter((m) => m.dict) :
    MODELS.filter((m) => want.includes('all') || want.includes(m.id) || want.includes(m.group));
  if (!pick.length) throw new Error('No model matches: ' + want.join(', '));
  fs.mkdirSync(DEST, { recursive: true });
  const dicts = [];
  for (const m of pick) {
    if (!dictsOnly) {
      process.stdout.write(m.id + ' ');
      const r = await fetchCached(cache, m, 'inference.onnx', m.id + '.onnx', m);
      fs.copyFileSync(path.join(cache, m.id + '.onnx'), path.join(DEST, m.id + '.onnx'));
      console.log(' ' + r.buf.length + ' bytes, sha256 ok' + (r.cached ? ' (shared copy)' : ''));
    }
    if (m.dict) {
      const y = await fetchCached(cache, m, 'inference.yml', m.id + '.inference.yml', null);
      const d = writeDict(m, y.buf);
      dicts.push(Object.assign({ id: m.id }, d));
    }
  }
  if (dicts.length) {
    console.log('\nDictionaries (assets/models/ocr/paddle/<id>.dict.txt, committed; catalogue values for le-ocr-paddle.js):');
    dicts.forEach((d) => console.log('  ' + d.id.padEnd(24) + String(d.entries).padStart(6) + ' entries  bytes: ' + d.bytes + ', sha256: \'' + d.sha256 + '\''));
  }
}

if (require.main === module) main().catch((e) => { console.error('\n' + e.message); process.exit(1); });

module.exports = { MODELS, parseDict, yamlScalar };

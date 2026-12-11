#!/usr/bin/env node
/* The compressed copies of the AI engine (docs/DEPLOY.md, "The compressed AI engine"). Needs no packages.
 *
 *   node scripts/engine-files.js build            makes assets/engine/*.wasm (Brotli 11) and says what le-ai-engine.js must hold
 *   node scripts/engine-files.js check            the copies decode to the engine files, and le-ai-engine.js names them rightly
 *   node scripts/engine-files.js list             the copies' paths, one a line
 *   node scripts/engine-files.js verify <origin>  asks a live site for each copy: headers, length and SHA-256 of what arrives
 *
 * A copy's name holds the first 16 digits of the SHA-256 of what it decodes to, so it never changes under one name.
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), https = require('https'), http = require('http');
const ROOT = path.join(__dirname, '..');
const SHORT = { 'assets/vendor/ort/ort-wasm-simd-threaded.wasm': 'ort', 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm': 'ort-webgpu' };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const read = (f) => fs.readFileSync(path.join(ROOT, f));
const table = () => require('../assets/js/le-ai-engine.js').FILES;

function build() {
  for (const full of Object.keys(SHORT)) {
    const raw = read(full), hash = sha(raw), copy = 'assets/engine/' + SHORT[full] + '-' + hash.slice(0, 16) + '.wasm';
    const C = zlib.constants;
    const br = zlib.brotliCompressSync(raw, { params: { [C.BROTLI_PARAM_QUALITY]: 11, [C.BROTLI_PARAM_LGWIN]: 24, [C.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    fs.mkdirSync(path.join(ROOT, 'assets/engine'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, copy), br);
    console.log("    '" + full + "': { copy: '" + copy + "', bytes: " + raw.length + ', packed: ' + br.length + ", sha256: '" + hash + "' }");
  }
}
/* → the problems, none when all is well */
function check() {
  const out = [];
  for (const [full, f] of Object.entries(table())) {
    const raw = read(full);
    if (raw.length !== f.bytes || sha(raw) !== f.sha256) out.push(full + ' is not the file le-ai-engine.js describes');
    if (!f.copy.includes(f.sha256.slice(0, 16))) out.push(f.copy + ': the name does not hold its hash');
    let br;
    try { br = read(f.copy); } catch (e) { out.push(f.copy + ' is missing (node scripts/engine-files.js build)'); continue; }
    if (br.length !== f.packed) out.push(f.copy + ' has ' + br.length + ' bytes, le-ai-engine.js says ' + f.packed);
    try { if (sha(zlib.brotliDecompressSync(br)) !== f.sha256) out.push(f.copy + ' does not decode to ' + full); } catch (e) { out.push(f.copy + ' is not Brotli: ' + e.message); }
  }
  return out;
}
function get(url) {
  return new Promise((resolve, reject) => {
    const req = (url.startsWith('http:') ? http : https).get(url, { headers: { 'Accept-Encoding': 'gzip, deflate, br', 'User-Agent': 'justedit-deploy-check' } }, (res) => {
      const parts = [];
      res.on('data', (c) => parts.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) })); res.on('error', reject);
    });
    req.setTimeout(60000, () => req.destroy(new Error('no answer')));
    req.on('error', reject);
  });
}
async function verify(origin) {
  const out = [];
  for (const f of Object.values(table())) {
    const url = origin.replace(/\/+$/, '') + '/' + f.copy;
    try {
      const r = await get(url), h = r.headers, at = f.copy + ': ';
      if (r.status !== 200) { out.push(at + 'HTTP ' + r.status); continue; }
      if (h['content-encoding'] !== 'br') out.push(at + 'Content-Encoding is ' + (h['content-encoding'] || 'missing') + ', not br');
      if (!/^application\/wasm\b/.test(h['content-type'] || '')) out.push(at + 'Content-Type is ' + h['content-type']);
      if (!/max-age=31536000/.test(h['cache-control'] || '') || !/immutable/.test(h['cache-control'] || '')) out.push(at + 'Cache-Control is ' + h['cache-control']);
      if (r.body.length !== f.packed) out.push(at + r.body.length + ' bytes arrived, not ' + f.packed);
      const body = zlib.brotliDecompressSync(r.body);
      if (body.length !== f.bytes || sha(body) !== f.sha256) out.push(at + 'what arrives is not the engine');
      else console.log('   ' + url + ' ok (' + r.body.length + ' bytes, decodes to ' + f.bytes + ', SHA-256 right)');
    } catch (e) { out.push(f.copy + ': ' + e.message); }
  }
  return out;
}
async function main() {
  const [cmd, a] = process.argv.slice(2);
  if (cmd === 'build') return build();
  if (cmd === 'list') return Object.values(table()).forEach((f) => console.log(f.copy));
  if (cmd !== 'check' && !(cmd === 'verify' && a)) { console.error('Usage: engine-files.js build | check | list | verify <origin>'); process.exit(2); }
  const bad = cmd === 'check' ? check() : await verify(a);
  if (bad.length) { console.error(bad.map((x) => 'AI engine: ' + x).join('\n')); process.exit(1); }
  console.log('AI engine copies: ' + cmd + ' passed.');
}
if (require.main === module) main();
module.exports = { check, verify, table };

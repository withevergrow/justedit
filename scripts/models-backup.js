#!/usr/bin/env node
/* Backup copies of the on-demand AI models, for the last-resort source https://<domain>/models/<sha256>/<file>.
 *
 *   node scripts/models-backup.js [--dry-run] [--only <id|smallest>] [--out <dir>] [--bucket <name>] [--target site|agents]
 *
 * Reads the model catalogues in assets/js (entries with sha256 + bytes + https sources; read only), then for each model:
 *   1. uses the repo copy at its `path` if present and its hash matches, otherwise
 *   2. downloads it from its own catalogue URLs in order (Hugging Face first, then GitHub), resuming a .part file,
 *      refusing any redirect hop that is not https on an allowed host, and never reading past `bytes`;
 *   3. checks byte size and SHA-256, and stores it at dist/models-backup/models/<sha256>/<file name>.
 * Writes dist/models-backup/models/manifest.json and prints the `aws s3 sync` command. It never uploads anything.
 * Content-addressed folders mean a file name never changes content, so the copies are cached for a year, immutable. */
'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const DRY = args.includes('--dry-run');
const NO_LOCAL = args.includes('--no-local'); /* always download, even when the repo has a copy */
const ONLY = opt('--only');
const OUT = path.resolve(opt('--out') || path.join(ROOT, 'dist', 'models-backup'));
const TARGET = opt('--target') || 'site'; /* agents: the backups live on agents.justedit.io (docs/DEPLOY.md section 11) */
const BUCKET = opt('--bucket') || (TARGET === 'agents' ? '<agents-bucket>' : '<bucket>');
const ALLOWED = ['huggingface.co', 'hf.co', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
const hostOk = (h) => ALLOWED.some((a) => h === a || h.endsWith('.' + a));

/* ---- catalogue scan ---- */
function scanCatalogues() {
  const { MODEL_CATALOGUES, scanModelCatalogue, validateModelEntries } = require('./build.js');
  const entries = new Map();
  for (const catalogue of MODEL_CATALOGUES) {
    const source = fs.readFileSync(path.join(ROOT, catalogue), 'utf8');
    for (const entry of scanModelCatalogue(catalogue, source)) {
      const sources = entry.sources.map(({ url }) => url)
        .filter((url) => url.startsWith('https://') && hostOk(new URL(url).hostname));
      if (!sources.length) continue;
      validateModelEntries([entry]);
      const file = path.posix.basename(entry.key);
      const id = file.replace(/.onnx$/, '');
      entries.set(entry.sha256 + '/' + file, {
        id, file, sources, sha256: entry.sha256, bytes: entry.bytes, repoPath: entry.key, catalogue
      });
    }
  }
  return [...entries.values()].sort((a, b) => a.bytes - b.bytes);
}

/* ---- download with resume, redirect checks and a hard byte cap ---- */
function sha256File(p) {
  return new Promise((res, rej) => { const h = crypto.createHash('sha256'); fs.createReadStream(p).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
}
function get(url, start, hops) {
  return new Promise((res, rej) => {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !hostOk(u.hostname)) return rej(new Error('refused host ' + u.hostname));
    const headers = { 'user-agent': 'justedit-models-backup' };
    if (start) headers.range = 'bytes=' + start + '-';
    https.get(u, { headers }, (r) => {
      if ([301, 302, 303, 307, 308].includes(r.statusCode)) {
        r.resume();
        if (hops >= 5) return rej(new Error('too many redirects'));
        return res(get(new URL(r.headers.location, u).href, start, hops + 1));
      }
      res(r);
    }).on('error', rej);
  });
}
async function download(entry, url, dest) {
  const part = dest + '.part';
  let have = fs.existsSync(part) ? fs.lstatSync(part).size : 0;
  if (have >= entry.bytes) { fs.unlinkSync(part); have = 0; }
  const r = await get(url, have, 0);
  if (have && r.statusCode === 206) {
    const cr = String(r.headers['content-range'] || '');
    if (!cr.startsWith('bytes ' + have + '-')) { r.resume(); fs.unlinkSync(part); return download(entry, url, dest); }
  } else if (r.statusCode === 200) { have = 0; }
  else { r.resume(); throw new Error('HTTP ' + r.statusCode); }
  const limit = new Transform({
    transform(chunk, encoding, done) {
      have += chunk.length;
      if (have > entry.bytes) return done(new Error('more bytes than the catalogue says'));
      done(null, chunk);
    }
  });
  await pipeline(r, limit, fs.createWriteStream(part, { flags: have ? 'a' : 'w', mode: 0o600 }));
}
async function fetchOne(entry) {
  const dir = path.join(OUT, 'models', entry.sha256);
  const dest = path.join(dir, entry.file);
  if (fs.existsSync(dest) && fs.statSync(dest).size === entry.bytes && (await sha256File(dest)) === entry.sha256) return 'already backed up';
  fs.mkdirSync(dir, { recursive: true });
  const local = entry.repoPath && path.join(ROOT, entry.repoPath);
  if (!NO_LOCAL && local && fs.existsSync(local) && fs.statSync(local).size === entry.bytes && (await sha256File(local)) === entry.sha256) {
    fs.copyFileSync(local, dest); return 'copied from the repo';
  }
  for (const url of entry.sources) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await download(entry, url, dest);
        const part = dest + '.part';
        const size = fs.statSync(part).size;
        const sha = await sha256File(part);
        if (size === entry.bytes && sha === entry.sha256) { fs.renameSync(part, dest); return 'downloaded from ' + new URL(url).hostname; }
        fs.unlinkSync(part); /* resumed bytes may be spliced: retry once from zero */
        console.warn('  hash or size mismatch from ' + new URL(url).hostname + ', retrying from zero');
      } catch (e) { console.warn('  ' + new URL(url).hostname + ': ' + e.message); break; }
    }
  }
  throw new Error('no source gave the pinned file for ' + entry.id);
}

(async () => {
  let list = scanCatalogues();
  if (ONLY === 'smallest') list = list.slice(0, 1);
  else if (ONLY) list = list.filter((e) => e.id === ONLY || e.sha256.startsWith(ONLY));
  console.log((DRY ? 'Dry run. ' : '') + list.length + ' model(s), ' + (list.reduce((s, e) => s + e.bytes, 0) / 1e6).toFixed(1) + ' MB -> ' + OUT);
  const manifest = { generated: new Date().toISOString(), urlScheme: TARGET === 'agents' ? 'https://agents.justedit.io/models/<sha256>/<file>' : 'https://justedit.io/models/<sha256>/<file>', models: [] };
  let failed = 0;
  for (const e of list) {
    const key = 'models/' + e.sha256 + '/' + e.file;
    console.log('- ' + e.id + '  ' + (e.bytes / 1e6).toFixed(1) + ' MB  ' + key + '  (' + e.catalogue + ')');
    if (DRY) { e.sources.forEach((u) => console.log('    source ' + u)); continue; }
    try { console.log('    ' + (await fetchOne(e))); manifest.models.push({ id: e.id, key, sha256: e.sha256, bytes: e.bytes, sources: e.sources, catalogue: e.catalogue }); }
    catch (err) { failed++; console.error('    FAILED: ' + err.message); }
  }
  if (!DRY && !failed) {
    const mf = path.join(OUT, 'models', 'manifest.json');
    let prev = { models: [] };
    try { prev = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) { /* first run */ }
    const merged = new Map(ONLY ? prev.models.map((m) => [m.key, m]) : []);
    manifest.models.forEach((m) => merged.set(m.key, m));
    manifest.models = [...merged.values()];
    fs.mkdirSync(path.dirname(mf), { recursive: true });
    fs.writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n');
  }
  if (failed) { console.error('Backup incomplete. Retry before uploading.'); process.exitCode = 1; return; }
  console.log('\nUpload later (not run by this script):');
  console.log('  aws s3 sync "' + path.join(OUT, 'models').replace(/\\/g, '/') + '" s3://' + BUCKET + '/models/ --exclude "*.part" --exclude "manifest.json" \\\n' +
    '    --cache-control "public, max-age=31536000, immutable" --content-type application/octet-stream --size-only');
  console.log('  aws s3 cp "' + path.join(OUT, 'models', 'manifest.json').replace(/\\/g, '/') + '" s3://' + BUCKET + '/models/manifest.json --cache-control "public, max-age=300" --content-type application/json');
  if (TARGET === 'agents') console.log('  Served at https://agents.justedit.io/models/<sha256>/<file> (last fallback after Hugging Face and GitHub).');
  console.log('  (or: scripts/deploy.sh --target agents --models --apply ...)');
  process.exit(failed ? 1 : 0);
})();

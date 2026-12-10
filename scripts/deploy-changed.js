#!/usr/bin/env node
/* What a deploy really has to upload. Used by scripts/deploy.sh; needs no packages.
 *
 * deploy.sh uploads in about 55 passes (one per cache class and type). With `aws s3 sync` each pass lists the whole
 * bucket and walks the whole checkout again. Here the bucket is listed once, every local file is compared once, and each
 * pass then uploads only its changed files, with the same filters and headers, in the same order.
 *
 *   node scripts/deploy-changed.js compare <bucket-list.json> <changed.json>
 *        bucket-list.json: aws s3api list-objects-v2 --query 'Contents[].[Key,Size,ETag,LastModified]' --output json
 *        Writes the changed files (missing from the bucket, or different there) and prints a line about them.
 *   node scripts/deploy-changed.js stage <changed.json> <folder> [aws s3 filter arguments...]
 *        Puts the changed files these --exclude/--include filters select into <folder> (hard links), marks them as taken
 *        so a later pass does not upload them again with other headers (as sync would not), and prints how many.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const SKIP = new Set(['.git', 'node_modules']);          /* never deployed, and large; deploy.sh's NEVER list does the rest */

function walk(dir, rel, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isSymbolicLink()) continue;                    /* --no-follow-symlinks */
    if (e.isDirectory()) { if (!(SKIP.has(e.name) && !rel)) walk(path.join(dir, e.name), r, out); }
    else if (e.isFile()) out.push(r);
  }
  return out;
}
function md5(file) {
  const h = crypto.createHash('md5'), fd = fs.openSync(file, 'r'), buf = Buffer.alloc(1 << 20);
  try { for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}
/* Is the copy in the bucket the same file? Sync's own rule first: the same size, and not newer here. A file that is newer
   here (a fresh checkout makes every file look new) is then compared by content: a plain upload's ETag is the MD5 of its
   bytes. A multipart upload's is not, so that one counts as changed, as it does for sync. */
function same(file, obj) {
  const st = fs.statSync(file);
  if (st.size !== obj.size) return false;
  if (st.mtimeMs <= Date.parse(obj.modified)) return true;
  return /^[0-9a-f]{32}$/.test(obj.etag) && md5(file) === obj.etag;
}
function changedFiles(list, root) {
  const have = new Map((list || []).map((o) => [o[0], { size: Number(o[1]), etag: String(o[2]).replace(/"/g, ''), modified: o[3] }]));
  return walk(root || ROOT, '', []).filter((f) => { const o = have.get(f); return !o || !same(path.join(root || ROOT, f), o); });
}

/* The AWS CLI's filters: shell patterns where * also matches /, read left to right, the last match wins. */
function toRe(p) {
  let s = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*') s += '[\\s\\S]*';
    else if (c === '?') s += '[\\s\\S]';
    else if (c === '[') {
      const end = p.indexOf(']', i + 2);
      if (end < 0) { s += '\\['; continue; }
      s += '[' + p.slice(i + 1, end).replace(/\\/g, '\\\\').replace(/^!/, '^') + ']'; i = end;
    } else s += c.replace(/[.+^${}()|\\\]]/g, '\\$&');
  }
  return new RegExp('^' + s + '$');
}
function filters(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) if (args[i] === '--exclude' || args[i] === '--include') out.push({ keep: args[i] === '--include', re: toRe(args[++i]) });
  return out;
}
function selected(file, fs_) { let keep = true; for (const f of fs_) if (f.re.test(file)) keep = f.keep; return keep; }

function main() {
  const [cmd, a, b, ...rest] = process.argv.slice(2);
  if (cmd === 'compare') {
    const list = JSON.parse(fs.readFileSync(a, 'utf8') || '[]');
    if (!Array.isArray(list)) throw new Error('The bucket list is not a list.');
    const files = changedFiles(list);
    fs.writeFileSync(b, JSON.stringify({ files: files, done: [] }));
    console.log('   ' + list.length + ' files in the bucket; ' + files.length + ' local files are new or different (some are never uploaded).');
  } else if (cmd === 'stage') {
    const state = JSON.parse(fs.readFileSync(a, 'utf8')), done = new Set(state.done), fl = filters(rest);
    const pick = state.files.filter((f) => !done.has(f) && selected(f, fl));
    fs.rmSync(b, { recursive: true, force: true });
    for (const f of pick) {
      const to = path.join(b, f), from = path.join(ROOT, f);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      try { fs.linkSync(from, to); } catch (e) { fs.copyFileSync(from, to); }
      state.done.push(f);
    }
    fs.writeFileSync(a, JSON.stringify(state));
    console.log(pick.length);
  } else { console.error('Usage: deploy-changed.js compare|stage (see the top of this file)'); process.exit(2); }
}
if (require.main === module) main();
module.exports = { changedFiles, filters, selected, toRe };

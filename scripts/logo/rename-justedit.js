'use strict';
/* The 2026 rename: LocalEditor is now JustEdit, at justedit.io. Rewrites the tracked text files (and any untracked
 * ones passed on the command line) in place; safe to run again, so other branches can run it after they merge.
 *   Local<span>Editor</span>   ->  justedit<span></span>   the wordmark markup (app.css .le-wordmark: the span is the dot)
 *   localeditor.net (any host) ->  justedit.io
 *   LocalEditor                ->  JustEdit                 the name in prose, titles, metadata
 * Left alone on purpose: lower-case "localeditor" identifiers (file formats such as "localeditor-design", the
 * IndexedDB and cache names, the npm package and MCP server name, storage keys). Saved designs, recipes and offline data
 * keep working because those never change. Generated files (sw.js, sitemap.xml, packs.json) come from the build.
 * Run: node scripts/logo/rename-justedit.js [extra files...] */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');

const TEXT = /(\.(html?|js|mjs|cjs|css|json|md|mdc|txt|xml|webmanifest|svg|ya?ml|toml|sh|ps1|py|csv|tsv|njk|hbs|leworkflow|cpp|c|h)|(^|\/)(LICENSE|NOTICE|README|AUTHORS)[^/.]*)$/i;
const SKIP = /^(sw\.js|sitemap\.xml|assets\/data\/packs\.json|assets\/data\/models\.json|\.claude\/|secrets\/|node_modules\/|scripts\/logo\/rename-justedit\.js$)/;

function rename(t) {
  return t
    .replace(/Local<span>Editor<\/span>/g, 'justedit<span></span>')
    .replace(/localeditor\.net/gi, 'justedit.io')
    .replace(/LocalEditor/g, 'JustEdit');
}

if (require.main === module) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString().split('\0').filter(Boolean);
  const files = tracked.concat(process.argv.slice(2)).filter((f) => TEXT.test(f) && !SKIP.test(f.replace(/\\/g, '/')));
  let changed = 0;
  for (const f of files) {
    const p = path.join(ROOT, f);
    let t;
    try { t = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
    const out = rename(t);
    if (out !== t) { fs.writeFileSync(p, out); changed++; }
  }
  console.log('Renamed in ' + changed + ' files.');
}
module.exports = { rename };

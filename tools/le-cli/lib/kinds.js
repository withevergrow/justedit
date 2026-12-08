'use strict';
/* The file gate (assets/js/le-files.js) from the app files, so the tab, the engine and Node share one table of names and
   format ids, plus what only the command line needs: names for new files and the id an edited file keeps. */
const fs = require('fs');
const path = require('path');
const { siteRoot } = require('./static-server');

const files = require(path.join(siteRoot(), 'assets', 'js', 'le-files.js'));
const DESIGN = [files.KINDS.design.ext].concat(files.KINDS.design.old);

const isKind = (file, kind) => { const k = files.kindOfName(path.basename(String(file))); return !!k && k.kind === kind; };
/* poster.jedesign.json, poster.ledesign.json and poster.json → poster (a path keeps its folder). */
function stem(file) {
  const s = String(file), low = s.toLowerCase(), ext = DESIGN.concat('.json').find((x) => low.endsWith(x));
  return ext ? s.slice(0, -ext.length) : s;
}
/* The path of a new design: "poster" becomes poster.jedesign.json; a name that says .json is the caller's choice. */
function newName(file) {
  if (typeof file !== 'string' || !file.trim() || /\.json$/i.test(file) || /[\\/]$/.test(file)) return file;
  return file + files.KINDS.design.ext;
}
/* A design that came with the app, by its short name (or its file name, old or new) → path | null. */
function example(name) {
  const n = stem(name);
  if (!/^[\w-]+$/.test(n)) return null;
  const f = path.join(siteRoot(), 'examples', 'designs', n + files.KINDS.design.ext);
  return fs.existsSync(f) ? f : null;
}
/* The old and the new "format" id mean the same, and a file that is edited keeps the one it has: the design's own and
   an inline brand's. like: the text the file had; null for a new file, which always gets the new ids.
   Inside a JSON string every quote is escaped, so this only ever finds real keys. */
const ID = /"format"(\s*:\s*)"([\w.-]+)"/g;
function keepIds(text, like) {
  const old = {};
  if (like != null) for (const m of String(like).matchAll(ID)) { const k = files.kindOfId(m[2]); if (k && !(k.kind in old)) old[k.kind] = k.legacy; }
  return String(text).replace(ID, (all, colon, id) => {
    const k = files.kindOfId(id);
    return k ? '"format"' + colon + '"' + files.idForWrite(k.kind, !!old[k.kind]) + '"' : all;
  });
}

module.exports = { files, isKind, stem, newName, example, keepIds };

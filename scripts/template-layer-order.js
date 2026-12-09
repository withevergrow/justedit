/* Keeps template words clickable: a decoration (graphic, sticker, icon, shape, drawing) that sits on top of a text layer
   and covers a large part of the page or of that text goes directly below the lowest text it covers.

   The rule, per template page (layers are bottom first, the last one is on top):
     a decoration D is moved when it is above a text layer T whose box it overlaps, and either
       D covers 35% of the page or more, or
       the overlap covers 30% of T's box or more.
     D goes directly below the lowest such T (decorations moved together keep their order). It never goes below a photo
     it overlaps (a frame over a photo stays above the photo, below the words): words under that photo stay under the
     decoration, and --write lists them.
   Small touches on a word (a sprig on a letter, a sparkle) stay where they are: they cover little of the text, and the
   studio's click rule (le-objects.js, hitTest) picks the words under a large decoration anyway.

   KEEP lists layers the rule leaves alone, with the reason (the move changed how the template looks).

   Run:
     node scripts/template-layer-order.js --check    list pages that break the rule (exit 1 if any)
     node scripts/template-layer-order.js --write    move the layers in gallery/t/*.json, update index.json revs and the catalog
   scripts/build-design-templates.js applies the same rule when it writes the templates. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const GALLERY = path.join(ROOT, 'assets/data/templates/gallery');
const PAGE_SHARE = 0.35;
const TEXT_SHARE = 0.30;
const DECOR = { svg: 1, shape: 1, icon: 1, path: 1 };

/* template id -> layer ids the rule leaves in place (see the note at the top). */
const KEEP = {
  /* An opaque footer band hides a row of words in these layouts; moving it would show dark words on the dark band.
     The layout needs fixing in its source (scripts/design-templates/) instead. */
  'lt-open-house': ['band'],
  'tr-move-out-clean-flyer': ['foot-bg']
};

function box(l) {
  const w = Number(l.w) || 0, h = Number(l.h) || 0, x = Number(l.x) || 0, y = Number(l.y) || 0;
  const r = ((Number(l.rotation) || 0) % 360) * Math.PI / 180;
  if (!r) return { x0: x, y0: y, x1: x + w, y1: y + h };
  const cx = x + w / 2, cy = y + h / 2, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const hw = (w * c + h * s) / 2, hh = (w * s + h * c) / 2;
  return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
}
function area(b) { return Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0); }
function overlap(a, b) { return area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }); }
function shown(l) { return l && l.visible !== false && !l.hidden; }
function isDecor(l) { return shown(l) && DECOR[l.type] === 1; }

/* The decorations on a page that break the rule: [{ id, index, target, texts, why }] (target: index to move below). */
function findBlockers(page, keep) {
  const layers = page.layers || [];
  const pageArea = (Number(page.width) || 1) * (Number(page.height) || 1);
  const out = [];
  layers.forEach((d, i) => {
    if (!isDecor(d) || (keep && keep.indexOf(d.id) >= 0)) return;
    const db = box(d);
    const big = Math.min(area(db), pageArea) / pageArea >= PAGE_SHARE;
    /* Never below a photo it overlaps (a frame keeps its photo inside): words under that photo stay where they are
       (held), the studio's click rule reaches them. */
    let barrier = -1;
    for (let k = 0; k < i; k++) if (layers[k].type === 'image' && shown(layers[k]) && overlap(db, box(layers[k])) > 0) barrier = k;
    const texts = [], held = [];
    for (let j = 0; j < i; j++) {
      const t = layers[j];
      if (!shown(t) || t.type !== 'text') continue;
      const tb = box(t), ov = overlap(db, tb);
      if (ov <= 0) continue;
      if (big || ov / Math.max(1, area(tb)) >= TEXT_SHARE) (j > barrier ? texts : held).push(j);
    }
    if (!texts.length) return;
    const target = Math.min.apply(null, texts);
    out.push({ id: d.id, index: i, target, texts: texts.map((j) => layers[j].id), held: held.map((j) => layers[j].id), big });
  });
  return out;
}

/* Moves the blockers in place. Returns { moved: [ids], held: ['decor over word, word, ...'] } (held: words under a
   photo the decoration covers, left above them). Repeats until nothing moves, at most a few rounds. */
function reorderPage(page, keep) {
  const moved = [], held = [];
  for (let round = 0; round < 64; round++) {
    const list = findBlockers(page, keep);
    if (!list.length) break;
    /* Move the lowest blocker first; the others are found again in the next round. Moving it keeps the relative order
       of any decorations already placed at the same spot (it goes right below the text, above them). */
    const b = list[0];
    const layers = page.layers;
    const [d] = layers.splice(b.index, 1);
    layers.splice(b.target, 0, d);
    if (moved.indexOf(b.id) < 0) moved.push(b.id);
    if (b.held.length) held.push(b.id + ' over ' + b.held.join(', '));
  }
  return { moved, held };
}

function designFiles() {
  const dir = path.join(GALLERY, 't');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => ({ id: f.replace(/\.json$/, ''), file: path.join(dir, f) }));
}

function scan() {
  const rows = [];
  designFiles().forEach(({ id, file }) => {
    const design = JSON.parse(fs.readFileSync(file, 'utf8'));
    (design.pages || []).forEach((pg, pi) => {
      const list = findBlockers(pg, KEEP[id]);
      if (list.length) rows.push({ id, page: pi, file, blockers: list });
    });
  });
  return rows;
}

function write(only) {
  const ixFile = path.join(GALLERY, 'index.json');
  const index = JSON.parse(fs.readFileSync(ixFile, 'utf8'));
  const changed = [], held = [];
  designFiles().forEach(({ id, file }) => {
    if (only && only.indexOf(id) < 0) return;
    const text0 = fs.readFileSync(file, 'utf8');
    const design = JSON.parse(text0);
    let any = false;
    (design.pages || []).forEach((pg) => {
      const r = reorderPage(pg, KEEP[id]);
      if (r.moved.length) any = true;
      if (r.held.length) held.push(id + ': ' + r.held.join('; '));
    });
    if (!any) return;
    /* Same text and rev as scripts/build-design-templates.js writes. */
    const text = JSON.stringify(design);
    fs.writeFileSync(file, text + '\n');
    const rev = crypto.createHash('sha1').update(text).digest('hex').slice(0, 10);
    const row = index.templates.find((t) => t.id === id);
    if (row) row.rev = rev;
    changed.push(id);
  });
  if (changed.length) {
    fs.writeFileSync(ixFile, JSON.stringify(index) + '\n');
    require('./build-template-catalog.js').build();
  }
  return { changed, held };
}

module.exports = { findBlockers, reorderPage, KEEP, PAGE_SHARE, TEXT_SHARE, scan, write };

if (require.main === module) {
  const args = process.argv.slice(2);
  const onlyArg = args.find((a) => a.indexOf('--only=') === 0);
  const only = onlyArg ? onlyArg.slice(7).split(',').filter(Boolean) : null;
  if (args.indexOf('--write') >= 0) {
    const r = write(only);
    console.log('Moved decorations below the words in ' + r.changed.length + ' template(s)' + (r.changed.length ? ': ' + r.changed.join(', ') : '.'));
    if (r.held.length) console.log('Words left under a decoration because a photo it covers is in between (the click rule reaches them):\n  ' + r.held.join('\n  '));
  } else {
    const rows = scan();
    if (args.indexOf('--json') >= 0) { console.log(JSON.stringify(rows.map((r) => ({ id: r.id, page: r.page, blockers: r.blockers })), null, 1)); return; }
    rows.forEach((r) => console.log(r.id + ' p' + (r.page + 1) + ': ' + r.blockers.map((b) => b.id + (b.big ? ' (large)' : '') + (b.held.length ? ' [held by a photo: ' + b.held.join('+') + ']' : '') + ' over ' + b.texts.join('+')).join('; ')));
    console.log(rows.length ? rows.length + ' template page(s) have a decoration on top of their words.' : 'No template has a decoration on top of its words.');
    if (rows.length) process.exitCode = 1;
  }
}

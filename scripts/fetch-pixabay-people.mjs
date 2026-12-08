/* Fetches the "People" photo set from Pixabay into the stock library (category people-photo).
     node scripts/fetch-pixabay-people.mjs            fetch every planned photo not on disk yet
     node scripts/fetch-pixabay-people.mjs --force    fetch them all again
     node scripts/fetch-pixabay-people.mjs --list ID  print the top hits for one plan entry (page, author, size; no key)
   Key: secrets/pixabay.key.json ({ apiKey | PIXABAY_API_KEY | key }); secrets/ is git-ignored. The key is read here only,
   used in the request, never printed or written anywhere, and redacted from every error.
   Pixabay hit URLs are temporary, so each photo is downloaded at once and kept: <id>.webp (long side 1600 max, WebP q80),
   <id>-t.webp (400 px) and a manifest row with its credit (Pixabay page, author, Pixabay Content License).
   Encoding needs Python 3 with Pillow (py -3 / python3). Safe search is always on. */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const KEYFILE = path.join(ROOT, 'secrets', 'pixabay.key.json');
const MANIFEST = path.join(ROOT, 'assets', 'data', 'stock-local.json');
const CAT = 'people-photo';
const DIR = path.join(ROOT, 'assets', 'photos', 'stock', CAT);
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const LIST = args.includes('--list') ? args[args.indexOf('--list') + 1] : null;

/* id, query, orientation, pick (0-based among hits that pass the filters), alt, tags. */
const PLAN = [
  ['01', 'woman birthday party balloons smiling', 'vertical', 0, 'Young woman in a party hat with golden balloons', ['birthday', 'party', 'confetti', 'celebration']],
  ['02', 'woman swimming pool summer sunglasses', 'horizontal', 0, 'Woman in sunglasses relaxing at the edge of a pool', ['pool', 'summer', 'party', 'friends']],
  ['03', 'bride groom wedding couple', 'vertical', 0, 'Bride and groom together on their wedding day', ['wedding', 'couple', 'save the date']],
  ['04', 'pregnant woman', 'vertical', 0, 'Expecting mother holding her belly', ['baby shower', 'pregnancy', 'mother']],
  ['05', 'graduation cap gown student', 'vertical', 0, 'Graduate in cap and gown celebrating', ['graduation', 'student', 'school']],
  ['06', 'halloween costume woman', 'vertical', 0, 'Person in a Halloween costume', ['halloween', 'costume', 'spooky']],
  ['07', 'woman champagne party celebration', 'vertical', 0, 'Smiling woman raising a glass for a toast', ['toast', 'party', 'new year', 'celebration']],
  ['08', 'friends dinner table toast', 'horizontal', 0, 'Friends raising glasses around a dinner table', ['dinner', 'friends', 'toast', 'party']],
  ['09', 'child balloons party', 'vertical', 0, 'Happy child with balloons', ['kids', 'party', 'balloons', 'birthday']],
  ['10', 'couple engagement happy', 'vertical', 0, 'Couple about to kiss in the sunshine', ['engagement', 'couple', 'ring', 'love']],
  ['11', 'fitness man gym', 'vertical', 0, 'Muscular man training with a rope in a gym', ['gym', 'fitness', 'workout', 'sport']],
  ['12', 'cafe owner woman apron smiling', 'vertical', 0, 'Smiling woman holding a home-baked pie', ['cafe', 'bakery', 'pie', 'coffee']],
  ['13', 'woman shopping bags', 'vertical', 0, 'Woman carrying shopping bags', ['sale', 'shopping', 'fashion']],
  ['14', 'woman podcast microphone headphones', 'horizontal', 0, 'Two hosts laughing at podcast microphones', ['podcast', 'microphone', 'creator']],
  ['15', 'concert crowd hands', 'horizontal', 0, 'Crowd with raised hands at a concert', ['event', 'concert', 'crowd', 'festival']],
  ['16', 'businesswoman smiling portrait', 'vertical', 0, 'Smiling professional woman in a blazer', ['real estate', 'agent', 'business', 'portrait']],
  ['17', 'business team meeting smiling', 'horizontal', 0, 'Team meeting around a glass table', ['hiring', 'team', 'office', 'work']],
  ['18', 'fashion model woman street', 'vertical', 0, 'Fashion model posing in the street', ['fashion', 'model', 'style']],
  ['19', 'singer microphone stage', 'vertical', 0, 'Singer performing on stage', ['music', 'singer', 'stage', 'night']],
  ['20', 'traveler backpack mountains', 'vertical', 0, 'Traveller with a backpack looking at the view', ['travel', 'adventure', 'backpack']],
  ['21', 'man laughing portrait', 'vertical', 0, 'Man laughing, close portrait', ['portrait', 'happy', 'man']],
  ['22', 'woman dancing', 'vertical', 0, 'Woman dancing with joy', ['party', 'dance', 'fun']],
  ['23', 'woman headphones music', 'horizontal', 0, 'Woman with headphones lying on pink', ['music', 'headphones', 'pink']],
  ['24', 'woman running fitness', 'vertical', 0, 'Woman stretching on a running track', ['fitness', 'running', 'stretch']],
  ['25', 'family kids happy', 'horizontal', 0, 'Happy family with children', ['family', 'kids', 'home']],
  ['26', 'senior couple happy', 'vertical', 0, 'Happy older couple', ['couple', 'family', 'portrait']],
  /* 27 is a transparent cut-out of 11 (made in the studio with image.cutout), not fetched. 29-31: poster recipe heroes
     (tests/agent-posters.test.js), people against plain backgrounds so the cut-out is clean. */
  ['29', 'man smiling isolated studio portrait', 'vertical', 0, 'Smiling man, studio portrait', ['portrait', 'ad', 'happy']],
  ['30', 'woman pink background smiling portrait', 'vertical', 0, 'Smiling woman against a pink backdrop', ['fun', 'ad', 'pop']],
  ['31', 'woman summer sunglasses studio', 'vertical', 0, 'Woman in sunglasses, summer look', ['summer', 'cool', 'ad']]
];

let KEY = '';
function redact(s) { s = String(s == null ? '' : s); return KEY ? s.split(KEY).join('[redacted]').split(encodeURIComponent(KEY)).join('[redacted]') : s; }
function loadKey() {
  let j = null;
  try { j = JSON.parse(fs.readFileSync(KEYFILE, 'utf8')); } catch (e) { throw new Error('cannot read secrets/pixabay.key.json'); }
  KEY = String(j && (j.apiKey || j.PIXABAY_API_KEY || j.key) || process.env.PIXABAY_API_KEY || '').trim();
  if (!KEY) throw new Error('no Pixabay key in secrets/pixabay.key.json (field apiKey, PIXABAY_API_KEY or key)');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(q, orientation) {
  const u = 'https://pixabay.com/api/?key=' + encodeURIComponent(KEY) + '&q=' + encodeURIComponent(q) + '&image_type=photo&safesearch=true&per_page=40&order=popular&min_width=1000' + (orientation ? '&orientation=' + orientation : '');
  let res;
  try { res = await fetch(u); } catch (e) { throw new Error('search failed: ' + redact(e.message)); }
  const text = await res.text();
  if (!res.ok) throw new Error('search ' + res.status + ' ' + redact(text).slice(0, 200));
  const d = JSON.parse(text);
  /* people-focused, decent size, no illustrations */
  return (d.hits || []).filter((h) => h.type === 'photo' && h.imageWidth >= 1200 && h.imageHeight >= 1000 && h.imageWidth / h.imageHeight < 1.8);
}

const PY = String.raw`
import sys
from PIL import Image, ImageOps
src, out, th = sys.argv[1], sys.argv[2], sys.argv[3]
im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
def fit(im, side):
    s = side / max(im.size)
    return im.copy() if s >= 1 else im.resize((round(im.size[0]*s), round(im.size[1]*s)), Image.LANCZOS)
a = fit(im, 1600)
q = 80
a.save(out, 'WEBP', quality=q, method=6)
import os
while os.path.getsize(out) > 320000 and q > 55:
    q -= 6; a.save(out, 'WEBP', quality=q, method=6)
fit(im, 400).save(th, 'WEBP', quality=72, method=6)
print(a.size[0], a.size[1])
`;
function python() {
  for (const c of [['py', ['-3']], ['python3', []], ['python', []]]) {
    const r = spawnSync(c[0], c[1].concat(['-c', 'import PIL']), { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  throw new Error('Python 3 with Pillow is needed to encode WebP');
}

/* The manifest's own layout: one image per line. */
function writeManifest(man) {
  const head = JSON.stringify({ version: man.version, generator: man.generator });
  const s = head.slice(0, -1) + ',"images":[\n' + man.images.map((m) => JSON.stringify(m)).join(',\n') + '\n]}\n';
  fs.writeFileSync(MANIFEST, s);
}

async function main() {
  loadKey();
  if (LIST) {
    const p = PLAN.find((x) => x[0] === LIST);
    if (!p) throw new Error('no plan entry ' + LIST);
    const hits = await search(p[1], p[2]);
    hits.slice(0, 15).forEach((h, i) => console.log(i, h.pageURL, h.user, h.imageWidth + 'x' + h.imageHeight, h.tags));
    return;
  }
  fs.mkdirSync(DIR, { recursive: true });
  const py = python();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxb-'));
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const used = new Set(man.images.filter((m) => m.cat === CAT && m.credit).map((m) => m.credit.pixabayId));
  for (const [n, q, orient, pick, alt, tags] of PLAN) {
    const id = CAT + '-' + n;
    const file = path.join(DIR, id + '.webp');
    const old = man.images.find((m) => m.id === id);
    if (ONLY && ONLY.indexOf(n) < 0) continue;
    if (!FORCE && !ONLY && old && fs.existsSync(file)) continue;
    if (old) used.delete(old.credit && old.credit.pixabayId);
    try {
      const hits = (await search(q, orient)).filter((h) => !used.has(h.id));
      const h = hits[pick];
      if (!h) { console.log(id, 'no hit'); continue; }
      const res = await fetch(h.largeImageURL);
      if (!res.ok) throw new Error('download ' + res.status);
      const src = path.join(tmp, id + '.jpg');
      fs.writeFileSync(src, Buffer.from(await res.arrayBuffer()));
      const r = spawnSync(py[0], py[1].concat(['-c', PY, src, file, path.join(DIR, id + '-t.webp')]), { encoding: 'utf8' });
      if (r.status !== 0) throw new Error('encode failed ' + String(r.stderr).slice(0, 300));
      const [w, hh] = r.stdout.trim().split(/\s+/).map(Number);
      used.add(h.id);
      const row = { id, cat: CAT, file: 'assets/photos/stock/' + CAT + '/' + id + '.webp', thumb: 'assets/photos/stock/' + CAT + '/' + id + '-t.webp', w, h: hh, alt, tags: tags.concat(['people']),
        model: 'photo/pixabay', credit: { source: 'Pixabay', url: h.pageURL, author: h.user, license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/', pixabayId: h.id } };
      if (old && old.picker) row.picker = old.picker;
      const i = man.images.findIndex((m) => m.id === id);
      if (i >= 0) man.images[i] = row; else man.images.push(row);
      console.log(id, w + 'x' + hh, Math.round(fs.statSync(file).size / 1024) + ' KB', h.pageURL, h.user);
      writeManifest(man);
    } catch (e) { console.log(id, 'error', redact(e.message)); }
    await sleep(400);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
main().catch((e) => { console.error(redact(e.message)); process.exit(1); });

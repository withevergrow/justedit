/* A cheap guard against a template photo that shows the wrong subject: every "stock:<cat>#n" in the template gallery must
   resolve to an image in assets/data/stock-local.json, and that image's category, alt text or tags must share a keyword
   with the template (its name, categories, tags and words). Backdrops (gradients, textures, empty sets) suit anything. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BACKDROPS = new Set(['abstract-gradient', 'texture-paper-marble', 'luxury-backdrop']);
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'our', 'your', 'you', 'its', 'new', 'one', 'this', 'that', 'are', 'all']);
/* Template categories expand to the words a fitting photo is likely to carry. */
const CAT_WORDS = {
  food: 'food dish plate bowl dinner meal restaurant table',
  beauty: 'beauty skincare serum perfume cream bottle cosmetic bath spa', fashion: 'fashion model dress coat blazer outfit style knit accessories bag cufflinks silk',
  wedding: 'wedding bride couple cake flowers bouquet romance', 'real-estate': 'home house interior living room bedroom apartment door kitchen property keys',
  travel: 'travel beach coast lake landscape ocean mountain hotel riviera', wellness: 'wellness yoga spa sauna calm bath flower', fitness: 'fitness gym run training yoga kettlebell dumbbells',
  corporate: 'office business team colleagues boardroom executive meeting desk handshake', hiring: 'team colleagues office people portrait',
  finance: 'boardroom business executive office', tech: 'tech phone laptop smartphone device digital screen startup', luxury: 'luxury gold jewellery perfume silk marble candle diamond',
  event: 'party celebration festival guests toast cocktail birthday crowd', party: 'party celebration birthday toast champagne cake', education: 'school students classroom campus children notebook',
  christmas: 'christmas holiday gifts tree ornaments pine winter snow festive gingerbread', holiday: 'holiday christmas festive winter gifts', sale: 'fashion product gifts',
  launch: 'product', personal: 'portrait people', quote: '', invitations: 'celebration', sale2: ''
};
function words(s) { return String(s || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !STOP.has(w)); }
function stem(w) { return w.replace(/(ies|es|s)$/, ''); }

function check() {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/stock-local.json'), 'utf8'));
  const byCat = {};
  man.images.forEach((im) => { (byCat[im.cat] = byCat[im.cat] || []).push(im); });
  const gal = path.join(ROOT, 'assets/data/templates/gallery');
  const ix = JSON.parse(fs.readFileSync(path.join(gal, 'index.json'), 'utf8'));
  const problems = [];
  let refs = 0;
  ix.templates.forEach((t) => {
    const d = JSON.parse(fs.readFileSync(path.join(gal, 't', t.id + '.json'), 'utf8'));
    const text = d.pages[0].layers.filter((l) => l.type === 'text').map((l) => l.text).join(' ');
    const want = new Set([].concat(words(t.name), words(t.tags.join(' ')), words(text), ...t.cats.map((c) => words(c + ' ' + (CAT_WORDS[c] || '')))).map(stem));
    d.pages[0].layers.filter((l) => l.type === 'image' && l.src).forEach((l) => {
      refs++;
      const m = /^stock:([a-z-]+)(?:#(\d+))?$/.exec(l.src);
      const list = m && byCat[m[1]];
      const n = m && m[2] ? Number(m[2]) : 0;
      if (!list || n >= list.length) { problems.push(t.id + ': ' + l.src + ' is not in the library'); return; }
      if (BACKDROPS.has(m[1])) return;
      const im = list[n];
      const has = words(im.alt + ' ' + (im.tags || []).join(' ')).map(stem);
      if (!has.some((w) => want.has(w))) problems.push(t.id + ': ' + l.src + ' (“' + im.alt.slice(0, 60) + '”) shares no keyword with the template');
    });
  });
  return { problems, refs };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(r.refs + ' photo references'); r.problems.forEach((p) => console.log(p)); }

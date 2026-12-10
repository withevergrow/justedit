'use strict';
/* The shared search (assets/js/le-find.js, built by scripts/build-apps.js): everyday words and typos find the main tool first,
   "Compress PDF to 100 KB" and its sisters fold into the main tool, help guides sit in their own group with clean titles and
   their area as the label, and the header search and the help home answer the same way. */
const fs = require('fs');
const path = require('path');
const F = require('../assets/js/le-find.js');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'apps.json'), 'utf8'));
const ix = F.index(DATA);
const find = (q, n) => F.search(ix, q, { limit: n || 12 }).items;
const hrefs = (q, n) => find(q, n).map((e) => e.href);
const cases = {};

cases['plain-language phrases find the main tool first'] = async ({ h }) => {
  const first = {
    'make my pdf smaller': 'compress-pdf/', 'shrink pdf': 'compress-pdf/', 'reduce pdf size': 'compress-pdf/', 'compres pdf': 'compress-pdf/',
    'compress pdf': 'compress-pdf/', 'remove background': 'background-remover/', 'passport photo': 'passport-size-photo-maker/',
    'combine pdf': 'merge-pdf/', 'invoice': 'invoice-maker/', 'bill': 'invoice-maker/', 'receipt': 'invoice-maker/'
  };
  Object.keys(first).forEach((q) => h.assert.equal(hrefs(q, 3)[0], first[q], q + ' -> ' + hrefs(q, 3).join(', ')));
  h.assert(hrefs('sign', 6).some((x) => x === 'pdf-editor/' || x === 'pdf-studio/'), 'sign finds the PDF Studio: ' + hrefs('sign', 6));
  h.assert(hrefs('shrink', 4).includes('image-compressor/'), 'shrink finds the image compressor too');
  h.assert(hrefs('combine', 6).includes('merge-pdf/'), 'combine finds merge');
};

cases['the size pages collapse into the main tool'] = async ({ h }) => {
  ['make my pdf smaller', 'shrink', 'compress', 'reduce size'].forEach((q) => {
    const bad = hrefs(q, 40).filter((x) => /-to-\d+(kb|mb)\/$/.test(x));
    h.assert.equal(bad.length, 0, q + ' lists the size pages as results: ' + bad.join(', '));
  });
  const pdf = find('compress pdf')[0];
  h.assert(pdf.variants && pdf.variants.length >= 5 && pdf.variants.includes('100 KB') && pdf.variants.includes('1 MB'), 'compress pdf names its sizes: ' + pdf.variants);
  h.assert.equal(find('compress image to 100kb')[0].href, 'compress-image-to-100kb/', 'a typed size still finds that page');
  const img = find('compress image').find((e) => e.href === 'image-compressor/');
  h.assert(img && img.variants.includes('10 KB'), 'compress image folds into the image compressor');
};

cases['help guides are guides with clean titles and their area as the label'] = async ({ h }) => {
  const guides = DATA.guides.filter((g) => /^help\//.test(g[1]));
  h.assert(guides.length > 100, 'every help guide is listed: ' + guides.length);
  h.assert(!guides.some((g) => /\|/.test(g[0]) || /Help$/.test(g[0])), 'no "| JustEdit Help" in a title');
  h.assert(guides.every((g) => g[5]), 'every guide has an area');
  h.assert(!DATA.cats.some((c) => c.items.some((t) => /^help\//.test(t[1]))), 'no help page sits in an app category');
  const r = find('make my pdf smaller', 30);
  const g = r.filter((e) => e.kind === 'guide' && /^help\//.test(e.href));
  h.assert(g.some((e) => e.href === 'help/compress-a-pdf/'), 'the compress guide is found');
  h.assert(g.every((e) => e.catName && e.catName !== 'Settings and help'), 'guides carry their area');
  h.assert.equal(find('compress a pdf', 40).find((e) => e.href === 'help/compress-a-pdf/').catName, 'Convert, scan and compress PDFs');
  const apps = r.filter((e) => e.kind !== 'guide');
  h.assert(r.indexOf(apps[0]) < r.indexOf(g[0]), 'the tool ranks above its guides');
};

/* ---------- Synonyms, ranking, Expert features, pins and speed (pure Node) ---------- */
const GRADIENT = DATA.pins[0].href;   /* the Gradient maker: studio/?tool=gradients, or its own page once it has one */
const SHAPES = 'svg-shape-generator/studio/';
const isGuide = (e) => e.kind === 'guide' || e.kind === 'hub';

cases['synonyms: background, backdrop, wallpaper and bg reach the makers and the remover'] = async ({ h }) => {
  ['background', 'backdrop', 'wallpaper', 'bg', 'backgrounds', 'wallpapers'].forEach((q) => {
    const top = hrefs(q, 10);
    [GRADIENT, SHAPES, 'background-remover/'].forEach((want) => h.assert(top.slice(0, 8).includes(want), q + ' finds ' + want + ' in the first 8: ' + top.join(', ')));
    h.assert(top.includes('photo-backgrounds/'), q + ' finds the photo backgrounds in the first 10: ' + top.join(', '));
  });
  ['gradient', 'gradients', 'ombre', 'gradiant'].forEach((q) => h.assert.equal(hrefs(q, 3)[0], GRADIENT, q + ' -> ' + hrefs(q, 3).join(', ')));
  ['pattern', 'patterns', 'texture'].forEach((q) => {
    const top = find(q, 5);
    h.assert(top.some((e) => e.href === SHAPES || (e.kind === 'guide' && /pattern|texture/i.test(e.name))), q + ' finds the Shape Studio or a pattern guide: ' + top.map((e) => e.href).join(', '));
  });
  /* two wishes in one: the pages for both words, ahead of Expert features that only mention them */
  ['gradient background', 'gradient wallpaper'].forEach((q) => {
    const six = find(q, 6);
    h.assert.equal(six[0].href, GRADIENT, q + ' -> ' + six.map((e) => e.href).join(', '));
    [SHAPES, 'photo-backgrounds/'].forEach((want) => h.assert(six.some((e) => e.href === want), q + ' finds ' + want + ' in the first 6: ' + six.map((e) => e.href).join(', ')));
    h.assert(!six.some((e) => e.kind === 'feature'), q + ' keeps Expert features out of the first 6: ' + six.map((e) => e.href).join(', '));
  });
  h.assert.equal(find('gradient map', 2)[0].href, 'studio/?mode=expert&add=gradient-map', 'a feature leads when the query names it');
  /* a long ask still answers, with the maker it names near the top */
  const long = hrefs('gradient background for instagram', 5);
  h.assert(long.includes(GRADIENT), 'a long ask keeps the Gradient maker: ' + long.join(', '));
  h.assert(F.search(ix, 'zzqxv pdf').close && hrefs('zzqxv pdf', 5).length > 0, 'a word that matches nothing leaves the closest matches');
  h.assert.equal(find('zzqxv').length, 0, 'nonsense finds nothing');
};

cases['ranking: the exact name first, tools above guides for an action, and the intent is told'] = async ({ h }) => {
  /* the exact name leads, whatever else the words usually mean */
  const exact = { 'compress pdf': 'compress-pdf/', 'background remover': 'background-remover/', 'merge pdf': 'merge-pdf/', 'gradient maker': GRADIENT, 'pdf to word': 'pdf-to-word/', 'word to pdf': 'word-to-pdf/' };
  Object.keys(exact).forEach((q) => h.assert.equal(hrefs(q, 3)[0], exact[q], q + ' -> ' + hrefs(q, 3).join(', ')));
  /* an action: every tool, app and feature comes before the first guide */
  ['remove background', 'make a gradient', 'convert jpg to pdf', 'blur face', 'add text', 'make my pdf smaller', 'i want to compress a pdf'].forEach((q) => {
    const r = F.search(ix, q, { limit: 60 });
    h.assert.equal(r.intent, 'action', q + ' is an action: ' + r.intent);
    const firstGuide = r.items.findIndex(isGuide);
    h.assert(r.items.length && !isGuide(r.items[0]), q + ' starts with a tool');
    h.assert(firstGuide < 0 || !r.items.slice(firstGuide).some((e) => !isGuide(e)), q + ' lists a tool below a guide: ' + r.items.map((e) => (isGuide(e) ? 'g' : 't')).join(''));
  });
  h.assert.equal(hrefs('convert jpg to pdf', 3)[0], 'jpg-to-pdf/', 'the tool the query names in full comes first');
  /* a question: guides are welcome near the top, the tool still leads */
  const ask = { 'how do i remove a background': 'background-remover/', 'how to compress a pdf': 'compress-pdf/', 'how to make a gradient': GRADIENT, 'background remover?': 'background-remover/' };
  Object.keys(ask).forEach((q) => {
    const r = F.search(ix, q, { limit: 6 });
    h.assert.equal(r.intent, 'question', q + ' is a question: ' + r.intent);
    h.assert.equal(r.items[0].href, ask[q], q + ' -> ' + r.items.map((e) => e.href).join(', '));
    h.assert(r.items.some((e) => e.kind === 'guide'), q + ' keeps a guide in the first six: ' + r.items.map((e) => e.href).join(', '));
  });
  ['why is my pdf so big?', 'what is exif', 'can i sign a pdf'].forEach((q) => h.assert.equal(F.search(ix, q).intent, 'question', q));
  ['background remover', 'pdf', 'gradient', 'word to pdf', 'compress'].forEach((q) => h.assert.equal(F.search(ix, q).intent, '', q + ' has no intent'));
  h.assert.equal(F.search(ix, '   ').intent, '', 'an empty query has no intent');
  h.assert(Array.isArray(F.search(ix, '').pins), 'and an empty list of pins');
};

cases['Expert features: curves, levels and white balance come first, typos included'] = async ({ h }) => {
  const X = 'studio/?mode=expert&';
  const first = {
    'curves': X + 'add=curves', 'curve': X + 'add=curves', 'levels': X + 'add=levels', 'levls': X + 'add=levels',
    'white balance': X + 'add=white-balance', 'whte balance': X + 'add=white-balance', 'vignette': X + 'add=vignette'
  };
  Object.keys(first).forEach((q) => h.assert.equal(hrefs(q, 3)[0], first[q], q + ' -> ' + hrefs(q, 3).join(', ')));
  ['heal', 'remove spots', 'healing brush'].forEach((q) => h.assert(hrefs(q, 5).includes(X + 'tool=heal'), q + ' finds the healing brush: ' + hrefs(q, 5).join(', ')));
  const c = find('curves', 1)[0];
  h.assert.equal(c.kind, 'feature', 'a feature is of kind feature');
  h.assert(c.catName && c.pic && c.name && c.desc, 'with its section as the label and a picture: ' + c.catName + ' / ' + c.pic);
  h.assert.equal(ix.list.filter((e) => e.kind === 'feature').length, DATA.features.length, 'every Expert feature is in the index');
  /* every guide carries its picture and its "3 min · 4 steps" line, as far as the data has them */
  DATA.guides.forEach((t) => {
    const e = ix.byHref[t[1]];
    h.assert(e && e.kind === 'guide' && e.meta === (t[6] || '') && e.pic === (t[4] || ''), t[1] + ' keeps its picture and meta line');
  });
  const g = find('wallpaper', 12).find((e) => e.href === 'help/backgrounds-and-colours/');
  h.assert(g && /min/.test(g.meta) && g.pic, 'a guide found by a search has both: ' + (g && g.meta));
};

cases['pins: the Gradient maker is pinned for its words and for nothing else'] = async ({ h }) => {
  const pins = (q) => F.search(ix, q).pins;
  ['gradient', 'gradients', 'Gradient', 'gradiant', 'gradi', 'ombre', 'ombree', 'ombre wallpaper', 'gradient background', 'linear gradient',
    'how to make a gradient', 'colour fade', 'color fade', 'mesh gradients for a poster'].forEach((q) => {
    const p = pins(q);
    h.assert.equal(p.length, 1, q + ' pins the Gradient maker: ' + p.length);
    h.assert.equal(p[0].id, 'gradient', q);
    h.assert(p[0].name && p[0].desc && p[0].href === GRADIENT, 'a pin has a name, a line and a link');
  });
  ['grade', 'great', 'radiant', 'background remover', 'background', 'fade', 'colour', 'compress pdf', 'gradi background', 'zzqxv', ''].forEach((q) =>
    h.assert.equal(pins(q).length, 0, '"' + q + '" pins nothing: ' + pins(q).map((p) => p.id)));
};

cases['speed: a search takes a few milliseconds'] = async ({ h }) => {
  const qs = ['b', 'ba', 'bac', 'back', 'backg', 'background', 'backdrop', 'wallpaper', 'gradient', 'ombre', 'curves', 'white balance',
    'make my pdf smaller', 'remove background from photo', 'how to make a gradient background', 'bg', 'pattern', 'texture', 'levls', 'fade',
    'convert jpg to pdf', 'gradient background for instagram'];
  const ms = () => Number(process.hrtime.bigint()) / 1e6;
  /* a fresh index, so the first call of each word pays for its own tables */
  let t = ms();
  const fresh = F.index(DATA);
  const built = ms() - t;
  h.assert(built < 400, 'the index builds quickly: ' + built.toFixed(1) + ' ms');
  const first = {};
  qs.forEach((q) => { t = ms(); F.search(fresh, q, { limit: 12 }); first[q] = ms() - t; });
  const slowFirst = qs.filter((q) => first[q] > 40);
  h.assert(!slowFirst.length, 'a first call is slow: ' + slowFirst.map((q) => q + ' ' + first[q].toFixed(1) + ' ms').join(', '));
  /* warmed up: the average of five runs each (generous, so a busy machine passes; a quiet one takes well under 1 ms) */
  const slow = [];
  qs.forEach((q) => {
    t = ms();
    for (let k = 0; k < 5; k++) F.search(fresh, q, { limit: 12 });
    const avg = (ms() - t) / 5;
    if (avg > 5) slow.push(q + ' ' + avg.toFixed(2) + ' ms');
  });
  h.assert(!slow.length, 'slow searches: ' + slow.join(', '));
  /* a search does not score every entry: an unknown word reaches none */
  h.assert.equal(F.search(fresh, 'zzqxv').items.length, 0);
};

cases['header search: main tool first, sizes folded, a Guides group with a picture or an icon, no blank thumbnail'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.click('[data-search]');
  await page.fill('.le-sx input[type=search]', 'make my pdf smaller');
  await page.waitForSelector('.le-sx .sx-hero a', { timeout: 10000 });
  await page.waitForFunction(() => /compress-pdf\/$/.test((document.querySelector('.le-sx .sx-hero a') || {}).href || ''));
  const r = await page.evaluate(() => {
    const links = [...document.querySelectorAll('.le-sx .sx-body a')].map((a) => a.getAttribute('href'));
    const sec = [...document.querySelectorAll('.le-sx .sx-sec')].find((s) => /Guides/.test(s.querySelector('h3').textContent));
    const rows = sec ? [...sec.querySelectorAll('.sx-row')] : [];
    return {
      /* A guide shows its first picture (or a book icon when it has none) and "Guide · area · 3 min · 5 steps" under its summary. */
      links, rows: rows.length, icons: rows.filter((x) => x.querySelector('svg') || ((x.querySelector('.sx-gpic') || {}).style || {}).backgroundImage).length,
      titles: rows.map((x) => x.querySelector('b').textContent),
      subs: rows.map((x) => { const m = x.querySelector('small'); return m ? m.textContent.replace(/^Guide · /, '') : x.querySelector('span').textContent; }),
      blank: [...document.querySelectorAll('.le-sx .sx-pic')].filter((p) => !p.style.backgroundImage && !p.querySelector('svg')).length,
      hero: document.querySelector('.le-sx .sx-hero').textContent
    };
  });
  h.assert(!r.links.some((x) => /compress-pdf-to-/.test(x)), 'size pages are not listed: ' + r.links.join(' '));
  h.assert(/Also to/.test(r.hero), 'the main tool names its sizes: ' + r.hero);
  h.assert(r.rows > 0 && r.icons === r.rows, 'guides are rows with a picture or an icon: ' + r.rows + '/' + r.icons);
  h.assert(r.titles.every((t) => !/\|/.test(t)), 'clean titles: ' + r.titles.join(' / '));
  h.assert(r.subs.every((t) => !/^Settings and help/.test(t)), 'area label, not Settings and help: ' + r.subs.join(' / '));
  h.assert(r.subs.some((t) => /PDF/.test(t.split(' · ')[0])), 'a PDF guide carries a PDF area: ' + r.subs.join(' / '));
  h.assert.equal(r.blank, 0, 'no blank thumbnails');
  h.assert.noErrors(page);
  await page.close();
};

module.exports = cases;

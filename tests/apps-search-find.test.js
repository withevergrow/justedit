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

cases['header search: main tool first, sizes folded, a Guides group with an icon, no blank thumbnail'] = async ({ browser, base, h }) => {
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
      links, rows: rows.length, icons: rows.filter((x) => x.querySelector('svg')).length,
      titles: rows.map((x) => x.querySelector('b').textContent), subs: rows.map((x) => x.querySelector('span').textContent),
      blank: [...document.querySelectorAll('.le-sx .sx-pic')].filter((p) => !p.style.backgroundImage && !p.querySelector('svg')).length,
      hero: document.querySelector('.le-sx .sx-hero').textContent
    };
  });
  h.assert(!r.links.some((x) => /compress-pdf-to-/.test(x)), 'size pages are not listed: ' + r.links.join(' '));
  h.assert(/Also to/.test(r.hero), 'the main tool names its sizes: ' + r.hero);
  h.assert(r.rows > 0 && r.icons === r.rows, 'guides are rows with an icon: ' + r.rows + '/' + r.icons);
  h.assert(r.titles.every((t) => !/\|/.test(t)), 'clean titles: ' + r.titles.join(' / '));
  h.assert(r.subs.every((t) => !/^Settings and help/.test(t)), 'area label, not Settings and help: ' + r.subs.join(' / '));
  h.assert(r.subs.some((t) => /PDF/.test(t.split(' · ')[0])), 'a PDF guide carries a PDF area: ' + r.subs.join(' / '));
  h.assert.equal(r.blank, 0, 'no blank thumbnails');
  h.assert.noErrors(page);
  await page.close();
};

module.exports = cases;

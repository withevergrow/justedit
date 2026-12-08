'use strict';
/* The drawer's Apps menu and the forgiving search (scripts/build-apps.js, assets/data/apps.json, assets/js/le-find.js):
   every app page in the repo is listed, each category's count pill matches its apps, and the words people actually type
   ("cut out", "shrink pdf", "birthday card", typos and plurals) find the right app. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const APPS = require('../scripts/build-apps.js');
const FIND = require('../assets/js/le-find.js');

const cases = {};
const data = () => JSON.parse(fs.readFileSync(path.join(ROOT, APPS.OUT), 'utf8'));
const site = () => require('../scripts/build-pages.js').load();
const hrefsOf = (j) => new Set(j.solo.concat(...j.cats.map((c) => c.items)).map((t) => t[1]));

/* [what a person types, the app(s) it should find in the first five] */
const LAY = [
  ['remove background', ['background-remover/']], ['cut out', ['background-remover/']], ['cut out a person', ['background-remover/']],
  ['erase background', ['background-remover/']], ['transparent background', ['background-remover/']], ['remvoe backgrund', ['background-remover/']],
  ['make smaller', ['image-compressor/', 'compress-pdf/']], ['make my photo smaller', ['image-compressor/']], ['shrink pdf', ['compress-pdf/']],
  ['reduce pdf size', ['compress-pdf/', 'compress-pdf-to-1mb/', 'compress-pdf-to-500kb/', 'compress-pdf-to-100kb/']], ['compres image', ['image-compressor/']], ['compress jpeg', ['image-compressor/']],
  ['join pdfs', ['merge-pdf/']], ['combine pdf files', ['merge-pdf/']], ['merge pdfs', ['merge-pdf/']], ['split pdf', ['split-pdf/']],
  ['birthday card', ['greeting-card-maker/']], ['greeting cards', ['greeting-card-maker/']], ['birthday invite', ['birthday-invitation-maker/', 'invitation-maker/']],
  ['logo', ['brand-kit/', 'svg-shape-generator/']], ['logo maker', ['brand-kit/', 'svg-shape-generator/']],
  ['resume', ['resume-maker/', 'resume-builder/']], ['cv', ['resume-maker/', 'resume-builder/']], ['resumes', ['resume-maker/', 'resume-builder/']],
  ['passport photo', ['passport-size-photo-maker/']], ['pasport photo', ['passport-size-photo-maker/']], ['visa photo', ['passport-size-photo-maker/']],
  ['blur face', ['studio/?tool=redact']], ['hide face', ['studio/?tool=redact']], ['blur background', ['photo-backgrounds/']],
  ['png to jpg', ['png-to-jpg/']], ['jpeg to png', ['jpg-to-png/']], ['word to pdf', ['word-to-pdf/', 'convert-to-pdf/']], ['pdf to word', ['pdf-to-word/']],
  ['svg shapes', ['svg-shape-generator/']], ['shape maker', ['svg-shape-generator/']], ['spiral', ['svg-shape-generator/']],
  ['sign a pdf', ['pdf-editor/', 'pdf-studio/']], ['edit pdf', ['pdf-editor/', 'edit-pdf-text/', 'pdf-studio/']], ['protect pdf', ['password-protect-pdf/']],
  ['crop image', ['image-cropper/']], ['rotate pdf', ['rotate-pdf/']], ['turn photo', ['rotate-flip-image/']], ['add page numbers', ['add-page-numbers/']],
  ['visiting card', ['business-card-maker/']], ['id card', ['id-badge-maker/']], ['certificate', ['certificate-maker/']], ['poster', ['flyer-maker/']],
  ['invoice', ['invoice-maker/']], ['salary slip', ['payslip-maker/', 'salary-slip-format/']], ['qr', ['qr-code-maker/', 'qr-code-generator/']],
  ['graph', ['chart-maker/']], ['collage', ['collage-maker/']], ['photo grid', ['collage-maker/']], ['meme', ['studio/?tool=meme']],
  ['remove exif', ['photo-privacy/', 'studio/?tool=metadata']], ['hd photo', ['upscale-image/']], ['remove spots', ['portrait-retouching/']],
  ['dark mode', ['themes/']], ['word count', ['word-counter/']], ['scan document', ['scan-to-pdf/']], ['menu card', ['menu-maker/']], ['wifi', ['qr-posters/']]
];

cases['catalogue: apps.json is up to date with the pages, the makers and the word table'] = async ({ h }) => {
  const j = APPS.build();
  j.same = APPS.WORDS.same;
  j.prefer = APPS.WORDS.prefer;
  h.assert.equal(JSON.stringify(j) + '\n', fs.readFileSync(path.join(ROOT, APPS.OUT), 'utf8'), 'run node scripts/build-apps.js');
};

cases['catalogue: every app, maker and tool page in the repo is in the Apps menu'] = async ({ h }) => {
  const j = data(), have = hrefsOf(j), s = site();
  const hubs = new Set(j.hubs.map((x) => x[1])), guides = new Set(j.guides.map((x) => x[1]));
  const miss = APPS.pageFolders().filter((u) => !have.has(u) && !hubs.has(u) && !guides.has(u) && !j.cats.some((c) => c.href === u));
  h.assert(!miss.length, 'pages missing from the Apps menu: ' + miss.join(', '));
  /* the Shapes app and its studio by name */
  ['svg-shape-generator/', 'svg-shape-generator/studio/', 'recipes/studio/', 'chart-maker/'].forEach((u) => h.assert(have.has(u), u + ' is listed'));
  /* every quick maker and every studio tool, as its own page or a studio link */
  const launches = new Set();
  for (const e of s.byId.values()) if (e.launch && s.visible(e) && have.has(e.url || e.launch)) launches.add(e.launch);
  const makers = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/makers-index.json'), 'utf8'));
  /* a maker counts as listed through a page only when that page is about it (its name shares a word), not a collection page */
  const names = new Map(j.cats.flatMap((c) => c.items).map((t) => [t[1], (t[0] + ' ' + t[1]).toLowerCase()]));
  const pageFor = (launch, title) => [...s.byId.values()].some((e) => e.launch === launch && s.visible(e) && names.has(e.url || '') &&
    title.toLowerCase().split(/\W+/).filter((w) => w.length > 1 && !/^(on|one|and|the|of|to|in|for|with|page|card|maker)$/.test(w)).some((w) => names.get(e.url).includes(w.replace(/s$/, ''))));
  const lostMakers = makers.filter((m) => !have.has('studio/?make=' + m.id) && !pageFor('studio/?make=' + m.id, m.name)).map((m) => m.id);
  h.assert(!lostMakers.length, 'makers missing: ' + lostMakers.join(', '));
  const studioTools = [...s.byId.values()].filter((e) => e.kind === 'tool' && s.visible(e) && /^studio\/\?/.test(e.launch || ''));
  const lostTools = studioTools.filter((e) => !have.has(e.launch) && !launches.has(e.launch)).map((e) => e.id);
  h.assert(!lostTools.length, 'studio tools missing: ' + lostTools.join(', '));
  /* each app sits in one category only */
  const seen = new Map(), twice = [];
  j.cats.forEach((c) => c.items.forEach((t) => { if (seen.has(t[1])) twice.push(t[1]); seen.set(t[1], c.id); }));
  h.assert(!twice.length, 'listed twice: ' + twice.join(', '));
  h.assert(j.cats.find((c) => c.id === 'makers').items.length >= 35, 'Quick makers holds the makers');
};

cases['search: everyday words, plurals and typos find the right app'] = async ({ h }) => {
  const ix = FIND.index(data()), miss = [];
  for (const [q, want] of LAY) {
    const top = FIND.search(ix, q).items.slice(0, 5).map((e) => e.href);
    if (!want.some((w) => top.includes(w))) miss.push('"' + q + '" gives ' + top.join(' ') + ' (wanted ' + want.join(' or ') + ')');
  }
  h.assert(!miss.length, miss.join(' | '));
  /* the very first result for the clearest asks */
  [['cut out', 'background-remover/'], ['join pdfs', 'merge-pdf/'], ['png to jpg', 'png-to-jpg/'], ['passport photo', 'passport-size-photo-maker/'], ['shrink pdf', 'compress-pdf/']]
    .forEach(([q, w]) => h.assert.equal(FIND.search(ix, q).items[0].href, w, '"' + q + '" first result'));
  /* a category matches by name and brings its apps; nonsense finds nothing */
  const mk = FIND.search(ix, 'quick makers');
  h.assert(mk.cats.some((c) => c.cat === 'makers'), 'the Quick makers category matches');
  h.assert(mk.items.some((e) => e.href === 'studio/?make=quote'), 'and shows its makers directly');
  h.assert.equal(FIND.search(ix, 'zzqxv').items.length, 0, 'nonsense finds nothing');
};

cases['drawer: categories with count pills, every app listed, and its own search'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.click('.le-top [data-menu]');
  await page.waitForSelector('.le-side .le-cat', { timeout: 10000 });
  const cats = await page.evaluate(() => [...document.querySelectorAll('.le-side .le-cat')].map((d) => ({
    id: d.getAttribute('data-cat'), pill: d.querySelector('summary .le-count').textContent.trim(),
    hrefs: [...d.querySelectorAll('.le-cat-items a.le-sub:not(.le-cat-all)')].map((a) => a.getAttribute('href'))
  })));
  const j = data();
  h.assert.equal(cats.length, j.cats.length, 'one fold per category');
  cats.forEach((c) => h.assert.equal(c.pill, String(c.hrefs.length), c.id + ': the pill counts its apps'));
  const mk = cats.find((c) => c.id === 'makers');
  h.assert(mk && Number(mk.pill) >= 35, 'Quick makers · ' + (mk && mk.pill));
  const shown = new Set([].concat(...cats.map((c) => c.hrefs)).concat(await page.evaluate(() => [...document.querySelectorAll('.le-side .le-nav > a.item')].map((a) => a.getAttribute('href')))));
  const miss = [...hrefsOf(j)].filter((u) => !shown.has(u));
  h.assert(!miss.length, 'not in the drawer: ' + miss.join(', '));
  /* a category opens to show its apps */
  await page.click('.le-side .le-cat[data-cat="design"] summary');
  h.assert(await page.isVisible('.le-side .le-cat[data-cat="design"] a[href="svg-shape-generator/"]'), 'the Shapes app is under Design and social');
  /* the drawer's own search lists the sub-apps directly */
  await page.fill('.le-side [data-le-apps-q]', 'shrink pdf');
  await page.waitForSelector('.le-side [data-le-apps-list] > a[href="compress-pdf/"]');
  await page.fill('.le-side [data-le-apps-q]', 'birthday card');
  h.assert.equal(await page.getAttribute('.le-side [data-le-apps-list] > a', 'href'), 'greeting-card-maker/', 'birthday card: the greeting card maker first');
  await page.keyboard.press('Enter');
  await page.waitForURL(/greeting-card-maker\/$/);
  h.assert.noErrors(page);
};

cases['header search: sub-apps directly, categories with counts, forgiving words'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/teachers/', 'desktop');
  await page.click('.le-top [data-search]');
  await page.keyboard.type('quick makers');
  await page.waitForSelector('.le-dialog a[data-kind="cat"]');
  h.assert(await page.isVisible('.le-dialog a[href="../studio/?make=quote"]'), 'a maker inside Quick makers shows directly');
  h.assert(/Quick makers\s*\d+/.test(await page.textContent('.le-dialog a[data-kind="cat"]')), 'the category with its count');
  for (const [q, want] of [['cut out', '../background-remover/'], ['remvoe backgrund', '../background-remover/'], ['join pdfs', '../merge-pdf/'], ['shape maker', '../svg-shape-generator/'], ['passport photo', '../passport-size-photo-maker/']]) {
    await page.fill('.le-dialog input', q);
    h.assert.equal(await page.getAttribute('.le-dialog .sx-lead a', 'href'), want, '"' + q + '" leads with ' + want);
  }
  await page.keyboard.press('Enter');
  await page.waitForURL(/passport-size-photo-maker\/$/);
  h.assert.noErrors(page);
};

cases['phone: the drawer apps list fits and rows are 44 px'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/image-resizer/', 'phone');
  await page.click('.le-top [data-menu]');
  await page.waitForSelector('.le-side .le-cat');
  h.assert(await page.evaluate(() => document.querySelector('.le-side .le-cat[open][data-cat="photo-tools"]') !== null), 'the category holding this page is open');
  const r = await page.evaluate(() => {
    const side = document.querySelector('.le-side');
    const rows = [...side.querySelectorAll('.le-cat > summary, .le-cat[open] a.le-sub')].map((a) => a.getBoundingClientRect().height);
    return { min: Math.min.apply(null, rows), over: side.querySelector('.le-nav').scrollWidth - side.querySelector('.le-nav').clientWidth };
  });
  h.assert(r.min >= 44, 'rows at least 44 px (' + r.min + ')');
  h.assert(r.over <= 0, 'no sideways scroll in the drawer');
  h.assert.noErrors(page);
};

module.exports = cases;

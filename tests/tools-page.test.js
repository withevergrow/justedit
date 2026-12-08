'use strict';
/* The All tools page (/tools/): no contents panel, the hero's drop zone, the featured row, the sticky bar (search and
   kinds) that takes the header's place while scrolling down, every tool card drawn from the tool sprite with its own
   scene, the search and kinds keeping the families in step, and nothing scrolling sideways on a phone. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.join(__dirname, '..');

async function openAt(browser, base, width, height, theme) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: theme || 'light', isMobile: width < 600, hasTouch: width < 600 });
  await ctx.addInitScript((t) => { try { localStorage.setItem('le-theme', t); } catch (e) {} }, theme || 'light');
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(base + '/tools/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  return page;
}
const scrollTo = async (page, sel) => {
  await page.evaluate((s) => { const el = document.querySelector(s); document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, el.getBoundingClientRect().top + scrollY - 160); }, sel);
  await page.waitForTimeout(500);
};

cases['no contents panel: the tools take the full width, at 1440 and 360 px; nothing scrolls sideways'] = async ({ browser, base, h }) => {
  for (const [w, theme] of [[1440, 'light'], [360, 'light'], [360, 'dark']]) {
    const page = await openAt(browser, base, w, w > 600 ? 900 : 780, theme);
    const r = await page.evaluate(() => ({
      toc: document.querySelectorAll('.le-toc, [data-le-toc]').length,
      main: document.querySelector('.tl-main').getBoundingClientRect().width,
      pg: document.querySelector('.pg').getBoundingClientRect().width,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    h.assert.equal(r.toc, 0, w + ': no contents panel');
    h.assert(r.main > r.pg - 80, w + ': the tools span the page: ' + r.main + ' of ' + r.pg);
    h.assert(r.over <= 0, w + ' ' + theme + ': scrolls sideways by ' + r.over + ' px');
    h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['every tool card has its own drawing from the sprite'] = async ({ browser, base, h }) => {
  const sprite = fs.readFileSync(path.join(ROOT, 'assets/img/tool-scenes.svg'), 'utf8');
  const ids = new Set((sprite.match(/<symbol id="([^"]+)"/g) || []).map((s) => s.slice(12, -1)));
  const page = await openAt(browser, base, 1440, 900);
  const cards = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-tool-dir] .hp-tool:not(.tl-card-feat)'), (a) => {
    const use = a.querySelector('.tl-pic svg use');
    return { href: a.getAttribute('href'), use: use ? use.getAttribute('href') : null, h: a.querySelector('.tl-pic').getBoundingClientRect().height };
  }));
  const feats = await page.$$eval('[data-tool-dir] .tl-card-feat', (a) => a.length);
  const build = require('../scripts/build.js');
  h.assert(cards.length + feats >= build.TOOLS.length, 'cards: ' + cards.length + ' + ' + feats + ' featured');
  const seen = new Set();
  cards.forEach((c) => {
    h.assert(c.use, c.href + ' has no drawing');
    const id = c.use.split('#')[1];
    h.assert(c.use.split('#')[0].endsWith('assets/img/tool-scenes.svg'), c.href + ' drawing is not from the sprite');
    h.assert(ids.has(id), c.href + ' drawing ' + id + ' is not in the sprite');
    h.assert(id !== 's-default', c.href + ' still uses the stand-in drawing; add its scene to scripts/gen-media/tool-scenes.js');
    h.assert(!seen.has(id), c.href + ' shares drawing ' + id + ' with another card');
    seen.add(id);
    h.assert(c.h > 60, c.href + ' drawing is ' + c.h + ' px tall');
  });
  /* One file for every drawing (the dev server sends no-store, so a re-render may fetch it again; production caches it). */
  const files = new Set(cards.map((c) => c.use.split('#')[0]));
  h.assert.equal(files.size, 1, 'drawings come from one sprite file');
  const others = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.svg/.test(r.name) && /assets\/(img|photos)\//.test(r.name) && !/tool-scenes\.svg|hub\/scenes\/|img\/footer\//.test(r.name)).map((r) => r.name));
  h.assert.equal(others.length, 0, 'no per-card picture requests: ' + others.join(', '));
  await page.context().close();
};

cases['search and kinds in the bar keep the families in step'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 1440, 900);
  h.assert(await page.evaluate(() => !!document.querySelector('[data-hs-pillbar] #pg-dir-q[data-dir-search]') && !!document.querySelector('.tl-hero input[type="search"][data-hs-hq]')), 'a search field in the sticky bar, and the hero’s own');
  await page.fill('[data-dir-search]', 'merge');
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({
    pdfShown: !document.querySelector('[data-tl-fam="pdf"]').hidden,
    textFamHidden: document.querySelector('[data-tl-fam="text"]').hidden,
    count: document.querySelector('[data-tl-fam="pdf"] .tl-fam-h small').textContent,
    bar: document.querySelector('.hs-bar').getBoundingClientRect().top,
  }));
  h.assert(r.pdfShown, 'the PDF family with Merge PDF stays');
  h.assert(r.textFamHidden, 'the Text family has no match and is hidden');
  h.assert(/^1 tool$/.test(r.count), 'the family count follows: ' + r.count);
  h.assert(r.bar >= 0 && r.bar < 500, 'the bar stays in view while typing: ' + r.bar);
  await page.fill('[data-dir-search]', '');
  await page.waitForTimeout(200);
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('[data-tl-fam][hidden]').length), 0, 'cleared search shows every family');
  await page.$eval('[data-dir-cat="pdf"]', (b) => b.click());
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => document.querySelector('[data-tl-fam="image"]').hidden), 'PDFs hides the Images family');
  h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
  await page.context().close();
};

module.exports = cases;

/* ---------- Hero, featured row and grid (assets/js/le-hub-hero.js, hub-hero.css, tools-page.css) ---------- */
cases['hero: the warm field and artboard grid, and a drop zone whose jobs follow the file'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 1440, 900);
  const r = await page.evaluate(() => {
    const hero = document.querySelector('.tl-hero.hs[data-hs="tools"]');
    return {
      hero: !!hero, inPg: !!hero.closest('.pg'),
      grid: getComputedStyle(hero.querySelector('.tl-hero-lines')).backgroundImage.split('linear-gradient').length - 1,
      glow: getComputedStyle(hero.querySelector('.tl-hero-glow')).backgroundImage,
      search: !!document.querySelector('[data-hs-pillbar] #pg-dir-q[data-dir-search]'), filterOnMain: document.querySelector('main').hasAttribute('data-tool-dir'),
      pet: !!hero.querySelector('[data-hs-pet]'),
      idle: [].filter.call(hero.querySelectorAll('.hs-acts > li'), (li) => !li.hidden).map((li) => li.textContent.trim()),
      ring: !!document.querySelector('[data-tl-ring], .tl-tile'),
    };
  });
  h.assert(r.hero && !r.inPg, 'the hero is there, outside .pg');
  h.assert(r.grid >= 4 && /radial-gradient/.test(r.glow), 'warm field and artboard grid: ' + r.grid);
  h.assert(r.search && r.filterOnMain, 'the bar search drives the tool filter');
  h.assert(r.pet, 'the cat waits behind the drop card');
  h.assert(!r.ring, 'the old card wall is gone');
  h.assert(r.idle.length === 4, 'four jobs before a file: ' + r.idle.join(', '));
  const kinds = { 'assets/photos/pages/hub/hero/card-lake.webp': ['Remove background', 'Shrink photo size', 'Resize a photo', 'Change format', 'Make a PDF'], 'assets/samples/pdf/invoice.pdf': ['Combine PDFs', 'Compress PDF', 'Split a PDF', 'Save pages as JPG', 'Edit and sign'] };
  for (const f of Object.keys(kinds)) {
    await page.setInputFiles('[data-hs-input]', path.join(ROOT, f));
    await page.waitForSelector('.hs-drop.has-file');
    const shown = await page.evaluate(() => [].filter.call(document.querySelectorAll('.hs-acts > li'), (li) => !li.hidden).map((li) => li.textContent.trim()));
    h.assert.equal(shown.join('|'), kinds[f].join('|'), f + ': jobs for its kind');
  }
  await page.setInputFiles('[data-hs-input]', { name: 'notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK') });
  h.assert.equal((await page.evaluate(() => [].filter.call(document.querySelectorAll('.hs-acts > li'), (li) => !li.hidden).map((li) => li.textContent.trim()))).join('|'), 'Convert to PDF', 'an Office file: convert it');
  h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
  await page.context().close();
};

/* The cursor trail (assets/js/le-grid-trail.js; TL_TRAIL in build-pages.js). The lit cell is found by comparing two
   screenshots, so the check is against the grid the browser actually drew, at whole and fractional widths. */
cases['hero: no floating photos; the cursor trail lights one grid cell inside its lines, then goes idle'] = async ({ browser, base, h }) => {
  for (const [w, theme] of [[1440, 'light'], [1013, 'dark']]) {
    const page = await openAt(browser, base, w, 900, theme);
    h.assert.equal(await page.$$eval('.tl-hero .tl-blob, .tl-hero .tl-ring-text', (l) => l.length), 0, 'the two floating photos are gone');
    h.assert(await page.$('.tl-hero .tl-trail'), 'the trail canvas is in the hero');
    const clip = { x: 230, y: 270, width: 120, height: 80 };
    await page.mouse.move(5, 5);
    const before = (await page.screenshot({ clip })).toString('base64');
    await page.mouse.move(290, 310);
    const after = (await page.screenshot({ clip })).toString('base64');
    await page.waitForTimeout(2300);
    const later = (await page.screenshot({ clip })).toString('base64');
    const r = await page.evaluate(async ([a, b, c]) => {
      const read = async (s) => { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: x.getImageData(0, 0, im.width, im.height).data }; };
      const A = await read(a), B = await read(b), C = await read(c);
      const box = (P, Q) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const i = (y * P.w + x) * 4; if (Math.abs(P.d[i] - Q.d[i]) + Math.abs(P.d[i + 1] - Q.d[i + 1]) + Math.abs(P.d[i + 2] - Q.d[i + 2]) > 2) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } } return [x0, y0, x1, y1]; };
      const [x0, y0, x1, y1] = box(A, B);
      const lum = (x, y) => { const i = (y * A.w + x) * 4; return A.d[i] + A.d[i + 1] + A.d[i + 2]; };
      const my = (y0 + y1) >> 1, mx = (x0 + x1) >> 1;
      /* A grid line is the pixel just outside each edge: darker than the cell on a light page, lighter on a dark one. */
      const edges = [lum(x0 - 1, my) - lum(x0 + 3, my), lum(x1 + 1, my) - lum(x1 - 3, my), lum(mx, y0 - 1) - lum(mx, y0 + 3), lum(mx, y1 + 1) - lum(mx, y1 - 3)];
      return { size: [x1 - x0 + 1, y1 - y0 + 1], edges, gone: box(A, C)[2] === -1, dark: document.documentElement.getAttribute('data-theme') === 'dark' };
    }, [before, after, later]);
    h.assert(r.size[0] === 23 && r.size[1] === 23, w + ' ' + theme + ': one 23 px cell lit between the 1 px lines: ' + r.size);
    h.assert(r.edges.every((d) => (r.dark ? d > 0 : d < 0)), w + ' ' + theme + ': a grid line borders the lit cell on every side: ' + r.edges);
    h.assert(r.gone, w + ' ' + theme + ': the cell fades back to the plain grid');
    h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
    await page.context().close();
  }
  /* Off for touch and coarse pointers, and for reduced motion. */
  const phone = await openAt(browser, base, 390, 844, 'light');
  h.assert(!(await phone.$('.tl-trail')), 'no trail on a touch phone');
  await phone.context().close();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const still = await ctx.newPage();
  await still.goto(base + '/tools/', { waitUntil: 'networkidle' });
  h.assert(!(await still.$('.tl-trail')), 'no trail with reduced motion');
  await ctx.close();
};

cases['hero: a dropped photo goes to its tool page with the file in'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 1440, 900);
  await page.setInputFiles('[data-hs-input]', path.join(ROOT, 'assets/photos/pages/hub/hero/card-lake.webp'));
  await Promise.all([page.waitForURL(/\/image-compressor\//), page.click('[data-hs-act="compress-image"]')]);
  await page.waitForFunction(() => document.querySelectorAll('#list > *').length === 1, null, { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('.tl-app').getAttribute('data-state') === 'ready', null, { timeout: 10000 });
  h.assert(/card-lake/.test(await page.textContent('#list')), 'the compressor has the photo');
  await page.context().close();
};

cases['featured row: four colour-tinted before/after cards; it steps aside while searching or filtering'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 1440, 900);
  const r = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-tp] .tp-card'), (a) => ({
    t: a.querySelector('.tp-t b').textContent, href: a.getAttribute('href'), imgs: a.querySelectorAll('.tp-art img').length, art: a.querySelector('.tp-art').getBoundingClientRect().height,
    bg: getComputedStyle(a).backgroundColor, w: a.getBoundingClientRect().width,
  })));
  h.assert.equal(r.map((x) => x.t).join('|'), 'Remove Background|Compress Image|Merge PDF|Resize & Crop', 'the four picks');
  r.forEach((x) => {
    h.assert(fs.existsSync(path.join(ROOT, x.href.replace(/^\.\.\//, ''), 'index.html')), x.t + ' links to a page: ' + x.href);
    h.assert(x.art > 140, x.t + ' picture is ' + x.art + ' px tall');
  });
  h.assert(r.filter((x) => x.imgs > 0).length >= 3, 'real photos in the pictures');
  h.assert.equal(new Set(r.map((x) => x.bg)).size, 4, 'each card has its own tint');
  h.assert(Math.abs(r[0].w - r[3].w) < 2, 'one row of four');
  await page.fill('[data-dir-search]', 'qr');
  await page.waitForTimeout(150);
  h.assert(!(await page.isVisible('[data-tp]')), 'hidden while searching');
  await page.fill('[data-dir-search]', '');
  await page.waitForTimeout(150);
  h.assert(await page.isVisible('[data-tp]'), 'back when the search is cleared');
  await page.$eval('[data-dir-cat="pdf"]', (b) => b.click());
  await page.waitForTimeout(150);
  h.assert(!(await page.isVisible('[data-tp]')), 'hidden while a kind is picked');
  await page.context().close();
};

cases['grid: four even columns at 1440 px, family accents, and a sticky kinds bar'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 1440, 900);
  const r = await page.evaluate(() => {
    const cols = (s) => getComputedStyle(document.querySelector(s + ' .tl-grid')).gridTemplateColumns.split(' ').length;
    const hue = (s) => getComputedStyle(document.querySelector(s)).getPropertyValue('--tl-hue').trim();
    return { cols: cols('#resize'), feat: document.querySelectorAll('.tl-card-feat, .tl-feat').length, image: hue('[data-tl-fam="image"]'), pdf: hue('[data-tl-fam="pdf"]'), conv: hue('#formats'), dev: hue('[data-tl-fam="dev"]'), sticky: getComputedStyle(document.querySelector('[data-hs-pillbar]')).position };
  });
  h.assert.equal(r.cols, 4, 'four columns');
  h.assert.equal(r.feat, 0, 'no oversized cards in the grid');
  h.assert(new Set([r.image, r.pdf, r.conv, r.dev]).size === 4, 'accents: ' + [r.image, r.pdf, r.conv, r.dev].join(', '));
  h.assert.equal(r.sticky, 'sticky', 'the kinds bar sticks');
  await scrollTo(page, '#pdf-pages');
  const top = await page.evaluate(() => document.querySelector('[data-hs-pillbar]').getBoundingClientRect().top);
  h.assert(top >= 8 && top < 90, 'the bar stays at the top: ' + top);
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ off: document.documentElement.classList.contains('hs-nav-off'), nav: document.querySelector('.le-top').getBoundingClientRect().bottom, bar: document.querySelector('.hs-bar').getBoundingClientRect().top }));
  h.assert(off.off && off.nav <= 0 && off.bar < 20, 'scrolling down, the header leaves and the bar takes its place: ' + JSON.stringify(off));
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  h.assert(!(await page.evaluate(() => document.documentElement.classList.contains('hs-nav-off'))), 'scrolling up brings the header back');
  await page.context().close();
};

cases['reduced motion: the featured pictures stand still'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(base + '/tools/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('[data-tp]').scrollIntoView());
  await page.waitForTimeout(800);
  h.assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest && a.effect.target.closest('[data-tp]') && a.playState === 'running').length), 0, 'nothing loops');
  await ctx.close();
};

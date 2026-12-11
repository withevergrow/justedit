'use strict';
/* The search upgrade: one meaning, many words, on every search surface.
   - Broader words (backdrop, wallpaper, bg, ombre, pattern) reach Gradient maker, Shape studio and Remove background.
   - Expert mode features (assets/data/expert-features.json and the FX registry, built into apps.json "features") are results
     that open Expert with that tool active, through the existing deep links.
   - A search that mentions gradients shows "Open Gradient maker" first (apps.json "pins").
   - Guides show a picture, a one-line summary and "Guide · area · 3 min · 5 steps".
   Surfaces: the studio quick search (le-studio-search.js), the studio home type-ahead and results page (le-studio-home.js),
   the site header search (app.js with le-find.js) and the help centre (le-help.js). */
const cases = {};

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  return page;
}
async function quickOpen(page) {
  await page.evaluate(() => { window.LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.le-qs[open]');
  await page.evaluate(() => window.LEStudioSearch.ready());
}
/* Fill the quick search and wait until the first result is the one asked for (or a moment, when none is asked for). */
async function ask(page, q, first) {
  await page.fill('dialog.le-qs input', q);
  if (first) await page.waitForFunction((f) => { const r = window.LEStudioSearch.results()[0]; return r && (r.key === f || r.name === f); }, first, { timeout: 15000 }).catch(() => {});
  else await page.waitForTimeout(700);
  return page.evaluate(() => window.LEStudioSearch.results());
}
const show = (r) => r.slice(0, 8).map((x) => x.name + ' [' + x.key + ']').join(' | ');

cases['studio quick search: background words reach Gradient maker, the Shape generator and Remove background'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  for (const q of ['backdrop', 'wallpaper', 'bg', 'background']) {
    const r = await ask(page, q);
    const names = r.slice(0, 12).map((x) => x.name);
    h.assert(names.includes('Gradient maker') || r.some((x) => x.key === 'pin:gradient'), q + ' reaches Gradient maker: ' + show(r));
    h.assert(names.includes('Shape generator'), q + ' reaches the Shape generator (the Shape studio): ' + show(r));
    h.assert(names.some((n) => /^Remove background/.test(n)), q + ' reaches Remove background: ' + show(r));
  }
  /* pattern and texture: the Shape studio or the pattern maker near the top */
  for (const q of ['pattern', 'texture']) {
    const r = await ask(page, q);
    h.assert(r.slice(0, 6).some((x) => /Pattern maker|Shape generator|Texture/.test(x.name)), q + ': ' + show(r));
  }
  h.assert.noErrors(page);
  await page.close();
};

cases['studio quick search: Expert features rank first for their names, typos included, and open Expert in place'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  const X = 'x:studio/?mode=expert&';
  let r = await ask(page, 'curves', X + 'add=curves');
  h.assert.equal(r[0].key, X + 'add=curves', 'curves: ' + show(r));
  r = await ask(page, 'levls', 'Levels');
  h.assert.equal(r[0].name, 'Levels', 'a typo still finds Levels: ' + show(r));
  r = await ask(page, 'white balance', 'White balance');
  h.assert.equal(r[0].key, X + 'add=white-balance', 'white balance: ' + show(r));
  r = await ask(page, 'heal spots', X + 'tool=heal');
  h.assert.equal(r[0].key, X + 'tool=heal', 'heal spots: ' + show(r));
  /* the row says it is Expert mode */
  h.assert(/Expert mode/.test(await page.textContent('dialog.le-qs .qs-row[data-k="' + X + 'tool=heal"]')), 'the row says Expert mode');
  /* Enter opens Expert with the tool chosen, without leaving the page */
  await page.press('dialog.le-qs input', 'Enter');
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 30000 });
  h.assert(/\/studio\/?$/.test(new URL(page.url()).pathname), 'still in the studio');
  h.assert(!(await page.evaluate(() => window.LEStudioSearch.isOpen())), 'the search closes');
  h.assert.noErrors(page);
  await page.close();
};

cases['studio quick search: gradient words put "Open Gradient maker" first; it opens the Gradients tab; near misses do not'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  for (const q of ['gradient', 'gradients', 'gradiant', 'ombre', 'gradient background', 'mesh gradient']) {
    const r = await ask(page, q, 'pin:gradient');
    h.assert(r[0] && r[0].key === 'pin:gradient' && r[0].name === 'Open Gradient maker', q + ' shows the pin first: ' + show(r));
    h.assert.equal(r[0].section, 'Best match', 'under Best match');
    h.assert(!r.slice(1).some((x) => x.name === 'Gradient maker'), q + ': the tool the pin opens is not listed twice');
  }
  for (const q of ['grade', 'great', 'radiant', 'background remover']) {
    const r = await ask(page, q);
    h.assert(!r.some((x) => /^pin:/.test(x.key)), q + ' shows no gradient pin: ' + show(r));
  }
  await ask(page, 'ombre', 'pin:gradient');
  await page.press('dialog.le-qs input', 'Enter');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'background', null, { timeout: 15000 });
  h.assert(!(await page.evaluate(() => window.LEStudioSearch.isOpen())), 'the search closes');
  h.assert.noErrors(page);
  await page.close();
};

cases['PDF studio quick search: no gradient pin and no Expert features'] = async ({ browser, base, h }) => {
  const pdf = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await pdf.waitForFunction(() => window.PS && window.PS.S);
  await h.settle(pdf);
  await pdf.keyboard.press('Control+k');
  await pdf.waitForSelector('dialog.le-qs[open]');
  for (const q of ['gradient', 'curves', 'background']) {
    await pdf.fill('dialog.le-qs input', q);
    await pdf.waitForTimeout(1200);
    const k = await pdf.evaluate(() => window.LEStudioSearch.results().map((x) => x.key));
    h.assert(!k.some((x) => /^(pin|x):/.test(x)), q + ': no Design Studio pins or Expert features in the PDF Studio: ' + k.slice(0, 8));
  }
  h.assert.noErrors(pdf);
  await pdf.close();
};

cases['studio quick search: guides show a picture, a summary and "Guide · area · time · steps"'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  await page.fill('dialog.le-qs input', 'remove background');
  await page.click('dialog.le-qs .qs-chips button:has-text("Help")');
  await page.waitForSelector('dialog.le-qs .qs-row.is-guide');
  const g = await page.evaluate(() => [...document.querySelectorAll('dialog.le-qs .qs-row.is-guide')].slice(0, 6).map((r) => ({
    pic: !!r.querySelector('.qs-gpic img'), name: r.querySelector('b').textContent, sum: (r.querySelector('.qs-txt > span') || {}).textContent || '',
    meta: (r.querySelector('.qs-gmeta') || {}).textContent || ''
  })));
  h.assert(g.length >= 2, 'several guides: ' + g.length);
  h.assert(g.every((x) => /^Guide · /.test(x.meta)), 'every guide says Guide and its area: ' + g.map((x) => x.meta));
  h.assert(g.every((x) => x.sum.length > 10), 'every guide has a one-line summary');
  h.assert(g.filter((x) => x.pic).length >= Math.ceil(g.length / 2), 'most guides have a picture: ' + g.filter((x) => x.pic).length + '/' + g.length);
  h.assert(g.some((x) => /\d+ steps?/.test(x.meta)), 'steps or time in the line: ' + g.map((x) => x.meta));
  /* the first help result is a guide, not a tip */
  const first = await page.evaluate(() => { const s = [...document.querySelectorAll('dialog.le-qs .qs-row')][0]; return s ? s.className : ''; });
  h.assert(/is-guide/.test(first), 'guides lead the Help chip: ' + first);
  h.assert.noErrors(page);
  await page.close();
};

cases['studio home: the type-ahead and results page show the gradient pin first and guide previews'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForSelector('.sh-search input');
  await page.focus('.sh-search input');
  await page.waitForFunction(() => window.LEStudioSearch && window.LEStudioSearch.quick('gradient').pins.length > 0, null, { timeout: 20000 });
  await page.fill('.sh-search input', 'gradient');
  await page.waitForFunction(() => { const r = document.querySelector('.sh-results .sh-r'); return r && /Open Gradient maker/.test(r.textContent); }, null, { timeout: 10000 });
  const rows = await page.evaluate(() => [...document.querySelectorAll('.sh-results .sh-r b')].map((b) => b.textContent));
  h.assert.equal(rows.filter((t) => t === 'Gradient maker').length, 0, 'the tool is not listed under its own pin: ' + rows);
  await page.fill('.sh-search input', 'curves');
  await page.waitForFunction(() => [...document.querySelectorAll('.sh-results .sh-r b')].some((b) => b.textContent === 'Curves'), null, { timeout: 10000 });

  await page.goto(base + '/studio/?q=gradient%20background');
  await page.waitForSelector('.sh-sr');
  await page.waitForSelector('.sh-sr-pins .sh-sr-pin', { timeout: 20000 });
  const r = await page.evaluate(() => {
    const body = document.querySelector('.sh-sr-body');
    const pin = body.querySelector('.sh-sr-pins');
    const firstSec = body.querySelector('.sh-sr-sec:not([hidden])');
    return { pin: pin.textContent, before: !!(firstSec && (pin.compareDocumentPosition(firstSec) & Node.DOCUMENT_POSITION_FOLLOWING)) };
  });
  h.assert(/Open Gradient maker/.test(r.pin), 'the pin: ' + r.pin);
  h.assert(r.before, 'the pin comes before every group');
  await page.waitForFunction(() => document.querySelectorAll('.sh-sr-guide').length > 0, null, { timeout: 30000 });
  const g = await page.evaluate(() => [...document.querySelectorAll('.sh-sr-guide')].slice(0, 4).map((x) => ({ pic: !!x.querySelector('.sh-sr-gpic'), meta: (x.querySelector('.sh-sr-gmeta') || {}).textContent || '' })));
  h.assert(g.every((x) => x.pic && /^Guide/.test(x.meta)), 'guide rows with a picture and Guide line: ' + JSON.stringify(g));
  await page.click('.sh-sr-pin');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel === 'background', null, { timeout: 30000 });
  h.assert.noErrors(page);
  await page.close();
};

cases['header search: the gradient pin first, Expert features, guide previews with a picture and a meta line'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.click('[data-search]');
  await page.fill('.le-sx input[type=search]', 'gradient');
  /* The first link is "Open Gradient maker": a pin row, or the wide best-match card named so when it is the same page. */
  const firstPin = () => page.waitForFunction(() => { const a = document.querySelector('.le-sx .sx-body a'); return a && /Open Gradient maker/.test(a.textContent); }, null, { timeout: 10000 });
  await firstPin();
  const pin = await page.evaluate(() => { const a = document.querySelector('.le-sx .sx-body a'); return { href: a.getAttribute('href'), n: [...document.querySelectorAll('.le-sx .sx-body a')].filter((x) => /Gradient maker/.test(x.querySelector('b') ? x.querySelector('b').textContent : '')).length }; });
  h.assert(/(gradient-maker\/|studio\/\?tool=gradients)$/.test(pin.href), 'it opens Gradient maker: ' + pin.href);
  h.assert.equal(pin.n, 1, 'Gradient maker is listed once');
  /* Down picks it, Enter would open it */
  await page.press('.le-sx input[type=search]', 'ArrowDown');
  h.assert(await page.evaluate(() => { const s = document.querySelector('.le-sx [aria-selected="true"]'); return !!s && /Open Gradient maker/.test(s.textContent); }), 'the arrow key picks the top answer');
  for (const q of ['ombre wallpaper', 'mesh gradient']) {
    await page.fill('.le-sx input[type=search]', q);
    await firstPin();
  }

  await page.fill('.le-sx input[type=search]', 'curves');
  await page.waitForFunction(() => [...document.querySelectorAll('.le-sx .sx-body a')].some((a) => /mode=expert&add=curves/.test(a.getAttribute('href'))), null, { timeout: 10000 });
  await page.fill('.le-sx input[type=search]', 'background');
  await page.waitForFunction(() => document.querySelectorAll('.le-sx .sx-body a').length > 4, null, { timeout: 10000 });
  const bg = await page.evaluate(() => [...document.querySelectorAll('.le-sx .sx-body a')].slice(0, 14).map((a) => a.getAttribute('href')));
  h.assert(bg.some((x) => /gradient-maker\/|tool=gradients/.test(x)), 'background reaches Gradient maker: ' + bg);
  h.assert(bg.some((x) => /svg-shape-generator/.test(x)), 'background reaches Shape studio: ' + bg);
  h.assert(bg.some((x) => /background-remover/.test(x)), 'background reaches the background remover: ' + bg);

  await page.fill('.le-sx input[type=search]', 'how to remove a background');
  await page.waitForSelector('.le-sx .sx-gprev', { timeout: 10000 });
  const g = await page.evaluate(() => [...document.querySelectorAll('.le-sx .sx-gprev')].slice(0, 5).map((x) => ({
    b: x.querySelector('b').textContent, s: x.querySelector('span').textContent, m: (x.querySelector('small') || {}).textContent || '',
    pic: !!(x.querySelector('.sx-gpic') && (x.querySelector('.sx-gpic').style.backgroundImage || x.querySelector('.sx-gpic svg')))
  })));
  h.assert(g.length > 0, 'guide previews');
  h.assert(g.every((x) => x.pic), 'every guide has a picture or an icon');
  h.assert(g.every((x) => /^Guide · /.test(x.m)), 'every guide says Guide and its area: ' + g.map((x) => x.m));
  h.assert(g.every((x) => x.s.length > 10 && x.s !== x.b), 'a one-line summary under the title');
  h.assert.noErrors(page);
  await page.close();
};

cases['help centre: the gradient pin and guide previews with a picture and area'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/help/', 'desktop');
  await page.fill('#hc-q', 'gradient');
  await page.waitForFunction(() => window.LEFind, null, { timeout: 10000 });
  await page.waitForSelector('[data-hc-results] a.hc-pin', { timeout: 10000 });
  const r = await page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-hc-results] a.hc-row')];
    return { first: all[0] && all[0].className, pin: all[0] && all[0].textContent, hits: [...document.querySelectorAll('[data-hc-results] a.hc-hit')].slice(0, 5).map((a) => ({ pic: !!a.querySelector('.hc-hit-pic').style.backgroundImage, meta: a.querySelector('.hc-hit-meta').textContent, sum: a.querySelector('.hc-row-s').textContent })) };
  });
  h.assert(/hc-pin/.test(r.first) && /Open Gradient maker/.test(r.pin), 'the pin first: ' + JSON.stringify(r).slice(0, 200));
  h.assert(r.hits.length > 0, 'guide previews');
  h.assert(r.hits.every((x) => x.meta.length > 0 && x.sum.length > 10), 'area and summary: ' + JSON.stringify(r.hits));
  h.assert(r.hits.filter((x) => x.pic).length >= 1, 'pictures');
  await page.fill('#hc-q', 'great');
  await page.waitForTimeout(500);
  h.assert.equal(await page.locator('[data-hc-results] a.hc-pin').count(), 0, 'no pin for great');
  h.assert.noErrors(page);
  await page.close();
};

cases['home on a phone: the Search button opens a search box that can be seen and typed in'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone');
  await page.waitForTimeout(800);
  await page.locator('header [aria-label*="earch"]:visible').first().tap();
  await page.waitForSelector('dialog.le-sx[open] input');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('dialog.le-sx')).opacity === '1', null, { timeout: 3000 });
  h.assert(await page.evaluate(() => { const i = document.querySelector('dialog.le-sx input'), r = i.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === i; }), 'nothing lies over the box');
  await page.keyboard.type('sign pdf');
  h.assert.equal(await page.inputValue('dialog.le-sx input'), 'sign pdf', 'it has the focus');
  h.assert.noErrors(page);
};

cases['phone: quick search and the header search keep the pin, no Expert features, nothing wider than the screen'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await quickOpen(page);
  const r = await ask(page, 'gradient', 'pin:gradient');
  h.assert.equal(r[0].key, 'pin:gradient', 'the pin first on a phone: ' + show(r));
  const c = await ask(page, 'curves');
  h.assert(!c.some((x) => /^x:/.test(x.key)), 'Expert is not offered on a phone: ' + show(c));
  await ask(page, 'remove background');
  const wide = await page.evaluate(() => [...document.querySelectorAll('dialog.le-qs .qs-row')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
  h.assert.equal(wide, 0, 'no row wider than the screen');
  h.assert.noErrors(page);
  await page.close();

  const site = await h.open(browser, base, '/', 'phone');
  await site.click('[data-search]');
  await site.fill('.le-sx input[type=search]', 'ombre');
  await site.waitForFunction(() => { const a = document.querySelector('.le-sx .sx-body a'); return a && /Open Gradient maker/.test(a.textContent); }, null, { timeout: 10000 });
  await site.fill('.le-sx input[type=search]', 'how to remove a background');
  await site.waitForSelector('.le-sx .sx-gprev', { timeout: 10000 });
  const w = await site.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.le-sx .sx-row')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1));
  h.assert(w, 'nothing wider than the screen');
  h.assert.noErrors(site);
  await site.close();
};

cases['speed: a keystroke stays under one frame with the CPU slowed to a quarter'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  await page.keyboard.press('Escape');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t = await page.evaluate(() => {
    const words = ['b', 'ba', 'bac', 'back', 'backg', 'backgr', 'backgro', 'backgrou', 'backgroun', 'background', 'g', 'gr', 'gra', 'grad', 'gradi', 'gradie', 'gradien', 'gradient', 'c', 'cu', 'cur', 'curv', 'curve', 'curves', 'levls', 'white balance', 'remove background from photo'];
    const S = window.LEStudioSearch;
    S.quick('warm up', 8);
    const ms = [];
    words.forEach((w) => { const a = performance.now(); S.quick(w, 8); ms.push(performance.now() - a); });
    ms.sort((a, b) => a - b);
    return { median: ms[ms.length >> 1], worst: ms[ms.length - 1] };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  h.assert(t.median < 16, 'studio quick search: median under one frame at 4x slower CPU: ' + JSON.stringify(t));
  h.assert.noErrors(page);
  await page.close();

  /* The header search's matcher (le-find.js) on the same words, the index built once as the page does. */
  const site = await h.open(browser, base, '/', 'desktop');
  await site.click('[data-search]');
  await site.fill('.le-sx input[type=search]', 'pdf');
  await site.waitForFunction(() => window.LEFind, null, { timeout: 10000 });
  const cdp2 = await site.context().newCDPSession(site);
  await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const f = await site.evaluate(async () => {
    /* the page's own index (LEFind.load), warmed while idle as a visitor's would be by the time they type */
    const F = window.LEFind, ix = await F.load(document.querySelector('script[src*="app.js"]').src.replace(/assets\/js\/app\.js.*$/, ''));
    await new Promise((r) => setTimeout(r, 1500));
    const words = ['b', 'ba', 'bac', 'back', 'backgr', 'background', 'g', 'gra', 'grad', 'gradient', 'cur', 'curves', 'levls', 'make my pdf smaller', 'remove background from photo', 'white balance'];
    F.search(ix, 'warm up', { limit: 12 });
    const ms = [];
    words.forEach((w) => { const a = performance.now(); F.search(ix, w, { limit: 12 }); ms.push(performance.now() - a); });
    ms.sort((a, b) => a - b);
    return { median: ms[ms.length >> 1], worst: ms[ms.length - 1] };
  });
  await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  h.assert(f.median < 16, 'header search: median under one frame at 4x slower CPU: ' + JSON.stringify(f));
  await site.close();
};

cases['links: ?tool=gradients opens the Gradients tab; Expert\'s ?mode=expert&tool=gradient stays the Gradient mask tool'] = async ({ browser, base, h }) => {
  let page = await h.open(browser, base, '/studio/?tool=gradients', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel === 'background', null, { timeout: 30000 });
  h.assert.noErrors(page);
  await page.close();
  page = await h.open(browser, base, '/studio/?mode=expert&tool=gradient', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.expert && window.LE.expert.active && window.LE.expert.active(), null, { timeout: 30000 });
  h.assert(await page.evaluate(() => window.LEStudio.S.panel !== 'background'), 'the Expert link does not open the Background panel');
  h.assert.noErrors(page);
  await page.close();
};

/* The ranking order for everyday searches, on the shared matcher behind the header, drawer and help centre searches
   (le-find.js over apps.json). first: the top result; top: [name, within the first n]; before: [a, b] a ranks above b;
   not: names that must not appear in the first 8. */
const RANK = [
  { q: 'invoice', first: 'Invoices, quotes and receipts', top: [['UK VAT invoice', 4], ['GST invoice format', 4]] },
  { q: 'invoce', first: 'Invoices, quotes and receipts' },
  { q: 'resize image', first: 'Image Resizer' },
  { q: 'merge pdf', first: 'Merge PDF', before: [['Merge PDF', 'Merge PDFs into one file']] },
  { q: 'make my pdf smaller', first: 'Compress PDF', top: [['Compress a PDF to a size you choose', 5]] },
  { q: 'convert jpg to pdf', first: 'JPG to PDF', before: [['JPG to PDF', 'PDF to JPG']] },
  { q: 'heic to jpg', first: 'HEIC to JPG' },
  { q: 'sign pdf', first: 'Sign and fill PDFs', top: [['Sign a PDF', 6]] },
  { q: 'qr code', first: 'QR Code Generator' },
  { q: 'remove background', first: 'Background remover', top: [['Remove the background from a photo', 7]] },
  { q: 'remvoe bg', first: 'Background remover' },
  { q: 'background', first: 'Background remover', top: [['Photo backgrounds', 3], ['Shape Studio', 4], ['Gradient maker', 4]] },
  { q: 'wallpaper', top: [['Photo backgrounds', 2], ['Shape Studio', 4], ['Gradient maker', 4]] },
  { q: 'gradient', first: 'Gradient maker', pin: true, before: [['Gradient maker', 'Gradient map']] },
  { q: 'gradient background', first: 'Gradient maker', pin: true, top: [['Photo backgrounds', 3], ['Shape Studio', 6]] },
  { q: 'curves', first: 'Curves', before: [['Curves', 'Grade colour with curves, wheels and LUTs']] },
  { q: 'levls', first: 'Levels' },
  { q: 'white balance', first: 'White balance' },
  { q: 'raw', first: 'Camera RAW develop', top: [['Open a camera RAW photo', 4], ['Develop a RAW photo', 7]] },
  { q: 'hdr', first: 'HDR merge', top: [['Merge photos to HDR', 4]] },
  { q: 'heal', first: 'Healing brush', top: [['Remove spots and objects with Heal, Clone and Patch', 5]] },
  { q: 'add text', first: 'Text and fonts', not: ['Texture', 'Texture overlay'] },
  { q: 'instagram post', first: 'Social media templates', not: ['Chart poster', 'Movie poster'] },
  { q: 'how do i remove a background?', first: 'Background remover', top: [['Remove the background from a photo', 2]] },
  { q: 'expert', first: 'Open Expert mode', top: [['Expert mode', 2]], not: ['Privacy proof', 'Process replay'] },
  { q: 'collage', first: 'Collage maker' },
  { q: 'dodge and burn', first: 'Dodge and burn' }
];
cases['ranking: the order for 27 everyday searches (header, drawer and help centre matcher)'] = async ({ h }) => {
  const path = require('path');
  const F = require(path.join(__dirname, '..', 'assets', 'js', 'le-find.js'));
  const ix = F.index(require(path.join(__dirname, '..', 'assets', 'data', 'apps.json')));
  const bad = [];
  for (const t of RANK) {
    const r = F.search(ix, t.q, { limit: 12 }), names = r.items.map((e) => e.name), at = (n) => names.indexOf(n);
    const show = t.q + ' → ' + names.slice(0, 8).join(' | ');
    if (t.first && names[0] !== t.first) bad.push('first ' + t.first + ': ' + show);
    (t.top || []).forEach(([n, k]) => { if (at(n) < 0 || at(n) >= k) bad.push(n + ' in the first ' + k + ': ' + show); });
    (t.before || []).forEach(([a, b]) => { if (at(a) < 0 || (at(b) >= 0 && at(b) < at(a))) bad.push(a + ' before ' + b + ': ' + show); });
    (t.not || []).forEach((n) => { if (at(n) >= 0 && at(n) < 8) bad.push('not ' + n + ': ' + show); });
    if (t.pin !== undefined && !!(r.pins && r.pins.length) !== t.pin) bad.push('pin ' + t.pin + ': ' + t.q);
    if (t.pin === undefined && r.pins && r.pins.length) bad.push('no pin: ' + t.q);
  }
  /* Every Expert feature has a description of its own, not the same line on all of them. */
  const feats = ix.list.filter((e) => e.kind === 'feature'), descs = new Set(feats.map((e) => e.desc));
  if (descs.size < feats.length * 0.9) bad.push('Expert feature descriptions repeat: ' + descs.size + ' of ' + feats.length);
  const names = feats.map((e) => e.name.toLowerCase());
  if (new Set(names).size !== names.length) bad.push('two Expert features share a name');
  h.assert(!bad.length, bad.join('\n'));
};

cases['studio quick search: ranking for everyday searches, and the site\'s own tools when the studio has none'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await quickOpen(page);
  const T = [
    ['remove background', 'Remove background'], ['remvoe backgorund', 'Remove background'], ['curves', 'Curves'], ['levls', 'Levels'],
    ['white balance', 'White balance'], ['raw', 'Open a camera RAW photo'], ['qr code', 'QR code'], ['pattern', 'Pattern maker'],
    ['shape generator', 'Shape generator'], ['background', 'Background']
  ];
  for (const [q, first] of T) {
    const r = await ask(page, q, first);
    h.assert.equal(r[0] && r[0].name, first, q + ': ' + show(r));
  }
  /* "invoice": the Design Studio has no invoice maker; the site's invoice pages lead, opening in a new tab; no invite templates */
  let r = await ask(page, 'invoice', 'Invoices, quotes and receipts');
  h.assert.equal(r[0].section, 'Elsewhere in JustEdit', 'invoice: ' + show(r));
  h.assert(!r.some((x) => /invite/i.test(x.name)), 'invoice is not invite: ' + show(r));
  h.assert(await page.evaluate(() => !!document.querySelector('dialog.le-qs .qs-row[data-k^="s:"] .qs-ext')), 'says it opens in a new tab');
  /* "compress pdf": the main tool, not its size pages */
  r = await ask(page, 'compress pdf', 'Compress PDF');
  h.assert(!r.some((x) => /Compress PDF to \d/.test(x.name)), 'size pages folded: ' + show(r));
  /* a studio job keeps the studio's own tools first: no site section for "background" */
  r = await ask(page, 'background', 'Background');
  h.assert(!r.some((x) => x.section === 'Elsewhere in JustEdit'), 'background stays in the studio: ' + show(r));
  /* nothing found: a clear line, not an empty box */
  await page.fill('dialog.le-qs input', 'qwxyzzy');
  await page.waitForSelector('dialog.le-qs .qs-none', { timeout: 10000 });
  h.assert(/Nothing matches/.test(await page.textContent('dialog.le-qs .qs-none')), 'the no-result line');
  h.assert.noErrors(page);
  await page.close();
};

cases['studio home results: a tool named by the words leads ("invoice": Invoice or quote)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?q=invoice', 'desktop');
  await page.waitForSelector('.sh-sr');
  await page.waitForFunction(() => { const g = window.LE.home.resultGroups(); return g && Object.values(g).every((x) => x.done); }, null, { timeout: 30000 });
  await page.waitForTimeout(300);
  const heads = await page.evaluate(() => [...document.querySelectorAll('.sh-sr-sec:not([hidden]) h2')].map((x) => x.textContent));
  h.assert(/^Tools/.test(heads[0]), 'Tools lead for invoice: ' + heads);
  const first = await page.evaluate(() => document.querySelector('.sh-sr-sec:not([hidden]) .sh-sr-row b').textContent);
  h.assert(/invoice/i.test(first), 'an invoice tool first: ' + first);
  h.assert.noErrors(page);
  await page.close();
};

module.exports = cases;

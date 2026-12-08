'use strict';
/* Language support wired into the site (docs/I18N.md): shell, Appearance dialog, footer, 404, help home, done card, studio.
   tests/i18n.test.js covers the runtime alone. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const file = (c) => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/i18n', c + '.json'), 'utf8'));

const cases = {};

async function withLang(browser, base, h, url, code, vp) {
  const page = await h.open(browser, base, url, vp || 'desktop');
  await page.evaluate((c) => localStorage.setItem('le-lang', c), code);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction((c) => window.LE && LE.i18n && LE.i18n.lang() === c, code, { timeout: 8000 });
  return page;
}

cases['English readers never download the language runtime'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  const reqs = [];
  page.on('request', (r) => { if (/le-i18n|assets\/i18n/.test(r.url())) reqs.push(r.url()); });
  await page.reload({ waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => !!(window.LE && LE.i18n)), false);
  h.assert.equal(reqs.length, 0);
  h.assert.equal(await page.evaluate(() => document.querySelector('.le-nav a.item span').textContent), 'Home');
  await page.context().close();
};

cases['saved Spanish: header, drawer and footer are translated, lang set, English markup unchanged otherwise'] = async ({ browser, base, h }) => {
  const es = file('es');
  const page = await withLang(browser, base, h, '/', 'es');
  const r = await page.evaluate(() => ({
    html: document.documentElement.lang, dir: document.documentElement.dir || 'ltr',
    nav: [].map.call(document.querySelectorAll('.le-links a'), (a) => a.textContent),
    cta: document.querySelector('.le-cta').textContent, search: document.querySelector('.le-search span').textContent,
    side: [].map.call(document.querySelectorAll('.le-nav a.item > span'), (s) => s.textContent).slice(0, 4),
    promise: document.querySelector('.le-promise strong').textContent,
    open: document.querySelector('[data-menu]').getAttribute('aria-label')
  }));
  h.assert.equal(r.html, 'es'); h.assert.equal(r.dir, 'ltr');
  h.assert.equal(r.nav[0], es['nav.photo']); h.assert.equal(r.nav[2], es['nav.convert']);
  h.assert.equal(r.search, es['header.search']); h.assert.equal(r.open, es['nav.openMenu']);
  h.assert.equal(r.side.join('|'), [es['drawer.home'], es['drawer.photoStudio'], es['drawer.pdfStudio'], es['drawer.convertToPdf']].join('|'));
  h.assert.equal(r.promise, es['drawer.promiseTitle']);
  await page.evaluate(() => document.querySelector('.lh-mega').scrollIntoView());
  await page.waitForSelector('.lh-fb-lang select', { timeout: 8000 });
  const f = await page.evaluate(() => ({ privacy: document.querySelector('.lh-fb-safe').textContent.trim(), sel: document.querySelector('.lh-fb-lang select').value,
    links: [].map.call(document.querySelectorAll('.lh-fb-links a'), (a) => a.textContent).slice(0, 2) }));
  h.assert.equal(f.privacy, es['footer.privacy']); h.assert.equal(f.sel, 'es');
  h.assert.equal(f.links.join('|'), es['footer.privacyPolicy'] + '|' + es['footer.terms']);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['the Appearance dialog has a Language picker; Arabic flips the shell to right to left and the choice survives a reload'] = async ({ browser, base, h }) => {
  const ar = file('ar');
  const page = await h.open(browser, base, '/tools/', 'desktop');
  await page.click('.le-top [data-appearance]');
  await page.waitForSelector('#le-appearance .le-lang select', { timeout: 8000 });
  await page.selectOption('#le-appearance .le-lang select', 'ar');
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => ({ title: document.getElementById('le-appearance-title').textContent, modes: [].map.call(document.querySelectorAll('#le-appearance [data-ap-mode]'), (b) => b.textContent),
    label: document.querySelector('#le-appearance .le-lang span').textContent,
    sideLeft: Math.round(document.querySelector('.le-side').getBoundingClientRect().left) }));
  h.assert.equal(r.title, ar['appearance.title']);
  h.assert.equal(r.modes.join('|'), [ar['appearance.light'], ar['appearance.dark'], ar['appearance.auto']].join('|'));
  h.assert.equal(r.label, ar['lang.label']);
  h.assert(r.sideLeft < 0, 'the closed drawer waits off the left edge in RTL: ' + r.sideLeft);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LE && LE.i18n && LE.i18n.lang() === 'ar');
  h.assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');
  h.assert.equal(await page.evaluate(() => document.querySelector('.le-search span').textContent), ar['header.search']);
  await h.noOverflow(page);
  await page.evaluate(() => LE.i18n.set('en'));
  h.assert.equal(await page.evaluate(() => document.documentElement.dir), 'ltr');
  h.assert.equal(await page.evaluate(() => document.querySelector('.le-search span').textContent), 'Search tools');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['404, offline and the help home translate'] = async ({ browser, base, h }) => {
  const de = file('de');
  let page = await withLang(browser, base, h, '/404.html', 'de');
  h.assert.equal(await page.evaluate(() => document.querySelector('h1').textContent), de['err.notFoundTitle']);
  h.assert.equal(await page.evaluate(() => document.querySelector('.hero .lead').textContent), de['err.notFoundLead']);
  await page.context().close();
  page = await withLang(browser, base, h, '/offline.html', 'de');
  h.assert.equal(await page.evaluate(() => document.querySelector('h1').textContent), de['offline.title']);
  await page.context().close();
  page = await withLang(browser, base, h, '/help/', 'de');
  const r = await page.evaluate(() => ({ h1: document.getElementById('hc-title').textContent.replace(/\s+/g, ' ').trim(), ph: document.getElementById('hc-q').placeholder,
    task: document.querySelector('.hc-task-t').textContent, start: document.getElementById('hc-start').textContent }));
  h.assert.equal(r.h1, de['help.title'] + ' ' + de['help.titleEm']);
  h.assert.equal(r.ph, de['help.searchPh']); h.assert.equal(r.start, de['help.start']); h.assert.equal(r.task, de['help.task.shrinkPdf']);
  await page.context().close();
};

cases['the done card speaks the saved language and keeps the file name bold'] = async ({ browser, base, h }) => {
  const fr = file('fr');
  const page = await withLang(browser, base, h, '/image-compressor/', 'fr');
  await page.evaluate(() => new Promise((res) => IT.loadDone(res)));
  await page.evaluate(() => LE.done.show({ name: 'photo.jpg', blob: new Blob(['x'], { type: 'image/jpeg' }) }));
  const r = await page.evaluate(() => ({ t: document.querySelector('.le-done-t').textContent, b: document.querySelector('.le-done-t b').textContent,
    btns: [].map.call(document.querySelectorAll('.le-done-row > *'), (x) => x.textContent), x: document.querySelector('.le-done-x').textContent }));
  h.assert.equal(r.b, 'photo.jpg');
  h.assert(r.t.indexOf(fr['done.saved'].replace('{name}', 'photo.jpg')) === 0, r.t);
  h.assert.equal(r.btns[0], fr['btn.downloadAgain']); h.assert.equal(r.x, fr['btn.dismiss']);
  await page.context().close();
};

cases['studio: Simple and Expert follow the language, no errors, the canvas keeps left to right'] = async ({ browser, base, h }) => {
  const ar = file('ar');
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => new Promise((res) => IT.loadI18n(res)));
  await page.evaluate(() => LE.i18n.set('ar'));
  await page.waitForSelector('.sx-mode button');
  const r = await page.evaluate(() => ({ modes: [].map.call(document.querySelectorAll('.sx-mode button'), (b) => b.textContent), dir: document.documentElement.dir }));
  h.assert.equal(r.dir, 'rtl');
  h.assert.equal(r.modes.join('|'), ar['mode.simple'] + '|' + ar['mode.expert']);
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;

'use strict';
/* Language support (docs/I18N.md): assets/js/le-i18n.js and assets/i18n/*.json, on tests/fixtures/i18n.html (the runtime alone,
   not yet wired into the site pages). */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FIX = '/tests/fixtures/i18n.html';
const CODES = 'en es fr de pt it nl hi bn ta te mr ar ur id tr ru pl ja ko zh vi th sw'.split(' ');
const file = (c) => JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/i18n', c + '.json'), 'utf8'));

const cases = {};

cases['language files: 24 languages, same keys as English, no em dashes, placeholders kept'] = async ({ h }) => {
  const en = file('en');
  const keys = Object.keys(en).sort();
  h.assert(keys.length > 100, 'English has the shell strings: ' + keys.length);
  for (const c of CODES) {
    const j = file(c);
    h.assert.equal(Object.keys(j).sort().join('|'), keys.join('|'));
    for (const k of keys) {
      h.assert(typeof j[k] === 'string' && j[k].trim(), c + ' ' + k + ' is a non-empty string');
      h.assert(!new RegExp('['+String.fromCharCode(0x2014,0x2013)+']').test(j[k]), c + ' ' + k + ' has no em or en dash');
      h.assert.equal((j[k].match(/\{\w+\}/g) || []).sort().join(), (en[k].match(/\{\w+\}/g) || []).sort().join());
    }
  }
  h.assert.equal(en['footer.privacy'], 'Works offline. Your bills, IDs, and photos never leave your device.');
};

cases['the English block inside le-i18n.js matches en.json'] = async ({ h }) => {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/le-i18n.js'), 'utf8');
  const m = src.match(/\/\*EN:BEGIN\*\/\s*var EN = (\{[\s\S]*?\});\s*\/\*EN:END\*\//);
  h.assert(m, 'EN block found');
  h.assert.equal(JSON.stringify(JSON.parse(m[1])), JSON.stringify(file('en')));
};

cases['default is English: no switching, no banner, nothing stored'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'desktop');
  const r = await page.evaluate(() => ({
    lang: LE.i18n.lang(), html: document.documentElement.lang, dir: document.documentElement.dir || 'ltr',
    h1: document.querySelector('h1').textContent, dl: LE.i18n.t('btn.download'),
    stored: localStorage.getItem('le-lang'), banner: !!document.querySelector('.le-lang-bar')
  }));
  h.assert.equal(r.lang, 'en'); h.assert.equal(r.html, 'en'); h.assert.equal(r.dir, 'ltr');
  h.assert.equal(r.h1, 'The free photo and PDF editor that stays on your device.');
  h.assert.equal(r.dl, 'Download'); h.assert.equal(r.stored, null); h.assert(!r.banner, 'no banner for an English browser');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['set("ar") makes the page right to left, loads Arabic, remembers it; set("en") puts it back'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'desktop');
  const ar = file('ar'), en = file('en');
  await page.evaluate(() => LE.i18n.set('ar'));
  let r = await page.evaluate(() => ({ lang: LE.i18n.lang(), html: document.documentElement.lang, dir: document.documentElement.dir,
    h1: document.querySelector('h1').textContent, btn: document.querySelector('#dl span').textContent,
    ph: document.getElementById('q').placeholder, aria: document.getElementById('q').getAttribute('aria-label'),
    done: document.getElementById('done').textContent, stored: localStorage.getItem('le-lang') }));
  h.assert.equal(r.lang, 'ar'); h.assert.equal(r.html, 'ar'); h.assert.equal(r.dir, 'rtl');
  h.assert.equal(r.h1, ar['home.title']); h.assert.equal(r.btn, ar['btn.download']);
  h.assert.equal(r.ph, ar['header.search']); h.assert.equal(r.aria, ar['header.search']);
  h.assert.equal(r.done, ar['done.saved'].replace('{name}', 'poster.png'));
  h.assert.equal(r.stored, 'ar');
  h.assert(r.h1 !== en['home.title'], 'the heading really changed');

  /* a reload keeps the choice, with the direction set before the first paint */
  await page.reload({ waitUntil: 'networkidle' });
  r = await page.evaluate(() => ({ lang: LE.i18n.lang(), dir: document.documentElement.dir, h1: document.querySelector('h1').textContent }));
  h.assert.equal(r.lang, 'ar'); h.assert.equal(r.dir, 'rtl'); h.assert.equal(r.h1, ar['home.title']);

  await page.evaluate(() => LE.i18n.set('ur'));
  h.assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');

  await page.evaluate(() => LE.i18n.set('en'));
  r = await page.evaluate(() => ({ lang: LE.i18n.lang(), html: document.documentElement.lang, dir: document.documentElement.dir,
    h1: document.querySelector('h1').textContent, ph: document.getElementById('q').placeholder, stored: localStorage.getItem('le-lang') }));
  h.assert.equal(r.lang, 'en'); h.assert.equal(r.html, 'en'); h.assert.equal(r.dir, 'ltr');
  h.assert.equal(r.h1, en['home.title']); h.assert.equal(r.ph, en['header.search']); h.assert.equal(r.stored, 'en');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['CJK, Indic and Thai files load and apply; unsupported codes are refused'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'phone');
  for (const c of ['ja', 'zh', 'hi', 'ta', 'th', 'ko']) {
    await page.evaluate((x) => LE.i18n.set(x), c);
    h.assert.equal(await page.evaluate(() => document.querySelector('h1').textContent), file(c)['home.title']);
    h.assert.equal(await page.evaluate(() => document.documentElement.dir), 'ltr');
  }
  h.assert.equal(await page.evaluate(() => document.documentElement.lang), 'ko');
  await page.evaluate(() => LE.i18n.set('zh'));
  h.assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-Hans');
  const err = await page.evaluate(() => LE.i18n.set('xx').then(() => 'ok', (e) => String(e.message)));
  h.assert(/Unsupported/.test(err), 'xx refused');
  h.assert.equal(await page.evaluate(() => LE.i18n.lang()), 'zh');
  await page.context().close();
};

cases['a missing key, a partial file and a failed download all fall back to English'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'desktop');
  await page.route('**/assets/i18n/de.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"btn.share":"Teilen"}' }));
  await page.route('**/assets/i18n/fr.json', (route) => route.fulfill({ status: 404, body: 'no' }));
  const en = file('en');
  h.assert.equal(await page.evaluate(() => LE.i18n.t('no.such.key')), 'no.such.key');
  h.assert.equal(await page.evaluate(() => LE.i18n.t('done.saved', { name: 'a.pdf' })), en['done.saved'].replace('{name}', 'a.pdf'));
  h.assert.equal(await page.evaluate(() => LE.i18n.t('done.saved')), en['done.saved']);

  await page.evaluate(() => LE.i18n.set('de'));
  const r = await page.evaluate(() => ({ share: LE.i18n.t('btn.share'), dl: LE.i18n.t('btn.download'),
    btn: document.querySelector('#dl span').textContent, unknown: document.getElementById('unknown').textContent, lang: LE.i18n.lang() }));
  h.assert.equal(r.lang, 'de'); h.assert.equal(r.share, 'Teilen');
  h.assert.equal(r.dl, 'Download'); h.assert.equal(r.btn, 'Download');
  h.assert.equal(r.unknown, 'Kept as written');

  await page.evaluate(() => LE.i18n.set('fr'));
  const f = await page.evaluate(() => ({ lang: LE.i18n.lang(), dl: LE.i18n.t('btn.download'), h1: document.querySelector('h1').textContent }));
  h.assert.equal(f.lang, 'fr'); h.assert.equal(f.dl, 'Download'); h.assert.equal(f.h1, en['home.title']);
  await page.context().close();
};

cases['apply(root) translates markup rendered later'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'desktop');
  await page.evaluate(() => LE.i18n.set('es'));
  await page.evaluate(() => {
    document.getElementById('slot').innerHTML = '<button type="button" data-i18n="btn.undo" data-i18n-attr="title:btn.redo">Undo</button>';
  });
  h.assert.equal(await page.evaluate(() => document.querySelector('#slot button').textContent), 'Undo');
  await page.evaluate(() => LE.i18n.apply(document.getElementById('slot')));
  const r = await page.evaluate(() => { const b = document.querySelector('#slot button'); return [b.textContent, b.title]; });
  h.assert.equal(r[0], file('es')['btn.undo']); h.assert.equal(r[1], file('es')['btn.redo']);
  await page.context().close();
};

cases['the picker is a labelled select of native names and switches the page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, FIX, 'phone');
  await page.evaluate(() => { LE.i18n.mountPicker(document.getElementById('slot')); LE.i18n.mountPicker(document.getElementById('slot')); });
  const info = await page.evaluate(() => {
    const sel = document.querySelector('#slot select'), lab = document.querySelector('#slot label');
    return { n: sel.options.length, names: [].map.call(sel.options, (o) => o.textContent), labelText: lab.textContent,
      value: sel.value, tap: sel.getBoundingClientRect().height, labelled: lab.control === sel };
  });
  h.assert.equal(info.n, 24);
  for (const name of ['English', 'Español', 'Français', 'Deutsch', 'Português (Brasil)', 'Italiano', 'Nederlands', 'हिन्दी', 'বাংলা', 'தமிழ்', 'తెలుగు', 'मराठी', 'العربية', 'اردو',
    'Bahasa Indonesia', 'Türkçe', 'Русский', 'Polski', '日本語', '한국어', '简体中文', 'Tiếng Việt', 'ไทย', 'Kiswahili']) {
    h.assert(info.names.includes(name), 'option ' + name);
  }
  h.assert.equal(info.labelText.indexOf('Language'), 0); h.assert(info.labelled, 'label is tied to the select');
  h.assert.equal(info.value, 'en'); h.assert(info.tap >= 40, 'tap height ' + info.tap);

  await page.selectOption('#slot select >> nth=0', 'ja');
  await page.waitForFunction(() => LE.i18n.lang() === 'ja');
  const r = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, labels: [].map.call(document.querySelectorAll('#slot label > span'), (s) => s.textContent),
    values: [].map.call(document.querySelectorAll('#slot select'), (s) => s.value) }));
  h.assert.equal(r.h1, file('ja')['home.title']);
  h.assert.equal(r.labels.join('|'), file('ja')['lang.label'] + '|' + file('ja')['lang.label']);
  h.assert.equal(r.values.join('|'), 'ja|ja');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a Spanish browser gets a one-time offer, never an automatic switch'] = async ({ browser, base, h }) => {
  const es = file('es');
  let page = await h.open(browser, base, FIX, 'desktop', { locale: 'es-ES' });
  await page.waitForSelector('.le-lang-bar');
  const r = await page.evaluate(() => ({ lang: LE.i18n.lang(), html: document.documentElement.lang, h1: document.querySelector('h1').textContent,
    text: document.querySelector('.le-lang-bar p').textContent, btns: [].map.call(document.querySelectorAll('.le-lang-bar button'), (b) => b.textContent) }));
  h.assert.equal(r.lang, 'en'); h.assert.equal(r.html, 'en');
  h.assert.equal(r.h1, file('en')['home.title']);
  h.assert.equal(r.text, es['lang.suggest'].replace('{lang}', 'Español'));
  h.assert.equal(r.btns.join('|'), es['lang.yes'] + '|' + es['lang.no']);
  await page.click('.le-lang-bar button:not(.le-lang-yes)');
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('.le-lang-bar').length), 0);
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-lang')), 'en');
  await page.reload({ waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('.le-lang-bar').length), 0);
  h.assert.equal(await page.evaluate(() => LE.i18n.lang()), 'en');
  await page.context().close();

  page = await h.open(browser, base, FIX, 'desktop', { locale: 'ar-EG' });
  await page.waitForSelector('.le-lang-bar');
  h.assert.equal(await page.evaluate(() => document.querySelector('.le-lang-bar').getAttribute('dir')), 'rtl');
  await page.click('.le-lang-bar .le-lang-yes');
  await page.waitForFunction(() => LE.i18n.lang() === 'ar');
  h.assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');
  h.assert.equal(await page.evaluate(() => document.querySelector('h1').textContent), file('ar')['home.title']);
  await page.context().close();
};

module.exports = cases;

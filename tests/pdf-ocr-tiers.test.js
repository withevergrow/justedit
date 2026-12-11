'use strict';
/* Reading quality and languages for the text reader (assets/js/le-pdf-ocr.js; spec 2026-11-23 sections 3.1, 3.2, 3.4 and 7,
 * contract C1): the classic language table and its pins (scripts/fetch-ocr-data.js), plan() sizes and routes per tier,
 * the Scan panel's language picker (search, groups, Detect first, up to 3, sizes, remembered, migrated from le-ocr-lang)
 * and quality choice (four plain choices, remembered, arrow keys), the weak-page offers, phone sizes, recognize() and
 * pageModel() shapes in PDF points, and the fall back to the classic reader when the standard one cannot run.
 * Hugging Face and the backup host are blocked, so model bytes come from this site's copy; cases that need the standard
 * reader's model files skip without them (node scripts/fetch-paddle-ocr.js small). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const build = require('../scripts/build.js');
const ocrData = require('../scripts/fetch-ocr-data.js');
const cases = {};

const ROOT = path.resolve(__dirname, '..');
const CAT = 'assets/js/le-pdf-ocr.js';
const ALLOW = [/ERR_FAILED/, /status of 404/];
const MODEL_RE = /\/tesseract\/|traineddata|\/models\/ocr\/paddle\/.*\.onnx|\/vendor\/ort|le-ocr-paddle-worker|le-model-fetch/;
const TECH = /\bOCR\b|Tesseract|Paddle|WASM|WebAssembly|ONNX/i;
const havePaddle = () => ['ppocr6-small-det', 'ppocr6-small-rec'].every((id) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/paddle', id + '.onnx')));
const skip = (why) => console.log('       skip: ' + why + ' (node scripts/fetch-paddle-ocr.js small)');

/* storage: localStorage values to start with (as a returning visitor has them) */
async function studio(h, browser, base, viewport, storage) {
  const opts = storage ? { storageState: { cookies: [], origins: [{ origin: base, localStorage: Object.keys(storage).map((k) => ({ name: k, value: storage[k] })) }] } } : undefined;
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop', opts);
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await h.need(page, ['ocr']);
  return page;
}
async function withScan(h, browser, base, viewport, storage) {
  const page = await studio(h, browser, base, viewport, storage);
  const b64 = fs.readFileSync(h.FIXTURE('scanned.pdf')).toString('base64');
  await page.evaluate(async (b) => {
    const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    await PS.addFiles([new File([u], 'scanned.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForFunction(() => PS.S.pages.length === 3);
  await page.evaluate(() => PS.openPanel('scan'));
  await page.waitForSelector('.por-read [data-por="go"]');
  await page.waitForFunction(() => PS.ocr.state.ready === true && !!PS.ocr.state.planInfo && !PS.ocr.status().checking && PS.ocr.status().scans === 2, null, { timeout: 20000 });
  return page;
}
async function modelRequests(page) {
  return page.evaluate((re) => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => new RegExp(re).test(u)), MODEL_RE.source);
}

cases['catalogue: the classic language table matches scripts/fetch-ocr-data.js, and every file is pinned'] = async ({ h }) => {
  /* a Windows checkout (core.autocrlf) has CRLF line ends; the generated block is compared with LF */
  const src = fs.readFileSync(path.join(ROOT, CAT), 'utf8').replace(/\r\n/g, '\n');
  const m = ocrData.BLOCK_RE.exec(src);
  h.assert(m, 'no generated block in ' + CAT);
  h.assert.equal(m[0], ocrData.catalogueBlock(), 'le-pdf-ocr.js is out of date: node scripts/fetch-ocr-data.js --catalogue');
  const P = ocrData.PACKS;
  h.assert(P.length >= 100, 'only ' + P.length + ' languages');
  h.assert.equal(new Set(P.map((p) => p.id)).size, P.length, 'duplicate ids');
  ['eng', 'spa', 'fra', 'deu', 'hin', 'ara', 'chi_sim', 'jpn', 'kor', 'rus', 'ben', 'tam'].forEach((id) => h.assert(P.some((p) => p.id === id), 'missing ' + id));
  const eng = P.find((p) => p.id === 'eng'), engFile = fs.readFileSync(path.join(ROOT, 'assets/models/ocr/eng.traineddata'));
  h.assert.equal(eng.fast[0], engFile.length, 'English fast bytes');
  h.assert.equal(eng.fast[1], crypto.createHash('sha256').update(engFile).digest('hex'), 'English fast sha256');
  h.assert(eng.best && eng.best[0] > 5e6, 'English best_int');
  const es = build.scanModelCatalogue(CAT, src), json = build.modelCatalogue({ warn() {} });
  for (const p of P) {
    for (const [kind, key] of [['fast', ocrData.fastPath(p)], ['best', ocrData.bestPath(p)]]) {
      if (!p[kind]) continue;
      const e = es.find((x) => x.key === key);
      h.assert(e, key + ' not scanned');
      h.assert.equal(e.sha256, p[kind][1], key + ' sha256');
      h.assert.equal(e.bytes, p[kind][0], key + ' bytes');
      h.assert(kind === 'best' ? /tessdata_best/.test(e.licence) : /tessdata_fast/.test(e.licence), key + ' licence ' + e.licence);
      const j = json.models.find((x) => x.key === key);
      h.assert(j && j.sha256 === p[kind][1], key + ' not in models.json');
      h.assert.equal(j.id, (kind === 'best' ? 'ocr-best-' : 'ocr-') + p.id, key + ' id');
    }
  }
  const localBest = path.join(ROOT, 'assets/models/ocr/best/eng.traineddata');
  if (fs.existsSync(localBest)) h.assert.equal(crypto.createHash('sha256').update(fs.readFileSync(localBest)).digest('hex'), eng.best[1], 'local best_int copy');
  h.assert(/^\/assets\/models\/ocr\/best\/$/m.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')), '.gitignore lacks /assets/models/ocr/best/');
};

cases['plan() sizes and routes for each quality; looking fetches and stores nothing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    /* a copy that carries every language's classic data, fast and best_int */
    const I = LE.ocr._internals;
    I.avail({ fast: I.PACKS.map((p) => p.id), best: I.PACKS.filter((p) => p.best).map((p) => p.id) });
    const P = LE.ocrPaddle, b = (id) => P.model(id).bytes, eb = LE.ocr.engineBytes(), gpu = LE.support && LE.support.has && LE.support.has('webgpu') === true;
    const plan = (langs, tier) => LE.ocr.plan({ langs, tier });
    const out = {
      fast: await plan(['eng'], 'fast'), better: await plan(['eng'], 'better'), small: await plan(['eng'], 'small'), medium: await plan(['eng'], 'medium'),
      ara: await plan(['ara'], 'small'), mixed: await plan(['fra', 'ara'], 'small'), ben: await plan(['ben'], 'small'), auto: await plan(['eng'], 'auto'),
      four: await plan(['eng', 'fra', 'deu', 'spa'], 'fast'), betterSpa: await plan(['deu_latf'], 'better'),
      tiers: LE.ocr.tiers(['eng']), langs: LE.ocr.languages().slice(0, 1).concat(LE.ocr.languages().filter((l) => ['ara', 'ben', 'kor', 'tgl'].includes(l.id)))
    };
    out.want = {
      fast: eb + 4113088, better: eb + 5199098,
      small: b('ppocr6-small-det') + b('ppocr6-small-rec') + b('ppocr6-small-rec-dict') + 11210254,
      medium: b('ppocr6-medium-det') + b('ppocr6-medium-rec') + b('ppocr6-medium-rec-dict') + (gpu ? 28747738 : 11210254),
      ara: b('ppocr6-small-det') + b('ppocr5-arabic-rec') + b('ppocr5-arabic-rec-dict') + 11210254 + eb + 1432056
    };
    out.cache = await caches.has('le-models-v1');
    return out;
  });
  h.assert.equal(r.fast.bytes, r.want.fast, 'Classic, smallest size');
  h.assert.equal(r.fast.engine, 'tesseract');
  h.assert.equal(JSON.stringify(r.fast.route.tess), '["eng"]');
  h.assert.equal(r.better.bytes, r.want.better, 'Classic, sharper size');
  h.assert.equal(r.small.bytes, r.want.small, 'Standard size');
  h.assert.equal(r.small.notCached, r.want.small, 'nothing is on the device yet');
  h.assert(r.small.engine === 'paddle' && r.small.route.det === 'ppocr6-small-det' && r.small.route.rec[0] === 'ppocr6-small-rec', 'Standard route ' + JSON.stringify(r.small.route));
  h.assert.equal(r.medium.bytes, r.want.medium, 'High accuracy size');
  h.assert(Math.abs(r.small.bytes / 1048576 - 40.3) < 1, 'Standard is about 40 MB: ' + r.small.bytes);
  h.assert.equal(r.ara.bytes, r.want.ara, 'Arabic: line finder, Arabic reader and classic line reads');
  h.assert.equal(r.ara.engine, 'hybrid');
  h.assert(r.ara.files.some((f) => f.id === 'ocr-ara') && r.ara.files.some((f) => f.id === 'ocr-engine'), 'Arabic files ' + JSON.stringify(r.ara.files));
  h.assert(r.mixed.route.rec.includes('ppocr6-small-rec') && r.mixed.route.rec.includes('ppocr5-arabic-rec'), 'French + Arabic readers ' + JSON.stringify(r.mixed.route));
  h.assert(r.ben.engine === 'hybrid' && !r.ben.route.rec.length && r.ben.route.tess[0] === 'ben' && r.ben.reasons.length, 'Bengali route ' + JSON.stringify(r.ben));
  h.assert(['small', 'fast'].includes(r.auto.tier) && r.auto.requested === 'auto', 'auto picked ' + r.auto.tier);
  h.assert.equal(r.four.langs.length, 3, 'at most 3 languages');
  h.assert(r.betterSpa.reasons.some((x) => /no sharper data/.test(x)), 'a language without best data says so');
  h.assert.equal(r.tiers.map((t) => t.id).join(), 'auto,small,medium,better,fast');
  h.assert.equal(r.tiers.find((t) => t.id === 'fast').bytes, r.want.fast, 'tiers() size');
  r.tiers.forEach((t) => { h.assert(!TECH.test(t.label + ' ' + t.sub), 'technical words: ' + t.label + ' ' + t.sub); h.assert(!/—/.test(t.sub), 'em dash'); h.assert(['ok', 'limited', 'unsupported'].includes(t.support)); });
  const byId = {}; r.langs.forEach((l) => { byId[l.id] = l; });
  h.assert.equal(r.langs[0].id, 'eng', 'English first');
  h.assert(byId.eng.paddle === 'v6' && byId.eng.tesseract.fast && byId.eng.tesseract.best && byId.eng.bytes.fast === 4113088 && byId.eng.bytes.small === r.want.small, 'English row ' + JSON.stringify(byId.eng));
  h.assert(byId.ara.rtl && byId.ara.paddle === 'v5-arabic' && byId.ara.script === 'Arabic', 'Arabic row');
  h.assert(byId.kor.paddle === 'v5-korean' && byId.ben.paddle === null && byId.ben.tesseract.fast, 'Korean / Bengali rows');
  h.assert(byId.tgl && byId.tgl.paddle === 'v6' && !byId.tgl.tesseract.fast, 'a language only the standard reader knows');
  h.assert.equal((await modelRequests(page)).length, 0, 'plan() fetched model data: ' + (await modelRequests(page)).join(' '));
  h.assert.equal(r.cache, false, 'plan() created the model cache');
  h.assert.noErrors(page, ALLOW);
};

cases['language picker: search, script groups, Detect first, up to 3, sizes, remembered and migrated'] = async ({ browser, base, h }) => {
  const page2 = await withScan(h, browser, base, 'desktop', { 'le-ocr-lang': 'hin' });   /* a visitor from before languages could be combined */
  h.assert.equal(await page2.evaluate(() => localStorage.getItem('le-ocr-langs')), '["hin"]', 'le-ocr-lang was not moved to le-ocr-langs');
  h.assert.equal(await page2.evaluate(() => localStorage.getItem('le-ocr-lang')), null, 'the old key stays');
  h.assert(/Hindi/.test(await page2.textContent('[data-por="lang"]')), 'picker shows the migrated language');
  await page2.click('[data-por="lang"]');
  await page2.waitForSelector('.por-lang-list .por-li');
  const list = await page2.evaluate(() => ({
    first: document.querySelector('.por-lang-list .por-li').getAttribute('data-lang'),
    groups: [].map.call(document.querySelectorAll('.por-lg'), (g) => g.getAttribute('aria-label')),
    meta: [].map.call(document.querySelectorAll('.por-lang-list [data-lang="eng"] .por-li-meta, .por-lang-list [data-lang="ara"] .por-li-meta'), (n) => n.textContent),
    focus: document.activeElement && document.activeElement.id,
    text: document.querySelector('.por-pane').textContent
  }));
  h.assert.equal(list.first, 'detect', 'Detect is not first');
  ['Recent', 'Latin', 'Arabic', 'Devanagari', 'Chinese characters', 'Korean'].forEach((g) => h.assert(list.groups.includes(g), 'no group ' + g + ': ' + list.groups.join(', ')));
  h.assert(list.groups.indexOf('Latin') < list.groups.indexOf('Arabic'), 'script order');
  h.assert(list.meta.length >= 2 && list.meta.every((m) => /\d MB|On this device|Included/.test(m)), 'sizes: ' + list.meta.join(' | '));
  h.assert.equal(list.focus, 'por-lang-q', 'the search box should have the focus');
  h.assert(!TECH.test(list.text), 'technical words in the panel');
  /* search keeps the focus and filters */
  await page2.keyboard.type('arab');
  const found = await page2.evaluate(() => ({ ids: [].map.call(document.querySelectorAll('.por-lang-list [data-lang]'), (n) => n.getAttribute('data-lang')), focus: document.activeElement.id }));
  h.assert(found.ids.includes('ara') && !found.ids.includes('eng'), 'search: ' + found.ids.join(','));
  h.assert.equal(found.focus, 'por-lang-q', 'typing lost the focus');
  await page2.fill('#por-lang-q', '');
  await page2.dispatchEvent('#por-lang-q', 'input');
  /* up to three */
  await page2.click('.por-lang-list [data-lang="eng"]');
  await page2.click('.por-lang-list [data-lang="ara"]');
  const three = await page2.evaluate(() => ({ langs: PS.ocr.state.langs.slice(), saved: localStorage.getItem('le-ocr-langs'), fra: document.querySelector('.por-lang-list .por-lg:not([aria-label="Recent"]) [data-lang="fra"]').disabled, on: document.querySelector('.por-lang-list [data-lang="ara"]').getAttribute('aria-checked') }));
  h.assert.equal(three.langs.join(), 'hin,eng,ara');
  h.assert.equal(three.saved, '["hin","eng","ara"]');
  h.assert.equal(three.fra, true, 'a fourth language can be picked');
  h.assert.equal(three.on, 'true');
  /* Detect replaces the list; plan sizes follow the languages */
  await page2.click('.por-lang-list [data-lang="detect"]');
  h.assert.equal(await page2.evaluate(() => localStorage.getItem('le-ocr-langs')), '["detect"]');
  await page2.click('[data-por="lang-done"]');
  h.assert.equal(await page2.$('.por-lang-list'), null, 'Done did not close the list');
  h.assert(/Detect the language/.test(await page2.textContent('[data-por="lang"]')));
  h.assert.equal((await modelRequests(page2)).length, 0, 'the picker fetched model data');
  h.assert.noErrors(page2, ALLOW);
};

/* The three reading options (the person's request, November 2026): language first, then three cards, not a list. */
const CARDS = (sel) => [].map.call(document.querySelectorAll((sel || '') + ' .por-tiers [data-por-tier]'), (b) => ({
  id: b.getAttribute('data-por-tier'), name: b.querySelector('.por-tier-name').textContent, tag: (b.querySelector('.por-tag') || {}).textContent || '',
  sub: b.querySelector('.por-tier-sub').textContent, time: b.querySelector('.por-choice-time').textContent, size: (b.querySelector('.por-tier-size') || {}).textContent || '',
  on: b.getAttribute('aria-checked'), role: b.getAttribute('role'), tab: b.tabIndex, tone: b.getAttribute('data-tone'), icon: !!b.querySelector('.por-choice-ic svg'),
  bars: b.querySelectorAll('.por-bars i').length, label: (document.getElementById(b.getAttribute('aria-labelledby')) || {}).textContent || '',
  desc: (document.getElementById(b.getAttribute('aria-describedby')) || {}).textContent || '', colour: getComputedStyle(b.querySelector('.por-choice-ic')).color
}));

cases['options: language first, then three cards (Quick, Balanced recommended and default, Most accurate) with sizes, meters, time and a note'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const order = await page.evaluate(() => {
    const read = document.querySelector('.por-read'), lang = read.querySelector('.por-langpick'), opts = read.querySelector('.por-tierwrap');
    return { langFirst: !!(lang && opts && (lang.compareDocumentPosition(opts) & Node.DOCUMENT_POSITION_FOLLOWING)), steps: [].map.call(read.querySelectorAll('.por-step-n'), (n) => n.textContent),
      group: read.querySelector('.por-tiers').getAttribute('role'), select: read.querySelectorAll('.por-tierwrap select').length, note: (read.querySelector('.por-choice-note') || {}).textContent || '' };
  });
  h.assert(order.langFirst, 'the language picker comes before the options');
  h.assert.equal(order.steps.join(), '1,2', 'numbered steps');
  h.assert.equal(order.group, 'radiogroup');
  h.assert.equal(order.select, 0, 'the options are not a dropdown');
  h.assert(/Most accurate takes noticeably longer/.test(order.note) && /downloads more/.test(order.note), 'note: ' + order.note);
  const t = await page.evaluate(CARDS);
  h.assert.equal(t.map((x) => x.id).join(), 'quick,balanced,best');
  h.assert.equal(t.map((x) => x.name.replace(/\s*\(.*\)$/, '')).join('|'), 'Quick|Balanced|Most accurate');
  h.assert.equal(t.map((x) => x.tag).join('|'), '|Recommended|', 'Balanced carries Recommended');
  h.assert.equal(t.find((x) => x.on === 'true').id, 'balanced', 'Balanced is the default');
  h.assert.equal(t.filter((x) => x.tab === 0).map((x) => x.id).join(), 'balanced', 'one Tab stop, on the chosen card');
  t.forEach((x) => {
    h.assert(x.role === 'radio' && x.icon && x.bars === 6 && x.tone === x.id, 'card parts: ' + JSON.stringify(x));
    h.assert(/^\((\d+(\.\d)? MB|on this device)\)$/.test(x.size), 'size in brackets: ' + x.name);
    h.assert(/about .* a page/.test(x.time), 'time a page: ' + x.time);
    h.assert(x.label.startsWith(x.name.replace(/\s*\(.*\)$/, '')) && /Speed/.test(x.desc) && /accuracy/.test(x.desc), 'screen reader name and description: ' + x.label + ' / ' + x.desc);
    h.assert(!TECH.test(x.name + x.sub + x.tag + x.time + x.desc) && !/—/.test(x.sub + x.time + x.desc), 'plain words: ' + JSON.stringify(x));
  });
  h.assert.equal(new Set(t.map((x) => x.colour)).size, 3, 'each option has its own colour: ' + t.map((x) => x.colour).join(' | '));
  h.assert(/1 s/.test(t[0].time) && /30 s or more/.test(t[2].time), 'English: quick about 1 s, most accurate 30 s or more: ' + t.map((x) => x.time).join(' | '));
  const mb = (s) => parseFloat(s.replace(/[()MB ]/g, ''));
  h.assert(mb(t[0].size) < mb(t[1].size) && mb(t[1].size) < mb(t[2].size), 'sizes grow: ' + t.map((x) => x.size).join(' '));
  h.assert(!TECH.test(await page.textContent('.por-pane')), 'technical words in the panel');
  h.assert.equal((await modelRequests(page)).length, 0, 'looking at the options fetched model data');
  h.assert.noErrors(page, ALLOW);
};

cases['options: sizes and setups follow the languages (Hindi, Russian, several languages counted once)'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const before = await page.evaluate(CARDS);
  await page.evaluate(() => PS.ocr.setLangs(['hin']));
  await page.waitForFunction((s) => document.querySelector('.por-tiers [data-por-tier="balanced"] .por-tier-name').textContent !== s, before[1].name);
  const hin = await page.evaluate(CARDS);
  h.assert(hin[1].name !== before[1].name && hin[2].name !== before[2].name, 'sizes did not change with the language: ' + hin.map((x) => x.name).join(' | '));
  h.assert(/5 to 10|4 to 7|3 to 7|\d+ to \d+ s/.test(hin[2].time) && !/30 s/.test(hin[2].time), 'Hindi Most accurate is not the 30 s English one: ' + hin[2].time);
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    /* a copy that carries every language's classic data, fast and best_int (scripts/fetch-ocr-data.js --all) */
    const I = LE.ocr._internals;
    I.avail({ fast: I.PACKS.map((p) => p.id), best: I.PACKS.filter((p) => p.best).map((p) => p.id) });
    const P = LE.ocrPaddle, b = (id) => P.model(id).bytes, set = async (l) => (await LE.ocr.choices(l)).map((c) => c.setup).join();
    const c = (l, id) => LE.ocr.choicesNow(l).find((x) => x.id === id);
    const all = await LE.ocr.choices(['eng', 'hin']);
    return {
      eng: await set(['eng']), hin: await set(['hin']), ara: await set(['ara']), kor: await set(['kor']), rus: await set(['rus']), chi: await set(['chi_sim']), mix: await set(['eng', 'hin']), rusEng: await set(['eng', 'rus']),
      det: b('ppocr6-small-det'), engBal: c(['eng'], 'balanced').bytes, hinBal: c(['hin'], 'balanced').bytes, mixBal: all.find((x) => x.id === 'balanced').bytes,
      rusBest: (await LE.ocr.plan({ langs: ['rus'], tier: 'best' })), alias: (await LE.ocr.plan({ langs: ['eng'], tier: 'medium' })).tier,
      shape: Object.keys(all[0]).sort().join()
    };
  });
  h.assert.equal(r.eng, 'fast,small,medium', 'Latin setups');
  h.assert.equal(r.chi, 'fast,small,medium', 'Chinese setups');
  h.assert.equal(r.hin, 'fast,small,medium', 'Hindi setups');
  h.assert.equal(r.ara, 'fast,small,medium', 'Arabic setups');
  h.assert.equal(r.kor, 'fast,small,medium', 'Korean setups');
  h.assert.equal(r.rus, 'fast,small,small-best', 'Russian setups');
  h.assert.equal(r.mix, 'fast,small,medium', 'English and Hindi together');
  h.assert.equal(r.rusEng, 'fast,small,medium-best', 'English and Russian together');
  h.assert.equal(r.mixBal, r.engBal + r.hinBal - r.det - 11210254, 'shared files are counted once: ' + JSON.stringify(r));
  h.assert(r.rusBest.tier === 'small-best' && r.rusBest.choice === 'best' && r.rusBest.lineData === 'best' && r.rusBest.files.some((f) => f.id === 'ocr-best-rus') && !r.rusBest.files.some((f) => f.id === 'ocr-rus'), 'Russian Most accurate reads lines with the sharper data: ' + JSON.stringify(r.rusBest.files));
  h.assert.equal(r.alias, 'medium', 'the old id still plans its setup');
  ['id', 'label', 'sub', 'bytes', 'notCached', 'cached', 'support', 'speed', 'accuracy', 'perPage', 'setup'].forEach((k) => h.assert(r.shape.split(',').includes(k), 'choices() has ' + k + ': ' + r.shape));
  h.assert.equal((await modelRequests(page)).length, 0, 'choices() fetched model data');
  h.assert.noErrors(page, ALLOW);
};

cases['options: radio keyboard (arrows, Home, End), remembered, and old stored choices move over'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  await page.focus('.por-tiers [data-por-tier="balanced"]');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), 'best', 'ArrowDown did not move the choice');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-por-tier')), 'best', 'focus did not follow');
  await page.keyboard.press('ArrowRight');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), 'quick', 'the arrows wrap round');
  await page.keyboard.press('End');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), 'best', 'End');
  await page.keyboard.press('Home');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-por-tier') + '|' + PS.ocr.state.tier), 'quick|quick', 'Home');
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  h.assert(ring !== 'none', 'visible focus on the card');
  await page.click('.por-tiers [data-por-tier="best"]');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-ocr-tier')), 'best');
  await page.waitForFunction(() => PS.ocr.state.planInfo && PS.ocr.state.planInfo.choice === 'best');
  h.assert(/about \d+ MB/.test(await page.textContent('.por-first')), 'first-time note: ' + await page.textContent('.por-first'));
  await page.reload({ waitUntil: 'networkidle' });
  await h.need(page, ['ocr']);
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), 'best', 'the choice was not kept');
  await page.context().close();
  /* stored before the three options */
  for (const [old, now] of [['fast', 'quick'], ['better', 'quick'], ['small', 'balanced'], ['auto', 'balanced'], ['"auto"', 'balanced'], ['medium', 'best'], ['nonsense', 'balanced']]) {
    const p = await studio(h, browser, base, 'desktop', { 'le-ocr-tier': old });
    const got = await p.evaluate(() => ({ tier: PS.ocr.state.tier, saved: localStorage.getItem('le-ocr-tier'), id: LE.ocr.choiceId('medium') }));
    h.assert(got.tier === now && got.saved === now, old + ' should become ' + now + ': ' + JSON.stringify(got));
    await p.context().close();
  }
};

cases['options: an option that cannot run here is shown off, with a short reason'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  await page.evaluate(() => {
    const real = LE.support.check;
    LE.support.check = (id) => id === 'ocr.paddle-medium' ? { status: 'unsupported' } : real.call(LE.support, id);
    PS.ocr.setLangs(['eng']);
  });
  await page.waitForFunction(() => document.querySelector('.por-tiers [data-por-tier="best"]').disabled);
  const best = await page.evaluate(() => { const b = document.querySelector('.por-tiers [data-por-tier="best"]'); return { off: b.disabled, warn: (b.querySelector('.por-choice-warn') || {}).textContent || '', desc: document.getElementById(b.getAttribute('aria-describedby')).textContent }; });
  h.assert(best.off && /does not run on this device/i.test(best.warn) && /does not run/i.test(best.desc), 'Most accurate shown off: ' + JSON.stringify(best));
  await page.focus('.por-tiers [data-por-tier="balanced"]');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), 'quick', 'the arrows skip an option that cannot run');
  h.assert.noErrors(page, ALLOW);
};

cases['options on a copy without some classic data: Quick falls to Balanced, Most accurate uses the data that is here, and the sizes say so'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop', { 'le-ocr-tier': 'quick' });
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    const I = LE.ocr._internals, set = async (l) => (await LE.ocr.choices(l)).map((c) => c.setup).join();
    /* this copy: English and a few languages' fast data, no best_int data */
    I.avail({ fast: ['eng', 'hin', 'ara', 'fra'], best: [] });
    const out = { rus: await set(['rus']), chi: await set(['chi_sim']), hin: await set(['hin']) };
    const chiQuick = await LE.ocr.plan({ langs: ['chi_sim'], tier: 'quick' }), rusBest = await LE.ocr.plan({ langs: ['rus'], tier: 'best' });
    out.chiQuick = { tier: chiQuick.tier, choice: chiQuick.choice, reasons: chiQuick.reasons.join(' '), files: chiQuick.files.map((f) => f.id) };
    out.rusBest = { tier: rusBest.tier, files: rusBest.files.map((f) => f.id), reasons: rusBest.reasons.join(' ') };
    out.rusBestBytes = LE.ocr.choicesNow(['rus']).map((c) => c.bytes);
    /* Hindi with Russian on Most accurate (every language's data here): best_int line data only for Russian */
    I.avail({ fast: I.PACKS.map((p) => p.id), best: I.PACKS.filter((p) => p.best).map((p) => p.id) });
    const of = I.lineDataOf('medium-best', LE.ocrPaddle);
    out.lineData = { hin: of('hin'), ara: of('ara'), rus: of('rus') };
    out.mixFiles = (await LE.ocr.plan({ langs: ['hin', 'rus'], tier: 'best' })).files.map((f) => f.id).filter((id) => /^ocr-(best-)?(hin|rus)$/.test(id)).sort();
    return out;
  });
  h.assert.equal(r.rus, 'small,small,small', 'Russian without its classic data: ' + r.rus);
  h.assert.equal(r.chi, 'small,small,medium', 'Chinese without classic data: Quick reads with Balanced\'s setup: ' + r.chi);
  h.assert.equal(r.hin, 'fast,small,medium', 'Hindi has its data here: ' + r.hin);
  h.assert(r.chiQuick.tier === 'small' && r.chiQuick.choice === 'balanced' && /Quick does not read Chinese/.test(r.chiQuick.reasons) && !r.chiQuick.files.some((f) => /^ocr-chi/.test(f)), 'Quick on Chinese: ' + JSON.stringify(r.chiQuick));
  h.assert(!r.rusBest.files.some((f) => /^ocr-best-/.test(f)) && !/classic reader/.test(r.rusBest.reasons), 'no best_int file counted that this copy does not have: ' + JSON.stringify(r.rusBest));
  h.assert.equal(r.rusBestBytes[1], r.rusBestBytes[2], 'Balanced and Most accurate are the same download for Russian here: ' + r.rusBestBytes);
  h.assert.equal(JSON.stringify(r.lineData), JSON.stringify({ hin: 'fast', ara: 'fast', rus: 'best' }), 'line data per language: ' + JSON.stringify(r.lineData));
  h.assert.equal(r.mixFiles.join(), 'ocr-best-rus,ocr-hin', 'Hindi keeps its fast data beside Russian: ' + r.mixFiles.join());

  /* the panel: the saved Quick card is off for Chinese, so Balanced is drawn chosen and the panel says why */
  await page.evaluate(() => { LE.ocr._internals.avail({ fast: ['eng'], best: [] }); PS.ocr.setLangs(['chi_sim']); });
  await page.waitForFunction(() => { const q = document.querySelector('.por-tiers [data-por-tier="quick"]'); return q && q.disabled && PS.ocr.state.planInfo && PS.ocr.state.planInfo.choice === 'balanced'; }, null, { timeout: 10000 });
  const ui = await page.evaluate(() => {
    const c = (id) => document.querySelector('.por-tiers [data-por-tier="' + id + '"]');
    return { quickOn: c('quick').getAttribute('aria-checked'), balOn: c('balanced').getAttribute('aria-checked'), balTab: c('balanced').tabIndex,
      swap: document.querySelector('.por-choice-swap').textContent, live: document.querySelector('.por-choice-swap').getAttribute('aria-live'),
      reasons: (document.querySelector('.por-reasons') || {}).textContent || '', saved: PS.ocr.state.tier };
  });
  h.assert(ui.quickOn === 'false' && ui.balOn === 'true' && ui.balTab === 0, 'Balanced is drawn chosen: ' + JSON.stringify(ui));
  h.assert(/Quick does not read Chinese \(simplified\), so Balanced is used/.test(ui.swap) && ui.live === 'polite', 'the panel says Balanced reads: ' + JSON.stringify(ui));
  h.assert.equal(ui.saved, 'quick', 'the saved choice stays for languages Quick reads');
  h.assert.noErrors(page, ALLOW);
};

cases['Make searchable checks the device for the setup the option uses with these languages'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    const I = LE.ocr._internals;
    I.avail({ fast: I.PACKS.map((p) => p.id), best: I.PACKS.filter((p) => p.best).map((p) => p.id) });
    const seen = [], real = LE.support.gate;
    LE.support.gate = (id) => { seen.push(id); return null; };
    for (const [langs, tier] of [[['rus'], 'best'], [['eng'], 'best'], [['eng'], 'balanced'], [['eng'], 'quick']]) await PS.ocr.run({ langs, tier });
    LE.support.gate = real;
    return seen;
  });
  h.assert.equal(r.join(), 'ocr.read,ocr.paddle-medium,ocr.read,ocr.read', 'Most accurate on Russian runs the small line finder: ' + r.join());
};

cases['Word, PowerPoint and Excel panel: every option shows its size once the reader table loads, without a click'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const before = await page.evaluate(() => !!LE.ocrPaddle);
  await page.evaluate(() => { const a = document.createElement('div'); a.id = 'office-host'; document.body.appendChild(a); PS.ocr.mountPickers(a, null, { pfx: 'off' }); });
  await page.waitForFunction(() => [].every.call(document.querySelectorAll('#office-host .por-tier-name'), (n) => /\((\d.*MB|on this device)\)/.test(n.textContent)), null, { timeout: 15000 });
  h.assert.equal(before, false, 'the reader table was already loaded, so this did not test the wait');
  h.assert.noErrors(page, ALLOW);
};

cases['options: speed bars rank the three for the languages; Recommended is spoken; the reason an option is off keeps full contrast'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    const sp = (l) => LE.ocr.choicesNow(l).map((c) => c.speed).join();
    const bal = document.querySelector('.por-tiers [data-por-tier="balanced"]');
    return { hin: sp(['hin']), eng: sp(['eng']), rus: sp(['rus']), desc: document.getElementById(bal.getAttribute('aria-describedby')).textContent };
  });
  h.assert.equal(r.hin, '3,2,1', 'Hindi: Most accurate (3 to 7 s) is slower than Balanced (1 to 2 s): ' + r.hin);
  h.assert.equal(r.eng, '3,2,1', 'English: ' + r.eng);
  h.assert(/^Recommended\. /.test(r.desc.replace(/^[^.]*\.\s*/, '')) || /Recommended/.test(r.desc), 'Balanced says Recommended to a screen reader: ' + r.desc);
  await page.evaluate(() => {
    const real = LE.support.check;
    LE.support.check = (id) => id === 'ocr.paddle-medium' ? { status: 'unsupported' } : real.call(LE.support, id);
    PS.ocr.setLangs(['eng']);
  });
  await page.waitForFunction(() => document.querySelector('.por-tiers [data-por-tier="best"]').disabled);
  const op = await page.evaluate(() => {
    const w = document.querySelector('.por-tiers [data-por-tier="best"] .por-choice-warn');
    let o = 1; for (let n = w; n && n !== document.body; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
    const name = document.querySelector('.por-tiers [data-por-tier="best"] .por-tier-name');
    let on = 1; for (let n = name; n && n !== document.body; n = n.parentElement) on *= parseFloat(getComputedStyle(n).opacity);
    return { warn: o, name: on };
  });
  h.assert(op.warn === 1 && op.name < 1, 'the reason stays at full ink while the rest fades: ' + JSON.stringify(op));
  h.assert.noErrors(page, ALLOW);
};

cases['options at 360 px, light and dark: three cards fit, 44 px, no sideways scroll, AA text'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.openTheme(browser, base, '/pdf-studio/', 'small', theme);
    await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
    await h.need(page, ['ocr']);
    const b64 = fs.readFileSync(h.FIXTURE('scanned.pdf')).toString('base64');
    await page.evaluate(async (b) => { const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); await PS.addFiles([new File([u], 'scanned.pdf', { type: 'application/pdf' })]); }, b64);
    await page.waitForFunction(() => PS.S.pages.length === 3);
    await page.evaluate(() => PS.openPanel('scan'));
    await page.waitForSelector('.por-tiers [data-por-tier="best"]');
    await page.waitForFunction(() => PS.ocr.state.ready === true);
    h.assert(await h.noOverflow(page), theme + ': sideways scroll');
    const cards = await page.evaluate(() => [].map.call(document.querySelectorAll('.por-tiers [data-por-tier]'), (b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.porTier, h: r.height, right: r.right, left: r.left }; }));
    h.assert(cards.length === 3 && cards.every((c) => c.h >= 44 && c.left >= 0 && c.right <= 360), theme + ': cards ' + JSON.stringify(cards));
    for (const sel of ['.por-tiers [data-por-tier="balanced"] .por-tier-name', '.por-tiers [data-por-tier="best"] .por-tier-sub', '.por-tiers [data-por-tier="quick"] .por-choice-time', '.por-tiers [data-por-tier="balanced"] .por-tag']) {
      const c = (await h.inkContrast(page, sel))[0];
      h.assert(c && c.ratio >= 4.5, theme + ': contrast ' + JSON.stringify(c) + ' for ' + sel);
    }
    h.assert.noErrors(page, ALLOW);
    await page.context().close();
  }
};

cases['a page that reads badly offers Most accurate, another language and more detail'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  await page.evaluate(() => {
    const st = PS.ocr.state;
    st.dpi = 150;
    st.last = { ok: true, report: { pages: 2, words: 3, uncertain: 2, weak: [2], skipped: 1, tier: 'small', engines: ['paddle'] }, langs: ['eng'], tier: 'small', choice: 'balanced', asked: 'balanced', reasons: [] };
    PS.ocr.render();
  });
  const box = await page.evaluate(() => { const b = document.querySelector('.por-weak'); return b ? { text: b.textContent, acts: [].map.call(b.querySelectorAll('button'), (x) => x.getAttribute('data-por')) } : null; });
  h.assert(box, 'no weak-page box');
  h.assert(/Couldn.t read page 2 well/.test(box.text), box.text);
  h.assert(box.acts.includes('weak-lang') && box.acts.includes('weak-dpi'), 'offers: ' + box.acts.join(','));
  if (await page.evaluate(() => LE.ocr.choicesNow(['eng']).find((t) => t.id === 'best').support !== 'unsupported')) h.assert(box.acts.includes('weak-medium') && /Read again with Most accurate/.test(box.text), 'no Most accurate offer');
  await page.click('[data-por="weak-lang"]');
  await page.waitForSelector('.por-lang-list');
  h.assert.equal(await page.evaluate(() => document.activeElement.id), 'por-lang-q', 'Choose another language should open the picker');
  h.assert(!TECH.test(await page.textContent('.por-pane')), 'technical words');
  h.assert.noErrors(page, ALLOW);
};

cases['phone 390 and 360: language list and quality choice fit, 44 px targets, no sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await withScan(h, browser, base, vp);
    await page.click('[data-por="lang"]');
    await page.waitForSelector('.por-lang-list .por-li');
    h.assert(await h.noOverflow(page), vp + ': sideways scroll with the language list');
    const small = await page.evaluate(() => [].slice.call(document.querySelectorAll('.por-pane button, .por-pane input[type="search"], .por-pane select')).filter((b) => b.offsetParent && b.getBoundingClientRect().height).map((b) => { const r = b.getBoundingClientRect(); return [(b.textContent || b.id).trim().slice(0, 24), Math.round(r.height), Math.round(r.right)]; }).filter((x) => x[1] < 44 || x[2] > innerWidth));
    h.assert(!small.length, vp + ': controls under 44 px or off screen: ' + JSON.stringify(small.slice(0, 6)));
    const fs16 = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('por-lang-q')).fontSize));
    h.assert(fs16 >= 16, vp + ': the search box would zoom on iOS (' + fs16 + ' px)');
    h.assert.noErrors(page, ALLOW);
    await page.context().close();
  }
};

cases['recognize() and pageModel() with the classic reader: blocks, quads, PDF points; old calls still work'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    const pdf = PS.S.docs[PS.S.pages[0].docId]._pdfjs;
    const m = await LE.ocr.pageModel(pdf, { page: 0, tier: 'fast', dpi: 200 });
    const vp = (await pdf.getPage(1)).getViewport({ scale: 1 });
    const out = { w: m.width, h: m.height, vw: vp.width, vh: vp.height, engine: m.engine, tier: m.tier, n: m.lines.length, conf: m.confidence, scale: m.scale, hasCanvas: !!m.canvas, blocks: m.blocks.length,
      inside: m.lines.every((l) => l.bbox.x >= -2 && l.bbox.y >= -2 && l.bbox.x + l.bbox.w <= m.width + 2 && l.bbox.y + l.bbox.h <= m.height + 2),
      quads: m.lines.every((l) => l.quad.length === 4 && l.words.every((w) => w.quad.length === 4 && w.bbox.w > 0)),
      blockLines: m.blocks.reduce((a, b) => a + b.lines.length, 0), sizes: m.lines.map((l) => l.size), text: m.lines.map((l) => l.text).join(' '),
      line0: m.lines[0] && { dir: m.lines[0].dir, script: m.lines[0].script, engine: m.lines[0].engine, angle: m.lines[0].angle } };
    m.release();
    out.released = m.canvas === null;
    /* the old call: lang only, the classic reader */
    const c = document.createElement('canvas'); c.width = 900; c.height = 200;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 200); x.fillStyle = '#000'; x.font = '48px serif'; x.fillText('Quarterly invoice 4471', 30, 120);
    const old = await LE.ocr.recognize(c, { lang: 'eng' });
    out.old = { engine: old.engine, tier: old.tier, text: old.text, blocks: old.blocks.length, quad: !!(old.lines[0] && old.lines[0].quad), wordQuad: !!(old.words[0] && old.words[0].quad) };
    LE.ocr.unload();
    out.loaded = LE.ocr.isLoaded();
    return out;
  });
  h.assert(Math.abs(r.w - r.vw) < 0.5 && Math.abs(r.h - r.vh) < 0.5, 'page size in points: ' + r.w + 'x' + r.h);
  h.assert(r.engine === 'tesseract' && r.tier === 'fast', 'engine ' + r.engine);
  h.assert(r.n >= 5 && r.inside && r.quads, 'lines: ' + JSON.stringify(r).slice(0, 300));
  h.assert(Math.abs(r.scale - 200 / 72) < 0.01, 'scale ' + r.scale);
  h.assert(r.hasCanvas && r.released, 'canvas kept until release()');
  h.assert(r.blocks >= 1 && r.blockLines === r.n, 'blocks list every line once');
  h.assert(r.sizes.every((s) => s > 4 && s < 40), 'sizes in points: ' + r.sizes.join(','));
  h.assert(/4471/.test(r.text) && /Northwind/.test(r.text), 'text: ' + r.text.slice(0, 200));
  h.assert(r.line0.dir === 'ltr' && r.line0.script === 'Latin' && r.line0.engine === 'tesseract' && Math.abs(r.line0.angle) < 5, 'line fields ' + JSON.stringify(r.line0));
  h.assert(r.old.engine === 'tesseract' && r.old.tier === 'fast' && /4471/.test(r.old.text) && r.old.blocks >= 1 && r.old.quad && r.old.wordQuad, 'old call ' + JSON.stringify(r.old));
  h.assert.equal(r.loaded, null, 'unload() left an engine');
  h.assert.noErrors(page, ALLOW);
};

cases['when the standard reader cannot run here, the classic reader reads the scan instead, and says so'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  await page.route(/\/models\/ocr\/paddle\/[\w-]+\.onnx$/, (r) => r.fulfill({ status: 404, body: 'Not found' }));
  await page.evaluate(() => { PS.ocr.setTier('balanced'); return PS.ocr.run({}); });
  await page.waitForFunction(() => PS.ocr.state.last && !PS.ocr.state.busy, null, { timeout: 80000 });
  const last = await page.evaluate(() => PS.ocr.state.last);
  h.assert(last.ok, 'run failed: ' + JSON.stringify(last));
  h.assert(last.report.tier === 'fast' && last.report.fallback && last.report.fallback.from === 'small', 'no fall back: ' + JSON.stringify(last.report));
  h.assert(last.report.words >= 40, 'too few words: ' + last.report.words);
  h.assert(/Balanced could not run here, so Quick was used/.test(await page.textContent('.por-result')), 'the result does not say which reader read: ' + await page.textContent('.por-result'));
  h.assert(/4471/.test(await page.evaluate(() => PS.ocr.allText())), 'invoice number not found');
  h.assert.noErrors(page, ALLOW);
};

cases['pageModel() with the standard reader: line quads, word letters, PDF points'] = async ({ browser, base, h }) => {
  if (!havePaddle()) { skip('the standard reader model files are not on disk'); return; }
  const page = await withScan(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    const pdf = PS.S.docs[PS.S.pages[0].docId]._pdfjs;
    const m = await LE.ocr.pageModel(pdf, { page: 0, tier: 'small', confirmed: true });
    const out = { engine: m.engine, tier: m.tier, n: m.lines.length, w: m.width, text: m.lines.map((l) => l.text).join(' '),
      chars: m.lines.some((l) => l.words.some((w) => w.chars && w.chars.length && w.chars.every((c) => c.x1 >= c.x0 && c.x0 >= -2 && c.x1 <= m.width + 2))),
      base: m.lines.every((l) => l.baseline.y0 > l.bbox.y && l.baseline.y0 <= l.bbox.y + l.bbox.h + 2), blocks: m.blocks.length };
    m.release();
    LE.ocr.unload();
    return out;
  });
  h.assert(r.engine === 'paddle' && r.tier === 'small', 'engine ' + r.engine);
  h.assert(r.n >= 5 && /4471/.test(r.text) && /anna\.berg@example\.com/.test(r.text), 'text: ' + r.text.slice(0, 200));
  h.assert(r.chars, 'no letter positions on the words');
  h.assert(r.base, 'baselines outside their lines');
  h.assert(r.blocks >= 1);
  h.assert.noErrors(page, ALLOW);
};

/* Review fixes: Detect on scripts the multi-script reader cannot write (R2), one failure does not turn a tier off for the
   session (R4), the fall back tier asks for its own files, focus kept after the plan settles (F2), mounted pickers (F4, F7) */
const BENCH64 = (n) => fs.readFileSync(path.join(ROOT, 'tests/fixtures/ocr-bench', n)).toString('base64');

cases['Detect: a Korean, Arabic or Hindi page asks for the language instead of reading English'] = async ({ browser, base, h }) => {
  if (!havePaddle()) { skip('the standard reader model files are not on disk'); return; }
  const page = await studio(h, browser, base, 'desktop');
  const out = {};
  for (const n of ['ko-clean.png', 'ar-clean.png', 'hi-clean.png', 'en-clean.png']) {
    out[n] = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
      const r = await LE.ocr.detect(c, { confirmed: true });
      return { langs: r.langs, weak: r.weak, lines: r.lines };
    }, BENCH64(n));
  }
  ['ko-clean.png', 'ar-clean.png', 'hi-clean.png'].forEach((n) => h.assert(out[n].weak === true, n + ' should be weak: ' + JSON.stringify(out[n])));
  h.assert(out['en-clean.png'].weak === false && out['en-clean.png'].langs[0] === 'eng', 'English stays English: ' + JSON.stringify(out['en-clean.png']));
};

cases['one failed read does not turn the standard reader off for the session or other languages'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    const I = LE.ocr._internals;
    await LE.ocr.paddle();
    const P = LE.ocrPaddle, orig = P.recognize;
    const fail = (code, startup) => async () => { const e = new Error('x'); e.code = code; if (startup) e.startup = true; throw e; };
    const c = document.createElement('canvas'); c.width = 400; c.height = 100;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 100); x.fillStyle = '#000'; x.font = '30px Arial'; x.fillText('Hello', 20, 60);
    window.LE.downloads = { request: async () => ({ ok: true }) };
    const out = {};
    for (const [code, startup] of [['missing', false], ['memory', false], ['engine', true]]) {
      P.recognize = fail(code, startup);
      let res = null;
      try { res = await LE.ocr.recognize(c, { langs: ['eng'], tier: 'small', confirmed: true }); } catch (e) { res = { err: e.code }; }
      out[code] = { fell: res && res.fallback && res.fallback.to, broken: I.broken.small || null };
    }
    P.recognize = orig;
    return out;
  });
  h.assert.equal(r.missing.fell, 'fast', 'falls back for that call: ' + JSON.stringify(r));
  h.assert.equal(r.missing.broken, null, 'a missing file does not turn Standard off: ' + JSON.stringify(r));
  h.assert.equal(r.memory.broken, null, 'one page out of memory does not turn Standard off');
  h.assert.equal(r.engine.broken, 'engine', 'a worker that cannot start does');
};

cases['after a fall back, the classic reader asks for its own files'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  const r = await page.evaluate(async () => {
    await LE.ocr.paddle();
    const P = LE.ocrPaddle;
    P.recognize = async () => { const e = new Error('x'); e.code = 'download'; throw e; };
    const asked = [];
    window.LE.downloads = { request: async (o) => { asked.push({ id: o.id, bytes: o.bytes, confirmed: !!o.confirmed }); return { ok: false, why: 'ask' }; } };
    const c = document.createElement('canvas'); c.width = 200; c.height = 60;
    let code = null;
    try { await LE.ocr.recognize(c, { langs: ['deu'], tier: 'small', confirmed: true }); } catch (e) { code = e.code; }
    return { asked, code };
  });
  h.assert.equal(r.code, 'needs-download', 'the classic data was fetched without the question: ' + JSON.stringify(r));
  h.assert(r.asked.length === 1 && r.asked[0].id === 'ocr-fast-deu' && r.asked[0].bytes > 0 && !r.asked[0].confirmed, 'asked: ' + JSON.stringify(r.asked));
};

cases['Scan panel: the focus stays on the picked language and option after the plan settles'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  await h.need(page, ['scan']);   /* the camera module arriving rebuilds the panel once; not part of this check */
  await page.waitForTimeout(200);
  await page.click('[data-por="lang"]');
  await page.waitForSelector('.por-lang-list [data-lang="deu"]');
  await page.focus('.por-lang-list .por-lg:not([aria-label="Recent"]) [data-lang="deu"]');
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-lang')), 'deu', 'language focus lost');
  await page.focus('.por-tiers [data-por-tier="balanced"]');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(600);
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-por-tier')), 'best', 'option focus lost');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  /* Quick is off when a picked language has no quick data on this copy of the site: the arrows skip it */
  const next = await page.evaluate(() => document.querySelector('.por-tiers [data-por-tier="quick"]').disabled ? 'balanced' : 'quick');
  h.assert.equal(await page.evaluate(() => PS.ocr.state.tier), next, 'a second arrow key still moves the choice');
  h.assert.noErrors(page, ALLOW);
};

cases['pickers in other panels: no Detect entry, their own ids'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', { 'le-ocr-langs': '["detect"]' });
  const r = await page.evaluate(() => {
    const a = document.createElement('div'), b = document.createElement('div');
    document.body.appendChild(a); document.body.appendChild(b);
    PS.ocr.mountPickers(a, null, { pfx: 'ta' });
    const m = PS.ocr.mountPickers(b, null);
    b.querySelector('[data-por="lang"]').click();
    const ids = [].map.call(document.querySelectorAll('[id]'), (n) => n.id), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    return { dup, detect: !!b.querySelector('[data-lang="detect"]'), label: a.querySelector('.por-lang-v').textContent, note: a.textContent, by: b.querySelector('[data-por="lang"]').getAttribute('aria-labelledby') };
  });
  h.assert.equal(r.dup.length, 0, 'duplicate ids: ' + r.dup.join(', '));
  h.assert.equal(r.detect, false, 'Detect is offered where it does not run');
  h.assert.equal(r.label, 'English', 'Detect chosen elsewhere reads as English here: ' + r.label);
  h.assert(/read as English/.test(r.note), 'says it reads as English');
  h.assert(!/pet-ocr|ta-/.test(r.by), 'labels point at their own panel: ' + r.by);
};

cases['options read: recognize() and pageModel() take the option ids (quick, balanced) and say which setup read'] = async ({ browser, base, h }) => {
  const page = await withScan(h, browser, base, 'desktop');
  const r = await page.evaluate(async (paddle) => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 200;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 200); x.fillStyle = '#000'; x.font = '48px serif'; x.fillText('Quarterly invoice 4471', 30, 120);
    const q = await LE.ocr.recognize(c, { langs: ['eng'], tier: 'quick', confirmed: true });
    const out = { quick: { engine: q.engine, tier: q.tier, choice: q.choice, text: q.text } };
    if (paddle) {
      const pdf = PS.S.docs[PS.S.pages[0].docId]._pdfjs;
      const m = await LE.ocr.pageModel(pdf, { page: 0, langs: ['eng'], tier: 'balanced', confirmed: true, styles: false });
      out.balanced = { engine: m.engine, tier: m.tier, choice: m.choice, n: m.lines.length, text: m.lines.map((l) => l.text).join(' ') };
      m.release();
    }
    LE.ocr.unload();
    return out;
  }, havePaddle());
  h.assert(r.quick.engine === 'tesseract' && r.quick.tier === 'fast' && r.quick.choice === 'quick' && /4471/.test(r.quick.text), 'quick: ' + JSON.stringify(r.quick));
  if (r.balanced) h.assert(r.balanced.tier === 'small' && r.balanced.choice === 'balanced' && /4471/.test(r.balanced.text), 'balanced: ' + JSON.stringify(r.balanced).slice(0, 300));
  else skip('the standard reader model files are not on disk');
  h.assert.noErrors(page, ALLOW);
};

module.exports = cases;

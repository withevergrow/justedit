'use strict';
/* Convert studio, touch and clarity pass: what a person in a hurry, often on a phone, sees and can do on Convert to PDF
   (convert-to-pdf/, le-convert-ui.js) and Convert PDF to anything (convert-pdf/, le-pdf-convert-ui.js).
   The privacy line, labelled bar buttons, thumb-sized arrows and no "drag" wording on touch, one message after a download
   (the done card with the page count, no second toast), each file's own warnings folded on a phone, Start over, real
   progress while several files merge, and on the PDF side: the status and result kept in sight, Share and Convert another,
   a way forward from a wrong file type, a huge file or a scan. */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DOCX = path.join(ROOT, 'tests/fixtures/pdf-docs/report.docx');
const XLSX = path.join(ROOT, 'tests/fixtures/pdf-docs/wide.xlsx');
const PDF = path.join(ROOT, 'tests/fixtures/pdf-to-office/report.pdf');
const SCANNED = path.join(ROOT, 'tests/fixtures/pdf-docs/tables-scanned.pdf');
const PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
const cases = {};

async function addFiles(page, files) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cv-drop')]);
  await fc.setFiles(files);
  await page.waitForFunction((n) => window.CV && CV.S.files.length === n && document.querySelector('.cv-page:not(.is-loading)'), files.length, { timeout: 40000 });
}

cases['to PDF: the privacy line is on the start screen of both pages'] = async ({ browser, base, h }) => {
  for (const url of ['/convert-to-pdf/', '/convert-pdf/']) {
    const page = await h.open(browser, base, url, 'phone');
    const t = await page.evaluate(() => { const p = document.querySelector('.cv-privacy'); return p && p.offsetParent ? p.textContent.trim() : ''; });
    h.assert.equal(t, PRIVACY, url + ' privacy line');
    h.assert(!/—/.test(await page.evaluate(() => document.body.innerText)), url + ' no em dash');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['to PDF phone: every bar button has visible words, arrows fit a thumb, no drag wording on touch'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await h.open(browser, base, '/convert-to-pdf/', vp);
    await addFiles(page, [DOCX, XLSX]);
    const bar = await page.evaluate(() => [...document.querySelectorAll('.cv-bar button')].filter((b) => b.offsetParent).map((b) => {
      const r = b.getBoundingClientRect();
      return { text: b.innerText.trim(), w: r.width, h: r.height, clipped: [...b.querySelectorAll('span')].some((s) => s.offsetParent && s.scrollWidth > s.clientWidth + 1) };
    }));
    h.assert(bar.length >= 2, vp + ' bar buttons: ' + JSON.stringify(bar));
    bar.forEach((b) => {
      h.assert(b.text.length >= 3, vp + ' a bar button without words: ' + JSON.stringify(b));
      h.assert(!b.clipped, vp + ' a bar label is cut off: ' + b.text);
      h.assert(b.h >= 40, vp + ' bar button too short: ' + JSON.stringify(b));
    });
    h.assert(bar.some((b) => /^Download/.test(b.text)), vp + ' a Download button');
    /* Preview quality moved into Page setup, with its name */
    h.assert(await page.evaluate(() => { const b = document.querySelector('.cv-opts [data-cv="settings"]'); return !!(b && b.offsetParent && /Preview quality/.test(b.textContent)); }), vp + ' Preview quality in Page setup');
    await page.click('.cv-opts [data-cv="settings"]');
    h.assert(await page.evaluate(() => !document.getElementById('cv-settings').hidden), vp + ' the quality choices open');
    const items = await page.evaluate(() => ({
      arrows: [...document.querySelectorAll('.cv-item-acts .cv-ib-sm')].map((b) => Math.round(b.getBoundingClientRect().width)),
      grip: [...document.querySelectorAll('.cv-grip')].some((g) => g.offsetParent),
      hint: document.getElementById('cv-order-hint').innerText,
    }));
    h.assert(items.arrows.length >= 6 && items.arrows.every((w) => w >= 40), vp + ' arrow buttons ' + items.arrows.join());
    h.assert(!items.grip, vp + ' no drag grip on touch');
    h.assert(!/Drag/.test(items.hint) && /arrows/.test(items.hint) && /Tap a file/.test(items.hint), vp + ' touch hint: ' + items.hint);
    h.assert(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), vp + ' no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['to PDF desktop: the bar names Preview quality and the order hint still mentions drag'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-to-pdf/', 'desktop');
  await addFiles(page, [DOCX, XLSX]);
  const r = await page.evaluate(() => ({
    set: (document.querySelector('.cv-bar [data-cv="settings"]') || {}).innerText,
    studio: document.querySelector('.cv-bar [data-cv="studio"]').innerText.trim(),
    dl: document.querySelector('.cv-bar [data-cv="download"]').innerText.trim(),
    hint: document.getElementById('cv-order-hint').innerText,
    grip: [...document.querySelectorAll('.cv-grip')].some((g) => g.offsetParent),
    title: document.getElementById('cv-prev-name').textContent,
  }));
  h.assert(/Preview quality/.test(r.set || ''), 'labelled Preview quality: ' + r.set);
  h.assert.equal(r.studio, 'Open in the PDF Studio', 'studio button');
  h.assert.equal(r.dl, 'Download merged PDF', 'two files: the button says they merge');
  h.assert(/Drag/.test(r.hint) && r.grip, 'mouse: drag wording and grip');
  h.assert.equal(r.title, '1 of 2: report.docx', 'the preview says which file it shows');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['to PDF: a merged download shows one done card with the page count, and no extra toast'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-to-pdf/', 'desktop');
  await addFiles(page, [DOCX, XLSX]);
  await page.evaluate(() => {
    window.__toasts = [];
    const o = IT.say;
    IT.say = function (m) { window.__toasts.push(String(m)); return o.apply(this, arguments); };
  });
  const f = await h.capture(page, () => page.click('[data-cv="download"]'), 60000);
  h.assert(/\.pdf$/.test(f.name) && f.buf.slice(0, 5).toString() === '%PDF-', 'a PDF: ' + f.name);
  await page.waitForSelector('.le-done');
  const r = await page.evaluate(() => ({ cards: document.querySelectorAll('.le-done').length, note: (document.querySelector('.le-done-n') || {}).textContent || '', toasts: window.__toasts }));
  h.assert.equal(r.cards, 1, 'one done card');
  h.assert(/^\d+ pages, made from 2 files in the order shown\. Text can be selected and searched\.$/.test(r.note), 'note: ' + r.note);
  h.assert(!r.toasts.some((t) => /PDF ready/.test(t)), 'no second toast: ' + r.toasts.join(' | '));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['to PDF: each file shows only its own warnings, folded on a phone'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/convert-to-pdf/', vp);
    await addFiles(page, [DOCX, XLSX]);
    await h.capture(page, () => page.click('[data-cv="download"]'), 60000);
    await page.waitForSelector('#cv-warn:not([hidden]) .cv-warn-fold');
    const first = await page.evaluate(() => ({ text: document.getElementById('cv-warn').textContent, open: document.querySelector('.cv-warn-fold').open }));
    h.assert(/Word layout/.test(first.text), vp + ' the Word file has its note');
    h.assert(!/Wide sheet|Spreadsheet|wide\.xlsx/.test(first.text), vp + ' no spreadsheet notes under the Word file: ' + first.text);
    h.assert.equal(first.open, vp === 'desktop', vp + ' open on desktop, folded on a phone');
    if (vp === 'phone') {
      const shown = await page.evaluate(() => getComputedStyle(document.querySelector('.cv-warn-more'), '::before').content);
      h.assert(/Show/.test(shown), 'the fold says Show: ' + shown);
      await page.click('.cv-warn-fold > summary');
      h.assert(await page.evaluate(() => document.querySelector('.cv-warn-fold').open), 'a tap opens it');
    }
    await page.click('.cv-item:nth-child(2) .cv-item-name');
    await page.waitForFunction(() => /wide\.xlsx/.test(document.getElementById('cv-prev-name').textContent) && !document.getElementById('cv-warn').hidden && /landscape|Spreadsheet|Formulas/i.test(document.getElementById('cv-warn').textContent), null, { timeout: 30000 });
    h.assert(!/Word layout/.test(await page.textContent('#cv-warn')), vp + ' no Word notes under the spreadsheet');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['to PDF: Start over needs a second tap, then returns to the start screen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-to-pdf/', 'phone');
  await addFiles(page, [DOCX]);
  await page.click('[data-cv="clear"]');
  h.assert.equal((await page.textContent('[data-cv="clear"]')).trim(), 'Tap again to clear', 'first tap arms it');
  h.assert.equal(await page.evaluate(() => CV.S.files.length), 1, 'nothing removed yet');
  await page.click('[data-cv="clear"]');
  await page.waitForFunction(() => CV.S.files.length === 0 && !document.getElementById('cv-start').hidden);
  h.assert.equal((await page.textContent('[data-cv="clear"]')).trim(), 'Start over', 'label back');
  /* a single tap that is not followed up resets by itself */
  await addFiles(page, [DOCX]);
  await page.click('[data-cv="clear"]');
  await page.waitForTimeout(3300);
  h.assert.equal((await page.textContent('[data-cv="clear"]')).trim(), 'Start over', 'disarms after 3 seconds');
  h.assert.equal(await page.evaluate(() => CV.S.files.length), 1, 'still one file');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['to PDF: merging several files reports each file, and can stop between files'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-to-pdf/', 'desktop');
  await addFiles(page, [DOCX, XLSX]);
  const r = await page.evaluate(async () => {
    const files = CV.S.files.map((f) => f.file);
    const seen = [];
    const res = await LE.convert.many(files, { onFile: (i, n, name) => { seen.push(i + '/' + n + ' ' + name); } });
    let stopped = null;
    try { await LE.convert.many(files, { onFile: (i) => (i === 1 ? false : undefined) }); } catch (e) { stopped = !!e.cancelled; }
    return { seen, pages: res.pageCount, stopped };
  });
  h.assert.equal(r.seen.join(' | '), '0/2 report.docx | 1/2 wide.xlsx', 'one call per file');
  h.assert(r.pages > 2, 'merged pages ' + r.pages);
  h.assert.equal(r.stopped, true, 'returning false stops with a cancelled error');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['from PDF phone: the status and the result stay in sight, with Share and Convert another'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-pdf/', 'phone');
  /* a phone that can share files */
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = (d) => { window.__shared = d.files.map((f) => f.name); return Promise.resolve(); }; });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cvf-drop')]);
  await fc.setFiles(PDF);
  await page.waitForFunction(() => window.CVF && CVF.S.pdf && !document.querySelector('[data-cvf="convert"]').disabled, null, { timeout: 20000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await h.capture(page, () => page.click('[data-cvf="convert"]'), 60000);
  await page.waitForSelector('#cvf-result:not([hidden]) .cvf-ok');
  await page.waitForFunction(() => { const r = document.getElementById('cvf-result').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 80; }, null, { timeout: 5000 });
  const acts = await page.evaluate(() => [...document.querySelectorAll('#cvf-result .cvf-result-acts button')].map((b) => b.textContent.trim()));
  h.assert.equal(acts.join(' | '), 'Share | Download again | Convert another PDF', 'result actions');
  await page.click('#cvf-result [data-cvf="share"]');
  await page.waitForFunction(() => window.__shared);
  h.assert(/\.docx$/.test((await page.evaluate(() => window.__shared))[0]), 'shares the new file');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#cvf-result [data-cvf="pick"]')]);
  h.assert(!!fc2, 'Convert another PDF opens the picker');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['from PDF: a Word file is not refused with a toast: it goes on to Convert to PDF, carried over'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-pdf/', 'phone');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cvf-drop')]);
  await fc.setFiles(DOCX);
  await page.waitForSelector('#cvf-result.is-warn:not([hidden])');
  const t = await page.textContent('#cvf-result');
  h.assert(/report\.docx is not a PDF/.test(t) && /nothing is uploaded/.test(t), 'says what happened: ' + t);
  await Promise.all([page.waitForURL('**/convert-to-pdf/?from=hub', { timeout: 20000 }), page.click('#cvf-result .btn-primary')]);
  await page.waitForFunction(() => window.CV && CV.S.files.length === 1, null, { timeout: 20000 });
  h.assert.equal(await page.evaluate(() => CV.S.files[0].file.name), 'report.docx', 'the same file arrives');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['from PDF: a huge PDF and a scan each get a next step, not a dead end'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/convert-pdf/', 'desktop');
  await page.evaluate(() => CVF.choose({ name: 'big.pdf', type: 'application/pdf', size: 400 * 1024 * 1024 }));
  await page.waitForSelector('#cvf-result.is-warn:not([hidden])');
  const big = await page.evaluate(() => ({ t: document.getElementById('cvf-result').textContent, split: (document.querySelector('#cvf-result a.btn') || {}).getAttribute && document.querySelector('#cvf-result a.btn').getAttribute('href') }));
  h.assert(/too large/.test(big.t) && /400 MB/.test(big.t), 'size said: ' + big.t);
  h.assert(/split-pdf\/$/.test(big.split || ''), 'Split the PDF link: ' + big.split);

  await page.click('.cvf-target:has(input[value="excel"])');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cvf-drop')]);
  await fc.setFiles(SCANNED);
  await page.waitForFunction(() => window.CVF && CVF.S.pdf && !document.querySelector('[data-cvf="convert"]').disabled, null, { timeout: 20000 });
  await page.click('[data-cvf="convert"]');
  await page.waitForSelector('#cvf-result.is-warn:not([hidden]) [data-cvf="studio-go"]', { timeout: 60000 });
  const b = await page.evaluate(() => { const x = document.querySelector('#cvf-result [data-cvf="studio-go"]'); return { text: x.textContent, panel: x.getAttribute('data-panel') }; });
  h.assert.equal(b.panel, 'scan', 'goes to the scan reader');
  h.assert.equal(b.text, 'Read the scanned words', 'plain words');
  await Promise.all([page.waitForURL(/pdf-studio\/\?from=convert&panel=scan/, { timeout: 20000 }), page.click('#cvf-result [data-cvf="studio-go"]')]);
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;

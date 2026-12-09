/* PDF Studio saving: a failed or stuck save never hangs behind the progress (it closes and says so, and Cancel stops
   it), saved copies get names that say what changed (contract-signed.pdf, form-filled.pdf, ten-numbered.pdf), split
   files sort in page order (ten-page-01.pdf ... ten-page-10.pdf), and a damaged PDF gets a message that stays. */
'use strict';

async function studio(h, browser, base, viewport, name) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
  await page.evaluate(async (name) => {
    await LE.pdf.ready();
    const d = await PDFLib.PDFDocument.create();
    for (let i = 0; i < 10; i++) { const p = d.addPage([595, 842]); p.drawText('Page ' + (i + 1), { x: 50, y: 750, size: 30 }); }
    await PS.addFiles([new File([await d.save()], name || 'ten.pdf', { type: 'application/pdf' })]);
  }, name);
  await page.waitForFunction(() => PS.S.pages.length === 10);
  return page;
}
async function saveName(page, fn) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.evaluate(fn || (() => PS.save()))]);
  return { name: dl.suggestedFilename(), path: await dl.path() };
}
const TEXT_LAYER = { id: 't1', type: 'text', name: 'Text', text: 'Hello', x: 50, y: 50, w: 200, h: 30, size: 14, font: 'Plus Jakarta Sans', weight: 400, color: '#000000', rotation: 0, opacity: 1, visible: true };
const cases = {};

cases['a save that fails closes the progress and says so in a message that stays'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(h, browser, base, vp, 'contract.pdf');
    await page.evaluate((l) => {
      PS.S.pages[0].scene = { layers: [l] };
      LE.pdf.build = () => Promise.reject(new Error('Code generation from strings disallowed for this context'));
      window.__res = 'pending';
      PS.save().then((r) => { window.__res = r === null ? 'null' : 'bytes'; });
    }, TEXT_LAYER);
    await page.waitForSelector('dialog[open]');
    h.assert.equal(await page.isVisible('#ps-progress'), false, vp + ': progress closed');
    const text = await page.textContent('dialog[open]');
    h.assert(/Could not add text to this PDF\. Reload the page and try again, or save without the text\./.test(text), vp + ': plain message: ' + text);
    h.assert(!/—/.test(text), 'no em dash');
    await page.waitForTimeout(5000);
    h.assert(await page.isVisible('dialog[open]'), vp + ': the message stays until it is closed');
    h.assert.equal(await page.evaluate(() => window.__res), 'null');
    await page.close();
  }
};

cases['Cancel stops a save that never answers'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'contract.pdf');
  await page.evaluate((l) => {
    PS.S.pages[0].scene = { layers: [l] };
    LE.pdf.build = () => new Promise(() => {});
    window.__res = 'pending';
    PS.save().then((r) => { window.__res = r === null ? 'null' : 'bytes'; });
  }, TEXT_LAYER);
  await page.waitForSelector('#ps-progress:not([hidden])');
  await page.click('#ps-progress .ps-prog-cancel');
  await page.waitForFunction(() => window.__res !== 'pending', null, { timeout: 3000 });
  h.assert.equal(await page.evaluate(() => window.__res), 'null', 'save gave up');
  h.assert.equal(await page.isVisible('#ps-progress'), false, 'progress closed');
  h.assert.equal(await page.$('dialog[open]'), null, 'a cancel is not an error');
};

cases['saved names say what changed; a typed name is kept'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'ten.pdf');
  h.assert.equal((await saveName(page)).name, 'ten.pdf', 'nothing changed: the same name');
  await page.evaluate(() => { PS.S.docTools.pageNumbers = { position: 'bc', format: 'n', start: 1, size: 10, margin: 28, color: '#333333', font: 'Helvetica' }; });
  h.assert.equal((await saveName(page)).name, 'ten-numbered.pdf');
  await page.evaluate(() => {
    PS.S.docTools.pageNumbers = null;
    const c = document.createElement('canvas'); c.width = 120; c.height = 40;
    PS.S.assets.sigtest = c;
    PS.S.pages[0].scene = { layers: [{ id: 's1', type: 'image', name: 'Signature', src: 'sigtest', x: 50, y: 50, w: 120, h: 40, rotation: 0, opacity: 1, visible: true, crop: { x: 0, y: 0, w: 1, h: 1 } }] };
  });
  h.assert.equal((await saveName(page)).name, 'ten-signed.pdf');
  await page.evaluate(() => { const n = document.querySelector('#ps-name'); n.value = 'final copy.pdf'; n.dispatchEvent(new Event('change')); });
  h.assert.equal((await saveName(page)).name, 'final copy.pdf', 'a typed name wins');

  const form = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await form.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
  await form.evaluate(async () => { const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-office/form.pdf')).arrayBuffer()); await LE.pdf.ready(); await PS.addFiles([new File([b], 'form.pdf', { type: 'application/pdf' })]); });
  await form.evaluate(() => PS.openPanel('forms'));
  await form.waitForSelector('.ps-formhead');
  const before = await form.textContent('.ps-formhead');
  await form.fill('.ps-formlist input[type=text]', 'Jane');
  const after = await form.textContent('.ps-formhead');
  const n = (s) => +(/(\d+) of/.exec(s) || [])[1];
  h.assert.equal(n(after), n(before) + 1, 'the filled counter follows typing: ' + before + ' -> ' + after);
  h.assert.equal((await saveName(form)).name, 'form-filled.pdf');
  h.assert.noErrors(page);
};

cases['split files are zero-padded so they sort in page order'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'ten.pdf');
  const z = await saveName(page, () => PS.splitRanges('1,2,3,4,5,6,7,8,9,10'));
  h.assert.equal(z.name, 'ten-split.zip');
  const names = [...new Set((require('fs').readFileSync(z.path).toString('latin1').match(/ten-page-\d+\.pdf/g) || []))];
  h.assert.equal(names.length, 10, 'ten files: ' + names.join(' '));
  h.assert.equal(names[0], 'ten-page-01.pdf');
  h.assert.equal(names[9], 'ten-page-10.pdf');
  h.assert.equal(names.slice().sort().join(','), names.join(','), 'alphabetical order is page order');
  const one = await saveName(page, () => { PS.S.sel = {}; PS.S.sel[PS.S.pages[2].uid] = 1; PS.extractSelected(); });
  h.assert.equal(one.name, 'ten-page-03.pdf');
};

cases['a damaged PDF gets a message that stays until it is closed'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/pdf-studio/', vp);
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
    await page.evaluate(() => PS.addFiles([new File([new TextEncoder().encode('%PDF-1.4 not really a pdf')], 'broken.pdf', { type: 'application/pdf' })]));
    await page.waitForSelector('dialog[open]');
    const text = await page.textContent('dialog[open]');
    h.assert(/This file is not a valid PDF, so it could not be opened\. Try exporting it again from the program that made it\./.test(text), vp + ': ' + text);
    h.assert(/broken\.pdf/.test(text), 'names the file');
    await page.waitForTimeout(5000);
    h.assert(await page.isVisible('dialog[open]'), vp + ': still there after five seconds');
    await page.close();
  }
};

module.exports = cases;

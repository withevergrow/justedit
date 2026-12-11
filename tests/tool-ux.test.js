'use strict';
/* Single-job tool pages (assets/js/le-tool-ui.js, assets/css/tools.css): the journey of someone arriving from a search.
   - a file the tool cannot take gets a message in the drop zone that stays, with a link to the tool that can;
   - files it takes bring the work area into view (a phone shows the hero first);
   - touch screens read "Add photos", not "Drop photos here", and no keyboard paste hint; desktops keep both;
   - done cards offer "Share or save to Photos" where the device can share files, with the files just saved;
   - on a phone, a list of PDFs runs top to bottom, so "earlier" and "later" point up and down. */
const path = require('path');
const ROOT = path.join(__dirname, '..');
const JPG = path.join(ROOT, 'assets/photos/collage/arch-03.jpg');
const JPG2 = path.join(ROOT, 'assets/photos/collage/books-02.jpg');
const PDF = path.join(ROOT, 'tests/fixtures/pdf-bulk/form-template.pdf');
const PDF2 = path.join(ROOT, 'tests/fixtures/pdf-bulk/payslips-30.pdf');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const cases = {};

cases['wrong file: a photo on Merge PDF says so in the drop zone and links to JPG to PDF; a PDF then clears it'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/merge-pdf/', vp);
    await page.waitForFunction(() => window.LETool);
    await page.setInputFiles('#tool input[type=file]', JPG);
    await page.waitForSelector('.tl-drop-err', { timeout: 5000 });
    const err = await page.$eval('.tl-drop-err', (e) => ({ text: e.textContent, href: (e.querySelector('a') || {}).getAttribute && e.querySelector('a').getAttribute('href'), role: e.getAttribute('role'), h: e.querySelector('a').offsetHeight }));
    h.assert(/arch-03\.jpg is a picture\. This tool takes PDF files\./.test(err.text), vp + ': plain message: ' + err.text);
    h.assert(/jpg-to-pdf\/$/.test(err.href), vp + ': links to JPG to PDF: ' + err.href);
    h.assert.equal(err.role, 'alert');
    h.assert(err.h >= 44, vp + ': the link is a 44 px target: ' + err.h);
    h.assert(!/—/.test(err.text), 'no em dash');
    h.assert.equal(await page.getAttribute('#tool', 'data-state'), 'empty');
    await wait(2600);
    h.assert(await page.isVisible('.tl-drop-err'), vp + ': the message stays (it is not a 2 s toast)');
    await page.setInputFiles('#tool input[type=file]', [PDF, PDF2]);
    await page.waitForFunction(() => document.querySelector('#tool').getAttribute('data-state') !== 'empty');
    h.assert(!(await page.$('.tl-drop-err')), vp + ': adding the right file clears the message');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['wrong file: a PDF on the image compressor points to Compress PDF; a Word file on the resizer has no link'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/image-compressor/', 'desktop');
  await page.waitForFunction(() => window.LETool);
  await page.setInputFiles('#tool input[type=file]', PDF);
  await page.waitForSelector('.tl-drop-err');
  h.assert(/compress-pdf\/$/.test(await page.getAttribute('.tl-drop-err a', 'href')), 'Compress PDF link');
  /* A click on the message does not open the file picker again. */
  let chooser = false;
  page.once('filechooser', () => { chooser = true; });
  await page.click('.tl-drop-err p');
  await wait(300);
  h.assert(!chooser, 'tapping the message does not open the picker');
  const p2 = await h.open(browser, base, '/image-resizer/', 'desktop');
  await p2.waitForFunction(() => window.LETool);
  await p2.setInputFiles('#tool input[type=file]', { name: 'notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK') });
  await p2.waitForSelector('.tl-drop-err');
  h.assert(/notes\.docx is a Word document\. This tool takes pictures\./.test(await p2.textContent('.tl-drop-err')), 'Word message');
  h.assert(!(await p2.$('.tl-drop-err a')), 'no link where no tool turns Word into pictures');
  h.assert.noErrors(page);
  h.assert.noErrors(p2);
};

cases['phone: added photos bring the work area into view; touch wording says Add, not Drop'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/image-compressor/', 'phone');
  await page.waitForFunction(() => window.LETool);
  h.assert.equal((await page.textContent('.tl-drop-title')).trim(), 'Add photos');
  h.assert(!(await page.$('.tl-drop-hint kbd')), 'no keyboard paste hint on a touch screen');
  h.assert(!/paste/i.test(await page.textContent('.tl-drop-hint')), 'no paste words on a touch screen');
  h.assert.equal(await page.evaluate(() => scrollY), 0);
  await page.setInputFiles('#tool input[type=file]', [JPG, JPG2]);
  await page.waitForFunction(() => document.querySelector('#tool').getAttribute('data-state') === 'ready', null, { timeout: 15000 });
  await page.waitForFunction(() => { const t = document.querySelector('#tool').getBoundingClientRect().top; return t >= 0 && t < innerHeight * 0.3; }, null, { timeout: 4000 });
  h.assert(await page.evaluate(() => document.querySelector('#dl-all').getBoundingClientRect().bottom <= innerHeight), 'the Download button is on screen');
  h.assert.noErrors(page);
  /* Desktop keeps the drop words and the paste keys. */
  const d = await h.open(browser, base, '/image-compressor/', 'desktop');
  h.assert.equal((await d.textContent('.tl-drop-title')).trim(), 'Drop photos here');
  h.assert(!!(await d.$('.tl-drop-hint kbd')), 'desktop keeps the paste keys');
  h.assert.noErrors(d);
};

cases['done card: "Share or save to Photos" shares the photos just saved, where the device can share files'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/image-compressor/', 'phone', { acceptDownloads: true });
  /* A phone that can share files: navigator.share records what it was given. */
  await page.evaluate(() => {
    window.__shared = null;
    navigator.canShare = (d) => !!(d && d.files && d.files.length);
    navigator.share = (d) => { window.__shared = d.files.map((f) => f.name + ':' + f.type + ':' + f.size); return Promise.resolve(); };
  });
  await page.setInputFiles('#tool input[type=file]', [JPG, JPG2]);
  await page.waitForFunction(() => !document.querySelector('#dl-all').disabled, null, { timeout: 15000 });
  await page.click('#dl-all');
  await page.waitForSelector('.tl-done .tl-share-btn:not([hidden])', { timeout: 5000 });
  h.assert.equal((await page.textContent('.tl-share-btn')).trim(), 'Share or save to Photos');
  h.assert(!(await page.$('.toast.show')), 'the done card speaks; no second "Downloaded" toast over the header');
  h.assert.equal(await page.textContent('#dl-all'), 'Download 2 photos (ZIP)', 'the button says what it saves');
  const hgt = await page.$eval('.tl-share-btn', (b) => b.offsetHeight);
  h.assert(hgt >= 44, 'share button is a 44 px target: ' + hgt);
  await wait(900);
  await page.click('.tl-share-btn');
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  h.assert.equal(shared.length, 2, 'both photos shared: ' + shared);
  h.assert(shared.every((s) => /-compressed\.jpg:image\/jpeg:\d+$/.test(s)), 'the compressed files: ' + shared);
  h.assert.noErrors(page);
  /* A desktop that cannot share files gets no button. */
  const d = await h.open(browser, base, '/merge-pdf/', 'desktop', { acceptDownloads: true });
  await d.evaluate(() => { navigator.canShare = undefined; });
  await d.setInputFiles('#tool input[type=file]', [PDF, PDF2]);
  await d.waitForFunction(() => !document.querySelector('#mergeBtn').disabled, null, { timeout: 15000 });
  await d.click('#mergeBtn');
  await d.waitForSelector('.tl-done');
  await wait(300);
  h.assert(!(await d.isVisible('.tl-share-btn').catch(() => false)), 'no Share button where files cannot be shared');
  h.assert.noErrors(d);
};

cases['phone: Merge PDF rows point their move buttons up and down'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/merge-pdf/', 'phone');
  await page.setInputFiles('#tool input[type=file]', [PDF, PDF2]);
  await page.waitForSelector('#tool [data-a="up"]');
  const t = await page.$eval('#tool [data-a="up"] svg', (s) => getComputedStyle(s).transform);
  h.assert(t && t !== 'none', 'the arrow is turned to point up: ' + t);
  const d = await h.open(browser, base, '/merge-pdf/', 'desktop');
  await d.setInputFiles('#tool input[type=file]', [PDF, PDF2]);
  await d.waitForSelector('#tool [data-a="up"]');
  h.assert.equal(await d.$eval('#tool [data-a="up"] svg', (s) => getComputedStyle(s).transform), 'none', 'desktop cards sit side by side: arrows point left and right');
  h.assert.noErrors(page);
  h.assert.noErrors(d);
};

module.exports = cases;

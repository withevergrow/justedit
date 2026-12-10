'use strict';
/* Working tools on feature pages (site.json "tool", scripts/build-pages.js INLINE_TOOLS): compress a PDF
   (le-tool-pdfsize.js, /compress-pdf/ and the compress-pdf-to-<size>/ pages), password-protect a PDF (le-tool-pdflock.js,
   /password-protect-pdf/) and upscale a photo (le-tool-upscale.js, /upscale-image/). For each: the page draws the tool, a
   real file goes through, the download is the right kind of file, and "Open in ..." writes the hand-off record and the
   studio opens with the file. The upscaler runs its Standard method here, so no model is downloaded. */
const path = require('path');
const fs = require('fs');
const cases = {};
const FX = (n) => path.join(__dirname, 'fixtures', 'pdf-bulk', n);
const THUMB = path.join(__dirname, '..', 'assets', 'photos', 'stock', 'pets', 'pets-002-t.webp');
const SECRET = 'correct horse battery 42';

/* The tool has drawn itself (the "Getting ready" line is gone and its test hook is there). */
async function tool(browser, base, h, url, hook, vp) {
  const ctx = { requests: [] };
  const page = await h.open(browser, base, url, vp || 'desktop', { acceptDownloads: true });
  page.on('request', (r) => ctx.requests.push(r.url()));
  await page.waitForFunction((k) => window[k] && document.querySelector('.tw.is-ready .tw-drop'), hook, { timeout: 20000 });
  page.reqs = ctx.requests;
  return page;
}
/* Before the studio's own scripts run, keep a summary of the hand-off record it is about to take. */
async function watchHandoff(page) {
  await page.addInitScript(() => {
    if (!/\/(pdf-studio|studio)\//.test(location.pathname)) return;
    window.__ho = new Promise((res) => {
      const req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = () => res(null);
      req.onsuccess = () => {
        const db = req.result, g = db.transaction('kv', 'readonly').objectStore('kv').get('handoff');
        g.onerror = () => { db.close(); res(null); };
        g.onsuccess = () => {
          const v = g.result; db.close();
          if (!v) { res(null); return; }
          const m = v.meta || {};
          res({ blob: v.blob ? { type: v.blob.type, size: v.blob.size } : null, name: m.name, from: m.from, keys: Object.keys(m).sort(),
            files: (m.files || []).map((f) => ({ name: f.name, type: f.type, size: f.blob && f.blob.size, keys: Object.keys(f).sort() })), text: JSON.stringify(m) });
        };
      };
    });
  });
}
const isPdf = (buf) => buf.slice(0, 5).toString() === '%PDF-';
/* Everything this origin keeps in the browser, as text, to look for something that must not be there. */
function stored(page) {
  return page.evaluate(async () => {
    let s = '';
    for (let i = 0; i < localStorage.length; i++) s += localStorage.key(i) + '=' + localStorage.getItem(localStorage.key(i)) + '\n';
    for (let i = 0; i < sessionStorage.length; i++) s += sessionStorage.key(i) + '=' + sessionStorage.getItem(sessionStorage.key(i)) + '\n';
    const dbs = indexedDB.databases ? await indexedDB.databases() : [];
    for (const d of dbs) {
      await new Promise((res) => {
        const req = indexedDB.open(d.name);
        req.onerror = () => res();
        req.onsuccess = () => {
          const db = req.result, names = [].slice.call(db.objectStoreNames);
          if (!names.length) { db.close(); res(); return; }
          const tx = db.transaction(names, 'readonly'); let left = names.length;
          names.forEach((n) => { const g = tx.objectStore(n).getAll(); g.onsuccess = () => { try { s += JSON.stringify(g.result); } catch (e) { /* blobs */ } if (!--left) { db.close(); res(); } }; g.onerror = () => { if (!--left) { db.close(); res(); } }; });
        };
      });
    }
    return s;
  });
}

/* ---------- Compress a PDF ---------- */
for (const vp of ['desktop', 'phone']) {
  cases['compress: a page for one size draws the tool, starts at once and the download is a PDF under the size (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await tool(browser, base, h, '/compress-pdf-to-50kb/', 'LEPdfSizePage', vp);
    h.assert.equal(await page.textContent('#tw-title'), 'Compress a PDF here');
    h.assert(/Nothing is uploaded/.test(await page.textContent('.tw-priv')), 'the privacy line');
    const st0 = await page.evaluate(() => LEPdfSizePage.state());
    h.assert(st0.fixed && st0.target === '50kb' && st0.targetBytes === 50000, 'the page size is chosen: ' + JSON.stringify(st0));
    h.assert(!(await page.evaluate(() => !!(window.LE && LE.pdfBulk) || !!window.pdfjsLib)), 'the PDF engine is not loaded before a file is chosen');
    await page.setInputFiles('.tw-drop input[type=file]', FX('payslips-30.pdf'));
    await page.waitForFunction(() => LEPdfSizePage.state().done, null, { timeout: 60000 });
    const st = await page.evaluate(() => LEPdfSizePage.state());
    h.assert(st.reached && st.bytes <= 50000 && st.bytes > 500, 'under 50,000 bytes: ' + JSON.stringify(st));
    const res = await page.$eval('[data-tw-result]', (e) => ({ cls: e.className, text: e.textContent }));
    h.assert(!/is-warn/.test(res.cls) && /Done\. It is \d+ KB, under your limit of 50 KB\./.test(res.text) && /From \d+ KB to \d+ KB/.test(res.text), 'plain result: ' + res.text);
    h.assert.equal(await page.getAttribute('[data-target="50kb"]', 'aria-pressed'), 'true');
    const dl = await h.capture(page, () => page.click('[data-tw-dl]'));
    h.assert(isPdf(dl.buf) && dl.size === st.bytes, 'a PDF of the size shown: ' + dl.size);
    h.assert.equal(dl.name, 'payslips-30-compressed.pdf');
    h.assert(/Saved to Downloads/.test(await page.textContent('[data-tw-status]')), 'says it was saved');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    const text = await page.$eval('.tw-app', (e) => e.innerText);
    h.assert(!/—/.test(text), 'no em dash in the tool');
    h.assert(!page.reqs.some((u) => !u.startsWith(base)), 'nothing left this site: ' + page.reqs.filter((u) => !u.startsWith(base)).slice(0, 3).join(' '));
    h.assert.noErrors(page);
    await page.context().close();
  };
}
cases['compress: the general page lets a size be chosen; a missed size is a warning with the picture option; the studio gets the file and the size'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-pdf/', 'LEPdfSizePage');
  await watchHandoff(page);
  h.assert.equal(await page.$$eval('[data-tw-targets] .tw-chip', (b) => b.length), 8, 'eight sizes');
  await page.setInputFiles('.tw-drop input[type=file]', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  h.assert(/not a PDF/.test(await page.textContent('.tw-rm > .tw-err')), 'a file that is not a PDF is turned away');
  await page.setInputFiles('.tw-drop input[type=file]', FX('images-heavy.pdf'));
  await page.waitForSelector('[data-tw-go]:visible');
  h.assert(!(await page.evaluate(() => LEPdfSizePage.state().done || LEPdfSizePage.state().busy)), 'the general page waits for a choice');
  await page.click('[data-target="100kb"]');
  h.assert.equal((await page.textContent('[data-tw-go]')).trim(), 'Compress to 100 KB');
  await page.click('[data-tw-go]');
  await page.waitForFunction(() => LEPdfSizePage.state().done, null, { timeout: 90000 });
  let st = await page.evaluate(() => LEPdfSizePage.state());
  const size = fs.statSync(FX('images-heavy.pdf')).size;
  h.assert(st.bytes < size, 'smaller than the original: ' + st.bytes);
  h.assert(!st.reached && !st.rasterized, 'text kept; 100 KB not reached: ' + JSON.stringify(st));
  const res = await page.$eval('[data-tw-result]', (e) => ({ cls: e.className, text: e.textContent }));
  h.assert(/is-warn/.test(res.cls) && /Still [\d.]+ (KB|MB)\. Your limit is 100 KB\./.test(res.text), 'a warning in plain words: ' + res.text);
  const first = await h.capture(page, () => page.click('[data-tw-dl]'));
  h.assert(isPdf(first.buf) && first.name === 'images-heavy-compressed.pdf', 'the larger copy can still be saved: ' + first.name);
  await page.click('[data-tw-pictures]');
  await page.waitForFunction(() => LEPdfSizePage.state().done && LEPdfSizePage.state().rasterized, null, { timeout: 120000 });
  st = await page.evaluate(() => LEPdfSizePage.state());
  h.assert(st.reached && st.bytes <= 100000, 'as pictures it fits: ' + JSON.stringify(st));
  const pics = await h.capture(page, () => page.click('[data-tw-dl]'));
  h.assert(isPdf(pics.buf) && pics.size <= 100000 && pics.name === 'images-heavy-compressed-pictures.pdf', 'the picture copy: ' + pics.name + ' ' + pics.size);
  /* Open in PDF Studio: the original file, the compress job, the size chosen here */
  await Promise.all([page.waitForURL((u) => /\/pdf-studio\/\?/.test(String(u)), { timeout: 20000 }), page.click('[data-tw-studio]')]);
  const u = new URL(page.url());
  h.assert.equal(u.searchParams.get('panel') + '|' + u.searchParams.get('job') + '|' + u.searchParams.get('target') + '|' + u.searchParams.get('from'), 'bulk|compress|100kb|convert');
  const ho = await page.evaluate(() => window.__ho);
  h.assert(ho && ho.from === 'pdfsize-page' && ho.blob === null && ho.files.length === 1, 'the record: ' + JSON.stringify(ho && ho.text));
  h.assert(ho.files[0].name === 'images-heavy.pdf' && ho.files[0].type === 'application/pdf' && ho.files[0].size === size, 'the original file, whole: ' + JSON.stringify(ho.files[0]));
  await page.waitForFunction(() => window.PS && PS.S && PS.S.pages && PS.S.pages.length > 0, null, { timeout: 60000 });
  /* The job opens once the handed-over file is in, so its list shows the file and the size chosen on the page is picked. */
  await page.waitForSelector('.pb-work', { timeout: 30000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.pb-file-name')].some((e) => e.textContent === 'images-heavy.pdf'), null, { timeout: 30000 });
  h.assert(await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('localeditor', 1); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('handoff'); g.onsuccess = () => res(g.result === undefined); }; })), 'the studio took the record');
  h.assert.noErrors(page);
  await page.context().close();
};

/* ---------- Password-protect a PDF ---------- */
cases['password: lock a PDF on the page, download it, unlock it again; the password is kept nowhere'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/password-protect-pdf/', 'LEPdfLockPage');
  h.assert.equal(await page.textContent('#tw-title'), 'Password-protect a PDF here');
  await page.setInputFiles('.tw-drop input[type=file]', FX('form-template.pdf'));
  await page.waitForFunction(() => LEPdfLockPage.state().file && window.LE && LE.pdfBulk, null, { timeout: 30000 });
  h.assert.equal(await page.evaluate(() => LEPdfLockPage.state().mode), 'add');
  h.assert(await page.isDisabled('[data-tw-go]'), 'no password yet: the button waits');
  const pw = '[data-tw-f="pw"] input', pw2 = '[data-tw-f="pw2"] input';
  h.assert.equal(await page.getAttribute(pw, 'type'), 'password');
  await page.fill(pw, '12345678');
  h.assert(/Strength: (Very weak|Weak)\./.test(await page.textContent('[data-tw-strength]')), 'a weak password is called weak: ' + await page.textContent('[data-tw-strength]'));
  await page.fill(pw, SECRET);
  h.assert(/Strength: (Strong|Very strong)\./.test(await page.textContent('[data-tw-strength]')), 'a long one is strong: ' + await page.textContent('[data-tw-strength]'));
  await page.fill(pw2, SECRET + 'x');
  h.assert(/two passwords are different/.test(await page.textContent('[data-tw-mismatch]')) && await page.isDisabled('[data-tw-go]'), 'a mismatch is said and blocks');
  await page.click('[data-tw-f="pw"] [data-tw-show]');
  h.assert.equal(await page.getAttribute(pw, 'type'), 'text', 'Show shows it');
  h.assert.equal((await page.textContent('[data-tw-f="pw"] [data-tw-show]')).trim(), 'Hide');
  await page.click('[data-tw-f="pw"] [data-tw-show]');
  h.assert.equal(await page.getAttribute(pw, 'type'), 'password', 'Hide hides it');
  await page.fill(pw2, SECRET);
  await page.click('[data-tw-go]');
  await page.waitForFunction(() => LEPdfLockPage.state().done, null, { timeout: 60000 });
  h.assert(/Locked with AES-256/.test(await page.textContent('[data-tw-result]')), 'says how it is locked');
  const locked = await h.capture(page, () => page.click('[data-tw-dl]'));
  h.assert(isPdf(locked.buf) && locked.name === 'form-template-protected.pdf', 'a PDF: ' + locked.name);
  h.assert(locked.buf.includes('/Encrypt'), 'the copy is encrypted');
  const opens = (bytes, p) => page.evaluate(async (a) => {
    try { const d = await pdfjsLib.getDocument({ data: Uint8Array.from(a.b), isEvalSupported: false, password: a.p }).promise; const n = d.numPages; d.destroy(); return 'ok:' + n; } catch (e) { return e.name; }
  }, { b: Array.from(bytes), p });
  h.assert.equal(await opens(locked.buf, undefined), 'PasswordException', 'it does not open without the password');
  h.assert(/^ok:\d+$/.test(await opens(locked.buf, SECRET)), 'it opens with the password');
  h.assert(!(await stored(page)).includes(SECRET), 'the password is in no storage of this browser');
  /* The locked copy on the same page: it goes straight to "Remove a password" */
  await page.evaluate(() => { document.querySelector('.tw-drop input').addEventListener('click', (e) => e.preventDefault(), { once: true }); });
  await page.click('[data-tw-new]');
  h.assert.equal(await page.inputValue(pw), '', 'Another PDF empties the password boxes');
  await page.setInputFiles('.tw-drop input[type=file]', { name: 'locked.pdf', mimeType: 'application/pdf', buffer: locked.buf });
  await page.waitForFunction(() => LEPdfLockPage.state().mode === 'remove' && LEPdfLockPage.state().locked, null, { timeout: 30000 });
  const cur = '[data-tw-f="cur"] input';
  await page.fill(cur, 'wrong password');
  await page.click('[data-tw-go]');
  await page.waitForSelector('[data-tw-err]:visible');
  h.assert(/did not open it/.test(await page.textContent('[data-tw-err]')), 'a wrong password is said plainly');
  await page.fill(cur, SECRET);
  await page.click('[data-tw-go]');
  await page.waitForFunction(() => LEPdfLockPage.state().done, null, { timeout: 60000 });
  const open = await h.capture(page, () => page.click('[data-tw-dl]'));
  h.assert(isPdf(open.buf) && open.name === 'locked-unlocked.pdf' && !open.buf.includes('/Encrypt'), 'the unlocked copy is a plain PDF: ' + open.name);
  h.assert(/^ok:\d+$/.test(await opens(open.buf, undefined)), 'it opens without a password');
  h.assert(!page.reqs.some((u) => !u.startsWith(base)), 'nothing left this site');
  h.assert.noErrors(page);
  await page.context().close();
};
for (const vp of ['desktop', 'phone']) {
  cases['password: Open in PDF Studio hands over the file, never the password (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await tool(browser, base, h, '/password-protect-pdf/', 'LEPdfLockPage', vp);
    await watchHandoff(page);
    await page.setInputFiles('.tw-drop input[type=file]', FX('form-template.pdf'));
    await page.waitForFunction(() => LEPdfLockPage.state().file && window.LE && LE.pdfBulk, null, { timeout: 30000 });
    await page.fill('[data-tw-f="pw"] input', SECRET);
    await page.fill('[data-tw-f="pw2"] input', SECRET);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert(!/—/.test(await page.$eval('.tw-app', (e) => e.innerText)), 'no em dash in the tool');
    await Promise.all([page.waitForURL((u) => /\/pdf-studio\/\?/.test(String(u)), { timeout: 20000 }), page.click('[data-tw-studio]')]);
    const u = new URL(page.url());
    h.assert.equal(u.searchParams.get('panel') + '|' + u.searchParams.get('job') + '|' + u.searchParams.get('from'), 'bulk|protect|convert');
    h.assert(!page.url().includes('correct'), 'no password in the address');
    const ho = await page.evaluate(() => window.__ho);
    h.assert(ho && ho.from === 'pdflock-page' && ho.files.length === 1 && ho.files[0].name === 'form-template.pdf', 'the record: ' + JSON.stringify(ho && ho.text));
    h.assert.equal(ho.keys.join(','), 'files,from,name', 'only the file, its name and where it came from');
    h.assert.equal(ho.files[0].keys.join(','), 'blob,name,type');
    h.assert(!ho.text.includes(SECRET), 'no password in the record');
    await page.waitForFunction(() => window.PS && PS.S && PS.S.pages && PS.S.pages.length > 0, null, { timeout: 60000 });
    await page.waitForSelector('.pb-work', { timeout: 30000 });
    h.assert(!(await stored(page)).includes(SECRET), 'the password is in no storage of this browser');
    h.assert.noErrors(page);
    await page.context().close();
  };
}

/* ---------- Upscale a photo ---------- */
for (const vp of ['desktop', 'phone']) {
  cases['upscale: a photo is enlarged on the page with Standard, downloads at twice the size, and opens in the Design Studio (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await tool(browser, base, h, '/upscale-image/', 'LEUpscalePage', vp);
    await watchHandoff(page);
    h.assert.equal(await page.textContent('#tw-title'), 'Upscale a photo here');
    h.assert(!(await page.evaluate(() => !!(window.LE && LE.upscale))), 'the engine is not loaded before a photo is chosen');
    await page.setInputFiles('.tw-drop input[type=file]', THUMB);
    await page.waitForFunction(() => LEUpscalePage.state().photo && LEUpscalePage.state().ai, null, { timeout: 30000 });
    const st0 = await page.evaluate(() => LEUpscalePage.state());
    h.assert(st0.w > 0 && st0.h > 0 && st0.factor === 2, 'the photo is open: ' + JSON.stringify(st0));
    h.assert(new RegExp(st0.w * 2 + ' × ' + st0.h * 2 + ' px').test((await page.textContent('[data-tw-dims]')).replace(/,/g, '')), 'says the new size: ' + await page.textContent('[data-tw-dims]'));
    if (st0.ai === 'download') h.assert(/\(download [\d.]+ MB\)/.test(await page.textContent('[data-tw-go]')), 'the button names the download first: ' + await page.textContent('[data-tw-go]'));
    h.assert(await page.isHidden('[data-tw-dl]'), 'nothing to download yet');
    await page.check('[data-tw-m="classic"] input');
    h.assert.equal((await page.textContent('[data-tw-go]')).trim(), 'Upscale 2×', 'Standard needs no download');
    await page.click('[data-tw-go]');
    await page.waitForFunction(() => LEUpscalePage.state().done, null, { timeout: 60000 });
    const st = await page.evaluate(() => LEUpscalePage.state());
    h.assert(st.used === 'classic' && st.outW === st0.w * 2 && st.outH === st0.h * 2, 'twice the size, Standard: ' + JSON.stringify(st));
    h.assert(await page.isVisible('[data-tw-compare]'), 'the original can be compared');
    /* holding the chip shows the original; the zoom shows full detail */
    const shot = () => page.$eval('.tw-view canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s; });
    const after = await shot();
    await page.focus('[data-tw-compare]');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('[data-tw-compare]').getAttribute('aria-pressed') === 'true');
    await page.waitForTimeout(120);
    const before = await shot();
    await page.keyboard.up('Space');
    await page.waitForTimeout(120);
    h.assert(before !== after && (await shot()) === after, 'hold shows the original, letting go shows the result');
    await page.click('[data-tw-zoom]');
    h.assert.equal(await page.getAttribute('[data-tw-zoom]', 'aria-pressed'), 'true');
    const dl = await h.capture(page, () => page.click('[data-tw-dl]'));
    const info = h.imageInfo(dl.buf);
    h.assert(info.type === 'jpeg' && info.w === st.outW && info.h === st.outH, 'a JPG at the new size: ' + JSON.stringify(info));
    h.assert(/-2x\.jpg$/.test(dl.name), 'named for the size: ' + dl.name);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert(!/—/.test(await page.$eval('.tw-app', (e) => e.innerText)), 'no em dash in the tool');
    h.assert(!page.reqs.some((u) => /huggingface|\.onnx(\?|$)|ort-wasm/.test(u)), 'no model or AI engine was fetched: ' + page.reqs.filter((u) => /huggingface|\.onnx|ort-wasm/.test(u)).join(' '));
    h.assert(!page.reqs.some((u) => !u.startsWith(base)), 'nothing left this site');
    h.assert.noErrors(page);
    /* Open in Design Studio: the enlarged photo */
    await Promise.all([page.waitForURL((u) => /\/studio\/\?tool=upscale/.test(String(u)), { timeout: 20000 }), page.click('[data-tw-studio]')]);
    const ho = await page.evaluate(() => window.__ho);
    h.assert(ho && ho.from === 'upscale-page' && ho.blob && ho.blob.type === 'image/jpeg' && ho.blob.size === dl.size && /-2x\.jpg$/.test(ho.name), 'the record carries the enlarged photo: ' + JSON.stringify(ho));
    await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 60000 });
    await page.context().close();
  };
}
cases['upscale: before upscaling, Open in Design Studio hands over the original photo'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/upscale-image/', 'LEUpscalePage');
  await watchHandoff(page);
  await page.setInputFiles('.tw-drop input[type=file]', THUMB);
  await page.waitForFunction(() => LEUpscalePage.state().photo, null, { timeout: 30000 });
  await Promise.all([page.waitForURL((u) => /\/studio\/\?tool=upscale/.test(String(u)), { timeout: 20000 }), page.click('[data-tw-studio]')]);
  const ho = await page.evaluate(() => window.__ho);
  h.assert(ho && ho.blob && ho.blob.size === fs.statSync(THUMB).size && ho.name === 'pets-002-t.webp', 'the original file: ' + JSON.stringify(ho));
  await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 60000 });
  h.assert(!page.reqs.some((u) => /huggingface|\.onnx(\?|$)/.test(u)), 'no model was fetched');
  await page.context().close();
};

/* ---------- The generator ---------- */
cases['build: the ten pages carry their tool, their size and only the tool scripts'] = async ({ h }) => {
  const site = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets', 'data', 'site.json'), 'utf8'));
  const want = { 'compress-pdf/': ['pdfsize', null], 'upscale-image/': ['upscale', null], 'password-protect-pdf/': ['pdflock', null] };
  ['50kb', '100kb', '200kb', '300kb', '500kb', '1mb', '2mb'].forEach((t) => { want['compress-pdf-to-' + t + '/'] = ['pdfsize', t]; });
  for (const url of Object.keys(want)) {
    const e = site.entries.find((x) => x.url === url);
    h.assert(e && e.tool === want[url][0], url + ' has its tool in site.json');
    h.assert.equal(e.steps.length, 3, url + ' keeps three steps');
    h.assert.equal((e.toolOpts || {}).target || null, want[url][1], url + ' size');
    const html = fs.readFileSync(path.join(h.ROOT, url, 'index.html'), 'utf8');
    h.assert(html.includes('data-tw="' + e.tool + '"') && html.includes('data-launch="../' + e.launch.replace(/&/g, '&amp;') + '"'), url + ' has the tool section with its own launch link');
    h.assert(html.includes('assets/js/le-tool-kit.js') && html.includes('assets/js/le-tool-' + e.tool + '.js'), url + ' loads the kit and the tool');
    h.assert(!/le-pdf\.js|le-pdf-bulk\.js|le-upscale\.js|vendor\/pdf/.test(html), url + ' loads no engine before first use');
    if (want[url][1]) h.assert(html.includes('data-tw-opts="{&quot;target&quot;:&quot;' + want[url][1] + '&quot;}"'), url + ' carries its size');
    const src = fs.readFileSync(path.join(h.ROOT, 'assets', 'js', 'le-tool-' + e.tool + '.js'), 'utf8');
    h.assert(src.length < 26000, e.tool + ' stays lean: ' + src.length);
    h.assert(!/—/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), e.tool + ' has no em dash in its words');
    h.assert(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), e.tool + ' adds no storage and no network call of its own');
  }
};

module.exports = cases;

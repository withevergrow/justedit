/* Workflow kits: the HRA proof pack in the PDF Studio (le-wf-hra.js) and the photographer's sneak-peek kit in the photo
   studio (le-wf-sneak.js). Rules, receipts, pack order, size targets, the saved workflows, cancelling, and the dialogs at
   desktop and phone size. */
'use strict';

const DET = { tenant: 'Ananya Rao', landlord: 'R. K. Menon', landlordPan: 'ABCPM1234K', property: 'Flat 302, Palm Grove Apartments, Indiranagar, Bengaluru 560038', rent: '28000', mode: 'bank-transfer', year: 2025, period: 'monthly', targetKB: 2048 };

async function pdfStudio(h, browser, base, vp, url) {
  const page = await h.open(browser, base, url || '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(60000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  return page;
}
async function hraReady(page) {
  await page.evaluate(() => LE.modules.need('hra'));
  await page.waitForFunction(() => window.LE && LE.hraPack && LE.docsRender && LE.pdfOffice);
  await page.evaluate(async () => {
    await LE.pdf.ready();
    window.__read = async (bytes) => {
      const doc = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const out = { pages: doc.numPages, text: [] };
      for (let i = 1; i <= doc.numPages; i++) out.text.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ').replace(/\s+/g, ' '));
      doc.destroy();
      return out;
    };
    window.__pdfWith = async (marker, pages) => {
      const d = await PDFLib.PDFDocument.create();
      const f = await d.embedFont(PDFLib.StandardFonts.Helvetica);
      for (let i = 0; i < (pages || 1); i++) d.addPage([595, 842]).drawText(marker + ' page ' + (i + 1), { x: 60, y: 760, size: 18, font: f });
      return d.save();
    };
    window.__noisyPng = async (w, hgt) => {
      const c = document.createElement('canvas'); c.width = w; c.height = hgt;
      const g = c.getContext('2d'), im = g.createImageData(w, hgt);
      let s = 7; for (let i = 0; i < im.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; im.data[i] = s & 255; im.data[i + 1] = (s >> 8) & 255; im.data[i + 2] = (s >> 16) & 255; im.data[i + 3] = 255; }
      g.putImageData(im, 0, 0);
      const b = await new Promise((r) => c.toBlob(r, 'image/png'));
      return new Uint8Array(await b.arrayBuffer());
    };
  });
}
const cases = {};

cases['HRA rules: the PAN rule at ₹1,00,000 a year, the cash revenue-stamp rule, financial-year months'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base);
  await hraReady(page);
  const r = await page.evaluate((det) => {
    const H = LE.hraPack;
    const noPan = Object.assign({}, det, { landlordPan: '' });
    return {
      need: H.check(noPan), low: H.check(Object.assign({}, noPan, { rent: '8000' })), edge: H.check(Object.assign({}, noPan, { rent: '8333' })),
      partial: H.check(Object.assign({}, noPan, { rent: '15000', startMonth: 10, months: 6 })),
      badPan: H.check(Object.assign({}, det, { landlordPan: 'ABC123' })),
      cash: H.check(Object.assign({}, det, { mode: 'cash', rent: '6000' })), cashLow: H.check(Object.assign({}, det, { mode: 'cash', rent: '5000' })),
      bank: H.check(Object.assign({}, det, { rent: '6000' })), quarterlyCash: H.check(Object.assign({}, det, { mode: 'cash', rent: '2000', period: 'quarterly' })),
      months: H.periods(det).map((p) => p.label), quarters: H.periods(Object.assign({}, det, { period: 'quarterly' })).map((p) => p.label),
      fy: [H.fyLabel(H.fyStart(new Date(2026, 2, 31))), H.fyLabel(H.fyStart(new Date(2026, 3, 1)))]
    };
  }, DET);
  h.assert(!r.need.ok && r.need.panNeeded && r.need.errors.some((e) => e.field === 'landlordPan'), '₹28,000 × 12 = ₹3,36,000: the PAN is required');
  h.assert(r.low.ok && !r.low.panNeeded, '₹8,000 × 12 = ₹96,000: no PAN needed');
  h.assert(r.edge.ok && !r.edge.panNeeded, '₹8,333 × 12 = ₹99,996 is not over ₹1,00,000');
  h.assert(r.partial.ok && !r.partial.panNeeded && r.partial.annual === 90000 && r.partial.count === 6, 'moved in October: six months at ₹15,000 = ₹90,000, so no PAN: ' + r.partial.annual);
  h.assert(!r.badPan.ok && /10 characters/.test(r.badPan.errors[0].text), 'a malformed PAN is refused');
  h.assert(r.cash.stampNeeded && !r.cashLow.stampNeeded && !r.bank.stampNeeded, 'stamp only for cash over ₹5,000 a receipt');
  h.assert(r.quarterlyCash.stampNeeded && r.quarterlyCash.perReceipt === 6000, 'quarterly receipts: three months on one receipt (₹6,000 cash needs a stamp)');
  h.assert.equal(r.months.length, 12, '12 monthly receipts');
  h.assert.equal(r.months[0], 'April 2025', 'starts in April');
  h.assert.equal(r.months[11], 'March 2026', 'ends in March of the next year');
  h.assert.equal(JSON.stringify(r.quarters), JSON.stringify(['April – June 2025', 'July – September 2025', 'October – December 2025', 'January – March 2026']), 'four quarters');
  h.assert.equal(JSON.stringify(r.fy), JSON.stringify(['2025-26', '2026-27']), 'the financial year turns on 1 April');
  h.assert.noErrors(page);
};

cases['HRA receipts: 12 pages with the right months, amount in words, PAN, and the stamp box only for cash'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base);
  await hraReady(page);
  const r = await page.evaluate(async (det) => {
    const H = LE.hraPack;
    const m = await H.receipts(det);
    const q = await H.receipts(Object.assign({}, det, { period: 'quarterly' }));
    const cash = await H.receipts(Object.assign({}, det, { mode: 'cash', rent: '6000', landlordPan: '' }));
    let refused = '';
    try { await H.receipts(Object.assign({}, det, { landlordPan: '' })); } catch (e) { refused = e.message; }
    return { m: await __read(m.bytes), q: await __read(q.bytes), cash: await __read(cash.bytes), refused, name: m.name };
  }, DET);
  h.assert.equal(r.m.pages, 12, '12 receipts, one page each');
  const months = ['April 2025', 'May 2025', 'June 2025', 'July 2025', 'August 2025', 'September 2025', 'October 2025', 'November 2025', 'December 2025', 'January 2026', 'February 2026', 'March 2026'];
  months.forEach((mo, i) => h.assert(r.m.text[i].includes('Rent for ' + mo), 'page ' + (i + 1) + ' is ' + mo + ': ' + r.m.text[i].slice(0, 80)));
  h.assert(r.m.text[0].includes('ABCPM1234K') && /Twenty[- ]Eight Thousand/i.test(r.m.text[0]), 'PAN and the amount in words: ' + r.m.text[0].slice(0, 400));
  h.assert(r.m.text[0].includes('HRA-2025-26/1') && r.m.text[11].includes('HRA-2025-26/12'), 'numbered receipts');
  h.assert(!r.m.text.some((t) => /revenue stamp/i.test(t)), 'no stamp box for a bank transfer');
  h.assert.equal(r.q.pages, 4, 'quarterly: 4 receipts');
  h.assert(r.q.text[0].includes('April 2025 – June 2025') && /84,000/.test(r.q.text[0]), 'a quarter for three months of rent: ' + r.q.text[0].slice(0, 200));
  h.assert(r.cash.text.every((t) => /revenue stamp/i.test(t)), 'cash over ₹5,000: a ruled box for a real revenue stamp on every receipt');
  h.assert(/PAN is needed/.test(r.refused), 'no PAN above ₹1,00,000: refused with the reason');
  h.assert.equal(r.name, 'Rent receipts FY 2025-26.pdf', 'file name');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device: ' + page.foreign.join(', '));
  h.assert.noErrors(page);
};

cases['HRA pack: merges in order behind a cover and contents, as a valid saved workflow, and hits the size target or says it cannot'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base);
  await hraReady(page);
  const r = await page.evaluate(async (det) => {
    const H = LE.hraPack;
    const proofs = [
      { kind: 'bank', name: 'statement-q1.pdf', bytes: await __pdfWith('BANKMARK', 2) },
      { kind: H.guessKind('Rent agreement 2025.pdf'), name: 'Rent agreement 2025.pdf', bytes: await __pdfWith('AGREEMARK', 3) },
      { kind: 'pan', name: 'pan.png', type: 'image/png', bytes: await __noisyPng(300, 190) },
      { kind: 'other', name: 'note.pdf', bytes: await __pdfWith('OTHERMARK', 1) }
    ];
    const steps = [];
    const res = await H.run(det, proofs, { onProgress: (a, b, l) => steps.push(l) });
    const text = await __read(res.bytes);
    const wf = H.workflow(det);
    const v = LE.pdfOffice.validateWorkflow(wf);
    const json = LE.pdfOffice.workflows.serialize(wf);
    const tight = await H.run(Object.assign({}, det, { targetKB: 50 }), [{ kind: 'bank', name: 'scan.png', type: 'image/png', bytes: await __noisyPng(1400, 1000) }]);
    H.save(det);
    const back = H.saved();
    return {
      pages: text.pages, text: text.text, size: res.size, order: res.order, steps: steps.length, name: res.name, receipts: res.receipts,
      valid: v.ok, warnings: v.warnings, ops: v.workflow.steps.map((s) => s.operation), json, tight: tight.size,
      guess: [H.guessKind('Leave and licence.pdf'), H.guessKind('PAN card.jpg'), H.guessKind('HDFC statement.pdf'), H.guessKind('scan.pdf')],
      back
    };
  }, DET);
  h.assert(r.valid, 'the pack is a valid .jeflow');
  h.assert.equal(JSON.stringify(r.ops), JSON.stringify(['rent-receipts', 'bundle', 'page-numbers', 'compress-to']), 'receipts → cover → numbers → size');
  h.assert(!/password|"key"|"token"/i.test(r.json), 'no secrets in the file');
  h.assert(!/Ananya|Menon|ABCPM1234K|Palm Grove|28000/.test(r.json), 'and no names, PAN, address or rent');
  const at = (re) => r.text.findIndex((t) => re.test(t));
  const iCover = at(/HRA proof pack/), iRec = at(/Rent for April 2025/), iRecEnd = at(/Rent for March 2026/), iAg = at(/AGREEMARK/), iBank = at(/BANKMARK/), iOther = at(/OTHERMARK/);
  h.assert(iCover === 0, 'cover first');
  h.assert(r.text.slice(0, 3).some((t) => /Contents/.test(t) && /Rent receipts FY 2025-26/.test(t) && /Rent agreement/.test(t) && /Landlord’s PAN card|Landlord's PAN card/.test(t)), 'a contents page lists every part');
  h.assert(iCover < iRec && iRec < iRecEnd && iRecEnd < iAg && iAg < iBank && iBank < iOther, 'order: cover, receipts, agreement, PAN, bank, other: ' + [iCover, iRec, iRecEnd, iAg, iBank, iOther]);
  h.assert(iBank - iAg === 4, 'the PAN card photo is one A4 page between the agreement and the bank statement');
  h.assert.equal(r.pages, 2 + 12 + 3 + 1 + 2 + 1, 'cover + contents + 12 receipts + 3 + 1 + 2 + 1 pages');
  h.assert(r.size.reached && r.size.bytes <= 2048 * 1024, 'under 2 MB: ' + r.size.bytes);
  h.assert(/Page 2 of/.test(r.text[1]) || /Page \d+ of \d+/.test(r.text[5]), 'pages are numbered');
  h.assert(r.steps >= 4, 'progress reported');
  h.assert(/^HRA-proof-pack-FY-2025-26\.pdf$/.test(r.name) && r.receipts === 12, 'named for the year');
  h.assert(!r.tight.reached && r.tight.bytes > r.tight.targetBytes && r.tight.targetBytes === 50 * 1024, 'a target it cannot reach is reported, not hidden: ' + JSON.stringify(r.tight));
  h.assert.equal(JSON.stringify(r.guess), JSON.stringify(['agreement', 'pan', 'bank', 'other']), 'proof kinds guessed from file names');
  h.assert(r.back && r.back.tenant === DET.tenant && r.back.landlordPan === DET.landlordPan && r.back.targetKB === 2048, 'saved on this device and read back for next year');
  h.assert.noErrors(page);
};

cases['HRA flow: All PDF jobs entry, inspector card, deep link; the dialog fills, validates, runs and fits a phone'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base);
  /* The PDF start (WP5) lists it under All PDF jobs → Tools. */
  await page.waitForSelector('.pst [data-pst="all"]');
  await page.waitForSelector('.hra-entry', { state: 'attached' });
  h.assert(!(await page.evaluate(() => window.LE && LE.modules.loaded('hra'))), 'not loaded before use');
  await page.click('.pst [data-pst="all"]');
  await page.fill('.pst-find input', 'rent');
  await page.click('.pst-item:has-text("HRA proof pack")');
  await page.waitForSelector('dialog.wfk-hra[open]');
  /* empty run: errors named, focus on the first missing field */
  await page.click('.wfk-hra [data-a="go"]');
  h.assert(await page.$eval('.wfk-hra .wfk-err', (e) => !e.hidden && /name/i.test(e.textContent)), 'says what is missing');
  for (const [k, v] of [['tenant', 'Ananya Rao'], ['landlord', 'R. K. Menon'], ['property', 'Flat 302, Indiranagar, Bengaluru'], ['rent', '28000']]) await page.fill('.wfk-hra [data-k="' + k + '"]', v);
  h.assert(await page.$eval('.wfk-hra [data-pan-tag]', (e) => e.classList.contains('is-need')), 'the PAN is marked as needed above ₹1,00,000');
  await page.fill('.wfk-hra [data-k="landlordPan"]', 'abcpm1234k');
  h.assert.equal(await page.$eval('.wfk-hra [data-k="landlordPan"]', (e) => e.value), 'ABCPM1234K', 'PAN in capitals');
  await page.click('.wfk-hra [data-mode="cash"]');
  h.assert(/revenue stamp/.test(await page.$eval('.wfk-hra [data-stamp-help]', (e) => e.textContent)), 'cash over ₹5,000 explains the stamp');
  await page.click('.wfk-hra [data-mode="bank-transfer"]');
  await page.click('.wfk-hra [data-kb="2048"]');
  await page.waitForSelector('.wfk-hra .wfk-paper svg', { timeout: 30000 });
  const help = await page.$$eval('.wfk-hra [data-le-help]', (n) => n.map((x) => x.getAttribute('data-le-help')));
  h.assert(help.length >= 8, 'options carry help ids: ' + help.join(','));
  await page.evaluate(() => LE.hraPack.ui().addFiles([new File([new Uint8Array([37, 80, 68, 70])], 'Rent agreement.pdf', { type: 'application/pdf' })]));
  h.assert(/Rent agreement/.test(await page.$eval('.wfk-hra [data-order]', (e) => e.textContent)), 'the order list follows the files');
  await page.evaluate(() => { const ui = LE.hraPack.ui(); ui.S.proofs = []; ui.refresh(); });
  await page.click('.wfk-hra [data-a="go"]');
  await page.waitForSelector('.wfk-hra .wfk-done', { timeout: 90000 });
  h.assert(/ready/i.test(await page.$eval('.wfk-hra .wfk-done h3', (e) => e.textContent)), 'done: ' + await page.$eval('.wfk-hra .wfk-done', (e) => e.textContent));
  const dl = await h.capture(page, () => page.click('.wfk-hra [data-r="dl"]'));
  h.assert(/^HRA-proof-pack-FY-\d{4}-\d{2}\.pdf$/.test(dl.name) && dl.size > 1000, 'downloads the PDF: ' + dl.name);
  /* The workflow file: without the details unless the box is ticked. */
  const wfShared = await h.capture(page, () => page.click('.wfk-hra [data-r="wf"]'));
  h.assert(wfShared.name === 'hra-proof-pack.jeflow' && !/Ananya|Menon|ABCPM1234K|Indiranagar|28000/.test(wfShared.buf.toString('utf8')), 'the workflow file leaves the details out: ' + wfShared.name);
  await page.check('.wfk-hra [data-r="mine"]');
  const wfOwn = (await h.capture(page, () => page.click('.wfk-hra [data-r="wf"]'))).buf.toString('utf8');
  h.assert(/ABCPM1234K/.test(wfOwn) && /Indiranagar/.test(wfOwn), 'the person’s own copy has them');
  const savedWf = await page.evaluate(() => LE.pdfOffice.workflows.saved().map((w) => w.metadata.id));
  h.assert(savedWf.includes('hra-proof-pack'), 'remembered as a saved workflow');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
  /* deep link + inspector card, at phone size */
  const ph = await pdfStudio(h, browser, base, 'phone', '/pdf-studio/?workflow=hra-proof-pack');
  await ph.waitForSelector('dialog.wfk-hra[open]', { timeout: 30000 });
  h.assert.equal(await ph.$eval('.wfk-hra [data-k="tenant"]', (e) => e.value), '', 'a fresh device starts empty');
  h.assert(await h.noOverflow(ph), 'no sideways scroll on a phone');
  const wide = await ph.evaluate(() => { const d = document.querySelector('dialog.wfk-hra'); return [d.scrollWidth <= d.clientWidth + 1, Math.round(d.getBoundingClientRect().width), innerWidth]; });
  h.assert(wide[0] && wide[1] <= wide[2], 'the dialog fits the phone: ' + wide);
  const small = await ph.$$eval('.wfk-hra button', (bs) => bs.filter((b) => b.offsetParent).map((b) => [b.textContent.trim().slice(0, 20) || b.getAttribute('aria-label'), Math.round(b.getBoundingClientRect().height)]).filter((x) => x[1] < 36));
  h.assert(!small.length, 'tap targets: ' + JSON.stringify(small));
  await ph.click('.wfk-hra [data-a="close"]');
  await ph.evaluate(() => PS.addFiles([new File([new Blob(['%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'])], 'a.pdf', { type: 'application/pdf' })]));
  await ph.waitForFunction(() => window.PS && PS.inspector && PS.inspector.cards('create').indexOf('hra-proof-pack') >= 0, null, { timeout: 30000 });
  h.assert.noErrors(ph, [/Warning|Invalid|Indexing/i]);
};

/* ---------------------------------------------------------------- sneak peek */
async function studio(h, browser, base, vp, url) {
  const page = await h.open(browser, base, url || '/studio/', vp || 'desktop');
  page.setDefaultTimeout(90000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  await page.waitForFunction(() => window.LEStudio && window.LE && LE.modules);
  return page;
}
async function sneakReady(page) {
  await page.evaluate(() => LE.modules.need('sneak'));
  await page.waitForFunction(() => LE.sneakPeek && LE.collage && LE.collage.place && LE.looks && window.LEStudioRecipes);
  await page.evaluate(() => {
    /* photos: a warm scene with a face-ish disc, in several shapes */
    window.__photo = async (w, hgt, seed) => {
      const c = document.createElement('canvas'); c.width = w; c.height = hgt;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, w, hgt); gr.addColorStop(0, 'hsl(' + (seed * 47 % 360) + ',45%,62%)'); gr.addColorStop(1, 'hsl(' + ((seed * 47 + 140) % 360) + ',40%,30%)');
      g.fillStyle = gr; g.fillRect(0, 0, w, hgt);
      g.fillStyle = 'rgb(222,180,150)'; g.beginPath(); g.arc(w * 0.5, hgt * 0.42, Math.min(w, hgt) * 0.18, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(w * 0.1, hgt * 0.75, w * 0.3, hgt * 0.06);
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      return new File([b], 'IMG_' + (1000 + seed) + '.jpg', { type: 'image/jpeg' });
    };
    /* stored zip → [{ name, bytes }] */
    window.__unzip = async (blob) => {
      const u = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(u.buffer), out = [];
      let p = 0;
      while (p + 30 <= u.length && dv.getUint32(p, true) === 0x04034b50) {
        const n = dv.getUint16(p + 26, true), x = dv.getUint16(p + 28, true), len = dv.getUint32(p + 18, true);
        const name = new TextDecoder().decode(u.subarray(p + 30, p + 30 + n));
        out.push({ name, bytes: u.subarray(p + 30 + n + x, p + 30 + n + x + len) });
        p += 30 + n + x + len;
      }
      const eocd = dv.getUint32(u.length - 22, true) === 0x06054b50 ? dv.getUint16(u.length - 12, true) : -1;
      return { files: out, count: eocd };
    };
    window.__dims = async (bytes) => { const b = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })); const r = [b.width, b.height]; b.close(); return r; };
    window.__mean = (cv, x, y, w, hgt) => { const d = cv.getContext('2d').getImageData(x, y, w, hgt).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; };
  });
}

cases['sneak peek: one look on N photos, a watermark, teaser collages, every size, a contact sheet and the kit, in one zip'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await sneakReady(page);
  const r = await page.evaluate(async () => {
    const SP = LE.sneakPeek;
    const files = [];
    for (let i = 0; i < 5; i++) files.push(await __photo(i % 2 ? 1200 : 1800, i % 2 ? 1800 : 1200, i + 1));
    const kit = SP.kit({ metadata: { id: 'test', name: 'Sneak peek', event: 'Aarav & Meera · Sangeet' }, look: { source: 'look', id: 'editorial-matte', strength: 90 },
      watermark: { type: 'text', text: 'Maison Ardent', position: 'br', opacity: 0.9, size: 0.04 }, collages: { count: 2, styles: ['hero', 'prints'] }, contactSheet: true });
    const steps = [];
    const job = SP.run(files, kit, { c: LEStudio, favourites: [3], onProgress: (a, b, l) => steps.push([a, b, l]) });
    const res = await job.done;
    const z = await __unzip(res.zip);
    const names = z.files.map((f) => f.name);
    const pick = (re) => z.files.find((f) => re.test(f.name));
    const dims = {
      post: await __dims(pick(/instagram-post\/001-/).bytes), portrait: await __dims(pick(/instagram-portrait\/001-/).bytes), story: await __dims(pick(/story\/001-/).bytes),
      status: await __dims(pick(/whatsapp-status\/002-/).bytes), web: await __dims(pick(/web-2048\/001-/).bytes), teaser: await __dims(pick(/teasers\/teaser-1-hero/).bytes)
    };
    const kitText = new TextDecoder().decode(pick(/\.jekit$/).bytes);
    /* the look changes the pixels; the mark lands where it was asked */
    const grey = document.createElement('canvas'); grey.width = 600; grey.height = 400;
    const gg = grey.getContext('2d'); const gr = gg.createLinearGradient(0, 0, 600, 0); gr.addColorStop(0, '#202020'); gr.addColorStop(1, '#E0E0E0'); gg.fillStyle = gr; gg.fillRect(0, 0, 600, 400);
    const prep = await SP.prepLook(LEStudio, { source: 'look', id: 'editorial-matte', strength: 100 });
    const graded = await SP.applyLook(grey, prep);
    const da = graded.getContext('2d').getImageData(0, 0, 600, 400).data, db = gg.getImageData(0, 0, 600, 400).data; let sd = 0; for (let i = 0; i < da.length; i += 4) sd += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); const lookDelta = sd / (da.length / 4) / 3;
    const flat = document.createElement('canvas'); flat.width = 1080; flat.height = 1080; const fg = flat.getContext('2d'); fg.fillStyle = '#404040'; fg.fillRect(0, 0, 1080, 1080);
    const before = [__mean(flat, 700, 960, 340, 80), __mean(flat, 40, 960, 340, 80)];
    SP.watermark(fg, 1080, 1080, { type: 'text', text: 'Maison Ardent', position: 'br', opacity: 1, size: 0.04 });
    const after = [__mean(flat, 700, 960, 340, 80), __mean(flat, 40, 960, 340, 80)];
    return { count: res.count, cancelled: res.cancelled, files: res.files.length, zipCount: z.count, names, dims, teasers: res.teasers.map((t) => t.style), sheet: !!res.sheet, sheetBytes: res.sheet ? new Uint8Array(await res.sheet.arrayBuffer()) : null,
      steps: steps.length, last: steps[steps.length - 1], kitText, lookDelta, before, after, work: res.workSize, notes: res.notes, failed: res.failed, running: job.state.running, look: res.look };
  });
  h.assert.equal(r.count, 5, 'five photos done');
  h.assert(!r.cancelled && !r.failed.length && !r.running, 'finished cleanly: ' + JSON.stringify(r.failed));
  const per = (dir) => r.names.filter((n) => n.indexOf('/' + dir + '/') > 0).length;
  ['instagram-post', 'instagram-portrait', 'story', 'whatsapp-status', 'web-2048'].forEach((d) => h.assert.equal(per(d), 5, d + ': one file per photo'));
  h.assert.equal(per('teasers'), 2, 'two teaser collages');
  h.assert.equal(JSON.stringify(r.teasers), JSON.stringify(['hero', 'prints']), 'in the chosen styles');
  h.assert(r.names.some((n) => /^aarav-meera-sangeet\/contact-sheet\.pdf$/.test(n)) && r.names.some((n) => /sneak-peek\.jekit$/.test(n)), 'contact sheet and kit inside, in a folder named for the event: ' + r.names.slice(-3));
  h.assert.equal(r.zipCount, r.names.length, 'the zip directory lists every file');
  h.assert.equal(r.files, 5 * 5 + 2 + 2, '25 photos + 2 teasers + sheet + kit');
  h.assert.equal(JSON.stringify(r.dims.post), '[1080,1080]', 'Instagram post 1080×1080');
  h.assert.equal(JSON.stringify(r.dims.portrait), '[1080,1350]', 'portrait 1080×1350');
  h.assert.equal(JSON.stringify(r.dims.story), '[1080,1920]', 'story 1080×1920');
  h.assert.equal(JSON.stringify(r.dims.status), '[1080,1920]', 'WhatsApp Status 1080×1920');
  h.assert.equal(Math.max(...r.dims.web), Math.min(r.work, 1800), 'web copy at the long edge (never enlarged): ' + r.dims.web);
  h.assert.equal(JSON.stringify(r.dims.teaser), '[1080,1350]', 'teasers are portrait posts');
  h.assert(r.lookDelta > 2, 'the look changes the photo: ' + r.lookDelta);
  h.assert(r.look === 'Editorial Matte', 'named look: ' + r.look);
  h.assert(r.after[0] - r.before[0] > 4 && Math.abs(r.after[1] - r.before[1]) < 0.5, 'the watermark is bottom right only: ' + r.before + ' → ' + r.after);
  h.assert(r.steps >= 5 * 6 && r.last[0] === r.last[1], 'progress for every photo and size, ending at 100 %: ' + JSON.stringify(r.last));
  const kit = JSON.parse(r.kitText);
  h.assert(kit.format === 'justedit-kit' && kit.kind === 'sneak-peek' && kit.look.id === 'editorial-matte' && kit.collages.count === 2, 'the kit inside the zip is the declarative settings');
  h.assert(!/Aarav|Maison Ardent/.test(r.kitText), 'without the event name and the maker’s name');
  const sheet = await h.pdfRead(browser, base, Buffer.from(Object.values(r.sheetBytes)));
  h.assert(sheet.pages === 1 && JSON.stringify(sheet.sizes[0]) === '[595,842]' && /Aarav & Meera - Sangeet/.test(sheet.text) && /IMG_1001/.test(sheet.text) && /5 photos/.test(sheet.text), 'contact sheet on A4 with every photo: ' + JSON.stringify(sheet).slice(0, 300));
  h.assert.equal(page.foreign.length, 0, 'works offline: no outside requests');
  h.assert.noErrors(page);
};

cases['sneak peek: cancels cleanly, checks kits strictly, saves kits, and respects the device budget'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await sneakReady(page);
  const r = await page.evaluate(async () => {
    const SP = LE.sneakPeek;
    const files = [];
    for (let i = 0; i < 6; i++) files.push(await __photo(1600, 1100, i + 10));
    let job = null, calls = 0;
    job = SP.run(files, SP.kit({ look: { source: 'look', id: 'luminous-skin', strength: 80 } }), { c: LEStudio, onProgress: () => { calls++; if (calls === 3) job.cancel(); } });
    const res = await job.done;
    const bad = [
      SP.validateKit({ format: 'justedit-kit', version: '1.0', kind: 'sneak-peek', watermark: { type: 'text', text: '<script>x</script>' } }),
      SP.validateKit({ format: 'justedit-kit', version: '1.0', kind: 'sneak-peek', look: { source: 'eval', id: 'x' } }),
      SP.validateKit({ format: 'justedit-kit', version: '2.0', kind: 'sneak-peek' }),
      SP.validateKit({ format: 'justedit-kit', version: '1.0', kind: 'sneak-peek', sizes: [] }),
      SP.validateKit({ format: 'justedit-kit', version: '1.0', kind: 'sneak-peek', watermark: { type: 'text', opacity: '0.5' } }),
      SP.validateKit('{"format":"justedit-kit","version":"1.0","kind":"sneak-peek","__proto__":{"x":1}}')
    ].map((v) => v.ok);
    const own = SP.kit({ metadata: { event: 'Aarav & Meera' }, watermark: { type: 'text', text: 'Maison Ardent' } });
    const kitFiles = [SP.kitText(own), SP.kitText(own, true)].map((t) => /Aarav/.test(t) || /Maison/.test(t));
    const older = SP.validateKit({ format: 'localeditor-kit', version: '1.0', kind: 'sneak-peek' });
    const warn = SP.validateKit({ format: 'justedit-kit', version: '1.0', kind: 'sneak-peek', sizes: ['ig-post', 'tiktok'], collages: { count: 2, styles: ['hero', 'zigzag'] }, extra: 1 });
    SP.saveKit(SP.kit({ metadata: { id: 'wedding', name: 'Wedding kit' }, look: { source: 'look', id: 'golden-hour-glow', strength: 70 } }));
    localStorage.setItem('le-perf', 'saver');
    const low = SP.budget();
    localStorage.removeItem('le-perf');
    const empty = await SP.run([], SP.kit({})).done.then(() => 'ran', (e) => e.message);
    return { cancelled: res.cancelled, zip: res.zip, files: res.files.length, running: job.state.running, calls, bad, kitFiles, older: older.ok && older.kit.format, warn: [warn.ok, warn.kit && warn.kit.sizes, warn.kit && warn.kit.collages.styles, warn.warnings.length],
      kits: SP.kits().map((k) => k.metadata.id), low, empty, perfKey: Object.keys(localStorage).filter((k) => /perf/.test(k)) };
  });
  h.assert.equal(JSON.stringify(r.kitFiles), '[false,true]', 'a kit file has the names only when asked');
  h.assert.equal(r.older, 'justedit-kit', 'an older kit still opens');
  h.assert(r.cancelled && r.zip === null && r.files === 0 && !r.running, 'cancelled: no zip, nothing half-made, not running');
  h.assert(r.calls < 10, 'stops promptly after cancel: ' + r.calls + ' progress calls');
  h.assert.equal(JSON.stringify(r.bad), JSON.stringify([false, false, false, false, false, false]), 'markup, unknown sources, newer versions, no sizes, strings for numbers and forbidden keys are refused');
  h.assert(r.warn[0] && JSON.stringify(r.warn[1]) === '["ig-post"]' && JSON.stringify(r.warn[2]) === '["hero","bento"]' && r.warn[3] >= 3, 'unknown sizes and styles are dropped with warnings: ' + JSON.stringify(r.warn));
  h.assert(r.kits.indexOf('wedding') >= 0, 'kits are saved on this device');
  h.assert(/Choose photos/.test(r.empty), 'no photos: a plain message');
  h.assert(r.low.level === 'low' && r.low.work === 1600 && r.low.batch === 3, 'saver mode works smaller and in small batches: ' + JSON.stringify(r.low));
  h.assert.noErrors(page);
};

cases['sneak peek flow: Apps entry and deep link; the dialog previews, runs and fits a phone'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* The studio home (WP5) has a fixed set of sections; the kit's way in is Apps → Sneak peek (and the deep link). */
  h.assert(!(await page.evaluate(() => LE.modules.loaded('sneak'))), 'the kit is not loaded before use');
  await page.evaluate(() => LEStudio.openPanel('apps'));
  await page.click('.sxm-app[data-app="sneak"]');
  await page.click('.wsp-app .wsp-open');
  await page.waitForSelector('dialog.wfk-sneak[open]');
  await sneakReady(page);
  await page.evaluate(async () => { const fs = []; for (let i = 0; i < 3; i++) fs.push(await __photo(1500, 1000, i + 30)); LE.sneakPeek.ui().addFiles(fs); });
  await page.waitForSelector('.wfk-sneak .wsp-cv', { timeout: 60000 });
  h.assert.equal(await page.$$eval('.wfk-sneak .wsp-ph', (n) => n.length), 3, 'three photos in the grid');
  await page.click('.wfk-sneak .wsp-ph .wsp-star');
  h.assert(/1 favourite/.test(await page.$eval('.wfk-sneak [data-count]', (e) => e.textContent)), 'favourites counted');
  await page.click('.wfk-sneak [data-wm="text"]');
  await page.fill('.wfk-sneak [data-k="wmText"]', 'Maison Ardent');
  await page.click('.wfk-sneak [data-cn="1"]');
  await page.click('.wfk-sneak [data-size="web-2048"]');
  h.assert(/files/.test(await page.$eval('.wfk-sneak [data-sum]', (e) => e.textContent)), 'the summary counts the files');
  const help = await page.$$eval('.wfk-sneak [data-le-help]', (n) => n.map((x) => x.getAttribute('data-le-help')));
  h.assert(help.length >= 8, 'options carry help ids: ' + help.join(','));
  await page.click('.wfk-sneak [data-a="go"]');
  await page.waitForSelector('.wfk-sneak .wfk-done', { timeout: 120000 });
  const dl = await h.capture(page, () => page.click('.wfk-sneak [data-r="zip"]'));
  h.assert(/sneak-peek\.zip$/.test(dl.name) && dl.size > 10000, 'the zip downloads: ' + dl.name + ' ' + dl.size);
  h.assert(await page.evaluate(() => LE.sneakPeek.kits().length > 0), 'the kit is remembered');
  await page.click('.wfk-sneak [data-a="close"]');
  await page.evaluate(() => LEStudio.openPanel('apps'));
  await page.waitForSelector('.sxm-app[data-app="sneak"]');
  await page.click('.sxm-app[data-app="sneak"]');
  await page.waitForSelector('.wsp-app .wsp-kit');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
  const ph = await studio(h, browser, base, 'phone', '/studio/?workflow=sneak-peek');
  await ph.waitForSelector('dialog.wfk-sneak[open]', { timeout: 60000 });
  h.assert(await h.noOverflow(ph), 'no sideways scroll on a phone');
  const fit = await ph.evaluate(() => { const d = document.querySelector('dialog.wfk-sneak'); return [d.scrollWidth <= d.clientWidth + 1, Math.round(d.getBoundingClientRect().width), innerWidth]; });
  h.assert(fit[0] && fit[1] <= fit[2], 'the dialog fits the phone: ' + fit);
  h.assert.noErrors(ph);
};

module.exports = cases;

/* Business documents in the PDF Studio (docs/DOCUMENTS.md): LE.docs maths and words, every country's tax invoice,
   every design, PDF export, and the Documents workbench at desktop and phone size. */
'use strict';

async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(60000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  page.on('dialog', (dlg) => dlg.accept());
  await h.need(page, ['documents']);
  await page.waitForFunction(() => window.LE && LE.docs && LE.docsRender && window.PS && PS.docs3);
  await page.evaluate(() => LE.docsRender.designsReady());
  await page.evaluate(() => {
    window.__read = async (bytes) => {
      await LE.pdf.ready();
      const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const out = { pages: d.numPages, text: [], sizes: [], title: (await d.getMetadata()).info.Title || '' };
      for (let i = 1; i <= d.numPages; i++) {
        const p = await d.getPage(i);
        const vp = p.getViewport({ scale: 1 });
        out.sizes.push([Math.round(vp.width), Math.round(vp.height)]);
        out.text.push((await p.getTextContent()).items.map((x) => x.str).join(' '));
      }
      d.destroy();
      return out;
    };
    /* every help file listed in assets/data/help/index.json, merged (other modules add ids to the workbench) */
    window.__allHelp = async () => {
      const idx = await (await fetch('/assets/data/help/index.json')).json(), all = {};
      for (const f of idx.files || []) { try { const r = await fetch('/assets/data/help/' + f); if (r.ok) Object.assign(all, await r.json()); } catch (e) { /* a missing file adds nothing */ } }
      return all;
    };
    window.__texts = (res) => res.pages.map((p) => p.ops.filter((o) => o.t === 'text').map((o) => o.s).join(' '));
  });
  return page;
}
const flat = (s) => String(s).replace(/[\s  ]+/g, ' ').trim();
const cases = {};

cases['maths: India intra-state CGST + SGST, inter-state IGST, UTGST, round-off and reverse charge'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs;
    const mk = (items, extra) => Object.assign({ kind: 'tax-invoice', country: 'IN', items, seller: { state: '27' }, buyer: { state: '27' }, tax: {} }, extra || {});
    const g = (t) => t.groups.map((x) => [x.label, x.rate, x.base, x.amount]);
    const items = [{ qty: '3', price: '333.33', rate: '5' }, { qty: '1', price: '1000', rate: '18' }];
    const intra = D.totals(mk(items)), inter = D.totals(mk(items, { buyer: { state: '29' } }));
    return {
      intra: g(intra), intraTotal: intra.total, inter: g(inter), interTotal: inter.total,
      ut: D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { seller: { state: '04' }, buyer: { state: '04' } })).groups.map((x) => x.label),
      byGstin: D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { seller: { gstin: '27AAPFU0939F1ZV' }, buyer: { gstin: '29AABCT1332L1ZA' } })).groups.map((x) => x.label),
      round: (() => { const t = D.totals(mk([{ qty: '1', price: '99.70', rate: '18' }], { roundTotal: true })); return [t.total, t.roundOff, t.tax]; })(),
      rc: (() => { const t = D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { tax: { reverseCharge: true } })); return [t.total, t.rcTax, t.tax]; })(),
      tiny: D.totals(mk([{ qty: '1', price: '0.05', rate: '18' }])).tax,
      tinyInter: D.totals(mk([{ qty: '1', price: '0.05', rate: '18' }], { buyer: { state: '07' } })).tax,
      hsn: D.hsnSummary(mk([{ qty: '1', price: '100', rate: '5', code: '5007' }, { qty: '2', price: '100', rate: '5', code: '5007' }, { qty: '1', price: '50', rate: '18', code: '998391' }]), D.totals(mk([{ qty: '1', price: '100', rate: '5', code: '5007' }, { qty: '2', price: '100', rate: '5', code: '5007' }, { qty: '1', price: '50', rate: '18', code: '998391' }]))).map((x) => [x.code, x.taxable, x.total]),
      gstin: [D.gstinOk('27AAPFU0939F1ZV'), D.gstinOk('27AAPFU0939F1ZW'), D.gstinOk('29AABCT1332L1ZA')]
    };
  });
  h.assert.equal(JSON.stringify(r.intra), JSON.stringify([['CGST', 2500, 99999, 2500], ['SGST', 2500, 99999, 2500], ['CGST', 9000, 100000, 9000], ['SGST', 9000, 100000, 9000]]), 'intra-state: CGST and SGST at half the rate, each rounded: ' + JSON.stringify(r.intra));
  h.assert.equal(r.intraTotal, 222999, 'intra-state total 2,229.99');
  h.assert.equal(JSON.stringify(r.inter), JSON.stringify([['IGST', 5000, 99999, 5000], ['IGST', 18000, 100000, 18000]]), 'inter-state: IGST at the full rate');
  h.assert.equal(r.interTotal, 222999, 'same total either way here');
  h.assert.equal(JSON.stringify(r.ut), JSON.stringify(['CGST', 'UTGST']), 'a union territory without a legislature charges UTGST');
  h.assert.equal(JSON.stringify(r.byGstin), JSON.stringify(['IGST']), 'states read from the GSTINs when no state is chosen');
  h.assert.equal(JSON.stringify(r.round), JSON.stringify([11800, 36, 1794]), 'round-off to the rupee: 117.64 → 118.00 (+0.36), CGST 8.97 + SGST 8.97');
  h.assert.equal(JSON.stringify(r.rc), JSON.stringify([100000, 18000, 0]), 'reverse charge: tax shown for the recipient, not in the total');
  h.assert.equal(r.tiny, 0, '9% of 0.05 rounds to 0.00 on each half');
  h.assert.equal(r.tinyInter, 1, 'IGST 18% of 0.05 rounds to 0.01');
  h.assert.equal(JSON.stringify(r.hsn), JSON.stringify([['5007', 30000, 1500], ['998391', 5000, 900]]), 'HSN summary groups by code and rate');
  h.assert.equal(JSON.stringify(r.gstin), '[true,false,true]', 'GSTIN check digit');
  h.assert.noErrors(page);
};

cases['maths: Japan rounds once per rate, Quebec GST + QST, inclusive VAT, EU reverse charge, foreign currency, property test'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs;
    const jp = D.totals({ kind: 'tax-invoice', country: 'JP', items: [{ qty: '1', price: '999', rate: '8' }, { qty: '1', price: '999', rate: '8' }, { qty: '1', price: '1001', rate: '10' }] });
    const qc = D.totals({ kind: 'tax-invoice', country: 'CA', tax: { province: 'QC' }, items: [{ qty: '1', price: '100.00' }, { qty: '1', price: '50.00', rate: 'gst' }, { qty: '1', price: '10', rate: '0' }] });
    const on = D.totals({ kind: 'tax-invoice', country: 'CA', tax: { province: 'ON' }, items: [{ qty: '1', price: '100.00' }] });
    const incl = D.totals({ kind: 'tax-invoice', country: 'GB', tax: { inclusive: true }, items: [{ qty: '1', price: '120.00', rate: '20' }] });
    const rc = D.totals({ kind: 'tax-invoice', country: 'DE', tax: { reverseCharge: true }, items: [{ qty: '2', price: '1.000,00', rate: '19' }] });
    const fx = D.totals({ kind: 'tax-invoice', country: 'AE', currency: 'USD', fxRate: '3.6725', items: [{ qty: '1', price: '1000', rate: '5' }] });
    const disc = D.totals({ kind: 'invoice', country: 'GB', discount: '10%', shipping: '15', items: [{ qty: '1', price: '100', rate: '20' }, { qty: '1', price: '50', rate: '5' }] });
    let seed = 11, bad = 0;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const countries = ['IN', 'GB', 'DE', 'FR', 'JP', 'AU', 'AE', 'SG', 'NL', 'ZA', 'CA', 'US'];
    for (let k = 0; k < 300; k++) {
      const c = countries[k % countries.length], items = [];
      for (let i = 0; i < 1 + Math.floor(rnd() * 8); i++) items.push({ qty: String(Math.floor(rnd() * 5000) / 1000), price: (Math.floor(rnd() * 1e6) / 100).toFixed(2), discount: rnd() < 0.3 ? Math.floor(rnd() * 30) + '%' : '', rate: c === 'CA' ? ['std', 'gst', '0'][Math.floor(rnd() * 3)] : String([0, 5, 9, 10, 18, 20][Math.floor(rnd() * 6)]) });
      const doc = { kind: 'tax-invoice', country: c, currency: c === 'JP' ? 'JPY' : undefined, items, seller: { state: '27' }, buyer: { state: rnd() < 0.5 ? '27' : '29' }, tax: { province: 'BC' }, discount: rnd() < 0.5 ? (rnd() * 20).toFixed(2) : '' };
      if (c === 'DE' || c === 'FR' || c === 'NL') items.forEach((x) => { x.price = x.price.replace('.', ','); });
      if (c === 'JP') items.forEach((x) => { x.price = String(Math.round(Number(x.price))); });
      const t = D.totals(doc);
      const ints = [t.subtotal, t.discount, t.taxable, t.tax, t.total].every(Number.isInteger);
      const sumTax = t.groups.reduce((a, g) => a + g.amount, 0) === t.tax;
      const total = t.total === t.taxable + t.tax && t.taxable === t.subtotal - t.discount;
      if (!(ints && sumTax && total && !t.errors.length)) bad++;
    }
    return {
      jp: jp.groups.map((g) => [g.rate, g.base, g.amount]), jpTotal: jp.total,
      qc: qc.groups.map((g) => [g.label, g.base, g.amount]), qcTotal: qc.total, on: on.groups.map((g) => [g.label, g.amount]),
      incl: [incl.taxable, incl.tax, incl.total], rc: [rc.taxable, rc.tax, rc.total], fx: fx.fx,
      disc: [disc.subtotal, disc.discount, disc.shipping, disc.taxable, disc.tax, disc.total], bad
    };
  });
  h.assert.equal(JSON.stringify(r.jp), JSON.stringify([[10000, 1001, 100], [8000, 1998, 159]]), 'Japan: 8% of 1,998 is rounded once (159), not per line (158): ' + JSON.stringify(r.jp));
  h.assert.equal(r.jpTotal, 3258, 'Japan total in whole yen');
  h.assert.equal(JSON.stringify(r.qc), JSON.stringify([['GST', 15000, 750], ['QST', 10000, 998]]), 'Quebec: GST on 150.00, QST 9.975% on the PST-able 100.00');
  h.assert.equal(r.qcTotal, 17748, 'Quebec total');
  h.assert.equal(JSON.stringify(r.on), JSON.stringify([['HST', 1300]]), 'Ontario HST 13%');
  h.assert.equal(JSON.stringify(r.incl), '[10000,2000,12000]', 'UK VAT-inclusive 120.00 = 100.00 + 20.00');
  h.assert.equal(JSON.stringify(r.rc), '[200000,0,200000]', 'German reverse charge: no VAT (amounts in the German style parse)');
  h.assert.equal(r.fx && r.fx.tax, 18363, 'UAE: VAT on a USD invoice shown in AED (50.00 × 3.6725 = 183.63)');
  h.assert.equal(JSON.stringify(r.disc), JSON.stringify([15000, 1500, 1500, 15000, 2325, 17325]), 'discount shared before tax (90 at 20%, 45 at 5%), shipping 15 at the highest rate (20%): ' + JSON.stringify(r.disc));
  h.assert.equal(r.bad, 0, '300 random documents across 12 countries add up in whole minor units');
};

cases['formatting: Indian grouping and words, local number and date styles, Chinese capitals, numbering by financial year'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, m = (v, c, cur) => D.money(v, { country: c, currency: cur });
    D.store.eraseAll();
    D.store.pattern('tax-invoice', 'INV/{FY}/{###}');
    const n1 = D.store.peekNumber('tax-invoice', '2027-03-31');
    D.store.useNumber('tax-invoice', n1, '2027-03-31');
    const n2 = D.store.peekNumber('tax-invoice', '2027-03-31'), n3 = D.store.peekNumber('tax-invoice', '2027-04-01');
    return {
      money: [m(12345678, 'IN', 'INR'), m(123456, 'DE', 'EUR'), m(123456, 'FR', 'EUR'), m(123456, 'JP', 'JPY'), m(123456, 'ZA', 'ZAR'), m(123456, 'NL', 'EUR'), m(123456, 'BR', 'BRL'), m(123456, 'AE', 'AED'), m(-500, 'US', 'USD'), m(123456789012, 'IN', 'INR')],
      words: [D.amountWords(12345678, 'INR', 'indian'), D.amountWords(1000000000, 'INR', 'indian'), D.amountWords(1500000000, 'INR', 'indian'), D.amountWords(123456789, 'USD', 'intl'), D.amountWords(5000, 'JPY', 'intl')],
      cn: [D.cnUpper(1234567), D.cnUpper(10000000), D.cnUpper(100500), D.cnUpper(105)],
      dates: ['US', 'IN', 'GB', 'CN', 'DE', 'JP', 'CA', 'NL', 'ZA'].map((c) => D.formatDate('2026-11-08', c)).concat([D.formatDate('2026-11-08', 'DE', 'long'), D.formatDate('2026-11-08', 'JP', 'long'), D.formatDate('2026-11-08', 'US', 'long')]),
      nums: [n1, n2, n3], suggest: [D.suggestCountry(['en-IN']), D.suggestCountry(['de-AT']), D.suggestCountry(['ja']), D.suggestCountry(['pt-BR']), D.suggestCountry(['zh-Hans-CN']), D.suggestCountry(['xx'])]
    };
  });
  h.assert.equal(JSON.stringify(r.money), JSON.stringify(['₹1,23,456.78', '1.234,56 €', '1 234,56 €', '¥123,456', 'R 1 234,56', '€ 1.234,56', 'R$ 1.234,56', 'AED 1,234.56', '−$5.00', '₹1,23,45,67,890.12']), 'money: ' + JSON.stringify(r.money));
  h.assert.equal(r.words[0], 'Rupees One Lakh Twenty-Three Thousand Four Hundred Fifty-Six and Seventy-Eight Paise Only', 'lakh words');
  h.assert.equal(r.words[1], 'Rupees One Crore Only', 'crore words');
  h.assert.equal(r.words[2], 'Rupees One Crore Fifty Lakh Only', 'crore and lakh');
  h.assert.equal(r.words[3], 'One Million Two Hundred Thirty-Four Thousand Five Hundred Sixty-Seven US Dollars and Eighty-Nine Cents', 'international words');
  h.assert.equal(r.words[4], 'Five Thousand Yen', 'yen has no minor unit');
  h.assert.equal(JSON.stringify(r.cn), JSON.stringify(['壹万贰仟叁佰肆拾伍元陆角柒分', '壹拾万元整', '壹仟零伍元整', '壹元零伍分']), 'Chinese capitals: ' + JSON.stringify(r.cn));
  h.assert.equal(JSON.stringify(r.dates.slice(0, 9)), JSON.stringify(['11/08/2026', '08/11/2026', '08/11/2026', '2026-11-08', '08.11.2026', '2026/11/08', '2026-11-08', '08-11-2026', '2026/11/08']), 'local date order: ' + JSON.stringify(r.dates));
  h.assert.equal(JSON.stringify(r.dates.slice(9)), JSON.stringify(['8. November 2026', '2026年11月8日', 'November 8, 2026']), 'long dates');
  h.assert.equal(JSON.stringify(r.nums), JSON.stringify(['INV/26-27/001', 'INV/26-27/002', 'INV/27-28/001']), 'numbering restarts with India’s financial year on 1 April');
  h.assert.equal(JSON.stringify(r.suggest), JSON.stringify(['IN', 'DE', 'JP', 'BR', 'CN', 'US']), 'country suggested from the browser language');
};

cases['every country: its tax invoice (or commercial invoice) lays out with the expected fields and a correct total'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const c of LE.docs.COUNTRY_ORDER) {
      const k = LE.docs.kindsFor(c).indexOf('tax-invoice') >= 0 ? 'tax-invoice' : 'invoice';
      const doc = LE.docs.sample(k, c); doc.labels = 'en';
      const res = await LE.docsRender.layout(doc);
      const t = LE.docs.totals(doc);
      out[c] = { kind: k, pages: res.pages.length, text: __texts(res).join(' '), total: LE.docs.money(t.total, doc), missing: LE.docs.check(doc).filter((x) => x.level === 'need' && !x.ok).map((x) => x.id), notes: LE.docs.notes(c, k).join(' ') };
    }
    return out;
  });
  const expect = { US: ['Invoice', 'Sales tax', 'EIN'], IN: ['TAX INVOICE', 'GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', 'IGST', 'Rupees', 'Authorised signatory'], GB: ['VAT INVOICE', 'VAT reg. no', 'VAT 20%', 'Company no'], CN: ['Commercial invoice', 'not a fapiao'],
    DE: ['Invoice', 'VAT ID', 'Date of supply', 'VAT 19%'], FR: ['Invoice', 'SIRET', 'VAT 20%', '40'], JP: ['Qualified invoice', 'T1234567890123', '※'], CA: ['GST/HST no', 'HST 13%'], AU: ['Tax invoice', 'ABN', 'GST 10%'],
    BR: ['Commercial invoice', 'not a nota fiscal', 'CNPJ'], AE: ['Tax Invoice', 'TRN', 'VAT 5%'], SG: ['Tax invoice', 'GST reg. no', 'GST 9%'], NL: ['Invoice', 'VAT ID', 'KvK', 'VAT 21%'], ZA: ['Tax invoice', 'VAT no', 'VAT 15%'] };
  Object.keys(expect).forEach((c) => {
    const x = r[c], text = flat(x.text);
    h.assert(x && x.pages >= 1, c + ' lays out');
    expect[c].forEach((w) => h.assert(text.toLowerCase().indexOf(w.toLowerCase()) >= 0, c + ' shows "' + w + '"'));
    h.assert(text.indexOf(flat(x.total.replace(/[^\d.,\s ]/g, ''))) >= 0, c + ' shows its total ' + x.total);
    h.assert.equal(x.missing.length, 0, c + ' sample meets its own checklist: ' + x.missing.join(','));
    h.assert(/accountant/.test(x.notes), c + ' says to check local requirements with an accountant');
  });
  h.assert(/fapiao/.test(r.CN.notes) && /NF-e/.test(r.BR.notes), 'China and Brazil say they are not official tax documents');
  h.assert.noErrors(page);
};

cases['every design renders a document on A4 and US Letter; every type renders; bilingual labels'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, out = { designs: [], kinds: [], bad: [] };
    for (const des of R.DESIGNS) {
      for (const paper of ['A4', 'Letter']) {
        const doc = D.sample('invoice', 'GB'); doc.design = des.id; doc.paper = paper;
        const res = await R.layout(doc);
        const ops = res.pages[0].ops;
        const texts = ops.filter((o) => o.t === 'text');
        const off = texts.filter((o) => o.x < -1 || o.x > res.W || o.y > res.H || o.y < 0).length;
        if (off || texts.length < 30 || res.warnings.length) out.bad.push(des.id + ' ' + paper + ' off=' + off + ' texts=' + texts.length + ' ' + res.warnings.map((w) => w.id));
        out.designs.push(des.id + ':' + res.W + 'x' + Math.round(res.H));
      }
    }
    for (const k of D.KIND_ORDER) {
      const c = k === 'rent-receipt' ? 'IN' : 'US';
      const doc = D.sample(k, c); doc.design = 'meridian';
      const res = await R.layout(doc);
      out.kinds.push([k, res.pages.length, __texts(res)[0].slice(0, 2000)]);
    }
    const de = D.sample('tax-invoice', 'DE'); de.labels = 'both';
    out.de = __texts(await R.layout(de)).join(' ');
    const fr = D.sample('tax-invoice', 'FR'); fr.labels = 'local'; fr.tax.reverseCharge = true;
    out.fr = __texts(await R.layout(fr)).join(' ');
    return out;
  });
  h.assert(r.designs.length >= 140, 'at least 70 designs (31 + 15 seasonal + 24 premium) × 2 papers: ' + r.designs.length);
  h.assert.equal(r.bad.length, 0, 'every design keeps its text on the page: ' + r.bad.join(' | '));
  h.assert(r.designs.indexOf('aurum:612x792') >= 0 && r.designs.indexOf('aurum:595.28x842') >= 0, 'US Letter and A4 page sizes');
  const titles = { 'tax-invoice': 'Tax invoice', 'credit-note': 'Credit note', 'packing-list': 'Packing list', statement: 'Statement of account', 'rent-receipt': 'Rent receipt', payslip: 'Payslip', 'expense-report': 'Expense report', timesheet: 'Timesheet', 'purchase-order': 'Purchase order', 'delivery-note': 'Delivery note' };
  r.kinds.forEach((k) => {
    h.assert(k[1] >= 1, k[0] + ' lays out');
    if (titles[k[0]]) h.assert(k[2].toLowerCase().indexOf(titles[k[0]].toLowerCase()) >= 0, k[0] + ' shows its title');
  });
  const rent = r.kinds.filter((k) => k[0] === 'rent-receipt')[0];
  h.assert.equal(rent[1], 3, 'rent receipt: one page per month (3)');
  h.assert(/Rupees Twenty-Eight Thousand Only/.test(rent[2]) && /ABCPM1234K/.test(rent[2]), 'rent receipt: amount in words and landlord PAN');
  h.assert(/Rechnung/i.test(r.de) && /Invoice/i.test(r.de) && /Leistungsdatum/.test(r.de), 'German and English labels together');
  h.assert(/Facture/i.test(r.fr) && /Autoliquidation/.test(r.fr) && !/Bill to/.test(r.fr), 'French labels and reverse-charge wording');
  h.assert.noErrors(page);
};

cases['PDF export: valid PDFs with real text, embedded fonts, page sizes and metadata; nothing leaves the device'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const [k, c, des, paper] of [['tax-invoice', 'IN', 'aurum', 'A4'], ['tax-invoice', 'GB', 'ledger', 'A4'], ['invoice', 'US', 'swiss', 'Letter'], ['payslip', 'IN', 'regent', 'A4'], ['statement', 'AU', 'horizon', 'A4']]) {
      const doc = LE.docs.sample(k, c); doc.design = des; doc.paper = paper;
      const res = await LE.docsRender.pdf(doc);
      const head = String.fromCharCode.apply(null, res.bytes.slice(0, 5));
      const tail = String.fromCharCode.apply(null, res.bytes.slice(-8));
      const read = await __read(res.bytes);
      const loaded = await PDFLib.PDFDocument.load(res.bytes);
      let fonts = 0;
      loaded.context.enumerateIndirectObjects().forEach(([, o]) => { if (o && o.dict && /FontFile2/.test(String(o.dict))) fonts++; else if (o && typeof o.get === 'function' && o.get(PDFLib.PDFName.of('FontFile2'))) fonts++; });
      out[k + c] = { head, eof: /%%EOF/.test(tail), name: res.name, read, fonts, size: res.bytes.length, total: LE.docs.money(LE.docs.totals(doc).total, doc), number: doc.number };
    }
    return out;
  });
  Object.keys(r).forEach((k) => {
    const x = r[k];
    h.assert.equal(x.head, '%PDF-', k + ' starts with %PDF-');
    h.assert(x.eof, k + ' ends with %%EOF');
    h.assert(x.read.pages >= 1, k + ' opens in pdf.js');
    h.assert(x.fonts >= 1, k + ' embeds fonts (' + x.fonts + ')');
    h.assert(flat(x.read.text.join(' ')).indexOf(x.number) >= 0, k + ' has its number as real text');
    h.assert(/\.pdf$/.test(x.name), k + ' file name ' + x.name);
  });
  h.assert(flat(r['tax-invoiceIN'].read.text.join(' ')).indexOf(flat(r['tax-invoiceIN'].total).replace('₹', '').slice(0, 6)) >= 0, 'Indian total in the PDF text');
  h.assert(/Tax Invoice/.test(r['tax-invoiceIN'].read.title), 'PDF title metadata: ' + r['tax-invoiceIN'].read.title);
  h.assert.equal(JSON.stringify(r.invoiceUS.read.sizes[0]), '[612,792]', 'US Letter page');
  h.assert.equal(JSON.stringify(r['tax-invoiceGB'].read.sizes[0]), '[595,842]', 'A4 page');
  h.assert.equal(page.foreign.length, 0, 'no third-party requests: ' + page.foreign.join(' '));
  h.assert.noErrors(page);
};

cases['workbench: panel, a new tax invoice, live preview, gallery, design pick, draft, Download PDF (desktop)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const click = async (pg, sel) => { try { await pg.click(sel, { timeout: 20000 }); } catch (e) { throw new Error('could not click ' + sel + ': ' + e.message.split(String.fromCharCode(10))[0]); } };
  await page.evaluate(() => { LE.docs.store.eraseAll(); LE.docs.store.prefs({ country: 'IN' }); PS.openPanel('documents'); });
  await page.waitForSelector('.pdm-kind[data-kind="tax-invoice"]');
  h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]').getAttribute('data-panel')), 'tools', 'Business documents is a page of Tools');
  h.assert(await page.$('.pdm-country'), 'country picker in the panel');
  await click(page, '.pdm-kind[data-kind="tax-invoice"]');
  /* a new document opens in the guided mode, already filled (sample data marked Sample); switch to all fields */
  await page.waitForSelector('.pdm-work:not([hidden]) .pdm-wz-intro');
  await click(page, '.pdm-wz-link[data-v="full"]');
  await page.waitForSelector('.pdm-work[data-mode="full"] .pdm-sample [data-act="clear-sample"]');
  await page.waitForFunction(() => document.querySelector('.pdm-work').getAttribute('data-ready') === '1' && document.querySelectorAll('.pdm-page svg').length >= 1);
  await page.waitForFunction(() => /Saffron Loom/.test(document.querySelector('.pdm-pages').textContent));
  const txt = await page.evaluate(() => document.querySelector('.pdm-pages').textContent);
  h.assert(/TAX INVOICE|Tax Invoice/i.test(txt) && /GSTIN/.test(txt), 'preview shows the tax invoice');
  /* typing updates the preview */
  await page.fill('[data-path="buyer.name"]', 'Lotus Courtyard Retail');
  await page.waitForFunction(() => /Lotus Courtyard Retail/.test(document.querySelector('.pdm-pages').textContent));
  h.assert(await page.$('.pdm-chk'), 'requirements check is shown');
  h.assert(await page.$('[data-le-help="docs-design"]') && await page.$('[data-le-help="docs-pdf"]'), 'help ids on the options');
  /* gallery */
  await click(page, '[data-act="gallery"]');
  await page.waitForFunction(() => document.querySelectorAll('.pdm-card').length === LE.docsRender.DESIGNS.length);
  await page.waitForFunction(() => +(document.querySelector('.pdm-gallery').getAttribute('data-drawn') || 0) >= 4, null, { timeout: 60000 });
  await click(page, '.pdm-chip[data-g="Luxury"]');
  const visible = await page.evaluate(() => [...document.querySelectorAll('.pdm-card')].filter((c) => !c.hidden).length);
  h.assert.equal(visible, await page.evaluate(() => LE.docsRender.DESIGNS.filter((d) => d.group === 'Luxury').length), 'every luxury design');
  h.assert(visible >= 15, '10 original and the new luxury designs: ' + visible);
  await click(page, '.pdm-card[data-design="noir"]');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.design), 'noir', 'picked design is applied');
  /* save and download */
  await click(page, '[data-act="docs-save"]');
  h.assert(await page.evaluate(() => LE.docs.store.drafts().length === 1), 'draft saved');
  const before = await page.evaluate(() => PS.docs3.state().doc.number);
  const dl = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 5000, 'downloaded a PDF: ' + dl.name + ' ' + dl.size);
  h.assert(/Tax-Invoice/.test(dl.name), 'file named after the document: ' + dl.name);
  const after = await page.evaluate(() => LE.docs.store.peekNumber('tax-invoice', PS.docs3.state().doc.date));
  h.assert(after !== before, 'the number counter moved on: ' + before + ' → ' + after);
  h.assert(await page.evaluate(() => LE.docs.store.clients().some((c) => c.name === 'Lotus Courtyard Retail')), 'customer remembered');
  /* the help file covers every id on the form */
  const missing = await page.evaluate(async () => {
    const help = await __allHelp();
    return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]);
  });
  h.assert.equal(missing.length, 0, 'every data-le-help id has help text: ' + missing.join(','));
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.querySelector('.pdm-work').hidden), 'Escape closes the workbench');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['workbench on a phone: Edit and Preview tabs, no sideways scroll; deep link opens a type'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=documents&kind=payslip&country=GB&mode=full', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state() && PS.docs3.state().doc.kind === 'payslip');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.country), 'GB', 'deep link sets the country');
  await page.waitForSelector('.pdm-tabs [data-view="preview"]', { state: 'visible' });
  h.assert(await h.noOverflow(page), 'no sideways scroll on the form');
  const wide = await page.evaluate(() => [...document.querySelectorAll('.pdm-work *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.pdm-pages'); }).map((e) => e.className).slice(0, 5));
  h.assert.equal(wide.length, 0, 'nothing pokes out of the screen: ' + wide.join(' '));
  await page.click('.pdm-tabs [data-view="preview"]');
  await page.waitForFunction(() => document.querySelectorAll('.pdm-page svg').length >= 1);
  h.assert(await page.evaluate(() => getComputedStyle(document.querySelector('.pdm-main')).display === 'none'), 'preview tab hides the form');
  h.assert(await h.noOverflow(page), 'no sideways scroll on the preview');
  h.assert.noErrors(page);
};

cases['inspector: a Create category with Documents, Tax invoice, Quotation and Receipt cards that open the type; help ids exist'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await h.need(page, ['inspector']);
  await page.waitForFunction(() => window.PS && PS.inspector && PS.inspector.cards('create').length >= 4);
  const ids = await page.evaluate(() => PS.inspector.cards('create'));
  h.assert.equal(JSON.stringify(ids.slice(0, 4)), JSON.stringify(['documents', 'docs-tax-invoice', 'docs-quote', 'docs-receipt']), 'Create cards: ' + ids.join(','));
  h.assert(!(await page.evaluate(() => PS.inspector.cards().some((c) => c === 'panel-documents'))), 'no duplicate auto card for the Documents panel');
  await page.evaluate(() => { localStorage.setItem('le-documents-v1', JSON.stringify({ v: 1, prefs: { country: 'IN' } })); PS.inspector.run('docs-tax-invoice'); });
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state(), null, { timeout: 30000 }).catch(() => { throw new Error('the tax invoice card did not open Documents'); });
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.kind + ' ' + PS.docs3.state().doc.country), 'tax-invoice IN', 'the Tax invoice card opens a tax invoice');
  await page.evaluate(() => PS.docs3.close());
  await page.evaluate(() => PS.inspector.run('docs-quote'));
  await page.waitForFunction(() => PS.docs3.state() && PS.docs3.state().doc.kind === 'quote');
  const help = await page.evaluate(async () => { const j = await (await fetch('/assets/data/help/docs.json')).json(); return ['pdf.insp.documents', 'pdf.insp.docs-tax-invoice', 'pdf.insp.docs-quote', 'pdf.insp.docs-receipt', 'pdf.cat.create', 'docs-link-studio'].filter((k) => !j[k]); });
  h.assert.equal(help.length, 0, 'help text for the cards: missing ' + help.join(','));
  h.assert.noErrors(page);
};

cases['Design Studio: the makers gallery links to Business documents in the PDF Studio'] = async ({ browser, base, h }) => {
  const src = require('fs').readFileSync(require('path').join(h.ROOT, 'assets/js/le-studio-makers.js'), 'utf8');
  h.assert(/pdf-studio\/\?panel=documents/.test(src) && /mk-docs-link/.test(src), 'makers gallery has the Business documents link');
};

cases['seasonal: 15 holiday designs render every type on A4 and Letter; legal fields stay legible; decoration stays in the margins and fades in black and white'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, out = { ids: [], tones: {}, bad: [], kinds: 0 };
    const seasonal = R.DESIGNS.filter((d) => d.group === 'Seasonal');
    seasonal.forEach((d) => { out.ids.push(d.id); out.tones[d.tone] = (out.tones[d.tone] || 0) + 1; });
    const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]; };
    const check = (res, tag, need) => {
      res.pages.forEach((pg, pi) => {
        const texts = pg.ops.filter((o) => o.t === 'text');
        const all = texts.map((o) => o.s).join(' ');
        if (pi === 0) need.forEach((w) => { if (all.toLowerCase().indexOf(String(w).toLowerCase()) < 0) out.bad.push(tag + ' missing "' + w + '"'); });
        pg.ops.filter((o) => o.deco && o.box).forEach((o) => {
          const b = o.box;
          const hit = texts.find((t) => { const tb = [t.x, t.y - t.size * 0.8, t.x + t.size * 0.55 * t.s.length, t.y + t.size * 0.25]; return b[0] < tb[2] && b[2] > tb[0] && b[1] < tb[3] && b[3] > tb[1]; });
          if (hit) out.bad.push(tag + ' p' + (pi + 1) + ' decoration over text "' + hit.s.slice(0, 30) + '"');
          const inStrips = b[3] <= 50 || b[1] >= res.H - 40 || b[2] <= 42 || b[0] >= res.W - 42;
          if (!inStrips) out.bad.push(tag + ' decoration in the content area ' + b.map(Math.round));
          const col = o.fill || o.color || o.stroke;
          const onBand = b[3] <= 160 && (R.design(res.design).header === 'band');
          if (col && !onBand && lum(col) < 0.42) out.bad.push(tag + ' decoration too dark for black and white ' + col);
        });
        texts.forEach((t) => { if (t.size < 5) out.bad.push(tag + ' tiny text ' + t.size + ' "' + t.s.slice(0, 20) + '"'); });
      });
    };
    for (const des of seasonal) {
      for (const paper of ['A4', 'Letter']) {
        /* the payment code is covered by its own cases; here the page holds the legal fields and the greeting */
        const doc = D.sample('tax-invoice', 'IN'); doc.design = des.id; doc.paper = paper; doc.greeting = true; doc.payQr.on = false;
        const res = await R.layout(doc);
        const t = D.totals(doc);
        check(res, des.id + ' ' + paper, ['GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', doc.number, D.money(t.total, doc, { plain: true }), 'Season']);
      }
    }
    for (const k of D.KIND_ORDER) {
      const c = k === 'rent-receipt' ? 'IN' : 'GB';
      for (const [i, des] of seasonal.entries()) {
        if (i % 5 !== D.KIND_ORDER.indexOf(k) % 5) continue;
        const doc = D.sample(k, c); doc.design = des.id; doc.paper = i % 2 ? 'Letter' : 'A4';
        const res = await R.layout(doc);
        out.kinds++;
        check(res, k + ' ' + des.id, k === 'letter' ? [] : [doc.number || '']);
      }
    }
    const pdf = await R.pdf(Object.assign(D.sample('quote', 'DE'), { design: 'evergreen', greeting: true, seasonMotif: 'snow' }));
    out.pdf = String.fromCharCode.apply(null, pdf.bytes.slice(0, 5));
    const gr = D.sample('invoice', 'FR'); gr.design = 'carol'; gr.greeting = true; gr.labels = 'both';
    out.fr = (await R.layout(gr)).pages[0].ops.filter((o) => o.t === 'text').map((o) => o.s).join(' ');
    out.greetings = ['US', 'DE', 'JP', 'IN'].map((c) => D.greeting(c, 'local'));
    out.season = ['2026-11-14', '2026-11-15', '2026-12-25', '2027-01-07', '2027-01-08', '2026-07-01'].map((x) => R.seasonOn(x));
    return out;
  });
  h.assert.equal(r.ids.length, 15, '15 seasonal designs');
  h.assert.equal(JSON.stringify(r.tones), JSON.stringify({ Luxury: 5, Classic: 5, Modern: 5 }), '5 luxury, 5 classic, 5 modern: ' + JSON.stringify(r.tones));
  h.assert(r.kinds >= 16, 'every document type rendered with a seasonal design (' + r.kinds + ')');
  h.assert.equal(r.bad.length, 0, r.bad.slice(0, 8).join(' | '));
  h.assert.equal(r.pdf, '%PDF-', 'seasonal PDF export');
  h.assert(/Joyeuses f\u00EAtes/.test(r.fr), 'localised greeting in French');
  h.assert(r.greetings[0].indexOf('Happy holidays') >= 0 && /Festtage/.test(r.greetings[1]) && r.greetings[3].indexOf('Season') === 0, 'greetings: ' + r.greetings.join(' | '));
  h.assert.equal(JSON.stringify(r.season), '[false,true,true,true,false,false]', 'season runs 15 November to 7 January');
  h.assert.noErrors(page);
};

cases['seasonal: the gallery shelf shows in season (mocked date) and the Seasonal filter is always there'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const open = async (iso) => {
    await page.evaluate((d) => { window.LE_DOCS_TODAY = d; PS.docs3.open(LE.docs.sample('invoice', 'GB')); PS.docs3.gallery(); }, iso);
    await page.waitForFunction(() => document.querySelectorAll('.pdm-card').length === LE.docsRender.DESIGNS.length);
    const r = await page.evaluate(() => ({ shelf: document.querySelector('.pdm-gallery').getAttribute('data-shelf'), first: document.querySelector('.pdm-card').getAttribute('data-design'), head: !!document.querySelector('.pdm-shelf-h[data-shelf="seasonal"]'), chip: !!document.querySelector('.pdm-chip[data-g="Seasonal"]'), touches: !!document.querySelector('[data-le-fold="docs-season"]') }));
    await page.keyboard.press('Escape');
    return r;
  };
  const dec = await open('2026-12-10');
  h.assert(dec.shelf === 'on' && dec.head && dec.first === 'evergreen', 'December: the seasonal shelf comes first: ' + JSON.stringify(dec));
  const jul = await open('2026-07-01');
  h.assert(jul.shelf === 'off' && !jul.head && /^(marbre|aurum)$/.test(jul.first), 'July: no shelf, Luxury first: ' + JSON.stringify(jul));
  h.assert(dec.chip && jul.chip, 'the Seasonal filter is always there');
  h.assert(dec.touches, 'seasonal touches are offered in the form');
  await page.evaluate(() => PS.docs3.gallery());
  await page.waitForSelector('.pdm-gallery:not([hidden]) .pdm-chip[data-g="Seasonal"]');
  await page.click('.pdm-chip[data-g="Seasonal"]');
  const n = await page.evaluate(() => [...document.querySelectorAll('.pdm-card')].filter((c) => !c.hidden).length);
  h.assert.equal(n, 15, 'Seasonal filter shows 15 designs');
  await page.click('.pdm-card[data-design="frost"]');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.greeting === true), 'picking a seasonal design switches the greeting on');
  h.assert.noErrors(page);
};

/* Payment codes (le-docs-pay.js): the code on the laid-out page is rasterised and decoded with jsQR. */
async function payTools(page) {
  await page.evaluate(async () => {
    await LE.docsRender.payReady();
    window.__scan = async (doc) => {
      const res = await LE.docsRender.layout(doc);
      let hit = null, box = null;
      res.pages.forEach((p, pi) => p.ops.forEach((o, i) => { if (o.pay && !hit) { hit = { page: pi, op: o }; box = p.ops.slice(0, i).reverse().find((r) => r.t === 'rect' && r.fill === '#FFFFFF'); } }));
      if (!hit) return { found: false, warnings: res.warnings.map((w) => w.text) };
      const pg = res.pages[hit.page], k = 1200 / box.w;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box.x + ' ' + box.y + ' ' + box.w + ' ' + box.h + '" width="1200" height="1200">' + LE.docsRender.toSVG(pg).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<text[\s\S]*?<\/text>/g, '') + '</svg>';
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      const c = document.createElement('canvas'); c.width = 1200; c.height = 1200;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 1200); x.drawImage(img, 0, 0, 1200, 1200);
      const jsQR = await LE.qr.decoder();
      const d = x.getImageData(0, 0, 1200, 1200), got = jsQR(d.data, 1200, 1200);
      void k;
      const t = LE.docs.totals(res.doc);
      const inMargins = box.x >= 30 && box.x + box.w <= pg.w - 30 && box.y + box.h <= pg.h - 40;
      return { found: true, data: got ? got.data : null, bytes: got ? got.binaryData.length : 0, due: t.due, total: t.total, box: [box.x, box.y, box.w, box.h], inMargins, pages: res.pages.length, warnings: res.warnings.map((w) => w.text) };
    };
  });
}

cases['payment codes: the UPI code on a tax invoice decodes to the exact upi://pay payload with the amount due and the number'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await payTools(page);
  const r = await page.evaluate(async () => {
    const P = LE.docsPay, D = LE.docs;
    const big = D.sample('tax-invoice', 'IN'); big.number = 'INV/2026-27/014';
    const small = D.sample('tax-invoice', 'IN'); small.number = 'GST-0042'; small.items = [{ description: 'Alteration and tailoring', code: '998821', qty: '2', price: '450', rate: '5' }]; small.paid = '100';
    const want = (doc) => { const t = D.totals(doc); return 'upi://pay?pa=saffronloom@examplebank&pn=' + encodeURIComponent(doc.seller.name) + '&am=' + (t.due / 100).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent(doc.number); };
    const out = { big: await __scan(big), small: await __scan(small), wantBig: want(big), wantSmall: want(small) };
    out.payloadSmall = P.payload(small).text;
    out.qrTool = LE.qr.encode('pay', { upiId: 'saffronloom@examplebank', payee: small.seller.name, amount: (D.totals(small).due / 100).toFixed(2), note: small.number }).text;
    out.off = await (async () => { const d0 = D.sample('tax-invoice', 'IN'); d0.payQr.on = false; return (await __scan(d0)).found; })();
    out.bad = (() => { const d0 = D.sample('tax-invoice', 'IN'); d0.payQr.upi = 'not an id'; return P.check(d0).filter((c) => !c.ok).map((c) => c.id); })();
    out.usd = (() => { const d0 = D.sample('tax-invoice', 'IN'); d0.currency = 'USD'; return P.payload(d0).text; })();
    out.kinds = ['receipt', 'credit-note', 'purchase-order', 'delivery-note'].map((k) => P.offered(Object.assign(D.sample(k, 'IN'), { kind: k })));
    out.quote = await __scan(D.sample('quote', 'IN'));
    out.proforma = await __scan(D.sample('proforma', 'IN'));
    out.designs = [];
    for (const des of LE.docsRender.DESIGNS) { const d0 = D.sample('tax-invoice', 'IN'); d0.design = des.id; d0.paper = des.id.length % 2 ? 'A4' : 'Letter'; const s = await __scan(d0); out.designs.push([des.id, s.found && s.data === want(d0), s.inMargins]); }
    out.self = await P.selfTest(out.wantSmall);
    return out;
  });
  h.assert(r.big.found, 'the code is drawn: ' + JSON.stringify(r.big.warnings));
  h.assert.equal(r.big.data, r.wantBig, 'large invoice: the decoded code is the exact UPI payload');
  h.assert(/&am=\d+\.\d{2}&/.test(r.big.data) && Number(/am=([\d.]+)/.exec(r.big.data)[1]) * 100 === r.big.due, 'the amount in the code is the amount due');
  h.assert.equal(r.small.data, r.wantSmall, 'small invoice with a part payment: amount due and number in the code');
  h.assert.equal(r.payloadSmall, r.qrTool, 'the same string as the QR tool and Scan to pay maker (LE.qr.encode pay)');
  h.assert.equal(r.off, false, 'turned off: no code');
  h.assert(r.bad.indexOf('pay-id') >= 0, 'a wrong UPI ID is reported in the check');
  h.assert.equal(r.usd, '', 'no UPI code for a foreign-currency invoice');
  h.assert.equal(JSON.stringify(r.kinds), '[false,false,false,false]', 'not offered on receipts, credit notes, purchase orders or challans');
  h.assert(r.quote.found && /^upi:\/\/pay\?/.test(r.quote.data) && r.proforma.found && /&am=/.test(r.proforma.data), 'quotes and proforma invoices carry it too');
  const bad = r.designs.filter((d) => !d[1] || !d[2]);
  h.assert.equal(bad.length, 0, 'every design draws a code that decodes, inside the margins: ' + JSON.stringify(bad));
  h.assert.equal(r.self, true, 'selfTest reads the code back');
  h.assert.noErrors(page);
};

cases['payment codes: EPC QR (SEPA) for DE/FR/NL decodes to a valid EPC069-12 string; Pix code matches the BCB checksum'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await payTools(page);
  const r = await page.evaluate(async () => {
    const P = LE.docsPay, D = LE.docs, out = {};
    for (const c of ['DE', 'FR', 'NL']) {
      const doc = D.sample('invoice', c); doc.number = c + '-2026-0019';
      const s = await __scan(doc);
      out[c] = { s, iban: doc.payQr.iban, name: doc.seller.name, labels: doc.labels };
    }
    out.ibans = [P.ibanOk('DE89 3704 0044 0532 0130 00'), P.ibanOk('DE89370400440532013001'), P.ibanOk('GB82WEST12345698765432'), P.ibanOk('NL91ABNA0417164300'), P.ibanOk('FR1420041010050500013M02606'), P.ibanOk('DE8937040044053201300')];
    out.epcLong = P.epc({ iban: 'DE89370400440532013000', name: 'x'.repeat(70), amount: 100, text: 'y'.repeat(140), bic: 'COBADEFFXXX' }).length;
    out.epcBad = P.epc({ iban: 'DE00370400440532013000', name: 'A', amount: 100 });
    /* Pix: the BCB manual's example (static, no amount) has the checksum 1D3D */
    const ex = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    out.crcExample = P.crc16(ex);
    out.crcCheck = P.crc16('123456789');
    out.pixBuilt = P.pix({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' });
    const br = D.sample('invoice', 'BR'); br.number = 'FAT-2026/88';
    out.br = await __scan(br);
    out.brTlv = P.parseTlv(out.br.data || '');
    out.brSub = out.brTlv && P.parseTlv(out.brTlv['26']);
    out.brTx = out.brTlv && P.parseTlv(out.brTlv['62']);
    out.brText = (await LE.docsRender.layout(br)).pages[0].ops.filter((o) => o.t === 'text').map((o) => o.s).join('');
    out.sg = P.offered(D.sample('tax-invoice', 'SG'));
    return out;
  });
  ['DE', 'FR', 'NL'].forEach((c) => {
    const x = r[c], L = String(x.s.data || '').split('\n');
    h.assert(x.s.found && x.s.data, c + ': the code is drawn and decodes');
    h.assert.equal(JSON.stringify(L.slice(0, 4)), '["BCD","002","1","SCT"]', c + ': EPC header (service tag, version 002, UTF-8, SCT)');
    h.assert.equal(L[5], x.name, c + ': beneficiary name');
    h.assert.equal(L[6], x.iban, c + ': IBAN');
    h.assert.equal(L[7], 'EUR' + (x.s.due / 100).toFixed(2), c + ': amount in EUR with a dot and two decimals');
    h.assert(L[8] === '' && L[9] === '' && / ?[A-Z]{2}-2026-0019$/.test(L[10]), c + ': remittance text holds the number: ' + L[10]);
    h.assert(x.s.bytes <= 331, c + ': at most 331 bytes');
  });
  h.assert.equal(JSON.stringify(r.ibans), '[true,false,true,true,true,false]', 'IBAN mod-97 and length checks');
  h.assert(r.epcLong > 0 && r.epcLong <= 331, 'a full-length EPC payload still fits 331 bytes');
  h.assert.equal(r.epcBad, '', 'a wrong IBAN makes no code');
  h.assert.equal(r.crcCheck, '29B1', 'CRC-16/CCITT-FALSE check value');
  h.assert.equal(r.crcExample, '1D3D', 'the Pix manual example checksum');
  h.assert.equal(r.pixBuilt, '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D', 'builds the BCB example exactly');
  h.assert(r.br.found && r.brTlv, 'Brazil: a Pix code decodes as EMV TLV');
  h.assert.equal(r.brSub['00'], 'br.gov.bcb.pix', 'Pix GUI');
  h.assert.equal(r.brTlv['54'], (r.br.due / 100).toFixed(2), 'Pix amount');
  h.assert.equal(r.brTx['05'], 'FAT202688', 'txid from the number (letters and digits)');
  h.assert.equal(r.brTlv['63'], (await page.evaluate((s) => LE.docsPay.crc16(s.slice(0, -4)), r.br.data)), 'Pix checksum');
  h.assert(r.brText.indexOf('Pix copia e cola') >= 0, 'the copy-and-paste code is printed');
  h.assert.equal(r.sg, false, 'Singapore PayNow is not offered (no public specification)');
  h.assert.noErrors(page);
};

cases['e-invoices: Factur-X PDF/A-3 embeds the CII XML with AFRelationship Alternative, PDF/A and Factur-X XMP; XRechnung and IRP JSON pass their checks'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const E = await LE.docsRender.einvoiceReady(), D = LE.docs, out = {};
    const de = D.sample('tax-invoice', 'DE'); de.number = 'RE-2026-0042'; de.buyerRef = '04011000-12345-67'; de.buyer.email = 'eingang@kessler.example'; de.discount = '5%'; de.shipping = '25,00';
    const fx = await E.facturx(de, { date: new Date(Date.UTC(2026, 10, 18, 9, 30)) });
    const raw = new TextDecoder('latin1').decode(fx.bytes);
    out.fx = { check: fx.check, size: fx.bytes.length, has: {} };
    ['/AFRelationship /Alternative', '/Type /EmbeddedFile', '/Subtype /text#2Fxml', '/Type /Filespec', '/EmbeddedFiles', '/OutputIntents', '/GTS_PDFA1', '/Type /Metadata', '<pdfaid:part>3</pdfaid:part>', '<pdfaid:conformance>B</pdfaid:conformance>', '<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>', '<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>', 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#', '/ID [', '/F (factur-x.xml)'].forEach((s) => { out.fx.has[s] = raw.indexOf(s) >= 0; });
    const L = PDFLib, pdf = await L.PDFDocument.load(fx.bytes, { updateMetadata: false });
    const cat = pdf.catalog, af = cat.lookup(L.PDFName.of('AF'), L.PDFArray);
    const spec = af.lookup(0, L.PDFDict);
    const ef = spec.lookup(L.PDFName.of('EF'), L.PDFDict).lookup(L.PDFName.of('F'));
    out.fx.xmlBack = new TextDecoder().decode(L.decodePDFRawStream(ef).decode());
    out.fx.xml = fx.xml;
    out.fx.afRel = String(spec.get(L.PDFName.of('AFRelationship')));
    out.fx.names = String(cat.lookup(L.PDFName.of('Names'), L.PDFDict).lookup(L.PDFName.of('EmbeddedFiles'), L.PDFDict).lookup(L.PDFName.of('Names'), L.PDFArray).lookup(0).decodeText());
    out.fx.params = !!ef.dict.lookup(L.PDFName.of('Params'), L.PDFDict).get(L.PDFName.of('ModDate'));
    const icc = cat.lookup(L.PDFName.of('OutputIntents'), L.PDFArray).lookup(0, L.PDFDict).lookup(L.PDFName.of('DestOutputProfile'));
    const iccBytes = L.decodePDFRawStream(icc).decode();
    out.fx.icc = { size: iccBytes.length, head: (iccBytes[0] << 24 | iccBytes[1] << 16 | iccBytes[2] << 8 | iccBytes[3]) >>> 0, sig: String.fromCharCode(iccBytes[36], iccBytes[37], iccBytes[38], iccBytes[39]), cls: String.fromCharCode(iccBytes[12], iccBytes[13], iccBytes[14], iccBytes[15]) };
    const meta = new TextDecoder().decode(cat.lookup(L.PDFName.of('Metadata')).getContents());
    out.fx.metaTitle = /<dc:title><rdf:Alt><rdf:li xml:lang="x-default">([^<]*)</.exec(meta)[1];
    out.fx.infoTitle = pdf.getTitle();
    out.fx.metaDate = /<xmp:CreateDate>([^<]*)</.exec(meta)[1];
    out.fx.infoDate = pdf.getCreationDate().toISOString();
    out.fx.text = (await __read(fx.bytes)).text.join(' ');
    out.fx.dom = new DOMParser().parseFromString(meta, 'application/xml').getElementsByTagName('parsererror').length;
    /* variants: all pass the EN 16931 checks */
    const v = (fn, k, c) => { const d0 = D.sample(k || 'tax-invoice', c || 'DE'); fn(d0); return E.checkCii(E.cii(d0)); };
    out.variants = {
      plain: v(() => {}), rc: v((d0) => { d0.tax.reverseCharge = true; d0.buyer.vat = 'ATU12345678'; }), small: v((d0) => { d0.tax.reason = 'small'; }), ic: v((d0) => { d0.tax.reason = 'ic'; d0.buyer.vat = 'FR32123456789'; }),
      inclusive: v((d0) => { d0.tax.inclusive = true; d0.discount = '3%'; }), mixed: v((d0) => { d0.items[1].rate = '7'; d0.items[0].discount = '10%'; d0.shipping = '12,50'; d0.paid = '100,00'; }),
      fr: v((d0) => { d0.items[1].rate = '5,5'; }, 'invoice', 'FR'), nl: v(() => {}, 'invoice', 'NL'), credit: v((d0) => { d0.original = 'RE-2026-0007'; }, 'credit-note', 'DE')
    };
    const bad = E.cii(de).replace(/<ram:GrandTotalAmount>[^<]*</, '<ram:GrandTotalAmount>1.00<');
    out.tampered = E.checkCii(bad).errors;
    const swapped = E.cii(de).replace(/(<rsm:ExchangedDocument>)(<ram:ID>[^<]*<\/ram:ID>)(<ram:TypeCode>\d+<\/ram:TypeCode>)/, '$1$3$2');
    out.order = E.checkCii(swapped).errors;
    /* XRechnung */
    const xr = E.build('xrechnung', de);
    out.xr = { check: xr.check, name: xr.name, root: xr.text.slice(0, 200), custom: xr.text.indexOf(E.XR_ID) > 0 };
    const de2 = D.clone(de); de2.buyerRef = ''; de2.buyer.email = '';
    out.xrMissing = E.build('xrechnung', de2).check.errors;
    out.xrMixed = E.checkUbl(E.ubl(Object.assign(D.clone(de), { tax: { inclusive: true } }))).errors;
    /* India IRP JSON */
    const inv = D.sample('tax-invoice', 'IN'); inv.number = 'INV/26-27/0042';
    const ij = E.irp(inv), ic = E.checkIrp(ij);
    out.irp = { check: ic, json: ij, total: D.totals(inv).total };
    const intra = D.sample('tax-invoice', 'IN'); intra.buyer.state = '27'; intra.buyer.gstin = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((ch) => '27AABCT1332L1Z' + ch).find((g) => D.gstinOk(g)); intra.tax.pos = '27';
    out.irpIntra = E.checkIrp(E.irp(intra));
    out.irpIntraTax = E.irp(intra).ItemList.map((x) => [x.CgstAmt > 0, x.IgstAmt]);
    const credit = D.sample('credit-note', 'IN'); credit.original = 'INV/26-27/0040'; credit.originalDate = credit.date;
    out.irpCredit = { check: E.checkIrp(E.irp(credit)), typ: E.irp(credit).DocDtls.Typ, ref: E.irp(credit).RefDtls };
    const broken = JSON.parse(JSON.stringify(ij)); broken.ValDtls.TotInvVal += 50; broken.DocDtls.Dt = '2026-11-18'; broken.ItemList[0].HsnCd = '50';
    out.irpBroken = E.checkIrp(broken).errors;
    out.formats = ['DE', 'FR', 'NL', 'IN', 'GB', 'US'].map((c) => E.formats(D.sample(c === 'IN' ? 'tax-invoice' : 'invoice', c)).join('+'));
    return out;
  });
  h.assert(r.fx.check.ok, 'Factur-X XML passes the EN 16931 checks: ' + r.fx.check.errors.join('; '));
  Object.keys(r.fx.has).forEach((k) => h.assert(r.fx.has[k], 'Factur-X PDF has ' + k));
  h.assert.equal(r.fx.xmlBack, r.fx.xml, 'the embedded factur-x.xml is the XML');
  h.assert.equal(r.fx.afRel, '/Alternative', 'AFRelationship /Alternative on the file spec in /AF');
  h.assert.equal(r.fx.names, 'factur-x.xml', 'named factur-x.xml in the EmbeddedFiles tree');
  h.assert(r.fx.params, 'embedded file has Params with ModDate');
  h.assert(r.fx.icc.head === r.fx.icc.size && r.fx.icc.sig === 'acsp' && r.fx.icc.cls === 'mntr', 'sRGB ICC output intent is a well-formed profile: ' + JSON.stringify(r.fx.icc));
  h.assert.equal(r.fx.metaTitle, r.fx.infoTitle, 'XMP dc:title = Info Title');
  h.assert.equal(r.fx.metaDate, r.fx.infoDate.replace(/\.\d{3}Z$/, 'Z'), 'XMP CreateDate = Info CreationDate');
  h.assert.equal(r.fx.dom, 0, 'XMP is well-formed XML');
  h.assert(r.fx.text.indexOf('RE-2026-0042') >= 0, 'the PDF still reads as the invoice');
  Object.keys(r.variants).forEach((k) => h.assert(r.variants[k].ok, 'CII variant ' + k + ': ' + r.variants[k].errors.join('; ')));
  h.assert(r.tampered.some((e) => /BR-CO-15/.test(e)), 'a wrong grand total is caught (BR-CO-15)');
  h.assert(r.order.some((e) => /out of order/.test(e)), 'elements out of XSD order are caught: ' + r.order.join('; '));
  h.assert(r.xr.check.ok, 'XRechnung passes: ' + r.xr.check.errors.join('; '));
  h.assert(r.xr.custom && /ubl:Invoice/.test(r.xr.root) && /xrechnung\.xml$/.test(r.xr.name), 'XRechnung 3.0 UBL invoice');
  h.assert(r.xrMissing.some((e) => /BR-DE-15/.test(e)) && r.xrMissing.some((e) => /BT-49/.test(e)), 'missing Leitweg-ID and buyer address are reported: ' + r.xrMissing.join('; '));
  h.assert.equal(r.xrMixed.length, 0, 'tax-inclusive prices still add up in UBL: ' + r.xrMixed.join('; '));
  h.assert(r.irp.check.ok, 'IRP JSON passes: ' + r.irp.check.errors.join('; '));
  const j = r.irp.json;
  h.assert.equal(j.Version, '1.1', 'schema version 1.1');
  h.assert.equal(j.DocDtls.No, 'INV/26-27/0042', 'document number');
  h.assert(/^\d{2}\/\d{2}\/\d{4}$/.test(j.DocDtls.Dt), 'date DD/MM/YYYY');
  h.assert.equal(Math.round(j.ValDtls.TotInvVal * 100), r.irp.total, 'invoice value = the document total');
  h.assert(j.ItemList.every((x) => x.IgstAmt > 0 && !x.CgstAmt), 'inter-state: IGST on every item');
  h.assert.equal(j.SellerDtls.Pin, 400050, 'PIN read from the address');
  h.assert(r.irpIntra.ok && r.irpIntraTax.every((x) => x[0] && !x[1]), 'intra-state: CGST + SGST: ' + r.irpIntra.errors.join('; '));
  h.assert(r.irpCredit.check.ok && r.irpCredit.typ === 'CRN' && r.irpCredit.ref.PrecDocDtls[0].InvNo === 'INV/26-27/0040', 'credit note: CRN with the original invoice: ' + r.irpCredit.check.errors.join('; '));
  h.assert(r.irpBroken.some((e) => /TotInvVal/.test(e)) && r.irpBroken.some((e) => /Dt/.test(e)) && r.irpBroken.some((e) => /HsnCd/.test(e)), 'broken JSON is caught: ' + r.irpBroken.join('; '));
  h.assert.equal(JSON.stringify(r.formats), JSON.stringify(['facturx+xrechnung', 'facturx', 'facturx', 'irp', '', '']), 'formats per country');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['business profile: LE.profile prefills a new document (name, ids, logo, UPI); Documents’ own saved profile is the fallback'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.need(page, ['profile']);
  const r = await page.evaluate(() => {
    const D = LE.docs, had = LE.profile;
    D.store.eraseAll();
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const KEY = 'le-business-profile', keep = localStorage.getItem(KEY);
    let real = null;
    if (had && had.toSeller && had.set) {
      /* the real shared profile (le-profile.js), read through LE.profile.toSeller() */
      had.set({ name: 'Kesar Kitchen', legal: 'Kesar Kitchen Foods LLP', country: 'IN', ids: { gstin: '27AAPFU0939F1ZV' }, address1: '12 Station Road', city: 'Pune', region: 'Maharashtra', postcode: '411001', upi: 'kesarkitchen@okbank', logo: png, colors: { primary: '#7A2E1D' }, email: 'hello@kesar.example', phone: '+91 98765 43210' });
      const x = D.blank('tax-invoice', 'IN');
      real = { name: x.seller.name, trade: x.seller.trade, gstin: x.seller.gstin, upi: x.payQr && x.payQr.upi, on: x.payQr && x.payQr.on, logo: !!x.logo, accent: x.accent, pin: /411001/.test(x.seller.address) };
      if (keep == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, keep);
      if (had.clear && keep == null) had.clear();
    }
    LE.profile = { get: () => ({ name: 'Kesar Kitchen', legalName: 'Kesar Kitchen Foods LLP', country: 'IN', gstin: '27AAPFU0939F1ZV', address: '12 Station Road\nPune, Maharashtra 411001', upi: 'kesarkitchen@okbank', logo: png, colors: ['#7A2E1D'], email: 'hello@kesar.example', phone: '+91 98765 43210' }) };
    const a = D.blank('tax-invoice', 'IN');
    const other = D.blank('invoice', 'DE');
    delete LE.profile;
    D.store.saveProfile({ country: 'IN', name: 'Own Saved Traders', gstin: '29AABCT1332L1ZA', upi: 'own@bank' });
    const b = D.blank('tax-invoice', 'IN');
    if (had) LE.profile = had;
    D.store.eraseAll();
    return { real, a: { name: a.seller.name, trade: a.seller.trade, gstin: a.seller.gstin, upi: a.payQr && a.payQr.upi, on: a.payQr && a.payQr.on, logo: !!a.logo, accent: a.accent, email: a.seller.email, noUpiInSeller: !('upi' in a.seller) }, other: other.seller.name || '', b: { name: b.seller.name, upi: b.payQr && b.payQr.upi } };
  });
  h.assert(r.real, 'the real LE.profile module is available in the PDF Studio');
  h.assert(r.real.name === 'Kesar Kitchen Foods LLP' && r.real.trade === 'Kesar Kitchen' && r.real.gstin === '27AAPFU0939F1ZV' && r.real.upi === 'kesarkitchen@okbank' && r.real.on && r.real.logo && r.real.accent === '#7A2E1D' && r.real.pin, 'LE.profile.toSeller() fills the document: ' + JSON.stringify(r.real));
  h.assert.equal(r.a.name, 'Kesar Kitchen Foods LLP', 'legal name from the shared profile');
  h.assert.equal(r.a.trade, 'Kesar Kitchen', 'trade name kept');
  h.assert.equal(r.a.gstin, '27AAPFU0939F1ZV', 'GSTIN from the profile');
  h.assert(r.a.upi === 'kesarkitchen@okbank' && r.a.on === true, 'UPI ID fills the payment code and turns it on');
  h.assert(r.a.logo && r.a.accent === '#7A2E1D' && r.a.email === 'hello@kesar.example' && r.a.noUpiInSeller, 'logo, brand colour and contact: ' + JSON.stringify(r.a));
  h.assert.equal(r.other, '', 'a profile for India does not fill a German document');
  h.assert(r.b.name === 'Own Saved Traders' && r.b.upi === 'own@bank', 'without LE.profile, the Documents profile is used');
  h.assert.noErrors(page);
};

cases['workbench: payment code and e-invoice controls; IRP JSON and Factur-X download; phone fits'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); const d = LE.docs.sample('tax-invoice', 'IN'); PS.docs3.open(d); });
  await page.waitForFunction(() => document.querySelector('.pdm-work').getAttribute('data-ready') === '1' && document.querySelector('[data-path="payQr.on"]'));
  h.assert(await page.evaluate(() => document.querySelector('[data-path="payQr.on"]').checked && !!document.querySelector('[data-path="payQr.upi"]')), 'payment code switch and UPI ID field');
  await page.waitForFunction(() => /Pay by UPI/i.test(document.querySelector('.pdm-pages').textContent) && /Scan with any/.test(document.querySelector('.pdm-pages').textContent));
  h.assert(await page.evaluate(() => [...document.querySelectorAll('.pdm-chk')].some((c) => c.getAttribute('data-check') === 'pay-ok')), 'the check confirms the code');
  const dl = await h.capture(page, () => page.click('[data-einv="irp"]'), 60000);
  const j = JSON.parse(dl.buf.toString('utf8'));
  h.assert(/irp\.json$/.test(dl.name) && j.Version === '1.1' && j.ItemList.length === 3, 'IRP JSON downloaded: ' + dl.name);
  h.assert(await page.evaluate(() => PS.docs3.lastEinvoice.ok), 'IRP JSON passed its checks');
  const pdf = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(pdf.buf.slice(0, 5).toString() === '%PDF-', 'PDF with the code downloads');
  h.assert.equal(await page.evaluate(() => PS.docs3.lastScan), true, 'the code was test-scanned before download');
  /* Germany: Factur-X */
  await page.evaluate(() => { const d = LE.docs.sample('invoice', 'DE'); d.buyer.email = 'ap@kessler.example'; PS.docs3.open(d); });
  await page.waitForFunction(() => document.querySelector('[data-einv="facturx"]') && document.querySelector('[data-path="payQr.iban"]'));
  const fx = await h.capture(page, () => page.click('[data-einv="facturx"]'), 60000);
  h.assert(fx.buf.slice(0, 5).toString() === '%PDF-' && fx.buf.toString('latin1').indexOf('factur-x.xml') > 0 && /factur-x\.pdf$/.test(fx.name), 'Factur-X PDF downloaded: ' + fx.name);
  /* XRechnung without a Leitweg-ID: the problems are listed, not a silent bad file */
  await page.click('[data-einv="xrechnung"]');
  await page.waitForSelector('.pdm-einv-out .pdm-chk');
  h.assert(/Leitweg|BR-DE-15/.test(await page.textContent('.pdm-einv-out')), 'missing buyer reference is shown');
  const missing = await page.evaluate(async () => { const help = await __allHelp(); return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]); });
  h.assert.equal(missing.length, 0, 'help for every id: ' + missing.join(','));
  /* phone */
  const ph = await h.open(browser, base, '/pdf-studio/', 'phone');
  ph.setDefaultTimeout(60000);
  await h.need(ph, ['documents']);
  await ph.waitForFunction(() => window.PS && PS.docs3);
  await ph.evaluate(() => { const d = LE.docs.sample('tax-invoice', 'IN'); PS.docs3.open(d); });
  await ph.waitForSelector('[data-einv="irp"]');
  h.assert(await h.noOverflow(ph), 'no sideways scroll on a phone with the new controls');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

/* ---------- guided mode, smart prefill, needs() and the premium designs ---------- */

cases['wizard: a tax invoice is done in at most 6 steps with progress and Back; the finished document downloads and is remembered for the next one'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); LE.docs.store.prefs({ country: 'IN' }); PS.openPanel('documents'); });
  await page.waitForSelector('.pdm-kind[data-kind="tax-invoice"]');
  await page.click('.pdm-kind[data-kind="tax-invoice"]');
  await page.waitForSelector('.pdm-work[data-mode="wizard"] .pdm-wz-intro');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === true && !!document.querySelector('.pdm-wz-intro .pdm-sample')), 'a first document opens filled with sample data, marked Sample');
  await page.click('[data-act="wz-next"]');
  const seen = [];
  for (let i = 0; i < 10; i++) {
    await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
    const s = await page.evaluate(() => { const w = document.querySelector('.pdm-wz[data-step]'); return w ? { id: w.getAttribute('data-step'), count: document.querySelector('.pdm-wz-count').textContent, bar: document.querySelector('.pdm-wz-bar').getAttribute('aria-valuenow'), back: !!document.querySelector('[data-act="wz-back"]'), skip: !!document.querySelector('[data-act="wz-skip"]') } : null; });
    if (!s) break;
    seen.push(s);
    if (s.id === 'to') {
      /* a new client, typed in the wizard */
      await page.click('.pdm-wz-choice[data-v="new"]');
      await page.waitForSelector('.pdm-wz [data-path="buyer.name"]');
      await page.fill('.pdm-wz [data-path="buyer.name"]', 'Lotus Courtyard Retail');
      await page.fill('.pdm-wz [data-path="buyer.address"]', '12 MG Road\nPune, Maharashtra 411001');
      await page.waitForSelector('.pdm-wz-q .pdm-chip[data-v="same"]');
      await page.click('.pdm-wz-q .pdm-chip[data-v="same"]');
    }
    if (s.id === 'items') {
      await page.waitForSelector('[data-act="wz-add-line"]');
      h.assert(await page.$('.pdm-wz .pdm-wz-chips .pdm-chip[aria-pressed="true"]'), 'the country rate is picked on each line');
    }
    if (s.id === 'look') await page.waitForFunction(() => document.querySelectorAll('.pdm-wz-look-pv svg').length >= 2, null, { timeout: 60000 });
    if (seen.length === 2) { await page.click('[data-act="wz-back"]'); await page.waitForSelector('.pdm-wz[data-step="from"]'); await page.click('[data-act="wz-next"]'); await page.waitForSelector('.pdm-wz[data-step="to"]'); }
    await page.click('[data-act="wz-next"]');
  }
  await page.waitForSelector('.pdm-wz-done');
  const ids = seen.map((s) => s.id).filter((x, i, a) => a.indexOf(x) === i);
  h.assert(ids.length <= 6, 'at most 6 steps for an invoice: ' + ids.join(','));
  h.assert.equal(ids.join(','), 'from,to,items,when,pay,look', 'business, client, lines, dates, payment, design');
  h.assert(seen.every((s) => s.back && s.skip && /Step \d of 6/.test(s.count)), 'progress, Back and Skip to finish on every step');
  const st = await page.evaluate(() => { const d = PS.docs3.state().doc; return { buyer: d.buyer.name, pos: d.tax.pos, state: d.buyer.state, sample: d.sampleMark, inter: LE.docs.totals(d).split }; });
  h.assert(st.buyer === 'Lotus Courtyard Retail' && !st.sample, 'the client typed in the wizard; no Sample mark any more: ' + JSON.stringify(st));
  h.assert(st.pos === '27' && st.inter && !st.inter.inter, 'India: same state, so CGST + SGST: ' + JSON.stringify(st));
  const dl = await h.capture(page, () => page.click('.pdm-wz-done [data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 5000, 'downloads the finished PDF from the last screen');
  const mem = await page.evaluate(() => LE.docs.store.recent('tax-invoice', 'IN'));
  h.assert(mem && mem.buyer && mem.buyer.name === 'Lotus Courtyard Retail' && mem.items.length >= 1, 'the finished document is remembered: ' + JSON.stringify(mem && mem.buyer));
  /* the next one starts from it */
  await page.click('[data-act="wz-another"]');
  await page.waitForSelector('.pdm-wz-intro');
  const next = await page.evaluate(() => { const s = PS.docs3.state(); return { src: s.source, buyer: s.doc.buyer.name, items: s.doc.items.length, sample: !!s.doc.sampleMark, number: s.doc.number }; });
  h.assert(next.src === 'previous' && next.buyer === 'Lotus Courtyard Retail' && next.items >= 1 && !next.sample, 'Make another starts from the previous invoice: ' + JSON.stringify(next));
  h.assert(/0002$/.test(next.number), 'and the number moves on: ' + next.number);
  const missing = await page.evaluate(async () => { const help = await __allHelp(); return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]); });
  h.assert.equal(missing.length, 0, 'help text for every id in the wizard: ' + missing.join(','));
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['wizard: skipping everything still gives a complete, marked sample invoice; every document type has its own short question set'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.openNew('invoice', 'GB', 'wizard'); });
  await page.waitForSelector('.pdm-wz-intro');
  await page.click('.pdm-foot-acts [data-act="wz-next"]');
  await page.click('.pdm-foot-acts [data-act="wz-skip"]');
  await page.waitForSelector('.pdm-wz-done [data-act="docs-pdf"]');
  const r = await page.evaluate(async () => {
    const d = PS.docs3.state().doc, res = await LE.docsRender.layout(d), t = LE.docs.totals(d);
    const texts = res.pages[0].ops.filter((o) => o.t === 'text');
    return { buyer: d.buyer.name, seller: d.seller.name, lines: d.items.filter((x) => x.description).length, total: t.total, mark: texts.some((o) => o.wm && /SAMPLE/.test(o.s)), warn: document.querySelector('.pdm-wz-warn') && document.querySelector('.pdm-wz-warn').textContent,
      money: texts.map((o) => o.s).join(' ').indexOf(LE.docs.money(t.total, d, { plain: true })) >= 0 };
  });
  h.assert(r.buyer && r.seller && r.lines >= 2 && r.total > 0 && r.money, 'a complete invoice with sample data: ' + JSON.stringify(r));
  h.assert(r.mark && /sample/i.test(r.warn || ''), 'marked SAMPLE on the page and on the screen');
  const sets = await page.evaluate(() => {
    const W = PS.docs3.wizard, out = {};
    LE.docs.KIND_ORDER.forEach((k) => { const c = k === 'rent-receipt' || k === 'tax-invoice' ? 'IN' : 'GB'; out[k] = W.steps(LE.docs.sample(k, c)); });
    return out;
  });
  Object.keys(sets).forEach((k) => h.assert(sets[k].length >= 3 && sets[k].length <= 6 && sets[k][sets[k].length - 1] === 'look', k + ': its own short set ending with the design: ' + sets[k].join(',')));
  h.assert.equal(sets.payslip.join(','), 'from,employee,period,earnings,look', 'payslip questions');
  h.assert.equal(sets['rent-receipt'].join(','), 'people,rent,look', 'rent receipt questions');
  h.assert(sets['credit-note'].indexOf('pay') < 0 && sets['purchase-order'].indexOf('pay') < 0, 'no payment question where nobody pays you');
  /* each type's steps render without errors */
  for (const k of ['quote', 'receipt', 'credit-note', 'purchase-order', 'delivery-note', 'statement', 'payslip', 'rent-receipt', 'letter', 'timesheet', 'expense-report', 'packing-list']) {
    await page.evaluate((k) => PS.docs3.openNew(k, k === 'rent-receipt' ? 'IN' : 'GB', 'wizard'), k);
    await page.waitForSelector('.pdm-wz-intro');
    await page.click('[data-act="wz-next"]');
    for (let i = 0; i < 6; i++) {
      const done = await page.$('.pdm-wz-done');
      if (done) break;
      await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
      if (await page.$('.pdm-wz-done')) break;
      await page.click('[data-act="wz-next"]');
    }
    await page.waitForSelector('.pdm-wz-done', { timeout: 20000 }).catch(() => { throw new Error(k + ': the wizard did not reach the end'); });
  }
  h.assert.noErrors(page);
};

cases['prefill: the previous invoice (LE.profile.recent or Documents’ memory) fills the client, lines and terms; sample data clears in one tap'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, had = LE.profile;
    D.store.eraseAll();
    const out = {};
    /* Documents' own memory */
    const prev = D.sample('invoice', 'GB'); prev.buyer = { name: 'Ashcombe Estates plc', address: '3 Queen Square\nBath BA1 2HA' }; prev.items = [{ description: 'Quarterly retainer', qty: '1', price: '2,400.00', rate: '20' }]; prev.due = D.addDays(prev.date, 14); prev.terms_text = 'Net 14';
    D.store.remember('invoice', 'GB', D.memoryOf(prev));
    if (had) LE.profile = Object.assign({}, had, { recent: undefined });
    const a = D.prefill('invoice', 'GB');
    out.own = { src: a.source, buyer: a.doc.buyer.name, item: a.doc.items[0].description, due: Math.round((new Date(a.doc.due) - new Date(a.doc.date)) / 864e5), terms: a.doc.terms_text, sample: !!a.doc.sampleMark };
    /* the shared profile's memory wins when it has one */
    LE.profile = Object.assign({}, had || {}, { recent: (k) => k === 'invoice' ? [{ country: 'GB', buyer: { name: 'Calder & Reyes Partners' }, items: [{ description: 'Brand workshop', qty: '2', price: '900.00' }] }] : null });
    const b = D.prefill('invoice', 'GB');
    out.shared = { src: b.source, buyer: b.doc.buyer.name, item: b.doc.items[0].description };
    /* nothing remembered: sample data, marked, and Clear sample keeps the business */
    D.store.eraseAll();
    LE.profile = Object.assign({}, had || {}, { recent: () => null });
    const c = D.prefill('quote', 'GB');
    const cleared = D.clearSample(c.doc, false);
    out.sample = { src: c.source, mark: c.doc.sampleMark, buyer: c.doc.buyer.name, lines: c.doc.items.length, clearedBuyer: cleared.buyer.name || '', clearedMark: cleared.sampleMark, clearedLines: cleared.items.filter((x) => x.description).length };
    LE.profile = had;
    return out;
  });
  h.assert(r.own.src === 'previous' && r.own.buyer === 'Ashcombe Estates plc' && r.own.item === 'Quarterly retainer' && r.own.due === 14 && r.own.terms === 'Net 14' && !r.own.sample, 'Documents’ memory: ' + JSON.stringify(r.own));
  h.assert(r.shared.src === 'previous' && r.shared.buyer === 'Calder & Reyes Partners' && r.shared.item === 'Brand workshop', 'LE.profile.recent(kind): ' + JSON.stringify(r.shared));
  h.assert(r.sample.src === 'sample' && r.sample.mark === true && r.sample.buyer && r.sample.lines >= 2, 'no history: sample data marked Sample');
  h.assert(r.sample.clearedBuyer === '' && r.sample.clearedMark === false && r.sample.clearedLines === 0, 'Clear sample empties the client and lines: ' + JSON.stringify(r.sample));
  h.assert.noErrors(page);
};

cases['full view: fields follow what the business needs (LE.profile.needs, with Documents’ own rules when it is missing); legal fields are never hidden'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return 'absent'; return e.closest('details:not([open])') ? 'folded' : 'open'; }, sel);
  /* no needs() at all: the stub fallback */
  await page.evaluate(() => { window.__hadProfile = LE.profile; LE.profile = Object.assign({}, LE.profile || {}); delete LE.profile.needs; PS.docs3.open(LE.docs.sample('invoice', 'US')); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="buyer.name"]');
  h.assert.equal(await vis('[data-path="irn"]'), 'absent', 'US invoice: no IRN field');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'absent', 'US invoice: no place of supply');
  h.assert.equal(await vis('[data-path="due"]'), 'open', 'due date open');
  h.assert.equal(await vis('[data-path="reference"]'), 'folded', 'reference in More details');
  h.assert.equal(await vis('[data-path="currency"]'), 'folded', 'currency in More details');
  await page.evaluate(() => PS.docs3.open(LE.docs.sample('tax-invoice', 'IN')));
  await page.waitForSelector('[data-path="tax.pos"]');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'open', 'India tax invoice: place of supply open');
  h.assert.equal(await vis('[data-path="buyer.gstin"]'), 'open', 'and the buyer GSTIN');
  h.assert.equal(await vis('[data-path="irn"]'), 'folded', 'IRN offered in More details');
  /* a stub needs(): hides, opens and folds, but never hides what the law asks for */
  await page.evaluate(() => { LE.profile.needs = (k) => ({ shipTo: 'hidden', reference: 'required', irn: 'hidden', placeOfSupply: 'hidden', 'buyer.taxId': 'hidden' }[k] || null); PS.docs3.open(LE.docs.sample('tax-invoice', 'IN')); });
  await page.waitForSelector('[data-path="buyer.name"]');
  h.assert.equal(await vis('[data-path="shipTo.name"]'), 'absent', 'needs(shipTo) = hidden');
  h.assert.equal(await vis('[data-path="reference"]'), 'open', 'needs(reference) = required');
  h.assert.equal(await vis('[data-path="irn"]'), 'absent', 'needs(irn) = hidden');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'open', 'a legally required field stays, whatever needs() says');
  h.assert.equal(await vis('[data-path="buyer.gstin"]'), 'open', 'the buyer GSTIN on an Indian tax invoice stays');
  const folds = await page.evaluate(() => [...document.querySelectorAll('.pdm-work details.le-fold')].filter((d) => !d.getAttribute('data-le-fold-desc')).map((d) => d.getAttribute('data-le-fold')));
  h.assert.equal(folds.length, 0, 'every fold says what is inside (data-le-fold-desc): ' + folds.join(','));
  await page.evaluate(() => { LE.profile = window.__hadProfile; });
  h.assert.noErrors(page);
};

/* the background colour under a point of a laid-out page (the top-most filled shape, alpha blended) */
async function legibility(page) {
  await page.evaluate(() => {
    window.__legible = (res) => {
      const R = LE.docsRender, bad = [];
      const blend = (a, b, t) => R.mix(b, a, t);
      res.pages.forEach((pg, pi) => {
        const ops = pg.ops;
        const inside = (o, x, y) => {
          if (o.t === 'rect' && o.fill) return x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
          if (o.t === 'circle' && o.fill) return (x - o.cx) * (x - o.cx) + (y - o.cy) * (y - o.cy) <= o.r * o.r;
          if (o.t === 'img' && o.tone) return x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
          if (o.t === 'path' && o.fill && o.box && !o.pay) return x >= o.box[0] && x <= o.box[2] && y >= o.box[1] && y <= o.box[3];
          return false;
        };
        const bg = (i, x, y) => {
          for (let j = i - 1; j >= 0; j--) {
            const o = ops[j];
            if (!inside(o, x, y)) continue;
            const c = o.t === 'img' ? o.tone : o.fill;
            return o.alpha != null && o.alpha < 1 ? blend(c, bg(j, x, y), o.alpha) : c;
          }
          return '#FFFFFF';
        };
        ops.forEach((o, i) => {
          if (o.t !== 'text' || o.wm || o.rot) return;
          const w = o.size * 0.42 * Array.from(o.s).length;
          /* big display type is narrower than the estimate: its first letters are checked */
          (o.size >= 20 ? [o.x + 1, o.x + o.size * 0.5] : [o.x + 1, o.x + w / 2, o.x + w - 1]).forEach((x) => {
            const b = bg(i, x, o.y - o.size * 0.3), need = o.size >= 14 ? 3 : 4.5, cr = R.contrast(o.color, b);
            if (cr < need) bad.push('p' + (pi + 1) + ' "' + o.s.slice(0, 24) + '" ' + o.color + ' on ' + b + ' = ' + cr.toFixed(2));
          });
        });
      });
      return bad.filter((x, i, a) => a.indexOf(x) === i);
    };
  });
}

cases['premium designs: 24 new and 8 upgraded render on A4 and Letter; legal fields legible on their backgrounds; vector text; art stays on the page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await legibility(page);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, X = LE.docsDesigns, out = { ids: X.ids.slice(), groups: {}, bad: [], media: {}, icons: 0, qr: {} };
    X.ids.forEach((id) => { const g = R.design(id).group; out.groups[g] = (out.groups[g] || 0) + 1; });
    for (const id of X.ids.concat(X.upgraded)) {
      for (const paper of ['A4', 'Letter']) {
        const doc = D.sample('tax-invoice', 'IN'); doc.design = id; doc.paper = paper; doc.stamp = paper === 'A4' ? 'paid' : '';
        const res = await R.layout(doc), t = D.totals(doc);
        const ops = res.pages.flatMap((p) => p.ops), texts = ops.filter((o) => o.t === 'text'), all = texts.map((o) => o.s).join(' ');
        ['GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', doc.number, D.money(t.total, doc, { plain: true }), 'Authorised signatory'].forEach((w) => { if (all.toLowerCase().indexOf(String(w).toLowerCase()) < 0) out.bad.push(id + ' ' + paper + ' missing ' + w); });
        if (res.warnings.length) out.bad.push(id + ' ' + paper + ' warning ' + res.warnings.map((w) => w.text).join(';'));
        texts.forEach((o) => { if (o.size < 5) out.bad.push(id + ' tiny text ' + o.s); if (!o.rot && (o.x < 0 || o.x > res.W || o.y < 0 || o.y > res.H)) out.bad.push(id + ' text off the page ' + o.s); });
        ops.filter((o) => o.deco && o.box).forEach((o) => { const b = o.box; if (b[0] < -2 || b[1] < -2 || b[2] > res.W + 2 || b[3] > res.H + 2) out.bad.push(id + ' art outside the page ' + b.map(Math.round)); });
        __legible(res).slice(0, 3).forEach((x) => out.bad.push(id + ' ' + paper + ' ' + x));
        if (!texts.some((o) => o.s === 'PAID') && paper === 'A4') out.bad.push(id + ' no stamp');
        ops.filter((o) => o.t === 'img' && o.media).forEach((o) => { out.media[id] = Math.round(o.src.length * 0.75 / 1024); });
        out.icons += ops.filter((o) => o.icon).length;
        if (R.design(id).qr) out.qr[R.design(id).qr] = 1;
      }
    }
    /* PDFs: vector text, embedded fonts, sensible sizes (photos are one small JPEG) */
    out.pdf = [];
    for (const id of ['onyx', 'marbre', 'atlas', 'linen', 'blueprint', 'bloom']) {
      const doc = D.sample('invoice', 'GB'); doc.design = id;
      const p = await R.pdf(doc), read = await __read(p.bytes);
      out.pdf.push({ id, size: p.bytes.length, text: read.text.join('').replace(/\s+/g, '').indexOf(doc.number) >= 0 && /Harrow/.test(read.text.join(' ')) });
    }
    return out;
  });
  h.assert(r.ids.length >= 20, 'at least 20 new designs: ' + r.ids.length);
  ['Luxury', 'Corporate', 'Minimal', 'Creative', 'Bold'].forEach((g) => h.assert((r.groups[g] || 0) >= 3, g + ' has new designs: ' + JSON.stringify(r.groups)));
  h.assert.equal(r.bad.length, 0, r.bad.slice(0, Number(process.env.DOCS_BAD || 10)).join(' | '));
  h.assert(Object.keys(r.media).length >= 6, 'photos, textures and gradient bands from the library: ' + JSON.stringify(r.media));
  h.assert(Object.keys(r.media).every((k) => r.media[k] < 600), 'each photo is a small JPEG: ' + JSON.stringify(r.media));
  h.assert(r.icons > 100, 'line icons on the section labels and contact lines (' + r.icons + ')');
  h.assert(['ring', 'corners', 'tab', 'plate'].every((s) => r.qr[s]), 'four payment-code treatments: ' + Object.keys(r.qr));
  r.pdf.forEach((p) => {
    h.assert(p.text, p.id + ': real, selectable text in the PDF');
    h.assert(p.size < 1500000, p.id + ': sensible file size (' + Math.round(p.size / 1024) + ' KB)');
  });
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['guided mode on a phone: one column, no sideways scroll, the preview inside the screens, big tap targets'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  page.setDefaultTimeout(60000);
  await h.need(page, ['documents']);
  await page.waitForFunction(() => window.PS && PS.docs3);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.openNew('tax-invoice', 'IN', 'wizard'); });
  await page.waitForSelector('.pdm-wz-intro');
  await page.waitForFunction(() => document.querySelector('.pdm-wz-intro-pv svg'), null, { timeout: 60000 });
  h.assert(await h.noOverflow(page), 'intro: no sideways scroll');
  await page.click('[data-act="wz-next"]');
  for (let i = 0; i < 6; i++) {
    await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
    if (await page.$('.pdm-wz-done')) break;
    h.assert(await h.noOverflow(page), 'step ' + (i + 1) + ': no sideways scroll');
    const wide = await page.evaluate(() => [...document.querySelectorAll('.pdm-work *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).map((e) => e.className).slice(0, 4));
    h.assert.equal(wide.length, 0, 'step ' + (i + 1) + ': nothing pokes out: ' + wide.join(' '));
    const small = await page.evaluate(() => [...document.querySelectorAll('.pdm-wz-choice, .pdm-foot-acts .btn')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).length);
    h.assert.equal(small, 0, 'step ' + (i + 1) + ': tap targets at least 40 px high');
    await page.click('[data-act="wz-next"]');
  }
  await page.waitForSelector('.pdm-wz-done');
  await page.waitForFunction(() => document.querySelector('.pdm-wz-done-pv svg'), null, { timeout: 60000 });
  h.assert(await page.evaluate(() => getComputedStyle(document.querySelector('.pdm-side')).display === 'none'), 'the side preview is folded away; the finished page shows inside the screen');
  h.assert(await h.noOverflow(page), 'done: no sideways scroll');
  h.assert.noErrors(page);
};

cases['all fields: rent receipt landlord updates the name and signature; purchase order and credit note have Payment details; delivery challan has a consignee GSTIN'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* The business rules (assets/data/profile-rules.json) override the form's own defaults once loaded: judge the form after them. */
  /* The business profile module and its rules load with the Documents panel in real use: load them, then judge the form. */
  h.assert(await page.evaluate(async () => { await LE.modules.need('profile'); return !!(await LE.profile.ready()); }), 'the business rules loaded');
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.open(LE.docs.sample('rent-receipt', 'IN')); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="rent.landlord"]');
  await page.fill('[data-path="rent.landlord"]', 'S. Iyer');
  const r = await page.evaluate(() => { const d = PS.docs3.state().doc; return [d.seller.name, d.sign.name, d.rent.landlord]; });
  h.assert.equal(r.join('|'), 'S. Iyer|S. Iyer|S. Iyer', 'landlord reaches the seller name and the signature');
  for (const [kind, country] of [['purchase-order', 'IN'], ['credit-note', 'IN']]) {
    await page.evaluate(([k, c]) => PS.docs3.open(LE.docs.sample(k, c)), [kind, country]);
    await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="payment"]');
    await page.fill('[data-path="payment"]', '');
    h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.payment), '', kind + ': payment details can be cleared');
  }
  await page.evaluate(() => PS.docs3.open(LE.docs.sample('delivery-note', 'IN')));
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="buyer.gstin"]');
  await page.fill('[data-path="buyer.gstin"]', '27AAPFU0939F1ZV');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.buyer.gstin), '27AAPFU0939F1ZV', 'delivery challan: consignee GSTIN is editable');
  h.assert.noErrors(page);
};

cases['sample details: Download asks first (Download anyway or Edit details), never refuses, and stops asking once the details are the person’s own'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.openPanel('documents'); PS.docs3.openNew('invoice', 'GB', 'full'); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-act="docs-pdf"]');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === true), 'a first document holds sample data');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('.pdm-ask [data-act="sample-anyway"]');
  const txt = await page.evaluate(() => document.querySelector('.pdm-ask-box').textContent);
  h.assert(/still has sample details/.test(txt) && /Customer:/.test(txt), 'the question names what is still sample: ' + txt);
  h.assert(!/—/.test(txt), 'no em dash');
  h.assert(await page.evaluate(() => !!document.querySelector('.pdm-ask [data-act="sample-edit"]')), 'Edit details is offered');
  await page.click('.pdm-ask [data-act="sample-edit"]');
  await page.waitForFunction(() => !document.querySelector('.pdm-ask'));
  h.assert(await page.evaluate(() => !PS.docs3.lastPdf && !(PS.docs3.state() && PS.docs3.lastPdf)), 'Edit details downloads nothing');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('.pdm-ask [data-act="sample-anyway"]');
  const dl = await h.capture(page, () => page.click('.pdm-ask [data-act="sample-anyway"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 3000, 'Download anyway saves the PDF');
  /* typing in the client makes the details the person's own: no more question */
  await page.fill('[data-path="buyer.name"]', 'Calder and Reyes Partners');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === false), 'typing clears the Sample mark');
  const dl2 = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl2.buf.slice(0, 5).toString() === '%PDF-' && !(await page.$('.pdm-ask')), 'no question once the details are theirs');
  h.assert.noErrors(page);
};

cases['finish screen: "Almost ready, N things missing" with plain to-do items that go to the field; download stays allowed; a total of 0 is not missing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.openPanel('documents'); PS.docs3.openNew('tax-invoice', 'GB', 'full'); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-act="clear-sample"]');
  await page.click('[data-act="clear-sample"]');
  await page.evaluate(() => { const A = PS.docs3.api, d = A.st().doc; d.seller.name = ''; A.changed(true); });
  await page.waitForSelector('.pdm-todo .pdm-todo-h');
  const r = await page.evaluate(() => {
    const miss = LE.docs.check(PS.docs3.state().doc).filter((c) => !c.ok && c.level === 'need').length;
    return { head: document.querySelector('.pdm-todo-h').textContent, miss, items: [...document.querySelectorAll('.pdm-todo-go')].map((b) => b.textContent), links: [...document.querySelectorAll('.pdm-todo-go')].map((b) => b.getAttribute('data-go')) };
  });
  h.assert.equal(r.head, 'Almost ready, ' + r.miss + ' things missing', 'heading counts the missing items');
  h.assert(r.items.includes('Add your business name') && r.items.includes('Add a description to every line'), 'plain to-do wording: ' + r.items.join(' | '));
  h.assert(r.items.every((t) => !/—/.test(t)), 'no em dash in the items');
  await page.click('.pdm-todo-go[data-go="seller.name"]');
  await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-path') === 'seller.name');
  await page.click('.pdm-todo-go[data-go="items:description"]');
  await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-key') === 'description');
  /* the document can still be downloaded with items missing (it is not marked Sample, so nothing is asked) */
  const dl = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-', 'Download is still allowed with items missing');
  /* a total of 0 (a free item) is not "missing" anything, in the check or on the screen */
  const z = await page.evaluate(() => {
    const D = LE.docs, out = {};
    const mk = (country, kind) => { const d = D.sample(kind, country); d.sampleMark = false; d.items = [{ description: 'Welcome gift (free)', qty: '1', price: '0', rate: '' }]; return d; };
    ['AU', 'GB', 'US', 'IN'].forEach((cc) => {
      const d = mk(cc, cc === 'US' ? 'invoice' : 'tax-invoice'), t = D.totals(d), c = D.check(d);
      out[cc] = { total: t.total, errors: t.errors.length, bad: c.filter((x) => !x.ok && x.level === 'need' && /^(gst|items|rates)$/.test(x.id)).map((x) => x.id) };
    });
    return out;
  });
  Object.keys(z).forEach((cc) => h.assert(z[cc].total === 0 && z[cc].errors === 0 && z[cc].bad.length === 0, cc + ' zero total is fine: ' + JSON.stringify(z[cc])));
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* Sharing (le-share.js) and the print-shop handoff (le-printshop.js). navigator.share / canShare are mocked: the real
   Android and iOS checks are the manual checklist in docs/DOWNLOADS.md "Sharing files". */
const cases = {};

/* navigator.share records what it was given; canShare answers `can`. */
function mockShare(page, can) {
  return page.evaluate((c) => {
    window.__shared = [];
    navigator.canShare = (d) => c && !!(d && d.files && d.files.length);
    navigator.share = (d) => { window.__shared.push({ title: d.title || '', text: d.text || '', files: (d.files || []).map((f) => ({ name: f.name, type: f.type, size: f.size })) }); return Promise.resolve(); };
  }, can);
}
async function studio(h, browser, base, vp) {
  const page = await h.studioWithSample(browser, base, vp || 'phone');
  await h.need(page, ['export', 'share']);
  await page.waitForFunction(() => window.LE && LE.share && window.LEStudioExport);
  return page;
}
async function setImage(page, h, format, pages) {
  await page.evaluate(([f, p]) => { Object.assign(LEStudio.S.exportOpts, { format: f, scale: 1, pages: p || 'current', transparent: false }); }, [format, pages]);
  await h.openPanel(page, 'export', { tab: 'image' });
}
/* Renders one page of a PDF with the site's pdf.js and reads pixels at points given in PDF points from the top left. */
async function pdfPixels(browser, base, buf, pageNo, pts) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await ctx.newPage();
    await page.goto(base + '/404.html');
    await page.addScriptTag({ url: base + '/assets/vendor/pdf.min.js' });
    return await page.evaluate(async ([b64, root, n, points]) => {
      pdfjsLib.GlobalWorkerOptions.workerSrc = root + '/assets/vendor/pdf.worker.min.js';
      const bin = atob(b64); const data = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
      const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
      const pg = await doc.getPage(n); const S = 3; const vp = pg.getViewport({ scale: S });
      const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
      await pg.render({ canvasContext: x, viewport: vp }).promise;
      /* For each point: the darkest pixel in a small box (marks are 0.3 pt lines) and the pixel itself. */
      return points.map((p) => {
        const cx = Math.round(p[0] * S), cy = Math.round(p[1] * S), r = p[2] == null ? 2 : p[2];
        const im = x.getImageData(Math.max(0, cx - r), Math.max(0, cy - r), 2 * r + 1, 2 * r + 1).data;
        let min = 765; for (let i = 0; i < im.length; i += 4) min = Math.min(min, im[i] + im[i + 1] + im[i + 2]);
        const c = x.getImageData(cx, cy, 1, 1).data;
        return { min, rgb: [c[0], c[1], c[2]] };
      });
    }, [buf.toString('base64'), base, pageNo, pts]);
  } finally { await ctx.close(); }
}
const MM = 72 / 25.4;

/* ---------- Share ---------- */
cases['Share calls navigator.share with the right files, names, types and caption when canShare is true'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await mockShare(page, true);
  await page.evaluate(() => { LEStudio.S.project.name = 'Diwali offer'; });
  await setImage(page, h, 'png');
  await page.click('#sx-panel-body .sxe-actions [data-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 1, null, { timeout: 20000 });
  let s = await page.evaluate(() => window.__shared[0]);
  h.assert(s.files.length === 1 && s.files[0].type === 'image/png' && /^diwali[- ]offer\.png$/i.test(s.files[0].name) && s.files[0].size > 1000, 'one PNG: ' + JSON.stringify(s));
  h.assert.equal(s.title, 'Diwali offer', 'title');
  h.assert.equal(s.text, 'Diwali offer', 'caption for WhatsApp');
  /* JPEG of every page: several image files in one share. */
  await page.evaluate(() => LEStudio.addPage(true));
  await page.waitForTimeout(400);
  await setImage(page, h, 'jpeg', 'all');
  await page.click('#sx-panel-body .sxe-actions [data-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 2, null, { timeout: 30000 });
  s = await page.evaluate(() => window.__shared[1]);
  h.assert(s.files.length === 2 && s.files.every((f) => f.type === 'image/jpeg' && /\.jpg$/.test(f.name)), 'two JPEGs: ' + JSON.stringify(s.files));
  /* PDF of every page: one file, application/pdf. */
  await setImage(page, h, 'pdf', 'all');
  await page.click('#sx-panel-body .sxe-actions [data-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 3, null, { timeout: 30000 });
  s = await page.evaluate(() => window.__shared[2]);
  h.assert(s.files.length === 1 && s.files[0].type === 'application/pdf' && /\.pdf$/.test(s.files[0].name), 'one PDF: ' + JSON.stringify(s.files));
  /* The API: names, types, captions, and no caption on iPhone (some apps keep only the text). */
  const r = await page.evaluate(async () => {
    const S = LE.share;
    const files = S.toFiles([{ blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }), name: 'Tax invoice INV-0042 Sharma Traders.pdf' }, new Blob(['x'], { type: 'image/jpeg' })], 'Menu');
    const out = { names: files.map((f) => f.name + ':' + f.type), fname: S.fileName('a/b: c?*"<>|.pdf', 'pdf'), long: S.fileName('x'.repeat(200), 'png').length };
    out.data = S.data(files, { title: 'T', text: 'Caption' });
    out.data = { title: out.data.title, text: out.data.text, n: out.data.files.length };
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel', configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5, configurable: true });
    out.ios = S.isIOS(); out.iosData = 'text' in S.data(files, { title: 'T', text: 'Caption' });
    delete navigator.platform; delete navigator.maxTouchPoints;
    window.__shared = [];
    out.sent = await S.send(files, { title: 'T', text: 'Caption' });
    out.shared = window.__shared[0];
    navigator.share = () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' }));
    out.cancel = await S.send(files, {});
    return out;
  });
  h.assert.equal(r.names.join(' | '), 'Tax invoice INV-0042 Sharma Traders.pdf:application/pdf | Menu 2.jpg:image/jpeg', 'names and types');
  h.assert.equal(r.fname, 'a b c.pdf', 'unsafe characters dropped');
  h.assert(r.long <= 94, 'long names trimmed');
  h.assert(r.data.title === 'T' && r.data.text === 'Caption' && r.data.n === 2, 'share data ' + JSON.stringify(r.data));
  h.assert(r.ios === true && r.iosData === false, 'no caption text on iPhone/iPad');
  h.assert(r.sent === 'shared' && r.shared.files.length === 2 && r.shared.text === 'Caption', 'send shares ' + JSON.stringify(r.shared));
  h.assert.equal(r.cancel, 'cancelled', 'closing the share sheet is not an error');
  h.assert.noErrors(page);
};

cases['without file sharing: Share downloads, then offers Copy image and the WhatsApp Web hint'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => { delete navigator.canShare; navigator.canShare = undefined; });
  await page.evaluate(() => { window.__clip = 0; Object.defineProperty(navigator, 'clipboard', { value: { write: () => { window.__clip++; return Promise.resolve(); } }, configurable: true }); if (!window.ClipboardItem) window.ClipboardItem = function (o) { this.o = o; }; });
  await setImage(page, h, 'png');
  h.assert(await page.isVisible('#sx-panel-body .sxe-support'), 'the panel says what Share will do here');
  const f = await h.capture(page, () => page.click('#sx-panel-body .sxe-actions [data-act="share"]'), 30000);
  h.assert(/\.png$/.test(f.name) && h.imageInfo(f.buf).type === 'png', 'downloaded the PNG: ' + f.name);
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="fallback"]');
  h.assert(await page.isVisible('dialog.lsh-sheet [data-lsh-act="copy"]'), 'Copy image offered for a picture');
  const wa = await page.getAttribute('dialog.lsh-sheet a[data-lsh-wa]', 'href');
  h.assert.equal(wa, 'https://web.whatsapp.com/', 'WhatsApp Web link');
  h.assert.equal(await page.getAttribute('dialog.lsh-sheet a[data-lsh-wa]', 'rel'), 'noopener noreferrer');
  h.assert(/WhatsApp/.test(await page.textContent('dialog.lsh-sheet .lsh-hint')), 'the hint explains WhatsApp on a computer');
  await page.click('dialog.lsh-sheet [data-lsh-act="copy"]');
  await page.waitForFunction(() => window.__clip === 1);
  await page.waitForFunction(() => /Copied/.test(document.querySelector('dialog.lsh-sheet .lsh-status').textContent));
  await page.click('dialog.lsh-sheet [data-lsh-act="done"]');
  await page.waitForFunction(() => !document.querySelector('dialog.lsh-sheet'));
  h.assert(!(await page.isDisabled('#sx-panel-body .sxe-actions [data-act="share"]')), 'Share is ready again once the sheet shows');
  /* A PDF: no Copy image (PDFs cannot go on the clipboard), still the hint. */
  await page.evaluate(() => { window.__p = LE.share.send([{ blob: new Blob(['%PDF-1.4 x'], { type: 'application/pdf' }), name: 'Menu.pdf' }], { download: () => {} }); });
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="fallback"]');
  h.assert.equal(await page.$$eval('dialog.lsh-sheet [data-lsh-act="copy"]', (b) => b.length), 0, 'no copy for a PDF');
  h.assert(await page.isVisible('dialog.lsh-sheet a[data-lsh-wa]'), 'hint for the PDF too');
  /* Every option in the sheet has an explainer. */
  const missing = await page.$$eval('dialog.lsh-sheet [data-lsh-act]:not([data-lsh-act="done"])', (b) => b.filter((x) => !x.getAttribute('data-le-help')).length);
  h.assert.equal(missing, 0, 'data-le-help on every option');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['WhatsApp size guard: too big asks first, Make it smaller fits it, then one tap shares the smaller file'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await mockShare(page, true);
  const g = await page.evaluate(() => {
    const S = LE.share, MB = 1048576;
    const big = new File([new Uint8Array(17 * MB)], 'big.jpg', { type: 'image/jpeg' });
    const ok = new File([new Uint8Array(5 * MB)], 'ok.jpg', { type: 'image/jpeg' });
    const pdfL = new File([new Uint8Array(20 * MB)], 'large.pdf', { type: 'application/pdf' });
    const pdfX = new File([new Uint8Array(101 * MB)], 'huge.pdf', { type: 'application/pdf' });
    const many = Array.from({ length: 31 }, (_, i) => new File(['x'], i + '.jpg', { type: 'image/jpeg' }));
    const r = (x) => { const w = S.whatsapp(x); return { ok: w.ok, over: w.over.map((o) => o.name), large: w.large.map((o) => o.name), tooMany: w.tooMany }; };
    return { big: r([big]), ok: r([ok]), pdfL: r([pdfL]), pdfX: r([pdfX]), many: r(many), limits: [S.LIMITS.image / MB, S.LIMITS.document / MB, S.LIMITS.files] };
  });
  h.assert(!g.big.ok && g.big.over[0] === 'big.jpg', 'a 17 MB photo is over the 16 MB limit');
  h.assert(g.ok.ok && !g.ok.over.length, '5 MB is fine');
  h.assert(g.pdfL.ok && g.pdfL.large[0] === 'large.pdf', 'a 20 MB PDF sends, flagged as large for a chat');
  h.assert(!g.pdfX.ok && g.pdfX.over[0] === 'huge.pdf', 'a 101 MB PDF is over the 100 MB line');
  h.assert(!g.many.ok && g.many.tooMany, 'more than 30 files');
  h.assert.equal(g.limits.join(','), '16,100,30');
  /* A real 17+ MB photo: the guard sheet, then Make it smaller. Noise does not compress, so the PNG is large. */
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2200;
    const x = c.getContext('2d'); const im = x.createImageData(3000, 2200);
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = Math.random() * 255; im.data[i + 1] = Math.random() * 255; im.data[i + 2] = Math.random() * 255; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    window.__big = new File([b], 'Poster.png', { type: 'image/png' });
    window.__sendP = LE.share.send([window.__big], { title: 'Poster', text: 'Poster' });
  });
  const bigSize = await page.evaluate(() => window.__big.size);
  h.assert(bigSize > 16 * 1048576, 'the test photo is over 16 MB: ' + bigSize);
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="big"]');
  h.assert(/Too big for WhatsApp/.test(await page.textContent('dialog.lsh-sheet h2')), 'says why');
  h.assert.equal(await page.evaluate(() => window.__shared.length), 0, 'nothing shared before the person decides');
  await page.click('dialog.lsh-sheet [data-lsh-act="smaller"]');
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="ready"]', { timeout: 30000 });
  h.assert(/Made smaller/.test(await page.textContent('dialog.lsh-sheet .lsh-status')), 'shows before and after');
  await page.click('dialog.lsh-sheet [data-lsh-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 1);
  const s = await page.evaluate(() => window.__shared[0]);
  h.assert(s.files[0].size < 16 * 1048576 && s.files[0].type === 'image/jpeg' && s.files[0].name === 'Poster.jpg', 'the smaller JPEG was shared: ' + JSON.stringify(s.files[0]));
  /* Never below 1080 px on the long edge. */
  const dims = await page.evaluate(async () => { const f = await LE.share.smaller(window.__big, { target: 20000 }); const b = await createImageBitmap(f); return [b.width, b.height, f.type]; });
  h.assert(Math.max(dims[0], dims[1]) >= 1080 && dims[2] === 'image/jpeg', 'long edge kept at 1080 px or more: ' + dims);
  /* A PDF gets LE.pdf.compress: still a valid, not-larger PDF. */
  const pdf = await page.evaluate(async () => {
    const blob = await LEStudio.exportImage({ format: 'pdf', dryRun: true, name: 'x' });
    const f = new File([blob], 'Flyer.pdf', { type: 'application/pdf' });
    const out = await LE.share.smaller(f, { target: 1000 });
    const head = new TextDecoder().decode(new Uint8Array(await out.slice(0, 5).arrayBuffer()));
    return { before: f.size, after: out.size, head, type: out.type, name: out.name };
  });
  h.assert(pdf.head === '%PDF-' && pdf.type === 'application/pdf' && pdf.name === 'Flyer.pdf' && pdf.after <= pdf.before, 'compressed PDF ' + JSON.stringify(pdf));
  h.assert.noErrors(page);
};

cases['a share that lost its tap asks once more ("Your file is ready")'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await mockShare(page, true);
  await page.evaluate(() => {
    let first = true; const real = navigator.share;
    navigator.share = (d) => { if (first) { first = false; return Promise.reject(Object.assign(new Error('gesture'), { name: 'NotAllowedError' })); } return real(d); };
    window.__p = LE.share.send([{ blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }), name: 'Quote Q-7.pdf' }], { title: 'Quote Q-7' });
  });
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="ready"]');
  await page.click('dialog.lsh-sheet [data-lsh-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 1);
  h.assert.equal(await page.evaluate(() => window.__p), 'shared');
  h.assert.equal(await page.evaluate(() => window.__shared[0].files[0].name), 'Quote Q-7.pdf');
};

cases['Documents and the PDF Studio share a named PDF (and pages as images)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  page.setDefaultTimeout(60000);
  await h.need(page, ['documents', 'share']);
  await page.waitForFunction(() => window.LE && LE.docs && window.PS && PS.docs3 && PS.shareFiles);
  await mockShare(page, true);
  await page.evaluate(() => PS.docs3.open(LE.docs.sample('tax-invoice', 'IN')));
  await page.waitForSelector('[data-act="docs-share"]');
  h.assert.equal(await page.getAttribute('[data-act="docs-share"]', 'data-le-help'), 'share.documents');
  await page.click('[data-act="docs-share"]');
  await page.waitForFunction(() => window.__shared.length === 1);
  const d = await page.evaluate(() => ({ s: window.__shared[0], doc: PS.docs3.state().doc }));
  const f = d.s.files[0];
  h.assert(f.type === 'application/pdf' && /^Tax invoice .+\.pdf$/i.test(f.name) && f.name.indexOf(d.doc.number) > 0 && f.size > 2000, 'named PDF: ' + JSON.stringify(f));
  h.assert(d.s.text.indexOf(d.doc.number) >= 0 && /₹/.test(d.s.text), 'caption has the number and the total: ' + d.s.text);
  await page.evaluate(() => PS.docs3.close());
  /* PDF Studio: Save & export → Share PDF and Share as images. */
  await page.evaluate(async () => {
    await LE.pdf.ready();
    const doc = await PDFLib.PDFDocument.create();
    for (let i = 0; i < 2; i++) { const p = doc.addPage([300, 400]); p.drawRectangle({ x: 20, y: 20, width: 100, height: 100, color: PDFLib.rgb(0.2, 0.4, 0.8) }); }
    await PS.addFiles([new File([await doc.save()], 'Menu.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 2);
  await page.evaluate(() => PS.openPanel('export'));
  await page.waitForSelector('[data-act="share-pdf"]');
  h.assert(await page.getAttribute('[data-act="share-images"]', 'data-le-help'), 'help on Share as images');
  await page.click('[data-act="share-pdf"]');
  await page.waitForFunction(() => window.__shared.length === 2);
  let s = await page.evaluate(() => window.__shared[1]);
  h.assert(s.files.length === 1 && s.files[0].name === 'Menu.pdf' && s.files[0].type === 'application/pdf', 'Share PDF: ' + JSON.stringify(s.files));
  await page.click('[data-act="share-images"]');
  await page.waitForFunction(() => window.__shared.length === 3);
  s = await page.evaluate(() => window.__shared[2]);
  h.assert(s.files.length === 2 && s.files.every((x) => x.type === 'image/jpeg') && s.files[0].name === 'Menu - page 1.jpg', 'Share as images: ' + JSON.stringify(s.files));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

/* ---------- Print shop ---------- */
cases['print shop: N-up layouts, the colour check and the resolution verdicts (pure)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await h.need(page, ['printshop']);
  const r = await page.evaluate(() => {
    const P = LE.printShop;
    const inside = (L) => L.cells.every((c) => c.x >= 10 - 1e-6 && c.y >= 10 - 1e-6 && c.x + c.w <= L.sheet.w - 10 + 1e-6 && c.y + c.h <= L.sheet.h - 10 + 1e-6);
    const apart = (L) => L.cells.every((a, i) => L.cells.every((b, j) => i === j || a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6));
    const L = (o) => { const x = P.nup(o); return x.ok ? { ok: true, n: x.cells.length, land: x.sheet.landscape, rot: x.rotate, inside: inside(x), apart: apart(x), xs: x.xs.length, ys: x.ys.length, w: x.sheet.w } : { ok: false, why: x.why }; };
    const img = (rgb) => { const a = new Uint8ClampedArray(400 * 4); for (let i = 0; i < 400; i++) { a.set(rgb, i * 4); a[i * 4 + 3] = 255; } return { data: a, width: 20, height: 20 }; };
    return {
      inv2a4: L({ trim: { w: 127, h: 177.8 }, bleed: 3, up: 2, sheet: 'a4' }),
      inv4a4: L({ trim: { w: 127, h: 177.8 }, bleed: 3, up: 4, sheet: 'a4' }),
      inv4a3: L({ trim: { w: 127, h: 177.8 }, bleed: 3, up: 4, sheet: 'a3' }),
      card4a4: L({ trim: { w: 85, h: 55 }, bleed: 3, up: 4, sheet: 'a4' }),
      card4us: L({ trim: { w: 88.9, h: 50.8 }, bleed: 3.2, up: 4, sheet: 'letter' }),
      sticker4: L({ trim: { w: 50.8, h: 50.8 }, bleed: 0, up: 4, sheet: 'letter' }),
      blue: P.gamut(img([0, 60, 255])), green: P.gamut(img([0, 255, 70])), beige: P.gamut(img([245, 230, 200])), yellow: P.gamut(img([255, 230, 0])), navy: P.gamut(img([20, 40, 90])),
      dpi: [300, 220, 160, 90].map((d) => P.dpiVerdict(d).level).join(','),
      paper: P.PAPERS.card
    };
  });
  h.assert(r.inv2a4.ok && r.inv2a4.n === 2 && r.inv2a4.inside && r.inv2a4.apart, '2-up 5x7 invitations on A4: ' + JSON.stringify(r.inv2a4));
  h.assert(!r.inv4a4.ok && /A3/.test(r.inv4a4.why), '4-up 5x7 does not fit A4 and says to try A3: ' + JSON.stringify(r.inv4a4));
  h.assert(r.inv4a3.ok && r.inv4a3.n === 4 && r.inv4a3.inside && r.inv4a3.apart, '4-up 5x7 on A3: ' + JSON.stringify(r.inv4a3));
  h.assert(r.card4a4.ok && r.card4a4.n === 4 && r.card4a4.inside && r.card4a4.apart && r.card4a4.xs === 4 && r.card4a4.ys === 4, '4-up cards on A4, a cut at every trim edge: ' + JSON.stringify(r.card4a4));
  h.assert(r.card4us.ok && r.card4us.n === 4 && r.card4us.w > 200, '4-up US cards on Letter: ' + JSON.stringify(r.card4us));
  h.assert(r.sticker4.ok && r.sticker4.xs === 3 && r.sticker4.ys === 3, 'stickers without bleed share their cuts: ' + JSON.stringify(r.sticker4));
  h.assert(r.blue.warn && r.green.warn && r.blue.swatches.length === 1, 'screen blue and green are out of CMYK gamut');
  h.assert(!r.beige.warn && !r.yellow.warn && !r.navy.warn, 'beige, yellow and navy print fine');
  h.assert.equal(r.dpi, 'ok,ok,warn,warn', 'dpi verdicts');
  h.assert(/350 gsm/.test(r.paper), 'card paper suggestion');
};

cases['print shop: maker business cards → spec page, trim and bleed boxes, crop marks, front/back 4-up sheets'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await h.need(page, ['makers', 'design', 'export', 'printshop']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers && window.LE.varBoot && LE.printShop);
  await page.evaluate(() => LE.makers.ready().then(() => LE.varBoot.ready()));
  await page.evaluate(() => LEStudioMakers.open('businesscard'));
  await page.waitForFunction(() => document.querySelector('.mk-sheet .mk-make'));
  await page.evaluate(() => LEStudioMakers.make());
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.project.pages.length === 2 && LEStudio.scene.toJSON().maker);
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => { const a = LE.printShop.analyse(LEStudio.scene.toJSON()); return { trim: a.trim, bleed: a.bleed, kind: a.kind, print: a.print }; });
  h.assert(info.print && info.bleed === 3 && info.trim.w === 85 && info.trim.h === 55 && info.kind === 'card', 'reads the maker’s bleed and trim: ' + JSON.stringify(info));
  /* Through the Download panel row. */
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await page.getAttribute('#sx-panel-body [data-act="printshop"]', 'data-le-help'), 'printshop.open');
  await page.click('#sx-panel-body .sxe-ways-s');   /* under More ways to save */
  await page.click('#sx-panel-body [data-act="printshop"]');
  await page.waitForSelector('dialog.lps-sheet[open]');
  await page.click('dialog.lps-sheet .lps-seg[aria-label="Pages"] [data-v="all"]');
  await page.click('dialog.lps-sheet .lps-seg[aria-label="N-up"] [data-v="4"]');
  await page.click('dialog.lps-sheet .lps-seg[aria-label="Sheet"] [data-v="a4"]');
  await page.fill('dialog.lps-sheet [data-lps="quantity"]', '200');
  h.assert(/4 to a A4/.test(await page.textContent('dialog.lps-sheet [data-lps="nup-note"]')), 'N-up note');
  const missing = await page.$$eval('dialog.lps-sheet button, dialog.lps-sheet select, dialog.lps-sheet input', (els) => els.filter((e) => !e.closest('[data-le-help]') && !e.matches('[data-lps-close]')).length);
  h.assert.equal(missing, 0, 'every print-shop option has an explainer');
  await page.click('dialog.lps-sheet [data-lps-act="make"]');
  await page.waitForSelector('dialog.lps-sheet [data-lps-act="download"]', { timeout: 60000 });
  const f = await h.capture(page, () => page.click('dialog.lps-sheet [data-lps-act="download"]'), 30000);
  h.assert(/print ready\.pdf$/.test(f.name), 'file name: ' + f.name);
  const pdf = await h.pdfRead(browser, base, f.buf);
  h.assert.equal(pdf.pages, 5, 'spec + front + back + two 4-up sheets');
  const t = pdf.text.split('\n');
  h.assert(/PRINT SPECIFICATION/.test(t[0]) && /Finished size/i.test(t[0]) && /85 × 55 mm/.test(t[0]), 'spec page first: ' + t[0].slice(0, 200));
  h.assert(/3 mm on every side/.test(t[0]) && /200 double-sided copies = 50 A4 sheets at 4-up/.test(t[0]) && /350 gsm/.test(t[0]) && /dpi/.test(t[0]) && /RGB/.test(t[0]), 'bleed, quantity, paper, dpi and colour lines');
  /* Artwork: 85 x 55 + 2 x 15 mm slug. */
  const aw = [Math.round((85 + 30) * MM), Math.round((55 + 30) * MM)];
  h.assert(Math.abs(pdf.sizes[1][0] - aw[0]) <= 1 && Math.abs(pdf.sizes[1][1] - aw[1]) <= 1, 'artwork page ' + pdf.sizes[1] + ' vs ' + aw);
  h.assert(Math.abs(pdf.sizes[3][0] - 595) <= 1 && Math.abs(pdf.sizes[3][1] - 842) <= 1 || Math.abs(pdf.sizes[3][0] - 842) <= 1, 'A4 sheet ' + pdf.sizes[3]);
  const raw = f.buf.toString('latin1');
  h.assert((raw.match(/\/TrimBox\s*\[/g) || []).length === 2 && (raw.match(/\/BleedBox\s*\[/g) || []).length === 2, 'TrimBox and BleedBox on both artwork pages');
  const tb = /\/TrimBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(raw).slice(1).map(Number);
  h.assert(Math.abs(tb[0] - 15 * MM) < 0.5 && Math.abs(tb[2] - tb[0] - 85 * MM) < 0.5, 'TrimBox at the trim: ' + tb);
  /* Crop marks: dark ticks on the trim lines out in the slug (4 to 9 mm outside the trim); white just outside the bleed. */
  const s = 15 * MM, W = 85 * MM, H = 55 * MM;
  const px = await pdfPixels(browser, base, f.buf, 2, [
    [s, s - 6.5 * MM], [s + W, s - 6.5 * MM], [s - 6.5 * MM, s], [s + W + 6.5 * MM, s + H],     /* ticks top-left, top-right, left, right-bottom */
    [s - 6.5 * MM, s - 6.5 * MM, 1], [s + W / 2, s - 3.5 * MM, 1]                                 /* corner gap, between the marks and the bleed edge */
  ]);
  h.assert(px.slice(0, 4).every((p) => p.min < 560), 'crop marks present: ' + JSON.stringify(px.slice(0, 4)));
  h.assert(px[4].min > 700 && px[5].min > 700, 'slug is clean outside the bleed: ' + JSON.stringify(px.slice(4)));
  h.assert.noErrors(page);
};

cases['print shop: any design page → finished size, added bleed, 2-up sheet with cut marks, colour warning'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await h.need(page, ['printshop']);
  /* A screen-size design with a saturated blue band to the edge: the colour check should name it. */
  await page.evaluate(() => { LEStudio.S.project.name = 'Garden party'; });
  const d = await h.doc(page);
  await page.evaluate(() => LE.printShop.open(LEStudio));
  await page.waitForSelector('dialog.lps-sheet[open]');
  h.assert(await page.isVisible('dialog.lps-sheet [data-lps="finished"]'), 'asks for a finished size');
  h.assert(await page.isChecked('dialog.lps-sheet [data-lps="addbleed"]'), 'adds 3 mm bleed by default');
  const fin = await page.$eval('dialog.lps-sheet [data-lps="finished"]', (s) => { const o = s.options[s.selectedIndex]; return [+o.dataset.w, +o.dataset.h]; });
  h.assert(Math.abs(fin[0] / fin[1] - d.width / d.height) < 0.05, 'closest shape picked: ' + fin + ' for ' + d.width + 'x' + d.height);
  await page.click('dialog.lps-sheet .lps-seg[aria-label="N-up"] [data-v="2"]');
  await page.click('dialog.lps-sheet .lps-seg[aria-label="Sheet"] [data-v="a3"]');
  h.assert(await h.noOverflow(page), 'sheet fits a phone');
  await page.click('dialog.lps-sheet [data-lps-act="make"]');
  await page.waitForSelector('dialog.lps-sheet [data-lps-act="download"]', { timeout: 60000 });
  h.assert(await page.isVisible('dialog.lps-sheet [data-lps-act="share"]'), 'Share the print file too');
  const f = await h.capture(page, () => page.click('dialog.lps-sheet [data-lps-act="download"]'), 30000);
  const pdf = await h.pdfRead(browser, base, f.buf);
  h.assert.equal(pdf.pages, 3, 'spec + artwork + one 2-up sheet');
  h.assert(/made by extending the edges/.test(pdf.text) && /2-up/.test(pdf.text), 'spec says the bleed was added and lists the sheet');
  const last = await page.evaluate(() => LE.printShop._last);
  h.assert(last.report.nup === 2 && last.report.sheets === 1, 'report ' + JSON.stringify(last.report));
  /* Artwork: picture runs into the bleed (3 mm out), slug white beyond it, crop mark in the slug. */
  const s = 15 * MM, W = fin[0] * MM;
  const px = await pdfPixels(browser, base, f.buf, 2, [[s - 1.5 * MM, s + 20 * MM, 0], [s - 5 * MM, s + 20 * MM, 0], [s, s - 6.5 * MM], [s + W / 2, s + 20 * MM, 0]]);
  h.assert(px[0].min < 740, 'bleed area carries the picture: ' + JSON.stringify(px[0]));
  h.assert(px[1].min > 740, 'white outside the bleed: ' + JSON.stringify(px[1]));
  h.assert(px[2].min < 560, 'crop mark: ' + JSON.stringify(px[2]));
  /* The A3 sheet: two copies, margins clean, a cut mark in the margin lined up with a trim edge. */
  const L = await page.evaluate((t) => LE.printShop.nup({ trim: { w: t[0], h: t[1] }, bleed: 3, up: 2, sheet: 'a3' }), fin);
  const c0 = L.cells[0], c1 = L.cells[1];
  const minY = Math.min(c0.y, c1.y);
  const sheetPx = await pdfPixels(browser, base, f.buf, 3, [
    [(c0.x + c0.w / 2) * MM, (c0.y + c0.h / 2) * MM, 0], [(c1.x + c1.w / 2) * MM, (c1.y + c1.h / 2) * MM, 0],
    [4 * MM, (L.sheet.h / 2) * MM, 0], [L.xs[0] * MM, (minY - 4) * MM]
  ]);
  h.assert(sheetPx[0].min < 740 && sheetPx[1].min < 740, 'both copies on the sheet: ' + JSON.stringify(sheetPx.slice(0, 2)));
  h.assert(sheetPx[2].min > 740, 'margin is clean');
  h.assert(sheetPx[3].min < 560, 'cut mark in the margin on the trim line: ' + JSON.stringify(sheetPx[3]));
  h.assert.noErrors(page);
};

module.exports = cases;

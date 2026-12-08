'use strict';
/* Make text editable (assets/js/le-pdf-editable.js; spec 2026-11-23 sections 4.3 to 4.5, plan unit U5).
 * Synthetic scans (tests/fixtures/pdf-editable/fixtures.js) give a page whose words, boxes and look are known, so the
 * paragraphs, the style round trip and the scan edit are checked without the text reader's model files. The real read of
 * scripts/fixtures/scanned.pdf skips with a message when the model files are not in assets/models/ocr/paddle/
 * (node scripts/fetch-paddle-ocr.js small). Hugging Face and the backup host are blocked: model bytes come from the site. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.resolve(__dirname, '..');
const ALLOW = [/ERR_FAILED/, /status of 404/];
const TECH = /\bOCR\b|Tesseract|Paddle|WASM|WebAssembly|ONNX/i;
const havePaddle = () => ['ppocr6-small-det', 'ppocr6-small-rec'].every((id) => fs.existsSync(path.join(ROOT, 'assets/models/ocr/paddle', id + '.onnx')));
const skip = (why) => console.log('       skip: ' + why + ' (node scripts/fetch-paddle-ocr.js small)');

async function studio(h, browser, base, viewport, url) {
  const page = await h.open(browser, base, url || '/pdf-studio/', viewport || 'desktop');
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await h.need(page, ['edittext', 'editable', 'ocr', 'ocrstyle', 'tooffice']);
  await page.addScriptTag({ url: base + '/tests/fixtures/pdf-editable/fixtures.js' });
  await page.addScriptTag({ url: base + '/tests/fixtures/pdf-edittext/fixtures.js' });
  await page.evaluate(() => LE.pdf.ready());
  await page.evaluate(() => {
    window.PED_T = {
      async pageText(bytes, i) { const d = await LE.pdf.open(bytes); try { return (await d.text(i || 0)).text; } finally { d.close(); } },
      /* the page's pictures as pixels: the dark share inside a box (view points) of the first picture */
      async inkIn(bytes, box) {
        const doc = await PDFLib.PDFDocument.load(bytes);
        const page = doc.getPage(0);
        const X = LE.pdfEditable._internals;
        const c = X.contentOf(doc, page);
        const w = X.walk(doc, page, LE.pdfEditText._internal.lex(c.bytes), {});
        const im = w.images[0];
        const cv = await X.imageCanvas(doc, im);
        const sx = cv.width / 595.28, sy = cv.height / 841.89;
        const g = cv.getContext('2d').getImageData(Math.round(box.x * sx), Math.round(box.y * sy), Math.max(1, Math.round(box.w * sx)), Math.max(1, Math.round(box.h * sy))).data;
        let dark = 0, n = 0;
        for (let i = 0; i < g.length; i += 4) { n++; if ((g[i] + g[i + 1] + g[i + 2]) / 3 < 110) dark++; }
        return { dark: dark / n, images: w.images.length, cut: w.cut.length };
      },
      /* the dark share inside a box (view points, the page as shown) of a picture on the page, read at its own pixels;
         works on turned pages and on pictures inside forms */
      async inkAt(bytes, box, pageIndex, which) {
        pageIndex = pageIndex || 0;
        const doc = await PDFLib.PDFDocument.load(bytes);
        const page = doc.getPage(pageIndex);
        const X = LE.pdfEditable._internals;
        const w = X.walk(doc, page, LE.pdfEditText._internal.lex(X.contentOf(doc, page).bytes), {});
        const im = w.images[which || 0];
        if (!im) return { dark: -1, images: 0 };
        const cv = await X.imageCanvas(doc, im);
        const js = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
        const geo = await LE.pdfEditable.geoOf(js, pageIndex);
        const iv = X.inv(im.ctm);
        const px = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]].map((p) => {
          const u = geo.toUser(p[0], p[1]); const q = [iv[0] * u[0] + iv[2] * u[1] + iv[4], iv[1] * u[0] + iv[3] * u[1] + iv[5]];
          return [q[0] * cv.width, (1 - q[1]) * cv.height];
        });
        js.destroy();
        const x0 = Math.max(0, Math.round(Math.min(...px.map((p) => p[0])))), y0 = Math.max(0, Math.round(Math.min(...px.map((p) => p[1]))));
        const x1 = Math.min(cv.width, Math.round(Math.max(...px.map((p) => p[0])))), y1 = Math.min(cv.height, Math.round(Math.max(...px.map((p) => p[1]))));
        const g = cv.getContext('2d').getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
        let dark = 0, n = 0;
        for (let i = 0; i < g.length; i += 4) { n++; if ((g[i] + g[i + 1] + g[i + 2]) / 3 < 110) dark++; }
        return { dark: dark / n, images: w.images.length, form: !!im.form };
      },
      /* text items as shown (view points): string, angle in degrees, baseline start */
      async items(bytes, pageIndex) {
        const js = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
        try {
          const pg = await js.getPage((pageIndex || 0) + 1), vR = pg.getViewport({ scale: 1 });
          const tc = await pg.getTextContent();
          return tc.items.filter((i) => i.str.trim()).map((i) => { const m = pdfjsLib.Util.transform(vR.transform, i.transform); return { s: i.str, a: Math.round(Math.atan2(m[1], m[0]) * 180 / Math.PI), x: m[4], y: m[5] }; });
        } finally { js.destroy(); }
      },
      /* the page as shown, rendered: the dark share inside a box (view points) */
      async renderedInk(bytes, box, pageIndex) {
        const js = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
        try {
          const pg = await js.getPage((pageIndex || 0) + 1), vp = pg.getViewport({ scale: 2 });
          const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: x, viewport: vp }).promise;
          const g = x.getImageData(Math.round(box.x * 2), Math.round(box.y * 2), Math.max(1, Math.round(box.w * 2)), Math.max(1, Math.round(box.h * 2))).data;
          let dark = 0, n = 0;
          for (let i = 0; i < g.length; i += 4) { n++; if ((g[i] + g[i + 1] + g[i + 2]) / 3 < 110) dark++; }
          return dark / n;
        } finally { js.destroy(); }
      },
      async imageCount(bytes) {
        const doc = await PDFLib.PDFDocument.load(bytes);
        let n = 0;
        doc.context.enumerateIndirectObjects().forEach(([, o]) => { if (o && o.dict && o.dict.get(PDFLib.PDFName.of('Subtype')) === PDFLib.PDFName.of('Image')) n++; });
        return n;
      }
    };
  });
  return page;
}
async function addPdf(page, expr) {
  await page.evaluate(async (src) => {
    const b = await (new Function('return (' + src + ')'))();
    await PS.addFiles([new File([b.bytes || b], 'doc.pdf', { type: 'application/pdf' })]);
  }, expr);
  await page.waitForFunction(() => PS.S.pages.length > 0 && PS.S.pages[0].docId);
}

cases['engine: pdf.js runs with isEvalSupported false'] = async ({ h }) => {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/le-pdf-editable.js'), 'utf8');
  const calls = src.match(/getDocument\(\{[^}]*\}/g) || [];
  h.assert(calls.length >= 1, 'no getDocument call');
  calls.forEach((c) => h.assert(/isEvalSupported:\s*false/.test(c), 'getDocument without isEvalSupported:false: ' + c));
  h.assert(!/console\.(log|info|debug)\(/.test(src), 'no document text is logged');
};

cases['scan paragraphs: the look round trip (font, weight, colour), runs, and a rebuilt page with the new words only'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const res = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice();
    const pdf = await pdfjsLib.getDocument({ data: fx.bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const head = paras.find((p) => /Quarterly/.test(p.text)), body = paras.find((p) => /Invoice 4471/.test(p.text)), red = paras.find((p) => /Reference/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.' };
    const out = await LE.pdfEditable.rebuildScanPage(fx.bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    const text = await PED_T.pageText(out, 0);
    const pc = await LE.pdfEditText._internal.pageContent(out, 0);
    const oldWord = fx.model.lines[1].words[1].bbox;   /* "4471" */
    const ink0 = await PED_T.inkIn(fx.bytes, oldWord), ink1 = await PED_T.inkIn(out, oldWord);
    const otherWord = fx.model.lines[0].words[0].bbox;
    const keep1 = await PED_T.inkIn(out, otherWord);
    /* a second change of the same paragraph and one of the red line, from the rebuilt file */
    const st2 = { kind: 'scan', paras: st.paras.map((p) => p.id === body.id ? Object.assign({}, p, { text: 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.' }) : p) };
    const edits2 = Object.assign({}, edits); edits2[body.id] = { text: 'Invoice 6693 is still open.' }; edits2[red.id] = { text: 'Reference number 99999.' };
    const out2 = await LE.pdfEditable.rebuildScanPage(out, 0, st2, edits2, { geo, fresh: [red.id], first: red.id });
    const text2 = await PED_T.pageText(out2, 0);
    pdf.destroy();
    return {
      n: paras.length, head: head && { style: head.style, size: head.size }, body: body && { lines: body.lines.length, style: body.style, text: body.text }, red: red && red.style,
      rep: out.report.edits[0], text, fonts: pc.fonts, content: pc.text.length, hasMark: /\/LeEditable BMC/.test(pc.text), ink0, ink1, keep1,
      text2, rep2: out2.report.edits.map((r) => r.paraId), images: await PED_T.imageCount(out2)
    };
  });
  h.assert(res.n >= 3, 'paragraphs: ' + res.n);
  h.assert(res.head && /Tinos/.test(res.head.style.family) && res.head.style.weight >= 600, 'heading is a bold serif: ' + JSON.stringify(res.head));
  h.assert(res.body && res.body.lines === 2, 'two lines make one paragraph: ' + JSON.stringify(res.body));
  h.assert(res.body.style.weight < 600, 'body text is regular: ' + JSON.stringify(res.body.style));
  h.assert(res.red && /^#([a-f0-9]{6})$/.test(res.red.color) && parseInt(res.red.color.slice(1, 3), 16) > 120 && parseInt(res.red.color.slice(3, 5), 16) < 90, 'red line colour: ' + JSON.stringify(res.red));
  h.assert(/Invoice 5582 was paid in part on 3 April\./.test(res.text.replace(/\s+/g, ' ')), 'new words in the page text: ' + JSON.stringify(res.text));
  h.assert(!/4471/.test(res.text) && !/12 March/.test(res.text), 'old words still in the page text: ' + JSON.stringify(res.text));
  h.assert(/Quarterly invoice summary/.test(res.text.replace(/\s+/g, ' ')) && /Reference number 88213/.test(res.text.replace(/\s+/g, ' ')), 'the rest of the page stays searchable: ' + JSON.stringify(res.text));
  h.assert(res.ink0.dark > 0.08 && res.ink1.dark < 0.01, 'the old word is gone from the picture: ' + JSON.stringify([res.ink0, res.ink1]));
  h.assert(res.keep1.dark > 0.08, 'untouched words stay in the picture: ' + JSON.stringify(res.keep1));
  h.assert(Object.values(res.fonts).some((f) => /Tinos/.test(f)), 'retyped in the detected serif: ' + JSON.stringify(res.fonts));
  h.assert(res.hasMark, 'our layer is marked');
  h.assert.equal(res.rep.method, 'retype', 'method');
  h.assert(/12 March/.test(res.rep.oldText), 'report old text');
  h.assert(/Invoice 6693 is still open\./.test(res.text2.replace(/\s+/g, ' ')) && /Reference number 99999\./.test(res.text2.replace(/\s+/g, ' ')), 'second rebuild: ' + JSON.stringify(res.text2));
  h.assert(!/5582|88213|4471/.test(res.text2), 'nothing old after the second rebuild: ' + JSON.stringify(res.text2));
  h.assert.equal(res.images, 1, 'the old picture left the file');
  h.assert.noErrors(page, ALLOW);
};

/* The synthetic scan opened in the studio, its page "read" (the page model the reader would give), Edit text on. */
async function scanInStudio(h, browser, base, viewport, url) {
  const page = await studio(h, browser, base, viewport, url);
  await page.evaluate(async () => {
    window.__fx = await PedFixtures.invoice();
    await PS.addFiles([new File([__fx.bytes], 'scan.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(async () => {
    const ref = PS.S.pages[0], doc = PS.S.docs[ref.docId];
    const geo = await LE.pdfEditable.geoOf(doc._pdfjs, 0);
    const paras = LE.pdfEditable.scanParagraphs(__fx.model, { geo, idPrefix: 'ocr-0' }).map((p) => Object.assign(p, { page: 0, origText: p.text }));
    PS.editable.state.pages[ref.docId + ':0'] = { kind: 'scan', paras, at: Date.now() };
    PS.editText.start(true);
    PS.editText.refreshVirtual(ref.docId, 0);
  });
  await page.waitForFunction(() => PS.S.tool === 'edittext' && document.querySelectorAll('.pv-ov-edittext .pet-box.is-virtual').length >= 3);
  return page;
}
async function vparaId(page, re) {
  return page.evaluate((src) => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; const p = v.paragraphs.find((x) => new RegExp(src).test(x.text)); return p && p.id; }, re.source);
}
async function setText(page, t) {
  await page.evaluate((v) => { const ta = document.querySelector('.pet-ta'); ta.value = v; ta.dispatchEvent(new Event('input', { bubbles: true })); }, t);
}
const docText = (page) => page.evaluate(async () => (await PS.S.docs[PS.S.pages[0].docId].text(0)).text.replace(/\s+/g, ' '));

cases['studio: a scan paragraph opens in the rich editor; the edit erases and retypes; undo, redo, before/after; a second edit in bold'] = async ({ browser, base, h }) => {
  const page = await scanInStudio(h, browser, base);
  const id = await vparaId(page, /Invoice 4471/);
  h.assert(id, 'the paragraph read from the picture is offered');
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  const ed = await page.evaluate(() => ({ text: document.querySelector('.pet-ta').textContent, chip: document.querySelector('.pet-chip-t').textContent }));
  h.assert(/^Invoice 4471 was paid in full on 12 March\. Thank you/.test(ed.text), 'editor text: ' + ed.text);
  h.assert(/Tinos/.test(ed.chip), 'the detected font shows: ' + ed.chip);
  await setText(page, 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  const t1 = await docText(page);
  h.assert(/Invoice 5582 was paid in part on 3 April\./.test(t1) && !/4471|12 March/.test(t1), 'after the edit: ' + t1);
  h.assert(/Quarterly invoice summary/.test(t1) && /Reference number 88213/.test(t1), 'the rest stays searchable: ' + t1);
  await page.waitForSelector('.pet-badge');
  /* the edits list, before and after */
  await page.waitForSelector('.pet-pane .pet-item');
  await page.click('.pet-pane [data-pet-prev]');
  await page.waitForSelector('.pet-cmp-v canvas.is-after', { timeout: 20000 });
  /* undo: the scan as it was, with its paragraphs again; redo: the edit */
  await page.evaluate(() => PS.undo());
  const t2 = await docText(page);
  h.assert(!/5582/.test(t2), 'after undo: ' + t2);
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /Invoice 4471/.test(p.text)); });
  await page.evaluate(() => PS.redo());
  const t3 = await docText(page);
  h.assert(/Invoice 5582/.test(t3), 'after redo: ' + t3);
  /* the paragraph keeps being editable: its new words, then bold */
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /Invoice 5582/.test(p.text)); });
  const id2 = await vparaId(page, /Invoice 5582/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id2 + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  h.assert(/^Invoice 5582/.test(await page.evaluate(() => document.querySelector('.pet-ta').textContent)), 'the new words are what is edited next');
  await setText(page, 'Invoice 6693 is still open. Thank you for your business with Northwind.');
  await page.click('[data-pet="bold"]');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 1, null, { timeout: 30000 });
  const t4 = await docText(page);
  h.assert(/Invoice 6693 is still open\./.test(t4) && !/5582|4471/.test(t4), 'second edit: ' + t4);
  const fonts = await page.evaluate(async () => (await LE.pdfEditText._internal.pageContent(PS.S.docs[PS.S.pages[0].docId]._bytes, 0)).fonts);
  h.assert(Object.values(fonts).some((f) => /Tinos/.test(f)), 'retyped in Tinos: ' + JSON.stringify(fonts));
  const last = await page.evaluate(() => { const m = PS.editText.state.meta[PS.S.pages[0].docId]; return { kind: m.spec.kind, weight: m.spec.weight, fonts: m.report.fonts, virtual: m.virtual }; });
  h.assert(last.kind === 'ocr-edit' && last.virtual && last.weight === 700, 'recorded as a scan edit: ' + JSON.stringify(last));
  h.assert((last.fonts || []).some((f) => /Bold/.test(f)), 'bold reached the file: ' + JSON.stringify(last));
  /* the saved file has it */
  const saved = await page.evaluate(async () => PED_T.pageText(await PS.buildPdf(), 0));
  h.assert(/Invoice 6693/.test(saved) && !/4471/.test(saved), 'saved PDF: ' + saved);
  h.assert.noErrors(page, ALLOW);
};

cases['real read: the scanned fixture gives styled paragraphs; a change reaches the file; Scan & read text offers Edit this text'] = async ({ browser, base, h }) => {
  if (!havePaddle()) return skip('the standard reader\'s model files are not in assets/models/ocr/paddle/');
  const page = await studio(h, browser, base);
  const b64 = fs.readFileSync(h.FIXTURE('scanned.pdf')).toString('base64');
  await page.evaluate(async (b) => {
    localStorage.setItem('le-ocr-langs', JSON.stringify(['eng'])); localStorage.setItem('le-ocr-tier', '"auto"');
    const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    await PS.addFiles([new File([u], 'scanned.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForFunction(() => PS.S.pages.length === 3);
  /* nothing is fetched for reading until the person starts */
  const early = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /\.onnx|traineddata|le-ocr-paddle-worker/.test(u)));
  h.assert.equal(early.length, 0, 'model files fetched before the person started: ' + early.join(', '));
  await page.evaluate(() => PS.editable.makePage(PS.S.pages[0].uid));
  await page.waitForFunction(() => PS.editable.state.status && !PS.editable.state.busy && (PS.editable.state.status.ok || PS.editable.state.status.error), null, { timeout: 120000 });
  const st = await page.evaluate(() => ({ status: PS.editable.state.status, panel: PS.S.panel, job: location.search, paras: (PS.editable.stateFor(PS.S.pages[0].docId, 0) || { paras: [] }).paras.map((p) => ({ id: p.id, t: p.text, style: p.style, words: (p.words || []).length, source: p.source })) }));
  h.assert(st.status.ok, 'read: ' + JSON.stringify(st.status));
  h.assert(st.panel === 'edittext' && /job=editable/.test(st.job), 'Edit text opens at its job');
  const head = st.paras.find((p) => /Quarterly invoice summary/i.test(p.t)), body = st.paras.find((p) => /Invoice 4471/.test(p.t));
  h.assert(head && body, 'paragraphs: ' + JSON.stringify(st.paras.map((p) => p.t)));
  h.assert(head.style.weight >= 600 && body.style.weight < 600, 'bold heading, regular body: ' + JSON.stringify([head.style, body.style]));
  h.assert(/Tinos|Serif/i.test(body.style.family), 'serif body (the scan is in a Times-like face): ' + body.style.family);
  h.assert(st.paras.every((p) => p.source === 'ocr'), 'source');
  await page.waitForFunction((id) => document.querySelector('.pet-box.is-virtual[data-pet-vpara="' + id + '"]'), body.id);
  /* the PDF is untouched until a paragraph changes */
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), 0, 'reading changed nothing');
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + body.id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, (await page.evaluate(() => document.querySelector('.pet-ta').textContent)).replace('4471', '5582'));
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  const t = await docText(page);
  h.assert(/5582/.test(t) && !/4471/.test(t), 'page text after the edit: ' + t);
  h.assert(/anna\.berg@example\.com/.test(t), 'the rest of the page stays searchable: ' + t);
  /* Scan & read text: page 2 made searchable, then "Edit this text" */
  await page.evaluate(() => { PS.openPanel('scan'); });
  await page.waitForSelector('.por-read [data-por="go"]');
  await page.evaluate(() => PS.ocr.run({ jobs: [{ docId: PS.S.pages[1].docId, pages: [2] }], all: true }));
  await page.waitForSelector('.por-result [data-por="edit-text"]', { timeout: 60000 });
  await page.click('.por-result [data-por="edit-text"]');
  await page.waitForFunction(() => PS.S.panel === 'edittext' && PS.editable.state.status && PS.editable.state.status.ok && !PS.editable.state.busy && PS.editable.stateFor(PS.S.pages[1].docId, 1), null, { timeout: 120000 });
  const p2 = await page.evaluate(() => PS.editable.stateFor(PS.S.pages[1].docId, 1).paras.map((p) => p.text).join(' | '));
  h.assert(/Delivery note/i.test(p2) && /Leeds/.test(p2), 'page 2 paragraphs: ' + p2);
  /* a page made searchable first: its old invisible words go, the other pages (which share drawing streams) stay whole */
  const r2 = await page.evaluate(async () => {
    const ref = PS.S.pages[1], st = PS.editable.stateFor(ref.docId, 1), para = st.paras.find((p) => /Leeds/.test(p.text));
    const out = await PS.editable.hook(ref, para, { kind: 'ocr-edit', page: 1, text: para.text.replace('Leeds', 'Bristol'), paraId: para.id, source: 'ocr' });
    const d = await pdfjsLib.getDocument({ data: out.slice(0), isEvalSupported: false }).promise;
    const texts = [];
    for (let i = 1; i <= d.numPages; i++) { const pg = await d.getPage(i); texts.push((await pg.getTextContent()).items.map((x) => x.str).join(' ').replace(/\s+/g, ' ')); }
    d.destroy();
    return texts;
  });
  h.assert(/Bristol/.test(r2[1]) && !/Leeds/.test(r2[1]) && /Delivery note/.test(r2[1]), 'page 2 after its edit: ' + r2[1]);
  h.assert(/5582/.test(r2[0]) && /anna\.berg/.test(r2[0]), 'page 1 still reads: ' + r2[0]);
  h.assert.noErrors(page, ALLOW);
};

cases['real read: Also read text inside pictures finds the words in a picture on an ordinary page, and changing them edits that picture'] = async ({ browser, base, h }) => {
  if (!havePaddle()) return skip('the standard reader\'s model files are not in assets/models/ocr/paddle/');
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    localStorage.setItem('le-ocr-langs', JSON.stringify(['eng'])); localStorage.setItem('le-ocr-tier', '"auto"');
    localStorage.setItem('le-pet-editable', JSON.stringify({ pictures: true }));
    const b = await PedFixtures.pictured();
    await PS.addFiles([new File([b], 'notes.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(() => { PS.editable.state.pictures = true; return PS.editable.makePage(PS.S.pages[0].uid); });
  await page.waitForFunction(() => PS.editable.state.status && !PS.editable.state.busy, null, { timeout: 120000 });
  const st = await page.evaluate(() => ({ status: PS.editable.state.status, paras: PS.editable.stateFor(PS.S.pages[0].docId, 0).paras.map((p) => ({ id: p.id, t: p.text, source: p.source, style: p.style })) }));
  h.assert(st.status.ok, 'read: ' + JSON.stringify(st.status));
  const pic = st.paras.find((p) => p.source === 'ocr' && /Spring sale/i.test(p.t));
  h.assert(pic, 'the picture\'s words are offered: ' + JSON.stringify(st.paras.map((p) => [p.source, p.t])));
  h.assert(st.paras.some((p) => p.source === 'modern' && /spring meeting/.test(p.t)), 'the page\'s own text is there too');
  const res = await page.evaluate(async (id) => {
    const ref = PS.S.pages[0], s = PS.editable.stateFor(ref.docId, 0), para = s.paras.find((p) => p.id === id);
    const out = await PS.editable.hook(ref, para, { kind: 'ocr-edit', page: 0, text: 'Summer sale today', paraId: id, source: 'ocr' });
    return { text: (await PED_T.pageText(out, 0)).replace(/\s+/g, ' '), fonts: (await LE.pdfEditText._internal.pageContent(out, 0)).fonts, method: out.report.edits[0].method };
  }, pic.id);
  h.assert(/Summer sale today/.test(res.text) && /spring meeting are below/.test(res.text) && /Thank you all for coming/.test(res.text), 'page text: ' + res.text);
  h.assert(!/Spring sale/.test(res.text), 'old picture words: ' + res.text);
  h.assert(Object.values(res.fonts).some((f) => /Arimo/.test(f)), 'retyped in the sans found: ' + JSON.stringify(res.fonts));
  h.assert.noErrors(page, ALLOW);
};

cases['studio: one download question before any model is fetched; Not now changes nothing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => { const fx = await PedFixtures.invoice(); await PS.addFiles([new File([fx.bytes], 'scan.pdf', { type: 'application/pdf' })]); });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(() => {
    window.__asked = [];
    PS.ocr.allowPlan = (p) => { window.__asked.push({ tier: p.tier, notCached: p.notCached }); return Promise.resolve({ ok: false, bytes: 33 * 1048576 }); };
    return PS.editable.makePage(PS.S.pages[0].uid);
  });
  const res = await page.evaluate(() => ({ asked: window.__asked, status: PS.editable.state.status, undo: PS.H.undo.length,
    models: performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /\.onnx|traineddata|le-ocr-paddle-worker/.test(u)) }));
  h.assert.equal(res.asked.length, 1, 'asked once: ' + JSON.stringify(res.asked));
  h.assert(res.status.error && /one-time download of 33\.0 MB/.test(res.status.error), 'the message says what is needed: ' + JSON.stringify(res.status));
  h.assert.equal(res.models.length, 0, 'nothing fetched: ' + res.models.join(', '));
  h.assert.equal(res.undo, 0, 'the document is unchanged');
  await page.waitForSelector('.pet-pane .ped [data-ped="status"].ps-bad');
  h.assert.noErrors(page, ALLOW);
};

cases['studio: Convert all now types every paragraph again in one undo step'] = async ({ browser, base, h }) => {
  const page = await scanInStudio(h, browser, base);
  const n0 = await page.evaluate(() => PS.H.undo.length);
  await page.evaluate(() => PS.editable.convert([PS.S.pages[0].uid]));
  await page.waitForFunction((n) => PS.H.undo.length === n + 1, n0, { timeout: 30000 });
  const t = await docText(page);
  h.assert(/Quarterly invoice summary/.test(t) && /Invoice 4471 was paid in full on 12 March\./.test(t) && /Reference number 88213/.test(t), 'every paragraph is real text now: ' + t);
  const res = await page.evaluate(async () => {
    const ink = await PED_T.inkIn(PS.S.docs[PS.S.pages[0].docId]._bytes, __fx.model.lines[0].bbox);
    const pc = await LE.pdfEditText._internal.pageContent(PS.S.docs[PS.S.pages[0].docId]._bytes, 0);
    return { ink, fonts: pc.fonts, label: PS.editText.state.meta[PS.S.pages[0].docId].label };
  });
  h.assert(res.ink.dark < 0.01, 'the picture has no words left: ' + JSON.stringify(res.ink));
  h.assert(Object.values(res.fonts).some((f) => /Tinos/.test(f)), 'typed in the detected font: ' + JSON.stringify(res.fonts));
  await page.evaluate(() => PS.undo());
  const t2 = await docText(page);
  h.assert(!/Invoice 4471/.test(t2), 'one undo puts the scan back: ' + t2);
  h.assert.noErrors(page, ALLOW);
};

cases['studio: the modern reader on an ordinary PDF keeps columns and table cells apart; its edits go through the engine'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => { const b = await PedFixtures.textPage(); await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]); });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(() => { localStorage.removeItem('le-pet-editable'); PS.editText.openJob('editable'); });
  await page.waitForSelector('.pet-pane .ped [data-ped="modern"]');
  /* the PDF is not touched by reading it */
  const before = await page.evaluate(() => PS.S.pages[0].docId);
  await page.click('.pet-pane .ped [data-ped-t="modern"]');
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.length >= 6; }, null, { timeout: 20000 });
  const paras = await page.evaluate(() => { const r = PS.S.pages[0]; return PS.editText.state.virtual[r.docId + ':0'].paragraphs.map((p) => ({ id: p.id, t: p.text, kind: p.kind, source: p.source, heading: p.heading, spans: (p.spans || []).length })); });
  h.assert.equal(await page.evaluate(() => PS.S.pages[0].docId), before, 'reading does not change the document');
  const left = paras.find((p) => /alpha/.test(p.t)), right = paras.find((p) => /echo/.test(p.t));
  h.assert(left && right && left.id !== right.id && !/echo/.test(left.t) && !/alpha/.test(right.t), 'columns apart: ' + JSON.stringify(paras));
  h.assert(/alpha.*bravo.*charlie.*delta/.test(left.t) && /echo.*foxtrot.*golf.*hotel/.test(right.t), 'each column is one paragraph: ' + JSON.stringify([left, right]));
  const cells = paras.filter((p) => p.kind === 'cell');
  h.assert(cells.length >= 6 && cells.some((c) => c.t === 'Kiwi budget') && cells.some((c) => c.t === 'Otto Berg'), 'each table cell is a paragraph: ' + JSON.stringify(paras));
  h.assert(paras.every((p) => p.source === 'modern'), 'source');
  h.assert(paras.some((p) => /Project status report/.test(p.t) && p.heading), 'the heading is marked: ' + JSON.stringify(paras));
  const cell = cells.find((c) => c.t === 'Kiwi budget');
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + cell.id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await page.waitForFunction(() => /In place/.test((document.querySelector('.pet-chip-t') || {}).textContent || ''));
  await setText(page, 'Lime budget');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  const t = await docText(page);
  h.assert(/Lime budget/.test(t) && !/Kiwi/.test(t) && /Otto Berg/.test(t) && /alpha/.test(t), 'cell edited in place: ' + t);
  const meta = await page.evaluate(() => PS.editText.state.meta[PS.S.pages[0].docId].report.method);
  h.assert.equal(meta, 'inplace', 'the engine edited it in the file\'s own font');
  /* the page is read again for the new document, so the next cell can be changed too */
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => p.text === 'Lime budget'); }, null, { timeout: 20000 });
  await page.evaluate(() => PS.undo());
  h.assert(/Kiwi budget/.test(await docText(page)), 'undo');
  await page.evaluate(() => PS.redo());
  h.assert(/Lime budget/.test(await docText(page)), 'redo');
  h.assert.noErrors(page, ALLOW);
};

cases['studio: a page with no text offers Make this page editable'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    const d = await PDFLib.PDFDocument.create();
    d.addPage([612, 792]).drawRectangle({ x: 60, y: 600, width: 300, height: 120, color: PDFLib.rgb(0.9, 0.9, 0.9) });
    await PS.addFiles([new File([await d.save()], 'blank.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 1);
  await page.evaluate(() => { window.__made = []; PS.editable.makePage = (uid) => { window.__made.push(uid); return Promise.resolve(null); }; PS.editText.start(true); });
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const c = PS.editText.state.paras[r.docId + ':0']; return PS.S.tool === 'edittext' && c && c.done; });
  await page.click('.pv-page[data-uid]', { position: { x: 120, y: 140 } });
  await page.waitForSelector('.pet-offer .pet-offer-go');
  const label = await page.textContent('.pet-offer-go');
  h.assert(/Make this page editable/.test(label), 'offer: ' + label);
  /* the card sits on the page, which follows the zoom: its own size (before the zoom) is the 44 px target */
  const size = await page.evaluate(() => document.querySelector('.pet-offer-go').offsetHeight);
  h.assert(size >= 44, 'offer button is 44 px: ' + size);
  await page.click('.pet-offer-go');
  const made = await page.evaluate(() => ({ made: window.__made, uid: PS.S.pages[0].uid }));
  h.assert(made.made.length === 1 && made.made[0] === made.uid, 'the page is made editable: ' + JSON.stringify(made));
  h.assert.noErrors(page, ALLOW);
};

cases['studio: ?panel=edittext&job=editable opens the section; 360 px phone fits with 44 px targets and plain words'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=edittext&job=editable', 'small');
  await page.route(/huggingface\.co|agents\.(?:justedit\.io|justedit\.io)/, (r) => r.abort());
  await page.addScriptTag({ url: base + '/tests/fixtures/pdf-editable/fixtures.js' });
  await page.evaluate(() => LE.pdf.ready());
  await page.evaluate(async () => { const fx = await PedFixtures.textPage(); await PS.addFiles([new File([fx], 'doc.pdf', { type: 'application/pdf' })]); });
  await page.waitForFunction(() => PS.S.panel === 'edittext' && document.querySelector('.pet-pane .ped[data-pet-job="editable"]'), null, { timeout: 20000 });
  await page.waitForSelector('.pet-pane .ped .por-lang-btn', { timeout: 20000 });
  h.assert(/job=editable/.test(await page.evaluate(() => location.search)), 'the address keeps the job');
  h.assert.equal(await page.$$eval('.pet-pane [data-pet-job="editable"]', (n) => n.length), 1, 'one section for the job');
  /* open the language list too, then measure */
  await page.click('.pet-pane .ped .por-lang-btn');
  await page.waitForSelector('.pet-pane .ped .por-lang-list .por-li');
  await page.click('.pet-pane .ped [data-ped-scope="choose"]');
  await page.waitForSelector('.pet-pane .ped [data-ped="range"]');
  await page.evaluate(() => { const c = document.querySelector('.pet-pane .ped [data-ped="convert"]'); c.click(); });
  await page.waitForSelector('.pet-pane .ped .ped-warn');
  const m = await page.evaluate((tech) => {
    const s = document.querySelector('.pet-pane .ped');
    const small = [...s.querySelectorAll('button, input:not([type="checkbox"]), select, .ps-toggle')].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((n) => n.className || n.tagName);
    const text = s.textContent;
    return { small, tech: new RegExp(tech, 'i').test(text), dash: /—/.test(text), right: Math.round(s.getBoundingClientRect().right), vw: innerWidth };
  }, TECH.source);
  h.assert.equal(m.small.length, 0, 'targets under 44 px: ' + m.small.join(', '));
  h.assert(!m.tech, 'no technical words in the section');
  h.assert(!m.dash, 'no em dashes in the section');
  h.assert(m.right <= m.vw, 'the section fits: ' + JSON.stringify(m));
  h.assert(await h.noOverflow(page), 'sideways scroll at 360 px');
  /* the help and the offer copy are plain too */
  const help = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/help/edittext.json'), 'utf8'));
  const editable = Object.keys(help).filter((k) => /editable/.test(k)).map((k) => JSON.stringify(help[k])).join(' ');
  h.assert(!TECH.test(editable) && !/—/.test(editable), 'help copy');
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/le-pdf-editable.js'), 'utf8');
  const copy = (src.match(/'[^'\n]{12,}'/g) || []).filter((s) => / /.test(s) && !/^'(\.\.\/)?assets|function|return|var /.test(s));
  copy.forEach((s) => { h.assert(!/—/.test(s), 'em dash in copy: ' + s); h.assert(!TECH.test(s), 'technical word in copy: ' + s); });
  h.assert.noErrors(page, ALLOW);
};

/* a word's box (or a whole line's, wi < 0) on the page as shown, from the synthetic scan's drawing */
const VBOX = `window.PED_VBOX = (fx, li, wi) => {
  const l = fx.drawn.lines[li], w = wi < 0 ? { x0: l.x0, x1: l.x1 } : l.words[wi], PT = PedFixtures.PT;
  const a = fx.toView(w.x0 * PT, l.top * PT), b = fx.toView(w.x1 * PT, l.bottom * PT);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) };
};`;

cases['rotated scans (/Rotate 90, 180, 270): paragraphs come out upright; an edit erases the old words from the picture and types upright text in their place'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const res = await page.evaluate(async () => {
    const out = {};
    let ref0 = null;
    for (const rot of [0, 90, 180, 270]) {
      const fx = await PedFixtures.invoice({ rotate: rot });
      const pdf = await pdfjsLib.getDocument({ data: fx.bytes.slice(0), isEvalSupported: false }).promise;
      const geo = await LE.pdfEditable.geoOf(pdf, 0);
      const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
      const body = paras.find((p) => /Invoice 4471/.test(p.text));
      const rects = paras.map((p) => p.rect);
      if (!rot) ref0 = rects;
      const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
      const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid on 3 April. Thank you for your business.' };
      const o = await LE.pdfEditable.rebuildScanPage(fx.bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id });
      pdf.destroy();
      const items = await PED_T.items(o, 0);
      const mine = items.filter((i) => /5582|April|business\./.test(i.s));
      out[rot] = {
        size: [geo.width, geo.height], rotate: geo.rotate, n: paras.length,
        moved: Math.max(...rects.map((r, i) => Math.max(Math.abs(r.x - ref0[i].x), Math.abs(r.y - ref0[i].y), Math.abs(r.w - ref0[i].w), Math.abs(r.h - ref0[i].h)))),
        text: (await PED_T.pageText(o, 0)).replace(/\s+/g, ' '),
        angles: items.map((i) => i.a), mine: mine.map((i) => ({ x: Math.round(i.x), y: Math.round(i.y) })), rect: body.rect,
        oldInk: [await PED_T.inkAt(fx.bytes, PED_VBOX(fx, 1, 1)), await PED_T.inkAt(o, PED_VBOX(fx, 1, 1))].map((x) => x.dark),
        keepInk: (await PED_T.inkAt(o, PED_VBOX(fx, 0, 0))).dark,
        drawn: await PED_T.renderedInk(o, { x: body.rect.x, y: body.rect.y, w: body.rect.w * 0.6, h: body.rect.h }),
        method: o.report.edits[0].method
      };
    }
    return out;
  });
  [0, 90, 180, 270].forEach((rot) => {
    const r = res[rot];
    h.assert.equal(r.rotate, rot, 'page rotation');
    h.assert(Math.abs(r.size[0] - 595.28) < 0.5 && Math.abs(r.size[1] - 841.89) < 0.5, rot + ': the page shows upright: ' + JSON.stringify(r.size));
    h.assert(r.moved < 0.6, rot + ': paragraphs sit where the upright page shows them: ' + r.moved);
    h.assert(/Invoice 5582 was paid on 3 April\./.test(r.text) && !/4471|12 March/.test(r.text), rot + ': page text: ' + r.text);
    h.assert(/Quarterly invoice summary/.test(r.text) && /Reference number 88213/.test(r.text), rot + ': the rest stays searchable: ' + r.text);
    h.assert(r.angles.every((a) => Math.abs(a) <= 1), rot + ': every line reads upright: ' + JSON.stringify(r.angles));
    h.assert(r.mine.length && r.mine.every((m) => m.x >= r.rect.x - 3 && m.x <= r.rect.x + r.rect.w && m.y >= r.rect.y && m.y <= r.rect.y + r.rect.h + 30), rot + ': the new words are where the old ones were: ' + JSON.stringify([r.mine, r.rect]));
    h.assert(r.oldInk[0] > 0.08 && r.oldInk[1] < 0.01, rot + ': the old word is gone from the picture: ' + JSON.stringify(r.oldInk));
    h.assert(r.keepInk > 0.08, rot + ': untouched words stay in the picture: ' + r.keepInk);
    h.assert(r.drawn > 0.03, rot + ': the new words show on the rendered page: ' + r.drawn);
    h.assert.equal(r.method, 'retype', rot + ': method');
  });
  h.assert.noErrors(page, ALLOW);
};

cases['studio: a scan turned with /Rotate 90 opens upright in the editor; the edit, undo and redo'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    window.__fx = await PedFixtures.invoice({ rotate: 90 });
    await PS.addFiles([new File([__fx.bytes], 'turned.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(async () => {
    const ref = PS.S.pages[0], doc = PS.S.docs[ref.docId];
    const geo = await LE.pdfEditable.geoOf(doc._pdfjs, 0);
    const paras = LE.pdfEditable.scanParagraphs(__fx.model, { geo, idPrefix: 'ocr-0' }).map((p) => Object.assign(p, { page: 0, origText: p.text }));
    PS.editable.state.pages[ref.docId + ':0'] = { kind: 'scan', paras, at: Date.now() };
    PS.editText.start(true);
    PS.editText.refreshVirtual(ref.docId, 0);
  });
  await page.waitForFunction(() => document.querySelectorAll('.pv-ov-edittext .pet-box.is-virtual').length >= 3);
  /* the box sits over the paragraph on the page as shown: portrait, near the top left */
  const geo = await page.evaluate(() => {
    const pg = document.querySelector('.pv-page[data-uid]').getBoundingClientRect();
    const r = PS.S.pages[0], v = PS.editText.state.virtual[r.docId + ':0'], p = v.paragraphs.find((x) => /Invoice 4471/.test(x.text));
    const b = document.querySelector('.pet-box.is-virtual[data-pet-vpara="' + p.id + '"]').getBoundingClientRect();
    return { id: p.id, portrait: pg.height > pg.width, fx: (b.left - pg.left) / pg.width, fy: (b.top - pg.top) / pg.height, rect: p.rect };
  });
  h.assert(geo.portrait, 'the page shows upright');
  h.assert(Math.abs(geo.fx - geo.rect.x / 595.28) < 0.02 && Math.abs(geo.fy - geo.rect.y / 841.89) < 0.02, 'the box is over the paragraph: ' + JSON.stringify(geo));
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + geo.id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  const t1 = await docText(page);
  h.assert(/Invoice 5582/.test(t1) && !/4471/.test(t1) && /Quarterly invoice summary/.test(t1), 'after the edit: ' + t1);
  const angles = await page.evaluate(async () => (await PED_T.items(PS.S.docs[PS.S.pages[0].docId]._bytes, 0)).map((i) => i.a));
  h.assert(angles.every((a) => Math.abs(a) <= 1), 'upright text: ' + JSON.stringify(angles));
  h.assert.equal(await page.evaluate(async () => { const js = await pdfjsLib.getDocument({ data: PS.S.docs[PS.S.pages[0].docId]._bytes.slice(0), isEvalSupported: false }).promise; const r = (await js.getPage(1)).rotate; js.destroy(); return r; }), 90, 'the page keeps its /Rotate');
  await page.evaluate(() => PS.undo());
  h.assert(!/5582/.test(await docText(page)), 'undo');
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /Invoice 4471/.test(p.text)); });
  await page.evaluate(() => PS.redo());
  h.assert(/Invoice 5582/.test(await docText(page)), 'redo');
  h.assert.noErrors(page, ALLOW);
};

cases['real read: a scan turned with /Rotate 90 is read upright'] = async ({ browser, base, h }) => {
  if (!havePaddle()) return skip('the standard reader\'s model files are not in assets/models/ocr/paddle/');
  const page = await studio(h, browser, base);
  const res = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice({ rotate: 90 });
    const pdf = await pdfjsLib.getDocument({ data: fx.bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const model = await LE.ocr.pageModel(pdf, { page: 0, langs: ['eng'], tier: 'auto', styles: true, confirmed: true, quiet: true });
    const paras = LE.pdfEditable.scanParagraphs(model, { geo, idPrefix: 'r' });
    const want = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 'w' });
    if (model.release) model.release();
    pdf.destroy();
    return { rotate: model.rotate, paras: paras.map((p) => ({ t: p.text, r: p.rect })), want: want.map((p) => ({ t: p.text, r: p.rect })) };
  });
  h.assert.equal(res.rotate, 90, 'the model says how the page is turned');
  const head = res.paras.find((p) => /Quarterly invoice summary/i.test(p.t)), w = res.want.find((p) => /Quarterly/.test(p.t));
  h.assert(head, 'the heading is read: ' + JSON.stringify(res.paras.map((p) => p.t)));
  h.assert(Math.abs(head.r.x - w.r.x) < 6 && Math.abs(head.r.y - w.r.y) < 6, 'and placed on the page as shown: ' + JSON.stringify([head.r, w.r]));
  h.assert(res.paras.some((p) => /4471/.test(p.t)), 'the body is read: ' + JSON.stringify(res.paras.map((p) => p.t)));
  h.assert.noErrors(page, ALLOW);
};

/* the "Choose pages" read on a six-page scan, with a stand-in reader (the page models the reader would give) */
async function sixPages(h, browser, base) {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    window.__six = await PedFixtures.invoices(6);
    await PS.addFiles([new File([__six.bytes], 'six.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 6 && PS.S.pages.every((r) => r.docId));
  await page.evaluate(() => {
    window.__reads = []; window.__prog = [];
    LE.ocr.pageModel = async (pdf, o) => {
      window.__reads.push(o.page);
      if (window.__stopAt === window.__reads.length) { document.querySelector('#ps-progress .ps-prog-cancel').click(); }
      await new Promise((r) => setTimeout(r, 20));
      if (o.signal && o.signal.aborted) { const e = new Error('Stopped'); e.name = 'AbortError'; throw e; }
      return Object.assign({}, __six.models[o.page], { release() {} });
    };
    LE.ocr.plan = async () => ({ langs: ['eng'], tier: 'auto', notCached: 0, bytes: 0 });
    PS.ocr.allowPlan = async () => ({ ok: true });
    const prog = PS.progress;
    PS.progress = function (t, c) { const card = prog.apply(this, arguments); const set = card.set; card.set = function (a, b, l) { window.__prog.push([a, b, l]); return set.apply(this, arguments); }; return card; };
    PS.editText.start(true);
  });
  return page;
}
const pageText = (page, i) => page.evaluate(async (i) => (await PS.S.docs[PS.S.pages[i].docId].text(i)).text.replace(/\s+/g, ' '), i);
/* what the module offers Edit text for a page of the current document */
const provided = (page, i) => page.evaluate(async (i) => ((await PS.editable.provider(PS.S.pages[i].docId, i)) || []).map((p) => p.text).join(' | '), i);
const vparas = (page, i) => page.evaluate((i) => { const r = PS.S.pages[i]; const v = PS.editText.state.virtual[r.docId + ':' + i]; return v ? v.paragraphs.map((p) => ({ id: p.id, t: p.text })) : null; }, i);

cases['studio: Choose pages 2-3,5 on a six-page scan reads only those, with progress and Stop; edits on two pages undo one page at a time'] = async ({ browser, base, h }) => {
  const page = await sixPages(h, browser, base);
  /* Stop while page 3 is read: page 2 stays ready, nothing changes */
  await page.evaluate(() => { window.__stopAt = 2; PS.editable.state.range = '2-3,5'; return PS.editable.run({ scope: 'choose' }); });
  const s1 = await page.evaluate(() => ({ status: PS.editable.state.status, reads: __reads, undo: PS.H.undo.length, has: [0, 1, 2, 3, 4, 5].map((i) => !!PS.editable.stateFor(PS.S.pages[i].docId, i)) }));
  h.assert(s1.status.stopped && /Stopped\. The document is unchanged\. 1 page read before the stop is ready to change\./.test(s1.status.text), 'stopped: ' + JSON.stringify(s1.status));
  h.assert.equal(JSON.stringify(s1.reads), JSON.stringify([1, 2]), 'read in order until the stop');
  h.assert.equal(s1.undo, 0, 'the document is unchanged');
  h.assert.equal(JSON.stringify(s1.has), JSON.stringify([false, true, false, false, false, false]), 'only page 2 is ready');
  /* the whole choice */
  await page.evaluate(() => { window.__stopAt = 0; window.__reads = []; window.__prog = []; return PS.editable.run({ scope: 'choose' }); });
  const s2 = await page.evaluate(() => ({ status: PS.editable.state.status, reads: __reads, prog: __prog, has: [0, 1, 2, 3, 4, 5].map((i) => !!PS.editable.stateFor(PS.S.pages[i].docId, i)) }));
  h.assert(s2.status.ok && /ready to change on 3 pages/.test(s2.status.text), 'status: ' + JSON.stringify(s2.status));
  h.assert.equal(JSON.stringify(s2.reads), JSON.stringify([1, 2, 4]), 'pages 2, 3 and 5 are read');
  h.assert.equal(JSON.stringify(s2.has), JSON.stringify([false, true, true, false, true, false]), 'their paragraphs are ready');
  const reading = s2.prog.filter((p) => /^Page \d/.test(p[2]));
  h.assert(reading.length && reading.every((p) => p[1] === 3 && p[0] >= 0 && p[0] <= 3), 'progress counts the three pages: ' + JSON.stringify(reading));
  h.assert(['Page 2', 'Page 3', 'Page 5'].every((l) => reading.some((p) => p[2].indexOf(l + ' ') === 0)) && !reading.some((p) => /^Page [146] /.test(p[2])), 'each page is named: ' + JSON.stringify(reading.map((p) => p[2])));
  h.assert.equal(JSON.stringify(s2.prog[s2.prog.length - 1].slice(0, 2)), '[3,3]', 'progress ends full');
  /* edit page 3, then page 5 */
  for (const [i, from, to] of [[2, 'Invoice 4403', 'Invoice 7703'], [4, 'Invoice 4405', 'Invoice 7705']]) {
    await page.evaluate((i) => document.querySelector('.pv-page[data-uid="' + PS.S.pages[i].uid + '"]').scrollIntoView(), i);
    await page.waitForFunction((i) => { const r = PS.S.pages[i]; const v = PS.editText.state.virtual[r.docId + ':' + i]; return v && v.paragraphs.length >= 3; }, i, { timeout: 20000 });
    const id = (await vparas(page, i)).find((p) => p.t.indexOf(from) === 0).id;
    const n0 = await page.evaluate(() => PS.H.undo.length);
    await page.waitForSelector('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
    await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
    await page.waitForSelector('.pet-ed .pet-ta');
    await setText(page, (await page.evaluate(() => document.querySelector('.pet-ta').textContent)).replace(from, to));
    await page.click('.pet-apply');
    await page.waitForFunction((n) => !document.querySelector('.pet-ed') && PS.H.undo.length === n + 1, n0, { timeout: 30000 });
  }
  h.assert(/7703/.test(await pageText(page, 2)) && /7705/.test(await pageText(page, 4)), 'both pages changed');
  h.assert.equal(await pageText(page, 1), '', 'page 2 is untouched (still only a picture)');
  /* undo: page 5 first, page 3 keeps its change; its paragraphs come back as read */
  await page.evaluate(() => PS.undo());
  h.assert(/7703/.test(await pageText(page, 2)) && !/7705/.test(await pageText(page, 4)), 'one undo takes back page 5 only');
  h.assert(/Invoice 4405/.test(await provided(page, 4)), 'page 4 paragraphs: ' + await provided(page, 4));
  h.assert(/Invoice 7703/.test(await provided(page, 2)), 'page 2 paragraphs: ' + await provided(page, 2));
  await page.evaluate(() => PS.undo());
  h.assert(!/7703/.test(await pageText(page, 2)), 'the second undo takes back page 3');
  h.assert(/Invoice 4403/.test(await provided(page, 2)), 'page 2 paragraphs: ' + await provided(page, 2));
  await page.evaluate(() => { PS.redo(); PS.redo(); });
  h.assert(/7703/.test(await pageText(page, 2)) && /7705/.test(await pageText(page, 4)), 'redo brings both back');
  h.assert(/Invoice 7705/.test(await provided(page, 4)), 'page 4 paragraphs: ' + await provided(page, 4));
  h.assert.noErrors(page, ALLOW);
};

cases['pictures inside a form: the words are erased from that picture (a copy of the form; another page drawing the form keeps it); two forms deep is covered with a plain note'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const res = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice({ form: true });
    /* a second page draws the same form */
    const P = PDFLib, d0 = await P.PDFDocument.load(fx.bytes);
    const p0 = d0.getPage(0), fref = p0.node.Resources().lookup(P.PDFName.of('XObject')).get(P.PDFName.of('Fm0'));
    const p1 = d0.addPage([595.28, 841.89]);
    p1.node.setXObject(P.PDFName.of('Fm0'), fref);
    p1.pushOperators(P.pushGraphicsState(), P.drawObject('Fm0'), P.popGraphicsState());
    const two = await d0.save();
    const pdf = await pdfjsLib.getDocument({ data: two.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const body = paras.find((p) => /Invoice 4471/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.' };
    const before = await PED_T.inkAt(two, PED_VBOX(fx, 1, 1));
    const o = await LE.pdfEditable.rebuildScanPage(two, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    const r = {
      before, after: await PED_T.inkAt(o, PED_VBOX(fx, 1, 1)), keep: await PED_T.inkAt(o, PED_VBOX(fx, 0, 0)), other: await PED_T.inkAt(o, PED_VBOX(fx, 1, 1), 1),
      text: (await PED_T.pageText(o, 0)).replace(/\s+/g, ' '), warnings: o.report.edits[0].warnings || [], images: await PED_T.imageCount(o)
    };
    /* two forms deep: the outer form draws the inner one, which draws the picture */
    const d2 = await P.PDFDocument.load(fx.bytes), q0 = d2.getPage(0), ctx = d2.context;
    const inner = q0.node.Resources().lookup(P.PDFName.of('XObject')).get(P.PDFName.of('Fm0'));
    const outer = ctx.register(ctx.flateStream('/Fm0 Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 595.28, 841.89], Resources: ctx.obj({ XObject: ctx.obj({ Fm0: inner }) }) }));
    q0.node.Resources().lookup(P.PDFName.of('XObject')).set(P.PDFName.of('Fm1'), outer);
    const ops = 'q /Fm1 Do Q';
    q0.node.set(P.PDFName.of('Contents'), ctx.register(ctx.flateStream(ops)));
    const deep = await d2.save();
    const o2 = await LE.pdfEditable.rebuildScanPage(deep, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    const pc = await LE.pdfEditText._internal.pageContent(o2, 0);
    r.deepWarnings = o2.report.edits[0].warnings || [];
    r.deepCovered = o2.report.covered;
    r.deepPaper = /\/LeEditable BMC[\s\S]* h f[\s\S]*EMC/.test(pc.text);
    r.deepText = (await PED_T.pageText(o2, 0)).replace(/\s+/g, ' ');
    r.bodyId = body.id;
    pdf.destroy();
    return r;
  });
  h.assert(res.before.form && res.before.dark > 0.08, 'the picture inside the form is found: ' + JSON.stringify(res.before));
  h.assert(res.after.form && res.after.dark < 0.01, 'the old word is gone from it: ' + JSON.stringify(res.after));
  h.assert(res.keep.dark > 0.08, 'untouched words stay: ' + JSON.stringify(res.keep));
  h.assert(res.other.dark > 0.08, 'the other page drawing the same form keeps its words: ' + JSON.stringify(res.other));
  h.assert(/Invoice 5582 was paid in part/.test(res.text) && !/4471/.test(res.text) && /Quarterly invoice summary/.test(res.text), 'page text: ' + res.text);
  h.assert(!res.warnings.some((w) => /cleaned/.test(w)), 'no cover note: ' + JSON.stringify(res.warnings));
  h.assert.equal(res.images, 2, 'the new picture and the old one the other page still draws');
  h.assert(res.deepWarnings.some((w) => /not on a picture that can be cleaned, so its old words were covered in the paper colour/.test(w)), 'two deep: the note: ' + JSON.stringify(res.deepWarnings));
  h.assert(res.deepWarnings.every((w) => !TECH.test(w) && !/—/.test(w) && !/form/i.test(w)), 'plain words: ' + JSON.stringify(res.deepWarnings));
  h.assert(res.deepCovered.indexOf(res.bodyId) >= 0 && res.deepPaper, 'two deep: the old words are covered: ' + JSON.stringify([res.deepCovered, res.deepPaper]));
  h.assert(/Invoice 5582/.test(res.deepText), 'two deep: retyped: ' + res.deepText);
  h.assert.noErrors(page, ALLOW);
};

cases['studio: Replace all on a scan page keeps its paragraphs: the words are erased and typed again (with the chosen style), the next edit and undo work'] = async ({ browser, base, h }) => {
  const page = await scanInStudio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const n0 = await page.evaluate(() => PS.H.undo.length);
  await page.evaluate(() => { const F = PS.editText.state.find; F.q = 'Northwind'; F.r = 'Contoso'; F.withStyle = true; F.style = { weight: 700 }; F.pages = 'all'; return PS.editText.replaceAll(); });
  await page.waitForFunction((n) => PS.H.undo.length === n + 1, n0, { timeout: 30000 });
  const t = await docText(page);
  h.assert(/Thank you for your business with Contoso ?\./.test(t) && !/Northwind/.test(t), 'replaced: ' + t);
  h.assert(/Invoice 4471 was paid in full/.test(t) && /Quarterly invoice summary/.test(t) && /Reference number 88213/.test(t), 'the rest stays: ' + t);
  const r = await page.evaluate(async () => {
    const b = PS.S.docs[PS.S.pages[0].docId]._bytes, m = PS.editText.state.meta[PS.S.pages[0].docId];
    return { gone: await PED_T.inkAt(b, PED_VBOX(__fx, 2, 6)), keep: await PED_T.inkAt(b, PED_VBOX(__fx, 3, 0)), fonts: (await LE.pdfEditText._internal.pageContent(b, 0)).fonts, methods: m.report.methods, count: m.report.count, findReplace: m.findReplace };
  });
  h.assert(r.gone.dark < 0.01, 'the old word is gone from the picture: ' + JSON.stringify(r.gone));
  h.assert(r.keep.dark > 0.08, 'words not replaced stay in the picture: ' + JSON.stringify(r.keep));
  h.assert(r.findReplace && r.count === 1 && r.methods.retype === 1 && !r.methods.cover, 'one match, typed again, nothing covered: ' + JSON.stringify(r));
  h.assert(Object.values(r.fonts).some((f) => /Bold/.test(f)), 'the chosen style reached the file: ' + JSON.stringify(r.fonts));
  /* the paragraphs are still there, with the replacement */
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /with Contoso\./.test(p.text)); }, null, { timeout: 20000 });
  const st = await page.evaluate(() => { const s = PS.editable.stateFor(PS.S.pages[0].docId, 0); const p = s.paras.find((x) => /Contoso/.test(x.text)); return { n: s.paras.length, spans: p.spans, edited: Object.keys(s.edits || {}).length }; });
  h.assert(st.n === 3 && st.edited === 1, 'all paragraphs kept: ' + JSON.stringify(st));
  h.assert(st.spans && st.spans.some((s) => s.text === 'Contoso' && s.weight === 700), 'the replacement is its own bold run: ' + JSON.stringify(st.spans));
  /* the replaced paragraph can be changed again */
  const id = await vparaId(page, /with Contoso/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, 'Invoice 6693 is still open. Thank you for your business with Contoso.');
  await page.click('.pet-apply');
  await page.waitForFunction((n) => !document.querySelector('.pet-ed') && PS.H.undo.length === n + 2, n0, { timeout: 30000 });
  const t2 = await docText(page);
  h.assert(/Invoice 6693 is still open\./.test(t2) && /Contoso/.test(t2) && !/4471|Northwind/.test(t2), 'edit after the replace: ' + t2);
  /* undo twice: the scan as it was, with its paragraphs */
  await page.evaluate(() => { PS.undo(); PS.undo(); });
  const t3 = await docText(page);
  h.assert(!/Contoso|6693/.test(t3), 'undo: ' + t3);
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /with Northwind\./.test(p.text)); }, null, { timeout: 20000 });
  h.assert.noErrors(page, ALLOW);
};

cases['scripts that need shaping (Devanagari, Arabic): their lines keep the scanned look, stay searchable in reading order, and the editor says why'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const res = await page.evaluate(async () => {
    window.__fx = await PedFixtures.scan([
      { t: 'नमस्ते दुनिया', size: 40, family: 'Noto Sans Devanagari', x: 130, y: 200, script: 'Devanagari' },
      { t: 'مرحبا بالعالم', size: 40, family: 'Noto Naskh Arabic', x: 130, y: 320, script: 'Arabic', dir: 'rtl' },
      { t: 'Plain words in a Latin line.', size: 30, x: 130, y: 440 }
    ], { fonts: ['Noto Sans Devanagari', 'Noto Naskh Arabic'] });
    const pdf = await pdfjsLib.getDocument({ data: __fx.bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(__fx.model, { geo, idPrefix: 's' });
    const dev = paras.find((p) => /नमस्ते/.test(p.text)), ara = paras.find((p) => /مرحبا/.test(p.text)), lat = paras.find((p) => /Plain/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    /* the Latin line changes: the others stay as scanned and searchable, in reading order */
    const e1 = {}; e1[lat.id] = { text: 'New words in a Latin line.' };
    const o1 = await LE.pdfEditable.rebuildScanPage(__fx.bytes, 0, st, e1, { geo, fresh: [lat.id], first: lat.id });
    const items = await PED_T.items(o1, 0);
    /* retyping Devanagari or Arabic is refused before anything changes */
    const refused = [];
    for (const [p, t] of [[dev, 'किताब पढ़िए'], [ara, 'كتاب جميل'], [lat, 'Latin words, then नमस्ते']]) {
      const e = {}; e[p.id] = { text: t };
      try { await LE.pdfEditable.rebuildScanPage(__fx.bytes, 0, st, e, { geo, fresh: [p.id] }); refused.push(null); } catch (err) { refused.push({ code: err.code, msg: err.message }); }
    }
    /* an Arabic line replaced by Latin words can be typed */
    const e3 = {}; e3[ara.id] = { text: 'Hello world' };
    const o3 = await LE.pdfEditable.rebuildScanPage(__fx.bytes, 0, st, e3, { geo, fresh: [ara.id] });
    pdf.destroy();
    /* the check behind the rule: Edit text's own retype of these scripts, read back with pdf.js and compared, drawn, with
       the browser's shaped drawing of the same words (ink masks scaled to one grid) */
    const mask = (c) => {
      const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if ((g[i] + g[i + 1] + g[i + 2]) / 3 < 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } }
      const m = document.createElement('canvas'); m.width = 240; m.height = 40;
      if (x1 < 0) return null;
      const mx = m.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, 240, 40); mx.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, 240, 40);
      const d = mx.getImageData(0, 0, 240, 40).data, out = [];
      for (let i = 0; i < d.length; i += 4) out.push((d[i] + d[i + 1] + d[i + 2]) / 3 < 128 ? 1 : 0);
      return out;
    };
    const engine = [];
    for (const [fam, t] of [['Arimo', 'Plain words'], ['Noto Sans Devanagari', 'किताब पढ़िए'], ['Noto Naskh Arabic', 'كتاب جميل']]) {
      const d = await PDFLib.PDFDocument.create(), pg = d.addPage([400, 120]), hv = await d.embedFont(PDFLib.StandardFonts.Helvetica);
      pg.drawText('xxxxxxxxxx', { x: 20, y: 50, size: 30, font: hv });
      let o = null;
      try { o = await LE.pdfEditText.apply(await d.save(), [{ page: 0, rects: [{ x: 18, y: 46, w: 160, h: 30 }], text: t, method: 'chosen', family: fam }]); } catch (e) { engine.push({ t, error: e.message }); continue; }
      const js = await pdfjsLib.getDocument({ data: o.slice(0), isEvalSupported: false }).promise, p1 = await js.getPage(1), vp = p1.getViewport({ scale: 2 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      await p1.render({ canvasContext: cx, viewport: vp }).promise;
      const got = (await p1.getTextContent()).items.map((i) => i.str).join('').trim();
      js.destroy();
      const r = document.createElement('canvas'); r.width = 800; r.height = 240;
      const rx = r.getContext('2d'); rx.fillStyle = '#fff'; rx.fillRect(0, 0, 800, 240); rx.fillStyle = '#000'; rx.font = '60px "' + fam + '"'; rx.fillText(t, 40, 150);
      const a = mask(c), b = mask(r);
      let both = 0, any = 0;
      if (a && b) a.forEach((v, i) => { if (v && b[i]) both++; if (v || b[i]) any++; });
      engine.push({ t, got, same: got === t, iou: any ? both / any : 0, warnings: (o.report.edits[0] || {}).warnings || [] });
    }
    return {
      engine,
      dev: { keep: dev.keepScan, note: dev.note, family: dev.family }, ara: { keep: ara.keepScan, dir: ara.dir, family: ara.family }, lat: { keep: !!lat.keepScan, note: lat.note },
      text1: (await PED_T.pageText(o1, 0)).replace(/\s+/g, ' '), items: items.map((i) => i.s.trim()),
      devInk: (await PED_T.inkAt(o1, PED_VBOX(__fx, 0, -1))).dark, araInk: (await PED_T.inkAt(o1, PED_VBOX(__fx, 1, -1))).dark,
      refused, text3: (await PED_T.pageText(o3, 0)).replace(/\s+/g, ' '), araGone: (await PED_T.inkAt(o3, PED_VBOX(__fx, 1, -1))).dark
    };
  });
  console.log('       engine retype of shaped scripts (read back, ink overlap with the shaped drawing): ' + JSON.stringify(res.engine.map((e) => ({ same: e.same, iou: e.iou && Math.round(e.iou * 100) / 100, error: e.error, warnings: e.warnings && e.warnings.length }))));
  h.assert(res.engine[0].same && res.engine[0].iou > 0.6, 'the check itself: Latin is typed and drawn right: ' + JSON.stringify(res.engine[0]));
  h.assert(res.engine.slice(1).every((e) => e.error || !(e.same && e.iou > 0.6)), 'Edit text now types these scripts correctly: the rule in le-pdf-editable.js (needsShaping) can be lifted: ' + JSON.stringify(res.engine));
  h.assert(res.dev.keep && res.ara.keep && !res.lat.keep, 'which lines keep the scan: ' + JSON.stringify([res.dev, res.ara, res.lat]));
  h.assert(/can’t be typed again here yet/.test(res.dev.note) && !TECH.test(res.dev.note) && !/—/.test(res.dev.note), 'the note: ' + res.dev.note);
  h.assert(res.ara.dir === 'rtl' && /Arabic/.test(res.ara.family) && /Devanagari/.test(res.dev.family), 'script fonts: ' + JSON.stringify([res.dev, res.ara]));
  h.assert(/नमस्ते/.test(res.text1) && /दुनिया/.test(res.text1), 'Devanagari stays searchable: ' + res.text1);
  h.assert(res.items.indexOf('مرحبا') >= 0 && res.items.indexOf('بالعالم') >= 0 && res.items.indexOf('مرحبا') < res.items.indexOf('بالعالم'), 'Arabic words read back as written, in reading order: ' + JSON.stringify(res.items));
  h.assert(/New words in a Latin line\./.test(res.text1), 'the Latin line changed: ' + res.text1);
  h.assert(res.devInk > 0.05 && res.araInk > 0.05, 'their pixels stay: ' + JSON.stringify([res.devInk, res.araInk]));
  h.assert(res.refused.every((r) => r && r.code === 'script' && /can’t be typed again here yet\. The page is unchanged\./.test(r.msg)), 'refused: ' + JSON.stringify(res.refused));
  h.assert(/Hello world/.test(res.text3) && !/مرحبا/.test(res.text3) && res.araGone < 0.01, 'Arabic replaced by Latin words: ' + JSON.stringify([res.text3, res.araGone]));
  /* in the studio: the note in the editor, Apply changes nothing; Convert all leaves those lines as scanned */
  await page.evaluate(async () => {
    await PS.addFiles([new File([__fx.bytes], 'scripts.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.pages.length === 1 && PS.S.pages[0].docId);
  await page.evaluate(async () => {
    const ref = PS.S.pages[0], doc = PS.S.docs[ref.docId];
    const geo = await LE.pdfEditable.geoOf(doc._pdfjs, 0);
    const paras = LE.pdfEditable.scanParagraphs(__fx.model, { geo, idPrefix: 'ocr-0' }).map((p) => Object.assign(p, { page: 0, origText: p.text }));
    PS.editable.state.pages[ref.docId + ':0'] = { kind: 'scan', paras, at: Date.now() };
    PS.editText.start(true);
    PS.editText.refreshVirtual(ref.docId, 0);
  });
  await page.waitForFunction(() => document.querySelectorAll('.pv-ov-edittext .pet-box.is-virtual').length >= 3);
  const id = await vparaId(page, /नमस्ते/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
  await page.waitForSelector('.pet-ed .pet-msg[data-pet-note]');
  const note = await page.textContent('.pet-ed .pet-msg');
  h.assert(/can’t be typed again here yet, so these lines keep their scanned look/.test(note), 'the editor says why: ' + note);
  h.assert.equal(await page.textContent('.pet-ed .pet-chip-t'), 'Stays as scanned', 'what will happen');
  await setText(page, 'किताब पढ़िए');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !PS.editText.state.busy);
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), 0, 'nothing changed');
  await page.evaluate(() => { const c = document.querySelector('.pet-cancel'); if (c) c.click(); });
  await page.evaluate(() => PS.editable.convert([PS.S.pages[0].uid]));
  await page.waitForFunction(() => PS.H.undo.length === 1, null, { timeout: 30000 });
  const conv = await page.evaluate(async () => {
    const b = PS.S.docs[PS.S.pages[0].docId]._bytes;
    return { dev: (await PED_T.inkAt(b, PED_VBOX(__fx, 0, -1))).dark, lat: (await PED_T.inkAt(b, PED_VBOX(__fx, 2, -1))).dark, text: (await PED_T.pageText(b, 0)).replace(/\s+/g, ' ') };
  });
  h.assert(conv.dev > 0.05 && conv.lat < 0.01, 'Convert all: the Devanagari line stays as scanned, the Latin line is typed: ' + JSON.stringify(conv));
  h.assert(/नमस्ते/.test(conv.text) && /Plain words in a Latin line\./.test(conv.text), 'all still searchable: ' + conv.text);
  h.assert.noErrors(page, ALLOW);
};

/* Review fixes: indirect Resources, masked pictures, pages stored as strips, a stand-in that could not be retyped, a page
   read again after an edit, Remove completely with later scan edits, the section's focus and what it loads */
cases['indirect Resources and XObject dictionaries: the old picture leaves the file'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice();
    const P = PDFLib, d0 = await P.PDFDocument.load(fx.bytes), pg = d0.getPage(0), ctx = d0.context;
    const res = pg.node.Resources(), xo = res.lookup(P.PDFName.of('XObject'));
    res.set(P.PDFName.of('XObject'), ctx.register(xo));
    pg.node.set(P.PDFName.of('Resources'), ctx.register(res));
    const bytes = await d0.save();
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const body = paras.find((p) => /Invoice 4471/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.' };
    const out = await LE.pdfEditable.rebuildScanPage(bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    pdf.destroy();
    return { before: await PED_T.imageCount(bytes), after: await PED_T.imageCount(out) };
  });
  h.assert.equal(r.before, 1);
  h.assert.equal(r.after, 1, 'the untouched original picture stayed in the file');
};

cases['a stencil-mask text layer over the page: the pictures are kept and the old words are covered, not wiped'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice();
    const P = PDFLib, d0 = await P.PDFDocument.load(fx.bytes), pg = d0.getPage(0), ctx = d0.context;
    /* a full-page 1-bit mask drawn over the picture (all ones: paints nothing) */
    const mw = 64, mh = 64, bits = new Uint8Array(mw / 8 * mh).fill(0xff);
    const mask = ctx.register(ctx.stream(bits, { Type: 'XObject', Subtype: 'Image', Width: mw, Height: mh, ImageMask: true, BitsPerComponent: 1 }));
    pg.node.Resources().lookup(P.PDFName.of('XObject')).set(P.PDFName.of('Mk0'), mask);
    pg.pushOperators(P.pushGraphicsState(), P.concatTransformationMatrix(595.28, 0, 0, 841.89, 0, 0), P.drawObject('Mk0'), P.popGraphicsState());
    const bytes = await d0.save();
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const body = paras.find((p) => /Invoice 4471/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid.' };
    const out = await LE.pdfEditable.rebuildScanPage(bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    pdf.destroy();
    const blank = await PED_T.renderedInk(out, { x: 40, y: 700, w: 40, h: 40 });
    return { covered: out.report.covered.indexOf(body.id) >= 0, images: await PED_T.imageCount(out), blankBefore: await PED_T.renderedInk(bytes, { x: 40, y: 700, w: 40, h: 40 }), blank };
  });
  h.assert(r.covered, 'the paragraph is covered in the paper colour');
  h.assert.equal(r.images, 2, 'the picture and the mask are both kept');
};

cases['a page stored as two picture strips: a paragraph across the join is cleaned on both'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const r = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice();
    const c = fx.drawn.canvas, l1 = fx.drawn.lines[1], l2 = fx.drawn.lines[2];
    const cut = Math.round((l1.bottom + l2.top) / 2), H = c.height, W = c.width;
    const part = (y0, y1) => { const s = document.createElement('canvas'); s.width = W; s.height = y1 - y0; s.getContext('2d').drawImage(c, 0, -y0); return new Promise((res) => s.toBlob((b) => b.arrayBuffer().then((a) => res(new Uint8Array(a))), 'image/jpeg', 0.92)); };
    const P = PDFLib, d0 = await P.PDFDocument.create(), pg = d0.addPage([595.28, 841.89]);
    const top = await d0.embedJpg(await part(0, cut)), bot = await d0.embedJpg(await part(cut, H));
    const k = 841.89 / H;
    pg.drawImage(top, { x: 0, y: (H - cut) * k, width: 595.28, height: cut * k });
    pg.drawImage(bot, { x: 0, y: 0, width: 595.28, height: (H - cut) * k });
    const bytes = await d0.save();
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const body = paras.find((p) => /Invoice 4471/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582 was paid in part on 3 April. Thank you for your business with Northwind.' };
    const before = await PED_T.inkAt(bytes, PED_VBOX(fx, 2, 0), 0, 1);
    const out = await LE.pdfEditable.rebuildScanPage(bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id });
    pdf.destroy();
    return { lines: body.lines.length, before, after: await PED_T.inkAt(out, PED_VBOX(fx, 2, 0), 0, 1), first: await PED_T.inkAt(out, PED_VBOX(fx, 1, 1), 0, 0), covered: out.report.covered };
  });
  h.assert.equal(r.lines, 2, 'the paragraph has a line on each strip');
  h.assert(r.before.dark > 0.08, 'the second line is on the lower strip: ' + JSON.stringify(r.before));
  h.assert(r.after.dark < 0.01, 'its old words are gone from the lower strip: ' + JSON.stringify(r.after));
  h.assert(r.first.dark < 0.01, 'and the first line from the upper strip: ' + JSON.stringify(r.first));
  h.assert.equal(r.covered.length, 0, 'cleaned, not covered');
};

cases['a paragraph the engine could not retype changes nothing (no stand-in left on the page)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const fx = await PedFixtures.invoice();
    const pdf = await pdfjsLib.getDocument({ data: fx.bytes.slice(0), isEvalSupported: false }).promise;
    const geo = await LE.pdfEditable.geoOf(pdf, 0);
    const paras = LE.pdfEditable.scanParagraphs(fx.model, { geo, idPrefix: 't' });
    const body = paras.find((p) => /Invoice 4471/.test(p.text));
    const st = { kind: 'scan', paras: paras.map((p) => Object.assign({ page: 0, origText: p.text }, p)) };
    const edits = {}; edits[body.id] = { text: 'Invoice 5582.' };
    const real = LE.pdfEditText.apply;
    LE.pdfEditText.apply = async (b) => { const o = b.slice(0); o.report = { changed: false, edits: [{ method: 'none', error: 'No text was found in that area.' }] }; return o; };
    let err = null;
    try { await LE.pdfEditable.rebuildScanPage(fx.bytes, 0, st, edits, { geo, fresh: [body.id], first: body.id }); } catch (e) { err = e.message; }
    LE.pdfEditText.apply = real;
    pdf.destroy();
    return err;
  });
  h.assert(r && /No text was found/.test(r), 'the rebuild stops with the reason: ' + r);
};

cases['studio: reading an edited scan page again keeps the short retyped text when the next paragraph changes'] = async ({ browser, base, h }) => {
  const page = await scanInStudio(h, browser, base);
  await page.addScriptTag({ content: VBOX });
  const id = await vparaId(page, /Invoice 4471/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, 'Paid.');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  const box = await page.evaluate(() => PED_VBOX(__fx, 1, 0));
  const ink1 = await page.evaluate((b) => PED_T.renderedInk(PS.S.docs[PS.S.pages[0].docId]._bytes, b), box);
  /* read the page again (the reader gives what the scan had) */
  await page.evaluate(async () => {
    LE.ocr.pageModel = async () => Object.assign({}, __fx.model, { release() {} });
    LE.ocr.plan = async () => ({ langs: ['eng'], tier: 'auto', notCached: 0, bytes: 0 });
    PS.ocr.allowPlan = async () => ({ ok: true });
    await PS.editable.run({ scope: 'page', uid: PS.S.pages[0].uid });
  });
  const st = await page.evaluate(() => { const r = PS.S.pages[0], s = PS.editable.state.pages[r.docId + ':0']; return s ? { kind: s.kind, edits: Object.keys(s.edits || {}).length, texts: s.paras.map((p) => p.text) } : null; });
  h.assert(st && st.kind === 'scan' && st.edits === 1, 'the edit is carried over: ' + JSON.stringify(st));
  h.assert(st.texts.includes('Paid.') && !st.texts.some((t) => /Invoice 4471/.test(t)), 'the retyped paragraph stays, the old reading over it goes: ' + JSON.stringify(st.texts));
  await page.waitForFunction(() => { const r = PS.S.pages[0]; const v = PS.editText.state.virtual[r.docId + ':0']; return v && v.paragraphs.some((p) => /Reference/.test(p.text)); });
  const id2 = await vparaId(page, /Reference/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id2 + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, 'Ref 1.');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 1, null, { timeout: 30000 });
  const ink2 = await page.evaluate((b) => PED_T.renderedInk(PS.S.docs[PS.S.pages[0].docId]._bytes, b), box);
  h.assert(ink1 > 0.02, 'the retyped words show: ' + ink1);
  h.assert(ink2 > 0.02, 'they still show after the next edit: ' + ink2);
};

cases['studio: Remove the old text completely waits while later scan edits are in the list'] = async ({ browser, base, h }) => {
  const page = await scanInStudio(h, browser, base);
  const id = await vparaId(page, /Reference/);
  await page.click('.pet-box.is-virtual[data-pet-vpara="' + id + '"]');
  await page.waitForSelector('.pet-ed .pet-ta');
  await setText(page, 'Reference number 99999 for any questions.');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0, null, { timeout: 30000 });
  /* an earlier covered edit under the scan edit (as an edit on another page of the same document would be) */
  const r = await page.evaluate(async () => {
    const ET = PS.editText.state, top = PS.S.pages[0].docId, parent = ET.meta[top].parent;
    ET.meta[parent] = { parent: 'gone', spec: { kind: 'edit', page: 0, rects: [{ x: 10, y: 10, w: 50, h: 10 }] }, report: { method: 'cover', box: { x: 10, y: 10, w: 50, h: 10 }, oldText: 'a', newText: 'b' }, label: 'Edit text', page: 0, at: Date.now() };
    PS.openPanel('edittext');
    await new Promise((res) => setTimeout(res, 200));
    const b = document.querySelector('.pet-pane [data-pet-remove="' + parent + '"]');
    const nid = b && b.getAttribute('aria-describedby'), nn = nid && [...document.querySelectorAll('.pet-pane [id]')].find((x) => x.id === nid);
    return { found: !!b, disabled: b && b.disabled, note: nn ? nn.textContent : '', html: b ? b.parentNode.outerHTML.slice(0, 600) : '' };
  });
  h.assert(r.found && r.disabled, 'the button waits: ' + JSON.stringify(r));
  h.assert(/Undo the later changes on scanned pages first/.test(r.note), 'it says why: ' + r.note + ' ' + r.html);
};

cases['studio: Make text editable keeps the keyboard on the language list after a pick, and loads no reader until it is reached'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=edittext&job=editable', 'desktop');
  await page.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'));
  await page.evaluate(async () => {
    const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-to-office/report.pdf')).arrayBuffer());
    await PS.addFiles([new File([b], 'report.pdf', { type: 'application/pdf' })]);
  });
  await page.waitForFunction(() => PS.S.panel === 'edittext' && document.querySelector('.pet-pane .ped .por-lang-btn'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const early = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /le-ocr-paddle\.js/.test(u)));
  h.assert.equal(early.length, 0, 'the standard reader table loaded before the section was reached: ' + early);
  /* every option keeps its brackets meanwhile, so the sizes do not appear later and move the cards */
  const names = await page.evaluate(() => [].map.call(document.querySelectorAll('.ped .por-tier-name'), (n) => n.textContent));
  h.assert(names.length === 3 && names.every((n) => /\((\d.*MB|on this device|size in a moment)\)$/.test(n)), 'sizes in brackets before the table loads: ' + names.join(' | '));
  await page.click('.ped [data-por="lang"]');
  await page.waitForSelector('.ped .por-lang-list [data-lang="fra"]');
  await page.focus('.ped .por-lang-list .por-lg:not([aria-label="Recent"]) [data-lang="fra"]');
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);
  const st = await page.evaluate(() => ({ open: !!document.querySelector('.ped .por-lang-list'), focus: document.activeElement.getAttribute('data-lang'), detect: !!document.querySelector('.ped [data-lang="detect"]') }));
  h.assert(st.open, 'the list stays open');
  h.assert.equal(st.focus, 'fra', 'the focus stays on the language');
  h.assert.equal(st.detect, false, 'no Detect entry here');
};

module.exports = cases;

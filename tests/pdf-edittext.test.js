/* Edit text (roadmap item 14): LE.pdfEditText on generated PDFs and the sample fixtures, and the studio mode.
   Every output is reloaded with pdf.js and pdf-lib here as well as inside the engine. */
'use strict';

async function etPage(h, browser, base, viewport) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  await h.need(page, 'edittext');
  await page.addScriptTag({ url: base + '/tests/fixtures/pdf-edittext/fixtures.js' });
  await page.evaluate(() => LE.pdf.ready());
  await page.evaluate(() => {
    /* helpers for the cases */
    window.ET_T = {
      async text(bytes) { const d = await LE.pdf.open(bytes); try { return (await d.text()).text; } finally { d.close(); } },
      async pageText(bytes, i) { const d = await LE.pdf.open(bytes); try { return (await d.text(i)).text; } finally { d.close(); } },
      async para(bytes, page, needle) {
        const pr = await LE.pdfEditText.paragraphs(bytes, page);
        const p = pr.paragraphs.find((x) => x.text.indexOf(needle) >= 0);
        if (!p) throw new Error('no paragraph with ' + needle + ' in ' + JSON.stringify(pr.paragraphs.map((x) => x.text)));
        return p;
      },
      async edit(bytes, page, needle, fn, extra) {
        const p = await ET_T.para(bytes, page, needle);
        const info = await LE.pdfEditText.inspect(bytes, page, p.rects);
        const text = typeof fn === 'function' ? fn(info.text) : fn;
        const out = await LE.pdfEditText.apply(bytes, [Object.assign({ page, rects: p.rects, text }, extra || {})]);
        return { out, rep: out.report.edits[0], info, para: p };
      },
      async valid(bytes) {
        const d = await PDFLib.PDFDocument.load(bytes.slice(0));
        const js = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
        const n = js.numPages; js.destroy();
        return { lib: d.getPageCount(), js: n, fields: d.getForm().getFields().length, annots: d.getPages().map((p) => (p.node.Annots() ? p.node.Annots().size() : 0)), rot: d.getPages().map((p) => p.getRotation().angle) };
      }
    };
  });
  return page;
}

module.exports = {
  'pdf.js runs with isEvalSupported false in the engine': async ({ h }) => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'assets', 'js', 'le-pdf-edittext.js'), 'utf8');
    const calls = src.match(/getDocument\(\{[^}]*\}/g) || [];
    h.assert(calls.length >= 1, 'no getDocument call found');
    calls.forEach((c) => h.assert(/isEvalSupported:\s*false/.test(c), 'getDocument without isEvalSupported:false: ' + c));
  },

  'paragraphs: lines grouped, columns kept apart': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const s = await LE.pdfEditText.paragraphs(await EdFixtures.simple(), 0);
      const c = await LE.pdfEditText.paragraphs(await EdFixtures.columns(), 0);
      return { s: s.paragraphs.map((p) => ({ t: p.text, n: p.lines.length })), c: c.paragraphs.map((p) => ({ t: p.text, n: p.lines.length })) };
    });
    const inv = res.s.find((p) => /Jon Smith/.test(p.t));
    h.assert(inv && inv.n === 3, 'invoice paragraph should have 3 lines: ' + JSON.stringify(res.s));
    h.assert(/account below\.$/.test(inv.t), 'paragraph text: ' + inv.t);
    h.assert(res.s.some((p) => p.t === 'Quarterly Report'), 'heading is its own paragraph');
    const left = res.c.find((p) => /alpha/.test(p.t)), right = res.c.find((p) => /echo/.test(p.t));
    h.assert(left && right && left !== right, 'columns: ' + JSON.stringify(res.c));
    h.assert(left.n === 4 && !/echo|foxtrot/.test(left.t), 'left column mixes in the right: ' + left.t);
    h.assert(right.n === 4 && !/alpha|bravo/.test(right.t), 'right column mixes in the left: ' + right.t);
    h.assert.noErrors(page);
  },

  'in place with standard fonts: the new text extracts, the old does not; forms and links kept': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.simple();
      const before = await ET_T.valid(src);
      const r = await ET_T.edit(src, 0, 'Jon Smith', (t) => t.replace('Jon Smith', 'John Smyth').replace('15 March', '22 April'));
      const text = await ET_T.text(r.out);
      return { method: r.rep.method, font: r.info.font, text, before, after: await ET_T.valid(r.out), lines: r.rep.changedLines, oldText: r.rep.oldText };
    });
    h.assert.equal(res.method, 'inplace', 'method');
    h.assert(/Helvetica/.test(res.font.name), 'font name ' + res.font.name);
    h.assert(/John Smyth/.test(res.text) && /22 April 2026/.test(res.text), 'new text missing: ' + JSON.stringify(res.text));
    h.assert(!/Jon Smith/.test(res.text) && !/15 March/.test(res.text), 'old text still extracts: ' + res.text);
    h.assert(/Signed by the finance team/.test(res.text) && /Invoice number 2041/.test(res.text) && /Page two keeps its words/.test(res.text), 'other text changed: ' + res.text);
    h.assert(/\$1,250\.00 to the account below\./.test(res.text), 'untouched third line lost: ' + res.text);
    h.assert.equal(res.after.lib, 2, 'pdf-lib pages'); h.assert.equal(res.after.js, 2, 'pdf.js pages');
    h.assert.equal(res.after.fields, res.before.fields, 'form fields'); h.assert.equal(JSON.stringify(res.after.annots), JSON.stringify(res.before.annots), 'annotations');
    h.assert.noErrors(page);
  },

  'in place keeps kerning gaps, colour and spacing (TJ arrays)': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.kerned();
      const r = await ET_T.edit(src, 0, 'Hello', (t) => t.replace('world', 'there'));
      const again = await LE.pdfEditText.inspect(r.out, 0, r.para.rects);
      return { method: r.rep.method, before: r.info.text, text: await ET_T.pageText(r.out, 0), color: again.font.color };
    });
    h.assert.equal(res.method, 'inplace', 'method');
    h.assert(/Hello world again/.test(res.before), 'engine reads kerning gaps as spaces: ' + res.before);
    h.assert(/Hello\s+there\s+again/.test(res.text) && !/world/.test(res.text), 'text: ' + res.text);
    h.assert(/Second line stays\./.test(res.text), 'second line: ' + res.text);
    h.assert(Math.abs(res.color[0] - 0.8) < 0.01 && res.color[1] < 0.01, 'colour kept: ' + res.color);
    h.assert.noErrors(page);
  },

  'subset TrueType: in place with its own glyphs, retyped when a letter is missing': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.subsetTT();
      const a = await ET_T.edit(src, 0, 'Invoice for', (t) => t.replace('Jon', 'Joe'));
      const b = await ET_T.edit(src, 0, 'Invoice for', (t) => t.replace('Jon', 'Jack'));
      return { a: a.rep.method, aText: await ET_T.pageText(a.out, 0), b: b.rep.method, bText: await ET_T.pageText(b.out, 0), bFont: b.rep.retypeFont, reason: b.rep.reason, info: a.info.font, valid: await ET_T.valid(b.out) };
    });
    h.assert(res.info.subset && res.info.embedded, 'font facts: ' + JSON.stringify(res.info));
    h.assert.equal(res.a, 'inplace', 'Joe uses glyphs in the subset');
    h.assert(/Invoice for Joe Smith/.test(res.aText) && !/Jon Smith/.test(res.aText), 'in place text: ' + res.aText);
    h.assert.equal(res.b, 'retype', 'Jack needs a, c and k');
    h.assert(/Invoice for Jack Smith/.test(res.bText) && !/Invoice for Jon/.test(res.bText), 'retyped text: ' + res.bText);
    h.assert(/Smith Jon/.test(res.bText), 'the other line was touched: ' + res.bText);
    h.assert(/Arimo|Helvetica/.test(res.bFont), 'retype font ' + res.bFont);
    h.assert(/letter/.test(res.reason), 'reason: ' + res.reason);
    h.assert.equal(res.valid.js, 1, 'valid');
    h.assert.noErrors(page);
  },

  'CID Identity-H: in place, and retyped for letters outside the subset': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.cid();
      const a = await ET_T.edit(src, 0, 'Northwind', (t) => t.replace('Paris', 'Nice'));
      const b = await ET_T.edit(src, 0, 'Northwind', (t) => t.replace('Paris', 'Zürich'));
      return { a: a.rep.method, aText: await ET_T.text(a.out), b: b.rep.method, bText: await ET_T.text(b.out), type: a.info.font.type };
    });
    h.assert.equal(res.type, 'Type0', 'font type');
    h.assert.equal(res.a, 'inplace', 'Nice: letters in the subset');
    h.assert(/signed in Nice\./.test(res.aText) && !/Paris/.test(res.aText), 'text: ' + res.aText);
    h.assert(/Clause one stays exactly as it is\./.test(res.aText), 'other paragraph: ' + res.aText);
    h.assert.equal(res.b, 'retype', 'Z and ü are not in the subset');
    h.assert(/Zürich/.test(res.bText) && !/Paris/.test(res.bText), 'retyped text: ' + res.bText);
    h.assert.noErrors(page);
  },

  'rotated page: edited in place, rotation kept': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.rotated();
      const r = await ET_T.edit(src, 0, 'Lisbon', (t) => t.replace('Lisbon', 'Porto'));
      const pr = await LE.pdfEditText.paragraphs(r.out, 0);
      return { method: r.rep.method, text: await ET_T.text(r.out), valid: await ET_T.valid(r.out), rect: r.para.rect, newRect: pr.paragraphs.find((p) => /Porto/.test(p.text)).rect, w: pr.width, hh: pr.height };
    });
    h.assert.equal(res.method, 'inplace', 'method');
    h.assert(/Porto/.test(res.text) && !/Lisbon/.test(res.text), 'text: ' + res.text);
    h.assert.equal(res.valid.rot[0], 90, 'rotation');
    h.assert(res.w > res.hh, 'shown landscape');
    h.assert(Math.abs(res.newRect.x - res.rect.x) < 2 && Math.abs(res.newRect.y - res.rect.y) < 2, 'new text drawn in the same place: ' + JSON.stringify([res.rect, res.newRect]));
    h.assert.noErrors(page);
  },

  'multi-column: editing the left column leaves the right column alone; reflow inside the box': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.columns();
      const r = await ET_T.edit(src, 0, 'alpha', (t) => t.replace('alpha', 'alpha alpha alpha alpha'));
      const pr = await LE.pdfEditText.paragraphs(r.out, 0);
      const left = pr.paragraphs.find((p) => /alpha/.test(p.text));
      const right = pr.paragraphs.find((p) => /echo/.test(p.text));
      return { method: r.rep.method, warnings: r.rep.warnings, left: left && left.text, leftRect: left && left.rect, right: right && right.text, rightRect: right && right.rect, n: left && left.lines.length };
    });
    h.assert.equal(res.method, 'inplace', 'method');
    h.assert(/alpha alpha alpha alpha/.test(res.left), 'left: ' + res.left);
    h.assert(res.right === 'Right column echo line one right column foxtrot two right column golf line three right column hotel four.', 'right column changed: ' + res.right);
    h.assert(res.leftRect.x + res.leftRect.w < res.rightRect.x, 'left text runs into the right column: ' + JSON.stringify([res.leftRect, res.rightRect]));
    h.assert(res.n >= 4, 'reflowed lines ' + res.n);
    h.assert.noErrors(page);
  },

  'cover and retype is flagged; remove completely leaves no old text': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    await h.need(page, 'security');
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.formText();
      const r = await ET_T.edit(src, 0, 'Stamped', 'Approved header text', { bg: [1, 1, 1] });
      const coverText = await ET_T.text(r.out);
      const clean = await LE.pdfEditText.removeOld(src, { page: 0, rects: r.para.rects, text: 'Approved header text', bg: [1, 1, 1] }, { layout: r.rep.layoutInfo });
      const cleanText = await ET_T.text(clean);
      const found = (await LE.pdfSecurity.searchFile(clean, ['Stamped header text'])).found;
      return { method: r.rep.method, reason: r.rep.reason, coverText, cleanText, rep: clean.report, found: found.length, valid: await ET_T.valid(clean) };
    });
    h.assert.equal(res.method, 'cover', 'text in a shared drawing is covered');
    h.assert(/shares|drawing/.test(res.reason), 'reason: ' + res.reason);
    h.assert(/Approved header text/.test(res.coverText) && /Stamped header text/.test(res.coverText), 'cover keeps the old text in the file: ' + res.coverText);
    h.assert(res.rep.ok, 'redaction check: ' + JSON.stringify(res.rep.verify && res.rep.verify.problems));
    h.assert(!/Stamped/.test(res.cleanText), 'old text still there: ' + res.cleanText);
    h.assert(/Approved header text/.test(res.cleanText), 'new text missing after removal: ' + res.cleanText);
    h.assert.equal(res.found, 0, 'old text in the file bytes');
    h.assert.equal(res.valid.js, 1, 'valid');
    h.assert.noErrors(page);
  },

  'find and replace counts across pages; delete, size and colour; add text': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.simple();
      const found = await LE.pdfEditText.find(src, 'invoice', {});
      const foundCase = await LE.pdfEditText.find(src, 'invoice', { caseSensitive: true });
      const out = await LE.pdfEditText.findReplace(src, 'invoice', 'bill', {});
      const text = await ET_T.text(out);
      const after = await LE.pdfEditText.find(out, 'invoice', {});
      const del = await ET_T.edit(src, 0, 'Signed by', '');
      const delText = await ET_T.text(del.out);
      const sty = await ET_T.edit(src, 0, 'Invoice number', (t) => t, { size: 15, color: [0, 0.4, 0] });
      const sp = await LE.pdfEditText.paragraphs(sty.out, 0);
      const sp2 = sp.paragraphs.find((p) => /Invoice number/.test(p.text));
      const look = await LE.pdfEditText.inspect(sty.out, 0, sp2.rects);
      const add = await LE.pdfEditText.addText(src, { page: 0, x: 300, y: 300, text: 'Paid in full' });
      const addText = await ET_T.pageText(add, 0);
      return { found: found.count, foundCase: foundCase.count, count: out.report.count, methods: out.report.methods, text, after: after.count, del: del.rep.method, delText, styMethod: sty.rep.method, size: look.font.size, color: look.font.color, addMethod: add.report.edits[0].method, addText };
    });
    h.assert.equal(res.found, 4, 'matches for "invoice"');
    h.assert.equal(res.foundCase, 2, 'case-sensitive matches');
    h.assert.equal(res.count, 4, 'replaced');
    h.assert.equal(res.methods.inplace, 4, 'all in place: ' + JSON.stringify(res.methods));
    h.assert.equal(res.after, 0, 'left after replace');
    h.assert(/The bill for Jon Smith/.test(res.text) && /bill number 2041/.test(res.text) && /Another bill line/.test(res.text), 'text: ' + res.text);
    h.assert.equal(res.del, 'inplace', 'delete method');
    h.assert(!/Signed by/.test(res.delText) && /Invoice number 2041/.test(res.delText), 'delete: ' + res.delText);
    h.assert.equal(res.styMethod, 'inplace', 'restyle method');
    h.assert(Math.abs(res.size - 15) < 0.2, 'new size ' + res.size);
    h.assert(Math.abs(res.color[1] - 0.4) < 0.02 && res.color[0] < 0.02, 'new colour ' + res.color);
    h.assert.equal(res.addMethod, 'inplace', 'added in the nearby font');
    h.assert(/Paid in full/.test(res.addText), 'added text: ' + res.addText);
    h.assert.noErrors(page);
  },

  'sample PDFs: edits keep them valid, with their fields and annotations': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async (root) => {
      const out = [];
      for (const f of ['pdf-office/contract-v1.pdf', 'pdf-office/form.pdf', 'pdf-office/commented.pdf', 'pdf-office/bundle-letter.pdf', 'pdf-docs/tables-grid.pdf']) {
        const src = new Uint8Array(await (await fetch(root + '/tests/fixtures/' + f)).arrayBuffer());
        const pr = await LE.pdfEditText.paragraphs(src, 0);
        const p = pr.paragraphs.find((x) => /[A-Za-z]{4,}/.test(x.text));
        const before = await ET_T.valid(src);
        const word = (p.text.match(/[A-Za-z]{4,}/) || [''])[0];
        const r = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: p.text.replace(word, word.toUpperCase()) }]);
        const after = await ET_T.valid(r);
        const t = await ET_T.pageText(r, 0);
        out.push({ f, method: r.report.edits[0].method, ok: t.indexOf(word.toUpperCase()) >= 0, word, before, after });
      }
      return out;
    }, base);
    res.forEach((r) => {
      h.assert(['inplace', 'retype', 'cover'].indexOf(r.method) >= 0, r.f + ' method ' + r.method);
      h.assert(r.ok, r.f + ': new word ' + r.word.toUpperCase() + ' not found');
      h.assert.equal(r.after.lib, r.before.lib, r.f + ' pages');
      h.assert.equal(r.after.js, r.before.js, r.f + ' pdf.js pages');
      h.assert.equal(r.after.fields, r.before.fields, r.f + ' fields');
      h.assert.equal(JSON.stringify(r.after.annots), JSON.stringify(r.before.annots), r.f + ' annotations');
    });
    h.assert.noErrors(page);
  },

  'studio: click text, edit in place, badge, undo and redo, before/after': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    await page.evaluate(async () => {
      const b = await EdFixtures.simple();
      await PS.addFiles([new File([b], 'simple.pdf', { type: 'application/pdf' })]);
    });
    await page.waitForFunction(() => PS.S.pages.length === 2);
    await page.evaluate(() => PS.editText.start(true));
    await page.waitForFunction(() => PS.S.tool === 'edittext' && document.querySelector('.pv-ov-edittext .pet-box'));
    /* the quick tool shows the mode */
    h.assert(await page.$('.ps-ctx [data-pet-chip][aria-pressed="true"]'), 'Edit text chip not pressed');
    const target = await page.evaluate(() => {
      const ref = PS.S.pages[0];
      const pr = PS.editText.state.paras[ref.docId + ':0'].value;
      const p = pr.paragraphs.find((x) => /Jon Smith/.test(x.text));
      return p.id;
    });
    const box = await page.$('.pv-page[data-uid] .pet-box[data-pet-para="' + target + '"]');
    h.assert(box, 'paragraph box');
    await box.click();
    await page.waitForSelector('.pet-ed .pet-ta');
    await page.waitForFunction(() => /In place/.test((document.querySelector('.pet-chip-t') || {}).textContent || ''));
    await page.evaluate(() => { const ta = document.querySelector('.pet-ta'); ta.value = ta.value.replace('Jon Smith', 'Jane Smith'); ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('.pet-apply');
    await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0);
    await page.waitForSelector('.pet-badge.is-ok');
    const t1 = await page.evaluate(async () => (await PS.S.docs[PS.S.pages[0].docId].text(0)).text);
    h.assert(/Jane Smith/.test(t1) && !/Jon Smith/.test(t1), 'after edit: ' + t1);
    h.assert(await page.$('.pet-pane .pet-item .pet-tag.is-ok'), 'edit listed with its method');
    await page.click('.pet-pane [data-pet-prev]');
    await page.waitForSelector('.pet-cmp-v canvas.is-after');
    await page.click('[data-pet-cmp="before"]');
    h.assert.equal(await page.getAttribute('.pet-cmp-v', 'data-show'), 'before', 'before view');
    await page.evaluate(() => PS.undo());
    const t2 = await page.evaluate(async () => (await PS.S.docs[PS.S.pages[0].docId].text(0)).text);
    h.assert(/Jon Smith/.test(t2), 'after undo: ' + t2);
    await page.evaluate(() => PS.redo());
    const t3 = await page.evaluate(async () => (await PS.S.docs[PS.S.pages[0].docId].text(0)).text);
    h.assert(/Jane Smith/.test(t3), 'after redo: ' + t3);
    /* the saved file has the edit */
    const saved = await page.evaluate(async () => { const b = await PS.buildPdf(); return ET_T.text(b); });
    h.assert(/Jane Smith/.test(saved) && !/Jon Smith/.test(saved), 'saved PDF: ' + saved);
    h.assert.noErrors(page);
  },

  'rich spans reach the PDF: bold run in a bold font, underline rule, highlight under the glyphs, letter spacing as Tc': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.simple();
      const p = await ET_T.para(src, 0, 'Invoice number');
      const spans = [{ text: 'Invoice ' }, { text: 'number', weight: 700, underline: true, highlight: '#ffeb3b' }, { text: ' 2041' }];
      const before = await LE.pdfEditText._internal.pageContent(src, 0);
      const out = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: 'Invoice number 2041', spans, letterSpacing: 0.05 }]);
      const rep = out.report.edits[0];
      const c = await LE.pdfEditText._internal.pageContent(out, 0);
      const text = await ET_T.pageText(out, 0);
      return { method: rep.method, spans: rep.spans, fonts: rep.fonts, decor: rep.decorations, content: c.text, fontNames: Object.values(c.fonts), beforeFonts: Object.values(before.fonts), text, valid: await ET_T.valid(out), newText: rep.newText };
    });
    h.assert.equal(res.method, 'retype', 'mixed styles are retyped: ' + res.method);
    h.assert.equal(res.newText, 'Invoice number 2041', 'new text');
    const boldRun = res.spans.find((s) => /number/.test(s.text));
    h.assert(boldRun && boldRun.weight >= 700 && /Bold/.test(boldRun.font), 'bold run: ' + JSON.stringify(res.spans));
    const plain = res.spans.find((s) => /Invoice/.test(s.text));
    h.assert(plain && !/Bold/.test(plain.font), 'the plain run is not bold: ' + JSON.stringify(res.spans));
    h.assert(res.fonts.length >= 2, 'two fonts used: ' + res.fonts);
    /* each run's face is embedded on its own (a variable font is instanced at the weight, so the name may not say Bold) */
    const added = res.fontNames.filter((n) => res.beforeFonts.indexOf(n) < 0);
    h.assert(added.length >= 2 && new Set(added).size >= 2, 'a font per face embedded: ' + res.fontNames);
    h.assert.equal(res.decor.underline, 1, 'one underline rule');
    h.assert.equal(res.decor.highlight, 1, 'one highlight');
    /* the highlight (#ffeb3b) is filled before the new text is drawn, the underline after it */
    const hi = res.content.indexOf('1 0.9216 0.2314 rg');
    h.assert(hi >= 0, 'highlight colour in the content');
    const after = res.content.slice(hi);
    const bt = after.indexOf('BT'), et = after.indexOf('ET');
    h.assert(bt > 0 && /^1 0\.9216 0\.2314 rg [^\n]* h f Q/.test(after), 'highlight is a filled rectangle before the glyphs: ' + after.slice(0, 160));
    h.assert(/ET\n(?:Q\n)?q [\d. ]+ rg [^\n]* h f Q/.test(after.slice(et - 1)), 'underline rule after the glyphs: ' + after.slice(et, et + 200));
    const tcs = (after.match(/(-?[\d.]+) Tc/g) || []).map((x) => parseFloat(x));
    h.assert(tcs.some((v) => v > 0.2), 'letter spacing as Tc: ' + tcs);
    h.assert(/Invoice\s*number\s*2041/.test(res.text.replace(/(\w) (?=\w)/g, '$1')), 'text extracts: ' + res.text);
    h.assert.equal(res.valid.js, 2, 'valid');
    h.assert.noErrors(page);
  },

  'rich: uniform style stays in place; method original and chosen; align, line height, case and list': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const src = await EdFixtures.simple();
      const p = await ET_T.para(src, 0, 'Jon Smith');
      const info = await LE.pdfEditText.inspect(src, 0, p.rects);
      /* underline the whole paragraph: no new face, so the file's own font */
      const u = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: info.text, underline: true }]);
      /* right aligned, double spaced */
      const a = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: info.text, align: 'right', lineHeight: 2 }]);
      const ap = (await LE.pdfEditText.paragraphs(a, 0)).paragraphs.filter((x) => x.rect.y > 90 && x.rect.y < 160 || /Jon|March|account/.test(x.text));
      const lines = [];
      ap.forEach((x) => x.lines.forEach((l) => { if (/Jon|March|account/.test(l.text)) lines.push(l.rect); }));
      /* upper case */
      const c = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: info.text, case: 'upper' }]);
      /* bold one word with "Keep the original font where possible": only that word is retyped */
      const o = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: info.text, method: 'original', spans: [{ text: 'The invoice for ' }, { text: 'Jon Smith', weight: 700 }, { text: info.text.slice('The invoice for Jon Smith'.length) }] }]);
      /* "Always use a chosen font" */
      const s = await LE.pdfEditText.apply(src, [{ page: 0, rects: p.rects, text: info.text, method: 'chosen', family: 'Tinos' }]);
      /* a list: the marker goes in, numbers count up */
      const L = LE.pdfEditText._internal.listSpans([{ text: 'one\ntwo', st: {} }], { marker: '1.' });
      const off = LE.pdfEditText._internal.listSpans([{ text: '1. one\n2. two', st: {} }], null);
      const t = LE.pdfEditText._internal.caseSpans([{ text: 'hello WORLD', st: {} }, { text: ' again', st: {} }], 'title');
      /* the old spec shape is untouched by the new code */
      const plainRich = LE.pdfEditText._internal.isRich({ page: 0, rects: [], text: 'x', size: 12, color: [0, 0, 0], bg: [1, 1, 1] });
      return {
        u: u.report.edits[0], uText: await ET_T.pageText(u, 0),
        a: a.report.edits[0], lines,
        cText: await ET_T.pageText(c, 0), c: c.report.edits[0].method,
        o: o.report.edits[0], oText: await ET_T.pageText(o, 0),
        s: s.report.edits[0],
        list: L.spans.map((x) => x.text).join(''), marker: L.marker, off: off.spans.map((x) => x.text).join(''), title: t.map((x) => x.text).join(''), plainRich
      };
    });
    h.assert.equal(res.u.method, 'inplace', 'uniform underline stays in the file font: ' + JSON.stringify(res.u.fonts));
    h.assert.equal(res.u.decorations.underline, 3, 'one rule per line: ' + JSON.stringify(res.u.decorations));
    h.assert(/Jon Smith/.test(res.uText), 'underlined text extracts');
    h.assert.equal(res.a.method, 'inplace', 'align and line height in place');
    h.assert.equal(res.lines.length, 3, 'three lines: ' + JSON.stringify(res.lines));
    const rights = res.lines.map((r) => r.x + r.w);
    h.assert(Math.max(...rights) - Math.min(...rights) < 1.5, 'right aligned: ' + rights);
    const ys = res.lines.map((r) => r.y).sort((x, y) => x - y);
    h.assert(Math.abs((ys[1] - ys[0]) - 22) < 1.5 && Math.abs((ys[2] - ys[1]) - 22) < 1.5, 'line height 2 x 11 pt: ' + ys);
    h.assert(/THE INVOICE FOR JON SMITH/.test(res.cText.replace(/\s+/g, ' ')), 'upper case: ' + res.cText);
    h.assert.equal(res.o.method, 'retype', 'original: a bold word needs a new face');
    h.assert(res.o.spans.some((r) => r.original && /Helvetica/.test(r.font)) && res.o.spans.some((r) => !r.original && /Jon Smith/.test(r.text)), 'original keeps the file font for the rest: ' + JSON.stringify(res.o.spans));
    h.assert(/Jon Smith/.test(res.oText), 'text: ' + res.oText);
    h.assert.equal(res.s.method, 'retype', 'chosen always retypes');
    h.assert(res.s.fonts.every((f) => /Tinos|Times/.test(f)), 'chosen family: ' + res.s.fonts);
    h.assert.equal(res.list, '1. one\n2. two', 'numbered list');
    h.assert.equal(res.marker, 3, 'marker length');
    h.assert.equal(res.off, 'one\ntwo', 'markers off');
    h.assert.equal(res.title, 'Hello World Again', 'title case');
    h.assert.equal(res.plainRich, false, 'old specs stay on the old path');
    h.assert.noErrors(page);
  },

  'inspect does not promise in place for invisible text (a scan layer); find and replace with style and pages': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    const res = await page.evaluate(async () => {
      const P = PDFLib, doc = await P.PDFDocument.create();
      const pg = doc.addPage([612, 792]);
      const ctx = doc.context;
      const f = ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' });
      pg.node.set(P.PDFName.of('Resources'), ctx.obj({ Font: { F1: ctx.register(f) } }));
      pg.node.set(P.PDFName.of('Contents'), ctx.register(ctx.flateStream('BT /F1 12 Tf 3 Tr 72 700 Td (Scanned words here) Tj ET')));
      const bytes = await doc.save();
      const p = await ET_T.para(bytes, 0, 'Scanned');
      const info = await LE.pdfEditText.inspect(bytes, 0, p.rects);
      const src = await EdFixtures.simple();
      const styled = await LE.pdfEditText.findReplace(src, 'invoice', 'bill', { style: { weight: 700, color: '#cc0000' } });
      const onlyTwo = await LE.pdfEditText.findReplace(src, 'invoice', 'bill', { pages: [1] });
      const flat = (s) => s.replace(/\s+/g, ' ');
      return { info: { method: info.method, invisible: info.invisible, why: info.why }, styled: styled.report, sText: flat(await ET_T.text(styled)), two: onlyTwo.report.count, twoText: flat(await ET_T.text(onlyTwo)) };
    });
    h.assert.equal(res.info.method, 'cover', 'invisible text is not predicted in place');
    h.assert(res.info.invisible && /scanned/.test(res.info.why), 'reason: ' + JSON.stringify(res.info));
    h.assert.equal(res.styled.count, 4, 'replaced with style: ' + JSON.stringify(res.styled.methods));
    const e = res.styled.edits.find((x) => x.spans && x.spans.some((s) => /bill/.test(s.text)));
    h.assert(e && e.spans.find((s) => /bill/.test(s.text)).weight >= 700, 'the replacement is bold: ' + JSON.stringify(e && e.spans));
    h.assert(/The bill for Jon Smith/.test(res.sText), 'text: ' + res.sText);
    h.assert.equal(res.two, 2, 'page two only');
    h.assert(/The invoice for Jon Smith/.test(res.twoText) && /Page two keeps its words\. bill copy\./.test(res.twoText), 'pages option: ' + res.twoText);
    h.assert.noErrors(page);
  },

  'studio: rich toolbar, shortcuts style the selection, the spans reach the PDF; Esc cancels; pasted markup is dropped': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    await page.evaluate(async () => { const b = await EdFixtures.simple(); await PS.addFiles([new File([b], 'simple.pdf', { type: 'application/pdf' })]); });
    await page.waitForFunction(() => PS.S.pages.length === 2);
    await page.evaluate(() => PS.editText.start(true));
    await page.waitForFunction(() => PS.S.tool === 'edittext' && document.querySelector('.pv-ov-edittext .pet-box'));
    const pid = await page.evaluate(() => PS.editText.state.paras[PS.S.pages[0].docId + ':0'].value.paragraphs.find((x) => /Invoice number/.test(x.text)).id);
    await (await page.$('.pet-box[data-pet-para="' + pid + '"]')).click();
    await page.waitForFunction(() => /In place/.test((document.querySelector('.pet-chip-t') || {}).textContent || ''));
    /* every control is there, named, with an explainer */
    const tb = await page.evaluate(() => {
      const bar = document.querySelector('.pet-ed .pet-bar');
      const font = bar.querySelector('.pet-font');
      const size = bar.querySelector('.pet-size-in');
      return {
        font: font.options[0].textContent, groups: font.querySelectorAll('optgroup').length, size: [size.min, size.max],
        rows: bar.querySelectorAll('.pet-tools .pet-row').length,
        pets: [...bar.querySelectorAll('[data-pet]')].map((n) => n.getAttribute('data-pet')),
        help: [...bar.querySelectorAll('[data-le-help]')].map((n) => n.getAttribute('data-le-help')),
        unnamed: [...bar.querySelectorAll('button, select, input')].filter((n) => !(n.getAttribute('aria-label') || n.textContent.trim())).length,
        editable: document.querySelector('.pet-ta').isContentEditable
      };
    });
    h.assert.equal(tb.font, 'Match original', 'font picker starts with Match original');
    h.assert(tb.groups >= 2, 'fonts grouped: ' + tb.groups);
    h.assert.equal(tb.size.join(','), '4,400', 'size range');
    h.assert.equal(tb.rows, 2, 'two rows of styles');
    ['font', 'size', 'bold', 'italic', 'underline', 'strike', 'color', 'highlight', 'align', 'line-height', 'letter-spacing', 'case', 'sup', 'sub', 'list', 'clear', 'apply', 'cancel', 'delete'].forEach((k) => h.assert(tb.pets.indexOf(k) >= 0, 'toolbar has ' + k + ': ' + tb.pets));
    h.assert.equal(tb.unnamed, 0, 'every control has a name');
    h.assert(tb.editable, 'contenteditable');
    const helpJson = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'assets', 'data', 'help', 'edittext.json'), 'utf8'));
    tb.help.forEach((id) => h.assert(helpJson[id], 'help entry for ' + id));
    /* select "number" and press the shortcuts */
    const selectWord = (w) => page.evaluate((word) => {
      const ta = document.querySelector('.pet-ta');
      ta.focus();
      const walker = document.createTreeWalker(ta, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) { const i = n.nodeValue.indexOf(word); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + word.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; } }
      return false;
    }, w);
    h.assert(await selectWord('number'), 'word found');
    await page.keyboard.press('Control+B');
    await page.keyboard.press('Control+U');
    await page.keyboard.press('Control+Shift+X');
    const st = await page.evaluate(() => {
      const spans = [...document.querySelectorAll('.pet-ta .pet-s')].map((s) => ({ t: s.textContent, st: JSON.parse(s.getAttribute('data-st')), w: getComputedStyle(s).fontWeight, dec: getComputedStyle(s).textDecorationLine }));
      return { spans, pressed: document.querySelector('[data-pet="bold"]').getAttribute('aria-pressed'), spec: PS.editText.spec(), chip: document.querySelector('.pet-chip-t').textContent, text: document.querySelector('.pet-ta').textContent };
    });
    const sp = st.spans.find((s) => s.t === 'number');
    h.assert(sp && sp.st.weight === 700 && sp.st.underline === true && sp.st.strike === true, 'selection styled: ' + JSON.stringify(st.spans));
    h.assert(+sp.w >= 600 && /underline/.test(sp.dec) && /line-through/.test(sp.dec), 'preview shows it: ' + JSON.stringify(sp));
    h.assert.equal(st.pressed, 'true', 'Bold shows pressed for the selection');
    h.assert.equal(st.text, 'Invoice number 2041', 'text unchanged');
    h.assert(st.spec.spans && st.spec.spans.find((s) => s.text === 'number' && s.weight === 700 && s.underline && s.strike), 'spec spans: ' + JSON.stringify(st.spec));
    h.assert(/Retype/.test(st.chip), 'chip says it will be retyped: ' + st.chip);
    /* a mouse click on the toolbar keeps the editor open and styles the same selection */
    await page.click('.pet-ed [data-pet="italic"]');
    const it = await page.evaluate(() => ({ open: !!document.querySelector('.pet-ed'), st: [...document.querySelectorAll('.pet-ta .pet-s')].map((s) => [s.textContent, JSON.parse(s.getAttribute('data-st'))]) }));
    h.assert(it.open, 'the editor stays open');
    h.assert(it.st.some((x) => x[0] === 'number' && x[1].italic === true && x[1].weight === 700), 'italic on the selection: ' + JSON.stringify(it.st));
    /* the font picker styles another selection */
    h.assert(await selectWord('2041'), '2041 found');
    await page.selectOption('.pet-ed .pet-font', 'Tinos');
    const fam = await page.evaluate(() => [...document.querySelectorAll('.pet-ta .pet-s')].map((s) => [s.textContent, JSON.parse(s.getAttribute('data-st')).family || '']));
    h.assert(fam.some((x) => x[0] === '2041' && x[1] === 'Tinos'), 'font on the selection: ' + JSON.stringify(fam));
    await page.focus('.pet-ta');
    await page.keyboard.press('Control+Enter');
    await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0);
    const done = await page.evaluate(async () => {
      const id = PS.S.pages[0].docId, m = PS.editText.state.meta[id];
      return { method: m.report.method, spans: m.report.spans, text: (await PS.S.docs[id].text(0)).text, decor: m.report.decorations };
    });
    h.assert.equal(done.method, 'retype', 'method');
    h.assert(done.spans.some((s) => /number/.test(s.text) && /Bold/.test(s.font)), 'bold run: ' + JSON.stringify(done.spans));
    h.assert(done.spans.some((s) => /2041/.test(s.text) && /Tinos|Times/.test(s.font)), 'chosen font run: ' + JSON.stringify(done.spans));
    h.assert(done.decor.underline === 1 && done.decor.strike === 1, 'rules: ' + JSON.stringify(done.decor));
    h.assert(/Invoice\s+number\s+2041/.test(done.text), 'text: ' + done.text);
    /* Esc cancels without a change */
    const undoN = await page.evaluate(() => PS.H.undo.length);
    const pid2 = await page.evaluate(() => PS.editText.state.paras[PS.S.pages[0].docId + ':0'].value.paragraphs.find((x) => /Signed by/.test(x.text)).id);
    await page.waitForSelector('.pet-box[data-pet-para="' + pid2 + '"]');
    await (await page.$('.pet-box[data-pet-para="' + pid2 + '"]')).click();
    await page.waitForSelector('.pet-ed .pet-ta');
    /* markup that gets in (a paste the browser let through) is turned back into plain runs */
    const clean = await page.evaluate(() => {
      const ta = document.querySelector('.pet-ta');
      const b = document.createElement('b'); b.textContent = ' extra'; ta.appendChild(b);
      const img = document.createElement('img'); img.setAttribute('src', 'data:,x'); ta.appendChild(img);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return { html: [...ta.querySelectorAll('*')].map((n) => n.tagName + (n.className ? '.' + n.className : '')), text: ta.textContent };
    });
    h.assert(clean.html.every((t) => /^(SPAN\.pet-s|BR)$/.test(t)), 'only our spans: ' + clean.html);
    h.assert(/extra$/.test(clean.text), 'text kept: ' + clean.text);
    await page.focus('.pet-ta');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.pet-ed'));
    h.assert.equal(await page.evaluate(() => PS.H.undo.length), undoN, 'Esc made no change');
    h.assert.noErrors(page);
  },

  'studio: provider paragraphs open in the rich editor and apply through the hook; a page without text offers Make this page editable': async ({ browser, base, h }) => {
    const page = await etPage(h, browser, base);
    /* Make text editable (le-pdf-editable.js, tests/pdf-editable.test.js) is here; its page read is replaced by a stand-in
       that only opens the job, so these hooks are checked on their own */
    await h.need(page, 'editable');
    await page.evaluate(() => { PS.editable.makePage = () => { PS.editText.openJob('editable'); return Promise.resolve(null); }; });
    await page.evaluate(async () => {
      const d = await PDFLib.PDFDocument.create();
      const p = d.addPage([612, 792]);
      p.drawRectangle({ x: 60, y: 600, width: 300, height: 120, color: PDFLib.rgb(0.9, 0.9, 0.9) });
      const b = await d.save();
      await PS.addFiles([new File([b], 'scan.pdf', { type: 'application/pdf' })]);
    });
    await page.waitForFunction(() => PS.S.pages.length === 1);
    await page.evaluate(() => PS.editText.start(true));
    await page.waitForFunction(() => PS.S.tool === 'edittext');
    await page.waitForFunction(() => { const r = PS.S.pages[0]; const c = PS.editText.state.paras[r.docId + ':0']; return c && c.done; });
    /* no text, no provider: the offer */
    await page.click('.pv-page[data-uid]', { position: { x: 120, y: 140 } });
    await page.waitForSelector('.pet-offer .pet-offer-go');
    h.assert(/Make this page editable/.test(await page.textContent('.pet-offer-go')), 'offer button');
    await page.click('.pet-offer-go');
    await page.waitForFunction(() => PS.S.panel === 'edittext' && document.querySelector('.pet-pane [data-pet-job="editable"]'));
    h.assert(/job=editable/.test(await page.evaluate(() => location.search)), 'address has job=editable');
    /* a section for the job replaces the note */
    await page.evaluate(() => PS.editText.addSection({ order: 1.5, job: 'editable', render: () => { const s = document.createElement('section'); s.className = 'zz-editable'; s.textContent = 'Make text editable (test section)'; return s; } }));
    h.assert(await page.$('.pet-pane .zz-editable[data-pet-job="editable"]'), 'section added with its job');
    h.assert.equal(await page.$$eval('.pet-pane .pet-job', (n) => n.length), 0, 'the note gives way to the sections');
    /* a provider supplies a paragraph read from the picture */
    await page.evaluate(() => {
      window.__calls = [];
      PS.editText.registerProvider((docId, pageIndex) => Promise.resolve(pageIndex === 0 ? [{
        id: 'o1', rect: { x: 72, y: 90, w: 200, h: 16 }, text: 'Scanned <img src=x onerror="window.__pwn=1"> heading', source: 'ocr',
        style: { family: 'Arimo', size: 12, weight: 700, color: '#112233' },
        words: [{ text: 'Scanned', bbox: { x: 72, y: 90, w: 50, h: 16 }, confidence: 40 }, { text: 'heading', bbox: { x: 180, y: 90, w: 60, h: 16 }, confidence: 96 }]
      }] : null));
      PS.editText.onVirtualApply('ocr', async (ref, para, spec) => {
        window.__calls.push({ id: para.id, kind: spec.kind, text: spec.text, paraId: spec.paraId, weight: spec.weight, style: spec.style && spec.style.family });
        const out = await LE.pdfEditText.addText(PS.S.docs[ref.docId]._bytes, { page: ref.pageIndex, x: para.rect.x, y: para.rect.y, text: spec.text });
        out.report = { method: 'retype', retypeFont: 'Arimo Bold', box: para.rect, warnings: [] };
        return out;
      });
      PS.refreshOverlays();
    });
    await page.waitForSelector('.pet-box.is-virtual[data-pet-vpara="o1"]');
    h.assert.equal(await page.$$eval('.pv-ov-edittext .pet-unsure', (n) => n.length), 1, 'one uncertain word underlined');
    await page.click('.pet-box.is-virtual[data-pet-vpara="o1"]');
    await page.waitForSelector('.pet-ed .pet-ta');
    const ed = await page.evaluate(() => ({ text: document.querySelector('.pet-ta').textContent, imgs: document.querySelectorAll('.pet-ta img').length, chip: document.querySelector('.pet-chip-t').textContent, bold: document.querySelector('[data-pet="bold"]').getAttribute('aria-pressed'), pwn: !!window.__pwn }));
    h.assert(/^Scanned <img/.test(ed.text) && ed.imgs === 0 && !ed.pwn, 'text set as text, never as markup: ' + JSON.stringify(ed));
    h.assert(/Typed again in Arimo/.test(ed.chip), 'chip: ' + ed.chip);
    h.assert.equal(ed.bold, 'true', 'the detected bold shows');
    await page.evaluate(() => { const ta = document.querySelector('.pet-ta'); ta.value = 'Scanned title'; ta.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('.pet-apply');
    await page.waitForFunction(() => !document.querySelector('.pet-ed') && PS.H.undo.length > 0);
    const res = await page.evaluate(async () => ({ calls: window.__calls, text: (await PS.S.docs[PS.S.pages[0].docId].text(0)).text, meta: PS.editText.state.meta[PS.S.pages[0].docId] }));
    h.assert.equal(res.calls.length, 1, 'the hook made the edit');
    h.assert.equal(res.calls[0].kind, 'ocr-edit', 'kind');
    h.assert.equal(res.calls[0].paraId, 'o1', 'para id');
    h.assert.equal(res.calls[0].text, 'Scanned title', 'new text');
    h.assert.equal(res.calls[0].style, 'Arimo', 'the detected style goes with it');
    h.assert(/Scanned title/.test(res.text), 'document swapped: ' + res.text);
    h.assert(res.meta.virtual && res.meta.spec.kind === 'ocr-edit' && res.meta.spec.paraId === 'o1', 'edit recorded: ' + JSON.stringify(res.meta.spec));
    /* openVirtual opens a paragraph directly */
    const direct = await page.evaluate(() => { const o = PS.editText.openVirtual(PS.S.pages[0].uid, { id: 'o2', rect: { x: 72, y: 300, w: 100, h: 14 }, text: 'Direct', source: 'ocr', style: { size: 11 } }); return !!o && document.querySelector('.pet-ta').textContent; });
    h.assert.equal(direct, 'Direct', 'openVirtual');
    h.assert.noErrors(page);
  },

  'studio: the rich toolbar fits a 360 px phone with 44 px targets; method choice and find options in the panel': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/?panel=edittext', 'small');
    await page.addScriptTag({ url: base + '/tests/fixtures/pdf-edittext/fixtures.js' });
    await page.evaluate(() => LE.pdf.ready());
    await page.evaluate(async () => { const b = await EdFixtures.simple(); await PS.addFiles([new File([b], 'simple.pdf', { type: 'application/pdf' })]); });
    await page.waitForFunction(() => PS.S.panel === 'edittext' && document.querySelector('.pet-pane .pet-mode') && PS.S.tool === 'edittext');
    const panel = await page.evaluate(() => ({
      methods: [...document.querySelectorAll('.pet-pane [data-pet-method]')].map((n) => n.value),
      style: !!document.querySelector('.pet-pane [data-pet-opt="withStyle"]'),
      pages: [...document.querySelectorAll('.pet-pane #pet-pg option')].map((n) => n.value)
    }));
    h.assert.equal(panel.methods.join(','), 'auto,original,chosen', 'method choice');
    h.assert(panel.style, 'Replace with style');
    h.assert.equal(panel.pages.join(','), 'all,this,range', 'pages');
    /* choosing "Always use a chosen font" shows the picker and is remembered */
    await page.evaluate(() => { const r = document.querySelector('.pet-pane [data-pet-method="chosen"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForSelector('.pet-pane .pet-chosen-font');
    h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-pet-method')).method), 'chosen', 'remembered');
    await page.evaluate(() => { const r = document.querySelector('.pet-pane [data-pet-method="auto"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
    /* open the editor on the first paragraph */
    await page.evaluate(() => { if (PS.setSheet) PS.setSheet('closed'); });
    await page.waitForFunction(() => PS.editText.state.paras[PS.S.pages[0].docId + ':0'] && PS.editText.state.paras[PS.S.pages[0].docId + ':0'].done);
    await page.evaluate(() => { const ref = PS.S.pages[0]; const p = PS.editText.state.paras[ref.docId + ':0'].value.paragraphs.find((x) => /Jon Smith/.test(x.text)); return PS.editText.open(ref.uid, p.id); });
    await page.waitForSelector('.pet-ed .pet-bar');
    await page.waitForTimeout(250);
    const fit = await page.evaluate(() => {
      const bar = document.querySelector('.pet-bar').getBoundingClientRect();
      const small = [...document.querySelectorAll('.pet-bar button, .pet-bar select, .pet-bar .pet-color, .pet-bar .pet-num')].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5); }).map((n) => n.getAttribute('data-pet') || n.className);
      const rows = [...document.querySelectorAll('.pet-bar .pet-row')].map((r) => Math.round(r.getBoundingClientRect().height));
      return { left: bar.left, right: bar.right, vw: innerWidth, small, rows };
    });
    h.assert(fit.left >= 0 && fit.right <= fit.vw, 'bar inside the screen: ' + JSON.stringify(fit));
    h.assert.equal(fit.rows.length, 2, 'two rows');
    fit.rows.forEach((r) => h.assert(r <= 50, 'each row is one line on a phone: ' + fit.rows));
    h.assert.equal(fit.small.length, 0, 'targets under 44 px: ' + fit.small);
    h.assert(await h.noOverflow(page), 'sideways scroll on a 360 px phone');
    h.assert.noErrors(page);
  },

  'studio: ?panel=edittext opens the panel; phone layout fits': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/?panel=edittext', 'phone');
    await page.addScriptTag({ url: base + '/tests/fixtures/pdf-edittext/fixtures.js' });
    await page.evaluate(() => LE.pdf.ready());
    await page.evaluate(async () => {
      const b = await EdFixtures.simple();
      await PS.addFiles([new File([b], 'simple.pdf', { type: 'application/pdf' })]);
    });
    await page.waitForFunction(() => PS.S.panel === 'edittext' && document.querySelector('.pet-pane .pet-mode'));
    await page.waitForFunction(() => PS.S.tool === 'edittext');
    h.assert(await page.$('.pet-pane [data-le-help="edittext-replace-all"]'), 'find and replace');
    h.assert(await h.noOverflow(page), 'sideways scroll on a phone');
    h.assert.noErrors(page);
  }
};

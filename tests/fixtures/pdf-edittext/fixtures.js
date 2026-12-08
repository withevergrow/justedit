/* Generated PDFs for tests/pdf-edittext.test.js (window.EdFixtures). Built in the page with pdf-lib, so every kind of text
   the editor meets is covered: standard fonts, a simple TrueType subset, CID/Type0 Identity-H, a rotated page, two columns,
   text inside a shared drawing (Form XObject), a TJ array with kerning gaps, plus a form field and a link. */
(function () {
  'use strict';
  const P = () => window.PDFLib;
  const N = (n) => P().PDFName.of(n);
  async function ttf(family) {
    const b = await LE.fonts.bytes(family || 'Arimo', 400, false);
    return LE.pdf.fontFileForPdf ? await LE.pdf.fontFileForPdf(b) : new Uint8Array(b);
  }
  function rawPage(doc, content, resources, size) {
    const page = doc.addPage(size || [612, 792]);
    const ctx = doc.context;
    page.node.set(N('Resources'), ctx.obj(resources || {}));
    page.node.set(N('Contents'), ctx.register(ctx.flateStream(content)));
    return page;
  }
  function lit(s) { return '(' + String(s).replace(/([()\\])/g, '\\$1') + ')'; }

  window.EdFixtures = {
    /* Helvetica and Times (pdf-lib, WinAnsi), a paragraph of three lines, a link and a form field. */
    async simple() {
      const doc = await P().PDFDocument.create();
      const helv = await doc.embedFont(P().StandardFonts.Helvetica);
      const bold = await doc.embedFont(P().StandardFonts.HelveticaBold);
      const times = await doc.embedFont(P().StandardFonts.TimesRoman);
      const page = doc.addPage([612, 792]);
      page.drawText('Quarterly Report', { x: 72, y: 720, size: 20, font: bold, color: P().rgb(0.1, 0.2, 0.5) });
      const lines = ['The invoice for Jon Smith is due on', '15 March 2026. Please pay the total of', '$1,250.00 to the account below.'];
      lines.forEach((t, i) => page.drawText(t, { x: 72, y: 680 - i * 14, size: 11, font: helv }));
      page.drawText('Signed by the finance team', { x: 72, y: 600, size: 12, font: times });
      page.drawText('Invoice number 2041', { x: 72, y: 560, size: 11, font: helv });
      const form = doc.getForm();
      const f = form.createTextField('customer.name');
      f.setText('Northwind Capital');
      f.addToPage(page, { x: 320, y: 500, width: 200, height: 22 });
      const link = doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [72, 715, 260, 742], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: P().PDFString.of('https://example.com/report') } });
      page.node.set(N('Annots'), doc.context.obj([doc.context.register(link), ...((page.node.Annots() && page.node.Annots().asArray()) || [])]));
      const p2 = doc.addPage([612, 792]);
      p2.drawText('Page two keeps its words. Invoice copy.', { x: 72, y: 720, size: 11, font: helv });
      p2.drawText('Another invoice line for the archive.', { x: 72, y: 700, size: 11, font: helv });
      return doc.save();
    },
    /* A simple TrueType font with Widths only for the letters used (as a subset font has), WinAnsi, literal strings. */
    async subsetTT() {
      const doc = await P().PDFDocument.create();
      const bytes = await ttf('Arimo');
      const fk = window.fontkit.create(bytes);
      const text = 'Invoice for Jon Smith';
      const used = new Set(text.split(''));
      const widths = [];
      for (let c = 32; c <= 126; c++) {
        const ch = String.fromCharCode(c);
        const g = fk.glyphForCodePoint(c);
        widths.push(used.has(ch) ? Math.round(g.advanceWidth * 1000 / fk.unitsPerEm) : 0);
      }
      const ctx = doc.context;
      const ff = ctx.register(ctx.flateStream(bytes, { Length1: bytes.length }));
      const desc = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'ABCDEF+Arimo', Flags: 32, FontBBox: [-200, -220, 1100, 950], ItalicAngle: 0, Ascent: 905, Descent: -212, CapHeight: 716, StemV: 80, FontFile2: ff }));
      const font = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'ABCDEF+Arimo', FirstChar: 32, LastChar: 126, Widths: widths, Encoding: 'WinAnsiEncoding', FontDescriptor: desc }));
      rawPage(doc, 'BT /TT1 12 Tf 72 700 Td ' + lit(text) + ' Tj ET\nBT /TT1 12 Tf 72 670 Td ' + lit('Smith Jon') + ' Tj ET', { Font: { TT1: font } });
      return doc.save();
    },
    /* CID-keyed (Type0, Identity-H) subset from pdf-lib with fontkit. */
    async cid() {
      const doc = await P().PDFDocument.create();
      doc.registerFontkit(window.fontkit);
      const font = await doc.embedFont(await ttf('Arimo'), { subset: true });
      const page = doc.addPage([612, 792]);
      page.drawText('Contract between Northwind Capital', { x: 72, y: 700, size: 12, font });
      page.drawText('and Maison Ardent, signed in Paris.', { x: 72, y: 685, size: 12, font });
      page.drawText('Clause one stays exactly as it is.', { x: 72, y: 640, size: 12, font });
      return doc.save();
    },
    /* A page turned a quarter (/Rotate 90). */
    async rotated() {
      const doc = await P().PDFDocument.create();
      const helv = await doc.embedFont(P().StandardFonts.Helvetica);
      const page = doc.addPage([612, 792]);
      page.setRotation(P().degrees(90));
      page.drawText('Rotated page heading', { x: 72, y: 700, size: 16, font: helv });
      page.drawText('Delivery to Lisbon on Monday.', { x: 72, y: 670, size: 11, font: helv });
      return doc.save();
    },
    /* Two columns of four lines each. */
    async columns() {
      const doc = await P().PDFDocument.create();
      const helv = await doc.embedFont(P().StandardFonts.Helvetica);
      const page = doc.addPage([612, 792]);
      const L = ['Left column alpha line one', 'left column bravo line two', 'left column charlie three', 'left column delta four.'];
      const R = ['Right column echo line one', 'right column foxtrot two', 'right column golf line three', 'right column hotel four.'];
      L.forEach((t, i) => page.drawText(t, { x: 72, y: 700 - i * 13, size: 10, font: helv }));
      R.forEach((t, i) => page.drawText(t, { x: 330, y: 700 - i * 13, size: 10, font: helv }));
      return doc.save();
    },
    /* Text drawn inside a Form XObject (a shared drawing): it cannot be taken out in place. */
    async formText() {
      const doc = await P().PDFDocument.create();
      const helv = await doc.embedFont(P().StandardFonts.Helvetica);
      const ctx = doc.context;
      const xo = ctx.register(ctx.flateStream('BT /F1 14 Tf 72 650 Td ' + lit('Stamped header text') + ' Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 612, 792], Resources: { Font: { F1: helv.ref } } }));
      rawPage(doc, 'q /Fx1 Do Q\nBT /F1 11 Tf 72 600 Td ' + lit('Ordinary body text below.') + ' Tj ET', { Font: { F1: helv.ref }, XObject: { Fx1: xo } });
      return doc.save();
    },
    /* A TJ array: the word gap is a kerning number, not a space. Colour and character spacing set. */
    async kerned() {
      const doc = await P().PDFDocument.create();
      const helv = await doc.embedFont(P().StandardFonts.Helvetica);
      rawPage(doc, 'BT 0.8 0 0 rg /F1 12 Tf 0.3 Tc 72 700 Td [' + lit('Hello') + ' -280 ' + lit('world') + ' -300 ' + lit('again') + '] TJ ET\nBT 0 g /F1 12 Tf 72 670 Td ' + lit('Second line stays.') + ' Tj ET', { Font: { F1: helv.ref } });
      return doc.save();
    }
  };
})();

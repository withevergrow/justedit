/* Synthetic scans for tests/pdf-editable.test.js (window.PedFixtures). A page is drawn on a canvas in a known font, size,
   weight and colour, saved as a JPEG and placed over an A4 page with pdf-lib, the way a scanner makes a PDF. The words'
   boxes are known, so a page model (the shape LE.ocr.pageModel returns, in unrotated PDF points) can be built without the
   text reader: the style comes from LE.ocrStyle.analyze on the same pixels, so the look is read back, not assumed. */
(function () {
  'use strict';
  const DPI = 150, W = 1240, H = 1754, PT = 72 / DPI;
  async function fonts(more) {
    if (LE.fonts && LE.fonts.load) {
      await LE.fonts.load('Tinos', { weights: [400, 700] }); await LE.fonts.load('Arimo', { weights: [400, 700] });
      for (const f of more || []) await LE.fonts.load(f, { weights: [400] });
    }
    if (LE.ocrStyle && LE.ocrStyle.ready) await LE.ocrStyle.ready();
  }
  /* lines: [{ t, size (px), bold, family, color, x, y (baseline px) }] */
  function draw(lines, opts) {
    opts = opts || {};
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = opts.paper || '#f7f5ef'; x.fillRect(0, 0, W, H);
    const out = [];
    lines.forEach((l) => {
      const font = (l.bold ? '700 ' : '400 ') + l.size + 'px "' + (l.family || 'Tinos') + '"';
      x.font = font; x.fillStyle = l.color || '#1a1a1a'; x.textBaseline = 'alphabetic';
      x.fillText(l.t, l.x, l.y);
      const m = x.measureText(l.t), asc = l.size * 0.72, desc = l.size * 0.22;
      const words = []; let at = l.x;
      l.t.split(' ').forEach((wd, i, a) => {
        const ww = x.measureText(wd).width;
        words.push({ text: wd, x0: at, x1: at + ww });
        at += ww + (i < a.length - 1 ? x.measureText(' ').width : 0);
      });
      /* right to left: the first word (in reading order) is on the right */
      if (l.dir === 'rtl') { let at2 = l.x + m.width; words.forEach((w) => { const ww = w.x1 - w.x0; w.x1 = at2; w.x0 = at2 - ww; at2 -= ww + x.measureText(' ').width; }); }
      out.push({ text: l.t, x0: l.x, x1: l.x + m.width, top: l.y - asc, bottom: l.y + desc, base: l.y, size: l.size, words, script: l.script, dir: l.dir });
    });
    if (opts.noise) {
      const im = x.getImageData(0, 0, W, H), dd = im.data; let seed = 7;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      for (let i = 0; i < dd.length; i += 4) { const n = (rnd() - 0.5) * opts.noise; dd[i] += n; dd[i + 1] += n; dd[i + 2] += n; }
      x.putImageData(im, 0, 0);
    }
    return { canvas: c, lines: out };
  }
  function jpeg(c) { return new Promise((r) => c.toBlob((b) => b.arrayBuffer().then((a) => r(new Uint8Array(a))), 'image/jpeg', 0.92)); }
  /* the page model, as the reader returns it (points, unrotated, top-left) with styles read from the pixels */
  /* map: (x, y) in upright page points -> the page's unrotated points (the frame LE.ocr.pageModel returns) */
  function model(drawn, map) {
    map = map || ((x, y) => [x, y]);
    const quad = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map((p) => map(p[0], p[1]));
    const rectOf = (q) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
    const box = (x0, y0, x1, y1) => ({ x: x0 * PT, y: y0 * PT, w: (x1 - x0) * PT, h: (y1 - y0) * PT });
    const pt = (x, y) => map(x * PT, y * PT);
    const px = drawn.lines.map((l) => ({ text: l.text, bbox: { x: l.x0, y: l.top, w: l.x1 - l.x0, h: l.bottom - l.top }, baseline: { x0: l.x0, y0: l.base, x1: l.x1, y1: l.base },
      words: l.words.map((w) => ({ text: w.text, bbox: { x: w.x0, y: l.top, w: w.x1 - w.x0, h: l.bottom - l.top } })) }));
    const st = LE.ocrStyle.analyze(drawn.canvas, px, { dpi: DPI });
    const c0 = map(0, 0), c1 = map(W * PT, H * PT);
    return {
      page: 0, width: Math.abs(c1[0] - c0[0]), height: Math.abs(c1[1] - c0[1]), confidence: 95,
      lines: drawn.lines.map((l, i) => {
        const b = box(l.x0, l.top, l.x1, l.bottom), s = Object.assign({}, st.lines[i]); delete s.words;
        const q = quad(b), b0 = pt(l.x0, l.base), b1 = pt(l.x1, l.base);
        return { text: l.text, confidence: 95, bbox: rectOf(q), quad: q, baseline: { x0: b0[0], y0: b0[1], x1: b1[0], y1: b1[1] }, size: l.size * PT * 0.72, style: s, script: l.script || 'Latin', dir: l.dir || 'ltr',
          words: l.words.map((w, j) => { const wq = quad(box(w.x0, l.top, w.x1, l.bottom)); const ws = st.lines[i].words && st.lines[i].words[j]; return { text: w.text, confidence: 95, bbox: rectOf(wq), quad: wq, style: ws && Object.keys(ws).length ? ws : undefined }; }) };
      })
    };
  }
  /* A scan of the drawn lines, as a scanner saves it. opts.rotate (90, 180, 270): the picture is stored turned the other way
     and the page has /Rotate, so it shows upright (the model is then in the page's unrotated points, as the reader gives).
     opts.form: the picture is drawn through a Form XObject (as some scanners do). opts.pages: that many copies. */
  async function scan(lines, opts) {
    opts = opts || {};
    await fonts(opts.fonts);
    const drawn = draw(lines, opts);
    const rot = (((opts.rotate || 0) % 360) + 360) % 360, swap = rot % 180 !== 0;
    let src = drawn.canvas;
    if (rot) {
      const c = document.createElement('canvas'); c.width = swap ? H : W; c.height = swap ? W : H;
      const x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2); x.rotate(-rot * Math.PI / 180); x.drawImage(src, -W / 2, -H / 2);
      src = c;
    }
    const img = await jpeg(src);
    const P = PDFLib, doc = await P.PDFDocument.create();
    const pi = await doc.embedJpg(img);
    const pw = swap ? 841.89 : 595.28, ph = swap ? 595.28 : 841.89;
    const pg = doc.addPage([pw, ph]);
    if (opts.form) {
      /* a form that draws the picture: its own Resources and a Matrix that moves it into place */
      const ctx = doc.context;
      const res = ctx.obj({ XObject: ctx.obj({ ImS: pi.ref }) });
      const form = ctx.flateStream('q ' + (pw - 20) + ' 0 0 ' + (ph - 20) + ' 0 0 cm /ImS Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, pw, ph], Matrix: [1, 0, 0, 1, 10, 10], Resources: res });
      pg.node.setXObject(P.PDFName.of('Fm0'), ctx.register(form));
      pg.pushOperators(P.pushGraphicsState(), P.drawObject('Fm0'), P.popGraphicsState());
    } else pg.drawImage(pi, { x: 0, y: 0, width: pw, height: ph });
    if (rot) pg.setRotation(P.degrees(rot));
    const bytes = await doc.save();
    /* the picture fills the page (or the form's inset box); the model's points follow where it is drawn */
    const js = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    const page = await js.getPage(1), vR = page.getViewport({ scale: 1 }), v0 = page.getViewport({ scale: 1, rotation: 0 });
    /* upright picture points -> the upright page (view; the form's picture is inset by 10 points on every side) ->
       unrotated page points */
    const iw = vR.width, ih = vR.height, inset = opts.form ? 10 : 0;
    const toView = (x, y) => [inset + x * (iw - 2 * inset) / (W * PT), inset + y * (ih - 2 * inset) / (H * PT)];
    const map = (x, y) => { const v = toView(x, y), u = vR.convertToPdfPoint(v[0], v[1]); return v0.convertToViewportPoint(u[0], u[1]); };
    js.destroy();
    const m = model(drawn, map);
    m.rotate = rot;
    return { bytes, model: m, drawn, toView };
  }
  window.PedFixtures = {
    DPI, W, H, PT,
    /* an invoice-like scan: a bold heading and two paragraphs */
    async invoice(opts) {
      opts = opts || {};
      const n = opts.number || '4471';
      return scan([
        { t: 'Quarterly invoice summary', size: 46, bold: true, x: 130, y: 200 },
        { t: 'Invoice ' + n + ' was paid in full on 12 March.', size: 30, x: 130, y: 320 },
        { t: 'Thank you for your business with Northwind.', size: 30, x: 130, y: 372 },
        { t: 'Reference number 88213 for any questions.', size: 30, x: 130, y: 520, color: '#b01818' }
      ], opts);
    },
    /* several scanned pages in one file, each its own invoice number (4401, 4402, ...), with its page model */
    async invoices(n, opts) {
      const P = PDFLib, out = await P.PDFDocument.create(), models = [];
      for (let i = 0; i < n; i++) {
        const fx = await this.invoice(Object.assign({}, opts || {}, { number: String(4401 + i) }));
        const src = await P.PDFDocument.load(fx.bytes);
        const [pg] = await out.copyPages(src, [0]);
        out.addPage(pg);
        models.push(Object.assign({}, fx.model, { page: i }));
      }
      return { bytes: await out.save(), models };
    },
    scan,
    /* an ordinary text page: a heading, two columns, and a ruled table of three rows and two columns */
    async textPage() {
      const P = PDFLib, doc = await P.PDFDocument.create();
      const helv = await doc.embedFont(P.StandardFonts.Helvetica), bold = await doc.embedFont(P.StandardFonts.HelveticaBold);
      const page = doc.addPage([612, 792]);
      page.drawText('Project status report', { x: 72, y: 730, size: 20, font: bold });
      const L = ['The left column alpha starts the story here and', 'keeps going with bravo words that fill the line', 'and charlie follows with even more of the same', 'text until delta closes the left column now.'];
      const R = ['The right column echo starts its own story and', 'keeps going with foxtrot words that fill a line', 'while golf follows with even more of the same', 'text until hotel closes the right column now.'];
      L.forEach((t, i) => page.drawText(t, { x: 72, y: 680 - i * 13, size: 10, font: helv }));
      R.forEach((t, i) => page.drawText(t, { x: 330, y: 680 - i * 13, size: 10, font: helv }));
      const xs = [72, 260, 448], ys = [560, 536, 512, 488];
      xs.forEach((x) => page.drawLine({ start: { x, y: ys[0] }, end: { x, y: ys[3] }, thickness: 0.8 }));
      ys.forEach((y) => page.drawLine({ start: { x: xs[0], y }, end: { x: xs[2], y }, thickness: 0.8 }));
      [['Item', 'Owner'], ['Kiwi budget', 'Mara Lind'], ['Plum audit', 'Otto Berg']].forEach((row, r) => row.forEach((t, c) => page.drawText(t, { x: xs[c] + 6, y: ys[r] - 16, size: 10, font: r ? helv : bold })));
      return doc.save();
    },
    /* an ordinary text page with a picture of text on it (a pasted screenshot) */
    async pictured() {
      await fonts();
      const P = PDFLib, doc = await P.PDFDocument.create();
      const helv = await doc.embedFont(P.StandardFonts.Helvetica);
      const page = doc.addPage([612, 792]);
      page.drawText('Notes from the spring meeting are below.', { x: 72, y: 730, size: 12, font: helv });
      const c = document.createElement('canvas'); c.width = 900; c.height = 300;
      const x = c.getContext('2d');
      x.fillStyle = '#eef4ff'; x.fillRect(0, 0, 900, 300);
      x.fillStyle = '#123a7a'; x.font = '700 64px "Arimo"'; x.fillText('Spring sale today', 60, 130);
      x.font = '400 44px "Arimo"'; x.fillText('All tickets half price', 60, 220);
      const jpg = await new Promise((r) => c.toBlob((b) => b.arrayBuffer().then((a) => r(new Uint8Array(a))), 'image/jpeg', 0.92));
      const img = await doc.embedJpg(jpg);
      page.drawImage(img, { x: 72, y: 450, width: 360, height: 120 });
      page.drawText('Thank you all for coming.', { x: 72, y: 400, size: 12, font: helv });
      return doc.save();
    },
    model
  };
})();

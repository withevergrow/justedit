'use strict';
/* Text styles from page pixels (assets/js/le-ocr-style.js, plan contract C2; spec 4.1 and 4.2). Every case draws a
 * synthetic page in the browser with known fonts and styles, then checks what analyze(), paragraphs(), mask() and
 * inpaint() recover. Tolerances:
 *   family      exact (Arimo, Tinos, the monospace face) on 36 px lines; 90% of the lines of a 40-line page
 *   size        within 5% of the drawn size (0.7 px at 12 and 14 px, drawn four times larger and shrunk like a scan,
 *               because the browser snaps small glyphs to the pixel grid); points = pixels x 72 / dpi
 *   bold        only the bold lines and words; italic: slant 0.08 or more only for slanted lines
 *   colour      deltaE 10 of the drawn ink; a coloured word is marked, black ones are not
 *   underline, strike and highlight (deltaE 10 of the drawn fill) on the right words only
 *   letter spacing within 0.03 em
 *   inpaint     no pixel inside the text boxes differs from the background by more than 24 in luminance (flat and
 *               shaded paper), no dark ink left on textured paper, and nothing changes outside the returned region
 *   speed       a 40-line A4 page at 150 dpi in under 1.2 s here (about 300 ms on a desktop; the time is printed). */
const cases = {};

async function stylePage(h, browser, base) {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await h.need(page, ['ocrstyle']);
  await page.evaluate(async () => { await LE.ocrStyle.ready(); await document.fonts.ready; });
  await page.evaluate(HELPERS);
  return page;
}

/* In-page helpers: draw() paints lines word by word and returns the boxes analyze() takes. */
const HELPERS = () => {
  window.__draw = function (o) {
    /* scale: draw at that many times the size and shrink, like a scan (no glyph hinting at small sizes) */
    const k = o.scale || 1;
    let c = document.createElement('canvas');
    c.width = (o.w || 1400) * k; c.height = (o.h || 400) * k;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.scale(k, k);
    ctx.fillStyle = o.paper || '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    if (o.background) o.background(ctx, c);
    const lines = (o.lines || []).map((l) => {
      const size = l.size || 36, fam = l.font || '"Arimo"';
      const font = (wb, it) => (it ? 'italic ' : '') + (wb ? 700 : 400) + ' ' + size + 'px ' + fam;
      const sp = (l.spacing || 0) * size;
      ctx.letterSpacing = sp + 'px';
      ctx.textBaseline = 'alphabetic';
      const words = l.text.split(' ');
      let x = l.x != null ? l.x : 40;
      const y = l.y;
      const out = [];
      ctx.font = font(l.bold, l.italic);
      const space = ctx.measureText(' ').width;
      words.forEach((wd, i) => {
        const bold = l.bold || (l.boldWords || []).includes(i), it = l.italic || (l.italicWords || []).includes(i);
        ctx.font = font(bold, it);
        const m = ctx.measureText(wd), wdt = m.width - sp;
        if ((l.highlightWords || {})[i]) { ctx.fillStyle = l.highlightWords[i]; ctx.fillRect(x - 3, y - size * 0.86, wdt + 6, size * 1.14); }
        ctx.fillStyle = (l.colorWords || {})[i] || l.color || '#111111';
        ctx.fillText(wd, x, y);
        const th = Math.max(1, Math.round(size * 0.06));
        if (l.underline || (l.underlineWords || []).includes(i)) ctx.fillRect(x, Math.round(y + size * 0.1), wdt, th);
        if (l.strike || (l.strikeWords || []).includes(i)) ctx.fillRect(x, Math.round(y - size * 0.3), wdt, th);
        const a = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight;
        out.push({ text: wd, bbox: { x: x - a - 1, y: y - size * 0.82, w: a + r + 2, h: size * 1.1 } });
        x += m.width + space;
      });
      ctx.letterSpacing = '0px';
      const x0 = out[0].bbox.x - 2, x1 = out[out.length - 1].bbox.x + out[out.length - 1].bbox.w + 2;
      return { text: l.text, bbox: { x: x0, y: y - size * 0.95, w: x1 - x0, h: size * 1.3 }, words: out };
    });
    if (k !== 1) {
      const f = document.createElement('canvas'); f.width = o.w || 1400; f.height = o.h || 400;
      const fx = f.getContext('2d', { willReadFrequently: true }); fx.imageSmoothingQuality = 'high'; fx.drawImage(c, 0, 0, f.width, f.height);
      c = f;
    }
    return { canvas: c, lines };
  };
  window.__lum = (d, i) => (54 * d[i] + 183 * d[i + 1] + 19 * d[i + 2]) >> 8;
  window.__dE = (a, b) => LE.ocrStyle._internals.deltaE(a, b);
};

const SENT = 'The quick brown fox jumps over the lazy dog 1234';

cases['nothing loads it before it is asked for; the API matches the contract'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.modules);
  h.assert.equal(await page.evaluate(() => LE.modules.has('ocrstyle')), true, 'the loader map lists ocrstyle');
  h.assert.equal(await page.evaluate(() => !!(LE.ocrStyle) || LE.modules.loaded('ocrstyle')), false, 'loaded before it was asked for');
  await h.need(page, ['ocrstyle']);
  const api = await page.evaluate(() => {
    const S = LE.ocrStyle, I = S._internals;
    return {
      fns: ['analyze', 'paragraphs', 'inpaint', 'mask'].every((k) => typeof S[k] === 'function'),
      internals: ['otsu', 'paperOf', 'inkOf', 'shearScore', 'iou', 'renderLine', 'deltaE', 'fitSpacing'].every((k) => typeof I[k] === 'function'),
      otsu: (() => { const hh = new Array(256).fill(0); hh[30] = 500; hh[220] = 1500; return I.otsu(hh); })(),
      dE: Math.round(I.deltaE('#ffffff', '#000000')),
      same: I.deltaE([10, 20, 30], '#0a141e'),
      iou: I.iou(new Uint8Array([1, 1, 0, 0]), new Uint8Array([1, 0, 1, 0])),
      fit: I.fitSpacing(1100, 1000, 50, 20), fit0: I.fitSpacing(1003, 1000, 50, 20), fitMax: I.fitSpacing(3000, 1000, 10, 20)
    };
  });
  h.assert(api.fns && api.internals, 'missing functions');
  h.assert(api.otsu >= 30 && api.otsu < 220, 'otsu between the modes: ' + api.otsu);
  h.assert.equal(api.dE, 100, 'deltaE white/black');
  h.assert(api.same < 0.01, 'deltaE of equal colours');
  h.assert(Math.abs(api.iou - 1 / 3) < 1e-9, 'iou');
  h.assert.equal(api.fit, 0.1, 'fitSpacing'); h.assert.equal(api.fit0, 0, 'fitSpacing snaps small values'); h.assert.equal(api.fitMax, 0.15, 'fitSpacing clamps');
  h.assert.noErrors(page);
};

cases['family, size and the page: Arimo, Tinos and the monospace face'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const mono = LE.ocrStyle._internals.families()[2].name;
    const d = __draw({ h: 520, lines: [
      { text: SENT, font: '"Arimo"', size: 36, y: 80 },
      { text: SENT, font: '"Tinos"', size: 36, y: 200 },
      { text: 'int main(void) { return 0; } // mono', font: '"' + mono + '"', size: 36, y: 320 },
      { text: SENT, font: '"Arimo"', size: 22, y: 420 }
    ] });
    const res = LE.ocrStyle.analyze(d.canvas, d.lines, { dpi: 144 });
    const small = __draw({ h: 120, scale: 4, lines: [{ text: 'Small print at fourteen pixels', font: '"Tinos"', size: 14, y: 60 }, { text: 'Small print at twelve pixels', font: '"Arimo"', size: 12, y: 90 }] });
    res.lines = res.lines.concat(LE.ocrStyle.analyze(small.canvas, small.lines, { dpi: 144 }).lines);
    return { mono, res };
  }, SENT);
  const L = r.res.lines;
  h.assert.equal(L[0].family, 'Arimo', 'sans line');
  h.assert.equal(L[1].family, 'Tinos', 'serif line');
  h.assert.equal(L[2].family, r.mono, 'mono line'); h.assert(L[2].mono === true && L[0].mono === false, 'mono flag');
  h.assert.equal(L[3].family, 'Arimo', 'small sans line');
  h.assert.equal(L[4].family, 'Tinos', 'small serif line'); h.assert.equal(L[5].family, 'Arimo', 'small sans line');
  [[0, 36], [1, 36], [2, 36], [3, 22], [4, 14], [5, 12]].forEach(([i, px]) => {
    h.assert(Math.abs(L[i].sizePx - px) <= Math.max(0.05 * px, 0.7), 'line ' + i + ' size ' + L[i].sizePx + ' px, drawn ' + px);
    h.assert(Math.abs(L[i].size - L[i].sizePx * 0.5) < 0.11, 'points at 144 dpi: ' + L[i].size);
  });
  L.forEach((s, i) => { h.assert(!s.italic && s.weight === 400, 'line ' + i + ' is regular upright: ' + JSON.stringify(s)); h.assert.equal(s.paper, '#ffffff'); });
  h.assert.equal(r.res.page.paper, '#ffffff');
  h.assert(['Arimo', 'Tinos'].includes(r.res.page.family), 'page family');
  h.assert.noErrors(page);
};

cases['generic fonts: without the library faces, serif, sans and monospace still map to Tinos, Arimo and Cousine'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await h.need(page, ['ocrstyle']);
  await page.evaluate(HELPERS);
  const r = await page.evaluate((SENT) => {
    const saved = LE.fonts; LE.fonts = null;   /* no library: the generic stacks */
    const d = __draw({ h: 400, lines: [
      { text: SENT, font: 'Arial, "Liberation Sans", sans-serif', size: 36, y: 80 },
      { text: SENT, font: '"Times New Roman", "Liberation Serif", serif', size: 36, y: 200 },
      { text: 'int main(void) { return 0; } // mono', font: '"Courier New", "Liberation Mono", monospace', size: 36, y: 320 }
    ] });
    const res = LE.ocrStyle.analyze(d.canvas, d.lines, {});
    LE.fonts = saved;
    return { fams: res.lines.map((l) => l.family), loaded: LE.ocrStyle._internals.families().map((f) => f.name) };
  }, SENT);
  h.assert.equal(r.fams[0], 'Arimo', 'sans: ' + r.fams);
  h.assert.equal(r.fams[1], 'Tinos', 'serif: ' + r.fams);
  h.assert(/^(Cousine|Courier Prime)$/.test(r.fams[2]), 'mono: ' + r.fams);
  h.assert.noErrors(page);
};

cases['bold lines and words against the page median; a lone bold line too'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const d = __draw({ h: 640, lines: [
      { text: SENT, size: 30, y: 60 }, { text: SENT, size: 30, y: 130, bold: true }, { text: SENT, size: 30, y: 200 },
      { text: 'Every word here is regular except one', size: 30, y: 270, boldWords: [3] },
      { text: SENT, font: '"Tinos"', size: 30, y: 340 }, { text: SENT, font: '"Tinos"', size: 30, y: 410, bold: true },
      { text: SENT, size: 30, y: 480 }, { text: SENT, size: 30, y: 550 }
    ] });
    const all = LE.ocrStyle.analyze(d.canvas, d.lines, {});
    const one = __draw({ h: 120, lines: [{ text: SENT, size: 30, y: 60, bold: true }] });
    const lone = LE.ocrStyle.analyze(one.canvas, one.lines, {});
    const reg = __draw({ h: 120, lines: [{ text: SENT, size: 30, y: 60 }] });
    const loneReg = LE.ocrStyle.analyze(reg.canvas, reg.lines, {});
    return { w: all.lines.map((l) => l.weight), words: all.lines[3].words, fam: all.lines.map((l) => l.family), lone: lone.lines[0].weight, loneReg: loneReg.lines[0].weight };
  }, SENT);
  h.assert.equal(JSON.stringify(r.w), JSON.stringify([400, 700, 400, 400, 400, 700, 400, 400]), 'line weights');
  h.assert.equal(r.words[3].weight, 700, 'the bold word: ' + JSON.stringify(r.words));
  h.assert(r.words.every((w, i) => i === 3 || w.weight == null), 'only that word: ' + JSON.stringify(r.words));
  h.assert.equal(r.fam[5], 'Tinos', 'bold serif keeps its family');
  h.assert.equal(r.fam[1], 'Arimo', 'bold sans keeps its family');
  h.assert.equal(r.lone, 700, 'a page with one bold line');
  h.assert.equal(r.loneReg, 400, 'a page with one regular line');
};

cases['italic by slant: true italics and slanted sans, upright text stays upright'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const d = __draw({ h: 420, lines: [
      { text: SENT, font: '"Tinos"', size: 34, y: 60, italic: true }, { text: SENT, font: '"Tinos"', size: 34, y: 140 },
      { text: SENT, font: '"Arimo"', size: 34, y: 220, italic: true }, { text: SENT, font: '"Arimo"', size: 34, y: 300 },
      { text: 'Only the fourth word leans here', font: '"Tinos"', size: 34, y: 380, italicWords: [3] }
    ] });
    const res = LE.ocrStyle.analyze(d.canvas, d.lines, {});
    return res.lines.map((l) => ({ italic: l.italic, slant: l.slant, fam: l.family, words: l.words }));
  }, SENT);
  h.assert.equal(r.map((l) => l.italic).join(), 'true,false,true,false,false', 'italic lines: ' + JSON.stringify(r.map((l) => l.slant)));
  h.assert(r[0].slant >= 0.1 && r[2].slant >= 0.1 && Math.abs(r[1].slant) < 0.05 && Math.abs(r[3].slant) < 0.05, 'slants: ' + r.map((l) => l.slant));
  h.assert.equal(r[0].fam, 'Tinos', 'italic serif family');
  h.assert.equal(r[4].words[3].italic, true, 'the italic word: ' + JSON.stringify(r[4].words));
  h.assert(r[4].words.every((w, i) => i === 3 || w.italic == null), 'only that word');
};

/* Upright words full of diagonal strokes (v, w, y) once read as italic on a real scan ("every" in "Water the beans every
   morning", slant 0.35 at the edge of the search). A slant at the edge of the search is not a lean, and a single word
   needs a clear lean (0.12 or more) to differ from its line. A real italic word in an upright line still counts. */
cases['italic by slant: upright words with diagonal strokes stay upright on a scan; one italic word in a line still counts'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate(() => {
    const d = __draw({ h: 520, scale: 2, lines: [
      { text: 'Water the beans every morning', font: '"Arimo"', size: 29, y: 60 },
      { text: 'Every wavy yellow vine swayed', font: '"Arimo"', size: 29, y: 130 },
      { text: 'Very heavy waves were everywhere', font: '"Tinos"', size: 29, y: 200 },
      { text: 'Wyvern ivy away by Tuesday', font: '"Arimo"', size: 34, y: 270 },
      { text: 'Bring your gloves kindly please', font: '"Arimo"', size: 29, y: 340, italicWords: [2] },
      { text: 'Only the fourth word leans here', font: '"Tinos"', size: 29, y: 410, italicWords: [3] },
      { text: 'Every wavy yellow vine swayed', font: '"Arimo"', size: 29, y: 480, italic: true }
    ] });
    /* like a scan: a little blur and paper noise */
    const c = document.createElement('canvas'); c.width = d.canvas.width; c.height = d.canvas.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.filter = 'blur(0.9px)'; x.drawImage(d.canvas, 0, 0); x.filter = 'none';
    const im = x.getImageData(0, 0, c.width, c.height);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < im.data.length; i += 4) { const n = (rnd() - 0.5) * 18; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; }
    x.putImageData(im, 0, 0);
    return LE.ocrStyle.analyze(c, d.lines, {}).lines.map((l) => ({ italic: l.italic, slant: l.slant, words: l.words.map((w) => w.italic == null ? null : w.italic) }));
  });
  const tag = (i) => JSON.stringify(r[i]);
  [0, 1, 2, 3].forEach((i) => h.assert(!r[i].italic && r[i].words.every((w) => w == null), 'upright line ' + i + ' has no italic word: ' + tag(i)));
  h.assert(!r[4].italic && r[4].words[2] === true && r[4].words.every((w, i) => i === 2 || w == null), 'the italic word "gloves" alone: ' + tag(4));
  h.assert(!r[5].italic && r[5].words[3] === true && r[5].words.every((w, i) => i === 3 || w == null), 'the italic word "leans" alone: ' + tag(5));
  h.assert(r[6].italic === true, 'a whole italic line with diagonal letters is italic: ' + tag(6));
};

cases['colour, coloured words, highlight, underline and strike'] =async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const d = __draw({ h: 560, lines: [
      { text: SENT, size: 32, y: 60, color: '#c0392b' },
      { text: 'Black text with one blue word inside', size: 32, y: 140, colorWords: { 4: '#1f5fd1' } },
      { text: 'A highlighted word sits in this line', size: 32, y: 220, highlightWords: { 1: '#ffeb3b' } },
      { text: 'This whole line is underlined text', size: 32, y: 300, underline: true },
      { text: 'Only this word is underlined here', size: 32, y: 380, underlineWords: [2] },
      { text: 'This whole line is struck through', size: 32, y: 460, strike: true },
      { text: SENT, size: 32, y: 530 }
    ] });
    const res = LE.ocrStyle.analyze(d.canvas, d.lines, {});
    return res.lines;
  }, SENT);
  const dE = async (a, b) => page.evaluate(([a, b]) => __dE(a, b), [a, b]);
  h.assert(await dE(r[0].color, '#c0392b') < 10, 'red line: ' + r[0].color);
  h.assert(await dE(r[1].color, '#111111') < 10, 'black line: ' + r[1].color);
  h.assert(r[1].words[4].color && await dE(r[1].words[4].color, '#1f5fd1') < 10, 'blue word: ' + JSON.stringify(r[1].words));
  h.assert(r[1].words.every((w, i) => i === 4 || !w.color), 'only the blue word has a colour');
  h.assert(r[2].words[1].highlight && await dE(r[2].words[1].highlight, '#ffeb3b') < 10, 'highlight: ' + JSON.stringify(r[2].words));
  h.assert(!r[2].highlight && r[2].words.every((w, i) => i === 1 || !w.highlight), 'only that word is highlighted');
  h.assert(await dE(r[2].words[1].color || r[2].color, '#111111') < 12, 'text on the highlight is still black');
  h.assert(r[3].underline === true && !r[3].strike, 'underlined line: ' + JSON.stringify(r[3]));
  h.assert(!r[4].underline && r[4].words[2].underline === true && r[4].words.every((w, i) => i === 2 || !w.underline), 'underlined word: ' + JSON.stringify(r[4].words));
  h.assert(r[5].strike === true && !r[5].underline, 'struck line: ' + JSON.stringify(r[5]));
  h.assert(!r[6].underline && !r[6].strike && !r[6].highlight, 'plain line has no decoration');
  h.assert(Math.abs(r[3].sizePx - 32) / 32 <= 0.05 && Math.abs(r[5].sizePx - 32) / 32 <= 0.05, 'rules do not change the size: ' + r[3].sizePx + ', ' + r[5].sizePx);
};

cases['letter spacing, light text on dark paper, a slightly rotated line'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const d = __draw({ h: 420, lines: [
      { text: SENT, size: 30, y: 60, spacing: 0.08 }, { text: SENT, size: 30, y: 140, spacing: -0.04 }, { text: SENT, size: 30, y: 220 },
      { text: SENT, font: '"Tinos"', size: 30, y: 300, spacing: 0.12 }
    ] });
    const a = LE.ocrStyle.analyze(d.canvas, d.lines, {}).lines;
    const dark = __draw({ h: 120, paper: '#1d2733', lines: [{ text: SENT, size: 32, y: 70, color: '#f4f4f4' }] });
    const b = LE.ocrStyle.analyze(dark.canvas, dark.lines, {}).lines[0];
    /* the same line drawn rotated by 2 degrees, with its quad */
    const c = document.createElement('canvas'); c.width = 1400; c.height = 260;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const ang = 2 * Math.PI / 180; x.translate(60, 100); x.rotate(ang); x.fillStyle = '#111'; x.font = '400 34px "Tinos"'; x.fillText(SENT, 0, 0);
    const m = x.measureText(SENT); x.setTransform(1, 0, 0, 1, 0, 0);
    const pt = (u, v) => [60 + u * Math.cos(ang) - v * Math.sin(ang), 100 + u * Math.sin(ang) + v * Math.cos(ang)];
    const L = -2, R = m.width + 2, T = -34 * 0.95, B = 34 * 0.35;
    const rot = LE.ocrStyle.analyze(c, [{ text: SENT, quad: [pt(L, T), pt(R, T), pt(R, B), pt(L, B)] }], {}).lines[0];
    return { sp: a.map((l) => l.letterSpacing), fam: a.map((l) => l.family), dark: b, rot };
  }, SENT);
  [[0, 0.08], [1, -0.04], [2, 0], [3, 0.12]].forEach(([i, em]) => h.assert(Math.abs(r.sp[i] - em) <= 0.03, 'line ' + i + ' spacing ' + r.sp[i] + ', drawn ' + em));
  h.assert.equal(r.fam[0], 'Arimo', 'spaced sans keeps its family');
  h.assert(await page.evaluate((c) => __dE(c, '#f4f4f4'), r.dark.color) < 10, 'light ink: ' + r.dark.color);
  h.assert(await page.evaluate((c) => __dE(c, '#1d2733'), r.dark.paper) < 6, 'dark paper: ' + r.dark.paper);
  h.assert(Math.abs(r.dark.sizePx - 32) / 32 <= 0.05, 'size on dark paper: ' + r.dark.sizePx);
  h.assert.equal(r.rot.family, 'Tinos', 'rotated family');
  h.assert(Math.abs(r.rot.sizePx - 34) / 34 <= 0.06 && !r.rot.italic, 'rotated size and slant: ' + JSON.stringify(r.rot));
};

cases['a scan-like page (blur, warm paper, noise) keeps family, size, weight, slant and underline'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const d = __draw({ h: 520, lines: [
      { text: SENT, font: '"Arimo"', size: 30, y: 60 }, { text: SENT, font: '"Tinos"', size: 30, y: 130 },
      { text: SENT, font: '"Tinos"', size: 30, y: 200, bold: true }, { text: SENT, font: '"Arimo"', size: 30, y: 270, italic: true },
      { text: SENT, font: '"Tinos"', size: 30, y: 340 }, { text: SENT, font: '"Arimo"', size: 30, y: 410 }, { text: SENT, font: '"Tinos"', size: 30, y: 480, underline: true }
    ] });
    const c = document.createElement('canvas'); c.width = d.canvas.width; c.height = d.canvas.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.filter = 'blur(1.1px)'; x.drawImage(d.canvas, 0, 0); x.filter = 'none';
    const im = x.getImageData(0, 0, c.width, c.height);
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < im.data.length; i += 4) { const n = (rnd() - 0.5) * 24; im.data[i] = im.data[i] * 0.96 + n; im.data[i + 1] = im.data[i + 1] * 0.94 + n; im.data[i + 2] = im.data[i + 2] * 0.88 + n; }
    x.putImageData(im, 0, 0);
    return LE.ocrStyle.analyze(c, d.lines, {});
  }, SENT);
  const L = r.lines, want = ['Arimo', 'Tinos', 'Tinos', 'Arimo', 'Tinos', 'Arimo', 'Tinos'];
  const right = L.filter((l, i) => l.family === want[i]).length;
  h.assert(right >= 6, 'families: ' + L.map((l) => l.family).join());
  h.assert(L.every((l) => Math.abs(l.sizePx - 30) <= 1.5), 'sizes: ' + L.map((l) => l.sizePx).join());
  h.assert.equal(L.map((l) => l.weight).join(), '400,400,700,400,400,400,400', 'weights');
  h.assert.equal(L.map((l) => l.italic).join(), 'false,false,false,true,false,false,false', 'slant: ' + L.map((l) => l.slant).join());
  h.assert(L[6].underline === true && L.slice(0, 6).every((l) => !l.underline), 'underline');
  h.assert(await page.evaluate((p) => __dE(p, '#f5f0e0'), r.page.paper) < 4, 'paper ' + r.page.paper);
};

cases['paragraphs: alignment, line height, indents, lists and headings'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await h.need(page, ['ocrstyle']);
  const r = await page.evaluate(() => {
    const lines = [], styles = [];
    const add = (text, x, y, w, size, st) => { lines.push({ text, bbox: { x, y: y - size * 0.8, w, h: size * 1.1 }, baseline: { x0: x, y0: y, x1: x + w, y1: y } }); styles.push(Object.assign({ size, weight: 400, family: 'Arimo' }, st || {})); };
    let y = 60;
    add('A big title', 200, y, 200, 24, { weight: 700 }); y += 50;
    /* left, ragged, line height 1.4 at size 10 */
    [460, 430, 470, 200].forEach((w, i) => { add('Left aligned line number ' + i + ' of the paragraph', 72, y, w, 10); y += 14; }); y += 12;
    /* justified with a first-line indent */
    [440, 468, 468, 300].forEach((w, i) => { add('Justified text line ' + i + ' of this paragraph here', i ? 72 : 100, y, w, 10); y += 13; }); y += 12;
    /* centred */
    [300, 200, 260].forEach((w) => { add('Centred line', 306 - w / 2, y, w, 10); y += 12; }); y += 12;
    /* right */
    [300, 200, 260].forEach((w) => { add('Right aligned line', 540 - w, y, w, 10); y += 12; }); y += 12;
    /* a list: two items, the first wraps with a hanging indent */
    add('• First item that is long enough to wrap', 72, y, 450, 10); y += 12;
    add('onto a second line under the text', 84, y, 300, 10); y += 12;
    add('• Second item', 72, y, 120, 10); y += 12;
    add('2. A numbered item', 72, y, 150, 10); y += 30;
    add('A centred single line', 236, y, 140, 10);
    return LE.ocrStyle.paragraphs(lines, styles, { width: 612, height: 792 });
  });
  const P = r;
  h.assert.equal(P.length, 9, 'paragraphs: ' + JSON.stringify(P.map((p) => p.lines)));
  h.assert(P[0].heading === 1 && P.slice(1).every((p) => !p.heading), 'one heading: ' + JSON.stringify(P.map((p) => p.heading)));
  h.assert.equal(P[1].align, 'left', 'ragged');
  h.assert(Math.abs(P[1].lineHeight - 1.4) < 0.05, 'line height ' + P[1].lineHeight);
  h.assert.equal(P[2].align, 'justify', 'justified');
  h.assert(Math.abs(P[2].firstIndent - 28) < 0.5 && P[2].indent === 0, 'first-line indent ' + P[2].firstIndent + ' / ' + P[2].indent);
  h.assert.equal(P[3].align, 'center', 'centred');
  h.assert.equal(P[4].align, 'right', 'right');
  h.assert.equal(JSON.stringify(P[5].lines), JSON.stringify([15, 16]), 'list item with its wrapped line');
  h.assert(P[5].list && P[5].list.marker === '•' && P[6].list && P[7].list && P[7].list.marker === '2.', 'list markers: ' + JSON.stringify(P.map((p) => p.list)));
  h.assert(Math.abs(P[5].firstIndent + 12) < 0.5, 'hanging indent ' + P[5].firstIndent);
  h.assert.equal(P[8].align, 'center', 'a single centred line');
};

cases['mask() and inpaint(): text gone, the paper kept, nothing outside the region touched'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate((SENT) => {
    const out = {};
    const check = (d, quads, expect) => {
      const ctx = d.canvas.getContext('2d');
      const before = ctx.getImageData(0, 0, d.canvas.width, d.canvas.height).data.slice();
      const res = LE.ocrStyle.inpaint(d.canvas, quads, { lineHeight: 40 });
      const after = ctx.getImageData(0, 0, d.canvas.width, d.canvas.height).data;
      const W = d.canvas.width, g = res.region;
      let outside = 0, worst = 0, dark = 0;
      for (let y = 0; y < d.canvas.height; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, inR = x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h;
        if (!inR && (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2])) outside++;
      }
      quads.forEach((b) => {
        for (let y = Math.ceil(b.y); y < b.y + b.h; y++) for (let x = Math.ceil(b.x); x < b.x + b.w; x++) {
          const i = (y * W + x) * 4, L = __lum(after, i), e = expect(x, y);
          if (Math.abs(L - e) > worst) worst = Math.abs(L - e);
          if (L < 90) dark++;
        }
      });
      return { changed: res.changed, outside, worst, dark, region: g, textured: res.textured, quads: quads.map((q) => q) };
    };
    /* flat paper, one word and one whole line */
    const a = __draw({ h: 300, lines: [{ text: SENT, size: 34, y: 80 }, { text: 'Keep this line exactly as it is', size: 34, y: 200 }] });
    const keepBefore = a.canvas.getContext('2d').getImageData(0, 160, 1400, 80).data.slice();
    out.flat = check(a, [a.lines[0].words[2].bbox, a.lines[0].words[3].bbox], () => 255);
    const keepAfter = a.canvas.getContext('2d').getImageData(0, 160, 1400, 80).data;
    out.kept = keepBefore.every((v, i) => v === keepAfter[i]);
    /* shaded paper (a vertical gradient) */
    const grad = (ctx, c) => { const g = ctx.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#f6efe0'); g.addColorStop(1, '#c9bfa8'); ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height); };
    const b = __draw({ h: 300, background: grad, lines: [{ text: SENT, size: 34, y: 150 }] });
    const ref = document.createElement('canvas'); ref.width = 1400; ref.height = 300; const rc = ref.getContext('2d'); grad(rc, ref);
    const refD = rc.getImageData(0, 0, 1400, 300).data;
    out.shaded = check(b, [b.lines[0].bbox], (x, y) => __lum(refD, (y * 1400 + x) * 4));
    /* highlighted word: the fill keeps the highlight */
    const c = __draw({ h: 200, lines: [{ text: 'A highlighted word here', size: 34, y: 100, highlightWords: { 1: '#ffeb3b' } }] });
    const hb = c.lines[0].words[1].bbox;
    out.highlight = check(c, [hb], () => (54 * 255 + 183 * 235 + 19 * 59) >> 8);
    /* textured paper (noise): masked diffusion, and no dark ink left */
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const noise = (ctx, cv) => { const im = ctx.getImageData(0, 0, cv.width, cv.height); for (let i = 0; i < im.data.length; i += 4) { const v = 150 + rnd() * 80; im.data[i] = v; im.data[i + 1] = v - 4; im.data[i + 2] = v - 10; } ctx.putImageData(im, 0, 0); };
    const t = __draw({ h: 200, background: noise, lines: [{ text: SENT, size: 34, y: 100, color: '#000000' }] });
    out.textured = check(t, [t.lines[0].bbox], () => 186);
    /* mask() of one word */
    const m0 = __draw({ h: 200, lines: [{ text: 'Mask', size: 40, y: 100 }] });
    const mk = LE.ocrStyle.mask(m0.canvas, m0.lines[0].words[0].bbox);
    let on = 0; for (let i = 0; i < mk.mask.length; i++) on += mk.mask[i];
    out.mask = { on, n: mk.mask.length, ink: mk.ink, paper: mk.paper, w: mk.w, h: mk.h };
    out.empty = LE.ocrStyle.inpaint(m0.canvas, [], {});
    return out;
  }, SENT);
  h.assert(r.flat.changed && r.flat.outside === 0 && r.flat.worst <= 24, 'flat paper: ' + JSON.stringify(r.flat));
  h.assert(r.kept, 'the other line is untouched');
  h.assert(r.shaded.changed && r.shaded.outside === 0 && r.shaded.worst <= 24, 'shaded paper: ' + JSON.stringify(r.shaded));
  h.assert(r.highlight.changed && r.highlight.outside === 0 && r.highlight.worst <= 24, 'highlight kept: ' + JSON.stringify(r.highlight));
  h.assert(r.textured.changed && r.textured.outside === 0 && r.textured.dark === 0 && r.textured.textured, 'textured paper: ' + JSON.stringify(r.textured));
  const g = r.flat.region;
  h.assert(g.w > 0 && g.h > 0 && g.w < 700, 'region is around the two words: ' + JSON.stringify(g));
  h.assert(r.mask.on > 40 && r.mask.on < r.mask.n * 0.6, 'mask covers the glyphs: ' + JSON.stringify(r.mask));
  h.assert(r.mask.paper === '#ffffff' && await page.evaluate((c) => __dE(c, '#111111'), r.mask.ink) < 10, 'mask colours: ' + JSON.stringify(r.mask));
  h.assert(r.empty.changed === false, 'nothing to do');
  h.assert.noErrors(page);
};

cases['a 40-line A4 page at 150 dpi is fast and consistent'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate(() => {
    const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat'.split(' ');
    const lines = [];
    for (let i = 0; i < 40; i++) { const t = []; for (let j = 0; j < 12; j++) t.push(words[(i * 7 + j * 3) % words.length]); lines.push({ text: t.join(' '), font: i < 20 ? '"Tinos"' : '"Arimo"', size: 23, y: 120 + i * 38, x: 120, bold: i === 5 }); }
    const d = __draw({ w: 1240, h: 1754, lines });
    LE.ocrStyle.analyze(d.canvas, d.lines.slice(0, 2), { dpi: 150 }); /* warm the code paths */
    const runs = [];
    let res;
    for (let k = 0; k < 3; k++) { const t0 = performance.now(); res = LE.ocrStyle.analyze(d.canvas, d.lines, { dpi: 150 }); runs.push(performance.now() - t0); }
    runs.sort((a, b) => a - b);
    return { ms: runs[1], fams: res.lines.map((l) => l.family), sizes: res.lines.map((l) => l.size), bold: res.lines.map((l) => l.weight), page: res.page };
  });
  console.log('       ocr-style: 40-line A4 page at 150 dpi analysed in ' + Math.round(r.ms) + ' ms (median of 3)');
  const right = r.fams.filter((f, i) => f === (i < 20 ? 'Tinos' : 'Arimo')).length;
  h.assert(right >= 36, 'families right on ' + right + ' of 40: ' + r.fams.join());
  const pt = 23 * 72 / 150;
  h.assert(r.sizes.every((s) => Math.abs(s - pt) / pt <= 0.05), 'sizes near ' + pt.toFixed(2) + ' pt: ' + r.sizes.join());
  h.assert(Math.abs(r.page.bodySize - pt) <= 0.5, 'body size ' + r.page.bodySize);
  h.assert.equal(r.bold.filter((w) => w === 700).length, 1, 'one bold line: ' + r.bold.join());
  h.assert.equal(r.bold[5], 700, 'line 6 is bold');
  h.assert(r.ms < 1200, 'analyse time ' + Math.round(r.ms) + ' ms');
};

cases['inpaint(): lines far apart are cleaned in small regions, not one region over the whole picture'] = async ({ browser, base, h }) => {
  const page = await stylePage(h, browser, base);
  const r = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 2480; c.height = 3508;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#111'; x.font = '40px Arial';
    const quads = [];
    for (const y of [200, 260, 3200, 3260]) { x.fillText('Invoice 4471 was paid in part on 12 March', 200, y); quads.push([[190, y - 36], [1100, y - 36], [1100, y + 10], [190, y + 10]]); }
    let biggest = 0;
    const orig = x.getImageData.bind(x);
    x.getImageData = (a, b, w, hh) => { biggest = Math.max(biggest, w * hh); return orig(a, b, w, hh); };
    const res = LE.ocrStyle.inpaint(c, quads, { lineHeight: 46 });
    x.getImageData = orig;
    const g = orig(190, 160, 900, 120).data; let dark = 0;
    for (let i = 0; i < g.length; i += 4) if (g[i] < 100) dark++;
    return { biggest, all: c.width * c.height, changed: res.changed, region: res.region, dark };
  });
  h.assert(r.changed && r.dark === 0, 'the words are gone: ' + JSON.stringify(r));
  h.assert(r.biggest < r.all * 0.1, 'largest region read ' + r.biggest + ' of ' + r.all + ' pixels');
  h.assert(r.region.y < 200 && r.region.y + r.region.h > 3260, 'the region covers both groups: ' + JSON.stringify(r.region));
};

module.exports = cases;

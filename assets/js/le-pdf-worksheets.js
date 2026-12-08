/* JustEdit fillable worksheets for teachers (roadmap item 24). Eight designs, each a real PDF with form fields:
   short answers, a multiple-choice quiz, maths practice with digit boxes, vocabulary, a reading response, exit
   tickets, a spelling test and a trip permission slip. LE.pdfWorksheets.make(id, options) → PDF bytes (content drawn
   with pdf-lib, fields written by LE.pdfForms so they behave like every other field the builder makes).
   PS.worksheets.open() is the gallery in the PDF Studio: live previews, a few inputs, then the worksheet opens as a
   new document, ready to fill, edit in Build form, or save. Loaded on demand (module "worksheets"). */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pdfWorksheets) return;

  var DESIGNS = [
    { id: 'lines', title: 'Short answers', desc: 'Questions with ruled answer lines.', accent: '#3949AB',
      defaults: { title: 'The Water Cycle', subject: 'Science · Year 5', instructions: 'Answer in full sentences. Use the words from today’s lesson.',
        items: 'What happens to water in a puddle when the sun heats it?\nName the process where water vapour cools and turns back into droplets.\nWhere can rain go after it falls on land? Give two places.\nWhy do clouds usually form high in the sky?\nDescribe one full journey of a water droplet through the cycle.', lines: 3 } },
    { id: 'quiz', title: 'Multiple-choice quiz', desc: 'Tap-to-choose bubbles and a score box.', accent: '#00796B',
      defaults: { title: 'Fractions Check-in', subject: 'Maths · Grade 4', instructions: 'Choose one answer for each question.',
        items: '1. Which fraction is the same as one half?\nA) 2/4\nB) 1/3\nC) 3/5\nD) 2/3\n2. What is 1/4 + 2/4?\nA) 3/8\nB) 3/4\nC) 1/2\nD) 2/8\n3. Which is the largest?\nA) 1/8\nB) 1/5\nC) 1/3\nD) 1/10\n4. A pizza has 8 slices. Sam eats 3. What fraction is left?\nA) 3/8\nB) 5/8\nC) 5/3\nD) 8/5\n5. Which fraction is shown by 6 out of 10 squares?\nA) 6/4\nB) 4/10\nC) 3/5\nD) 10/6\n6. What is 7/10 written as a decimal?\nA) 0.07\nB) 7.1\nC) 0.7\nD) 1.7' } },
    { id: 'maths', title: 'Maths practice', desc: 'Column sums with one box per digit.', accent: '#C2410C',
      defaults: { title: 'Column Addition', subject: 'Maths practice', instructions: 'Work out each sum. Write one digit in each box.', op: 'add', count: 16, digits: 2, seed: 7 } },
    { id: 'vocab', title: 'Vocabulary', desc: 'A table to define and use new words.', accent: '#7B1FA2',
      defaults: { title: 'Word Explorers', subject: 'English · Week 3', instructions: 'Explain each word in your own words, then use it in a sentence.', items: 'abundant\nfragile\nmeticulous\nresilient\nvivid\ncautious\nreluctant' } },
    { id: 'reading', title: 'Reading response', desc: 'Title, rating, summary and opinion.', accent: '#2E7D32',
      defaults: { title: 'Reading Response', subject: 'Independent reading', instructions: 'Fill this in when you finish your book.' } },
    { id: 'exit', title: 'Exit tickets', desc: 'Two 3-2-1 tickets per page to cut out.', accent: '#1565C0',
      defaults: { title: 'Exit Ticket', subject: 'Today’s lesson', instructions: '' } },
    { id: 'spelling', title: 'Spelling test', desc: 'Numbered lines with marking boxes.', accent: '#A16207',
      defaults: { title: 'Spelling Test', subject: 'List 12', instructions: 'Listen to each word, then write it on its line.', count: 20 } },
    { id: 'permission', title: 'Permission slip', desc: 'Trip consent with a signature field.', accent: '#455A64',
      defaults: { title: 'Trip Permission Slip', subject: 'Northfield Primary School', instructions: 'Please return this form to the class teacher by Friday.', event: 'Visit to the City Science Museum', when: 'Thursday 12 March, 9:00 to 15:00', cost: 'Free. Please bring a packed lunch.' } }
  ];
  function design(id) { for (var i = 0; i < DESIGNS.length; i++) if (DESIGNS[i].id === id) return DESIGNS[i]; return DESIGNS[0]; }
  function hex(c) { var n = parseInt(String(c).slice(1), 16); return global.PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }
  var INK = '#1B1F2A', MUTED = '#5B6272', RULE = '#A7ADBA', HAIR = '#D9DCE3', WASH = '#F4F5F8';
  function paper(p) { if (p === 'letter' || p === 'a4') return p; try { return /^en-(US|CA|PH)|^es-(US|MX)/.test(navigator.language || '') ? 'letter' : 'a4'; } catch (e) { return 'a4'; } }
  function str(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, max || 4000); }
  function lines(v) { return str(v, 20000).split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  /* WinAnsi only for the standard-font fallback: curly quotes stay (they are in WinAnsi), others become "?" */
  function rng(seed) { var s = (seed | 0) || 1; return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }

  function parseMcq(text) {
    var qs = [], cur = null;
    lines(text).forEach(function (s) {
      var opt = /^([A-Ha-h])[).:\]]\s*(.+)$/.exec(s);
      if (opt && cur) { cur.options.push({ letter: opt[1].toUpperCase(), text: opt[2] }); return; }
      cur = { q: s.replace(/^\d+[).:]\s*/, ''), options: [] };
      qs.push(cur);
    });
    return qs.filter(function (q) { return q.q; }).map(function (q) { if (!q.options.length) q.options = 'ABCD'.split('').map(function (l) { return { letter: l, text: '' }; }); return q; });
  }

  /* The canvas: top-down coordinates, a cursor, fonts, page breaks and the fields collected for LE.pdfForms. */
  async function Sheet(o, d0) {
    var P = global.PDFLib;
    var doc = await P.PDFDocument.create();
    var size = paper(o.paper) === 'letter' ? [612, 792] : [595.28, 841.89];
    var rep = { warnings: [] };
    var f = {
      serif: await LE.pdf.embedFont(doc, 'Fraunces', 600, false, rep),
      sans: await LE.pdf.embedFont(doc, 'Inter', 400, false, rep),
      bold: await LE.pdf.embedFont(doc, 'Inter', 600, false, rep)
    };
    var S = { doc: doc, W: size[0], H: size[1], M: 50, y: 0, page: null, pageNo: -1, fonts: f, fields: [], accent: d0.accent, o: o, d0: d0 };
    S.newPage = function (first) {
      S.page = doc.addPage(size);
      S.pageNo++;
      S.y = S.M;
      if (!first) {
        S.text(str(o.title, 120), S.M, S.M + 4, 9, f.bold, MUTED);
        S.text('Page ' + (S.pageNo + 1), S.W - S.M - S.width('Page ' + (S.pageNo + 1), 9, f.sans), S.M + 4, 9, f.sans, MUTED);
        S.rule(S.M, S.M + 12, S.W - 2 * S.M, HAIR, 0.6);
        S.y = S.M + 30;
      }
    };
    S.width = function (t, sz, font) { try { return (font || f.sans).widthOfTextAtSize(t, sz); } catch (e) { return t.length * sz * 0.5; } };
    S.safe = function (t, font) {
      t = str(t);
      try { (font || f.sans).encodeText(t); return t; } catch (e) { return t.replace(/[^\x20-\x7e -ÿ‘’“”–—…·•€]/g, '?'); }
    };
    /* baseline y, top-down */
    S.text = function (t, x, yb, sz, font, color, opts) {
      t = S.safe(t, font);
      S.page.drawText(t, Object.assign({ x: x, y: S.H - yb, size: sz, font: font || f.sans, color: hex(color || INK) }, opts || {}));
    };
    S.wrap = function (t, sz, font, maxW) {
      var words = S.safe(t, font).split(/\s+/), out = [], cur = '';
      words.forEach(function (w) { var n = cur ? cur + ' ' + w : w; if (S.width(n, sz, font) > maxW && cur) { out.push(cur); cur = w; } else cur = n; });
      if (cur) out.push(cur);
      return out;
    };
    S.para = function (t, x, sz, font, color, maxW, lh) {
      var ls = S.wrap(t, sz, font, maxW);
      ls.forEach(function (l) { S.y += sz * (lh || 1.4); S.text(l, x, S.y, sz, font, color); });
      return ls.length;
    };
    S.rule = function (x, y, w, color, th) { S.page.drawLine({ start: { x: x, y: S.H - y }, end: { x: x + w, y: S.H - y }, thickness: th || 0.8, color: hex(color || RULE) }); };
    S.box = function (x, y, w, h, opts) {
      opts = opts || {};
      S.page.drawRectangle({ x: x, y: S.H - y - h, width: w, height: h, color: opts.fill ? hex(opts.fill) : undefined, borderColor: opts.stroke ? hex(opts.stroke) : undefined, borderWidth: opts.stroke ? (opts.width || 0.8) : 0, borderDashArray: opts.dash || undefined });
    };
    S.circle = function (cx, cy, r, color, fill) { S.page.drawEllipse({ x: cx, y: S.H - cy, xScale: r, yScale: r, borderColor: hex(color || RULE), borderWidth: 0.9, color: fill ? hex(fill) : undefined }); };
    S.field = function (spec) { spec.page = S.pageNo; S.fields.push(spec); };
    S.need = function (h) { if (S.y + h > S.H - S.M) S.newPage(false); };
    /* The heading every design shares: subject eyebrow, title, Name / Class / Date. */
    S.header = function (opts) {
      opts = opts || {};
      S.newPage(true);
      S.box(0, 0, S.W, 6, { fill: S.accent });
      var eyebrow = str(o.subject, 80).toUpperCase();
      S.text(eyebrow, S.M, S.M + 6, 8.5, f.bold, S.accent, { characterSpacing: 1.2 });
      S.text(str(o.title, 80), S.M, S.M + 36, 25, f.serif, INK);
      S.y = S.M + 52;
      if (opts.nameRow !== false) {
        var cols = [['Name', 0.5], ['Class', 0.22], ['Date', 0.28]], x = S.M, full = S.W - 2 * S.M, gap = 14;
        var avail = full - gap * (cols.length - 1);
        cols.forEach(function (c) {
          var w = avail * c[1];
          S.text(c[0], x, S.y + 12, 8.5, f.bold, MUTED);
          var lw = S.width(c[0], 8.5, f.bold) + 8;
          S.rule(x + lw, S.y + 14, w - lw, RULE, 0.8);
          S.field({ type: c[0] === 'Date' ? 'date' : 'text', name: c[0], rect: { x: x + lw, y: S.y, w: w - lw, h: 14 }, style: 'clear', fontSize: 10, format: o.dateFormat });
          x += w + gap;
        });
        S.y += 26;
      }
      if (opts.score) {
        var bw = 96, bx = S.W - S.M - bw, by = S.M + 8;
        S.box(bx, by, bw, 36, { fill: WASH, stroke: HAIR });
        S.text('Score', bx + 10, by + 15, 8, f.bold, MUTED);
        S.text('/ ' + opts.score, bx + bw - 10 - S.width('/ ' + opts.score, 12, f.bold), by + 28, 12, f.bold, INK);
        S.field({ type: 'text', name: 'Score', rect: { x: bx + 8, y: by + 17, w: 46, h: 15 }, style: 'clear', align: 'center', fontSize: 12, maxLength: 4 });
      }
      var ins = str(o.instructions, 400);
      if (ins) {
        var ls = S.wrap(ins, 10, f.sans, S.W - 2 * S.M - 28);
        var h = ls.length * 14 + 14;
        S.box(S.M, S.y, S.W - 2 * S.M, h, { fill: WASH });
        S.box(S.M, S.y, 3, h, { fill: S.accent });
        ls.forEach(function (l, i) { S.text(l, S.M + 14, S.y + 17 + i * 14, 10, f.sans, INK); });
        S.y += h + 18;
      } else S.y += 8;
    };
    return S;
  }

  /* ---------- the eight designs ---------- */
  var DRAW = {
    lines: function (S, o) {
      S.header();
      var qs = lines(o.items), n = Math.max(1, Math.min(8, +o.lines || 3)), x = S.M + 22, w = S.W - S.M - x;
      qs.forEach(function (q, i) {
        var ls = S.wrap(q, 11, S.fonts.sans, w);
        S.need(ls.length * 15 + n * 26 + 18);
        S.text(String(i + 1), S.M, S.y + 14, 11, S.fonts.bold, S.accent);
        ls.forEach(function (l, k) { S.text(l, x, S.y + 14 + k * 15, 11, S.fonts.sans, INK); });
        S.y += ls.length * 15 + 4;
        for (var k = 0; k < n; k++) {
          S.y += 26;
          S.rule(x, S.y, w, RULE, 0.7);
          S.field({ type: 'text', name: 'Answer ' + (i + 1) + (n > 1 ? '.' + (k + 1) : ''), rect: { x: x, y: S.y - 19, w: w, h: 18 }, style: 'clear', fontSize: 11 });
        }
        S.y += 18;
      });
    },
    quiz: function (S, o) {
      var qs = parseMcq(o.items);
      S.header({ score: qs.length });
      var x = S.M + 24, w = S.W - S.M - x;
      qs.forEach(function (q, i) {
        var ls = S.wrap(q.q, 11, S.fonts.bold, w);
        S.need(ls.length * 15 + q.options.length * 20 + 18);
        S.text(String(i + 1), S.M, S.y + 14, 11, S.fonts.bold, S.accent);
        ls.forEach(function (l, k) { S.text(l, x, S.y + 14 + k * 15, 11, S.fonts.bold, INK); });
        S.y += ls.length * 15 + 8;
        var top = S.y, opts = [];
        q.options.forEach(function (op, k) {
          var cy = S.y + 9;
          opts.push({ value: op.letter, rel: null, cy: cy });
          S.text(op.letter, x + 20, cy + 3.6, 10, S.fonts.bold, MUTED);
          S.text(op.text, x + 34, cy + 3.6, 10.5, S.fonts.sans, INK);
          S.y += 20;
          void k;
        });
        var rect = { x: x, y: top + 3, w: 12, h: S.y - top - 8 };
        S.field({ type: 'radio', name: 'Question ' + (i + 1), rect: rect, layout: 'free', style: 'fill',
          options: opts.map(function (op) { return { value: op.value, rel: { x: 0, y: (op.cy - 6 - rect.y) / rect.h, w: 1, h: 12 / rect.h } }; }) });
        S.y += 12;
      });
    },
    maths: function (S, o) {
      S.header();
      var r = rng(+o.seed || 7), n = Math.max(4, Math.min(40, +o.count || 16)), dg = Math.max(1, Math.min(4, +o.digits || 2));
      var op = o.op === 'sub' || o.op === 'mul' || o.op === 'mixed' ? o.op : 'add';
      var lo = Math.pow(10, dg - 1), hi = Math.pow(10, dg) - 1;
      var pick = function () { return lo + Math.floor(r() * (hi - lo + 1)); };
      var cols = 4, cw = (S.W - 2 * S.M) / cols, rowH = 104, box = 17;
      for (var i = 0; i < n; i++) {
        var col = i % cols;
        if (col === 0) { if (i) S.y += rowH; S.need(rowH); }
        var kind = op === 'mixed' ? ['add', 'sub', 'mul'][Math.floor(r() * 3)] : op;
        var a = pick(), b = kind === 'mul' ? 2 + Math.floor(r() * 8) : pick();
        if (kind === 'sub' && b > a) { var t = a; a = b; b = t; }
        var ans = kind === 'add' ? a + b : kind === 'sub' ? a - b : a * b;
        var cells = String(ans).length + (kind === 'sub' ? 0 : 1);
        cells = Math.max(cells, String(a).length + 1);
        var right = S.M + col * cw + cw - 26, y0 = S.y;
        S.text('(' + (i + 1) + ')', S.M + col * cw, y0 + 12, 8.5, S.fonts.bold, MUTED);
        var sa = String(a), sb = String(b), sym = kind === 'add' ? '+' : kind === 'sub' ? '–' : '×';
        var digitX = function (k, len) { return right - (len - k) * box + box * 0.28; };
        sa.split('').forEach(function (ch, k) { S.text(ch, digitX(k, sa.length), y0 + 30, 15, S.fonts.sans, INK); });
        sb.split('').forEach(function (ch, k) { S.text(ch, digitX(k, sb.length), y0 + 50, 15, S.fonts.sans, INK); });
        S.text(sym, right - cells * box - 2, y0 + 50, 15, S.fonts.bold, S.accent);
        S.rule(right - cells * box - 4, y0 + 58, cells * box + 4, INK, 1.1);
        S.box(right - cells * box, y0 + 64, cells * box, box + 3, { stroke: RULE, width: 0.7 });
        for (var c = 1; c < cells; c++) S.page.drawLine({ start: { x: right - cells * box + c * box, y: S.H - (y0 + 64) }, end: { x: right - cells * box + c * box, y: S.H - (y0 + 64 + box + 3) }, thickness: 0.5, color: hex(HAIR) });
        S.field({ type: 'text', name: 'Answer ' + (i + 1), rect: { x: right - cells * box, y: y0 + 64, w: cells * box, h: box + 3 }, comb: true, maxLength: cells, align: 'center', fontSize: 13, style: 'clear' });
      }
      S.y += rowH;
    },
    vocab: function (S, o) {
      S.header();
      var words = lines(o.items).slice(0, 14), x = S.M, w = S.W - 2 * S.M;
      var c1 = w * 0.22, c2 = w * 0.36, c3 = w - c1 - c2, rowH = 58;
      var head = function () {
        S.box(x, S.y, w, 24, { fill: S.accent });
        [['Word', 0], ['What it means', c1], ['Use it in a sentence', c1 + c2]].forEach(function (h) { S.text(h[0], x + h[1] + 10, S.y + 16, 9.5, S.fonts.bold, '#FFFFFF'); });
        S.y += 24;
      };
      head();
      words.forEach(function (wd, i) {
        if (S.y + rowH > S.H - S.M) { S.newPage(false); head(); }
        if (i % 2) S.box(x, S.y, w, rowH, { fill: WASH });
        S.text(wd, x + 10, S.y + 22, 12, S.fonts.serif, INK);
        S.rule(x, S.y + rowH, w, HAIR, 0.7);
        S.page.drawLine({ start: { x: x + c1, y: S.H - S.y }, end: { x: x + c1, y: S.H - S.y - rowH }, thickness: 0.6, color: hex(HAIR) });
        S.page.drawLine({ start: { x: x + c1 + c2, y: S.H - S.y }, end: { x: x + c1 + c2, y: S.H - S.y - rowH }, thickness: 0.6, color: hex(HAIR) });
        S.field({ type: 'text', multiline: true, name: wd + ' meaning', rect: { x: x + c1 + 4, y: S.y + 4, w: c2 - 8, h: rowH - 8 }, style: 'clear', fontSize: 10 });
        S.field({ type: 'text', multiline: true, name: wd + ' sentence', rect: { x: x + c1 + c2 + 4, y: S.y + 4, w: c3 - 8, h: rowH - 8 }, style: 'clear', fontSize: 10 });
        S.y += rowH;
      });
      S.box(x, S.y - words.length * rowH - 24, w, words.length * rowH + 24, { stroke: HAIR, width: 0.8 });
    },
    reading: function (S, o) {
      S.header();
      var x = S.M, w = S.W - 2 * S.M, half = (w - 16) / 2;
      var lab = function (t, lx, ly) { S.text(t, lx, ly, 8.5, S.fonts.bold, MUTED); };
      var line2 = function (t, lx, ly, lw, name, extra) { lab(t, lx, ly); S.rule(lx, ly + 22, lw, RULE, 0.8); S.field(Object.assign({ type: 'text', name: name, rect: { x: lx, y: ly + 5, w: lw, h: 16 }, style: 'clear', fontSize: 11 }, extra || {})); };
      line2('Book title', x, S.y + 6, w, 'Book title');
      S.y += 36;
      line2('Author', x, S.y + 6, half, 'Author');
      lab('Genre', x + half + 16, S.y + 6);
      S.box(x + half + 16, S.y + 10, half, 20, { stroke: RULE, width: 0.7 });
      S.field({ type: 'dropdown', name: 'Genre', rect: { x: x + half + 17, y: S.y + 11, w: half - 2, h: 18 }, options: ['Adventure', 'Fantasy', 'Mystery', 'Science fiction', 'Historical', 'Biography', 'Non-fiction', 'Poetry', 'Graphic novel'], style: 'clear', fontSize: 10 });
      S.y += 44;
      lab('How many stars would you give it?', x, S.y + 6);
      var stars = [];
      for (var k = 0; k < 5; k++) {
        var sx = x + k * 54;
        stars.push({ value: String(k + 1), rel: null, x: sx });
        S.text(String(k + 1) + (k ? ' stars' : ' star'), sx + 18, S.y + 26, 9.5, S.fonts.sans, INK);
      }
      S.field({ type: 'radio', name: 'Rating', rect: { x: x, y: S.y + 16, w: 4 * 54 + 13, h: 13 }, layout: 'free', style: 'fill', options: stars.map(function (s) { return { value: s.value, rel: { x: (s.x - x) / (4 * 54 + 13), y: 0, w: 13 / (4 * 54 + 13), h: 1 } }; }) });
      S.y += 46;
      var big = function (t, name, h) {
        lab(t, x, S.y + 6);
        S.box(x, S.y + 12, w, h, { stroke: HAIR, width: 0.8, fill: '#FFFFFF' });
        for (var ly = S.y + 12 + 22; ly < S.y + 12 + h - 4; ly += 22) S.rule(x + 10, ly, w - 20, HAIR, 0.5);
        S.field({ type: 'text', multiline: true, name: name, rect: { x: x + 6, y: S.y + 15, w: w - 12, h: h - 6 }, style: 'clear', fontSize: 11 });
        S.y += h + 26;
      };
      big('What happened? Tell the story in a few sentences.', 'Summary', 132);
      line2('Favourite character, and why', x, S.y, w, 'Favourite character');
      S.y += 40;
      lab('Would you recommend it to a friend?', x, S.y + 6);
      S.text('Yes', x + 20, S.y + 26, 10, S.fonts.sans, INK);
      S.text('No', x + 80, S.y + 26, 10, S.fonts.sans, INK);
      S.field({ type: 'radio', name: 'Recommend', rect: { x: x, y: S.y + 16, w: 73, h: 13 }, layout: 'free', style: 'fill', options: [{ value: 'Yes', rel: { x: 0, y: 0, w: 13 / 73, h: 1 } }, { value: 'No', rel: { x: 60 / 73, y: 0, w: 13 / 73, h: 1 } }] });
      S.y += 40;
      big('Why?', 'Why', 88);
    },
    exit: function (S, o) {
      S.newPage(true);
      var half = S.H / 2;
      [0, 1].forEach(function (t) {
        var y0 = t * half, x = S.M, w = S.W - 2 * S.M, sfx = t ? ' (ticket 2)' : '';
        S.box(0, y0, S.W, 5, { fill: S.accent });
        S.text(str(o.subject, 60).toUpperCase(), x, y0 + 34, 8, S.fonts.bold, S.accent, { characterSpacing: 1.2 });
        S.text(str(o.title, 60), x, y0 + 58, 20, S.fonts.serif, INK);
        S.text('Name', x + w * 0.52, y0 + 56, 8.5, S.fonts.bold, MUTED);
        S.rule(x + w * 0.52 + 32, y0 + 58, w * 0.48 - 32, RULE);
        S.field({ type: 'text', name: 'Name' + sfx, rect: { x: x + w * 0.52 + 32, y: y0 + 43, w: w * 0.48 - 32, h: 14 }, style: 'clear', fontSize: 10 });
        var y = y0 + 80;
        [['3', 'things I learned today', 3], ['2', 'questions I still have', 2], ['1', 'thing I will try next time', 1]].forEach(function (blk) {
          S.box(x, y, 20, 20, { fill: S.accent });
          S.text(blk[0], x + 7, y + 14.5, 12, S.fonts.bold, '#FFFFFF');
          S.text(blk[1], x + 30, y + 14, 11, S.fonts.bold, INK);
          y += 22;
          for (var k = 0; k < blk[2]; k++) {
            y += 22;
            S.rule(x + 30, y, w - 30, RULE, 0.7);
            S.field({ type: 'text', name: blk[0] + ' ' + blk[1].split(' ')[0] + ' ' + (k + 1) + sfx, rect: { x: x + 30, y: y - 17, w: w - 30, h: 16 }, style: 'clear', fontSize: 10.5 });
          }
          y += 14;
        });
        S.text('How sure do you feel?', x, y + 12, 9, S.fonts.bold, MUTED);
        var labs = ['Not yet', 'Getting there', 'Got it', 'I could teach it'], ox = [], cx = x + 120;
        labs.forEach(function (l) { ox.push(cx); S.text(l, cx + 17, y + 12, 9.5, S.fonts.sans, INK); cx += 17 + S.width(l, 9.5, S.fonts.sans) + 22; });
        var rw = ox[ox.length - 1] - ox[0] + 12;
        S.field({ type: 'radio', name: 'Confidence' + sfx, rect: { x: ox[0], y: y + 2, w: rw, h: 12 }, layout: 'free', style: 'fill', options: labs.map(function (l, i) { return { value: l, rel: { x: (ox[i] - ox[0]) / rw, y: 0, w: 12 / rw, h: 1 } }; }) });
        if (!t) {
          S.page.drawLine({ start: { x: 18, y: S.H - half }, end: { x: S.W - 18, y: S.H - half }, thickness: 0.7, color: hex(RULE), dashArray: [4, 4] });
          S.text('cut here', S.W / 2 - 16, half - 4, 7, S.fonts.sans, MUTED);
        }
      });
    },
    spelling: function (S, o) {
      S.header();
      var n = Math.max(5, Math.min(40, +o.count || 20)), per = Math.ceil(n / 2), cw = (S.W - 2 * S.M - 24) / 2, rowH = 30;
      S.text('Mark', S.M + cw - 22, S.y + 4, 7.5, S.fonts.bold, MUTED);
      S.text('Mark', S.M + cw + 24 + cw - 22, S.y + 4, 7.5, S.fonts.bold, MUTED);
      var top = S.y + 6;
      for (var i = 0; i < n; i++) {
        var col = i < per ? 0 : 1, row = i < per ? i : i - per;
        var x = S.M + col * (cw + 24), y = top + (row + 1) * rowH;
        S.text(String(i + 1), x, y - 4, 10, S.fonts.bold, S.accent);
        S.rule(x + 22, y, cw - 52, RULE, 0.7);
        S.field({ type: 'text', name: 'Word ' + (i + 1), rect: { x: x + 22, y: y - 18, w: cw - 52, h: 17 }, style: 'clear', fontSize: 12 });
        S.box(x + cw - 20, y - 15, 14, 14, { stroke: RULE, width: 0.8 });
        S.field({ type: 'checkbox', name: 'Correct ' + (i + 1), rect: { x: x + cw - 20, y: y - 15, w: 14, h: 14 }, style: 'clear' });
      }
      S.y = top + (per + 1) * rowH + 10;
      S.text('Total correct', S.M, S.y + 8, 9, S.fonts.bold, MUTED);
      S.rule(S.M + 72, S.y + 10, 40, RULE);
      S.text('/ ' + n, S.M + 118, S.y + 8, 10, S.fonts.bold, INK);
      S.field({ type: 'text', name: 'Total correct', rect: { x: S.M + 72, y: S.y - 4, w: 40, h: 14 }, style: 'clear', align: 'center', maxLength: 3, fontSize: 11 });
    },
    permission: function (S, o) {
      S.header({ nameRow: false });
      var x = S.M, w = S.W - 2 * S.M;
      var info = [['Trip', o.event], ['When', o.when], ['Cost', o.cost]].filter(function (r) { return str(r[1]); });
      var h = info.length * 22 + 16;
      S.box(x, S.y, w, h, { stroke: HAIR, width: 0.8 });
      info.forEach(function (r, i) { S.text(r[0], x + 14, S.y + 22 + i * 22, 9, S.fonts.bold, S.accent); S.text(str(r[1], 120), x + 70, S.y + 22 + i * 22, 11, S.fonts.sans, INK); });
      S.y += h + 22;
      var lab = function (t, lx, ly) { S.text(t, lx, ly, 8.5, S.fonts.bold, MUTED); };
      var line2 = function (t, lx, ly, lw, name, extra) { lab(t, lx, ly); S.rule(lx, ly + 22, lw, RULE, 0.8); S.field(Object.assign({ type: 'text', name: name, rect: { x: lx, y: ly + 5, w: lw, h: 16 }, style: 'clear', fontSize: 11 }, extra || {})); };
      var half = (w - 16) / 2;
      line2('Student name', x, S.y, w * 0.64, 'Student name');
      line2('Class', x + w * 0.64 + 16, S.y, w * 0.36 - 16, 'Class');
      S.y += 42;
      lab('Please choose one', x, S.y);
      S.text('Yes, I give permission for my child to take part.', x + 20, S.y + 21, 10.5, S.fonts.sans, INK);
      S.text('No, my child will not take part.', x + 20, S.y + 41, 10.5, S.fonts.sans, INK);
      S.field({ type: 'radio', name: 'Permission', rect: { x: x, y: S.y + 11, w: 13, h: 33 }, layout: 'free', style: 'fill', required: true, options: [{ value: 'Yes', rel: { x: 0, y: 0, w: 1, h: 13 / 33 } }, { value: 'No', rel: { x: 0, y: 20 / 33, w: 1, h: 13 / 33 } }] });
      S.y += 62;
      line2('Parent or carer name', x, S.y, half, 'Parent or carer name');
      line2('Emergency phone number', x + half + 16, S.y, half, 'Emergency phone');
      S.y += 42;
      lab('Medical, allergy or dietary notes we should know about', x, S.y);
      S.box(x, S.y + 6, w, 70, { stroke: HAIR, width: 0.8 });
      S.field({ type: 'text', multiline: true, name: 'Medical notes', rect: { x: x + 4, y: S.y + 9, w: w - 8, h: 64 }, style: 'clear', fontSize: 10.5 });
      S.y += 92;
      S.box(x, S.y, 13, 13, { stroke: RULE, width: 0.8 });
      S.field({ type: 'checkbox', name: 'Payment arranged', rect: { x: x, y: S.y, w: 13, h: 13 }, style: 'clear' });
      S.text('I have paid, or I have arranged payment with the school office (if there is a cost).', x + 22, S.y + 10, 10, S.fonts.sans, INK);
      S.y += 36;
      lab('Signature of parent or carer', x, S.y);
      S.field({ type: 'signature', name: 'Parent signature', rect: { x: x, y: S.y + 6, w: half, h: 40 }, style: 'fill' });
      S.rule(x, S.y + 46, half, RULE, 0.8);
      line2('Date', x + half + 16, S.y + 18, half, 'Date signed', { type: 'date', format: S.o.dateFormat });
      S.y += 72;
      S.rule(x, S.y, w, HAIR, 0.6);
      S.text('Office use', x, S.y + 16, 8, S.fonts.bold, MUTED);
      S.text('Received', x + 70, S.y + 16, 8.5, S.fonts.sans, MUTED);
      S.box(x + 116, S.y + 6, 11, 11, { stroke: RULE, width: 0.7 });
      S.field({ type: 'checkbox', name: 'Office received', rect: { x: x + 116, y: S.y + 6, w: 11, h: 11 }, style: 'clear' });
    }
  };

  /* make(id, options) → Uint8Array. options: the design's defaults, overridden; paper 'a4' | 'letter'. */
  async function make(id, opts) {
    await LE.pdf.ready();
    var d0 = design(id);
    var o = Object.assign({}, d0.defaults, opts || {});
    o.dateFormat = o.dateFormat || (paper(o.paper) === 'letter' ? 'MM/DD/YYYY' : 'DD/MM/YYYY');
    var S = await Sheet(o, d0);
    DRAW[d0.id](S, o);
    S.doc.setTitle(str(o.title, 120) || d0.title);
    S.doc.setSubject(str(o.subject, 120));
    S.doc.setCreator('JustEdit');
    S.doc.setProducer('JustEdit');
    var bytes = await S.doc.save();
    var out = await LE.pdfForms.writeFields(bytes, S.fields, { replace: false });
    return out;
  }

  LE.pdfWorksheets = { designs: DESIGNS.map(function (x) { return { id: x.id, title: x.title, desc: x.desc, accent: x.accent, defaults: JSON.parse(JSON.stringify(x.defaults)) }; }), make: make, parseMcq: parseMcq };

  /* ---------- the gallery in the PDF Studio ---------- */
  var PS = global.PS;
  if (!PS || !PS.dialog) return;
  var d = document, esc = PS.esc, el = PS.el, ui = PS.ui;
  var thumbs = {};
  async function thumb(id, canvas) {
    try {
      if (!thumbs[id]) {
        var bytes = await make(id, {});
        var pdf = await global.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
        var pg = await pdf.getPage(1);
        var vp = pg.getViewport({ scale: 1 });
        var sc = 360 / vp.height;
        var v2 = pg.getViewport({ scale: sc });
        var c = d.createElement('canvas');
        c.width = Math.round(v2.width); c.height = Math.round(v2.height);
        var g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: v2, annotationMode: global.pdfjsLib.AnnotationMode ? global.pdfjsLib.AnnotationMode.ENABLE : undefined }).promise;
        pdf.destroy();
        thumbs[id] = c;
      }
      canvas.width = thumbs[id].width; canvas.height = thumbs[id].height;
      canvas.getContext('2d').drawImage(thumbs[id], 0, 0);
      canvas.parentNode.classList.add('is-ready');
    } catch (e) { if (canvas.parentNode) canvas.parentNode.classList.add('is-failed'); }
  }
  function inputsFor(id, st) {
    var wrap = el('div', 'pws-inputs'), D = design(id), v = st.values[id] || (st.values[id] = JSON.parse(JSON.stringify(D.defaults)));
    var add = function (label, node, key, help) { node.setAttribute('data-le-help', help || 'pdf.forms.ws.input'); wrap.appendChild(ui.field(label, node, 'pws-' + id + '-' + key)); };
    var text = function (key, label, max) { var i = ui.inputEl('text', v[key] || '', { maxlength: max || 120, autocomplete: 'off' }); i.addEventListener('input', function () { v[key] = i.value; }); add(label, i, key); };
    var area = function (key, label, rows, ph) { var t = d.createElement('textarea'); t.className = 'input'; t.rows = rows; t.value = v[key] || ''; if (ph) t.placeholder = ph; t.addEventListener('input', function () { v[key] = t.value; }); add(label, t, key); };
    text('title', 'Title', 80);
    text('subject', id === 'permission' ? 'School or class' : 'Subject or class', 80);
    if (id !== 'exit') area('instructions', 'Instructions', 2);
    if (id === 'lines') { area('items', 'Questions (one per line)', 5); var nl = ui.selectEl([['1', '1 line each'], ['2', '2 lines each'], ['3', '3 lines each'], ['4', '4 lines each'], ['6', '6 lines each']], String(v.lines)); nl.addEventListener('change', function () { v.lines = +nl.value; }); add('Answer lines', nl, 'lines'); }
    if (id === 'quiz') area('items', 'Questions, then choices A) B) C)', 8, '1. Question\nA) First choice\nB) Second choice');
    if (id === 'vocab') area('items', 'Words (one per line)', 5);
    if (id === 'maths') {
      var two = el('div', 'pfb-two');
      var opS = ui.selectEl([['add', 'Addition'], ['sub', 'Subtraction'], ['mul', 'Times tables'], ['mixed', 'Mixed']], v.op); opS.addEventListener('change', function () { v.op = opS.value; }); opS.setAttribute('data-le-help', 'pdf.forms.ws.input');
      var dgS = ui.selectEl([['1', '1 digit'], ['2', '2 digits'], ['3', '3 digits']], String(v.digits)); dgS.addEventListener('change', function () { v.digits = +dgS.value; }); dgS.setAttribute('data-le-help', 'pdf.forms.ws.input');
      two.appendChild(ui.field('Kind', opS, 'pws-op')); two.appendChild(ui.field('Size', dgS, 'pws-dg'));
      wrap.appendChild(two);
      var nS = ui.selectEl([['8', '8 sums'], ['12', '12 sums'], ['16', '16 sums'], ['20', '20 sums'], ['24', '24 sums']], String(v.count)); nS.addEventListener('change', function () { v.count = +nS.value; }); add('How many', nS, 'count');
      var nb = ui.btn('btn btn-sm btn-ghost', 'New numbers'); nb.addEventListener('click', function () { v.seed = 1 + Math.floor(Math.random() * 99999); PS.say('New numbers will be used when you create it.'); }); nb.setAttribute('data-le-help', 'pdf.forms.ws.input'); wrap.appendChild(nb);
    }
    if (id === 'spelling') { var cS = ui.selectEl([['10', '10 words'], ['15', '15 words'], ['20', '20 words'], ['30', '30 words']], String(v.count)); cS.addEventListener('change', function () { v.count = +cS.value; }); add('Words', cS, 'count'); }
    if (id === 'permission') { text('event', 'Trip or event', 120); text('when', 'When', 120); text('cost', 'Cost', 120); }
    var pp = ui.seg([['a4', 'A4'], ['letter', 'US Letter']], paper(st.paper), function (x) { st.paper = x; });
    pp.setAttribute('aria-label', 'Paper size'); pp.setAttribute('data-le-help', 'pdf.forms.ws.paper');
    wrap.appendChild(pp);
    return wrap;
  }
  function open() {
    var st = { pick: 'lines', values: {}, paper: paper() };
    var body = el('div', 'pws');
    body.appendChild(el('p', 'pws-lead', 'Each worksheet is a PDF with real fields: students type on a laptop or tablet, or you print it. Change anything later in Build form.'));
    var grid = el('div', 'pws-grid');
    grid.setAttribute('role', 'radiogroup');
    grid.setAttribute('aria-label', 'Worksheet designs');
    var side = el('div', 'pws-side');
    DESIGNS.forEach(function (D) {
      var b = ui.btn('pws-card', '<span class="pws-thumb"><canvas aria-hidden="true"></canvas><i class="skel"></i></span><span class="pws-t"><strong>' + esc(D.title) + '</strong><small>' + esc(D.desc) + '</small></span>', { role: 'radio', 'aria-checked': String(D.id === st.pick), 'data-ws': D.id, 'data-le-help': 'pdf.forms.ws.' + D.id });
      b.style.setProperty('--ws', D.accent);
      b.addEventListener('click', function () {
        st.pick = D.id;
        [].forEach.call(grid.children, function (x) { x.setAttribute('aria-checked', String(x === b)); });
        side.innerHTML = '';
        side.appendChild(inputsFor(D.id, st));
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    side.appendChild(inputsFor(st.pick, st));
    body.appendChild(side);
    var dlg = d.getElementById('ps-dialog');
    var p = PS.dialog({ title: 'Fillable worksheets', body: body, ok: 'Create worksheet' });
    if (dlg) dlg.classList.add('pws-dialog');
    /* previews, one after another so the page stays responsive */
    (async function () { for (var i = 0; i < DESIGNS.length; i++) { var c = grid.querySelector('[data-ws="' + DESIGNS[i].id + '"] canvas'); if (c && d.body.contains(c)) await thumb(DESIGNS[i].id, c); } })();
    return p.then(async function (ok) {
      if (dlg) dlg.classList.remove('pws-dialog');
      if (!ok) return null;
      var D = design(st.pick), v = Object.assign({}, st.values[st.pick] || D.defaults, { paper: st.paper });
      try {
        var bytes = await make(D.id, v);
        var name = (str(v.title, 80) || D.title).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf';
        var file;
        try { file = new File([bytes], name, { type: 'application/pdf' }); } catch (e) { file = new Blob([bytes], { type: 'application/pdf' }); file.name = name; }
        var had = S0().pages.length;
        await PS.addFiles([file], { panel: 'forms' });
        PS.say(had ? 'The worksheet was added after your pages. Students can type in it; change it in Build form.' : 'Worksheet ready: students can type in it. Save it, or change it in Build form.', 4200);
        return bytes;
      } catch (e) { console.error(e); PS.say('The worksheet could not be made: ' + (e && e.message ? e.message : e), 5000); return null; }
    });
  }
  function S0() { return PS.S; }
  PS.worksheets = { open: open, make: make };
})(window);

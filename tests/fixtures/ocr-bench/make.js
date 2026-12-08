#!/usr/bin/env node
/* Text-reader benchmark fixtures (spec 2026-11-23 section 8): our own text, rendered in Chromium and degraded by script,
 * with the ground truth next to each image.
 *
 *   node tests/fixtures/ocr-bench/make.js            # every fixture
 *   node tests/fixtures/ocr-bench/make.js en-clean   # by id (several allowed)
 *
 * Writes tests/fixtures/ocr-bench/<id>.png|.jpg, <id>.json ({ id, lang, langs, kind, dpi, width, height, image, text,
 * lines:[{ text, words:[{ text, box:[x0,y0,x1,y1] }] }] } in image pixels, reading order) and index.json.
 * Word boxes are the ink boxes measured while drawing (actualBoundingBox*), moved through the same warp as the pixels.
 * Fonts are the browser's generic families, so non-Latin glyphs depend on the fonts installed where this runs; the ground
 * truth text does not. Kinds: clean (200 dpi), poor (blur, noise, JPEG q40), photo (6 degree perspective, shading, blur),
 * dpi100 (small print), columns (two columns), table (ruled table), dense (a 6 column table in 8 pt). The harder pages
 * (benchmark B) add fields to those kinds: dpi and pt (size of print), more (a second English paragraph), styles (bold and
 * italic words, a serif paragraph), fg/bg (low contrast), bands (coloured backgrounds, one white on dark), rotate (skew in
 * degrees), angle (photo tilt), rot90 (a photo turned sideways), blur, noise and jpeg (quality). Newspaper pages
 * (unit E, reading order and spaces): news3 (page header with a piece at each side, headline, three justified columns on
 * one line grid so their baselines line up, a photo with a caption across two columns, a sidebar boxed by rules), news2
 * (two justified columns whose paragraphs start on the same rows, a footer across both) and plaintable (a table without
 * rules, read row by row). Their truth is in reading order: header, headline, caption, then each column top to bottom,
 * the sidebar after its column, the footer last. Scored by scripts/ocr-bench.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../../lib/harness');

const OUT = __dirname;

/* Our own text (not quoted from anywhere). */
const T = {
  en: ['Northwind Traders, 14 Harbour Street, Leeds LS1 4AB', 'Invoice number 4471, issued on 12 March 2026.',
    'Twelve boxes of printer paper and three toner cartridges were delivered to the warehouse on Monday morning. The driver asked for a signature at the loading bay, and the parcel was checked against the order before it was stored. Please pay the total of 1,250.00 EUR within thirty days, quoting the reference 88213 on your transfer. Questions about this invoice can be sent to accounts@example.com or by phone on +44 20 7946 0958.'],
  es: ['La entrega de doce cajas de papel llegó al almacén el lunes por la mañana. El conductor pidió una firma en el muelle de carga y el paquete se revisó antes de guardarlo. Por favor, pague el total de 1.250,00 EUR en un plazo de treinta días e indique la referencia 88213. Gracias por su confianza.'],
  fr: ['La livraison de douze cartons de papier est arrivée à l\'entrepôt lundi matin. Le chauffeur a demandé une signature au quai de chargement, et le colis a été vérifié avant d\'être rangé. Merci de régler le total de 1 250,00 EUR sous trente jours en indiquant la référence 88213.'],
  de: ['Die Lieferung von zwölf Kartons Druckerpapier traf am Montagmorgen im Lager ein. Der Fahrer bat an der Laderampe um eine Unterschrift, und das Paket wurde vor dem Einlagern geprüft. Bitte überweisen Sie den Gesamtbetrag von 1.250,00 EUR innerhalb von dreißig Tagen.'],
  hi: ['बारह डिब्बे कागज़ सोमवार सुबह गोदाम में पहुँचे। चालक ने हस्ताक्षर माँगे और सामान रखने से पहले पार्सल की जाँच की गई। कृपया तीस दिनों के भीतर कुल राशि का भुगतान करें और संदर्भ संख्या 88213 लिखें। धन्यवाद।'],
  ar: ['وصلت اثنا عشر صندوقا من الورق إلى المستودع صباح يوم الاثنين. طلب السائق توقيعا عند رصيف التحميل، وتم فحص الطرد قبل تخزينه. يرجى دفع المبلغ الإجمالي خلال ثلاثين يوما مع ذكر الرقم المرجعي 88213. شكرا لكم.'],
  zh: ['星期一上午，十二箱打印纸送到了仓库。司机在装货区请求签名，包裹在入库前经过了检查。请在三十天内支付总金额，并注明参考编号88213。如有问题，请联系我们的客服。'],
  ja: ['月曜日の朝、コピー用紙十二箱が倉庫に届きました。運転手は荷受け場で署名を求め、荷物は保管前に確認されました。三十日以内に合計金額をお支払いください。ご質問はお気軽にどうぞ。'],
  /* a second English paragraph for the harder pages (more words, so one error moves the rates less) */
  enx: ['Our office is closed on public holidays. Orders placed after 4 pm are packed the next working day, and a tracking code is sent by text message once the van leaves. Returns are accepted for 28 days if the seal on the box is unbroken; damaged goods should be photographed and reported within 48 hours. Account 30-91-77, sort code 40-11-62.'],
  ru: ['Двенадцать коробок бумаги для принтера доставили на склад в понедельник утром. Водитель попросил подпись у погрузочной площадки, и посылку проверили перед хранением. Пожалуйста, оплатите общую сумму 1 250,00 EUR в течение тридцати дней и укажите номер 88213. Спасибо за доверие.'],
  ko: ['월요일 아침에 복사 용지 열두 상자가 창고에 도착했습니다. 운전기사는 하역장에서 서명을 요청했고 소포는 보관하기 전에 확인되었습니다. 삼십일 이내에 총액을 지불해 주십시오. 감사합니다.']
};
/* Newspaper pages (our own text): a page header with a piece at each side, a headline, justified columns on one line
   grid (so their baselines line up), a photo with a caption across two columns, a sidebar boxed by rules, quotes after
   punctuation and decades written in figures. */
const NEWS = {
  head: ['The Harbour Courier', 'Tuesday 12 March 2026'],
  headline: 'Night ferry returns to the old quay after ten years',
  caption: 'The restored ferry Marigold leaves the old quay on its first evening run, with forty passengers on board.',
  paras: [
    'The night ferry between the old quay and Saltmarsh Point ran again on Monday for the first time since 2016. About forty people waited on the pier in the drizzle, some of them holding tickets they had kept since the service closed. "I took this boat to work every day in the 1990s," said Ada Brennan, who is now 71. "It feels like the town has its evening back."',
    'The council bought the Marigold from a boatyard in Cork last spring and spent eleven months on new engines, a heated cabin and a ramp for wheelchairs. The work cost 1.4 million pounds, a third of it raised by local businesses and a long series of quiz nights at the Anchor.',
    'Crews will run six crossings each evening from Thursday to Sunday, leaving the quay at half past six and returning shortly before midnight. Was it worth the wait? Most of the passengers seemed to think so. "We grew up with this boat in the \'80s," said Tom Ellery, a retired teacher. "My children have never seen the town from the water at night."',
    'Not everyone is pleased. Residents of Quay Lane say the late sailings will bring noise and parked cars to a street that has been quiet for years, and a petition asking for an earlier last crossing has 212 names. The harbour master, Priya Sandhu, said the timetable would be reviewed after three months. "We will listen to the neighbours," she said, "but the first week has gone better than we hoped."',
    'The captain, Owen Marsh, learned to sail on the same stretch of water as a boy. He says the hardest part of the job is the fog that rolls in from the estuary in autumn. "You trust the radar, the chart and your ears," he said. "In that order."'
  ],
  box: ['FERRY TIMES', 'Thursday to Sunday', 'First crossing 18:30', 'Last return 23:40', 'Adults 3.50, children 1.75', 'Bicycles travel free'],
  letters: ['Letters to the editor', 'Page 12'],
  footer: 'Letters may be shortened. Write to the editor at 14 Harbour Street or by email to letters@example.com.',
  /* a table without rules: short cells on shared rows, read row by row */
  plain: [['Crossing', 'Leaves quay', 'Arrives point', 'Seats left'], ['First evening', '18:30', '18:55', '42'], ['Second evening', '19:45', '20:10', '17'],
    ['Late supper run', '21:00', '21:25', '8'], ['Last crossing', '23:15', '23:40', '30']]
};
/* The dense table: codes, items and amounts made up for the benchmark. */
const DENSE = [['Code', 'Item', 'Qty', 'Unit', 'VAT', 'Total']].concat(['Printer paper A4', 'Toner black', 'Toner cyan', 'Staples 26/6', 'Envelopes C5',
  'Label rolls', 'Box files', 'Desk lamp', 'USB cable 2 m', 'Notebook A5', 'Marker set', 'Shelf bracket', 'Tape dispenser', 'Paper clips'].map((it, i) => {
  const q = (i * 7) % 23 + 1, u = ((i * 389) % 4700 + 150) / 100, v = Math.round(q * u * 20) / 100;
  return ['K' + (1040 + i * 13), it, String(q), u.toFixed(2), v.toFixed(2), (q * u + v).toFixed(2)];
}));
const TABLE = [['Item', 'Quantity', 'Unit price', 'Total'], ['Printer paper', '12', '18.50', '222.00'], ['Toner cartridge', '3', '64.00', '192.00'],
  ['Delivery', '1', '25.00', '25.00'], ['Storage labels', '40', '0.35', '14.00'], ['Subtotal', '', '', '453.00']];

/* id, language, layout, degradation */
const FIXTURES = [
  { id: 'en-clean', lang: 'en', langs: ['eng'], kind: 'clean' },
  { id: 'en-poor', lang: 'en', langs: ['eng'], kind: 'poor' },
  { id: 'en-photo', lang: 'en', langs: ['eng'], kind: 'photo' },
  { id: 'en-100dpi', lang: 'en', langs: ['eng'], kind: 'dpi100' },
  { id: 'en-columns', lang: 'en', langs: ['eng'], kind: 'columns' },
  { id: 'en-table', lang: 'en', langs: ['eng'], kind: 'table' },
  { id: 'es-clean', lang: 'es', langs: ['spa'], kind: 'clean' },
  { id: 'fr-clean', lang: 'fr', langs: ['fra'], kind: 'clean' },
  { id: 'de-clean', lang: 'de', langs: ['deu'], kind: 'clean' },
  { id: 'hi-clean', lang: 'hi', langs: ['hin'], kind: 'clean' },
  { id: 'ar-clean', lang: 'ar', langs: ['ara'], kind: 'clean', rtl: true },
  { id: 'fr-ar-mixed', lang: 'fr+ar', langs: ['fra', 'ara'], kind: 'mixed' },
  { id: 'zh-clean', lang: 'zh', langs: ['chi_sim'], kind: 'clean', cjk: true },
  { id: 'ja-clean', lang: 'ja', langs: ['jpn'], kind: 'clean', cjk: true },
  { id: 'ko-clean', lang: 'ko', langs: ['kor'], kind: 'clean' },
  /* benchmark B: harder pages, so the engines separate */
  { id: 'en-8pt', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 8, more: true, hard: true },
  { id: 'en-150dpi', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, hard: true },
  { id: 'en-75dpi', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 75, pt: 10, more: true, hard: true },
  { id: 'en-jpeg', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, jpeg: 0.2, hard: true },
  { id: 'en-skew3', lang: 'en', langs: ['eng'], kind: 'clean', more: true, rotate: 3, hard: true },
  { id: 'en-skew7', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, rotate: -7, blur: 0.5, hard: true },
  { id: 'en-lowcontrast', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, fg: '#9a958c', bg: '#d9d5cc', blur: 0.6, noise: 6, jpeg: 0.7, hard: true },
  { id: 'en-colour', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, bands: true, hard: true },
  { id: 'en-styles', lang: 'en', langs: ['eng'], kind: 'clean', dpi: 150, pt: 10, more: true, styles: true, hard: true },
  { id: 'en-dense', lang: 'en', langs: ['eng'], kind: 'dense', dpi: 150, pt: 8, hard: true },
  { id: 'en-photo-12', lang: 'en', langs: ['eng'], kind: 'photo', angle: 12, hard: true },
  { id: 'en-photo-rot90', lang: 'en', langs: ['eng'], kind: 'photo', angle: 4, rot90: true, hard: true },
  { id: 'hi-poor', lang: 'hi', langs: ['hin'], kind: 'clean', dpi: 150, pt: 11, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  { id: 'ar-poor', lang: 'ar', langs: ['ara'], kind: 'clean', rtl: true, dpi: 150, pt: 11, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  { id: 'fr-ar-poor', lang: 'fr+ar', langs: ['fra', 'ara'], kind: 'mixed', dpi: 150, pt: 10, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  { id: 'zh-poor', lang: 'zh', langs: ['chi_sim'], kind: 'clean', cjk: true, dpi: 150, pt: 10, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  { id: 'ja-poor', lang: 'ja', langs: ['jpn'], kind: 'clean', cjk: true, dpi: 150, pt: 10, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  { id: 'ko-poor', lang: 'ko', langs: ['kor'], kind: 'clean', dpi: 150, pt: 10, blur: 0.8, noise: 10, jpeg: 0.5, hard: true },
  /* unit E: newspaper pages and a table without rules (reading order, spaces after punctuation, decades) */
  { id: 'en-news3', lang: 'en', langs: ['eng'], kind: 'news3', dpi: 150, pt: 9, serifBody: true, hard: true },
  { id: 'en-news2', lang: 'en', langs: ['eng'], kind: 'news2', dpi: 150, pt: 9, serifBody: true, jpeg: 0.6, blur: 0.4, hard: true },
  { id: 'en-plaintable', lang: 'en', langs: ['eng'], kind: 'plaintable', dpi: 150, pt: 10, hard: true },
  /* the three options (November 2026): a language with no standard reader */
  { id: 'ru-clean', lang: 'ru', langs: ['rus'], kind: 'clean' },
  { id: 'ru-poor', lang: 'ru', langs: ['rus'], kind: 'clean', dpi: 150, pt: 11, blur: 0.8, noise: 10, jpeg: 0.5, hard: true }
];

/* Runs in the page: draws one fixture, returns { dataUrl, width, height, lines } */
async function renderInPage(f) {
  const dpi = f.dpi || (f.kind === 'dpi100' ? 100 : 200), k = dpi / 200;
  const W = Math.round(1654 * k), M = Math.round(120 * k), size = f.pt ? Math.round(f.pt * dpi / 72) : Math.round(30 * k), lh = Math.round(size * 1.5);
  const fam = f.cjk ? '"Noto Sans CJK SC", "Microsoft YaHei", "Yu Gothic", "Hiragino Sans", sans-serif' : f.lang === 'ko' ? '"Malgun Gothic", "Noto Sans CJK KR", sans-serif' : f.lang === 'hi' ? '"Nirmala UI", "Noto Sans Devanagari", Mangal, sans-serif' : 'Arial, "Liberation Sans", Helvetica, sans-serif';
  const SERIF = '"Times New Roman", Tinos, "Liberation Serif", serif';
  const font = (px, bold, italic, serif) => (italic ? 'italic ' : '') + (bold ? 'bold ' : '') + px + 'px ' + (serif ? SERIF : fam);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  /* layout first (on a scratch context), then draw */
  const isCjk = (s) => /[぀-ヿ㐀-鿿가-힯]/.test(s);
  function tokens(text) {
    if (f.cjk) return Array.from(text);   /* Chinese and Japanese wrap anywhere */
    return text.split(/\s+/).filter(Boolean);
  }
  function wrap(text, width, px, serif) {
    x.font = font(px, false, false, serif);
    const out = [], tk = tokens(text), sep = f.cjk ? '' : ' ';
    let cur = [];
    tk.forEach((t) => { const tryL = cur.concat([t]).join(sep); if (cur.length && x.measureText(tryL).width > width) { out.push(cur); cur = [t]; } else cur.push(t); });
    if (cur.length) out.push(cur);
    return out.map((l) => l.join(sep));
  }
  /* blocks: [{ lines:[text], x, y, width, px, bold, rtl }] */
  const blocks = [], shapes = [];
  let y = M + size;
  const para = (text, o) => {
    o = o || {};
    const width = o.width || W - 2 * M, px = o.px || size, ls = wrap(text, width, px);
    blocks.push({ lines: ls, x: o.x == null ? M : o.x, y: o.y == null ? y : o.y, width, px, bold: o.bold, rtl: o.rtl, serif: o.serif });
    if (o.y == null) y += ls.length * Math.round(px * 1.5) + Math.round(px * 0.8);
    return ls.length;
  };
  if (f.kind === 'columns') {
    const gw = Math.round(90 * k), cw = (W - 2 * M - gw) / 2, txt = T.en[2] + ' ' + T.en[2].split('. ').reverse().join('. ');
    para(T.en[0], { bold: true, px: Math.round(size * 1.2) });
    const words = txt.split(' '), half = Math.ceil(words.length / 2), top = y;
    const n1 = para(words.slice(0, half).join(' '), { width: cw, y: top, x: M });
    const n2 = para(words.slice(half).join(' '), { width: cw, y: top, x: M + cw + gw });
    y = top + Math.max(n1, n2) * lh + lh;
  } else if (f.kind === 'table') {
    para('Order summary for Northwind Traders', { bold: true });
    blocks.push({ table: TABLE, x: M, y: y, colW: [520, 300, 300, 300].map((v) => Math.round(v * k)), rowH: Math.round(size * 2.1), px: size });
    y += TABLE.length * Math.round(size * 2.1) + lh;
  } else if (f.kind === 'dense') {
    para('Stock count, store 3, week 47', { bold: true });
    const rowH = Math.round(size * 1.8);
    blocks.push({ table: DENSE, x: M, y: y, colW: [180, 520, 120, 180, 160, 200].map((v) => Math.round(v * k)), rowH, px: size, pad: 10 });
    y += DENSE.length * rowH + lh;
  } else if (f.kind === 'news3' || f.kind === 'news2') {
    /* a page header with a piece at each side, then text on one line grid: every column's baselines line up */
    const head = f.kind === 'news3' ? NEWS.head : NEWS.letters, sf = !!f.serifBody;
    x.font = font(size);
    blocks.push({ lines: [head[0]], x: M, y, width: W - 2 * M, px: size });
    blocks.push({ lines: [head[1]], x: W - M - Math.ceil(x.measureText(head[1]).width), y, width: W - 2 * M, px: size });
    y += 2 * lh;
    const gw = Math.round(size * 1.3);
    /* rows of a paragraph run: { text, justify } with a blank row between paragraphs */
    const rowsOf = (paras, width) => {
      const out = [];
      paras.forEach((p, pi) => { const ls = wrap(p, width, size, sf); if (pi) out.push(null); ls.forEach((t, i) => out.push({ text: t, justify: i < ls.length - 1 })); });
      return out;
    };
    const put = (rows, cx, cw, y0) => rows.forEach((r, i) => { if (r) blocks.push({ lines: [r.text], x: cx, y: y0 + i * lh, width: cw, px: size, serif: sf, justify: r.justify }); });
    if (f.kind === 'news3') {
      para(NEWS.headline, { bold: true, px: Math.round(size * 1.9) });
      const cw = Math.floor((W - 2 * M - 2 * gw) / 3), top = y, photoRows = 8;
      const capW = 2 * cw + gw, cap = wrap(NEWS.caption, capW, size);
      shapes.push({ fill: '#9aa3ab', x: M, y: top - size, w: capW, h: photoRows * lh - Math.round(lh * 0.4) });
      const capRow = photoRows + 1, start12 = capRow + cap.length + 1, boxRows = NEWS.box.length + 1;
      const all = rowsOf(NEWS.paras, cw);
      /* the fewest grid rows that hold the text in three columns (a column never starts on a blank row) */
      let R = start12 + 2, cols3 = null;
      for (; !cols3; R++) {
        const q = all.slice(), out = [[], [], []];
        [[start12, R], [start12, R], [0, R - boxRows - 1]].forEach(([a, b], ci) => { for (let r = a; r < b && q.length;) { const row = q.shift(); if (!row && r === a) continue; out[ci].push(row); r++; } });
        if (!q.length) { cols3 = out; break; }
      }
      blocks.push({ lines: cap, x: M, y: top + capRow * lh, width: capW, px: size });
      put(cols3[0], M, cw, top + start12 * lh);
      put(cols3[1], M + cw + gw, cw, top + start12 * lh);
      const x3 = M + 2 * (cw + gw);
      put(cols3[2], x3, cw, top);
      /* the sidebar: a ruled box at the foot of the third column */
      const by = top + (R - boxRows) * lh, inset = Math.round(size * 0.7);
      shapes.push({ stroke: '#333', x: x3 - Math.round(gw * 0.3), y: by - size - inset, w: cw + Math.round(gw * 0.6), h: NEWS.box.length * lh + inset });
      NEWS.box.forEach((t, i) => blocks.push({ lines: [t], x: x3 + inset, y: by + i * lh, width: cw - 2 * inset, px: size, bold: i === 0 }));
      y = top + (R + 1) * lh;
    } else {
      /* two columns, paragraphs side by side in bands that start on the same row; a footer across both */
      const cw = Math.floor((W - 2 * M - gw) / 2), P = NEWS.paras, pairs = [[0, 1], [2, 3], [4, -1]], left = [], right = [];
      let row = 0;
      pairs.forEach(([a, b]) => {
        const la = rowsOf([P[a]], cw), lb = b >= 0 ? rowsOf([P[b]], cw) : [];
        left.push({ rows: la, row }); if (lb.length) right.push({ rows: lb, row });
        row += Math.max(la.length, lb.length) + 1;
      });
      left.forEach((p) => put(p.rows, M, cw, y + p.row * lh));
      right.forEach((p) => put(p.rows, M + cw + gw, cw, y + p.row * lh));
      y += row * lh;
      para(NEWS.footer);
    }
  } else if (f.kind === 'plaintable') {
    para('Ferry timetable for the spring, evening crossings', { bold: true });
    const rowH = Math.round(size * 1.9), colW = [360, 270, 270, 200].map((v) => Math.round(v * k));
    NEWS.plain.forEach((r, ri) => { let cx = M; r.forEach((cell, ci) => { blocks.push({ lines: [cell], x: cx, y: y + ri * rowH, width: colW[ci], px: size, bold: ri === 0 }); cx += colW[ci]; }); });
    y += NEWS.plain.length * rowH + lh;
    para(NEWS.paras[4]);
  } else if (f.kind === 'mixed') {
    para(T.fr[0]);
    para(T.ar[0], { rtl: true });
    para('Référence 88213, payée le 12 mars.');
  } else {
    (T[f.lang] || T.en).concat(f.more ? T.enx : []).forEach((t, i) => para(t, { bold: f.lang === 'en' && i === 0, rtl: !!f.rtl, serif: f.styles && i === 1 }));
  }
  const H = Math.round(y + M);
  c.width = W; c.height = H;
  x.fillStyle = f.bg || '#fff'; x.fillRect(0, 0, W, H);
  /* a photo (a soft grey block) and the rules of a boxed sidebar: no text */
  shapes.forEach((s) => {
    if (s.fill) { const g = x.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h); g.addColorStop(0, s.fill); g.addColorStop(1, '#c9ced2'); x.fillStyle = g; x.fillRect(s.x, s.y, s.w, s.h); }
    if (s.stroke) { x.strokeStyle = s.stroke; x.lineWidth = Math.max(1, Math.round(2 * k)); x.strokeRect(s.x, s.y, s.w, s.h); }
  });
  const INK = f.fg || '#1a1a1a';
  x.fillStyle = INK; x.textBaseline = 'alphabetic';
  const gt = [];
  /* styles: every 4th word bold, every 5th italic (some both); words are placed one after another */
  const wordStyle = (i) => ({ bold: i % 4 === 1, italic: i % 5 === 2 });
  let styleN = 0;
  function drawLine(text, lx, by, width, px, bold, rtl, serif, justify) {
    x.font = font(px, bold, false, serif);
    x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left';
    const words = [], parts = f.cjk ? [text] : text.split(' ');
    let off = 0, run = 0;
    /* justified: the words spread so the line fills the column */
    let jgap = 0;
    if (justify && !rtl && !f.cjk && parts.length > 1) {
      const sum = parts.reduce((a, wd) => a + x.measureText(wd).width, 0);
      jgap = (width - sum) / (parts.length - 1);
    }
    parts.forEach((wd, i) => {
      if (jgap) {
        const m = x.measureText(wd), wx = lx + run;
        x.fillText(wd, wx, by);
        words.push({ text: wd, box: [wx, by - m.actualBoundingBoxAscent, wx + m.width, by + m.actualBoundingBoxDescent] });
        run += m.width + jgap;
        return;
      }
      if (f.styles && !rtl) {
        const st = wordStyle(styleN++);
        x.font = font(px, bold || st.bold, st.italic, serif);
        const m = x.measureText(wd), wx = lx + run;
        x.fillText(wd, wx, by);
        words.push({ text: wd, box: [wx - m.actualBoundingBoxLeft, by - m.actualBoundingBoxAscent, wx + m.actualBoundingBoxRight, by + m.actualBoundingBoxDescent] });
        run += m.width;
        x.font = font(px, bold, false, serif); run += x.measureText(' ').width;
        return;
      }
      const pre = parts.slice(0, i).join(' ') + (i ? ' ' : ''), dx = pre ? x.measureText(pre).width : 0, m = x.measureText(wd);
      const wx = rtl ? lx + width - dx : lx + dx;
      x.fillText(wd, wx, by);
      const x0 = rtl ? wx - m.width : wx, x1 = rtl ? wx : wx + m.width;
      words.push({ text: wd, box: [x0 - (rtl ? 0 : 0), by - m.actualBoundingBoxAscent, x1, by + m.actualBoundingBoxDescent] });
      off += m.width;
    });
    /* CJK ground-truth words: runs between punctuation, the way the reader splits them */
    if (f.cjk) {
      words.length = 0;
      let run = '', start = 0;
      const flush = (end) => {
        if (!run) return;
        const a = x.measureText(text.slice(0, start)).width, b = x.measureText(text.slice(0, end)).width, m = x.measureText(run);
        words.push({ text: run, box: [lx + a, by - m.actualBoundingBoxAscent, lx + b, by + m.actualBoundingBoxDescent] });
        run = '';
      };
      Array.from(text).forEach((ch, i) => { if (!run) start = i; run += ch; if (/[　-〿＀-／：-＠]/.test(ch)) flush(i + 1); });
      flush(text.length);
    }
    gt.push({ text: rtl ? text : text, words: rtl ? words : words });
  }
  blocks.forEach((b) => {
    if (b.table) {
      let ty = b.y;
      x.strokeStyle = '#333'; x.lineWidth = Math.max(1, Math.round(2 * k));
      const totalW = b.colW.reduce((a, v) => a + v, 0);
      for (let r = 0; r <= b.table.length; r++) { x.beginPath(); x.moveTo(b.x, ty + r * b.rowH); x.lineTo(b.x + totalW, ty + r * b.rowH); x.stroke(); }
      let cx = b.x;
      for (let cc = 0; cc <= b.colW.length; cc++) { x.beginPath(); x.moveTo(cx, ty); x.lineTo(cx, ty + b.table.length * b.rowH); x.stroke(); cx += b.colW[cc] || 0; }
      b.table.forEach((row, r) => {
        let ccx = b.x;
        row.forEach((cell, ci) => { if (cell) drawLine(cell, ccx + Math.round((b.pad || 16) * k), ty + r * b.rowH + Math.round(b.rowH * 0.68), b.colW[ci] - 2 * (b.pad || 16) * k, b.px, r === 0, false); ccx += b.colW[ci]; });
      });
      return;
    }
    const step = Math.round(b.px * 1.5);
    if (f.bands) {
      /* coloured backgrounds: pale yellow, pale blue, white on dark blue, pale pink */
      const BAND = [['#fff1bd', '#5a3a00'], ['#d6eaff', '#0b3d91'], ['#1f3a5f', '#ffffff'], ['#ffd9de', '#9b1b30']][blocks.indexOf(b) % 4];
      x.fillStyle = BAND[0];
      x.fillRect(b.x - Math.round(b.px * 0.6), b.y - Math.round(b.px * 1.2), b.width + Math.round(b.px * 1.2), (b.lines.length - 1) * step + Math.round(b.px * 1.8));
      x.fillStyle = BAND[1];
    }
    b.lines.forEach((l, i) => drawLine(l, b.x, b.y + i * step, b.width, b.px, b.bold, b.rtl, b.serif, b.justify));
    x.fillStyle = INK;
  });

  /* ---------- degradations ---------- */
  let out = c, quadOf = (bx) => bx;
  const blur = (src, r) => { const d = document.createElement('canvas'); d.width = src.width; d.height = src.height; const g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.filter = 'blur(' + r + 'px)'; g.drawImage(src, 0, 0); return d; };
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const noise = (src, sigma) => { const g = src.getContext('2d'), im = g.getImageData(0, 0, src.width, src.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = gauss() * sigma; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); return src; };
  /* 4-point homography: maps (0,0),(w,0),(w,h),(0,h) onto dst */
  function homography(s, d) {
    const A = [], bb = [];
    for (let i = 0; i < 4; i++) {
      const [X, Y] = s[i], [u, v] = d[i];
      A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y]); bb.push(u);
      A.push([0, 0, 0, X, Y, 1, -v * X, -v * Y]); bb.push(v);
    }
    for (let i = 0; i < 8; i++) {   /* Gaussian elimination with partial pivoting */
      let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]]; [bb[i], bb[p]] = [bb[p], bb[i]];
      for (let r = i + 1; r < 8; r++) { const f2 = A[r][i] / A[i][i]; for (let cc = i; cc < 8; cc++) A[r][cc] -= f2 * A[i][cc]; bb[r] -= f2 * bb[i]; }
    }
    const hh = new Array(8);
    for (let i = 7; i >= 0; i--) { let sum = bb[i]; for (let cc = i + 1; cc < 8; cc++) sum -= A[i][cc] * hh[cc]; hh[i] = sum / A[i][i]; }
    return (px, py) => { const z = hh[6] * px + hh[7] * py + 1; return [(hh[0] * px + hh[1] * py + hh[2]) / z, (hh[3] * px + hh[4] * py + hh[5]) / z]; };
  }
  if (f.kind === 'poor') { out = noise(blur(c, 1.3), 14); }
  /* the whole picture turned by deg around its centre, on a bigger canvas filled with fill; boxes follow */
  function turn(src, deg, fill) {
    const a = deg * Math.PI / 180, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), w = src.width, hh = src.height;
    const OW = Math.round(w * cs + hh * sn), OH = Math.round(w * sn + hh * cs), o = document.createElement('canvas');
    o.width = OW; o.height = OH;
    const g = o.getContext('2d');
    g.fillStyle = fill; g.fillRect(0, 0, OW, OH);
    g.translate(OW / 2, OH / 2); g.rotate(a); g.drawImage(src, -w / 2, -hh / 2);
    const map = (px, py) => [OW / 2 + (px - w / 2) * Math.cos(a) - (py - hh / 2) * Math.sin(a), OH / 2 + (px - w / 2) * Math.sin(a) + (py - hh / 2) * Math.cos(a)];
    return { canvas: o, map };
  }
  const follow = (prev, map) => (b) => { const bb = prev(b), ps = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]].map((p) => map(p[0], p[1])); return [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))]; };
  if (f.kind === 'photo') {
    /* a tilt over 6 degrees needs a bigger frame so the corners stay in the picture */
    const ang = f.angle || 6, big = ang > 6, cs = Math.cos(ang * Math.PI / 180), sn = Math.sin(ang * Math.PI / 180);
    const w = c.width, hgt = c.height, OW = Math.round(big ? (w * cs + hgt * sn) * 1.06 : w * 1.08), OH = Math.round(big ? (w * sn + hgt * cs) * 1.1 : hgt * 1.16), a = ang * Math.PI / 180, cx0 = OW / 2, cy0 = OH / 2;
    const rot = ([px, py]) => [cx0 + (px - w / 2) * Math.cos(a) - (py - hgt / 2) * Math.sin(a), cy0 + (px - w / 2) * Math.sin(a) + (py - hgt / 2) * Math.cos(a)];
    const dst = [[w * 0.03, 0], [w * 0.97, hgt * 0.02], [w, hgt], [0, hgt * 0.99]].map(rot);   /* keystone, then 6 degrees */
    const src = [[0, 0], [w, 0], [w, hgt], [0, hgt]], fwd = homography(src, dst), inv = homography(dst, src);
    const sd = x.getImageData(0, 0, w, hgt).data, o = document.createElement('canvas'); o.width = OW; o.height = OH;
    const og = o.getContext('2d'), oim = og.createImageData(OW, OH), od = oim.data;
    for (let py = 0; py < OH; py++) for (let px = 0; px < OW; px++) {
      const [sx, sy] = inv(px + 0.5, py + 0.5), p = (py * OW + px) * 4;
      /* shading: light from the top left, a warm cast; outside the page a grey table top */
      const shade = 1 - 0.38 * (px / OW * 0.6 + py / OH * 0.4);
      if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= hgt - 1) { od[p] = 96 * shade; od[p + 1] = 90 * shade; od[p + 2] = 84 * shade; od[p + 3] = 255; continue; }
      const ix = Math.floor(sx - 0.5), iy = Math.floor(sy - 0.5), fx = sx - 0.5 - ix, fy = sy - 0.5 - iy;
      for (let ch = 0; ch < 3; ch++) {
        const g = (xx, yy) => sd[((Math.max(0, Math.min(hgt - 1, yy))) * w + Math.max(0, Math.min(w - 1, xx))) * 4 + ch];
        const v = (g(ix, iy) * (1 - fx) + g(ix + 1, iy) * fx) * (1 - fy) + (g(ix, iy + 1) * (1 - fx) + g(ix + 1, iy + 1) * fx) * fy;
        od[p + ch] = v * shade * [1, 0.96, 0.88][ch];
      }
      od[p + 3] = 255;
    }
    og.putImageData(oim, 0, 0);
    out = noise(blur(o, 0.8), 5);
    quadOf = (b) => { const ps = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map((p) => fwd(p[0], p[1])); return [Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1]))]; };
  }
  if (f.rotate) { const t = turn(out, f.rotate, f.bg || '#fff'); out = t.canvas; quadOf = follow(quadOf, t.map); }
  if (f.rot90) { const t = turn(out, 90, '#605a54'); out = t.canvas; quadOf = follow(quadOf, t.map); }
  if (f.blur) out = blur(out, f.blur);
  if (f.noise) out = noise(out, f.noise);
  const jpegQ = f.jpeg || (f.kind === 'poor' ? 0.4 : f.kind === 'photo' ? 0.85 : 0);
  const type = jpegQ ? 'image/jpeg' : 'image/png';
  const dataUrl = out.toDataURL(type, jpegQ || undefined);
  gt.forEach((l) => l.words.forEach((wd) => { wd.box = quadOf(wd.box).map((v) => Math.round(v * 10) / 10); }));
  return { dataUrl, width: out.width, height: out.height, dpi, lines: gt };
}

async function main() {
  const want = process.argv.slice(2);
  const list = want.length ? FIXTURES.filter((f) => want.includes(f.id)) : FIXTURES;
  if (!list.length) throw new Error('No fixture matches ' + want.join(', '));
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  const page = await (await browser.newContext({ deviceScaleFactor: 1 })).newPage();
  await page.goto(base + '/offline.html');
  const index = fs.existsSync(path.join(OUT, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')) : { fixtures: [] };
  for (const f of list) {
    const r = await page.evaluate('(() => { const T = ' + JSON.stringify(T) + ', NEWS = ' + JSON.stringify(NEWS) + ', TABLE = ' + JSON.stringify(TABLE) + ', DENSE = ' + JSON.stringify(DENSE) + '; return (' + renderInPage.toString() + ')(' + JSON.stringify(f) + '); })()');
    const ext = /^data:image\/jpeg/.test(r.dataUrl) ? '.jpg' : '.png';
    const img = f.id + ext, buf = Buffer.from(r.dataUrl.split(',')[1], 'base64');
    ['.png', '.jpg'].forEach((e) => { const p = path.join(OUT, f.id + e); if (e !== ext && fs.existsSync(p)) fs.unlinkSync(p); });
    fs.writeFileSync(path.join(OUT, img), buf);
    const truth = { id: f.id, lang: f.lang, langs: f.langs, kind: f.kind, dpi: r.dpi, width: r.width, height: r.height, image: img,
      text: r.lines.map((l) => l.text).join('\n'), lines: r.lines };
    fs.writeFileSync(path.join(OUT, f.id + '.json'), JSON.stringify(truth, null, 1) + '\n');
    index.fixtures = index.fixtures.filter((x) => x.id !== f.id).concat([{ id: f.id, lang: f.lang, langs: f.langs, kind: f.kind, image: img, hard: f.hard || undefined }]);
    console.log(f.id.padEnd(14) + (r.width + 'x' + r.height).padEnd(11) + (buf.length / 1024).toFixed(0).padStart(5) + ' KB  ' + r.lines.length + ' lines');
  }
  index.fixtures.sort((a, b) => FIXTURES.findIndex((x) => x.id === a.id) - FIXTURES.findIndex((x) => x.id === b.id));
  index.note = 'Generated by tests/fixtures/ocr-bench/make.js; scored by scripts/ocr-bench.js.';
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1) + '\n');
  await browser.close(); server.close();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { FIXTURES, T, TABLE, DENSE, NEWS };

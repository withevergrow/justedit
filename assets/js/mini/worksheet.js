/* JustEdit mini app: Worksheet maker (docs/MINIAPPS.md).
   Practice sheets a teacher or parent prints every week: maths drills, times tables, number skills, clock faces,
   handwriting lines, word practice and blank helpers, each with fresh questions from a seed and an answer key.
   Pages are plain HTML in millimetres; clock faces, number bonds, writing lines and grids are inline SVG.
   No network, nothing leaves the device. ES2018. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;
  var el = M.el, svg = M.svg, clamp = M.clamp;
  var PT = 25.4 / 72, PX = 96 / 25.4;
  var INK = '#16131C';
  var MINUS = '\u2212', TIMES = '\u00D7', DIVIDE = '\u00F7';
  var SIGN = { '+': '+', '-': MINUS, 'x': TIMES, '/': DIVIDE };
  var OPS = { add: ['+'], sub: ['-'], mul: ['x'], div: ['/'], addsub: ['+', '-'], muldiv: ['x', '/'], all: ['+', '-', 'x', '/'] };
  var FONTS = ['Lexend', 'Quicksand', 'Nunito', 'Comic Neue', 'Atkinson Hyperlegible', 'Patrick Hand', 'Jost', 'Inter'];
  var KIND_NAMES = { maths: 'Maths drill', tables: 'Times tables', number: 'Number skills', time: 'Telling the time', writing: 'Handwriting', words: 'Word practice', blank: 'Blank helper' };

  /* ---------- small helpers ---------- */
  function r2(v) { return Math.round(v * 100) / 100; }
  function ri(rnd, a, b) { if (b < a) b = a; return a + Math.floor(rnd() * (b - a + 1)); }
  function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function fmt(n) { return n < 0 ? MINUS + String(-n) : String(n); }
  function parseNums(text, lo, hi, max, dflt) {
    var out = [];
    String(text || '').replace(/\d+/g, function (m) { var v = parseInt(m, 10); if (v >= lo && v <= hi && out.indexOf(v) < 0 && out.length < max) out.push(v); return m; });
    return out.length ? out : dflt.slice();
  }
  function tidy(list) { return (list || []).map(function (x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim(); }).filter(function (x) { return x; }); }
  /* the letters of a word as people see them (so accents and Indian scripts stay whole) */
  function chars(w) {
    try { if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(w), function (x) { return x.segment; }); } catch (e) { /* older browsers */ }
    return Array.from(w);
  }
  var LETTER = /[\p{L}\p{M}]/u;

  /* ---------- measuring text (the faces are loaded before render runs) ---------- */
  var mctx = null, mfont = '';
  function measure(text, family, weight) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    var f = (weight || 400) + ' 100px ' + family;
    if (f !== mfont) { mctx.font = f; mfont = f; }
    return mctx.measureText(String(text));
  }

  /* ---------- the drawing context for one render ---------- */
  function context(s, env) {
    var p = env.paper, small = p.w < 180, pad = small ? 10 : 14;
    var name = String(s.font || 'Lexend').replace(/["'\\;{}<>]/g, '').slice(0, 60) || 'Lexend';
    var family = '"' + name + '", "Inter", "Segoe UI", Roboto, Arial, "Noto Sans", sans-serif';
    mfont = '';
    return {
      s: s, env: env, small: small, pad: pad, bodyW: r2(p.w - pad * 2), pageH: p.h, family: family,
      accent: s.accent, soft: M.lighten(s.accent, 0.88), mid: M.lighten(s.accent, 0.5),
      tw: function (t, w) { return measure(t, family, w).width / 100; },
      d0: measure('0', family, 400).width / 100
    };
  }

  /* fitCols: how many columns of cells `wEm` wide (in em of `fs` pt) fit, and the size to use.
     The asked-for count wins when a slightly smaller size makes it fit; otherwise columns are dropped. */
  function fitCols(R, wEm, want, fs, gap) {
    var auto = gap == null;
    var cols = clamp(Math.round(want) || 1, 1, 8), cw, can;
    for (; cols >= 1; cols--) {
      if (auto) gap = cols >= 5 ? 4 : 6;
      cw = (R.bodyW - gap * (cols - 1)) / cols;
      can = wEm > 0 ? cw / (wEm * PT) : 999;
      if (can >= fs) return { cols: cols, fs: fs, cw: cw, gap: gap };
      if ((can >= fs * 0.84 && can >= 9) || cols === 1) return { cols: cols, fs: Math.max(5, Math.floor(can * 10) / 10), cw: cw, gap: gap };
    }
    return { cols: 1, fs: fs, cw: R.bodyW, gap: gap };
  }

  function blank(em, cls) { var b = el('span', 'ws-blank' + (cls ? ' ' + cls : '')); b.style.width = r2(em) + 'em'; return b; }

  /* grid: cells into rows (each row is one block for the page flow). items: [{ node, ans, w (em), n?, key? }] */
  function grid(R, items, o) {
    o = o || {};
    var s = R.s, numbered = s.numbered && o.numbered !== false, lab = numbered ? 1.9 : 0, maxW = 0;
    items.forEach(function (it) { if (it.w > maxW) maxW = it.w; });
    var fs = o.fs || s.size, room = R.bodyW / (fs * PT);
    var wEm = o.wrap ? Math.min((maxW + lab) * 1.05 + 0.3, room) : (maxW + lab) * 1.05 + 0.3;
    var fit = o.fit || fitCols(R, wEm, o.cols || s.cols, fs, o.gap);
    var blocks = [], row = null;
    items.forEach(function (it, i) {
      if (i % fit.cols === 0) { row = rowEl(fit, o); blocks.push(row); }
      row.appendChild(cellEl(numbered, it.n || i + 1, it.node, o.cellCls));
    });
    return { blocks: blocks, fit: fit, total: items.length, answers: items.map(function (it, i) { return { n: it.n || i + 1, ans: it.ans, key: it.key, kw: it.kw }; }) };
  }
  function rowEl(fit, o) {
    var row = el('div', 'ws-row' + (o.top ? ' ws-top' : '') + (o.cls ? ' ' + o.cls : ''));
    row.style.fontSize = fit.fs + 'pt';
    row.style.gridTemplateColumns = 'repeat(' + fit.cols + ', minmax(0, 1fr))';
    row.style.columnGap = fit.gap + 'mm';
    if (o.minH) row.style.minHeight = o.minH;
    if (o.grow !== false) row.setAttribute('data-grow', String(o.grow || 1.3));
    return row;
  }
  function cellEl(numbered, n, node, cls) {
    var c = el('div', 'ws-cell' + (cls ? ' ' + cls : ''));
    if (numbered) c.appendChild(el('span', 'ws-n', n + '.'));
    c.appendChild(node);
    return c;
  }
  /* After the flow: share out spare room on each page between the rows (never more than each row's own limit), so a
     sheet of twenty sums fills its page with room to write instead of crowding the top. Sizes only grow into free space. */
  function stretch(pages) {
    pages.forEach(function (pg) {
      var body = pg.querySelector('.mp-body');
      if (!body || !body.lastElementChild) return;
      /* one block taller than a whole page (a very long word at a very large size): make its text smaller until it fits */
      for (var t = 0; t < 16 && M.over(body); t++) [].forEach.call(body.children, function (c) { var fs = parseFloat(c.style.fontSize); if (fs > 5) c.style.fontSize = Math.max(5, Math.round(fs * 8.5) / 10) + 'pt'; });
      var rows = [].filter.call(body.children, function (c) { return c.hasAttribute('data-grow'); });
      if (!rows.length) return;
      var free = body.getBoundingClientRect().bottom - body.lastElementChild.getBoundingClientRect().bottom - 3;
      if (free < 3) return;
      var hs = rows.map(function (r) { return r.getBoundingClientRect().height; }), each = free / rows.length;
      rows.forEach(function (r, i) {
        var add = Math.min(each, hs[i] * (Number(r.getAttribute('data-grow')) || 1.3));
        r.style.minHeight = (Math.floor((hs[i] + add) / PX * 10) / 10) + 'mm';
      });
    });
  }

  /* ---------- the page: header, body, footer ---------- */
  function makePage(R, o) {
    var s = R.s, env = R.env;
    var pg = env.page({ pad: R.pad, cls: 'ws-look-' + s.look + (o.key ? ' ws-keypage' : '') + (R.small ? ' ws-small' : '') });
    pg.style.fontFamily = R.family;
    if (s.look === 'frame') pg.appendChild(el('div', 'ws-frame'));
    var title = null;
    if (o.head) {
      var h = el('div', 'ws-head');
      var text = o.key ? (s.title.trim() ? 'Answers: ' + s.title.trim() : 'Answers') : s.title.trim();
      if (text) {
        title = el('div', 'ws-title', text);
        if (s.look === 'band') title.style.color = M.readable(s.accent);
        h.appendChild(title);
      }
      if (!o.key) {
        var f = el('div', 'ws-fields');
        [['showName', 'Name', 'ws-f-name'], ['showClass', 'Class', ''], ['showDate', 'Date', '']].forEach(function (x) {
          if (!s[x[0]]) return;
          var b = el('span', 'ws-field ' + x[2]); b.appendChild(el('b', '', x[1])); b.appendChild(el('i', '')); f.appendChild(b);
        });
        if (s.showScore) {
          var sc = el('span', 'ws-field ws-f-score'); sc.appendChild(el('b', '', 'Score')); sc.appendChild(el('i', ''));
          if (o.total) sc.appendChild(el('b', 'ws-of', '/ ' + o.total));
          f.appendChild(sc);
        }
        if (f.children.length) h.appendChild(f);
        if (s.instruction.trim()) h.appendChild(el('div', 'ws-instr', s.instruction.trim()));
      }
      if (h.children.length) pg.appendChild(h);
    }
    var body = env.body(pg, 'ws-body');
    pg.appendChild(el('div', 'mp-foot'));
    env.mount(pg);
    if (title) env.fit(title, o.key ? (R.small ? 13 : 15) : (R.small ? 16 : 21), 10);
    return { page: pg, body: body };
  }
  function footers(R, pages) {
    pages.forEach(function (pg, i) {
      var f = pg.querySelector('.mp-foot');
      if (!f) return;
      f.appendChild(el('span', '', R.s.title.trim().slice(0, 90)));
      f.appendChild(el('span', '', pages.length > 1 ? 'Page ' + (i + 1) + ' of ' + pages.length : ''));
    });
  }
  function note(text) { return el('div', 'ws-note', text); }

  /* ---------- maths drills ---------- */
  function carries(a, b) { var c = 0, n = 0; while (a > 0 || b > 0) { c = a % 10 + b % 10 + c > 9 ? 1 : 0; n += c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return n; }
  function borrows(a, b) { var c = 0, n = 0; while (a > 0 || b > 0) { c = a % 10 - b % 10 - c < 0 ? 1 : 0; n += c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return n; }
  function makeSum(s, rnd, op) {
    var a = 0, b = 0, ans = 0, rem = 0, ok = false, t, x;
    for (t = 0; t < 120 && !ok; t++) {
      a = ri(rnd, s.aMin, s.aMax); b = ri(rnd, s.bMin, s.bMax); rem = 0;
      if (op === '+') { ans = a + b; ok = s.regroup === 'any' || (s.regroup === 'none') === (carries(a, b) === 0); }
      else if (op === '-') {
        if (a < b && !s.negatives) { x = a; a = b; b = x; }
        ans = a - b; ok = a < b || s.regroup === 'any' || (s.regroup === 'none') === (borrows(a, b) === 0);
      }
      else if (op === 'x') { ans = a * b; ok = true; }
      else {
        if (b < 1) b = s.bMax >= 1 ? ri(rnd, 1, s.bMax) : 1;
        if (b === 1 && s.bMax > 1 && t < 60) continue;
        if (s.remainders) { if (a < b && s.aMax >= b && t < 60) continue; ans = Math.floor(a / b); rem = a % b; ok = true; }
        else {
          var lo = Math.max(1, Math.ceil(s.aMin / b)), hi = Math.floor(s.aMax / b);
          if (hi < lo) { if (t < 100) continue; lo = 1; hi = 10; }
          ans = ri(rnd, lo, hi); a = ans * b; ok = true;
        }
      }
    }
    return { a: a, b: b, op: op, ans: ans, rem: rem, text: rem ? ans + ' r ' + rem : fmt(ans) };
  }
  /* 12 + 7 = ___ (hide: 'a', 'b' or 'ans') */
  function sumItem(R, A, sign, B, C, hide) {
    var parts = [A, sign, B, '=', C], idx = hide === 'a' ? 0 : hide === 'b' ? 2 : 4, w = 4 * 0.32;
    var node = el('span', 'ws-q');
    parts.forEach(function (t, i) {
      if (i === idx) { var bw = Math.max(i === 4 ? 2.6 : 2.1, R.tw(t) + 0.9); node.appendChild(blank(bw)); w += bw; }
      else { node.appendChild(el('span', i % 2 ? 'ws-op' : 'ws-num', t)); w += R.tw(t); }
    });
    return { node: node, ans: parts[idx], w: w };
  }
  function hideFor(s, rnd, q) {
    if (q && q.rem) return 'ans';
    if (s.missing === 'number') return rnd() < 0.5 ? 'a' : 'b';
    if (s.missing === 'mix') { var v = rnd(); return v < 0.34 ? 'a' : v < 0.67 ? 'b' : 'ans'; }
    return 'ans';
  }
  /* a sum set out in columns, or a long-division frame */
  function stackItem(R, q) {
    var A = fmt(q.a), B = fmt(q.b), sp = R.s.spacing, box, w, dw = R.d0 + 0.14;
    if (q.op === '/') {
      box = el('div', 'ws-ld');
      var row = el('div', 'ws-ld-row');
      row.appendChild(el('span', 'ws-ld-d', B)); row.appendChild(el('span', 'ws-ld-n', A));
      box.appendChild(row);
      var work = el('div', 'ws-st-ans'); work.style.height = r2(1.3 + 1.5 * sp) + 'em'; box.appendChild(work);
      w = (A.length + B.length) * dw + 1.6;
    } else {
      box = el('div', 'ws-st');
      box.appendChild(el('div', 'ws-st-a', A));
      var rb = el('div', 'ws-st-b'); rb.appendChild(el('span', 'ws-st-op', SIGN[q.op])); rb.appendChild(el('span', '', B)); box.appendChild(rb);
      var lines = q.op === 'x' && B.length > 1 ? B.length + 1 : 1;
      var ans = el('div', 'ws-st-ans'); ans.style.height = r2(1.35 * lines * (0.7 + 0.3 * sp)) + 'em'; box.appendChild(ans);
      w = Math.max(A.length, B.length + 1.7, String(Math.abs(q.ans)).length) * dw + 0.3;
      box.style.minWidth = r2(w) + 'em';
    }
    return { node: box, ans: q.text, w: w + 0.2 };
  }
  function genMaths(R, p) {
    var s = R.s, rnd = R.env.rng('maths' + p), ops = OPS[s.op] || OPS.add, stacked = s.layout === 'stacked', seen = {}, items = [], i, t, q, k;
    for (i = 0; i < s.count; i++) {
      for (t = 0; t < 30; t++) { q = makeSum(s, rnd, ops[Math.floor(rnd() * ops.length) % ops.length]); k = q.a + q.op + q.b; if (!seen[k]) break; }
      seen[k] = 1;
      items.push(stacked ? stackItem(R, q) : sumItem(R, fmt(q.a), SIGN[q.op], fmt(q.b), q.text, hideFor(s, rnd, q)));
    }
    return stacked ? grid(R, items, { top: true, cls: 'ws-row-st', minH: r2(4.2 + 1.2 * s.spacing) + 'em', grow: 1.2 })
      : grid(R, items, { minH: r2(2.1 * s.spacing) + 'em' });
  }

  /* ---------- times tables ---------- */
  function genTables(R, p) {
    var s = R.s, rnd = R.env.rng('tables' + p), upTo = s.tableUpTo === '12' ? 12 : 10, lists = [], i;
    parseNums(s.tables, 1, 99, 12, [2, 5, 10]).forEach(function (t) {
      var mul = [], div = [];
      for (i = 1; i <= upTo; i++) { mul.push({ a: t, b: i, op: 'x', ans: t * i }); div.push({ a: t * i, b: t, op: '/', ans: i }); }
      if (s.tableMode !== 'div') lists.push({ label: TIMES + ' ' + t, facts: mul });
      if (s.tableMode !== 'mul') lists.push({ label: DIVIDE + ' ' + t, facts: div });
    });
    function item(q) { return sumItem(R, fmt(q.a), SIGN[q.op], fmt(q.b), fmt(q.ans), hideFor(s, rnd, null)); }
    var minH = r2(2.1 * s.spacing) + 'em';
    if (s.tableOrder === 'shuffled') {
      var all = [];
      lists.forEach(function (l) { all = all.concat(l.facts); });
      return grid(R, M.shuffle(all, rnd).map(item), { minH: minH });
    }
    /* in order: one table down each column */
    var made = lists.map(function (l) { return { label: l.label, facts: l.facts, items: l.facts.map(item) }; }), maxW = 0, numbered = s.numbered, blocks = [], answers = [], n = 0;
    made.forEach(function (l) { l.items.forEach(function (it) { if (it.w > maxW) maxW = it.w; }); });
    var fit = fitCols(R, (maxW + (numbered ? 1.9 : 0)) * 1.05 + 0.3, Math.min(s.cols, made.length), s.size);
    for (var g = 0; g < made.length; g += fit.cols) {
      var group = made.slice(g, g + fit.cols);
      var head = rowEl(fit, { cls: 'ws-thead' + (g ? ' ws-thead-next' : ''), grow: false });
      head.removeAttribute('data-grow'); head.setAttribute('data-keep-next', '');
      group.forEach(function (l) { head.appendChild(el('div', 'ws-th' + (numbered ? ' ws-th-n' : ''), l.label)); });
      blocks.push(head);
      for (var r = 0; r < upTo; r++) {
        var row = rowEl(fit, { minH: minH });
        for (var c = 0; c < group.length; c++) {
          var it = group[c].items[r], num = n + c * upTo + r + 1;
          row.appendChild(cellEl(numbered, num, it.node));
          answers.push({ n: num, ans: it.ans, q: numbered ? '' : fmt(group[c].facts[r].a) + ' ' + SIGN[group[c].facts[r].op] + ' ' + fmt(group[c].facts[r].b) });
        }
        blocks.push(row);
      }
      n += group.length * upTo;
    }
    answers.sort(function (x, y) { return x.n - y.n; });
    return { blocks: blocks, answers: answers, total: n };
  }

  /* ---------- number skills ---------- */
  function frac(n, d) {
    var f = el('span', 'ws-frac' + (n == null ? ' ws-fblank' : ''));
    f.appendChild(el('span', '', n == null ? '' : n)); f.appendChild(el('span', '', n == null ? '' : d));
    return f;
  }
  function qmid(parts) {
    var q = el('span', 'ws-q ws-q-mid');
    parts.forEach(function (x) { q.appendChild(typeof x === 'string' ? el('span', 'ws-op', x) : x); });
    return q;
  }
  function circle() { return el('span', 'ws-circle'); }
  function fracW(R, n, d) { return Math.max(R.tw(n), R.tw(d), 0.9) + 0.6; }
  function decText(v, places) { var sc = Math.pow(10, places), sgn = v < 0 ? MINUS : ''; v = Math.abs(v); var whole = Math.floor(v / sc), f = String(v % sc); while (f.length < places) f = '0' + f; return sgn + whole + '.' + f; }
  function bondSvg(R, whole, a, b, hide) {
    function num(x, y, v, hidden) {
      var kids = [svg('circle', { cx: x, cy: y, r: 11.5, fill: '#FFFFFF', stroke: INK, 'stroke-width': 0.9, 'stroke-dasharray': hidden ? '2.2 1.6' : null })];
      if (!hidden) { var t = svg('text', { x: x, y: r2(y + 3.6), 'text-anchor': 'middle', 'font-family': R.family, 'font-size': String(v).length > 3 ? 7.4 : String(v).length > 2 ? 8.6 : 10.5, 'font-weight': 400, fill: INK }); t.textContent = v; kids.push(t); }
      return kids;
    }
    var kids = [svg('line', { x1: 32, y1: 14, x2: 14, y2: 39, stroke: INK, 'stroke-width': 0.9 }), svg('line', { x1: 32, y1: 14, x2: 50, y2: 39, stroke: INK, 'stroke-width': 0.9 })]
      .concat(num(32, 13, whole, false), num(14, 39, a, hide === 'a'), num(50, 39, b, hide === 'b'));
    var g = svg('svg', { viewBox: '0 0 64 52' }, kids);
    g.style.width = '6.8em'; g.style.height = '5.53em';
    return g;
  }
  var MASKS = ['110100', '110010', '111000', '011010', '101100', '001101', '110001', '011001'];
  function genNumber(R, p) {
    var s = R.s, topic = s.topic, rnd = R.env.rng('number-' + topic + p), items = [], seen = {}, i, t, it, key;
    var maxDen = Math.max(2, s.maxDen), nMax = Math.max(1, s.numMax);
    function one() {
      var a, b, c, d, n, k, x, y, parts, node, w;
      if (topic === 'fracCompare') {
        b = ri(rnd, 2, maxDen); a = ri(rnd, 1, b - 1); d = s.sameDen ? b : ri(rnd, 2, maxDen); c = ri(rnd, 1, d - 1);
        return { k: a + '/' + b + ':' + c + '/' + d, same: a === c && b === d, node: qmid([frac(a, b), circle(), frac(c, d)]), ans: a * d < c * b ? '<' : a * d > c * b ? '>' : '=', w: fracW(R, a, b) + fracW(R, c, d) + 1.7 + 1.1 };
      }
      if (topic === 'fracAdd') {
        d = ri(rnd, 2, maxDen);
        var sub = d >= 3 && rnd() < 0.5;
        if (sub) { a = ri(rnd, 2, d - 1); b = ri(rnd, 1, a - 1); n = a - b; } else { a = ri(rnd, 1, d - 1); b = ri(rnd, 1, d - a); n = a + b; }
        k = gcd(n, d);
        return { k: a + (sub ? '-' : '+') + b + '/' + d, node: qmid([frac(a, d), sub ? MINUS : '+', frac(b, d), '=', frac(null)]), ans: n + '/' + d + (n === d ? ' = 1' : k > 1 ? ' = ' + (n / k) + '/' + (d / k) : ''), w: fracW(R, a, d) + fracW(R, b, d) + 2.5 + 1.3 + 1.6 };
      }
      if (topic === 'fracSimplify') {
        d = ri(rnd, 2, maxDen); a = ri(rnd, 1, d - 1); k = gcd(a, d); a /= k; d /= k; if (d < 2) { a = 1; d = 2; }
        k = ri(rnd, 2, 5);
        return { k: a * k + '/' + d * k, node: qmid([frac(a * k, d * k), '=', frac(null)]), ans: a + '/' + d, w: fracW(R, a * k, d * k) + 2.5 + 0.7 + 0.9 };
      }
      if (topic === 'decimals') {
        var places = s.decPlaces === '2' ? 2 : 1, sc = Math.pow(10, places), top = Math.max(2, nMax * sc - 1);
        x = ri(rnd, 1, top); y = ri(rnd, 1, top);
        var minus = rnd() < 0.5;
        if (minus && x < y) { t = x; x = y; y = t; }
        it = sumItem(R, decText(x, places), minus ? MINUS : '+', decText(y, places), decText(minus ? x - y : x + y, places), 'ans');
        it.k = x + (minus ? '-' : '+') + y; return it;
      }
      if (topic === 'compare') {
        x = ri(rnd, 0, nMax); t = rnd();
        if (t < 0.12) y = x;
        else if (t < 0.5) {            /* a near miss: the same digits in another order, or a close neighbour */
          var ds = String(x).split('');
          if (ds.length > 1 && rnd() < 0.6) { var i1 = ri(rnd, 0, ds.length - 2), sw = ds[i1]; ds[i1] = ds[i1 + 1]; ds[i1 + 1] = sw; y = parseInt(ds.join(''), 10); } else y = clamp(x + ri(rnd, -9, 9), 0, nMax);
        } else y = ri(rnd, 0, nMax);
        return { k: x + ':' + y, node: qmid([el('span', 'ws-num', x), circle(), el('span', 'ws-num', y)]), ans: x < y ? '<' : x > y ? '>' : '=', w: R.tw(x) + R.tw(y) + 1.7 + 1.1 };
      }
      if (topic === 'placeValue') {
        n = ri(rnd, Math.min(11, nMax), Math.max(20, nMax));
        var dg = String(n).split('').map(Number), L = dg.length, nz = [];
        dg.forEach(function (v, j) { if (v) nz.push(j); });
        var form = nz.length < 2 ? 0 : Math.floor(rnd() * 3), pos = nz[Math.floor(rnd() * nz.length) % nz.length], val = dg[pos] * Math.pow(10, L - 1 - pos);
        if (form === 0) {
          node = el('span', 'ws-q');
          var numEl = el('span', 'ws-num');
          dg.forEach(function (v, j) { numEl.appendChild(el('span', j === pos ? 'ws-ul' : '', v)); });
          node.appendChild(numEl); node.appendChild(el('span', 'ws-gap', '')); node.appendChild(blank(Math.max(2.6, R.tw(val) + 0.9)));
          return { k: 'u' + n + '.' + pos, node: node, ans: String(val), w: R.tw(n) + 1.4 + Math.max(2.6, R.tw(val) + 0.9) + 0.4 };
        }
        parts = nz.map(function (j) { return dg[j] * Math.pow(10, L - 1 - j); });
        node = el('span', 'ws-q'); w = 0;
        function put(txt, cls) { node.appendChild(el('span', cls, txt)); w += R.tw(txt) + 0.32; }
        function gap(v) { var bw = Math.max(2.4, R.tw(v) + 0.9); node.appendChild(blank(bw)); w += bw + 0.32; }
        if (form === 1) {
          put(String(n), 'ws-num'); put('=', 'ws-op');
          parts.forEach(function (v, j) { if (j) put('+', 'ws-op'); if (v === val) gap(v); else put(String(v), 'ws-num'); });
          return { k: 'e' + n + '.' + pos, node: node, ans: String(val), w: w };
        }
        parts.forEach(function (v, j) { if (j) put('+', 'ws-op'); put(String(v), 'ws-num'); });
        put('=', 'ws-op'); gap(n);
        return { k: 'c' + n, node: node, ans: String(n), w: w };
      }
      if (topic === 'skip') {
        var steps = parseNums(s.skipBy, 1, 1000, 8, [2, 5, 10]), step = steps[Math.floor(rnd() * steps.length) % steps.length], len = 6;
        var first = step * ri(rnd, 0, Math.max(1, Math.floor(nMax / step) - len + 1)), seq = [], mask = MASKS[Math.floor(rnd() * MASKS.length) % MASKS.length], hid = [];
        for (var q = 0; q < len; q++) seq.push(first + step * q);
        if (s.skipBack && rnd() < 0.5) seq.reverse();
        var bw = Math.max(2.1, R.tw(seq[0] > seq[len - 1] ? seq[0] : seq[len - 1]) + 0.9);
        node = el('span', 'ws-q ws-q-mid ws-seq');
        seq.forEach(function (v, j) { var show = mask.charAt(j) === '1', bx = el('span', 'ws-box' + (show ? '' : ' ws-box-b'), show ? v : ''); bx.style.minWidth = r2(bw) + 'em'; node.appendChild(bx); if (!show) hid.push(v); });
        return { k: seq.join(',') + mask, node: node, ans: hid.join(', '), w: len * bw + (len - 1) * 0.3 + 0.2 };
      }
      /* number bonds */
      var total = Math.max(2, s.bondTotal);
      a = ri(rnd, 0, total); b = total - a;
      var hide = rnd() < 0.5 ? 'a' : 'b';
      if (s.bondStyle === 'sums') { it = sumItem(R, fmt(a), '+', fmt(b), fmt(total), hide); it.k = a + '+' + b + hide; return it; }
      return { k: a + '+' + b + hide, node: bondSvg(R, total, a, b, hide), ans: String(hide === 'a' ? a : b), w: 6.9 };
    }
    for (i = 0; i < s.count; i++) {
      for (t = 0; t < 30; t++) { it = one(); key = it.k; if (!seen[key] && !(it.same && t < 20)) break; }
      seen[key] = 1; items.push(it);
    }
    var sp = s.spacing;
    if (topic === 'fracCompare' || topic === 'fracAdd' || topic === 'fracSimplify') return grid(R, items, { minH: r2(2.2 + 1.3 * sp) + 'em', grow: 1, cellCls: 'ws-cell-mid' });
    if (topic === 'skip') return grid(R, items, { minH: r2(1.7 + 1.1 * sp) + 'em', grow: 1, cellCls: 'ws-cell-mid' });
    if (topic === 'bonds' && s.bondStyle !== 'sums') return grid(R, items, { top: true, minH: r2(5.8 + 1.1 * sp) + 'em', grow: 0.8 });
    return grid(R, items, { minH: r2(2.1 * sp) + 'em', cellCls: topic === 'compare' ? 'ws-cell-mid' : '' });
  }

  /* ---------- telling the time ---------- */
  var WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  function numWord(n) { return n < 20 ? (n === 0 ? 'zero' : WORDS[n]) : 'twenty' + (n > 20 ? '-' + WORDS[n - 20] : ''); }
  function timeDigits(h, m) { return h + ':' + (m < 10 ? '0' : '') + m; }
  function timeWords(h, m) {
    var H = WORDS[h % 12], N = WORDS[(h + 1) % 12];
    if (m === 0) return H + " o'clock";
    if (m === 15) return 'quarter past ' + H;
    if (m === 30) return 'half past ' + H;
    if (m === 45) return 'quarter to ' + N;
    var past = m < 30, v = past ? m : 60 - m, unit = v % 5 === 0 ? '' : (v === 1 ? ' minute' : ' minutes');
    return numWord(v) + unit + (past ? ' past ' + H : ' to ' + N);
  }
  function clockSvg(R, d, h, m, hands, mini) {
    var kids = [svg('circle', { cx: 50, cy: 50, r: 47.5, fill: '#FFFFFF', stroke: INK, 'stroke-width': mini ? 2.6 : 1.5 })], i, a;
    function pt(deg, rad) { var q = deg * Math.PI / 180; return [r2(50 + Math.sin(q) * rad), r2(50 - Math.cos(q) * rad)]; }
    for (i = 0; i < 60; i++) {
      var big = i % 5 === 0;
      if (mini && !big) continue;
      var p1 = pt(i * 6, big ? (mini ? 39 : 42) : 44.4), p2 = pt(i * 6, 47.5);
      kids.push(svg('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: INK, 'stroke-width': big ? (mini ? 2.4 : 1.4) : 0.55 }));
    }
    if (!mini) for (i = 1; i <= 12; i++) {
      a = pt(i * 30, 33.5);
      var t = svg('text', { x: a[0], y: r2(a[1] + 3.5), 'text-anchor': 'middle', 'font-family': R.family, 'font-size': 10, 'font-weight': 400, fill: INK });
      t.textContent = i; kids.push(t);
    }
    if (hands) {
      var hp = pt(((h % 12) + m / 60) * 30, mini ? 22 : 21), mp = pt(m * 6, mini ? 36 : 35);
      kids.push(svg('line', { x1: 50, y1: 50, x2: mp[0], y2: mp[1], stroke: INK, 'stroke-width': mini ? 3.2 : 1.9, 'stroke-linecap': 'round' }));
      kids.push(svg('line', { x1: 50, y1: 50, x2: hp[0], y2: hp[1], stroke: R.accent, 'stroke-width': mini ? 5 : 3.4, 'stroke-linecap': 'round' }));
    }
    kids.push(svg('circle', { cx: 50, cy: 50, r: mini ? 4 : 2.6, fill: INK }));
    return svg('svg', { viewBox: '0 0 100 100', width: r2(d) + 'mm', height: r2(d) + 'mm' }, kids);
  }
  function genTime(R, p) {
    var s = R.s, rnd = R.env.rng('time' + p), step = { hour: 60, half: 30, quarter: 15, five: 5, one: 1 }[s.timeStep] || 30, seen = {}, items = [], i, t, h, m, k;
    var fit = fitCols(R, 0, s.cols, s.size), read = s.timeTask !== 'draw';
    var d = clamp(Math.floor(fit.cw * 0.78), 18, R.small ? 38 : 50), lab = Math.min(s.size, 16);
    for (i = 0; i < s.count; i++) {
      for (t = 0; t < 40; t++) { h = ri(rnd, 1, 12); m = ri(rnd, 0, 60 / step - 1) * step; k = h + ':' + m; if (!seen[k]) break; }
      seen[k] = 1;
      var node = el('div', 'ws-clock'), line = el('div', 'ws-clock-l');
      node.appendChild(clockSvg(R, d, h, m, read, false));
      line.style.fontSize = lab + 'pt';
      if (read) { line.appendChild(blank(2.3)); line.appendChild(el('span', 'ws-colon', ':')); line.appendChild(blank(2.3)); }
      else line.appendChild(el('span', 'ws-time', s.timeLabel === 'words' ? timeWords(h, m) : timeDigits(h, m)));
      node.appendChild(line);
      items.push({ node: node, ans: timeDigits(h, m), w: 0, key: read ? null : [h, m] });
    }
    return grid(R, items, { fit: fit, top: true, cellCls: 'ws-cell-clock', minH: r2(d + lab * PT * 1.6 + 3 + 5 * s.spacing) + 'mm', grow: 0.6 });
  }

  /* ---------- handwriting ---------- */
  function genWriting(R) {
    var s = R.s, W = R.bodyW, i;
    var mx = measure('x', R.family, 400), mh = measure('dhkl', R.family, 400), mp = measure('gpqy', R.family, 400);
    var asc = clamp((mh.actualBoundingBoxAscent || 73) / 100, 0.5, 1), xr = clamp((mx.actualBoundingBoxAscent || 50) / 100, 0.3, asc), dr = clamp((mp.actualBoundingBoxDescent || 22) / 100, 0.12, 0.4);
    var H = s.hwHeight, F = H / asc, xh = xr * F, D = Math.max(dr * F, H * 0.26);
    var padT = 2, padB = (s.hwRule === 'four' ? 3.5 : 2) + 3 * s.spacing, rowH = r2(padT + H + D + padB), base = r2(padT + H);
    var x0 = 2, avail = W - x0 * 2, gap = 0.5 * F;
    var cBase = R.accent, cLine = M.lighten(R.accent, 0.45), cTrace = '#B9B6C1';
    function row(marks) {
      var kids = [];
      function ln(y, col, sw, dash) { kids.push(svg('line', { x1: 0, y1: r2(y), x2: r2(W), y2: r2(y), stroke: col, 'stroke-width': sw, 'stroke-dasharray': dash || null })); }
      if (s.hwRule !== 'two') ln(base - H, cLine, 0.25);
      ln(base - xh, cLine, 0.25, s.hwRule === 'two' ? null : '1.6 1.2');
      ln(base, cBase, 0.35);
      if (s.hwRule === 'four') ln(base + D, cLine, 0.25);
      (marks || []).forEach(function (mk) {
        var a = { x: r2(mk.x), y: base, 'font-family': R.family, 'font-size': r2(F), 'font-weight': 400 };
        if (mk.squeeze) { a.textLength = r2(avail); a.lengthAdjust = 'spacingAndGlyphs'; }
        if (mk.model) a.fill = INK;
        else if (s.hwTrace === 'dotted') { a.fill = 'none'; a.stroke = '#6F6C79'; a['stroke-width'] = 0.32; a['stroke-dasharray'] = '0.05 0.85'; a['stroke-linecap'] = 'round'; a['stroke-linejoin'] = 'round'; }
        else if (s.hwTrace === 'outline') { a.fill = 'none'; a.stroke = '#8A8794'; a['stroke-width'] = 0.25; a['stroke-linejoin'] = 'round'; }
        else a.fill = cTrace;
        var t = svg('text', a); t.textContent = mk.text; kids.push(t);
      });
      var g = svg('svg', { viewBox: '0 0 ' + r2(W) + ' ' + rowH, width: r2(W) + 'mm', height: rowH + 'mm' }, kids);
      var b = el('div', 'ws-hw'); b.appendChild(g);
      return b;
    }
    function wrap(text) {
      var out = [], cur = '';
      text.split(' ').forEach(function (w) {
        var next = cur ? cur + ' ' + w : w;
        if (cur && R.tw(next) * F > avail) { out.push(cur); cur = w; } else cur = next;
      });
      if (cur) out.push(cur);
      return out;
    }
    var entries = tidy(s.hwText), blocks = [];
    if (!entries.length) {
      var n = Math.max(3, Math.floor((R.pageH - R.pad * 2 - 60) / rowH));
      for (i = 0; i < n; i++) blocks.push(row());
      return { blocks: blocks, answers: [], total: 0 };
    }
    var trace = s.hwTrace !== 'none';
    entries.forEach(function (entry) {
      var rows = [];
      wrap(entry).forEach(function (text) {
        var w = R.tw(text) * F, marks = [], x = x0, squeeze = w > avail;
        if (squeeze) w = avail;
        if (s.hwModel || !trace) { marks.push({ x: x, text: text, model: true, squeeze: squeeze }); x += w + gap; }
        if (trace) {
          if (marks.length && x + w > x0 + avail + 0.01) { rows.push(row(marks)); marks = []; x = x0; }
          do { marks.push({ x: x, text: text, squeeze: squeeze }); x += w + gap; } while (s.hwRepeat === 'fill' && x + w <= x0 + avail + 0.01 && marks.length < 40);
        }
        rows.push(row(marks));
      });
      for (i = 0; i < s.hwBlank; i++) rows.push(row());
      rows.forEach(function (b, j) { if (j < rows.length - 1 && rows.length <= 5) b.setAttribute('data-keep-next', ''); blocks.push(b); });
    });
    return { blocks: blocks, answers: [], total: 0 };
  }

  /* ---------- words ---------- */
  function scramble(word, rnd) {
    return word.split(' ').map(function (w) {
      var cs = chars(w), out = w, t;
      if (cs.length < 2) return w;
      for (t = 0; t < 12 && out === w; t++) out = M.shuffle(cs, rnd).join('');
      return out;
    }).join(' ');
  }
  function letterName(i) { var s = ''; i += 1; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function genWords(R, p) {
    var s = R.s, task = s.wordTask, rnd = R.env.rng('words-' + task + p), sp = s.spacing, blocks = [], answers = [], items, list;
    if (task === 'match') {
      var pairs = [];
      tidy(s.pairs).forEach(function (line) { var i = line.indexOf('|'); if (i < 1) return; var a = line.slice(0, i).trim(), b = line.slice(i + 1).trim(); if (a && b) pairs.push([a, b]); });
      if (!pairs.length) return { blocks: [note('Add pairs in the settings, one on each line, with a | between the two sides.')], answers: [], total: 0 };
      var order = M.shuffle(pairs.map(function (x, i) { return i; }), rnd);
      if (pairs.length > 1) for (var t = 0; t < 8 && order.every(function (v, i) { return v === i; }); t++) order = M.shuffle(order, rnd);
      pairs.forEach(function (pr, i) {
        var row = el('div', 'ws-match');
        row.style.fontSize = s.size + 'pt'; row.style.minHeight = r2(2.3 * sp) + 'em'; row.setAttribute('data-grow', '1.2');
        var L = el('div', 'ws-m-l'); L.appendChild(el('span', 'ws-n', (i + 1) + '.')); L.appendChild(el('span', 'ws-m-t', pr[0]));
        var Rt = el('div', 'ws-m-r'); Rt.appendChild(el('span', 'ws-n ws-n-l', letterName(i) + '.')); Rt.appendChild(el('span', 'ws-m-t', pairs[order[i]][1]));
        row.appendChild(L); row.appendChild(el('span', 'ws-dot')); row.appendChild(el('span', 'ws-m-gap')); row.appendChild(el('span', 'ws-dot')); row.appendChild(Rt);
        blocks.push(row);
        answers.push({ n: i + 1, ans: letterName(order.indexOf(i)) });
      });
      return { blocks: blocks, answers: answers, total: pairs.length };
    }
    if (task === 'blanks') {
      var sents = tidy(s.sentences), bank = [];
      if (!sents.length) return { blocks: [note('Add sentences in the settings. Put underscores around the word to hide, like _this_.')], answers: [], total: 0 };
      sents.forEach(function (line, i) {
        var row = el('div', 'ws-sent'), txt = el('div', 'ws-sent-t'), last = 0, m, re = /_([^_]+)_/g, hid = [];
        row.style.fontSize = s.size + 'pt'; row.style.paddingBottom = r2(0.35 + 0.55 * sp) + 'em';
        row.appendChild(el('span', 'ws-n', (i + 1) + '.'));
        while ((m = re.exec(line))) {
          if (m.index > last) txt.appendChild(document.createTextNode(line.slice(last, m.index)));
          txt.appendChild(blank(clamp(R.tw(m[1].trim()) + 1.6, 4, 13), 'ws-blank-in'));
          hid.push(m[1].trim()); last = m.index + m[0].length;
        }
        if (last < line.length) txt.appendChild(document.createTextNode(line.slice(last)));
        row.appendChild(txt); blocks.push(row);
        bank = bank.concat(hid);
        if (hid.length) answers.push({ n: i + 1, ans: hid.join(', ') });
      });
      if (s.wordBank && bank.length) {
        var bx = el('div', 'ws-bank'), ws = el('div', 'ws-bank-w');
        bx.style.fontSize = s.size + 'pt';
        bx.appendChild(el('div', 'ws-bank-h', 'Word bank'));
        M.shuffle(bank, rnd).forEach(function (w) { ws.appendChild(el('span', '', w)); });
        bx.appendChild(ws); blocks.unshift(bx);
      }
      return { blocks: blocks, answers: answers, total: answers.length };
    }
    list = tidy(s.words);
    if (!list.length) return { blocks: [note('Add words in the settings, one on each line.')], answers: [], total: 0 };
    if (task === 'spell') {
      var head = el('div', 'ws-lcw ws-lcw-h');
      head.style.fontSize = s.size + 'pt'; head.setAttribute('data-keep-next', '');
      ['Look and say', 'Write', 'Cover and write', 'Check'].forEach(function (x) { head.appendChild(el('div', '', x)); });
      blocks.push(head);
      list.forEach(function (w) {
        var row = el('div', 'ws-lcw');
        row.style.fontSize = s.size + 'pt'; row.style.minHeight = r2(2.3 * sp) + 'em'; row.setAttribute('data-grow', '0.9');
        row.appendChild(el('div', 'ws-lcw-w', w)); row.appendChild(el('div', '')); row.appendChild(el('div', '')); row.appendChild(el('div', ''));
        blocks.push(row);
      });
      return { blocks: blocks, answers: [], total: list.length };
    }
    if (task === 'unscramble') {
      items = list.map(function (w) {
        var sc = scramble(w, rnd), node = el('span', 'ws-uq'), wEm = R.tw(sc) + chars(sc).length * 0.16;
        node.appendChild(el('span', 'ws-scr', sc)); node.appendChild(el('span', 'ws-fill'));
        return { node: node, ans: w, w: wEm + 0.8 + Math.max(5, wEm * 0.9) };
      });
      return grid(R, items, { wrap: true, minH: r2(2.3 * sp) + 'em', cellCls: 'ws-cell-wide' });
    }
    /* missing letters */
    items = list.map(function (w) {
      var cs = chars(w), idx = [], hide = {}, node = el('span', 'ws-ml');
      cs.forEach(function (c, i) { if (LETTER.test(c)) idx.push(i); });
      var pool = idx.length > 2 ? idx.slice(1) : idx, want = idx.length < 2 ? 0 : Math.max(1, Math.round(idx.length * 0.35));
      if (s.hideLetters === 'vowels') { var vs = idx.filter(function (i) { return /^[aeiou]$/i.test(cs[i]); }); if (vs.length && vs.length < idx.length) { pool = vs; want = vs.length; } }
      M.shuffle(pool, rnd).slice(0, want).forEach(function (i) { hide[i] = 1; });
      cs.forEach(function (c, i) { node.appendChild(el('span', 'ws-ch' + (hide[i] ? ' ws-ch-b' : c === ' ' ? ' ws-ch-s' : ''), hide[i] ? '' : c)); });
      return { node: node, ans: w, w: cs.length * 1.02 + 0.3 };
    });
    return grid(R, items, { wrap: true, minH: r2(2.4 * sp) + 'em' });
  }

  /* ---------- the answer key ---------- */
  function keyBlocks(R, sets, starts) {
    var blocks = [], many = sets.filter(function (x) { return x.length; }).length > 1, fs = R.small ? 9 : 10;
    sets.forEach(function (list, si) {
      if (!list.length) return;
      if (many) { var h = el('div', 'ws-key-h', 'Page ' + (starts[si] + 1)); h.setAttribute('data-keep-next', ''); blocks.push(h); }
      var maxW = 0, clocks = false, room = R.bodyW / (fs * PT);
      list.forEach(function (a) { if (a.key) clocks = true; maxW = Math.max(maxW, R.tw(a.ans) + (a.q ? R.tw(a.q) + 0.6 : 0)); });
      var fit = fitCols(R, Math.min((maxW + 2.6) * 1.06 + (clocks ? 4.4 : 0.4), room), clocks ? 5 : 8, fs, 4), row = null;
      list.forEach(function (a, i) {
        if (i % fit.cols === 0) { row = el('div', 'ws-key-row'); row.style.fontSize = fit.fs + 'pt'; row.style.gridTemplateColumns = 'repeat(' + fit.cols + ', minmax(0, 1fr))'; blocks.push(row); }
        var c = el('div', 'ws-key-c');
        c.appendChild(el('span', 'ws-key-n' + (a.q ? ' ws-key-q' : ''), a.q || a.n + '.'));
        if (a.key) c.appendChild(clockSvg(R, 13, a.key[0], a.key[1], true, true));
        c.appendChild(el('span', 'ws-key-a', a.ans));
        row.appendChild(c);
      });
    });
    return blocks;
  }

  /* ---------- blank helpers (one page, drawn to the room the header leaves) ---------- */
  function blankPages(R) {
    var s = R.s, made = makePage(R, { head: true, total: 0 }), body = made.body, W = R.bodyW, Hb = Math.floor(body.clientHeight / PX * 10) / 10 - 0.6;
    var rnd = R.env.rng('blank-' + s.helper), i, j, kids = [], line = M.lighten(R.accent, 0.3), wrap = el('div', 'ws-helper');
    if (Hb < 20) { footers(R, [made.page]); return [made.page]; }
    function lineEl(x1, y1, x2, y2, sw, col) { return svg('line', { x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), stroke: col || line, 'stroke-width': sw }); }
    if (s.helper === 'graph') {
      var sz = Number(s.gridSize) || 5, nx = Math.floor((W - 0.6) / sz), ny = Math.floor((Hb - 0.6) / sz), gw = nx * sz, gh = ny * sz;
      for (i = 0; i <= nx; i++) kids.push(lineEl(i * sz, 0, i * sz, gh, i === 0 || i === nx ? 0.3 : 0.2));
      for (j = 0; j <= ny; j++) kids.push(lineEl(0, j * sz, gw, j * sz, j === 0 || j === ny ? 0.3 : 0.2));
      wrap.appendChild(svg('svg', { viewBox: '-0.3 -0.3 ' + r2(gw + 0.6) + ' ' + r2(gh + 0.6), width: r2(gw + 0.6) + 'mm', height: r2(gh + 0.6) + 'mm' }, kids));
    } else if (s.helper === 'numberline') {
      var from = s.nlFrom, to = s.nlTo, span = to - from, rows = clamp(s.nlRows, 1, 12), rh = Math.min(Hb / rows, 36), mgn = 8, len = W - mgn * 2;
      var unit = span <= 60 ? 1 : Math.max(1, s.nlStep);
      while (span / unit > 100) unit *= 2;
      var every = Math.max(unit, Math.ceil(Math.max(1, s.nlStep) / unit) * unit), fsz = 3.5, digits = Math.max(String(from).length, String(to).length);
      while (len * every / span < digits * fsz * 0.66 + 1.6 && every < span) every *= 2;
      for (j = 0; j < rows; j++) {
        kids = [];
        var y = Math.min(rh * 0.42, 12);
        kids.push(lineEl(2, y, W - 2, y, 0.45, INK));
        kids.push(svg('polygon', { points: '0.4,' + r2(y) + ' 3.2,' + r2(y - 1.5) + ' 3.2,' + r2(y + 1.5), fill: INK }));
        kids.push(svg('polygon', { points: r2(W - 0.4) + ',' + r2(y) + ' ' + r2(W - 3.2) + ',' + r2(y - 1.5) + ' ' + r2(W - 3.2) + ',' + r2(y + 1.5), fill: INK }));
        for (i = 0; from + i * unit <= to; i++) {
          var v = from + i * unit, x = mgn + len * (v - from) / span, main = (v - from) % every === 0;
          kids.push(lineEl(x, y - (main ? 2.6 : 1.5), x, y + (main ? 2.6 : 1.5), main ? 0.45 : 0.3, INK));
          if (main && s.nlNumbers) { var t = svg('text', { x: r2(x), y: r2(y + 2.6 + fsz + 0.6), 'text-anchor': 'middle', 'font-family': R.family, 'font-size': fsz, fill: INK }); t.textContent = fmt(v); kids.push(t); }
        }
        wrap.appendChild(svg('svg', { viewBox: '0 0 ' + r2(W) + ' ' + r2(rh), width: r2(W) + 'mm', height: r2(rh) + 'mm' }, kids));
      }
    } else {
      var mult = s.helper === 'multgrid', N = mult ? (s.multMax === '12' ? 12 : 10) : 10, cellsAcross = mult ? N + 1 : 10;
      var cell = Math.floor(Math.min(W - 0.6, Hb - 0.6) / cellsAcross * 10) / 10;
      cell = Math.min(cell, mult ? 16 : 18);
      var g = el('div', 'ws-sq');
      g.style.gridTemplateColumns = 'repeat(' + cellsAcross + ', ' + cell + 'mm)';
      g.style.gridAutoRows = cell + 'mm';
      g.style.fontSize = r2(cell * (mult && N === 12 ? 0.36 : 0.4) / PT) + 'pt';
      for (j = 0; j < cellsAcross; j++) for (i = 0; i < cellsAcross; i++) {
        var head = mult && (i === 0 || j === 0), val = mult ? (head ? (i === 0 && j === 0 ? TIMES : i || j) : i * j) : j * 10 + i + 1;
        var show = head || s.gridFill === 'full' || (s.gridFill === 'some' && rnd() >= 0.42);
        var c = el('div', head ? 'ws-sq-h' : '', show ? val : '');
        if (head) c.style.background = R.soft;
        g.appendChild(c);
      }
      wrap.appendChild(g);
    }
    body.appendChild(wrap);
    footers(R, [made.page]);
    return [made.page];
  }

  /* ---------- which settings apply ---------- */
  function seeded(x) {
    return x.kind === 'maths' || x.kind === 'tables' || x.kind === 'number' || x.kind === 'time' || (x.kind === 'words' && x.wordTask !== 'spell') ||
      (x.kind === 'blank' && (x.helper === 'hundred' || x.helper === 'multgrid') && x.gridFill === 'some');
  }
  function paged(x) { return seeded(x) && x.kind !== 'blank'; }
  function hasOp(x, ch) { return (OPS[x.op] || []).indexOf(ch) >= 0; }
  function K() { var a = arguments; return function (x) { for (var i = 0; i < a.length; i++) if (x.kind === a[i]) return true; return false; }; }
  function T() { var a = arguments; return function (x) { if (x.kind !== 'number') return false; for (var i = 0; i < a.length; i++) if (x.topic === a[i]) return true; return false; }; }
  function WT() { var a = arguments; return function (x) { if (x.kind !== 'words') return false; for (var i = 0; i < a.length; i++) if (x.wordTask === a[i]) return true; return false; }; }
  function HP() { var a = arguments; return function (x) { if (x.kind !== 'blank') return false; for (var i = 0; i < a.length; i++) if (x.helper === a[i]) return true; return false; }; }

  var ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var GEN = { maths: genMaths, tables: genTables, number: genNumber, time: genTime, writing: genWriting, words: genWords };

  M.define({
    id: 'worksheet',
    css: 'assets/css/mini/worksheet.css',
    maxPages: 60,
    defaults: {
      paper: 'a4', accent: '#2F4BB2', font: 'Lexend', look: 'plain', seed: 12, kind: 'maths',
      title: 'Addition practice', instruction: 'Add the two numbers and write the answer on the line.',
      showName: true, showClass: false, showDate: true, showScore: true,
      count: 20, pages: 1, answers: true, cols: 2, numbered: true, size: 17, spacing: 1,
      op: 'add', aMin: 1, aMax: 9, bMin: 1, bMax: 9, regroup: 'any', negatives: false, remainders: false, layout: 'across', missing: 'answer',
      tables: '2, 5, 10', tableUpTo: '10', tableOrder: 'order', tableMode: 'mul',
      topic: 'fracCompare', numMax: 100, maxDen: 10, sameDen: false, decPlaces: '1', skipBy: '2, 5, 10', skipBack: false, bondTotal: 10, bondStyle: 'diagram',
      timeStep: 'half', timeTask: 'read', timeLabel: 'digits',
      hwText: ['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff', 'Gg', 'Hh'], hwRule: 'three', hwTrace: 'pale', hwRepeat: 'fill', hwModel: true, hwBlank: 0, hwHeight: 12,
      wordTask: 'spell', words: ['because', 'friend', 'people', 'school', 'answer', 'enough', 'thought', 'different', 'important', 'question'], hideLetters: 'some',
      pairs: ['dog | puppy', 'cat | kitten', 'cow | calf', 'hen | chick', 'sheep | lamb', 'horse | foal', 'duck | duckling', 'frog | tadpole'],
      sentences: ['There are _seven_ days in a week.', 'Bees make _honey_.', 'The sun rises in the _east_.', 'A triangle has _three_ sides.', 'Ice is frozen _water_.', 'Plants need water and _sunlight_ to grow.'],
      wordBank: true,
      helper: 'hundred', gridSize: '5', gridFill: 'full', multMax: '10', nlFrom: 0, nlTo: 20, nlStep: 1, nlRows: 6, nlNumbers: true
    },
    shapes: { hwText: '', words: '', pairs: '', sentences: '' },
    fonts: function (s) { return [[s.font, 400], [s.font, 700]]; },

    templates: [
      { id: 'add-single', name: 'Single-digit addition', group: 'Maths drills', note: 'Twenty sums with numbers 1 to 9', spec: {} },
      { id: 'sub-borrow', name: 'Subtraction with borrowing', group: 'Maths drills', note: 'Two-digit sums set out in columns',
        spec: { title: 'Two-digit subtraction', instruction: 'Subtract. You will need to borrow from the tens.', op: 'sub', aMin: 20, aMax: 99, bMin: 11, bMax: 89, regroup: 'always', layout: 'stacked', count: 20, cols: 5, size: 18, seed: 31, accent: '#0F766E' } },
      { id: 'add-carry', name: 'Column addition', group: 'Maths drills', note: 'Three-digit numbers with carrying',
        spec: { title: 'Three-digit addition', instruction: 'Add the numbers. Remember to carry.', op: 'add', aMin: 100, aMax: 899, bMin: 100, bMax: 899, regroup: 'always', layout: 'stacked', count: 16, cols: 4, size: 18, seed: 8 } },
      { id: 'mul-column', name: 'Column multiplication', group: 'Maths drills', note: 'Two digits times one digit',
        spec: { title: 'Multiplying by one digit', instruction: 'Multiply. Show your working under the line.', op: 'mul', aMin: 12, aMax: 99, bMin: 2, bMax: 9, layout: 'stacked', count: 16, cols: 4, size: 18, seed: 44, accent: '#9A3412' } },
      { id: 'long-division', name: 'Long division', group: 'Maths drills', note: 'Three digits divided by one digit',
        spec: { title: 'Long division', instruction: 'Divide. Write the answer above the line and show your working.', op: 'div', aMin: 100, aMax: 999, bMin: 2, bMax: 9, layout: 'stacked', count: 9, cols: 3, size: 18, seed: 5, spacing: 1.4 } },
      { id: 'division-facts', name: 'Division facts', group: 'Maths drills', note: 'Dividing by 2, 3, 4 and 5',
        spec: { kind: 'tables', title: 'Division facts', instruction: 'Divide and write the answer.', tables: '2, 3, 4, 5', tableUpTo: '12', tableOrder: 'shuffled', tableMode: 'div', cols: 3, size: 15, seed: 77, accent: '#6D28D9' } },
      { id: 'speed-50', name: 'Speed test of 50', group: 'Maths drills', note: 'All four operations against the clock',
        spec: { title: 'Five-minute challenge', instruction: 'Answer as many as you can in five minutes. Ready, steady, go!', op: 'all', aMin: 2, aMax: 12, bMin: 2, bMax: 10, count: 50, cols: 5, size: 11, look: 'band', accent: '#BE123C', seed: 501 } },
      { id: 'missing-number', name: 'Missing numbers', group: 'Maths drills', note: 'Find the number that makes it true',
        spec: { title: 'Find the missing number', instruction: 'Write the number that makes each sum correct.', op: 'addsub', aMin: 2, aMax: 20, bMin: 1, bMax: 12, missing: 'number', count: 20, cols: 2, seed: 19, accent: '#0E7490' } },
      { id: 'tables-2-5-10', name: 'Times tables 2, 5, 10', group: 'Times tables', note: 'In order, up to twelve times',
        spec: { kind: 'tables', title: '2, 5 and 10 times tables', instruction: 'Fill in the answers. Say each one out loud as you write it.', tables: '2, 5, 10', tableUpTo: '12', tableOrder: 'order', tableMode: 'mul', cols: 3, size: 16, numbered: false, accent: '#B45309' } },
      { id: 'tables-mixed', name: 'Mixed tables test', group: 'Times tables', note: 'The 6, 7, 8 and 9 times tables, shuffled',
        spec: { kind: 'tables', title: 'Tables test: 6, 7, 8 and 9', instruction: 'Write the answers as quickly as you can.', tables: '6, 7, 8, 9', tableUpTo: '12', tableOrder: 'shuffled', tableMode: 'mul', cols: 3, size: 15, seed: 96 } },
      { id: 'frac-compare', name: 'Comparing fractions', group: 'Number skills', note: 'Write <, > or = in each circle',
        spec: { kind: 'number', topic: 'fracCompare', title: 'Comparing fractions', instruction: 'Write <, > or = in each circle.', maxDen: 8, count: 16, cols: 2, size: 17, seed: 23, accent: '#0F766E' } },
      { id: 'frac-add', name: 'Adding fractions', group: 'Number skills', note: 'Add and subtract with the same bottom number',
        spec: { kind: 'number', topic: 'fracAdd', title: 'Adding and subtracting fractions', instruction: 'Work out each answer. The bottom number stays the same.', maxDen: 10, count: 14, cols: 2, size: 17, seed: 61 } },
      { id: 'compare-numbers', name: 'Comparing numbers', group: 'Number skills', note: 'Greater than, less than or equal',
        spec: { kind: 'number', topic: 'compare', title: 'Greater than or less than?', instruction: 'Write <, > or = in each circle.', numMax: 999, count: 24, cols: 3, size: 17, seed: 14, accent: '#6D28D9' } },
      { id: 'place-value', name: 'Place value', group: 'Number skills', note: 'Hundreds, tens and ones',
        spec: { kind: 'number', topic: 'placeValue', title: 'Place value', instruction: 'Fill in the missing numbers. Where a digit is underlined, write its value.', numMax: 999, count: 16, cols: 2, size: 15, seed: 3 } },
      { id: 'skip-counting', name: 'Skip counting', group: 'Number skills', note: 'Number patterns in 2s, 5s and 10s',
        spec: { kind: 'number', topic: 'skip', title: 'Skip counting', instruction: 'Find the pattern and fill in the empty boxes.', skipBy: '2, 5, 10', numMax: 100, count: 12, cols: 1, size: 16, seed: 40, accent: '#B45309' } },
      { id: 'number-bonds', name: 'Number bonds to 10', group: 'Number skills', note: 'Two parts that make ten',
        spec: { kind: 'number', topic: 'bonds', title: 'Number bonds to 10', instruction: 'The two bottom numbers add up to the top number. Fill in the empty circle.', bondTotal: 10, bondStyle: 'diagram', count: 12, cols: 3, size: 17, seed: 9, numbered: false, accent: '#BE123C' } },
      { id: 'decimals', name: 'Decimal sums', group: 'Number skills', note: 'Add and subtract tenths',
        spec: { kind: 'number', topic: 'decimals', title: 'Adding and subtracting decimals', instruction: 'Work out each answer. Keep the decimal points in line.', numMax: 10, decPlaces: '1', count: 20, cols: 2, size: 16, seed: 27, accent: '#0E7490' } },
      { id: 'telling-time', name: 'Telling the time', group: 'Time', note: 'Nine clocks to read, to the quarter hour',
        spec: { kind: 'time', title: 'What time is it?', instruction: 'Look at each clock and write the time underneath.', timeStep: 'quarter', timeTask: 'read', count: 9, cols: 3, seed: 15, accent: '#BE123C' } },
      { id: 'draw-hands', name: 'Draw the hands', group: 'Time', note: 'Times in words, to five minutes',
        spec: { kind: 'time', title: 'Draw the hands', instruction: 'Draw the hour hand and the minute hand to show each time.', timeStep: 'five', timeTask: 'draw', timeLabel: 'words', count: 9, cols: 3, size: 13, seed: 52 } },
      { id: 'handwriting-letters', name: 'Handwriting letters', group: 'Handwriting', note: 'Trace every letter from Aa to Zz',
        spec: { kind: 'writing', title: 'My letters', instruction: 'Trace the pale letters, then write your own.', font: 'Quicksand', hwText: ALPHA.map(function (c) { return c + c.toLowerCase(); }), hwRule: 'three', hwTrace: 'pale', hwRepeat: 'fill', hwModel: true, hwBlank: 0, hwHeight: 12, showScore: false, accent: '#2563EB' } },
      { id: 'handwriting-words', name: 'Words on four lines', group: 'Handwriting', note: 'Trace a word, then write it yourself',
        spec: { kind: 'writing', title: 'Handwriting practice', instruction: 'Trace each line, then copy it neatly on the lines below.', font: 'Quicksand', hwText: ['The quick brown fox', 'jumps over the lazy dog.', 'My name is', 'Today is a sunny day.'], hwRule: 'four', hwTrace: 'dotted', hwRepeat: 'one', hwModel: false, hwBlank: 2, hwHeight: 11, showScore: false, accent: '#DC2626' } },
      { id: 'number-tracing', name: 'Number tracing', group: 'Handwriting', note: 'Trace the numbers 0 to 9',
        spec: { kind: 'writing', title: 'Writing numbers', instruction: 'Trace each number, then keep going to the end of the line.', font: 'Quicksand', hwText: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], hwRule: 'three', hwTrace: 'dotted', hwRepeat: 'fill', hwModel: true, hwBlank: 0, hwHeight: 14, showScore: false, accent: '#0F766E' } },
      { id: 'spelling-list', name: 'Spelling list', group: 'Words', note: 'Look, cover, write and check',
        spec: { kind: 'words', wordTask: 'spell', title: 'Spellings for this week', instruction: 'Look at the word and say it. Write it. Cover it and write it again. Then check.', size: 15, showScore: false } },
      { id: 'unscramble', name: 'Unscramble the words', group: 'Words', note: 'Mixed-up letters to put right',
        spec: { kind: 'words', wordTask: 'unscramble', title: 'Unscramble the words', instruction: 'The letters are mixed up. Write each word correctly on the line.', words: ['apple', 'banana', 'orange', 'mango', 'grapes', 'cherry', 'lemon', 'peach', 'melon', 'papaya', 'guava', 'plum'], cols: 2, size: 16, seed: 34, accent: '#B45309' } },
      { id: 'missing-letters', name: 'Missing letters', group: 'Words', note: 'Fill the gaps to finish each word',
        spec: { kind: 'words', wordTask: 'missing', title: 'Missing letters', instruction: 'Some letters have gone missing. Write them in to finish each animal name.', words: ['elephant', 'giraffe', 'monkey', 'tiger', 'rabbit', 'parrot', 'dolphin', 'camel', 'peacock', 'squirrel', 'tortoise', 'kangaroo'], cols: 2, size: 18, seed: 71, accent: '#0F766E' } },
      { id: 'match-columns', name: 'Match the columns', group: 'Words', note: 'Draw a line between each pair',
        spec: { kind: 'words', wordTask: 'match', title: 'Animals and their young', instruction: 'Draw a line from each animal to its baby.', size: 16, seed: 6, accent: '#6D28D9' } },
      { id: 'fill-blanks', name: 'Fill in the blanks', group: 'Words', note: 'Sentences with a word bank',
        spec: { kind: 'words', wordTask: 'blanks', title: 'Fill in the blanks', instruction: 'Choose a word from the word bank to finish each sentence.', sentences: ['There are _seven_ days in a week.', 'Bees make _honey_.', 'The sun rises in the _east_.', 'A triangle has _three_ sides.', 'Ice is frozen _water_.', 'Plants need water and _sunlight_ to grow.', 'A baby cat is called a _kitten_.', 'We use our _ears_ to hear.', 'The opposite of hot is _cold_.', 'A year has _twelve_ months.'], size: 15, seed: 88, accent: '#0E7490' } },
      { id: 'hundred-square', name: 'Hundred square', group: 'Blank helpers', note: 'The numbers 1 to 100 in a grid',
        spec: { kind: 'blank', helper: 'hundred', gridFill: 'full', title: 'Hundred square', instruction: '', showScore: false, showDate: false } },
      { id: 'hundred-gaps', name: 'Hundred square with gaps', group: 'Blank helpers', note: 'Fill in the missing numbers',
        spec: { kind: 'blank', helper: 'hundred', gridFill: 'some', title: 'Fill in the hundred square', instruction: 'Some numbers are missing. Write them in.', showScore: false, seed: 21, accent: '#0F766E' } },
      { id: 'times-grid', name: 'Multiplication grid', group: 'Blank helpers', note: 'An empty grid up to 12 times 12',
        spec: { kind: 'blank', helper: 'multgrid', gridFill: 'empty', multMax: '12', title: 'Multiplication grid', instruction: 'Multiply the number at the side by the number at the top and fill in every box.', showScore: false, accent: '#B45309' } },
      { id: 'graph-paper', name: 'Graph paper', group: 'Blank helpers', note: 'Five millimetre squares',
        spec: { kind: 'blank', helper: 'graph', gridSize: '5', title: '', instruction: '', showName: false, showDate: false, showScore: false, accent: '#0E7490' } },
      { id: 'number-lines', name: 'Number lines', group: 'Blank helpers', note: 'Six lines from 0 to 20',
        spec: { kind: 'blank', helper: 'numberline', nlFrom: 0, nlTo: 20, nlStep: 1, nlRows: 6, title: 'Number lines', instruction: 'Use the number lines to help you add and subtract.', showScore: false } }
    ],

    controls: function (s) {
      var words = s.kind === 'words';
      return [
        { id: 'kind', type: 'select', label: 'Worksheet type', group: 'Content', options: [['maths', 'Maths drill'], ['tables', 'Times tables'], ['number', 'Number skills'], ['time', 'Telling the time'], ['writing', 'Handwriting'], ['words', 'Word practice'], ['blank', 'Blank helper']] },
        { id: 'title', type: 'text', label: 'Title', group: 'Content', max: 200, placeholder: 'Addition practice' },
        { id: 'instruction', type: 'text', label: 'Instruction line', group: 'Content', rows: 2, max: 400, placeholder: 'Tell the child what to do' },

        { id: 'op', type: 'select', label: 'Sums', group: 'Content', when: K('maths'), options: [['add', 'Addition'], ['sub', 'Subtraction'], ['mul', 'Multiplication'], ['div', 'Division'], ['addsub', 'Addition and subtraction'], ['muldiv', 'Multiplication and division'], ['all', 'All four mixed']] },
        { id: 'aMin', type: 'number', label: 'First number from', group: 'Content', min: 0, max: 9999, step: 1, when: K('maths') },
        { id: 'aMax', type: 'number', label: 'First number up to', group: 'Content', min: 0, max: 9999, step: 1, when: K('maths'), help: 'For division this is the number being divided.' },
        { id: 'bMin', type: 'number', label: 'Second number from', group: 'Content', min: 0, max: 9999, step: 1, when: K('maths') },
        { id: 'bMax', type: 'number', label: 'Second number up to', group: 'Content', min: 0, max: 9999, step: 1, when: K('maths') },
        { id: 'regroup', type: 'select', label: 'Carrying and borrowing', group: 'Content', options: [['any', 'Some'], ['none', 'None'], ['always', 'Always']], when: function (x) { return x.kind === 'maths' && (hasOp(x, '+') || hasOp(x, '-')); } },
        { id: 'negatives', type: 'toggle', label: 'Allow answers below zero', group: 'Content', when: function (x) { return x.kind === 'maths' && hasOp(x, '-'); } },
        { id: 'remainders', type: 'toggle', label: 'Allow remainders', group: 'Content', when: function (x) { return x.kind === 'maths' && hasOp(x, '/'); } },
        { id: 'layout', type: 'select', label: 'Set out', group: 'Content', options: [['across', 'Across'], ['stacked', 'In columns']], when: K('maths') },

        { id: 'tables', type: 'text', label: 'Which tables', group: 'Content', max: 80, placeholder: '2, 5, 10', help: 'Numbers with commas between them, for example 2, 5, 10.', when: K('tables') },
        { id: 'tableUpTo', type: 'select', label: 'Up to', group: 'Content', options: [['10', 'Ten times'], ['12', 'Twelve times']], when: K('tables') },
        { id: 'tableOrder', type: 'select', label: 'Order', group: 'Content', options: [['order', 'In order'], ['shuffled', 'Shuffled']], when: K('tables') },
        { id: 'tableMode', type: 'select', label: 'Facts', group: 'Content', options: [['mul', 'Multiply'], ['div', 'Divide'], ['both', 'Both']], when: K('tables') },
        { id: 'missing', type: 'select', label: 'What is left blank', group: 'Content', options: [['answer', 'The answer'], ['number', 'A number in the sum'], ['mix', 'A mix']], when: function (x) { return x.kind === 'tables' || (x.kind === 'maths' && x.layout === 'across'); } },

        { id: 'topic', type: 'select', label: 'Topic', group: 'Content', when: K('number'), options: [['fracCompare', 'Compare fractions'], ['fracAdd', 'Add and subtract fractions'], ['fracSimplify', 'Fractions in simplest form'], ['decimals', 'Decimals'], ['compare', 'Compare numbers'], ['placeValue', 'Place value'], ['skip', 'Skip counting and patterns'], ['bonds', 'Number bonds']] },
        { id: 'maxDen', type: 'number', label: 'Biggest bottom number', group: 'Content', min: 2, max: 20, step: 1, when: T('fracCompare', 'fracAdd', 'fracSimplify') },
        { id: 'sameDen', type: 'toggle', label: 'Same bottom number in each pair', group: 'Content', when: T('fracCompare') },
        { id: 'numMax', type: 'number', label: 'Biggest number', group: 'Content', min: 5, max: 9999, step: 1, when: T('decimals', 'compare', 'placeValue', 'skip') },
        { id: 'decPlaces', type: 'select', label: 'Decimal places', group: 'Content', options: [['1', 'One'], ['2', 'Two']], when: T('decimals') },
        { id: 'skipBy', type: 'text', label: 'Count in steps of', group: 'Content', max: 80, placeholder: '2, 5, 10', help: 'Numbers with commas between them.', when: T('skip') },
        { id: 'skipBack', type: 'toggle', label: 'Count backwards too', group: 'Content', when: T('skip') },
        { id: 'bondTotal', type: 'number', label: 'Bonds that make', group: 'Content', min: 2, max: 1000, step: 1, when: T('bonds') },
        { id: 'bondStyle', type: 'select', label: 'Show as', group: 'Content', options: [['diagram', 'Circles'], ['sums', 'Sums']], when: T('bonds') },

        { id: 'timeStep', type: 'select', label: 'Times to the nearest', group: 'Content', when: K('time'), options: [['hour', 'Hour'], ['half', 'Half hour'], ['quarter', 'Quarter hour'], ['five', 'Five minutes'], ['one', 'Minute']] },
        { id: 'timeTask', type: 'select', label: 'Task', group: 'Content', options: [['read', 'Write the time'], ['draw', 'Draw the hands']], when: K('time') },
        { id: 'timeLabel', type: 'select', label: 'Show times as', group: 'Content', options: [['digits', 'Numbers'], ['words', 'Words']], when: function (x) { return x.kind === 'time' && x.timeTask === 'draw'; } },

        { id: 'hwText', type: 'lines', label: 'Letters or words to practise', group: 'Content', max: 60, rows: 6, placeholder: 'Aa', help: 'Each line here makes one line of writing.', when: K('writing') },
        { id: 'fillCaps', type: 'action', label: 'Fill with the alphabet', group: 'Content', when: K('writing'), run: function () { return { hwText: ALPHA.map(function (c) { return c + c.toLowerCase(); }) }; } },
        { id: 'fillNums', type: 'action', label: 'Fill with numbers 0 to 9', group: 'Content', when: K('writing'), run: function () { return { hwText: '0123456789'.split('') }; } },
        { id: 'hwRule', type: 'select', label: 'Writing lines', group: 'Content', options: [['two', 'Two lines'], ['three', 'Three lines'], ['four', 'Four lines']], when: K('writing') },
        { id: 'hwTrace', type: 'select', label: 'Letters to trace', group: 'Content', options: [['pale', 'Pale'], ['dotted', 'Dotted'], ['outline', 'Outline'], ['none', 'None']], when: K('writing') },
        { id: 'hwRepeat', type: 'select', label: 'Copies to trace', group: 'Content', options: [['fill', 'Fill the line'], ['one', 'Just one']], when: function (x) { return x.kind === 'writing' && x.hwTrace !== 'none'; } },
        { id: 'hwModel', type: 'toggle', label: 'Start each line with a dark example', group: 'Content', when: function (x) { return x.kind === 'writing' && x.hwTrace !== 'none'; } },
        { id: 'hwBlank', type: 'number', label: 'Empty lines after each', group: 'Content', min: 0, max: 6, step: 1, when: K('writing') },
        { id: 'hwHeight', type: 'range', label: 'Letter height', group: 'Content', min: 7, max: 28, step: 1, unit: 'mm', when: K('writing') },

        { id: 'wordTask', type: 'select', label: 'Task', group: 'Content', when: K('words'), options: [['spell', 'Look, cover, write'], ['unscramble', 'Unscramble the word'], ['missing', 'Missing letters'], ['match', 'Match the columns'], ['blanks', 'Fill in the blanks']] },
        { id: 'words', type: 'lines', label: 'Words', group: 'Content', max: 80, rows: 8, placeholder: 'One word on each line', when: WT('spell', 'unscramble', 'missing') },
        { id: 'hideLetters', type: 'select', label: 'Letters to hide', group: 'Content', options: [['some', 'Some letters'], ['vowels', 'The vowels']], when: WT('missing') },
        { id: 'pairs', type: 'lines', label: 'Pairs to match', group: 'Content', max: 40, rows: 8, placeholder: 'dog | puppy', help: 'One pair on each line, with a | between the two sides.', when: WT('match') },
        { id: 'sentences', type: 'lines', label: 'Sentences', group: 'Content', max: 60, rows: 8, placeholder: 'Bees make _honey_.', help: 'Put underscores around the word to hide, like _this_.', when: WT('blanks') },
        { id: 'wordBank', type: 'toggle', label: 'Show a word bank', group: 'Content', when: WT('blanks') },

        { id: 'helper', type: 'select', label: 'Helper', group: 'Content', options: [['hundred', 'Hundred square'], ['multgrid', 'Multiplication grid'], ['numberline', 'Number lines'], ['graph', 'Graph paper']], when: K('blank') },
        { id: 'gridFill', type: 'select', label: 'Numbers', group: 'Content', options: [['full', 'All filled in'], ['some', 'Some missing'], ['empty', 'Empty']], when: HP('hundred', 'multgrid') },
        { id: 'multMax', type: 'select', label: 'Up to', group: 'Content', options: [['10', '10 times 10'], ['12', '12 times 12']], when: HP('multgrid') },
        { id: 'gridSize', type: 'select', label: 'Square size', group: 'Content', options: [['5', '5 mm'], ['7', '7 mm'], ['10', '1 cm'], ['20', '2 cm']], when: HP('graph') },
        { id: 'nlFrom', type: 'number', label: 'Starts at', group: 'Content', min: 0, max: 9990, step: 1, when: HP('numberline') },
        { id: 'nlTo', type: 'number', label: 'Ends at', group: 'Content', min: 1, max: 10000, step: 1, when: HP('numberline') },
        { id: 'nlStep', type: 'number', label: 'Write a number every', group: 'Content', min: 1, max: 1000, step: 1, when: HP('numberline') },
        { id: 'nlRows', type: 'number', label: 'Lines on the page', group: 'Content', min: 1, max: 12, step: 1, when: HP('numberline') },
        { id: 'nlNumbers', type: 'toggle', label: 'Write the numbers', group: 'Content', when: HP('numberline') },

        { id: 'count', type: 'number', label: 'How many on a page', group: 'Content', min: 1, max: 100, step: 1, when: K('maths', 'number', 'time') },
        { id: 'seed', type: 'seed', label: words ? 'Shuffle again' : 'New numbers', group: 'Content', when: seeded },
        { id: 'pages', type: 'number', label: 'Pages of fresh questions', group: 'Content', min: 1, max: 20, step: 1, when: paged },
        { id: 'answers', type: 'toggle', label: 'Add an answer key', group: 'Content', help: 'The answers print on their own page at the end.', when: paged },

        { id: 'showName', type: 'toggle', label: 'Name line', group: 'Layout' },
        { id: 'showClass', type: 'toggle', label: 'Class line', group: 'Layout' },
        { id: 'showDate', type: 'toggle', label: 'Date line', group: 'Layout' },
        { id: 'showScore', type: 'toggle', label: 'Score line', group: 'Layout' },
        { id: 'cols', type: 'number', label: 'Columns', group: 'Layout', min: 1, max: 6, step: 1, when: function (x) { return x.kind === 'maths' || x.kind === 'tables' || x.kind === 'number' || x.kind === 'time' || (x.kind === 'words' && (x.wordTask === 'unscramble' || x.wordTask === 'missing')); } },
        { id: 'spacing', type: 'range', label: 'Room to write', group: 'Layout', min: 0.7, max: 2, step: 0.1, when: function (x) { return x.kind !== 'blank'; } },
        { id: 'numbered', type: 'toggle', label: 'Number the questions', group: 'Layout', when: function (x) { return x.kind === 'maths' || x.kind === 'tables' || x.kind === 'number' || x.kind === 'time' || (x.kind === 'words' && (x.wordTask === 'unscramble' || x.wordTask === 'missing')); } },

        { id: 'size', type: 'range', label: 'Text size', group: 'Look', min: 10, max: 28, step: 1, unit: 'pt', when: function (x) { return x.kind !== 'writing' && x.kind !== 'blank'; } },
        { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },
        { id: 'look', type: 'select', label: 'Style', group: 'Look', options: [['plain', 'Plain'], ['band', 'Colour band'], ['frame', 'Border']], help: 'Plain uses the least ink.' },
        { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: ['#2F4BB2', '#0F766E', '#B45309', '#BE123C', '#6D28D9', '#0E7490', '#16131C'] },
        { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5']] }
      ];
    },

    clean: function (s) {
      ['aMin', 'aMax', 'bMin', 'bMax', 'count', 'pages', 'cols', 'numMax', 'maxDen', 'bondTotal', 'hwBlank', 'nlFrom', 'nlTo', 'nlStep', 'nlRows'].forEach(function (k) { s[k] = Math.round(s[k]); });
      s.seed = clamp(Math.round(s.seed) || 1, 1, 999999);
      var t;
      if (s.aMin > s.aMax) { t = s.aMin; s.aMin = s.aMax; s.aMax = t; }
      if (s.bMin > s.bMax) { t = s.bMin; s.bMin = s.bMax; s.bMax = t; }
      if (s.nlTo <= s.nlFrom) s.nlTo = s.nlFrom + 10;
      return s;
    },

    title: function (s) { return (s.title || '').trim() || KIND_NAMES[s.kind] || 'Worksheet'; },

    render: function (s, env) {
      var R = context(s, env);
      if (s.kind === 'blank') return blankPages(R);
      var gen = GEN[s.kind] || genMaths, sets = env.thumb || !paged(s) ? 1 : s.pages, pages = [], keys = [], starts = [];
      function head(total) { return function (n) { return makePage(R, { head: n === 0, total: total }); }; }
      for (var p = 0; p < sets; p++) {
        var out = gen(R, p);
        if (!out.blocks.length) out.blocks.push(note('There is nothing to show yet. Change the settings to fill this sheet.'));
        starts.push(pages.length);
        var made = env.flow({ blocks: env.thumb ? out.blocks.slice(0, 40) : out.blocks, make: head(out.total) });
        stretch(made);
        pages = pages.concat(made);
        keys.push(out.answers || []);
      }
      if (!env.thumb && s.answers && paged(s) && keys.some(function (k) { return k.length; })) {
        pages = pages.concat(env.flow({ blocks: keyBlocks(R, keys, starts), make: function (n) { return makePage(R, { head: n === 0, key: true }); } }));
      }
      footers(R, pages);
      return env.thumb ? pages.slice(0, 1) : pages;
    }
  });
})();

/* JustEdit mini app: word search and puzzle maker (docs/MINIAPPS.md).
   One spec makes one kind of puzzle: a word search, a crossword, a word scramble, missing vowels, a cryptogram, sudoku or
   a maze. Every puzzle is made here, from the spec's seed, so the same settings always give the same pages:
     word search  every word is tried in every place and direction; filler letters come from the words' own letters, so
                  other alphabets work; words that do not fit are named in small print, never dropped silently.
     crossword    an arranger that interlocks as many words as it can (the best of a fixed number of attempts).
     sudoku       a full grid from a seeded search, then cells are taken away only while a counting solver still finds
                  exactly one solution.
     maze         a seeded depth-first maze, solved breadth-first for the answer page.
   Nothing here can hang: every search has a hard cap. ES2018, no dependencies. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;

  var PX = 96 / 25.4, PT = 72 / 25.4;
  var DEV = 'Noto Sans Devanagari';
  var FONTS = ['Lexend', 'Atkinson Hyperlegible', 'Inter', 'Nunito', 'Fredoka', 'Comic Neue', 'Patrick Hand', 'Fraunces', 'Courier Prime', 'Baloo 2', DEV];
  var MID = { 'Lexend': 500, 'Inter': 500, 'Nunito': 600, 'Fredoka': 500, 'Fraunces': 500, 'Baloo 2': 500, 'Noto Sans Devanagari': 500 };
  var KINDS = [['wordsearch', 'Word search'], ['crossword', 'Crossword'], ['scramble', 'Word scramble'], ['vowels', 'Missing vowels'], ['cryptogram', 'Cryptogram'], ['sudoku', 'Sudoku'], ['maze', 'Maze']];
  var KIND = {};
  KINDS.forEach(function (k) { KIND[k[0]] = k[1]; });

  function mm(v) { return (Math.round(v * 1000) / 1000) + 'mm'; }
  function pt(v) { return (Math.round(v * 100) / 100) + 'pt'; }
  function unique(list) { var seen = {}, out = []; list.forEach(function (x) { if (!seen['$' + x]) { seen['$' + x] = 1; out.push(x); } }); return out; }

  /* ---------- letters ---------- */
  var SEG = null;
  try { if (typeof Intl !== 'undefined' && Intl.Segmenter) SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) { SEG = null; }
  var IS_MARK = /^[\p{M}‍]$/u;
  var JOINS = /[्্੍્୍్್]$/;      /* a virama: the next consonant joins this one */
  /* graphemes('बिल्ली') → ['बि', 'ल्ली']: what a reader sees as one letter goes into one square. */
  function graphemes(s) {
    var raw = [], out = [], i;
    s = String(s == null ? '' : s);
    if (SEG) { for (var part of SEG.segment(s)) raw.push(part.segment); }
    else Array.from(s).forEach(function (ch) { if (raw.length && IS_MARK.test(ch)) raw[raw.length - 1] += ch; else raw.push(ch); });
    for (i = 0; i < raw.length; i++) { if (out.length && JOINS.test(out[out.length - 1]) && !/^\s/.test(raw[i])) out[out.length - 1] += raw[i]; else out.push(raw[i]); }
    return out;
  }
  /* letters('Polar bear!') → ['P','o','l','a','r','b','e','a','r']: only what can go in a grid. */
  function letters(s) { return graphemes(String(s == null ? '' : s).normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, '')); }
  function tidy(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function wide(g) { return g.length > 1 || g.charCodeAt(0) > 0x24F; }
  function isVowel(g) { return 'AEIOU'.indexOf(g.normalize('NFD').charAt(0).toUpperCase()) >= 0; }
  function byText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  /* Capital letters on: everything in capitals. Off: everything in small letters, so a capital never gives a word away. */
  function cased(spec, s) { s = String(s == null ? '' : s); return spec.upper ? s.toUpperCase() : s.toLowerCase(); }

  /* The words a person typed, once each: { show: 'POLAR BEAR', g: ['P','O',...] }. */
  function wordList(spec, max) {
    var seen = {}, out = [];
    spec.words.forEach(function (w) {
      var show = tidy(w), g;
      if (!show || out.length >= (max || 60)) return;
      show = cased(spec, show);
      g = letters(show);
      if (!g.length || seen['$' + g.join('')]) return;
      seen['$' + g.join('')] = 1;
      out.push({ show: show.slice(0, 80), g: g });
    });
    return out;
  }

  /* ---------- word search ---------- */
  var DIRS = {
    easy: [[0, 1], [1, 0]],
    diagonal: [[0, 1], [1, 0], [1, 1], [-1, 1]],
    backwards: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]]
  };
  var ALL_DIRS = DIRS.backwards;
  /* Short words nobody wants to find by accident in a children's puzzle. Filler letters that spell one are drawn again. */
  var AVOID = ['ARSE', 'BUM', 'CRAP', 'DAMN', 'FART', 'HELL', 'PISS', 'POO', 'SEX', 'SHIT', 'FUCK', 'DICK', 'COCK', 'TIT', 'ASS', 'SLUT', 'WANK', 'TWAT', 'PORN', 'KILL', 'DIE', 'NAZI'];

  function placeWords(n, ws, dirs, rnd) {
    var grid = [], uses = [], placed = [], missed = [], i;
    for (i = 0; i < n * n; i++) { grid.push(''); uses.push(0); }
    var order = M.shuffle(ws, rnd).sort(function (a, b) { return b.g.length - a.g.length; });
    order.forEach(function (w) {
      var L = w.g.length, all = [], best = [], bestOv = 0, d, r, c, k, ov, ok, e, ch, code, cells = [];
      if (L < 2 || L > n) { missed.push(w); return; }
      for (d = 0; d < dirs.length; d++) {
        for (r = 0; r < n; r++) {
          e = r + dirs[d][0] * (L - 1);
          if (e < 0 || e >= n) continue;
          for (c = 0; c < n; c++) {
            e = c + dirs[d][1] * (L - 1);
            if (e < 0 || e >= n) continue;
            ov = 0; ok = true;
            for (k = 0; k < L; k++) {
              ch = grid[(r + dirs[d][0] * k) * n + c + dirs[d][1] * k];
              if (ch) { if (ch !== w.g[k]) { ok = false; break; } ov++; }
            }
            if (!ok || ov === L) continue;
            code = (d * n + r) * n + c;
            all.push(code);
            if (ov > bestOv) { bestOv = ov; best = [code]; } else if (ov && ov === bestOv) best.push(code);
          }
        }
      }
      if (!all.length) { missed.push(w); return; }
      /* half the time cross another word where one can, so the grid knits together */
      var from = best.length && rnd() < 0.5 ? best : all;
      code = from[Math.floor(rnd() * from.length) % from.length];
      c = code % n; r = Math.floor(code / n) % n; d = Math.floor(code / (n * n));
      for (k = 0; k < L; k++) { i = (r + dirs[d][0] * k) * n + c + dirs[d][1] * k; grid[i] = w.g[k]; uses[i]++; cells.push(i); }
      placed.push({ w: w, cells: cells });
    });
    return { n: n, grid: grid, uses: uses, placed: placed, missed: missed };
  }
  /* Every place the letters g can be read in the grid, in any of the eight directions: lists of cell numbers. */
  function findAll(grid, n, g) {
    var out = [], L = g.length, i, d, r, c, k, er, ec, cells;
    for (i = 0; i < n * n; i++) {
      if (grid[i] !== g[0]) continue;
      r = Math.floor(i / n); c = i % n;
      for (d = 0; d < 8; d++) {
        er = r + ALL_DIRS[d][0] * (L - 1); ec = c + ALL_DIRS[d][1] * (L - 1);
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        for (k = 1; k < L; k++) if (grid[(r + ALL_DIRS[d][0] * k) * n + c + ALL_DIRS[d][1] * k] !== g[k]) break;
        if (k < L) continue;
        cells = [];
        for (k = 0; k < L; k++) cells.push((r + ALL_DIRS[d][0] * k) * n + c + ALL_DIRS[d][1] * k);
        out.push(cells);
      }
    }
    return out;
  }
  function autoSize(ws, difficulty, msgLen) {
    var longest = 0, total = 0;
    ws.forEach(function (w) { if (w.g.length >= 2 && w.g.length <= 24) { longest = Math.max(longest, w.g.length); total += w.g.length; } });
    var room = difficulty === 'easy' ? 2.5 : difficulty === 'diagonal' ? 2.05 : 1.8;
    return M.clamp(Math.max(longest + (ws.length > 5 ? 1 : 0), Math.ceil(Math.sqrt(total * room + msgLen))), 8, 24);
  }
  function buildSearch(spec, ws, rnd) {
    var dirs = DIRS[spec.difficulty] || DIRS.diagonal;
    var msg = letters(cased(spec, spec.message)).slice(0, 80);
    var auto = !!spec.autoSize, n = auto ? autoSize(ws, spec.difficulty, msg.length) : M.clamp(Math.round(spec.size), 8, 24);
    var best = null, tries = 0, P, i;
    /* a hard cap: at most 14 arrangements are ever tried */
    while (tries < 14) {
      P = placeWords(n, ws, dirs, rnd);
      tries++;
      P.free = n * n - P.uses.filter(function (u) { return u > 0; }).length;
      P.short = P.missed.filter(function (w) { return w.g.length >= 2 && w.g.length <= (auto ? 24 : n); }).length + (auto && msg.length > P.free ? 1 : 0);
      if (!best || P.short < best.short) best = P;
      if (!best.short) break;
      if (auto && tries % 2 === 0) { if (n >= 24) break; n++; best = null; }
      else if (!auto && tries >= 6) break;
    }
    P = best || P;
    /* the hidden message goes into the first unused squares; the rest get letters from the words themselves */
    var pool = [], free = [], lock = {};
    ws.forEach(function (w) { if (w.g.length <= 40) w.g.forEach(function (g) { pool.push(g); }); });
    if (!pool.length) pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    for (i = 0; i < P.grid.length; i++) if (!P.grid[i]) free.push(i);
    P.msg = [];
    for (i = 0; i < msg.length && i < free.length; i++) { P.grid[free[i]] = msg[i]; lock[free[i]] = 1; P.msg.push(free[i]); }
    P.msgCut = msg.length - P.msg.length;
    for (; i < free.length; i++) P.grid[free[i]] = pool[Math.floor(rnd() * pool.length) % pool.length];
    /* a word must be in the grid once only: filler letters that happen to spell one again are drawn again */
    if (unique(pool).length > 2) {
      var targets = P.placed.map(function (p) { var a = p.cells[0], b = p.cells[p.cells.length - 1]; return { g: p.w.g, a: Math.min(a, b), b: Math.max(a, b) }; });
      AVOID.forEach(function (s) { targets.push({ g: s.split(''), a: -1, b: -1 }); });
      for (var pass = 0; pass < 6; pass++) {
        var changed = false;
        targets.forEach(function (t) {
          findAll(P.grid, P.n, t.g).forEach(function (cells) {
            var a = cells[0], b = cells[cells.length - 1], open, at, old, turn = 0;
            if (Math.min(a, b) === t.a && Math.max(a, b) === t.b) return;
            open = cells.filter(function (x) { return !P.uses[x] && !lock[x]; });
            if (!open.length) return;
            at = open[Math.floor(rnd() * open.length) % open.length]; old = P.grid[at];
            do { P.grid[at] = pool[Math.floor(rnd() * pool.length) % pool.length]; } while (P.grid[at] === old && ++turn < 16);
            changed = true;
          });
        });
        if (!changed) break;
      }
    }
    P.wide = P.grid.some(wide);
    P.msgWords = [];
    if (P.msg.length) {
      var left = P.msg.length;
      tidy(cased(spec, spec.message)).split(' ').forEach(function (w) {
        var g = letters(w).slice(0, left);
        if (g.length) { P.msgWords.push(g); left -= g.length; }
      });
    }
    return P;
  }

  /* ---------- crossword ---------- */
  var CW = 64;
  function clueList(spec) {
    var seen = {}, out = [];
    spec.clues.forEach(function (line) {
      line = String(line == null ? '' : line);
      var cut = line.indexOf('|'), show = tidy(cut >= 0 ? line.slice(0, cut) : line), clue = cut >= 0 ? tidy(line.slice(cut + 1)) : '', g;
      if (!show || out.length >= 40) return;
      show = cased(spec, show);
      g = letters(show);
      if (!g.length || seen['$' + g.join('')]) return;
      seen['$' + g.join('')] = 1;
      out.push({ show: show.slice(0, 80), g: g, clue: clue.slice(0, 300) });
    });
    return out;
  }
  function crossAttempt(order, maxW, maxH, rnd) {
    var ch = [], fl = [], spots = {}, placed = [], box = null, i;
    for (i = 0; i < CW * CW; i++) { ch.push(''); fl.push(0); }
    function can(w, r, c, down) {
      var L = w.g.length, dr = down ? 1 : 0, dc = down ? 0 : 1, x = 0, k, at;
      if (r < 1 || c < 1 || r + dr * L > CW - 2 || c + dc * L > CW - 2) return -1;
      if (ch[(r - dr) * CW + c - dc] || ch[(r + dr * L) * CW + c + dc * L]) return -1;
      for (k = 0; k < L; k++) {
        at = (r + dr * k) * CW + c + dc * k;
        if (ch[at]) { if (ch[at] !== w.g[k] || (fl[at] & (down ? 2 : 1))) return -1; x++; }
        else if (down ? (ch[at - 1] || ch[at + 1]) : (ch[at - CW] || ch[at + CW])) return -1;
      }
      return x === L ? -1 : x;
    }
    function grown(w, r, c, down) {
      var L = w.g.length, r2 = r + (down ? L - 1 : 0), c2 = c + (down ? 0 : L - 1);
      return box ? [Math.min(box[0], r), Math.min(box[1], c), Math.max(box[2], r2), Math.max(box[3], c2)] : [r, c, r2, c2];
    }
    function put(w, r, c, down) {
      var L = w.g.length, k, at;
      for (k = 0; k < L; k++) {
        at = (r + (down ? k : 0)) * CW + c + (down ? 0 : k);
        if (!ch[at]) { ch[at] = w.g[k]; (spots['$' + w.g[k]] = spots['$' + w.g[k]] || []).push(at); }
        fl[at] |= down ? 2 : 1;
      }
      box = grown(w, r, c, down);
      placed.push({ w: w, r: r, c: c, down: down });
    }
    var pending = order.slice(), first = -1;
    for (i = 0; i < pending.length; i++) if (pending[i].g.length >= 2 && pending[i].g.length <= maxW) { first = i; break; }
    if (first < 0) return { placed: [], missed: order.slice(), box: null };
    put(pending[first], CW / 2, Math.floor(CW / 2 - pending[first].g.length / 2), false);
    pending.splice(first, 1);
    var moved = true;
    while (pending.length && moved) {
      moved = false;
      var next = [];
      pending.forEach(function (w) {
        var best = null, k, list, j, at, down, r, c, x, nb, bw, bh, ow, oh, score;
        if (w.g.length < 2) { next.push(w); return; }
        for (k = 0; k < w.g.length; k++) {
          list = spots['$' + w.g[k]];
          if (!list) continue;
          for (j = 0; j < list.length; j++) {
            at = list[j];
            if (fl[at] === 3) continue;
            down = fl[at] === 1;
            r = Math.floor(at / CW) - (down ? k : 0); c = at % CW - (down ? 0 : k);
            x = can(w, r, c, down);
            if (x < 1) continue;
            nb = grown(w, r, c, down); bh = nb[2] - nb[0] + 1; bw = nb[3] - nb[1] + 1;
            if (bw > maxW || bh > maxH) continue;
            oh = box[2] - box[0] + 1; ow = box[3] - box[1] + 1;
            score = x * 14 - (bw * bh - ow * oh) * 0.4 - Math.abs(bw / maxW - bh / maxH) * 6 + rnd() * 3;
            if (!best || score > best.score) best = { score: score, r: r, c: c, down: down };
          }
        }
        if (best) { put(w, best.r, best.c, best.down); moved = true; } else next.push(w);
      });
      pending = next;
    }
    return { placed: placed, missed: pending, box: box };
  }
  /* arrange(words) → { cols, rows, cells, across, down, missed }: the best of a fixed number of attempts. */
  function arrange(ws, rnd, maxW, maxH) {
    var best = null, a, order, res, score, keyed;
    for (a = 0; a < 28; a++) {
      keyed = ws.map(function (w) { return { w: w, k: w.g.length + (a ? rnd() * 5 : 0) }; });
      keyed.sort(function (x, y) { return y.k - x.k; });
      order = keyed.map(function (x) { return x.w; });
      res = crossAttempt(order, maxW, maxH, rnd);
      score = res.placed.length * 1000 - (res.box ? (res.box[2] - res.box[0] + 1) * (res.box[3] - res.box[1] + 1) : 0);
      if (!best || score > best.score) { best = res; best.score = score; }
      if (a >= 9 && !best.missed.length) break;
    }
    var out = { cols: 0, rows: 0, cells: [], across: [], down: [], missed: best ? best.missed : ws.slice() };
    if (!best || !best.box) return out;
    var r0 = best.box[0], c0 = best.box[1], map = {}, starts = {}, keys = [];
    out.rows = best.box[2] - r0 + 1; out.cols = best.box[3] - c0 + 1;
    best.placed.forEach(function (p) {
      var k, r, c, key;
      p.r -= r0; p.c -= c0;
      for (k = 0; k < p.w.g.length; k++) {
        r = p.r + (p.down ? k : 0); c = p.c + (p.down ? 0 : k); key = r * 100 + c;
        if (!map[key]) { map[key] = { r: r, c: c, ch: p.w.g[k], num: 0 }; out.cells.push(map[key]); }
      }
      key = p.r * 100 + p.c;
      if (!starts[key]) { starts[key] = 1; keys.push(key); }
    });
    keys.sort(function (x, y) { return x - y; });
    keys.forEach(function (key, i) { map[key].num = i + 1; });
    best.placed.forEach(function (p) {
      (p.down ? out.down : out.across).push({ num: map[p.r * 100 + p.c].num, show: p.w.show, clue: p.w.clue, len: p.w.g.length });
    });
    out.across.sort(function (x, y) { return x.num - y.num; });
    out.down.sort(function (x, y) { return x.num - y.num; });
    out.cells.sort(function (x, y) { return x.r * 100 + x.c - (y.r * 100 + y.c); });
    return out;
  }

  /* ---------- sudoku ---------- */
  function sdBox(N) { return N === 4 ? [2, 2] : N === 6 ? [3, 2] : [3, 3]; }     /* [box width, box height] */
  function bits(m) { var c = 0; while (m) { m &= m - 1; c++; } return c; }
  /* Counts the ways to finish g, up to `limit`. budget.n is the number of steps it may take: when that runs out it answers
     `limit`, which callers read as "not one solution", so a cap can never pass a bad puzzle. With rnd it tries the numbers
     in a seeded order and leaves the first full grid in g. */
  function sdSearch(g, N, limit, budget, rnd) {
    var bw = sdBox(N)[0], bh = sdBox(N)[1], across = N / bw, full = (1 << N) - 1;
    var rows = [], cols = [], boxes = [], count = 0, i, v, bit, b;
    function boxOf(at) { return Math.floor(Math.floor(at / N) / bh) * across + Math.floor((at % N) / bw); }
    for (i = 0; i < N; i++) { rows.push(0); cols.push(0); boxes.push(0); }
    for (i = 0; i < N * N; i++) {
      v = g[i];
      if (!v) continue;
      bit = 1 << (v - 1); b = boxOf(i);
      if ((rows[Math.floor(i / N)] | cols[i % N] | boxes[b]) & bit) return 0;
      rows[Math.floor(i / N)] |= bit; cols[i % N] |= bit; boxes[b] |= bit;
    }
    function step() {
      if (budget.n-- <= 0) { count = limit; return true; }
      var at = -1, few = 99, mask = 0, k, m, c, r, cc, bx, opts = [], val, bt;
      for (k = 0; k < N * N; k++) {
        if (g[k]) continue;
        m = full & ~(rows[Math.floor(k / N)] | cols[k % N] | boxes[boxOf(k)]);
        c = bits(m);
        if (c < few) { at = k; few = c; mask = m; if (c < 2) break; }
      }
      if (at < 0) { count++; return count >= limit; }
      if (!few) return false;
      for (val = 1; val <= N; val++) if (mask & (1 << (val - 1))) opts.push(val);
      if (rnd) opts = M.shuffle(opts, rnd);
      r = Math.floor(at / N); cc = at % N; bx = boxOf(at);
      for (k = 0; k < opts.length; k++) {
        bt = 1 << (opts[k] - 1);
        g[at] = opts[k]; rows[r] |= bt; cols[cc] |= bt; boxes[bx] |= bt;
        if (step()) return true;
        rows[r] &= ~bt; cols[cc] &= ~bt; boxes[bx] &= ~bt;
      }
      g[at] = 0;
      return false;
    }
    step();
    return count;
  }
  var SD_GIVENS = { 4: { easy: 9, medium: 7, hard: 5 }, 6: { easy: 20, medium: 16, hard: 12 }, 9: { easy: 40, medium: 33, hard: 27 } };
  function sdValid(g, N) {
    var bw = sdBox(N)[0], bh = sdBox(N)[1], seen = {}, i, r, c, k;
    for (i = 0; i < N * N; i++) {
      if (!(g[i] >= 1 && g[i] <= N)) return false;
      r = Math.floor(i / N); c = i % N;
      k = ['r' + r + ':' + g[i], 'c' + c + ':' + g[i], 'b' + Math.floor(r / bh) + '.' + Math.floor(c / bw) + ':' + g[i]];
      if (seen[k[0]] || seen[k[1]] || seen[k[2]]) return false;
      seen[k[0]] = seen[k[1]] = seen[k[2]] = 1;
    }
    return true;
  }
  function sdMake(N, level, rnd) {
    var total = N * N, bw = sdBox(N)[0], bh = sdBox(N)[1], full = [], i, r, c;
    for (i = 0; i < total; i++) full.push(0);
    sdSearch(full, N, 1, { n: 200000 }, rnd);
    if (!sdValid(full, N)) {
      /* never expected: fall back to the plain shifted pattern, which is always a valid grid */
      for (r = 0; r < N; r++) for (c = 0; c < N; c++) full[r * N + c] = (bw * (r % bh) + Math.floor(r / bh) + c) % N + 1;
    }
    var puz = full.slice(), left = total, target = (SD_GIVENS[N] || SD_GIVENS[9])[level] || SD_GIVENS[N].easy;
    function one() { return sdSearch(puz.slice(), N, 2, { n: 3000 }) === 1; }
    /* pairs first, each with its mirror square, so the clues make a balanced pattern; then single squares */
    var order = M.shuffle(full.map(function (x, k) { return k; }), rnd), a, b, va, vb;
    for (i = 0; i < order.length && left - 2 >= target; i++) {
      a = order[i]; b = total - 1 - a;
      if (a === b || !puz[a] || !puz[b]) continue;
      va = puz[a]; vb = puz[b]; puz[a] = 0; puz[b] = 0;
      if (one()) left -= 2; else { puz[a] = va; puz[b] = vb; }
    }
    for (i = 0; i < order.length && left > target; i++) {
      a = order[i];
      if (!puz[a]) continue;
      va = puz[a]; puz[a] = 0;
      if (one()) left--; else puz[a] = va;
    }
    return { N: N, puzzle: puz, solution: full, single: sdSearch(puz.slice(), N, 2, { n: 200000 }) === 1 };
  }

  /* ---------- maze ---------- */
  function mazeMake(cols, rows, rnd) {
    var n = cols * rows, right = [], down = [], seen = [], stack = [0], i, cur, r, c, opts, nx;
    for (i = 0; i < n; i++) { right.push(1); down.push(1); seen.push(0); }
    seen[0] = 1;
    while (stack.length) {
      cur = stack[stack.length - 1]; r = Math.floor(cur / cols); c = cur % cols; opts = [];
      if (r > 0 && !seen[cur - cols]) opts.push(cur - cols);
      if (c < cols - 1 && !seen[cur + 1]) opts.push(cur + 1);
      if (r < rows - 1 && !seen[cur + cols]) opts.push(cur + cols);
      if (c > 0 && !seen[cur - 1]) opts.push(cur - 1);
      if (!opts.length) { stack.pop(); continue; }
      nx = opts[Math.floor(rnd() * opts.length) % opts.length];
      if (nx === cur + 1) right[cur] = 0; else if (nx === cur - 1) right[nx] = 0; else if (nx === cur + cols) down[cur] = 0; else down[nx] = 0;
      seen[nx] = 1; stack.push(nx);
    }
    /* the way through, breadth-first from the first square to the last */
    var prev = [], queue = [0], head = 0, path = [];
    for (i = 0; i < n; i++) prev.push(-1);
    prev[0] = 0;
    while (head < queue.length) {
      cur = queue[head++]; r = Math.floor(cur / cols); c = cur % cols;
      if (cur === n - 1) break;
      if (c < cols - 1 && !right[cur] && prev[cur + 1] < 0) { prev[cur + 1] = cur; queue.push(cur + 1); }
      if (c > 0 && !right[cur - 1] && prev[cur - 1] < 0) { prev[cur - 1] = cur; queue.push(cur - 1); }
      if (r < rows - 1 && !down[cur] && prev[cur + cols] < 0) { prev[cur + cols] = cur; queue.push(cur + cols); }
      if (r > 0 && !down[cur - cols] && prev[cur - cols] < 0) { prev[cur - cols] = cur; queue.push(cur - cols); }
    }
    for (cur = n - 1, i = 0; i <= n; i++) { path.push(cur); if (cur === 0) break; cur = prev[cur]; if (cur < 0) break; }
    path.reverse();
    return { cols: cols, rows: rows, right: right, down: down, path: path };
  }

  /* ---------- cryptogram ---------- */
  function cryptoMake(spec, rnd) {
    var text = tidy(spec.quote).normalize('NFC').toUpperCase().slice(0, 320);
    var chars = graphemes(text), isLetter = /^\p{L}/u, found = unique(chars.filter(function (g) { return isLetter.test(g); }));
    var latin = found.every(function (g) { return /^[A-Z]$/.test(g); });
    var alphabet = latin ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') : found.slice().sort(byText);
    var code = alphabet.slice(), map = {}, back = {}, i, turn = 0, ok;
    if (alphabet.length > 1) {
      do { code = M.shuffle(alphabet, rnd); ok = code.every(function (g, k) { return g !== alphabet[k]; }); } while (!ok && ++turn < 24);
      if (!ok) code = alphabet.slice(1).concat(alphabet[0]);
    }
    alphabet.forEach(function (g, k) { map['$' + g] = code[k]; back['$' + code[k]] = g; });
    var count = {}, order;
    chars.forEach(function (g) { if (map['$' + g]) count['$' + g] = (count['$' + g] || 0) + 1; });
    order = found.slice().sort(function (x, y) { return (count['$' + y] - count['$' + x]) || byText(x, y); });
    var given = {};
    for (i = 0; i < Math.min(Math.round(spec.hints), Math.max(0, order.length - 2)); i++) given['$' + order[i]] = 1;
    var words = text ? text.split(' ').map(function (w) {
      return graphemes(w).map(function (g) { return map['$' + g] ? { plain: g, code: map['$' + g], given: !!given['$' + g] } : { plain: g, code: '' }; });
    }) : [];
    return { text: text, words: words, alphabet: alphabet, map: map, back: back, given: given, letters: found.length };
  }

  /* ---------- the page ---------- */
  function looks(spec, env) {
    var p = env.paper, acc = M.hex(spec.accent) || '#2F5BD6';
    return {
      k: M.clamp(Math.min(p.w, p.h) / 210, 0.68, 1),
      pad: Math.min(p.w, p.h) < 180 ? 10 : 13,
      accent: acc, tint: M.lighten(acc, 0.86), soft: M.lighten(acc, 0.94),
      deep: M.contrast(acc, '#FFFFFF') < 3.2 ? M.darken(acc, 0.4) : acc, on: M.readable(acc),
      stack: '"' + spec.font + '", "' + DEV + '", var(--mp-font)', mid: MID[spec.font] || 400
    };
  }
  function field(env, label, cls) {
    var f = env.el('span', 'pz-f ' + cls);
    f.appendChild(env.el('span', '', label));
    f.appendChild(env.el('i', ''));
    return f;
  }
  /* sheet(...) → { page, body, w, h }: one mounted page with its header and footer; w and h are the room left, in mm. */
  function sheet(spec, env, C, o) {
    var el = env.el, pg = env.page({ pad: C.pad, label: o.label }), st = pg.style;
    st.setProperty('--pz-k', String(C.k));
    st.setProperty('--pz-tint', C.tint);
    st.setProperty('--pz-soft', C.soft);
    st.setProperty('--pz-deep', C.deep);
    st.setProperty('--pz-on', C.on);
    st.setProperty('--pz-mid', String(C.mid));
    st.fontFamily = C.stack;
    var head = el('div', 'pz-head' + (o.compact ? ' pz-head-s' : '')), top = el('div', 'pz-top'), title = null, inst = null;
    top.appendChild(el('span', 'pz-tag', o.kicker));
    if (o.sub) top.appendChild(el('span', 'pz-sub', o.sub));
    if (o.fields && (spec.showName || spec.showDate)) {
      var nd = el('div', 'pz-nd');
      if (spec.showName) nd.appendChild(field(env, 'Name', 'pz-f-name'));
      if (spec.showDate) nd.appendChild(field(env, 'Date', 'pz-f-date'));
      top.appendChild(nd);
    }
    head.appendChild(top);
    if (o.title) { title = el('div', 'pz-title', String(o.title).slice(0, 300)); head.appendChild(title); }
    if (o.inst) { inst = el('p', 'pz-inst', String(o.inst).slice(0, 500)); head.appendChild(inst); }
    pg.appendChild(head);
    var body = env.body(pg, 'pz-body');
    pg.appendChild(el('div', 'mp-foot'));
    env.mount(pg);
    if (title) env.fit(title, o.compact ? Math.max(11, 15 * C.k) : 25 * C.k, 10);
    if (inst) env.fit(inst, Math.max(9, 10.5 * C.k), 8);
    var r = body.getBoundingClientRect();
    return { page: pg, body: body, w: r.width / PX - 0.4, h: r.height / PX - 0.4 };
  }
  function instruction(spec) {
    if (!spec.autoInst) return tidy(spec.instruction);
    switch (spec.kind) {
      case 'crossword': return 'Read each clue and write the answer in the grid, one letter in each square.';
      case 'scramble': return 'The letters of each word are mixed up. Put them back in the right order.';
      case 'vowels': return 'Some letters are missing. Write them in to finish each word.';
      case 'cryptogram': return 'Every letter stands for another letter. Work out the code and write the real letter above each one.';
      case 'sudoku': return 'Fill every row, every column and every bold box with the numbers 1 to ' + (spec.sudokuSize || '9') + '. No number may appear twice.';
      case 'maze': return 'Find the way through from Start to Finish.';
      default: return 'Find every word in the list. ' + (spec.difficulty === 'easy' ? 'Words run across and down.' : spec.difficulty === 'backwards' ? 'Words run in every direction, forwards and backwards.' : 'Words run across, down and diagonally.');
    }
  }
  function headFor(spec, i, count) {
    return { kicker: KIND[spec.kind] || 'Puzzle', sub: count > 1 ? 'Puzzle ' + (i + 1) + ' of ' + count : '', title: spec.title, inst: instruction(spec), fields: true };
  }
  function moreHead(spec, sub) { return { kicker: KIND[spec.kind] || 'Puzzle', sub: sub, title: spec.title, compact: true }; }
  function answerHead(spec, many) { return { kicker: many ? 'Solutions' : 'Solution', sub: KIND[spec.kind] || '', title: spec.title, compact: true }; }
  function filler(env, cls) { return env.el('div', 'pz-fill' + (cls ? ' ' + cls : '')); }
  function emptyBox(env, text) {
    var b = env.el('div', 'pz-empty');
    b.appendChild(env.el('p', '', text));
    return b;
  }
  function note(env, text) { return env.el('p', 'pz-note', text); }
  function names(list) { return list.slice(0, 24).map(function (w) { return w.show; }).join(', ') + (list.length > 24 ? ' and ' + (list.length - 24) + ' more' : ''); }

  /* Several puzzles on a page, in the arrangement that draws them largest. o: { n, per, capH, head(from, to), cap(i), draw(i, w, h) }. */
  function bestTiles(n, w, h, gap, capH) {
    var best = null, cols, rows, tw, th, s;
    for (cols = 1; cols <= n; cols++) {
      rows = Math.ceil(n / cols); tw = (w - gap * (cols - 1)) / cols; th = (h - gap * (rows - 1)) / rows;
      s = Math.min(tw, th - capH);
      if (!best || s > best.s + 0.01) best = { cols: cols, rows: rows, tw: tw, th: th, s: s, gap: gap };
    }
    return best;
  }
  function tilePages(spec, env, C, o) {
    var el = env.el, pages = [], per = Math.max(1, Math.min(o.per, o.n)), lay = null, start, i, S, fill, wrap, t, slot;
    for (start = 0; start < o.n; start += per) {
      S = sheet(spec, env, C, o.head(start, Math.min(o.n, start + per)));
      if (!lay) lay = bestTiles(per, S.w, S.h, 7 * C.k, o.capH);
      fill = filler(env, 'pz-mid');
      wrap = el('div', 'pz-tiles');
      wrap.style.gridTemplateColumns = 'repeat(' + lay.cols + ',' + mm(lay.tw) + ')';
      wrap.style.gridAutoRows = mm(lay.th);
      wrap.style.gap = mm(lay.gap);
      for (i = start; i < o.n && i < start + per; i++) {
        t = el('div', 'pz-tile');
        if (o.capH) { var cap = el('div', 'pz-cap', o.cap(i)); cap.style.height = mm(o.capH); t.appendChild(cap); }
        slot = el('div', 'pz-slot');
        slot.appendChild(o.draw(i, lay.tw, lay.th - o.capH));
        t.appendChild(slot); wrap.appendChild(t);
      }
      fill.appendChild(wrap); S.body.appendChild(fill);
      pages.push(S.page);
      if (env.thumb) break;
    }
    return pages;
  }
  /* Blocks that run down one or more columns and on to new pages (LE.mini.flow moves a block on when a column is full). */
  function columnPages(spec, env, C, blocks, cols, head0, headN) {
    var slots = [];
    return M.flow({ blocks: blocks, max: env.thumb ? cols : cols * 10, make: function (n) {
      if (!slots[n]) {
        var S = sheet(spec, env, C, slots.length ? headN : head0), fill = filler(env, 'pz-row'), j, col;
        fill.style.gap = mm(9 * C.k);
        for (j = 0; j < cols; j++) { col = env.el('div', 'pz-col'); fill.appendChild(col); slots.push({ page: S.page, body: col }); }
        S.body.appendChild(fill);
      }
      return slots[n];
    } });
  }

  /* ---------- drawing: word search ---------- */
  function searchGrid(env, C, P, side, solved) {
    var el = env.el, n = P.n, line = side < 90 ? 0.4 : 0.6;
    var cell = Math.min((side - 2 * line) / (n + 0.7), 19), pad = cell * 0.35;
    var frame = el('div', 'pz-ws' + (solved ? ' pz-ws-sol' : '')), inner = el('div', 'pz-ws-in'), g = el('div', 'pz-ws-g'), i, d;
    frame.style.borderWidth = mm(line);
    frame.style.padding = mm(pad);
    frame.style.borderRadius = mm(Math.min(4, cell * 0.45));
    inner.style.width = mm(n * cell); inner.style.height = mm(n * cell);
    if (solved) {
      var kids = [], thick = 0.74, sw = M.clamp(0.36 / cell, 0.03, 0.09);
      P.placed.forEach(function (p) {
        var a = p.cells[0], b = p.cells[p.cells.length - 1];
        var x0 = a % n + 0.5, y0 = Math.floor(a / n) + 0.5, x1 = b % n + 0.5, y1 = Math.floor(b / n) + 0.5;
        var len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)), ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
        kids.push(env.svg('rect', { x: x0 - thick / 2, y: y0 - thick / 2, width: len + thick, height: thick, rx: thick / 2, ry: thick / 2,
          transform: 'rotate(' + (Math.round(ang * 100) / 100) + ' ' + x0 + ' ' + y0 + ')', fill: C.tint, 'fill-opacity': 0.7, stroke: C.deep, 'stroke-width': sw }));
      });
      P.msg.forEach(function (at) {
        kids.push(env.svg('circle', { cx: at % n + 0.5, cy: Math.floor(at / n) + 0.5, r: 0.38, fill: 'none', stroke: C.deep, 'stroke-width': sw, 'stroke-dasharray': (sw * 2.4) + ' ' + (sw * 1.8) }));
      });
      var s = env.svg('svg', { viewBox: '0 0 ' + n + ' ' + n, 'aria-hidden': 'true' }, kids);
      s.style.width = mm(n * cell); s.style.height = mm(n * cell);
      inner.appendChild(s);
    }
    g.style.gridTemplateColumns = 'repeat(' + n + ',' + mm(cell) + ')';
    g.style.gridAutoRows = mm(cell);
    g.style.fontSize = pt(cell * PT * (P.wide ? 0.47 : P.upper ? 0.6 : 0.64));
    for (i = 0; i < n * n; i++) {
      d = el('div', 'pz-c' + (solved && P.uses[i] ? ' pz-c-on' : '') + (solved && P.msg.indexOf(i) >= 0 ? ' pz-c-m' : ''), P.grid[i]);
      g.appendChild(d);
    }
    inner.appendChild(g); frame.appendChild(inner);
    return frame;
  }
  function listColumns(words, sizePt, width, most) {
    var longest = 1;
    words.forEach(function (w) { longest = Math.max(longest, graphemes(w).length); });
    var item = longest * (sizePt / PT) * 0.8 + 6, cols = M.clamp(Math.floor((width + 4) / (item + 4)), 1, Math.max(1, Math.min(most, words.length)));
    return Math.ceil(words.length / Math.ceil(words.length / cols));
  }
  function listBox(env, spec, words) {
    var el = env.el, box = el('div', 'pz-list'), h = el('div', 'pz-list-h'), grid = el('div', 'pz-words');
    h.appendChild(el('span', 'pz-list-t', tidy(spec.listTitle).slice(0, 80) || 'Words to find'));
    h.appendChild(el('span', 'pz-list-n', String(words.length)));
    box.appendChild(h);
    words.forEach(function (w) {
      var it = el('div', 'pz-w');
      it.appendChild(el('i', 'pz-dot'));
      it.appendChild(el('span', 'pz-wt', w));
      grid.appendChild(it);
    });
    box.appendChild(grid);
    return { box: box, grid: grid };
  }
  function setColumns(list, n, cols) {
    list.grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    list.grid.style.gridTemplateRows = 'repeat(' + Math.ceil(n / cols) + ', auto)';
  }
  function messageRow(env, P) {
    var el = env.el, row = el('div', 'pz-msg'), boxes = el('div', 'pz-msg-b');
    row.appendChild(el('span', 'pz-msg-l', 'Hidden message'));
    P.msgWords.forEach(function (g) {
      var w = el('span', 'pz-msg-w');
      g.forEach(function () { w.appendChild(el('i', 'pz-msg-c')); });
      boxes.appendChild(w);
    });
    row.appendChild(boxes);
    row.appendChild(el('span', 'pz-msg-h', 'Find every word first. Then read the first ' + P.msg.length + ' letters you have not used, row by row.' + (P.msgCut > 0 ? ' The last ' + P.msgCut + ' letters of the message did not fit.' : '')));
    return row;
  }
  function searchPage(spec, env, C, P, i, count) {
    var el = env.el, S = sheet(spec, env, C, headFor(spec, i, count)), k = C.k, gap = 4.5 * k;
    var beside = spec.listPlace === 'beside', fill = filler(env, beside ? 'pz-row' : '');
    fill.style.gap = mm(gap);
    S.body.appendChild(fill);
    var missed = P.missed.length ? note(env, 'Not in the grid: ' + names(P.missed) + '. ' + (P.missed.some(function (w) { return w.g.length > P.n; }) ? 'A word must be no longer than the grid is wide.' : 'Try a bigger grid.')) : null;
    if (!P.placed.length) {
      fill.classList.remove('pz-row');
      fill.appendChild(emptyBox(env, P.missed.length ? 'None of these words fit. Use shorter words, at least two letters long.' : 'Type your words in the settings, one on each line, and the word search appears here.'));
      if (missed) fill.appendChild(missed);
      return S.page;
    }
    var main = fill;
    if (beside) { main = el('div', 'pz-main'); main.style.gap = mm(gap); fill.appendChild(main); }
    var stage = el('div', 'pz-stage' + (beside ? ' pz-stage-top' : ''));
    main.appendChild(stage);
    if (P.msg.length) main.appendChild(messageRow(env, P));
    var words = P.placed.map(function (p) { return p.w.show; });
    if (spec.sorted) words.sort(byText); else { var order = {}; spec.words.forEach(function (w, x) { var key = '$' + letters(cased(spec, tidy(w))).join(''); if (order[key] == null) order[key] = x; }); words = P.placed.slice().sort(function (a, b) { return order['$' + a.w.g.join('')] - order['$' + b.w.g.join('')]; }).map(function (p) { return p.w.show; }); }
    var list = listBox(env, spec, words), sizes = [10.5, 9.5, 8.6], si, size, cols, room;
    if (beside) {
      var longest = 1;
      words.forEach(function (w) { longest = Math.max(longest, graphemes(w).length); });
      var two = words.length > 26 ? 2 : 1;
      list.box.style.width = mm(M.clamp((longest * 3.7 * k * 0.8 + 6) * two + 10 * k, 34 * k, S.w * 0.36));
      list.box.style.maxHeight = mm(S.h);
      list.box.classList.add('pz-list-side');
      fill.appendChild(list.box);
      setColumns(list, words.length, two);
      for (si = 0; si < sizes.length; si++) { list.box.style.fontSize = pt(Math.max(8, sizes[si] * k)); if (!M.over(list.box)) break; }
    } else {
      list.box.style.maxHeight = mm(S.h * 0.44);
      main.appendChild(list.box);
      for (si = 0; si < sizes.length; si++) {
        size = Math.max(8, sizes[si] * k);
        list.box.style.fontSize = pt(size);
        cols = spec.listCols === 'auto' ? listColumns(words, size, S.w - 8 * k, 6) : M.clamp(Number(spec.listCols) || 4, 1, Math.max(1, words.length));
        setColumns(list, words.length, cols);
        if (stage.getBoundingClientRect().height / PX >= S.h * 0.5 && !M.over(list.box)) break;
      }
    }
    if (missed) main.appendChild(missed);
    room = stage.getBoundingClientRect();
    stage.appendChild(searchGrid(env, C, P, Math.max(24, Math.min(room.width, room.height) / PX - 0.6), false));
    return S.page;
  }
  function searchPages(spec, env, C, count) {
    var ws = wordList(spec, 60), list = [], pages = [], i;
    for (i = 0; i < count; i++) { list.push(buildSearch(spec, ws, env.rng('search' + i))); list[i].upper = !!spec.upper; }
    list.forEach(function (P, x) { pages.push(searchPage(spec, env, C, P, x, count)); });
    if (spec.answers && !env.thumb && list.some(function (P) { return P.placed.length; })) {
      pages = pages.concat(tilePages(spec, env, C, {
        n: count, per: count === 2 ? 2 : 4, capH: count > 1 ? 6.5 * C.k : 0,
        head: function () { return answerHead(spec, count > 1); },
        cap: function (x) { return 'Puzzle ' + (x + 1); },
        draw: function (x, w, h) {
          var P = list[x], box = env.el('div', 'pz-sol'), msgH = P.msg.length ? 9 * C.k : 0;
          if (!P.placed.length) return box;
          box.appendChild(searchGrid(env, C, P, Math.max(20, Math.min(w, h - msgH)), true));
          if (P.msg.length) {
            var m = env.el('p', 'pz-sol-msg');
            m.appendChild(env.el('span', '', 'Hidden message: '));
            m.appendChild(env.el('b', '', P.msgWords.map(function (g) { return g.join(''); }).join(' ')));
            m.style.maxHeight = mm(msgH - 1.5); m.style.maxWidth = mm(w);
            box.appendChild(m);
          }
          return box;
        }
      }));
    }
    return pages;
  }

  /* ---------- drawing: crossword ---------- */
  function crossGrid(env, C, X, cell, solved) {
    var el = env.el, g = el('div', 'pz-cw' + (solved ? ' pz-cw-sol' : '')), wideLetters = X.cells.some(function (c) { return wide(c.ch); });
    g.style.gridTemplateColumns = 'repeat(' + X.cols + ',' + mm(cell) + ')';
    g.style.gridTemplateRows = 'repeat(' + X.rows + ',' + mm(cell) + ')';
    g.style.width = mm(X.cols * cell + 0.3); g.style.height = mm(X.rows * cell + 0.3);
    g.style.fontSize = pt(cell * PT * (wideLetters ? 0.42 : 0.54));
    X.cells.forEach(function (c) {
      var d = el('div', 'pz-cw-c');
      d.style.gridColumn = String(c.c + 1); d.style.gridRow = String(c.r + 1);
      d.style.width = mm(cell + 0.3); d.style.height = mm(cell + 0.3);
      if (c.num) { var s = el('span', 'pz-cw-n', String(c.num)); s.style.fontSize = pt(M.clamp(cell * PT * 0.27, 5.5, 8)); d.appendChild(s); }
      if (solved) d.appendChild(el('span', 'pz-cw-l', c.ch));
      g.appendChild(d);
    });
    return g;
  }
  function clueBlocks(env, heading, list) {
    var el = env.el, out = [], h = el('div', 'pz-clue-h', heading);
    h.setAttribute('data-keep-next', '');
    out.push(h);
    list.forEach(function (w) {
      var row = el('div', 'pz-clue');
      row.appendChild(el('span', 'pz-clue-n', String(w.num)));
      row.appendChild(el('span', 'pz-clue-t', (w.clue || 'No clue') + ' (' + w.len + ')'));
      out.push(row);
    });
    return out;
  }
  function crossPages(spec, env, C, X, i, count) {
    var el = env.el, S = sheet(spec, env, C, headFor(spec, i, count)), land = env.paper.landscape, k = C.k;
    var fill = filler(env, land ? 'pz-row' : ''), missed = X.missed.length ? note(env, 'Not in the grid: ' + names(X.missed) + '. These words share no letter with the others in a place that fits, or are too long.') : null;
    fill.style.gap = mm((land ? 8 : 5) * k);
    S.body.appendChild(fill);
    if (!X.cells.length) {
      fill.classList.remove('pz-row');
      fill.appendChild(emptyBox(env, X.missed.length ? 'These words could not be joined into a crossword. Add more words that share letters.' : 'Type your words and clues in the settings, one on each line, like this: SATURN | The planet with rings.'));
      if (missed) fill.appendChild(missed);
      return [S.page];
    }
    var side = el('div', 'pz-cw-side'), gw = land ? S.w * 0.55 : S.w, gh = land ? S.h : S.h * 0.56, noteH = 0;
    fill.appendChild(side);
    if (missed) { side.appendChild(missed); noteH = missed.getBoundingClientRect().height / PX + 3; }
    var cell = Math.max(3.5, Math.min(10.5 * k, (gw - 0.5) / X.cols, (gh - noteH - 0.5) / X.rows));
    side.insertBefore(crossGrid(env, C, X, cell, false), side.firstChild);
    if (land) side.style.width = mm(Math.max(X.cols * cell + 0.3, S.w * 0.3));
    var clues = el('div', 'pz-clues'), colA = el('div', 'pz-col'), colB = el('div', 'pz-col');
    clues.style.gap = mm(7 * k);
    clues.appendChild(colA); clues.appendChild(colB); fill.appendChild(clues);
    var across = clueBlocks(env, 'Across', X.across), down = clueBlocks(env, 'Down', X.down);
    across.forEach(function (b) { colA.appendChild(b); });
    down.forEach(function (b) { colB.appendChild(b); });
    if (!M.over(colA) && !M.over(colB)) return [S.page];
    /* too many clues for Across beside Down: run them down the columns and on to more pages */
    colA.textContent = ''; colB.textContent = '';
    var slots = [{ page: S.page, body: colA }, { page: S.page, body: colB }];
    return M.flow({ blocks: across.concat(down), max: env.thumb ? 2 : 10, make: function (n) {
      if (!slots[n]) {
        var S2 = sheet(spec, env, C, moreHead(spec, 'More clues')), f2 = filler(env, 'pz-row'), a = el('div', 'pz-col'), b = el('div', 'pz-col');
        f2.style.gap = mm(7 * k);
        f2.appendChild(a); f2.appendChild(b); S2.body.appendChild(f2);
        slots.push({ page: S2.page, body: a }, { page: S2.page, body: b });
      }
      return slots[n];
    } });
  }
  function crossAll(spec, env, C, count) {
    var ws = clueList(spec), land = env.paper.landscape, list = [], pages = [], i;
    for (i = 0; i < count; i++) list.push(arrange(ws, env.rng('cross' + i), land ? 17 : 19, land ? 17 : 15));
    list.forEach(function (X, x) { pages = pages.concat(crossPages(spec, env, C, X, x, count)); });
    if (spec.answers && !env.thumb && list.some(function (X) { return X.cells.length; })) {
      pages = pages.concat(tilePages(spec, env, C, {
        n: count, per: count === 2 ? 2 : 4, capH: count > 1 ? 6.5 * C.k : 0,
        head: function () { return answerHead(spec, count > 1); },
        cap: function (x) { return 'Puzzle ' + (x + 1); },
        draw: function (x, w, h) {
          var X = list[x];
          if (!X.cells.length) return env.el('div', 'pz-sol');
          return crossGrid(env, C, X, Math.max(2.5, Math.min(10.5 * C.k, (w - 0.5) / X.cols, (h - 0.5) / X.rows)), true);
        }
      }));
    }
    return pages;
  }

  /* ---------- drawing: word scramble and missing vowels ---------- */
  function answerPages(spec, env, C, sets) {
    var el = env.el, blocks = [];
    sets.forEach(function (set, x) {
      if (sets.length > 1) { var h = el('div', 'pz-ans-h', 'Puzzle ' + (x + 1)); h.setAttribute('data-keep-next', ''); blocks.push(h); }
      set.forEach(function (b) { blocks.push(b); });
    });
    return columnPages(spec, env, C, blocks, 1, answerHead(spec, sets.length > 1), answerHead(spec, sets.length > 1));
  }
  function answerRows(env, words, per) {
    var el = env.el, out = [], row = null;
    words.forEach(function (w, i) {
      if (i % per === 0) { row = el('div', 'pz-ans-row'); out.push(row); }
      var c = el('div', 'pz-ans');
      c.style.width = (100 / per) + '%';
      c.appendChild(el('span', 'pz-ans-n', (i + 1) + '.'));
      c.appendChild(el('span', 'pz-ans-t', w));
      row.appendChild(c);
    });
    return out;
  }
  function wordPages(spec, env, C, count) {
    var el = env.el, vowels = spec.kind === 'vowels', ws = wordList(spec, 60).filter(function (w) { return w.g.length >= (vowels ? 1 : 2); });
    var pages = [], sets = [], p;
    if (!ws.length) {
      var S = sheet(spec, env, C, headFor(spec, 0, 1)), fill = filler(env);
      fill.appendChild(emptyBox(env, 'Type your words in the settings, one on each line, and the puzzle appears here.'));
      S.body.appendChild(fill);
      return [S.page];
    }
    var longest = 0;
    ws.forEach(function (w) { longest = Math.max(longest, w.g.length); });
    var two = ws.length > (vowels ? 10 : 12) && longest <= 9;
    for (p = 0; p < count; p++) {
      var rnd = env.rng(spec.kind + p), order = p ? M.shuffle(ws, rnd) : ws, blocks = [];
      order.forEach(function (w, i) {
        var tiles, turn = 0, any, b = el('div', 'pz-it' + (two ? ' pz-it-2' : '') + (vowels ? ' pz-it-v' : '')), m = el('div', 'pz-it-m'), q = el('div', 'pz-it-q'), a;
        if (vowels) {
          any = w.g.some(isVowel) && !w.g.every(isVowel);
          tiles = w.g.map(function (g, x) { return any ? (isVowel(g) ? null : g) : (w.g.length > 1 && (x % 3 === 1 || (w.g.length === 2 && x === 1)) ? null : g); });
        } else {
          do { tiles = M.shuffle(w.g, rnd); } while (tiles.join('') === w.g.join('') && ++turn < 10);
        }
        b.appendChild(el('span', 'pz-it-n', String(i + 1)));
        tiles.forEach(function (t) { q.appendChild(el('span', 'pz-t' + (t === null ? ' pz-t-gap' : '') + (t !== null && wide(t) ? ' pz-t-w' : ''), t === null ? '' : t)); });
        m.appendChild(q);
        if (!vowels) {
          if (spec.answerStyle === 'line') a = el('div', 'pz-it-a pz-it-line');
          else { a = el('div', 'pz-it-a pz-it-boxes'); w.g.forEach(function () { a.appendChild(el('i', 'pz-bx')); }); }
          m.appendChild(a);
        }
        b.appendChild(m);
        blocks.push(b);
      });
      var cont = moreHead(spec, count > 1 ? 'Puzzle ' + (p + 1) + ', continued' : 'Continued'), made = columnPages(spec, env, C, blocks, two ? 2 : 1, headFor(spec, p, count), cont);
      if (two && made.length === 1 && blocks.length > 3) {
        /* everything fits on one page: share the words evenly between the two columns */
        if (made[0].parentNode) made[0].parentNode.removeChild(made[0]);
        blocks[Math.ceil(blocks.length / 2)].setAttribute('data-break', 'before');
        made = columnPages(spec, env, C, blocks, 2, headFor(spec, p, count), cont);
      }
      pages = pages.concat(made);
      sets.push(answerRows(env, order.map(function (w) { return w.show; }), longest > 14 ? 2 : 3));
      if (env.thumb) break;
    }
    if (spec.answers && !env.thumb) pages = pages.concat(answerPages(spec, env, C, sets));
    return pages;
  }

  /* ---------- drawing: cryptogram ---------- */
  function cryptoPages(spec, env, C, count) {
    var el = env.el, k = C.k, pages = [], sets = [], p;
    var bodyW = env.paper.w - 2 * C.pad - 1.5, unit = 7.6 * k, space = 3.6 * k, most = Math.max(4, Math.floor(bodyW / unit));
    for (p = 0; p < count; p++) {
      var K = cryptoMake(spec, env.rng('crypto' + p)), blocks = [];
      if (!K.letters) {
        var S = sheet(spec, env, C, headFor(spec, p, count)), fill = filler(env);
        fill.appendChild(emptyBox(env, 'Type a quote or a message in the settings and it is turned into a secret code here.'));
        S.body.appendChild(fill);
        return [S.page];
      }
      var parts = [];
      K.words.forEach(function (w) { for (var x = 0; x < w.length; x += most) parts.push(w.slice(x, x + most)); });
      var line = null, used = 0;
      parts.forEach(function (w) {
        var need = w.length * unit;
        if (!line || used + space + need > bodyW) { line = el('div', 'pz-cr-line'); line.style.columnGap = mm(space); blocks.push(line); used = need; } else used += space + need;
        var word = el('div', 'pz-cr-w');
        w.forEach(function (ch) {
          var c = el('div', 'pz-cr-c' + (ch.code ? '' : ' pz-cr-p'));
          c.appendChild(el('span', 'pz-cr-b' + (ch.code && wide(ch.plain) ? ' pz-cr-wide' : ''), ch.code ? (ch.given ? ch.plain : '') : ch.plain));
          c.appendChild(el('span', 'pz-cr-k' + (ch.code && wide(ch.code) ? ' pz-cr-wide' : ''), ch.code || ''));
          word.appendChild(c);
        });
        line.appendChild(word);
      });
      var tab = el('div', 'pz-cr-tab'), cells = el('div', 'pz-cr-cells');
      tab.appendChild(el('div', 'pz-cr-h', 'Letter table'));
      tab.appendChild(el('p', 'pz-cr-help', 'The code letter is on top. Write the real letter in the box under it.'));
      K.alphabet.slice().sort(byText).forEach(function (g) {
        var real = K.back['$' + g], c = el('div', 'pz-cr-tc');
        c.appendChild(el('span', 'pz-cr-tk' + (wide(g) ? ' pz-cr-wide' : ''), g));
        c.appendChild(el('span', 'pz-cr-tb' + (wide(real) ? ' pz-cr-wide' : ''), K.given['$' + real] ? real : ''));
        cells.appendChild(c);
      });
      tab.appendChild(cells);
      blocks.push(tab);
      pages = pages.concat(columnPages(spec, env, C, blocks, 1, headFor(spec, p, count), moreHead(spec, 'Continued')));
      var ans = el('div', 'pz-ans-quote'), key = el('p', 'pz-ans-key');
      ans.appendChild(el('p', 'pz-ans-text', K.text));
      key.textContent = 'Code: ' + K.alphabet.filter(function (g) { return K.words.some(function (w) { return w.some(function (ch) { return ch.plain === g; }); }); }).map(function (g) { return K.map['$' + g] + ' is ' + g; }).join(', ');
      ans.appendChild(key);
      sets.push([ans]);
      if (env.thumb) break;
    }
    if (spec.answers && !env.thumb) pages = pages.concat(answerPages(spec, env, C, sets));
    return pages;
  }

  /* ---------- drawing: sudoku ---------- */
  function sudokuGrid(env, C, Z, side, solved) {
    var el = env.el, N = Z.N, bw = sdBox(N)[0], bh = sdBox(N)[1], edge = side < 70 ? 0.6 : 0.8;
    var cell = Math.min((side - 2 * edge) / N, N === 4 ? 27 : N === 6 ? 21 : 19), g = el('div', 'pz-sd' + (solved ? ' pz-sd-sol' : '')), i, r, c, v, cls;
    g.style.gridTemplateColumns = 'repeat(' + N + ',' + mm(cell) + ')';
    g.style.gridAutoRows = mm(cell);
    g.style.borderWidth = mm(edge);
    g.style.fontSize = pt(cell * PT * 0.56);
    for (i = 0; i < N * N; i++) {
      r = Math.floor(i / N); c = i % N; v = solved ? Z.solution[i] : Z.puzzle[i];
      cls = 'pz-sc';
      if (c === N - 1) cls += ' pz-s-ec'; else if ((c + 1) % bw === 0) cls += ' pz-s-bc';
      if (r === N - 1) cls += ' pz-s-er'; else if ((r + 1) % bh === 0) cls += ' pz-s-br';
      if ((Math.floor(r / bh) + Math.floor(c / bw)) % 2) cls += ' pz-s-alt';
      if (solved && !Z.puzzle[i]) cls += ' pz-s-new';
      g.appendChild(el('div', cls, v ? String(v) : ''));
    }
    return g;
  }
  function packHead(spec, count, per) {
    return function (from, to) {
      var h = headFor(spec, from, per === 1 ? count : 1);
      if (per > 1 && count > per) h.sub = 'Puzzles ' + (from + 1) + ' to ' + to + ' of ' + count;
      return h;
    };
  }
  function sudokuPages(spec, env, C, count) {
    var N = Number(spec.sudokuSize) || 9, per = Math.min(Number(spec.perPage) || 1, count), list = [], pages, i;
    if (N !== 4 && N !== 6) N = 9;
    for (i = 0; i < (env.thumb ? Math.min(per, count) : count); i++) list.push(sdMake(N, spec.level, env.rng('sudoku' + i)));
    pages = tilePages(spec, env, C, {
      n: list.length, per: per, capH: per > 1 ? 6.5 * C.k : 0, head: packHead(spec, count, per),
      cap: function (x) { return 'Puzzle ' + (x + 1); },
      draw: function (x, w, h) { return sudokuGrid(env, C, list[x], Math.min(w, h), false); }
    });
    if (spec.answers && !env.thumb) {
      pages = pages.concat(tilePages(spec, env, C, {
        n: count, per: count === 2 ? 2 : count <= 4 ? 4 : 6, capH: count > 1 ? 6.5 * C.k : 0,
        head: function () { return answerHead(spec, count > 1); },
        cap: function (x) { return 'Puzzle ' + (x + 1); },
        draw: function (x, w, h) { return sudokuGrid(env, C, list[x], Math.min(w, h, count === 1 ? 130 : 999), true); }
      }));
    }
    return pages;
  }

  /* ---------- drawing: maze ---------- */
  function mazeDraw(env, C, Z, w, h, solved) {
    var el = env.el, lab = 6.2 * C.k + 1.2, cell = Math.min((w - 1.2) / Z.cols, (h - 2 * lab - 1.2) / Z.rows), W = cell * Z.cols, H = cell * Z.rows;
    var sw = M.clamp(cell * 0.085, 0.3, 0.9) / cell, d = '', r, c, from, wrap = el('div', 'pz-mz'), kids = [];
    d += 'M1 0H' + Z.cols + 'M0 ' + Z.rows + 'H' + (Z.cols - 1) + 'M0 0V' + Z.rows + 'M' + Z.cols + ' 0V' + Z.rows;
    for (r = 0; r < Z.rows - 1; r++) {
      for (c = 0, from = -1; c <= Z.cols; c++) {
        if (c < Z.cols && Z.down[r * Z.cols + c]) { if (from < 0) from = c; }
        else if (from >= 0) { d += 'M' + from + ' ' + (r + 1) + 'H' + c; from = -1; }
      }
    }
    for (c = 0; c < Z.cols - 1; c++) {
      for (r = 0, from = -1; r <= Z.rows; r++) {
        if (r < Z.rows && Z.right[r * Z.cols + c]) { if (from < 0) from = r; }
        else if (from >= 0) { d += 'M' + (c + 1) + ' ' + from + 'V' + r; from = -1; }
      }
    }
    if (solved) {
      var pts = ['0.5,0'];
      Z.path.forEach(function (at) { pts.push((at % Z.cols + 0.5) + ',' + (Math.floor(at / Z.cols) + 0.5)); });
      pts.push((Z.cols - 0.5) + ',' + Z.rows);
      kids.push(env.svg('polyline', { points: pts.join(' '), fill: 'none', stroke: C.accent, 'stroke-width': 0.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-opacity': 0.85 }));
    }
    kids.push(env.svg('path', { d: d, fill: 'none', stroke: '#16131C', 'stroke-width': Math.round(sw * 1000) / 1000, 'stroke-linecap': 'round' }));
    var s = env.svg('svg', { viewBox: (-sw / 2) + ' ' + (-sw / 2) + ' ' + (Z.cols + sw) + ' ' + (Z.rows + sw), 'aria-hidden': 'true' }, kids);
    s.style.width = mm(W + sw * cell); s.style.height = mm(H + sw * cell);
    var a = el('div', 'pz-mz-l pz-mz-a'), b = el('div', 'pz-mz-l pz-mz-b');
    a.style.height = mm(lab); b.style.height = mm(lab);
    a.appendChild(el('span', 'pz-mz-t', 'Start')); a.appendChild(el('i', 'pz-mz-v'));
    b.appendChild(el('i', 'pz-mz-v')); b.appendChild(el('span', 'pz-mz-t', 'Finish'));
    wrap.style.width = mm(W + sw * cell);
    wrap.appendChild(a); wrap.appendChild(s); wrap.appendChild(b);
    return wrap;
  }
  function mazePages(spec, env, C, count) {
    var per = Math.min(Number(spec.perPage) || 1, count), base = spec.mazeSize === 'small' ? 9 : spec.mazeSize === 'large' ? 25 : 15, dims = null, list = [], pages;
    function get(x, w, h) {
      if (!dims) {
        var lab = 6.2 * C.k + 1.2, cols = Math.max(4, Math.min(base, Math.floor(w / 3.2))), cell = (w - 1.2) / cols;
        dims = [cols, M.clamp(Math.floor((h - 2 * lab - 1.2) / cell), 3, 60)];
      }
      if (!list[x]) list[x] = mazeMake(dims[0], dims[1], env.rng('maze' + x));
      return list[x];
    }
    pages = tilePages(spec, env, C, {
      n: env.thumb ? Math.min(per, count) : count, per: per, capH: per > 1 ? 6.5 * C.k : 0, head: packHead(spec, count, per),
      cap: function (x) { return 'Maze ' + (x + 1); },
      draw: function (x, w, h) { return mazeDraw(env, C, get(x, w, h), w, h, false); }
    });
    if (spec.answers && !env.thumb) {
      pages = pages.concat(tilePages(spec, env, C, {
        n: count, per: count === 2 ? 2 : 4, capH: count > 1 ? 6.5 * C.k : 0,
        head: function () { return answerHead(spec, count > 1); },
        cap: function (x) { return 'Maze ' + (x + 1); },
        draw: function (x, w, h) { return mazeDraw(env, C, get(x, w, h), w, h, true); }
      }));
    }
    return pages;
  }

  /* ---------- sample content ---------- */
  var ANIMALS = ['Elephant', 'Giraffe', 'Kangaroo', 'Penguin', 'Dolphin', 'Tiger', 'Zebra', 'Monkey', 'Rabbit', 'Tortoise', 'Parrot', 'Camel', 'Leopard', 'Otter', 'Panda', 'Wolf'];
  var SOLAR = [
    'Sun | The star at the centre of our solar system',
    'Mercury | The planet closest to the Sun',
    'Venus | The hottest planet, sometimes called the evening star',
    'Earth | The only planet known to have life',
    'Mars | The red planet',
    'Jupiter | The largest planet of all',
    'Saturn | The planet famous for its rings',
    'Uranus | The planet that spins on its side',
    'Neptune | The planet farthest from the Sun',
    'Moon | It travels around the Earth about once a month',
    'Comet | A ball of ice and dust with a glowing tail',
    'Asteroid | A rocky object, mostly found between Mars and Jupiter',
    'Orbit | The path a planet follows around the Sun',
    'Gravity | The force that holds the planets in their paths',
    'Pluto | A dwarf planet, once counted as the ninth planet',
    'Galaxy | The Milky Way is one',
    'Telescope | A tool for looking at faraway things in space',
    'Crater | A bowl-shaped hollow made when a rock hits a moon or planet',
    'Meteor | A shooting star'
  ];
  var MATHS = [
    'Sum | The answer when you add numbers',
    'Product | The answer when you multiply numbers',
    'Angle | The space between two lines that meet',
    'Triangle | A shape with three sides',
    'Square | A shape with four equal sides',
    'Circle | A perfectly round shape',
    'Fraction | A part of a whole, such as one half',
    'Even | A number that can be shared equally by two',
    'Odd | A number that cannot be shared equally by two',
    'Dozen | A group of twelve',
    'Radius | The distance from the centre of a circle to its edge',
    'Perimeter | The distance all the way around a shape',
    'Decimal | A number with a point in it, such as 2.5',
    'Equal | The same in value',
    'Digit | Any one of the numerals 0 to 9',
    'Minus | The sign used to take away',
    'Factor | A number that divides another exactly',
    'Graph | A picture that shows data'
  ];
  var QUOTE = 'A journey of a thousand miles begins with a single step.';

  M.define({
    id: 'puzzle',
    css: 'assets/css/mini/puzzle.css',
    maxPages: 40,
    defaults: {
      paper: 'a4', orientation: 'portrait', accent: '#2F5BD6', font: 'Lexend', seed: 4127,
      kind: 'wordsearch', title: 'Animal word search', autoInst: true, instruction: '',
      showName: true, showDate: true, count: 1, answers: true, upper: true,
      words: ANIMALS, difficulty: 'diagonal', autoSize: true, size: 14, listPlace: 'under', listCols: 'auto', sorted: true, listTitle: 'Words to find', message: '',
      clues: SOLAR, answerStyle: 'boxes', quote: QUOTE, hints: 2,
      sudokuSize: '9', level: 'easy', perPage: '1', mazeSize: 'medium'
    },
    fonts: function (s) {
      var f = FONTS.indexOf(s.font) >= 0 ? s.font : 'Lexend', out = [[f, 400], [f, 700]];
      if (MID[f]) out.push([f, MID[f]]);
      if (f !== DEV && /[ऀ-ॿ]/.test(JSON.stringify([s.title, s.instruction, s.words, s.clues, s.quote, s.message, s.listTitle]))) out.push([DEV, 400], [DEV, 700]);
      return out;
    },
    templates: [
      { id: 'animals', name: 'Animal word search', group: 'Word search', note: 'Sixteen animals, with a solution page', spec: {} },
      { id: 'space', name: 'Space explorer', group: 'Word search', note: 'Eighteen words from the night sky', spec: { title: 'Space explorer word search', accent: '#4338CA', font: 'Atkinson Hyperlegible', seed: 2204,
        words: ['Astronaut', 'Galaxy', 'Planet', 'Comet', 'Rocket', 'Orbit', 'Meteor', 'Nebula', 'Satellite', 'Telescope', 'Gravity', 'Eclipse', 'Asteroid', 'Moon', 'Star', 'Saturn', 'Mars', 'Jupiter'] } },
      { id: 'fruit-veg', name: 'Fruit and vegetables', group: 'Word search', note: 'The list sits beside the grid', spec: { title: 'Fruit and vegetables', accent: '#15803D', font: 'Nunito', seed: 618, listPlace: 'beside', orientation: 'landscape',
        words: ['Apple', 'Banana', 'Mango', 'Orange', 'Grapes', 'Papaya', 'Carrot', 'Potato', 'Tomato', 'Spinach', 'Pumpkin', 'Cabbage', 'Onion', 'Peas', 'Guava', 'Cucumber', 'Cherry', 'Radish'] } },
      { id: 'countries', name: 'Countries of the world', group: 'Word search', note: 'Twenty countries, some backwards', spec: { title: 'Countries of the world', accent: '#0E7490', font: 'Inter', seed: 9051, difficulty: 'backwards',
        words: ['India', 'Brazil', 'Canada', 'Japan', 'Kenya', 'France', 'Egypt', 'Mexico', 'Nepal', 'Spain', 'Italy', 'China', 'Germany', 'Australia', 'Nigeria', 'Thailand', 'Peru', 'New Zealand', 'Sri Lanka', 'South Africa'] } },
      { id: 'diwali', name: 'Diwali word search', group: 'Festivals', note: 'With a hidden greeting', spec: { title: 'Diwali word search', accent: '#C2410C', font: 'Fredoka', seed: 1108, message: 'Happy Diwali',
        words: ['Diya', 'Rangoli', 'Lakshmi', 'Sweets', 'Lantern', 'Fireworks', 'Family', 'Candle', 'Festival', 'Lights', 'Prayer', 'Gifts', 'Sparkler', 'Marigold', 'Ganesha', 'Toran', 'Laddu', 'Ayodhya'] } },
      { id: 'christmas', name: 'Christmas word search', group: 'Festivals', note: 'With a hidden greeting', spec: { title: 'Christmas word search', accent: '#B91C1C', font: 'Fraunces', seed: 2512, message: 'Merry Christmas',
        words: ['Santa', 'Reindeer', 'Sleigh', 'Presents', 'Stocking', 'Snowman', 'Carols', 'Tinsel', 'Holly', 'Angel', 'Star', 'Bells', 'Candle', 'Wreath', 'Chimney', 'Gingerbread', 'Mistletoe', 'Elf'] } },
      { id: 'back-to-school', name: 'Back to school', group: 'School', note: 'A first-week warm-up', spec: { title: 'Back to school', accent: '#7C3AED', font: 'Lexend', seed: 77,
        words: ['Pencil', 'Eraser', 'Ruler', 'Notebook', 'Backpack', 'Teacher', 'Classroom', 'Library', 'Crayons', 'Scissors', 'Glue', 'Desk', 'Lunchbox', 'Timetable', 'Homework', 'Friends', 'Uniform', 'Assembly'] } },
      { id: 'science-lab', name: 'Science lab', group: 'School', note: 'Eighteen science words', spec: { title: 'In the science lab', accent: '#0F766E', font: 'Atkinson Hyperlegible', seed: 3141,
        words: ['Beaker', 'Microscope', 'Magnet', 'Experiment', 'Molecule', 'Atom', 'Energy', 'Force', 'Gravity', 'Thermometer', 'Flask', 'Goggles', 'Hypothesis', 'Circuit', 'Crystal', 'Battery', 'Pipette', 'Funnel'] } },
      { id: 'sports', name: 'Sports day', group: 'School', note: 'Two different puzzles and their solutions', spec: { title: 'Sports day word search', accent: '#BE123C', font: 'Nunito', seed: 4242, count: 2,
        words: ['Cricket', 'Football', 'Hockey', 'Tennis', 'Badminton', 'Swimming', 'Cycling', 'Kabaddi', 'Archery', 'Boxing', 'Rugby', 'Golf', 'Skating', 'Wrestling', 'Athletics', 'Volleyball', 'Basketball', 'Chess'] } },
      { id: 'hindi', name: 'Hindi word search', group: 'Word search', note: 'जानवरों के नाम, देवनागरी में', spec: { title: 'जानवरों के नाम', accent: '#B45309', font: DEV, seed: 1947, difficulty: 'easy', upper: false,
        autoInst: false, instruction: 'नीचे दिए गए सभी शब्द खोजिए। शब्द बाएँ से दाएँ और ऊपर से नीचे लिखे हैं।', listTitle: 'ये शब्द खोजिए',
        words: ['शेर', 'हाथी', 'बंदर', 'घोड़ा', 'बिल्ली', 'कुत्ता', 'तोता', 'मोर', 'खरगोश', 'हिरण', 'भालू', 'ऊँट', 'गाय', 'बकरी', 'मछली', 'कछुआ', 'तितली', 'चूहा'] } },
      { id: 'first-words', name: 'My first word search', group: 'Word search', note: 'Age 6: a small grid, across and down only', spec: { title: 'My first word search', accent: '#DB2777', font: 'Comic Neue', seed: 606, difficulty: 'easy', autoSize: false, size: 8, listCols: '5',
        words: ['Cat', 'Dog', 'Sun', 'Hat', 'Bus', 'Pig', 'Cup', 'Bed', 'Fish', 'Frog'] } },
      { id: 'ocean-challenge', name: 'Ocean life challenge', group: 'Word search', note: 'Hard: a 20 by 20 grid, every direction', spec: { title: 'Ocean life challenge', accent: '#1D4ED8', font: 'Inter', seed: 2020, difficulty: 'backwards', autoSize: false, size: 20,
        words: ['Octopus', 'Jellyfish', 'Seahorse', 'Starfish', 'Dolphin', 'Whale', 'Shark', 'Coral', 'Lobster', 'Seaweed', 'Turtle', 'Stingray', 'Plankton', 'Anemone', 'Barracuda', 'Cuttlefish', 'Swordfish', 'Manatee', 'Walrus', 'Pufferfish', 'Sea urchin', 'Clownfish', 'Hermit crab', 'Orca', 'Squid', 'Oyster', 'Narwhal', 'Albatross', 'Pelican', 'Kelp', 'Mussel', 'Seal'] } },
      { id: 'solar-crossword', name: 'Solar system crossword', group: 'Crossword', note: 'Nineteen clues about space', spec: { kind: 'crossword', title: 'Solar system crossword', accent: '#4338CA', font: 'Inter', seed: 1969, clues: SOLAR } },
      { id: 'maths-crossword', name: 'Maths words crossword', group: 'Crossword', note: 'Eighteen clues for a maths lesson', spec: { kind: 'crossword', title: 'Maths words crossword', accent: '#0F766E', font: 'Atkinson Hyperlegible', seed: 314, clues: MATHS } },
      { id: 'kitchen-scramble', name: 'Kitchen word scramble', group: 'Word games', note: 'Twelve mixed-up words with answer boxes', spec: { kind: 'scramble', title: 'Kitchen word scramble', accent: '#C2410C', font: 'Nunito', seed: 808,
        words: ['Spoon', 'Kettle', 'Plate', 'Knife', 'Fridge', 'Oven', 'Toaster', 'Saucepan', 'Whisk', 'Apron', 'Colander', 'Teapot'] } },
      { id: 'weather-vowels', name: 'Weather missing vowels', group: 'Word games', note: 'Sixteen words with the vowels left out', spec: { kind: 'vowels', title: 'Weather words: missing vowels', accent: '#0369A1', font: 'Lexend', seed: 365, autoInst: false, instruction: 'The vowels (A, E, I, O, U) are missing. Write them in to finish each weather word.',
        words: ['Rainbow', 'Thunder', 'Lightning', 'Cloud', 'Breeze', 'Sunshine', 'Drizzle', 'Fog', 'Hail', 'Snowflake', 'Monsoon', 'Storm', 'Frost', 'Tornado', 'Humid', 'Forecast'] } },
      { id: 'proverb-code', name: 'Secret code proverb', group: 'Word games', note: 'A cryptogram with a letter table', spec: { kind: 'cryptogram', title: 'Crack the code', accent: '#6D28D9', font: 'Courier Prime', seed: 1234, quote: QUOTE, hints: 2 } },
      { id: 'sudoku-easy', name: 'Easy sudoku', group: 'Sudoku', note: 'Four easy grids on a page', spec: { kind: 'sudoku', title: 'Easy sudoku', accent: '#0F766E', font: 'Inter', seed: 4004, sudokuSize: '9', level: 'easy', count: 4, perPage: '4', showDate: false } },
      { id: 'sudoku-hard', name: 'Hard sudoku', group: 'Sudoku', note: 'Two hard grids, one solution each', spec: { kind: 'sudoku', title: 'Hard sudoku', accent: '#1E3A8A', font: 'Fraunces', seed: 9009, sudokuSize: '9', level: 'hard', count: 2, perPage: '2' } },
      { id: 'sudoku-first', name: 'My first sudoku', group: 'Sudoku', note: 'Six small 4 by 4 grids for beginners', spec: { kind: 'sudoku', title: 'My first sudoku', accent: '#DB2777', font: 'Fredoka', seed: 444, sudokuSize: '4', level: 'easy', count: 6, perPage: '6' } },
      { id: 'maze-pack', name: 'Maze pack', group: 'Mazes', note: 'Four mazes, each on its own page', spec: { kind: 'maze', title: 'Maze pack', accent: '#15803D', font: 'Nunito', seed: 5150, mazeSize: 'medium', count: 4, perPage: '1' } },
      { id: 'little-mazes', name: 'Little mazes', group: 'Mazes', note: 'Four small mazes on one page', spec: { kind: 'maze', title: 'Little mazes', accent: '#EA580C', font: 'Fredoka', seed: 2468, mazeSize: 'small', count: 4, perPage: '4', showDate: false } },
      { id: 'giant-maze', name: 'Giant maze', group: 'Mazes', note: 'One big maze for a long sit-down', spec: { kind: 'maze', title: 'The giant maze', accent: '#7C3AED', font: 'Lexend', seed: 8128, mazeSize: 'large', count: 1, perPage: '1' } }
    ],
    controls: function () {
      function is() { var a = [].slice.call(arguments); return function (s) { return a.indexOf(s.kind) >= 0; }; }
      return [
        { id: 'kind', type: 'select', label: 'Puzzle', group: 'Content', options: KINDS },
        { id: 'title', type: 'text', label: 'Title', group: 'Content', max: 200, placeholder: 'Animal word search' },
        { id: 'words', type: 'lines', label: 'Words', group: 'Content', max: 60, rows: 8, placeholder: 'One word on each line', help: 'One word or short phrase on each line.', when: is('wordsearch', 'scramble', 'vowels') },
        { id: 'clues', type: 'lines', label: 'Words and clues', group: 'Content', max: 40, rows: 8, placeholder: 'SATURN | The planet with rings', help: 'One on each line: the word, an upright bar, then the clue.', when: is('crossword') },
        { id: 'quote', type: 'text', label: 'Quote or message', group: 'Content', rows: 3, max: 320, when: is('cryptogram') },
        { id: 'hints', type: 'number', label: 'Letters given at the start', group: 'Content', min: 0, max: 6, step: 1, when: is('cryptogram') },
        { id: 'difficulty', type: 'select', label: 'Word directions', group: 'Content', options: [['easy', 'Across and down'], ['diagonal', 'Plus diagonals'], ['backwards', 'Plus backwards']], when: is('wordsearch') },
        { id: 'message', type: 'text', label: 'Hidden message', group: 'Content', max: 60, placeholder: 'Well done', help: 'Spelt by the first letters left over. Leave empty for none.', when: is('wordsearch') },
        { id: 'sudokuSize', type: 'select', label: 'Grid', group: 'Content', options: [['4', '4 by 4'], ['6', '6 by 6'], ['9', '9 by 9']], when: is('sudoku') },
        { id: 'level', type: 'select', label: 'Difficulty', group: 'Content', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], when: is('sudoku') },
        { id: 'mazeSize', type: 'select', label: 'Maze size', group: 'Content', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], when: is('maze') },
        { id: 'answerStyle', type: 'select', label: 'Space for the answer', group: 'Content', options: [['boxes', 'A box for each letter'], ['line', 'A line']], when: is('scramble') },
        { id: 'upper', type: 'toggle', label: 'Capital letters', group: 'Content', when: is('wordsearch', 'crossword', 'scramble', 'vowels') },
        { id: 'autoInst', type: 'toggle', label: 'Write the instruction for me', group: 'Content' },
        { id: 'instruction', type: 'text', label: 'Instruction', group: 'Content', rows: 2, max: 300, when: function (s) { return !s.autoInst; } },
        { id: 'count', type: 'number', label: 'Different puzzles', group: 'Content', min: 1, max: 12, step: 1, help: 'Each one is a new puzzle from the same settings.' },
        { id: 'seed', type: 'seed', label: 'New puzzle', group: 'Content' },
        { id: 'answers', type: 'toggle', label: 'Add answer pages at the end', group: 'Content' },
        { id: 'autoSize', type: 'toggle', label: 'Choose the grid size for me', group: 'Layout', when: is('wordsearch') },
        { id: 'size', type: 'range', label: 'Grid size', group: 'Layout', min: 8, max: 24, step: 1, unit: ' squares', when: function (s) { return s.kind === 'wordsearch' && !s.autoSize; } },
        { id: 'listPlace', type: 'select', label: 'Word list', group: 'Layout', options: [['under', 'Under the grid'], ['beside', 'Beside the grid']], when: is('wordsearch') },
        { id: 'listCols', type: 'select', label: 'List columns', group: 'Layout', options: [['auto', 'Automatic'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], when: function (s) { return s.kind === 'wordsearch' && s.listPlace === 'under'; } },
        { id: 'sorted', type: 'toggle', label: 'Sort the list from A to Z', group: 'Layout', when: is('wordsearch') },
        { id: 'listTitle', type: 'text', label: 'List heading', group: 'Layout', max: 60, placeholder: 'Words to find', when: is('wordsearch') },
        { id: 'perPage', type: 'select', label: 'Puzzles on a page', group: 'Layout', options: [['1', '1'], ['2', '2'], ['4', '4'], ['6', '6']], when: is('sudoku', 'maze') },
        { id: 'showName', type: 'toggle', label: 'Name line', group: 'Layout' },
        { id: 'showDate', type: 'toggle', label: 'Date line', group: 'Layout' },
        { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: ['#2F5BD6', '#0F766E', '#15803D', '#C2410C', '#BE123C', '#7C3AED', '#DB2777', '#16131C'] },
        { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },
        { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5']] },
        { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
      ];
    },
    clean: function (s) {
      if (FONTS.indexOf(s.font) < 0) s.font = 'Lexend';
      s.seed = M.clamp(Math.round(s.seed) || 1, 1, 999999);
      s.count = M.clamp(Math.round(s.count) || 1, 1, 12);
      s.size = M.clamp(Math.round(s.size) || 14, 8, 24);
      s.hints = M.clamp(Math.round(s.hints) || 0, 0, 6);
      return s;
    },
    title: function (s) { return tidy(s.title).slice(0, 80) || KIND[s.kind] || 'Puzzle'; },
    render: function (spec, env) {
      var C = looks(spec, env), count = env.thumb ? 1 : spec.count, pages;
      if (spec.kind === 'crossword') pages = crossAll(spec, env, C, count);
      else if (spec.kind === 'scramble' || spec.kind === 'vowels') pages = wordPages(spec, env, C, count);
      else if (spec.kind === 'cryptogram') pages = cryptoPages(spec, env, C, count);
      else if (spec.kind === 'sudoku') pages = sudokuPages(spec, env, C, env.thumb ? spec.count : count);
      else if (spec.kind === 'maze') pages = mazePages(spec, env, C, env.thumb ? spec.count : count);
      else pages = searchPages(spec, env, C, count);
      pages = [].slice.call(pages, 0, env.maxPages);
      var left = tidy(spec.title).slice(0, 70) || KIND[spec.kind] || '';
      pages.forEach(function (pg, i) {
        var f = pg.querySelector('.mp-foot');
        if (!f) return;
        f.appendChild(env.el('span', '', left));
        f.appendChild(env.el('span', '', pages.length > 1 ? 'Page ' + (i + 1) + ' of ' + pages.length : ''));
      });
      return pages;
    }
  });
})();

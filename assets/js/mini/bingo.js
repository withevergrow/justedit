/* JustEdit mini app: Bingo card maker (docs/MINIAPPS.md). Page: /bingo-card-maker/.
   A different card for every player: from a person's own words, classic numbers 1 to 75, tambola (housie) tickets 1 to 90,
   or maths sums. Plus a call sheet to tick off and cut-out calling slips.
   Every card is dealt from its own seeded random run (env.rng), so the same settings always give the same cards and the
   first page of a thumbnail matches the first page of the full set. Text is fitted once per distinct phrase, then reused
   on every card. Our own code and drawings only; nothing is loaded from anywhere. ES2018. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;

  var PT = 2.8346;                      /* points in a millimetre */
  var WHITE = '#FFFFFF';
  var FREE = {};                        /* marks the free centre square in a dealt card */
  var LETTERS = 'BINGO';

  /* family: [title weight, number weight, word weight, small print family (when the family is display only)] */
  var FONTS = {
    'Nunito': [900, 800, 700], 'Inter': [800, 700, 600], 'Fredoka': [700, 600, 500], 'Baloo 2': [800, 700, 600],
    'Quicksand': [700, 700, 600], 'Poppins': [700, 700, 400], 'Outfit': [800, 700, 500], 'Oswald': [700, 600, 500],
    'Archivo Black': [400, 400, 400, 'Inter'], 'Lilita One': [400, 400, 400, 'Inter'], 'Bitter': [800, 700, 500],
    'Fraunces': [800, 700, 500], 'Playfair Display': [800, 700, 500], 'Cormorant Garamond': [700, 700, 600],
    'Patrick Hand': [400, 400, 400], 'Mali': [700, 700, 400]
  };
  var FONT_LIST = Object.keys(FONTS);
  /* border width (mm) and how roomy the card's inner margin is */
  var STYLE = { classic: { bw: 0.8, cp: 1 }, friendly: { bw: 0.7, cp: 1.15 }, elegant: { bw: 0.3, cp: 1.5 }, classroom: { bw: 1, cp: 1 }, festive: { bw: 0.7, cp: 1 } };
  var MOTIFS = ['bunting', 'balloons', 'stars', 'snow', 'lamps', 'hearts'];
  var BRIGHT = ['#E03131', '#F76707', '#F59F00', '#2F9E44', '#0C8599', '#1971C2', '#6741D9', '#C2255C'];
  var HOW = {
    words: 'Cross off each word you hear. A full line across, down or corner to corner wins.',
    n75: 'Cover each number as it is called. Five in a line wins. Shout Bingo!',
    n90: 'Strike out each number as it is called. Play for early five, each line and full house.',
    maths: 'Work out each sum and cross off the answer. A full line across, down or corner to corner wins.'
  };

  var WORDS = ['planet', 'island', 'volcano', 'desert', 'forest', 'river', 'mountain', 'ocean', 'valley', 'jungle', 'weather', 'season', 'harvest', 'village', 'market',
    'bridge', 'castle', 'library', 'museum', 'garden', 'journey', 'compass', 'lantern', 'festival', 'orchard', 'meadow', 'thunder', 'rainbow', 'harbour', 'glacier'];
  var SIGHT = ['the', 'and', 'said', 'you', 'was', 'they', 'have', 'with', 'this', 'that', 'from', 'what', 'when', 'were', 'there', 'come', 'some', 'like', 'here', 'want',
    'went', 'look', 'play', 'little', 'down', 'out', 'going', 'because', 'where', 'very'];
  var ANIMALS = ['Lion', 'Tiger', 'Elephant', 'Monkey', 'Zebra', 'Giraffe', 'Panda', 'Camel', 'Parrot', 'Peacock', 'Rabbit', 'Horse', 'Cow', 'Goat', 'Duck', 'Frog', 'Owl', 'Fox', 'Bear', 'Deer'];
  var BODY = ['Skull', 'Spine', 'Ribs', 'Heart', 'Lungs', 'Brain', 'Liver', 'Kidney', 'Stomach', 'Muscle', 'Skeleton', 'Artery', 'Vein', 'Nerve', 'Skin', 'Tongue', 'Eardrum',
    'Retina', 'Femur', 'Pelvis', 'Joint', 'Tendon', 'Windpipe', 'Intestine', 'Bladder', 'Pupil', 'Enamel', 'Cartilage', 'Diaphragm', 'Pancreas'];
  var BABY = ['Nappies', 'Blanket', 'Bib', 'Rattle', 'Teddy bear', 'Bottle', 'Booties', 'Onesie', 'Pram toy', 'Bath towel', 'Baby book', 'Dummy', 'Socks', 'Mittens', 'Hat',
    'Sleepsuit', 'Muslin cloths', 'Photo frame', 'Night light', 'Baby wipes', 'Teether', 'Cot mobile', 'Changing mat', 'Baby lotion', 'Soft toy', 'Story book', 'Swaddle',
    'Cardigan', 'Baby shampoo', 'Gift card'];
  var BIRTHDAY = ['Cake', 'Candles', 'Balloons', 'Presents', 'Party hat', 'Musical chairs', 'Pass the parcel', 'Ice cream', 'Singing', 'Games', 'Confetti', 'Streamers', 'Juice',
    'Photo time', 'Dancing', 'Make a wish', 'Cards', 'Sweets', 'Pizza', 'Bubbles', 'Treasure hunt', 'Magic trick', 'Goody bag', 'Hide and seek'];
  var XMAS = ['Star', 'Reindeer', 'Sleigh', 'Snowman', 'Stocking', 'Candy cane', 'Holly', 'Bells', 'Angel', 'Carols', 'Wreath', 'Presents', 'Tinsel', 'Bauble', 'Chimney', 'Elf',
    'Snowflake', 'Mince pie', 'Pudding', 'Turkey', 'Cracker', 'Candle', 'Fairy lights', 'Mistletoe', 'Gingerbread', 'Santa hat', 'North Pole', 'Ribbon', 'Robin', 'Ivy'];
  var DIWALI = ['Diya', 'Rangoli', 'Lantern', 'Sparkler', 'Sweets', 'Laddoo', 'Barfi', 'Marigold', 'Lakshmi', 'Ganesha', 'Puja', 'New clothes', 'Fairy lights', 'Gifts', 'Candle',
    'Toran', 'Family', 'Fireworks', 'Dry fruits', 'Kaju katli', 'Jalebi', 'Garland', 'Prayer', 'Dhanteras', 'Bhai Dooj', 'Clean house', 'Greeting card', 'Incense'];
  var MEET = ['Has a pet', 'Plays an instrument', 'Speaks three languages', 'Was born in another city', 'Loves spicy food', 'Has the same birth month as you', 'Can whistle a tune',
    'Walks or cycles to work', 'Has met someone famous', 'Reads before bed', 'Is left-handed', 'Has run a race', 'Can cook a full meal', 'Took a train this month',
    'Likes tea more than coffee', 'Has a younger sister', 'Can ride a horse', 'Grows plants at home', 'Has seen snow', 'Knows how to swim', 'Is the eldest child', 'Wears glasses',
    'Has flown this year', 'Likes waking up early'];
  var ROAD = ['Red car', 'Tractor', 'Bridge', 'Cow', 'Petrol pump', 'Lorry', 'Bus', 'Motorbike', 'River', 'Tunnel', 'Toll gate', 'Police car', 'Train', 'Bicycle', 'Dog', 'Tea stall',
    'School', 'Temple', 'Mountain', 'Speed sign', 'Ambulance', 'Field of flowers', 'Auto rickshaw', 'Bird on a wire', 'Rest stop', 'Water tank'];
  var HINDI = ['कमल', 'घर', 'जल', 'फल', 'नल', 'पतंग', 'कलम', 'किताब', 'बादल', 'सूरज', 'चाँद', 'तारा', 'फूल', 'पेड़', 'नदी', 'पहाड़', 'गाय', 'तोता', 'मछली', 'हाथी', 'शेर', 'बंदर', 'आम', 'केला'];

  /* ---------- small helpers ---------- */
  function mm(v) { return (Math.round(v * 100) / 100) + 'mm'; }
  function half(v) { return Math.round(v * 2) / 2; }
  function norm(v, cap) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, cap || 200); }
  function int(v, d) { v = Math.round(Number(v)); return isFinite(v) ? v : d; }
  function byNumber(a, b) { return a - b; }
  /* the words a person typed: trimmed, empty lines and repeats dropped */
  function entries(list) {
    var out = [], seen = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (w) {
      w = norm(w, 120);
      if (!w) return;
      var key = w.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1; out.push(w);
    });
    return out;
  }
  function hue(c) {
    var v = M.rgb(c), r = v[0] / 255, g = v[1] / 255, b = v[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (!d) return -1;
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }
  function hueGap(a, b) { if (a < 0 || b < 0) return 90; var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  /* a colour dark enough to read as text or a thin line on white paper */
  function textOn(c) { var t = c, i = 0; while (M.contrast(t, WHITE) < 4.5 && i++ < 14) t = M.darken(t, 0.12); return t; }
  /* the two chosen colours first, then the bright ones furthest from them: one colour per column */
  function columnColours(a, b, n) {
    var out = [a, b], left = BRIGHT.slice();
    while (out.length < 5) {
      var best = 0, far = -1;
      left.forEach(function (c, i) { var d = 999; out.forEach(function (o) { d = Math.min(d, hueGap(hue(c), hue(o))); }); if (d > far) { far = d; best = i; } });
      out.push(left.splice(best, 1)[0]);
    }
    return out;
  }

  /* ---------- what is called: words, numbers or sums ---------- */
  function sums(s, rnd) {
    var by = Object.create(null), keys = [], a, b, v;
    function put(ans, text) { if (!by[ans]) { by[ans] = []; keys.push(ans); } by[ans].push(text); }
    if (s.mathsOp === 'times') {
      var from = M.clamp(int(s.tablesFrom, 2), 1, 12), to = M.clamp(int(s.tablesTo, 5), from, 12), upto = to > 10 ? 12 : 10;
      for (a = from; a <= to; a++) for (b = 1; b <= upto; b++) put(a * b, b + ' × ' + a);
    } else {
      var max = M.clamp(int(s.mathsMax, 20), 10, 100);
      if (s.mathsOp === 'sub') for (v = 0; v < max; v++) { a = v + 1 + Math.floor(rnd() * (max - v)); put(v, a + ' − ' + (a - v)); }
      else for (v = 2; v <= max; v++) { a = 1 + Math.floor(rnd() * (v - 1)); put(v, a + ' + ' + (v - a)); }
    }
    keys.sort(byNumber);
    var items = keys.map(function (ans) { return { t: String(ans), call: M.pick(by[ans], rnd), n: ans }; });
    /* a game of more than fifty calls drags: keep fifty answers, still in order on the call sheet */
    if (items.length > 50) items = M.shuffle(items, rnd).slice(0, 50).sort(function (x, y) { return x.n - y.n; });
    return items;
  }
  function makePool(s, env) {
    var out = [], i;
    if (s.kind === 'n75') { for (i = 1; i <= 75; i++) out.push({ t: String(i), call: String(i), letter: LETTERS.charAt(Math.floor((i - 1) / 15)), n: i }); return out; }
    if (s.kind === 'n90') { for (i = 1; i <= 90; i++) out.push({ t: String(i), call: String(i), n: i }); return out; }
    if (s.kind === 'maths') return sums(s, env.rng('sums'));
    return entries(s.words).map(function (w) { return { t: w, call: w }; });
  }

  /* ---------- dealing a card ---------- */
  /* A tambola (housie) ticket: three rows by nine columns, fifteen numbers, five in each row, every column used, each
     column from its own range (1 to 9, 10 to 19 ... 80 to 90) and sorted downwards. */
  function ticket(rnd) {
    var count = [1, 1, 1, 1, 1, 1, 1, 1, 1], left = 6, rows = [0, 0, 0], cells = [], c, i;
    while (left > 0) { c = Math.floor(rnd() * 9) % 9; if (count[c] < 3) { count[c]++; left--; } }
    for (i = 0; i < 27; i++) cells.push('');
    M.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], rnd).forEach(function (col) {
      /* the emptiest rows take this column's numbers, so the rows always end with five each */
      var tie = [rnd(), rnd(), rnd()];
      var use = [0, 1, 2].sort(function (x, y) { return (rows[x] - rows[y]) || (tie[x] - tie[y]); }).slice(0, count[col]).sort(byNumber);
      var lo = col === 0 ? 1 : col * 10, hi = col === 8 ? 90 : col * 10 + 9, range = [];
      for (var v = lo; v <= hi; v++) range.push(v);
      var nums = M.shuffle(range, rnd).slice(0, count[col]).sort(byNumber);
      use.forEach(function (r, j) { rows[r]++; cells[r * 9 + col] = String(nums[j]); });
    });
    return cells;
  }
  function deal(k, rnd) {
    var cells = [], i, c, r;
    if (k.ticket) return ticket(rnd);
    if (k.kind === 'n75') {
      var cols = [];
      for (c = 0; c < 5; c++) { var range = []; for (i = 1; i <= 15; i++) range.push(c * 15 + i); cols.push(M.shuffle(range, rnd)); }
      for (r = 0; r < 5; r++) for (c = 0; c < 5; c++) cells.push(String(cols[c][r]));
      if (k.free !== 'off') cells[12] = FREE;
      return cells;
    }
    var idx = [], total = k.R * k.C, centre = (total - 1) / 2, j = 0;
    for (i = 0; i < k.pool.length; i++) idx.push(i);
    idx = M.shuffle(idx, rnd).slice(0, k.squares);
    if (idx.length < k.squares) { while (idx.length < k.squares) idx.push(-1); idx = M.shuffle(idx, rnd); }
    for (i = 0; i < total; i++) {
      if (k.free !== 'off' && i === centre) cells.push(FREE);
      else { var q = idx[j++]; cells.push(q < 0 ? '' : k.pool[q].t); }
    }
    return cells;
  }

  /* ---------- everything worked out from the spec ---------- */
  function model(s, env) {
    var kind = s.kind, ticketKind = kind === 'n90', n = kind === 'n75' ? 5 : M.clamp(parseInt(s.grid, 10) || 5, 3, 5);
    var R = ticketKind ? 3 : n, C = ticketKind ? 9 : n;
    var free = !ticketKind && n % 2 === 1 ? s.free : 'off';
    var freeText = norm(s.freeText, 40);
    if (free === 'text' && !freeText) free = 'star';
    var squares = ticketKind ? 15 : R * C - (free !== 'off' ? 1 : 0);
    var pool = makePool(s, env);
    var style = STYLE[s.style] ? s.style : 'classic', motif = MOTIFS.indexOf(s.motif) >= 0 ? s.motif : 'bunting';
    var fam = FONTS[s.font] ? s.font : 'Nunito', f = FONTS[fam];
    var a = s.accent, b = s.accent2, ink = !!s.ink;
    var k = {
      kind: kind, ticket: ticketKind, R: R, C: C, free: free, freeText: freeText, squares: squares, pool: pool,
      style: style, motif: motif, ink: ink, fam: fam, weights: f, small: f[3] || fam,
      per: parseInt(s.perPage, 10) || 2, count: M.clamp(int(s.count, 8), 1, 200), cut: !!s.cutLines,
      title: norm(s.title), sub: norm(s.subtitle), name: !!s.nameLine,
      how: s.howTo ? (norm(s.howText, 300) || HOW[kind] || HOW.words) : '',
      letters: kind === 'n75', numbers: kind !== 'words',
      a: a, b: b, aOn: M.readable(a), bOn: M.readable(b), aText: textOn(a), bText: textOn(b),
      aSoft: M.lighten(a, 0.86), bSoft: M.lighten(b, 0.86), aLine: M.lighten(textOn(a), 0.35),
      cols: columnColours(a, b),
      warn: ''
    };
    if (kind === 'words' && pool.length && pool.length < squares) k.warn = 'Only ' + pool.length + (pool.length === 1 ? ' word' : ' words') + ' for ' + squares + ' squares, so some squares are left empty. Add more words or choose a smaller grid.';
    if (kind === 'maths' && pool.length < squares) k.warn = 'Only ' + pool.length + ' different answers for ' + squares + ' squares, so some squares are left empty. Choose a smaller grid or bigger numbers.';
    k.cls = 'bg-s-' + style + ' bg-k-' + kind + (ink ? ' bg-ink' : '') + (style === 'festive' ? ' bg-m-' + motif : '');
    /* the star in a free square */
    k.star = ink || style === 'elegant' ? { fill: 'none', stroke: k.aText } : style === 'classroom' ? { fill: k.cols[2] } : style === 'festive' ? { fill: k.bOn } : { fill: k.aOn };
    return k;
  }
  function vars(pg, k) {
    var st = pg.style, f = k.weights;
    st.fontFamily = '"' + k.fam + '", var(--mp-font)';
    function set(name, v) { st.setProperty('--bg-' + name, String(v)); }
    set('small', '"' + k.small + '", var(--mp-font)');
    set('wt', f[0]); set('wc', f[1]); set('wx', f[2]); set('ws', f[3] ? 500 : Math.min(f[2], 600));
    set('a', k.a); set('b', k.b); set('a-on', k.aOn); set('b-on', k.bOn); set('a-text', k.aText); set('b-text', k.bText);
    set('a-soft', k.aSoft); set('b-soft', k.bSoft); set('a-line', k.aLine);
    k.cols.forEach(function (c, i) { set('c' + i, c); set('c' + i + 's', M.lighten(c, 0.82)); set('c' + i + 'o', M.readable(c)); set('c' + i + 't', textOn(c)); });
    return pg;
  }

  /* ---------- sizes, in millimetres, without measuring ---------- */
  function geo(env, k) {
    var P = env.paper, small = Math.min(P.w, P.h) < 160, per = k.per, st = STYLE[k.style], bw = st.bw;
    var pad = small ? 8 : 10, gap = per > 1 ? (small ? 6 : 8) : 0, cols, rows;
    if (k.ticket) { if (P.landscape && per > 1) { cols = 2; rows = per / 2; } else { cols = 1; rows = per; } }
    else if (per === 1) { cols = 1; rows = 1; }
    else if (per === 2) { cols = P.landscape ? 2 : 1; rows = P.landscape ? 1 : 2; }
    else if (per === 4) { cols = 2; rows = 2; }
    else { cols = P.landscape ? 3 : 2; rows = P.landscape ? 2 : 3; }
    var warnH = k.warn ? 7 : 0;
    var sw = (P.w - 2 * pad - (cols - 1) * gap) / cols, sh = (P.h - 2 * pad - warnH - (rows - 1) * gap) / rows;
    var G = { pad: pad, gap: gap, cols: cols, rows: rows, sw: sw, sh: sh, bw: bw, warnH: warnH, xH: 0, tH: 0, sH: 0, nH: 0, lH: 0 };
    var cp, g, fixed, cw, ch;
    if (k.ticket) {
      /* a ticket is wide and low: when the slot is taller than a ticket needs, size it from its width */
      var eh = Math.min(sh, (sw / 9) * 1.05 * 3 / 0.7);
      cp = M.clamp(eh * 0.045, 1.3, 3.6) * st.cp; g = M.clamp(eh * 0.03, 0.8, 2.4);
      G.headH = M.clamp(eh * 0.17, 5.2, 13);
      G.fH = k.how ? M.clamp(eh * 0.1, 3.4, 6) : 0;
      fixed = 2 * cp + 2 * bw + G.headH + g + (G.fH ? G.fH + g : 0);
      cw = (sw - 2 * cp - 2 * bw) / 9; ch = (eh - fixed) / 3;
      if (cw > ch * 2.2) cw = ch * 2.2;
      if (ch > cw * 1.05) ch = cw * 1.05;
      G.cardW = cw * 9 + 2 * cp + 2 * bw; G.cardH = fixed + ch * 3;
      G.titleMax = half(M.clamp(G.headH * PT * 0.5, 7, 20)); G.subMax = half(M.clamp(G.headH * PT * 0.36, 6.5, 12));
      G.numPt = half(Math.min(ch * PT * 0.58, cw * PT * 0.44));
      G.smallPt = half(M.clamp(G.headH * PT * 0.34, 7, 9.5));
    } else {
      var m = Math.min(sw, sh), wide = k.kind === 'words' ? 1.7 : 1.22, tall = k.kind === 'words' ? 1.12 : 1.18;
      cp = M.clamp(m * 0.035, 1.6, 5) * st.cp; g = M.clamp(m * 0.018, 1, 3);
      G.hp = k.style === 'classic' || k.style === 'festive' ? M.clamp(m * 0.016, 0.8, 2.6) : 0;
      G.tH = k.title ? M.clamp(m * 0.105, 5.5, 20) : 0;
      G.sH = k.sub ? M.clamp(m * 0.048, 3.3, 8.5) : 0;
      if (k.title || k.sub) {
        if (k.style === 'festive' && k.motif === 'bunting') G.xH = M.clamp(m * 0.045, 3, 8);
        if (k.style === 'elegant') G.xH = M.clamp(m * 0.022, 1.6, 3.4);
        if (k.style === 'classroom') G.xH = M.clamp(m * 0.02, 1.4, 3);
      }
      G.headH = k.title || k.sub ? G.tH + G.sH + G.xH + 2 * G.hp : 0;
      G.nH = k.name ? M.clamp(m * 0.06, 5, 10) : 0;
      G.fH = k.how ? M.clamp(m * 0.075, 6.2, 9.5) : M.clamp(m * 0.035, 3.2, 5);
      fixed = 2 * cp + 2 * bw + (G.headH ? G.headH + g : 0) + (G.nH ? G.nH + g : 0) + g + G.fH;
      var eff = k.R + (k.letters ? 0.72 : 0);
      cw = (sw - 2 * cp - 2 * bw) / k.C; ch = (sh - fixed) / eff;
      if (cw > ch * wide) cw = ch * wide;
      if (ch > cw * tall) ch = cw * tall;
      G.lH = k.letters ? ch * 0.72 : 0;
      G.cardW = cw * k.C + 2 * cp + 2 * bw; G.cardH = fixed + ch * eff;
      G.titleMax = half(M.clamp(G.tH * PT * 0.8, 8, 46)); G.subMax = half(M.clamp(G.sH * PT * 0.66, 6.5, 15));
      var digits = 2; k.pool.forEach(function (it) { if (k.numbers && it.t.length > digits) digits = it.t.length; });
      G.numPt = half(Math.min(ch * PT * 0.5, cw * PT * (digits > 2 ? 0.34 : 0.44), 60));
      G.wordMax = half(M.clamp(Math.min(ch * PT * 0.42, cw * PT * 0.3), 8, 30));
      G.smallPt = half(M.clamp(m * 0.062, 7, 9.5));
      G.namePt = half(M.clamp(m * 0.075, 8, 11.5));
    }
    G.cp = cp; G.g = g; G.cw = cw; G.ch = ch;
    G.tile = k.style === 'friendly' ? M.clamp(Math.min(cw, ch) * 0.07, 0.6, 2) : 0;
    return G;
  }

  /* ---------- drawings: simple shapes only ---------- */
  function starPoints(cx, cy, r, turn) {
    var p = [];
    for (var i = 0; i < 10; i++) { var a = ((turn || 0) - 90) * Math.PI / 180 + i * Math.PI / 5, q = i % 2 ? r * 0.46 : r; p.push((Math.round((cx + q * Math.cos(a)) * 10) / 10) + ',' + (Math.round((cy + q * Math.sin(a)) * 10) / 10)); }
    return p.join(' ');
  }
  function paint(colour, outline, extra) {
    var o = outline ? { fill: 'none', stroke: colour, 'stroke-width': 2.6, 'stroke-linejoin': 'round' } : { fill: colour };
    if (extra) Object.keys(extra).forEach(function (key) { o[key] = extra[key]; });
    return o;
  }
  function starMark(env, k, size) {
    var o = k.star.fill === 'none' ? { fill: 'none', stroke: k.star.stroke, 'stroke-width': 5, 'stroke-linejoin': 'round' } : { fill: k.star.fill };
    o.points = starPoints(50, 53, 44);
    var v = env.svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, [env.svg('polygon', o)]);
    v.setAttribute('class', 'bg-star'); v.style.width = mm(size); v.style.height = mm(size);
    return v;
  }
  /* the picture at each end of a festive header, in a 100 by 100 box (the right one is the left one mirrored) */
  function deco(env, k, side, size) {
    var S = env.svg, kids = [], A = k.a, B = k.b, L = M.lighten(k.a, 0.45), out = k.ink, soft = k.aText;
    function star(x, y, r, c, t) { kids.push(S('polygon', paint(c, out, { points: starPoints(x, y, r, t) }))); }
    function heart(x, y, s, c) { kids.push(S('path', paint(c, out, { d: 'M' + x + ',' + (y + 0.36 * s) + ' C' + (x - 0.66 * s) + ',' + (y - 0.02 * s) + ' ' + (x - 0.32 * s) + ',' + (y - 0.56 * s) + ' ' + x + ',' + (y - 0.2 * s) + ' C' + (x + 0.32 * s) + ',' + (y - 0.56 * s) + ' ' + (x + 0.66 * s) + ',' + (y - 0.02 * s) + ' ' + x + ',' + (y + 0.36 * s) + ' Z' }))); }
    function balloon(x, y, r, c) {
      kids.push(S('path', { d: 'M' + x + ',' + (y + r * 1.12) + ' Q' + (x - 8) + ',' + (y + r + 26) + ' 50,97', fill: 'none', stroke: soft, 'stroke-width': 1.3 }));
      kids.push(S('ellipse', paint(c, out, { cx: x, cy: y, rx: r * 0.82, ry: r })));
      kids.push(S('polygon', paint(c, out, { points: (x - 3) + ',' + (y + r + 4) + ' ' + x + ',' + (y + r - 1) + ' ' + (x + 3) + ',' + (y + r + 4) })));
    }
    function flake(x, y, r, c, w) {
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 + Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a), bx = x + ca * r * 0.6, by = y + sa * r * 0.6;
        kids.push(S('line', { x1: x, y1: y, x2: x + ca * r, y2: y + sa * r, stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' }));
        [a + 1, a - 1].forEach(function (t) { kids.push(S('line', { x1: bx, y1: by, x2: bx + Math.cos(t) * r * 0.3, y2: by + Math.sin(t) * r * 0.3, stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' })); });
      }
    }
    function lamp(x, y, r) {
      kids.push(S('path', paint(B, out, { d: 'M' + x + ',' + (y - r * 1.45) + ' C' + (x + r * 0.5) + ',' + (y - r * 0.75) + ' ' + (x + r * 0.34) + ',' + (y - r * 0.2) + ' ' + x + ',' + (y - r * 0.2) + ' C' + (x - r * 0.34) + ',' + (y - r * 0.2) + ' ' + (x - r * 0.5) + ',' + (y - r * 0.75) + ' ' + x + ',' + (y - r * 1.45) + ' Z' })));
      kids.push(S('path', paint(A, out, { d: 'M' + (x - r) + ',' + y + ' Q' + x + ',' + (y + r * 1.25) + ' ' + (x + r) + ',' + y + ' Z' })));
    }
    function dot(x, y, r, c) { kids.push(S('circle', paint(c, out, { cx: x, cy: y, r: r }))); }
    if (k.motif === 'stars') { star(34, 40, 26, A, -8); star(74, 70, 16, B, 12); star(76, 22, 9, L, 0); dot(18, 80, 4, B); dot(52, 86, 3, L); }
    else if (k.motif === 'hearts') { heart(34, 42, 46, A); heart(74, 70, 28, B); heart(76, 24, 16, L); dot(20, 82, 3.5, B); }
    else if (k.motif === 'balloons') { balloon(30, 36, 20, A); balloon(68, 30, 18, B); balloon(50, 52, 16, L); }
    else if (k.motif === 'snow') { flake(34, 40, 26, k.aText, 3.4); flake(76, 70, 15, k.bText, 2.8); flake(78, 22, 9, k.aText, 2.2); dot(16, 82, 3, k.bText); dot(52, 88, 2.4, k.aText); }
    else if (k.motif === 'lamps') { lamp(50, 62, 30); [14, 32, 50, 68, 86].forEach(function (x, i) { dot(x, 92 - (i % 2) * 0, 3, i % 2 ? A : B); }); }
    var v = S('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, [S('g', side === 'r' ? { transform: 'translate(100 0) scale(-1 1)' } : null, kids)]);
    v.setAttribute('class', 'bg-deco'); v.style.width = mm(size); v.style.height = mm(size);
    return v;
  }
  /* a string of flags across the top of the header */
  function bunting(env, k, w, h) {
    var S = env.svg, W = Math.round(w * 10), H = Math.round(h * 10), n = Math.max(5, Math.round(w / (h * 1.25))), kids = [], cs = [k.a, k.b, M.lighten(k.a, 0.45)], step = W / n;
    function sag(x) { var t = x / W; return H * 0.1 + H * 0.3 * 4 * t * (1 - t); }
    for (var i = 0; i < n; i++) {
      var x0 = i * step + step * 0.08, x1 = (i + 1) * step - step * 0.08, xm = (x0 + x1) / 2;
      kids.push(S('polygon', paint(cs[i % 3], k.ink, { points: Math.round(x0) + ',' + Math.round(sag(x0)) + ' ' + Math.round(x1) + ',' + Math.round(sag(x1)) + ' ' + Math.round(xm) + ',' + Math.round(Math.min(H - 2, sag(xm) + H * 0.58)), 'stroke-width': 3 })));
    }
    kids.push(S('path', { d: 'M0,' + Math.round(H * 0.1) + ' Q' + Math.round(W / 2) + ',' + Math.round(H * 0.7) + ' ' + W + ',' + Math.round(H * 0.1), fill: 'none', stroke: k.aText, 'stroke-width': 3 }));
    var v = S('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, kids);
    v.setAttribute('class', 'bg-bunt'); v.style.height = mm(h);
    return v;
  }
  function ornament(env, k, h) {
    var S = env.svg, c = k.aText;
    var v = S('svg', { viewBox: '0 0 120 10', 'aria-hidden': 'true' }, [
      S('line', { x1: 0, y1: 5, x2: 50, y2: 5, stroke: c, 'stroke-width': 0.8 }), S('line', { x1: 70, y1: 5, x2: 120, y2: 5, stroke: c, 'stroke-width': 0.8 }),
      S('polygon', { points: '60,0.8 64.2,5 60,9.2 55.8,5', fill: k.ink ? 'none' : c, stroke: c, 'stroke-width': 0.8 }),
      S('circle', { cx: 52.4, cy: 5, r: 1, fill: c }), S('circle', { cx: 67.6, cy: 5, r: 1, fill: c })
    ]);
    v.setAttribute('class', 'bg-orn'); v.style.height = mm(h); v.style.width = mm(h * 12);
    return v;
  }

  /* ---------- one card, built once and copied for every player ---------- */
  function nameLine(env) { var n = env.el('div', 'bg-name'); n.appendChild(env.el('span', 'bg-nl', 'Name')); n.appendChild(env.el('i', 'bg-rule')); return n; }
  function shell(env, k, G) {
    var el = env.el, card = el('div', 'bg-card' + (k.ticket ? ' bg-ticket' : '') + (k.letters ? ' bg-has-letters' : '')), T = { card: card };
    var cs = card.style, r, c, i;
    cs.width = mm(G.cardW); cs.height = mm(G.cardH); cs.padding = mm(G.cp);
    cs.setProperty('--bg-lh', mm(G.lH * 0.9)); cs.setProperty('--bg-tile', mm(G.tile)); cs.setProperty('--bg-g', mm(G.g));
    if (k.style === 'elegant') card.appendChild(el('div', 'bg-frame'));
    var head = null;
    if (k.ticket) {
      head = el('div', 'bg-head'); head.style.height = mm(G.headH);
      if (k.style === 'festive' && k.motif !== 'bunting') head.appendChild(deco(env, k, 'l', G.headH * 0.86));
      if (k.title) { T.title = el('div', 'bg-title', k.title); head.appendChild(T.title); }
      if (k.sub) { T.sub = el('div', 'bg-sub', k.sub); head.appendChild(T.sub); }
      if (k.name) head.appendChild(nameLine(env));
      T.no = el('div', 'bg-no', 'Ticket 1'); head.appendChild(T.no);
      head.style.fontSize = G.smallPt + 'pt';
      card.appendChild(head);
    } else if (G.headH) {
      head = el('div', 'bg-head'); head.style.height = mm(G.headH); head.style.padding = mm(G.hp);
      var festive = k.style === 'festive', side = G.tH + G.sH;
      if (festive && k.motif === 'bunting') head.appendChild(bunting(env, k, G.cardW - 2 * G.cp - 2 * G.bw - 2 * G.hp, G.xH));
      var row = el('div', 'bg-hrow'), text = el('div', 'bg-htext');
      if (festive && k.motif !== 'bunting') row.appendChild(deco(env, k, 'l', side));
      if (k.title) { T.title = el('div', 'bg-title', k.title); T.title.style.height = mm(G.tH); text.appendChild(T.title); }
      if (k.sub) { T.sub = el('div', 'bg-sub', k.sub); T.sub.style.height = mm(G.sH); text.appendChild(T.sub); }
      row.appendChild(text);
      if (festive && k.motif !== 'bunting') row.appendChild(deco(env, k, 'r', side));
      head.appendChild(row);
      if (k.style === 'elegant') { var o = el('div', 'bg-ornrow'); o.style.height = mm(G.xH); o.appendChild(ornament(env, k, G.xH * 0.8)); head.appendChild(o); }
      if (k.style === 'classroom') { var stripe = el('div', 'bg-stripe'); stripe.style.height = mm(G.xH * 0.6); stripe.style.marginTop = mm(G.xH * 0.4); for (i = 0; i < 5; i++) stripe.appendChild(el('i', 'bg-c' + i)); head.appendChild(stripe); }
      card.appendChild(head);
    }
    if (!k.ticket && k.name) { var nm = nameLine(env); nm.style.height = mm(G.nH); nm.style.fontSize = G.namePt + 'pt'; card.appendChild(nm); }
    if (k.letters) {
      var letters = el('div', 'bg-letters'); letters.style.height = mm(G.lH); letters.style.fontSize = half(G.lH * PT * 0.68) + 'pt';
      for (c = 0; c < 5; c++) { var lt = el('div', 'bg-letter bg-c' + c + (c % 2 ? ' bg-alt' : '')); lt.appendChild(el('span', '', LETTERS.charAt(c))); letters.appendChild(lt); }
      card.appendChild(letters);
    }
    var grid = el('div', 'bg-grid');
    grid.style.gridTemplateColumns = 'repeat(' + k.C + ', minmax(0, 1fr))'; grid.style.gridTemplateRows = 'repeat(' + k.R + ', minmax(0, 1fr))';
    grid.style.fontSize = G.numPt + 'pt';
    var centre = (k.R * k.C - 1) / 2;
    for (r = 0; r < k.R; r++) for (c = 0; c < k.C; c++) {
      var cell = el('div', 'bg-cell bg-c' + (c % 5) + (!k.ticket && (r + c) % 2 ? ' bg-alt' : ''));
      if (k.free !== 'off' && r * k.C + c === centre) {
        cell.className += ' bg-free';
        if (k.free === 'star') cell.appendChild(starMark(env, k, Math.min(G.cw, G.ch) * 0.56));
        else { T.free = el('span', 'bg-t bg-ft', k.freeText); cell.appendChild(T.free); }
      } else cell.appendChild(el('span', k.numbers ? 'bg-t bg-n' : 'bg-t'));
      grid.appendChild(cell);
    }
    card.appendChild(grid); T.grid = grid;
    if (!k.ticket || k.how) {
      var foot = el('div', 'bg-foot'); foot.style.height = mm(G.fH); foot.style.fontSize = G.smallPt + 'pt';
      if (k.how) { T.how = el('div', 'bg-how', k.how); foot.appendChild(T.how); }
      if (!k.ticket) { T.no = el('div', 'bg-no', 'Card 1'); foot.appendChild(T.no); }
      card.appendChild(foot);
    }
    return T;
  }
  function fill(T, k, cells, index, fits) {
    var card = T.card.cloneNode(true), grid = card.querySelector('.bg-grid').children, no = card.querySelector('.bg-no');
    if (no) no.textContent = (k.ticket ? 'Ticket ' : 'Card ') + (index + 1);
    for (var i = 0; i < cells.length; i++) {
      var v = cells[i], t;
      if (v === FREE) continue;
      if (v === '') { if (k.ticket) grid[i].className += ' bg-blank'; continue; }
      t = grid[i].firstChild; t.textContent = v;
      if (fits) { var f = fits[v]; if (f) { t.style.fontSize = f.s + 'pt'; if (f.brk) t.className += ' bg-brk'; } }
    }
    return card;
  }

  /* ---------- fitting text: once per distinct phrase, a few layouts for the whole list ---------- */
  /* fitBatch(host, texts, w, h, unit, maxPt, minPt, cls) → { text: { s: size in pt, brk: break inside words } }.
     Every phrase gets its own box of the square's size; each pass sets all the sizes, then reads all the boxes. */
  function fitBatch(host, texts, w, h, unit, maxPt, minPt, cls) {
    var out = Object.create(null);
    if (!texts.length) return out;
    var box = M.el('div', 'bg-mbox'), nodes = [], res = [];
    texts.forEach(function (t) { var n = M.el('div', 'bg-m' + (cls ? ' ' + cls : ''), t); n.style.width = w + unit; n.style.height = h + unit; box.appendChild(n); nodes.push(n); res.push({ s: minPt, brk: false }); });
    host.appendChild(box);
    function pass(idx, sizes) { idx.forEach(function (i, j) { nodes[i].style.fontSize = sizes[j] + 'pt'; }); return idx.map(function (i) { return M.over(nodes[i]); }); }
    /* the largest half-point size from lo to hi that fits; returns the ones that do not fit even at lo */
    function search(idx, lo, hi) {
      var fail = [], live = [], L = {}, H = {}, o = pass(idx, idx.map(function () { return hi; })), rest = [];
      idx.forEach(function (i, j) { if (o[j]) rest.push(i); else res[i].s = hi; });
      o = pass(rest, rest.map(function () { return lo; }));
      rest.forEach(function (i, j) { if (o[j]) fail.push(i); else { live.push(i); L[i] = lo; H[i] = hi; res[i].s = lo; } });
      for (var it = 0; it < 9 && live.length; it++) {
        live = live.filter(function (i) { return H[i] - L[i] > 0.5; });
        var mids = live.map(function (i) { return Math.round(L[i] + H[i]) / 2; });
        o = pass(live, mids);
        live.forEach(function (i, j) { if (o[j]) H[i] = mids[j]; else { L[i] = mids[j]; res[i].s = mids[j]; } });
      }
      return fail;
    }
    var hard = search(texts.map(function (t, i) { return i; }), minPt, maxPt);
    if (hard.length) {
      /* a word too long for the square even at the smallest size: let it break, then go a little smaller still */
      hard.forEach(function (i) { nodes[i].className += ' bg-brk'; res[i].brk = true; });
      var floor = Math.min(5, minPt);
      search(hard, floor, minPt).forEach(function (i) { res[i].s = floor; });
    }
    host.removeChild(box);
    texts.forEach(function (t, i) { out[t] = res[i]; });
    return out;
  }
  /* most phrases share one size, so a card reads evenly; only the long ones go smaller */
  function even(fits, texts) {
    if (texts.length < 2) return fits;
    var sizes = texts.map(function (t) { return fits[t].s; }).sort(byNumber), cap = sizes[Math.floor((sizes.length - 1) * 0.3)];
    texts.forEach(function (t) { if (fits[t].s > cap) fits[t].s = cap; });
    return fits;
  }

  /* ---------- a page of cards ---------- */
  function sheetPage(env, k, G, first) {
    var pg = vars(env.page({ pad: G.pad, cls: k.cls, label: 'Bingo cards' }), k), sheet = env.el('div', 'bg-sheet'), slots = [], i;
    sheet.style.gridTemplateColumns = 'repeat(' + G.cols + ', minmax(0, 1fr))'; sheet.style.gridTemplateRows = 'repeat(' + G.rows + ', minmax(0, 1fr))';
    sheet.style.gap = mm(G.gap);
    for (i = 0; i < G.cols * G.rows; i++) { var slot = env.el('div', 'bg-slot'); sheet.appendChild(slot); slots.push(slot); }
    if (k.cut) {
      for (i = 1; i < G.cols; i++) { var v = env.el('i', 'bg-cut bg-cut-v'); v.style.left = mm(i * (G.sw + G.gap) - G.gap / 2); sheet.appendChild(v); }
      for (i = 1; i < G.rows; i++) { var h = env.el('i', 'bg-cut bg-cut-h'); h.style.top = mm(i * (G.sh + G.gap) - G.gap / 2); sheet.appendChild(h); }
    }
    pg.appendChild(sheet);
    if (G.warnH) pg.appendChild(env.el('div', 'bg-warn', first ? k.warn : ''));
    return { page: pg, slots: slots };
  }

  /* ---------- the call sheet and the calling slips ---------- */
  function callPages(env, k, s, room) {
    var el = env.el, P = env.paper, small = Math.min(P.w, P.h) < 160, pad = small ? 9 : 12, out = [];
    var iw = P.w - 2 * pad, headH = 20, bodyH = P.h - 2 * pad - headH - 4;
    var numbers = k.kind === 'n75' || k.kind === 'n90';
    function start(label, note) {
      var pg = vars(env.page({ pad: pad, cls: k.cls + ' bg-call', label: label }), k), head = el('div', 'bg-chead'), top = el('div', 'bg-ctop');
      top.appendChild(el('span', 'bg-clabel', label));
      if (k.title) top.appendChild(el('span', 'bg-cset', k.title));
      head.appendChild(top); head.appendChild(el('div', 'bg-cnote', note));
      pg.appendChild(head);
      return pg;
    }
    function board() {
      var pg = start('Call sheet', 'Cross off each number as you call it. Keep this page to check the winning card.');
      var body = el('div', 'bg-cbody'), b = el('div', 'bg-board'), rh, i, c;
      if (k.kind === 'n75') {
        rh = Math.min(bodyH / 16.3, 15);
        b.style.height = mm(rh * 16.3); b.style.gridTemplateColumns = 'repeat(5, minmax(0, 1fr))'; b.style.gridTemplateRows = '1.3fr repeat(15, minmax(0, 1fr))';
        for (c = 0; c < 5; c++) b.appendChild(el('div', 'bg-bc bg-bh', LETTERS.charAt(c)));
        for (i = 0; i < 15; i++) for (c = 0; c < 5; c++) b.appendChild(el('div', 'bg-bc', c * 15 + i + 1));
      } else {
        rh = Math.min(bodyH / 9, iw / 10 * 0.95, 26);
        b.style.height = mm(rh * 9); b.style.gridTemplateColumns = 'repeat(10, minmax(0, 1fr))'; b.style.gridTemplateRows = 'repeat(9, minmax(0, 1fr))';
        for (i = 1; i <= 90; i++) b.appendChild(el('div', 'bg-bc', i));
      }
      b.style.fontSize = half(Math.min(rh * PT * 0.56, 24)) + 'pt';
      body.appendChild(b); pg.appendChild(body);
      return [pg];
    }
    function list() {
      var maths = k.kind === 'maths', longest = 0;
      k.pool.forEach(function (it) { longest = Math.max(longest, it.call.length + (maths ? it.t.length + 3 : 0)); });
      var ncol = M.clamp(Math.floor(iw / (Math.min(longest, 44) * 1.9 + 14)), 1, 4), cur = null;
      var blocks = k.pool.map(function (it) {
        var li = el('div', 'bg-li'), t = el('span', 'bg-lt', maths ? it.call + ' = ' : it.call);
        li.appendChild(el('i', 'bg-tick'));
        if (maths) t.appendChild(el('b', 'bg-ans', it.t));
        li.appendChild(t);
        return li;
      });
      var note = maths ? 'Read out each sum and tick it. The answer is the square to cross off.' : 'Tick each one as you call it. Keep this page to check the winning card.';
      return env.flow({ blocks: blocks, max: room * ncol, make: function (n) {
        if (n % ncol === 0) {
          var pg = start('Call sheet', note), cols = el('div', 'bg-cols');
          pg.appendChild(cols);
          cur = { page: pg, bodies: [] };
          for (var c = 0; c < ncol; c++) cur.bodies.push(env.body(cols, 'bg-col'));
        }
        return { page: cur.page, body: cur.bodies[n % ncol] };
      } });
    }
    function slips() {
      var pages = [], longest = 0, cols, rows, i;
      k.pool.forEach(function (it) { longest = Math.max(longest, it.call.length); });
      if (numbers) { cols = P.landscape ? 10 : 6; rows = Math.ceil(k.pool.length / cols); }
      else if (k.kind === 'maths') { cols = small ? 3 : 4; if (P.landscape) cols += 1; rows = Math.max(1, Math.floor(bodyH / 17)); }
      else { cols = Math.max(2, Math.round(iw / (longest > 24 ? 62 : 46))); rows = Math.max(1, Math.floor(bodyH / (longest > 24 ? 21 : 17))); }
      var sw = iw / cols, sh = Math.min(bodyH / rows, numbers ? 22 : 30), per = cols * rows;
      var fits = null, numPt = half(Math.min(sh * PT * 0.5, sw * PT * (k.kind === 'maths' ? 0.2 : 0.3), 24));
      for (var p = 0; p * per < k.pool.length && pages.length < room; p++) {
        var pg = start('Calling slips', 'Cut along the dotted lines, fold each slip and draw them from a bowl one at a time.');
        var grid = el('div', 'bg-slips');
        grid.style.height = mm(sh * rows); grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))'; grid.style.gridTemplateRows = 'repeat(' + rows + ', minmax(0, 1fr))';
        grid.style.fontSize = numPt + 'pt';
        if (k.kind === 'words' && !fits) {
          env.mount(pg);
          fits = even(fitBatch(pg, k.pool.map(function (it) { return it.call; }), half(sw - 3.6), half(sh - 3), 'mm', half(Math.min(16, sh * PT * 0.4)), 7, ''), k.pool.map(function (it) { return it.call; }));
        }
        for (i = p * per; i < Math.min(k.pool.length, (p + 1) * per); i++) {
          var it = k.pool[i], j = i - p * per, slip = el('div', 'bg-slip' + (j % cols === 0 ? ' bg-l' : '') + (j < cols ? ' bg-tp' : ''));
          if (it.letter) slip.appendChild(el('span', 'bg-sl', it.letter));
          var t = el('span', k.kind === 'words' ? 'bg-t' : 'bg-t bg-n', it.call);
          if (fits && fits[it.call]) { t.style.fontSize = fits[it.call].s + 'pt'; if (fits[it.call].brk) t.className += ' bg-brk'; }
          slip.appendChild(t); grid.appendChild(slip);
        }
        var body = el('div', 'bg-cbody'); body.appendChild(grid); pg.appendChild(body);
        pages.push(pg);
      }
      return pages;
    }
    if (s.callSheet) out = numbers ? board() : list();
    out = out.slice(0, room);
    room -= out.length;
    if (s.slips && room > 0) out = out.concat(slips());
    return out;
  }

  /* ---------- render ---------- */
  function render(s, env) {
    var k = model(s, env), G = geo(env, k), maxPages = env.maxPages || 200, pages = [], cards = [], seen = Object.create(null), i, a;
    var cardPages = env.thumb ? 1 : Math.min(Math.ceil(k.count / k.per), maxPages), n = Math.min(k.count, cardPages * k.per), spent = false;
    /* every card from its own run of random numbers; one that matches an earlier card is dealt again */
    for (i = 0; i < n; i++) {
      var cells = null, sig = '';
      for (a = 0; a < (spent ? 1 : 40); a++) {
        cells = deal(k, env.rng('card ' + i + ' try ' + a));
        sig = cells.map(function (v) { return v === FREE ? '*' : v; }).join('|');
        if (!seen[sig]) break;
      }
      if (seen[sig]) spent = true;                  /* no new arrangement is left (a blank grid, or one word) */
      seen[sig] = 1; cards.push(cells);
    }
    /* measure once, on one real card */
    var T = shell(env, k, G), probe = sheetPage(env, k, G, true), fits = null;
    probe.slots[0].appendChild(T.card);
    env.mount(probe.page);
    if (T.title) { T.title.className += ' bg-fit'; env.fit(T.title, G.titleMax, 6.5); T.title.className = 'bg-title'; }
    if (T.sub) env.fit(T.sub, G.subMax, 6.5);
    if (T.how) env.fit(T.how, Math.min(9, half(G.fH * PT * 0.7)), 7);
    var sample = null;
    for (i = 0; i < T.grid.children.length && !sample; i++) if (T.grid.children[i].className.indexOf('bg-free') < 0) sample = T.grid.children[i];
    var st = getComputedStyle(sample), bw = sample.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - 0.5, bh = sample.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom) - 0.5;
    if (k.kind === 'words' && k.pool.length) {
      var texts = k.pool.map(function (it) { return it.t; });
      fits = even(fitBatch(probe.page, texts, bw, bh, 'px', G.wordMax, 7, ''), texts);
    }
    if (T.free) { var ff = fitBatch(probe.page, [k.freeText], bw, bh, 'px', half(Math.min(G.numPt * 0.62, 26)), 6, 'bg-ft')[k.freeText]; T.free.style.fontSize = ff.s + 'pt'; if (ff.brk) T.free.className += ' bg-brk'; }
    if (probe.page.parentNode) probe.page.parentNode.removeChild(probe.page);
    T.card.parentNode.removeChild(T.card);

    for (var p = 0; p < cardPages; p++) {
      var sp = sheetPage(env, k, G, p === 0);
      for (i = 0; i < k.per && p * k.per + i < n; i++) sp.slots[i].appendChild(fill(T, k, cards[p * k.per + i], p * k.per + i, fits));
      pages.push(sp.page);
    }
    if (!env.thumb && (s.callSheet || s.slips) && k.pool.length && pages.length < maxPages) pages = pages.concat(callPages(env, k, s, maxPages - pages.length));
    return pages;
  }

  /* ---------- the definition ---------- */
  function isGrid(x) { return x.kind === 'words' || x.kind === 'maths'; }
  function hasCentre(x) { return x.kind === 'n75' || (isGrid(x) && x.grid !== '4'); }

  M.define({
    id: 'bingo',
    css: 'assets/css/mini/bingo.css',
    maxPages: 200,
    defaults: {
      paper: 'a4', orientation: 'landscape', accent: '#1971C2', accent2: '#F08C00', font: 'Nunito', seed: 2027,
      kind: 'words', title: 'Class 4 word bingo', subtitle: 'Geography words, term 2', words: WORDS,
      mathsOp: 'add', mathsMax: 20, tablesFrom: 2, tablesTo: 5,
      nameLine: true, howTo: true, howText: '',
      grid: '5', free: 'star', freeText: 'FREE', count: 8, perPage: '2', cutLines: true, callSheet: true, slips: true,
      style: 'classroom', motif: 'bunting', ink: false
    },
    shapes: { words: '' },
    fonts: function (s) {
      var fam = FONTS[s.font] ? s.font : 'Nunito', f = FONTS[fam], out = [], seen = {};
      [[fam, f[0]], [fam, f[1]], [fam, f[2]], [f[3] || fam, f[3] ? 500 : Math.min(f[2], 600)]].forEach(function (x) { var key = x.join('|'); if (!seen[key]) { seen[key] = 1; out.push(x); } });
      return out;
    },
    clean: function (s) {
      if (!FONTS[s.font]) s.font = 'Nunito';
      s.count = Math.round(s.count); s.mathsMax = Math.round(s.mathsMax);
      s.tablesFrom = Math.round(s.tablesFrom); s.tablesTo = Math.round(s.tablesTo);
      if (s.tablesTo < s.tablesFrom) s.tablesTo = s.tablesFrom;
      return s;
    },
    title: function (s) { return norm(s.title, 80) || (s.kind === 'n90' ? 'Tambola tickets' : 'Bingo cards'); },
    templates: [
      { id: 'word-bingo', name: 'Classroom word bingo', group: 'School', note: 'Your own words, two cards a page', spec: {} },
      { id: 'classic-75', name: 'Classic 75 ball', group: 'Numbers', note: 'B I N G O columns with a free centre',
        spec: { kind: 'n75', title: 'Friday night bingo', subtitle: 'Maple Court social club', orientation: 'portrait', perPage: '4', count: 12, style: 'classic', accent: '#D62828', accent2: '#1D3557', font: 'Archivo Black', free: 'text', freeText: 'FREE', nameLine: false, howTo: false } },
      { id: 'tambola', name: 'Tambola tickets', group: 'Numbers', note: 'Housie tickets, six to a page',
        spec: { kind: 'n90', title: 'Diwali tambola night', subtitle: 'Green Park residents', orientation: 'portrait', perPage: '6', count: 12, style: 'classic', accent: '#6741D9', accent2: '#F59F00', font: 'Poppins', nameLine: true, howTo: false } },
      { id: 'sight-words', name: 'Sight words', group: 'School', note: 'Four by four, four cards a page',
        spec: { title: 'Sight word bingo', subtitle: 'Reception, set 3', words: SIGHT, grid: '4', orientation: 'portrait', perPage: '4', count: 12, style: 'friendly', accent: '#0C8599', accent2: '#F76707', font: 'Fredoka', howTo: false } },
      { id: 'times-tables', name: 'Times tables bingo', group: 'School', note: 'Answers on the cards, sums on the call sheet',
        spec: { kind: 'maths', mathsOp: 'times', tablesFrom: 2, tablesTo: 6, title: 'Times tables bingo', subtitle: 'Tables 2 to 6', grid: '5', free: 'star', count: 10, style: 'friendly', accent: '#6741D9', accent2: '#F59F00', font: 'Baloo 2' } },
      { id: 'addition-20', name: 'Addition to 20', group: 'School', note: 'Sixteen answers on each card',
        spec: { kind: 'maths', mathsOp: 'add', mathsMax: 20, title: 'Addition bingo', subtitle: 'Sums to 20', grid: '4', orientation: 'portrait', perPage: '2', count: 8, style: 'classroom', accent: '#2F9E44', accent2: '#F76707', font: 'Nunito' } },
      { id: 'animals', name: 'Animal bingo', group: 'School', note: 'Small cards for little hands, six a page',
        spec: { title: 'Animal bingo', subtitle: '', words: ANIMALS, grid: '3', free: 'off', orientation: 'portrait', perPage: '6', count: 12, style: 'friendly', accent: '#2F9E44', accent2: '#F59F00', font: 'Fredoka', nameLine: false, howTo: false } },
      { id: 'human-body', name: 'Human body words', group: 'School', note: 'One large card a page, fine lines',
        spec: { title: 'The human body', subtitle: 'Science vocabulary, class 6', words: BODY, grid: '5', free: 'star', orientation: 'portrait', perPage: '1', count: 6, style: 'elegant', accent: '#0B7285', accent2: '#E8590C', font: 'Fraunces' } },
      { id: 'hindi-words', name: 'Hindi word bingo', group: 'School', note: 'Works in any script',
        spec: { title: 'हिंदी शब्द बिंगो', subtitle: 'कक्षा 2', words: HINDI, grid: '4', count: 8, style: 'classroom', accent: '#E8590C', accent2: '#1971C2', font: 'Baloo 2', howText: 'जो शब्द सुनो, उसे काटो। पूरी पंक्ति कटे तो बोलो बिंगो!' } },
      { id: 'baby-shower', name: 'Baby shower bingo', group: 'Parties', note: 'Cross off the gifts as they are opened',
        spec: { title: 'Baby shower bingo', subtitle: 'For Meera and Arjun', words: BABY, grid: '5', free: 'text', freeText: 'Baby', count: 10, style: 'festive', motif: 'hearts', accent: '#E64980', accent2: '#4DABF7', font: 'Quicksand', howText: 'Cross off each gift as it is opened. Five in a row wins a prize.' } },
      { id: 'birthday', name: 'Birthday party bingo', group: 'Parties', note: 'Balloons and party games',
        spec: { title: 'Birthday bingo', subtitle: 'Kabir turns seven', words: BIRTHDAY, grid: '4', orientation: 'portrait', perPage: '2', count: 10, style: 'festive', motif: 'balloons', accent: '#F03E3E', accent2: '#FAB005', font: 'Baloo 2', nameLine: false, howText: 'Cross off each thing as it happens at the party. Four in a row wins.' } },
      { id: 'ice-breaker', name: 'Find someone who', group: 'Parties', note: 'An ice-breaker for a class or a team',
        spec: { title: 'Find someone who', subtitle: 'Getting to know each other', words: MEET, grid: '4', orientation: 'portrait', perPage: '1', count: 20, style: 'classic', ink: true, accent: '#364FC7', accent2: '#364FC7', font: 'Inter', callSheet: false, slips: false, howText: 'Find a person who matches each square and write their name in it. One name per square. A full row wins.' } },
      { id: 'christmas', name: 'Christmas bingo', group: 'Festivals', note: 'Snowflakes, four cards a page',
        spec: { title: 'Christmas bingo', subtitle: '', words: XMAS, grid: '5', free: 'star', orientation: 'portrait', perPage: '4', count: 12, style: 'festive', motif: 'snow', accent: '#C92A2A', accent2: '#2B8A3E', font: 'Bitter', nameLine: false, howTo: false } },
      { id: 'diwali', name: 'Diwali bingo', group: 'Festivals', note: 'Lamps and festival words',
        spec: { title: 'Diwali bingo', subtitle: 'Festival of lights', words: DIWALI, grid: '5', free: 'star', count: 10, style: 'festive', motif: 'lamps', accent: '#C2255C', accent2: '#F59F00', font: 'Baloo 2', nameLine: false } },
      { id: 'road-trip', name: 'Road trip bingo', group: 'Family', note: 'Spot it from the car window',
        spec: { title: 'Road trip bingo', subtitle: 'Spot it and cross it off', words: ROAD, grid: '4', count: 4, style: 'classic', accent: '#2B8A3E', accent2: '#FAB005', font: 'Oswald', callSheet: false, slips: false, howText: 'Cross off each thing you spot from the window. Four in a row wins.' } },
      { id: 'blank-grid', name: 'Blank grid', group: 'School', note: 'Empty squares to fill in by hand',
        spec: { title: 'Bingo', subtitle: 'Write one word in each square', words: [], grid: '5', free: 'off', orientation: 'portrait', perPage: '2', count: 2, style: 'classic', ink: true, accent: '#16131C', accent2: '#16131C', font: 'Inter', howTo: false, callSheet: false, slips: false } }
    ],
    controls: function () {
      return [
        { id: 'kind', type: 'select', label: 'What goes on the cards', group: 'Content', options: [['words', 'Your own words'], ['n75', 'Numbers 1 to 75'], ['n90', 'Tambola tickets, 1 to 90'], ['maths', 'Maths sums']] },
        { id: 'title', type: 'text', label: 'Title', group: 'Content', max: 80, placeholder: 'Class 4 word bingo' },
        { id: 'subtitle', type: 'text', label: 'Line under the title', group: 'Content', max: 80, placeholder: 'Leave empty for none' },
        { id: 'words', type: 'lines', label: 'Words or phrases', group: 'Content', max: 400, rows: 9, placeholder: 'One word or phrase on each line', help: 'One on each line. Every card gets a different mix.', when: function (x) { return x.kind === 'words'; } },
        { id: 'mathsOp', type: 'select', label: 'Kind of sums', group: 'Content', options: [['add', 'Adding'], ['sub', 'Taking away'], ['times', 'Times tables']], help: 'The answers go on the cards. The sums go on the call sheet.', when: function (x) { return x.kind === 'maths'; } },
        { id: 'mathsMax', type: 'number', label: 'Biggest number', group: 'Content', min: 10, max: 100, step: 5, when: function (x) { return x.kind === 'maths' && x.mathsOp !== 'times'; } },
        { id: 'tablesFrom', type: 'number', label: 'Tables from', group: 'Content', min: 1, max: 12, step: 1, when: function (x) { return x.kind === 'maths' && x.mathsOp === 'times'; } },
        { id: 'tablesTo', type: 'number', label: 'Tables up to', group: 'Content', min: 1, max: 12, step: 1, when: function (x) { return x.kind === 'maths' && x.mathsOp === 'times'; } },
        { id: 'nameLine', type: 'toggle', label: 'Name line on each card', group: 'Content' },
        { id: 'howTo', type: 'toggle', label: 'How to play line', group: 'Content' },
        { id: 'howText', type: 'text', label: 'How to play', group: 'Content', rows: 2, max: 200, placeholder: 'Leave empty to use our line', when: function (x) { return x.howTo; } },
        { id: 'grid', type: 'select', label: 'Squares on a card', group: 'Layout', options: [['3', '3 by 3'], ['4', '4 by 4'], ['5', '5 by 5']], when: isGrid },
        { id: 'free', type: 'select', label: 'Free centre square', group: 'Layout', options: [['off', 'None'], ['text', 'Words'], ['star', 'A star']], when: hasCentre },
        { id: 'freeText', type: 'text', label: 'Words in the free square', group: 'Layout', max: 24, placeholder: 'FREE', when: function (x) { return hasCentre(x) && x.free === 'text'; } },
        { id: 'count', type: 'number', label: 'How many cards', group: 'Layout', min: 1, max: 200, step: 1, help: 'One for each player. No two are the same.' },
        { id: 'perPage', type: 'select', label: 'Cards on a page', group: 'Layout', options: [['1', '1'], ['2', '2'], ['4', '4'], ['6', '6']] },
        { id: 'cutLines', type: 'toggle', label: 'Dotted cutting lines', group: 'Layout', when: function (x) { return x.perPage !== '1'; } },
        { id: 'callSheet', type: 'toggle', label: 'Call sheet to tick off', group: 'Layout' },
        { id: 'slips', type: 'toggle', label: 'Cut-out calling slips', group: 'Layout' },
        { id: 'seed', type: 'seed', label: 'Deal new cards', group: 'Layout' },
        { id: 'style', type: 'select', label: 'Style', group: 'Look', options: [['classic', 'Classic bold'], ['friendly', 'Rounded and friendly'], ['elegant', 'Fine lines'], ['classroom', 'Bright classroom'], ['festive', 'Festive']] },
        { id: 'motif', type: 'select', label: 'Decoration', group: 'Look', options: [['bunting', 'Bunting'], ['balloons', 'Balloons'], ['stars', 'Stars'], ['snow', 'Snowflakes'], ['lamps', 'Lamps'], ['hearts', 'Hearts']], when: function (x) { return x.style === 'festive'; } },
        { id: 'ink', type: 'toggle', label: 'Save ink (outlines only)', group: 'Look' },
        { id: 'accent', type: 'color', label: 'Main colour', group: 'Look', options: ['#D62828', '#E64980', '#C2255C', '#6741D9', '#1971C2', '#0C8599', '#2F9E44', '#E8590C', '#16131C'] },
        { id: 'accent2', type: 'color', label: 'Second colour', group: 'Look', options: ['#F59F00', '#F76707', '#4DABF7', '#2B8A3E', '#1D3557', '#E64980', '#6741D9', '#16131C'] },
        { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONT_LIST },
        { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5']] },
        { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
      ];
    },
    render: render
  });
})();

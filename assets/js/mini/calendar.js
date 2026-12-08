/* JustEdit mini app: Calendar maker (docs/MINIAPPS.md). Page: /calendar-maker/.
   Seven kinds of printable calendar from one set of settings: a month to a page, a photo calendar, a year at a glance,
   a month with notes, three months to a page, a planner page and a one-line-a-day list for rosters.
   Every size is worked out from the paper in millimetres, so nothing is measured except the fit of the big heading.
   No clock is read: the year is a setting. No holiday lists are shipped: people type their own dates. ES2018. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;

  var PT = 72 / 25.4;                                  /* points in a millimetre */
  var WHITE = '#FFFFFF';
  var LANGS = [['en', 'English'], ['hi', 'हिन्दी (Hindi)'], ['mr', 'मराठी (Marathi)'], ['bn', 'বাংলা (Bengali)'], ['ta', 'தமிழ் (Tamil)'],
    ['te', 'తెలుగు (Telugu)'], ['gu', 'ગુજરાતી (Gujarati)'], ['ar', 'العربية (Arabic)'], ['es', 'Español (Spanish)'], ['fr', 'Français (French)'],
    ['de', 'Deutsch (German)'], ['pt', 'Português (Portuguese)'], ['id', 'Bahasa Indonesia']];
  var LATIN = { en: 1, es: 1, fr: 1, de: 1, pt: 1, id: 1 };
  var LANG_FONT = { hi: 'Noto Sans Devanagari', mr: 'Noto Sans Devanagari', bn: 'Noto Sans Bengali', ta: 'Noto Sans Tamil', te: 'Noto Sans Telugu', gu: 'Noto Sans Gujarati', ar: 'Noto Sans Arabic' };
  var SCRIPTS = [[/[\u0900-\u097F]/, 'Noto Sans Devanagari'], [/[\u0980-\u09FF]/, 'Noto Sans Bengali'], [/[\u0A80-\u0AFF]/, 'Noto Sans Gujarati'],
    [/[\u0B80-\u0BFF]/, 'Noto Sans Tamil'], [/[\u0C00-\u0C7F]/, 'Noto Sans Telugu'], [/[\u0600-\u06FF]/, 'Noto Sans Arabic']];
  var FONTS = ['Inter', 'Poppins', 'Outfit', 'Montserrat', 'Nunito', 'Jost', 'Oswald', 'Fraunces', 'Playfair Display', 'Lora', 'Roboto Slab', 'Fredoka', 'Baloo 2', 'Caveat'];
  var WEEK_START = { sun: 0, mon: 1, sat: 6 };
  var WEEKEND = { satsun: [6, 0], sun: [0], frisat: [5, 6] };
  var KINDS = ['holiday', 'birthday', 'event'];
  var NUM_SIZE = { small: 0.15, medium: 0.21, large: 0.3, huge: 0.46 };
  var PER_PAGE = { month: 1, photo: 1, notes: 1, planner: 1, list: 1, quarter: 3, year: 12 };
  var EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var SAMPLE_PHOTOS = ['garden-01', 'nature-01', 'travel-01', 'sky-01', 'people-01', 'still-01', 'garden-03', 'travel-04', 'nature-02', 'sky-03', 'street-01', 'arch-01'];

  /* ---------- small helpers ---------- */
  function r2(v) { return Math.round(v * 100) / 100; }
  function mm(v) { return r2(v) + 'mm'; }
  function pt(v) { return Math.round(v * 10) / 10 + 'pt'; }
  function p2(v) { return v < 10 ? '0' + v : '' + v; }
  function utc(y, m, d) { return new Date(Date.UTC(y, m, d)); }
  function dowOf(y, m, d) { return utc(y, m, d).getUTCDay(); }
  function dimOf(y, m) { return utc(y, m + 1, 0).getUTCDate(); }
  function cap(t) { t = String(t || ''); return t ? t.charAt(0).toLocaleUpperCase() + t.slice(1) : t; }
  function undot(t) { return String(t || '').replace(/\.$/, ''); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }

  /* The months a calendar covers, in order: { y, m (0 to 11), i }. */
  function monthsOf(s) {
    var out = [], m0 = (parseInt(s.firstMonth, 10) || 1) - 1, n = M.clamp(Math.round(s.months) || 1, 1, 18);
    for (var i = 0; i < n; i++) { var t = m0 + i; out.push({ y: s.year + Math.floor(t / 12), m: t % 12, i: i }); }
    return out;
  }
  function shift(mo, by) { var t = mo.y * 12 + mo.m + by; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; }
  function yearLabel(list) {
    var a = list[0].y, b = list[list.length - 1].y;
    return a === b ? String(a) : a + '-' + (Math.floor(a / 100) === Math.floor(b / 100) ? p2(b % 100) : b);
  }
  /* The weeks of a month as a flat list of day cells, from the chosen first day of the week. */
  function weeksOf(mo, ws) {
    var lead = (dowOf(mo.y, mo.m, 1) - ws + 7) % 7, dim = dimOf(mo.y, mo.m), rows = Math.ceil((lead + dim) / 7), cells = [];
    for (var i = 0; i < rows * 7; i++) {
      var t = utc(mo.y, mo.m, i - lead + 1);
      cells.push({ y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), dow: t.getUTCDay(), out: t.getUTCMonth() !== mo.m });
    }
    return { rows: rows, cells: cells };
  }
  function isoWeek(c) {
    var t = utc(c.y, c.m, c.d), day = (t.getUTCDay() + 6) % 7;
    t.setUTCDate(t.getUTCDate() - day + 3);
    var first = utc(t.getUTCFullYear(), 0, 4);
    return 1 + Math.round(((t - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  }
  /* Monday weeks are numbered the ISO way; Sunday and Saturday weeks count from the week that holds 1 January. */
  function weekNo(first, last, ws) {
    if (ws === 1) return isoWeek(first);
    var off = (dowOf(last.y, 0, 1) - ws + 7) % 7, doy = (Date.UTC(last.y, last.m, last.d) - Date.UTC(last.y, 0, 1)) / 86400000;
    return Math.floor((doy + off) / 7) + 1;
  }

  /* Dates to mark: one lookup for a day, holidays first. */
  function markIndex(s) {
    var exact = {}, yearly = {};
    s.dates.forEach(function (e, n) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.date);
      if (!m || !M.date(e.date)) return;
      var it = { label: String(e.label || '').replace(/\s+/g, ' ').trim(), kind: KINDS.indexOf(e.kind) >= 0 ? e.kind : 'event', n: n };
      var map = e.yearly ? yearly : exact, key = e.yearly ? m[2] + '-' + m[3] : e.date;
      (map[key] = map[key] || []).push(it);
    });
    return function (y, m, d) {
      var md = p2(m + 1) + '-' + p2(d), a = exact[y + '-' + md], b = yearly[md];
      if (!a && !b) return [];
      return (a || []).concat(b || []).sort(function (p, q) { return KINDS.indexOf(p.kind) - KINDS.indexOf(q.kind) || p.n - q.n; });
    };
  }
  function monthMarks(ctx, mo) {
    var out = [], dim = dimOf(mo.y, mo.m);
    for (var d = 1; d <= dim; d++) ctx.marks(mo.y, mo.m, d).forEach(function (it) { if (it.label) out.push({ y: mo.y, m: mo.m, d: d, kind: it.kind, label: it.label }); });
    return out;
  }

  /* Moon phases, worked out (Meeus, "Astronomical Algorithms", chapter 49): the day, in universal time, of each new moon,
     first quarter, full moon and last quarter. Returns { 'y-m-d': 0 | 1 | 2 | 3 }. */
  function moonPhases(list) {
    var out = {}, first = list[0], k0 = Math.floor((first.y + first.m / 12 - 2000) * 12.3685) - 2, n = Math.ceil(list.length * 1.04) + 5, rad = Math.PI / 180, sin = Math.sin, cos = Math.cos;
    for (var i = 0; i < n; i++) {
      for (var ph = 0; ph < 4; ph++) {
        var k = k0 + i + ph / 4, T = k / 1236.85, T2 = T * T;
        var jd = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T2 * T;
        var E = 1 - 0.002516 * T - 0.0000074 * T2;
        var S = (2.5534 + 29.1053567 * k - 0.0000014 * T2) * rad, L = (201.5643 + 385.81693528 * k + 0.0107582 * T2) * rad;
        var F = (160.7108 + 390.67050284 * k - 0.0016118 * T2) * rad, O = (124.7746 - 1.56375588 * k + 0.0020672 * T2) * rad, c;
        if (ph === 0 || ph === 2) {
          var a = ph === 0 ? [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208] : [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209];
          c = a[0] * sin(L) + a[1] * E * sin(S) + a[2] * sin(2 * L) + a[3] * sin(2 * F) + a[4] * E * sin(L - S) + a[5] * E * sin(L + S) + a[6] * E * E * sin(2 * S) -
            0.00111 * sin(L - 2 * F) - 0.00057 * sin(L + 2 * F) + 0.00056 * E * sin(2 * L + S) - 0.00042 * sin(3 * L) + 0.00042 * E * sin(S + 2 * F) +
            0.00038 * E * sin(S - 2 * F) - 0.00024 * E * sin(2 * L - S) - 0.00017 * sin(O);
        } else {
          c = -0.62801 * sin(L) + 0.17172 * E * sin(S) - 0.01183 * E * sin(L + S) + 0.00862 * sin(2 * L) + 0.00804 * sin(2 * F) + 0.00454 * E * sin(L - S) +
            0.00204 * E * E * sin(2 * S) - 0.0018 * sin(L - 2 * F) - 0.0007 * sin(L + 2 * F) - 0.0004 * sin(3 * L) - 0.00034 * E * sin(2 * L - S) +
            0.00032 * E * sin(S + 2 * F) + 0.00032 * E * sin(S - 2 * F) - 0.00028 * E * E * sin(L + 2 * S) + 0.00027 * E * sin(2 * L + S) - 0.00017 * sin(O);
          var w = 0.00306 - 0.00038 * E * cos(S) + 0.00026 * cos(L) - 0.00002 * cos(L - S) + 0.00002 * cos(L + S) + 0.00002 * cos(2 * F);
          c += ph === 1 ? w : -w;
        }
        var t = new Date(Math.round((jd + c - 2440587.5) * 86400000));
        out[t.getUTCFullYear() + '-' + t.getUTCMonth() + '-' + t.getUTCDate()] = ph;
      }
    }
    return out;
  }
  function moonIcon(ctx, ph, size) {
    var svg = ctx.env.svg, ink = '#3F3B4A', kids = [svg('circle', { cx: 10, cy: 10, r: 8.4, fill: ph === 0 ? ink : WHITE, stroke: ink, 'stroke-width': 1.5 })];
    if (ph === 1) kids.push(svg('path', { d: 'M10 1.6 A8.4 8.4 0 0 0 10 18.4 Z', fill: ink }));
    if (ph === 3) kids.push(svg('path', { d: 'M10 1.6 A8.4 8.4 0 0 1 10 18.4 Z', fill: ink }));
    return svg('svg', { 'class': 'cal-moon', viewBox: '0 0 20 20', width: mm(size), height: mm(size), 'aria-hidden': 'true' }, kids);
  }

  /* ---------- parts ---------- */
  /* A small month: a name, seven letters and the dates. Its type size is set on the root, so it scales as one piece. */
  function mini(ctx, mo, o) {
    var el = ctx.env.el, s = ctx.s, W = weeksOf(mo, ctx.ws);
    var root = el('div', 'cal-mini' + (ctx.rtl ? ' cal-rtl' : '') + (o.cls ? ' ' + o.cls : ''));
    root.style.fontSize = pt(o.fs);
    if (o.w) root.style.width = mm(o.w);
    if (o.h) root.style.height = mm(o.h);
    if (o.title !== false) {
      var t = el('div', 'cal-mini-t', ctx.mLong[mo.m] + (o.year ? ' ' + mo.y : ''));
      t.style.fontSize = pt(o.titlePt || o.fs * 1.08);
      root.appendChild(t);
    }
    var dn = el('div', 'cal-mini-dn');
    for (var i = 0; i < 7; i++) dn.appendChild(el('span', ctx.we[(ctx.ws + i) % 7] ? 'cal-mwe' : '', ctx.dNarrow[i]));
    root.appendChild(dn);
    var g = el('div', 'cal-mini-g');
    g.style.gridTemplateRows = 'repeat(' + (o.rows || 6) + ', minmax(0, 1fr))';
    W.cells.forEach(function (c) {
      if (c.out) { g.appendChild(el('span', 'cal-mini-c')); return; }
      var cell = el('span', 'cal-mini-c' + (ctx.we[c.dow] ? ' cal-mwe' : ''));
      var marks = o.marks ? ctx.marks(c.y, c.m, c.d) : [];
      if (marks.length) {
        var b = el('b', 'cal-mini-mk cal-k-' + marks[0].kind, c.d);
        b.style.width = b.style.height = pt(o.fs * 1.55);
        cell.appendChild(b);
      } else cell.textContent = String(c.d);
      g.appendChild(cell);
    });
    root.appendChild(g);
    return root;
  }

  /* The heading of a page. Four looks; a short one (compact) for pages where a photo takes the room. */
  function head(ctx, o) {
    var el = ctx.env.el, st = o.style || ctx.s.header, hh = o.hh, k = ctx.k;
    if (st === 'number' && !o.num) st = 'plain';
    var h = el('div', 'cal-head cal-hd-' + st + (o.compact ? ' cal-hd-compact' : ''));
    h.style.height = mm(hh);
    var overPt = M.clamp(8.5 * k, 7, 12), line, bigPt;
    if (o.compact) {
      bigPt = hh * PT * (st === 'band' ? 0.5 : 0.6);
      line = el('div', 'cal-hd-line');
      if (st === 'number') add(line, el('span', 'cal-hd-no', o.num));
      add(line, el('span', 'cal-hd-big', o.big));
      var title = el('div', 'cal-hd-over', o.over || ''), yr = el('div', 'cal-hd-yr', o.small || '');
      title.style.fontSize = pt(overPt);
      yr.style.fontSize = pt(bigPt * (st === 'centre' ? 0.62 : 1));
      var inner = el('div', 'cal-hd-in');
      if (st === 'centre') add(inner, title, line, yr); else add(inner, line, title, yr);
      h.appendChild(inner);
    } else {
      var minis = o.minis && (hh - (st === 'band' ? 5 * k : 0)) / 8 >= 2.55 && ctx.W >= 125 ? o.minis : null;
      var mw = M.clamp(30 * k, 25, 46), mfs = M.clamp((hh - (st === 'band' ? 5 * k : 0)) / 8 * 0.74 * PT, 7, 10);
      var main = el('div', 'cal-hd-main'), over = el('div', 'cal-hd-over', o.over || '');
      over.style.fontSize = pt(overPt);
      line = el('div', 'cal-hd-line');
      if (st === 'number') {
        var no = el('div', 'cal-hd-no', o.num);
        no.style.fontSize = pt(hh * PT * 0.8);
        h.appendChild(no);
        bigPt = hh * PT * 0.34;
        add(line, el('span', 'cal-hd-big', o.big));
        var sub = el('div', 'cal-hd-sub', [o.small, o.over].filter(Boolean).join('  ·  '));
        sub.style.fontSize = pt(M.clamp(11 * k, 8, 16));
        add(main, line, sub);
      } else if (st === 'centre') {
        bigPt = hh * PT * 0.37;
        add(line, el('span', 'cal-hd-big', o.big));
        var yr2 = el('div', 'cal-hd-yr', o.small || '');
        yr2.style.fontSize = pt(M.clamp(11.5 * k, 8, 17));
        add(main, o.over ? over : null, line, o.small ? yr2 : null);
      } else {
        bigPt = hh * PT * (st === 'band' ? 0.37 : 0.42);
        add(line, el('span', 'cal-hd-big', o.big), o.small ? el('span', 'cal-hd-small', o.small) : null);
        add(main, o.over ? over : null, line);
      }
      if (minis && st === 'centre') h.appendChild(mini(ctx, minis[0], { fs: mfs, w: mw, h: hh }));
      h.appendChild(main);
      if (minis && st === 'centre') h.appendChild(mini(ctx, minis[1], { fs: mfs, w: mw, h: hh }));
      else if (minis) {
        var side = el('div', 'cal-hd-side'), mh = hh - (st === 'band' ? 5 * k : 0);
        add(side, mini(ctx, minis[0], { fs: mfs, w: mw, h: mh }), mini(ctx, minis[1], { fs: mfs, w: mw, h: mh }));
        h.appendChild(side);
      }
    }
    line.style.fontSize = pt(bigPt);
    ctx.fits.push([line, bigPt, Math.max(9, bigPt * 0.4)]);
    return h;
  }
  function monthHead(ctx, mo, o) {
    o = o || {};
    return head(ctx, { big: ctx.mLong[mo.m], small: String(mo.y), over: ctx.s.title, num: p2(mo.m + 1), hh: o.hh, compact: o.compact,
      minis: o.minis && ctx.s.miniMonths ? [shift(mo, -1), shift(mo, 1)] : null });
  }

  /* The big month: day names and a grid of day boxes that fills the box it is given (o.w by o.h millimetres). */
  function grid(ctx, mo, o) {
    var s = ctx.s, el = ctx.env.el, k = ctx.k, sc = o.scale || 1;
    var wkW = s.weekNumbers ? Math.max(4.6, 6 * k * sc) : 0, gapX = ctx.gapX * sc;
    var cW = (o.w - wkW - 6 * gapX) / 7;
    var dnPt = M.clamp(8.5 * k * sc, 7, 11.5), dnH = dnPt / PT * 2.1;
    var W = weeksOf(mo, ctx.ws), rows = W.rows;
    var cH6 = (o.h - dnH) / 6, cH = (o.h - dnH) / rows, base = Math.max(4, Math.min(cW, cH6));
    var numPt = M.clamp(base * NUM_SIZE[s.numSize] * PT, 8, 150), evPt = M.clamp(7.6 * k, 7, 10);
    var pad = M.clamp(base * 0.075, 0.6, 2.6), lineH = evPt / PT * 1.22;
    var fit = Math.floor((cH - 2 * pad - numPt / PT * 1.04 - 0.5) / lineH);
    var labels = o.labels !== false && fit >= 1 && cW >= 13;
    var names = cW >= 31 ? ctx.dLong : cW >= 8.5 ? ctx.dShort : ctx.dNarrow;

    var root = el('div', 'cal-m' + (ctx.rtl ? ' cal-rtl' : ''));
    if (o.fixed) { root.style.height = mm(o.h); root.style.flex = 'none'; }
    root.style.setProperty('--cal-num', pt(numPt));
    root.style.setProperty('--cal-ev', pt(evPt));
    root.style.setProperty('--cal-cp', mm(pad));
    root.style.setProperty('--cal-gx', mm(gapX));
    var dn = el('div', 'cal-dn'), dng = el('div', 'cal-dng'), i;
    dn.style.height = mm(dnH);
    dn.style.fontSize = pt(dnPt);
    if (wkW) { var sp = el('span', 'cal-wkh'); sp.style.width = mm(wkW); dn.appendChild(sp); }
    for (i = 0; i < 7; i++) dng.appendChild(el('span', 'cal-dname' + (ctx.we[(ctx.ws + i) % 7] ? ' cal-we' : ''), names[i]));
    dn.appendChild(dng);
    var gw = el('div', 'cal-gw'), g = el('div', 'cal-g');
    g.style.gridTemplateRows = 'repeat(' + rows + ', minmax(0, 1fr))';
    if (wkW) {
      var wks = el('div', 'cal-wks');
      wks.style.width = mm(wkW);
      wks.style.fontSize = pt(M.clamp(7 * k * sc, 7, 9));
      for (i = 0; i < rows; i++) wks.appendChild(el('span', 'cal-wkn', weekNo(W.cells[i * 7], W.cells[i * 7 + 6], ctx.ws)));
      gw.appendChild(wks);
    }
    var moonSize = M.clamp(numPt / PT * 0.62, 2.2, 4.2);
    W.cells.forEach(function (c) {
      var we = ctx.we[c.dow];
      if (c.out && !s.neighbours) { g.appendChild(el('div', 'cal-c cal-blank' + (we ? ' cal-we' : ''))); return; }
      var marks = c.out ? [] : ctx.marks(c.y, c.m, c.d), hol = marks.some(function (x) { return x.kind === 'holiday'; });
      var cell = el('div', 'cal-c' + (c.out ? ' cal-out' : '') + (we ? ' cal-we' : '') + (hol ? ' cal-hol' : ''));
      var top = el('div', 'cal-top');
      top.appendChild(el('span', 'cal-n', c.d));
      var named = labels ? marks.filter(function (x) { return x.label; }) : [], bare = marks.length - named.length;
      if (bare) {
        var dots = el('span', 'cal-dots');
        marks.forEach(function (x) { if (!labels || !x.label) dots.appendChild(el('i', 'cal-dot cal-k-' + x.kind)); });
        top.appendChild(dots);
      }
      if (ctx.moon && !c.out) { var ph = ctx.moon[c.y + '-' + c.m + '-' + c.d]; if (ph != null) top.appendChild(moonIcon(ctx, ph, moonSize)); }
      cell.appendChild(top);
      if (named.length) {
        var ev = el('div', 'cal-ev'), show = named.length > fit ? named.slice(0, Math.max(1, fit - 1)) : named;
        show.forEach(function (x) {
          var e = el('div', 'cal-e cal-k-' + x.kind + (named.length === 1 && fit >= 2 ? ' cal-e-wrap' : ''));
          if (named.length === 1 && fit >= 2) e.style.maxHeight = mm(Math.min(fit, 3) * lineH);
          add(e, el('i', 'cal-dot'), el('span', 'cal-e-t', x.label));
          ev.appendChild(e);
        });
        if (show.length < named.length && fit >= 2) ev.appendChild(el('div', 'cal-e cal-e-more', '+' + (named.length - show.length)));
        cell.appendChild(ev);
      }
      g.appendChild(cell);
    });
    gw.appendChild(g);
    return add(root, dn, gw);
  }

  /* A list of the month's marked dates. Fixed row heights, so its height is known before it is drawn. */
  function datesBox(ctx, items, o) {
    var el = ctx.env.el, cols = o.cols || 1, max = cols * o.lines;
    var shown = items.length > max ? items.slice(0, max - 1) : items, n = shown.length + (shown.length < items.length ? 1 : 0);
    var rows = Math.max(1, Math.ceil(n / cols));
    var box = el('div', 'cal-dl' + (o.cls ? ' ' + o.cls : ''));
    box.style.fontSize = pt(ctx.smallPt);
    if (o.title) { var h = el('div', 'cal-cap', o.title); h.style.fontSize = pt(ctx.capPt); h.style.height = mm(ctx.capH); box.appendChild(h); }
    var g = el('div', 'cal-dl-g');
    g.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    g.style.gridTemplateRows = 'repeat(' + rows + ', ' + mm(ctx.rowH) + ')';
    shown.forEach(function (it) {
      var row = el('div', 'cal-dl-i cal-k-' + it.kind);
      add(row, el('b', 'cal-dl-d', o.withMonth ? it.d + ' ' + ctx.mShort[it.m] : it.d), el('span', 'cal-dl-t', it.label));
      g.appendChild(row);
    });
    if (shown.length < items.length) g.appendChild(el('div', 'cal-dl-i cal-dl-more', '+' + (items.length - shown.length)));
    box.appendChild(g);
    box.mmH = (o.title ? ctx.capH : 0) + rows * ctx.rowH;
    return box;
  }
  function datesH(ctx, count, cols, lines, titled) {
    var n = Math.min(count, cols * lines);
    return (titled ? ctx.capH : 0) + Math.max(1, Math.ceil(n / cols)) * ctx.rowH;
  }

  /* Ruled lines to write on: a heading and as many lines as the box has room for (the rest are clipped). */
  function notes(ctx, o) {
    var el = ctx.env.el, box = el('div', 'cal-notes' + (o.cls ? ' ' + o.cls : ''));
    if (o.title) { var h = el('div', 'cal-cap', o.title); h.style.fontSize = pt(ctx.capPt); h.style.height = mm(ctx.capH); box.appendChild(h); }
    if (o.before) box.appendChild(o.before);
    var wrap = el('div', 'cal-lines-row');
    var pitch = M.clamp(8 * ctx.k, 6.5, 9), n = Math.ceil(ctx.H / pitch);
    for (var c = 0; c < (o.cols || 1); c++) {
      var col = el('div', 'cal-lines');
      for (var i = 0; i < n; i++) { var ln = el('div', 'cal-ln'); ln.style.height = mm(pitch); col.appendChild(ln); }
      wrap.appendChild(col);
    }
    box.appendChild(wrap);
    return box;
  }

  function photoBlock(ctx, mo, side) {
    var el = ctx.env.el, url = ctx.photo(mo.i);
    if (url) {
      var ph = el('div', 'cal-ph'), im = el('img', 'cal-ph-img');
      im.alt = '';
      im.src = url;
      ph.appendChild(im);
      return ph;
    }
    /* no photo chosen: a block of colour that carries the month's name, so the page is finished as it stands */
    var k = ctx.k, b = el('div', 'cal-blk ' + (side ? 'cal-blk-side' : 'cal-blk-top'));
    var t = el('div', 'cal-blk-title', ctx.s.title), no = el('div', 'cal-blk-no', p2(mo.m + 1));
    var name = el('div', 'cal-blk-name', ctx.mLong[mo.m]), yr = el('div', 'cal-blk-yr', mo.y);
    t.style.fontSize = pt(M.clamp(9 * k, 7, 13));
    no.style.fontSize = pt((side ? 96 : 84) * k);
    yr.style.fontSize = pt(M.clamp(15 * k, 9, 24));
    name.style.fontSize = pt((side ? 34 : 40) * k);
    ctx.fits.push([name, (side ? 34 : 40) * k, 11]);
    var txt = el('div', 'cal-blk-text');
    add(txt, name, yr);
    return add(b, t, side ? no : null, txt, side ? null : no);
  }

  function foot(ctx, pg) {
    if (!ctx.s.footer.trim()) return;
    var f = ctx.env.el('div', 'cal-foot', ctx.s.footer.replace(/\s+/g, ' ').trim());
    f.style.height = mm(ctx.footH);
    f.style.fontSize = pt(ctx.smallPt);
    pg.appendChild(f);
  }
  function newPage(ctx, label) {
    var s = ctx.s, c = ctx.col;
    var pg = ctx.env.page({ pad: ctx.P, label: label, cls: 'cal-l-' + s.layout + ' cal-cell-' + s.cell + ' cal-np-' + s.numPos + (ctx.latin ? ' cal-latin' : '') +
      (s.shade ? ' cal-shade' : '') + (s.inkSaver ? ' cal-ink' : '') });
    pg.style.fontFamily = ctx.stack;
    pg.style.setProperty('--cal-a', c.a);
    pg.style.setProperty('--cal-tint', c.tint);
    pg.style.setProperty('--cal-soft', c.soft);
    pg.style.setProperty('--cal-band', c.band);
    pg.style.setProperty('--cal-on', c.on);
    pg.style.setProperty('--cal-on2', c.on2);
    pg.style.setProperty('--cal-on3', c.on3);
    pg.style.setProperty('--cal-gap', mm(ctx.gap));
    return pg;
  }
  /* The heading is the one thing that is measured: a long month name next to two small months shrinks to fit. */
  function finish(ctx, pg) {
    if (ctx.fits.length) {
      ctx.env.mount(pg);
      ctx.fits.forEach(function (f) {
        var size = f[1], n = f[0];
        for (var i = 0; i < 40 && size > f[2] && n.scrollWidth > n.clientWidth + 1; i++) { size = Math.max(f[2], Math.round(size * 9.4) / 10); n.style.fontSize = pt(size); }
      });
      ctx.fits = [];
    }
    return pg;
  }
  function label(ctx, mo) { return ctx.mLong[mo.m] + ' ' + mo.y; }

  /* ---------- the seven kinds of page ---------- */
  function pageMonth(ctx, mo) {
    var s = ctx.s, pg = newPage(ctx, label(ctx, mo)), land = ctx.land;
    var items = s.eventList ? monthMarks(ctx, mo) : [], cols = land ? 4 : 3, lines = 3;
    var listH = items.length ? datesH(ctx, items.length, cols, lines, true) + ctx.gap : 0;
    pg.appendChild(monthHead(ctx, mo, { hh: ctx.hh, minis: true }));
    pg.appendChild(grid(ctx, mo, { w: ctx.W, h: ctx.H - ctx.hh - ctx.gap - listH - ctx.footAll }));
    if (items.length) pg.appendChild(datesBox(ctx, items, { cols: cols, lines: lines, title: s.listTitle, cls: 'cal-dl-strip' }));
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function pageNotes(ctx, mo) {
    var s = ctx.s, el = ctx.env.el, pg = newPage(ctx, label(ctx, mo)), land = ctx.land;
    var items = s.eventList ? monthMarks(ctx, mo) : [];
    var bodyH = ctx.H - ctx.hh - ctx.gap - ctx.footAll;
    pg.appendChild(monthHead(ctx, mo, { hh: ctx.hh, minis: true }));
    var row = el('div', land ? 'cal-row' : 'cal-col');
    if (land) {
      var nw = M.clamp(ctx.W * 0.235, 40, 90), list = items.length ? datesBox(ctx, items, { cols: 1, lines: 8, title: s.listTitle }) : null;
      var side = notes(ctx, { title: list ? '' : s.notesTitle, before: list, cls: 'cal-notes-side' });
      if (list) { var cap2 = el('div', 'cal-cap cal-cap-2', s.notesTitle); cap2.style.fontSize = pt(ctx.capPt); cap2.style.height = mm(ctx.capH * 1.5); side.insertBefore(cap2, side.lastChild); }
      side.style.width = mm(nw);
      add(row, grid(ctx, mo, { w: ctx.W - nw - 2 * ctx.gap, h: bodyH }), side);
    } else {
      var nh = M.clamp(bodyH * 0.24, 36, 90), cols = 2;
      var list2 = items.length ? datesBox(ctx, items, { cols: cols, lines: 3, title: s.listTitle, cls: 'cal-dl-strip' }) : null;
      var listH = list2 ? list2.mmH + ctx.gap : 0;
      var below = notes(ctx, { title: s.notesTitle, cls: 'cal-notes-below' });
      below.style.height = mm(nh);
      add(row, grid(ctx, mo, { w: ctx.W, h: bodyH - nh - ctx.gap - listH }), list2, below);
    }
    pg.appendChild(row);
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function pagePhoto(ctx, mo) {
    var s = ctx.s, el = ctx.env.el, pg = newPage(ctx, label(ctx, mo)), land = ctx.land, k = ctx.k;
    var has = !!ctx.photo(mo.i), side = s.photoPlace === 'side';
    var items = s.eventList ? monthMarks(ctx, mo) : [];
    var hh = has ? Math.max(11, 15 * k) : 0, hGap = has ? ctx.gap * 0.75 : 0, bodyH = ctx.H - ctx.footAll;
    var block = photoBlock(ctx, mo, side), hd = has ? monthHead(ctx, mo, { hh: hh, compact: true }) : null;
    if (hd) hd.style.marginBottom = mm(hGap);
    if (side) {
      var pw = ctx.W * (has ? (land ? 0.43 : 0.4) : (land ? 0.34 : 0.33)), cw = ctx.W - pw - 2 * ctx.gap;
      var cols = cw > 120 ? 2 : 1, list = items.length ? datesBox(ctx, items, { cols: cols, lines: cols === 2 ? 3 : 5, title: s.listTitle, cls: 'cal-dl-strip' }) : null;
      var listH = list ? list.mmH + ctx.gap : 0, avail = bodyH - hh - hGap - listH;
      var cW = (cw - (s.weekNumbers ? 6 * k : 0)) / 7, maxH = 8 * k + 6 * cW * 1.3, spare = avail - maxH;
      var row = el('div', 'cal-row'), col = el('div', 'cal-col');
      block.style.width = mm(pw);
      add(col, hd, grid(ctx, mo, { w: cw, h: spare > 26 ? maxH : avail, fixed: spare > 26 }), list);
      if (spare > 26) col.appendChild(notes(ctx, { title: s.notesTitle, cls: 'cal-notes-fill' }));
      pg.appendChild(add(row, block, col));
    } else {
      var cols2 = land ? 4 : 3, list2 = items.length ? datesBox(ctx, items, { cols: cols2, lines: 2, title: s.listTitle, cls: 'cal-dl-strip' }) : null;
      var listH2 = list2 ? list2.mmH + ctx.gap : 0;
      var ph = bodyH * (has ? (land ? 0.44 : 0.47) : (land ? 0.3 : 0.27));
      block.style.height = mm(ph);
      block.style.marginBottom = mm(has ? ctx.gap * 0.9 : ctx.gap * 1.2);
      add(pg, block, hd, grid(ctx, mo, { w: ctx.W, h: bodyH - ph - ctx.gap * 1.2 - hh - hGap - listH2 }), list2);
    }
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function pageYear(ctx, part, shape) {
    var s = ctx.s, el = ctx.env.el, k = ctx.k, pg = newPage(ctx, yearLabel(part));
    var hh = M.clamp(26 * k, 18, 40), items = [];
    if (s.eventList) part.forEach(function (mo) { items = items.concat(monthMarks(ctx, mo)); });
    var cols = ctx.land ? 4 : 3, lines = ctx.land ? 4 : 5;
    var listH = items.length ? datesH(ctx, items.length, cols, lines, true) + ctx.gap * 1.5 : 0;
    pg.appendChild(head(ctx, { big: yearLabel(part), small: '', over: s.title, hh: hh, style: s.header === 'number' ? 'plain' : s.header }));
    var gx = 8 * k, gy = 6 * k, availH = ctx.H - hh - ctx.gap - listH - ctx.footAll;
    var slotW = (ctx.W - (shape.cols - 1) * gx) / shape.cols, slotH = (availH - (shape.rows - 1) * gy) / shape.rows;
    var cW = slotW / 7, fs = M.clamp(Math.min(cW * 0.46, (slotH / 8.6) * 0.66) * PT, 7, 16), titlePt = M.clamp(fs * 1.5, 9, 22);
    var mh = Math.min(slotH, titlePt / PT * 2 + fs / PT * 1.8 + 6 * cW * 1.02);
    var g = el('div', 'cal-yg');
    g.style.gridTemplateColumns = 'repeat(' + shape.cols + ', minmax(0, 1fr))';
    g.style.gridTemplateRows = 'repeat(' + shape.rows + ', minmax(0, 1fr))';
    g.style.columnGap = mm(gx);
    g.style.rowGap = mm(gy);
    var two = part[0].y !== part[part.length - 1].y;
    part.forEach(function (mo) { g.appendChild(mini(ctx, mo, { fs: fs, titlePt: titlePt, h: mh, marks: true, year: two, cls: 'cal-ym' })); });
    pg.appendChild(g);
    if (items.length) pg.appendChild(datesBox(ctx, items, { cols: cols, lines: lines, title: s.listTitle, withMonth: true, cls: 'cal-dl-strip cal-dl-year' }));
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function strip(ctx, left, right) {
    var el = ctx.env.el, st = el('div', 'cal-strip' + (ctx.s.header === 'band' ? ' cal-strip-band' : ''));
    st.style.height = mm(ctx.stripH);
    st.style.fontSize = pt(M.clamp(13 * ctx.k, 9, 19));
    return add(st, el('div', 'cal-strip-l', left), el('div', 'cal-strip-r', right));
  }
  function pageQuarter(ctx, part) {
    var s = ctx.s, el = ctx.env.el, k = ctx.k, land = ctx.land;
    var pg = newPage(ctx, label(ctx, part[0]));
    var yl = yearLabel(part), title = s.title.trim();
    pg.appendChild(strip(ctx, title || yl, title ? yl : ''));
    var wrap = el('div', land ? 'cal-row cal-qs' : 'cal-col cal-qs'), g3 = 7 * k;
    var bodyH = ctx.H - ctx.stripH - ctx.gap - ctx.footAll, namePt = M.clamp(19 * k, 11, 28);
    for (var i = 0; i < 3; i++) {
      var mo = part[i], q = el('div', 'cal-q ' + (land ? 'cal-q-col' : 'cal-q-row'));
      if (!mo) { wrap.appendChild(add(q, notes(ctx, { title: s.notesTitle }))); continue; }
      var items = monthMarks(ctx, mo), name = el('div', 'cal-q-name', ctx.mLong[mo.m]), yr = el('div', 'cal-q-yr', mo.y);
      name.style.fontSize = pt(namePt);
      yr.style.fontSize = pt(M.clamp(10 * k, 8, 15));
      if (land) {
        var w = (ctx.W - 2 * g3) / 3, cW = (w - (s.weekNumbers ? 6 * k * 0.9 : 0)) / 7, hd = el('div', 'cal-q-hd');
        var gh = Math.min(bodyH * 0.62, 7.5 * k + 6 * cW * 0.98);
        hd.style.height = mm(namePt / PT * 1.5);
        add(q, add(hd, name, yr), grid(ctx, mo, { w: w, h: gh, fixed: true, scale: 0.9, labels: false }));
        var lst = items.length ? datesBox(ctx, items, { cols: 1, lines: 4, cls: 'cal-dl-q' }) : null;
        q.appendChild(notes(ctx, { title: lst ? '' : s.notesTitle, before: lst, cls: 'cal-notes-q' }));
      } else {
        var sw = M.clamp(46 * k, 30, 70), side = el('div', 'cal-q-side'), bh = (bodyH - 2 * g3) / 3;
        side.style.width = mm(sw);
        add(side, name, yr, items.length ? datesBox(ctx, items, { cols: 1, lines: Math.max(2, Math.floor((bh - namePt / PT * 2.6) / ctx.rowH) - 1), cls: 'cal-dl-q' }) : null);
        add(q, side, grid(ctx, mo, { w: ctx.W - sw - ctx.gap * 1.5, h: bh - 2.5 * k, scale: 0.9, labels: false }));
      }
      wrap.appendChild(q);
    }
    wrap.style.setProperty('--cal-qg', mm(g3));
    pg.appendChild(wrap);
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function pagePlanner(ctx, mo) {
    var s = ctx.s, el = ctx.env.el, k = ctx.k, land = ctx.land, pg = newPage(ctx, label(ctx, mo));
    var hh = ctx.hh * 0.86, items = s.eventList ? monthMarks(ctx, mo) : [];
    pg.appendChild(monthHead(ctx, mo, { hh: hh }));
    var three = [shift(mo, -1), mo, shift(mo, 1)], st = el('div', 'cal-pl-strip'), main = el('div', 'cal-col'), list;
    if (land) {
      var sw = M.clamp(58 * k, 40, 84), bodyH = ctx.H - hh - ctx.gap - ctx.footAll, each = (bodyH - 2 * 5 * k) / 3;
      var fs = M.clamp(Math.min((sw - 6 * k) / 7 * 0.46, each / 8.8 * 0.66) * PT, 7, 12);
      st.className += ' cal-pl-v';
      st.style.width = mm(sw);
      three.forEach(function (x, i) { st.appendChild(mini(ctx, x, { fs: fs, titlePt: fs * 1.25, year: true, marks: true, cls: 'cal-pl-m' + (i === 1 ? ' cal-pl-on' : '') })); });
      list = items.length ? datesBox(ctx, items, { cols: 3, lines: 3, title: s.listTitle, cls: 'cal-dl-strip' }) : null;
      add(main, list, notes(ctx, { title: s.notesTitle, cols: 2 }));
      pg.appendChild(add(el('div', 'cal-row'), st, main));
    } else {
      var sh = M.clamp(46 * k, 34, 70), mw = (ctx.W - 2 * 6 * k) / 3;
      var fs2 = M.clamp(Math.min((mw - 6 * k) / 7 * 0.46, (sh - 4 * k) / 8.8 * 0.66) * PT, 7, 12);
      st.style.height = mm(sh);
      three.forEach(function (x, i) { st.appendChild(mini(ctx, x, { fs: fs2, titlePt: fs2 * 1.25, year: true, marks: true, cls: 'cal-pl-m' + (i === 1 ? ' cal-pl-on' : '') })); });
      list = items.length ? datesBox(ctx, items, { cols: 2, lines: 4, title: s.listTitle, cls: 'cal-dl-strip' }) : null;
      add(main, st, list, notes(ctx, { title: s.notesTitle }));
      pg.appendChild(main);
    }
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  function pageList(ctx, mo) {
    var s = ctx.s, el = ctx.env.el, k = ctx.k, pg = newPage(ctx, label(ctx, mo));
    var hh = ctx.hh * 0.86, dim = dimOf(mo.y, mo.m), ncol = ctx.land ? 2 : 1, per = ncol === 2 ? 16 : 31;
    var extra = s.columns.map(function (c) { return String(c || '').trim(); }).filter(Boolean).slice(0, 6);
    var headH = extra.length ? M.clamp(6.5 * k, 5.5, 9) : 0, colW = (ctx.W - (ncol - 1) * 8 * k) / ncol;
    var rowH = (ctx.H - hh - ctx.gap - ctx.footAll - headH) / per, fs = M.clamp(rowH * 0.5 * PT, 8, 13);
    var numW = fs / PT * 2.3, dayW = fs / PT * (ctx.latin ? 3.4 : 5.2), rest = colW - numW - dayW;
    var xw = extra.length ? Math.max(9, rest * (extra.length > 1 ? 0.72 : 0.5) / extra.length) : 0;
    pg.appendChild(monthHead(ctx, mo, { hh: hh, minis: true }));
    var wrap = el('div', 'cal-row cal-ls'), d = 1;
    wrap.style.setProperty('--cal-gap', mm(8 * k));
    for (var c = 0; c < ncol; c++) {
      var col = el('div', 'cal-lc');
      col.style.fontSize = pt(fs);
      if (extra.length) {
        var lh = el('div', 'cal-lh');
        lh.style.height = mm(headH);
        lh.style.fontSize = pt(M.clamp(fs * 0.82, 7, 10));
        lh.appendChild(el('span', 'cal-lr-t'));
        extra.forEach(function (name) { var x = el('span', 'cal-lr-x', name); x.style.width = mm(xw); lh.appendChild(x); });
        col.appendChild(lh);
      }
      for (var r = 0; r < per; r++, d++) {
        if (d > dim) { col.appendChild(el('div', 'cal-lr cal-lr-none')); continue; }
        var dow = dowOf(mo.y, mo.m, d), marks = ctx.marks(mo.y, mo.m, d), hol = marks.some(function (x) { return x.kind === 'holiday'; });
        var row = el('div', 'cal-lr' + (ctx.we[dow] ? ' cal-we' : '') + (hol ? ' cal-hol' : '') + (dow === ctx.ws && r > 0 ? ' cal-lr-ws' : ''));
        var n = el('span', 'cal-lr-n', d), dn = el('span', 'cal-lr-d', ctx.dShortBy[dow]), t = el('span', 'cal-lr-t');
        n.style.width = mm(numW);
        dn.style.width = mm(dayW);
        marks.forEach(function (x) {
          var e = el('span', 'cal-lr-e cal-k-' + x.kind);
          add(e, el('i', 'cal-dot'), x.label ? el('span', 'cal-e-t', x.label) : null);
          t.appendChild(e);
        });
        add(row, n, dn, t);
        if (ctx.moon) { var ph = ctx.moon[mo.y + '-' + mo.m + '-' + d]; if (ph != null) row.appendChild(add(el('span', 'cal-lr-moon'), moonIcon(ctx, ph, M.clamp(rowH * 0.5, 2.2, 3.6)))); }
        extra.forEach(function () { var x = el('span', 'cal-lr-x'); x.style.width = mm(xw); row.appendChild(x); });
        col.appendChild(row);
      }
      wrap.appendChild(col);
    }
    pg.appendChild(wrap);
    foot(ctx, pg);
    return finish(ctx, pg);
  }

  /* ---------- everything a page needs to know, worked out once ---------- */
  function context(s, env) {
    var pp = env.paper, k = Math.min(pp.w, pp.h) / 210, P = M.clamp(Math.round(12 * k), 9, 16);
    var a = s.accent, ink = a, i;
    for (i = 0; i < 14 && M.contrast(ink, WHITE) < 3.8; i++) ink = M.darken(ink, 0.12);
    var on = M.readable(a), col = { a: ink, tint: M.mix(a, WHITE, 0.9), soft: M.mix(a, WHITE, 0.95), band: a, on: on, on2: M.mix(on, a, 0.28) };
    if (s.inkSaver) { col.band = WHITE; col.on = ink; col.on2 = M.mix(ink, WHITE, 0.3); col.tint = M.mix(a, WHITE, 0.94); }
    col.on3 = M.mix(col.band, col.on, s.inkSaver ? 0.16 : 0.2);
    var ws = WEEK_START[s.weekStart] != null ? WEEK_START[s.weekStart] : 1, we = {};
    (WEEKEND[s.weekend] || WEEKEND.satsun).forEach(function (d) { we[d] = true; });
    var fam = String(s.font || 'Inter').replace(/["\\;{}<>]/g, '').trim() || 'Inter';
    var stack = ['"' + fam + '"'].concat(scriptFonts(s).map(function (f) { return '"' + f + '"'; })).concat(['var(--mp-font)']).join(', ');
    var list = monthsOf(s), smallPt = M.clamp(8.2 * k, 7, 10.5), footH = M.clamp(6 * k, 5, 8);
    var dShortBy = M.dayNames(s.lang, 'short', 0).map(undot);
    var pics = s.photoMode === 'each' ? s.photos.map(function (p) { return p && p.photo; }).filter(Boolean) : (s.photo ? [s.photo] : []);
    var gapped = s.cell === 'lines' || s.cell === 'open';
    return {
      s: s, env: env, k: k, P: P, W: pp.w - 2 * P, H: pp.h - 2 * P, land: pp.w > pp.h, list: list, ws: ws, we: we, col: col, stack: stack,
      latin: !!LATIN[s.lang], rtl: s.lang === 'ar', fits: [],
      mLong: M.monthNames(s.lang, 'long').map(cap), mShort: M.monthNames(s.lang, 'short').map(undot).map(cap),
      dLong: M.dayNames(s.lang, 'long', ws).map(cap), dShort: M.dayNames(s.lang, 'short', ws).map(undot).map(cap), dNarrow: M.dayNames(s.lang, 'narrow', ws).map(undot), dShortBy: dShortBy.map(cap),
      marks: markIndex(s), moon: s.moon ? moonPhases([shift(list[0], -1)].concat(list)) : null,
      photo: function (n) { return pics.length ? env.image(pics[n % pics.length]) : null; },
      hh: M.clamp(30 * k, 20, 46), gap: 4 * k, gapX: gapped ? 1.6 * k : 0, stripH: M.clamp(11 * k, 8, 16),
      smallPt: smallPt, rowH: smallPt / PT * 1.55, capPt: M.clamp(7.6 * k, 7, 10), capH: M.clamp(5.6 * k, 4.6, 8),
      footH: footH, footAll: s.footer.trim() ? footH + 2 * k : 0
    };
  }
  function scriptFonts(s) {
    var need = [], lf = LANG_FONT[s.lang];
    if (lf) need.push(lf);
    var text = [s.title, s.footer, s.listTitle, s.notesTitle].concat(s.columns).concat(s.dates.map(function (d) { return d.label; })).join(' ');
    SCRIPTS.forEach(function (x) { if (x[0].test(text) && need.indexOf(x[1]) < 0) need.push(x[1]); });
    return need;
  }
  function yearShape(n, land) {
    n = Math.min(n, 12);
    var cols = land ? (n <= 3 ? n : n <= 6 ? 3 : 4) : (n <= 2 ? 1 : n <= 6 ? 2 : 3);
    return { cols: cols, rows: Math.ceil(n / cols) };
  }

  function render(s, env) {
    var ctx = context(s, env), per = PER_PAGE[s.layout] || 1, pages = [], list = ctx.list;
    var shape = yearShape(list.length, ctx.land);
    for (var i = 0; i < list.length; i += per) {
      var part = list.slice(i, i + per), mo = part[0];
      pages.push(s.layout === 'year' ? pageYear(ctx, part, shape) : s.layout === 'quarter' ? pageQuarter(ctx, part) : s.layout === 'photo' ? pagePhoto(ctx, mo) :
        s.layout === 'notes' ? pageNotes(ctx, mo) : s.layout === 'planner' ? pagePlanner(ctx, mo) : s.layout === 'list' ? pageList(ctx, mo) : pageMonth(ctx, mo));
      if (env.thumb) break;
    }
    return pages;
  }

  /* ---------- sample content ---------- */
  function D(date, label, kind, yearly) { return { date: date, label: label, kind: kind || 'event', yearly: !!yearly }; }
  function pics(names) { return names.map(function (n) { return { photo: 'sample:' + n }; }); }
  var FAMILY = [D('2027-01-01', 'New Year\'s Day', 'holiday', true), D('2027-01-09', 'Anika\'s birthday', 'birthday', true), D('2027-01-16', 'Dentist, 4 pm'), D('2027-01-23', 'School sports day'),
    D('2027-01-26', 'Republic Day', 'holiday', true), D('2027-02-06', 'Grandpa\'s birthday', 'birthday', true), D('2027-02-14', 'Dinner at Nani\'s'), D('2027-02-20', 'Parents\' evening'),
    D('2027-03-12', 'Rohan\'s birthday', 'birthday', true), D('2027-03-27', 'Term ends'), D('2027-04-17', 'Family trip to the hills'), D('2027-05-09', 'Mother\'s Day'),
    D('2027-06-21', 'Maya and Dev\'s anniversary', 'birthday', true), D('2027-08-15', 'Independence Day', 'holiday', true), D('2027-10-02', 'Gandhi Jayanti', 'holiday', true), D('2027-12-25', 'Christmas Day', 'holiday', true)];
  var SCHOOL = [D('2027-04-05', 'New session begins'), D('2027-04-14', 'Holiday', 'holiday'), D('2027-04-24', 'Parent teacher meeting'), D('2027-05-15', 'Summer break begins', 'holiday'),
    D('2027-06-28', 'School reopens'), D('2027-07-19', 'Unit test 1 begins'), D('2027-08-15', 'Independence Day', 'holiday', true), D('2027-09-05', 'Teachers\' Day'),
    D('2027-09-20', 'Half-yearly exams begin'), D('2027-10-02', 'Gandhi Jayanti', 'holiday', true), D('2027-11-14', 'Children\'s Day'), D('2027-12-18', 'Annual day'),
    D('2027-12-24', 'Winter break begins', 'holiday'), D('2028-01-26', 'Republic Day', 'holiday', true), D('2028-02-12', 'Sports day'), D('2028-03-06', 'Final exams begin'), D('2028-03-31', 'Results day')];
  var SHOP = [D('2027-01-01', 'Closed', 'holiday', true), D('2027-01-10', 'Stock taking'), D('2027-01-14', 'Festival offer starts'), D('2027-01-26', 'Open till 2 pm', 'holiday', true), D('2027-01-31', 'Monthly accounts'),
    D('2027-02-15', 'New stock arrives'), D('2027-03-31', 'Year-end accounts')];
  var BIRTHDAYS = [D('2027-01-04', 'Aunt Leela', 'birthday', true), D('2027-01-09', 'Anika', 'birthday', true), D('2027-01-17', 'Kabir', 'birthday', true), D('2027-01-22', 'Uncle Farid', 'birthday', true),
    D('2027-01-29', 'Meera and Sam, anniversary', 'birthday', true), D('2027-02-06', 'Grandpa', 'birthday', true), D('2027-02-19', 'Zoya', 'birthday', true), D('2027-03-12', 'Rohan', 'birthday', true),
    D('2027-04-02', 'Grandma', 'birthday', true), D('2027-05-21', 'Ishaan', 'birthday', true), D('2027-06-21', 'Maya and Dev, anniversary', 'birthday', true), D('2027-07-08', 'Tara', 'birthday', true),
    D('2027-08-30', 'Cousin Neil', 'birthday', true), D('2027-09-14', 'Priya', 'birthday', true), D('2027-10-27', 'Arjun', 'birthday', true), D('2027-11-11', 'Dadi', 'birthday', true), D('2027-12-03', 'Vikram', 'birthday', true)];
  var HINDI = [D('2027-01-01', 'नया साल', 'holiday', true), D('2027-01-09', 'अनिका का जन्मदिन', 'birthday', true), D('2027-01-14', 'मकर संक्रांति', 'holiday'), D('2027-01-23', 'स्कूल का खेल दिवस'),
    D('2027-01-26', 'गणतंत्र दिवस', 'holiday', true), D('2027-02-06', 'दादाजी का जन्मदिन', 'birthday', true), D('2027-08-15', 'स्वतंत्रता दिवस', 'holiday', true), D('2027-10-02', 'गांधी जयंती', 'holiday', true)];
  var KIDS = [D('2027-01-01', 'New Year!', 'holiday', true), D('2027-01-09', 'My birthday!', 'birthday', true), D('2027-01-15', 'Swimming'), D('2027-01-23', 'Sports day'), D('2027-01-30', 'Zoo trip')];
  var OFFICE = [D('2027-01-01', 'Office closed', 'holiday', true), D('2027-01-11', 'Quarter planning'), D('2027-01-18', 'Office closed', 'holiday'), D('2027-01-29', 'Payroll'), D('2027-02-26', 'Payroll'), D('2027-03-31', 'Quarter ends')];

  var DEFAULTS = {
    paper: 'a4', orientation: 'landscape', accent: '#C2410C', font: 'Inter',
    layout: 'month', title: 'The Mehra family', year: 2027, firstMonth: '1', months: 12, lang: 'en',
    weekStart: 'mon', weekend: 'satsun', shade: true, weekNumbers: false, neighbours: true, miniMonths: true, moon: false,
    header: 'plain', cell: 'boxed', numPos: 'left', numSize: 'medium', inkSaver: false,
    dates: FAMILY, eventList: false, listTitle: 'Dates this month', notesTitle: 'Notes', footer: '', columns: [],
    photoMode: 'one', photo: '', photos: [], photoPlace: 'top'
  };

  var TEMPLATES = [
    { id: 'clean-wall', name: 'Clean wall calendar', group: 'Home', note: 'A month to a page with room to write', spec: {} },
    { id: 'photo-family', name: 'Photo family calendar', group: 'Home', note: 'A new photo every month',
      spec: { layout: 'photo', orientation: 'portrait', photoMode: 'each', photos: pics(['garden-01', 'nature-01', 'travel-01', 'sky-01', 'garden-03', 'travel-04', 'nature-02', 'sky-03', 'still-01', 'travel-06', 'garden-05', 'street-01']),
        header: 'centre', cell: 'lines', font: 'Fraunces', accent: '#0F766E', shade: false, numSize: 'medium', title: 'The Mehra family' } },
    { id: 'birthday-calendar', name: 'Birthday calendar', group: 'Home', note: 'Yearly dates listed beside each month',
      spec: { layout: 'notes', orientation: 'landscape', title: 'Birthdays and anniversaries', dates: BIRTHDAYS, eventList: true, listTitle: 'This month', notesTitle: 'Gift ideas', header: 'centre', font: 'Lora',
        accent: '#BE185D', cell: 'dots', weekStart: 'sun', numSize: 'small', miniMonths: false } },
    { id: 'kids-numbers', name: 'Kids\' big numbers', group: 'Home', note: 'Huge dates for small readers',
      spec: { title: 'Aarav\'s calendar', font: 'Fredoka', accent: '#7C3AED', header: 'number', cell: 'open', numPos: 'centre', numSize: 'huge', weekStart: 'sun', miniMonths: false, neighbours: false, dates: KIDS } },
    { id: 'school-year', name: 'School year calendar', group: 'School', note: 'April to March with term dates',
      spec: { orientation: 'portrait', title: 'Greenfield Public School', firstMonth: '4', dates: SCHOOL, eventList: true, listTitle: 'Dates to remember', header: 'band', accent: '#1D4ED8', font: 'Poppins',
        weekend: 'sun', footer: 'Greenfield Public School  ·  Academic calendar 2027-28  ·  Dates may change, please check the notice board' } },
    { id: 'academic-poster', name: 'Academic year poster', group: 'School', note: 'July to June on one page',
      spec: { layout: 'year', orientation: 'landscape', title: 'Hillside College academic year', firstMonth: '7', accent: '#0F766E', font: 'Montserrat', header: 'band', weekend: 'sun',
        dates: [D('2027-07-12', 'Term 1 begins'), D('2027-09-20', 'Mid-term exams'), D('2027-10-25', 'Autumn break', 'holiday'), D('2027-12-17', 'Term 1 ends'), D('2028-01-10', 'Term 2 begins'), D('2028-03-13', 'Spring break', 'holiday'),
          D('2028-05-08', 'Final exams'), D('2028-06-16', 'Graduation day')], eventList: true, listTitle: 'Key dates' } },
    { id: 'year-poster', name: 'Year at a glance', group: 'Office', note: 'Twelve months on one page',
      spec: { layout: 'year', orientation: 'portrait', title: 'Year planner', accent: '#B91C1C', font: 'Outfit', dates: [D('2027-01-01', 'New Year\'s Day', 'holiday', true), D('2027-12-25', 'Christmas Day', 'holiday', true)] } },
    { id: 'office-weeks', name: 'Office week numbers', group: 'Office', note: 'US Letter, Sunday start, week numbers',
      spec: { paper: 'letter', title: 'Northgate Dental', weekStart: 'sun', weekNumbers: true, accent: '#0369A1', font: 'Inter', header: 'centre', numPos: 'right', numSize: 'small', dates: OFFICE, moon: true } },
    { id: 'desk-quarter', name: 'Desk quarter view', group: 'Office', note: 'Three months side by side',
      spec: { layout: 'quarter', orientation: 'landscape', title: 'Quarter planner', accent: '#334155', font: 'Jost', dates: OFFICE, weekNumbers: true, neighbours: false, numSize: 'large' } },
    { id: 'planner-strip', name: 'Monthly planner page', group: 'Office', note: 'Small months and lines to write on',
      spec: { layout: 'planner', orientation: 'portrait', title: 'Monthly planner', accent: '#0F766E', font: 'Outfit', header: 'plain', notesTitle: 'Plans and notes', eventList: true, listTitle: 'Do not forget' } },
    { id: 'roster-list', name: 'Duty roster list', group: 'Office', note: 'One line a day with columns to fill in',
      spec: { layout: 'list', orientation: 'portrait', title: 'Sunrise Clinic duty roster', months: 3, columns: ['Morning', 'Evening', 'Night'], accent: '#0E7490', font: 'Inter', header: 'band', miniMonths: false,
        dates: [D('2027-01-01', 'Closed', 'holiday', true), D('2027-01-26', 'Half day', 'holiday', true), D('2027-01-15', 'Staff meeting')] } },
    { id: 'shop-band', name: 'Shop calendar', group: 'Shop', note: 'Your shop name on every month',
      spec: { title: 'Mehta General Store', header: 'band', accent: '#B91C1C', font: 'Poppins', numSize: 'large', weekStart: 'sun', weekend: 'sun', dates: SHOP, miniMonths: true,
        footer: 'Mehta General Store  ·  14 Station Road  ·  Open 9 am to 9 pm  ·  Phone 98765 00000' } },
    { id: 'colour-block', name: 'Bold colour block', group: 'Looks', note: 'A strong panel of colour, no photo needed',
      spec: { layout: 'photo', photoPlace: 'side', orientation: 'landscape', title: 'Studio Nila', accent: '#1E3A8A', font: 'Oswald', cell: 'lines', shade: false, numSize: 'large', dates: OFFICE } },
    { id: 'minimal-lines', name: 'Minimal lines', group: 'Looks', note: 'Thin rules and plenty of white',
      spec: { orientation: 'portrait', title: '', accent: '#16131C', font: 'Jost', cell: 'lines', shade: false, neighbours: false, miniMonths: false, numSize: 'small', dates: [] } },
    { id: 'photo-desk', name: 'Photo beside the month', group: 'Looks', note: 'One favourite photo for the whole year',
      spec: { layout: 'photo', photoPlace: 'side', orientation: 'landscape', photoMode: 'one', photo: 'sample:travel-01', title: 'Lakeside Homestay', accent: '#9A3412', font: 'Playfair Display', header: 'plain', cell: 'dots',
        numPos: 'right', dates: [] } },
    { id: 'hindi-months', name: 'Hindi month names', group: 'Languages', note: 'महीनों और दिनों के नाम हिंदी में',
      spec: { lang: 'hi', title: 'मेहरा परिवार', font: 'Poppins', accent: '#C2410C', header: 'band', weekStart: 'sun', weekend: 'sun', numSize: 'large', dates: HINDI, eventList: true, listTitle: 'इस महीने', notesTitle: 'नोट्स' } }
  ];

  function controls(s) {
    var months = monthsOf(s);
    function is() { var a = arguments; return function (x) { for (var i = 0; i < a.length; i++) if (x.layout === a[i]) return true; return false; }; }
    return [
      { id: 'title', type: 'text', label: 'Title', group: 'Content', max: 120, placeholder: 'Family, school or shop name' },
      { id: 'year', type: 'number', label: 'Year', group: 'Content', min: 1900, max: 2200, step: 1 },
      { id: 'firstMonth', type: 'select', label: 'First month', group: 'Content', help: 'Pick April or July for a school year.', options: EN_MONTHS.map(function (n, i) { return [String(i + 1), n]; }) },
      { id: 'months', type: 'number', label: 'How many months', group: 'Content', min: 1, max: 18, step: 1 },
      { id: 'lang', type: 'select', label: 'Language of months and days', group: 'Content', options: LANGS },
      { id: 'dates', type: 'rows', label: 'Dates to mark', group: 'Content', max: 200, addLabel: 'Add a date', help: 'Holidays, birthdays and events are printed inside the day.',
        blank: { date: months[0].y + '-' + p2(months[0].m + 1) + '-01', label: '', kind: 'event', yearly: false },
        itemLabel: function (it) { return (it.label || 'New date') + (it.date ? ', ' + it.date.slice(8, 10) + '/' + it.date.slice(5, 7) : ''); },
        fields: [{ id: 'date', type: 'date', label: 'Date' }, { id: 'label', type: 'text', label: 'What is it', max: 80, placeholder: 'Sports day' },
          { id: 'kind', type: 'select', label: 'Kind', options: [['holiday', 'Holiday'], ['birthday', 'Birthday'], ['event', 'Event']] }, { id: 'yearly', type: 'toggle', label: 'Every year' }] },
      { id: 'addSamples', type: 'action', label: 'Add sample dates', group: 'Content', run: function (x) {
        var y = monthsOf(x)[0], a = y.y + '-' + p2(y.m + 1) + '-';
        return { dates: x.dates.concat([D(a + '01', 'First day', 'event'), D(a + '08', 'Asha\'s birthday', 'birthday', true), D(a + '15', 'Holiday', 'holiday'), D(a + '22', 'Parents\' evening', 'event')]).slice(0, 200) };
      } },
      { id: 'sortDates', type: 'action', label: 'Sort the dates', group: 'Content', run: function (x) {
        return { dates: x.dates.slice().sort(function (p, q) { return (p.yearly ? p.date.slice(5) : p.date) < (q.yearly ? q.date.slice(5) : q.date) ? -1 : 1; }) };
      } },
      { id: 'eventList', type: 'toggle', label: 'List the dates on the page', group: 'Content', when: is('month', 'photo', 'notes', 'planner', 'year') },
      { id: 'listTitle', type: 'text', label: 'Heading for the list of dates', group: 'Content', max: 60, when: function (x) { return x.eventList && is('month', 'photo', 'notes', 'planner', 'year')(x); } },
      { id: 'notesTitle', type: 'text', label: 'Heading for the notes', group: 'Content', max: 60, when: is('notes', 'planner', 'quarter', 'photo') },
      { id: 'columns', type: 'lines', label: 'Columns to fill in', group: 'Content', max: 6, rows: 3, placeholder: 'Morning', help: 'One per line, such as Morning, Evening, Night.', when: is('list') },
      { id: 'footer', type: 'text', label: 'Line at the foot of the page', group: 'Content', max: 200, placeholder: 'Address, phone number or a saying' },

      { id: 'layout', type: 'select', label: 'Kind of calendar', group: 'Layout', options: [['month', 'One month a page'], ['photo', 'Photo calendar'], ['year', 'Year on one page'], ['notes', 'Month with notes'],
        ['quarter', 'Three months a page'], ['planner', 'Planner page'], ['list', 'List, one line a day']] },
      { id: 'photoPlace', type: 'select', label: 'Photo goes', group: 'Layout', options: [['top', 'On top'], ['side', 'Beside']], when: is('photo') },
      { id: 'photoMode', type: 'select', label: 'Photos', group: 'Layout', options: [['one', 'One for every month'], ['each', 'A different one each month']], when: is('photo') },
      { id: 'photo', type: 'image', label: 'Photo', group: 'Layout', samples: SAMPLE_PHOTOS, when: function (x) { return x.layout === 'photo' && x.photoMode === 'one'; } },
      { id: 'photos', type: 'rows', label: 'Photos, in month order', group: 'Layout', max: 18, addLabel: 'Add a photo', blank: { photo: '' }, help: 'With fewer photos than months, they repeat.',
        when: function (x) { return x.layout === 'photo' && x.photoMode === 'each'; },
        itemLabel: function (it, i) { var mo = months[i % months.length]; return EN_MONTHS[mo.m] + (it.photo ? '' : ', no photo yet'); },
        fields: [{ id: 'photo', type: 'image', label: 'Photo', samples: SAMPLE_PHOTOS }] },
      { id: 'weekStart', type: 'select', label: 'Week starts on', group: 'Layout', options: [['sun', 'Sunday'], ['mon', 'Monday'], ['sat', 'Saturday']] },
      { id: 'weekend', type: 'select', label: 'Weekend days', group: 'Layout', options: [['satsun', 'Sat and Sun'], ['sun', 'Sunday only'], ['frisat', 'Fri and Sat']] },
      { id: 'shade', type: 'toggle', label: 'Shade the weekend', group: 'Layout' },
      { id: 'weekNumbers', type: 'toggle', label: 'Week numbers', group: 'Layout', when: is('month', 'photo', 'notes', 'quarter') },
      { id: 'neighbours', type: 'toggle', label: 'Show days of the months before and after', group: 'Layout', when: is('month', 'photo', 'notes', 'quarter') },
      { id: 'miniMonths', type: 'toggle', label: 'Small months in the heading', group: 'Layout', help: 'The month before and the month after.', when: is('month', 'notes', 'list') },
      { id: 'moon', type: 'toggle', label: 'Moon phases', group: 'Layout', help: 'New moon, full moon and the quarters, worked out for each year.', when: is('month', 'photo', 'notes', 'quarter', 'list') },

      { id: 'header', type: 'select', label: 'Heading style', group: 'Look', options: [['plain', 'Simple'], ['band', 'Colour band'], ['centre', 'Centred'], ['number', 'Big number']] },
      { id: 'cell', type: 'select', label: 'Day boxes', group: 'Look', options: [['boxed', 'Boxes'], ['lines', 'Lines'], ['dots', 'Dots'], ['open', 'Tiles']], when: is('month', 'photo', 'notes', 'quarter') },
      { id: 'numPos', type: 'select', label: 'Date number sits', group: 'Look', options: [['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']], when: is('month', 'photo', 'notes', 'quarter') },
      { id: 'numSize', type: 'select', label: 'Date number size', group: 'Look', options: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['huge', 'Huge']], when: is('month', 'photo', 'notes', 'quarter') },
      { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: ['#C2410C', '#B91C1C', '#BE185D', '#7C3AED', '#1D4ED8', '#0369A1', '#0F766E', '#4D7C0F', '#334155', '#16131C'] },
      { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },
      { id: 'inkSaver', type: 'toggle', label: 'Save ink', group: 'Look', help: 'Swaps solid colour for outlines and lighter shading.' },

      { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5'], ['a3', 'A3']] },
      { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
    ];
  }

  M.define({
    id: 'calendar',
    css: 'assets/css/mini/calendar.css',
    defaults: DEFAULTS,
    shapes: { dates: { date: '', label: '', kind: 'event', yearly: false }, photos: { photo: '' }, columns: '' },
    maxItems: { dates: 200, photos: 18, columns: 6 },
    maxPages: 18,
    fonts: function (s) {
      var f = String(s.font || 'Inter'), out = [[f, 400], [f, 700]];
      scriptFonts(s).forEach(function (x) { out.push([x, 400], [x, 700]); });
      return out;
    },
    templates: TEMPLATES,
    controls: controls,
    clean: function (s) {
      s.year = M.clamp(Math.round(s.year) || 2027, 1900, 2200);
      s.months = M.clamp(Math.round(s.months) || 12, 1, 18);
      s.font = String(s.font || '').replace(/["\\;{}<>]/g, '').trim().slice(0, 60) || 'Inter';
      s.dates.forEach(function (d) { if (KINDS.indexOf(d.kind) < 0) d.kind = 'event'; if (d.date && !M.date(d.date)) d.date = ''; });
      return s;
    },
    title: function (s) { return 'Calendar ' + yearLabel(monthsOf(s)); },
    render: render
  });
})();

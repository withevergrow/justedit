/* JustEdit mini app: Planner maker (docs/MINIAPPS.md). Pages people print and fill in by hand: a day, a week, a month,
   habits, lists, meals, study, homework, a budget, a lesson plan, meeting notes, Cornell notes, a reading log, a goal.
   Every page is one sheet whose boxes share the room left under the heading. Rulings are real elements, counted from the
   measured size of each writing area, so lines are evenly spaced, run edge to edge and print sharp.
   Nothing is read from the clock: dates only appear when the person gives a start date. ES2018. */
(function () {
  'use strict';
  var M = window.LE && window.LE.mini;
  if (!M) return;
  var PX = 96 / 25.4;      /* CSS pixels in a millimetre */

  var KINDS = [
    ['daily', 'Daily planner'], ['weekly', 'Weekly planner'], ['monthly', 'Monthly overview'], ['habit', 'Habit tracker'],
    ['todo', 'To-do list'], ['meal', 'Meal planner'], ['study', 'Study planner'], ['homework', 'Homework tracker'],
    ['budget', 'Budget tracker'], ['lesson', 'Lesson plan'], ['meeting', 'Meeting notes'], ['cornell', 'Cornell notes'],
    ['reading', 'Reading log'], ['goal', 'Goal planner']
  ];
  var FONTS = ['Inter', 'Nunito', 'Poppins', 'Outfit', 'Quicksand', 'DM Sans', 'Fraunces', 'Lora', 'Playfair Display', 'Patrick Hand'];
  var LANGS = [['en-GB', 'English'], ['hi', 'Hindi (हिन्दी)'], ['bn', 'Bengali (বাংলা)'], ['ta', 'Tamil (தமிழ்)'], ['es', 'Spanish (Español)'],
    ['fr', 'French (Français)'], ['de', 'German (Deutsch)'], ['pt', 'Portuguese (Português)'], ['ar', 'Arabic (العربية)'],
    ['id', 'Indonesian (Bahasa Indonesia)'], ['zh', 'Chinese (中文)'], ['ja', 'Japanese (日本語)']];
  var SWATCHES = ['#3D4DB7', '#0F766E', '#B45309', '#BE123C', '#7C3AED', '#0369A1', '#4D7C0F', '#16131C'];

  var DEF = {
    paper: 'a4', orientation: 'portrait', accent: '#3D4DB7', font: 'Inter',
    kind: 'daily', title: '',
    start: '', copies: 1, lang: 'en-GB', weekStart: 'mon',
    ruling: 'lined', spacing: 8, binding: 'none', header: 'underline', tint: false,
    /* daily */
    schedule: true, firstHour: 6, lastHour: 21, step: '30', clock: '12', priorities: 3, water: true, mood: true, mealLine: true,
    dailyNames: ['Schedule', 'Top three', 'To do', 'Notes', 'Water', 'Mood', 'Meals'],
    /* weekly */
    weekLayout: 'list', weekend: 'full', weekSide: ['Goals this week', '[] To do', 'Notes'],
    /* monthly */
    monthRows: '5', monthStrip: 'bottom', monthBoxes: ['Goals', 'Do not forget', 'Notes'],
    /* habit */
    habits: ['Drink eight glasses of water', 'Read for 20 minutes', 'Walk 30 minutes', 'In bed by 10:30', 'No phone at dinner', 'Tidy for ten minutes'],
    habitDays: '31', habitRows: 14, habitGoal: true,
    /* to-do */
    todoItems: [], todoCols: '1', todoPriority: true, todoDue: true,
    /* meals */
    meals: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'], mealShop: true,
    /* study */
    subjects: ['Maths', 'Science', 'English', 'History', 'Geography', 'Hindi'],
    blocks: ['6:00 to 7:00', '7:00 to 8:00', '4:00 to 5:00', '5:00 to 6:00', '6:30 to 7:30', '8:00 to 9:00'],
    studyExam: true, studyLearned: true,
    /* homework */
    hwCols: ['Subject', 'Homework', 'Set on', 'Due', 'Done'], hwTick: true,
    /* budget */
    budgetCols: ['Date', 'Item', 'Category', 'Amount'], budgetBoxes: ['Money in', 'Money out', 'Left over'], budgetTotal: true, budgetGoal: true,
    /* lesson */
    lessonParts: ['Objective', 'Materials', 'Starter', 'Main activity', 'Plenary', 'Homework', 'Reflection'], lessonBig: 4,
    /* meeting */
    meetBoxes: ['Agenda', 'Notes', 'Decisions'], meetBig: 2, meetActions: true,
    /* Cornell */
    cornellNames: ['Questions and key words', 'Notes', 'Summary'], cueWidth: 32, summary: 18,
    /* reading */
    readCols: ['Date', 'Book title', 'Author', 'Pages', 'Rating'], readStars: true,
    /* goal */
    goalNames: ['My goal', 'Why it matters', 'Steps to get there', 'What could get in the way', 'How I will celebrate']
  };

  /* ---------- small helpers ---------- */
  function kindName(k) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1]; return KINDS[0][1]; }
  function txt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 240); }
  /* names(list, standard) → one name for each standard place; an empty line keeps the standard name */
  function names(v, d) { return d.map(function (x, i) { return txt(v && v[i]) || x; }); }
  /* list(list, fallback, max) → the lines a person typed, without the empty ones */
  function list(v, d, max) { var out = (v || []).map(txt).filter(Boolean); if (!out.length && d) out = d.slice(); return out.slice(0, max || 40); }
  /* "[] To do" → a box of tick lines called "To do" */
  function boxName(t) { var m = /^\[\s*\]\s*(.*)$/.exec(t); return m ? { tick: true, name: m[1] || 'To do' } : { tick: false, name: t }; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function shift(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function fmt(lang, o, d) { try { return new Intl.DateTimeFormat(lang, o).format(d); } catch (e) { return M.iso(d); } }
  function ensure(c, min) { var x = c, i = 0; while (M.contrast(x, '#FFFFFF') < min && i++ < 14) x = M.darken(x, 0.12); return x; }
  function weekStart(s) { return s.weekStart === 'sun' ? 0 : 1; }

  function add(parent, tag, cls, text) { var n = M.el(tag, cls, text); parent.appendChild(n); return n; }
  function grow(n, fr) { n.style.flex = fr + ' 1 0mm'; return n; }
  function fix(n, mm) { n.style.flex = '0 1 ' + r2(mm) + 'mm'; return n; }
  function share(n, pc) { n.style.flex = '0 1 ' + pc + '%'; return n; }

  /* ---------- the sheet: margins, heading, the body that everything shares ---------- */
  function context(s, env) {
    var pp = env.paper, small = pp.id === 'a5', base = small ? 8 : 10, extra = small ? 8 : 9;
    var pad = [base, base, base, base];
    if (s.binding === 'top') pad[0] += extra;
    if (s.binding === 'right') pad[1] += extra;
    if (s.binding === 'left') pad[3] += extra;
    var gap = small ? 3 : 4, hh = small ? 13 : 15;
    return {
      s: s, env: env, pp: pp, small: small, pad: pad, gap: gap, jobs: [],
      W: pp.w - pad[1] - pad[3], H: pp.h - pad[0] - pad[2], bodyH: pp.h - pad[0] - pad[2] - hh - gap,
      title: txt(s.title) || kindName(s.kind),
      line: ensure(s.accent, 2.4), label: ensure(s.accent, 4.5), on: M.readable(s.accent), tintBg: M.lighten(s.accent, 0.88),
      edge: '#85828F'
    };
  }
  function sheet(C, meta) {
    var s = C.s;
    var pg = C.env.page({ pad: C.pad, label: C.title, cls: 'pl-k-' + s.kind + ' pl-hd-' + s.header + (s.tint ? ' pl-tint' : '') + (C.small ? ' pl-small' : '') });
    pg.style.fontFamily = '"' + s.font + '", var(--mp-font)';
    pg.style.setProperty('--pl-acc', C.line);
    pg.style.setProperty('--pl-label', C.label);
    pg.style.setProperty('--pl-on', C.on);
    pg.style.setProperty('--pl-tint', C.tintBg);
    var head = add(pg, 'header', 'pl-head');
    var t = add(head, 'div', 'pl-title', C.title);
    if (meta && meta.length) { var m = add(head, 'div', 'pl-meta'); meta.forEach(function (n) { m.appendChild(n); }); }
    return { page: pg, body: C.env.body(pg, 'pl-body'), title: t };
  }
  /* Measure every writing area once the page is laid out at its real size, then draw the rulings and table rows. */
  function finish(C, sh) {
    C.env.mount(sh.page);
    var jobs = C.jobs;
    C.jobs = [];
    var dims = jobs.map(function (j) { var r = j.n.getBoundingClientRect(); return [r.width / PX, r.height / PX]; });
    jobs.forEach(function (j, i) { j.f(dims[i][0], dims[i][1]); });
    C.env.fit(sh.title, C.small ? 18 : 22, 10);
    return sh.page;
  }

  /* ---------- pieces ---------- */
  function field(label, mm) {
    var f = M.el('div', 'pl-f');
    add(f, 'span', 'pl-fl', label);
    var u = add(f, 'span', 'pl-fu');
    if (mm) u.style.width = mm + 'mm';
    return f;
  }
  function value(text) { var f = M.el('div', 'pl-f'); add(f, 'span', 'pl-fv', text); return f; }
  /* A full-width row of "Label ______" fields. fields: [[label, share], ...] */
  function info(parent, fields) {
    var r = add(parent, 'div', 'pl-info');
    fields.forEach(function (f) { var x = field(f[0]); x.style.flex = (f[1] || 1) + ' 1 0mm'; r.appendChild(x); });
    return r;
  }
  function panel(parent, title, extra, cls) {
    var box = add(parent, 'div', 'pl-box' + (cls ? ' ' + cls : ''));
    if (title != null) {
      var h = add(box, 'div', 'pl-h');
      add(h, 'span', 'pl-ht', title);
      if (extra) add(h, 'span', 'pl-hx', extra);
    }
    return { box: box, w: add(box, 'div', 'pl-w') };
  }
  function icon(C, w, h, vb, kids) { return C.env.svg('svg', { viewBox: vb, width: w + 'mm', height: h + 'mm', 'aria-hidden': 'true' }, kids); }
  function glass(C) {
    return icon(C, 3.8, 4.8, '0 0 10 12.6', [C.env.svg('path', { d: 'M1.2 1h7.6l-1.1 10.6H2.3z', fill: 'none', stroke: C.edge, 'stroke-width': 0.8, 'stroke-linejoin': 'round' })]);
  }
  var MOUTHS = ['M3.9 8.9Q6 6.7 8.1 8.9', 'M4 8.5Q6 7.5 8 8.5', 'M4 8.1H8', 'M4 7.6Q6 8.9 8 7.6', 'M3.6 7.2Q6 10 8.4 7.2'];
  function face(C, i) {
    var sv = C.env.svg;
    return icon(C, 6, 6, '0 0 12 12', [
      sv('circle', { cx: 6, cy: 6, r: 5.2, fill: 'none', stroke: C.edge, 'stroke-width': 0.6 }),
      sv('circle', { cx: 4.2, cy: 4.9, r: 0.6, fill: C.edge }), sv('circle', { cx: 7.8, cy: 4.9, r: 0.6, fill: C.edge }),
      sv('path', { d: MOUTHS[i], fill: 'none', stroke: C.edge, 'stroke-width': 0.6, 'stroke-linecap': 'round' })
    ]);
  }
  function stars(C, host) {
    var b = add(host, 'span', 'pl-stars');
    for (var i = 0; i < 5; i++) {
      b.appendChild(icon(C, 4, 4, '0 0 10 10', [C.env.svg('path', { d: 'M5 .9l1.25 2.8 3.05.3-2.3 2.05.66 3L5 7.5 2.34 9.05l.66-3L.7 4l3.05-.3z', fill: 'none', stroke: C.edge, 'stroke-width': 0.65, 'stroke-linejoin': 'round' })]));
    }
  }
  function progress(parent) {
    var p = add(parent, 'div', 'pl-prog');
    for (var i = 1; i <= 10; i++) add(p, 'span', 'pl-pg', String(i * 10));
    return p;
  }

  /* rule(C, area, { kind, s, rows, texts, open }): fills a writing area once its size is known.
     kind: the page's ruling, or 'tick' (lines with a tick box) or 'num' (numbered lines). open: the area's bottom edge is
     drawn by what comes under it, so no closing line or frame. */
  function rule(C, w, o) {
    o = o || {};
    var kind = o.kind || C.s.ruling, sp = o.s || C.s.spacing;
    if (kind === 'tick') sp = Math.max(sp, 6.5);
    C.jobs.push({ n: w, f: function (wm, hm) {
      var i, n, m, r;
      if (kind === 'lined' || kind === 'tick' || kind === 'num') {
        n = o.rows || Math.max(1, Math.floor((hm + 0.05) / sp));
        for (i = 0; i < n; i++) {
          r = add(w, 'div', 'pl-ln');
          if (kind === 'tick') add(r, 'span', 'pl-cb');
          if (kind === 'num') add(r, 'span', 'pl-no', String(i + 1));
          if (o.texts && o.texts[i]) add(r, 'span', 'pl-lt', o.texts[i]);
        }
        if (o.open) w.classList.add('pl-w-open');
      } else if (kind === 'dotted') {
        m = Math.max(1, Math.round(wm / sp)); n = Math.max(1, Math.round(hm / sp));
        w.classList.add('pl-w-dots');
        w.style.backgroundSize = r2(wm / m) + 'mm ' + r2(hm / n) + 'mm';
      } else if (kind === 'squared') {
        m = Math.max(1, Math.round(wm / sp)); n = Math.max(1, Math.round(hm / sp));
        for (i = 0; i < n; i++) add(w, 'div', 'pl-sr');
        var cols = add(w, 'div', 'pl-sc');
        for (i = 0; i < m; i++) add(cols, 'span', 'pl-sv');
        w.classList.add(o.open ? 'pl-w-open' : 'pl-w-frame');
      } else if (!o.open) {
        w.classList.add('pl-w-frame');
      }
    } });
  }

  /* A ruled table. cols: [{ name, w (mm) | fr, type: 'tick' | 'stars' | 'num', cls }]. The rows share the height evenly:
     as many as fit at rowH, or exactly o.rows. texts(row, col) gives printed text. total: the last row is a totals row. */
  function tableInto(C, host, o, wm, hm) {
    var cols = o.cols, headH = o.head === false ? 0 : 7, fixed = 0, flexes = 0;
    cols.forEach(function (c) { if (c.w) fixed += c.w; else flexes++; });
    var room = flexes ? wm * (o.maxFixed || 0.62) : wm, k = fixed > room ? room / fixed : 1;
    function cells(row, fn) {
      cols.forEach(function (c, ci) {
        var td = add(row, 'div', 'pl-td' + (c.cls ? ' ' + c.cls : ''));
        td.style.flex = c.w ? '0 0 ' + r2(c.w * k) + 'mm' : (c.fr || 1) + ' 1 0mm';
        fn(td, c, ci);
      });
    }
    host.classList.add('pl-t');
    if (headH) cells(add(host, 'div', 'pl-tr pl-th'), function (td, c) { if (c.name) add(td, 'span', 'pl-tx', c.name); });
    else host.classList.add('pl-t-nohead');
    var bodyH = hm - headH, sp = Math.max(o.rowH || C.s.spacing, 5);
    var n = o.rows || Math.max(1, Math.floor((bodyH + 0.05) / sp));
    if (o.min) n = Math.max(n, Math.min(o.min, Math.floor(bodyH / 5)));
    var tb = add(host, 'div', 'pl-tb');
    function cell(i) {
      return function (td, c, ci) {
        var t = o.texts ? o.texts(i, ci) : '';
        if (c.type === 'tick') add(td, 'span', 'pl-cb');
        else if (c.type === 'stars') stars(C, td);
        else if (c.type === 'num') add(td, 'span', 'pl-tx', String(i + 1));
        else if (t) add(td, 'span', 'pl-tx', t);
      };
    }
    for (var i = 0; i < n; i++) {
      var tot = o.total && i === n - 1 && n > 1;
      cells(add(tb, 'div', 'pl-tr' + (tot ? ' pl-tot' : '')), tot ? function (td, c, ci) { if (ci === cols.length - 2) add(td, 'span', 'pl-tx', o.total); } : cell(i));
    }
    return n;
  }
  function table(C, host, o) { C.jobs.push({ n: host, f: function (wm, hm) { tableInto(C, host, o, wm, hm); } }); }

  /* A titled box of lines in the page's ruling; "[] name" makes tick lines. top: the coloured rule sits above the name. */
  function sideBox(C, parent, raw, top) {
    var b = boxName(raw), p = panel(parent, b.name, '', top ? 'pl-box-top' : '');
    grow(p.box, 1);
    rule(C, p.w, b.tick ? { kind: 'tick' } : {});
    return p;
  }

  /* ---------- the pages ---------- */
  function hourLabel(h, clock) {
    if (clock === '24') return (h < 10 ? '0' : '') + h + ':00';
    return (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
  }
  function schedule(C, w) {
    var s = C.s, half = s.step === '30';
    w.classList.add('pl-sch');
    for (var h = s.firstHour; h <= s.lastHour; h++) {
      var r = add(w, 'div', 'pl-hr');
      add(r, 'span', 'pl-hl', hourLabel(h, s.clock));
      var c = add(r, 'div', 'pl-hc');
      if (half) add(c, 'span', 'pl-hs pl-hs-half');
      add(c, 'span', 'pl-hs');
    }
  }

  function kDaily(C, date) {
    var s = C.s, nm = names(s.dailyNames, DEF.dailyNames), land = C.pp.landscape, i;
    var meta;
    if (date) meta = [value(fmt(s.lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, date))];
    else {
      var dow = M.el('div', 'pl-dow');
      M.dayNames(s.lang, 'narrow', weekStart(s)).forEach(function (d) { add(dow, 'span', 'pl-dw', d); });
      meta = [field('Date', C.small ? 22 : 34), dow];
    }
    var sh = sheet(C, meta), main = grow(add(sh.body, 'div', 'pl-row'), 1);
    var ncol = s.schedule && land ? 3 : 2, colW = (C.W - C.gap * (ncol - 1)) / ncol, wide = colW >= 87;
    if (s.schedule) { var sc = panel(main, nm[0]); grow(sc.box, land ? 1 : 0.86); schedule(C, sc.w); }
    var a = grow(add(main, 'div', 'pl-col'), 1);
    var b = s.schedule && !land ? a : grow(add(main, 'div', 'pl-col'), 1);
    if (s.priorities > 0) { var p = panel(a, nm[1]); fix(p.box, 7 + s.priorities * 9); rule(C, p.w, { kind: 'num', rows: s.priorities }); }
    var td = panel(a, nm[2]); grow(td.box, 1.25); rule(C, td.w, { kind: 'tick' });
    var no = panel(b, nm[3]); grow(no.box, 1); rule(C, no.w);
    var tw = [];
    if (s.water) tw.push([nm[4], function (host) { for (var g = 0; g < 8; g++) host.appendChild(glass(C)); }]);
    if (s.mood) tw.push([nm[5], function (host) { for (var f = 0; f < 5; f++) host.appendChild(face(C, f)); }]);
    if (tw.length && wide) {
      var tr = fix(add(b, 'div', 'pl-row'), 17);
      tw.forEach(function (t) { var q = panel(tr, t[0]); grow(q.box, 1); q.w.classList.add('pl-icons', 'pl-icons-wide'); t[1](q.w); });
    } else {
      tw.forEach(function (t) { var r = fix(add(b, 'div', 'pl-trk'), 9); add(r, 'span', 'pl-ht', t[0]); t[1](add(r, 'div', 'pl-icons')); });
    }
    if (s.mealLine) {
      var ml = list(s.meals, DEF.meals, 6), per = wide ? 2 : 1, mp = panel(b, nm[6]);
      fix(mp.box, 7 + Math.ceil(ml.length / per) * 8.5);
      mp.w.classList.add('pl-meals');
      for (i = 0; i < ml.length; i++) { var it = add(mp.w, 'div', 'pl-ml' + (per === 2 ? ' pl-ml-half' : '')); add(it, 'span', 'pl-fl', ml[i]); }
    }
    return finish(C, sh);
  }

  function kWeekly(C, date) {
    var s = C.s, shared = s.weekend === 'share', ws = shared ? 1 : weekStart(s), i;
    if (date) date = shift(date, -((date.getDay() - ws + 7) % 7));
    var meta = date ? [value(fmt(s.lang, { day: 'numeric', month: 'short' }, date) + ' - ' + fmt(s.lang, { day: 'numeric', month: 'short', year: 'numeric' }, shift(date, 6)))]
      : [field('Week of', C.small ? 26 : 38)];
    var sh = sheet(C, meta), body = sh.body, lay = s.weekLayout;
    var side = list(s.weekSide, null, 4);
    var long = M.dayNames(s.lang, 'long', ws), short = M.dayNames(s.lang, 'short', ws), days = [];
    for (i = 0; i < 7; i++) days.push({ long: long[i], short: short[i], date: date ? fmt(s.lang, { day: 'numeric', month: 'short' }, shift(date, i)) : '' });
    var cells = shared ? days.slice(0, 5).map(function (d) { return [d]; }).concat([[days[5], days[6]]]) : days.map(function (d) { return [d]; });
    function dayPanel(parent, d, tight) { var p = panel(parent, tight ? d.short : d.long, d.date); grow(p.box, 1); rule(C, p.w); return p; }
    function cellInto(parent, cell, tight) {
      if (cell.length === 1) return dayPanel(parent, cell[0], tight);
      var c = grow(add(parent, 'div', 'pl-col'), 1);
      cell.forEach(function (d) { dayPanel(c, d, tight); });
      return c;
    }
    if (lay === 'list') {
      var main = grow(add(body, 'div', 'pl-row'), 1), dl = grow(add(main, 'div', 'pl-days'), 1);
      var sideW = side.length ? 0.31 : 0, gw = C.small ? 19 : 26, tight = C.small;
      cells.forEach(function (cell) {
        var r = add(dl, 'div', 'pl-dayrow');
        cell.forEach(function (d) {
          var g = add(r, 'div', 'pl-gut');
          g.style.flex = '0 0 ' + (cell.length > 1 && !tight ? gw - 4 : gw) + 'mm';
          add(g, 'div', 'pl-gn', tight || cell.length > 1 ? d.short : d.long);
          if (d.date) add(g, 'div', 'pl-gd', d.date);
          rule(C, add(r, 'div', 'pl-w'), { open: true });
        });
      });
      if (sideW) { var sc = share(add(main, 'div', 'pl-col'), 31); side.forEach(function (b) { sideBox(C, sc, b, true); }); }
    } else if (lay === 'spread') {
      var grid = grow(add(body, 'div', 'pl-row'), 1), rows = Math.ceil(cells.length / 2);
      var L = grow(add(grid, 'div', 'pl-col'), 1), R = grow(add(grid, 'div', 'pl-col'), 1);
      cells.forEach(function (cell, ci) { cellInto(ci < rows ? L : R, cell, false); });
      if (cells.length % 2) {
        var slot = grow(add(R, 'div', 'pl-col'), 1);
        (side.length ? side : ['Notes']).forEach(function (b) { sideBox(C, slot, b); });
      } else if (side.length) {
        var st = share(add(body, 'div', 'pl-row'), 22);
        side.forEach(function (b) { sideBox(C, st, b); });
      }
    } else {
      var g2 = grow(add(body, 'div', 'pl-row pl-row-tight'), 1), cw = C.W / cells.length;
      cells.forEach(function (cell) { cellInto(g2, cell, cw < 34); });
      if (side.length) { var st2 = share(add(body, 'div', 'pl-row'), 26); side.forEach(function (b) { sideBox(C, st2, b); }); }
    }
    return finish(C, sh);
  }

  function kMonthly(C) {
    var s = C.s, ws = weekStart(s), rows = s.monthRows === '6' ? 6 : 5, i, j;
    var sh = sheet(C, [field('Month', C.small ? 26 : 40), field('Year', C.small ? 14 : 20)]);
    var boxes = list(s.monthBoxes, null, 4), strip = boxes.length ? s.monthStrip : 'none';
    var wrap = grow(add(sh.body, 'div', strip === 'side' ? 'pl-row' : 'pl-col'), 1);
    var g = grow(add(wrap, 'div', 'pl-mg'), 1);
    var cw = (strip === 'side' ? C.W * 0.76 : C.W) / 7;
    var dn = M.dayNames(s.lang, cw >= 25 ? 'long' : cw >= 11 ? 'short' : 'narrow', ws);
    var hr = add(g, 'div', 'pl-mh');
    for (j = 0; j < 7; j++) add(hr, 'span', 'pl-mhc', dn[j]);
    for (i = 0; i < rows; i++) {
      var r = add(g, 'div', 'pl-mr');
      for (j = 0; j < 7; j++) { var wd = (ws + j) % 7; add(add(r, 'div', 'pl-mc' + (wd === 0 || wd === 6 ? ' pl-we' : '')), 'span', 'pl-mn'); }
    }
    if (strip !== 'none') {
      var sc = share(add(wrap, 'div', strip === 'side' ? 'pl-col' : 'pl-row'), strip === 'side' ? 24 : 20);
      boxes.forEach(function (b) { sideBox(C, sc, b); });
    }
    return finish(C, sh);
  }

  function kHabit(C) {
    var s = C.s, week = s.habitDays === '7', nd = week ? 7 : 31, hs = list(s.habits, null, 40), i;
    var sh = sheet(C, [week ? field('Week of', C.small ? 26 : 38) : field('Month', C.small ? 26 : 40)]);
    var dn = week ? M.dayNames(s.lang, 'short', weekStart(s)) : null;
    var cols = [{ name: 'Habit', w: C.small ? 32 : (C.W > 240 ? 58 : 44), cls: 'pl-td-name' }];
    for (i = 0; i < nd; i++) cols.push({ name: week ? dn[i] : String(i + 1), fr: 1, cls: 'pl-td-day' + (!week && (i + 1) % 7 === 0 ? ' pl-td-wk' : '') });
    if (s.habitGoal) cols.push({ name: 'Goal', w: 15, cls: 'pl-td-c' });
    var rows = Math.max(s.habitRows, 1), host = add(sh.body, 'div', 'pl-w'), full = 7 + rows * (week ? 13 : 11);
    var spare = C.bodyH - full - C.gap;
    if (spare >= 26) { fix(host, full); sideBox(C, sh.body, 'Notes'); } else grow(host, 1);
    table(C, host, { cols: cols, rows: rows, maxFixed: 0.5, texts: function (r, c) { return c === 0 ? hs[r] : ''; } });
    return finish(C, sh);
  }

  function kTodo(C) {
    var s = C.s, two = s.todoCols === '2', items = list(s.todoItems, null, 160);
    var sh = sheet(C, [field('Date', C.small ? 22 : 34)]);
    var host = grow(add(sh.body, 'div', 'pl-row pl-row-wide'), 1);
    C.jobs.push({ n: host, f: function (wm, hm) {
      var k = two ? 2 : 1, gap = C.small ? 5 : 7, cw = (wm - (k - 1) * gap) / k, wide = cw >= 105;
      var cols = [{ w: 6.5, type: 'tick', cls: 'pl-td-tk' }, { name: 'Task', fr: 1, cls: 'pl-td-task' }];
      if (s.todoPriority) cols.push({ name: wide ? 'Priority' : '!', w: wide ? 18 : 8, cls: 'pl-td-c' });
      if (s.todoDue) cols.push({ name: 'Due', w: wide ? 22 : 15 });
      var head = s.todoPriority || s.todoDue, sp = Math.max(s.spacing, 6.5);
      var per = Math.max(1, Math.floor((hm - (head ? 7 : 0) + 0.05) / sp));
      for (var c = 0; c < k; c++) {
        (function (c) {
          var colEl = grow(add(host, 'div', 'pl-w'), 1);
          tableInto(C, colEl, { cols: cols, head: head, rows: per, maxFixed: 0.5, texts: function (r, ci) { return ci === 1 ? items[c * per + r] : ''; } }, cw, hm);
        })(c);
      }
    } });
    return finish(C, sh);
  }

  function kMeal(C) {
    var s = C.s, ml = list(s.meals, DEF.meals, 6);
    var sh = sheet(C, [field('Week of', C.small ? 26 : 38)]);
    var main = grow(add(sh.body, 'div', 'pl-row'), 1);
    var tw = C.W * (s.mealShop ? 0.7 : 1), longDay = !C.small && tw / (ml.length + 1) >= 24;
    var dn = M.dayNames(s.lang, longDay ? 'long' : 'short', weekStart(s));
    var cols = [{ name: '', w: longDay ? 25 : 13, cls: 'pl-td-b pl-td-top' }].concat(ml.map(function (m) { return { name: m, fr: 1 }; }));
    table(C, grow(add(main, 'div', 'pl-w'), 1), { cols: cols, rows: 7, maxFixed: 0.3, texts: function (r, c) { return c === 0 ? dn[r] : ''; } });
    if (s.mealShop) { var p = panel(main, 'Shopping list'); share(p.box, 29); rule(C, p.w, { kind: 'tick' }); }
    return finish(C, sh);
  }

  function kStudy(C) {
    var s = C.s, blocks = list(s.blocks, null, 14), subs = list(s.subjects, null, 16);
    var sh = sheet(C, [field('Week of', C.small ? 26 : 38)]), body = sh.body;
    if (s.studyExam) info(body, [['Next exam', 2.2], ['Exam date', 1.3], ['Days left', 0.9]]);
    var dn = M.dayNames(s.lang, 'short', weekStart(s));
    var cols = [{ name: 'Time', w: C.small ? 18 : 25, cls: 'pl-td-b' }].concat(dn.map(function (d) { return { name: d, fr: 1, cls: 'pl-td-c' }; }));
    var o = { cols: cols, maxFixed: 0.3, rowH: Math.max(s.spacing, 10), texts: function (r, c) { return c === 0 ? blocks[r] : ''; } };
    if (blocks.length) o.rows = blocks.length;
    table(C, grow(add(body, 'div', 'pl-w'), 1.35), o);
    var low = grow(add(body, 'div', 'pl-row'), 1);
    table(C, grow(add(low, 'div', 'pl-w'), 1.25), {
      cols: [{ name: 'Subject', w: C.small ? 22 : 32, cls: 'pl-td-b' }, { name: 'Topics to cover', fr: 1 }, { name: 'Done', w: 13, type: 'tick', cls: 'pl-td-c' }],
      rowH: Math.max(s.spacing, 7), min: subs.length, maxFixed: 0.55, texts: function (r, c) { return c === 0 ? subs[r] : ''; }
    });
    if (s.studyLearned) { var p = panel(low, 'What I learned'); grow(p.box, 1); rule(C, p.w); }
    return finish(C, sh);
  }

  /* Column widths for the log tables from where a column sits: a narrow first column, a wide second, a narrow last. */
  function logCols(names, first, mid, last, lastType) {
    var n = names.length;
    return names.map(function (name, i) {
      if (i === 1 || n === 1) return { name: name, fr: 3 };
      if (i === 0) return { name: name, w: first };
      if (i === n - 1) return { name: name, w: last, type: lastType || '', cls: lastType ? 'pl-td-c' : '' };
      return { name: name, w: mid };
    });
  }

  function kHomework(C) {
    var s = C.s, cn = list(s.hwCols, DEF.hwCols, 7), tick = s.hwTick && cn.length > 2;
    var sh = sheet(C, [field('Name', C.small ? 26 : 44), field('Class', C.small ? 12 : 18)]);
    table(C, grow(add(sh.body, 'div', 'pl-w'), 1), { cols: logCols(cn, C.small ? 20 : 28, C.small ? 16 : 21, tick ? 13 : 21, tick ? 'tick' : ''), rowH: Math.max(C.s.spacing, 7.5) });
    return finish(C, sh);
  }

  function kBudget(C) {
    var s = C.s, cn = list(s.budgetCols, DEF.budgetCols, 7), boxes = list(s.budgetBoxes, null, 4);
    var sh = sheet(C, [field('Month', C.small ? 26 : 40)]), body = sh.body;
    if (boxes.length) {
      var st = fix(add(body, 'div', 'pl-row'), 17);
      boxes.forEach(function (b) { add(grow(add(st, 'div', 'pl-sum'), 1), 'span', 'pl-ht', b); });
    }
    if (s.budgetGoal) {
      var r = info(body, [['Savings goal', 1], ['Saved so far', 1]]);
      progress(r).style.flex = (C.small ? 1 : 1.3) + ' 1 0mm';
    }
    var cols = logCols(cn, C.small ? 17 : 22, C.small ? 22 : 34, C.small ? 24 : 32);
    cols[cols.length - 1].cls = 'pl-td-r';
    table(C, grow(add(body, 'div', 'pl-w'), 1), { cols: cols, rowH: Math.max(s.spacing, 7), total: s.budgetTotal ? 'Total' : '' });
    return finish(C, sh);
  }

  function kLesson(C) {
    var s = C.s, parts = list(s.lessonParts, DEF.lessonParts, 10), big = s.lessonBig - 1;
    var sh = sheet(C, [field('Date', C.small ? 22 : 34)]), body = sh.body;
    info(body, [['Teacher', 1.6], ['Class', 1], ['Subject', 1.4]]);
    info(body, [['Topic', 2.6], ['Time', 1.4]]);
    var rows = [], seg = [];
    function flush() { for (var i = 0; i < seg.length; i += 2) rows.push({ items: seg.slice(i, i + 2), w: 1 }); seg = []; }
    parts.forEach(function (p, i) { if (i === big) { flush(); rows.push({ items: [p], w: 2.4 }); } else seg.push(p); });
    flush();
    rows.forEach(function (rw) {
      var r = grow(add(body, 'div', 'pl-row'), rw.w);
      rw.items.forEach(function (p) { sideBox(C, r, p); });
    });
    return finish(C, sh);
  }

  function kMeeting(C) {
    var s = C.s, boxes = list(s.meetBoxes, DEF.meetBoxes, 6);
    var sh = sheet(C, [field('Date', C.small ? 22 : 34)]), body = sh.body;
    info(body, [['Time', 1], ['Place', 1.5], ['Led by', 1.5]]);
    info(body, [['Present', 1]]);
    boxes.forEach(function (b, i) { var p = sideBox(C, body, b); grow(p.box, i === s.meetBig - 1 ? 2.1 : 1); });
    if (s.meetActions) {
      table(C, grow(add(body, 'div', 'pl-w'), 1.15), {
        cols: [{ w: 6.5, type: 'tick', cls: 'pl-td-tk' }, { name: 'Action', fr: 1, cls: 'pl-td-task' }, { name: 'Who', w: C.small ? 22 : 34 }, { name: 'By when', w: C.small ? 20 : 26 }],
        rowH: Math.max(s.spacing, 7), maxFixed: 0.55
      });
    }
    return finish(C, sh);
  }

  function kCornell(C) {
    var s = C.s, nm = names(s.cornellNames, DEF.cornellNames);
    var sh = sheet(C, [field('Date', C.small ? 22 : 34)]), body = sh.body;
    info(body, [['Topic', 2], ['Subject', 1.2]]);
    var wrap = grow(add(body, 'div', 'pl-col pl-cwrap'), 1);
    var main = grow(add(wrap, 'div', 'pl-row pl-cmain'), 100 - s.summary);
    var cue = panel(main, nm[0], '', 'pl-cue'); share(cue.box, s.cueWidth);
    var notes = panel(main, nm[1], '', 'pl-cnotes'); grow(notes.box, 1);
    rule(C, notes.w, { open: true });
    var sum = panel(wrap, nm[2], '', 'pl-box-top'); grow(sum.box, s.summary);
    rule(C, sum.w);
    return finish(C, sh);
  }

  function kReading(C) {
    var s = C.s, cn = list(s.readCols, DEF.readCols, 7), st = s.readStars && cn.length > 2;
    var sh = sheet(C, [field('Name', C.small ? 30 : 46)]), body = sh.body;
    var cols = logCols(cn, C.small ? 16 : 20, C.small ? 13 : 17, st ? 27 : 20, st ? 'stars' : '');
    if (cols.length > 3) { cols[2].fr = 2; cols[2].w = 0; }
    table(C, grow(add(body, 'div', 'pl-w'), 1), { cols: cols, rowH: Math.max(s.spacing, 8), maxFixed: 0.5 });
    info(body, [['Books finished', 1], ['Favourite so far', 2]]);
    return finish(C, sh);
  }

  function kGoal(C) {
    var s = C.s, nm = names(s.goalNames, DEF.goalNames);
    var sh = sheet(C, [field('Date', C.small ? 22 : 34)]), body = sh.body;
    var g = panel(body, nm[0]); fix(g.box, 7 + 2 * 10.5); rule(C, g.w, { kind: 'lined', rows: 2 });
    var why = panel(body, nm[1]); grow(why.box, 0.62); rule(C, why.w);
    var r = info(body, [['Start', 1], ['Deadline', 1]]);
    progress(r).style.flex = (C.small ? 1.1 : 1.5) + ' 1 0mm';
    var steps = panel(body, nm[2]); grow(steps.box, 1.7);
    steps.w.classList.add('pl-t-under');
    table(C, steps.w, {
      cols: [{ w: 8, type: 'num', cls: 'pl-td-c pl-td-b' }, { name: 'Step', fr: 1 }, { name: 'By when', w: C.small ? 20 : 26 }, { name: 'Done', w: 13, type: 'tick', cls: 'pl-td-c' }],
      rowH: Math.max(s.spacing, 8), maxFixed: 0.5
    });
    var low = grow(add(body, 'div', 'pl-row'), 0.8);
    sideBox(C, low, nm[3]); sideBox(C, low, nm[4]);
    return finish(C, sh);
  }

  var BUILD = { daily: kDaily, weekly: kWeekly, monthly: kMonthly, habit: kHabit, todo: kTodo, meal: kMeal, study: kStudy, homework: kHomework,
    budget: kBudget, lesson: kLesson, meeting: kMeeting, cornell: kCornell, reading: kReading, goal: kGoal };

  /* ---------- controls ---------- */
  function is() { var a = arguments; return function (x) { for (var i = 0; i < a.length; i++) if (x.kind === a[i]) return true; return false; }; }
  function dated(x) { return (x.kind === 'daily' || x.kind === 'weekly') && !!M.date(x.start); }
  function controls(s) {
    var daily = is('daily'), sched = function (x) { return x.kind === 'daily' && x.schedule; };
    return [
      { id: 'kind', type: 'select', label: 'Page', group: 'Content', options: KINDS },
      { id: 'title', type: 'text', label: 'Heading', group: 'Content', max: 120, placeholder: kindName(s.kind), help: 'Leave empty to use the name of the page.' },
      { id: 'start', type: 'date', label: 'Start date', group: 'Content', when: is('daily', 'weekly'), help: 'Leave empty for a page with no dates, to use any time.' },
      { id: 'copies', type: 'number', label: s.kind === 'weekly' ? 'Weeks to make' : 'Days to make', group: 'Content', min: 1, max: 53, step: 1, when: dated, help: 'One page each, in order.' },
      { id: 'lang', type: 'select', label: 'Day and month names', group: 'Content', options: LANGS, when: is('daily', 'weekly', 'monthly', 'habit', 'meal', 'study') },
      { id: 'weekStart', type: 'select', label: 'Week starts on', group: 'Content', options: [['mon', 'Monday'], ['sun', 'Sunday']],
        when: function (x) { return x.kind === 'weekly' ? x.weekend !== 'share' : x.kind === 'habit' ? x.habitDays === '7' : x.kind === 'daily' ? !M.date(x.start) : is('monthly', 'meal', 'study')(x); } },

      { id: 'schedule', type: 'toggle', label: 'Schedule column', group: 'Content', when: daily },
      { id: 'firstHour', type: 'number', label: 'First hour', group: 'Content', min: 0, max: 23, step: 1, when: sched, help: 'From 0 to 23. 6 is six in the morning, 18 is six in the evening.' },
      { id: 'lastHour', type: 'number', label: 'Last hour', group: 'Content', min: 0, max: 23, step: 1, when: sched },
      { id: 'step', type: 'select', label: 'A line for every', group: 'Content', options: [['30', 'Half hour'], ['60', 'Hour']], when: sched },
      { id: 'clock', type: 'select', label: 'Clock', group: 'Content', options: [['12', '12 hour'], ['24', '24 hour']], when: sched },
      { id: 'priorities', type: 'number', label: 'Priority lines', group: 'Content', min: 0, max: 6, step: 1, when: daily },
      { id: 'water', type: 'toggle', label: 'Water tracker', group: 'Content', when: daily },
      { id: 'mood', type: 'toggle', label: 'Mood tracker', group: 'Content', when: daily },
      { id: 'mealLine', type: 'toggle', label: 'Meals box', group: 'Content', when: daily },
      { id: 'dailyNames', type: 'lines', label: 'Section names', group: 'Content', max: 7, rows: 7, when: daily, help: 'In this order: schedule, priorities, to do, notes, water, mood, meals.' },

      { id: 'weekSide', type: 'lines', label: 'Extra boxes', group: 'Content', max: 4, rows: 4, when: is('weekly'), help: 'One per line. Put [] first for tick boxes, like [] To do.' },
      { id: 'monthBoxes', type: 'lines', label: 'Notes boxes', group: 'Content', max: 4, rows: 3, when: is('monthly'), help: 'One per line. Put [] first for tick boxes.' },

      { id: 'habits', type: 'lines', label: 'Habits', group: 'Content', max: 40, rows: 6, when: is('habit'), placeholder: 'Read for 20 minutes', help: 'One per line. Spare rows stay empty to fill in by hand.' },
      { id: 'habitDays', type: 'select', label: 'Days across', group: 'Content', options: [['31', 'A month'], ['7', 'A week']], when: is('habit') },
      { id: 'habitRows', type: 'number', label: 'Rows', group: 'Content', min: 3, max: 40, step: 1, when: is('habit') },
      { id: 'habitGoal', type: 'toggle', label: 'Goal column', group: 'Content', when: is('habit') },

      { id: 'todoItems', type: 'lines', label: 'Tasks to print', group: 'Content', max: 160, rows: 6, when: is('todo'), placeholder: 'Passport', help: 'One per line. Leave empty for blank lines to write on.' },
      { id: 'todoCols', type: 'select', label: 'Columns', group: 'Content', options: [['1', 'One'], ['2', 'Two']], when: is('todo') },
      { id: 'todoPriority', type: 'toggle', label: 'Priority column', group: 'Content', when: is('todo') },
      { id: 'todoDue', type: 'toggle', label: 'Due date column', group: 'Content', when: is('todo') },

      { id: 'meals', type: 'lines', label: 'Meals', group: 'Content', max: 6, rows: 4, when: function (x) { return x.kind === 'meal' || (x.kind === 'daily' && x.mealLine); } },
      { id: 'mealShop', type: 'toggle', label: 'Shopping list', group: 'Content', when: is('meal') },

      { id: 'blocks', type: 'lines', label: 'Study times', group: 'Content', max: 14, rows: 6, when: is('study'), placeholder: '4:00 to 5:00', help: 'One per line. Leave empty for blank rows.' },
      { id: 'subjects', type: 'lines', label: 'Subjects', group: 'Content', max: 16, rows: 6, when: is('study') },
      { id: 'studyExam', type: 'toggle', label: 'Exam countdown line', group: 'Content', when: is('study') },
      { id: 'studyLearned', type: 'toggle', label: 'What I learned box', group: 'Content', when: is('study') },

      { id: 'hwCols', type: 'lines', label: 'Column names', group: 'Content', max: 7, rows: 5, when: is('homework') },
      { id: 'hwTick', type: 'toggle', label: 'Tick box in the last column', group: 'Content', when: is('homework') },

      { id: 'budgetCols', type: 'lines', label: 'Column names', group: 'Content', max: 7, rows: 4, when: is('budget') },
      { id: 'budgetBoxes', type: 'lines', label: 'Summary boxes', group: 'Content', max: 4, rows: 3, when: is('budget'), help: 'One per line. Leave empty for none.' },
      { id: 'budgetTotal', type: 'toggle', label: 'Totals row', group: 'Content', when: is('budget') },
      { id: 'budgetGoal', type: 'toggle', label: 'Savings goal line', group: 'Content', when: is('budget') },

      { id: 'lessonParts', type: 'lines', label: 'Parts of the lesson', group: 'Content', max: 10, rows: 7, when: is('lesson'), help: 'One per line. Put [] first for tick boxes.' },
      { id: 'lessonBig', type: 'number', label: 'Biggest box', group: 'Content', min: 0, max: 10, step: 1, when: is('lesson'), help: 'Which part gets the most room. 0 keeps them all the same.' },

      { id: 'meetBoxes', type: 'lines', label: 'Boxes', group: 'Content', max: 6, rows: 3, when: is('meeting'), help: 'One per line. Put [] first for tick boxes.' },
      { id: 'meetBig', type: 'number', label: 'Biggest box', group: 'Content', min: 0, max: 6, step: 1, when: is('meeting'), help: 'Which box gets the most room. 0 keeps them all the same.' },
      { id: 'meetActions', type: 'toggle', label: 'Action list', group: 'Content', when: is('meeting') },

      { id: 'cornellNames', type: 'lines', label: 'Section names', group: 'Content', max: 3, rows: 3, when: is('cornell'), help: 'In this order: side column, notes, summary.' },
      { id: 'readCols', type: 'lines', label: 'Column names', group: 'Content', max: 7, rows: 5, when: is('reading') },
      { id: 'readStars', type: 'toggle', label: 'Stars in the last column', group: 'Content', when: is('reading') },
      { id: 'goalNames', type: 'lines', label: 'Section names', group: 'Content', max: 5, rows: 5, when: is('goal') },

      { id: 'weekLayout', type: 'select', label: 'Days laid out as', group: 'Layout', options: [['list', 'Rows'], ['spread', 'Two columns'], ['grid', 'Columns']], when: is('weekly') },
      { id: 'weekend', type: 'select', label: 'Saturday and Sunday', group: 'Layout', options: [['full', 'A box each'], ['share', 'Share a box']], when: is('weekly'), help: 'Sharing a box makes the week run Monday to Sunday.' },
      { id: 'monthRows', type: 'select', label: 'Weeks down', group: 'Layout', options: [['5', 'Five'], ['6', 'Six']], when: is('monthly') },
      { id: 'monthStrip', type: 'select', label: 'Notes boxes go', group: 'Layout', options: [['bottom', 'Below'], ['side', 'At the side'], ['none', 'Nowhere']], when: is('monthly') },
      { id: 'cueWidth', type: 'range', label: 'Side column width', group: 'Layout', min: 22, max: 45, step: 1, unit: '%', when: is('cornell') },
      { id: 'summary', type: 'range', label: 'Summary height', group: 'Layout', min: 8, max: 35, step: 1, unit: '%', when: is('cornell') },
      { id: 'ruling', type: 'select', label: 'Writing areas', group: 'Layout', options: [['lined', 'Lined'], ['dotted', 'Dotted'], ['squared', 'Squared'], ['blank', 'Blank']] },
      { id: 'spacing', type: 'range', label: 'Line spacing', group: 'Layout', min: 5, max: 12, step: 0.5, unit: 'mm', help: 'About 8 mm suits most handwriting. Go bigger for young children.' },
      { id: 'binding', type: 'select', label: 'Room for punched holes', group: 'Layout', options: [['none', 'None'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top']] },

      { id: 'header', type: 'select', label: 'Heading style', group: 'Look', options: [['plain', 'Plain'], ['underline', 'Underline'], ['band', 'Colour band']] },
      { id: 'tint', type: 'toggle', label: 'Tinted section names', group: 'Look', help: 'Uses a little more ink.' },
      { id: 'accent', type: 'color', label: 'Colour', group: 'Look', options: SWATCHES },
      { id: 'font', type: 'font', label: 'Font', group: 'Look', options: FONTS },

      { id: 'paper', type: 'select', label: 'Paper', group: 'Paper', options: [['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5']] },
      { id: 'orientation', type: 'select', label: 'Direction', group: 'Paper', options: [['portrait', 'Upright'], ['landscape', 'Sideways']] }
    ];
  }

  /* ---------- templates ---------- */
  var TEMPLATES = [
    { id: 'daily-hourly', name: 'Daily hour by hour', group: 'Day and week', note: 'Half-hour schedule, priorities, to-do list and trackers', spec: {} },
    { id: 'daily-simple', name: 'Simple day page', group: 'Day and week', note: 'Priorities, to do and dotted notes, no schedule',
      spec: { title: 'Today', schedule: false, ruling: 'dotted', spacing: 6, font: 'Nunito', accent: '#0F766E', header: 'plain', tint: true, dailyNames: ['Schedule', 'Three things that matter', 'To do', 'Notes and ideas', 'Water', 'Mood', 'Meals'] } },
    { id: 'weekly-rows', name: 'Week on a page', group: 'Day and week', note: 'Seven rows with goals, to do and notes at the side',
      spec: { kind: 'weekly', title: 'This week', weekLayout: 'list', accent: '#3D4DB7' } },
    { id: 'weekly-columns', name: 'Week across', group: 'Day and week', note: 'A column for each day, sideways',
      spec: { kind: 'weekly', title: 'Weekly planner', weekLayout: 'grid', weekend: 'share', orientation: 'landscape', accent: '#BE123C', font: 'Outfit', tint: true, weekSide: ['Top priorities', '[] To do', 'Notes'] } },
    { id: 'weekly-boxes', name: 'Week in boxes', group: 'Day and week', note: 'Two columns of day boxes with a notes box',
      spec: { kind: 'weekly', title: 'My week', weekLayout: 'spread', accent: '#7C3AED', font: 'Fraunces', header: 'band', ruling: 'dotted', spacing: 6, weekSide: ['[] Do not forget'] } },
    { id: 'dated-january-2027', name: 'January 2027 weeks', group: 'Day and week', note: 'Four dated weeks from Monday 4 January 2027',
      spec: { kind: 'weekly', title: 'Week plan', start: '2027-01-04', copies: 4, weekLayout: 'list', accent: '#0369A1', font: 'DM Sans', binding: 'left', weekSide: ['This week matters because', '[] To do', 'Notes'] } },
    { id: 'monthly-undated', name: 'Month at a glance', group: 'Month and habits', note: 'An undated month grid with notes at the side',
      spec: { kind: 'monthly', title: 'Month at a glance', orientation: 'landscape', monthStrip: 'side', accent: '#B45309', font: 'Poppins', tint: true, monthBoxes: ['Goals', 'Birthdays', 'Notes'] } },
    { id: 'habit-month', name: 'Habit tracker', group: 'Month and habits', note: '31 days across with a goal column',
      spec: { kind: 'habit', title: 'Habit tracker', orientation: 'landscape', accent: '#0F766E', font: 'Outfit', habitRows: 14 } },
    { id: 'chore-chart', name: 'Weekly chore chart', group: 'Month and habits', note: 'Seven days across for a child to tick',
      spec: { kind: 'habit', title: "Aarav's chore chart", habitDays: '7', habitRows: 10, habitGoal: false, accent: '#7C3AED', font: 'Nunito', header: 'band', tint: true, spacing: 9,
        habits: ['Make my bed', 'Brush my teeth', 'Pack my school bag', 'Feed the cat', 'Homework before play', 'Put toys away', 'Lay the table'] } },
    { id: 'todo-list', name: 'To-do list', group: 'Lists and home', note: 'Tick boxes with priority and due date',
      spec: { kind: 'todo', title: 'To-do list', accent: '#16131C', font: 'Inter', header: 'underline' } },
    { id: 'packing-checklist', name: 'Packing checklist', group: 'Lists and home', note: 'Two columns with the items printed',
      spec: { kind: 'todo', title: 'Holiday packing list', todoCols: '2', todoPriority: false, todoDue: false, accent: '#0369A1', font: 'Quicksand', header: 'band', spacing: 8.5,
        todoItems: ['Passports and tickets', 'Phone and charger', 'Wallet and cards', 'House keys', 'Medicines', 'Toothbrushes and toothpaste', 'Soap and shampoo', 'Sun cream', 'Hats and sunglasses', 'Swimwear', 'Towels', 'T-shirts', 'Shorts and trousers', 'Underwear and socks', 'Nightwear', 'Warm jumper', 'Rain jacket', 'Walking shoes', 'Sandals', 'Books and games', 'Snacks for the journey', 'Water bottles', 'First aid kit', 'Camera'] } },
    { id: 'meal-planner', name: 'Meal planner', group: 'Lists and home', note: 'Seven days of meals with a shopping list',
      spec: { kind: 'meal', title: 'Meal planner', accent: '#4D7C0F', font: 'Nunito', tint: true } },
    { id: 'budget-tracker', name: 'Budget tracker', group: 'Lists and home', note: 'Spending table with totals and a savings goal',
      spec: { kind: 'budget', title: 'Household budget', accent: '#0F766E', font: 'Inter', spacing: 7.5 } },
    { id: 'study-planner', name: 'Study planner', group: 'School', note: 'A week of study times, subjects and an exam countdown',
      spec: { kind: 'study', title: 'Study planner', accent: '#3D4DB7', font: 'Poppins', tint: true } },
    { id: 'homework-tracker', name: 'Homework tracker', group: 'School', note: 'Subject, task, dates and a done box',
      spec: { kind: 'homework', title: 'Homework tracker', accent: '#BE123C', font: 'Nunito', header: 'band', spacing: 9 } },
    { id: 'lesson-plan', name: 'Lesson plan', group: 'School', note: 'Objective, materials, starter, main activity, plenary',
      spec: { kind: 'lesson', title: 'Lesson plan', accent: '#0369A1', font: 'Inter', tint: true } },
    { id: 'cornell-notes', name: 'Cornell notes', group: 'School', note: 'Key words at the side, notes and a summary',
      spec: { kind: 'cornell', title: 'Cornell notes', accent: '#B45309', font: 'Lora', spacing: 7.5, binding: 'left' } },
    { id: 'reading-log', name: 'Reading log', group: 'School', note: 'Books read with pages and a star rating',
      spec: { kind: 'reading', title: 'My reading log', accent: '#7C3AED', font: 'Fraunces', spacing: 10, tint: true } },
    { id: 'meeting-notes', name: 'Meeting notes', group: 'Work and goals', note: 'Agenda, notes, decisions and an action list',
      spec: { kind: 'meeting', title: 'Meeting notes', accent: '#16131C', font: 'DM Sans' } },
    { id: 'goal-planner', name: 'Goal planner', group: 'Work and goals', note: 'A goal, why it matters, steps and a deadline',
      spec: { kind: 'goal', title: 'Goal planner', accent: '#BE123C', font: 'Playfair Display', header: 'plain' } }
  ];

  M.define({
    id: 'planner',
    css: 'assets/css/mini/planner.css',
    defaults: DEF,
    maxPages: 60,
    fonts: function (s) { return [[s.font, 400], [s.font, 700]]; },
    templates: TEMPLATES,
    controls: controls,
    clean: function (s) {
      if (FONTS.indexOf(s.font) < 0) s.font = DEF.font;
      ['copies', 'firstHour', 'lastHour', 'priorities', 'habitRows', 'lessonBig', 'meetBig', 'cueWidth', 'summary'].forEach(function (k) { s[k] = Math.round(s[k]); });
      s.spacing = Math.round(s.spacing * 2) / 2;
      if (s.lastHour < s.firstHour) s.lastHour = s.firstHour;
      if (s.start && !M.date(s.start)) s.start = '';
      return s;
    },
    title: function (s) {
      var d = (s.kind === 'daily' || s.kind === 'weekly') && M.date(s.start) ? ' ' + s.start : '';
      return (txt(s.title) || kindName(s.kind)) + d;
    },
    render: function (s, env) {
      var C = context(s, env), build = BUILD[s.kind] || kDaily;
      var start = s.kind === 'daily' || s.kind === 'weekly' ? M.date(s.start) : null;
      var n = start && !env.thumb ? Math.min(s.copies, env.maxPages || 60) : 1, pages = [];
      for (var i = 0; i < n; i++) pages.push(build(C, start ? shift(start, s.kind === 'daily' ? i : i * 7) : null));
      return pages;
    }
  });
})();

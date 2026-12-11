/* Quick maker: menu and price list (docs/MAKERS.md "Menus"; roadmap item 10). Cafés, restaurants, bakeries, bars,
   salons and spas: sections of items with prices in the person's currency, descriptions, dietary marks (neutral
   generic symbols, never a certification body's mark) with a legend, optional dish photos, a specials box, an "Order
   here" QR code, Wi-Fi, opening hours and social links.

   Formats: A4, US Letter and A3 single pages, a DL long menu, an A4 bi-fold and tri-fold (outside and inside sheets
   with fold lines), A5 and A6 table tents (both faces on one sheet, the top face turned, as in paycounter), menu boards
   for screens (16:9, 9:16), and an Instagram post and story. Text fits by itself: every panel shrinks its sections
   together until they fit, warns before the text gets too small to read at print size, and then continues on another
   page (or, for a table tent, says what was left out).

   34 styles: everyday looks first (the first is the default), ten luxury looks (fine dining, wine bar, pâtisserie,
   omakase, five-star hotel…) and salon and spa price lists. Each style is a row of plain data over layouts written
   once. The form gets a table editor (sections and items you can drag, paste from a spreadsheet, a CSV or Excel file)
   and "Make one for each row of a list" for branches. Pure helpers for tests and agents: LE.makers.menuPrice,
   menuTags, menuImport, menuPayload, menuCurrencies, menuRows. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var MAX_ROWS = 120;
  var COLS = [
    { key: 'name', label: 'Item', max: 60, aliases: ['dish', 'product', 'service', 'treatment', 'title', 'drink'] },
    { key: 'price', label: 'Price', max: 24, aliases: ['cost', 'rate', 'amount', 'prices', 'mrp'], worst: '1,249.50 / 1,899.00' },
    { key: 'description', label: 'Description', max: 160, aliases: ['desc', 'details', 'about', 'notes', 'ingredients'] },
    { key: 'section', label: 'Section', max: 40, aliases: ['category', 'group', 'course', 'heading', 'type'], worst: 'Seasonal small plates and sharing boards' },
    { key: 'tags', label: 'Tags', max: 60, aliases: ['diet', 'dietary', 'labels', 'allergens', 'marks', 'tag'], worst: 'veg, vegan, gf, spicy, nuts, dairy, new, chef' },
    { key: 'duration', label: 'Time', max: 16, aliases: ['duration', 'minutes', 'mins', 'length', 'time'], worst: '1 hr 30 min' },
    { key: 'photo', label: 'Photo', max: 60, aliases: ['image', 'picture', 'img', 'file', 'filename'], worst: '12' }
  ];
  var NC = COLS.length;

  function r1(n) { return Math.round(n * 10) / 10; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function str(s) { return s == null ? '' : String(s).trim(); }

  /* ---------- Prices: currency and locale aware ---------- */
  /* [symbol, before the number, space between, thousands (or 'lakh'), decimal mark, digits] */
  var CUR = {
    gbp: ['£', 1, '', ',', '.', 2], usd: ['$', 1, '', ',', '.', 2], eur: ['€', 0, ' ', '.', ',', 2], 'eur-en': ['€', 1, '', ',', '.', 2],
    inr: ['₹', 1, '', 'lakh', '.', 2], aed: ['AED', 1, ' ', ',', '.', 2], sar: ['SAR', 1, ' ', ',', '.', 2], qar: ['QAR', 1, ' ', ',', '.', 2],
    aud: ['$', 1, '', ',', '.', 2], sgd: ['S$', 1, '', ',', '.', 2], jpy: ['¥', 1, '', ',', '.', 0], chf: ['CHF', 1, ' ', '’', '.', 2],
    zar: ['R', 1, ' ', ' ', '.', 2], plain: ['', 1, '', ',', '.', 2]
  };
  var CUR_OPTS = [
    { id: 'gbp', name: '£12.50 · UK' }, { id: 'usd', name: '$12.50 · US, Canada' }, { id: 'eur', name: '12,50 € · Europe' },
    { id: 'eur-en', name: '€12.50 · Ireland' }, { id: 'inr', name: '₹1,250 · India' }, { id: 'aed', name: 'AED 45 · UAE' },
    { id: 'sar', name: 'SAR 45 · Saudi Arabia' }, { id: 'qar', name: 'QAR 45 · Qatar' }, { id: 'aud', name: '$12.50 · Australia, NZ' },
    { id: 'sgd', name: 'S$12.50 · Singapore' }, { id: 'jpy', name: '¥1,200 · Japan' }, { id: 'chf', name: 'CHF 12.50 · Switzerland' },
    { id: 'zar', name: 'R 85.00 · South Africa' }, { id: 'plain', name: 'No symbol · 12.50' }, { id: 'as', name: 'As typed' }
  ];
  var SYM_RE = /^(?:₹|Rs\.?|INR|\$|US\$|A\$|C\$|S\$|NZ\$|£|GBP|€|EUR|AED|Dhs?\.?|SAR|SR|QAR|QR|¥|JPY|CHF|Fr\.?|R|ZAR|USD)\s*|\s*(?:₹|\$|£|€|AED|SAR|QAR|¥|CHF|kr|zł|R|-|\/-)$/i;
  /* A number as typed ("1,250", "12,50", "1.250,00", "12.5") → Number, or NaN. dec is the currency's decimal mark. */
  function parseNum(tok, dec) {
    var t = String(tok).replace(/\s|’|'/g, '');
    for (var i = 0; i < 2; i++) t = t.replace(SYM_RE, '');
    if (!/^\d[\d.,]*$/.test(t) || /[.,]$/.test(t)) return NaN;
    var lastC = t.lastIndexOf(','), lastD = t.lastIndexOf('.');
    if (lastC >= 0 && lastD >= 0) {
      var d = lastC > lastD ? ',' : '.';
      t = t.split(d === ',' ? '.' : ',').join('').replace(d, '.');
    } else if (lastC >= 0) {
      /* "12,50" is a decimal comma; "1,250" and "1,25,000" are thousands. */
      t = /^\d+,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '');
    } else if (lastD >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t) && (dec === ',' || (t.match(/\./g) || []).length > 1)) {
      t = t.replace(/\./g, '');
    }
    var n = Number(t);
    return isFinite(n) ? n : NaN;
  }
  function groupInt(s, how) {
    if (how === 'lakh') { if (s.length <= 3) return s; var last = s.slice(-3), rest = s.slice(0, -3); return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last; }
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, how);
  }
  function fmtNum(n, c, digits) {
    var p = n.toFixed(digits).split('.');
    var out = groupInt(p[0], c[3]) + (p[1] ? c[4] + p[1] : '');
    if (!c[0]) return out;
    return c[1] ? c[0] + c[2] + out : out + (c[2] ? ' ' : '') + c[0];
  }
  /* A price cell, formatted. Numbers (and "4.5 / 6", "350–550" variants) take the currency's symbol, grouping and
     decimal mark; anything else ("Market price", "Ask us") stays as typed. dec: auto (whole numbers when every price on
     the menu is whole) | two | short (12 and 12.50). whole: every numeric price on the menu is whole. */
  function price(cell, cur, dec, whole) {
    var s = str(cell);
    if (!s || !cur || cur === 'as' || !CUR[cur]) return s;
    var c = CUR[cur];
    var parts = s.split(/(\s*[\/|–—]\s*|\s+-\s+|\s+or\s+)/);
    var nums = [];
    for (var i = 0; i < parts.length; i += 2) {
      var n = parseNum(parts[i], c[4]);
      if (isNaN(n)) return s;
      nums.push(n);
    }
    return nums.map(function (n, k) {
      var digits = c[5];
      if (digits && (dec === 'short' ? n % 1 === 0 : (dec || 'auto') === 'auto' && whole)) digits = 0;
      return fmtNum(n, c, digits) + (k < nums.length - 1 ? (/[–—-]/.test(parts[k * 2 + 1]) ? ' – ' : ' / ') : '');
    }).join('');
  }
  function numericWhole(cells, cur) {
    var c = CUR[cur];
    if (!c) return false;
    var any = false;
    var all = cells.every(function (s) {
      s = str(s);
      if (!s) return true;
      var parts = s.split(/\s*[\/|–—]\s*|\s+-\s+|\s+or\s+/), ok = true;
      parts.forEach(function (t) { var n = parseNum(t, c[4]); if (isNaN(n)) return; any = true; if (n % 1) ok = false; });
      return ok;
    });
    return any && all;
  }

  /* ---------- Dietary and other marks ---------- */
  /* Neutral generic marks: a ringed dot for vegetarian and a ringed triangle for non-vegetarian (shape as well as colour,
     so the meaning never rests on colour alone), letter rings for vegan, gluten-free, dairy-free, nuts and dairy, a
     chilli for spicy, a star for the chef's pick and a NEW tab. None copies a certification body's protected mark. */
  var TAGS = [
    ['veg', 'Vegetarian', ['vegetarian', 'veggie', 'veg', 'v']],
    ['nonveg', 'Non-vegetarian', ['non-vegetarian', 'non vegetarian', 'non-veg', 'non veg', 'nonveg', 'nv', 'meat']],
    ['egg', 'Contains egg', ['contains egg', 'eggetarian', 'egg']],
    ['vegan', 'Vegan', ['plant-based', 'plant based', 'vegan', 'vg']],
    ['gf', 'Gluten-free', ['gluten-free', 'gluten free', 'glutenfree', 'gf']],
    ['df', 'Dairy-free', ['dairy-free', 'dairy free', 'df']],
    ['nuts', 'Contains nuts', ['contains nuts', 'tree nuts', 'peanuts', 'nuts', 'nut', 'n']],
    ['dairy', 'Contains dairy', ['contains dairy', 'dairy', 'milk', 'd']],
    ['hot', 'Very spicy', ['very spicy', 'extra hot', 'extra spicy', 'spicy2', 'hot2', '🌶🌶']],
    ['spicy', 'Spicy', ['spicy', 'chilli', 'chili', 'hot', '🌶']],
    ['chef', 'Chef’s pick', ['chef’s pick', "chef's pick", 'chefs pick', 'signature', 'bestseller', 'popular', 'house special', 'chef', '★']],
    ['new', 'New', ['new']]
  ];
  var TAG_ORDER = ['veg', 'nonveg', 'egg', 'vegan', 'gf', 'df', 'nuts', 'dairy', 'spicy', 'hot', 'chef', 'new'];
  var TAG_NAME = {};
  TAGS.forEach(function (t) { TAG_NAME[t[0]] = t[1]; });
  var TAG_CODE = { vegan: 'VG', gf: 'GF', df: 'DF', nuts: 'N', dairy: 'D' };
  var TAG_WORDS = [];
  TAGS.forEach(function (t) { t[2].forEach(function (w) { TAG_WORDS.push([w, t[0]]); }); });
  TAG_WORDS.sort(function (a, b) { return b[0].length - a[0].length; });
  /* "veg, GF, spicy" → ['veg', 'gf', 'spicy'] in a fixed order. */
  function tagsOf(s) {
    s = ' ' + str(s).toLowerCase().replace(/[,;|/+]+/g, ' ') + ' ';
    var found = {};
    /* Longest words first, across every mark, so "non veg" is never read as "veg". */
    TAG_WORDS.forEach(function (p) {
      var re = new RegExp('(^|\\s)' + p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s)', 'g');
      if (re.test(s)) { found[p[1]] = 1; s = s.replace(re, ' '); }
    });
    if (found.hot) delete found.spicy;
    return TAG_ORDER.filter(function (k) { return found[k]; });
  }

  /* ---------- Rows ---------- */
  function rowsOf(items) {
    return M.table.unpack(items || [], NC).map(function (r) {
      return { name: r[0], price: r[1], desc: r[2], section: r[3], tags: tagsOf(r[4]), dur: r[5], photo: r[6] };
    });
  }
  /* Sections in order of first appearance; an empty section cell keeps the one above (as in a pasted sheet). */
  function sectionsOf(rows) {
    var out = [], at = {}, cur = '';
    rows.forEach(function (r) {
      if (r.section) cur = r.section;
      if (!r.name && !r.price && !r.desc) return;
      if (!(cur in at)) { at[cur] = out.length; out.push({ name: cur, items: [] }); }
      out[at[cur]].items.push(r);
    });
    return out;
  }

  /* ---------- Paste and import ---------- */
  var PRICE_CELL = /^(?:₹|Rs\.?|\$|£|€|AED|SAR|QAR|¥|CHF|R)?\s*\d[\d.,]*(?:\s*(?:[\/|–—]|-|or)\s*(?:₹|Rs\.?|\$|£|€)?\s*\d[\d.,]*)*\s*(?:€|₹|\/-)?$/i;
  var DUR_CELL = /^\d+\s*(?:min|mins|minutes|m|hr|hrs|h|hour|hours)(?:\s+\d+\s*(?:min|mins|m))?$/i;
  /* Text pasted from a spreadsheet, a CSV file or a document → rows in COLS order. With a header row the columns are
     matched by name (Item, Price, Description, Section, Tags, Time, Photo and their aliases). Without one, each line is
     read on its own: a line with only a short title is a section heading for the lines below; "Name ..... 12.50" and
     cells that look like prices, durations or marks are told apart. Returns { rows, header, sections, shortened, dropped }. */
  function importText(text) {
    var T = M.table, grid = T.parse(text);
    var out = { rows: [], header: false, sections: 0, shortened: 0, dropped: 0 };
    if (!grid.length) return out;
    var match = T.match(COLS, grid);
    var named = match.header && match.map.name >= 0;
    if (named) {
      var r = T.rows(COLS, grid, match, MAX_ROWS);
      out.header = true; out.rows = r.rows; out.shortened = r.shortened; out.dropped = r.dropped;
    } else {
      var sec = '';
      grid.forEach(function (row) {
        var cells = row.map(str).filter(Boolean);
        if (!cells.length) return;
        if (cells.length === 1) {
          var c = cells[0], m = /^(.*?\S)\s*(?:\.{2,}|…+|_{2,}|-{2,}|·{2,}|\s{2,}|\s)\s*((?:₹|Rs\.?|\$|£|€|AED|SAR)?\s*\d[\d.,]*(?:\s*[\/|]\s*\d[\d.,]*)?\s*(?:€|\/-)?)$/.exec(c);
          if (m && PRICE_CELL.test(m[2].trim())) { out.rows.push([m[1].replace(/[\s.…_·-]+$/, ''), m[2].trim(), '', sec, '', '', '']); return; }
          if (c.length <= 40 && !/\d$/.test(c)) { sec = c; return; }
          out.rows.push([c.slice(0, 60), '', '', sec, '', '', '']);
          return;
        }
        var name = '', pr = '', desc = '', tags = '', dur = '';
        cells.forEach(function (c, i) {
          if (!pr && i > 0 && PRICE_CELL.test(c)) pr = c;
          else if (!dur && i > 0 && DUR_CELL.test(c)) dur = c;
          else if (!tags && i > 0 && c.length <= 60 && tagsOf(c).length && tagsOf(c).length >= c.split(/[\s,;|/]+/).filter(Boolean).length * 0.6) tags = c;
          else if (!name) name = c;
          else desc = desc ? desc + ' ' + c : c;
        });
        out.rows.push([name, pr, desc, sec, tags, dur, '']);
      });
      out.rows = out.rows.map(function (r) {
        return r.map(function (c, i) { c = str(c); var mx = COLS[i].max; if (c.length > mx) { out.shortened++; c = c.slice(0, mx - 1).replace(/\s+\S*$/, '') + '…'; } return c; });
      });
      out.dropped = Math.max(0, out.rows.length - MAX_ROWS);
      out.rows = out.rows.slice(0, MAX_ROWS);
    }
    var seen = {};
    out.rows.forEach(function (r) { if (r[3]) seen[r[3]] = 1; });
    out.sections = Object.keys(seen).length;
    return out;
  }

  /* ---------- The order link ---------- */
  function link(s) { s = str(s); return !s ? '' : /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s; }
  function payload(v) { return link(v && v.orderUrl); }
  function shortLink(s) { return str(s).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, ''); }

  /* ---------- Styles: plain data ---------- */
  /* bg/ink/muted/acc (acc2, acc3 for ornaments), rule; tex: chalk | kraft | grain; orn: a border (luxe ornaments, or one of
     ours: wood, checker, tape, jaali, leaf, truck, gingham, seigaiha, scallop, citrus, papel, pole); foil (luxury).
     hf/hw/hi/hc/ht: the business name (font, weight, italic, capitals, tracking), hk its size in item sizes.
     sf/sw/sc/st/sh: section heads (sh: rules | orn | under | band | script | chalk | box | index | tab | pill), sk size.
     nf/nw/nc/nt: item names. df/dw/di: descriptions. pf/pw/pc: prices (pc 'acc' for the accent).
     il: item layout (leader: dotted leaders to the price | right | inline | center). lead: dots | line | dash.
     hd: header (classic | left | band). sp: specials box (frame | fill | chalk | stamp). ph: dish photo (round | square | rounded | arch). */
  var LUX = 'luxury';
  var S = [
    { id: 'bistro', name: 'Bistro', hint: 'Cream paper, a fine double rule, Lora and dotted leaders to the price', bg: '#F6F0E4', ink: '#2B211B', muted: '#5E5046', acc: '#8E2C20', rule: '#C9B79F', orn: 'double-thin', hf: 'DM Serif Display', hw: 400, hk: 3.4, sf: 'Josefin Sans', sw: 700, sc: true, st: 0.22, sh: 'rules', nf: 'Lora', nw: 700, df: 'Lora', dw: 400, di: true, pf: 'Lora', pw: 700, il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'chalk', name: 'Café chalkboard', hint: 'A slate board in a wooden frame, chalk lettering and a yellow chalk accent', bg: '#262C2F', ink: '#F3F0E8', muted: '#CFCCC4', acc: '#F4C95D', acc2: '#F29CB2', rule: '#7E8689', tex: 'chalk', orn: 'wood', hf: 'Caveat Brush', hw: 400, hk: 3.9, sf: 'Caveat Brush', sw: 400, sh: 'chalk', sk: 1.9, nf: 'Kalam', nw: 700, df: 'Kalam', dw: 400, pf: 'Kalam', pw: 700, pc: 'acc', il: 'right', hd: 'classic', sp: 'chalk', ph: 'round', dk: 0.84 },
    { id: 'kraft', name: 'Kraft paper', hint: 'Brown kraft board, stamped capitals and typewriter prices', bg: '#CDA97E', ink: '#1E1711', muted: '#33281D', acc: '#1E1711', rule: '#1E1711', tex: 'kraft', orn: 'stamp', hf: 'Bebas Neue', hw: 400, hc: true, ht: 0.06, hk: 3.8, sf: 'Bebas Neue', sw: 400, sc: true, st: 0.12, sh: 'box', sk: 1.5, nf: 'Courier Prime', nw: 700, df: 'Courier Prime', dw: 400, pf: 'Courier Prime', pw: 700, il: 'leader', lead: 'dash', hd: 'classic', sp: 'stamp', ph: 'square' },
    { id: 'diner', name: 'Classic diner', hint: 'Red bands, a checkerboard edge, a neon-sign script and bold prices', bg: '#FFF8EC', ink: '#1B1B1B', muted: '#474747', acc: '#C8102E', acc2: '#0E7C86', orn: 'checker', hf: 'Lobster', hw: 400, hk: 3.6, sf: 'Bungee', sw: 400, sh: 'band', sk: 1.05, nf: 'Archivo', nw: 700, df: 'Archivo', dw: 400, pf: 'Archivo', pw: 800, pc: 'acc', il: 'leader', hd: 'band', sp: 'fill', ph: 'round' },
    { id: 'street', name: 'Street food', hint: 'Sunny yellow, black pills, poster capitals: loud and quick to read', bg: '#FFD43B', ink: '#111111', muted: '#2C2817', acc: '#111111', acc2: '#E4572E', orn: 'tape', hf: 'Bangers', hw: 400, ht: 0.03, hk: 4.2, sf: 'Anton', sw: 400, sc: true, st: 0.05, sh: 'pill', sk: 1.15, nf: 'Archivo', nw: 800, nc: true, nt: 0.01, df: 'Archivo', dw: 500, pf: 'Anton', pw: 400, il: 'right', hd: 'classic', sp: 'fill', ph: 'rounded' },
    { id: 'thali', name: 'Thali house', hint: 'Turmeric and saffron with a jaali border and mandala corners', bg: '#FFF3DF', ink: '#3A1A06', muted: '#6B4426', acc: '#A3320B', acc2: '#D98A1C', orn: 'jaali', hf: 'Rozha One', hw: 400, hk: 3.6, sf: 'Yatra One', sw: 400, sh: 'orn', sk: 1.55, nf: 'Hind', nw: 700, df: 'Hind', dw: 400, pf: 'Hind', pw: 700, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'tiffin', name: 'South Indian tiffin', hint: 'Banana-leaf green, leaf corners and rounded Baloo type', bg: '#F4F8EC', ink: '#1D2B16', muted: '#45573A', acc: '#2E6B2E', acc2: '#E2A31B', orn: 'leaf', hf: 'Baloo 2', hw: 800, hk: 3.5, sf: 'Baloo 2', sw: 800, sh: 'tab', sk: 1.15, nf: 'Baloo 2', nw: 700, df: 'Hind', dw: 400, pf: 'Baloo 2', pw: 800, pc: 'acc', il: 'right', hd: 'classic', sp: 'fill', ph: 'round' },
    { id: 'dhaba', name: 'Dhaba', hint: 'Truck-art colours: bunting, stripes and bright section bands', bg: '#FFF0D2', ink: '#2A1306', muted: '#5A3A22', acc: '#C1121F', acc2: '#0B7A55', acc3: '#F6AA1C', orn: 'truck', hf: 'Yatra One', hw: 400, hk: 3.7, sf: 'Lilita One', sw: 400, sh: 'band', sk: 1.1, nf: 'Hind', nw: 700, df: 'Hind', dw: 400, pf: 'Lilita One', pw: 400, pc: 'acc', il: 'leader', hd: 'classic', sp: 'fill', ph: 'round' },
    { id: 'pizzeria', name: 'Pizzeria', hint: 'Gingham edges, tomato red and basil green, tall Oswald capitals', bg: '#FBF6EA', ink: '#1F2A1C', muted: '#4D5748', acc: '#B3261E', acc2: '#2E7D32', orn: 'gingham', hf: 'Abril Fatface', hw: 400, hk: 3.5, sf: 'Oswald', sw: 600, sc: true, st: 0.12, sh: 'under', sk: 1.25, nf: 'Oswald', nw: 500, nc: true, nt: 0.03, df: 'Lora', dw: 400, di: true, pf: 'Oswald', pw: 600, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'sushi', name: 'Sushi bar', hint: 'Rice paper, a wave band, a vermilion seal and quiet spaced type', bg: '#F3EFE5', ink: '#1A1A1A', muted: '#55524B', acc: '#B5282E', orn: 'seigaiha', hf: 'Marcellus', hw: 400, hc: true, ht: 0.14, hk: 2.9, sf: 'Marcellus', sw: 400, sc: true, st: 0.12, sh: 'index', sk: 1.2, nf: 'Jost', nw: 500, nc: true, nt: 0.08, df: 'Jost', dw: 300, pf: 'Jost', pw: 500, il: 'right', hd: 'classic', sp: 'frame', ph: 'square' },
    { id: 'bakery', name: 'Bakery', hint: 'Scalloped edges, a sweet script and cocoa brown', bg: '#FCF4EA', ink: '#4A2B1C', muted: '#6B4A38', acc: '#B04A33', acc2: '#EBC1B0', orn: 'scallop', hf: 'Pacifico', hw: 400, hk: 3.3, sf: 'Dancing Script', sw: 700, sh: 'script', sk: 1.9, nf: 'Fraunces', nw: 600, df: 'Nunito', dw: 400, pf: 'Fraunces', pw: 600, pc: 'acc', il: 'right', hd: 'classic', sp: 'fill', ph: 'round' },
    { id: 'juice', name: 'Juice bar', hint: 'Citrus slices, orange and lime, round friendly type', bg: '#FFFDF5', ink: '#163A1F', muted: '#3C5842', acc: '#E8590C', acc2: '#7CB518', acc3: '#FFC93C', orn: 'citrus', hf: 'Fredoka', hw: 700, hk: 3.6, sf: 'Fredoka', sw: 600, sh: 'pill', sk: 1.2, nf: 'Quicksand', nw: 700, df: 'Quicksand', dw: 500, pf: 'Fredoka', pw: 600, pc: 'acc', il: 'right', hd: 'classic', sp: 'fill', ph: 'round' },
    { id: 'scandi', name: 'Scandinavian', hint: 'Oat paper, sage, a round sans and a great deal of air', bg: '#F3EFE8', ink: '#2E2F2A', muted: '#5E6058', acc: '#5F7058', orn: 'dot', hf: 'Outfit', hw: 500, hk: 3.2, sf: 'Outfit', sw: 600, sc: true, st: 0.16, sh: 'under', nf: 'Outfit', nw: 500, df: 'Outfit', dw: 300, pf: 'Outfit', pw: 500, il: 'right', hd: 'left', sp: 'fill', ph: 'rounded' },
    { id: 'deco', name: 'Art Deco', hint: 'Black and gold, stepped corners, fans and tall capitals', bg: '#121212', ink: '#F2E8D2', muted: '#CDBF9F', acc: '#D1AE5E', foil: 'gold', orn: 'deco', hf: 'Poiret One', hw: 400, hc: true, ht: 0.12, hk: 3.1, sf: 'Poiret One', sw: 400, sc: true, st: 0.2, sh: 'orn', sk: 1.45, nf: 'Josefin Sans', nw: 600, nc: true, nt: 0.08, df: 'Josefin Sans', dw: 300, pf: 'Josefin Sans', pw: 600, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'arch' },
    { id: 'swiss', name: 'Swiss', hint: 'Flush left on a grid, a red square, numbered sections', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', orn: 'swiss', hf: 'Inter Tight', hw: 800, ht: -0.02, hk: 3.6, sf: 'Inter Tight', sw: 800, sh: 'index', sk: 1.3, nf: 'Inter Tight', nw: 600, df: 'Inter Tight', dw: 400, pf: 'Inter Tight', pw: 600, il: 'right', hd: 'left', sp: 'fill', ph: 'square' },
    { id: 'taqueria', name: 'Taquería', hint: 'Papel picado bunting, hot pink and teal, chunky type', bg: '#FFF6E8', ink: '#2B1533', muted: '#57405F', acc: '#C81D6B', acc2: '#00A19A', acc3: '#F6A623', orn: 'papel', hf: 'Lilita One', hw: 400, hk: 3.8, sf: 'Lilita One', sw: 400, sc: true, st: 0.04, sh: 'band', sk: 1.1, nf: 'Rubik', nw: 700, df: 'Rubik', dw: 400, pf: 'Lilita One', pw: 400, pc: 'acc', il: 'right', hd: 'classic', sp: 'fill', ph: 'round' },
    { id: 'gastropub', name: 'Gastropub', hint: 'Racing green, a cream frame, slab serifs and gold prices', bg: '#16291F', ink: '#F1E9D8', muted: '#CBC3AF', acc: '#D1A954', orn: 'frame-thick', hf: 'Alfa Slab One', hw: 400, hk: 3.3, sf: 'Zilla Slab', sw: 700, sc: true, st: 0.16, sh: 'rules', nf: 'Zilla Slab', nw: 700, df: 'Zilla Slab', dw: 400, di: true, pf: 'Zilla Slab', pw: 700, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'garden', name: 'Garden café', hint: 'Cream with olive sprigs in the corners and a soft italic serif', bg: '#FBF7EE', ink: '#2F3A26', muted: '#56614A', acc: '#5F6F3A', orn: 'botanical', hf: 'Cormorant Garamond', hw: 600, hi: true, hk: 3.9, sf: 'Cormorant Garamond', sw: 700, sc: true, st: 0.18, sh: 'rules', nf: 'Cormorant Garamond', nw: 700, nk: 1.12, df: 'Lora', dw: 400, di: true, pf: 'Cormorant Garamond', pw: 700, il: 'right', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'seafood', name: 'Seafood shack', hint: 'Sand and sea blue, wave lines and Raleway capitals', bg: '#F5F3EC', ink: '#123A4F', muted: '#3D5868', acc: '#1B6F8C', orn: 'wave', hf: 'Raleway', hw: 800, hc: true, ht: 0.1, hk: 3.1, sf: 'Raleway', sw: 800, sc: true, st: 0.14, sh: 'band', sk: 1.0, nf: 'Raleway', nw: 700, df: 'Raleway', dw: 400, pf: 'Raleway', pw: 800, pc: 'acc', il: 'leader', hd: 'classic', sp: 'fill', ph: 'round', band: 'tint' },
    { id: 'minimal', name: 'Minimal', hint: 'White, one sans, hairlines: calm and modern', bg: '#FFFFFF', ink: '#151515', muted: '#5A5A5A', acc: '#151515', rule: '#D6D6D6', orn: null, hf: 'Inter', hw: 700, ht: -0.02, hk: 3.1, sf: 'Inter', sw: 600, sc: true, st: 0.14, sh: 'under', nf: 'Inter', nw: 600, df: 'Inter', dw: 400, pf: 'Inter', pw: 600, il: 'right', hd: 'left', sp: 'fill', ph: 'rounded' },
    { id: 'ink', name: 'Ink saver', hint: 'Black on white, outlines only: sharp on any home printer', bg: '#FFFFFF', ink: '#000000', muted: '#2E2E2E', acc: '#000000', rule: '#000000', orn: 'hairline', ink2: true, hf: 'Lora', hw: 700, hk: 3.2, sf: 'Lora', sw: 700, sc: true, st: 0.14, sh: 'under', nf: 'Lora', nw: 700, df: 'Lora', dw: 400, di: true, pf: 'Lora', pw: 700, il: 'leader', hd: 'classic', sp: 'frame', ph: 'square' },

    /* Luxury: refined serif pairings, fine rules, deep or ivory grounds, generous air. */
    { id: 'fine', name: 'Fine dining', group: LUX, hint: 'Ivory, centred courses, tracked Cormorant capitals and a gilt hairline', bg: '#F7F2E8', ink: '#1E1B16', muted: '#5B5348', acc: '#8A6D3B', foil: 'gold', orn: 'hairline-double', hf: 'Cormorant Garamond', hw: 500, hc: true, ht: 0.16, hk: 3.0, sf: 'Cormorant Garamond', sw: 600, sc: true, st: 0.34, sh: 'rules', sk: 1.0, nf: 'Cormorant Garamond', nw: 600, nc: true, nt: 0.1, nk: 1.1, df: 'Cormorant Garamond', dw: 500, di: true, dk: 1.0, pf: 'Cormorant Garamond', pw: 600, pc: 'acc', il: 'center', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'winebar', name: 'Wine bar', group: LUX, hint: 'Claret pages, Playfair italics and old-gold prices', bg: '#3B0E19', ink: '#F5EBDD', muted: '#DEC9B8', acc: '#D8B46F', foil: 'gold', orn: 'double-thin', hf: 'Playfair Display', hw: 400, hi: true, hk: 3.6, sf: 'Playfair Display', sw: 500, sc: true, st: 0.26, sh: 'rules', nf: 'Playfair Display', nw: 700, df: 'Cormorant Garamond', dw: 500, di: true, dk: 0.95, pf: 'Playfair Display', pw: 500, pc: 'acc', il: 'right', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'patisserie', name: 'Pâtisserie', group: LUX, hint: 'Blush paper, rose-gold arches and a flowing script', bg: '#F9ECE8', ink: '#3B2327', muted: '#6B4C52', acc: '#9B5763', foil: 'rose', orn: 'arch', hf: 'Great Vibes', hw: 400, hk: 4.4, sf: 'Great Vibes', sw: 400, sh: 'script', sk: 2.1, nf: 'Marcellus', nw: 400, nc: true, nt: 0.1, df: 'Cormorant Garamond', dw: 500, di: true, dk: 1.0, pf: 'Marcellus', pw: 400, pc: 'acc', il: 'center', hd: 'classic', sp: 'frame', ph: 'arch' },
    { id: 'omakase', name: 'Omakase', group: LUX, hint: 'Ink black, an ensō and a vermilion seal, courses in quiet capitals', bg: '#141311', ink: '#EFE9DD', muted: '#BBB3A4', acc: '#E0644F', orn: 'omakase', hf: 'Cormorant Garamond', hw: 500, hc: true, ht: 0.3, hk: 2.7, sf: 'Cormorant Garamond', sw: 500, sc: true, st: 0.42, sh: 'rules', nf: 'Cormorant Garamond', nw: 600, nc: true, nt: 0.12, nk: 1.1, df: 'Jost', dw: 300, dk: 0.76, pf: 'Jost', pw: 300, il: 'center', hd: 'classic', sp: 'frame', ph: 'square' },
    { id: 'grandhotel', name: 'Five-star hotel', group: LUX, hint: 'Midnight navy, an engraved gold border, Cinzel and Garamond', bg: '#0F1B2D', ink: '#F1ECE2', muted: '#BAC1CD', acc: '#CDAE70', foil: 'gold', orn: 'engraved', hf: 'Cinzel', hw: 500, ht: 0.12, hk: 3.0, sf: 'Cinzel', sw: 500, st: 0.2, sh: 'orn', sk: 1.3, nf: 'EB Garamond', nw: 600, nk: 1.08, df: 'EB Garamond', dw: 400, di: true, pf: 'EB Garamond', pw: 600, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer, a gilt double frame and Bodoni capitals', bg: '#0D0D0F', ink: '#F4EFE4', muted: '#C9C1AE', acc: '#D4B26A', foil: 'gold', orn: 'double', hf: 'Bodoni Moda', hw: 500, hc: true, ht: 0.14, hk: 2.9, sf: 'Bodoni Moda', sw: 500, sc: true, st: 0.3, sh: 'rules', nf: 'Bodoni Moda', nw: 600, df: 'Montserrat', dw: 300, dk: 0.74, pf: 'Bodoni Moda', pw: 500, pc: 'acc', il: 'right', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'champagne', name: 'Champagne brunch', group: LUX, hint: 'Champagne paper, rose-gold hairlines and Italiana capitals', bg: '#F4ECDF', ink: '#3A2A22', muted: '#66524A', acc: '#9A6556', foil: 'rose', orn: 'hairline', hf: 'Italiana', hw: 400, hc: true, ht: 0.16, hk: 3.1, sf: 'Italiana', sw: 400, sc: true, st: 0.3, sh: 'rules', nf: 'Marcellus', nw: 400, nc: true, nt: 0.06, df: 'Cormorant Garamond', dw: 500, di: true, dk: 1.0, pf: 'Marcellus', pw: 400, pc: 'acc', il: 'center', hd: 'classic', sp: 'frame', ph: 'arch' },
    { id: 'emerald', name: 'Emerald room', group: LUX, hint: 'Deep emerald, gold laurels and Cinzel, like a grand salon', bg: '#0F3A2E', ink: '#F3EEDF', muted: '#C8D3C5', acc: '#D9BC7A', foil: 'gold', orn: 'laurel', hf: 'Cinzel', hw: 600, ht: 0.08, hk: 3.0, sf: 'Cinzel', sw: 500, st: 0.24, sh: 'orn', sk: 1.3, nf: 'Cormorant Garamond', nw: 700, nk: 1.12, df: 'Cormorant Garamond', dw: 500, di: true, pf: 'Cormorant Garamond', pw: 700, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'chefs', name: 'Chef’s table', group: LUX, hint: 'Pure white, a tasting menu of centred courses, Bodoni and air', bg: '#FFFFFF', ink: '#111111', muted: '#55524D', acc: '#111111', orn: 'hairline', hf: 'Bodoni Moda', hw: 400, hc: true, ht: 0.2, hk: 2.8, sf: 'Jost', sw: 400, sc: true, st: 0.4, sh: 'rules', sk: 0.9, nf: 'Bodoni Moda', nw: 500, nk: 1.1, df: 'Jost', dw: 300, dk: 0.74, pf: 'Jost', pw: 400, il: 'center', hd: 'classic', sp: 'frame', ph: 'round' },
    { id: 'marble', name: 'Marble and brass', group: LUX, hint: 'White marble with grey veins, Gloock and brass leaders', bg: '#F6F5F2', ink: '#151515', muted: '#4B4A47', acc: '#8C6D2E', foil: 'gold', orn: 'marble', hf: 'Gloock', hw: 400, hk: 3.3, sf: 'Jost', sw: 500, sc: true, st: 0.3, sh: 'rules', sk: 0.95, nf: 'Gloock', nw: 400, df: 'Jost', dw: 300, dk: 0.76, pf: 'Gloock', pw: 400, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'round' },

    /* Salon and spa price lists (services, times and prices). */
    { id: 'spa', name: 'Spa serenity', group: 'salon', hint: 'Sage mist, a hairline frame, Cormorant and spaced capitals', bg: '#EEF1EB', ink: '#2C3A32', muted: '#526158', acc: '#4F6E5C', orn: 'botanical', hf: 'Cormorant Garamond', hw: 500, hk: 3.6, sf: 'Jost', sw: 400, sc: true, st: 0.32, sh: 'rules', sk: 0.95, nf: 'Cormorant Garamond', nw: 600, nk: 1.12, df: 'Jost', dw: 300, dk: 0.76, pf: 'Jost', pw: 400, pc: 'acc', il: 'leader', lead: 'line', hd: 'classic', sp: 'frame', ph: 'arch' },
    { id: 'salon', name: 'Blush salon', group: 'salon', hint: 'Blush pink, an arch frame, Playfair italics and Montserrat', bg: '#FAEEEC', ink: '#3A2228', muted: '#664650', acc: '#9E4757', orn: 'arch', hf: 'Playfair Display', hw: 500, hi: true, hk: 3.5, sf: 'Montserrat', sw: 600, sc: true, st: 0.24, sh: 'rules', sk: 0.95, nf: 'Montserrat', nw: 600, df: 'Montserrat', dw: 400, dk: 0.8, pf: 'Playfair Display', pw: 600, pc: 'acc', il: 'leader', hd: 'classic', sp: 'fill', ph: 'arch' },
    { id: 'barber', name: 'Barber shop', group: 'salon', hint: 'Charcoal, pole stripes down the edges, Oswald capitals', bg: '#1A1A1A', ink: '#F1EDE4', muted: '#CBC5B9', acc: '#D2AD64', acc2: '#C0392B', acc3: '#2E5AA8', orn: 'pole', hf: 'Alfa Slab One', hw: 400, hk: 3.3, sf: 'Oswald', sw: 600, sc: true, st: 0.16, sh: 'rules', nf: 'Oswald', nw: 500, nc: true, nt: 0.04, df: 'Barlow', dw: 400, pf: 'Oswald', pw: 600, pc: 'acc', il: 'leader', hd: 'classic', sp: 'frame', ph: 'square' }
  ];
  var BY = {};
  S.forEach(function (s) { BY[s.id] = s; });
  var SK = { rules: 1, orn: 1.5, under: 1.05, band: 1.1, script: 2, chalk: 1.8, box: 1.3, index: 1.3, tab: 1.1, pill: 1.15 };

  /* ---------- Formats ---------- */
  function mmPx(n, dpi) { return Math.round(n / 25.4 * dpi); }
  function psize(id, name, w, h, dpi, paper, group) { return { id: id, name: name, w: mmPx(w, dpi), h: mmPx(h, dpi), group: group, print: { v: 1, paper: paper, w: w, h: h, dpi: dpi } }; }
  /* A3 at 240 dpi (2806 × 3969 px, 11 MP) stays under the 4096 px edge the studio plans for, so it exports at 1×. */
  var SIZES = [
    psize('a4', 'A4', 210, 297, 300, 'a4', 'Print'),
    psize('letter', 'US Letter', 215.9, 279.4, 300, 'letter', 'Print'),
    psize('a3', 'A3 poster', 297, 420, 240, 'a3', 'Print'),
    psize('dl', 'DL long menu', 99, 210, 300, 'dl', 'Print'),
    psize('bifold', 'Bi-fold A4', 297, 210, 300, 'a4-landscape', 'Folded'),
    psize('trifold', 'Tri-fold A4', 297, 210, 300, 'a4-landscape', 'Folded'),
    psize('tent-a5', 'A5 table tent', 210, 297, 300, 'a4', 'Table tent'),
    psize('tent-a6', 'A6 table tent', 148, 210, 300, 'a5', 'Table tent'),
    { id: 'board-wide', name: 'Board 16:9', w: 1920, h: 1080, group: 'Screens' },
    { id: 'board-tall', name: 'Board 9:16', w: 1080, h: 1920, group: 'Screens' },
    { id: 'post', name: 'Post 4:5', w: 1080, h: 1350, group: 'Social' },
    { id: 'story', name: 'Story 9:16', w: 1080, h: 1920, group: 'Social' }
  ];
  /* base: an item name's size (pt on paper, px on screens). m: the margin (mm or px). cols: columns to try. qr: the code's
     side (mm or px). floor / warn: the smallest description size (pt or px) and the size below which the form warns. */
  var FMT = {
    a4: { kind: 'page', base: 11.5, m: 13, cols: [2, 1], qr: 24, head: 0.27, foot: 0.17, floor: 5.6, warn: 7 },
    letter: { kind: 'page', base: 11.5, m: 13, cols: [2, 1], qr: 24, head: 0.27, foot: 0.17, floor: 5.6, warn: 7 },
    a3: { kind: 'page', base: 15.5, m: 18, cols: [2, 3, 1], qr: 30, head: 0.26, foot: 0.15, floor: 7, warn: 9 },
    dl: { kind: 'page', base: 9.2, m: 8, cols: [1], qr: 18, head: 0.2, foot: 0.16, floor: 5.4, warn: 6.6, lean: ['hours', 'wifi', 'note'] },
    bifold: { kind: 'bifold', base: 10.4, m: 11, qr: 26, floor: 5.4, warn: 6.8 },
    trifold: { kind: 'trifold', base: 9.4, m: 8.5, qr: 24, floor: 5.2, warn: 6.6 },
    'tent-a5': { kind: 'tent', base: 10, m: 9, qr: 22, floor: 5.4, warn: 6.6, lean: ['wifi'] },
    'tent-a6': { kind: 'tent', base: 8.2, m: 6.5, qr: 18, floor: 5, warn: 6, lean: ['wifi'] },
    'board-wide': { kind: 'page', screen: true, base: 31, m: 64, cols: [3, 2], qr: 190, head: 0.27, foot: 0.17, floor: 16, warn: 19, side: true },
    'board-tall': { kind: 'page', screen: true, base: 32, m: 60, cols: [2, 1], qr: 200, head: 0.2, foot: 0.13, floor: 17, warn: 20 },
    post: { kind: 'page', screen: true, base: 27, m: 56, cols: [2, 1], qr: 160, head: 0.22, foot: 0.15, floor: 15, warn: 18, lean: ['hours', 'social'] },
    story: { kind: 'page', screen: true, base: 30, m: 60, cols: [1, 2], qr: 190, head: 0.2, foot: 0.13, floor: 16, warn: 19, top: 220, bottom: 280, lean: ['hours', 'social'] }
  };

  /* ---------- Ornaments of our own (one SVG layer a panel; luxe draws the rest) ---------- */
  function f1(n) { return String(r1(n)); }
  function clipOpen(A, P) {
    var id = 'mclip' + (++A.n);
    A.defs.push('<clipPath id="' + id + '"><rect x="' + f1(P.x) + '" y="' + f1(P.y) + '" width="' + f1(P.w) + '" height="' + f1(P.h) + '"/></clipPath>');
    A.add('<g clip-path="url(#' + id + ')">');
  }
  /* Where our borders leave room for words, in u from the panel's edge: [top, right, bottom, left]. */
  var OWN_INNER = { wood: [7, 7, 7, 7], checker: [9, 5, 9, 5], tape: [6, 6, 8, 6], jaali: [10, 10, 10, 10], leaf: [12, 6, 12, 6], truck: [12, 5, 9, 5], gingham: [9, 5, 9, 5], seigaiha: [6, 6, 13, 6], scallop: [8, 5, 8, 5], citrus: [11, 6, 11, 6], papel: [13, 5, 6, 5], pole: [6, 9, 6, 9], omakase: [17, 7, 7, 7] };
  /* Luxe ornaments without an INNER entry that still reach into the page (a dot and rule, a red square). */
  var LUXE_INNER = { dot: [15, 6, 6, 6], swiss: [19, 6, 6, 6] };
  function ownOrnament(A, kind, P, u, T, rnd) {
    var x = P.x, y = P.y, w = P.w, h = P.h, i, out = '';
    clipOpen(A, P);
    if (kind === 'omakase') {
      /* A hairline frame, and an ensō with a vermilion seal at the head of the page, like a signature. */
      A.frame(x + 4 * u, y + 4 * u, w - 8 * u, h - 8 * u, T.muted, Math.max(1, 0.1 * u));
      A.enso(x + w / 2, y + 9.6 * u, 4.4 * u, T.ink, 0.55 * u);
      A.box(x + w / 2 + 3.1 * u, y + 11.2 * u, 2.2 * u, 2.2 * u, T.acc, { rx: 0.25 * u });
    } else if (kind === 'wood') {
      var t = 3.4 * u;
      A.frame(x + t / 2, y + t / 2, w - t, h - t, '#7A5232', t);
      A.frame(x + t * 0.2, y + t * 0.2, w - t * 0.4, h - t * 0.4, '#5A3B22', t * 0.3);
      A.frame(x + t + 0.25 * u, y + t + 0.25 * u, w - 2 * t - 0.5 * u, h - 2 * t - 0.5 * u, '#14181A', 0.5 * u, { });
      for (i = 0; i < 18; i++) { var yy = y + rnd() * h, len = (6 + rnd() * 18) * u; A.rule(x + 0.6 * u, yy, x + 0.6 * u, yy + len, '#9C6B43', 0.25 * u); A.rule(x + w - 0.6 * u, yy, x + w - 0.6 * u, yy + len, '#9C6B43', 0.25 * u); }
    } else if (kind === 'checker') {
      var cs = 2.2 * u, cols = Math.ceil(w / cs);
      [y, y + h - 2 * cs].forEach(function (yy) {
        for (var r = 0; r < 2; r++) for (var c = 0; c < cols; c++) if ((r + c) % 2 === 0) A.box(x + c * cs, yy + r * cs, cs, cs, '#1B1B1B');
      });
      A.rule(x, y + 2 * cs + 0.9 * u, x + w, y + 2 * cs + 0.9 * u, T.acc, 0.5 * u);
      A.rule(x, y + h - 2 * cs - 0.9 * u, x + w, y + h - 2 * cs - 0.9 * u, T.acc, 0.5 * u);
    } else if (kind === 'tape') {
      A.halftone(x + w * 0.62, y, w * 0.38, h * 0.22, 2.1 * u, T.tone, 0.55 * u);
      A.halftone(x, y + h * 0.82, w * 0.34, h * 0.18, 2.1 * u, T.tone, 0.55 * u);
      A.box(x, y + h - 2.2 * u, w, 2.2 * u, '#111111');
      for (i = 0; i < Math.ceil(w / (4 * u)); i++) A.path('M' + f1(x + i * 4 * u) + ' ' + f1(y + h - 2.2 * u) + 'l' + f1(2 * u) + ' ' + f1(2.2 * u) + 'h' + f1(1.4 * u) + 'l' + f1(-2 * u) + ' ' + f1(-2.2 * u) + 'z', T.acc2 || '#E4572E');
    } else if (kind === 'jaali') {
      A.frame(x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u, T.acc, 0.45 * u);
      A.frame(x + 4.2 * u, y + 4.2 * u, w - 8.4 * u, h - 8.4 * u, T.acc2, 0.18 * u);
      A.beads(x + 5.4 * u, y + 5.4 * u, x + w - 5.4 * u, y + 5.4 * u, T.acc2, 0.22 * u, 1.4 * u);
      A.beads(x + 5.4 * u, y + h - 5.4 * u, x + w - 5.4 * u, y + h - 5.4 * u, T.acc2, 0.22 * u, 1.4 * u);
      [[x + 3 * u, y + 3 * u], [x + w - 3 * u, y + 3 * u], [x + 3 * u, y + h - 3 * u], [x + w - 3 * u, y + h - 3 * u]].forEach(function (c) {
        var R = 5.5 * u;
        for (var k = 0; k < 12; k++) out += '<ellipse cx="' + f1(c[0]) + '" cy="' + f1(c[1] - R * 0.55) + '" rx="' + f1(R * 0.18) + '" ry="' + f1(R * 0.5) + '" transform="rotate(' + (k * 30) + ' ' + f1(c[0]) + ' ' + f1(c[1]) + ')" fill="' + (k % 2 ? T.acc : T.acc2) + '" opacity=".9"/>';
        out += '<circle cx="' + f1(c[0]) + '" cy="' + f1(c[1]) + '" r="' + f1(R * 0.24) + '" fill="' + T.bg + '" stroke="' + T.acc + '" stroke-width="' + f1(0.25 * u) + '"/>';
        out += '<circle cx="' + f1(c[0]) + '" cy="' + f1(c[1]) + '" r="' + f1(R * 1.18) + '" fill="none" stroke="' + T.acc2 + '" stroke-width="' + f1(0.2 * u) + '" stroke-dasharray="' + f1(0.5 * u) + ' ' + f1(0.7 * u) + '"/>';
      });
      A.add(out);
    } else if (kind === 'leaf') {
      var leaf = function (cx, cy, L, ang, col) {
        var d = 'M0 0C' + f1(L * 0.25) + ' ' + f1(-L * 0.2) + ' ' + f1(L * 0.75) + ' ' + f1(-L * 0.2) + ' ' + f1(L) + ' 0C' + f1(L * 0.75) + ' ' + f1(L * 0.2) + ' ' + f1(L * 0.25) + ' ' + f1(L * 0.2) + ' 0 0Z';
        var veins = '';
        for (var k = 1; k < 9; k++) { var vx = L * k / 9; veins += 'M' + f1(vx) + ' 0l' + f1(L * 0.05) + ' ' + f1(-L * 0.16 * Math.sin(Math.PI * k / 9)) + 'M' + f1(vx) + ' 0l' + f1(L * 0.05) + ' ' + f1(L * 0.16 * Math.sin(Math.PI * k / 9)); }
        A.add('<g transform="translate(' + f1(cx) + ' ' + f1(cy) + ') rotate(' + ang + ')"><path d="' + d + '" fill="' + col + '"/><path d="M0 0H' + f1(L) + veins + '" stroke="#DCEBC4" stroke-width="' + f1(L * 0.006) + '" fill="none" opacity=".8"/></g>');
      };
      leaf(x - 6 * u, y - 1 * u, 30 * u, 14, '#2E6B2E'); leaf(x - 3 * u, y + 5 * u, 20 * u, 4, '#4C8C3A');
      leaf(x + w + 6 * u, y + h + 1 * u, 30 * u, 194, '#2E6B2E'); leaf(x + w + 3 * u, y + h - 5 * u, 20 * u, 184, '#4C8C3A');
    } else if (kind === 'truck') {
      var cols2 = [T.acc, T.acc3, T.acc2, '#1C6DD0', '#E85D9E'], nb = Math.max(8, Math.round(w / (6 * u))), bw = w / nb;
      A.box(x, y, w, 1.3 * u, T.acc2);
      A.rule(x, y + 2.2 * u, x + w, y + 2.2 * u, T.ink, 0.15 * u);
      for (i = 0; i < nb; i++) A.path('M' + f1(x + i * bw + 0.3 * u) + ' ' + f1(y + 2.2 * u) + 'H' + f1(x + (i + 1) * bw - 0.3 * u) + 'L' + f1(x + (i + 0.5) * bw) + ' ' + f1(y + 7 * u) + 'Z', cols2[i % cols2.length]);
      [T.acc, T.acc3, T.acc2].forEach(function (c, k) { A.box(x, y + h - (6 - k * 1.8) * u, w, 1.4 * u, c); });
      A.frame(x + 1.6 * u, y + 8.6 * u, w - 3.2 * u, h - 15.6 * u, T.acc, 0.3 * u);
    } else if (kind === 'gingham') {
      var g = 1.6 * u, nn = Math.ceil(w / g), bh = 5 * u;
      [y, y + h - bh].forEach(function (yy) {
        A.box(x, yy, w, bh, '#FFFFFF');
        for (var c = 0; c < nn; c += 2) A.box(x + c * g, yy, g, bh, T.acc, { opacity: 0.55 });
        for (var r = 0; r * g < bh; r += 2) A.box(x, yy + r * g, w, g, T.acc, { opacity: 0.55 });
      });
      A.rule(x, y + bh + 0.6 * u, x + w, y + bh + 0.6 * u, T.acc2, 0.35 * u);
      A.rule(x, y + h - bh - 0.6 * u, x + w, y + h - bh - 0.6 * u, T.acc2, 0.35 * u);
    } else if (kind === 'seigaiha') {
      var R2 = 3.4 * u, rows = 3, top = y + h - rows * R2 * 0.95;
      for (var rr = 0; rr <= rows; rr++) for (i = -1; i * R2 * 2 < w + R2 * 2; i++) {
        var cx = x + i * R2 * 2 + (rr % 2 ? R2 : 0), cy = top + rr * R2 * 0.95;
        for (var ring = 3; ring >= 1; ring--) out += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R2 * ring / 3) + '" fill="' + (ring === 3 ? T.bg : 'none') + '" stroke="' + T.acc + '" stroke-opacity=".55" stroke-width="' + f1(0.22 * u) + '"/>';
      }
      A.add(out);
      A.box(x + w - 9 * u, y + 4.5 * u, 4.2 * u, 4.2 * u, T.acc, { rx: 0.5 * u });
      A.frame(x + w - 8.4 * u, y + 5.1 * u, 3 * u, 3 * u, T.bg, 0.22 * u);
    } else if (kind === 'scallop') {
      var sr = 2.2 * u, ns = Math.ceil(w / (2 * sr)) + 1;
      var top2 = 'M' + f1(x) + ' ' + f1(y) + 'V' + f1(y + 3 * u), bot = 'M' + f1(x) + ' ' + f1(y + h) + 'V' + f1(y + h - 3 * u);
      for (i = 0; i < ns; i++) { top2 += 'a' + f1(sr) + ' ' + f1(sr) + ' 0 0 0 ' + f1(2 * sr) + ' 0'; bot += 'a' + f1(sr) + ' ' + f1(sr) + ' 0 0 1 ' + f1(2 * sr) + ' 0'; }
      A.path(top2 + 'V' + f1(y) + 'Z', T.acc2); A.path(bot + 'V' + f1(y + h) + 'Z', T.acc2);
      A.beads(x + sr, y + 5.6 * u, x + w - sr, y + 5.6 * u, T.acc, 0.25 * u, 1.6 * u);
      A.beads(x + sr, y + h - 5.6 * u, x + w - sr, y + h - 5.6 * u, T.acc, 0.25 * u, 1.6 * u);
    } else if (kind === 'citrus') {
      var slice = function (cx, cy, R, rind, flesh) {
        out += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R) + '" fill="' + rind + '"/><circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(R * 0.86) + '" fill="#FFF8E6"/>';
        for (var k = 0; k < 10; k++) { var a0 = k * Math.PI / 5 + 0.05, a1 = (k + 1) * Math.PI / 5 - 0.05, rr2 = R * 0.8; out += '<path d="M' + f1(cx) + ' ' + f1(cy) + 'L' + f1(cx + Math.cos(a0) * rr2) + ' ' + f1(cy + Math.sin(a0) * rr2) + 'A' + f1(rr2) + ' ' + f1(rr2) + ' 0 0 1 ' + f1(cx + Math.cos(a1) * rr2) + ' ' + f1(cy + Math.sin(a1) * rr2) + 'Z" fill="' + flesh + '" opacity=".9"/>'; }
      };
      slice(x + w - 1 * u, y + 1 * u, 9.5 * u, T.acc, '#FFA94D'); slice(x + w - 12 * u, y - 2 * u, 5.5 * u, T.acc2, '#C0E57A');
      slice(x + 1 * u, y + h - 1 * u, 9 * u, T.acc3, '#FFE08A'); slice(x + 11 * u, y + h + 2 * u, 5 * u, T.acc, '#FFA94D');
      A.add(out);
    } else if (kind === 'papel') {
      var cs2 = [T.acc, T.acc2, T.acc3, '#7B2CBF', '#2EC4B6'], np = Math.max(6, Math.round(w / (9 * u))), pw = w / np;
      A.path('M' + f1(x) + ' ' + f1(y + 1.2 * u) + 'Q' + f1(x + w / 2) + ' ' + f1(y + 2.6 * u) + ' ' + f1(x + w) + ' ' + f1(y + 1.2 * u), T.muted, 0.18 * u);
      for (i = 0; i < np; i++) {
        var px = x + i * pw + 0.5 * u, py = y + 1.2 * u + Math.sin(Math.PI * (i + 0.5) / np) * 1.4 * u, ww = pw - u, hh = 8 * u, c = cs2[i % cs2.length];
        var d = 'M' + f1(px) + ' ' + f1(py) + 'h' + f1(ww) + 'v' + f1(hh * 0.8);
        for (var z = 0; z < 4; z++) d += 'l' + f1(-ww / 8) + ' ' + f1(hh * 0.2) + 'l' + f1(-ww / 8) + ' ' + f1(-hh * 0.2);
        A.path(d + 'Z', c);
        out += '<circle cx="' + f1(px + ww / 2) + '" cy="' + f1(py + hh * 0.42) + '" r="' + f1(ww * 0.14) + '" fill="' + T.bg + '"/>';
        out += '<path d="M' + f1(px + ww * 0.2) + ' ' + f1(py + hh * 0.2) + 'l' + f1(ww * 0.08) + ' ' + f1(hh * 0.08) + 'M' + f1(px + ww * 0.8) + ' ' + f1(py + hh * 0.2) + 'l' + f1(-ww * 0.08) + ' ' + f1(hh * 0.08) + '" stroke="' + T.bg + '" stroke-width="' + f1(ww * 0.06) + '" stroke-linecap="round"/>';
      }
      A.add(out);
    } else if (kind === 'pole') {
      var pwid = 3.2 * u;
      [x + 1.4 * u, x + w - 1.4 * u - pwid].forEach(function (px2) {
        A.box(px2, y, pwid, h, '#F4F1EA');
        var cs3 = [T.acc2, T.acc3], k = 0;
        for (var yy2 = y - pwid; yy2 < y + h; yy2 += pwid * 1.1) A.path('M' + f1(px2) + ' ' + f1(yy2) + 'l' + f1(pwid) + ' ' + f1(pwid * 0.9) + 'v' + f1(pwid * 0.5) + 'l' + f1(-pwid) + ' ' + f1(-pwid * 0.9) + 'z', cs3[k++ % 2]);
        A.frame(px2, y - u, pwid, h + 2 * u, T.acc, 0.25 * u);
      });
    }
    A.add('</g>');
  }
  /* Background textures under everything, as one SVG layer a page. */
  function texture(A, kind, P, u, T, rnd) {
    var i, out = '';
    clipOpen(A, P);
    if (kind === 'chalk') {
      for (i = 0; i < 14; i++) out += '<ellipse cx="' + f1(P.x + rnd() * P.w) + '" cy="' + f1(P.y + rnd() * P.h) + '" rx="' + f1((14 + rnd() * 30) * u) + '" ry="' + f1((5 + rnd() * 12) * u) + '" transform="rotate(' + Math.round(rnd() * 40 - 20) + ' ' + f1(P.x + P.w / 2) + ' ' + f1(P.y + P.h / 2) + ')" fill="#FFFFFF" opacity="' + (0.025 + rnd() * 0.03).toFixed(3) + '"/>';
      for (i = 0; i < 26; i++) { var sx = P.x + rnd() * P.w, sy = P.y + rnd() * P.h; out += '<path d="M' + f1(sx) + ' ' + f1(sy) + 'c' + f1(6 * u) + ' ' + f1(-1.2 * u) + ' ' + f1(12 * u) + ' ' + f1(1.4 * u) + ' ' + f1((16 + rnd() * 14) * u) + ' ' + f1((rnd() - 0.5) * 3 * u) + '" stroke="#FFFFFF" stroke-width="' + f1((0.8 + rnd() * 1.6) * u) + '" stroke-linecap="round" fill="none" opacity="' + (0.02 + rnd() * 0.025).toFixed(3) + '"/>'; }
    } else if (kind === 'kraft') {
      var nfib = Math.round(Math.min(420, P.w * P.h / (u * u) / 22));
      for (i = 0; i < nfib; i++) { var fx = P.x + rnd() * P.w, fy = P.y + rnd() * P.h, a = rnd() * Math.PI, L = (0.6 + rnd() * 2.2) * u; out += '<path d="M' + f1(fx) + ' ' + f1(fy) + 'l' + f1(Math.cos(a) * L) + ' ' + f1(Math.sin(a) * L) + '" stroke="' + (i % 3 ? '#7B5A35' : '#F1D9B5') + '" stroke-width="' + f1(0.14 * u) + '" opacity=".35"/>'; }
    }
    A.add(out);
    A.add('</g>');
  }

  /* ---------- Marks as SVG ---------- */
  function markSvg(ids, hgt, C, T) {
    var gap = hgt * 0.28, x = 0, out = '', dark = T.dark;
    var green = dark ? '#57C46F' : '#1E7B34', red = dark ? '#FF7A68' : '#A8261B', amber = dark ? '#F2B441' : '#9A6100', chilli = dark ? '#FF6B57' : '#C0281B';
    var tagC = T.ink2 ? '#000000' : C.ensure(T.muted, T.bg, 4.5), starC = T.ink2 ? '#000000' : C.ensure(T.acc, T.bg, 3);
    if (T.ink2) green = red = amber = chilli = '#000000';
    var s = hgt, sw = Math.max(1, s * 0.09);
    ids.forEach(function (id) {
      var c = s / 2;
      if (id === 'veg' || id === 'nonveg' || id === 'egg') {
        var col = id === 'veg' ? green : id === 'nonveg' ? red : amber;
        out += '<rect x="' + f1(x + sw / 2) + '" y="' + f1(sw / 2) + '" width="' + f1(s - sw) + '" height="' + f1(s - sw) + '" rx="' + f1(s * 0.22) + '" fill="none" stroke="' + col + '" stroke-width="' + f1(sw) + '"/>';
        if (id === 'nonveg') out += '<path d="M' + f1(x + c) + ' ' + f1(s * 0.24) + 'L' + f1(x + s * 0.76) + ' ' + f1(s * 0.72) + 'H' + f1(x + s * 0.24) + 'Z" fill="' + col + '"/>';
        else if (id === 'egg') out += '<ellipse cx="' + f1(x + c) + '" cy="' + f1(c) + '" rx="' + f1(s * 0.19) + '" ry="' + f1(s * 0.25) + '" fill="' + col + '"/>';
        else out += '<circle cx="' + f1(x + c) + '" cy="' + f1(c) + '" r="' + f1(s * 0.22) + '" fill="' + col + '"/>';
        x += s + gap;
      } else if (TAG_CODE[id]) {
        var code = TAG_CODE[id], bw = s * (code.length > 1 ? 1.5 : 1);
        out += '<rect x="' + f1(x + sw / 2) + '" y="' + f1(sw / 2) + '" width="' + f1(bw - sw) + '" height="' + f1(s - sw) + '" rx="' + f1(s / 2 - sw / 2) + '" fill="none" stroke="' + tagC + '" stroke-width="' + f1(sw) + '"/>';
        out += '<text x="' + f1(x + bw / 2) + '" y="' + f1(s * 0.69) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + f1(s * 0.5) + '" fill="' + tagC + '">' + code + '</text>';
        x += bw + gap;
      } else if (id === 'spicy' || id === 'hot') {
        var nch = id === 'hot' ? 2 : 1;
        for (var k = 0; k < nch; k++) {
          out += '<path d="M' + f1(x + s * 0.62) + ' ' + f1(s * 0.2) + 'C' + f1(x + s * 0.95) + ' ' + f1(s * 0.3) + ' ' + f1(x + s * 0.9) + ' ' + f1(s * 0.78) + ' ' + f1(x + s * 0.18) + ' ' + f1(s * 0.95) + 'C' + f1(x + s * 0.52) + ' ' + f1(s * 0.72) + ' ' + f1(x + s * 0.6) + ' ' + f1(s * 0.5) + ' ' + f1(x + s * 0.5) + ' ' + f1(s * 0.32) + 'Z" fill="' + chilli + '"/>';
          out += '<path d="M' + f1(x + s * 0.56) + ' ' + f1(s * 0.26) + 'Q' + f1(x + s * 0.6) + ' ' + f1(s * 0.06) + ' ' + f1(x + s * 0.82) + ' ' + f1(s * 0.06) + '" stroke="' + green + '" stroke-width="' + f1(sw * 1.2) + '" fill="none" stroke-linecap="round"/>';
          x += s * 0.92;
        }
        x += gap;
      } else if (id === 'chef') {
        var R = s * 0.5, r = s * 0.21, d = '';
        for (var j = 0; j < 10; j++) { var a = Math.PI * j / 5 - Math.PI / 2, q = j % 2 ? r : R; d += (j ? 'L' : 'M') + f1(x + c + q * Math.cos(a)) + ' ' + f1(c + 0.04 * s + q * Math.sin(a)); }
        out += '<path d="' + d + 'Z" fill="' + starC + '"/>';
        x += s + gap;
      } else if (id === 'new') {
        var nw = s * 2.1, fill = T.ink2 ? '#000000' : C.ensure(T.acc, T.bg, 3), txt = C.readable(fill, ['#FFFFFF', '#111111']);
        out += '<rect x="0" y="0" width="' + f1(nw) + '" height="' + f1(s) + '" rx="' + f1(s * 0.25) + '" fill="' + fill + '" transform="translate(' + f1(x) + ' 0)"/>';
        out += '<text x="' + f1(x + nw / 2) + '" y="' + f1(s * 0.71) + '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + f1(s * 0.56) + '" letter-spacing="' + f1(s * 0.04) + '" fill="' + txt + '">NEW</text>';
        x += nw + gap;
      }
    });
    var w = Math.max(1, x - gap);
    return { w: w, h: s, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(s) + '">' + out + '</svg>' };
  }

  /* ---------- Build ---------- */
  function build(v, env) {
    var C = env.color, X = M.luxe, K = M.kit, rnd = env.random;
    var sid = typeof env.size === 'string' ? env.size : env.size && env.size.id;
    var F = FMT[sid] || FMT.a4, W = env.W, H = env.H;
    var dpi = env.print.paper ? env.print.dpi : 0;
    var px = function (n) { return F.screen ? n : n / 25.4 * dpi; };            /* mm (or px on screens) → px */
    var ptp = function (n) { return F.screen ? n : n / 72 * dpi; };            /* pt (or px on screens) → px */
    var base = ptp(F.base);

    /* The look */
    var T = Object.assign({ hk: 3.3, sk: 0, nk: 1, dk: 0.8, pk: 1, lead: 'dots', ph: 'round' }, BY[env.style] || S[0]);
    if (v.accent && !T.ink2) T.acc = v.accent;
    T.dark = C.isDark(T.bg);
    T.inkC = C.readable(T.bg, [T.ink, T.dark ? '#FFFFFF' : '#111111']);
    T.mutedC = C.ensure(T.muted, T.bg, 4.6);
    T.accC = C.ensure(T.acc, T.bg, 4.6);
    T.ruleC = T.rule || C.mix(T.bg, T.inkC, T.dark ? 0.32 : 0.26);
    T.priceC = T.pc === 'acc' ? T.accC : T.inkC;
    T.sk = T.sk || SK[T.sh] || 1;
    T.tone = C.mix(T.bg, T.inkC, 0.16);
    /* Small capitals (titles, labels, the hours heading) never in a script face. */
    var scripty = T.sh === 'script' || T.sh === 'chalk';
    T.kf = scripty ? T.nf : T.sf; T.kw = scripty ? T.nw : T.sw;
    var foilText = T.foil && X ? X.foilFill(C, T.foil, T.bg) : null;
    var align = T.hd === 'left' ? 'left' : 'center';
    var memo = {}, gmemo = {};
    function fitT(spec) {
      var k = [spec.text, spec.font, spec.weight, spec.italic ? 1 : 0, r2(spec.size), r1(spec.w), spec.lineHeight || 1.2, spec.tracking || 0, spec.uppercase ? 1 : 0].join('|');
      if (memo[k]) return memo[k];
      var f = env.fit(Object.assign({}, spec, { min: spec.size }));
      memo[k] = f;
      return f;
    }
    /* Template fields for "Make one for each row of a list": the value inside the layer's text becomes {{key}}. */
    function fieldIn(l, key, val) {
      val = str(val);
      if (!K || !l || !val || val.length > 180 || /[{}|]/.test(val) || l.text.indexOf(val) < 0) return l;
      fieldVals[key] = val;
      l.text = l.text.replace(val, '{{' + key + '|default:' + val + '}}');
      l.overflow = 'shrink';
      l.minSize = r2(l.size * 0.6);
      return l;
    }
    /* Shrinks a spec until it takes at most n lines (or reaches min), for one-off lines like a long name. */
    function lines(spec, n, min) {
      var sp = Object.assign({}, spec), f = fitT(sp);
      for (var i = 0; i < 10 && f.lineCount > n && sp.size > min; i++) { sp.size = Math.max(min, sp.size * 0.88); f = fitT(sp); }
      return { spec: sp, fit: f };
    }
    function txt(spec, x, y) {
      return env.text(Object.assign({}, spec, { x: x, y: y, min: spec.size }));
    }

    /* The content */
    var rows = rowsOf(v.items);
    var cur = v.currency || 'gbp', whole = numericWhole(rows.map(function (r) { return r.price; }).concat((v.specials || []).map(function (r) { return Array.isArray(r) ? r[1] : ''; })), cur);
    var photos = (v.photos || []).filter(Boolean), byName = {};
    photos.forEach(function (id) { var nm = (env.photoName(id) || '').toLowerCase(); if (nm) { byName[nm] = id; byName[nm.replace(/\.[a-z0-9]+$/, '')] = id; } });
    var named = rows.some(function (r) { return r.photo; }), pn = 0;
    rows.forEach(function (r) {
      r.priceF = price(r.price, cur, v.decimals, whole);
      if (named) { var p = str(r.photo).toLowerCase(); r.src = /^\d{1,2}$/.test(p) ? photos[Number(p) - 1] || '' : byName[p] || byName[p.replace(/\.[a-z0-9]+$/, '')] || ''; }
      else r.src = pn < photos.length && (r.name || r.desc) ? photos[pn++] : '';
    });
    var secs = sectionsOf(rows);
    if (!secs.length) secs = [{ name: v.kind === 'services' ? 'Services' : 'Menu', items: [{ name: v.kind === 'services' ? 'Your first service' : 'Your first dish', price: '', priceF: '', desc: 'Type or paste your menu in the form.', tags: [], dur: '', src: '' }] }];
    var specials = (v.specials || []).map(function (r) { r = Array.isArray(r) ? r : [r]; return { name: str(r[0]), priceF: price(r[1], cur, v.decimals, whole), note: str(r[2]) }; }).filter(function (r) { return r.name; });
    var usedTags = {};
    rows.forEach(function (r) { r.tags.forEach(function (t) { usedTags[t] = 1; }); });
    var legendTags = TAG_ORDER.filter(function (t) { return usedTags[t]; });
    var code = payload(v);
    var hours = str(v.hours).split(/\n+/).map(str).filter(Boolean);
    var fieldVals = {};
    var services = v.kind === 'services';

    /* ---------- Blocks: specials, section heads, items ---------- */
    function sz(s) { var n = base * s; return { n: n * T.nk, d: n * T.dk, p: n * T.pk * T.nk, sec: n * T.sk, gap: n * 0.62, secGap: n * 1.45, secAfter: n * 0.55, u: n }; }
    function itemG(it, w, s) {
      var z = sz(s), il = T.il, center = il === 'center';
      var thumb = it.src ? Math.round(z.u * (center ? 3.8 : 3.2)) : 0, tx = thumb && !center ? thumb + z.u * 0.7 : 0, tw = w - tx;
      var marks = it.tags && it.tags.length ? markSvg(it.tags, z.n * 0.78, C, T) : null;
      var pspec = it.priceF ? { text: it.priceF, font: T.pf, weight: T.pw, size: z.p, lineHeight: 1.18, color: T.priceC, align: 'right' } : null;
      var pf = pspec ? fitT(Object.assign({ w: Math.max(z.u * 3, tw * 0.42) }, pspec)) : null;
      var pw = pf ? Math.ceil(pf.textWidth) + 2 : 0, gap = z.u * 0.9;
      /* A very wide price ("£1,249.50 / £1,899.00" in a narrow column) goes on its own line below the name. */
      if (!center && pw > tw * 0.3) il = 'inline';
      var nameW = center ? tw * 0.9 : il === 'inline' ? tw : tw - (pw ? pw + gap : 0);
      var nspec = { text: it.name || ' ', font: T.nf, weight: T.nw, size: z.n, uppercase: !!T.nc, tracking: T.nt || 0, lineHeight: 1.16, color: T.inkC, align: center ? 'center' : 'left', name: 'Item · ' + str(it.name).slice(0, 40) };
      /* A word wider than the room for the name ("SLOW-ROASTED" in tracked capitals beside a photo and a price) used
         to be cut in the middle. The price moves below the name to give it the full width, and if one word is still
         too wide the name is set a little smaller. */
      var wide = 0;
      str(it.name).split(/\s+/).forEach(function (word) { if (word.length > 5) wide = Math.max(wide, fitT(Object.assign({ w: 100000 }, nspec, { text: word })).textWidth); });
      wide = Math.ceil(wide * 1.02) + 2;
      var forced = false;
      if (wide > nameW && !center && il !== 'inline' && pw) { forced = il; il = 'inline'; nameW = tw; }
      if (wide > nameW) nspec.size = Math.max(z.n * 0.6, z.n * nameW / wide);
      var nfit = fitT(Object.assign({ w: nameW }, nspec));
      var lineH = nspec.size * 1.16, lastTop = (nfit.lineCount - 1) * lineH;
      var lastW = nfit.lineCount > 1 ? fitT(Object.assign({ w: nameW * 4 }, nspec, { text: String(nfit.lines[nfit.lineCount - 1] || '') })).textWidth : nfit.textWidth;
      var dtext = [str(it.dur), str(it.desc)].filter(Boolean).join('  ·  ');
      var dspec = dtext ? { text: dtext, font: T.df, weight: T.dw, italic: !!T.di, size: z.d, lineHeight: 1.3, color: T.mutedC, align: center ? 'center' : 'left', name: 'Description · ' + str(it.name).slice(0, 30) } : null;
      var parts = [], y = 0;
      if (center) {
        if (thumb) { thumb = Math.round(z.u * 2.6); parts.push({ k: 'photo', src: it.src, x: (w - thumb) / 2, y: 0, s: thumb }); y = thumb + z.u * 0.4; }
        /* One centred line: name, marks, price, when it fits; otherwise the price (and marks) go below. */
        var mW = marks ? marks.w + z.u * 0.45 : 0;
        var pairW = nfit.textWidth + mW + (pw ? gap * 0.8 + pw : 0);
        var inlineP = nfit.lineCount === 1 && pairW <= tw;
        var nx = inlineP ? (w - pairW) / 2 : (w - nameW) / 2;
        parts.push({ k: 'text', spec: nspec, x: nx, y: y, w: inlineP ? Math.ceil(nfit.textWidth) + 4 : nameW, fit: nfit });
        if (inlineP && marks) parts.push({ k: 'marks', m: marks, x: nx + nfit.textWidth + z.u * 0.45, y: y + (lineH - marks.h) * 0.42 });
        if (inlineP && pw) parts.push({ k: 'text', spec: pspec, x: nx + nfit.textWidth + mW + gap * 0.8, y: y + (z.n - z.p) * 0.8, w: pw + 2, fit: pf });
        y += nfit.height;
        if (marks && !inlineP) { y += z.u * 0.2; parts.push({ k: 'marks', m: marks, x: (w - marks.w) / 2, y: y }); y += marks.h; }
        if (dspec) { var dw = tw * 0.84, df = fitT(Object.assign({ w: dw }, dspec)); y += z.u * 0.22; parts.push({ k: 'text', spec: dspec, x: (w - dw) / 2, y: y, w: dw, fit: df }); y += df.height; }
        if (pw && !inlineP) { y += z.u * 0.2; parts.push({ k: 'text', spec: Object.assign({}, pspec, { align: 'center' }), x: (w - pw) / 2, y: y, w: pw + 2, fit: pf }); y += pf.height; }
        return { h: Math.ceil(y), parts: parts };
      }
      if (thumb) parts.push({ k: 'photo', src: it.src, x: 0, y: 0, s: thumb });
      parts.push({ k: 'text', spec: nspec, x: tx, y: 0, w: nameW, fit: nfit });
      var after = tx + lastW + z.u * 0.45;
      var markRow = 0;
      if (marks) {
        if (lastW + z.u * 0.45 + marks.w <= nameW - (il === 'inline' && pw ? pw + gap : 0)) { parts.push({ k: 'marks', m: marks, x: after, y: lastTop + (lineH - marks.h) * 0.42 }); after += marks.w + z.u * 0.3; }
        else { markRow = marks.h + z.u * 0.2; parts.push({ k: 'marks', m: marks, x: tx, y: nfit.height + z.u * 0.12 }); }
      }
      var nameH = nfit.height + markRow;
      if (pw) {
        if (il === 'inline') {
          var ix = markRow ? tx + lastW + z.u * 0.6 : after + z.u * 0.3;
          /* The name took the full width only because of a long word: its price still lines up on the right with
             the others (on the last line when there is room, otherwise on a line of its own). */
          if (forced) {
            var fits = ix + gap * 0.4 + pw <= w, fy = fits ? lastTop : nameH;
            parts.push({ k: 'text', spec: pspec, x: w - pw - 2, y: fy + (z.n - z.p) * 0.8, w: pw + 2, fit: pf });
            if (forced === 'leader' && fits && !markRow) { var fx1 = after + z.u * 0.25, fx2 = w - pw - z.u * 0.5; if (fx2 - fx1 > z.u * 1.2) parts.push({ k: 'leader', x: fx1, y: lastTop + lineH * 0.7, w: fx2 - fx1, s: z.u }); }
            if (!fits) nameH += pf.height;
          } else if (ix + pw <= w) parts.push({ k: 'text', spec: Object.assign({}, pspec, { align: 'left' }), x: ix, y: lastTop + (z.n - z.p) * 0.8, w: pw + 2, fit: pf });
          else { parts.push({ k: 'text', spec: Object.assign({}, pspec, { align: 'left' }), x: tx, y: nameH, w: pw + 2, fit: pf }); nameH += pf.height; }
        } else {
          var py = il === 'leader' ? lastTop : 0;
          parts.push({ k: 'text', spec: pspec, x: w - pw - 2, y: py + (z.n - z.p) * 0.8, w: pw + 2, fit: pf });
          if (il === 'leader' && !markRow) {
            var lx1 = after + z.u * 0.25, lx2 = w - pw - z.u * 0.5;
            if (lx2 - lx1 > z.u * 1.2) parts.push({ k: 'leader', x: lx1, y: lastTop + lineH * 0.7, w: lx2 - lx1, s: z.u });
          }
          nameH = Math.max(nameH, py + pf.height);
        }
      }
      y = nameH;
      if (dspec) { var dfit = fitT(Object.assign({ w: il === 'inline' ? tw : nameW }, dspec)); y += z.u * 0.14; parts.push({ k: 'text', spec: dspec, x: tx, y: y, w: il === 'inline' ? tw : nameW, fit: dfit }); y += dfit.height; }
      return { h: Math.ceil(Math.max(y, thumb)), parts: parts };
    }
    var secNo = 0;
    function secG(b, w, s) {
      var z = sz(s), sh = T.sh, parts = [], y = 0, fs = z.sec;
      var spec = { text: b.name, font: T.sf, weight: T.sw, size: fs, uppercase: !!T.sc, tracking: T.st || 0, lineHeight: 1.12, color: T.accC, align: 'center', name: 'Section · ' + b.name.slice(0, 40) };
      if (sh === 'rules') {
        spec.color = T.dark || T.ink2 ? T.accC : T.accC;
        var f = fitT(Object.assign({ w: w * 0.72 }, spec)), tw = Math.ceil(f.width);
        parts.push({ k: 'text', spec: spec, x: (w - tw) / 2, y: 0, w: tw, fit: f });
        if (f.lineCount === 1) { var cy = f.height * 0.52, g = z.u * 0.8, lw = (w - Math.ceil(f.textWidth)) / 2 - g; if (lw > z.u) { parts.push({ k: 'rule', x: 0, y: cy, w: lw }); parts.push({ k: 'rule', x: w - lw, y: cy, w: lw }); } }
        return { h: Math.ceil(f.height), parts: parts };
      }
      if (sh === 'orn' || sh === 'script') {
        spec.color = sh === 'script' ? T.accC : T.inkC;
        if (sh === 'orn' && foilText) spec.fill = foilText;
        var f2 = fitT(Object.assign({ w: w }, spec));
        parts.push({ k: 'text', spec: spec, x: 0, y: 0, w: w, fit: f2 });
        y = f2.height;
        if (sh === 'orn') { parts.push({ k: 'divider', x: (w - z.u * 7) / 2, y: y + z.u * 0.2, w: z.u * 7, h: z.u * 0.7 }); y += z.u * 1.1; }
        return { h: Math.ceil(y), parts: parts };
      }
      if (sh === 'under' || sh === 'index' || sh === 'chalk') {
        spec.align = 'left';
        spec.color = sh === 'index' ? T.inkC : T.accC;
        if (sh === 'index') {
          secNo++;
          var nspec = { text: (secNo < 10 ? '0' : '') + secNo, font: T.nf, weight: 700, size: fs * 0.62, lineHeight: 1.1, color: T.accC, name: 'Section number' };
          var nf = fitT(Object.assign({ w: fs * 3 }, nspec)), nw = Math.ceil(nf.textWidth) + z.u * 0.8;
          parts.push({ k: 'bar', x: 0, y: 0, w: w, h: Math.max(2, z.u * 0.16), c: T.inkC });
          var f3 = fitT(Object.assign({ w: w - nw }, spec));
          parts.push({ k: 'text', spec: nspec, x: 0, y: z.u * 0.55 + (fs - fs * 0.62) * 0.75, w: nw, fit: nf });
          parts.push({ k: 'text', spec: spec, x: nw, y: z.u * 0.55, w: w - nw, fit: f3 });
          return { h: Math.ceil(z.u * 0.55 + f3.height), parts: parts };
        }
        var f4 = fitT(Object.assign({ w: w }, spec));
        parts.push({ k: 'text', spec: spec, x: 0, y: 0, w: w, fit: f4 });
        y = f4.height + z.u * 0.15;
        if (sh === 'under') parts.push({ k: 'rule', x: 0, y: y, w: w, strong: true });
        else parts.push({ k: 'swash', x: 0, y: y - z.u * 0.1, w: Math.min(w, f4.textWidth * 1.08 + z.u), h: z.u * 0.6 });
        return { h: Math.ceil(y + z.u * (sh === 'chalk' ? 0.6 : 0.2)), parts: parts };
      }
      /* band, box, tab, pill: words on (or in) a shape */
      var pad = z.u * (sh === 'box' ? 0.55 : 0.45), ph = z.u * (sh === 'band' ? 1.1 : 1.0);
      var fill = sh === 'box' ? null : T.band === 'tint' ? C.mix(T.bg, T.acc, 0.16) : sh === 'tab' ? T.acc : sh === 'pill' ? (T.id === 'street' ? '#111111' : T.acc) : T.acc;
      var tc = fill ? C.readable(fill, ['#FFFFFF', T.inkC, '#111111']) : T.inkC;
      if (T.band === 'tint') tc = C.ensure(T.acc, fill, 4.6);
      spec.color = tc;
      spec.align = sh === 'band' && align !== 'center' ? 'left' : 'center';
      var f5 = fitT(Object.assign({ w: w - 2 * ph }, spec)), bh = f5.height + 2 * pad;
      var bw = sh === 'band' ? w : Math.min(w, Math.ceil(f5.textWidth) + 2 * ph + z.u * 0.3);
      var bx = sh === 'tab' ? 0 : (w - bw) / 2;
      parts.push({ k: 'shape', x: bx, y: 0, w: bw, h: bh, fill: fill, stroke: sh === 'box' ? T.inkC : null, r: sh === 'pill' ? bh / 2 : sh === 'tab' ? bh * 0.5 : sh === 'box' ? 0 : z.u * 0.15, tab: sh === 'tab' });
      if (sh === 'tab') spec.align = 'left';
      parts.push({ k: 'text', spec: spec, x: bx + ph, y: pad, w: bw - 2 * ph, fit: f5 });
      return { h: Math.ceil(bh), parts: parts };
    }
    function specG(w, s) {
      var z = sz(s * 0.96), pad = z.u * 0.9, iw = w - 2 * pad, parts = [];
      var fill = T.sp === 'fill' ? C.mix(T.bg, T.acc, T.dark ? 0.2 : 0.11) : null;
      var under = fill || T.bg;
      var tC = C.ensure(T.acc, under, 4.6), iC = C.readable(under, [T.inkC, '#111111', '#FFFFFF']), mC = C.ensure(T.muted, under, 4.6);
      var tspec = { text: str(v.specialsTitle) || (services ? 'This month' : 'Today’s specials'), font: T.sh === 'script' || T.sh === 'chalk' ? T.sf : T.hf, weight: T.sh === 'script' || T.sh === 'chalk' ? T.sw : T.hw, italic: !!T.hi, uppercase: !!T.hc, tracking: T.hc ? 0.12 : 0, size: z.sec * (T.sh === 'script' || T.sh === 'chalk' ? 0.85 : 1.05), lineHeight: 1.1, color: tC, align: 'center', name: 'Specials title' };
      var tf = fitT(Object.assign({ w: iw }, tspec)), y = pad;
      parts.push({ k: 'text', spec: tspec, x: pad, y: y, w: iw, fit: tf });
      y += tf.height + z.u * 0.5;
      specials.forEach(function (r, i) {
        var g = itemG({ name: r.name, priceF: r.priceF, desc: r.note, tags: [] }, iw, s * 0.96);
        g.parts.forEach(function (p) {
          var q = Object.assign({}, p, { x: p.x + pad, y: p.y + y });
          if (q.spec) q.spec = Object.assign({}, q.spec, { color: q.spec.color === T.mutedC ? mC : q.spec.color === T.priceC ? (T.pc === 'acc' ? tC : iC) : iC, name: 'Special ' + (i + 1) });
          parts.push(q);
        });
        y += g.h + z.u * 0.45;
      });
      var h = Math.ceil(y - z.u * 0.45 + pad);
      parts.unshift({ k: 'specbox', x: 0, y: 0, w: w, h: h, fill: fill });
      return { h: h, parts: parts };
    }
    function geom(b, w, s) {
      var k = b.id + '|' + r1(w) + '|' + s.toFixed(4);
      if (gmemo[k]) return gmemo[k];
      secNo = b.secNo || 0;
      var g = b.t === 'item' ? itemG(b.it, w, s) : b.t === 'sec' ? secG(b, w, s) : specG(w, s);
      gmemo[k] = g;
      return g;
    }
    /* Block ids do not depend on which blocks a format uses, so measurements are shared. */
    function blocks(withSpecials) {
      var out = [], n = 0, i = 0;
      if (withSpecials && specials.length) out.push({ t: 'spec', id: 'sp' });
      secs.forEach(function (sc, si) {
        if (sc.name) out.push({ t: 'sec', name: sc.name, id: 's' + si, secNo: n++ });
        sc.items.forEach(function (it) { out.push({ t: 'item', it: it, id: 'i' + (i++) }); });
      });
      return out;
    }
    /* Places blocks top to bottom through the boxes; a section head always travels with its first item.
       over: a block taller than an empty box had to be placed anyway. */
    function place(bl, boxes, s, cap) {
      var z = sz(s), bi = 0, y = 0, out = [], i = 0, over = false;
      while (i < bl.length && bi < boxes.length) {
        var bx = boxes[bi], hmax = Math.min(bx.h, cap || Infinity);
        var b = bl[i], g = geom(b, bx.w, s);
        var prev = out.length ? out[out.length - 1] : null;
        var pre = y === 0 ? 0 : b.t === 'sec' || b.t === 'spec' ? z.secGap : prev && prev.b.t === 'sec' && prev.box === bi ? z.secAfter : prev && prev.b.t === 'spec' && prev.box === bi ? z.secGap * 0.8 : z.gap;
        var need = pre + g.h;
        if (b.t === 'sec' && i + 1 < bl.length) need += z.secAfter + geom(bl[i + 1], bx.w, s).h;
        if (y + need > hmax + 0.5 && y > 0) { bi++; y = 0; continue; }
        if (y === 0 && pre + g.h > hmax + 0.5) over = true;
        out.push({ b: b, box: bi, y: y + pre, g: g });
        y += pre + g.h;
        i++;
      }
      return { pos: out, next: i, over: over };
    }
    function fits(bl, boxes, s) { var r = place(bl, boxes, s); return r.next >= bl.length && !r.over; }
    var sMax = 1.3, sFloor = ptp(F.floor) / (base * T.dk), sWarn = ptp(F.warn) / (base * T.dk);
    sFloor = Math.min(sFloor, 0.95); sWarn = Math.min(Math.max(sWarn, sFloor), 1);
    /* Largest scale at which every block fits (null if not even at the floor). */
    function bestScale(bl, boxes) {
      if (fits(bl, boxes, sMax)) return sMax;
      if (!fits(bl, boxes, sFloor)) return null;
      var lo = sFloor, hi = sMax;
      for (var k = 0; k < 7; k++) { var mid = (lo + hi) / 2; if (fits(bl, boxes, mid)) lo = mid; else hi = mid; }
      return Math.floor(lo * 1000) / 1000;
    }
    /* Even columns: the smallest common height that still holds everything. */
    function balance(bl, boxes, s) {
      var hi = Math.max.apply(null, boxes.map(function (b) { return b.h; })), lo = hi * 0.2;
      for (var k = 0; k < 8; k++) { var mid = (lo + hi) / 2, r = place(bl, boxes, s, mid); if (r.next >= bl.length && !r.over) hi = mid; else lo = mid; }
      return hi;
    }

    /* ---------- Drawing parts ---------- */
    var L = [];
    function drawParts(g, x, y) {
      g.parts.forEach(function (p) {
        var X0 = x + p.x, Y0 = y + p.y;
        if (p.k === 'text') L.push(txt(Object.assign({}, p.spec, { w: p.w, size: p.fit.size }), X0, Y0));
        else if (p.k === 'photo') L.push(env.photo({ id: 'dish-photo', name: 'Dish photo', src: p.src || undefined, x: X0, y: Y0, w: p.s, h: p.s, mask: T.ph === 'round' ? 'ellipse' : 'none', radius: T.ph === 'rounded' ? p.s * 0.16 : 0, maskPath: T.ph === 'arch' ? 'M0 ' + p.s + 'V' + r1(p.s / 2) + 'A' + r1(p.s / 2) + ' ' + r1(p.s / 2) + ' 0 0 1 ' + p.s + ' ' + r1(p.s / 2) + 'V' + p.s + 'Z' : undefined, label: 'Dish photo' }));
        else if (p.k === 'marks') L.push(env.svg({ id: 'marks', name: 'Dietary marks', markup: p.m.markup, x: X0, y: Y0, w: p.m.w, h: p.m.h }));
        else if (p.k === 'leader') L.push(env.svg({ id: 'leader', name: 'Leader', x: X0, y: Y0 - p.s * 0.2, w: p.w, h: p.s * 0.4, markup: leader(p.w, p.s * 0.4, p.s) }));
        else if (p.k === 'rule') L.push(env.line({ id: 'rule', name: 'Rule', x: X0, y: Y0, w: p.w, width: Math.max(1.5, base * (p.strong ? 0.06 : 0.04)), color: p.strong ? T.accC : T.ruleC }));
        else if (p.k === 'bar') L.push(env.rect({ id: 'bar', name: 'Rule', x: X0, y: Y0, w: p.w, h: p.h, fill: p.c }));
        else if (p.k === 'divider') L.push(env.svg({ id: 'divider', name: 'Divider', x: X0, y: Y0, w: p.w, h: p.h, markup: divider(p.w, p.h) }));
        else if (p.k === 'swash') L.push(env.svg({ id: 'swash', name: 'Chalk line', x: X0, y: Y0, w: p.w, h: p.h, markup: swash(p.w, p.h) }));
        else if (p.k === 'shape') {
          if (p.tab) L.push(env.svg({ id: 'section-tab', name: 'Section tab', x: X0, y: Y0, w: p.w, h: p.h, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(p.w) + ' ' + f1(p.h) + '"><path d="M0 ' + f1(p.h) + 'V' + f1(p.h * 0.3) + 'Q0 0 ' + f1(p.h * 0.3) + ' 0H' + f1(p.w) + 'V' + f1(p.h * 0.7) + 'Q' + f1(p.w) + ' ' + f1(p.h) + ' ' + f1(p.w - p.h * 0.3) + ' ' + f1(p.h) + 'Z" fill="' + p.fill + '"/></svg>', color: p.fill }));
          else L.push(env.rect({ id: 'section-band', name: 'Section band', x: X0, y: Y0, w: p.w, h: p.h, radius: p.r, fill: p.fill || { type: 'none' }, stroke: p.stroke ? { width: Math.max(2, base * 0.09), color: p.stroke } : null }));
        } else if (p.k === 'specbox') {
          var st = T.sp, sw = Math.max(2, base * 0.06);
          if (st === 'fill') L.push(env.rect({ id: 'specials-box', name: 'Specials box', x: X0, y: Y0, w: p.w, h: p.h, radius: base * 0.35, fill: p.fill }));
          else if (st === 'chalk' || st === 'stamp') L.push(env.rect({ id: 'specials-box', name: 'Specials box', x: X0, y: Y0, w: p.w, h: p.h, radius: st === 'chalk' ? base * 0.5 : 0, fill: { type: 'none' }, stroke: { width: sw * 1.4, color: st === 'chalk' ? T.accC : T.inkC, dash: [base * 0.5, base * 0.32] } }));
          else {
            L.push(env.rect({ id: 'specials-box', name: 'Specials box', x: X0, y: Y0, w: p.w, h: p.h, fill: { type: 'none' }, stroke: { width: sw, color: T.accC } }));
            L.push(env.rect({ id: 'specials-box', name: 'Specials box inner', x: X0 + base * 0.28, y: Y0 + base * 0.28, w: p.w - base * 0.56, h: p.h - base * 0.56, fill: { type: 'none' }, stroke: { width: Math.max(1.2, sw * 0.5), color: T.accC } }));
          }
        }
      });
    }
    function leader(w, h, s) {
      var col = T.dark ? C.mix(T.inkC, T.bg, 0.45) : C.mix(T.inkC, T.bg, 0.5);
      if (T.lead === 'line') return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '" preserveAspectRatio="none"><path d="M0 ' + f1(h / 2) + 'H' + f1(w) + '" stroke="' + col + '" stroke-width="' + f1(Math.max(1, s * 0.035)) + '"/></svg>';
      if (T.lead === 'dash') return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '"><path d="M0 ' + f1(h / 2) + 'H' + f1(w) + '" stroke="' + col + '" stroke-width="' + f1(Math.max(1, s * 0.06)) + '" stroke-dasharray="' + f1(s * 0.3) + ' ' + f1(s * 0.22) + '"/></svg>';
      var d = '', r = Math.max(0.8, s * 0.055), step = s * 0.36;
      for (var x = r + (w % step) / 2; x < w - r; x += step) d += '<circle cx="' + f1(x) + '" cy="' + f1(h / 2) + '" r="' + f1(r) + '"/>';
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '"><g fill="' + col + '">' + d + '</g></svg>';
    }
    function divider(w, h) {
      var c = T.ink2 ? '#000000' : T.foil && X ? X.foilTone(T.foil) || T.acc : T.acc, m = h / 2, d = h * 0.45;
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '"><path d="M0 ' + f1(m) + 'H' + f1(w / 2 - d * 2.4) + 'M' + f1(w / 2 + d * 2.4) + ' ' + f1(m) + 'H' + f1(w) + '" stroke="' + c + '" stroke-width="' + f1(Math.max(1, h * 0.08)) + '"/><path d="M' + f1(w / 2) + ' ' + f1(m - d) + 'L' + f1(w / 2 + d * 0.7) + ' ' + f1(m) + 'L' + f1(w / 2) + ' ' + f1(m + d) + 'L' + f1(w / 2 - d * 0.7) + ' ' + f1(m) + 'Z" fill="' + c + '"/><circle cx="' + f1(w / 2 - d * 1.6) + '" cy="' + f1(m) + '" r="' + f1(d * 0.22) + '" fill="' + c + '"/><circle cx="' + f1(w / 2 + d * 1.6) + '" cy="' + f1(m) + '" r="' + f1(d * 0.22) + '" fill="' + c + '"/></svg>';
    }
    function swash(w, h) {
      var c = T.accC;
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '" preserveAspectRatio="none"><path d="M' + f1(h * 0.3) + ' ' + f1(h * 0.62) + 'C' + f1(w * 0.3) + ' ' + f1(h * 0.2) + ' ' + f1(w * 0.6) + ' ' + f1(h * 0.85) + ' ' + f1(w - h * 0.3) + ' ' + f1(h * 0.35) + '" stroke="' + c + '" stroke-width="' + f1(h * 0.28) + '" fill="none" stroke-linecap="round" opacity=".9"/></svg>';
    }

    /* ---------- Panel furniture: background, border, header, footer ---------- */
    function inner(P) {
      var u = Math.min(P.w, P.h) / 100, o = T.orn;
      var m = px(F.m), ins = OWN_INNER[o] || (X && X.INNER[o] ? [X.INNER[o], X.INNER[o], X.INNER[o], X.INNER[o]] : [0, 0, 0, 0]);
      var t = Math.max(m, ins[0] * u + base * 0.4), r = Math.max(m, ins[1] * u + base * 0.4), b = Math.max(m, ins[2] * u + base * 0.4), l = Math.max(m, ins[3] * u + base * 0.4);
      if (o === 'swiss' || o === 'dot' || o === 'enso') t = Math.max(t, m);
      return { x: P.x + l, y: P.y + t + (P.top || 0), w: P.w - l - r, h: P.h - t - b - (P.top || 0) - (P.bottom || 0) };
    }
    function furniture(P, pageW, pageH) {
      var u = Math.min(P.w, P.h) / 100, out = [];
      if (T.tex && X) { var A0 = X.art(env, pageW, pageH); texture(A0, T.tex, P, u, T, rnd); var tl = X.layer(env, A0, 'texture', T.tex === 'chalk' ? 'Chalk texture' : 'Paper texture'); if (tl) out.push(tl); }
      if (!T.orn || !X) return out;
      if (OWN_INNER[T.orn]) {
        var A = X.art(env, pageW, pageH); ownOrnament(A, T.orn, P, u, Object.assign({}, T, { bg: T.bg }), rnd);
        var ol = X.layer(env, A, 'frame', 'Border'); if (ol) out.push(ol);
      } else {
        var lk = { orn: T.orn, grain: 0, accent: T.acc, accent2: T.acc2 || T.acc, accent3: T.acc3 || T.acc };
        var ly = X.ornament(env, lk, { x: P.x, y: P.y, w: P.w, h: P.h }, 0, u, { P: T.ink2 ? '#000000' : T.foil || T.acc, acc: T.ink2 ? '#000000' : T.acc, ink: T.inkC, bg: T.bg, pw: pageW, ph: pageH, sparse: true, compact: P.w < W * 0.6 && P.h < H * 0.6 });
        if (ly) out.push(ly);
      }
      return out;
    }
    /* A stack of text specs and blocks, measured at scale k. */
    function stackH(items, w, k) {
      var y = 0;
      items.forEach(function (it, i) {
        if (it.h) y += it.h * k; else y += fitT(Object.assign({ w: w }, it, { size: it.size * k })).height;
        if (i < items.length - 1) y += (it.g || 0) * k;
      });
      return y;
    }
    function stackDraw(items, x, y, w, k, al) {
      items.forEach(function (it, i) {
        if (it.h) { (it.make(x, y, w, it.h * k) || []).forEach(function (l) { if (l) L.push(l); }); y += it.h * k; }
        else {
          var sp = Object.assign({}, it, { size: it.size * k, align: it.align || al });
          delete sp.g; delete sp.field; delete sp.val;
          var l = txt(Object.assign({ w: w }, sp), x, y);
          if (it.field) fieldIn(l, it.field, it.val);
          L.push(l); y += l.h;
        }
        if (i < items.length - 1) y += (it.g || 0) * k;
      });
      return y;
    }
    function logoBlock(hh, al) {
      if (!v.logo) return null;
      return { h: hh, g: base * 0.6, make: function (x, y, w, h) {
        var s = env.imageSize(v.logo), lw = h * 2.4, lh = h;
        if (s) { var k = Math.min(lw / s.w, lh / s.h); lw = s.w * k; lh = s.h * k; } else lw = h;
        return [env.photo({ id: 'logo', name: 'Logo', src: v.logo, x: al === 'left' ? x : x + (w - lw) / 2, y: y + (h - lh) / 2, w: lw, h: lh, label: 'Logo' })];
      } };
    }
    /* The name never breaks inside a word: it shrinks until its longest word fits the width (w). */
    function nameSpec(size, al, w) {
      var sp = { text: str(v.business) || 'Your café', font: T.hf, weight: T.hw, italic: !!T.hi, uppercase: !!T.hc, tracking: T.ht || 0, size: size, lineHeight: 1.05, color: T.inkC, name: 'Business name', align: al };
      if (foilText && T.hc) sp.fill = foilText;
      if (w) {
        var word = sp.text.split(/\s+/).sort(function (a, b) { return b.length - a.length; })[0] || sp.text;
        for (var i = 0; i < 14; i++) {
          var f = fitT(Object.assign({}, sp, { text: word, w: w * 20 }));
          if (f.textWidth <= w * 0.96) break;
          sp.size *= Math.max(0.6, w * 0.95 / f.textWidth);
        }
      }
      return sp;
    }
    function titleText() { return str(v.title) || (services ? 'Price list' : 'Menu'); }
    /* The full header: logo, the title as a kicker, the name, the tagline, the branch line and a divider. */
    function header(box, maxH, mode) {
      var al = align, items = [], bandMode = T.hd === 'band' && mode !== 'cover';
      var lg = logoBlock(base * 3.4, al); if (lg) items.push(lg);
      items.push({ text: titleText(), font: T.kf, weight: T.kw, uppercase: true, tracking: 0.26, size: base * 0.92, lineHeight: 1.2, color: bandMode ? null : T.accC, name: 'Title', g: base * 0.5 });
      items.push(Object.assign(nameSpec(base * T.hk, al, box.w), { g: base * 0.45 }));
      if (str(v.tagline)) items.push({ text: str(v.tagline), font: T.df, weight: T.dw, italic: !!T.di || /Cormorant|Playfair|Lora|Garamond/.test(T.df), size: base * 1.05, lineHeight: 1.25, color: T.mutedC, name: 'Tagline', g: base * 0.35 });
      if (str(v.branch)) items.push({ text: str(v.branch), font: T.nf, weight: Math.min(700, T.nw || 600), uppercase: true, tracking: 0.16, size: base * 0.78, lineHeight: 1.2, color: T.mutedC, name: 'Branch', field: 'branch', val: v.branch, g: base * 0.35 });
      if (!bandMode && T.sh !== 'index' && al === 'center') items.push({ h: base * 0.8, make: function (x, y, w, h) { return [env.svg({ id: 'divider', name: 'Divider', x: x + (w - base * 9) / 2, y: y, w: base * 9, h: h, markup: divider(base * 9, h) })]; } });
      if (items[items.length - 1].g) items[items.length - 1] = Object.assign({}, items[items.length - 1], { g: 0 });
      var k = 1;
      for (var i = 0; i < 12 && stackH(items, box.w, k) > maxH; i++) k *= 0.92;
      var hh = stackH(items, box.w, k);
      if (bandMode) {
        var bandC = T.acc, tc = C.readable(bandC, ['#FFFFFF', '#111111']), pad = base * 1.1;
        items.forEach(function (it) { if (!it.h) { it.color = tc; delete it.fill; } });
        L.push(env.rect({ id: 'header-band', name: 'Header band', x: box.bandX, y: box.bandY, w: box.bandW, h: box.y - box.bandY + hh + pad, fill: bandC }));
        stackDraw(items, box.x, box.y, box.w, k, al);
        return hh + pad + base * 0.6;
      }
      stackDraw(items, box.x, box.y, box.w, k, al);
      if (T.hd === 'left') { L.push(env.rect({ id: 'header-rule', name: 'Rule', x: box.x, y: box.y + hh + base * 0.6, w: box.ruleW && box.y + hh + base * 0.6 > box.clear ? box.ruleW : box.w, h: Math.max(2, base * 0.16), fill: T.inkC })); return hh + base * 1.4; }
      return hh;
    }
    /* One line: the name (and logo) on the left, the title on the right, a rule. */
    function compactHeader(box, cont, withQr) {
      var lh = 0, x = box.x;
      if (v.logo) { var lb = logoBlock(base * 2.2, 'left'); lb.make(x, box.y, base * 4, base * 2.2).forEach(function (l) { L.push(l); x = l.x + l.w + base * 0.7; }); lh = base * 2.2; }
      if (withQr && code) {
        /* Table tents: the code sits at the top right with its words beside it, so the menu keeps the height. */
        var q = px(F.qr), lsp = { text: qrLabel(), font: T.kf, weight: T.kw, uppercase: true, tracking: 0.14, size: base * 0.85, lineHeight: 1.15, color: T.accC, name: 'Code label', align: 'right' };
        var lw = base * 6, lf = fitT(Object.assign({ w: lw }, lsp));
        qrDraw(box.x + box.w - q, box.y, q, '');
        L.push(txt(Object.assign({ w: lw }, lsp, { size: lf.size }), box.x + box.w - q - base * 0.8 - lw, box.y + (q - lf.height) / 2));
        var inner2 = { x: box.x, y: box.y, w: box.w - q - lw - base * 1.6 };
        var nl = lines(Object.assign({ w: inner2.x + inner2.w - x }, nameSpec(base * Math.min(2.3, T.hk * 0.62), 'left', inner2.x + inner2.w - x)), 2, base * 0.95), nsp = nl.spec, nfit = nl.fit;
        var tl = lines({ w: inner2.x + inner2.w - x, text: [cont ? titleText() + ' · continued' : titleText()].concat(cont ? [] : [str(v.tagline), str(v.branch)]).filter(Boolean).join('  ·  '), font: T.df, weight: T.dw, italic: !!T.di, size: base * 0.85, lineHeight: 1.2, color: T.mutedC, name: 'Tagline' }, 2, Math.max(ptp(F.floor), base * 0.6)), tsp = tl.spec, tfit = tl.fit;
        var blockH = nfit.height + base * 0.25 + tfit.height, hh2 = Math.max(q, blockH, lh), y0 = box.y + (hh2 - blockH) / 2;
        L.push(txt(Object.assign({ w: inner2.x + inner2.w - x }, nsp, { size: nfit.size }), x, y0));
        var tl2 = txt(Object.assign({ w: inner2.x + inner2.w - x }, tsp, { size: tfit.size }), x, y0 + nfit.height + base * 0.25);
        if (!cont && str(v.branch)) fieldIn(tl2, 'branch', v.branch);
        L.push(tl2);
        L.push(env.line({ id: 'header-rule', name: 'Rule', x: box.x, y: box.y + hh2 + base * 0.5, w: box.w, width: Math.max(1.5, base * 0.05), color: T.ruleC }));
        return hh2 + base * 0.5;
      }
      var right = cont ? titleText() + ' · continued' : titleText();
      var rs = { text: right, font: T.kf, weight: T.kw, uppercase: true, tracking: 0.2, size: base * 0.78, lineHeight: 1.2, color: T.accC, name: 'Title', align: 'right' };
      var rf = fitT(Object.assign({ w: box.w * 0.34 }, rs));
      var ns = nameSpec(base * Math.min(2.3, T.hk * 0.62), 'left', box.x + box.w - x - rf.textWidth - base);
      var nf = fitT(Object.assign({ w: box.x + box.w - x - rf.textWidth - base }, ns));
      var hh = Math.max(lh, nf.height);
      L.push(txt(Object.assign({ w: box.x + box.w - x - rf.textWidth - base }, ns, { size: nf.size }), x, box.y + (hh - nf.height) / 2));
      L.push(txt(Object.assign({ w: Math.ceil(rf.textWidth) + 4 }, rs, { size: rf.size }), box.x + box.w - Math.ceil(rf.textWidth) - 4, box.y + (hh - rf.height) / 2));
      var tl = [];
      if (str(v.tagline) && !cont) tl.push(str(v.tagline));
      if (str(v.branch) && !cont) tl.push(str(v.branch));
      if (tl.length) {
        var ts = { text: tl.join('  ·  '), font: T.df, weight: T.dw, italic: !!T.di, size: base * 0.82, lineHeight: 1.2, color: T.mutedC, name: 'Tagline' };
        var tf = fitT(Object.assign({ w: box.w }, ts));
        L.push(txt(Object.assign({ w: box.w }, ts, { size: tf.size }), box.x, box.y + hh + base * 0.25));
        hh += base * 0.25 + tf.height;
      }
      L.push(env.line({ id: 'header-rule', name: 'Rule', x: box.x, y: box.y + hh + base * 0.5, w: box.w, width: Math.max(1.5, base * 0.05), color: T.ruleC }));
      return hh + base * 0.5;
    }
    /* The legend of the marks used on the menu, as pairs of a mark and its words. */
    function legendG(w, fs) {
      if (v.legend === false || !legendTags.length) return null;
      var parts = [], x = 0, y = 0, rowH = fs * 1.3, gap = fs * 1.1;
      legendTags.forEach(function (t) {
        var m = markSvg([t], fs * 0.95, C, T);
        var sp = { text: TAG_NAME[t], font: T.df, weight: T.dw, size: fs, lineHeight: 1.2, color: T.mutedC, name: 'Legend · ' + TAG_NAME[t] };
        var f = fitT(Object.assign({ w: w }, sp)), ww = m.w + fs * 0.35 + f.textWidth;
        if (x > 0 && x + ww > w) { x = 0; y += rowH; }
        parts.push({ k: 'marks', m: m, x: x, y: y + (rowH - m.h) / 2 - fs * 0.05 });
        parts.push({ k: 'text', spec: sp, x: x + m.w + fs * 0.35, y: y + (rowH - f.height) / 2, w: Math.ceil(f.textWidth) + 4, fit: f });
        x += ww + gap;
      });
      var lw = 0;
      parts.forEach(function (p) { lw = Math.max(lw, p.x + (p.w || p.m.w)); });
      return { h: y + rowH, w: lw, parts: parts };
    }
    /* keep: the kinds of line a small format shows (F.lean); all of them otherwise. */
    function infoLines(full, keep) {
      var out = [];
      if (hours.length) out.push({ k: 'hours', text: hours.join(full ? '\n' : '  ·  '), name: 'Opening hours' });
      if (str(v.address)) out.push({ k: 'address', text: str(v.address), name: 'Address', field: 'address', val: v.address });
      if (str(v.phone)) out.push({ k: 'phone', text: str(v.phone), name: 'Phone', field: 'phone', val: v.phone });
      if (str(v.wifi)) out.push({ k: 'wifi', text: 'Wi-Fi  ' + str(v.wifi) + (str(v.wifiPass) ? '  ·  Password  ' + str(v.wifiPass) : ''), name: 'Wi-Fi', field: 'wifi', val: v.wifi });
      if (str(v.social)) out.push({ k: 'social', text: str(v.social), name: 'Social links' });
      if (str(v.note)) out.push({ k: 'note', text: str(v.note), name: 'Note', italic: true });
      return keep ? out.filter(function (ln) { return keep.indexOf(ln.k) >= 0; }) : out;
    }
    function qrDraw(x, y, q, label, al) {
      var tile = !(T.bg === '#FFFFFF' && !T.dark), pad = tile ? q * 0.07 : 0;
      if (tile) L.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: x, y: y, w: q, h: q, radius: q * 0.06, fill: '#FFFFFF' }));
      var c = env.qr(code, { id: 'qr', name: 'Order QR code', x: x + pad, y: y + pad, w: q - 2 * pad, h: q - 2 * pad, color: '#111111', background: '#FFFFFF', quiet: tile ? 2 : 4, level: 'M' });
      if (K && K.bind) K.bind(c, 'order');
      L.push(c);
      var yy = y + q + base * 0.35;
      if (label) {
        var ls = { text: label, font: T.kf, weight: T.kw, uppercase: true, tracking: 0.14, size: base * 0.8, lineHeight: 1.15, color: T.accC, name: 'Code label', align: al || 'center' };
        var lw = Math.max(q, base * 7), lf = fitT(Object.assign({ w: lw }, ls));
        L.push(txt(Object.assign({ w: lw }, ls, { size: lf.size }), x + (q - lw) / 2, yy)); yy += lf.height;
      }
      return yy - y;
    }
    function qrLabel() { return str(v.qrLabel) || (services ? 'Book here' : 'Order here'); }
    /* The footer: the legend, then the info lines on the left and the code on the right. Returns its height. */
    /* maxH: the most the footer may take; it shrinks its words to the floor, then keeps only the essentials. */
    function footerH(box, withQr, maxH) {
      var fs0 = Math.max(base * 0.76, ptp(F.floor) * 1.05), lines0 = infoLines(false, F.lean), out = null;
      for (var pass = 0; pass < 3; pass++) {
        var k = 1, lines = pass < 2 ? lines0 : lines0.filter(function (ln) { return ln.field || /Opening/.test(ln.name); });
        for (var i = 0; i < 8; i++) {
          var fs = Math.max(ptp(F.floor), fs0 * k), lg = pass === 0 ? legendG(box.w, fs * 0.95) : null;
          var q = withQr && code ? px(F.qr) : 0, tw = q ? box.w - q - base * 1.6 : box.w, th = 0;
          lines.forEach(function (ln) { th += fitT({ text: ln.text, font: T.df, weight: T.dw, italic: !!ln.italic, size: fs, lineHeight: 1.3, w: tw }).height + fs * 0.25; });
          var qh = q ? q + base * 0.35 + fitT({ text: qrLabel(), font: T.kf, weight: T.kw, uppercase: true, tracking: 0.14, size: base * 0.8, lineHeight: 1.15, w: Math.max(q, base * 7) }).height : 0;
          var h = Math.max(th, qh);
          if (lg) h += lg.h + base * 0.6;
          out = { h: h ? h + base * 0.9 : 0, fs: fs, lg: lg, lines: lines, q: q, tw: tw, th: th, qh: qh };
          if (!maxH || out.h <= maxH) return out;
          if (fs <= ptp(F.floor)) break;
          k *= 0.9;
        }
      }
      return out;
    }
    function footerDraw(box, ft) {
      if (!ft.h) return;
      var y = box.y + box.h - ft.h;
      L.push(env.line({ id: 'footer-rule', name: 'Rule', x: box.x, y: y, w: box.w, width: Math.max(1.5, base * 0.04), color: T.ruleC }));
      y += base * 0.9;
      var centered = !ft.q && align === 'center';
      if (ft.lg) { var lx = centered ? box.x + (box.w - ft.lg.w) / 2 : box.x; drawParts(ft.lg, lx, y); y += ft.lg.h + base * 0.6; }
      var rowH = Math.max(ft.th, ft.qh), ty = y + (rowH - ft.th) / 2;
      ft.lines.forEach(function (ln) {
        var sp = { text: ln.text, font: T.df, weight: T.dw, italic: !!ln.italic, size: ft.fs, lineHeight: 1.3, color: T.mutedC, name: ln.name, align: centered ? 'center' : 'left' };
        var l = txt(Object.assign({ w: ft.tw }, sp), box.x, ty);
        if (ln.field) fieldIn(l, ln.field, ln.val);
        L.push(l); ty += l.h + ft.fs * 0.25;
      });
      if (ft.q) qrDraw(box.x + box.w - ft.q, y + (rowH - ft.qh) / 2, ft.q, qrLabel());
    }
    /* A header photo inside the border, as wide as the words. Returns the height it takes. */
    function heroBand(I, hh) {
      if (!v.hero) return 0;
      L.push(env.photo({ id: 'hero', name: 'Header photo', src: v.hero, x: I.x, y: I.y, w: I.w, h: hh, label: 'Header photo', radius: T.ph === 'rounded' || T.ph === 'round' ? base * 0.3 : 0 }));
      return hh + base * 1.4;
    }

    /* ---------- Flow into boxes ---------- */
    var report = { small: 0, dropped: 0, extra: 0 };
    /* Draws a placed block into its box's page (boxes may carry their own layer list, L). */
    /* A block that cannot fit even an empty box (a huge specials box on a small face) is left out, and counted. */
    function tooBig(p, bx) {
      if (p.y + p.g.h <= bx.h + 1) return false;
      if (p.b.t === 'item') report.dropped++; else if (p.b.t === 'spec') report.noSpecials = true;
      return true;
    }
    function drawAt(bx, g, x, y) {
      if (!bx.L) { drawParts(g, x, y); return; }
      var keep = L; L = bx.L; drawParts(g, x, y); L = keep;
    }
    function flow(bl, boxes, opts) {
      opts = opts || {};
      if (opts.fixed) {
        /* A continuation page keeps the run's size; the last one is balanced when it holds the rest. */
        var rf = place(bl, boxes, opts.fixed), capf = rf.next >= bl.length && !rf.over ? balance(bl, boxes, opts.fixed) : null;
        if (capf) rf = place(bl, boxes, opts.fixed, capf);
        rf.pos.forEach(function (p) { var bx = boxes[p.box]; if (tooBig(p, bx)) return; drawAt(bx, p.g, bx.x, bx.y + p.y + (capf ? Math.max(0, (bx.h - capf) / 2) : 0)); });
        return { s: opts.fixed, rest: bl.slice(rf.next) };
      }
      var s = bestScale(bl, boxes);
      if (s != null) {
        if (s < sWarn - 0.001) report.small = report.small ? Math.min(report.small, s) : s;
        var cap = opts.balance === false ? null : balance(bl, boxes, s);
        var res = place(bl, boxes, s, cap);
        var used = {};
        res.pos.forEach(function (p) { used[p.box] = Math.max(used[p.box] || 0, p.y + p.g.h); });
        res.pos.forEach(function (p) {
          var bx = boxes[p.box], off = opts.valign === 'top' ? 0 : (bx.h - (cap ? Math.min(cap, bx.h) : used[p.box])) / 2;
          drawAt(bx, p.g, bx.x, bx.y + p.y + Math.max(0, off));
        });
        return { s: s, rest: [] };
      }
      /* Not even at the floor: lay out at a comfortable size, the rest continues (or is left out). */
      var s2 = opts.more ? Math.max(sWarn, Math.min(1, sFloor * 1.25)) : sFloor;
      if (!opts.more) report.small = report.small ? Math.min(report.small, s2) : s2;
      var r2_ = place(bl, boxes, s2);
      r2_.pos.forEach(function (p) { if (tooBig(p, boxes[p.box])) return; drawAt(boxes[p.box], p.g, boxes[p.box].x, boxes[p.box].y + p.y); });
      return { s: s2, rest: bl.slice(r2_.next) };
    }
    function colBoxes(B, n, gap) {
      var cw = (B.w - gap * (n - 1)) / n, out = [];
      for (var i = 0; i < n; i++) out.push({ x: B.x + i * (cw + gap), y: B.y, w: cw, h: B.h });
      return out;
    }

    var pages = [], pageBg = T.bg, sheetName = { a4: 1 };
    function newPage() { var p = env.page(pageBg); pages.push(p); L = []; return p; }
    function finish(p) { p.layers = L; if (Object.keys(fieldVals).length) p.values = Object.assign({}, fieldVals); }

    /* ---------- Page formats: A4, Letter, A3, DL, boards, post, story ---------- */
    function pageFormat() {
      var p = newPage(), P = { x: 0, y: 0, w: W, h: H, top: F.top || 0, bottom: F.bottom || 0 };
      furniture(P, W, H).forEach(function (l) { L.push(l); });
      var I = inner(P);
      var heroH = v.hero && !F.side ? heroBand(I, Math.round(I.h * (F.screen ? 0.22 : 0.19))) : 0;
      if (heroH) { I.y += heroH; I.h -= heroH; }
      /* A band header runs edge to edge (below an ornament at the top edge, or a header photo). */
      var hdBox = { x: I.x, y: I.y, w: I.w, bandX: 0, bandW: W, bandY: heroH ? I.y - base * 0.7 : OWN_INNER[T.orn] ? I.y - base * 1.4 : 0 };
      if (T.hd === 'band' && !heroH && !OWN_INNER[T.orn]) hdBox.y = Math.max(I.y, base * 1.6);
      /* Swiss: the red square sits in the top right corner (luxe.js ornament: 16 units wide, 6 from the edge). The
         name and title stop short of it, so a long café name wraps instead of running under the square. */
      if (T.orn === 'swiss' && !heroH && !F.side) {
        var su = Math.min(W, H) / 100, sqLeft = W - 22 * su, sqBottom = 16 * su;
        if (hdBox.y < sqBottom && hdBox.x + hdBox.w > sqLeft - base * 0.9) { hdBox.ruleW = hdBox.w; hdBox.clear = sqBottom; hdBox.w = Math.max(I.w * 0.5, sqLeft - base * 0.9 - hdBox.x); }
      }
      var bodyX = I.x, bodyW = I.w, side = null;
      if (F.side) { side = { x: I.x, y: I.y, w: I.w * 0.27, h: I.h }; bodyX = I.x + side.w + base * 2; bodyW = I.w - side.w - base * 2; }
      var hh = side ? 0 : header(hdBox, I.h * F.head - (heroH ? I.h * 0.05 : 0));
      /* Art Deco: the stepped corners of the border reach 21 units in from each edge, further than the words' own
         margin, so the footer (opening hours on the left, the code and "ORDER HERE" on the right) stays between them. */
      var FI = I;
      if (T.orn === 'deco' && !F.side) { var du = Math.min(W, H) / 100, dIn = Math.max(0, 22.4 * du - I.x); FI = { x: I.x + dIn, y: I.y, w: I.w - 2 * dIn, h: I.h }; }
      var ft = side ? { h: 0 } : footerH(FI, true, I.h * (F.foot || 0.2) * 1.6);
      var B = { x: bodyX, y: I.y + (hh ? hh + base * 1.6 : 0), w: bodyW, h: I.h - (hh ? hh + base * 1.6 : 0) - (ft.h ? ft.h + base * 1.2 : 0) };
      if (side) {
        /* A wide board: the name, the code and the details down the left, the menu in columns on the right. */
        var sh = header({ x: side.x, y: side.y, w: side.w, bandX: 0, bandY: 0, bandW: side.x + side.w + base }, side.h * 0.45);
        var sy = side.y + sh + base * 1.4, lines = infoLines(true), fs = base * 0.78;
        var lg = legendG(side.w, fs * 0.95);
        var q = code ? Math.min(px(F.qr), side.w * 0.62) : 0;
        var rest = side.y + side.h - sy - (q ? q + base * 2.4 : 0) - (lg ? lg.h + base : 0);
        var k = 1, th = function () { return lines.reduce(function (a, ln) { return a + fitT({ text: ln.text, font: T.df, weight: T.dw, italic: !!ln.italic, size: fs * k, lineHeight: 1.3, w: side.w }).height + fs * k * 0.35; }, 0); };
        for (var i = 0; i < 10 && th() > rest; i++) k *= 0.9;
        lines.forEach(function (ln) {
          var l = txt({ text: ln.text, font: T.df, weight: T.dw, italic: !!ln.italic, size: fs * k, lineHeight: 1.3, color: T.mutedC, name: ln.name, w: side.w, align: align }, side.x, sy);
          if (ln.field) fieldIn(l, ln.field, ln.val);
          L.push(l); sy += l.h + fs * k * 0.35;
        });
        if (lg) { drawParts(lg, side.x + (align === 'center' ? (side.w - lg.w) / 2 : 0), side.y + side.h - (q ? q + base * 2.4 : 0) - lg.h - base * 0.4); }
        if (q) qrDraw(side.x + (align === 'center' ? (side.w - q) / 2 : 0), side.y + side.h - q - base * 1.9, q, qrLabel());
        L.push(env.rect({ id: 'side-rule', name: 'Rule', x: bodyX - base, y: I.y, w: Math.max(1.5, base * 0.05), h: I.h, fill: T.ruleC }));
      }
      var bl = blocks(true);
      /* Columns: the first choice unless another fits clearly larger (centred menus try one column first). */
      var cands = (F.cols || [1]).slice();
      if (T.il === 'center' && cands.indexOf(1) > 0 && !F.side) { cands.splice(cands.indexOf(1), 1); cands.unshift(1); }
      var best = null;
      cands.forEach(function (n) {
        if (n * base * 9 > B.w) return;
        var bx = colBoxes(B, n, base * (n > 2 ? 2 : 2.6)), s = bestScale(bl, bx);
        if (s != null && (!best || s > best.s * 1.12)) best = { n: n, s: s, boxes: bx };
      });
      var denseN = Math.max.apply(null, cands.filter(function (n) { return n * base * 9 <= B.w; }).concat([1]));
      var boxes = best ? best.boxes : colBoxes(B, denseN, base * 2.6);
      if (best && best.n > 1) for (var c = 1; c < best.n; c++) {
        var gx = boxes[c].x - base * 1.3;
        if (T.il !== 'center' && T.sh !== 'index') L.push(env.svg({ id: 'column-rule', name: 'Column rule', x: gx - 1, y: B.y + base * 0.6, w: 2, h: B.h - base * 1.2, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 100" preserveAspectRatio="none"><path d="M1 0V100" stroke="' + T.ruleC + '" stroke-width="1" opacity=".7"/></svg>' }));
      }
      var res = flow(bl, boxes, { more: true });
      footerDraw(FI, ft);
      finish(p);
      /* Continuation pages */
      var guard = 0;
      while (res.rest.length && guard++ < 11) {
        var q2 = newPage(), P2 = { x: 0, y: 0, w: W, h: H, top: F.top || 0, bottom: F.bottom || 0 };
        furniture(P2, W, H).forEach(function (l) { L.push(l); });
        var I2 = inner(P2), ch = compactHeader(I2, true);
        var B2 = { x: I2.x, y: I2.y + ch + base * 1.4, w: I2.w, h: I2.h - ch - base * 1.4 };
        var n2 = best ? best.n : denseN;
        res = flow(res.rest, colBoxes(B2, n2, base * 2.6), { fixed: res.s });
        finish(q2);
        report.extra++;
      }
      if (res.rest.length) report.dropped += res.rest.filter(function (b) { return b.t === 'item'; }).length;
    }

    /* ---------- Folded: bi-fold and tri-fold ---------- */
    function coverPanel(P) {
      var I = inner(P), items = [], hy = I.y;
      if (v.hero) {
        var hh = I.h * 0.44, arch = T.ph === 'arch';
        L.push(env.photo({ id: 'hero', name: 'Cover photo', src: v.hero, x: I.x, y: I.y, w: I.w, h: hh, label: 'Cover photo', radius: arch ? 0 : base * 0.25, maskPath: arch ? 'M0 ' + r1(hh) + 'V' + r1(I.w / 2) + 'A' + r1(I.w / 2) + ' ' + r1(I.w / 2) + ' 0 0 1 ' + r1(I.w) + ' ' + r1(I.w / 2) + 'V' + r1(hh) + 'Z' : undefined }));
        hy = I.y + hh + base * 1.6;
      }
      var lg = logoBlock(base * 4.2, 'center'); if (lg) items.push(lg);
      items.push({ text: titleText(), font: T.kf, weight: T.kw, uppercase: true, tracking: 0.3, size: base * 0.95, lineHeight: 1.2, color: T.accC, name: 'Title', g: base * 0.7 });
      items.push(Object.assign(nameSpec(base * T.hk * 1.25, 'center', I.w), { g: base * 0.6 }));
      if (str(v.tagline)) items.push({ text: str(v.tagline), font: T.df, weight: T.dw, italic: !!T.di, size: base * 1.1, lineHeight: 1.3, color: T.mutedC, name: 'Tagline', g: base * 0.6 });
      items.push({ h: base * 0.9, make: function (x, y, w, h) { return [env.svg({ id: 'divider', name: 'Divider', x: x + (w - base * 10) / 2, y: y, w: base * 10, h: h, markup: divider(base * 10, h) })]; } });
      var room = I.y + I.h - hy - (str(v.branch) ? base * 2.6 : 0), k = 1;
      for (var i = 0; i < 12 && stackH(items, I.w, k) > room; i++) k *= 0.92;
      var sh = stackH(items, I.w, k);
      stackDraw(items, I.x, hy + Math.max(0, (room - sh) / 2), I.w, k, 'center');
      if (str(v.branch)) {
        var bs = { text: str(v.branch), font: T.nf, weight: Math.min(700, T.nw || 600), uppercase: true, tracking: 0.18, size: base * 0.8, lineHeight: 1.2, color: T.mutedC, name: 'Branch', align: 'center' };
        var bf = fitT(Object.assign({ w: I.w }, bs));
        var bl_ = txt(Object.assign({ w: I.w }, bs, { size: bf.size }), I.x, I.y + I.h - bf.height);
        fieldIn(bl_, 'branch', v.branch);
        L.push(bl_);
      }
    }
    /* The back: about, opening hours, how to find us, Wi-Fi, the code, the legend. */
    function infoPanel(P, withSpecials) {
      var I = inner(P), items = [], lines = infoLines(true);
      if (withSpecials && specials.length) items.push({ h: specG(I.w, 0.95).h, g: base * 1.4, make: function (x, y) { drawParts(specG(I.w, 0.95), x, y); return []; }, fixed: true });
      if (str(v.about)) items.push({ text: str(v.about), font: T.df, weight: T.dw, italic: true, size: base * 1.0, lineHeight: 1.4, color: T.inkC, name: 'About', g: base * 1.1 });
      if (hours.length) {
        items.push({ text: 'Opening hours', font: T.kf, weight: T.kw, uppercase: true, tracking: 0.22, size: base * 0.82, lineHeight: 1.2, color: T.accC, name: 'Hours heading', g: base * 0.35 });
      }
      lines.forEach(function (ln) { items.push({ text: ln.text, font: T.df, weight: T.dw, italic: !!ln.italic, size: base * 0.9, lineHeight: 1.35, color: T.mutedC, name: ln.name, field: ln.field, val: ln.val, g: base * 0.55 }); });
      var lgd = legendG(I.w * 0.92, base * 0.78);
      if (lgd) items.push({ h: lgd.h, g: base * 0.9, make: function (x, y, w) { drawParts(lgd, x + (w - lgd.w) / 2, y); return []; }, fixed: true });
      var q = code ? Math.min(px(F.qr) * 1.15, I.w * 0.55) : 0;
      if (q) items.push({ h: q + base * 1.6, make: function (x, y, w) { qrDraw(x + (w - q) / 2, y, q, qrLabel()); return []; }, fixed: true });
      if (items.length && items[items.length - 1].g) items[items.length - 1].g = 0;
      var k = 1;
      var hOf = function (kk) { return items.reduce(function (a, it, i) { return a + (it.h ? (it.fixed ? it.h : it.h * kk) : fitT(Object.assign({ w: I.w }, it, { size: it.size * kk })).height) + (i < items.length - 1 ? (it.g || 0) * kk : 0); }, 0); };
      for (var i = 0; i < 14 && hOf(k) > I.h; i++) k *= 0.92;
      var y = I.y + Math.max(0, (I.h - hOf(k)) / 2);
      items.forEach(function (it, i) {
        if (it.h) { it.make(I.x, y, I.w); y += it.fixed ? it.h : it.h * k; }
        else {
          var sp = Object.assign({}, it, { size: it.size * k, align: 'center' }); delete sp.g; delete sp.field; delete sp.val;
          var l = txt(Object.assign({ w: I.w }, sp), I.x, y);
          if (it.field) fieldIn(l, it.field, it.val);
          L.push(l); y += l.h;
        }
        if (i < items.length - 1) y += (it.g || 0) * k;
      });
    }
    function folded(n) {
      var widths = n === 2 ? [W / 2, W / 2] : [W * 97 / 297, W * 100 / 297, W * 100 / 297];
      var insideW = n === 2 ? [W / 2, W / 2] : [W * 100 / 297, W * 100 / 297, W * 97 / 297];
      function panels(ws) { var x = 0; return ws.map(function (w) { var P = { x: x, y: 0, w: w, h: H }; x += w; return P; }); }
      function folds(ws) { var x = 0, out = []; ws.slice(0, -1).forEach(function (w) { x += w; out.push([x, 0, x, H]); }); return env.print.cutMarks({ folds: out, name: 'Fold lines', color: T.dark ? '#8C8C8C' : '#9A9A9A' }); }
      /* Outside: (flap,) back, cover. The tri-fold's flap holds the specials when there are any; otherwise the
         menu flows on into it after the inside panels. */
      var out = newPage(), OP = panels(widths), outL = L;
      OP.forEach(function (P) { furniture(P, W, H).forEach(function (l) { L.push(l); }); });
      var flapSpecials = n === 3 && specials.length > 0;
      if (n === 3) {
        if (flapSpecials) { var I0 = inner(OP[0]), g = specG(I0.w, 1.05); drawParts(g, I0.x, I0.y + Math.max(0, (I0.h - g.h) / 2)); }
        infoPanel(OP[1], false);
        coverPanel(OP[2]);
      } else { infoPanel(OP[0], true); coverPanel(OP[1]); }
      /* Inside: the menu flows across the panels. */
      var inPage = newPage(), IP = panels(insideW), inL = L;
      IP.forEach(function (P) { furniture(P, W, H).forEach(function (l) { L.push(l); }); });
      var boxes = IP.map(function (P) { var I = inner(P); return { x: I.x, y: I.y, w: I.w, h: I.h, L: inL }; });
      if (n === 3 && !flapSpecials) { var IF = inner(OP[0]); boxes.push({ x: IF.x, y: IF.y, w: IF.w, h: IF.h, L: outL }); }
      var bl = blocks(false);
      var res = flow(bl, boxes, { more: true });
      L = outL; L = folds(widths).concat(L); finish(out);
      L = inL; L = folds(insideW).concat(L); finish(inPage);
      var guard = 0;
      while (res.rest.length && guard++ < 6) {
        var more = newPage(), MP = panels(insideW);
        MP.forEach(function (P) { furniture(P, W, H).forEach(function (l) { L.push(l); }); });
        res = flow(res.rest, MP.map(function (P) { var I = inner(P); return { x: I.x, y: I.y, w: I.w, h: I.h }; }), { fixed: res.s });
        L = folds(insideW).concat(L);
        finish(more);
        report.extra++;
      }
      if (res.rest.length) report.dropped += res.rest.filter(function (b) { return b.t === 'item'; }).length;
    }

    /* ---------- Table tents ---------- */
    function tent() {
      var p = newPage(), fh = H / 2, faces = [];
      var mode = v.tentBack || 'auto';
      function face(fn) { var keep = L; L = []; fn(); var out = L; L = keep; return out; }
      /* A face's furniture, header and footer; returns its column boxes, which draw into this face's layers. */
      var boxesOf = null;
      function menuFace(cont) {
        var P = { x: 0, y: 0, w: W, h: fh };
        furniture(P, W, fh).forEach(function (l) { L.push(l); });
        var I = inner(P), ch = compactHeader(I, cont, true);
        var ft = footerH(I, false, I.h * 0.22);
        if (ft.h > I.h * 0.24) ft = { h: 0 };
        var B = { x: I.x, y: I.y + ch + base * 1.1, w: I.w, h: Math.max(base * 4, I.h - ch - base * 1.1 - (ft.h ? ft.h + base * 0.6 : 0)) };
        footerDraw(I, ft);
        var target = L;
        boxesOf = colBoxes(B, B.w > base * 26 ? 2 : 1, base * 2.2).map(function (b) { b.L = target; return b; });
      }
      function infoFace() {
        var P = { x: 0, y: 0, w: W, h: fh };
        furniture(P, W, fh).forEach(function (l) { L.push(l); });
        var I = inner(P), ch = compactHeader(I, false), y0 = I.y + ch + base * 1.2, h0 = I.y + I.h - y0;
        var q = code ? Math.min(px(F.qr) * 1.5, h0 - base * 3) : 0, rx = I.x + (q ? q + base * 2 : 0), rw = I.x + I.w - rx;
        if (q) qrDraw(I.x, y0 + (h0 - q - base * 1.6) / 2, q, qrLabel());
        var items = [];
        if (specials.length) items.push({ spec: true, h: specG(rw, 0.9).h, make: function (x, y) { drawParts(specG(rw, 0.9), x, y); } });
        infoLines(false, ['hours', 'wifi', 'phone', 'address', 'social']).forEach(function (ln) { items.push({ text: ln.text, name: ln.name, field: ln.field, val: ln.val, italic: ln.italic }); });
        var lgd = legendG(rw, base * 0.74); if (lgd) items.push({ h: lgd.h, make: function (x, y) { drawParts(lgd, x, y); } });
        var k = 1, fs = base * 0.86;
        var hOf = function () { return items.reduce(function (a, it) { return a + (it.h || fitT({ text: it.text, font: T.df, weight: T.dw, italic: !!it.italic, size: fs * k, lineHeight: 1.3, w: rw }).height) + base * 0.5; }, 0); };
        for (var i = 0; i < 12 && hOf() > h0; i++) k *= 0.92;
        /* Still too much: the specials (they are on the front too), then the last lines, step aside. */
        if (hOf() > h0 && specials.length) items = items.filter(function (it) { return !it.spec; });
        while (hOf() > h0 && items.length > 1) items.pop();
        var y = y0 + Math.max(0, (h0 - hOf()) / 2);
        items.forEach(function (it) {
          if (it.h) { it.make(rx, y); y += it.h + base * 0.5; return; }
          var l = txt({ text: it.text, font: T.df, weight: T.dw, italic: !!it.italic, size: fs * k, lineHeight: 1.3, color: T.mutedC, name: it.name, w: rw }, rx, y);
          if (it.field) fieldIn(l, it.field, it.val);
          L.push(l); y += l.h + base * 0.5;
        });
      }
      var bl = blocks(true), rest = [], front, back, fb, bb;
      front = face(function () { menuFace(false); }); fb = boxesOf;
      /* auto: the whole menu on each face while it reads comfortably; otherwise it flows over both faces. */
      var s1 = mode === 'auto' ? bestScale(bl, fb) : null;
      var split = mode === 'auto' && (s1 == null || s1 < sWarn);
      if (mode === 'info') back = face(infoFace);
      else { back = face(function () { menuFace(split); }); bb = boxesOf; }
      if (split) rest = flow(bl, fb.concat(bb), { more: false }).rest;
      else {
        rest = flow(bl, fb, { more: false }).rest;
        if (bb) flow(bl, bb, { more: false });
      }
      if (rest.length) report.dropped += rest.filter(function (b) { return b.t === 'item'; }).length;
      /* The top face is turned so both read upright once folded; a dashed fold line between. */
      L = env.print.placeIn(back, { x: 0, y: 0, w: W, h: fh, rotation: 180 }).concat(env.print.placeIn(front, { x: 0, y: fh, w: W, h: fh }));
      L = L.concat(env.print.cutMarks({ folds: [[0, fh, W, fh]], name: 'Fold line', color: T.dark ? '#8C8C8C' : '#9A9A9A' }));
      finish(p);
    }

    if (F.kind === 'tent') tent();
    else if (F.kind === 'bifold') folded(2);
    else if (F.kind === 'trifold') folded(3);
    else pageFormat();

    /* Notes for the form, before anything is too small to read. */
    if (report.small) env.warn('input', 'Some menu text is getting small to read (descriptions at about ' + Math.round(F.base * T.dk * report.small * 10) / 10 + (F.screen ? ' px' : ' pt') + '). Shorter descriptions, a larger size or a second page will read better.', 'items');
    if (report.noSpecials) env.warn('input', 'The specials box is too tall for this format. Shorter specials, or a larger size, will bring it back.', 'specials');
    if (report.extra) env.warn('input', 'The menu continues on ' + report.extra + ' more page' + (report.extra > 1 ? 's' : '') + ' so every item stays readable.', 'items');
    if (report.dropped) env.warn('input', report.dropped + ' item' + (report.dropped > 1 ? 's do' : ' does') + ' not fit. ' + (F.kind === 'tent' ? 'Choose “Split the menu when long” for the back, a larger tent or a page menu.' : 'Shorten the menu, or choose a larger size.'), 'items');
    return { name: (services ? 'Price list — ' : 'Menu — ') + (str(v.business) || 'Your café'), pages: pages };
  }

  /* ---------- Example list for "Make one for each row of a list" (branches) ---------- */
  var BRANCHES = [['branch', 'address', 'phone', 'wifi', 'order'],
    ['Harbour Lane', '12 Harbour Lane, Bristol BS1 4RN', '0117 496 0123', 'HarbourGuest', 'harbourlane.example/order'],
    ['Clifton Village', '3 Regent Street, Bristol BS8 4HW', '0117 496 0456', 'CliftonGuest', 'harbourlane.example/clifton'],
    ['Gloucester Road', '208 Gloucester Road, Bristol BS7 8NU', '0117 496 0789', 'GloRoadGuest', 'harbourlane.example/gloucester'],
    ['Bath Abbey', '9 Abbey Green, Bath BA1 1NW', '01225 496 012', 'AbbeyGuest', 'harbourlane.example/bath'],
    ['Cardiff Bay', '4 Mermaid Quay, Cardiff CF10 5BZ', '029 2049 6034', 'BayGuest', 'harbourlane.example/cardiff'],
    ['Cheltenham', '27 Montpellier Walk, Cheltenham GL50 1SD', '01242 496 056', 'MontpellierGuest', 'harbourlane.example/cheltenham'],
    ['Exeter Quay', '2 The Quay, Exeter EX2 4AN', '01392 496 078', 'QuayGuest', 'harbourlane.example/exeter'],
    ['Oxford Jericho', '51 Walton Street, Oxford OX2 6AE', '01865 496 090', 'JerichoGuest', 'harbourlane.example/oxford'],
    ['Brighton Lanes', '14 Meeting House Lane, Brighton BN1 1HB', '01273 496 011', 'LanesGuest', 'harbourlane.example/brighton'],
    ['Manchester NQ', '33 Tib Street, Manchester M4 1LA', '0161 496 0133', 'NQGuest', 'harbourlane.example/manchester'],
    ['Leeds Corn Exchange', '5 Call Lane, Leeds LS1 7BR', '0113 496 0155', 'CornGuest', 'harbourlane.example/leeds'],
    ['York Shambles', '18 The Shambles, York YO1 7LZ', '01904 496 077', 'ShamblesGuest', 'harbourlane.example/york']];

  var SAMPLE_ITEMS = [
    ['Flat white', '3.40', 'Double ristretto, steamed whole milk', 'Coffee', 'veg', '', ''],
    ['Cortado', '3.10', 'Equal parts espresso and warm milk', 'Coffee', 'veg', '', ''],
    ['Iced oat latte', '3.90', 'Oat milk over ice, a shot of our house blend', 'Coffee', 'vegan', '', ''],
    ['Matcha latte', '3.80', 'Ceremonial matcha, whisked to order', 'Coffee', 'veg, new', '', ''],
    ['Sourdough & eggs', '9.50', 'Poached eggs, whipped feta, chilli butter, dukkah', 'Breakfast', 'veg, spicy', '', ''],
    ['Full Harbour breakfast', '13.50', 'Free-range eggs, smoked bacon, sausage, beans, mushrooms', 'Breakfast', 'nonveg', '', ''],
    ['Granola bowl', '7.20', 'Toasted oats, Greek yoghurt, berries, honey', 'Breakfast', 'veg, nuts', '', ''],
    ['Shakshuka', '10.50', 'Baked eggs, spiced tomatoes, coriander, flatbread', 'Breakfast', 'veg, spicy, chef', '', ''],
    ['Buddha bowl', '11.50', 'Quinoa, roast squash, chickpeas, tahini', 'Lunch', 'vegan, gf', '', ''],
    ['Crispy chicken burger', '13.00', 'Buttermilk thigh, slaw, pickles, brioche', 'Lunch', 'nonveg', '', ''],
    ['Paneer tikka wrap', '10.00', 'Charred paneer, mint chutney, pickled onions', 'Lunch', 'veg, spicy', '', ''],
    ['Soup of the day', '6.50', 'With warm sourdough and salted butter', 'Lunch', 'veg', '', ''],
    ['Cardamom bun', '3.20', 'Baked every morning', 'Bakes', 'veg', '', ''],
    ['Dark chocolate cake', '4.80', 'With crème fraîche', 'Bakes', 'veg, gf', '', '']
  ];

  M.register({
    id: 'menu',
    name: 'Menu and price list',
    category: 'Business',
    summary: 'A café, restaurant, bar, bakery or salon menu: print it, fold it, stand it on the table or show it on a screen.',
    keywords: ['menu', 'restaurant menu', 'cafe menu', 'price list', 'salon price list', 'spa menu', 'table tent', 'bi-fold', 'tri-fold', 'menu board', 'chalkboard', 'specials', 'qr menu', 'bar menu', 'bakery', 'drinks menu', 'print'],
    sizes: SIZES,
    maxPages: 12,
    qrLook: true,
    inputs: [
      { key: 'kind', label: 'This is a', type: 'choice', default: 'menu', options: [{ id: 'menu', name: 'Menu' }, { id: 'services', name: 'Price list' }], hint: 'A price list (salon, barber, spa) shows times and says Book here.' },
      { key: 'business', label: 'Business name', type: 'text', required: true, max: 48, placeholder: 'Harbour Lane Café' },
      { key: 'title', label: 'Title', type: 'text', max: 40, placeholder: 'All-day menu' },
      { key: 'tagline', label: 'Tagline', type: 'text', max: 70, placeholder: 'Coffee · Kitchen · Bakery' },
      { key: 'items', label: 'Menu', type: 'table', priority: 'essential', columns: COLS, max: MAX_ROWS, hint: 'Sections and items: drag to reorder, or paste rows from a spreadsheet. Up to ' + MAX_ROWS + ' items.' },
      { key: 'currency', label: 'Prices', type: 'choice', default: 'gbp', options: CUR_OPTS, hint: 'Numbers you type are shown with this symbol, grouping and decimal mark. Words like “Market price” stay as typed.' },
      { key: 'decimals', label: 'Pence and cents', type: 'choice', default: 'auto', options: [{ id: 'auto', name: 'Auto' }, { id: 'two', name: '12.00' }, { id: 'short', name: '12 · 12.50' }], hint: 'Auto shows whole prices when every price on the menu is whole.' },
      { key: 'specialsTitle', label: 'Specials heading', type: 'text', max: 32, placeholder: 'Today’s specials' },
      { key: 'specials', label: 'Specials', type: 'list', columns: ['Special', 'Price', 'Note'], max: 4, cellMax: 60 },
      { key: 'photos', label: 'Dish photos', type: 'photos', max: 12, hint: 'Matched by the Photo column (1, 2, 3… or a file name), or used for the first items in order.' },
      { key: 'hero', label: 'Header or cover photo', type: 'photo' },
      { key: 'logo', label: 'Logo', type: 'photo' },
      { key: 'orderUrl', label: 'Order or menu link (for the QR code)', type: 'text', max: 200, placeholder: 'yourcafe.example/order', hint: 'The QR code opens exactly this link. Leave it empty for no code.' },
      { key: 'qrLabel', label: 'Words by the code', type: 'text', max: 28, placeholder: 'Order here' },
      { key: 'wifi', label: 'Wi-Fi name', type: 'text', max: 40, placeholder: 'HarbourGuest' },
      { key: 'wifiPass', label: 'Wi-Fi password', type: 'text', max: 40 },
      { key: 'hours', label: 'Opening hours', type: 'longtext', max: 240, maxLines: 4, placeholder: 'Mon–Fri 7am–6pm\nSat–Sun 8am–5pm' },
      { key: 'address', label: 'Address', type: 'text', max: 90 },
      { key: 'phone', label: 'Phone', type: 'text', max: 30 },
      { key: 'social', label: 'Website and social', type: 'text', max: 90, placeholder: '@harbourlanecafe · harbourlane.example' },
      { key: 'branch', label: 'Branch or location line', type: 'text', max: 48, placeholder: 'Harbour Lane', hint: 'For a menu per branch: “Make one for each row of a list” fills this, the address, phone, Wi-Fi and code.' },
      { key: 'about', label: 'About us (folded menus)', type: 'longtext', max: 360, maxLines: 6 },
      { key: 'note', label: 'Small print', type: 'text', max: 160, placeholder: 'Please tell us about any allergies before you order.' },
      { key: 'legend', label: 'Explain the marks', type: 'toggle', default: true, hint: 'A key to the dietary marks you used' },
      { key: 'tentBack', label: 'Table tent back', type: 'choice', default: 'auto', options: [{ id: 'auto', name: 'Split' }, { id: 'same', name: 'Same' }, { id: 'info', name: 'Info' }], hint: 'Split a long menu over both faces, repeat the front, or show the code, specials and Wi-Fi on the back.' },
      { key: 'accent', label: 'Accent colour', type: 'color' }
    ],
    styles: S.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; else o.group = s.id === 'ink' || s.id === 'minimal' || s.id === 'swiss' || s.id === 'scandi' || s.id === 'deco' ? 'modern' : /thali|tiffin|dhaba/.test(s.id) ? 'india' : 'everyday'; return o; }),
    sample: { values: {
      kind: 'menu', business: 'Harbour Lane Café', title: 'All-day menu', tagline: 'Coffee · Kitchen · Bakery', currency: 'gbp',
      items: SAMPLE_ITEMS,
      specialsTitle: 'Today’s specials', specials: [['Crab & chilli linguine', '14.50', 'Until it runs out'], ['Rhubarb & custard tart', '5.20', '']],
      photos: ['stock:drinks-coffee.0', 'stock:food.4', 'stock:food.1'],
      orderUrl: 'harbourlane.example/order', qrLabel: 'Order here', wifi: 'HarbourGuest', wifiPass: 'flatwhite',
      hours: 'Mon–Fri 7am–6pm\nSat–Sun 8am–5pm', address: '12 Harbour Lane, Bristol BS1 4RN', phone: '0117 496 0123', social: '@harbourlanecafe · harbourlane.example',
      about: 'A neighbourhood café by the water since 2014. We roast our coffee in small batches and bake every morning.',
      note: 'Please tell us about any allergies before you order.'
    } },
    build: build,
    ui: function (form, api) {
      var cleanups = [], closed = false;
      /* The table editor is studio-only code in its own file, loaded with the form. */
      /* It lives inside the "items" field, which the form rebuilds on every redraw (Guided to All fields, each question):
         start() runs again after each one (form.onRender), or the editor showed only the second time the maker opened. */
      var off = null, busy = false;
      var start = function () {
        if (closed || busy || !M.menuEditor || !form.form) return;
        if (form.form.querySelector('.mk-field[data-key="items"] .mkm')) return;
        busy = true;
        try { if (typeof off === 'function') off(); off = M.menuEditor(form, api); } catch (e) { if (window.console) console.warn(e); }
        busy = false;
      };
      form.onRender = start;
      cleanups.push(function () { form.onRender = null; if (typeof off === 'function') off(); });
      if (M.menuEditor) start();
      else if (LE.lazy) {
        var r = document.documentElement.getAttribute('data-root') || '';
        if (r && r.charAt(r.length - 1) !== '/') r += '/';
        LE.lazy(r + 'assets/js/makers/menu-editor.js').then(start, function (e) { if (window.console) console.warn(e); });
      }
      cleanups.push(function () { closed = true; });
      /* Branch fields left empty take the first example row, so the design made for a list always has its fields. */
      if (M.kit && M.kit.many) try { cleanups.push(M.kit.many('menu', BRANCHES, { branch: 0, address: 1, phone: 2, wifi: 3, orderUrl: 4 }, 0)(form, api)); } catch (e2) { if (window.console) console.warn(e2); }
      return function () { cleanups.forEach(function (c) { if (typeof c === 'function') try { c(); } catch (e) {} }); };
    }
  });
  if (M.kit) { M.lists = M.lists || {}; M.lists.menu = BRANCHES; } else (M.kitWait = M.kitWait || []).push(function () { M.lists = M.lists || {}; M.lists.menu = BRANCHES; });

  /* For tests and agents. */
  M.menuPrice = price;
  M.menuTags = tagsOf;
  M.menuImport = importText;
  M.menuPayload = payload;
  M.menuCurrencies = CUR;
  M.menuColumns = COLS;
  M.menuRows = function (items) { return sectionsOf(rowsOf(items)); };
})();

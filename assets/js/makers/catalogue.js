/* Quick maker: catalogue, price list or menu from spreadsheet rows (V18). Rows come from the `table` input
   (pasted cells or a CSV / Excel file, mapped to these columns); pages flow as long as the rows need. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var COLS = [
    { key: 'name', label: 'Name', max: 60, aliases: ['product', 'item', 'title', 'dish'] },
    { key: 'price', label: 'Price', max: 16, aliases: ['cost', 'amount', 'rrp'], worst: '9,999,999.99' },
    { key: 'description', label: 'Description', max: 140, aliases: ['desc', 'details', 'notes', 'about'] },
    { key: 'category', label: 'Category', max: 32, aliases: ['section', 'group', 'type', 'department'] },
    { key: 'photo', label: 'Photo', max: 60, aliases: ['image', 'picture', 'file', 'filename', 'img'] },
    { key: 'code', label: 'Code', max: 20, aliases: ['sku', 'ref', 'reference', 'id', 'number'] }
  ];
  var MAX_ROWS = 300;

  var LOOKS = {
    clean: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: '#E3E0E8', ink: '#1C1B22', muted: '#5E5B68', accent: '#2D6CDF', head: 'Plus Jakarta Sans', hw: 700, body: 'Inter', zebra: '#F4F3F7', rule: '#D9D6DE' },
    warm: { bg: '#FAF5EC', card: '#FFFFFF', cardLine: null, ink: '#2B2118', muted: '#5E4E40', accent: '#A0522D', head: 'Fraunces', hw: 700, body: 'DM Sans', zebra: '#F2E9DA', rule: '#D9C8AE' },
    dark: { bg: '#141317', card: '#1F1D24', cardLine: null, ink: '#F3F0EA', muted: '#B8B3BF', accent: '#E9B872', head: 'Playfair Display', hw: 700, body: 'Inter', zebra: '#1C1B21', rule: '#3A3741' },
    bold: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: '#111111', ink: '#111111', muted: '#3A3A3A', accent: '#E8452C', head: 'Archivo Black', hw: 400, body: 'Work Sans', zebra: '#FFF1C9', rule: '#111111' },
    ink: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: '#9A9A9A', ink: '#000000', muted: '#3F3F3F', accent: '#000000', head: 'Lora', hw: 700, body: 'Inter', zebra: null, rule: '#9A9A9A' }
  };
  /* The styled set. Extra look fields (all optional): mode (tile: photo on a tinted tile, words below on the page | lux:
     centred tracked capitals and a serif price | boxed: the original card), photoBg tile colour, ratio photo h/w, cols
     and rows per page, align, nu/nt name capitals and tracking, nf/nw/nsz name font, pf/pw/pi price font, priceAcc,
     priceBig, radius (mm), mat (photo on a white mat), arch (arched photos), tints (a tile colour per card), cover
     (lux | split | type), sec (lux | index | band | highlight | rule), lux (centred running heads), num (index numbers). */
  var LUX = 'luxury';
  var SET = [
    { id: 'maison', name: 'Maison', group: LUX, hint: 'Ivory, tall photographs, tracked capitals, a gold rule', look: { bg: '#F6F2EA', card: '#F6F2EA', cardLine: null, ink: '#1C1A17', muted: '#5F574C', accent: '#8C6E3F', head: 'Cormorant Garamond', hw: 500, body: 'Jost', zebra: '#EFE9DE', rule: '#CDBF9F', mode: 'lux', photoBg: '#ECE5D8', ratio: 1.25, cols: 2, rows: 2, nu: true, nt: 0.22, nw: 500, pf: 'Cormorant Garamond', pw: 500, cover: 'lux', sec: 'lux', lux: true } },
    { id: 'noir', name: 'Noir', group: LUX, hint: 'Black lacquer, Didone type, gold prices', look: { bg: '#0E0D0C', card: '#0E0D0C', cardLine: null, ink: '#F2ECE1', muted: '#B8AE9F', accent: '#C9A66B', head: 'Bodoni Moda', hw: 400, body: 'Montserrat', zebra: '#171513', rule: '#3A342C', mode: 'lux', photoBg: '#1A1816', ratio: 1.25, cols: 2, rows: 2, nu: true, nt: 0.24, nw: 500, pf: 'Bodoni Moda', pw: 400, cover: 'lux', sec: 'lux', lux: true, priceAcc: true } },
    { id: 'joaillerie', name: 'Fine jewellery', group: LUX, hint: 'White, pearl tiles, a midnight blue serif', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#16213A', muted: '#55607A', accent: '#16213A', head: 'Cormorant Garamond', hw: 600, body: 'Montserrat', zebra: '#F5F3EF', rule: '#D8D2C6', mode: 'lux', photoBg: '#F4F1EC', ratio: 1, cols: 3, rows: 3, nu: true, nt: 0.2, nw: 500, pf: 'Cormorant Garamond', pw: 600, cover: 'lux', sec: 'lux', lux: true } },
    { id: 'couture', name: 'Couture', group: LUX, hint: 'Spaced Didone capitals, white, no ornament', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#111111', muted: '#555555', accent: '#111111', head: 'Bodoni Moda', hw: 400, body: 'Jost', zebra: '#F4F4F4', rule: '#CFCFCF', mode: 'lux', photoBg: '#EFEFEF', ratio: 1.4, cols: 2, rows: 2, nu: true, nt: 0.26, nw: 400, pf: 'Jost', pw: 400, cover: 'split', sec: 'lux', lux: true, headUpper: true } },
    { id: 'atelier', name: 'Atelier', group: LUX, hint: 'Warm stone, Caslon, terracotta prices', look: { bg: '#EFEAE2', card: '#EFEAE2', cardLine: null, ink: '#231D17', muted: '#5D5247', accent: '#9A4A2C', head: 'Libre Caslon Text', hw: 400, body: 'Jost', zebra: '#E6DFD3', rule: '#CBBFAE', mode: 'lux', photoBg: '#E3DCD0', ratio: 1.2, cols: 2, rows: 2, nu: true, nt: 0.18, nw: 500, pf: 'Libre Caslon Text', pw: 400, pi: true, cover: 'lux', sec: 'lux', lux: true, priceAcc: true } },
    { id: 'emerald', name: 'Emerald', group: LUX, hint: 'Deep green pages, cream type, gold rules', look: { bg: '#0F3B2E', card: '#0F3B2E', cardLine: null, ink: '#F3EEDF', muted: '#C9C1A8', accent: '#CDB27A', head: 'Cinzel', hw: 500, body: 'Montserrat', zebra: '#13463A', rule: '#3F6A55', mode: 'lux', photoBg: '#16483A', ratio: 1.15, cols: 2, rows: 2, nu: true, nt: 0.2, nw: 500, pf: 'Cormorant Garamond', pw: 600, cover: 'lux', sec: 'lux', lux: true, priceAcc: true } },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'Champagne paper, Prata, soft gold', look: { bg: '#F4EAD9', card: '#F4EAD9', cardLine: null, ink: '#2E241A', muted: '#5E4E3C', accent: '#8F6E3E', head: 'Prata', hw: 400, body: 'Jost', zebra: '#EDE0CB', rule: '#D8C3A0', mode: 'lux', photoBg: '#EADDC6', ratio: 1.2, cols: 3, rows: 2, nu: true, nt: 0.2, nw: 500, pf: 'Prata', pw: 400, cover: 'lux', sec: 'lux', lux: true } },
    { id: 'gallery', name: 'Gallery', group: LUX, hint: 'Pale grey walls, matted photographs, captions', look: { bg: '#F1F0ED', card: '#F1F0ED', cardLine: null, ink: '#1B1B1B', muted: '#5C5A56', accent: '#1B1B1B', head: 'Libre Caslon Text', hw: 400, body: 'Inter', zebra: '#E8E7E3', rule: '#C9C7C1', mode: 'lux', photoBg: '#FFFFFF', mat: true, ratio: 1.1, cols: 2, rows: 2, align: 'left', nu: true, nt: 0.14, nw: 600, pf: 'Libre Caslon Text', pw: 400, pi: true, cover: 'split', sec: 'lux', lux: true } },
    { id: 'private', name: 'Private salon', group: LUX, hint: 'Navy pages, Garamond, a gold hairline', look: { bg: '#101B2C', card: '#101B2C', cardLine: null, ink: '#F1ECE2', muted: '#AEB6C4', accent: '#B89A62', head: 'EB Garamond', hw: 500, body: 'Montserrat', zebra: '#16243A', rule: '#2E3D55', mode: 'lux', photoBg: '#18263C', ratio: 1.2, cols: 2, rows: 2, nu: true, nt: 0.22, nw: 500, pf: 'EB Garamond', pw: 500, cover: 'lux', sec: 'lux', lux: true, priceAcc: true } },
    { id: 'riviera', name: 'Riviera', group: LUX, hint: 'Sand, sea blue, arched photographs', look: { bg: '#F1E9DB', card: '#F1E9DB', cardLine: null, ink: '#16324F', muted: '#3E5770', accent: '#16324F', head: 'Libre Caslon Text', hw: 400, body: 'Jost', zebra: '#E9DFCD', rule: '#C9BBA2', mode: 'lux', photoBg: '#E5DAC6', arch: true, ratio: 1.3, cols: 3, rows: 2, nu: true, nt: 0.2, nw: 500, pf: 'Libre Caslon Text', pw: 400, pi: true, cover: 'lux', sec: 'lux', lux: true } },

    { id: 'retail', name: 'Online shop', hint: 'Photos on grey tiles, plain names, bold prices', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#111111', muted: '#5C5C5C', accent: '#111111', head: 'Inter Tight', hw: 700, body: 'Inter', zebra: '#F5F5F5', rule: '#E2E2E2', mode: 'tile', photoBg: '#F2F2F2', ratio: 1, radius: 1.2, cols: 3, rows: 3, nw: 500, pf: 'Inter', pw: 700, cover: 'split', sec: 'rule' } },
    { id: 'marketplace', name: 'Marketplace', hint: 'Bordered rounded cards, big orange prices', look: { bg: '#F3F4F6', card: '#FFFFFF', cardLine: '#E1E3E8', ink: '#111827', muted: '#4B5563', accent: '#E8590C', head: 'Roboto', hw: 700, body: 'Roboto', zebra: '#FFFFFF', rule: '#D1D5DB', mode: 'boxed', radius: 2.4, nw: 500, pf: 'Roboto', pw: 700, priceAcc: true, priceBig: true, cover: 'type', sec: 'rule' } },
    { id: 'sale', name: 'Bold sale', hint: 'Red prices, yellow section bands, heavy type', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: '#111111', ink: '#111111', muted: '#333333', accent: '#E1251B', head: 'Archivo Black', hw: 400, body: 'Archivo', zebra: '#FFF3B0', rule: '#111111', mode: 'boxed', radius: 0, nw: 700, pf: 'Archivo Black', pw: 400, priceAcc: true, priceBig: true, cover: 'type', sec: 'highlight', hl: '#FFE14D' } },
    { id: 'minimal', name: 'Minimal', hint: 'White, hairlines, small grotesque type', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#1A1A1A', muted: '#666666', accent: '#1A1A1A', head: 'Inter Tight', hw: 600, body: 'Inter Tight', zebra: '#F6F6F6', rule: '#DDDDDD', mode: 'tile', photoBg: '#F4F4F2', ratio: 1.25, radius: 0, cols: 3, rows: 2, nw: 500, pf: 'Inter Tight', pw: 500, cover: 'split', sec: 'rule' } },
    { id: 'tech', name: 'Tech dark', hint: 'Graphite cards, rounded photos, blue prices', look: { bg: '#0F1115', card: '#1A1D24', cardLine: '#2A2F38', ink: '#F2F4F8', muted: '#A8AFBD', accent: '#5B9BFF', head: 'Geist', hw: 700, body: 'Geist', zebra: '#161920', rule: '#2A2F38', mode: 'boxed', radius: 3, nw: 600, pf: 'Geist', pw: 700, priceAcc: true, cover: 'type', sec: 'rule' } },
    { id: 'organic', name: 'Organic', hint: 'Sage paper, soft serif, round photos', look: { bg: '#EEF0E6', card: '#F8F8F2', cardLine: null, ink: '#22301F', muted: '#4E5B4A', accent: '#5C7A4E', head: 'Fraunces', hw: 600, body: 'DM Sans', zebra: '#E5E8DA', rule: '#C9CFB8', mode: 'boxed', radius: 4, nw: 700, pf: 'Fraunces', pw: 600, priceAcc: true, cover: 'lux', sec: 'rule' } },
    { id: 'playful', name: 'Playful', hint: 'A colour tile for every product, rounded type', look: { bg: '#FFFBF4', card: '#FFFBF4', cardLine: null, ink: '#2B1838', muted: '#5B4868', accent: '#FF5C8A', head: 'Fredoka', hw: 700, body: 'Nunito', zebra: '#FFF0E0', rule: '#F1D9C6', mode: 'tile', tints: ['#FFE1E8', '#DDF4EC', '#FFF0C7', '#E4E6FF', '#FFE3CF'], ratio: 1, radius: 4, nw: 800, pf: 'Fredoka', pw: 700, priceAcc: true, cover: 'type', sec: 'band' } },
    { id: 'editorial', name: 'Editorial', hint: 'Magazine pages, Instrument Serif, red numbers', look: { bg: '#FBFAF7', card: '#FBFAF7', cardLine: null, ink: '#141414', muted: '#545454', accent: '#D7261E', head: 'Instrument Serif', hw: 400, body: 'Inter', zebra: '#F2F0EA', rule: '#141414', mode: 'tile', photoBg: '#ECE9E2', ratio: 1.3, radius: 0, cols: 2, rows: 2, nf: 'Instrument Serif', nw: 400, nsz: 1.5, pf: 'Inter', pw: 700, num: true, cover: 'split', sec: 'index' } },
    { id: 'swiss', name: 'Swiss grid', hint: 'A strict grid, index numbers, red accents', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#111111', muted: '#4A4A4A', accent: '#E2231A', head: 'Inter Tight', hw: 800, body: 'Inter Tight', zebra: '#F2F2F2', rule: '#111111', mode: 'tile', photoBg: '#EDEDED', ratio: 1, radius: 0, cols: 3, rows: 3, nw: 700, pf: 'Inter Tight', pw: 500, num: true, cover: 'type', sec: 'index' } },
    { id: 'retro', name: 'Retro', hint: 'Seventies cream, orange and brown, a fat serif', look: { bg: '#F6E7CB', card: '#FFF6E4', cardLine: '#E0612B', ink: '#3B1F12', muted: '#6B3A22', accent: '#C2461C', head: 'Shrikhand', hw: 400, body: 'DM Sans', zebra: '#F0DBB5', rule: '#E0612B', mode: 'boxed', radius: 5, nw: 700, pf: 'Shrikhand', pw: 400, priceAcc: true, cover: 'type', sec: 'band' } },
    { id: 'scandi', name: 'Scandi home', hint: 'Oat tiles, quiet sans, lots of air', look: { bg: '#F7F4EF', card: '#F7F4EF', cardLine: null, ink: '#2A2724', muted: '#6A645C', accent: '#2A2724', head: 'DM Sans', hw: 600, body: 'DM Sans', zebra: '#EFEAE2', rule: '#DDD5C9', mode: 'tile', photoBg: '#ECE6DC', ratio: 1.2, radius: 0.8, cols: 3, rows: 2, nw: 500, pf: 'DM Sans', pw: 500, cover: 'split', sec: 'rule' } },
    { id: 'beauty', name: 'Beauty counter', hint: 'Blush tiles, Playfair, centred cards', look: { bg: '#FFFFFF', card: '#FFFFFF', cardLine: null, ink: '#2A1A1E', muted: '#6E5459', accent: '#A4505F', head: 'Playfair Display', hw: 500, body: 'Montserrat', zebra: '#FBF1EF', rule: '#EBD3CF', mode: 'tile', photoBg: '#F7E7E4', ratio: 1.1, radius: 2, cols: 3, rows: 2, align: 'center', nf: 'Playfair Display', nw: 500, pf: 'Montserrat', pw: 600, priceAcc: true, cover: 'lux', sec: 'lux' } },
    { id: 'grocery', name: 'Fresh market', hint: 'White cards, big green prices, rounded type', look: { bg: '#F4F7F1', card: '#FFFFFF', cardLine: '#DCE6D5', ink: '#17301C', muted: '#46604B', accent: '#1E8A3C', head: 'Nunito', hw: 800, body: 'Nunito', zebra: '#EAF2E4', rule: '#C9DCC0', mode: 'boxed', radius: 3, nw: 800, pf: 'Nunito', pw: 800, priceAcc: true, priceBig: true, cover: 'type', sec: 'band' } },
    { id: 'outdoor', name: 'Outdoor gear', hint: 'Olive and sand, condensed capitals', look: { bg: '#EFEBE1', card: '#FBF9F3', cardLine: '#C9C2AE', ink: '#1F241B', muted: '#4D5345', accent: '#4F5D2F', head: 'Barlow Condensed', hw: 700, body: 'Barlow', zebra: '#E5E0D2', rule: '#9C9579', mode: 'boxed', radius: 0.6, nu: true, nt: 0.04, nf: 'Barlow Condensed', nw: 700, nsz: 1.15, pf: 'Barlow Condensed', pw: 700, priceAcc: true, priceBig: true, cover: 'split', sec: 'highlight', hl: '#4F5D2F' } },
    { id: 'stationer', name: 'Stationer', hint: 'Cream cards with a fine border, Baskerville', look: { bg: '#FAF6EE', card: '#FFFDF8', cardLine: '#D9CDB6', ink: '#2B2620', muted: '#5F574B', accent: '#7A2E2E', head: 'Libre Baskerville', hw: 700, body: 'Libre Baskerville', zebra: '#F2ECE0', rule: '#D9CDB6', mode: 'boxed', radius: 0, nw: 700, pf: 'Libre Baskerville', pw: 400, pi: true, priceAcc: true, cover: 'lux', sec: 'lux' } }
  ];
  SET.forEach(function (s) { LOOKS[s.id] = s.look; });


  /* A price as typed, or formatted when it is a plain number and a format was chosen. Never guesses a currency. */
  function money(s, fmt) {
    s = String(s || '').trim();
    if (!s || !fmt || fmt === 'as') return s;
    var t = s.replace(/\s/g, '');
    if (!/^-?[\d.,]+$/.test(t)) return s;
    var dec = /[.,]\d{1,2}$/.test(t) ? t.charAt(t.search(/[.,]\d{1,2}$/)) : '';
    var whole = dec ? t.slice(0, t.lastIndexOf(dec)) : t, frac = dec ? t.slice(t.lastIndexOf(dec) + 1) : '';
    whole = whole.replace(/[.,]/g, '');
    if (!/^-?\d+$/.test(whole)) return s;
    var n = Number(whole + '.' + (frac || '0'));
    if (!isFinite(n)) return s;
    var neg = n < 0;
    n = Math.abs(n);
    var parts = n.toFixed(2).split('.');
    var sep = fmt === 'eur' ? '.' : ',', dp = fmt === 'eur' ? ',' : '.';
    var w = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    var num = w + dp + parts[1];
    var out = fmt === 'gbp' ? '£' + num : fmt === 'usd' ? '$' + num : fmt === 'eur' ? num + ' €' : num;
    return (neg ? '−' : '') + out;
  }

  function leaderSvg(w, h, color, r) {
    var d = '', step = r * 3.2;
    for (var x = r; x < w - r; x += step) d += '<circle cx="' + x.toFixed(1) + '" cy="' + (h / 2).toFixed(1) + '" r="' + r.toFixed(1) + '"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w.toFixed(1) + ' ' + h.toFixed(1) + '" preserveAspectRatio="none"><g fill="' + color + '">' + d + '</g></svg>';
  }

  LE.makers.register({
    id: 'catalogue',
    name: 'Catalogue, price list or menu',
    category: 'Print',
    summary: 'Paste rows from a spreadsheet (or open a CSV or Excel file) and get print-ready product pages, a price list or a menu.',
    keywords: ['catalogue', 'catalog', 'price list', 'menu', 'products', 'spreadsheet', 'csv', 'excel', 'xlsx', 'shop', 'cafe', 'market stall', 'print', 'printable', 'line sheet'],
    sizes: ['a4', 'letter', 'a5'],
    maxPages: 50,
    inputs: [
      { key: 'kind', label: 'Make', type: 'choice', default: 'catalogue', options: [{ id: 'catalogue', name: 'Catalogue' }, { id: 'pricelist', name: 'Price list' }, { id: 'menu', name: 'Menu' }] },
      { key: 'business', label: 'Business name', type: 'text', required: true, max: 48, placeholder: 'Fern & Clay' },
      { key: 'title', label: 'Title', type: 'text', max: 48, placeholder: 'Spring collection 2027' },
      { key: 'contact', label: 'Contact line', type: 'text', max: 90, placeholder: 'hello@fernandclay.example · Saturdays at Mill Street market' },
      { key: 'items', label: 'Rows', type: 'table', priority: 'essential', columns: COLS, max: MAX_ROWS, hint: 'Columns: name, price, and optionally description, category, photo file name and code. Up to 300 rows.' },
      { key: 'photos', label: 'Product photos', type: 'photos', max: 40, hint: 'Matched by the photo column’s file name, or in row order.' },
      { key: 'currency', label: 'Prices', type: 'choice', default: 'as', options: [{ id: 'as', name: 'As typed' }, { id: 'gbp', name: '£1,234.50' }, { id: 'usd', name: '$1,234.50' }, { id: 'eur', name: '1.234,50 €' }, { id: 'plain', name: '1,234.50' }] },
      { key: 'slots', label: 'Photo on each card', type: 'toggle', default: true, hint: 'For the catalogue. Off: compact text cards.' },
      { key: 'cover', label: 'Cover page', type: 'toggle', default: true },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'clean', name: 'Clean', hint: 'White cards with a thin border' },
      { id: 'warm', name: 'Warm', hint: 'Cream paper and a serif' },
      { id: 'dark', name: 'Dark', hint: 'Dark pages, gold prices' },
      { id: 'bold', name: 'Bold', hint: 'Black rules and heavy type' },
      { id: 'ink', name: 'Ink saver', hint: 'No filled areas, saves ink' }
    ].concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: {
      kind: 'catalogue', business: 'Maison Ardent', title: 'Autumn collection 2027', contact: 'atelier@maisonardent.example · By appointment, 12 Rue des Orfèvres', currency: 'gbp', slots: true, cover: true,
      photos: ['stock:product-luxury.0', 'stock:product-luxury.2', 'stock:product-luxury.7', 'stock:product-luxury.3', 'stock:product-luxury.1', 'stock:product-luxury.6', 'stock:product-luxury.4', 'stock:product-luxury.9', 'stock:product-luxury.8'],
      items: [
        ['Gold link bracelet', '1850', '18 ct yellow gold, hand-finished links', 'Jewellery', '', 'MA-101'],
        ['Solitaire ring', '4200', 'A single brilliant on a fine platinum band', 'Jewellery', '', 'MA-102'],
        ['Pearl necklace', '2600', 'Graduated pearls, gold clasp', 'Jewellery', '', 'MA-103'],
        ['Dress watch', '3900', 'Cream dial, hand-wound movement', 'Jewellery', '', 'MA-104'],
        ['Structured handbag', '1450', 'Oxblood calfskin, made by hand', 'Leather and silk', '', 'MA-201'],
        ['Silk scarf', '320', 'Twill silk, hand-rolled edges, 90 cm', 'Leather and silk', '', 'MA-202'],
        ['Eau de parfum', '210', 'Crystal flacon, 100 ml', 'Fragrance and home', '', 'MA-301'],
        ['Amber candle', '95', 'Brass holder, about 60 hours', 'Fragrance and home', '', 'MA-302'],
        ['Crystal tumbler', '140', 'Mouth-blown, sold as a pair', 'Fragrance and home', '', 'MA-303']
      ]
    } },
    build: function (v, env) {
      var W = env.W, H = env.H, C = env.color, P = env.print, mm = P.mm;
      var style = env.style, look = LOOKS[style] || LOOKS.clean;
      var acc = style === 'ink' ? look.ink : (v.accent || look.accent);
      var ink = look.ink, muted = C.ensure(look.muted, look.bg, 4.5);
      var accBg = C.ensure(acc, look.bg, 4.5), accCard = C.ensure(acc, look.card, 4.5);
      var kind = v.kind || 'catalogue';
      var small = W < mm(160);
      var M = mm(small ? 11 : 13);
      var rows = LE.makers.table.unpack(v.items || [], COLS.length).map(function (r) {
        return { name: r[0], price: money(r[1], v.currency), description: r[2], category: r[3], photo: r[4], code: r[5] };
      });
      if (rows.length > MAX_ROWS) rows = rows.slice(0, MAX_ROWS);
      if (!rows.length) rows = [{ name: 'Your first product', price: '', description: 'Paste your rows in the form.', category: '', photo: '', code: '' }];
      var photos = v.photos || [];
      /* Photos by file name (photo column) when any row names one, else in row order. */
      var byName = {};
      photos.forEach(function (id) {
        var nm = (env.photoName(id) || '').toLowerCase();
        if (nm) { byName[nm] = id; byName[nm.replace(/\.[a-z0-9]+$/, '')] = id; }
      });
      var named = rows.some(function (r) { return r.photo; });
      rows.forEach(function (r, i) {
        if (named) { var k = String(r.photo || '').toLowerCase().trim(); r.src = byName[k] || byName[k.replace(/\.[a-z0-9]+$/, '')] || ''; }
        else r.src = photos[i] || '';
      });
      /* Category groups, in order of first appearance. */
      var groups = [], gi = {};
      rows.forEach(function (r) {
        var c = r.category || '';
        if (!(c in gi)) { gi[c] = groups.length; groups.push({ name: c, rows: [] }); }
        groups[gi[c]].rows.push(r);
      });
      var pages = [];
      var title = v.title || (kind === 'menu' ? 'Menu' : kind === 'pricelist' ? 'Price list' : 'Catalogue');

      /* ---------- Styled set: cover, section heads and product cards ---------- */
      var noItal = { 'Cinzel': 1, 'Bodoni Moda': 1, 'Prata': 1, 'Jost': 1, 'Montserrat': 1, 'Instrument Serif': 0 };
      function serifItalic(f) { return !noItal[f]; }
      function styledCover() {
        var cp = env.page(look.bg), CL = [], blk = [];
        var hero = photos[0] || '';
        var heroOk = kind !== 'pricelist';
        var cats = groups.map(function (g) { return g.name; }).filter(Boolean);
        var mode = look.cover;
        var tb, al = 'left';
        if (mode === 'lux') {
          al = 'center';
          var ph = heroOk ? Math.round(H * 0.58) : 0;
          if (heroOk) CL.push(env.photo({ id: 'cover-photo', name: 'Cover photo', src: hero, x: M, y: M, w: W - 2 * M, h: ph - M, label: 'Add a cover photo' }));
          tb = { x: M + mm(6), y: heroOk ? ph + mm(6) : M, w: W - 2 * M - mm(12), h: H - (heroOk ? ph + mm(6) : M) - M };
        } else if (mode === 'split') {
          var pw = heroOk ? Math.round(W * 0.5) : 0;
          if (heroOk) CL.push(env.photo({ id: 'cover-photo', name: 'Cover photo', src: hero, x: W - pw, y: 0, w: pw, h: H, label: 'Add a cover photo' }));
          tb = { x: M, y: M, w: W - pw - 2 * M, h: H - 2 * M };
        } else {
          var bh = heroOk ? Math.round(H * 0.42) : 0;
          if (heroOk) CL.push(env.photo({ id: 'cover-photo', name: 'Cover photo', src: hero, x: 0, y: H - bh, w: W, h: bh, label: 'Add a cover photo' }));
          tb = { x: M, y: M, w: W - 2 * M, h: H - bh - 2 * M };
        }
        var luxT = mode === 'lux' || look.lux;
        var kick = env.text({ id: 'cover-title', name: 'Title', text: title, x: tb.x, y: 0, w: tb.w, font: look.body, weight: 500, size: mm(small ? 3.2 : 3.6), min: mm(2.6), maxLines: 2, uppercase: true, tracking: luxT ? 0.32 : 0.14, align: al, color: accBg, balance: al === 'center' });
        var big = env.text({ id: 'cover-business', name: 'Business name', text: v.business, x: tb.x, y: 0, w: tb.w, font: look.head, weight: look.hw, size: mm(mode === 'type' ? (small ? 18 : 24) : (small ? 15 : 21)), min: mm(7), maxLines: mode === 'split' ? 4 : 3, lineHeight: 1.04, uppercase: !!look.headUpper, tracking: look.headUpper ? 0.08 : mode === 'type' ? -0.02 : 0, align: al, color: ink, balance: true });
        var parts = mode === 'type' ? [big, kick] : [kick, big];
        if (mode === 'type') parts.splice(1, 0, env.rect({ id: 'cover-bar', name: 'Bar', x: tb.x, y: 0, w: mm(28), h: mm(2.4), fill: acc }));
        else parts.push(env.line({ id: 'cover-rule', name: 'Rule', x: al === 'center' ? tb.x + tb.w / 2 - mm(12) : tb.x, y: 0, w: mm(24), width: Math.max(2, mm(0.3)), color: acc }));
        if (v.contact) parts.push(env.text({ id: 'cover-contact', name: 'Contact line', text: v.contact, x: tb.x, y: 0, w: tb.w, font: look.body, weight: 400, size: mm(small ? 3.2 : 3.6), min: mm(2.4), maxLines: 3, lineHeight: 1.35, tracking: luxT ? 0.06 : 0, align: al, color: muted, balance: al === 'center' }));
        if (cats.length > 1) parts.push(env.text({ id: 'cover-sections', name: 'Sections', text: cats.slice(0, 8).join(luxT ? '   ·   ' : '  ·  ') + (cats.length > 8 ? '  ·  …' : ''), x: tb.x, y: 0, w: tb.w, font: luxT ? look.head : look.body, italic: luxT && serifItalic(look.head), weight: luxT ? 400 : 700, size: mm(small ? 3.4 : 3.9), min: mm(2.4), maxLines: 3, lineHeight: 1.4, align: al, color: ink, balance: al === 'center' }));
        var y = 0;
        parts.forEach(function (l, i) { l.y = y; y += l.h + mm(i === 0 ? 4 : 6); });
        blk = parts;
        env.place(blk, tb, mode === 'split' ? 'bottom' : mode === 'type' ? 'top' : 'middle');
        if (mode === 'split' && heroOk) {
          /* A small mark at the top so the left column does not start empty. */
          CL.push(env.rect({ id: 'cover-mark', name: 'Mark', x: tb.x, y: M, w: mm(10), h: Math.max(2, mm(0.6)), fill: acc }));
        }
        cp.layers = CL.concat(blk);
        return cp;
      }
      function styledSection(name, w) {
        var out = [], sec = look.sec;
        var fs = mm(small ? 3.4 : 3.8);
        if (sec === 'lux') {
          var t = env.text({ id: 'section', name: 'Section ' + name, text: name, x: 0, y: mm(1), w: w * 0.7, font: look.body, weight: 500, size: fs, min: mm(2.6), maxLines: 1, uppercase: true, tracking: 0.3, align: 'center', color: accBg });
          t.x = (w - t.w) / 2;
          var gap = mm(4), cy = t.y + t.h / 2;
          if (t.x - gap > mm(6)) {
            out.push(env.line({ id: 'section-rule', name: 'Rule', x: 0, y: cy, w: t.x - gap, width: Math.max(1.5, mm(0.2)), color: look.rule }));
            out.push(env.line({ id: 'section-rule', name: 'Rule', x: t.x + t.w + gap, y: cy, w: w - t.x - t.w - gap, width: Math.max(1.5, mm(0.2)), color: look.rule }));
          }
          out.push(t);
          return out;
        }
        if (sec === 'index') {
          out.push(env.rect({ id: 'section-rule', name: 'Rule', x: 0, y: 0, w: w, h: mm(0.6), fill: ink }));
          out.push(env.text({ id: 'section', name: 'Section ' + name, text: name, x: 0, y: mm(1.6), w: w, font: look.head, weight: look.hw, size: mm(small ? 5 : 6), min: mm(3.2), maxLines: 1, lineHeight: 1.05, color: ink }));
          return out;
        }
        var fill = sec === 'highlight' ? (look.hl || acc) : C.mix(look.bg, acc, 0.16);
        var tc = C.readable(fill, [sec === 'highlight' ? ink : accBg, ink, '#FFFFFF']);
        var tt = env.text({ id: 'section', name: 'Section ' + name, text: name, x: mm(3), y: mm(1.4), w: w - mm(6), font: sec === 'highlight' ? look.head : look.body, weight: sec === 'highlight' ? look.hw : 800, size: fs, min: mm(2.6), maxLines: 1, uppercase: true, tracking: 0.08, color: tc });
        var bw = sec === 'band' ? Math.min(w, tt.w + mm(6)) : w;
        out.push(env.rect({ id: 'section-band', name: 'Section band', x: 0, y: 0, w: bw, h: tt.h + mm(2.8), radius: sec === 'band' ? (tt.h + mm(2.8)) / 2 : 0, fill: fill }));
        out.push(tt);
        return out;
      }
      function styledCard(r, x, y0, no, cw, ch, withPhoto) {
        var out = [], lux = look.mode === 'lux';
        var al = look.align || (lux ? 'center' : 'left');
        var tileC = look.tints ? look.tints[no % look.tints.length] : (look.photoBg || C.mix(look.bg, ink, 0.05));
        var iy = y0;
        if (withPhoto) {
          var ratio = look.ratio || 1;
          var phH = Math.round(Math.min(ch * (lux ? 0.68 : 0.64), cw * ratio));
          var pw = Math.min(cw, Math.round(phH / ratio)), px = al === 'center' ? x + (cw - pw) / 2 : x;
          if (!lux) { pw = cw; px = x; }
          var rad = mm(look.radius || 0);
          var lab = r.photo ? 'Add ' + r.photo : 'Add a photo';
          var nm0 = 'Photo · ' + (r.name || 'item');
          if (look.arch) {
            out.push(env.photo({ id: 'product-photo', name: nm0, src: r.src, x: px, y: iy, w: pw, h: phH, maskPath: 'M0 ' + phH + 'L0 ' + (pw / 2).toFixed(1) + 'A' + (pw / 2).toFixed(1) + ' ' + (pw / 2).toFixed(1) + ' 0 0 1 ' + pw + ' ' + (pw / 2).toFixed(1) + 'L' + pw + ' ' + phH + 'Z', label: lab }));
          } else if (look.mat) {
            out.push(env.rect({ id: 'mat', name: 'Mat', x: px, y: iy, w: pw, h: phH, fill: '#FFFFFF', shadow: { color: 'rgba(30,25,15,.14)', blur: mm(2), x: 0, y: mm(0.6) } }));
            var inset = Math.round(Math.min(pw, phH) * 0.09);
            out.push(env.photo({ id: 'product-photo', name: nm0, src: r.src, x: px + inset, y: iy + inset, w: pw - 2 * inset, h: phH - 2 * inset, label: lab }));
          } else {
            out.push(env.rect({ id: 'tile', name: 'Photo tile', x: px, y: iy, w: pw, h: phH, radius: rad, fill: tileC }));
            var ins = look.tints ? Math.round(pw * 0.08) : 0;
            out.push(env.photo({ id: 'product-photo', name: nm0, src: r.src, x: px + ins, y: iy + ins, w: pw - 2 * ins, h: phH - 2 * ins, radius: look.tints ? mm(2.4) : rad, label: lab }));
          }
          iy += phH + mm(lux ? 3.4 : 2.6);
        }
        var bottom = y0 + ch;
        var stack = [];
        if (look.num) stack.push(env.text({ id: 'number', name: 'Number', text: (no + 1 < 10 ? '0' : '') + (no + 1), x: x, y: 0, w: cw, font: look.body, weight: 700, size: mm(2.8), min: mm(2.2), maxLines: 1, align: al, color: accBg }));
        var nsz = mm((lux ? 3 : 3.7) * (look.nsz || 1) * (small ? 0.92 : 1));
        var price = r.price ? env.text({ id: 'price', name: 'Price', text: r.price, x: x, y: 0, w: cw * (r.code && al === 'left' ? 0.62 : 1), font: look.pf || look.body, weight: look.pw || 700, italic: !!look.pi, size: mm((lux ? 3.8 : 3.9) * (look.priceBig ? 1.25 : 1) * (small ? 0.92 : 1)), min: mm(2.6), maxLines: 1, align: al, color: look.priceAcc ? accBg : ink }) : null;
        var code = r.code ? env.text({ id: 'code', name: 'Code', text: r.code, x: al === 'left' ? x + cw * 0.62 : x, y: 0, w: al === 'left' ? cw * 0.38 : cw, font: look.body, weight: 400, size: mm(2.5), min: mm(2), maxLines: 1, uppercase: lux, tracking: lux ? 0.16 : 0, align: al === 'left' ? 'right' : al, color: muted }) : null;
        var tailH = (price ? price.h : 0) + (code && al !== 'left' ? code.h + mm(0.6) : 0) + mm(1.4);
        var nameRoom = bottom - iy - tailH - (stack.length ? stack[0].h + mm(1) : 0);
        var name = env.text({ id: 'name', name: 'Name', text: r.name || ' ', x: x, y: 0, w: cw, h: Math.max(mm(4), nameRoom), font: look.nf || look.body, weight: look.nw || 600, size: nsz, min: mm(2.4), maxLines: 2, lineHeight: 1.18, uppercase: !!look.nu, tracking: look.nt || 0, align: al, color: ink, balance: al === 'center' });
        stack.push(name);
        var used = stack.reduce(function (a, l) { return a + l.h + mm(1); }, 0);
        var room = bottom - iy - used - tailH;
        if (r.description && room > mm(3.4)) stack.push(env.text({ id: 'description', name: 'Description', text: r.description, x: x, y: 0, w: cw, h: room, font: lux ? look.head : look.body, italic: lux && serifItalic(look.head), weight: 400, size: mm(lux ? 3.1 : 2.9), min: mm(2.2), maxLines: 2, lineHeight: 1.25, align: al, color: muted, balance: al === 'center' }));
        if (price) stack.push(price);
        var yy = iy;
        stack.forEach(function (l) { l.y = yy; if (al === 'center' && l.w < cw) l.x = x + (cw - l.w) / 2; yy += l.h + mm(l === name ? 1 : 1); });
        if (code) {
          if (al === 'left' && price) code.y = price.y + (price.h - code.h) / 2;
          else { code.y = yy + mm(0.2); if (al === 'center') code.x = x + (cw - code.w) / 2; }
          if (code.y + code.h <= bottom + 1) stack.push(code);
        }
        return out.concat(stack);
      }

      /* ---------- Cover ---------- */
      if (v.cover !== false && look.cover) pages.push(styledCover());
      else if (v.cover !== false) {
        var cp = env.page(style === 'warm' || style === 'clean' || style === 'ink' ? look.bg : look.bg), CL = [];
        var hero = photos[0] || '';
        var useHero = kind !== 'pricelist' && style !== 'ink';
        var tb = { x: M, y: M, w: W - 2 * M, h: H - 2 * M };
        if (useHero) {
          var ph = Math.round(H * 0.56);
          CL.push(env.photo({ id: 'cover-photo', name: 'Cover photo', src: hero, x: 0, y: 0, w: W, h: ph, label: 'Add a cover photo' }));
          tb = { x: M, y: ph + mm(10), w: W - 2 * M, h: H - ph - mm(10) - M };
        }
        if (style === 'bold') CL.push(env.rect({ id: 'cover-band', name: 'Band', x: 0, y: useHero ? Math.round(H * 0.56) : 0, w: mm(6), h: useHero ? H - Math.round(H * 0.56) : H, fill: acc }));
        var blk = [];
        var t1 = env.text({ id: 'cover-business', name: 'Business name', text: v.business, x: tb.x, y: 0, w: tb.w, font: look.head, weight: look.hw, size: mm(small ? 13 : 17), min: mm(7), maxLines: 2, lineHeight: 1.05, color: ink, balance: true });
        blk.push(t1);
        var t2 = env.text({ id: 'cover-title', name: 'Title', text: title, x: tb.x, y: t1.y + t1.h + mm(4), w: tb.w, font: look.body, weight: 700, size: mm(small ? 5 : 6), min: mm(3.5), maxLines: 2, uppercase: true, tracking: 0.1, color: accBg });
        blk.push(t2);
        if (v.contact) blk.push(env.text({ id: 'cover-contact', name: 'Contact line', text: v.contact, x: tb.x, y: t2.y + t2.h + mm(6), w: tb.w, font: look.body, weight: 400, size: mm(small ? 3.6 : 4.2), min: mm(2.8), maxLines: 3, lineHeight: 1.3, color: muted }));
        var cats = groups.map(function (g) { return g.name; }).filter(Boolean);
        if (cats.length > 1) {
          var last = blk[blk.length - 1];
          blk.push(env.text({ id: 'cover-sections', name: 'Sections', text: cats.slice(0, 8).join('  ·  ') + (cats.length > 8 ? '  ·  …' : ''), x: tb.x, y: last.y + last.h + mm(8), w: tb.w, font: look.body, weight: 700, size: mm(small ? 3.2 : 3.6), min: mm(2.4), maxLines: 3, lineHeight: 1.4, color: ink }));
        }
        if (!useHero) blk.push(env.line({ id: 'cover-rule', name: 'Rule', x: tb.x, y: t1.y - mm(8), w: mm(24), width: mm(1.2), color: acc }));
        env.place(blk, tb, 'middle');
        cp.layers = CL.concat(blk);
        pages.push(cp);
      }

      /* ---------- Content pages: running header, footer, flowing body ---------- */
      var headH = mm(11), footH = mm(9);
      var body = { x: M, y: M + headH, w: W - 2 * M, h: H - 2 * M - headH - footH };
      var pageLayers = [];
      function newPage() { pageLayers.push([]); return pageLayers[pageLayers.length - 1]; }
      function shift(ls, dx, dy) { ls.forEach(function (l) { l.x = Math.round((l.x + dx) * 100) / 100; l.y = Math.round((l.y + dy) * 100) / 100; }); return ls; }
      function bottomOf(ls) { return ls.reduce(function (a, l) { return Math.max(a, l.y + l.h); }, 0); }
      function sectionHead(name, w) {
        var out = [];
        if (look.sec && look.sec !== 'rule') return styledSection(name, w);
        if (style === 'bold') {
          var t = env.text({ id: 'section', name: 'Section ' + name, text: name, x: mm(3), y: mm(2), w: w - mm(6), font: look.head, weight: look.hw, size: mm(small ? 5 : 6), min: mm(3.5), maxLines: 1, uppercase: true, color: '#FFFFFF' });
          out.push(env.rect({ id: 'section-band', name: 'Section band', x: 0, y: 0, w: w, h: t.h + mm(4), fill: '#111111' }));
          out.push(t);
          return out;
        }
        var t2 = env.text({ id: 'section', name: 'Section ' + name, text: name, x: kind === 'menu' ? 0 : 0, y: 0, w: w, font: kind === 'menu' ? look.head : look.body, weight: kind === 'menu' ? look.hw : 700, size: mm(kind === 'menu' ? (small ? 6 : 7) : (small ? 4.2 : 4.8)), min: mm(3.2), maxLines: 1, uppercase: kind !== 'menu', tracking: kind === 'menu' ? 0 : 0.12, align: kind === 'menu' ? 'center' : 'left', color: kind === 'menu' ? ink : accBg });
        out.push(t2);
        out.push(env.line({ id: 'section-rule', name: 'Rule', x: kind === 'menu' ? w / 2 - mm(8) : 0, y: t2.y + t2.h + mm(1.5), w: kind === 'menu' ? mm(16) : w, width: Math.max(2, mm(0.3)), color: kind === 'menu' ? acc : look.rule }));
        return out;
      }

      var cur = null, warn = 0;
      /* Without a cover, the first page opens with a masthead. Returns its height. */
      function masthead(into) {
        if (v.cover !== false) return 0;
        var centre = kind === 'menu', al = centre ? 'center' : 'left', out = [];
        var t = env.text({ id: 'masthead-business', name: 'Business name', text: v.business, x: body.x, y: body.y, w: body.w, font: look.head, weight: look.hw, size: mm(small ? 10 : 13), min: mm(6), maxLines: 2, lineHeight: 1.05, align: al, color: ink, balance: true });
        out.push(t);
        var t2 = env.text({ id: 'masthead-title', name: 'Title', text: title, x: body.x, y: t.y + t.h + mm(2), w: body.w, font: look.body, weight: 700, size: mm(small ? 3.8 : 4.4), min: mm(3), maxLines: 1, uppercase: true, tracking: 0.12, align: al, color: accBg });
        out.push(t2);
        var yb = t2.y + t2.h;
        if (v.contact) { var t3 = env.text({ id: 'masthead-contact', name: 'Contact line', text: v.contact, x: body.x, y: yb + mm(2), w: body.w, font: look.body, weight: 400, size: mm(small ? 3 : 3.4), min: mm(2.4), maxLines: 2, align: al, color: muted }); out.push(t3); yb = t3.y + t3.h; }
        into.push.apply(into, out);
        return yb - body.y + mm(9);
      }
      if (kind === 'catalogue') {
        var withPhoto = v.slots !== false;
        var cols = small ? 2 : 3;
        var rowsPer = withPhoto ? (small ? 2 : 3) : (small ? 4 : 6);
        if (look.cols && withPhoto) { cols = small ? Math.min(2, look.cols) : look.cols; rowsPer = small ? Math.min(2, look.rows) : look.rows; }
        var cardNo = 0;
        var gap = mm(small ? 4 : 5), secH = mm(small ? 10 : 12);
        var cw = (body.w - gap * (cols - 1)) / cols;
        var ch = (body.h - 3 * secH - mm(6) - gap * (rowsPer - 1)) / rowsPer;
        cur = newPage();
        var y = masthead(cur);
        var card = function (r, x, y0) {
          var no = cardNo++;
          if (look.mode && look.mode !== 'boxed') return styledCard(r, x, y0, no, cw, ch, withPhoto);
          var out = [], pad = mm(small ? 2.6 : 3.2);
          var filled = look.card !== look.bg || style === 'warm';
          out.push(env.rect({ id: 'card', name: 'Card', x: x, y: y0, w: cw, h: ch, radius: mm(look.radius != null ? look.radius : style === 'bold' || style === 'ink' ? 0.8 : 2), fill: look.card, stroke: look.cardLine ? { width: style === 'bold' || style === 'sale' ? mm(0.5) : Math.max(2, mm(0.25)), color: look.cardLine } : null }));
          var iy = y0 + pad;
          if (withPhoto) {
            var phH = Math.round(Math.min(ch * 0.55, (cw - 2 * pad) * 0.8));
            out.push(env.photo({ id: 'product-photo', name: 'Photo · ' + (r.name || 'item'), src: r.src, x: x + pad, y: iy, w: cw - 2 * pad, h: phH, radius: mm(look.radius != null ? look.radius * 0.6 : style === 'bold' || style === 'ink' ? 0 : 1.2), label: r.photo ? 'Add ' + r.photo : 'Add a photo' }));
            iy += phH + pad * 0.9;
          }
          var tw = cw - 2 * pad;
          var bottom = y0 + ch - pad;
          var price = r.price ? env.text({ id: 'price', name: 'Price', text: r.price, x: x + pad, y: 0, w: tw * 0.6, font: look.pf || look.head, weight: look.pw || look.hw, italic: !!look.pi, size: mm((small ? 4.4 : 5) * (look.priceBig ? 1.2 : 1)), min: mm(3), maxLines: 1, color: accCard }) : null;
          var code = r.code ? env.text({ id: 'code', name: 'Code', text: r.code, x: x + pad + tw * 0.6, y: 0, w: tw * 0.4, font: look.body, weight: 400, size: mm(2.9), min: mm(2.2), maxLines: 1, align: 'right', color: C.ensure(look.muted, look.card, 4.5) }) : null;
          var lineH = Math.max(price ? price.h : 0, code ? code.h : 0);
          if (price) { price.y = bottom - price.h; out.push(price); }
          if (code) { code.y = price ? price.y + (price.h - code.h) / 2 : bottom - code.h; out.push(code); }
          var textBottom = bottom - lineH - mm(1.2);
          var name = env.text({ id: 'name', name: 'Name', text: r.name || ' ', x: x + pad, y: iy, w: tw, h: Math.max(mm(4), textBottom - iy), font: look.nf || look.body, weight: look.nw || 700, uppercase: !!look.nu, tracking: look.nt || 0, size: mm((small ? 4 : 4.4) * (look.nsz || 1)), min: mm(2.6), maxLines: 2, lineHeight: 1.15, color: ink });
          out.push(name);
          var room = textBottom - (name.y + name.h + mm(0.8));
          if (r.description && room > mm(3)) out.push(env.text({ id: 'description', name: 'Description', text: r.description, x: x + pad, y: name.y + name.h + mm(0.8), w: tw, h: room, font: look.body, weight: 400, size: mm(small ? 3.1 : 3.3), min: mm(2.2), maxLines: withPhoto ? 3 : 4, lineHeight: 1.25, color: C.ensure(look.muted, look.card, 4.5) }));
          return out;
        };
        groups.forEach(function (g) {
          var col = 0;
          if (g.name) {
            if (y > 0 && y + secH + ch > body.h + 1) { cur = newPage(); y = 0; }
            cur.push.apply(cur, shift(sectionHead(g.name, body.w), body.x, body.y + y));
            y += secH;
          }
          g.rows.forEach(function (r) {
            if (col === 0 && y + ch > body.h + 1) { cur = newPage(); y = 0; }
            cur.push.apply(cur, card(r, body.x + col * (cw + gap), body.y + y));
            col++;
            if (col === cols) { col = 0; y += ch + gap; }
          });
          if (col) y += ch + gap;
          y += mm(2);
        });
      } else {
        /* Price list and menu: blocks flowing down columns. */
        var ncol = kind === 'menu' && !small ? 2 : 1;
        var cgap = mm(10), colW = (body.w - cgap * (ncol - 1)) / ncol;
        var colIdx = 0;
        cur = newPage();
        var pageTop = masthead(cur), yy = pageTop;
        var showCode = kind === 'pricelist' && rows.some(function (r) { return r.code; });
        var zebra = 0;
        var item = function (r) {
          var out = [];
          var codeW = showCode ? mm(small ? 18 : 24) : 0;
          var priceW = Math.min(colW * 0.3, mm(34));
          var nameX = codeW ? codeW + mm(2) : 0;
          var nameW = colW - nameX - priceW - mm(4);
          var pad = kind === 'pricelist' ? mm(1.6) : mm(1.2);
          var nm = env.text({ id: 'name', name: 'Name', text: r.name || ' ', x: nameX + (kind === 'pricelist' ? mm(2) : 0), y: pad, w: nameW - (kind === 'pricelist' ? mm(2) : 0), font: kind === 'menu' ? look.head : look.body, weight: kind === 'menu' ? look.hw : 700, size: mm(kind === 'menu' ? (small ? 4.6 : 5) : (small ? 3.8 : 4)), min: mm(kind === 'menu' ? (small ? 3.9 : 4.2) : 3.2), maxLines: 3, lineHeight: 1.15, color: ink });
          out.push(nm);
          var pr = r.price ? env.text({ id: 'price', name: 'Price', text: r.price, x: colW - priceW - (kind === 'pricelist' ? mm(2) : 0), y: pad, w: priceW, font: kind === 'menu' ? look.head : look.body, weight: 700, size: mm(kind === 'menu' ? (small ? 4.6 : 5) : (small ? 3.8 : 4)), min: mm(2.6), maxLines: 1, align: 'right', color: kind === 'menu' ? accBg : ink }) : null;
          if (pr) out.push(pr);
          if (codeW && r.code) out.push(env.text({ id: 'code', name: 'Code', text: r.code, x: mm(2), y: pad + (nm.size - mm(3)) * 0.4, w: codeW - mm(2), font: 'IBM Plex Mono', weight: 400, size: mm(3), min: mm(2.2), maxLines: 1, color: muted }));
          if (kind === 'menu' && pr) {
            /* Dotted leader from the end of the name's last line to the price. */
            var fl = env.fit({ text: r.name || ' ', font: nm.font, weight: nm.weight, size: nm.size, min: nm.size, lineHeight: nm.lineHeight, w: nm.w });
            var lastW = env.fit({ text: fl.lines[fl.lines.length - 1] || ' ', font: nm.font, weight: nm.weight, size: nm.size, min: nm.size, w: 100000 }).textWidth;
            var lx = nm.x + lastW + mm(2), rx = colW - env.fit({ text: r.price, font: pr.font, weight: pr.weight, size: pr.size, min: pr.size, w: 100000 }).textWidth - mm(2);
            if (rx - lx > mm(6)) out.push(env.svg({ id: 'leader', name: 'Dotted leader', x: lx, y: nm.y + nm.h - nm.size * 0.62, w: rx - lx, h: mm(1.6), markup: leaderSvg(rx - lx, mm(1.6), C.mix(muted, look.bg, 0.2), mm(0.32)) }));
          }
          var y2 = Math.max(nm.y + nm.h, pr ? pr.y + pr.h : 0);
          if (r.description) {
            var d = env.text({ id: 'description', name: 'Description', text: r.description, x: nm.x, y: y2 + mm(0.4), w: kind === 'menu' ? colW - mm(12) : nameW, font: look.body, italic: kind === 'menu' && (style === 'warm' || style === 'dark'), weight: 400, size: mm(small ? 3 : 3.3), min: mm(2.2), maxLines: 3, lineHeight: 1.25, color: muted });
            out.push(d);
            y2 = d.y + d.h;
          }
          var h = y2 + pad + (kind === 'menu' ? mm(2.6) : 0);
          if (kind === 'pricelist') {
            if (look.zebra && style !== 'bold' && style !== 'ink' ? (zebra++ % 2 === 0) : false) out.unshift(env.rect({ id: 'zebra', name: 'Row shade', x: 0, y: 0, w: colW, h: h, fill: look.zebra }));
            else if (!look.zebra || style === 'bold' || style === 'ink') out.push(env.line({ id: 'row-rule', name: 'Row rule', x: 0, y: h - 1, w: colW, width: Math.max(2, mm(0.2)), color: look.rule }));
          }
          return { layers: out, h: h };
        };
        var place = function (blk, keep) {
          if (yy > pageTop && yy + blk.h + (keep || 0) > body.h + 1) {
            colIdx++; yy = pageTop;
            if (colIdx >= ncol) { cur = newPage(); colIdx = 0; pageTop = 0; yy = 0; }
          }
          cur.push.apply(cur, shift(blk.layers, body.x + colIdx * (colW + cgap), body.y + yy));
          yy += blk.h;
        };
        groups.forEach(function (g, gi2) {
          if (g.name) {
            var sh = sectionHead(g.name, colW);
            var shH = bottomOf(sh) + mm(kind === 'menu' ? 4 : 3);
            if (yy > pageTop) yy += mm(kind === 'menu' ? 6 : 4);
            zebra = 0;
            place({ layers: sh, h: shH }, mm(12));
          }
          g.rows.forEach(function (r) { place(item(r)); });
        });
      }

      /* Page cap: the project holds 50 pages. */
      var room = 50 - pages.length;
      if (pageLayers.length > room) { warn = pageLayers.length - room; pageLayers = pageLayers.slice(0, room); env.warn('pages', 'Only the first ' + room + ' pages fit; ' + warn + ' more were left out.'); }
      var total = pageLayers.length;
      pageLayers.forEach(function (ls, i) {
        var pg = env.page(look.bg);
        var hd = [];
        if (look.lux) {
          var third = (W - 2 * M) / 3, hy = M + mm(0.6);
          if (!(i === 0 && v.cover === false)) {
            hd.push(env.text({ id: 'running-title', name: 'Title', text: title, x: M, y: hy, w: third, font: look.body, weight: 500, size: mm(2.6), min: mm(2), maxLines: 1, uppercase: true, tracking: 0.24, color: muted }));
            hd.push(env.text({ id: 'running-business', name: 'Business name', text: v.business, x: M + third * 0.5, y: M - mm(0.4), w: third * 2, font: look.head, weight: look.hw, size: mm(small ? 4 : 4.6), min: mm(2.8), maxLines: 1, uppercase: true, tracking: 0.16, align: 'center', color: ink }));
            hd.push(env.text({ id: 'page-number', name: 'Page number', text: (i + 1) + ' / ' + total, x: W - M - third * 0.5, y: hy, w: third * 0.5, font: look.body, weight: 500, size: mm(2.6), min: mm(2), maxLines: 1, align: 'right', tracking: 0.12, color: muted }));
            hd.push(env.line({ id: 'head-rule', name: 'Rule', x: M, y: M + headH - mm(4), w: W - 2 * M, width: Math.max(1.5, mm(0.2)), color: look.rule }));
          } else hd.push(env.text({ id: 'page-number', name: 'Page number', text: (i + 1) + ' / ' + total, x: W - M - mm(30), y: H - M - mm(4), w: mm(30), font: look.body, weight: 500, size: mm(2.6), min: mm(2), maxLines: 1, align: 'right', color: muted }));
          if (v.contact) hd.push(env.text({ id: 'running-contact', name: 'Contact line', text: v.contact, x: M + mm(32), y: H - M - mm(4), w: W - 2 * M - mm(64), font: look.body, weight: 400, size: mm(2.6), min: mm(2), maxLines: 1, align: 'center', tracking: 0.08, color: muted }));
          pg.layers = hd.concat(ls);
          pages.push(pg);
          return;
        }
        if (!(i === 0 && v.cover === false)) hd.push(env.text({ id: 'running-business', name: 'Business name', text: v.business, x: M, y: M, w: (W - 2 * M) * 0.55, font: look.head, weight: look.hw, size: mm(small ? 4 : 4.6), min: mm(2.8), maxLines: 1, color: ink }));
        if (!(i === 0 && v.cover === false)) hd.push(env.text({ id: 'running-title', name: 'Title', text: title, x: M + (W - 2 * M) * 0.55, y: M + mm(0.6), w: (W - 2 * M) * 0.45, font: look.body, weight: 700, size: mm(small ? 3 : 3.3), min: mm(2.4), maxLines: 1, align: 'right', uppercase: true, tracking: 0.1, color: muted }));
        if (!(i === 0 && v.cover === false)) hd.push(env.line({ id: 'head-rule', name: 'Rule', x: M, y: M + headH - mm(4), w: W - 2 * M, width: style === 'bold' ? mm(0.8) : Math.max(2, mm(0.3)), color: style === 'bold' ? ink : look.rule }));
        var fy = H - M - mm(4);
        if (v.contact) hd.push(env.text({ id: 'running-contact', name: 'Contact line', text: v.contact, x: M, y: fy, w: (W - 2 * M) * 0.78, font: look.body, weight: 400, size: mm(2.9), min: mm(2.2), maxLines: 1, color: muted }));
        hd.push(env.text({ id: 'page-number', name: 'Page number', text: (i + 1) + ' / ' + total, x: W - M - mm(30), y: fy, w: mm(30), font: look.body, weight: 700, size: mm(2.9), min: mm(2.2), maxLines: 1, align: 'right', color: muted }));
        pg.layers = hd.concat(ls);
        pages.push(pg);
      });
      return { name: title + ' — ' + v.business, pages: pages };
    }
  });
  LE.makers.catalogueMoney = money;
})();

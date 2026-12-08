/* JustEdit: everyday business documents for 14 countries (docs/DOCUMENTS.md). Part 1 of 3: LE.docs.
   Countries (currency, number and date style, tax scheme, registration ids, local-language labels), document types,
   exact integer money and tax maths, amounts in words (international, Indian lakh/crore, Chinese capitals),
   a requirements check per country, numbering, and the on-device store. No DOM, no network.
   A document maker, not accounting or payroll software: it never files, signs or registers anything. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  if (LE.docs && LE.docs.version) return;

  function own(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function str(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max || 500); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function isBad(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }

  /* =====================================================================
     Integer maths. Money is in minor units (cents, paise; yen has none). Quantities are thousandths.
     Rates are thousandths of a percent (18 % = 18000, 9.975 % = 9975). Every division rounds once, by mode:
     'half' (half away from zero, the default), 'down' (towards zero: Japan's common 切り捨て), 'up' (away from zero).
     ===================================================================== */

  function roundDiv(n, dv, mode) {
    var neg = n < 0;
    if (neg) n = -n;
    var q = Math.floor(n / dv), r = n - q * dv;
    if (mode === 'down') { /* keep q */ }
    else if (mode === 'up') { if (r > 0) q += 1; }
    else if (r * 2 >= dv) q += 1;
    return neg ? -q : q;
  }
  /* exact round(a × b / dv) for safe integers a, b and 0 < dv ≤ 1e7 (a × b held in base-1e7 limbs) */
  function mulDiv(a, b, dv, mode) {
    var neg = (a < 0) !== (b < 0);
    a = Math.abs(a); b = Math.abs(b);
    if (!a || !b) return 0;
    var B = 1e7;
    function limbs(n) { var out = []; while (n > 0) { out.push(n % B); n = Math.floor(n / B); } return out; }
    var x = limbs(a), y = limbs(b), p = [];
    for (var i = 0; i < x.length; i++) {
      var carry = 0;
      for (var j = 0; j < y.length || carry; j++) {
        var cur = (p[i + j] || 0) + x[i] * (y[j] || 0) + carry;
        p[i + j] = cur % B;
        carry = Math.floor(cur / B);
      }
    }
    var q = [], r = 0;
    for (var k = p.length - 1; k >= 0; k--) {
      var v = r * B + (p[k] || 0);
      q[k] = Math.floor(v / dv);
      r = v - q[k] * dv;
    }
    var res = 0;
    for (var m = q.length - 1; m >= 0; m--) {
      res = res * B + q[m];
      if (res > 9e15) throw new Error('Amount too large');
    }
    if (mode === 'down') { /* truncate */ }
    else if (mode === 'up') { if (r > 0) res += 1; }
    else if (r * 2 >= dv) res += 1;
    return neg ? -res : res;
  }
  /* largest-remainder split of `total` in proportion to `weights` (exact; parts add up to total) */
  function allocate(total, weights) {
    var sum = weights.reduce(function (a, b) { return a + Math.abs(b); }, 0);
    if (!sum || !total) return weights.map(function () { return 0; });
    var sign = total < 0 ? -1 : 1, t = Math.abs(total);
    var parts = weights.map(function (w) { var whole = mulDiv(t, Math.abs(w), sum, 'down'); return { whole: whole, rem: t * Math.abs(w) / sum - whole }; });
    var left = t - parts.reduce(function (a, p) { return a + p.whole; }, 0);
    var order = parts.map(function (p, i) { return { i: i, f: p.rem }; }).sort(function (a, b) { return b.f - a.f || a.i - b.i; });
    for (var k = 0; k < left; k++) parts[order[k % order.length].i].whole += 1;
    return parts.map(function (p) { return p.whole * sign; });
  }

  /* "1,234.50" / "1.234,50" / "1 234,50" → minor units. dec is the decimal separator of the country's style.
     Returns NaN when the text is not a number. */
  function parseAmount(text, decimals, dec) {
    decimals = decimals == null ? 2 : decimals;
    var s = String(text == null ? '' : text).trim().replace(/[   ' ]/g, '');
    if (!s) return 0;
    s = s.replace(/^[^\d\-−+(.,]+|[^\d)]+$/g, '');
    var neg = /^[\-−(]/.test(s);
    s = s.replace(/^[\-−+(]|\)$/g, '');
    if (dec === ',') s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    if (!/^\d*\.?\d*$/.test(s) || s === '.' || !s) return NaN;
    var parts = s.split('.');
    var whole = parts[0] || '0', frac = parts[1] || '';
    if (whole.length > 13) return NaN;
    /* more decimals than the currency has: round half away from zero */
    var keep = frac.slice(0, decimals), rest = frac.slice(decimals);
    while (keep.length < decimals) keep += '0';
    var n = Number(whole) * Math.pow(10, decimals) + (keep ? Number(keep) : 0);
    if (rest && Number(rest.charAt(0)) >= 5) n += 1;
    return neg ? -n : n;
  }
  /* fixed-point text → integer × 10^places, NaN when unclear */
  function parseFixed(text, places, dec) {
    var s = String(text == null ? '' : text).trim().replace(/[  \s%]/g, '');
    if (!s) return 0;
    if (dec === ',') s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    var neg = /^[\-−]/.test(s);
    s = s.replace(/^[\-−+]/, '');
    if (!/^\d*\.?\d*$/.test(s) || !s || s === '.') return NaN;
    var p = s.split('.'), w = p[0] || '0', f = (p[1] || '');
    if (w.length > 12) return NaN;
    var keep = f.slice(0, places); while (keep.length < places) keep += '0';
    var n = Number(w) * Math.pow(10, places) + (places ? Number(keep) : 0);
    if (f.length > places && Number(f.charAt(places)) >= 5) n += 1;
    return neg ? -n : n;
  }
  function parseQty(text, dec) { return parseFixed(text === '' || text == null ? '1' : text, 3, dec); }
  function parseRate(text, dec) { return parseFixed(text, 3, dec); }

  /* =====================================================================
     Number styles (CLDR conventions for each country's main locale)
     ===================================================================== */

  var NBSP = ' ';
  function groupDigits(digits, sep, indian) {
    if (digits.length <= 3) return digits;
    if (indian) {
      var last = digits.slice(-3), rest = digits.slice(0, -3), out = [];
      while (rest.length > 2) { out.unshift(rest.slice(-2)); rest = rest.slice(0, -2); }
      if (rest) out.unshift(rest);
      return out.join(sep) + sep + last;
    }
    var g = [];
    while (digits.length > 3) { g.unshift(digits.slice(-3)); digits = digits.slice(0, -3); }
    if (digits) g.unshift(digits);
    return g.join(sep);
  }
  /* minor units → "1,23,456.78" in a style { g, d, indian } */
  function formatNumber(minor, decimals, style) {
    style = style || { g: ',', d: '.' };
    var neg = minor < 0, n = Math.abs(Math.round(minor));
    var p = Math.pow(10, decimals);
    var whole = Math.floor(n / p), frac = n - whole * p;
    var s = groupDigits(String(whole), style.g, style.indian);
    if (decimals) s += style.d + pad(frac, decimals);
    return (neg ? '−' : '') + s;
  }
  function formatQty(milli, style) {
    style = style || { g: ',', d: '.' };
    var neg = milli < 0, n = Math.abs(milli);
    var w = Math.floor(n / 1000), f = n % 1000;
    var s = groupDigits(String(w), style.g, style.indian);
    if (f) s += style.d + pad(f, 3).replace(/0+$/, '');
    return (neg ? '−' : '') + s;
  }
  function formatRate(rm, style) {
    var d0 = (style && style.d) || '.';
    var w = Math.floor(Math.abs(rm) / 1000), f = Math.abs(rm) % 1000;
    return (rm < 0 ? '−' : '') + w + (f ? d0 + pad(f, 3).replace(/0+$/, '') : '') + '%';
  }

  /* =====================================================================
     Currencies. sym: the symbol at home; intl: the symbol abroad (so "$" in Canada, "CA$" elsewhere).
     ===================================================================== */

  var CURRENCIES = {
    USD: { sym: '$', intl: 'US$', dec: 2, name: 'US Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    INR: { sym: '₹', intl: '₹', dec: 2, name: 'Indian Rupee', major: ['Rupee', 'Rupees'], minor: ['Paisa', 'Paise'] },
    GBP: { sym: '£', intl: '£', dec: 2, name: 'Pound Sterling', major: ['Pound', 'Pounds'], minor: ['Penny', 'Pence'] },
    EUR: { sym: '€', intl: '€', dec: 2, name: 'Euro', major: ['Euro', 'Euros'], minor: ['Cent', 'Cents'] },
    CNY: { sym: '¥', intl: 'CN¥', dec: 2, name: 'Chinese Yuan', major: ['Yuan', 'Yuan'], minor: ['Fen', 'Fen'] },
    JPY: { sym: '¥', intl: 'JP¥', dec: 0, name: 'Japanese Yen', major: ['Yen', 'Yen'], minor: null },
    CAD: { sym: '$', intl: 'CA$', dec: 2, name: 'Canadian Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    AUD: { sym: '$', intl: 'A$', dec: 2, name: 'Australian Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    BRL: { sym: 'R$', intl: 'R$', dec: 2, name: 'Brazilian Real', major: ['Real', 'Reais'], minor: ['Centavo', 'Centavos'] },
    AED: { sym: 'AED', intl: 'AED', dec: 2, name: 'UAE Dirham', major: ['Dirham', 'Dirhams'], minor: ['Fils', 'Fils'] },
    SGD: { sym: '$', intl: 'S$', dec: 2, name: 'Singapore Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    ZAR: { sym: 'R', intl: 'R', dec: 2, name: 'South African Rand', major: ['Rand', 'Rand'], minor: ['Cent', 'Cents'] },
    CHF: { sym: 'CHF', intl: 'CHF', dec: 2, name: 'Swiss Franc', major: ['Franc', 'Francs'], minor: ['Centime', 'Centimes'] },
    HKD: { sym: 'HK$', intl: 'HK$', dec: 2, name: 'Hong Kong Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    NZD: { sym: 'NZ$', intl: 'NZ$', dec: 2, name: 'New Zealand Dollar', major: ['Dollar', 'Dollars'], minor: ['Cent', 'Cents'] },
    SAR: { sym: 'SAR', intl: 'SAR', dec: 2, name: 'Saudi Riyal', major: ['Riyal', 'Riyals'], minor: ['Halala', 'Halalas'] }
  };

  /* =====================================================================
     Countries. Rates are defaults the person can change; they are printed in docs/DOCUMENTS.md with sources and
     the date checked. `ids` are the seller's registration fields; `buyerId` the buyer's.
     ===================================================================== */

  var IN_STATES = [
    ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh', 'ut'], ['05', 'Uttarakhand'],
    ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
    ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
    ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
    ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu', 'ut'], ['27', 'Maharashtra'], ['29', 'Karnataka'],
    ['30', 'Goa'], ['31', 'Lakshadweep', 'ut'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
    ['35', 'Andaman and Nicobar Islands', 'ut'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh', 'ut'],
    ['97', 'Other Territory', 'ut'], ['96', 'Outside India (export)', 'x']
  ];
  var CA_PROVINCES = {
    AB: { name: 'Alberta', parts: [['GST', '5']] },
    BC: { name: 'British Columbia', parts: [['GST', '5'], ['PST', '7']] },
    MB: { name: 'Manitoba', parts: [['GST', '5'], ['RST', '7']] },
    NB: { name: 'New Brunswick', parts: [['HST', '15']] },
    NL: { name: 'Newfoundland and Labrador', parts: [['HST', '15']] },
    NS: { name: 'Nova Scotia', parts: [['HST', '14']] },
    NT: { name: 'Northwest Territories', parts: [['GST', '5']] },
    NU: { name: 'Nunavut', parts: [['GST', '5']] },
    ON: { name: 'Ontario', parts: [['HST', '13']] },
    PE: { name: 'Prince Edward Island', parts: [['HST', '15']] },
    QC: { name: 'Quebec', parts: [['GST', '5'], ['QST', '9.975']] },
    SK: { name: 'Saskatchewan', parts: [['GST', '5'], ['PST', '6']] },
    YT: { name: 'Yukon', parts: [['GST', '5']] }
  };

  var COUNTRIES = {
    US: { name: 'United States', locale: 'en-US', cur: 'USD', paper: 'Letter', date: 'MDY/', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'rate', label: 'Sales tax', short: 'Tax', rates: [], std: '', note: 'Sales tax depends on the state, county and city of the sale. Enter the combined rate that applies.' },
      ids: [['ein', 'EIN'], ['salesTaxId', 'Sales tax permit no.']], buyerId: 'Tax ID', taxInvoice: false, words: 'intl' },
    IN: { name: 'India', locale: 'en-IN', cur: 'INR', paper: 'A4', date: 'DMY/', num: { g: ',', d: '.', indian: true }, sym: 'before',
      tax: { scheme: 'gst-in', label: 'GST', rates: ['0', '0.25', '3', '5', '18', '40'], std: '18', round: 'half' },
      ids: [['gstin', 'GSTIN'], ['pan', 'PAN'], ['cin', 'CIN'], ['lut', 'LUT / bond no. (exports)']], buyerId: 'GSTIN', taxInvoice: 'Tax Invoice', words: 'indian', roundTotal: true },
    GB: { name: 'United Kingdom', locale: 'en-GB', cur: 'GBP', paper: 'A4', date: 'DMY/', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'rate', label: 'VAT', rates: ['20', '5', '0'], std: '20' },
      ids: [['vat', 'VAT reg. no.'], ['company', 'Company no.'], ['office', 'Registered office']], buyerId: 'VAT no.', taxInvoice: 'VAT invoice', words: 'intl', rc: true },
    CN: { name: 'China', locale: 'zh-CN', lang: 'zh', cur: 'CNY', paper: 'A4', date: 'YMD-', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'none', label: 'VAT', rates: ['13', '9', '6', '0'], std: '' },
      ids: [['uscc', 'Unified social credit code']], buyerId: 'Tax ID', taxInvoice: false, words: 'intl', cnUpper: true,
      notFor: 'This is a commercial document. It is not a fapiao (发票): in mainland China a VAT fapiao is issued only through the tax authority’s system.' },
    DE: { name: 'Germany', locale: 'de-DE', lang: 'de', cur: 'EUR', paper: 'A4', date: 'DMY.', num: { g: '.', d: ',' }, sym: 'after',
      tax: { scheme: 'rate', label: 'VAT', rates: ['19', '7', '0'], std: '19' },
      ids: [['vat', 'VAT ID (USt-IdNr.)'], ['taxNo', 'Tax no. (Steuernummer)'], ['register', 'Commercial register (HRB)'], ['director', 'Managing director']], buyerId: 'VAT ID', taxInvoice: 'Invoice', words: 'intl', rc: true, eu: true, small: '§ 19 UStG' },
    FR: { name: 'France', locale: 'fr-FR', lang: 'fr', cur: 'EUR', paper: 'A4', date: 'DMY/', num: { g: NBSP, d: ',' }, sym: 'after',
      tax: { scheme: 'rate', label: 'VAT', rates: ['20', '10', '5.5', '2.1', '0'], std: '20' },
      ids: [['vat', 'VAT no. (TVA intracom.)'], ['siret', 'SIRET'], ['rcs', 'RCS'], ['capital', 'Share capital'], ['legal', 'Legal form']], buyerId: 'VAT no.', taxInvoice: 'Invoice', words: 'intl', rc: true, eu: true, small: 'art. 293 B du CGI' },
    JP: { name: 'Japan', locale: 'ja-JP', lang: 'ja', cur: 'JPY', paper: 'A4', date: 'YMD/', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'rate', label: 'Consumption tax', rates: ['10', '8', '0'], std: '10', reduced: '8', round: 'down' },
      ids: [['jpReg', 'Registration no. (T + 13 digits)']], buyerId: '', taxInvoice: 'Qualified invoice', words: 'intl', honorific: true },
    CA: { name: 'Canada', locale: 'en-CA', cur: 'CAD', paper: 'Letter', date: 'YMD-', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'ca', label: 'GST/HST', rates: [], std: 'std' },
      ids: [['bn', 'GST/HST no. (BN + RT)'], ['qst', 'QST no.'], ['pst', 'PST no.']], buyerId: '', taxInvoice: 'Invoice', words: 'intl' },
    AU: { name: 'Australia', locale: 'en-AU', cur: 'AUD', paper: 'A4', date: 'DMY/', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'rate', label: 'GST', rates: ['10', '0'], std: '10' },
      ids: [['abn', 'ABN'], ['acn', 'ACN']], buyerId: 'ABN', taxInvoice: 'Tax invoice', words: 'intl' },
    BR: { name: 'Brazil', locale: 'pt-BR', lang: 'pt', cur: 'BRL', paper: 'A4', date: 'DMY/', num: { g: '.', d: ',' }, sym: 'before', symSpace: true,
      tax: { scheme: 'none', label: 'Tax', rates: [], std: '' },
      ids: [['cnpj', 'CNPJ'], ['ie', 'State registration (IE)']], buyerId: 'CNPJ / CPF', taxInvoice: false, words: 'intl',
      notFor: 'This is a commercial document. It is not a nota fiscal: an NF-e or NFS-e is issued only through SEFAZ or the city’s system.' },
    AE: { name: 'United Arab Emirates', locale: 'en-AE', cur: 'AED', paper: 'A4', date: 'DMY/', num: { g: ',', d: '.' }, sym: 'before', symSpace: true,
      tax: { scheme: 'rate', label: 'VAT', rates: ['5', '0'], std: '5' },
      ids: [['trn', 'TRN'], ['license', 'Trade licence no.']], buyerId: 'TRN', taxInvoice: 'Tax Invoice', words: 'intl', fx: true },
    SG: { name: 'Singapore', locale: 'en-SG', cur: 'SGD', paper: 'A4', date: 'DMY/', num: { g: ',', d: '.' }, sym: 'before',
      tax: { scheme: 'rate', label: 'GST', rates: ['9', '0'], std: '9' },
      ids: [['gstReg', 'GST reg. no.'], ['uen', 'UEN']], buyerId: '', taxInvoice: 'Tax invoice', words: 'intl', fx: true },
    NL: { name: 'Netherlands', locale: 'nl-NL', lang: 'nl', cur: 'EUR', paper: 'A4', date: 'DMY-', num: { g: '.', d: ',' }, sym: 'before', symSpace: true,
      tax: { scheme: 'rate', label: 'VAT', rates: ['21', '9', '0'], std: '21' },
      ids: [['vat', 'VAT ID (btw-id)'], ['kvk', 'KvK no.']], buyerId: 'VAT ID', taxInvoice: 'Invoice', words: 'intl', rc: true, eu: true, small: 'KOR' },
    ZA: { name: 'South Africa', locale: 'en-ZA', cur: 'ZAR', paper: 'A4', date: 'YMD/', num: { g: NBSP, d: ',' }, sym: 'before', symSpace: true,
      tax: { scheme: 'rate', label: 'VAT', rates: ['15', '0'], std: '15' },
      ids: [['vat', 'VAT no.'], ['reg', 'Company reg. no.']], buyerId: 'VAT no.', taxInvoice: 'Tax invoice', words: 'intl' }
  };
  var COUNTRY_ORDER = ['US', 'IN', 'GB', 'CN', 'DE', 'FR', 'JP', 'CA', 'AU', 'BR', 'AE', 'SG', 'NL', 'ZA'];

  /* The language of the country's labels (for the bilingual option) */
  var LANGS = { zh: 'Chinese', ja: 'Japanese', de: 'German', fr: 'French', nl: 'Dutch', pt: 'Portuguese' };

  /* browser locale → a country (auto-suggest) */
  function suggestCountry(langs) {
    langs = langs || (global.navigator ? (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) : []) || [];
    var byRegion = { US: 'US', IN: 'IN', GB: 'GB', UK: 'GB', CN: 'CN', DE: 'DE', AT: 'DE', FR: 'FR', BE: 'FR', JP: 'JP', CA: 'CA', AU: 'AU', NZ: 'AU', BR: 'BR', AE: 'AE', SG: 'SG', NL: 'NL', ZA: 'ZA' };
    var byLang = { hi: 'IN', bn: 'IN', ta: 'IN', te: 'IN', mr: 'IN', gu: 'IN', kn: 'IN', ml: 'IN', zh: 'CN', ja: 'JP', de: 'DE', fr: 'FR', nl: 'NL', pt: 'BR', ar: 'AE', af: 'ZA' };
    for (var i = 0; i < langs.length; i++) {
      var m = /^([a-z]{2,3})(?:[-_](?:[A-Za-z]{4}[-_])?([A-Za-z]{2}))?/.exec(String(langs[i] || ''));
      if (!m) continue;
      if (m[2] && byRegion[m[2].toUpperCase()]) return byRegion[m[2].toUpperCase()];
      if (byLang[m[1].toLowerCase()]) return byLang[m[1].toLowerCase()];
    }
    return 'US';
  }

  /* =====================================================================
     Document types
     ===================================================================== */

  var KINDS = {
    invoice: { title: 'Invoice', group: 'Sell', items: 'sale', prefix: 'INV-{YYYY}-{####}', due: true, blurb: 'Bill a client for work or goods.' },
    'tax-invoice': { title: 'Tax invoice', group: 'Sell', items: 'sale', prefix: 'INV-{YYYY}-{####}', due: true, tax: true, blurb: 'With the fields the tax rules expect.' },
    quote: { title: 'Quotation', group: 'Sell', items: 'sale', prefix: 'QUO-{YYYY}-{####}', valid: true, blurb: 'A price before the work starts, with a place to accept.' },
    estimate: { title: 'Estimate', group: 'Sell', items: 'sale', prefix: 'EST-{YYYY}-{####}', valid: true, blurb: 'A best guess at the cost, clearly not binding.' },
    proforma: { title: 'Proforma invoice', group: 'Sell', items: 'sale', prefix: 'PRO-{YYYY}-{####}', valid: true, blurb: 'A preview invoice for advance payment or customs.' },
    receipt: { title: 'Receipt', group: 'Sell', items: 'sale', prefix: 'REC-{YYYY}-{####}', paidAll: true, blurb: 'Proof that a payment was received.' },
    'credit-note': { title: 'Credit note', group: 'Sell', items: 'sale', prefix: 'CN-{YYYY}-{####}', original: true, blurb: 'Reduce or cancel an invoice already sent.' },
    'purchase-order': { title: 'Purchase order', group: 'Buy', items: 'sale', prefix: 'PO-{YYYY}-{####}', delivery: true, blurb: 'Order goods or services from a supplier.' },
    'delivery-note': { title: 'Delivery note', group: 'Ship', items: 'delivery', prefix: 'DN-{YYYY}-{####}', blurb: 'What was delivered, signed for on arrival.' },
    'packing-list': { title: 'Packing list', group: 'Ship', items: 'packing', prefix: 'PL-{YYYY}-{####}', blurb: 'Packages, weights and sizes for a shipment.' },
    statement: { title: 'Statement of account', group: 'Accounts', items: 'statement', prefix: 'ST-{YYYY}-{####}', blurb: 'Invoices, payments and the balance owed.' },
    'rent-receipt': { title: 'Rent receipt', group: 'Home', items: 'none', prefix: 'RR-{YYYY}-{##}', countries: ['IN'], blurb: 'Monthly receipts for an HRA claim, one page a month.' },
    payslip: { title: 'Payslip', group: 'People', items: 'payslip', prefix: 'PS-{YYYY}{MM}-{###}', blurb: 'Earnings, deductions and net pay for a period.' },
    'expense-report': { title: 'Expense report', group: 'People', items: 'expense', prefix: 'EXP-{YYYY}-{###}', blurb: 'Claim back what you spent, with totals by category.' },
    timesheet: { title: 'Timesheet', group: 'People', items: 'time', prefix: 'TS-{YYYY}-{###}', blurb: 'Hours worked by day and task, ready to approve.' },
    letter: { title: 'Business letter', group: 'Write', items: 'none', prefix: 'REF-{YYYY}-{###}', blurb: 'A letter on your letterhead.' }
  };
  var KIND_ORDER = ['tax-invoice', 'invoice', 'quote', 'estimate', 'proforma', 'receipt', 'credit-note', 'purchase-order', 'delivery-note', 'packing-list', 'statement', 'rent-receipt', 'payslip', 'expense-report', 'timesheet', 'letter'];

  function kindsFor(code) {
    var c = COUNTRIES[code] || COUNTRIES.US;
    return KIND_ORDER.filter(function (k) {
      var K = KINDS[k];
      if (k === 'tax-invoice' && !c.taxInvoice) return false;
      if (K.countries && K.countries.indexOf(code) < 0) return false;
      return true;
    });
  }
  /* The English title of a kind in a country (India's delivery note is a delivery challan, and so on). */
  function kindTitle(kind, code) {
    var c = COUNTRIES[code] || {};
    if (kind === 'tax-invoice') return c.taxInvoice || 'Tax invoice';
    if (kind === 'invoice' && (code === 'CN' || code === 'BR')) return 'Commercial invoice';
    if (kind === 'delivery-note' && code === 'IN') return 'Delivery challan';
    if (kind === 'payslip' && code === 'IN') return 'Salary slip';
    if (kind === 'purchase-order' && code === 'JP') return 'Purchase order';
    return (KINDS[kind] || KINDS.invoice).title;
  }

  /* =====================================================================
     Labels: English, and the country's language for the bilingual option.
     ===================================================================== */

  var EN = {
    from: 'From', billTo: 'Bill to', shipTo: 'Ship to', preparedFor: 'Prepared for', receivedFrom: 'Received from', creditTo: 'Credit to',
    vendor: 'Vendor', buyer: 'Buyer', deliverTo: 'Deliver to', consignor: 'Consignor', consignee: 'Consignee', shipper: 'Shipper', customer: 'Customer',
    number: 'No.', date: 'Date', issueDate: 'Date of issue', dueDate: 'Due date', supplyDate: 'Date of supply', taxPoint: 'Tax point',
    validUntil: 'Valid until', reference: 'Reference', poNumber: 'Your order no.', terms: 'Terms', placeOfSupply: 'Place of supply',
    reverseCharge: 'Reverse charge', deliveryDate: 'Delivery date', original: 'Original invoice', reason: 'Reason',
    description: 'Description', code: 'HSN/SAC', sku: 'Item code', qty: 'Qty', unit: 'Unit', unitPrice: 'Unit price', discount: 'Discount',
    taxRate: 'Rate', tax: 'Tax', amount: 'Amount', taxable: 'Taxable value', subtotal: 'Subtotal', shipping: 'Shipping', net: 'Net',
    total: 'Total', totalDue: 'Total due', amountPaid: 'Amount paid', balanceDue: 'Balance due', received: 'Amount received', roundOff: 'Round off',
    inWords: 'Amount in words', notes: 'Notes', termsText: 'Terms and conditions', payment: 'Payment details', bank: 'Bank details',
    signatory: 'Authorised signatory', forCompany: 'For', page: 'Page', of: 'of', continued: 'continued', taxSummary: 'Tax summary',
    packages: 'Packages', netWeight: 'Net kg', grossWeight: 'Gross kg', dims: 'Dimensions (cm)', hs: 'HS code', marks: 'Marks / no.',
    totalPackages: 'Total packages', volume: 'Volume', opening: 'Opening balance', closing: 'Closing balance', debit: 'Invoiced', credit: 'Paid',
    balance: 'Balance', ageing: 'Ageing', current: 'Current', earnings: 'Earnings', deductions: 'Deductions', grossPay: 'Gross pay',
    totalDeductions: 'Total deductions', netPay: 'Net pay', payPeriod: 'Pay period', payDate: 'Pay date', employee: 'Employee', employer: 'Employer',
    employeeId: 'Employee ID', designation: 'Designation', department: 'Department', ytd: 'Year to date', hours: 'Hours', rate: 'Rate',
    totalHours: 'Total hours', category: 'Category', advance: 'Less advance', reimburse: 'To reimburse', approvedBy: 'Approved by', submittedBy: 'Submitted by',
    acceptance: 'Accepted by', signature: 'Signature', name: 'Name', period: 'Period', project: 'Project / task', worker: 'Worker', client: 'Client',
    paymentMode: 'Payment mode', receiptFor: 'Payment for', tenant: 'Tenant', landlord: 'Landlord', property: 'Property',
    receivedBy: 'Received by', carrier: 'Carrier', copy: 'Copy', reg: 'Reg. no.', exRate: 'Exchange rate', inLocal: 'in', perRate: 'Taxable at',
    reduced: 'Reduced rate', subject: 'Subject', enclosures: 'Enclosures', yourRef: 'Your ref.', ourRef: 'Our ref.'
  };
  /* Local labels. Only what a printed document shows; English fills any gap. */
  var LOCAL = {
    de: { from: 'Absender', billTo: 'Rechnung an', shipTo: 'Lieferadresse', preparedFor: 'Angebot für', receivedFrom: 'Erhalten von', creditTo: 'Gutschrift für', vendor: 'Lieferant', buyer: 'Käufer', deliverTo: 'Lieferung an', shipper: 'Versender', consignee: 'Empfänger', customer: 'Kunde',
      number: 'Nr.', date: 'Datum', issueDate: 'Rechnungsdatum', dueDate: 'Fällig am', supplyDate: 'Leistungsdatum', validUntil: 'Gültig bis', reference: 'Referenz', poNumber: 'Ihre Bestellnr.', terms: 'Zahlungsziel', reverseCharge: 'Steuerschuldnerschaft des Leistungsempfängers', deliveryDate: 'Liefertermin', original: 'Ursprüngliche Rechnung', reason: 'Grund',
      description: 'Bezeichnung', sku: 'Art.-Nr.', qty: 'Menge', unit: 'Einheit', unitPrice: 'Einzelpreis', discount: 'Rabatt', taxRate: 'USt.', tax: 'USt.', amount: 'Betrag', taxable: 'Nettobetrag', subtotal: 'Zwischensumme', shipping: 'Versand', net: 'Netto',
      total: 'Gesamtbetrag', totalDue: 'Zu zahlen', amountPaid: 'Bezahlt', balanceDue: 'Offener Betrag', received: 'Erhaltener Betrag', inWords: 'Betrag in Worten', notes: 'Anmerkungen', termsText: 'Bedingungen', payment: 'Zahlung', bank: 'Bankverbindung',
      signatory: 'Unterschrift', page: 'Seite', of: 'von', continued: 'Fortsetzung', taxSummary: 'Steuerübersicht', packages: 'Pakete', netWeight: 'Netto kg', grossWeight: 'Brutto kg', dims: 'Maße (cm)', hs: 'Zolltarifnr.', marks: 'Markierung', totalPackages: 'Pakete gesamt', volume: 'Volumen',
      opening: 'Anfangssaldo', closing: 'Endsaldo', debit: 'Rechnung', credit: 'Zahlung', balance: 'Saldo', ageing: 'Fälligkeit', current: 'Aktuell', earnings: 'Bezüge', deductions: 'Abzüge', grossPay: 'Brutto', totalDeductions: 'Abzüge gesamt', netPay: 'Auszahlung', payPeriod: 'Abrechnungszeitraum', payDate: 'Auszahlungsdatum',
      employee: 'Mitarbeiter', employer: 'Arbeitgeber', employeeId: 'Personalnr.', designation: 'Position', department: 'Abteilung', ytd: 'Kumuliert', hours: 'Stunden', rate: 'Satz', totalHours: 'Stunden gesamt', category: 'Kategorie', advance: 'Abzgl. Vorschuss', reimburse: 'Erstattungsbetrag',
      approvedBy: 'Genehmigt von', submittedBy: 'Eingereicht von', acceptance: 'Angenommen von', signature: 'Unterschrift', name: 'Name', period: 'Zeitraum', project: 'Projekt / Tätigkeit', worker: 'Mitarbeiter', client: 'Kunde', paymentMode: 'Zahlungsart', receiptFor: 'Zahlung für', receivedBy: 'Empfangen von', carrier: 'Spediteur', reg: 'Reg.-Nr.', exRate: 'Wechselkurs', perRate: 'Netto zu', subject: 'Betreff', enclosures: 'Anlagen', yourRef: 'Ihr Zeichen', ourRef: 'Unser Zeichen' },
    fr: { from: 'Émetteur', billTo: 'Facturé à', shipTo: 'Livré à', preparedFor: 'Devis pour', receivedFrom: 'Reçu de', creditTo: 'Avoir pour', vendor: 'Fournisseur', buyer: 'Acheteur', deliverTo: 'Livrer à', shipper: 'Expéditeur', consignee: 'Destinataire', customer: 'Client',
      number: 'N°', date: 'Date', issueDate: 'Date d’émission', dueDate: 'Échéance', supplyDate: 'Date de la prestation', validUntil: 'Valable jusqu’au', reference: 'Référence', poNumber: 'Votre commande n°', terms: 'Conditions de paiement', reverseCharge: 'Autoliquidation', deliveryDate: 'Date de livraison', original: 'Facture d’origine', reason: 'Motif',
      description: 'Désignation', sku: 'Réf.', qty: 'Qté', unit: 'Unité', unitPrice: 'Prix unitaire HT', discount: 'Remise', taxRate: 'TVA', tax: 'TVA', amount: 'Montant HT', taxable: 'Total HT', subtotal: 'Sous-total HT', shipping: 'Frais de port', net: 'HT',
      total: 'Total TTC', totalDue: 'Net à payer', amountPaid: 'Déjà payé', balanceDue: 'Reste à payer', received: 'Montant reçu', inWords: 'Montant en lettres', notes: 'Remarques', termsText: 'Conditions', payment: 'Règlement', bank: 'Coordonnées bancaires',
      signatory: 'Signature', page: 'Page', of: 'sur', continued: 'suite', taxSummary: 'Récapitulatif TVA', packages: 'Colis', netWeight: 'Poids net kg', grossWeight: 'Poids brut kg', dims: 'Dimensions (cm)', hs: 'Code SH', marks: 'Marques', totalPackages: 'Total colis', volume: 'Volume',
      opening: 'Solde initial', closing: 'Solde final', debit: 'Facturé', credit: 'Réglé', balance: 'Solde', ageing: 'Ancienneté', current: 'Non échu', earnings: 'Rémunération', deductions: 'Retenues', grossPay: 'Salaire brut', totalDeductions: 'Total retenues', netPay: 'Net à payer', payPeriod: 'Période', payDate: 'Date de paiement',
      employee: 'Salarié', employer: 'Employeur', employeeId: 'Matricule', designation: 'Emploi', department: 'Service', ytd: 'Cumul annuel', hours: 'Heures', rate: 'Taux', totalHours: 'Total heures', category: 'Catégorie', advance: 'Avance déduite', reimburse: 'À rembourser',
      approvedBy: 'Approuvé par', submittedBy: 'Soumis par', acceptance: 'Bon pour accord', signature: 'Signature', name: 'Nom', period: 'Période', project: 'Projet / tâche', worker: 'Intervenant', client: 'Client', paymentMode: 'Mode de paiement', receiptFor: 'Paiement de', receivedBy: 'Reçu par', carrier: 'Transporteur', reg: 'N° d’immatriculation', exRate: 'Taux de change', perRate: 'Base HT à', subject: 'Objet', enclosures: 'Pièces jointes', yourRef: 'Vos réf.', ourRef: 'Nos réf.' },
    nl: { from: 'Van', billTo: 'Factuur aan', shipTo: 'Afleveradres', preparedFor: 'Offerte voor', receivedFrom: 'Ontvangen van', creditTo: 'Creditnota voor', vendor: 'Leverancier', buyer: 'Koper', deliverTo: 'Leveren aan', shipper: 'Verzender', consignee: 'Ontvanger', customer: 'Klant',
      number: 'Nr.', date: 'Datum', issueDate: 'Factuurdatum', dueDate: 'Vervaldatum', supplyDate: 'Leveringsdatum', validUntil: 'Geldig tot', reference: 'Referentie', poNumber: 'Uw ordernr.', terms: 'Betalingstermijn', reverseCharge: 'Btw verlegd', deliveryDate: 'Leverdatum', original: 'Oorspronkelijke factuur', reason: 'Reden',
      description: 'Omschrijving', sku: 'Art.nr.', qty: 'Aantal', unit: 'Eenheid', unitPrice: 'Prijs', discount: 'Korting', taxRate: 'Btw', tax: 'Btw', amount: 'Bedrag', taxable: 'Totaal excl. btw', subtotal: 'Subtotaal', shipping: 'Verzendkosten', net: 'Excl.',
      total: 'Totaal incl. btw', totalDue: 'Te betalen', amountPaid: 'Betaald', balanceDue: 'Openstaand', received: 'Ontvangen bedrag', inWords: 'Bedrag in woorden', notes: 'Opmerkingen', termsText: 'Voorwaarden', payment: 'Betaling', bank: 'Bankgegevens',
      signatory: 'Handtekening', page: 'Pagina', of: 'van', continued: 'vervolg', taxSummary: 'Btw-overzicht', packages: 'Colli', netWeight: 'Netto kg', grossWeight: 'Bruto kg', dims: 'Afmetingen (cm)', hs: 'GN-code', marks: 'Merken', totalPackages: 'Totaal colli', volume: 'Volume',
      opening: 'Beginsaldo', closing: 'Eindsaldo', debit: 'Gefactureerd', credit: 'Betaald', balance: 'Saldo', ageing: 'Ouderdom', current: 'Lopend', earnings: 'Inkomsten', deductions: 'Inhoudingen', grossPay: 'Brutoloon', totalDeductions: 'Totaal inhoudingen', netPay: 'Nettoloon', payPeriod: 'Periode', payDate: 'Betaaldatum',
      employee: 'Werknemer', employer: 'Werkgever', employeeId: 'Personeelsnr.', designation: 'Functie', department: 'Afdeling', ytd: 'Cumulatief', hours: 'Uren', rate: 'Tarief', totalHours: 'Totaal uren', category: 'Categorie', advance: 'Min voorschot', reimburse: 'Te vergoeden',
      approvedBy: 'Goedgekeurd door', submittedBy: 'Ingediend door', acceptance: 'Akkoord', signature: 'Handtekening', name: 'Naam', period: 'Periode', project: 'Project / taak', worker: 'Medewerker', client: 'Klant', paymentMode: 'Betaalwijze', receiptFor: 'Betaling voor', receivedBy: 'Ontvangen door', carrier: 'Vervoerder', reg: 'Reg.nr.', exRate: 'Wisselkoers', perRate: 'Grondslag', subject: 'Onderwerp', enclosures: 'Bijlagen', yourRef: 'Uw kenmerk', ourRef: 'Ons kenmerk' },
    pt: { from: 'Emitente', billTo: 'Cliente', shipTo: 'Entregar em', preparedFor: 'Preparado para', receivedFrom: 'Recebemos de', creditTo: 'Crédito para', vendor: 'Fornecedor', buyer: 'Comprador', deliverTo: 'Entregar a', shipper: 'Exportador', consignee: 'Destinatário', customer: 'Cliente',
      number: 'Nº', date: 'Data', issueDate: 'Data de emissão', dueDate: 'Vencimento', supplyDate: 'Data do serviço', validUntil: 'Válido até', reference: 'Referência', poNumber: 'Seu pedido nº', terms: 'Condições', deliveryDate: 'Data de entrega', original: 'Fatura original', reason: 'Motivo',
      description: 'Descrição', sku: 'Código', qty: 'Qtd.', unit: 'Unid.', unitPrice: 'Preço unit.', discount: 'Desconto', taxRate: 'Alíq.', tax: 'Imposto', amount: 'Valor', taxable: 'Base', subtotal: 'Subtotal', shipping: 'Frete', net: 'Líquido',
      total: 'Total', totalDue: 'Total a pagar', amountPaid: 'Valor pago', balanceDue: 'Saldo devedor', received: 'Valor recebido', inWords: 'Valor por extenso', notes: 'Observações', termsText: 'Condições gerais', payment: 'Pagamento', bank: 'Dados bancários',
      signatory: 'Assinatura', page: 'Página', of: 'de', continued: 'continuação', taxSummary: 'Resumo de impostos', packages: 'Volumes', netWeight: 'Peso líq. kg', grossWeight: 'Peso bruto kg', dims: 'Dimensões (cm)', hs: 'NCM', marks: 'Marcas', totalPackages: 'Total de volumes', volume: 'Volume',
      opening: 'Saldo inicial', closing: 'Saldo final', debit: 'Faturado', credit: 'Pago', balance: 'Saldo', ageing: 'Vencimentos', current: 'A vencer', earnings: 'Vencimentos', deductions: 'Descontos', grossPay: 'Total bruto', totalDeductions: 'Total de descontos', netPay: 'Líquido a receber', payPeriod: 'Período', payDate: 'Data de pagamento',
      employee: 'Funcionário', employer: 'Empregador', employeeId: 'Matrícula', designation: 'Cargo', department: 'Departamento', ytd: 'Acumulado', hours: 'Horas', rate: 'Valor/hora', totalHours: 'Total de horas', category: 'Categoria', advance: 'Menos adiantamento', reimburse: 'A reembolsar',
      approvedBy: 'Aprovado por', submittedBy: 'Enviado por', acceptance: 'De acordo', signature: 'Assinatura', name: 'Nome', period: 'Período', project: 'Projeto / tarefa', worker: 'Profissional', client: 'Cliente', paymentMode: 'Forma de pagamento', receiptFor: 'Referente a', receivedBy: 'Recebido por', carrier: 'Transportadora', reg: 'Registro', exRate: 'Câmbio', perRate: 'Base', subject: 'Assunto', enclosures: 'Anexos', yourRef: 'Sua ref.', ourRef: 'Nossa ref.' },
    zh: { from: '卖方', billTo: '客户', shipTo: '收货地址', preparedFor: '致', receivedFrom: '付款方', creditTo: '客户', vendor: '供应商', buyer: '买方', deliverTo: '收货方', shipper: '发货人', consignee: '收货人', customer: '客户',
      number: '编号', date: '日期', issueDate: '开具日期', dueDate: '付款期限', supplyDate: '交付日期', validUntil: '有效期至', reference: '参考号', poNumber: '订单号', terms: '付款条件', deliveryDate: '交货日期', original: '原发票号', reason: '原因',
      description: '品名 / 描述', sku: '货号', qty: '数量', unit: '单位', unitPrice: '单价', discount: '折扣', taxRate: '税率', tax: '税额', amount: '金额', taxable: '不含税金额', subtotal: '小计', shipping: '运费', net: '净额',
      total: '合计', totalDue: '应付金额', amountPaid: '已付', balanceDue: '应付余额', received: '实收金额', inWords: '大写金额', notes: '备注', termsText: '条款', payment: '付款信息', bank: '银行信息',
      signatory: '签字', page: '第', of: '/', continued: '续', taxSummary: '税额汇总', packages: '件数', netWeight: '净重 kg', grossWeight: '毛重 kg', dims: '尺寸 (cm)', hs: 'HS编码', marks: '唛头', totalPackages: '总件数', volume: '体积',
      opening: '期初余额', closing: '期末余额', debit: '应收', credit: '已收', balance: '余额', ageing: '账龄', current: '未到期', earnings: '应发项目', deductions: '扣款项目', grossPay: '应发合计', totalDeductions: '扣款合计', netPay: '实发工资', payPeriod: '工资期间', payDate: '发放日期',
      employee: '员工', employer: '单位', employeeId: '工号', designation: '职位', department: '部门', ytd: '本年累计', hours: '工时', rate: '费率', totalHours: '总工时', category: '类别', advance: '减：预支', reimburse: '应报销',
      approvedBy: '审批人', submittedBy: '申请人', acceptance: '客户确认', signature: '签字', name: '姓名', period: '期间', project: '项目 / 任务', worker: '员工', client: '客户', paymentMode: '付款方式', receiptFor: '款项用途', receivedBy: '签收人', carrier: '承运人', reg: '登记号', exRate: '汇率', perRate: '计税基数', subject: '事由', enclosures: '附件', yourRef: '贵方编号', ourRef: '我方编号' },
    ja: { from: '発行者', billTo: '請求先', shipTo: '納品先', preparedFor: '宛先', receivedFrom: '宛名', creditTo: '宛先', vendor: '発注先', buyer: '購入者', deliverTo: '納品先', shipper: '荷送人', consignee: '荷受人', customer: 'お客様',
      number: '番号', date: '日付', issueDate: '発行日', dueDate: 'お支払期限', supplyDate: '取引年月日', validUntil: '有効期限', reference: '件名', poNumber: '貴社注文番号', terms: 'お支払条件', deliveryDate: '納期', original: '元の請求書', reason: '理由',
      description: '品名・摘要', sku: '品番', qty: '数量', unit: '単位', unitPrice: '単価', discount: '値引', taxRate: '税率', tax: '消費税', amount: '金額', taxable: '税抜金額', subtotal: '小計', shipping: '送料', net: '税抜',
      total: '合計', totalDue: 'ご請求金額', amountPaid: '入金済', balanceDue: '差引請求額', received: '領収金額', inWords: '金額', notes: '備考', termsText: '取引条件', payment: 'お支払い', bank: 'お振込先',
      signatory: '担当者印', page: 'ページ', of: '/', continued: '続き', taxSummary: '税率別内訳', packages: '個数', netWeight: '正味重量 kg', grossWeight: '総重量 kg', dims: '寸法 (cm)', hs: 'HSコード', marks: '荷印', totalPackages: '合計個数', volume: '容積',
      opening: '前回残高', closing: '今回残高', debit: '請求額', credit: '入金額', balance: '残高', ageing: '経過日数', current: '期日前', earnings: '支給', deductions: '控除', grossPay: '支給合計', totalDeductions: '控除合計', netPay: '差引支給額', payPeriod: '対象期間', payDate: '支給日',
      employee: '氏名', employer: '事業所', employeeId: '社員番号', designation: '役職', department: '所属', ytd: '累計', hours: '時間', rate: '単価', totalHours: '合計時間', category: '費目', advance: '仮払金', reimburse: '精算額',
      approvedBy: '承認者', submittedBy: '申請者', acceptance: '承諾', signature: '署名', name: '氏名', period: '期間', project: '作業内容', worker: '作業者', client: '取引先', paymentMode: '支払方法', receiptFor: '但し', receivedBy: '受領者', carrier: '運送会社', reg: '登録番号', exRate: '為替レート', perRate: '対象', reduced: '軽減税率対象', subject: '件名', enclosures: '同封物', yourRef: '貴社番号', ourRef: '弊社番号' }
  };
  /* Local titles of the document types */
  var LOCAL_TITLES = {
    de: { invoice: 'Rechnung', 'tax-invoice': 'Rechnung', quote: 'Angebot', estimate: 'Kostenvoranschlag', proforma: 'Proforma-Rechnung', receipt: 'Quittung', 'credit-note': 'Rechnungskorrektur', 'purchase-order': 'Bestellung', 'delivery-note': 'Lieferschein', 'packing-list': 'Packliste', statement: 'Kontoauszug', payslip: 'Entgeltabrechnung', 'expense-report': 'Spesenabrechnung', timesheet: 'Stundenzettel', letter: 'Geschäftsbrief' },
    fr: { invoice: 'Facture', 'tax-invoice': 'Facture', quote: 'Devis', estimate: 'Estimation', proforma: 'Facture proforma', receipt: 'Reçu', 'credit-note': 'Avoir', 'purchase-order': 'Bon de commande', 'delivery-note': 'Bon de livraison', 'packing-list': 'Liste de colisage', statement: 'Relevé de compte', payslip: 'Bulletin de salaire', 'expense-report': 'Note de frais', timesheet: 'Feuille de temps', letter: 'Lettre' },
    nl: { invoice: 'Factuur', 'tax-invoice': 'Factuur', quote: 'Offerte', estimate: 'Kostenraming', proforma: 'Proforma-factuur', receipt: 'Kwitantie', 'credit-note': 'Creditnota', 'purchase-order': 'Inkooporder', 'delivery-note': 'Pakbon', 'packing-list': 'Paklijst', statement: 'Rekeningoverzicht', payslip: 'Loonstrook', 'expense-report': 'Onkostendeclaratie', timesheet: 'Urenstaat', letter: 'Zakelijke brief' },
    pt: { invoice: 'Fatura comercial', quote: 'Orçamento', estimate: 'Estimativa', proforma: 'Fatura proforma', receipt: 'Recibo', 'credit-note': 'Nota de crédito', 'purchase-order': 'Pedido de compra', 'delivery-note': 'Comprovante de entrega', 'packing-list': 'Romaneio (packing list)', statement: 'Extrato de conta', payslip: 'Demonstrativo de pagamento', 'expense-report': 'Relatório de despesas', timesheet: 'Folha de horas', letter: 'Carta comercial' },
    zh: { invoice: '商业发票', quote: '报价单', estimate: '估价单', proforma: '形式发票', receipt: '收据', 'credit-note': '贷项通知单', 'purchase-order': '采购订单', 'delivery-note': '送货单', 'packing-list': '装箱单', statement: '对账单', payslip: '工资单', 'expense-report': '费用报销单', timesheet: '工时表', letter: '商务函件' },
    ja: { invoice: '請求書', 'tax-invoice': '請求書', quote: '見積書', estimate: '概算見積書', proforma: 'プロフォーマインボイス', receipt: '領収書', 'credit-note': '返還請求書', 'purchase-order': '注文書', 'delivery-note': '納品書', 'packing-list': 'パッキングリスト', statement: '取引明細書', payslip: '給与明細書', 'expense-report': '経費精算書', timesheet: '作業時間報告書', letter: '書状' }
  };
  /* Legal phrases per language (reverse charge, intra-EU supply, small-business exemption) */
  var PHRASES = {
    rc: { en: 'Reverse charge: the customer accounts for the VAT.', de: 'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge).', fr: 'Autoliquidation : TVA due par le preneur.', nl: 'Btw verlegd.' },
    rcGB: { en: 'Reverse charge: customer to account for VAT to HMRC.' },
    rcEU: { en: 'Reverse charge (Article 196 of Council Directive 2006/112/EC): VAT to be accounted for by the customer.', de: 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG).', fr: 'Autoliquidation (article 283-2 du CGI).', nl: 'Btw verlegd (art. 12 Wet OB).' },
    ic: { en: 'Intra-Community supply of goods, exempt (Article 138 of Directive 2006/112/EC).', de: 'Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1b UStG).', fr: 'Exonération de TVA, article 262 ter I du CGI.', nl: 'Intracommunautaire levering, vrijgesteld (art. 138 Btw-richtlijn).' },
    small: { de: 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', fr: 'TVA non applicable, art. 293 B du CGI.', nl: 'Vrijgesteld van btw op grond van de kleineondernemersregeling (KOR).', en: 'No VAT charged: small business exemption.' },
    export: { en: 'Export of goods: zero-rated.', de: 'Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1a UStG).', fr: 'Exonération de TVA, article 262 I du CGI (exportation).', nl: 'Uitvoer, 0% btw.' }
  };

  /* Season's greetings for the optional line on seasonal documents. Neutral wording (no religious holiday named)
     works for every customer; China and Japan use their year-end and new-year greetings. */
  var GREETINGS = {
    en: 'Season’s greetings and best wishes for the new year',
    US: 'Happy holidays and best wishes for the new year', CA: 'Happy holidays and best wishes for the new year',
    GB: 'Season’s greetings and best wishes for the new year', AU: 'Season’s greetings and a happy new year', ZA: 'Season’s greetings and a happy new year',
    IN: 'Season’s greetings and warm wishes for the new year', SG: 'Season’s greetings and a happy new year', AE: 'Season’s greetings and best wishes for the new year',
    DE: 'Frohe Festtage und ein gutes neues Jahr', FR: 'Joyeuses fêtes et bonne année', NL: 'Fijne feestdagen en een gelukkig nieuwjaar',
    BR: 'Boas festas e um feliz ano novo', CN: '恭贺新禧，万事如意', JP: '本年も大変お世話になりました。良いお年をお迎えください。'
  };
  var GREET_EN = { CN: 'Season’s greetings and a happy new year', JP: 'Thank you for this year. Best wishes for the new year', DE: GREETINGS.en, FR: GREETINGS.en, NL: GREETINGS.en, BR: GREETINGS.en };
  function greeting(code, mode) {
    var c = COUNTRIES[code] || {};
    if (!c.lang) return GREETINGS[code] || GREETINGS.en;
    var loc = GREETINGS[code], en = GREET_EN[code] || GREETINGS.en;
    if (mode === 'local') return loc;
    if (mode === 'both') return loc + '\n' + en;
    return en;
  }

  /* label(key, ctx): { a, b } a is the main text, b the second language (or null) */
  function label(key, ctx) {
    var en = EN[key] != null ? EN[key] : key;
    var lang = ctx && ctx.lang, mode = (ctx && ctx.labels) || 'en';
    var loc = lang && LOCAL[lang] && LOCAL[lang][key];
    if (!loc || mode === 'en') return { a: en, b: null };
    if (mode === 'local') return { a: loc, b: null };
    return { a: loc, b: en };
  }
  function title(kind, code, mode) {
    var c = COUNTRIES[code] || {}, en = kindTitle(kind, code);
    var loc = c.lang && LOCAL_TITLES[c.lang] && LOCAL_TITLES[c.lang][kind];
    if (code === 'JP' && kind === 'tax-invoice') loc = '請求書';
    if (!loc || mode === 'en' || !mode) return { a: en, b: null };
    if (mode === 'local') return { a: loc, b: null };
    return { a: loc, b: en };
  }

  /* =====================================================================
     Dates
     ===================================================================== */

  var MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
    pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  };
  function isoOk(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T12:00:00').getTime()); }
  function isoToday() { var t = new Date(); return t.getFullYear() + '-' + pad(t.getMonth() + 1, 2) + '-' + pad(t.getDate(), 2); }
  function addDays(iso, n) { if (!isoOk(iso)) return ''; var dt = new Date(iso + 'T12:00:00'); dt.setDate(dt.getDate() + n); return dt.getFullYear() + '-' + pad(dt.getMonth() + 1, 2) + '-' + pad(dt.getDate(), 2); }
  function daysBetween(a, b) { if (!isoOk(a) || !isoOk(b)) return 0; return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
  /* numeric local date: 'DMY/' → 18/11/2026, 'MDY/' → 11/18/2026, 'YMD-' → 2026-11-18, 'DMY.' → 18.11.2026 */
  function formatDate(iso, code, style) {
    if (!isoOk(iso)) return str(iso, 40);
    var c = COUNTRIES[code] || COUNTRIES.US, p = iso.split('-');
    var y = p[0], m = p[1], dd = p[2];
    if (style === 'long') {
      var lang = c.lang;
      if (lang === 'ja' || lang === 'zh') return y + '年' + Number(m) + '月' + Number(dd) + '日';
      var names = MONTHS[lang] || MONTHS.en;
      var mn = names[Number(m) - 1];
      if (code === 'US') return mn + ' ' + Number(dd) + ', ' + y;
      if (lang === 'de') return Number(dd) + '. ' + mn + ' ' + y;
      if (lang === 'pt') return Number(dd) + ' de ' + mn + ' de ' + y;
      return Number(dd) + ' ' + mn + ' ' + y;
    }
    var f = c.date, sep = f.charAt(3);
    if (f.indexOf('MDY') === 0) return m + sep + dd + sep + y;
    if (f.indexOf('YMD') === 0) return y + sep + m + sep + dd;
    return dd + sep + m + sep + y;
  }
  function monthName(iso, code) {
    if (!isoOk(iso)) return '';
    var c = COUNTRIES[code] || {}, p = iso.split('-');
    if (c.lang === 'ja' || c.lang === 'zh') return p[0] + '年' + Number(p[1]) + '月';
    return (MONTHS.en)[Number(p[1]) - 1] + ' ' + p[0];
  }
  /* India's financial year runs April to March: 2026-11-18 → "2026-27" */
  function financialYear(iso) {
    var dt = isoOk(iso) ? new Date(iso + 'T12:00:00') : new Date();
    var y = dt.getFullYear(), start = dt.getMonth() >= 3 ? y : y - 1;
    return start + '-' + String(start + 1).slice(2);
  }

  /* =====================================================================
     Amounts in words
     ===================================================================== */

  var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function below100(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''); }
  function below1000(n) {
    var h = Math.floor(n / 100), r = n % 100;
    return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? below100(r) : '');
  }
  /* whole number → words. system 'indian' uses lakh and crore; 'intl' thousand, million, billion, trillion. */
  function numberWords(n, system) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (!n) return 'Zero';
    var out = [];
    if (system === 'indian') {
      var crore = Math.floor(n / 1e7), rest = n % 1e7;
      if (crore) out.push((crore >= 1000 ? numberWords(crore, 'indian') : below1000(crore)) + ' Crore');
      var lakh = Math.floor(rest / 1e5); rest %= 1e5;
      if (lakh) out.push(below100(lakh) + ' Lakh');
      var th = Math.floor(rest / 1000); rest %= 1000;
      if (th) out.push(below100(th) + ' Thousand');
      if (rest) out.push(below1000(rest));
      return out.join(' ');
    }
    var scales = ['', ' Thousand', ' Million', ' Billion', ' Trillion'];
    var i = 0;
    while (n > 0 && i < scales.length) {
      var chunk = n % 1000;
      if (chunk) out.unshift(below1000(chunk) + scales[i]);
      n = Math.floor(n / 1000); i++;
    }
    return out.join(' ');
  }
  /* minor units → "Rupees One Lakh Twenty-Three Thousand Four Hundred Fifty-Six and Seventy-Eight Paise Only" */
  function amountWords(minor, curCode, system) {
    var cur = CURRENCIES[curCode] || CURRENCIES.USD;
    var neg = minor < 0; minor = Math.abs(minor);
    var p = Math.pow(10, cur.dec), whole = Math.floor(minor / p), frac = minor - whole * p;
    var w = numberWords(whole, system);
    if (system === 'indian') {
      var s = cur.major[1] + ' ' + w + (frac ? ' and ' + numberWords(frac, system) + ' ' + (cur.minor ? cur.minor[frac === 1 ? 0 : 1] : '') : '') + ' Only';
      return (neg ? 'Minus ' : '') + s.replace(/\s+/g, ' ');
    }
    var major = cur.major[whole === 1 ? 0 : 1];
    var t = w + ' ' + (curCode === 'USD' ? 'US ' : '') + major + (frac && cur.minor ? ' and ' + numberWords(frac, system) + ' ' + cur.minor[frac === 1 ? 0 : 1] : '');
    return (neg ? 'Minus ' : '') + t.replace(/\s+/g, ' ');
  }
  /* Chinese capital numerals for amounts (人民币大写), as written on contracts and receipts: 壹万贰仟叁佰肆拾伍元陆角柒分 */
  function cnUpper(minor) {
    var D = '零壹贰叁肆伍陆柒捌玖';
    var U = ['', '拾', '佰', '仟'], BIG = ['', '万', '亿', '万亿'];
    var neg = minor < 0; minor = Math.abs(Math.round(minor));
    var yuan = Math.floor(minor / 100), jiao = Math.floor(minor / 10) % 10, fen = minor % 10;
    var s = '';
    if (yuan) {
      var groups = [], y = yuan;
      while (y > 0) { groups.push(y % 10000); y = Math.floor(y / 10000); }
      var zero = false;
      for (var g = groups.length - 1; g >= 0; g--) {
        var v = groups[g];
        if (!v) { zero = true; continue; }
        var part = '';
        var digits = pad(v, 4);
        var started = g === groups.length - 1;
        for (var k = 0; k < 4; k++) {
          var dg = Number(digits.charAt(k));
          if (!dg) { if (part || !started) zero = true; continue; }
          if (zero && (part || s)) part += D.charAt(0);
          zero = false;
          part += D.charAt(dg) + U[3 - k];
          started = true;
        }
        s += part + BIG[g];
      }
      s += '元';
    }
    if (!jiao && !fen) return (neg ? '负' : '') + (s || '零元') + '整';
    if (jiao) s += D.charAt(jiao) + '角'; else if (yuan) s += D.charAt(0);
    if (fen) s += D.charAt(fen) + '分';
    return (neg ? '负' : '') + s;
  }

  /* =====================================================================
     Formatting money for a document
     ===================================================================== */

  function curOf(doc) { return CURRENCIES[doc && doc.currency] || CURRENCIES[(COUNTRIES[doc && doc.country] || COUNTRIES.US).cur]; }
  function decimalsOf(doc) { return curOf(doc).dec; }
  function styleOf(doc) { return (COUNTRIES[doc && doc.country] || COUNTRIES.US).num; }
  /* money(minor, doc, opts) "₹1,23,456.78", "1.234,56 €", "R 1 234,56", "AED 1,234.00" */
  function money(minor, doc, opts) {
    opts = opts || {};
    var c = COUNTRIES[doc.country] || COUNTRIES.US;
    var code = opts.currency || doc.currency || c.cur;
    var cur = CURRENCIES[code] || CURRENCIES.USD;
    var num = formatNumber(minor, cur.dec, c.num);
    if (opts.plain) return num;
    var sym = code === c.cur ? cur.sym : cur.intl;
    if (opts.code) sym = code;
    var neg = num.charAt(0) === '−';
    if (neg) num = num.slice(1);
    var spaced = c.symSpace || sym.length > 2 || /^[A-Z]{3}$/.test(sym);
    var out = c.sym === 'after' ? num + NBSP + sym : sym + (spaced ? NBSP : '') + num;
    return (neg ? '−' : '') + out;
  }

  /* =====================================================================
     Totals
     Rules (shown in docs/DOCUMENTS.md):
       1. line amount = quantity × unit price, rounded to the minor unit; a line discount (% or amount) comes off it;
       2. a document discount is shared across lines in proportion to their amounts (exact, largest remainder);
       3. shipping is a line of its own at the shipping tax rate, never discounted;
       4. India: GST is worked out per line (CGST and SGST each half the rate, each rounded; IGST the full rate) and
          summarised by HSN/SAC; other countries: tax is worked out once per rate on the total at that rate
          (Japan requires exactly that: one rounding per rate per invoice);
       5. prices can include tax: then tax = amount × rate / (100 + rate) and the net is the rest;
       6. reverse charge, exempt and zero-rated supplies charge no tax; India's reverse charge shows the tax the
          recipient pays but does not add it to the total;
       7. an optional round-off to a whole unit (India) is shown as its own line; balance due = total − paid.
     ===================================================================== */

  var ZERO_REASONS = { exempt: 1, zero: 1, export: 1, ic: 1, small: 1 };

  function caParts(doc) {
    var p = CA_PROVINCES[(doc.tax && doc.tax.province) || 'ON'] || CA_PROVINCES.ON;
    return p.parts.map(function (x) { return { label: x[0], rate: parseRate(x[1]) }; });
  }
  /* India: same state (or no state given) → CGST + SGST (UTGST in a union territory without a legislature); else IGST */
  function inSplit(doc) {
    var s = (doc.seller && doc.seller.state) || '', p = (doc.tax && doc.tax.pos) || (doc.buyer && doc.buyer.state) || '';
    if (!s && doc.seller && doc.seller.gstin) s = String(doc.seller.gstin).slice(0, 2);
    if (!p && doc.buyer && doc.buyer.gstin) p = String(doc.buyer.gstin).slice(0, 2);
    if (p === '96') return { inter: true, ut: false };
    var st = IN_STATES.filter(function (x) { return x[0] === p; })[0];
    return { inter: !!(s && p && s !== p), ut: !!(st && st[2] === 'ut') };
  }

  function totals(doc) {
    var c = COUNTRIES[doc.country] || COUNTRIES.US;
    var dec = decimalsOf(doc), dsep = c.num.d;
    var tax = doc.tax || {};
    var scheme = tax.scheme || (doc.kind === 'tax-invoice' || doc.kind === 'invoice' || doc.kind === 'quote' || doc.kind === 'estimate' || doc.kind === 'proforma' || doc.kind === 'credit-note' || doc.kind === 'receipt' || doc.kind === 'purchase-order' ? c.tax.scheme : 'none');
    if (scheme === 'none' && tax.on && KINDS[doc.kind] && KINDS[doc.kind].items === 'sale') scheme = 'rate';
    if (tax.off) scheme = 'none';
    var mode = tax.rounding || c.tax.round || 'half';
    var noTax = !!ZERO_REASONS[tax.reason];
    var rc = !!tax.reverseCharge;
    var inclusive = !!tax.inclusive && scheme !== 'none' && scheme !== 'ca';
    var errors = [];
    var lines = (doc.items || []).map(function (it, i) {
      var q = parseQty(it.qty, dsep), p = parseAmount(it.price, dec, dsep);
      if (isNaN(q)) errors.push({ line: i, field: 'qty' });
      if (isNaN(p)) errors.push({ line: i, field: 'price' });
      q = isNaN(q) ? 0 : q; p = isNaN(p) ? 0 : p;
      var gross;
      try { gross = mulDiv(q, p, 1000); } catch (e) { errors.push({ line: i, field: 'price', reason: 'too large' }); gross = 0; }
      var disc = 0, dt = String(it.discount == null ? '' : it.discount).trim();
      if (dt) {
        if (/%$/.test(dt)) { var dr = parseRate(dt, dsep); if (isNaN(dr)) errors.push({ line: i, field: 'discount' }); else disc = mulDiv(gross, dr, 100000); }
        else { var da = parseAmount(dt, dec, dsep); if (isNaN(da)) errors.push({ line: i, field: 'discount' }); else disc = da; }
      }
      if (Math.abs(disc) > Math.abs(gross)) disc = gross;
      var rate = 0, code = String(it.rate == null ? '' : it.rate).trim();
      if (scheme === 'ca') code = code || 'std';
      else if (scheme !== 'none') { rate = code === '' ? parseRate(c.tax.std || '0', '.') : parseRate(code, dsep); if (isNaN(rate) || rate < 0 || rate > 100000) { errors.push({ line: i, field: 'rate' }); rate = 0; } }
      return { index: i, qty: q, price: p, gross: gross, discount: disc, net: gross - disc, rate: rate, code: code, reduced: !!it.reduced };
    });
    var subtotal = lines.reduce(function (a, l) { return a + l.net; }, 0);
    var lineDiscounts = lines.reduce(function (a, l) { return a + l.discount; }, 0);
    var docDisc = 0, dd = String(doc.discount == null ? '' : doc.discount).trim();
    if (dd) {
      if (/%$/.test(dd)) { var r0 = parseRate(dd, dsep); if (isNaN(r0)) errors.push({ field: 'discount' }); else docDisc = mulDiv(subtotal, r0, 100000); }
      else { var a0 = parseAmount(dd, dec, dsep); if (isNaN(a0)) errors.push({ field: 'discount' }); else docDisc = a0; }
      if (Math.abs(docDisc) > Math.abs(subtotal)) docDisc = subtotal;
    }
    var shares = allocate(docDisc, lines.map(function (l) { return l.net; }));
    lines.forEach(function (l, i) { l.docDiscount = shares[i]; l.base = l.net - shares[i]; });
    var shipping = 0;
    if (doc.shipping != null && String(doc.shipping).trim() !== '') { shipping = parseAmount(doc.shipping, dec, dsep); if (isNaN(shipping)) { errors.push({ field: 'shipping' }); shipping = 0; } }
    var all = lines.slice();
    if (shipping) {
      var sr = String(doc.shippingRate == null ? '' : doc.shippingRate).trim();
      var srate = scheme === 'none' || scheme === 'ca' ? 0 : (sr === '' ? Math.max.apply(null, [0].concat(lines.map(function (l) { return l.rate; }))) : parseRate(sr, dsep));
      if (isNaN(srate)) srate = 0;
      all.push({ index: -1, shipping: true, qty: 1000, price: shipping, gross: shipping, discount: 0, net: shipping, docDiscount: 0, base: shipping, rate: srate, code: scheme === 'ca' ? 'std' : '' });
    }

    var groups = [];           /* [{ label, rate, base, amount, part }] */
    var byKey = {};
    function group(key, labelText, rate, part) {
      if (!byKey[key]) { byKey[key] = { label: labelText, rate: rate, base: 0, amount: 0, part: part || '', lines: [] }; groups.push(byKey[key]); }
      return byKey[key];
    }
    var split = scheme === 'gst-in' ? inSplit(doc) : null;
    var taxTotal = 0, taxable = 0;

    if (scheme === 'gst-in') {
      /* per line */
      all.forEach(function (l) {
        var r = noTax ? 0 : l.rate, base = l.base, t1 = 0, t2 = 0;
        if (inclusive && r) {
          var tTot = mulDiv(base, r, 100000 + r, mode);
          if (split.inter) { t1 = tTot; } else { t1 = mulDiv(base, Math.floor(r / 2), 100000 + r, mode); t2 = t1; }
          base = base - (split.inter ? t1 : t1 + t2);
        } else if (r) {
          if (split.inter) t1 = mulDiv(base, r, 100000, mode);
          else { t1 = mulDiv(base, r, 200000, mode); t2 = t1; }
        }
        l.taxable = base;
        l.taxes = split.inter ? [{ label: 'IGST', rate: r, amount: t1 }] : [{ label: 'CGST', rate: r / 2, amount: t1 }, { label: split.ut ? 'UTGST' : 'SGST', rate: r / 2, amount: t2 }];
        l.tax = t1 + t2;
        taxable += base; taxTotal += l.tax;
        l.taxes.forEach(function (x) { var g = group(x.label + '|' + x.rate, x.label, x.rate, x.label); g.base += base; g.amount += x.amount; });
      });
    } else if (scheme === 'ca') {
      var parts = caParts(doc);
      var bases = parts.map(function () { return 0; });
      all.forEach(function (l) {
        l.taxable = l.base; taxable += l.base;
        l.taxes = [];
        if (noTax || l.code === '0' || l.code === 'exempt') return;
        parts.forEach(function (p, k) { if (k === 0 || l.code !== 'gst') bases[k] += l.base; });
      });
      parts.forEach(function (p, k) {
        if (!bases[k]) return;
        var amt = mulDiv(bases[k], p.rate, 100000, mode);
        var g = group(p.label, p.label, p.rate, p.label); g.base = bases[k]; g.amount = amt; taxTotal += amt;
      });
    } else if (scheme === 'rate') {
      var rates = [];
      all.forEach(function (l) {
        var r = noTax || rc ? 0 : l.rate;
        var key = String(r) + (l.reduced ? 'r' : '');
        if (!own(byKey, key)) { rates.push(key); group(key, c.tax.label, r, ''); byKey[key].reduced = l.reduced; }
        byKey[key].base += l.base; byKey[key].lines.push(l);
      });
      groups.forEach(function (g) {
        if (inclusive && g.rate) { g.amount = mulDiv(g.base, g.rate, 100000 + g.rate, mode); g.gross = g.base; g.base = g.base - g.amount; }
        else g.amount = g.rate ? mulDiv(g.base, g.rate, 100000, mode) : 0;
        taxTotal += g.amount; taxable += g.base;
      });
      groups.sort(function (a, b) { return b.rate - a.rate; });
      all.forEach(function (l) { l.taxable = l.base; });
    } else {
      all.forEach(function (l) { l.taxable = l.base; taxable += l.base; });
    }

    /* India's reverse charge: the tax is shown, the recipient pays it, it is not in the total */
    var rcTax = 0;
    if (scheme === 'gst-in' && rc) { rcTax = taxTotal; taxTotal = 0; }
    var total = taxable + taxTotal;
    var roundOff = 0;
    if (doc.roundTotal && dec > 0) {
      var unit = Math.pow(10, dec);
      var rounded = roundDiv(total, unit, 'half') * unit;
      roundOff = rounded - total; total = rounded;
    }
    var paid = 0;
    if (doc.paid != null && String(doc.paid).trim() !== '') { paid = parseAmount(doc.paid, dec, dsep); if (isNaN(paid)) { errors.push({ field: 'paid' }); paid = 0; } }
    if (KINDS[doc.kind] && KINDS[doc.kind].paidAll && (doc.paid == null || String(doc.paid).trim() === '')) paid = total;
    /* foreign currency: tax in the country's own currency (UAE, Singapore, UK, EU) */
    var fx = null;
    if (doc.currency && doc.currency !== c.cur && String(doc.fxRate || '').trim()) {
      var rr = parseFixed(doc.fxRate, 6, '.');
      if (!isNaN(rr) && rr > 0) {
        var lc = CURRENCIES[c.cur], fc = CURRENCIES[doc.currency] || CURRENCIES.USD;
        var conv = function (v) { return mulDiv(v, rr * Math.pow(10, lc.dec), Math.pow(10, 6 + fc.dec)); };
        fx = { currency: c.cur, rate: doc.fxRate, tax: conv(taxTotal + rcTax), total: conv(total), taxable: conv(taxable) };
      }
    }
    return {
      scheme: scheme, split: split, lines: lines, shipping: shipping, shippingLine: shipping ? all[all.length - 1] : null,
      subtotal: subtotal, lineDiscounts: lineDiscounts, discount: docDisc, taxable: taxable, groups: groups, tax: taxTotal, rcTax: rcTax,
      roundOff: roundOff, total: total, paid: paid, due: total - paid, inclusive: inclusive, noTax: noTax, reverseCharge: rc,
      decimals: dec, errors: errors, fx: fx, mode: mode
    };
  }
  /* India: HSN/SAC summary (one row per code and rate) */
  function hsnSummary(doc, t) {
    var rows = [], by = {};
    var all = t.lines.concat(t.shippingLine ? [t.shippingLine] : []);
    all.forEach(function (l) {
      var it = l.index >= 0 ? doc.items[l.index] || {} : { code: (doc.shippingCode || '996812') };
      var k = (it.code || '—') + '|' + l.rate;
      if (!by[k]) { by[k] = { code: it.code || '—', rate: l.rate, taxable: 0, taxes: {}, total: 0 }; rows.push(by[k]); }
      by[k].taxable += l.taxable || 0;
      (l.taxes || []).forEach(function (x) { by[k].taxes[x.label] = (by[k].taxes[x.label] || 0) + x.amount; });
      by[k].total += l.tax || 0;
    });
    return rows;
  }

  /* Other kinds */
  function sumAmounts(list, key, doc) {
    var dec = decimalsOf(doc), dsep = styleOf(doc).d, errs = [];
    var vals = (list || []).map(function (x, i) { var v = parseAmount(x[key], dec, dsep); if (isNaN(v)) { errs.push(i); v = 0; } return v; });
    return { values: vals, total: vals.reduce(function (a, b) { return a + b; }, 0), errors: errs };
  }
  function payslipTotals(doc) {
    var e = sumAmounts(doc.earnings, 'amount', doc), dd = sumAmounts(doc.deductions, 'amount', doc);
    var ey = sumAmounts(doc.earnings, 'ytd', doc), dy = sumAmounts(doc.deductions, 'ytd', doc);
    return { earnings: e.values, deductions: dd.values, gross: e.total, totalDeductions: dd.total, net: e.total - dd.total, ytdGross: ey.total, ytdDeductions: dy.total, ytdNet: ey.total - dy.total, hasYtd: (doc.earnings || []).concat(doc.deductions || []).some(function (x) { return String(x.ytd || '').trim(); }), errors: e.errors.concat(dd.errors) };
  }
  function expenseTotals(doc) {
    var s = sumAmounts(doc.items, 'amount', doc), dec = decimalsOf(doc), dsep = styleOf(doc).d;
    var adv = parseAmount(doc.advance, dec, dsep); if (isNaN(adv)) adv = 0;
    var byCat = {}, cats = [];
    (doc.items || []).forEach(function (x, i) { var k = str(x.category, 60) || 'Other'; if (!own(byCat, k)) { byCat[k] = 0; cats.push(k); } byCat[k] += s.values[i]; });
    return { values: s.values, total: s.total, advance: adv, due: s.total - adv, categories: cats.map(function (k) { return { name: k, amount: byCat[k] }; }), errors: s.errors };
  }
  function timeTotals(doc) {
    var dec = decimalsOf(doc), dsep = styleOf(doc).d;
    var defRate = parseAmount(doc.rate, dec, dsep); if (isNaN(defRate)) defRate = 0;
    var hours = 0, amount = 0;
    var rows = (doc.items || []).map(function (x) {
      var h = parseFixed(x.hours, 2, dsep); if (isNaN(h)) h = 0;
      var r = String(x.rate || '').trim() ? parseAmount(x.rate, dec, dsep) : defRate; if (isNaN(r)) r = 0;
      var a = mulDiv(h, r, 100);
      hours += h; amount += a;
      return { hours: h, rate: r, amount: a };
    });
    return { rows: rows, hours: hours, amount: amount, billable: rows.some(function (r) { return r.rate; }) };
  }
  function packingTotals(doc) {
    var dsep = styleOf(doc).d, pk = 0, net = 0, gross = 0, cbm = 0;
    var rows = (doc.items || []).map(function (x) {
      var n = parseFixed(x.packages || '0', 0, dsep); if (isNaN(n)) n = 0;
      var nw = parseFixed(x.net, 3, dsep); if (isNaN(nw)) nw = 0;
      var gw = parseFixed(x.gross, 3, dsep); if (isNaN(gw)) gw = 0;
      var m = /^\s*([\d.,]+)\s*[x×*]\s*([\d.,]+)\s*[x×*]\s*([\d.,]+)/i.exec(String(x.dims || ''));
      var v = 0;
      if (m) { var dims = [m[1], m[2], m[3]].map(function (s) { return parseFixed(s, 1, dsep) || 0; }); v = dims[0] * dims[1] * dims[2] * Math.max(1, n) / 1e9; } /* (cm×10)³ → m³ */
      pk += n; net += nw; gross += gw; cbm += v;
      return { packages: n, net: nw, gross: gw, cbm: v };
    });
    return { rows: rows, packages: pk, net: net, gross: gross, cbm: Math.round(cbm * 1000) / 1000 };
  }
  /* Statement: running balance, and ageing of what is still owed (payments settle the oldest invoices first) */
  function statementTotals(doc) {
    var dec = decimalsOf(doc), dsep = styleOf(doc).d;
    var open = parseAmount(doc.opening, dec, dsep); if (isNaN(open)) open = 0;
    var bal = open, rows = [], invoices = open > 0 ? [{ date: doc.periodFrom || doc.date, left: open }] : [], credits = open < 0 ? -open : 0;
    (doc.items || []).forEach(function (x) {
      var db = parseAmount(x.debit, dec, dsep), cr = parseAmount(x.credit, dec, dsep);
      if (isNaN(db)) db = 0; if (isNaN(cr)) cr = 0;
      bal += db - cr;
      rows.push({ debit: db, credit: cr, balance: bal });
      if (db > 0) invoices.push({ date: x.date, left: db });
      credits += cr;
    });
    invoices.forEach(function (inv) { var use = Math.min(inv.left, credits); inv.left -= use; credits -= use; });
    var ref = isoOk(doc.date) ? doc.date : isoToday();
    var buckets = [0, 0, 0, 0, 0];
    invoices.forEach(function (inv) {
      if (inv.left <= 0) return;
      var age = daysBetween(inv.date || ref, ref);
      var k = age <= 0 ? 0 : age <= 30 ? 1 : age <= 60 ? 2 : age <= 90 ? 3 : 4;
      buckets[k] += inv.left;
    });
    return { opening: open, rows: rows, closing: bal, ageing: buckets, debits: rows.reduce(function (a, r) { return a + r.debit; }, 0), credits: rows.reduce(function (a, r) { return a + r.credit; }, 0) };
  }

  /* =====================================================================
     Identifiers (format checks only; a pass does not mean the number is registered)
     ===================================================================== */

  var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function gstinOk(g) {
    g = String(g || '').toUpperCase().replace(/\s/g, '');
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
    var sum = 0;
    for (var i = 0; i < 14; i++) {
      var v = B36.indexOf(g.charAt(i)) * (i % 2 ? 2 : 1);
      sum += Math.floor(v / 36) + (v % 36);
    }
    return B36.charAt((36 - (sum % 36)) % 36) === g.charAt(14);
  }
  function abnOk(a) {
    a = String(a || '').replace(/\s/g, '');
    if (!/^\d{11}$/.test(a)) return false;
    var W = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19], s = 0;
    for (var i = 0; i < 11; i++) s += (Number(a.charAt(i)) - (i === 0 ? 1 : 0)) * W[i];
    return s % 89 === 0;
  }
  function cnpjOk(c) {
    c = String(c || '').replace(/\D/g, '');
    if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
    function dv(n) { var w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], s = 0; for (var i = 0; i < n; i++) s += Number(c.charAt(i)) * w[i]; var r = s % 11; return r < 2 ? 0 : 11 - r; }
    return dv(12) === Number(c.charAt(12)) && dv(13) === Number(c.charAt(13));
  }
  var ID_RULES = {
    gstin: { test: gstinOk, hint: '15 characters: state code, PAN, entity number, Z, check digit' },
    pan: { re: /^[A-Z]{5}\d{4}[A-Z]$/i, hint: '10 characters, like ABCDE1234F' },
    abn: { test: abnOk, hint: '11 digits' },
    jpReg: { re: /^T\d{13}$/, hint: 'T followed by 13 digits' },
    trn: { re: /^\d{15}$/, hint: '15 digits' },
    cnpj: { test: cnpjOk, hint: '14 digits' },
    ein: { re: /^\d{2}-?\d{7}$/, hint: '9 digits, like 12-3456789' },
    bn: { re: /^\d{9}\s?RT\s?\d{4}$/i, hint: '9 digits, RT and 4 digits, like 123456789 RT0001' },
    qst: { re: /^\d{10}\s?TQ\s?\d{4}$/i, hint: '10 digits, TQ and 4 digits' },
    uscc: { re: /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/, hint: '18 characters' }
  };
  var VAT_RE = { GB: /^(GB)?\d{9}(\d{3})?$/i, DE: /^DE\d{9}$/i, FR: /^FR[0-9A-Z]{2}\d{9}$/i, NL: /^NL\d{9}B\d{2}$/i, ZA: /^4\d{9}$/ };
  function idOk(key, value, country) {
    var v = String(value || '').replace(/\s/g, '');
    if (!v) return null;
    if (key === 'vat' && VAT_RE[country]) return VAT_RE[country].test(v);
    var r = ID_RULES[key];
    if (!r) return null;
    return r.test ? r.test(v) : r.re.test(key === 'bn' || key === 'qst' ? String(value).trim() : v);
  }
  function idHint(key) { return ID_RULES[key] ? ID_RULES[key].hint : ''; }

  /* =====================================================================
     Requirements check: what the country's rules expect on this document, and whether it is there.
     Returns [{ id, ok, text, level: 'need'|'tip' }]. Not legal advice; DOCUMENTS.md lists the sources.
     ===================================================================== */

  function check(doc) {
    var c = COUNTRIES[doc.country] || COUNTRIES.US, k = doc.kind, out = [];
    var s = doc.seller || {}, b = doc.buyer || {};
    var t = KINDS[k] && (KINDS[k].items === 'sale') ? totals(doc) : null;
    function need(id, ok, text) { out.push({ id: id, ok: !!ok, text: text, level: 'need' }); }
    function tip(id, ok, text) { out.push({ id: id, ok: !!ok, text: text, level: 'tip' }); }
    var items = doc.items || [];
    var named = items.length && items.every(function (x) { return String(x.description || '').trim(); });
    if (KINDS[k] && KINDS[k].items !== 'none' && KINDS[k].items !== 'payslip') need('items', named, 'Every line has a description');
    need('seller', String(s.name || '').trim(), 'Your business name');
    if (k === 'letter' || k === 'rent-receipt' || k === 'payslip' || k === 'expense-report' || k === 'timesheet') {
      if (k === 'rent-receipt') {
        var annual = 0;
        var dec = decimalsOf(doc), mr = parseAmount(doc.rent && doc.rent.amount, dec, '.');
        annual = isNaN(mr) ? 0 : mr * 12;
        need('tenant', doc.rent && String(doc.rent.tenant || '').trim(), 'The tenant’s name');
        need('property', doc.rent && String(doc.rent.property || '').trim(), 'The address of the rented home');
        need('rentAmount', !isNaN(mr) && mr > 0, 'The monthly rent');
        need('landlordPan', annual <= 10000000 || (doc.rent && /^[A-Z]{5}\d{4}[A-Z]$/i.test(String(doc.rent.landlordPan || '').trim())), 'The landlord’s PAN (needed when the rent is over ₹1,00,000 a year)');
        tip('sign', doc.signature || (doc.sign && doc.sign.name), 'The landlord’s signature');
      }
      return out;
    }
    need('number', String(doc.number || '').trim(), 'A unique document number');
    need('date', isoOk(doc.date), 'The date of issue');
    if (k === 'tax-invoice') {
      need('sellerAddress', String(s.address || '').trim(), 'Your address');
      need('buyer', String(b.name || '').trim(), 'The customer’s name');
      if (doc.country === 'IN') {
        need('gstin', gstinOk(s.gstin), 'Your GSTIN (15 characters, valid check digit)');
        need('serial', /^[A-Za-z0-9\-\/]{1,16}$/.test(String(doc.number || '')), 'An invoice number of up to 16 letters, digits, - or /');
        need('hsn', items.length && items.every(function (x) { return /^\d{4,8}$/.test(String(x.code || '').trim()); }), 'An HSN or SAC code on every line (4 digits up to ₹5 crore turnover, 6 above)');
        need('pos', doc.tax && doc.tax.pos || b.state || (b.gstin && b.gstin.length >= 2), 'The place of supply (state)');
        if (b.gstin) need('buyerGstin', gstinOk(b.gstin), 'The customer’s GSTIN is well formed');
        else if (t && t.total >= 5000000) need('buyerAddress', String(b.address || '').trim() && (b.state || (doc.tax && doc.tax.pos)), 'For an unregistered customer billed ₹50,000 or more: their address and state');
        tip('rcm', true, 'Says whether tax is payable on reverse charge (always printed)');
        tip('sign', doc.signature || (doc.sign && doc.sign.name), 'Signed by you or your authorised signatory');
        tip('irn', true, 'If your turnover means e-invoicing applies, register the invoice on the IRP: this tool does not make an IRN or its QR code');
      } else if (doc.country === 'GB') {
        need('vat', idOk('vat', s.vat, 'GB'), 'Your VAT registration number (GB and 9 digits)');
        need('buyerAddress', String(b.address || '').trim(), 'The customer’s address');
        tip('supply', isoOk(doc.supplyDate), 'The time of supply (tax point) if it is not the date of issue');
        need('rates', items.length && t && t.errors.length === 0, 'For each line: quantity, unit price without VAT and the VAT rate');
        tip('company', s.company, 'A limited company also shows its company number and registered office');
      } else if (c.eu) {
        need('vat', String(s.vat || '').trim() || (doc.country === 'DE' && String(s.taxNo || '').trim()), doc.country === 'DE' ? 'Your VAT ID (USt-IdNr.) or tax number (Steuernummer)' : 'Your VAT number');
        need('buyerAddress', String(b.address || '').trim(), 'The customer’s full name and address');
        need('supply', isoOk(doc.supplyDate), 'The date of supply or service');
        if (doc.tax && (doc.tax.reverseCharge || doc.tax.reason === 'ic')) need('buyerVat', String(b.vat || b.taxId || '').trim(), 'The customer’s VAT number (reverse charge or intra-EU supply)');
        if (doc.country === 'FR') {
          tip('siret', s.siret, 'SIREN or SIRET, and for a company its legal form, share capital and RCS');
          tip('penalties', /pénalit|penalt|40/.test(String(doc.terms || '') + String(doc.notes || '')), 'Late-payment penalty rate and the €40 recovery fee (B2B); the default text adds them');
          tip('einvoice', true, 'France is moving B2B invoices to certified e-invoicing platforms from September 2026: a PDF may not be enough for you');
        }
        if (doc.country === 'DE') tip('einvoiceDE', true, 'Since 2025 German businesses must be able to receive e-invoices (XRechnung or ZUGFeRD) for B2B; a plain PDF is an “other invoice”');
      } else if (doc.country === 'AU') {
        need('title', true, 'The words “Tax invoice” (printed in the title)');
        need('abn', abnOk(s.abn), 'Your ABN (11 digits, valid check)');
        need('gst', t && (t.tax > 0 || t.noTax || t.total === 0), 'The GST amount, or that the total includes GST');   /* a total of 0 (a free item) has no tax to show */
        if (t && t.total >= 100000) need('buyerId', String(b.name || '').trim() && (b.abn || b.taxId || b.address), 'For $1,000 or more: the buyer’s identity or ABN');
      } else if (doc.country === 'CA') {
        need('bn', idOk('bn', s.bn), 'Your GST/HST registration number (BN and RT)');
        if (doc.tax && doc.tax.province === 'QC') tip('qst', idOk('qst', s.qst), 'Your QST registration number');
        if (t && t.total >= 15000) { need('buyer150', String(b.name || '').trim(), 'From $150: the buyer’s name'); need('terms', String(doc.terms || '').trim() || doc.due, 'From $150: the terms of payment'); }
      } else if (doc.country === 'AE') {
        need('title', true, 'The words “Tax Invoice” (printed in the title)');
        need('trn', idOk('trn', s.trn), 'Your TRN (15 digits)');
        tip('buyerTrn', b.trn || b.taxId || true, 'The customer’s TRN if they are registered');
        if (doc.currency && doc.currency !== 'AED') need('fx', String(doc.fxRate || '').trim(), 'An exchange rate, so the VAT is also shown in AED');
        tip('einvoiceAE', true, 'The UAE is phasing in mandatory e-invoicing from July 2026: check whether it applies to you');
      } else if (doc.country === 'SG') {
        need('title', true, 'The words “Tax invoice” (printed in the title)');
        need('gstReg', String(s.gstReg || '').trim(), 'Your GST registration number');
        need('buyerAddress', String(b.address || '').trim(), 'The customer’s name and address');
        if (doc.currency && doc.currency !== 'SGD') need('fx', String(doc.fxRate || '').trim(), 'An exchange rate, so the GST is also shown in SGD');
      } else if (doc.country === 'JP') {
        need('jpReg', idOk('jpReg', s.jpReg), 'Your registration number: T and 13 digits');
        need('supply', isoOk(doc.supplyDate) || isoOk(doc.date), 'The transaction date');
        need('perRate', true, 'Totals and consumption tax per rate (10% and 8%), rounded once per rate (always printed)');
        tip('reducedMark', true, 'Reduced-rate (8%) lines are marked ※');
      } else if (doc.country === 'ZA') {
        need('title', true, 'The words “Tax invoice” (printed in the title)');
        need('vat', idOk('vat', s.vat, 'ZA'), 'Your VAT number (10 digits starting with 4)');
        if (t && t.total > 500000) need('buyerFull', String(b.address || '').trim() && String(b.vat || b.taxId || '').trim(), 'Over R5,000: the buyer’s address and VAT number');
      }
    }
    if (k === 'credit-note') {
      need('original', String(doc.original || '').trim(), 'The number of the invoice it corrects');
      tip('reason', String(doc.reason || '').trim(), 'The reason for the credit');
    }
    if (k === 'proforma') tip('notTax', true, 'Says clearly it is not a tax invoice (always printed)');
    if (k === 'delivery-note' && doc.country === 'IN') {
      need('consignor', gstinOk(s.gstin) || !s.gstin, 'Consignor GSTIN well formed (if registered)');
      tip('copies', true, 'Print three copies: original for the consignee, duplicate for the transporter, triplicate for the consignor');
    }
    if (c.notFor && (k === 'invoice' || k === 'receipt' || k === 'proforma')) tip('notFor', true, c.notFor);
    return out;
  }

  /* Short notes shown with each country and type ("check with your accountant") */
  function notes(code, kind) {
    var c = COUNTRIES[code] || COUNTRIES.US, out = [];
    if (kind === 'tax-invoice') {
      var m = {
        IN: 'Laid out for Rule 46 of the CGST Rules: GSTIN, HSN/SAC, place of supply, CGST + SGST or IGST, reverse charge and signature. E-invoicing (IRN) is not done here.',
        GB: 'Follows HMRC VAT Notice 700 (section 16): VAT number, tax point, rate and VAT per line, and the VAT total in sterling.',
        DE: 'Follows § 14 UStG: tax number or VAT ID, date of supply, net per rate, VAT rate and amount. Reverse charge and § 19 notes are options.',
        FR: 'Follows the French mandatory invoice mentions (CGI art. 242 nonies A, Code de commerce L441-9), including late-payment penalties and the €40 recovery fee.',
        NL: 'Follows article 35a of the Dutch VAT Act: btw-id, date of supply, VAT per rate. “Btw verlegd” for reverse charge.',
        JP: 'A qualified invoice (適格請求書): registration number T + 13 digits, totals and tax per rate rounded once each, reduced-rate items marked.',
        CA: 'Shows what the CRA asks for to support input tax credits: GST/HST number, the tax charged, and from $150 the buyer and terms.',
        AU: 'An ATO tax invoice: the words “Tax invoice”, ABN, GST amount; from $1,000 the buyer’s identity or ABN.',
        AE: 'A UAE Tax Invoice: TRN, VAT rate and amount, totals in AED (with the exchange rate for other currencies).',
        SG: 'An IRAS tax invoice: GST registration number, GST rate and amount, and the GST in SGD for foreign currencies.',
        ZA: 'A SARS tax invoice: “Tax invoice”, VAT numbers, and from R5,000 the buyer’s details.'
      };
      if (m[code]) out.push(m[code]);
    }
    if (c.notFor && (kind === 'invoice' || kind === 'receipt' || kind === 'proforma')) out.push(c.notFor);
    if (kind === 'payslip') {
      if (code === 'FR') out.push('France prescribes the layout of payslips (bulletin de paie clarifié). Use payroll software for official payslips; this is a summary.');
      else if (code === 'DE') out.push('German payslips follow the Entgeltbescheinigungsverordnung. Use payroll software for official payslips; this is a summary.');
      else out.push('This tool does not work out tax or contributions: enter the figures from your payroll.');
    }
    if (kind === 'rent-receipt') out.push('For an HRA claim: one receipt per month, the landlord’s PAN when the rent is over ₹1,00,000 a year, and a revenue stamp for cash payments over ₹5,000.');
    if (kind === 'delivery-note' && code === 'IN') out.push('A delivery challan under Rule 55 of the CGST Rules, for goods moved without a tax invoice (job work, approval, branch transfer). An e-way bill may also be needed.');
    out.push('Check local requirements with your accountant. This is a document maker, not tax or legal advice.');
    return out;
  }

  /* =====================================================================
     Numbering: {YYYY} {YY} {MM} {DD} {FY} (India: 2026-27) and {#…#} for the sequence.
     Each resolved prefix counts on its own, so a new year or financial year starts again at 1.
     ===================================================================== */

  function resolvePattern(pattern, date) {
    var dt = isoOk(date) ? new Date(date + 'T12:00:00') : new Date();
    var p = String(pattern || '{####}');
    if (!/\{#+\}/.test(p)) p += '{###}';
    var iso = dt.getFullYear() + '-' + pad(dt.getMonth() + 1, 2) + '-' + pad(dt.getDate(), 2);
    return p.replace(/\{YYYY\}/g, String(dt.getFullYear())).replace(/\{YY\}/g, String(dt.getFullYear()).slice(2))
      .replace(/\{MM\}/g, pad(dt.getMonth() + 1, 2)).replace(/\{DD\}/g, pad(dt.getDate(), 2))
      .replace(/\{FY\}/g, financialYear(iso).replace(/^\d\d/, ''));
  }
  function formatSeq(resolved, n) {
    return resolved.replace(/\{(#+)\}/g, function (_, h) { return pad(n, h.length); }).slice(0, 60);
  }
  function scopeOf(resolved) { return resolved.replace(/\{#+\}/g, '#'); }

  /* =====================================================================
     The store: this device only (localStorage). Business profiles, clients, drafts, counters, preferences.
     ===================================================================== */

  var KEY = 'le-documents-v1';
  var mem = null;
  function emptyStore() { return { v: 1, profiles: [], clients: [], drafts: [], counters: {}, patterns: {}, prefs: {}, recent: {} }; }
  function load() {
    if (mem) return mem;
    var raw = null;
    try { raw = global.localStorage ? localStorage.getItem(KEY) : null; } catch (e) { raw = null; }
    var s = null;
    try { s = raw ? JSON.parse(raw) : null; } catch (e) { s = null; }
    mem = sanitizeStore(s);
    return mem;
  }
  function save() {
    try { if (global.localStorage) localStorage.setItem(KEY, JSON.stringify(mem)); return true; }
    catch (e) { return false; }
  }
  function safeImage(v) { return typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(v) && v.length < 1400000 ? v : ''; }
  function safeObj(o, max, depth) {
    depth = depth || 0;
    if (o == null || typeof o !== 'object' || depth > 4) return {};
    var out = {};
    Object.keys(o).slice(0, 80).forEach(function (k) {
      if (isBad(k) || !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k)) return;
      var v = o[k];
      if (typeof v === 'string') out[k] = /^data:image\//.test(v) ? safeImage(v) : str(v, max || 2000);
      else if (typeof v === 'number' && isFinite(v)) out[k] = v;
      else if (typeof v === 'boolean') out[k] = v;
      else if (Array.isArray(v)) out[k] = v.slice(0, 400).map(function (x) { return x && typeof x === 'object' ? safeObj(x, max, depth + 1) : str(x, 400); });
      else if (v && typeof v === 'object') out[k] = safeObj(v, max, depth + 1);
    });
    return out;
  }
  /* A document is plain data: strings, numbers, booleans, small objects and lists. Images are PNG/JPEG data URLs only. */
  function sanitizeDoc(x) {
    var o = safeObj(x, 4000);
    o.v = 1;
    o.id = str(o.id, 60) || uid('doc');
    if (!KINDS[o.kind]) o.kind = 'invoice';
    if (!COUNTRIES[o.country]) o.country = 'US';
    if (o.currency && !CURRENCIES[o.currency]) o.currency = COUNTRIES[o.country].cur;
    if (!o.currency) o.currency = COUNTRIES[o.country].cur;
    if (o.paper !== 'A4' && o.paper !== 'Letter') o.paper = COUNTRIES[o.country].paper;
    if (o.labels !== 'en' && o.labels !== 'local' && o.labels !== 'both') o.labels = 'en';
    ['items', 'earnings', 'deductions'].forEach(function (k) { if (!Array.isArray(o[k])) o[k] = []; });
    ['seller', 'buyer', 'shipTo', 'tax', 'sign', 'rent', 'employee', 'letter', 'ship'].forEach(function (k) { if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) o[k] = {}; });
    o.logo = safeImage(o.logo); o.signature = safeImage(o.signature);
    if (o.accent && !/^#[0-9A-Fa-f]{6}$/.test(o.accent)) o.accent = '';
    /* a header photo or texture: only the app's own stock library ("stock:<category>#n") or "none" */
    if (o.media && !/^(none|stock:[a-z-]{2,40}(#\d{1,3})?)$/.test(String(o.media))) o.media = '';
    if (o.stamp && !/^(paid|received|overdue|unpaid|draft|copy|void)$/.test(String(o.stamp))) o.stamp = '';
    if (o.watermark) o.watermark = str(o.watermark, 24);
    return o;
  }
  function sanitizeStore(s) {
    var o = emptyStore();
    if (!s || typeof s !== 'object') return o;
    if (Array.isArray(s.profiles)) o.profiles = s.profiles.slice(0, 20).map(function (p) { var q = safeObj(p, 2000); q.id = str(q.id, 60) || uid('me'); q.logo = safeImage(q.logo); q.signature = safeImage(q.signature); return q; });
    if (Array.isArray(s.clients)) o.clients = s.clients.slice(0, 2000).map(function (c) { var q = safeObj(c, 1000); q.id = str(q.id, 60) || uid('cl'); return q; }).filter(function (c) { return str(c.name, 200).trim(); });
    if (Array.isArray(s.drafts)) o.drafts = s.drafts.slice(0, 200).map(sanitizeDoc);
    if (s.counters && typeof s.counters === 'object') Object.keys(s.counters).slice(0, 400).forEach(function (k) { if (!isBad(k)) { var n = Math.floor(Number(s.counters[k])); if (n >= 0 && n < 1e9) o.counters[str(k, 80)] = n; } });
    if (s.patterns && typeof s.patterns === 'object') Object.keys(KINDS).forEach(function (k) { if (own(s.patterns, k)) o.patterns[k] = str(s.patterns[k], 60); });
    o.prefs = safeObj(s.prefs, 200);
    if (s.recent && typeof s.recent === 'object') Object.keys(s.recent).slice(0, 60).forEach(function (k) { if (!isBad(k) && /^[a-z-]{2,20}\|[A-Z]{2}$/.test(k)) o.recent[k] = safeObj(s.recent[k], 2000); });
    return o;
  }

  var store = {
    get: function () { return clone(load()); },
    bytes: function () { try { return (localStorage.getItem(KEY) || '').length * 2; } catch (e) { return 0; } },
    prefs: function (p) { var s = load(); if (p) { s.prefs = safeObj(Object.assign({}, s.prefs, p), 200); save(); } return clone(s.prefs); },
    profiles: function () { return clone(load().profiles); },
    saveProfile: function (p) {
      var s = load(), o = safeObj(p, 2000);
      o.id = str(o.id, 60) || uid('me'); o.logo = safeImage(p.logo); o.signature = safeImage(p.signature);
      var i = s.profiles.findIndex(function (x) { return x.id === o.id; });
      if (i >= 0) s.profiles[i] = o; else s.profiles.unshift(o);
      s.profiles = s.profiles.slice(0, 20);
      return save() ? clone(o) : null;
    },
    removeProfile: function (id) { var s = load(); s.profiles = s.profiles.filter(function (x) { return x.id !== id; }); save(); },
    clients: function () { return clone(load().clients); },
    saveClient: function (c) {
      var s = load(), o = safeObj(c, 1000);
      if (!str(o.name, 200).trim()) return null;
      o.id = str(o.id, 60) || uid('cl');
      var i = s.clients.findIndex(function (x) { return x.id === o.id || (String(x.name).toLowerCase() === String(o.name).toLowerCase() && (x.country || '') === (o.country || '')); });
      if (i >= 0) { o.id = s.clients[i].id; s.clients[i] = o; } else s.clients.push(o);
      s.clients.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      save();
      return clone(o);
    },
    removeClient: function (id) { var s = load(); s.clients = s.clients.filter(function (x) { return x.id !== id; }); save(); },
    drafts: function () { return clone(load().drafts).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); },
    draft: function (id) { var d0 = load().drafts.filter(function (x) { return x.id === id; })[0]; return d0 ? clone(d0) : null; },
    saveDraft: function (doc) {
      var s = load(), o = sanitizeDoc(doc);
      o.updated = Date.now();
      var i = s.drafts.findIndex(function (x) { return x.id === o.id; });
      if (i >= 0) s.drafts[i] = o; else s.drafts.unshift(o);
      s.drafts = s.drafts.slice(0, 200);
      if (!save()) { if (i < 0) s.drafts.shift(); return null; }
      return clone(o);
    },
    removeDraft: function (id) { var s = load(); s.drafts = s.drafts.filter(function (x) { return x.id !== id; }); save(); },
    pattern: function (kind, p) { var s = load(); if (p != null) { s.patterns[kind] = str(p, 60) || KINDS[kind].prefix; save(); } return s.patterns[kind] || (KINDS[kind] || KINDS.invoice).prefix; },
    peekNumber: function (kind, date) {
      var r = resolvePattern(store.pattern(kind), date);
      return formatSeq(r, (load().counters[kind + '|' + scopeOf(r)] || 0) + 1);
    },
    /* Records that a number was used; a hand-typed higher number moves the counter on. */
    useNumber: function (kind, number, date) {
      var s = load(), r = resolvePattern(store.pattern(kind), date), key = kind + '|' + scopeOf(r);
      var re = new RegExp('^' + r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(#+)\\\}/g, '(\\d+)') + '$');
      var m = re.exec(String(number || ''));
      var n = m ? Number(m[1]) : (s.counters[key] || 0) + 1;
      if (n > (s.counters[key] || 0)) { s.counters[key] = n; save(); }
      return s.counters[key];
    },
    counter: function (kind, date) { return load().counters[kind + '|' + scopeOf(resolvePattern(store.pattern(kind), date))] || 0; },
    /* the last finished document of a kind in a country, slimmed (memoryOf), so the next one starts from it */
    recent: function (kind, country) { var r = load().recent[kind + '|' + country]; return r ? clone(r) : null; },
    remember: function (kind, country, data) { var s = load(); if (!KINDS[kind] || !COUNTRIES[country]) return false; s.recent[kind + '|' + country] = safeObj(data, 2000); return save(); },
    eraseAll: function () { mem = emptyStore(); try { localStorage.removeItem(KEY); } catch (e) {} },
    _reset: function () { mem = null; }
  };

  /* =====================================================================
     New documents, with sensible defaults per country and kind. sample() fills invented example data.
     ===================================================================== */

  var DEFAULT_TERMS = {
    FR: 'Paiement à 30 jours. En cas de retard, pénalités au taux de trois fois le taux d’intérêt légal et indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 du Code de commerce). Pas d’escompte pour paiement anticipé.',
    DE: 'Zahlbar innerhalb von 14 Tagen ohne Abzug.',
    NL: 'Gelieve te betalen binnen 30 dagen onder vermelding van het factuurnummer.',
    JP: 'お振込手数料は貴社にてご負担ください。'
  };
  /* The shared business profile (LE.profile, le-profile.js, when that module is on the page) in the Documents shape:
     { name, address, email, phone, website, ids…, logo, signature, upi, iban, bic, accent, country }. Only used when
     it is for the same country (or says none). Documents' own saved profile is the fallback. */
  var PROFILE_IDS = ['gstin', 'pan', 'cin', 'lut', 'vat', 'taxNo', 'register', 'director', 'company', 'office', 'siret', 'rcs', 'capital', 'legal', 'kvk', 'abn', 'acn', 'ein', 'salesTaxId', 'bn', 'qst', 'pst', 'trn', 'license', 'uen', 'gstReg', 'jpReg', 'uscc', 'cnpj', 'ie', 'reg', 'state'];
  function sharedProfile(c) {
    var p = null;
    /* le-profile.js gives the Documents seller shape directly (LE.profile.toSeller) */
    if (LE.profile && typeof LE.profile.toSeller === 'function') {
      var t = null;
      try { if (!(LE.profile.isEmpty && LE.profile.isEmpty())) t = LE.profile.toSeller(); } catch (e) { t = null; }
      if (!t || !t.seller) return null;
      var tc = String(t.country || '').toUpperCase();
      if (tc && tc !== c) return null;
      var s0 = t.seller, o = { country: c };
      Object.keys(s0).forEach(function (k) { if (!isBad(k) && s0[k] != null && s0[k] !== '' && typeof s0[k] !== 'object') o[k === 'tradeName' ? 'trade' : k] = str(s0[k], k === 'address' ? 600 : 200); });
      if (o.trade && o.trade === o.name) delete o.trade;
      var bank = t.bank || {};
      o.logo = safeImage(t.logo); o.signature = safeImage(t.signature);
      o.upi = str(t.upi, 200); o.iban = str(bank.iban, 60); o.bic = str(bank.bic, 20);
      if (/^#[0-9A-Fa-f]{6}$/.test(String(t.accent || ''))) o.accent = String(t.accent).toUpperCase();
      return o.name ? o : null;
    }
    try { p = LE.profile && typeof LE.profile.get === 'function' ? LE.profile.get() : null; } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return null;
    var pc = String(p.country || '').toUpperCase();
    if (pc && pc !== c) return null;
    var ids = p.ids && typeof p.ids === 'object' ? p.ids : {};
    var addr = p.address;
    if (addr && typeof addr === 'object') addr = [addr.line1, addr.line2, [addr.postcode || addr.zip, addr.city].filter(Boolean).join(' '), addr.state, addr.country].filter(Boolean).join('\n');
    var out = { country: c, name: str(p.legalName || p.name, 200), address: str(addr, 600), email: str(p.email, 200), phone: str(p.phone, 60), website: str(p.website, 200) };
    if (p.legalName && p.name && p.legalName !== p.name) out.trade = str(p.name, 200);
    PROFILE_IDS.forEach(function (k) { var v = p[k] != null ? p[k] : ids[k]; if (v != null && v !== '') out[k] = str(v, 200); });
    if (!out.vat && (p.vatId || ids.vatId)) out.vat = str(p.vatId || ids.vatId, 200);
    out.logo = safeImage(p.logo); out.signature = safeImage(p.signature);
    out.upi = str(p.upi || p.upiId || '', 200); out.iban = str(p.iban || '', 60); out.bic = str(p.bic || '', 20); out.pixKey = str(p.pixKey || p.pix || '', 100);
    var col = Array.isArray(p.colors) ? p.colors[0] : p.colors && typeof p.colors === 'object' ? p.colors.primary || p.colors.accent : p.accent;
    if (/^#[0-9A-Fa-f]{6}$/.test(String(col || ''))) out.accent = String(col).toUpperCase();
    return out.name ? out : null;
  }
  var PROFILE_SKIP = { id: 1, logo: 1, signature: 1, country: 1, upi: 1, iban: 1, bic: 1, pixKey: 1, payCity: 1, accent: 1, logoRatio: 1, signRatio: 1 };
  function blank(kind, country) {
    var c = COUNTRIES[country] ? country : 'US', C = COUNTRIES[c], K = KINDS[kind] ? kind : 'invoice';
    var prefs = store.prefs(), date = isoToday();
    var own0 = store.profiles().filter(function (p) { return p.country === c; })[0];
    var prof = sharedProfile(c) || own0 || store.profiles()[0] || {};
    var seller = {};
    Object.keys(prof).forEach(function (k) { if (!PROFILE_SKIP[k]) seller[k] = prof[k]; });
    var doc = {
      id: uid('doc'), kind: K, country: c, currency: C.cur, paper: prefs.paper || C.paper, design: prefs.design || 'aurum', accent: '',
      labels: C.lang ? 'both' : 'en', number: '', date: date, terms: KINDS[K].due ? (c === 'IN' ? '15' : c === 'DE' ? '14' : '30') : '',
      seller: prof.country === c ? seller : {}, buyer: {}, shipTo: {}, items: [], tax: {}, sign: {},
      logo: prof.country === c ? prof.logo || '' : '', signature: prof.country === c ? prof.signature || '' : '', notes: '', roundTotal: !!C.roundTotal && (K === 'tax-invoice' || K === 'invoice'),
      words: C.words === 'indian' || C.cnUpper ? true : false
    };
    if (KINDS[K].items === 'sale' || KINDS[K].items === 'delivery') doc.items = [{ description: '', qty: '1', unit: '', price: '', rate: '', code: '' }];
    if (KINDS[K].items === 'packing') doc.items = [{ marks: '1', description: '', hs: '', qty: '', packages: '1', net: '', gross: '', dims: '' }];
    if (KINDS[K].items === 'statement') doc.items = [{ date: date, ref: '', description: '', debit: '', credit: '' }];
    if (KINDS[K].items === 'expense') doc.items = [{ date: date, category: 'Travel', description: '', amount: '' }];
    if (KINDS[K].items === 'time') doc.items = [{ date: date, project: '', hours: '' }];
    if (K === 'payslip') { doc.earnings = payslipRows(c, 'earn'); doc.deductions = payslipRows(c, 'deduct'); doc.period = date.slice(0, 7); }
    if (K === 'rent-receipt') { doc.rent = { months: '1', from: date.slice(0, 7), mode: 'Bank transfer' }; doc.words = true; }
    if (K === 'letter') doc.letter = { salutation: 'Dear', closing: c === 'US' ? 'Sincerely' : 'Yours sincerely' };
    if (C.tax.scheme === 'ca') doc.tax.province = 'ON';
    if (DEFAULT_TERMS[c] && (K === 'invoice' || K === 'tax-invoice')) doc.terms_text = DEFAULT_TERMS[c];
    /* the payment code (le-docs-pay.js): on by default when the profile already has the account id */
    if (prof.country === c && (prof.upi || prof.iban || prof.pixKey)) {
      var mine = (c === 'IN' && prof.upi) || ((c === 'DE' || c === 'FR' || c === 'NL') && prof.iban) || (c === 'BR' && prof.pixKey);
      doc.payQr = { on: !!mine && (K === 'invoice' || K === 'tax-invoice' || K === 'proforma' || K === 'quote' || K === 'estimate'), upi: prof.upi || '', iban: prof.iban || '', bic: prof.bic || '', pixKey: prof.pixKey || '', city: prof.payCity || '' };
    }
    if (prof.country === c && prof.accent && !doc.accent) doc.accent = prof.accent;
    if (prof.country === c && (prof.logoRatio || prof.signRatio)) { doc.logoRatio = prof.logoRatio; doc.signRatio = prof.signRatio; }
    if (K === 'quote' || K === 'estimate' || K === 'proforma') doc.valid = addDays(date, 30);
    doc.number = store.peekNumber(K, date);
    doc.due = KINDS[K].due ? addDays(date, Number(doc.terms) || 0) : '';
    return sanitizeDoc(doc);
  }
  function payslipRows(c, which) {
    var R = {
      IN: { earn: ['Basic salary', 'House rent allowance (HRA)', 'Special allowance', 'Conveyance allowance'], deduct: ['Provident fund (EPF)', 'Professional tax', 'Income tax (TDS)'] },
      US: { earn: ['Regular pay', 'Overtime'], deduct: ['Federal income tax', 'Social Security', 'Medicare', 'State income tax', '401(k)'] },
      GB: { earn: ['Basic pay', 'Overtime'], deduct: ['Income tax (PAYE)', 'National Insurance', 'Pension'] },
      CA: { earn: ['Regular pay', 'Vacation pay'], deduct: ['Federal income tax', 'Provincial income tax', 'CPP contributions', 'EI premiums'] },
      AU: { earn: ['Ordinary hours', 'Allowances'], deduct: ['PAYG withholding'] },
      DE: { earn: ['Grundgehalt (base salary)'], deduct: ['Lohnsteuer (income tax)', 'Solidaritätszuschlag', 'Krankenversicherung', 'Rentenversicherung', 'Arbeitslosenversicherung', 'Pflegeversicherung'] },
      FR: { earn: ['Salaire de base'], deduct: ['Cotisations sociales', 'CSG / CRDS', 'Prélèvement à la source'] },
      NL: { earn: ['Brutoloon (gross salary)'], deduct: ['Loonheffing (wage tax)', 'Pensioenpremie'] },
      JP: { earn: ['基本給 (base pay)', '通勤手当 (commuting)'], deduct: ['健康保険 (health insurance)', '厚生年金 (pension)', '雇用保険 (employment insurance)', '所得税 (income tax)', '住民税 (resident tax)'] },
      CN: { earn: ['基本工资 (base pay)', '津贴 (allowance)'], deduct: ['社会保险 (social insurance)', '住房公积金 (housing fund)', '个人所得税 (income tax)'] },
      BR: { earn: ['Salário base'], deduct: ['INSS', 'IRRF'] },
      AE: { earn: ['Basic salary', 'Housing allowance', 'Transport allowance'], deduct: ['Advances'] },
      SG: { earn: ['Basic salary', 'Allowances'], deduct: ['Employee CPF contribution'] },
      ZA: { earn: ['Basic salary'], deduct: ['PAYE', 'UIF'] }
    };
    var r = (R[c] || R.US)[which];
    return r.map(function (l) { return { label: l, amount: '', ytd: '' }; });
  }

  /* Invented example businesses (no real names) for the sample and the design gallery */
  var SAMPLE_PARTIES = {
    US: [{ name: 'Northwind Atelier LLC', address: '410 Hudson Street, Suite 8\nNew York, NY 10014', email: 'billing@northwind-atelier.example', phone: '+1 212 555 0148', ein: '12-3456789' }, { name: 'Calder & Reyes Partners', address: '88 Market Street\nSan Francisco, CA 94105' }],
    IN: [{ name: 'Saffron Loom Textiles Pvt Ltd', address: '14, Linking Road, Bandra West\nMumbai, Maharashtra 400050', email: 'accounts@saffronloom.example', phone: '+91 22 5550 1234', gstin: '27AAPFU0939F1ZV', pan: 'AAPFU0939F', state: '27' }, { name: 'Indigo Crescent Hotels LLP', address: '7, Residency Road\nBengaluru, Karnataka 560025', gstin: '29AABCT1332L1ZA', state: '29' }],
    GB: [{ name: 'Harrow & Finch Studio Ltd', address: '22 Clerkenwell Green\nLondon EC1R 0DP', email: 'accounts@harrowfinch.example', phone: '+44 20 7946 0321', vat: 'GB123456789', company: '09876543', office: '22 Clerkenwell Green, London EC1R 0DP' }, { name: 'Ashcombe Estates plc', address: '3 Queen Square\nBath BA1 2HA' }],
    CN: [{ name: 'Lumen Bay Trading Co., Ltd.', address: 'Room 1806, 88 Century Avenue\nPudong, Shanghai 200120', email: 'sales@lumenbay.example', phone: '+86 21 5555 0199', uscc: '91310115MA1H7XXX3Q' }, { name: 'Westerly Home Goods GmbH', address: 'Hafenstraße 12\n20457 Hamburg, Germany' }],
    DE: [{ name: 'Lindgren & Vogt GmbH', address: 'Torstraße 140\n10119 Berlin', email: 'rechnung@lindgren-vogt.example', phone: '+49 30 5550 7788', vat: 'DE123456789', taxNo: '30/123/45678', register: 'HRB 123456 B, AG Charlottenburg', director: 'Mara Lindgren' }, { name: 'Kessler Baukontor AG', address: 'Königsallee 30\n40212 Düsseldorf' }],
    FR: [{ name: 'Maison Ardent SAS', address: '18 rue de Turenne\n75004 Paris', email: 'factures@maison-ardent.example', phone: '+33 1 55 50 12 34', vat: 'FR32123456789', siret: '123 456 789 00012', rcs: 'RCS Paris 123 456 789', capital: '50 000 €', legal: 'SAS' }, { name: 'Hôtel Belvaux', address: '4 quai des Chartrons\n33000 Bordeaux' }],
    JP: [{ name: '横川デザイン株式会社 (Yokokawa Design K.K.)', address: '東京都港区南青山 3-1-5\nMinami-Aoyama 3-1-5, Minato-ku, Tokyo 107-0062', email: 'keiri@yokokawa.example', phone: '+81 3 5555 0123', jpReg: 'T1234567890123' }, { name: 'Shirakaba Foods Co., Ltd.', address: 'Kita 2-jo Nishi 4, Chuo-ku\nSapporo 060-0002' }],
    CA: [{ name: 'Maplecrest Design Inc.', address: '200 King Street West, Suite 900\nToronto, ON M5H 3T4', email: 'ar@maplecrest.example', phone: '+1 416 555 0170', bn: '123456789 RT0001' }, { name: 'Laurentide Outfitters Ltd.', address: '1250 Rue Peel\nMontréal, QC H3B 4W8' }],
    AU: [{ name: 'Coastal Fern Studio Pty Ltd', address: 'Level 4, 60 Margaret Street\nSydney NSW 2000', email: 'accounts@coastalfern.example', phone: '+61 2 5550 1188', abn: '51824753556', acn: '824 753 556' }, { name: 'Ironbark Civil Pty Ltd', address: '12 Eagle Street\nBrisbane QLD 4000' }],
    BR: [{ name: 'Atlântica Design Ltda.', address: 'Av. Paulista, 1500, conj. 92\nSão Paulo, SP 01310-200', email: 'financeiro@atlantica.example', phone: '+55 11 5555 0101', cnpj: '11.222.333/0001-81' }, { name: 'Serra Verde Hotelaria S.A.', address: 'Rua das Laranjeiras, 300\nRio de Janeiro, RJ 22240-003' }],
    AE: [{ name: 'Falcon Crest Interiors LLC', address: 'Office 1402, Bay Square 7\nBusiness Bay, Dubai', email: 'accounts@falconcrest.example', phone: '+971 4 555 0142', trn: '100123456700003' }, { name: 'Oasis Pearl Hospitality FZ-LLC', address: 'Al Maryah Island\nAbu Dhabi' }],
    SG: [{ name: 'Lion Gate Consulting Pte. Ltd.', address: '1 Raffles Place, #20-01\nSingapore 048616', email: 'finance@liongate.example', phone: '+65 6555 0188', gstReg: '201912345A', uen: '201912345A' }, { name: 'Orchid Lane Retail Pte. Ltd.', address: '391 Orchard Road\nSingapore 238872' }],
    NL: [{ name: 'Grachtwerk B.V.', address: 'Keizersgracht 241\n1016 EA Amsterdam', email: 'facturen@grachtwerk.example', phone: '+31 20 555 0123', vat: 'NL123456789B01', kvk: '12345678' }, { name: 'Duinzicht Hospitality B.V.', address: 'Gevers Deynootplein 30\n2586 CK Den Haag' }],
    ZA: [{ name: 'Fynbos & Stone (Pty) Ltd', address: '35 Bree Street\nCape Town, 8001', email: 'accounts@fynbosstone.example', phone: '+27 21 555 0123', vat: '4123456789', reg: '2019/123456/07' }, { name: 'Highveld Logistics (Pty) Ltd', address: '144 Katherine Street, Sandton\nJohannesburg, 2196', vat: '4987654321' }]
  };
  var SAMPLE_ITEMS = {
    IN: [['Handloom silk sarees, Banarasi weave', '5007', '12', 'Nos', '8,450.00', '5'], ['Cotton table linen set (6 pieces)', '6302', '40', 'Set', '1,275.00', '5'], ['Design and sampling services', '998391', '1', 'Job', '45,000.00', '18']],
    JP: [['ブランドデザイン制作 (Brand design)', '', '1', '式', '480000', '10'], ['ケータリング (Catering, reduced rate)', '', '20', '食', '2500', '8', true], ['印刷物 (Printed matter)', '', '500', '部', '180', '10']],
    def: [['Brand identity design: logo, colour and type system', '', '1', '', '6,800.00'], ['Website design, 12 page templates', '', '12', 'page', '450.00'], ['Photography, half-day studio session', '', '1', 'day', '1,250.00']]
  };
  function sampleIban(cc, bban) {
    var r = (bban + cc + '00').replace(/[A-Z]/g, function (ch) { return String(ch.charCodeAt(0) - 55); }), rem = 0;
    for (var i = 0; i < r.length; i++) rem = (rem * 10 + Number(r.charAt(i))) % 97;
    return cc + pad(98 - rem, 2) + bban;
  }
  function sample(kind, country) {
    var doc = blank(kind, country), c = doc.country, P = SAMPLE_PARTIES[c] || SAMPLE_PARTIES.US;
    doc.seller = Object.assign({}, P[0]); doc.buyer = Object.assign({}, P[1]);
    if (c === 'IN') { doc.buyer.gstin = P[1].gstin; doc.tax.pos = P[1].state; }
    var dec = CURRENCIES[doc.currency].dec;
    var adapt = function (v) {
      if (dec === 0) return v;
      if (COUNTRIES[c].num.d === ',') return v.replace(/,/g, '\u0001').replace(/\./g, ',').replace(/\u0001/g, '.');
      return v;
    };
    var src = SAMPLE_ITEMS[c] || SAMPLE_ITEMS.def;
    if (c === 'US') src = SAMPLE_ITEMS.def.map(function (r) { return r.slice(0, 5).concat(['8.875']); });
    var K = KINDS[doc.kind].items;
    if (K === 'sale' || K === 'delivery') {
      doc.items = src.map(function (r) { return { description: r[0], code: r[1], qty: r[2], unit: r[3], price: adapt(r[4]), rate: r[5] || '', reduced: !!r[6] }; });
      if (c === 'IN' && doc.kind !== 'tax-invoice' && doc.kind !== 'credit-note' && doc.kind !== 'delivery-note') doc.items.forEach(function (x) { x.code = ''; });
    }
    if (K === 'packing') doc.items = [
      { marks: 'NW/01-04', description: 'Ceramic tableware, boxed sets', hs: '6912.00', qty: '96 sets', packages: '4', net: '182.4', gross: '201.6', dims: '60x40x45' },
      { marks: 'NW/05-06', description: 'Linen napkins, folded', hs: '6302.53', qty: '600 pcs', packages: '2', net: '48.0', gross: '53.2', dims: '50x40x30' }];
    if (K === 'statement') { doc.opening = adapt('1,200.00'); doc.items = [
      { date: addDays(doc.date, -75), ref: 'INV-0412', description: 'Invoice', debit: adapt('4,800.00'), credit: '' },
      { date: addDays(doc.date, -50), ref: 'PMT', description: 'Payment, thank you', debit: '', credit: adapt('3,000.00') },
      { date: addDays(doc.date, -20), ref: 'INV-0438', description: 'Invoice', debit: adapt('2,650.00'), credit: '' },
      { date: addDays(doc.date, -5), ref: 'CN-0021', description: 'Credit note', debit: '', credit: adapt('150.00') }]; }
    if (K === 'expense') doc.items = [
      { date: addDays(doc.date, -6), category: 'Travel', description: 'Return rail fare to client workshop', amount: adapt('184.50') },
      { date: addDays(doc.date, -6), category: 'Meals', description: 'Working lunch with client team (4)', amount: adapt('96.20') },
      { date: addDays(doc.date, -5), category: 'Lodging', description: 'Hotel, one night', amount: adapt('212.00') }];
    if (K === 'time') { doc.rate = adapt(dec ? '95.00' : '9500'); doc.items = [
      { date: addDays(doc.date, -4), project: 'Discovery workshop and notes', hours: '6.5' },
      { date: addDays(doc.date, -3), project: 'Wireframes, checkout flow', hours: '7.25' },
      { date: addDays(doc.date, -2), project: 'Design review and revisions', hours: '4' }]; doc.employee = { name: 'Alex Morgan' }; }
    if (doc.kind === 'payslip') {
      doc.employee = { name: c === 'IN' ? 'Ananya Rao' : 'Alex Morgan', id: 'E-1042', title: 'Senior Designer', department: 'Studio' };
      var amounts = { IN: [['42,000.00', '21,000.00', '14,600.00', '1,600.00'], ['5,040.00', '200.00', '6,180.00']], US: [['6,250.00', '410.00'], ['812.40', '412.92', '96.57', '318.25', '375.00']], GB: [['3,750.00', '180.00'], ['545.20', '201.84', '187.50']] };
      var am = amounts[c] || amounts.US;
      doc.earnings.forEach(function (e, i) { e.amount = adapt(am[0][i] || am[0][am[0].length - 1]); });
      doc.deductions.forEach(function (e, i) { e.amount = adapt(am[1][i] || '50.00'); });
      if (dec === 0) { doc.earnings.forEach(function (e) { e.amount = '320000'; }); doc.deductions.forEach(function (e) { e.amount = '12000'; }); }
    }
    if (doc.kind === 'rent-receipt') doc.rent = { tenant: 'Ananya Rao', landlord: 'R. K. Menon', landlordPan: 'ABCPM1234K', property: 'Flat 302, Palm Grove Apartments, 12th Main, Indiranagar, Bengaluru 560038', amount: '28,000.00', months: '3', from: doc.date.slice(0, 7), mode: 'Bank transfer (NEFT)' };
    if (doc.kind === 'rent-receipt') doc.seller = { name: 'R. K. Menon' };
    if (doc.kind === 'letter') doc.letter = { subject: 'Proposal for the spring collection launch', salutation: 'Dear Ms Reyes', closing: c === 'US' ? 'Sincerely' : 'Yours sincerely',
      body: 'Thank you for meeting with us last week. As discussed, we would be delighted to lead the creative direction for the spring collection launch.\n\nThe enclosed proposal sets out the scope, a timeline of eight weeks from approval, and the fees. We have kept the first phase deliberately small so that your team can see the direction before committing to production.\n\nIf you would like to change anything, I would be glad to talk it through at a time that suits you.' };
    if (doc.kind === 'credit-note') { doc.original = 'INV-' + doc.date.slice(0, 4) + '-0007'; doc.reason = 'Returned goods'; doc.items = doc.items.slice(0, 1); }
    if (doc.kind === 'receipt') { doc.items = doc.items.slice(0, 2); doc.payMode = 'Bank transfer'; }
    if (doc.kind === 'delivery-note') doc.items.forEach(function (x) { x.price = c === 'IN' ? x.price : ''; });
    doc.notes = c === 'JP' ? '' : 'Thank you for your business.';
    doc.payment = c === 'IN' ? 'Bank: Example Bank, Fort branch\nA/c no. 001234567890 · IFSC EXMP0000123\nUPI: saffronloom@examplebank' : c === 'GB' ? 'Account name: Harrow & Finch Studio Ltd\nSort code 12-34-56 · Account 12345678' : c === 'JP' ? '例銀行 青山支店 普通 1234567 ヨコカワデザイン(カ' : (c === 'DE' || c === 'FR' || c === 'NL') ? 'IBAN DE00 1234 5678 9012 3456 78 · BIC EXAMPLEXXX' : 'Bank transfer to account 000123456789';
    if (c === 'FR' || c === 'NL') doc.payment = doc.payment.replace('DE00', c + '00');
    /* example payment codes: an invented UPI id, an IBAN with valid check digits but bank code zero, an example Pix key */
    var fakeIban = { DE: sampleIban('DE', '000000000123456789'), FR: sampleIban('FR', '00000000000123456789000'), NL: sampleIban('NL', 'TEST0123456789') }[c];
    if (fakeIban) doc.payment = 'IBAN ' + fakeIban.replace(/(.{4})/g, '$1 ').trim();
    var payKinds = { invoice: 1, 'tax-invoice': 1, proforma: 1, quote: 1, estimate: 1 };
    if (payKinds[doc.kind] && (c === 'IN' || fakeIban || c === 'BR')) doc.payQr = { on: true, upi: c === 'IN' ? 'saffronloom@examplebank' : '', iban: fakeIban || '', bic: '', pixKey: c === 'BR' ? 'financeiro@atlantica.example' : '', city: c === 'BR' ? 'Sao Paulo' : '' };
    doc.sign = { name: doc.kind === 'rent-receipt' ? 'R. K. Menon' : 'Mara Lindgren', title: 'Director' };
    if (c === 'IN') doc.sign = { name: doc.kind === 'rent-receipt' ? 'R. K. Menon' : 'Ravi Kapoor', title: doc.kind === 'rent-receipt' ? 'Landlord' : 'Authorised signatory' };
    doc.supplyDate = doc.date;
    doc.reference = doc.kind === 'purchase-order' ? '' : 'PO-7781';
    return sanitizeDoc(doc);
  }

  /* =====================================================================
     Starting points: what a finished document leaves behind for the next one (memoryOf), and a ready-looking new
     document (prefill): the business profile, plus the previous document's client, lines and terms when there is
     one, else invented sample data marked sampleMark (a "SAMPLE" watermark) until the person makes it theirs.
     ===================================================================== */
  var CARRY = ['buyer', 'shipTo', 'currency', 'design', 'accent', 'labels', 'paper', 'terms_text', 'notes', 'payment', 'sign', 'media', 'words', 'roundTotal', 'dateStyle', 'printSafe', 'stampStyle'];
  function memoryOf(doc) {
    doc = sanitizeDoc(doc);
    var K = KINDS[doc.kind].items, m = { kind: doc.kind, country: doc.country, when: Date.now() };
    CARRY.forEach(function (k) { if (doc[k] != null && doc[k] !== '') m[k] = clone(doc[k]); });
    if (doc.due && doc.date) m.dueDays = daysBetween(doc.date, doc.due);
    if (doc.valid && doc.date) m.validDays = daysBetween(doc.date, doc.valid);
    if (doc.tax) m.tax = { pos: doc.tax.pos || '', province: doc.tax.province || '', inclusive: !!doc.tax.inclusive };
    if (doc.payQr) m.payQr = { on: !!doc.payQr.on };
    if (K === 'sale' || K === 'delivery' || K === 'packing' || K === 'expense' || K === 'time') m.items = clone(doc.items).filter(function (x) { return x && (x.description || x.project || x.amount || x.price); }).slice(0, 40);
    if (K === 'payslip') { m.employee = clone(doc.employee); m.earnings = clone(doc.earnings); m.deductions = clone(doc.deductions); }
    if (K === 'time' || K === 'expense') { m.employee = clone(doc.employee); m.rate = doc.rate; }
    if (doc.kind === 'rent-receipt') m.rent = clone(doc.rent);
    if (doc.kind === 'letter') m.letter = { salutation: (doc.letter || {}).salutation || '', closing: (doc.letter || {}).closing || '' };
    return m;
  }
  /* The previous document of this kind: LE.profile.recent(kind) (the shared business profile, when it offers it),
     else Documents' own memory. Either may be one object or a list (newest first). */
  function previous(kind, country) {
    var r = null;
    try { if (LE.profile && typeof LE.profile.recent === 'function') r = LE.profile.recent(kind); } catch (e) { r = null; }
    if (Array.isArray(r)) r = r.filter(function (x) { return x && typeof x === 'object' && (!x.country || x.country === country); })[0] || null;
    if (r && typeof r === 'object' && r.data && typeof r.data === 'object') r = r.data;
    if (r && typeof r === 'object' && (!r.country || r.country === country)) return safeObj(r, 2000);
    return store.recent(kind, country);
  }
  function prefill(kind, country) {
    var doc = blank(kind, country), c = doc.country, K = KINDS[doc.kind].items;
    var prev = previous(doc.kind, c);
    var hasSeller = !!(doc.seller && doc.seller.name);
    if (prev) {
      CARRY.forEach(function (k) { if (prev[k] != null && prev[k] !== '') doc[k] = clone(prev[k]); });
      if (Array.isArray(prev.items) && prev.items.length) doc.items = clone(prev.items).map(function (x) { var y = Object.assign({}, x); if (K === 'expense' || K === 'time' || K === 'statement') y.date = doc.date; return y; });
      ['employee', 'earnings', 'deductions', 'rate'].forEach(function (k) { if (prev[k] != null) doc[k] = clone(prev[k]); });
      if (prev.rent) { doc.rent = clone(prev.rent); var nx = addDays(String(prev.rent.from || doc.date.slice(0, 7)) + '-01', 31 * Math.max(1, Number(prev.rent.months) || 1)); if (nx) doc.rent.from = nx.slice(0, 7); }
      if (prev.letter) doc.letter = Object.assign({}, doc.letter, prev.letter);
      if (prev.tax) doc.tax = Object.assign({}, doc.tax, prev.tax);
      if (prev.payQr && doc.payQr) doc.payQr.on = !!prev.payQr.on;
      if (KINDS[doc.kind].due && prev.dueDays != null && prev.dueDays >= 0) { doc.terms = String(prev.dueDays); doc.due = addDays(doc.date, prev.dueDays); }
      if (KINDS[doc.kind].valid && prev.validDays > 0) doc.valid = addDays(doc.date, prev.validDays);
      if (doc.kind === 'credit-note' || doc.kind === 'receipt') doc.items = doc.items.slice(0, 3);
      return { doc: sanitizeDoc(doc), source: 'previous' };
    }
    var s = sample(doc.kind, c);
    /* the person's own business stays; everything else is example data, clearly marked */
    var keepSeller = hasSeller ? { seller: doc.seller, logo: doc.logo, logoRatio: doc.logoRatio, signature: doc.signature, signRatio: doc.signRatio, accent: doc.accent, payQr: doc.payQr || { on: false } } : null;
    s.id = doc.id; s.number = doc.number; s.design = doc.design; s.paper = doc.paper;
    if (keepSeller) {
      Object.keys(keepSeller).forEach(function (k) { if (keepSeller[k] != null && keepSeller[k] !== '') s[k] = keepSeller[k]; });
      if (doc.payQr && doc.payQr.on) s.payment = '';
      s.sign = { name: '', title: c === 'IN' ? 'Authorised signatory' : '' };
      if (doc.kind === 'rent-receipt') s.seller = doc.seller;
    }
    s.sampleMark = true;
    return { doc: sanitizeDoc(s), source: 'sample', ownSeller: hasSeller };
  }
  /* "Clear sample": keep the business, empty the example client, lines and notes */
  function clearSample(doc, ownSeller) {
    var b = blank(doc.kind, doc.country), keep = ['id', 'number', 'date', 'due', 'valid', 'design', 'paper', 'accent', 'labels', 'media', 'stamp', 'watermark'];
    keep.forEach(function (k) { if (doc[k] != null) b[k] = doc[k]; });
    if (ownSeller) { b.seller = doc.seller; b.logo = doc.logo; b.logoRatio = doc.logoRatio; b.signature = doc.signature; b.signRatio = doc.signRatio; b.payQr = doc.payQr; }
    b.sampleMark = false;
    return sanitizeDoc(b);
  }

  LE.docs = {
    version: 1,
    memoryOf: memoryOf, previous: previous, prefill: prefill, clearSample: clearSample,
    COUNTRIES: COUNTRIES, COUNTRY_ORDER: COUNTRY_ORDER, CURRENCIES: CURRENCIES, KINDS: KINDS, KIND_ORDER: KIND_ORDER, IN_STATES: IN_STATES,
    CA_PROVINCES: CA_PROVINCES, LANGS: LANGS, EN: EN, LOCAL: LOCAL, LOCAL_TITLES: LOCAL_TITLES, PHRASES: PHRASES,
    kindsFor: kindsFor, kindTitle: kindTitle, label: label, greeting: greeting, GREETINGS: GREETINGS, title: title, suggestCountry: suggestCountry,
    parseAmount: parseAmount, parseQty: parseQty, parseRate: parseRate, parseFixed: parseFixed, mulDiv: mulDiv, roundDiv: roundDiv, allocate: allocate,
    formatNumber: formatNumber, formatQty: formatQty, formatRate: formatRate, money: money, decimalsOf: decimalsOf, styleOf: styleOf,
    formatDate: formatDate, monthName: monthName, isoToday: isoToday, addDays: addDays, isoOk: isoOk, financialYear: financialYear,
    numberWords: numberWords, amountWords: amountWords, cnUpper: cnUpper,
    totals: totals, hsnSummary: hsnSummary, payslipTotals: payslipTotals, expenseTotals: expenseTotals, timeTotals: timeTotals,
    packingTotals: packingTotals, statementTotals: statementTotals, inSplit: inSplit, caParts: caParts,
    gstinOk: gstinOk, abnOk: abnOk, cnpjOk: cnpjOk, idOk: idOk, idHint: idHint, check: check, notes: notes,
    resolvePattern: resolvePattern, formatSeq: formatSeq, store: store, blank: blank, sample: sample, sharedProfile: sharedProfile, sanitize: sanitizeDoc, clone: clone, uid: uid, str: str
  };
})(typeof window !== 'undefined' ? window : globalThis);

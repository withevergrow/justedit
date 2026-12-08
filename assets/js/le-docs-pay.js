/* JustEdit documents: payment codes printed on invoices, quotes and proforma invoices (LE.docsPay).
   docs/DOCUMENTS.md "Payment codes". Three published standards, each built from the person's own details and checked:
   - India, UPI: the NPCI deep link upi://pay?pa=&pn=&am=&cu=INR&tn= (the same string as the QR tool and the
     Scan to pay maker build: LE.qr.encode('pay') / LE.makers.payPayload). Amount = what is due, tn = the number.
   - Germany, France, Netherlands, EPC QR (European Payments Council EPC069-12, version 002, UTF-8, SEPA credit
     transfer). Read by most European banking apps. Amount in EUR, the document number as the remittance text.
   - Brazil, Pix "copia e cola" (BCB Manual de Padrões para Iniciação do Pix, static BR Code, EMV QRCPS-MPM TLV with a
     CRC-16/CCITT-FALSE checksum). Printed as a code and as the text to paste.
   Singapore's PayNow is not offered: its QR specification (SGQR) is not public and the open implementations disagree.
   Nothing is sent anywhere; no scheme logos or marks are drawn. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var D = LE.docs;
  if (LE.docsPay) return;

  var KINDS = { 'tax-invoice': 1, invoice: 1, proforma: 1, quote: 1, estimate: 1 };
  var METHOD_BY_COUNTRY = { IN: 'upi', DE: 'epc', FR: 'epc', NL: 'epc', BR: 'pix' };
  var CURRENCY = { upi: 'INR', epc: 'EUR', pix: 'BRL' };
  var UPI_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/;
  var BIC_RE = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
  /* IBAN lengths (ISO 13616 registry) for the SEPA countries */
  var IBAN_LEN = { AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GI: 23, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, VA: 22 };

  function str(v) { return String(v == null ? '' : v); }
  function utf8Len(s) { try { return new TextEncoder().encode(s).length; } catch (e) { return unescape(encodeURIComponent(s)).length; } }
  /* plain ASCII for the EMV fields (Pix asks for it): accents dropped, anything else removed */
  function ascii(s) { return str(s).normalize ? str(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '').trim() : str(s).replace(/[^\x20-\x7E]/g, '').trim(); }
  function minorText(minor, dec) { var neg = minor < 0, v = Math.abs(minor), p = Math.pow(10, dec), i = Math.floor(v / p), f = v % p; return (neg ? '-' : '') + i + (dec ? '.' + String(p + f).slice(1) : ''); }

  /* ---------- checks ---------- */
  function ibanClean(s) { return str(s).replace(/\s+/g, '').toUpperCase(); }
  function ibanOk(s) {
    var v = ibanClean(s);
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(v)) return false;
    if (IBAN_LEN[v.slice(0, 2)] && IBAN_LEN[v.slice(0, 2)] !== v.length) return false;
    var r = v.slice(4) + v.slice(0, 4), rem = 0;
    for (var i = 0; i < r.length; i++) { var c = r.charCodeAt(i), n = c >= 65 ? String(c - 55) : r.charAt(i); for (var k = 0; k < n.length; k++) rem = (rem * 10 + Number(n.charAt(k))) % 97; }
    return rem === 1;
  }
  function ibanFormat(s) { return ibanClean(s).replace(/(.{4})/g, '$1 ').trim(); }
  function bicOk(s) { return BIC_RE.test(str(s).replace(/\s+/g, '').toUpperCase()); }
  function upiOk(s) { return UPI_RE.test(str(s).trim()); }
  /* Pix keys: CPF (11 digits), CNPJ (14), e-mail, phone in E.164 (+55…), or a random key (UUID) */
  function pixKeyOk(s) {
    var v = str(s).trim();
    return /^\d{11}$/.test(v) || /^\d{14}$/.test(v) || /^\+[1-9]\d{10,13}$/.test(v) || /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 77 ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  }

  /* ---------- payloads ---------- */
  /* UPI. Same string as LE.qr.encode('pay'): pa as typed (safe characters only), pn and tn percent-encoded, am with
     two decimals, cu=INR. The QR tool caps a fixed amount at ₹1,00,000 (most apps' limit); an invoice may be larger,
     so above that the identical format is built here and the check warns. */
  function upi(o) {
    var id = str(o.id).trim(), name = str(o.name).trim().slice(0, 99), note = str(o.note).trim().slice(0, 80);
    if (!upiOk(id) || !name) return '';
    var am = o.amount > 0 ? minorText(o.amount, 2) : '';
    if (LE.qr && LE.qr.encode && (!am || o.amount <= 10000000)) {
      var r = LE.qr.encode('pay', { upiId: id, payee: name, amount: am, note: note });
      if (r.text) return r.text;
    }
    var s = 'upi://pay?pa=' + id + '&pn=' + encodeURIComponent(name);
    if (am) s += '&am=' + am;
    s += '&cu=INR';
    if (note) s += '&tn=' + encodeURIComponent(note);
    return s;
  }
  /* EPC069-12 v002: BCD / 002 / 1 (UTF-8) / SCT / BIC (optional in the EEA) / name (≤70) / IBAN / EUR amount /
     purpose (empty) / structured reference (empty) / unstructured remittance text (≤140). Max 331 bytes, QR level M. */
  function epc(o) {
    var iban = ibanClean(o.iban), bic = str(o.bic).replace(/\s+/g, '').toUpperCase(), name = str(o.name).replace(/[\r\n]+/g, ' ').trim().slice(0, 70);
    if (!ibanOk(iban) || !name || (bic && !bicOk(bic))) return '';
    if (o.amount > 99999999999) return '';
    var text = str(o.text).replace(/[\r\n]+/g, ' ').trim().slice(0, 140);
    var lines = ['BCD', '002', '1', 'SCT', bic, name, iban, o.amount > 0 ? 'EUR' + minorText(o.amount, 2) : '', '', '', text];
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    var s = lines.join('\n');
    return utf8Len(s) <= 331 ? s : '';
  }
  /* EMV TLV: id (2) + length (2, characters) + value */
  function tlv(id, v) { v = str(v); return id + (v.length < 10 ? '0' : '') + v.length + v; }
  /* CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), four upper-case hex digits */
  function crc16(s) {
    var crc = 0xFFFF;
    for (var i = 0; i < s.length; i++) {
      crc ^= (s.charCodeAt(i) & 0xFF) << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return ('000' + crc.toString(16).toUpperCase()).slice(-4);
  }
  /* Pix static BR Code: 00 format "01", 26 (GUI br.gov.bcb.pix, 01 key), 52 "0000", 53 "986", 54 amount, 58 "BR",
     59 name (≤25), 60 city (≤15), 62 (05 txid ≤25, letters and digits, "***" when none), 63 CRC. */
  function pix(o) {
    var key = str(o.key).trim(), name = ascii(o.name).slice(0, 25).trim(), city = ascii(o.city).slice(0, 15).trim();
    if (!pixKeyOk(key) || !name || !city) return '';
    var txid = ascii(o.txid).replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    var s = tlv('00', '01') + tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', key)) + tlv('52', '0000') + tlv('53', '986');
    if (o.amount > 0) s += tlv('54', minorText(o.amount, 2));
    s += tlv('58', 'BR') + tlv('59', name) + tlv('60', city) + tlv('62', tlv('05', txid)) + '6304';
    return s + crc16(s);
  }
  /* parse an EMV TLV string (tests, and a self-check before printing) */
  function parseTlv(s) {
    var out = {}, i = 0;
    while (i + 4 <= s.length) { var id = s.substr(i, 2), n = Number(s.substr(i + 2, 2)); if (isNaN(n)) return null; out[id] = s.substr(i + 4, n); i += 4 + n; }
    return i === s.length ? out : null;
  }

  /* ---------- per document ---------- */
  var TEXT = {
    upi: { en: ['Pay by UPI', 'Scan with any UPI app', 'UPI ID'] },
    epc: { en: ['Pay by bank transfer', 'Scan with your banking app', 'IBAN'], de: ['Bezahlen per Überweisung', 'Mit der Banking-App scannen', 'IBAN'], fr: ['Payer par virement', 'Scannez avec votre application bancaire', 'IBAN'], nl: ['Betalen per overboeking', 'Scan met je bankapp', 'IBAN'] },
    pix: { en: ['Pay with Pix', 'Scan with your bank app, or paste the code', 'Pix key'], pt: ['Pague com Pix', 'Escaneie com o app do seu banco ou use o copia e cola', 'Chave Pix'] }
  };
  function texts(method, lang, labels) {
    var t = TEXT[method], en = t.en, loc = lang && t[lang];
    if (!loc || labels === 'en') return { title: en[0], sub: en[1], idLabel: en[2], title2: null };
    if (labels === 'local') return { title: loc[0], sub: loc[1], idLabel: loc[2], title2: null };
    return { title: loc[0], sub: loc[1], idLabel: loc[2], title2: en[0] };
  }
  function methodFor(doc) { return METHOD_BY_COUNTRY[doc && doc.country] || ''; }
  function offered(doc) { return !!methodFor(doc) && !!KINDS[doc.kind]; }
  function amountFor(doc, t) { t = t || D.totals(doc); var k = doc.kind; return k === 'invoice' || k === 'tax-invoice' ? t.due : t.total; }
  /* payload(doc) → { method, text, amount, id, title, sub, idLabel, problems[] } or null when the block is off */
  function payload(doc, t) {
    var q = doc && doc.payQr;
    if (!q || !q.on || !offered(doc)) return null;
    var m = methodFor(doc), C = (D.COUNTRIES[doc.country] || {}), probs = [];
    t = t || D.totals(doc);
    var amount = amountFor(doc, t), seller = doc.seller || {};
    var name = str(q.name).trim() || str(seller.name).trim();
    if (doc.currency !== CURRENCY[m]) probs.push({ id: 'pay-currency', text: 'The payment code is for ' + CURRENCY[m] + ' only. Switch the currency to ' + CURRENCY[m] + ' or turn the code off.' });
    var text = '', id = '';
    if (m === 'upi') {
      id = str(q.upi).trim();
      if (!id) probs.push({ id: 'pay-id', text: 'Add your UPI ID (like yourname@bank) for the payment code.' });
      else if (!upiOk(id)) probs.push({ id: 'pay-id', text: 'The UPI ID looks wrong: it is letters, digits, dots or dashes, then @ and the bank handle.' });
      if (amount > 10000000) probs.push({ id: 'pay-limit', level: 'tip', text: 'Above ₹1,00,000 many payers hit their UPI limit for one payment. Add bank details too.' });
      text = upi({ id: id, name: name, amount: amount, note: doc.number });
    } else if (m === 'epc') {
      id = str(q.iban).trim();
      if (!id) probs.push({ id: 'pay-id', text: 'Add your IBAN for the payment code.' });
      else if (!ibanOk(id)) probs.push({ id: 'pay-id', text: 'The IBAN does not check out (its check digits are wrong). Copy it again from your bank.' });
      if (q.bic && !bicOk(q.bic)) probs.push({ id: 'pay-bic', text: 'The BIC is 8 or 11 letters and digits, like ABCDDEFFXXX. Leave it empty if you are not sure.' });
      text = epc({ iban: id, bic: q.bic, name: name, amount: amount, text: [D.title(doc.kind, doc.country, 'en').a, doc.number].filter(Boolean).join(' ') });
      id = ibanOk(id) ? ibanFormat(id) : id;
    } else if (m === 'pix') {
      id = str(q.pixKey).trim();
      if (!id) probs.push({ id: 'pay-id', text: 'Add your Pix key (CPF, CNPJ, e-mail, phone with +55, or random key).' });
      else if (!pixKeyOk(id)) probs.push({ id: 'pay-id', text: 'The Pix key looks wrong. Use digits only for CPF/CNPJ and +55… for a phone.' });
      if (!str(q.city).trim()) probs.push({ id: 'pay-city', text: 'Add the city of the account holder for the Pix code.' });
      text = pix({ key: id, name: name, city: q.city, amount: amount, txid: doc.number });
    }
    if (!name) probs.push({ id: 'pay-name', text: 'Add your business name: payers see it before they pay.' });
    if (doc.currency !== CURRENCY[m]) text = '';
    var tx = texts(m, C.lang, doc.labels);
    return { method: m, text: text, amount: amount, id: id, name: name, currency: CURRENCY[m], title: tx.title, title2: tx.title2, sub: tx.sub, idLabel: tx.idLabel, problems: probs };
  }
  /* requirement-check rows, the same shape as LE.docs.check */
  function check(doc) {
    var p = payload(doc);
    if (!p) return [];
    var out = p.problems.map(function (x) { return { id: x.id, ok: false, level: x.level || 'need', text: x.text }; });
    if (p.text) out.push({ id: 'pay-ok', ok: true, text: 'Payment code ready: it holds ' + D.money(p.amount, doc) + ' and ' + (doc.number || 'no number') + '.' });
    return out;
  }

  /* ---------- drawing: the code as one vector path ---------- */
  /* qrPath(text, x, y, size) → { d, n, module } : dark modules merged into horizontal runs, quiet zone of 4 around
     (the caller paints the white square x, y, size, size). EC level M (EPC requires it; it suits UPI and Pix). */
  function qrPath(text, x, y, size) {
    var m = LE.qr.matrix(text, { ec: 'M' }), n = m.n, q = 4, s = size / (n + 2 * q), out = [];
    function r(v) { return Math.round(v * 1000) / 1000; }
    for (var row = 0; row < n; row++) {
      var c = 0;
      while (c < n) {
        if (!m.rows[row][c]) { c++; continue; }
        var start = c; while (c < n && m.rows[row][c]) c++;
        var x0 = x + (start + q) * s, y0 = y + (row + q) * s;
        out.push('M' + r(x0) + ' ' + r(y0) + 'H' + r(x0 + (c - start) * s) + 'V' + r(y0 + s) + 'H' + r(x0) + 'Z');
      }
    }
    return { d: out.join(''), n: n, module: s, version: m.version };
  }
  /* What the layout needs before drawing: the QR engine and its encoder (both on demand). */
  function ready(lazy) {
    if (LE.qr && global.qrcode) return Promise.resolve();
    return (LE.qr ? Promise.resolve() : lazy('assets/js/le-qr.js')).then(function () { return LE.qr.ready(); });
  }

  /* selfTest(text) → Promise<boolean>: the code as drawn on the page, rasterised and read back with jsQR */
  function selfTest(text) {
    if (!LE.qr || !LE.qr.readBack) return Promise.resolve(null);
    var p = qrPath(text, 0, 0, 100);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#FFFFFF"/><path d="' + p.d + '" fill="#111111"/></svg>';
    return LE.qr.readBack(svg, text, { widths: [300] }).then(function (r) { return !!(r && r.reads && r.reads.length && r.reads.every(Boolean)); });
  }

  LE.docsPay = {
    selfTest: selfTest,
    METHOD_BY_COUNTRY: METHOD_BY_COUNTRY, KINDS: KINDS, CURRENCY: CURRENCY,
    upi: upi, epc: epc, pix: pix, crc16: crc16, tlv: tlv, parseTlv: parseTlv, ibanOk: ibanOk, ibanFormat: ibanFormat, bicOk: bicOk, upiOk: upiOk, pixKeyOk: pixKeyOk,
    methodFor: methodFor, offered: offered, amountFor: amountFor, payload: payload, check: check, qrPath: qrPath, ready: ready, texts: texts
  };
})(typeof window !== 'undefined' ? window : globalThis);

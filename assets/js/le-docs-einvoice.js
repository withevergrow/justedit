/* JustEdit documents: structured e-invoice files (LE.docsEinvoice). docs/DOCUMENTS.md "E-invoice files".
   Made on the device from the same document and the same integer totals as the PDF. Nothing is sent or registered
   anywhere: the person uploads or sends the file themselves.
   - Factur-X 1.0 / ZUGFeRD 2.x, profile EN 16931 (DE, FR, NL): a PDF/A-3B with the UN/CEFACT CII D16B XML embedded as
     factur-x.xml (AFRelationship /Alternative), the Factur-X XMP extension schema and an sRGB output intent.
   - XRechnung 3.0, UBL 2.1 Invoice syntax (DE): the CIUS on EN 16931 for German public buyers (Leitweg-ID).
   - India, GST e-invoice JSON (schema INV-01, version 1.1) for upload to the Invoice Registration Portal (IRP),
     which assigns the IRN and signs the QR. This file is unsigned input, not an e-invoice by itself.
   check*() functions apply the structure (element order, required elements, code lists) and the arithmetic business
   rules of EN 16931 (BR-CO-10…16, BR-S-08/09), XRechnung (BR-DE-1…16) and the IRP (value checks). They are not the
   official XSD/Schematron runs; see the doc for what that means. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var D = LE.docs;
  if (!D || LE.docsEinvoice) return;

  function str(v) { return String(v == null ? '' : v); }
  function x(s) { return str(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function amt(minor) { var neg = minor < 0, v = Math.abs(minor), i = Math.floor(v / 100), f = v % 100; return (neg ? '-' : '') + i + '.' + (f < 10 ? '0' : '') + f; }
  function qty(milli) { var neg = milli < 0, v = Math.abs(milli), i = Math.floor(v / 1000), f = v % 1000; var s = f ? (i + '.' + String(1000 + f).slice(1)).replace(/0+$/, '') : String(i); return (neg ? '-' : '') + s; }
  function rateText(rm) { return qty(rm); }
  function d8(iso) { return str(iso).replace(/-/g, ''); }

  /* ---------- the model: one normalised invoice for CII, UBL and checks ---------- */
  var COUNTRY_NAMES = { germany: 'DE', deutschland: 'DE', france: 'FR', netherlands: 'NL', nederland: 'NL', 'the netherlands': 'NL', belgium: 'BE', belgique: 'BE', 'belgië': 'BE', austria: 'AT', 'österreich': 'AT', italy: 'IT', italia: 'IT', spain: 'ES', 'españa': 'ES', luxembourg: 'LU', switzerland: 'CH', schweiz: 'CH', suisse: 'CH', 'united kingdom': 'GB', uk: 'GB', 'united states': 'US', usa: 'US', poland: 'PL', denmark: 'DK', sweden: 'SE', ireland: 'IE', portugal: 'PT', india: 'IN' };
  /* "Torstraße 140\n10119 Berlin" → { line1, line2, postcode, city, country } */
  function address(text, fallbackCountry) {
    var lines = str(text).split(/\r?\n/).map(function (l) { return l.trim().replace(/,$/, ''); }).filter(Boolean);
    var country = '';
    if (lines.length > 1 && COUNTRY_NAMES[lines[lines.length - 1].toLowerCase()]) country = COUNTRY_NAMES[lines.pop().toLowerCase()];
    var last = lines.length ? lines[lines.length - 1] : '', m, postcode = '', city = '';
    var tail = /,\s*([^,]+)$/.exec(last);
    if (tail && COUNTRY_NAMES[tail[1].toLowerCase()]) { country = country || COUNTRY_NAMES[tail[1].toLowerCase()]; last = last.slice(0, tail.index); }
    if ((m = /^(?:[A-Z]{1,2}-)?(\d{4}\s?[A-Z]{2}|\d{4,6})\s+(.+)$/.exec(last))) { postcode = m[1]; city = m[2]; lines.pop(); }
    else if ((m = /^(.+?)[,\s]+(\d{6})$/.exec(last))) { city = m[1].replace(/,.*$/, '').trim(); postcode = m[2]; lines.pop(); }
    else if (lines.length > 1) { city = lines.pop(); }
    return { line1: lines[0] || '', line2: lines.slice(1).join(', '), postcode: postcode, city: city, country: country || fallbackCountry || '' };
  }
  var UNITS = [[/^(h|hr|hrs|hour|hours|std|stunde|stunden|heure|heures|uur)\.?$/i, 'HUR'], [/^(d|day|days|tag|tage|jour|jours|dag|dagen)$/i, 'DAY'], [/^(month|months|monat|monate|mois|maand)$/i, 'MON'],
    [/^(kg|kgs|kilo|kilogram)$/i, 'KGM'], [/^(g|gram)$/i, 'GRM'], [/^(m|metre|meter|mtr)$/i, 'MTR'], [/^(m2|m²|sqm)$/i, 'MTK'], [/^(l|litre|liter|ltr)$/i, 'LTR'], [/^(km)$/i, 'KMT'],
    [/^(pc|pcs|piece|pieces|stk|stück|st|nos|no|pce|unit|units|page|pages)\.?$/i, 'H87'], [/^(set|sets)$/i, 'SET'], [/^(pauschal|flat|lump sum|forfait|job|lot)$/i, 'LS']];
  function unitCode(u) { u = str(u).trim(); for (var i = 0; i < UNITS.length; i++) if (UNITS[i][0].test(u)) return UNITS[i][1]; return 'C62'; }
  var SMALL_TEXT = { DE: 'Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG.', FR: 'TVA non applicable, art. 293 B du CGI.', NL: 'Vrijgesteld van btw (kleineondernemersregeling, KOR).' };
  function category(doc, t, rate) {
    var reason = (doc.tax || {}).reason;
    if (t.reverseCharge) return { code: 'AE', rate: 0, reason: 'Reverse charge', reasonCode: 'VATEX-EU-AE' };
    if (reason === 'ic') return { code: 'K', rate: 0, reason: 'Intra-Community supply', reasonCode: 'VATEX-EU-IC' };
    if (reason === 'export') return { code: 'G', rate: 0, reason: 'Export outside the EU', reasonCode: 'VATEX-EU-G' };
    if (reason === 'small') return { code: 'E', rate: 0, reason: SMALL_TEXT[doc.country] || 'Small business exemption' };
    if (reason === 'exempt') return { code: 'E', rate: 0, reason: str((doc.tax || {}).reasonText).trim() || 'Exempt supply' };
    return rate > 0 ? { code: 'S', rate: rate } : { code: 'Z', rate: 0 };
  }
  function ibanFrom(doc) {
    var q = doc.payQr || {};
    if (q.iban) return str(q.iban).replace(/\s+/g, '').toUpperCase();
    var m = /\b([A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?)\b/.exec(str(doc.payment));
    return m ? m[1].replace(/\s+/g, '') : '';
  }
  function bicFrom(doc) {
    var q = doc.payQr || {};
    if (q.bic) return str(q.bic).replace(/\s+/g, '').toUpperCase();
    var m = /\b(?:BIC|SWIFT)[:\s]*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/i.exec(str(doc.payment));
    return m ? m[1].toUpperCase() : '';
  }
  function model(doc) {
    doc = D.sanitize(doc);
    var t = D.totals(doc), s = doc.seller || {}, b = doc.buyer || {}, cc = doc.country;
    var lines = [], allowances = [], charges = [], cats = {}, order = [];
    function cat(rate) { var c = category(doc, t, rate), k = c.code + '|' + c.rate; if (!cats[k]) { cats[k] = Object.assign({ base: 0, amount: 0 }, c); order.push(k); } return cats[k]; }
    var all = t.lines.concat(t.shippingLine ? [t.shippingLine] : []);
    /* tax-inclusive prices: each rate's net is shared over its lines (exact), and the code uses a base quantity */
    var exNet = new Map();
    if (t.inclusive) t.groups.forEach(function (g) { var sh = D.allocate(g.base, g.lines.map(function (l) { return l.base; })); g.lines.forEach(function (l, i) { exNet.set(l, sh[i]); }); });
    all.forEach(function (l) {
      var c = cat(l.rate);
      var it = l.index >= 0 ? doc.items[l.index] || {} : {};
      if (l.shipping) { var sa = t.inclusive ? exNet.get(l) : l.net; charges.push({ amount: sa, reason: 'Shipping', cat: c }); c.base += sa; return; }
      if (t.inclusive) { var n = exNet.get(l); lines.push({ id: String(lines.length + 1), name: str(it.description).trim() || 'Item', code: str(it.code).trim(), note: str(it.note).trim(), qty: l.qty, unit: unitCode(it.unit), price: n, baseQty: l.qty, net: n, discount: 0, cat: c }); c.base += n; return; }
      lines.push({ id: String(lines.length + 1), name: str(it.description).trim() || 'Item', code: str(it.code).trim(), note: str(it.note).trim(), qty: l.qty, unit: unitCode(it.unit), price: l.price, baseQty: 0, net: l.net, discount: l.discount, cat: c });
      c.base += l.net;
      if (l.docDiscount) { var a = allowances.filter(function (x) { return x.cat === c; })[0]; if (!a) { a = { amount: 0, reason: 'Discount', cat: c }; allowances.push(a); } a.amount += l.docDiscount; c.base -= l.docDiscount; }
    });
    /* tax per category: the document's own per-rate amounts (rounded once per rate, as EN 16931 expects) */
    order.forEach(function (k) { var c = cats[k]; if (c.code === 'S') { var g = t.groups.filter(function (x) { return x.rate === c.rate && !x.reduced; })[0] || t.groups.filter(function (x) { return x.rate === c.rate; })[0]; c.amount = g ? g.amount : 0; } });
    var lineTotal = lines.reduce(function (a, l) { return a + l.net; }, 0), allow = allowances.reduce(function (a, x) { return a + x.amount; }, 0), charge = charges.reduce(function (a, x) { return a + x.amount; }, 0);
    var taxTotal = order.reduce(function (a, k) { return a + cats[k].amount; }, 0);
    var basis = lineTotal - allow + charge, grand = basis + taxTotal;
    var sa = address(s.address, cc), ba = address(b.address, cc);
    var due = doc.due || '';
    return {
      doc: doc, t: t, country: cc, kind: doc.kind, typeCode: doc.kind === 'credit-note' ? '381' : '380', number: str(doc.number).trim(), issue: doc.date, due: due, supply: doc.supplyDate || doc.deliveryDate || '',
      currency: doc.currency, buyerRef: str(doc.buyerRef).trim(), orderRef: str(doc.reference).trim(), preceding: doc.kind === 'credit-note' ? { id: str(doc.original).trim(), date: doc.originalDate || '' } : null,
      notes: [str(doc.notes).trim(), str(doc.reason).trim() && doc.kind === 'credit-note' ? 'Reason: ' + str(doc.reason).trim() : ''].filter(Boolean),
      terms: str(doc.terms_text).trim() || (doc.kind === 'credit-note' ? 'The amount is credited to your account.' : doc.terms ? 'Payable within ' + doc.terms + ' days.' : ''),
      seller: { name: str(s.name).trim(), addr: sa, vat: str(s.vat).replace(/\s+/g, '').toUpperCase(), taxNo: str(s.taxNo).trim(), siret: str(s.siret).replace(/\s+/g, ''), kvk: str(s.kvk).replace(/\s+/g, ''), register: str(s.register).trim(), email: str(s.email).trim(), phone: str(s.phone).trim(), contact: str(s.contact || (doc.sign || {}).name).trim() || str(s.name).trim() },
      buyer: { name: str(b.name).trim(), addr: ba, vat: str(b.vat).replace(/\s+/g, '').toUpperCase(), email: str(b.email).trim(), contact: str(b.contact).trim() },
      payment: { iban: ibanFrom(doc), bic: bicFrom(doc), name: str((doc.payQr || {}).name).trim() || str(s.name).trim() },
      lines: lines, allowances: allowances, charges: charges, cats: order.map(function (k) { return cats[k]; }),
      totals: { lineTotal: lineTotal, allowance: allow, charge: charge, basis: basis, tax: taxTotal, rounding: t.roundOff || 0, grand: grand, prepaid: doc.kind === 'credit-note' ? 0 : t.paid || 0, due: grand + (t.roundOff || 0) - (doc.kind === 'credit-note' ? 0 : t.paid || 0) }
    };
  }

  /* ---------- CII (Factur-X / ZUGFeRD, EN 16931 profile) ---------- */
  var NS_CII = 'xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"';
  var GUIDELINE = { 'EN 16931': 'urn:cen.eu:en16931:2017', BASIC: 'urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:basic' };
  function el(name, inner, attrs) { if (inner == null || inner === '') return ''; return '<' + name + (attrs || '') + '>' + inner + '</' + name + '>'; }
  function dt(name, iso) { return iso ? '<' + name + '><udt:DateTimeString format="102">' + d8(iso) + '</udt:DateTimeString></' + name + '>' : ''; }
  function ciiTax(c, withAmounts) {
    return '<ram:ApplicableTradeTax>' + (withAmounts ? el('ram:CalculatedAmount', amt(c.amount)) : '') + '<ram:TypeCode>VAT</ram:TypeCode>' +
      (withAmounts && c.reason ? el('ram:ExemptionReason', x(c.reason)) : '') + (withAmounts ? el('ram:BasisAmount', amt(c.base)) : '') +
      '<ram:CategoryCode>' + c.code + '</ram:CategoryCode>' + (withAmounts && c.reasonCode ? el('ram:ExemptionReasonCode', c.reasonCode) : '') +
      '<ram:RateApplicablePercent>' + rateText(c.rate) + '</ram:RateApplicablePercent></ram:ApplicableTradeTax>';
  }
  function ciiParty(tag, p, seller) {
    var a = p.addr, o = '<' + tag + '>' + el('ram:Name', x(p.name));
    if (seller && (p.siret || p.kvk)) o += '<ram:SpecifiedLegalOrganization>' + (p.siret ? '<ram:ID schemeID="0009">' + x(p.siret) + '</ram:ID>' : '<ram:ID schemeID="0106">' + x(p.kvk) + '</ram:ID>') + '</ram:SpecifiedLegalOrganization>';
    if (seller && (p.contact || p.phone || p.email)) o += '<ram:DefinedTradeContact>' + el('ram:PersonName', x(p.contact)) + (p.phone ? '<ram:TelephoneUniversalCommunication><ram:CompleteNumber>' + x(p.phone) + '</ram:CompleteNumber></ram:TelephoneUniversalCommunication>' : '') + (p.email ? '<ram:EmailURIUniversalCommunication><ram:URIID>' + x(p.email) + '</ram:URIID></ram:EmailURIUniversalCommunication>' : '') + '</ram:DefinedTradeContact>';
    o += '<ram:PostalTradeAddress>' + el('ram:PostcodeCode', x(a.postcode)) + el('ram:LineOne', x(a.line1)) + el('ram:LineTwo', x(a.line2)) + el('ram:CityName', x(a.city)) + '<ram:CountryID>' + x(a.country) + '</ram:CountryID></ram:PostalTradeAddress>';
    if (p.email) o += '<ram:URIUniversalCommunication><ram:URIID schemeID="EM">' + x(p.email) + '</ram:URIID></ram:URIUniversalCommunication>';
    if (p.vat) o += '<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">' + x(p.vat) + '</ram:ID></ram:SpecifiedTaxRegistration>';
    if (seller && p.taxNo) o += '<ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">' + x(p.taxNo) + '</ram:ID></ram:SpecifiedTaxRegistration>';
    return o + '</' + tag + '>';
  }
  function ciiAllowance(a, charge) {
    return '<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>' + (charge ? 'true' : 'false') + '</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>' + amt(a.amount) + '</ram:ActualAmount>' +
      el('ram:Reason', x(a.reason)) + (a.cat ? '<ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>' + a.cat.code + '</ram:CategoryCode><ram:RateApplicablePercent>' + rateText(a.cat.rate) + '</ram:RateApplicablePercent></ram:CategoryTradeTax>' : '') + '</ram:SpecifiedTradeAllowanceCharge>';
  }
  function cii(doc, o) {
    o = o || {};
    var m = doc && doc.lines ? doc : model(doc), T = m.totals, cur = m.currency;
    var out = ['<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice ' + NS_CII + '>'];
    out.push('<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>' + (GUIDELINE[o.profile] || GUIDELINE['EN 16931']) + '</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>');
    out.push('<rsm:ExchangedDocument><ram:ID>' + x(m.number) + '</ram:ID><ram:TypeCode>' + m.typeCode + '</ram:TypeCode>' + dt('ram:IssueDateTime', m.issue) + m.notes.map(function (n) { return '<ram:IncludedNote><ram:Content>' + x(n) + '</ram:Content></ram:IncludedNote>'; }).join('') + '</rsm:ExchangedDocument>');
    out.push('<rsm:SupplyChainTradeTransaction>');
    m.lines.forEach(function (l) {
      out.push('<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>' + l.id + '</ram:LineID>' + (l.note ? '<ram:IncludedNote><ram:Content>' + x(l.note) + '</ram:Content></ram:IncludedNote>' : '') + '</ram:AssociatedDocumentLineDocument>' +
        '<ram:SpecifiedTradeProduct>' + el('ram:SellerAssignedID', x(l.code)) + '<ram:Name>' + x(l.name) + '</ram:Name></ram:SpecifiedTradeProduct>' +
        '<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>' + amt(l.price) + '</ram:ChargeAmount>' + (l.baseQty ? '<ram:BasisQuantity unitCode="' + l.unit + '">' + qty(l.baseQty) + '</ram:BasisQuantity>' : '') + '</ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>' +
        '<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="' + l.unit + '">' + qty(l.qty) + '</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>' +
        '<ram:SpecifiedLineTradeSettlement>' + ciiTax(l.cat, false) + (l.discount ? ciiAllowance({ amount: l.discount, reason: 'Discount' }, false) : '') +
        '<ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>' + amt(l.net) + '</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>');
    });
    out.push('<ram:ApplicableHeaderTradeAgreement>' + el('ram:BuyerReference', x(m.buyerRef)) + ciiParty('ram:SellerTradeParty', m.seller, true) + ciiParty('ram:BuyerTradeParty', m.buyer, false) +
      (m.orderRef ? '<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>' + x(m.orderRef) + '</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>' : '') + '</ram:ApplicableHeaderTradeAgreement>');
    out.push('<ram:ApplicableHeaderTradeDelivery>' + (m.supply ? '<ram:ActualDeliverySupplyChainEvent>' + dt('ram:OccurrenceDateTime', m.supply) + '</ram:ActualDeliverySupplyChainEvent>' : '') + '</ram:ApplicableHeaderTradeDelivery>');
    out.push('<ram:ApplicableHeaderTradeSettlement>' + el('ram:PaymentReference', x(m.number)) + '<ram:InvoiceCurrencyCode>' + cur + '</ram:InvoiceCurrencyCode>');
    if (m.payment.iban) out.push('<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>' + x(m.payment.iban) + '</ram:IBANID>' + el('ram:AccountName', x(m.payment.name)) + '</ram:PayeePartyCreditorFinancialAccount>' + (m.payment.bic ? '<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>' + x(m.payment.bic) + '</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>' : '') + '</ram:SpecifiedTradeSettlementPaymentMeans>');
    m.cats.forEach(function (c) { out.push(ciiTax(c, true)); });
    m.allowances.forEach(function (a) { out.push(ciiAllowance(a, false)); });
    m.charges.forEach(function (a) { out.push(ciiAllowance(a, true)); });
    if (m.terms || m.due) out.push('<ram:SpecifiedTradePaymentTerms>' + el('ram:Description', x(m.terms)) + dt('ram:DueDateDateTime', m.due) + '</ram:SpecifiedTradePaymentTerms>');
    out.push('<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>' + amt(T.lineTotal) + '</ram:LineTotalAmount>' + (m.charges.length ? '<ram:ChargeTotalAmount>' + amt(T.charge) + '</ram:ChargeTotalAmount>' : '') + (m.allowances.length ? '<ram:AllowanceTotalAmount>' + amt(T.allowance) + '</ram:AllowanceTotalAmount>' : '') +
      '<ram:TaxBasisTotalAmount>' + amt(T.basis) + '</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="' + cur + '">' + amt(T.tax) + '</ram:TaxTotalAmount>' + (T.rounding ? '<ram:RoundingAmount>' + amt(T.rounding) + '</ram:RoundingAmount>' : '') +
      '<ram:GrandTotalAmount>' + amt(T.grand) + '</ram:GrandTotalAmount>' + (T.prepaid ? '<ram:TotalPrepaidAmount>' + amt(T.prepaid) + '</ram:TotalPrepaidAmount>' : '') + '<ram:DuePayableAmount>' + amt(T.due) + '</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>');
    if (m.preceding && m.preceding.id) out.push('<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>' + x(m.preceding.id) + '</ram:IssuerAssignedID>' + (m.preceding.date ? dt('ram:FormattedIssueDateTime', m.preceding.date).replace(/udt:DateTimeString/g, 'qdt:DateTimeString') : '') + '</ram:InvoiceReferencedDocument>');
    out.push('</ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>');
    return out.join('\n');
  }

  /* ---------- UBL 2.1 (XRechnung 3.0) ---------- */
  var XR_ID = 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0';
  function ublCat(tag, c, full) {
    return '<cac:' + tag + '><cbc:ID>' + c.code + '</cbc:ID><cbc:Percent>' + rateText(c.rate) + '</cbc:Percent>' + (full && c.reasonCode ? '<cbc:TaxExemptionReasonCode>' + c.reasonCode + '</cbc:TaxExemptionReasonCode>' : '') + (full && c.reason ? '<cbc:TaxExemptionReason>' + x(c.reason) + '</cbc:TaxExemptionReason>' : '') + '<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:' + tag + '>';
  }
  function ublParty(tag, p, seller) {
    var a = p.addr, o = '<cac:' + tag + '><cac:Party>';
    if (p.email) o += '<cbc:EndpointID schemeID="EM">' + x(p.email) + '</cbc:EndpointID>';
    o += '<cac:PostalAddress>' + el('cbc:StreetName', x(a.line1)) + el('cbc:AdditionalStreetName', x(a.line2)) + el('cbc:CityName', x(a.city)) + el('cbc:PostalZone', x(a.postcode)) + '<cac:Country><cbc:IdentificationCode>' + x(a.country) + '</cbc:IdentificationCode></cac:Country></cac:PostalAddress>';
    if (p.vat) o += '<cac:PartyTaxScheme><cbc:CompanyID>' + x(p.vat) + '</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>';
    if (seller && p.taxNo) o += '<cac:PartyTaxScheme><cbc:CompanyID>' + x(p.taxNo) + '</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>';
    o += '<cac:PartyLegalEntity><cbc:RegistrationName>' + x(p.name) + '</cbc:RegistrationName>' + (seller && p.register ? el('cbc:CompanyID', x(p.register)) : '') + '</cac:PartyLegalEntity>';
    if (seller) o += '<cac:Contact>' + el('cbc:Name', x(p.contact)) + el('cbc:Telephone', x(p.phone)) + el('cbc:ElectronicMail', x(p.email)) + '</cac:Contact>';
    else if (p.contact) o += '<cac:Contact><cbc:Name>' + x(p.contact) + '</cbc:Name></cac:Contact>';
    return o + '</cac:Party></cac:' + tag + '>';
  }
  function ublAllowance(a, charge, cur) {
    return '<cac:AllowanceCharge><cbc:ChargeIndicator>' + (charge ? 'true' : 'false') + '</cbc:ChargeIndicator><cbc:AllowanceChargeReason>' + x(a.reason) + '</cbc:AllowanceChargeReason><cbc:Amount currencyID="' + cur + '">' + amt(a.amount) + '</cbc:Amount>' + (a.cat ? ublCat('TaxCategory', a.cat, false) : '') + '</cac:AllowanceCharge>';
  }
  function ubl(doc) {
    var m = doc && doc.lines ? doc : model(doc), T = m.totals, cur = m.currency, C = ' currencyID="' + cur + '"';
    var o = ['<?xml version="1.0" encoding="UTF-8"?>\n<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">'];
    o.push('<cbc:CustomizationID>' + XR_ID + '</cbc:CustomizationID><cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>');
    o.push('<cbc:ID>' + x(m.number) + '</cbc:ID><cbc:IssueDate>' + m.issue + '</cbc:IssueDate>' + el('cbc:DueDate', m.due) + '<cbc:InvoiceTypeCode>' + m.typeCode + '</cbc:InvoiceTypeCode>' + m.notes.map(function (n) { return '<cbc:Note>' + x(n) + '</cbc:Note>'; }).join(''));
    o.push('<cbc:DocumentCurrencyCode>' + cur + '</cbc:DocumentCurrencyCode>' + el('cbc:BuyerReference', x(m.buyerRef)));
    if (m.orderRef) o.push('<cac:OrderReference><cbc:ID>' + x(m.orderRef) + '</cbc:ID></cac:OrderReference>');
    if (m.preceding && m.preceding.id) o.push('<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>' + x(m.preceding.id) + '</cbc:ID>' + el('cbc:IssueDate', m.preceding.date) + '</cac:InvoiceDocumentReference></cac:BillingReference>');
    o.push(ublParty('AccountingSupplierParty', m.seller, true) + ublParty('AccountingCustomerParty', m.buyer, false));
    if (m.supply) o.push('<cac:Delivery><cbc:ActualDeliveryDate>' + m.supply + '</cbc:ActualDeliveryDate></cac:Delivery>');
    if (m.payment.iban) o.push('<cac:PaymentMeans><cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>' + el('cbc:PaymentID', x(m.number)) + '<cac:PayeeFinancialAccount><cbc:ID>' + x(m.payment.iban) + '</cbc:ID>' + el('cbc:Name', x(m.payment.name)) + (m.payment.bic ? '<cac:FinancialInstitutionBranch><cbc:ID>' + x(m.payment.bic) + '</cbc:ID></cac:FinancialInstitutionBranch>' : '') + '</cac:PayeeFinancialAccount></cac:PaymentMeans>');
    if (m.terms) o.push('<cac:PaymentTerms><cbc:Note>' + x(m.terms) + '</cbc:Note></cac:PaymentTerms>');
    m.allowances.forEach(function (a) { o.push(ublAllowance(a, false, cur)); });
    m.charges.forEach(function (a) { o.push(ublAllowance(a, true, cur)); });
    o.push('<cac:TaxTotal><cbc:TaxAmount' + C + '>' + amt(T.tax) + '</cbc:TaxAmount>' + m.cats.map(function (c) { return '<cac:TaxSubtotal><cbc:TaxableAmount' + C + '>' + amt(c.base) + '</cbc:TaxableAmount><cbc:TaxAmount' + C + '>' + amt(c.amount) + '</cbc:TaxAmount>' + ublCat('TaxCategory', c, true) + '</cac:TaxSubtotal>'; }).join('') + '</cac:TaxTotal>');
    o.push('<cac:LegalMonetaryTotal><cbc:LineExtensionAmount' + C + '>' + amt(T.lineTotal) + '</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount' + C + '>' + amt(T.basis) + '</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount' + C + '>' + amt(T.grand) + '</cbc:TaxInclusiveAmount>' +
      (m.allowances.length ? '<cbc:AllowanceTotalAmount' + C + '>' + amt(T.allowance) + '</cbc:AllowanceTotalAmount>' : '') + (m.charges.length ? '<cbc:ChargeTotalAmount' + C + '>' + amt(T.charge) + '</cbc:ChargeTotalAmount>' : '') +
      (T.prepaid ? '<cbc:PrepaidAmount' + C + '>' + amt(T.prepaid) + '</cbc:PrepaidAmount>' : '') + (T.rounding ? '<cbc:PayableRoundingAmount' + C + '>' + amt(T.rounding) + '</cbc:PayableRoundingAmount>' : '') + '<cbc:PayableAmount' + C + '>' + amt(T.due) + '</cbc:PayableAmount></cac:LegalMonetaryTotal>');
    m.lines.forEach(function (l) {
      o.push('<cac:InvoiceLine><cbc:ID>' + l.id + '</cbc:ID>' + el('cbc:Note', x(l.note)) + '<cbc:InvoicedQuantity unitCode="' + l.unit + '">' + qty(l.qty) + '</cbc:InvoicedQuantity><cbc:LineExtensionAmount' + C + '>' + amt(l.net) + '</cbc:LineExtensionAmount>' +
        (l.discount ? ublAllowance({ amount: l.discount, reason: 'Discount' }, false, cur) : '') +
        '<cac:Item><cbc:Name>' + x(l.name) + '</cbc:Name>' + (l.code ? '<cac:SellersItemIdentification><cbc:ID>' + x(l.code) + '</cbc:ID></cac:SellersItemIdentification>' : '') + ublCat('ClassifiedTaxCategory', l.cat, false) + '</cac:Item>' +
        '<cac:Price><cbc:PriceAmount' + C + '>' + amt(l.price) + '</cbc:PriceAmount>' + (l.baseQty ? '<cbc:BaseQuantity unitCode="' + l.unit + '">' + qty(l.baseQty) + '</cbc:BaseQuantity>' : '') + '</cac:Price></cac:InvoiceLine>');
    });
    o.push('</ubl:Invoice>');
    return o.join('\n');
  }

  /* ---------- checks for CII and UBL ---------- */
  /* the XSD sequences this file writes, in schema order (UN/CEFACT D16B and UBL 2.1 Invoice) */
  var SEQ = {
    'rsm:CrossIndustryInvoice': ['rsm:ExchangedDocumentContext', 'rsm:ExchangedDocument', 'rsm:SupplyChainTradeTransaction'],
    'rsm:ExchangedDocument': ['ram:ID', 'ram:Name', 'ram:TypeCode', 'ram:IssueDateTime', 'ram:CopyIndicator', 'ram:LanguageID', 'ram:IncludedNote'],
    'rsm:SupplyChainTradeTransaction': ['ram:IncludedSupplyChainTradeLineItem', 'ram:ApplicableHeaderTradeAgreement', 'ram:ApplicableHeaderTradeDelivery', 'ram:ApplicableHeaderTradeSettlement'],
    'ram:IncludedSupplyChainTradeLineItem': ['ram:AssociatedDocumentLineDocument', 'ram:SpecifiedTradeProduct', 'ram:SpecifiedLineTradeAgreement', 'ram:SpecifiedLineTradeDelivery', 'ram:SpecifiedLineTradeSettlement'],
    'ram:SpecifiedTradeProduct': ['ram:GlobalID', 'ram:SellerAssignedID', 'ram:BuyerAssignedID', 'ram:Name', 'ram:Description'],
    'ram:SpecifiedLineTradeSettlement': ['ram:ApplicableTradeTax', 'ram:BillingSpecifiedPeriod', 'ram:SpecifiedTradeAllowanceCharge', 'ram:SpecifiedTradeSettlementLineMonetarySummation'],
    'ram:ApplicableHeaderTradeAgreement': ['ram:BuyerReference', 'ram:SellerTradeParty', 'ram:BuyerTradeParty', 'ram:SellerTaxRepresentativeTradeParty', 'ram:SellerOrderReferencedDocument', 'ram:BuyerOrderReferencedDocument'],
    'ram:SellerTradeParty': ['ram:ID', 'ram:GlobalID', 'ram:Name', 'ram:RoleCode', 'ram:Description', 'ram:SpecifiedLegalOrganization', 'ram:DefinedTradeContact', 'ram:PostalTradeAddress', 'ram:URIUniversalCommunication', 'ram:SpecifiedTaxRegistration'],
    'ram:BuyerTradeParty': ['ram:ID', 'ram:GlobalID', 'ram:Name', 'ram:RoleCode', 'ram:Description', 'ram:SpecifiedLegalOrganization', 'ram:DefinedTradeContact', 'ram:PostalTradeAddress', 'ram:URIUniversalCommunication', 'ram:SpecifiedTaxRegistration'],
    'ram:PostalTradeAddress': ['ram:PostcodeCode', 'ram:LineOne', 'ram:LineTwo', 'ram:LineThree', 'ram:CityName', 'ram:CountryID', 'ram:CountrySubDivisionName'],
    'ram:ApplicableHeaderTradeSettlement': ['ram:CreditorReferenceID', 'ram:PaymentReference', 'ram:TaxCurrencyCode', 'ram:InvoiceCurrencyCode', 'ram:InvoiceIssuerReference', 'ram:InvoicerTradeParty', 'ram:InvoiceeTradeParty', 'ram:PayeeTradeParty', 'ram:TaxApplicableTradeCurrencyExchange', 'ram:SpecifiedTradeSettlementPaymentMeans', 'ram:ApplicableTradeTax', 'ram:BillingSpecifiedPeriod', 'ram:SpecifiedTradeAllowanceCharge', 'ram:SpecifiedLogisticsServiceCharge', 'ram:SpecifiedTradePaymentTerms', 'ram:SpecifiedTradeSettlementHeaderMonetarySummation', 'ram:InvoiceReferencedDocument'],
    'ram:ApplicableTradeTax': ['ram:CalculatedAmount', 'ram:TypeCode', 'ram:ExemptionReason', 'ram:BasisAmount', 'ram:LineTotalBasisAmount', 'ram:AllowanceChargeBasisAmount', 'ram:CategoryCode', 'ram:ExemptionReasonCode', 'ram:TaxPointDate', 'ram:DueDateTypeCode', 'ram:RateApplicablePercent'],
    'ram:SpecifiedTradeAllowanceCharge': ['ram:ChargeIndicator', 'ram:SequenceNumeric', 'ram:CalculationPercent', 'ram:BasisAmount', 'ram:BasisQuantity', 'ram:ActualAmount', 'ram:ReasonCode', 'ram:Reason', 'ram:CategoryTradeTax'],
    'ram:SpecifiedTradeSettlementHeaderMonetarySummation': ['ram:LineTotalAmount', 'ram:ChargeTotalAmount', 'ram:AllowanceTotalAmount', 'ram:TaxBasisTotalAmount', 'ram:TaxTotalAmount', 'ram:RoundingAmount', 'ram:GrandTotalAmount', 'ram:TotalPrepaidAmount', 'ram:DuePayableAmount'],
    'ubl:Invoice': ['cbc:UBLVersionID', 'cbc:CustomizationID', 'cbc:ProfileID', 'cbc:ProfileExecutionID', 'cbc:ID', 'cbc:CopyIndicator', 'cbc:UUID', 'cbc:IssueDate', 'cbc:IssueTime', 'cbc:DueDate', 'cbc:InvoiceTypeCode', 'cbc:Note', 'cbc:TaxPointDate', 'cbc:DocumentCurrencyCode', 'cbc:TaxCurrencyCode', 'cbc:AccountingCost', 'cbc:BuyerReference', 'cac:InvoicePeriod', 'cac:OrderReference', 'cac:BillingReference', 'cac:DespatchDocumentReference', 'cac:ContractDocumentReference', 'cac:AdditionalDocumentReference', 'cac:ProjectReference', 'cac:AccountingSupplierParty', 'cac:AccountingCustomerParty', 'cac:PayeeParty', 'cac:TaxRepresentativeParty', 'cac:Delivery', 'cac:PaymentMeans', 'cac:PaymentTerms', 'cac:AllowanceCharge', 'cac:TaxTotal', 'cac:LegalMonetaryTotal', 'cac:InvoiceLine'],
    'cac:Party': ['cbc:EndpointID', 'cac:PartyIdentification', 'cac:PartyName', 'cac:PostalAddress', 'cac:PartyTaxScheme', 'cac:PartyLegalEntity', 'cac:Contact'],
    'cac:PostalAddress': ['cbc:StreetName', 'cbc:AdditionalStreetName', 'cbc:CityName', 'cbc:PostalZone', 'cbc:CountrySubentity', 'cac:AddressLine', 'cac:Country'],
    'cac:InvoiceLine': ['cbc:ID', 'cbc:Note', 'cbc:InvoicedQuantity', 'cbc:LineExtensionAmount', 'cbc:AccountingCost', 'cac:InvoicePeriod', 'cac:OrderLineReference', 'cac:DocumentReference', 'cac:AllowanceCharge', 'cac:Item', 'cac:Price'],
    'cac:TaxCategory': ['cbc:ID', 'cbc:Percent', 'cbc:TaxExemptionReasonCode', 'cbc:TaxExemptionReason', 'cac:TaxScheme'],
    'cac:LegalMonetaryTotal': ['cbc:LineExtensionAmount', 'cbc:TaxExclusiveAmount', 'cbc:TaxInclusiveAmount', 'cbc:AllowanceTotalAmount', 'cbc:ChargeTotalAmount', 'cbc:PrepaidAmount', 'cbc:PayableRoundingAmount', 'cbc:PayableAmount'],
    'cac:AllowanceCharge': ['cbc:ID', 'cbc:ChargeIndicator', 'cbc:AllowanceChargeReasonCode', 'cbc:AllowanceChargeReason', 'cbc:MultiplierFactorNumeric', 'cbc:Amount', 'cbc:BaseAmount', 'cac:TaxCategory']
  };
  function parse(xml) {
    var P = global.DOMParser ? new global.DOMParser() : null;
    if (!P) return null;
    var dom = P.parseFromString(xml, 'application/xml');
    return dom.getElementsByTagName('parsererror').length ? null : dom;
  }
  function kids(n) { return [].filter.call(n.childNodes, function (c) { return c.nodeType === 1; }); }
  function orderErrors(dom) {
    var errs = [];
    (function walk(n) {
      var seq = SEQ[n.nodeName];
      if (seq) {
        var last = -1;
        kids(n).forEach(function (c) { var i = seq.indexOf(c.nodeName); if (i < 0) errs.push(n.nodeName + ' has an unexpected ' + c.nodeName); else if (i < last) errs.push(n.nodeName + ': ' + c.nodeName + ' is out of order'); else last = i; });
      }
      kids(n).forEach(walk);
    })(dom.documentElement);
    return errs;
  }
  function q(n, path) { var cur = [n]; path.split('/').forEach(function (p) { var nx = []; cur.forEach(function (c) { kids(c).forEach(function (k) { if (k.nodeName === p) nx.push(k); }); }); cur = nx; }); return cur; }
  function val(n, path) { var r = q(n, path)[0]; return r ? r.textContent.trim() : ''; }
  function cents(s) { if (s === '') return NaN; var m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(s); if (!m) return NaN; return (m[1] ? -1 : 1) * (Number(m[2]) * 100 + Number(((m[3] || '') + '00').slice(0, 2))); }
  function rules(get, errs) {
    /* EN 16931 arithmetic: BR-CO-10, 13, 14, 15, 16 and BR-S-08/09 per category */
    var L = get.lineSum, T = get.totals, eq = function (a, b, rule) { if (a !== b) errs.push(rule + ': ' + amt(a) + ' ≠ ' + amt(b)); };
    eq(L, T.line, 'BR-CO-10 sum of line net amounts');
    eq(T.line - T.allow + T.charge, T.basis, 'BR-CO-13 tax basis');
    eq(get.cats.reduce(function (a, c) { return a + c.amount; }, 0), T.tax, 'BR-CO-14 tax total');
    eq(T.basis + T.tax, T.grand, 'BR-CO-15 grand total');
    eq(T.grand - T.prepaid + T.rounding, T.due, 'BR-CO-16 amount due');
    get.cats.forEach(function (c) {
      var b = get.lineByCat(c.code, c.rate) - get.acByCat(c.code, c.rate, false) + get.acByCat(c.code, c.rate, true);
      eq(b, c.base, 'BR-' + c.code + '-08 basis for ' + c.code + ' ' + c.rate + '%');
      if (c.code === 'S') { var want = Math.round(c.base * c.rate / 100); if (Math.abs(want - c.amount) > 1) errs.push('BR-S-09 tax for ' + c.rate + '%: ' + amt(c.amount) + ' vs ' + amt(want)); }
      else if (c.amount !== 0) errs.push('BR-' + c.code + '-09: no tax in category ' + c.code);
      if ((c.code === 'E' || c.code === 'AE' || c.code === 'K' || c.code === 'G') && !c.reason) errs.push('BR-' + c.code + '-10: exemption reason missing');
    });
    if (T.due > 0 && !get.dueDate && !get.terms) errs.push('BR-CO-25: a due date or payment terms are needed when an amount is due');
  }
  function checkCii(xml) {
    var errs = [], dom = parse(xml);
    if (!dom) return { ok: false, errors: ['The XML is not well formed.'] };
    var r = dom.documentElement;
    if (r.nodeName !== 'rsm:CrossIndustryInvoice' || r.namespaceURI !== 'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100') errs.push('Root is not a CII D16B CrossIndustryInvoice');
    errs = errs.concat(orderErrors(dom));
    var tx = q(r, 'rsm:SupplyChainTradeTransaction')[0], set = tx && q(tx, 'ram:ApplicableHeaderTradeSettlement')[0], agr = tx && q(tx, 'ram:ApplicableHeaderTradeAgreement')[0];
    if (!tx || !set || !agr) return { ok: false, errors: errs.concat(['Missing the trade transaction, agreement or settlement']) };
    [['rsm:ExchangedDocumentContext/ram:GuidelineSpecifiedDocumentContextParameter/ram:ID', 'BT-24 specification identifier'], ['rsm:ExchangedDocument/ram:ID', 'BT-1 invoice number'], ['rsm:ExchangedDocument/ram:TypeCode', 'BT-3 type code'], ['rsm:ExchangedDocument/ram:IssueDateTime/udt:DateTimeString', 'BT-2 issue date']].forEach(function (p) { if (!val(r, p[0])) errs.push(p[1] + ' missing'); });
    if (!/^(380|381|384|389|751|326|386|875|876|877)$/.test(val(r, 'rsm:ExchangedDocument/ram:TypeCode'))) errs.push('BT-3 type code not allowed');
    if (!/^\d{8}$/.test(val(r, 'rsm:ExchangedDocument/ram:IssueDateTime/udt:DateTimeString'))) errs.push('BT-2 date must be YYYYMMDD');
    if (!val(agr, 'ram:SellerTradeParty/ram:Name')) errs.push('BT-27 seller name missing');
    if (!val(agr, 'ram:BuyerTradeParty/ram:Name')) errs.push('BT-44 buyer name missing');
    if (!/^[A-Z]{2}$/.test(val(agr, 'ram:SellerTradeParty/ram:PostalTradeAddress/ram:CountryID'))) errs.push('BT-40 seller country code missing');
    if (!/^[A-Z]{2}$/.test(val(agr, 'ram:BuyerTradeParty/ram:PostalTradeAddress/ram:CountryID'))) errs.push('BT-55 buyer country code missing');
    if (!/^[A-Z]{3}$/.test(val(set, 'ram:InvoiceCurrencyCode'))) errs.push('BT-5 currency missing');
    var lines = q(tx, 'ram:IncludedSupplyChainTradeLineItem');
    if (!lines.length) errs.push('BG-25 at least one invoice line is needed');
    var cats = q(set, 'ram:ApplicableTradeTax').map(function (n) { return { code: val(n, 'ram:CategoryCode'), rate: Number(val(n, 'ram:RateApplicablePercent')), base: cents(val(n, 'ram:BasisAmount')), amount: cents(val(n, 'ram:CalculatedAmount')), reason: val(n, 'ram:ExemptionReason') || val(n, 'ram:ExemptionReasonCode') }; });
    var hasS = cats.some(function (c) { return /^(S|Z|E|AE|K|G)$/.test(c.code); });
    var sp = q(agr, 'ram:SellerTradeParty')[0];
    if (hasS && !q(sp, 'ram:SpecifiedTaxRegistration').length) errs.push('BR-S-02/BR-CO-26: the seller VAT identifier or tax number is needed');
    if (cats.some(function (c) { return c.code === 'AE' || c.code === 'K'; }) && !q(agr, 'ram:BuyerTradeParty/ram:SpecifiedTaxRegistration').length) errs.push('BR-AE-02/BR-IC-02: the buyer VAT identifier is needed for reverse charge and intra-EU supplies');
    var ms = q(set, 'ram:SpecifiedTradeSettlementHeaderMonetarySummation')[0];
    if (!ms) return { ok: false, errors: errs.concat(['BG-22 totals missing']) };
    var n = function (p) { var v = val(ms, p); return v === '' ? 0 : cents(v); };
    var lineData = lines.map(function (l) { var tt = q(l, 'ram:SpecifiedLineTradeSettlement/ram:ApplicableTradeTax')[0]; return { code: val(tt, 'ram:CategoryCode'), rate: Number(val(tt, 'ram:RateApplicablePercent')), net: cents(val(l, 'ram:SpecifiedLineTradeSettlement/ram:SpecifiedTradeSettlementLineMonetarySummation/ram:LineTotalAmount')) }; });
    var ac = q(set, 'ram:SpecifiedTradeAllowanceCharge').map(function (a) { return { charge: val(a, 'ram:ChargeIndicator/udt:Indicator') === 'true', amount: cents(val(a, 'ram:ActualAmount')), code: val(a, 'ram:CategoryTradeTax/ram:CategoryCode'), rate: Number(val(a, 'ram:CategoryTradeTax/ram:RateApplicablePercent')) }; });
    rules({
      lineSum: lineData.reduce(function (a, l) { return a + l.net; }, 0), cats: cats,
      totals: { line: n('ram:LineTotalAmount'), allow: n('ram:AllowanceTotalAmount'), charge: n('ram:ChargeTotalAmount'), basis: n('ram:TaxBasisTotalAmount'), tax: n('ram:TaxTotalAmount'), grand: n('ram:GrandTotalAmount'), prepaid: n('ram:TotalPrepaidAmount'), rounding: n('ram:RoundingAmount'), due: n('ram:DuePayableAmount') },
      lineByCat: function (c, r) { return lineData.filter(function (l) { return l.code === c && l.rate === r; }).reduce(function (a, l) { return a + l.net; }, 0); },
      acByCat: function (c, r, ch) { return ac.filter(function (a) { return a.charge === ch && a.code === c && a.rate === r; }).reduce(function (a, x2) { return a + x2.amount; }, 0); },
      dueDate: val(set, 'ram:SpecifiedTradePaymentTerms/ram:DueDateDateTime/udt:DateTimeString'), terms: val(set, 'ram:SpecifiedTradePaymentTerms/ram:Description')
    }, errs);
    lines.forEach(function (l, i) {
      var qn = Number(val(l, 'ram:SpecifiedLineTradeDelivery/ram:BilledQuantity')), pr = cents(val(l, 'ram:SpecifiedLineTradeAgreement/ram:NetPriceProductTradePrice/ram:ChargeAmount')), bq = Number(val(l, 'ram:SpecifiedLineTradeAgreement/ram:NetPriceProductTradePrice/ram:BasisQuantity')) || 1;
      var disc = q(l, 'ram:SpecifiedLineTradeSettlement/ram:SpecifiedTradeAllowanceCharge').reduce(function (a, x2) { return a + cents(val(x2, 'ram:ActualAmount')); }, 0);
      if (Math.abs(Math.round(qn * pr / bq) - disc - lineData[i].net) > 1) errs.push('BR-LIN line ' + (i + 1) + ': quantity × price − discount ≠ line amount');
    });
    return { ok: !errs.length, errors: errs };
  }
  function checkUbl(xml) {
    var errs = [], dom = parse(xml);
    if (!dom) return { ok: false, errors: ['The XML is not well formed.'] };
    var r = dom.documentElement;
    if (r.localName !== 'Invoice' || r.namespaceURI !== 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2') errs.push('Root is not a UBL 2.1 Invoice');
    errs = errs.concat(orderErrors(dom));
    if (val(r, 'cbc:CustomizationID') !== XR_ID) errs.push('BR-DE-21: CustomizationID must be XRechnung 3.0');
    [['cbc:ID', 'BT-1 invoice number'], ['cbc:IssueDate', 'BT-2 issue date'], ['cbc:InvoiceTypeCode', 'BT-3 type code'], ['cbc:DocumentCurrencyCode', 'BT-5 currency']].forEach(function (p) { if (!val(r, p[0])) errs.push(p[1] + ' missing'); });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val(r, 'cbc:IssueDate'))) errs.push('BT-2 date must be YYYY-MM-DD');
    if (!/^(326|380|384|389|381|875|876|877)$/.test(val(r, 'cbc:InvoiceTypeCode'))) errs.push('BR-DE-17: type code not allowed');
    if (!val(r, 'cbc:BuyerReference')) errs.push('BR-DE-15: the buyer reference (Leitweg-ID) is needed');
    var sp = q(r, 'cac:AccountingSupplierParty/cac:Party')[0], bp = q(r, 'cac:AccountingCustomerParty/cac:Party')[0];
    if (!sp || !bp) return { ok: false, errors: errs.concat(['Seller or buyer missing']) };
    if (!val(sp, 'cac:PartyLegalEntity/cbc:RegistrationName')) errs.push('BT-27 seller name missing');
    if (!val(bp, 'cac:PartyLegalEntity/cbc:RegistrationName')) errs.push('BT-44 buyer name missing');
    if (!val(sp, 'cac:PostalAddress/cbc:CityName')) errs.push('BR-DE-3: seller city missing');
    if (!val(sp, 'cac:PostalAddress/cbc:PostalZone')) errs.push('BR-DE-4: seller post code missing');
    if (!val(bp, 'cac:PostalAddress/cbc:CityName')) errs.push('BR-DE-8: buyer city missing');
    if (!val(bp, 'cac:PostalAddress/cbc:PostalZone')) errs.push('BR-DE-9: buyer post code missing');
    if (!val(sp, 'cac:Contact/cbc:Name')) errs.push('BR-DE-5: seller contact name missing');
    if (!val(sp, 'cac:Contact/cbc:Telephone')) errs.push('BR-DE-6: seller phone missing');
    if (!val(sp, 'cac:Contact/cbc:ElectronicMail')) errs.push('BR-DE-7: seller e-mail missing');
    if (!val(sp, 'cbc:EndpointID')) errs.push('BT-34: seller electronic address missing');
    if (!val(bp, 'cbc:EndpointID')) errs.push('BT-49: buyer electronic address (e-mail) missing');
    if (!q(sp, 'cac:PartyTaxScheme').length) errs.push('BR-DE-16: seller VAT ID or tax number missing');
    var pm = q(r, 'cac:PaymentMeans')[0];
    if (!pm) errs.push('BR-DE-1: payment instructions (IBAN) missing');
    else if (val(pm, 'cbc:PaymentMeansCode') === '58' && !val(pm, 'cac:PayeeFinancialAccount/cbc:ID')) errs.push('BR-DE-19: IBAN missing');
    var lmt = q(r, 'cac:LegalMonetaryTotal')[0];
    if (!lmt) return { ok: false, errors: errs.concat(['BG-22 totals missing']) };
    var n = function (p) { var v = val(lmt, p); return v === '' ? 0 : cents(v); };
    var lines = q(r, 'cac:InvoiceLine'), lineData = lines.map(function (l) { return { code: val(l, 'cac:Item/cac:ClassifiedTaxCategory/cbc:ID'), rate: Number(val(l, 'cac:Item/cac:ClassifiedTaxCategory/cbc:Percent')), net: cents(val(l, 'cbc:LineExtensionAmount')) }; });
    if (!lines.length) errs.push('BG-25 at least one invoice line is needed');
    var cats = q(r, 'cac:TaxTotal/cac:TaxSubtotal').map(function (s) { return { code: val(s, 'cac:TaxCategory/cbc:ID'), rate: Number(val(s, 'cac:TaxCategory/cbc:Percent')), base: cents(val(s, 'cbc:TaxableAmount')), amount: cents(val(s, 'cbc:TaxAmount')), reason: val(s, 'cac:TaxCategory/cbc:TaxExemptionReason') || val(s, 'cac:TaxCategory/cbc:TaxExemptionReasonCode') }; });
    var ac = q(r, 'cac:AllowanceCharge').map(function (a) { return { charge: val(a, 'cbc:ChargeIndicator') === 'true', amount: cents(val(a, 'cbc:Amount')), code: val(a, 'cac:TaxCategory/cbc:ID'), rate: Number(val(a, 'cac:TaxCategory/cbc:Percent')) }; });
    rules({
      lineSum: lineData.reduce(function (a, l) { return a + l.net; }, 0), cats: cats,
      totals: { line: n('cbc:LineExtensionAmount'), allow: n('cbc:AllowanceTotalAmount'), charge: n('cbc:ChargeTotalAmount'), basis: n('cbc:TaxExclusiveAmount'), tax: cents(val(r, 'cac:TaxTotal/cbc:TaxAmount')), grand: n('cbc:TaxInclusiveAmount'), prepaid: n('cbc:PrepaidAmount'), rounding: n('cbc:PayableRoundingAmount'), due: n('cbc:PayableAmount') },
      lineByCat: function (c, rt) { return lineData.filter(function (l) { return l.code === c && l.rate === rt; }).reduce(function (a, l) { return a + l.net; }, 0); },
      acByCat: function (c, rt, ch) { return ac.filter(function (a) { return a.charge === ch && a.code === c && a.rate === rt; }).reduce(function (a, x2) { return a + x2.amount; }, 0); },
      dueDate: val(r, 'cbc:DueDate'), terms: val(r, 'cac:PaymentTerms/cbc:Note')
    }, errs);
    return { ok: !errs.length, errors: errs };
  }

  /* ---------- India: GST e-invoice JSON (INV-01 v1.1) for the IRP ---------- */
  var UQC = { nos: 'NOS', no: 'NOS', pcs: 'PCS', pc: 'PCS', piece: 'PCS', pieces: 'PCS', set: 'SET', sets: 'SET', kg: 'KGS', kgs: 'KGS', g: 'GMS', gms: 'GMS', m: 'MTR', mtr: 'MTR', mtrs: 'MTR', l: 'LTR', ltr: 'LTR', box: 'BOX', bag: 'BAG', bags: 'BAG', dozen: 'DOZ', doz: 'DOZ', pair: 'PRS', prs: 'PRS', roll: 'ROL', unit: 'UNT', units: 'UNT', ton: 'TON', tonne: 'TON', sqm: 'SQM', sqft: 'SQF', bottle: 'BTL', btl: 'BTL', ctn: 'CTN', carton: 'CTN', pack: 'PAC', pac: 'PAC', job: 'OTH' };
  function n2(minor) { return Math.round(minor) / 100; }
  function irpDate(iso) { var p = str(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function digits(s) { return str(s).replace(/\D/g, ''); }
  function irpParty(p, a, stateCode) {
    var o = { Gstin: str(p.gstin).trim().toUpperCase(), LglNm: str(p.name).trim().slice(0, 100), Addr1: (a.line1 || '').slice(0, 100), Loc: (a.city || '').slice(0, 50), Pin: Number(digits(a.postcode)) || 0, Stcd: stateCode };
    if (a.line2) o.Addr2 = a.line2.slice(0, 100);
    var ph = digits(p.phone).replace(/^91(?=\d{10}$)/, ''); if (ph.length >= 6 && ph.length <= 12) o.Ph = ph;
    if (p.email && str(p.email).length >= 6) o.Em = str(p.email).trim().slice(0, 100);
    return o;
  }
  function irp(doc) {
    doc = D.sanitize(doc);
    var t = D.totals(doc), s = doc.seller || {}, b = doc.buyer || {}, tax = doc.tax || {};
    var sa = address(s.address, 'IN'), ba = address(b.address, 'IN');
    var sst = str(s.state || str(s.gstin).slice(0, 2)), pos = str(tax.pos || b.state || str(b.gstin).slice(0, 2));
    var exp = tax.reason === 'export';
    var supTyp = exp ? (s.lut ? 'EXPWOP' : 'EXPWP') : 'B2B';
    var all = t.lines.concat(t.shippingLine ? [t.shippingLine] : []);
    var items = all.map(function (l, i) {
      var it = l.index >= 0 ? doc.items[l.index] || {} : { description: 'Freight and shipping', code: doc.shippingCode || '996812', unit: '' };
      var code = digits(it.code), isS = /^99/.test(code);
      var igst = 0, cgst = 0, sgst = 0;
      (l.taxes || []).forEach(function (x2) { if (x2.label === 'IGST') igst += x2.amount; else if (x2.label === 'CGST') cgst += x2.amount; else sgst += x2.amount; });
      var disc = t.inclusive ? 0 : (l.discount || 0) + (l.docDiscount || 0), tot = t.inclusive ? l.taxable : l.gross;
      var q3 = l.qty / 1000, up = t.inclusive ? Math.round(l.taxable / Math.max(q3, 0.001)) / 100 : l.price / 100;
      var row = { SlNo: String(i + 1), PrdDesc: str(it.description).trim().slice(0, 300) || 'Item', IsServc: isS ? 'Y' : 'N', HsnCd: code, Qty: q3, Unit: UQC[str(it.unit).trim().toLowerCase()] || (isS ? 'OTH' : 'NOS'), UnitPrice: Math.round(up * 1000) / 1000,
        TotAmt: n2(tot), Discount: n2(disc), AssAmt: n2(l.taxable), GstRt: l.rate / 1000, IgstAmt: n2(igst), CgstAmt: n2(cgst), SgstAmt: n2(sgst), TotItemVal: n2(l.taxable + (t.reverseCharge ? 0 : l.tax)) };
      if (isS) delete row.Unit;
      return row;
    });
    var v = {
      Version: '1.1',
      TranDtls: { TaxSch: 'GST', SupTyp: supTyp, RegRev: t.reverseCharge ? 'Y' : 'N', IgstOnIntra: 'N' },
      DocDtls: { Typ: doc.kind === 'credit-note' ? 'CRN' : 'INV', No: str(doc.number).trim().toUpperCase(), Dt: irpDate(doc.date) },
      SellerDtls: irpParty(s, sa, sst),
      BuyerDtls: Object.assign(irpParty(b, ba, exp ? '96' : str(b.state || str(b.gstin).slice(0, 2))), { Pos: exp ? '96' : pos }),
      ItemList: items,
      ValDtls: {
        AssVal: n2(t.taxable), CgstVal: n2(items.reduce(function (a, r) { return a + Math.round(r.CgstAmt * 100); }, 0)), SgstVal: n2(items.reduce(function (a, r) { return a + Math.round(r.SgstAmt * 100); }, 0)), IgstVal: n2(items.reduce(function (a, r) { return a + Math.round(r.IgstAmt * 100); }, 0)),
        Discount: 0, OthChrg: 0, RndOffAmt: n2(t.roundOff || 0), TotInvVal: n2(t.total)
      }
    };
    if (s.trade && s.trade !== s.name) v.SellerDtls.TrdNm = str(s.trade).slice(0, 100);
    if (exp) { v.BuyerDtls.Gstin = 'URP'; v.BuyerDtls.Pin = 999999; v.ExpDtls = { CntCode: str(doc.exportCountry || '').toUpperCase().slice(0, 2) || undefined }; if (!v.ExpDtls.CntCode) delete v.ExpDtls; }
    if (t.reverseCharge) v.ValDtls.TotInvVal = n2(t.total);
    if (doc.kind === 'credit-note' && doc.original) v.RefDtls = { PrecDocDtls: [{ InvNo: str(doc.original).toUpperCase(), InvDt: irpDate(doc.originalDate) || irpDate(doc.date) }] };
    var acct = /A\/?c(?:count)?\.?\s*(?:no\.?)?\s*[:#]?\s*(\d{6,18})/i.exec(str(doc.payment)), ifsc = /\b([A-Z]{4}0[A-Z0-9]{6})\b/.exec(str(doc.payment));
    if (acct || ifsc) v.PayDtls = { Nm: str(s.name).slice(0, 100), AccDet: acct ? acct[1] : undefined, FinInsBr: ifsc ? ifsc[1] : undefined, Mode: 'Credit Transfer' };
    return JSON.parse(JSON.stringify(v));
  }
  /* the INV-01 v1.1 field rules this file uses: required fields, types, lengths and patterns, and the IRP value checks */
  var GSTIN_RE = /^([0-9]{2}[0-9A-Z]{13}|URP)$/;
  function checkIrp(j) {
    var e = [];
    function req(o, k, where) { if (!o || o[k] == null || o[k] === '') { e.push(where + '.' + k + ' is required'); return false; } return true; }
    function len(o, k, a, b, where) { if (o && o[k] != null && (String(o[k]).length < a || String(o[k]).length > b)) e.push(where + '.' + k + ' must be ' + a + '–' + b + ' characters'); }
    function num(o, k, where, max) { if (o && o[k] != null && (typeof o[k] !== 'number' || !isFinite(o[k]) || o[k] < 0 || (max && o[k] > max))) e.push(where + '.' + k + ' must be a number'); }
    if (!j || typeof j !== 'object') return { ok: false, errors: ['Not a JSON object'] };
    if (j.Version !== '1.1') e.push('Version must be "1.1"');
    if (req(j, 'TranDtls', '')) { if (j.TranDtls.TaxSch !== 'GST') e.push('TranDtls.TaxSch must be GST'); if (!/^(B2B|SEZWP|SEZWOP|EXPWP|EXPWOP|DEXP)$/.test(j.TranDtls.SupTyp)) e.push('TranDtls.SupTyp is not allowed'); if (j.TranDtls.RegRev && !/^[YN]$/.test(j.TranDtls.RegRev)) e.push('TranDtls.RegRev must be Y or N'); }
    if (req(j, 'DocDtls', '')) {
      if (!/^(INV|CRN|DBN)$/.test(j.DocDtls.Typ)) e.push('DocDtls.Typ must be INV, CRN or DBN');
      if (!/^([A-Z1-9][A-Z0-9/-]{0,15})$/.test(j.DocDtls.No || '')) e.push('DocDtls.No: up to 16 letters, digits, / or -, not starting with 0, / or -');
      if (!/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2])\/\d{4}$/.test(j.DocDtls.Dt || '')) e.push('DocDtls.Dt must be DD/MM/YYYY');
    }
    ['SellerDtls', 'BuyerDtls'].forEach(function (w) {
      var p = j[w];
      if (!req(j, w, '')) return;
      if (!GSTIN_RE.test(p.Gstin || '') || (w === 'SellerDtls' && p.Gstin === 'URP')) e.push(w + '.Gstin is not a valid GSTIN');
      else if (p.Gstin !== 'URP' && D.gstinOk && !D.gstinOk(p.Gstin)) e.push(w + '.Gstin check digit is wrong');
      req(p, 'LglNm', w); len(p, 'LglNm', 3, 100, w); req(p, 'Addr1', w); len(p, 'Addr1', 1, 100, w); req(p, 'Loc', w); len(p, 'Loc', 3, 50, w);
      if (!(p.Pin >= 100000 && p.Pin <= 999999)) e.push(w + '.Pin must be a 6-digit PIN code');
      if (!/^(\d{2})$/.test(p.Stcd || '')) e.push(w + '.Stcd must be a 2-digit state code');
      if (p.Ph != null) len(p, 'Ph', 6, 12, w);
      if (p.Em != null) len(p, 'Em', 6, 100, w);
      if (w === 'BuyerDtls' && !/^\d{2}$/.test(p.Pos || '')) e.push('BuyerDtls.Pos (place of supply) must be a 2-digit state code');
    });
    var items = j.ItemList || [];
    if (!items.length || items.length > 1000) e.push('ItemList needs 1 to 1000 items');
    var sum = { ass: 0, c: 0, s: 0, i: 0 };
    items.forEach(function (it, k) {
      var w = 'ItemList[' + k + ']';
      ['SlNo', 'IsServc', 'HsnCd', 'UnitPrice', 'TotAmt', 'AssAmt', 'GstRt', 'TotItemVal'].forEach(function (f) { req(it, f, w); });
      if (!/^\d{4}(\d{2})?(\d{2})?$/.test(it.HsnCd || '')) e.push(w + '.HsnCd must be 4, 6 or 8 digits');
      if (!/^[YN]$/.test(it.IsServc || '')) e.push(w + '.IsServc must be Y or N');
      ['Qty', 'UnitPrice', 'TotAmt', 'Discount', 'AssAmt', 'GstRt', 'IgstAmt', 'CgstAmt', 'SgstAmt', 'TotItemVal'].forEach(function (f) { num(it, f, w); });
      if ([0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40].indexOf(it.GstRt) < 0) e.push(w + '.GstRt ' + it.GstRt + ' is not a GST rate the IRP accepts');
      var c = function (v) { return Math.round((v || 0) * 100); };
      if (Math.abs(c((it.Qty || 0) * it.UnitPrice) - c(it.TotAmt)) > 100) e.push(w + ': TotAmt must be Qty × UnitPrice');
      if (Math.abs(c(it.TotAmt) - c(it.Discount) - c(it.AssAmt)) > 100) e.push(w + ': AssAmt must be TotAmt − Discount');
      if (Math.abs(c(it.AssAmt) + c(it.IgstAmt) + c(it.CgstAmt) + c(it.SgstAmt) - c(it.TotItemVal)) > 100 && j.TranDtls && j.TranDtls.RegRev !== 'Y') e.push(w + ': TotItemVal must be AssAmt plus tax');
      var tx = c(it.AssAmt) * it.GstRt / 100;
      if (it.IgstAmt ? Math.abs(c(it.IgstAmt) - tx) > 100 : Math.abs(c(it.CgstAmt) + c(it.SgstAmt) - tx) > 100) e.push(w + ': tax does not match AssAmt × GstRt');
      if (it.IgstAmt && (it.CgstAmt || it.SgstAmt)) e.push(w + ': IGST and CGST/SGST cannot both be charged');
      sum.ass += c(it.AssAmt); sum.c += c(it.CgstAmt); sum.s += c(it.SgstAmt); sum.i += c(it.IgstAmt);
    });
    var v = j.ValDtls;
    if (req(j, 'ValDtls', '')) {
      ['AssVal', 'TotInvVal'].forEach(function (f) { req(v, f, 'ValDtls'); });
      var c2 = function (x2) { return Math.round((x2 || 0) * 100); };
      if (Math.abs(c2(v.AssVal) - sum.ass) > 100) e.push('ValDtls.AssVal must be the sum of the items’ AssAmt');
      if (Math.abs(c2(v.CgstVal) - sum.c) > 100 || Math.abs(c2(v.SgstVal) - sum.s) > 100 || Math.abs(c2(v.IgstVal) - sum.i) > 100) e.push('ValDtls tax values must be the sums of the items');
      var tot = c2(v.AssVal) + (j.TranDtls && j.TranDtls.RegRev === 'Y' ? 0 : c2(v.CgstVal) + c2(v.SgstVal) + c2(v.IgstVal)) + c2(v.OthChrg) - c2(v.Discount) + c2(v.RndOffAmt);
      if (Math.abs(tot - c2(v.TotInvVal)) > 100) e.push('ValDtls.TotInvVal must be the values plus tax, charges and round-off');
      if (Math.abs(c2(v.RndOffAmt)) > 9999) e.push('ValDtls.RndOffAmt must be between −99.99 and 99.99');
    }
    if (j.SellerDtls && j.BuyerDtls && j.SellerDtls.Gstin === j.BuyerDtls.Gstin) e.push('Seller and buyer GSTIN cannot be the same');
    if (j.BuyerDtls && j.SellerDtls && items.length && j.TranDtls && j.TranDtls.SupTyp === 'B2B') {
      var inter = j.SellerDtls.Stcd !== j.BuyerDtls.Pos;
      if (items.some(function (it) { return inter ? it.CgstAmt || it.SgstAmt : it.IgstAmt; })) e.push('Intra-state supplies charge CGST + SGST, inter-state supplies IGST');
    }
    return { ok: !e.length, errors: e };
  }

  /* ---------- what each format needs from the person, in plain words ---------- */
  function formats(doc) {
    var k = doc.kind, c = doc.country, out = [];
    if ((c === 'DE' || c === 'FR' || c === 'NL') && (k === 'invoice' || k === 'tax-invoice' || k === 'credit-note')) out.push('facturx');
    if (c === 'DE' && (k === 'invoice' || k === 'tax-invoice')) out.push('xrechnung');
    if (c === 'IN' && (k === 'tax-invoice' || k === 'credit-note')) out.push('irp');
    return out;
  }
  function plain(errs) { return errs.map(function (s) { return s; }); }
  function build(fmt, doc) {
    if (fmt === 'irp') { var j = irp(doc); var ci = checkIrp(j); return { kind: 'json', text: JSON.stringify(j, null, 2), data: j, check: ci, name: fileBase(doc) + '-irp.json', mime: 'application/json' }; }
    var m = model(doc);
    if (doc.currency !== 'EUR' && fmt === 'xrechnung') { /* still built; the check says so */ }
    if (fmt === 'xrechnung') { var ux = ubl(m), cu = checkUbl(ux); return { kind: 'xml', text: ux, check: cu, name: fileBase(doc) + '-xrechnung.xml', mime: 'application/xml' }; }
    var cx = cii(m), cc = checkCii(cx);
    return { kind: 'pdf', text: cx, check: cc, name: fileBase(doc) + '-factur-x.pdf', mime: 'application/pdf' };
  }
  function fileBase(doc) { return (D.title(doc.kind, doc.country, 'en').a + '-' + (doc.number || 'draft')).replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').slice(0, 80); }

  /* ---------- PDF/A-3: the Factur-X container ---------- */
  /* A small sRGB (IEC 61966-2.1) ICC v2 display profile written here (matrix/TRC: D50-adapted primaries, the sRGB
     tone curve in 1024 steps), so no third-party profile file is needed. */
  function srgbIcc() {
    var tags = [], data = [];
    function u32(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
    function s15(v) { return u32(Math.round(v * 65536) >>> 0); }
    function sig(s) { return s.split('').map(function (ch) { return ch.charCodeAt(0); }); }
    function xyz(a, b, c) { return sig('XYZ ').concat([0, 0, 0, 0], s15(a), s15(b), s15(c)); }
    var descText = 'sRGB IEC61966-2.1 (JustEdit)';
    var desc = sig('desc').concat([0, 0, 0, 0], u32(descText.length + 1), sig(descText), [0], u32(0), u32(0), [0, 0, 0], new Array(67).fill(0));
    var cprtText = 'No copyright, use freely';
    var cprt = sig('text').concat([0, 0, 0, 0], sig(cprtText), [0]);
    var curve = sig('curv').concat([0, 0, 0, 0], u32(1024));
    for (var i = 0; i < 1024; i++) { var vv = i / 1023, lin = vv <= 0.04045 ? vv / 12.92 : Math.pow((vv + 0.055) / 1.055, 2.4), q16 = Math.round(lin * 65535); curve.push((q16 >> 8) & 255, q16 & 255); }
    var list = [['desc', desc], ['cprt', cprt], ['wtpt', xyz(0.9642, 1, 0.8249)], ['rXYZ', xyz(0.4360747, 0.2225045, 0.0139322)], ['gXYZ', xyz(0.3850649, 0.7168786, 0.0971045)], ['bXYZ', xyz(0.1430804, 0.0606169, 0.7141733)], ['rTRC', curve], ['gTRC', null], ['bTRC', null]];
    var off = 128 + 4 + list.length * 12, curveOff = 0;
    list.forEach(function (t) {
      if (!t[1]) { tags.push([t[0], curveOff, curve.length]); return; }
      while (off % 4) { data.push(0); off++; }
      if (t[0] === 'rTRC') curveOff = off;
      tags.push([t[0], off, t[1].length]); data = data.concat(t[1]); off += t[1].length;
    });
    while (off % 4) { data.push(0); off++; }
    var now = new Date(Date.UTC(2026, 10, 18));
    var head = u32(off).concat([0, 0, 0, 0], [2, 0x10, 0, 0], sig('mntr'), sig('RGB '), sig('XYZ '),
      [now.getUTCFullYear() >> 8, now.getUTCFullYear() & 255, 0, now.getUTCMonth() + 1, 0, now.getUTCDate(), 0, 0, 0, 0, 0, 0],
      sig('acsp'), [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], new Array(8).fill(0), u32(0), s15(0.9642), s15(1), s15(0.8249), [0, 0, 0, 0], new Array(16).fill(0), new Array(28).fill(0));
    var table = u32(tags.length);
    tags.forEach(function (t) { table = table.concat(sig(t[0]), u32(t[1]), u32(t[2])); });
    return new Uint8Array(head.concat(table, data));
  }
  function xmpDate(dte) { return dte.toISOString().replace(/\.\d{3}Z$/, 'Z'); }
  function xmp(meta) {
    var x2 = x;
    var props = [['DocumentFileName', 'The name of the embedded XML document'], ['DocumentType', 'The type of the hybrid document in capital letters, e.g. INVOICE or ORDER'], ['Version', 'The actual version of the standard applying to the embedded XML document'], ['ConformanceLevel', 'The conformance level of the embedded XML document']];
    return '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n' +
      '<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>\n' +
      '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:format>application/pdf</dc:format><dc:title><rdf:Alt><rdf:li xml:lang="x-default">' + x2(meta.title) + '</rdf:li></rdf:Alt></dc:title>' +
      (meta.author ? '<dc:creator><rdf:Seq><rdf:li>' + x2(meta.author) + '</rdf:li></rdf:Seq></dc:creator>' : '') + '<dc:description><rdf:Alt><rdf:li xml:lang="x-default">' + x2(meta.subject) + '</rdf:li></rdf:Alt></dc:description></rdf:Description>\n' +
      '<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>' + x2(meta.producer) + '</pdf:Producer><pdf:Keywords>' + x2(meta.keywords) + '</pdf:Keywords></rdf:Description>\n' +
      '<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>' + x2(meta.creator) + '</xmp:CreatorTool><xmp:CreateDate>' + meta.date + '</xmp:CreateDate><xmp:ModifyDate>' + meta.date + '</xmp:ModifyDate><xmp:MetadataDate>' + meta.date + '</xmp:MetadataDate></rdf:Description>\n' +
      '<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"><pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">' +
      '<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix><pdfaSchema:property><rdf:Seq>' +
      props.map(function (p) { return '<rdf:li rdf:parseType="Resource"><pdfaProperty:name>' + p[0] + '</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>' + p[1] + '</pdfaProperty:description></rdf:li>'; }).join('') +
      '</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>\n' +
      '<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>factur-x.xml</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>' + x2(meta.level) + '</fx:ConformanceLevel></rdf:Description>\n' +
      '</rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>';
  }
  function enc(s) { return new TextEncoder().encode(s); }
  /* facturx(doc) → Promise<{ bytes, name, xml, check, warnings }> */
  function facturx(doc, opts) {
    opts = opts || {};
    var R = LE.docsRender, m = model(doc), xml = cii(m, { profile: 'EN 16931' }), chk = checkCii(xml);
    return R.layout(doc, opts).then(function (res) {
      var warnings = res.warnings.slice();
      if (res.fonts && res.fonts.std) warnings.push({ id: 'pdfa-fonts', text: 'A standard font was used, which PDF/A does not allow: this file is not PDF/A conformant.' });
      return R.toPDF(res, {
        save: { useObjectStreams: false },
        finish: function (pdf, L) {
          var when = opts.date || new Date(); when = new Date(Math.floor(when.getTime() / 1000) * 1000);
          var title = (D.title(m.kind, m.country, 'en').a + ' ' + m.number).trim(), author = m.seller.name, subject = title + (m.buyer.name ? ' for ' + m.buyer.name : '');
          var producer = 'JustEdit documents (pdf-lib)', creator = 'JustEdit', keywords = ['Factur-X', 'EN 16931', m.country, m.currency];
          pdf.setTitle(title, { showInWindowTitleBar: true }); pdf.setSubject(subject); pdf.setKeywords(keywords); pdf.setCreator(creator); pdf.setProducer(producer);
          pdf.setCreationDate(when); pdf.setModificationDate(when);
          if (author) pdf.setAuthor(author); else { try { pdf.getInfoDict().delete(L.PDFName.of('Author')); } catch (e) {} }
          var ctx = pdf.context;
          var meta = ctx.stream(enc(xmp({ title: title, author: author, subject: subject, producer: producer, creator: creator, keywords: keywords.join(' '), date: xmpDate(when), level: 'EN 16931' })), { Type: 'Metadata', Subtype: 'XML' });
          pdf.catalog.set(L.PDFName.of('Metadata'), ctx.register(meta));
          var icc = ctx.flateStream(srgbIcc(), { N: 3 });
          var intent = ctx.obj({ Type: 'OutputIntent', S: 'GTS_PDFA1', OutputConditionIdentifier: L.PDFString.of('sRGB IEC61966-2.1'), Info: L.PDFString.of('sRGB IEC61966-2.1'), RegistryName: L.PDFString.of('http://www.color.org'), DestOutputProfile: ctx.register(icc) });
          pdf.catalog.set(L.PDFName.of('OutputIntents'), ctx.obj([ctx.register(intent)]));
          var id = Array.from(enc(m.number + '|' + m.issue + '|' + when.getTime() + '|' + xml.length)).reduce(function (h, b) { return (h * 31 + b) >>> 0; }, 7).toString(16);
          while (id.length < 32) id += (id.length * 2654435761 >>> 0).toString(16);
          id = id.slice(0, 32).toUpperCase();
          ctx.trailerInfo.ID = ctx.obj([L.PDFHexString.of(id), L.PDFHexString.of(id)]);
          return pdf.attach(enc(xml), 'factur-x.xml', { mimeType: 'text/xml', description: 'Factur-X/ZUGFeRD invoice data (EN 16931)', creationDate: when, modificationDate: when, afRelationship: L.AFRelationship.Alternative });
        }
      }).then(function (bytes) { return { bytes: bytes, name: fileBase(doc) + '-factur-x.pdf', xml: xml, check: chk, warnings: warnings }; });
    });
  }

  LE.docsEinvoice = {
    model: model, address: address, unitCode: unitCode, cii: cii, ubl: ubl, irp: irp, checkCii: checkCii, checkUbl: checkUbl, checkIrp: checkIrp,
    facturx: facturx, formats: formats, build: build, srgbIcc: srgbIcc, xmp: xmp, fileBase: fileBase, plain: plain, XR_ID: XR_ID
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* JustEdit: the HRA proof pack (docs/FORMAT-PDF-WORKFLOW.md, "rent-receipts" and "compress-to"). One form makes the financial
   year's rent receipts with the Documents rent receipt (le-docs-render.js), adds the proofs a person drops in (rent agreement,
   landlord's PAN card, bank statements), joins everything behind a cover and contents page, numbers the pages and makes the
   file smaller than an HR portal's limit. The whole job is a declarative PDF workflow, saved on this device, so next year it
   runs again with the same details. Nothing leaves the device.

   Rules it follows (checked 18 Nov 2026, see assets/data/help/workflows.json):
   - Landlord's PAN: needed when the rent paid in the year is more than ₹1,00,000 (CBDT; employers ask for it with the
     declaration that replaced Form 12BB from 1 April 2026).
   - Revenue stamp: a receipt for more than ₹5,000 paid in cash carries a ₹1 revenue stamp (Indian Stamp Act, 1899, Schedule I,
     Article 53). The receipt only rules a box for a real stamp; it never draws one.

   LE.hraPack: fy(), periods(d), check(d), doc(d), receipts(d), workflow(d, o), fromWorkflow(w), run(d, proofs, o), open(o) */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.hraPack && LE.hraPack.version) return;
  var d = global.document;

  var PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
  var PAN_LIMIT = 100000;      /* rupees a year */
  var STAMP_LIMIT = 5000;      /* rupees a receipt, cash */
  var MODES = [['bank-transfer', 'Bank', 'bank transfer'], ['upi', 'UPI', 'UPI'], ['cheque', 'Cheque', 'cheque'], ['cash', 'Cash', 'cash']];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var KINDS = [
    { id: 'agreement', label: 'Rent agreement', hint: 'The signed rent or leave-and-licence agreement', multi: false, re: /agree|lease|licen[cs]e|deed|tenancy|contract/i },
    { id: 'pan', label: 'Landlord’s PAN card', hint: 'A copy of the landlord’s PAN card', multi: false, re: /\bpan\b|pan[-_ ]?card|pancard/i },
    { id: 'bank', label: 'Rent payment proof', hint: 'Bank statements or UPI history showing the rent', multi: true, re: /bank|statement|passbook|upi|transfer|neft|imps|payment/i },
    { id: 'other', label: 'Other proof', hint: 'Anything else HR asked for', multi: true, re: null }
  ];
  var TARGETS = [[100, '100 KB'], [200, '200 KB'], [500, '500 KB'], [1024, '1 MB'], [2048, '2 MB']];
  var DESIGNS = ['ledger', 'paper', 'meridian', 'heritage', 'aurum', 'swiss'];
  var WF_ID = 'hra-proof-pack';

  /* ---------- the rules, as plain functions ---------- */
  function str(v) { return v == null ? '' : String(v); }
  function fyStart(now) { now = now || new Date(); return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; }
  function fyLabel(y) { return y + '-' + ('0' + ((y + 1) % 100)).slice(-2); }
  function rupees(s) { var t = str(s).replace(/[₹,\s]|rs\.?|inr/gi, ''); if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN; return Number(t); }
  function inr(n) { if (!isFinite(n)) return '₹—'; var neg = n < 0; n = Math.abs(Math.round(n * 100) / 100); var whole = Math.floor(n), frac = Math.round((n - whole) * 100); var s = String(whole), last = s.slice(-3), rest = s.slice(0, -3); if (rest) last = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last; return (neg ? '−' : '') + '₹' + last + (frac ? '.' + ('0' + frac).slice(-2) : ''); }
  function int(v, a, b, dflt) { v = Math.round(Number(v)); return isFinite(v) && v >= a && v <= b ? v : dflt; }
  /* Fills defaults: year 0 means "the current financial year" (so a saved workflow follows the calendar). */
  function normalize(x) {
    x = x || {};
    var o = {
      tenant: str(x.tenant).trim().slice(0, 120), landlord: str(x.landlord).trim().slice(0, 120),
      landlordPan: str(x.landlordPan).trim().toUpperCase().replace(/\s+/g, '').slice(0, 10),
      property: str(x.property).trim().slice(0, 300), rent: str(x.rent).trim().slice(0, 20),
      mode: MODES.some(function (m) { return m[0] === x.mode; }) ? x.mode : 'bank-transfer',
      year: int(x.year, 0, 2100, 0), period: x.period === 'quarterly' ? 'quarterly' : 'monthly',
      startMonth: int(x.startMonth, 1, 12, 4), months: int(x.months, 1, 12, 12), payDay: int(x.payDay, 1, 28, 1),
      design: DESIGNS.indexOf(x.design) >= 0 || /^[a-z-]{2,40}$/.test(str(x.design)) ? str(x.design) : 'ledger',
      employer: str(x.employer).trim().slice(0, 80), targetKB: int(x.targetKB, 50, 20480, 1024), allowPictures: x.allowPictures === true
    };
    if (o.period === 'quarterly') { o.startMonth = 4; o.months = 12; }
    return o;
  }
  function fyOf(o) { return o.year || fyStart(); }
  /* The receipts' periods: [{ from: 'YYYY-MM', to: 'YYYY-MM', label, months }] */
  function periods(x) {
    var o = normalize(x), y = fyOf(o), per = o.period === 'quarterly' ? 3 : 1;
    /* months from the FY's April: start month 4 → 0, … 3 (March) → 11 */
    var off = (o.startMonth + 8) % 12, count = Math.min(o.months, 12 - off);
    var out = [];
    function ym(k) { var m = 3 + off + k; return { y: y + Math.floor(m / 12), m: m % 12 }; }
    for (var k = 0; k < count; k += per) {
      var a = ym(k), b = ym(Math.min(count, k + per) - 1);
      out.push({ from: a.y + '-' + ('0' + (a.m + 1)).slice(-2), to: b.y + '-' + ('0' + (b.m + 1)).slice(-2), months: Math.min(per, count - k),
        label: per === 1 ? MONTHS[a.m] + ' ' + a.y : MONTHS[a.m] + ' – ' + MONTHS[b.m] + ' ' + b.y });
    }
    return out;
  }
  function modeOf(id) { return MODES.filter(function (m) { return m[0] === id; })[0] || MODES[0]; }
  /* { ok, errors: [{ field, text }], annual, perReceipt, count, panNeeded, stampNeeded, fy } */
  function check(x) {
    var o = normalize(x), errors = [];
    var monthly = rupees(o.rent), ps = periods(o);
    var monthsPaid = ps.reduce(function (s, p) { return s + p.months; }, 0);
    var annual = isFinite(monthly) ? monthly * monthsPaid : NaN;
    var perReceipt = isFinite(monthly) ? monthly * (o.period === 'quarterly' ? 3 : 1) : NaN;
    var panNeeded = isFinite(annual) && annual > PAN_LIMIT;
    function err(field, text) { errors.push({ field: field, text: text }); }
    if (!o.tenant) err('tenant', 'Add your name as the tenant.');
    if (!o.landlord) err('landlord', 'Add the landlord’s name.');
    if (!o.property) err('property', 'Add the address of the rented home.');
    if (!o.rent) err('rent', 'Add the monthly rent.');
    else if (!isFinite(monthly) || monthly <= 0) err('rent', 'Write the monthly rent as a number, like 28000.');
    else if (monthly > 10000000) err('rent', 'That rent looks too large. Write the monthly rent, like 28000.');
    if (o.landlordPan && !PAN_RE.test(o.landlordPan)) err('landlordPan', 'A PAN has 10 characters, like ABCDE1234F.');
    else if (panNeeded && !o.landlordPan) err('landlordPan', 'The landlord’s PAN is needed: the rent this year is ' + inr(annual) + ', more than ₹1,00,000. If your landlord has no PAN, ask HR about a declaration from the landlord.');
    return { ok: !errors.length, errors: errors, annual: annual, perReceipt: perReceipt, count: ps.length, monthsPaid: monthsPaid,
      panNeeded: panNeeded, stampNeeded: o.mode === 'cash' && isFinite(perReceipt) && perReceipt > STAMP_LIMIT, fy: fyLabel(fyOf(o)), periods: ps };
  }
  /* The Documents rent receipt (le-docs-core.js) for these details. */
  function doc(x, extra) {
    var o = normalize(x), D = LE.docs;
    if (!D) throw new Error('Documents are not loaded.');
    var ps = periods(o), y = fyOf(o);
    var base = D.blank('rent-receipt', 'IN');
    base.design = o.design;
    base.number = 'HRA-' + fyLabel(y);
    base.seller = { name: o.landlord };
    base.sign = { name: o.landlord, title: 'Landlord' };
    base.signature = extra && extra.signature ? extra.signature : '';
    base.logo = '';
    base.rent = { tenant: o.tenant, landlord: o.landlord, landlordPan: o.landlordPan, property: o.property, amount: String(rupees(o.rent)),
      months: String(ps.reduce(function (s, p) { return s + p.months; }, 0)), from: ps.length ? ps[0].from : y + '-04', mode: modeOf(o.mode)[2],
      period: o.period, payDay: o.payDay };
    base.words = true;
    return D.sanitize ? D.sanitize(base) : base;
  }
  function need(ids) { return LE.modules && LE.modules.need ? Promise.all(ids.map(function (id) { return LE.modules.loaded && LE.modules.loaded(id) ? null : LE.modules.need(id); })) : Promise.resolve(); }
  /* → { name, bytes, pages, doc } */
  function receipts(x, extra) {
    var c = check(x);
    if (!c.ok) return Promise.reject(new Error(c.errors[0].text));
    return need(['documents-render']).then(function () {
      var dc = doc(x, extra);
      return LE.docsRender.pdf(dc, { design: dc.design }).then(function (r) { return { name: 'Rent receipts FY ' + c.fy + '.pdf', bytes: r.bytes, pages: r.pages, doc: dc }; });
    });
  }
  /* The workflow step's runner (le-pdf-office.js calls it with the step's parameters). */
  function receiptsFromStep(p, ctx) { return receipts(p, ctx && ctx.extra); }

  /* ---------- the workflow ---------- */
  function workflow(x, opts) {
    var o = normalize(x), y = fyOf(o), ps = periods(o);
    var span = ps.length ? monthLabel(ps[0].from) + ' – ' + monthLabel(ps[ps.length - 1].to) : '';
    var keepYear = opts && opts.fixedYear ? y : o.year;
    return {
      format: 'justedit-flow', version: '1.0',
      metadata: { id: WF_ID, name: 'HRA proof pack', description: 'Rent receipts for the financial year, then the rent agreement, the landlord’s PAN card and payment proofs, behind a cover and contents, numbered and made smaller for the HR portal.', author: '', tags: ['hra', 'rent', 'india', 'tax-proof'], created: new Date().toISOString().slice(0, 10) },
      steps: [
        { id: 'receipts', operation: 'rent-receipts', label: 'Make rent receipts', enabled: true,
          parameters: { tenant: o.tenant, landlord: o.landlord, landlordPan: o.landlordPan, property: o.property, rent: o.rent, mode: o.mode, year: keepYear, period: o.period, startMonth: o.startMonth, months: o.months, payDay: o.payDay, design: o.design } },
        { id: 'pack', operation: 'bundle', label: 'Cover, contents and bookmarks', enabled: true,
          parameters: { title: 'HRA proof pack', subtitle: ('Rent receipts and proofs · FY ' + fyLabel(y) + (span ? ' (' + span + ')' : '')).slice(0, 160), preparedBy: o.tenant.slice(0, 80), preparedFor: o.employer, date: 'today', cover: true, contents: true, bookmarks: true, paper: 'a4' } },
        { id: 'numbers', operation: 'page-numbers', label: 'Number the pages', enabled: true, parameters: { position: 'bc', format: 'page-n-of-N', start: 1, skipFirst: true, size: 9 } },
        { id: 'size', operation: 'compress-to', label: 'Make it smaller than ' + sizeLabel(o.targetKB), enabled: true, parameters: { targetKB: o.targetKB, allowPictures: o.allowPictures } }
      ]
    };
  }
  /* Details back from a saved workflow (the next year's run). */
  function fromWorkflow(w) {
    var v = LE.pdfOffice ? LE.pdfOffice.validateWorkflow(w) : { ok: true, workflow: w };
    if (!v.ok) return null;
    var st = v.workflow.steps, out = {};
    st.forEach(function (s) {
      if (s.operation === 'rent-receipts') Object.keys(s.parameters).forEach(function (k) { out[k] = s.parameters[k]; });
      if (s.operation === 'bundle') out.employer = s.parameters.preparedFor || '';
      if (s.operation === 'compress-to') { out.targetKB = s.parameters.targetKB; out.allowPictures = s.parameters.allowPictures; }
    });
    return out.tenant != null ? normalize(out) : null;
  }
  function monthLabel(ym) { return MONTHS[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }
  function sizeLabel(kb) { return kb >= 1024 ? (Math.round(kb / 102.4) / 10) + ' MB' : kb + ' KB'; }
  function fmtBytes(n) { return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function saved() { try { var all = LE.pdfOffice ? LE.pdfOffice.workflows.saved() : []; var w = all.filter(function (x) { return x.metadata.id === WF_ID; })[0]; return w ? fromWorkflow(w) : null; } catch (e) { return null; } }
  function save(x) { if (!LE.pdfOffice) throw new Error('The Office kit is not loaded.'); return LE.pdfOffice.workflows.save(workflow(x)); }

  /* ---------- proofs ---------- */
  function kindOf(id) { return KINDS.filter(function (k) { return k.id === id; })[0] || KINDS[3]; }
  function guessKind(name) { for (var i = 0; i < KINDS.length - 1; i++) if (KINDS[i].re.test(str(name))) return KINDS[i].id; return 'other'; }
  function isPdf(name, type) { return /pdf$/i.test(type || '') || /\.pdf$/i.test(name || ''); }
  function bytesOf(x) { if (x instanceof Uint8Array) return Promise.resolve(x); if (x && x.arrayBuffer) return x.arrayBuffer().then(function (b) { return new Uint8Array(b); }); if (x instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(x)); return Promise.reject(new Error('Unreadable file')); }
  /* An image proof becomes an A4 page (photos of a PAN card or a passbook are common). */
  function imageToPdf(bytes, type) {
    var L = global.PDFLib;
    var blob = new Blob([bytes], { type: type || 'image/jpeg' });
    return (global.createImageBitmap ? createImageBitmap(blob) : Promise.reject(new Error('This browser cannot read that picture.'))).then(function (bmp) {
      var max = 2000, s = Math.min(1, max / Math.max(bmp.width, bmp.height));
      var c = d.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
      var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      return new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.86); }).then(function (b) { c.width = c.height = 0; return b.arrayBuffer(); });
    }).then(function (jpg) {
      return L.PDFDocument.create().then(function (pdf) {
        return pdf.embedJpg(new Uint8Array(jpg)).then(function (img) {
          var land = img.width > img.height, pw = land ? 841.89 : 595.28, ph = land ? 595.28 : 841.89, m = 36;
          var k = Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height);
          var page = pdf.addPage([pw, ph]);
          page.drawImage(img, { x: (pw - img.width * k) / 2, y: (ph - img.height * k) / 2, width: img.width * k, height: img.height * k });
          return pdf.save({ useObjectStreams: true });
        });
      });
    });
  }
  /* proofs: [{ kind, name, bytes | file, type }] → PDFs in pack order, named for the contents page. */
  function packFiles(proofs) {
    var order = KINDS.map(function (k) { return k.id; });
    var list = (proofs || []).map(function (p, i) { return { p: p, i: i, k: order.indexOf(p.kind) < 0 ? 3 : order.indexOf(p.kind) }; });
    list.sort(function (a, b) { return a.k - b.k || a.i - b.i; });
    var counts = {};
    list.forEach(function (x) { counts[x.k] = (counts[x.k] || 0) + 1; });
    var seen = {};
    return list.reduce(function (pr, x) {
      return pr.then(function (out) {
        var p = x.p, K = KINDS[x.k];
        seen[x.k] = (seen[x.k] || 0) + 1;
        var base = str(p.name).replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60);
        var title = counts[x.k] > 1 ? K.label + ' ' + seen[x.k] + (base ? ' (' + base + ')' : '') : K.label;
        return bytesOf(p.bytes || p.file).then(function (b) {
          return isPdf(p.name, p.type) ? b : imageToPdf(b, p.type || (p.file && p.file.type));
        }).then(function (b) { out.push({ name: title + '.pdf', bytes: b, kind: K.id, title: title }); return out; });
      });
    }, Promise.resolve([]));
  }
  /* run(details, proofs, { onProgress(done, total, label), isCancelled, signature }) →
     { bytes, name, pages, log, size: { reached, bytes, targetBytes, before }, order: [titles], workflow } */
  function run(x, proofs, opts) {
    opts = opts || {};
    var c = check(x);
    if (!c.ok) return Promise.reject(new Error(c.errors[0].text));
    var o = normalize(x), wf = workflow(o);
    return need(['documents-render', 'office', 'bulk']).then(function () {
      return global.PDFLib ? null : (LE.pdf && LE.pdf.ready ? LE.pdf.ready() : null);
    }).then(function () { return packFiles(proofs); }).then(function (files) {
      var order = ['Rent receipts FY ' + c.fy].concat(files.map(function (f) { return f.title; }));
      return LE.pdfOffice.runWorkflow(files.map(function (f) { return { name: f.name, bytes: f.bytes }; }), wf, {
        onProgress: opts.onProgress, isCancelled: opts.isCancelled, extra: { signature: opts.signature || '' }
      }).then(function (res) {
        var f = res.files[0];
        var sizeLog = res.log.filter(function (l) { return l.operation === 'compress-to'; })[0];
        var size = sizeLog && sizeLog.report ? sizeLog.report : { reached: true, bytes: f.bytes.length, targetBytes: o.targetKB * 1024 };
        return countPages(f.bytes).then(function (pages) {
          return { bytes: f.bytes, name: 'HRA-proof-pack-FY-' + c.fy + '.pdf', pages: pages, log: res.log, size: size, order: order, workflow: res.workflow, receipts: c.count };
        });
      });
    });
  }
  function countPages(bytes) { try { return global.PDFLib.PDFDocument.load(bytes, { updateMetadata: false }).then(function (p) { return p.getPageCount(); }, function () { return 0; }); } catch (e) { return Promise.resolve(0); } }

  /* ====================================================================== the guided flow (a dialog in the PDF Studio) */
  var UI = null;
  function esc(s) { return str(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function h(html) { var t = d.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var IC = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>', receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    check: '<path d="m5 12 5 5 9-10"/>', warn: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17.2v.1"/>', down: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M5 20h14"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>', grip: '<path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"/>'
  };
  function ic(n) { return SVG + (IC[n] || '') + '</svg>'; }
  function say(t) { if (global.PS && PS.say) PS.say(t, 5000); }
  function download(bytes, name, type) {
    var url = URL.createObjectURL(new Blob([bytes], { type: type || 'application/pdf' }));
    var a = d.createElement('a'); a.href = url; a.download = name; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function open(opts) {
    opts = opts || {};
    if (UI && UI.dlg.isConnected) { if (!UI.dlg.open) UI.dlg.showModal(); return UI; }
    var start = Object.assign({}, saved() || {}, opts.details || {});
    var S = { det: normalize(Object.assign({ targetKB: 200 }, start)), proofs: [], signature: '', running: null, result: null, remember: true };
    if (!start.year) S.det.year = 0;
    var y0 = fyStart(), years = [y0 - 1, y0, y0 + 1];
    var dlg = h('<dialog class="wfk wfk-hra" aria-labelledby="wfk-hra-title"></dialog>');
    dlg.innerHTML =
      '<div class="wfk-shell">' +
      '<header class="wfk-head"><span class="wfk-badge">' + ic('receipt') + '</span><div class="wfk-titles"><h2 id="wfk-hra-title">HRA proof pack</h2>' +
      '<p>Rent receipts for the year, your proofs, one PDF under the portal’s limit. Made on this device; nothing is uploaded.</p></div>' +
      '<button type="button" class="wfk-x" data-a="close" aria-label="Close">' + ic('x') + '</button></header>' +
      '<div class="wfk-body"><div class="wfk-main">' +
      /* 1. receipts */
      '<section class="wfk-sec" aria-labelledby="wfk-h1"><h3 id="wfk-h1"><span class="wfk-num">1</span>Rent receipts</h3>' +
      '<div class="wfk-grid">' +
      '<label class="wfk-f" data-le-help="wf.hra.year"><span>Financial year</span><select class="wfk-in" data-k="year">' +
      '<option value="0">This year (FY ' + fyLabel(y0) + ')</option>' + years.map(function (y) { return '<option value="' + y + '">FY ' + fyLabel(y) + '</option>'; }).join('') + '</select></label>' +
      '<label class="wfk-f" data-le-help="wf.hra.rent"><span>Monthly rent (₹)</span><input class="wfk-in" data-k="rent" inputmode="decimal" autocomplete="off" placeholder="28000"></label>' +
      '<label class="wfk-f"><span>Your name (tenant)</span><input class="wfk-in" data-k="tenant" autocomplete="name"></label>' +
      '<label class="wfk-f"><span>Landlord’s name</span><input class="wfk-in" data-k="landlord" autocomplete="off"></label>' +
      '<label class="wfk-f wfk-wide"><span>Address of the rented home</span><textarea class="wfk-in" data-k="property" rows="2" autocomplete="street-address"></textarea></label>' +
      '<label class="wfk-f" data-le-help="wf.hra.pan"><span>Landlord’s PAN <em class="wfk-req" data-pan-tag></em></span><input class="wfk-in wfk-mono" data-k="landlordPan" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE1234F"><small class="wfk-help" data-pan-help></small></label>' +
      '<div class="wfk-f" data-le-help="wf.hra.mode"><span id="wfk-mode-l">Paid by</span><div class="wfk-seg" role="radiogroup" aria-labelledby="wfk-mode-l">' + MODES.map(function (m) { return '<button type="button" role="radio" data-mode="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div><small class="wfk-help" data-stamp-help></small></div>' +
      '<div class="wfk-f" data-le-help="wf.hra.period"><span id="wfk-per-l">Receipts</span><div class="wfk-seg" role="radiogroup" aria-labelledby="wfk-per-l"><button type="button" role="radio" data-period="monthly">Monthly · 12</button><button type="button" role="radio" data-period="quarterly">Quarterly · 4</button></div></div>' +
      '</div>' +
      '<details class="le-fold wfk-fold" data-le-fold="wf.hra.more"><summary>Receipt design, part of the year, payment day and signature</summary><div class="wfk-grid">' +
      '<label class="wfk-f" data-le-help="wf.hra.design"><span>Receipt design</span><select class="wfk-in" data-k="design">' + DESIGNS.map(function (id) { return '<option value="' + id + '">' + id.charAt(0).toUpperCase() + id.slice(1) + '</option>'; }).join('') + '</select></label>' +
      '<label class="wfk-f" data-le-help="wf.hra.months"><span>First month</span><select class="wfk-in" data-k="startMonth">' + [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map(function (m) { return '<option value="' + m + '">' + MONTHS[m - 1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="wfk-f" data-le-help="wf.hra.months"><span>Months of rent</span><select class="wfk-in" data-k="months">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<option value="' + m + '">' + m + '</option>'; }).join('') + '</select></label>' +
      '<label class="wfk-f" data-le-help="wf.hra.payday"><span>Rent paid on day</span><input class="wfk-in" data-k="payDay" type="number" min="1" max="28" inputmode="numeric"></label>' +
      '<div class="wfk-f" data-le-help="wf.hra.signature"><span>Landlord’s signature</span><div class="wfk-sig"><button type="button" class="btn btn-ghost btn-sm" data-a="sig">' + ic('up') + '<span>Add a picture</span></button><img alt="Landlord’s signature" hidden><button type="button" class="wfk-link" data-a="sig-x" hidden>Remove</button></div><small class="wfk-help">Used for this pack only; never saved.</small></div>' +
      '</div></details>' +
      '<p class="wfk-err" role="alert" hidden></p>' +
      '</section>' +
      /* 2. proofs */
      '<section class="wfk-sec" aria-labelledby="wfk-h2" data-le-help="wf.hra.proofs"><h3 id="wfk-h2"><span class="wfk-num">2</span>Other proofs <small>optional</small></h3>' +
      '<div class="wfk-slots">' + KINDS.map(function (k) {
        return '<div class="wfk-slot" data-kind="' + k.id + '"><button type="button" class="wfk-drop" data-a="pick" data-kind="' + k.id + '" aria-label="Add ' + esc(k.label) + '">' + ic('up') + '<span><b>' + esc(k.label) + '</b><small>' + esc(k.hint) + '</small></span></button><ul class="wfk-files" aria-label="' + esc(k.label) + ' files"></ul></div>';
      }).join('') + '</div><p class="wfk-note">PDFs or photos. Photos become A4 pages. Drop files anywhere on this window to add them.</p></section>' +
      /* 3. size */
      '<section class="wfk-sec" aria-labelledby="wfk-h3"><h3 id="wfk-h3"><span class="wfk-num">3</span>Size for the HR portal</h3>' +
      '<div class="wfk-chips" role="radiogroup" aria-label="Largest file size" data-le-help="wf.hra.size">' + TARGETS.map(function (t) { return '<button type="button" role="radio" class="wfk-chip" data-kb="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<label class="wfk-check" data-le-help="wf.hra.pictures"><input type="checkbox" data-k="allowPictures"><span>If it is still too big, turn pages into pictures <small>(text stops being selectable)</small></span></label>' +
      '<div class="wfk-grid"><label class="wfk-f" data-le-help="wf.hra.employer"><span>Employer <small>(on the cover, optional)</small></span><input class="wfk-in" data-k="employer" autocomplete="organization"></label></div>' +
      '</section>' +
      '</div>' +
      /* side: preview + order */
      '<aside class="wfk-side" aria-label="Preview">' +
      '<div class="wfk-preview" aria-live="polite"><div class="wfk-paper"><span class="wfk-skel"></span></div></div>' +
      '<p class="wfk-sum" data-sum></p>' +
      '<div class="wfk-order"><h4>In this order</h4><ol data-order></ol></div>' +
      '</aside></div>' +
      '<footer class="wfk-foot">' +
      '<label class="wfk-check wfk-remember" data-le-help="wf.hra.save"><input type="checkbox" data-k="remember" checked><span>Remember these details for next year <small>(on this device)</small></span></label>' +
      '<div class="wfk-run" hidden><div class="wfk-bar"><i></i></div><span class="wfk-run-t" aria-live="polite"></span><button type="button" class="btn btn-ghost btn-sm" data-a="cancel">Cancel</button></div>' +
      '<button type="button" class="btn btn-gold wfk-go" data-a="go">' + ic('shield') + '<span>Make my pack</span></button>' +
      '</footer>' +
      '<div class="wfk-result" hidden></div>' +
      '</div>';
    d.body.appendChild(dlg);
    UI = { dlg: dlg, S: S };
    var $ = function (s) { return dlg.querySelector(s); }, $$ = function (s) { return [].slice.call(dlg.querySelectorAll(s)); };
    /* fill */
    $$('[data-k]').forEach(function (inp) {
      var k = inp.getAttribute('data-k');
      if (k === 'remember') return;
      if (inp.type === 'checkbox') inp.checked = !!S.det[k];
      else inp.value = k === 'rent' && S.det.rent ? S.det.rent : str(S.det[k]);
      inp.addEventListener(inp.tagName === 'SELECT' || inp.type === 'checkbox' ? 'change' : 'input', function () {
        if (inp.type === 'checkbox') S.det[k] = inp.checked;
        else if (k === 'year' || k === 'startMonth' || k === 'months' || k === 'payDay') S.det[k] = Number(inp.value) || 0;
        else if (k === 'landlordPan') { var v = inp.value.toUpperCase().replace(/\s+/g, ''); if (v !== inp.value) inp.value = v; S.det[k] = v; }
        else S.det[k] = inp.value;
        refresh();
      });
    });
    $('[data-k="remember"]').addEventListener('change', function (e) { S.remember = e.target.checked; });
    function seg(attr, key) {
      $$('[' + attr + ']').forEach(function (b) {
        b.addEventListener('click', function () { S.det[key] = b.getAttribute(attr); if (key === 'period' && S.det.period === 'quarterly') { S.det.startMonth = 4; S.det.months = 12; } refresh(); });
        b.addEventListener('keydown', function (e) {
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) < 0) return;
          e.preventDefault();
          var all = $$('[' + attr + ']'), i = all.indexOf(b) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
          var n = all[(i + all.length) % all.length]; n.click(); n.focus();
        });
      });
    }
    seg('data-mode', 'mode');
    seg('data-period', 'period');
    $$('[data-kb]').forEach(function (b) { b.addEventListener('click', function () { S.det.targetKB = Number(b.getAttribute('data-kb')); refresh(); }); });
    /* proofs */
    function addFiles(files, kind) {
      [].slice.call(files || []).forEach(function (f) {
        if (!(isPdf(f.name, f.type) || /^image\//.test(f.type || '') || /\.(jpe?g|png|webp)$/i.test(f.name || ''))) { say(f.name + ' is not a PDF or a photo.'); return; }
        var k = kind || guessKind(f.name);
        if (!kindOf(k).multi) S.proofs = S.proofs.filter(function (p) { return p.kind !== k; });
        S.proofs.push({ kind: k, name: f.name, file: f, type: f.type, size: f.size });
      });
      drawFiles(); refresh();
    }
    function pick(kind) {
      var inp = d.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,application/pdf,image/jpeg,image/png,image/webp'; inp.multiple = kindOf(kind).multi;
      inp.onchange = function () { addFiles(inp.files, kind); };
      inp.click();
    }
    function drawFiles() {
      KINDS.forEach(function (K) {
        var ul = $('.wfk-slot[data-kind="' + K.id + '"] .wfk-files');
        ul.innerHTML = '';
        S.proofs.forEach(function (p, i) {
          if (p.kind !== K.id) return;
          var li = h('<li><span class="wfk-fi">' + ic('file') + '</span><span class="wfk-fn" title="' + esc(p.name) + '">' + esc(p.name) + '</span><small>' + fmtBytes(p.size || 0) + '</small><button type="button" class="wfk-xs" aria-label="Remove ' + esc(p.name) + '">' + ic('x') + '</button></li>');
          li.querySelector('button').onclick = function () { S.proofs.splice(i, 1); drawFiles(); refresh(); };
          ul.appendChild(li);
        });
        $('.wfk-slot[data-kind="' + K.id + '"]').classList.toggle('has-files', S.proofs.some(function (p) { return p.kind === K.id; }));
      });
    }
    $$('[data-a="pick"]').forEach(function (b) { b.onclick = function () { pick(b.getAttribute('data-kind')); }; });
    dlg.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); dlg.classList.add('is-drop'); } });
    dlg.addEventListener('dragleave', function (e) { if (e.target === dlg) dlg.classList.remove('is-drop'); });
    dlg.addEventListener('drop', function (e) {
      e.preventDefault(); dlg.classList.remove('is-drop');
      var slot = e.target.closest && e.target.closest('.wfk-slot');
      addFiles(e.dataTransfer.files, slot ? slot.getAttribute('data-kind') : null);
    });
    /* signature */
    $('[data-a="sig"]').onclick = function () {
      var inp = d.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () { S.signature = /^data:image\/(png|jpeg);base64,/.test(r.result) ? r.result : ''; if (!S.signature) say('Use a PNG or JPEG picture of the signature.'); drawSig(); refresh(); };
        r.readAsDataURL(f);
      };
      inp.click();
    };
    $('[data-a="sig-x"]').onclick = function () { S.signature = ''; drawSig(); refresh(); };
    function drawSig() { var img = $('.wfk-sig img'); img.hidden = !S.signature; if (S.signature) img.src = S.signature; $('[data-a="sig-x"]').hidden = !S.signature; }
    /* live state */
    var pv = 0;
    function refresh() {
      var c = check(S.det);
      $$('[data-mode]').forEach(function (b) { var on = b.getAttribute('data-mode') === S.det.mode; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      $$('[data-period]').forEach(function (b) { var on = b.getAttribute('data-period') === S.det.period; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
      $$('[data-kb]').forEach(function (b) { var on = Number(b.getAttribute('data-kb')) === S.det.targetKB; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('is-on', on); });
      var q = S.det.period === 'quarterly';
      $('[data-k="startMonth"]').disabled = q; $('[data-k="months"]').disabled = q;
      if (q) { $('[data-k="startMonth"]').value = '4'; $('[data-k="months"]').value = '12'; }
      $('[data-pan-tag]').textContent = c.panNeeded ? 'needed' : 'if rent is over ₹1,00,000 a year';
      $('[data-pan-tag]').classList.toggle('is-need', c.panNeeded);
      $('[data-pan-help]').textContent = isFinite(c.annual) && c.annual > 0 ? (c.panNeeded ? 'Rent this year: ' + inr(c.annual) + '. Over ₹1,00,000, so HR needs the PAN.' : 'Rent this year: ' + inr(c.annual) + '. Under ₹1,00,000, so the PAN is optional.') : '';
      $('[data-stamp-help]').textContent = c.stampNeeded ? 'Cash over ₹5,000 a receipt: each receipt gets a box for a ₹1 revenue stamp. Stick a real one and sign across it.' : S.det.mode === 'cash' ? 'Cash up to ₹5,000 a receipt needs no revenue stamp.' : '';
      ['tenant', 'landlord', 'property', 'rent', 'landlordPan'].forEach(function (k) {
        var e = c.errors.filter(function (x) { return x.field === k; })[0], inp = $('[data-k="' + k + '"]');
        var show = e && (inp.value || S.tried);
        inp.setAttribute('aria-invalid', show ? 'true' : 'false');
      });
      var err = $('.wfk-err');
      var shown = c.errors.filter(function (x) { return S.tried || $('[data-k="' + x.field + '"]').value; });
      err.hidden = !shown.length;
      err.textContent = shown.length ? shown[0].text : '';
      var ps = c.periods;
      $('[data-sum]').innerHTML = ps.length ? '<b>' + ps.length + ' receipt' + (ps.length === 1 ? '' : 's') + '</b> · ' + esc(monthLabel(ps[0].from)) + ' → ' + esc(monthLabel(ps[ps.length - 1].to)) + (isFinite(c.perReceipt) && c.perReceipt > 0 ? ' · ' + inr(c.perReceipt) + ' each' : '') : '';
      var ord = $('[data-order]');
      ord.innerHTML = '';
      ['Cover and contents', 'Rent receipts FY ' + c.fy + ' (' + ps.length + ')'].concat(KINDS.reduce(function (a, K) {
        var n = S.proofs.filter(function (p) { return p.kind === K.id; }).length;
        if (n) a.push(K.label + (n > 1 ? ' (' + n + ')' : ''));
        return a;
      }, [])).forEach(function (t) { ord.appendChild(h('<li>' + esc(t) + '</li>')); });
      ord.appendChild(h('<li class="wfk-ord-size">Smaller than ' + sizeLabel(S.det.targetKB) + '</li>'));
      $('.wfk-go').classList.toggle('is-wait', !c.ok);
      clearTimeout(pv);
      pv = setTimeout(preview, 350);
    }
    var pvTok = 0;
    function preview() {
      var tok = ++pvTok, box = $('.wfk-paper');
      need(['documents-render']).then(function () {
        if (tok !== pvTok) return;
        var o = Object.assign({}, S.det);
        if (!o.tenant) o.tenant = 'Your name'; if (!o.landlord) o.landlord = 'Landlord'; if (!o.property) o.property = 'Address of the rented home';
        if (!isFinite(rupees(o.rent)) || rupees(o.rent) <= 0) o.rent = '25000';
        if (o.landlordPan && !PAN_RE.test(o.landlordPan)) o.landlordPan = '';
        var dc = doc(o, { signature: S.signature });
        dc.rent.months = String(o.period === 'quarterly' ? 3 : 1);
        return LE.docsRender.layout(dc, { design: dc.design }).then(function (res) {
          if (tok !== pvTok) return;
          return LE.docsRender.webFonts(res).then(function () {
            if (tok !== pvTok) return;
            box.innerHTML = LE.docsRender.toSVG(res.pages[0], { label: 'First rent receipt' });
          });
        });
      }).catch(function () { box.innerHTML = '<p class="wfk-note">The preview is not available offline yet.</p>'; });
    }
    /* run */
    $('[data-a="go"]').onclick = go;
    function go() {
      S.tried = true;
      var c = check(S.det);
      refresh();
      if (!c.ok) { var f = $('[data-k="' + c.errors[0].field + '"]'); if (f) { if (f.closest('details')) f.closest('details').open = true; f.focus(); } return; }
      if (S.running) return;
      var job = S.running = { cancelled: false };
      dlg.classList.add('is-running');
      $('.wfk-run').hidden = false; $('.wfk-go').hidden = true;
      var bar = $('.wfk-bar i'), txt = $('.wfk-run-t');
      bar.style.width = '4%'; txt.textContent = 'Starting…';
      $('[data-a="cancel"]').onclick = function () { job.cancelled = true; txt.textContent = 'Stopping…'; };
      run(S.det, S.proofs, {
        signature: S.signature, isCancelled: function () { return job.cancelled; },
        onProgress: function (dn, total, label) { bar.style.width = Math.max(4, Math.round((total ? dn / total : 0) * 100)) + '%'; if (label) txt.textContent = label; }
      }).then(function (r) {
        S.result = r;
        if (S.remember) { try { save(S.det); } catch (e) { say(e.message); } }
        showResult(r);
      }, function (e) {
        if (e && (e.cancelled || /cancel/i.test(e.message))) { say('Stopped. Nothing was made.'); return; }
        var err = $('.wfk-err'); err.hidden = false; err.textContent = (e && e.message) || 'The pack could not be made.';
      }).then(function () {
        S.running = null; dlg.classList.remove('is-running');
        $('.wfk-run').hidden = true; $('.wfk-go').hidden = false;
      });
    }
    function showResult(r) {
      var box = $('.wfk-result'), ok = r.size.reached;
      box.innerHTML =
        '<div class="wfk-done ' + (ok ? 'is-ok' : 'is-warn') + '" role="status"><span class="wfk-done-ic">' + ic(ok ? 'check' : 'warn') + '</span><div>' +
        '<h3>' + (ok ? 'Your pack is ready' : 'Ready, but larger than ' + sizeLabel(S.det.targetKB)) + '</h3>' +
        '<p>' + r.pages + ' pages · ' + r.receipts + ' rent receipt' + (r.receipts === 1 ? '' : 's') + ' · <b>' + fmtBytes(r.size.bytes) + '</b>' + (ok ? ' (under ' + sizeLabel(S.det.targetKB) + ')' : '') + '</p>' +
        (ok ? '' : '<p class="wfk-note">It could not get under ' + sizeLabel(S.det.targetKB) + (S.det.allowPictures ? ' even with pages as pictures' : ' while keeping text sharp') + '. Choose a larger size' + (S.det.allowPictures ? '' : ', or allow pages as pictures') + ', or leave out large scans.</p>') +
        (S.remember ? '<p class="wfk-note">Saved as a workflow on this device: open this again next year and your details are filled in.</p>' : '') +
        '</div></div>' +
        '<div class="wfk-done-act"><button type="button" class="btn btn-gold" data-r="dl">' + ic('down') + '<span>Download PDF</span></button>' +
        '<button type="button" class="btn btn-ghost" data-r="open">' + ic('open') + '<span>Open in the studio</span></button>' +
        '<button type="button" class="btn btn-ghost" data-r="wf">' + ic('save') + '<span>Workflow file</span></button>' +
        '<button type="button" class="wfk-link" data-r="back">Change something</button></div>' +
        '<label class="wfk-check wfk-inside"><input type="checkbox" data-r="mine"><span>Include my details in the workflow file <small>(names, address, rent and PAN). Leave this off to share the file: whoever opens it fills in their own.</small></span></label>' +
        '<div class="wfk-order wfk-inside"><h4>Inside, in this order</h4><ol>' + ['Cover and contents (with bookmarks)'].concat(r.order).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol></div>';
      box.hidden = false;
      $('.wfk-body').hidden = true; $('.wfk-foot').hidden = true;
      box.querySelector('[data-r="dl"]').onclick = function () { download(r.bytes, r.name); };
      box.querySelector('[data-r="open"]').onclick = function () {
        if (global.PS && PS.addFiles) { PS.addFiles([new File([r.bytes], r.name, { type: 'application/pdf' })]); close(); }
      };
      box.querySelector('[data-r="wf"]').onclick = function () {
        var text = LE.pdfOffice.workflows.serialize(workflow(S.det), { personal: box.querySelector('[data-r="mine"]').checked });
        download(new TextEncoder().encode(text), LE.files.nameFor('hra-proof-pack', 'flow'), 'application/json');
      };
      box.querySelector('[data-r="back"]').onclick = function () { box.hidden = true; $('.wfk-body').hidden = false; $('.wfk-foot').hidden = false; };
      box.querySelector('[data-r="dl"]').focus();
    }
    function close() { if (S.running) S.running.cancelled = true; dlg.close(); }
    $('[data-a="close"]').onclick = close;
    dlg.addEventListener('close', function () { dlg.remove(); if (UI && UI.dlg === dlg) UI = null; });
    dlg.addEventListener('click', function (e) { if (e.target === dlg && !S.running) close(); });
    /* A saved set-up that uses what is folded away opens the fold by itself. */
    var mf = $('.wfk-fold');
    if (mf && (S.det.signature || (S.det.design && S.det.design !== DESIGNS[0]) || S.det.startMonth !== 4 || S.det.months !== 12 || S.det.payDay !== 1)) { mf.open = true; mf.setAttribute('data-le-active', '1'); }
    drawFiles(); drawSig(); refresh();
    dlg.showModal();
    setTimeout(function () { var f = $('[data-k="' + (S.det.tenant ? 'rent' : 'tenant') + '"]'); if (f) f.focus(); }, 40);
    UI.refresh = refresh; UI.addFiles = addFiles; UI.go = go; UI.close = close;
    return UI;
  }

  LE.hraPack = {
    version: 1, id: WF_ID, KINDS: KINDS, TARGETS: TARGETS, MODES: MODES, PAN_LIMIT: PAN_LIMIT, STAMP_LIMIT: STAMP_LIMIT,
    fyStart: fyStart, fyLabel: fyLabel, rupees: rupees, inr: inr, normalize: normalize, periods: periods, check: check, doc: doc,
    receipts: receipts, receiptsFromStep: receiptsFromStep, workflow: workflow, fromWorkflow: fromWorkflow, saved: saved, save: save,
    guessKind: guessKind, packFiles: packFiles, run: run, open: open, ui: function () { return UI; }
  };

  /* Deep link: /pdf-studio/?workflow=hra-proof-pack opens the flow once. */
  try {
    if (new URLSearchParams(global.location.search).get('workflow') === WF_ID && !LE.hraPack._deep) {
      LE.hraPack._deep = true;
      var go = function () { setTimeout(function () { open(); }, 60); };
      if (d.readyState === 'complete') go(); else global.addEventListener('load', go);
    }
  } catch (e) { /* no URL */ }
})(typeof window !== 'undefined' ? window : globalThis);

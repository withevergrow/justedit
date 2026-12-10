/* JustEdit documents: the guided mode (PS.docs3.wizard), loaded on demand by le-docs-studio.js.
   One question per screen, big tappable answers, smart defaults, a live preview beside it on a desktop. The document
   opens already looking finished (the business profile plus the previous document of this kind, or sample data), so
   every step is optional: Back is always there, and "Skip to finish" goes straight to the PDF.
   Steps for a typical invoice: business, client, lines, dates and terms, payment, design (six), then the finished
   document with Download and Share. Every document type has its own short set (see STEPS). */
(function (global) {
  'use strict';

  var LE = global.LE || {}, PS = global.PS, D = LE.docs, R = LE.docsRender, d = global.document;
  if (!PS || !PS.docs3 || !D || !R || !d) return;

  var A = null, main = null;
  function st() { return A.st(); }
  function doc() { return A.st().doc; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function esc(s) { return A.esc(s); }
  function h(t, c, html, a) { return A.h(t, c, html, a); }
  function btn(c, html, fn, a) { return A.btn(c, html, fn, a); }
  function setPath(o, p, v) { var ks = p.split('.'), last = ks.pop(); ks.forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); o[last] = v; }

  var SALE_PAY = { 'tax-invoice': 1, invoice: 1, proforma: 1, quote: 1, estimate: 1, receipt: 1 };
  /* the questions for each type of document (at most six) */
  function steps(dc) {
    var k = dc.kind, K = D.KINDS[k] || {};
    if (k === 'rent-receipt') return ['people', 'rent', 'look'];
    if (k === 'letter') return ['from', 'to', 'letter', 'look'];
    if (K.items === 'payslip') return ['from', 'employee', 'period', 'earnings', 'look'];
    if (K.items === 'expense') return ['from', 'employee', 'items', 'look'];
    if (K.items === 'time') return ['from', 'to', 'employee', 'items', 'look'];
    if (K.items === 'statement') return ['from', 'to', 'items', 'stmt', 'pay', 'look'];
    if (K.items === 'delivery' || K.items === 'packing') return ['from', 'to', 'items', 'ship', 'look'];
    return SALE_PAY[k] ? ['from', 'to', 'items', 'when', 'pay', 'look'] : ['from', 'to', 'items', 'when', 'look'];
  }
  var TITLES = {
    from: function (dc) { return dc.kind === 'payslip' ? 'Which business is paying?' : dc.kind === 'purchase-order' ? 'Which business is ordering?' : 'Who is this from?'; },
    to: function (dc) { return { receipt: 'Who paid you?', 'purchase-order': 'Who are you ordering from?', 'delivery-note': 'Who receives the goods?', 'packing-list': 'Who receives the shipment?', statement: 'Which customer?', timesheet: 'Which client is it for?', letter: 'Who are you writing to?', quote: 'Who is the quote for?', estimate: 'Who is the estimate for?' }[dc.kind] || 'Who is it for?'; },
    items: function (dc) { var K = D.KINDS[dc.kind].items; return K === 'statement' ? 'Which invoices and payments?' : K === 'expense' ? 'What did you spend?' : K === 'time' ? 'What did you work on?' : K === 'packing' ? 'What is in the packages?' : K === 'delivery' ? 'What is being delivered?' : { quote: 'What are you quoting for?', estimate: 'What are you estimating?', receipt: 'What was paid for?', 'purchase-order': 'What are you ordering?', 'credit-note': 'What are you crediting?' }[dc.kind] || 'What are you billing for?'; },
    when: function (dc) { return { quote: 'How long is the price valid?', estimate: 'How long is it valid?', proforma: 'How long is it valid?', 'credit-note': 'Which invoice does it correct?', 'purchase-order': 'When do you need it?', receipt: 'When was it paid?' }[dc.kind] || 'When should they pay?'; },
    pay: function (dc) { return dc.kind === 'receipt' ? 'How did they pay?' : 'How should they pay you?'; },
    look: function () { return 'Pick a look'; },
    employee: function (dc) { return D.KINDS[dc.kind].items === 'time' ? 'Who did the work?' : 'Who is it for?'; },
    period: function () { return 'Which pay period?'; },
    earnings: function () { return 'Earnings and deductions'; },
    people: function () { return 'Who pays rent to whom?'; },
    rent: function () { return 'How much, and for which months?'; },
    letter: function () { return 'What do you want to say?'; },
    ship: function () { return 'How is it going?'; },
    stmt: function () { return 'Which period does it cover?'; }
  };
  var HINTS = {
    from: 'Your business details print at the top. Pick one, or set yours up in a minute.',
    to: 'Pick a recent client or add a new one.',
    items: 'Add each line. Prices and units you used before fill in by themselves.',
    when: 'The usual terms in your country are already picked.',
    pay: 'Customers can scan to pay when there is a payment code.',
    look: 'Every design keeps the same legal fields. You can change it any time.',
    employee: 'Name and role, as they should print.',
    period: 'The month the pay is for, and when it was paid.',
    earnings: 'Enter the figures from your payroll.',
    people: 'You are the tenant; the landlord signs the receipt.',
    rent: 'One page per month, ready for an HRA claim.',
    letter: 'Leave an empty line between paragraphs.',
    ship: 'Only what the carrier needs.',
    stmt: 'The balance carried in, and where the statement starts.'
  };

  /* ---------- building blocks ---------- */
  function choices(list, cur, pick, opts) {
    opts = opts || {};
    var g = h('div', 'pdm-wz-choices' + (opts.cls ? ' ' + opts.cls : ''), null, { role: 'group', 'aria-label': opts.label || null });
    list.forEach(function (c) {
      var on = c.v === cur;
      var b = btn('pdm-wz-choice' + (on ? ' is-on' : ''), (c.icon ? '<span class="pdm-wz-ci">' + A.ic(c.icon) + '</span>' : '') + '<span class="pdm-wz-ct"><strong>' + esc(c.t) + '</strong>' + (c.s ? '<small>' + esc(c.s) + '</small>' : '') + '</span>' + (c.tag ? '<em class="pdm-wz-tag">' + esc(c.tag) + '</em>' : ''), function () { pick(c.v, c); }, { 'aria-pressed': String(on), 'data-v': c.v, 'data-le-help': c.help || opts.help || null });
      g.appendChild(b);
    });
    return g;
  }
  function chips(list, cur, pick, opts) {
    opts = opts || {};
    var g = h('div', 'pdm-wz-chips', null, { role: 'group', 'aria-label': opts.label || null, 'data-le-help': opts.help || null });
    list.forEach(function (c) { g.appendChild(btn('pdm-chip', esc(c[1]), function () { pick(c[0]); }, { 'aria-pressed': String(String(c[0]) === String(cur)), 'data-v': c[0] })); });
    return g;
  }
  function rerender() { render(main, A); }
  function moneyOf(dc) {
    var K = D.KINDS[dc.kind].items;
    try {
      if (K === 'sale') return D.money(D.totals(dc).total, dc);
      if (K === 'payslip') return D.money(D.payslipTotals(dc).net, dc);
      if (K === 'expense') return D.money(D.expenseTotals(dc).total, dc);
    } catch (e) { return ''; }
    return '';
  }

  /* ---------- steps ---------- */
  var STEP = {};
  /* the business: the shared profiles (several businesses), a quick setup, or the sample for now */
  STEP.from = function (body, dc) {
    var P = LE.profile, list = [];
    try { list = P && typeof P.list === 'function' ? P.list() || [] : []; } catch (e) { list = []; }
    var activeId = null;
    try { var a = P && P.active ? P.active() : null; activeId = typeof a === 'string' ? a : a && (a.id || a.key) || null; /* LE.profile.active() is the id */ } catch (e) { activeId = null; }
    var opts = [];
    /* a business with no name yet (the empty profile every device starts with) is not something to pick */
    list = list.filter(function (p) { return p && !p.empty && (p.name || p.legal); });
    if (activeId && !list.some(function (p) { return p.id === activeId; })) activeId = null;
    list.forEach(function (p) {
      var nm = p.name || p.legal;
      opts.push({ v: 'p:' + (p.id || nm), t: nm, s: [p.city, p.country].filter(Boolean).join(' · ') || 'Business profile', icon: 'shield', id: p.id });
    });
    var mine = dc.seller && dc.seller.name && !dc.sampleMark;
    if (!opts.length && mine) opts.push({ v: 'own', t: dc.seller.name, s: String(dc.seller.address || '').split('\n').slice(-1)[0] || 'Your business', icon: 'shield' });
    opts.push({ v: 'setup', t: mine || opts.length ? 'Add another business' : 'Set up my business', s: 'Name, address and tax number, once', icon: 'plus', help: 'docs-wz-setup' });
    if (!mine) opts.push({ v: 'sample', t: 'Keep the sample for now', s: dc.seller.name ? dc.seller.name : 'An example business', icon: 'doc', tag: 'Sample' });
    var cur = mine ? (activeId ? 'p:' + activeId : opts.length ? opts[0].v : 'own') : 'sample';
    if (list.length && activeId == null && mine) cur = opts[0].v;
    body.appendChild(choices(opts, st().wiz.quick ? 'setup' : cur, function (v, c) {
      if (v === 'setup') {
        if (P && typeof P.setup === 'function') {
          Promise.resolve(P.setup({ where: 'documents', country: dc.country })).then(function () { refill(); }, function () {});
          return;
        }
        st().wiz.quick = true; rerender(); return;
      }
      st().wiz.quick = false;
      if (v === 'sample') { rerender(); return; }
      if (c.id && P && typeof P.use === 'function') { try { P.use(c.id); } catch (e) {} refill(); return; }
      rerender();
    }, { label: 'Business', help: 'docs-wz-from' }));
    if (st().wiz.quick || (!mine && !list.length && st().wiz.edit)) quickSeller(body, dc);
    else if (mine) body.appendChild(btn('btn btn-sm btn-ghost pdm-wz-more', 'Edit these details', function () { st().wiz.quick = true; rerender(); }, { 'data-act': 'wz-edit-seller' }));
  };
  function quickSeller(body, dc) {
    var C = D.COUNTRIES[dc.country], box = h('div', 'pdm-wz-form');
    if (dc.sampleMark && !st().wiz.clearedSeller) { dc.seller = {}; dc.logo = ''; st().wiz.clearedSeller = true; st().ownSeller = true; A.changed(); }
    box.appendChild(A.field('Business name', 'seller.name', { placeholder: 'Your business name' }));
    box.appendChild(A.field('Address', 'seller.address', { kind: 'textarea', rows: 3 }));
    if (C.ids.length && A.need('seller.ids') !== 'hidden') box.appendChild(A.field(C.ids[0][1], 'seller.' + C.ids[0][0], { idKey: C.ids[0][0], help: 'docs-id-' + C.ids[0][0] }));
    if (dc.country === 'IN') box.appendChild(A.field('State', 'seller.state', { kind: 'select', options: A.stateOptions(), help: 'docs-state' }));
    box.appendChild(A.field('Email', 'seller.email', { kind: 'email' }));
    box.appendChild(A.imageRow('Logo', 'logo', 'logoRatio', 'docs-logo'));
    box.appendChild(h('p', 'pdm-hint', 'Saved on this device when you download, so the next document starts with it.'));
    body.appendChild(box);
  }
  function refill() {
    var dc = doc(), fresh = D.blank(dc.kind, dc.country);
    if (fresh.seller && fresh.seller.name) {
      ['seller', 'logo', 'logoRatio', 'signature', 'signRatio', 'accent'].forEach(function (k) { dc[k] = fresh[k]; });
      if (fresh.payQr) dc.payQr = fresh.payQr;
      st().ownSeller = true;
    }
    A.changed(true);
  }

  /* the client: recent clients first, or a new one; India's intra- or inter-state question only when it is unclear */
  STEP.to = function (body, dc) {
    var clients = D.store.clients().filter(function (c) { return !c.country || c.country === dc.country; });
    var recent = [];
    try { var r = LE.profile && LE.profile.recent ? LE.profile.recent('client') : null; if (Array.isArray(r)) recent = r.filter(function (x) { return x && x.name; }); } catch (e) { recent = []; }
    var seen = {}, list = [];
    recent.concat(clients).forEach(function (c) { var k = String(c.name).toLowerCase(); if (!seen[k]) { seen[k] = 1; list.push(c); } });
    list = list.slice(0, 6);
    var curName = dc.buyer && dc.buyer.name || '';
    var opts = list.map(function (c) { return { v: 'c:' + c.name, t: c.name, s: String(c.address || '').split('\n').slice(-1)[0] || c.email || '', icon: 'shield', c: c }; });
    if (curName && !seen[curName.toLowerCase()]) opts.unshift({ v: 'cur', t: curName, s: String(dc.buyer.address || '').split('\n').slice(-1)[0], icon: 'shield', tag: dc.sampleMark ? 'Sample' : '' });
    opts.push({ v: 'new', t: 'A new client', s: 'Name and address', icon: 'plus' });
    var cur = st().wiz.newClient ? 'new' : curName ? (seen[curName.toLowerCase()] ? 'c:' + list.filter(function (c) { return c.name.toLowerCase() === curName.toLowerCase(); })[0].name : 'cur') : 'new';
    body.appendChild(choices(opts, cur, function (v, c) {
      if (v === 'new') { st().wiz.newClient = true; st().wiz.inter = ''; dc.buyer = {}; if (dc.tax) dc.tax.pos = ''; A.unsample(); A.changed(true); return; }
      st().wiz.newClient = false;
      if (c.c) { var b = {}; Object.keys(c.c).forEach(function (k) { if (k !== 'id' && k !== 'country' && k !== 'when') b[k] = c.c[k]; }); dc.buyer = b; if (dc.country === 'IN' && b.state && dc.tax) dc.tax.pos = b.state; A.unsample(); }
      A.changed(true);
    }, { label: 'Client', help: 'docs-wz-to' }));
    if (cur === 'new' || st().wiz.editClient) {
      var C = D.COUNTRIES[dc.country], box = h('div', 'pdm-wz-form');
      box.appendChild(A.field('Name', 'buyer.name', { placeholder: dc.kind === 'purchase-order' ? 'Supplier name' : 'Client name' }));
      if (dc.kind !== 'timesheet') box.appendChild(A.field('Address', 'buyer.address', { kind: 'textarea', rows: 3 }));
      if (dc.country === 'IN' && A.need('buyer.taxId') !== 'hidden') box.appendChild(A.field('GSTIN (if registered)', 'buyer.gstin', { idKey: 'gstin', help: 'docs-id-gstin' }));
      else if (C.buyerId && A.need('buyer.taxId') === 'required') box.appendChild(A.field(C.buyerId, 'buyer.vat'));
      box.appendChild(A.field('Email', 'buyer.email', { kind: 'email' }));
      body.appendChild(box);
    } else if (curName) body.appendChild(btn('btn btn-sm btn-ghost pdm-wz-more', 'Edit this client', function () { st().wiz.editClient = true; rerender(); }, { 'data-act': 'wz-edit-client' }));
    /* India: CGST + SGST within the state, IGST across states. Read from the GSTINs or states; ask only if unclear. */
    if (dc.country === 'IN' && D.KINDS[dc.kind].items === 'sale' && dc.kind !== 'purchase-order') {
      var ss = (dc.seller && (dc.seller.state || String(dc.seller.gstin || '').slice(0, 2))) || '';
      var bs = (dc.buyer && (dc.buyer.state || String(dc.buyer.gstin || '').slice(0, 2))) || (dc.tax && dc.tax.pos) || '';
      if (ss && !/^\d{2}$/.test(bs)) {
        var sn = (D.IN_STATES.filter(function (x) { return x[0] === ss; })[0] || [ss, ss])[1];
        var q = h('div', 'pdm-wz-q', null, { 'data-le-help': 'docs-wz-interstate' });
        q.appendChild(h('p', 'pdm-wz-qt', esc('Is the client in ' + sn + '?')));
        q.appendChild(h('p', 'pdm-hint', 'Same state: CGST and SGST. Another state: IGST. We work it out; this only decides which.'));
        q.appendChild(chips([['same', 'Yes, ' + sn], ['other', 'No, another state']], st().wiz.inter || '', function (v) {
          st().wiz.inter = v;
          if (v === 'same') { dc.buyer.state = ss; dc.tax.pos = ss; }
          A.changed(true);
        }));
        if (st().wiz.inter === 'other') q.appendChild(A.field('Client’s state', 'buyer.state', { kind: 'select', options: A.stateOptions(), structural: true, onChange: function (v) { dc.tax.pos = v; } }));
        body.appendChild(q);
      }
    }
  };

  /* lines: quick add, the previous document's lines one tap away, prices and units remembered by description */
  function memoryIndex(dc) {
    var idx = {}, add = function (x) { if (x && x.description) idx[String(x.description).trim().toLowerCase()] = x; };
    try { D.store.drafts().filter(function (x) { return x.country === dc.country; }).slice(0, 40).reverse().forEach(function (x) { (x.items || []).forEach(add); }); } catch (e) {}
    var prev = D.previous(dc.kind, dc.country);
    if (prev && prev.items) prev.items.forEach(add);
    return idx;
  }
  STEP.items = function (body, dc) {
    var K = D.KINDS[dc.kind].items;
    if (K !== 'sale' && K !== 'delivery') return genericItems(body, dc, K);
    var C = D.COUNTRIES[dc.country], idx = memoryIndex(dc), t = null;
    var showCode = dc.country === 'IN' && A.need('items.code') !== 'hidden';
    var taxed = D.totals(dc).scheme !== 'none' && K === 'sale';
    var rates = C.tax.rates || [];
    var list = h('ol', 'pdm-wz-lines');
    dc.items.forEach(function (it, i) {
      var li = h('li', 'pdm-wz-line');
      var row = h('div', 'pdm-wz-line-main');
      row.appendChild(lineIn(it, 'description', 'What', 'wide', function (v) { remembered(it, v, idx); }));
      row.appendChild(lineIn(it, 'qty', 'Qty', 'num'));
      row.appendChild(lineIn(it, 'unit', 'Unit', 'short', null, 'pdm-wz-units'));
      if (K === 'sale') row.appendChild(lineIn(it, 'price', 'Price', 'num'));
      li.appendChild(row);
      var extra = h('div', 'pdm-wz-line-extra');
      if (showCode) extra.appendChild(lineIn(it, 'code', 'HSN/SAC', 'short'));
      if (taxed && rates.length && D.totals(dc).scheme !== 'ca') {
        extra.appendChild(h('span', 'pdm-wz-rl', esc(C.tax.label)));
        var curRate = it.rate === '' || it.rate == null ? C.tax.std : it.rate, usual = commonRates(dc, rates), showAll = rates.length <= usual.length || st().wiz.moreRates || usual.indexOf(String(curRate)) < 0;
        extra.appendChild(chips((showAll ? rates : usual).map(function (r) { return [r, r + '%']; }), curRate, function (v) { it.rate = v; A.unsample(); A.changed(true); }, { label: C.tax.label + ' rate', help: 'docs-wz-rate' }));
        if (!showAll) extra.appendChild(btn('pdm-chip pdm-chip-more', 'More rates', function () { st().wiz.moreRates = true; rerender(); }, { 'data-act': 'wz-more-rates' }));
      }
      if (dc.items.length > 1) extra.appendChild(btn('ps-ib pdm-wz-x', A.ic('trash'), function () { dc.items.splice(i, 1); A.unsample(); A.changed(true); }, { 'aria-label': 'Remove line ' + (i + 1) }));
      if (extra.children.length) li.appendChild(extra);
      list.appendChild(li);
    });
    body.appendChild(list);
    var terms = A.lineTerms && A.lineTerms(dc, D.KINDS[dc.kind]); if (terms) body.appendChild(terms);
    var dlu = h('datalist', null, null, { id: 'pdm-wz-units' });
    ['hour', 'day', 'month', 'pc', 'set', 'kg', 'm', 'job', 'page', 'Nos'].forEach(function (u) { dlu.appendChild(h('option', null, null, { value: u })); });
    body.appendChild(dlu);
    body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add a line</span>', function () {
      dc.items.push({ description: '', qty: '1', unit: '', price: '', rate: '', code: '' }); A.changed(true);
      setTimeout(function () { var all = $$('.pdm-wz-line', main); var last = all[all.length - 1]; var inp = last && $('textarea,input', last); if (inp) inp.focus(); }, 40);
    }, { 'data-act': 'wz-add-line' }));
    /* one tap: the lines of the last document of this kind that are not already here */
    var have = {};
    dc.items.forEach(function (x) { have[String(x.description || '').trim().toLowerCase()] = 1; });
    var prev = D.previous(dc.kind, dc.country), pool = prev && prev.items ? prev.items : [];
    if (!pool.length) pool = Object.keys(idx).map(function (k) { return idx[k]; }).slice(-6);
    pool = pool.filter(function (x) { return x && x.description && !have[String(x.description).trim().toLowerCase()]; }).slice(0, 6);
    if (pool.length) {
      var box = h('div', 'pdm-wz-recent', null, { 'data-le-help': 'docs-wz-recent-items' });
      box.appendChild(h('p', 'pdm-wz-qt', prev ? 'From your last ' + esc(D.kindTitle(dc.kind, dc.country).toLowerCase()) : 'Used before'));
      var g = h('div', 'pdm-wz-chips');
      pool.forEach(function (x) {
        g.appendChild(btn('pdm-chip pdm-wz-item', A.ic('plus') + '<span>' + esc(String(x.description).slice(0, 48)) + (x.price ? ' · ' + esc(x.price) : '') + '</span>', function () { addItem(dc, x); }, { 'data-item': String(x.description).slice(0, 60) }));
      });
      if (pool.length > 1) g.appendChild(btn('pdm-chip', 'Add all', function () { pool.forEach(function (x) { addItem(dc, x, true); }); A.changed(true); }, { 'data-act': 'wz-add-all' }));
      box.appendChild(g);
      body.appendChild(box);
    }
    try { t = D.totals(dc); } catch (e) { t = null; }
    if (t && K === 'sale') body.appendChild(h('p', 'pdm-wz-total', 'Total <strong>' + esc(D.money(t.total, dc)) + '</strong>' + (t.tax ? ' <small>incl. ' + esc(D.money(t.tax, dc)) + ' ' + esc(C.tax.label) + '</small>' : '')));
  };
  /* the rates most people use; the rest sit behind "More rates" */
  function commonRates(dc, rates) { var u = dc.country === 'IN' ? ['0', '5', '18'] : rates.slice(0, 3); return rates.filter(function (r) { return u.indexOf(String(r)) >= 0; }); }
  function addItem(dc, x, quiet) {
    var y = { description: x.description || '', qty: x.qty || '1', unit: x.unit || '', price: x.price || '', rate: x.rate || '', code: x.code || '' };
    if (dc.items.length === 1 && !String(dc.items[0].description || '').trim() && !String(dc.items[0].price || '').trim()) dc.items[0] = y; else dc.items.push(y);
    A.unsample();
    if (!quiet) A.changed(true);
  }
  function remembered(it, v, idx) {
    var m = idx[String(v || '').trim().toLowerCase()];
    if (!m) return;
    ['price', 'unit', 'rate', 'code'].forEach(function (k) { if (m[k] && !String(it[k] || '').trim()) it[k] = m[k]; });
    A.changed(true);
  }
  function lineIn(obj, key, label, kind, onBlur, list) {
    var id = 'pdm-wz-' + key + '-' + Math.random().toString(36).slice(2, 7);
    var w = h('div', 'pdm-field pdm-wz-lf pdm-wz-lf-' + kind);
    w.appendChild(h('label', null, esc(label), { for: id }));
    var el = kind === 'wide' ? h('textarea', 'input pdm-ta', null, { id: id, rows: '1' }) : h('input', 'input', null, { id: id, type: kind === 'date' ? 'date' : 'text', autocomplete: 'off', inputmode: kind === 'num' ? 'decimal' : null, list: list || null });
    el.value = obj[key] == null ? '' : obj[key];
    el.setAttribute('data-wz-key', key);
    el.addEventListener('input', function () { obj[key] = el.value; A.unsample(); A.changed(); });
    if (onBlur) el.addEventListener('change', function () { onBlur(el.value); });
    w.appendChild(el);
    return w;
  }
  var GENERIC = {
    statement: [['date', 'Date', 'date'], ['ref', 'Reference', 'short'], ['description', 'What', 'wide'], ['debit', 'Invoiced', 'num'], ['credit', 'Paid', 'num']],
    expense: [['date', 'Date', 'date'], ['category', 'Category', 'short'], ['description', 'What', 'wide'], ['amount', 'Amount', 'num']],
    time: [['date', 'Date', 'date'], ['project', 'Task', 'wide'], ['hours', 'Hours', 'num']],
    packing: [['description', 'What', 'wide'], ['packages', 'Packages', 'num'], ['net', 'Net kg', 'num'], ['gross', 'Gross kg', 'num'], ['dims', 'L×W×H cm', 'short']]
  };
  function genericItems(body, dc, K) {
    var fields = GENERIC[K] || GENERIC.expense, list = h('ol', 'pdm-wz-lines');
    dc.items.forEach(function (it, i) {
      var li = h('li', 'pdm-wz-line'), row = h('div', 'pdm-wz-line-main pdm-wz-generic');
      fields.forEach(function (f) { row.appendChild(lineIn(it, f[0], f[1], f[2])); });
      li.appendChild(row);
      if (dc.items.length > 1) li.appendChild(btn('ps-ib pdm-wz-x', A.ic('trash'), function () { dc.items.splice(i, 1); A.changed(true); }, { 'aria-label': 'Remove line ' + (i + 1) }));
      list.appendChild(li);
    });
    body.appendChild(list);
    body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add a line</span>', function () {
      var today = D.isoToday(), blankRow = { statement: { date: today }, expense: { date: today, category: 'Travel' }, time: { date: today }, packing: { packages: '1' } }[K] || {};
      dc.items.push(blankRow); A.changed(true);
    }, { 'data-act': 'wz-add-line' }));
    if (K === 'time') body.appendChild(A.field('Hourly rate (leave empty for hours only)', 'rate', { inputmode: 'decimal' }));
    if (K === 'expense') body.appendChild(A.field('Advance already received', 'advance', { inputmode: 'decimal' }));
    var m = moneyOf(dc);
    if (m) body.appendChild(h('p', 'pdm-wz-total', 'Total <strong>' + esc(m) + '</strong>'));
  }

  /* dates and terms: the country's usual terms already picked */
  STEP.when = function (body, dc) {
    var K = D.KINDS[dc.kind];
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field(dc.kind === 'receipt' ? 'Paid on' : 'Date', 'date', { kind: 'date', structural: true }));
    box.appendChild(A.field('Number', 'number', { help: 'docs-number' }));
    body.appendChild(box);
    if (K.due) {
      var days = D.daysBetween ? null : null;
      var cur = String(D.isoOk(dc.due) && D.isoOk(dc.date) ? Math.round((new Date(dc.due + 'T12:00:00') - new Date(dc.date + 'T12:00:00')) / 864e5) : '');
      void days;
      body.appendChild(h('p', 'pdm-wz-qt', 'Payment due'));
      body.appendChild(chips([['0', 'On receipt'], ['7', '7 days'], ['14', '14 days'], ['15', '15 days'], ['30', '30 days'], ['45', '45 days'], ['60', '60 days']].filter(function (x) { return dc.country === 'DE' ? x[0] !== '15' : x[0] !== '14'; }), cur, function (v) { dc.terms = v; dc.due = D.addDays(dc.date, Number(v)); A.changed(true); }, { label: 'Payment due', help: 'docs-wz-due' }));
      body.appendChild(A.field('Or pick a date', 'due', { kind: 'date', structural: true }));
    }
    if (K.valid) {
      var vcur = String(D.isoOk(dc.valid) && D.isoOk(dc.date) ? Math.round((new Date(dc.valid + 'T12:00:00') - new Date(dc.date + 'T12:00:00')) / 864e5) : '');
      body.appendChild(h('p', 'pdm-wz-qt', 'Valid for'));
      body.appendChild(chips([['15', '15 days'], ['30', '30 days'], ['60', '60 days'], ['90', '90 days']], vcur, function (v) { dc.valid = D.addDays(dc.date, Number(v)); A.changed(true); }, { label: 'Valid for', help: 'docs-wz-valid' }));
    }
    if (K.delivery) body.appendChild(A.field('Deliver by', 'deliveryDate', { kind: 'date' }));
    if (dc.kind === 'credit-note') {
      var cb = h('div', 'pdm-wz-form pdm-wz-two');
      cb.appendChild(A.field('Original invoice no.', 'original'));
      cb.appendChild(A.field('Its date', 'originalDate', { kind: 'date' }));
      body.appendChild(cb);
      body.appendChild(h('p', 'pdm-wz-qt', 'Why'));
      body.appendChild(chips([['Returned goods', 'Returned goods'], ['Price correction', 'Price correction'], ['Damaged in transit', 'Damaged'], ['Cancelled order', 'Cancelled']], dc.reason || '', function (v) { dc.reason = v; A.changed(true); }, { label: 'Reason', help: 'docs-wz-reason' }));
    }
  };
  /* payment: UPI, IBAN or Pix from the profile, the payment code on by default where it applies */
  STEP.pay = function (body, dc) {
    if (dc.kind === 'receipt') {
      var modes = [['Cash', 'Cash'], ['Bank transfer', 'Bank transfer'], ['Card', 'Card'], ['Cheque', 'Cheque']];
      if (dc.country === 'IN') modes.splice(2, 0, ['UPI', 'UPI']);
      var cur = (/^Paid by (.+)$/.exec(dc.payment || '') || [])[1] || '';
      body.appendChild(chips(modes, cur, function (v) { dc.payment = 'Paid by ' + v; A.unsample(); A.changed(true); }, { label: 'Paid by', help: 'docs-wz-paidby' }));
      body.appendChild(A.field('Details (optional)', 'payment', { kind: 'textarea', rows: 2, placeholder: 'e.g. Paid by bank transfer, ref. 4471' }));
      return;
    }
    var m = A.PAY_METHOD[dc.country];
    if (m && A.PAY_KINDS[dc.kind]) {
      if (!dc.payQr) dc.payQr = { on: true };
      var pf = A.payForm(dc);
      if (pf) body.appendChild(pf);
    }
    body.appendChild(A.field('Bank details', 'payment', { kind: 'textarea', rows: 3, placeholder: dc.country === 'IN' ? 'Bank, account no., IFSC' : 'Bank, account, IBAN or sort code', help: 'docs-wz-bank' }));
  };
  STEP.look = function (body, dc) {
    var kindOf = '';
    try { var a = LE.profile && LE.profile.get ? LE.profile.get() : null; kindOf = a && (a.kind || a.businessKind || a.type || a.industry) || ''; } catch (e) { kindOf = ''; }
    var ids = LE.docsDesigns && LE.docsDesigns.suggest ? LE.docsDesigns.suggest(kindOf) : ['aurum', 'meridian', 'swiss', 'studio', 'noir', 'horizon'];
    if (ids.indexOf(dc.design) < 0) ids = [dc.design].concat(ids).slice(0, 8);
    var g = h('div', 'pdm-wz-looks', null, { role: 'group', 'aria-label': 'Designs', 'data-le-help': 'docs-wz-look' });
    var jobs = [];
    ids.forEach(function (id) {
      var des = R.design(id);
      var b = btn('pdm-wz-look' + (id === dc.design ? ' is-on' : ''), '<span class="pdm-wz-look-pv"><span class="skel"></span></span><span class="pdm-wz-look-n"><strong>' + esc(des.name) + '</strong><small>' + esc(des.group) + '</small></span>', function () {
        dc.design = id; if (des.group === 'Seasonal' && dc.greeting == null) dc.greeting = true; A.changed(true);
      }, { 'aria-pressed': String(id === dc.design), 'data-design': id, 'data-le-help': 'docs-design-' + id });
      g.appendChild(b);
      jobs.push([id, $('.pdm-wz-look-pv', b)]);
    });
    body.appendChild(g);
    var row = h('div', 'pdm-wz-row');
    row.appendChild(btn('btn btn-sm', A.ic('palette') + '<span>See all designs</span>', function () { A.gallery(); }, { 'data-act': 'gallery', 'data-le-help': 'docs-gallery' }));
    body.appendChild(row);
    if (A.need('stamp') !== 'hidden') {
      body.appendChild(h('p', 'pdm-wz-qt', 'Stamp'));
      body.appendChild(chips([['', 'None'], ['paid', 'Paid'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['draft', 'Draft']], dc.stamp || '', function (v) { dc.stamp = v; A.changed(true); }, { label: 'Stamp', help: 'docs-stamp' }));
    }
    /* live thumbnails in the person's own data, one after another */
    var base = D.clone(dc); base.sampleMark = false;
    var chain = Promise.resolve();
    jobs.forEach(function (j) {
      chain = chain.then(function () {
        var x = D.clone(base); x.design = j[0];
        return R.layout(x, { single: true }).then(function (res) { return R.webFonts(res).then(function () { if (j[1].isConnected) j[1].innerHTML = R.toSVG(res.pages[0], { width: 150, label: R.design(j[0]).name + ' design' }); }); }).catch(function () {});
      });
    });
  };
  STEP.employee = function (body, dc) {
    var K = D.KINDS[dc.kind].items, box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Name', 'employee.name'));
    if (K === 'payslip') { box.appendChild(A.field('Employee ID', 'employee.id')); box.appendChild(A.field('Designation', 'employee.title')); }
    box.appendChild(A.field('Department', 'employee.department'));
    if (K === 'time' || K === 'expense') box.appendChild(A.field(K === 'time' ? 'Project' : 'Purpose', 'purpose'));
    if (K === 'time' || K === 'expense') box.appendChild(A.field('Period', 'period', { placeholder: 'e.g. 3–7 November' }));
    body.appendChild(box);
  };
  STEP.period = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Pay period', 'period', { kind: 'month' }));
    box.appendChild(A.field('Pay date', 'payDate', { kind: 'date' }));
    box.appendChild(A.field('Days paid', 'employee.days', { inputmode: 'decimal' }));
    box.appendChild(A.field('Bank account', 'employee.bank'));
    body.appendChild(box);
  };
  STEP.earnings = function (body, dc) {
    ['earnings', 'deductions'].forEach(function (list) {
      body.appendChild(h('p', 'pdm-wz-qt', list === 'earnings' ? 'Earnings' : 'Deductions'));
      var ol = h('ol', 'pdm-wz-lines');
      dc[list].forEach(function (row) { var li = h('li', 'pdm-wz-line'); var r = h('div', 'pdm-wz-line-main pdm-wz-pay'); r.appendChild(lineIn(row, 'label', 'Item', 'wide')); r.appendChild(lineIn(row, 'amount', 'Amount', 'num')); li.appendChild(r); ol.appendChild(li); });
      body.appendChild(ol);
      body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add ' + (list === 'earnings' ? 'an earning' : 'a deduction') + '</span>', function () { dc[list].push({ label: '', amount: '' }); A.changed(true); }));
    });
    var m = moneyOf(dc);
    if (m) body.appendChild(h('p', 'pdm-wz-total', 'Net pay <strong>' + esc(m) + '</strong>'));
  };
  STEP.people = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Tenant (you)', 'rent.tenant'));
    box.appendChild(A.field('Landlord', 'rent.landlord', { onChange: function (v) { doc().seller.name = v; doc().sign = Object.assign({}, doc().sign, { name: v }); } }));
    box.appendChild(A.field('Landlord PAN (needed above ₹1,00,000 a year)', 'rent.landlordPan', { idKey: 'pan', help: 'docs-id-pan' }));
    body.appendChild(box);
    body.appendChild(A.field('Address of the rented home', 'rent.property', { kind: 'textarea', rows: 2 }));
  };
  STEP.rent = function (body, dc) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Monthly rent (₹)', 'rent.amount', { inputmode: 'decimal' }));
    box.appendChild(A.field('First month', 'rent.from', { kind: 'month' }));
    body.appendChild(box);
    body.appendChild(h('p', 'pdm-wz-qt', 'How many months (one page each)'));
    body.appendChild(chips([['1', '1'], ['3', '3'], ['6', '6'], ['12', '12']], (dc.rent && dc.rent.months) || '1', function (v) { dc.rent.months = v; A.changed(true); }, { label: 'Months', help: 'docs-wz-months' }));
    body.appendChild(h('p', 'pdm-wz-qt', 'Paid by'));
    body.appendChild(chips([['Bank transfer', 'Bank transfer'], ['UPI', 'UPI'], ['Cash', 'Cash'], ['Cheque', 'Cheque']], (dc.rent && dc.rent.mode) || '', function (v) { dc.rent.mode = v; A.changed(true); }, { label: 'Paid by' }));
  };
  STEP.letter = function (body) {
    body.appendChild(A.field('Subject', 'letter.subject'));
    body.appendChild(A.field('Salutation', 'letter.salutation', { placeholder: 'Dear Ms Reyes' }));
    body.appendChild(A.field('Letter', 'letter.body', { kind: 'textarea', rows: 8 }));
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Closing', 'letter.closing'));
    box.appendChild(A.field('Signed by', 'sign.name'));
    body.appendChild(box);
  };
  STEP.ship = function (body, dc) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Carrier', 'ship.carrier'));
    if (D.KINDS[dc.kind].items === 'delivery') { box.appendChild(A.field('Vehicle no.', 'ship.vehicle')); box.appendChild(A.field('Delivery date', 'deliveryDate', { kind: 'date' })); }
    else { box.appendChild(A.field('Mode', 'ship.mode', { placeholder: 'Sea, air, road' })); box.appendChild(A.field('Port of loading', 'ship.from')); box.appendChild(A.field('Port of discharge', 'ship.to')); }
    body.appendChild(box);
  };
  STEP.stmt = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('From', 'periodFrom', { kind: 'date' }));
    box.appendChild(A.field('To (statement date)', 'date', { kind: 'date' }));
    box.appendChild(A.field('Balance brought forward', 'opening', { inputmode: 'decimal' }));
    body.appendChild(box);
  };

  /* ---------- screens ---------- */
  function intro(main, dc) {
    var t = D.kindTitle(dc.kind, dc.country), s = st();
    var card = h('section', 'pdm-wz pdm-wz-intro', null, { 'aria-labelledby': 'pdm-wz-h' });
    var resumed = s.source === 'resume';
    card.appendChild(h('p', 'pdm-wz-kicker', esc(resumed ? 'Picked up where you left off' : s.source === 'previous' ? 'Started from your last ' + t.toLowerCase() : s.source === 'sample' ? 'Ready to make your own' : 'Ready')));
    card.appendChild(h('h3', 'pdm-wz-h', esc(resumed ? 'Your ' + t.toLowerCase() + ' is as you left it' : 'Your ' + t.toLowerCase() + ' is ready to fill in'), { id: 'pdm-wz-h', tabindex: '-1' }));
    if (resumed) {
      var rs = h('div', 'pdm-wz-resume');
      rs.appendChild(h('p', 'pdm-wz-sub', 'Your changes were saved on this device' + (dc.number ? ', as ' + esc(dc.number) : '') + '.'));
      rs.appendChild(btn('btn btn-sm btn-ghost', 'Start a new one', function () { if (A.startOver) A.startOver(); }, { 'data-act': 'wz-start-over' }));
      card.appendChild(rs);
    }
    var facts = [];
    if (dc.seller && dc.seller.name) facts.push((dc.sampleMark && !s.ownSeller ? 'Sample business' : 'From ' + dc.seller.name));
    if (s.source === 'previous') facts.push('client, lines and terms from last time');
    else if (dc.sampleMark) facts.push('sample client and lines');
    if (facts.length) card.appendChild(h('p', 'pdm-wz-sub', esc(facts.join(' · ') + '.')));
    if (dc.sampleMark) {
      var sb = h('div', 'pdm-sample');
      sb.appendChild(h('span', 'pdm-sample-tag', 'Sample'));
      sb.appendChild(h('p', null, 'The preview uses example data so you can see the finished look.'));
      sb.appendChild(btn('btn btn-sm', 'Clear sample', function () { var x = D.clearSample(doc(), s.ownSeller); s.doc = x; A.changed(true); }, { 'data-act': 'clear-sample', 'data-le-help': 'docs-clear-sample' }));
      card.appendChild(sb);
    }
    var n = steps(dc).length;
    /* one clear way in: Start (in the footer) walks through the questions; everything on one page is the quiet second way */
    var go2 = h('div', 'pdm-wz-start');
    go2.appendChild(h('p', 'pdm-wz-sub', 'Press <strong>Start</strong> to answer ' + n + ' quick questions, one at a time. The usual answers are already picked.'));
    go2.appendChild(btn('pdm-wz-link', 'Show all fields instead', function () { A.setMode('full'); }, { 'data-v': 'full', 'data-act': 'wz-to-full', 'data-le-help': 'docs-mode-full' }));
    card.appendChild(go2);
    inlinePreview(card, dc, 'pdm-wz-intro-pv');
    main.appendChild(card);
  }
  function stepView(main, id, i, n, dc) {
    var card = h('section', 'pdm-wz', null, { 'aria-labelledby': 'pdm-wz-h', 'data-step': id });
    var pr = h('div', 'pdm-wz-progress');
    pr.appendChild(h('span', 'pdm-wz-count', 'Step ' + (i + 1) + ' of ' + n));
    var bar = h('div', 'pdm-wz-bar', '<span style="width:' + Math.round((i + 1) / n * 100) + '%"></span>', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(i + 1), 'aria-label': 'Progress' });
    pr.appendChild(bar);
    card.appendChild(pr);
    card.appendChild(h('h3', 'pdm-wz-h', esc(TITLES[id](dc)), { id: 'pdm-wz-h', tabindex: '-1' }));
    if (HINTS[id]) card.appendChild(h('p', 'pdm-wz-sub', esc(HINTS[id])));
    var body = h('div', 'pdm-wz-body');
    STEP[id](body, dc);
    card.appendChild(body);
    card.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); go(1); } });
    main.appendChild(card);
  }
  function done(main, dc) {
    var t = D.kindTitle(dc.kind, dc.country), s = st();
    var nMiss = A.checks ? A.checks(dc).filter(function (c) { return !c.ok && c.level === 'need'; }).length : 0;
    var card = h('section', 'pdm-wz pdm-wz-done', null, { 'aria-labelledby': 'pdm-wz-h' });
    card.appendChild(h('div', 'pdm-wz-ok', A.ic('check')));
    card.appendChild(h('h3', 'pdm-wz-h', esc(nMiss ? 'Almost ready, ' + nMiss + (nMiss === 1 ? ' thing' : ' things') + ' missing' : 'Your ' + t.toLowerCase() + ' is ready'), { id: 'pdm-wz-h', tabindex: '-1' }));
    var facts = [];
    if (dc.buyer && dc.buyer.name) facts.push('For ' + dc.buyer.name);
    var m = moneyOf(dc);
    if (m) facts.push(m);
    if (dc.due && D.KINDS[dc.kind].due) facts.push('due ' + D.formatDate(dc.due, dc.country));
    card.appendChild(h('p', 'pdm-wz-sub', esc(facts.join(' · ') || R.design(dc.design).name + ' design')));
    if (dc.sampleMark) card.appendChild(h('p', 'pdm-wz-warn', 'This still holds sample data, marked SAMPLE. Clear it or replace it before you send it.'));
    /* what is missing, as "Almost ready, N things missing" with each item linking to its field; Download stays allowed */
    var todo = A.todo ? A.todo(A.checks(dc), true) : null;
    if (todo) card.appendChild(todo);
    var acts = h('div', 'pdm-wz-acts');
    var dl = btn('btn btn-primary pdm-go', A.ic('download') + '<span>Download PDF</span>', function () { A.download(dl); }, { 'data-act': 'docs-pdf', 'data-le-help': 'docs-pdf' });
    acts.appendChild(dl);
    if (A.canShare()) { var sh = btn('btn', A.ic('share') + '<span>Share</span>', function () { A.share(sh); }, { 'data-act': 'docs-share', 'data-le-help': 'share.documents' }); acts.appendChild(sh); }
    card.appendChild(acts);
    var more = h('div', 'pdm-wz-row');
    if (A.openInStudio) more.appendChild(btn('btn btn-sm btn-ghost', 'Edit in the PDF Studio', function (e) { A.openInStudio(e.currentTarget); }, { 'data-act': 'docs-studio' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Edit all fields', function () { A.setMode('full'); }, { 'data-act': 'wz-full', 'data-le-help': 'docs-mode-full' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Change the design', function () { s.wiz.step = steps(dc).indexOf('look'); rerender(); }, { 'data-act': 'wz-look' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Make another', function () { A.openNew(dc.kind, dc.country, 'wizard'); }, { 'data-act': 'wz-another', 'data-le-help': 'docs-wz-another' }));
    card.appendChild(more);
    inlinePreview(card, dc, 'pdm-wz-done-pv');
    main.appendChild(card);
    s.wiz.finished = true;
  }
  /* on a phone the preview sits in the screen itself (on a desktop it is beside it) */
  function inlinePreview(card, dc, cls) {
    var box = h('div', 'pdm-wz-pv ' + cls, '<span class="skel"></span>', { 'aria-hidden': 'true' });
    card.appendChild(box);
    var phone = global.matchMedia ? global.matchMedia('(max-width: 900px)').matches : false;
    if (!phone) return;
    R.layout(D.clone(dc), { single: true }).then(function (res) { return R.webFonts(res).then(function () { if (box.isConnected) box.innerHTML = R.toSVG(res.pages[0], { width: res.pages[0].w, label: 'Preview' }); }); }).catch(function () { box.innerHTML = ''; });
  }

  /* ---------- navigation ---------- */
  function go(delta) {
    var s = st(), n = steps(s.doc).length;
    s.wiz.step = Math.max(-1, Math.min(n, s.wiz.step + delta));
    s.wiz.newClient = false; s.wiz.editClient = false; s.wiz.quick = false;
    rerender();
    A.schedule(0);
  }
  function foot(dc) {
    var W = A.W(), acts = $('.pdm-foot-acts', W), msg = $('.pdm-foot-msg', W), s = st(), n = steps(dc).length, i = s.wiz.step;
    acts.innerHTML = '';
    if (i >= 0) acts.appendChild(btn('btn btn-ghost', A.ic('back') + '<span>Back</span>', function () { go(-1); }, { 'data-act': 'wz-back' }));
    if (i < 0) {
      acts.appendChild(btn('btn btn-primary pdm-go', '<span>Start</span>' + A.ic('chevron'), function () { go(1); }, { 'data-act': 'wz-next' }));
    } else if (i < n) {
      acts.appendChild(btn('btn btn-ghost', '<span>Skip to finish</span>', function () { s.wiz.step = n; rerender(); A.schedule(0); }, { 'data-act': 'wz-skip' }));
      acts.appendChild(btn('btn btn-primary pdm-go', '<span>' + (i === n - 1 ? 'Finish' : 'Next') + '</span>' + A.ic('chevron'), function () { go(1); }, { 'data-act': 'wz-next' }));
    } else {
      acts.appendChild(btn('btn btn-ghost', A.ic('save') + '<span>Save draft</span>', function () { A.saveDraft(false); }, { 'data-act': 'docs-save', 'data-le-help': 'docs-save' }));
    }
    if (msg) { msg.textContent = i < 0 ? 'Guided: ' + n + ' quick questions' : i < n ? 'Step ' + (i + 1) + ' of ' + n + ' · everything is optional' : 'Done. Download it, or keep editing.'; msg.classList.remove('is-warn'); }
  }

  function render(el, api) {
    A = api; main = el;
    var s = st(), dc = s.doc, list = steps(dc), i = s.wiz.step;
    var keep = $('.pdm-body', A.W()).scrollTop;
    el.innerHTML = '';
    var bar = h('div', 'pdm-modebar');
    var g = h('div', 'seg pdm-mode', null, { role: 'group', 'aria-label': 'How to fill it in' });
    [['wizard', 'Guided'], ['full', 'All fields']].forEach(function (m) { g.appendChild(btn('', esc(m[1]), function () { A.setMode(m[0]); }, { 'data-mode': m[0], 'aria-pressed': String(m[0] === 'wizard'), 'data-le-help': 'docs-mode-' + m[0] })); });
    bar.appendChild(g);
    if (i >= 0 && i < list.length) {
      var dots = h('ol', 'pdm-wz-dots', null, { 'aria-label': 'Steps' });
      list.forEach(function (id, k) { dots.appendChild(h('li', k < i ? 'is-done' : k === i ? 'is-on' : '', '<button type="button" aria-label="' + esc('Step ' + (k + 1) + ': ' + TITLES[id](dc)) + '"' + (k === i ? ' aria-current="step"' : '') + '></button>')); });
      $$('button', dots).forEach(function (b, k) { b.addEventListener('click', function () { s.wiz.step = k; rerender(); }); });
      bar.appendChild(dots);
    }
    el.appendChild(bar);
    if (i < 0) intro(el, dc);
    else if (i >= list.length) done(el, dc);
    else stepView(el, list[i], i, list.length, dc);
    foot(dc);
    if (s.wiz.lastShown !== i) { s.wiz.lastShown = i; $('.pdm-body', A.W()).scrollTop = 0; setTimeout(function () { var hh = $('#pdm-wz-h', el); if (hh && d.activeElement === d.body) hh.focus({ preventScroll: true }); }, 20); }
    else $('.pdm-body', A.W()).scrollTop = keep;
  }

  PS.docs3.wizard = { render: render, steps: steps, go: go, version: 1 };
})(window);

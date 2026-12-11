/* JustEdit: business profiles for Documents and the makers (docs/FORMAT-BRAND.md, "Business profiles").
   Plain data in localStorage `le-business-profiles` (the active one mirrored to `le-business-profile`); nothing leaves the
   device. Pure data and helpers: the editor is le-profile-ui.js (LE.profile.open()), the question flow le-profile-setup.js
   (LE.profile.setup()). Also loadable from Node (no DOM needed for sanitize/fromJSON/prefill/needs/recent).

   API (call defensively from other editors: `if (LE.profile && LE.profile.needs) …`):
     get() / set(patch) / clear() / toSeller() / forMaker(def) / prefill(def, values, opts)   the ACTIVE profile
     onChange(fn)                    fn(profile, { reason: set|use|create|remove|import|clear|storage }) → unsubscribe()
     list()                          [{ id, name, initials, logo, kind, country, active }]
     active() / use(id) / create(data?, { use }) / remove(id) / duplicate(id) / byId(id) / avatar(p?)
     toJSON() / exportAll() / download() / downloadAll() / fromJSON(text) / importJSON(text, { add })
     ready() → Promise (rules loaded)  needs(fieldKey, ctx?) → 'required' | 'suggested' | 'hidden'
     kinds() / taxInfo(country) / rules()
     setup(opts?) → Promise<profile | null>   the 4–6 question flow
     remember(kind, data) / recent(kind, n?) → [data] newest first / forget(kind?)   per active profile, capped
     mountSwitcher(el, opts?) → { update(), destroy() }   the avatar + name chip with the profile menu */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.profile && LE.profile.__real) return;

  var KEY = 'le-business-profile';
  var ASKED = 'le-business-profile-asked';
  var FORMAT = 'justedit-profile';
  /* The file gate (le-files.js): LE.files in a page, the module next door on the command line. */
  function gate() { return LE.files || (typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./le-files.js') : null); }
  function bad(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }
  var MAX_IMAGE = 400000;   /* a data URL of about 290 KB of picture */
  var IMG_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/]+={0,2}$/;
  var HEX_RE = /^#[0-9A-Fa-f]{6}$/;

  /* Text fields and their longest length. */
  var TEXT = {
    name: 80, legal: 120, tagline: 120, person: 80, role: 80,
    address1: 120, address2: 120, city: 60, region: 60, postcode: 20, country: 2,
    email: 120, phone: 40, website: 160,
    upi: 80, iban: 42, bic: 11, bankName: 80, accountName: 80, accountNo: 34, bankCode: 20
  };
  /* Tax and registration numbers (the keys Documents uses for the seller). */
  var IDS = ['gstin', 'pan', 'cin', 'vat', 'company', 'abn', 'acn', 'trn', 'license', 'ein', 'salesTaxId', 'taxNo', 'register',
    'siret', 'rcs', 'kvk', 'bn', 'qst', 'jpReg', 'cnpj', 'uscc', 'reg'];
  var SOCIAL = ['instagram', 'facebook', 'x', 'linkedin', 'tiktok', 'youtube', 'whatsapp', 'pinterest'];
  var ID_LABELS = { gstin: 'GSTIN', pan: 'PAN', cin: 'CIN', vat: 'VAT no.', company: 'Company no.', abn: 'ABN', acn: 'ACN', trn: 'TRN', license: 'Trade licence no.',
    ein: 'EIN', salesTaxId: 'Sales tax permit no.', taxNo: 'Tax no.', register: 'Commercial register', siret: 'SIRET', rcs: 'RCS', kvk: 'KvK no.', bn: 'BN (GST/HST)',
    qst: 'QST no.', jpReg: 'Registration no.', cnpj: 'CNPJ', uscc: 'USCC', reg: 'Company reg. no.' };
  /* Which numbers a country's documents ask for, first the ones that matter most (le-docs-core.js COUNTRIES[..].ids). */
  var COUNTRY_IDS = { IN: ['gstin', 'pan', 'cin'], GB: ['vat', 'company'], US: ['ein', 'salesTaxId'], AU: ['abn', 'acn'], AE: ['trn', 'license'],
    DE: ['vat', 'taxNo', 'register'], FR: ['vat', 'siret', 'rcs'], NL: ['vat', 'kvk'], CA: ['bn', 'qst'], JP: ['jpReg'], BR: ['cnpj'], CN: ['uscc'],
    ZA: ['vat', 'reg'], IE: ['vat', 'company'], SG: ['reg'], NZ: ['reg'] };

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function str(v, n) {
    if (typeof v === 'number' && isFinite(v)) v = String(v);
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u2028\u2029]/g, '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
  }
  function image(v) { return typeof v === 'string' && v.length <= MAX_IMAGE && IMG_RE.test(v) ? v : ''; }
  function hex(v) { return typeof v === 'string' && HEX_RE.test(v.trim()) ? v.trim().toUpperCase() : ''; }

  /* What the setup questions learn about the business (assets/data/profile-rules.json lists the labels). */
  var KINDS = ['freelancer', 'shop', 'restaurant', 'salon', 'agency', 'trade', 'manufacturer', 'school', 'ngo', 'legal', 'landlord', 'photographer', 'events', 'other'];
  var MAKES = ['invoice', 'quote', 'receipt', 'menu', 'poster', 'card', 'letterhead', 'certificate', 'pricelist', 'voucher', 'social', 'payment'];
  var ID_RE = /^p-[a-z0-9]{1,24}$/;
  function blank() {
    var p = { v: 1, id: '' };
    Object.keys(TEXT).forEach(function (k) { p[k] = ''; });
    p.logo = ''; p.signature = '';
    p.colors = { primary: '', accent: '' };
    p.ids = {}; IDS.forEach(function (k) { p.ids[k] = ''; });
    p.social = {}; SOCIAL.forEach(function (k) { p.social[k] = ''; });
    p.kind = ''; p.taxReg = ''; p.currency = ''; p.makes = []; p.setup = '';
    p.updated = 0;
    return p;
  }
  /* Everything that is not one of the known fields is dropped; strings are one line and capped; pictures are PNG or JPEG
     data URLs under the size cap; colours are #RRGGBB. Never throws. */
  function sanitize(x) {
    var p = blank();
    if (!x || typeof x !== 'object' || Array.isArray(x)) return p;
    Object.keys(TEXT).forEach(function (k) { if (own(x, k)) p[k] = str(x[k], TEXT[k]); });
    p.country = /^[A-Za-z]{2}$/.test(p.country) ? p.country.toUpperCase() : '';
    p.iban = p.iban.replace(/\s+/g, '').toUpperCase();
    p.bic = p.bic.replace(/\s+/g, '').toUpperCase();
    if (own(x, 'logo')) p.logo = image(x.logo);
    if (own(x, 'signature')) p.signature = image(x.signature);
    var c = x.colors && typeof x.colors === 'object' && !Array.isArray(x.colors) ? x.colors : {};
    p.colors.primary = hex(c.primary); p.colors.accent = hex(c.accent);
    var ids = x.ids && typeof x.ids === 'object' && !Array.isArray(x.ids) ? x.ids : {};
    IDS.forEach(function (k) { if (own(ids, k)) p.ids[k] = str(ids[k], 40); });
    var so = x.social && typeof x.social === 'object' && !Array.isArray(x.social) ? x.social : {};
    SOCIAL.forEach(function (k) { if (own(so, k)) p.social[k] = str(so[k], 120); });
    if (typeof x.id === 'string' && ID_RE.test(x.id)) p.id = x.id;
    if (KINDS.indexOf(x.kind) >= 0) p.kind = x.kind;
    p.taxReg = x.taxReg === 'yes' || x.taxReg === true ? 'yes' : x.taxReg === 'no' || x.taxReg === false ? 'no' : '';
    if (typeof x.currency === 'string' && /^[A-Za-z]{3}$/.test(x.currency.trim())) p.currency = x.currency.trim().toUpperCase();
    if (Array.isArray(x.makes)) x.makes.forEach(function (m) { if (MAKES.indexOf(m) >= 0 && p.makes.indexOf(m) < 0 && p.makes.length < 8) p.makes.push(m); });
    if (x.setup === 'done' || x.setup === 'skipped') p.setup = x.setup;
    var u = Number(x.updated);
    p.updated = isFinite(u) && u > 0 ? Math.floor(u) : 0;
    return p;
  }

  /* ---------- Storage (this device only) ---------- */
  /* `le-business-profiles` = { v: 2, active: id, profiles: [profile…] }. The active profile is mirrored to the old key
     `le-business-profile`, and a device with only the old key is migrated to a one-profile list on first read. */
  var STORE = 'le-business-profiles', MAX_PROFILES = 20;
  var db = null, subs = [], listSubs = [], mirrored = '';
  function ls() { try { return global.localStorage || null; } catch (e) { return null; } }
  function newId() { return 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  /* Someone who has saved no details has an empty profile that is not stored, so it used to get a new id on every page
     load and "From last time" (filed by id) was lost on a reload. The id of that empty profile is kept, once something
     is remembered under it. */
  var FIRST = 'le-business-first';
  function firstId() {
    var s = ls(), v = null;
    try { v = s ? s.getItem(FIRST) : null; } catch (e) { v = null; }
    return v && /^p-[a-z0-9]{6,40}$/.test(v) ? v : newId();
  }
  function keepFirst(id) { var s = ls(); try { if (s && !s.getItem(STORE)) s.setItem(FIRST, id); } catch (e) { /* blocked: this page only */ } }
  function load() {
    if (db) return db;
    var s = ls(), raw = null, o = null;
    try { raw = s ? s.getItem(STORE) : null; } catch (e) { raw = null; }
    try { o = raw ? parse(raw) : null; } catch (e) { o = null; }
    var list = [], seen = {}, migrate = false;
    if (o && typeof o === 'object' && Array.isArray(o.profiles)) {
      o.profiles.slice(0, MAX_PROFILES).forEach(function (x) { var p = sanitize(x); if (!p.id || seen[p.id]) p.id = newId(); seen[p.id] = 1; list.push(p); });
    } else {
      var old = null;
      try { old = s ? s.getItem(KEY) : null; } catch (e) { old = null; }
      var po = null;
      try { po = old ? parse(old) : null; } catch (e) { po = null; }
      var p0 = sanitize(po);
      if (!p0.id) p0.id = firstId();
      list.push(p0);
      migrate = !isEmpty(p0);
    }
    if (!list.length) { var b = blank(); b.id = firstId(); list.push(b); }
    var act = o && typeof o.active === 'string' && list.some(function (p) { return p.id === o.active; }) ? o.active : list[0].id;
    db = { v: 2, active: act, profiles: list };
    if (migrate) persist();
    return db;
  }
  function find(id) { var d = load(); for (var i = 0; i < d.profiles.length; i++) if (d.profiles[i].id === id) return d.profiles[i]; return null; }
  function read() { return find(load().active); }
  /* Everything blank and only one profile: nothing is kept on the device. */
  function persist() {
    var s = ls(), d = load();
    if (!s) return false;
    try {
      if (d.profiles.length === 1 && isEmpty(d.profiles[0]) && !d.profiles[0].kind && !d.profiles[0].setup) { s.removeItem(STORE); s.removeItem(KEY); mirrored = ''; return true; }
      s.setItem(STORE, JSON.stringify(d));
      mirrored = JSON.stringify(read());
      s.setItem(KEY, mirrored);
      return true;
    } catch (e) { return false; }   /* full or blocked: kept in memory for this page */
  }
  /* Replaces the active profile with p (keeping its id). */
  function write(p) {
    var d = load(), cur = read();
    p.id = cur.id;
    d.profiles[d.profiles.indexOf(cur)] = p;
    return persist();
  }
  function emit(p, reason) {
    var info = { reason: reason || 'set', id: p && p.id };
    subs.slice().forEach(function (fn) { try { fn(clone(p), info); } catch (e) { if (global.console) console.warn(e); } });
  }
  function emitList() { listSubs.slice().forEach(function (fn) { try { fn(list()); } catch (e) { if (global.console) console.warn(e); } }); }
  /* JSON with the dangerous keys refused anywhere in the tree. */
  function parse(text) {
    return JSON.parse(String(text), function (k, v) { if (bad(k)) throw new Error('That file holds a key that is not allowed (' + k + ').'); return v; });
  }

  function get() { return clone(read()); }
  /* patch: any subset of the fields; colors, ids and social merge key by key. null or '' clears a field. */
  function set(patch) {
    var cur = read(), next = clone(cur);
    if (patch && typeof patch === 'object' && !Array.isArray(patch)) {
      Object.keys(patch).forEach(function (k) {
        if (bad(k)) return;
        var v = patch[k];
        if ((k === 'colors' || k === 'ids' || k === 'social') && v && typeof v === 'object' && !Array.isArray(v)) {
          Object.keys(v).forEach(function (j) { if (!bad(j)) next[k][j] = v[j] == null ? '' : v[j]; });
        } else if (k === 'makes') next.makes = Array.isArray(v) ? v : [];
        else if (own(next, k) && k !== 'v' && k !== 'updated' && k !== 'id') next[k] = v == null ? '' : v;
      });
    }
    next.updated = Date.now();
    var p = sanitize(next);
    var named = p.name !== cur.name || p.logo !== cur.logo || p.kind !== cur.kind || p.country !== cur.country;
    var ok = write(p);
    emit(p, 'set');
    if (named) emitList();
    return { ok: ok, profile: clone(p) };
  }
  /* Empties the active profile (it keeps its place and id). */
  function clear() { var p = blank(); var ok = write(p); emit(read(), 'clear'); emitList(); return clone(read()); }
  function onChange(fn) {
    if (typeof fn !== 'function') return function () {};
    subs.push(fn);
    return function () { var i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); };
  }
  /* fn(list()) whenever a profile is added, removed, renamed or switched (the switcher chips). */
  function onListChange(fn) {
    if (typeof fn !== 'function') return function () {};
    listSubs.push(fn);
    return function () { var i = listSubs.indexOf(fn); if (i >= 0) listSubs.splice(i, 1); };
  }
  if (global.addEventListener) global.addEventListener('storage', function (e) {
    if (e.key === 'le-business-recent') recentMem = null;
    else if (e.key === STORE) { db = null; emit(read(), 'storage'); emitList(); }
    else if (e.key === KEY && e.newValue && e.newValue !== mirrored) {
      /* An older tab wrote the single profile: take it into the active one. */
      var o = null;
      try { o = parse(e.newValue); } catch (x) { o = null; }
      if (o) { var p = sanitize(o); write(p); emit(read(), 'storage'); emitList(); }
    }
  });

  /* ---------- Several profiles ---------- */
  function initials(name) {
    var w = String(name || '').replace(/[^\p{L}\p{N}\s&-]/gu, ' ').split(/[\s&-]+/).filter(Boolean);
    if (!w.length) return '';
    var a = w.length > 1 ? w[0].charAt(0) + w[1].charAt(0) : w[0].slice(0, 2);
    return a.toUpperCase();
  }
  function hueOf(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  /* { logo, initials, hue, color }: the logo when there is one, else two initials on the brand colour (or a hue). */
  function avatar(p) {
    p = p || read();
    return { logo: p.logo || '', initials: initials(p.name), hue: hueOf(p.id + p.name), color: p.colors && p.colors.primary || '' };
  }
  function summary(p) {
    var a = avatar(p);
    return { id: p.id, name: p.name, initials: a.initials, logo: p.logo, color: a.color, hue: a.hue, kind: p.kind, country: p.country, taxReg: p.taxReg, setup: p.setup, empty: isEmpty(p), active: p.id === load().active };
  }
  function list() { return load().profiles.map(summary); }
  function active() { return load().active; }
  function byId(id) { var p = find(id); return p ? clone(p) : null; }
  function use(id) {
    var d = load();
    if (!find(id)) return false;
    if (d.active === id) return true;
    d.active = id;
    persist();
    emit(read(), 'use');
    emitList();
    return true;
  }
  /* A new profile from data (sanitised) → its id ('' when the device already holds the most profiles allowed). */
  function create(data, opts) {
    opts = opts || {};
    var d = load();
    if (d.profiles.length >= MAX_PROFILES) return '';
    var p = sanitize(data || {});
    p.id = newId();
    while (find(p.id)) p.id = newId();
    p.updated = Date.now();
    d.profiles.push(p);
    if (opts.use !== false) d.active = p.id;
    persist();
    if (opts.use !== false) emit(read(), 'create');
    emitList();
    return p.id;
  }
  function remove(id) {
    var d = load(), p = find(id);
    if (!p) return false;
    d.profiles.splice(d.profiles.indexOf(p), 1);
    if (!d.profiles.length) { var b = blank(); b.id = newId(); d.profiles.push(b); }
    var was = d.active === id;
    if (was) d.active = d.profiles[0].id;
    forgetFor(id);
    persist();
    if (was) emit(read(), 'remove');
    emitList();
    return true;
  }
  function duplicate(id) {
    var p = find(id);
    if (!p) return '';
    var d = load();
    if (d.profiles.length >= MAX_PROFILES) return '';
    var c = clone(p);
    c.id = newId();
    c.name = str((p.name || 'Business') + ' copy', TEXT.name);
    c.updated = Date.now();
    d.profiles.splice(d.profiles.indexOf(p) + 1, 0, sanitize(c));
    persist();
    emitList();
    return c.id;
  }

  /* ---------- Reading it ---------- */
  function filled(p) {
    p = p || read();
    var n = 0;
    Object.keys(TEXT).forEach(function (k) { if (p[k] && k !== 'country') n++; });
    if (p.logo) n++; if (p.signature) n++;
    if (p.colors.primary) n++; if (p.colors.accent) n++;
    IDS.forEach(function (k) { if (p.ids[k]) n++; });
    SOCIAL.forEach(function (k) { if (p.social[k]) n++; });
    return n;
  }
  function isEmpty(p) { return filled(p) === 0; }
  function addressLines(p) {
    p = p || read();
    var town = [p.city, [p.region, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return [p.address1, p.address2, town].filter(Boolean);
  }
  function oneLine(p) { return addressLines(p).join(', '); }
  /* "GSTIN 29ABCDE1234F1Z5 · PAN ABCDE1234F": the numbers this country prints, in its order. */
  function taxLine(p, max) {
    p = p || read();
    var order = (COUNTRY_IDS[p.country] || []).concat(IDS);
    var seen = {}, out = [];
    order.forEach(function (k) { if (!seen[k] && p.ids[k]) { seen[k] = 1; out.push(ID_LABELS[k] + ' ' + p.ids[k]); } });
    return out.slice(0, max || 2).join(' · ');
  }
  function siteText(p) { return String((p || read()).website || '').replace(/^https?:\/\//i, '').replace(/\/$/, ''); }
  /* The seller block Documents uses (doc.seller plus logo and signature), so DOCS can fill a new document from it. */
  function toSeller(p) {
    p = p || read();
    var s = { name: p.legal || p.name, tradeName: p.name, address: addressLines(p).join('\n'), email: p.email, phone: p.phone, website: p.website };
    IDS.forEach(function (k) { if (p.ids[k]) s[k] = p.ids[k]; });
    if (p.country === 'IN' && p.ids.gstin) s.state = p.ids.gstin.slice(0, 2);
    return { seller: s, logo: p.logo, signature: p.signature, country: p.country, accent: p.colors.primary, upi: p.upi,
      bank: { name: p.bankName, holder: p.accountName, account: p.accountNo, code: p.bankCode, iban: p.iban, bic: p.bic } };
  }

  /* ---------- Checks (format only; a pass does not mean the number is registered) ---------- */
  var FALLBACK = {
    gstin: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i, pan: /^[A-Z]{5}\d{4}[A-Z]$/i, abn: /^\d{11}$/, trn: /^\d{15}$/, ein: /^\d{2}-?\d{7}$/,
    bn: /^\d{9}\s?RT\s?\d{4}$/i, qst: /^\d{10}\s?TQ\s?\d{4}$/i, jpReg: /^T\d{13}$/, cnpj: /^\d{14}$/, uscc: /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/
  };
  var HINTS = { gstin: '15 characters: state code, PAN, entity number, Z, check digit', pan: '10 characters, like ABCDE1234F', abn: '11 digits', trn: '15 digits',
    ein: '9 digits, like 12-3456789', bn: '9 digits, RT and 4 digits', qst: '10 digits, TQ and 4 digits', jpReg: 'T followed by 13 digits', cnpj: '14 digits', uscc: '18 characters',
    vat: 'The VAT number as registered, with the country prefix where it has one' };
  /* true / false, or null when there is no rule for that number. Uses Documents' validators (LE.docs.idOk, with the GSTIN
     and ABN check digits) when they are loaded, else plain format rules. */
  function checkId(key, value, country) {
    var v = String(value || '').replace(/\s/g, '');
    if (!v) return null;
    if (LE.docs && typeof LE.docs.idOk === 'function') { try { var r = LE.docs.idOk(key, value, country); if (r !== null && r !== undefined) return !!r; } catch (e) {} }
    if (key === 'vat') {
      var VAT = { GB: /^(GB)?\d{9}(\d{3})?$/i, DE: /^DE\d{9}$/i, FR: /^FR[0-9A-Z]{2}\d{9}$/i, NL: /^NL\d{9}B\d{2}$/i, ZA: /^4\d{9}$/, IE: /^(IE)?\d{7}[A-W][A-I]?$/i };
      return VAT[country] ? VAT[country].test(v) : null;
    }
    var re = FALLBACK[key];
    if (!re) return null;
    if (!re.test(key === 'bn' || key === 'qst' ? String(value).trim() : v)) return false;
    /* The two check digits worth catching before le-docs-core.js is loaded (the same arithmetic as LE.docs). */
    if (key === 'gstin') {
      var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', g = v.toUpperCase(), sum = 0;
      for (var i = 0; i < 14; i++) { var n = B36.indexOf(g.charAt(i)) * (i % 2 ? 2 : 1); sum += Math.floor(n / 36) + (n % 36); }
      return B36.charAt((36 - (sum % 36)) % 36) === g.charAt(14);
    }
    if (key === 'abn') {
      var W = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19], s = 0;
      for (var j = 0; j < 11; j++) s += (Number(v.charAt(j)) - (j === 0 ? 1 : 0)) * W[j];
      return s % 89 === 0;
    }
    return true;
  }
  function idHint(key) { return (LE.docs && LE.docs.idHint && LE.docs.idHint(key)) || HINTS[key] || ''; }
  function ibanOk(iban) {
    var s = String(iban || '').replace(/\s+/g, '').toUpperCase();
    if (!s) return null;
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    var r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, function (ch) { return String(ch.charCodeAt(0) - 55); });
    var m = 0;
    for (var i = 0; i < r.length; i++) m = (m * 10 + Number(r.charAt(i))) % 97;
    return m === 1;
  }
  function bicOk(b) { b = String(b || '').replace(/\s+/g, ''); return b ? /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/i.test(b) : null; }
  function upiOk(u) { u = String(u || '').trim(); return u ? /^[\w.-]{2,256}@[a-zA-Z][\w.-]{1,64}$/.test(u) : null; }
  function emailOk(e) { e = String(e || '').trim(); return e ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) : null; }
  /* Problems worth showing next to a field: [{ field, message }]. */
  function problems(p) {
    p = p || read();
    var out = [];
    IDS.forEach(function (k) { if (p.ids[k] && checkId(k, p.ids[k], p.country) === false) out.push({ field: 'ids.' + k, message: ID_LABELS[k] + ' does not look right: ' + (idHint(k) || 'check it') + '.' }); });
    if (ibanOk(p.iban) === false) out.push({ field: 'iban', message: 'The IBAN does not add up (check digits). Check each character.' });
    if (bicOk(p.bic) === false) out.push({ field: 'bic', message: 'A BIC is 8 or 11 letters and digits, like ABCDGB2L.' });
    if (upiOk(p.upi) === false) out.push({ field: 'upi', message: 'A UPI ID looks like name@bank.' });
    if (emailOk(p.email) === false) out.push({ field: 'email', message: 'That email address looks incomplete.' });
    return out;
  }

  /* ---------- Files ---------- */
  function toJSON(p) {
    p = sanitize(p || read());
    return JSON.stringify({ format: FORMAT, version: 1, profile: p }, null, 2);
  }
  /* A profile file (or a bare profile object). Refuses __proto__ / constructor / prototype keys, files over 2 MB and
     anything that is not a profile. → { ok, profile, errors } */
  function fromJSON(text) {
    try {
      var r = gate().readJson(text, 'profile', { bare: true }), o = r.data;
      if (!r.ok) throw new Error(r.errors[0].message);
      if (Array.isArray(o)) throw new Error('That is not a business profile.');
      if (Array.isArray(o.profiles)) {
        var all = o.profiles.slice(0, MAX_PROFILES).map(sanitize).filter(function (x) { return !isEmpty(x); });
        if (!all.length) throw new Error('That file has no business details in it.');
        return { ok: true, profile: all[0], profiles: all, multi: true, active: typeof o.active === 'string' ? o.active : '', errors: [] };
      }
      var body = o.profile && typeof o.profile === 'object' ? o.profile : o;
      var p = sanitize(body);
      if (isEmpty(p)) throw new Error('That file has no business details in it.');
      return { ok: true, profile: p, profiles: [p], errors: [] };
    } catch (e) {
      return { ok: false, profile: null, profiles: [], errors: [String(e && e.message || 'That file could not be read.')] };
    }
  }
  /* A one-profile file replaces the active profile (unless opts.add); an all-profiles file adds its profiles, replacing
     any with the same id. → { ok, profile (the active one after), count, errors } */
  function importJSON(text, opts) {
    opts = opts || {};
    var r = fromJSON(text);
    if (!r.ok) return r;
    var d = load(), now = Date.now();
    if (!r.multi && !opts.add) {
      r.profile.updated = now;
      write(r.profile);
      emit(read(), 'import');
      emitList();
      return { ok: true, profile: clone(read()), count: 1, errors: [] };
    }
    var n = 0, lastId = '';
    r.profiles.forEach(function (p) {
      p.updated = now;
      var same = r.multi && p.id && find(p.id);
      if (same) { d.profiles[d.profiles.indexOf(same)] = p; n++; lastId = p.id; return; }
      if (d.profiles.length >= MAX_PROFILES) return;
      if (!p.id || !r.multi) p.id = newId();
      while (find(p.id)) p.id = newId();
      /* A blank, never-used profile makes way for the first imported one. */
      if (d.profiles.length === 1 && isEmpty(d.profiles[0]) && !d.profiles[0].setup) { d.profiles[0] = p; d.active = p.id; }
      else d.profiles.push(p);
      n++; lastId = p.id;
    });
    if (r.active && find(r.active)) d.active = r.active;
    else if (opts.add && lastId) d.active = lastId;
    persist();
    emit(read(), 'import');
    emitList();
    return { ok: true, profile: clone(read()), count: n, errors: n ? [] : ['This device already holds ' + MAX_PROFILES + ' profiles.'] };
  }
  /* Every profile in one file (version 2). */
  function exportAll() {
    var d = load();
    return JSON.stringify({ format: FORMAT, version: 2, active: d.active, profiles: d.profiles.filter(function (p) { return !isEmpty(p); }).map(sanitize) }, null, 2);
  }
  function save(text, name) {
    if (!global.document) return false;
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return true;
  }
  function download() {
    var slug = (read().name || 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'business';
    return save(toJSON(), gate().nameFor(slug, 'profile'));
  }
  function downloadAll() { return save(exportAll(), gate().nameFor('business-profiles', 'profile')); }
  /* The first saved seller in Documents' own store (le-documents-v1), as a profile: for "Bring in from Documents". */
  function fromDocuments() {
    var raw = null;
    try { raw = global.localStorage ? global.localStorage.getItem('le-documents-v1') : null; } catch (e) { raw = null; }
    if (!raw) return null;
    var s;
    try { s = parse(raw); } catch (e) { return null; }
    var d = s && Array.isArray(s.profiles) && s.profiles[0];
    if (!d || typeof d !== 'object') return null;
    var lines = String(d.address || '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var ids = {};
    IDS.forEach(function (k) { if (typeof d[k] === 'string') ids[k] = d[k]; });
    var p = sanitize({ name: d.tradeName || d.name, legal: d.tradeName ? d.name : '', email: d.email, phone: d.phone, website: d.website, country: d.country,
      address1: lines[0] || '', address2: lines.slice(1).join(', '), logo: d.logo, signature: d.signature, ids: ids });
    return isEmpty(p) ? null : p;
  }

  /* ---------- Makers: what the profile fills in ----------
     By input key, the same for every maker (so a new maker with a `company` or `logo` input is covered without a table),
     plus a few per-maker keys whose name means a person elsewhere. Values are what the profile holds; empty ones are left out. */
  var BY_KEY = {
    company: function (p) { return p.name; }, business: function (p) { return p.name; }, shop: function (p) { return p.name; },
    org: function (p) { return p.name; }, issuer: function (p) { return p.name; },
    payee: function (p) { return p.legal || p.name; },
    tagline: function (p) { return p.tagline; }, phone: function (p) { return p.phone; }, email: function (p) { return p.email; },
    site: function (p) { return siteText(p); }, website: function (p) { return siteText(p); },
    address: function (p) { return oneLine(p); },
    contact: function (p) { return [p.phone, siteText(p) || p.email].filter(Boolean).join(' · '); },
    reg: function (p) { return taxLine(p, 2); },
    upiId: function (p) { return p.upi; },
    logo: function (p) { return p.logo ? 'profile:logo' : ''; }
  };
  var BY_MAKER = {
    businesscard: { name: function (p) { return p.person; }, role: function (p) { return p.role; } },
    flyer: { link: function (p) { return p.website; } },
    linkcard: { site: function (p) { return siteText(p); } }
  };
  /* Inputs of a maker definition that the profile can fill → { key: value } (only keys with a value). */
  function forMaker(def, p) {
    p = p || read();
    var out = {};
    if (!def || !Array.isArray(def.inputs)) return out;
    var mine = BY_MAKER[def.id] || {};
    def.inputs.forEach(function (inp) {
      var fn = own(mine, inp.key) ? mine[inp.key] : own(BY_KEY, inp.key) ? BY_KEY[inp.key] : null;
      if (!fn) return;
      if (inp.type === 'photo' && inp.key !== 'logo') return;
      if (inp.type !== 'text' && inp.type !== 'longtext' && inp.type !== 'photo') return;
      var v = fn(p);
      if (typeof v !== 'string' || !v) return;
      if (inp.type !== 'photo' && inp.max && v.length > inp.max) v = v.slice(0, inp.max).replace(/[\s,·-]+\S*$/, '');
      if (v) out[inp.key] = v;
    });
    return out;
  }
  /* Keys a maker could take from a profile at all (whether or not this one has them): for the first-run prompt. */
  function mapsMaker(def) {
    if (!def || !Array.isArray(def.inputs)) return [];
    var mine = BY_MAKER[def.id] || {};
    return def.inputs.filter(function (inp) { return own(mine, inp.key) || (own(BY_KEY, inp.key) && (inp.type !== 'photo' || inp.key === 'logo')); }).map(function (i) { return i.key; });
  }
  /* A business maker: one that names a business (company, shop, org...) or takes payments. */
  function isBusinessMaker(def) {
    return mapsMaker(def).some(function (k) { return /^(company|business|shop|org|issuer|upiId|payee)$/.test(k); });
  }
  /* Fill a form's values from the profile. Never overwrites what the person typed:
     - a key in `typed` is left alone;
     - otherwise a key is filled when it is empty, still holds the maker's sample value (`sample`), or was filled from
       the profile before (`from`), or always when opts.force is set (the "Use profile" tap still skips typed keys).
     Returns { values, from: { key: true } (the keys now holding profile values), kept: [typed keys not refilled] }. */
  function prefill(def, values, opts) {
    opts = opts || {};
    var p = opts.profile || read();
    var vals = clone(values || {}), from = clone(opts.from || {}), typed = opts.typed || {}, sample = opts.sample || {}, kept = [];
    var fill = forMaker(def, p);
    Object.keys(fill).forEach(function (k) {
      if (typed[k]) { if (vals[k] !== fill[k]) kept.push(k); return; }
      var cur = vals[k];
      var empty = cur == null || cur === '' || (Array.isArray(cur) && !cur.length);
      var isSample = sample && own(sample, k) && JSON.stringify(sample[k]) === JSON.stringify(cur);
      if (empty || isSample || from[k] || opts.force) { vals[k] = fill[k]; from[k] = true; }
    });
    return { values: vals, from: from, kept: kept };
  }
  /* The profile's logo as a canvas (for maker previews: the photo id `profile:logo`). */
  var logoJob = null, logoSrc = '';
  function logoCanvas() {
    var src = read().logo;
    if (!src || !global.document) return Promise.resolve(null);
    if (logoJob && logoSrc === src) return logoJob;
    logoSrc = src;
    logoJob = new Promise(function (res) {
      var im = new Image();
      im.onload = function () { var c = document.createElement('canvas'); c.width = im.naturalWidth || 1; c.height = im.naturalHeight || 1; c.getContext('2d').drawImage(im, 0, 0); res(c); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
    return logoJob;
  }
  function logoFile() {
    var src = read().logo;
    if (!src) return null;
    var m = /^data:(image\/(png|jpeg));base64,(.*)$/.exec(src);
    if (!m) return null;
    var bin = global.atob(m[3]), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var name = ((read().name || 'logo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'logo').slice(0, 40) + '-logo.' + (m[2] === 'png' ? 'png' : 'jpg');
    return new File([bytes], name, { type: m[1] });
  }

  /* ---------- The business: which fields matter (assets/data/profile-rules.json) ---------- */
  var RULES = null, rulesJob = null;
  function takeRules(o) {
    if (o && typeof o === 'object' && o.fields && typeof o.fields === 'object') RULES = o;
    return RULES;
  }
  function ready() {
    if (rulesJob) return rulesJob;
    if (RULES) return (rulesJob = Promise.resolve(RULES));
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function' && typeof __dirname === 'string') {
      try { takeRules(parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'data', 'profile-rules.json'), 'utf8'))); } catch (e) { /* no rules: needs() answers 'suggested' */ }
      return (rulesJob = Promise.resolve(RULES));
    }
    if (typeof global.fetch !== 'function') return (rulesJob = Promise.resolve(null));
    rulesJob = global.fetch(root() + 'assets/data/profile-rules.json').then(function (r) { if (!r.ok) throw new Error('rules ' + r.status); return r.text(); })
      .then(function (t) { return takeRules(parse(t)); })
      .catch(function () { rulesJob = null; return null; });
    return rulesJob;
  }
  function rules() { return RULES ? clone(RULES) : null; }
  function regOf(v) { return v === true || v === 'yes' ? true : v === false || v === 'no' ? false : null; }
  function inList(cond, v) { return Array.isArray(cond) ? cond.indexOf(v) >= 0 : cond === v; }
  /* The context needs() judges: the active profile, overridden by ctx. */
  /* The tax numbers that show a document's seller is registered, by country (a GSTIN, a VAT number…). */
  var REG_IDS = { IN: ['gstin'], GB: ['vat'], DE: ['vat'], FR: ['vat'], NL: ['vat'], IE: ['vat'], ZA: ['vat'], AE: ['trn'], CA: ['bn'], JP: ['jpReg'], SG: ['gstReg'], AU: ['abn'], NZ: ['reg'], US: ['salesTaxId'] };
  /* The context needs() judges: the active profile, overridden by ctx.
     ctx: { country, taxReg, kind, business, doc, supply }. Documents passes { country, kind: <document kind>, doc: <document> }:
     a `kind` that is not a business kind is the document's kind; the business kind then comes from ctx.business or the
     profile. A document object also tells the registration (its seller's GSTIN, VAT number…; a tax invoice means
     registered) and, in India, intra- or inter-state supply. */
  function context(ctx) {
    ctx = ctx || {};
    var p = ctx.profile || read();
    var country = String(own(ctx, 'country') ? ctx.country || '' : p.country || '').toUpperCase();
    var known = RULES && RULES.countries && own(RULES.countries, country) && country !== '_';
    var d = ctx.doc && typeof ctx.doc === 'object' ? ctx.doc : null;
    var kind = own(ctx, 'business') ? String(ctx.business || '') : p.kind, docKind = typeof ctx.doc === 'string' ? ctx.doc : d && typeof d.kind === 'string' ? d.kind : '';
    if (own(ctx, 'kind') && ctx.kind) { if (KINDS.indexOf(ctx.kind) >= 0) kind = String(ctx.kind); else if (!docKind) docKind = String(ctx.kind); }
    var reg = own(ctx, 'taxReg') ? regOf(ctx.taxReg) : (!country || !p.country || p.country === country) ? regOf(p.taxReg) : null;
    if (d && !own(ctx, 'taxReg')) {
      var s = d.seller && typeof d.seller === 'object' ? d.seller : {};
      if ((REG_IDS[country] || []).some(function (k) { return typeof s[k] === 'string' && s[k].trim(); }) || docKind === 'tax-invoice') reg = true;
    }
    var supply = typeof ctx.supply === 'string' ? ctx.supply : '';
    if (!supply && d && country === 'IN') {
      var st = function (x) { return String(x || '').replace(/\D/g, '').slice(0, 2); };
      var from = st(d.seller && (d.seller.state || (d.seller.gstin || '').slice(0, 2))), to = st(d.placeOfSupply || (d.buyer && (d.buyer.state || (d.buyer.gstin || '').slice(0, 2))));
      if (from && to) supply = from === to ? 'intra' : 'inter';
    }
    /* Whether the document's design takes a header photo (Documents' renderer, when it is loaded). */
    var media = null, des = own(ctx, 'design') ? ctx.design : d && d.design;
    if (des && LE.docsRender && typeof LE.docsRender.design === 'function') { try { var dd = LE.docsRender.design(des); media = !!(dd && dd.media); } catch (e) { media = null; } }
    return { country: known ? country : '_', raw: country, taxReg: reg, kind: kind, doc: docKind, supply: supply, designMedia: media };
  }
  /* A doc / notDoc condition may name a group from the rules' docGroups ("@sale"). Both match only when ctx names a
     document, so rules without them give the profile-level answer (the editor, the setup). */
  function docIn(cond, doc) {
    var list = [].concat(cond), g = RULES && RULES.docGroups || {};
    return list.some(function (x) { return typeof x === 'string' && x.charAt(0) === '@' ? Array.isArray(g[x.slice(1)]) && g[x.slice(1)].indexOf(doc) >= 0 : x === doc; });
  }
  function matches(cond, c) {
    if (!cond || typeof cond !== 'object') return true;
    if (own(cond, 'country') && !inList(cond.country, c.country) && !inList(cond.country, c.raw)) return false;
    if (own(cond, 'kind') && !inList(cond.kind, c.kind)) return false;
    if (own(cond, 'notKind') && inList(cond.notKind, c.kind)) return false;
    if (own(cond, 'doc') && !(c.doc && docIn(cond.doc, c.doc))) return false;
    if (own(cond, 'notDoc') && !(c.doc && !docIn(cond.notDoc, c.doc))) return false;
    if (own(cond, 'taxReg') && regOf(cond.taxReg) !== c.taxReg) return false;
    if (own(cond, 'supply') && cond.supply !== c.supply) return false;
    if (own(cond, 'designMedia') && cond.designMedia !== c.designMedia) return false;
    return true;
  }
  var ANSWERS = { required: 1, suggested: 1, hidden: 1 };
  /* 'required' | 'suggested' | 'hidden' for a field key, for the active profile or ctx { country, taxReg, kind, doc }.
     Unknown keys, and every key before the rules are read, answer 'suggested': nothing is hidden that we cannot judge. */
  function needs(key, ctx) {
    if (RULES && RULES.aliases && own(RULES.aliases, key) && !own(RULES.fields, key)) key = RULES.aliases[key];
    if (!RULES || !own(RULES.fields, key)) return 'suggested';
    var f = RULES.fields[key], c = context(ctx), out = ANSWERS[f.default] ? f.default : 'suggested';
    (Array.isArray(f.rules) ? f.rules : []).forEach(function (r) { if (r && ANSWERS[r.then] && matches(r['if'], c)) out = r.then; });
    return out;
  }
  var KIND_LABELS = { freelancer: 'Freelancer or consultant', shop: 'Shop or retail', restaurant: 'Restaurant or café', salon: 'Salon or spa', agency: 'Agency or studio',
    trade: 'Trade or contractor', manufacturer: 'Manufacturer', school: 'School or tutor', ngo: 'Non-profit or NGO', legal: 'Legal or accounting practice',
    landlord: 'Landlord or property', photographer: 'Photographer or creative', events: 'Events or weddings', other: 'Something else' };
  function kinds() {
    var k = RULES && Array.isArray(RULES.kinds) ? RULES.kinds.filter(function (x) { return x && KINDS.indexOf(x.id) >= 0; }) : [];
    if (k.length) return clone(k);
    return KINDS.map(function (id) { return { id: id, label: KIND_LABELS[id], short: KIND_LABELS[id], lines: 'items', makes: ['invoice', 'receipt'] }; });
  }
  function kindLabel(id) { var k = kinds().filter(function (x) { return x.id === id; })[0]; return k ? k.label : ''; }
  var CURRENCY = { IN: 'INR', GB: 'GBP', US: 'USD', AU: 'AUD', AE: 'AED', DE: 'EUR', FR: 'EUR', NL: 'EUR', CA: 'CAD', JP: 'JPY', BR: 'BRL', CN: 'CNY', ZA: 'ZAR', IE: 'EUR', SG: 'SGD', NZ: 'NZD' };
  /* { code, name, tax, long, threshold, currency, ids } for a country ('_' when we have no notes for it). */
  function taxInfo(country) {
    var c = String(country || '').toUpperCase(), all = RULES && RULES.countries || {};
    var t = own(all, c) && c !== '_' ? all[c] : all._ || { name: 'Other country', tax: 'sales tax or VAT', long: 'Sales tax, VAT or GST', threshold: '', ids: ['vat'] };
    var o = clone(t);
    o.code = own(all, c) && c !== '_' ? c : (c || '_');
    o.currency = o.currency || CURRENCY[c] || '';
    o.ids = Array.isArray(o.ids) ? o.ids : (COUNTRY_IDS[c] || ['vat']);
    return o;
  }
  /* The country this browser's language points at (en-IN → IN, de → DE), or ''. */
  function localeCountry() {
    var langs = [];
    try { langs = (global.navigator && (global.navigator.languages || [global.navigator.language])) || []; } catch (e) { langs = []; }
    var BY_LANG = { de: 'DE', fr: 'FR', nl: 'NL', ja: 'JP', zh: 'CN', hi: 'IN', ta: 'IN', te: 'IN', bn: 'IN', mr: 'IN', gu: 'IN', kn: 'IN', ml: 'IN', pt: 'BR', af: 'ZA', ar: 'AE', ga: 'IE' };
    for (var i = 0; i < langs.length; i++) {
      var m = /^([a-z]{2,3})(?:[-_][A-Za-z]{4})?(?:[-_]([A-Za-z]{2}))?/.exec(String(langs[i] || ''));
      if (!m) continue;
      if (m[2]) return m[2].toUpperCase();
      if (BY_LANG[m[1]]) return BY_LANG[m[1]];
    }
    return '';
  }

  /* ---------- The previous document: a few recent snapshots per kind, per profile, on this device ---------- */
  var RECENT = 'le-business-recent', RECENT_N = 5, RECENT_KINDS = 30, RECENT_ITEM = 48000, RECENT_ALL = 400000;
  var recentMem = null;
  function recentLoad() {
    if (recentMem) return recentMem;
    var raw = null, o = null, s = ls();
    try { raw = s ? s.getItem(RECENT) : null; } catch (e) { raw = null; }
    try { o = raw ? parse(raw) : null; } catch (e) { o = null; }
    recentMem = o && typeof o === 'object' && o.by && typeof o.by === 'object' && !Array.isArray(o.by) ? { v: 1, by: o.by } : { v: 1, by: {} };
    return recentMem;
  }
  function recentSave() {
    var r = recentLoad(), s = ls(), text = JSON.stringify(r);
    /* Over the cap: drop the oldest snapshot anywhere until it fits. */
    while (text.length > RECENT_ALL) {
      var oldest = null;
      Object.keys(r.by).forEach(function (pid) { Object.keys(r.by[pid]).forEach(function (k) { var l = r.by[pid][k]; if (l.length) { var e = l[l.length - 1]; if (!oldest || e.t < oldest.e.t) oldest = { pid: pid, k: k, e: e }; } }); });
      if (!oldest) break;
      r.by[oldest.pid][oldest.k].pop();
      if (!r.by[oldest.pid][oldest.k].length) delete r.by[oldest.pid][oldest.k];
      text = JSON.stringify(r);
    }
    if (!s) return false;
    try { s.setItem(RECENT, text); return true; } catch (e) { return false; }
  }
  /* Plain JSON only: strings capped (pictures as data URLs dropped), lists capped, 6 levels deep, no prototype keys. */
  function plain(v, depth) {
    if (v == null) return null;
    if (typeof v === 'string') return /^data:/i.test(v) && v.length > 2000 ? '' : v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 2000);
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v;
    if (depth >= 6 || typeof v !== 'object') return undefined;
    if (Array.isArray(v)) return v.slice(0, 200).map(function (x) { var y = plain(x, depth + 1); return y === undefined ? null : y; });
    var o = {}, n = 0;
    Object.keys(v).forEach(function (k) {
      if (bad(k) || k.length > 60 || n >= 100) return;
      var y = plain(v[k], depth + 1);
      if (y !== undefined) { o[k] = y; n++; }
    });
    return o;
  }
  function kindOk(kind) { return typeof kind === 'string' && /^[a-z0-9][a-z0-9_.-]{0,39}$/i.test(kind) && !bad(kind); }
  /* Keep a snapshot of a document or maker's values (e.g. remember('invoice', { items, client, terms, notes })). → true | false */
  function remember(kind, data) {
    if (!kindOk(kind) || data == null || typeof data !== 'object') return false;
    var d = plain(data, 0);
    if (!d) return false;
    var text = JSON.stringify(d);
    if (text.length > RECENT_ITEM) return false;
    var r = recentLoad(), pid = active();
    if (!own(r.by, pid) || typeof r.by[pid] !== 'object' || Array.isArray(r.by[pid])) r.by[pid] = {};
    var mine = r.by[pid];
    var l = Array.isArray(mine[kind]) ? mine[kind] : [];
    l = l.filter(function (e) { return e && JSON.stringify(e.d) !== text; });
    l.unshift({ t: Date.now(), d: d });
    mine[kind] = l.slice(0, RECENT_N);
    var ks = Object.keys(mine);
    if (ks.length > RECENT_KINDS) {
      ks.sort(function (a, b) { return ((mine[a][0] || {}).t || 0) - ((mine[b][0] || {}).t || 0); });
      ks.slice(0, ks.length - RECENT_KINDS).forEach(function (k) { delete mine[k]; });
    }
    recentSave();
    keepFirst(pid);
    return true;
  }
  /* [data, …] newest first (copies), at most n (default and most 5). */
  function recent(kind, n) {
    if (!kindOk(kind)) return [];
    var r = recentLoad(), mine = own(r.by, active()) ? r.by[active()] : null;
    var l = mine && Array.isArray(mine[kind]) ? mine[kind] : [];
    return l.slice(0, Math.max(1, Math.min(RECENT_N, n || RECENT_N))).map(function (e) { return clone(plain(e && e.d, 0)); }).filter(Boolean);
  }
  function forgetFor(pid, kind) {
    var r = recentLoad();
    if (!own(r.by, pid)) return;
    if (kind) delete r.by[pid][kind]; else delete r.by[pid];
    recentSave();
  }
  function forget(kind) { forgetFor(active(), kindOk(kind) ? kind : ''); return true; }

  /* ---------- The profile switcher chip (styles in le-profile.css) ---------- */
  function css() {
    if (!global.document || document.querySelector('link[href$="le-profile.css"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = root() + 'assets/css/le-profile.css'; document.head.appendChild(l);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function avatarHTML(s, cls) {
    if (s.logo) return '<span class="bp-av ' + (cls || '') + ' has-logo" aria-hidden="true"><img alt="" src="' + esc(s.logo) + '"></span>';
    var bg = s.color || 'hsl(' + s.hue + ' 42% 38%)';
    return '<span class="bp-av ' + (cls || '') + '" aria-hidden="true" style="--bp-av:' + esc(bg) + '">' + (s.initials ? esc(s.initials) : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>') + '</span>';
  }
  function subline(s) {
    var t = s.country && RULES && RULES.countries && RULES.countries[s.country] ? RULES.countries[s.country].name : s.country;
    return [s.kind ? (kinds().filter(function (k) { return k.id === s.kind; })[0] || {}).short || '' : '', t].filter(Boolean).join(' · ') || (s.empty ? 'Not set up yet' : words().title);
  }
  var CHEV = '<svg class="bp-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
  /* Mounts a compact chip (avatar + name) into el; its menu switches profiles, makes a new one or opens the editor.
     opts: { where, compact (no second line), label, noEdit (hide "Edit this profile"), before() (called before a switch) }.
     → { el, update(), destroy() } */
  function mountSwitcher(host, opts) {
    opts = opts || {};
    if (!host || !global.document) return { el: null, update: function () {}, destroy: function () {} };
    css();
    if (!RULES) ready().then(function () { draw(); });
    var wrap = document.createElement('div');
    wrap.className = 'bp-switch' + (opts.compact ? ' is-compact' : '');
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'bp-chip';
    chip.setAttribute('aria-haspopup', 'menu');
    chip.setAttribute('aria-expanded', 'false');
    chip.setAttribute('data-le-help', 'profile-switcher');
    chip.setAttribute('data-le-help-at', 'none');
    wrap.appendChild(chip);
    var menu = null;
    function before() { if (typeof opts.before === 'function') try { opts.before(); } catch (e) {} }
    function draw() {
      var s = summary(read());
      chip.innerHTML = avatarHTML(s) + '<span class="bp-chip-txt"><b>' + esc(s.name || words().title) + '</b>' + (opts.compact ? '' : '<small>' + esc(subline(s)) + '</small>') + '</span>' + CHEV;
      chip.setAttribute('aria-label', (opts.label || words().title) + ': ' + (s.name || 'not set up') + '. Switch or edit');
      chip.title = s.name || words().title;
    }
    function shut(focus) {
      if (!menu) return;
      menu.remove(); menu = null;
      chip.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', keys, true);
      global.removeEventListener('resize', shutNow);
      global.removeEventListener('scroll', shutNow, true);
      if (focus) try { chip.focus({ preventScroll: true }); } catch (e) {}
    }
    function shutNow(e) { if (e && e.type === 'scroll' && menu && menu.contains(e.target)) return; shut(false); }
    function outside(e) { if (menu && !menu.contains(e.target) && !chip.contains(e.target)) shut(false); }
    function items() { return menu ? [].slice.call(menu.querySelectorAll('[role^="menuitem"]')) : []; }
    function keys(e) {
      if (!menu) return;
      var all = items(), i = all.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); (all[(i + 1) % all.length] || all[0]).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (all[(i - 1 + all.length) % all.length] || all[0]).focus(); }
      else if (e.key === 'Home') { e.preventDefault(); all[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); all[all.length - 1].focus(); }
      else if (e.key === 'Tab') shut(false);
    }
    function act(label, help, fn, icon) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'bp-menu-act'; b.setAttribute('role', 'menuitem'); b.setAttribute('data-le-help', help); b.setAttribute('data-le-help-at', 'none');
      b.innerHTML = '<span class="bp-menu-ic" aria-hidden="true">' + icon + '</span><span>' + esc(label) + '</span>';
      b.onclick = function () { shut(false); fn(); };
      return b;
    }
    function openMenu() {
      if (menu) { shut(true); return; }
      menu = document.createElement('div');
      menu.className = 'bp-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', words().profiles);
      var head = document.createElement('div');
      head.className = 'bp-menu-head';
      head.textContent = words().profiles;
      menu.appendChild(head);
      list().forEach(function (s) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'bp-menu-item' + (s.active ? ' is-on' : ''); b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', String(s.active)); b.setAttribute('data-le-help', 'profile-switch-to'); b.setAttribute('data-le-help-at', 'none'); b.setAttribute('data-id', s.id);
        b.innerHTML = avatarHTML(s) + '<span class="bp-menu-txt"><b>' + esc(s.name || 'Untitled business') + '</b><small>' + esc(subline(s)) + '</small></span>' +
          '<svg class="bp-tick" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
        b.onclick = function () { shut(true); before(); use(s.id); };
        menu.appendChild(b);
      });
      var sep = document.createElement('div'); sep.className = 'bp-menu-sep'; sep.setAttribute('role', 'separator'); menu.appendChild(sep);
      var plus = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
      var pen = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>';
      if (load().profiles.length < MAX_PROFILES) menu.appendChild(act('New business profile', 'profile-new', function () { before(); setup({ where: opts.where, fresh: true }).catch(function () {}); }, plus));
      if (!opts.noEdit) menu.appendChild(act('Edit this profile', 'profile-edit', function () { open({ where: opts.where }).catch(function () {}); }, pen));
      document.body.appendChild(menu);
      var r = chip.getBoundingClientRect(), vw = global.innerWidth || 1024, vh = global.innerHeight || 768, mw = Math.min(320, vw - 24);
      menu.style.width = mw + 'px';
      menu.style.left = Math.max(12, Math.min(r.left, vw - mw - 12)) + 'px';
      var below = vh - r.bottom, h = menu.offsetHeight;
      if (below < h + 16 && r.top > below) { menu.style.bottom = (vh - r.top + 6) + 'px'; menu.classList.add('is-up'); } else menu.style.top = (r.bottom + 6) + 'px';
      menu.style.maxHeight = Math.max(160, (menu.classList.contains('is-up') ? r.top : below) - 24) + 'px';
      chip.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', keys, true);
      global.addEventListener('resize', shutNow);
      global.addEventListener('scroll', shutNow, true);
      requestAnimationFrame(function () { if (!menu) return; menu.classList.add('is-on'); var on = menu.querySelector('.bp-menu-item.is-on') || items()[0]; if (on) on.focus({ preventScroll: true }); menu.scrollTop = 0; });
    }
    chip.addEventListener('click', openMenu);
    chip.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' && !menu) { e.preventDefault(); openMenu(); } });
    /* A chip whose host was thrown away (a rebuilt popover) lets go of its listeners on the next change. */
    function changed() { if (seen && !wrap.isConnected) { destroy(); return; } if (wrap.isConnected) seen = true; draw(); }
    function destroy() { shut(false); off1(); off2(); wrap.remove(); }
    var seen = false, off1 = onChange(changed), off2 = onListChange(changed);
    draw();
    host.appendChild(wrap);
    setTimeout(function () { if (wrap.isConnected) seen = true; }, 0);
    return { el: wrap, update: draw, destroy: destroy };
  }

  /* ---------- First run ---------- */
  function asked(where) { try { var a = JSON.parse(global.localStorage.getItem(ASKED) || '{}'); return where ? !!a[where] || !!a.any : !!a.any; } catch (e) { return false; } }
  function markAsked(where) {
    try { var a = JSON.parse(global.localStorage.getItem(ASKED) || '{}') || {}; if (typeof a !== 'object' || Array.isArray(a)) a = {}; a[where || 'any'] = Date.now(); global.localStorage.setItem(ASKED, JSON.stringify(a)); } catch (e) {}
  }
  /* Should we offer to set one up here? Only once, only while the profile is empty. */
  function shouldAsk(where) { return isEmpty() && !asked(where) && !asked('any'); }

  /* ---------- The editor (le-profile-ui.js, loaded on first use) ---------- */
  function root() { var r = (global.document && document.documentElement.getAttribute('data-root')) || '../'; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function ui() {
    if (LE.profileUI) return Promise.resolve(LE.profileUI);
    if (LE.modules && LE.modules.need && LE.modules.has && LE.modules.has('profile-ui')) return LE.modules.need('profile-ui').then(function () { return LE.profileUI; });
    if (!LE.lazy) return Promise.reject(new Error('The profile editor is not available here.'));
    var css = root() + 'assets/css/le-profile.css';
    if (global.document && !document.querySelector('link[href="' + css + '"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; document.head.appendChild(l); }
    return Promise.resolve(LE.lazy(root() + 'assets/js/le-profile-ui.js')).then(function () { return LE.profileUI; });
  }
  /* Opens the editor. opts: { focus: 'tax' | 'payments' | ..., where: 'studio' | 'pdf' | maker id, onClose(profile) }. */
  function open(opts) { return ui().then(function (U) { return U.open(opts || {}); }); }
  /* A small first-run card (opts: { where, host, text }); resolves true when the person chose to set one up. */
  function prompt(opts) { return ui().then(function (U) { return U.prompt(opts || {}); }); }
  /* The question flow (le-profile-setup.js, which uses the editor's picture reader). → Promise<profile | null> */
  function setup(opts) {
    return Promise.all([ui(), ready()]).then(function (r) {
      var U = r[0];
      if (LE.profileSetup) return LE.profileSetup;
      var src = root() + 'assets/js/le-profile-setup.js';
      if (LE.lazy) return Promise.resolve(LE.lazy(src)).then(function () { return LE.profileSetup; });
      return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = function () { res(LE.profileSetup); }; s.onerror = function () { rej(new Error('The setup did not download.')); }; document.head.appendChild(s); });
    }).then(function (S) { if (!S) throw new Error('The setup is not available here.'); return S.open(opts || {}); });
  }

  /* ---------- Segment: "business" (the default) or "school" (teachers, classes, certificates) ----------
     A school segment swaps the words ("Your school details", "School or class name", "Teacher name and signature") and
     leaves out the tax pitch. It comes from, in this order: an explicit argument, ?for=school (or teacher/education) in the
     page address, a remembered choice (localStorage le-profile-segment), else business. ?for=business forgets it.
     LE.profile.segmentForMaker(kindOrDef) answers "school" for certificate, worksheet and classroom makers. */
  var SEG_KEY = 'le-profile-segment', SCHOOL_RE = /(^|[^a-z])(school|teacher|teachers|education|classroom|class|worksheet|certificate|certificates|diploma|lesson|student)([^a-z]|$)/;
  function normSegment(v) {
    v = String(v == null ? '' : v).toLowerCase();
    return v === 'business' ? 'business' : SCHOOL_RE.test(v) ? 'school' : '';
  }
  function segmentFromUrl() {
    try {
      var m = /[?&]for=([^&#]*)/.exec(global.location && global.location.search || '');
      return m ? normSegment(decodeURIComponent(m[1])) : '';
    } catch (e) { return ''; }
  }
  function setSegment(s) {
    s = normSegment(s) === 'school' ? 'school' : 'business';
    try { if (s === 'school') global.localStorage.setItem(SEG_KEY, 'school'); else global.localStorage.removeItem(SEG_KEY); } catch (e) {}
    return s;
  }
  function segment(explicit) {
    var e = normSegment(explicit);
    if (e) return e;
    var u = segmentFromUrl();
    if (u) { setSegment(u); return u; }
    try { if (global.localStorage.getItem(SEG_KEY) === 'school') return 'school'; } catch (e2) {}
    return 'business';
  }
  function segmentForMaker(x) {
    var id = typeof x === 'string' ? x : x && (x.kind || x.id || x.slug) ? String(x.kind || x.id || x.slug) : '';
    return normSegment(id) === 'school' ? 'school' : 'business';
  }
  var WORDS = {
    business: { segment: 'business', title: 'Business profile', profiles: 'Business profiles', nameLabel: 'Business name', namePlaceholder: 'Harbour Bakery', person: 'Your name', signature: 'Signature', signatureLabel: 'Signature or stamp', setupTitle: 'Last thing: your business', setupLine: 'This goes on everything you make. Add the address, tax numbers and bank details later in the full profile.', aria: 'Set up your business profile', tax: true },
    school: { segment: 'school', title: 'Your school details', profiles: 'School details', nameLabel: 'School or class name', namePlaceholder: 'Oak Lane Primary, Class 4B', person: 'Teacher name', signature: 'Teacher name and signature', signatureLabel: 'Teacher signature', setupTitle: 'Last thing: your school or class', setupLine: 'This goes on the certificates, notes and worksheets you make. You can change it any time.', aria: 'Set up your school details', tax: false }
  };
  function words(explicit) { return WORDS[segment(explicit)]; }

  LE.profile = {
    __real: true, KEY: KEY, STORE: STORE, FORMAT: FORMAT, FIELDS: Object.keys(TEXT), IDS: IDS.slice(), SOCIAL: SOCIAL.slice(), ID_LABELS: ID_LABELS, COUNTRY_IDS: COUNTRY_IDS,
    KINDS: KINDS.slice(), MAKES: MAKES.slice(), MAX_PROFILES: MAX_PROFILES,
    get: get, set: set, clear: clear, onChange: onChange, onListChange: onListChange, sanitize: sanitize, blank: blank,
    list: list, active: active, use: use, create: create, remove: remove, duplicate: duplicate, byId: byId, avatar: avatar,
    exportAll: exportAll, downloadAll: downloadAll,
    ready: ready, rules: rules, needs: needs,
    hasRule: function (k) { return !!(RULES && (own(RULES.fields, k) || (RULES.aliases && own(RULES.aliases, k) && own(RULES.fields, RULES.aliases[k])))); }, kinds: kinds, kindLabel: kindLabel, taxInfo: taxInfo, localeCountry: localeCountry, setup: setup,
    remember: remember, recent: recent, forget: forget, mountSwitcher: mountSwitcher, avatarHTML: function (p) { return avatarHTML(summary(p || read())); },
    _reset: function () { db = null; recentMem = null; },
    filled: filled, isEmpty: isEmpty, addressLines: addressLines, oneLine: oneLine, taxLine: taxLine, siteText: siteText, toSeller: toSeller,
    checkId: checkId, idHint: idHint, ibanOk: ibanOk, bicOk: bicOk, upiOk: upiOk, emailOk: emailOk, problems: problems,
    toJSON: toJSON, fromJSON: fromJSON, importJSON: importJSON, download: download, fromDocuments: fromDocuments,
    forMaker: forMaker, mapsMaker: mapsMaker, isBusinessMaker: isBusinessMaker, prefill: prefill, logoCanvas: logoCanvas, logoFile: logoFile,
    shouldAsk: shouldAsk, markAsked: markAsked, open: open, prompt: prompt,
    segment: segment, setSegment: setSegment, segmentForMaker: segmentForMaker, words: words
  };
  segment();   /* remembers ?for=school the moment this file loads, before the page address is tidied */
  ready();
  if (typeof module !== 'undefined' && module.exports) module.exports = LE.profile;
})(typeof window !== 'undefined' ? window : this);

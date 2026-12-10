/* JustEdit: "Open in my studio" hand-over between justedit.io and agents.justedit.io, both ways.
   Deferred studio module 'handover' (le-studio-lazy.js: cmd handoverSend, ?handover=1).

   Transport (user click only): the sender opens the other studio with window.open(peer + '/studio/?handover=1').
   The opened page posts { type: 'le-handover-ready', v: 1, nonce } to its opener, with the exact peer origin as
   targetOrigin. The sender answers once, to that window and origin, with
   { type: 'le-handover', v: 1, nonce, from: { id, name }, design, assets: [{ sha256, mime, blob }] } (structured clone).
   A second click re-uses the open window: { type: 'le-handover-request' } asks it for a fresh nonce. Every nonce is
   random, single use and lives 60 s; an old message (old nonce) is always refused. No link token, la/ln/lo, loopback
   address or permission ever travels: only the design JSON and its pictures.

   Receiving side: LE.handover.verify(msg, { origin }) is the security check (no storage, no network):
   format version, schema/design-1.json walk (unknown keys dropped and reported, numbers clamped), size caps, assets by
   MIME allow-list + magic bytes + decode test + recomputed SHA-256 matched to the design's content-hashed refs, remote
   srcs kept but flagged (never fetched), links limited to https:, mailto:, #page-, SVG checked, control and bidi
   override characters stripped, effects checked by the effect catalogue (LE.design.parse -> LE.fx.design).
   The person sees what came in and what was removed, and from which origin, then Import / Cancel. Cancel stores
   nothing. A repeat send from the same origin and source design offers "Update my copy" (previous version kept in the
   version history) or "Save as new copy". docs/HANDOVER-AGENTS.md. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.handover) return;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};

  var MAIN = ['https://justedit.io', 'https://www.justedit.io'];
  var AGENTS = 'https://agents.justedit.io';
  var CAPS = {
    json: 12 * 1024 * 1024, pages: 50, layersPerPage: 600, layers: 3000, string: 8000, outline: 600000, keys: 200000,
    assets: 400, assetBytes: 80 * 1024 * 1024, totalBytes: 200 * 1024 * 1024, windowMs: 60000, depth: 40
  };
  var MIME = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg',
    'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'ttf', 'font/otf': 'otf'
  };
  var HEX64 = /^[a-f0-9]{64}$/;
  /* C0/C1 controls except tab and newline, and the bidi embedding/override/isolate characters. */
  var BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩‎‏؜]/g;
  var SVG_BAD = /<\s*(?:script|foreignobject|iframe|embed|object|handler|listener)\b|[\s/"']on[a-z]+\s*=|&#|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|<!ENTITY|<!DOCTYPE|@import|url\(\s*['"]?\s*(?!#)[^\s'")]|(?:xlink:)?href\s*=\s*['"]?\s*(?!#)[^'"\s>]/i;
  var LINK_OK = /^(?:https:\/\/[^\s<>"'`\\]+|mailto:[^\s<>"'`\\]+|#page-[A-Za-z0-9_:.-]{1,48})$/i;

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function plain(s, n) { return String(s == null ? '' : s).replace(BAD_CHARS, '').slice(0, n || 120); }

  /* ---------- Who am I, who is the peer ---------- */
  /* Production: fixed by origin. Loopback (tests only): window.LE_HANDOVER_PEERS = { role, peer }. Anywhere else: off. */
  function config() {
    var o = location.origin, loop = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
    if (loop && isObj(window.LE_HANDOVER_PEERS) && typeof window.LE_HANDOVER_PEERS.peer === 'string') {
      var t = window.LE_HANDOVER_PEERS;
      return { role: t.role === 'agents' ? 'agents' : 'main', peers: [String(t.peer)], open: String(t.peer), test: true };
    }
    if (MAIN.indexOf(o) >= 0) return { role: 'main', peers: [AGENTS], open: AGENTS };
    if (o === AGENTS) return { role: 'agents', peers: MAIN.slice(), open: MAIN[0] };
    return null;
  }

  /* ---------- Schema walk (schema/design-1.json) ---------- */
  var SCHEMA = null, schemaP = null;
  function loadSchema() {
    if (SCHEMA) return Promise.resolve(SCHEMA);
    if (!schemaP) {
      var url = new URL('../../schema/design-1.json', (document.currentScript && document.currentScript.src) || SCRIPT || location.href).href;
      schemaP = fetch(url, { credentials: 'same-origin', referrerPolicy: 'no-referrer' }).then(function (r) {
        if (!r.ok) throw new Error('schema ' + r.status);
        return r.json();
      }).then(function (j) { SCHEMA = j; return j; }, function (e) { schemaP = null; throw e; });
    }
    return schemaP;
  }
  var SCRIPT = document.currentScript && document.currentScript.src;
  function deref(s) {
    var n = 0;
    while (s && s.$ref && n++ < 20) { var k = String(s.$ref).replace('#/$defs/', ''); s = SCHEMA.$defs[k]; }
    return s || {};
  }
  function typeOk(v, t) {
    if (Array.isArray(t)) return t.some(function (x) { return typeOk(v, x); });
    switch (t) {
      case 'object': return isObj(v);
      case 'array': return Array.isArray(v);
      case 'string': return typeof v === 'string';
      case 'number': return typeof v === 'number' && isFinite(v);
      case 'integer': return typeof v === 'number' && Math.floor(v) === v;
      case 'boolean': return typeof v === 'boolean';
      case 'null': return v === null;
    }
    return true;
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function reOf(p) { try { return new RegExp(p, 'u'); } catch (e) { try { return new RegExp(p); } catch (e2) { return null; } } }
  /* Strict check (no changes). loose: unknown keys and numeric ranges do not fail (picks a oneOf branch to clean with). */
  function matches(v, s, loose, d) {
    s = deref(s); d = d || 0;
    if (d > CAPS.depth) return false;
    if (s.type && !typeOk(v, s.type)) return false;
    if (s.const !== undefined && !same(v, s.const)) return false;
    if (s.enum && !s.enum.some(function (e) { return same(e, v); })) return false;
    if (typeof v === 'string') {
      if (s.maxLength != null && v.length > s.maxLength && !loose) return false;
      if (s.minLength != null && v.length < s.minLength) return false;
      if (s.pattern) { var re = reOf(s.pattern); if (re && !re.test(v)) return false; }
    }
    if (typeof v === 'number' && !loose) {
      if (s.minimum != null && v < s.minimum) return false;
      if (s.maximum != null && v > s.maximum) return false;
    }
    if (s.not && matches(v, s.not, false, d + 1)) return false;
    if (s.allOf && !s.allOf.every(function (x) { return matches(v, x, loose, d + 1); })) return false;
    if (s.anyOf && !s.anyOf.some(function (x) { return matches(v, x, loose, d + 1); })) return false;
    if (s.oneOf && !s.oneOf.some(function (x) { return matches(v, x, loose, d + 1); })) return false;
    if (s.if) { var hit = matches(v, s.if, false, d + 1); if (hit && s.then && !matches(v, s.then, loose, d + 1)) return false; if (!hit && s.else && !matches(v, s.else, loose, d + 1)) return false; }
    if (isObj(v)) {
      if (s.required && !s.required.every(function (k) { return Object.prototype.hasOwnProperty.call(v, k); })) return false;
      var props = s.properties || {};
      var ks = Object.keys(v);
      for (var i = 0; i < ks.length; i++) {
        var k = ks[i];
        if (props[k]) { if (!matches(v[k], props[k], loose, d + 1)) return false; }
        else if (s.additionalProperties === false && !loose) return false;
        else if (isObj(s.additionalProperties) && !matches(v[k], s.additionalProperties, loose, d + 1)) return false;
      }
    }
    if (Array.isArray(v)) {
      if (s.maxItems != null && v.length > s.maxItems && !loose) return false;
      if (s.minItems != null && v.length < s.minItems) return false;
      if (s.items) for (var j = 0; j < v.length; j++) if (!matches(v[j], s.items, loose, d + 1)) return false;
    }
    return true;
  }
  /* All parts that apply to v: the schema itself, its allOf members and the then/else of each if. */
  function parts(v, s, d) {
    s = deref(s); var out = [s];
    (s.allOf || []).forEach(function (x) { parts(v, x, d + 1).forEach(function (y) { out.push(y); }); });
    if (s.if) { var b = matches(v, s.if, false, d + 1) ? s.then : s.else; if (b) parts(v, b, d + 1).forEach(function (y) { out.push(y); }); }
    return out;
  }
  var DROP = {};
  /* Cleans v against s: returns the cleaned value or DROP. R collects what was removed or changed. */
  function clean(v, s, path, R, d) {
    s = deref(s); d = d || 0;
    if (d > CAPS.depth) { R.removed.push({ path: path, why: 'nested too deeply' }); return DROP; }
    if (typeof v === 'string') {
      var t = v.replace(BAD_CHARS, '');
      if (t !== v) { R.stripped += v.length - t.length; v = t; }
    }
    var alts = s.oneOf || s.anyOf;
    if (alts) {
      var pick = null;
      for (var i = 0; i < alts.length && !pick; i++) if (matches(v, alts[i], true, d + 1)) pick = alts[i];
      if (!pick) { R.removed.push({ path: path, why: 'not an allowed value' }); return DROP; }
      var base = Object.assign({}, s); delete base.oneOf; delete base.anyOf;
      var first = clean(v, base, path, R, d + 1);
      if (first === DROP) return DROP;
      return clean(first, pick, path, R, d + 1);
    }
    var ps = parts(v, s, d);
    for (var q = 0; q < ps.length; q++) {
      var p = ps[q];
      if (p.type && !typeOk(v, p.type)) { R.removed.push({ path: path, why: 'wrong type' }); return DROP; }
      if (p.const !== undefined && !same(v, p.const)) { R.removed.push({ path: path, why: 'not an allowed value' }); return DROP; }
      if (p.enum && !p.enum.some(function (e) { return same(e, v); })) { R.removed.push({ path: path, why: 'not an allowed value' }); return DROP; }
      if (p.not && matches(v, p.not, false, d + 1)) { R.removed.push({ path: path, why: 'not allowed' }); return DROP; }
      if ((p.oneOf || p.anyOf) && p !== s) { var c2 = clean(v, { oneOf: p.oneOf || p.anyOf }, path, R, d + 1); if (c2 === DROP) return DROP; v = c2; }
    }
    if (typeof v === 'string') {
      for (q = 0; q < ps.length; q++) {
        if (ps[q].maxLength != null && v.length > ps[q].maxLength) { R.changed.push({ path: path, why: 'text shortened to ' + ps[q].maxLength + ' characters' }); v = v.slice(0, ps[q].maxLength); }
        if (ps[q].pattern) { var re = reOf(ps[q].pattern); if (re && !re.test(v)) { R.removed.push({ path: path, why: 'not in the allowed form' }); return DROP; } }
      }
      var most = /\/params\/d$/.test(path) ? CAPS.outline : CAPS.string;   /* a vector shape's outline: path letters and numbers only (schema), cut short it would be another shape */
      if (v.length > most) { R.changed.push({ path: path, why: 'text shortened' }); v = v.slice(0, most); }
      return v;
    }
    if (typeof v === 'number') {
      if (!isFinite(v)) { R.removed.push({ path: path, why: 'not a number' }); return DROP; }
      for (q = 0; q < ps.length; q++) {
        if (ps[q].minimum != null && v < ps[q].minimum) { R.changed.push({ path: path, why: 'raised to ' + ps[q].minimum }); v = ps[q].minimum; }
        if (ps[q].maximum != null && v > ps[q].maximum) { R.changed.push({ path: path, why: 'lowered to ' + ps[q].maximum }); v = ps[q].maximum; }
      }
      return v;
    }
    if (Array.isArray(v)) {
      var items = null, prefix = null, maxI = null;
      ps.forEach(function (x) { if (x.items) items = x.items; if (x.prefixItems) prefix = x.prefixItems; if (x.maxItems != null) maxI = x.maxItems; });
      if (maxI != null && v.length > maxI) { R.changed.push({ path: path, why: 'list cut to ' + maxI }); v = v.slice(0, maxI); }
      var outA = [];
      v.forEach(function (x, i2) {
        var sch = prefix && prefix[i2] ? prefix[i2] : items;
        var c = sch ? clean(x, sch, path + '/' + i2, R, d + 1) : free(x, path + '/' + i2, R, d + 1);
        if (c !== DROP) outA.push(c);
      });
      return outA;
    }
    if (isObj(v)) {
      var props = {}, extra, any = false, closed = false, names = null;
      ps.forEach(function (x) {
        if (x.properties) { any = true; Object.keys(x.properties).forEach(function (k) { (props[k] = props[k] || []).push(x.properties[k]); }); }
        if (x.additionalProperties === false) closed = true;
        else if (isObj(x.additionalProperties)) extra = x.additionalProperties;
        if (x.propertyNames) names = x.propertyNames;
      });
      var outO = {};
      Object.keys(v).forEach(function (k) {
        var kp = path + '/' + k;
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') { R.unknown.push(kp); return; }
        var c;
        if (props[k]) {
          c = v[k];
          for (var z = 0; z < props[k].length && c !== DROP; z++) c = clean(c, props[k][z], kp, R, d + 1);
        } else if (extra && (!names || matches(k, names))) c = clean(v[k], extra, kp, R, d + 1);
        else if (closed || any || extra) { R.unknown.push(kp); return; }
        else c = free(v[k], kp, R, d + 1);
        if (c !== DROP) outO[k] = c;
      });
      for (q = 0; q < ps.length; q++) {
        var miss = (ps[q].required || []).filter(function (k) { return !Object.prototype.hasOwnProperty.call(outO, k); });
        if (miss.length) { R.removed.push({ path: path, why: 'missing ' + miss.join(', ') }); return DROP; }
      }
      return outO;
    }
    return v;
  }
  /* A part the schema leaves open (effect parameters): only strings are cleaned; the effect catalogue checks the rest. */
  function free(v, path, R, d) {
    if (d > CAPS.depth) { R.removed.push({ path: path, why: 'nested too deeply' }); return DROP; }
    if (typeof v === 'string') { var t = v.replace(BAD_CHARS, ''); if (t !== v) R.stripped += v.length - t.length; return t.slice(0, CAPS.string); }
    if (typeof v === 'number') return isFinite(v) ? v : DROP;
    if (Array.isArray(v)) return v.map(function (x, i) { return free(x, path + '/' + i, R, d + 1); }).filter(function (x) { return x !== DROP; });
    if (isObj(v)) { var o = {}; Object.keys(v).forEach(function (k) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') return; var c = free(v[k], path + '/' + k, R, d + 1); if (c !== DROP) o[k] = c; }); return o; }
    return v === null || typeof v === 'boolean' ? v : DROP;
  }

  /* ---------- Assets ---------- */
  function sniff(u8) {
    function at(i, s) { for (var j = 0; j < s.length; j++) if (u8[i + j] !== s.charCodeAt(j)) return false; return true; }
    if (u8.length >= 8 && u8[0] === 0x89 && at(1, 'PNG') && u8[4] === 0x0D && u8[5] === 0x0A) return 'image/png';
    if (u8.length >= 3 && u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF) return 'image/jpeg';
    if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'image/gif';
    if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
    if (at(4, 'ftypavif') || at(4, 'ftypavis')) return 'image/avif';
    if (at(0, 'wOF2')) return 'font/woff2';
    if (at(0, 'wOFF')) return 'font/woff';
    if (at(0, 'OTTO')) return 'font/otf';
    if ((u8[0] === 0 && u8[1] === 1 && u8[2] === 0 && u8[3] === 0) || at(0, 'true')) return 'font/ttf';
    var head = ''; for (var i = 0; i < Math.min(u8.length, 1024); i++) head += String.fromCharCode(u8[i]);
    if (/^\s*(?:﻿)?(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head.replace(/^\xEF\xBB\xBF/, ''))) return 'image/svg+xml';
    return null;
  }
  function hexOf(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
  function sha256(buf) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) return crypto.subtle.digest('SHA-256', buf).then(hexOf);
    if (LE.project && LE.project.hash) return LE.project.hash(buf);
    return Promise.reject(new Error('This browser cannot check files (no secure context).'));
  }
  function decodes(blob, mime) {
    if (/^font\//.test(mime)) {
      if (typeof FontFace !== 'function') return Promise.resolve(false);
      return blob.arrayBuffer().then(function (b) { return new FontFace('le-handover-check', b).load(); }).then(function () { return true; }, function () { return false; });
    }
    if (mime === 'image/svg+xml') return Promise.resolve(true);
    if (typeof createImageBitmap !== 'function') return Promise.resolve(false);
    return createImageBitmap(blob).then(function (bm) { var ok = bm.width > 0 && bm.height > 0; if (bm.close) bm.close(); return ok; }, function () { return false; });
  }
  function svgSafe(text) {
    if (LE.project && LE.project.sanitizeSvg) { var san = ''; try { san = LE.project.sanitizeSvg(text); } catch (e) { return false; } if (!san || !/<svg/i.test(san)) return false; }
    return !SVG_BAD.test(text) && !/<\s*style\b[^>]*>[\s\S]*?(?:url\(|@import|expression\()/i.test(text); }
  function checkAsset(a, i, R) {
    var where = 'asset ' + (i + 1);
    if (!isObj(a)) { R.rejected.push({ asset: where, why: 'not a file' }); return Promise.resolve(null); }
    var sha = typeof a.sha256 === 'string' ? a.sha256.toLowerCase() : '';
    if (!HEX64.test(sha)) { R.rejected.push({ asset: where, why: 'no content hash' }); return Promise.resolve(null); }
    var blob = a.blob;
    if (!(blob instanceof Blob)) { R.rejected.push({ asset: sha.slice(0, 12), why: 'not a file' }); return Promise.resolve(null); }
    if (blob.size > CAPS.assetBytes) { R.rejected.push({ asset: sha.slice(0, 12), why: 'larger than ' + Math.round(CAPS.assetBytes / 1048576) + ' MB' }); return Promise.resolve(null); }
    var said = String(a.mime || blob.type || '').toLowerCase();
    if (!MIME[said]) { R.rejected.push({ asset: sha.slice(0, 12), why: 'file type not allowed (' + plain(said, 40) + ')' }); return Promise.resolve(null); }
    return blob.arrayBuffer().then(function (buf) {
      var real = sniff(new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096)));
      if (!real || real !== said) { R.rejected.push({ asset: sha.slice(0, 12), why: 'content is not ' + said }); return null; }
      return sha256(buf).then(function (got) {
        if (got !== sha) { R.rejected.push({ asset: sha.slice(0, 12), why: 'content hash does not match' }); return null; }
        if (real === 'image/svg+xml') {
          var text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
          if (!svgSafe(text)) { R.rejected.push({ asset: sha.slice(0, 12), why: 'SVG with scripts, event handlers, foreignObject or outside references' }); return null; }
        }
        var clean = new Blob([buf], { type: real });
        return decodes(clean, real).then(function (ok) {
          if (!ok) { R.rejected.push({ asset: sha.slice(0, 12), why: 'could not be decoded' }); return null; }
          return { sha256: sha, mime: real, blob: clean, bytes: buf.byteLength };
        });
      });
    }, function () { R.rejected.push({ asset: sha.slice(0, 12), why: 'could not be read' }); return null; });
  }

  /* ---------- Design-level rules beyond the schema ---------- */
  function walkLayers(doc, fn) {
    (doc.pages || []).forEach(function (p, pi) {
      (p.layers || []).forEach(function (l, li) { fn(l, '/pages/' + pi + '/layers/' + li, p, pi, li); });
    });
  }
  function rules(doc, have, R) {
    var used = {};
    /* Every 64-hex string anywhere is a content-hashed asset reference: it must be one of the verified files. */
    (function walk(o, path) {
      if (Array.isArray(o)) { for (var i = o.length - 1; i >= 0; i--) { if (typeof o[i] === 'string' && HEX64.test(o[i]) && !have[o[i]]) { R.removed.push({ path: path + '/' + i, why: 'picture not sent or not verified' }); o.splice(i, 1); } else walk(o[i], path + '/' + i); } return; }
      if (!isObj(o)) return;
      Object.keys(o).forEach(function (k) {
        var v = o[k], kp = path + '/' + k;
        if (typeof v === 'string' && HEX64.test(v)) { if (have[v]) used[v] = 1; else { delete o[k]; R.removed.push({ path: kp, why: 'picture not sent or not verified' }); } return; }
        if (typeof v === 'string' && (k === 'src' || k === 'asset')) {
          if (/^https:\/\//i.test(v)) { R.flagged.push({ path: kp, why: 'remote picture, not loaded: ' + plain(v.replace(/^https:\/\/([^/?#]+).*$/i, '$1'), 80) }); return; }
          delete o[k]; R.removed.push({ path: kp, why: /^data:/i.test(v) ? 'embedded data (pictures travel as checked files)' : /^[a-z][a-z0-9+.-]*:/i.test(v) ? 'address type not allowed' : 'file path from the other computer' });
          return;
        }
        walk(v, kp);
      });
    })(doc, '');
    walkLayers(doc, function (l, path) {
      if (l.link != null) {
        var u = typeof l.link === 'string' ? l.link : isObj(l.link) ? l.link.url : null;
        if (typeof u !== 'string' || !LINK_OK.test(u)) { delete l.link; R.removed.push({ path: path + '/link', why: 'link not allowed (only https:, mailto: and #page-)' }); }
      }
      if (typeof l.svg === 'string' && !svgSafe(l.svg)) { delete l.svg; R.removed.push({ path: path + '/svg', why: 'SVG with scripts, event handlers, foreignObject or outside references' }); }
    });
    /* Layers left empty by the rules (an svg layer without markup) go; the parser would refuse them. */
    (doc.pages || []).forEach(function (p, pi) {
      p.layers = (p.layers || []).filter(function (l, li) {
        if (l.type === 'svg' && l.svg == null && !l.icon && !l.gen && !l.qr) { R.removed.push({ path: '/pages/' + pi + '/layers/' + li, why: 'layer emptied by the checks' }); return false; }
        return true;
      });
    });
    return used;
  }

  /* ---------- verify ---------- */
  function fail(R, msg) { R.ok = false; R.errors.push(msg); return R; }
  function verify(msg, o) {
    o = o || {};
    var R = { ok: true, errors: [], origin: o.origin || '', unknown: [], removed: [], changed: [], flagged: [], rejected: [], stripped: 0, notes: [], assets: [], design: null, project: null, files: {}, from: null };
    if (!isObj(msg)) return Promise.resolve(fail(R, 'Not a hand-over message.'));
    if (msg.type !== 'le-handover' || msg.v !== 1) return Promise.resolve(fail(R, 'This studio could not read the design, likely because the other studio is an older or newer version. Refresh both tabs and send again.'));
    var from = isObj(msg.from) ? msg.from : {};
    R.from = { id: typeof from.id === 'string' && /^[\w:.-]{1,80}$/.test(from.id) ? from.id : '', name: plain(from.name, 160) };
    var design = msg.design, text;
    try { text = JSON.stringify(design); } catch (e) { return Promise.resolve(fail(R, 'The design could not be read.')); }
    if (!text || !isObj(design)) return Promise.resolve(fail(R, 'No design in the message.'));
    if (text.length > CAPS.json) return Promise.resolve(fail(R, 'The design is larger than ' + Math.round(CAPS.json / 1048576) + ' MB.'));
    if (!LE.files.is(design, 'design') || design.version !== 1) return Promise.resolve(fail(R, 'Not a JustEdit design, version 1.'));
    if (!Array.isArray(design.pages) || !design.pages.length || design.pages.length > CAPS.pages) return Promise.resolve(fail(R, 'A design has 1 to ' + CAPS.pages + ' pages.'));
    var total = 0, tooMany = false;
    design.pages.forEach(function (p) { var n = isObj(p) && Array.isArray(p.layers) ? p.layers.length : 0; total += n; if (n > CAPS.layersPerPage) tooMany = true; });
    if (tooMany || total > CAPS.layers) return Promise.resolve(fail(R, 'Too many layers (at most ' + CAPS.layersPerPage + ' a page).'));
    var list = msg.assets == null ? [] : msg.assets;
    if (!Array.isArray(list)) return Promise.resolve(fail(R, 'The pictures could not be read.'));
    if (list.length > CAPS.assets) return Promise.resolve(fail(R, 'More than ' + CAPS.assets + ' pictures.'));
    var bytes = 0;
    list.forEach(function (a) { bytes += a && a.blob instanceof Blob ? a.blob.size : 0; });
    if (bytes > CAPS.totalBytes) return Promise.resolve(fail(R, 'The pictures add up to more than ' + Math.round(CAPS.totalBytes / 1048576) + ' MB.'));
    return loadSchema().then(function () {
      var cleaned = clean(JSON.parse(text), SCHEMA, '', R, 0);
      if (cleaned === DROP || !isObj(cleaned) || !Array.isArray(cleaned.pages) || !cleaned.pages.length) return fail(R, 'The design does not follow the design format.');
      var seen = {};
      return Promise.all(list.map(function (a, i) {
        var s = isObj(a) && typeof a.sha256 === 'string' ? a.sha256.toLowerCase() : '';
        if (s && seen[s]) return null;
        seen[s] = 1;
        return checkAsset(a, i, R);
      })).then(function (got) {
        var have = {};
        got.forEach(function (g) { if (g) have[g.sha256] = g; });
        var used = rules(cleaned, have, R);
        Object.keys(have).forEach(function (s) {
          if (used[s]) R.assets.push(have[s]);
          else R.removed.push({ path: 'asset ' + s.slice(0, 12), why: /^font\//.test(have[s].mime) ? 'font not used by the design' : 'not used by the design' });
        });
        R.design = cleaned;
        return toProject(R);
      });
    }, function () { return fail(R, 'The design format could not be loaded to check this design. Try again when online.'); });
  }
  /* Through the studio's own reader (LE.design.parse: LE.project.validate, effect catalogue), with the verified files
     handed in as relative paths. Nothing is stored. */
  function toProject(R) {
    if (!LE.design || !LE.design.parse) return R;
    var doc = JSON.parse(JSON.stringify(R.design));
    var byPath = {};
    R.assets.forEach(function (a) { byPath['handover/' + a.sha256 + '.' + MIME[a.mime]] = a.blob; });
    (function walk(o) {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!isObj(o)) return;
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (typeof v === 'string' && HEX64.test(v)) { var a = R.assets.filter(function (x) { return x.sha256 === v; })[0]; if (a && /^image\/(?!svg)/.test(a.mime)) o[k] = 'handover/' + v + '.' + MIME[a.mime]; }
        else walk(v);
      });
    })(doc);
    return LE.design.parse(doc, { resolve: function (rel) { return byPath[rel] || null; } }).then(function (res) {
      (res.warnings || []).forEach(function (w) { if (w && w.kind !== 'default-size') R.notes.push({ path: w.path || '', why: plain(w.message, 200) }); });
      if (!res.ok) { (res.errors || []).slice(0, 5).forEach(function (e) { R.errors.push(plain(e.path, 80) + ': ' + plain(e.message, 200)); }); R.ok = false; return R; }
      R.project = res.project; R.files = res.assets || {};
      (res.remote || []).forEach(function (r) { R.flagged.push({ path: 'remote', why: 'remote picture from ' + plain(r.host, 80) + ' was not loaded' }); });
      return R;
    });
  }

  /* ---------- Changes between two versions of a design (by layer id) ---------- */
  function changes(oldP, newP) {
    function idx(p) { var m = {}; (p && p.pages || []).forEach(function (pg, pi) { (pg.layers || []).forEach(function (l) { m[pi + ':' + l.id] = JSON.stringify(l); }); }); return m; }
    var a = idx(oldP), b = idx(newP), c = { pagesAdded: 0, pagesRemoved: 0, added: 0, removed: 0, edited: 0 };
    var na = (oldP && oldP.pages || []).length, nb = (newP && newP.pages || []).length;
    if (nb > na) c.pagesAdded = nb - na; else c.pagesRemoved = na - nb;
    Object.keys(b).forEach(function (k) { if (!(k in a)) c.added++; else if (a[k] !== b[k]) c.edited++; });
    Object.keys(a).forEach(function (k) { if (!(k in b)) c.removed++; });
    return c;
  }

  /* ---------- Pairing memory: sender origin + source design id -> local copy id ---------- */
  var PAIR_KEY = 'le-handover-pairs';
  var pairMem = {};
  function pairs() { try { var j = JSON.parse(localStorage.getItem(PAIR_KEY) || '{}'); return isObj(j) ? j : {}; } catch (e) { return pairMem; } }
  function pairSet(key, id) { var p = pairs(); p[key] = id; pairMem = p; try { localStorage.setItem(PAIR_KEY, JSON.stringify(p)); } catch (e) { /* memory only */ } }
  function pairOf(origin, srcId) {
    if (!srcId) return Promise.resolve(null);
    var id = pairs()[origin + '|' + srcId];
    if (!id || !LE.project) return Promise.resolve(null);
    return LE.project.open(id).then(function (d) { return d; }, function () { return null; });
  }

  /* ---------- Log (tests and the console read it; never holds design data) ---------- */
  var LOG = [];
  function note(kind, why, extra) { var e = Object.assign({ at: Date.now(), kind: kind, why: why }, extra || {}); LOG.push(e); if (LOG.length > 100) LOG.shift(); return e; }

  /* ---------- Sheet ---------- */
  var CSS_ON = false;
  function css() {
    if (CSS_ON) return; CSS_ON = true;
    var s = document.createElement('style');
    s.textContent = '.leho-back{position:fixed;inset:0;background:rgba(10,8,16,.5);display:flex;align-items:center;justify-content:center;z-index:2147483000;padding:16px}' +
      '.leho{background:var(--surface,#fff);color:var(--ink,#17131f);border-radius:14px;max-width:520px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.3);font:14px/1.45 system-ui,sans-serif}' +
      '.leho h2{margin:0 0 6px;font-size:18px}.leho p{margin:6px 0}.leho ul{margin:4px 0 10px;padding-left:18px;max-height:160px;overflow:auto}.leho li{word-break:break-word}' +
      '.leho .leho-from{font-family:ui-monospace,monospace;font-size:13px}.leho-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:14px}' +
      '.leho-acts button{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer}' +
      '.leho-acts button.leho-main{background:var(--primary,#4b2bd6);border-color:transparent;color:#fff}' +
      '.leho label{display:flex;gap:8px;align-items:flex-start;margin:6px 0}';
    document.head.appendChild(s);
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function listOf(title, rows) {
    var f = document.createDocumentFragment();
    if (!rows.length) return f;
    f.appendChild(el('p', null, title + ' (' + rows.length + ')'));
    var ul = el('ul');
    rows.slice(0, 40).forEach(function (r) { ul.appendChild(el('li', null, typeof r === 'string' ? r : (r.path ? r.path + ': ' : r.asset ? r.asset + ': ' : '') + r.why)); });
    if (rows.length > 40) ul.appendChild(el('li', null, '… and ' + (rows.length - 40) + ' more'));
    f.appendChild(ul);
    return f;
  }
  function fromLine(origin) {
    var host = String(origin || '').replace(/^https?:\/\//, '');
    var who = /^agents\./i.test(host) ? 'your agent studio' : /^(?:www\.)?(?:justedit\.io|justedit\.net)$/i.test(host) ? 'your JustEdit studio' : 'another studio';
    var p = el('p', null, 'From ' + who + ', ');
    p.appendChild(el('span', 'leho-from', host || 'unknown site'));
    return p;
  }
  /* → Promise<'new' | 'update' | null> */
  function sheet(R, prior) {
    css();
    return new Promise(function (resolve) {
      var back = el('div', 'leho-back'), box = el('div', 'leho');
      back.setAttribute('data-le-handover', 'sheet');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'A design was sent to this studio');
      box.appendChild(el('h2', null, prior ? 'An updated design arrived' : 'A design arrived'));
      box.appendChild(fromLine(R.origin));
      var pr = R.project;
      var layers = 0; (pr.pages || []).forEach(function (pg) { layers += (pg.layers || []).length; });
      box.appendChild(el('p', null, '“' + plain(pr.name, 160) + '”: ' + pr.pages.length + ' page' + (pr.pages.length > 1 ? 's' : '') + ', ' + layers + ' layer' + (layers === 1 ? '' : 's') + ', ' + R.assets.length + ' photo' + (R.assets.length === 1 ? '' : 's') + '.'));
      if (!prior) box.appendChild(el('p', null, 'Import saves a copy on this device. Nothing is saved until you choose Import.'));
      var cuts = R.removed.concat(R.rejected).concat(R.unknown.map(function (u) { return { path: u, why: 'unknown key' }; })).concat(R.changed);
      if (R.stripped) cuts.push({ path: 'text', why: R.stripped + ' hidden control or direction character' + (R.stripped > 1 ? 's' : '') + ' removed' });
      if (cuts.length) box.appendChild(listOf('Removed or changed by the safety check', cuts));
      else box.appendChild(el('p', 'leho-ok', 'Safety check done: nothing needed to be removed.'));
      box.appendChild(listOf('Flagged', R.flagged));
      box.appendChild(listOf('Notes', R.notes.slice(0, 20)));
      var mode = 'new';
      if (prior) {
        var c = changes(prior, pr);
        var bits = [];
        if (c.pagesAdded) bits.push(c.pagesAdded + ' page' + (c.pagesAdded > 1 ? 's' : '') + ' added');
        if (c.pagesRemoved) bits.push(c.pagesRemoved + ' page' + (c.pagesRemoved > 1 ? 's' : '') + ' removed');
        if (c.added) bits.push(c.added + ' layer' + (c.added === 1 ? '' : 's') + ' added');
        if (c.removed) bits.push(c.removed + ' layer' + (c.removed === 1 ? '' : 's') + ' removed');
        if (c.edited) bits.push(c.edited + ' layer' + (c.edited === 1 ? '' : 's') + ' edited');
        var same = !bits.length && JSON.stringify(prior.name) === JSON.stringify(pr.name);
        box.appendChild(el('p', 'leho-diff', same ? 'No changes since your copy. You can cancel.' : 'You already have a copy of this design. Changes: ' + (bits.length ? bits.join(', ') : 'design settings') + '.'));
        mode = 'update';
        ['update', 'new'].forEach(function (m) {
          var lab = el('label'), r = el('input');
          r.type = 'radio'; r.name = 'leho-mode'; r.value = m; r.checked = m === 'update'; r.setAttribute('data-mode', m);
          r.onchange = function () { if (r.checked) { mode = m; go.textContent = m === 'update' ? 'Update my copy' : 'Save as new copy'; } };
          lab.appendChild(r);
          lab.appendChild(el('span', null, m === 'update' ? 'Update my copy (the current version stays in Version history)' : 'Save as new copy'));
          box.appendChild(lab);
        });
      }
      var acts = el('div', 'leho-acts');
      var no = el('button', null, 'Cancel'); no.type = 'button'; no.setAttribute('data-act', 'cancel');
      var go = el('button', 'leho-main', prior ? 'Update my copy' : 'Import'); go.type = 'button'; go.setAttribute('data-act', 'import');
      if (prior && same) { go.className = ''; no.className = 'leho-main'; }
      function end(v) { document.removeEventListener('keydown', key, true); back.remove(); resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); end(null); } }
      no.onclick = function () { end(null); };
      go.onclick = function () { end(mode); };
      acts.appendChild(no); acts.appendChild(go); box.appendChild(acts);
      back.appendChild(box); document.body.appendChild(back);
      document.addEventListener('keydown', key, true);
      try { (prior && same ? no : go).focus(); } catch (e) { /* not focusable yet */ }
    });
  }
  function refusal(why, origin) {
    css();
    var back = el('div', 'leho-back'), box = el('div', 'leho');
    back.setAttribute('data-le-handover', 'refused');
    box.setAttribute('role', 'alertdialog');
    box.appendChild(el('h2', null, 'The design was not opened'));
    box.appendChild(fromLine(origin));
    why.slice(0, 6).forEach(function (w) { box.appendChild(el('p', null, w)); });
    box.appendChild(el('p', null, 'Nothing was saved.'));
    var acts = el('div', 'leho-acts'), ok = el('button', 'leho-main', 'Close'); ok.type = 'button'; ok.setAttribute('data-act', 'close');
    ok.onclick = function () { back.remove(); };
    acts.appendChild(ok); box.appendChild(acts); back.appendChild(box); document.body.appendChild(back);
  }

  /* ---------- Store (only after Import) ---------- */
  function studio() {
    return new Promise(function (res) {
      var n = 0;
      (function wait() { if (window.LEStudio && window.LEStudio.startProject) res(window.LEStudio); else if (n++ < 300) setTimeout(wait, 100); else res(null); })();
    });
  }
  function putFiles(R) {
    return Promise.all(Object.keys(R.files).map(function (id) {
      var m = (R.project.assets && R.project.assets[id]) || {};
      return LE.project.putAsset({ blob: R.files[id], name: m.name, type: m.type, width: m.width, height: m.height });
    }));
  }
  function store(R, mode, prior) {
    return studio().then(function (c) {
      if (!c) throw new Error('The studio did not start.');
      if (c.S && c.S.dirty && c.S.project && c.saveNow) c.saveNow();
      var p = R.project, key = R.origin + '|' + R.from.id, versionId = null;
      var before = Promise.resolve();
      if (mode === 'update' && prior) {
        before = LE.project.snapshot(prior.id, 'Before the update from ' + R.origin.replace(/^https?:\/\//, '')).then(function (v) { versionId = v && v.id; });
        p.id = prior.id; p.createdAt = prior.createdAt || p.createdAt;
      }
      return before.then(function () { return putFiles(R); }).then(function () {
        return c.startProject(p, { toast: mode === 'update' ? 'Updated your copy · the previous version is in Version history' : 'Imported “' + plain(p.name, 60) + '”' });
      }).then(function () { return c.saveNow(mode === 'update' ? {} : { created: true }); }).then(function () {
        var id = c.S.project ? c.S.project.id : p.id;
        if (R.from.id) pairSet(key, id);
        note('stored', mode, { id: id, version: versionId });
        return { id: id, mode: mode, version: versionId };
      });
    });
  }

  /* ---------- Receiver ---------- */
  var RX = { nonce: null, until: 0, busy: false, opener: null };
  function newNonce() { var a = new Uint8Array(16); crypto.getRandomValues(a); return hexOf(a.buffer); }
  function offer(cfg) {
    var w = RX.opener;
    if (!w || w.closed) return;
    RX.nonce = newNonce(); RX.until = Date.now() + CAPS.windowMs;
    cfg.peers.forEach(function (o) { try { w.postMessage({ type: 'le-handover-ready', v: 1, nonce: RX.nonce }, o); } catch (e) { /* closed */ } });
    note('ready', 'offered');
  }
  function onReceive(cfg, e) {
    var d = e.data;
    if (!isObj(d) || (d.type !== 'le-handover' && d.type !== 'le-handover-request')) return;
    if (cfg.peers.indexOf(e.origin) < 0) { note('rejected', 'origin', { origin: String(e.origin).slice(0, 100) }); return; }
    if (!RX.opener || e.source !== RX.opener) { note('rejected', 'source', { origin: e.origin }); return; }
    if (d.type === 'le-handover-request') { if (!RX.busy) offer(cfg); return; }
    if (!RX.nonce || typeof d.nonce !== 'string' || d.nonce !== RX.nonce) { note('rejected', 'nonce', { origin: e.origin }); return; }
    if (Date.now() > RX.until) { RX.nonce = null; note('rejected', 'expired', { origin: e.origin }); return; }
    RX.nonce = null;   /* single use, whatever follows */
    if (RX.busy) { note('rejected', 'busy', { origin: e.origin }); return; }
    RX.busy = true;
    var origin = e.origin;
    verify(d, { origin: origin }).then(function (R) {
      if (!R.ok) { note('rejected', 'verify', { origin: origin, errors: R.errors.slice(0, 5) }); refusal(R.errors, origin); return null; }
      note('verified', 'ok', { origin: origin, removed: R.removed.length, unknown: R.unknown.length, flagged: R.flagged.length, rejected: R.rejected.length, stripped: R.stripped });
      return pairOf(origin, R.from.id).then(function (prior) {
        return sheet(R, prior).then(function (mode) {
          if (!mode) { note('cancelled', 'person'); return null; }
          return store(R, mode, mode === 'update' ? prior : null);
        });
      });
    }).catch(function (err) { note('error', String(err && err.message || err).slice(0, 200)); refusal(['Something went wrong while checking the design.'], origin); })
      .then(function () { RX.busy = false; });
  }
  function startReceiver(cfg) {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    window.addEventListener('message', function (e) { onReceive(cfg, e); });
    if (!q || q.get('handover') !== '1') return;
    try { RX.opener = window.opener; } catch (e) { RX.opener = null; }
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* keep */ }
    if (RX.opener) offer(cfg);
  }

  /* ---------- Sender ---------- */
  var TX = { win: null, last: null, listen: null };
  function payload(c) {
    c.syncProject();
    var p = c.S.project;
    /* The old id: the other studio may be an older copy that knows no other. Every studio reads it. */
    var r = LE.design.stringify(p, { images: 'ids', minify: true, legacy: true, notes: false });
    var design = JSON.parse(r.text);
    var ids = LE.project.assetIds(p).filter(function (id) { return r.text.indexOf(id) >= 0; });
    return Promise.all(ids.map(function (id) {
      var mem = c.mem && c.mem[id] && c.mem[id].blob;
      return Promise.resolve(mem || LE.project.getAsset(id)).then(function (b) { return b ? { sha256: id, mime: String(b.type || '').toLowerCase(), blob: b } : null; });
    })).then(function (as) {
      return { type: 'le-handover', v: 1, from: { id: String(p.id || ''), name: String(p.name || '') }, design: design, assets: as.filter(Boolean) };
    });
  }
  function send(c) {
    var cfg = config();
    if (!cfg) { if (c && c.toast) c.toast('Sending to the other studio works on justedit.io and agents.justedit.io.'); return Promise.resolve(false); }
    if (!c || !c.S || !c.S.project) { if (c && c.toast) c.toast('Open a design first'); return Promise.resolve(false); }
    var url = cfg.open + '/studio/?handover=1';
    var fresh = !TX.win || TX.win.closed;
    if (fresh) TX.win = window.open(url, 'le-handover-' + cfg.role);
    if (!TX.win) { if (c.toast) c.toast('The other studio did not open. Allow pop-ups for this site and try again.'); return Promise.resolve(false); }
    var win = TX.win;
    return payload(c).then(function (msg) {
      return new Promise(function (resolve) {
        if (TX.listen) window.removeEventListener('message', TX.listen);
        var t = setTimeout(function () { window.removeEventListener('message', on); TX.listen = null; note('send', 'timeout'); if (c.toast) c.toast('The other studio did not answer. Try again.'); resolve(false); }, CAPS.windowMs);
        function on(e) {
          if (e.source !== win || e.origin !== cfg.open || !isObj(e.data) || e.data.type !== 'le-handover-ready' || typeof e.data.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(e.data.nonce)) return;
          clearTimeout(t); window.removeEventListener('message', on); TX.listen = null;
          msg.nonce = e.data.nonce;
          win.postMessage(msg, cfg.open);
          if (cfg.test) TX.last = msg;
          note('send', 'sent');
          if (c.toast) c.toast('Sent. Check the other studio to import it.');
          try { win.focus(); } catch (er) { /* the browser decides */ }
          resolve(true);
        }
        TX.listen = on;
        window.addEventListener('message', on);
        if (!fresh) win.postMessage({ type: 'le-handover-request', v: 1 }, cfg.open);
      });
    });
  }

  var cfg0 = config();
  if (cfg0) startReceiver(cfg0);
  CMDS.handoverSend = function (c) { if (c && c.closePop) c.closePop(); return send(c || window.LEStudio); };

  LE.handover = {
    CAPS: CAPS, verify: verify, changes: changes, sniff: sniff, config: config, send: send,
    log: function () { return LOG.slice(); },
    /* Loopback test runs only: the last sent message and the window it went to (replay and wrong-source tests). */
    _test: cfg0 && cfg0.test ? { tx: TX } : null
  };
})();

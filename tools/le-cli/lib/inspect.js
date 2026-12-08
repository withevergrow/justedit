'use strict';
/* justedit inspect / MCP file_inspect: what a file is, before anything opens it. Plain Node: no browser, no tab, no network,
   nothing written and nothing in the file is run. The bytes decide what it is, never the name. Every read goes through the
   file gate (assets/js/le-files.js), so a file built to hurt is reported, not opened. The answer is small: counts and hosts,
   and the one name in the file. */
const fs = require('fs');
const path = require('path');
const K = require('./kinds');
const { LEError } = require('./files');
const G = K.files;

const JSON_KINDS = Object.keys(G.KINDS).filter((k) => G.KINDS[k].json);
const PROJECT = { 'justedit.project': false, 'localeditor.project': true };
const HEAD = 4 * 1024 * 1024; /* enough for the size of any picture, past a large embedded preview */
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);

function readFrom(fd, n) {
  const buf = Buffer.alloc(n);
  let at = 0;
  while (at < n) { const got = fs.readSync(fd, buf, at, n - at, at); if (!got) break; at += got; }
  return buf.subarray(0, at);
}
const zipHead = (b) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5);
/* A design pack under another name (poster.zip) is still a pack. */
function isZip(abs) {
  let fd;
  try { if (!fs.statSync(abs).isFile()) return false; fd = fs.openSync(abs, 'r'); return zipHead(readFrom(fd, 4)); } catch (e) { return false; } finally { if (fd != null) fs.closeSync(fd); }
}

/* Pictures on other sites, by host. "src" is the only key a design loads a picture from; links are followed on a click. */
function sources(doc) {
  const hosts = new Map(), pics = new Set(), local = new Set(), stack = [doc];
  while (stack.length) {
    const v = stack.pop();
    if (!v || typeof v !== 'object') continue;
    for (const k of Object.keys(v)) {
      const c = v[k];
      if (c && typeof c === 'object') stack.push(c);
      else if (k === 'src' && typeof c === 'string' && c && !pics.has(c)) {
        pics.add(c);
        if (/^https?:/i.test(c)) { let h = '(unreadable address)'; try { h = new URL(c).host; } catch (e) { /* kept as that */ } hosts.set(h, (hosts.get(h) || 0) + 1); }
        else if (!/^[a-z][a-z0-9+.-]*:/i.test(c) && !/^[0-9a-f]{64}$/.test(c)) local.add(c);
      }
    }
  }
  const remote = [...hosts].map(([host, count]) => ({ host: host.slice(0, 120), count })).sort((a, b) => b.count - a.count);
  const wants = { remote: remote.slice(0, 20), files: local.size };
  if (remote.length > 20) wants.moreHosts = remote.length - 20;
  return { photos: pics.size, wants };
}
/* The same counts as the studio's LE.filesOut.audit: what is inside that the page does not show. */
function extras(doc, pack) {
  const st = pack && isObj(doc.meta) && isObj(doc.meta.studio) ? doc.meta.studio : {};
  const brand = pack ? (isObj(st.brand) && st.brand.data) || {} : doc.brand || {};
  const out = { unused: 0, history: 0, notes: arr(pack ? st.notes : doc.notes).length, brandNotes: ['tone', 'do', 'dont'].some((k) => !!(brand[k] && brand[k].length)), hiddenPages: 0, hiddenLayers: 0, covers: 0 };
  for (const p of arr(doc.pages).filter(isObj)) {
    if (p.hidden === true) out.hiddenPages++;
    for (const l of arr(p.layers).filter(isObj)) { if (l.visible === false) out.hiddenLayers++; else if (l.redact) out.covers++; }
  }
  if (pack) {
    out.history = arr(doc.sizeHistory).length + (st.anchor ? 1 : 0);
    const used = new Set(JSON.stringify([doc.pages, Object.assign({}, st, { anchor: null })]).match(/[a-f0-9]{64}/g));
    out.unused = Object.keys(isObj(doc.assets) ? doc.assets : {}).filter((id) => !used.has(id)).length;
  }
  return out;
}
function design(out, doc, pack) {
  const s = sources(doc);
  const x = extras(doc, pack);
  out.name = G.name(doc.name, 160);
  out.pages = arr(doc.pages).length;
  out.layers = arr(doc.pages).reduce((n, p) => n + (isObj(p) ? arr(p.layers).length : 0), 0);
  out.photos = pack ? Math.max(0, Object.keys(isObj(doc.assets) ? doc.assets : {}).length - x.unused) : s.photos;
  out.wants = s.wants;
  out.extras = x;
}

/* inspect(abs) → { ok, kind, label, legacy, name, pages, layers, photos, bytes, wants: { remote: [{ host, count }], files }, extras }
   kind: one of ours (design, pack, brand, recipe, flow, kit, profile, details, clients), or picture, pdf, script, zip, or null.
   ok: false with a code and a message: JustEdit would refuse it, or it is not a file for it. abs comes from the sandbox. */
async function inspect(abs) {
  let st;
  try { st = fs.statSync(abs); } catch (e) { throw new LEError('not-found', 'There is no file at ' + abs + '.'); }
  if (!st.isFile()) throw new LEError('invalid', abs + ' is not a file.');
  const base = path.basename(abs), named = G.kindOfName(base);
  const out = { ok: true, file: abs, kind: null, label: null, legacy: false, bytes: st.size };
  const no = (code, message) => Object.assign(out, { ok: false, code, message });
  const is = (kind, legacy) => { out.kind = kind; out.label = G.KINDS[kind].label; out.legacy = !!legacy; if (named && named.kind !== kind) out.note = 'The name says "' + G.KINDS[named.kind].label + '", the content is "' + out.label + '".'; };
  if (/\.(?:[cm]?[jt]sx?)$/i.test(base)) {
    Object.assign(out, { kind: 'script', label: 'Program' });
    return no('script', 'This is a program, not a design. "justedit build" would run it on this computer. Build only scripts you wrote or have read.');
  }
  const fd = fs.openSync(abs, 'r');
  try {
    const size = fs.fstatSync(fd).size, head = readFrom(fd, Math.min(size, HEAD));
    if (zipHead(head)) {
      if (named && named.kind === 'pack') is('pack', named.legacy); else Object.assign(out, { kind: 'zip', label: 'Zip file' });
      if (size > G.KINDS.pack.bytes) return no('too-large', 'This design pack is larger than 600 MB.');
      let parts;
      try { parts = await G.unzip(readFrom(fd, size), { only: (n) => n === 'project.json' }); } catch (e) { return no(e.code || 'damaged', e.message); }
      if (!parts['project.json']) return no('not-ours', 'This zip file is not a design pack.');
      const r = G.parseJson(Buffer.from(parts['project.json']).toString('utf8'), { bytes: G.KINDS.design.bytes });
      if (!r.ok) return no('invalid', r.errors[0].message);
      if (!isObj(r.data) || !Object.prototype.hasOwnProperty.call(PROJECT, r.data.schema)) return no('not-ours', 'This zip file is not a design pack.');
      is('pack', PROJECT[r.data.schema] || (named && named.legacy));
      design(out, r.data, true);
      return out;
    }
    const pic = G.checkImage(head);
    if (pic.type) {
      Object.assign(out, { kind: 'picture', label: 'Picture', type: pic.type, width: pic.width, height: pic.height });
      return pic.ok ? out : no('too-large', pic.message);
    }
    if (head.subarray(0, 5).toString('latin1') === '%PDF-') return Object.assign(out, { kind: 'pdf', label: 'PDF' });
    if (head.includes(0)) return no('not-ours', 'This is not a JustEdit file.');
    /* Text. The first characters name the kind, so a file far over every limit is not read. */
    const kind = G.sniff(head.subarray(0, 16000).toString('utf8').replace(/^﻿/, ''));
    if (size > G.KINDS.design.bytes) { if (kind) is(kind, false); return no('too-large', 'This file is larger than 12 MB.'); }
    const r = G.readJson((size > head.length ? readFrom(fd, size) : head).toString('utf8'), JSON_KINDS);
    if (r.kind) is(r.kind, r.legacy);
    if (!r.ok) return no(r.kind ? 'invalid' : 'not-ours', r.errors[0].message);
    if (r.kind === 'design') design(out, r.data, false);
    else { out.name = G.name(r.data.name || r.data.title, 160); out.wants = sources(r.data).wants; }
    return out;
  } finally { fs.closeSync(fd); }
}

module.exports = { inspect, isZip };

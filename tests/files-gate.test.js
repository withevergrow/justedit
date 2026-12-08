/* The file gate (assets/js/le-files.js): names and ids, safe JSON, hostile zips and pictures. Node only, except the SVG and
   "same in a browser" cases, which need a page. Hostile files are built here; none are committed. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'assets', 'js', 'le-files.js');
const F = require(FILE);
const MB = 1024 * 1024;
const chr = (n) => String.fromCharCode(n);
const JSON_KINDS = Object.keys(F.KINDS).filter((k) => F.KINDS[k].json);

/* A zip from [{ name, data, method, size, packed, flags, raw, local }]: size, packed and local can lie, raw is used as the packed bytes. */
function zip(list, end) {
  const parts = [], dir = [];
  let at = 0;
  list.forEach((e) => {
    const name = Buffer.from(e.name), data = Buffer.from(e.data || ''), method = e.method == null ? 0 : e.method;
    const raw = e.raw || (method === 8 ? zlib.deflateRawSync(data) : data);
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(method, 8); l.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(e.flags || 0, 8); c.writeUInt16LE(method, 10);
    c.writeUInt32LE(e.packed == null ? raw.length : e.packed, 20); c.writeUInt32LE(e.size == null ? data.length : e.size, 24);
    c.writeUInt16LE(name.length, 28); c.writeUInt32LE(e.local == null ? at : e.local, 42);
    parts.push(l, name, raw); dir.push(c, name);
    at += 30 + name.length + raw.length;
  });
  const d = Buffer.concat(dir), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(list.length, 8); e.writeUInt16LE(list.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  if (end) end(e);
  return Buffer.concat(parts.concat(d, e));
}
async function refused(h, what, buf, code, opts) {
  let err = null;
  try { await F.unzip(buf, opts); } catch (e) { err = e; }
  h.assert(err, what + ' was not refused');
  h.assert(err.code === code, what + ': expected ' + code + ', got ' + err.code + ' (' + err.message + ')');
  h.assert(/^(This|A file inside this) /.test(err.message) && err.message.indexOf(chr(0x2014)) < 0, what + ': plain message, got ' + err.message);
  return err;
}
const png = (w, hh) => { const b = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(hh, 20); return b; };

module.exports = {
  'every kind: new and old names and ids lead to the same kind, and only new names are written': async ({ h }) => {
    Object.keys(F.KINDS).forEach((kind) => {
      const k = F.KINDS[kind];
      [k.ext].concat(k.old).forEach((x, i) => {
        ['poster' + x, 'POSTER' + x.toUpperCase()].forEach((n) => {
          const r = F.kindOfName(n);
          h.assert(r && r.kind === kind && r.legacy === i > 0, n + ' → ' + JSON.stringify(r));
        });
        h.assert.equal(F.nameFor('poster' + x, kind), 'poster' + k.ext);
      });
      h.assert(F.nameFor('a/b:c?', kind) === 'a-b-c-' + k.ext && F.nameFor('', kind) === kind + k.ext, 'safe names: ' + F.nameFor('a/b:c?', kind));
      h.assert(k.ext.length <= 16, 'the file picker allows 16 characters: ' + k.ext);
      if (!k.json) { h.assert(F.idForWrite(kind, true) === null, 'no id'); return; }
      [k.id].concat(k.oldIds).forEach((id, i) => {
        const r = F.kindOfId(id);
        h.assert(r.kind === kind && r.legacy === i > 0 && F.canon(id) === k.id, id);
        h.assert(F.is({ format: id }, kind) && !F.is({ format: id }, kind === 'kit' ? 'flow' : 'kit'), 'is: ' + id);
        h.assert.equal(F.sniff('{ "export": { "format": "jpeg" }, "format" : "' + id + '"'), kind);
        const j = F.readJson(JSON.stringify({ format: id, version: 1 }), kind);
        h.assert(j.ok && j.kind === kind && j.legacy === i > 0 && j.data.format === k.id, 'readJson: ' + id);
        h.assert.equal(F.idForWrite(kind, i > 0), id);
      });
      const a = F.accept(kind).split(',');
      h.assert([k.ext].concat(k.old, ['.json', 'application/json']).every((x) => a.includes(x)), 'accept: ' + a);
    });
    h.assert.equal(F.accept(['pack', 'design'], 'image/*, .json'), '.jepack,.leproject,.jedesign.json,.ledesign.json,application/zip,.json,application/json,image/*');
    ['poster.jedesign (1).json', 'poster.jedesign(2).json', 'poster.jedesign - Copy.json', 'poster.jedesign-2.json', 'poster.jedesign copy.json'].forEach((n) => h.assert((F.kindOfName(n) || {}).kind === 'design', n));
    ['clients.json', 'a.zip', 'je', '', null, 'constructor', 'x.jepack.exe'].forEach((n) => h.assert(F.kindOfName(n) === null, 'no kind: ' + n));
    ['__proto__', 'constructor', 'justedit', '', null, {}, ['justedit-design']].forEach((id) => h.assert(F.kindOfId(id) === null && F.canon(id) === null, 'no id: ' + id));
    h.assert(F.sniff('{"name":"x"}') === null && !F.is(null, 'design') && !F.is(Object.create({ format: 'justedit-design' }), 'design'), 'unknown');
  },

  'readJson refuses forbidden keys, deep nesting, too many values, too many bytes and other kinds': async ({ h }) => {
    const no = (r, re, what) => h.assert(!r.ok && r.data === null && re.test(r.errors[0].message), what + ': ' + JSON.stringify(r.errors));
    const deep = (n, leaf) => '{"format":"justedit-design","a":' + '['.repeat(n - 1) + leaf + ']'.repeat(n - 1) + '}';
    ['__proto__', 'constructor', 'prototype'].forEach((k) => [1, 20].forEach((d) => {
      const r = F.readJson(d === 1 ? '{"format":"justedit-design","' + k + '":{"x":1}}' : deep(d - 1, '{"' + k + '":{"x":1}}'), 'design');
      no(r, /not allowed/, k + ' at ' + d);
      h.assert(r.errors[0].path.endsWith('/' + k) && r.errors[0].path.split('/').length === d + 1, 'path: ' + r.errors[0].path);
    }));
    h.assert({}.x === undefined, 'nothing polluted');
    h.assert(F.readJson('{"format":"justedit-design","toString":1,"valueOf":2}', 'design').ok, 'ordinary words are fine as keys');
    h.assert(F.readJson(deep(40, '1'), 'design').ok, 'depth 40 opens');
    no(F.readJson(deep(41, '1'), 'design'), /too deeply/, 'depth 41');
    no(F.readJson(deep(200000, '1'), 'design'), /too deeply|valid JSON/, 'depth 200,000');
    const many = (n) => '{"format":"justedit-design","a":[' + '1,'.repeat(n - 4) + '1]}';   /* root, format, a, then n - 3 numbers */
    h.assert(F.readJson(many(F.LIMITS.nodes), 'design').ok, 'exactly the most values');
    no(F.readJson(many(F.LIMITS.nodes + 1), 'design'), /too many parts/, 'one value too many');
    JSON_KINDS.forEach((kind) => {
      const k = F.KINDS[kind], head = '{"format":"' + k.id + '","a":"', fill = (n) => head + 'x'.repeat(n - head.length - 2) + '"}';
      h.assert(F.readJson(fill(k.bytes), kind).ok, kind + ' at its cap');
      no(F.readJson(fill(k.bytes + 1), kind), /larger than/, kind + ' one over');
      if (kind !== 'design') no(F.readJson(fill(k.bytes + 1), ['design', kind]), /larger than/, kind + ' one over, among others');
      no(F.readJson('{"format":"' + k.id + '"}', kind === 'kit' ? 'flow' : 'kit'), /something else/, 'wrong kind: ' + kind);
    });
    no(F.readJson('{"format":"someone-else"}', 'design'), /not a JustEdit file/, 'unknown id');
    no(F.readJson('{"name":"x"}', 'design'), /"justedit-design"/, 'no id');
    no(F.readJson('[]', 'clients'), /not a JustEdit file/, 'a list');
    h.assert(F.readJson(chr(0xfeff) + '{"format":"justedit-brand"}', 'brand').ok, 'BOM');
    const bare = F.readJson('[{"name":"A"}]', 'clients', { bare: true });
    h.assert(bare.ok && bare.bare && bare.kind === 'clients' && Array.isArray(bare.data) && !('format' in bare.data), 'a bare list');
    no(F.readJson('[{"__proto__":{}}]', 'clients', { bare: true }), /not allowed/, 'a bare list is checked too');
    no(F.readJson('{"format":"justedit-kit"}', 'brand', { bare: true }), /something else/, 'bare does not mean any kind');
    const src = { format: 'localeditor-brand', name: 'A' }, copy = F.readJson(src, 'brand');
    h.assert(copy.ok && copy.data !== src && src.format === 'localeditor-brand', 'an object is copied, not changed');
    const loop = {}; loop.a = loop;
    [loop, undefined, null, 7, () => 1, '', '{', 'null', '"x"'].forEach((x) => h.assert(!F.readJson(x, 'design').ok && F.parseJson(x, {}).errors, 'refused quietly: ' + typeof x));
    h.assert(F.parseJson('{"schema":"justedit.project"}').ok && !F.parseJson('{"a":{"prototype":1}}').ok && !F.parseJson('[[[1]]]', { depth: 2 }).ok && !F.parseJson('[1,2]', { bytes: 4 }).ok, 'parseJson');
  },

  'readJson never throws on random text': async ({ h }) => {
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
    const bits = ['{', '}', '[', ']', ':', ',', '"', '"format"', '"justedit-design"', '"__proto__"', 'null', '1e999', '-0', chr(92), chr(0), chr(0xfeff), chr(0xd800), 'x', ' '];
    for (let i = 0; i < 500; i++) {
      let s = '';
      for (let n = rnd(40); n >= 0; n--) s += rnd(4) ? bits[rnd(bits.length)] : chr(rnd(65536));
      const r = F.readJson(s, JSON_KINDS, { bare: i % 2 === 0 });
      h.assert(typeof r.ok === 'boolean' && (r.ok || r.errors.length), 'answer for ' + JSON.stringify(s));
      F.kindOfName(s); F.sniff(s); F.nameFor(s, 'design'); F.text(s, 9); F.name(s); F.imageInfo(Buffer.from(s));
    }
  },

  'a full 12 MB drawing opens': async ({ h }) => {
    const points = [];
    for (let i = 0; i < 620000; i++) points.push([123.45, 678.91, 0.5]);
    const s = JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ layers: [{ type: 'path', points }] }] });
    h.assert(s.length > 11.5 * MB && s.length < 12 * MB, 'size ' + s.length);
    const r = F.readJson(s, 'design');
    h.assert(r.ok && r.data.pages[0].layers[0].points.length === 620000, JSON.stringify(r.errors));
  },

  'names lose markup and direction tricks; text keeps Hindi, Arabic, emoji and < >': async ({ h }) => {
    const rlo = chr(0x202e), zwj = chr(0x200d), family = String.fromCodePoint(0x1f468) + zwj + String.fromCodePoint(0x1f469);
    h.assert.equal(F.name('<img src=x onerror=1>' + rlo + 'gpj' + chr(0) + '\n2'), 'img src=x onerror=1gpj 2');
    h.assert.equal(F.text('a < b\r\n\tc' + chr(7) + rlo + family), 'a < b\n\tc' + family);
    const hindi = String.fromCharCode(0x915, 0x94d, 0x200d, 0x937), rtl = chr(0x200f) + chr(0x5d0) + chr(0x2067) + 'x' + chr(0x2069);
    h.assert(F.text(hindi) === hindi && F.name(hindi) === hindi && F.text(rtl) === rtl, 'joiners and isolates stay');
    h.assert(F.text('ab' + family, 3) === 'ab' && F.name('x'.repeat(500)).length === 160 && F.name(null) === '', 'cut');
  },

  'statusDirName: new files, old files, and plain .json next to an old folder': async ({ h }) => {
    const only = (...names) => (n) => names.includes(n);
    h.assert.equal(F.statusDirName('x.jedesign.json', only('x.le')), 'x.jestatus');
    h.assert.equal(F.statusDirName('x.ledesign.json', only('x.jestatus')), 'x.le');
    h.assert.equal(F.statusDirName('x.json', only()), 'x.jestatus');
    h.assert.equal(F.statusDirName('x.json', only('x.le')), 'x.le');
    h.assert.equal(F.statusDirName('x.json', only('x.le', 'x.jestatus')), 'x.jestatus');
    h.assert.equal(F.statusDirName('x.json'), 'x.jestatus');
  },

  'unzip reads stored and packed entries, and packs with many large photos': async ({ h }) => {
    const photo = Buffer.alloc(3 * MB, 'photo'), json = Buffer.from('{"a":1}');
    const z = zip([{ name: 'mimetype', data: 'x' }, { name: 'assets/' }, { name: 'project.json', data: json, method: 8 }, { name: 'assets/a..b.png', data: photo, method: 8 }, { name: 'empty', data: '', method: 8 }, { name: '__proto__', data: 'y' }]);
    const shifted = Buffer.concat([Buffer.alloc(5), z]).subarray(5);   /* a view that does not start at 0 */
    for (const input of [z, shifted, Uint8Array.from(z).buffer]) {
      const out = await F.unzip(input);
      h.assert.equal(Object.keys(out).join(), 'mimetype,project.json,assets/a..b.png,empty,__proto__');
      h.assert(json.equals(out['project.json']) && photo.equals(out['assets/a..b.png']) && out.empty.length === 0, 'bytes');
    }
    const some = await F.unzip(zip([{ name: 'a', data: 'a' }, { name: 'bad', method: 8, raw: Buffer.from('junk'), size: 4 }]), { only: (n) => n === 'a' });
    h.assert.equal(Object.keys(some).join(), 'a');
    /* 400 photos, 590 MB in all. The entries share their bytes here, so the test does not need the memory. */
    const big = Buffer.alloc(1.475 * MB), list = [{ name: 'assets/0', data: big }];
    for (let i = 1; i < 400; i++) list.push({ name: 'assets/' + i, data: '', raw: Buffer.alloc(0), size: big.length, packed: big.length, local: 0 });
    const many = await F.unzip(zip(list));
    h.assert(Object.keys(many).length === 400 && many['assets/399'].length === big.length, '400 photos');
  },

  'unzip stops a zip bomb early, whatever it declares': async ({ h }) => {
    const raw = zlib.deflateRawSync(Buffer.alloc(100 * MB));
    const Real = globalThis.DecompressionStream;
    let made = 0;
    globalThis.DecompressionStream = class {
      constructor(f) {
        const s = new Real(f);
        this.writable = s.writable;
        this.readable = s.readable.pipeThrough(new TransformStream({ transform(c, ctl) { made += c.length; ctl.enqueue(c); } }, undefined, { highWaterMark: 0 }));
      }
    };
    try {
      const e = await refused(h, 'a 100 MB entry that says 1 KB', zip([{ name: 'a', method: 8, raw, size: 1024 }]), 'bomb');
      h.assert(/unpacks to more than it says/.test(e.message), e.message);
      h.assert(made > 1024 && made <= 1024 + 2 * 65536, 'stopped after ' + made + ' bytes');
    } finally { globalThis.DecompressionStream = Real; }
    await refused(h, 'an entry that says more than it holds', zip([{ name: 'a', method: 8, data: 'abc', size: 4 }]), 'damaged');
    await refused(h, 'an entry over 80 MB', zip([{ name: 'a', method: 8, raw, size: 100 * MB }]), 'too-large');
    const list = [];
    for (let i = 0; i < 8; i++) list.push({ name: 'n' + i, method: 8, data: 'x', size: 79 * MB });
    const e = await refused(h, 'over 600 MB in all', zip(list), 'too-large');
    h.assert.equal(e.message, 'This design pack is larger than 600 MB.');
  },

  'unzip refuses unsafe names and odd or damaged zips': async ({ h }) => {
    const ok = { name: 'a', data: 'hello' }, u16 = (at, v) => (e) => e.writeUInt16LE(v, at), u32 = (at, v) => (e) => e.writeUInt32LE(v, at);
    for (const name of ['../x', 'a/../x', 'a/..', '/x', 'a' + chr(92) + 'b', 'C:x', 'n'.repeat(201), 'a' + chr(10), 'a' + chr(0), '']) await refused(h, 'the name ' + JSON.stringify(name.slice(0, 20)), zip([ok, { name, data: 'x' }]), 'unsafe');
    h.assert(Object.keys(await F.unzip(zip([{ name: 'n'.repeat(200), data: 'x' }]))).length === 1, '200 characters are fine');
    const list = (n) => Array.from({ length: n }, (_, i) => ({ name: 'e' + i, data: 'x' }));
    h.assert(Object.keys(await F.unzip(zip(list(1200)))).length === 1200, '1,200 entries are fine');
    await refused(h, '1,201 entries', zip(list(1201)), 'too-many');
    await refused(h, 'zip64 by its marks', zip([ok], u32(16, 0xffffffff)), 'unsupported');
    const z = zip([ok]), loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0);
    await refused(h, 'zip64 by its locator', Buffer.concat([z.subarray(0, -22), loc, z.subarray(-22)]), 'unsupported');
    await refused(h, 'two disks', zip([ok], u16(4, 1)), 'unsupported');
    await refused(h, 'a count that differs per disk', zip([ok], u16(8, 2)), 'unsupported');
    await refused(h, 'encrypted', zip([Object.assign({ flags: 1 }, ok)]), 'unsupported');
    await refused(h, 'method 9', zip([Object.assign({ method: 9 }, ok)]), 'unsupported');
    await refused(h, 'the same name twice', zip([ok, ok]), 'damaged');
    await refused(h, 'stored with two sizes', zip([{ name: 'a', data: 'hello', size: 6 }]), 'damaged');
    await refused(h, 'an entry past the end', zip([{ name: 'a', data: 'hello', local: 1e6 }]), 'damaged');
    await refused(h, 'data past the end', zip([{ name: 'a', data: 'hello', size: 5000, packed: 5000 }]), 'damaged');
    await refused(h, 'a list past the end', zip([ok], u32(16, 1e6)), 'damaged');
    await refused(h, 'more entries than the list holds', zip([ok], (e) => { e.writeUInt16LE(3, 8); e.writeUInt16LE(3, 10); }), 'damaged');
    await refused(h, 'junk instead of packed data', zip([{ name: 'a', method: 8, raw: Buffer.from([255, 255, 255]), size: 9 }]), 'damaged');
    const full = zip([ok, { name: 'b', method: 8, data: 'hello hello hello' }]);
    for (let n = 0; n < full.length; n++) await refused(h, 'cut to ' + n + ' bytes', full.subarray(0, n), n < 4 ? 'not-zip' : 'damaged');
    await refused(h, 'not a zip', Buffer.from('<html>hello</html> and more text'), 'not-zip');
    for (const x of [null, undefined, 'text', {}]) await refused(h, 'no file', x, 'not-zip');
    h.assert.equal((await refused(h, 'other words', Buffer.alloc(30), 'not-zip', { what: 'backup file' })).message, 'This is not a backup file.');
  },

  'without DecompressionStream: opts.inflate is used under the same cap, otherwise a clear message': async ({ h }) => {
    const ctx = { module: { exports: {} }, TextDecoder };   /* no DecompressionStream and no require */
    vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), ctx);
    const G = ctx.module.exports, z = zip([{ name: 'a', method: 8, data: 'hello' }]);
    const code = (p) => p.then(() => 'opened', (e) => e.code + ': ' + e.message);
    h.assert(/^unavailable: This browser cannot unpack/.test(await code(G.unzip(z))), await code(G.unzip(z)));
    h.assert(Buffer.from((await G.unzip(zip([{ name: 'a', data: 'hi' }]))).a).equals(Buffer.from('hi')), 'stored packs still open');
    let cap = 0;
    const out = await G.unzip(z, { inflate: (d, c) => { cap = c; return Promise.resolve(zlib.inflateRawSync(d)); } });
    h.assert(cap === 5 && Buffer.from(out.a).toString() === 'hello', 'own inflate');
    h.assert(/^bomb/.test(await code(G.unzip(z, { inflate: () => new Uint8Array(6) }))), 'too much');
    h.assert(/^damaged/.test(await code(G.unzip(z, { inflate: () => null }))), 'nothing');
    const Real = globalThis.DecompressionStream;   /* Node before 20.12 */
    globalThis.DecompressionStream = class { constructor() { throw new TypeError('deflate-raw'); } };
    try {
      h.assert(Buffer.from((await F.unzip(z)).a).toString() === 'hello', 'Node has its own');
      await refused(h, 'a bomb there', zip([{ name: 'a', method: 8, data: Buffer.alloc(MB), size: 9 }]), 'bomb');
    } finally { globalThis.DecompressionStream = Real; }
  },

  'checkImage: type and size from the bytes, huge and fake pictures refused': async ({ h, browser, base }) => {
    const bad = (b, type, re) => { const r = F.checkImage(b, type); h.assert(!r.ok && re.test(r.message), type + ': ' + JSON.stringify(r)); };
    bad(png(60000, 60000), 'image/png', /268 million/);
    bad(png(20000, 20000), 'image/png', /268 million/);
    bad(png(40001, 10), 'image/png', /40,000/);
    bad(png(0, 10), 'image/png', /not a picture/);
    bad(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"></svg>'), 'image/png', /not a picture/);
    bad(Buffer.from('<!doctype html><script>alert(1)</script><p>hello there</p>'), 'image/jpeg', /not a picture/);
    bad(null, 'image/png', /not a picture/);
    h.assert(F.checkImage(png(16384, 16384), 'image/png').ok && F.checkImage(png(16320, 12240)).ok, 'a 200 megapixel phone photo is fine');
    const bmp = Buffer.alloc(58);
    bmp.write('BM'); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(3, 18); bmp.writeInt32LE(-5, 22);
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'), gif2 = Buffer.from(gif);
    gif2.writeUInt16LE(60000, gif2.indexOf(0x2c, 19) + 5); gif2.writeUInt16LE(60000, gif2.indexOf(0x2c, 19) + 7);
    bad(gif2, 'image/gif', /268 million/);   /* a small screen with a huge first frame */
    const box = (t, ...c) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(t)].concat(c)); b.writeUInt32BE(b.length, 0); return b; };
    const ispe = (w, hh) => { const b = Buffer.alloc(12); b.writeUInt32BE(w, 4); b.writeUInt32BE(hh, 8); return box('ispe', b); };
    const avif = (brand) => Buffer.concat([box('ftyp', Buffer.from('mif1' + '0000' + brand)), box('meta', Buffer.alloc(4), box('hdlr', Buffer.alloc(8)), box('iprp', box('ipco', ispe(512, 512), ispe(4000, 3000))))]);
    const is = (b, type, w, hh) => { const r = F.checkImage(b, type); h.assert(r.ok && r.matches && r.type === type && r.width === w && r.height === hh, type + ': ' + JSON.stringify(r)); };
    is(bmp, 'image/bmp', 3, 5);
    is(gif, 'image/gif', 1, 1);
    is(avif('avif'), 'image/avif', 4000, 3000);
    bad(avif('heic'), 'image/avif', /not a picture/);
    /* Real pictures made by the browser. */
    const page = await (await browser.newContext()).newPage();
    await page.goto(base + '/robots.txt');
    const made = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 37; c.height = 21; c.getContext('2d').fillRect(3, 3, 9, 9);
      return ['image/png', 'image/jpeg', 'image/webp'].map((t) => c.toDataURL(t, 0.8)).concat(c.toDataURL('image/webp', 1));
    });
    made.forEach((u) => { const m = /^data:([^;]+);base64,(.*)$/.exec(u), b = Buffer.from(m[2], 'base64'); is(b, m[1], 37, 21); for (let n = 0; n < Math.min(b.length, 700); n++) F.checkImage(b.subarray(0, n), m[1]); });
    const jpg = Buffer.from(made[1].split(',')[1], 'base64');
    const wrong = F.checkImage(jpg, 'image/png');
    h.assert(wrong.ok && wrong.type === 'image/jpeg' && wrong.matches === false && F.checkImage(jpg, 'image/jpg').matches, 'a JPEG named .png opens as a JPEG');
    const exif = Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, 11]), Buffer.from([0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1]), jpg.subarray(2)]);
    h.assert.equal(F.imageInfo(exif).width, 37);   /* not the size of the preview inside the camera details */
    const webp = fs.readFileSync(path.join(ROOT, 'assets/data/3d/thumbs/apple.webp'));
    h.assert(F.checkImage(webp, 'image/webp').ok, 'a shipped webp');
  },

  'svg: no scripts, handlers or outside addresses; our own icons come out unchanged': async ({ h, browser, base }) => {
    let err = null;
    try { F.svg('<svg/>'); } catch (e) { err = e; }
    h.assert(err && err.code === 'unavailable' && /not available/.test(err.message) && !F.canSvg(), 'Node says that it cannot check');
    const page = await (await browser.newContext()).newPage();
    const asked = [];
    await page.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(base) || /^(blob|data):/.test(u)) return r.continue(); asked.push(u); return r.abort(); });
    await page.goto(base + '/robots.txt');
    await page.addScriptTag({ url: base + '/assets/js/le-files.js' });
    const wrap = (s, attrs) => '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="20" height="20"' + (attrs || '') + '>' + s + '<rect width="5" height="5"/></svg>';
    const bs = chr(92);
    const hostile = {
      script: wrap('<script>fetch("https://evil.test")</script>'), onload: wrap('', ' onload="fetch(1)"'), foreign: wrap('<foreignObject><p xmlns="http://www.w3.org/1999/xhtml">evil.test</p></foreignObject>'),
      href: wrap('<use href="https://evil.test/a.svg#a"/>'), xlink: wrap('<use xlink:href="https://evil.test/a.svg#a"/>'), js: wrap('<use href="javascript:evil.test"/>'), bare: wrap('<use href="//evil.test/#a"/>'),
      image: wrap('<image href="http://evil.test/a.png" width="5" height="5"/>'), style: wrap('<rect style="background:url(https://evil.test/a)" width="1" height="1"/>'),
      fill: wrap('<rect fill="url(https://evil.test/a#b)" width="1" height="1"/>'), imports: wrap('<style>@import "https://evil.test/a.css"; rect { fill: url("https://evil.test/b") }</style>'),
      entity: '<!DOCTYPE svg [<!ENTITY x SYSTEM "https://evil.test">]>' + wrap('<text>&x;</text>'), broken: '<svg><g></svg>', html: '<p>evil.test</p>'
    };
    const escaped = wrap('<style>rect { fill: ' + bs + '75rl(https://evil.test/c#a); mask: ' + bs + '75rl(https://evil.test/d) }</style><rect style="filter:' + bs + '75rl(https://evil.test/e#f)" width="9" height="9"/>');
    const lucide = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/lucide.json'), 'utf8')).icons;
    const icons = Object.keys(lucide).filter((_, i) => i % 60 === 0).slice(0, 20).map((k) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + lucide[k].body + '</svg>');
    const out = await page.evaluate(async ({ hostile, icons, escaped }) => {
      const r = { hostile: {}, icons: icons.map((s) => window.LE.files.svg(s)), long: window.LE.files.svg('<svg xmlns="http://www.w3.org/2000/svg">' + '<g/>'.repeat(60000) + '</svg>') };
      const draw = (s) => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.getContext('2d').drawImage(i, 0, 0); document.body.appendChild(i); setTimeout(() => res(true), 150); }; i.onerror = () => res(false); i.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); });
      for (const k of Object.keys(hostile)) r.hostile[k] = window.LE.files.svg(hostile[k]);
      r.drawn = await draw(window.LE.files.svg(escaped));
      return r;
    }, { hostile, icons, escaped });
    Object.keys(hostile).forEach((k) => {
      h.assert(!/evil|script|foreignobject|onload|@import/i.test(out.hostile[k]), k + ' left ' + out.hostile[k]);
      h.assert(/^(entity|broken|html)$/.test(k) ? out.hostile[k] === '' : /<rect/.test(out.hostile[k]), k + ' keeps the harmless part: ' + out.hostile[k]);
    });
    h.assert(icons.length === 20, '20 icons');
    icons.forEach((s, i) => h.assert.equal(out.icons[i], s));
    h.assert(out.long === '', 'too long');
    /* A CSS escape gets past the text check, so what counts is that a drawn picture asks for nothing. */
    h.assert(out.drawn && !asked.length, 'drawn without asking anyone: ' + asked.join(' '));
  },

  'the browser gives the same answers for zips': async ({ h, browser, base }) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(base + '/robots.txt');
    await page.addScriptTag({ url: base + '/assets/js/le-files.js' });
    const photo = Buffer.alloc(2 * MB, 'photo');
    const run = (z) => page.evaluate(async (b64) => {
      const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      try { const o = await window.LE.files.unzip(u.buffer); return Object.keys(o).map((k) => k + ':' + o[k].length).join(); } catch (e) { return e.code; }
    }, z.toString('base64'));
    h.assert.equal(await run(zip([{ name: 'a', data: 'hello' }, { name: 'b', data: photo, method: 8 }])), 'a:5,b:' + photo.length);
    h.assert.equal(await run(zip([{ name: 'a', method: 8, raw: zlib.deflateRawSync(Buffer.alloc(100 * MB)), size: 1024 }])), 'bomb');
    h.assert.equal(await run(zip([{ name: 'a', method: 8, raw: zlib.deflateRawSync(photo).subarray(0, -9), size: photo.length }])), 'damaged');
    h.assert.equal(await run(zip([{ name: '../a', data: 'x' }])), 'unsafe');
  }
};

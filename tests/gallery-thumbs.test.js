'use strict';
/* Gallery thumbnails (assets/js/gallery/gallery-thumbs.js and its worker): sizes, the IndexedDB cache, priority by focus,
   header and EXIF reading, RAW previews, and the page fallback where OffscreenCanvas is missing. The page is a blank one:
   G.files.get and G.index.patch are stubbed, and every photo is made in the page (canvas, or bytes spliced by hand). */
const cases = {};

/* Runs in the page: the stubs and the file makers every case uses. */
function install() {
  const G = window.LEGallery;
  const T = window.T = { files: {}, items: {}, patches: [], order: [], events: [], progress: [] };
  G.files = { get(item) { T.order.push(item.key); const f = T.files[item.key]; return f ? Promise.resolve(f) : Promise.reject(new Error('gone')); } };
  G.index = {
    patch(key, f) { T.patches.push({ key, f }); if (T.items[key]) Object.assign(T.items[key], f); },
    get(key) { return T.items[key]; }
  };
  G.on('details', (d) => T.events.push(d.keys.slice()));
  G.on('details-progress', (d) => T.progress.push(d));

  T.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  T.until = async (fn, ms) => { const end = Date.now() + (ms || 15000); while (!fn()) { if (Date.now() > end) throw new Error('until: timed out: ' + fn); await T.sleep(15); } };
  T.canvas = (w, h, paint) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    if (paint) paint(x, w, h); else { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#e33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    return c;
  };
  T.blob = (w, h, type, paint, q) => new Promise((r) => T.canvas(w, h, paint).toBlob(r, type || 'image/jpeg', q === undefined ? 0.85 : q));
  T.bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
  T.add = (name, blob, extra) => {
    const key = 'f1:' + name;
    const item = Object.assign({ key, folder: 'f1', path: name, dir: '', name, ext: G.util.ext(name), type: G.util.typeOf(name), size: blob.size, mtime: 1700000000000, w: 0, h: 0, taken: 0, bad: '' }, extra || {});
    T.items[key] = item; T.files[key] = new File([blob], name, { type: '' });
    return item;
  };
  T.thumb = (item) => new Promise((res) => G.thumbs.load(item, (url, reason) => res({ url, reason })));
  /* The thumbnail's real size and two pixels (near the top and near the bottom of the middle column). */
  T.look = async (url) => {
    const blob = await (await fetch(url)).blob();
    const bm = await createImageBitmap(blob);
    const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
    const x = c.getContext('2d'); x.drawImage(bm, 0, 0);
    const px = (fx, fy) => Array.from(x.getImageData(Math.floor(bm.width * fx), Math.floor(bm.height * fy), 1, 1).data);
    return { w: bm.width, h: bm.height, type: blob.type, size: blob.size, top: px(0.5, 0.15), bottom: px(0.5, 0.85), left: px(0.15, 0.5), right: px(0.85, 0.5) };
  };
  /* A little-endian TIFF block: IFD0, an Exif IFD and a GPS IFD. Entries are [tag, type, value]; type 2 text,
     3 short, 4 long, 5 rationals ([[n, d], ...]). */
  T.tiff = (ifd0, exif, gps) => {
    const buf = new ArrayBuffer(4096), v = new DataView(buf), u = new Uint8Array(buf);
    const sz = (n) => 2 + n * 12 + 4;
    const o1 = 8 + sz(ifd0.length + 2), o2 = o1 + sz(exif.length);
    let data = o2 + sz(gps.length);
    u[0] = 0x49; u[1] = 0x49; v.setUint16(2, 42, true); v.setUint32(4, 8, true);
    const write = (off, entries) => {
      entries.sort((a, b) => a[0] - b[0]);
      v.setUint16(off, entries.length, true);
      entries.forEach((e, i) => {
        const p = off + 2 + i * 12; v.setUint16(p, e[0], true); v.setUint16(p + 2, e[1], true);
        if (e[1] === 2) {
          const s = e[2] + '\u0000'; v.setUint32(p + 4, s.length, true);
          let at = p + 8; if (s.length > 4) { at = data; v.setUint32(p + 8, data, true); data += s.length + (s.length & 1); }
          for (let k = 0; k < s.length; k++) u[at + k] = s.charCodeAt(k);
        } else if (e[1] === 3) { v.setUint32(p + 4, 1, true); v.setUint16(p + 8, e[2], true); }
        else if (e[1] === 4) { v.setUint32(p + 4, 1, true); v.setUint32(p + 8, e[2], true); }
        else if (e[1] === 5) {
          v.setUint32(p + 4, e[2].length, true); v.setUint32(p + 8, data, true);
          e[2].forEach((r) => { v.setUint32(data, r[0], true); v.setUint32(data + 4, r[1], true); data += 8; });
        }
      });
    };
    write(8, ifd0.concat([[0x8769, 4, o1], [0x8825, 4, o2]]));
    write(o1, exif);
    write(o2, gps);
    return u.slice(0, data);
  };
  T.exifTiff = (orient) => T.tiff(
    [[0x010F, 2, 'TestCam Co'], [0x0110, 2, 'Model X-1'], [0x0112, 3, orient], [0x0132, 2, '2020:01:01 00:00:00']],
    [[0x829A, 5, [[1, 250]]], [0x829D, 5, [[28, 10]]], [0x8827, 3, 400], [0x9003, 2, '2023:07:14 16:45:09'], [0x920A, 5, [[50, 1]]], [0xA434, 2, 'Fifty f/1.8']],
    [[0x0001, 2, 'N'], [0x0002, 5, [[48, 1], [51, 1], [2960, 100]]]]);
  /* Puts an EXIF APP1 segment (and `junk` unknown 64 KB segments, to push the size past the first read) after the start marker. */
  T.withExif = async (jpegBlob, tiff, junk) => {
    const j = await T.bytes(jpegBlob), parts = [j.subarray(0, 2)];
    const len = tiff.length + 8;
    parts.push(new Uint8Array([0xFF, 0xE1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]), tiff);
    for (let i = 0; i < (junk || 0); i++) { const seg = new Uint8Array(65535); seg[0] = 0xFF; seg[1] = 0xEB; seg[2] = 0xFF; seg[3] = 0xFD; seg.fill(0x41, 4); parts.push(seg); }
    parts.push(j.subarray(2));
    return new Blob(parts);
  };
  /* Left half red, right half blue: after orientation 6 (turn a quarter clockwise) red is on top. */
  T.halves = (x, w, h) => { x.fillStyle = '#f00'; x.fillRect(0, 0, w / 2, h); x.fillStyle = '#00f'; x.fillRect(w / 2, 0, w / 2, h); };
  T.isRed = (p) => p[0] > 180 && p[1] < 90 && p[2] < 90;
  T.isBlue = (p) => p[2] > 180 && p[0] < 90 && p[1] < 90;
}

async function setup(page, base, opts) {
  opts = opts || {};
  if (opts.noOffscreen) {
    await page.evaluate(() => {
      try { delete window.OffscreenCanvas; } catch (e) { /* not configurable */ }
      if (typeof OffscreenCanvas !== 'undefined') window.OffscreenCanvas = undefined;
      window.__workers = 0;
      const W = window.Worker;
      window.Worker = function (u) { window.__workers++; return new W(u); };
    });
  }
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-core.js' });
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-thumbs.js' });
  await page.evaluate(install);
  if (opts.workers) await page.evaluate((n) => window.LEGallery.thumbs.setWorkers(n), opts.workers);
}
async function fresh(browser, base, h, opts) {
  const page = await h.open(browser, base, '/404-not-a-page', 'desktop');
  await setup(page, base, opts);
  return page;
}
/* The 404 page's own console noise is not ours. */
function ours(page) { return page.errors.filter((e) => !/404|Failed to load resource/i.test(e)); }

cases['worker thumbnail: longest side 320, WebP, details patched to the index'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const wide = T.add('wide.jpg', await T.blob(1200, 800)), tall = T.add('tall.jpg', await T.blob(600, 1500)), small = T.add('small.jpg', await T.blob(200, 100));
    const a = await T.thumb(wide), b = await T.thumb(tall), c = await T.thumb(small);
    await T.until(() => T.events.length > 0);
    return { a: await T.look(a.url), b: await T.look(b.url), c: await T.look(c.url), stats: G.thumbs.stats(), wide, cached: G.thumbs.cached(wide.key) === a.url,
      events: T.events.reduce((x, y) => x.concat(y), []), miss: G.thumbs.cached('f1:nope') };
  });
  h.assert.equal(r.stats.mode, 'worker', 'thumbnails are made in a worker');
  h.assert.equal(r.a.w + 'x' + r.a.h, '320x213', 'landscape thumbnail size');
  h.assert.equal(r.b.w + 'x' + r.b.h, '128x320', 'portrait thumbnail size');
  h.assert.equal(r.c.w + 'x' + r.c.h, '200x100', 'a small photo is not enlarged');
  h.assert.equal(r.a.type, 'image/webp', 'thumbnail type');
  h.assert(r.a.size < 40000, 'thumbnail is small: ' + r.a.size);
  h.assert.equal(r.wide.w + 'x' + r.wide.h, '1200x800', 'picture size patched');
  h.assert.equal(r.wide.details, 1, 'details flag patched');
  h.assert.equal(r.wide.exif, null, 'no camera details in a canvas JPEG');
  h.assert(r.cached, 'cached(key) gives the same object URL');
  h.assert.equal(r.miss, null, 'cached() of an unknown key');
  h.assert(r.events.indexOf('f1:wide.jpg') >= 0, 'details event names the key');
  h.assert.equal(r.stats.made, 3, 'made count');
  h.assert.equal(ours(page).length, 0, 'console errors: ' + ours(page).join(' | '));
};

cases['EXIF: date taken, camera, lens, orientation 6 and GPS presence; the thumbnail is upright'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const T = window.T;
    const item = T.add('turned.jpg', await T.withExif(await T.blob(400, 200, 'image/jpeg', T.halves, 0.95), T.exifTiff(6)));
    const t = await T.thumb(item), look = await T.look(t.url);
    return { item, look, red: T.isRed(look.top), blue: T.isBlue(look.bottom), want: new Date(2023, 6, 14, 16, 45, 9).getTime(), json: JSON.stringify(item) };
  });
  h.assert.equal(r.look.w + 'x' + r.look.h, '160x320', 'thumbnail is portrait');
  h.assert(r.red && r.blue, 'thumbnail is upright (red on top, blue below): ' + JSON.stringify([r.look.top, r.look.bottom]));
  h.assert.equal(r.item.w + 'x' + r.item.h, '200x400', 'size is swapped for orientation 6');
  h.assert.equal(r.item.taken, r.want, 'DateTimeOriginal as local time');
  const e = r.item.exif;
  h.assert.equal(e.make, 'TestCam Co'); h.assert.equal(e.model, 'Model X-1'); h.assert.equal(e.lens, 'Fifty f/1.8');
  h.assert.equal(e.iso, 400); h.assert.equal(e.fnum, 2.8); h.assert.equal(e.exp, 0.004); h.assert.equal(e.focal, 50);
  h.assert.equal(e.orient, 6); h.assert.equal(e.gps, true);
  h.assert(!/48|2960|29\.6/.test(JSON.stringify(e)), 'no coordinates are kept: ' + JSON.stringify(e));
};

cases['every orientation 2 to 8 comes out upright, and a big EXIF block needs a second read'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const T = window.T, out = [];
    /* Four quadrants: which colour ends top-left tells the orientation was applied. */
    const quad = (x, w, h) => { [['#f00', 0, 0], ['#0f0', 1, 0], ['#00f', 0, 1], ['#ff0', 1, 1]].forEach((q) => { x.fillStyle = q[0]; x.fillRect(q[1] * w / 2, q[2] * h / 2, w / 2, h / 2); }); };
    const base = await T.blob(400, 240, 'image/jpeg', quad, 0.95);
    for (let o = 1; o <= 8; o++) {
      const item = T.add('o' + o + '.jpg', await T.withExif(base, T.exifTiff(o)));
      const t = await T.thumb(item);
      const blob = await (await fetch(t.url)).blob(), bm = await createImageBitmap(blob);
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0);
      const name = (fx, fy) => { const p = x.getImageData(Math.floor(bm.width * fx), Math.floor(bm.height * fy), 1, 1).data; return (p[0] > 128 ? 'R' : '') + (p[1] > 128 ? 'G' : '') + (p[2] > 128 ? 'B' : ''); };
      out.push({ o, size: bm.width + 'x' + bm.height, tl: name(0.25, 0.25), tr: name(0.75, 0.25), bl: name(0.25, 0.75) });
    }
    const big = T.add('bigexif.jpg', await T.withExif(await T.blob(640, 360), T.exifTiff(1), 5));
    await window.LEGallery.thumbs.details([big]);
    return { out, big, size: T.files[big.key].size };
  });
  /* raw picture: R G / B Y(RG). Where each raw corner lands, per the EXIF definition. */
  const want = { 1: ['R', 'G', 'B'], 2: ['G', 'R', 'RG'], 3: ['RG', 'B', 'G'], 4: ['B', 'RG', 'R'], 5: ['R', 'B', 'G'], 6: ['B', 'R', 'RG'], 7: ['RG', 'G', 'B'], 8: ['G', 'RG', 'R'] };
  r.out.forEach((x) => {
    h.assert.equal(x.size, x.o >= 5 ? '192x320' : '320x192', 'size for orientation ' + x.o);
    h.assert.equal([x.tl, x.tr, x.bl].join(','), want[x.o].join(','), 'corners for orientation ' + x.o);
  });
  h.assert(r.size > 300000, 'the header is past the first 256 KB');
  h.assert.equal(r.big.w + 'x' + r.big.h, '640x360', 'size found on the second read');
  h.assert.equal(r.big.exif && r.big.exif.make, 'TestCam Co', 'EXIF still read');
};

cases['cache: a second visit makes nothing; a changed file (new signature) is made again'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const first = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const item = T.add('keep.jpg', await T.blob(900, 600));
    await T.thumb(item);
    await T.sleep(700);   /* writes are batched */
    const rec = await G.db.get('thumbs', item.key);
    return { made: G.thumbs.stats().made, rec: rec && { sig: rec.sig, tw: rec.tw, th: rec.th, size: rec.blob.size, at: rec.at }, sig: item.size + ':' + item.mtime };
  });
  h.assert.equal(first.made, 1);
  h.assert(first.rec, 'record is in IndexedDB');
  h.assert.equal(first.rec.sig, first.sig, 'signature is size:mtime');
  h.assert.equal(first.rec.tw + 'x' + first.rec.th, '320x213');

  const page2 = await page.context().newPage();
  await page2.goto(base + '/404-not-a-page');
  await setup(page2, base);
  const second = await page2.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const item = T.add('keep.jpg', await T.blob(900, 600), { details: 1 });
    const rec = await G.db.get('thumbs', item.key);
    item.size = +rec.sig.split(':')[0];   /* the canvas may not give the same bytes twice; the cache only knows the signature */
    const a = await T.thumb(item);
    const hit = { url: !!a.url, stats: G.thumbs.stats(), gets: T.order.length, look: await T.look(a.url) };
    item.mtime += 5000;
    const b = await T.thumb(item);
    await T.sleep(700);
    const rec2 = await G.db.get('thumbs', item.key);
    return { hit, again: { url: !!b.url, differs: b.url !== a.url, stats: G.thumbs.stats(), gets: T.order.length, sig: rec2.sig, want: item.size + ':' + item.mtime, old: G.thumbs.cached(item.key) === b.url } };
  });
  h.assert(second.hit.url, 'thumbnail came from the cache');
  h.assert.equal(second.hit.stats.made, 0, 'no worker job on a cache hit');
  h.assert.equal(second.hit.stats.hits, 1, 'counted as a hit');
  h.assert.equal(second.hit.gets, 0, 'the file was not even opened');
  h.assert.equal(second.hit.look.w, 320);
  h.assert.equal(second.again.stats.made, 1, 'a stale signature is made again');
  h.assert(second.again.differs && second.again.old, 'the new thumbnail replaced the old URL');
  h.assert.equal(second.again.sig, second.again.want, 'the record carries the new signature');
};

cases['focus: what is on screen is made first, nearest first'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h, { workers: 1 });
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const blob = await T.blob(300, 200), items = [];
    for (let i = 0; i < 40; i++) items.push(T.add('p' + i + '.jpg', blob));
    let done = 0;
    items.forEach((it) => G.thumbs.load(it, () => { done++; }));
    G.thumbs.focus([33, 32, 34, 31, 35, 30].map((i) => items[i].key));
    await T.until(() => done === 40);
    return { order: T.order.map((k) => +k.replace(/\D+/g, '').slice(1)), stats: G.thumbs.stats() };
  });
  h.assert.equal(r.order.slice(0, 6).join(','), '33,32,34,31,35,30', 'focus order');
  h.assert.equal(r.order.length, 40, 'each made once');
  h.assert.equal(r.stats.workers, 1);
};

cases['500 queued: a focus change drops far jobs, and a dropped tile still hears back when it comes into focus'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h, { workers: 1 });
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const blob = await T.blob(640, 480), items = [], got = {};
    for (let i = 0; i < 500; i++) items.push(T.add('q' + i + '.jpg', blob));
    const keys = items.map((it) => it.key), n = (k) => +k.slice(4).replace('.jpg', '');
    let long = 0;
    try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => { long = Math.max(long, e.duration); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { /* not supported */ }
    await T.sleep(50); long = 0;
    items.forEach((it) => G.thumbs.load(it, (url) => { got[it.key] = url; }));
    G.thumbs.focus(keys.slice(0, 20));
    await T.until(() => G.thumbs.stats().queued + G.thumbs.stats().parked > 300 && T.order.length >= 3);
    const before = G.thumbs.stats(), at = T.order.length;
    G.thumbs.focus(keys.slice(400, 420));
    const after = G.thumbs.stats();
    await T.until(() => keys.slice(400, 420).every((k) => got[k]));
    const next = T.order.slice(at, at + 20).map(n);
    await T.until(() => { const s = G.thumbs.stats(); return s.queued === 0 && s.running === 0; });
    const settled = G.thumbs.stats(), made = T.order.length, far = !!got[keys[200]];
    G.thumbs.focus([keys[200]]);
    await T.until(() => got[keys[200]]);
    return { before, after, next, settled, made, far, revived: !!got[keys[200]], long };
  });
  h.assert(r.after.queued <= 20 + 48, 'only the focus and a few neighbours stay queued: ' + r.after.queued);
  h.assert(r.after.dropped >= 300, 'far jobs were dropped: ' + r.after.dropped);
  h.assert(r.next.every((i) => i >= 400 && i < 420), 'the new focus goes next: ' + r.next.join(','));
  h.assert.equal(r.next.join(','), Array.from({ length: 20 }, (x, i) => 400 + i).join(','), 'in focus order');
  h.assert(r.made < 200, 'far thumbnails were not made: ' + r.made);
  h.assert(!r.far, 'photo 200 was far off and not made');
  h.assert(r.revived, 'its tile heard back once it came into focus');
  h.assert(r.long < 120, 'no long main-thread task while 500 tiles asked: ' + Math.round(r.long) + ' ms');
};

cases['callers share one job; cancel() silences only that caller'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const item = T.add('share.jpg', await T.blob(500, 400));
    const calls = [];
    const c1 = G.thumbs.load(item, (u) => calls.push('a'));
    G.thumbs.load(item, (u) => calls.push(u ? 'b' : 'b-null'));
    G.thumbs.load(item, (u) => calls.push('c'));
    c1();
    await T.until(() => calls.length >= 2);
    await T.sleep(100);
    /* Every caller cancelled before the job started and nothing in focus: no job at all. */
    const lone = T.add('lone.jpg', await T.blob(500, 400));
    G.thumbs.load(lone, () => calls.push('lone'))();
    await T.sleep(400);
    return { calls: calls.sort(), gets: T.order.slice(), made: G.thumbs.stats().made };
  });
  h.assert.equal(r.calls.join(','), 'b,c', 'callbacks');
  h.assert.equal(r.gets.join(','), 'f1:share.jpg', 'one read, and none for the cancelled photo');
  h.assert.equal(r.made, 1);
};

cases['header sizes: PNG, WebP (VP8, VP8L, VP8X), GIF, BMP, AVIF box; the bytes decide the type, not the name'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const le16 = (n) => [n & 255, n >> 8], le24 = (n) => [n & 255, (n >> 8) & 255, n >> 16], le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24], be32 = (n) => le32(n).reverse();
    const s = (t) => Array.from(t).map((c) => c.charCodeAt(0));
    const pad = (a, n) => new Blob([new Uint8Array(a.concat(new Array(Math.max(0, n - a.length)).fill(0)))]);
    const items = {
      png: T.add('a.png', await T.blob(123, 45, 'image/png')),
      lying: T.add('really-png.jpg', await T.blob(31, 17, 'image/png')),
      vp8: T.add('lossy.webp', await T.blob(77, 33, 'image/webp', null, 0.6)),
      vp8l: T.add('lossless.webp', await T.blob(52, 91, 'image/webp', null, 1)),
      vp8x: T.add('ext.webp', pad(s('RIFF').concat(le32(100), s('WEBP'), s('VP8X'), le32(10), [0, 0, 0, 0], le24(1999), le24(999)), 64)),
      gif: T.add('anim.gif', pad(s('GIF89a').concat(le16(640), le16(360), [0, 0, 0]), 64)),
      bmp: T.add('old.bmp', pad(s('BM').concat(le32(1000), [0, 0, 0, 0], le32(54), le32(40), le32(300), le32((-200) >>> 0), [1, 0, 24, 0]), 64)),
      avif: T.add('new.avif', pad(be32(24).concat(s('ftypavif'), [0, 0, 0, 0], s('avifmif1'), be32(40), s('meta'), [0, 0, 0, 0], be32(20), s('ispe'), [0, 0, 0, 0], be32(4032), be32(3024)), 128)),
      heic: T.add('phone.heic', pad(be32(24).concat(s('ftypheic'), [0, 0, 0, 0], s('heicmif1'), be32(20), s('ispe'), [0, 0, 0, 0], be32(3024), be32(4032)), 128)),
      junk: T.add('junk.jpg', pad([1, 2, 3, 4, 5, 6, 7, 8], 64)),
      seen: T.add('seen.png', await T.blob(10, 10, 'image/png'), { details: 1 })
    };
    await G.thumbs.details(Object.keys(items).map((k) => items[k]));
    const kinds = {};
    Object.keys(items).forEach((k) => { kinds[k] = { size: items[k].w + 'x' + items[k].h, type: items[k].type, details: items[k].details, exif: items[k].exif, taken: items[k].taken }; });
    await T.sleep(350);
    return { kinds, progress: T.progress.slice(), made: G.thumbs.stats().made, seenRead: T.order.indexOf(items.seen.key) >= 0, events: T.events.length };
  });
  const k = r.kinds;
  h.assert.equal(k.png.size, '123x45'); h.assert.equal(k.png.type, 'image/png');
  h.assert.equal(k.lying.size, '31x17'); h.assert.equal(k.lying.type, 'image/png', 'type follows the bytes');
  h.assert.equal(k.vp8.size, '77x33'); h.assert.equal(k.vp8l.size, '52x91'); h.assert.equal(k.vp8x.size, '2000x1000');
  h.assert.equal(k.gif.size, '640x360'); h.assert.equal(k.gif.type, 'image/gif');
  h.assert.equal(k.bmp.size, '300x200', 'top-down BMP height is negative in the file');
  h.assert.equal(k.avif.size, '4032x3024'); h.assert.equal(k.avif.type, 'image/avif');
  h.assert.equal(k.heic.size, '3024x4032'); h.assert.equal(k.heic.type, 'image/heic');
  h.assert.equal(k.junk.size, '0x0'); h.assert.equal(k.junk.details, 1, 'an unknown file is still marked as read');
  h.assert.equal(k.png.taken, 0); h.assert.equal(k.png.exif, null);
  h.assert(!r.seenRead, 'an item that already has details is not read again');
  h.assert.equal(r.made, 0, 'a details pass makes no thumbnail');
  const last = r.progress[r.progress.length - 1];
  h.assert(last && last.done === 10 && last.total === 10, 'details-progress ends at 10 of 10: ' + JSON.stringify(last));
  h.assert(r.events >= 1, 'details event was sent');
};

cases['an undecodable file answers "bad" once and is remembered; HEIC the browser cannot decode answers "heic"'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const noise = new Uint8Array(5000); for (let i = 0; i < noise.length; i++) noise[i] = (i * 131 + 7) & 255;
    const junk = T.add('junk.jpg', new Blob([noise]));
    const whole = await T.bytes(await T.blob(800, 500));
    const cut = T.add('cut.jpg', new Blob([whole.subarray(0, 700)]));
    const s = (t) => Array.from(t).map((c) => c.charCodeAt(0));
    const heic = T.add('phone.heic', new Blob([new Uint8Array([0, 0, 0, 24].concat(s('ftypheic'), [0, 0, 0, 0], s('heicmif1'), new Array(200).fill(0)))]));
    const gone = T.add('gone.jpg', new Blob([noise])); delete T.files[gone.key];
    const a = await T.thumb(junk), b = await T.thumb(cut), c = await T.thumb(heic), d = await T.thumb(gone);
    const gets = T.order.length;
    const again = await T.thumb(junk);
    await T.sleep(600);
    const rec = await G.db.get('thumbs', junk.key);
    return { a, b, c, d, again, sameGets: T.order.length === gets, cut, junk, gone, rec: rec && { reason: rec.reason, blob: rec.blob }, goneRec: await G.db.get('thumbs', gone.key), stats: G.thumbs.stats() };
  });
  h.assert.equal(r.a.url, null); h.assert.equal(r.a.reason, 'bad');
  h.assert.equal(r.b.reason, 'bad', 'a cut-off JPEG');
  h.assert.equal(r.cut.w + 'x' + r.cut.h, '800x500', 'its header was still read');
  h.assert.equal(r.cut.bad, 'bad', 'the item is marked');
  h.assert.equal(r.c.reason, 'heic');
  h.assert.equal(r.d.reason, 'bad', 'a file that is gone');
  h.assert.equal(r.again.reason, 'bad'); h.assert(r.sameGets, 'the second ask did not open the file again');
  h.assert(r.rec && r.rec.reason === 'bad' && !r.rec.blob, 'the failure is kept with the signature');
  h.assert(!r.goneRec && !r.gone.bad, 'a missing file is not remembered as a broken photo');
  h.assert.equal(ours(page).length, 0, 'console errors: ' + ours(page).join(' | '));
};

cases['camera RAW: the embedded JPEG preview becomes the thumbnail; none gives "raw"'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const tiff = T.tiff([[0x010F, 2, 'RawCam'], [0x0110, 2, 'R-9'], [0x0112, 3, 1]], [[0x9003, 2, '2022:03:04 05:06:07']], []);
    const filler = (n, seed) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * seed + (i >> 3)) & 255; return u; };
    const tiny = await T.blob(160, 120, 'image/jpeg', (x, w, h2) => { x.fillStyle = '#0a0'; x.fillRect(0, 0, w, h2); });
    const preview = await T.blob(1200, 800, 'image/jpeg', T.halves, 0.9);
    const nef = T.add('shot.nef', new Blob([tiff, filler(40000, 7), tiny, filler(300000, 13), preview, filler(200000, 29)]));
    const none = T.add('empty.cr2', new Blob([tiff, filler(100000, 11)]));
    /* The camera said "turn a quarter" in the RAW header; the preview has no orientation of its own. */
    const tiff6 = T.tiff([[0x010F, 2, 'RawCam'], [0x0112, 3, 6]], [], []);
    const turned = T.add('turned.arw', new Blob([tiff6, filler(5000, 3), preview, filler(5000, 5)]));
    const a = await T.thumb(nef), b = await T.thumb(none), c = await T.thumb(turned);
    const la = await T.look(a.url), lc = await T.look(c.url);
    return { la, lc, leftRed: T.isRed(la.left), rightBlue: T.isBlue(la.right), topRed: T.isRed(lc.top), bottomBlue: T.isBlue(lc.bottom), b, nef, none, turned, want: new Date(2022, 2, 4, 5, 6, 7).getTime() };
  });
  h.assert.equal(r.la.w + 'x' + r.la.h, '320x213', 'made from the large preview, not the tiny one');
  h.assert(r.leftRed && r.rightBlue, 'the preview picture');
  h.assert.equal(r.nef.type, 'image/x-raw'); h.assert.equal(r.nef.exif.make, 'RawCam'); h.assert.equal(r.nef.exif.model, 'R-9');
  h.assert.equal(r.nef.taken, r.want, 'date from the RAW header');
  h.assert.equal(r.nef.w + 'x' + r.nef.h, '1200x800');
  h.assert.equal(r.b.url, null); h.assert.equal(r.b.reason, 'raw'); h.assert.equal(r.none.bad, 'raw');
  h.assert.equal(r.lc.w + 'x' + r.lc.h, '213x320', 'turned as the RAW header says');
  h.assert(r.topRed && r.bottomBlue, 'turned the right way');
};

cases['page fallback: with no OffscreenCanvas the thumbnail is made on the page, upright, and no worker starts'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h, { noOffscreen: true });
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const plain = T.add('plain.jpg', await T.blob(1000, 500));
    const turned = T.add('turned.jpg', await T.withExif(await T.blob(400, 200, 'image/jpeg', T.halves, 0.95), T.exifTiff(6)));
    const png = T.add('p.png', await T.blob(90, 60, 'image/png'));
    const svg = T.add('v.svg', new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"><rect width="400" height="100" fill="#f00"/></svg>']));
    const junk = T.add('junk.jpg', new Blob([new Uint8Array(3000).fill(9)]));
    const a = await T.thumb(plain), b = await T.thumb(turned), c = await T.thumb(svg), d = await T.thumb(junk);
    await G.thumbs.details([png]);
    const lb = await T.look(b.url);
    return { caps: G.caps().offscreen, stats: G.thumbs.stats(), workers: window.__workers, la: await T.look(a.url), lb, lc: await T.look(c.url), d,
      up: T.isRed(lb.top) && T.isBlue(lb.bottom), plain, turned, png, svg };
  });
  h.assert.equal(r.caps, false, 'OffscreenCanvas is gone for this case');
  h.assert.equal(r.stats.mode, 'main'); h.assert.equal(r.workers, 0, 'no worker was started');
  h.assert.equal(r.la.w + 'x' + r.la.h, '320x160');
  h.assert.equal(r.lb.w + 'x' + r.lb.h, '160x320'); h.assert(r.up, 'upright');
  h.assert.equal(r.lc.w + 'x' + r.lc.h, '320x80', 'SVG is drawn on the page'); h.assert.equal(r.svg.type, 'image/svg+xml');
  h.assert.equal(r.d.reason, 'bad');
  h.assert.equal(r.plain.w + 'x' + r.plain.h, '1000x500'); h.assert.equal(r.turned.exif.model, 'Model X-1');
  h.assert.equal(r.png.w + 'x' + r.png.h, '90x60', 'details pass works on the page too');
  h.assert.equal(r.stats.made, 3);
};

cases['an SVG in worker mode is handed to the page; items events forget, move and trim the memory cache'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const svg = T.add('v.svg', new Blob(['<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="100" height="400"><rect width="100" height="400" fill="#00f"/></svg>']));
    const s = await T.thumb(svg), ls = await T.look(s.url);
    const blob = await T.blob(400, 300);
    const a = T.add('a.jpg', blob), b = T.add('b.jpg', blob);
    const ua = (await T.thumb(a)).url, ub = (await T.thumb(b)).url;
    await T.sleep(600);
    /* moved: the same URL answers under the new key */
    T.items['f1:a2.jpg'] = Object.assign({}, a, { key: 'f1:a2.jpg', name: 'a2.jpg', path: 'a2.jpg' }); T.files['f1:a2.jpg'] = T.files[a.key];
    G.emit('items', { folder: 'f1', added: [], changed: [], removed: [], moved: [[a.key, 'f1:a2.jpg']] });
    const moved = { old: G.thumbs.cached(a.key), now: G.thumbs.cached('f1:a2.jpg') === ua };
    /* changed: dropped from memory and from IndexedDB */
    G.emit('items', { folder: 'f1', added: [], changed: [b.key], removed: [], moved: [] });
    await T.sleep(200);
    const changed = { mem: G.thumbs.cached(b.key), db: await G.db.get('thumbs', b.key) };
    G.thumbs.forget(['f1:a2.jpg']);
    const forgot = G.thumbs.cached('f1:a2.jpg');
    /* the memory cache keeps the most recent ones only */
    G.thumbs.max = 3;
    const more = [];
    for (let i = 0; i < 6; i++) more.push(T.add('m' + i + '.jpg', blob));
    for (const it of more) await T.thumb(it);
    return { ls, mode: G.thumbs.stats().mode, moved, changed: { mem: changed.mem, db: !!changed.db }, forgot, cached: G.thumbs.stats().cached,
      oldest: G.thumbs.cached(more[0].key), newest: !!G.thumbs.cached(more[5].key) };
  });
  h.assert.equal(r.mode, 'worker'); h.assert.equal(r.ls.w + 'x' + r.ls.h, '80x320', 'SVG thumbnail');
  h.assert.equal(r.moved.old, null); h.assert(r.moved.now, 'the URL moved to the new key');
  h.assert.equal(r.changed.mem, null); h.assert(!r.changed.db, 'a changed file loses its stored thumbnail');
  h.assert.equal(r.forgot, null);
  h.assert.equal(r.cached, 3, 'memory cache is trimmed'); h.assert.equal(r.oldest, null); h.assert(r.newest);
};

cases['background fill makes the rest quietly, waits while paused, and keeps no object URLs'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h);
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    const blob = await T.blob(500, 300), items = [];
    for (let i = 0; i < 8; i++) items.push(T.add('bg' + i + '.jpg', blob));
    G.thumbs.pause();
    G.thumbs.fill(items);
    await T.sleep(700);
    const held = G.thumbs.stats().made;
    G.thumbs.resume();
    await T.until(() => G.thumbs.stats().made === 8);
    const s = G.thumbs.stats();
    await T.sleep(600);
    const keys = (await G.db.all('thumbs')).length;
    const before = T.order.length, t = await T.thumb(items[3]);
    return { held, s, keys, url: !!t.url, noRead: T.order.length === before, details: items.every((it) => it.details === 1) };
  });
  h.assert.equal(r.held, 0, 'nothing is made while paused');
  h.assert.equal(r.s.made, 8); h.assert.equal(r.s.cached, 0, 'no object URLs for thumbnails nobody shows');
  h.assert.equal(r.keys, 8, 'all are stored');
  h.assert(r.url && r.noRead, 'a later ask is a cache hit');
  h.assert(r.details, 'details were patched on the way');
};

cases['measure: a 12 megapixel photo (numbers for the report)'] = async ({ browser, base, h }) => {
  const page = await fresh(browser, base, h, { workers: 1 });
  const r = await page.evaluate(async () => {
    const G = window.LEGallery, T = window.T;
    /* Something like a photo: gradients and noise, so the JPEG is a realistic few megabytes. */
    const blob = await T.blob(4000, 3000, 'image/jpeg', (x, w, h2) => {
      const g = x.createLinearGradient(0, 0, w, h2); g.addColorStop(0, '#fc8'); g.addColorStop(0.5, '#4a7'); g.addColorStop(1, '#236'); x.fillStyle = g; x.fillRect(0, 0, w, h2);
      for (let i = 0; i < 6000; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,' + (30 + i % 50) + '%)'; x.fillRect((i * 7919) % w, (i * 104729) % h2, 40 + i % 90, 30 + i % 70); }
    }, 0.9);
    const items = [];
    for (let i = 0; i < 6; i++) items.push(T.add('big' + i + '.jpg', blob));
    const t0 = performance.now();
    await G.thumbs.details(items.slice(0, 3).map((it) => Object.assign({}, it, { key: it.key + '#d' })).map((it) => { T.files[it.key] = T.files[items[0].key]; T.items[it.key] = it; return it; }));
    const detailsMs = (performance.now() - t0) / 3;
    const t1 = performance.now();
    const all = await Promise.all(items.map((it) => T.thumb(it)));
    const wall = (performance.now() - t1) / items.length;
    return { bytes: blob.size, detailsMs, wall, stats: G.thumbs.stats(), ok: all.every((a) => a.url) };
  });
  h.assert(r.ok, 'all made');
  console.log('    12 MP JPEG ' + Math.round(r.bytes / 1024) + ' KB: thumb ' + Math.round(r.wall) + ' ms each (1 worker), ' + r.stats.avgBytes + ' bytes; details ' + r.detailsMs.toFixed(1) + ' ms each');
};

module.exports = cases;

'use strict';
/* Gallery bulk edits (assets/js/gallery/gallery-bulk.js): every step on real pictures made in the page, the four output
   modes, cancel, pause, carrying on after a reload, and failures that stay with their own photo. G.files and G.index
   (gallery-sync.js) are stood in for by an in-memory folder, so nothing touches a disk. */
const cases = {};

async function inject(page, base) {
  await page.evaluate(() => { document.documentElement.dataset.root = '/'; });
  for (const f of ['app.js', 'le-engine.js', 'gallery/gallery-core.js', 'gallery/gallery-bulk.js']) await page.addScriptTag({ url: base + '/assets/js/' + f });
  await page.waitForFunction(() => window.LE && LE.load && window.LEGallery && LEGallery.bulk);
  /* The in-memory folder and the helpers the cases share (window.T). */
  await page.evaluate(() => {
    const G = window.LEGallery, store = new Map();
    const keyOf = (folder, dir, name) => folder + ':' + (dir ? dir + '/' : '') + name;
    const itemOf = (folder, dir, name, blob) => ({ key: keyOf(folder, dir, name), folder, dir: dir || '', path: (dir ? dir + '/' : '') + name, name, ext: G.util.ext(name), type: G.util.typeOf(name), size: blob.size, mtime: 1, w: 0, h: 0 });
    const T = window.T = { store, writes: [], hang: null };
    G.index = { get: (k) => (store.get(k) || {}).item };
    G.files = {
      get: async (item) => { const r = store.get(item.key); if (!r) { const e = new Error('gone'); e.code = 'gone'; throw e; } return new File([r.blob], item.name, { type: r.blob.type }); },
      write: async (folder, dir, name, blob, o) => {
        if (T.hang && T.hang(name)) await new Promise(() => {});   /* a tab that closes mid-write */
        const conflict = (o && o.conflict) || 'fail';
        let n = name, k = 2;
        if (store.has(keyOf(folder, dir, n))) {
          if (conflict === 'fail') { const e = new Error('exists'); e.code = 'exists'; throw e; }
          if (conflict === 'keep-both') { const i = name.lastIndexOf('.'); while (store.has(keyOf(folder, dir, n))) n = name.slice(0, i) + ' (' + (k++) + ')' + name.slice(i); }
        }
        const item = itemOf(folder, dir, n, blob);
        store.set(item.key, { item, blob });
        T.writes.push({ key: item.key, conflict });
        return item;
      }
    };
    T.put = (name, blob, dir) => { const item = itemOf('f1', dir || '', name, blob); store.set(item.key, { item, blob }); return item.key; };
    /* A picture with a gradient and blocks, so compression has something to chew on and looks change it. */
    T.picture = async (w, h, type, seed) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c8553d'); g.addColorStop(0.5, '#588b8b'); g.addColorStop(1, '#f2d0a9');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { x.fillStyle = 'hsl(' + ((i * 47 + (seed || 0) * 13) % 360) + ',60%,50%)'; x.fillRect((i * 97) % w, (i * 61) % h, w / 9, h / 11); }
      return new Promise((r) => c.toBlob(r, type || 'image/jpeg', 0.92));
    };
    T.seed = async (n, w, h, type) => { const keys = []; const ext = { 'image/png': 'png', 'image/webp': 'webp' }[type] || 'jpg'; for (let i = 0; i < n; i++) keys.push(T.put('photo-' + (i + 1) + '.' + ext, await T.picture(w || 400, h || 300, type, i))); return keys; };
    T.info = async (blob) => { const b = await createImageBitmap(blob); const o = { w: b.width, h: b.height, type: blob.type, size: blob.size }; b.close(); return o; };
    T.pixels = async (blob) => { const b = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d'); x.drawImage(b, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    /* Mean absolute difference of two same-size pictures inside a rectangle given in fractions of the picture. */
    T.diff = (a, b, x0, y0, x1, y1) => {
      let sum = 0, n = 0;
      for (let y = Math.floor(y0 * a.height); y < Math.floor(y1 * a.height); y++) for (let x = Math.floor(x0 * a.width); x < Math.floor(x1 * a.width); x++) {
        const i = (y * a.width + x) * 4; sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n += 3;
      }
      return sum / n;
    };
    T.has = async (blob, text) => { const b = new Uint8Array(await blob.arrayBuffer()); outer: for (let i = 0; i + text.length <= b.length; i++) { for (let k = 0; k < text.length; k++) if (b[i + k] !== text.charCodeAt(k)) continue outer; return true; } return false; };
    /* A JPEG with a small Exif block (camera make "TestCam") spliced in right after the start marker. */
    T.withExif = async (jpeg) => {
      const b = new Uint8Array(await jpeg.arrayBuffer());
      const tiff = [0x49, 0x49, 0x2A, 0, 8, 0, 0, 0, 1, 0, 0x0F, 0x01, 2, 0, 8, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0, 0x54, 0x65, 0x73, 0x74, 0x43, 0x61, 0x6D, 0];
      const body = [0x45, 0x78, 0x69, 0x66, 0, 0].concat(tiff), len = body.length + 2;
      return new Blob([b.subarray(0, 2), new Uint8Array([0xFF, 0xE1, len >> 8, len & 255].concat(body)), b.subarray(2)], { type: 'image/jpeg' });
    };
    T.run = (spec, opts) => G.bulk.run(spec, opts).promise;
  });
}
async function boot(browser, base, h) {
  const page = await h.open(browser, base, '/404-not-a-page', 'desktop');
  page.errors.length = 0;   /* the 404 itself */
  await inject(page, base);
  return page;
}

cases['resize and convert to WebP as copies: size, type, names, originals untouched'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(3, 800, 600);
    const before = await Promise.all(keys.map((k) => T.store.get(k).blob.size));
    const seen = [];
    const res = await T.run({ keys, ops: [{ op: 'resize', w: 200, h: 200, fit: 'inside', noUpscale: true }, { op: 'convert', type: 'image/webp' }], output: { mode: 'copies', suffix: '-edited' } }, { onProgress: (p) => seen.push(p) });
    const outs = await Promise.all(res.outputs.map((k) => T.info(T.store.get(k).blob)));
    /* A second run never replaces the first copies. */
    const again = await T.run({ keys: [keys[0]], ops: [{ op: 'resize', w: 100, h: 100, fit: 'cover' }, { op: 'convert', type: 'image/webp' }], output: { mode: 'copies', suffix: '-edited' } });
    return { res, outs, seen, after: keys.map((k) => T.store.get(k).blob.size), before, again: again.outputs, againInfo: await T.info(T.store.get(again.outputs[0]).blob), conflicts: T.writes.map((w) => w.conflict), est: LEGallery.bulk.estimate({ keys, ops: [], output: { mode: 'copies' } }) };
  });
  h.assert.equal(r.res.status, 'done');
  h.assert.equal(r.res.outputs.join('|'), 'f1:photo-1-edited.webp|f1:photo-2-edited.webp|f1:photo-3-edited.webp');
  r.outs.forEach((o) => { h.assert.equal(o.w + 'x' + o.h, '200x150'); h.assert.equal(o.type, 'image/webp'); });
  h.assert.equal(r.after.join(), r.before.join(), 'originals untouched');
  h.assert.equal(r.seen.length, 3); h.assert(r.seen[2].done === 3 && r.seen[2].total === 3 && r.seen[2].ok && r.seen[2].output === 'f1:photo-3-edited.webp', JSON.stringify(r.seen[2]));
  h.assert.equal(r.again[0], 'f1:photo-1-edited (2).webp', 'keep-both');
  h.assert.equal(r.againInfo.w + 'x' + r.againInfo.h, '100x100', 'cover crops to the box');
  h.assert(r.conflicts.every((c) => c === 'keep-both'), 'never replace: ' + r.conflicts);
  h.assert(r.est.outputs === 3 && /3 new files next to the originals/.test(r.est.notes[0]), JSON.stringify(r.est));
  h.assert.noErrors(page);
};

cases['compress to a target size stays under it; quality compress shrinks the file'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(2, 1400, 1000);
    const a = await T.run({ keys: [keys[0]], ops: [{ op: 'compress', targetKB: 30 }], output: { mode: 'copies' } });
    const b = await T.run({ keys: [keys[1]], ops: [{ op: 'compress', quality: 40 }], output: { mode: 'copies', suffix: '-small' } });
    /* A target no quality setting can reach: fewer pixels, and it says so. */
    const c = await T.run({ keys: [keys[0]], ops: [{ op: 'compress', targetKB: 4 }], output: { mode: 'copies', suffix: '-tiny' } });
    return { a: await T.info(T.store.get(a.outputs[0]).blob), b: await T.info(T.store.get(b.outputs[0]).blob), orig: T.store.get(keys[1]).blob.size, bName: b.outputs[0],
      c: await T.info(T.store.get(c.outputs[0]).blob), cNotes: c.notices, failed: a.failed.concat(c.failed) };
  });
  h.assert(r.a.size <= 30 * 1024 && r.a.size > 8 * 1024, 'under 30 KB and not needlessly small: ' + r.a.size);
  h.assert.equal(r.a.w + 'x' + r.a.h + ' ' + r.a.type, '1400x1000 image/jpeg');
  h.assert(r.b.size < r.orig * 0.7, 'quality 40 is smaller: ' + r.b.size + ' of ' + r.orig);
  h.assert.equal(r.bName, 'f1:photo-2-small.jpg');
  h.assert(r.c.size <= 4 * 1024 && r.c.w < 1400, 'under 4 KB by size: ' + JSON.stringify(r.c));
  h.assert(/smaller in pixels/.test(r.cNotes.join(' ')), 'says so: ' + r.cNotes);
  h.assert.equal(r.failed.length, 0);
};

cases['rotate 90 swaps width and height; flip mirrors; a folder job keeps the names'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    /* Left half red, right half blue, as PNG so the colours are exact. */
    const c = document.createElement('canvas'); c.width = 300; c.height = 100; const x = c.getContext('2d');
    x.fillStyle = '#ff0000'; x.fillRect(0, 0, 150, 100); x.fillStyle = '#0000ff'; x.fillRect(150, 0, 150, 100);
    const key = T.put('flag.png', await new Promise((res) => c.toBlob(res, 'image/png')));
    const rot = await T.run({ keys: [key], ops: [{ op: 'rotate', deg: 90 }], output: { mode: 'folder', folder: 'f2', dir: 'out' } });
    const flip = await T.run({ keys: [key], ops: [{ op: 'rotate', deg: 0, flip: 'h' }], output: { mode: 'copies' } });
    const pr = await T.pixels(T.store.get(rot.outputs[0]).blob), pf = await T.pixels(T.store.get(flip.outputs[0]).blob);
    const at = (p, px, py) => { const i = (py * p.width + px) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2]].join(); };
    return { rot: rot.outputs[0], rw: pr.width, rh: pr.height, top: at(pr, 50, 20), bottom: at(pr, 50, 280), fl: at(pf, 20, 50), fr: at(pf, 280, 50), type: T.store.get(rot.outputs[0]).blob.type };
  });
  h.assert.equal(r.rot, 'f2:out/flag.png', 'folder mode: same name, chosen folder');
  h.assert.equal(r.rw + 'x' + r.rh, '100x300');
  h.assert.equal(r.top + ' ' + r.bottom, '255,0,0 0,0,255', 'clockwise: the left side ends up on top');
  h.assert.equal(r.fl + ' ' + r.fr, '0,0,255 255,0,0', 'mirrored');
  h.assert.equal(r.type, 'image/png', 'a PNG stays a PNG');
};

cases['strip removes EXIF without re-encoding; other jobs keep the camera details in JPEGs'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const plainJpeg = await T.picture(600, 400), tagged = await T.withExif(plainJpeg);
    const key = T.put('camera.jpg', tagged);
    const strip = await T.run({ keys: [key], ops: [{ op: 'strip' }], output: { mode: 'copies', suffix: '-clean' } });
    const kept = await T.run({ keys: [key], ops: [{ op: 'resize', w: 300 }], output: { mode: 'copies', suffix: '-small' } });
    const both = await T.run({ keys: [key], ops: [{ op: 'resize', w: 300 }, { op: 'strip' }], output: { mode: 'copies', suffix: '-small-clean' } });
    const sb = T.store.get(strip.outputs[0]).blob, kb = T.store.get(kept.outputs[0]).blob, bb = T.store.get(both.outputs[0]).blob;
    const scan = async (b) => LE.privacy.scanData(new Uint8Array(await b.arrayBuffer()));
    return { src: await T.has(tagged, 'Exif'), strip: await T.has(sb, 'Exif'), stripCam: await T.has(sb, 'TestCam'), same: LE.privacy.sameBytes(await scan(tagged), await scan(sb)),
      kept: await T.has(kb, 'TestCam'), keptInfo: await T.info(kb), both: await T.has(bb, 'Exif'), bothInfo: await T.info(bb),
      privacyLoaded: !!document.querySelector('script[src$="le-privacy.js"]'), carryLoaded: !!document.querySelector('script[src$="le-meta-carry.js"]'), failed: strip.failed.concat(kept.failed, both.failed) };
  });
  h.assert.equal(JSON.stringify(r.failed), '[]');
  h.assert(r.src, 'the fixture has an Exif block');
  h.assert(!r.strip && !r.stripCam, 'no Exif marker after strip');
  h.assert(r.same, 'the picture data is byte for byte the same (lossless)');
  h.assert(r.kept && r.keptInfo.w === 300, 'a resized JPEG keeps the camera details');
  h.assert(!r.both && r.bothInfo.w === 300, 'resize + strip: re-encoded, nothing carried');
  h.assert(r.privacyLoaded && r.carryLoaded, 'engines came on demand');
};

cases['watermark changes the chosen corner only; tile covers the photo'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#204060'; x.fillRect(0, 0, 800, 600);
    const key = T.put('flat.png', await new Promise((res) => c.toBlob(res, 'image/png')));
    const src = await T.pixels(T.store.get(key).blob);
    const one = async (pos) => { const res = await T.run({ keys: [key], ops: [{ op: 'watermark', text: 'JustEdit', pos, size: 0.06, opacity: 0.9, color: '#ffffff' }], output: { mode: 'copies', suffix: '-' + pos } }); return T.pixels(T.store.get(res.outputs[0]).blob); };
    const br = await one('br'), tl = await one('tl'), tile = await one('tile');
    const q = (p) => ({ tl: T.diff(src, p, 0, 0, 0.5, 0.3), tr: T.diff(src, p, 0.5, 0, 1, 0.3), bl: T.diff(src, p, 0, 0.7, 0.5, 1), br: T.diff(src, p, 0.5, 0.7, 1, 1) });
    return { br: q(br), tl: q(tl), tile: q(tile) };
  });
  h.assert(r.br.br > 1 && r.br.tl === 0 && r.br.tr === 0 && r.br.bl === 0, 'bottom right only: ' + JSON.stringify(r.br));
  h.assert(r.tl.tl > 1 && r.tl.br === 0, 'top left only: ' + JSON.stringify(r.tl));
  h.assert(r.tile.tl > 0.3 && r.tile.tr > 0.3 && r.tile.bl > 0.3 && r.tile.br > 0.3, 'tiled everywhere: ' + JSON.stringify(r.tile));
};

cases['a look changes the pixels; an unknown look fails with a plain message; LOOKS lists real looks'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const [key] = await T.seed(1, 500, 400, 'image/png');
    const looks = LEGallery.bulk.LOOKS();
    const res = await T.run({ keys: [key], ops: [{ op: 'look', id: 'bleach-steel' }], output: { mode: 'copies' } });
    const a = await T.pixels(T.store.get(key).blob), b = await T.pixels(T.store.get(res.outputs[0]).blob);
    const bad = await T.run({ keys: [key], ops: [{ op: 'look', id: 'no-such-look-anywhere' }], output: { mode: 'copies' } });
    return { looks, real: looks.every((l) => l.name && l.group && LE.recipes.find(l.id)), diff: T.diff(a, b, 0, 0, 1, 1), w: b.width, bad: bad.failed, badOut: bad.outputs.length, failed: res.failed };
  });
  h.assert.equal(JSON.stringify(r.failed), '[]');
  h.assert(r.looks.length >= 8 && r.real, 'a list of looks that exist: ' + r.looks.length);
  h.assert(r.diff > 3 && r.w === 500, 'the look changed the picture: ' + r.diff);
  h.assert(r.bad.length === 1 && r.badOut === 0 && /look is not available/.test(r.bad[0].error), JSON.stringify(r.bad));
};

cases['an Expert look goes through the effect renderer'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const [key] = await T.seed(1, 500, 400, 'image/png');
    const res = await T.run({ keys: [key], ops: [{ op: 'look', id: 'x-noir' }], output: { mode: 'copies' } });
    if (res.failed.length) return { failed: res.failed, gl: !!document.createElement('canvas').getContext('webgl2') };
    const a = await T.pixels(T.store.get(key).blob), b = await T.pixels(T.store.get(res.outputs[0]).blob);
    let chroma = 0; for (let i = 0; i < b.data.length; i += 4 * 97) chroma += Math.abs(b.data[i] - b.data[i + 1]) + Math.abs(b.data[i + 1] - b.data[i + 2]);
    return { diff: T.diff(a, b, 0, 0, 1, 1), chroma: chroma / (b.data.length / (4 * 97)), listed: (await LEGallery.bulk.loadLooks()).filter((l) => /^(x-|pro-)/.test(l.id)).length };
  });
  if (r.failed && !r.gl) { console.log('skip: no WebGL2 in this browser, the effect renderer cannot draw'); return; }
  h.assert(!r.failed, 'x-noir drew: ' + JSON.stringify(r.failed));
  h.assert(r.diff > 3 && r.chroma < 12, 'black and white now: diff ' + r.diff + ', colour left ' + r.chroma);
  h.assert(r.listed >= 8, 'Expert and pro looks join the list once loaded: ' + r.listed);
};

cases['cancel part way stops, keeps what was written and reports the rest'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(6);
    let job; const seen = [];
    job = LEGallery.bulk.run({ keys, ops: [{ op: 'resize', w: 100 }], output: { mode: 'copies' } }, { onProgress: (p) => { seen.push(p.key); if (seen.length === 2) job.cancel(); } });
    const res = await job.promise;
    return { res, state: job.state, written: T.writes.length, pending: (await LEGallery.bulk.pending()).length };
  });
  h.assert.equal(r.res.status + ' ' + r.state, 'cancelled cancelled');
  h.assert.equal(r.res.outputs.length + ' ' + r.written, '2 2', 'the two finished photos stay');
  h.assert.equal(r.res.skipped.join('|'), 'f1:photo-3.jpg|f1:photo-4.jpg|f1:photo-5.jpg|f1:photo-6.jpg');
  h.assert.equal(r.pending, 0, 'a cancelled job is not offered again');
};

cases['pause holds the queue, resume finishes it'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(4);
    let job; let n = 0;
    job = LEGallery.bulk.run({ keys, ops: [{ op: 'resize', w: 100 }], output: { mode: 'copies' } }, { onProgress: () => { if (++n === 1) job.pause(); } });
    await new Promise((res) => setTimeout(res, 700));
    const held = { n, state: job.state, stored: (await LEGallery.db.get('jobs', job.id)).status, writes: T.writes.length };
    job.resume();
    const res = await job.promise;
    return { held, res, state: job.state };
  });
  h.assert.equal(JSON.stringify(r.held), JSON.stringify({ n: 1, state: 'paused', stored: 'paused', writes: 1 }));
  h.assert.equal(r.res.outputs.length + ' ' + r.res.status + ' ' + r.state, '4 done done');
};

cases['a job the tab closed on is listed after a reload and carries on with the photos left'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const id = await page.evaluate(async () => {
    const keys = await T.seed(4);
    T.hang = (name) => /photo-3/.test(name);   /* the third write never returns: the tab "closes" there */
    const job = LEGallery.bulk.run({ keys, ops: [{ op: 'resize', w: 100 }], output: { mode: 'copies' } });
    job.promise.catch(() => {});
    await new Promise((res) => { const t = setInterval(() => { if (T.writes.length === 2) { clearInterval(t); setTimeout(res, 150); } }, 20); });
    /* The same tab does not offer its own running job. */
    if ((await LEGallery.bulk.pending()).length) throw new Error('a live job was listed as pending');
    return job.id;
  });
  await page.goto(base + '/404-not-a-page', { waitUntil: 'networkidle' });
  await inject(page, base);
  const r = await page.evaluate(async (id) => {
    const keys = await T.seed(4);
    const pending = await LEGallery.bulk.pending();
    const seen = [];
    const job = LEGallery.bulk.resume(id, { onProgress: (p) => seen.push(p.key + ' ' + p.done + '/' + p.total) });
    const res = await job.promise;
    return { pending: pending.map((p) => ({ id: p.id, status: p.status, done: p.done.length, left: p.left, resumable: p.resumable })), seen, written: T.writes.map((w) => w.key), status: res.status, after: (await LEGallery.bulk.pending()).length, keys };
  }, id);
  h.assert.equal(JSON.stringify(r.pending), JSON.stringify([{ id, status: 'running', done: 2, left: 2, resumable: true }]));
  h.assert.equal(r.seen.join('|'), 'f1:photo-3.jpg 3/4|f1:photo-4.jpg 4/4', 'only the photos left');
  h.assert.equal(r.written.join('|'), 'f1:photo-3-edited.jpg|f1:photo-4-edited.jpg');
  h.assert.equal(r.status + ' ' + r.after, 'done 0');
};

cases['download gives one ZIP (or the single file) and cannot carry on after a reload'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(3);
    const zip = await T.run({ keys, ops: [{ op: 'resize', w: 120 }], output: { mode: 'download', name: 'Trip' } });
    const one = await T.run({ keys: [keys[0]], ops: [{ op: 'convert', type: 'image/png' }], output: { mode: 'download' } });
    const head = new Uint8Array(await zip.blob.slice(0, 4).arrayBuffer());
    const text = new TextDecoder('latin1').decode(await zip.blob.arrayBuffer());
    /* A stored download job left by a closed tab. */
    await LEGallery.db.put('jobs', { id: 'job-old', spec: { keys, ops: [], output: { mode: 'download' } }, total: 3, done: [keys[0]], failed: [], outputs: [], at: 1, status: 'running', resumable: false });
    const pend = await LEGallery.bulk.pending();
    const err = await LEGallery.bulk.resume('job-old').promise.then(() => null, (e) => ({ code: e.code, message: e.message }));
    await LEGallery.bulk.discard('job-old');
    return { name: zip.name, type: zip.blob.type, head: Array.from(head).join(), names: ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg'].every((n) => text.includes(n)), writes: T.writes.length,
      one: { name: one.name, type: one.blob.type }, pend: pend.map((p) => [p.id, p.resumable, !!p.note]), err, after: (await LEGallery.bulk.pending()).length };
  });
  h.assert.equal(r.name + ' ' + r.type + ' ' + r.head, 'Trip.zip application/zip 80,75,3,4');
  h.assert(r.names, 'every photo is in the ZIP');
  h.assert.equal(r.writes, 0, 'nothing is written to a folder');
  h.assert.equal(JSON.stringify(r.one), JSON.stringify({ name: 'photo-1.png', type: 'image/png' }));
  h.assert.equal(JSON.stringify(r.pend), JSON.stringify([['job-old', false, true]]));
  h.assert(r.err && r.err.code === 'not-resumable', JSON.stringify(r.err));
  h.assert.equal(r.after, 0, 'discard removes it');
};

cases['replace needs confirmed: true; a changed type keeps the original'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(2, 600, 400);
    const size = T.store.get(keys[0]).blob.size;
    const spec = { keys: [keys[0]], ops: [{ op: 'resize', w: 150 }], output: { mode: 'replace' } };
    const no = await T.run(spec).then(() => null, (e) => ({ code: e.code, message: e.message }));
    const untouched = T.store.get(keys[0]).blob.size === size && T.writes.length === 0;
    const yes = await T.run(Object.assign({ confirmed: true }, spec));
    const conv = await T.run({ confirmed: true, keys: [keys[1]], ops: [{ op: 'convert', type: 'image/webp' }], output: { mode: 'replace' } });
    return { no, untouched, yes: yes.outputs, info: await T.info(T.store.get(keys[0]).blob), writes: T.writes, conv: conv.outputs, convFile: conv.files[0], convNotes: conv.notices, origStill: (await T.info(T.store.get(keys[1]).blob)).type };
  });
  h.assert(r.no && r.no.code === 'confirm' && r.untouched, 'rejected before any work: ' + JSON.stringify(r.no));
  h.assert.equal(r.yes[0] + ' ' + r.info.w, 'f1:photo-1.jpg 150', 'the original now holds the edit');
  h.assert.equal(JSON.stringify(r.writes), JSON.stringify([{ key: 'f1:photo-1.jpg', conflict: 'replace' }, { key: 'f1:photo-2.webp', conflict: 'keep-both' }]));
  h.assert(r.convFile.keptOriginal && /original was kept/.test(r.convNotes.join(' ')) && r.origStill === 'image/jpeg', 'convert in replace mode keeps the original and says so');
};

cases['a broken file fails alone with a plain message'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const keys = await T.seed(2);
    const broken = T.put('broken.jpg', new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8])], { type: 'image/jpeg' }));
    const seen = [];
    const res = await T.run({ keys: [keys[0], broken, 'f1:never-there.jpg', keys[1]], ops: [{ op: 'resize', w: 100 }], output: { mode: 'copies' } }, { onProgress: (p) => seen.push([p.ok, p.done]) });
    const bad = await T.run({ keys, ops: [{ op: 'sharpen-everything' }], output: { mode: 'copies' } }).then(() => null, (e) => e.code);
    return { res, seen, bad };
  });
  h.assert.equal(r.res.status + ' ' + r.res.done, 'done 2');
  h.assert.equal(r.res.outputs.join('|'), 'f1:photo-1-edited.jpg|f1:photo-2-edited.jpg', 'the photos around it still finish');
  h.assert.equal(r.res.failed.map((f) => f.key).join('|'), 'f1:broken.jpg|f1:never-there.jpg');
  r.res.failed.forEach((f) => h.assert(f.error && !/Error|undefined|—/.test(f.error), 'plain words: ' + f.error));
  h.assert.equal(JSON.stringify(r.seen), JSON.stringify([[true, 1], [false, 2], [false, 3], [true, 4]]));
  h.assert.equal(r.bad, 'invalid', 'an unknown step is refused before any work');
};

cases['background removal loads its engine on demand and saves PNG; its errors keep their code'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  /* The real engine file is asked for (that is the check); a stand-in answers, since the model may not be on disk. */
  let asked = 0;
  await page.route('**/assets/js/le-bgremove.js', (route) => { asked++; route.fulfill({ contentType: 'application/javascript', body: `
    window.BG = { calls: [], config: null, unloaded: 0, fail: null };
    window.LE.bgRemove = {
      config: function (o) { BG.config = o; },
      cutout: function (src, o) {
        BG.calls.push({ model: o.model, w: src.width, signal: !!o.signal });
        if (BG.fail) { var e = new Error(BG.fail === 'offline' ? 'You are offline. Connect once to fetch this tool.' : 'No clear subject was found.'); e.code = BG.fail; return Promise.reject(e); }
        var m = document.createElement('canvas'); m.width = src.width; m.height = src.height;
        var x = m.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, m.width / 2, m.height);   /* keep the left half */
        return Promise.resolve({ mask: m });
      },
      applyMask: function (src, mask) { var c = document.createElement('canvas'); c.width = src.width; c.height = src.height; var x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0); return c; },
      unload: function () { BG.unloaded++; }
    };` }); });
  const r = await page.evaluate(async () => {
    const keys = await T.seed(2);
    const before = !!(window.LE.bgRemove);
    const res = await T.run({ keys, ops: [{ op: 'cutout' }], output: { mode: 'copies', suffix: '-cutout' } });
    const px = await T.pixels(T.store.get(res.outputs[0]).blob);
    const alpha = (x) => px.data[(100 * px.width + x) * 4 + 3];
    const calls = BG.calls.slice();
    BG.fail = 'no-subject';
    const none = await T.run({ keys, ops: [{ op: 'cutout' }], output: { mode: 'copies' } });
    BG.fail = 'offline'; BG.calls = [];
    const off = await T.run({ keys, ops: [{ op: 'cutout' }], output: { mode: 'copies' } });
    return { before, outputs: res.outputs, type: T.store.get(res.outputs[0]).blob.type, left: alpha(50), right: alpha(350), calls, config: BG.config, unloaded: BG.unloaded,
      none: none.failed.map((f) => f.code + ':' + f.error), off: off.failed.map((f) => f.code), offCalls: BG.calls.length, tags: document.querySelectorAll('script[src$="le-bgremove.js"]').length };
  });
  h.assert(!r.before && asked === 1 && r.tags === 1, 'loaded on first use, once: ' + asked);
  h.assert.equal(r.outputs.join('|'), 'f1:photo-1-cutout.png|f1:photo-2-cutout.png');
  h.assert.equal(r.type + ' ' + r.left + ' ' + r.right, 'image/png 255 0', 'PNG with the background see-through');
  h.assert.equal(JSON.stringify(r.calls), JSON.stringify([{ model: 'u2netp', w: 400, signal: true }, { model: 'u2netp', w: 400, signal: true }]));
  h.assert(r.config && /^http.*\/$/.test(r.config.root), 'the engine is told where the site root is: ' + JSON.stringify(r.config));
  h.assert(r.unloaded >= 1, 'the model is let go when the job ends');
  h.assert.equal(r.none.join('|'), 'no-subject:No clear subject was found.|no-subject:No clear subject was found.');
  h.assert.equal(r.off.join() + ' ' + r.offCalls, 'offline,offline 1', 'offline is not tried again for every photo');
};

cases['an engine that does not load fails only the steps that need it'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  await page.route('**/assets/js/le-bgremove.js', (route) => route.abort());
  const r = await page.evaluate(async () => {
    const keys = await T.seed(2);
    const cut = await T.run({ keys, ops: [{ op: 'cutout' }], output: { mode: 'copies' } });
    const other = await T.run({ keys, ops: [{ op: 'rotate', deg: 180 }], output: { mode: 'copies' } });
    return { cut: cut.failed.map((f) => f.code + ':' + f.error), cutOut: cut.outputs.length, other: other.outputs.length };
  });
  h.assert.equal(r.cutOut + ' ' + r.other, '0 2');
  h.assert(r.cut.length === 2 && /^load:Background removal could not be loaded/.test(r.cut[0]), r.cut.join('|'));
};

cases['a photo over the pixel limit is reduced while it is read'] = async ({ browser, base, h }) => {
  const page = await boot(browser, base, h);
  const r = await page.evaluate(async () => {
    const [key] = await T.seed(1, 1200, 800);
    LEGallery.bulk.limits.pixels = 240000;   /* stands in for 50 megapixels */
    const res = await T.run({ keys: [key], ops: [{ op: 'rotate', deg: 180 }], output: { mode: 'copies' } });
    const info = await T.info(T.store.get(res.outputs[0]).blob);
    const big = await T.run({ keys: [key], ops: [{ op: 'resize', w: 4000 }], output: { mode: 'copies' } });
    return { info, notes: res.notices, big: big.failed.map((f) => f.code) };
  });
  h.assert(r.info.w * r.info.h <= 240000 && Math.abs(r.info.w / r.info.h - 1.5) < 0.02, JSON.stringify(r.info));
  h.assert(/very large/.test(r.notes.join(' ')), 'and says so: ' + r.notes);
  h.assert.equal(r.big.join(), 'memory', 'a resize beyond the limit is refused for that photo');
};

module.exports = cases;

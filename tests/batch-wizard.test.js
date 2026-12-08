'use strict';
/* Batch edit wizard (le-studio-batch.js): Import → Choose → Edit → Review → Export. Folder import and selection, live examples
   of recipes and filters, a workflow made on one photo and applied to all, per-photo touch-ups, exports that keep names and
   folders, and the dialog at desktop and phone sizes. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cases = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Reads our stored zip in Node: [{ name, data }]. */
function unzip(buf) {
  const out = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const size = buf.readUInt32LE(off + 18), nl = buf.readUInt16LE(off + 26), xl = buf.readUInt16LE(off + 28);
    const name = buf.slice(off + 30, off + 30 + nl).toString('utf8');
    const start = off + 30 + nl + xl;
    out.push({ name, data: buf.slice(start, start + size) });
    off = start + size;
  }
  return out;
}

/* The studio with the wizard open (Apps → Batch, the same as ?tool=batch). */
async function wizard(browser, base, h, vp, opts) {
  const page = await h.studioWithSample(browser, base, vp || 'desktop');
  await h.need(page, ['batch']);
  await page.evaluate((o) => window.LEStudio.openPanel('apps', Object.assign({ app: 'batch' }, o || {})), opts || null);
  await page.waitForFunction(() => window.LEStudioBatch && window.LEStudioBatch.isOpen(), null, { timeout: 20000 });
  return page;
}
/* Photos made in the page: { file, path } with folder paths; sizes and kinds vary. */
async function addPhotos(page, list) {
  return page.evaluate(async (specs) => {
    const out = [];
    for (const s of specs) {
      const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
      const g = c.getContext('2d');
      g.fillStyle = s.color || 'hsl(' + (out.length * 47) + ',55%,45%)'; g.fillRect(0, 0, s.w, s.h);
      g.fillStyle = '#ffffff'; g.fillRect(s.w / 4, s.h / 4, s.w / 2, s.h / 2);
      const type = s.type || 'image/jpeg';
      const blob = await new Promise((r) => c.toBlob(r, type, 0.92));
      out.push({ file: new File([blob], s.name, { type }), path: s.path || s.name });
    }
    if (specs.junk) out.push(new File(['not a photo'], 'notes.txt', { type: 'text/plain' }));
    return window.LEStudioBatch.addFiles(out);
  }, list);
}
const SET = [
  { name: 'IMG_001.jpg', path: 'Trip/Day 1/IMG_001.jpg', w: 900, h: 600 },
  { name: 'IMG_002.jpg', path: 'Trip/Day 1/IMG_002.jpg', w: 600, h: 900 },
  { name: 'IMG_003.png', path: 'Trip/Day 2/IMG_003.png', w: 700, h: 700, type: 'image/png' },
  { name: 'IMG_004.jpg', path: 'Trip/Day 2/IMG_004.jpg', w: 1000, h: 640 },
  { name: 'beach.webp', path: 'Trip/beach.webp', w: 640, h: 960, type: 'image/webp' }
];
async function applyAll(page) {
  await page.click('.bw-next');
  await page.waitForFunction(() => { const S = window.LEStudioBatch.state(); return S.step === 3 && !S.job && S.items.some((i) => i.res); }, null, { timeout: 60000 });
}
/* Mean brightness (0-255) of a blob, in the page. */
const MEAN = `async (blob) => { const b = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = 40; c.height = 40; const g = c.getContext('2d'); g.drawImage(b, 0, 0, 40, 40); const d = g.getImageData(0, 0, 40, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4); }`;

cases['import: a chosen folder (sub-folders too) is listed as a grid before any edit; select all, none, invert; filters by type, size, shape and name'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h);
  /* A real folder on disk, through the folder chooser (input webkitdirectory). */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-batch-'));
  const top = path.join(dir, 'Shoot');
  fs.mkdirSync(path.join(top, 'Ceremony'), { recursive: true });
  const pngs = await page.evaluate(async () => {
    const make = async (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').fillStyle = '#4a7'; c.getContext('2d').fillRect(0, 0, w, hh); return Array.from(new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())); };
    return [await make(300, 200), await make(200, 300), await make(250, 250)];
  });
  fs.writeFileSync(path.join(top, 'wide.png'), Buffer.from(pngs[0]));
  fs.writeFileSync(path.join(top, 'Ceremony', 'tall.png'), Buffer.from(pngs[1]));
  fs.writeFileSync(path.join(top, 'Ceremony', 'square.png'), Buffer.from(pngs[2]));
  fs.writeFileSync(path.join(top, 'readme.txt'), 'not a photo');
  await page.setInputFiles('.bw [data-in="folder"]', top);
  await page.waitForFunction(() => window.LEStudioBatch.state().items.length === 3, null, { timeout: 10000 });
  await page.waitForFunction(() => window.LEStudioBatch.state().items.every((i) => i.tstate === 2), null, { timeout: 10000 });
  const folder = await page.evaluate(() => {
    const S = window.LEStudioBatch.state();
    return { paths: S.items.map((i) => i.path).sort(), skipped: S.skipped, tiles: document.querySelectorAll('.bw-tile').length, thumbs: document.querySelectorAll('.bw-tile img').length, step: S.step };
  });
  h.assert.equal(folder.paths.join('|'), 'Shoot/Ceremony/square.png|Shoot/Ceremony/tall.png|Shoot/wide.png', 'Folder walked: ' + folder.paths.join('|'));
  h.assert.equal(folder.skipped, 1, 'The text file is left out');
  h.assert.equal(folder.step, 0, 'Nothing is edited yet: still on Import');
  h.assert.equal(folder.tiles, 3, 'Every photo found is a tile');
  h.assert.equal(folder.thumbs, 3, 'Every tile has a thumbnail');
  fs.rmSync(dir, { recursive: true, force: true });

  await addPhotos(page, SET);
  const r = await page.evaluate(async () => {
    const B = window.LEStudioBatch, S = B.state();
    const pick = (k, v) => { const s = document.querySelector('.bw [data-f="' + k + '"]'); s.value = v; s.dispatchEvent(new Event('change')); };
    const tiles = () => [...document.querySelectorAll('.bw-tile')].filter((t) => !t.hidden).length;
    for (let i = 0; i < 50 && S.items.some((x) => !x.w); i++) await new Promise((res) => setTimeout(res, 100));
    const out = { total: S.items.length, allSel: S.items.every((i) => i.sel) };
    pick('type', 'png'); out.png = tiles();
    pick('type', 'all'); pick('orient', 'portrait'); out.portrait = tiles();
    document.querySelector('.bw [data-sel="none"]').click();
    pick('orient', 'any');
    out.afterNonePortrait = S.items.filter((i) => i.sel).length;
    document.querySelector('.bw [data-sel="invert"]').click();
    out.afterInvert = S.items.filter((i) => i.sel).length;
    document.querySelector('.bw [data-sel="all"]').click();
    out.afterAll = S.items.filter((i) => i.sel).length;
    const q = document.querySelector('.bw-search input'); q.value = 'day 2'; q.dispatchEvent(new Event('input'));
    out.day2 = tiles();
    q.value = ''; q.dispatchEvent(new Event('input'));
    pick('size', 'l'); out.large = tiles(); pick('size', 'any');
    document.querySelector('.bw-tile').click();
    out.oneOff = S.items.filter((i) => i.sel).length;
    out.aria = document.querySelector('.bw-tile').getAttribute('aria-checked');
    out.count = document.querySelector('.bw-count').textContent;
    return out;
  });
  h.assert.equal(r.total, 8, 'Folder photos plus five more');
  h.assert(r.allSel, 'New photos start selected');
  h.assert.equal(r.png, 4, 'Type filter (PNG)');
  h.assert.equal(r.portrait, 3, 'Shape filter (portrait)');
  h.assert.equal(r.afterNonePortrait, 5, 'Select none acts on the photos shown only');
  h.assert.equal(r.afterInvert, 3, 'Invert');
  h.assert.equal(r.afterAll, 8, 'Select all');
  h.assert.equal(r.day2, 2, 'Name and folder filter');
  h.assert.equal(r.large, 0, 'Size filter (over 5 MB)');
  h.assert.equal(r.oneOff, 7, 'A tap leaves one photo out');
  h.assert.equal(r.aria, 'false', 'Tile is a checkbox');
  h.assert(/7 selected/.test(r.count), 'Count: ' + r.count);
  h.assert.noErrors(page);
};

cases['choose: every recipe and filter is a card with a live example, on a sample or on the first selected photo'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h);
  await addPhotos(page, [{ name: 'red.jpg', w: 640, h: 480, color: '#c01818' }, { name: 'blue.jpg', w: 640, h: 480, color: '#1830c0' }]);
  await page.click('.bw-next');
  await page.waitForFunction(() => document.querySelectorAll('.bw-card.is-ready').length >= 6, null, { timeout: 30000 });
  const rec = await page.evaluate(() => {
    const B = window.LEStudioBatch;
    const ids = [...document.querySelectorAll('.bw-card')].map((c) => c.getAttribute('data-src'));
    const builtins = LE.recipes.builtins.length;
    return { n: ids.length, hasNone: ids[0] === 'none', builtins, expert: ids.some((s) => /^r:x-/.test(s)), tab: B.state().tab };
  });
  h.assert(rec.hasNone, 'A "No look" card comes first');
  h.assert(rec.n >= rec.builtins + 1, 'Every built-in recipe has a card: ' + rec.n + ' of ' + rec.builtins);
  h.assert(rec.expert, 'Expert recipes are listed');
  /* On the person's photo: the "No look" card shows red (their first selected photo). */
  const red = await page.evaluate(async (MEAN) => {
    const img = document.querySelector('.bw-card[data-src="none"] img');
    const b = await (await fetch(img.src)).blob();
    const bm = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.drawImage(bm, 0, 0, 4, 4);
    const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  }, MEAN);
  h.assert(red[0] > 150 && red[2] < 80, 'Examples use the first selected photo: ' + red);
  /* A recipe's example differs from the original. */
  const diff = await page.evaluate(async () => {
    const px = async (sel) => { const img = document.querySelector(sel + ' img'); if (!img) return null; const bm = await createImageBitmap(await (await fetch(img.src)).blob()); const c = document.createElement('canvas'); c.width = 8; c.height = 8; const g = c.getContext('2d'); g.drawImage(bm, 0, 0, 8, 8); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const cards = [...document.querySelectorAll('.bw-card.is-ready')].filter((c) => c.getAttribute('data-src') !== 'none');
    const a = await px('.bw-card[data-src="none"]'), b = await px('.bw-card[data-src="' + cards[0].getAttribute('data-src') + '"]');
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  });
  h.assert(diff > 6, 'A recipe example looks different from the original: ' + diff);
  /* Filters: the basic filters and the premium looks (the effect renderer). */
  await page.click('.bw-tab[data-tab="filters"]');
  await page.click('.bw-on button[data-on="sample"]');
  await page.waitForFunction(() => document.querySelectorAll('.bw-card.is-ready').length >= 8, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('.bw-card[data-src^="r:pro-"]').scrollIntoView());
  await page.waitForFunction(() => { const c = document.querySelector('.bw-card[data-src^="r:pro-"]'); return c && c.classList.contains('is-ready') && c.querySelector('img'); }, null, { timeout: 40000 });
  const fl = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('.bw-card')].map((c) => c.getAttribute('data-src'));
    const filters = Object.keys(LE.presets.filters).every((n) => ids.indexOf('f:' + n) >= 0);
    const looks = LE.looks.list().every((l) => ids.indexOf('r:pro-' + l.id) >= 0);
    return { filters, looks, sample: window.LEStudioBatch.state().previewOn };
  });
  h.assert(fl.filters, 'Every filter has a card');
  h.assert(fl.looks, 'Every premium look has a card');
  h.assert.equal(fl.sample, 'sample', 'Examples on a sample');
  /* Picking one shows its strength. */
  await page.click('.bw-card[data-src="f:noir"]');
  const picked = await page.evaluate(() => ({ src: window.LEStudioBatch.state().source, label: document.querySelector('.bw-picked b').textContent, slider: !!document.querySelector('.bw-picked input[type=range]') }));
  h.assert.equal(picked.src, 'f:noir');
  h.assert.equal(picked.label, 'Noir');
  h.assert(picked.slider, 'Strength slider for the picked look');
  h.assert.noErrors(page);
};

cases['edit: a workflow made on one photo is applied to all, with progress; cancel keeps what is done'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h);
  const grey = [];
  for (let i = 0; i < 6; i++) grey.push({ name: 'g' + i + '.jpg', path: 'Set/g' + i + '.jpg', w: 900 + i * 10, h: 600, color: '#606060' });
  await addPhotos(page, grey);
  await page.click('.bw-next');   /* Choose: no look */
  await page.click('.bw-next');   /* Edit */
  await page.waitForFunction(() => document.querySelector('.bw-canvas[data-ready]'), null, { timeout: 20000 });
  /* Edit on the third photo with the sliders; the preview redraws. */
  await page.click('.bw-strip .bw-thumb:nth-child(3)');
  const r0 = await page.evaluate(async () => {
    const before = document.querySelector('.bw-canvas').getContext('2d').getImageData(10, 10, 1, 1).data[0];
    const sl = [...document.querySelectorAll('.bw-adj .sx-slider')].find((n) => /Exposure/.test(n.textContent)).querySelector('input');
    sl.value = 60; sl.dispatchEvent(new Event('input')); sl.dispatchEvent(new Event('change'));
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); if (document.querySelector('.bw-busy').hidden) break; }
    await new Promise((r) => setTimeout(r, 400));
    const after = document.querySelector('.bw-canvas').getContext('2d').getImageData(10, 10, 1, 1).data[0];
    const S = window.LEStudioBatch.state();
    return { before, after, adjust: S.adjust, editOn: S.items[S.editIdx].name, flow: document.querySelector('.bw-flow-l').textContent };
  });
  h.assert(r0.after > r0.before + 15, 'Preview brightens with exposure: ' + r0.before + ' → ' + r0.after);
  h.assert.equal(r0.editOn, 'g2.jpg', 'Edited on the photo picked in the strip');
  h.assert(Math.abs(r0.adjust.exposure - 0.6) < 0.001, 'Workflow holds the edit');
  h.assert(/Exposure \+60/.test(r0.flow), 'Workflow list: ' + r0.flow);
  /* Apply to all: progress shows, then every photo is brighter than the original. */
  await page.click('.bw-next');
  await page.waitForFunction(() => { const p = document.querySelector('.bw-prog'); return p && !p.hidden && /Editing \d of 6/.test(p.textContent); }, null, { timeout: 10000 });
  await page.waitForFunction(() => !window.LEStudioBatch.state().job, null, { timeout: 60000 });
  const r1 = await page.evaluate(async (MEAN) => {
    const mean = eval(MEAN);
    const S = window.LEStudioBatch.state();
    const out = [];
    for (const it of S.items) out.push({ orig: await mean(it.file), res: it.res ? await mean(it.res.blob) : null, w: it.res && it.res.w });
    return { out, tiles: document.querySelectorAll('.bw-rtile').length, step: S.step, status: document.querySelector('.bw-status').textContent };
  }, MEAN);
  h.assert.equal(r1.step, 3, 'On Review');
  h.assert.equal(r1.tiles, 6, 'One tile per photo');
  r1.out.forEach((o, i) => { h.assert(o.res != null && o.res > o.orig + 15, 'Photo ' + i + ' got the workflow: ' + o.orig + ' → ' + o.res); });
  h.assert.equal(r1.out[0].w, 900, 'Full size kept');
  h.assert(/6 photos ready/.test(r1.status), r1.status);
  /* Cancel: change the edit, apply again, stop at once; finished photos stay. */
  const r2 = await page.evaluate(async () => {
    const B = window.LEStudioBatch;
    B.setAdjust({ exposure: -0.4 });
    const run = B.apply();
    B.cancel();
    const job = await run;
    const S = B.state();
    return { cancelled: job.cancelled, done: job.done, total: job.total, stillThere: S.items.filter((i) => i.res).length };
  });
  h.assert(r2.cancelled, 'Cancelled');
  h.assert(r2.done < r2.total, 'Stopped early: ' + r2.done + ' of ' + r2.total);
  h.assert.equal(r2.stillThere, 6, 'Finished photos are kept');
  h.assert.noErrors(page);
};

cases['review: a photo opens for its own touch-up; only it changes; it can be left out'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h, 'desktop', { recipe: 'noir' });
  await addPhotos(page, [{ name: 'a.jpg', w: 800, h: 600, color: '#806040' }, { name: 'b.jpg', w: 800, h: 600, color: '#806040' }, { name: 'c.jpg', w: 800, h: 600, color: '#806040' }]);
  const src = await page.evaluate(() => window.LEStudioBatch.state().source);
  h.assert.equal(src, 'r:noir', 'Opened from a recipe card, that recipe is chosen');
  await page.click('.bw-next'); await page.click('.bw-next');
  await applyAll(page);
  const before = await page.evaluate(async (MEAN) => { const mean = eval(MEAN); const S = window.LEStudioBatch.state(); const o = []; for (const it of S.items) o.push(await mean(it.res.blob)); return o; }, MEAN);
  await page.click('.bw-rtile:nth-child(2) [data-t="touch"]');
  await page.waitForFunction(() => document.querySelector('.bw-touch .bw-canvas[data-ready]'), null, { timeout: 20000 });
  const name = await page.textContent('#bw-h-touch');
  h.assert(/b\.jpg/.test(name), 'Touch-up opens the photo: ' + name);
  await page.evaluate(() => {
    const sl = [...document.querySelectorAll('.bw-touch .sx-slider')].find((n) => /Brightness/.test(n.textContent)).querySelector('input');
    sl.value = 70; sl.dispatchEvent(new Event('input')); sl.dispatchEvent(new Event('change'));
  });
  await wait(300);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.LEStudioBatch.state().touchIdx === -1 && document.querySelector('.bw-rgrid'), null, { timeout: 5000 });
  h.assert(await page.evaluate(() => window.LEStudioBatch.isOpen()), 'Esc in a touch-up goes back to the grid, the dialog stays');
  await page.waitForFunction(() => !window.LEStudioBatch.state().job, null, { timeout: 30000 });
  const after = await page.evaluate(async (MEAN) => { const mean = eval(MEAN); const S = window.LEStudioBatch.state(); const o = []; for (const it of S.items) o.push(await mean(it.res.blob)); return { o, touch: S.items[1].touch, label: document.querySelector('.bw-rtile:nth-child(2) em') && document.querySelector('.bw-rtile:nth-child(2) em').textContent }; }, MEAN);
  h.assert(after.o[1] > before[1] + 15, 'Touched photo is brighter: ' + before[1] + ' → ' + after.o[1]);
  h.assert(Math.abs(after.o[0] - before[0]) < 1 && Math.abs(after.o[2] - before[2]) < 1, 'The others did not change');
  h.assert.equal(after.label, 'Touched up');
  /* Leave the third one out: Export lists two files. */
  await page.click('.bw-rtile:nth-child(3) .bw-keep input');
  await page.click('.bw-next');
  const files = await page.evaluate(() => [...document.querySelectorAll('.bw-file b')].map((b) => b.textContent));
  h.assert.equal(files.join('|'), 'a.jpg|b.jpg', 'Left-out photo is not exported: ' + files.join('|'));
  h.assert.noErrors(page);
};

cases['export: one zip keeps names and folders; file by file; a new type and size are redrawn'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h);
  await addPhotos(page, SET.concat([{ name: 'IMG_001.jpg', path: 'Trip/Day 2/IMG_001.jpg', w: 500, h: 500 }]));
  await page.click('.bw-next'); await page.click('.bw-next');
  await applyAll(page);
  await page.click('.bw-next');
  const zip = await h.capture(page, () => page.click('.bw-next'));
  h.assert(/\.zip$/.test(zip.name), 'A zip: ' + zip.name);
  const entries = unzip(zip.buf);
  const names = entries.map((e) => e.name).sort();
  h.assert.equal(names.join('|'), 'Trip/Day 1/IMG_001.jpg|Trip/Day 1/IMG_002.jpg|Trip/Day 2/IMG_001.jpg|Trip/Day 2/IMG_003.png|Trip/Day 2/IMG_004.jpg|Trip/beach.webp', 'Names and folders kept: ' + names.join('|'));
  const png = entries.find((e) => /IMG_003/.test(e.name));
  h.assert.equal(h.imageInfo(png.data).type, 'png', 'Same type as the original');
  h.assert.equal(h.imageInfo(entries.find((e) => /beach/.test(e.name)).data).type, 'webp');
  /* Without folders, the same name twice gets a number. */
  await page.click('.bw-opts .bw-keep input');
  const flat = await page.evaluate(() => Object.values(window.LEStudioBatch.names()).sort());
  h.assert(flat.indexOf('IMG_001.jpg') >= 0 && flat.indexOf('IMG_001 (2).jpg') >= 0, 'Clashing names get a number: ' + flat.join('|'));
  /* One file. */
  const one = await h.capture(page, () => page.click('.bw-file:first-child button'));
  h.assert(/^IMG_00\d|^beach/.test(one.name), 'A single file keeps its name: ' + one.name);
  /* JPG, up to 1080 px: redrawn, then zipped. */
  await page.selectOption('.bw-opts .bw-f:nth-child(1) select', 'jpeg');
  await page.selectOption('.bw-opts .bw-f:nth-child(2) select', '1080');
  await page.fill('.bw-opts input.bw-in', '-edited');
  h.assert(/redrawn/.test(await page.textContent('.bw-dsum')), 'Says the photos will be redrawn');
  const zip2 = await h.capture(page, () => page.click('.bw-next'), 60000);
  const e2 = unzip(zip2.buf);
  h.assert.equal(e2.length, 6);
  h.assert(e2.every((e) => h.imageInfo(e.data).type === 'jpeg'), 'All JPG');
  h.assert(e2.every((e) => /-edited( \(2\))?\.jpg$/.test(e.name)), 'Suffix and .jpg: ' + e2.map((e) => e.name).join('|'));
  const big = e2.find((e) => /IMG_004/.test(e.name));
  h.assert.equal(h.imageInfo(big.data).w, 1000, '1000 px stays 1000 px under a 1080 cap');
  h.assert.noErrors(page);
};

cases['from a design: the look of a photo in a design becomes the workflow'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const S = window.LEStudio; const img = S.scene.layers().find((l) => l.type === 'image'); S.patch(img.id, { adjust: { exposure: 0.5 }, filter: { name: 'mono', intensity: 100 } }); });
  await h.need(page, ['batch']);
  await page.evaluate(() => window.LEStudioBatch.open(window.LEStudio));
  await addPhotos(page, [{ name: 'warm.jpg', w: 600, h: 400, color: '#c06020' }]);
  await page.click('.bw-next');
  await page.click('.bw-tab[data-tab="design"]');
  await page.waitForSelector('.bw-drow');
  await page.click('.bw-drow');
  const r = await page.evaluate(async () => {
    const B = window.LEStudioBatch, S = B.state();
    const pr = await B.prep(S.source, null);
    return { src: S.source, steps: pr.steps.map((s) => s.operation), label: document.querySelector('.bw-drow small').textContent };
  });
  h.assert(/^d:/.test(r.src), 'A design look is the source');
  h.assert(r.steps.indexOf('adjust') >= 0 && r.steps.indexOf('filter') >= 0, 'Its adjustments and filter: ' + r.steps.join(','));
  h.assert(/Mono/.test(r.label), r.label);
  await page.click('.bw-next');
  await applyAll(page);
  const sat = await page.evaluate(async () => {
    const it = window.LEStudioBatch.state().items[0];
    const bm = await createImageBitmap(it.res.blob); const c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.drawImage(bm, 0, 0, 4, 4);
    const d = g.getImageData(0, 0, 1, 1).data; return Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2]);
  });
  h.assert(sat < 12, 'The copied mono filter made the photo grey: spread ' + sat);
  h.assert.noErrors(page);
};

cases['dialog: Apps → Batch opens it; steps, Back and Esc; closing with unsaved results asks once; the old panel is gone'] = async ({ browser, base, h }) => {
  const page = await wizard(browser, base, h);
  const r0 = await page.evaluate(() => ({ panel: window.LEStudio.S.panel, steps: [...document.querySelectorAll('.bw-step')].map((s) => s.textContent.trim()), oldPanel: !!document.querySelector('.sxr-batch'), nextDisabled: document.querySelector('.bw-next').disabled, back: document.querySelector('.bw-back').hidden }));
  h.assert.equal(r0.steps.join('|'), '1Import|2Choose|3Edit|4Review|5Export');
  h.assert(!r0.oldPanel, 'The old batch panel is not shown');
  h.assert(r0.nextDisabled, 'Next waits for photos');
  h.assert(r0.back, 'No Back on the first step');
  /* Esc with nothing done closes at once. */
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.LEStudioBatch.isOpen(), null, { timeout: 3000 });
  h.assert(!(await page.$('dialog.bw')), 'Dialog removed');
  /* Again, with results: Esc asks, Esc again closes. Back works on the way. */
  await page.evaluate(() => window.LEStudioBatch.open(window.LEStudio));
  await addPhotos(page, [{ name: 'x.jpg', w: 300, h: 200 }]);
  await page.click('.bw-next'); await page.click('.bw-next');
  await page.click('.bw-back');
  h.assert.equal(await page.evaluate(() => window.LEStudioBatch.state().step), 1, 'Back');
  await page.click('.bw-next');
  await applyAll(page);
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => !document.querySelector('.bw-confirm').hidden && window.LEStudioBatch.isOpen()), 'Asks before dropping results');
  await page.click('.bw-confirm [data-a="stay"]');
  h.assert(await page.evaluate(() => window.LEStudioBatch.isOpen()), 'Keep working');
  await page.click('.bw-x');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.LEStudioBatch.isOpen(), null, { timeout: 3000 });
  h.assert(!(await page.$('dialog.bw')), 'Closed');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  cases['phone: the whole flow fits the screen (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await wizard(browser, base, h, vp);
    const fits = () => page.evaluate(() => {
      const d = document.querySelector('dialog.bw'), r = d.getBoundingClientRect();
      const body = d.querySelector('.bw-body');
      const wide = [...d.querySelectorAll('.bw-body *')].filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1 && n.offsetParent !== null && !n.closest('.bw-chips, .bw-strip')).map((n) => n.className).slice(0, 3);
      return { full: r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1, scrollX: body.scrollWidth <= body.clientWidth + 1, wide, close: d.querySelector('.bw-x').getBoundingClientRect().width >= 43.5, next: d.querySelector('.bw-next').hidden || d.querySelector('.bw-next').getBoundingClientRect().height >= 43.5 };
    });
    await addPhotos(page, SET);
    const steps = [];
    steps.push(await fits());
    await page.click('.bw-next');
    await page.waitForFunction(() => document.querySelectorAll('.bw-card.is-ready').length >= 2, null, { timeout: 30000 });
    steps.push(await fits());
    await page.click('.bw-tab[data-tab="filters"]');
    await page.click('.bw-card[data-src="f:warm"]');
    await page.click('.bw-next');
    await page.waitForFunction(() => document.querySelector('.bw-canvas[data-ready]'), null, { timeout: 20000 });
    steps.push(await fits());
    await applyAll(page);
    steps.push(await fits());
    await page.click('.bw-rtile:first-child [data-t="touch"]');
    await page.waitForFunction(() => document.querySelector('.bw-touch .bw-canvas[data-ready]'), null, { timeout: 20000 });
    steps.push(await fits());
    await page.click('.bw-back');
    await page.click('.bw-next');
    steps.push(await fits());
    steps.forEach((s, i) => {
      h.assert(s.full, 'Full screen on step ' + i);
      h.assert(s.scrollX && !s.wide.length, 'No sideways scroll on step ' + i + ': ' + s.wide.join(','));
      h.assert(s.close && s.next, 'Close and Next are 44 px targets on step ' + i);
    });
    h.assert(await h.noOverflow(page), 'Page does not scroll sideways');
    h.assert.noErrors(page);
  };
});

module.exports = cases;

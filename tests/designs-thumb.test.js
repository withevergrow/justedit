'use strict';
/* The picture a design has in "Your designs" (le-studio.js listThumb, artboard, healThumb). It is a copy of the screen
   canvas saved as a JPEG. A design made from a photo was saved before the canvas had drawn its first frame, so the copy
   was empty and the JPEG solid black, and it stayed black until the next edit. Covered: the first save (JPEG with EXIF
   orientation 6, PNG, phone and desktop), a see-through page colour, a save while zoomed in, and a design that already
   has a black picture putting it right when it is opened. */
const fs = require('fs');
const cases = {};

/* A JPEG with an EXIF orientation tag put in front of its data. */
function withOrientation(buf, o) {
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8); tiff.writeUInt16LE(0x0112, 10); tiff.writeUInt16LE(3, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt16LE(o, 18);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.alloc(4); head.writeUInt16BE(0xFFE1, 0); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([buf.slice(0, 2), head, body, buf.slice(2)]);
}
/* The stored list picture of the open design: size, brightest and mean brightness (0..255). */
const stored = (page) => page.evaluate(async () => {
  const id = LEStudio.S.project.id;
  const c = await LE.project.card(id);
  if (!c || !c.thumb) return null;
  const bmp = await createImageBitmap(c.thumb);
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const x = cv.getContext('2d'); x.drawImage(bmp, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height).data;
  let max = 0, sum = 0;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; if (l > max) max = l; sum += l; }
  return { w: bmp.width, h: bmp.height, type: c.thumb.type, max: Math.round(max), mean: Math.round(sum / (d.length / 4)), updatedAt: c.updatedAt };
});
async function openPhoto(page, file) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(file);
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 20000 });
  /* the save made when the design is created: no edit follows it, so its picture is the one the list shows */
  await page.waitForFunction(() => LEStudio.S.project && !LEStudio.S.dirty);
  await h_wait(page, () => LE.project.card(LEStudio.S.project.id).then((c) => !!(c && c.thumb)));
}
let h_wait;

cases['a design made from a photo has a real picture from its first save: EXIF-rotated JPEG and PNG, phone and desktop'] = async ({ browser, base, h }) => {
  h_wait = h.waitForAsync;
  const exif6 = { name: 'turned.jpg', mimeType: 'image/jpeg', buffer: withOrientation(fs.readFileSync(h.PHOTO(0)), 6) };
  const png = h.FIXTURE('sample.png');
  for (const vp of ['phone', 'desktop']) {
    for (const [label, file] of [['JPEG, orientation 6', exif6], ['PNG', png], ['JPEG', h.PHOTO(1)]]) {
      const page = await h.open(browser, base, '/studio/', vp);
      page.setDefaultTimeout(15000);
      await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await openPhoto(page, file);
      const t = await stored(page);
      const d = await h.doc(page);
      h.assert(t && t.type === 'image/jpeg' && t.max > 60 && t.mean > 12, vp + ', ' + label + ': the first picture is not black: ' + JSON.stringify(t));
      h.assert(Math.abs(t.w / t.h - d.width / d.height) < 0.03, vp + ', ' + label + ': it has the shape of the page: ' + JSON.stringify(t) + ' for ' + d.width + 'x' + d.height);
      if (label === 'JPEG, orientation 6') h.assert(d.width > d.height, 'the turned photo opened turned (' + d.width + 'x' + d.height + ')');
      h.assert.noErrors(page);
      await page.context().close();
    }
  }
};

cases['a see-through page colour gives a picture on white, not black'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => {
    LEStudio.newDesign(800, 800, 'See-through');
    LEStudio.scene.setBackground({ type: 'color', color: 'rgba(0,0,0,0)' });
    LEStudio.addText({ text: 'Hi', size: 60, color: '#222222' });
    await LEStudio.saveNow();
  });
  const t = await stored(page);
  h.assert(t && t.mean > 200, 'mostly white: ' + JSON.stringify(t));
};

cases['a save while zoomed in keeps the picture of the whole page'] = async ({ browser, base, h }) => {
  h_wait = h.waitForAsync;
  const page = await h.open(browser, base, '/studio/', 'phone');
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await openPhoto(page, h.PHOTO(0));
  const before = await stored(page);
  const after = await page.evaluate(async () => {
    const v = LEStudio.scene.view();
    LEStudio.scene.setView(v.zoom * 6, -900, -900);
    LEStudio.addText({ text: 'Zoomed', size: 40, color: '#111111' });
    await LEStudio.saveNow();
    return LEStudio.scene.view().zoom / v.zoom;
  });
  h.assert(after > 5, 'zoomed in: ' + after);
  const t = await stored(page);
  h.assert(t.w === before.w && t.h === before.h && Math.abs(t.mean - before.mean) < 25 && t.max > 60, 'still the whole page: ' + JSON.stringify({ before, t }));
  /* A new design first saved while zoomed in has no picture to keep: it is drawn off screen, whole. */
  const fresh = await page.evaluate(async () => {
    LEStudio.newDesign(600, 900, 'Tall');
    LEStudio.scene.setBackground({ type: 'color', color: '#3366cc' });
    const v = LEStudio.scene.view();
    LEStudio.scene.setView(v.zoom * 8, -1500, -1500);
    delete LEStudio.S.thumbs[LEStudio.S.project.id];
    await LE.project.setThumb(LEStudio.S.project.id, new Blob([], { type: 'image/jpeg' })).catch(() => {});
    LEStudio.S.thumbKept = {};
    await LEStudio.saveNow();
    return true;
  });
  h.assert(fresh, 'saved');
  const t2 = await stored(page);
  h.assert(t2 && Math.abs(t2.w / t2.h - 600 / 900) < 0.03 && t2.mean > 60 && t2.mean < 200, 'whole page, in its colour: ' + JSON.stringify(t2));
  h.assert.noErrors(page);
};

cases['a design saved with a black picture by an earlier build puts it right when it is opened (its date does not change)'] = async ({ browser, base, h }) => {
  h_wait = h.waitForAsync;
  const page = await h.open(browser, base, '/studio/', 'phone');
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await openPhoto(page, h.PHOTO(0));
  /* What the earlier build left: a solid black JPEG on the record and on the card. */
  const id = await page.evaluate(async () => {
    const id = LEStudio.S.project.id;
    const c = document.createElement('canvas'); c.width = 240; c.height = 360;
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 240, 360);
    const black = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
    const put = (dbName, store) => new Promise((res, rej) => {
      const q = indexedDB.open(dbName);
      q.onsuccess = () => { const d = q.result, t = d.transaction(store, 'readwrite'), s = t.objectStore(store); s.get(id).onsuccess = (e) => { const r = e.target.result; r.thumb = black; s.put(r); }; t.oncomplete = () => { d.close(); res(); }; t.onerror = () => rej(t.error); };
    });
    await put('le-projects', 'projects');
    await put('le-project-cards', 'cards');
    return id;
  });
  const was = await stored(page);
  h.assert(was.max < 10 && was.w === 240 && was.h === 360, 'seeded black: ' + JSON.stringify(was));
  /* The next visit: the studio brings the design back; nothing is edited. */
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction((i) => window.LEStudio && LEStudio.S.project && LEStudio.S.project.id === i && LEStudio.scene.layers().length === 1, id, { timeout: 20000 });
  await h.waitForAsync(page, () => LE.project.card(LEStudio.S.project.id).then((c) => createImageBitmap(c.thumb)).then((b) => b.width !== 240), null, 15000);
  const now = await stored(page);
  h.assert(now.max > 60 && now.mean > 12, 'repaired: ' + JSON.stringify(now));
  h.assert.equal(now.updatedAt, was.updatedAt, 'the design keeps its date (and its place in the list)');
  h.assert(!(await page.evaluate(() => LEStudio.S.dirty)), 'nothing was edited');
  /* A page that really is black keeps its black picture. */
  const dark = await page.evaluate(async () => {
    LEStudio.newDesign(500, 500, 'Night');
    LEStudio.scene.setBackground({ type: 'color', color: '#000000' });
    await LEStudio.saveNow();
    return LEStudio.S.project.id;
  });
  const night = await stored(page);
  h.assert(night && night.max < 10, 'a black page has a black picture: ' + JSON.stringify(night) + ' ' + dark);
  h.assert.noErrors(page);
};

module.exports = cases;

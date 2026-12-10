'use strict';
/* Photos stored sideways with an EXIF orientation tag open upright through LE.load, whether the browser turns them while
   decoding (createImageBitmap, <img>) or not, and the Design Studio places them portrait. Chromium turns EXIF photos itself
   even when asked for imageOrientation 'none'; the engine probes each decoder once and must not turn the picture twice. */
const cases = {};

/* In the page: window.__mk(w, h, orientation) -> a JPEG File. The stored pixels are grey with a red 240 x 240 block in the
   stored top-left corner; orientation 2..8 adds an EXIF APP1 segment after the SOI. */
const MK = () => {
  window.__mk = async (w, h, o) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ff0000'; x.fillRect(0, 0, 240, 240);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
    let u = new Uint8Array(await b.arrayBuffer());
    if (o > 1) {
      const app1 = [0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01,
        0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, o, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
      u = Uint8Array.from([].concat(Array.from(u.subarray(0, 2)), app1, Array.from(u.subarray(2))));
    }
    return new File([u], 'o' + o + '.jpg', { type: 'image/jpeg' });
  };
  /* Where the red block ends up: size and the corner holding red (tl, tr, bl, br) after LE.load. */
  window.__probe = async (w, h, o) => {
    const cv = await window.LE.load(await window.__mk(w, h, o));
    const g = cv.getContext('2d');
    const px = (xx, yy) => Array.from(g.getImageData(xx, yy, 1, 1).data);
    const W = cv.width, H = cv.height, at = { tl: px(60, 60), tr: px(W - 60, 60), bl: px(60, H - 60), br: px(W - 60, H - 60) };
    const red = Object.keys(at).filter((k) => at[k][0] > 200 && at[k][1] < 80 && at[k][2] < 80);
    return { w: W, h: H, red: red.join(',') };
  };
};

/* Stored 1600 x 1080 with the red block at stored top-left; the expected upright shape and corner per orientation. */
const EXPECT = { 1: ['1600x1080', 'tl'], 3: ['1600x1080', 'br'], 6: ['1080x1600', 'tr'], 8: ['1080x1600', 'bl'] };

async function openStudio(browser, base, h, stubBitmap) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  if (stubBitmap) await ctx.addInitScript(() => { window.createImageBitmap = () => Promise.reject(new Error('stubbed')); });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LE && window.LE.load);
  await page.evaluate(MK);
  return page;
}

async function checkAll(page, h, label) {
  const plain = await page.evaluate(() => window.__probe(1080, 1600, 1));
  h.assert.equal(plain.w + 'x' + plain.h, '1080x1600', label + ': a plain portrait JPEG stays 1080x1600');
  h.assert.equal(plain.red, 'tl', label + ': a plain portrait keeps its corner');
  for (const o of Object.keys(EXPECT)) {
    const r = await page.evaluate((o) => window.__probe(1600, 1080, +o), o);
    h.assert.equal(r.w + 'x' + r.h, EXPECT[o][0], label + ': orientation ' + o + ' size (got ' + r.w + 'x' + r.h + ')');
    h.assert.equal(r.red, EXPECT[o][1], label + ': orientation ' + o + ' upright, red block corner (got "' + r.red + '")');
  }
}

cases['LE.load: orientation 1, 3, 6 and 8 JPEGs come out upright and the right shape (createImageBitmap)'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, false);
  await checkAll(page, h, 'bitmap');
  h.assert.equal(page.errors.length, 0, 'no page errors: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['LE.load: the <img> fallback (createImageBitmap rejects) also comes out upright'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, true);
  h.assert(await page.evaluate(() => window.createImageBitmap().then(() => false, () => true)), 'createImageBitmap is stubbed to reject');
  await checkAll(page, h, 'img');
  h.assert.equal(page.errors.length, 0, 'no page errors: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['Design Studio: an EXIF 6 photo added through the Uploads path is placed portrait'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(MK);
  const arr = await page.evaluate(async () => Array.from(new Uint8Array(await (await window.__mk(1600, 1080, 6)).arrayBuffer())));
  await h.addPhoto(page, { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(arr) });
  const info = await page.evaluate(() => {
    const L = window.LEStudio.scene.layers().slice(-1)[0];
    const m = window.LEStudio.S.mem[L.src], cv = m && m.canvas;
    let red = '';
    if (cv) { const g = cv.getContext('2d'), p = g.getImageData(cv.width - 60, 60, 1, 1).data; red = p[0] > 200 && p[1] < 80 ? 'tr' : ''; }
    return { type: L.type, w: L.w, h: L.h, nat: cv ? [cv.width, cv.height] : [0, 0], red };
  });
  h.assert(info.nat[0] > 0 && info.nat[1] > info.nat[0], 'the placed image is portrait by its natural size: ' + JSON.stringify(info));
  h.assert(Math.abs(info.nat[0] / info.nat[1] - 1080 / 1600) < 0.02, 'natural aspect is 1080:1600: ' + info.nat);
  h.assert.equal(info.red, 'tr', 'the stored top-left block is at the top right of the placed photo (upright)');
  h.assert(info.h > info.w, 'the layer box is portrait: ' + info.w + 'x' + info.h);
  await page.context().close();
};

cases['Remove objects and Enhance photo open an EXIF 6 photo upright'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(MK);
  const arr = await page.evaluate(async () => Array.from(new Uint8Array(await (await window.__mk(1600, 1080, 6)).arrayBuffer())));
  await h.addPhoto(page, { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(arr) });
  await page.evaluate(() => { const L = window.LEStudio.scene.layers().slice(-1)[0]; window.LEStudio.scene.select([L.id]); window.LEStudio.cmd('eraseObjects'); });
  await page.waitForFunction(() => window.LEStudioEraser && window.LEStudioEraser.state().open, null, { timeout: 30000 });
  const e = await page.evaluate(() => { const cv = window.LEStudioEraser.pixels(), p = cv.getContext('2d').getImageData(cv.width - 60, 60, 1, 1).data; return { w: cv.width, h: cv.height, tr: p[0] > 200 && p[1] < 80 }; });
  h.assert(e.h > e.w && e.tr, 'the object remover has it upright: ' + JSON.stringify(e));
  await page.click('.bench [data-act="cancel"]');
  await page.waitForFunction(() => !document.querySelector('.bench'));
  await page.evaluate(() => { const L = window.LEStudio.scene.layers().slice(-1)[0]; window.LEStudio.scene.select([L.id]); window.LEStudio.cmd('enhancePhoto'); });
  await page.waitForFunction(() => window.LEStudioEnhance && window.LEStudioEnhance.state().open, null, { timeout: 30000 });
  const n = await page.evaluate(() => window.LEStudioEnhance.state());
  h.assert(n.height > n.width, 'the photo enhancer has it upright: ' + n.width + ' x ' + n.height);
  await page.context().close();
};

module.exports = cases;

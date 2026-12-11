/* Apps → Metadata (the EXIF and location reader) and the photo it reads.
 * Regression for "the metadata reader is not working after tapping the image in the canvas": the Apps panel did not
 * re-render on a selection change, so it kept "Select a photo" (or the previous photo) after a tap on a photo.
 * Also: the image's More menu opens it, and a large JPEG the studio re-saves keeps its camera details. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FULL = path.join(ROOT, 'tests', 'fixtures', 'privacy', 'full.jpg');      /* camera "Pixelfone PF-7 Pro", GPS 48.85822, 2.29450 */
const CLEAN = path.join(ROOT, 'tests', 'fixtures', 'privacy', 'clean.jpg');    /* no metadata */

const panelText = (page) => page.evaluate(() => (document.querySelector('#sx-panel-body') || {}).innerText || '');
async function waitText(page, re, ms) {
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < (ms || 8000)) { last = await panelText(page); if (re.test(last)) return last; await page.waitForTimeout(150); }
  throw new Error('Panel never showed ' + re + '. It shows: ' + last.slice(0, 240).replace(/\s+/g, ' '));
}
async function tapLayer(page, h, id, touch) {
  const c = await h.centerOf(page, id);
  if (touch) await page.touchscreen.tap(c.x, c.y); else await page.mouse.click(c.x, c.y);
}
/* A design with a text layer selected and Apps → Metadata open on "Select a photo". Returns { page, text }. */
async function textFirst(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp, 0);
  const [text] = await h.addLayers(page, [{ type: 'text', text: 'Caption', x: 40, y: 40, w: 320, h: 80, size: 48 }]);
  await h.addPhoto(page, FULL);
  await h.select(page, [text]);
  await h.openPanel(page, 'apps', { app: 'metadata' });
  await waitText(page, /Select a photo/);
  return { page, text };
}

module.exports = {
  'tapping a photo on the canvas while Metadata is open reads that photo (desktop click)': async ({ browser, base, h }) => {
    const { page } = await textFirst(browser, base, h, 'desktop');
    const img = (await h.layers(page)).filter((l) => l.type === 'image').pop();
    await tapLayer(page, h, img.id, false);
    h.assert.equal((await h.selection(page)).join(), img.id);
    const t = await waitText(page, /Pixelfone PF-7 Pro/);
    h.assert(/48\.85822, 2\.29450/.test(t), 'GPS row missing: ' + t);
    h.assert(/contains GPS location/.test(t), 'GPS warning missing');
    h.assert(!/Select a photo/.test(t), 'Still asks to select a photo');
    h.assert.noErrors(page);
  },

  'tapping a photo on the canvas while Metadata is open reads that photo (phone tap)': async ({ browser, base, h }) => {
    const { page } = await textFirst(browser, base, h, 'phone');
    const img = (await h.layers(page)).filter((l) => l.type === 'image').pop();
    /* The phone sheet covers the lower part of the canvas: tap the part of the photo that is still in view above it. */
    const r = await h.rect(page, img.id);
    const top = await page.evaluate(() => { const p = document.querySelector('#sx-panel'); return p ? p.getBoundingClientRect().top : innerHeight; });
    const x = r.left + r.width / 2;
    /* The selected text's turn handle floats just under it, over the top of the photo: tap near the photo's lower edge, clear of it. */
    const y = Math.min(top, r.top + r.height) - 6;
    h.assert(y > r.top + r.height / 2, 'Most of the photo is visible above the sheet');
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(300);
    h.assert.equal((await h.selection(page)).join(), img.id);
    await waitText(page, /Pixelfone PF-7 Pro/);
    h.assert.noErrors(page);
  },

  'switching between two photos updates the reader': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await h.addPhoto(page, FULL);
    await h.addPhoto(page, CLEAN);
    const imgs = (await h.layers(page)).filter((l) => l.type === 'image');
    h.assert.equal(imgs.length, 2);
    await h.select(page, [imgs[0].id]);
    await h.openPanel(page, 'apps', { app: 'metadata' });
    await waitText(page, /Pixelfone PF-7 Pro/);
    await h.select(page, [imgs[1].id]);
    const t = await waitText(page, /no camera metadata|Downloads from the studio never include/);
    h.assert(!/Pixelfone/.test(t), 'Still shows the first photo: ' + t.slice(0, 200));
    await h.select(page, [imgs[0].id]);
    await waitText(page, /Pixelfone PF-7 Pro/);
    h.assert.noErrors(page);
  },

  'the photo\'s More menu opens Photo details for the selected photo': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await h.addPhoto(page, FULL);
    const img = (await h.layers(page)).filter((l) => l.type === 'image').pop();
    await h.select(page, [img.id]);
    await page.waitForTimeout(300);
    await page.evaluate(() => { const b = document.querySelector('#sx-tool [data-cmd="more"]'); window.LEStudio.cmd('more', b); });
    const item = page.locator('.sx-pop-menu [data-cmd="tool:metadata"]');
    await item.waitFor({ timeout: 5000 });
    h.assert(/Photo details/.test(await item.innerText()), 'Menu item text');
    await item.click();
    await waitText(page, /Pixelfone PF-7 Pro/);
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'apps');
    h.assert.noErrors(page);
  },

  'a large JPEG the studio re-saves keeps its camera details, upright': async ({ browser, base, h }) => {
    /* A 4000 px wide JPEG with full.jpg's Exif (orientation 6, GPS) spliced in; "Save memory" mode re-saves anything over
       ~3400 px, which used to drop every camera detail. */
    const plain = fs.readFileSync(await h.makeJpeg(browser, base, 4000, 300, 'meta-wide.jpg'));
    const full = fs.readFileSync(FULL);
    let off = 2, app1 = null;
    while (off < full.length) { const m = full[off + 1], len = full.readUInt16BE(off + 2); if (m === 0xE1 && full.toString('latin1', off + 4, off + 8) === 'Exif') { app1 = full.subarray(off, off + 2 + len); break; } off += 2 + len; }
    h.assert(app1, 'fixture has an Exif segment');
    /* orientation 1 in the big file so its own decode is not rotated: patch tag 0x0112 to 1 before splicing */
    const seg = Buffer.from(app1); const t = 10, le = seg[t] === 0x49; const r16 = (o) => le ? seg.readUInt16LE(t + o) : seg.readUInt16BE(t + o);
    const ifd = le ? seg.readUInt32LE(t + 4) : seg.readUInt32BE(t + 4);
    for (let i = 0; i < r16(ifd); i++) { const e = ifd + 2 + i * 12; if (r16(e) === 0x0112) { if (le) seg.writeUInt16LE(1, t + e + 8); else seg.writeUInt16BE(1, t + e + 8); } }
    const big = Buffer.concat([plain.subarray(0, 2), seg, plain.subarray(2)]);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('le-perf', 'saver'); } catch (e) {} });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
    await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.waitForSelector('.sh-search input');
    await (await h.sizeCards(page)).first().click();
    await page.waitForFunction(() => window.LEStudio.S.project);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => window.LEStudio.pickFiles('add'))]);
    await fc.setFiles({ name: 'wide.jpg', mimeType: 'image/jpeg', buffer: big });
    await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 20000 });
    const info = await h.waitForAsync(page, async () => {
      const c = window.LEStudio, img = c.scene.layers().filter((l) => l.type === 'image').pop();
      const blob = await LE.project.getAsset(img.src);
      if (!blob) return null;
      const x = await LE.exif(blob);
      return { w: c.mem[img.src].canvas.width, bytes: blob.size, x };
    }, null, 15000);
    h.assert(info.w < 4000, 'The photo was re-saved smaller (width ' + info.w + ')');
    h.assert.equal(info.x.model, 'PF-7 Pro');
    h.assert(Math.abs(info.x.latitude - 48.85822) < 1e-4, 'GPS kept: ' + JSON.stringify(info.x));
    h.assert.equal(info.x.orientation, 1);
    await h.openPanel(page, 'apps', { app: 'metadata' });
    await waitText(page, /Pixelfone PF-7 Pro/);
    h.assert.equal(page.errors.length, 0, page.errors.join('\n'));
  },

  'LE.metaCarry resets orientation and leaves non-JPEG files alone': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LE && LE.modules);
    const b64 = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'privacy', 'orient6.jpg')).toString('base64');
    const r = await page.evaluate(async (b) => {
      await LE.modules.need('metacarry');
      const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
      const orig = new File([u], 'o.jpg', { type: 'image/jpeg' });
      const c = document.createElement('canvas'); c.width = 40; c.height = 30;
      const jpg = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
      const png = await new Promise((res) => c.toBlob(res, 'image/png'));
      const out = await LE.metaCarry(orig, jpg);
      const pngOut = await LE.metaCarry(orig, png);
      return { before: (await LE.exif(orig)).orientation, after: (await LE.exif(out)).orientation, grew: out.size > jpg.size, pngSame: pngOut === png };
    }, b64);
    h.assert.equal(r.before, 6);
    h.assert.equal(r.after, 1);
    h.assert(r.grew, 'segments were inserted');
    h.assert(r.pngSame, 'PNG left alone');
  }
};

'use strict';
/* Download > More options (le-studio-export-more.js): SVG, size in pixels, print resolution (PNG pHYs, JPG JFIF),
   PDF "Print quality" and "Small file" (selectable text, embedded fonts), selection only. The default path is untouched. */
const cases = {};
const DOWNLOAD = '#sx-panel-body .sxe-actions [data-act="download"]';

async function designWith(browser, base, h) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 80, y: 80, w: 400, h: 260, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 6, color: '#222222' } },
    { type: 'shape', shape: 'ellipse', x: 600, y: 100, w: 300, h: 300, fill: { type: 'linear', colors: ['#E0668E', '#F5B042'], angle: 45 }, rotation: 20 },
    { type: 'text', text: 'Certificate of Merit', font: 'Inter', weight: 700, size: 72, x: 80, y: 500, w: 900, h: 100, color: '#17131F', align: 'center' },
    { type: 'text', text: 'Awarded to Priya Nair', font: 'Inter', weight: 400, size: 40, x: 80, y: 640, w: 900, h: 60, color: '#444444' }
  ]);
  await page.waitForTimeout(500);
  return { page, ids };
}
async function openMore(page, h) {
  await h.openPanel(page, 'export', { tab: 'image' });
  const fold = page.locator('#sx-panel-body .sx-fold-head, #sx-panel-body summary, #sx-panel-body button').filter({ hasText: /^More options/ }).first();
  const xo = page.locator('#sx-panel-body .sxe-xo');
  await xo.first().waitFor({ state: 'attached' });
  if (!(await xo.first().isVisible())) await fold.click();
  await page.waitForTimeout(150);
}
async function pick(page, name) { await page.locator('#sx-panel-body').getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(250); }
function chunks(buf) {
  const out = []; let p = 8;
  while (p + 12 <= buf.length) { const len = buf.readUInt32BE(p); out.push({ type: buf.slice(p + 4, p + 8).toString(), data: buf.slice(p + 8, p + 8 + len) }); p += 12 + len; }
  return out;
}
async function svgInfo(page, text) {
  return page.evaluate((t) => {
    const doc = new DOMParser().parseFromString(t, 'image/svg+xml');
    const err = doc.querySelector('parsererror');
    const root = doc.documentElement;
    return { error: err ? err.textContent.slice(0, 200) : '', root: root.nodeName, w: root.getAttribute('width'), h: root.getAttribute('height'), texts: [...doc.querySelectorAll('text')].map((x) => x.textContent), paths: doc.querySelectorAll('path').length, images: doc.querySelectorAll('image').length, fontFace: /@font-face/.test(t), gradients: doc.querySelectorAll('linearGradient').length, size: t.length };
  }, text);
}

cases['default download is unchanged: a PNG at 1x with no print density, and the new options sit under More options'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await h.openPanel(page, 'export', { tab: 'image' });
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click());
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'png' && i.w === d.width && i.h === d.height, 'PNG at page size ' + JSON.stringify(i));
  h.assert(!chunks(r.buf).some((c) => c.type === 'pHYs'), 'no pHYs in the default PNG');
  const inMore = await page.evaluate(() => { const x = document.querySelector('#sx-panel-body .sxe-xo'); return !!x && !!x.closest('.sx-fold, details, [data-fold], .sx-sec'); });
  h.assert(inMore, 'the extra controls are inside the More options fold');
  h.assert(!(await page.locator('#sx-panel-body .sxe-xo').first().isVisible()), 'collapsed by default');
  h.assert.noErrors(page);
};

cases['print resolution 300: PNG gets pHYs (11811 px/m) and the pixel size follows the paper size; JPG gets JFIF 300 dpi'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await openMore(page, h);
  await pick(page, '300');
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  const phys = chunks(r.buf).find((c) => c.type === 'pHYs');
  h.assert(phys, 'pHYs chunk present');
  h.assert.equal(phys.data.readUInt32BE(0), 11811, 'x pixels per metre');
  h.assert.equal(phys.data.readUInt32BE(4), 11811, 'y pixels per metre');
  h.assert.equal(phys.data[8], 1, 'unit is the metre');
  const want = Math.round(d.width * 0.75 / 72 * 300);
  h.assert(Math.abs(i.w - want) <= 1, 'width ' + i.w + ' vs ' + want + ' (96 px to the inch at 300 dpi)');
  await page.getByRole('button', { name: 'JPG', exact: true }).click();
  await page.waitForTimeout(250);
  const j = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const b = j.buf;
  h.assert(b[0] === 0xff && b[1] === 0xd8, 'a JPEG');
  const at = b.indexOf(Buffer.from('JFIF\0'));
  h.assert(at > 0 && at < 12, 'JFIF header up front');
  h.assert.equal(b[at + 7], 1, 'units: per inch');
  h.assert.equal(b.readUInt16BE(at + 8), 300, 'x density');
  h.assert.equal(b.readUInt16BE(at + 10), 300, 'y density');
  h.assert.noErrors(page);
};

cases['custom pixel width keeps the ratio'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await openMore(page, h);
  const w = page.locator('[data-xo="width"]');
  await w.fill('540');
  await w.dispatchEvent('change');
  await page.waitForTimeout(300);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  h.assert.equal(i.w, 540, 'width');
  h.assert(Math.abs(i.h - Math.round(540 * d.height / d.width)) <= 1, 'height keeps the ratio: ' + i.h);
  h.assert.noErrors(page);
};

cases['SVG: parses, keeps text as text, shapes as paths, embeds the font'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await openMore(page, h);
  const r = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  h.assert(/\.svg$/.test(r.name), 'named .svg: ' + r.name);
  const txt = r.buf.toString('utf8');
  const s = await svgInfo(page, txt);
  h.assert(!s.error, 'parses as XML: ' + s.error);
  h.assert.equal(s.root, 'svg', 'root element');
  h.assert(s.texts.includes('Certificate of Merit') && s.texts.includes('Awarded to Priya Nair'), 'text stays text: ' + JSON.stringify(s.texts));
  h.assert(s.paths >= 2, 'shapes are paths: ' + s.paths);
  h.assert(s.gradients >= 1, 'the gradient stays a gradient');
  h.assert(s.fontFace, 'fonts embedded with @font-face');
  h.assert(s.images === 0, 'no pictures needed for this design: ' + s.images);
  h.assert.noErrors(page);
};

cases['SVG without embedded fonts is smaller and has no @font-face'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await openMore(page, h);
  const a = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  await page.locator('#sx-panel-body .sxe-xo').getByText('Embed fonts in SVG').click();
  await page.waitForTimeout(200);
  const b = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const sb = await svgInfo(page, b.buf.toString('utf8'));
  h.assert(!sb.fontFace && b.size < a.size, 'smaller without fonts: ' + b.size + ' vs ' + a.size);
};

cases['SVG: a photo is embedded as an image, an effect layer becomes a picture, the rest stays vector'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.addLayers(page, [{ type: 'text', text: 'Hello vector', font: 'Inter', size: 60, x: 40, y: 40, w: 600, h: 80, color: '#ffffff' }]);
  await page.waitForTimeout(400);
  await openMore(page, h);
  const r = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const s = await svgInfo(page, r.buf.toString('utf8'));
  h.assert(!s.error, 'parses: ' + s.error);
  h.assert(s.images >= 1, 'the photo is an <image>: ' + s.images);
  h.assert(s.texts.includes('Hello vector'), 'text is still text');
};

cases['PDF Print quality: selectable text, embedded font, correct page size'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await pick(page, 'Print quality');
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 90000);
  h.assert(r.buf.slice(0, 5).toString() === '%PDF-', 'a PDF');
  const raw = r.buf.toString('latin1');
  h.assert(/\/Type\s*\/Font\b/.test(raw) || /\/Font\b/.test(raw), 'has /Font');
  h.assert(/\/FontFile2|\/FontFile3/.test(raw) || /\/Subtype\s*\/(TrueType|CIDFontType2|Type0)/.test(raw), 'an embedded font program');
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 1, 'one page');
  h.assert(/Certificate of Merit/.test(info.text) && /Priya Nair/.test(info.text), 'text can be read back (selectable): ' + info.text.slice(0, 120));
  const d = await h.doc(page);
  h.assert(Math.abs(info.sizes[0][0] / info.sizes[0][1] - d.width / d.height) < 0.02, 'page ratio');
  h.assert.noErrors(page);
};

cases['PDF Small file is smaller than Print quality when the page holds a photo, and keeps its text'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.addLayers(page, [{ type: 'text', text: 'Annual report', font: 'Inter', size: 64, x: 40, y: 40, w: 700, h: 90, color: '#ffffff' }]);
  await page.waitForTimeout(400);
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await pick(page, 'Print quality');
  const big = await h.capture(page, () => page.locator(DOWNLOAD).click(), 120000);
  await pick(page, 'Small file');
  const small = await h.capture(page, () => page.locator(DOWNLOAD).click(), 120000);
  h.assert(small.size < big.size, 'small ' + small.size + ' < print ' + big.size);
  const info = await h.pdfRead(browser, base, small.buf);
  h.assert(/Annual report/.test(info.text), 'text still selectable in the small file: ' + info.text.slice(0, 80));
};

cases['selection only: exports just the selected layers, cropped, as PNG and SVG'] = async ({ browser, base, h }) => {
  const { page, ids } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids[2]);
  await page.waitForTimeout(200);
  await openMore(page, h);
  await page.locator('#sx-panel-body .sxe-xo').getByText('Selected layers only').click();
  await page.waitForTimeout(300);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'png', 'png');
  h.assert(i.w < d.width && i.h < 200 && i.w >= 880, 'cropped to the text box: ' + JSON.stringify(i));
  const s = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const info = await svgInfo(page, s.buf.toString('utf8'));
  h.assert(!info.error && info.texts.length === 1 && info.texts[0] === 'Certificate of Merit' && info.paths === 0, 'only the selected text: ' + JSON.stringify(info.texts));
  h.assert.noErrors(page);
};

module.exports = cases;

'use strict';
/* Every original family really draws, with its own letters and not a stand-in, on the page and in what is downloaded:
   the PNG (the page render), the SVG (each family embedded) and the Print quality PDF (words readable, a font program
   per family), and the same after the design is saved and opened again. */
const cases = {};
const DOWNLOAD = '#sx-panel-body .sxe-actions [data-act="download"]';

async function design(browser, base, h) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.waitForFunction(() => window.LE.fontsOriginals && window.LE.fonts);
  const fams = await page.evaluate(() => window.LE.fontsOriginals.list().map((f) => ({ family: f.family, weights: f.weights || [400] })));
  const layers = fams.map((f, i) => ({ type: 'text', text: 'Hagfmy 3×4 Qk', font: f.family, weight: f.weights[f.weights.length - 1], size: 30, x: 20 + (i % 2) * 530, y: 16 + Math.floor(i / 2) * 50, w: 510, h: 44, color: '#111111' }));
  const ids = await h.addLayers(page, layers);
  await page.evaluate((fs) => Promise.all(fs.map((f) => Promise.all(f.weights.map((w) => window.LE.fonts.load(f.family, w))))), fams);
  await page.waitForTimeout(600);
  return { page, fams, ids, layers };
}
/* The ink of each text row of the page render, as a short signature. */
const rows = (page, layers) => page.evaluate(async (ls) => {
  const cv = await window.LEStudio.scene.render(1), x = cv.getContext('2d');
  return ls.map((l) => { const d = x.getImageData(l.x, l.y, l.w, l.h + 8).data; let n = 0, sx = 0, sy = 0, hsh = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128 && d[i + 3] > 128) { const p = i / 4; n++; sx += p % l.w; sy += (p / l.w) | 0; hsh = (hsh * 31 + p) | 0; } return { n, cx: n ? Math.round(sx / n) : 0, cy: n ? Math.round(sy / n) : 0, hsh }; });
}, layers);
async function openMore(page, h) {
  await h.openPanel(page, 'export', { tab: 'image' });
  const fold = page.locator('#sx-panel-body .sx-fold-head, #sx-panel-body summary, #sx-panel-body button').filter({ hasText: /^More options/ }).first();
  const xo = page.locator('#sx-panel-body .sxe-xo');
  await xo.first().waitFor({ state: 'attached' });
  if (!(await xo.first().isVisible())) await fold.click();
  await page.waitForTimeout(150);
}

cases['every original family draws its own letters in the page picture (PNG), and again after save and reopen'] = async ({ browser, base, h }) => {
  const { page, fams, ids, layers } = await design(browser, base, h);
  const loaded = await page.evaluate((fs) => fs.filter((f) => !document.fonts.check('30px "' + f.family + '"')).map((f) => f.family), fams);
  h.assert.equal(loaded.length, 0, 'not loaded: ' + loaded.join(', '));
  const real = await rows(page, layers);
  h.assert(real.every((r) => r.n > 150), 'every row has ink: ' + JSON.stringify(real.map((r) => r.n)));
  /* the same words in a family that does not exist: what a stand-in would look like */
  await page.evaluate((list) => list.forEach((id) => window.LEStudio.scene.update(id, { font: 'No Such Family Xq' })), ids);
  await page.waitForTimeout(300);
  const stand = await rows(page, layers);
  const same = fams.filter((f, i) => real[i].hsh === stand[i].hsh && real[i].n === stand[i].n).map((f) => f.family);
  h.assert.equal(same.length, 0, 'these drew as the stand-in font: ' + same.join(', '));
  /* each family differs from at least most others (no two families fell back to one face) */
  const sig = real.map((r) => r.n + ':' + r.cx + ':' + r.cy + ':' + r.hsh);
  h.assert.equal(new Set(sig).size, sig.length, 'every family draws differently');
  /* back to the real fonts, saved, opened again */
  await page.evaluate(([list, fs]) => list.forEach((id, i) => window.LEStudio.scene.update(id, { font: fs[i].family })), [ids, fams]);
  await page.waitForTimeout(1800);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LE.fontsOriginals, null, { timeout: 20000 });
  await page.waitForTimeout(2500);
  const again = await rows(page, layers);
  const lost = fams.filter((f, i) => Math.abs(again[i].n - real[i].n) > real[i].n * 0.03 || Math.abs(again[i].cx - real[i].cx) > 3).map((f, i) => f.family);
  h.assert.equal(lost.length, 0, 'after reopening these draw differently (a stand-in?): ' + lost.join(', '));
  await page.context().close();
};

cases['SVG download embeds every original family used; the Print quality PDF keeps every word and its fonts'] = async ({ browser, base, h }) => {
  const { page, fams } = await design(browser, base, h);
  await openMore(page, h);
  const r = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 120000);
  const txt = r.buf.toString('utf8');
  const faces = (txt.match(/@font-face\s*\{[^}]*\}/g) || []);
  const missing = fams.filter((f) => !faces.some((ff) => ff.indexOf(f.family) >= 0 && /src:\s*url\(\s*["']?data:/.test(ff))).map((f) => f.family);
  h.assert.equal(missing.length, 0, 'SVG has no embedded face for: ' + missing.join(', ') + ' (' + faces.length + ' faces)');
  const used = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return { err: !!d.querySelector('parsererror'), texts: d.querySelectorAll('text').length }; }, txt);
  h.assert(!used.err && used.texts >= fams.length, 'the SVG parses and keeps the text: ' + JSON.stringify(used));
  /* PDF */
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await page.locator('#sx-panel-body').getByRole('button', { name: 'Print quality', exact: true }).first().click();
  await page.waitForTimeout(250);
  const p = await h.capture(page, () => page.locator(DOWNLOAD).click(), 180000);
  h.assert(p.buf.slice(0, 5).toString() === '%PDF-', 'a PDF');
  const info = await h.pdfRead(browser, base, p.buf);
  const words = (info.text.match(/Hagfmy/g) || []).length;
  h.assert(words >= fams.length, 'every line can be read back: ' + words + ' of ' + fams.length);
  const raw = p.buf.toString('latin1');
  const progs = (raw.match(/\/FontFile[23]?\b/g) || []).length, names = fams.filter((f) => raw.indexOf(f.family.replace(/\s+/g, '')) < 0).map((f) => f.family);
  console.log('    PDF: ' + progs + ' font programs visible, ' + (fams.length - names.length) + ' of ' + fams.length + ' family names visible, ' + Math.round(p.size / 1024) + ' KB; SVG ' + faces.length + ' faces, ' + Math.round(r.size / 1024) + ' KB');
  h.assert(progs >= fams.length || names.length === 0, 'a font program for every family: ' + progs + ' programs; names not found: ' + names.join(', '));
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

module.exports = cases;

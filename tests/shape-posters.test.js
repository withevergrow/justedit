'use strict';
/* Shape posters (scripts/gen-media/shape-posters.js): eight gallery templates that pair cut-out people with shapes from the
   shape engine. Each one passes the open-format reader with no script, opens from Design → Templates in the studio with its
   svg shapes and photos, and has its landing-page previews (assets/photos/shapes/posters/, listed in
   assets/data/shapes/posters.json) at the right sizes. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const GALLERY = path.join(ROOT, 'assets/data/templates/gallery');
const LIST = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/shapes/posters.json'), 'utf8'));
const cases = {};

async function studio(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  return page;
}

cases['posters.json: eight designs, each a gallery template with its shape families and previews'] = async ({ h }) => {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  const families = (() => { const box = { window: {} }; box.window.window = box.window; require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-shapes.js'), 'utf8'), box); return box.window.LE.shapes.families.map((f) => f.id); })();
  h.assert.equal(LIST.length, 8, 'eight designs');
  h.assert.equal(new Set(LIST.map((d) => d.id)).size, 8, 'unique ids');
  LIST.forEach((d) => {
    h.assert(/^[a-z0-9][a-z0-9-]{1,63}$/.test(d.id) && d.title && d.kind, 'id, title, kind: ' + d.id);
    const t = ix.templates.find((x) => x.id === d.template);
    h.assert(t, d.id + ' is in the gallery index');
    const size = ix.sizes.find((s) => s.id === t.size);
    h.assert.equal(d.w + 'x' + d.h, size.w + 'x' + size.h, d.id + ' size matches its template');
    h.assert(Array.isArray(d.families) && d.families.length >= 2 && d.families.every((f) => families.indexOf(f) >= 0), d.id + ' names real shape families');
    h.assert.equal(d.img, 'assets/photos/shapes/posters/' + d.id + '.webp', d.id + ' img');
    h.assert.equal(d.img540, 'assets/photos/shapes/posters/' + d.id + '-540.webp', d.id + ' img540');
    h.assert(fs.existsSync(path.join(GALLERY, 'previews', d.template + '.webp')), d.id + ' gallery thumbnail');
  });
};

cases['previews exist at 1080 and 540 wide with the design proportions'] = async ({ h }) => {
  LIST.forEach((d) => {
    [[d.img, 1080], [d.img540, 540]].forEach(([rel, w]) => {
      const file = path.join(ROOT, rel);
      h.assert(fs.existsSync(file), rel + ' exists');
      const info = h.imageInfo(fs.readFileSync(file));
      h.assert.equal(info.type, 'webp', rel + ' is webp');
      h.assert.equal(info.w + 'x' + info.h, w + 'x' + Math.round(w * d.h / d.w), rel + ' size');
      h.assert(fs.statSync(file).size < 400 * 1024, rel + ' under 400 KB');
    });
  });
};

cases['each design: open format, no script, shapes from the engine, cut-out photos from the library'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.need(page, ['templates', 'design']);
  for (const d of LIST) {
    const raw = fs.readFileSync(path.join(GALLERY, 't', d.template + '.json'), 'utf8');
    h.assert(!/<script|javascript:|on[a-z]+\s*=|foreignObject/i.test(raw), d.id + ': no script');
    const doc = JSON.parse(raw);
    const layers = doc.pages[0].layers;
    const svgs = layers.filter((l) => l.type === 'svg');
    h.assert(svgs.length >= 2, d.id + ': shape layers');
    svgs.forEach((l) => h.assert(l.svg.length < 200000 && /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox=/.test(l.svg), d.id + ': clean engine svg in ' + l.id));
    const photos = layers.filter((l) => l.type === 'image');
    h.assert(photos.length >= 1 && photos.every((l) => /^stock:people-photo#\d+$/.test(l.src)), d.id + ': cut-out photo slots');
    h.assert(layers.some((l) => l.type === 'text'), d.id + ': live text');
    const r = await page.evaluate(async (json) => {
      const x = JSON.parse(json);
      x.pages.forEach((pg) => pg.layers.forEach((l) => { if (l.type === 'image') delete l.src; }));
      const res = await LE.design.parse(x, {});
      return { ok: res.ok, errors: res.errors.slice(0, 3), svgWarn: (res.warnings || []).filter((w) => /svg/i.test(String(w.path || '') + ' ' + String(w.message || ''))).slice(0, 3),
        svgs: res.ok ? res.project.pages[0].layers.filter((l) => l.type === 'svg' && l.svg).length : 0 };
    }, raw);
    h.assert(r.ok, d.id + ' refused: ' + JSON.stringify(r.errors));
    h.assert(!r.svgWarn.length, d.id + ' svg warnings: ' + JSON.stringify(r.svgWarn));
    h.assert.equal(r.svgs, svgs.length, d.id + ': every shape survives the sanitiser');
  }
  h.assert.noErrors(page, [/404/]);
};

cases['each design opens from Design → Templates in the studio'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Blank'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-search input', { timeout: 20000 });
  await page.fill('#sx-panel-body .tpg-search input', 'shape poster');
  await page.waitForSelector('#sx-panel-body .tpg-card[data-tpl="' + LIST[0].template + '"]', { timeout: 20000 });
  const found = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => c.getAttribute('data-tpl')));
  LIST.forEach((d) => h.assert(found.indexOf(d.template) >= 0, 'search "shape poster" finds ' + d.template));
  /* the first by clicking its card, the rest through the gallery's own apply */
  await page.click('#sx-panel-body .tpg-card[data-tpl="' + LIST[0].template + '"]');
  await page.waitForFunction((w) => { const d = window.LEStudio.scene.toJSON(); return d.width === w && d.layers.length > 4; }, LIST[0].w, { timeout: 20000 });
  for (const d of LIST) {
    if (d !== LIST[0]) {
      await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Blank'));
      const how = await page.evaluate((id) => LE.templates.apply(id), d.template);
      h.assert.equal(how, 'replace', d.id + ' fills the blank page');
    }
    const doc = await h.doc(page);
    h.assert.equal(doc.width + 'x' + doc.height, d.w + 'x' + d.h, d.id + ' size');
    h.assert(doc.layers.filter((l) => l.type === 'svg' && l.svg).length >= 2, d.id + ' shape layers on the page');
    h.assert(doc.layers.some((l) => l.type === 'image' && l.src && !String(l.src).startsWith('stock:')), d.id + ' photo resolved');
    h.assert(doc.layers.some((l) => l.type === 'text' && l.text), d.id + ' text');
  }
  h.assert.noErrors(page, [/404/]);
};

module.exports = cases;

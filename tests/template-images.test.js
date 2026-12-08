'use strict';
/* Every template in the gallery brings in all of its photos: after LE.templates.apply, each image layer of the page
   (and an image background) points at a scene asset whose bitmap has loaded (naturalWidth / width > 0). */
const fs = require('fs');
const path = require('path');

const GALLERY = path.join(__dirname, '..', 'assets', 'data', 'templates', 'gallery');
const cases = {};

async function check(page, ids, mode) {
  return page.evaluate(async ({ ids, mode }) => {
    const c = window.LEStudio;
    const bad = [];
    let images = 0;
    function size(rec) {
      if (!rec) return 0;
      const x = rec.canvas || rec.image || rec.bitmap || rec;
      return (x && (x.naturalWidth || x.width)) || 0;
    }
    for (const id of ids) {
      c.newDesign(1080, 1080, 'T');
      const r = await LE.templates.apply(id, mode);
      if (!r) { bad.push(id + ': apply returned ' + r); continue; }
      const d = c.scene._doc;
      const list = (d.layers || []).filter((l) => l.type === 'image');
      if (d.background && d.background.type === 'image') list.push(d.background);
      for (const l of list) {
        images++;
        if (!l.src) { bad.push(id + ': ' + (l.id || 'background') + ' has no photo'); continue; }
        const t0 = Date.now();
        let rec = c.scene._assets && c.scene._assets[l.src];
        while (!(size(rec) > 0) && Date.now() - t0 < 8000) {
          if (rec && rec.ready) { try { await rec.ready; } catch (e) { break; } }
          await new Promise((res) => setTimeout(res, 100));
          rec = c.scene._assets && c.scene._assets[l.src];
        }
        if (!(size(rec) > 0)) bad.push(id + ': ' + (l.id || 'background') + ' did not load (' + l.src + ')');
      }
    }
    return { bad, images };
  }, { ids, mode });
}

function templates() {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  return ix.templates.filter((t) => {
    const d = JSON.parse(fs.readFileSync(path.join(GALLERY, 't', t.id + '.json'), 'utf8'));
    return d.pages.some((p) => p.layers.some((l) => l.type === 'image') || (p.background && p.background.type === 'image'));
  }).map((t) => t.id);
}

function run(mode) {
  return async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
    await h.settle(page);
    await h.need(page, ['templates']);
    const ids = templates();
    const r = await check(page, ids, mode);
    h.assert(r.images >= ids.length, 'image layers checked: ' + r.images);
    h.assert(r.bad.length === 0, r.bad.length + ' missing photos:\n' + r.bad.slice(0, 40).join('\n'));
  };
}

cases['every template with photos imports all of them into the page (replace)'] = run('replace');
cases['every template with photos imports all of them as a new design'] = run('new');

/* An installed app can hold an older stock-local.json whose files a later release removed: every ordinary request for the
   manifest gets one that names only photos that are gone; only a fresh (?fresh=, cache: 'reload') request gets the real one. Every photo still comes in. */
cases['a stale cached stock manifest that names removed photos still brings in every photo'] = async ({ browser, base, h }) => {
  const real = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'stock-local.json'), 'utf8'));
  const stale = Object.assign({}, real, { images: real.images.map((im) => Object.assign({}, im, { file: im.file.replace(/\.webp$/, '-removed.webp'), thumb: (im.thumb || im.file).replace(/\.webp$/, '-removed.webp') })) });
  let served = 0;
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.route('**/assets/data/stock-local.json*', (r) => { const fresh = /[?&]fresh=/.test(r.request().url()); if (fresh) served++; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fresh ? real : stale) }); });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  await h.need(page, ['templates']);
  const ids = templates().filter((id) => !/^pp-/.test(id)).slice(0, 25);
  h.assert(!(await page.evaluate(() => !!(LE.stockLocal && LE.stockLocal.ready()))), 'the manifest was not read before the route');
  const r = await check(page, ids, 'replace');
  h.assert(served >= 1, 'the manifest was fetched past the cache: ' + served);
  h.assert(r.bad.length === 0, r.bad.length + ' missing photos:\n' + r.bad.join('\n'));
};

module.exports = cases;

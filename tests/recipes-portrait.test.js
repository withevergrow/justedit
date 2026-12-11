'use strict';
/* Recipe studio (/recipes/studio/): a portrait photo stays portrait everywhere (the cards, the photo, the download), a
   phone photo stored sideways with EXIF orientation 6 opens upright, and every slow click answers at once (aria-busy). */
const cases = {};

/* A 1080 x 1600 portrait JPEG (orange top, blue bottom), or the same picture stored as 1600 x 1080 with EXIF orientation 6
   ("turn right to show"), the way phone cameras save it. Built in the page; returned as bytes. */
async function photoBytes(page, exif6) {
  const arr = await page.evaluate(async (exif6) => {
    const P = document.createElement('canvas'); P.width = 1080; P.height = 1600;
    const x = P.getContext('2d');
    x.fillStyle = '#d9774a'; x.fillRect(0, 0, 1080, 800);
    x.fillStyle = '#2d5d8a'; x.fillRect(0, 800, 1080, 800);
    let C = P;
    if (exif6) {
      C = document.createElement('canvas'); C.width = 1600; C.height = 1080;
      const y = C.getContext('2d'); y.translate(0, 1080); y.rotate(-Math.PI / 2); y.drawImage(P, 0, 0);
    }
    const b = await new Promise((r) => C.toBlob(r, 'image/jpeg', 0.9));
    let u = new Uint8Array(await b.arrayBuffer());
    if (exif6) {
      const app1 = [0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01,
        0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
      u = Uint8Array.from([].concat(Array.from(u.subarray(0, 2)), app1, Array.from(u.subarray(2))));
    }
    return Array.from(u);
  }, !!exif6);
  return Buffer.from(arr);
}
async function ready(page) {
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle() &&
    document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 3, null, { timeout: 30000 });
}
/* The shape of everything that shows the photo. */
function shapes(page) {
  return page.evaluate(() => {
    const ST = window.LERecipesPage.state;
    const box = document.getElementById('rx-compare').getBoundingClientRect();
    const before = document.querySelector('#rx-compare canvas.is-before');
    const px = (yy) => Array.from(before.getContext('2d').getImageData(Math.round(before.width / 2), Math.round(before.height * yy), 1, 1).data);
    const cards = [...document.querySelectorAll('#rx-looks .rx-tile.is-ready')].slice(0, 4).map((t) => {
      const a = t.querySelector('.rx-tile-art').getBoundingClientRect(), im = t.querySelector('img');
      return { art: a.width / a.height, img: im.naturalWidth / im.naturalHeight, fit: getComputedStyle(im).objectFit };
    });
    return { photo: [ST.photo.width, ST.photo.height], full: [ST.photoFull.width, ST.photoFull.height], box: box.width / box.height, top: px(0.1), bottom: px(0.9), cards };
  });
}
function portraitEverywhere(h, s, label) {
  h.assert.equal(s.full.join('x'), '1080x1600', label + ': the photo is 1080 x 1600, upright');
  const ar = 1080 / 1600;
  h.assert(Math.abs(s.box - ar) < 0.02, label + ': the photo on screen keeps its shape: ' + s.box.toFixed(3));
  h.assert(s.top[0] > s.top[2] + 60 && s.bottom[2] > s.bottom[0] + 60, label + ': the top of the photo is at the top: ' + s.top + ' / ' + s.bottom);
  h.assert(s.cards.length >= 3, label + ': cards drawn');
  s.cards.forEach((c, i) => {
    h.assert(Math.abs(c.art - ar) < 0.03, label + ': card ' + i + ' is portrait like the photo, not 4:3: ' + c.art.toFixed(3));
    /* a look with its own border (Press Print) is a little wider than the photo */
    h.assert(Math.abs(c.img - ar) < 0.05, label + ': card ' + i + ' shows the whole photo, not a landscape crop: ' + c.img.toFixed(3));
    h.assert.equal(c.fit, 'contain', label + ': card ' + i + ' fits the photo without cutting it');
  });
}
async function dropFile(page, buf, name) {
  await page.evaluate(({ arr, name }) => {
    const f = new File([Uint8Array.from(arr)], name, { type: 'image/jpeg' });
    const dt = new DataTransfer(); dt.items.add(f);
    document.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true }));
    document.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, { arr: Array.from(buf), name });
}
async function downloadSize(page, h) {
  await page.click('#rx-download');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rx-dl-go')]);
  const buf = require('fs').readFileSync(await dl.path());
  const info = h.imageInfo(buf);
  await page.waitForFunction(() => !(window.LE.recipesExport && window.LE.recipesExport.isOpen()));
  return info.w + 'x' + info.h;
}

cases['portrait photo: chosen or dropped, the cards, the photo and the download stay portrait; EXIF 6 opens upright'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop', { acceptDownloads: true });
  await page.waitForFunction(() => window.LERecipesPage);
  const portrait = await photoBytes(page, false);
  const sideways = await photoBytes(page, true);
  /* chosen with the file picker */
  await page.setInputFiles('#rx-photo', { name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: portrait });
  await ready(page);
  portraitEverywhere(h, await shapes(page), 'picker');
  await page.click('#rx-looks .rx-tile[data-id="teal-dream"]');
  await page.waitForFunction(() => window.LERecipesPage.idle() && window.LERecipesPage.state.look);
  h.assert.equal(await downloadSize(page, h), '1080x1600', 'the download keeps the photo\'s size and orientation');
  /* a phone photo, stored sideways with EXIF orientation 6, dropped on the page */
  await dropFile(page, sideways, 'phone.jpg');
  await page.waitForFunction(() => window.LERecipesPage.state.photoName === 'phone.jpg');
  await ready(page);
  portraitEverywhere(h, await shapes(page), 'EXIF 6 drop');
  h.assert.equal(await downloadSize(page, h), '1080x1600', 'the EXIF 6 photo downloads upright');
  /* a landscape photo brings back landscape cards */
  await page.evaluate(() => window.LERecipesPage.openSample('people-07', true));
  await ready(page);
  const l = await page.$eval('#rx-looks .rx-tile.is-ready .rx-tile-art', (a) => { const r = a.getBoundingClientRect(); return r.width / r.height; });
  h.assert(Math.abs(l - 1.5) < 0.03, 'a 3:2 photo gets 3:2 cards: ' + l.toFixed(3));
  h.assert.noErrors(page);
};

cases['phone: a portrait photo gets three cards a row that fit the sheet, the zoom bar clears the sheet, nothing scrolls sideways'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'phone');
  await page.waitForFunction(() => window.LERecipesPage);
  await page.setInputFiles('#rx-photo', { name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: await photoBytes(page, false) });
  await ready(page);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#rx-looks .rx-tile')].slice(0, 4).map((t) => t.getBoundingClientRect());
    const bar = document.querySelector('.rx-stagebar .rx-tb').getBoundingClientRect(), panel = document.getElementById('rx-panel').getBoundingClientRect();
    return { tops: tiles.map((t) => Math.round(t.top)), w: Math.round(tiles[0].width), barBottom: bar.bottom, panelTop: panel.top, sheet: document.body.classList.contains('rx-sheet-on') };
  });
  h.assert(r.sheet, 'the Looks sheet is up');
  h.assert(r.tops[0] === r.tops[1] && r.tops[1] === r.tops[2] && r.tops[3] > r.tops[2], 'three portrait cards a row: ' + r.tops);
  h.assert(r.w >= 100, 'cards stay at least 100 px wide: ' + r.w);
  h.assert(r.barBottom <= r.panelTop + 1, 'the zoom bar is not under the sheet: ' + r.barBottom + ' > ' + r.panelTop);
  h.assert(await h.noOverflow(page), 'the page does not scroll sideways');
  h.assert.noErrors(page);
};

cases['busy feedback: samples, look cards, Download and the panel answer at once with aria-busy, and clear when done'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  h.assert(await page.evaluate(() => !!(window.LE.motion && window.LE.motion.reveal)), 'the motion kit (LE.motion) is on the page');
  /* A sample: the button and the drop zone are busy from the click until the photo is on screen. */
  await page.route(/assets\/photos\/collage\/[a-z]+-\d\d\.jpg$/, async (route) => { await new Promise((r) => setTimeout(r, 600)); route.continue(); });
  const s = await page.evaluate(() => {
    const b = document.querySelector('.rx-sample[data-sample="travel-05"]');
    b.click();
    return { sample: b.getAttribute('aria-busy'), zone: document.getElementById('rx-dropzone').getAttribute('aria-busy'), title: document.getElementById('rx-dz-title').textContent, spin: document.querySelector('#rx-dropzone .btn').classList.contains('is-loading') };
  });
  h.assert.equal(s.sample, 'true', 'the sample button is busy at once');
  h.assert.equal(s.zone, 'true', 'the drop zone is busy at once');
  h.assert(/Opening your photo/.test(s.title) && s.spin, 'the drop zone says it is opening the photo, with the button spinner: ' + JSON.stringify(s));
  await ready(page);
  const s2 = await page.evaluate(() => ({ sample: document.querySelector('.rx-sample[data-sample="travel-05"]').hasAttribute('aria-busy'), zone: document.getElementById('rx-dropzone').hasAttribute('aria-busy'), title: document.getElementById('rx-dz-title').textContent }));
  h.assert(!s2.sample && !s2.zone && /Open a photo/.test(s2.title), 'busy clears once the photo is on screen: ' + JSON.stringify(s2));
  /* A look card: pressed and busy in the same frame as the click; busy until the look is on the photo. */
  await page.evaluate(() => {
    window.__busy = [];
    new MutationObserver((ms) => ms.forEach((m) => window.__busy.push([m.target.dataset.id || m.target.id, m.target.getAttribute('aria-busy')]))).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['aria-busy'] });
  });
  const c = await page.evaluate(() => {
    const t = document.querySelector('#rx-looks .rx-tile[data-id="x-teal-orange"]') || document.querySelector('#rx-looks .rx-tile[data-id]:not([aria-pressed="true"])');
    t.click();
    return { id: t.dataset.id, busy: t.getAttribute('aria-busy'), pressed: t.getAttribute('aria-pressed'), cls: t.classList.contains('is-busy') };
  });
  h.assert(c.busy === 'true' && c.pressed === 'true' && c.cls, 'the card is pressed and busy at once: ' + JSON.stringify(c));
  await page.waitForFunction((id) => !document.querySelector('#rx-looks .rx-tile[data-id="' + id + '"]').hasAttribute('aria-busy') && window.LERecipesPage.idle(), c.id, { timeout: 30000 });
  const log = await page.evaluate(() => window.__busy);
  h.assert(log.some((x) => x[0] === 'rx-compare' && x[1] === 'true'), 'the photo is marked busy while the look is drawn: ' + JSON.stringify(log));
  h.assert.equal(await page.evaluate((id) => window.LERecipesPage.state.look.metadata.id === id, c.id), true, 'the look is applied');
  h.assert(await page.evaluate(() => !document.querySelector('#rx-looks [aria-busy], #rx-compare[aria-busy]')), 'nothing stays busy');
  /* Choosing a look does not draw every card again (they used to blink back to their skeletons). */
  const marked = await page.evaluate(() => { document.querySelectorAll('#rx-looks .rx-tile').forEach((t) => { t.__kept = 1; }); return document.querySelectorAll('#rx-looks .rx-tile').length; });
  await page.click('#rx-looks .rx-tile[data-id="teal-dream"]');
  await page.waitForFunction(() => window.LERecipesPage.idle() && window.LERecipesPage.state.look.metadata.id === 'teal-dream');
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('#rx-looks .rx-tile')].filter((t) => t.__kept).length), marked, 'the cards stay as they are');
  /* Download: the button is busy (the app's button spinner) until the panel is open; the panel's Download button is busy
     while the full-size photo is drawn. */
  const d = await page.evaluate(() => { const b = document.getElementById('rx-download'); b.click(); return b.getAttribute('aria-busy'); });
  h.assert.equal(d, 'true', 'Download is busy at once');
  await page.waitForSelector('#rx-dl-go');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  h.assert(await page.evaluate(() => !document.getElementById('rx-download').hasAttribute('aria-busy') && !document.getElementById('rx-dl-go').hasAttribute('aria-busy')), 'busy clears when the panel is ready');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.rx-dl'));
  const p = await page.evaluate(() => {
    LE.recipesExport.open({ base: 'x', look: 'y', source: () => new Promise(() => {}), save() {}, say() {}, done() {} });
    const go = document.getElementById('rx-dl-go'), est = document.getElementById('rx-dl-est');
    const r = { busy: go.getAttribute('aria-busy'), disabled: go.disabled, wait: est.classList.contains('is-wait'), sk: !!est.querySelector('.le-sk'), text: est.textContent };
    LE.recipesExport.close();
    return r;
  });
  h.assert(p.busy === 'true' && p.disabled && p.wait && p.sk && /Preparing/.test(p.text), 'the panel shows a skeleton line and a busy Download while it prepares: ' + JSON.stringify(p));
  h.assert.noErrors(page);
};

cases['busy feedback under reduced motion: the same states, nothing sweeps'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop', { reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  await page.click('.rx-sample');
  await ready(page);
  const r = await page.evaluate(() => {
    const t = document.querySelector('#rx-looks .rx-tile[data-id="teal-dream"]');
    t.click();
    const anim = getComputedStyle(t.querySelector('.rx-tile-art'), '::before').animationName;
    return { busy: t.getAttribute('aria-busy'), anim };
  });
  h.assert.equal(r.busy, 'true', 'the card is still marked busy');
  h.assert.equal(r.anim, 'none', 'its sweep does not move under reduced motion');
  await page.waitForFunction(() => window.LERecipesPage.idle() && !document.querySelector('#rx-looks [aria-busy]'));
  h.assert.noErrors(page);
};

module.exports = cases;

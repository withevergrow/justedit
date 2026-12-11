'use strict';
/* The working tools on their own pages: /background-remover/ (le-tool-remover.js) and /gradient-maker/ (le-tool-gradient.js,
   le-grad-editor.js), their hand-off to the studio, and the studio's Gradient maker editor (le-studio-gradients.js) that shares
   the controls. No background-removal model is downloaded: the page's own model request is made to fail, and a mask is put
   in through the page's hook (window.LERemoverPage.setMask). */
const cases = {};

/* ---------- helpers ---------- */
const MODEL_HOSTS = /huggingface\.co|hf\.co|githubusercontent\.com|github\.com|\.onnx(\?|$)/;
async function blockModels(page) { await page.route((u) => MODEL_HOSTS.test(u.href), (r) => r.abort()); }

async function removerPage(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/background-remover/', viewport || 'desktop');
  await blockModels(page);
  await page.waitForFunction(() => window.LERemoverPage, null, { timeout: 15000 });
  return page;
}
/* A photo made in the page and opened through the page's own hook (the same call the drop zone makes). */
async function openPhoto(page) {
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400;
    const x = c.getContext('2d'); x.fillStyle = '#2a7'; x.fillRect(0, 0, 600, 400); x.fillStyle = '#e52'; x.fillRect(150, 100, 300, 200);
    return new Promise((r) => c.toBlob((b) => { window.LERemoverPage.open(new File([b], 'my photo.png', { type: 'image/png' })); r(); }, 'image/png'));
  });
  await page.waitForFunction(() => window.LERemoverPage.state().photo, null, { timeout: 10000 });
  /* The page tries the model first (the request fails here); wait until it has finished trying. */
  await page.waitForFunction(() => { const s = window.LERemoverPage.state(); return !s.busy && (s.mask || !document.querySelector('[data-tw-err]').hidden); }, null, { timeout: 30000 });
}
function putMask(page) {
  return page.evaluate(() => {
    const m = document.createElement('canvas'); m.width = 600; m.height = 400;
    const x = m.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(300, 200, 150, 0, 7); x.fill();
    window.LERemoverPage.setMask(m);
  });
}
async function seedPage(browser, base, h, viewport) { return h.open(browser, base, '/404.html', viewport || 'desktop'); }
function putRecord(page, rec) {
  return page.evaluate(async (rec) => {
    await new Promise((res, rej) => {
      const req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = () => rej(req.error);
      req.onsuccess = () => { const db = req.result, tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(Object.assign({ at: Date.now() }, rec), 'handoff'); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
    });
    localStorage.setItem('le-handoff-at', String(Date.now()));
  }, rec);
}
/* The hand-off record as the tool page wrote it. Blob fields come back as plain facts. */
function readRecord(page) {
  return page.evaluate(() => new Promise((res, rej) => {
    const req = indexedDB.open('localeditor', 1);
    req.onerror = () => rej(req.error);
    req.onsuccess = () => {
      const g = req.result.transaction('kv').objectStore('kv').get('handoff');
      g.onsuccess = () => {
        const r = g.result; req.result.close();
        if (!r) { res(null); return; }
        const meta = r.meta || {}, c = meta.cutout;
        res({
          blobType: r.blob ? r.blob.type : null, blobSize: r.blob ? r.blob.size : 0, blobIsBlob: r.blob instanceof Blob,
          meta: JSON.parse(JSON.stringify(meta, (k, v) => v instanceof Blob ? '[blob]' : v)),
          maskIsBlob: !!(c && c.mask instanceof Blob), maskType: c && c.mask instanceof Blob ? c.mask.type : null
        });
      };
      g.onerror = () => rej(g.error);
    };
  }));
}
/* Click the tool's button and stop the page from leaving, so the record it wrote can be read before the studio uses it. */
async function holdNavigation(page, pattern) { await page.route(pattern, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>held</title>' })); }
async function toStudio(page, base, query) {
  page.errors.length = 0;
  await page.goto(base + '/studio/' + query, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 20000 });
}
const noOverflow375 = (page) => page.evaluate(() => document.documentElement.scrollWidth <= 375);

async function gradPage(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/gradient-maker/', viewport || 'desktop');
  await page.waitForFunction(() => window.LEGradientPage && document.querySelector('.lge-bar'), null, { timeout: 15000 });
  return page;
}
const gspec = (page) => page.evaluate(() => window.LEGradientPage.spec());
async function box(page, sel, nth) { const b = await page.locator(sel).nth(nth || 0).boundingBox(); if (!b) throw new Error('no box for ' + sel); return b; }
/* A real mouse drag from a point to a point. */
async function mdrag(page, a, b, steps) {
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: steps || 8 }); await page.mouse.up();
}
const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
/* Stop positions, 0..1, as the bar shows them. */
const stopPos = (page, root) => page.evaluate((r) => [...document.querySelectorAll((r || '') + ' .lge-stop')].map((e) => +e.getAttribute('aria-valuenow') / 100), root || '');

/* ============================================================ A. background remover page ============================================================ */

cases['remover page: the tool section, drop zone and privacy line are there; the work area waits for a photo'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  h.assert(await page.isVisible('#tool'), '#tool');
  h.assert(await page.isVisible('#tool .tw-drop'), 'drop zone');
  h.assert(await page.isVisible('#tool .tw-priv'), 'privacy line');
  h.assert((await page.textContent('#tool .tw-priv')).trim().length > 5, 'privacy text');
  h.assert(!(await page.isVisible('#tool .tw-work')), 'work area is hidden before a photo');
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().photo), false);
  h.assert.noErrors(page, [/Failed to load resource/, /net::ERR/]);
};

cases['remover page: a photo opens (work area shows, drop zone hides) and the page stays usable when the model cannot be fetched'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  await openPhoto(page);
  h.assert(await page.isVisible('#tool .tw-work'), 'work area');
  h.assert(!(await page.isVisible('#tool .tw-drop')), 'drop zone hides');
  const s = await page.evaluate(() => LERemoverPage.state());
  h.assert(s.photo && s.w === 600 && s.h === 400, JSON.stringify(s));
  /* No model: nothing broke, the controls answer, Another photo is there, the busy cover is gone. */
  h.assert(!(await page.isVisible('[data-tw-busy]')), 'busy cover');
  h.assert(await page.isEnabled('[data-tw-studio]'), 'studio button');
  await page.click('[data-tw-brush] [data-tool="erase"]');
  h.assert(await page.isVisible('[data-tw-sizerow]'), 'brush size shows with a brush');
  await page.click('[data-tw-brush] [data-tool=""]');
  /* A mask can still be put in. */
  await putMask(page);
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().mask), true);
};

cases['remover page: changing the backdrop updates the state and the download button'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  await openPhoto(page); await putMask(page);
  h.assert.equal(await page.textContent('[data-tw-png]'), 'Download PNG');
  await page.click('[data-tw-bgs] [data-bg="#FFFFFF"]');
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().bg), '#FFFFFF');
  h.assert.equal(await page.textContent('[data-tw-png]'), 'Download JPG');
  await page.evaluate(() => LERemoverPage.setBg('blur'));
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().bg), 'blur');
  await page.evaluate(() => LERemoverPage.setBg('none'));
  h.assert.equal(await page.textContent('[data-tw-png]'), 'Download PNG');
  await page.evaluate(() => { const i = document.querySelector('[data-tw-feather]'); i.value = '12'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().feather), 12);
};

cases['remover page: Download gives a PNG, and a JPG when a colour backdrop is set'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  await openPhoto(page); await putMask(page);
  let [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-tw-png]')]);
  h.assert(/-cut-out\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.click('[data-tw-bgs] [data-bg="#DCEBFF"]');
  [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-tw-png]')]);
  h.assert(/-new-background\.jpg$/.test(dl.suggestedFilename()), dl.suggestedFilename());
};

cases['remover page: a brush stroke can be undone and redone'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  await openPhoto(page); await putMask(page);
  await page.click('[data-tw-brush] [data-tool="erase"]');
  const cb = await box(page, '.tw-view canvas');
  await mdrag(page, { x: cb.x + cb.width / 2 - 30, y: cb.y + cb.height / 2 }, { x: cb.x + cb.width / 2 + 30, y: cb.y + cb.height / 2 });
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().undo), 1, 'one stroke');
  h.assert(await page.isEnabled('[data-tw-undo]'), 'undo enabled');
  await page.click('[data-tw-undo]');
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().undo), 0);
  h.assert(await page.isEnabled('[data-tw-redo]'), 'redo enabled');
  await page.click('[data-tw-redo]');
  h.assert.equal(await page.evaluate(() => LERemoverPage.state().undo), 1);
};

cases['remover page: Open in Design Studio writes the hand-off record (photo and cut-out) and the studio opens it cut out'] = async ({ browser, base, h }) => {
  const page = await removerPage(browser, base, h);
  await openPhoto(page); await putMask(page);
  await page.click('[data-tw-bgs] [data-bg="#FFD9E2"]');
  await holdNavigation(page, /\/studio\//);
  await page.click('[data-tw-studio]');
  await page.waitForURL(/\/studio\//, { timeout: 10000 });
  const rec = await h.waitForAsync(page, async () => {
    const r = await new Promise((res) => { const q = indexedDB.open('localeditor', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('handoff'); g.onsuccess = () => { q.result.close(); res(g.result || null); }; }; });
    return r ? true : null;
  });
  h.assert(rec, 'no record');
  const r = await readRecord(page);
  h.assert(r.blobIsBlob && r.blobSize > 100 && /^image\//.test(r.blobType), 'photo blob: ' + JSON.stringify(r));
  h.assert(r.maskIsBlob && r.maskType === 'image/png', 'mask blob: ' + JSON.stringify(r));
  const cut = r.meta.cutout;
  h.assert(cut && cut.model && cut.feather === 0, 'cutout meta: ' + JSON.stringify(r.meta));
  h.assert.equal(JSON.stringify(cut.backdrop), JSON.stringify({ kind: 'color', color: '#FFD9E2' }));
  h.assert.equal(r.meta.from, 'remover-page');
  /* The studio, in the same tab, uses the record. */
  await page.unroute(/\/studio\//);
  await toStudio(page, base, '?tool=cutout');
  await page.waitForFunction(() => window.LEStudioCutout && !LEStudio.S.handoffCutout && LEStudio.S.panel === 'cutout' && !document.querySelector('.sxc-handoff') && document.querySelector('.sxc-donehead, .sxc-go'), null, { timeout: 20000 });
  const l = await page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image' && x.name !== 'Cut-out backdrop'));
  h.assert(l && l.cutout && l.cutout.enabled === true && l.cutout.asset, 'photo layer with a cut-out: ' + JSON.stringify(l && l.cutout));
  h.assert.equal(l.w + 'x' + l.h, '600x400');
  h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null, 'record used once');
};

/* ============================================================ B. gradient maker page ============================================================ */

cases['gradient page: the tool renders its controls'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  h.assert(await page.isVisible('#tool'), '#tool');
  for (const t of ['linear', 'radial', 'conic', 'mesh']) h.assert(await page.locator('.lge-types [data-type="' + t + '"]').count() === 1, 'type ' + t);
  const labels = await page.locator('[data-tw-types] .lge-type-l').allTextContents();
  h.assert.equal(labels.join(','), 'Linear,Radial,Conic,Mesh');
  h.assert(await page.isVisible('.lge-bar') && (await page.locator('.lge-stop').count()) >= 2, 'stop bar');
  h.assert(await page.isVisible('.lge-dial'), 'angle dial');
  h.assert((await page.locator('[data-tw-presets] .tw-preset').count()) >= 4, 'presets');
  for (const s of ['[data-tw-png]', '[data-tw-svg]', '[data-tw-css]', '[data-tw-studio]', '[data-tw-shuffle]']) h.assert(await page.isVisible(s), s);
  h.assert.equal((await gspec(page)).type, 'linear');
  h.assert.noErrors(page);
};

cases['gradient page: clicking the stop bar adds a stop'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  const before = await gspec(page);
  const tb = await box(page, '.lge-track');
  /* The middle of the widest gap between stops. */
  const ps = [0].concat(before.stops || (await stopPos(page)), [1]).sort((a, b) => a - b);
  let gi = 0; for (let i = 1; i < ps.length - 1; i++) if (ps[i + 1] - ps[i] > ps[gi + 1] - ps[gi]) gi = i;
  const at = (ps[gi] + ps[gi + 1]) / 2;
  await page.mouse.click(tb.x + tb.width * at, tb.y + tb.height / 2);
  const after = await gspec(page);
  h.assert.equal(after.colors.length, before.colors.length + 1);
  h.assert(Array.isArray(after.stops) && after.stops.length === after.colors.length, 'stops array: ' + JSON.stringify(after.stops));
  h.assert(after.stops.some((v) => Math.abs(v - at) < 0.05), 'new stop near ' + at + ': ' + after.stops);
};

cases['gradient page: dragging a stop moves it; pulling it far off the bar removes it, never below two'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  /* Move the middle stop. */
  const n0 = (await gspec(page)).colors.length;
  const mids = await box(page, '.lge-stop', 1), tb = await box(page, '.lge-track');
  await mdrag(page, mid(mids), { x: tb.x + tb.width * 0.3, y: mid(mids).y });
  const moved = await gspec(page);
  h.assert.equal(moved.colors.length, n0);
  h.assert(moved.stops && moved.stops.some((v) => Math.abs(v - 0.3) < 0.05), 'moved to 30%: ' + JSON.stringify(moved.stops));
  /* Pull one off, vertically. */
  let sb = await box(page, '.lge-stop', 1);
  await mdrag(page, mid(sb), { x: mid(sb).x, y: mid(sb).y + 120 });
  h.assert.equal((await gspec(page)).colors.length, n0 - 1, 'removed');
  /* Down to two, then it holds. */
  while ((await gspec(page)).colors.length > 2) {
    sb = await box(page, '.lge-stop', 1);
    await mdrag(page, mid(sb), { x: mid(sb).x, y: mid(sb).y + 120 });
  }
  h.assert.equal((await gspec(page)).colors.length, 2);
  sb = await box(page, '.lge-stop', 1);
  await mdrag(page, mid(sb), { x: mid(sb).x, y: mid(sb).y + 120 });
  h.assert.equal((await gspec(page)).colors.length, 2, 'never below 2');
};

cases['gradient page: keyboard on a focused stop moves it (Arrow) and removes it (Delete)'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  const n0 = (await gspec(page)).colors.length;
  await page.locator('.lge-stop').nth(1).focus();
  const p0 = (await stopPos(page))[1];
  await page.keyboard.press('ArrowRight');
  const p1 = (await stopPos(page))[1];
  h.assert(p1 > p0, 'moved right: ' + p0 + ' -> ' + p1);
  await page.keyboard.press('Delete');
  h.assert.equal((await gspec(page)).colors.length, n0 - 1);
};

cases['gradient page: the type switch changes spec.type (radial, conic, mesh) and the mesh bar is in slots mode'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  for (const t of ['radial', 'conic', 'mesh', 'linear']) {
    await page.click('.lge-types [data-type="' + t + '"]');
    h.assert.equal((await gspec(page)).type, t);
    h.assert.equal(await page.getAttribute('.lge-types [data-type="' + t + '"]', 'aria-checked'), 'true');
    h.assert.equal(await page.locator('.lge-bar.is-slots').count(), t === 'mesh' ? 1 : 0, 'slots mode for ' + t);
  }
};

cases['gradient page: All shapes lists every shape with a picture; grainy and wavy shapes get their grain; the finish controls work'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  const n = await page.evaluate(() => LE.grad.allTypes.length);
  h.assert(n >= 24, 'every shape: ' + n);
  h.assert.equal(await page.locator('.tw-shape').count(), n);
  await page.click('[data-tw-shapes] > summary');
  /* Tiles are drawn when they come near the screen. */
  for (let i = 0; i < n; i++) await page.locator('.tw-shape').nth(i).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForFunction((k) => document.querySelectorAll('.tw-shape.is-drawn').length === k, n, { timeout: 30000 });
  const groups = await page.$$eval('.tw-shape-group h4', (a) => a.map((e) => e.textContent));
  h.assert(groups[0] === 'Grainy' && groups.includes('Waves and scenes'), 'groups: ' + groups.join());
  /* The page starts with no grain; a grainy shape brings its own. */
  h.assert.equal((await gspec(page)).grain || 0, 0);
  await page.click('.tw-shape[data-type="grainy"]');
  let s = await gspec(page);
  h.assert(s.type === 'grainy' && s.grain >= 0.4, 'grainy shape with grain: ' + JSON.stringify(s));
  h.assert.equal(await page.getAttribute('.tw-shape[data-type="grainy"]', 'aria-pressed'), 'true');
  h.assert.equal(await page.textContent('[data-tw-shape-now]'), 'Grain');
  await page.click('.tw-shape[data-type="dunes"]');
  h.assert.equal((await gspec(page)).type, 'dunes');
  await page.click('.tw-shape[data-type="blobs"]');
  s = await gspec(page);
  h.assert(s.type === 'blobs' && s.warp > 0, 'blobs bring warp: ' + JSON.stringify(s));
  h.assert.equal(await page.locator('.lge-bar.is-slots').count(), 1, 'blobs take colours in turn');
  /* Finish: colour grain, grain size, vignette */
  await page.click('.tw-fold > summary');
  const labels = await page.$$eval('.tw-range-l', (a) => a.map((e) => e.textContent));
  ['Warp', 'Grain', 'Grain size', 'Vignette'].forEach((l) => h.assert(labels.includes(l), 'control ' + l + ' in ' + labels.join()));
  await page.click('[data-tw-noise] [data-type="color"]');
  h.assert.equal((await gspec(page)).noise, 'color');
  const vig = page.locator('.tw-range', { hasText: 'Vignette' }).locator('input');
  await vig.fill('60'); await vig.dispatchEvent('change');
  h.assert(Math.abs((await gspec(page)).vignette - 0.6) < 0.001, 'vignette 60%');
  /* Back to a main type: the switch and the fold agree. */
  await page.click('.lge-types [data-type="linear"]');
  h.assert.equal(await page.locator('.tw-shape[aria-pressed="true"]').getAttribute('data-type'), 'linear');
  h.assert.equal(await page.textContent('[data-tw-shape-now]'), '');
  h.assert.noErrors(page);
};

cases['gradient page: the angle dial quick buttons set 0/90/180/270 and the arrow keys change it'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  for (const [name, deg] of [['Right', 0], ['Down', 90], ['Left', 180], ['Up', 270]]) {
    await page.click('.lge-angle-quick .lge-q:text-is("' + name + '")');
    h.assert.equal((await gspec(page)).angle, deg, name);
  }
  await page.click('.lge-angle-quick .lge-q:text-is("Down")');
  await page.locator('.lge-dial').focus();
  await page.keyboard.press('ArrowRight');
  h.assert.equal((await gspec(page)).angle, 91);
  await page.keyboard.press('Shift+ArrowLeft');
  h.assert.equal((await gspec(page)).angle, 76);
};

cases['gradient page: Download PNG and Download SVG give files; SVG is refused with a message for mesh; Copy CSS shows the CSS'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  let [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-tw-png]')]);
  h.assert(/\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('[data-tw-svg]')]);
  h.assert(/\.svg$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  h.assert(/^gradient-linear-1920x1080\./.test(dl.suggestedFilename()), dl.suggestedFilename());
  /* The CSS block. */
  const css = await page.textContent('[data-tw-code]');
  h.assert(/linear-gradient\(/.test(css), 'css text: ' + css);
  await page.click('[data-tw-css]');
  await page.waitForFunction(() => /CSS copied|Select the CSS/.test(document.querySelector('[data-tw-status]').textContent), null, { timeout: 5000 });
  /* Mesh: no SVG. */
  await page.click('.lge-types [data-type="mesh"]');
  let got = null;
  page.once('download', (d) => { got = d; });
  await page.click('[data-tw-svg]', { force: true });
  await page.waitForTimeout(400);
  h.assert(!got, 'a mesh gradient must not download an SVG');
  h.assert(/SVG works for linear and radial/.test(await page.textContent('[data-tw-status]')), 'message: ' + await page.textContent('[data-tw-status]'));
};

cases['gradient page: Surprise me changes the gradient'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  const before = JSON.stringify(await gspec(page));
  await page.click('[data-tw-shuffle]');
  const after = await gspec(page);
  h.assert(JSON.stringify(after) !== before, 'unchanged after Surprise me');
  h.assert.equal(after.type, 'linear', 'the type is kept');
};

cases['gradient page: Open in Design Studio writes the hand-off, lands on the Gradient maker editor with the same gradient as the page background'] = async ({ browser, base, h }) => {
  const page = await gradPage(browser, base, h);
  await page.click('.lge-types [data-type="radial"]');
  await page.evaluate(() => LEGradientPage.setSize(1080, 1350));
  const want = await gspec(page);
  await holdNavigation(page, /\/studio\//);
  await page.click('[data-tw-studio]');
  await page.waitForURL(/\/studio\//, { timeout: 10000 });
  const rec = await h.waitForAsync(page, async () => {
    const r = await new Promise((res) => { const q = indexedDB.open('localeditor', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('handoff'); g.onsuccess = () => { q.result.close(); res(g.result || null); }; }; });
    return r ? true : null;
  });
  h.assert(rec, 'no record');
  const r = await readRecord(page);
  h.assert.equal(r.blobType, null, 'blob is null');
  h.assert.equal(r.meta.kind, 'gradient');
  h.assert.equal(r.meta.w + 'x' + r.meta.h, '1080x1350');
  h.assert.equal(JSON.stringify(r.meta.spec), JSON.stringify(want));
  await page.unroute(/\/studio\//);
  await toStudio(page, base, '?tool=gradient-maker');
  await page.waitForFunction(() => LEStudio.S.project && LEStudio.S.panel === 'background', null, { timeout: 20000 });
  await page.waitForSelector('#sx-panel-body .sxg-back', { timeout: 20000 });
  const got = await page.evaluate(() => ({ doc: LEStudio.scene.toJSON(), opts: LEStudio.S.panelOpts || {}, gallery: !!document.querySelector('#sx-panel-body .sxg-featured, #sx-panel-body .sxg-grid') }));
  h.assert.equal(got.doc.width + 'x' + got.doc.height, '1080x1350');
  h.assert(got.doc.background.type === 'gradient' && got.doc.background.spec && got.doc.background.spec.kind === 'rich', JSON.stringify(got.doc.background).slice(0, 200));
  h.assert.equal(got.doc.background.spec.type, 'radial');
  h.assert.equal(got.doc.background.spec.colors.join(), want.colors.join());
  h.assert.equal(got.opts.edit, true);
  h.assert(await page.isVisible('#sx-panel-body .sxg-back'), 'editor top with the back button');
  h.assert(!got.gallery, 'the gallery must not be showing');
  h.assert.equal(await page.evaluate(() => LE.store.get('handoff').then((v) => v || null)), null, 'record used once');
};

/* ============================================================ C. the studio's Gradient maker editor ============================================================ */

const RICH = { kind: 'rich', type: 'linear', colors: ['#FF4D6D', '#FFD43B', '#2F6BFF'], angle: 45, stops: [0, 0.4, 1], name: 'Test' };
/* A new design whose page background is a rich gradient, with the editor open (the hand-off the gradient page makes). */
async function studioEditor(browser, base, h, spec, viewport) {
  const page = await seedPage(browser, base, h, viewport || 'desktop');
  await putRecord(page, { blob: null, meta: { kind: 'gradient', name: 'Gradient', spec: spec || RICH, w: 1200, h: 800 } });
  await toStudio(page, base, '?tool=gradient-maker');
  await page.waitForSelector('#sx-panel-body .sxg-back', { timeout: 20000 });
  await page.waitForSelector('#sx-panel-body .lge-bar .lge-stop', { timeout: 10000 });
  await page.waitForTimeout(300);
  return page;
}
const bgSpec = (page) => page.evaluate(() => LEStudio.scene.toJSON().background.spec);
const undoCount = (page) => page.evaluate(() => LEStudio.scene._hist.undo.length);
const P = '#sx-panel-body ';

cases['studio editor: the type switch changes the page background type and back; "All shapes" lists shapes and none is selected on the switch'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  h.assert(await page.isVisible(P + '.sxg-switch'), 'switch');
  for (const t of ['radial', 'conic', 'mesh', 'linear']) {
    await page.click(P + '.sxg-switch [data-type="' + t + '"]');
    h.assert.equal((await bgSpec(page)).type, t);
    h.assert.equal(await page.getAttribute(P + '.sxg-switch [data-type="' + t + '"]', 'aria-checked'), 'true');
  }
  /* All shapes. */
  await page.click(P + '.sxg-shapes > summary');
  const n = await page.locator(P + '.sxg-types .sxg-type').count();
  h.assert(n >= 9, 'shapes listed: ' + n);
  const other = await page.evaluate(() => { const b = [...document.querySelectorAll('#sx-panel-body .sxg-type')].find((x) => !['linear', 'radial', 'conic', 'mesh'].includes(x.dataset.type)); return b && b.dataset.type; });
  h.assert(other, 'a shape beyond the four');
  await page.click(P + '.sxg-types .sxg-type[data-type="' + other + '"]');
  h.assert.equal((await bgSpec(page)).type, other);
  await page.waitForFunction(() => ![...document.querySelectorAll('#sx-panel-body .sxg-switch [aria-checked="true"]')].length, null, { timeout: 5000 });
};

cases['studio editor: clicking the stop bar adds a colour to the page background with a stops array'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  const n0 = (await bgSpec(page)).colors.length;
  const tb = await box(page, P + '.lge-track');
  await page.mouse.click(tb.x + tb.width * 0.2, tb.y + tb.height / 2);
  const s = await bgSpec(page);
  h.assert.equal(s.colors.length, n0 + 1);
  h.assert(Array.isArray(s.stops) && s.stops.length === s.colors.length, 'stops: ' + JSON.stringify(s.stops));
};

cases['studio editor: a stop drag is one undo step'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  const before = await bgSpec(page), u0 = await undoCount(page);
  const sb = await box(page, P + '.lge-stop', 1), tb = await box(page, P + '.lge-track');
  await mdrag(page, mid(sb), { x: tb.x + tb.width * 0.75, y: mid(sb).y }, 14);
  const after = await bgSpec(page);
  h.assert(JSON.stringify(after.stops) !== JSON.stringify(before.stops), 'the stop did not move: ' + JSON.stringify(after.stops));
  h.assert.equal(await undoCount(page), u0 + 1, 'one undo step for the whole drag');
  await page.evaluate(() => LEStudio.scene.undo());
  const back = await bgSpec(page);
  h.assert.equal(back.colors.join(), before.colors.join());
  h.assert.equal(JSON.stringify(back.stops), JSON.stringify(before.stops));
};

cases['studio editor: Reverse reverses the colours and mirrors the stops'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  const before = await bgSpec(page);
  await page.click(P + '.sxg-col-acts .sx-chip:has-text("Reverse")');
  const after = await bgSpec(page);
  h.assert.equal(after.colors.join(), before.colors.slice().reverse().join());
  const want = before.stops.map((v) => 1 - v).reverse();
  h.assert(after.stops && after.stops.every((v, i) => Math.abs(v - want[i]) < 0.01), 'mirrored: ' + JSON.stringify(after.stops) + ' vs ' + JSON.stringify(want));
};

cases['studio editor: the angle dial changes spec.angle'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  await page.click(P + '.sxg-dial .lge-q:text-is("Left")');
  h.assert.equal((await bgSpec(page)).angle, 180);
  await page.click(P + '.sxg-dial .lge-q:text-is("Up")');
  h.assert.equal((await bgSpec(page)).angle, 270);
  await page.locator(P + '.sxg-dial .lge-dial').focus();
  await page.keyboard.press('ArrowRight');
  h.assert.equal((await bgSpec(page)).angle, 271);
};

cases['studio editor: the swatches row shows and tapping one recolours the selected stop'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  await page.waitForSelector(P + '.lge-sw:not([hidden]) .lge-swatch', { timeout: 10000 });
  h.assert(await page.isVisible(P + '.lge-sw'), 'swatches visible');
  h.assert((await page.locator(P + '.lge-sw .lge-swatch').count()) >= 3, 'some swatches');
  await page.locator(P + '.lge-stop').nth(1).focus();
  const before = await bgSpec(page);
  const hex = await page.evaluate(() => { const b = [...document.querySelectorAll('#sx-panel-body .lge-swatch')].find((x, i) => i > 0); return b.title; });
  await page.locator(P + '.lge-swatch').nth(1).click();
  const after = await bgSpec(page);
  h.assert.equal(after.colors[1].toUpperCase(), hex.toUpperCase(), 'selected stop took the swatch');
  h.assert.equal(after.colors[0], before.colors[0]);
  h.assert.equal(after.colors[2], before.colors[2]);
};

cases['studio editor: the readability line says whether text reads well'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  await page.waitForFunction(() => /reads well|works for headings|hard to read/.test((document.querySelector('#sx-panel-body .sxg-read b') || {}).textContent || ''), null, { timeout: 10000 });
  h.assert(await page.isVisible(P + '.sxg-read'), 'readability line');
};

cases['studio editor: a mesh gradient puts the stop bar in slots mode'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h, Object.assign({}, RICH, { type: 'mesh', stops: undefined }));
  h.assert.equal((await bgSpec(page)).type, 'mesh');
  h.assert.equal(await page.locator(P + '.lge-bar.is-slots').count(), 1, 'slots');
  await page.click(P + '.sxg-switch [data-type="linear"]');
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .lge-bar.is-slots'), null, { timeout: 5000 });
};

cases['studio editor: a saved design reloads with the same gradient (saved file format unchanged)'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  await page.click(P + '.sxg-switch [data-type="conic"]');
  const spec = await bgSpec(page);
  const saved = await page.evaluate(async () => { await LEStudio.saveNow(); return { id: LEStudio.S.project.id }; });
  const doc = await page.evaluate(async (id) => { const p = await LE.project.open(id); return p.pages[0]; }, saved.id);
  h.assert(doc.background.type === 'gradient' && doc.background.spec && doc.background.spec.kind === 'rich', 'saved format: ' + JSON.stringify(doc.background).slice(0, 200));
  await page.goto(base + '/studio/?open=' + saved.id, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 20000 });
  /* Fall back to the "last design" the studio reopens when the query is not understood. */
  const ok = await page.waitForFunction((id) => LEStudio.S.project && LEStudio.S.project.id === id, saved.id, { timeout: 8000 }).then(() => true, () => false);
  if (!ok) {
    await page.evaluate((id) => LEStudio.openProject ? LEStudio.openProject(id) : LE.project.open(id).then((p) => LEStudio.loadProject(p)), saved.id);
    await page.waitForFunction((id) => LEStudio.S.project && LEStudio.S.project.id === id, saved.id, { timeout: 8000 });
  }
  const now = await bgSpec(page);
  h.assert.equal(now.type, 'conic');
  h.assert.equal(JSON.stringify(now), JSON.stringify(spec));
};

cases['studio editor: the earlier abilities are all still there'] = async ({ browser, base, h }) => {
  const page = await studioEditor(browser, base, h);
  const has = (sel) => page.locator(P + sel).count();
  h.assert(await has('.sxg-shuffle'), 'Shuffle');
  h.assert(await has('.sxg-rearrange'), 'New arrangement');
  h.assert(await has('.sxg-pal .sxg-pal-btn'), 'Palette dropdown');
  for (const t of ['Random colours', 'From my photo', 'Brand colours', 'Reverse']) h.assert(await has('.sxg-col-acts .sx-chip:has-text("' + t + '")'), t);
  h.assert(await has('.sxg-addlayer'), 'Add as a layer');
  h.assert(await has('.sxg-png') && await has('.sxg-jpg'), 'PNG and JPG');
  h.assert(await has('.sxg-css'), 'Copy CSS');
  /* The ones that act. */
  const before = JSON.stringify(await bgSpec(page));
  await page.click(P + '.sxg-shuffle');
  h.assert(JSON.stringify(await bgSpec(page)) !== before, 'Shuffle changed it');
  const l0 = await page.evaluate(() => LEStudio.scene.layers().length);
  await page.click(P + '.sxg-addlayer');
  await page.waitForFunction((n) => LEStudio.scene.layers().length > n, l0, { timeout: 8000 });
  await page.click(P + '.sxg-pal .sxg-pal-btn');
  h.assert(await page.isVisible(P + '.sxg-pal-pop .sxg-pal-opt'), 'palette list opens');
};

/* ============================================================ phone size ============================================================ */

cases['phone 375x812: the background remover tool is visible, with no sideways scroll (also with a photo open)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/background-remover/', 'phone', { viewport: { width: 375, height: 812 } });
  await blockModels(page);
  await page.waitForFunction(() => window.LERemoverPage, null, { timeout: 15000 });
  h.assert(await page.isVisible('#tool .tw-drop'), 'drop zone');
  h.assert(await noOverflow375(page), 'overflow with the drop zone');
  await openPhoto(page); await putMask(page);
  h.assert(await page.isVisible('#tool .tw-work'), 'work area');
  h.assert(await noOverflow375(page), 'overflow with a photo');
};

cases['phone 375x812: the gradient maker tool is visible, with no sideways scroll (also on mesh)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gradient-maker/', 'phone', { viewport: { width: 375, height: 812 } });
  await page.waitForFunction(() => window.LEGradientPage && document.querySelector('.lge-bar'), null, { timeout: 15000 });
  h.assert(await page.isVisible('#tool') && await page.isVisible('.lge-bar'), 'tool visible');
  h.assert(await noOverflow375(page), 'overflow');
  await page.click('.lge-types [data-type="mesh"]');
  h.assert(await noOverflow375(page), 'overflow on mesh');
};

module.exports = cases;

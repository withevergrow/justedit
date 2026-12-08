'use strict';
/* Mockups (docs/MOCKUPS.md): the engine (assets/js/le-mockup.js), the scene files (assets/data/mockups.json,
   assets/photos/mockups/), the studio (mockup-generator/studio/, le-mockup-studio.js), the dialog inside the photo
   studio (le-studio-mockuplab.js, ?tool=mockup) and the landing page (mockup-generator/).
   A design lands exactly in a surface's four corners on both drawing paths, nothing outside the mask changes, every
   scene's files are there and well-formed, the studio places, adjusts and downloads, and the page holds at 390 px. */
const fs = require('fs');
const path = require('path');
const cases = {};
const STUDIO = '/mockup-generator/studio/';
const ROOT = path.resolve(__dirname, '..');

/* the element's text against what is behind it, measured on computed colours */
async function reads(h, page, sel) { const r = await h.inkContrast(page, sel); return r.length > 0 && r.every((x) => x.ratio >= 4.5); }

async function openStudio(browser, base, h, vp, query) {
  const page = await h.open(browser, base, STUDIO + (query || ''), vp || 'desktop');
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => window.LEMockupLab && document.getElementById('mu').getAttribute('data-state') === 'ready');
  return page;
}

cases['engine: a design lands in the four corners on both drawing paths; outside the mask nothing changes; 2x doubles'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(() => {
    const M = LE.mockup, out = {};
    const hm = M.homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[120, 60], [470, 90], [440, 330], [100, 300]]);
    out.corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map((p) => M.project(hm, p[0], p[1]).map((v) => Math.round(v * 1000) / 1000));
    out.centre = M.project(hm, 0.5, 0.5);
    const quad = [[120, 60], [470, 90], [440, 330], [100, 300]];
    const scene = { id: 'test', name: 'Test', w: 600, h: 400, surfaces: [{ id: 's1', kind: 'screen', aspect: 1.5, quad }] };
    const photo = document.createElement('canvas'); photo.width = 600; photo.height = 400;
    const px = photo.getContext('2d'); px.fillStyle = 'rgb(40,60,80)'; px.fillRect(0, 0, 600, 400);
    const mask = document.createElement('canvas'); mask.width = 600; mask.height = 400;
    const mx = mask.getContext('2d'); mx.fillStyle = '#fff'; mx.beginPath(); quad.forEach((p, i) => (i ? mx.lineTo(p[0], p[1]) : mx.moveTo(p[0], p[1]))); mx.closePath(); mx.fill();
    const design = document.createElement('canvas'); design.width = 300; design.height = 200;
    const dx = design.getContext('2d');
    [['#ff0000', 0, 0], ['#00ff00', 150, 0], ['#0000ff', 150, 100], ['#ffff00', 0, 100]].forEach((q) => { dx.fillStyle = q[0]; dx.fillRect(q[1], q[2], 150, 100); });
    const L = M.loaded(scene, photo, [mask]);
    const read = (c, x, y) => Array.from(c.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3));
    const inset = (k) => { /* a point a little inside each corner */
      const cx = quad.reduce((a, p) => a + p[0], 0) / 4, cy = quad.reduce((a, p) => a + p[1], 0) / 4;
      return quad.map((p) => [(p[0] + (cx - p[0]) * 0.12) * k, (p[1] + (cy - p[1]) * 0.12) * k]);
    };
    const opts = { glare: 0, shade: 0, glow: 0, light: 0, grain: 0 };
    out.webgl = M.webgl();
    ['gl', 'mesh'].forEach((mode) => {
      const c = M.render(L, { s1: { image: design, fit: 'stretch' } }, Object.assign({ gl: mode === 'gl' ? undefined : false }, opts));
      out[mode] = { size: [c.width, c.height], at: inset(1).map((p) => read(c, p[0], p[1])), outside: read(c, 20, 20), far: read(c, 580, 380) };
    });
    const big = M.render(L, { s1: { image: design, fit: 'stretch' } }, Object.assign({ scale: 2 }, opts));
    out.big = { size: [big.width, big.height], at: inset(2).map((p) => read(big, p[0], p[1])) };
    const empty = M.render(L, {}, opts);
    out.empty = read(empty, 280, 200);
    const small = { id: 'small', w: 600, h: 400, surfaces: [{ id: 's1', kind: 'screen', aspect: 1, quad: [[350, 150], [450, 150], [450, 250], [350, 250]] }] };
    const sq = M.frame(small, '1:1'), st = M.frame(scene, '9:16');
    out.square = [sq.x, sq.w, sq.h, sq.pad]; out.story = [st.pad, M.size(scene, st, 1)];
    out.layout = M.layout(scene)[0].quad[0];
    out.clean = M._clean({ scenes: [{ id: '../x', w: 1, h: 1, surfaces: [] }, { id: 'ok', w: 10, h: 10, surfaces: [{ id: 's1', aspect: 1, quad: [[0, 0], [1, 0], [1, 1], [0, 1]] }, { id: 's2', aspect: 1, quad: [[0, 0], [1, 0], ['x', 1]] }] }] }).scenes.map((s) => s.id + ':' + s.surfaces.length);
    return out;
  });
  h.assert.equal(JSON.stringify(r.corners), JSON.stringify([[120, 60], [470, 90], [440, 330], [100, 300]]));
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 40);
  const want = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]];
  ['gl', 'mesh', 'big'].forEach((mode) => {
    if (mode === 'gl' && !r.webgl) return;
    r[mode].at.forEach((c, i) => h.assert(near(c, want[i]), mode + ' corner ' + i + ' is ' + c + ', wanted ' + want[i]));
  });
  ['gl', 'mesh'].forEach((mode) => {
    h.assert.equal(JSON.stringify(r[mode].outside), '[40,60,80]');
    h.assert.equal(JSON.stringify(r[mode].far), '[40,60,80]');
    h.assert.equal(JSON.stringify(r[mode].size), '[600,400]');
  });
  h.assert.equal(JSON.stringify(r.big.size), '[1200,800]');
  h.assert(r.empty.every((v) => v > 245), 'an empty surface is white: ' + r.empty);
  h.assert.equal(JSON.stringify(r.square), '[200,400,400,false]');   /* a square crop, centred on the surface */
  h.assert(r.story[0] === true && r.story[1].h > r.story[1].w, 'a story from a wide scene pads instead of cutting the device');
  h.assert.equal(JSON.stringify(r.clean), '["ok:1"]');
  h.assert.noErrors(page);
};

cases['scenes: at least 60, every file is there, corners are a convex shape inside the photo, masks match'] = async ({ browser, base, h }) => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/mockups.json'), 'utf8'));
  h.assert(m.scenes.length >= 60, m.scenes.length + ' scenes');
  h.assert(m.collections.length >= 10, m.collections.length + ' collections');
  h.assert(m.scenes.some((s) => s.surfaces.length === 3), 'a scene with three surfaces');
  const problems = [];
  const devices = new Set();
  m.scenes.forEach((s) => {
    devices.add(s.device);
    ['.webp', '-t.webp'].concat(s.surfaces.map((_, i) => '-m' + (i + 1) + '.webp')).forEach((e) => { if (!fs.existsSync(path.join(ROOT, 'assets/photos/mockups', s.id + e))) problems.push(s.id + e + ' is missing'); });
    if (!m.collections.some((c) => c.id === s.collection)) problems.push(s.id + ': unknown collection');
    s.surfaces.forEach((su) => {
      const q = su.quad;
      if (!q.every((p) => p[0] > -4 && p[1] > -4 && p[0] < s.w + 4 && p[1] < s.h + 4)) problems.push(s.id + ': a corner is outside the photo');
      let sign = 0;
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (z === 0 || (sign && Math.sign(z) !== sign)) problems.push(s.id + ': corners are not a convex shape');
        sign = Math.sign(z);
      }
      if (sign < 0) problems.push(s.id + ': corners do not run clockwise from the top-left');
      if (!(su.aspect > 0.3 && su.aspect < 3)) problems.push(s.id + ': odd proportions ' + su.aspect);
    });
  });
  ['laptop', 'smartphone', 'tablet', 'monitor', 'poster', 'business card', 'paper'].forEach((d) => { if (!devices.has(d)) problems.push('no ' + d + ' scene'); });
  ['wide', 'tall', 'poster', 'card'].forEach((n) => { if (!fs.existsSync(path.join(ROOT, 'assets/photos/mockups/samples', n + '.webp'))) problems.push('sample ' + n + ' is missing'); });
  h.assert(!problems.length, problems.slice(0, 8).join('; '));
  /* three scenes decoded in the page: the mask is the photo's size and really has see-through and solid parts */
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(async () => {
    const M = LE.mockup, m = await M.manifest(), out = [];
    for (const s of [m.scenes[0], m.scenes[Math.floor(m.scenes.length / 2)], m.scenes[m.scenes.length - 1]]) {
      const L = await M.load(s), mk = L.masks[0], c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const x = c.getContext('2d'); x.drawImage(mk, 0, 0, 64, 64);
      const d = x.getImageData(0, 0, 64, 64).data;
      let clear = 0, solid = 0;
      for (let i = 3; i < d.length; i += 4) { if (d[i] < 8) clear++; else if (d[i] > 247) solid++; }
      out.push({ id: s.id, same: L.photo.naturalWidth === s.w && L.photo.naturalHeight === s.h && mk.naturalWidth === s.w && mk.naturalHeight === s.h, clear, solid });
    }
    return out;
  });
  r.forEach((x) => h.assert(x.same && x.clear > 400 && x.solid > 60, x.id + ' mask: ' + JSON.stringify(x)));
};

cases['studio: opens with the sample already on the scene, settings redraw, undo and redo, download is a PNG of the scene size'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  h.assert(await page.locator('.mu-card').count() >= 30, 'the library lists the scenes as picture tiles');
  h.assert.equal(await page.locator('.sx-lab-tile[aria-pressed="true"]').count(), 1, 'the open scene is the one pressed tile');
  const first = await page.evaluate(() => LEMockupLab.state());
  h.assert(first.scene && first.designs.length && first.designs.every((d) => d && d.source === 'sample'), 'something good on open: the sample is placed');
  h.assert(await page.isHidden('.mu-spot .mu-pill'), 'no "Add your design" over a filled screen');
  h.assert(/Your design/.test(await page.textContent('.sx-lab-insp > .sx-lab-sec.is-key')), 'Your design is the key section');
  h.assert.equal(await page.getAttribute('[data-mu="src"] [data-v="sample"]', 'aria-pressed'), 'true');
  /* the picture really changed where the surface is: the white screen now has colour */
  const lit = await page.evaluate(async () => {
    const m = await LE.mockup.manifest(), scene = m.scenes.find((x) => x.id === LEMockupLab.state().scene), q = scene.surfaces[0].quad;
    const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
    const c = LEMockupLab.render(0.25), d = c.getContext('2d').getImageData(Math.round(cx * 0.25) - 20, Math.round(cy * 0.25) - 20, 40, 40).data;
    let coloured = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 12 || d[i] < 235) coloured++;
    return coloured;
  });
  h.assert(lit > 200, 'the sample shows on the screen (' + lit + ' of 1600 pixels are no longer white)');
  await page.click('[data-mu="fit"] [data-v="contain"]');
  h.assert(await page.isVisible('[data-mu="bg-row"]'), 'Fit inside offers a colour behind the picture');
  await page.fill('[data-mu="zoom"]', '2');
  await page.dispatchEvent('[data-mu="zoom"]', 'change');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().designs[0].zoom), 2);
  h.assert.equal(await page.textContent('.sx-lab-field:has([data-mu="zoom"]) output'), '200%', 'the slider shows its value');
  /* undo: the labelled button and Ctrl+Z */
  await page.click('[data-mu="undo"]');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().designs[0].zoom), 1, 'Undo takes the zoom back');
  await page.click('[data-mu="redo"]');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().designs[0].zoom), 2, 'Redo puts it back');
  await page.locator('.sx-lab-stage').click({ position: { x: 8, y: 8 } });
  await h.key(page, 'z', { ctrl: true });
  await h.key(page, 'z', { ctrl: true });
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().designs[0].fit), 'cover', 'Ctrl+Z undoes step by step');
  /* Look: Reset per section (Effects is closed at first) */
  h.assert(await page.isHidden('[data-look="grain"]'), 'Effects starts closed');
  await page.click('details[data-mu="fold-fx"] summary');
  await page.fill('[data-look="grain"]', '0.5');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().look.grain), 0.5);
  await page.click('details[data-mu="fold-fx"] .sx-lab-reset');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().look.grain), 0, 'Reset puts the effects back');
  await page.fill('[data-look="glare"]', '0.9');
  await page.click('[data-mu="look"] >> xpath=.. >> .sx-lab-reset');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().look.glare), null, 'Reset puts the light on your design back');
  /* Shape: a segmented control */
  await page.click('[data-mu="aspects"] [data-v="1:1"]');
  const sq = await page.evaluate(() => { const c = LEMockupLab.render(1); return [c.width, c.height]; });
  h.assert(Math.abs(sq[0] - sq[1]) <= 1, 'Square is square: ' + sq);
  await page.click('[data-mu="aspects"] [data-v="original"]');
  const scene = await page.evaluate(() => LE.mockup.manifest().then((m) => m.scenes.find((s) => s.id === LEMockupLab.state().scene)));
  const dl = await h.capture(page, () => page.click('[data-mu="download"]'));
  const info = h.imageInfo(dl.buf);
  h.assert.equal(info.type, 'png');
  h.assert.equal(info.w + 'x' + info.h, scene.w + 'x' + scene.h);
  h.assert(/^mockup-.*\.png$/.test(dl.name), dl.name);
  h.assert(/Saved/.test(await page.textContent('[data-mu="say"]')), 'it says where the file went');
  /* the device chips filter; another scene keeps the design; a search with no match says so */
  await page.click('[data-mu="devices"] [data-v="smartphone"]');
  const phones = await page.evaluate(async () => {
    const m = await LE.mockup.manifest(), ids = Array.from(document.querySelectorAll('.mu-card')).map((b) => b.getAttribute('data-scene'));
    return { n: ids.length, all: ids.every((id) => m.scenes.find((s) => s.id === id).device === 'smartphone') };
  });
  h.assert(phones.n >= 5 && phones.n < 30 && phones.all, 'Phones shows only phone scenes: ' + JSON.stringify(phones));
  h.assert.equal(await page.getAttribute('[data-mu="devices"] [data-v="smartphone"]', 'aria-pressed'), 'true');
  await page.click('.mu-card >> nth=1');
  await page.waitForFunction(() => !document.getElementById('mu').hasAttribute('data-loading'));
  const st = await page.evaluate(() => LEMockupLab.state());
  h.assert(st.scene !== first.scene && st.designs.some(Boolean), 'the design moves to the new scene');
  await page.fill('[data-mu="q"]', 'zzzz');
  await page.waitForFunction(() => /No scene matches/.test(document.querySelector('[data-mu="lib"]').textContent));
  await page.click('[data-mu="lib"] .sx-lab-btn');
  h.assert(await page.locator('.mu-card').count() >= 30, 'Show all scenes clears the search and the filter');
  h.assert(await reads(h, page, '[data-mu="download"]'), 'the primary button reads');
  h.assert.noErrors(page);
};

cases['studio: your own picture goes on the screen, the stage bar shuffles to a scene that suits it, Undo brings the scene back'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-mu="choose"]')]);
  await chooser.setFiles(h.PHOTO(1));
  await page.waitForFunction(() => LEMockupLab.state().designs.some((d) => d && d.source === 'picture'));
  h.assert(/Placed/.test(await page.textContent('[data-mu="say"]')), 'it confirms in words');
  h.assert.equal(await page.getAttribute('[data-mu="src"] [data-v="picture"]', 'aria-pressed'), 'true');
  const before = await page.evaluate(() => LEMockupLab.state().scene);
  await page.click('[data-mu="shuffle"]');
  await page.waitForFunction((s) => LEMockupLab.state().scene !== s && !document.getElementById('mu').hasAttribute('data-loading'), before);
  const st = await page.evaluate(() => LEMockupLab.state());
  h.assert(st.designs.every((d) => d && d.source === 'picture'), 'the picture follows the shuffle onto every surface');
  await page.click('[data-mu="undo"]');
  await page.waitForFunction((s) => LEMockupLab.state().scene === s, before);
  await page.click('[data-mu="src"] [data-v="sample"]');
  await page.waitForFunction(() => LEMockupLab.state().designs.every((d) => !d || d.source === 'sample'));
  await page.click('[data-mu="src"] [data-v="picture"]');
  await page.waitForFunction(() => LEMockupLab.state().designs.some((d) => d && d.source === 'picture'));   /* the last picture comes back without asking again */
  h.assert.noErrors(page);
};

cases['studio: holds at 390 px in light and dark, the picture first, panels under two tabs'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.openTheme(browser, base, STUDIO, 'phone', theme);
    await page.waitForFunction(() => window.LEMockupLab && document.getElementById('mu').getAttribute('data-state') === 'ready', null, { timeout: 20000 });
    h.assert(await h.noOverflow(page), 'no sideways scroll at first in ' + theme);
    h.assert(await page.isVisible('.mu-canvas'), 'the picture shows');
    const stage = await page.locator('.sx-lab-stage').boundingBox(), tabs = await page.locator('.sx-lab-tabs').boundingBox();
    h.assert(stage.y < tabs.y, 'the picture is above the tabs');
    h.assert(await page.isVisible('.sx-lab-lib') && await page.isHidden('.sx-lab-insp'), 'Library shows first');
    await page.click('.sx-lab-tabs [data-tab="settings"]');
    h.assert(await page.isVisible('.sx-lab-insp') && await page.isHidden('.sx-lab-lib'), 'Settings swaps the panel');
    h.assert(await page.isVisible('[data-mu="download"]'), 'Download stays in reach');
    h.assert(await reads(h, page, '[data-mu="download"]'), 'the primary button reads in ' + theme);
    h.assert(await h.noOverflow(page), 'no sideways scroll on Adjust in ' + theme);
    /* the look controls: coloured light with its swatches and the effects fold open */
    await page.click('[data-mu="light-mode"] [data-v="colour"]');
    await page.click('details[data-mu="fold-fx"] summary');
    h.assert(await page.isVisible('[data-mu="swatches"] [data-v="#3b82ff"]'), 'the colour swatches show in ' + theme);
    h.assert(await page.isVisible('[data-look="glitch"]') || await page.locator('[data-look="glitch"]').count() === 1, 'the effects are in the open fold');
    const sw = await page.locator('[data-mu="swatches"] [data-v="#3b82ff"]').boundingBox();
    h.assert(sw && sw.width >= 24 && sw.height >= 24, 'a colour swatch is big enough to tap in ' + theme + ': ' + (sw && Math.round(sw.width) + 'x' + Math.round(sw.height)));
    h.assert(await h.noOverflow(page), 'no sideways scroll with Colour lighting and Effects open in ' + theme);
    h.assert.noErrors(page);
    await page.close();
  }
};

async function openDialog(page) {
  await page.evaluate(() => window.LEStudio.cmd('mockupLab'));
  await page.waitForFunction(() => document.querySelector('.sxml-host') && document.querySelector('.sxml-host').getAttribute('data-state') === 'ready', null, { timeout: 25000 });
}
const live = (page, fn) => page.evaluate(fn);

cases['Design Studio: the dialog opens on the shared shell with the page already placed; chips filter; Ctrl+Z undoes inside; Add to design is one layer and one undo'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  page.setDefaultTimeout(25000);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  const before = (await h.doc(page)).layers.length;
  await openDialog(page);
  h.assert(await page.isVisible('.sx-modal-card.is-lab.sxml-card'), 'the big dialog uses the studio-dialog shell');
  h.assert(await page.locator('.sxml-host .mu-brand').count() === 0, 'no brand inside the dialog');
  const st = await live(page, () => window.LEStudioPanels._mockuplab.live().state());
  h.assert(st.designs.length && st.designs.every((d) => d && d.source === 'page' && d.name === 'This page'), 'the page is on every surface at once: ' + JSON.stringify(st.designs));
  h.assert.equal(await page.getAttribute('.sxml-host [data-mu="src"] [data-v="page"]', 'aria-pressed'), 'true');
  h.assert(await page.isDisabled('.sxml-host [data-mu="src"] [data-v="selection"]'), 'nothing selected: Selection waits');
  /* actions in the head and the footer, not in a bar of their own */
  h.assert(await page.isVisible('.sx-modal-head [data-mu="add-head"]') && await page.isVisible('.sx-modal-foot [data-mu="add"]'), 'Add to design in the head and the footer');
  h.assert(await page.isVisible('.sx-modal-foot [data-mu="copy"]') && await page.isVisible('.sx-modal-foot [data-mu="download"]'), 'Copy and Download in the footer');
  h.assert(await page.locator('.sxml-host .mu-top').count() === 0, 'no second bar under the title');
  /* every button says what it does */
  const unlabelled = await page.evaluate(() => Array.from(document.querySelectorAll('.sxml-card button')).filter((b) => b.offsetParent && !(b.textContent.trim() || b.getAttribute('aria-label'))).length);
  h.assert.equal(unlabelled, 0, 'no unlabelled buttons');
  /* device chips filter the scene tiles */
  const all = await page.locator('.sxml-host .mu-card').count();
  await page.click('.sxml-host [data-mu="devices"] [data-v="laptop"]');
  const laptops = await page.evaluate(async () => {
    const m = await LE.mockup.manifest(), ids = Array.from(document.querySelectorAll('.sxml-host .mu-card')).map((b) => b.getAttribute('data-scene'));
    return { n: ids.length, ok: ids.every((id) => m.scenes.find((s) => s.id === id).device === 'laptop') };
  });
  h.assert(laptops.n > 2 && laptops.n < all && laptops.ok, 'Laptops shows only laptop scenes: ' + JSON.stringify(laptops) + ' of ' + all);
  /* a scene tile, then Ctrl+Z inside the dialog: the scene comes back, the page behind is untouched */
  const s0 = st.scene;
  await page.click('.sxml-host .mu-card:not([aria-pressed="true"]) >> nth=0');
  await page.waitForFunction((s) => window.LEStudioPanels._mockuplab.live().state().scene !== s && !document.querySelector('.sxml-host').hasAttribute('data-loading'), s0);
  await h.key(page, 'z', { ctrl: true });
  await page.waitForFunction((s) => window.LEStudioPanels._mockuplab.live().state().scene === s, s0);
  h.assert(await page.isVisible('.sxml-card'), 'the dialog stays open');
  h.assert.equal((await h.doc(page)).layers.length, before, 'the design behind did not change');
  /* the look controls are in the dialog too, and a slider moved by keyboard redraws the dialog's picture */
  h.assert(await page.locator('.sxml-host [data-look="exposure"]').count() === 1, 'Exposure is in the dialog');
  h.assert(await page.locator('.sxml-host [data-mu="swatches"] [data-v="#3b82ff"]').count() === 1, 'the colour swatches are in the dialog');
  const snap = () => page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
    const c = document.createElement('canvas'); c.width = 240; c.height = 160;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(document.querySelector('.sxml-host .mu-canvas'), 0, 0, 240, 160);
    res(Array.from(x.getImageData(0, 0, 240, 160).data));
  }, 240)))));
  const was = await snap();
  await page.locator('.sxml-host [data-look="exposure"]').focus();
  await page.keyboard.press('End');
  const now = await snap();
  let sum = 0; for (let i = 0; i < was.length; i += 4) sum += Math.abs(was[i] - now[i]) + Math.abs(was[i + 1] - now[i + 1]) + Math.abs(was[i + 2] - now[i + 2]);
  h.assert(sum / (was.length / 4 * 3) > 3, 'Exposure at its top changes the dialog picture (mean difference ' + (sum / (was.length / 4 * 3)).toFixed(2) + ')');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  await page.locator('.sxml-host .sx-lab-stage').click({ position: { x: 8, y: 8 } });
  await h.key(page, 'z', { ctrl: true });
  h.assert.equal(await live(page, () => window.LEStudioPanels._mockuplab.live().state().look.exposure), -1, 'Ctrl+Z undoes a look slider one step at a time');
  await live(page, () => window.LEStudioPanels._mockuplab.live().setLook({ exposure: 0 }));
  /* Add to design */
  await page.click('.sx-modal-foot [data-mu="add"]');
  await page.waitForFunction((n) => !document.querySelector('.sxml-host') && window.LEStudio.scene.layers().length === n + 1, before);
  const d = await h.doc(page), top = d.layers[d.layers.length - 1];
  h.assert.equal(top.type, 'image');
  await page.evaluate(() => window.LEStudio.cmd('undo'));
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n, before);
  /* a selection opens with the selection; Escape closes */
  await page.evaluate(() => { const L = window.LEStudio.scene.layers(); window.LEStudio.scene.select([L[L.length - 1].id]); });
  await openDialog(page);
  h.assert.equal(await live(page, () => window.LEStudioPanels._mockuplab.live().state().designs[0].source), 'selection');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.sxml-host'));
  h.assert.noErrors(page);
  /* the link form, with no design open: the sample, and nothing to take from a page */
  const p2 = await h.open(browser, base, '/studio/?tool=mockup', 'desktop');
  await p2.waitForFunction(() => document.querySelector('.sxml-host') && document.querySelector('.sxml-host').getAttribute('data-state') === 'ready', null, { timeout: 25000 });
  h.assert.equal(await p2.locator('.sxml-host [data-mu="src"] [data-v="page"]').count(), 0, 'no design open: no This page');
  h.assert(await p2.evaluate(() => window.LEStudioPanels._mockuplab.live().state().designs.every((x) => x && x.source === 'sample')), 'the sample fills the scene');
  h.assert.noErrors(p2);
};

cases['Design Studio: the dialog on a phone: the picture on top, Library and Settings tabs, one row of actions, light and dark'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.studioWithSample(browser, base, 'phone', { colorScheme: theme });
    page.setDefaultTimeout(25000);
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await openDialog(page);
    const stage = await page.locator('.sxml-host .sx-lab-stage').boundingBox(), tabs = await page.locator('.sxml-host .sx-lab-tabs').boundingBox();
    h.assert(stage.y < tabs.y && stage.height > 200, 'the picture is on top: ' + JSON.stringify(stage));
    h.assert(await page.isVisible('.sxml-host .sx-lab-lib') && await page.isHidden('.sxml-host .sx-lab-insp'), 'Library first');
    await page.click('.sxml-host .sx-lab-tabs [data-tab="settings"]');
    h.assert(await page.isVisible('.sxml-host .sx-lab-insp') && await page.isHidden('.sxml-host .sx-lab-lib'), 'Settings swaps the pane');
    h.assert.equal(await page.getAttribute('.sxml-host .sx-lab-tabs [data-tab="settings"]', 'aria-selected'), 'true');
    h.assert(await page.isVisible('.sxml-host [data-mu="src"]'), 'Your design is the first thing in Settings');
    await page.click('.sxml-host .sx-lab-tabs [data-tab="library"]');
    h.assert(await page.isVisible('.sxml-host .sx-lab-lib'), 'and back');
    const foot = await page.evaluate(() => Array.from(document.querySelectorAll('.sx-modal-foot .sx-lab-btn')).filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().top)));
    h.assert(foot.length === 3 && new Set(foot).size === 1, 'Copy, Download and Add to design sit in one row: ' + foot);
    const small = await page.evaluate(() => Array.from(document.querySelectorAll('.sxml-card button')).filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40 && !b.closest('.sx-lab-sec-h, summary')).map((b) => b.textContent.trim()).slice(0, 5));
    h.assert(!small.length, 'nothing smaller than 40 px to tap: ' + small.join(', '));
    h.assert(await reads(h, page, '.sx-modal-foot [data-mu="add"]'), 'the primary button reads in ' + theme);
    await h.noOverflow(page);
    h.assert.noErrors(page);
    await page.close();
  }
};

cases['landing: one filled button, the privacy line, no em dash, every scene style listed, holds at 360 px'] = async ({ browser, base, h }) => {
  const html = fs.readFileSync(path.join(ROOT, 'mockup-generator/index.html'), 'utf8');
  const main = html.slice(html.indexOf('<main'), html.indexOf('<!-- BEGIN site footer -->'));
  h.assert(!/—/.test(main), 'no em dash in the copy');
  h.assert(main.includes('Works offline. Your bills, IDs, and photos never leave your device.'), 'the privacy line, word for word');
  h.assert.equal((main.match(/class="btn btn-primary/g) || []).length, 1);
  h.assert(/<h1[^>]*>[^<]*(<em>[^<]*<\/em>)?/.test(main) && (main.match(/<h1/g) || []).length === 1, 'one h1');
  h.assert(/"@type": ?"FAQPage"/.test(html) && /"@type": ?"HowTo"/.test(html), 'FAQ and HowTo data');
  h.assert(!/qr-code-generator|QR code/i.test(html.slice(0, html.indexOf('</head>'))), 'the copied head no longer talks about QR codes');
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/mockups.json'), 'utf8'));
  m.collections.forEach((c) => h.assert(main.includes('>' + c.name + '<'), c.name + ' is on the page'));
  ['hero-a', 'hero-b', 'hero-c'].forEach((n) => h.assert(fs.existsSync(path.join(ROOT, 'assets/photos/mockups/landing', n + '.webp')), n + ' exists'));
  for (const [vp, theme] of [['desktop', 'light'], ['small', 'light'], ['small', 'dark']]) {
    const page = await h.openTheme(browser, base, '/mockup-generator/', vp, theme);
    await page.waitForSelector('.le-top a, .le-top button');
    await h.noOverflow(page);
    h.assert(await page.isVisible('[data-mg-cta]'), 'Open the mockup studio shows above the fold in ' + vp);
    const box = await page.locator('[data-mg-cta]').boundingBox(), vh = page.viewportSize().height;
    h.assert(box.y + box.height <= vh, 'the main button is above the fold at ' + vp + ' (' + Math.round(box.y + box.height) + ' of ' + vh + ')');
    h.assert(await reads(h, page, '[data-mg-cta]'), 'the main button reads in ' + theme);
    h.assert.equal(await page.getAttribute('[data-mg-cta]', 'href'), 'studio/');
    const broken = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('main img')).slice(0, 12);
      imgs.forEach((i) => { i.loading = 'eager'; });
      await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
      return imgs.filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src'));
    });
    h.assert(!broken.length, 'pictures load: ' + broken.join(', '));
    h.assert.noErrors(page);
    await page.close();
  }
};

cases['listed: the tool list, the Apps menu and the sitemap know the mockup generator; scene files stay out of the offline download'] = async ({ h }) => {
  const apps = fs.readFileSync(path.join(ROOT, 'assets/data/apps.json'), 'utf8');
  h.assert(apps.includes('"mockup-generator/"') && apps.includes('"mockup-generator/studio/"'), 'both pages are in the Apps menu');
  const build = require(path.join(ROOT, 'scripts/build.js'));
  const pre = build.precacheList().map((f) => String(f).replace(/^\.\//, ''));
  h.assert(!pre.some((f) => /assets\/photos\/mockups\//.test(f)), 'scene pictures are not precached');
  ['assets/js/le-mockup.js', 'assets/js/le-mockup-studio.js', 'assets/css/mockup-studio.css', 'mockup-generator/studio/index.html'].forEach((f) => h.assert(pre.some((x) => x === f || x === f.replace(/index\.html$/, '')), f + ' is in the offline download'));
};

/* Small helpers for the engine cases, put on the page once: a fresh scene, photo and `loaded` for every render (the relit
   photo and the light sample are cached on `loaded`), plus pixel readers. */
const HELP = '(' + function () {
  const M = LE.mockup;
  const T = window.T = {};
  T.zero = { glare: 0, shade: 0, glow: 0, light: 0, grain: 0 };
  T.canvas = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return c; };
  T.flat = (col) => (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); };
  /* a busy picture: a ramp, coloured blocks and stripes, so every effect has something to bite on */
  T.busy = (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#101010'); g.addColorStop(1, '#f0f0f0'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    [['#d03030', 0.1, 0.2], ['#30b040', 0.4, 0.5], ['#3050e0', 0.7, 0.3], ['#e0c020', 0.25, 0.7]].forEach((b) => { x.fillStyle = b[0]; x.fillRect(b[1] * w, b[2] * h, w * 0.18, h * 0.2); });
    x.fillStyle = '#fff'; for (let i = 0; i < 10; i++) x.fillRect(0, h * 0.05 + i * h * 0.09, w, 3);
  };
  T.scene = (w, h, extra) => Object.assign({ id: 'test', name: 'Test', w: w, h: h, surfaces: [{ id: 's1', kind: 'screen', aspect: 1.5, quad: [[8, 8], [40, 8], [40, 28], [8, 28]] }] }, extra || {});
  /* a new scene + photo + loaded each call; fills and opts as for LE.mockup.render */
  T.render = (w, h, paint, opts, sceneExtra, fills) => {
    const photo = T.canvas(w, h, paint), L = M.loaded(T.scene(w, h, sceneExtra), photo, []);
    return M.render(L, fills || {}, Object.assign({}, T.zero, opts || {}));
  };
  T.px = (c, x, y) => Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3));
  T.data = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  T.mad = (a, b) => { let s = 0, n = Math.min(a.length, b.length); for (let i = 0; i < n; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (n / 4 * 3); };
  T.same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
} + ')()';

cases['engine: the scene\'s light turns a coloured scene to your colour, keeps greys, washes a plain scene, and amount 0 changes nothing'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.evaluate(HELP);
  const r = await page.evaluate(() => {
    const paint = (x, w, hh) => { x.fillStyle = 'rgb(120,120,120)'; x.fillRect(0, 0, w, hh); x.fillStyle = 'rgb(255,140,0)'; x.fillRect(100, 40, 60, 60); };
    const R = (opts, extra) => T.render(200, 120, paint, opts, extra);
    const plain = R(null, { glow: 30 }), blue = R({ relight: { color: '#0000ff', amount: 1 } }, { glow: 30 }), zero = R({ relight: { color: '#0000ff', amount: 0 } }, { glow: 30 });
    const none = R({ relight: { color: '#0000ff', amount: 1 } }, {}), red = R({ relight: { color: '#ff0000', amount: 1 } }, {});
    return {
      orangeBefore: T.px(plain, 130, 70), orangeAfter: T.px(blue, 130, 70), greyBefore: T.px(plain, 40, 100), greyAfter: T.px(blue, 40, 100),
      zeroSame: T.same(T.data(plain), T.data(zero)), blueChanged: T.mad(T.data(plain), T.data(blue)),
      washGrey: T.px(red, 40, 100), washBlue: T.px(none, 40, 100)
    };
  });
  h.assert(r.orangeBefore[0] > 240 && r.orangeBefore[2] < 20, 'the patch starts orange: ' + r.orangeBefore);
  h.assert(r.orangeAfter[2] > r.orangeAfter[0] + 100, 'with glow 30, a blue light turns the orange patch blue: ' + r.orangeAfter + ' (r, g, b)');
  h.assert.equal(JSON.stringify(r.greyAfter), JSON.stringify(r.greyBefore), 'grey stays exactly grey');
  h.assert(r.zeroSame, 'amount 0 is the same picture as no relight');
  h.assert(r.washGrey[0] > r.washGrey[1] + 40 && r.washGrey[0] > r.washGrey[2] + 40, 'a scene without glow is washed: a grey pixel under red light ends ' + r.washGrey + ' (r, g, b)');
  h.assert(r.washBlue[2] > r.washBlue[0] + 40, 'and under blue light the grey ends ' + r.washBlue);
  h.assert.noErrors(page);
};

cases['engine: the design takes the light of the photo beside it (shade), and a bright screen lights what is near it (glow)'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.evaluate(HELP);
  const r = await page.evaluate(() => {
    const quad = [[100, 50], [300, 50], [300, 150], [100, 150]], extra = { surfaces: [{ id: 's1', kind: 'screen', aspect: 2, quad }] };
    const white = T.canvas(200, 100, T.flat('#ffffff'));
    const half = (x, w, hh) => { x.fillStyle = 'rgb(20,20,20)'; x.fillRect(0, 0, w / 2, hh); x.fillStyle = 'rgb(230,230,230)'; x.fillRect(w / 2, 0, w / 2, hh); };
    const fills = { s1: { image: white, fit: 'stretch' } };
    const lit = T.render(400, 200, half, { shade: 1 }, extra, fills), flat = T.render(400, 200, half, { shade: 0 }, extra, fills);
    const dark = T.render(400, 200, T.flat('rgb(20,20,20)'), { glow: 1 }, extra, fills), none = T.render(400, 200, T.flat('rgb(20,20,20)'), { glow: 0 }, extra, fills);
    return {
      litL: T.px(lit, 120, 100), litR: T.px(lit, 280, 100), flatL: T.px(flat, 120, 100), flatR: T.px(flat, 280, 100),
      glowNear: T.px(dark, 95, 100), noGlowNear: T.px(none, 95, 100), glowFar: T.px(dark, 5, 5), noGlowFar: T.px(none, 5, 5)
    };
  });
  h.assert(r.litR[0] - r.litL[0] > 60, 'shade 1: the part of the design beside the dark side is darker (' + r.litL + ') than the part beside the bright side (' + r.litR + ')');
  h.assert(r.flatL.every((v) => v > 245) && r.flatR.every((v) => v > 245), 'shade 0: both parts stay white: ' + r.flatL + ' and ' + r.flatR);
  h.assert(r.glowNear[0] > r.noGlowNear[0] + 15, 'glow 1 brightens the photo just outside the surface: ' + r.glowNear + ' against ' + r.noGlowNear);
  h.assert.equal(JSON.stringify(r.noGlowNear), '[20,20,20]', 'glow 0 leaves it exactly as the photo');
  h.assert(r.glowFar[0] <= r.noGlowFar[0] + 8, 'far from the screen the glow has faded: ' + r.glowFar);
  h.assert.noErrors(page);
};

cases['engine: grade and effects each do their job, are repeatable, and look the same at 2x'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.evaluate(HELP);
  const r = await page.evaluate(() => {
    const W = 600, H = 400, mid = T.flat('rgb(128,128,128)'), colour = T.flat('rgb(200,60,60)');
    const out = {};
    const at = (paint, opts, x, y) => T.px(T.render(W, H, paint, opts), x == null ? 300 : x, y == null ? 200 : y);
    out.exp = [at(mid, { grade: { exposure: -1 } }), at(mid, {}), at(mid, { grade: { exposure: 1 } })];
    out.sat = at(colour, { grade: { saturation: -1 } });
    out.warm = at(mid, { grade: { temperature: 1 } }); out.cold = at(mid, { grade: { temperature: -1 } });
    out.vigCorner = at(mid, { fx: { vignette: 1 } }, 598, 398); out.vigCentre = at(mid, { fx: { vignette: 1 } }); out.plainCorner = at(mid, {}, 598, 398);
    const ramp = (x, w, hh) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff'); x.fillStyle = g; x.fillRect(0, 0, w, hh); };
    const row = (c) => { const d = c.getContext('2d').getImageData(0, 300, c.width, 1).data, set = new Set(); for (let i = 0; i < d.length; i += 4) set.add(d[i]); return set.size; };
    out.stepsBefore = row(T.render(W, H, ramp, {})); out.stepsAfter = row(T.render(W, H, ramp, { fx: { pixels: 0.5 } }));
    const plain = T.render(W, H, T.busy, {}), pd = T.data(plain);
    out.fx = {};
    [['fringe', { fx: { fringe: 1 } }], ['dots', { fx: { dots: 1 } }], ['dither', { fx: { dither: 1 } }], ['glitch', { fx: { glitch: 1 } }], ['grain', { grain: 1 }]].forEach((e) => {
      const c = T.render(W, H, T.busy, e[1]);
      out.fx[e[0]] = { size: c.width + 'x' + c.height, mad: T.mad(pd, T.data(c)) };
    });
    out.plainSize = plain.width + 'x' + plain.height;
    const look = { grade: { exposure: 0.3, contrast: 0.4, saturation: -0.3, temperature: 0.4 }, fx: { vignette: 0.7 } };
    const rep = { grain: 0.5, fx: { glitch: 0.8, fringe: 0.5, dots: 0.3 } };
    out.repeat = T.same(T.data(T.render(W, H, T.busy, rep)), T.data(T.render(W, H, T.busy, rep)));
    const one = T.render(W, H, T.busy, look), two = T.render(W, H, T.busy, Object.assign({ scale: 2 }, look));
    const small = T.canvas(W, H, (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(two, 0, 0, W, H); });
    out.twoSize = two.width + 'x' + two.height; out.scaleMad = T.mad(T.data(one), T.data(small));
    return out;
  });
  h.assert(r.exp[2][0] > r.exp[1][0] + 30 && r.exp[0][0] < r.exp[1][0] - 30, 'exposure +1 brightens and -1 darkens a mid grey: ' + r.exp.map((p) => p[0]).join(' / ') + ' (-1 / 0 / +1)');
  h.assert(Math.max.apply(null, r.sat) - Math.min.apply(null, r.sat) <= 2, 'saturation -1 makes a red pixel grey: ' + r.sat);
  h.assert(r.warm[0] > r.warm[2] + 20 && r.cold[2] > r.cold[0] + 20, 'warmth +1 gives red over blue (' + r.warm + '), -1 the reverse (' + r.cold + ')');
  h.assert(r.vigCorner[0] < r.plainCorner[0] - 40, 'vignette 1 darkens the corner: ' + r.vigCorner[0] + ' against ' + r.plainCorner[0]);
  h.assert(Math.abs(r.vigCentre[0] - 128) <= 2, 'and leaves the centre alone: ' + r.vigCentre[0]);
  h.assert(r.stepsBefore >= 200 && r.stepsAfter <= 90, 'Pixelate 0.5 turns a smooth ramp into a few steps along a row: ' + r.stepsBefore + ' distinct levels became ' + r.stepsAfter);
  Object.keys(r.fx).forEach((k) => {
    h.assert.equal(r.fx[k].size, r.plainSize, k + ' keeps the picture size');
    h.assert(r.fx[k].mad > 0.8, k + ' changes the picture (mean difference ' + r.fx[k].mad.toFixed(2) + ')');
  });
  console.log('   effect strengths on the busy test picture: ' + Object.keys(r.fx).map((k) => k + '=' + r.fx[k].mad.toFixed(2)).join(', ') + '; scale-2 mismatch ' + r.scaleMad.toFixed(2));
  h.assert(r.repeat, 'the same options give the same pixels twice, glitch and grain included');
  h.assert.equal(r.twoSize, '1200x800');
  h.assert(r.scaleMad < 4, 'a grade and vignette at 2x, shrunk, match the 1x picture (mean difference ' + r.scaleMad.toFixed(2) + ')');
  h.assert.noErrors(page);
};

cases['engine: dominant colour is the strongest hue of a picture, and null for a grey one'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.evaluate(HELP);
  const r = await page.evaluate(() => {
    const red = T.canvas(100, 100, (x) => { x.fillStyle = '#c82828'; x.fillRect(0, 0, 100, 100); x.fillStyle = '#808080'; x.fillRect(0, 0, 100, 20); x.fillStyle = '#2040c0'; x.fillRect(0, 80, 100, 8); });
    const grey = T.canvas(100, 100, (x) => { x.fillStyle = '#777'; x.fillRect(0, 0, 100, 100); x.fillStyle = '#ccc'; x.fillRect(0, 0, 50, 100); });
    return { red: LE.mockup.dominant(red), grey: LE.mockup.dominant(grey), aspects: LE.mockup.ASPECTS.map((a) => a.id), grade: LE.mockup.GRADE.length, fx: LE.mockup.FX.length };
  });
  h.assert(/^#[0-9a-f]{6}$/i.test(r.red), 'a hex colour: ' + r.red);
  const c = [1, 3, 5].map((i) => parseInt(r.red.slice(i, i + 2), 16));
  h.assert(c[0] > c[1] && c[0] > c[2], 'a mostly red picture gives a red colour: ' + r.red);
  h.assert.equal(r.grey, null, 'a grey picture has no strongest colour');
  h.assert(r.aspects.includes('4:3') && r.aspects.includes('3:4'), 'the shapes include 4:3 and 3:4: ' + r.aspects);
  h.assert(r.grade === 7 && r.fx === 6, 'seven grade keys and six effects');
  h.assert.noErrors(page);
};

cases['scenes: coloured-light scenes carry a glow hue (every ember and night one, no hand one) and the manifest reader keeps only numbers'] = async ({ browser, base, h }) => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/mockups.json'), 'utf8'));
  const withGlow = m.scenes.filter((s) => s.glow !== undefined);
  h.assert(withGlow.length >= 15, 'at least 15 scenes have glow: ' + withGlow.length);
  const bad = withGlow.filter((s) => typeof s.glow !== 'number' || !(s.glow >= 0 && s.glow <= 359)).map((s) => s.id + '=' + s.glow);
  h.assert(!bad.length, 'every glow is a number from 0 to 359: ' + bad.join(', '));
  ['ember', 'night'].forEach((c) => {
    const all = m.scenes.filter((s) => s.collection === c), have = all.filter((s) => typeof s.glow === 'number');
    h.assert(all.length > 0 && have.length === all.length, c + ': ' + have.length + ' of ' + all.length + ' scenes have glow');
  });
  const hand = m.scenes.filter((s) => s.collection === 'hand' && s.glow !== undefined);
  h.assert(!hand.length, 'no hand scene has glow: ' + hand.map((s) => s.id).join(', '));
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(() => {
    const su = [{ id: 's1', aspect: 1, quad: [[0, 0], [1, 0], [1, 1], [0, 1]] }];
    return LE.mockup._clean({ scenes: [{ id: 'a', w: 10, h: 10, glow: 30, surfaces: su }, { id: 'b', w: 10, h: 10, glow: 'orange', surfaces: su }, { id: 'c', w: 10, h: 10, surfaces: su }, { id: 'd', w: 10, h: 10, glow: 400, surfaces: su }] }).scenes.map((s) => s.id + ':' + s.glow);
  });
  h.assert.equal(r[0], 'a:30', 'a numeric glow is kept');
  h.assert.equal(r[1], 'b:null', 'a non-numeric glow is dropped');
  h.assert.equal(r[2], 'c:null', 'no glow stays none');
  h.assert.equal(r[3], 'd:40', 'a hue past 359 wraps round');
  h.assert.noErrors(page);
};

/* the visible preview, read small: 240 x 160 after the picture has had time to redraw. The pixels cross to Node as one
   base64 string (an array of 153,600 numbers took a second or two a time, and this is called about forty times). */
async function shot(page, sel) {
  const b64 = await page.evaluate((s) => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
    const c = document.createElement('canvas'); c.width = 240; c.height = 160;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(document.querySelector(s || '.mu-canvas'), 0, 0, 240, 160);
    const d = x.getImageData(0, 0, 240, 160).data;
    let str = '';
    for (let i = 0; i < d.length; i += 8192) str += String.fromCharCode.apply(null, d.subarray(i, i + 8192));
    res(btoa(str));
  }, 60)))), sel || null);
  return Buffer.from(b64, 'base64');
}
const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
async function placeSample(page) {
  await page.click('[data-mu="sample"]');
  await page.waitForFunction(() => LEMockupLab.state().designs.some(Boolean));
}

cases['studio: every look slider changes the picture, and Reset the look brings the first picture back'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await placeSample(page);
  const first = await shot(page);
  await page.click('[data-mu="light-mode"] [data-v="colour"]');
  h.assert(await page.isVisible('[data-mu="strength-row"]'), 'Strength shows under Colour');
  await page.click('details[data-mu="fold-fx"] summary');
  const keys = await page.$$eval('input[type=range][data-look]', (els) => els.map((e) => e.getAttribute('data-look')));
  h.assert(keys.length === 19, 'nineteen look sliders: ' + keys.length + ' (' + keys.join(',') + ')');
  const report = [];
  for (const k of keys) {
    const sl = page.locator('input[type=range][data-look="' + k + '"]');
    await sl.scrollIntoViewIfNeeded();
    h.assert(await sl.isVisible(), k + ' is visible');
    await sl.focus();
    await page.keyboard.press('Home');
    const lo = await shot(page);
    await page.keyboard.press('End');
    const hi = await shot(page);
    const d = meanDiff(lo, hi);
    report.push({ k, d });
    h.assert(d > 0.5, k + ' Home to End changes the picture: mean difference ' + d.toFixed(2) + ' (all so far: ' + report.map((x) => x.k + '=' + x.d.toFixed(2)).join(', ') + ')');
    /* back to where it started, so each slider is measured on the normal picture and not on one the sliders before
       it have already pushed to white */
    await page.evaluate((key) => LEMockupLab.setLook({ [key]: ['glare', 'glow', 'shade', 'light'].indexOf(key) >= 0 ? null : key === 'strength' ? 0.8 : 0 }), k);
  }
  console.log('   slider strengths (mean difference, Home to End): ' + report.map((x) => x.k + '=' + x.d.toFixed(2)).join(', '));
  await page.waitForTimeout(250);
  await page.click('[data-mu="reset"]');
  await page.waitForTimeout(250);
  const back = await shot(page);
  h.assert(meanDiff(first, back) < 0.05, 'Reset the look gives back the first picture (mean difference ' + meanDiff(first, back).toFixed(3) + ')');
  h.assert.equal(await page.evaluate(() => LEMockupLab.state().look.mode), 'base');
  h.assert.noErrors(page);
};

cases['studio: scene lighting (Original, Match design, Colour), moods and the 4:3 shape'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const st = () => page.evaluate(() => LEMockupLab.state());
  /* a part of the photo that is not the surface: the left-most strip of the picture */
  const strip = async () => page.evaluate(() => { const c = LEMockupLab.render(0.25), x = c.getContext('2d'); return Array.from(x.getImageData(0, 0, Math.max(4, Math.floor(c.width * 0.08)), c.height).data); });
  h.assert(await page.isHidden('[data-mu="light-colour"]') && await page.isHidden('[data-mu="strength-row"]'), 'swatches and Strength stay hidden under Original');
  /* the sample is on the scene from the start: Original says how to colour the light */
  h.assert(/colour/i.test(await page.textContent('[data-mu="light-hint"]')), 'the hint under Original: ' + await page.textContent('[data-mu="light-hint"]'));
  const before = await strip();
  await page.click('[data-mu="light-mode"] [data-v="colour"]');
  h.assert(await page.isVisible('[data-mu="swatches"]') && await page.isVisible('[data-mu="strength-row"]'), 'Colour shows the swatches and Strength');
  await page.click('[data-mu="swatches"] [data-v="#3b82ff"]');
  let s = await st();
  h.assert.equal(s.look.color, '#3b82ff'); h.assert.equal(s.light, '#3b82ff');
  h.assert.equal(await page.getAttribute('[data-mu="swatches"] [data-v="#3b82ff"]', 'aria-pressed'), 'true', 'the Blue swatch is checked');
  const tinted = await strip();
  h.assert(meanDiff(before, tinted) > 3, 'the scene away from the screen changes under blue light (mean difference ' + meanDiff(before, tinted).toFixed(2) + ')');
  await page.click('[data-mu="light-mode"] [data-v="base"]');
  const again = await strip();
  h.assert(meanDiff(before, again) < 0.05, 'Original puts the scene back (mean difference ' + meanDiff(before, again).toFixed(3) + ')');
  /* Match design with the sample placed */
  await placeSample(page);
  await page.click('[data-mu="light-mode"] [data-v="auto"]');
  s = await st();
  h.assert(/^#[0-9a-f]{6}$/i.test(s.light || ''), 'Match design takes a colour from the sample: ' + s.light);
  await page.click('[data-mu="light-mode"] [data-v="base"]');
  /* moods */
  await page.click('[data-mu="moods"] [data-v="moody"]');
  s = await st();
  h.assert.equal(await page.getAttribute('[data-mu="moods"] [data-v="moody"]', 'aria-pressed'), 'true', 'Moody is checked');
  h.assert.equal(s.look.exposure, -0.22);
  h.assert.equal(s.look.mood, 'moody');
  await page.locator('input[data-look="exposure"]').focus();
  await page.keyboard.press('ArrowRight');
  const checked = await page.$$eval('[data-mu="moods"] [aria-pressed="true"]', (els) => els.length);
  h.assert.equal(checked, 0, 'a slider moved by hand leaves no mood checked');
  /* shape */
  await page.click('[data-mu="aspects"] [data-v="4:3"]');
  const sz = await page.evaluate(() => { const c = LEMockupLab.render(1); return [c.width, c.height]; });
  h.assert(Math.abs(sz[0] / sz[1] - 4 / 3) < 2 / Math.min(sz[0], sz[1]) + 0.002, 'the 4:3 shape is 4:3: ' + sz);
  h.assert.noErrors(page);
};

cases['studio: the look is remembered across a reload; a look saved in the old format is ignored'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.click('[data-mu="light-mode"] [data-v="colour"]');
  await page.click('[data-mu="swatches"] [data-v="#8b5cf6"]');
  await page.click('[data-mu="moods"] [data-v="film"]');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('le-mockup-studio')).look);
  h.assert.equal(saved.v, 2, 'the saved look is marked v: 2');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEMockupLab && document.getElementById('mu').getAttribute('data-state') === 'ready');
  const s = await page.evaluate(() => LEMockupLab.state().look);
  h.assert.equal(s.mode, 'colour'); h.assert.equal(s.color, '#8b5cf6'); h.assert.equal(s.mood, 'film');
  h.assert.equal(await page.getAttribute('[data-mu="light-mode"] [data-v="colour"]', 'aria-pressed'), 'true', 'Colour is checked again');
  h.assert.equal(await page.getAttribute('[data-mu="swatches"] [data-v="#8b5cf6"]', 'aria-pressed'), 'true', 'the Violet swatch is checked again');
  h.assert.equal(await page.getAttribute('[data-mu="moods"] [data-v="film"]', 'aria-pressed'), 'true', 'Film is checked again');
  h.assert(await page.isVisible('[data-mu="swatches"]'), 'the swatches show again');
  h.assert(Math.abs(s.grain - 0.3) < 0.001 && Math.abs(s.vignette - 0.3) < 0.001, 'the mood\'s grain and vignette came back: ' + s.grain + ', ' + s.vignette);
  h.assert.noErrors(page);
  /* the old format: no v */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('le-mockup-studio', '{"look":{"shade":1,"glare":1,"grain":0.5}}'); } catch (e) { /* storage blocked */ } });
  const old = await ctx.newPage(); old.errors = [];
  old.on('console', (m) => { if (m.type() === 'error') old.errors.push(m.text()); });
  old.on('pageerror', (e) => old.errors.push('pageerror: ' + e.message));
  await old.goto(base + STUDIO, { waitUntil: 'networkidle' });
  await old.waitForFunction(() => window.LEMockupLab && document.getElementById('mu').getAttribute('data-state') === 'ready', null, { timeout: 20000 });
  const o = await old.evaluate(() => LEMockupLab.state().look);
  h.assert(o.shade === null && o.glare === null && o.grain === 0, 'an old-format look is ignored: shade ' + o.shade + ', glare ' + o.glare + ', grain ' + o.grain);
  h.assert.equal(o.mode, 'base');
  h.assert.noErrors(old);
  await ctx.close();
};

/* a stored ZIP read in Node: [{ name, data }] (the local headers; the files are method 0) */
function unzipStored(buf) {
  const out = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const size = buf.readUInt32LE(off + 18), nl = buf.readUInt16LE(off + 26), xl = buf.readUInt16LE(off + 28), method = buf.readUInt16LE(off + 8);
    const name = buf.slice(off + 30, off + 30 + nl).toString('utf8'), start = off + 30 + nl + xl;
    out.push({ name, data: buf.slice(start, start + size), method });
    off = start + size;
  }
  return out;
}

cases['studio: Download the whole collection gives one ZIP with your design and look on every scene of the collection'] = async ({ browser, base, h }) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/mockups.json'), 'utf8'));
  const scenes = manifest.scenes.filter((s) => s.collection === 'clean');
  h.assert.equal(scenes.length, 6, 'the clean collection has 6 scenes');
  const page = await openStudio(browser, base, h, 'desktop', '?scene=clean-laptop');
  await page.evaluate(() => { document.querySelector('[data-mu="collection"]').closest('details').open = true; });
  await page.click('[data-mu="fmt"] [data-v="jpg"]');
  const hint = await page.textContent('[data-mu="collection-hint"]');
  h.assert(/Clean studio/.test(hint) && /6/.test(hint) && /JPG/.test(hint), 'the hint names the collection, 6 scenes and JPG: ' + hint);
  const before = await page.evaluate(() => ({ undo: LEMockupLab.state().undo, scene: LEMockupLab.state().scene }));
  const dl = await h.capture(page, () => page.click('[data-mu="collection"]'));
  h.assert.equal(dl.name, 'mockups-clean.zip');
  const files = unzipStored(dl.buf);
  h.assert.equal(files.map((f) => f.name).join(','), scenes.map((s) => 'mockup-' + s.id + '.jpg').join(','), 'one JPG per scene, in manifest order');
  files.forEach((f, i) => {
    h.assert.equal(f.method, 0, f.name + ' is stored');
    const info = h.imageInfo(f.data);
    h.assert(info.type === 'jpeg' || info.type === 'jpg', f.name + ' is a JPEG: ' + info.type);
    h.assert(info.w === scenes[i].w && info.h === scenes[i].h, f.name + ' is ' + info.w + 'x' + info.h + ', the scene is ' + scenes[i].w + 'x' + scenes[i].h);
  });
  const say = await page.textContent('[data-mu="say"]');
  h.assert(/6 pictures/.test(say) && /mockups-clean\.zip/.test(say), 'the say line: ' + say);
  const label = (await page.textContent('[data-mu="collection"]')).trim();
  h.assert.equal(label, 'Download the whole collection');
  const after = await page.evaluate(() => ({ undo: LEMockupLab.state().undo, scene: LEMockupLab.state().scene }));
  h.assert.equal(after.scene, 'clean-laptop'); h.assert.equal(JSON.stringify(after.undo), JSON.stringify(before.undo), 'no undo step was added');

  /* the look reaches every scene: black and white gives grey pixels */
  await page.evaluate(() => LEMockupLab.setLook({ saturation: -1 }));
  const grey = await page.evaluate(async () => {
    const r = await LEMockupLab.collection();
    const u = new Uint8Array(await r.blob.arrayBuffer()), dv = new DataView(u.buffer), res = { count: r.count, failed: r.failed, names: [], worst: [] };
    let off = 0;
    while (off + 30 <= u.length && dv.getUint32(off, true) === 0x04034b50) {
      const size = dv.getUint32(off + 18, true), nl = dv.getUint16(off + 26, true), xl = dv.getUint16(off + 28, true), start = off + 30 + nl + xl;
      const name = new TextDecoder().decode(u.slice(off + 30, off + 30 + nl)); res.names.push(name);
      const bmp = await createImageBitmap(new Blob([u.slice(start, start + size)], { type: 'image/jpeg' }));
      const c = document.createElement('canvas'); c.width = 40; c.height = 40;
      const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, 40, 40);
      const d = x.getImageData(0, 0, 40, 40).data; let worst = 0;
      for (let i = 0; i < d.length; i += 4) worst = Math.max(worst, Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]));
      res.worst.push(worst);
      off = start + size;
    }
    return res;
  });
  h.assert(grey.count === 6 && grey.failed === 0 && grey.names.length === 6, 'black and white run made 6: ' + JSON.stringify(grey));
  console.log('  grey spread per scene (max channel difference): ' + grey.worst.join(', '));
  grey.worst.forEach((w, i) => h.assert(w <= 6, grey.names[i] + ' is grey: channel spread ' + w));

  /* PNG at Large stays Standard */
  await page.click('[data-mu="fmt"] [data-v="png"]');
  await page.click('[data-mu="scale"] [data-v="2"]');
  const hint2 = await page.textContent('[data-mu="collection-hint"]');
  h.assert(/PNG pictures are saved at Standard size/.test(hint2), 'the hint says PNG is Standard: ' + hint2);

  /* stop: a second press stops it and saves nothing */
  const nul = await page.evaluate(() => { const p = LEMockupLab.collection(); LEMockupLab.collection(); return p; });
  h.assert(nul === null, 'a stopped run resolves to null');
  let got = false;
  const onDl = () => { got = true; }; page.on('download', onDl);
  await page.evaluate(() => { const b = document.querySelector('[data-mu="collection"]'); b.click(); b.click(); });
  await page.waitForFunction(() => /Stopped\. Nothing was saved\./.test(document.querySelector('[data-mu="say"]').textContent));
  await page.waitForTimeout(600);
  page.off('download', onDl);
  h.assert(!got, 'no download after a stop');
  h.assert.equal((await page.textContent('[data-mu="say"]')).trim(), 'Stopped. Nothing was saved.');
  h.assert.equal((await page.textContent('[data-mu="collection"]')).trim(), 'Download the whole collection');
  h.assert.noErrors(page);
};

module.exports = cases;

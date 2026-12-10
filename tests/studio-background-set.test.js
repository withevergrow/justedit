'use strict';
/* Set as background for every kind of image and pattern, and Remove background for every kind of background (le-studio.js
   setAsBackground / removeBackground, le-studio-background.js fromLayer). Each is one undo step; the plain colour stays. */
const cases = {};

/* An empty studio page (the sample's layers removed) with the background tools loaded. */
async function blank(h, browser, base, vp) {
  const page = await h.studioWithSample(browser, base, vp || 'desktop');
  page.setDefaultTimeout(12000);
  await h.need(page, ['ctxmenu', 'background', 'generators', 'blobs', 'gradients', 'patterns']);
  await h.settle(page);
  await page.evaluate(() => {
    const c = window.LEStudio;
    if (c.coach) c.coach('off');
    c.scene.remove(c.scene.layers().map((l) => l.id));
    c.scene.setBackground({ type: 'color', color: '#ffffff' });
    c.scene.select([]);
  });
  return page;
}
const undoN = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const bg = (page) => page.evaluate(() => window.LEStudio.scene.toJSON().background);
const layers = (page) => page.evaluate(() => window.LEStudio.scene.layers());
/* Adds one layer of a kind; returns its id. */
async function addKind(page, kind) {
  return page.evaluate(async (k) => {
    const c = window.LEStudio;
    let id = null;
    if (k === 'photo') {
      const blob = await (await fetch('/assets/photos/collage/arch-02.jpg')).blob();
      const meta = await c.ingest(new File([blob], 'arch-02.jpg', { type: 'image/jpeg' }));
      id = c.scene.add({ type: 'image', src: meta.id, x: 100, y: 100, w: 300, h: 200, crop: { x: 0, y: 0, w: 1, h: 1 } });
    } else if (k === 'pattern') {
      const list = await window.LEStudioPatterns.presets();
      id = window.LEStudioPatterns.addElement(c, list[0].spec, list[0].name);
    } else if (k === 'patternShape') {
      const list = await window.LEStudioPatterns.presets();
      id = window.LEStudioPatterns.addShape(c, 'heart', list[1].spec);
    } else if (k === 'gradient') {
      id = c.scene.add({ type: 'shape', shape: 'ellipse', x: 600, y: 120, w: 240, h: 240, fill: { type: 'linear', colors: ['#ff0066', '#3300ff'], angle: 45 } });
    } else if (k === 'waves') {
      id = window.LEStudioGenerators.addElement(window.LE.gen.defaults('waves'));
    } else if (k === 'blob') {
      id = window.LEStudioBlobs.insert(window.LE.blobs.defaults());
    } else if (k === 'graphic') {
      id = c.scene.add({ type: 'svg', name: 'Star', x: 860, y: 460, w: 200, h: 200, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 5 61 39 97 39 68 61 79 95 50 74 21 95 32 61 3 39 39 39z" fill="#f5b700"/></svg>' });
    }
    if (id && id.id) id = id.id;
    c.scene.select([]);
    return id;
  }, kind);
}
/* The labels of the right-click menu at a point (it opens on the thing under the pointer, or the canvas). */
async function ctxLabels(page, x, y) {
  await page.mouse.click(x, y, { button: 'right' });
  await page.waitForSelector('#sx-ctx');
  await page.waitForTimeout(80);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#sx-ctx .pk-menu-row')].map((b) => ({ label: b.querySelector('span').textContent.trim(), disabled: b.disabled })));
  return rows;
}
async function closeCtx(page) { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('sx-ctx')); }
async function pagePoint(page, fx, fy) { return page.evaluate(([a, b]) => { const r = window.LEStudio.scene.pageRect(); return { x: r.left + r.width * a, y: r.top + r.height * b }; }, [fx, fy]); }
/* A spot on the page with no layer under it. */
async function emptySpot(page) {
  return page.evaluate(() => {
    const c = window.LEStudio, r = c.scene.pageRect(), d = c.doc();
    for (const [fx, fy] of [[0.03, 0.04], [0.97, 0.04], [0.03, 0.96], [0.97, 0.96], [0.5, 0.04]]) {
      if (!c.scene.hitTest(d.width * fx, d.height * fy)) return { x: r.left + r.width * fx, y: r.top + r.height * fy };
    }
    return { x: r.left + 8, y: r.top + 8 };
  });
}

/* What each kind turns into, checked once the change has landed. */
const EXPECT = {
  photo: (b, ls, id) => b.type === 'image' && !b.spec && !ls.some((l) => l.id === id),
  pattern: (b, ls, id) => b.type === 'color' && b.spec && b.spec.kind === 'motif' && b.color === b.spec.bg && !ls.some((l) => l.id === id),
  patternShape: (b, ls, id) => b.type === 'color' && b.spec && b.spec.kind === 'motif' && !ls.some((l) => l.id === id),
  gradient: (b, ls, id) => b.type === 'gradient' && b.colors.join() === '#ff0066,#3300ff' && b.angle === 45 && !ls.some((l) => l.id === id),
  waves: (b, ls, id, d) => ls.some((l) => l.id === id && l.locked && l.gen.role === 'bg' && l.x === 0 && l.y === 0 && l.w === d.width && l.h === d.height) && ls[0].id === id,
  blob: (b, ls, id, d) => ls.some((l) => l.id === id && l.locked && l.gen.role === 'bg' && l.w === d.width && l.h === d.height) && ls[0].id === id,
  graphic: (b, ls, id) => b.type === 'image' && !!b.src && b.fit === 'cover' && !ls.some((l) => l.id === id)
};
async function landed(page, kind, id) {
  await page.waitForFunction(([k, i, src]) => {
    const c = window.LEStudio, b = c.scene.toJSON().background, ls = c.scene.layers(), d = c.doc();
    return (new Function('return ' + src)())(b, ls, i, d) && k;
  }, [kind, id, EXPECT[kind].toString()], { timeout: 10000 });
}

cases['set as background: every kind of image and pattern, from the More menu, each one undo step'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  for (const kind of Object.keys(EXPECT)) {
    const id = await addKind(page, kind);
    h.assert(id, kind + ' was added');
    await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
    await page.waitForSelector('#sx-mini:not([hidden]) [data-cmd="more"]');
    await page.click('#sx-mini [data-cmd="more"]');
    const item = page.locator('#sx-pop [data-cmd="setBg"]');
    h.assert(await item.count() === 1, kind + ': More offers Set as background');
    h.assert(!(await item.isDisabled()), kind + ': Set as background is enabled');
    h.assert((await item.textContent()).trim() === 'Set as background', kind + ': plain label');
    const u0 = await undoN(page);
    await item.click();
    await landed(page, kind, id);
    h.assert.equal(await undoN(page), u0 + 1, kind + ': one undo step');
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(150);
    const back = await page.evaluate((i) => { const c = window.LEStudio, l = c.L(i); return { l: !!l, locked: !!(l && l.locked), role: l && l.gen ? l.gen.role : null, bg: c.scene.toJSON().background }; }, id);
    h.assert(back.l && !back.locked && back.role !== 'bg', kind + ': undo brings the layer back as it was');
    h.assert(back.bg.type === 'color' && !back.bg.spec && back.bg.color.toLowerCase() === '#ffffff', kind + ': undo brings the white page back: ' + JSON.stringify(back.bg));
    await page.evaluate((i) => window.LEStudio.scene.remove([i]), id);
  }
  h.assert.noErrors(page);
};

cases['set as background is in the right-click menu and the phone More sheet; a pattern keeps its look and the file format'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  for (const kind of ['pattern', 'graphic', 'waves', 'gradient']) {
    const id = await addKind(page, kind);
    await page.evaluate((i) => { window.LEStudio.scene.order(i, 'front'); window.LEStudio.scene.select([]); }, id);
    /* a drawing is hit by its painted pixels: wait until it has been drawn */
    await page.waitForFunction((i) => { const c = window.LEStudio, l = c.L(i); return c.scene.hitTest(l.x + l.w / 2, l.y + l.h / 2) === i; }, id);
    await page.waitForTimeout(150);
    const p = await h.centerOf(page, id);
    const rows = await ctxLabels(page, p.x, p.y);
    const it = rows.find((r) => r.label === 'Set as background');
    h.assert(it && !it.disabled, kind + ': right-click offers Set as background: ' + rows.map((r) => r.label));
    await closeCtx(page);
    await page.evaluate((i) => window.LEStudio.scene.remove([i]), id);
  }
  /* The pattern's motif size is a share of the shape; on the page it is a share of the page, so it looks the same size. */
  const id = await addKind(page, 'pattern');
  const before = await page.evaluate((i) => { const l = window.LEStudio.L(i); const d = window.LEStudio.doc(); return { size: l.fill.pattern.size, side: Math.min(l.w, l.h), page: Math.min(d.width, d.height), bg: l.fill.pattern.bg }; }, id);
  await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.cmd('setBg'); }, id);
  await landed(page, 'pattern', id);
  const b = await bg(page);
  h.assert(Math.abs(b.spec.size - before.size * before.side / before.page) < 0.002, 'motif keeps its size on the page: ' + b.spec.size);
  h.assert.equal(b.color, before.bg, 'the pattern ground is the page colour');
  /* Same shape as a pattern picked in Background > Patterns: { type: color, color, spec } that loads back unchanged. */
  const round = await page.evaluate(() => { const c = window.LEStudio, j = c.scene.toJSON(); const clean = window.LE.Scene.motifOf(j.background.spec); return { keys: Object.keys(j.background).sort().join(), same: JSON.stringify(clean) === JSON.stringify(j.background.spec) }; });
  h.assert.equal(round.keys, 'color,spec,type', 'saved like any pattern background');
  h.assert(round.same, 'the saved pattern is already clean (loads back as it is)');
  h.assert.noErrors(page);

  const phone = await blank(h, browser, base, 'phone');
  for (const kind of ['patternShape', 'blob', 'graphic']) {
    const pid = await addKind(phone, kind);
    await phone.evaluate((i) => window.LEStudio.scene.select([i]), pid);
    await phone.waitForTimeout(200);
    await phone.evaluate(() => { const b = document.querySelector('#sx-tool [data-cmd="more"]') || document.querySelector('#sx-tool [data-cmd="tbMore"]'); b.click(); });
    await phone.waitForSelector('#sx-pop:not([hidden]) [data-cmd="setBg"]');
    h.assert.equal((await phone.locator('#sx-pop [data-cmd="setBg"]').textContent()).trim(), 'Set as background', kind + ': phone More has Set as background');
    await phone.click('#sx-pop [data-cmd="setBg"]');
    await landed(phone, kind, pid);
    await phone.evaluate(() => { const c = window.LEStudio; c.scene.remove(c.scene.layers().map((l) => l.id)); c.scene.setBackground({ type: 'color', color: '#ffffff' }); });
  }
  /* The phone's page toolbar has no room to name it: Remove background is in its More sheet, with its label. */
  await phone.evaluate(async () => { const p = await window.LEStudioPatterns.presets(); window.LEStudioPatterns.apply(window.LEStudio, p[0].spec); window.LEStudio.scene.select([]); });
  await phone.waitForTimeout(200);
  await phone.evaluate(() => document.querySelector('#sx-tool [data-cmd="tbMore"]').click());
  await phone.waitForSelector('#sx-pop:not([hidden]) [data-cmd="bgRemove"]');
  h.assert.equal((await phone.locator('#sx-pop [data-cmd="bgRemove"]').textContent()).trim(), 'Remove background', 'phone page More: Remove background');
  await phone.click('#sx-pop [data-cmd="bgRemove"]');
  const pb = await bg(phone);
  h.assert(pb.type === 'color' && !pb.spec, 'phone: pattern removed');
  /* Waves on a phone: the More sheet ends with Remove background instead of a greyed-out Delete. */
  await phone.evaluate(() => { window.LEStudioGenerators.apply('waves'); window.LEStudio.scene.select([window.LEStudioGenerators.background()]); });
  await phone.waitForTimeout(200);
  await phone.evaluate(() => { const b = document.querySelector('#sx-tool [data-cmd="more"]') || document.querySelector('#sx-tool [data-cmd="tbMore"]'); b.click(); });
  await phone.waitForSelector('#sx-pop:not([hidden]) [data-cmd="bgRemove"]');
  h.assert(!(await phone.locator('#sx-pop [data-cmd="del"]').count()), 'no Delete for the background layer');
  await phone.click('#sx-pop [data-cmd="bgRemove"]');
  h.assert(!(await phone.evaluate(() => window.LEStudioGenerators.background())), 'phone: waves background removed');
  h.assert.noErrors(phone);
};

cases['remove background: set from a layer, a panel or the page colour control; the plain colour stays; one undo step'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await page.evaluate(() => window.LEStudio.addText({ text: 'Hello', size: 60 }));
  await page.evaluate(() => window.LEStudio.scene.select([]));
  /* A plain colour has nothing to remove. */
  let spot = await emptySpot(page);
  let rows = await ctxLabels(page, spot.x, spot.y);
  h.assert(!rows.some((r) => r.label === 'Remove background'), 'plain colour: no Remove background in the menu');
  await closeCtx(page);
  h.assert(!(await page.locator('#sx-tool [data-cmd="bgRemove"]').count()), 'plain colour: no Remove background in the toolbar');
  h.assert.equal(await page.evaluate(() => window.LEStudio.removeBackground()), false, 'removing a plain colour does nothing');

  /* 1. From a layer: a photo on a blue page; the toolbar's Remove background brings the blue back. */
  await page.evaluate(() => window.LEStudio.scene.setBackground({ type: 'color', color: '#123456' }));
  const pid = await addKind(page, 'photo');
  await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.setAsBackground(); }, pid);
  await landed(page, 'photo', pid);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.waitForSelector('#sx-tool [data-cmd="bgRemove"]');
  h.assert.equal((await page.locator('#sx-tool [data-cmd="bgRemove"]').textContent()).trim(), 'Remove background', 'toolbar label');
  let u0 = await undoN(page);
  await page.click('#sx-tool [data-cmd="bgRemove"]');
  let b = await bg(page);
  h.assert(b.type === 'color' && b.color === '#123456' && !b.spec, 'photo removed, the blue under it stays: ' + JSON.stringify(b));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await bg(page)).type, 'image', 'undo brings the photo background back');
  await page.evaluate(() => window.LEStudio.scene.redo());

  /* 2. From a panel: a ready-made pattern; the right-click menu on the empty page removes it, its ground colour stays. */
  await page.evaluate(async () => { const p = await window.LEStudioPatterns.presets(); window.LEStudioPatterns.apply(window.LEStudio, p[0].spec); });
  const ground = (await bg(page)).spec.bg;
  spot = await emptySpot(page);
  rows = await ctxLabels(page, spot.x, spot.y);
  const rm = rows.find((r) => r.label === 'Remove background');
  h.assert(rm && !rm.disabled, 'pattern: the page menu offers Remove background, enabled');
  u0 = await undoN(page);
  await page.click('#sx-ctx .pk-menu-row:has-text("Remove background")');
  b = await bg(page);
  h.assert(b.type === 'color' && !b.spec && b.color === ground, 'pattern removed, its ground colour stays: ' + JSON.stringify(b));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');

  /* 3. The page colour control's gradient; the Background panel's Remove background takes it away (to white). */
  await page.evaluate(() => window.LEStudio.setBackground({ type: 'gradient', kind: 'linear', colors: ['#ff0066', '#3300ff'], angle: 30 }));
  await h.openPanel(page, 'background');
  await page.waitForSelector('#sx-panel-body .sxb-remove');
  u0 = await undoN(page);
  await page.click('#sx-panel-body .sxb-remove');
  b = await bg(page);
  h.assert(b.type === 'color' && b.color === '#ffffff', 'gradient removed to white: ' + JSON.stringify(b));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .sxb-remove'));

  /* 4. Waves from its panel (a locked background layer): the layers panel row and the menu offer Remove background, not a
     greyed-out Delete. */
  await page.evaluate(() => window.LEStudioGenerators.apply('waves'));
  const wid = await page.evaluate(() => window.LEStudioGenerators.background());
  h.assert(wid, 'waves background layer exists');
  await h.openPanel(page, 'layers', { tab: 'layers' });
  await page.waitForSelector('#sx-panel-body .sx-layers-bgrm');
  await page.click('.sx-layer[data-id="' + wid + '"] .sx-layer-name');
  await page.waitForSelector('#sx-mini:not([hidden]) [data-cmd="bgRemove"]');
  const p = await pagePoint(page, 0.5, 0.9);
  rows = await ctxLabels(page, p.x, p.y);
  h.assert(!rows.some((r) => r.label === 'Delete'), 'no greyed-out Delete on the background layer');
  const rr = rows.find((r) => r.label === 'Remove background');
  h.assert(rr && !rr.disabled, 'Remove background is offered and enabled: ' + JSON.stringify(rows));
  await closeCtx(page);
  u0 = await undoN(page);
  await page.click('#sx-panel-body .sx-layers-bgrm');
  h.assert(!(await layers(page)).some((l) => l.id === wid), 'waves layer removed');
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert((await layers(page)).some((l) => l.id === wid && l.locked), 'undo brings the waves back, still locked');
  h.assert.noErrors(page);
};

cases['remove background in the waves and blobs panels: the button that read "This is the background" now removes it'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await page.evaluate(() => window.LEStudioBlobs.useAsBackground(window.LE.blobs.defaults()));
  const bid = await page.evaluate(() => window.LEStudioBlobs.background());
  await page.evaluate((i) => window.LEStudioBlobs.edit(i), bid);
  await page.waitForSelector('#sx-panel-body .sxb-asbg');
  const btn = page.locator('#sx-panel-body .sxb-asbg');
  h.assert.equal((await btn.textContent()).trim(), 'Remove background', 'blob editor: labelled Remove background');
  h.assert.equal(await btn.getAttribute('aria-disabled'), null, 'not greyed out');
  await btn.click();
  h.assert(!(await layers(page)).some((l) => l.id === bid), 'blob background removed');
  await page.evaluate(() => window.LEStudioGenerators.apply('waves'));
  const gid = await page.evaluate(() => window.LEStudioGenerators.background());
  await page.evaluate((i) => window.LEStudioGenerators.edit(i), gid);
  await page.waitForSelector('#sx-panel-body .sxw-rmbg');
  await page.click('#sx-panel-body .sxw-rmbg');
  h.assert(!(await layers(page)).some((l) => l.id === gid), 'waves background removed');
  h.assert.noErrors(page);
};

cases['Delete and Backspace remove the background when it is selected; a layer, a held key and locked layers stay safe'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  const tid = await page.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Keep me', size: 60 }); const id = c.one().id; c.scene.select([]); return id; });
  /* A photo background: a click on an empty part of the page picks the page, then Delete. */
  const pid = await addKind(page, 'photo');
  await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudio.setAsBackground(); }, pid);
  await landed(page, 'photo', pid);
  /* With a layer selected, Delete takes the layer only. */
  await page.evaluate((i) => window.LEStudio.scene.select([i]), tid);
  const t2 = await page.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Delete me', size: 40 }); return c.one().id; });
  await page.evaluate((i) => window.LEStudio.scene.select([i]), t2);
  await page.keyboard.press('Delete');
  h.assert(!(await layers(page)).some((l) => l.id === t2), 'Delete removes the selected layer');
  h.assert.equal((await bg(page)).type, 'image', 'and leaves the background alone');
  /* Holding the key (repeats) never reaches the background. */
  await page.keyboard.down('Delete'); await page.keyboard.down('Delete'); await page.keyboard.up('Delete');
  h.assert.equal((await bg(page)).type, 'image', 'a held Delete does not remove the background');
  const spot = await emptySpot(page);
  await page.mouse.click(spot.x, spot.y);
  await page.waitForTimeout(100);
  const u0 = await undoN(page);
  await page.keyboard.press('Delete');
  let b = await bg(page);
  h.assert(b.type === 'color' && b.color === '#ffffff', 'Delete on the picked page removes the photo background: ' + JSON.stringify(b));
  h.assert.equal(await undoN(page), u0 + 1, 'one undo step');
  h.assert((await layers(page)).some((l) => l.id === tid), 'the text stays');
  await page.keyboard.press('Control+z');
  h.assert.equal((await bg(page)).type, 'image', 'Ctrl+Z brings it back');
  /* Backspace on a selected waves background (a locked layer). */
  await page.evaluate(() => window.LEStudioGenerators.apply('waves'));
  const gid = await page.evaluate(() => window.LEStudioGenerators.background());
  await page.evaluate((i) => window.LEStudio.scene.select([i]), gid);
  await page.waitForTimeout(100);
  await page.keyboard.press('Backspace');
  h.assert(!(await layers(page)).some((l) => l.id === gid), 'Backspace removes the selected waves background');
  /* A locked ordinary layer stays protected: Delete is still off and Set as background too. */
  const sid = await addKind(page, 'graphic');
  await page.evaluate((i) => { window.LEStudio.scene.lock(i, true); window.LEStudio.scene.select([i]); }, sid);
  await page.keyboard.press('Delete');
  h.assert((await layers(page)).some((l) => l.id === sid), 'a locked graphic is not deleted');
  const reg = await page.evaluate(() => window.LEStudio.actions().map((g) => g.items).flat().filter((i) => i.cmd === 'del' || i.cmd === 'setBg' || i.cmd === 'bgRemove').map((i) => i.cmd + ':' + !!i.disabled));
  h.assert.equal(JSON.stringify(reg), JSON.stringify(['setBg:true', 'del:true']), 'locked: Set as background and Delete are off');
  await page.evaluate((i) => window.LEStudio.setAsBackground(i), sid);
  await page.waitForTimeout(300);
  h.assert((await layers(page)).some((l) => l.id === sid), 'a locked layer does not become the background');
  h.assert.noErrors(page);
};

module.exports = cases;

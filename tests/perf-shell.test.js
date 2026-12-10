/* Speed plan, Design Studio shell (WS2): the chrome stays quiet during a gesture and catches up once, autosave waits for
   the release, the toolbar is fitted by arithmetic with the same result as the measured way, panels are kept and reused
   only while nothing changed, the photo store gives memory back and brings photos back, and the phone sheet moves
   without re-laying out the canvas area. Nothing here changes what a person can do: each case checks the result too. */
'use strict';

const C = () => window.LEStudio;

/* The measured fitting the arithmetic replaces (le-studio.js at 233af49), run in the page on the live toolbar.
   Returns the commands that end up hidden. The toolbar is fitted again afterwards by the studio. */
function measuredFit() {
  const t = document.getElementById('sx-tool');
  const items = [].slice.call(t.querySelectorAll(':scope > [data-pri], :scope > button'));
  const more = t.querySelector(':scope > [data-cmd="more"], :scope > [data-cmd="tbMore"]');
  const onDemand = more && more.getAttribute('data-cmd') === 'tbMore' && t.getAttribute('data-kind') === 'page';
  t.classList.remove('is-compact', 'is-tight');
  items.forEach((n) => { n.hidden = false; n.classList.remove('is-bare'); });
  if (onDemand) more.hidden = true;
  t.querySelectorAll(':scope > .sx-tb-sep').forEach((n) => { n.hidden = false; });
  const over = () => t.scrollWidth > t.clientWidth + 1;
  const pri = (n) => Number(n.getAttribute('data-pri') == null ? 2 : n.getAttribute('data-pri'));
  if (over()) {
    if (more) more.hidden = false;
    const gone = [];
    [3, 2].forEach((p) => { for (let i = items.length - 1; i >= 0 && over(); i--) { const n = items[i]; if (pri(n) !== p || n === more || n.hidden) continue; n.hidden = true; gone.push(n); } });
    gone.slice().sort((a, b) => pri(a) - pri(b) || items.indexOf(a) - items.indexOf(b)).forEach((n) => { n.hidden = false; if (over()) n.hidden = true; });
    if (over()) t.classList.add('is-tight');
  }
  const out = { hidden: items.filter((n) => n.hidden).map((n) => n.getAttribute('data-cmd') || n.className), tight: t.classList.contains('is-tight'), more: more ? !more.hidden : null };
  window.LEStudio.S.tbFit = null;
  window.LEStudio.fitToolbar();
  return out;
}
function shownFit() {
  const t = document.getElementById('sx-tool');
  const items = [].slice.call(t.querySelectorAll(':scope > [data-pri], :scope > button'));
  const more = t.querySelector(':scope > [data-cmd="more"], :scope > [data-cmd="tbMore"]');
  return { hidden: items.filter((n) => n.hidden).map((n) => n.getAttribute('data-cmd') || n.className), tight: t.classList.contains('is-tight'), more: more ? !more.hidden : null };
}

async function textDesign(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp, 'Instagram post');
  await h.settle(page);
  const ids = await h.addLayers(page, [{ type: 'text', text: 'Quiet chrome', x: 240, y: 300, w: 600, h: 120, size: 96 }]);
  await page.waitForTimeout(300);
  return { page, id: ids[0] };
}

module.exports = {
  'a drag on the canvas does not redraw the toolbar or the panel until the release; the change then shows once': async ({ browser, base, h }) => {
    const { page, id } = await textDesign(h, browser, base, 'desktop');
    await h.select(page, [id]);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const w = window.__w = { tool: 0, panel: 0, save: 0, during: null };
      new MutationObserver((r) => { w.tool += r.length; }).observe(document.getElementById('sx-tool'), { childList: true, subtree: true, attributes: true });
      new MutationObserver((r) => { w.panel += r.length; }).observe(document.getElementById('sx-panel-body'), { childList: true, subtree: true });
      new MutationObserver((r) => { w.save += r.length; }).observe(document.getElementById('sx-save'), { attributes: true, childList: true, subtree: true, characterData: true });
    });
    const c = await h.centerOf(page, id);
    const x0 = (await h.layers(page)).find((l) => l.id === id).x;
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 10, c.y + 6, { steps: 3 });
    await page.waitForTimeout(250);
    await page.evaluate(() => { const w = window.__w; w.tool = 0; w.panel = 0; w.save = 0; });   /* the press itself may select and draw the toolbar once */
    await page.mouse.move(c.x + 120, c.y + 60, { steps: 30 });
    await page.waitForTimeout(400);   /* longer than the old 120 ms and 260 ms timers */
    const during = await page.evaluate(() => Object.assign({ mini: document.getElementById('sx-mini').hidden, state: document.getElementById('sx-save').getAttribute('data-state') }, window.__w));
    h.assert.equal(during.tool, 0, 'the toolbar was touched during the drag: ' + during.tool);
    h.assert.equal(during.panel, 0, 'the panel was redrawn during the drag');
    h.assert(during.save <= 3, 'the save status was written for every move: ' + during.save);
    h.assert.equal(during.mini, true, 'the mini bar hides while dragging');
    h.assert.equal(during.state, 'dirty', 'the change counts as unsaved at once');
    await page.mouse.up();
    await page.waitForTimeout(500);
    const x1 = (await h.layers(page)).find((l) => l.id === id).x;
    h.assert(x1 > x0 + 50, 'the layer moved');
    h.assert.equal(await page.evaluate(() => document.getElementById('sx-mini').hidden), false, 'the mini bar is back after the release');
    await page.waitForFunction(() => document.getElementById('sx-save').getAttribute('data-state') === 'saved', null, { timeout: 8000 });
    h.assert.noErrors(page);
  },

  'autosave never starts while the pointer is down on the canvas, and saves soon after the release': async ({ browser, base, h }) => {
    const { page, id } = await textDesign(h, browser, base, 'desktop');
    await page.waitForFunction(() => document.getElementById('sx-save').getAttribute('data-state') === 'saved', null, { timeout: 8000 });
    await page.evaluate(() => { const c = window.LEStudio, real = window.LE.project.save; window.__saves = []; window.LE.project.save = function () { window.__saves.push({ down: !!c.S.pointer }); return real.apply(this, arguments); }; });
    const c = await h.centerOf(page, id);
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 60, c.y + 30, { steps: 8 });
    await page.waitForTimeout(1600);   /* the old timer would have saved 700 ms after the last move, finger still down */
    h.assert.equal((await page.evaluate(() => window.__saves)).length, 0, 'a save ran in the middle of the gesture');
    await page.mouse.up();
    await page.waitForFunction(() => window.__saves.length > 0 && document.getElementById('sx-save').getAttribute('data-state') === 'saved', null, { timeout: 8000 });
    h.assert((await page.evaluate(() => window.__saves)).every((s) => !s.down), 'saved with the pointer down');
    /* a change that is not a gesture still saves by itself, as before */
    await page.evaluate((i) => window.LEStudio.patch([i], { x: 100 }), id);
    await page.waitForFunction(() => window.__saves.length > 1, null, { timeout: 8000 });
    /* and it never waits for ever: a pointer held for a long time still gets saved */
    await page.mouse.move(c.x + 60, c.y + 30);
    await page.mouse.down();
    await page.mouse.move(c.x + 80, c.y + 50, { steps: 4 });
    const n = (await page.evaluate(() => window.__saves)).length;
    await page.waitForFunction((k) => window.__saves.length > k, n, { timeout: 12000 });
    await page.mouse.up();
    h.assert.noErrors(page);
  },

  'the scene\'s own gesture reports quiet the chrome too, and a report with no end cannot keep it asleep': async ({ browser, base, h }) => {
    const { page, id } = await textDesign(h, browser, base, 'desktop');
    await h.select(page, [id]);
    await page.waitForTimeout(300);
    const r = await page.evaluate(async (i) => {
      const c = window.LEStudio, sc = c.scene, tool = document.getElementById('sx-tool');
      let n = 0; new MutationObserver((x) => { n += x.length; }).observe(tool, { childList: true, subtree: true, attributes: true });
      sc._emit('gesture', { phase: 'start', type: 'move' });
      c.patch([i], { size: 40 });               /* changes the toolbar's font size field */
      await new Promise((res) => setTimeout(res, 400));
      const quiet = n;
      sc._emit('gesture', { phase: 'end', type: 'move' });
      await new Promise((res) => setTimeout(res, 300));
      const after = document.getElementById('sx-fsize') ? document.getElementById('sx-fsize').value : null;
      sc._emit('gesture', { phase: 'start', type: 'wheel' });   /* never ends */
      await new Promise((res) => setTimeout(res, 4300));
      c.patch([i], { size: 52 });
      await new Promise((res) => setTimeout(res, 500));
      return { quiet, after, late: document.getElementById('sx-fsize') ? document.getElementById('sx-fsize').value : null };
    }, id);
    h.assert.equal(r.quiet, 0, 'the toolbar was redrawn during the reported gesture');
    h.assert.equal(r.after, '40', 'the toolbar shows the change after the gesture: ' + r.after);
    h.assert.equal(r.late, '52', 'the toolbar stayed asleep after a gesture with no end: ' + r.late);
    h.assert.noErrors(page);
  },

  'toolbar fit: the arithmetic hides exactly what the measured loops hid, at phone, tablet and laptop widths': async ({ browser, base, h }) => {
    const sizes = [['phone', null], ['small', null], ['desktop', { width: 1024, height: 768 }], ['desktop', { width: 834, height: 1112 }], ['desktop', { width: 1280, height: 720 }]];
    for (const [vp, size] of sizes) {
      const page = await h.studioWithSample(browser, base, vp, size ? { viewport: size } : undefined);
      await h.settle(page);
      const ids = await h.addLayers(page, [
        { type: 'text', text: 'Fit me', x: 100, y: 100, w: 500, h: 100, size: 80 },
        { type: 'shape', shape: 'rect', x: 100, y: 300, w: 200, h: 200, fill: { type: 'solid', color: '#ff0000' } }
      ]);
      const photo = (await h.layers(page)).find((l) => l.type === 'image');
      const picks = [[], [ids[0]], [ids[1]], photo ? [photo.id] : [], ids];
      for (const withPanel of [false, true]) {
        if (withPanel) { await h.openPanel(page, 'text'); await page.waitForTimeout(400); }
        for (const pick of picks) {
          await h.select(page, pick);
          await page.waitForTimeout(250);
          const got = await page.evaluate(shownFit);
          const want = await page.evaluate(measuredFit);
          const again = await page.evaluate(shownFit);
          const where = vp + (size ? ' ' + size.width : '') + (withPanel ? ' with a panel' : '') + ', ' + pick.length + ' selected';
          h.assert.equal(JSON.stringify(got.hidden), JSON.stringify(want.hidden), where + ': hidden ' + JSON.stringify(got.hidden) + ' but measured ' + JSON.stringify(want.hidden));
          h.assert.equal(got.more, want.more, where + ': More shown ' + got.more + ' but measured ' + want.more);
          h.assert.equal(JSON.stringify(again), JSON.stringify(got), where + ': fitting again changed the result');
          h.assert.equal(await page.evaluate(() => { const t = document.getElementById('sx-tool'); return getComputedStyle(t).overflowX === 'auto' || t.scrollWidth <= t.clientWidth + 1 || t.classList.contains('is-tight'); }), true, where + ': the toolbar overflows');
        }
        if (withPanel) await page.evaluate(() => window.LEStudio.closePanel());
      }
      h.assert.noErrors(page);
      await page.context().close();
    }
  },

  'toolbar fit: the same buttons in the same room are not fitted again; a new width or new buttons are': async ({ browser, base, h }) => {
    const { page, id } = await textDesign(h, browser, base, 'phone');
    await h.select(page, [id]);
    await page.waitForTimeout(400);
    const r = await page.evaluate(async (i) => {
      const c = window.LEStudio, t = document.getElementById('sx-tool');
      let n = 0; new MutationObserver((x) => { n += x.length; }).observe(t, { attributes: true, subtree: true, childList: true });
      c.fitToolbar(); c.renderToolbar(); c.fitToolbar();
      await new Promise((res) => setTimeout(res, 50));
      const same = n;
      const first = t.firstElementChild;
      c.scene.select([]);                         /* other buttons */
      await new Promise((res) => setTimeout(res, 300));
      return { same, changed: t.firstElementChild !== first, overflow: c.S.tbOverflow.length };
    }, id);
    h.assert.equal(r.same, 0, 'fitting the same toolbar again wrote to it: ' + r.same);
    h.assert.equal(r.changed, true, 'a new selection draws its own toolbar');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(600);
    await h.select(page, [id]);
    await page.waitForTimeout(300);
    const got = await page.evaluate(shownFit), want = await page.evaluate(measuredFit);
    h.assert.equal(JSON.stringify(got.hidden), JSON.stringify(want.hidden), 'after turning the phone: ' + JSON.stringify(got.hidden) + ' / ' + JSON.stringify(want.hidden));
    h.assert.noErrors(page);
  },

  'a panel left untouched comes back as it was (same nodes, nothing rebuilt); anything that changed builds it fresh': async ({ browser, base, h }) => {
    for (const vp of ['desktop', 'phone']) {
      const { page, id } = await textDesign(h, browser, base, vp);
      await h.need(page, ['textlayouts']).catch(() => {});
      await h.openPanel(page, 'text');
      await page.waitForFunction(() => !document.querySelector('#sx-panel-body [aria-busy="true"]'), null, { timeout: 15000 });
      await page.waitForTimeout(500);
      /* warm: the first open may have been the loader's placeholder; open once more so the panel is the real one */
      await page.evaluate(() => window.LEStudio.closePanel());
      await page.waitForTimeout(500);
      await h.openPanel(page, 'text');
      await page.waitForFunction(() => !document.querySelector('#sx-panel-body [aria-busy="true"]'), null, { timeout: 15000 });
      const html0 = await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.firstElementChild.__mark = 1; return b.querySelectorAll('*').length; });
      await page.evaluate(() => window.LEStudio.closePanel());
      await page.waitForTimeout(600);
      const held = await page.evaluate(() => ({ kept: window.LEStudio.keptPanels().kept, why: window.LEStudio.keptPanels().why, holder: !!document.getElementById('sx-panel-keep'), hidden: document.getElementById('sx-panel-keep') && document.getElementById('sx-panel-keep').hidden, body: document.getElementById('sx-panel-body').childElementCount }));
      h.assert(held.kept.indexOf('text') >= 0, vp + ': the Text panel was not kept (' + held.why + ')');
      h.assert.equal(held.body, 0, vp + ': a closed panel has an empty body, as before');
      h.assert.equal(held.hidden, true, vp + ': kept contents are hidden');
      await h.openPanel(page, 'text');
      const back = await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); return { kept: document.getElementById('sx-panel').getAttribute('data-kept'), mark: b.firstElementChild.__mark, n: b.querySelectorAll('*').length, top: b.scrollTop, title: document.querySelector('#sx-panel-head h2').textContent, holder: document.querySelectorAll('#sx-panel-keep > [data-kept="text"]').length }; });
      h.assert.equal(back.kept, '1', vp + ': the panel was built again');
      h.assert.equal(back.mark, 1, vp + ': not the same nodes');
      h.assert.equal(back.n, html0, vp + ': the kept panel lost or gained nodes: ' + back.n + ' / ' + html0);
      h.assert.equal(back.title, 'Text'); h.assert.equal(back.top, 0); h.assert.equal(back.holder, 0);
      /* it works: a button in the kept panel adds a heading */
      const before = (await h.layers(page)).length;
      await page.locator('#sx-panel-body .sx-ta-h').click();
      await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, before);
      await page.keyboard.press('Escape');
      /* the design changed: the next open is a fresh build */
      await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
      await page.waitForTimeout(700);
      h.assert.equal((await page.evaluate(() => window.LEStudio.keptPanels().kept)).length, 0, vp + ': a kept panel outlived a change of the design');
      await h.openPanel(page, 'text');
      h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel').getAttribute('data-kept')), null, vp + ': a panel was reused after the design changed');
      /* ctx.renderPanel() always builds */
      await page.evaluate(() => { document.getElementById('sx-panel-body').firstElementChild.__mark = 2; window.LEStudio.renderPanel(); });
      h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel-body').firstElementChild.__mark), undefined, vp + ': renderPanel() did not rebuild');
      /* a click inside the panel: not kept */
      await page.waitForTimeout(300);
      await page.evaluate(() => { document.querySelector('#sx-panel-body').dispatchEvent(new MouseEvent('click', { bubbles: true })); window.LEStudio.closePanel(); });
      await page.waitForTimeout(600);
      h.assert.equal((await page.evaluate(() => window.LEStudio.keptPanels().kept)).indexOf('text'), -1, vp + ': a panel the person used was kept');
      /* a selection change drops what is kept */
      await h.openPanel(page, 'text');
      await page.evaluate(() => window.LEStudio.closePanel());
      await page.waitForTimeout(500);
      await h.select(page, [id]);
      await page.waitForTimeout(700);
      h.assert.equal(await page.evaluate(() => document.querySelectorAll('#sx-panel-keep > *').length), 0, vp + ': kept contents stayed in the page after the selection changed');
      h.assert.noErrors(page);
      await page.context().close();
    }
  },

  'kept panels: other options, a panel with its own close(), and lists of saved work are always built fresh; at most three are held': async ({ browser, base, h }) => {
    const { page } = await textDesign(h, browser, base, 'desktop');
    await h.need(page, ['elements', 'textlayouts']).catch(() => {});
    const open = async (id, o) => { await h.openPanel(page, id, o); await page.waitForFunction(() => !document.querySelector('#sx-panel-body [aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300); return page.evaluate(() => document.getElementById('sx-panel').getAttribute('data-kept')); };
    for (const id of ['elements', 'text', 'more', 'elements', 'text', 'more']) await open(id);
    await open('elements');
    h.assert.equal(await open('text'), '1', 'Text is reused when switching between panels');
    h.assert.equal(await open('elements'), '1', 'Elements is reused when switching between panels');
    h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel-body').classList.contains('el-panel')), true, 'the reused Elements panel has its body class');
    h.assert.equal(await open('elements', { tab: 'shapes' }), null, 'other options reused a kept panel');
    h.assert.equal(await open('design'), null); await open('text');
    h.assert.equal(await open('design'), null, 'Templates (it has a close of its own) was kept');
    for (const id of ['projects', 'history', 'settings']) { await open(id); await open('text'); h.assert.equal(await open(id), null, id + ' was reused'); }
    h.assert(await page.evaluate(() => document.querySelectorAll('#sx-panel-keep > *').length) <= 3, 'more than three panels are held');
    /* nothing kept answers a query before the live panel does, and a kept panel is never focusable */
    h.assert.equal(await page.evaluate(() => { const k = document.getElementById('sx-panel-keep'); return !k || (k.getAttribute('aria-hidden') === 'true' && !!(document.getElementById('sx-panel').compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING) && k.offsetParent === null && k.hidden); }), true, 'the holder is hidden and comes after the live panel in the page');
    h.assert.noErrors(page);
  },

  'the photo store lets go of the photos of a design that is no longer open, and brings them back: reopen, undo, version, download': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    await h.settle(page);
    await h.addPhoto(page, h.PHOTO(0));
    const A = await page.evaluate(async () => { const c = window.LEStudio; await c.saveNow(); await c.checkpoint('with photo'); const l = c.scene.layers().find((x) => x.type === 'image'); return { id: c.S.project.id, src: l.src, layer: l.id }; });
    h.assert(await page.evaluate((s) => !!window.LEStudio.mem[s], A.src), 'the photo is in the store while its design is open');
    /* inside the open design nothing goes: delete the photo, release, undo brings it back at once */
    await page.evaluate((id) => { const c = window.LEStudio; c.scene.remove ? c.scene.remove([id]) : (c.scene.select([id]), c.cmd('del')); }, A.layer);
    await page.waitForTimeout(2300);
    h.assert.equal(await page.evaluate(() => window.LEStudio.releasePhotos()), 0, 'a photo of the open design was let go');
    await page.evaluate(() => window.LEStudio.scene.undo());
    h.assert(await page.evaluate((s) => { const c = window.LEStudio; return !!c.mem[s] && !!c.mem[s].canvas && c.scene.layers().some((l) => l.src === s); }, A.src), 'undo lost the photo');
    await page.evaluate(() => window.LEStudio.saveNow());
    /* another design: the first one's photo goes by itself */
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Second'));
    await page.waitForFunction((s) => !window.LEStudio.mem[s], A.src, { timeout: 10000 });
    h.assert.equal(await page.evaluate((s) => !!(window.LEStudio.scene._assets && window.LEStudio.scene._assets[s]), A.src), false, 'the scene still holds the photo');
    h.assert.equal(await page.evaluate(() => Object.keys(window.LEStudio.mem).length), 0, 'an empty design holds no photos');
    /* back to the first design: the photo is read again */
    await page.evaluate((id) => window.LEStudio.openProject(id), A.id);
    await page.waitForFunction((s) => { const c = window.LEStudio; return c.S.project && c.mem[s] && c.mem[s].canvas && c.scene.layers().some((l) => l.src === s); }, A.src, { timeout: 15000 });
    const px = await page.evaluate((s) => { const cv = window.LEStudio.mem[s].canvas; return cv.width * cv.height; }, A.src);
    h.assert(px > 10000, 'the photo came back at full size');
    /* download: the photo is in the picture (not a blank page) */
    const colours = await page.evaluate(async () => { const c = window.LEStudio; await new Promise((r) => setTimeout(r, 600)); const cv = c.artboard(360); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return seen.size; });
    h.assert(colours > 8, 'the reopened design renders without its photo (' + colours + ' colours)');
    await h.openPanel(page, 'export');
    const png = await h.capture(page, async () => { await page.evaluate(() => window.LEStudio.exportImage ? null : null); await page.locator('#sx-panel-body [data-cmd="download"], #sx-panel-body .btn-gold').first().click(); }, 30000).catch(() => null);
    if (png) h.assert(png.size > 20000, 'the downloaded file is too small to hold the photo: ' + png.size);
    await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
    /* undo and redo on the reopened design */
    const lid = await page.evaluate((s) => window.LEStudio.scene.layers().find((l) => l.src === s).id, A.src);
    await page.evaluate((id) => { const c = window.LEStudio; c.scene.select([id]); c.cmd('del'); }, lid);
    h.assert.equal(await page.evaluate((s) => window.LEStudio.scene.layers().some((l) => l.src === s), A.src), false);
    await page.evaluate(() => window.LEStudio.scene.undo());
    h.assert(await page.evaluate((s) => { const c = window.LEStudio; return c.scene.layers().some((l) => l.src === s) && !!c.mem[s].canvas && !!c.scene._assets[s]; }, A.src), 'undo on the reopened design lost the photo');
    /* versions: delete the photo for good, go away, come back, restore the version that had it */
    await page.evaluate((id) => { const c = window.LEStudio; c.scene.select([id]); c.cmd('del'); return c.saveNow(); }, lid);
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Third'));
    await page.waitForFunction((s) => !window.LEStudio.mem[s], A.src, { timeout: 10000 });
    await page.evaluate((id) => window.LEStudio.openProject(id), A.id);
    await page.waitForFunction((id) => window.LEStudio.S.project && window.LEStudio.S.project.id === id, A.id);
    await page.waitForTimeout(500);
    const restored = await page.evaluate(async (s) => {
      const c = window.LEStudio, LE = window.LE;
      const list = await LE.project.versions(c.S.project.id);
      const v = list.find((x) => /with photo/.test(x.label || ''));
      if (!v) return 'no version';
      const full = v.doc ? v : await LE.project.version(c.S.project.id, v.id);
      c.previewVersion(full);
      await new Promise((r) => setTimeout(r, 1500));
      const seen = c.scene.layers().some((l) => l.src === s) && !!c.mem[s] && !!c.mem[s].canvas;
      c.cmd('versionRestore');
      await new Promise((r) => setTimeout(r, 2000));
      return seen && c.scene.layers().some((l) => l.src === s) && !!c.mem[s].canvas ? 'ok' : 'photo missing (preview ' + seen + ')';
    }, A.src);
    h.assert.equal(restored, 'ok', 'restoring the version with the photo: ' + restored);
    h.assert.noErrors(page);
  },

  'photo store: a photo that just arrived, or arrives while others are being read, is never let go': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    await h.settle(page);
    await h.addPhoto(page, h.PHOTO(0));
    const r = await page.evaluate(async () => {
      const c = window.LEStudio, src = c.scene.layers().find((x) => x.type === 'image').src;
      /* as if it belonged to no design at all */
      const keepProject = c.S.project; delete keepProject.assets[src];
      c.scene.select([c.scene.layers().find((x) => x.type === 'image').id]); c.cmd('del');
      c.scene._hist.undo = []; c.scene._hist.redo = []; c.scene._hist.base = null;
      const fresh = c.releasePhotos();                 /* younger than 2 s */
      const held1 = !!c.mem[src];
      c.mem[src].at = 1;
      c.S.ingesting = 1; const busy = c.releasePhotos(); c.S.ingesting = 0;
      const held2 = !!c.mem[src];
      c.mem[src].saved = false; const unsaved = c.releasePhotos(); const held3 = !!c.mem[src];
      c.mem[src].saved = true; const gone = c.releasePhotos();
      return { fresh, held1, busy, held2, unsaved, held3, gone, after: !!c.mem[src] };
    });
    h.assert.equal(r.held1, true, 'a photo that just arrived was let go');
    h.assert.equal(r.busy, -1); h.assert.equal(r.held2, true, 'let go while photos were being read in');
    h.assert.equal(r.held3, true, 'a photo that is not in the store was let go');
    h.assert.equal(r.gone, 1); h.assert.equal(r.after, false);
    h.assert.noErrors(page);
  },

  'phone sheet: dragging the grip writes nothing on the studio root and leaves the canvas area alone until it rests': async ({ browser, base, h }) => {
    const { page } = await textDesign(h, browser, base, 'phone');
    await h.openPanel(page, 'text');
    await page.waitForTimeout(700);
    const drv = await page.evaluate(() => !!(window.LE.motion && window.LE.motion.sheet));
    if (!drv) { console.log('skip: LE.motion is not in this tree'); return; }
    await page.evaluate(() => {
      const root = document.getElementById('sx'), w = window.__s = { root: 0, stage: [], canvas: [] };
      new MutationObserver((r) => { w.root += r.filter((x) => x.attributeName === 'style').length; }).observe(root, { attributes: true });
      new ResizeObserver(() => { w.stage.push(document.getElementById('sx-stage').clientHeight); }).observe(document.getElementById('sx-stage'));
    });
    await page.waitForTimeout(200);
    const g = await page.evaluate(() => { const r = document.getElementById('sx-grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h0: parseFloat(document.getElementById('sx').style.getPropertyValue('--sheet-h')), stage: window.__s.stage.length, top: document.getElementById('sx-panel').getBoundingClientRect().top }; });
    const cdp = await page.context().newCDPSession(page);
    const pt = (y) => [{ x: g.x, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(g.y) });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(g.y - i * 15) }); await page.waitForTimeout(16); }
    await page.waitForTimeout(120);
    const mid = await page.evaluate(() => ({ root: window.__s.root, stage: window.__s.stage.length, h: parseFloat(document.getElementById('sx').style.getPropertyValue('--sheet-h')), top: document.getElementById('sx-panel').getBoundingClientRect().top }));
    h.assert.equal(mid.root, 0, 'the studio root was restyled during the drag: ' + mid.root + ' writes');
    h.assert.equal(mid.h, g.h0, '--sheet-h moved during the drag');
    h.assert.equal(mid.stage, g.stage, 'the canvas area changed size during the drag');
    h.assert(mid.top < g.top - 120, 'the sheet did not follow the finger: ' + g.top + ' to ' + mid.top);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(900);
    const end = await page.evaluate(() => { const c = window.LEStudio, p = document.getElementById('sx-panel').getBoundingClientRect(), sc = document.getElementById('sx-scene'), cv = sc.querySelector('canvas'); return { snap: c.S.sheet, h: parseFloat(document.getElementById('sx').style.getPropertyValue('--sheet-h')), shown: Math.round(innerHeight - p.top), root: window.__s.root, canvasH: cv ? Math.round(cv.getBoundingClientRect().height) : 0, sceneH: sc.clientHeight, moving: document.getElementById('sx-panel').classList.contains('le-moving') }; });
    h.assert.equal(end.snap, 'full', 'it snapped to ' + end.snap);
    h.assert(Math.abs(end.h - end.shown) <= 2, 'at rest the reserved height is what shows: ' + end.h + ' / ' + end.shown);
    h.assert(end.root >= 1 && end.root <= 3, 'the root variable is written once per motion, not ' + end.root + ' times');
    h.assert.equal(end.moving, false);
    h.assert(Math.abs(end.canvasH - end.sceneH) <= 2, 'the canvas was not fitted to its area after the motion (held): ' + end.canvasH + ' / ' + end.sceneH);
    /* closing slides out, then the panel is hidden; opening again mid-way keeps it */
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForFunction(() => document.getElementById('sx-panel').hidden, null, { timeout: 3000 });
    h.assert.equal(await page.evaluate(() => document.getElementById('sx').style.getPropertyValue('--sheet-h')), '0px');
    await h.openPanel(page, 'text');
    await page.evaluate(() => { const c = window.LEStudio; c.closePanel(); c.openPanel('text'); });
    await page.waitForTimeout(900);
    h.assert.equal(await page.evaluate(() => { const p = document.getElementById('sx-panel'); return !p.hidden && window.LEStudio.S.panel === 'text' && p.getBoundingClientRect().top < innerHeight - 100; }), true, 'a panel opened again while its sheet slid out did not stay');
    h.assert.noErrors(page);
  },

  'phone sheet without the motion file: the sheet still opens, drags, snaps and closes the old way': async ({ browser, base, h }) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.route('**/le-motion.js', (r) => r.abort());
    await page.goto(base + '/studio/');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'No motion'));
    await page.waitForTimeout(1200);
    await page.evaluate(() => { const c = window.LEStudio; c.openPanel('text'); c.sheet('half'); });
    await page.waitForTimeout(600);
    const g = await page.evaluate(() => { const r = document.getElementById('sx-grip').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, motion: !!(window.LE.motion) }; });
    h.assert.equal(g.motion, false);
    await h.touchDrag(page, { x: g.x, y: g.y }, { x: g.x, y: g.y - 200 }, 10);
    await page.waitForTimeout(600);
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'full');
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(400);
    h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel').hidden && document.getElementById('sx').style.getPropertyValue('--sheet-h') === '0px'), true);
    h.assert.equal(page.errors.length, 0, page.errors.join(' | '));
    await page.context().close();
  }
};

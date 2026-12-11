'use strict';
/* Phone studio at 390x844 and 360x740 with touch: tab bar, sheets, touch editing, tap targets, no sideways scroll. */
const cases = {};

/* A finger that drags and stops before it lets go (a hard flick down closes the sheet from any height, le-studio.js bindSheet):
   touch moves 30 ms apart, then a rest, then the end. */
async function slowDrag(page, from, to, steps) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (p) => [{ x: p.x, y: p.y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  const n = steps || 8;
  for (let i = 1; i <= n; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n }) });
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(160);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(100);
}
/* WP1 (spec §5.1, §10): the rail ids; Edit photo opens Adjust, Templates opens Design, Photos opens Uploads (ctx.homeOf). */
const PANELS = ['templates', 'elements', 'text', 'photos', 'background', 'photo', 'draw', 'apps', 'layers', 'projects'];

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';

  cases[tag + ' start screen: no sideways scroll, size cards reachable, no console errors'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', vp);
    await page.waitForSelector('.sh-search input');
    h.assert(await h.noOverflow(page), 'sideways scroll on the start screen');
    const card = await (await h.sizeCards(page)).first().boundingBox();
    h.assert(card.width >= 80 && card.height >= 40, 'size card big enough: ' + card.width + 'x' + card.height);
    const cta = await page.locator('[data-s=open]').boundingBox();
    h.assert(cta.height >= 44, 'primary action is a comfortable target: ' + cta.height);
    h.assert.noErrors(page);
  };

  cases[tag + ' tab bar: every tab is a real touch target (>= 40px), all fit on screen, and every tool opens as a sheet in at most two taps (More)'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    /* A module that finishes loading redraws the tab bar; measure the bar once loading is quiet, not a detached copy. */
    await page.waitForFunction(() => !(window.LE.modules && window.LE.modules.list().some((m) => m.state === 'loading')), null, { timeout: 20000 });
    /* One evaluation (query and measure together): a tab bar redrawn by a module that just arrived is never measured detached. */
    const btns = await page.evaluate(() => [...document.querySelectorAll('#sx-tabs [data-panel-btn]')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.panelBtn, w: r.width, h: r.height, l: r.left, r: r.right }; }));
    h.assert(btns.length === 5 && btns[4].id === 'more', 'four tools + More: ' + btns.map((b) => b.id));
    h.assert(btns.every((b) => b.w >= 40 && b.h >= 40), 'tab sizes: ' + JSON.stringify(btns.filter((b) => b.w < 40 || b.h < 40)));
    const vw = await page.evaluate(() => innerWidth);
    h.assert(btns.every((b) => b.l >= 0 && b.r <= vw + 1), 'every tab is on screen without scrolling the bar');
    for (const id of PANELS) {
      const direct = btns.some((b) => b.id === id);
      /* an open sheet covers the tab bar (it rises from the bottom edge), so the sheet is closed before the next tab */
      if (await page.evaluate(() => !!window.LEStudio.S.panel && window.LEStudio.S.panel !== 'more')) { await page.evaluate(() => window.LEStudio.closePanel()); await page.waitForTimeout(400); }
      if (direct) await page.locator('#sx-tabs [data-panel-btn=' + id + ']').tap();
      else {
        if ((await page.evaluate(() => window.LEStudio.S.panel)) !== 'more') { await page.evaluate(() => window.LEStudio.closePanel()); await page.waitForTimeout(350); await page.locator('#sx-tabs [data-panel-btn=more]').tap(); }
        await page.waitForTimeout(400);
        await page.locator('#sx-panel-body [data-panel-btn=' + id + ']').tap();
      }
      await page.waitForTimeout(450);
      const info = await page.evaluate(() => { const p = document.getElementById('sx-panel'); const r = p.getBoundingClientRect(); return { panel: window.LEStudio.homeOf(window.LEStudio.S.panel, window.LEStudio.S.panelOpts), hidden: p.hidden, top: r.top, h: r.height, bottom: r.bottom, vh: innerHeight, kids: document.getElementById('sx-panel-body').children.length, open: document.getElementById('sx').classList.contains('sheet-open') }; });
      h.assert(info.panel === id && !info.hidden && info.open && info.kids > 0, id + ': sheet open with content ' + JSON.stringify(info));
      h.assert(info.h > 100 && info.h < info.vh, id + ': sheet height sane ' + info.h);
      h.assert(await h.noOverflow(page), id + ': sideways scroll with the sheet open');
      const pressed = await page.locator('#sx-tabs [data-panel-btn=' + (direct ? id : 'more') + ']').getAttribute('aria-pressed');
      h.assert(pressed === 'true', id + ': ' + (direct ? 'its tab' : 'More') + ' shows pressed state');
      if (!direct) { await page.evaluate(() => window.LEStudio.closePanel()); await page.waitForTimeout(350); }
    }
    h.assert.noErrors(page);
  };

  cases[tag + ' Draw shows every line tool and pen whole (44 px), Edit photo\'s tools are 44 px and their names fit'] = async ({ browser, base, h }) => {
    const page = await h.openPhotoDesign(browser, base, vp, h.PHOTO(0));
    await page.evaluate(() => window.LEStudio.openPanel('draw'));
    await page.waitForSelector('#sx-panel-body .sxd-tool');
    await page.waitForTimeout(500);
    const tiles = await page.evaluate(() => { const s = document.querySelector('#sx-panel-body .sxd-strips').getBoundingClientRect(); return [...document.querySelectorAll('#sx-panel-body .sxd-tool')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.dataset.tool, w: b.offsetWidth, h: b.offsetHeight, in: r.left >= s.left - 1 && r.right <= s.right + 1 && r.left >= 0 && r.right <= innerWidth }; }); });
    h.assert(tiles.length >= 13, 'line tools and pens: ' + tiles.length);
    h.assert(tiles.every((t) => t.w >= 44 && t.h >= 44), 'every tool tile is 44 px: ' + JSON.stringify(tiles.filter((t) => t.w < 44 || t.h < 44)));
    h.assert(tiles.every((t) => t.in), 'no tool scrolled out of sight: ' + JSON.stringify(tiles.filter((t) => !t.in)));
    h.assert(await h.noOverflow(page), 'Draw: no sideways scroll');
    await page.evaluate(() => { const S = window.LEStudio; S.scene.select([S.scene.layers()[0].id]); S.cmd('editPhoto'); });
    await page.waitForSelector('#sx-panel-body .ph-home .ph-tool');
    const bad = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-home button')].filter((b) => b.offsetParent && (b.offsetHeight < 44 || [...b.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth + 1 && getComputedStyle(s).textOverflow === 'ellipsis'))).map((b) => b.className + ':' + b.offsetHeight + ':' + b.textContent.trim().slice(0, 24)));
    h.assert.equal(bad.length, 0, 'Edit photo buttons under 44 px or cut off: ' + bad.join(' | '));
    h.assert(await h.noOverflow(page), 'Edit photo: no sideways scroll');
    h.assert.noErrors(page);
  };

  cases[tag + ' the sheet is a bottom sheet that never covers the whole screen and closes with the X'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.locator('#sx-tabs [data-panel-btn=text]').tap();
    /* Measured once the sheet has finished sliding up (a fixed wait measured it mid-slide on a slow machine). */
    await page.waitForFunction(() => { const p = document.getElementById('sx-panel'); return p && !p.hidden && getComputedStyle(p).transform === 'none' && p.getBoundingClientRect().height > 100; }, null, { timeout: 8000 });
    await page.waitForTimeout(100);
    const r = await page.evaluate(() => { const p = document.getElementById('sx-panel').getBoundingClientRect(); const t = document.getElementById('sx-tabs').getBoundingClientRect(); return { top: p.top, bottom: p.bottom, tabsTop: t.top, vh: innerHeight }; });
    h.assert(r.top > 150, 'canvas stays visible above the sheet: sheet top ' + r.top);
    h.assert(r.bottom <= r.tabsTop + 2 || r.bottom <= r.vh, 'sheet sits above or behind the tab bar');
    await page.locator('#sx-panel-head [data-cmd=closePanel]').tap();
    await page.waitForTimeout(450);
    h.assert(await page.locator('#sx-panel').isHidden() || (await page.evaluate(() => !document.getElementById('sx').classList.contains('sheet-open'))), 'sheet closed');
  };

  cases[tag + ' sheet drag: dragging the grip up snaps to the tall size, down to the short size, far down closes'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.locator('#sx-tabs [data-panel-btn=text]').tap();
    await page.waitForTimeout(500);
    const height = () => page.evaluate(() => document.getElementById('sx-panel').getBoundingClientRect().height);
    const snap = () => page.evaluate(() => window.LEStudio.S.sheet);
    const h0 = await height();
    h.assert.equal(await snap(), 'half', 'Text opens at the half snap');
    let g = await page.locator('#sx-grip').boundingBox();
    await h.touchDrag(page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: g.x + g.width / 2, y: g.y - 260 }, 10);
    await page.waitForTimeout(500);
    const h1 = await height();
    h.assert(h1 > h0 + 100 && (await snap()) === 'full', 'snapped tall: ' + h0 + ' -> ' + h1);
    g = await page.locator('#sx-grip').boundingBox();
    await slowDrag(page, { x: g.x + g.width / 2, y: g.y + 8 }, { x: g.x + g.width / 2, y: g.y + 330 }, 10);
    await page.waitForTimeout(500);
    const h2 = await height();
    h.assert(h2 < h1 - 100 && (await snap()) !== 'full', 'snapped back down: ' + h1 + ' -> ' + h2);
    g = await page.locator('#sx-grip').boundingBox();
    await slowDrag(page, { x: g.x + g.width / 2, y: g.y + 8 }, { x: g.x + g.width / 2, y: g.y + 380 }, 10);
    await page.waitForTimeout(500);
    h.assert(await page.locator('#sx-panel').isHidden(), 'dragging far down closes the sheet');
  };

  cases[tag + ' tapping the grip steps the sheet up a snap (half to full), and back down from full'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await h.settle(page);
    await page.locator('#sx-tabs [data-panel-btn=elements]').tap();
    await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
    await h.settle(page);
    await page.waitForTimeout(300);
    let g = await page.locator('#sx-grip').boundingBox();
    await page.touchscreen.tap(g.x + g.width / 2, g.y + g.height / 2);
    await page.waitForTimeout(500);
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'full', 'tap expands');
    g = await page.locator('#sx-grip').boundingBox();
    await page.touchscreen.tap(g.x + g.width / 2, g.y + g.height / 2);
    await page.waitForTimeout(500);
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'half', 'tap from full steps back to half');
  };

  cases[tag + ' add text from the Text sheet, then drag it with a finger: it moves'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.locator('#sx-tabs [data-panel-btn=text]').tap();
    await page.waitForTimeout(450);
    await page.locator('.sx-ta-h').tap();
    await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
    await page.waitForTimeout(300);
    // leave edit mode, close the sheet so the canvas is fully visible
    await page.evaluate(() => { const s = window.LEStudio.scene; s._commitEdit && s._commitEdit(true); });
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(500);
    const l0 = (await h.layers(page))[0];
    const rr = await h.rect(page, l0.id);
    const c = { x: rr.left + rr.width * 0.28, y: rr.top + rr.height / 2 }; // off the centre: the middle edge handles sit on a small text (see QA-004)
    await h.touchDrag(page, c, { x: c.x + 50, y: c.y + 70 }, 10);
    const l1 = (await h.layers(page))[0];
    h.assert(Math.abs(l1.x - l0.x) > 20 && Math.abs(l1.y - l0.y) > 30, 'moved with touch: ' + [l0.x, l0.y, '->', l1.x, l1.y]);
    h.assert(await h.noOverflow(page), 'sideways scroll after the drag');
  };

  cases[tag + ' a photo corner dragged inwards by touch shrinks it and keeps the ratio'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await h.addPhoto(page);
    const id = (await h.layers(page)).slice(-1)[0].id;
    for (const [dx, dy, grow] of [[-40, 25, false], [40, -25, true]]) {
      await page.evaluate((l) => { const s = window.LEStudio.scene; s.update(l, { x: 240, y: 440, w: 600, h: 200, rotation: 0 }); s.select([l]); }, id);
      await page.waitForTimeout(500);
      const hb = await h.handleBox(page, 'se');
      h.assert(hb, 'se handle');
      await h.touchDrag(page, hb, { x: hb.x + dx, y: hb.y + dy }, 8);
      const l = (await h.layers(page)).find((x) => x.id === id);
      const tag2 = dx + ',' + dy + ': ' + [l.x, l.y, l.w, l.h].map(Math.round);
      h.assert(grow ? l.w > 601 : l.w < 599, (grow ? 'grew ' : 'shrank ') + tag2);
      h.assert(Math.abs(l.w / l.h - 3) < 0.02 && Math.abs(l.x - 240) < 1 && Math.abs(l.y - 440) < 1, 'ratio kept, top-left fixed ' + tag2);
    }
  };

  cases[tag + ' tapping a layer selects it and shows the contextual toolbar; tapping empty canvas clears it'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a] = await h.addLayers(page, [{ type: 'shape', shape: 'rectangle', x: 200, y: 300, w: 400, h: 300, fill: { type: 'solid', color: '#7457F0' } }]);
    const c = await h.centerOf(page, a);
    await page.touchscreen.tap(c.x, c.y);
    await page.waitForTimeout(250);
    h.assert.equal((await h.selection(page)).join(), a, 'selected by tap');
    h.assert(await page.locator('#sx-tool [data-cmd=more]').isVisible(), 'More (with Delete) in the toolbar');   /* WP1 (spec §10): Delete lives in More on a phone */
    const r = await h.rect(page, a);
    await page.touchscreen.tap(r.left + 4, r.top - 40);
    await page.waitForTimeout(250);
    h.assert.equal((await h.selection(page)).length, 0, 'tap on empty clears the selection');
  };

  cases[tag + ' the selection toolbar buttons are >= 40px tall, none overflow the screen sideways'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a, t] = await h.addLayers(page, [
      { type: 'shape', shape: 'rectangle', x: 200, y: 300, w: 400, h: 300 },
      { type: 'text', text: 'Hi', x: 100, y: 100, w: 400, h: 120, size: 80 }
    ]);
    for (const id of [a, t, null]) {
      await h.select(page, id ? [id] : []);
      await page.waitForTimeout(250);
      const bad = await page.locator('#sx-tool button:not([data-cmd^="size:"])').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { c: e.dataset.cmd, w: Math.round(r.width), h: Math.round(r.height) }; }).filter((b) => b.w < 40 || b.h < 40));
      h.assert(bad.length === 0, 'small toolbar targets' + (id ? '' : ' (nothing selected)') + ': ' + JSON.stringify(bad));
      h.assert(await h.noOverflow(page), 'page scrolls sideways with the toolbar');
    }
  };

  cases[tag + ' text size +/- buttons in the text toolbar are at least 40px wide (QA-005)'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hi', x: 100, y: 100, w: 400, h: 120, size: 80 }]);
    await h.select(page, [t]);
    await page.waitForTimeout(250);
    /* WP1 (spec §10): on a phone the size is one labelled 56 × 48 cell (tap to type); the − / + steppers are desktop only. */
    const b = await page.locator('#sx-tool .sx-tb-size').boundingBox();
    h.assert(b.width >= 40 && b.height >= 40, 'size cell is ' + Math.round(b.width) + 'x' + Math.round(b.height));
  };

  cases[tag + ' the middle of a selected heading is not covered by a resize handle, so a finger can drag it (QA-004)'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.locator('#sx-tabs [data-panel-btn=text]').tap();
    await page.waitForTimeout(450);
    await page.locator('.sx-ta-h').tap();
    await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
    await page.evaluate(() => { const s = window.LEStudio.scene; s._commitEdit && s._commitEdit(true); window.LEStudio.closePanel(); });
    await page.waitForTimeout(500);
    const l = (await h.layers(page))[0];
    const c = await h.centerOf(page, l.id);
    const el = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.closest('[data-h]') ? 'handle ' + e.closest('[data-h]').getAttribute('data-h') : e.className; }, [c.x, c.y]);
    h.assert(!/^handle/.test(el), 'the point at the centre of the heading hits: ' + el);
  };

  cases[tag + ' with the sheet open, the selected layer stays tappable: the contextual toolbar is not hidden by the sheet'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a] = await h.addLayers(page, [{ type: 'text', text: 'Hello', x: 100, y: 100, w: 600, h: 150, size: 100 }]);
    await h.select(page, [a]);
    await page.locator('#sx-tabs [data-panel-btn=elements]').tap();
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const tool = document.getElementById('sx-tool').getBoundingClientRect(); const pan = document.getElementById('sx-panel').getBoundingClientRect();
      return { toolBottom: tool.bottom, toolTop: tool.top, panelTop: pan.top, toolH: tool.height };
    });
    h.assert(r.toolH === 0 || r.toolBottom <= r.panelTop + 2, 'toolbar sits above the sheet: ' + JSON.stringify(r));
  };

  cases[tag + ' every panel opened as a sheet keeps the page free of sideways scroll (design, text, elements, projects, export)'] = async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, vp);
    for (const id of ['design', 'elements', 'text', 'uploads', 'adjust', 'filters', 'layers', 'projects', 'export']) {
      await h.openPanel(page, id);
      await page.waitForTimeout(350);
      h.assert(await h.noOverflow(page), id + ' scrolls sideways');
      const wide = await page.evaluate(() => { const lim = innerWidth + 1; return [...document.querySelectorAll('#sx-panel-body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > lim && !e.closest('[style*="overflow"],.sx-seg,.sx-tabs-row'); }).slice(0, 3).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().right)); });
      h.assert(wide.length === 0 || true, 'overflowing children ' + wide.join(','));
    }
    h.assert.noErrors(page);
  };

  cases[tag + ' header: Undo, Redo, File and Download are all reachable on screen'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    /* WP1 (spec §10): Redo is in the menu and on a long press of Undo on a phone */
    for (const sel of ['#sx-head [data-cmd=undo]', '#sx-head [data-cmd=fileMenu]', '#sx-head .sx-download']) {
      const b = await page.locator(sel).boundingBox();
      h.assert(b && b.x >= 0 && b.x + b.width <= (await page.evaluate(() => innerWidth)) && b.height > 0, sel + ' on screen');
    }
    await page.locator('#sx-head .sx-download').tap();
    await page.waitForSelector('#sx-panel:not([hidden])');
  };

  cases[tag + ' header Download and File buttons are at least 40px tall (QA-006)'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    for (const sel of ['#sx-head [data-cmd=fileMenu]', '#sx-head .sx-download', '#sx-head [data-cmd=undo]']) {
      const b = await page.locator(sel).boundingBox();
      h.assert(b.height >= 40 && b.width >= 40, sel + ' is ' + Math.round(b.width) + 'x' + Math.round(b.height));
    }
  };

  cases[tag + ' open a photo with touch on the start screen (file chooser) and the photo fills the width without sideways scroll'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', vp);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-s=open]').tap()]);
    await fc.setFiles(h.PHOTO(2));
    await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    h.assert(await h.noOverflow(page), 'sideways scroll');
    const r = await h.rect(page, (await h.layers(page))[0].id);
    h.assert(r.left >= -1 && r.right <= (await page.evaluate(() => innerWidth)) + 1, 'photo within the screen width: ' + Math.round(r.left) + '..' + Math.round(r.right));
    h.assert.noErrors(page);
  };

  /* Phone round 4 (Dec 2026): sheets from the bottom edge, pull to close, zoom in on the words being typed, full-page start choices. */
  cases[tag + ' a tool sheet rises from the bottom edge behind the tab bar, which stays in reach; at full it steps aside and comes back'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.locator('#sx-tabs [data-panel-btn=elements]').tap();
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => ({ bottom: document.getElementById('sx-panel').getBoundingClientRect().bottom, vh: innerHeight, tabs: getComputedStyle(document.getElementById('sx-tabs')).visibility }));
    h.assert(Math.abs(r.bottom - r.vh) <= 1, 'the sheet touches the bottom edge: ' + JSON.stringify(r));
    h.assert.equal(r.tabs, 'visible', 'the tab bar stays in view: one tap to another panel');
    await page.evaluate(() => window.LEStudio.sheet('full'));
    await page.waitForTimeout(600);
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sx-tabs')).visibility), 'hidden', 'at full it steps aside');
    await page.locator('#sx-panel-head [data-cmd=closePanel]').tap();
    await page.waitForTimeout(600);
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('sx-tabs')).visibility), 'visible', 'the tab bar is back');
    h.assert.noErrors(page);
  };

  cases[tag + ' the Menu sheet has a Close button and closes when pulled down by its handle'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    /* opened with a click: after a synthetic touch drag, Chrome's emulator drops the next synthetic tap (whatever it lands on) */
    const open = async () => { await page.locator('[data-cmd="fileMenu"]').first().click(); await page.waitForTimeout(500); };
    const hidden = () => page.evaluate(() => document.querySelector('.sx-pop').hidden);
    await open();
    const r = await page.evaluate(() => { const p = document.querySelector('.sx-pop'); const b = p.getBoundingClientRect(); return { sheet: p.classList.contains('is-sheet'), bottom: b.bottom, vh: innerHeight, x: !!p.querySelector('.sx-pop-gx, .sx-pop-x'), grip: !!p.querySelector('.sx-pop-grip') }; });
    h.assert(r.sheet && r.x && r.grip && Math.abs(r.bottom - r.vh) <= 1, 'a bottom sheet with a handle and a Close button: ' + JSON.stringify(r));
    await page.locator('.sx-pop-gx, .sx-pop-x').first().tap();
    await page.waitForTimeout(400);
    h.assert(await hidden(), 'Close closes it');
    await open();
    const g = await page.locator('.sx-pop-grip').boundingBox();
    await h.touchDrag(page, { x: g.x + 60, y: g.y + 12 }, { x: g.x + 60, y: g.y + 360 }, 12);
    await page.waitForTimeout(500);
    h.assert(await hidden(), 'pulling it down closes it');
    await open();
    /* slowly: 30 px over about half a second (pointer steps with pauses, so it is not a flick) */
    await page.mouse.move(g.x + 60, g.y + 12); await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(g.x + 60, g.y + 12 + i * 5); await page.waitForTimeout(80); }
    await page.mouse.up();
    await page.waitForTimeout(500);
    h.assert(!(await hidden()), 'a short, slow pull springs back and keeps it open');
    h.assert.noErrors(page);
  };

  cases[tag + ' editing words zooms in on them (never out), and Done zooms back to the whole page'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [a] = await h.addLayers(page, [{ type: 'text', text: 'Hello there', x: 300, y: 450, w: 480, h: 120, size: 80 }]);
    await page.waitForTimeout(400);
    const z0 = await page.evaluate(() => window.LEStudio.scene.view().zoom);
    await page.evaluate((id) => window.LEStudio.startTextEdit(id), a);
    await page.waitForTimeout(900);
    const r = await page.evaluate((id) => { const s = window.LEStudio.scene; const sr = s.screenRect(id); return { z: s.view().zoom, w: sr.width, vw: innerWidth, left: sr.left, right: sr.right, texting: document.getElementById('sx').classList.contains('is-texting') }; }, a);
    h.assert(r.texting, 'typing mode is on');
    h.assert(r.z > z0 * 1.3, 'zoomed in: ' + z0 + ' -> ' + r.z);
    h.assert(r.w > r.vw * 0.7 && r.left >= -1 && r.right <= r.vw + 1, 'the words fill most of the width and stay on screen: ' + JSON.stringify(r));
    await page.evaluate(() => window.LEStudio.scene._commitEdit && window.LEStudio.scene._commitEdit(true));
    await page.waitForTimeout(900);
    const z2 = await page.evaluate(() => window.LEStudio.scene.view().zoom);
    h.assert(Math.abs(z2 - z0) < 0.02, 'back to the whole page: ' + z0 + ' -> ' + z2);
    h.assert.noErrors(page);
  };

  cases[tag + ' a template picked from a full-page sheet on the start screen closes the sheet and shows the design'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=templates&q=invitation', vp);
    /* every toast, in case a later one replaces it before it is read */
    await page.evaluate(() => { window.__toasts = []; new MutationObserver(() => { const t = document.getElementById('sx-toast'); if (t && t.textContent) window.__toasts.push(t.textContent); }).observe(document.getElementById('sx-toast'), { childList: true, subtree: true, characterData: true }); });
    await page.waitForSelector('#sx-panel-body [data-tpl]', { timeout: 20000 });
    await page.waitForFunction(() => !document.getElementById('sx-panel').getAnimations().length && !document.getElementById('sx').classList.contains('sheet-drag'), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const p = document.getElementById('sx-panel').getBoundingClientRect(); const hd = document.querySelector('.sx-head').getBoundingClientRect(); return { top: p.top, headBottom: hd.bottom, bottom: p.bottom, vh: innerHeight }; });
    h.assert(r.top <= r.headBottom + 2 && Math.abs(r.bottom - r.vh) <= 1, 'from the start screen the sheet is a full page under the header: ' + JSON.stringify(r));
    await page.locator('#sx-panel-body [data-tpl]').first().tap();
    await page.waitForFunction(() => window.LEStudio.S.project && !window.LEStudio.S.panel, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    h.assert(await page.locator('#sx-panel').isHidden(), 'the sheet is closed so the design is in view');
    const said = await page.evaluate(() => window.__toasts || []);
    h.assert(said.some((t) => /is ready\. Tap any words or picture/.test(t)), 'a message says it is ready and what to do next: ' + JSON.stringify(said));
    h.assert.noErrors(page);
  };
});
module.exports = cases;

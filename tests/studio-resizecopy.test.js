'use strict';
/* Copy to more sizes (le-studio-resizecopy.js): one editable page per size, adapted by the Resize engine, after the current
   page in one undo step. Entry points: the card on Design → Resize (with Choose sizes), Export → Every size's "Add these as
   pages to edit", the title menu and the app menu. */
const cases = {};
const CARD = '#sx-panel-body .rc-card';
const SIZES_KEY = 'le-studio-export-sizes';

/* An Instagram post with a title, a photo and a logo; the sizes chosen are `ids`. */
async function setup(h, browser, base, vp, ids, opts) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.evaluate(([k, list]) => { try { localStorage.setItem('le-studio-coach', 'done'); localStorage.setItem(k, JSON.stringify({ ids: list, custom: [] })); } catch (e) {} }, [SIZES_KEY, ids || ['ig-story', 'li-post']]);
  await page.waitForFunction(() => window.LEStudio.pages, null, { timeout: 15000 });
  if (!(opts && opts.bare)) {
    await h.addPhoto(page);
    await page.evaluate(() => {
      const c = window.LEStudio;
      const ph = c.scene.layers().filter((l) => l.type === 'image')[0];
      c.scene.update(ph.id, { x: 90, y: 300, w: 900, h: 600 });
      c.scene.add({ type: 'text', name: 'Title', text: 'Summer sale {{name}}', x: 90, y: 90, w: 900, h: 140, size: 96 });
      c.scene.add({ type: 'shape', name: 'Logo', shape: 'ellipse', x: 900, y: 920, w: 120, h: 120, fill: { type: 'solid', color: '#2f6bff' } });
      c.syncProject();
      c.pages.forget();
    });
  }
  await page.waitForTimeout(200);
  return page;
}
const pagesOf = (page) => page.evaluate(() => { const c = window.LEStudio; c.syncProject(); return c.S.project.pages.map((p) => ({ w: p.width, h: p.height, name: p.name || '', ids: (p.layers || []).map((l) => l.id), layers: (p.layers || []).map((l) => ({ type: l.type, name: l.name, text: l.text, x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h) })), carousel: !!p.carousel, print: p.print || null, id: p.id || null })); });
async function openResize(page) {
  await page.evaluate(() => window.LEStudio.openPanel('design', { tab: 'sizes' }));
  await page.waitForSelector(CARD, { timeout: 15000 });
  await page.waitForTimeout(150);
}

cases['the Resize card adds one editable page per size: right sizes, fresh ids, nothing off the page; one Undo removes them'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop');
  await openResize(page);
  h.assert.equal(await page.locator(CARD + ' .rc-item').count(), 2, 'two sizes in the strip');
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Add 2 pages', 'button says how many');
  await page.waitForFunction((s) => document.querySelectorAll(s + ' .rc-pv canvas').length === 2, CARD, { timeout: 10000 });
  const pv = await page.evaluate((s) => [...document.querySelectorAll(s + ' .rc-pv canvas')].map((c) => Math.max(c.width, c.height)), CARD);
  h.assert(pv.every((n) => n >= 150 && n <= 161), 'live previews at 160 px: ' + pv);
  const before = await pagesOf(page);
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 3, null, { timeout: 8000 });
  const ps = await pagesOf(page);
  h.assert.equal(ps.map((p) => p.w + 'x' + p.h).join(','), '1080x1080,1080x1920,1200x1200', 'sizes in order');
  h.assert.equal(ps[1].name, 'Story / Reel · 1080 × 1920', 'page named after the size');
  h.assert.equal(ps[2].name, 'LinkedIn post · 1200 × 1200', 'second name');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.activePage), 1, 'the first new page is open');
  h.assert(!(await page.locator('#sx-panel').isVisible().catch(() => false)) || !(await page.evaluate(() => window.LEStudio.S.panel)), 'the panel closed to show the pages');
  const all = ps.reduce((a, p) => a.concat(p.ids), []);
  h.assert.equal(new Set(all).size, all.length, 'every layer id is unique across the design');
  h.assert.equal(ps[1].layers.length, before[0].layers.length, 'every layer copied');
  h.assert(ps[1].layers.some((l) => l.text === 'Summer sale {{name}}'), 'template field kept');
  h.assert(ps.every((p) => !p.carousel), 'no carousel');
  await page.evaluate(() => window.LE.modules.need('design'));
  const off = await page.evaluate(() => window.LE.design.lint(window.LEStudio.S.project).filter((w) => w.code === 'off-page' && /^\/pages\/[12]\//.test(w.path)));
  h.assert.equal(off.length, 0, 'no layer off the new pages: ' + JSON.stringify(off));
  /* one Undo, from the keyboard */
  await page.mouse.click(5, 450);
  await h.key(page, 'z', { ctrl: true });
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 1, null, { timeout: 5000 });
  const back = await pagesOf(page);
  h.assert.equal(JSON.stringify(back[0].layers), JSON.stringify(before[0].layers), 'the page is as it was');
  await h.key(page, 'z', { ctrl: true, shift: true });
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 3, null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['Export → Every size: "Add these as pages to edit" makes the same pages, with the adjustments made there'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop');
  await openResize(page);
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 3, null, { timeout: 8000 });
  const viaCard = (await pagesOf(page)).slice(1).map((p) => ({ w: p.w, h: p.h, name: p.name, layers: p.layers }));
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 1, null, { timeout: 5000 });
  await page.evaluate(() => window.LEStudio.openPanel('export', { tab: 'sizes' }));
  const btn = '#sx-panel-body [data-act="as-pages"]';
  await page.waitForSelector(btn, { timeout: 15000 });
  h.assert((await page.locator(btn).textContent()).includes('Add these as pages to edit'), 'the button says what it does');
  await page.click(btn);
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 3, null, { timeout: 8000 });
  const viaExport = (await pagesOf(page)).slice(1).map((p) => ({ w: p.w, h: p.h, name: p.name, layers: p.layers }));
  h.assert.equal(JSON.stringify(viaExport), JSON.stringify(viaCard), 'the same pages as the Resize card');
  h.assert.equal(JSON.stringify(await page.evaluate(() => window.LEStudio.pages.state().undo)), JSON.stringify(['Copy to 2 sizes']), 'one undo step');
  h.assert.noErrors(page);
};

cases['Choose sizes: grouped chips, shared with Export, custom size; the count follows; adding from the sheet'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', ['ig-story'], { bare: true });
  await openResize(page);
  await page.click(CARD + ' .rc-choose');
  await page.waitForSelector('.rc-modal .rc-chip');
  const groups = await page.locator('.rc-modal .rc-group h4').allTextContents();
  h.assert(['Social', 'Print', 'Screen'].every((g) => groups.includes(g)), 'grouped by platform: ' + groups);
  h.assert.equal(await page.locator('.rc-modal .rc-chip[aria-pressed="true"]').count(), 1, 'the remembered size is on');
  await page.click('.rc-modal .rc-chip[data-size="yt-thumb"]');
  h.assert.equal((await page.locator('.rc-modal .rc-sheet-go').textContent()).trim(), 'Add 2 pages', 'count follows');
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Add 2 pages', 'the card behind follows too');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).ids, SIZES_KEY);
  h.assert.equal(saved.join(), 'ig-story,yt-thumb', 'saved for next time (and for Export)');
  /* the current size is marked and skipped */
  await page.click('.rc-modal .rc-chip[data-size="ig-post"]');
  h.assert((await page.locator('.rc-modal .rc-chip[data-size="ig-post"]').textContent()).includes('this page'), 'this page is marked');
  h.assert.equal((await page.locator('.rc-modal .rc-sheet-go').textContent()).trim(), 'Add 2 pages', 'same size not counted');
  h.assert((await page.locator('.rc-modal .rc-foot-note').textContent()).includes('skipped'), 'and said');
  /* a custom size */
  const ins = page.locator('.rc-modal .rc-custom input');
  await ins.nth(0).fill('800'); await ins.nth(1).fill('600');
  await page.click('.rc-modal .rc-custom button[type=submit]');
  h.assert.equal(await page.locator('.rc-modal .rc-chip[data-size="custom-800x600"][aria-pressed="true"]').count(), 1, 'custom size added and on');
  h.assert.equal((await page.locator('.rc-modal .rc-sheet-go').textContent()).trim(), 'Add 3 pages', 'counted');
  /* Export sees the same choice */
  await page.click('.rc-modal .rc-sheet-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 4, null, { timeout: 8000 });
  const ps = await pagesOf(page);
  h.assert.equal(ps.map((p) => p.w + 'x' + p.h).join(','), '1080x1080,1080x1920,1280x720,800x600', 'pages from the sheet (same size skipped)');
  h.assert.equal(ps[3].name, 'Custom 800 × 600', 'custom name');
  await page.evaluate(() => window.LEStudio.openPanel('export', { tab: 'sizes' }));
  await page.waitForSelector('#sx-panel-body .sxe-size-chip');
  const on = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxe-size-chip[aria-pressed="true"] small')].map((s) => s.textContent));
  h.assert.equal(on.join(','), '1080×1080,1080×1920,1280×720,800×600', 'Export → Every size shows the same sizes: ' + on);
  h.assert.noErrors(page);
};

cases['edge cases: a multi-page design copies the current page and says so; the page cap; print meta; size preview'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', ['ig-story', 'a4'], { bare: true });
  await page.evaluate(() => {
    const c = window.LEStudio;
    c.scene.add({ type: 'text', text: 'P1', x: 100, y: 100, w: 500, h: 120, size: 80 });
    c.pages.add();
    c.scene.add({ type: 'text', text: 'P2', x: 100, y: 100, w: 500, h: 120, size: 80 });
    c.scene._doc.print = { w: 210, h: 297, dpi: 300 };
    c.syncProject();
    c.pages.forget();
  });
  await openResize(page);
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Add 2 pages from page 2', 'the button says which page');
  h.assert((await page.locator(CARD + ' .rc-status').textContent()).includes('page 2 only'), 'and the status line');
  /* a size preview on the canvas is put away first, and the copies come from the page, not the preview */
  await page.evaluate(() => window.LEStudio.size.preview(1600, 900, 'X post'));
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 4, null, { timeout: 8000 });
  const ps = await pagesOf(page);
  h.assert.equal(ps.map((p) => p.w + 'x' + p.h).join(','), '1080x1080,1080x1080,1080x1920,2480x3508', 'after page 2: ' + ps.map((p) => p.w + 'x' + p.h));
  h.assert.equal(ps[1].layers.map((l) => l.text).join(), 'P2', 'page 2 untouched');
  h.assert(ps[2].layers.some((l) => l.text === 'P2') && ps[3].layers.some((l) => l.text === 'P2'), 'copies of page 2');
  h.assert.equal(ps[2].print, null, 'print meta dropped where the paper shape no longer fits');
  h.assert(ps[3].print && ps[3].print.w === 210, 'kept where it fits (A4)');
  h.assert(!(await page.evaluate(() => window.LEStudio.S.preview)), 'no preview left');
  /* the cap */
  await page.evaluate(() => { const c = window.LEStudio; const p = c.S.project; while (p.pages.length < 39) p.pages.push(window.LE.project.blankPage(1080, 1080)); c.pages.refresh(); });
  const n0 = await page.evaluate(() => window.LEStudio.S.project.pages.length);
  const r = await page.evaluate(() => window.LEStudioResizeCopy.add(window.LEStudio, window.LEStudio.SIZES.filter((z) => z.id === 'yt-thumb' || z.id === 'pin')));
  h.assert.equal(r, null, 'refused');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.pages.length), n0, 'nothing added');
  h.assert(/up to 40 pages/.test(await page.locator('#sx-toast, .sx-toast').first().textContent()), 'said in plain words');
  h.assert.noErrors(page);
};

cases['title menu and app menu open the card; keyboard and screen-reader names'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', null, { bare: true });
  await page.click('[data-cmd="titleMenu"]');
  await page.click('.sx-pop [data-cmd="resizeCopy"]');
  await page.waitForSelector(CARD, { timeout: 15000 });
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'rc-title', null, { timeout: 3000 });
  h.assert.equal(await page.locator(CARD + ' .rc-strip').getAttribute('aria-label'), 'Sizes to add', 'the strip is named');
  const names = await page.locator(CARD + ' .rc-item').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
  h.assert(names.length === 2 && /by/.test(names[0]), 'each size is named: ' + names);
  /* Tab reaches Choose sizes, Enter opens the dialog, Esc closes it */
  await page.focus(CARD + ' .rc-choose');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.rc-modal .rc-chip');
  await page.waitForFunction(() => document.querySelector('.sx-modal').contains(document.activeElement), null, { timeout: 2000 });
  h.assert.equal(await page.locator('.rc-modal .rc-chip').first().getAttribute('aria-pressed') !== null, true, 'chips are toggle buttons');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.sx-modal').hidden, null, { timeout: 2000 });
  await page.evaluate(() => window.LEStudio.closePanel());
  /* the app menu has the card */
  await page.click('#sx-head .sx-file-btn');
  await page.waitForSelector('.sx-mm');
  await page.click('.sx-mm-tabs [data-mm-tab="edit"]');
  const card = page.locator('.sx-mm-card[data-cmd="resizeCopy"]');
  h.assert.equal(await card.count(), 1, 'app menu card');
  await card.click();
  await page.waitForSelector(CARD, { timeout: 15000 });
  h.assert.noErrors(page);
};

for (const vp of ['phone', 'small']) {
  cases['phone ' + vp + ': the card and the sheet fit, 44 px targets, the sheet scrolls up and down'] = async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, vp, ['ig-post', 'ig-portrait', 'ig-story', 'fb-post', 'x-post', 'li-post'], { bare: true });
    await openResize(page);
    const r = await page.evaluate((s) => {
      const c = document.querySelector(s);
      const t = [...c.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.className + ' ' + b.offsetHeight).filter((x) => +x.split(' ').pop() < 44);
      const pb = document.getElementById('sx-panel-body'), st = c.querySelector('.rc-strip');
      /* (the section link's -6 px optical margin is the panel kit's; what counts is that nothing makes the panel scroll sideways) */
      return { over: pb.scrollWidth - pb.clientWidth, right: Math.round(c.getBoundingClientRect().right), vw: innerWidth, small: t, stripRight: Math.round(st.getBoundingClientRect().right), stripWraps: st.scrollWidth <= st.clientWidth + 1 && getComputedStyle(st).display === 'grid' };
    }, CARD);
    h.assert(r.over <= 1 && r.right <= r.vw && r.stripRight <= r.right && r.stripWraps, 'the card fits: ' + JSON.stringify(r));
    h.assert.equal(r.small.length, 0, 'targets of 44 px: ' + r.small);
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    await page.click(CARD + ' .rc-choose');
    await page.waitForSelector('.rc-modal .rc-chip');
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const card = document.querySelector('.rc-modal');
      const chips = [...card.querySelectorAll('.rc-chip')];
      const foot = card.querySelector('.sx-modal-foot');
      return { sx: card.scrollWidth - card.clientWidth, scrolls: card.scrollHeight > card.clientHeight && getComputedStyle(card).overflowY !== 'hidden', min: Math.min.apply(null, chips.map((b) => b.offsetHeight)), w: Math.round(card.getBoundingClientRect().width), vw: innerWidth, footIn: foot.getBoundingClientRect().bottom <= innerHeight + 1, footBtn: Math.min.apply(null, [...foot.querySelectorAll('button')].map((b) => b.offsetHeight)) };
    });
    h.assert(m.sx <= 1 && m.w <= m.vw, 'the sheet has no sideways scroll ' + JSON.stringify(m));
    h.assert(m.scrolls, 'the sheet scrolls up and down ' + JSON.stringify(m));
    h.assert(m.min >= 44 && m.footBtn >= 44, 'chips and footer buttons of 44 px ' + JSON.stringify(m));
    h.assert(m.footIn, 'the footer stays in view');
    h.assert(await h.noOverflow(page), 'no sideways scroll with the sheet');
    await page.click('.rc-modal .rc-sheet-go');
    await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 6, null, { timeout: 8000 });
    h.assert(await h.noOverflow(page), 'no sideways scroll after');
    h.assert.noErrors(page);
  };
}

/* Every theme: light and dark in the default skin and in three skins with their own character. */
for (const [mode, skin] of [['light', ''], ['dark', ''], ['light', 'graphite'], ['dark', 'lumen'], ['light', 'contrast']]) {
  cases['theme ' + mode + (skin ? ' ' + skin : '') + ': the sheet\'s primary button and the chips read well'] = async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', null, { bare: true });
    await page.evaluate(([m, s]) => { document.documentElement.setAttribute('data-theme', m); if (s) document.documentElement.setAttribute('data-skin', s); }, [mode, skin]);
    await openResize(page);
    await page.click(CARD + ' .rc-choose');
    await page.waitForSelector('.rc-modal .rc-chip[aria-pressed="true"]');
    await page.waitForTimeout(300);
    const go = await h.inkContrast(page, '.rc-modal .rc-sheet-go');
    h.assert(go.length && go.every((x) => x.ratio >= 4.5), 'primary text contrast ' + JSON.stringify(go));
    const chip = await h.inkContrast(page, '.rc-modal .rc-chip[aria-pressed="true"] b');
    h.assert(chip.length && chip.every((x) => x.ratio >= 4.5), 'selected chip text ' + JSON.stringify(chip));
    const plain = await h.inkContrast(page, '.rc-modal .rc-chip[aria-pressed="false"] b');
    h.assert(plain.every((x) => x.ratio >= 4.5), 'chip text ' + JSON.stringify(plain.slice(0, 3)));
    await page.keyboard.press('Escape');
    const card = await h.inkContrast(page, CARD + ' .rc-item b, ' + CARD + ' .rc-go span');
    h.assert(card.length && card.every((x) => x.ratio >= 4.5), 'card text ' + JSON.stringify(card.filter((x) => x.ratio < 4.5)));
    h.assert.noErrors(page);
  };
}

cases['a photo design: the photo is reframed to fill each new page and stays the photo Resize works on, on every page'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop');
  await page.evaluate((k) => { localStorage.setItem(k, JSON.stringify({ ids: ['ig-story', 'yt-thumb'], custom: [] })); }, SIZES_KEY);
  await page.waitForFunction(() => window.LEStudio.pages && window.LEStudio.baseLayer(), null, { timeout: 15000 });
  const baseId = await page.evaluate(() => window.LEStudio.baseLayer().id);
  await page.evaluate(() => window.LEStudio.cmd('resizeCopy'));
  await page.waitForSelector(CARD, { timeout: 15000 });
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 3, null, { timeout: 8000 });
  const r = await page.evaluate((id) => {
    const c = window.LEStudio; c.syncProject();
    return c.S.project.pages.map((p) => { const l = p.layers.filter((x) => x.id === id)[0]; return l ? { W: p.width, H: p.height, x: l.x, y: l.y, w: l.w, h: l.h } : null; });
  }, baseId);
  h.assert(r.every(Boolean), 'the photo keeps its id on every page ' + JSON.stringify(r));
  h.assert(r.slice(1).every((q) => q.x <= 0.5 && q.y <= 0.5 && q.x + q.w >= q.W - 0.5 && q.y + q.h >= q.H - 0.5), 'Fill: the photo covers each new page ' + JSON.stringify(r));
  h.assert(await page.evaluate(() => !!window.LEStudio.baseLayer()), 'on a new page it is still the photo');
  await page.evaluate(() => window.LEStudio.switchPage(0));
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => !!window.LEStudio.baseLayer()), 'and on the first page, after visiting the copies');
  const ids = await page.evaluate(() => window.LEStudio.S.project.pages.map((p) => p.layers.map((l) => l.id)));
  h.assert(ids[1].every((id) => id === baseId || ids[0].indexOf(id) < 0), 'other layers get fresh ids');
  h.assert.noErrors(page);
};

/* ---------- Selectable sizes, Resize this page, images on every copy ---------- */
const ticked = (page) => page.$$eval(CARD + ' .rc-item:not(.is-same)', (l) => l.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-size')));

cases['the sizes are tick boxes in a wrapping grid: Add N pages adds only the ticked ones; Select all and None'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', ['ig-story', 'li-post', 'x-post', 'yt-thumb']);
  await openResize(page);
  const grid = await page.$eval(CARD + ' .rc-strip', (st) => ({ display: getComputedStyle(st).display, sideways: st.scrollWidth > st.clientWidth + 1, rows: new Set([...st.querySelectorAll('.rc-item')].map((b) => Math.round(b.getBoundingClientRect().top))).size }));
  h.assert(grid.display === 'grid' && !grid.sideways && grid.rows >= 2, 'a wrapping grid, not a sideways strip ' + JSON.stringify(grid));
  h.assert.equal((await ticked(page)).length, 4, 'all ticked at first');
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Add 4 pages', 'four to add');
  await page.click(CARD + ' .rc-item[data-size="li-post"]');
  await page.click(CARD + ' .rc-item[data-size="x-post"]');
  h.assert.equal(JSON.stringify(await ticked(page)), JSON.stringify(['ig-story', 'yt-thumb']), 'two unticked');
  h.assert.equal(await page.getAttribute(CARD + ' .rc-item[data-size="li-post"]', 'aria-pressed'), 'false', 'unticked is said to screen readers');
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Add 2 pages', 'the button follows the ticks');
  await page.click(CARD + ' .rc-nothing');
  h.assert.equal((await ticked(page)).length, 0, 'None unticks all');
  h.assert(await page.locator(CARD + ' .rc-go').isDisabled(), 'nothing to add');
  h.assert((await page.locator(CARD + ' .rc-status').textContent()).includes('Tick at least one'), 'and it says why');
  await page.click(CARD + ' .rc-all');
  h.assert.equal((await ticked(page)).length, 4, 'Select all ticks all');
  await page.click(CARD + ' .rc-item[data-size="li-post"]');
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 4, null, { timeout: 8000 });
  const sizes = (await pagesOf(page)).slice(1).map((p) => p.w + 'x' + p.h).sort();
  const want = await page.evaluate(() => ['ig-story', 'x-post', 'yt-thumb'].map((id) => { const z = window.LEStudio.SIZES.filter((s) => s.id === id)[0]; return z.w + 'x' + z.h; }).sort());
  h.assert.equal(JSON.stringify(sizes), JSON.stringify(want), 'only the ticked sizes became pages: ' + sizes);
  h.assert.noErrors(page);
};

cases['Resize this page: replaces the open page in place at the picked size, one Undo takes it back'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', ['ig-story', 'li-post']);
  await openResize(page);
  const modes = await page.$$eval(CARD + ' .rc-mode [role=radio]', (l) => l.map((b) => b.textContent.trim() + ':' + b.getAttribute('aria-checked')));
  h.assert.equal(JSON.stringify(modes), JSON.stringify(['Copy to new pages:true', 'Resize this page:false']), 'both options are on offer');
  const before = await pagesOf(page);
  await page.click(CARD + ' .rc-mode [data-mode="replace"]');
  h.assert.equal((await ticked(page)).length, 1, 'one size at a time');
  await page.click(CARD + ' .rc-item[data-size="li-post"]');
  h.assert.equal(JSON.stringify(await ticked(page)), JSON.stringify(['li-post']), 'the picked size');
  const li = await page.evaluate(() => { const z = window.LEStudio.SIZES.filter((s) => s.id === 'li-post')[0]; return { w: z.w, h: z.h }; });
  h.assert.equal((await page.locator(CARD + ' .rc-go').textContent()).trim(), 'Resize this page to ' + li.w + ' × ' + li.h, 'the button names the size');
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction((w) => window.LEStudio.doc().width === w, li.w, { timeout: 8000 });
  const after = await pagesOf(page);
  h.assert.equal(after.length, 1, 'no page added: this page was replaced');
  h.assert.equal(after[0].w + 'x' + after[0].h, li.w + 'x' + li.h, 'at the picked size');
  h.assert.equal(JSON.stringify(after[0].layers.map((l) => l.type)), JSON.stringify(before[0].layers.map((l) => l.type)), 'every layer kept, the photo too');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForFunction(() => window.LEStudio.doc().width === 1080 && window.LEStudio.doc().height === 1080, null, { timeout: 5000 });
  h.assert.equal((await pagesOf(page)).length, 1, 'one Undo, back as it was');
  h.assert.noErrors(page);
};

/* Draws every page of the design off screen and counts the colours inside each image layer's box. */
const photoInk = (page) => page.evaluate(async () => {
  const c = window.LEStudio; c.syncProject();
  const out = [];
  for (const pg of c.S.project.pages) {
    const k = 0.25;
    const cv = await c.hiddenRender(pg, k);
    const x = cv.getContext('2d');
    const imgs = pg.layers.filter((l) => l.type === 'image');
    out.push({ size: pg.width + 'x' + pg.height, images: imgs.length, inked: imgs.map((l) => {
      const x0 = Math.max(0, Math.round(l.x * k)), y0 = Math.max(0, Math.round(l.y * k));
      const w = Math.max(1, Math.min(cv.width - x0, Math.round(l.w * k))), hh = Math.max(1, Math.min(cv.height - y0, Math.round(l.h * k)));
      const d = x.getImageData(x0, y0, w, hh).data, seen = new Set();
      for (let i = 0; i < d.length; i += 16) seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
      return seen.size;
    }) });
  }
  return out;
});

cases['splitting into several pages keeps every photo: an added photo, after a reload, and a photo design on a phone'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', ['ig-story', 'li-post', 'x-post']);
  await openResize(page);
  await page.click(CARD + ' .rc-go');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 4, null, { timeout: 8000 });
  let ink = await photoInk(page);
  h.assert(ink.every((p) => p.images === 1 && p.inked[0] > 12), 'each page draws its photo ' + JSON.stringify(ink));
  await page.evaluate(() => window.LEStudio.saveNow());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.S.project.pages.length === 4, null, { timeout: 15000 });
  ink = await photoInk(page);
  h.assert(ink.every((p) => p.images === 1 && p.inked[0] > 12), 'still there after a reload ' + JSON.stringify(ink));
  h.assert.noErrors(page);
  const p2 = await h.openPhotoDesign(browser, base, 'phone');
  await p2.evaluate((k) => { localStorage.setItem(k, JSON.stringify({ ids: ['ig-story', 'yt-thumb', 'ig-post'], custom: [] })); }, SIZES_KEY);
  await p2.waitForFunction(() => window.LEStudio.pages, null, { timeout: 15000 });
  await p2.evaluate(() => window.LEStudio.cmd('resizeCopy'));
  await p2.waitForSelector(CARD, { timeout: 15000 });
  await p2.evaluate((s) => document.querySelector(s + ' .rc-go').click(), CARD);
  await p2.waitForFunction(() => window.LEStudio.S.project.pages.length === 4, null, { timeout: 8000 });
  ink = await photoInk(p2);
  h.assert(ink.every((p) => p.images === 1 && p.inked[0] > 12), 'the photo fills every page ' + JSON.stringify(ink));
  h.assert.noErrors(p2);
};

module.exports = cases;

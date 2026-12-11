'use strict';
/* WP3, the "add" panels on the panel kit (docs/research/UI-REDESIGN-SPEC-2026-11.md §7): Templates, Text, Photos and the icon
   and holiday surfaces of Elements. Each opens on something visual; each uses the kit's sticky region, search, chips, tabs, tiles
   and drill-in pages; nothing is a blank picture; the sticky bottom edge has no tile above it (the "13.png" regression); dark
   themes draw icons in the theme's ink on a quiet tile, never on light paper. */
const cases = {};

/* A new Instagram post made the way a person makes one (start screen, size card): the Templates panel opens filtered to it. */
async function freshInstagram(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const cards = await h.sizeCards(page);
  await cards.filter({ hasText: 'Instagram post' }).first().click();
  await page.waitForFunction(() => document.getElementById('sx-start').hidden);
  return page;
}
async function studio(h, browser, base, vp, theme) {
  const page = theme ? await h.openTheme(browser, base, '/studio/', vp || 'desktop', theme, {}) : await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  if (theme) {
    page.setDefaultTimeout(15000);
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Instagram post'));
  }
  await page.clock.setFixedTime(new Date('2026-07-10T10:00:00'));   /* no holiday shelf unless a case wants it */
  return page;
}
/* Pictures that are meant to be showing: every <img> with a source that is on screen has pixels; every canvas has ink. */
const blanks = (page, root) => page.evaluate((sel) => {
  const box = document.querySelector(sel).getBoundingClientRect();
  const seen = (n) => { const r = n.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right; };
  const bad = [];
  document.querySelectorAll(sel + ' img[src]').forEach((i) => { if (seen(i) && !(i.complete && i.naturalWidth > 0)) bad.push('img ' + (i.getAttribute('src') || '').slice(-40)); });
  document.querySelectorAll(sel + ' canvas').forEach((cv) => {
    if (!seen(cv) || !cv.width) return;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 0 && (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235)) ink++;
    if (!ink) bad.push('canvas');
  });
  return bad;
}, root);
/* The sticky region is solid at its bottom edge: whatever is painted on that line, and just above it, belongs to the region. */
const stickyEdge = (page) => page.evaluate(() => {
  const body = document.getElementById('sx-panel-body');
  const top = body.querySelector(':scope > .pk-sticky, :scope > .pk-page.is-top > .pk-sticky');
  if (!top) return { none: true };
  const r = top.getBoundingClientRect();
  const out = { stuck: Math.abs(r.top - body.getBoundingClientRect().top) < 3, bad: [] };
  [0.2, 0.5, 0.8].forEach((f) => {
    [-1, -3, -6].forEach((dy) => {
      const n = document.elementFromPoint(r.left + r.width * f, r.bottom + dy);
      if (n && !top.contains(n)) out.bad.push((n.className || n.tagName) + ' @' + f + ',' + dy);
    });
  });
  return out;
});
const noWide = (page) => page.evaluate(() => {
  const lim = innerWidth + 1;
  /* On phones the search and the chips share one line that scrolls (studio-shell.css): what sits in such a line may be past the edge, the line itself may not. */
  const body = document.querySelector('#sx-panel-body');
  const inLine = (e) => { for (let p = e.parentElement; p && p !== body; p = p.parentElement) if (/^(auto|scroll)$/.test(getComputedStyle(p).overflowX)) return true; return false; };
  return [...document.querySelectorAll('#sx-panel-body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > lim && !e.closest('.pk-chips,.pk-seg,[style*="overflow"]') && !inLine(e); }).slice(0, 3).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().right));
});

cases['Elements opens on tiles, no tabs; a tile drills in with Back and its own search; search groups by kind'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
  h.assert(await page.locator('#sx-panel-body .el-cat').count() >= 8, 'at least 8 category tiles');
  h.assert.equal(await page.locator('#sx-panel-body [role=tab]').count(), 0, 'no tabs on the root');
  await page.locator('.el-cat[data-cat="icons"]').click();
  await page.waitForSelector('#sx-panel-head .pk-back', { timeout: 15000 });
  h.assert(await page.isVisible('#sx-panel-head .pk-back'), 'Back is shown');
  h.assert(/icons/i.test(await page.getAttribute('#sx-panel-body > .pk-page.is-top .el-head input[type=search]', 'placeholder')), 'search is scoped to icons');
  h.assert(!/withicons/i.test(await page.locator('#sx-panel-body').innerText()), 'the word "withicons" is nowhere in the Icons page');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .el-cat');
  await page.fill('#sx-panel-body .el-head input[type=search]', 'star');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .el-group:not([hidden]) .el-item').length > 2, null, { timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('.el-group.is-loading'), null, { timeout: 25000 });
  h.assert(await page.locator('#sx-panel-body .el-group:not([hidden])').count() >= 2, 'star finds more than one kind of element');
  h.assert.noErrors(page);
};

cases['Templates: a new Instagram post opens the gallery with the Instagram size chip selected and only that size'] = async ({ browser, base, h }) => {
  const page = await freshInstagram(h, browser, base);
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
  h.assert.equal((await page.textContent('#sx-panel-body .pk-seg [aria-selected="true"]')).trim(), 'Templates', 'the Templates tab');
  h.assert.equal(await page.getAttribute('#sx-panel-body .tpg-size', 'aria-pressed'), 'true', 'the size chip is on');
  h.assert(/Instagram post/.test(await page.textContent('#sx-panel-body .tpg-size')), 'it names the size');
  const r = await page.evaluate(async () => {
    const ix = await LE.templates.index();
    const ids = [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => c.getAttribute('data-tpl'));
    return { ids: ids.length, sizes: [...new Set(ids.map((id) => ix.templates.find((t) => t.id === id).size))], blank: !!document.querySelector('#sx-panel-body .tpg-blank') };
  });
  h.assert(r.ids >= 4 && r.sizes.length === 1 && r.sizes[0] === 'ig-post', 'only Instagram posts: ' + JSON.stringify(r));
  h.assert(r.blank, 'a blank page of this size leads');
  /* The × shows every size again; the size picker is a page that slides in and picks one. */
  await page.click('#sx-panel-body .tpg-size');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .tpg-sec').length > 3);
  h.assert.equal(await page.getAttribute('#sx-panel-body .tpg-size', 'aria-pressed'), 'false', 'all sizes');
  await page.click('#sx-panel-body .tpg-size');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top');
  h.assert(await page.isVisible('#sx-panel-head .pk-back'), 'the picker page has Back');
  await page.locator('#sx-panel-body .pk-page .pk-row-main', { hasText: 'Story' }).first().click();
  await page.waitForFunction(() => /Story/.test((document.querySelector('#sx-panel-body .tpg-size') || {}).textContent || ''));
  h.assert.noErrors(page, [/404/]);
};

cases['Templates, Text and Photos: sticky region has a solid bottom edge, nothing above it, and no blank pictures after 1.5 s'] = async ({ browser, base, h }) => {
  const page = await freshInstagram(h, browser, base);
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
  await page.waitForTimeout(1500);
  h.assert.equal((await blanks(page, '#sx-panel-body')).length, 0, 'templates: ' + (await blanks(page, '#sx-panel-body')).join(', '));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 420; });
  await page.waitForTimeout(300);
  let e = await stickyEdge(page);
  h.assert(e.stuck && e.bad.length === 0, 'templates edge: ' + JSON.stringify(e));
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-panel-body .tl-card canvas', { timeout: 25000 });
  await page.waitForTimeout(1800);
  h.assert.equal((await blanks(page, '#sx-panel-body')).length, 0, 'text: ' + (await blanks(page, '#sx-panel-body')).join(', '));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 500; });
  await page.waitForTimeout(300);
  e = await stickyEdge(page);
  h.assert(e.stuck && e.bad.length === 0, 'text edge: ' + JSON.stringify(e));
  await h.openPanel(page, 'uploads');
  await page.waitForSelector('#sx-panel-body .ph-results .ph-cell img', { timeout: 25000 });
  await page.waitForTimeout(1800);
  h.assert.equal((await blanks(page, '#sx-panel-body')).length, 0, 'photos: ' + (await blanks(page, '#sx-panel-body')).join(', '));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 600; });
  await page.waitForTimeout(300);
  e = await stickyEdge(page);
  h.assert(e.stuck && e.bad.length === 0, 'photos edge: ' + JSON.stringify(e));
  h.assert.noErrors(page, [/404/]);
};

cases['Text: three Add buttons, a Fonts row, one sticky search with mood chips, 2-column layouts; a layout with text selected restyles it and offers Undo'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-panel-body .tl-card canvas', { timeout: 25000 });
  const r = await page.evaluate(() => {
    const b = document.getElementById('sx-panel-body');
    const add = b.querySelector('.sx-text-add'), fonts = b.querySelector('.sx-fonts-row'), st = b.querySelector(':scope > .pk-sticky');
    const cards = [...b.querySelectorAll('.tl-browse > .tl-grid .tl-card')].slice(0, 4).map((c) => Math.round(c.getBoundingClientRect().left));
    return {
      adds: add.querySelectorAll('button').length, fonts: !!fonts, order: !!(add.nextElementSibling === fonts && fonts.nextElementSibling === st),
      search: !!st.querySelector('.pk-search'), moods: st.querySelectorAll('.pk-chip').length, cols: new Set(cards).size,
      noSwitch: !b.querySelector('.tl-swap')
    };
  });
  h.assert(r.adds === 3 && r.fonts && r.order, 'Add buttons, Fonts row, then the sticky region: ' + JSON.stringify(r));
  h.assert(r.search && r.moods >= 8, 'search and mood chips are the kit\'s: ' + JSON.stringify(r));
  h.assert.equal(r.cols, 2, 'layouts in two columns');
  h.assert(r.noSwitch, 'no "apply to selected" switch: it is automatic');
  /* The Fonts row opens the font list, with Back to Text. */
  await page.click('#sx-panel-body .sx-fonts-row');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'fonts');
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-panel-body .tl-card canvas', { timeout: 25000 });
  /* A mood chip searches; clearing it brings the shelves back. */
  await page.locator('#sx-panel-body .tl-mood', { hasText: 'Wedding' }).click();
  await page.waitForSelector('.tl-results:not([hidden]) .tl-card');
  h.assert.equal(await page.inputValue('#sx-panel-body .tl-search input'), 'wedding', 'the chip fills the search');
  await page.locator('#sx-panel-body .tl-mood', { hasText: 'Wedding' }).click();
  await page.waitForSelector('.tl-results', { state: 'hidden' });
  /* With text selected, a layout takes its place; Undo brings the old text back. */
  const ids = await h.addLayers(page, [{ type: 'text', text: 'Hello there', font: 'Inter', size: 64, x: 100, y: 700, w: 600, h: 80 }]);
  await h.select(page, ids);
  await page.waitForTimeout(300);
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-panel-body .tl-card[data-tl="lux-maison"]', { timeout: 25000 });
  await h.select(page, ids);
  await page.locator('.tl-card[data-tl="lux-maison"]').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'group'), null, { timeout: 15000 });
  h.assert(!(await h.layers(page)).some((l) => l.id === ids[0]), 'the old text was restyled, not kept beside it');
  await page.locator('.pk-toast button, .sx-toast button', { hasText: 'Undo' }).first().click();
  await page.waitForFunction((id) => window.LEStudio.scene.layers().some((l) => l.id === id), ids[0]);
  h.assert.noErrors(page, [/404/]);
};

cases['Photos: one search over your photos and free photos, a grey Add button, chips; groups with See all pages that drill in'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.openPanel(page, 'uploads');
  await page.waitForSelector('#sx-panel-body .ph-results');
  h.assert.equal(await page.locator('#sx-panel-body [role=tab]').count(), 0, 'no tabs: one search finds both');
  /* Add photos is grey; Add folder sits beside it, grey too, where the browser can open folders. Nothing is filled. */
  h.assert(await page.locator('#sx-panel-body .ph-drop .ph-add.btn-secondary').count() === 1 && await page.locator('#sx-panel-body .ph-drop .btn-secondary:not(.ph-add):not(.ph-addfolder)').count() === 0 && await page.locator('#sx-panel-body .btn-primary, #sx-panel-body .btn-gold').count() === 0, 'one grey Add photos button (and Add folder), no filled one');
  await page.waitForSelector('#sx-panel-body .ph-results [data-group="free"] .pk-grid');
  /* A photo on this device shows in a 3-column grid. */
  await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300;
    const x = cv.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#fc3'; x.fillRect(60, 60, 200, 150);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    await window.LEStudio.ingest(new File([blob], 'test-photo.png', { type: 'image/png' }));
  });
  await h.openPanel(page, 'uploads');
  await page.waitForSelector('#sx-panel-body [data-group="mine"] .pk-grid .pk-cell img', { timeout: 15000 });
  await page.waitForTimeout(600);
  h.assert((await blanks(page, '#sx-panel-body')).length === 0, 'no blank photo cell');
  /* Collections as chips with a picture; Food narrows the free photos; See all is a page with Back and one search. */
  await page.waitForSelector('#sx-panel-body .ph-chiprow .pk-chip[data-id="food"]', { timeout: 25000 });
  h.assert(await page.locator('#sx-panel-body .ph-chiprow .pk-chip').count() >= 8, 'at least 8 collections');
  await page.locator('#sx-panel-body .ph-chiprow .pk-chip[data-id="food"]').click();
  await page.waitForFunction(() => { const k = [...document.querySelectorAll('#sx-panel-body [data-group="free"] .ph-item')].map((n) => n.dataset.key); return k.length > 0 && k.every((x) => /^le:food-/.test(x)); }, null, { timeout: 20000 });
  await page.click('#sx-panel-body [data-group="free"] .pk-more');
  await page.waitForSelector('#sx-panel-body .pk-page .lsg-tile', { timeout: 20000 });
  h.assert(await page.isVisible('#sx-panel-head .pk-back'), 'the collection page has Back');
  h.assert.equal(await page.locator('#sx-panel-body .pk-page .pk-search').count(), 1, 'one search: ' + (await page.locator('#sx-panel-body .pk-page').evaluate((n) => [...n.querySelectorAll('input[type=search]')].map((i) => i.parentNode.className).join(' | '))));
  h.assert.equal(await page.locator('#sx-panel-body .pk-page .lsg-tile').first().getAttribute('data-key').then((k) => /^le:food-/.test(k)), true, 'food photos');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForSelector('#sx-panel-body .pk-page', { state: 'detached' });
  /* Typing a search shows grouped results. */
  await page.locator('#sx-panel-body .ph-chiprow .pk-chip[data-id="food"]').click();
  await page.fill('#sx-panel-body .pk-sticky .pk-search input', 'coffee');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="le:"]', { timeout: 20000 });
  h.assert.noErrors(page, [/404/]);
};

cases['Dark themes: icons use the theme\'s ink on a quiet tile (no light paper); holiday art and illustrations sit on one soft paper'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'dark');
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'icons' }));
  await page.waitForSelector('#sx-panel-body .sx-wi-tile.is-ready', { timeout: 25000 });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    /* a translucent fill (alpha under .5) is a quiet tile whatever its colour; an opaque one must be dark */
    const lum = (c) => { const m = (c.match(/[\d.]+/g) || []).map(Number); if (m.length > 3 && m[3] < 0.5) return 0; const f = (v) => { v = v > 1 ? v / 255 : v; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return m.length < 3 ? 1 : 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const t = document.querySelector('#sx-panel-body .sx-wi-tile:not(.is-colorful)');
    const strip = document.querySelector('#sx-panel-body .sx-wi-st:not(.is-colorful) .sx-wi-st-art');
    return { tile: lum(getComputedStyle(t).backgroundColor), filter: getComputedStyle(t.querySelector('img')).filter, strip: strip ? lum(getComputedStyle(strip).backgroundColor) : 0, stripFilter: strip ? getComputedStyle(strip.querySelector('img')).filter : 'none' };
  });
  h.assert(r.tile < 0.12, 'icon tile is dark, not paper: ' + r.tile);
  h.assert(/invert/.test(r.filter), 'the icon is drawn in light ink: ' + r.filter);
  h.assert(r.strip < 0.12 && /invert/.test(r.stripFilter), 'the style strip follows the same rule: ' + JSON.stringify(r));
  h.assert.noErrors(page, [/404/]);
};

cases['phone: Templates, Text and Photos fit 390 and 360 px with no sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await freshInstagram(h, browser, base, vp);
    await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 25000 });
    h.assert.equal((await noWide(page)).length, 0, vp + ' templates: ' + (await noWide(page)).join(' '));
    await h.openPanel(page, 'text');
    await page.waitForSelector('#sx-panel-body .tl-card', { timeout: 25000 });
    h.assert.equal((await noWide(page)).length, 0, vp + ' text: ' + (await noWide(page)).join(' '));
    await h.openPanel(page, 'uploads');
    await page.waitForSelector('#sx-panel-body .ph-results .ph-cell img', { timeout: 25000 });
    h.assert.equal((await noWide(page)).length, 0, vp + ' photos: ' + (await noWide(page)).join(' '));
    h.assert(await h.noOverflow(page), vp + ': page does not scroll sideways');
    h.assert.noErrors(page, [/404/]);
    await page.context().close();
  }
};

module.exports = cases;

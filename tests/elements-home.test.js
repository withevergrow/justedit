/* Elements home (assets/js/le-studio-elements.js, assets/css/studio-elements.css): the order of the home (holiday shelf,
   Photos, Recently used, Suggested for this design, the 3-column category tiles, the category rows), LE.elementsCategories, the opaque sticky header, no clipping in narrow and wide panels, grouped
   search and keyboard use. The season is mocked to July (no holiday shelf) unless a case says otherwise. */
'use strict';
const cases = {};

async function studio(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-07-10T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-studio-recent-el'); } catch (e) {} });
  return page;
}
async function home(h, page, opts) {
  await h.openPanel(page, 'elements', opts || null);
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
}
const ids = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => n.getAttribute('data-el-id') || n.getAttribute('data-cat')), sel);

cases['the home: category tiles, no Recently used and no recommendations on an empty page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  const cats = await ids(page, '.el-cat');
  for (const id of ['shapes', 'lines', 'icons', 'emoji', 'stickers', 'frames', 'grids', 'charts', 'tables', 'qr', 'xmas', 'illustrations', 'waves', 'gradients', 'patterns', '3d']) h.assert(cats.includes(id), 'a tile for ' + id + ': ' + cats.join(','));
  const r = await page.evaluate(() => {
    const body = document.getElementById('sx-panel-body');
    const tiles = [...body.querySelectorAll('.el-cat')];
    return {
      first: body.firstElementChild.classList.contains('el-head'),
      art: tiles.every((t) => t.querySelector('.el-art svg.el-tart')),
      labels: tiles.every((t) => t.getAttribute('aria-label') && t.closest('.el-row').querySelector('.pk-shelf-t').textContent.trim()),
      seeAll: tiles.every((t) => t.closest('.el-row').querySelector('.pk-shelf-more')),
      soon: tiles.filter((t) => t.classList.contains('is-soon')).map((t) => t.getAttribute('data-cat')),
      recent: !!body.querySelector('.el-sec-recent'),
      rows: (() => { const tops = tiles.slice(0, 4).map((t) => Math.round(t.getBoundingClientRect().top)); return new Set(tops).size; })(),
      placeholder: body.querySelector('.el-head input[type=search]').placeholder
    };
  });
  h.assert(r.first, 'the header comes first');
  h.assert(r.art && r.labels && r.seeAll, 'every row has its art, a name and See all');
  /* (Illustrations, Waves & shapes, Gradients, Patterns and 3D register themselves when their modules are in the build.) */
  h.assert(r.soon.every((x) => ['illustrations', 'waves', 'gradients', 'patterns', '3d'].includes(x)), 'only expected tiles may still be coming: ' + r.soon);
  h.assert(!r.recent, 'no Recently used on a fresh device');
  h.assert.equal(r.rows, 4, 'one category to a row');
  h.assert(/search/i.test(r.placeholder), 'one search: ' + r.placeholder);
  await page.waitForTimeout(800);
  const recs = await page.evaluate(async () => ({ shown: !!document.querySelector('.el-sec-recs:not([hidden])'), api: await window.LEStudioPanels._elApi.recommend() }));
  h.assert(!recs.shown && recs.api === null, 'nothing recommended for an empty page');
  /* A tile whose module has no open() yet says "Coming soon", quietly */
  await page.evaluate(() => LE.elementsCategories.push({ id: 'test-soon', title: 'Test soon' }));
  await page.waitForSelector('.el-cat[data-cat="test-soon"].is-soon');
  await page.locator('.el-cat[data-cat="test-soon"]').click();
  await page.waitForSelector('.el-soon-view');
  h.assert(/Coming soon/.test(await page.locator('.el-soon-view').textContent()), 'coming soon');
  h.assert.noErrors(page);
};

cases['Recently used: appears after adding something, holds at most 20, Clear empties it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  await page.locator('.el-cat[data-cat="shapes"]').click();
  await page.waitForSelector('.el-view .sx-tile[aria-label="Star"]');
  await page.locator('.el-view .sx-tile[aria-label="Star"]').click();
  await page.locator('.el-view .sx-tile[aria-label="Heart"]').click();
  h.assert.equal((await h.layers(page)).length, 2, 'two shapes added');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('.el-sec-recent .el-item');
  const list = await ids(page, '.el-sec-recent .el-item');
  h.assert.equal(list.slice(0, 2).join(','), 'shape:heart,shape:star', 'newest first: ' + list);
  /* A tile in the strip adds again */
  await page.locator('.el-sec-recent .el-item').first().click();
  h.assert.equal((await h.layers(page)).length, 3, 'added from Recently used');
  /* At most 20 */
  await page.evaluate(() => { const c = window.LEStudio; ['rectangle', 'ellipse', 'triangle', 'diamond', 'pentagon', 'hexagon', 'octagon', 'burst', 'cloud', 'plus', 'cross', 'ring', 'arc', 'arch', 'parallelogram', 'trapezoid', 'cylinder', 'blob', 'blob-2', 'blob-3', 'chevron'].forEach((s) => c.addShape(s)); });
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-studio-recent-el')).length), 20, 'twenty kept');
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForSelector('.el-sec-recent .el-item');
  h.assert.equal(await page.locator('.el-sec-recent .el-item').count(), 20, 'twenty shown');
  await page.locator('.el-clear').click();
  h.assert.equal(await page.locator('.el-sec-recent').count(), 0, 'cleared: hidden');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-studio-recent-el')), '[]', 'forgotten');
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForTimeout(200);
  h.assert.equal(await page.locator('.el-sec-recent').count(), 0, 'stays hidden when empty');
  h.assert.noErrors(page);
};

cases['Suggested for this design: a coffee headline and a Duo icon bring coffee things in Duo, and shapes in the page colours'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(async () => {
    const c = window.LEStudio;
    c.addText({ text: 'Fresh coffee', size: 120, weight: 800, font: 'Plus Jakarta Sans', color: '#6B3E26' });
    await LE.modules.need('assets');
    await LE.assets.load('withicons');
    await LE.assets.loadIconAcross('coffee');
    c.addSvg('withicons:duo/coffee', null, { markup: LE.assets.svg('withicons:duo/coffee', {}), noRecent: true });
    const id = c.addShape('rectangle');
    c.patch(id, { fill: { type: 'solid', color: '#C2410C' } });
    c.scene.select([]);
  });
  await home(h, page);
  await page.waitForSelector('.el-sec-recs:not([hidden]) .el-item', { timeout: 20000 });
  const r = await page.evaluate(async () => {
    /* (all of the suggestions: the home shows the first eight) */
    const all = await LE.recommend.suggest(window.LEStudio, { n: 32 });
    return { ids: [...document.querySelectorAll('.el-recs .el-item')].map((b) => b.getAttribute('data-el-id')), all: all.items.map((x) => x.kind + ':' + x.id), why: document.querySelector('.el-sec-recs .el-why').textContent,
      palette: LE.recommend.context(window.LEStudio).palette.map((p) => p.hex.toLowerCase()),
      tiles: [...document.querySelectorAll('.el-recs .el-item.is-shape')].map((b) => b.style.getPropertyValue('--rec-ink').toLowerCase()) };
  });
  const icons = r.ids.filter((x) => /^svg:withicons:/.test(x));
  h.assert(icons.length >= 2, 'icons suggested: ' + r.ids.join(' '));
  h.assert(icons.every((x) => /^svg:withicons:duo\//.test(x)), 'all in the Duo style: ' + icons.join(' '));
  h.assert(!r.ids.includes('svg:withicons:duo/coffee') && !r.all.includes('svg:withicons:duo/coffee'), 'not the icon already on the page');
  h.assert(icons.some((x) => /tea|cake|cookie|mug|croissant|cup|coffee|bean/.test(x)), 'coffee things: ' + icons.join(' '));
  h.assert(r.all.some((x) => /^shape:/.test(x)), 'matching shapes: ' + r.all.join(' '));
  h.assert(r.tiles.every((x) => r.palette.includes(x)), 'shapes in the page colours: ' + r.tiles.join(' ') + ' of ' + r.palette.join(' '));
  h.assert(/coffee/.test(r.why) && /Duo/.test(r.why), 'says why: ' + r.why);
  /* A recommendation adds one layer in that style */
  const n = (await h.layers(page)).length;
  await page.locator('.el-recs .el-item[data-el-id^="svg:withicons:duo/"]').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n, { timeout: 15000 });
  const last = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); return ls[ls.length - 1].assetId; });
  h.assert(/^withicons:duo\//.test(last), 'added in Duo: ' + last);
  h.assert.noErrors(page);
};

cases['LE.elementsCategories: a registered category gets a tile, opens with its own content and back returns'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  await page.evaluate(() => {
    LE.elementsCategories.push({ id: 'test-things', title: 'Test things', tint: ['#FDE68A', '#B45309'], filters: [['a', 'First'], ['b', 'Second']],
      open: (c, host, o) => { const d = document.createElement('div'); d.className = 'test-opened'; d.textContent = 'filter ' + o.filter + ' q ' + o.q; host.appendChild(d); } });
  });
  await page.waitForSelector('.el-cat[data-cat="test-things"]');
  h.assert.equal(await page.locator('.el-cat[data-cat="illustrations"] .el-art svg circle').count() > 0, true, 'a built-in tile keeps its own art');
  await page.locator('.el-cat[data-cat="test-things"]').click();
  await page.waitForSelector('.test-opened');
  const r = await page.evaluate(() => ({ title: document.querySelector('#sx-panel-head h2').textContent, text: document.querySelector('.test-opened').textContent, filters: [...document.querySelectorAll('.pk-page.is-top .el-head .el-f')].map((b) => b.textContent), tab: window.LEStudio.S.panelOpts.tab }));
  h.assert.equal(r.title, 'Test things');
  h.assert.equal(r.text, 'filter a q ', 'open() gets the first filter');
  h.assert.equal(r.filters.join(','), 'First,Second', 'its filters in the header');
  h.assert.equal(r.tab, 'test-things', 'the category is the Elements tab');
  await page.locator('.pk-page.is-top .el-head .el-f[data-f="b"]').click();
  h.assert.equal(await page.locator('.test-opened').textContent(), 'filter b q ', 'a filter redraws the content');
  await page.locator('.pk-page.is-top .el-head .sx-search input').fill('owl');
  await page.waitForFunction(() => /q owl/.test((document.querySelector('.test-opened') || {}).textContent || ''));
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('.el-cat[data-cat="test-things"]');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panelOpts.tab), 'all', 'back on the home');
  h.assert.noErrors(page);
};

cases['the sticky header is opaque edge to edge: nothing shows beneath, beside or above it'] = async ({ browser, base, h }) => {
  for (const skin of ['aqua', 'graphite']) {
    const page = await studio(h, browser, base);
    await page.evaluate((s) => document.documentElement.setAttribute('data-skin', s), skin);
    await page.addStyleTag({ content: '.sx-coach{display:none!important}' });   /* the first-run tip floats over the panel */
    await page.emulateMedia({ reducedMotion: 'reduce' });   /* no entrance animation still running when the picture is taken */
    await h.openPanel(page, 'elements', { tab: 'shapes' });
    await page.waitForSelector('.el-view .sx-tile');
    await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 260; });
    await page.mouse.move(1300, 850);   /* no hover state on a tile */
    await page.waitForTimeout(700);
    const g = await page.evaluate(() => {
      const pb = document.getElementById('sx-panel-body'), body = pb.getBoundingClientRect();
      const head = document.querySelector('.pk-page.is-top > .el-head').getBoundingClientRect();
      const cs = getComputedStyle(document.querySelector('.pk-page.is-top > .el-head'));
      /* (the panel's own scroll bar, at its right edge, is not the header) */
      return { body: { l: body.left + pb.clientLeft, r: body.left + pb.clientLeft + pb.clientWidth, t: body.top }, head: { t: head.top, b: head.bottom, l: head.left, r: head.right }, pos: cs.position, bg: cs.backgroundColor };
    });
    h.assert.equal(g.pos, 'sticky', skin + ': sticky');
    h.assert(Math.abs(g.head.t - g.body.t) <= 1, skin + ': stuck to the top of the panel: ' + JSON.stringify(g));
    h.assert(!/^rgba\(.*, 0(\.\d+)?\)$/.test(g.bg), skin + ': an opaque background: ' + g.bg);
    /* Pixels: three rows through the header (top padding, beside the search, bottom padding), from the panel's left edge to
       its right edge. Tiles scrolled under it are dark ink on light tiles: none of them may show. */
    const shot = await page.screenshot({ clip: { x: g.body.l, y: g.head.t, width: g.body.r - g.body.l, height: g.head.b - g.head.t } });
    const res = await page.evaluate(async ([b64, w, hh]) => {
      const img = new Image();
      await new Promise((r) => { img.onload = r; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
      const rows = [2, Math.round(img.height / 2), img.height - 4];
      const out = [];
      for (const y of rows) {
        const d = x.getImageData(0, y, img.width, 1).data;
        const ref = [d[0], d[1], d[2]];
        let worst = 0;
        /* skip the search field itself in the middle row */
        for (let i = 0; i < img.width; i++) {
          if (y === rows[1] && i > 10 && i < img.width - 10) continue;
          const dd = Math.abs(d[i * 4] - ref[0]) + Math.abs(d[i * 4 + 1] - ref[1]) + Math.abs(d[i * 4 + 2] - ref[2]);
          if (dd > worst) worst = dd;
        }
        out.push(worst);
      }
      return out;
    }, [shot.toString('base64'), g.body.r - g.body.l, g.head.b - g.head.t]);
    if (!res.every((v) => v <= 12)) require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'elements-head-' + skin + '.png'), shot);
    h.assert(res.every((v) => v <= 12), skin + ': the header is one flat colour across the panel (picture in the temp folder): ' + res.join(','));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['no clipping: tiles, names and the filter row fit at 300 and 420 px panel widths; phone has no sideways scroll'] = async ({ browser, base, h }) => {
  for (const w of [300, 420]) {
    const page = await studio(h, browser, base);
    await page.evaluate((px) => document.getElementById('sx').style.setProperty('--panel-w', px + 'px'), w);
    await home(h, page);
    const r = await page.evaluate(() => {
      const body = document.getElementById('sx-panel-body');
      const cs = getComputedStyle(body), b = body.getBoundingClientRect();
      const left = b.left + parseFloat(cs.paddingLeft) - 1, right = b.right - parseFloat(cs.paddingRight) + 1;
      const tiles = [...body.querySelectorAll('.el-cat')];
      return {
        width: Math.round(b.width),
        out: tiles.filter((t) => { const r = t.getBoundingClientRect(); return r.left < left || r.right > right; }).map((t) => t.getAttribute('data-cat')),
        cut: tiles.filter((t) => { const n = t.closest('.el-row').querySelector('.pk-shelf-t'); return n.scrollWidth > n.clientWidth + 1; }).map((t) => t.getAttribute('data-cat')),
        art: tiles.every((t) => { const a = t.querySelector('.el-art').getBoundingClientRect(), r = t.getBoundingClientRect(); return a.left >= r.left - 1 && a.right <= r.right + 1; }),
        scrollX: body.scrollWidth > body.clientWidth + 1
      };
    });
    h.assert(Math.abs(r.width - w) <= 20, 'panel at ' + w + ': ' + r.width);
    h.assert(!r.out.length, w + ': tiles inside the panel: ' + r.out);
    h.assert(!r.cut.length, w + ': names not cut: ' + r.cut);
    h.assert(r.art && !r.scrollX, w + ': art inside tiles, no sideways scroll in the panel');
    /* A category: the filter row stays inside the panel and every filter can be reached */
    for (const cat of ['shapes', 'stickers', 'emoji']) {
      await page.evaluate((id) => window.LEStudioPanels._elApi.open(id), cat);
      await page.waitForSelector('.el-head .el-f');
      await page.waitForTimeout(400);   /* the page has finished sliding in */
      const f = await page.evaluate(() => {
        const body = document.getElementById('sx-panel-body').getBoundingClientRect();
        const row = document.querySelector('.el-frow'), rr = row.getBoundingClientRect();
        const btns = [...row.querySelectorAll('.el-f')];
        const reach = btns.every((b) => { row.scrollLeft = Math.min(Math.max(0, b.offsetLeft - 4), row.scrollWidth - row.clientWidth); const r = b.getBoundingClientRect(); return r.left >= rr.left - 1 && r.right <= rr.right + 1; });
        row.scrollLeft = 0;
        row.dispatchEvent(new Event('scroll'));
        const more = row.scrollWidth > row.clientWidth + 2;
        return { inside: rr.left >= body.left && rr.right <= body.right, reach, more, fade: row.parentNode.classList.contains('can-r'), overflow: getComputedStyle(row).overflowX };
      });
      await page.waitForTimeout(50);
      h.assert(f.inside, w + ' ' + cat + ': the filter row is inside the panel');
      h.assert(f.reach, w + ' ' + cat + ': every filter can be scrolled to');
      h.assert(f.overflow === 'auto', w + ' ' + cat + ': it scrolls');
      if (f.more) h.assert(await page.evaluate(() => document.querySelector('.el-filters').classList.contains('can-r')), w + ' ' + cat + ': the edge with more fades');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
  const phone = await studio(h, browser, base, 'phone');
  await home(h, phone);
  h.assert(await h.noOverflow(phone), 'phone: no sideways scroll on the home');
  const small = await phone.evaluate(() => [...document.querySelectorAll('.el-cat')].filter((t) => t.getBoundingClientRect().height < 43.5).map((t) => (t.dataset.cat || t.className) + ':' + t.getBoundingClientRect().height));
  h.assert(!small.length, 'phone: tiles are at least 44 px: ' + small);
  await phone.evaluate(() => window.LEStudioPanels._elApi.open('stickers'));
  await phone.waitForSelector('.el-view .el-item');
  h.assert(await h.noOverflow(phone), 'phone: no sideways scroll in a category');
  h.assert.noErrors(phone);
};

cases['search: grouped by category, ranked, typo-tolerant, See all opens the category with the words'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  await page.locator('.el-head .sx-search input').fill('heart');
  await page.waitForFunction(() => !document.querySelector('.el-group.is-loading') && document.querySelectorAll('.el-group:not([hidden]) .el-item').length > 4, null, { timeout: 25000 });
  const r = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.el-group:not([hidden])')];
    return { groups: groups.map((g) => g.getAttribute('data-group')), seeAll: groups.every((g) => g.querySelector('.el-all')), max: Math.max(...groups.map((g) => g.querySelectorAll('.el-item').length)), cats: !!document.querySelector('.el-sec-cats') };
  });
  h.assert(['shapes', 'icons', 'stickers', 'emoji'].every((g) => r.groups.includes(g)), 'groups: ' + r.groups);
  h.assert.equal(r.groups[0], 'shapes', 'the exact name (the Heart shape) leads');
  h.assert(r.seeAll, 'every group has See all');
  h.assert(r.max <= 8, 'a few per group: ' + r.max);
  h.assert(!r.cats, 'the categories give way to results');
  await page.locator('.el-group[data-group="stickers"] .el-all').click();
  await page.waitForSelector('.el-view[data-el-cat="stickers"] .el-item');
  const s = await page.evaluate(() => ({ tab: window.LEStudio.S.panelOpts.tab, q: document.querySelector('.pk-page.is-top .el-head .sx-search input').value, ids: [...document.querySelectorAll('.el-view .el-item')].map((b) => b.getAttribute('data-el-id')) }));
  h.assert(s.tab === 'stickers' && s.q === 'heart', 'See all: the category with the words: ' + JSON.stringify(s));
  h.assert(s.ids.length && s.ids.some((x) => /heart/.test(x)) && s.ids.every((x) => /^svg:stickers:/.test(x)), 'scoped to stickers: ' + s.ids);
  /* A typo */
  await page.locator('#sx-panel-head .pk-back').click();
  /* Back returns to the results, as they were */
  await page.waitForSelector('.el-group[data-group="stickers"] .el-all');
  h.assert.equal(await page.locator('.el-head .sx-search input').inputValue(), 'heart', 'the search is kept');
  await page.locator('.el-head .sx-search input').fill('cofee');
  await page.waitForSelector('.el-fix:not([hidden])', { timeout: 10000 });
  h.assert(/coffee/.test(await page.locator('.el-fix').textContent()), 'says what it searched for');
  await page.waitForFunction(() => document.querySelector('.el-group[data-group="icons"] .el-item[data-el-id*="coffee"]'), null, { timeout: 20000 });
  /* Clearing brings the home back */
  await page.locator('.el-head .sx-search input').fill('');
  await page.waitForSelector('.el-sec-cats .el-cat');
  h.assert.noErrors(page);
};

cases['keyboard: arrows move around the tiles, Enter opens, back keeps the place in the list'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  const tabbable = await page.evaluate(() => [...document.querySelectorAll('.el-cat')].filter((t) => t.tabIndex === 0).length);
  h.assert.equal(tabbable, 1, 'one tile in the tab order (roving)');
  await page.locator('.el-cat').first().focus();
  const at = () => page.evaluate(() => document.activeElement.getAttribute('data-cat'));
  const order = await ids(page, '.el-cat');
  await page.keyboard.press('ArrowRight');
  h.assert.equal(await at(), order[1], 'right');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await at(), order[2], 'down: the next row');
  await page.keyboard.press('ArrowLeft');
  h.assert.equal(await at(), order[1], 'left');
  await page.keyboard.press('End');
  h.assert.equal(await at(), order[order.length - 1], 'end');
  await page.keyboard.press('Home');
  h.assert.equal(await at(), order[0], 'home');
  /* From the search, the down arrow goes into the grid */
  await page.locator('.el-head .sx-search input').focus();
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await at(), order[0], 'down from the search');
  /* Enter opens; the filter row works with arrows */
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
  await page.locator('.el-cat[data-cat="shapes"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.el-view[data-el-cat="shapes"]');
  await page.locator('.el-f[aria-selected="true"]').focus();
  await page.keyboard.press('ArrowRight');
  h.assert.equal(await page.evaluate(() => document.querySelector('.el-f[aria-selected="true"]').getAttribute('data-f')), 'basic', 'arrow picks the next filter');
  /* Scroll is kept per view */
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('.el-cat');
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 240; });
  const top = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  await page.evaluate(() => document.querySelector('.el-cat[data-cat="stickers"]').click());   /* (a pointer click would scroll the tile into view first) */
  await page.waitForSelector('.el-view[data-el-cat="stickers"]');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('.el-cat');
  await page.waitForTimeout(250);
  const back = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  h.assert(top > 50 && Math.abs(back - top) <= 4, 'the home keeps its place: ' + top + ' → ' + back);
  h.assert.noErrors(page);
};

cases['in season the holiday tile leads and the shelf sits under the search'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-12-05T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-xmas-shelf'); } catch (e) {} });
  await home(h, page);
  await page.waitForSelector('.xm-shelf .xm-tile', { timeout: 20000 });
  /* le-studio-xmas.js moves the shelf under the search on the next tick */
  await page.waitForFunction(() => { const hd = document.querySelector('.el-head'); return hd && hd.nextElementSibling && hd.nextElementSibling.classList.contains('xm-shelf'); }, null, { timeout: 5000 }).catch(() => {});
  const r = await page.evaluate(() => ({ first: document.querySelector('.el-cat').getAttribute('data-cat'), shelf: document.querySelector('.el-head').nextElementSibling.classList.contains('xm-shelf') }));
  h.assert.equal(r.first, 'xmas', 'the holiday tile first');
  h.assert(r.shelf, 'the shelf right under the search');
  h.assert.noErrors(page);
};

cases['the order of the home: holiday shelf, Photos, Recently used, Suggested for this design, category tiles, category rows'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-12-05T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-xmas-shelf'); localStorage.setItem('le-studio-recent-el', JSON.stringify([{ kind: 'shape', id: 'star' }])); } catch (e) {} });
  await page.evaluate(() => { window.LEStudio.addText({ text: 'Winter market', size: 120 }); window.LEStudio.scene.select([]); });
  await home(h, page);
  await page.waitForSelector('#sx-panel-body .xm-shelf', { timeout: 20000 });
  await page.waitForSelector('#sx-panel-body .el-main .ph-shelf', { timeout: 20000 });
  await page.waitForSelector('#sx-panel-body .el-main > .el-sec-recs:not([hidden])', { timeout: 20000 });
  const order = await page.evaluate(() => {
    const body = document.getElementById('sx-panel-body');
    const sel = { holiday: ':scope > .xm-shelf', photos: '.el-main .ph-shelf', recent: '.el-main > .el-sec-recent', tiles: '.el-main > .el-sec-tiles', rows: '.el-main > .el-sec-cats', recs: '.el-main > .el-sec-recs' };
    const nodes = Object.keys(sel).map((k) => [k, body.querySelector(sel[k])]).filter((x) => x[1]);
    nodes.sort((a, b) => (a[1].compareDocumentPosition(b[1]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return { order: nodes.map((x) => x[0]), chips: body.querySelectorAll('.el-head .el-jump .pk-chip').length, head: body.firstElementChild.classList.contains('el-head') };
  });
  h.assert(order.head, 'the search comes first');
  h.assert.equal(order.order.join(','), 'holiday,photos,recent,recs,tiles,rows', 'top to bottom (owner: suggestions right after Recently used)');
  h.assert.equal(order.chips, 0, 'no category chips under the search (the tiles do that)');
  h.assert.noErrors(page);
};

cases['category tiles: 3 columns, one per visible category (Graphics, Photos and later registrations too), 44 px, roving keys, open on the page stack'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await home(h, page);
  const r = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#sx-panel-body .el-sec-tiles .el-tile')];
    const want = window.LEStudioPanels._elApi.categories().filter((x) => !x.hidden).map((x) => x.id);
    const tops = tiles.slice(0, 4).map((t) => Math.round(t.getBoundingClientRect().top));
    return { ids: tiles.map((t) => t.dataset.cat), want, cols: new Set(tops.slice(0, 3)).size === 1 && tops[3] > tops[0], art: tiles.every((t) => t.querySelector('.el-art svg.el-tart')), names: tiles.every((t) => t.querySelector('.el-tile-t').textContent.trim() && t.getAttribute('aria-label')), tab: tiles.filter((t) => t.tabIndex === 0).length, small: tiles.filter((t) => t.getBoundingClientRect().height < 44).length };
  });
  h.assert.equal(r.ids.join(','), r.want.join(','), 'a tile for every visible category, in order');
  h.assert(['illustrations', 'photos', 'shapes', 'charts', 'qr'].every((x) => r.ids.includes(x)), 'Graphics, Photos and the rest: ' + r.ids);
  h.assert(r.cols, 'three to a row');
  h.assert(r.art && r.names, 'each has its picture and its name');
  h.assert.equal(r.tab, 1, 'one tile in the tab order');
  h.assert.equal(r.small, 0, 'every tile is at least 44 px tall');
  /* keys: right by one, down by a row of three */
  await page.locator('.el-tile').first().focus();
  const at = () => page.evaluate(() => document.activeElement.dataset.cat);
  await page.keyboard.press('ArrowRight');
  h.assert.equal(await at(), r.ids[1], 'right');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await at(), r.ids[4], 'down: three further');
  await page.keyboard.press('End');
  h.assert.equal(await at(), r.ids[r.ids.length - 1], 'end');
  /* a tile opens its category as a page; Back returns to the home */
  await page.locator('.el-tile[data-cat="illustrations"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pk-page.is-top .el-view[data-el-cat="illustrations"]', { timeout: 20000 });
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-head h2').textContent), 'Graphics', 'Graphics opens');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForFunction(() => !LE.pk.depth(document.getElementById('sx-panel-body')));
  /* a category registered later gets a tile drawn from its tint */
  await page.evaluate(() => LE.elementsCategories.push({ id: 'test-tint', title: 'Test tint', tint: ['#FDE68A', '#B45309'], open: (c, host) => { host.appendChild(document.createElement('hr')); } }));
  await page.waitForSelector('.el-tile[data-cat="test-tint"] .el-art.is-plain svg.el-tart');
  h.assert(await page.locator('.el-row[data-cat="test-tint"]').count() === 1, 'and a row');
  /* the entrance plays once and never under reduced motion */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForSelector('.el-tile');
  h.assert.equal(await page.locator('.el-tiles.is-enter').count(), 0, 'no entrance under reduced motion');
  h.assert.noErrors(page);
};

module.exports = cases;

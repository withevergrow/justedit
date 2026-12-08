/* Elements navigation, search and decorative layers (round 4): assets/js/le-studio-elements.js on the panel kit's page stack
   (LE.pk.stack, docs/PANEL-UX.md), assets/data/element-concepts.json, le-studio-generators.js and le-studio-patterns.js.
   - Elements › Graphics › Open Peeps › Sitting: titles, Back labels, scroll kept per level, Esc and Backspace, a redraw
     keeps the same pages;
   - search: concept words ("party" → confetti, balloon), plurals, typos, groups with See all, the kind chips;
   - waves, blobs, gradient orbs and patterns add as ordinary layers (not the background), with a sensible size. */
'use strict';
const cases = {};

async function studio(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-07-10T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-studio-recent-el'); } catch (e) {} });
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-row .el-cat', { timeout: 20000 });
  return page;
}
const where = (page) => page.evaluate(() => {
  const b = document.getElementById('sx-panel-body');
  const back = document.querySelector('#sx-panel-head .pk-back');
  return { depth: LE.pk.depth(b), path: LE.pk.path(b).join(' › '), title: document.querySelector('#sx-panel-head h2').textContent, back: back ? back.getAttribute('aria-label') : null, top: b.scrollTop, opts: JSON.parse(JSON.stringify(window.LEStudio.S.panelOpts)) };
});
const scrollTo = (page, y) => page.evaluate((v) => { const b = document.getElementById('sx-panel-body'); b.scrollTop = v; b.dispatchEvent(new Event('scroll')); }, y);

cases['rows: each category shows a few real items and See all; a small set opens in place'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* the rows draw their items as they come into view (they sit under the category tiles) */
  await page.evaluate(() => document.querySelector('.el-row[data-cat="shapes"]').scrollIntoView());
  await page.waitForFunction(() => document.querySelectorAll('.el-row[data-cat="shapes"] .pk-shelf-b .el-item').length >= 3);
  const r = await page.evaluate(() => [...document.querySelectorAll('.el-row')].map((row) => ({ id: row.dataset.cat, more: !!row.querySelector('.pk-shelf-more'), title: row.querySelector('.pk-shelf-t').textContent })));
  h.assert(r.length >= 14 && r.every((x) => x.more && x.title), 'every category is a row with See all: ' + JSON.stringify(r.map((x) => x.id)));
  /* Scroll through so each row draws, then count. */
  for (let y = 0; y < 6000; y += 400) { await scrollTo(page, y); await page.waitForTimeout(60); }
  await page.waitForFunction(() => ['shapes', 'icons', 'stickers', 'illustrations', '3d', 'waves', 'patterns'].every((id) => document.querySelectorAll('.el-row[data-cat="' + id + '"] .pk-shelf-b > .el-item').length >= 2), null, { timeout: 30000 });
  const n = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.el-row')].map((row) => [row.dataset.cat, row.querySelectorAll('.pk-shelf-b > .el-item').length])));
  for (const id of ['shapes', 'icons', 'stickers', 'illustrations', '3d', 'waves', 'patterns', 'charts', 'tables', 'grids', 'qr']) h.assert(n[id] >= 2 && n[id] <= 4, id + ': 2 to 4 items: ' + n[id]);
  /* A preview tile adds at once */
  const before = (await h.layers(page)).length;
  await page.locator('.el-row[data-cat="shapes"] .pk-shelf-b .el-item').first().click();
  h.assert.equal((await h.layers(page)).length, before + 1, 'a preview adds');
  /* QR codes: a small set, See all opens in place (no page) */
  await page.locator('.el-row[data-cat="qr"] .pk-shelf-more').click();
  const q = await page.evaluate(() => ({ depth: LE.pk.depth(document.getElementById('sx-panel-body')), cards: document.querySelectorAll('.el-row[data-cat="qr"] .pk-shelf-all .el-qrcard').length, exp: document.querySelector('.el-row[data-cat="qr"] .pk-shelf-more').getAttribute('aria-expanded') }));
  h.assert(q.depth === 0 && q.cards === 2 && q.exp === 'true', 'QR opens in place: ' + JSON.stringify(q));
  h.assert.noErrors(page);
};

cases['registered categories: blurry blobs and flowers have rows; Noise and Solid shapes live inside Graphics (no row of their own); in search too'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const ids = await page.evaluate(() => [...document.querySelectorAll('.el-row')].map((r) => r.dataset.cat));
  h.assert(['blurry-blobs', 'flowers', 'illustrations'].every((x) => ids.includes(x)), 'rows: ' + ids);
  h.assert(!ids.some((x) => /^coolshapes/.test(x)) && !ids.includes('photos'), 'Noise and Solid sit inside Graphics; Photos keeps its own home row: ' + ids);
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.el-sec-tiles .el-tile')].map((r) => r.dataset.cat));
  h.assert(!tiles.some((x) => /^coolshapes/.test(x)), 'no tile for the sets either: ' + tiles);
  for (const id of ['blurry-blobs', 'flowers']) {
    await page.evaluate((x) => document.querySelector('.el-row[data-cat="' + x + '"]').scrollIntoView(), id);
    await page.waitForFunction((x) => document.querySelectorAll('.el-row[data-cat="' + x + '"] .pk-shelf-b > .el-item').length >= 2, id, { timeout: 30000 });
  }
  /* Graphics › Noise shapes */
  await page.evaluate(() => document.querySelector('.el-tile[data-cat="illustrations"]').click());
  await page.waitForSelector('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-grainy"]', { timeout: 20000 });
  h.assert(await page.locator('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-solid"]').count() === 1, 'both sets on the Graphics page');
  const titles = await page.evaluate(() => ['coolshapes-grainy', 'coolshapes-solid'].map((x) => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="' + x + '"] .pk-shelf-t').textContent));
  h.assert.equal(titles.join(','), 'Noise shapes,Solid shapes', 'their names');
  await page.evaluate(() => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-grainy"]').scrollIntoView());
  await page.waitForFunction(() => document.querySelectorAll('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-grainy"] .pk-shelf-b > .el-item').length >= 2, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-grainy"] .pk-shelf-more').click());
  await page.waitForFunction(() => LE.pk.depth(document.getElementById('sx-panel-body')) === 2);
  let w = await where(page);
  h.assert(w.title === 'Noise shapes' && w.path === 'Elements › Graphics › Noise shapes' && w.back === 'Back to Graphics', 'a page deeper: ' + JSON.stringify(w));
  await page.waitForSelector('.pk-page.is-top .cg-tile', { timeout: 20000 });
  const n1 = (await h.layers(page)).length;
  await page.locator('.pk-page.is-top .cg-tile').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n1, { timeout: 15000 });
  h.assert(/^cshape:grainy-/.test(await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); return ls[ls.length - 1].assetId; })), 'a Noise shape was added');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.locator('#sx-panel-head .pk-back').click();
  /* Blurry blobs show on the Waves & shapes page, as layers */
  await page.evaluate(() => window.LEStudioPanels._elApi.open('waves'));
  await page.waitForSelector('.pk-page.is-top .pk-shelf[data-pk-shelf="blurry-blobs"] .el-item', { timeout: 30000 });
  const n0 = (await h.layers(page)).length;
  await page.locator('.pk-page.is-top .pk-shelf[data-pk-shelf="blurry-blobs"] .el-item').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0, { timeout: 15000 });
  await page.locator('#sx-panel-head .pk-back').click();
  /* Search */
  await page.locator('.el-head .sx-search input').fill('blob');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="blob"]') && !document.querySelector('.el-group.is-loading'), null, { timeout: 30000 });
  const g = await page.evaluate(() => [...document.querySelectorAll('.el-group:not([hidden])')].map((x) => x.dataset.group));
  h.assert(g.includes('blurry-blobs') && g.includes('waves'), 'blob finds blurry blobs and waves & blobs: ' + g);
  h.assert.noErrors(page, [/404/]);
};

cases['depth: Elements › Graphics › Open Peeps › Sitting, Back labels, scroll per level, Esc and Backspace, a redraw keeps the pages'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.setViewportSize({ width: 1440, height: 560 });   /* short, so every level can scroll */
  await scrollTo(page, 500);
  await page.waitForTimeout(100);
  const homeTop = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  await page.evaluate(() => document.querySelector('.el-row[data-cat="illustrations"] .pk-shelf-more').click());
  await page.waitForSelector('.pk-page.is-top .pk-shelf[data-pk-shelf="peeps"]', { timeout: 20000 });
  let w = await where(page);
  h.assert(w.depth === 1 && w.title === 'Graphics' && w.back === 'Back to Elements' && w.opts.tab === 'illustrations', 'level 1: ' + JSON.stringify(w));
  /* every pack is visible with previews and See all (the design graphic packs come first, so bring Open Peeps into view: previews paint when seen) */
  await page.evaluate(() => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="peeps"]').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => document.querySelectorAll('.pk-page.is-top .pk-shelf').length >= 4 && document.querySelectorAll('.pk-page.is-top .pk-shelf[data-pk-shelf="peeps"] .el-item').length >= 3, null, { timeout: 20000 });
  await scrollTo(page, 160);
  await page.waitForTimeout(100);
  const illTop = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  h.assert(illTop > 60, 'Graphics scrolls: ' + illTop);
  await page.evaluate(() => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="peeps"] .pk-shelf-more').click());
  await page.waitForSelector('.pk-page.is-top .pk-shelf[data-pk-shelf="sitting"]', { timeout: 20000 });
  w = await where(page);
  h.assert(w.depth === 2 && w.title === 'Open Peeps' && w.back === 'Back to Graphics', 'level 2: ' + JSON.stringify(w));
  h.assert.equal(w.opts.path.join(','), 'peeps', 'the path is kept in the panel options');
  await page.evaluate(() => document.querySelector('.pk-page.is-top .pk-shelf[data-pk-shelf="sitting"] .pk-shelf-more').click());
  await page.waitForSelector('.pk-page.is-top .el-igrid .el-item');
  w = await where(page);
  h.assert(w.depth === 3 && w.path === 'Elements › Graphics › Open Peeps › Sitting' && w.back === 'Back to Open Peeps', 'level 3: ' + JSON.stringify(w));
  const tags = await page.evaluate(() => [...document.querySelectorAll('.pk-page.is-top .el-igrid .el-item')].map((b) => b.getAttribute('data-el-id')));
  h.assert(tags.length >= 2 && tags.every((x) => /^illus:/.test(x)), 'the sitting people: ' + tags.join(' '));
  h.assert(/Sitting, in Open Peeps/.test(await page.evaluate(() => new Promise((r) => setTimeout(() => r(document.querySelector('#sx-panel-body .pk-live').textContent), 150)))), 'announced with where it is');
  /* A redraw (a module arriving, a re-render) puts the same three pages back. */
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForSelector('.pk-page.is-top .el-igrid .el-item');
  w = await where(page);
  h.assert(w.depth === 3 && w.title === 'Sitting' && w.path === 'Elements › Graphics › Open Peeps › Sitting', 'a redraw keeps the pages: ' + JSON.stringify(w));
  /* Adding one from the deepest level */
  const n0 = (await h.layers(page)).length;
  await page.locator('.pk-page.is-top .el-igrid .el-item').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0, { timeout: 15000 });
  /* Esc (focus in the panel, not typing): back to Open Peeps, which kept its scroll. */
  await page.locator('.pk-page.is-top .el-igrid .el-item').first().focus();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  w = await where(page);
  h.assert(w.depth === 2 && w.title === 'Open Peeps' && w.opts.path.join(',') === 'peeps', 'Esc: back to the pack: ' + JSON.stringify(w));
  /* Backspace: back to Graphics, at the place it was scrolled to */
  await page.locator('.pk-page.is-top .el-item').first().focus();
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(250);
  w = await where(page);
  h.assert(w.depth === 1 && w.title === 'Graphics' && !w.opts.path.length, 'Backspace: ' + JSON.stringify(w));
  h.assert(Math.abs(w.top - illTop) <= 4, 'Graphics kept its scroll: ' + illTop + ' → ' + w.top);
  /* The header chevron: home, at its scroll */
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForTimeout(250);
  w = await where(page);
  h.assert(w.depth === 0 && w.title === 'Elements' && w.opts.tab === 'all', 'home: ' + JSON.stringify(w));
  h.assert(Math.abs(w.top - homeTop) <= 4, 'the home kept its scroll: ' + homeTop + ' → ' + w.top);
  h.assert(await page.locator('.el-sec-recent .el-item[data-el-id^="illus:"]').count() >= 1, 'what was added shows in Recently used');
  h.assert.noErrors(page);
};

cases['Graphics: the new name everywhere (tile, row, page, search group, category hit); deep links tab illustrations, graphics, coolshapes and a set still work'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const names = await page.evaluate(() => ({
    tile: document.querySelector('.el-tile[data-cat="illustrations"] .el-tile-t').textContent,
    aria: document.querySelector('.el-tile[data-cat="illustrations"]').getAttribute('aria-label'),
    row: document.querySelector('.el-row[data-cat="illustrations"] .pk-shelf-t').textContent,
    api: window.LEStudioPanels._elApi.categories().filter((x) => x.id === 'illustrations')[0].title,
    left: [...document.querySelectorAll('#sx-panel-body .el-tile-t, #sx-panel-body .pk-shelf-t')].filter((n) => /illustration/i.test(n.textContent)).length
  }));
  h.assert(names.tile === 'Graphics' && names.aria === 'Graphics' && names.row === 'Graphics' && names.api === 'Graphics' && !names.left, 'renamed: ' + JSON.stringify(names));
  for (const [opts, depth, path] of [[{ tab: 'illustrations' }, 1, 'Elements › Graphics'], [{ tab: 'graphics' }, 1, 'Elements › Graphics'], [{ tab: 'coolshapes' }, 1, 'Elements › Graphics'], [{ tab: 'coolshapes-solid' }, 2, 'Elements › Graphics › Solid shapes']]) {
    await page.evaluate(() => window.LEStudio.closePanel ? window.LEStudio.closePanel() : null);
    await h.openPanel(page, 'elements', opts);
    await page.waitForFunction((d) => LE.pk.depth(document.getElementById('sx-panel-body')) === d, depth, { timeout: 20000 });
    const w = await where(page);
    h.assert(w.path === path && w.opts.tab === 'illustrations', JSON.stringify(opts) + ': ' + JSON.stringify(w));
    if (depth === 2) {
      await page.waitForSelector('.pk-page.is-top .el-view[data-el-cat="coolshapes-solid"] .cg-tile', { timeout: 20000 });
      await page.locator('#sx-panel-head .pk-back').click();
      await page.waitForSelector('.pk-page.is-top .pk-shelf[data-pk-shelf="coolshapes-solid"]', { timeout: 20000 });
      h.assert.equal((await where(page)).title, 'Graphics', 'Back from the set: Graphics');
    }
  }
  /* The search inside Graphics: the pictures and the shapes, then free vectors online (after ours) */
  await page.locator('.pk-page.is-top .el-head .sx-search input').fill('star');
  await page.waitForSelector('.pk-page.is-top .el-view[data-el-cat="illustrations"] .el-igrid .el-item', { timeout: 20000 });
  const g = await page.evaluate(() => {
    const v = document.querySelector('.pk-page.is-top .el-view[data-el-cat="illustrations"]');
    const ids = [...v.querySelectorAll('.el-igrid .el-item')].map((b) => b.getAttribute('data-el-id'));
    const on = v.querySelector('.il-online');
    return { cool: ids.some((x) => /cshape:/.test(x)), online: !!on, after: !!on && !!(v.querySelector('.el-igrid').compareDocumentPosition(on) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  h.assert(g.cool && g.online && g.after, 'star in Graphics finds Noise or Solid shapes, free vectors after ours: ' + JSON.stringify(g));
  /* The home search: a Graphics group and Noise / Solid groups; the category hit says Graphics */
  await page.locator('#sx-panel-head .pk-back').click();
  const input = page.locator('.el-head .sx-search input').first();
  await input.fill('noise');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="noise"]') && !document.querySelector('.el-group.is-loading'), null, { timeout: 30000 });
  const s = await page.evaluate(() => ({ groups: [...document.querySelectorAll('.el-group:not([hidden])')].map((x) => x.dataset.group + ':' + x.querySelector('h3').textContent), hit: [...document.querySelectorAll('.el-cathit')].map((b) => b.textContent.trim()) }));
  h.assert(s.groups.includes('coolshapes-grainy:Noise shapes'), 'Noise shapes group: ' + s.groups);
  h.assert(s.hit.includes('Graphics'), 'the category hit is Graphics: ' + s.hit);
  await input.fill('people');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="people"]') && !document.querySelector('.el-group.is-loading'), null, { timeout: 30000 });
  h.assert(await page.evaluate(() => { const g = document.querySelector('.el-group[data-group="illustrations"]:not([hidden]) h3'); return g && g.textContent; }) === 'Graphics', 'the search group is called Graphics');
  h.assert.noErrors(page, [/404/]);
};

cases['3D: every category with previews; See all opens it as a page, deeper than the 3D page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => window.LEStudioPanels._elApi.open('3d'));
  await page.waitForSelector('.pk-page.is-top .s3-browse .sx-sec .sx-link', { timeout: 20000 });
  const secs = await page.evaluate(() => [...document.querySelectorAll('.pk-page.is-top .s3-browse .sx-sec')].map((s) => s.querySelectorAll('.s3-tile').length));
  h.assert(secs.length >= 10 && secs.every((n) => n >= 1), 'every 3D category shows: ' + secs.join(','));
  await page.locator('.pk-page.is-top .s3-browse .sx-sec .sx-link').nth(2).click();
  await page.waitForSelector('.pk-page.is-top[data-pk-depth="2"] .s3-tile');
  const w = await where(page);
  h.assert(w.depth === 2 && /^3d:/.test(w.opts.path[0]), 'a 3D category is a page: ' + JSON.stringify(w));
  await page.locator('#sx-panel-head .pk-back').click();
  h.assert.equal((await where(page)).depth, 1, 'back to 3D');
  h.assert.noErrors(page);
};

cases['search: concepts, plurals and typos; groups with See all; the kind chips'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* The word map */
  const x = await page.evaluate(async () => {
    const A = window.LEStudioPanels._elApi;
    const words = async (q) => (await A.expand(q)).terms.map((t) => t.w);
    return { party: await words('party'), office: await words('office'), summer: await words('summer'), balloons: await words('balloons'), fixed: (await A.expand('ilustration')).fixed, stems: ['parties', 'sitting', 'boxes', 'balloons', 'glass'].map(A.stem) };
  });
  h.assert(['confetti', 'balloon', 'cake'].every((w) => x.party.includes(w)), 'party → confetti, balloon, cake: ' + x.party);
  h.assert(['laptop', 'desk', 'chart'].every((w) => x.office.includes(w)), 'office → laptop, desk, chart: ' + x.office);
  h.assert(['sun', 'beach', 'palm'].every((w) => x.summer.includes(w)), 'summer → sun, beach, palm: ' + x.summer);
  h.assert(x.balloons.includes('balloon'), 'plural to singular: ' + x.balloons);
  h.assert.equal(x.fixed, 'illustration', 'a typo is fixed');
  h.assert.equal(x.stems.join(','), 'party,sit,box,balloon,glass', 'stems');
  /* A vague word: results from what it means, grouped, and says so */
  const input = page.locator('.el-head .sx-search input');
  await input.fill('party');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="party"]') && !document.querySelector('.el-group.is-loading') && document.querySelectorAll('.el-group:not([hidden])').length >= 3, null, { timeout: 30000 });
  const r = await page.evaluate(() => ({
    groups: [...document.querySelectorAll('.el-group:not([hidden])')].map((g) => g.dataset.group),
    also: document.querySelector('.el-also').hidden ? '' : document.querySelector('.el-also').textContent,
    via: [...document.querySelectorAll('.el-group .el-item[data-via]')].map((b) => b.getAttribute('data-via')),
    seeAll: [...document.querySelectorAll('.el-group:not([hidden])')].every((g) => g.querySelector('.el-all')),
    chips: [...document.querySelectorAll('.el-jump .pk-chip')].map((b) => b.getAttribute('data-id'))
  }));
  h.assert(r.groups.includes('icons') && r.groups.includes('3d'), 'icons and 3D for party: ' + r.groups);
  h.assert(/confetti|balloon|cake/.test(r.also), 'says what else it looked for: ' + r.also);
  h.assert(r.via.some((v) => /confetti|balloon|cake|gift/.test(v)), 'items found through the concept: ' + r.via.slice(0, 8));
  h.assert(r.seeAll, 'See all on every group');
  h.assert(r.chips[0] === 'all' && r.chips.length === r.groups.length + 1, 'a chip per group: ' + r.chips + ' / ' + r.groups);
  /* A chip shows only that kind, with more of it */
  const icons8 = await page.locator('.el-group[data-group="icons"] .el-item').count();
  await page.locator('.el-jump .pk-chip[data-id="icons"]').click();
  const f = await page.evaluate(() => ({ shown: [...document.querySelectorAll('.el-group:not([hidden])')].map((g) => g.dataset.group), n: document.querySelectorAll('.el-group[data-group="icons"] .el-item').length }));
  h.assert(f.shown.join(',') === 'icons' && f.n >= icons8, 'only icons, more of them: ' + JSON.stringify(f) + ' vs ' + icons8);
  await page.locator('.el-jump .pk-chip[data-id="all"]').click();
  h.assert(await page.evaluate(() => document.querySelectorAll('.el-group:not([hidden])').length) >= 3, 'All brings every group back');
  /* Plural and context words */
  await input.fill('balloons');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="balloons"]') && !document.querySelector('.el-group.is-loading') && document.querySelector('.el-group:not([hidden]) .el-item'), null, { timeout: 30000 });
  h.assert(await page.evaluate(() => [...document.querySelectorAll('.el-group:not([hidden]) .el-item')].some((b) => /balloon/i.test(b.getAttribute('aria-label') + b.getAttribute('data-el-id')))), 'balloons finds balloon');
  await input.fill('summer');
  await page.waitForFunction(() => document.querySelector('.el-results[data-q="summer"]') && !document.querySelector('.el-group.is-loading') && document.querySelector('.el-group:not([hidden]) .el-item'), null, { timeout: 30000 });
  h.assert(await page.evaluate(() => [...document.querySelectorAll('.el-group:not([hidden]) .el-item')].some((b) => /sun|beach|palm|umbrella|wave/i.test(b.getAttribute('aria-label') + ' ' + b.getAttribute('data-el-id')))), 'summer finds sun, beach or palm things');
  /* A typo in a word the illustrations know */
  await input.fill('ilustration');
  await page.waitForSelector('.el-fix:not([hidden])', { timeout: 15000 });
  h.assert(/illustration/.test(await page.locator('.el-fix').textContent()), 'typo fixed');
  /* Waves and orbs are found and add as a layer from the results */
  await input.fill('orb');
  await page.waitForSelector('.el-group[data-group="waves"]:not([hidden]) .el-item', { timeout: 30000 });
  const n0 = (await h.layers(page)).length;
  await page.locator('.el-group[data-group="waves"] .el-item').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0, { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['decorative layers: waves, blobs, gradient orbs and patterns are added as layers with a sensible size; the switch sets the background'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const last = () => page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const l = ls[ls.length - 1]; const d = window.LEStudio.doc(); return { type: l.type, gen: l.gen ? { type: l.gen.type, role: l.gen.role, clear: l.gen.clear } : null, fill: l.fill && l.fill.type, w: l.w, h: l.h, x: l.x, y: l.y, locked: !!l.locked, W: d.width, H: d.height, sel: window.LEStudio.scene.selection ? window.LEStudio.scene.selection() : null, bg: d.background }; });
  /* Waves & shapes: a blob */
  await page.evaluate(() => window.LEStudioPanels._elApi.open('waves'));
  await page.waitForSelector('.pk-page.is-top .el-item[data-el-id="gen:blob"]', { timeout: 20000 });
  h.assert(await page.locator('.pk-page.is-top .el-mode [role="tab"]').count() === 2, 'the tap switch: element or background');
  await page.locator('.pk-page.is-top .el-item[data-el-id="gen:blob"]').click();
  let l = await last();
  h.assert(l.type === 'svg' && l.gen && l.gen.type === 'blob' && l.gen.role === 'el', 'a blob layer: ' + JSON.stringify(l));
  h.assert(!l.locked && l.w < l.W && l.w >= l.W * 0.3 && Math.abs(l.x + l.w / 2 - l.W / 2) < 2, 'a sensible size, centred, not locked: ' + JSON.stringify(l));
  /* Gradient orbs: the blurry blobs, see-through, as a layer */
  await page.locator('.pk-page.is-top .el-item[data-el-id^="gen:blurblobs-orb"]').first().click();
  l = await last();
  h.assert(l.gen && l.gen.type === 'blurblobs' && l.gen.clear === true && l.gen.role === 'el', 'an orb layer: ' + JSON.stringify(l));
  /* Layered waves as a layer: only the waves (see-through backdrop) */
  await page.locator('.pk-page.is-top .el-item[data-el-id="gen:waves"]').click();
  l = await last();
  h.assert(l.gen && l.gen.type === 'waves' && l.gen.clear === true && l.gen.role === 'el' && l.w < l.W, 'waves as an element: ' + JSON.stringify(l));
  /* It is an ordinary layer: opacity, blend, rotation */
  await page.evaluate(() => { const c = window.LEStudio, ls = c.scene.layers(), id = ls[ls.length - 1].id; c.patch(id, { opacity: 0.5, blend: 'multiply', rotation: 20 }); });
  const o = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const x = ls[ls.length - 1]; return [x.opacity, x.blend, x.rotation]; });
  h.assert.equal(o.join(','), '0.5,multiply,20', 'opacity, blend, rotation');
  /* The switch: as the background */
  await page.locator('.pk-page.is-top .el-mode [role="tab"]').nth(1).click();
  const n1 = (await h.layers(page)).length;
  await page.locator('.pk-page.is-top .el-item[data-el-id="gen:peaks"]').click();
  const bgl = await page.evaluate(() => window.LEStudio.scene.layers().filter((x) => x.gen && x.gen.role === 'bg').map((x) => x.gen.type));
  h.assert(bgl.includes('peaks'), 'as the background: ' + bgl);
  await page.locator('.pk-page.is-top .el-mode [role="tab"]').nth(0).click();
  /* Patterns: a patterned rectangle, not the page background */
  await page.locator('#sx-panel-head .pk-back').click();
  await page.evaluate(() => window.LEStudioPanels._elApi.open('patterns'));
  await page.waitForSelector('.pk-page.is-top .el-item[data-el-id^="pat:"]', { timeout: 20000 });
  const bg0 = JSON.stringify((await last()).bg);
  await page.locator('.pk-page.is-top .el-item[data-el-id^="pat:"]').first().click();
  l = await last();
  h.assert(l.type === 'shape' && l.fill === 'pattern' && l.w < l.W && Math.abs(l.w - Math.min(l.W, l.H) * 0.6) < 2, 'a patterned rectangle: ' + JSON.stringify(l));
  h.assert.equal(JSON.stringify(l.bg), bg0, 'the background is untouched');
  h.assert.noErrors(page);
};

cases['Waves & shapes panel and Background › Patterns: "As an element" next to "As the background"'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.openPanel(page, 'generate');
  await page.waitForSelector('.sxw-tap [role="tab"]', { timeout: 20000 });
  await page.locator('.sxw-tap [role="tab"]', { hasText: 'As an element' }).click();
  await page.locator('.sxw-tile[data-gen="squiggle"]').first().click();
  let l = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const x = ls[ls.length - 1]; return { gen: x.gen && x.gen.role, type: x.gen && x.gen.type, w: x.w, W: window.LEStudio.doc().width }; });
  h.assert(l.gen === 'el' && l.type === 'squiggle' && l.w < l.W, 'the generator adds an element: ' + JSON.stringify(l));
  await h.openPanel(page, 'background', { tab: 'patterns' });
  await page.waitForSelector('.sxp-tap [role="tab"]', { timeout: 20000 });
  await page.locator('.sxp-tap [role="tab"]', { hasText: 'As an element' }).click();
  await page.waitForSelector('.sxp-grid .sxp-tile:not(.sxp-gtile)', { timeout: 20000 });
  const n0 = (await h.layers(page)).length;
  await page.locator('.sxp-grid .sxp-tile:not(.sxp-gtile)').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0, { timeout: 10000 });
  l = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const x = ls[ls.length - 1]; return { n: ls.length, fill: x.fill && x.fill.type, bg: window.LEStudio.doc().background }; });
  h.assert(l.n === n0 + 1 && l.fill === 'pattern' && !(l.bg.spec && l.bg.spec.kind === 'motif'), 'the pattern is an element: ' + JSON.stringify(l).slice(0, 200));
  h.assert.noErrors(page);
};

cases['phone: rows fit at 360 px, a category page has no sideways scroll, a swipe right goes back'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  h.assert(await h.noOverflow(page), 'no sideways scroll on the home');
  const big = await page.evaluate(() => [...document.querySelectorAll('.el-row .el-cat, .el-row .pk-shelf-more')].filter((n) => n.getClientRects().length).every((n) => n.getBoundingClientRect().height >= 43));
  h.assert(big, 'row targets are 44 px');
  await page.evaluate(() => window.LEStudioPanels._elApi.open('illustrations'));
  await page.waitForSelector('.pk-page.is-top .pk-shelf .el-item', { timeout: 20000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll in a category');
  await page.evaluate(() => {
    const t = document.querySelector('.pk-page.is-top .el-desc') || document.querySelector('.pk-page.is-top .pk-shelf-h');
    const r = t.getBoundingClientRect(), x0 = r.left + 10, y0 = r.top + 6;
    const mk = (x, y) => new Touch({ identifier: 1, target: t, clientX: x, clientY: y });
    t.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x0, y0)], changedTouches: [mk(x0, y0)] }));
    for (let i = 1; i <= 6; i++) t.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [mk(x0 + i * 25, y0 + 2)], changedTouches: [mk(x0 + i * 25, y0 + 2)] }));
    t.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x0 + 150, y0 + 2)] }));
  });
  await page.waitForTimeout(150);
  const w = await where(page);
  h.assert(w.depth === 0 && w.opts.tab === 'all', 'swiped back home: ' + JSON.stringify(w));
  h.assert.noErrors(page);
};

module.exports = cases;

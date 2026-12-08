/* Elements › Icons panel (le-studio-icons.js, docs/PANEL-UX.md "Icons panel"): the quick style strip and the grouped style
   picker (remembered across reloads), a row per category with See all (drill-in pages, several deep), the search order
   (this style → same icons in other styles → Lucide → Phosphor → emoji) with counts, typos and synonyms, See all for
   results, the empty state, colour and line weight for selected icons, the hover preview, keyboard and drag. */
'use strict';

async function iconsPage(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements', { tab: 'icons' });
  await ready(page);
  return page;
}
async function ready(page) {
  await page.waitForSelector('#sx-panel-body .sx-wi-qs .sx-wi-st', { timeout: 25000 });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sx-wi-qs .sx-wi-st.is-ready').length === 34 &&
    document.querySelectorAll('#sx-panel-body [data-group="popular"] .sx-wi-tile.is-ready').length === 12, null, { timeout: 30000 });
}
const SEARCH = '#sx-panel-body > .pk-page.is-top > .sx-sticky.is-icons .sx-search input';
async function search(page, q) {
  await page.fill(SEARCH, q);
  await page.waitForFunction((qq) => { const s = document.querySelector('#sx-panel-body .sx-wi.is-search .sx-wi-count'); return s && s.isConnected && !document.querySelector('#sx-panel-body .sx-wi-main .is-loading') && (s.textContent.indexOf(qq) >= 0 || document.querySelector('#sx-panel-body .sx-wi-main .pk-empty')); }, q, { timeout: 30000 });
}
const groups = (page) => page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sx-wi-main > section[data-group]')].filter((s) => !s.hidden).map((s) => s.getAttribute('data-group')));
const undoDepth = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const layerCount = (page) => page.evaluate(() => window.LEStudio.scene.layers().length);

module.exports = {
  'style strip and grouped picker: the picked style is remembered after a reload': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    const r = await page.evaluate(() => {
      const chips = [...document.querySelectorAll('#sx-panel-body > .pk-page.is-top > .sx-sticky.is-icons .sx-wi-qs .sx-wi-st')];
      const box = (s) => { const n = document.querySelector(s); const b = n.getBoundingClientRect(); return { w: b.width, h: b.height }; };
      return { n: chips.length, first: chips[0].getAttribute('data-id'), sel: chips.filter((c) => c.getAttribute('aria-selected') === 'true').map((c) => c.getAttribute('data-id')), chip: box('.sx-wi-qs .sx-wi-st'),
        all: document.querySelector('.sx-wi-qs-all').getAttribute('aria-label'), oldHero: !!document.querySelector('.sx-wi-show') };
    });
    h.assert.equal(r.n, 34, 'all 34 styles in the strip, in the sticky region');
    h.assert.equal(r.first, 'line', 'the current style first');
    h.assert.equal(r.sel.join(), 'line', 'one selected: ' + r.sel);
    h.assert(r.chip.h >= 32 && r.chip.h <= 40, 'a compact chip, not a hero: ' + JSON.stringify(r.chip));
    h.assert(!r.oldHero && /34/.test(r.all), 'no 240 px carousel; the picker button names the count: ' + r.all);

    /* The picker: a drill-in page of grouped style cards, the same four icons in each. */
    await page.click('#sx-panel-body .sx-wi-qs-all');
    await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .pk-page.is-top .sx-wi-sc.is-ready').length === 34, null, { timeout: 20000 });
    const pk = await page.evaluate(() => ({
      groups: [...document.querySelectorAll('.pk-page.is-top .sx-wi-pkg h3')].map((x) => x.textContent),
      imgs: [...document.querySelectorAll('.pk-page.is-top .sx-wi-sc')].every((b) => [...b.querySelectorAll('img')].filter((i) => /^blob:/.test(i.src)).length === 4),
      back: !!document.querySelector('#sx-panel-head .pk-back'), title: (document.querySelector('#sx-panel-head h2') || {}).textContent,
      focus: document.activeElement && document.activeElement.getAttribute('data-id')
    }));
    h.assert(pk.groups.length >= 6 && pk.groups.includes('3D & glass') && pk.groups.includes('Holidays') && pk.groups.includes('Hand-drawn & illustrated'), 'grouped: ' + pk.groups);
    h.assert(pk.imgs, 'every card shows the same four icons in its style');
    h.assert(pk.back && /Icon styles/.test(pk.title), 'a page with Back: ' + pk.title);
    h.assert.equal(pk.focus, 'line', 'focus on the current style');
    await page.click('#sx-panel-body .pk-page.is-top .sx-wi-sc[data-id="clay"]');
    await page.waitForFunction(() => window.LE.pk.depth(document.getElementById('sx-panel-body')) === 1 && document.querySelector('.pk-page.is-top .sx-wi-qs .sx-wi-st[data-id="clay"][aria-selected="true"]'), null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll('[data-group="popular"] .sx-wi-tile[data-style="clay"].is-ready').length === 12, null, { timeout: 20000 });
    h.assert(/Clay/.test(await page.getAttribute(SEARCH, 'placeholder')), 'search names the style');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('le-studio-wi')));
    h.assert(saved.style === 'clay' && saved.recentStyles[0] === 'line', 'saved: ' + JSON.stringify(saved));

    /* A quick switch from the strip (no page). */
    await page.click('.sx-wi-qs .sx-wi-st[data-id="sticker"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-group="popular"] .sx-wi-tile[data-style="sticker"]').length === 12);

    await page.reload();
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'icons' }));
    await ready(page);
    const after = await page.evaluate(() => [...document.querySelectorAll('.sx-wi-qs .sx-wi-st')].slice(0, 3).map((b) => b.getAttribute('data-id') + (b.getAttribute('aria-selected') === 'true' ? '*' : '')));
    h.assert.equal(after.join(), 'sticker*,clay,line', 'remembered, then the recent styles: ' + after);
    h.assert.equal(await page.locator('[data-group="popular"] .sx-wi-tile[data-style="sticker"]').count(), 12, 'popular icons in the remembered style');
    h.assert.noErrors(page, [/404/]);
  },

  'categories: one row each with See all, which drills into the category; Back works several pages deep': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    const r = await page.evaluate(() => {
      const secs = [...document.querySelectorAll('#sx-panel-body .sx-wi-main > section[data-group="cat"]')];
      const rows = secs.map((s) => { const vis = [...s.querySelectorAll('.sx-wi-tiles.is-row .sx-tile')].filter((t) => !t.hidden); return { n: vis.length, tops: new Set(vis.map((t) => t.offsetTop)).size, more: !!s.querySelector('.sx-wi-more'), count: s.querySelector('.sx-wi-n').textContent }; });
      const order = [...document.querySelectorAll('#sx-panel-body .sx-wi-main > section[data-group]')].map((s) => s.getAttribute('data-group'));
      return { n: secs.length, rows, order, folds: [...document.querySelectorAll('#sx-panel-body .sx-wi details.le-fold')].map((f) => f.getAttribute('data-le-fold')) };
    });
    h.assert(r.n >= 30, 'a row per category: ' + r.n);
    h.assert(r.rows.every((x) => x.n >= 3 && x.tops === 1 && x.more && /^\d+$/.test(x.count)), 'one full row, a count and See all each: ' + JSON.stringify(r.rows.slice(0, 3)));
    h.assert.equal(r.order[0], 'popular', 'Popular first (no recent icons yet): ' + r.order.slice(0, 3));
    h.assert(r.order.indexOf('lucide') > r.order.lastIndexOf('cat') && r.order.indexOf('phosphor') > r.order.indexOf('lucide'), 'Lucide and Phosphor after the categories: ' + r.order.slice(-3));
    h.assert(!r.folds.includes('icons.categories') && r.folds.includes('icons.color') && r.folds.includes('icons.offline'), 'categories are not folded away; colour and offline are: ' + r.folds);

    const total = await page.evaluate(() => window.LE.assets.withiconsCategories().find((x) => x.id === 'food').count);
    await page.click('#sx-panel-body section[data-cat="food"] .sx-wi-more');
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-page[data-cat="food"] .sx-wi-tile', { timeout: 15000 });
    const pg = await page.evaluate(() => ({
      n: document.querySelectorAll('.pk-page.is-top .sx-wi-page[data-cat="food"] .sx-wi-tile').length,
      title: document.querySelector('#sx-panel-head h2').textContent,
      ph: document.querySelector('.pk-page.is-top .pk-search input').placeholder,
      strip: !!document.querySelector('.pk-page.is-top .pk-sticky .sx-wi-qs'),
      depth: window.LE.pk.depth(document.getElementById('sx-panel-body'))
    }));
    h.assert.equal(pg.n, total, 'every food icon on the page');
    h.assert(/Food/.test(pg.title) && /food/i.test(pg.ph) && pg.strip && pg.depth === 2, 'titled, scoped search, the style strip: ' + JSON.stringify(pg));
    await page.waitForFunction(() => document.querySelectorAll('.pk-page.is-top .sx-wi-tile.is-ready').length >= 8, null, { timeout: 20000 });

    /* A typo in the page search still finds it. */
    await page.fill('#sx-panel-body .pk-page.is-top .pk-search input', 'piza');
    await page.waitForFunction(() => document.querySelector('.pk-page.is-top .sx-wi-tile[data-name="pizza"]') && document.querySelectorAll('.pk-page.is-top .sx-wi-tile').length < 20, null, { timeout: 5000 });

    /* Second page from the first (the style picker), then Back twice. */
    await page.click('#sx-panel-body .pk-page.is-top .sx-wi-qs-all');
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-sc');
    h.assert.equal(await page.evaluate(() => window.LE.pk.depth(document.getElementById('sx-panel-body'))), 3, 'two pages deep (under Elements › Icons)');
    await page.keyboard.press('Alt+ArrowLeft');
    await page.waitForFunction(() => window.LE.pk.depth(document.getElementById('sx-panel-body')) === 2 && document.querySelector('.pk-page.is-top .sx-wi-page[data-cat="food"]'));
    await page.click('#sx-panel-head .pk-back');
    await page.waitForFunction(() => window.LE.pk.depth(document.getElementById('sx-panel-body')) === 1);
    h.assert(await page.evaluate(() => document.activeElement && document.activeElement.closest('section[data-cat="food"]') !== null), 'focus returns to See all');

    /* Add from a category page. */
    await page.click('#sx-panel-body section[data-cat="food"] .sx-wi-more');
    await page.waitForFunction(() => document.querySelectorAll('.pk-page.is-top .sx-wi-tile.is-ready').length >= 4, null, { timeout: 20000 });
    const n0 = await layerCount(page);
    await page.locator('.pk-page.is-top .sx-wi-tile.is-ready').first().click();
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0, { timeout: 10000 });
    h.assert(/^withicons:line\//.test(await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); return ls[ls.length - 1].assetId; })), 'added in the current style');
    h.assert(await page.isVisible('.pk-page.is-top .sx-wi-page[data-cat="food"]'), 'adding keeps the page open');
    h.assert.noErrors(page, [/404/]);
  },

  'search order: the selected style first, then the same icons in other styles, then Lucide, Phosphor and emoji': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    await page.click('.sx-wi-qs .sx-wi-st[data-id="solid"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-group="popular"] .sx-wi-tile[data-style="solid"]').length === 12);
    await search(page, 'heart');
    const order = await groups(page);
    h.assert.equal(order.join(), 'style,other-styles,lucide,phosphor,emoji', 'groups in order: ' + order);
    const r = await page.evaluate(() => {
      const g = (id) => document.querySelector('.sx-wi-main > section[data-group="' + id + '"]');
      return {
        style: [...g('style').querySelectorAll('.sx-wi-tile')].map((t) => t.getAttribute('data-style')),
        styleTitle: g('style').querySelector('h3').textContent,
        first: g('style').querySelector('.sx-wi-tile').getAttribute('data-name'),
        others: [...g('other-styles').querySelectorAll('.sx-wi-orow')].map((x) => x.getAttribute('data-style')),
        packs: ['lucide', 'phosphor', 'emoji'].map((id) => [...g(id).querySelectorAll('.sx-tile[data-id]')].every((t) => t.getAttribute('data-id').indexOf(id + ':') === 0) && g(id).querySelectorAll('.sx-tile[data-id]').length > 0),
        counts: ['style', 'lucide', 'phosphor', 'emoji'].map((id) => g(id).querySelector('.sx-wi-n').textContent),
        status: document.querySelector('.sx-wi-main .sx-wi-count').textContent,
        mores: [...document.querySelectorAll('.sx-wi-main > section .sx-wi-more')].length
      };
    });
    h.assert(r.style.length > 0 && r.style.every((s) => s === 'solid') && r.styleTitle === 'Solid', 'first group in the selected style: ' + JSON.stringify(r.style.slice(0, 3)));
    h.assert.equal(r.first, 'heart', 'the exact match first');
    h.assert(r.others.length === 4 && !r.others.includes('solid') && r.others[0] === 'line', 'other styles (the recent one first): ' + r.others);
    h.assert(r.packs.every(Boolean), 'each pack group holds its own icons: ' + r.packs);
    h.assert(r.counts.every((x) => /^\d[\d,+]*$/.test(x)), 'counts: ' + r.counts);
    h.assert(/results for “heart”/.test(r.status), 'total count: ' + r.status);
    h.assert(r.mores >= 3, 'See all on the groups: ' + r.mores);

    /* See all on the style group: every result on a page. */
    const n = await page.evaluate(() => parseInt(document.querySelector('.sx-wi-main > section[data-group="style"] .sx-wi-n').textContent, 10));
    if (n > 12) {
      await page.click('.sx-wi-main > section[data-group="style"] .sx-wi-more');
      await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-page[data-kind="style"] .sx-wi-tile');
      h.assert.equal(await page.locator('.pk-page.is-top .sx-wi-page[data-kind="style"] .sx-wi-tile').count(), n, 'all ' + n + ' results');
      await page.keyboard.press('Alt+ArrowLeft');
    }
    /* See all on other styles: every other style. */
    await page.click('.sx-wi-main > section[data-group="other-styles"] .sx-wi-more');
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-page[data-kind="styles"] .sx-wi-orow');
    h.assert.equal(await page.locator('.pk-page.is-top .sx-wi-page[data-kind="styles"] .sx-wi-orow').count(), 33, 'the 33 other styles');
    await page.locator('.pk-page.is-top .sx-wi-orow[data-style="clay"] .sx-wi-tile').first().waitFor();
    await page.click('#sx-panel-head .pk-back');
    /* See all on emoji. */
    await page.waitForSelector('.sx-wi-main > section[data-group="emoji"] .sx-wi-more', { timeout: 5000 }).catch(() => {});
    if (await page.locator('.sx-wi-main > section[data-group="emoji"] .sx-wi-more').count()) {
      await page.click('.sx-wi-main > section[data-group="emoji"] .sx-wi-more');
      await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-page[data-kind="emoji"] .sx-tile[data-id^="emoji:"]', { timeout: 15000 });
      await page.keyboard.press('Alt+ArrowLeft');
    }

    /* "Use" in an other-styles row makes it the style, and the search follows. */
    await page.click('.sx-wi-main .sx-wi-orow[data-style="line"] .sx-wi-use');
    await page.waitForFunction(() => { const t = document.querySelector('.sx-wi-main > section[data-group="style"] .sx-wi-tile'); return t && t.getAttribute('data-style') === 'line'; });
    h.assert.noErrors(page, [/404/]);
  },

  'search understands typos and synonyms, and suggests words when nothing matches': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    await search(page, 'house');
    h.assert(await page.locator('.sx-wi-main > section[data-group="style"] .sx-wi-tile[data-name="home"]').count() > 0, 'house finds home');
    await search(page, 'hart');
    const typo = await page.evaluate(() => ({ heart: !!document.querySelector('.sx-wi-main > section[data-group="style"] .sx-wi-tile[data-name="heart"]'), fix: (document.querySelector('.sx-wi-fix') || {}).textContent || '' }));
    h.assert(typo.heart, 'hart finds heart: ' + JSON.stringify(typo));
    await search(page, 'rocekt');
    h.assert(await page.locator('.sx-wi-main > section[data-group="style"] .sx-wi-tile[data-name="rocket"]').count() > 0, 'swapped letters find rocket');
    await search(page, 'qqxzvw');
    await page.waitForSelector('.sx-wi-main .pk-empty', { timeout: 20000 });
    const e = await page.evaluate(() => ({ text: document.querySelector('.sx-wi-main .pk-empty').textContent, links: [...document.querySelectorAll('.sx-wi-main .pk-empty .pk-link')].map((a) => a.textContent) }));
    h.assert(/qqxzvw/.test(e.text) && e.links.length === 3, 'empty state with three suggestions: ' + JSON.stringify(e));
    await page.click('.sx-wi-main .pk-empty .pk-link');
    await page.waitForFunction((w) => document.querySelector('#sx-panel-body > .pk-page.is-top > .sx-sticky.is-icons .sx-search input').value === w, e.links[0]);
    await page.waitForSelector('.sx-wi-main > section[data-group]:not([hidden]) .sx-tile', { timeout: 20000 });
    /* Clearing the search brings the home back. */
    await page.fill(SEARCH, '');
    await page.waitForSelector('.sx-wi-main > section[data-group="popular"]', { timeout: 5000 });
    h.assert.noErrors(page, [/404/]);
  },

  'a selected icon: colour and line weight in one undo step each; hover shows a larger preview': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    /* Hover preview, next to the panel. */
    await page.hover('[data-group="popular"] .sx-wi-tile[data-name="star"]');
    await page.waitForSelector('.sx-wi-peek.is-on', { timeout: 3000 });
    const pv = await page.evaluate(() => {
      const p = document.querySelector('.sx-wi-peek'), r = p.getBoundingClientRect(), pr = document.getElementById('sx-panel-body').getBoundingClientRect();
      const t = document.querySelector('[data-group="popular"] .sx-wi-tile[data-name="star"]').getBoundingClientRect();
      return { w: r.width, tile: t.width, left: r.left, panel: pr.right, name: p.querySelector('b').textContent, src: /^blob:/.test(p.querySelector('img').src) };
    });
    h.assert(pv.w > pv.tile * 1.8 && pv.left >= pv.panel && pv.name === 'Star' && pv.src, 'a larger preview beside the panel: ' + JSON.stringify(pv));
    await page.mouse.move(900, 860);
    await page.waitForFunction(() => !document.querySelector('.sx-wi-peek.is-on'));

    const n0 = await layerCount(page);
    await page.click('[data-group="popular"] .sx-wi-tile[data-name="heart"]');
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0);
    const id = await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); return ls[ls.length - 1].id; });
    await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
    await page.waitForTimeout(150);
    await page.waitForFunction(() => !(window.LE.modules && window.LE.modules.list().some((m) => m.state === 'loading')), null, { timeout: 20000 });
    await page.evaluate(() => window.LEStudio.cmd('swapStyle'));
    await page.waitForSelector('.sx-wis-look .pk-sw[data-c="#ef4444"]', { timeout: 10000 });
    const d0 = await undoDepth(page);
    await page.click('.sx-wis-look .pk-sw[data-c="#ef4444"]');
    await page.waitForFunction((i) => /#ef4444/i.test(window.LEStudio.L(i).svg), id);
    h.assert.equal(await undoDepth(page), d0 + 1, 'one undo step for the colour');
    await page.waitForSelector('.sx-wis-look .pk-slider input[type=range]');
    await page.evaluate(() => {
      const r = document.querySelector('.sx-wis-look .pk-slider input[type=range]');
      [1.25, 2, 2.5].forEach((v) => { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); });
      r.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const l = await page.evaluate((i) => { const x = window.LEStudio.L(i); return { sw: x.strokeWidth, svg: /stroke-width="2.5"/.test(x.svg), red: /#ef4444/i.test(x.svg) }; }, id);
    h.assert(l.sw === 2.5 && l.svg && l.red, 'heavier lines, colour kept: ' + JSON.stringify(l));
    h.assert.equal(await undoDepth(page), d0 + 2, 'one undo step for the whole drag');
    await page.evaluate(() => window.LEStudio.cmd('undo'));
    h.assert(await page.evaluate((i) => window.LEStudio.L(i).strokeWidth == null && !/stroke-width="2.5"/.test(window.LEStudio.L(i).svg), id), 'undo restores the weight');
    h.assert.noErrors(page, [/404/]);
  },

  'keyboard: arrows move through a grid and Enter adds; dragging a tile onto the page drops it there': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    await page.focus('[data-group="popular"] .sx-wi-tile[data-name="heart"]');
    await page.keyboard.press('ArrowRight');
    h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-name')), 'star', 'ArrowRight moves');
    await page.keyboard.press('ArrowLeft');
    h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-name')), 'heart', 'ArrowLeft moves back');
    const n0 = await layerCount(page);
    await page.keyboard.press('Enter');
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0);
    /* Drag and drop with a real DataTransfer. */
    const r = await page.evaluate(async () => {
      const c = window.LEStudio, t = document.querySelector('[data-group="popular"] .sx-wi-tile[data-name="rocket"]');
      const dt = new DataTransfer();
      t.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      const sr = c.E.stage.getBoundingClientRect(), x = sr.left + sr.width * 0.3, y = sr.top + sr.height * 0.35;
      c.E.stage.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
      c.E.stage.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
      for (let i = 0; i < 50; i++) { const ls = c.scene.layers(); const l = ls[ls.length - 1]; if (l.assetId === 'withicons:line/rocket') return { ok: true, n: ls.length }; await new Promise((res) => setTimeout(res, 100)); }
      return { ok: false, types: dt.types };
    });
    h.assert(r.ok, 'dropped onto the page: ' + JSON.stringify(r));
    h.assert.noErrors(page, [/404/]);
  },

  'recently used icons come first, in the style they were added in': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base);
    await page.click('.sx-wi-qs .sx-wi-st[data-id="duo"]');
    await page.waitForFunction(() => document.querySelectorAll('[data-group="popular"] .sx-wi-tile[data-style="duo"].is-ready').length === 12, null, { timeout: 20000 });
    const n0 = await layerCount(page);
    await page.click('[data-group="popular"] .sx-wi-tile[data-name="crown"]');
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n0);
    await page.evaluate(() => { const c = window.LEStudio; c.scene.select([]); c.renderPanel(true); });
    await page.waitForSelector('.sx-wi-main > section[data-group="recent"] .sx-wi-tile[data-name="crown"][data-style="duo"]', { timeout: 15000 });
    h.assert.equal(await page.evaluate(() => document.querySelector('.sx-wi-main > section[data-group]').getAttribute('data-group')), 'recent', 'Recently used is the first section');
    h.assert.noErrors(page, [/404/]);
  },

  'phone 360: the strip, rows and pages fit with no sideways scroll; touch-size chips': async ({ browser, base, h }) => {
    const page = await iconsPage(h, browser, base, 'small');
    const r = await page.evaluate(() => ({ chip: document.querySelector('.sx-wi-qs .sx-wi-st').getBoundingClientRect().height, all: document.querySelector('.sx-wi-qs-all').getBoundingClientRect().height }));
    h.assert(r.chip >= 44 && r.all >= 44, '44 px targets: ' + JSON.stringify(r));
    h.assert(await h.noOverflow(page), 'no sideways scroll on the home');
    await page.locator('#sx-panel-body section[data-cat="travel"] .sx-wi-more').scrollIntoViewIfNeeded();
    await page.locator('#sx-panel-body section[data-cat="travel"] .sx-wi-more').tap();
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-wi-page[data-cat="travel"] .sx-wi-tile');
    h.assert(await h.noOverflow(page), 'no sideways scroll on a category page');
    h.assert.noErrors(page, [/404/]);
  }
};

/* Icons: Elements › Icons first view, and instant switching between the 34 withicons styles (docs/HANDOFF.md "withicons data").
   The style switcher previews on the canvas without an undo step, applies as one step, Esc goes back; several icons, the
   whole page, Lucide/Phosphor twins and "swap icon" work the same way; after warm-up a preview needs no network. */
'use strict';

async function iconsTab(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements', { tab: 'icons' });
  await page.waitForSelector('.sx-wi-qs', { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll('.sx-wi-st.is-ready').length === 34 && document.querySelectorAll('[data-group="popular"] .sx-wi-tile.is-ready').length >= 12, null, { timeout: 30000 });
  return page;
}
/* Adds withicons icons through the panel (the same path a person uses) and returns their layer ids. */
async function addIcons(page, names) {
  const ids = [];
  for (const n of names) {
    const before = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.evaluate((name) => document.querySelector('[data-group="popular"] .sx-wi-tile[data-name="' + name + '"]').click(), n);
    await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, before, { timeout: 10000 });
    ids.push(await page.evaluate(() => { const ls = window.LEStudio.scene.layers(); return ls[ls.length - 1].id; }));
  }
  return ids;
}
async function openSwitcher(page, ids) {
  await page.evaluate((list) => { window.LEStudio.scene.select(list); }, ids);
  await page.waitForTimeout(150);
  /* A module that finishes loading redraws the open panel (and its focus); start once loading is quiet. */
  await page.waitForFunction(() => !(window.LE.modules && window.LE.modules.list().some((m) => m.state === 'loading')), null, { timeout: 20000 });
  await page.evaluate(() => window.LEStudio.cmd('swapStyle'));
  await page.waitForSelector('.sx-wis-grid', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('.sx-wis-t.is-ready').length >= 34, null, { timeout: 30000 });
  await page.waitForTimeout(150);
}
const asset = (page, id) => page.evaluate((i) => window.LEStudio.L(i).assetId, id);
const undoDepth = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);

module.exports = {
  'first view: big search, a quick style strip in the sticky region, large popular tiles, a row per category; secondary groups in folds': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const r = await page.evaluate(() => {
      const box = (s) => { const n = document.querySelector(s); const b = n.getBoundingClientRect(); return { w: b.width, h: b.height }; };
      const folds = [...document.querySelectorAll('.sx-wi details.le-fold')];
      return {
        styles: document.querySelectorAll('.sx-sticky.is-icons .sx-wi-qs .sx-wi-st').length,
        names: [...document.querySelectorAll('.sx-wi-st b')].map((b) => b.textContent),
        selected: document.querySelectorAll('.sx-wi-st[aria-selected="true"]').length,
        tiles: document.querySelectorAll('[data-group="popular"] .sx-wi-tile').length,
        cats: document.querySelectorAll('[data-group="cat"]').length,
        tile: box('[data-group="popular"] .sx-wi-tile'), search: box('.sx-sticky.is-icons .sx-search input'),
        placeholder: document.querySelector('.sx-sticky.is-icons .sx-search input').placeholder,
        folds: folds.map((f) => f.getAttribute('data-le-fold')), open: folds.filter((f) => f.open).length,
        helps: [...document.querySelectorAll('.sx-wi-st')].every((b) => /^icons\.style\./.test(b.getAttribute('data-le-help') || '')),
        hidden: [...document.querySelectorAll('.sxp-entry, .sx-el-chart')].every((n) => n.offsetParent === null)
      };
    });
    h.assert.equal(r.styles, 34, 'all 34 styles in the quick strip');
    h.assert(r.names.includes('Clay') && r.names.includes('Soft 3D') && r.names.includes('Lunar New Year'), 'style names: ' + r.names.join(', '));
    h.assert.equal(r.selected, 1, 'one style is selected');
    h.assert.equal(r.tiles, 12, 'a small set of popular icons');
    h.assert(r.cats >= 30, 'a row per category: ' + r.cats);
    h.assert(r.tile.w >= 64, 'large tiles: ' + JSON.stringify(r.tile));
    h.assert(r.search.h >= 44 && /Search 1,000/.test(r.placeholder), 'big search: ' + JSON.stringify(r.search) + ' ' + r.placeholder);
    h.assert(['icons.color', 'icons.offline'].every((f) => r.folds.includes(f)) && !r.folds.includes('icons.categories'), 'folds: ' + r.folds);
    h.assert.equal(r.open, 0, 'every fold starts closed');
    h.assert(r.helps, 'every style has an explainer id');
    h.assert(r.hidden, 'All-tab entry cards are not on the Icons tab');
    const help = await page.evaluate(() => fetch('../assets/data/help/icons.json').then((x) => x.json()));
    const ids = await page.evaluate(() => [...new Set([...document.querySelectorAll('#sx-panel-body [data-le-help^="icons."]')].map((n) => n.getAttribute('data-le-help')))]);
    h.assert(ids.length >= 38 && ids.every((i) => help[i] && help[i].title && help[i].short && help[i].long), 'help text for every option: ' + ids.filter((i) => !help[i]));
    h.assert.noErrors(page);
  },

  'picking a style redraws the popular grid in it at once, and never downloads a whole heavy style pack': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const reqs = [];
    page.on('request', (q) => { if (/withicons/.test(q.url())) reqs.push(q.url()); });
    const sel = '[data-group="popular"] .sx-wi-tile[data-name="heart"]';
    const before = await page.evaluate((s) => document.querySelector(s + ' img').src, sel);
    const t = await page.evaluate(() => { const t0 = performance.now(); document.querySelector('.sx-wi-st[data-id="clay"]').click(); return performance.now() - t0; });
    const after = await page.evaluate((s) => ({ src: document.querySelector(s + ' img').src, ready: document.querySelectorAll('[data-group="popular"] .sx-wi-tile.is-ready').length, ph: document.querySelector('.sx-sticky.is-icons .sx-search input').placeholder }), sel);
    h.assert(after.src !== before && after.ready === 12, 'grid redrawn: ' + JSON.stringify(after));
    h.assert(/Clay/.test(after.ph), 'search follows the style: ' + after.ph);
    h.assert(t < 250, 'style pick took ' + Math.round(t) + ' ms');
    await page.waitForTimeout(800);
    /* The category rows below draw from small one-icon files as they come into view: never the 8 MB Clay pack. */
    h.assert(reqs.every((u) => /\/across\/[\w-]+\.json\.gz/.test(u)), 'only per-icon files: ' + reqs.filter((u) => !/\/across\//.test(u)));
    /* New icons come in the picked style. */
    const [id] = await addIcons(page, ['star']);
    h.assert.equal(await asset(page, id), 'withicons:clay/star');
    h.assert.noErrors(page);
  },

  'the switcher shows the selected icon in all 34 styles; hover previews, Esc reverts, no undo step': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const [id] = await addIcons(page, ['rocket']);
    await openSwitcher(page, [id]);
    const r = await page.evaluate(() => ({
      n: document.querySelectorAll('.sx-wis-t').length,
      cur: document.querySelector('.sx-wis-t[aria-selected="true"]').getAttribute('data-style'),
      imgs: [...document.querySelectorAll('.sx-wis-t img')].every((i) => /^blob:/.test(i.src)),
      focus: document.activeElement && document.activeElement.getAttribute('data-style')
    }));
    h.assert.equal(r.n, 34, 'all 34 styles of this icon');
    h.assert.equal(r.cur, 'line', 'current style marked');
    h.assert(r.imgs, 'every style drawn');
    h.assert.equal(r.focus, 'line', 'focus on the current style');
    const depth = await undoDepth(page);
    await page.locator('.sx-wis-t[data-style="clay"]').hover();
    await page.waitForTimeout(120);
    h.assert.equal(await asset(page, id), 'withicons:clay/rocket', 'hover previews on the canvas');
    h.assert.equal(await undoDepth(page), depth, 'a preview is not an undo step');
    h.assert(await page.evaluate(() => window.LEStudio.S.silent === true), 'nothing is saved while previewing');
    await page.locator('.sx-wis-t[data-style="glass"]').hover();
    await page.waitForTimeout(80);
    h.assert.equal(await asset(page, id), 'withicons:glass/rocket', 'moving on previews the next style');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    h.assert.equal(await asset(page, id), 'withicons:line/rocket', 'Esc puts it back');
    h.assert.equal(await undoDepth(page), depth, 'still no undo step');
    h.assert(await page.evaluate(() => window.LEStudio.S.silent === false && window.LEStudio.sel().length === 1), 'saving resumes; the icon stays selected');
    /* Keyboard: arrows preview, Enter applies. */
    await page.locator('.sx-wis-t[data-style="line"]').focus();
    await page.mouse.move(900, 860);
    const x0 = await page.evaluate((i) => window.LEStudio.L(i).x, id);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(60);
    h.assert.equal(await asset(page, id), 'withicons:solid/rocket', 'arrow key previews');
    h.assert.equal(await page.evaluate((i) => window.LEStudio.L(i).x, id), x0, 'the arrow key does not nudge the icon');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    h.assert.equal(await asset(page, id), 'withicons:solid/rocket', 'Enter applies');
    h.assert.equal(await undoDepth(page), depth + 1, 'one undo step');
    h.assert.noErrors(page);
  },

  'click applies as one undo step, with colours carried over; undo brings the old style back': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const [id] = await addIcons(page, ['heart']);
    await openSwitcher(page, [id]);
    const depth = await undoDepth(page);
    await page.locator('.sx-wis-t[data-style="clay"]').click();
    await page.mouse.move(900, 860);
    await page.waitForTimeout(150);
    h.assert.equal(await asset(page, id), 'withicons:clay/heart', 'applied');
    h.assert.equal(await undoDepth(page), depth + 1, 'exactly one undo step');
    const st = await page.evaluate((i) => window.LEStudio.studio().icons[i], id);
    h.assert(st && st.style === 'clay' && st.name === 'heart', 'style notes kept: ' + JSON.stringify(st));
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(100);
    h.assert.equal(await asset(page, id), 'withicons:line/heart', 'undo restores');
    /* A single-colour icon keeps its ink across single-colour styles. */
    await page.evaluate((i) => { const c = window.LEStudio; const svg = LE.assets.svg('withicons:line/heart', { color: '#c0392b' }); c.patch(i, { svg }); c.studio().icons[i] = { style: 'line', name: 'heart', palette: '', color: '#c0392b' }; }, id);
    await openSwitcher(page, [id]);
    await page.locator('.sx-wis-t[data-style="sketch"]').click();
    await page.waitForTimeout(120);
    const ink = await page.evaluate((i) => ({ a: window.LEStudio.L(i).assetId, svg: window.LEStudio.L(i).svg }), id);
    h.assert(ink.a === 'withicons:sketch/heart' && /#c0392b/i.test(ink.svg), 'ink carried to Sketch');
    h.assert.noErrors(page);
  },

  'several icons together, then every icon on the page, one undo each': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const ids = await addIcons(page, ['rocket', 'heart', 'star']);
    await openSwitcher(page, ids.slice(0, 2));
    const depth = await undoDepth(page);
    await page.locator('.sx-wis-t[data-style="bento"]').hover();
    await page.waitForTimeout(100);
    h.assert.equal((await asset(page, ids[0])) + ' ' + (await asset(page, ids[1])), 'withicons:bento/rocket withicons:bento/heart', 'both previewed');
    h.assert.equal(await asset(page, ids[2]), 'withicons:line/star', 'the unselected icon is untouched');
    await page.locator('.sx-wis-t[data-style="bento"]').click();
    await page.mouse.move(900, 860);
    await page.waitForTimeout(120);
    h.assert.equal(await undoDepth(page), depth + 1, 'one step for both');
    await page.locator('.sx-wis-scope button', { hasText: 'Whole page' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.sx-wis-t.is-ready').length >= 34);
    await page.locator('.sx-wis-t[data-style="pixel"]').click();
    await page.mouse.move(900, 860);
    await page.waitForTimeout(150);
    const all = await page.evaluate((list) => list.map((i) => window.LEStudio.L(i).assetId), ids);
    h.assert.equal(all.join(' '), 'withicons:pixel/rocket withicons:pixel/heart withicons:pixel/star', 'whole page');
    h.assert.equal(await undoDepth(page), depth + 2, 'one step for the whole page');
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(100);
    const back = await page.evaluate((list) => list.map((i) => window.LEStudio.L(i).assetId), ids);
    h.assert.equal(back.join(' '), 'withicons:bento/rocket withicons:bento/heart withicons:line/star', 'one undo puts the page back');
    h.assert.noErrors(page);
  },

  'Lucide and Phosphor icons switch into withicons where a twin exists; otherwise it says so': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const map = await page.evaluate(() => {
      const P = window.LEStudioPanels;
      return { house: P._wiName('phosphor', 'house-fill'), glass: P._wiName('phosphor', 'magnifying-glass'), gear: P._wiName('phosphor', 'gear-six'), cam: P._wiName('lucide', 'camera'), trash: P._wiName('lucide', 'trash-2'), none: P._wiName('lucide', 'zzz-not-an-icon') };
    });
    h.assert.equal(JSON.stringify(map), JSON.stringify({ house: 'home', glass: 'search', gear: 'settings', cam: 'camera', trash: 'trash-2', none: null }), 'name mapping');
    const id = await page.evaluate(async () => { const c = window.LEStudio; await LE.assets.load('lucide'); return c.addSvg('lucide:camera', null, { color: '#2563eb' }); });
    await openSwitcher(page, [id]);
    const r = await page.evaluate(() => ({ orig: !!document.querySelector('.sx-wis-t.is-orig[aria-selected="true"]'), n: document.querySelectorAll('.sx-wis-t:not(.is-orig)').length }));
    h.assert(r.orig && r.n === 34, 'the original plus 34 styles: ' + JSON.stringify(r));
    await page.locator('.sx-wis-t[data-style="duo"]').click();
    await page.mouse.move(900, 860);
    await page.waitForTimeout(150);
    const l = await page.evaluate((i) => { const x = window.LEStudio.L(i); return { a: x.assetId, color: x.color, sw: x.strokeWidth, blue: /#2563eb/i.test(x.svg) }; }, id);
    h.assert(l.a === 'withicons:duo/camera' && l.color == null && l.sw == null, 'switched: ' + JSON.stringify(l));
    await page.locator('.sx-wis-t.is-orig').click();
    await page.waitForTimeout(250);
    h.assert.equal(await asset(page, id), 'lucide:camera', 'back to the original');
    /* An icon with no twin: a clear message and a way to a similar icon. */
    const lone = await page.evaluate(async () => {
      const P = window.LEStudioPanels;
      const names = Object.keys((await fetch('../assets/data/lucide.json').then((x) => x.json())).icons);
      const n = names.find((x) => !P._wiName('lucide', x));
      return { n, id: window.LEStudio.addSvg('lucide:' + n) };
    });
    await page.evaluate((i) => window.LEStudio.scene.select([i]), lone.id);
    await page.waitForTimeout(100);
    await page.evaluate(() => window.LEStudio.cmd('swapStyle'));
    await page.waitForSelector('.sx-wis-na');
    const na = await page.locator('.sx-wis-na strong').textContent();
    h.assert(/has no other styles/.test(na), 'not available message: ' + na);
    await page.locator('.sx-wis-na button').click();
    await page.waitForSelector('.sx-wis-grid.is-icons');
    h.assert.noErrors(page);
  },

  'swap icon: same style, search, preview and one-step apply': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    await page.evaluate(() => document.querySelector('.sx-wi-st[data-id="glass"]').click());
    await page.waitForFunction(() => document.querySelectorAll('.sx-wi-tile.is-ready').length >= 12);
    const [id] = await addIcons(page, ['rocket']);
    await openSwitcher(page, [id]);
    await page.locator('.sx-wis-tabs button', { hasText: 'Swap icon' }).click();
    await page.waitForSelector('.sx-wis-grid.is-icons .sx-wis-t');
    await page.locator('.sx-wis-search input').fill('umbrella');
    await page.waitForFunction(() => document.querySelector('.sx-wis-grid.is-icons .sx-wis-t[data-name="umbrella"].is-ready'), null, { timeout: 15000 });
    const depth = await undoDepth(page);
    await page.locator('.sx-wis-t[data-name="umbrella"]').hover();
    await page.waitForTimeout(100);
    h.assert.equal(await asset(page, id), 'withicons:glass/umbrella', 'preview keeps the style');
    h.assert.equal(await undoDepth(page), depth, 'no step while previewing');
    await page.locator('.sx-wis-t[data-name="umbrella"]').click();
    await page.mouse.move(900, 860);
    await page.waitForTimeout(150);
    h.assert.equal(await asset(page, id), 'withicons:glass/umbrella', 'swapped');
    h.assert.equal(await undoDepth(page), depth + 1, 'one step');
    h.assert.noErrors(page);
  },

  'after warm-up a preview is instant: no network, fast enough on this machine': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const ids = await addIcons(page, ['rocket', 'heart', 'star', 'gift']);
    await openSwitcher(page, ids);
    const styles = await page.evaluate(() => [...document.querySelectorAll('.sx-wis-t')].map((t) => t.getAttribute('data-style')));
    /* Warm-up: one pass over every style. */
    for (const s of styles) await page.locator('.sx-wis-t[data-style="' + s + '"]').hover();
    await page.mouse.move(900, 860);
    const reqs = [];
    page.on('request', (q) => { if (/withicons|lucide|phosphor/.test(q.url())) reqs.push(q.url()); });
    /* The handler itself: the canvas document is updated in the same task as the pointer event. */
    const sync = await page.evaluate((list) => {
      const out = [];
      for (const s of list) {
        const t = document.querySelector('.sx-wis-t[data-style="' + s + '"] .sx-wis-art');
        const r = t.getBoundingClientRect();
        const t0 = performance.now();
        t.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: r.left + 5, clientY: r.top + 5 }));
        out.push(performance.now() - t0);
      }
      return out;
    }, styles);
    await page.evaluate(() => { window.LEStudioPanels._iconPerf.preview.length = 0; });
    for (const s of styles.slice(0, 16)) { await page.locator('.sx-wis-t[data-style="' + s + '"]').hover(); await page.waitForTimeout(90); }
    await page.waitForTimeout(300);
    const paint = await page.evaluate(() => window.LEStudioPanels._iconPerf.preview.slice());
    const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    console.log('      icon switch: handler median ' + med(sync).toFixed(1) + ' ms (4 icons), to ready-to-paint median ' + med(paint) + ' ms, max ' + Math.max.apply(null, paint) + ' ms');
    h.assert.equal(reqs.length, 0, 'no network after warm-up: ' + reqs.slice(0, 3));
    h.assert(med(sync) < 40, 'handler median ' + med(sync).toFixed(1) + ' ms');
    h.assert(paint.length >= 10 && med(paint) < 150, 'ready to paint median ' + med(paint) + ' ms: ' + paint);
    await page.keyboard.press('Escape');
    h.assert.noErrors(page);
  },

  'the open format keeps the switched style and its colours': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base);
    const [id] = await addIcons(page, ['crown']);
    await openSwitcher(page, [id]);
    await page.locator('.sx-wis-t[data-style="sketch"]').click();
    await page.waitForTimeout(100);
    await page.evaluate((i) => { const c = window.LEStudio; const svg = LE.assets.svg('withicons:sketch/crown', { color: '#0f766e' }); c.patch(i, { svg }); c.studio().icons[i] = { style: 'sketch', name: 'crown', palette: '', color: '#0f766e' }; }, id);
    const rt = await page.evaluate(async () => {
      const c = window.LEStudio;
      await LE.modules.need('design');
      c.syncProject();
      const text = LE.design.stringify(c.S.project, {}).text;
      const back = await LE.design.parse(text);
      const l = back.project.pages[0].layers.find((x) => x.assetId === 'withicons:sketch/crown');
      return { json: JSON.parse(text).pages[0].layers.find((x) => x.assetId === 'withicons:sketch/crown'), teal: !!l && /#0f766e/i.test(l.svg), errors: back.errors || [] };
    });
    h.assert(rt.json && rt.json.iconStyle && rt.json.iconStyle.style === 'sketch' && !rt.json.svg, 'design file: id and iconStyle, no markup: ' + JSON.stringify(rt.json));
    h.assert(rt.teal, 'reopened icon keeps its colour');
    h.assert.equal(rt.errors.length, 0, 'no errors: ' + JSON.stringify(rt.errors));
    h.assert.noErrors(page);
  },

  'phone 390: the switcher is one swipeable row of large tiles, nothing overflows': async ({ browser, base, h }) => {
    const page = await iconsTab(h, browser, base, 'phone');
    const r0 = await page.evaluate(() => document.querySelector('.sx-wi-tile').getBoundingClientRect().width);
    h.assert(r0 >= 64, 'phone tiles ≥ 64 px: ' + r0);
    const [id] = await addIcons(page, ['gift']);
    await openSwitcher(page, [id]);
    const r = await page.evaluate(() => {
      const g = document.querySelector('.sx-wis-grid');
      const t = document.querySelector('.sx-wis-t').getBoundingClientRect();
      const sheet = document.querySelector('#sx-panel-body').getBoundingClientRect();
      return { flex: getComputedStyle(g).display, scroll: g.scrollWidth > g.clientWidth, w: t.width, visible: t.top < sheet.bottom && t.bottom > sheet.top, sticky: getComputedStyle(document.querySelector('.pk-page.is-top > .sx-sticky') || document.querySelector('.sx-sticky')).display, t: [t.top, t.bottom, sheet.top, sheet.bottom], st: document.getElementById('sx-panel-body').scrollTop };
    });
    h.assert(r.flex === 'flex' && r.scroll && r.w >= 64, 'a row of large tiles: ' + JSON.stringify(r));
    h.assert(r.visible, 'the row is in view in the half sheet: ' + JSON.stringify(r));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    await page.locator('.sx-wis-t[data-style="clay"]').tap();
    await page.waitForTimeout(150);
    h.assert.equal(await asset(page, id), 'withicons:clay/gift', 'tap applies');
    h.assert.noErrors(page);
  }
};

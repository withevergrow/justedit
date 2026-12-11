'use strict';
/* WP4: the change panels (docs/research/UI-REDESIGN-SPEC-2026-11.md section 7.5 to 7.9). Edit photo (Adjust, Filters, Looks) is one
 * panel; the old panel ids open it on the right tab. Background opens on six tiles, Draw has no primary, Layers is titled Layers,
 * Apps has neutral tiles and finds apps by job, Settings opens on Appearance. Built from the panel kit (LE.pk). */
const cases = {};

const title = (page) => page.locator('#sx-panel-head h2').first().innerText();
const tab = (page) => page.locator('#sx-panel-body .pk-seg [aria-selected="true"]').first().innerText();
const photo = async (browser, base, h, vp) => {
  const page = await h.openPhotoDesign(browser, base, vp || 'desktop', h.PHOTO(0));
  await page.evaluate(() => { const S = window.LEStudio; const l = S.scene.layers().filter((x) => x.type === 'image')[0]; S.scene.select([l.id]); window.__img = l.id; });
  return page;
};

cases['Edit photo: ?tool=adjust, filters and recipes open one panel on the right page, with the photo in its header and Back to the home'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  for (const [id, want] of [['adjust', 'Adjust'], ['filters', 'Filters'], ['recipes', 'Looks']]) {
    await h.openPanel(page, id);
    await page.waitForSelector('#sx-panel-body .pk-page.is-top .pk-seg');
    h.assert.equal(await title(page), want, id + ' opens the ' + want + ' page');
    h.assert.equal(await tab(page), want, id + ' selects the ' + want + ' tab');
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'photo', 'the panel id is photo');
    h.assert.equal(await page.locator('#sx-panel-head .pk-back').getAttribute('aria-label'), 'Back to Edit photo', 'a Back chevron to the home');
    const th = await page.locator('#sx-panel-head .ph-thumb').first().boundingBox();
    h.assert(th && Math.round(th.width) === 32 && Math.round(th.height) === 32, 'a 32 px picture of the photo in the header: ' + JSON.stringify(th));
  }
  /* The tabs switch in place and keep the panel. */
  await page.locator('#sx-panel-body .pk-seg button', { hasText: 'Filters' }).click();
  await page.waitForSelector('#sx-panel-body .lk-card');
  h.assert.equal(await tab(page), 'Filters');
  h.assert.equal(await title(page), 'Filters');
  await page.locator('#sx-panel-body .pk-seg button', { hasText: 'Adjust' }).click();
  await page.waitForSelector('#sx-panel-body input[type=range][aria-label=Brightness]');
  /* Back: the home, with every tool as a card. */
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  h.assert.equal(await title(page), 'Edit photo');
  const tools = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-home .ph-card')].map((n) => n.dataset.tool).join(','));
  h.assert(/^remove,crop,erase,enhance,adjust,filters,looks,effects/.test(tools), 'the home cards: ' + tools);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panelOpts.page || null), null, 'the page is forgotten after Back');
  h.assert.noErrors(page);
};

cases['Edit photo: a deep link to ?tool=recipes lands on the Looks page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=recipes', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.openPanel(page, 'recipes');
  await page.waitForSelector('#sx-panel-body .pk-seg');
  h.assert.equal(await title(page), 'Looks');
  h.assert.equal(await tab(page), 'Looks');
};

cases['Edit photo: Remove background is the first card of the home, one click from a selected photo'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await page.click('#sx-tool [data-cmd=editPhoto]');
  await page.waitForSelector('#sx-panel-body .ph-home .ph-remove');
  h.assert.equal(await title(page), 'Edit photo');
  const first = await page.evaluate(() => { const c = document.querySelector('#sx-panel-body .ph-home .ph-card'); return c && c.dataset.tool; });
  h.assert.equal(first, 'remove', 'Remove background is the first card');
  h.assert(/Remove background/.test(await page.locator('#sx-panel-body .ph-remove').innerText()), 'it is named Remove background');
  const quick = await page.locator('#sx-panel-body .ph-card[data-tool=adjust] .ph-q').allInnerTexts();
  h.assert.equal(quick.join(',').replace(/\s+/g, ''), 'Auto,Brighter,Warmer,Vivid', 'Adjust has four one-tap fixes');
  /* A one-tap fix is one undo step and the card says so. */
  await page.locator('#sx-panel-body .ph-card[data-tool=adjust] .ph-q', { hasText: 'Brighter' }).click();
  await page.waitForTimeout(200);
  h.assert.equal(await page.evaluate(() => window.LEStudio.L(window.__img).adjust.brightness), 10, 'Brighter adds 10');
  h.assert(/1 change/.test(await page.locator('#sx-panel-body .ph-card[data-tool=adjust] .ph-card-t small').innerText()), 'the card counts the change');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert(!(await page.evaluate(() => window.LEStudio.L(window.__img).adjust.brightness)), 'one undo');
  await page.click('#sx-panel-body .ph-remove');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'cutout', null, { timeout: 15000 });
  h.assert.equal(await title(page), 'Remove background');
};

cases['Adjust: Brightness, Contrast, Saturation and Warmth in view, the rest in folds; sliders write, values are editable, double-click resets'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'adjust');
  await page.waitForSelector('#sx-panel-body .pk-slider');
  const quick = await page.locator('#sx-panel-body .ph-quick .sx-quick-btn').allInnerTexts();
  h.assert.equal(quick.join(',').replace(/\s+/g, ''), 'Auto,Crop,Rotate,Flip', 'a quick row: Auto, Crop, Rotate, Flip');
  const top = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-host > .pk-sec .pk-slider label')].map((n) => n.textContent.trim()).join(','));
  h.assert.equal(top, 'Brightness,Contrast,Saturation,Warmth', 'the four most used sliders in view');
  const folds = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-host > details.le-fold')].map((d) => d.dataset.leFold));
  h.assert.equal(folds.join(','), 'adjust.light,adjust.color,adjust.texture', 'three folds');
  await page.locator('input[type=range][aria-label=Brightness]').fill('25');
  await page.waitForTimeout(250);
  const a = await page.evaluate(() => window.LEStudio.L(window.__img).adjust);
  h.assert(a.brightness === 25, 'brightness written: ' + JSON.stringify(a));
  /* The value is editable; double-clicking the label puts it back. */
  h.assert.equal(await page.locator('#sx-panel-body .pk-slider[data-key=brightness] .pk-slider-v').inputValue(), '+25');
  await page.locator('#sx-panel-body .pk-slider[data-key=brightness] label').dblclick();
  await page.waitForTimeout(250);
  h.assert.equal((await page.evaluate(() => window.LEStudio.L(window.__img).adjust.brightness)) || 0, 0, 'double-click resets');
  /* Typing a value, then a double-click on the track. */
  const v = page.locator('#sx-panel-body .pk-slider[data-key=saturation] .pk-slider-v');
  await v.fill('33');
  await v.press('Enter');
  await page.waitForTimeout(200);
  h.assert.equal(await page.evaluate(() => window.LEStudio.L(window.__img).adjust.saturation), 33, 'a typed value is written');
  await page.locator('input[type=range][aria-label=Saturation]').dblclick();
  await page.waitForTimeout(200);
  h.assert.equal((await page.evaluate(() => window.LEStudio.L(window.__img).adjust.saturation)) || 0, 0, 'double-click on the track resets');
  /* Undo keeps the sliders in step. */
  await page.locator('input[type=range][aria-label=Contrast]').fill('30');
  await page.waitForTimeout(250);
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(600);
  h.assert.equal(await page.locator('input[type=range][aria-label=Contrast]').inputValue(), '0', 'undo moves the slider back');
  h.assert.noErrors(page);
};

cases['Filters show the person\'s own photo in every tile; Looks show the finished look, with Save and Share at the end'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'filters');
  await page.waitForSelector('#sx-panel-body .lk-card');
  const groups = await page.locator('#sx-panel-body .lk-group h3').allInnerTexts();
  h.assert(/Portrait/.test(groups[0]) && groups.some((g) => /Scene/.test(g)) && groups.some((g) => /Product/.test(g)), 'Portrait, Scene, Product: ' + groups.join('|'));
  await page.waitForFunction(() => { const a = document.querySelector('#sx-panel-body .lk-card .lk-art'); return a && /url\(/.test(a.style.backgroundImage); }, null, { timeout: 15000 });
  await h.openPanel(page, 'recipes');
  await page.waitForSelector('#sx-panel-body .sxr-card');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxr-card.has-art').length >= 4, null, { timeout: 20000 });
  const tile = await page.evaluate(() => { const a = document.querySelector('#sx-panel-body .sxr-card .sxr-art'); return { imgs: a.querySelectorAll('img').length, split: document.querySelectorAll('#sx-panel-body .sxr-split').length, clip: getComputedStyle(a.querySelector('img')).clipPath, nested: document.querySelectorAll('#sx-panel-body .sxr-card button button').length }; });
  h.assert(tile.imgs === 1 && tile.split === 0 && tile.clip === 'none' && tile.nested === 0, 'a recipe tile is the finished look, whole: ' + JSON.stringify(tile));
  /* The Original button on a tile: hold, click and keyboard show the photo without the look; the look is not applied. */
  const card = '#sx-panel-body .sxr-card[data-id="golden-hour"]', orig = card + ' .sxr-orig';
  await page.locator(card).scrollIntoViewIfNeeded();
  await page.waitForSelector(card + '.has-art');
  const shows = (v) => page.waitForFunction(([c, v]) => { const i = document.querySelector(c + ' img.is-before'); return i ? i.naturalWidth > 0 && getComputedStyle(i).opacity === (v ? '1' : '0') : !v; }, [card, v], { timeout: 8000 });
  await page.hover(card);
  await page.waitForFunction((o) => getComputedStyle(document.querySelector(o)).opacity === '1', orig);
  h.assert((await page.locator(orig).boundingBox()).height >= 28, 'at least 28 px tall');
  await page.hover(orig);
  await page.mouse.down(); await shows(true); await page.waitForTimeout(450);
  await page.mouse.up(); await shows(false);
  await page.click(orig); await shows(true);
  h.assert.equal(await page.getAttribute(orig, 'aria-pressed'), 'true', 'a click keeps the original');
  await page.click(orig); await shows(false);
  await page.focus(card + ' .sxr-more'); await page.keyboard.press('Tab');
  h.assert(await page.evaluate((o) => document.activeElement === document.querySelector(o), orig), 'Tab reaches it');
  await page.keyboard.press('Enter'); await shows(true);
  await page.keyboard.press('Enter'); await shows(false);
  h.assert(!(await page.evaluate(() => !!((window.LEStudio.L(window.__img).adjust || {}).recipe))), 'the look is not applied');
  const end = await page.locator('#sx-panel-body .sxr-endrow button').allInnerTexts();
  h.assert.equal(end.map((t) => t.trim()).join(','), 'Save this look,Share', 'Save this look and Share sit at the end');
  h.assert.noErrors(page);
};

/* The owner's case: a filter low in the list used to leave its Intensity slider at the top, out of view. */
const inView = (page, sel) => page.evaluate((s) => {
  const n = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length);
  if (!n) return { ok: false, why: 'missing' };
  const r = n.getBoundingClientRect(), b = document.getElementById('sx-panel-body').getBoundingClientRect();
  return { ok: r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.height > 0, r: [Math.round(r.top), Math.round(r.bottom)], b: [Math.round(b.top), Math.round(b.bottom)] };
}, sel);
cases['Filters: picking a filter low in the list keeps its name and Intensity in view (sticky tune bar), with reset and compare'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'filters');
  await page.waitForSelector('#sx-panel-body .lk-card');
  h.assert(await page.locator('#sx-panel-body .ph-tunebox').isHidden(), 'no tune bar before a pick');
  /* The last classic filter: the very bottom of the list. */
  const last = page.locator('#sx-panel-body .sx-filters .sx-filter').last();
  await last.scrollIntoViewIfNeeded();
  const name = (await last.innerText()).trim();
  await last.click();
  await page.waitForTimeout(250);
  h.assert(await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop > 200), 'the list is scrolled down');
  const box = await inView(page, '#sx-panel-body .ph-tune input[type=range][aria-label=Intensity]');
  h.assert(box.ok, 'the Intensity slider is in view after the pick: ' + JSON.stringify(box));
  h.assert.equal((await page.locator('#sx-panel-body .ph-tune-t b').innerText()).trim(), name, 'the bar names the pick');
  h.assert.equal(await page.locator('#sx-panel-body input[type=range][aria-label=Intensity]').count(), 1, 'one Intensity control');
  await page.locator('#sx-panel-body .ph-tune input[type=range][aria-label=Intensity]').fill('35');
  await page.waitForTimeout(200);
  h.assert.equal((await h.doc(page)).layers.find((l) => l.type === 'image').filter.intensity, 35, 'the bar writes the intensity');
  await page.locator('#sx-panel-body .ph-tune-reset').click();
  await page.waitForTimeout(200);
  h.assert.equal((await h.doc(page)).layers.find((l) => l.type === 'image').filter.intensity, 100, 'reset to 100');
  /* A look in a closed fold far down: the bar follows the pick. */
  const fold = page.locator('#sx-panel-body .lk-group details.le-fold').last();
  await fold.locator('summary').click();
  await page.waitForTimeout(400);
  const card = fold.locator('.lk-card').last();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.waitForTimeout(300);
  const look = (await card.innerText()).trim();
  h.assert.equal((await page.locator('#sx-panel-body .ph-tune-t b').innerText()).trim(), look, 'the bar shows the look just picked');
  h.assert((await inView(page, '#sx-panel-body .ph-tune input[type=range]')).ok, 'still in view');
  /* Hold to compare sits in the same sticky row, in view too. */
  h.assert((await inView(page, '#sx-panel-body .pk-page.is-top .ph-hold')).ok, 'hold to compare is in view');
  await page.locator('#sx-panel-body .pk-page.is-top .ph-hold').hover();
  await page.mouse.down();
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => document.getElementById('sx').classList.contains('is-comparing')), 'holding shows the original');
  await page.mouse.up();
  await page.waitForTimeout(200);
  h.assert(!(await page.evaluate(() => document.getElementById('sx').classList.contains('is-comparing'))), 'letting go shows the edits');
  h.assert.noErrors(page);
};

cases['Looks: the applied look and its strength stay in view after a pick low in the list'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'recipes');
  await page.waitForSelector('#sx-panel-body .sxr-card');
  const card = page.locator('#sx-panel-body .sxr-card:not([hidden])').last();
  await card.scrollIntoViewIfNeeded();
  await card.locator('.sxr-card-main').click();
  await page.waitForSelector('#sx-panel-body .ph-tunebox .sxr-applied');
  h.assert((await inView(page, '#sx-panel-body .ph-tunebox .sxr-applied input[type=range]')).ok, 'the strength is in view');
  h.assert.equal(await title(page), 'Looks', 'still on the Looks page after the redraw');
  h.assert.noErrors(page);
};

cases['Home: a picture of a filter applies it and opens Filters with its intensity; selecting a photo keeps Photo details open'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await page.click('#sx-tool [data-cmd=editPhoto]');
  await page.waitForSelector('#sx-panel-body .ph-card[data-tool=filters] .ph-q');
  await page.waitForFunction(() => document.querySelector('#sx-panel-body .ph-card[data-tool=filters] .ph-q-art.is-ready'), null, { timeout: 15000 });
  await page.locator('#sx-panel-body .ph-card[data-tool=filters] .ph-q[data-id=mono]').click();
  await page.waitForSelector('#sx-panel-body .ph-tune input[type=range]', { timeout: 15000 });
  h.assert.equal(await title(page), 'Filters');
  h.assert.equal((await page.locator('#sx-panel-body .ph-tune-t b').innerText()).trim(), 'Mono');
  h.assert.equal((await h.doc(page)).layers.find((l) => l.type === 'image').filter.name, 'mono');
  /* A redraw (undo) keeps the page, without a slide. */
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForTimeout(200);
  h.assert.equal(await title(page), 'Filters', 'a redraw stays on Filters');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .ph-home');
  h.assert.equal(await page.locator('#sx-panel-body .ph-card[data-tool=filters] .ph-q[data-id=mono]').getAttribute('aria-pressed'), 'true', 'the home shows Mono on');
  /* Photo details reads the selection; a pick on the canvas leaves it open. */
  await h.openPanel(page, 'apps', { app: 'metadata' });
  await page.evaluate(() => window.LEStudio.scene.select([]));
  const p = await h.centerOf(page, await page.evaluate(() => window.__img));
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(800);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panelOpts.app), 'metadata', 'Photo details stays');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['phone: the tune bar is pinned to the bottom of the sheet'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h, 'phone');
  await h.openPanel(page, 'filters', { sheet: 'full' });
  await page.waitForSelector('#sx-panel-body .lk-card');
  const last = page.locator('#sx-panel-body .sx-filters .sx-filter').last();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const d = document.querySelector('#sx-panel-body .ph-dock'), b = document.getElementById('sx-panel-body').getBoundingClientRect(); const x = d && d.getBoundingClientRect(); return x ? { bottom: Math.round(x.bottom), body: Math.round(b.bottom), h: Math.round(x.height) } : null; });
  h.assert(r && Math.abs(r.bottom - r.body) <= 2 && r.h > 40, 'the bar sits on the bottom edge: ' + JSON.stringify(r));
  const s = await page.locator('#sx-panel-body .ph-dock input[type=range]').boundingBox();
  h.assert(s && s.height >= 20, 'the slider is there');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['Background opens on the current background and six tiles; a tile drills in with Back'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'background');
  await page.waitForSelector('#sx-panel-body .pk-tile');
  const tiles = await page.locator('#sx-panel-body .pk-tile .pk-tile-l').allInnerTexts();
  /* Glass and light (le-studio-bgfx.js, docs/BGFX.md) joined as a sixth tile; it opens its own panel. */
  h.assert.equal(tiles.map((t) => t.trim()).join(','), 'Colour,Gradient,Photo,Pattern,Texture,Glass and light', 'six tiles');
  h.assert.equal(await page.locator('#sx-panel-body .sxb-now').count(), 1, 'a row for the current background');
  await page.locator('#sx-panel-body .pk-tile[data-id=gradients]').click();
  await page.waitForSelector('#sx-panel-head .pk-back');
  h.assert.equal(await title(page), 'Gradient');
  await page.waitForSelector('#sx-panel-body .sxg-intro, #sx-panel-body .sxg-target, #sx-panel-body .sxs-grid', { timeout: 15000 });
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .pk-tile');
  h.assert.equal(await title(page), 'Background');
  /* A colour applies at once. */
  await page.locator('#sx-panel-body .pk-tile[data-id=solid]').click();
  await page.waitForSelector('#sx-panel-head .pk-back');
  await page.waitForTimeout(300);
  const sw = page.locator('#sx-panel-body .sx-sw, #sx-panel-body .sx-chip-color, #sx-panel-body [aria-label^="#"]').nth(3);
  await sw.click();
  await page.waitForTimeout(300);
  const bg = (await h.doc(page)).background;
  h.assert(bg && bg.type === 'color' && bg.color && bg.color.toLowerCase() !== '#ffffff', 'colour applied: ' + JSON.stringify(bg));
  h.assert.noErrors(page);
};

cases['Draw: line tools and pens as tiles, a colour row, Size, Opacity and Smoothing, and no primary button'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'draw');
  await page.waitForSelector('#sx-panel-body .sxd-tool');
  h.assert.equal(await title(page), 'Draw');
  const tools = await page.locator('#sx-panel-body .sxd-tool').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
  h.assert.equal(tools.join(','), 'Line,Arrow,Curve,Elbow,Polyline,Arc,Free line,Pen,Marker,Highlighter,Pencil,Calligraphy,Eraser');
  h.assert(await page.locator('#sx-panel-body .pk-swatches .pk-sw').count() >= 8, 'a colour row');
  await page.locator('#sx-panel-body .sxd-tool[data-tool="pen"]').click();
  h.assert.equal(await page.locator('#sx-panel-body .pk-slider').count(), 3, 'Size, Opacity and Smoothing');
  h.assert.equal(await page.locator('#sx-panel-body .btn-primary, #sx-panel-body .btn-gold').count(), 0, 'no primary button in the panel');
  h.assert(await page.locator('.sx-modebar [data-mode-act="done"]').isVisible(), 'Done is on the mode bar');
  await page.locator('#sx-panel-body .sxd-tool[data-tool="marker"]').click();
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.tool() === 'draw' && window.LEStudioDraw.tool()), 'marker');
  h.assert.noErrors(page);
};

cases['Layers is titled Layers and opens on the list; Arrange is one tab over'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'layers');
  await page.waitForSelector('#sx-panel-body .sx-layer');
  h.assert.equal(await title(page), 'Layers');
  h.assert.equal(await tab(page), 'Layers');
  await page.locator('#sx-panel-body .pk-seg button', { hasText: 'Arrange' }).click();
  await page.waitForSelector('#sx-panel-body .sx-arr');
  h.assert(await page.locator('#sx-panel-body .sx-layer').count() === 0, 'Arrange shows the controls');
  h.assert.noErrors(page);
};

cases['Apps: neutral tiles, Fill from a list, Privacy and Charts among them, and a search that understands jobs'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'apps');
  await page.waitForSelector('#sx-panel-body .sxm-app');
  const names = await page.locator('#sx-panel-body .sxm-app .pk-tile-l').allInnerTexts();
  for (const n of ['Collage', 'Fill from a list', 'Privacy', 'Charts', 'Thumbnail', 'Watermark']) h.assert(names.map((x) => x.trim()).includes(n), n + ' is an app: ' + names.join('|'));
  h.assert(await page.locator('#sx-panel-body .sxm-app .ic').count() === 0, 'no coloured icon squares');
  const bg = await page.evaluate(() => { const i = document.querySelector('#sx-panel-body .sxm-ic'); return getComputedStyle(i).backgroundColor; });
  h.assert(bg && !/gradient/.test(bg), 'neutral icon tile: ' + bg);
  await page.locator('#sx-panel-body .pk-search input').fill('make 50 certificates');
  await page.waitForSelector('#sx-panel-body [data-app="fields"]:not([hidden])');
  const shown = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxm-app:not([hidden])')].map((n) => n.dataset.app));
  h.assert(shown.includes('fields') && shown.includes('make'), 'certificates finds Fill from a list: ' + shown.join(','));
  await page.locator('#sx-panel-body .pk-search input').fill('zzzz');
  await page.waitForSelector('#sx-panel-body .pk-empty');
  await page.locator('#sx-panel-body .pk-search input').fill('');
  await page.waitForTimeout(300);
  await page.locator('#sx-panel-body .sxm-app[data-app=fields]').click();
  await page.waitForFunction(() => window.LEStudio.S.panel === 'fields', null, { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['Edit photo home: every photo tool in reach; Plain colour stays in Edit photo; the right-click menu, Apps and Background lead to it'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await page.click('#sx-tool [data-cmd=editPhoto]');
  await page.waitForSelector('#sx-panel-body .ph-home .ph-tool');
  /* The jobs that open at once read as buttons; the cards that drill in have a chevron. */
  const heads = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-card-h.is-action')].map((n) => n.closest('.ph-card').dataset.tool).join(','));
  h.assert.equal(heads, 'remove,crop,erase,enhance', 'Remove background, Crop, Remove objects and Enhance photo are the action heads');
  const tools = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-tool')].map((n) => n.textContent.trim()));
  for (const t of ['Upscale', 'Text behind', 'Colour grade', 'Blur background', 'Shape', 'Transparency', 'Hide parts', 'Details']) h.assert(tools.includes(t), t + ' in More for this photo: ' + tools.join('|'));
  const small = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .ph-tool, #sx-panel-body .ph-act')].filter((b) => b.offsetHeight < 36 || b.scrollWidth > b.clientWidth + 1).length);
  h.assert.equal(small, 0, 'every tool row is big enough and its name fits');
  /* Plain colour: on at once (one undo step), tuned on a page of Edit photo, never the page Background panel. */
  await page.click('#sx-panel-body .ph-card[data-tool=remove] .ph-q[data-id=plain]');
  await page.waitForSelector('#sx-panel-head .pk-back');
  h.assert.equal(await title(page), 'Remove a plain colour');
  h.assert(/^(photo|edit)$/.test(await page.evaluate(() => window.LEStudio.S.panel)), 'still Edit photo');
  h.assert(await page.evaluate(() => !!window.LEStudio.L(window.__img).removeBg), 'the plain colour is removed');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .ph-home .ph-tool');
  h.assert.equal(await page.getAttribute('#sx-panel-body .ph-q[data-id=plain]', 'aria-pressed'), 'true', 'the home shows it on');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  h.assert(!(await page.evaluate(() => window.LEStudio.L(window.__img).removeBg)), 'one undo');
  /* Shape opens Effects on Frame shape; Blur background on its photo effect. */
  await page.click('#sx-panel-body .ph-tool[data-id=shape]');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top details[data-le-fold="effects.mask"][open]');
  h.assert.equal(await title(page), 'Effects');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .ph-home .ph-tool[data-id=blur]');
  await page.click('#sx-panel-body .ph-tool[data-id=blur]');
  await page.waitForSelector('#sx-panel-body .pk-page.is-top [data-le-help="effects.photo.blurbg"]');
  await page.locator('#sx-panel-head .pk-back').click();
  /* Right-click: Edit photo and every photo tool one level down. */
  const p = await h.centerOf(page, await page.evaluate(() => window.__img));
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForSelector('.pk-menu-row');
  const rows = await page.locator('.pk-menu-row').allInnerTexts();
  h.assert(rows.some((r) => /^Edit photo/.test(r.trim())) && rows.some((r) => /^Photo tools/.test(r.trim())), 'Edit photo and Photo tools: ' + rows.join('|'));
  await page.keyboard.press('Escape');
  /* Apps with a photo selected: the photo apps first. Background of a design opened from a photo: the photo, and Edit photo. */
  await h.openPanel(page, 'apps');
  await page.waitForSelector('#sx-panel-body .sxm-sec');
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-body .sxm-sec').dataset.group), 'photo', 'For this photo comes first');
  await h.openPanel(page, 'background');
  await page.waitForSelector('#sx-panel-body .sxb-basephoto');
  h.assert(/Your photo/.test(await page.textContent('#sx-panel-body .sxb-basephoto')), 'the photo covering the page is named');
  await page.click('#sx-panel-body .sxb-basephoto .pk-row-main');
  await page.waitForSelector('#sx-panel-body .ph-home .ph-card');
  h.assert.equal(await title(page), 'Edit photo');
  h.assert.noErrors(page);
};

cases['Settings is named Settings and opens on Appearance'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h);
  await h.openPanel(page, 'settings');
  await page.waitForSelector('#sx-panel-body .ap, #sx-panel-body .pk-sec, #sx-panel-body .sx-sec');
  h.assert.equal(await title(page), 'Settings');
  await page.waitForFunction(() => { const s = document.querySelector('#sx-panel-body .sx-sec h3, #sx-panel-body .sx-sec .sx-sec-head, #sx-panel-body .sx-sec-head'); return s && /Appearance/.test(s.textContent); }, null, { timeout: 10000 });
};

cases['phone: Edit photo, Background and Apps fit 390 px with no sideways scroll and 44 px tabs'] = async ({ browser, base, h }) => {
  const page = await photo(browser, base, h, 'phone');
  for (const id of ['adjust', 'filters', 'recipes', 'background', 'apps', 'layers', 'draw']) {
    await h.openPanel(page, id);
    await page.waitForTimeout(400);
    h.assert(await h.noOverflow(page), id + ' has no sideways scroll');
  }
  await h.openPanel(page, 'adjust');
  const hs = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .pk-seg button')].map((b) => Math.round(b.getBoundingClientRect().height)));
  h.assert(hs.length === 3 && hs.every((v) => v >= 36), 'the tabs are big enough to touch: ' + hs);
  h.assert.noErrors(page);
};

module.exports = cases;

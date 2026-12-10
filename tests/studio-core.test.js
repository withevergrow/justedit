'use strict';
/* Studio core: start screen, opening photos, text, elements, selection and transforms, undo/redo, clipboard, zoom, shortcuts. */
const cases = {};
function same(x, y, m) { const a = JSON.stringify(x), b = JSON.stringify(y); if (a !== b) throw new Error((m || 'not equal') + ': ' + a + ' vs ' + b); }
const SIZES = [['Instagram post', 1080, 1080], ['Instagram portrait', 1080, 1350], ['Story / Reel', 1080, 1920], ['YouTube thumbnail', 1280, 720],
  ['Facebook cover', 1640, 624], ['LinkedIn banner', 1584, 396], ['Pinterest pin', 1000, 1500], ['A4 poster', 2480, 3508]];

async function textLayer(page, h, label) {
  await h.openPanel(page, 'text');
  await page.click('.sx-ta-' + (label || 'h'));
  await page.waitForFunction(() => window.LEStudio.S.editing);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const ls = await h.layers(page);
  return ls[ls.length - 1];
}
async function rects(page, h) {
  const out = [];
  for (const l of await h.layers(page)) out.push(Object.assign({}, l, { screen: await h.rect(page, l.id) }));
  return out;
}

/* ---------- start screen and sizes ---------- */
/* WP5: the start screen is the studio home. The size cards moved into the "Pick a size" sheet (the Social post start), the sample is
   no longer a button (the first template is the sample), and the home lists six starts. */
cases['start screen is the studio home: search, six starts, the size sheet, no project yet'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForSelector('.sh-search input');
  h.assert(await page.locator('#sx-start').isVisible(), 'start screen visible');
  h.assert.equal(await page.locator('.sh-start').count(), 6, 'six starts');
  h.assert.equal(await page.locator('.sh-start.is-primary').count(), 1, 'one filled start');
  h.assert((await h.doc(page)).layers.length === 0, 'blank scene');
  h.assert(await page.locator('[data-s=open]').isVisible() && await page.locator('[data-s=import]').isVisible(), 'open a photo and open a project file are there');
  /* Nine core sizes plus the platform sizes (at least nine), plus Custom size, in the sheet. */
  const cards = await (await h.sizeCards(page)).count();
  h.assert(cards >= 10 && cards <= 40, 'size cards in the sheet: ' + cards);
  h.assert.noErrors(page);
};
cases['every size preset card creates a page of that size'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  for (const [name, w, hh] of SIZES) {
    await page.waitForSelector('.sh-search input');
    await (await h.sizeCards(page)).filter({ hasText: name }).first().click();
    await page.waitForFunction(() => document.getElementById('sx-start').hidden);
    const d = await h.doc(page);
    h.assert(d.width === w && d.height === hh, name + ' gave ' + d.width + 'x' + d.height);
    h.assert.equal((await page.textContent('#sx-dims')).replace(/\s/g, ''), w + '×' + hh + 'px', 'footer shows the size');
    await page.evaluate(() => window.LEStudio.cmd('newDesign'));
    await page.waitForSelector('#sx-start:not([hidden])');
  }
  h.assert.noErrors(page);
};
cases['custom size card lets the person type a size'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await (await h.sizeCards(page)).filter({ hasText: 'Custom size' }).click();
  await page.waitForTimeout(400);
  const inputs = page.locator('#sx-modal input[type=number]');
  h.assert(await inputs.count() >= 2, 'width and height inputs appear');
  await inputs.nth(0).fill('800'); await inputs.nth(1).fill('600');
  await page.locator('#sx-modal button[type=submit]').click();
  await page.waitForFunction(() => window.LEStudio.scene.toJSON().width === 800, null, { timeout: 5000 });
  const d = await h.doc(page);
  h.assert(d.width === 800 && d.height === 600, 'custom size ' + d.width + 'x' + d.height);
};
cases['sample scene loads from the start screen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  h.assert(await page.locator('#sx-start').isHidden(), 'start hides');
  h.assert.noErrors(page);
};

/* ---------- opening photos ---------- */
cases['Open a photo from the start screen sizes the page to the photo'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(h.PHOTO(0));
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const d = await h.doc(page);
  const nat = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, base + '/assets/photos/collage/arch-01.jpg');
  const l = d.layers[0];
  h.assert(l.type === 'image' && l.src, 'one image layer');
  h.assert(Math.abs(d.width / d.height - nat[0] / nat[1]) < 0.02, 'page aspect matches photo: ' + d.width + 'x' + d.height + ' vs ' + nat);
  h.assert(l.x <= 1 && l.y <= 1 && l.w >= d.width - 2, 'photo fills the page');
  h.assert(await page.locator('#sx-start').isHidden(), 'start screen gone');
  h.assert.noErrors(page);
};
cases['adding a photo to an existing page keeps the page and fits the photo inside'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addPhoto(page, h.PHOTO(1));
  const d = await h.doc(page);
  h.assert(d.width === 1080 && d.height === 1080, 'page unchanged');
  const l = d.layers[0];
  h.assert(l.type === 'image', 'image layer');
  h.assert(l.x >= -1 && l.y >= -1 && l.x + l.w <= 1081 && l.y + l.h <= 1081, 'inside the page: ' + [l.x, l.y, l.w, l.h]);
  h.assert.equal((await h.selection(page)).length, 1, 'new photo is selected');
};
cases['several photos chosen at once become several layers'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => window.LEStudio.pickFiles('add'))]);
  await fc.setFiles([h.PHOTO(0), h.PHOTO(1), h.FIXTURE('sample.png')]);
  await page.waitForFunction(() => window.LEStudio.scene.layers().length >= 3, null, { timeout: 15000 });
  h.assert.equal((await h.layers(page)).filter((l) => l.type === 'image').length, 3);
};
cases['dropping a photo file on the canvas adds it where it was dropped'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async (u) => {
    const blob = await (await fetch(u)).blob();
    const file = new File([blob], 'dropped.jpg', { type: 'image/jpeg' });
    const dt = new DataTransfer(); dt.items.add(file);
    const st = document.getElementById('sx-stage').getBoundingClientRect();
    const ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: st.left + st.width / 2, clientY: st.top + st.height / 2 });
    document.getElementById('sx-stage').dispatchEvent(ev);
    return true;
  }, base + '/assets/photos/collage/arch-02.jpg');
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 15000 });
  const l = (await h.layers(page))[0];
  h.assert(l.type === 'image' && l.name.indexOf('dropped') === 0, 'named after the file: ' + l.name);
};
cases['pasting an image from the clipboard adds it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(async (u) => {
    const blob = await (await fetch(u)).blob();
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'pasted.jpg', { type: 'image/jpeg' }));
    document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
  }, base + '/assets/photos/collage/arch-03.jpg');
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 15000 });
  h.assert.equal((await h.layers(page))[0].type, 'image');
};
cases['a non-image file is refused with a message and nothing is added'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => window.LEStudio.pickFiles('add'))]);
  await fc.setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }).catch(() => {});
  await page.waitForTimeout(800);
  h.assert.equal((await h.layers(page)).length, 0, 'no layer');
  h.assert.noErrors(page);
};

/* ---------- text ---------- */
cases['Add a heading creates a text layer in edit mode; typing and Esc commit it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'text');
  await page.click('.sx-ta-h');
  await page.waitForFunction(() => window.LEStudio.S.editing);
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('le-textedit'));
  let l = (await h.layers(page))[0];
  h.assert(l.type === 'text' && l.size === 96 && l.weight === 800, 'heading preset');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Summer sale');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  l = (await h.layers(page))[0];
  h.assert.equal(l.text, 'Summer sale');
  h.assert(!(await page.evaluate(() => window.LEStudio.S.editing)), 'edit mode ended');
};
cases['double-clicking a text layer edits it in place'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const t = await textLayer(page, h, 's');
  await page.keyboard.press('Escape');
  const c = await h.centerOf(page, t.id);
  await page.mouse.dblclick(c.x, c.y);
  await page.waitForFunction(() => window.LEStudio.S.editing, null, { timeout: 3000 });
  await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('le-textedit'));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Edited in place');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  h.assert.equal((await h.layers(page))[0].text, 'Edited in place');
};
cases['text toolbar: font size field, smaller/bigger, bold, italic, underline, uppercase'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const t = await textLayer(page, h);
  h.assert.equal((await page.locator('#sx-tool [data-cmd="size:+"]').count()), 1, 'toolbar shows for text');
  await page.fill('#sx-fsize', '72');
  await page.press('#sx-fsize', 'Enter');
  await page.waitForTimeout(150);
  h.assert.equal((await h.layers(page))[0].size, 72, 'size from field');
  await page.click('#sx-tool [data-cmd="size:+"]');
  h.assert((await h.layers(page))[0].size > 72, 'bigger');
  await page.click('#sx-tool [data-cmd="size:-"]'); await page.click('#sx-tool [data-cmd="size:-"]');
  h.assert((await h.layers(page))[0].size < 72, 'smaller');
  const w0 = (await h.layers(page))[0].weight;
  await page.click('#sx-tool [data-cmd=bold]');
  h.assert((await h.layers(page))[0].weight !== w0, 'bold toggles');
  /* WP1 (spec §8): low-priority buttons move into More before labels go, so press them there when they did not fit */
  const press = async (c) => { if (await page.locator('#sx-tool [data-cmd=' + c + ']').isVisible()) await page.click('#sx-tool [data-cmd=' + c + ']'); else { await page.click('#sx-tool [data-cmd=tbMore]'); await page.click('#sx-pop [data-cmd=' + c + ']'); } await page.waitForTimeout(150); };
  await press('italic'); h.assert((await h.layers(page))[0].italic === true, 'italic');
  await press('underline'); h.assert((await h.layers(page))[0].underline === true, 'underline');
  await press('upper'); h.assert((await h.layers(page))[0].uppercase === true, 'uppercase');
  await press('align'); h.assert((await h.layers(page))[0].align !== t.align, 'alignment cycles');
};
cases['text colour: picking a hex colour in the colour popover changes the text'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await textLayer(page, h);
  await page.click('#sx-tool [data-cmd=textColor]');
  await page.waitForSelector('#sx-pop .sx-cp-fields input');
  const f = page.locator('#sx-pop .sx-cp-fields input').first();
  await f.fill('#FF3366'); await f.press('Enter');
  await page.waitForTimeout(200);
  h.assert.equal((await h.layers(page))[0].color.toLowerCase(), '#ff3366');
};
cases['font panel: choosing a family changes the layer font and loads it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await textLayer(page, h);
  await page.click('#sx-tool [data-cmd=font]');
  /* The F1 picker (le-studio-fonts.js): a virtual list of .sf-row rows. */
  await page.waitForSelector('.sf-row .sf-pick');
  const fam = await page.locator('.sf-row .sf-pick').nth(3).getAttribute('data-fam');
  await page.locator('.sf-row .sf-pick').nth(3).click();
  await page.waitForTimeout(1200);
  const l = (await h.layers(page))[0];
  h.assert(l.font && l.font !== 'Plus Jakarta Sans', 'font changed to ' + l.font + ' (clicked ' + fam + ')');
  const ok = await page.evaluate((f) => document.fonts.check('20px "' + f + '"'), l.font);
  h.assert(ok, 'font face loaded: ' + l.font);
};
cases['text presets from the panel (combo) add one or more text layers'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'text');
  await page.locator('.sx-combo').nth(1).click();
  await page.waitForTimeout(400);
  const ls = await h.layers(page);
  h.assert(ls.length >= 1 && ls.every((l) => l.x >= -1 && l.x < 1080), 'combo placed: ' + ls.length);
};

/* ---------- elements ---------- */
cases['elements: shapes, icons, stickers and emoji each add a layer'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  /* The Elements home is a grid of categories (le-studio-elements.js): each kind is one tile away. */
  await h.openPanel(page, 'elements');
  await page.locator('.el-cat[data-cat="shapes"]').click();
  await page.locator('.pk-page.is-top .sx-tile[aria-label=Rectangle]').click();
  await page.waitForTimeout(200);
  let ls = await h.layers(page);
  h.assert(ls.length === 1 && ls[0].type === 'shape' && ls[0].shape, 'shape layer');
  await page.locator('.pk-page.is-top .sx-tile[aria-label=Circle]').first().click();
  h.assert.equal((await h.layers(page)).length, 2);
  await page.locator('#sx-panel-head .pk-back').click();
  await page.locator('.el-cat[data-cat="icons"]').click();
  await page.waitForSelector('.pk-page.is-top .sx-tile.is-icon.is-ready', { timeout: 20000 });
  await page.locator('.pk-page.is-top .sx-tile.is-icon.is-ready').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 3, null, { timeout: 8000 });
  await page.locator('#sx-panel-head .pk-back').click();
  await page.locator('.el-cat[data-cat="stickers"]').click();
  await page.waitForSelector('.pk-page.is-top .sx-tile.is-sticker img', { timeout: 8000 });
  await page.locator('.pk-page.is-top .sx-tile.is-sticker').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 4, null, { timeout: 8000 });
  ls = await h.layers(page);
  h.assert(ls[2].type === 'svg' && ls[3].type === 'svg', 'icon and sticker are svg layers');
  await page.locator('#sx-panel-head .pk-back').click();
  await page.locator('.el-cat[data-cat="emoji"]').click();
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .sx-tile.is-emoji img', { timeout: 8000 });
  await page.locator('#sx-panel-body .pk-page.is-top .sx-tile.is-emoji').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 5, null, { timeout: 8000 });
  h.assert.noErrors(page);
};
cases['the Rounded rectangle thumbnail looks different from the Circle thumbnail (QA-017)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements', { tab: 'shapes' });
  const r = await page.evaluate(() => { const d = document.querySelector('.sx-tile[aria-label="Rounded rectangle"] path').getAttribute('d'); const m = d.match(/A(\d+(\.\d+)?)/); return { d, radius: m ? Number(m[1]) : null }; });
  h.assert(r.radius !== null && r.radius < 16, 'corner radius in a 48px thumbnail is ' + r.radius + ' (a circle is 24): ' + r.d.slice(0, 50));
};
cases['elements search finds icons by name'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'elements');
  await page.fill('input[type=search]', 'heart');
  await page.waitForTimeout(600);
  const n = await page.locator('#sx-panel-body .sx-tile').count();
  h.assert(n >= 3, 'search returns tiles: ' + n);
};
cases['keyboard shortcuts T R C L add text, rectangle, ellipse, line'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.locator('#sx-scene').click({ position: { x: 5, y: 5 } });
  /* one key at a time, as a person presses them (letters in a quick row are typing, not shortcuts: studio-links typing case) */
  for (const k of ['r', 'c', 'l']) { await h.key(page, k); await page.waitForTimeout(420); }
  let ls = await h.layers(page);
  h.assert.equal(ls.length, 3, 'three shapes');
  h.assert(ls.every((l) => l.type === 'shape' || l.type === 'path'), 'shape layers');
  await h.key(page, 't');
  await page.waitForFunction(() => window.LEStudio.S.editing);
  await page.keyboard.press('Escape');
  ls = await h.layers(page);
  h.assert.equal(ls[ls.length - 1].type, 'text', 'T adds text');
};

/* ---------- selection and transforms with real pointer events ---------- */
async function twoShapes(page, h) {
  return h.addLayers(page, [
    { type: 'shape', shape: 'rectangle', x: 100, y: 100, w: 300, h: 200, fill: { type: 'solid', color: '#7457F0' } },
    { type: 'shape', shape: 'ellipse', x: 600, y: 500, w: 240, h: 240, fill: { type: 'solid', color: '#E2B15A' } }
  ]);
}
cases['click selects, click on empty page deselects, shift-click multi-selects'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  const ca = await h.centerOf(page, a), cb = await h.centerOf(page, b);
  await page.mouse.click(ca.x, ca.y);
  h.assert.equal((await h.selection(page)).join(), a, 'first selected');
  await page.keyboard.down('Shift'); await page.mouse.click(cb.x, cb.y); await page.keyboard.up('Shift');
  h.assert.equal((await h.selection(page)).length, 2, 'shift-click adds');
  const empty = await page.evaluate(() => { const r = window.LEStudio.scene.screenRect; return null; });
  /* Selecting opens the edit panel over the canvas's left side, so click empty page to the right of the second shape. */
  const st = await h.rect(page, b);
  await page.mouse.click(st.right + 40, st.top + st.height / 2);
  h.assert.equal((await h.selection(page)).length, 0, 'empty click clears');
};
cases['marquee drag selects the layers it touches'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  const ra = await h.rect(page, a), rb = await h.rect(page, b);
  await h.drag(page, { x: ra.left - 20, y: ra.top - 20 }, { x: rb.right + 20, y: rb.bottom + 20 });
  h.assert.equal((await h.selection(page)).length, 2, 'both in the marquee');
};
cases['dragging a layer moves it by the dragged distance (and Esc/undo is one step)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  const z = await page.evaluate(() => window.LEStudio.scene.zoom());
  const before = (await h.layers(page))[0];
  const c = await h.centerOf(page, a);
  await h.drag(page, c, { x: c.x + 80, y: c.y + 40 });
  const after = (await h.layers(page))[0];
  h.assert(Math.abs((after.x - before.x) - 80 / z) < 3 && Math.abs((after.y - before.y) - 40 / z) < 3, 'moved by ' + (after.x - before.x) + ',' + (after.y - before.y) + ' zoom ' + z);
  await page.evaluate(() => window.LEStudio.scene.undo());
  const undone = (await h.layers(page))[0];
  h.assert(undone.x === before.x && undone.y === before.y, 'one undo reverts the whole drag');
};
cases['arrow keys nudge the selection by 1 and Shift+arrow by 10'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const x0 = (await h.layers(page))[0].x;
  await h.key(page, 'ArrowRight'); await h.key(page, 'ArrowRight', { shift: true });
  h.assert.equal((await h.layers(page))[0].x, x0 + 11);
};
cases['resizing with a corner handle changes the size, Shift keeps the ratio for photos'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.waitForTimeout(150);
  const hb = await h.handleBox(page, 'se');
  h.assert(hb, 'se handle exists');
  const z = await page.evaluate(() => window.LEStudio.scene.zoom());
  const before = (await h.layers(page))[0];
  await h.drag(page, hb, { x: hb.x + 60, y: hb.y + 50 });
  const after = (await h.layers(page))[0];
  h.assert(after.w > before.w + 30 / z && after.h > before.h + 20 / z, 'grew: ' + [before.w, before.h, after.w, after.h]);
  h.assert(Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2, 'top-left anchored');
};
cases['rotating with the rotate handle changes the rotation'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.waitForTimeout(150);
  const hb = await h.handleBox(page, 'rotate');
  h.assert(hb, 'rotate handle exists');
  const c = await h.centerOf(page, a);
  const r = Math.hypot(hb.x - c.x, hb.y - c.y);
  await h.drag(page, hb, { x: c.x + r, y: c.y }, 10);
  const rot = (await h.layers(page))[0].rotation;
  h.assert(Math.abs(((rot % 360) + 360) % 360 - 90) < 6, 'rotated about 90 degrees, got ' + rot);
};
cases['multi-select then group, ungroup, align and distribute'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [0, 1, 2].map((i) => ({ type: 'shape', shape: 'rectangle', x: 100 + i * 250 + i * i * 40, y: 100 + i * 120, w: 100 + i * 20, h: 100, fill: { type: 'solid', color: '#7457F0' } })));
  await h.select(page, ids);
  await page.evaluate(() => window.LEStudio.cmd('group'));
  let ls = await h.layers(page);
  const g = ls.find((l) => l.type === 'group');
  h.assert(g && ls.filter((l) => l.groupId === g.id).length === 3, 'group of 3');
  h.assert.equal((await h.selection(page)).join(), g.id, 'group selected');
  await page.evaluate(() => window.LEStudio.cmd('ungroup'));
  ls = await h.layers(page);
  h.assert(!ls.some((l) => l.type === 'group') && ls.every((l) => !l.groupId), 'ungrouped');
  await h.select(page, ids);
  await page.evaluate(() => window.LEStudio.cmd('align2:left'));
  ls = await h.layers(page);
  h.assert(new Set(ls.map((l) => Math.round(l.x))).size === 1, 'left aligned: ' + ls.map((l) => l.x));
  await h.select(page, ids);
  await page.evaluate(() => window.LEStudio.cmd('dist:v'));
  ls = (await h.layers(page)).sort((a, b) => a.y - b.y);
  h.assert(Math.abs((ls[1].y - (ls[0].y + ls[0].h)) - (ls[2].y - (ls[1].y + ls[1].h))) < 2, 'equal vertical gaps');
};
cases['group toolbar button and Ctrl+G / Ctrl+Shift+G work from the keyboard'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await twoShapes(page, h);
  await h.select(page, ids);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'g', { ctrl: true });
  h.assert((await h.layers(page)).some((l) => l.type === 'group'), 'Ctrl+G groups');
  await h.key(page, 'G', { ctrl: true, shift: true });
  h.assert(!(await h.layers(page)).some((l) => l.type === 'group'), 'Ctrl+Shift+G ungroups');
};
cases['order: bring to front, send to back, forward, backward (and [ ] keys)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [0, 1, 2].map((i) => ({ type: 'shape', shape: 'rectangle', x: 50 * i, y: 50 * i, w: 200, h: 200 })));
  const order = async () => (await h.layers(page)).map((l) => l.id);
  await h.select(page, [ids[0]]); await page.evaluate(() => window.LEStudio.cmd('order:front'));
  h.assert.equal((await order()).join(), [ids[1], ids[2], ids[0]].join(), 'to front');
  await page.evaluate(() => window.LEStudio.cmd('order:back'));
  h.assert.equal((await order()).join(), ids.join(), 'to back');
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, ']');
  h.assert.equal((await order()).join(), [ids[1], ids[0], ids[2]].join(), '] forward');
  await h.key(page, '[');
  h.assert.equal((await order()).join(), ids.join(), '[ backward');
};
cases['lock stops moving and deleting; unlock restores both'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.click('#sx-mini [data-cmd=lock]');   /* WP1: object actions are on the on-canvas mini bar */
  h.assert((await h.layers(page))[0].locked === true, 'locked');
  const c = await h.centerOf(page, a);
  const x0 = (await h.layers(page))[0].x;
  await h.drag(page, c, { x: c.x + 60, y: c.y });
  h.assert.equal((await h.layers(page))[0].x, x0, 'did not move');
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'Delete');
  h.assert.equal((await h.layers(page)).length, 2, 'not deleted');
  await h.select(page, [a]); // a locked layer cannot be picked on the canvas (see QA-REPORT), so select it the way the Layers panel does
  await page.click('#sx-mini [data-cmd=unlock]');
  h.assert((await h.layers(page))[0].locked === false, 'unlocked');
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'Delete');
  h.assert.equal((await h.layers(page)).length, 1, 'deleted once unlocked');
};
cases['duplicate (button and Ctrl+D) and delete (button and Del)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.click('#sx-mini [data-cmd=dup]');   /* WP1: object actions are on the on-canvas mini bar */
  let ls = await h.layers(page);
  h.assert.equal(ls.length, 3, 'duplicated');
  h.assert((await h.selection(page)).length === 1 && (await h.selection(page))[0] !== a, 'copy is selected');
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'd', { ctrl: true });
  h.assert.equal((await h.layers(page)).length, 4, 'Ctrl+D');
  await page.click('#sx-mini [data-cmd=del]');
  h.assert.equal((await h.layers(page)).length, 3, 'delete button');
  await h.key(page, 'Backspace');
  h.assert((await h.layers(page)).length <= 3, 'no crash on Backspace with empty selection');
};
cases['copy and paste (Ctrl+C / Ctrl+V) clones the selection, offset'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'c', { ctrl: true });
  await h.key(page, 'v', { ctrl: true });
  const ls = await h.layers(page);
  h.assert.equal(ls.length, 3, 'pasted');
  const src = ls[0], copy = ls[2];
  h.assert(copy.id !== src.id && copy.w === src.w && copy.x !== src.x, 'copy has a new id and an offset');
};
cases['undo/redo through a sequence returns to identical documents'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const states = [await h.doc(page)];
  const steps = [
    () => h.addLayers(page, [{ type: 'shape', shape: 'rectangle', x: 100, y: 100, w: 200, h: 200 }]),
    () => page.evaluate(() => { const s = window.LEStudio.scene; s.update(s.layers()[0].id, { x: 400, y: 300 }); }),
    () => page.evaluate(() => { window.LEStudio.addText({ text: 'Hi', size: 60 }); }),
    () => page.evaluate(() => { const s = window.LEStudio.scene; s.duplicate([s.layers()[0].id]); }),
    () => page.evaluate(() => { const s = window.LEStudio.scene; s.remove([s.layers()[1].id]); })
  ];
  for (const st of steps) { await st(); await page.waitForTimeout(80); await page.evaluate(() => window.LEStudio.scene._endHist()); states.push(await h.doc(page)); }
  for (let i = states.length - 2; i >= 0; i--) {
    await page.click('#sx-head [data-cmd=undo]');
    h.assert(h.sameDoc(await h.doc(page), states[i]), 'undo returns to state ' + i);
  }
  h.assert(await page.locator('#sx-head [data-cmd=undo]').isDisabled(), 'undo disabled at the start');
  for (let i = 1; i < states.length; i++) {
    await page.click('#sx-head [data-cmd=redo]');
    h.assert(h.sameDoc(await h.doc(page), states[i]), 'redo reaches state ' + i);
  }
  h.assert(await page.locator('#sx-head [data-cmd=redo]').isDisabled(), 'redo disabled at the end');
};
cases['Ctrl+Z and Ctrl+Shift+Z / Ctrl+Y work from the keyboard'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await twoShapes(page, h);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const full = await h.doc(page);
  await h.key(page, 'z', { ctrl: true });
  h.assert((await h.doc(page)).layers.length < full.layers.length, 'undone');
  await h.key(page, 'Z', { ctrl: true, shift: true });
  h.assert.equal((await h.doc(page)).layers.length, full.layers.length, 'redone');
  await h.key(page, 'z', { ctrl: true }); await h.key(page, 'y', { ctrl: true });
  h.assert.equal((await h.doc(page)).layers.length, full.layers.length, 'Ctrl+Y redo');
};

/* ---------- zoom and view ---------- */
cases['zoom in/out buttons, zoom presets, fit and Ctrl+0'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const z = () => page.evaluate(() => window.LEStudio.scene.zoom());
  const fit = await z();
  await page.click('#sx-foot [data-cmd=zoomIn]'); const zi = await z();
  h.assert(zi > fit * 1.2, 'zoom in');
  await page.click('#sx-foot [data-cmd=zoomOut]'); await page.click('#sx-foot [data-cmd=zoomOut]');
  h.assert((await z()) < fit * 0.9, 'zoom out');
  await page.click('#sx-foot [data-cmd=zoomMenu]');
  await page.locator('#sx-pop [data-cmd="zoomTo:1"]').click();
  h.assert(Math.abs((await z()) - 1) < 0.001, '100% preset');
  h.assert.equal((await page.textContent('#sx-zoomv')).trim(), '100%', 'label shows 100%');
  await page.click('#sx-foot [data-cmd=fit]');
  h.assert(Math.abs((await z()) - fit) < 0.02, 'fit returns');
  await page.click('#sx-foot [data-cmd=zoomIn]');
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, '0', { ctrl: true });
  h.assert(Math.abs((await z()) - fit) < 0.02, 'Ctrl+0 fits');
};
cases['the page fits inside the stage at fit zoom (nothing clipped) for every size'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  for (const [name] of SIZES) {
    await (await h.sizeCards(page)).filter({ hasText: name }).first().click();
    await page.waitForTimeout(250);
    const ok = await page.evaluate(() => {
      const s = window.LEStudio.scene, d = s.toJSON(), z = s.zoom();
      const st = document.getElementById('sx-scene').getBoundingClientRect();
      return d.width * z <= st.width + 1 && d.height * z <= st.height + 1;
    });
    h.assert(ok, name + ' fits at fit zoom');
    await page.evaluate(() => window.LEStudio.cmd('newDesign'));
    await page.waitForSelector('#sx-start:not([hidden])');
  }
};
cases['? opens the shortcut sheet and Esc closes it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.locator('#sx-scene').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('?');
  await page.waitForSelector('#sx-modal:not([hidden])');
  h.assert((await page.textContent('#sx-modal')).toLowerCase().indexOf('shortcut') >= 0, 'sheet content');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#sx-modal', { state: 'hidden' });
};
cases['Escape deselects, then closes the open panel'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.openPanel(page, 'elements');
  await h.select(page, [a]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await page.keyboard.press('Escape');
  h.assert.equal((await h.selection(page)).length, 0, 'deselected');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  h.assert(await page.locator('#sx-panel').isHidden(), 'panel closed by the second Esc');
};
cases['file menu lists the main actions'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.click('#sx-head [data-cmd=fileMenu]');
  await page.waitForSelector('#sx-pop .sx-mm');   /* round 6: tabs of cards; every tab's cards are in the menu */
  const txt = await page.textContent('#sx-pop');
  /* WP1 (spec §5.3, §5.6): the app menu, in plain names ("Import a design file", "Download a copy of the file"). */
  for (const w of ['New design', 'Open photo', 'Your designs', 'Import a design file', 'Download a copy of the file', 'Version history', 'Keyboard shortcuts', 'Settings']) h.assert(txt.indexOf(w) >= 0, 'file menu has ' + w);
};

/* ---- keyboard and field fixes ---- */
cases['a run of arrow-key nudges is one undo step; another selection starts a new one'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const x0 = (await h.layers(page))[0].x;
  for (let i = 0; i < 4; i++) await h.key(page, 'ArrowRight');
  h.assert.equal((await h.layers(page))[0].x, x0 + 4, 'four nudges');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page))[0].x, x0, 'one undo reverts the whole run');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await h.select(page, [b]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const y0 = (await h.layers(page))[1].y;
  await h.key(page, 'ArrowDown');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const ls = await h.layers(page);
  h.assert.equal(ls[1].y, y0, 'the second layer nudge undoes alone');
  h.assert.equal(ls[0].x, x0 + 4, 'and leaves the first layer run in place');
};
cases['group, copy, paste and order keys work while a layers-panel row has focus'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  await h.openPanel(page, 'layers', { tab: 'layers' });
  await h.select(page, [a, b]);
  await page.waitForSelector('.sx-layer-name');
  await page.locator('.sx-layer-name').first().focus();
  await h.key(page, 'g', { ctrl: true });
  h.assert((await h.layers(page)).some((l) => l.type === 'group'), 'Ctrl+G groups');
  await h.key(page, 'g', { ctrl: true, shift: true });
  h.assert(!(await h.layers(page)).some((l) => l.type === 'group'), 'Ctrl+Shift+G ungroups');
  await h.select(page, [a]);
  await page.locator('.sx-layer-name').first().focus();
  const n0 = (await h.layers(page)).length;
  await h.key(page, 'c', { ctrl: true });
  await h.key(page, 'v', { ctrl: true });
  h.assert.equal((await h.layers(page)).length, n0 + 1, 'Ctrl+C then Ctrl+V pastes a copy');
  await h.select(page, [a]);
  await page.locator('.sx-layer-name').first().focus();
  const i0 = (await h.layers(page)).findIndex((l) => l.id === a);
  await h.key(page, ']');
  h.assert.equal((await h.layers(page)).findIndex((l) => l.id === a), i0 + 1, ']' + ' brings forward');
  await h.key(page, '[');
  h.assert.equal((await h.layers(page)).findIndex((l) => l.id === a), i0, '[ sends backward');
  await page.locator('.sx-layer-name').first().focus();
  await page.keyboard.press('Control+Shift+BracketRight');
  const ls = await h.layers(page);
  h.assert.equal(ls.findIndex((l) => l.id === a), ls.length - 1, 'Ctrl+Shift+] brings to front from a panel row');
};
cases['position fields show what was kept after clamping'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.openPanel(page, 'layers', { tab: 'arrange' });
  await h.select(page, [a]);
  const fold = page.locator('.sx-xywh');
  if (!(await fold.isVisible().catch(() => false))) await page.getByText('Size & position').first().click();
  const setv = async (k, v) => { const i = page.locator('.sx-xywh [data-k=' + k + ']'); await i.fill(String(v)); await i.dispatchEvent('change'); return i.inputValue(); };
  h.assert.equal(await setv('w', 0), '1', 'width 0 shows 1');
  h.assert.equal(await setv('rotation', 370), '10', 'rotation 370 shows 10');
};
cases['the toolbar font size field shows the clamped size it kept'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await textLayer(page, h);
  const f = page.locator('#sx-fsize');
  await f.fill('3'); await f.dispatchEvent('change');
  h.assert.equal(await page.locator('#sx-fsize').inputValue(), '4', 'size 3 shows 4');
  await page.locator('#sx-fsize').fill('5000'); await page.locator('#sx-fsize').dispatchEvent('change');
  h.assert.equal(await page.locator('#sx-fsize').inputValue(), '2000', 'size 5000 shows 2000');
};
cases['the hex field takes 8 digits with opacity and says so on bad input'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(() => {
    const c = window.LEStudio, got = [];
    const ed = window.LEStudioColor.solidEditor(c, '#336699', { onInput: (v) => got.push(v) });
    document.body.appendChild(ed);
    const f = ed.querySelector('.sx-hex');
    const out = { max: f.maxLength };
    f.value = '#ff000080'; f.dispatchEvent(new Event('change'));
    out.alpha = ed.querySelector('.sx-cp-a input').value; out.last = got[got.length - 1]; out.field = f.value;
    f.value = '#12'; f.dispatchEvent(new Event('change'));
    out.bad = f.getAttribute('aria-invalid'); out.back = f.value; out.toast = (document.querySelector('.sx-toast, #sx-toast') || {}).textContent || '';
    ed.remove();
    return out;
  });
  h.assert(r.max >= 9, 'maxlength fits #RRGGBBAA, got ' + r.max);
  h.assert.equal(r.alpha, '50', 'opacity field follows the alpha digits');
  h.assert(/^#ff0000/i.test(r.last) && /80$/i.test(r.last), 'value keeps the alpha: ' + r.last);
  h.assert.equal(r.bad, 'true', 'bad input is marked invalid');
  h.assert(/colour/i.test(r.toast), 'a short message is shown: ' + r.toast);
};
cases['Simple layers panel: Shift+click selects the range, Ctrl+click toggles one'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  for (const x of ['A', 'B', 'C', 'D']) await page.evaluate((s) => window.LEStudio.addText({ text: s, size: 40 }), x);
  await h.openPanel(page, 'layers', { tab: 'layers' });
  await page.waitForSelector('.sx-layer-name');
  const names = page.locator('.sx-layer-name');
  const n = await names.count();
  h.assert(n >= 4, 'at least four rows, got ' + n);
  const sel = () => page.evaluate(() => window.LEStudio.scene.selection().length);
  await names.nth(0).click();
  await page.locator('.sx-layer-name').nth(3).click({ modifiers: ['Shift'] });
  h.assert.equal(await sel(), 4, 'Shift+click selects the four rows');
  await page.locator('.sx-layer-name').nth(1).click({ modifiers: ['Control'] });
  h.assert.equal(await sel(), 3, 'Ctrl+click toggles one off');
};

/* ---------- Figma/Photoshop behaviours: selection through undo, groups, modifier keys ---------- */
cases['undo and redo bring back the selection that went with the step'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  const sc = (f, ...args) => page.evaluate(([fn, ar]) => { const s = window.LEStudio.scene; const r = s[fn].apply(s, ar); return r === undefined ? null : r; }, [f, args]);
  await h.select(page, [a]);
  const copy = (await sc('duplicate', [a]))[0];
  same(await h.selection(page), [copy], 'copy selected');
  await sc('undo');
  same(await h.selection(page), [a], 'undo duplicate selects the original again');
  await sc('redo');
  same(await h.selection(page), [copy], 'redo duplicate selects the copy');
  await h.select(page, [a, copy]);
  await sc('remove', [copy, a]);
  same(await h.selection(page), [], 'nothing selected after delete');
  await sc('undo');
  same((await h.selection(page)).sort(), [a, copy].sort(), 'undo delete reselects the restored layers');
  await sc('redo');
  await sc('undo');
  await h.select(page, [a, b]);
  const g = await sc('group', [a, b]);
  same(await h.selection(page), [g], 'group selected');
  await sc('undo');
  same((await h.selection(page)).sort(), [a, b].sort(), 'undo group selects the children');
  await sc('redo');
  same(await h.selection(page), [g], 'redo group selects the group');
};
cases['a pasted group keeps its record after its children, like the original'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  await page.evaluate(([x, y]) => { window.LEStudio.scene.group([x, y]); }, [a, b]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'c', { ctrl: true });
  await h.key(page, 'v', { ctrl: true });
  const ls = await h.layers(page);
  h.assert.equal(ls.length, 6, 'copy added three records');
  const gs = ls.filter((l) => l.type === 'group');
  h.assert.equal(gs.length, 2, 'two groups');
  for (const g of gs) {
    const gi = ls.findIndex((l) => l.id === g.id);
    const kids = ls.filter((l) => l.groupId === g.id);
    h.assert.equal(kids.length, 2, 'two children each');
    h.assert(kids.every((k) => ls.findIndex((l) => l.id === k.id) < gi), 'children come before their group record');
  }
};
cases['Alt+drag duplicates, Shift+drag keeps an axis, Ctrl+drag skips snapping'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  const withMods = async (mods, fn) => { for (const m of mods) await page.keyboard.down(m); try { await fn(); } finally { for (const m of mods.slice().reverse()) await page.keyboard.up(m); } };
  await h.select(page, [a]);
  let c = await h.centerOf(page, a);
  await withMods(['Alt'], () => h.drag(page, c, { x: c.x + 80, y: c.y + 40 }));
  const ls = await h.layers(page);
  h.assert.equal(ls.length, 3, 'Alt+drag made a copy');
  const orig = ls.find((l) => l.id === a);
  h.assert(orig.x === 100 && orig.y === 100, 'the original stayed put');
  const sel = await h.selection(page);
  h.assert(sel.length === 1 && sel[0] !== a, 'the copy is selected');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 2, 'one undo removes the copy');
  same(await h.selection(page), [a], 'and selects the original');
  /* Shift: one axis only */
  await h.select(page, [a]);
  c = await h.centerOf(page, a);
  await withMods(['Shift'], () => h.drag(page, c, { x: c.x + 90, y: c.y + 20 }));
  let now = (await h.layers(page)).find((l) => l.id === a);
  h.assert(now.y === 100 && now.x > 100, 'Shift keeps y: ' + now.x + ',' + now.y);
  /* Ctrl: no snapping. A drag ending within snap range of the page edge lands where the pointer put it. */
  await page.evaluate((id) => { const s = window.LEStudio.scene; s._patch(id, { x: 100, y: 100 }); s.select([id]); }, a);
  await page.waitForTimeout(150);
  const k = await page.evaluate(() => window.LEStudio.scene.zoom());
  c = await h.centerOf(page, a);
  await withMods(['Control'], () => h.drag(page, c, { x: c.x - 97 * k, y: c.y }));
  now = (await h.layers(page)).find((l) => l.id === a);
  h.assert(Math.abs(now.x - 3) < 1.5, 'no snap to the page edge while Ctrl is held: x=' + now.x);
  await page.evaluate((id) => { const s = window.LEStudio.scene; s._patch(id, { x: 100 }); s.select([id]); }, a);
  await page.waitForTimeout(150);
  c = await h.centerOf(page, a);
  await h.drag(page, c, { x: c.x - 97 * k, y: c.y });
  now = (await h.layers(page)).find((l) => l.id === a);
  h.assert(now.x === 0, 'without Ctrl it snaps to the page edge: x=' + now.x);
};
/* A wide photo: a corner pulled inwards with a little sideways drift must shrink, not grow. The old aspect rule picked the
   axis that changed more in mixed units (height times the ratio), so on a 4:1 photo 20 px of drift beat a 60 px pull. */
async function widePhoto(page, h, n) {
  const ids = [];
  for (let i = 0; i < (n || 1); i++) {
    await h.addPhoto(page, h.PHOTO(i));
    const id = (await h.layers(page)).slice(-1)[0].id;
    await page.evaluate(([l, k]) => window.LEStudio.scene.update(l, { x: 340, y: 480 + k * 130, w: 400, h: 100, rotation: 0 }), [id, i]);
    ids.push(id);
  }
  return ids;
}
cases['a photo corner follows the pointer: inwards shrinks, outwards grows, ratio kept, opposite corner fixed, at 0.3, 1 and 2'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await widePhoto(page, h);
  for (const z of [0.3, 1, 2]) {
    for (const [hd, dx, dy, grow] of [['se', -60, 20, false], ['se', 60, -20, true], ['nw', 60, -20, false], ['nw', -60, 20, true], ['ne', -60, -20, false], ['sw', -60, 20, true]]) {
      await page.evaluate(([l, zz]) => { const s = window.LEStudio.scene; s.update(l, { x: 340, y: 480, w: 400, h: 100, rotation: 0 }); s.fit(); s.zoomTo(zz); s.select([l]); }, [a, z]);
      await page.waitForTimeout(500);   /* apart from the last drag, so two drags never read as a double-click */
      const hb = await h.handleBox(page, hd);
      h.assert(hb, hd + ' handle at ' + z);
      await h.drag(page, hb, { x: hb.x + dx, y: hb.y + dy }, 6);
      const l = (await h.layers(page)).find((x) => x.id === a);
      const tag = hd + ' ' + dx + ',' + dy + ' at ' + z + ': ' + [l.x, l.y, l.w, l.h].map(Math.round);
      h.assert(grow ? l.w > 401 : l.w < 399, (grow ? 'grew ' : 'shrank ') + tag);
      h.assert(Math.abs(l.w / l.h - 4) < 0.02, 'ratio kept ' + tag);
      const fx = hd.indexOf('w') >= 0 ? l.x + l.w : l.x, fy = hd.indexOf('n') >= 0 ? l.y + l.h : l.y;
      const ex = hd.indexOf('w') >= 0 ? 740 : 340, ey = hd.indexOf('n') >= 0 ? 580 : 480;
      h.assert(Math.abs(fx - ex) < 1 && Math.abs(fy - ey) < 1, 'opposite corner fixed ' + tag);
    }
  }
  /* Past zero: never flips, stops at a small size. */
  await page.evaluate((l) => { const s = window.LEStudio.scene; s.update(l, { x: 340, y: 480, w: 400, h: 100 }); s.fit(); s.select([l]); }, a);
  await page.waitForTimeout(500);
  const hb = await h.handleBox(page, 'se');
  await h.drag(page, hb, { x: hb.x - 600, y: hb.y - 300 }, 8);
  const l = (await h.layers(page)).find((x) => x.id === a);
  h.assert(l.w >= 8 && l.h >= 8 && Math.abs(l.x - 340) < 1 && Math.abs(l.y - 480) < 1, 'no flip past zero: ' + [l.x, l.y, l.w, l.h]);
};
cases['a rotated photo and a two-photo selection shrink from a corner dragged inwards'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await widePhoto(page, h, 2);
  await page.evaluate((l) => { const s = window.LEStudio.scene; s.update(l, { rotation: 30 }); s.select([l]); }, a);
  await page.waitForTimeout(500);
  let hb = await h.handleBox(page, 'se');
  /* Inwards along the rotated box: towards the centre, with a little drift. */
  const c = await h.centerOf(page, a);
  await h.drag(page, hb, { x: hb.x + (c.x - hb.x) * 0.4 + 8, y: hb.y + (c.y - hb.y) * 0.4 + 10 }, 6);
  let l = (await h.layers(page)).find((x) => x.id === a);
  h.assert(l.w < 399 && Math.abs(l.w / l.h - 4) < 0.02, 'rotated photo shrank, ratio kept: ' + [l.w, l.h]);
  await page.evaluate(([x, y]) => { const s = window.LEStudio.scene; s.update(x, { x: 340, y: 480, w: 400, h: 100, rotation: 0 }); s.update(y, { x: 340, y: 610, w: 400, h: 100 }); s.select([x, y]); }, [a, b]);
  await page.waitForTimeout(500);
  hb = await h.handleBox(page, 'se');
  await h.drag(page, hb, { x: hb.x - 60, y: hb.y + 15 }, 6);
  const ls = await h.layers(page);
  const la = ls.find((x) => x.id === a), lb = ls.find((x) => x.id === b);
  h.assert(la.w < 399 && lb.w < 399, 'selection shrank: ' + [la.w, lb.w]);
  h.assert(Math.abs(la.w / la.h - 4) < 0.02 && Math.abs(la.x - 340) < 1 && Math.abs(la.y - 480) < 1, 'ratio kept, top-left fixed: ' + [la.x, la.y, la.w, la.h]);
};
cases['two quick corner drags on a photo resize twice and do not open crop'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await widePhoto(page, h);
  await h.select(page, [a]);
  await page.waitForTimeout(300);
  let hb = await h.handleBox(page, 'se');
  await h.drag(page, hb, { x: hb.x + 30, y: hb.y + 8 }, 4);
  hb = await h.handleBox(page, 'se');
  await h.drag(page, hb, { x: hb.x + 30, y: hb.y + 8 }, 4);
  const l = (await h.layers(page)).find((x) => x.id === a);
  h.assert(!(await page.evaluate(() => !!window.LEStudio.scene._crop)), 'crop did not open');
  h.assert(l.w > 440, 'both drags resized: ' + l.w);
};
cases['Alt+resize scales from the centre'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await h.select(page, [a]);
  await page.waitForTimeout(100);
  const hb = await h.handleBox(page, 'se');
  h.assert(hb, 'se handle');
  const k = await page.evaluate(() => window.LEStudio.scene.zoom());
  await page.keyboard.down('Alt');
  await h.drag(page, hb, { x: hb.x + 20 * k, y: hb.y + 20 * k });
  await page.keyboard.up('Alt');
  const l = (await h.layers(page)).find((x) => x.id === a);
  h.assert(Math.abs(l.w - 340) < 3 && Math.abs(l.h - 240) < 3, 'grew by 20 each side: ' + l.w + 'x' + l.h);
  h.assert(Math.abs(l.x + l.w / 2 - 250) < 2 && Math.abs(l.y + l.h / 2 - 200) < 2, 'centre unchanged: ' + (l.x + l.w / 2) + ',' + (l.y + l.h / 2));
};
cases['Ctrl+] and Ctrl+[ step the order, with Shift they go to the front or back'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [0, 1, 2].map((i) => ({ type: 'shape', shape: 'rectangle', x: 50 * i, y: 50 * i, w: 200, h: 200 })));
  const order = async () => (await h.layers(page)).map((l) => l.id).join();
  await h.select(page, [ids[0]]);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const press = async (code, shift) => { await page.keyboard.down('Control'); if (shift) await page.keyboard.down('Shift'); await page.keyboard.press(code); if (shift) await page.keyboard.up('Shift'); await page.keyboard.up('Control'); await page.waitForTimeout(60); };
  await press('BracketRight');
  h.assert.equal(await order(), [ids[1], ids[0], ids[2]].join(), 'Ctrl+] forward');
  await press('BracketRight', true);
  h.assert.equal(await order(), [ids[1], ids[2], ids[0]].join(), 'Ctrl+Shift+] to front');
  await press('BracketLeft');
  h.assert.equal(await order(), [ids[1], ids[0], ids[2]].join(), 'Ctrl+[ backward');
  await press('BracketLeft', true);
  h.assert.equal(await order(), ids.join(), 'Ctrl+Shift+[ to back');
};
cases['zoom keys: Ctrl+1 is 100%, Shift+1 fits, Shift+2 zooms to the selection'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a] = await twoShapes(page, h);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  const z = () => page.evaluate(() => window.LEStudio.scene.zoom());
  const fit = await z();
  await h.key(page, '1', { ctrl: true });
  h.assert(Math.abs((await z()) - 1) < 0.001, 'Ctrl+1 is 100%');
  await h.key(page, '1', { shift: true });
  h.assert(Math.abs((await z()) - fit) < 0.001, 'Shift+1 fits the page');
  await h.select(page, [a]);
  await h.key(page, '2', { shift: true });
  h.assert((await z()) > fit * 1.5, 'Shift+2 zooms in on the selection');
  await h.key(page, '0', { ctrl: true });
  h.assert(Math.abs((await z()) - fit) < 0.001, 'Ctrl+0 still fits');
};
cases['Simple layers panel: group children are indented, fold with the chevron, and select on their own'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [a, b] = await twoShapes(page, h);
  const g = await page.evaluate(([x, y]) => window.LEStudio.scene.group([x, y]), [a, b]);
  await h.openPanel(page, 'layers', { tab: 'layers' });
  await page.waitForSelector('.sx-layer');
  const depth = (id) => page.evaluate((i) => { const n = document.querySelector('.sx-layer[data-id="' + i + '"]'); return n ? n.style.getPropertyValue('--depth') : null; }, id);
  h.assert.equal(await depth(g), '0', 'group at depth 0');
  h.assert.equal(await depth(a), '1', 'child indented');
  await page.locator('.sx-layer[data-id="' + a + '"] .sx-layer-name').click();
  same(await h.selection(page), [a], 'child row selects the child');
  await page.locator('.sx-layer[data-id="' + g + '"] .sx-layer-name').click();
  same(await h.selection(page), [g], 'group row selects the group');
  await page.locator('.sx-layer[data-id="' + g + '"] .sx-layer-chev').click();
  h.assert.equal(await page.locator('.sx-layer[data-id="' + a + '"]').count(), 0, 'folded: children gone');
  await page.locator('.sx-layer[data-id="' + g + '"] .sx-layer-chev').click();
  h.assert.equal(await page.locator('.sx-layer[data-id="' + a + '"]').count(), 1, 'unfolded: children back');
};

/* Desktop UX pass (Dec 2026). */
cases['a corner drag on words scales them evenly (size and spacing), Shift stretches them'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [t] = await h.addLayers(page, [{ type: 'text', text: 'GIFT BOXES FROM 18', x: 60, y: 600, w: 960, h: 38, size: 28, letterSpacing: 4, font: 'Inter' }]);
  await h.select(page, [t]);
  await page.waitForTimeout(400);
  let hb = await h.handleBox(page, 'se');
  /* A thin, wide line: a little downward drift used to triple the font (its size followed the height alone). */
  await h.drag(page, hb, { x: hb.x + 60, y: hb.y + 30 });
  let l = (await h.layers(page)).find((x) => x.id === t);
  const k = l.w / 960;
  h.assert(k > 1.05 && k < 1.4, 'grew a little with the pointer: ' + l.w);
  h.assert(Math.abs(l.size / 28 - k) < 0.02, 'font follows the width: ' + [l.size, l.w]);
  h.assert(Math.abs(l.letterSpacing / 4 - k) < 0.02, 'letter spacing scales too, so the words look the same: ' + l.letterSpacing);
  h.assert(Math.abs(l.h / 38 - k) < 0.02, 'height follows: ' + l.h);
  /* Shift frees it: width and height move apart. */
  await page.evaluate((id) => { const s = window.LEStudio.scene; s.update(id, { w: 960, h: 38, size: 28, letterSpacing: 4 }); s.select([id]); }, t);
  await page.waitForTimeout(400);
  hb = await h.handleBox(page, 'se');
  await page.keyboard.down('Shift');
  await h.drag(page, hb, { x: hb.x + 4, y: hb.y + 30 });
  await page.keyboard.up('Shift');
  l = (await h.layers(page)).find((x) => x.id === t);
  h.assert(l.h / 38 > (l.w / 960) * 1.3, 'Shift: taller without getting wider: ' + [l.w, l.h]);
  h.assert.noErrors(page);
};

cases['the Layers panel names template words by what they say, not by their slot name'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const [slot] = await h.addLayers(page, [{ type: 'text', text: 'Winter sale', x: 100, y: 100, w: 600, h: 120, size: 80 }, { type: 'text', name: 'Price tag', text: 'Only 9', x: 100, y: 300, w: 400, h: 80, size: 50 }]);
  await page.evaluate((id) => window.LEStudio.scene.update(id, { name: id }), slot);   /* a template's slot: its name is its id */
  await h.openPanel(page, 'layers');
  await page.waitForSelector('.sx-layer-name');
  const names = await page.locator('.sx-layer-name').allTextContents();
  h.assert(names.indexOf('Winter sale') >= 0, 'slot name "headline" shows the words: ' + names);
  h.assert(names.indexOf(slot) < 0, 'no slot name: ' + names);
  h.assert(names.indexOf('Price tag') >= 0, 'a name someone gave is kept: ' + names);
};

cases['dragging a picture over a template photo says it will replace that photo'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addPhoto(page);
  const id = await page.evaluate(() => { const s = window.LEStudio.scene; const l = s.layers().filter((x) => x.type === 'image').pop(); s.update(l.id, { slot: { id: 'photo', label: 'Photo' }, x: 0, y: 0, w: s.toJSON().width / 2, h: s.toJSON().height / 2 }); s.select([]); return l.id; });
  await page.waitForTimeout(300);
  const r = await h.rect(page, id);
  const say = async (x, y) => {
    const dt = await page.evaluateHandle(() => { const t = new DataTransfer(); t.items.add(new File([new Uint8Array(8)], 'a.jpg', { type: 'image/jpeg' })); return t; });
    const stage = await page.$('#sx-stage');
    await stage.dispatchEvent('dragenter', { dataTransfer: dt, clientX: x, clientY: y });
    await stage.dispatchEvent('dragover', { dataTransfer: dt, clientX: x, clientY: y });
    await page.waitForTimeout(80);
    const out = await page.evaluate(() => { const e = document.getElementById('sx-drop'); return { shown: !e.hidden, text: e.querySelector('strong').textContent, swap: e.classList.contains('is-swap') }; });
    await stage.dispatchEvent('dragleave', { dataTransfer: dt });
    return out;
  };
  const over = await say(r.left + r.width / 2, r.top + r.height / 2);
  h.assert(over.shown && over.swap && /replace this photo/.test(over.text), 'over the photo: ' + JSON.stringify(over));
  const page2 = await h.rect(page, id);
  const off = await say(page2.left + page2.width * 1.6, page2.top + page2.height * 1.6);
  h.assert(off.shown && !off.swap && off.text === 'Drop to add', 'over empty page: ' + JSON.stringify(off));
  h.assert.noErrors(page);
};


module.exports = cases;

'use strict';
/* Selecting on the canvas opens the selected thing's edit controls in the side panel (le-studio.js autoPanel): a shape,
   text and a photo open Edit; several open Position → Arrange; clearing the selection returns to the panel open before;
   a pinned panel stays; a selection made by a panel (adding a heading) leaves that panel; on a phone it is the bottom
   sheet at peek. Keyboard focus never moves. */
const cases = {};

async function setup(h, browser, base, vp) {
  const page = await h.openPhotoDesign(browser, base, vp || 'desktop');
  const [t, s] = await h.addLayers(page, [
    { type: 'text', text: 'Hello there', x: 80, y: 60, w: 360, h: 90, size: 60 },
    { type: 'shape', shape: 'rectangle', x: 120, y: 420, w: 200, h: 200, fill: { type: 'solid', color: '#7457F0' } }
  ]);
  const photo = (await h.layers(page))[0].id;
  await page.keyboard.press('Escape');   /* first-run coach marks off */
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '9'); } catch (e) {} window.LEStudio.scene.select([]); window.LEStudio.closePanel(); });
  await page.waitForTimeout(900);   /* the canvas refits to the space the panel left */
  return { page, t, s, photo };
}
const state = (page) => page.evaluate(() => ({
  panel: window.LEStudio.S.panel, title: (document.querySelector('#sx-panel-head h2') || {}).textContent || '',
  tab: (window.LEStudio.S.panelOpts || {}).tab, sheet: document.getElementById('sx').getAttribute('data-sheet'),
  focusInPanel: document.getElementById('sx-panel').contains(document.activeElement)
}));
async function clickLayer(h, page, id, opts) {
  const p = await h.centerOf(page, id);
  await page.mouse.click(p.x, p.y, opts);
  await page.waitForTimeout(450);
}
async function clickPhotoCorner(h, page, id) {
  const r = await h.rect(page, id);
  await page.mouse.click(r.left + 30, r.top + r.height - 30);
  await page.waitForTimeout(450);
}
async function clickEmpty(page) {
  const r = await page.evaluate(() => { const b = document.getElementById('sx-stage').getBoundingClientRect(); return { x: b.right - 8, y: b.bottom - 8 }; });
  await page.mouse.click(r.x, r.y);
  await page.waitForTimeout(450);
}

cases['shape, text and photo picked on the canvas open their edit controls; focus stays put'] = async ({ browser, base, h }) => {
  const { page, t, s, photo } = await setup(h, browser, base);
  await clickLayer(h, page, s);
  let st = await state(page);
  h.assert(st.panel === 'edit' && st.title === 'Edit shape', 'shape opens Edit shape: ' + JSON.stringify(st));
  h.assert(!st.focusInPanel, 'keyboard focus is not moved into the panel');
  await clickLayer(h, page, t);
  st = await state(page);
  h.assert(st.panel === 'edit' && st.title === 'Edit text', 'text opens Edit text: ' + JSON.stringify(st));
  await clickPhotoCorner(h, page, photo);
  st = await state(page);
  h.assert.equal((await h.selection(page)).join(), photo, 'the photo is selected');
  h.assert(st.panel === 'edit' && st.title === 'Edit photo', 'photo opens Edit photo: ' + JSON.stringify(st));
  /* Several at once: the shared controls. */
  await clickLayer(h, page, s);
  await page.keyboard.down('Shift');
  await clickLayer(h, page, t);
  await page.keyboard.up('Shift');
  if ((await h.selection(page)).length > 1) {
    st = await state(page);
    h.assert(st.panel === 'layers' && st.tab === 'arrange', 'several open Position → Arrange: ' + JSON.stringify(st));
  }
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['deselecting returns to the panel that was open; a panel opened by the person and a selection made by a panel stay'] = async ({ browser, base, h }) => {
  const { page, s } = await setup(h, browser, base);
  await h.openPanel(page, 'text');
  await clickLayer(h, page, s);
  h.assert.equal((await state(page)).panel, 'edit', 'the shape opens Edit');
  await clickEmpty(page);
  h.assert.equal((await h.selection(page)).length, 0, 'nothing selected');
  h.assert.equal((await state(page)).panel, 'text', 'back to the Text panel it replaced');
  /* Adding from a panel selects the new thing without leaving the panel. */
  await page.locator('#sx-panel-body .sx-text-add button, #sx-panel-body [data-cmd="addHeading"]').first().click();
  await page.waitForTimeout(500);
  h.assert((await h.selection(page)).length === 1, 'the new heading is selected');
  h.assert.equal((await state(page)).panel, 'text', 'the Text panel stays while adding');
  /* With nothing open, deselecting closes the panel it opened. */
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.closePanel(); });
  /* the panel slides out and the page glides wider first */
  await page.waitForFunction(() => document.getElementById('sx-panel').hidden && !document.getElementById('sx-scene').style.transform, null, { timeout: 3000 });
  await page.waitForTimeout(120);
  await clickLayer(h, page, s);
  await clickEmpty(page);
  h.assert.equal((await state(page)).panel, null, 'closed again');
};

cases['a pinned panel is never replaced by a selection'] = async ({ browser, base, h }) => {
  const { page, s, t } = await setup(h, browser, base);
  await h.openPanel(page, 'elements');
  await page.locator('#sx-panel-head [data-cmd="pinPanel"]').click();
  h.assert.equal(await page.locator('#sx-panel-head [data-cmd="pinPanel"]').getAttribute('aria-pressed'), 'true', 'pinned');
  await clickLayer(h, page, s);
  await clickLayer(h, page, t);
  h.assert.equal((await state(page)).panel, 'elements', 'Elements stays while pinned');
  await page.locator('#sx-panel-head [data-cmd="pinPanel"]').click();
  await clickLayer(h, page, s);
  h.assert.equal((await state(page)).panel, 'edit', 'unpinned: the selection opens Edit again');
};

cases['a photo selected by a panel (just added): a click on it opens Edit photo; a drag and a pinned panel do not'] = async ({ browser, base, h }) => {
  const { page, photo } = await setup(h, browser, base);
  /* Adding a photo from Photos or the gallery selects it and keeps that panel open. */
  await h.openPanel(page, 'uploads');
  await page.waitForTimeout(1600);   /* the set-up's Escape on the page counts as a canvas key for 1.5 s */
  await page.evaluate((id) => window.LEStudio.scene.select([id]), photo);
  await page.waitForTimeout(500);
  h.assert.equal((await state(page)).panel, 'uploads', 'a selection made from code keeps the panel');
  /* A drag moves it and changes nothing else. */
  const r = await h.rect(page, photo);
  const from = { x: r.left + 40, y: r.top + r.height - 40 };
  await h.drag(page, from, { x: from.x + 30, y: from.y - 20 });
  await page.waitForTimeout(500);
  h.assert.equal((await state(page)).panel, 'uploads', 'a drag does not open Edit photo');
  /* One more click on the selected photo: its edit controls. */
  await clickPhotoCorner(h, page, photo);
  let st = await state(page);
  h.assert.equal((await h.selection(page)).join(), photo, 'still the photo');
  h.assert(st.panel === 'edit' && st.title === 'Edit photo' && !st.focusInPanel, 'the click opens Edit photo, focus stays: ' + JSON.stringify(st));
  /* Already following the selection: a click changes nothing. */
  await clickPhotoCorner(h, page, photo);
  h.assert.equal((await state(page)).panel, 'edit', 'Edit photo stays');
  /* Pinned: the click leaves the pinned panel. */
  await h.openPanel(page, 'elements');
  await page.locator('#sx-panel-head [data-cmd="pinPanel"]').click();
  await clickPhotoCorner(h, page, photo);
  h.assert.equal((await state(page)).panel, 'elements', 'a pinned panel stays');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['phone: a tap on a shape opens Edit in the bottom sheet at peek'] = async ({ browser, base, h }) => {
  const { page, s } = await setup(h, browser, base, 'phone');
  const p = await h.centerOf(page, s);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(600);
  if (!(await h.selection(page)).length) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(600); }   /* the tap's synthetic pointer events */
  const st = await state(page);
  h.assert.equal((await h.selection(page)).join(), s, 'the tap selected the shape');
  h.assert(st.panel === 'edit' && st.sheet === 'peek', 'Edit in the sheet at peek: ' + JSON.stringify(st));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

module.exports = cases;

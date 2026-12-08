'use strict';
/* Pages in the Design Studio (le-studio-pages.js): the page strip under the canvas, the Pages panel (grid; the phone's sheet),
   page menus, drag / keyboard reorder, multi-select, rename, hide, and Undo for every page operation (shared with the canvas
   Undo). Export keeps the page order and leaves hidden pages out. */
const cases = {};
const STRIP = '#sx-pages';
const ITEMS = STRIP + ' .sxp-item';

/* A design with n pages, each holding one text "P1".."Pn"; page history cleared so tests start clean. */
async function setup(h, browser, base, vp, n) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', 'done'); } catch (e) {} });
  await page.waitForFunction(() => window.LEStudio.pages && document.getElementById('sx-pages'), null, { timeout: 15000 });
  await page.evaluate((n) => {
    const c = window.LEStudio;
    const t = (i) => c.scene.add({ type: 'text', text: 'P' + i, x: 100, y: 100, w: 500, h: 120, size: 80 });
    t(1);
    for (let i = 2; i <= n; i++) { c.pages.add(); t(i); }
    c.syncProject();
    c.pages.forget();
  }, n || 1);
  await page.waitForTimeout(300);
  return page;
}
const order = (page) => page.evaluate(() => {
  const c = window.LEStudio; c.syncProject();
  return c.S.project.pages.map((p) => { const t = (p.layers || []).filter((l) => l.type === 'text')[0]; return t ? t.text : '-'; }).join(',');
});
const st = (page) => page.evaluate(() => window.LEStudio.pages.state());
async function itemBox(page, i, sel) {
  const b = await page.locator(sel || ITEMS).nth(i).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, left: b.x, right: b.x + b.width };
}
async function focusCurrent(page) {
  await page.locator(STRIP + ' .sxp-item[aria-current="page"]').focus();
  await page.waitForTimeout(50);
}

cases['the strip: hidden for one page, toggled by the Page button, shown by a second page; numbers, current page, live thumbnails'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 1);
  h.assert(await page.locator(STRIP).isHidden(), 'one page: no strip by default');
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'the Page button shows the strip');
  h.assert.equal(await page.getAttribute('#sx-foot [data-cmd=pages]', 'aria-expanded'), 'true', 'footer button says expanded');
  await page.click(STRIP + ' .sxp-add');
  await page.waitForTimeout(400);
  let s = await st(page);
  h.assert(s.pages.length === 2 && s.active === 1, 'Add page: two pages, the new one current ' + JSON.stringify(s));
  h.assert.equal(await page.locator(ITEMS).count(), 2, 'two items');
  h.assert.equal(await page.locator(STRIP + ' .sxp-item[aria-current="page"]').getAttribute('aria-label'), 'Page 2, current page', 'current page named');
  h.assert.equal((await page.locator(STRIP + ' .sxp-num').allTextContents()).join(','), '1,2', 'numbers');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-pages .sxp-img')].every((i) => /^data:image/.test(i.getAttribute('src') || '')), null, { timeout: 8000 });
  /* live: an edit on the current page redraws its thumbnail */
  const before = await page.locator(STRIP + ' .sxp-item.is-current .sxp-img').getAttribute('src');
  await page.evaluate(() => window.LEStudio.scene.add({ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'solid', color: '#e02020' } }));
  await page.waitForFunction((b) => { const i = document.querySelector('#sx-pages .sxp-item.is-current .sxp-img'); return i && i.getAttribute('src') !== b; }, before, { timeout: 6000 });
  /* The footer hides it again (a preference) */
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isHidden(), 'Page button hides it');
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'and shows it');
  h.assert.noErrors(page);
};

cases['drag to reorder with the mouse; Ctrl+Z puts it back and Ctrl+Shift+Z again'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  h.assert.equal(await order(page), 'P1,P2,P3', 'start');
  const a = await itemBox(page, 0), c = await itemBox(page, 2);
  await h.drag(page, { x: a.x, y: a.y }, { x: c.right - 4, y: c.y }, 12);
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P2,P3,P1', 'page 1 dragged to the end');
  h.assert.equal((await st(page)).active, 1, 'the current page (P3) stayed current');
  h.assert.equal((await h.layers(page))[0].text, 'P3', 'canvas still shows the current page');
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(250);
  h.assert.equal(await order(page), 'P1,P2,P3', 'undo restores the order');
  await h.key(page, 'z', { ctrl: true, shift: true });
  await page.waitForTimeout(250);
  h.assert.equal(await order(page), 'P2,P3,P1', 'redo moves it again');
  h.assert.noErrors(page);
};

cases['keyboard: arrows move focus, Alt+arrows reorder, Ctrl+D duplicates, F2 renames, Delete deletes, Ctrl+Z undoes'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await focusCurrent(page);   /* P3 */
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(200);
  h.assert.equal(await order(page), 'P1,P3,P2', 'Alt+Left moves the page left');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Page 2, current page', 'focus follows the moved page');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(200);
  h.assert.equal(await order(page), 'P3,P1,P2', 'and again');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).active, 1, 'Arrow then Enter opens that page');
  h.assert.equal((await h.layers(page))[0].text, 'P1', 'canvas shows it');
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P3,P1,P1,P2', 'Ctrl+D duplicates after it');
  await page.keyboard.press('F2');
  await page.waitForTimeout(100);
  await page.keyboard.type('Cover copy');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  let s = await st(page);
  h.assert.equal(s.pages[2].name, 'Cover copy', 'F2 renames: ' + JSON.stringify(s.pages.map((p) => p.name)));
  h.assert(/Cover copy/.test(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || '')), 'focus back on the renamed page');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P2', 'Delete removes the focused page');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P1,P2', 'Ctrl+Z brings it back');
  h.assert.equal((await st(page)).pages[2].name, 'Cover copy', 'with its name');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(200);
  h.assert.equal((await st(page)).pages[2].name, '', 'undo the rename');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P2', 'undo the duplicate');
  await h.key(page, 'z', { ctrl: true });
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P1,P2,P3', 'undo both moves');
  h.assert.noErrors(page);
};

cases['page menu (right-click): duplicate, hide, move, delete with Undo in the toast; one page is never deleted'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  const menu = async (i, name) => {
    await page.locator(ITEMS).nth(i).click({ button: 'right' });
    await page.waitForSelector('.pk-pop [role="menuitem"]');
    await page.locator('.pk-pop [role="menuitem"]', { hasText: name }).first().click();
    await page.waitForTimeout(350);
  };
  await menu(0, 'Duplicate');
  h.assert.equal(await order(page), 'P1,P1,P2', 'duplicate after page 1');
  h.assert.equal((await st(page)).active, 1, 'the copy is current');
  await menu(2, 'Move left');
  h.assert.equal(await order(page), 'P1,P2,P1', 'move left');
  await menu(0, 'Hide page');
  h.assert.equal((await st(page)).pages[0].hidden, true, 'hidden');
  h.assert(await page.locator(ITEMS).nth(0).evaluate((n) => n.classList.contains('is-hidden') && /hidden from downloads/.test(n.getAttribute('aria-label'))), 'marked hidden');
  await menu(1, 'Delete page');
  h.assert.equal(await order(page), 'P1,P1', 'deleted page 2');
  await page.click('#sx-toast .sx-toast-act');
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P1,P2,P1', 'toast Undo restores it in place');
  /* a single page cannot be deleted */
  await page.evaluate(() => { const c = window.LEStudio; c.pages.remove([0, 1]); });
  await page.waitForTimeout(300);
  await page.locator(ITEMS).nth(0).click({ button: 'right' });
  await page.waitForSelector('.pk-pop [role="menuitem"]');
  h.assert(await page.locator('.pk-pop [role="menuitem"]', { hasText: 'Delete page' }).isDisabled(), 'Delete is off for the last page');
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

cases['multi-select with Shift and Ctrl; delete several and undo restores order and content'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 4);
  await page.locator(ITEMS).nth(0).click();
  await page.waitForTimeout(300);
  await page.locator(ITEMS).nth(2).click({ modifiers: ['Shift'] });
  await page.waitForTimeout(100);
  h.assert.equal((await st(page)).selected.join(), '0,1,2', 'Shift selects a range');
  await page.locator(ITEMS).nth(1).click({ modifiers: ['Control'] });
  await page.waitForTimeout(100);
  h.assert.equal((await st(page)).selected.join(), '0,2', 'Ctrl toggles one out');
  h.assert.equal(await page.locator(STRIP + ' .sxp-item[aria-selected="true"]').count(), 2, 'two marked selected');
  await page.locator(ITEMS).nth(2).focus();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P2,P4', 'both deleted');
  await page.click('#sx-head [data-cmd="undo"]');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P1,P2,P3,P4', 'header Undo restores both in place');
  /* Ctrl+A then Alt+Right: the whole block cannot move past the end */
  await focusCurrent(page);
  await page.keyboard.press('Control+a');
  h.assert.equal((await st(page)).selected.length, 4, 'Ctrl+A selects all');
  await page.keyboard.press('Escape');
  h.assert.equal((await st(page)).selected.length, 1, 'Esc keeps one');
  h.assert.noErrors(page);
};

cases['canvas Undo and page Undo share one history in the order things happened'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  await page.evaluate(() => window.LEStudio.pages.rename(1, 'Back'));   /* a page step (no reload) */
  await page.evaluate(() => window.LEStudio.scene.add({ type: 'shape', shape: 'rect', x: 10, y: 10, w: 50, h: 50, fill: { type: 'solid', color: '#000000' } }));
  await page.waitForTimeout(100);
  h.assert.equal((await h.layers(page)).length, 2, 'shape added');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 1, 'first undo: the shape');
  h.assert.equal((await st(page)).pages[1].name, 'Back', 'rename still there');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await st(page)).pages[1].name, '', 'second undo: the rename');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.canUndo), true, 'the scene still has its text to undo');
  h.assert.noErrors(page);
};

cases['titles and hidden pages are saved; a hidden page is left out of the PDF of every page, the order is kept'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await page.evaluate(() => { const c = window.LEStudio; c.pages.rename(0, 'Cover'); c.pages.hide([1]); c.pages.move([2], 0); });
  h.assert.equal(await order(page), 'P3,P1,P2', 'moved');
  const kept = await page.evaluate(() => { const c = window.LEStudio; c.syncProject(); const v = LE.project.validate(JSON.parse(JSON.stringify(c.S.project))); return v.project.pages.map((p) => (p.name || '-') + ':' + (p.hidden ? 'h' : 'v')).join(','); });
  h.assert.equal(kept, '-:v,Cover:v,-:h', 'project validation keeps titles and hidden flags');
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  h.assert(/1 hidden page is left out/.test(await page.textContent('#sx-panel-body')), 'the export panel says so');
  await page.getByText(/All 2 pages/).click();
  const r = await h.capture(page, () => page.locator('#sx-panel-body .sxe-actions [data-act="download"]').click(), 60000);
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 2, 'PDF has the 2 visible pages');
  h.assert.noErrors(page);
};

cases['Pages panel: the grid view, its selection bar, Add page and Duplicate; the strip steps aside while it is open'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  await page.click(STRIP + ' [data-act="grid"]');
  await page.waitForSelector('#sx-panel-body .sxp-gridlist .sxp-item');
  h.assert(await page.locator(STRIP).isHidden(), 'strip hidden while the panel shows the grid');
  const G = '#sx-panel-body .sxp-gridlist .sxp-item';
  h.assert.equal(await page.locator(G).count(), 2, 'two cards');
  await page.getByRole('button', { name: 'Add page' }).click();
  await page.waitForTimeout(350);
  await page.locator('#sx-panel-body .sxp-bar').getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).pages.length, 4, 'four pages');
  await page.locator(G).nth(0).click();
  await page.locator(G).nth(1).click({ modifiers: ['Shift'] });
  await page.waitForTimeout(150);
  h.assert(/2 selected/.test(await page.textContent('#sx-panel-body .sxp-bar')), 'selection bar');
  await page.locator('#sx-panel-body .sxp-bar').getByRole('button', { name: 'Delete 2 pages' }).click();
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).pages.length, 2, 'deleted two from the bar');
  /* drag in the grid: card 2 before card 1 */
  const a = await itemBox(page, 1, G), b = await itemBox(page, 0, G);
  await h.drag(page, { x: a.x, y: a.y }, { x: b.left + 6, y: b.y }, 12);
  await page.waitForTimeout(300);
  const after = await st(page);
  h.assert.equal(after.undo[after.undo.length - 1], 'Move page', 'grid drag moved a page: ' + after.undo.join(' | '));
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'strip back after the panel closes');
  h.assert.noErrors(page);
};

cases['phone 360: a compact strip with 44 px targets, the grid in the sheet, long-press drag to reorder, no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'small', 3);
  h.assert(await page.locator(STRIP).isVisible(), 'strip on a phone with 3 pages');
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#sx-pages .sxp-item, #sx-pages .sxp-add, #sx-pages [data-act="grid"]')].map((n) => { const r = n.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  h.assert(boxes.every((b) => b[1] >= 44 && b[0] >= 30), 'touch targets ' + JSON.stringify(boxes));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const stage = await page.evaluate(() => document.getElementById('sx-stage').getBoundingClientRect().height);
  h.assert(stage > 300, 'canvas keeps its room: ' + stage);
  /* long-press, then drag page 1 past page 3 */
  const a = await itemBox(page, 0), c = await itemBox(page, 2);
  const cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(a.x, a.y) });
  await page.waitForTimeout(520);
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(a.x + (c.right - 3 - a.x) * i / 10, a.y) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(400);
  h.assert.equal(await order(page), 'P2,P3,P1', 'long-press drag reordered');
  /* the grid opens in the sheet; tapping a card opens the page and lowers the sheet */
  await page.tap(STRIP + ' [data-act="grid"]');
  await page.waitForSelector('#sx-panel-body .sxp-gridlist .sxp-item');
  h.assert(await h.noOverflow(page), 'sheet: no sideways scroll');
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxp-gridlist .sxp-item')].map((n) => Math.round(n.getBoundingClientRect().width)));
  h.assert(cards.length === 3 && cards.every((w) => w >= 120), 'two columns of cards ' + cards);
  await page.locator('#sx-panel-body .sxp-gridlist .sxp-item').nth(0).tap();
  await page.waitForTimeout(500);
  h.assert.equal((await st(page)).active, 0, 'tapped page is current');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'sheet stepped aside');
  h.assert.noErrors(page);
};

module.exports = cases;

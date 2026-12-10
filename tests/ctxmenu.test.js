'use strict';
/* Round 4: the right-click menu (mouse, long press, Shift+F10), the richer quick toolbar, and the "change all" suggestion
   after a font or colour change (assets/js/le-studio-ctxmenu.js, the action registry ctx.actions in le-studio.js). */
const cases = {};

const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];

async function studio(browser, base, h, vp) {
  const page = await h.studioWithSample(browser, base, vp || 'desktop');
  page.setDefaultTimeout(12000);
  await page.evaluate(() => window.LEStudio.coach && window.LEStudio.coach('off'));
  const ids = await h.addLayers(page, [
    { type: 'text', text: 'Hello world', x: 100, y: 120, w: 500, h: 100, size: 72, font: 'Inter' },
    { type: 'shape', shape: 'rect', x: 640, y: 480, w: 300, h: 200, fill: { type: 'solid', color: '#ff3366' } },
    { type: 'text', text: 'Second', x: 100, y: 560, w: 400, h: 80, size: 50, font: 'Inter' }
  ]);
  await h.need(page, 'ctxmenu');
  await page.evaluate(() => window.LEStudio.scene.select([]));
  return { page, text: ids[0], shape: ids[1], text2: ids[2] };
}
const menuRows = (page, sel) => page.evaluate((s) => [...document.querySelectorAll((s || '#sx-ctx') + ' .pk-menu-row')].map((b) => ({ label: b.querySelector('span').textContent, cmd: b.dataset.ctxCmd || '', sub: b.getAttribute('aria-haspopup') === 'menu', disabled: b.disabled })), sel);
const focused = (page) => page.evaluate(() => (document.activeElement && document.activeElement.querySelector && document.activeElement.querySelector('span') ? document.activeElement.querySelector('span').textContent : document.activeElement && document.activeElement.id));
async function rightClick(page, h, id) {
  const p = await h.centerOf(page, id);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.waitForSelector('#sx-ctx');
  await page.waitForTimeout(80);
}

cases['right-click on an item selects it and opens its menu, grouped, with shortcuts, drawn from the shared registry'] = async ({ browser, base, h }) => {
  const { page, text, shape } = await studio(browser, base, h);
  await h.select(page, [shape]);
  await rightClick(page, h, text);
  h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([text]), 'right-click selects the item under the pointer');
  const rows = await menuRows(page);
  const labels = rows.map((r) => r.label);
  for (const l of ['Cut', 'Copy', 'Paste', 'Duplicate', 'Edit text', 'Order', 'Align to page', 'Flip and rotate', 'Transparency…', 'Copy style', 'Lock', 'Delete']) h.assert(labels.includes(l), 'menu has ' + l + ': ' + labels);
  h.assert(rows.find((r) => r.label === 'Paste').disabled, 'Paste is off until something is copied');
  h.assert(await page.locator('#sx-ctx kbd', { hasText: 'Ctrl D' }).count() === 1, 'shortcuts are shown');
  h.assert(await page.locator('#sx-ctx hr.pk-menu-sep').count() >= 4, 'grouped with separators');
  /* the same registry as the mini bar's More: every command in More is in the right-click menu (top level or a submenu) */
  const reg = await page.evaluate(() => { const out = []; window.LEStudio.actions().forEach((g) => g.items.forEach((it) => { if (it.cmd) out.push(it.cmd); (it.sub || []).forEach((s) => out.push(s.cmd)); })); return out; });
  const top = await page.evaluate(() => window.LEStudio.actions().map((g) => g.items.map((i) => i.label)).flat());
  h.assert.equal(JSON.stringify(labels), JSON.stringify(top), 'the menu is the registry, in order');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('sx-ctx'));
  await page.waitForSelector('#sx-mini:not([hidden]) [data-cmd="more"]');
  await page.click('#sx-mini [data-cmd="more"]');
  const more = await page.evaluate(() => [...document.querySelectorAll('#sx-pop [data-cmd]')].map((b) => b.dataset.cmd));
  h.assert(more.length > 4, 'the mini bar More lists actions');
  for (const m of more) h.assert(reg.includes(m), 'More command ' + m + ' is in the right-click registry');
  h.assert.noErrors(page);
};

cases['the menu runs commands: submenu order, copy and paste at the pointer, lock then unlock a locked item'] = async ({ browser, base, h }) => {
  const { page, text, shape } = await studio(browser, base, h);
  await rightClick(page, h, shape);
  await page.hover('#sx-ctx .pk-menu-row:has-text("Order")');
  await page.waitForSelector('.sx-ctx.is-sub');
  await page.click('.sx-ctx.is-sub .pk-menu-row:has-text("Send to back")');
  let ls = await h.layers(page);
  h.assert.equal(ls[0].id, shape, 'Send to back moved the shape to the bottom');
  /* copy, then paste on empty canvas at the click */
  await rightClick(page, h, text);
  await page.click('#sx-ctx .pk-menu-row:has-text("Copy")');
  const st = await page.evaluate(() => { const r = document.getElementById('sx-stage').getBoundingClientRect(); return { x: r.left + 30, y: r.bottom - 30 }; });
  await page.mouse.click(st.x, st.y, { button: 'right' });
  await page.waitForSelector('#sx-ctx');
  h.assert.equal((await h.selection(page)).length, 0, 'right-click on empty canvas clears the selection');
  const canvas = (await menuRows(page)).map((r) => r.label);
  for (const l of ['Paste', 'Select all', 'Background colour…', 'Add page']) h.assert(canvas.includes(l), 'canvas menu has ' + l);
  /* a pointer on empty canvas may still be over the background photo; whichever, the menu offers Paste */
  const n0 = (await h.layers(page)).length;
  await page.click('#sx-ctx .pk-menu-row:has-text("Paste")');
  ls = await h.layers(page);
  h.assert.equal(ls.length, n0 + 1, 'pasted one copy');
  const pasted = ls[ls.length - 1];
  h.assert.equal(pasted.text, 'Hello world', 'the copy is the text');
  /* lock through the menu; a locked item still gets its menu, with Unlock */
  await rightClick(page, h, text);
  await page.click('#sx-ctx .pk-menu-row:has-text("Lock")');
  h.assert((await h.layers(page)).find((l) => l.id === text).locked, 'locked');
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await rightClick(page, h, text);
  const rows = (await menuRows(page)).map((r) => r.label);
  h.assert(rows.includes('Unlock'), 'a locked item offers Unlock: ' + rows);
  h.assert((await menuRows(page)).find((r) => r.label === 'Delete').disabled, 'Delete is off while locked');
  await page.click('#sx-ctx .pk-menu-row:has-text("Unlock")');
  h.assert(!(await h.layers(page)).find((l) => l.id === text).locked, 'unlocked');
  h.assert.noErrors(page);
};

cases['keyboard: Shift+F10 opens it, arrows, submenus, type-ahead (no stray shortcuts), Enter runs, Escape returns focus'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h);
  await h.select(page, [text]);
  await page.focus('#sx-scene');
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('#sx-ctx');
  h.assert.equal(await focused(page), 'Cut', 'focus starts on the first item');
  h.assert.equal(await page.getAttribute('#sx-ctx', 'role'), 'menu', 'role=menu');
  await page.keyboard.press('ArrowUp');
  h.assert.equal(await focused(page), 'Delete', 'ArrowUp wraps to the last item');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await focused(page), 'Duplicate', 'disabled Paste is skipped');
  const n0 = (await h.layers(page)).length;
  await page.keyboard.press('t');
  h.assert.equal(await focused(page), 'Transparency…', 'type-ahead finds Transparency');
  h.assert.equal((await h.layers(page)).length, n0, 'type-ahead does not trigger the T (add text) shortcut');
  await page.keyboard.press('o');
  await page.waitForTimeout(700);
  await page.keyboard.press('o');
  h.assert.equal(await focused(page), 'Order', 'type-ahead finds Order');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.sx-ctx.is-sub');
  h.assert.equal(await focused(page), 'Bring to front', 'ArrowRight opens the submenu on its first item');
  h.assert.equal(await page.getAttribute('#sx-ctx .pk-menu-row[aria-haspopup="menu"][aria-expanded="true"]', 'aria-controls'), 'sx-ctx-sub-1', 'the open submenu is linked');
  await page.keyboard.press('ArrowLeft');
  h.assert.equal(await page.locator('.sx-ctx.is-sub').count(), 0, 'ArrowLeft closes the submenu');
  h.assert.equal(await focused(page), 'Order', 'and returns to its row');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('sx-ctx'));
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.id === 'sx-scene'), 'Escape returns focus to the canvas');
  /* the context-menu key works too, and Enter runs the item */
  await page.keyboard.press('ContextMenu');
  await page.waitForSelector('#sx-ctx');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await focused(page), 'Duplicate', 'context-menu key: Duplicate reached');
  await page.keyboard.press('Enter');
  h.assert.equal((await h.layers(page)).length, n0 + 1, 'Enter on Duplicate duplicated');
  /* Ctrl+A selects everything */
  await page.focus('#sx-scene');
  await page.keyboard.press('Control+a');
  h.assert.equal((await h.selection(page)).length, n0 + 1, 'Ctrl+A selects all');
  h.assert.noErrors(page);
};

cases['the menu stays inside the window at the edges, and a submenu flips to the left'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h);
  const st = await page.evaluate(() => { const r = document.getElementById('sx-stage').getBoundingClientRect(); return { r: r.right - 4, b: r.bottom - 4 }; });
  await page.evaluate(() => window.LEStudio.scene.select([window.LEStudio.scene.layers()[1].id]));
  await page.evaluate(([x, y]) => window.LEStudioCtxMenu.open(x, y, {}), [st.r, st.b]);
  await page.waitForSelector('#sx-ctx');
  await page.hover('#sx-ctx .pk-menu-row:has-text("Flip and rotate")');
  await page.waitForSelector('.sx-ctx.is-sub.is-on');
  await page.waitForTimeout(300);   /* let the open animation (scale .96 → 1) finish before measuring */
  const m = await page.evaluate(() => [...document.querySelectorAll('.sx-ctx')].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, sub: e.classList.contains('is-sub') }; }));
  for (const r of m) h.assert(r.l >= 0 && r.t >= 0 && r.r <= 1440 && r.b <= 900, 'menu inside the window: ' + JSON.stringify(r));
  const root = m.find((r) => !r.sub), sub = m.find((r) => r.sub);
  h.assert(sub.r <= root.l + 10 && sub.l < root.l,'the submenu opened to the left of the menu near the right edge: ' + JSON.stringify(m));
  h.assert.noErrors(page);
};

cases['all 8 skins, light and dark: the menu is opaque enough and its text reads (AA)'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h);
  await h.select(page, [text]);
  for (const theme of ['light', 'dark']) {
    for (const skin of SKINS) {
      await page.evaluate(([s, t]) => { const d = document.documentElement; d.setAttribute('data-theme', t); if (s === 'clear') d.removeAttribute('data-skin'); else d.setAttribute('data-skin', s); }, [skin, theme]);
      await page.evaluate(() => { window.LEStudioCtxMenu.close(); const r = window.LEStudio.scene.screenRect(window.LEStudio.sel()[0]); window.LEStudioCtxMenu.open(r.left + 20, r.top + 20, {}); });
      await page.waitForSelector('#sx-ctx.is-on');
      await page.waitForTimeout(200);
      const res = await page.evaluate(() => {
        const m = document.getElementById('sx-ctx');
        const cs = getComputedStyle(m);
        const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const bg = parse(cs.backgroundColor);
        const row = m.querySelector('.pk-menu-row:not([disabled]) span');
        const fg = parse(getComputedStyle(row).color);
        const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
        const a = lum(fg), b = lum(bg);
        return { alpha: bg.length > 3 ? bg[3] : 1, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), radius: parseFloat(cs.borderTopLeftRadius) };
      });
      h.assert(res.alpha >= 0.6, skin + ' ' + theme + ': menu background alpha ' + res.alpha);
      h.assert(res.ratio >= 4.5, skin + ' ' + theme + ': item text contrast ' + res.ratio.toFixed(2));
    }
  }
  h.assert.noErrors(page);
};

cases['phone: a long press opens the actions as a sheet with 44 px rows, and they work'] = async ({ browser, base, h }) => {
  const { page, shape } = await studio(browser, base, h, 'small');
  const p = await h.centerOf(page, shape);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForSelector('.sx-ctx-sheet .pk-menu-row');
  h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([shape]), 'the pressed shape is selected');
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.sx-ctx-sheet .pk-menu-row')].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)));
  h.assert(sizes.length > 6 && sizes.every((s) => s >= 44), 'rows are 44 px: ' + sizes);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const n0 = (await h.layers(page)).length;
  await page.waitForTimeout(450);   /* the lifting finger's own click is ignored for a moment */
  await page.locator('.sx-ctx-sheet .pk-menu-row', { hasText: 'Duplicate' }).click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0);
  await page.waitForFunction(() => !document.querySelector('.sx-ctx-sheet'), null, { timeout: 2000 });   /* the sheet closed */
  await cdp.detach().catch(() => {});
  h.assert.noErrors(page);
};

cases['quick toolbar: shapes get Corners and Transparency, groups get Align; it fits at 360 px with 44 px targets'] = async ({ browser, base, h }) => {
  const { page, shape, text, text2 } = await studio(browser, base, h);
  await h.select(page, [shape]);
  await page.waitForSelector('#sx-tool [data-cmd="corners"]');
  await page.click('#sx-tool [data-cmd="corners"]');
  const slider = page.locator('#sx-pop input[type="range"]').first();
  await slider.evaluate((el) => { el.value = 20; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  const s = (await h.layers(page)).find((l) => l.id === shape);
  h.assert.equal(s.shape, 'rounded-rect', 'a rectangle with corners becomes a rounded rectangle');
  h.assert(Math.abs(s.radius - 40) < 1, 'radius is 20 % of the short side: ' + s.radius);
  await page.keyboard.press('Escape');
  h.assert(await page.locator('#sx-tool [data-cmd="opacity"]').count() === 1, 'Transparency is on the shape toolbar (or in its More)');
  await page.evaluate((ids) => window.LEStudio.scene.group(ids), [text, text2]);
  await page.waitForSelector('#sx-tool[data-kind="group"] [data-cmd="alignMenu"]');
  /* phone at 360: no sideways scroll, every visible toolbar button is at least 44 px */
  const small = await studio(browser, base, h, 'small');
  for (const id of [small.text, small.shape]) {
    await h.select(small.page, [id]);
    await small.page.waitForTimeout(300);
    const m = await small.page.evaluate(() => { const t = document.getElementById('sx-tool'); const bs = [...t.querySelectorAll(':scope > button, :scope > .sx-tb-size')].filter((b) => !b.hidden && b.offsetParent); return { over: t.scrollWidth - t.clientWidth, sizes: bs.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }) }; });
    h.assert(m.over <= 1, 'toolbar fits at 360: ' + m.over);
    h.assert(m.sizes.every(([w, hh]) => w >= 44 && hh >= 44), 'phone toolbar targets ≥ 44 px: ' + JSON.stringify(m.sizes));
    h.assert(await h.noOverflow(small.page), 'no sideways scroll at 360');
  }
  h.assert.noErrors(page);
};

cases['the mini bar never covers a selection that leaves room above, below or beside it'] = async ({ browser, base, h }) => {
  const { page } = await studio(browser, base, h);
  const d = await page.evaluate(() => { const x = window.LEStudio.doc(); return { w: x.width, h: x.height }; });
  /* tall item: full height of the page, narrow: no room above or below on screen, room beside it */
  const [tall] = await h.addLayers(page, [{ type: 'shape', shape: 'rect', x: d.w * 0.45, y: -40, w: d.w * 0.1, h: d.h + 80, fill: { type: 'solid', color: '#222222' } }]);
  await page.evaluate(() => window.LEStudio.fit());
  await h.select(page, [tall]);
  await page.waitForSelector('#sx-mini:not([hidden])');
  await page.waitForTimeout(150);
  const o = await page.evaluate((id) => { const a = document.getElementById('sx-mini').getBoundingClientRect(); const b = window.LEStudio.scene.screenRect(id); return { a: [a.left, a.top, a.right, a.bottom], b: [b.left, b.top, b.right, b.bottom] }; }, tall);
  const overlap = !(o.a[2] <= o.b[0] || o.a[0] >= o.b[2] || o.a[3] <= o.b[1] || o.a[1] >= o.b[3]);
  h.assert(!overlap, 'mini bar ' + o.a + ' overlaps the item ' + o.b);
  h.assert.noErrors(page);
};

cases['change all: a new font offers to change the other texts on every page, one click, one undo, once per pair'] = async ({ browser, base, h }) => {
  const { page, text, text2 } = await studio(browser, base, h);
  /* a second page with another Inter text */
  await page.evaluate(() => { const c = window.LEStudio; c.addPage(false); });
  await page.waitForFunction(() => window.LEStudio.S.project.activePage === 1);
  await h.addLayers(page, [{ type: 'text', text: 'Page two', x: 80, y: 80, w: 400, h: 80, size: 50, font: 'Inter' }]);
  await page.evaluate(() => window.LEStudio.switchPage(0));
  await page.waitForFunction(() => window.LEStudio.S.project.activePage === 0);
  await page.waitForTimeout(300);
  await h.select(page, [text]);
  await page.evaluate((id) => window.LEStudio.patch([id], { font: 'Playfair Display' }), text);
  await page.waitForSelector('#sx-ra.is-on', { timeout: 4000 });
  const msg = await page.textContent('#sx-ra .sx-ra-msg');
  h.assert(/Change all 2 other ‘Inter’ texts on all pages to ‘Playfair Display’\?/.test(msg), 'message: ' + msg);
  h.assert.equal(await page.getAttribute('#sx-ra', 'role'), 'status', 'announced politely');
  await page.click('#sx-ra .sx-ra-go');
  const fonts = () => page.evaluate(() => { const c = window.LEStudio; c.syncProject(); return c.S.project.pages.map((pg, i) => (i === c.S.project.activePage ? c.doc() : pg).layers.filter((l) => l.type === 'text').map((l) => l.font)); });
  let f = await fonts();
  h.assert(f.flat().every((x) => x === 'Playfair Display'), 'every text on every page changed: ' + JSON.stringify(f));
  h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([text]), 'the selection is kept');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  f = await fonts();
  h.assert.equal(JSON.stringify(f), JSON.stringify([['Playfair Display', 'Inter'], ['Inter']]), 'one undo reverts the change on every page');
  /* the same pair again: no second offer this session */
  await page.waitForTimeout(400);
  await h.select(page, [text2]);
  await page.evaluate((id) => window.LEStudio.patch([id], { font: 'Playfair Display' }), text2);
  await page.waitForTimeout(1500);
  h.assert(!(await page.locator('#sx-ra.is-on').count()), 'no nagging: the same pair is offered once per session');
  h.assert.noErrors(page);
};

cases['change all: a colour waits until the picker closes, follows the final choice, and can be dismissed'] = async ({ browser, base, h }) => {
  const { page, shape, text } = await studio(browser, base, h);
  const [s2, t3] = await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 200, y: 300, w: 120, h: 120, fill: { type: 'solid', color: '#FF3366' } },
    { type: 'text', text: 'Pink', x: 500, y: 300, w: 200, h: 60, size: 40, font: 'Inter', color: '#ff3366' }]);
  await h.select(page, [shape]);
  await page.waitForSelector('#sx-tool [data-cmd="fill"]');
  await page.click('#sx-tool [data-cmd="fill"]');   /* the colour popover is open: a choice in progress */
  await page.waitForSelector('#sx-pop:not([hidden])');
  await page.evaluate((id) => window.LEStudio.patch([id], { fill: { type: 'solid', color: '#00aa55' } }, 'g1'), shape);
  await page.waitForTimeout(1200);
  h.assert(!(await page.locator('#sx-ra.is-on').count()), 'nothing while the colour picker is open');
  await page.evaluate((id) => window.LEStudio.patch([id], { fill: { type: 'solid', color: '#3355ff' } }, 'g1'), shape);
  await page.evaluate(() => window.LEStudio.closePop());
  await page.waitForSelector('#sx-ra.is-on', { timeout: 4000 });
  const msg = await page.textContent('#sx-ra .sx-ra-msg');
  h.assert(/Change all 2 other #FF3366 items to #3355FF\?/.test(msg), 'offers the final colour: ' + msg);
  await page.click('#sx-ra .sx-ra-x');
  await page.waitForFunction(() => document.getElementById('sx-ra').hidden);
  const ls = await h.layers(page);
  h.assert.equal(ls.find((l) => l.id === s2).fill.color.toLowerCase(), '#ff3366', 'dismiss changes nothing');
  void text; void t3;
  h.assert.noErrors(page);
};

cases['change all: Change all recolours text, fills and borders in one undo step'] = async ({ browser, base, h }) => {
  const { page, shape } = await studio(browser, base, h);
  const [s2, t3] = await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 200, y: 300, w: 120, h: 120, fill: { type: 'solid', color: '#ffffff' }, stroke: { width: 6, color: '#ff3366' } },
    { type: 'text', text: 'Pink', x: 500, y: 300, w: 200, h: 60, size: 40, font: 'Inter', color: '#FF3366' }]);
  await h.select(page, [shape]);
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate((id) => window.LEStudio.patch([id], { fill: { type: 'solid', color: '#3355ff' } }), shape);
  await page.waitForSelector('#sx-ra.is-on', { timeout: 4000 });
  await page.click('#sx-ra .sx-ra-go');
  let ls = await h.layers(page);
  h.assert.equal(ls.find((l) => l.id === s2).stroke.color.toLowerCase(), '#3355ff', 'border recoloured');
  h.assert.equal(ls.find((l) => l.id === t3).color.toLowerCase(), '#3355ff', 'text recoloured');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 2, 'the change and the change-all are two undo steps');
  await page.evaluate(() => window.LEStudio.scene.undo());
  ls = await h.layers(page);
  h.assert.equal(ls.find((l) => l.id === t3).color.toLowerCase(), '#ff3366', 'one undo reverts every item');
  h.assert.equal(ls.find((l) => l.id === shape).fill.color.toLowerCase(), '#3355ff', '…and keeps the first change');
  h.assert.noErrors(page);
};

/* Desktop UX pass (Dec 2026): a full menu fits a laptop window, so Delete (the last row) is not hidden in a scroll; a window
   too short for it fades the bottom edge while there is more below. */
cases['the menu fits a 900px window whole; in a short window its bottom fades while more is below'] = async ({ browser, base, h }) => {
  const { page, text } = await studio(browser, base, h);
  await rightClick(page, h, text);
  let m = await page.evaluate(() => { const e = document.getElementById('sx-ctx'); const r = e.getBoundingClientRect(); return { sh: e.scrollHeight, ch: e.clientHeight, top: r.top, bottom: r.bottom, more: e.classList.contains('is-more') }; });
  h.assert(m.sh <= m.ch + 2, 'no hidden rows at 1440x900: ' + JSON.stringify(m));
  h.assert(!m.more && m.top >= 0 && m.bottom <= 900, 'inside the window, no fade: ' + JSON.stringify(m));
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 520 });
  await page.waitForTimeout(400);
  await rightClick(page, h, text);
  m = await page.evaluate(() => { const e = document.getElementById('sx-ctx'); return { sh: e.scrollHeight, ch: e.clientHeight, more: e.classList.contains('is-more') }; });
  h.assert(m.sh > m.ch && m.more, 'short window: scrolls and says so: ' + JSON.stringify(m));
  await page.evaluate(() => { const e = document.getElementById('sx-ctx'); e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); });
  await page.waitForTimeout(100);
  h.assert(!(await page.evaluate(() => document.getElementById('sx-ctx').classList.contains('is-more'))), 'at the end the fade goes');
  h.assert.noErrors(page);
};


module.exports = cases;

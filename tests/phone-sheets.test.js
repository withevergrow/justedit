'use strict';
/* Phone sheets (390x844 and 360x740 with touch): the font list gets the room, and every kind of sheet that rises from the
   bottom has a grip, follows the finger to full and moves by one set of rules (LE.motion.grab, le-motion.js): below full a
   drag up on the content raises the sheet before the content scrolls; at full the content scrolls; a drag down on content
   at its top lowers the sheet; pulled down far it closes. Kinds: the studio panel, popover sheets (colours, Menu), dialogs
   from the bottom edge (openModal), LE.pk.sheet (the long-press menu), and the lab dialogs' Library | Settings sheet. */
const cases = {};

async function fontPanel(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp, 'Instagram post');
  await h.need(page, ['fonts']);
  await page.evaluate(() => { const c = window.LEStudio; const id = c.addText({ text: 'Hello', font: 'Inter', size: 80 }); c.scene.select([id]); });
  await page.waitForTimeout(400);
  await h.openPanel(page, 'fonts');
  await page.waitForSelector('.sf-row');
  await page.waitForTimeout(700);
  return page;
}
/* how much of the font list shows: from below the sticky bar to the bottom of the panel body */
function fontGeo(page) {
  return page.evaluate(() => {
    const body = document.getElementById('sx-panel-body').getBoundingClientRect();
    const bar = document.querySelector('.sf-bar').getBoundingClientRect(), list = document.querySelector('.sf-list').getBoundingClientRect();
    const cur = document.querySelector('.sf-current');
    const rows = Array.from(document.querySelectorAll('.sf-row')).filter((r) => { const b = r.getBoundingClientRect(); return b.top >= Math.max(body.top, bar.bottom) - 1 && b.bottom <= body.bottom + 1; }).length;
    return { vh: innerHeight, sheet: window.LEStudio.S.sheet, bar: Math.round(bar.height), card: cur ? Math.round(cur.getBoundingClientRect().height) : 0, list: Math.round(body.bottom - Math.max(body.top, bar.bottom, list.top)), rows: rows, scroll: document.getElementById('sx-panel-body').scrollTop };
  });
}

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';

  cases[tag + ' font list: compact sticky bar and folded card, rows in view at half, most of the screen at full'] = async ({ browser, base, h }) => {
    const page = await fontPanel(h, browser, base, vp);
    const a = await fontGeo(page);
    h.assert.equal(a.sheet, 'half', 'with text selected the font sheet opens at half, so a tried font shows on the words');
    h.assert(a.bar <= 120, 'the sticky search and filters take two rows at most: ' + JSON.stringify(a));
    h.assert(a.card <= 72, 'the selected font card folds to one line: ' + JSON.stringify(a));
    h.assert(a.rows >= (a.vh < 800 ? 1 : 2), /* (the canvas keeps 40 % of the screen) */ 'font rows show at half without scrolling: ' + JSON.stringify(a));
    /* Font options opens the rest of the card (nothing is lost) */
    await page.locator('.sf-cur-more').tap();
    await page.waitForTimeout(200);
    h.assert(await page.isVisible('.sf-current .sf-cur-save') && await page.isVisible('.sf-current .sx-slider, .sf-current .sx-seg'), 'Font options shows weight and saving');
    await page.locator('.sf-cur-more').tap();
    await page.waitForTimeout(200);
    /* a drag up on the list raises the sheet to full; the list has not scrolled */
    const r = await page.locator('.sf-row').nth(1).boundingBox();
    await h.touchDrag(page, { x: 200, y: r.y + 20 }, { x: 200, y: r.y - 200 }, 12);
    await page.waitForTimeout(700);
    const b = await fontGeo(page);
    h.assert.equal(b.sheet, 'full', 'a drag up on the list takes the sheet to full');
    h.assert(b.scroll === 0, 'the list did not scroll while the sheet rose: ' + b.scroll);
    h.assert(b.list >= b.vh * 0.45 && b.rows >= 6, 'at full the list has most of the screen: ' + JSON.stringify(b));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' panel sheet: content drags follow the sheet rules (up raises to full, then scrolls; down at the top lowers it)'] = async ({ browser, base, h }) => {
    const page = await fontPanel(h, browser, base, vp);
    const st = () => page.evaluate(() => ({ sheet: window.LEStudio.S.sheet, scroll: document.getElementById('sx-panel-body').scrollTop, open: !document.getElementById('sx-panel').hidden }));
    let r = await page.locator('.sf-row').nth(1).boundingBox();
    await h.touchDrag(page, { x: 200, y: r.y + 20 }, { x: 200, y: r.y - 200 }, 12);
    await page.waitForTimeout(700);
    h.assert.equal((await st()).sheet, 'full', 'up from half: full');
    r = await page.locator('.sf-row').nth(4).boundingBox();
    await h.touchDrag(page, { x: 200, y: r.y + 20 }, { x: 200, y: r.y - 200 }, 12);
    await page.waitForTimeout(500);
    let s = await st();
    h.assert(s.sheet === 'full' && s.scroll > 60, 'up at full: the list scrolls, the sheet stays ' + JSON.stringify(s));
    await h.touchDrag(page, { x: 200, y: 420 }, { x: 200, y: 560 }, 12);
    await page.waitForTimeout(500);
    s = await st();
    h.assert(s.sheet === 'full', 'down on a scrolled list scrolls it back first: ' + JSON.stringify(s));
    await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
    await h.touchDrag(page, { x: 200, y: 420 }, { x: 200, y: 640 }, 12);
    await page.waitForTimeout(700);
    s = await st();
    h.assert(s.open && s.sheet !== 'full', 'down on the list at its top lowers the sheet: ' + JSON.stringify(s));
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' colour sheet: a grip, drags up to full, pulled down it closes'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello shop', x: 140, y: 820, w: 800, h: 140, size: 110 }]);
    await h.select(page, [t]);
    await page.waitForTimeout(800);
    await page.locator('#sx-tool [data-cmd=textColor]').tap();
    await page.waitForSelector('.sx-pop.is-color.is-on');
    await page.waitForTimeout(600);
    const st = () => page.evaluate(() => { const p = document.querySelector('.sx-pop'); const b = p.getBoundingClientRect(); return { hidden: p.hidden, snap: p._snap, top: Math.round(b.top), h: Math.round(b.height), bottom: Math.round(b.bottom), vh: innerHeight }; });
    const a = await st();
    h.assert(await page.isVisible('.sx-pop .sx-pop-grip'), 'a visible grip');
    let g = await page.locator('.sx-pop-grip').boundingBox();
    await h.touchDrag(page, { x: 100, y: g.y + 12 }, { x: 100, y: g.y - 320 }, 12);
    await page.waitForTimeout(700);
    const b = await st();
    h.assert(b.snap === 'full' && b.h > a.h + 40 && Math.abs(b.bottom - b.vh) <= 1, 'it grew to full and stays on the bottom edge: ' + JSON.stringify([a, b]));
    g = await page.locator('.sx-pop-grip').boundingBox();
    await h.touchDrag(page, { x: 100, y: g.y + 12 }, { x: 100, y: g.y + 600 }, 12);
    await page.waitForTimeout(700);
    h.assert((await st()).hidden, 'pulled down, it closes');
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' a dialog from the bottom edge: drags by its header to full, the content scrolls at full, pulled down it closes'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.evaluate(() => window.LEStudio.openModal('Long <em>list</em>', '<div>' + Array.from({ length: 40 }, (_, i) => '<p style="margin:0;padding:12px 0">Row ' + i + '</p>').join('') + '</div>'));
    await page.waitForTimeout(500);
    const st = () => page.evaluate(() => { const c = document.querySelector('.sx-modal-card'); if (!c || document.querySelector('.sx-modal').hidden) return { closed: true }; const b = c.getBoundingClientRect(); return { snap: c._snap, top: Math.round(b.top), h: Math.round(b.height), scroll: c.scrollTop }; });
    const grip = await page.evaluate(() => getComputedStyle(document.querySelector('.sx-modal-head'), '::before').content);
    h.assert(grip && grip !== 'none', 'the header shows a grip');
    const a = await st();
    let hd = await page.locator('.sx-modal-head').boundingBox();
    await h.touchDrag(page, { x: 100, y: hd.y + 10 }, { x: 100, y: hd.y - 200 }, 12);
    await page.waitForTimeout(700);
    const b = await st();
    h.assert(b.snap === 'full' && b.h > a.h && b.top <= 16, 'full height: ' + JSON.stringify([a, b]));
    hd = await page.locator('.sx-modal-head').boundingBox();
    await h.touchDrag(page, { x: 100, y: hd.y + 300 }, { x: 100, y: hd.y + 100 }, 12);
    await page.waitForTimeout(500);
    h.assert((await st()).scroll > 60, 'at full the content scrolls');
    hd = await page.locator('.sx-modal-head').boundingBox();
    await h.touchDrag(page, { x: 100, y: hd.y + 10 }, { x: 100, y: hd.y + 700 }, 12);
    await page.waitForTimeout(700);
    h.assert((await st()).closed, 'pulled down, it closes');
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' LE.pk.sheet: a drag up on its content takes it to full, pulled down by the header it closes'] = async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await page.evaluate(() => { const n = document.createElement('div'); n.innerHTML = Array.from({ length: 40 }, (_, i) => '<p style="margin:0;padding:12px 0">Item ' + i + '</p>').join(''); LE.pk.sheet(n, { title: 'Test sheet', detent: 'half' }); });
    await page.waitForTimeout(600);
    const st = () => page.evaluate(() => { const s = document.querySelector('.pk-sheet'); if (!s) return { closed: true }; return { detent: s.getAttribute('data-detent'), top: Math.round(s.getBoundingClientRect().top), scroll: s.querySelector('.pk-body').scrollTop }; });
    let ph = await page.locator('.pk-sheet .pk-head').boundingBox();
    await h.touchDrag(page, { x: 100, y: ph.y + ph.height + 60 }, { x: 100, y: ph.y - 200 }, 12);
    await page.waitForTimeout(700);
    const b = await st();
    h.assert(b.detent === 'full' && b.scroll === 0, 'full, the content did not scroll: ' + JSON.stringify(b));
    ph = await page.locator('.pk-sheet .pk-head').boundingBox();
    await h.touchDrag(page, { x: 100, y: ph.y + 10 }, { x: 100, y: ph.y + 700 }, 12);
    await page.waitForTimeout(800);
    h.assert((await st()).closed, 'pulled down, it closes');
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' lab dialog (Word art): the Library | Settings sheet has a grip, goes to peek and full, and the font list gets the sheet'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=word-art', vp);
    await page.waitForSelector('.sx-lab-sheet', { timeout: 20000 });
    await page.waitForTimeout(1200);
    const st = () => page.evaluate(() => { const r = document.querySelector('.sx-lab'); const w = r.querySelector('.sx-lab-sheet').getBoundingClientRect(); return { at: r.getAttribute('data-sheet'), top: Math.round(w.top), h: Math.round(w.height), L: r.clientHeight, rootTop: Math.round(r.getBoundingClientRect().top), stageBottom: Math.round(r.querySelector('.sx-lab-stage').getBoundingClientRect().bottom) }; });
    const a = await st();
    h.assert.equal(a.at, 'half', 'opens at half');
    h.assert(a.stageBottom >= a.top && a.stageBottom <= a.top + 24, 'the stage fills what the sheet leaves: ' + JSON.stringify(a));
    h.assert(await page.isVisible('.sx-lab-grip'), 'a visible grip');
    let g = await page.locator('.sx-lab-grip').boundingBox();
    await h.touchDrag(page, { x: 195, y: g.y + 10 }, { x: 195, y: g.y - 300 }, 10);
    await page.waitForTimeout(700);
    let b = await st();
    h.assert(b.at === 'full' && b.top <= 16, 'grip up: the whole screen, over the title row ' + JSON.stringify(b));
    g = await page.locator('.sx-lab-grip').boundingBox();
    await h.touchDrag(page, { x: 195, y: g.y + 10 }, { x: 195, y: g.y + 640 }, 10);
    await page.waitForTimeout(700);
    b = await st();
    h.assert(b.at === 'peek' && b.h < a.h, 'far down: it stays open at peek (the dialog has its own Close) ' + JSON.stringify(b));
    /* from the content: a drag up on the settings raises the sheet */
    await page.evaluate(() => { const r = document.querySelector('.sx-lab'); r.querySelector('.sx-lab-tabs [data-tab="settings"]').click(); });
    await page.waitForTimeout(300);
    const pt = await page.evaluate(() => Math.round(document.querySelector('.sx-lab-insp').getBoundingClientRect().top));
    await h.touchDrag(page, { x: 195, y: pt + 16 }, { x: 195, y: pt - 160 }, 12);
    await page.waitForTimeout(700);
    b = await st();
    h.assert(b.at === 'half' || b.at === 'full', 'a drag up on the settings raised the sheet: ' + JSON.stringify(b));
    /* the font list: the sheet goes to full while it is open, the list is part of the pane's scroll */
    await page.evaluate(() => { const f = document.querySelector('.sx-lab-insp .sx-lab-font'); f.scrollIntoView({ block: 'center' }); f.click(); });
    await page.waitForTimeout(900);
    const f = await page.evaluate(() => { const it = document.querySelector('.sx-lab-insp .sx-lab-fontlist-items'), pane = document.querySelector('.sx-lab-insp'); const a = it.getBoundingClientRect(), s = pane.getBoundingClientRect(); return { at: document.querySelector('.sx-lab').getAttribute('data-sheet'), own: getComputedStyle(it).overflowY, shown: Math.round(Math.min(a.bottom, s.bottom) - Math.max(a.top, s.top)), vh: innerHeight }; });
    h.assert(f.at === 'full' && f.own === 'visible' && f.shown >= f.vh * 0.4, 'the font list has the sheet: ' + JSON.stringify(f));
    await page.evaluate(() => document.querySelectorAll('.sx-lab-insp .sx-lab-fontitem')[3].click());
    await page.waitForTimeout(900);
    h.assert.equal((await st()).at, 'half', 'a font picked: back where it was, the picture in view');
    h.assert.noErrors(page);
    await page.context().close();
  };
});

/* Wide screens keep the three columns: no sheet wrapper, no grip, the library first. */
cases['390x844 a tap whose finger drifts a few px is still a tap on what is in a sheet'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  const cdp = await page.context().newCDPSession(page);
  for (const dy of [0, -4, 4, -9, 9]) {
    await h.openPanel(page, 'apps');
    const tile = page.locator('#sx-panel-body [data-app="watermark"]');
    await tile.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const b = await tile.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    for (let i = 1; i <= 2; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 2, id: 1 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => !document.querySelector('#sx-panel-body [data-app="watermark"]'), null, { timeout: 6000 }).catch(() => {});
    h.assert.equal(await page.locator('#sx-panel-body [data-app="watermark"]').count(), 0, 'a tap that drifts ' + dy + ' px opens the app');
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(400);
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['desktop: the lab dialog keeps its columns (no phone sheet)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=word-art', 'desktop');
  await page.waitForSelector('.sx-modal-card.is-lab', { timeout: 20000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const l = document.querySelector('.sx-lab'); return { sheet: !!l.querySelector('.sx-lab-sheet'), kids: [].map.call(l.children, (n) => n.className.split(' ')[0]) }; });
  h.assert(!r.sheet && r.kids[0] === 'sx-lab-lib' && r.kids[1] === 'sx-lab-stage', 'the columns as they were: ' + JSON.stringify(r));
  h.assert.noErrors(page);
  await page.context().close();
};

/* A finger that drags slowly and stops before it lets go: the sheet settles at the size nearest the finger (no flick). */
async function slowDrag(page, from, to, steps) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (p) => [{ x: p.x, y: p.y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  const n = steps || 16;
  for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n }) }); await page.waitForTimeout(16); }
  await page.waitForTimeout(180);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(100);
}
const path = require('path'), fs = require('fs');

/* PDF Studio: the tool sheet has a peek as well as half and full, its content follows the same rules, and the More sheet
   has a grip and closes when pulled down. */
['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';
  cases[tag + ' PDF Studio: the tool sheet goes up from its content, rests at a peek, pulled down it closes; More has a grip'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/pdf-studio/', vp);
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && window.PS.addFiles);
    const b64 = fs.readFileSync(path.join(__dirname, 'fixtures', 'pdf-bulk', 'payslips-30.pdf')).toString('base64');
    await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Long.pdf', { type: 'application/pdf' })]); }, b64);
    await page.waitForFunction(() => PS.S.pages.length > 0);
    await page.evaluate(() => PS.openPanel('edit'));
    await page.waitForFunction(() => document.getElementById('ps-panel').getAttribute('data-snap') === 'half');
    await page.waitForTimeout(700);
    const st = () => page.evaluate(() => { const p = document.getElementById('ps-panel'); const r = p.getBoundingClientRect(); return { snap: p.getAttribute('data-snap'), top: Math.round(r.top), h: Math.round(r.height), scroll: document.getElementById('ps-panel-body').scrollTop, panel: PS.S.panel }; });
    const a = await st();
    const body = await page.locator('#ps-panel-body').boundingBox();
    await h.touchDrag(page, { x: 30, y: body.y + 120 }, { x: 30, y: body.y - 150 }, 12);
    await page.waitForFunction(() => document.getElementById('ps-panel').getAttribute('data-snap') === 'full', null, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
    const b = await st();
    h.assert(b.snap === 'full' && b.scroll === 0 && b.h > a.h + 100, 'a drag up on the tools takes the sheet to full; they did not scroll: ' + JSON.stringify([a, b]));
    let g = await page.locator('#ps-sheet-handle').boundingBox();
    await slowDrag(page, { x: 200, y: g.y + 10 }, { x: 200, y: g.y + 10 + b.h - 280 }, 20);
    await page.waitForTimeout(700);
    const c = await st();
    h.assert(c.snap === 'peek' && c.h < a.h, 'dragged slowly down to its smallest size it rests at a peek: ' + JSON.stringify(c));
    g = await page.locator('#ps-sheet-handle').boundingBox();
    await h.touchDrag(page, { x: 200, y: g.y + 10 }, { x: 200, y: g.y + 400 }, 12);
    await page.waitForTimeout(700);
    const d = await st();
    h.assert(d.snap === 'closed' && d.panel === '', 'pulled down, it closes: ' + JSON.stringify(d));
    /* More: a grip; pulled down, it closes */
    await page.evaluate(() => document.querySelector('.ps-rail [data-more]').click());
    await page.waitForTimeout(500);
    h.assert(await page.isVisible('#ps-more .ps-more-grip'), 'the More sheet shows a grip');
    g = await page.locator('#ps-more .ps-more-grip').boundingBox();
    await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y + 260 }, 12);
    await page.waitForTimeout(700);
    h.assert(await page.evaluate(() => document.getElementById('ps-more').hidden), 'pulled down, More closes');
    h.assert.noErrors(page);
    await page.context().close();
  };
});

/* Phone (390x844): the other sheets that rise from the bottom edge. */
cases['390x844 quick maker photo picker: a grip, full for a long list, the photos scroll at full, pulled down it closes'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  const dir = path.join(__dirname, '..', 'assets', 'photos', 'collage');
  const files = fs.readdirSync(dir).filter((f) => /\.jpg$/.test(f)).slice(0, 36).map((f) => fs.readFileSync(path.join(dir, f)).toString('base64'));
  await page.evaluate(async (bs) => { for (const b of bs) { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await LEStudio.ingest(new File([bin], 'p.jpg', { type: 'image/jpeg' })); } }, files);
  await page.waitForFunction(() => window.LEStudioMakers);
  await page.evaluate(() => LEStudioMakers.open('photobooth', { values: { caption: 'Hi' } }));
  await page.waitForSelector('.mk-field[data-key="photos"] .mk-use');
  await page.click('.mk-field[data-key="photos"] .mk-use');
  await page.waitForSelector('.mk-picker .mk-device');
  await page.waitForTimeout(800);
  const st = () => page.evaluate(() => { const m = document.querySelector('.mk-picker'); if (!m) return { closed: true }; const r = m.getBoundingClientRect(); return { snap: m._snap, top: Math.round(r.top), h: Math.round(r.height), scroll: m.scrollTop }; });
  h.assert(await page.isVisible('.mk-picker .mk-picker-grip'), 'a visible grip');
  const a = await st();
  let g = await page.locator('.mk-picker-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y - 300 }, 12);
  await page.waitForTimeout(700);
  const b = await st();
  h.assert(b.snap === 'full' && b.h > a.h + 100 && b.top <= 16, 'grip up: full: ' + JSON.stringify([a, b]));
  await h.touchDrag(page, { x: 200, y: b.top + 300 }, { x: 200, y: b.top + 140 }, 12);
  await page.waitForTimeout(500);
  h.assert((await st()).scroll > 60, 'at full the photos scroll');
  await page.evaluate(() => { document.querySelector('.mk-picker').scrollTop = 0; });
  g = await page.locator('.mk-picker-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y + 700 }, 12);
  await page.waitForTimeout(700);
  h.assert((await st()).closed, 'pulled down, it closes');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 stock photo gallery: a grip, down from the top of the photos to half, up to full, pulled down it closes'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await h.need(page, ['stock', 'collage', 'stockui']);
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on .lsg-tile', { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const st = () => page.evaluate(() => { const o = document.querySelector('.lsg-ov'); if (!o) return { closed: true }; const r = o.querySelector('.lsg-sheet').getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), scroll: o.querySelector('.lsg-main').scrollTop, vh: innerHeight }; });
  h.assert(await page.isVisible('.lsg-ov .lsg-grip'), 'a visible grip');
  const a = await st();
  let m = await page.locator('.lsg-main').boundingBox();
  await h.touchDrag(page, { x: 100, y: m.y + 150 }, { x: 100, y: m.y + 330 }, 14);
  await page.waitForTimeout(700);
  const b = await st();
  h.assert(b.h < a.h - 150 && b.h > b.vh * 0.4, 'a drag down at the top of the photos lowers it to half: ' + JSON.stringify([a, b]));
  m = await page.locator('.lsg-main').boundingBox();
  await h.touchDrag(page, { x: 100, y: m.y + 200 }, { x: 100, y: m.y + 20 }, 14);
  await page.waitForTimeout(700);
  const c = await st();
  h.assert(c.h >= a.h - 1 && c.scroll === 0, 'a drag up raises it to full before the photos scroll: ' + JSON.stringify(c));
  const g = await page.locator('.lsg-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y + 700 }, 12);
  await page.waitForTimeout(800);
  h.assert((await st()).closed, 'pulled down, the gallery closes');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Recipes studio: the sheet goes to full from its looks, the looks scroll at full, a tap is not taken, pulled down it closes'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'phone');
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  await page.click('.rx-sample');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle(), null, { timeout: 20000 });
  await page.waitForFunction(() => document.body.classList.contains('rx-sheet-on'));
  await page.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 2, null, { timeout: 25000 });
  await page.waitForTimeout(500);
  const st = () => page.evaluate(() => { const p = document.getElementById('rx-panel'), t = document.querySelector('.rx-tabs').getBoundingClientRect(); const r = p.getBoundingClientRect(); return { on: document.body.classList.contains('rx-sheet-on'), top: Math.round(r.top), bottom: Math.round(r.bottom), tabs: Math.round(t.top), h: Math.round(r.height), scroll: p.scrollTop, look: !!(window.LERecipesPage.state.look) }; });
  const a = await st();
  h.assert(a.on && Math.abs(a.bottom - a.tabs) <= 1, 'the sheet sits on the tabs: ' + JSON.stringify(a));
  const t = await page.locator('#rx-looks .rx-tile').nth(0).boundingBox();
  await h.touchDrag(page, { x: t.x + 20, y: t.y + 20 }, { x: t.x + 20, y: t.y - 250 }, 14);
  await page.waitForTimeout(700);
  const b = await st();
  h.assert(b.h > a.h + 200 && b.scroll === 0 && Math.abs(b.bottom - b.tabs) <= 1, 'a drag up on the looks takes the sheet to full, nothing scrolled: ' + JSON.stringify([a, b]));
  h.assert.equal(b.look, a.look, 'the drag did not pick a look');
  await h.touchDrag(page, { x: 100, y: b.top + 500 }, { x: 100, y: b.top + 250 }, 14);
  await page.waitForTimeout(500);
  h.assert((await st()).scroll > 60, 'at full the looks scroll');
  await page.evaluate(() => { document.getElementById('rx-panel').scrollTop = 0; });
  const g = await page.locator('#rx-grab').boundingBox();
  await h.touchDrag(page, { x: 100, y: g.y + 10 }, { x: 100, y: g.y + 700 }, 12);
  await page.waitForTimeout(700);
  h.assert(!(await st()).on, 'pulled down, it closes');
  await page.evaluate(() => document.querySelector('.rx-tab[data-tab="adjust"]').click());
  await page.waitForTimeout(500);
  const c = await st();
  h.assert(c.on && Math.abs(c.h - a.h) <= 2, 'a tab opens it again at half: ' + JSON.stringify(c));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Gallery: the sources sheet has a grip and closes when pulled down; a dialog drags to full and closes'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gallery/', 'phone');
  await page.waitForFunction(() => window.LEGallery && LEGallery.app && LEGallery.dialogs, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.locator('[data-side-toggle]').first().click();
  await page.waitForTimeout(600);
  h.assert(await page.isVisible('#ga-side .ga-side-grip'), 'the sources sheet shows a grip');
  let g = await page.locator('.ga-side-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 10 }, { x: 200, y: g.y + 700 }, 12);
  await page.waitForTimeout(700);
  h.assert(!(await page.evaluate(() => document.body.classList.contains('ga-side-open'))), 'pulled down, the sources sheet closes');
  await page.evaluate(() => LEGallery.dialogs.open({ title: 'Test sheet', body: '<p>More</p>'.repeat(60) }));
  await page.waitForTimeout(600);
  const ds = () => page.evaluate(() => { const d = document.getElementById('ga-dlg'); const r = d.getBoundingClientRect(); return { open: d.open, top: Math.round(r.top), h: Math.round(r.height), snap: d._snap }; });
  h.assert(await page.isVisible('#ga-dlg .ga-dlg-grip'), 'the dialog shows a grip');
  const a = await ds();
  g = await page.locator('.ga-dlg-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y - 300 }, 12);
  await page.waitForTimeout(700);
  const b = await ds();
  h.assert(b.snap === 'full' && b.h > a.h && b.top <= 16, 'grip up: full: ' + JSON.stringify([a, b]));
  g = await page.locator('.ga-dlg-grip').boundingBox();
  await h.touchDrag(page, { x: 200, y: g.y + 8 }, { x: 200, y: g.y + 800 }, 12);
  await page.waitForTimeout(700);
  h.assert(!(await ds()).open, 'pulled down, the dialog closes');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 site dialogs that are phone sheets (Appearance, Downloads): a grip, and pulled down they close'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/about/', 'phone');
  for (const [name, sel, open] of [['Appearance', '#le-appearance', () => LE.appearance.open()], ['Downloads', 'dialog.ld-settings-sheet', () => LE.downloads.open()]]) {
    await page.waitForFunction(() => window.LE && LE.appearance && LE.downloads && LE.downloads.open, null, { timeout: 20000 });
    await page.evaluate(open);
    await page.waitForSelector(sel + '[open]');
    await page.waitForFunction((s) => { const g = document.querySelector(s + ' > .le-grip'); return g && getComputedStyle(g).display === 'block' && window.LE.motion && window.LE.motion.drive; }, sel, { timeout: 10000 });
    await page.waitForTimeout(700);
    const g = await page.locator(sel + ' > .le-grip').boundingBox();
    await h.touchDrag(page, { x: g.x + g.width / 2, y: g.y + 10 }, { x: g.x + g.width / 2, y: g.y + 700 }, 12);
    await page.waitForTimeout(900);
    h.assert(await page.evaluate((s) => { const d = document.querySelector(s); return !d || !d.open; }, sel), name + ': pulled down, it closes');
  }
  h.assert.noErrors(page);
  await page.context().close();
};

/* One sheet: opens, its grip dragged down `low` px rests lower (when given), and dragged off the bottom it closes. */
async function gripCycle(h, page, name, sel, grip, low) {
  const st = () => page.evaluate((s) => { const o = document.querySelector(s); if (!o || !o.getClientRects().length) return null; const r = o.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), bottom: Math.round(r.bottom), vh: innerHeight }; }, sel);
  await page.waitForTimeout(700);
  h.assert(await page.locator(grip).first().isVisible(), name + ': a visible grip');
  const a = await st();
  let g = await page.locator(grip).first().boundingBox();
  if (low) {
    await slowDrag(page, { x: 180, y: g.y + 8 }, { x: 180, y: g.y + low });
    await page.waitForTimeout(600);
    const b = await st();
    h.assert(b && b.top > a.top + 100 && Math.abs(b.bottom - b.vh) <= 1, name + ': the grip dragged down rests lower, still on the bottom edge ' + JSON.stringify([a, b]));
    g = await page.locator(grip).first().boundingBox();
  }
  await slowDrag(page, { x: 180, y: g.y + 8 }, { x: 180, y: a.vh - 6 });
  await page.waitForTimeout(900);
  h.assert.equal(await st(), null, name + ': pulled down, it closes');
}

cases['390x844 the template gallery and Set up photo libraries: half and full by the grip, pulled down they close'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await h.need(page, ['templates', 'stock', 'collage', 'stockui', 'stocksetup']);
  await page.evaluate(() => { LE.templates.openGallery(); });
  await page.waitForSelector('.tpgx.is-on .tpg-card');
  await gripCycle(h, page, 'Templates', '.tpgx-sheet', '.tpgx-sheet > .le-grip', 250);
  await page.evaluate(() => { LEStudioStockSetup.open({ step: 'welcome' }); });
  await page.waitForSelector('.pls-ov.is-on');
  await gripCycle(h, page, 'Set up photo libraries', '.pls-sheet', '.pls-sheet > .le-grip', 250);
  h.assert(!(await page.evaluate(() => LEStudioStockSetup.isOpen())), 'the set-up knows it is closed');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 PDF colours: the sheet drags by its grip and closes; a drag in the colour square picks a colour'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  await page.waitForFunction(() => window.PS && PS.color && PS.isPhone);
  await page.evaluate(() => { PS.color.open(document.querySelector('button'), { title: 'Colour', value: '#CC3344', onInput: (v) => { window.__cp = v; } }); });
  await page.waitForSelector('.ps-cp.is-in');
  await page.waitForTimeout(700);
  const top = () => page.evaluate(() => Math.round(document.querySelector('.ps-cp').getBoundingClientRect().top));
  const t0 = await top();
  const sv = await page.evaluate(() => { const g = document.querySelector('.ps-cp').getBoundingClientRect(); const e = Array.from(document.querySelectorAll('.ps-cp [role="slider"], .ps-cp canvas')).find((n) => n.getBoundingClientRect().height > 80).getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height }; });
  await slowDrag(page, { x: sv.x + sv.w / 2, y: sv.y + 20 }, { x: sv.x + sv.w / 3, y: sv.y + sv.h - 10 });
  await page.waitForTimeout(400);
  h.assert.equal(await top(), t0, 'the sheet did not move');
  h.assert(await page.evaluate(() => !!window.__cp && window.__cp !== '#CC3344'), 'the colour did');
  await gripCycle(h, page, 'Colours', '.ps-cp', '.ps-cp > .le-grip', 250);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Recipes download panel: a grip, and pulled down it closes'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'phone');
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  await page.click('.rx-sample');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle(), null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('rx-download').click());
  await page.waitForSelector('.rx-dl.is-on #rx-dl-go:not([disabled])', { timeout: 30000 });
  await gripCycle(h, page, 'Download photo', '.rx-dl-box', '.rx-dl-box > .le-grip');
  h.assert(!(await page.evaluate(() => LE.recipesExport.isOpen())), 'the panel knows it is closed');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Remove background: the settings drag from a third of the screen to full, then to a peek, and never close'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await h.addPhoto(page);
  await page.waitForFunction(() => LEStudio.scene.layers().some((l) => l.type === 'image'));
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const l = LEStudio.scene.layers().filter((x) => x.type === 'image').pop(); (window.LEStudioCutout ? Promise.resolve() : LE.modules.need('cutout')).then(() => LEStudioCutout.editor({ layer: l.id })); });
  await page.waitForSelector('.cxe .cxe-grip', { timeout: 30000 });
  await page.waitForTimeout(700);
  const st = () => page.evaluate(() => { const s = document.querySelector('.cxe-side').getBoundingClientRect(), v = document.querySelector('.cxe-view').getBoundingClientRect(); return { top: Math.round(s.top), h: Math.round(s.height), bottom: Math.round(s.bottom), bar: Math.round(v.bottom), vh: innerHeight }; });
  const a = await st();
  h.assert(a.h < a.vh * 0.45 && a.bar <= a.top + 1, 'it opens at a third, the preview tools above it: ' + JSON.stringify(a));
  let g = await page.locator('.cxe-grip').boundingBox();
  await slowDrag(page, { x: 180, y: g.y + 8 }, { x: 180, y: g.y - 420 });
  await page.waitForTimeout(600);
  const b = await st();
  h.assert(b.h > a.h + 300 && Math.abs(b.bottom - b.vh) <= 1, 'grip up: full ' + JSON.stringify(b));
  g = await page.locator('.cxe-grip').boundingBox();
  await slowDrag(page, { x: 180, y: g.y + 8 }, { x: 180, y: b.vh - 6 });
  await page.waitForTimeout(600);
  const c = await st();
  h.assert(c.h >= 100 && c.h < a.h && c.bar <= c.top + 1 && Math.abs(c.bottom - c.vh) <= 1, 'grip to the bottom: a peek, the preview has the room ' + JSON.stringify(c));
  h.assert.noErrors(page);
  await page.context().close();
};

/* The object remover and the photo enhancer share one workspace (le-studio-bench.js): its settings are a sheet, at a third of the
   screen first. Dragging it down must never close the editor, because that would throw away what was painted. */
const benchSheet = (cmd, width, height, what) => async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.setViewportSize({ width, height });
  await h.addPhoto(page);
  await page.waitForFunction(() => LEStudio.scene.layers().some((l) => l.type === 'image'));
  await page.waitForTimeout(1200);
  await page.evaluate((c) => { const l = LEStudio.scene.layers().filter((x) => x.type === 'image').pop(); LEStudio.scene.select([l.id]); LEStudio.cmd(c); }, cmd);
  await page.waitForSelector('.bench .bench-grip', { timeout: 30000 });
  await page.waitForFunction(() => { const e = window.LEBench && LEBench.current(); return !!e; });
  await page.waitForTimeout(900);
  const st = () => page.evaluate(() => {
    const s = document.querySelector('.bench-side').getBoundingClientRect(), g = document.querySelector('.bench-grip').getBoundingClientRect(), b = document.querySelector('.bench-side .sx-btn--primary, .bench-side [data-act="remove"], .bench-side [data-act="enhance"]');
    const t = document.querySelector('.bench-top').getBoundingClientRect();
    return { top: Math.round(s.top), h: Math.round(s.height), bottom: Math.round(s.bottom), grip: Math.round(g.height), gripW: Math.round(g.width), bar: Math.round(t.bottom), vh: innerHeight, vw: innerWidth, over: document.querySelector('.bench-side').scrollWidth - document.querySelector('.bench-side').clientWidth, open: !!document.querySelector('.bench'), size: document.querySelector('.bench').getAttribute('data-sheet'), btn: b ? Math.round(b.getBoundingClientRect().bottom) : 0 };
  });
  const a = await st();
  h.assert(a.h > 180 && a.h < a.vh * 0.5 && Math.abs(a.bottom - a.vh) <= 1 && a.over <= 1, what + ' opens at under half the screen: ' + JSON.stringify(a));
  h.assert(a.grip >= 20 && a.gripW >= 44, 'the grip is big enough to take hold of: ' + JSON.stringify(a));
  const x = Math.round(width / 2);
  let g = await page.locator('.bench-grip').boundingBox();
  await slowDrag(page, { x, y: g.y + 8 }, { x, y: g.y - 420 });
  await page.waitForTimeout(600);
  const b = await st();
  h.assert(b.h > a.h + 200 && b.top >= b.bar - 1 && Math.abs(b.bottom - b.vh) <= 1 && b.size === 'full', 'grip up: full, under the top bar ' + JSON.stringify(b));
  g = await page.locator('.bench-grip').boundingBox();
  await slowDrag(page, { x, y: g.y + 8 }, { x, y: b.vh - 6 });
  await page.waitForTimeout(600);
  const c = await st();
  h.assert(c.open && c.h >= 90 && c.h < a.h && Math.abs(c.bottom - c.vh) <= 1 && c.size === 'peek', 'grip to the bottom: a peek, and still open ' + JSON.stringify(c));
  g = await page.locator('.bench-grip').boundingBox();
  await slowDrag(page, { x, y: g.y + 8 }, { x, y: c.vh - a.h });
  await page.waitForTimeout(600);
  const d = await st();
  h.assert(Math.abs(d.h - a.h) < 40 && d.size === 'half', 'and back up to where it opened ' + JSON.stringify(d));
  h.assert.noErrors(page, [/Failed to load resource/]);
  await page.context().close();
};
for (const [w, hh] of [[390, 844], [360, 740]]) {
  cases[w + 'x' + hh + ' Remove objects: the settings drag from a third of the screen to full, then to a peek, and never close'] = benchSheet('eraseObjects', w, hh, 'Remove objects');
  cases[w + 'x' + hh + ' Enhance photo: the settings drag from a third of the screen to full, then to a peek, and never close'] = benchSheet('enhancePhoto', w, hh, 'Enhance photo');
}

module.exports = cases;

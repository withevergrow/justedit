'use strict';
/* Present (le-studio-present.js): the design's pages full screen as a slideshow. Hidden pages are left out, keys and taps move
   between pages, Esc leaves with the focus back where it was, only the page shown and its neighbours are held, entrances
   play, links are boxes over the page, and the controls are 44 px on a phone in every theme. */
const cases = {};
const ROOT = '.sxpr';

/* A design with n pages, each holding one text "P1".."Pn" on its own background colour. */
async function setup(h, browser, base, vp, n, o) {
  o = o || {};
  const page = o.theme ? await h.openTheme(browser, base, '/studio/', vp || 'desktop', o.theme) : await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  if (o.theme) {
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Deck'));
    await page.waitForFunction(() => window.LEStudio.S.project);
  }
  if (o.skin) await page.evaluate((s) => document.documentElement.setAttribute('data-skin', s), o.skin);
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', 'done'); } catch (e) {} window.LE_LOAD_NO_WARM = true; });
  await h.need(page, ['pages']);
  await page.waitForFunction(() => window.LEStudio.pages, null, { timeout: 15000 });
  await page.evaluate((n) => {
    const c = window.LEStudio;
    const cols = ['#FDE7EF', '#E3F1FF', '#E9F8E5', '#FFF4D6', '#EFE7FF'];
    const fill = (i) => { c.scene.setBackground({ type: 'color', color: cols[(i - 1) % cols.length] }); c.scene.add({ type: 'text', text: 'P' + i, x: 100, y: 100, w: 500, h: 120, size: 80 }); };
    fill(1);
    for (let i = 2; i <= n; i++) { c.pages.add(); fill(i); }
    c.switchPage(0);
    c.syncProject();
    c.pages.forget();
    if (c.S.panel) c.closePanel();
  }, n || 1);
  await h.need(page, ['present']);
  await page.waitForTimeout(300);
  return page;
}
const state = (page) => page.evaluate(() => window.LEStudioPresent.state());
async function ready(page, at) {
  await page.waitForFunction((at) => { const s = window.LEStudioPresent && window.LEStudioPresent.state(); return s && s.open && s.ready && (at == null || s.at === at); }, at, { timeout: 15000 });
  await page.waitForTimeout(320);   /* the crossfade */
}

cases['a 3-page design with page 2 hidden: Present shows 2 pages, ArrowRight moves on, Esc closes and the focus returns'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await page.evaluate(() => { window.LEStudio.pages.hide([1], true); window.LEStudio.switchPage(0); });
  await page.waitForTimeout(300);
  /* the strip's Present button opens it */
  const btn = page.locator('#sx-pages [data-cmd="present"]');
  h.assert(await btn.isVisible(), 'the page strip has a Present button');
  h.assert.equal(await btn.getAttribute('aria-label'), 'Present', 'named');
  await btn.click();
  await ready(page, 0);
  let s = await state(page);
  h.assert.equal(s.total, 2, 'two pages shown (the hidden one left out): ' + JSON.stringify(s));
  h.assert.equal(JSON.stringify(s.pages), '[0,2]', 'pages 1 and 3');
  h.assert.equal(await page.locator(ROOT).getAttribute('role'), 'dialog', 'a dialog');
  h.assert.equal(await page.locator(ROOT).getAttribute('aria-modal'), 'true', 'modal');
  h.assert.equal(await page.locator(ROOT + ' .sxpr-count').textContent(), '1 / 2', 'counter');
  h.assert(/Page 1 of 2/.test(await page.locator(ROOT + ' .sxpr-stage').getAttribute('aria-label')), 'the page is named for screen readers');
  await page.waitForFunction(() => /Page 1 of 2/.test(document.querySelector('.sxpr-live').textContent));
  /* the page fills the screen, letterboxed: a square page on 1440 x 900 is 900 tall and centred */
  const box = await page.locator(ROOT + ' canvas.sxpr-page.is-on').boundingBox();
  h.assert(Math.abs(box.height - 900) < 2 && Math.abs(box.x - 270) < 2, 'centred and fitted: ' + JSON.stringify(box));
  /* the page is drawn: its background colour, not black */
  const px = await page.evaluate(() => { const cv = document.querySelector('.sxpr canvas.sxpr-page.is-on'); return Array.from(cv.getContext('2d').getImageData(4, 4, 1, 1).data); });
  h.assert(px[0] > 240 && px[1] > 220 && px[2] > 230, 'page 1 drawn with its pink background: ' + px);
  await page.keyboard.press('ArrowRight');
  await ready(page, 1);
  s = await state(page);
  h.assert.equal(s.page, 2, 'ArrowRight shows page 3 (page 2 is hidden)');
  h.assert.equal(await page.locator(ROOT + ' .sxpr-count').textContent(), '2 / 2', 'counter moves');
  h.assert(await page.locator(ROOT + ' [data-act="next"]').isDisabled(), 'Next is off on the last page');
  /* the editor did not get the keys */
  h.assert.equal((await h.doc(page)).layers.length, 1, 'no layer added by a key while presenting');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  h.assert.equal(await page.locator(ROOT).count(), 0, 'Esc closes it');
  h.assert(!(await state(page)).open, 'closed');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.matches('#sx-pages [data-cmd="present"]')), 'focus is back on the Present button');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.activePage), 0, 'the editor stays on its page');
  h.assert.noErrors(page);
};

cases['Ctrl+Alt+P opens it; keys: Space, PageUp, End, Home, a number then Enter, B blacks the screen; Ctrl+Alt+P again closes'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 5);
  await page.locator('#sx-scene').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('Control+Alt+KeyP');
  await ready(page, 0);
  h.assert((await state(page)).open, 'Ctrl+Alt+P opens it');
  h.assert.equal((await state(page)).total, 5, 'five pages');
  /* Tab stays inside and shows the controls; a hidden control gives its focus back so Space still moves pages */
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press(i % 3 ? 'Tab' : 'Shift+Tab');
    h.assert(await page.evaluate(() => !!document.activeElement.closest('.sxpr')), 'focus stays in the presentation (' + i + ')');
  }
  h.assert(!(await state(page)).idle, 'Tab shows the controls');
  await page.evaluate(() => document.querySelector('.sxpr').focus());
  await page.keyboard.press('Space');
  await ready(page, 1);
  await page.keyboard.press('PageDown');
  await ready(page, 2);
  await page.keyboard.press('PageUp');
  await ready(page, 1);
  await page.keyboard.press('End');
  await ready(page, 4);
  await page.keyboard.press('Home');
  await ready(page, 0);
  await page.keyboard.press('4');
  h.assert(/Go to page 4/.test(await page.locator(ROOT + ' .sxpr-jump').textContent()), 'the typed number shows');
  await page.keyboard.press('Enter');
  await ready(page, 3);
  await page.keyboard.press('b');
  h.assert((await state(page)).black, 'B blacks the screen');
  h.assert(await page.locator(ROOT + ' .sxpr-black').isVisible(), 'black cover shown');
  await page.keyboard.press('ArrowRight');
  h.assert(!(await state(page)).black, 'any arrow brings the page back');
  h.assert.equal((await state(page)).at, 3, '...without moving');
  /* F5 (a clicker's start key) never reloads the page */
  const t0 = await page.evaluate(() => (window.__presentMark = Math.random()));
  await page.keyboard.press('F5');
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => window.__presentMark), t0, 'F5 did not reload');
  await page.keyboard.press('Control+Alt+KeyP');
  await page.waitForTimeout(200);
  h.assert(!(await state(page)).open, 'Ctrl+Alt+P closes it');
  h.assert.equal((await h.doc(page)).layers.length, 1, 'no editor shortcut ran');
  h.assert.noErrors(page);
};

cases['before the module is here: Ctrl+Alt+P loads it (the map\'s stub asks for full screen in the key press) and opens'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(() => { window.LE_LOAD_NO_WARM = true; const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
  h.assert(!(await page.evaluate(() => window.LE.modules.loaded('present'))), 'not loaded yet');
  await page.locator('#sx-scene').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('Control+Alt+KeyP');
  await page.waitForFunction(() => window.LEStudioPresent && window.LEStudioPresent.state().open, null, { timeout: 15000 });
  await ready(page, 0);
  h.assert.equal((await state(page)).total, 1, 'one page');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  h.assert(!(await state(page)).open, 'Esc leaves');
  h.assert(!(await page.evaluate(() => !!(document.fullscreenElement || document.webkitFullscreenElement))), 'full screen is over too');
  h.assert.noErrors(page);
};

cases['at 390 px: a tap on the right third moves on, the left third goes back, a swipe moves; controls are 44 px and fit'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'phone', 3);
  await page.evaluate(() => window.LEStudioPresent.open({ first: true }));
  await ready(page, 0);
  await page.touchscreen.tap(330, 420);
  await ready(page, 1);
  h.assert.equal((await state(page)).at, 1, 'the right third moves on');
  await page.touchscreen.tap(40, 420);
  await ready(page, 0);
  h.assert.equal((await state(page)).at, 0, 'the left third goes back');
  /* once they hid by themselves, a tap in the middle shows the controls */
  await page.waitForFunction(() => window.LEStudioPresent.state().idle, null, { timeout: 5000 });
  await page.touchscreen.tap(195, 420);
  await page.waitForTimeout(260);
  h.assert(!(await state(page)).idle, 'a tap in the middle shows the controls');
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.sxpr-bar button')].map((b) => ({ a: b.getAttribute('aria-label'), h: b.offsetHeight, w: b.offsetWidth })));
  h.assert(sizes.length >= 5 && sizes.every((b) => b.h >= 44 && b.w >= 44), 'every control is at least 44 px: ' + JSON.stringify(sizes));
  h.assert(sizes.every((b) => b.a), 'every control has a name');
  const bar = await page.locator(ROOT + ' .sxpr-bar').boundingBox();
  h.assert(bar.x >= 0 && bar.x + bar.width <= 390, 'the bar fits the screen: ' + JSON.stringify(bar));
  /* a swipe to the left moves on (CDP touch) */
  await h.touchDrag(page, { x: 300, y: 300 }, { x: 80, y: 310 });
  await ready(page, 1);
  h.assert.equal((await state(page)).at, 1, 'a swipe moves on');
  /* the controls hide by themselves */
  await page.waitForFunction(() => window.LEStudioPresent.state().idle, null, { timeout: 5000 });
  await page.locator(ROOT + ' [data-act="exit"]').evaluate((b) => b.click());
  h.assert(!(await state(page)).open, 'Exit closes it');
  h.assert(await h.noOverflow(page), 'no sideways scroll after');
  h.assert.noErrors(page);
};

cases['no canvas leak: after paging through 10 pages at most 3 canvases are held'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 10);
  await page.evaluate(() => window.LEStudioPresent.open({ first: true }));
  await ready(page, 0);
  let most = 0;
  for (let i = 1; i < 10; i++) {
    await page.keyboard.press('ArrowRight');
    await ready(page, i);
    const s = await state(page);
    most = Math.max(most, s.canvases);
    h.assert(s.cached.every((p) => Math.abs(p - i) <= 1), 'only the neighbours are kept at page ' + (i + 1) + ': ' + s.cached);
  }
  const s = await state(page);
  h.assert(s.canvases <= 3, 'at most 3 canvases held at the end: ' + s.canvases);
  h.assert(most <= 3, 'at most 3 canvases held at any page once it settled: ' + most);
  h.assert(s.onScreen === 1, 'one canvas on the screen: ' + s.onScreen);
  /* a jump far away keeps it at three */
  await page.keyboard.press('Home');
  await ready(page, 0);
  h.assert((await state(page)).canvases <= 3, 'after Home: ' + (await state(page)).canvases);
  await page.keyboard.press('Escape');
  h.assert.equal(await page.locator('.sxpr canvas').count(), 0, 'nothing left after');
  h.assert.noErrors(page);
};

cases['All pages strip, Auto play every 3 s, and full screen falls back to the overlay when the browser says no'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 4);
  /* a browser that says no to full screen (iframe, policy): the overlay alone, still presenting */
  await page.evaluate(() => {
    window.__rfs = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function () { return Promise.reject(new TypeError('Permissions check failed')); };
  });
  await page.click('#sx-pages [data-cmd="present"]');
  await ready(page);
  let st0 = await state(page);
  h.assert(st0.open && !st0.fullscreen, 'presenting without full screen: ' + JSON.stringify(st0));
  h.assert.equal(await page.getAttribute(ROOT + ' [data-act="fs"]', 'aria-pressed'), 'false', 'the Full screen button is off');
  await page.keyboard.press('Home');
  await ready(page, 0);
  await page.evaluate(() => { Element.prototype.requestFullscreen = window.__rfs; });
  await page.mouse.move(700, 400);
  await page.mouse.move(720, 420);
  await page.click(ROOT + ' [data-act="strip"]');
  h.assert.equal(await page.locator(ROOT + ' .sxpr-thumb').count(), 4, 'four thumbnails');
  await page.waitForFunction(() => [...document.querySelectorAll('.sxpr-thumb img')].every((i) => /^data:image/.test(i.getAttribute('src') || '')), null, { timeout: 10000 });
  h.assert.equal(await page.getAttribute(ROOT + ' .sxpr-thumb[data-pos="0"]', 'aria-current'), 'page', 'the current page is marked');
  await page.click(ROOT + ' .sxpr-thumb[data-pos="2"]');
  await ready(page, 2);
  h.assert.equal(await page.getAttribute(ROOT + ' .sxpr-thumb[data-pos="2"]', 'aria-current'), 'page', 'a thumbnail opens its page');
  await page.click(ROOT + ' [data-act="strip"]');
  h.assert(!(await state(page)).strip, 'the strip closes');
  /* Auto play */
  await page.click(ROOT + ' [data-act="auto"]');
  h.assert(await page.locator(ROOT + ' .sxpr-menu').isVisible(), 'the menu opens');
  h.assert.equal(await page.locator(ROOT + ' .sxpr-menu [role="menuitemradio"]').count(), 4, 'Off, 3, 5, 10 s');
  await page.click(ROOT + ' .sxpr-menu [data-sec="3"]');
  h.assert.equal((await state(page)).auto, 3, 'every 3 s');
  h.assert(/3 s/.test(await page.locator(ROOT + ' .sxpr-auto-v').textContent()), 'the button says so');
  await page.waitForFunction(() => window.LEStudioPresent.state().at === 3, null, { timeout: 6000 });
  await page.waitForFunction(() => window.LEStudioPresent.state().at === 0, null, { timeout: 6000 });
  await page.evaluate(() => window.LEStudioPresent.auto(0));
  /* the Full screen button asks inside a click (a mouse move shows the controls first) */
  await page.mouse.move(600, 300); await page.mouse.move(640, 320);
  await page.click(ROOT + ' [data-act="fs"]');
  await page.waitForTimeout(400);
  const fs = await state(page);
  h.assert(fs.open, 'still presenting after the full screen request');
  if (fs.fullscreen) {
    h.assert.equal(await page.getAttribute(ROOT + ' [data-act="fs"]', 'aria-pressed'), 'true', 'the button shows full screen on');
    /* the browser's own Esc (here: leaving full screen) leaves the presentation */
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !window.LEStudioPresent.state().open, null, { timeout: 4000 });
  } else await page.keyboard.press('Escape');
  h.assert(!(await state(page)).open, 'closed');
  h.assert.noErrors(page);
};

cases['entrances play when an animated page appears; links are boxes over the page'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await page.evaluate(() => {
    const c = window.LEStudio;
    c.switchPage(1);
    const t = c.scene.layers().filter((l) => l.type === 'text')[0];
    c.scene.update(t.id, { anim: { in: 'fade', delay: 0, dur: 0.8, ease: 'out' } });
    c.scene.add({ type: 'shape', shape: 'rect', x: 600, y: 600, w: 200, h: 100, fill: { type: 'solid', color: '#3F67D9' } });
    c.switchPage(0);
    c.syncProject();
    /* layer.link { url } as the links feature stores it (set on the saved page: this branch's scene may not keep it yet) */
    const pg = c.S.project.pages[1];
    pg.layers.filter((l) => l.type === 'text')[0].link = { url: 'https://example.com/hello' };
    /* a page link names a real page id (the links module drops links to pages that do not exist) */
    const third = c.S.project.pages[2];
    if (!third.id) third.id = 'p3-present';   /* as the link popover does (ensurePageId) */
    pg.layers.filter((l) => l.type === 'shape')[0].link = { url: '#page-' + third.id };
  });
  await h.need(page, ['animate']);
  await page.evaluate(() => window.LEStudioPresent.open({ first: true }));
  await ready(page, 0);
  h.assert(await page.locator(ROOT + ' .sxpr-links').isHidden(), 'no link boxes on a page without links');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.LEStudioPresent.state().ready && window.LEStudioPresent.state().at === 1, null, { timeout: 15000 });
  const played = await page.waitForFunction(() => window.LEStudioPresent.state().playing, null, { timeout: 4000 }).then(() => true, () => false);
  h.assert(played, 'the entrance plays');
  await page.waitForFunction(() => !window.LEStudioPresent.state().playing, null, { timeout: 6000 });
  const url = await page.getAttribute(ROOT + ' a.sxpr-link', 'href');
  h.assert.equal(url, 'https://example.com/hello', 'the link box');
  h.assert.equal(await page.getAttribute(ROOT + ' a.sxpr-link', 'target'), '_blank', 'opens a new tab');
  h.assert(/noopener/.test(await page.getAttribute(ROOT + ' a.sxpr-link', 'rel')), 'noopener');
  h.assert(/example\.com/.test(await page.getAttribute(ROOT + ' a.sxpr-link', 'aria-label')), 'named by its domain');
  const lb = await page.locator(ROOT + ' a.sxpr-link').boundingBox(), cv = await page.locator(ROOT + ' canvas.sxpr-page.is-on').boundingBox();
  const z = cv.height / 1080;
  h.assert(Math.abs(lb.x - (cv.x + 100 * z)) < 3 && Math.abs(lb.width - 500 * z) < 3, 'the box sits on the text: ' + JSON.stringify({ lb, cv }));
  /* a page link goes to that page */
  await page.click(ROOT + ' button.sxpr-link');
  await ready(page, 2);
  h.assert.equal((await state(page)).at, 2, 'the page link opened page 3');
  /* layer.link is read, and P._linkOf may say otherwise */
  const r = await page.evaluate(() => {
    const A = window.LEStudioPresent;
    const bad = A.linkOf({ link: { url: 'javascript:alert(1)' } });
    const ok = A.linkOf({ link: { url: 'mailto:a@b.co' } });
    window.LEStudioPanels._linkOf = (l) => (l.id === 'x' ? { url: 'tel:+15551234' } : undefined);
    const hooked = A.linkOf({ id: 'x' });
    delete window.LEStudioPanels._linkOf;
    return { bad, ok, hooked };
  });
  h.assert(r.bad === null, 'javascript: is never a link');
  h.assert.equal(r.ok && r.ok.url, 'mailto:a@b.co', 'mailto works');
  h.assert.equal(r.hooked && r.hooked.url, 'tel:+15551234', 'the links module can answer through P._linkOf');
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

cases['entry points: Download panel, Pages panel, the menu, the shortcut sheet, ?present=1; a single page presents without a strip'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 1);
  await h.openPanel(page, 'export');
  const row = page.locator('#sx-panel-body .sxe-present');
  h.assert(await row.isVisible(), 'Download has a Present row');
  await row.click();
  await ready(page, 0);
  let s = await state(page);
  h.assert(s.total === 1, 'one page');
  h.assert.equal(await page.locator(ROOT + ' [data-act="strip"]').count(), 0, 'no strip for one page');
  h.assert.equal(await page.locator(ROOT + ' [data-act="auto"]').count(), 0, 'no auto play for one page');
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('sxe-present')), 'focus back on the Download row');
  await h.openPanel(page, 'pages');
  h.assert(await page.locator('#sx-panel-body .sxp-bar [data-cmd="present"]').isVisible(), 'the Pages panel bar has Present');
  /* the menu's View tab */
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.click('#sx-head .sx-file-btn');
  await page.waitForSelector('#sx-pop.is-on .sx-mm');
  await page.waitForTimeout(320);
  h.assert.equal(await page.getAttribute('#sx-pop .sx-mm-card[data-cmd="present"]', 'data-tab'), 'view', 'Present is a card in the menu\'s View tab');
  await page.click('#sx-pop [data-mm-tab="view"]');
  await page.click('#sx-pop .sx-mm-card[data-cmd="present"]');
  await ready(page, 0);
  await page.keyboard.press('Escape');
  h.assert(!(await state(page)).open, 'the menu card opens it, Esc closes it');
  /* the shortcut sheet */
  await page.locator('#sx-scene').click({ position: { x: 20, y: 20 } });
  await page.keyboard.press('Shift+Slash');
  await page.waitForTimeout(200);
  h.assert(/Present full screen/.test(await page.locator('#sx-modal').textContent()), 'the shortcut sheet lists Present');
  await page.keyboard.press('Escape');
  /* ?present=1 opens it once the studio is ready (the design is restored) */
  await page.evaluate(() => window.LEStudio.saveNow && window.LEStudio.saveNow());
  await page.waitForTimeout(600);
  await page.goto(base + '/studio/?present=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudioPresent && window.LEStudioPresent.state().open, null, { timeout: 15000 });
  s = await state(page);
  h.assert(s.open && s.at === 0, '?present=1 opens on the first page');
  h.assert.noErrors(page);
};

cases['themes: the controls read well in light, dark and the contrast skin, at 360 px with no sideways scroll'] = async ({ browser, base, h }) => {
  for (const [theme, skin] of [['light', null], ['dark', null], ['dark', 'contrast'], ['light', 'paper']]) {
    const page = await setup(h, browser, base, 'small', 2, { theme, skin });
    await page.evaluate(() => window.LEStudioPresent.open({ first: true }));
    await ready(page, 0);
    await page.touchscreen.tap(180, 380);
    await page.waitForTimeout(260);
    const r = await page.evaluate(() => {
      const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const bar = document.querySelector('.sxpr-bar'), b = document.querySelector('.sxpr-count');
      const bg = getComputedStyle(bar).backgroundColor, fg = getComputedStyle(b).color;
      const L1 = lum(fg), L2 = lum(bg);
      const w = document.documentElement.scrollWidth;
      const btns = [...document.querySelectorAll('.sxpr-bar button')].map((x) => x.getBoundingClientRect()).map((x) => [x.left, x.right]);
      return { ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), bg, fg, w, btns };
    });
    h.assert(r.ratio >= 7, theme + '/' + skin + ': count text contrast ' + r.ratio.toFixed(1) + ' (' + r.fg + ' on ' + r.bg + ')');
    h.assert(r.w <= 360, theme + '/' + skin + ': no sideways scroll ' + r.w);
    h.assert(r.btns.every((x) => x[0] >= 0 && x[1] <= 360), theme + '/' + skin + ': every control on screen ' + JSON.stringify(r.btns));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['reduce motion: no crossfade and no entrance, the page shows at once'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const c = window.LEStudio;
    c.switchPage(1);
    const t = c.scene.layers().filter((l) => l.type === 'text')[0];
    c.scene.update(t.id, { anim: { in: 'rise', delay: 0, dur: 0.8, ease: 'out' } });
    c.switchPage(0);
    c.syncProject();
  });
  await h.need(page, ['animate']);
  await page.evaluate(() => window.LEStudioPresent.open({ first: true }));
  await ready(page, 0);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => window.LEStudioPresent.state().ready && window.LEStudioPresent.state().at === 1, null, { timeout: 10000 });
  h.assert(!(await state(page)).playing, 'no entrance under reduce motion');
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.sxpr canvas.sxpr-page.is-on')).transitionDuration);
  h.assert(parseFloat(dur) < 0.01, 'no crossfade: ' + dur);
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

module.exports = cases;

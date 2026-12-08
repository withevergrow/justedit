'use strict';
/* The studio's app menu (the "…" beside the logo; le-studio.js appMenu, studio-shell.css), round 6 v2: tabs (File, Save,
   Edit, View, Help) of cards, a search across every tab, the "Show info tips" switch on top. It grows from its button and
   closes with Esc back to it; every command is still there; tabs and cards work from the keyboard; the last tab is
   remembered; the logo is a link to the JustEdit home that saves first; the switch hides and shows every "i"
   (.le-help-i), persists and is mirrored in Settings; a two-column bottom sheet on phones; readable in every theme. */
const cases = {};
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];
const TABS = ['File', 'Save', 'Edit', 'View', 'Help'];
const CMDS = { file: ['newDesign', 'openPhoto', 'importProject', 'projects'], save: ['checkpoint', 'history', 'exportProject'], edit: ['undo', 'redo', 'replaceAll', 'resize', 'pagesPanel', 'brandKit'], view: ['fit', 'settings'], help: ['shortcuts', 'trustPanel'] };

async function studio(browser, base, o) {
  o = o || {};
  const vp = o.vp || { width: 1440, height: 900 };
  const phone = vp.width < 768;
  const ctx = await browser.newContext({ viewport: vp, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: o.mode || 'light', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(([skin, mode]) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('le-studio-coach', '"done"');
        if (mode) localStorage.setItem('le-theme', mode);
        if (skin) localStorage.setItem('le-skin', skin);
      }
    } catch (e) {}
  }, [o.skin || null, o.mode || null]);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(12000);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Instagram post'));
  await page.waitForFunction(() => window.LEStudio.S.project);
  await page.evaluate(() => window.LEStudio.coach && window.LEStudio.coach('off'));
  return page;
}
async function openMenu(page) {
  await page.click('#sx-head .sx-file-btn');
  await page.waitForSelector('#sx-pop.is-on .sx-mm');
  await page.waitForTimeout(320);
}
const state = (page) => page.evaluate(() => {
  const a = document.activeElement, m = document.querySelector('#sx-pop .sx-mm');
  const shown = m ? [...m.querySelectorAll('.sx-mm-card')].filter((c) => !c.hidden) : [];
  return {
    tab: m && m.getAttribute('data-tab'), selected: m && m.querySelector('[role=tab][aria-selected=true]').textContent,
    cmd: a.getAttribute('data-cmd'), card: a.classList.contains('sx-mm-card'), cardTab: a.getAttribute('data-tab'), isTab: a.getAttribute('role') === 'tab', tabName: a.getAttribute('data-mm-tab'),
    search: a.matches('.sx-mm-search input'), shown: shown.map((c) => c.getAttribute('data-cmd') || (c.hasAttribute('data-theme-toggle') ? 'theme' : c.getAttribute('href'))),
    labelled: m && m.querySelector('[role=tabpanel]').getAttribute('aria-labelledby')
  };
});

cases['opens from "…" on File, tabs of cards with a layered icon, a title, a line of words and a keycap; Esc returns focus'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { vp: { width: 1280, height: 800 } });
  const btn = page.locator('#sx-head .sx-file-btn');
  h.assert.equal(await btn.getAttribute('aria-expanded'), 'false', 'closed at first');
  await openMenu(page);
  h.assert.equal(await btn.getAttribute('aria-expanded'), 'true', 'aria-expanded');
  h.assert.equal(await page.getAttribute('#sx-pop', 'role'), 'dialog', 'a dialog (it holds tabs and a search)');
  h.assert.equal(await page.getAttribute('#sx-pop', 'aria-label'), 'Menu', 'named Menu');
  h.assert.equal((await page.locator('#sx-pop [role=tablist] [role=tab]').allTextContents()).join(','), TABS.join(','), 'tabs');
  let s = await state(page);
  h.assert.equal(s.tab, 'file', 'opens on File the first time');
  h.assert.equal(s.labelled, 'sx-mm-tab-file', 'the panel is labelled by its tab');
  h.assert(s.card && s.cmd === 'newDesign', 'focus starts on the first card');
  /* every command is there, in its tab; theme switch and the links too */
  for (const tab of Object.keys(CMDS)) for (const c of CMDS[tab]) h.assert.equal(await page.getAttribute('#sx-pop [data-cmd="' + c + '"]', 'data-tab'), tab, c + ' is in ' + tab);
  h.assert.equal(await page.getAttribute('#sx-pop [data-cmd^="mode:"]', 'data-tab'), 'view', 'Simple / Expert in View');
  h.assert.equal(await page.getAttribute('#sx-pop [data-theme-toggle]', 'data-tab'), 'view', 'the theme switch in View');
  h.assert.equal(await page.getAttribute('#sx-pop a[data-home][href="../"]', 'data-tab'), 'help', 'JustEdit home in Help');
  /* each card: icon tile 36+ px with a 20-24 px glyph, title, description; shortcuts as keycaps in the top-right corner */
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sx-pop .sx-mm-card')].filter((c) => !c.hidden).map((c) => {
    const t = c.querySelector('.sx-mm-tile'), g = t && t.querySelector('svg'), k = c.querySelector('.sx-mm-key'), r = c.getBoundingClientRect();
    return { t: c.querySelector('.sx-mm-t').textContent, d: c.querySelector('.sx-mm-d').textContent, tile: t.offsetWidth, glyph: g.getBoundingClientRect().width, h: c.offsetHeight, k: k ? [Math.round(r.right - k.getBoundingClientRect().right), Math.round(k.getBoundingClientRect().top - r.top)] : null };
  }));
  h.assert(cards.length >= 5, 'File has its cards: ' + cards.length);
  h.assert(cards.every((c) => c.t && c.d.length > 8 && c.tile >= 36 && c.glyph >= 20 && c.glyph <= 24 && c.h >= 88), 'cards: ' + JSON.stringify(cards));
  const keyed = cards.filter((c) => c.k);
  h.assert(keyed.length >= 1 && keyed.every((c) => c.k[0] <= 16 && c.k[1] <= 16), 'keycaps in the corner ' + JSON.stringify(keyed));
  /* three columns on a laptop; the biggest tab fits a 1280 x 800 screen without scrolling */
  h.assert.equal(await page.evaluate(() => new Set([...document.querySelectorAll('#sx-pop .sx-mm-card')].filter((c) => !c.hidden).map((c) => c.offsetLeft)).size), 3, 'three columns');
  for (const t of ['file', 'save', 'edit', 'view', 'help']) {
    await page.click('#sx-pop [data-mm-tab="' + t + '"]');
    await page.waitForTimeout(260);
    const f = await page.evaluate(() => { const p = document.getElementById('sx-pop'); const r = p.getBoundingClientRect(); return { scroll: p.scrollHeight - p.clientHeight, b: r.bottom, vh: innerHeight }; });
    h.assert(f.scroll <= 1 && f.b <= f.vh, t + ': fits without scrolling ' + JSON.stringify(f));
  }
  /* it grows from the button */
  const o = await page.evaluate(() => { const p = document.getElementById('sx-pop'); const b = document.querySelector('.sx-file-btn').getBoundingClientRect(); const pr = p.getBoundingClientRect(); const ox = parseFloat(p.style.getPropertyValue('--pop-ox')); return { x: pr.left + ox, b0: b.left, b1: b.right }; });
  h.assert(o.x >= o.b0 - 1 && o.x <= o.b1 + 1, 'origin over the button ' + JSON.stringify(o));
  /* disabled cards say why */
  await page.click('#sx-pop [data-mm-tab="edit"]');
  const undo = await page.evaluate(() => { const b = document.querySelector('#sx-pop [data-cmd="undo"]'); return { dis: b.disabled, d: b.querySelector('.sx-mm-d').textContent }; });
  h.assert(undo.dis && /Nothing to undo/.test(undo.d), 'Undo is disabled and says why ' + JSON.stringify(undo));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('sx-pop').hidden);
  h.assert.equal(await btn.getAttribute('aria-expanded'), 'false', 'closed');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('sx-file-btn')), 'focus is back on "…"');
  /* the last tab is remembered */
  await openMenu(page);
  h.assert.equal((await state(page)).tab, 'edit', 'reopens on the last tab');
  await page.click('#sx-pop [data-mm-tab="view"]');
  await page.click('#sx-pop [data-cmd="settings"]');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'settings');
  h.assert(await page.evaluate(() => document.getElementById('sx-pop').hidden), 'the menu closes after a command');
  h.assert.noErrors(page);
};

cases['keyboard: arrows and 1-5 move between tabs, arrows move through the card grid, Enter runs, Tab stays inside'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { vp: { width: 1366, height: 800 } });
  await page.focus('#sx-head .sx-file-btn');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#sx-pop.is-on .sx-mm');
  await page.waitForTimeout(300);
  let s = await state(page);
  h.assert(s.card && s.cmd === 'newDesign', 'Enter opens on the first card');
  await page.keyboard.press('ArrowRight');
  h.assert.equal((await state(page)).shown.indexOf((await state(page)).cmd), 1, 'Right: the next card');
  await page.keyboard.press('ArrowDown');
  s = await state(page);
  h.assert.equal(s.shown.indexOf(s.cmd), 4, 'Down: the card below (three columns)');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  s = await state(page);
  h.assert(s.isTab && s.tabName === 'file', 'Up from the first row: the active tab');
  await page.keyboard.press('ArrowRight');
  s = await state(page);
  h.assert(s.isTab && s.tab === 'save' && s.selected === 'Save', 'Right on the tabs: Save is selected');
  h.assert.equal(s.labelled, 'sx-mm-tab-save', 'the panel follows');
  h.assert(s.shown.indexOf('checkpoint') >= 0 && s.shown.indexOf('newDesign') < 0, 'Save cards only');
  await page.keyboard.press('End');
  h.assert.equal((await state(page)).tab, 'help', 'End: Help');
  await page.keyboard.press('ArrowRight');
  h.assert.equal((await state(page)).tab, 'file', 'Right wraps to File');
  await page.keyboard.press('ArrowDown');
  h.assert((await state(page)).card, 'Down from the tabs: into the cards');
  await page.keyboard.press('3');
  s = await state(page);
  h.assert(s.tab === 'edit' && s.card && s.cardTab === 'edit', '3 jumps to Edit and its first card ' + JSON.stringify(s));
  await page.keyboard.press('5');
  h.assert.equal((await state(page)).tab, 'help', '5: Help');
  h.assert.equal(await page.getAttribute('#sx-pop [data-mm-tab="help"]', 'tabindex'), '0', 'roving tabindex on the active tab');
  h.assert.equal(await page.getAttribute('#sx-pop [data-mm-tab="file"]', 'tabindex'), '-1', 'the others are -1');
  /* Tab stays inside the menu */
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  h.assert(await page.evaluate(() => document.getElementById('sx-pop').contains(document.activeElement)), 'Tab stays in the menu');
  /* Enter on a card runs it */
  await page.keyboard.press('5');
  await page.focus('#sx-pop [data-cmd="shortcuts"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#sx-modal:not([hidden]) .sx-keys');
  await page.keyboard.press('Escape');
  /* the canvas shortcuts do not fire from inside the menu */
  const n = await page.evaluate(() => window.LEStudio.scene.layers().length);
  await openMenu(page);
  await page.keyboard.press('1');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), n, 'no layer was added');
  h.assert.noErrors(page);
};

cases['search filters across every tab, typing a letter starts it, Enter runs the first match, Esc clears then closes'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await openMenu(page);
  const input = page.locator('#sx-pop .sx-mm-search input');
  h.assert.equal(await input.getAttribute('placeholder'), 'Search commands…', 'placeholder');
  /* a letter typed on a card goes into the search */
  await page.keyboard.type('short');
  let s = await state(page);
  h.assert(s.search, 'typing moved focus into the search');
  h.assert.equal(await input.inputValue(), 'short', 'the letters went in');
  h.assert.equal(s.shown.join(','), 'shortcuts', 'one match, from the Help tab: ' + s.shown);
  h.assert(await page.evaluate(() => document.querySelector('#sx-pop .sx-mm').classList.contains('is-search')), 'search mode shows which tab each card is in');
  h.assert(await page.locator('#sx-pop [data-cmd="shortcuts"] .sx-mm-in').isVisible(), 'the tab name shows on the card');
  await input.fill('zzzz');
  h.assert(await page.locator('#sx-pop .sx-mm-none').isVisible(), 'no matches: a plain message');
  await input.fill('version');
  s = await state(page);
  h.assert(s.shown.indexOf('checkpoint') >= 0 && s.shown.indexOf('history') >= 0, 'matches words in the description too: ' + s.shown);
  /* Esc clears, a second Esc closes */
  await page.keyboard.press('Escape');
  h.assert.equal(await input.inputValue(), '', 'Esc clears the search');
  h.assert(!(await page.evaluate(() => document.getElementById('sx-pop').hidden)), 'still open');
  s = await state(page);
  h.assert(s.shown.indexOf('newDesign') >= 0 && s.shown.indexOf('checkpoint') < 0, 'back to the tab');
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.getElementById('sx-pop').hidden), 'the second Esc closes');
  /* Enter runs the first match */
  await openMenu(page);
  await input.fill('settings');
  await input.press('Enter');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'settings');
  h.assert(await page.evaluate(() => document.getElementById('sx-pop').hidden), 'closed after running');
  h.assert.noErrors(page);
};

cases['the logo is a link to the JustEdit home, named, with a hover and focus state; it saves unsaved work first'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  const logo = page.locator('#sx-head a.sx-logo-home');
  h.assert.equal(await logo.count(), 1, 'one logo link');
  h.assert.equal(await logo.getAttribute('aria-label'), 'JustEdit home', 'accessible name');
  h.assert.equal(await logo.evaluate((a) => a.href), base + '/', 'goes to the JustEdit home (same as the menu command)');
  const box = await logo.evaluate((a) => [a.offsetWidth, a.offsetHeight]);
  h.assert(box[0] >= 32 && box[1] >= 32, 'a comfortable target ' + box);
  await logo.hover();
  await page.waitForTimeout(200);
  h.assert(await logo.evaluate((a) => getComputedStyle(a).backgroundColor !== 'rgba(0, 0, 0, 0)'), 'hover state');
  await page.mouse.move(700, 500);
  await page.focus('#sx-head .sx-file-btn');
  await page.keyboard.press('Shift+Tab');
  h.assert(await logo.evaluate((a) => document.activeElement === a), 'reachable by keyboard');
  h.assert(await logo.evaluate((a) => { const s = getComputedStyle(a); return (s.boxShadow && s.boxShadow !== 'none') || (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0); }), 'focus ring');
  let dialog = '';
  page.on('dialog', (d) => { dialog = d.type(); d.dismiss().catch(() => {}); });
  await page.evaluate(() => {
    const p = window.LE.project; const orig = p.save;
    p.save = function () { sessionStorage.setItem('saved-before-home', '1'); return orig.apply(this, arguments); };
    window.LEStudio.markDirty();
  });
  h.assert(await page.evaluate(() => window.LEStudio.S.dirty), 'the design has unsaved changes');
  await Promise.all([page.waitForURL(base + '/', { timeout: 15000 }), logo.click()]);
  h.assert.equal(dialog, '', 'no leave-site prompt');
  h.assert.equal(await page.evaluate(() => sessionStorage.getItem('saved-before-home')), '1', 'saved before leaving');
  /* the menu's JustEdit home card goes to the same place */
  const p2 = await studio(browser, base);
  const home = await h.menuItem(p2, 'a[data-home]');
  await Promise.all([p2.waitForURL(base + '/', { timeout: 15000 }), home.click()]);
  h.assert.noErrors(page);
};

cases['"Show info tips" (on by default) hides and shows every "i", persists, follows new panels, and is in Settings'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  const shown = () => page.evaluate(() => [...document.querySelectorAll('.le-help-i')].filter((i) => getComputedStyle(i).display !== 'none' && i.getClientRects().length).length);
  await h.openPanel(page, 'settings');
  await page.waitForSelector('#sx-panel-body .le-help-i', { state: 'attached', timeout: 20000 });
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-le-tips')), null, 'on by default');
  h.assert(await shown() > 0, 'the "i"s show by default');
  await openMenu(page);
  const sw = page.locator('#sx-pop [data-tips-toggle]');
  h.assert.equal(await sw.getAttribute('role'), 'switch', 'a switch');
  h.assert.equal(await sw.getAttribute('aria-checked'), 'true', 'the switch is on');
  h.assert(await page.evaluate(() => document.querySelector('#sx-pop [data-tips-toggle]').getBoundingClientRect().bottom <= document.querySelector('#sx-pop [role=tablist]').getBoundingClientRect().top + 1), 'switch on top, above the tabs');
  await sw.click();
  h.assert.equal(await sw.getAttribute('aria-checked'), 'false', 'switch off');
  h.assert(!(await page.evaluate(() => document.getElementById('sx-pop').hidden)), 'the menu stays open after the switch');
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-le-tips')), 'off', 'one root attribute');
  h.assert.equal(await shown(), 0, 'every "i" hidden');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-help-tips')), '0', 'stored');
  await page.keyboard.press('Escape');
  await h.openPanel(page, 'adjust');
  await page.waitForTimeout(800);
  h.assert.equal(await shown(), 0, 'new panel: no "i"');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-le-tips')), 'off', 'still off after a reload');
  await page.evaluate(() => { if (!window.LEStudio.S.project) return window.LEStudio.newDesign(1080, 1080, 'Instagram post'); });
  await page.waitForFunction(() => window.LEStudio.S.project);
  await h.openPanel(page, 'settings');
  const set = page.locator('#sx-panel-body [data-tips-setting] input');
  await set.waitFor({ state: 'attached' });
  h.assert.equal(await set.isChecked(), false, 'Settings: off');
  await page.waitForSelector('#sx-panel-body .le-help-i', { state: 'attached', timeout: 20000 });
  h.assert.equal(await shown(), 0, 'after reload: no "i"');
  await page.click('#sx-panel-body [data-tips-setting]');
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-le-tips')), null, 'Settings turns them back on');
  h.assert(await shown() > 0, 'the "i"s are back');
  await openMenu(page);
  h.assert.equal(await page.getAttribute('#sx-pop [data-tips-toggle]', 'aria-checked'), 'true', 'the menu agrees');
  h.assert.noErrors(page);
};

cases['phone: a bottom sheet, tabs that scroll inside it, two columns of cards, 44 px targets, no sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const page = await studio(browser, base, { vp });
    h.assert(await page.locator('#sx-head .sx-logo-btn').evaluate((b) => b.offsetWidth >= 44 && b.offsetHeight >= 44), 'menu button is 44 px');
    await page.tap('#sx-head .sx-file-btn');
    await page.waitForSelector('#sx-pop.is-on.is-sheet .sx-mm');
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => {
      const p = document.getElementById('sx-pop');
      const targets = [...p.querySelectorAll('.sx-mm-card:not([hidden]), [role=tab], .sx-am-tips, .sx-mm-search')];
      const cards = [...p.querySelectorAll('.sx-mm-card')].filter((c) => !c.hidden);
      return { w: p.offsetWidth, vw: innerWidth, bottom: Math.round(p.getBoundingClientRect().bottom), vh: innerHeight, sx: p.scrollWidth - p.clientWidth, doc: document.documentElement.scrollWidth - innerWidth, small: targets.filter((b) => b.offsetHeight < 44 && !b.matches('[role=tab]') || b.matches('[role=tab]') && b.offsetHeight < 40).map((b) => b.className + ' ' + b.offsetHeight), cols: new Set(cards.map((c) => c.offsetLeft)).size, kbd: p.querySelectorAll('.sx-mm-key').length, pad: parseFloat(getComputedStyle(p.querySelector('.sx-mm')).paddingBottom) };
    });
    h.assert(r.w === r.vw && r.bottom === r.vh, vp.width + ': a full-width sheet at the bottom ' + JSON.stringify(r));
    h.assert(r.sx <= 0 && r.doc <= 0, vp.width + ': no sideways scroll ' + JSON.stringify(r));
    h.assert.equal(r.small.length, 0, vp.width + ': small targets: ' + r.small.join(', '));
    h.assert.equal(r.cols, 2, vp.width + ': two columns of cards');
    h.assert.equal(r.kbd, 0, vp.width + ': no keycaps on touch');
    h.assert(r.pad >= 14, vp.width + ': bottom padding (plus the safe area)');
    /* tabs: Help can be reached and chosen */
    await page.locator('#sx-pop [data-mm-tab="help"]').tap();
    await page.waitForTimeout(300);
    h.assert.equal((await state(page)).tab, 'help', 'Help tab');
    await page.locator('#sx-pop a[data-home]').scrollIntoViewIfNeeded();
    h.assert(await page.locator('#sx-pop a[data-home]').isVisible(), 'JustEdit home is reachable');
    h.assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'still no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['laptop and tablet widths: always on screen; at 1000 px and below the panel may scroll'] = async ({ browser, base, h }) => {
  for (const [w, hh] of [[1280, 800], [1024, 700], [900, 800], [820, 1180]]) {
    const page = await studio(browser, base, { vp: { width: w, height: hh } });
    await openMenu(page);
    const r = await page.evaluate(() => { const p = document.getElementById('sx-pop').getBoundingClientRect(); return { r: p.right, b: p.bottom, vw: innerWidth, vh: innerHeight, doc: document.documentElement.scrollWidth - innerWidth }; });
    h.assert(r.r <= r.vw && r.b <= r.vh && r.doc <= 0, w + ': on screen ' + JSON.stringify(r));
    await page.context().close();
  }
};

cases['reduced motion: no lift, no slide, no stagger, the menu just appears'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { reduced: true });
  await openMenu(page);
  await page.hover('#sx-pop [data-cmd="openPhoto"]');
  await page.click('#sx-pop [data-mm-tab="save"]');
  await page.hover('#sx-pop [data-cmd="history"]');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const c = document.querySelector('#sx-pop [data-cmd="history"]');
    return { card: getComputedStyle(c).transform, cardAnim: getComputedStyle(c).animationName, tile: getComputedStyle(c.querySelector('.sx-mm-tile')).transform, grid: getComputedStyle(document.querySelector('#sx-pop .sx-mm-grid')).animationName, pop: getComputedStyle(document.getElementById('sx-pop')).transform };
  });
  h.assert(r.card === 'none' && r.cardAnim === 'none' && r.tile === 'none' && r.grid === 'none' && r.pop === 'none', JSON.stringify(r));
};

cases['motion: the indicator slides, cards lift on hover and the light follows the pointer, all under 300 ms'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await openMenu(page);
  const x0 = await page.evaluate(() => document.querySelector('#sx-pop .sx-mm-ind').style.transform);
  await page.click('#sx-pop [data-mm-tab="view"]');
  const x1 = await page.evaluate(() => document.querySelector('#sx-pop .sx-mm-ind').style.transform);
  h.assert(x0 !== x1, 'the indicator moved ' + x0 + ' -> ' + x1);
  const dur = await page.evaluate(() => {
    const ms = (v) => Math.max(...String(v).split(',').map((x) => parseFloat(x) * (/ms/.test(x) ? 1 : 1000)));
    const c = document.querySelector('#sx-pop .sx-mm-card:not([hidden])');
    return { ind: ms(getComputedStyle(document.querySelector('#sx-pop .sx-mm-ind')).transitionDuration), card: ms(getComputedStyle(c).transitionDuration), anim: ms(getComputedStyle(c).animationDuration), pop: ms(getComputedStyle(document.getElementById('sx-pop')).transitionDuration) };
  });
  h.assert(Object.values(dur).every((d) => d > 0 && d < 300), 'durations under 300 ms ' + JSON.stringify(dur));
  const card = page.locator('#sx-pop [data-cmd="fit"]');
  const b = await card.boundingBox();
  await page.mouse.move(b.x + 30, b.y + 20);
  await page.mouse.move(b.x + 60, b.y + 40);
  await page.waitForTimeout(260);
  const st = await card.evaluate((c) => ({ mx: c.style.getPropertyValue('--mx'), tr: getComputedStyle(c).transform, glow: getComputedStyle(c, '::before').opacity }));
  h.assert(parseFloat(st.mx) > 40, 'the light follows the pointer ' + JSON.stringify(st));
  h.assert(st.tr !== 'none' && st.glow === '1', 'the card lifts and lights ' + JSON.stringify(st));
  h.assert.noErrors(page);
};

/* Contrast against the colour actually behind: the backgrounds of the element's ancestors composited bottom-up. */
function menuContrast(page) {
  return page.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
    const parse = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); if (!a) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a); };
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    /* a gradient background counts as its first colour stop (the lighter, top end of the card) */
    const bgOf = (e) => { const cs = getComputedStyle(e); const g = /gradient/.test(cs.backgroundImage) && cs.backgroundImage.match(/(rgba?\([^)]*\)|color\([^)]*\))/); return parse(g ? g[1] : cs.backgroundColor); };
    const behind = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) chain.push(bgOf(e)); let c = dark ? [0, 0, 0, 1] : [255, 255, 255, 1]; for (let i = chain.length - 1; i >= 0; i--) c = over(chain[i], c); return c; };
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    /* Aqua paints icons as masks (background is currentColor): an icon is measured on its tile */
    const ratio = (el) => { const bg = behind(el.tagName === 'svg' ? el.parentElement : el); let fg = parse(getComputedStyle(el).color); if (fg[3] < 1) fg = over(fg, bg); const x = lum(fg), y = lum(bg); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 100) / 100; };
    const out = [];
    const pop = document.getElementById('sx-pop');
    pop.querySelectorAll('[role=tab]').forEach((n) => out.push(['tab ' + n.textContent, ratio(n), 4.5]));
    out.push(['search', ratio(pop.querySelector('.sx-mm-search input')), 4.5]);
    out.push(['tips', ratio(pop.querySelector('.sx-am-tips span')), 4.5]);
    pop.querySelectorAll('.sx-mm-card:not([hidden]):not(:disabled)').forEach((c) => {
      const name = c.querySelector('.sx-mm-t').textContent;
      out.push([name, ratio(c.querySelector('.sx-mm-t')), 4.5]);
      out.push([name + ' (words)', ratio(c.querySelector('.sx-mm-d')), 4.5]);
      const k = c.querySelector('.sx-mm-key'); if (k) out.push([name + ' (keycap)', ratio(k), 4.5]);
      out.push([name + ' (icon)', ratio(c.querySelector('.sx-mm-tile svg')), 3]);
    });
    return out.filter((x) => !(x[1] >= x[2]));
  });
}
cases['every theme and mode: tabs, cards, words, keycaps and icons are readable (4.5:1 text, 3:1 icons) and it fits'] = async ({ browser, base, h }) => {
  const bad = [];
  for (const skin of SKINS) {
    for (const mode of ['light', 'dark']) {
      const page = await studio(browser, base, { skin, mode, vp: { width: 1280, height: 800 } });
      await openMenu(page);
      await page.mouse.move(1270, 790);
      h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), mode, skin + ' ' + mode + ': mode applied');
      for (const t of ['file', 'save', 'edit', 'view', 'help']) {
        await page.click('#sx-pop [data-mm-tab="' + t + '"]');
        await page.mouse.move(1270, 790);
        await page.waitForTimeout(320);
        const fails = await menuContrast(page);
        if (fails.length) bad.push(skin + ' ' + mode + ' ' + t + ': ' + JSON.stringify(fails.slice(0, 4)));
      }
      const fit = await page.evaluate(() => { const p = document.getElementById('sx-pop').getBoundingClientRect(); return p.right <= innerWidth && p.bottom <= innerHeight; });
      if (!fit) bad.push(skin + ' ' + mode + ': off screen');
      h.assert.noErrors(page);
      await page.context().close();
    }
  }
  h.assert(!bad.length, bad.join('\n'));
};

module.exports = cases;

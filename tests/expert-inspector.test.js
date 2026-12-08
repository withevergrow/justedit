'use strict';
/* The inspectors (docs/EXPERT-UI.md "Inspector"): Expert's right-hand category rail with big effect cards, search, favourites,
   recent effects, the active stack and history; the phone sheet with categories as a horizontal scroller; and the PDF Studio's
   right-hand inspector (assets/js/le-pdf-inspector.js). The mock registry (assets/js/expert/mock-fx.js) stands in for LE.fx. */
const fs = require('fs');
const path = require('path');
const cases = {};

async function studio(browser, base, o) {
  o = o || {};
  const w = o.w || 1440, hh = o.h || 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, isMobile: w < 768, hasTouch: w < 768, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: o.theme || 'light' });
  await ctx.addInitScript((t) => { try { localStorage.setItem('le-studio-coach', '"done"'); localStorage.setItem('le-expert-phone-note', '1'); if (t) localStorage.setItem('le-theme', t); } catch (e) {} }, o.theme || '');
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(15000);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => {
    const r = await fetch('/assets/photos/collage/arch-02.jpg');
    await window.LEStudio.newFromPhoto(new File([await r.blob()], 'arch.jpg', { type: 'image/jpeg' }));
  });
  await page.waitForTimeout(300);
  await page.addScriptTag({ url: '/assets/js/expert/mock-fx.js' });
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
  if (o.simple) return page;
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await page.waitForTimeout(300);
  return page;
}
const dev = (page, fn, arg) => page.evaluate(new Function('arg', 'const X = window.LE.expert, d = X.workspace.components().develop || X.workspace.components().panel.develop; return (' + fn + ')(d, X, arg);'), arg);
const fx = (page) => page.evaluate(() => { const l = window.LEStudio.targetImage(); return window.LEStudio.scene.layer(l.id).fx || []; });

cases['rail: one tab per category, in order, built from the registry; a category shows its own sections'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  const r = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('#xp-right .xp-rail-cats [role="tab"]')].map((b) => b.getAttribute('data-cat'));
    const panes = [...document.querySelectorAll('#xp-right .xp-rail-panes [data-xp-pane]')].map((b) => b.getAttribute('data-xp-pane'));
    const sel = document.querySelector('#xp-right .xp-rail-cats [aria-selected="true"]').getAttribute('data-cat');
    return { tabs, panes, sel, title: document.querySelector('#xp-right .xp-insp-title').textContent };
  });
  h.assert.equal(r.tabs.join(','), 'home,active,light,colour,detail,lens,creative,relight,retouch,composite,mask,history', 'categories in rail order: ' + r.tabs);
  h.assert.equal(r.panes.join(','), 'lay,scopes', 'Layers and Scopes are pane toggles at the foot of the rail');
  h.assert(r.sel === 'light' && r.title === 'Light', 'Light is shown first: ' + JSON.stringify(r));
  await page.locator('#xp-right .xp-rail-cats [data-cat="colour"]').click();
  const c = await page.evaluate(() => {
    const pg = document.querySelector('#xp-right .xp-page:not([hidden])');
    return { cat: pg.getAttribute('data-cat'), secs: [...pg.querySelectorAll('.xp-sec')].map((s) => s.getAttribute('data-sec')), title: document.querySelector('#xp-right .xp-insp-title').textContent, stored: localStorage.getItem('le-expert-cat') };
  });
  h.assert.equal(c.cat, 'colour', 'the Colour page is shown');
  h.assert.equal(c.secs.join('|'), 'Colour|Colour mixer|Colour grading', 'with its sections in order: ' + c.secs);
  h.assert(c.title === 'Colour' && c.stored === '"colour"', 'header and remembered choice: ' + JSON.stringify(c));
  /* Arrow keys move along the rail */
  await page.locator('#xp-right .xp-rail-cats [data-cat="colour"]').focus();
  await page.keyboard.press('ArrowDown');
  h.assert.equal(await dev(page, (d) => d.cat()), 'detail', 'ArrowDown selects the next category');
  /* Every card carries a help id; every effect of the registry has a card somewhere. */
  const cards = await page.evaluate(() => { const X = window.LE.expert; X.workspace.components().develop.cats().forEach((c) => X.workspace.components().develop.cat(c)); return { defs: X.defs().map((d) => d.id), cards: [...document.querySelectorAll('#xp-right [data-card]')].map((c) => c.getAttribute('data-card')), help: [...document.querySelectorAll('#xp-right [data-card]')].every((c) => c.getAttribute('data-le-help') === 'expert.fx.' + c.getAttribute('data-card')) }; });
  h.assert(cards.defs.every((id) => cards.cards.indexOf(id) >= 0), 'every registration has a card: missing ' + cards.defs.filter((id) => cards.cards.indexOf(id) < 0));
  h.assert(cards.help, 'cards carry data-le-help="expert.fx.<id>"');
  h.assert.noErrors(page);
};

cases['new registrations appear by themselves, grouped by category (ui.category, a new section, the relight rule)'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  const r = await page.evaluate(async () => {
    const X = window.LE.expert, M = X.registry();
    const n = (def) => ({ type: 'number', min: 0, max: 100, default: def, step: 1, label: 'Amount' });
    const full = (r) => Object.assign({ version: 1, group: 'effects', space: 'linear', needs: [], support: { needs: ['webgl2'] }, passes: function () {}, radius: function () { return 0; } }, r);
    const reg = M.register.bind(M);
    reg(full({ id: 'look.amber', name: 'Amber film', ui: { section: 'Effects', category: 'Looks' }, params: { amount: n(0) }, agent: { summary: 'A warm film look.' } }));
    reg(full({ id: 'look.slate', name: 'Slate', ui: { category: 'looks' }, params: { amount: n(0) }, agent: { summary: 'A cool, quiet look.' } }));
    reg(full({ id: 'x.texture', name: 'Paper texture', ui: { section: 'Textures' }, params: { amount: n(0) } }));
    reg(full({ id: 'mock.rim', name: 'Rim', ui: { section: 'Light' }, needs: ['normals'], params: { amount: n(0) } }));
    await new Promise((res) => setTimeout(res, 600));
    const d = X.workspace.components().develop;
    d.rebuild();
    d.cats().forEach((c) => d.cat(c));   /* a category's cards are built when it is first shown */
    const tabs = [...document.querySelectorAll('#xp-right .xp-rail-cats [role="tab"]')].map((b) => b.getAttribute('data-cat'));
    const where = {};
    ['look.amber', 'look.slate', 'x.texture', 'mock.rim'].forEach((id) => { const c = document.querySelector('#xp-right [data-card="' + id + '"]'); where[id] = c ? c.closest('.xp-page').getAttribute('data-cat') : null; });
    return { tabs, where, light: X.inspector.cat('relight').sections };
  });
  h.assert(r.tabs.indexOf('x-looks') > 0 && r.tabs.indexOf('x-looks') < r.tabs.indexOf('mask'), 'a new category from ui.category sits before Mask: ' + r.tabs);
  h.assert(r.where['look.amber'] === 'x-looks' && r.where['look.slate'] === 'x-looks', 'both looks grouped together: ' + JSON.stringify(r.where));
  h.assert(r.where['x.texture'] === 'x-textures', 'an unknown section gets a category of its own: ' + JSON.stringify(r.where));
  h.assert(r.where['mock.rim'] === 'relight', 'an effect that needs normals sits in Relight: ' + JSON.stringify(r.where));
  h.assert.noErrors(page);
};

cases['cards: a tile opens to its controls; edits make it On, recent and listed in the Active stack'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await dev(page, (d) => d.cat('creative'));
  await page.waitForTimeout(100);
  /* Effects in the mock has two registrations: both open. Close one by hand, then open it again from its tile. */
  const tog = page.locator('#xp-right [data-card="mock.glow"] .xp-card-tog');
  await tog.click();
  h.assert.equal(await tog.getAttribute('aria-expanded'), 'false', 'closed by hand');
  h.assert(await page.locator('#xp-right .xp-tiles-main [data-card="mock.glow"]').count(), 'a closed card is a tile');
  await tog.click();
  h.assert.equal(await tog.getAttribute('aria-expanded'), 'true', 'a tile opens');
  h.assert(await page.locator('#xp-right [data-card="mock.glow"] [data-param="radius"]').isVisible(), 'its controls show');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-expert-cards'))['mock.glow']), true, 'open state remembered');
  const tr = page.locator('#xp-right [data-card="mock.glow"] [data-param="radius"] .xp-track');
  await tr.focus(); await page.keyboard.press('Shift+ArrowRight');
  await page.waitForTimeout(120);
  h.assert((await fx(page)).some((e) => e.type === 'mock.glow'), 'the first edit adds the effect');
  h.assert(await page.locator('#xp-right [data-card="mock.glow"].is-on').count(), 'the card says On');
  h.assert(await page.locator('#xp-right [data-card="mock.glow"] [data-act="on"]:not([hidden])').count(), 'and gains its switch and remove');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-expert-recent'))[0]), 'mock.glow', 'recently used');
  h.assert.equal(await page.locator('#xp-right .xp-rail-cats [data-cat="active"] .xp-cat-n').textContent(), '1', 'the Active tab counts it');
  h.assert(await page.locator('#xp-right .xp-rail-cats [data-cat="creative"].has-on').count(), 'its category is marked on the rail');
  /* The card's switch turns it off; remove takes it away (one undo step each). */
  await page.locator('#xp-right [data-card="mock.glow"] [data-act="on"]').click();
  await page.waitForTimeout(80);
  h.assert.equal((await fx(page)).find((e) => e.type === 'mock.glow').on, false, 'switched off from the card');
  await page.locator('#xp-right [data-card="mock.glow"] [data-act="remove"]').click();
  await page.waitForTimeout(80);
  h.assert(!(await fx(page)).some((e) => e.type === 'mock.glow'), 'removed from the card');
  h.assert.noErrors(page);
};

cases['active stack: switches, reorder (buttons and Alt arrows) and remove; Show settings goes to the card'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.evaluate(() => { const X = window.LE.expert, id = window.LEStudio.targetImage().id; ['mock.grain', 'mock.glow', 'mock.vignette'].forEach((t, i) => X.doc.addFx(id, t, { append: true }, 's' + i)); });
  await page.waitForTimeout(150);
  await page.locator('#xp-right .xp-rail-cats [data-cat="active"]').click();
  const rows = page.locator('#xp-right .xp-page[data-cat="active"] .xp-stk');
  h.assert.equal(await rows.count(), 3, 'three rows');
  await rows.nth(0).locator('.xp-fx-on i').click();
  await page.waitForTimeout(80);
  h.assert.equal((await fx(page))[0].on, false, 'the switch writes on: false');
  await page.locator('#xp-right .xp-page[data-cat="active"] .xp-stk').nth(0).locator('[data-act="down"]').click();
  await page.waitForTimeout(120);
  h.assert.equal((await fx(page)).map((e) => e.type).join(','), 'mock.glow,mock.grain,mock.vignette', 'Move down');
  await page.locator('#xp-right .xp-page[data-cat="active"] .xp-stk').nth(2).locator('.xp-stk-name').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForTimeout(150);
  h.assert.equal((await fx(page)).map((e) => e.type).join(','), 'mock.glow,mock.vignette,mock.grain', 'Alt+ArrowUp moves the focused row');
  await page.locator('#xp-right .xp-page[data-cat="active"] .xp-stk').nth(0).locator('[data-act="del"]').click();
  await page.waitForTimeout(120);
  h.assert.equal((await fx(page)).map((e) => e.type).join(','), 'mock.vignette,mock.grain', 'remove');
  await page.locator('#xp-right .xp-page[data-cat="active"] .xp-stk').nth(0).locator('.xp-stk-name').click();
  await page.waitForTimeout(150);
  h.assert.equal(await dev(page, (d) => d.cat()), 'lens', 'Show settings goes to the effect’s category');
  h.assert.equal(await page.locator('#xp-right [data-card="mock.vignette"] .xp-card-tog').getAttribute('aria-expanded'), 'true', 'with its card open');
  h.assert.noErrors(page);
};

cases['search: ranked across every category, Enter reveals the card, Escape clears, / focuses it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.locator('#xp-right .xp-insp-title').click();
  await page.keyboard.press('/');
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.matches('#xp-right .xp-insp-search input')), '/ focuses the search');
  await page.keyboard.type('glow');
  await page.waitForTimeout(80);
  const r = await page.evaluate(() => ({ ids: [...document.querySelectorAll('#xp-right .xp-results [data-go]')].map((b) => b.getAttribute('data-go')), pages: !!document.querySelector('#xp-right .xp-dev-secs').hidden, title: document.querySelector('#xp-right .xp-insp-title').textContent }));
  h.assert.equal(r.ids[0], 'mock.glow', 'best match first: ' + r.ids);
  h.assert(r.pages && r.title === 'Search', 'results replace the pages while searching');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const o = await page.evaluate(() => ({ cat: window.LE.expert.workspace.components().develop.cat(), open: document.querySelector('#xp-right [data-card="mock.glow"] .xp-card-tog').getAttribute('aria-expanded'), q: document.querySelector('#xp-right .xp-insp-search input').value, focus: document.activeElement && document.activeElement.closest('[data-card]') && document.activeElement.closest('[data-card]').getAttribute('data-card') }));
  h.assert(o.cat === 'creative' && o.open === 'true' && o.q === '' && o.focus === 'mock.glow', 'Enter: category, open card, focus: ' + JSON.stringify(o));
  const cats = await dev(page, (d) => d.search('col'));
  h.assert(cats.length > 0 && await page.locator('#xp-right .xp-results [data-gocat="colour"]').count(), 'a category name is offered too');
  await page.locator('#xp-right .xp-insp-search input').focus();
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.querySelector('#xp-right .xp-results').hidden && !document.querySelector('#xp-right .xp-dev-secs').hidden), 'Escape clears the search');
  const none = await dev(page, (d) => d.search('zzzz'));
  h.assert(none.length === 0 && /No effect matches/.test(await page.locator('#xp-right .xp-res-n').textContent()), 'no match says so');
  h.assert.noErrors(page);
};

cases['favourites and recent on the Overview; category cards open their category'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await dev(page, (d) => d.cat('lens'));
  await page.locator('#xp-right [data-card="mock.vignette"] [data-act="fav"]').click();
  h.assert.equal(await page.locator('#xp-right [data-card="mock.vignette"] [data-act="fav"]').getAttribute('aria-pressed'), 'true', 'starred');
  await page.locator('#xp-right .xp-rail-cats [data-cat="home"]').click();
  const home = await page.evaluate(() => ({ favs: [...document.querySelectorAll('#xp-right .xp-page[data-cat="home"] .xp-hsec')].map((s) => s.querySelector('.xp-hsec-t').textContent + ':' + [...s.querySelectorAll('[data-go]')].map((b) => b.getAttribute('data-go')).join('/')), cats: [...document.querySelectorAll('#xp-right .xp-catcard')].map((b) => b.getAttribute('data-gocat')) }));
  h.assert(home.favs.some((s) => s === 'Favourites:mock.vignette'), 'Favourites lists it: ' + home.favs);
  h.assert(home.cats.indexOf('light') >= 0 && home.cats.indexOf('mask') >= 0 && home.cats.indexOf('home') < 0, 'category cards: ' + home.cats);
  await page.locator('#xp-right .xp-page[data-cat="home"] [data-go="mock.vignette"]').click();
  await page.waitForTimeout(150);
  h.assert.equal(await dev(page, (d) => d.cat()), 'lens', 'a favourite opens its card');
  await page.locator('#xp-right .xp-rail-cats [data-cat="home"]').click();
  await page.locator('#xp-right .xp-catcard[data-gocat="colour"]').click();
  h.assert.equal(await dev(page, (d) => d.cat()), 'colour', 'a category card opens its category');
  h.assert.noErrors(page);
};

cases['history: steps described in words; choosing one goes back to it and forward again'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.evaluate(() => { const X = window.LE.expert, id = window.LEStudio.targetImage().id; X.doc.addFx(id, 'mock.grain', {}, 'h1'); const e = X.doc.firstOfType(id, 'mock.grain'); X.doc.setParam(id, e.id, 'amount', 40, 'h2'); X.doc.setEntry(id, e.id, { on: false }, 'h3'); });
  await page.waitForTimeout(100);
  await page.locator('#xp-right .xp-rail-cats [data-cat="history"]').click();
  await page.waitForTimeout(100);
  const steps = await page.evaluate(() => [...document.querySelectorAll('#xp-right .xp-hist-step')].map((b) => b.querySelector('strong').textContent));
  h.assert(steps.slice(-3).join('|') === 'Added Grain|Grain: Amount|Turned off Grain', 'steps in words: ' + steps.join('|'));
  h.assert.equal(await page.locator('#xp-right .xp-hist-step[aria-current="step"] strong').textContent(), 'Turned off Grain', 'the current step is marked');
  const n = steps.length;
  await page.locator('#xp-right .xp-hist-step').nth(n - 3).click();
  await page.waitForTimeout(200);
  let e = (await fx(page)).find((x) => x.type === 'mock.grain');
  h.assert(e && e.p.amount === 0 && e.on !== false, 'back to "Added Grain": ' + JSON.stringify(e));
  h.assert(await page.locator('#xp-right .xp-hist-step.is-future').count() === 2, 'later steps stay listed for redo');
  await page.locator('#xp-right .xp-hist-step').nth(n - 1).click();
  await page.waitForTimeout(200);
  e = (await fx(page)).find((x) => x.type === 'mock.grain');
  h.assert(e && e.p.amount === 40 && e.on === false, 'forward again to the last step');
  h.assert.noErrors(page);
};

/* WP1 (spec §5.5, §10): Expert is not offered under 768 px; the switch says why. A tablet keeps the chips. */
cases['phone and tablet: phones are told Expert needs a larger screen; a tablet has the categories as a horizontal scroller and never scrolls sideways'] = async ({ browser, base, h }) => {
  for (const w of [390, 360]) {
    const page = await studio(browser, base, { w, h: 844, simple: true });
    await page.evaluate(() => window.LEStudio.mode('expert'));
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ on: document.documentElement.classList.contains('is-expert'), active: !!(window.LE.expert && window.LE.expert.active && window.LE.expert.active()), toast: [...document.querySelectorAll('.sx-toast, [role=status]')].map((t) => t.textContent).join(' ') }));
    h.assert(!r.on && !r.active, w + ': Expert stays off on a phone: ' + JSON.stringify(r));
    h.assert(/larger screen/i.test(r.toast), w + ': the person is told why: ' + r.toast);
    h.assert(await h.noOverflow(page), w + ': no sideways scroll of the page');
    h.assert.noErrors(page);
    await page.context().close();
  }
  const tab = await studio(browser, base, { w: 820, h: 1180 });
  h.assert(await tab.locator('#sx-panel-body .xp-cats.is-h').isVisible(), 'tablet: chips in the floating panel');
  const strip = await tab.evaluate(() => { const e = document.querySelector('#sx-panel-body .xp-cats-in'); return { sw: e.scrollWidth, cw: e.clientWidth, ox: getComputedStyle(e).overflowX }; });
  h.assert(strip.sw <= strip.cw || strip.ox === 'auto', 'tablet: the chips scroll inside their strip: ' + JSON.stringify(strip));
  await tab.locator('#sx-panel-body .xp-cats.is-h [data-cat="colour"]').click();
  await tab.waitForTimeout(150);
  h.assert(await tab.locator('#sx-panel-body .xp-page[data-cat="colour"]:not([hidden])').count(), 'tablet: a chip shows its category');
  h.assert(await h.noOverflow(tab), 'tablet: no sideways scroll of the page');
  h.assert.noErrors(tab);
};

cases['dark theme renders the inspector with its tokens; every inspector button has a name'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { theme: 'dark' });
  const r = await page.evaluate(() => {
    const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor;
    const unnamed = [...document.querySelectorAll('#xp-right .xp-rail-r button, #xp-right .xp-insp-head button, #xp-right .xp-page:not([hidden]) button')].filter((b) => b.offsetParent && !(b.textContent.trim() || b.getAttribute('aria-label')));
    return { rail: bg('#xp-right .xp-rail-r'), head: bg('#xp-right .xp-insp-head'), unnamed: unnamed.map((b) => b.outerHTML.slice(0, 80)) };
  });
  const lum = (c) => { const m = c.match(/\d+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; };
  h.assert(lum(r.rail) < 80 && lum(r.head) < 80, 'dark surfaces in dark: ' + JSON.stringify(r));
  h.assert(!r.unnamed.length, 'unnamed buttons: ' + r.unnamed.join(' | '));
  h.assert.noErrors(page);
};

cases['help file: every inspector help id has an entry with title, short and long'] = async ({ h }) => {
  const help = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets/data/help/expert.json'), 'utf8'));
  const need = ['expert.search', 'expert.stack', 'expert.favourites', 'expert.recent', 'expert.save-look', 'expert.rail.layers', 'expert.rail.scopes', 'pdf.inspector'];
  ['home', 'active', 'light', 'colour', 'detail', 'lens', 'creative', 'relight', 'retouch', 'composite', 'mask', 'history'].forEach((c) => need.push('expert.cat.' + c));
  ['home', 'annotate', 'pages', 'marks', 'sign', 'forms', 'protect', 'text', 'convert', 'export', 'office'].forEach((c) => need.push('pdf.cat.' + c));
  const missing = need.filter((k) => !help[k]);
  h.assert(!missing.length, 'missing help: ' + missing.join(', '));
  const bad = Object.keys(help).filter((k) => !help[k].title || !help[k].short || !help[k].long);
  h.assert(!bad.length, 'entries without title/short/long: ' + bad.slice(0, 5).join(', '));
  const fxN = Object.keys(help).filter((k) => /^expert\.fx\./.test(k)).length, pdfN = Object.keys(help).filter((k) => /^pdf\.insp\./.test(k)).length;
  h.assert(fxN >= 100 && pdfN >= 40, 'effect and PDF tool entries: ' + fxN + ', ' + pdfN);
};

/* ---------- PDF Studio ---------- */
async function pdfStudio(browser, base, w, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, isMobile: w < 768, hasTouch: w < 768, deviceScaleFactor: 1, serviceWorkers: 'block' });
  if (opts.ls) await ctx.addInitScript((ls) => { try { Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); } catch (e) {} }, opts.ls);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(15000);
  await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  h0.assert(!(await page.evaluate(() => !!(window.PS.inspector))), 'the inspector is not loaded before a document');
  const b64 = fs.readFileSync(path.join(h0.ROOT, 'scripts/fixtures/sample.pdf')).toString('base64');
  await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, b64);
  await page.waitForFunction(() => PS.S.pages.length > 0 && PS.inspector);
  await page.waitForTimeout(200);
  return page;
}
let h0 = null;

/* The PDF Studio's right-hand inspector is gone (one rail of seven, docs/research/UI-REDESIGN-SPEC-2026-11.md 5.4; tests/pdf-ia.test.js).
   What stays is the tool directory behind it: cards in the old categories, each with a home on the rail, search, favourites, recent. */
cases['PDF tool directory: no right rail or phone sheet; cards, search, favourites and recent still answer, and every card has a rail home'] = async ({ browser, base, h }) => {
  h0 = h;
  for (const w of [1440, 390]) {
    const page = await pdfStudio(browser, base, w);
    const r = await page.evaluate(() => ({ rail: !!document.getElementById('ps-inspector') || !!document.querySelector('.pi-rail, .pi-panel, .pi-trigger, [data-pi]') || document.body.classList.contains('pi-on'), cats: PS.inspector.cats(), home: PS.inspector.cards().map((c) => PS.inspector.home(c)) }));
    h.assert(!r.rail, w + ': no inspector rail, sheet or top-bar button');
    h.assert(['home', 'annotate', 'pages', 'marks', 'sign', 'forms', 'protect', 'text', 'convert', 'export', 'office'].every((c) => r.cats.indexOf(c) >= 0), w + ': categories kept: ' + r.cats);
    h.assert(r.home.every((x) => ['pages', 'edit', 'sign', 'fill', 'protect', 'convert', 'tools'].indexOf(x) >= 0), w + ': every card has a rail home');
    h.assert(await h.noOverflow(page), w + ': no sideways scroll');
    if (w === 1440) {
      h.assert.equal((await page.evaluate(() => PS.inspector.search('password')))[0], 'protect', 'search finds by words: password');
      const rot0 = await page.evaluate(() => PS.S.pages[0].rotation || 0);
      await page.evaluate(() => PS.inspector.run('rot-r'));
      await page.waitForTimeout(200);
      h.assert.equal(((await page.evaluate(() => PS.S.pages[0].rotation || 0)) - rot0 + 360) % 360, 90, 'a card still runs its tool');
      await page.evaluate(() => { PS.inspector.run('highlighter'); PS.inspector.setFavourite('save', true); });
      h.assert.equal(await page.evaluate(() => PS.S.tool), 'highlighter', 'a tool card picks the tool');
      h.assert.equal(JSON.stringify(await page.evaluate(() => [PS.inspector.favourites(), PS.inspector.recent().slice(0, 2)])), JSON.stringify([['save'], ['highlighter', 'rot-r']]), 'favourites and recent');
      await page.evaluate(() => { PS.inspector.add({ id: 'my-docs', cat: 'office', title: 'Documents', desc: 'A test entry.', icon: 'file', run: function () { window.__ran = 1; } }); PS.inspector.run('my-docs'); });
      h.assert.equal(await page.evaluate(() => window.__ran), 1, 'an added card runs');
      h.assert.equal(await page.evaluate(() => PS.inspector.home('my-docs')), 'tools', 'and has a home');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;

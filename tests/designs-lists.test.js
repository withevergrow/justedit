'use strict';
/* Saved-design lists, round 7 review: the designs database is never upgraded (a tab of an older build still open must not
   freeze this one), errors say so with Try again, pictures load about a screen ahead inside the list that scrolls, list
   actions keep the find text, the scroll and the focus, the panel find field, empty and no-match states, version history
   feedback, a design deleted in another tab, no jump when the designs arrive, and screen-reader names. */
const { seedV1 } = require('./lib/designs-seed');
const cases = {};

async function seeded(browser, base, h, o, vp) {
  const page = await h.open(browser, base, '/404.html', vp || 'desktop');
  const seed = await seedV1(page, o);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project);
  return { page, seed };
}
const toDesigns = async (page) => {
  await page.click('.sh-side [data-view=designs]');
  await page.waitForSelector('.sh-grid.sh-designs-row .sh-design');
};
/* Runs a promise expression in the page; says whether it settled within ms. */
const settle = (page, expr, ms) => page.evaluate(([src, t]) => {
  const p = Promise.resolve((0, eval)(src));
  return Promise.race([p.then((v) => ({ ok: true, v }), (e) => ({ ok: false, v: String(e && e.message) })), new Promise((r) => setTimeout(() => r({ ok: false, v: 'still waiting after ' + t + ' ms' }), t))]);
}, [expr, ms || 3000]);

cases['a tab of an older build holds the designs database open: this tab lists, saves and shows history at once'] = async ({ browser, base, h }) => {
  const old = await h.open(browser, base, '/404.html', 'desktop');
  await seedV1(old, { n: 8, versions: 3 });
  /* The older build opens version 1, keeps the connection for the life of the tab and never lets go when asked. */
  await old.evaluate(() => new Promise((res) => { const r = indexedDB.open('le-projects', 1); r.onsuccess = () => { window.__held = r.result; res(); }; }));
  const page = await old.context().newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LE && LE.project);
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design', { timeout: 8000 });
  h.assert.equal(await page.$$eval('.sh-designs-sec .sh-design', (c) => c.length), 6, 'the home row shows six of the person’s designs');
  const list = await settle(page, 'LE.project.list().then((l) => l.length)');
  h.assert(list.ok && list.v === 8, 'list settles: ' + JSON.stringify(list));
  const save = await settle(page, '(() => { const d = LE.project.create({ name: "Made here" }); return LE.project.save(d, { created: true }).then(() => LE.project.card(d.id)).then((c) => c && c.name); })()');
  h.assert(save.ok && save.v === 'Made here', 'a save goes through: ' + JSON.stringify(save));
  const hist = await settle(page, 'LE.project.versionList("dseed0000").then((l) => l.length)');
  h.assert(hist.ok && hist.v === 3, 'history lists: ' + JSON.stringify(hist));
  /* The older tab is not cut off either: it can still open the database at version 1, and a design saved by this build
     still has its thumbnail on the record, where the older build lists it from. */
  const back = await old.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('le-projects', 1);
    r.onsuccess = () => {
      const d = r.result, t = d.transaction('projects', 'readonly'), out = { version: d.version };
      t.objectStore('projects').getAll().onsuccess = (e) => { const m = e.target.result.find((p) => p.name === 'Made here'); out.found = !!m; out.n = e.target.result.length; };
      t.oncomplete = () => { d.close(); res(out); };
    };
    r.onerror = () => res({ error: String(r.error) });
  }));
  h.assert(back.version === 1 && back.found && back.n === 9, 'the older build still opens it: ' + JSON.stringify(back));
  h.assert(!(await page.$('.sh-err')), 'no error shown');
  h.assert.equal(page.errors.length, 0, 'no page errors: ' + page.errors.join(' | '));
};

cases['the thumbnail stays on the design record too (older builds list it; a lost card is made again with it)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project);
  const r = await page.evaluate(async () => {
    LEStudio.newDesign(1080, 1080, 'Keeps its picture');
    LEStudio.addText({ text: 'Hi', size: 90, color: '#111111' });
    await LEStudio.saveNow();
    const id = LEStudio.S.project.id;
    const rec = await new Promise((res) => { const q = indexedDB.open('le-projects'); q.onsuccess = () => { const d = q.result; d.transaction('projects').objectStore('projects').get(id).onsuccess = (e) => { res(e.target.result); d.close(); }; }; });
    /* The card is lost (a failed write): the next list makes it again from the record, picture included. */
    await new Promise((res) => { const q = indexedDB.open('le-project-cards'); q.onsuccess = () => { const d = q.result, t = d.transaction('cards', 'readwrite'); t.objectStore('cards').delete(id); t.oncomplete = () => { d.close(); res(); }; }; });
    const l = await LE.project.list();
    const c = l.find((x) => x.id === id);
    return { recThumb: rec.thumb instanceof Blob && rec.thumb.size > 100, listed: !!c, cardThumb: !!(c && c.thumb instanceof Blob) };
  });
  h.assert(r.recThumb && r.listed && r.cardThumb, JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['the cards database cannot be opened: every design is still listed and opens'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  await seedV1(page, { n: 9 });
  await page.context().addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name) { if (name === 'le-project-cards') throw new DOMException('Not allowed here', 'UnknownError'); return open.apply(this, arguments); };
  });
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LE && LE.project);
  await toDesigns(page);
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 9);
  h.assert(!(await page.$('.sh-err')), 'no error: the cards were made from the designs');
  await page.click('.sh-grid .sh-design[data-id=dseed0004] .sh-card-art');
  await page.waitForFunction(() => window.LEStudio.S.project && LEStudio.S.project.id === 'dseed0004', null, { timeout: 8000 });
  const saved = await page.evaluate(() => LEStudio.saveNow().then(() => LE.project.open('dseed0004')).then((d) => !!d));
  h.assert(saved, 'and saves');
};

cases['designs that cannot be read: home, Your designs, the panel and history say so with Try again'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 8, versions: 2 });
  await page.evaluate(() => { window.__list = LE.project.list; LE.project.list = () => Promise.reject(new Error('disk said no')); });
  await page.click('.sh-side [data-view=designs]');
  await page.waitForSelector('.sh-view-body .sh-err');
  const v = await page.evaluate(() => ({ text: document.querySelector('.sh-err').textContent, busy: !!document.querySelector('[aria-busy=true]'), skel: !!document.querySelector('.sh-skel') }));
  h.assert(/could not be read right now/.test(v.text) && /still on this device/.test(v.text), 'says the designs are safe: ' + v.text);
  h.assert(!v.busy && !v.skel, 'no endless placeholder');
  await page.evaluate(() => { LE.project.list = window.__list; });
  await page.click('.sh-err button');
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 8);
  /* The home row is not hidden on an error. */
  await page.evaluate(() => { LE.project.list = () => Promise.reject(new Error('disk said no')); });
  await page.click('.sh-side [data-view=home]');
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-err');
  /* The panel and the version history. */
  await page.evaluate(() => LEStudio.newDesign(1080, 1080, 'Here'));
  await h.openPanel(page, 'projects');
  await page.waitForSelector('#sx-panel-body .sx-empty');
  h.assert(/could not be read/.test(await page.textContent('#sx-panel-body .sx-empty')), 'panel says so');
  h.assert(await page.$('#sx-panel-body .sx-empty button:text-is("Try again")'), 'with Try again');
  await page.evaluate(() => { LE.project.list = window.__list; window.__vl = LE.project.versionList; LE.project.versionList = () => Promise.reject(new Error('no')); });
  await h.openPanel(page, 'history');
  await page.waitForSelector('#sx-panel-body .sx-versions .sx-empty');
  await page.evaluate(() => { LE.project.versionList = window.__vl; });
  await page.click('#sx-panel-body .sx-versions .sx-empty button');
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .sx-versions .sx-empty') && !document.querySelector('#sx-panel-body .sx-versions .sx-loading'));
};

cases['200 designs: pictures load about a screen ahead inside the list that scrolls, not all at once'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 200 });
  await toDesigns(page);
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 200);
  await page.waitForTimeout(500);
  const probe = () => page.evaluate(() => {
    const main = document.getElementById('sh-main'), r = main.getBoundingClientRect(), H = main.clientHeight;
    const cards = [...document.querySelectorAll('.sh-grid .sh-design')];
    const at = (c) => c.getBoundingClientRect().top;
    const has = (c) => !!c.querySelector('.sh-card-art img');
    const near = cards.filter((c) => at(c) < r.bottom + H * 0.9 && at(c) > r.top - H * 0.5);
    const far = cards.filter((c) => at(c) > r.bottom + H * 2.2);
    return { near: near.length, nearDone: near.filter(has).length, far: far.length, farDone: far.filter(has).length, imgs: cards.filter(has).length };
  });
  const a = await probe();
  h.assert(a.near > 6 && a.nearDone === a.near, 'every card within a screen below the visible part has its picture: ' + JSON.stringify(a));
  h.assert(a.far > 0 && a.farDone === 0 && a.imgs < 200, 'cards far below wait: ' + JSON.stringify(a));
  /* Scroll one screen: the cards that come in already have their pictures. */
  await page.evaluate(() => { const m = document.getElementById('sh-main'); m.scrollTop += m.clientHeight; });
  await page.waitForTimeout(60);
  const b = await page.evaluate(() => {
    const main = document.getElementById('sh-main'), r = main.getBoundingClientRect();
    const vis = [...document.querySelectorAll('.sh-grid .sh-design')].filter((c) => { const t = c.getBoundingClientRect(); return t.bottom > r.top && t.top < r.bottom; });
    return { vis: vis.length, done: vis.filter((c) => { const i = c.querySelector('.sh-card-art img'); return i && i.complete; }).length };
  });
  h.assert(b.vis > 0 && b.done === b.vis, 'after a scroll the visible cards are ready: ' + JSON.stringify(b));
  h.assert.noErrors(page);
};

cases['phone: the home row loads all six pictures, also the ones off to the side'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 10 }, 'phone');
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design');
  await page.waitForFunction(() => document.querySelectorAll('.sh-designs-sec .sh-design .sh-card-art img').length === 6, null, { timeout: 4000 });
  const r = await page.evaluate(() => { const row = document.querySelector('.sh-designs-sec .sh-row'); return { w: row.clientWidth, sw: row.scrollWidth }; });
  h.assert(r.sw > r.w, 'the row does scroll sideways: ' + JSON.stringify(r));
  h.assert(await h.noOverflow(page), 'no sideways page scroll');
};

cases['Your designs: duplicate, rename and delete keep the find text, the scroll and the focus'] = async ({ browser, base, h }) => {
  const names = [];
  for (let i = 0; i < 40; i++) names.push((i % 3 === 0 ? 'Menu card ' : 'Poster ') + i);
  const { page } = await seeded(browser, base, h, { n: 40, names });
  await toDesigns(page);
  const find = page.locator('.sh-find input');
  await find.fill('menu');
  const vis0 = await page.$$eval('.sh-grid .sh-design:not([hidden])', (c) => c.length);
  const menuOf = async (sel) => { const c = page.locator(sel); await c.hover(); await c.locator('.sh-more').click(); };
  await menuOf('.sh-grid .sh-design:not([hidden]) >> nth=1');
  await page.click('#sx-pop [data-a=dup]');
  await page.waitForFunction((n) => document.querySelectorAll('.sh-grid .sh-design:not([hidden])').length === n + 1, vis0);
  const a = await page.evaluate(() => ({ q: document.querySelector('.sh-find input').value, n: document.querySelector('.sh-find-n').textContent, focus: document.activeElement && document.activeElement.className }));
  h.assert.equal(a.q, 'menu', 'the find text stays');
  h.assert.equal(a.n, (vis0 + 1) + ' of 41', 'the count follows');
  h.assert(a.focus !== '' && a.focus !== undefined && !/^$/.test(a.focus), 'focus is not lost: ' + a.focus);
  /* Rename in place. */
  await menuOf('.sh-grid .sh-design:not([hidden]) >> nth=0');
  await page.click('#sx-pop [data-a=rename]');
  await page.fill('#sx-modal input', 'Menu card renamed');
  await page.click('#sx-modal button[type=submit]');
  await page.waitForFunction(() => [...document.querySelectorAll('.sh-grid .sh-design b')].some((b) => b.textContent === 'Menu card renamed'));
  const b = await page.evaluate(() => ({ q: document.querySelector('.sh-find input').value, tag: document.activeElement.tagName, cls: document.activeElement.className }));
  h.assert(b.q === 'menu' && b.tag !== 'BODY', 'rename keeps the find text and the focus: ' + JSON.stringify(b));
  /* Scroll and delete: the scroll stays, the focus goes to the next card. */
  await find.fill('');
  await page.evaluate(() => { document.getElementById('sh-main').scrollTop = 400; });
  const top0 = await page.evaluate(() => document.getElementById('sh-main').scrollTop);
  const pick = await page.evaluate(() => {
    const m = document.getElementById('sh-main').getBoundingClientRect();
    const c = [...document.querySelectorAll('.sh-grid .sh-design')].find((x) => x.getBoundingClientRect().top > m.top + 40);
    return c.getAttribute('data-id');
  });
  await menuOf('.sh-grid .sh-design[data-id=' + pick + ']');
  await page.click('#sx-pop [data-a=del]');
  await page.click('#sx-modal [data-y]');
  await page.waitForFunction((id) => !document.querySelector('.sh-design[data-id=' + id + ']'), pick);
  const c = await page.evaluate(() => ({ top: document.getElementById('sh-main').scrollTop, art: document.activeElement.classList.contains('sh-card-art'), n: document.querySelector('.sh-find-n').textContent }));
  h.assert(Math.abs(c.top - top0) < 4, 'the scroll stays: ' + top0 + ' → ' + c.top);
  h.assert(c.art, 'the focus moves to the next card');
  h.assert.equal(c.n, '40 designs');
  h.assert.noErrors(page);
};

cases['Your designs panel: rename, duplicate and delete in place; the find field keeps its width, Enter opens, Clear'] = async ({ browser, base, h }) => {
  const names = [];
  for (let i = 0; i < 14; i++) names.push((i % 2 ? 'Wedding ' : 'Flyer ') + i);
  const { page } = await seeded(browser, base, h, { n: 14, names });
  await page.evaluate(() => LEStudio.newDesign(1080, 1080, 'Open now'));
  await h.openPanel(page, 'projects');
  await page.waitForSelector('#sx-panel-body .sx-proj-grid .sx-proj');
  const input = page.locator('#sx-panel-body .sx-proj-find input');
  const w0 = await input.evaluate((e) => e.offsetWidth);
  await input.fill('wedding');
  const vis = () => page.$$eval('#sx-panel-body .sx-proj:not([hidden])', (c) => c.length);
  const v0 = await vis();
  h.assert.equal(v0, 7, 'seven weddings');
  /* Rename one in place. */
  await page.locator('#sx-panel-body .sx-proj:not([hidden]) .sx-proj-more').first().click();
  await page.click('#sx-pop [data-a=rename]');
  await page.fill('#sx-modal input', 'Wedding big day');
  await page.click('#sx-modal button[type=submit]');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body .sx-proj b')].some((b) => b.textContent === 'Wedding big day'));
  const r = await page.evaluate(() => ({ q: document.querySelector('#sx-panel-body .sx-proj-find input').value, tag: document.activeElement.tagName }));
  h.assert(r.q === 'wedding' && r.tag !== 'BODY', 'find text and focus stay: ' + JSON.stringify(r));
  h.assert.equal(await vis(), 7, 'the same seven');
  /* Duplicate goes in next to it. */
  await page.locator('#sx-panel-body .sx-proj:not([hidden]) .sx-proj-more').first().click();
  await page.click('#sx-pop [data-a=dup]');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sx-proj:not([hidden])').length === 8);
  h.assert.equal(await page.textContent('#sx-panel-body .sx-proj-n'), '8 of 16');
  /* Delete: the card goes, the focus moves to the next one. */
  await page.locator('#sx-panel-body .sx-proj:not([hidden]) .sx-proj-more').first().click();
  await page.click('#sx-pop [data-a=del]');
  await page.click('#sx-modal [data-y]');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sx-proj:not([hidden])').length === 7);
  h.assert(await page.evaluate(() => document.activeElement.classList.contains('sx-proj-art')), 'focus on the next card');
  /* No match: the field keeps its width, a Clear button shows. */
  await input.fill('zzz');
  const w1 = await input.evaluate((e) => e.offsetWidth);
  h.assert.equal(w1, w0, 'the find field never changes width');
  h.assert(/No designs match “zzz”/.test(await page.textContent('#sx-panel-body .sx-proj-none')), 'says nothing matches');
  await page.click('#sx-panel-body .sx-proj-none button');
  h.assert.equal(await vis(), 15, 'Clear shows all again');
  /* Enter opens the first match; Esc clears. */
  await input.fill('flyer 4');
  await input.press('Enter');
  await page.waitForFunction(() => window.LEStudio.S.project && LEStudio.S.project.id === 'dseed0004', null, { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['phone: the find fields are 16 px text and at least 44 px tall'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 9 }, 'phone');
  await toDesigns(page);
  const home = await page.evaluate(() => { const i = document.querySelector('.sh-find input'); return { font: getComputedStyle(i).fontSize, h: i.closest('.sh-find-box').offsetHeight, search: getComputedStyle(document.querySelector('.sh-find input')).fontSize }; });
  h.assert(home.font === '16px' && home.h >= 44, 'home find field: ' + JSON.stringify(home));
  await page.evaluate(() => LEStudio.newDesign(1080, 1080, 'Phone'));
  await h.openPanel(page, 'projects');
  await page.waitForSelector('#sx-panel-body .sx-proj-find:not([hidden]) input:not([disabled])');
  const p = await page.$eval('#sx-panel-body .sx-proj-find input', (i) => ({ font: getComputedStyle(i).fontSize, h: i.offsetHeight }));
  h.assert(p.font === '16px' && p.h >= 44, 'panel find field: ' + JSON.stringify(p));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

cases['no designs: Your designs offers a start; the home search has a See all row for many matches'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LE && LE.project);
  await page.click('.sh-side [data-view=designs]');
  await page.waitForSelector('.sh-empty [data-e=start]');
  h.assert(await page.$('.sh-empty [data-e=tpl]'), 'Browse templates too');
  await page.click('.sh-empty [data-e=tpl]');
  await page.waitForSelector('.sh[data-sh=templates]');
  await page.close();
  const names = [];
  for (let i = 0; i < 12; i++) names.push(i < 7 ? 'Party night ' + i : 'Report ' + i);
  const { page: p2 } = await seeded(browser, base, h, { n: 12, names });
  await p2.fill('.sh-search input', 'party');
  await p2.waitForFunction(() => [...document.querySelectorAll('.sh-r b')].some((b) => /^See all 7 designs named/.test(b.textContent)));
  const rows = await p2.$$eval('.sh-r b', (b) => b.map((x) => x.textContent));
  h.assert.equal(rows.filter((t) => /^Party night/.test(t)).length, 4, 'four shown');
  await p2.click('.sh-r:has-text("See all 7 designs")');
  await p2.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design:not([hidden])').length === 7);
  h.assert.equal(await p2.inputValue('.sh-find input'), 'party', 'the find field is filled in');
  h.assert.noErrors(p2);
};

cases['version history: the tapped version answers at once, a second tap does nothing, a phone keeps the panel until it is there'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const { page } = await seeded(browser, base, h, { n: 2, versions: 4 }, vp);
    await page.evaluate(() => LEStudio.openProject('dseed0000'));
    await page.waitForFunction(() => window.LEStudio.S.project && LEStudio.S.project.id === 'dseed0000');
    await page.evaluate(() => {
      const v = LE.project.version;
      window.__reads = 0;
      LE.project.version = (id) => { window.__reads++; return new Promise((r) => setTimeout(r, 700)).then(() => v(id)); };
    });
    await h.openPanel(page, 'history');
    await page.waitForSelector('.sx-version');
    await page.evaluate(() => document.querySelectorAll('.sx-version')[1].click());
    const a = await page.evaluate(() => { const c = document.querySelectorAll('.sx-version')[1]; return { opening: c.classList.contains('is-opening'), busy: c.getAttribute('aria-busy'), panel: LEStudio.S.panel }; });
    h.assert(a.opening && a.busy === 'true' && a.panel === 'history', vp + ': answers at once, the panel stays: ' + JSON.stringify(a));
    await page.waitForFunction(() => document.querySelectorAll('.sx-version')[1].classList.contains('is-slow'), null, { timeout: 1000 });
    await page.evaluate(() => document.querySelectorAll('.sx-version')[1].click());
    await page.waitForFunction(() => window.LEStudio.S.preview && LEStudio.S.preview.type === 'version', null, { timeout: 8000 });
    h.assert.equal(await page.evaluate(() => window.__reads), 1, vp + ': read once');
    if (vp === 'phone') h.assert(!(await page.evaluate(() => LEStudio.S.panel)), 'phone: the panel closes once the version is there');
    h.assert.noErrors(page);
    await page.close();
  }
};

cases['a design deleted in another tab: opening its card says so and the card leaves the list'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 8 });
  await toDesigns(page);
  /* Another tab (an older build) deletes the design record. */
  await page.evaluate(() => new Promise((res) => { const q = indexedDB.open('le-projects'); q.onsuccess = () => { const d = q.result, t = d.transaction('projects', 'readwrite'); t.objectStore('projects').delete('dseed0003'); t.oncomplete = () => { d.close(); res(); }; }; }));
  await page.click('.sh-grid .sh-design[data-id=dseed0003] .sh-card-art');
  await page.waitForFunction(() => !document.querySelector('.sh-design[data-id=dseed0003]'));
  h.assert(/no longer on this device/.test(await page.textContent('#sx-toast')), 'says so');
  h.assert.equal(await page.textContent('.sh-find-n'), '7 designs');
};

cases['second visit: the Your designs row is drawn at its size at once, so the templates below never jump'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 30 });
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design');
  /* Hold the list back 700 ms on the next visit, to see what shows before it arrives. */
  await page.context().addInitScript(() => {
    const LE = window.LE = window.LE || {};
    let p;
    Object.defineProperty(LE, 'project', { configurable: true, get() { return p; }, set(v) { const l = v.list; v.list = function () { return new Promise((r) => setTimeout(r, 700)).then(() => l.apply(v, arguments)); }; p = v; } });
    window.__shifts = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__shifts.push({ v: e.value, s: (e.sources || []).map((x) => x.node && x.node.className).join(' ') }); })).observe({ type: 'layout-shift', buffered: true });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-skel');
  const before = await page.evaluate(() => ({ tpl: document.querySelector('.sh-tpl-sec').offsetTop, row: document.querySelector('.sh-designs-sec .sh-row').offsetHeight, more: !document.querySelector('.sh-designs-sec .sh-link').hidden }));
  await page.waitForSelector('.sh-designs-sec .sh-design', { timeout: 5000 });
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({ tpl: document.querySelector('.sh-tpl-sec').offsetTop, row: document.querySelector('.sh-designs-sec .sh-row').offsetHeight, shifts: window.__shifts.filter((s) => /sh-tpl-sec|mk-start|sh-designs/.test(s.s)) }));
  h.assert(before.more, 'See all shows from the start');
  h.assert.equal(after.row, before.row, 'placeholder row and real row are the same height');
  h.assert.equal(after.tpl, before.tpl, 'the templates did not move');
  h.assert.equal(after.shifts.length, 0, 'no layout shift from the designs: ' + JSON.stringify(after.shifts));
  /* Your designs view: the find row is there with the placeholders. */
  await page.click('.sh-side [data-view=designs]');
  const v0 = await page.evaluate(() => ({ find: !document.querySelector('.sh-find').hidden, top: document.querySelector('.sh-grid').offsetTop }));
  await page.waitForSelector('.sh-grid .sh-design', { timeout: 5000 });
  const v1 = await page.evaluate(() => document.querySelector('.sh-grid').offsetTop);
  h.assert(v0.find && v0.top === v1, 'the grid does not move when the cards arrive: ' + JSON.stringify(v0) + ' ' + v1);
  h.assert.noErrors(page);
};

cases['screen readers: lists are lists, a card reads its date, a slow open is announced'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 7 });
  await toDesigns(page);
  const r = await page.evaluate(() => {
    const g = document.querySelector('.sh-grid.sh-designs-row'), art = g.querySelector('.sh-design .sh-card-art');
    const d = document.getElementById(art.getAttribute('aria-describedby'));
    return { role: g.getAttribute('role'), items: g.querySelectorAll('[role=listitem]').length, desc: d && d.textContent };
  });
  h.assert(r.role === 'list' && r.items === 7, 'a list of seven: ' + JSON.stringify(r));
  h.assert(/ago|now|today|yesterday|min|hour|day/i.test(r.desc || ''), 'the date is read with the card: ' + r.desc);
  await page.evaluate(() => { const o = LE.project.open; LE.project.open = (id) => new Promise((x) => setTimeout(x, 500)).then(() => o(id)); });
  const name = await page.$eval('.sh-grid .sh-design b', (b) => b.textContent);
  await page.click('.sh-grid .sh-design .sh-card-art');
  await page.waitForFunction((n) => { const l = document.getElementById('le-designs-live'); return l && l.textContent === 'Opening ' + n + '…'; }, name, { timeout: 2000 });
  await page.waitForFunction(() => window.LEStudio.S.project, null, { timeout: 8000 });
  /* The panel too. */
  await h.openPanel(page, 'projects');
  const p = await page.evaluate(() => { const g = document.querySelector('#sx-panel-body .sx-proj-grid'); return { role: g.getAttribute('role'), items: g.querySelectorAll('[role=listitem]').length }; });
  h.assert(p.role === 'list' && p.items === 7, 'panel list: ' + JSON.stringify(p));
  h.assert.noErrors(page);
};

cases['deleting from the storage manager clears that design’s own photos before sizes are measured again'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LE && LE.project);
  const r = await page.evaluate(async () => {
    const P = LE.project;
    const c = document.createElement('canvas'); c.width = 200; c.height = 150; c.getContext('2d').fillRect(0, 0, 90, 90);
    const blob = await new Promise((x) => c.toBlob(x, 'image/png'));
    const a = await P.putAsset({ blob, name: 'mine.png', width: 200, height: 150 });
    await new Promise((res) => { const q = indexedDB.open('le-projects'); q.onsuccess = () => { const d = q.result, t = d.transaction('assets', 'readwrite'), s = t.objectStore('assets'); s.get(a.id).onsuccess = (e) => { const x = e.target.result; x.createdAt = Date.now() - 3600e3; s.put(x); }; t.oncomplete = () => { d.close(); res(); }; }; });
    const doc = P.create({ name: 'Only user' });
    doc.assets[a.id] = a;
    doc.pages[0].layers.push({ id: 'l1', type: 'image', src: a.id, x: 0, y: 0, w: 200, h: 150 });
    await P.save(doc, { created: true });
    await P.remove(doc.id, { gc: true });
    const left = await P.assets();
    return { gone: !left.some((x) => x.id === a.id) };
  });
  h.assert(r.gone, 'the photo is cleared when remove() resolves');
  h.assert.noErrors(page);
};

module.exports = cases;

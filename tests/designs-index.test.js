'use strict';
/* Light design lists (le-project.js, cards in the le-project-cards database): every list of saved designs reads only small cards (name, size,
   date, thumbnail); a whole design is read only when it is opened; version-1 stores get their cards once, without
   changing any design; rename, duplicate, delete and search work from the cards; the version history lists version
   cards and reads one version when it is previewed. Seeds are realistic (≈ 50 KB of JSON and a JPEG per design). */
const { seedV1, spyReads } = require('./lib/designs-seed');
const cases = {};

/* A fresh browser context with a version-1 store of o.n designs, then the studio home. */
async function seeded(browser, base, h, o, vp) {
  const page = await h.open(browser, base, '/404.html', vp || 'desktop');
  const seed = await seedV1(page, o);
  if (o.spy) {
    await page.context().addInitScript(spyReads);
    /* The storage limits check (le-pwa.js, a few seconds after load, at most every six hours) reads every version to
       measure it. It is marked as done so that it cannot land inside the reads a case counts. */
    await page.context().addInitScript(() => { try { localStorage.setItem('le-pwa', JSON.stringify({ enforcedAt: Date.now() })); } catch (e) {} });
  }
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE.project);
  return { page, seed };
}
/* Reads of whole designs or versions (getAllKeys only lists keys and is allowed). */
const heavy = (reads) => reads.filter((r) => (r[0] === 'projects' || r[0] === 'versions') && !/^getAllKeys/.test(r[1]));
const toDesigns = async (page) => {
  await page.click('.sh-side [data-view=designs]');
  await page.waitForSelector('.sh-grid.sh-designs-row .sh-design');
};

cases['a version-1 store of 60 designs: listed with thumbnails, cards built once, no design changed'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 60, versions: 12 });
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design', { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const list = await LE.project.list();
    const m = await LE.project.migrate();
    const raw = await new Promise((res) => {
      const q = indexedDB.open('le-projects');
      q.onsuccess = () => {
        const d = q.result, t = d.transaction(['projects'], 'readonly'), out = { version: d.version, stores: [...d.objectStoreNames].sort().join(',') };
        t.objectStore('projects').get('dseed0007').onsuccess = (e) => { const p = e.target.result; out.rec = { layers: p.doc.pages[0].layers.length, thumb: p.thumb instanceof Blob, name: p.name, bytes: p.bytes, json: JSON.stringify(p.doc).length }; };
        t.oncomplete = () => {
          d.close();
          const c = indexedDB.open('le-project-cards');
          c.onsuccess = () => {
            const cd = c.result, ct = cd.transaction(['cards', 'vcards'], 'readonly');
            ct.objectStore('cards').count().onsuccess = (e) => { out.cards = e.target.result; };
            ct.objectStore('vcards').count().onsuccess = (e) => { out.vcards = e.target.result; };
            ct.oncomplete = () => { cd.close(); res(out); };
          };
        };
      };
    });
    const vl = await LE.project.versionList('dseed0000');
    return {
      n: list.length, thumbs: list.filter((p) => p.thumb instanceof Blob && p.thumb.size > 1000).length, first: list[0].name, newest: list[0].id,
      keys: Object.keys(list[0]).sort().join(','), m, raw, versions: vl.length, vthumb: vl.every((v) => v.thumb instanceof Blob), vsize: vl[0].width + 'x' + vl[0].height, noDoc: vl.every((v) => !v.doc)
    };
  });
  h.assert.equal(r.n, 60, 'every design listed');
  h.assert.equal(r.thumbs, 60, 'each with its thumbnail');
  h.assert.equal(r.newest, 'dseed0059', 'newest first');
  h.assert(!/doc/.test(r.keys), 'a card has no design in it: ' + r.keys);
  h.assert.equal(r.raw.version, 1, 'the designs database keeps version 1 (older tabs can still open it)');
  h.assert.equal(r.raw.stores, 'assets,ledger,projects,versions', 'no store added to it');
  h.assert.equal(r.raw.cards, 60, 'one card per design');
  h.assert.equal(r.raw.vcards, 12, 'one card per version');
  h.assert(r.raw.rec.layers === 40 && r.raw.rec.thumb && r.raw.rec.bytes === r.raw.rec.json, 'the design record is untouched: ' + JSON.stringify(r.raw.rec));
  h.assert(r.versions === 12 && r.vthumb && r.noDoc && r.vsize === '1080x1350', 'version cards: ' + JSON.stringify(r));
  const shown = await page.$$eval('.sh-designs-sec .sh-design', (c) => c.length);
  h.assert.equal(shown, 6, 'the home row shows six');
  h.assert.noErrors(page);
};

cases['while new cards wait to be written, a rename, a save or a delete is not undone by them'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'desktop');
  await seedV1(page, { n: 40 });
  await page.goto(base + '/studio/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.LE && LE.project && LE.project.migrate);
  const r = await page.evaluate(async () => {
    const P = LE.project;
    const first = (await P.list()).length;
    await P.rename('dseed0003', 'Renamed early');
    const doc = await P.open('dseed0005'); doc.name = 'Saved early'; await P.save(doc);
    await P.remove('dseed0007');
    await P.migrate();
    const list = await P.list();
    const by = {}; list.forEach((x) => { by[x.id] = x; });
    return { first, n: list.length, renamed: by.dseed0003 && by.dseed0003.name, saved: by.dseed0005 && by.dseed0005.name, gone: !by.dseed0007, card: (await P.card('dseed0003')).name, deletedCard: await P.card('dseed0007') };
  });
  h.assert.equal(r.first, 40, 'all listed on the first visit');
  h.assert(r.n === 39 && r.renamed === 'Renamed early' && r.card === 'Renamed early' && r.saved === 'Saved early' && r.gone && r.deletedCard === null, JSON.stringify(r));
};

cases['lists read only the design cards; a design is read only when it is opened (60 designs)'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 60, spy: true });
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design', { timeout: 15000 });
  await page.evaluate(() => LE.project.migrate());
  await page.evaluate(() => { window.__idbReads = []; });
  await toDesigns(page);
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 60);
  await page.waitForTimeout(400);
  const a = await page.evaluate(() => ({
    reads: window.__idbReads.slice(), imgs: document.querySelectorAll('.sh-grid .sh-design img').length,
    boxes: [...document.querySelectorAll('.sh-grid .sh-card-art')].slice(0, 12).map((e) => e.offsetHeight), count: document.querySelector('.sh-find-n').textContent
  }));
  h.assert(!heavy(a.reads).length, 'the list read whole designs: ' + JSON.stringify(heavy(a.reads)));
  h.assert(a.reads.some((r) => r[0] === 'cards'), 'the list read the cards: ' + JSON.stringify(a.reads));
  h.assert(a.imgs > 0, 'thumbnails decode as they come near the view: ' + a.imgs);
  h.assert(a.boxes.every((x) => x === a.boxes[0] && x > 40), 'every card is the same fixed box: ' + a.boxes);
  h.assert.equal(a.count, '60 designs');
  /* Scrolling brings the rest in. */
  for (let i = 0; i < 60; i += 6) {
    await page.evaluate((k) => document.querySelectorAll('.sh-grid .sh-design')[k].scrollIntoView(), i);
    await page.waitForTimeout(60);
  }
  await page.evaluate(() => { const l = document.querySelectorAll('.sh-grid .sh-design'); l[l.length - 1].scrollIntoView(); });
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design img').length === 60, null, { timeout: 8000 });
  await page.evaluate(() => document.querySelector('.sh-grid .sh-design').scrollIntoView());
  /* Opening one design reads that design only. */
  await page.evaluate(() => { window.__idbReads = []; });
  const id = await page.$eval('.sh-grid .sh-design', (c) => c.getAttribute('data-id'));
  await page.click('.sh-grid .sh-design .sh-card-art');
  await page.waitForFunction(() => window.LEStudio.S.project, null, { timeout: 10000 });
  const b = await page.evaluate(() => ({ reads: window.__idbReads.slice(), id: LEStudio.S.project.id, layers: LEStudio.scene.layers().length }));
  const whole = heavy(b.reads);
  h.assert.equal(b.id, id, 'the clicked design opened');
  h.assert(b.layers === 40, 'with all its layers: ' + b.layers);
  h.assert(whole.length === 1 && whole[0][0] === 'projects' && whole[0][1] === 'get', 'opening read exactly one design: ' + JSON.stringify(whole));
  h.assert.noErrors(page);
};

cases['Your designs: find by name, rename in place, duplicate, delete; the home search finds a design'] = async ({ browser, base, h }) => {
  const names = ['Coffee menu spring', 'Wedding invite gold', 'Yoga class flyer', 'Team update', 'Market day', 'Brunch poster', 'Gala night', 'Concert story', 'Launch post', 'Weekly report', 'Party invite', 'Studio sale'];
  const { page } = await seeded(browser, base, h, { n: 12, versions: 3, names });
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design', { timeout: 15000 });
  /* the home search lists designs by name */
  await page.fill('.sh-search input', 'wedding');
  await page.waitForFunction(() => [...document.querySelectorAll('.sh-r b')].some((b) => b.textContent === 'Wedding invite gold'));
  const grp = await page.$$eval('.sh-group', (g) => g.map((x) => x.textContent));
  h.assert.equal(grp[0], 'Your designs', 'designs come first in the search');
  h.assert(await page.$('.sh-r .sh-r-art img'), 'with its thumbnail');
  await page.fill('.sh-search input', '');
  await toDesigns(page);
  const find = page.locator('.sh-find input');
  await find.fill('coffee');
  let vis = await page.$$eval('.sh-grid .sh-design:not([hidden]) b', (b) => b.map((x) => x.textContent));
  h.assert.equal(vis.join(','), 'Coffee menu spring', 'find by one word');
  await find.fill('invite');
  vis = await page.$$eval('.sh-grid .sh-design:not([hidden]) b', (b) => b.map((x) => x.textContent).sort());
  h.assert.equal(vis.join(','), 'Party invite,Wedding invite gold', 'two invites');
  h.assert.equal(await page.textContent('.sh-find-n'), '2 of 12');
  await find.fill('zzz');
  h.assert.equal(await page.textContent('.sh-find-n'), 'No designs match');
  h.assert.equal(await page.textContent('.sh-nomatch b'), 'No designs match “zzz”', 'says so where the cards were');
  await find.press('Escape');
  h.assert.equal(await page.$$eval('.sh-grid .sh-design:not([hidden])', (c) => c.length), 12, 'Esc shows all again');
  /* Rename in place: the same card element, its name changed, the design record renamed too. */
  const card = page.locator('.sh-grid .sh-design[data-id=dseed0000]');
  await card.hover();
  await card.locator('.sh-more').click();
  await page.click('#sx-pop [data-a=rename]');
  await page.fill('#sx-modal input', 'Coffee menu summer');
  await page.click('#sx-modal button[type=submit]');
  await page.waitForFunction(() => document.querySelector('.sh-design[data-id=dseed0000] b').textContent === 'Coffee menu summer');
  const rn = await page.evaluate(async () => ({ card: (await LE.project.card('dseed0000')).name, doc: (await LE.project.open('dseed0000')).name, art: document.querySelector('.sh-design[data-id=dseed0000] .sh-card-art').getAttribute('aria-label') }));
  h.assert(rn.card === 'Coffee menu summer' && rn.doc === 'Coffee menu summer' && rn.art === 'Open Coffee menu summer', 'renamed everywhere: ' + JSON.stringify(rn));
  await find.fill('summer');
  h.assert.equal(await page.$$eval('.sh-grid .sh-design:not([hidden])', (c) => c.length), 1, 'find uses the new name');
  await find.fill('');
  /* Duplicate */
  await card.hover();
  await card.locator('.sh-more').click();
  await page.click('#sx-pop [data-a=dup]');
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 13);
  h.assert(await page.$('.sh-grid .sh-design b:text-is("Coffee menu summer copy")'), 'the copy is listed');
  /* Delete: the card goes, the design, its card and its versions too. */
  const del = page.locator('.sh-grid .sh-design[data-id=dseed0000]');
  await del.hover();
  await del.locator('.sh-more').click();
  await page.click('#sx-pop [data-a=del]');
  await page.click('#sx-modal [data-y]');
  await page.waitForFunction(() => !document.querySelector('.sh-design[data-id=dseed0000]'));
  const gone = await page.evaluate(async () => {
    const left = await LE.project.list();
    const look = (name, fn) => new Promise((res) => {
      const q = indexedDB.open(name);
      q.onsuccess = () => { const d = q.result, out = {}; const t = fn(d, out); t.oncomplete = () => { d.close(); res(out); }; };
    });
    const a = await look('le-projects', (d, out) => {
      const t = d.transaction(['projects', 'versions'], 'readonly');
      t.objectStore('projects').get('dseed0000').onsuccess = (e) => { out.p = !!e.target.result; };
      t.objectStore('versions').index('projectId').count('dseed0000').onsuccess = (e) => { out.v = e.target.result; };
      return t;
    });
    const b = await look('le-project-cards', (d, out) => {
      const t = d.transaction(['cards', 'vcards'], 'readonly');
      t.objectStore('cards').get('dseed0000').onsuccess = (e) => { out.c = !!e.target.result; };
      t.objectStore('vcards').index('projectId').count('dseed0000').onsuccess = (e) => { out.vc = e.target.result; };
      return t;
    });
    const raw = Object.assign(a, b);
    return { n: left.length, raw, count: document.querySelector('.sh-find-n').textContent };
  });
  h.assert.equal(gone.n, 12, 'one design fewer');
  h.assert(!gone.raw.p && !gone.raw.c && gone.raw.v === 0 && gone.raw.vc === 0, 'design, card and versions deleted: ' + JSON.stringify(gone.raw));
  h.assert.equal(gone.count, '12 designs', 'the count follows');
  h.assert.noErrors(page);
};

cases['version history lists version cards; previewing reads that one version'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 3, versions: 15, spy: true });
  await page.evaluate(() => LEStudio.openProject('dseed0000'));
  await page.waitForFunction(() => window.LEStudio.S.project && LEStudio.S.project.id === 'dseed0000');
  await page.evaluate(() => LE.project.migrate());
  await page.evaluate(() => { window.__idbReads = []; });
  await h.openPanel(page, 'history');
  await page.waitForFunction(() => document.querySelectorAll('.sx-version').length === 15, null, { timeout: 8000 });
  const a = await page.evaluate(() => ({ reads: window.__idbReads.slice(), small: [...document.querySelectorAll('.sx-version small')].map((s) => s.textContent) }));
  h.assert(!heavy(a.reads).length, 'the history list read whole versions: ' + JSON.stringify(heavy(a.reads)));
  h.assert(a.small.every((s) => /1080×1350/.test(s)), 'each shows its size: ' + a.small[0]);
  await page.evaluate(() => { window.__idbReads = []; });
  await page.locator('.sx-version').nth(2).click();
  await page.waitForFunction(() => window.LEStudio.S.preview && LEStudio.S.preview.type === 'version', null, { timeout: 8000 });
  const b = await page.evaluate(() => window.__idbReads.slice());
  const whole = heavy(b);
  h.assert(whole.length === 1 && whole[0][0] === 'versions' && whole[0][1] === 'get', 'preview read one version: ' + JSON.stringify(whole));
  h.assert.noErrors(page);
};

cases['opening a design: the card answers at once, a bar shows past 150 ms'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 8 });
  await toDesigns(page);
  await page.evaluate(() => {
    const open = LE.project.open;
    LE.project.open = (id) => new Promise((r) => setTimeout(r, 600)).then(() => open(id));
  });
  await page.click('.sh-grid .sh-design .sh-card-art');
  const at0 = await page.evaluate(() => { const c = document.querySelector('.sh-grid .sh-design'); return { opening: c.classList.contains('is-opening'), slow: c.classList.contains('is-slow'), busy: c.getAttribute('aria-busy') }; });
  h.assert(at0.opening && !at0.slow && at0.busy === 'true', 'answers on the tap: ' + JSON.stringify(at0));
  await page.waitForFunction(() => document.querySelector('.sh-grid .sh-design.is-slow'), null, { timeout: 1000 });
  /* A second tap while it opens does nothing. */
  await page.evaluate(() => document.querySelector('.sh-grid .sh-design .sh-card-art').click());
  await page.waitForFunction(() => window.LEStudio.S.project, null, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => LEStudio.S.project.id), 'dseed0007');
  h.assert.noErrors(page);
};

cases['saving keeps the card in step (name, size, thumbnail); storage sizes come from the cards'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const r = await page.evaluate(async () => {
    LEStudio.newDesign(1200, 628, 'Link preview');
    LEStudio.addText({ text: 'Hello', size: 90, color: '#111111' });
    await LEStudio.saveNow();
    const id = LEStudio.S.project.id;
    const c1 = await LE.project.card(id);
    LEStudio.S.project.name = 'Link preview v2';
    await LEStudio.saveNow();
    const c2 = await LE.project.card(id);
    const u = await LE.project.usage();
    await LEStudio.checkpoint('First');
    const vl = await LE.project.versionList(id);
    return { c1: { w: c1.width, h: c1.height, thumb: c1.thumb instanceof Blob, name: c1.name, pages: c1.pages }, name2: c2.name, thumb2: c2.thumb instanceof Blob, used: u.projects > 0 && u.counts.projects === 1, vl: vl.map((v) => v.label + ':' + (v.thumb instanceof Blob)) };
  });
  h.assert(r.c1.w === 1200 && r.c1.h === 628 && r.c1.thumb && r.c1.name === 'Link preview' && r.c1.pages === 1, 'card after save: ' + JSON.stringify(r.c1));
  h.assert(r.name2 === 'Link preview v2' && r.thumb2, 'card follows the next save');
  h.assert(r.used, 'storage sizes from the cards');
  h.assert(r.vl.includes('First:true'), 'a named version has a card with a thumbnail: ' + r.vl);
  h.assert.noErrors(page);
};

cases['phone: Your designs has no sideways scroll, two columns, a 48 px find field'] = async ({ browser, base, h }) => {
  const { page } = await seeded(browser, base, h, { n: 20 }, 'phone');
  await toDesigns(page);
  await page.waitForFunction(() => document.querySelectorAll('.sh-grid .sh-design').length === 20);
  const r = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.sh-grid .sh-design')];
    return { box: document.querySelector('.sh-find-box').offsetHeight, x0: cards[0].offsetLeft, x1: cards[1].offsetLeft, x2: cards[2].offsetLeft, y0: cards[0].offsetTop, y2: cards[2].offsetTop, more: document.querySelector('.sh-grid .sh-more').offsetWidth };
  });
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.equal(r.box, 48, 'find field height');
  h.assert(r.x0 !== r.x1 && r.x2 === r.x0 && r.y2 > r.y0, 'two columns: ' + JSON.stringify(r));
  h.assert(r.more >= 44, 'card menu is a 44 px target: ' + r.more);
  h.assert.noErrors(page);
};

module.exports = cases;

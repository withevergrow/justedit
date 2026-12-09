'use strict';
/* Template gallery (Design → Templates): opens first, filters by size and category, applies a template as one undo step,
   offers a blank page per size, and every template in assets/data/templates/gallery/ passes the open-format reader
   (LE.design.parse → LE.project.validate) without errors. */
const fs = require('fs');
const path = require('path');

const GALLERY = path.join(__dirname, '..', 'assets', 'data', 'templates', 'gallery');
const cases = {};

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  return page;
}
/* The gallery draws a batch of cards at a time (le-studio-templates.js pager): scroll its list to the end until all are drawn. */
async function loadAll(page, view) {
  view = view || 'panel';
  for (let i = 0; i < 80; i++) {
    const p = await page.evaluate((v) => window.LE.templates.paging()[v], view);
    if (!p || p.done) return p;
    await page.evaluate((v) => { const s = v === 'full' ? document.querySelector('.tpgx-body') : document.getElementById('sx-panel-body'); s.scrollTop = s.scrollHeight; }, view);
    await page.waitForTimeout(100);
  }
  throw new Error('the ' + view + ' list never finished drawing');
}
const cardIds = (page, scope) => page.evaluate((s) => [...document.querySelectorAll(s + ' .tpg-card')].map((c) => c.getAttribute('data-tpl')), scope);

cases['index and files: 120+ templates, 10+ signature, every size and file present'] = async ({ h }) => {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  h.assert(ix.templates.length >= 120, 'at least 120 templates: ' + ix.templates.length);
  h.assert(ix.templates.filter((t) => t.ultra).length >= 10, 'at least 10 signature templates');
  const sizes = new Set(ix.sizes.map((s) => s.id));
  ['ig-post', 'ig-portrait', 'story', 'fb-post', 'fb-cover', 'yt-thumb', 'li-post', 'li-banner', 'x-post', 'x-header', 'pin', 'slide', 'a4', 'letter', 'a5', 'card', 'postcard', 'invite', 'logo', 'email-header', 'web-og', 'web-mrec', 'web-leader', 'menu', 'certificate']
    .forEach((s) => { h.assert(sizes.has(s), 'size ' + s); h.assert(ix.templates.some((t) => t.size === s), 'templates for ' + s); });
  const ids = new Set();
  ix.templates.forEach((t) => {
    h.assert(!ids.has(t.id), 'unique id ' + t.id); ids.add(t.id);
    const f = path.join(GALLERY, 't', t.id + '.json');
    h.assert(fs.existsSync(f), 'design file for ' + t.id);
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    h.assert(d.format === 'localeditor-design' && d.version === 1, 'format of ' + t.id);
    h.assert(!/<script|javascript:/i.test(JSON.stringify(d)), 'no script in ' + t.id);
    d.pages[0].layers.filter((l) => l.type === 'image').forEach((l) => h.assert(/^stock:[a-z-]+(#\d+)?$/.test(l.src || ''), 'photos are library references in ' + t.id));
  });
};

cases['Design opens on the template gallery first, with sizes, categories and search'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
  h.assert.equal((await page.textContent('#sx-panel-body .pk-seg [aria-selected="true"]')).trim(), 'Templates', 'first tab');
  h.assert(await page.locator('#sx-panel-body .tpg-sig .tpg-card').count() >= 4, 'signature shelf');
  h.assert(await page.locator('#sx-panel-body .tpg-sig .pk-more').count() === 1, 'with an "All N" link');
  await loadAll(page);
  h.assert(await page.locator('#sx-panel-body .tpg-sec[data-size]').count() >= 20, 'a section per size');
  h.assert(await page.locator('#sx-panel-body .tpg-sec .pk-more:not(.tpg-use)').count() >= 5, 'long groups show "All N", not a wall of cards');
  h.assert(await page.locator('#sx-panel-body [data-le-help="tpl-card"]').count() > 20, 'help ids on cards');
  await page.click('#sx-panel-body .tpg-size');
  await page.locator('#sx-panel-body .pk-page .pk-row-main', { hasText: 'Story / Reel' }).first().click();
  await page.waitForFunction(() => document.querySelector('#sx-panel-body .tpg-blank'));
  const sizes = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => c.getAttribute('data-tpl')));
  const ix = await page.evaluate(() => LE.templates.index());
  h.assert(sizes.length > 5 && sizes.every((id) => ix.templates.find((t) => t.id === id).size === 'story'), 'only stories');
  await page.click('#sx-panel-body .tpg-chip:has-text("Wedding")');
  await page.waitForTimeout(300);
  const wed = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => c.getAttribute('data-tpl')));
  h.assert(wed.length >= 1 && wed.every((id) => { const t = ix.templates.find((x) => x.id === id); return t.size === 'story' && t.cats.indexOf('wedding') >= 0; }), 'story + wedding');
  await page.evaluate(() => LE.templates.filter({ size: 'all', cat: 'all', q: '' }));
  await page.fill('#sx-panel-body .tpg-search input', 'menu');
  await page.waitForTimeout(500);
  h.assert(await page.locator('#sx-panel-body .tpg-card').count() >= 4, 'search finds menus');
  h.assert(await page.isVisible('#sx-panel-body .pk-seg [role=tab]:has-text("Layouts")'), 'the older layouts stay reachable');
  h.assert.noErrors(page, [/404/]);
};

cases['Layered designs have thirteen previews and open with independent canvas layers'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Blank'));
  await h.openPanel(page, 'design');
  await page.getByRole('button', { name: 'Layered designs', exact: true }).click();
  await loadAll(page);
  const ids = await cardIds(page, '#sx-panel-body');
  h.assert.equal(ids.length, 13);
  for (const id of ids) h.assert(fs.existsSync(path.join(GALLERY, 'previews', id + '.webp')), id + ' has a preview');
  const contents = await page.evaluate(async (ids) => {
    const out = [];
    for (const id of ids) {
      const result = await LE.templates.parse(id);
      const layers = result.ok ? result.project.pages[0].layers : [];
      const images = layers.filter((l) => l.type === 'image');
      out.push({ id, errors: result.errors, text: layers.filter((l) => l.type === 'text').length,
        artwork: layers.filter((l) => l.type === 'svg' || l.type === 'shape').length,
        imagesReady: images.every((l) => !!l.slot && !!result.assets[l.src]) });
    }
    return out;
  }, ids);
  for (const p of contents) h.assert(!p.errors.length && p.text >= 2 && p.artwork >= 2 && p.imagesReady, JSON.stringify(p));
  await page.locator('#sx-panel-body .tpg-card[data-tpl="layered-december-film"]').click();
  await page.waitForFunction(() => LEStudio.scene.toJSON().layers.some((l) => l.id === 'message'));
  const saved = await page.evaluate(() => {
    const sc = LEStudio.scene;
    const before = sc.toJSON().layers;
    const letter = before.find((l) => l.id === 'message');
    const photo = before.find((l) => l.id === 'instant-photo');
    sc.update(letter.id, { text: 'A different holiday greeting' });
    sc.update(photo.id, { x: photo.x + 16 });
    const after = sc.toJSON().layers;
    return { text: after.find((l) => l.id === letter.id).text, shift: after.find((l) => l.id === photo.id).x - photo.x,
      frame: after.some((l) => l.id === 'instant-frame' && l.type === 'shape'), paper: after.some((l) => l.id === 'letter' && l.type === 'svg') };
  });
  h.assert(saved.text === 'A different holiday greeting' && saved.shift === 16 && saved.frame && saved.paper, JSON.stringify(saved));
  h.assert.noErrors(page, [/404/]);
};

cases['a template on a blank page applies as one undo step, at its own size'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Blank'));
  await h.need(page, ['templates']);
  const r = await page.evaluate(() => LE.templates.apply('igp-skin-gallery'));
  h.assert.equal(r, 'replace', 'a blank page is filled');
  const d = await h.doc(page);
  h.assert.equal(d.width + 'x' + d.height, '1080x1350', 'template size');
  h.assert(d.layers.some((l) => l.type === 'image' && l.src) && d.layers.some((l) => l.type === 'text'), 'photo and text layers');
  h.assert(d.layers.every((l) => !String(l.src || '').startsWith('stock:')), 'photos resolved to device assets');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const back = await h.doc(page);
  h.assert.equal(back.layers.length + ':' + back.width + 'x' + back.height, '0:1080x1080', 'one undo restores the blank page');
  h.assert.noErrors(page, [/404/]);
};

cases['with content: choose a new page; a blank size starts a new design'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => { window.LEStudio.newDesign(1080, 1080, 'Mine'); window.LEStudio.addText({ text: 'Keep me' }); });
  await h.openPanel(page, 'design');
  await h.settle(page);   /* the first selection loads its modules, which redraw the panel */
  await page.waitForSelector('#sx-panel-body .tpg-search input', { timeout: 20000 });
  await page.fill('#sx-panel-body .tpg-search input', 'quote forest');
  await page.waitForSelector('#sx-panel-body .tpg-card[data-tpl="ig-quote-forest"]', { timeout: 20000 });
  await page.click('#sx-panel-body .tpg-card[data-tpl="ig-quote-forest"]');
  await page.waitForSelector('.tpg-ask [data-m="page"]');
  await page.click('.tpg-ask [data-m="page"]');
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 2, null, { timeout: 15000 });
  const p = await page.evaluate(() => { const c = window.LEStudio; c.syncProject(); return c.S.project.pages.map((x) => x.layers.map((l) => l.text || l.type).join('|')); });
  h.assert(/Keep me/.test(p[0]) && /Design is not just/.test(p[1]), 'first page kept, template on the second: ' + JSON.stringify(p));
  const first = await page.evaluate(() => window.LEStudio.S.project.id);
  await page.evaluate(() => { LE.templates.filter({ q: '' }); window.LEStudio.openPanel('design', { tab: 'gallery' }); });
  await page.waitForSelector('#sx-panel-body .tpg-card');
  await page.waitForTimeout(300);
  await loadAll(page);   /* the size sections (with their Blank button) come after the shelves, in a later batch */
  await page.waitForSelector('#sx-panel-body .tpg-sec[data-size="story"] .tpg-use', { state: 'attached' });
  await page.evaluate(() => document.querySelector('#sx-panel-body .tpg-sec[data-size="story"] .tpg-use').click());
  await page.waitForFunction((id) => window.LEStudio.S.project.id !== id, first);
  const d = await h.doc(page);
  h.assert.equal(d.width + 'x' + d.height + ':' + d.layers.length, '1080x1920:0', 'blank story');
  h.assert.noErrors(page, [/404/]);
};

cases['every template passes the open-format reader and sanitiser'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.need(page, ['templates', 'design']);
  const bad = await page.evaluate(async () => {
    const ix = await LE.templates.index();
    const out = [];
    for (const t of ix.templates) {
      const d = await LE.templates.load(t.id);
      d.pages.forEach((pg) => pg.layers.forEach((l) => { if (l.type === 'image') delete l.src; }));   /* shape and safety, not photo downloads */
      const r = await LE.design.parse(d, {});
      if (!r.ok) out.push(t.id + ': ' + JSON.stringify(r.errors.slice(0, 2)));
      else {
        const pg = r.project.pages[0];
        if (pg.width !== t.w || pg.height !== t.h) out.push(t.id + ': size');
        if (!pg.layers.length) out.push(t.id + ': empty');
      }
    }
    return out;
  });
  h.assert(!bad.length, 'templates refused: ' + bad.slice(0, 5).join(' | '));
};

cases['every template photo exists in the library and matches the template (keyword guard)'] = async ({ h }) => {
  const r = require('./lib/template-photos').check();
  h.assert(r.refs >= 100, 'photo references found: ' + r.refs);
  h.assert(!r.problems.length, r.problems.length + ' photo problem(s): ' + r.problems.slice(0, 4).join(' | '));
};

cases['seasonal collections: 18+ each for Christmas, weddings and parties, with showpieces'] = async ({ h }) => {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  const of = (re) => ix.templates.filter((t) => re.test(t.id));
  const xmas = of(/^xmas-/), wed = of(/^wed-/), party = of(/^party-/);
  h.assert(xmas.length >= 18 && wed.length >= 18 && party.length >= 18, 'counts ' + [xmas.length, wed.length, party.length]);
  h.assert(xmas.filter((t) => t.ultra).length >= 5 && wed.filter((t) => t.ultra).length >= 6, 'showpieces');
  h.assert(xmas.every((t) => t.cats.indexOf('christmas') >= 0), 'christmas category');
  h.assert(party.every((t) => t.cats.indexOf('party') >= 0), 'party category');
  h.assert(wed.every((t) => t.cats.indexOf('wedding') >= 0), 'wedding category');
  h.assert(ix.seasons.some((s) => s.id === 'christmas' && s.cat === 'christmas'), 'christmas season');
  ['gift-tag', 'rsvp', 'invite-land', 'a3'].forEach((s) => h.assert(ix.templates.some((t) => t.size === s), 'templates for ' + s));
};

cases['the seasonal shelf shows in season (mocked date) and not out of it; new category chips filter'] = async ({ browser, base, h }) => {
  for (const [day, want] of [['2026-12-10T12:00:00', true], ['2027-01-03T12:00:00', true], ['2027-07-01T12:00:00', false]]) {
    const ctxPage = await h.open(browser, base, '/404.html', 'desktop');
    await ctxPage.context().addInitScript((d) => { window.LE_TEMPLATES_NOW = d; }, day);
    await ctxPage.goto(base + '/studio/', { waitUntil: 'networkidle' });
    await ctxPage.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await ctxPage.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Season'));
    await h.openPanel(ctxPage, 'design');
    await ctxPage.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
    const has = await ctxPage.locator('#sx-panel-body .tpg-season').count();
    h.assert.equal(has > 0, want, 'seasonal shelf on ' + day);
    h.assert(await ctxPage.locator('#sx-panel-body .tpg-invites .tpg-card').count() >= 4, 'invitations shelf');
    if (want) {
      const ids = await ctxPage.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-season .tpg-card')].map((c) => c.getAttribute('data-tpl')));
      h.assert(ids.length >= 6 && ids.some((id) => /^xmas-/.test(id)), 'christmas designs on the shelf');
      /* For you, (New while a publish has new templates), Featured, Signature, then the season */
      const first = await ctxPage.evaluate(() => { const t = [...[...document.querySelectorAll('#sx-panel-body .tpg-chips')][0].querySelectorAll('.tpg-chip')].map((c) => c.textContent); return t[t.indexOf('Signature') + 1]; });
      h.assert.equal(first, 'Christmas', 'in season the Christmas chip leads');
    }
    for (const [label, re] of [['Christmas', /christmas/], ['Party', /party/], ['Wedding', /wedding/]]) {
      const hit = await ctxPage.evaluate((l) => { const b = [...document.querySelectorAll('#sx-panel-body .tpg-chips')][0]; const c = [...b.querySelectorAll('.tpg-chip')].find((x) => x.textContent === l); if (c) c.click(); return !!c; }, label);
      h.assert(hit, 'chip ' + label);
      await ctxPage.waitForTimeout(300);
      const cats = await ctxPage.evaluate(async () => { const ix = await LE.templates.index(); return [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => ix.templates.find((t) => t.id === c.getAttribute('data-tpl')).cats.join(',')); });
      h.assert(cats.length >= 10 && cats.every((c) => re.test(c)), label + ' filter: ' + cats.length);
      await ctxPage.evaluate(() => LE.templates.filter({ cat: 'all' }));
      await ctxPage.waitForTimeout(500);
    }
    h.assert.noErrors(ctxPage, [/404/]);
    await ctxPage.context().close();
  }
};

cases['the Wedding category filters by tradition: 2+ templates for each of the 15, chips narrow the grid'] = async ({ browser, base, h }) => {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  h.assert.equal((ix.traditions || []).length, 15);
  ix.traditions.forEach((tr) => {
    const n = ix.templates.filter((t) => t.trad === tr.id);
    h.assert(n.length >= 2 && n.every((t) => t.cats.indexOf('wedding') >= 0), tr.id + ': ' + n.length);
  });
  h.assert(ix.templates.some((t) => t.id === 'party-rsvp-whatsapp'), 'party RSVP card');
  /* RSVP cards carry an editable code layer (Edit QR) with a reply link. */
  const card = JSON.parse(fs.readFileSync(path.join(GALLERY, 't', 'wed-trad-greek-rsvp.json'), 'utf8'));
  const q = card.pages[0].layers.find((l) => l.qr);
  h.assert(q && /^https:\/\/wa\.me\/306900000000\?text=RSVP%3A%20Eleni%20%26%20Nikos/.test(q.qr.text), 'qr layer ' + (q && q.qr.text));
  const page = await studio(browser, base, h, 'phone');
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Trad'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
  await page.evaluate(() => LE.templates.filter({ cat: 'wedding' }));
  await page.waitForSelector('#sx-panel-body .tpg-trads .tpg-chip', { timeout: 10000 });
  const chips = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-trads .tpg-chip')].map((c) => c.firstChild.textContent));
  h.assert(chips[0] === 'All traditions' && chips.length === 16 && chips.indexOf('Sikh') > 0 && chips.indexOf('Jewish') > 0, chips.join());
  await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-trads .tpg-chip')].find((c) => c.firstChild.textContent === 'Muslim').click());
  await page.waitForTimeout(400);
  const shown = await page.evaluate(async () => { const ix = await LE.templates.index(); return [...document.querySelectorAll('#sx-panel-body .tpg-card')].map((c) => ix.templates.find((t) => t.id === c.getAttribute('data-tpl')).trad); });
  h.assert(shown.length >= 2 && shown.every((t) => t === 'muslim'), 'muslim only: ' + shown.join());
  h.assert(await page.locator('#sx-panel-body .tpg-trads [data-le-help="tpl-tradition"]').count() === 16, 'help on every chip');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page, [/404/]);
};

cases['gallery fits a 390 px phone without sideways scroll'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Phone'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page, [/404/]);
};

/* Filter chips carry no "i" (it sat on the size chip's ×). Their explanation opens on right-click, a long press,
   Shift+F10 or the menu key, in a small popover with "Learn more"; the help ids stay on the chips for help search. */
async function chipPanel(browser, base, h, vp) {
  const page = await studio(browser, base, h, vp);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-chiprow .tpg-chip', { timeout: 20000 });
  await page.waitForFunction(() => window.LE.panelux && window.LE.pk);
  await page.evaluate(() => window.LE.panelux.ready());
  await page.waitForFunction(() => document.querySelector('#sx-panel-body .tpg-size.le-help-chip') && document.querySelector('#sx-panel-body .tpg-chip.le-help-chip'));
  return page;
}
const infoPop = (page) => page.evaluate(() => { const p = document.querySelector('.pk-pop.le-help-info-pop'); return p ? { title: (p.querySelector('.pk-pop-h') || {}).textContent, text: (p.querySelector('.le-help-info-tx') || {}).textContent, id: p.querySelector('[data-help-id]').getAttribute('data-help-id'), focus: document.activeElement && document.activeElement.className } : null; });

cases['chips: no "i" on any chip; the size chip keeps its ×; help ids stay'] = async ({ browser, base, h }) => {
  const page = await chipPanel(browser, base, h);
  await page.hover('#sx-panel-body .tpg-size');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const chips = [...document.querySelectorAll('.pk-chip[data-le-help], .sx-chip[data-le-help], .ps-chip[data-le-help], .tpg-chip[data-le-help]')];
    const vis = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).opacity !== '0';
    return {
      chips: chips.length,
      withI: chips.filter((c) => [...c.querySelectorAll('.le-help-i')].some(vis)).length,
      marked: chips.filter((c) => c.classList.contains('le-help-chip')).length,
      ids: chips.map((c) => c.getAttribute('data-le-help')).filter(Boolean).length,
      x: !!document.querySelector('#sx-panel-body .tpg-size .tpg-size-x')
    };
  });
  h.assert(r.chips >= 5, 'chips found: ' + r.chips);
  h.assert.equal(r.withI, 0, 'no visible "i" inside a chip');
  h.assert.equal(r.marked, r.chips, 'every help chip opens its explanation on right-click');
  h.assert.equal(r.ids, r.chips, 'help ids kept');
  h.assert(r.x, 'size chip glyph still drawn');
  h.assert.noErrors(page, [/404/]);
};

cases['chips: right-click shows the explanation, does not filter; Learn more opens the full dialog'] = async ({ browser, base, h }) => {
  const page = await chipPanel(browser, base, h);
  const chip = '#sx-panel-body .tpg-chip:not([aria-pressed="true"])';
  const id = await page.getAttribute(chip, 'data-id');
  await page.click(chip, { button: 'right' });
  await page.waitForSelector('.pk-pop.le-help-info-pop.is-on');
  const p = await infoPop(page);
  h.assert.equal(p.id, 'tpl-cat', 'the category chip explanation');
  h.assert(p.title && p.text && p.text.length > 10, 'title and one line: ' + JSON.stringify(p));
  h.assert.equal(await page.getAttribute('#sx-panel-body .tpg-chip[data-id="' + id + '"]', 'aria-pressed'), 'false', 'a right-click does not change the filter');
  /* Stays inside the window. */
  const box = await page.$eval('.pk-pop.le-help-info-pop', (n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
  h.assert(box, 'popover inside the window');
  await page.click('.le-help-info-more');
  await page.waitForSelector('.le-help-modal[data-help-id="tpl-cat"]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.le-help-modal'));
  /* The size chip (with its ×) too, and the chip is not left marked as a menu button. */
  await page.click('#sx-panel-body .tpg-size', { button: 'right' });
  await page.waitForSelector('.pk-pop.le-help-info-pop.is-on');
  h.assert.equal((await infoPop(page)).id, 'tpl-size', 'size chip explanation');
  await page.mouse.click(5, 5);
  await page.waitForFunction(() => !document.querySelector('.pk-pop.le-help-info-pop'));
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-body .tpg-size').hasAttribute('aria-expanded')), false, 'no stray aria-expanded');
  h.assert.noErrors(page, [/404/]);
};

cases['chips: keyboard Shift+F10 and the menu key open it, Escape returns to the chip'] = async ({ browser, base, h }) => {
  const page = await chipPanel(browser, base, h);
  const sel = '#sx-panel-body .tpg-chip:not([aria-pressed="true"])';
  await page.focus(sel);
  const id = await page.evaluate(() => document.activeElement.getAttribute('data-id'));
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('.pk-pop.le-help-info-pop.is-on');
  h.assert(/le-help-info-more/.test((await infoPop(page)).focus || ''), 'focus moves to Learn more');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.pk-pop.le-help-info-pop'));
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-id')), id, 'focus back on the chip');
  await page.keyboard.press('ContextMenu');
  await page.waitForSelector('.pk-pop.le-help-info-pop.is-on');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.le-help-modal[data-help-id="tpl-cat"]');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.getAttribute('#sx-panel-body .tpg-chip[data-id="' + id + '"]', 'aria-pressed'), 'false', 'keys do not change the filter');
};

cases['chips (phone): a long press shows the explanation and is not a tap; a tap still filters'] = async ({ browser, base, h }) => {
  const page = await chipPanel(browser, base, h, 'phone');
  const sel = '#sx-panel-body .tpg-chip:not([aria-pressed="true"])';
  const id = await page.getAttribute(sel, 'data-id');
  await page.evaluate((s) => {
    const c = document.querySelector(s), r = c.getBoundingClientRect();
    const o = { pointerType: 'touch', bubbles: true, cancelable: true, clientX: r.left + 10, clientY: r.top + r.height / 2, isPrimary: true, pointerId: 7 };
    c.dispatchEvent(new PointerEvent('pointerdown', o));
    return new Promise((res) => setTimeout(() => { c.dispatchEvent(new PointerEvent('pointerup', o)); c.click(); res(); }, 650));
  }, sel);
  await page.waitForSelector('.pk-pop.le-help-info-pop.is-on');
  h.assert.equal((await infoPop(page)).id, 'tpl-cat', 'explanation shown');
  h.assert.equal(await page.getAttribute('#sx-panel-body .tpg-chip[data-id="' + id + '"]', 'aria-pressed'), 'false', 'the lift after a long press is not a tap');
  const row = await page.$eval('.le-help-info-more', (b) => b.offsetHeight);
  h.assert(row >= 44, 'Learn more is a 44 px row on touch: ' + row);
  await page.evaluate(() => window.LE.pk.closePopover());
  await page.waitForTimeout(200);
  await page.tap('#sx-panel-body .tpg-chip[data-id="' + id + '"]');
  await page.waitForFunction((i) => { const c = document.querySelector('#sx-panel-body .tpg-chip[data-id="' + i + '"]'); return c && c.getAttribute('aria-pressed') === 'true'; }, id, { timeout: 8000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

/* Paging: the gallery draws one batch of cards on open and the next as the list nears its end; filters start over. */
cases['panel: only the first batch on open, more as it scrolls; chips and search re-page; a redraw keeps the place'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Paging'));
  await h.need(page, ['templates']);
  await page.evaluate(() => window.LE.templates.index());
  const previews = new Set();
  page.on('request', (r) => { if (/\/gallery\/previews\//.test(r.url())) previews.add(r.url()); });
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-card', { timeout: 20000 });
  await page.waitForTimeout(800);
  const first = await page.evaluate(() => window.LE.templates.paging());
  const n0 = (await cardIds(page, '#sx-panel-body')).length;
  h.assert(first.batch.panel >= 24 && first.batch.panel <= 36, 'batch size ' + first.batch.panel);
  h.assert(n0 >= first.batch.panel && n0 <= first.batch.panel + 8 && n0 < first.panel.total, 'one batch on open: ' + n0 + ' of ' + first.panel.total);
  h.assert(previews.size <= n0, 'no more pictures than cards: ' + previews.size);
  h.assert(await page.locator('#sx-panel-body .tpg-more').count() === 1, 'a placeholder row marks the end');
  /* skeletons hold each picture's shape (aspect-ratio), and the picture loads lazily */
  const art = await page.evaluate(() => { const c = document.querySelector('#sx-panel-body .tpg-card'), i = c.querySelector('img'); return { ar: getComputedStyle(c.querySelector('.tpg-art')).aspectRatio, lazy: i.loading, dec: i.decoding, label: c.getAttribute('aria-label') }; });
  h.assert(art.ar && art.ar !== 'auto' && art.lazy === 'lazy' && art.dec === 'async' && /\d+ by \d+/.test(art.label), JSON.stringify(art));
  await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = b.scrollHeight; });
  await page.waitForFunction((n) => document.querySelectorAll('#sx-panel-body .tpg-card').length > n, n0, { timeout: 5000 });
  const all = await loadAll(page);
  h.assert.equal((await cardIds(page, '#sx-panel-body')).length, all.total, 'every card drawn by the end');
  h.assert.equal(await page.locator('#sx-panel-body .tpg-more').count(), 0, 'the placeholder row leaves at the end');
  /* The panel redrawn under the same filters (a module that loaded) keeps its cards and its place. */
  await page.evaluate(() => { const b = document.getElementById('sx-panel-body'); b.scrollTop = Math.round(b.scrollHeight * 0.6); b.dispatchEvent(new Event('scroll')); });
  await page.waitForTimeout(150);
  const before = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await page.waitForFunction((n) => document.querySelectorAll('#sx-panel-body .tpg-card').length >= n, all.total, { timeout: 5000 });
  const after = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  h.assert(Math.abs(after - before) < 40, 'same place after a redraw: ' + before + ' → ' + after);
  /* A chip starts over with one batch, of that category only */
  await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tpg-chip')].find((c) => c.textContent === 'Wedding').click());
  await page.waitForFunction(() => { const c = document.querySelector('#sx-panel-body .tpg-chip[aria-pressed="true"]'); return c && c.textContent === 'Wedding'; });
  const wed = await page.evaluate(() => window.LE.templates.paging().panel);
  h.assert(wed.shown <= wed.total && wed.shown <= first.batch.panel + 8, 'wedding starts at one batch: ' + JSON.stringify(wed));
  h.assert.equal(await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop), 0, 'back at the top');
  const ix = await page.evaluate(() => LE.templates.index());
  const wedIds = await cardIds(page, '#sx-panel-body');
  h.assert(wedIds.length && wedIds.every((id) => ix.templates.find((t) => t.id === id).cats.includes('wedding')), 'only weddings');
  /* "New": its own list from the top (or the empty state with no pager left behind when nothing is new) */
  await page.evaluate(() => LE.templates.filter({ cat: 'new' }));
  await page.waitForFunction(() => { const c = document.querySelector('#sx-panel-body .tpg-chip[aria-pressed="true"], #sx-panel-body .tpg-empty'); return !!c; });
  await page.waitForTimeout(300);
  const nw = await page.evaluate(() => ({ p: window.LE.templates.paging().panel, cards: document.querySelectorAll('#sx-panel-body .tpg-card').length, more: document.querySelectorAll('#sx-panel-body .tpg-more').length, empty: !!document.querySelector('#sx-panel-body .tpg-empty') }));
  h.assert(nw.p ? nw.cards === nw.p.shown && nw.p.shown <= first.batch.panel + 8 : nw.empty && !nw.more && !nw.cards, 'New re-pages: ' + JSON.stringify(nw));
  /* search re-pages, and says how many it found */
  await page.evaluate(() => LE.templates.filter({ cat: 'all', size: 'all', q: '' }));
  await page.waitForSelector('#sx-panel-body .tpg-search input');
  await page.fill('#sx-panel-body .tpg-search input', 'birthday');
  await page.waitForFunction(() => /templates? for “birthday”/.test((document.querySelector('#sx-panel-body .tpg-live') || {}).textContent || ''), null, { timeout: 5000 });
  const bd = await page.evaluate(() => window.LE.templates.paging().panel);
  h.assert(bd && bd.total > 0 && bd.total < all.total, 'birthday search: ' + JSON.stringify(bd));
  h.assert.noErrors(page, [/404/]);
};

cases['full-screen gallery: first batch, more on scroll, search filters and clears, Esc, "/", shared search, focus returns'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Full'));
  await h.openPanel(page, 'design');
  await page.waitForSelector('#sx-panel-body .tpg-full', { timeout: 20000 });
  /* the panel's search word comes along */
  await page.fill('#sx-panel-body .tpg-search input', 'wedding');
  await page.waitForTimeout(400);
  await page.click('#sx-panel-body .tpg-full');
  await page.waitForSelector('.tpgx.is-on .tpg-card', { timeout: 20000 });
  h.assert.equal(await page.getAttribute('.tpgx', 'role'), 'dialog', 'a dialog');
  h.assert.equal(await page.inputValue('.tpgx-search input'), 'wedding', 'the panel search carries over');
  h.assert(await page.evaluate(() => document.activeElement === document.querySelector('.tpgx-search input')), 'the search has focus');
  /* clear it: browsing everything starts at one batch */
  await page.click('.tpgx-search .pk-search-x');
  await page.waitForFunction(() => document.querySelector('.tpgx-search input').value === '' && /^\d+ templates$/.test(document.querySelector('.tpgx-count').textContent));
  await page.waitForTimeout(400);
  const p0 = await page.evaluate(() => window.LE.templates.paging());
  const n0 = (await cardIds(page, '.tpgx')).length;
  h.assert(n0 === p0.batch.full && p0.full.total > n0, 'one batch on open: ' + n0 + ' of ' + p0.full.total);
  await page.evaluate(() => { const b = document.querySelector('.tpgx-body'); b.scrollTop = b.scrollHeight; });
  await page.waitForFunction((n) => document.querySelectorAll('.tpgx .tpg-card').length > n, n0, { timeout: 5000 });
  const full = await loadAll(page, 'full');
  h.assert.equal((await cardIds(page, '.tpgx')).length, full.total, 'every template by the end');
  /* search: live, debounced, results only, the count announced */
  await page.fill('.tpgx-search input', 'menu');
  await page.waitForFunction(() => /templates? for “menu”/.test(document.querySelector('.tpgx-live').textContent), null, { timeout: 5000 });
  const ix = await page.evaluate(() => LE.templates.index());
  const menu = await cardIds(page, '.tpgx');
  h.assert(menu.length >= 4 && menu.length < full.total, 'menus: ' + menu.length);
  const isMenu = menu.filter((id) => { const t = ix.templates.find((x) => x.id === id); return /menu/i.test([t.name, t.style, t.tags.join(' '), t.cats.join(' '), t.size].join(' ')); });
  h.assert(isMenu.length >= menu.length * 0.8, 'the results are menus: ' + isMenu.length + ' of ' + menu.length);
  const mp = await loadAll(page, 'full');
  h.assert.equal(mp.total, (await cardIds(page, '.tpgx')).length, 'the pager holds the results only');
  h.assert.equal(await page.textContent('.tpgx-count'), mp.total + ' templates for “menu”', 'the visible count');
  h.assert.equal(await page.evaluate(() => window.LE.templates.filter().q), 'menu', 'one shared search word');
  /* nothing found: a message, words that work, Clear */
  await page.fill('.tpgx-search input', 'qqzzxx');
  await page.waitForSelector('.tpgx .tpg-empty', { timeout: 5000 });
  await page.waitForFunction(() => /No templates for “qqzzxx”/.test(document.querySelector('.tpgx-live').textContent));
  const sug = await page.$$eval('.tpgx .tpg-empty .pk-link:not(.tpg-clear):not(.tpg-widen)', (b) => b.map((x) => x.textContent));
  h.assert(sug.length >= 1, 'suggestions: ' + sug.join());
  await page.click('.tpgx .tpg-empty .pk-link:not(.tpg-clear):not(.tpg-widen)');
  await page.waitForFunction((w) => document.querySelector('.tpgx-search input').value === w && document.querySelectorAll('.tpgx .tpg-card').length > 0, sug[0]);
  /* Esc clears the search, then closes; "/" goes back to the search */
  await page.focus('.tpgx-search input');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.tpgx-search input').value === '');
  h.assert(await page.evaluate(() => window.LE.templates.paging().open), 'still open after the first Esc');
  await page.focus('.tpgx-close');
  await page.keyboard.press('/');
  h.assert(await page.evaluate(() => document.activeElement === document.querySelector('.tpgx-search input')), '"/" focuses the search');
  /* Tab stays inside */
  await page.focus('.tpgx-close');
  await page.keyboard.press('Shift+Tab');
  h.assert(await page.evaluate(() => !!document.activeElement.closest('.tpgx')), 'focus stays in the gallery');
  /* a filter here, then close: the panel shows the same */
  await page.fill('.tpgx-search input', 'sale');
  await page.waitForFunction(() => /for “sale”/.test(document.querySelector('.tpgx-live').textContent), null, { timeout: 5000 });
  await page.focus('.tpgx-close');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.tpgx'));
  await page.waitForSelector('#sx-panel-body .tpg-search input');
  h.assert.equal(await page.inputValue('#sx-panel-body .tpg-search input'), 'sale', 'the search comes back to the panel');
  h.assert(await page.evaluate(() => !!document.activeElement.closest('#sx-panel-body .tpg-searchrow')), 'focus back on the button that opened it');
  h.assert.noErrors(page, [/404/]);
};

cases['full-screen gallery: Cancel on "Use this template" comes back at the same place; a phone fits'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => { window.LEStudio.newDesign(1080, 1080, 'Keep'); window.LEStudio.addText({ text: 'Keep me' }); });
  await h.need(page, ['templates']);
  await page.evaluate(() => LE.templates.filter({ size: 'all', cat: 'all', q: '' }));
  await page.evaluate(() => LE.templates.openGallery());
  await page.waitForSelector('.tpgx.is-on .tpg-card', { timeout: 20000 });
  await page.evaluate(() => { const b = document.querySelector('.tpgx-body'); b.scrollTop = 700; });
  await page.waitForTimeout(300);
  const top = await page.evaluate(() => document.querySelector('.tpgx-body').scrollTop);
  const id = await page.evaluate(() => { const b = document.querySelector('.tpgx-body').getBoundingClientRect(); const c = [...document.querySelectorAll('.tpgx .tpg-card')].find((x) => x.getBoundingClientRect().top > b.top + 20); c.click(); return c.getAttribute('data-tpl'); });
  await page.waitForSelector('.tpg-ask [data-m="page"]');
  h.assert(await page.evaluate(() => document.querySelector('.tpgx').hidden), 'the gallery steps aside for the choice');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.tpgx') && !document.querySelector('.tpgx').hidden);
  const back = await page.evaluate(() => document.querySelector('.tpgx-body').scrollTop);
  h.assert(Math.abs(back - top) < 4, 'same place: ' + top + ' → ' + back);
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tpl')), id, 'focus on the card');
  await page.evaluate(() => LE.templates.closeGallery());
  await page.context().close();
  const phone = await studio(browser, base, h, 'phone');
  await phone.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Phone'));
  await h.need(phone, ['templates']);
  await phone.evaluate(() => LE.templates.openGallery());
  await phone.waitForSelector('.tpgx.is-on .tpg-card', { timeout: 20000 });
  h.assert(await h.noOverflow(phone), 'no sideways scroll');
  h.assert(await phone.evaluate(() => { const r = document.querySelector('.tpgx-sheet').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }), 'the sheet fits the phone');
  h.assert.noErrors(phone, [/404/]);
};

/* Low-memory devices (2 GB or less): smaller batches, far-off cards skipped by the browser and their pictures let go,
   pictures back on the way up. This machine has more memory, so localStorage 'le-lowmem' turns the mode on. */
cases['low-memory devices: smaller batches, far-off pictures let go and come back; other devices unchanged'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  h.assert.equal(await page.evaluate(() => document.documentElement.classList.contains('le-lowmem')), false, 'normal devices keep the full grid');
  await page.evaluate(() => localStorage.setItem('le-lowmem', '1'));
  await page.reload();
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Low memory'));
  await h.need(page, ['templates']);
  await page.evaluate(() => window.LE.templates.index());
  h.assert(await page.evaluate(() => window.LE.templates.openGallery()), 'gallery opens');
  await page.waitForSelector('.tpgx-body .tpg-card', { timeout: 20000 });
  const p0 = await page.evaluate(() => window.LE.templates.paging());
  h.assert(p0.lowMemory && p0.batch.full < 42 && p0.batch.panel < 24, 'smaller batches: ' + JSON.stringify(p0.batch));
  h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.tpg-card')).contentVisibility), 'auto', 'far-off cards are skipped');
  const all = await loadAll(page, 'full');
  await page.waitForTimeout(600);
  const held = await page.evaluate(() => { const im = [...document.querySelectorAll('.tpgx-body .tpg-art img')]; return { src: im.filter((i) => i.getAttribute('src')).length, let: im.filter((i) => i.hasAttribute('data-src')).length, n: im.length }; });
  h.assert(all.total > 120 && held.n === all.total, 'every card drawn: ' + JSON.stringify(held));
  h.assert(held.src < held.n / 2 && held.let > 0, 'most pictures let go after a long scroll: ' + JSON.stringify(held));
  await page.evaluate(() => { document.querySelector('.tpgx-body').scrollTop = 0; });
  await page.waitForFunction(() => {
    const r = document.querySelector('.tpgx-body').getBoundingClientRect();
    const vis = [...document.querySelectorAll('.tpgx-body .tpg-art img')].filter((i) => { const b = i.getBoundingClientRect(); return b.bottom > r.top && b.top < r.bottom; });
    return vis.length > 0 && vis.every((i) => i.getAttribute('src') && i.complete && i.naturalWidth > 0);
  }, null, { timeout: 8000 });
  await page.evaluate(() => localStorage.removeItem('le-lowmem'));
  h.assert.noErrors(page, [/404/]);
};

/* Card pictures load calmly (app.css + the watcher at the end of app.js): hidden over a shimmering tile until loaded, then
   shown; a picture that fails hides and its tile shows a picture icon instead of the broken-image box. */
['desktop', 'phone'].forEach((vp) => {
  cases['template card pictures wait over a skeleton, then show; a failed one shows a calm icon (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', vp);
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    let release;
    const gate = new Promise((r) => { release = r; });
    await page.route(/templates\/gallery\/previews\/.*\.webp/, async (route) => { await gate; route.continue(); });
    await page.evaluate(() => window.LEStudio.openPanel('templates'));
    await page.waitForFunction(() => document.querySelector('.tpg-card img'), null, { timeout: 20000 });
    await page.waitForTimeout(400);
    const waiting = await page.evaluate(() => { const im = document.querySelector('.tpg-card img'); return { cls: im.className, op: getComputedStyle(im).opacity, tile: im.parentNode.classList.contains('le-iwp') }; });
    h.assert(/le-iw/.test(waiting.cls) && waiting.op === '0' && waiting.tile, 'waiting picture hidden over a skeleton: ' + JSON.stringify(waiting));
    release();
    await page.waitForFunction(() => { const im = document.querySelector('.tpg-card img'); return im.complete && im.naturalWidth > 0 && !im.classList.contains('le-iw'); }, null, { timeout: 20000 });
    await page.waitForTimeout(300);
    const shown = await page.evaluate(() => { const im = document.querySelector('.tpg-card img'); return { op: getComputedStyle(im).opacity, tile: im.parentNode.classList.contains('le-iwp') }; });
    h.assert(shown.op === '1' && !shown.tile, 'loaded picture shown: ' + JSON.stringify(shown));
    await page.evaluate(() => { const b = document.createElement('div'); b.id = 'bk'; b.style.cssText = 'width:120px;height:90px'; b.innerHTML = '<img alt="Sample" src="/nope/missing.webp">'; document.body.appendChild(b); });
    await page.waitForFunction(() => document.querySelector('#bk img').classList.contains('le-ib'), null, { timeout: 8000 });
    const bad = await page.evaluate(() => ({ op: getComputedStyle(document.querySelector('#bk img')).opacity, icon: document.getElementById('bk').classList.contains('le-ibp') }));
    h.assert(bad.op === '0' && bad.icon, 'failed picture hidden behind a calm icon: ' + JSON.stringify(bad));
  };
});

module.exports = cases;

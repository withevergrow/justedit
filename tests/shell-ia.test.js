'use strict';
/* WP1 of docs/research/UI-REDESIGN-SPEC-2026-11.md: the studio shell's information architecture. The rail of eight in three
   groups with Layers pinned, every old ?tool= name opening its new home, the header (logo menu, title menu, one status,
   Undo/Redo, Simple | Expert, Share, Download), one filled button per state, toolbar labels at 1024, mini bar vs toolbar,
   placement of new elements, the phone tabs and Expert gate, and at most one coach mark. */
const cases = {};

const RAIL = ['templates', 'elements', 'text', 'photos', 'background', 'photo', 'draw', 'ai', 'apps', 'layers'];   /* ai: AI tools (le-studio-ai.js) */
const quiet = (page) => page.evaluate(() => window.LEStudio.coach('off'));
async function at(browser, base, w, hh, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, serviceWorkers: 'block', deviceScaleFactor: 1 });
  /* The photo library setup opens by itself the first time Photos opens: seen here, as in the shared harness. */
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('le-photo-setup')) localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* storage blocked */ } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(12000);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  /* the start screen is the studio home now (WP5): make the 1080 x 1080 design directly */
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Instagram post'));
  await page.waitForFunction(() => window.LEStudio.S.project);
  await quiet(page);
  void h;
  return page;
}
/* Visible elements painted in the primary colour (a filled button), anywhere on the page. */
const filled = (page) => page.evaluate(() => {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:fixed;left:-99px;background:var(--primary)';
  document.body.appendChild(probe);
  const prim = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll('button, a, .btn')].filter((b) => {
    if (!b.offsetParent || b.disabled) return false;
    const r = b.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
    const s = getComputedStyle(b);
    return s.visibility !== 'hidden' && +s.opacity > 0.2 && s.backgroundColor === prim;
  }).map((b) => (b.dataset.cmd || b.dataset.act || b.className || b.tagName).toString().slice(0, 40) + ':' + b.textContent.trim().slice(0, 20));
});

cases['rail: eight items in three groups, Layers pinned at the foot, in the spec order'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  const ids = await page.evaluate(() => window.LEStudio.railItems().map((x) => x.id));
  h.assert.equal(ids.slice(0, RAIL.length).join(), RAIL.join(), 'railItems order');
  const dom = await page.evaluate(() => [...document.querySelectorAll('#sx-rail > *')].filter((n) => !n.hidden).map((n) => n.dataset.panelBtn || (n.classList.contains('sx-rail-sep') ? '|' : n.dataset.cmd)));
  h.assert.equal(dom.join(' '), 'templates elements text photos | background photo draw | ai apps layers', 'rail DOM with group hairlines');
  const g = await page.evaluate(() => { const r = document.getElementById('sx-rail').getBoundingClientRect(); const l = document.querySelector('#sx-rail [data-panel-btn=layers]').getBoundingClientRect(); const a = document.querySelector('#sx-rail [data-panel-btn=apps]').getBoundingClientRect(); return { gap: r.bottom - l.bottom, apart: l.top - a.bottom }; });
  h.assert(g.gap < 24 && g.apart > 100, 'Layers sits at the foot of the rail ' + JSON.stringify(g));
  const labels = await page.evaluate(() => [...document.querySelectorAll('#sx-rail .sx-rail-btn:not([hidden]) .sx-rail-lb')].map((n) => n.textContent));
  h.assert.equal(labels.join(','), 'Templates,Elements,Text,Photos,Background,Edit photo,Draw,AI tools,Apps,Layers', 'labels');
  for (const gone of ['design', 'uploads', 'adjust', 'filters', 'recipes', 'projects', 'fields']) h.assert(await page.locator('#sx-rail [data-panel-btn=' + gone + ']').count() === 0, gone + ' is not a rail item');
  h.assert.noErrors(page);
};

cases['every old ?tool= name and command opens its new home, and the right rail item shows pressed'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  /* [name, panel that opens, rail item pressed, check on panelOpts] */
  const MAP = [
    /* Edit photo is one panel (WP4, PANELS.photo); the old ids open it on their tab */
    ['adjust', 'photo', 'photo', (o) => o.tab === 'adjust'], ['photo', 'photo', 'photo'], ['filters', 'photo', 'photo', (o) => o.tab === 'filters'], ['recipes', 'photo', 'photo', (o) => o.tab === 'looks'], ['looks', 'photo', 'photo', (o) => o.tab === 'looks'],
    ['projects', 'projects', null], ['fields', 'fields', 'apps', (o) => o.back === 'apps'], ['uploads', 'uploads', 'photos', (o) => o.tab === 'device'],
    ['stock', 'uploads', 'photos', (o) => o.tab === 'stock'], ['design', 'design', 'templates', (o) => o.tab === 'gallery'], ['layouts', 'design', 'templates', (o) => o.tab === 'templates'],
    ['templates', 'design', 'templates'], ['photos', 'uploads', 'photos'], ['resize', 'design', null, (o) => o.tab === 'sizes'],
    ['elements', 'elements', 'elements'], ['text', 'text', 'text'], ['background', 'background', 'background'], ['draw', 'draw', 'draw'], ['layers', 'layers', 'layers'], ['apps', 'apps', 'apps'],
    ['collage', 'apps', 'apps', (o) => o.app === 'collage'], ['export', 'export', null], ['crop', 'photo', 'photo', (o) => o.tab === 'adjust']
  ];
  for (const [name, panel, rail, check] of MAP) {
    await page.evaluate((n) => { window.LEStudio.closePanel(); window.LEStudio.openTool(n); }, name);
    await page.waitForFunction(() => !(window.LE.modules && window.LE.modules.list().some((m) => m.state === 'loading')), null, { timeout: 15000 });
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => ({ panel: window.LEStudio.S.panel, opts: window.LEStudio.S.panelOpts, pressed: [...document.querySelectorAll('#sx-rail [data-panel-btn][aria-pressed=true]')].map((b) => b.dataset.panelBtn) }));
    h.assert.equal(r.panel, panel, name + ' opens ' + panel);
    h.assert.equal(r.pressed.join(), rail || '', name + ': pressed rail item');
    if (check) h.assert(check(r.opts || {}), name + ': opts ' + JSON.stringify(r.opts));
  }
  /* Edit photo from the rail */
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.locator('#sx-rail [data-panel-btn=photo]').click();
  await page.waitForTimeout(400);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'photo', 'the rail opens Edit photo');
  h.assert.equal((await page.textContent('#sx-panel-head h2')).trim(), 'Edit photo', 'Edit photo title');
  /* a second click on the pressed rail item closes it */
  await page.locator('#sx-rail [data-panel-btn=photo]').click();
  await page.waitForTimeout(200);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'a second click closes Edit photo');
  /* Apps › Fill from a list opens the fields panel */
  await page.evaluate(() => window.LEStudio.openPanel('apps', { app: 'fields' }));
  await page.waitForTimeout(400);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'fields', 'Apps › Fill from a list opens the fields panel');
  h.assert.noErrors(page);
};

cases['a link with an old ?tool= name opens its new home on load'] = async ({ browser, base, h }) => {
  for (const [name, panel] of [['recipes', 'photo'], ['adjust', 'photo'], ['uploads', 'uploads'], ['design', 'design'], ['fields', 'fields']]) {
    const page = await at(browser, base, 1280, 800, h);
    /* a ?tool= link alone starts fresh (tests/studio-fresh-start.test.js); ?design= opens this design with it */
    const id = await page.evaluate(async () => { await window.LEStudio.saveNow(); return window.LEStudio.S.project.id; });
    await page.goto(base + '/studio/?design=' + id + '&tool=' + name, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.S.panel, null, { timeout: 30000 });
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), panel, '?tool=' + name);
    await page.context().close();
  }
};

cases['header: logo menu, title with its menu and one status, Undo/Redo, Simple|Expert, Share, Download; the old buttons are in the menu'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  const cmds = await page.evaluate(() => [...document.querySelectorAll('#sx-head button')].filter((b) => b.offsetParent).map((b) => b.dataset.cmd || (b.hasAttribute('data-theme-toggle') ? 'theme' : b.classList.contains('sx-pet-paw') ? 'petPaw' : b.hasAttribute('data-search') ? 'search' : '?')));
  /* petPaw: "Add a pet companion" in the empty strip (le-studio-lazy.js), shown while no pet lives here */
  h.assert.equal(cmds.join(' '), 'fileMenu titleMenu trustPanel yourDesigns petPaw search undo redo mode:simple mode:expert share export', 'header controls in order');   /* search: the quick search (le-studio-search.js) */
  h.assert(await page.locator('#sx-head .lt-badge, #sx-head .sx-start-btn, #sx-head [data-cmd=history], #sx-head [data-cmd=settings], #sx-head [data-cmd=shortcuts], #sx-head [data-theme-toggle]').count() === 0, 'no pill, Start, History, Performance, Shortcuts or Theme button');
  h.assert.equal((await page.textContent('#sx-save')).trim(), 'Saved on this device', 'the status');
  await page.click('#sx-head [data-cmd=fileMenu]');
  await page.waitForSelector('#sx-pop .sx-mm');
  /* round 6 v2: tabs of cards (tests/megamenu.test.js has the details) */
  const heads = await page.locator('#sx-pop [role=tab]').allTextContents();
  h.assert.equal(heads.join(','), 'File,Save,Edit,View,Help', 'menu tabs');
  for (const c of ['newDesign', 'openPhoto', 'projects', 'importProject', 'checkpoint', 'history', 'exportProject', 'undo', 'redo', 'replaceAll', 'resize', 'pagesPanel', 'brandKit', 'mode:expert', 'settings', 'shortcuts', 'trustPanel']) {
    h.assert(await page.locator('#sx-pop [data-cmd="' + c + '"]').count() === 1, 'menu has ' + c);
  }
  h.assert(await page.locator('#sx-pop [data-theme-toggle]').count() === 1, 'menu has the theme switch');
  const pr = await page.evaluate(() => { const r = document.getElementById('sx-pop').getBoundingClientRect(); return { r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; });
  h.assert(pr.r <= pr.w && pr.b <= pr.h, 'the menu fits on screen ' + JSON.stringify(pr));
  /* keyboard: 2 jumps to the Save tab */
  await page.keyboard.press('Escape');
  await page.focus('#sx-head [data-cmd=fileMenu]');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await page.keyboard.press('2');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-tab')), 'save', '2 moves to the Save tab');
  await page.keyboard.press('1');
  await page.keyboard.press('Escape');
  /* title menu */
  await page.click('#sx-head [data-cmd=titleMenu]');
  await page.waitForSelector('#sx-pop [data-cmd=renameDesign]');
  for (const c of ['renameDesign', 'resize', 'duplicateDesign', 'projects', 'exportProject']) h.assert(await page.locator('#sx-pop [data-cmd="' + c + '"]').count() === 1, 'title menu has ' + c);
  await page.click('#sx-pop [data-cmd=duplicateDesign]');
  await page.waitForFunction(() => /copy$/.test(window.LEStudio.S.project.name), null, { timeout: 8000 });
  /* Share opens the Download panel */
  await page.click('#sx-head [data-cmd=share]');
  await page.waitForTimeout(400);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'export', 'Share opens the Download panel');
  /* below 1280 the Simple | Expert switch is in the menu only */
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForTimeout(300);
  h.assert(await page.locator('#sx-head .sx-mode').isHidden(), 'Simple | Expert hidden below 1280');
  h.assert.noErrors(page);
};

cases['one filled button in every state: nothing, text, photo, Photos (uploads) open, Draw open, Download open'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  await h.addPhoto(page, h.PHOTO(1));
  await page.waitForTimeout(400);
  const photo = (await h.layers(page)).find((l) => l.type === 'image').id;
  const [t] = await h.addLayers(page, [{ type: 'text', text: 'Hello', x: 60, y: 60, w: 300, h: 90, size: 60 }]);
  const states = [
    ['nothing', async () => { await page.evaluate(() => { window.LEStudio.closePanel(); window.LEStudio.scene.select([]); }); }],
    ['text', async () => { await h.select(page, [t]); }],
    ['photo', async () => { await h.select(page, [photo]); }],
    ['uploads', async () => { await page.evaluate(() => window.LEStudio.scene.select([])); await h.openPanel(page, 'uploads'); }],
    ['draw', async () => { await h.openPanel(page, 'draw'); }],
    ['export', async () => { await page.evaluate(() => window.LEStudio.closePanel()); await h.openPanel(page, 'export'); await page.waitForSelector('#sx-panel-body [data-act="download"], #sx-panel-body .btn-gold'); }]
  ];
  for (const [name, go] of states) {
    await go();
    await page.waitForTimeout(500);
    const f = await filled(page);
    h.assert.equal(f.length, 1, name + ': exactly one filled button, got ' + JSON.stringify(f));
  }
};

cases['1024 with a panel open: priority-1 toolbar buttons keep their labels; lower ones go into More first'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1024, 768, h);
  await h.addPhoto(page, h.PHOTO(1));
  await page.waitForTimeout(400);
  const photo = (await h.layers(page)).find((l) => l.type === 'image').id;
  const [t, s] = await h.addLayers(page, [{ type: 'text', text: 'Hello', x: 60, y: 60, w: 300, h: 90, size: 60 }, { type: 'shape', shape: 'rect', x: 500, y: 500, w: 200, h: 200, fill: { type: 'solid', color: '#E0668E' } }]);
  for (const [name, id, panel] of [['text', t, 'text'], ['photo', photo, 'elements'], ['shape', s, 'elements']]) {
    await h.select(page, [id]);
    await h.openPanel(page, panel);
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const T = document.getElementById('sx-tool');
      const b = [...T.querySelectorAll(':scope > button[data-pri="1"].has-text')].filter((n) => !n.hidden);
      return { sw: T.scrollWidth, cw: T.clientWidth, labels: b.map((n) => { const sp = n.querySelector('span'); return n.dataset.cmd + ':' + (sp && sp.offsetWidth > 0 ? 'y' : 'n'); }), bare: [...T.querySelectorAll('.is-bare')].map((n) => n.dataset.cmd) };
    });
    h.assert(r.sw <= r.cw + 1, name + ': toolbar fits ' + JSON.stringify(r));
    h.assert(r.labels.length >= 1 && r.labels.every((x) => /:y$/.test(x)), name + ': priority-1 labels shown ' + JSON.stringify(r.labels));
    h.assert(r.bare.length === 0, name + ': no label dropped at 1024 ' + r.bare);
  }
  /* narrower still: labels go one at a time, never all at once */
  await h.select(page, [t]);
  await page.setViewportSize({ width: 860, height: 700 });
  await page.waitForTimeout(500);
  const n = await page.evaluate(() => { const T = document.getElementById('sx-tool'); const all = [...T.querySelectorAll(':scope > .has-text')].filter((x) => !x.hidden); return { shown: all.filter((x) => !x.classList.contains('is-bare')).length, all: all.length, fits: T.scrollWidth <= T.clientWidth + 1 }; });
  h.assert(n.fits && (n.shown >= 1 || n.all === 0), 'at 860 the toolbar fits and keeps a label ' + JSON.stringify(n));
};

cases['the mini bar holds Duplicate, Delete, Lock and More; the top toolbar never repeats them'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  await h.addPhoto(page, h.PHOTO(1));
  await page.waitForTimeout(400);
  const photo = (await h.layers(page)).find((l) => l.type === 'image').id;
  const [t, s] = await h.addLayers(page, [{ type: 'text', text: 'Hello', x: 60, y: 60, w: 300, h: 90, size: 60 }, { type: 'shape', shape: 'rect', x: 500, y: 500, w: 200, h: 200 }]);
  for (const [name, ids] of [['text', [t]], ['photo', [photo]], ['shape', [s]], ['several', [t, s]]]) {
    await h.select(page, ids);
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => ({
      mini: [...document.querySelectorAll('#sx-mini button')].map((b) => b.dataset.cmd),
      tool: [...document.querySelectorAll('#sx-tool button')].map((b) => b.dataset.cmd),
      shown: !document.getElementById('sx-mini').hidden
    }));
    h.assert(r.shown, name + ': mini bar shows');
    /* The grip (drag the bar) and Hide (put it away) handle the bar itself, not the layer. */
    h.assert.equal(r.mini.filter((c) => c !== 'miniGrip' && c !== 'miniHide').join(), 'dup,del,lock,more', name + ': mini bar contents');
    const both = r.tool.filter((c) => r.mini.indexOf(c) >= 0 || /^(lock|unlock|order|copyStyle)/.test(c));
    h.assert(both.length === 0, name + ': toolbar repeats ' + both);
  }
  /* the mini bar sits above the selection (there is room above this text) */
  await h.select(page, [s]);
  await page.waitForTimeout(350);
  const g = await page.evaluate((id) => ({ m: document.getElementById('sx-mini').getBoundingClientRect().bottom, top: window.LEStudio.scene.screenRect(id).top }), s);
  h.assert(g.m <= g.top, 'mini bar above the selection ' + JSON.stringify(g));
};

cases['a clicked-in element lands beside the selected text, never on it'] = async ({ browser, base, h }) => {
  const page = await at(browser, base, 1440, 900, h);
  const [t] = await h.addLayers(page, [{ type: 'text', text: 'Big heading', x: 340, y: 440, w: 400, h: 200, size: 100 }]);
  await h.select(page, [t]);
  const over = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  for (const add of [() => window.LEStudio.addShape('rect'), () => window.LEStudio.addText({ text: 'More words', size: 48 })]) {
    await page.evaluate((id) => window.LEStudio.scene.select([id]), t);
    await page.evaluate(add);
    await page.waitForTimeout(200);
    const ls = await h.layers(page);
    const T = ls.find((l) => l.id === t), N = ls[ls.length - 1];
    h.assert(N.id !== t && !over(T, N), 'new layer ' + JSON.stringify([N.x, N.y, N.w, N.h]) + ' overlaps the text ' + JSON.stringify([T.x, T.y, T.w, T.h]));
    h.assert(N.x >= 0 && N.y >= 0 && N.x + N.w <= 1080 + 1 && N.y + N.h <= 1080 + 1, 'on the page');
  }
  /* nothing selected and a heading in the middle: the new shape still avoids it */
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.evaluate(() => window.LEStudio.addShape('ellipse'));
  const ls = await h.layers(page);
  h.assert(!over(ls.find((l) => l.id === t), ls[ls.length - 1]), 'centre taken by text: placed elsewhere');
};

cases['phone: five tabs, More has the rest; Expert is not offered under 768 px'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await quiet(page);
  const tabs = await page.locator('#sx-tabs [data-panel-btn]').evaluateAll((els) => els.map((e) => e.dataset.panelBtn));
  h.assert.equal(tabs.join(), 'templates,elements,text,photos,more', 'phone tabs');
  await page.locator('#sx-tabs [data-panel-btn=more]').tap();
  await page.waitForTimeout(400);
  const more = await page.locator('#sx-panel-body .sx-more-item').evaluateAll((els) => els.map((e) => e.dataset.panelBtn || e.dataset.cmd));
  h.assert.equal(more.join(), 'background,photo,draw,ai,apps,layers,projects,animate,export', 'More sheet');   /* Animate: le-studio-animate.js */
  await page.locator('#sx-panel-body [data-panel-btn=photo]').tap();
  await page.waitForTimeout(400);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'photo', 'Edit photo from More');
  h.assert.equal(await page.getAttribute('#sx-tabs [data-panel-btn=more]', 'aria-pressed'), 'true', 'More stays pressed for Edit photo');
  /* header: menu, title, Undo, Download (icon) */
  const head = await page.evaluate(() => [...document.querySelectorAll('#sx-head button, #sx-head input')].filter((b) => b.offsetParent).map((b) => b.dataset.cmd || b.id || (b.hasAttribute('data-search') ? 'search' : '')));
  h.assert.equal(head.join(' '), 'fileMenu sx-name yourDesigns search undo export', 'phone header');
  /* Expert: the menu says why; the switch does nothing */
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.locator('#sx-head [data-cmd=fileMenu]').tap();
  await page.waitForTimeout(300);
  const xp = await page.evaluate(() => { const b = document.querySelector('#sx-pop [data-cmd="mode:expert"]'); return b && { dis: b.disabled, txt: b.textContent }; });
  h.assert(xp && xp.dis && /larger screen/.test(xp.txt), 'Expert is disabled with a reason ' + JSON.stringify(xp));
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForTimeout(300);
  h.assert(!(await page.evaluate(() => document.getElementById('sx').classList.contains('is-expert'))), 'Expert did not open on a phone');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['coach marks: at most one, on an empty design, anchored to Templates, never over a panel'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.waitForSelector('.sx-coach.is-on', { timeout: 6000 });
  const c = await page.evaluate(() => { const n = document.querySelector('.sx-coach'); const r = n.getBoundingClientRect(); const t = document.querySelector('#sx-rail [data-panel-btn=templates]').getBoundingClientRect(); return { n: document.querySelectorAll('.sx-coach').length, txt: n.textContent, pe: getComputedStyle(n).pointerEvents, dy: Math.abs((r.top + r.bottom) / 2 - (t.top + t.bottom) / 2), left: r.left - t.right }; });
  h.assert(c.n === 1 && c.pe === 'none' && !/of \d/.test(c.txt), 'one mark, no "1 of 3" ' + JSON.stringify(c));
  h.assert(c.dy < 30 && c.left >= 0 && c.left < 30, 'beside Templates ' + JSON.stringify(c));
  await page.locator('#sx-rail [data-panel-btn=templates]').click();
  await page.waitForTimeout(800);
  h.assert(await page.locator('.sx-coach').count() === 0, 'gone once a panel opens');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-studio-coach')), '"done"', 'and never again');
  /* a design with content: none */
  await page.evaluate(() => localStorage.removeItem('le-studio-coach'));
  await page.evaluate(() => window.LEStudio.closePanel());
  await h.addLayers(page, [{ type: 'text', text: 'Hi', x: 10, y: 10, w: 200, h: 80, size: 50 }]);
  await page.evaluate(() => window.LEStudio.coach(0));
  await page.waitForTimeout(300);
  h.assert(await page.locator('.sx-coach').count() === 0, 'no mark on a design with content');
};

module.exports = cases;

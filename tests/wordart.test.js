'use strict';
/* Word art (docs/WORDART.md): every style passes the contract checks (scripts/wordart/preview.html runs them in the page),
   the three lists of the ten styles stay in step, and the studio dialog opens from Apps, Elements, the Ctrl+K search and a
   link, adds a picture to the design and reopens it through Edit word art. The dialog (LE.lab shell): the words box shows
   at once on a computer and a phone, Undo and Redo work inside it, every style takes any font in the library, and Words in
   a shape offers every shape JustEdit has and fills one from each group with words. */
const cases = {};
const IDS = ['rebus', 'water', 'brush', 'cutout', 'quote', 'shapefit', 'neon', 'block3d', 'foil', 'sticker'];

IDS.forEach((id) => {
  cases['style ' + id + ': the contract checks pass'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/scripts/wordart/preview.html', 'desktop');
    await page.waitForFunction(() => window.WAPreview && window.LE && window.LE.wordart);
    const res = await page.evaluate((i) => window.WAPreview.check(i), id);
    const bad = res.filter((r) => !r.ok).map((r) => r.name + (r.detail ? ' (' + r.detail + ')' : ''));
    h.assert.equal(bad.join('; '), '', id + ': ' + bad.length + ' of ' + res.length + ' checks failed');
    h.assert.noErrors(page);
  };
});

async function studio(browser, base, h, url, viewport) {
  const page = await h.open(browser, base, url || '/studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  return page;
}
const dialogStyle = (page) => page.evaluate(() => { const l = window.LEStudioPanels._wordartlab && window.LEStudioPanels._wordartlab.live(); return l ? l.state().style : null; });
async function waitDrawn(page) {
  await page.waitForSelector('.sx-modal-card.sxwa-card .sxwa-frame.is-on', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('.sxwa .sx-lab-insp .sxwa-ctl').length >= 4, null, { timeout: 15000 });
}

cases['the ten styles are listed the same in the engine, the Apps search and Elements'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await h.openPanel(page, 'apps');
  const r = await page.evaluate(async () => {
    await window.LE.modules.need('wordartlib');
    const cat = window.LE.elementsCategories.filter((c) => c && c.id === 'wordart' && c.search)[0];
    return {
      engine: window.LE.wordart.catalog.map((c) => [c.id, c.name, c.desc]),
      apps: window.LEStudioApps.wordart(),
      elements: (await cat.search('word art')).map((i) => [i.id.replace('wordart:', ''), i.name])
    };
  });
  h.assert.equal(JSON.stringify(r.engine.map((x) => x[0])), JSON.stringify(IDS), 'the engine lists the ten styles in order');
  h.assert.equal(JSON.stringify(r.apps), JSON.stringify(r.engine), 'WORDART_ROWS in le-studio-panels-more.js matches the catalogue');
  h.assert.equal(JSON.stringify(r.elements), JSON.stringify(r.engine.map((x) => [x[0], x[1]])), 'the Elements list in le-studio-lazy.js matches the catalogue');
  h.assert.noErrors(page);
};

cases['Apps: Word art studio is listed, a style is found by search, Add to design and Edit word art'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await h.openPanel(page, 'apps');
  await page.waitForSelector('#sx-panel-body .sxm-row');
  h.assert(await page.isVisible('#sx-panel-body [data-app="wordart"]'), 'Word art studio is in the Apps list');
  h.assert(!(await page.isVisible('#sx-panel-body [data-app="wordart-neon"]')), 'single styles stay out of the list until a search');
  await page.fill('#sx-panel-body input[aria-label="Search apps"]', 'neon');
  await page.waitForTimeout(200);
  await page.click('#sx-panel-body [data-app="wordart-neon"]');
  await waitDrawn(page);
  h.assert.equal(await dialogStyle(page), 'neon', 'the studio opens on the style that was searched for');
  h.assert.equal(await page.locator('.sxwa-styles .sx-lab-tile').count(), 10, 'ten styles in the library');
  h.assert(await page.locator('.sxwa-looks .sx-lab-tile').count() >= 6, 'ready-made looks are offered');
  /* every control has words on it */
  const unlabeled = await page.evaluate(() => [...document.querySelectorAll('.sx-modal-card.sxwa-card button')].filter((b) => !(b.textContent || '').trim() && !b.getAttribute('aria-label')).length);
  h.assert.equal(unlabeled, 0, 'no button without a label');

  await page.fill('.sxwa-words', 'OPEN LATE');
  await page.waitForTimeout(600);
  const before = (await h.doc(page)).layers.length;
  await page.click('.sxwa-add');
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, before, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden, null, { timeout: 10000 }).catch(() => {});
  const layer = await page.evaluate(() => { const l = window.LEStudio.one(); return l ? { id: l.id, type: l.type, w: l.w, h: l.h, x: l.x } : null; });
  h.assert(layer && layer.type === 'image', 'the picture is a selected photo layer');
  const kept = await page.evaluate((id) => (JSON.parse(localStorage.getItem('le-wordart-layers') || '{}')[id] || {}).d, layer.id);
  h.assert(kept && kept.style === 'neon' && kept.text === 'OPEN LATE', 'its settings are kept for Edit word art');
  await page.waitForSelector('[data-cmd="wordArt:edit"]', { timeout: 10000 });

  await page.click('[data-cmd="wordArt:edit"]');
  await waitDrawn(page);
  h.assert.equal(await page.inputValue('.sxwa-words'), 'OPEN LATE', 'Edit word art reopens the words');
  h.assert.equal((await page.textContent('.sxwa-add')).trim(), 'Replace', 'the primary button says Replace');
  await page.fill('.sxwa-words', 'OPEN');
  await page.waitForTimeout(600);
  await page.click('.sxwa-add');
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden, null, { timeout: 30000 });
  const after = await page.evaluate(() => { const l = window.LEStudio.one(); return l ? { id: l.id, w: l.w, x: l.x, n: window.LEStudio.scene.layers().length } : null; });
  h.assert.equal(after.id, layer.id, 'the same layer is updated in place');
  h.assert.equal(after.n, before + 1, 'no extra layer');
  h.assert.equal(Math.round(after.w), Math.round(layer.w), 'its width is kept');
  h.assert.noErrors(page);
};

cases['Elements: a Word art category with ten tiles, found from the Elements search'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await h.openPanel(page, 'elements', { tab: 'wordart' });
  await page.waitForSelector('#sx-panel-body .sxwa-tile', { timeout: 20000 });
  h.assert.equal(await page.locator('#sx-panel-body .sxwa-tile').count(), 10, 'ten style tiles');
  const hits = await page.evaluate(async () => {
    const cat = window.LE.elementsCategories.filter((c) => c && c.id === 'wordart' && c.search)[0];
    const names = async (q) => (await cat.search(q)).map((i) => i.name);
    return { brush: await names('brush'), gold: await names('gold'), rebus: await names('rebus'), cat: await names('cat') };
  });
  h.assert(hits.brush.includes('Brush lettering'), 'brush finds Brush lettering');
  h.assert(hits.gold.includes('Foil and glitter'), 'gold finds Foil and glitter');
  h.assert(hits.rebus.includes('Rebus puzzle'), 'rebus finds Rebus puzzle');
  h.assert.equal(hits.cat.length, 0, 'an unrelated word finds nothing');
  await page.click('#sx-panel-body .sxwa-tile >> nth=2');
  await waitDrawn(page);
  h.assert.equal(await dialogStyle(page), IDS[2], 'a tile opens the studio on its style');
  h.assert.noErrors(page);
};

cases['Ctrl+K in the studio finds a word art style and a link opens one'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  const found = await page.evaluate(async () => { await window.LE.modules.need('panels2'); return window.LEStudioApps.search('sticker letters', 5).map((r) => r.name); });
  h.assert.equal(found[0], 'Sticker letters', 'the studio search puts Sticker letters first');
  const page2 = await studio(browser, base, h, '/studio/?tool=word-art-foil');
  await waitDrawn(page2);
  h.assert.equal(await dialogStyle(page2), 'foil', '?tool=word-art-foil opens the studio on Foil and glitter');
  h.assert.noErrors(page);
  h.assert.noErrors(page2);
};

cases['Rebus designer opens a poster gallery and keeps puzzles, photos and other styles on their own tabs'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=rebus-designer');
  await waitDrawn(page);
  const live = () => page.evaluate(() => LEStudioPanels._wordartlab.live().state().spec);
  h.assert.equal((await live()).mode, 'poster', 'the Rebus designer starts with an editorial poster');
  h.assert.equal(await page.locator('.sxwa-looks .sx-lab-tile:visible').count(), 12, 'twelve original poster templates');
  h.assert.equal(await page.locator('.sxwa-looks .sx-lab-tile img[src*="/wordart/rebus/"]').count(), 12, 'poster templates have bundled previews');
  h.assert.equal(await page.locator('.sxwa-styles:visible, .sxwa-rebus-photos:visible').count(), 0, 'only posters show at first');
  await page.locator('.sxwa-looks [data-id="listening-room"]').click();
  h.assert.equal((await live()).posterFormat, 'wide', 'template sets the layout');
  h.assert((await live()).text.includes('PIANO'), 'template supplies its own editable words');
  await page.locator('.sxwa-rebus-tabs [data-v="photos"]').click();
  h.assert.equal(await page.locator('.sxwa-rebus-photos [data-cid^="posterPhoto"]:visible').count(), 3, 'photo slots live in Photos');
  h.assert.equal(await page.locator('.sx-lab-insp .sxwa-image').count(), 0, 'photo choices stay out of Settings');
  await page.locator('[data-cid="posterPhoto1"] [data-v="sample:garden-02"]').click();
  h.assert.equal((await live()).posterPhoto1, 'sample:garden-02', 'a photo choice updates the template');
  await page.locator('[data-cid="posterInsert"] select').selectOption('heart');
  await page.locator('[data-cid="posterInsert"]').getByRole('button', { name: 'Insert' }).click();
  h.assert((await live()).text.endsWith('[heart]'), 'the shape control inserts a pictogram');
  const downloading = page.waitForEvent('download');
  await page.locator('.sx-lab-foot-left').getByRole('button', { name: 'Download picture' }).click();
  const download = await downloading;
  h.assert(download.suggestedFilename().endsWith('.png'), 'the designed poster exports as PNG');
  const png = require('fs').readFileSync(await download.path());
  h.assert.equal(png.readUInt32BE(16), 2400, 'full-size wide poster exported');
  h.assert.equal(png.readUInt32BE(20), 1350, 'poster ratio preserved');
  await page.locator('.sxwa-add').click();
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden && LEStudio.one()?.type === 'image');
  await page.evaluate(() => LEStudio.cmd('wordArt:edit'));
  await waitDrawn(page);
  h.assert.equal((await live()).posterPhoto1, 'sample:garden-02', 'Edit word art reopens the selected sample photo');
  h.assert((await live()).text.endsWith('[heart]'), 'Edit word art reopens the edited poster words');
  await page.locator('.sxwa-rebus-tabs [data-v="puzzles"]').click();
  await page.locator('.sxwa-looks [data-id="understand"]').click();
  h.assert.equal((await live()).mode, 'position', 'classic positional puzzle still opens');
  h.assert.equal((await live()).text, 'STAND', 'classic template text is applied');
  await page.locator('.sxwa-rebus-tabs [data-v="styles"]').click();
  h.assert.equal(await page.locator('.sxwa-styles .sx-lab-tile:visible').count(), 10, 'other Word art styles stay accessible');
  h.assert.noErrors(page);
};

cases['Rebus suggestions open from Design Studio Apps and render selected Withicons in posters and picture puzzles'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=apps');
  await page.locator('#sx-panel-body input[aria-label="Search apps"]').fill('rebus maker');
  await page.locator('[data-app="rebus-designer"]').click();
  await waitDrawn(page);
  const field = page.locator('[data-cid="text"] textarea');
  const suggestions = page.locator('[data-cid="iconSuggestions"]');
  const state = () => page.evaluate(() => LEStudioPanels._wordartlab.live().state().spec);
  const withIcon = 'Christmas tree, with a snowflake';
  await field.fill(withIcon);
  await suggestions.getByRole('button', { name: 'Replace christmas tree with christmas tree icon' }).click();
  h.assert.equal((await state()).text, '[icon:line/christmas-tree], with a snowflake');
  await suggestions.getByLabel('Icon library and style').selectOption('solid');
  await suggestions.getByRole('button', { name: 'Replace snowflake with snowflake icon' }).click();
  h.assert.equal((await state()).text, '[icon:line/christmas-tree], with a [icon:solid/snowflake]');
  await page.locator('[data-cid="mode"] [data-v="pictures"]').click();
  await field.fill('A snowflake!');
  await suggestions.getByRole('button', { name: 'Replace snowflake with snowflake icon' }).click();
  h.assert.equal((await state()).text, 'A [icon:line/snowflake]!');
  const render = await page.evaluate(async () => {
    const W = window.LE.wordart;
    const renders = [];
    const native = CanvasRenderingContext2D.prototype.drawImage;
    let calls = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image instanceof HTMLImageElement && image.src.startsWith('blob:')) calls++;
      return native.call(this, image, ...args);
    };
    try {
      for (const mode of ['poster', 'pictures']) {
        calls = 0;
        const text = mode === 'poster' ? '*One [icon:line/snowflake]*' : '[icon:line/snowflake]';
        const spec = await W.spec('rebus', { mode, text, ink: '#0055FF', paper: '#FFFFFF', accent: '#FF0000', titleOn: false });
        await W.render(spec, { size: 420 });
        renders.push(calls > 0);
      }
    } finally { CanvasRenderingContext2D.prototype.drawImage = native; }
    return renders;
  });
  h.assert(render.every(Boolean), 'both modes paint the actual external SVG raster');
  h.assert.noErrors(page);
};

cases['Rebus designer shows poster choices first on a phone and switches to editing'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=rebus-designer', 'phone');
  await page.waitForSelector('.sxwa-frame.is-on');
  h.assert(await page.isVisible('.sxwa-looks [data-id="type-notes"]'), 'poster templates are visible on opening');
  const bounds = await page.locator('.sxwa').evaluate((root) => ({ overflow: root.scrollWidth - root.clientWidth, tab: root.dataset.tab }));
  h.assert.equal(bounds.tab, 'library', 'Library is the opening tab on mobile');
  h.assert(bounds.overflow <= 1, 'maker fits a 390 px viewport');
  await page.click('.sx-lab-tabs [data-tab="settings"]');
  await page.fill('.sxwa-words', '*Fresh*\nWORDS [spark]');
  await page.waitForFunction(() => LEStudioPanels._wordartlab.live().state().spec.text.includes('WORDS [spark]'));
  h.assert.noErrors(page);
};

cases['phone: the Word art studio fits a 390 px screen, the words show at once and its tabs switch'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-sticker', 'phone');
  await page.waitForSelector('.sx-modal-card.sxwa-card .sxwa-frame.is-on', { timeout: 30000 });
  h.assert(await page.isVisible('.sxwa-words'), 'the words box is on screen when the studio opens');
  const box = await page.locator('.sxwa-words').boundingBox();
  h.assert(box && box.y + 40 < 844, 'the words box is above the fold (' + (box && Math.round(box.y)) + ')');
  const wide = await page.evaluate(() => { const w = document.querySelector('.sx-lab'); return w.scrollWidth - w.clientWidth; });
  h.assert(wide <= 1, 'no sideways scroll inside the studio (' + wide + ' px)');
  const stageTop = await page.evaluate(() => document.querySelector('.sx-lab-stage').getBoundingClientRect().top);
  await page.click('.sx-lab-tabs [data-tab="library"]');
  h.assert(await page.isVisible('.sxwa-styles .sx-lab-tile'), 'Library shows the styles');
  await page.locator('.sxwa-looks .sx-lab-tile').first().scrollIntoViewIfNeeded();
  h.assert(await page.isVisible('.sxwa-looks .sx-lab-tile'), 'Library shows the looks');
  const lib = await page.evaluate(() => ({ stage: document.querySelector('.sx-lab-stage').getBoundingClientRect().top, lib: document.querySelector('.sx-lab-lib').getBoundingClientRect().top }));
  h.assert(lib.lib > lib.stage && Math.abs(lib.stage - stageTop) < 2, 'the stage stays on top, the library under it');
  await page.click('.sx-lab-tabs [data-tab="settings"]');
  h.assert(await page.isVisible('.sxwa-words'), 'Settings shows the words again');
  h.assert(await page.isVisible('.sxwa-add'), 'Add to design stays on screen');
  h.assert.noErrors(page);
};

cases['desktop: the words box is visible and focused on open, and a selected text layer fills it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await page.evaluate(() => { window.LEStudio.addText({ text: 'Summer fair' }); });
  await page.evaluate(() => window.LEStudio.cmd('wordArt:neon'));
  await waitDrawn(page);
  h.assert(await page.isVisible('.sxwa-words'), 'the words box is on screen');
  const r = await page.evaluate(() => ({ v: document.querySelector('.sxwa-words').value, focused: document.activeElement === document.querySelector('.sxwa-words'), y: document.querySelector('.sxwa-words').getBoundingClientRect().bottom }));
  h.assert.equal(r.v, 'Summer fair', 'the words come from the selected text layer');
  h.assert(r.focused, 'the words box has the focus');
  h.assert(r.y < 900, 'the words box is above the fold');
  /* the sections, in order: words, font, colours ... */
  const secs = await page.evaluate(() => [...document.querySelectorAll('.sxwa .sx-lab-insp > .sx-lab-sec')].map((d) => d.dataset.sec));
  h.assert.equal(secs.slice(0, 3).join(','), 'words,Font,Colours', 'Your words, then Font, then Colours');
  h.assert.noErrors(page);
};

cases['the dialog: Undo and Redo (buttons and Ctrl+Z), Shuffle and a look keep the words, Escape closes'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-block3d');
  await waitDrawn(page);
  const live = () => page.evaluate(() => window.LEStudioPanels._wordartlab.live().state());
  await page.fill('.sxwa-words', 'HELLO');
  await page.waitForTimeout(500);
  h.assert.equal((await live()).spec.text, 'HELLO', 'typing changes the picture');
  await page.click('.sx-lab-stagebar button:has-text("Shuffle the look")');
  await page.waitForFunction(() => window.LEStudioPanels._wordartlab.live().state().undo >= 2);
  h.assert.equal((await live()).spec.text, 'HELLO', 'Shuffle keeps the words');
  const shuffled = (await live()).spec;
  await page.locator('.sx-lab-stagebar button:has-text("Shuffle the look")').focus();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  h.assert(JSON.stringify((await live()).spec) !== JSON.stringify(shuffled), 'Ctrl+Z undoes the shuffle');
  h.assert.equal((await live()).spec.text, 'HELLO', 'the words are kept');
  await page.click('.sx-lab-stagebar button:has-text("Redo")');
  await page.waitForTimeout(300);
  h.assert.equal(JSON.stringify((await live()).spec), JSON.stringify(shuffled), 'Redo brings the shuffle back');
  await page.click('.sxwa-looks .sx-lab-tile >> nth=3');
  await page.waitForTimeout(300);
  h.assert.equal((await live()).spec.text, 'HELLO', 'a ready-made look keeps the words');
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-modal').hidden), false, 'the dialog is still open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden, null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['all fonts: every style draws a library font and a JustEdit original, and other scripts do not break it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-neon');
  await page.waitForSelector('.sxwa-frame.is-on', { timeout: 30000 });
  const res = await page.evaluate(async () => {
    const W = window.LE.wordart, out = [];
    for (const c of W.catalog) {
      const def = await W.load(c.id);
      const keys = W.controls(def, Object.assign({}, def.defaults, { more: true, smallWords: true, mix: true, sub: 'x' })).filter((x) => x && x.type === 'font').map((x) => x.id);
      for (const [fam, text] of [['Lobster', null], ['Loudline', null], ['Jollyhop', 'नमस्ते مرحبا Привет']]) {
        const sp = Object.assign({}, def.defaults);
        keys.forEach((k) => { sp[k] = fam; });
        if (c.id === 'brush') sp.hand = 'font';
        if (text) sp.text = text;
        try {
          const cv = await W.render(W.clean(def, sp), { size: 260 });
          out.push({ id: c.id, fam, keys: keys.length, ink: !!W.inkBox(cv), loaded: document.fonts.check('16px "' + fam + '"'), face: W.face(fam, {}, 'Anton', 'heavy').family });
        } catch (e) { out.push({ id: c.id, fam, err: e.message }); }
      }
    }
    return out;
  });
  res.forEach((r) => {
    h.assert(!r.err, r.id + ' with ' + r.fam + ': ' + r.err);
    h.assert(r.keys >= 1, r.id + ' has a font setting');
    h.assert(r.ink, r.id + ' with ' + r.fam + ' draws something');
    h.assert(r.loaded, r.id + ': ' + r.fam + ' was fetched and drawn');
    h.assert.equal(r.face, r.fam, r.fam + ' is used as it is');
  });
  /* the picker in the dialog lists the whole library, originals included, and choosing one redraws */
  await page.click('.sxwa-sec-font .sx-lab-font');
  await page.waitForSelector('.sxwa-sec-font .sx-lab-fontitem');
  const n = await page.locator('.sxwa-sec-font .sx-lab-fontitem').count();
  h.assert(n > 250, 'the font list has the whole library (' + n + ')');
  await page.fill('.sxwa-sec-font input[type="search"]', 'Wideshout');
  await page.waitForTimeout(300);
  await page.click('.sxwa-sec-font .sx-lab-fontitem >> nth=0');
  await page.waitForFunction(() => window.LEStudioPanels._wordartlab.live().state().spec.font === 'Wideshout');
  h.assert.noErrors(page);
};

cases['all shapes: Words in a shape lists every source and fills a shape from each group with words'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-shapefit');
  await waitDrawn(page);
  await page.waitForFunction(() => { const e = document.querySelector('.sxwa-shapepick'); return !!e && /Icons/.test(e.textContent); }, null, { timeout: 30000 });
  const chips = await page.evaluate(() => [...document.querySelectorAll('.sxwa-shapepick .sx-lab-chip')].map((b) => b.textContent));
  h.assert.equal(chips.join(','), 'All,Drawn,Basic,Frames,Generated,Icons', 'the shape picker groups every source');
  const res = await page.evaluate(async () => {
    const W = window.LE.wordart, T = W.get('shapefit').tools, L = await T.library(), g = {}, fills = [];
    L.forEach((x) => { g[x.group] = (g[x.group] || 0) + 1; });
    const picks = ['heart', 'make:blob', 'el:ring', 'frame:puzzle-3x3-gap', 'frame:tiles-dots', 'gen:cool:flower-3', 'gen:gear', 'icon:smiley', 'icon:house'];
    for (const id of picks) {
      const it = L.find((x) => x.id === id);
      if (!it) { fills.push({ id, missing: true }); continue; }
      const spec = Object.assign({}, W.get('shapefit').defaults, { style: 'shapefit', text: 'BE KIND WORK HARD STAY HUMBLE' }, T.pickPatch(it));
      await W.render(spec, { size: 400 });
      const lay = T.dbg(), solid = lay.geo.solids.reduce((a, s) => a + (s[2] - s[0]) * (s[3] - s[1]), 0);
      const rows = lay.plan.rows.length, minH = Math.min(...lay.plan.rows.map((r) => r.y1 - r.y0)) / Math.max(lay.M.mw, lay.M.mh);
      fills.push({ id, cells: lay.geo.cells.length, rows, solid: solid / lay.M.area, minH, len: (it.path || '').length });
    }
    return { g, fills };
  });
  h.assert(res.g.Drawn >= 23, 'Drawn: the twenty outlines, two made shapes and draw your own (' + res.g.Drawn + ')');
  h.assert(res.g.Basic >= 25, 'Basic: the Elements shapes (' + res.g.Basic + ')');
  h.assert.equal(res.g.Frames, 46, 'Frames: every photo frame shape');
  h.assert(res.g.Generated >= 60, 'Generated: the shape generator (' + res.g.Generated + ')');
  h.assert(res.g.Icons >= 100, 'Icons: solid icons (' + res.g.Icons + ')');
  res.fills.forEach((f) => {
    h.assert(!f.missing, f.id + ' is in the library');
    h.assert(f.cells >= 2 && f.rows >= 2, f.id + ' is filled with rows of words (' + f.cells + ' cells)');
    h.assert(f.solid < 0.2, f.id + ' has no big empty parts (' + Math.round(f.solid * 100) + '% solid)');
    h.assert(f.minH > 0.02, f.id + ' keeps a readable line height');
    h.assert(f.len <= 4000, f.id + ' fits in the spec');
  });
  /* picking a library shape in the dialog: the spec carries its outline, so it reopens the same */
  await page.click('.sxwa-shapepick .sx-lab-chip:has-text("Icons")');
  await page.click('.sxwa-shapepick .sx-lab-shape >> nth=0');
  await page.waitForFunction(() => /^icon:/.test(window.LEStudioPanels._wordartlab.live().state().spec.shape));
  const sp = await page.evaluate(() => window.LEStudioPanels._wordartlab.live().state().spec);
  h.assert(sp.shapePath.length > 20 && sp.source === 'ready', 'the outline is kept in the spec');
  h.assert.noErrors(page);
};

module.exports = cases;

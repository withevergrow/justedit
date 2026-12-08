/* Text layout library (Text panel): assets/js/le-studio-textlayouts.js, data assets/data/text-layouts.json
   (built by scripts/build-text-layouts.js). */
const fs = require('fs');
const path = require('path');
const cases = {};

async function textPanel(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.openPanel(page, 'text');
  await page.waitForSelector('.tl-lib .tl-card', { timeout: 20000 });
  return page;
}
const groupOf = (page) => page.evaluate(() => { const ls = window.LEStudio.scene.layers(); const g = ls.find((l) => l.type === 'group'); return g ? { g, kids: ls.filter((l) => l.groupId === g.id) } : null; });

cases['panel opens with the library: Popular open, every other group folded, help ids on every option'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  const r = await page.evaluate(() => {
    const lib = document.querySelector('.tl-lib');
    const folds = [...lib.querySelectorAll('details.le-fold')];
    return {
      popular: lib.querySelectorAll('.tl-browse > .tl-grid .tl-card').length,
      folds: folds.length, open: folds.filter((d) => d.open).length,
      foldIds: folds.map((d) => d.getAttribute('data-le-fold')),
      help: [...lib.querySelectorAll('[data-le-help]')].map((n) => n.getAttribute('data-le-help')),
      unlabelled: [...lib.querySelectorAll('.tl-card')].filter((b) => !b.getAttribute('aria-label') || !b.getAttribute('data-le-help')).length,
      count: lib.querySelector('.tl-n').textContent,
      afterAdd: !!document.querySelector('.sx-text-add ~ .pk-sticky + .tl-lib'),
      combos: document.querySelectorAll('.sx-combo').length
    };
  });
  h.assert(r.popular >= 10, 'popular cards: ' + r.popular);
  h.assert(r.folds >= 20 && r.open === 0, 'groups folded: ' + r.folds + ' open ' + r.open);
  h.assert(r.foldIds.every((id) => /^text-layouts-[a-z]+$/.test(id)), 'fold ids');
  h.assert(r.unlabelled === 0, 'every card has a label and a help id');
  h.assert(/^\d{3} layouts$/.test(r.count) && parseInt(r.count, 10) >= 240, 'count: ' + r.count);
  h.assert(r.afterAdd && r.combos >= 12, 'library sits under the add buttons and the sticky search; the older combinations stay');
  const help = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets', 'data', 'help', 'text.json'), 'utf8'));
  const missing = [...new Set(r.help)].filter((id) => !help[id] || !help[id].title || !help[id].short || !help[id].long);
  h.assert(missing.length === 0, 'help text for: ' + missing.join(', '));
  /* A fold fills when opened; cards draw a real preview (not a blank canvas). */
  await page.locator('details[data-le-fold="text-layouts-luxury"] > summary').click();
  await page.waitForSelector('details[data-le-fold="text-layouts-luxury"] .tl-card');
  await page.waitForTimeout(1500);
  const ink = await page.evaluate(() => {
    const cv = document.querySelector('details[data-le-fold="text-layouts-luxury"] .tl-card canvas');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 200 && d[i + 1] < 200 && d[i + 2] < 200) dark++;
    return { dark, area: cv.width * cv.height };
  });
  /* Ink relative to the card's size: the cards sit inside a fold card now (UI audit, Nov 2026), so they are a little smaller. */
  h.assert(ink.dark > ink.area * 0.008, 'preview has ink: ' + JSON.stringify(ink));
  h.assert.noErrors(page);
};

cases['a layout inserts centred as one selected group of editable text, and one undo removes it'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  await page.locator('.tl-card[data-tl="hl-classic"]').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'group'), null, { timeout: 15000 });
  const r = await groupOf(page);
  h.assert(r.g.name === 'Classic hierarchy', 'group named after the layout: ' + r.g.name);
  h.assert(r.kids.length === 3 && r.kids.every((l) => l.type === 'text' && l.text && l.font), 'three text layers');
  h.assert(r.kids.some((l) => l.font === 'Inter Tight' && l.weight === 800), 'headline keeps its font and weight');
  const cx = r.g.x + r.g.w / 2, cy = r.g.y + r.g.h / 2;
  h.assert(Math.abs(cx - 540) < 3 && Math.abs(cy - 540) < 3, 'centred: ' + cx + ',' + cy);
  h.assert(r.g.x >= 0 && r.g.x + r.g.w <= 1080 && r.g.w > 500, 'scaled to the page: ' + r.g.w);
  const sel = await h.selection(page);
  h.assert(sel.length === 1 && sel[0] === r.g.id, 'the group is selected');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 0);
  await page.evaluate(() => window.LEStudio.scene.redo());
  h.assert.equal((await h.layers(page)).length, 4);
  h.assert.noErrors(page);
};

cases['every layout validates: sanitiser keeps all of them unchanged and refuses unsafe files'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  const raw = JSON.parse(fs.readFileSync(path.join(h.ROOT, 'assets', 'data', 'text-layouts.json'), 'utf8'));
  h.assert(raw.layouts.length >= 240, 'at least 240 layouts: ' + raw.layouts.length);
  const r = await page.evaluate(async (raw) => {
    const TL = window.LETextLayouts;
    await TL.load();
    const s = TL.sanitize(raw);
    const groups = {};
    s.layouts.forEach((l) => { groups[l.group] = (groups[l.group] || 0) + 1; });
    const fonts = {};
    s.layouts.forEach((l) => l.layers.forEach((x) => { if (x.font) fonts[x.font] = 1; }));
    const unknown = Object.keys(fonts).filter((f) => !window.LE.fonts.find(f));
    const poisoned = TL.sanitize('{"format":"localeditor-text-layouts","version":1,"groups":[],"layouts":[{"__proto__":{"x":1}}]}');
    const wrong = TL.sanitize({ format: 'something-else', version: 1, layouts: [] });
    const mixed = TL.sanitize({ format: 'justedit-text-layouts', version: 1, groups: [{ id: 'g', name: 'G' }], layouts: [
      { id: 'ok', group: 'g', layers: [{ t: 'text', text: 'Hi', font: 'No Such Font', size: 1e9, c: 'javascript:alert(1)' }, { t: 'script', x: 1 }] },
      { id: 'BAD id', group: 'g', layers: [{ t: 'text', text: 'x' }] }] });
    const m = mixed.layouts[0];
    return { ok: s.ok, issues: s.issues, n: s.layouts.length, groups, unknown, poisoned: poisoned.ok, wrong: wrong.ok,
      mixedN: mixed.layouts.length, mixedLayer: m && m.layers.length === 1 && m.layers[0].font === 'Inter' && m.layers[0].size === 1200 && m.layers[0].c === 'ink', polluted: ({}).x === 1 };
  }, raw);
  h.assert(r.ok && r.issues.length === 0, 'no issues: ' + r.issues.slice(0, 5).join(' | '));
  h.assert.equal(r.n, raw.layouts.length);
  h.assert(Object.keys(r.groups).length >= 20 && Object.values(r.groups).every((n) => n >= 10), 'groups: ' + JSON.stringify(r.groups));
  h.assert(r.unknown.length === 0, 'fonts in the library: ' + r.unknown.join(', '));
  h.assert(!r.poisoned && !r.wrong && !r.polluted, 'unsafe or foreign files are refused');
  h.assert(r.mixedN === 1 && r.mixedLayer, 'bad layers and ids are dropped, values clamped and fonts replaced');
  /* Every Latin layout fits its own boxes with its real fonts (nothing has to shrink). */
  const over = await page.evaluate(async () => {
    const TL = window.LETextLayouts, out = [];
    for (const l of TL.list()) { await TL.fonts(l); const a = TL.audit(l); if (a.length) out.push(l.id + ': ' + a.map((x) => x.text).join(' / ')); }
    return out;
  });
  h.assert(over.length === 0, 'lines wider than their box: ' + over.slice(0, 5).join(' | '));
};

cases['round trip: an inserted layout survives the project sanitiser and the open format'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  await page.evaluate(() => window.LETextLayouts.insert(window.LEStudio, 'bg-seal-premium'));
  await h.need(page, 'design');
  const r = await page.evaluate(async () => {
    const S = window.LEStudio;
    S.syncProject();
    const v = window.LE.project.validate(JSON.parse(JSON.stringify(S.S.project)));
    const text = window.LE.design.stringify(v.project, { images: 'none' }).text;
    const back = await window.LE.design.parse(text);
    const pick = (ls) => ls.filter((l) => l.type !== 'group').map((l) => [l.type, l.text || l.shape, l.font || '', Math.round(l.size || 0), Math.round((l.letterSpacing || 0) * 10), !!l.uppercase, Math.round(l.curve || 0), l.color || (l.fill && l.fill.color) || (l.stroke && l.stroke.color) || ''].join('|'));
    return { ok: back.ok, a: pick(S.scene.layers()), b: back.ok ? pick(back.project.pages[0].layers) : [], curved: S.scene.layers().filter((l) => l.curve).length };
  });
  h.assert(r.ok, 'parses');
  h.assert(r.curved === 2, 'two curved lines: ' + r.curved);
  h.assert.equal(JSON.stringify(r.b), JSON.stringify(r.a));
  h.assert.noErrors(page);
};

cases['apply to selected text: your words in the layout, in place, one undo'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  const ids = await h.addLayers(page, [{ type: 'text', text: 'Hello there', font: 'Inter', size: 64, x: 100, y: 700, w: 600, h: 80 }]);
  await h.select(page, ids);
  await page.waitForTimeout(300);
  h.assert.equal(await page.locator('.tl-swap').count(), 0, 'no switch: with text selected a layout restyles it by itself');
  await page.locator('.tl-card[data-tl="lux-maison"]').first().click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'group'), null, { timeout: 15000 });
  const r = await groupOf(page);
  const all = await h.layers(page);
  h.assert(!all.some((l) => l.id === ids[0]), 'old text replaced');
  const big = r.kids.filter((l) => l.type === 'text').sort((a, b) => b.size - a.size)[0];
  h.assert(big.text === 'Hello there' && big.font === 'Cormorant Garamond' && big.uppercase, 'words moved into the wordmark: ' + big.text);
  h.assert(r.g.y + r.g.h / 2 > 600, 'kept near the old text: ' + Math.round(r.g.y));
  h.assert(await page.locator('.pk-toast button:has-text("Undo"), .sx-toast button:has-text("Undo")').count() >= 1, 'the message offers Undo');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const back = await h.layers(page);
  h.assert(back.length === 1 && back[0].id === ids[0], 'one undo restores the original text');
  h.assert.noErrors(page);
};

cases['search by mood, and colours follow a dark page and the brand kit'] = async ({ browser, base, h }) => {
  const page = await textPanel(h, browser, base);
  await page.fill('.tl-search input', 'wedding');
  await page.waitForSelector('.tl-results:not([hidden]) .tl-card');
  const hits = await page.$$eval('.tl-results .tl-card', (b) => b.map((x) => x.getAttribute('data-tl')));
  h.assert(hits.length >= 10 && hits.filter((id) => /^wd-/.test(id)).length >= 10, 'wedding results: ' + hits.length);
  await page.locator('.tl-mood', { hasText: 'Hindi' }).click();
  await page.waitForTimeout(400);
  const hindi = await page.$$eval('.tl-results .tl-card', (b) => b.map((x) => x.getAttribute('data-tl')));
  h.assert(hindi.length >= 5 && hindi.some((id) => /^ml-/.test(id)), 'Hindi mood: ' + hindi.join(','));
  const r = await page.evaluate(async () => {
    const S = window.LEStudio, TL = window.LETextLayouts;
    S.scene.setBackground({ type: 'color', color: '#111114' });
    await TL.insert(S, 'hl-serif-sans');
    const dark = S.scene.layers().filter((l) => l.type === 'text').map((l) => l.color);
    await window.LE.project.saveBrandKit({ name: 'Test', colors: ['#0B3D2E', '#E4572E', '#F4F1EA'] });
    await TL.reloadKit();
    const light = TL.palette(S, TL.data.byId['hl-left-rule'], { paper: '#FFFFFF', brand: true });
    return { dark, light };
  });
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3; };
  h.assert(r.dark.every((c) => lum(c) > 150), 'light ink on a dark page: ' + r.dark.join(','));
  h.assert(r.light.accent === '#E4572E' && r.light.ink === '#0B3D2E', 'brand kit accent and ink: ' + JSON.stringify(r.light));
  h.assert.noErrors(page);
};

cases['phone: the library fits 390 and 360 px without sideways scroll'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await textPanel(h, browser, base, vp);
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    const w = await page.$eval('.tl-card', (b) => b.getBoundingClientRect().width);
    h.assert(w > 120, vp + ': cards are a usable size: ' + w);
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;

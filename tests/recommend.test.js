/* Suggestions engine (assets/js/le-recommend.js, LE.recommend) and where it shows: the Elements home's "Suggested for this
   design", the no-results state, its own page, a text's "Suggestions" action. The evaluation runs every design in
   tests/fixtures/recommend/designs.json and reports precision at 10 (a suggestion is on-topic when its name, tags or category
   hold one of the design's expected words); none of the top 10 may hold an avoided word (no Christmas trees on a coffee menu).
   The season is mocked to July (no holiday shelf). */
'use strict';
const fs = require('fs');
const path = require('path');
const cases = {};
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'recommend', 'designs.json'), 'utf8')).designs;

async function studio(h, browser, base, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date('2026-07-10T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-studio-recent-el'); localStorage.removeItem('le-rec-hidden'); localStorage.removeItem('le-rec-recolour'); } catch (e) {} });
  await page.evaluate(() => LE.modules.need('recommend'));
  return page;
}
/* Puts a fixture design on the page (the page is emptied first). */
async function build(page, f) {
  await page.evaluate((f) => {
    const c = window.LEStudio;
    c.scene.remove(c.scene.layers().filter((l) => !l.groupId).map((l) => l.id));
    c.scene.setBackground({ type: 'color', color: f.bg || '#ffffff' });
    let y = 120;
    (f.texts || []).forEach((t) => { c.addText({ text: t[0], size: t[1], color: t[2], font: t[3] || 'Inter', weight: t[4] || 400 }, { x: 540, y: y }); y += t[1] * 1.6; });
    (f.shapes || []).forEach((s) => { const id = c.addShape(s[0]); if (id) c.patch(id, { fill: { type: 'solid', color: s[1] } }); });
    c.scene.select([]);
    LE.recommend.clear();
  }, f);
}
function onTopic(text, words) {
  const toks = new Set(String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).flatMap((w) => [w, w.replace(/(es|s)$/, '')]));
  return words.some((w) => toks.has(w) || toks.has(w.replace(/(es|s)$/, '')));
}
async function evaluate(page, f) {
  await build(page, f);
  const r = await page.evaluate(async () => {
    const t0 = performance.now();
    const res = await LE.recommend.suggest(window.LEStudio, { n: 10 });
    const ms = performance.now() - t0;
    const t1 = performance.now();
    await LE.recommend.suggest(window.LEStudio, { n: 10 });
    return res && { ms, warm: performance.now() - t1, items: res.items.map((x) => ({ key: x.key, cat: x.cat, text: x.text, reason: x.reason, colour: x.colour })), themes: res.context.themes.map((t) => t.id), style: res.context.styleTop, palette: res.context.palette.map((p) => p.role + ':' + p.hex), groups: res.groups.map((g) => g.text) };
  });
  if (!r) return { id: f.id, p10: 0, items: [], ms: 0 };
  const top = r.items.slice(0, 10);
  const hits = top.filter((x) => onTopic(x.text, f.expect));
  const bad = top.filter((x) => onTopic(x.text, f.avoid));
  return { id: f.id, p10: top.length ? hits.length / top.length : 0, n: top.length, bad: bad.map((x) => x.key), miss: top.filter((x) => !onTopic(x.text, f.expect)).map((x) => x.key + (process.env.TEST_VERBOSE ? '[' + x.reason + ']' : '')), cats: new Set(top.map((x) => x.cat)).size, maxCat: Math.max(...Object.values(top.reduce((o, x) => { o[x.cat] = (o[x.cat] || 0) + 1; return o; }, {}))), ms: Math.round(r.ms), warm: r.warm, themes: r.themes, style: r.style, groups: r.groups, keys: top.map((x) => x.key) };
}

cases['evaluation: every fixture design gets on-topic, varied suggestions (precision at 10), never another holiday, within the time budget'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const rows = [];
  for (const f of FIX) rows.push(await evaluate(page, f));
  const avg = rows.reduce((m, r) => m + r.p10, 0) / rows.length;
  console.log('      precision@10 per fixture:');
  rows.forEach((r) => console.log('        ' + r.id.padEnd(16) + ' ' + r.p10.toFixed(2) + '  (' + r.n + ' items, ' + r.cats + ' kinds, ' + r.ms + ' ms cold; themes ' + (r.themes || []).join('+') + ', ' + r.style + ')' + (r.miss && r.miss.length ? '  off: ' + r.miss.join(' ') : '')));
  console.log('      mean precision@10: ' + avg.toFixed(3));
  rows.forEach((r) => {
    h.assert(r.n >= 8, r.id + ': at least 8 suggestions, got ' + r.n);
    h.assert(r.p10 >= 0.5, r.id + ': precision@10 ' + r.p10.toFixed(2) + ' (' + r.keys.join(' ') + ')');
    h.assert(!r.bad.length, r.id + ': nothing from another holiday or topic: ' + r.bad.join(' '));
    h.assert(r.cats >= 3, r.id + ': at least three kinds of element: ' + r.keys.join(' '));
    h.assert(r.maxCat <= 4, r.id + ': no kind takes over the list: ' + r.keys.join(' '));
    h.assert(new Set(r.keys).size === r.keys.length, r.id + ': no repeats');
    h.assert(r.warm < 20, r.id + ': the second ask comes from the cache (' + r.warm.toFixed(1) + ' ms)');
  });
  h.assert(avg >= 0.75, 'mean precision@10 ' + avg.toFixed(3));
  const coffee = rows.find((r) => r.id === 'coffee-menu');
  h.assert(coffee.keys.some((k) => /coffee|cup|mug|bean|croissant/.test(k)), 'a coffee menu gets coffee things: ' + coffee.keys.join(' '));
  h.assert(coffee.keys.every((k) => !/christmas|xmas|tree|santa/.test(k)), 'and no Christmas trees');
  h.assert(rows.find((r) => r.id === 'wedding').style === 'elegant', 'the wedding reads as elegant');
  h.assert(rows.find((r) => r.id === 'birthday').themes.includes('birthday'), 'the birthday is a birthday');
  h.assert(rows.find((r) => r.id === 'christmas-sale').themes.includes('christmas'), 'the Christmas sale is Christmas');
  h.assert(rows.find((r) => r.id === 'christmas-sale').keys.some((k) => /^xmas:/.test(k)), 'and gets the holiday collection');
  rows.filter((r) => r.id !== 'christmas-sale').forEach((r) => h.assert(!r.keys.some((k) => /^xmas:/.test(k)), r.id + ': no holiday collection outside the season\'s designs'));
  const cold = rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  console.log('      median cold compute: ' + cold + ' ms');
  h.assert(cold < 2500, 'a cold run stays quick: median ' + cold + ' ms');
  h.assert.noErrors(page);
};

cases['understanding: weighted words (headline first), themes, style, a palette with roles, every page and the photos\' colours'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.addText({ text: 'Summer Sale', size: 140, color: '#E11D48', font: 'Anton', weight: 800 });
    c.addText({ text: 'Fresh lemonade at the beach kiosk', size: 30, color: '#1F2937' });
    const id = c.addShape('rectangle'); c.patch(id, { fill: { type: 'solid', color: '#FACC15' } });
    c.scene.setBackground({ type: 'color', color: '#FFFFFF' });
    /* a photo: a canvas that is mostly teal */
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#0D9488'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#F97316'; g.fillRect(0, 0, 16, 16);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    await c.addFiles([new File([blob], 'beach-holiday-07.png', { type: 'image/png' })]);
    await new Promise((res) => setTimeout(res, 400));
    const ctx = LE.recommend.context(c);
    return { terms: ctx.terms.map((t) => t.w + ':' + t.k), themes: ctx.themes.map((t) => t.id), style: ctx.style, top: ctx.styleTop, palette: ctx.palette, images: ctx.counts.images };
  });
  h.assert(/^summer:|^sale:/.test(r.terms[0]) && r.terms.slice(0, 2).some((t) => /^sale:/.test(t)), 'the headline words lead: ' + r.terms.join(' '));
  const k = (w) => Number((r.terms.find((t) => t.startsWith(w + ':')) || ':0').split(':')[1]);
  h.assert(k('sale') > k('lemonade'), 'a headline word outweighs a body word');
  h.assert(r.themes.includes('sale') && r.themes.includes('summer'), 'themes: ' + r.themes);
  h.assert(r.top === 'bold', 'Anton at 800 reads bold: ' + JSON.stringify(r.style));
  const roles = r.palette.map((p) => p.role);
  h.assert(r.palette.length >= 4 && r.palette.length <= 6, 'four to six colours: ' + JSON.stringify(r.palette));
  ['background', 'primary', 'accent', 'text'].forEach((x) => h.assert(roles.includes(x), 'a ' + x + ' colour: ' + JSON.stringify(r.palette)));
  h.assert.equal(r.images, 1, 'the photo counts');
  h.assert(r.palette.some((p) => /^#0[cd]9[0-9a-f]8[0-9a-f]$/i.test(p.hex) || p.hex.toLowerCase() === '#0d9488'), 'the photo\'s teal is in the palette: ' + JSON.stringify(r.palette));
  /* a second page counts too */
  const two = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.scene.remove(c.scene.layers().map((l) => l.id));
    c.addText({ text: 'Wedding', size: 120, font: 'Great Vibes' });
    c.cmd('addPage');
    await new Promise((res) => setTimeout(res, 200));
    c.addText({ text: 'Reception dinner', size: 60 });
    const ctx = LE.recommend.context(c);
    return { pages: ctx.pages, terms: ctx.terms.map((t) => t.raw) };
  });
  h.assert(two.pages === 2 && two.terms.includes('wedding') && two.terms.includes('reception'), 'every page is read: ' + JSON.stringify(two));
  h.assert.noErrors(page);
};

cases['colour fit: harmonious colours score above clashing ones, and the ranking follows it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const R = LE.recommend, warm = ['#C2410C', '#FDBA74', '#FFF7ED', '#7C2D12'];
    return {
      same: R.colourFit(['#C2410C'], warm), near: R.colourFit(['#EA580C'], warm), analog: R.colourFit(['#D97706'], warm),
      comp: R.colourFit(['#0E7490'], warm), clash: R.colourFit(['#7C3AED'], warm), neon: R.colourFit(['#22FF00'], warm),
      unknown: R.colourFit([], warm), svg: R.svgColours('<svg><path fill="#ff0000"/><path fill="#ff0000"/><circle stroke="#00f"/></svg>').map((x) => x.hex)
    };
  });
  h.assert(r.same > 0.95 && r.near > r.clash && r.analog > r.clash && r.comp > r.clash && r.near > r.neon, 'fit order: ' + JSON.stringify(r));
  h.assert.equal(r.unknown, 0.5, 'unknown colours are neutral');
  h.assert.equal(r.svg.join(','), '#ff0000,#0000ff', 'colours read from SVG markup, most used first');
  /* End to end: on an orange design, the fixed-colour suggestions that made the list fit better than the ones left out */
  await build(page, { bg: '#FFF7ED', texts: [['Autumn harvest', 120, '#9A3412', 'Fraunces', 700]], shapes: [['ellipse', '#EA580C'], ['blob', '#FDBA74']] });
  const d = await page.evaluate(async () => { LE.recommend.recolour(false); const res = await LE.recommend.suggest(window.LEStudio, { n: 10 }); return res.debug; });
  h.assert(d.fixedFitTop != null && d.fixedFitRest != null && d.fixedFitTop >= d.fixedFitRest, 'the colour fit of what was picked beats what was left: ' + JSON.stringify(d));
  h.assert.noErrors(page);
};

cases['Elements home: "Suggested for this design" right after Recently used, groups with reasons, painted from the cache in under 150 ms, live updates'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => localStorage.setItem('le-studio-recent-el', JSON.stringify([{ kind: 'shape', id: 'star' }])));
  await build(page, FIX.find((f) => f.id === 'coffee-menu'));
  await page.evaluate(() => LE.modules.need('elements'));
  await page.evaluate(() => LE.recommend.suggest(window.LEStudio, { n: 8 }));
  const t = await page.evaluate(async () => {
    const t0 = performance.now();
    window.LEStudio.openPanel('elements');
    for (;;) {
      if (document.querySelector('#sx-panel-body .el-sec-recs:not([hidden]) .el-item')) break;
      if (performance.now() - t0 > 8000) return -1;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { open: performance.now() - t0, paint: LE.recommend.stats().paint };
  });
  console.log('      first paint after opening Elements: ' + Math.round(t.open) + ' ms (section ' + t.paint + ' ms)');
  h.assert(t !== -1 && t.paint < 150, 'the section paints from the cache in under 150 ms: ' + JSON.stringify(t));
  h.assert(t.open < 600, 'tiles on screen soon after Elements opens: ' + JSON.stringify(t));
  const r = await page.evaluate(() => {
    const body = document.getElementById('sx-panel-body');
    const order = ['.el-sec-recent', '.el-sec-recs', '.el-sec-tiles', '.el-sec-cats'].map((s) => body.querySelector('.el-main > ' + s));
    const sec = body.querySelector('.el-sec-recs');
    return {
      inOrder: order.every(Boolean) && order.every((n, i) => !i || (order[i - 1].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)),
      title: sec.querySelector('h3').textContent, why: sec.querySelector('.el-why').textContent,
      chips: [...sec.querySelectorAll('.el-rchip')].map((x) => x.textContent), n: sec.querySelectorAll('.el-item').length,
      ids: [...sec.querySelectorAll('.el-item')].map((b) => b.getAttribute('data-el-id')),
      small: [...sec.querySelectorAll('.el-item, .el-rec-acts button')].filter((b) => b.getBoundingClientRect().height < 28).length
    };
  });
  h.assert(r.inOrder, 'Recently used, Suggested for this design, the tiles, the rows');
  h.assert.equal(r.title, 'Suggested for this design');
  h.assert(r.chips.length >= 1 && r.chips.some((x) => /coffee|espresso|latte|menu|cappuccino|croissant/i.test(x)), 'a reason per group: ' + r.chips.join(' | '));
  h.assert(/coffee/i.test(r.why) && /colours/.test(r.why), 'says what it read: ' + r.why);
  h.assert(r.n >= 6 && r.n <= 8, 'up to two rows: ' + r.n);
  h.assert(!r.small, 'no tiny targets');
  /* a change to the design brings new suggestions (debounced) */
  await page.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Pizza night', size: 150 }); c.scene.select([]); });
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body .el-sec-recs .el-item')].some((b) => /pizza|cheese|slice/i.test(b.getAttribute('data-el-id') + ' ' + b.getAttribute('aria-label'))), null, { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['adding: a suggestion arrives in the design\'s colours, Original colours puts them back, and the toggle turns it off'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await build(page, { bg: '#FFFFFF', texts: [['Coffee break', 130, '#7C2D12', 'Inter', 800]], shapes: [['rectangle', '#C2410C']] });
  await h.openPanel(page, 'elements');
  await page.waitForSelector('.el-sec-recs:not([hidden]) .el-item[data-el-id^="svg:withicons:"]', { timeout: 20000 });
  const n = (await h.layers(page)).length;
  await page.locator('.el-sec-recs .el-item[data-el-id^="svg:withicons:"]').first().click();
  await page.waitForFunction((k) => window.LEStudio.scene.layers().length === k + 1, n, { timeout: 15000 });
  await page.waitForFunction(() => { const l = window.LEStudio.scene.layers().slice(-1)[0]; return l && /#c2410c|#7c2d12/i.test(l.svg || ''); }, null, { timeout: 8000 });
  const toast = await page.locator('#sx-toast').textContent();
  h.assert(/your colours/i.test(toast) && /Original colours/.test(toast), 'says so, with a way back: ' + toast);
  await page.locator('#sx-toast .sx-toast-act').click();
  await page.waitForFunction(() => { const l = window.LEStudio.scene.layers().slice(-1)[0]; return l && !/#c2410c|#7c2d12/i.test(l.svg || ''); }, null, { timeout: 5000 });
  /* Adjust › Match my colours off: shapes come in their own colour */
  await page.locator('.el-sec-recs .el-rec-adjust').click();
  await page.locator('.el-sec-recs .el-rec-adj .sx-toggle').click();
  h.assert.equal(await page.evaluate(() => LE.recommend.recolour()), false, 'remembered off');
  h.assert.noErrors(page);
};

cases['Not this: a hidden suggestion and a stopped kind stay away (remembered), and come back'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await build(page, FIX.find((f) => f.id === 'birthday'));
  await h.openPanel(page, 'elements');
  await page.waitForSelector('.el-sec-recs:not([hidden]) .el-item[data-rec]', { timeout: 20000 });
  await page.locator('.el-sec-recs .el-rec-adjust').click();
  h.assert.equal(await page.locator('.el-sec-recs .el-rec-adjust').getAttribute('aria-expanded'), 'true');
  const first = await page.locator('.el-sec-recs .el-item[data-rec]').first();
  const key = await first.getAttribute('data-rec');
  h.assert(/^Hide /.test(await first.getAttribute('aria-label')), 'says what a tap does now');
  const n = (await h.layers(page)).length;
  await first.click();
  h.assert.equal((await h.layers(page)).length, n, 'a tap while adjusting hides, it does not add');
  h.assert(await page.evaluate((k) => LE.recommend.hidden().items.includes(k), key), 'remembered');
  const after = await page.evaluate(async () => (await LE.recommend.suggest(window.LEStudio, { n: 10 })).items.map((x) => x.key));
  h.assert(!after.includes(key), 'gone from the suggestions');
  /* stop a whole kind */
  const cat = await page.locator('.el-sec-recs .el-rec-stop').first().getAttribute('data-cat');
  await page.locator('.el-sec-recs .el-rec-stop').first().click();
  const cats = await page.evaluate(async () => (await LE.recommend.suggest(window.LEStudio, { n: 10 })).items.map((x) => x.cat));
  h.assert(!cats.includes(cat), 'no more ' + cat + ': ' + cats);
  await page.waitForSelector('.el-sec-recs .el-rec-reset');
  await page.locator('.el-sec-recs .el-rec-reset').click();
  h.assert.equal(await page.evaluate(() => LE.recommend.hidden().items.length + LE.recommend.hidden().cats.length), 0, 'all back');
  h.assert.noErrors(page);
};

cases['no results: the search and a category page suggest instead of nothing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await build(page, FIX.find((f) => f.id === 'gym'));
  await h.openPanel(page, 'elements');
  await page.waitForSelector('#sx-panel-body .el-cat', { timeout: 20000 });
  await page.fill('#sx-panel-body .el-head input[type=search]', 'zzqxv');
  await page.waitForSelector('.el-empty .el-rec-fallback:not([hidden]) .el-item', { timeout: 20000 });
  const ids = await page.evaluate(() => [...document.querySelectorAll('.el-rec-fallback .el-item')].map((b) => b.getAttribute('data-el-id') + ' ' + b.getAttribute('aria-label')));
  h.assert(ids.length >= 4 && ids.some((x) => /dumbbell|gym|fitness|muscle|kettlebell|timer|weight|heart|sneaker|run/i.test(x)), 'gym things instead: ' + ids.join(' | '));
  h.assert.noErrors(page);
};

cases['a selected text: Suggestions in its toolbar and right-click menu opens a page for its words, with Back'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const id = await page.evaluate(() => { const c = window.LEStudio; const id = c.addText({ text: 'Halloween costume party', size: 100 }); c.scene.select([id]); return id; });
  await page.waitForSelector('#sx-tool [data-cmd="suggestFor"], #sx-tool [data-cmd="tbMore"]');
  const acts = await page.evaluate(() => window.LEStudio.actions(window.LEStudio.sel()).flatMap((g) => g.items).map((i) => i.cmd));
  h.assert(acts.includes('suggestFor'), 'in the right-click menu: ' + acts.join(' '));
  await page.evaluate(() => window.LEStudio.cmd('suggestFor'));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .el-rec-page .el-item', { timeout: 20000 });
  const r = await page.evaluate(() => ({ title: document.querySelector('#sx-panel-head').textContent, read: document.querySelector('.pk-page.is-top .el-rec-read').textContent, ids: [...document.querySelectorAll('.pk-page.is-top .el-rec-page .el-item')].map((b) => b.getAttribute('data-el-id') + ' ' + b.getAttribute('aria-label')) }));
  h.assert(/Suggested for this design/.test(r.title), 'its own page: ' + r.title);
  h.assert(/halloween/i.test(r.read), 'reads the words: ' + r.read);
  h.assert(r.ids.length >= 12 && r.ids.filter((x) => /pumpkin|ghost|bat|witch|skull|spider|halloween|costume|moon|candy|party|mask|hat/i.test(x)).length >= 6, 'Halloween things: ' + r.ids.join(' | '));
  await page.locator('#sx-panel-head .pk-back').click();
  await page.waitForSelector('#sx-panel-body .el-cat');
  h.assert(id, 'text added');
  h.assert.noErrors(page);
};

cases['phone and dark: the section and the page fit at 360 px with 44 px targets'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await page.emulateMedia({ colorScheme: 'dark' });
  await build(page, FIX.find((f) => f.id === 'travel'));
  await h.openPanel(page, 'elements');
  await page.waitForSelector('.el-sec-recs:not([hidden]) .el-item', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('.el-sec-recs').scrollIntoView());
  await page.locator('.el-sec-recs .el-rec-adjust').click();
  const r = await page.evaluate(() => {
    const sec = document.querySelector('.el-sec-recs');
    const small = [...sec.querySelectorAll('.el-item, button, label.sx-toggle')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.className + ' ' + Math.round(b.getBoundingClientRect().height));
    return { small, wide: document.documentElement.scrollWidth > window.innerWidth + 1, over: [...sec.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1).length };
  });
  h.assert(!r.wide && !r.over, 'no sideways scroll');
  h.assert(!r.small.length, '44 px targets: ' + r.small.join(', '));
  await h.noOverflow(page);
  h.assert.noErrors(page);
};

module.exports = cases;

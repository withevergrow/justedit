/* Christmas & winter elements (Elements panel): assets/js/le-studio-xmas.js, data assets/data/xmas/ (built by
   scripts/build-xmas.js). The season is mocked with Playwright's clock, so these pass on any date. */
const fs = require('fs');
const path = require('path');
const cases = {};

const DIR = (h) => path.join(h.ROOT, 'assets', 'data', 'xmas');
const readJson = (h, name) => JSON.parse(fs.readFileSync(path.join(DIR(h), name), 'utf8'));
async function studio(h, browser, base, vp, when) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.clock.setFixedTime(new Date(when || '2026-12-01T10:00:00'));
  await page.evaluate(() => { try { localStorage.removeItem('le-xmas-shelf'); localStorage.removeItem('le-xmas-recent'); } catch (e) {} });
  return page;
}
async function elements(h, page, opts) {
  await h.openPanel(page, 'elements', opts || null);
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 });
}

cases['in season (mocked 1 December) the shelf leads Elements; out of season (mocked July) one entry opens the collection'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', '2026-12-01T10:00:00');
  await elements(h, page);
  await page.waitForSelector('.xm-shelf .xm-tile img[src]', { timeout: 20000 });
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => {
    const body = document.getElementById('sx-panel-body');
    const shelf = body.querySelector('.xm-shelf');
    const bar = body.querySelector('.sx-sticky');
    return {
      tiles: shelf.querySelectorAll('.xm-tile').length, chips: [...shelf.querySelectorAll('.xm-chips .sx-chip')].map((b) => b.textContent),
      first: bar.nextElementSibling === shelf, labelled: [...shelf.querySelectorAll('.xm-tile')].every((b) => b.getAttribute('aria-label') && b.getAttribute('data-le-help')),
      count: shelf.querySelector('.xm-n').textContent
    };
  });
  h.assert.equal(r.tiles, 6, 'six tiles on the shelf');
  h.assert(r.first, 'the shelf is the first thing under the search bar');
  h.assert(r.labelled, 'tiles are labelled and explained');
  h.assert.equal(r.chips.join('|'), 'All styles|Line art|Gold foil|Flat colour|Watercolour|Nordic folk|Hand-drawn|Patterns', 'style chips');
  h.assert(/^\d{3} original elements/.test(r.count), 'count: ' + r.count);
  const days = await page.evaluate(() => ['2026-11-14', '2026-11-15', '2026-12-31', '2027-01-06', '2027-01-07', '2026-07-01'].map((d) => window.LEStudioXmas.inSeason(new Date(d + 'T12:00:00'))));
  h.assert.equal(days.join(','), 'false,true,true,true,false,false', 'season: 15 November to 6 January');
  /* Hide until next season */
  await page.evaluate(() => document.querySelector('.xm-shelf .xm-hide').click());   /* (the first-run coach mark would take a pointer click) */
  await page.waitForTimeout(400);
  const hid = await page.evaluate(() => ({ shelf: !!document.querySelector('.xm-shelf'), entry: !!document.querySelector('#sx-panel-body .xm-entry'), saved: localStorage.getItem('le-xmas-shelf'), panel: window.LEStudio.S.panel, tab: window.LEStudio.S.panelOpts.tab }));
  h.assert(!hid.shelf && hid.entry, 'hidden: the quiet entry instead: ' + JSON.stringify(hid));
  /* Out of season: the module does not even load; one entry opens the collection. */
  const page2 = await studio(h, browser, base, 'desktop', '2026-07-10T10:00:00');
  await elements(h, page2);
  const off = await page2.evaluate(() => ({ shelf: !!document.querySelector('.xm-shelf'), entry: !!document.querySelector('#sx-panel-body .xm-entry'), loaded: window.LE.modules.loaded('xmas') }));
  h.assert(!off.shelf && off.entry, 'out of season: no shelf, one entry');
  h.assert(!off.loaded, 'out of season the module waits until asked');
  await page2.locator('#sx-panel-body .xm-entry').click();
  await page2.waitForSelector('.xm-col .xm-tile img[src]', { timeout: 20000 });
  const col = await page2.evaluate(() => {
    const folds = [...document.querySelectorAll('.xm-col details.le-fold')];
    return { secs: [...document.querySelectorAll('.xm-col .xm-sec .sx-sec-head h3')].map((n) => n.textContent), folds: folds.map((d) => d.getAttribute('data-le-fold')), open: folds.filter((d) => d.open).length, visible: document.querySelectorAll('.xm-col .xm-tile').length, pats: document.querySelectorAll('.xm-col .xm-pat').length };
  });
  h.assert(col.secs.join('|').indexOf('Line art|Gold foil|Flat colour|Watercolour|Nordic folk|Hand-drawn|Patterns') >= 0, 'a section per style: ' + col.secs.join('|'));
  h.assert(col.folds.length === 6 && col.open === 0, 'the rest of each style waits in a closed fold: ' + col.folds.join(','));
  h.assert(col.visible === 36, 'six most-used per style in view: ' + col.visible);
  h.assert.equal(col.pats, 4, 'four patterns in view');
  /* Opening a fold draws its tiles */
  await page2.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await page2.locator('details[data-le-fold="xmas-gold"] > summary .le-fold-t').click({ position: { x: 8, y: 8 } });   /* the title, not its "i" */
  await page2.waitForFunction(() => document.querySelectorAll('details[data-le-fold="xmas-gold"] .xm-tile img[src]').length > 10, null, { timeout: 20000 });
  /* Search finds holiday elements out of season too */
  await page2.evaluate(() => window.LEStudio.openPanel('elements', { q: 'reindeer', tab: 'search' }));
  await page2.waitForSelector('.xm-found .xm-tile', { timeout: 20000 });
  const found = await page2.evaluate(() => [...document.querySelectorAll('.xm-found .xm-tile')].map((b) => b.getAttribute('data-xmas')));
  h.assert(found.length >= 4 && found.every((id) => /reindeer|deer/.test(id)), 'search: ' + found.join(','));
  const help = readJson(h, '../help/xmas.json');
  const ids = await page2.evaluate(() => [...new Set([...document.querySelectorAll('#sx-panel-body [data-le-help^="el.xmas"]')].map((n) => n.getAttribute('data-le-help')))]);
  const missing = ids.filter((id) => !help[id] || !help[id].title || !help[id].short || !help[id].long);
  h.assert(missing.length === 0, 'help for: ' + missing.join(','));
  h.assert.noErrors(page);
  h.assert.noErrors(page2);
};

cases['the collection: 120+ original elements in six styles, tags for each, tidy and sanitiser-safe, every one renders'] = async ({ browser, base, h }) => {
  const ix = readJson(h, 'index.json');
  h.assert(ix.items.length >= 120, 'at least 120 elements: ' + ix.items.length);
  const styles = {};
  ix.items.forEach((it) => { styles[it[1]] = (styles[it[1]] || 0) + 1; });
  h.assert.equal(Object.keys(styles).sort().join(','), 'doodle,flat,folk,gold,line,wash', 'six styles');
  h.assert(Object.keys(styles).every((s) => styles[s] >= 15), 'each style has 15 or more: ' + JSON.stringify(styles));
  h.assert(ix.items.every((it) => String(it[4]).split(' ').length >= 6), 'every element has search tags');
  h.assert(ix.patterns.length >= 8, 'patterns: ' + ix.patterns.length);
  const svg = {};
  ix.styles.forEach((s) => Object.assign(svg, readJson(h, s.id + '.json').svg));
  const top = readJson(h, 'top.json').svg;
  Object.keys(top).forEach((id) => h.assert.equal(top[id], svg[id], 'top.json matches the style file for ' + id));
  const roles = new Set(Object.keys(ix.palettes).reduce((a, k) => a.concat(Object.keys(ix.palettes[k])), []));
  const bad = [];
  ix.items.forEach((it) => {
    const s = svg[it[0]];
    if (!s) { bad.push(it[0] + ': no svg'); return; }
    if (!/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+">/.test(s)) bad.push(it[0] + ': viewBox');
    if (/inkscape|sodipodi|<!--|<text|<image|<script|\son\w+=|xml:space|data-name|<metadata/i.test(s)) bad.push(it[0] + ': cruft or unsafe');
    if (s.length > 16000) bad.push(it[0] + ': ' + s.length + ' bytes');
    const used = (s.match(/data-role="([\w-]+)"/g) || []).map((m) => m.slice(11, -1));
    if (!used.length || used.some((r) => !roles.has(r))) bad.push(it[0] + ': roles ' + used.join(','));
    const ids = (s.match(/\sid="([^"]+)"/g) || []);
    if (new Set(ids).size !== ids.length) bad.push(it[0] + ': duplicate ids');
  });
  h.assert(bad.length === 0, 'problems: ' + bad.slice(0, 8).join(' | '));
  /* In the browser: both sanitisers keep every element (and every role), and each one draws visible ink. */
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(() => window.LE.modules.need('xmas'));
  const res = await page.evaluate(async (all) => {
    const out = { dropped: [], blank: [], roleLoss: [], painted: [] };
    for (const id of Object.keys(all)) {
      const s = all[id];
      const clean = window.LE.project.sanitizeSvg(s);
      if (!clean) { out.dropped.push(id); continue; }
      const n0 = (s.match(/data-role=/g) || []).length, n1 = (clean.match(/data-role=/g) || []).length;
      if (n0 !== n1) out.roleLoss.push(id);
      const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
      [...doc.querySelectorAll('path,g,stop,circle,rect')].forEach((n) => {
        const f = n.getAttribute('fill'), st = n.getAttribute('stroke'), sc = n.getAttribute('stop-color');
        const paints = [f, st, sc].some((v) => v && v !== 'none' && !/^url/.test(v));
        if (paints && !n.getAttribute('data-role')) out.painted.push(id);
      });
      const img = new Image();
      const u = URL.createObjectURL(new Blob([clean], { type: 'image/svg+xml' }));
      await new Promise((r) => { img.onload = r; img.onerror = r; img.src = u; });
      const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96;
      const x = cv.getContext('2d');
      try { x.drawImage(img, 0, 0, 96, 96); } catch (e) { out.blank.push(id + ' (no draw)'); continue; }
      URL.revokeObjectURL(u);
      const d = x.getImageData(0, 0, 96, 96).data;
      let ink = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) ink++;
      if (ink < 60) out.blank.push(id + ' (' + ink + ')');
    }
    return out;
  }, svg);
  h.assert(res.dropped.length === 0, 'sanitiser dropped: ' + res.dropped.join(','));
  h.assert(res.roleLoss.length === 0, 'sanitiser lost roles: ' + res.roleLoss.join(','));
  h.assert(res.painted.length === 0, 'colours without a role: ' + [...new Set(res.painted)].slice(0, 6).join(','));
  h.assert(res.blank.length === 0, 'blank: ' + res.blank.join(','));
  h.assert.noErrors(page);
};

cases['a tile inserts one svg layer (one undo); Colours recolours by role with shades following; the open format and .leproject keep it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', '2026-12-10T10:00:00');
  await elements(h, page, { tab: 'xmas', xstyle: 'flat' });
  await page.waitForSelector('.xm-col .xm-tile[data-xmas="flat-bauble"] img[src]', { timeout: 20000 });
  await page.locator('.xm-tile[data-xmas="flat-bauble"]').click();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 10000 });
  const l = (await h.layers(page))[0];
  h.assert.equal(l.type, 'svg');
  h.assert.equal(l.assetId, 'xmas:flat-bauble');
  h.assert(l.name === 'Bauble' && !l.color, 'named, keeps its own colours');
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(l.svg);
  h.assert(vb && Math.abs(l.w / l.h - vb[1] / vb[2]) < 0.02, 'keeps the drawing\'s proportions: ' + (l.w / l.h).toFixed(3));
  h.assert(l.x > 0 && l.y > 0 && l.x + l.w < 1080 && l.y + l.h < 1080, 'placed in the page: ' + [l.x, l.y, l.w, l.h].map(Math.round).join(','));
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 0, 'one undo removes it');
  await page.evaluate(() => window.LEStudio.scene.redo());
  h.assert.equal((await h.layers(page)).length, 1, 'redo brings it back');
  const recent = await page.evaluate(() => JSON.parse(localStorage.getItem('le-xmas-recent') || '{}'));
  h.assert(recent['flat-bauble'] && recent['flat-bauble'].n === 1, 'remembered as used');
  /* Colours: the toolbar button, a palette, one role, one undo each */
  await page.evaluate(() => window.LEStudio.scene.select([window.LEStudio.scene.layers()[0].id]));
  await page.waitForSelector('[data-cmd="xmasColors"]', { timeout: 8000 });
  await page.locator('[data-cmd="xmasColors"]').first().click();
  await page.waitForSelector('.xm-pop .xm-pal[data-pal="frost"]', { timeout: 8000 });
  const before = await page.evaluate(() => window.LEStudioXmas.rolesOf(window.LEStudio.scene.layers()[0].svg));
  await page.locator('.xm-pop .xm-pal[data-pal="frost"]').click();
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => window.LEStudioXmas.rolesOf(window.LEStudio.scene.layers()[0].svg));
  h.assert.equal(after.primary, '#3E6E9E', 'palette sets the main colour');
  h.assert(after['primary-2'] && after['primary-2'] !== before['primary-2'] && after['primary-2'] !== after.primary, 'the shade follows: ' + after['primary-2']);
  const nodes = await page.evaluate(() => { const s = window.LEStudio.scene.layers()[0].svg; return (s.match(/#C8373D/gi) || []).length; });
  h.assert.equal(nodes, 0, 'every node of the role changed');
  await page.evaluate(() => window.LEStudio.scene.undo());
  const undone = await page.evaluate(() => window.LEStudioXmas.rolesOf(window.LEStudio.scene.layers()[0].svg));
  h.assert.equal(undone.primary, before.primary, 'one undo brings the colours back');
  /* Replace all sees the role colours as ordinary colours */
  await page.evaluate(() => window.LE.modules.need('color'));
  const replaced = await page.evaluate(() => {
    const c = window.LEStudio, C = window.LEStudioColor;
    const n = C.applyAcross(c, (d) => { const x = JSON.parse(JSON.stringify(d)); let t = false; x.layers.forEach((ly) => { if (ly.svg && /#E8B24C/i.test(ly.svg)) { ly.svg = ly.svg.replace(/#E8B24C/gi, '#00AA55'); t = true; } }); return t ? x : null; }, 'test');
    return { n: n, roles: window.LEStudioXmas.rolesOf(c.scene.layers()[0].svg) };
  });
  h.assert(replaced.n >= 1 && replaced.roles.accent === '#00AA55', 'a colour swap across pages reaches the element');
  /* The open format and .leproject keep the element, its roles and its colours */
  await page.evaluate(() => window.LE.modules.need('design'));
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.syncProject();
    const text = window.LE.design.stringify(c.S.project, {}).text;
    const back = await window.LE.design.parse(text);
    const blob = await window.LE.project.exportFile(c.S.project, {});
    const p = await window.LE.project.importFile(new File([blob], 'p.leproject'));
    const now = c.scene.layers()[0];
    const d = back.project.pages[0].layers[0], q = p.pages[0].layers[0];
    return { errors: (back.errors || []).length, aid: [d.assetId, q.assetId], same: [window.LEStudioXmas.rolesOf(d.svg), window.LEStudioXmas.rolesOf(q.svg), window.LEStudioXmas.rolesOf(now.svg)].map((x) => JSON.stringify(x)), warn: (back.warnings || []).map((w) => w.code || w.message || String(w)) };
  });
  h.assert.equal(rt.errors, 0, 'design file parses clean');
  h.assert.equal(rt.aid.join(','), 'xmas:flat-bauble,xmas:flat-bauble', 'asset id kept');
  h.assert(rt.same[0] === rt.same[2] && rt.same[1] === rt.same[2], 'roles and colours survive both formats');
  h.assert(!rt.warn.some((w) => /unknown-icon/.test(w)), 'no unknown-icon warning: ' + rt.warn.join(','));
  /* It draws in the export */
  const ink = await page.evaluate(async () => {
    const cv = await window.LEStudio.scene.render(0.4, { includeBackground: true });
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++;
    return n;
  });
  h.assert(ink > 500, 'the element is in the rendered page: ' + ink);
  h.assert.noErrors(page);
};

cases['patterns fill the page background from the elements; the Edit panel shows colour roles; phone width has no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', '2026-12-20T10:00:00');
  await elements(h, page, { tab: 'xmas', xstyle: 'patterns' });
  await page.waitForSelector('.xm-pat[data-xmas-pattern="xmas-folk-forest"]', { timeout: 20000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll at 390');
  await page.locator('.xm-pat[data-xmas-pattern="xmas-folk-forest"]').click();
  await page.waitForFunction(() => { const b = window.LEStudio.scene.toJSON().background; return b.spec && b.spec.kind === 'motif'; }, null, { timeout: 15000 });
  const bg = await page.evaluate(() => window.LEStudio.scene.toJSON().background);
  h.assert.equal(bg.spec.id, 'xmas-folk-forest');
  h.assert(bg.spec.motifs.length === 3 && bg.spec.motifs.every((m) => /^xmas:folk-/.test(m.ref) && /^<svg/.test(m.svg)), 'motifs are the folk elements');
  /* Edit panel: colour roles instead of "keep their original colours" */
  await page.evaluate(() => window.LEStudioXmas.insert(window.LEStudio, 'gold-northStar'));
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 10000 });
  await page.evaluate(() => window.LEStudio.scene.select([window.LEStudio.scene.layers()[0].id]));
  await h.openPanel(page, 'edit');
  await page.waitForSelector('.xm-edit .xm-roles .sx-swatch-btn', { timeout: 10000 });
  const ed = await page.evaluate(() => ({ roles: [...document.querySelectorAll('.xm-edit [data-role-btn]')].map((b) => b.getAttribute('data-role-btn')), pals: [...document.querySelectorAll('.xm-edit .xm-pal')].map((b) => b.getAttribute('data-pal')), note: /original colou?rs/.test(document.getElementById('sx-panel-body').textContent) }));
  h.assert.equal(ed.roles.join(','), 'gold,gold-hi,gold-lo', 'gold foil roles');
  h.assert(ed.pals.indexOf('rose') >= 0 && ed.pals.indexOf('silver') >= 0, 'metal palettes');
  h.assert(!ed.note, 'no "original colours" note for these');
  await page.locator('.xm-edit .xm-pal[data-pal="silver"]').click();
  await page.waitForTimeout(200);
  const silver = await page.evaluate(() => window.LEStudioXmas.rolesOf(window.LEStudio.scene.layers()[0].svg));
  h.assert.equal(silver.gold, '#B9BEC6', 'silver foil');
  h.assert(await h.noOverflow(page), 'no sideways scroll with the edit panel');
  h.assert.noErrors(page);
};

module.exports = cases;

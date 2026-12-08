'use strict';
/* Premium looks (assets/js/le-looks.js, le-studio-looks.js): the thirty Portrait / Scene / Product looks in the Filters panel,
   their registry, rendering, strength, undo, the recipes catalogue and the help file. */
const fs = require('fs');
const path = require('path');
const fx = require('./lib/fx');
const cases = {};

async function fxPage(browser, base) {
  const page = await fx.page(browser, base);
  await page.addScriptTag({ url: base + '/assets/js/le-looks.js' });
  return page;
}

cases['registry: thirty looks, ten per group, every entry passes the effect schema, curves first for the CPU path'] = async ({ browser, base, h }) => {
  const page = await fxPage(browser, base);
  const r = await page.evaluate(() => {
    const LK = window.LE.looks, FX = window.LE.fx;
    const list = LK.list(), out = { n: list.length, groups: {}, bad: [], ids: list.map((l) => l.id), counts: [], cpuFirst: true };
    list.forEach((l) => {
      out.groups[l.group] = (out.groups[l.group] || 0) + 1;
      const ents = LK.entries(l.id, { box: { w: 1200, h: 1500 } });
      out.counts.push(ents.length);
      if (ents[0].type !== 'curves' || !FX.describe(ents[0].type).cpu) out.cpuFirst = false;
      ents.forEach((e) => { const v = FX.validate(e); if (!v.ok || v.warnings.length) out.bad.push(l.id + ' ' + e.type + ' ' + JSON.stringify(v.errors.concat(v.warnings)).slice(0, 160)); });
      if (!(l.strength > 0 && l.strength <= 100)) out.bad.push(l.id + ' strength ' + l.strength);
    });
    out.popular = ['portrait', 'scene', 'product'].map((g) => LK.list(g).filter((l) => l.popular).length);
    out.action = FX.actions.list().some((a) => a.id === 'looks.apply');
    return out;
  });
  h.assert.equal(r.n, 30, 'thirty looks');
  h.assert.equal(JSON.stringify(r.groups), JSON.stringify({ portrait: 10, scene: 10, product: 10 }));
  h.assert.equal(new Set(r.ids).size, 30, 'unique ids');
  h.assert(r.ids.every((id) => /^[a-z][a-z0-9-]{1,30}$/.test(id)), 'ids fit the entry id pattern');
  h.assert(r.bad.length === 0, 'schema problems: ' + r.bad.join(' | '));
  h.assert(Math.max.apply(null, r.counts) <= 10, 'at most ten entries a look');
  h.assert(r.cpuFirst, 'every look starts with a CPU-capable curves entry');
  h.assert(r.popular.every((n) => n >= 3), 'popular looks in every group: ' + r.popular);
  h.assert(r.action, 'looks.apply action registered for agents');
  h.assert.noErrors(page);
};

cases['render: every look draws on a sample, changes it at its default, and is the identity at strength 0'] = async ({ browser, base, h }) => {
  const page = await fxPage(browser, base);
  const ids = await page.evaluate(() => window.LE.looks.list().map((l) => l.id));
  const photoFor = { portrait: 'people-08', scene: 'travel-07', product: 'still-02' };
  const groups = await page.evaluate(() => Object.fromEntries(window.LE.looks.list().map((l) => [l.id, l.group])));
  for (const id of ids) {
    const photo = photoFor[groups[id]];
    const ents = (s) => page.evaluate(([i, st]) => window.LE.looks.entries(i, { strength: st, box: { w: 1500, h: 1000 } }), [id, s]);
    await page.evaluate((e) => window.LE.fx.needs(e), await ents(100));
    const orig = await fx.render(page, { photo, size: 192, fx: [] });
    const zero = await fx.render(page, { photo, size: 192, fx: await ents(0) });
    const full = await fx.render(page, { photo, size: 192, fx: await ents(null) });
    const d0 = await fx.diff(page, orig, zero, 3);
    h.assert(d0.over < 0.01 && d0.max <= 8, id + ': strength 0 is the photo unchanged (max ' + d0.max + ', ' + (d0.over * 100).toFixed(2) + '% over 3)');
    const d1 = await fx.diff(page, orig, full, 3);
    h.assert(d1.mean > 1.2, id + ': the look changes the photo (mean ' + d1.mean + ')');
  }
  h.assert.noErrors(page);
};

cases['stack helpers: own entries kept, look replaced as a group, strength only rewrites amounts'] = async ({ browser, base, h }) => {
  const page = await fxPage(browser, base);
  const r = await page.evaluate(() => {
    const LK = window.LE.looks;
    const own = [{ id: 'mine', type: 'exposure', on: true, amount: 1, blend: 'normal', mask: null, p: { ev: 0.2 } }];
    const a = LK.stack(own, 'teal-amber', { strength: 60, box: { w: 1000, h: 800 } });
    const b = LK.stack(a, 'noir-luxe', { strength: 90, box: { w: 1000, h: 800 } });
    const c = LK.restrength(b, 25);
    return { a0: a[0].id, aIds: a.slice(1).map((e) => e.id), cur: LK.current({ fx: a }), b: LK.current({ fx: b }), bOwn: b.filter((e) => !LK.isLookEntry(e)).length,
      bTeal: b.some((e) => /teal-amber/.test(e.id)), c: LK.current({ fx: c }), cTypes: c.map((e) => e.type).join() === b.map((e) => e.type).join(), strip: LK.strip(c).length };
  });
  h.assert.equal(r.a0, 'mine');
  h.assert(r.aIds.every((id, i) => id === 'look.teal-amber.' + i), 'look ids: ' + r.aIds);
  h.assert.equal(JSON.stringify(r.cur), JSON.stringify({ id: 'teal-amber', strength: 60 }));
  h.assert(r.b.id === 'noir-luxe' && r.bOwn === 1 && !r.bTeal, 'switching replaces the look and keeps own entries');
  h.assert(r.c.strength === 25 && r.cTypes, 'restrength keeps the stack');
  h.assert.equal(r.strip, 1);
};

cases['stack helpers: several looks in order, add, move, switch in place, show/hide, remove'] = async ({ browser, base, h }) => {
  const page = await fxPage(browser, base);
  const r = await page.evaluate(() => {
    const LK = window.LE.looks, box = { w: 1000, h: 800 };
    const ids = (fx) => LK.applied(fx).map((a) => a.id).join();
    const own = [{ id: 'mine', type: 'exposure', on: true, amount: 1, blend: 'normal', mask: null, p: { ev: 0.2 } }];
    let fx = LK.add(own, 'teal-amber', { strength: 60, box });
    fx = LK.add(fx, 'luminous-skin', { box });
    fx = LK.add(fx, 'noir-luxe', { box });
    const o = { three: ids(fx), again: ids(LK.add(fx, 'noir-luxe', { box })), ownFirst: fx[0].id === 'mine', contiguous: true };
    let last = null, seen = {};
    fx.forEach((e) => { const k = LK.lookOf(e); if (k !== last) { if (seen[k]) o.contiguous = false; seen[k] = 1; last = k; } });
    o.moved = ids(LK.move(fx, 'noir-luxe', 0));
    o.switched = ids(LK.replace(fx, 'luminous-skin', 'late-sun', { box }));
    o.switchedStrength = LK.applied(LK.replace(fx, 'luminous-skin', 'late-sun', { box })).find((a) => a.id === 'late-sun').strength;
    o.switchToPresent = ids(LK.replace(fx, 'teal-amber', 'noir-luxe', { box }));
    o.hidden = LK.applied(LK.setOn(fx, 'teal-amber', false)).map((a) => a.on).join();
    o.strength = LK.applied(LK.setStrength(fx, 'noir-luxe', 25)).map((a) => a.strength).join();
    o.removed = ids(LK.remove(fx, 'luminous-skin'));
    o.stripped = LK.strip(fx).length;
    o.single = ids(LK.stack(fx, 'cool-steel', { box }));
    return o;
  });
  h.assert.equal(r.three, 'teal-amber,luminous-skin,noir-luxe');
  h.assert.equal(r.again, r.three, 'a look sits on a photo once');
  h.assert(r.ownFirst && r.contiguous, 'own entries first, each look in one run');
  h.assert.equal(r.moved, 'noir-luxe,teal-amber,luminous-skin');
  h.assert.equal(r.switched, 'teal-amber,late-sun,noir-luxe', 'switch keeps the place');
  h.assert.equal(r.switchedStrength, 85, 'switched look at its own default');
  h.assert.equal(r.switchToPresent, 'noir-luxe,luminous-skin', 'switching to a look already there moves it into the place');
  h.assert.equal(r.hidden, 'false,true,true');
  h.assert.equal(r.strength, '60,85,25');
  h.assert.equal(r.removed, 'teal-amber,noir-luxe');
  h.assert.equal(r.stripped, 1);
  h.assert.equal(r.single, 'cool-steel', 'stack() still replaces every look');
};

const img = async (page, h) => (await h.layers(page)).find((l) => l.type === 'image');
const lookIds = (l) => { const out = []; (l.fx || []).forEach((e) => { const m = /^look\.([a-z-]+)\.\d+$/.exec(e.id || ''); if (m && out.indexOf(m[1]) < 0) out.push(m[1]); }); return out; };
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('.lk-rows .lk-row')].map((r) => r.getAttribute('data-item')));
async function photoPage(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.addPhoto(page, h.PHOTO(0));
  return page;
}
const undo = (page) => page.evaluate(() => window.LEStudio.scene.undo());

cases['panel: groups with folds and live thumbnails; looks and a classic filter stack, each with its own row'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.openPanel(page, 'filters');
  await page.waitForSelector('.lk-card', { timeout: 15000 });
  const shape = await page.evaluate(() => ({
    groups: [...document.querySelectorAll('.lk-group')].map((g) => g.querySelector('h3').textContent),
    cards: document.querySelectorAll('.lk-card').length,
    visible: [...document.querySelectorAll('.lk-group > .lk-grid .lk-card')].length,
    folds: [...document.querySelectorAll('.lk-group details.le-fold[data-le-fold]')].length,
    help: [...document.querySelectorAll('.lk-card')].every((b) => /^look\.[a-z-]+$/.test(b.getAttribute('data-le-help') || '')),
    classic: !!document.querySelector('.lk-classic-head') && document.querySelectorAll('.sx-filter').length > 5,
    stackHidden: document.querySelector('.lk-stack').hidden
  }));
  h.assert.equal(shape.groups.join(), 'Portrait,Scene,Product');
  h.assert.equal(shape.cards, 30);
  h.assert(shape.visible >= 9 && shape.visible < 30, 'popular cards visible, the rest folded: ' + shape.visible);
  h.assert.equal(shape.folds, 3);
  h.assert(shape.help && shape.classic && shape.stackHidden, 'help ids, classic heading, no stack yet');
  await page.waitForFunction(() => document.querySelectorAll('.lk-group > .lk-grid .lk-card.is-ready').length >= 3, null, { timeout: 30000 });
  h.assert(/data:image\/jpeg/.test(await page.evaluate(() => document.querySelector('.lk-card.is-ready .lk-art').style.backgroundImage)), 'card thumbnail drawn');

  /* Classic filter, then two looks: all three stay. */
  await page.locator('.sx-filter', { hasText: 'Vivid' }).click();
  await page.locator('.lk-card[data-look="editorial-matte"]').click();
  await page.locator('.lk-card[data-look="late-sun"]').click();
  await page.waitForTimeout(150);
  let l = await img(page, h);
  h.assert.equal(l.filter && l.filter.name, 'vivid', 'classic filter kept');
  h.assert.equal(lookIds(l).join(), 'editorial-matte,late-sun', 'looks stacked in order');
  h.assert.equal((await rows(page)).join(), 'filter,look:editorial-matte,look:late-sun', 'one row each, in drawing order');
  h.assert.equal(await page.locator('.lk-card[data-look="late-sun"]').getAttribute('aria-pressed'), 'true');
  /* Each row has a preview of the photo with only that item. */
  await page.waitForFunction(() => [...document.querySelectorAll('.lk-row .lk-row-art')].every((a) => /data:image/.test(a.style.backgroundImage)), null, { timeout: 30000 });
  /* Undo takes the last look off in one step. */
  await undo(page);
  l = await img(page, h);
  h.assert.equal(lookIds(l).join(), 'editorial-matte', 'one undo removes one look');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(100);
  h.assert.equal((await rows(page)).join(), 'filter,look:editorial-matte,look:late-sun', 'rows follow undo and redo');
  h.assert.noErrors(page);
};

cases['panel: per-row strength, show/hide, reorder, switch, remove, Remove all, each one undo step'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.openPanel(page, 'filters');
  await page.waitForSelector('.lk-card', { timeout: 15000 });
  for (const id of ['teal-amber', 'nordic-muted', 'late-sun']) { await page.locator('.lk-card[data-look="' + id + '"]').click(); await page.waitForTimeout(60); }
  const row = (k) => page.locator('.lk-row[data-item="look:' + k + '"]');
  /* Strength of one look only: select its row, the tune bar (Edit photo) shows it. */
  await row('nordic-muted').locator('.lk-row-pick').click();
  h.assert.equal((await page.locator('.ph-tune-t b').innerText()).trim(), 'Nordic Muted', 'the tune bar follows the selected row');
  await page.locator('.ph-tune input[type=range]').fill('40');
  await page.waitForTimeout(150);
  await row('nordic-muted').locator('.lk-row-pick').click();   /* deselect */
  let l = await img(page, h);
  const amt = (k) => (l.fx || []).filter((e) => e.id.indexOf('look.' + k + '.') === 0).map((e) => e.amount);
  h.assert(amt('nordic-muted').every((a) => Math.abs(a - 0.4) < 1e-6) && amt('teal-amber').every((a) => Math.abs(a - 0.85) < 1e-6), 'strength per look');
  await undo(page);
  l = await img(page, h);
  h.assert(amt('nordic-muted').every((a) => Math.abs(a - 0.9) < 1e-6), 'undo restores that strength');
  /* Show/hide. */
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await row('teal-amber').locator('.lk-eye').click();
  l = await img(page, h);
  h.assert((l.fx || []).filter((e) => /^look\.teal-amber\./.test(e.id)).every((e) => e.on === false), 'hidden look is switched off, kept in place');
  h.assert.equal(lookIds(l).join(), 'teal-amber,nordic-muted,late-sun');
  await undo(page);
  h.assert((await img(page, h)).fx.filter((e) => /^look\.teal-amber\./.test(e.id)).every((e) => e.on !== false), 'undo shows it again');
  /* Reorder with the up/down buttons. */
  await row('late-sun').locator('.lk-up').click();
  h.assert.equal(lookIds(await img(page, h)).join(), 'teal-amber,late-sun,nordic-muted', 'moved up');
  await row('teal-amber').locator('.lk-down').click();
  h.assert.equal(lookIds(await img(page, h)).join(), 'late-sun,teal-amber,nordic-muted', 'moved down');
  await undo(page);
  h.assert.equal(lookIds(await img(page, h)).join(), 'teal-amber,late-sun,nordic-muted', 'undo one move');
  /* Switch: select a row, tap another look: same place, one step. */
  await row('late-sun').locator('.lk-row-pick').click();
  h.assert.equal(await row('late-sun').locator('.lk-row-pick').getAttribute('aria-pressed'), 'true', 'row selected');
  await page.locator('.lk-card[data-look="window-light"]').click();
  await page.waitForTimeout(100);
  h.assert.equal(lookIds(await img(page, h)).join(), 'teal-amber,window-light,nordic-muted', 'switched in place');
  await undo(page);
  h.assert.equal(lookIds(await img(page, h)).join(), 'teal-amber,late-sun,nordic-muted', 'undo the switch in one step');
  /* Remove one, then Remove all. */
  await row('teal-amber').locator('.lk-x').click();
  h.assert.equal(lookIds(await img(page, h)).join(), 'late-sun,nordic-muted', 'removed one');
  await page.locator('.sx-filter', { hasText: 'Mono' }).click();
  await page.waitForTimeout(100);
  h.assert.equal((await rows(page)).join(), 'filter,look:late-sun,look:nordic-muted');
  await page.locator('.lk-clear').click();
  l = await img(page, h);
  h.assert(!l.filter && !lookIds(l).length, 'Remove all clears looks and the classic filter');
  await undo(page);
  l = await img(page, h);
  h.assert(l.filter && l.filter.name === 'mono' && lookIds(l).join() === 'late-sun,nordic-muted', 'undo Remove all in one step');
  /* Original takes everything off too. */
  await page.locator('.sx-filter', { hasText: 'Original' }).click();
  l = await img(page, h);
  h.assert(!l.filter && !lookIds(l).length, 'Original removes everything');
  h.assert.noErrors(page);
};

cases['format: a stacked photo keeps its looks through .leproject and the open design format'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, LE = window.LE;
    await LE.modules.need('lookslib');
    await LE.modules.need('design');
    const l = c.targetImage(), box = { w: l.w, h: l.h };
    let fx = LE.looks.add(l.fx, 'chiaroscuro', { box });
    fx = LE.looks.setOn(LE.looks.add(fx, 'classic-print', { strength: 50, box }), 'chiaroscuro', false);
    c.scene.update(l.id, { fx });
    c.syncProject();
    const p = await LE.project.importFile(new File([await LE.project.exportFile(c.S.project, {})], 'p.leproject'));
    const back = await LE.design.parse(LE.design.stringify(c.S.project, {}).text);
    const pick = (ls) => JSON.stringify(LE.looks.applied((ls.find((x) => x.type === 'image') || {}).fx));
    return { now: pick(c.scene.layers()), project: pick(p.pages[0].layers), design: pick(back.project.pages[0].layers) };
  });
  h.assert(/chiaroscuro/.test(r.now) && /classic-print/.test(r.now), 'stacked: ' + r.now);
  h.assert.equal(r.project, r.now, '.leproject keeps the stack');
  h.assert.equal(r.design, r.now, 'design file keeps the stack');
};

cases['expert: the looks are a "Looks" category in the inspector and a card adds a look'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((k) => window.LE.support && window.LE.support.override && window.LE.support.override(k, true)); });
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 20000 });
  await page.evaluate(async () => { await window.LE.fxBoot.load(); await window.LE.modules.need('lookslib'); });
  await page.waitForTimeout(700);
  const cat = await page.evaluate(() => {
    const X = window.LE.expert, d = X.workspace.components().develop;
    const c = X.inspector.cats().find((k) => k.label === 'Looks');
    if (!c) return null;
    d.cat(c.id);
    return { id: c.id, n: c.n, sections: c.sections };
  });
  h.assert(cat && cat.n === 3, 'Looks category with three shelves: ' + JSON.stringify(cat));
  await page.waitForTimeout(300);
  const card = page.locator('#xp-right [data-card="looks-portrait"]');
  if (!(await card.locator('button[data-action="looks.apply"]').count())) await card.locator('.xp-card-tog').first().click();
  await card.locator('button[data-action="looks.apply"][data-preset="luminous-skin"]').click();
  await page.waitForFunction(() => (window.LEStudio.scene.layer(window.LEStudio.targetImage().id).fx || []).some((e) => /^look\.luminous-skin\./.test(e.id)), null, { timeout: 10000 });
  await page.screenshot({ path: require('os').tmpdir() + '/looks-expert.png' });
  h.assert.noErrors(page);
};
cases['panel on a phone: no sideways scroll, cards reachable'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h, 'phone');
  await h.openPanel(page, 'filters');
  await page.waitForSelector('.lk-card', { timeout: 15000 });
  await h.noOverflow(page);
  const box = await page.locator('.lk-card').first().boundingBox();
  h.assert(box && box.width >= 44, 'card is a usable target: ' + JSON.stringify(box));
  h.assert.noErrors(page);
};

cases['recipes: every look is a built-in Expert look by id, filled from the catalogue'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const r = await page.evaluate(async () => {
    const M = window.LE.modules;
    await M.need('recipes');
    await M.need('lookslib');
    const R2 = window.LE.recipes2, R = window.LE.recipes;
    const ids = R2.builtins.filter((b) => /^pro-/.test(b.metadata.id)).map((b) => b.metadata.id);
    const wf = await R2.fill(R.find('pro-silver-gelatin'));
    const v = R.validate(wf);
    return { n: ids.length, fx: wf.fx.length, ok: v.ok, cat: wf.metadata.category, err: v.errors };
  });
  h.assert.equal(r.n, 30, 'thirty recipe ids');
  h.assert(r.ok && r.fx >= 4 && r.cat === 'bw', 'filled recipe validates: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['help: every card and group id has text and a demo that names a look'] = async ({ browser, base, h }) => {
  const help = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'help', 'filters.json'), 'utf8'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'le-looks.js'), 'utf8');
  const ids = [...src.matchAll(/\{ id: '([a-z-]+)', name: '[^']+', group: /g)].map((m) => m[1]);
  h.assert.equal(ids.length, 30);
  ids.concat(['portrait', 'scene', 'product']).forEach((id) => {
    const k = ids.indexOf(id) >= 0 ? 'look.' + id : 'looks.' + id;
    const e = help[k];
    h.assert(e && e.title && e.short && e.long && Array.isArray(e.where) && e.where.length, 'help for ' + k);
    h.assert(ids.indexOf(e.demo) >= 0, k + ' demo names a look: ' + e.demo);
  });
  h.assert(help['looks.strength'], 'strength help');
};

module.exports = cases;

'use strict';
/* Glass and light looks (le-bgfx.js, bgfx/*.js, le-studio-bgfx.js; docs/BGFX.md): nine looks with presets that pass the
   quality gate, many seeds per look that pass and draw, extreme settings that never throw, nothing loads before the panel,
   the panel (tiles, Randomise, Undo, Add as background, On this photo), Apps search, the Edit photo → Filters row, phones. */

const LOOKS = ['reeded', 'fluted', 'sliced', 'stretch', 'woven', 'motion', 'dotlens', 'echo', 'tube'];
const PHOTOS = ['/assets/photos/collage/garden-01.jpg', '/assets/photos/collage/arch-01.jpg'];
const cases = {};

/* A studio page with the Glass and light modules loaded, and the sample photos as Image objects (window.__ph). */
async function lib(h, browser, base) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  await h.need(page, ['bgfx']);
  await page.waitForFunction(() => !!(window.LE.bgfx && window.LE.bgfx.looks().length && window.LEStudioBgfx), null, { timeout: 20000 });
  await page.evaluate(async (urls) => {
    window.__ph = await Promise.all(urls.map((u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('photo ' + u)); im.src = u; })));
  }, PHOTOS);
  return page;
}
async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.settle(page);
  return page;
}
const waitTiles = (page, n) => page.waitForFunction((k) => document.querySelectorAll('#sx-panel-body .bgx-tile').length >= k, n, { timeout: 20000 });
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const sameSet = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());

cases['engine: nine looks, each with 8 or more presets that all pass the quality gate'] = async ({ browser, base, h }) => {
  const page = await lib(h, browser, base);
  const r = await page.evaluate(() => {
    const B = window.LE.bgfx, out = { ids: B.looks().map((L) => L.id), bad: [], few: [], modes: {} };
    B.looks().forEach((L) => {
      out.modes[L.id] = L.mode;
      if (L.presets.length < 8) out.few.push(L.id + ':' + L.presets.length);
      const sets = [];
      if (L.mode !== 'filter') sets.push(null);
      if (L.mode !== 'gen') sets.push(0, 1);
      sets.forEach((ph) => {
        L.presets.forEach((pr) => {
          const q = B.quality(L.id, pr.p, ph === null ? {} : { src: window.__ph[ph] });
          if (!q.ok) out.bad.push(L.id + '/' + pr.name + (ph === null ? '' : '@photo' + ph) + ': ' + q.fails.join(';'));
        });
      });
    });
    return out;
  });
  h.assert(sameSet(r.ids, LOOKS), 'the nine looks are registered: ' + r.ids.join());
  h.assert(!r.few.length, 'every look has 8 or more presets: ' + r.few.join());
  h.assert(!r.bad.length, r.bad.length + ' preset(s) fail the gate: ' + r.bad.slice(0, 6).join(' | '));
  h.assert.noErrors(page);
};

LOOKS.forEach((id) => {
  cases['engine: ' + id + ': 24 seeds pass the gate, draw opaque non-flat pixels at 360x450, and repeat'] = async ({ browser, base, h }) => {
    const page = await lib(h, browser, base);
    const r = await page.evaluate((id) => {
      const B = window.LE.bgfx, L = B.get(id), out = { fails: [], flat: [], translucent: [], nondet: [], runs: 0 };
      const srcs = L.mode === 'gen' ? [null] : L.mode === 'filter' ? [0, 1] : [null, 0];
      srcs.forEach((ph) => {
        const src = ph === null ? null : window.__ph[ph];
        for (let seed = 1; seed <= 24; seed++) {
          const p = B.random(id, seed * 101, src ? { src } : {});
          const tag = id + '#' + seed + (src ? '@photo' + ph : '');
          if (JSON.stringify(p) !== JSON.stringify(B.random(id, seed * 101, src ? { src } : {}))) out.nondet.push(tag);
          const q = B.quality(id, p, src ? { src } : {});
          if (!q.ok) out.fails.push(tag + ': ' + q.fails.join(';'));
          const cv = B.render(id, p, { w: 360, h: 450, src });
          const d = cv.getContext('2d').getImageData(0, 0, 360, 450).data;
          let sum = 0, sum2 = 0, n = 0, a = 0;
          for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; sum2 += l * l; n++; if (d[i + 3] < 250) a++; }
          const sd = Math.sqrt(Math.max(0, sum2 / n - (sum / n) * (sum / n)));
          if (!(sd > 4)) out.flat.push(tag + ' sd=' + sd.toFixed(1));
          if (a / n > 0.01) out.translucent.push(tag);
          out.runs++;
        }
      });
      return out;
    }, id);
    h.assert(r.runs >= 24, 'ran: ' + r.runs);
    h.assert(!r.nondet.length, 'the same seed gives the same settings: ' + r.nondet.slice(0, 3).join());
    h.assert(!r.fails.length, r.fails.length + ' random draw(s) fail the gate: ' + r.fails.slice(0, 4).join(' | '));
    h.assert(!r.flat.length, 'flat renders: ' + r.flat.slice(0, 4).join(' | '));
    h.assert(!r.translucent.length, 'not opaque: ' + r.translucent.slice(0, 4).join(' | '));
    h.assert.noErrors(page);
  };
});

cases['engine: every range at its minimum and at its maximum still renders, no NaN pixels'] = async ({ browser, base, h }) => {
  const page = await lib(h, browser, base);
  const r = await page.evaluate(() => {
    const B = window.LE.bgfx, out = { threw: [], nan: [], empty: [], n: 0 };
    B.looks().forEach((L) => {
      const ranges = L.params.filter((d) => d.type === 'range');
      ['min', 'max'].forEach((side) => {
        const raw = B.defaults(L.id);
        ranges.forEach((d) => { raw[d.key] = d[side]; });
        const p = B.clean(L.id, raw);
        const srcs = L.mode === 'gen' ? [null] : L.mode === 'filter' ? [window.__ph[0]] : [null, window.__ph[0]];
        srcs.forEach((src) => {
          const tag = L.id + ' ' + side + (src ? ' photo' : '');
          try {
            const cv = B.render(L.id, p, { w: 160, h: 200, src });
            const m = B.measure(cv, null);
            if (m.bad) out.nan.push(tag + ' (' + m.bad + ')');
            const d = cv.getContext('2d').getImageData(0, 0, 160, 200).data;
            let seen = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) seen++;
            if (!seen) out.empty.push(tag);
          } catch (e) { out.threw.push(tag + ': ' + (e && e.message)); }
          out.n++;
        });
      });
    });
    return out;
  });
  h.assert(r.n >= 18, 'ran ' + r.n);
  h.assert(!r.threw.length, 'throws: ' + r.threw.join(' | '));
  h.assert(!r.nan.length, 'NaN pixels: ' + r.nan.join(' | '));
  h.assert(!r.empty.length, 'fully transparent: ' + r.empty.join(' | '));
  h.assert.noErrors(page);
};

cases['lazy: opening the studio loads no Glass and light code until the panel opens'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  const seen = () => page.evaluate(() => ({
    res: performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /le-bgfx|\/bgfx\/|le-studio-bgfx|studio-bgfx/.test(n)),
    mods: window.LE.modules.list().filter((m) => /^bgfx/.test(m.id)).map((m) => m.id + ':' + m.state),
    api: !!(window.LE.bgfx || window.LEStudioBgfx)
  }));
  let s = await seen();
  h.assert(!s.res.length, 'no bgfx files requested at start: ' + s.res.join());
  h.assert(!s.api && s.mods.every((m) => !/:(loaded|loading)$/.test(m)), 'no bgfx module loaded: ' + s.mods.join());
  /* the search list and the Background tile are drawn without it */
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1350, 'Test'));
  await h.openPanel(page, 'apps');
  await h.openPanel(page, 'background');
  s = await seen();
  h.assert(!s.res.length && !s.api, 'Apps and Background panels do not load it: ' + s.res.join());
  await h.openPanel(page, 'bgfx');
  await page.waitForFunction(() => !!(window.LE.bgfx && window.LEStudioBgfx), null, { timeout: 20000 });
  s = await seen();
  h.assert(s.res.some((n) => /le-bgfx\.js/.test(n)) && s.res.some((n) => /le-studio-bgfx\.js/.test(n)), 'the panel loads the core and the panel code: ' + s.res.join());
  h.assert.noErrors(page);
};

cases['panel: a tile per look, Randomise changes the settings and Undo restores them, Add as background sets an image background'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'bgfx');
  await waitTiles(page, 1);
  const genIds = await page.evaluate(() => window.LE.bgfx.looks().filter((L) => L.mode !== 'filter').map((L) => L.id));
  await waitTiles(page, genIds.length);
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .bgx-tile')].map((b) => b.getAttribute('data-look')));
  h.assert(sameSet(tiles, genIds) && genIds.length === 9, 'a tile per look (no photo selected): ' + tiles.join());
  h.assert.equal(await page.locator('#sx-panel-body .bgx-fsec, #sx-panel-body :text("On this photo")').count(), 0, 'no "On this photo" without a photo');
  await page.click('#sx-panel-body .bgx-tile[data-look="reeded"]');
  await page.waitForSelector('#sx-panel-body .bgx-randomise', { timeout: 10000 });
  await page.waitForSelector('#sx-panel-body .bgx-prev canvas');
  const st = () => page.evaluate(() => JSON.stringify(window.LEStudioBgfx.state.p));
  const p0 = await st();
  h.assert(await page.evaluate(() => window.LEStudioBgfx.state.look === 'reeded'), 'the reeded creator opened');
  await page.click('#sx-panel-body .bgx-randomise');
  await page.waitForSelector('#sx-panel-body .bgx-undo:not([disabled])');
  const p1 = await st();
  h.assert(p1 !== p0, 'Randomise changes the settings');
  h.assert(await page.evaluate(() => { const p = window.LEStudioBgfx.state.p; return JSON.stringify(window.LE.bgfx.clean('reeded', p)) === JSON.stringify(p); }), 'the random settings are clean');
  await page.click('#sx-panel-body .bgx-undo');
  await page.waitForSelector('#sx-panel-body .bgx-randomise');
  h.assert.equal(await st(), p0, 'Undo restores the settings');
  /* the preview canvas is really drawn */
  const painted = await page.evaluate(() => { const c = document.querySelector('#sx-panel-body .bgx-prev canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return c.width > 50 && s > 0; });
  h.assert(painted, 'the preview shows a picture');
  /* Add as background */
  const before = (await h.doc(page)).background || {};
  await page.locator('.pk-footer button', { hasText: 'Add as background' }).click();
  await page.waitForFunction(() => { const b = window.LEStudio.scene.toJSON().background; return b && b.type === 'image'; }, null, { timeout: 20000 });
  const bg = (await h.doc(page)).background;
  h.assert(bg.type === 'image' && bg.src && bg.src !== before.src, 'background is an image: ' + JSON.stringify(bg).slice(0, 120));
  h.assert.noErrors(page);
};

cases['panel: on a selected photo the six photo looks show; Apply to photo changes the layer src and one undo restores it'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.settle(page);
  const img = await page.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); if (l) window.LEStudio.scene.select([l.id]); return l ? { id: l.id, src: l.src } : null; });
  h.assert(img, 'the sample has a photo');
  await h.openPanel(page, 'bgfx');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .bgx-tile').length >= 6, null, { timeout: 20000 });
  const sec = await page.evaluate(() => {
    const s = [...document.querySelectorAll('#sx-panel-body .pk-sec')].find((x) => /On this photo/.test(x.querySelector('h3') ? x.querySelector('h3').textContent : ''));
    return s ? [...s.querySelectorAll('.bgx-tile')].map((b) => b.getAttribute('data-look')) : null;
  });
  const want = await page.evaluate(() => window.LE.bgfx.looks().filter((L) => L.mode !== 'gen').map((L) => L.id));
  h.assert(sec && sec.length === 6 && sameSet(sec, want), '"On this photo" lists the six photo looks: ' + JSON.stringify(sec) + ' vs ' + want.join());
  await page.click('#sx-panel-body .bgx-tile[data-look="reeded"]');
  await page.waitForSelector('#sx-panel-body .bgx-randomise', { timeout: 10000 });
  h.assert(await page.evaluate(() => window.LEStudioBgfx.state.target != null), 'the creator targets the photo');
  const u0 = await undoLen(page);
  await page.locator('.pk-footer button', { hasText: 'Apply to photo' }).click();
  await page.waitForFunction((id) => { const l = window.LEStudio.L(id); return l && l.src !== null; }, img.id);
  await page.waitForFunction(([id, src]) => window.LEStudio.L(id).src !== src, [img.id, img.src], { timeout: 30000 });
  const after = await page.evaluate((id) => window.LEStudio.L(id).src, img.id);
  h.assert(after !== img.src, 'the layer has a new src');
  h.assert.equal(await undoLen(page), u0 + 1, 'applying is one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).src, img.id), img.src, 'one undo restores the old src');
  h.assert.noErrors(page);
};

cases['Apps search: the list matches the looks; reeded, woven and soft tube are found in Generate and open the panel on that look'] = async ({ browser, base, h }) => {
  const page = await lib(h, browser, base);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1350, 'Test'));
  await h.openPanel(page, 'apps');
  await page.waitForFunction(() => !!window.LEStudioApps, null, { timeout: 20000 });
  const r = await page.evaluate(() => ({ rows: window.LEStudioApps.bgfx(), looks: window.LE.bgfx.looks().map((L) => L.id) }));
  h.assert(sameSet(r.rows, r.looks), 'BGFX_ROWS lists every look: ' + r.rows.join() + ' vs ' + r.looks.join());
  for (const [q, name, id] of [['reeded', 'Reeded glass', 'reeded'], ['woven', 'Woven', 'woven'], ['soft tube', 'Soft tube', 'tube']]) {
    const hit = await page.evaluate(([q, name]) => { const r = window.LEStudioApps.search(q, 8); return { names: r.map((x) => x.name + '|' + x.group), has: r.some((x) => x.name === name && x.group === 'Generate') }; }, [q, name]);
    h.assert(hit.has, q + ' finds "' + name + '" in Generate: ' + hit.names.join());
    await page.evaluate(([q, name]) => { window.LEStudio.closePanel && window.LEStudio.closePanel(); window.LEStudioApps.search(q, 8).find((x) => x.name === name && x.group === 'Generate').run(); }, [q, name]);
    await page.waitForFunction((id) => window.LEStudioBgfx && window.LEStudioBgfx.state.look === id && document.querySelector('#sx-panel-body .bgx-randomise'), id, { timeout: 20000 });
  }
  h.assert.noErrors(page);
};

cases['Edit photo → Filters: a Glass and texture row of the photo looks; a tile opens the panel on that look for the photo'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  await page.addStyleTag({ content: '.sx-coach{display:none!important}' });
  await h.settle(page);
  const id = await page.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); window.LEStudio.scene.select([l.id]); return l.id; });
  await h.openPanel(page, 'photo', { tab: 'filters' });
  await page.waitForSelector('#sx-panel-body .bgx-ftile', { timeout: 25000 });
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .bgx-ftile')].map((b) => b.getAttribute('data-look')));
  await h.need(page, ['bgfx']);
  const want = await page.evaluate(() => window.LE.bgfx.looks().filter((L) => L.mode !== 'gen').map((L) => L.id));
  h.assert(sameSet(tiles, want), 'tiles match the photo looks (BGFX_FILTERS): ' + tiles.join() + ' vs ' + want.join());
  await page.locator('#sx-panel-body .bgx-ftile[data-look="fluted"]').scrollIntoViewIfNeeded();
  await page.click('#sx-panel-body .bgx-ftile[data-look="fluted"]');
  await page.waitForFunction(() => window.LEStudioBgfx && window.LEStudioBgfx.state.look === 'fluted' && document.querySelector('#sx-panel-body .bgx-randomise'), null, { timeout: 20000 });
  const t = await page.evaluate(() => window.LEStudioBgfx.state.target);
  h.assert.equal(t, id, 'the creator targets the selected photo');
  h.assert(await page.locator('.pk-footer button', { hasText: 'Apply to photo' }).count() > 0, 'Apply to photo is offered');
  h.assert.noErrors(page);
};

cases['Background panel: a Glass and light tile opens the panel'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'desktop');
  await h.openPanel(page, 'background');
  const tile = page.locator('#sx-panel-body :text("Glass and light")').first();
  await tile.waitFor({ timeout: 10000 });
  await tile.click();
  await page.waitForFunction(() => window.LEStudioBgfx && document.querySelector('#sx-panel-body .bgx-tile'), null, { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['phone: the panel and a creator open and nothing scrolls sideways'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base, 'phone');
  await h.openPanel(page, 'bgfx');
  await waitTiles(page, 9);
  h.assert(await h.noOverflow(page), 'no sideways scroll on the looks');
  await page.evaluate(() => window.LEStudio.openPanel('bgfx', { look: 'tube' }));
  await page.waitForSelector('#sx-panel-body .bgx-randomise', { timeout: 15000 });
  await page.waitForTimeout(300);
  h.assert(await h.noOverflow(page), 'no sideways scroll in the creator');
  h.assert.noErrors(page);
};

module.exports = cases;

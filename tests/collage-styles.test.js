'use strict';
/* Collage styles: a switch keeps the person's photos, edits, own layers and undo history (one step); the chooser only
   offers styles that take the current photo count; every style lays out its whole min..max range. */

/* Ingests n of the person's "own" photos (pool files renamed, no pool source) and builds a builder collage. */
async function own(page, n, opts) {
  return page.evaluate(async ([n, opts]) => {
    const c = window.LEStudio;
    const data = await LE.collage.photos();
    const ids = [];
    for (let i = 0; i < n; i++) {
      const p = data.photos[i * 5 % data.photos.length];
      const blob = await (await fetch('/' + p.file)).blob();
      ids.push((await c.ingest(new File([blob], 'mine-' + i + '.jpg', { type: 'image/jpeg' }))).id);
    }
    LEStudioCollage.createGrid(c, ids, opts || {});
    return ids;
  }, [n, opts || null]);
}
const slots = (d) => d.layers.filter((l) => l.type === 'image' && l.slot);
const undoLen = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const cases = {};

cases['a style switch keeps photos, edits and own layers, and is one undo step with history intact'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  await h.openPanel(page, 'apps', { app: 'collage' });
  const ids = await own(page, 5);
  await page.waitForTimeout(300);
  /* Edits the person made before switching: a filter and a reframe on one photo, a spacing tweak, their own text. */
  const prep = await page.evaluate(() => {
    const c = window.LEStudio;
    const first = c.scene.layers().find((l) => l.slot);
    c.scene.update(first.id, { filter: { name: 'mono', intensity: 80 }, crop: { x: 0.1, y: 0.05, w: 0.6, h: 0.6 } });
    LEStudioCollage.tune(c, { spacing: 30 });
    const tid = c.scene.add({ type: 'text', text: 'Our trip', x: 100, y: 100, w: 400, h: 80, size: 60 });
    c.scene.select([]);
    return { first: first.id, tid };
  });
  const before = await h.doc(page);
  const pages0 = await page.evaluate(() => window.LEStudio.S.project.pages.length);
  const n0 = await undoLen(page);
  h.assert(n0 >= 3, 'history before the switch: ' + n0);
  await page.waitForSelector('.sx-cl-style[data-style="prints"]');
  await page.click('.sx-cl-style[data-style="prints"]');
  await page.waitForTimeout(400);
  const d = await h.doc(page);
  const s = slots(d);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.pages.length), pages0, 'same page, no new page');
  h.assert.equal(d.collage.style, 'prints', 'style stored');
  h.assert.equal(s.length, 5, 'five photo cells');
  h.assert.equal(s.map((l) => l.src).join(), slots(before).map((l) => l.src).join(), 'same photos in the same order');
  h.assert(s.every((l) => ids.includes(l.src)), 'no sample photos');
  h.assert.equal(s.map((l) => l.id).join(), slots(before).map((l) => l.id).join(), 'same layers (edits travel with them)');
  const f = s.find((l) => l.id === prep.first);
  h.assert(f.filter && f.filter.name === 'mono', 'filter kept');
  const fb = slots(before).find((l) => l.id === prep.first);
  const cx = (k) => k.crop.x + k.crop.w / 2, cy = (k) => k.crop.y + k.crop.h / 2;
  h.assert(Math.abs(cx(f) - cx(fb)) < 0.06 && Math.abs(cy(f) - cy(fb)) < 0.06, 'crop centre kept');
  h.assert(d.layers.some((l) => l.id === prep.tid && l.text === 'Our trip'), 'own text kept');
  h.assert(d.collage.decor.length === 5 && d.collage.decor.every((id) => d.layers.some((l) => l.id === id)), 'print cards drawn: ' + d.collage.decor.length);
  h.assert(s.some((l) => Math.abs(l.rotation) > 0.3), 'prints are tilted');
  h.assert.equal(d.collage.spacing, 30, 'tuned spacing kept');
  h.assert.equal(d.background.color, '#E9E3D8', 'style background (page was the default white)');
  h.assert.equal(await undoLen(page), n0 + 1, 'one undo step');
  /* The cards sit right under their photos; the person's text stays on top. */
  const idx = (id) => d.layers.findIndex((l) => l.id === id);
  h.assert(d.collage.decor.every((cid, i) => idx(cid) < idx(s[i].id)), 'each card under its photo');
  h.assert(idx(prep.tid) > Math.max(...s.map((l) => idx(l.id))), 'own text above the collage');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(150);
  const back = await h.doc(page);
  h.assert(h.sameDoc ? h.sameDoc(back, before) : JSON.stringify(back.layers) === JSON.stringify(before.layers), 'undo restores the exact page');
  h.assert.equal(JSON.stringify(back.collage), JSON.stringify(before.collage), 'undo restores the collage meta');
  h.assert.equal(await undoLen(page), n0, 'earlier history still there');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.doc(page)).layers.some((l) => l.id === prep.tid), false, 'older steps undo too');
  await page.evaluate(() => { window.LEStudio.scene.redo(); window.LEStudio.scene.redo(); });
  await page.waitForTimeout(200);
  h.assert.equal((await h.doc(page)).collage.style, 'prints', 'redo brings the style back');
  /* Switch again (prints → heart → classic): photos still all there, decor replaced, not piled up. */
  for (const id of ['heart', 'bento', 'grid']) {
    await page.click('.sx-cl-style[data-style="' + id + '"]');
    await page.waitForTimeout(300);
    const dd = await h.doc(page);
    h.assert.equal(dd.collage.style, id, id + ' applied');
    h.assert.equal(slots(dd).map((l) => l.src).join(), slots(before).map((l) => l.src).join(), id + ': photos kept');
    h.assert.equal(dd.layers.filter((l) => /^Print \d/.test(l.name)).length, 0, id + ': old cards gone');
  }
  h.assert.equal((await h.doc(page)).background.color, '#FFFFFF', 'back to Classic brings its white back');
  h.assert.noErrors(page);
};

cases['templates tab applies onto the same page with the person\'s photos, one undo step'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  await h.openPanel(page, 'apps', { app: 'collage' });
  const ids = await own(page, 4);
  await page.waitForTimeout(300);
  const pages0 = await page.evaluate(() => window.LEStudio.S.project.pages.length);
  const n0 = await undoLen(page);
  await page.click('.sx-cl-tabs button:has-text("Templates")');
  await page.waitForSelector('.sx-cg-card');
  /* With photos on the page the list defaults to templates that take exactly that many. */
  h.assert(await page.isVisible('.sx-cg-chip[aria-pressed="true"]:has-text("Fits your 4")'), 'fits filter on');
  const okCount = await page.evaluate(() => [...document.querySelectorAll('.sx-cg-card small')].every((s) => /^4 photos/.test(s.textContent)));
  h.assert(okCount, 'only 4-photo templates');
  await page.click('.sx-cg-grid .sx-cg-card >> nth=0');
  await page.waitForTimeout(1500);
  const d = await h.doc(page);
  const s = slots(d);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.pages.length), pages0, 'same page');
  h.assert(d.collage.template, 'template meta');
  h.assert.equal(s.filter((l) => l.src).map((l) => l.src).sort().join(), ids.slice().sort().join(), 'all four photos, no samples');
  h.assert.equal(await undoLen(page), n0 + 1, 'one undo step');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(150);
  const back = await h.doc(page);
  h.assert(back.collage && back.collage.style && !back.collage.template, 'undo brings the builder collage back');
  /* A template with more cells than photos leaves the extra cells empty (never samples). */
  const more = await page.evaluate(async (ids) => {
    const c = window.LEStudio;
    const idx = await LE.collage.index();
    const t = idx.templates.find((x) => x.slots >= 7);
    await LEStudioCollage.applyTemplate(c, t, {});
    const s = c.scene.layers().filter((l) => l.slot);
    return { n: s.length, mine: s.filter((l) => ids.includes(l.src)).length, other: s.filter((l) => l.src && !ids.includes(l.src)).length };
  }, ids);
  h.assert(more.mine === 4 && more.other === 0, 'extra cells stay empty: ' + JSON.stringify(more));
  h.assert.noErrors(page);
};

cases['the style chooser lists only styles that take the photo count, with previews of the person\'s photos'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  await h.openPanel(page, 'apps', { app: 'collage' });
  await own(page, 1);
  await page.waitForTimeout(400);
  for (const n of [1, 3, 8, 12, 20]) {
    if (n > 1) {
      await page.evaluate((n) => LEStudioCollage.setCount(window.LEStudio, n), n);
      await page.waitForTimeout(250);
    }
    const res = await page.evaluate((n) => ({
      shown: [...document.querySelectorAll('.sx-cl-style')].map((b) => b.getAttribute('data-style')),
      want: LEStudioCollage.styles(n).map((s) => s.id),
      ranges: LE.collage.STYLES.map((s) => [s.id, s.min, s.max]),
      svgs: document.querySelectorAll('.sx-cl-style .sx-cl-prev svg').length,
      note: (document.querySelector('.sx-cl-fitnote') || {}).textContent
    }), n);
    h.assert.equal(res.shown.join(), res.want.join(), n + ' photos: shown styles');
    res.ranges.forEach(([id, min, max]) => h.assert.equal(res.shown.includes(id), n >= min && n <= max, n + ' photos: ' + id + ' ' + min + '–' + max));
    h.assert.equal(res.svgs, res.shown.length, 'every card has a preview');
    h.assert(new RegExp(res.shown.length + ' styles fit ' + n).test(res.note), 'fit note: ' + res.note);
  }
  h.assert((await page.evaluate(() => LE.collage.STYLES.length)) >= 20, 'twenty or more styles');
  /* Previews use the person's own thumbnails (the one photo they added). */
  await page.evaluate(() => LEStudioCollage.setCount(window.LEStudio, 3));
  await page.waitForFunction(() => document.querySelectorAll('.sx-cl-style .sx-cl-prev svg image').length > 10, null, { timeout: 8000 });
  /* Keyboard: arrows move between cards; Enter switches. */
  await page.focus('.sx-cl-style[aria-selected="true"]');
  await page.keyboard.press('ArrowRight');
  const next = await page.evaluate(() => document.activeElement.getAttribute('data-style'));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  h.assert.equal((await h.doc(page)).collage.style, next, 'keyboard switch');
  h.assert.noErrors(page);
};

/* Every style at its smallest and largest count, on square and story pages. */
cases['every style lays out its min and max photo counts'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  const res = await page.evaluate(async () => {
    const c = window.LEStudio;
    const bad = [];
    let runs = 0;
    for (const st of LE.collage.STYLES) {
      for (const aspect of ['1:1', '9:16']) {
        for (const n of [st.min, st.max]) {
          c.scene.load(LE.Scene.blank(1080, 1080));
          LEStudioCollage.createGrid(c, new Array(n).fill(''), { style: st.id, aspect });
          const d = c.scene.toJSON();
          const s = d.layers.filter((l) => l.slot);
          runs++;
          const why = [];
          if (d.collage.style !== st.id) why.push('style ' + d.collage.style);
          if (s.length !== n) why.push('cells ' + s.length);
          if (!s.every((l) => [l.x, l.y, l.w, l.h].every(Number.isFinite) && l.w >= 8 && l.h >= 8)) why.push('geometry');
          if (!s.every((l) => l.rotation || (l.x >= -1 && l.y >= -1 && l.x + l.w <= d.width + 1 && l.y + l.h <= d.height + 1))) why.push('outside page');
          if (!(d.collage.decor || []).every((id) => d.layers.some((l) => l.id === id))) why.push('decor');
          if (LEStudioCollage.drift(c) !== 0) why.push('drift ' + LEStudioCollage.drift(c));
          if (why.length) bad.push(st.id + ' ' + n + ' ' + aspect + ': ' + why.join(', '));
        }
      }
    }
    return { bad, runs };
  });
  h.assert.equal(res.bad.length, 0, res.bad.slice(0, 6).join(' | '));
  h.assert(res.runs >= 80, 'runs: ' + res.runs);
  h.assert.noErrors(page);
};

cases['removing and adding photos re-flows the style; out-of-range counts fall back to Classic'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  await h.openPanel(page, 'apps', { app: 'collage' });
  const ids = await own(page, 4, { style: 'bento' });
  await page.waitForTimeout(300);
  h.assert.equal((await h.doc(page)).collage.style, 'bento', 'made in bento');
  const n0 = await undoLen(page);
  await page.click('.sx-cl-thumb-x[aria-label="Remove photo 2"]');
  await page.waitForTimeout(250);
  let d = await h.doc(page);
  h.assert.equal(slots(d).length, 3, 'one removed');
  h.assert.equal(slots(d).map((l) => l.src).join(), [ids[0], ids[2], ids[3]].join(), 'the rest keep their order');
  h.assert.equal(d.collage.style, 'bento', 'still bento at 3');
  h.assert.equal(await page.evaluate(() => LEStudioCollage.drift(window.LEStudio)), 0, 'no drift');
  h.assert.equal(await undoLen(page), n0 + 1, 'remove is one step');
  await page.click('.sx-cl-thumb-x[aria-label="Remove photo 3"]');
  await page.waitForTimeout(250);
  d = await h.doc(page);
  h.assert(slots(d).length === 2 && d.collage.style === 'grid', 'bento needs 3: fell back to Classic');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.waitForTimeout(200);
  d = await h.doc(page);
  h.assert(slots(d).length === 3 && d.collage.style === 'bento', 'undo brings bento and the photo back');
  h.assert.noErrors(page);
};

cases['undo after a style switch, then a slider: the slider starts from the document, not the old panel'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['collage']);
  await h.openPanel(page, 'apps', { app: 'collage' });
  await own(page, 4);
  await page.waitForTimeout(300);
  await page.click('.sx-cl-style[data-style="soft"]');
  await page.waitForTimeout(300);
  /* Undo and slide at once, before the panel has redrawn. */
  await page.evaluate(() => {
    window.LEStudio.scene.undo();
    const node = [...document.querySelectorAll('#sx-panel-body .sx-slider')].find((n) => n.querySelector('label').textContent === 'Between photos');
    const input = node.querySelector('input');
    input.dispatchEvent(new Event('pointerdown'));
    input.value = 44; input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(250);
  const d = await h.doc(page);
  h.assert.equal(d.collage.style, 'grid', 'the undone style is not written back');
  h.assert.equal(d.collage.spacing, 44, 'spacing applied');
  h.assert.equal((d.background.color || '#FFFFFF').toUpperCase(), '#FFFFFF', 'background from the undone state');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  cases['phone at ' + vp + ': style carousel scrolls sideways inside the panel, tap switches'] = async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, vp);
    await h.need(page, ['collage']);
    await h.openPanel(page, 'apps', { app: 'collage' });
    await own(page, 5);
    await page.waitForSelector('.sx-cl-style');
    h.assert(await h.noOverflow(page), 'no page overflow');
    const geo = await page.evaluate(() => {
      const row = document.querySelector('.sx-cl-carousel');
      const card = document.querySelector('.sx-cl-style .sx-cl-prev').getBoundingClientRect();
      return { scroll: row.scrollWidth > row.clientWidth, w: card.width, h: card.height };
    });
    h.assert(geo.scroll, 'carousel scrolls');
    h.assert(geo.w >= 96 && geo.h >= 96, 'big tap targets: ' + JSON.stringify(geo));
    await page.evaluate(() => document.querySelector('.sx-cl-style[data-style="circles"]').scrollIntoView({ inline: 'center' }));
    await page.tap('.sx-cl-style[data-style="circles"]');
    await page.waitForTimeout(400);
    h.assert.equal((await h.doc(page)).collage.style, 'circles', 'tap switched');
    h.assert(await h.noOverflow(page), 'no overflow after switch');
    h.assert.noErrors(page);
  };
});

module.exports = cases;

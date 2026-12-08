'use strict';
/* Pattern maker 2.0: patterns made from the icon packs and their 34 styles. Sets resolve to icons, a style switch changes every
   motif at once (and instantly), every arrangement tiles seamlessly, a seed gives the same result, the settings survive a save,
   and none of it costs anything before the Patterns tab or the maker is opened. */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
const bg = (page) => page.evaluate(() => window.LEStudio.scene.toJSON().background);

async function blank(h, browser, base, viewport) {
  const page = await h.newDesign(browser, base, viewport || 'desktop', 'Instagram post');
  await h.need(page, ['background', 'patterns', 'patternmaker']);
  await page.evaluate(() => { try { localStorage.removeItem('le-my-patterns'); } catch (e) {} });
  return page;
}
/* The maker is a studio dialog (LE.lab): library (Patterns | Icon sets | Icons), stage, settings, footer. */
const ready = (page) => page.waitForFunction(() => { const a = document.querySelector('#sx-modal .sxp-apply'); return !!a && !a.disabled && document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif img[src]').length >= 3; }, null, { timeout: 20000 });
async function openMaker(h, page) {
  await h.openPanel(page, 'background', { tab: 'patterns' });
  await page.waitForFunction(() => !!document.querySelector('.sxp-make'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('.sxp-make').click());
  await ready(page);
}
/* Shows a library tab: looks (Patterns), sets (Icon sets) or icons (Icons). */
const lib = (page, id) => page.evaluate((i) => document.querySelector('#sx-modal .sxp-modes button[data-v="' + i + '"]').click(), id);
/* Opens the style grid in Your icons. */
async function openStyles(page) {
  await page.evaluate(() => { const b = document.querySelector('#sx-modal .sxpm-stylecur'); if (b.getAttribute('aria-expanded') !== 'true') b.click(); });
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-style').length >= 35, null, { timeout: 15000 });
}
const maker = (page) => page.evaluate(() => { const m = window.LEStudioPatterns.maker(); return m ? JSON.parse(JSON.stringify(m.spec)) : null; });
const styleOf = (ref) => (/^withicons:([\w-]+)\//.exec(ref) || [])[1];

const cases = {};

cases['sets: 30+ themed sets, every one resolves to real icons in the index'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const out = await page.evaluate(async () => {
    const sets = (await LE.patternMaker.sets()).sets;
    await LE.assets.load('withicons');
    const bad = [], small = [];
    sets.forEach((s) => { s.icons.forEach((n) => { if (!LE.assets.withiconsHas(n)) bad.push(s.id + '/' + n); }); if (s.icons.length < 8) small.push(s.id); });
    return { ids: sets.map((s) => s.id), bad, small, names: sets.map((s) => s.name) };
  });
  h.assert(out.ids.length >= 30, '30+ sets: ' + out.ids.length);
  for (const want of 'food coffee fruit travel tech school medical beauty pets nature weather sports music party wedding christmas diwali eid baby finance realestate fitness gaming space ocean garden bakery kitchen office love'.split(' ')) h.assert(out.ids.indexOf(want) >= 0, 'set ' + want);
  h.assert.equal(out.bad.length, 0, 'every set icon exists: ' + out.bad.join(','));
  h.assert.equal(out.small.length, 0, 'every set has 8+ icons: ' + out.small.join(','));
  /* A few sets built for real: they become motifs (self-contained SVG), in the chosen style. */
  const built = await page.evaluate(async () => {
    const d = await LE.patternMaker.sets();
    const res = {};
    for (const id of ['food', 'christmas', 'diwali', 'space']) {
      const set = d.sets.find((s) => s.id === id);
      const spec = LE.patternMaker.blank();
      spec.maker.items = set.icons.slice(0, 8).map((n) => 'wi:' + n); spec.maker.style = 'solid';
      const r = await LE.patternMaker.build(spec);
      res[id] = { ok: r.ok, missing: r.missing.length, n: spec.motifs.length, safe: spec.motifs.every((m) => /^<svg[\s>]/.test(m.svg) && !/<script/i.test(m.svg)) };
    }
    return res;
  });
  Object.keys(built).forEach((k) => { h.assert(built[k].ok && built[k].n === 8 && built[k].safe && !built[k].missing, k + ' resolves to 8 motifs: ' + JSON.stringify(built[k])); });
  h.assert.noErrors(page);
};

cases['gallery: opens on real previews, one tap applies a pattern that remembers how it was made'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await h.openPanel(page, 'background', { tab: 'patterns' });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxp-gallery .sxp-gtile').length >= 20, null, { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .sxp-gallery .sxp-gtile i.is-in').length >= 2, null, { timeout: 25000 });
  const first = await page.evaluate(() => document.querySelector('#sx-panel-body .sxp-gallery .sxp-gtile').dataset.id);
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate(() => document.querySelector('#sx-panel-body .sxp-gallery .sxp-gtile[data-id="g-island-hop"]').click());
  await page.waitForFunction(() => { const b = window.LEStudio.scene.toJSON().background; return b.spec && b.spec.id === 'g-island-hop'; }, null, { timeout: 20000 });
  const b = await bg(page);
  h.assert(b.spec.kind === 'motif' && b.spec.maker && b.spec.maker.set === 'travel' && b.spec.maker.style === 'gloss' && b.spec.maker.items.length === 6, 'gallery pattern carries its recipe: ' + JSON.stringify(b.spec.maker));
  h.assert(b.spec.motifs.every((m) => /^withicons:gloss\//.test(m.ref)), 'motifs are the gloss style: ' + b.spec.motifs.map((m) => m.ref));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one undo step');
  /* Then refine: the maker opens on the same settings. */
  await page.waitForFunction(() => !!document.querySelector('.sxp-cur'), null, { timeout: 8000 });
  await page.evaluate(() => document.querySelector('.sxp-make').click());
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif').length === 6, null, { timeout: 15000 });
  /* A pattern made from a set opens on the Icon sets library, with its set marked. */
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-set[aria-pressed="true"]'), null, { timeout: 15000 });
  await openStyles(page);
  const reopened = await page.evaluate(() => ({
    set: document.querySelector('#sx-modal .sxp-set[aria-pressed="true"]') && document.querySelector('#sx-modal .sxp-set[aria-pressed="true"]').dataset.set,
    style: document.querySelector('#sx-modal .sxp-style.is-on') && document.querySelector('#sx-modal .sxp-style.is-on').dataset.style,
    layout: document.querySelector('#sx-modal .sxp-layout[aria-pressed="true"]').dataset.layout
  }));
  h.assert.equal(reopened.set, 'travel', 'set shown');
  h.assert.equal(reopened.style, 'gloss', 'style shown');
  h.assert.equal(reopened.layout, 'diamond', 'layout shown');
  h.assert(first.indexOf('g-') === 0, 'gallery ids');
  h.assert.noErrors(page);
};

cases['style: all motifs switch together, instantly, with no new download'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await openMaker(h, page);
  await lib(page, 'sets');
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-set[data-set="food"]'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-set[data-set="food"]').click());
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.maker.items.length >= 6 && window.LEStudioPatterns.maker().spec.motifs.length === window.LEStudioPatterns.maker().spec.maker.items.length, null, { timeout: 20000 });
  await openStyles(page);
  let spec = await maker(page);
  const before = spec.motifs.map((m) => m.svg);
  const items = spec.maker.items.length;
  /* The icons' other styles arrive quietly in the background (one small file per icon); once they have, every switch is free. */
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.maker.items.every((n) => ['clay', 'pixel', 'kawaii', 'soft-3d', 'sketch'].every((s) => LE.assets.hasIconStyle(s, n.slice(3)))), null, { timeout: 20000 });
  const reqs = [];
  page.on('request', (r) => { if (/withicons\//.test(r.url())) reqs.push(r.url()); });
  const styles = ['clay', 'pixel', 'kawaii', 'line', 'soft-3d'];
  let prev = before;
  for (const s of styles) {
    const t0 = Date.now();
    await page.evaluate((id) => document.querySelector('#sx-modal .sxp-style[data-style="' + id + '"]').click(), s);
    await page.waitForFunction((id) => window.LEStudioPatterns.maker().spec.motifs.every((m) => m.ref.indexOf('withicons:' + id + '/') === 0), s, { timeout: 5000 });
    const ms = Date.now() - t0;
    spec = await maker(page);
    h.assert.equal(spec.motifs.length, items, s + ': every motif kept');
    h.assert(spec.motifs.every((m, i) => styleOf(m.ref) === s && m.svg !== prev[i]), s + ': every motif changed to the new style');
    h.assert(ms < 1500, s + ': switched in ' + ms + 'ms');
    prev = spec.motifs.map((m) => m.svg);
  }
  h.assert.equal(reqs.length, 0, 'no download for any style switch (all 34 styles of an icon arrive in one file): ' + reqs.length);
  /* Mixed styles: a style per motif, the same on every shuffle of the same seed. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-style[data-style="mix"]').click());
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.maker.style === 'mix' && new Set(window.LEStudioPatterns.maker().spec.motifs.map((m) => m.ref.split('/')[0])).size >= 3, null, { timeout: 10000 });
  const mixed = await maker(page);
  h.assert(new Set(mixed.motifs.map((m) => styleOf(m.ref))).size >= 3, 'mix uses several styles: ' + mixed.motifs.map((m) => styleOf(m.ref)));
  h.assert.noErrors(page);
};

cases['layouts: all ten arrangements tile seamlessly (pixel columns and rows at the tile edges)'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const res = await page.evaluate(async () => {
    await LE.motifBoot.load(window.LEStudio.scene);
    const d = await LE.patternMaker.sets();
    const set = d.sets.find((s) => s.id === 'food');
    const out = {};
    for (const layout of LE.patternMaker.layouts) {
      const spec = LE.patternMaker.blank();
      spec.maker.items = set.icons.slice(0, 7).map((n) => 'wi:' + n); spec.maker.style = 'solid';
      Object.assign(spec, { layout, size: 0.07, spacing: 0.5, rotation: 15, flip: true, seed: 11, colors: ['#222222', '#d33'], bg: '#ffffff' });
      spec.jitter = { rotate: 40, scale: 0.3 };
      await LE.patternMaker.build(spec);
      const cv = await LE.motif.tileCanvas(spec, { size: 640, bg: false });
      const w = cv.width, hh = cv.height;
      const px = cv.getContext('2d').getImageData(0, 0, w, hh).data;
      const A = (x, y) => px[(y * w + x) * 4 + 3] / 255;
      /* mean change between neighbouring columns (rows) inside the tile, and across the seam (last to first) */
      let inC = 0, seamC = 0, inR = 0, seamR = 0, ink = 0;
      for (let y = 0; y < hh; y++) { for (let x = 0; x < w - 1; x++) inC += Math.abs(A(x, y) - A(x + 1, y)); seamC += Math.abs(A(w - 1, y) - A(0, y)); }
      for (let x = 0; x < w; x++) { for (let y = 0; y < hh - 1; y++) inR += Math.abs(A(x, y) - A(x, y + 1)); seamR += Math.abs(A(x, hh - 1) - A(x, 0)); }
      for (let i = 3; i < px.length; i += 4) ink += px[i] / 255;
      /* a control: the same picture cut 9 px off its seam is NOT continuous across the new edge */
      let cutC = 0;
      for (let y = 0; y < hh; y++) cutC += Math.abs(A(w - 10, y) - A(0, y));
      out[layout] = { inC: inC / (hh * (w - 1)), seamC: seamC / hh, inR: inR / (w * (hh - 1)), seamR: seamR / w, ink: ink / (w * hh), cutC: cutC / hh, w, h: hh };
    }
    return out;
  });
  const names = Object.keys(res);
  h.assert.equal(names.length, 10, 'ten arrangements: ' + names);
  names.forEach((k) => {
    const r = res[k];
    h.assert(r.ink > 0.04 && r.ink < 0.7, k + ' has motifs on the tile: ' + r.ink.toFixed(3));
    h.assert(r.seamC <= r.inC * 2 + 0.012, k + ' columns continue across the left/right seam: seam ' + r.seamC.toFixed(4) + ' vs inside ' + r.inC.toFixed(4));
    h.assert(r.seamR <= r.inR * 2 + 0.012, k + ' rows continue across the top/bottom seam: seam ' + r.seamR.toFixed(4) + ' vs inside ' + r.inR.toFixed(4));
  });
  /* The check can tell: a cut edge (9 px inside the tile) is far less continuous than the real seam in most arrangements. */
  const worse = names.filter((k) => res[k].cutC > res[k].seamC * 1.5).length;
  h.assert(worse >= 6, 'the seam test discriminates (a cut edge is rougher in ' + worse + ' of 10)');
  h.assert.noErrors(page);
};

cases['scatter: Poisson-disc motifs never overlap, even across the tile edge'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.motifBoot.load(window.LEStudio.scene);
    const d = await LE.patternMaker.sets();
    const spec = LE.patternMaker.blank();
    spec.maker.items = d.sets.find((s) => s.id === 'pets').icons.slice(0, 8).map((n) => 'wi:' + n);
    Object.assign(spec, { layout: 'poisson', size: 0.08, spacing: 0.3, seed: 5 });
    spec.jitter = { rotate: 0, scale: 0.4 };
    await LE.patternMaker.build(spec);
    const pl = LE.motif.plan(LE.Scene.motifOf(spec), 1080, 1080);
    let minGap = 1e9;
    for (let i = 0; i < pl.items.length; i++) for (let j = i + 1; j < pl.items.length; j++) {
      let dx = Math.abs(pl.items[i].x - pl.items[j].x), dy = Math.abs(pl.items[i].y - pl.items[j].y);
      if (dx > pl.pw / 2) dx = pl.pw - dx;
      if (dy > pl.ph / 2) dy = pl.ph - dy;
      minGap = Math.min(minGap, Math.hypot(dx, dy) - (pl.items[i].s + pl.items[j].s) / 2);
    }
    return { n: pl.items.length, minGap, S: pl.S };
  });
  h.assert(r.n >= 20, 'a full tile of motifs: ' + r.n);
  h.assert(r.minGap >= -0.5, 'no two motifs overlap (smallest gap ' + r.minGap.toFixed(1) + ' px at size ' + r.S.toFixed(0) + ')');
  h.assert.noErrors(page);
};

cases['seed: the same seed gives the same pattern; New arrangement re-rolls only the random parts; Shuffle is a designed, undoable new look'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.motifBoot.load(window.LEStudio.scene);
    const d = await LE.patternMaker.sets();
    const mk = async (seed, layout) => {
      const spec = LE.patternMaker.blank();
      spec.maker.items = d.sets.find((s) => s.id === 'travel').icons.slice(0, 6).map((n) => 'wi:' + n); spec.maker.style = 'line';
      Object.assign(spec, { layout, size: 0.07, spacing: 0.6, seed });
      spec.jitter = { rotate: 60, scale: 0.35 }; spec.maker.colorMode = 'random';
      await LE.patternMaker.build(spec);
      const s = LE.Scene.motifOf(spec);
      const cv = await LE.motif.tileCanvas(s, { size: 256 });
      return { svg: LE.motif.tileSvg(s, {}), png: cv.toDataURL(), items: JSON.stringify(LE.motif.plan(s, 1080, 1080).items.map((i) => [i.x, i.y, i.rot, i.s, i.mi, i.ci])) };
    };
    const out = {};
    for (const layout of ['poisson', 'scatter', 'grid']) {
      const a = await mk(42, layout), b = await mk(42, layout), c2 = await mk(43, layout);
      out[layout] = { same: a.svg === b.svg && a.png === b.png && a.items === b.items, differs: a.items !== c2.items, svgLen: a.svg.length };
    }
    return out;
  });
  Object.keys(r).forEach((k) => {
    h.assert(r[k].same, k + ': the same seed draws the identical tile (SVG, PNG and item positions)');
    h.assert(r[k].differs, k + ': another seed changes it');
  });
  /* In the maker: New arrangement re-rolls the seed and keeps the icons, style, layout and colours. */
  await openMaker(h, page);
  const a = await maker(page);
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-arrange').click());
  await page.waitForTimeout(300);
  const b = await maker(page);
  h.assert(a.seed !== b.seed, 'new arrangement changed the seed: ' + a.seed + ' -> ' + b.seed);
  h.assert.equal(canon(a.maker), canon(b.maker), 'new arrangement kept what the pattern is made of');
  h.assert.equal(canon(a.motifs), canon(b.motifs), 'new arrangement kept the motifs');
  h.assert.equal(a.layout + a.size + a.spacing + canon(a.colors), b.layout + b.size + b.spacing + canon(b.colors), 'new arrangement kept layout, size, spacing and colours');
  /* Shuffle is designed: a new look (layout or colours) that keeps your icons and style, where the main colour reads on the ground. */
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const ratio = (x, y) => { const p = lum(x), q = lum(y); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
  let prev = b;
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => document.querySelector('#sx-modal .sxp-shuf').click());
    await page.waitForTimeout(200);
    const s = await maker(page);
    h.assert.equal(canon(s.maker.items), canon(prev.maker.items), 'shuffle keeps the icons');
    h.assert.equal(s.maker.style, prev.maker.style, 'shuffle keeps the style');
    h.assert(s.layout !== prev.layout || canon(s.colors) !== canon(prev.colors) || s.bg !== prev.bg, 'shuffle changes the look');
    h.assert(ratio(s.colors[0], s.bg) >= 2.5, 'the main colour reads on the ground: ' + s.colors[0] + ' on ' + s.bg);
    h.assert(s.size >= 0.04 && s.size <= 0.12 && s.spacing >= 0.3 && s.spacing <= 1.3, 'size and spacing in a designed range: ' + s.size + ' ' + s.spacing);
    prev = s;
  }
  /* Undo walks the shuffles back. */
  for (let i = 0; i < 6; i++) await page.evaluate(() => document.querySelector('#sx-modal .sxpm-undo').click());
  await page.waitForTimeout(200);
  const back = await maker(page);
  h.assert.equal(back.layout + back.bg + canon(back.colors) + back.seed, b.layout + b.bg + canon(b.colors) + b.seed, 'undo restores the look before the shuffles');
  h.assert.noErrors(page);
};

cases['maker: set, style, layout and colours build a pattern; settings round-trip through a project save and reopen'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await openMaker(h, page);
  /* Library: a set. */
  await lib(page, 'sets');
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-set[data-set="christmas"]'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-set[data-set="christmas"]').click());
  await page.waitForFunction(() => { const m = window.LEStudioPatterns.maker().spec; return m.maker.set === 'christmas' && m.motifs.length === m.maker.items.length && m.motifs.length >= 6; }, null, { timeout: 20000 });
  /* Your icons: a style. */
  await openStyles(page);
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-style[data-style="sticker"]').click());
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.motifs.every((m) => m.ref.indexOf('withicons:sticker/') === 0), null, { timeout: 10000 });
  /* Layout (one of the more arrangements) and Rotation. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-layout[data-layout="concentric"]').click());
  await page.evaluate(() => { const l = document.querySelector('#sx-modal [data-le-help="pattern.flip"] input'); l.checked = true; l.dispatchEvent(new Event('change')); });
  /* Colours. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-modechips [data-cmode="random"]').click());
  await page.evaluate(() => [...document.querySelectorAll('#sx-modal .sxp-palchip')].find((n) => /Citrus/.test(n.textContent)).click());
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-bgs .sx-lab-swatch:nth-child(3)').click());
  await page.evaluate(() => { document.querySelector('#sx-modal #sxpm-name').value = 'Winter'; });
  const live = await maker(page);
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply').click());
  await page.waitForTimeout(400);
  const b = await bg(page);
  h.assert(b.spec.kind === 'motif' && b.spec.layout === 'concentric' && b.spec.flip === true, 'layout and flip applied: ' + b.spec.layout + ' ' + b.spec.flip);
  h.assert.equal(b.spec.maker.set, 'christmas', 'set remembered');
  h.assert.equal(b.spec.maker.style, 'sticker', 'style remembered');
  h.assert.equal(b.spec.maker.colorMode, 'random', 'colour mode remembered');
  h.assert.equal(b.spec.cycle, 'random', 'random colours');
  h.assert.equal(b.spec.colors.join(','), '#F28C28,#F5C242,#7FB069', 'palette applied');
  h.assert.equal(b.spec.name, 'Winter', 'named');
  h.assert.equal(canon(b.spec.maker.items), canon(live.maker.items), 'the icons are the ones chosen');
  /* Round trips: .leproject and the open design file keep the whole recipe. */
  const rt = await page.evaluate(async () => {
    const c = window.LEStudio;
    if (window.LE.modules && window.LE.modules.need) await window.LE.modules.need('design');
    c.syncProject();
    const blob = await LE.project.exportFile(c.S.project, {});
    const p = await LE.project.importFile(new File([blob], 'p.leproject'));
    const back = await LE.design.parse(LE.design.stringify(c.S.project, {}).text);
    return { now: c.scene.toJSON().background, project: p.pages[0].background, design: back.project.pages[0].background };
  });
  h.assert.equal(canon(rt.project), canon(rt.now), '.leproject keeps the pattern and its recipe');
  h.assert.equal(canon(rt.design.spec), canon(rt.now.spec), 'design file keeps the pattern and its recipe');
  /* Reopen: the maker shows exactly these settings. */
  await h.openPanel(page, 'background', { tab: 'patterns' });
  await page.waitForFunction(() => !!document.querySelector('.sxp-make'), null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector('.sxp-make').click());
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif').length >= 6, null, { timeout: 15000 });
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-set[aria-pressed="true"]'), null, { timeout: 15000 });
  await openStyles(page);
  const shown = await page.evaluate(() => ({
    set: document.querySelector('#sx-modal .sxp-set[aria-pressed="true"]').dataset.set,
    style: document.querySelector('#sx-modal .sxp-style.is-on').dataset.style,
    layout: document.querySelector('#sx-modal .sxp-layout[aria-pressed="true"]').dataset.layout,
    mode: document.querySelector('#sx-modal .sxp-modechips [aria-pressed="true"]').dataset.cmode,
    flip: document.querySelector('#sx-modal [data-le-help="pattern.flip"] input').checked,
    name: document.querySelector('#sx-modal #sxpm-name').value
  }));
  h.assert.equal(JSON.stringify(shown), JSON.stringify({ set: 'christmas', style: 'sticker', layout: 'concentric', mode: 'random', flip: true, name: '' }), 'reopening shows the same settings: ' + JSON.stringify(shown));
  h.assert.noErrors(page);
};

cases['motifs: pick your own (search, tray, remove), shapes, emoji, your own SVG, and Surprise me'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await openMaker(h, page);
  await lib(page, 'icons');
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-pick[data-item^="wi:"]').length >= 20, null, { timeout: 15000 });
  /* Search the icon library, multi-select into the tray, remove one. */
  await page.evaluate(() => { const i = document.querySelector('#sx-modal .sxpm-libtop .sx-lab-search input'); i.value = 'cake'; i.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-pick[data-item="wi:cake"]'), null, { timeout: 10000 });
  await page.evaluate(() => { while (document.querySelector('#sx-modal .sxp-chosen .sxp-chip-motif')) document.querySelector('#sx-modal .sxp-chosen .sxp-chip-motif').click(); });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-pick[data-item="wi:cake"]').click());
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif').length === 1, null, { timeout: 8000 });
  await page.evaluate(() => { const i = document.querySelector('#sx-modal .sxpm-libtop .sx-lab-search input'); i.value = 'balloon'; i.dispatchEvent(new Event('input')); });
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-pick[data-item="wi:balloon"]'), null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-pick[data-item="wi:balloon"]').click());
  /* Shapes and emoji as motifs. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-sets [data-set="shape"]').click());
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-pick[data-item^="shape:"]').length >= 12, null, { timeout: 10000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-pick[data-item="shape:star"]').click());
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-sets [data-set="emoji"]').click());
  await page.waitForFunction(() => !!document.querySelector('#sx-modal .sxp-pick[data-item="emoji:lemon"]'), null, { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-pick[data-item="emoji:lemon"]').click());
  /* The user's own SVG. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-sets [data-set="up"]').click());
  await page.setInputFiles('#sx-modal .sxp-upload input', { name: 'blob.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>alert(1)</script><path d="M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0z" fill="currentColor"/></svg>') });
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif').length), 4, 'a script-laden SVG is refused');
  await page.setInputFiles('#sx-modal .sxp-upload input', { name: 'blob.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0z" fill="currentColor"/></svg>') });
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal .sxp-chosen .sxp-chip-motif').length === 5, null, { timeout: 8000 });
  const spec = await maker(page);
  h.assert.equal(spec.maker.items.map((x) => x.split(':')[0]).join(','), 'wi,wi,shape,emoji,up', 'tray holds icons, a shape, an emoji and an upload: ' + spec.maker.items);
  h.assert(spec.motifs.some((m) => /^upload:/.test(m.ref)) && spec.motifs.every((m) => !/<script/i.test(m.svg)), 'the upload is in the pattern, sanitised');
  h.assert(spec.motifs.some((m) => /^withicons:line\/cake$/.test(m.ref)) && spec.motifs.some((m) => m.ref === 'shape:star') && spec.motifs.some((m) => m.ref === 'emoji:lemon'), 'refs: ' + spec.motifs.map((m) => m.ref));
  /* A style switch changes the icons and leaves the shape, emoji and upload alone. */
  const before = spec.motifs.map((m) => m.svg);
  await openStyles(page);
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-style[data-style="clay"]').click());
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.motifs.some((m) => /^withicons:clay\//.test(m.ref)), null, { timeout: 10000 });
  const after = (await maker(page)).motifs;
  h.assert(after[0].svg !== before[0] && after[1].svg !== before[1], 'the icons changed style');
  h.assert(after[2].svg === before[2] && after[3].svg === before[3], 'shape and emoji kept as they were');
  /* Surprise me: random icons from a category or from everything; again gives a different roll. */
  await lib(page, 'sets');
  await page.waitForFunction(() => document.querySelectorAll('#sx-modal #sxpm-topic option').length >= 10, null, { timeout: 10000 });
  await page.evaluate(() => { const t = document.querySelector('#sx-modal #sxpm-topic'); t.value = 'food'; t.dispatchEvent(new Event('change')); });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-surprise').click());
  await page.waitForFunction(() => { const m = window.LEStudioPatterns.maker().spec; return m.maker.mode === 'surprise' && m.maker.items.length >= 5 && m.motifs.length === m.maker.items.length; }, null, { timeout: 15000 });
  const s1 = (await maker(page)).maker.items;
  const foodNames = await page.evaluate(() => LE.assets.withiconsNames('food'));
  h.assert(s1.every((x) => foodNames.indexOf(x.slice(3)) >= 0), 'surprise from Food: ' + s1);
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-surprise').click());
  await page.waitForFunction((a) => { const m = window.LEStudioPatterns.maker().spec; return JSON.stringify(m.maker.items) !== a && m.motifs.length === m.maker.items.length; }, JSON.stringify(s1), { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['colours: modes (one, palette, random, duotone, original, brand), gradient background, opacity; export the tile as SVG and PNG'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await openMaker(h, page);
  const modeOf = async (m) => { await page.evaluate((x) => document.querySelector('#sx-modal .sxp-modechips [data-cmode="' + x + '"]').click(), m); await page.waitForTimeout(250); return maker(page); };
  let s = await modeOf('one');
  h.assert(s.colors.length === 1 && s.cycle === 'sequence' && !s.tint, 'one colour');
  s = await modeOf('palette');
  h.assert(s.colors.length >= 2 && s.cycle === 'sequence', 'palette: ' + s.colors);
  s = await modeOf('random');
  h.assert(s.cycle === 'random' && s.colors.length >= 2, 'random from the palette');
  s = await modeOf('duotone');
  h.assert(s.tint === true && s.colors.length === 1 && s.bg.toLowerCase() !== s.colors[0].toLowerCase(), 'duotone: silhouettes on a ground');
  s = await modeOf('original');
  h.assert(!s.tint, 'original colours');
  s = await modeOf('brand');
  h.assert(s.maker.colorMode === 'brand' && s.colors.length >= 1, 'brand colours (kit or stand-ins)');
  await page.evaluate(() => { const c = document.querySelector('#sx-modal [data-le-help="pattern.gradient"] input'); c.checked = true; c.dispatchEvent(new Event('change')); });
  s = await maker(page);
  h.assert(s.bg2 && s.bgAngle >= 0, 'gradient background: ' + s.bg + ' to ' + s.bg2);
  /* Export the tile. */
  const svg = await h.capture(page, () => page.evaluate(() => document.querySelector('#sx-modal .sxp-export[data-export="svg"]').click()));
  const text = svg.buf.toString('utf8');
  h.assert(/^<svg[^>]+viewBox="0 0 [\d.]+ [\d.]+"/.test(text) && /<symbol/.test(text) && /<use/.test(text) && !/<script|onload=/i.test(text), 'SVG tile is a self-contained seamless tile: ' + text.slice(0, 120));
  h.assert(svg.name.endsWith('-tile.svg'), 'SVG name: ' + svg.name);
  const png = await h.capture(page, () => page.evaluate(() => document.querySelector('#sx-modal .sxp-export[data-export="png"]').click()));
  const info = h.imageInfo(png.buf);
  h.assert(info.type === 'png' && info.w >= 512 && info.w <= 1024, 'PNG tile: ' + JSON.stringify(info));
  /* The SVG tile, drawn in a browser, repeats without a seam. */
  const seam = await page.evaluate(async (t) => {
    const img = new Image();
    await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t); });
    const w = 512, hh = Math.round(512 * img.naturalHeight / img.naturalWidth);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    const x = cv.getContext('2d'); x.drawImage(img, 0, 0, w, hh);
    const d = x.getImageData(0, 0, w, hh).data;
    let inside = 0, seamD = 0;
    for (let y = 0; y < hh; y++) { for (let i = 0; i < w - 1; i++) inside += Math.abs(d[(y * w + i) * 4] - d[(y * w + i + 1) * 4]); seamD += Math.abs(d[(y * w + w - 1) * 4] - d[(y * w) * 4]); }
    return { inside: inside / (hh * (w - 1)), seam: seamD / hh };
  }, text);
  h.assert(seam.seam <= seam.inside * 2.5 + 3, 'the SVG tile is seamless when rendered: seam ' + seam.seam.toFixed(2) + ' vs inside ' + seam.inside.toFixed(2));
  h.assert.noErrors(page);
};

cases['size: nothing of the pattern maker loads before the Patterns tab; it loads on demand and stays small'] = async ({ browser, base, h }) => {
  const page2 = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const early = [];
  page2.on('request', (r) => early.push(r.url()));
  await page2.waitForTimeout(3500);
  const bad = early.filter((u) => /le-pattern-maker|pattern-sets\.json|studio-pattern-maker|withicons\/across|withicons\/[\w-]+\.json$/.test(u));
  h.assert.equal(bad.length, 0, 'no pattern-maker, set or icon request before the Patterns tab: ' + bad.join(', '));
  h.assert(await page2.evaluate(() => !window.LE.patternMaker), 'the maker is not in memory');
  /* Opening Patterns fetches the maker, the sets file and only the icons the visible previews need. */
  await h.need(page2, ['background', 'patterns']);
  await h.openPanel(page2, 'background', { tab: 'patterns' });
  await page2.waitForFunction(() => !!window.LE.patternMaker && document.querySelectorAll('.sxp-gallery .sxp-gtile i.is-in').length >= 2, null, { timeout: 25000 });
  const after = early.filter((u) => /le-pattern-maker|pattern-sets\.json/.test(u));
  h.assert(after.length >= 2, 'the maker and the sets file arrived on demand: ' + after.length);
  const style = early.filter((u) => /withicons\/[\w-]+\.json$/.test(u)).map((u) => u.split('/').pop());
  h.assert(style.length <= 8, 'previews use light style packs only: ' + style);
  /* File sizes: the whole feature is small. */
  const kb = (f) => fs.statSync(path.join(ROOT, f)).size / 1024;
  const total = kb('assets/js/le-pattern-maker.js') + kb('assets/css/studio-pattern-maker.css') + kb('assets/data/pattern-sets.json');
  /* 128 KB: the maker 3.0 also holds its library (ready-made, classic and saved patterns), in-dialog undo and the designed Shuffle. */
  h.assert(total < 128, 'maker + styles + sets data are ' + total.toFixed(0) + ' KB');
  h.assert.noErrors(page2);
};

cases['help: every explainer id used by the maker exists'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await openMaker(h, page);
  const ids = new Set();
  const collect = async () => (await page.evaluate(() => [...document.querySelectorAll('#sx-modal [data-le-help]')].map((n) => n.getAttribute('data-le-help')))).forEach((i) => ids.add(i));
  await openStyles(page);
  for (const t of ['looks', 'sets', 'icons']) {
    await lib(page, t);
    await page.waitForTimeout(400);
    await collect();
  }
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-libtop .sxp-sets [data-set="up"]').click());
  await page.waitForTimeout(150);
  await collect();
  const gal = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body [data-le-help]')].map((n) => n.getAttribute('data-le-help')));
  gal.filter((i) => /^pattern\./.test(i)).forEach((i) => ids.add(i));
  const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/help/index.json'), 'utf8'));
  const known = {};
  index.files.forEach((f) => { try { Object.assign(known, JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/help', f), 'utf8'))); } catch (e) { /* not a help file */ } });
  const missing = [...ids].filter((i) => !known[i]);
  h.assert(ids.size >= 25, 'the maker marks its controls: ' + ids.size);
  h.assert.equal(missing.length, 0, 'help entries missing: ' + missing.join(', '));
  h.assert(index.present.indexOf('patterns-next.json') >= 0, 'the help file is shipped');
  h.assert.noErrors(page);
};

/* The studio dialog shell (docs/STUDIO-LAB.md): opened by its command, a finished pattern at once, live settings with values
   and Reset, Undo and Redo (buttons and Ctrl+Z), Escape closes; Use as background, then Add to design as an element. */
cases['lab: change a setting, undo and redo it, reset it, use as background, then add to design'] = async ({ browser, base, h }) => {
  const page = await blank(h, browser, base);
  await page.evaluate(() => window.LEStudio.cmd('patternMaker'));
  await ready(page);
  const shell = await page.evaluate(() => {
    const card = document.querySelector('#sx-modal .sx-modal-card');
    const q = (s) => !!card.querySelector(s);
    return {
      lab: card.classList.contains('is-lab'), lib: q('.sx-lab-lib .sxp-modes'), stage: q('.sx-lab-stage .sxpm-cv'), bar: ['.sxp-shuf', '.sxpm-undo', '.sxpm-redo', '.sxpm-zoom'].every(q),
      key: (card.querySelector('.sx-lab-sec.is-key') || {}).textContent || '', sections: [...card.querySelectorAll('.sx-lab-insp .sx-lab-sec')].map((s) => s.querySelector('summary, .sx-lab-sec-h').firstChild.textContent),
      more: card.querySelector('.sx-lab-insp details.sx-lab-sec[data-sec="more"]').open, resets: card.querySelectorAll('.sx-lab-insp .sx-lab-reset').length,
      foot: [...card.querySelectorAll('.sx-modal-foot .sx-lab-btn')].map((b) => b.textContent.trim()), unlabelled: [...card.querySelectorAll('button')].filter((b) => !(b.textContent.trim() || b.getAttribute('aria-label'))).length,
      undoOff: card.querySelector('.sxpm-undo').disabled
    };
  });
  h.assert(shell.lab && shell.lib && shell.stage && shell.bar, 'the shared shell: library, stage and stage bar: ' + JSON.stringify(shell));
  h.assert(/Your icons/.test(shell.key), 'the key section is Your icons');
  h.assert.equal(shell.sections.join(','), 'Your icons,Layout,Spacing,Size,Rotation,Colours,More settings', 'sections in order');
  h.assert(shell.more === false && shell.resets === 7, 'More settings starts closed; every section has Reset: ' + shell.resets);
  h.assert.equal(shell.foot.join(','), 'Download,Use as background,Add to design', 'footer actions');
  h.assert.equal(shell.unlabelled, 0, 'every button has a name');
  h.assert(shell.undoOff, 'nothing to undo yet');
  /* Change a setting: the spacing slider shows its value and the stage redraws at once. */
  const size0 = (await maker(page)).spacing;
  const t0 = await page.evaluate(() => { const i = document.querySelector('#sx-modal .sxpm-slider[data-key="spacing"] input'); i.value = '150'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); return performance.now(); });
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.spacing === 1.5, null, { timeout: 2000 });
  const t1 = await page.evaluate(() => performance.now());
  h.assert(t1 - t0 < 400, 'live within a moment: ' + Math.round(t1 - t0) + 'ms');
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-modal .sxpm-slider[data-key="spacing"] output').textContent.trim()), '150%', 'the slider shows its value');
  /* A layout from the segmented control. */
  await page.evaluate(() => document.querySelector('#sx-modal .sx-lab-seg .sxp-layout[data-layout="brick"]').click());
  h.assert.equal((await maker(page)).layout, 'brick', 'layout from the segmented control');
  /* Undo and Redo: buttons and the keyboard. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-undo').click());
  h.assert((await maker(page)).layout !== 'brick', 'Undo button');
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-redo').click());
  h.assert.equal((await maker(page)).layout, 'brick', 'Redo button');
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-undo').focus());
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  h.assert.equal((await maker(page)).spacing, size0, 'Ctrl+Z undoes inside the dialog');
  h.assert(await page.evaluate(() => !document.getElementById('sx-modal').hidden), 'the dialog stays open');
  await page.keyboard.press('Control+Shift+z');
  h.assert.equal((await maker(page)).spacing, 1.5, 'Ctrl+Shift+Z redoes');
  /* Reset a section. */
  await page.evaluate(() => document.querySelector('#sx-modal .sx-lab-sec[data-sec="spacing"] .sx-lab-reset').click());
  h.assert.equal((await maker(page)).spacing, 0.7, 'Reset puts Spacing back');
  await page.evaluate(() => { const i = document.querySelector('#sx-modal .sxpm-slider[data-key="size"] input'); i.value = '12'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.size === 0.12, null, { timeout: 2000 });
  /* Zoom in and back. */
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-zoom').click());
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-modal .sxpm-zoom').textContent.trim()), 'Zoom out', 'zoomed in, the button offers to zoom out');
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-zoom').click());
  /* Escape closes without changing the design. */
  const before = await bg(page);
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.getElementById('sx-modal').hidden), 'Escape closes');
  h.assert.equal(canon(await bg(page)), canon(before), 'closing changes nothing');
  /* Use as background. */
  await page.evaluate(() => window.LEStudio.cmd('patternMaker'));
  await ready(page);
  await page.evaluate(() => { const i = document.querySelector('#sx-modal .sxpm-slider[data-key="size"] input'); i.value = '12'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.LEStudioPatterns.maker().spec.size === 0.12, null, { timeout: 2000 });
  await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply[data-act="bg"]').click());
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden, null, { timeout: 8000 });
  const b = await bg(page);
  h.assert(b.spec && b.spec.kind === 'motif' && b.spec.size === 0.12 && b.spec.motifs.length >= 3, 'used as the background with the changed size: ' + (b.spec && b.spec.size));
  /* Add to design: a layer filled with the pattern, selected. */
  const n0 = (await h.doc(page)).layers.length;
  await page.evaluate(() => window.LEStudio.cmd('patternMaker'));
  await ready(page);
  await page.evaluate(() => document.querySelector('#sx-modal .sx-lab-seg .sxp-layout[data-layout="grid"]').click());
  await page.evaluate(() => document.querySelector('#sx-modal .sxpm-add').click());
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden, null, { timeout: 8000 });
  const d = await h.doc(page);
  const added = d.layers[d.layers.length - 1];
  h.assert.equal(d.layers.length, n0 + 1, 'one layer added');
  h.assert(added.type === 'shape' && added.fill && added.fill.type === 'pattern' && added.fill.pattern.layout === 'grid', 'the layer holds the pattern: ' + JSON.stringify(added.fill && added.fill.pattern && added.fill.pattern.layout));
  h.assert.equal(JSON.stringify(await page.evaluate(() => window.LEStudio.scene.selection())), JSON.stringify([added.id]), 'and it is selected');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  cases[vp + ': the maker is full screen: stage on top, Library | Settings tabs, 40px targets, no sideways scroll, actions on screen'] = async ({ browser, base, h }) => {
    const page = await blank(h, browser, base, vp);
    await openMaker(h, page);
    const tooSmall = () => page.evaluate(() => [...document.querySelectorAll('#sx-modal button')].filter((b) => b.offsetParent && !b.closest('[hidden]') && !b.hasAttribute('data-close') && b.getBoundingClientRect().bottom > 0).map((b) => ({ t: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 18), h: Math.round(b.getBoundingClientRect().height) })).filter((x) => x.h < 39.5));
    for (const tab of ['library', 'settings']) {
      await page.evaluate((t) => document.querySelector('#sx-modal .sx-lab-tabs [data-tab="' + t + '"]').click(), tab);
      for (const l of tab === 'library' ? ['looks', 'sets', 'icons'] : ['']) {
        if (l) await lib(page, l);
        await page.waitForTimeout(400);
        h.assert(await h.noOverflow(page), 'no sideways scroll on ' + tab + ' ' + l);
        const small = await tooSmall();
        h.assert(!small.length, tab + ' ' + l + ': touch targets: ' + JSON.stringify(small.slice(0, 5)));
      }
    }
    const sheet = await page.evaluate(() => {
      const c = document.querySelector('#sx-modal .sx-modal-card').getBoundingClientRect(), st = document.querySelector('#sx-modal .sx-lab-stage').getBoundingClientRect(), tabs = document.querySelector('#sx-modal .sx-lab-tabs').getBoundingClientRect();
      const on = (s) => { const a = document.querySelector('#sx-modal ' + s).getBoundingClientRect(); return a.right <= innerWidth + 1 && a.left >= -1 && a.bottom <= innerHeight + 1 && a.height >= 43.5; };
      return { cb: c.bottom, ih: innerHeight, cw: c.width, iw: innerWidth, apply: on('.sxp-apply'), add: on('.sxpm-add'), dl: on('.sxpm-dl'), stage: st.height, stageTop: st.top, tabsBelow: tabs.top >= st.bottom - 1 };
    });
    h.assert(sheet.cb >= sheet.ih - 1 && sheet.cw >= sheet.iw - 1, 'full screen: ' + JSON.stringify(sheet));
    h.assert(sheet.apply && sheet.add && sheet.dl, 'Download, Use as background and Add to design are on screen and 44px tall: ' + JSON.stringify(sheet));
    h.assert(sheet.stage >= 120 && sheet.tabsBelow && sheet.stageTop < 120, 'the stage is on top, the tabs below it: ' + JSON.stringify(sheet));
    await page.evaluate(() => document.querySelector('#sx-modal .sxp-apply').click());
    await page.waitForTimeout(400);
    h.assert((await bg(page)).spec.kind === 'motif', 'applied from the phone');
    h.assert.noErrors(page);
  };
});

module.exports = cases;

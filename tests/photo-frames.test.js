'use strict';
/* Photo frames: shapes from the catalogue (le-assets.js) used as a clip on a photo, listed in groups (le-studio-panels.js)
   and shown in Elements > Frames (le-studio-elements.js) and Edit photo > Frame shape. Covers the puzzle and tile frames:
   every piece is there except the missing ones, neighbours never touch, the page shows through a missing piece, the
   Corners slider rounds tiles, and both pickers list the groups. */
const cases = {};

const PUZZLES = ['puzzle-piece', 'puzzle-2x2', 'puzzle-3x3', 'puzzle-3x3-gap', 'puzzle-4x4-gaps', 'puzzle-5x4-gaps'];
const TILES = ['tiles-2x2', 'tiles-3x3', 'tiles-4x4-gaps', 'tiles-5x5-gaps', 'tiles-fade', 'tiles-checker', 'tiles-round', 'tiles-dots', 'strips', 'strips-stagger'];
const EVERYDAY = ['arch', 'squircle', 'pill', 'rounded-top', 'leaf-rect', 'chamfer', 'ticket', 'shield', 'drop', 'flower', 'seal-badge', 'star-4', 'plus', 'blob-3', 'blob-4'];
const MISSING = { 'puzzle-2x2': 0, 'puzzle-3x3': 0, 'puzzle-3x3-gap': 1, 'puzzle-4x4-gaps': 2, 'puzzle-5x4-gaps': 3, 'tiles-2x2': 0, 'tiles-3x3': 0, 'tiles-4x4-gaps': 3, 'tiles-5x5-gaps': 6, 'tiles-checker': 8 };

async function photoPage(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.addPhoto(page, h.PHOTO(0));
  return page;
}
const img = async (page, h) => (await h.layers(page)).find((l) => l.type === 'image');
const openFolds = (page) => page.evaluate(() => { let s = {}; try { s = JSON.parse(localStorage.getItem('le-folds') || '{}'); } catch (e) {} document.querySelectorAll('#sx-panel-body details.le-fold').forEach((d) => { d.open = true; s[d.dataset.leFold] = 1; }); localStorage.setItem('le-folds', JSON.stringify(s)); });

cases['frame list: puzzle, tile and everyday frames are listed in groups, each a real shape that stays inside its box'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(() => {
    const c = window.LEStudio, D = window.LEStudioPanels._elData, out = { ids: [], labels: [], groups: D.FRAME_GROUPS || null, noShape: [], ungrouped: [], outside: [], thin: [], dash: [] };
    D.MASKS.slice(1).forEach((m) => {
      out.ids.push(m[0]); out.labels.push(m[1]);
      if (/—/.test(m[1])) out.dash.push(m[0]);
      if (!out.groups || !out.groups.some((g) => g[0] === m[2])) out.ungrouped.push(m[0]);
      const sp = c.shapeSpec(m[0]);
      if (!sp || sp.id !== m[0]) { out.noShape.push(m[0]); return; }
      [[300, 300], [480, 300], [300, 480]].forEach((s) => {
        const w = s[0], hh = s[1], pad = 20, cv = document.createElement('canvas'); cv.width = w + pad * 2; cv.height = hh + pad * 2;
        const x = cv.getContext('2d'); x.translate(pad, pad); x.fill(new Path2D(sp.path(w, hh, { radius: 0 })));
        const d = x.getImageData(0, 0, cv.width, cv.height).data; let inside = 0, bleed = 0;
        for (let py = 0; py < cv.height; py++) for (let px = 0; px < cv.width; px++) {
          if (d[(py * cv.width + px) * 4 + 3] < 128) continue;
          if (px < pad - 2 || py < pad - 2 || px >= pad + w + 2 || py >= pad + hh + 2) bleed++; else inside++;
        }
        if (bleed) out.outside.push(m[0] + ' ' + w + 'x' + hh + ':' + bleed);
        if (inside < w * hh * 0.12) out.thin.push(m[0] + ' ' + w + 'x' + hh + ':' + (inside / (w * hh)).toFixed(2));
      });
    });
    return out;
  });
  h.assert(r.groups && r.groups.length >= 4, 'frame groups: ' + JSON.stringify(r.groups));
  h.assert.equal(r.groups.map((g) => g[0]).join(), 'basic,puzzle,tiles,fun', 'the four groups, in order');
  PUZZLES.concat(TILES, EVERYDAY).forEach((id) => h.assert(r.ids.includes(id), id + ' is a frame'));
  ['ellipse', 'rounded-rectangle', 'heart', 'star', 'hexagon', 'blob', 'blob-2', 'diamond', 'triangle', 'burst', 'speech-round', 'cloud', 'octagon', 'pentagon', 'half-circle'].forEach((id) => h.assert(r.ids.includes(id), 'the earlier frame ' + id + ' is still listed'));
  h.assert.equal(new Set(r.ids).size, r.ids.length, 'no frame twice');
  h.assert.equal(new Set(r.labels).size, r.labels.length, 'every frame has its own name');
  h.assert.equal(r.noShape.join(), '', 'every frame is a shape in the catalogue');
  h.assert.equal(r.ungrouped.join(), '', 'every frame is in a group');
  h.assert.equal(r.outside.join(), '', 'no frame draws outside the photo box');
  h.assert.equal(r.thin.join(), '', 'every frame shows a fair part of the photo');
  h.assert.equal(r.dash.join(), '', 'no em dashes in frame names');
};

cases['puzzle and tile frames: every piece is there except the missing ones, and neighbours never touch'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate((ids) => {
    const c = window.LEStudio, cv = document.createElement('canvas'), x = cv.getContext('2d'), out = {};
    ids.forEach((id) => {
      const sp = c.shapeSpec(id), o = out[id] = { bad: [] };
      if (!sp || !sp.cells) { o.bad.push('no cells'); return; }
      const W = 640, H = 480, g = sp.cells, cw = W / g.cols, ch = H / g.rows, p = new Path2D(sp.path(W, H, { radius: 0 }));
      const gone = (rr, cc) => g.missing.some((m) => m[0] === rr && m[1] === cc);
      const has = (px, py) => x.isPointInPath(p, px, py);
      o.missing = g.missing.length; o.cells = g.cols * g.rows; o.knobs = 0; o.seams = 0;
      for (let rr = 0; rr < g.rows; rr++) for (let cc = 0; cc < g.cols; cc++) {
        if (has((cc + 0.5) * cw, (rr + 0.5) * ch) === gone(rr, cc)) o.bad.push('cell ' + rr + ',' + cc + (gone(rr, cc) ? ' should be open' : ' should show the photo'));
        /* the seam to the right neighbour, away from the middle where a puzzle knob crosses it */
        if (cc + 1 < g.cols && !gone(rr, cc) && !gone(rr, cc + 1)) {
          o.seams++;
          if (has((cc + 1) * cw, (rr + 0.12) * ch) || has((cc + 1) * cw, (rr + 0.88) * ch)) o.bad.push('pieces touch at ' + rr + ',' + cc);
          if (has((cc + 1) * cw, (rr + 0.5) * ch)) o.knobs++;
        }
        if (rr + 1 < g.rows && !gone(rr, cc) && !gone(rr + 1, cc)) {
          o.seams++;
          if (has((cc + 0.12) * cw, (rr + 1) * ch) || has((cc + 0.88) * cw, (rr + 1) * ch)) o.bad.push('pieces touch under ' + rr + ',' + cc);
          if (has((cc + 0.5) * cw, (rr + 1) * ch)) o.knobs++;
        }
      }
    });
    const one = c.shapeSpec('puzzle-piece');
    if (one) {
      /* a knob reaches the right edge and the top edge of the box somewhere, the corner between them stays empty */
      const p = new Path2D(one.path(400, 400, {})); let right = false, top = false;
      for (let i = 8; i < 392; i += 4) { if (x.isPointInPath(p, 394, i)) right = true; if (x.isPointInPath(p, i, 6)) top = true; }
      out.piece = { mid: x.isPointInPath(p, 200, 200), corner: x.isPointInPath(p, 396, 4), knob: right && top };
    }
    return out;
  }, PUZZLES.slice(1).concat(TILES));
  PUZZLES.slice(1).concat(TILES).forEach((id) => h.assert.equal(r[id].bad.join(' | '), '', id));
  Object.keys(MISSING).forEach((id) => h.assert.equal(r[id].missing, MISSING[id], id + ' missing pieces'));
  h.assert(r['tiles-fade'].missing >= 8 && r['tiles-fade'].missing < r['tiles-fade'].cells * 0.6, 'fading tiles lose some, not most: ' + JSON.stringify(r['tiles-fade']));
  PUZZLES.slice(1).forEach((id) => h.assert.equal(r[id].knobs, r[id].seams, id + ': a knob crosses every seam between two pieces'));
  TILES.forEach((id) => h.assert.equal(r[id].knobs, 0, id + ': tiles have clear gaps'));
  h.assert(r.piece && r.piece.mid && !r.piece.corner && r.piece.knob, 'one puzzle piece: a body with a knob, not a square: ' + JSON.stringify(r.piece));
};

cases['tile frames: the Corners slider rounds every tile, rounded tiles are round without it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(() => {
    const c = window.LEStudio, x = document.createElement('canvas').getContext('2d');
    const at = (id, radius) => x.isPointInPath(new Path2D(c.shapeSpec(id).path(400, 400, { radius: radius })), 3, 3);
    return { square: at('tiles-3x3', 0), rounded: at('tiles-3x3', 40), strips: [at('strips', 0), at('strips', 30)], soft: at('tiles-round', 0) };
  });
  h.assert(r.square && !r.rounded, 'nine tiles: square corners until Corners is raised: ' + JSON.stringify(r));
  h.assert(r.strips[0] && !r.strips[1], 'strips round with Corners too: ' + JSON.stringify(r.strips));
  h.assert(!r.soft, 'rounded tiles start round');
};

cases['on the page: a puzzle frame lets the page show through its seams and its missing piece, and is one undo step'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const l = await img(page, h);
  const px = await page.evaluate(async (id) => {
    const c = window.LEStudio, sp = c.shapeSpec('puzzle-3x3-gap');
    c.scene.setBackground({ type: 'solid', color: '#00ff00' });
    c.patch(id, { x: 90, y: 90, w: 600, h: 600, rotation: 0 });
    c.scene.select([id]);
    c.applyMask('puzzle-3x3-gap');
    await new Promise((r) => setTimeout(r, 400));
    const cv = await c.scene.render(1, { includeBackground: true }), x = cv.getContext('2d');
    const green = (fx, fy) => { const d = x.getImageData(Math.round(90 + fx * 600), Math.round(90 + fy * 600), 1, 1).data; return d[1] > 240 && d[0] < 20 && d[2] < 20; };
    const m = sp && sp.cells ? sp.cells.missing[0] : [0, 0];
    return { hole: green((m[1] + 0.5) / 3, (m[0] + 0.5) / 3), kept: [[0, 0], [1, 1], [2, 0]].filter((k) => !(k[0] === m[0] && k[1] === m[1])).map((k) => green((k[1] + 0.5) / 3, (k[0] + 0.5) / 3)), mask: c.L(id).mask, undo: c.scene._hist ? c.scene._hist.undo.length : -1 };
  }, l.id);
  h.assert.equal(px.mask, 'puzzle-3x3-gap', 'the frame is set on the photo');
  h.assert(px.hole, 'the page colour shows where the piece is missing');
  h.assert(px.kept.every((g) => !g), 'the photo shows in the other pieces: ' + px.kept);
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(200);
  h.assert.equal((await img(page, h)).mask || 'none', 'none', 'one undo takes the frame off');
  h.assert.noErrors(page);
};

cases['Elements > Frames: groups with headings, a filter per group, search by plain words, a click frames the photo'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.openPanel(page, 'elements', { tab: 'frames' });
  await page.waitForSelector('.el-view[data-el-cat=frames] .sx-tile');
  const heads = await page.locator('.el-view[data-el-cat=frames] .el-gh').allTextContents();
  h.assert.equal(heads.join('|'), 'Basic shapes|Puzzles|Tiles and strips|Fun shapes', 'group headings');
  const filters = await page.locator('.el-frow .el-f').allTextContents();
  h.assert.equal(filters.join('|'), 'All|Basic shapes|Puzzles|Tiles and strips|Fun shapes', 'a filter per group');
  await page.locator('.el-frow .el-f[data-f=puzzle]').click();
  await page.waitForTimeout(200);
  h.assert.equal(await page.locator('.el-view[data-el-cat=frames] .sx-tile').count(), PUZZLES.length, 'the Puzzles filter shows only puzzles');
  h.assert.equal(await page.locator('.el-view[data-el-cat=frames] .el-gh').count(), 0, 'no heading for a single group');
  await page.locator('.el-frow .el-f[data-f=all]').click();
  const l = await img(page, h);
  await h.select(page, [l.id]);
  await page.locator('.el-view[data-el-cat=frames] .sx-tile[aria-label="Puzzle, one piece missing frame"]').click();
  await page.waitForTimeout(200);
  h.assert.equal((await img(page, h)).mask, 'puzzle-3x3-gap', 'the puzzle frame is on the selected photo');
  const box = page.locator('.el-search input:visible').last();   /* the Frames page's own search, not the Elements home's */
  for (const [word, id] of [['jigsaw', 'puzzle-3x3'], ['mosaic', 'tiles-4x4-gaps'], ['window', 'arch'], ['pixel', 'tiles-fade']]) {
    const want = await page.evaluate((i) => window.LEStudioPanels._elData.MASKS.find((m) => m[0] === i)[1] + ' frame', id);
    await box.fill(word);
    /* the search waits for a pause in typing: the page is narrowed once it holds fewer frames, the wanted one among them */
    const found = await page.waitForFunction(([n, w]) => { const t = [...document.querySelectorAll('.el-view[data-el-cat=frames] .sx-tile')]; return t.length > 0 && t.length < n && t.some((e) => e.getAttribute('aria-label') === w); }, [20, want], { timeout: 5000 }).then(() => true, () => false);
    const labels = await page.locator('.el-view[data-el-cat=frames] .sx-tile').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    h.assert(found, '"' + word + '" finds ' + want + ' among a few: ' + labels.join(', '));
  }
  h.assert.noErrors(page);
};

cases['Edit photo > Frame shape: the same groups, the chosen frame is marked, None takes it off'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.openPanel(page, 'effects');
  await openFolds(page);
  const heads = await page.locator('#sx-panel-body .sx-frame-group').allTextContents();
  h.assert.equal(heads.join('|'), 'Basic shapes|Puzzles|Tiles and strips|Fun shapes', 'group headings in the photo picker');
  await page.locator('#sx-panel-body .sx-tile[aria-label="Tiles, some missing"]').click();
  await page.waitForTimeout(250);
  h.assert.equal((await img(page, h)).mask, 'tiles-4x4-gaps', 'tile frame set');
  h.assert.equal(await page.locator('#sx-panel-body .sx-tile[aria-label="Tiles, some missing"]').getAttribute('aria-pressed'), 'true', 'the chosen frame is marked');
  await page.getByRole('button', { name: 'No frame' }).click();
  await page.waitForTimeout(250);
  h.assert.equal((await img(page, h)).mask || 'none', 'none', 'None takes the frame off');
  h.assert.noErrors(page);
};

/* ---------- choosing the pieces (layer.maskCells: one character per piece, row by row, 1 = shown) ---------- */
const cellsOf = async (page, h) => (await img(page, h)).maskCells || '';
const hiddenIn = (s) => (s.match(/0/g) || []).length;

cases['pieces: a frame takes its own choice of pieces, and ignores one that does not fit'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(() => {
    const c = window.LEStudio, x = document.createElement('canvas').getContext('2d');
    const shown = (id, cells) => { const sp = c.shapeSpec(id), g = sp.cells, p = new Path2D(sp.path(600, 600, { radius: 0, cells: cells })); let s = ''; for (let rr = 0; rr < g.rows; rr++) for (let cc = 0; cc < g.cols; cc++) s += x.isPointInPath(p, (cc + 0.5) * 600 / g.cols, (rr + 0.5) * 600 / g.rows) ? '1' : '0'; return s; };
    return {
      own: shown('tiles-3x3', '111101111'), puzzle: shown('puzzle-3x3-gap', '011111110'), strips: shown('strips', '10101'), dots: shown('tiles-dots', '1000000000000001'),
      wrongLength: shown('tiles-3x3', '1111'), none: shown('tiles-3x3', '000000000'), junk: shown('tiles-4x4-gaps', 'abc'), standard: shown('tiles-4x4-gaps')
    };
  });
  h.assert.equal(r.own, '111101111', 'nine tiles with the middle one hidden');
  h.assert.equal(r.puzzle, '011111110', 'a puzzle takes a choice too, in place of its own missing piece');
  h.assert.equal(r.strips, '10101', 'every other strip');
  h.assert.equal(r.dots, '1000000000000001', 'two dots');
  h.assert.equal(r.wrongLength, '111111111', 'a choice of the wrong length is ignored');
  h.assert.equal(r.none, '111111111', 'a choice that hides everything is ignored');
  h.assert.equal(r.junk, r.standard, 'junk is ignored');
  h.assert.equal(hiddenIn(r.standard), 3, 'the frame keeps its own missing tiles without a choice');
};

cases['pieces on the page: the choice is kept on the photo, cleaned, drawn, copied and saved'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const l = await img(page, h);
  const r = await page.evaluate(async (id) => {
    const c = window.LEStudio, out = {};
    c.scene.setBackground({ type: 'solid', color: '#00ff00' });
    c.patch(id, { x: 90, y: 90, w: 600, h: 600, rotation: 0, mask: 'tiles-3x3', maskCells: '101111111' });
    out.kept = c.L(id).maskCells;
    const cv = await c.scene.render(1, { includeBackground: true }), x = cv.getContext('2d');
    const green = (col, row) => { const d = x.getImageData(Math.round(90 + (col + 0.5) * 200), Math.round(90 + (row + 0.5) * 200), 1, 1).data; return d[1] > 240 && d[0] < 20 && d[2] < 20; };
    out.px = [green(1, 0), green(0, 0), green(1, 1)];
    out.json = c.scene.toJSON().layers.find((q) => q.id === id).maskCells;
    const copy = c.scene.add(Object.assign({}, c.scene.toJSON().layers.find((q) => q.id === id), { id: undefined, x: 700 }));
    out.copy = c.L(copy).maskCells;
    c.patch(id, { maskCells: '<script>' }); out.junk = c.L(id).maskCells || '';
    c.patch(id, { maskCells: '110111111' }); c.patch(id, { maskCells: '' }); out.cleared = c.L(id).maskCells || '';
    return out;
  }, l.id);
  h.assert.equal(r.kept, '101111111', 'the choice is on the photo');
  h.assert(r.px[0] && !r.px[1] && !r.px[2], 'the page shows through the hidden tile only: ' + r.px);
  h.assert.equal(r.json, '101111111', 'saved with the design');
  h.assert.equal(r.copy, '101111111', 'a copy keeps it');
  h.assert.equal(r.junk, '', 'junk is dropped');
  h.assert.equal(r.cleared, '', 'an empty choice goes back to the frame\'s own');
  h.assert.noErrors(page);
};

cases['Edit photo > Frame shape: tap a piece to hide or show it, Shuffle picks others, Show all brings them back'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.openPanel(page, 'effects');
  await openFolds(page);
  h.assert.equal(await page.locator('#sx-panel-body .sx-pieces').count(), 0, 'no piece picker without a frame of pieces');
  await page.locator('#sx-panel-body .sx-tile[aria-label="Nine tiles"]').click();
  await page.waitForSelector('#sx-panel-body .sx-pieces .sx-piece');
  const pieces = page.locator('#sx-panel-body .sx-pieces .sx-piece');
  h.assert.equal(await pieces.count(), 9, 'one button per tile');
  h.assert.equal((await pieces.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed')))).join(), new Array(9).fill('true').join(), 'all nine shown at first');
  h.assert(/shown/.test(await pieces.nth(4).getAttribute('aria-label')), 'a piece says it is shown: ' + await pieces.nth(4).getAttribute('aria-label'));
  await pieces.nth(4).click();
  await page.waitForTimeout(200);
  h.assert.equal(await cellsOf(page, h), '111101111', 'the middle tile is hidden');
  h.assert.equal(await page.locator('#sx-panel-body .sx-pieces .sx-piece').nth(4).getAttribute('aria-pressed'), 'false', 'and its button shows it');
  /* Shuffle: the same number hidden, in other places */
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    await page.locator('#sx-panel-body .sx-pieces').getByRole('button', { name: 'Shuffle' }).click();
    await page.waitForTimeout(120);
    const s = await cellsOf(page, h);
    h.assert(/^[01]{9}$/.test(s) && hiddenIn(s) === 1, 'Shuffle keeps one tile hidden: ' + s);
    seen.add(s);
  }
  h.assert(seen.size >= 3, 'Shuffle gives different arrangements: ' + [...seen].join());
  await page.locator('#sx-panel-body .sx-pieces').getByRole('button', { name: 'Show all' }).click();
  await page.waitForTimeout(200);
  h.assert.equal(hiddenIn(await cellsOf(page, h)), 0, 'Show all brings every tile back');
  /* Shuffle with nothing hidden hides a few */
  await page.locator('#sx-panel-body .sx-pieces').getByRole('button', { name: 'Shuffle' }).click();
  await page.waitForTimeout(200);
  const few = hiddenIn(await cellsOf(page, h));
  h.assert(few >= 1 && few <= 4, 'Shuffle from a full frame hides a few: ' + few);
  /* one undo per step */
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(200);
  h.assert.equal(hiddenIn(await cellsOf(page, h)), 0, 'undo takes the shuffle back');
  /* the last tile cannot be hidden */
  await page.evaluate(() => { const c = window.LEStudio, l = c.one(); c.patch(l.id, { maskCells: '000010000' }); c.renderPanel(true); });
  await page.waitForTimeout(200);
  await page.locator('#sx-panel-body .sx-pieces .sx-piece').nth(4).click();
  await page.waitForTimeout(200);
  h.assert.equal(await cellsOf(page, h), '000010000', 'the last tile stays');
  /* another frame starts from its own pieces */
  await page.locator('#sx-panel-body .sx-tile[aria-label="Puzzle, one piece missing"]').click();
  await page.waitForTimeout(250);
  h.assert.equal(await cellsOf(page, h), '', 'a new frame starts from its own pieces');
  h.assert.equal((await page.locator('#sx-panel-body .sx-pieces .sx-piece').evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed') === 'true' ? 1 : 0))).join(''), '110111111', 'the picker shows the puzzle\'s own missing piece');
  await page.locator('#sx-panel-body .sx-tile[aria-label=Heart]').click();
  await page.waitForTimeout(250);
  h.assert.equal(await page.locator('#sx-panel-body .sx-pieces').count(), 0, 'no picker for a heart');
  h.assert.noErrors(page);
};

cases['Elements > Frames: picking a tile frame shows its pieces right there, on a phone too'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await photoPage(browser, base, h, vp);
    const l = await img(page, h);
    await h.select(page, [l.id]);
    await h.openPanel(page, 'elements', { tab: 'frames' });
    await page.waitForSelector('.el-view[data-el-cat=frames] .sx-tile');
    h.assert.equal(await page.locator('.el-view[data-el-cat=frames] .sx-pieces').count(), 0, vp + ': no picker yet');
    await page.locator('.el-view[data-el-cat=frames] .sx-tile[aria-label="Fading tiles frame"]').click();
    await page.waitForSelector('.el-view[data-el-cat=frames] .sx-pieces .sx-piece');
    const pieces = page.locator('.el-view[data-el-cat=frames] .sx-pieces .sx-piece');
    h.assert.equal(await pieces.count(), 36, vp + ': thirty-six pieces');
    const small = await pieces.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((b) => b.width < 40 || b.height < 40).length);
    h.assert.equal(small, 0, vp + ': every piece is a comfortable tap');
    await pieces.first().click();
    await page.waitForTimeout(200);
    h.assert.equal((await cellsOf(page, h)).charAt(0), '0', vp + ': the first tile is hidden from the Frames page');
    await page.locator('.el-view[data-el-cat=frames] .sx-pieces').getByRole('button', { name: 'Shuffle' }).click();
    await page.waitForTimeout(200);
    h.assert.equal(hiddenIn(await cellsOf(page, h)), 12, vp + ': Shuffle keeps twelve hidden');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['phone: the Frames page fits the screen and every frame is a comfortable tap'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h, 'phone');
  await h.openPanel(page, 'elements', { tab: 'frames' });
  await page.waitForSelector('.el-view[data-el-cat=frames] .sx-tile');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const small = await page.locator('.el-view[data-el-cat=frames] .sx-tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((b) => b.width < 44 || b.height < 44).length);
  h.assert.equal(small, 0, 'every frame tile is at least 44 px');
  h.assert(await page.locator('.el-view[data-el-cat=frames] .sx-tile').count() >= 40, 'all frames are listed');
  h.assert.noErrors(page);
};

module.exports = cases;

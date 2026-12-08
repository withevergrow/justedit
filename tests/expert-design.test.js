'use strict';
/* Expert workspace design tools (assets/js/expert/tools/design.js): Text T, Shape U (U again cycles), Pen P, Frame F,
   the design properties panel for text and shape layers, and the mode-aware shortcut sheet. */
const cases = {};

async function studio(browser, base, o) {
  o = o || {};
  const w = o.w || 1440, hh = o.h || 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, isMobile: w < 768, hasTouch: w < 768, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript((ls) => { try { localStorage.setItem('le-studio-coach', '"done"'); localStorage.setItem('le-expert-phone-note', '1'); Object.keys(ls).forEach((k) => { if (localStorage.getItem(k) == null) localStorage.setItem(k, ls[k]); }); } catch (e) {} }, o.ls || {});
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(15000);
  await page.goto(base + '/studio/' + (o.query || ''), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
  if (o.photo !== false) await photo(page);
  return page;
}
async function photo(page) {
  await page.evaluate(async () => {
    const r = await fetch('/assets/photos/collage/arch-02.jpg');
    await window.LEStudio.newFromPhoto(new File([await r.blob()], 'arch.jpg', { type: 'image/jpeg' }));
  });
  await page.waitForTimeout(300);
}
async function expert(page) {
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await page.evaluate(() => window.LE.fxBoot.load());
  await page.waitForTimeout(300);
}
const undoCount = (page) => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
const fx = (page) => page.evaluate(() => { const l = window.LEStudio.targetImage(); return window.LEStudio.scene.layer(l.id).fx || []; });
/* Client position of a point given in fractions of the photo's box. */
let at = (page, x, y) => page.evaluate(([fx, fy]) => { const b = window.LE.expert.canvas._box(window.LEStudio.targetImage().id); return { x: b.x + b.w * fx, y: b.y + b.h * fy }; }, [x, y]);
async function drag(page, pts, o) {
  o = o || {};
  const P = []; for (const q of pts) P.push(await at(page, q[0], q[1]));   /* the target photo can change mid-drag */
  const at0 = at; at = async (pg, x, y) => P[pts.findIndex((q) => q[0] === x && q[1] === y)];
  try { return await drag0(page, pts, o); } finally { at = at0; }
}
async function drag0(page, pts, o) {
  let p = await at(page, pts[0][0], pts[0][1]);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) { p = await at(page, pts[i][0], pts[i][1]); await page.mouse.move(p.x, p.y, { steps: o.steps || 4 }); await page.waitForTimeout(20); }
  if (o.hold) await o.hold();
  await page.mouse.up();
  await page.waitForTimeout(120);
}


const active = (page) => page.evaluate(() => window.LE.expert.tools.active());
const sceneTool = (page) => page.evaluate(() => window.LEStudio.scene.tool());

cases['design keys: T text, U shape (U cycles), P pen, F frame; strip has labelled buttons'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  for (const id of ['text', 'shape', 'pen', 'pencil', 'frame']) h.assert(await page.locator('#xp-strip [data-tool="' + id + '"][aria-label]').count(), id + ' is in the strip');
  await page.mouse.click(5, 450);
  await page.keyboard.press('t'); h.assert.equal(await active(page), 'text', 'T text'); h.assert.equal(await sceneTool(page), 'text', 'scene text tool');
  await page.keyboard.press('Escape');
  await page.keyboard.press('u'); h.assert.equal(await active(page), 'shape', 'U shape');
  const k0 = await sceneTool(page);
  await page.keyboard.press('u');
  const k1 = await sceneTool(page);
  h.assert(/^shape:/.test(k0) && /^shape:/.test(k1) && k0 !== k1, 'U again changes the kind: ' + k0 + ' -> ' + k1);
  await page.keyboard.press('p'); h.assert.equal(await active(page), 'pen', 'P pen');
  await page.keyboard.press('Escape');
  await page.keyboard.press('n'); h.assert.equal(await active(page), 'pencil', 'N pencil'); h.assert.equal(await sceneTool(page), 'pen', 'scene freehand tool');
  await page.keyboard.press('f'); h.assert.equal(await active(page), 'frame', 'F frame');
  await page.keyboard.press('r'); h.assert.equal(await active(page), 'redeye', 'R stays red-eye');
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['shape tool draws a shape, returns to Move, panel shows fill and stroke'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  await page.evaluate(() => { window.localStorage.setItem('le-expert-shape', '"rect"'); });
  await page.evaluate(() => window.LE.expert.tools.activate('shape'));
  const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
  await drag(page, [[0.3, 0.3], [0.5, 0.4], [0.6, 0.6]]);
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => { const s = window.LEStudio.scene, ls = s.layers(), sel = s.selection(); return { n: ls.length, sel: sel.length === 1 ? s.layer(sel[0]) : null }; });
  h.assert.equal(r.n, n0 + 1, 'one layer added');
  h.assert(r.sel && r.sel.type === 'shape', 'the new shape is selected');
  h.assert.equal(await active(page), 'move', 'back to Move after drawing');
  await page.waitForSelector('[data-xp-design="shape"]');
  h.assert(!(await page.locator('.xp-develop').textContent()).includes('Select a photo or an adjustment layer'), 'no photo-only message for a shape');
  await page.locator('[data-xp-design] input[aria-label="Fill"]').evaluate((el) => { el.value = '#ff0000'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(100);
  const fill = await page.evaluate((id) => window.LEStudio.scene.layer(id).fill.color, r.sel.id);
  h.assert.equal(fill.toLowerCase(), '#ff0000', 'fill edits the layer');
};

cases['text layer shows text settings in the panel'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  await page.evaluate(() => { const s = window.LEStudio.scene; const l = s.add({ type: 'text', text: 'Hello', x: 40, y: 40 }); s.select([l.id || l]); });
  await page.waitForSelector('[data-xp-design="text"]');
  const t = await page.locator('[data-xp-design="text"]').textContent();
  ['Text colour', 'Size', 'Weight', 'Line height', 'Letter spacing', 'Align'].forEach((w) => h.assert(t.includes(w), 'has ' + w));
};

cases['frame clips the layers selected before drawing'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const a = await at(page, 0.2, 0.2), b = await at(page, 0.7, 0.7);
  const tid = await page.evaluate(() => { const s = window.LEStudio.scene; const l = s.add({ type: 'text', text: 'Inside', x: 60, y: 60 }); const id = l.id || l; s.select([id]); return id; });
  await page.evaluate(() => window.LE.expert.tools.activate('frame'));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(250);
  const r = await page.evaluate((tid) => { const s = window.LEStudio.scene, ls = s.layers(), ids = ls.map((l) => l.id); const f = ls.filter((l) => l.name === 'Frame')[0]; return { f: f && f.id, fi: f ? ids.indexOf(f.id) : -1, ti: ids.indexOf(tid), clip: s.layer(tid).clip }; }, tid);
  h.assert(r.f, 'a frame layer was made');
  h.assert.equal(r.ti, r.fi + 1, 'the text sits right above the frame');
  h.assert.equal(r.clip, true, 'the text is clipped to the frame');
  h.assert.equal(await active(page), 'move', 'back to Move');
};

cases['shortcut sheet is mode-aware'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.evaluate(() => window.LEStudio.cmd('shortcuts'));
  await page.waitForSelector('.sx-keys');
  h.assert(!(await page.locator('.xp-keys-sheet').count()), 'simple mode shows the simple sheet');
  await page.evaluate(() => window.LEStudio.closeModal());
  await expert(page);
  await page.evaluate(() => window.LEStudio.cmd('shortcuts'));
  await page.waitForSelector('.xp-keys-sheet');
  const txt = await page.locator('.xp-keys-sheet').textContent();
  ['Text', 'Shape', 'Pen', 'Frame'].forEach((w) => h.assert(txt.includes(w), 'expert sheet lists ' + w));
};

cases['sheet switch shows either mode; Ctrl Shift E swaps the mode; E ellipse, U/O/E in simple'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.mouse.click(5, 450);
  await page.keyboard.press('Shift+Slash');
  await page.waitForSelector('.sx-keys-switch [data-keys-view="expert"]');
  h.assert((await page.locator('.sx-keys').textContent()).includes('Ctrl Shift E'), 'simple sheet lists the mode switch');
  await page.locator('[data-keys-view="expert"]').click();
  await page.waitForSelector('.xp-keys-sheet .sx-keys-switch');
  h.assert((await page.locator('.xp-keys-sheet').textContent()).includes('Group / ungroup'), 'expert view from simple mode');
  await page.locator('[data-keys-view="simple"]').click();
  await page.waitForSelector('.sx-keys');
  await page.evaluate(() => window.LEStudio.closeModal());
  await page.mouse.click(5, 450);
  const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
  for (const k of ['u', 'o', 'e']) { await page.keyboard.press(k); await page.waitForTimeout(450); }   /* letters typed in a row are treated as words, not shortcuts */
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), n0 + 3, 'U, O, E add shapes in simple mode');
  await page.keyboard.press('Control+Shift+E');
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  h.assert(await page.evaluate(() => document.documentElement.classList.contains('is-expert') || document.querySelector('.is-expert')), 'Ctrl Shift E enters Expert');
  await page.mouse.click(5, 450);
  await page.keyboard.press('e');
  await page.waitForTimeout(50);
  h.assert.equal(await active(page), 'shape', 'E opens the shape tool');
  h.assert.equal(await sceneTool(page), 'shape:ellipse', 'as an ellipse');
  h.assert(!(await page.locator('#xp-strip [data-tool="ellipse"]').count()), 'E has no button of its own');
  await page.keyboard.press('Shift+Slash');
  await page.waitForSelector('.xp-keys-sheet [data-keys-view="expert"][aria-pressed="true"]');
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 450);
  await page.keyboard.press('Control+Shift+E');
  await page.waitForFunction(() => !window.LE.expert.active());
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['shape panel: fill opacity as 8-digit hex, stroke caps / corners / dash, plain opacity explanation'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const id = await page.evaluate(() => { const s = window.LEStudio.scene; const l = s.add({ type: 'shape', shape: 'rect', x: 40, y: 40, w: 200, h: 120, fill: { type: 'solid', color: '#7457F0' } }); const id = l.id || l; s.select([id]); return id; });
  await page.waitForSelector('[data-xp-design="shape"]');
  const box = page.locator('[data-xp-design="shape"]');
  const txt = await box.textContent();
  ['Fill opacity', 'Layer opacity', 'Caps', 'Corners', 'Line style', 'a 50% fill on a 50% layer shows at 25%'].forEach((w) => h.assert(txt.includes(w), 'has ' + w));
  const num = box.locator('[aria-label="Fill opacity"]').first();
  await num.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForTimeout(100);
  const fill = await page.evaluate((id) => window.LEStudio.scene.layer(id).fill.color, id);
  h.assert(/^#7457f0[0-9a-f]{2}$/i.test(fill), 'fill opacity writes 8-digit hex: ' + fill);
  h.assert((await box.locator('[data-xp-fill-hex]').textContent()).includes(fill.toUpperCase()), 'shows the code');
  await box.locator('[aria-label="Corners"] [data-v="round"]').click();
  await box.locator('[aria-label="Line style"] [data-v="dashed"]').click();
  const st = await page.evaluate((id) => window.LEStudio.scene.layer(id).stroke, id);
  h.assert(st && st.join === 'round' && Array.isArray(st.dash) && st.width > 0, 'stroke options apply: ' + JSON.stringify(st));
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};


cases['bezier pen: corner and smooth points, close on the first point, then edit points with A'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const p = [await at(page, 0.3, 0.3), await at(page, 0.6, 0.3), await at(page, 0.6, 0.6), await at(page, 0.3, 0.6)];
  await page.mouse.click(5, 450);
  await page.keyboard.press('p');
  await page.mouse.click(p[0].x, p[0].y);
  await page.mouse.move(p[1].x, p[1].y); await page.mouse.down(); await page.mouse.move(p[1].x + 40, p[1].y + 20, { steps: 4 }); await page.mouse.up();
  await page.mouse.click(p[2].x, p[2].y);
  await page.mouse.click(p[3].x, p[3].y);
  await page.mouse.click(p[0].x, p[0].y);
  await page.waitForTimeout(200);
  const l = await page.evaluate(() => { const s = window.LEStudio.scene, sel = s.selection(); return sel.length === 1 ? s.layer(sel[0]) : null; });
  h.assert(l && l.shape === 'vector' && l.params.nodes.length === 4 && !l.params.open, 'a closed 4-point path: ' + JSON.stringify(l && l.params));
  h.assert(l.params.nodes[1].ox !== 0 && l.params.nodes[1].ix === -l.params.nodes[1].ox, 'the dragged point is smooth');
  h.assert.equal(await active(page), 'move', 'back to Move');
  await page.waitForSelector('[data-xp-edit-points]');
  await page.keyboard.press('a');
  h.assert.equal(await active(page), 'direct', 'A edits points');
  const q = await page.evaluate((id) => { const s = window.LEStudio.scene, l = s.layer(id); return { x: l.x, y: l.y, w: l.w }; }, l.id);
  await page.mouse.move(p[2].x, p[2].y); await page.mouse.down(); await page.mouse.move(p[2].x + 60, p[2].y + 60, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const q2 = await page.evaluate((id) => window.LEStudio.scene.layer(id).w, l.id);
  h.assert(q2 > q.w, 'dragging a point grows the shape: ' + q.w + ' -> ' + q2);
  await page.keyboard.press('Delete');
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).params.nodes.length, l.id), 3, 'Delete removes the selected point');
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['combine shapes: unite, subtract, intersect, exclude; outline text'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const mk = () => page.evaluate(() => { const s = window.LEStudio.scene; const a = s.add({ type: 'shape', shape: 'rect', x: 100, y: 100, w: 200, h: 200, fill: { type: 'solid', color: '#ff0000' } }); const b = s.add({ type: 'shape', shape: 'ellipse', x: 200, y: 200, w: 200, h: 200, fill: { type: 'solid', color: '#0000ff' } }); s.select([a, b]); return [a, b]; });
  const res = {};
  for (const op of ['unite', 'subtract', 'intersect', 'exclude']) {
    const ids = await mk();
    await page.waitForSelector('[data-xp-combine="' + op + '"]');
    const n0 = await page.evaluate(() => window.LEStudio.scene.layers().length);
    await page.locator('[data-xp-combine="' + op + '"]').click();
    await page.waitForFunction((ids) => !window.LEStudio.scene.layer(ids[0]), ids);
    res[op] = await page.evaluate(() => { const s = window.LEStudio.scene, l = s.layer(s.selection()[0]); return { n: s.layers().length, shape: l.shape, x: l.x, y: l.y, w: Math.round(l.w), h: Math.round(l.h), polys: l.params.polys.length, fill: l.fill.color }; });
    h.assert.equal(res[op].n, n0 - 1, op + ': two layers become one');
    h.assert.equal(res[op].shape, 'vector', op + ': a vector shape');
    h.assert.equal(res[op].fill, '#ff0000', op + ': takes the bottom colour');
  }
  h.assert.equal(res.unite.w, 300, 'unite spans both');
  h.assert.equal(res.subtract.w, 200, 'subtract keeps the bottom box');
  h.assert(res.exclude.polys >= 1 && res.exclude.w === 300, 'exclude spans both');
  const tid = await page.evaluate(() => { const s = window.LEStudio.scene; const t = s.add({ type: 'text', text: 'AB', x: 40, y: 400, size: 80, w: 200, h: 100 }); s.select([t]); return t; });
  await page.waitForSelector('[data-xp-outline]');
  await page.locator('[data-xp-outline]').click();
  await page.waitForFunction((id) => !window.LEStudio.scene.layer(id), tid);
  const o = await page.evaluate(() => { const s = window.LEStudio.scene, l = s.layer(s.selection()[0]); return { shape: l.shape, polys: l.params.polys.length }; });
  h.assert(o.shape === 'vector' && o.polys >= 3, 'outlined text: A has a hole, B two: ' + o.polys);
  await page.keyboard.press('Control+z');
  h.assert(await page.evaluate((id) => !!window.LEStudio.scene.layer(id), tid), 'one undo brings the text back');
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['precision: maths in X/Y/W/H, selection box for several layers, distribute by gap, Alt distances'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const calc = await page.evaluate(() => { const c = window.LE.expert.calc; return [c('100+20'), c('*2', 50), c('50%', 300), c('(10+5)*2'), c('+10', 5), c('abc'), c('alert(1)')]; });
  h.assert.equal(JSON.stringify(calc), JSON.stringify([120, 100, 150, 30, 15, null, null]), 'maths: ' + JSON.stringify(calc));
  const ids = await page.evaluate(() => { const s = window.LEStudio.scene; const a = s.add({ type: 'shape', shape: 'rect', x: 100, y: 100, w: 100, h: 50 }); const b = s.add({ type: 'shape', shape: 'rect', x: 260, y: 120, w: 60, h: 50 }); const c = s.add({ type: 'shape', shape: 'rect', x: 400, y: 100, w: 80, h: 50 }); s.select([a]); return [a, b, c]; });
  await page.waitForSelector('[data-xp-geo] [data-geo="x"]');
  await page.locator('[data-geo="x"]').fill('100+20');
  await page.locator('[data-geo="x"]').press('Enter');
  await page.locator('[data-geo="w"]').fill('*2');
  await page.locator('[data-geo="w"]').press('Enter');
  const a = await page.evaluate((id) => window.LEStudio.scene.layer(id), ids[0]);
  h.assert(a.x === 120 && a.w === 200, 'single layer: x ' + a.x + ', w ' + a.w);
  await page.evaluate((ids) => window.LEStudio.scene.select(ids), ids);
  await page.waitForSelector('[data-xp-design="multi"] [data-geo="w"]');
  h.assert.equal(await page.locator('[data-geo="x"]').inputValue(), '120', 'X of the whole selection');
  await page.locator('[data-gap="h"]').fill('20');
  await page.locator('[data-xp-space="h"]').click();
  const xs = await page.evaluate((ids) => ids.map((id) => { const l = window.LEStudio.scene.layer(id); return [l.x, l.w]; }), ids);
  h.assert(xs[1][0] === xs[0][0] + xs[0][1] + 20 && xs[2][0] === xs[1][0] + xs[1][1] + 20, 'equal 20 px gaps: ' + JSON.stringify(xs));
  h.assert.equal(await page.evaluate((ids) => window.LE.expert.precision.gapOf(ids, 'h'), ids), 20, 'gap reads back');
  await page.evaluate((ids) => { const s = window.LEStudio.scene; s.select([ids[0]]); const P = window.LE.expert.precision; P.wire(); P.setAlt(true); P.setHover(ids[1]); }, ids);
  h.assert.equal(JSON.stringify(await page.evaluate(() => window.LE.expert.precision.measure())), '[20]', 'Alt over a layer shows the 20 px distance');
  await page.evaluate(() => window.LE.expert.precision.setAlt(false));
  await page.mouse.click(5, 450);
  await page.keyboard.press('Shift+R');
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => !!(window.LEStudio.S.ov && window.LEStudio.S.ov.rulers)), 'Shift R turns rulers on in Expert');
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['named styles: save a colour style, link a second layer, update everywhere; text style, named weights, paragraph spacing'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page);
  const ids = await page.evaluate(() => { const s = window.LEStudio.scene; const a = s.add({ type: 'shape', shape: 'rect', x: 40, y: 40, w: 100, h: 100, fill: { type: 'solid', color: '#112233' } }); const b = s.add({ type: 'shape', shape: 'rect', x: 200, y: 40, w: 100, h: 100, fill: { type: 'solid', color: '#999999' } }); s.select([a]); return [a, b]; });
  await page.waitForSelector('[data-xp-style="fillStyle"] [data-act="new"]');
  await page.locator('[data-xp-style="fillStyle"] [data-act="new"]').click();
  await page.locator('[data-xp-style="fillStyle"] [data-act="name"] input').fill('Ink');
  await page.locator('[data-xp-style="fillStyle"] [data-act="save"]').click();
  await page.waitForFunction((id) => !!window.LEStudio.scene.layer(id).fillStyle, ids[0]);
  const sid = await page.evaluate((id) => window.LEStudio.scene.layer(id).fillStyle, ids[0]);
  const kit = await page.evaluate(() => window.LE.project.brandKit());
  h.assert(kit.styles.colors.some((c) => c.id === sid && c.name === 'Ink' && c.value === '#112233'), 'the style is saved in the brand kit');
  await page.evaluate(([b, sid]) => window.LE.expert.styles.link(b, 'fillStyle', sid), [ids[1], sid]);
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).fill.color, ids[1]), '#112233', 'linking applies the style');
  await page.evaluate((sid) => window.LE.expert.styles.update('colors', sid, { value: '#ff8800' }), sid);
  const cs = await page.evaluate((ids) => ids.map((id) => window.LEStudio.scene.layer(id).fill.color), ids);
  h.assert.equal(JSON.stringify(cs), '["#ff8800","#ff8800"]', 'changing the style updates every linked layer');
  const json = await page.evaluate((id) => JSON.stringify(window.LEStudio.scene.toJSON()).includes('"fillStyle":"' + id + '"'), sid);
  h.assert(json, 'the link is saved with the design');
  const tid = await page.evaluate(() => { const s = window.LEStudio.scene; const t = s.add({ type: 'text', text: 'One\nTwo', x: 40, y: 300, size: 30, weight: 600 }); s.select([t]); return t; });
  await page.waitForSelector('[data-xp-design="text"] select[aria-label="Font weight"]');
  h.assert((await page.locator('select[aria-label="Font weight"] option:checked').textContent()).includes('Semibold'), 'named weight');
  await page.locator('select[aria-label="Font weight"]').selectOption('800');
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).weight, tid), 800, 'weight from the named list');
  const para = page.locator('[data-xp-design="text"] [aria-label="Paragraph spacing"]').first();
  await para.focus(); await page.keyboard.press('Shift+ArrowRight');
  h.assert.equal(await page.evaluate((id) => window.LEStudio.scene.layer(id).paraSpacing, tid), 10, 'paragraph spacing');
  await page.locator('[data-xp-style="textStyle"] [data-act="new"]').click();
  await page.locator('[data-xp-style="textStyle"] [data-act="name"] input').fill('Heading');
  await page.locator('[data-xp-style="textStyle"] [data-act="save"]').click();
  await page.waitForFunction((id) => !!window.LEStudio.scene.layer(id).textStyle, tid);
  const ts = await page.evaluate(() => window.LE.project.brandKit().then((k) => k.styles.text[0]));
  h.assert(ts && ts.name === 'Heading' && ts.weight === 800 && ts.paraSpacing === 10, 'text style saved: ' + JSON.stringify(ts));
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

cases['floating bar hides and moves; select same colour and font; artboard stays put when a panel opens in Expert'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  const ids = await page.evaluate(() => { const s = window.LEStudio.scene; const a = s.add({ type: 'shape', shape: 'rect', x: 40, y: 40, w: 100, h: 100, fill: { type: 'solid', color: '#123456' } }); const b = s.add({ type: 'shape', shape: 'rect', x: 200, y: 40, w: 100, h: 100, fill: { type: 'solid', color: '#123456' } }); const c = s.add({ type: 'shape', shape: 'rect', x: 360, y: 40, w: 100, h: 100, fill: { type: 'solid', color: '#ffffff' } }); s.select([a]); return [a, b, c]; });
  await page.waitForSelector('#sx-mini:not([hidden]) [data-cmd="miniGrip"]');
  await page.waitForTimeout(500);
  const t0 = await page.locator('#sx-mini').evaluate((m) => m.style.transform);
  const g = await page.locator('#sx-mini [data-cmd="miniGrip"]').boundingBox();
  await page.mouse.move(g.x + 5, g.y + 5); await page.mouse.down(); await page.mouse.move(g.x + 65, g.y + 35, { steps: 4 }); await page.mouse.up();
  const t0b = await page.locator('#sx-mini').evaluate((m) => m.style.transform);
  h.assert(t0b !== t0, 'the grip moves the bar: ' + t0 + ' -> ' + t0b + ' ' + JSON.stringify(await page.evaluate(() => window.LEStudio.S.miniShift)));
  await page.evaluate(() => window.LEStudio.cmd('selSame:fill'));
  h.assert.equal(JSON.stringify((await page.evaluate(() => window.LEStudio.scene.selection())).sort()), JSON.stringify([ids[0], ids[1]].sort()), 'select same colour');
  await page.evaluate((a) => window.LEStudio.scene.select([a]), ids[0]);
  await page.locator('#sx-mini [data-cmd="miniHide"]').click();
  h.assert(await page.locator('#sx-mini').evaluate((m) => m.hidden), 'hide hides it');
  await page.evaluate(() => window.LEStudio.cmd('miniShow'));
  await page.evaluate((a) => { window.LEStudio.scene.select([]); window.LEStudio.scene.select([a]); }, ids[0]);
  await page.waitForTimeout(100);
  h.assert(!(await page.locator('#sx-mini').evaluate((m) => m.hidden)), 'More > Show brings it back');
  const t1 = await page.evaluate(() => { const s = window.LEStudio.scene; s.add({ type: 'text', text: 'A', font: 'Inter', x: 40, y: 300 }); const b = s.add({ type: 'text', text: 'B', font: 'Inter', x: 140, y: 300 }); const c = s.add({ type: 'text', text: 'C', font: 'Lora', x: 240, y: 300 }); s.select([b]); return b; });
  await page.evaluate(() => window.LEStudio.cmd('selSame:font'));
  h.assert.equal((await page.evaluate(() => window.LEStudio.scene.selection())).length, 2, 'select same font');
  await expert(page);
  await page.waitForTimeout(400);
  const before = await page.evaluate((id) => window.LEStudio.scene.screenRect(id), ids[0]);
  await page.evaluate(() => { const st = document.getElementById('sx-stage'); st.style.paddingLeft = '120px'; });
  await page.waitForTimeout(400);
  const after = await page.evaluate((id) => window.LEStudio.scene.screenRect(id), ids[0]);
  h.assert(Math.abs(after.left - before.left) < 2 && Math.abs(after.width - before.width) < 1, 'artboard anchored: ' + before.left + ' -> ' + after.left);
  void t1;
  h.assert(!page.errors.length, 'no errors: ' + page.errors.join(' | '));
};

module.exports = cases;

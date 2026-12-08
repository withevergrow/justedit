'use strict';
/* Full-canvas modes (le-studio.js "Modes", window.LEStudioModes): every mode shows the mode bar on the canvas with its way
   out (Done, and Cancel where there is something to discard), one Esc leaves, a second click on the tool leaves, and
   starting another mode ends the current one. Crop, draw, redact, format painter, colour pick, background edit and the
   Expert tools, at 1440x900 and on phones. Real clicks and key presses. */
const cases = {};

const BAR = '.sx-modebar';
const DONE = '.sx-modebar [data-mode-act="done"]';
const CANCEL = '.sx-modebar [data-mode-act="cancel"]';
const active = (page) => page.evaluate(() => window.LEStudioModes.active());
const barShown = (page) => page.evaluate((s) => { const b = document.querySelector(s); return !!b && !b.hidden && b.getBoundingClientRect().height > 0; }, BAR);
async function photoPage(browser, base, h, vp) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await h.addPhoto(page, h.PHOTO(0));
  return page;
}
const img = async (page, h) => (await h.layers(page)).find((l) => l.type === 'image');
async function expectLeft(page, h, what) {
  await page.waitForFunction(() => !window.LEStudioModes.active(), null, { timeout: 4000 }).catch(() => {});
  h.assert.equal(await active(page), null, what + ': the mode is left');
  h.assert(!(await barShown(page)), what + ': the mode bar is gone');
}
/* The bar is on screen, inside the viewport, and nothing covers its buttons. */
async function barOnTop(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.sx-modebar [data-mode-act]').forEach((b) => {
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      out.push({ act: b.getAttribute('data-mode-act'), h: Math.round(r.height), w: Math.round(r.width), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, top: !!hit && b.contains(hit) });
    });
    return out;
  });
}

/* ---------- Crop ---------- */
cases['crop: the bar has Done and Cancel; Cancel and Esc discard, Done keeps, the toolbar keeps only the options'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const l0 = await img(page, h);
  const shrink = async () => { const hb = await h.handleBox(page, 'se', '.le-crop'); await h.drag(page, hb, { x: hb.x - 80, y: hb.y - 70 }); };
  const start = async () => { await page.click('#sx-tool [data-cmd=crop]'); await page.waitForFunction(() => window.LEStudio.scene._crop, null, { timeout: 4000 }); };
  await start();
  h.assert.equal(await active(page), 'crop', 'crop is the mode');
  h.assert(await page.locator(DONE).isVisible() && await page.locator(CANCEL).isVisible(), 'Done and Cancel on the bar');
  h.assert.equal(await page.locator('#sx-tool [data-cmd=cropDone], #sx-tool [data-cmd=cropCancel]').count(), 0, 'no Done or Cancel left in the toolbar');
  h.assert(await page.locator('#sx-tool [data-cmd="ratio:1"]').count() === 1, 'the crop options stay in the toolbar');
  await shrink();
  await page.click(CANCEL);
  await page.waitForFunction(() => !window.LEStudio.scene._crop);
  h.assert(h.sameDoc((await img(page, h)).crop, l0.crop), 'Cancel discards the crop');
  await expectLeft(page, h, 'Cancel');
  await start();
  await shrink();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.LEStudio.scene._crop);
  h.assert(h.sameDoc((await img(page, h)).crop, l0.crop), 'Esc discards the crop');
  await expectLeft(page, h, 'Esc');
  await start();
  await shrink();
  await page.click(DONE);
  await page.waitForFunction(() => !window.LEStudio.scene._crop);
  const l1 = await img(page, h);
  h.assert(l1.crop && l1.crop.w < 0.95, 'Done keeps the crop: ' + JSON.stringify(l1.crop));
  await expectLeft(page, h, 'Done');
  h.assert.noErrors(page);
};

/* ---------- Draw (the draw module) ---------- */
cases['draw: Done keeps the stroke, Esc leaves, a second click on the tool picked leaves, the panel stays'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.openPanel(page, 'draw');
  await page.waitForSelector('#sx-panel-body .sxd-tool');
  await page.waitForFunction(() => window.LEStudioModes.active() === 'draw');
  h.assert(await page.locator(DONE).isVisible(), 'Done on the bar');
  h.assert.equal(await page.locator('#sx-tool [data-cmd=drawDone]').count(), 0, 'no Done in the toolbar');
  const st = await page.locator('#sx-scene').boundingBox();
  await h.drag(page, { x: st.x + st.width * 0.35, y: st.y + 300 }, { x: st.x + st.width * 0.6, y: st.y + 340 }, 10);
  const n = (await h.layers(page)).length;
  h.assert(n >= 1, 'a stroke is drawn');
  await page.click(DONE);
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  h.assert.equal((await h.layers(page)).length, n, 'Done keeps the stroke');
  await expectLeft(page, h, 'Done');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), 'draw', 'the Draw panel stays open');
  /* first click on Marker starts it, a second click puts it down */
  await page.locator('#sx-panel-body .sxd-tool[data-tool="marker"]').click();
  await page.waitForFunction(() => window.LEStudioModes.active() === 'draw');
  await page.locator('#sx-panel-body .sxd-tool[data-tool="marker"]').click();
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  await expectLeft(page, h, 'second click');
  await page.locator('#sx-panel-body .sxd-tool[data-tool="pen"]').click();
  await page.waitForFunction(() => window.LEStudioModes.active() === 'draw');
  await page.mouse.click(st.x + 5, st.y + st.height - 5);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  await expectLeft(page, h, 'Esc');
  h.assert.noErrors(page);
};

/* ---------- Redact ---------- */
cases['redact: Cancel only; Esc, Cancel and a second click leave without a box; a drag adds one and ends the mode'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await h.need(page, ['privacy']);
  await h.openPanel(page, 'elements');
  const blur = '#sx-panel-body .sxp-entry .sxp-mode[data-mode="blur"]';
  await page.waitForSelector(blur);
  const count = async () => (await h.layers(page)).filter((l) => l.redact).length;
  await page.click(blur);
  h.assert.equal(await active(page), 'redact', 'redact is the mode');
  h.assert(await page.locator(CANCEL).isVisible(), 'Cancel on the bar');
  h.assert.equal(await page.locator(DONE).count(), 0, 'nothing to confirm, so no Done');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc');
  h.assert(!(await page.evaluate(() => window.LEStudioPrivacy.drawing())), 'Esc stops drawing');
  await page.click(blur);
  await page.click(CANCEL);
  await expectLeft(page, h, 'Cancel');
  await page.click(blur);
  await page.click(blur);
  await expectLeft(page, h, 'second click');
  h.assert.equal(await count(), 0, 'no redaction added');
  await page.click(blur);
  const pr = await page.evaluate(() => { const r = window.LEStudio.scene.pageRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
  await h.drag(page, { x: pr.l + pr.w * 0.2, y: pr.t + pr.h * 0.4 }, { x: pr.l + pr.w * 0.5, y: pr.t + pr.h * 0.6 }, 6);
  await page.waitForTimeout(200);
  h.assert.equal(await count(), 1, 'the drag adds a redaction');
  await expectLeft(page, h, 'after the box');
  h.assert.noErrors(page);
};

/* ---------- Format painter ---------- */
cases['format painter: Done and Esc stop it, Ctrl+Alt+C twice toggles it, a click on an item pastes and leaves'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 100, y: 100, w: 300, h: 300, fill: { type: 'solid', color: '#E5343E' } },
    { type: 'shape', shape: 'rect', x: 600, y: 600, w: 300, h: 300, fill: { type: 'solid', color: '#1D4ED8' } }
  ]);
  await h.need(page, ['tools']);
  await h.select(page, [ids[0]]);
  await page.waitForTimeout(150);
  /* Esc on the canvas also lets go of the selection (the engine's own key), so each start selects the source again. */
  const arm = async () => { await h.select(page, [ids[0]]); await page.locator('#sx-scene').focus().catch(() => {}); await page.keyboard.press('Control+Alt+KeyC'); await page.waitForFunction(() => window.LEStudio.S.painterArmed); };
  await arm();
  h.assert.equal(await active(page), 'painter', 'painter is the mode');
  h.assert(await page.locator(DONE).isVisible(), 'Done on the bar');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc');
  h.assert(!(await page.evaluate(() => window.LEStudio.S.painterArmed)), 'Esc stops pasting');
  await arm();
  await page.click(DONE);
  await expectLeft(page, h, 'Done');
  await arm();
  await page.keyboard.press('Control+Alt+KeyC');
  await expectLeft(page, h, 'second Ctrl+Alt+C');
  await arm();
  const c = await h.centerOf(page, ids[1]);
  await page.mouse.click(c.x, c.y);
  await page.waitForFunction((id) => { const l = window.LEStudio.scene.layer(id); return l && String(l.fill.color).toLowerCase() === '#e5343e'; }, ids[1], { timeout: 4000 }).catch(() => {});
  const l2 = (await h.layers(page)).find((l) => l.id === ids[1]);
  h.assert.equal(String(l2.fill.color).toLowerCase(), '#e5343e', 'the style is pasted');
  await expectLeft(page, h, 'after pasting');
  h.assert.noErrors(page);
};

/* ---------- Colour pick ---------- */
cases['colour pick: Cancel only; Esc and Cancel leave; a click on the photo picks and leaves'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const start = () => page.evaluate(() => { window.__picked = null; window.LEStudio.startPick((hex) => { window.__picked = hex; }, 'Click the photo to pick a colour'); });
  await start();
  h.assert.equal(await active(page), 'pick', 'pick is the mode');
  h.assert(await page.locator(CANCEL).isVisible() && !(await page.locator(DONE).count()), 'Cancel alone on the bar');
  h.assert(/pick a colour/.test(await page.locator(BAR).innerText()), 'the bar says what to do');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc');
  await start();
  await page.click(CANCEL);
  await expectLeft(page, h, 'Cancel');
  h.assert.equal(await page.evaluate(() => window.__picked), null, 'nothing picked');
  await start();
  const pr = await page.evaluate(() => { const r = window.LEStudio.scene.pageRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(pr.x, pr.y);
  await page.waitForTimeout(100);
  h.assert(/^#[0-9a-f]{6}$/.test(await page.evaluate(() => window.__picked)), 'a colour is picked');
  await expectLeft(page, h, 'pick');
  h.assert.noErrors(page);
};

/* ---------- One mode at a time ---------- */
cases['one at a time: crop then redact ends crop; background edit then crop ends the background edit; draw then painter'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  await page.click('#sx-tool [data-cmd=crop]');
  await page.waitForFunction(() => window.LEStudioModes.active() === 'crop');
  await h.openPanel(page, 'elements');
  await page.click('#sx-panel-body .sxp-entry .sxp-mode[data-mode="solid"]');
  h.assert.equal(await active(page), 'redact', 'redact took over');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.tool()), 'select', 'crop ended');
  h.assert.equal(await page.locator('.sx-modebar').count(), 1, 'one bar');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc');
  /* background edit (its own bar) */
  await page.evaluate(async () => {
    const c = window.LEStudio;
    const blob = await (await fetch('/assets/photos/collage/arch-02.jpg')).blob();
    const meta = await c.ingest(new File([blob], 'arch-02.jpg', { type: 'image/jpeg' }));
    window.LEStudioBackground.setPhoto(c, meta.id, { quiet: true });
    window.LEStudioBackground.enter(c);
  });
  await page.waitForFunction(() => window.LEStudioModes.active() === 'bgedit');
  h.assert(!(await barShown(page)), 'background edit keeps its own bar, no second one');
  await page.evaluate(() => { const c = window.LEStudio; c.closePanel(); c.scene.select([c.scene.layers().find((l) => l.type === 'image').id]); c.cmd('crop'); });
  await page.waitForFunction(() => window.LEStudioModes.active() === 'crop');
  h.assert(!(await page.evaluate(() => window.LEStudioBackground.editing())), 'the background edit is finished');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc from crop');
  h.assert.noErrors(page);
};

/* ---------- Expert tools ---------- */
async function expertPage(browser, base, h) {
  const page = await photoPage(browser, base, h);
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await page.evaluate(() => window.LE.fxBoot && window.LE.fxBoot.load());
  await page.waitForTimeout(300);
  return page;
}
const xtool = (page) => page.evaluate(() => window.LE.expert.tools.active());
cases['expert: every tool but Move is a mode; Done, Esc and a second click return to Move; switching tools swaps the mode'] = async ({ browser, base, h }) => {
  const page = await expertPage(browser, base, h);
  await page.click('#xp-strip [data-tool="gradient"]');
  h.assert.equal(await active(page), 'expert:gradient', 'gradient is the mode');
  h.assert(/Gradient/.test(await page.locator(BAR).innerText()), 'the bar names the tool');
  await page.click(DONE);
  h.assert.equal(await xtool(page), 'move', 'Done returns to Move');
  await expectLeft(page, h, 'Done');
  await page.click('#xp-strip [data-tool="gradient"]');
  await page.click('#xp-strip [data-tool="gradient"]');
  h.assert.equal(await xtool(page), 'move', 'a second click returns to Move');
  await expectLeft(page, h, 'second click');
  await page.click('#xp-strip [data-tool="gradient"]');
  await page.click('#xp-strip [data-tool="eyedropper"]');
  h.assert.equal(await active(page), 'expert:eyedropper', 'switching tools swaps the mode');
  h.assert.equal(await page.locator('.sx-modebar').count(), 1, 'one bar');
  await page.mouse.move(5, 450);
  await page.keyboard.press('Escape');
  h.assert.equal(await xtool(page), 'move', 'Esc returns to Move');
  await expectLeft(page, h, 'Esc');
  /* Patch with an unfinished outline: one Esc still leaves */
  await page.click('#xp-strip [data-tool="patch"]');
  h.assert.equal(await active(page), 'expert:patch', 'patch is the mode');
  h.assert.equal(await page.locator('#sx-tool .xp-optslot .is-primary').count(), 0, 'no Done in the options bar');
  const b = await page.evaluate(() => { const r = window.LE.expert.canvas._box(window.LEStudio.targetImage().id); return r; });
  await page.mouse.click(b.x + b.w * 0.3, b.y + b.h * 0.3);
  await page.mouse.click(b.x + b.w * 0.45, b.y + b.h * 0.3);
  await page.keyboard.press('Escape');
  h.assert.equal(await xtool(page), 'move', 'one Esc leaves Patch');
  await expectLeft(page, h, 'Esc in Patch');
  /* Crop in Expert is the studio's crop mode; its Done returns the strip to Move */
  await page.click('#xp-strip [data-tool="crop"]');
  await page.waitForFunction(() => window.LEStudioModes.active() === 'crop');
  await page.click(DONE);
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'move');
  await expectLeft(page, h, 'crop Done');
  h.assert.noErrors(page);
};

/* ---------- Phones ---------- */
cases['phone 390: the sheet lowers when a mode starts; the bar is on top of everything, 44px, no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await h.openPanel(page, 'draw');
  await page.waitForFunction(() => window.LEStudioModes.active() === 'draw');
  await page.waitForTimeout(450);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.sheet), 'peek', 'the sheet is lowered to a peek');
  const bar = await barOnTop(page);
  h.assert(bar.length === 1 && bar.every((b) => b.inView && b.top && b.h >= 44 && b.w >= 44), 'Done is visible, on top and 44px: ' + JSON.stringify(bar));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  await page.tap(DONE);
  await page.waitForFunction(() => window.LEStudio.scene.tool() === 'select');
  await expectLeft(page, h, 'Done');
  h.assert.noErrors(page);
};
cases['phone 360: crop and redact bars fit, 44px targets, Cancel leaves'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h, 'small');
  await page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers().find((l) => l.type === 'image').id]); c.cmd('crop'); });
  await page.waitForFunction(() => window.LEStudioModes.active() === 'crop');
  await page.waitForTimeout(300);
  let bar = await barOnTop(page);
  h.assert(bar.length === 2 && bar.every((b) => b.inView && b.top && b.h >= 44), 'crop bar fits: ' + JSON.stringify(bar));
  h.assert(await h.noOverflow(page), 'no sideways scroll in crop');
  await page.tap(CANCEL);
  await expectLeft(page, h, 'crop Cancel');
  await h.openPanel(page, 'elements');
  await page.tap('#sx-panel-body .sxp-entry .sxp-mode[data-mode="pixelate"]');
  await page.waitForFunction(() => window.LEStudioModes.active() === 'redact');
  await page.waitForTimeout(300);
  bar = await barOnTop(page);
  h.assert(bar.length === 1 && bar.every((b) => b.inView && b.top && b.h >= 44), 'redact bar fits: ' + JSON.stringify(bar));
  h.assert(/Pixelate/.test(await page.locator(BAR).innerText()), 'the label stays on a 360 px phone');
  h.assert(await h.noOverflow(page), 'no sideways scroll in redact');
  await page.tap(CANCEL);
  await expectLeft(page, h, 'redact Cancel');
  h.assert.noErrors(page);
};

/* ---------- Keys stay inside the mode ---------- */
cases['in a mode, Backspace and the arrows never delete or nudge the selected layer; after leaving they do again'] = async ({ browser, base, h }) => {
  const page = await photoPage(browser, base, h);
  const l0 = await img(page, h);
  await h.select(page, [l0.id]);
  await page.evaluate(() => window.LEStudio.setDraw('pen'));
  await page.waitForFunction(() => window.LEStudioModes.active() === 'draw');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Backspace');
  await page.keyboard.press('ArrowRight');
  const kept = await img(page, h);
  h.assert(!!kept, 'Backspace in draw mode keeps the photo');
  h.assert.equal(kept.x, l0.x, 'an arrow key in draw mode does not nudge the photo');
  await page.keyboard.press('Escape');
  await expectLeft(page, h, 'Esc');
  await h.select(page, [l0.id]);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Delete');
  await page.waitForFunction(() => !window.LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 3000 }).catch(() => {});
  h.assert(!(await img(page, h)), 'outside a mode, Delete still removes the selected photo');
  h.assert.noErrors(page);
};

module.exports = cases;

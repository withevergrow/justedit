/* Shared steps for the page clips (record-page-clips.js). Files starting with "_" are not clips. */
'use strict';
/* Moves the visible pointer to the middle of a locator (or a point), in steps, so the motion reads on screen. */
async function to(p, target, steps) {
  let x, y;
  if (target && typeof target.boundingBox === 'function') { const b = await target.boundingBox(); x = b.x + b.width / 2; y = b.y + b.height / 2; }
  else { x = target.x; y = target.y; }
  await p.mouse.move(x, y, { steps: steps || 16 });
  return { x, y };
}
async function tap(p, target, steps) { const at = await to(p, target, steps); await p.waitForTimeout(160); await p.mouse.click(at.x, at.y); return at; }
/* Drags a range input's thumb from its current value to a new one, slowly. */
async function slide(p, input, value, steps) {
  const b = await input.boundingBox();
  const [min, max, cur] = await input.evaluate((e) => [Number(e.min || 0), Number(e.max || 100), Number(e.value)]);
  const xAt = (v) => b.x + 8 + (b.width - 16) * (v - min) / (max - min);
  const y = b.y + b.height / 2;
  await p.mouse.move(xAt(cur), y, { steps: 14 });
  await p.mouse.down();
  await p.mouse.move(xAt(value), y, { steps: steps || 24 });
  await p.mouse.up();
}
async function studio(p, base, url) {
  await p.goto(base + (url || '/studio/'), { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
}
async function fromPhoto(p, src) {
  await p.evaluate(async (s) => { const b = await (await fetch(s)).blob(); await window.LEStudio.newFromPhoto(new File([b], s.split('/').pop(), { type: b.type || 'image/jpeg' })); }, src);
  await p.waitForFunction(() => window.LEStudio.scene.layers().length >= 1);
  await p.waitForTimeout(600);
}
async function panel(p, id, opts) {
  await p.evaluate(([i, o]) => window.LEStudio.openPanel(i, o || {}), [id, opts || null]);
  await p.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(700);
}
/* Adds files the way a person does: pointer to the page's "Choose …" button, file chooser. Falls back to the file input. */
async function addFiles(p, files) {
  const btn = p.locator('main button:visible').filter({ hasText: /^\s*Choose/ }).first();
  if (await btn.count()) {
    await to(p, btn, 18); await p.waitForTimeout(200);
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(files);
  } else await p.locator('main input[type=file]').first().setInputFiles(files);
}
module.exports = { to, tap, slide, studio, fromPhoto, panel, addFiles };

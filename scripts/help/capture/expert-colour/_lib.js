/* Shared steps for the expert-colour captures. Files starting with "_" are helpers, not captures. */
'use strict';
const GARDEN = '/assets/photos/collage/garden-05.jpg';
const L = {
  GARDEN,
  /* Opens a photo, switches the studio to Expert and waits for the effect packs. */
  async start(p, t, src, o) {
    o = o || {};
    await t.studio('/studio/');
    await t.fromPhoto(src || GARDEN);
    await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
    await p.evaluate(() => window.LEStudio.mode('expert'));
    await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
    await p.evaluate(() => window.LE.fxBoot && window.LE.fxBoot.load());
    await p.waitForFunction(() => window.LE.fx && window.LE.fx.defs && window.LE.fx.defs().length > 60, null, { timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(2500);
    if (o.select !== false) await L.selectPhoto(p);
    await p.waitForTimeout(500);
  },
  selectPhoto(p) {
    return p.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().find((x) => x.type === 'image'); if (l) c.scene.select([l.id]); });
  },
  /* Shows a category of the develop panel (light, colour, creative, composite ...). */
  cat(p, id) { return p.evaluate((i) => window.LE.expert.workspace.components().develop.cat(i), id); },
  /* Adds an effect to the photo (not a mouse gesture: used to set up a picture). */
  addFx(p, type, params) {
    return p.evaluate(([ty, pr]) => { const id = window.LEStudio.targetImage().id; window.LE.expert.doc.addFx(id, ty, pr || {}, 'help-' + ty); }, [type, params || {}]);
  },
  reveal(p, id) { return p.evaluate((i) => window.LE.expert.workspace.components().develop.reveal(i, true), id); },
  /* Drags an Expert slider (role=slider track) to a value, with the pointer visible. */
  async slide(p, track, to, steps) {
    if (typeof to === 'string') { const mn0 = +(await track.getAttribute('aria-valuemin')), mx0 = +(await track.getAttribute('aria-valuemax')); to = mn0 + (mx0 - mn0) * parseFloat(to) / 100; }   // '70%' is a share of the range
    const b = await track.boundingBox();
    const v0 = +(await track.getAttribute('aria-valuenow')), mn = +(await track.getAttribute('aria-valuemin')), mx = +(await track.getAttribute('aria-valuemax'));
    const xAt = (v) => b.x + 3 + (b.width - 6) * (v - mn) / (mx - mn);
    const y = b.y + b.height / 2;
    await p.mouse.move(xAt(v0), y, { steps: 12 }); await p.waitForTimeout(120); await p.mouse.down();
    await p.mouse.move(xAt(to), y, { steps: steps || 22 }); await p.mouse.up();
  },
  card(p, id) { return p.locator('#xp-right [data-card="' + id + '"]').first(); },
  track(p, id, n) { return p.locator('#xp-right [data-card="' + id + '"] .xp-track').nth(n || 0); },
  /* Collapses the Scopes and Layers panes so the develop panel gets the whole height of the inspector. */
  async panes(p, o) {
    for (const n of ['Scopes', 'Layers']) {
      const b = p.locator('#xp-right button.xp-pane-tog', { hasText: n }).first();
      const want = o && o[n.toLowerCase()] === true;
      const open = (await b.getAttribute('aria-expanded')) === 'true';
      if (open !== want) await b.click();
    }
    await p.waitForTimeout(500);
  },
  settle(p, ms) { return p.waitForTimeout(ms || 1500); }
};
module.exports = L;
/* More helpers */
L.rail = (p, name) => p.locator('#xp-right').getByRole('tab', { name, exact: true }).first();
/* Drags inside an element's box: from a fraction (fx0, fy0) to (fx1, fy1) of the width and height (y from the top). */
L.dragIn = async (p, loc, fx0, fy0, fx1, fy1, steps) => {
  const b = await loc.boundingBox();
  const at = (fx, fy) => [b.x + b.width * fx, b.y + b.height * fy];
  const [x0, y0] = at(fx0, fy0), [x1, y1] = at(fx1, fy1);
  await p.mouse.move(x0, y0, { steps: 16 }); await p.waitForTimeout(150); await p.mouse.down();
  await p.mouse.move(x1, y1, { steps: steps || 24 }); await p.mouse.up();
  await p.waitForTimeout(600);
};
/* Drags a wheel puck from the middle of its disc towards (dx, dy), each -1 to 1 of the radius. */
L.wheel = async (p, card, nth, dx, dy) => {
  const disc = p.locator('#xp-right [data-card="' + card + '"] .xp-wheel-disc').nth(nth);
  const b = await disc.boundingBox();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2, r = b.width / 2;
  await p.mouse.move(cx, cy, { steps: 14 }); await p.waitForTimeout(150); await p.mouse.down();
  await p.mouse.move(cx + dx * r, cy + dy * r, { steps: 26 }); await p.mouse.up();
  await p.waitForTimeout(600);
};
/* The speckled mug cut-out on a warm backdrop, Expert mode on, the mug selected. */
L.startProduct = async (p, t) => {
  await t.studio('/studio/');
  await p.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Product post'));
  await p.waitForTimeout(600);
  await p.evaluate(async () => {
    const c = window.LEStudio;
    c.scene.setBackground({ type: 'gradient', kind: 'linear', colors: ['#F6E7D6', '#EBD3C0'], angle: 160 });
    const b = await (await fetch('/scripts/gen-media/src/mug-noshadow.webp')).blob();
    await c.addFiles([new File([b], 'speckled-mug.webp', { type: 'image/webp' })]);
    await new Promise((r) => setTimeout(r, 1200));
    const img = c.scene.layers().filter((l) => l.type === 'image').pop();
    c.scene.update(img.id, { x: 220, y: 150, w: 640, h: Math.round(640 * img.h / img.w), shadow: null });
  });
  await p.addStyleTag({ content: '.sx-toast{display:none!important}' });
  await p.evaluate(() => window.LEStudio.mode('expert'));
  await p.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
  await p.evaluate(() => window.LE.fxBoot.load());
  await p.waitForTimeout(3500);
  await p.evaluate(() => window.LEStudio.cmd('fit'));
  await p.evaluate(() => { const c = window.LEStudio; const img = c.scene.layers().filter((l) => l.type === 'image').pop(); c.scene.select([img.id]); });
  await p.waitForTimeout(800);
};
/* The garden photo with a second photo (sky) on top as its own layer; the top layer is selected. */
L.startLayers = async (p, t, top) => {
  await L.start(p, t, '/assets/photos/collage/garden-05.jpg', { select: false });
  await p.evaluate(async (src) => {
    const c = window.LEStudio;
    const b = await (await fetch(src)).blob();
    await c.addFiles([new File([b], 'sky.jpg', { type: 'image/jpeg' })]);
    await new Promise((r) => setTimeout(r, 1500));
    const base = c.scene.layers().find((l) => l.type === 'image');
    const img = c.scene.layers().filter((l) => l.type === 'image').pop();
    c.scene.update(img.id, { x: base.x, y: base.y, w: base.w, h: base.h });
    c.scene.select([img.id]);
  }, top || '/assets/photos/collage/sky-01.jpg');
  await p.waitForTimeout(1500);
};

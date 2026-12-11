'use strict';
/* Two faults of effects on drawn layers (le-fx-gl.js, le-fx-basic.js):
   - a Gaussian blur on a shape or text stopped dead at the layer's box; it now spreads past it, while a photo keeps its frame;
   - a layer mask of kind "asset" whose picture was not decoded yet at the first draw stayed unmasked, because that draw was
     kept; the page is now drawn again when the picture arrives. */
const cases = {};

async function ready(browser, base, h) {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['design']);
  await page.evaluate(() => window.LE.fxBoot.load());
  return page;
}

cases['a Gaussian blur on a shape spreads past its box'] = async ({ browser, base, h }) => {
  const page = await ready(browser, base, h);
  const r = await page.evaluate(async () => {
    const s = window.LEStudio.scene, d = s.toJSON();
    s.layers().forEach((l) => s.update(l.id, { visible: false }));
    const id = s.add({ type: 'shape', shape: 'rect', x: 300, y: 300, w: 200, h: 120, fill: '#ff0000' });
    const sid = id.id || id;
    const px = async (x, y) => { const c = await s.render(1); return Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data); };
    const plain = { out: await px(290, 360), mid: await px(400, 360) };
    s.update(sid, { fx: [{ type: 'gaussian-blur', p: { radius: 16 } }] });
    const blur = { out: await px(290, 360), far: await px(200, 360), mid: await px(400, 360), edge: await px(302, 360) };
    /* the preview draw (what the page shows) as well as the full render */
    return { plain, blur, bg: await (async () => { s.update(sid, { visible: false }); const v = await px(290, 360); s.update(sid, { visible: true }); return v; })() };
  });
  const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  h.assert(diff(r.plain.out, r.bg) < 6, 'without blur nothing is outside the box');
  h.assert(diff(r.blur.out, r.bg) > 30, 'the blur reaches 10 px past the box: ' + JSON.stringify([r.blur.out, r.bg]));
  h.assert(diff(r.blur.far, r.bg) < 6, 'and not 100 px past it');
  h.assert(diff(r.blur.edge, r.plain.mid) > 30, 'the edge inside the box is softened too (it fades, it is not a hard side)');
  h.assert(diff(r.blur.mid, r.plain.mid) < 12, 'the middle keeps its colour');
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

cases['a Gaussian blur on a see-through picture spreads past its box; a photo that fills its frame keeps the frame'] = async ({ browser, base, h }) => {
  const page = await ready(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, s = c.scene, out = {};
    s.layers().forEach((l) => s.update(l.id, { visible: false }));
    const file = (name, alpha) => new Promise((res) => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; const x = cv.getContext('2d'); if (!alpha) { x.fillStyle = '#00f'; x.fillRect(0, 0, 400, 300); } x.fillStyle = '#f00'; x.fillRect(alpha ? 0 : 100, 100, 300, 100); cv.toBlob((b) => res(new File([b], name, { type: 'image/png' })), 'image/png'); });
    for (const kind of ['clear', 'photo']) {
      const before = s.layers().map((l) => l.id);
      await c.addFiles([await file(kind + '.png', kind === 'clear')]);
      const l = s.layers().filter((q) => before.indexOf(q.id) < 0)[0];
      s.update(l.id, { x: 400, y: 300, w: 400, h: 300, rotation: 0 });
      const px = async (x, y) => { const cv = await s.render(1); return Array.from(cv.getContext('2d').getImageData(x, y, 1, 1).data); };
      const plain = [await px(390, 450), await px(600, 290)];
      s.update(l.id, { fx: [{ type: 'gaussian-blur', p: { radius: 16 } }] });
      /* left of the box, level with the red bar (which touches the left edge of the see-through picture); and above the box */
      out[kind] = { plain, blur: [await px(390, 450), await px(600, 290)], inside: await px(600, 450) };
      s.update(l.id, { visible: false });
    }
    return out;
  });
  const diff = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  h.assert(diff(r.clear.blur[0], r.clear.plain[0]) > 30, 'see-through picture: the blur reaches past the left edge: ' + JSON.stringify(r.clear));
  h.assert(diff(r.clear.blur[1], r.clear.plain[1]) < 8, 'and adds nothing above, where the picture is empty: ' + JSON.stringify(r.clear));
  h.assert(r.clear.inside[0] > 200, 'the bar is still there');
  h.assert(diff(r.photo.blur[0], r.photo.plain[0]) < 8 && diff(r.photo.blur[1], r.photo.plain[1]) < 8, 'a photo keeps its frame: ' + JSON.stringify(r.photo));
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

cases['a layer mask of kind "asset" whose picture arrives late masks the layer once it is there'] = async ({ browser, base, h }) => {
  const page = await ready(browser, base, h);
  const r = await page.evaluate(async () => {
    const s = window.LEStudio.scene, FX = window.LE.fx;
    s.layers().forEach((l) => s.update(l.id, { visible: false }));
    const made = s.add({ type: 'shape', shape: 'rect', x: 300, y: 300, w: 200, h: 120, fill: '#ff0000' }), sid = made.id || made;
    /* a mask picture that is known but not decoded yet: left half white, right half black */
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#fff'; x.fillRect(0, 0, 32, 64);
    let done; const rec = { key: 'late-mask', ready: new Promise((res) => { done = res; }) };
    s._assets['late-mask'] = rec;
    s.update(sid, { layerMask: { on: true, parts: [{ kind: 'asset', asset: 'late-mask' }] } });
    const view = document.createElement('canvas'); view.width = s._doc.width; view.height = s._doc.height;
    const draw = () => { const c = view.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, view.width, view.height); s._drawDocument(c, { preview: true, includeBackground: false }); return [Array.from(c.getImageData(340, 360, 1, 1).data), Array.from(c.getImageData(460, 360, 1, 1).data)]; };
    let touched = 0; const t0 = FX.stamp();
    const early = draw();
    rec.canvas = cv; done(rec);
    await new Promise((res) => setTimeout(res, 150));
    const stampMoved = FX.stamp() !== t0;
    const late = draw();
    return { early, late, stampMoved, api: typeof s.draw + '/' + typeof s._draw };
  });
  h.assert(r.stampMoved, 'the arrival of the mask picture makes pages draw again: ' + JSON.stringify(r));
  h.assert(r.late[0][0] > 200 && r.late[0][3] > 200, 'the kept half shows: ' + JSON.stringify(r.late));
  h.assert(r.late[1][0] < 60 || r.late[1][3] < 60, 'the masked half is gone once the picture is there: ' + JSON.stringify(r.late));
  await page.context().close();
};

module.exports = cases;

/* Vector shapes in files (docs/VECTOR.md): an outline drawn with the pen, Combine shapes, Trace to vector or Expert mode
   is the same after a design is saved to a file or a link and read back, and after an agent changes the shape. The reader
   (LE.project.validate in assets/js/le-project.js) is a security gate, because these files can come from strangers: the
   last cases feed it markup, oversized outlines and odd keys. */
'use strict';

const at = (page, x, y) => page.evaluate(([px, py]) => {
  const c = window.LEStudio, r = c.scene.pageRect(), d = c.doc();
  return { x: r.left + px / d.width * r.width, y: r.top + py / d.height * r.height };
}, [x, y]);
const click = async (page, x, y) => { const p = await at(page, x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(40); };
const blank = async (browser, base, h) => {
  const page = await h.newDesign(browser, base, 'desktop', 0);
  await h.settle(page);
  await h.need(page, ['design', 'vector', 'vectorbool', 'combine']);
  return page;
};
const nameNew = (page, name) => page.evaluate((n) => { const s = window.LEStudio.scene, l = s.layers().filter((x) => x.shape === 'vector').pop(); s.update(l.id, { name: n }); }, name);

/* Every vector shape by name: its params (keys in a fixed order) and how much of its box is inked (1 = a plain rectangle). */
const vectors = (page) => page.evaluate(async () => {
  const s = window.LEStudio.scene, out = {};
  for (const l of s.layers().filter((x) => x.type === 'shape' && x.shape === 'vector')) {
    const im = await s.exportLayer(l.id, 1), cv = document.createElement('canvas');
    cv.width = im.naturalWidth || im.width; cv.height = im.naturalHeight || im.height;
    const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
    const a = g.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 128) n++;
    out[l.name] = { params: JSON.stringify(Object.keys(l.params).sort().map((k) => [k, l.params[k]])), ink: n / (cv.width * cv.height) };
  }
  return out;
});
const sameVectors = (h, want, got, how) => Object.keys(want).forEach((n) => {
  h.assert(got[n], how + ': "' + n + '" is still there');
  h.assert.equal(got[n].params, want[n].params, how + ': the outline of "' + n + '"');
  h.assert(Math.abs(got[n].ink - want[n].ink) < 0.005, how + ': "' + n + '" draws the same (' + want[n].ink.toFixed(3) + ' of its box inked, now ' + got[n].ink.toFixed(3) + ')');
});

/* A closed pen shape, an open pen line and a square with a round hole, made with the studio's own tools. */
async function drawThree(page, h) {
  await page.evaluate(() => window.LEStudio.cmd('penStart'));
  await page.waitForFunction(() => window.LEStudioPen && window.LEStudioPen.state().mode === 'pen');
  await click(page, 100, 100); await click(page, 400, 120);
  await h.drag(page, await at(page, 300, 350), await at(page, 350, 420));
  await click(page, 100, 100);
  await nameNew(page, 'Pen shape');
  await click(page, 600, 100);
  await h.drag(page, await at(page, 700, 250), await at(page, 780, 250));
  await click(page, 900, 100);
  await page.keyboard.press('Enter');
  await nameNew(page, 'Open line');
  await page.keyboard.press('Escape');
  const ids = await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 100, y: 550, w: 300, h: 300, fill: { type: 'solid', color: '#E03131' } },
    { type: 'shape', shape: 'ellipse', x: 180, y: 630, w: 140, h: 140, fill: { type: 'solid', color: '#1C7ED6' } }
  ]);
  await page.evaluate((i) => { window.LEStudio.scene.select(i); window.LEStudioCombine.apply('subtract'); }, ids);
  await page.waitForTimeout(200);
  await nameNew(page, 'Ring');
  const v = await vectors(page);
  h.assert(v['Pen shape'] && v['Open line'] && v.Ring, 'three vector shapes: ' + Object.keys(v));
  h.assert(v['Pen shape'].ink < 0.6 && v['Open line'].ink < 0.2 && v.Ring.ink < 0.9, 'none of them is a plain rectangle: ' + JSON.stringify(Object.keys(v).map((n) => v[n].ink)));
  return v;
}
/* The same drawings as Expert mode writes them: pen points (closed and open), and a combined shape with a hole. */
const EXPERT = [
  { type: 'shape', shape: 'vector', name: 'Expert pen', x: 100, y: 100, w: 300, h: 300, fill: { type: 'solid', color: '#7457F0' }, params: { open: false, nodes: [{ x: 0.5, y: 0, ix: 0, iy: 0, ox: 0.2, oy: 0.1 }, { x: 1, y: 1, ix: 0, iy: 0, ox: 0, oy: 0 }, { x: 0, y: 1, ix: 0, iy: 0, ox: 0, oy: 0 }] } },
  { type: 'shape', shape: 'vector', name: 'Expert line', x: 600, y: 100, w: 300, h: 200, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 3, color: '#17131F' }, params: { nodes: [{ x: 0, y: 0, ix: 0, iy: 0, ox: 0, oy: 0 }, { x: 0.5, y: 1, ix: -0.2, iy: 0, ox: 0.2, oy: 0 }, { x: 1, y: 0, ix: 0, iy: 0, ox: 0, oy: 0 }], open: true } },
  { type: 'shape', shape: 'vector', name: 'Expert ring', x: 100, y: 550, w: 300, h: 300, fill: { type: 'solid', color: '#E03131' }, params: { polys: [[0, 0, 1, 0, 1, 1, 0, 1], [0.25, 0.25, 0.25, 0.75, 0.75, 0.75, 0.75, 0.25]] } }
];

/* Opens a file the way the project picker does, and waits for the new design. */
async function openFile(page, f, type) {
  const before = await page.evaluate(() => window.LEStudio.S.project.id);
  await page.evaluate(async ([n, t, b64]) => {
    const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    await window.LEStudio.addFiles([new File([u], n, { type: t })]);
  }, [f.name, type, f.buf.toString('base64')]);
  await page.waitForFunction((id) => window.LEStudio.S.project && window.LEStudio.S.project.id !== id, before, { timeout: 15000 });
  await page.waitForTimeout(600);
}
async function everyRoute(page, h, want) {
  const lp = await h.capture(page, () => page.evaluate(() => { window.LEStudio.exportProject(); }));
  const ld = { name: 'design.ledesign.json', buf: Buffer.from(await page.evaluate(() => { window.LEStudio.syncProject(); return window.LE.design.stringify(window.LEStudio.S.project, { images: 'none' }).text; })) };
  const link = await page.evaluate(() => window.LE.design.toLink(window.LEStudio.S.project).then((r) => r.url));
  await openFile(page, lp, 'application/zip');
  sameVectors(h, want, await vectors(page), 'a .leproject file');
  await openFile(page, ld, 'application/json');
  sameVectors(h, want, await vectors(page), 'a .ledesign.json file');
  const before = await page.evaluate(() => window.LEStudio.S.project.id);
  await page.evaluate((u) => { window.LE.design.openSharedLink(window.LEStudio, u.slice(u.indexOf('#'))); }, link);
  await page.locator('.sxd-sheet [data-yes]').click();
  await page.waitForFunction((id) => window.LEStudio.S.project.id !== id, before, { timeout: 15000 });
  await page.waitForTimeout(600);
  sameVectors(h, want, await vectors(page), 'a template link');
}

/* One shape through the reader: its params, and what the reader said. */
const read = (page, params, shape) => page.evaluate(([p, s]) => {
  const r = window.LE.project.validate({ schema: window.LE.project.SCHEMA, v: 1, pages: [{ width: 100, height: 100, layers: [{ id: 'x', type: 'shape', shape: s || 'vector', w: 50, h: 50, params: p }] }] });
  return { ok: r.ok, errors: r.errors, params: r.ok ? r.project.pages[0].layers[0].params : null };
}, [params, shape || null]);
const NO_OUTLINE = /outline/i;

module.exports = {
  'a pen shape, an open line and a combined shape with a hole keep their outline in a .leproject, a .ledesign.json and a template link': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await everyRoute(page, h, await drawThree(page, h));
    h.assert.noErrors(page);
  },

  'Expert mode: pen points, an open line and a combined shape draw their own outline, not a rectangle': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await h.addLayers(page, EXPERT);
    const v = await vectors(page);
    h.assert(v['Expert pen'].ink > 0.4 && v['Expert pen'].ink < 0.8, 'a triangle with one bent side: ' + v['Expert pen'].ink);
    h.assert(v['Expert line'].ink > 0.005 && v['Expert line'].ink < 0.03, 'an open line has a stroke and no fill: ' + v['Expert line'].ink);
    h.assert(Math.abs(v['Expert ring'].ink - 0.75) < 0.01, 'the hole is a quarter of the box: ' + v['Expert ring'].ink);
    const top = await page.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.name === 'Expert line'); return window.LE.Scene.shapeSpec('vector').path(l.w, l.h, l.params); });
    h.assert(/^M0 0C/.test(top) && !/Z/.test(top), 'the open line does not close: ' + top);
    h.assert.noErrors(page);
  },

  'Expert mode shapes keep their outline in a .leproject, a .ledesign.json and a template link': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    await h.addLayers(page, EXPERT);
    await everyRoute(page, h, await vectors(page));
    h.assert.noErrors(page);
  },

  'a shape an agent recolours, and a page an agent replaces, keep their outline': async ({ browser, base, h }) => {
    const page = await h.newDesign(browser, base, 'desktop', 0);
    await h.need(page, ['agentui']);
    await page.waitForFunction(() => window.LEAgent && window.LEAgent._internal.A.ready);
    const p = page.evaluate(() => window.LEAgent.begin({ name: 'Test agent', task: 'Recolour' }));
    await page.click('.sxa-ask [data-yes]');
    h.assert((await p).ok, 'the agent may edit');
    await page.evaluate(() => window.LEAgent._person.setSpeed('instant'));
    const [id] = await h.addLayers(page, [{ type: 'shape', shape: 'vector', name: 'Poly', x: 100, y: 100, w: 300, h: 300, fill: { type: 'solid', color: '#E03131' }, params: { d: 'M0 300L150 0L300 300Z', vw: 300, vh: 300 } }].concat(EXPERT));
    const want = await vectors(page);
    await page.evaluate(() => window.LEAgent.state());   /* reads the design first, as an agent must */
    const r = await page.evaluate((i) => window.LEAgent.apply([{ op: 'update', id: i, set: { fill: '#00aa00' } }]), id);
    h.assert(r.ok, 'recoloured: ' + JSON.stringify(r.errors || r.message));
    h.assert.equal((await h.doc(page)).layers.find((l) => l.name === 'Poly').fill.color, '#00aa00', 'the new colour');
    sameVectors(h, want, await vectors(page), 'a recolour');
    const r2 = await page.evaluate(async () => { const s = await window.LEAgent.state(); s.design.pages[0].background = '#eeeeee'; return window.LEAgent.apply([{ op: 'replace', design: s.design }]); });
    h.assert(r2.ok, 'replaced: ' + JSON.stringify(r2.errors || r2.message));
    sameVectors(h, want, await vectors(page), 'a replaced page');
    h.assert.noErrors(page);
  },

  'the hand-over to another studio keeps an outline longer than 8,000 characters': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const r = await page.evaluate(async () => {
      if (!window.LE.handover) await new Promise((res) => { const s = document.createElement('script'); s.src = '/assets/js/le-handover.js'; s.onload = res; document.head.appendChild(s); });
      let d = 'M0 0'; for (let i = 0; i < 1500; i++) d += 'L' + i % 100 + ' ' + (i * 7) % 100; d += 'Z';
      const layers = [{ id: 'v', type: 'shape', shape: 'vector', fill: '#ff0000', x: 0, y: 0, w: 100, h: 100, params: { d, vw: 100, vh: 100 } },
        { id: 'o', type: 'shape', shape: 'vector', stroke: '#ff0000', x: 0, y: 0, w: 100, h: 100, params: { nodes: [{ x: 0, y: 0 }, { x: 1, y: 1 }], open: true } },
        { id: 'bad', type: 'shape', shape: 'vector', fill: '#ff0000', x: 0, y: 0, w: 100, h: 100, params: { d: 'M0 0"><script>alert(1)</script>', vw: 100, vh: 100 } }];
      const R = await window.LE.handover.verify({ type: 'le-handover', v: 1, nonce: 'x', from: { id: 'd-1', name: 'Card' }, design: { format: 'localeditor-design', version: 1, name: 'Card', pages: [{ id: 'p1', width: 600, height: 400, background: '#ffffff', layers }] }, assets: [] }, { origin: 'http://test' });
      const by = (i) => R.project.pages[0].layers.find((l) => l.id === i).params;
      return { ok: R.ok, errors: R.errors, len: d.length, kept: R.project && by('v').d === d, open: R.project && by('o'), bad: R.project && by('bad').d, removed: R.removed };
    });
    h.assert(r.ok && r.len > 8000, 'read: ' + JSON.stringify(r.errors));
    h.assert(r.kept, 'the whole outline came through (' + r.len + ' characters): ' + JSON.stringify(r.removed));
    h.assert(r.open.open === true && r.open.nodes.length === 2 && r.open.nodes[1].x === 1, 'an open Expert line came through: ' + JSON.stringify(r.open));
    h.assert(r.bad === undefined && r.removed.some((x) => /\/params\/d$/.test(x.path)), 'markup was removed: ' + JSON.stringify(r.removed));
    h.assert.noErrors(page);
  },

  'hostile file: an outline with anything but path letters and numbers, or too long, is refused with a message': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const bad = ['M0 0"/><script>alert(1)</script>', 'M0 0L9 9Z<img src=x onerror=alert(1)>', 'M0 0L9 9url(javascript:alert(1))', 'M0 0L9 9&#x3c;', 'M0 0L9 9;stroke:red', 'M0 0\u0000L9 9', 'M0 0 L9 9', 'alert', '9 9L1 1', '', 'M' + '0 '.repeat(300001), 7, true, ['M0 0L9 9'], { toString: 'M0 0' }, null];
    for (const d of bad) {
      const r = await read(page, { d, vw: 10, vh: 10 }), say = JSON.stringify(d === undefined ? 'undefined' : d).slice(0, 60);
      h.assert(r.ok && !('d' in r.params), 'refused: ' + say + ' -> ' + JSON.stringify(r.params).slice(0, 80));
      h.assert(r.errors.filter((e) => NO_OUTLINE.test(e)).length === 1, 'said once, in words: ' + say + ' ' + JSON.stringify(r.errors));
      h.assert(r.params.vw === 10 && r.params.vh === 10, 'the rest of the shape is read');
    }
    const ok = 'M' + '0 '.repeat(299999) + '0';
    const r = await read(page, { d: ok });
    h.assert(r.params.d === ok && !r.errors.length, 'the longest outline the studio writes (600,000 characters) is read');
    h.assert(!('d' in (await read(page, { d: 'M0 0L9 9Z' }, 'star')).params), 'an outline on another shape is not kept');
    const many = await page.evaluate(() => window.LE.project.validate({ schema: window.LE.project.SCHEMA, v: 1, pages: [{ width: 100, height: 100, layers: Array.from({ length: 40 }, () => ({ type: 'shape', shape: 'vector', params: { d: '<b>' } })) }] }).errors.length);
    h.assert.equal(many, 1, 'forty bad shapes are one message');
    h.assert.noErrors(page);
  },

  'a design file whose vector shape has lost its outline says which layer, once': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const w = await page.evaluate(() => window.LE.design.parse({ format: 'localeditor-design', version: 1, name: 'Damaged', pages: [{ width: 600, height: 400, layers: [
      { id: 'logo', name: 'Logo', type: 'shape', shape: 'vector', fill: '#ff0000', x: 0, y: 0, w: 100, h: 100, params: { vw: 100, vh: 100 } },
      { id: 'good', type: 'shape', shape: 'vector', fill: '#ff0000', x: 200, y: 0, w: 100, h: 100, params: { d: 'M0 0L9 9L0 9Z', vw: 9, vh: 9 } }] }] }).then((r) => r.warnings));
    h.assert.equal(w.length, 1, 'one warning: ' + JSON.stringify(w));
    h.assert(w[0].kind === 'unknown-shape' && w[0].layer === 'logo' && w[0].path === '/pages/0/layers/0' && /Logo.*no outline/.test(w[0].message), 'of a kind "justedit check" shows, naming the layer: ' + JSON.stringify(w));
    h.assert.noErrors(page);
  },

  'hostile file: pen points and combined outlines are read number by number and counted': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    let r = await read(page, { open: true, nodes: [{ x: 0, y: 1, ix: 0.5, evil: '<b>', toString: 'x' }, { x: '<img src=x>', y: 0 }, null, 'M0 0', [1, 2], { x: 1e12, y: -1e12, ox: 'alert(1)', oy: {} }, { y: 1 }, { x: 0.5, y: 0.5, ix: 1e999 }] });
    h.assert.equal(JSON.stringify(r.params.nodes), JSON.stringify([{ x: 0, y: 1, ix: 0.5 }, { x: 100000, y: -100000 }, { x: 0.5, y: 0.5 }]), 'only whole points, only numbers, inside the limits');
    h.assert.equal(r.params.open, true, 'open');
    /* the two big ones are made in the page: they are too large to hand over */
    const big = await page.evaluate(() => ['nodes', 'polys'].map((k) => {
      const p = k === 'nodes' ? { open: 'yes', nodes: Array.from({ length: 70000 }, (_, i) => ({ x: i / 70000, y: 0 })) } : { polys: Array.from({ length: 4000 }, () => Array.from({ length: 100 }, () => 0.5)) };
      const R = window.LE.project.validate({ schema: window.LE.project.SCHEMA, v: 1, pages: [{ width: 100, height: 100, layers: [{ type: 'shape', shape: 'vector', params: p }] }] }), q = R.project.pages[0].layers[0].params;
      return { points: k === 'nodes' ? q.nodes.length : q.polys.reduce((n, l) => n + l.length / 2, 0), open: q.open, errors: R.errors };
    }));
    r = big[0];
    h.assert(r.points > 1000 && r.points <= 50000, 'points are capped: ' + r.points);
    h.assert(r.open === undefined && r.errors.some((e) => /too many points/i.test(e)), 'open is true or nothing, and the cap is said: ' + JSON.stringify(r.errors));
    r = await read(page, { polys: [[0, 0, 1, 0, 1, 1], [0, 0, 1], [0, 0, 1, 0, '1', 1], 'x', null, { 0: 1 }, [[0, 0], [1, 1], [1, 0]], [0, 0, 1, 0, 1, 1, 9]] });
    h.assert.equal(JSON.stringify(r.params.polys), JSON.stringify([[0, 0, 1, 0, 1, 1], [0, 0, 1, 0, 1, 1]]), 'only loops of at least three number pairs');
    r = big[1];
    h.assert(r.points > 1000 && r.points <= 50000 && r.errors.some((e) => /too many points/i.test(e)), 'loops are capped together: ' + r.points);
    r = await read(page, { nodes: [[0, 0], [0, 0], [0, 0]] });
    h.assert(!('nodes' in r.params) && r.errors.some((e) => NO_OUTLINE.test(e)), 'points flattened by an older version say that the outline is gone: ' + JSON.stringify(r));
    r = await read(page, { nodes: [{ x: 0, y: 1 }], polys: [[0, 0, 1, 0, 1, 1]], open: true }, 'star');
    h.assert(!('open' in r.params) && Array.isArray(r.params.nodes[0]) && r.params.polys[0].length === 2, 'another shape reads its params as before: ' + JSON.stringify(r.params));
    h.assert.noErrors(page);
  },

  'hostile file: odd keys beside an outline are dropped; a design file with markup is refused, a project file opens without it': async ({ browser, base, h }) => {
    const page = await blank(browser, base, h);
    const r = await read(page, { d: 'M0 0L9 9L0 9Z', vw: 9, vh: 9, 'a b': 1, 'on-click': 1, href: 'javascript:alert(1)', style: 'fill:url(x)', html: '<b>', big: 1e12, flag: true, obj: { a: 1 }, long: 'a'.repeat(30) });
    h.assert.equal(JSON.stringify(r.params), JSON.stringify({ d: 'M0 0L9 9L0 9Z', vw: 9, vh: 9, big: 100000 }), 'only the outline and plain numbers');
    const proto = await page.evaluate(() => window.LE.project.validate('{"schema":"' + window.LE.project.SCHEMA + '","v":1,"pages":[{"width":9,"height":9,"layers":[{"type":"shape","shape":"vector","params":{"d":"M0 0L9 9Z","__proto__":{"x":1}}}]}]}'));
    h.assert(!proto.ok && /forbidden|not allowed/.test(proto.errors[0]), 'a __proto__ key refuses the file: ' + JSON.stringify(proto));
    await page.evaluate(() => { window.__hit = 0; window.alert = () => { window.__hit = 1; }; });
    const MARK = '"><img src=x onerror=alert(1)>';
    const layers = [{ id: 'a', type: 'shape', shape: 'vector', x: 100, y: 100, w: 200, h: 200, fill: '#ff0000', params: { d: 'M0 0L9 9' + MARK, vw: 9, vh: 9 } },
      { id: 'b', type: 'shape', shape: 'vector', x: 400, y: 100, w: 200, h: 200, fill: '#00ff00', params: { nodes: [{ x: MARK, y: 0 }, { x: 1, y: 1 }], open: MARK } },
      { id: 'c', type: 'shape', shape: 'vector', x: 700, y: 100, w: 200, h: 200, fill: '#0000ff', params: { d: 'M0 9L4.5 0L9 9Z', vw: 9, vh: 9 } }];
    const file = (o) => Buffer.from(JSON.stringify(Object.assign({ pages: [{ width: 1080, height: 1080, background: { type: 'color', color: '#ffffff' }, layers }] }, o)));
    /* a design file with markup in it is refused whole, and the open design is not touched */
    const mine = await page.evaluate(() => window.LEStudio.S.project.id);
    await page.evaluate((t) => { window.LEStudio.addFiles([new File([t], 'bad.ledesign.json', { type: 'application/json' })]); }, file({ format: 'localeditor-design', version: 1, name: 'Bad' }).toString());
    await page.waitForSelector('.sxd-errs li');
    h.assert(/params\/d/.test(await page.textContent('.sxd-errs')), 'the message names the outline');
    h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.id), mine, 'the open design is untouched');
    await page.click('.sxd-ask [data-ok]');
    /* a project file opens, without the bad outlines */
    const zip = await page.evaluate(async (t) => { const b = new TextEncoder().encode(t); return Array.from(new Uint8Array(await window.LE.zip([{ name: 'project.json', data: b }]).arrayBuffer())); }, file({ schema: await page.evaluate(() => window.LE.project.SCHEMA), v: 1, name: 'Bad' }).toString());
    await openFile(page, { name: 'bad.leproject', buf: Buffer.from(zip) }, 'application/zip');
    const got = await page.evaluate(() => ({ hit: window.__hit, p: window.LEStudio.scene.layers().map((l) => [l.id, Object.keys(l.params).sort().join()]), imgs: document.querySelectorAll('img[src="x"]').length }));
    h.assert(!got.hit && !got.imgs, 'nothing ran');
    h.assert.equal(JSON.stringify(got.p), JSON.stringify([['a', 'vh,vw'], ['b', ''], ['c', 'd,vh,vw']]), 'the bad outlines are gone and the good one is kept');
    h.assert.noErrors(page);
  }
};

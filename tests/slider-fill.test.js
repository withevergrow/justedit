'use strict';
/* Slider fill (app.js LE.rangeFill): the filled part of a slider's track ends under its knob for EVERY input[type=range],
   however it was made: on first draw, while it is dragged or moved with the keys, when code sets .value with no event (Reset,
   a preset, a style change), and when min or max change. Hand-made sliders (the Word art studio's, and others) used to stay
   filled to the stylesheet's 50% default. Covers every studio panel, the lab dialogs, PDF Studio and the gradient maker. */
const cases = {};

/* In the page: every range input's fill stop against its value. Returns the ones that are wrong. */
function audit() {
  const bad = [];
  let n = 0;
  document.querySelectorAll('input[type="range"]').forEach((r) => {
    n++;
    const lo = isFinite(parseFloat(r.min)) ? parseFloat(r.min) : 0, hi = isFinite(parseFloat(r.max)) ? parseFloat(r.max) : 100, v = parseFloat(r.value);
    const want = hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0;
    const where = (r.closest('[class]') || r).className + ' ' + (r.getAttribute('aria-label') || r.id || '');
    ['--t', '--p', '--v'].forEach((name) => {
      const m = /\+\s*([0-9.eE+-]+)\s*\*/.exec(r.style.getPropertyValue(name));
      if (!m) bad.push(where + ': ' + name + ' not painted (' + r.style.getPropertyValue(name) + ')');
      else if (Math.abs(parseFloat(m[1]) - want) > 0.002) bad.push(where + ': ' + name + ' at ' + m[1] + ', value at ' + want.toFixed(4));
    });
  });
  return { n, bad };
}
/* where the fill colour ends on screen, as a fraction of the knob's travel: read from the track's own pixels */
async function fillEdge(page, locator) {
  const box = await locator.boundingBox();
  const shot = await page.screenshot({ clip: { x: box.x, y: box.y + box.height / 2 - 1, width: box.width, height: 2 } });
  return page.evaluate(async ([b64, w]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = 1; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, 1).data, px = (i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    const a = px(3), far = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
    /* the last pixel that still has the colour of the track's start, past any knob in between */
    let last = 0;
    for (let i = 3; i < c.width - 2; i++) if (far(px(i), a) < 40) last = i;
    return last / c.width * w;
  }, [shot.toString('base64'), box.width]);
}
async function studio(browser, base, h, viewport, url) {
  const page = await h.open(browser, base, url || '/studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  return page;
}
/* every slider to both ends and the middle from code (no event), then one by the keyboard: the fill must follow each time */
async function exercise(page, h, what) {
  let r = await page.evaluate(audit);
  h.assert(!r.bad.length, what + ', as drawn: ' + r.bad.slice(0, 4).join(' | '));
  for (const f of [0, 1, 0.3]) {
    await page.evaluate((f) => { document.querySelectorAll('input[type="range"]').forEach((el) => { const lo = parseFloat(el.min) || 0, hi = isFinite(parseFloat(el.max)) ? parseFloat(el.max) : 100; el.value = lo + (hi - lo) * f; }); }, f);
    r = await page.evaluate(audit);
    h.assert(!r.bad.length, what + ', value set from code to ' + f + ': ' + r.bad.slice(0, 4).join(' | '));
  }
  return r.n;
}

cases['Word art studio: the fill follows the knob on first draw, by keyboard, by Reset and through a style change (the pixels too)'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop', '/studio/?tool=word-art-water');
  await page.waitForSelector('.sxwa-frame.is-on', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('.sxwa input[type="range"]').length >= 3);
  let r = await page.evaluate(audit);
  h.assert(r.n >= 3 && !r.bad.length, 'as drawn (' + r.n + ' sliders): ' + r.bad.slice(0, 4).join(' | '));
  const first = page.locator('.sxwa input[type="range"]').first();
  await first.scrollIntoViewIfNeeded();
  /* the pixels: at the far ends and in between, the colour ends under the knob */
  for (const key of ['End', 'Home', 'ArrowRight', 'ArrowRight', 'ArrowRight']) { await first.focus(); await page.keyboard.press(key); }
  await page.waitForTimeout(250);
  for (const f of [1, 0.1, 0.25, 0.8]) {
    await first.evaluate((el, f) => { const lo = parseFloat(el.min), hi = parseFloat(el.max); el.value = lo + (hi - lo) * f; el.dispatchEvent(new Event('input', { bubbles: true })); el.blur(); }, f);
    await page.waitForTimeout(200);
    const g = await first.evaluate((el) => { const lo = parseFloat(el.min), hi = parseFloat(el.max), b = el.getBoundingClientRect(); return { f: (parseFloat(el.value) - lo) / (hi - lo), w: b.width }; });
    const edge = await fillEdge(page, first), knob = 9 + g.f * (g.w - 18);
    h.assert(Math.abs(edge - knob) <= 14, 'at ' + f + ' the colour ends under the knob: colour to ' + edge.toFixed(1) + ' px, knob at ' + knob.toFixed(1) + ' px of ' + g.w);
  }
  r = await page.evaluate(audit);
  h.assert(!r.bad.length, 'after the keyboard and input events: ' + r.bad.slice(0, 4).join(' | '));
  /* Reset sets the values from code */
  await page.evaluate(() => { document.querySelectorAll('.sxwa .sx-lab-reset').forEach((b) => b.click()); });
  await page.waitForTimeout(300);
  r = await page.evaluate(audit);
  h.assert(!r.bad.length, 'after Reset: ' + r.bad.slice(0, 4).join(' | '));
  for (const id of ['brush', 'neon', 'block3d', 'foil', 'sticker', 'quote', 'shapefit', 'cutout']) {
    await page.evaluate((sid) => window.LEStudioPanels._wordartlab.live().setStyle(sid), id);
    await page.waitForFunction((sid) => window.LEStudioPanels._wordartlab.live().state().style === sid && !document.querySelector('.sxwa.is-loading'), id);
    await page.evaluate(() => { document.querySelectorAll('.sxwa details.sx-lab-sec').forEach((d) => { d.open = true; }); });
    await exercise(page, h, 'word art ' + id);
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['every studio panel: each slider is filled to its value, and follows a value set from code'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.settle(page);
  await page.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Hello', size: 80 }); });
  const ids = await page.evaluate(() => Object.keys(window.LEStudioPanels).filter((k) => k[0] !== '_' && window.LEStudioPanels[k] && typeof window.LEStudioPanels[k] === 'object' && (typeof window.LEStudioPanels[k].render === 'function' || typeof window.LEStudioPanels[k].build === 'function' || typeof window.LEStudioPanels[k].open === 'function')));
  h.assert(ids.length >= 8, 'the studio lists its panels: ' + ids.join(','));
  let total = 0;
  const seen = [];
  for (const sel of ['image', 'text']) {
    await page.evaluate((type) => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.type === type)[0]; if (l) c.scene.select([l.id]); }, sel);
    for (const id of ids) {
      const ok = await page.evaluate((i) => { try { window.LEStudio.openPanel(i, {}); return true; } catch (e) { return false; } }, id);
      if (!ok) continue;
      await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(200);
      await page.evaluate(() => { document.querySelectorAll('#sx-panel-body details').forEach((d) => { d.open = true; }); });
      const n = await page.evaluate(() => document.querySelectorAll('input[type="range"]').length);
      if (n) { const r = await page.evaluate(audit); h.assert(!r.bad.length, 'panel ' + id + ' (' + sel + ' selected): ' + r.bad.slice(0, 4).join(' | ')); total += n; seen.push(id + ':' + n); }
      await page.evaluate(() => { const m = document.querySelector('#sx-modal'); if (m && !m.hidden) window.LEStudio.closeModal(); });
    }
  }
  h.assert(total >= 20, 'sliders were found in the panels (' + total + '): ' + seen.join(' '));
  /* the panels that are mostly sliders: every one to both ends from code */
  await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.select([l.id]); });
  for (const id of ['adjust', 'effects']) {
    if (ids.indexOf(id) < 0) continue;
    await h.openPanel(page, id);
    const n = await page.evaluate(() => document.querySelectorAll('#sx-panel-body input[type="range"]').length);
    if (n) await exercise(page, h, 'panel ' + id);
  }
  /* a two-way slider (from the middle): the zero mark sits on the knob's travel as well */
  const bi = await page.evaluate(() => {
    const r = document.querySelector('.sx-slider.is-bi input[type="range"]');
    if (!r) return null;
    const z = /\+\s*([0-9.eE+-]+)\s*\*/.exec(r.style.getPropertyValue('--z'));
    return { z: z ? parseFloat(z[1]) : null, want: (0 - parseFloat(r.min)) / (parseFloat(r.max) - parseFloat(r.min)) };
  });
  if (bi) h.assert(bi.z != null && Math.abs(bi.z - bi.want) < 0.002, 'a two-way slider marks zero on the knob\'s travel: ' + JSON.stringify(bi));
  /* the Fonts panel asks for the list of downloaded CJK fonts, which a clean checkout does not have (fonts.test.js) */
  h.assert.noErrors(page, [/status of 404/]);
  await page.context().close();
};

cases['the lab dialogs (mockup, shape studio, pattern maker): every slider is filled to its value'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.settle(page);
  for (const cmd of ['mockupLab', 'shapeLab', 'patternMaker']) {
    await page.evaluate((c) => { window.LEStudio.cmd(c); }, cmd);
    await page.waitForSelector('.sx-modal-card.is-lab', { timeout: 30000 });
    await page.waitForFunction(() => document.querySelectorAll('.sx-modal-card.is-lab input[type="range"]').length > 0, null, { timeout: 30000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => { document.querySelectorAll('.sx-modal-card.is-lab details').forEach((d) => { d.open = true; }); });
    const n = await exercise(page, h, cmd);
    h.assert(n > 0, cmd + ' has sliders');
    await page.evaluate(() => window.LEStudio.closeModal());
    await page.waitForFunction(() => document.querySelector('#sx-modal').hidden);
  }
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phone and dark theme: the same sliders are filled to their value'] = async ({ browser, base, h }) => {
  const page = await h.openTheme(browser, base, '/studio/?tool=word-art-water', 'phone', 'dark');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await page.waitForSelector('.sxwa-frame.is-on', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('.sxwa input[type="range"]').length >= 3);
  await exercise(page, h, 'word art, phone, dark');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a right-to-left page fills from the right, and a slider added later or given a new range is painted at once'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/gradient-maker/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.rangeFill);
  let r = await page.evaluate(audit);
  h.assert(!r.bad.length, 'gradient maker: ' + r.bad.slice(0, 4).join(' | '));
  const out = await page.evaluate(async () => {
    const tick = () => new Promise((res) => setTimeout(res, 30));
    const box = document.createElement('div'); box.setAttribute('dir', 'rtl');
    box.innerHTML = '<input type="range" min="0" max="200" value="50">';
    document.body.appendChild(box);
    await tick();
    const el = box.firstChild, f = () => { const m = /\+\s*([0-9.eE+-]+)\s*\*/.exec(el.style.getPropertyValue('--t')); return m ? parseFloat(m[1]) : null; };
    const a = { f: f(), ta: el.style.getPropertyValue('--ta').trim() };
    el.max = '100';
    await tick();
    const b = f();
    el.setAttribute('min', '-100');
    await tick();
    const c = f();
    el.stepUp(10);
    const d = f();
    el.valueAsNumber = 100;
    const e = f();
    box.remove();
    return { a, b, c, d, e };
  });
  h.assert(out.a.f === 0.25 && out.a.ta === '270deg', 'added later, right to left: ' + JSON.stringify(out.a));
  h.assert.equal(out.b, 0.5, 'max changed');
  h.assert.equal(out.c, 0.75, 'min changed');
  h.assert.equal(out.d, 0.8, 'stepUp');
  h.assert.equal(out.e, 1, 'valueAsNumber');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['PDF Studio: its sliders are filled to their value'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.rangeFill);
  const r = await page.evaluate(() => {
    /* the same control the panels build (a zoom or opacity slider), made the way the page makes one */
    const wrap = document.createElement('div'); wrap.className = 'ps-panel'; wrap.innerHTML = '<div class="ps-slider"><input type="range" min="10" max="60" value="20"></div>';
    document.body.appendChild(wrap);
    const el = wrap.querySelector('input'); el.value = 35;
    const m = /\+\s*([0-9.eE+-]+)\s*\*/.exec(el.style.getPropertyValue('--p')), thumb = getComputedStyle(el).getPropertyValue('--thumb').trim();
    wrap.remove();
    return { f: m ? parseFloat(m[1]) : null, thumb };
  });
  h.assert.equal(r.f, 0.5, 'the --p stop follows a value set from code');
  h.assert.equal(r.thumb, '16px', 'measured along its own 16 px knob');
  const all = await page.evaluate(audit);
  h.assert(!all.bad.length, 'sliders on the page: ' + all.bad.slice(0, 4).join(' | '));
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;

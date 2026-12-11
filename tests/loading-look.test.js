'use strict';
/* The look of a wait (docs/FEEDBACK.md, "What a person sees"): on a slow device it must be plain, in one look, that
   something is happening, at the place the person is looking.
   - a tapped card shows a 28 px spinner ring on a disc, a sweep and a running bar; a button shows a spinner beside its
     label (or in its place when there is no room) and keeps its size; real progress is a percentage in the button;
   - measured in pixels: the pressed card or button has visibly changed 200 ms after the tap, on dark, light, photo and
     coloured cards, keeps moving until the work is done, and is back as it was afterwards;
   - nothing is shown for work that ends within 120 ms; once shown it stays at least 300 ms;
   - in the studio the words are a pill at the foot of the canvas with the share done, and a sweep lies on the page;
   - real moments (an element tile, an AI row, a stock photo, a filter) on a slowed device and link pass the same measure;
   - the studio shows its shape before any script has arrived; reduced motion pulses instead of turning. */
const cases = {};
const ready = (page) => page.waitForFunction(() => window.LE && LE.fb && document.querySelector('link[data-le-feedback]') && document.querySelector('link[data-le-feedback]').sheet, null, { timeout: 20000 });

/* How many pixels differ between two PNG shots (a sum of channel differences over 24 counts). */
async function diff(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data;
    x.clearRect(0, 0, c.width, c.height); x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
    return n;
  }, [a.toString('base64'), b.toString('base64')]);
}
const clipOf = (b) => ({ x: Math.max(0, Math.floor(b.x)), y: Math.max(0, Math.floor(b.y)), width: Math.max(1, Math.floor(b.width)), height: Math.max(1, Math.floor(b.height)) });
const shot = (page, clip) => page.screenshot({ clip, animations: 'allow' });

async function bench(browser, base, h, vp, opts) {
  const page = await h.open(browser, base, '/image-compressor/', vp || 'phone', opts);
  await ready(page);
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'fbx';
    box.style.cssText = 'position:fixed;inset:0;z-index:99;background:var(--bg,#fff);padding:12px;display:flex;flex-wrap:wrap;gap:10px;align-content:flex-start;align-items:flex-start';
    const cards = [['dark', '#111', '#fff'], ['light', '#fff', '#111'], ['photo', 'url(/assets/photos/collage/arch-01.jpg) center/cover', '#fff'], ['gold', '#E8B93C', '#111'], ['blue', '#0369DA', '#fff']];
    box.innerHTML = cards.map((c) => '<button type="button" id="c-' + c[0] + '" style="width:110px;height:120px;border:0;border-radius:14px;background:' + c[1] + ';color:' + c[2] + '">Card</button>').join('') +
      '<button type="button" id="c-row" style="width:340px;height:64px;border:0;border-radius:14px;background:var(--surface,#fff);color:inherit;text-align:left;padding:0 16px">Remove background</button>' +
      '<button type="button" class="btn btn-primary" id="b-primary">Download</button><button type="button" class="btn btn-secondary" id="b-second">Add photos</button><button type="button" class="btn btn-ghost" id="b-ghost">Reset</button>' +
      '<button type="button" class="btn btn-primary" id="b-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/></svg> Save</button>';
    document.body.appendChild(box);
    window.__ms = 1500;
    box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) LE.fb.busy(b, new Promise((r) => setTimeout(r, window.__ms))); });
  });
  await page.waitForTimeout(300);
  return page;
}

cases['a waiting card shows a 28 px ring on a disc, a sweep and a bar; a button a spinner beside its label; no size changes; progress is a percentage'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await bench(browser, base, h, vp);
    const read = (id) => page.evaluate((id) => {
      const el = document.getElementById(id), o = [...document.querySelectorAll('.le-fb:not(.is-out)')].filter((x) => { const a = x.getBoundingClientRect(), b = el.getBoundingClientRect(); return Math.abs(a.left - b.left) < 6 && Math.abs(a.top - b.top) < 6 && Math.abs(a.width - b.width) < 12; })[0];
      if (!o) return null;
      const s = o.querySelector('s'), sr = s.getBoundingClientRect(), ring = getComputedStyle(s, '::after'), er = el.getBoundingClientRect();
      const rg = document.createRange(), tn = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim())[0]; rg.selectNode(tn); const tr = rg.getBoundingClientRect(), svg = el.querySelector('svg'), ir = svg && svg.getBoundingClientRect();
      return { cls: o.className, op: +getComputedStyle(o).opacity, disc: Math.round(sr.width), ring: Math.round(sr.width - 2 * parseFloat(ring.top)), spin: ring.animationName, sweep: o.querySelector('u') ? getComputedStyle(o.querySelector('u')).animationName : getComputedStyle(o, '::after').animationName, bar: getComputedStyle(o.querySelector('i')).animationName,
        inside: sr.left >= er.left - 1 && sr.right <= er.right + 1 && sr.top >= er.top - 1 && sr.bottom <= er.bottom + 1, overText: sr.right > tr.left + 1 && sr.left < tr.right - 1, onIcon: !!ir && Math.abs(sr.left + sr.width / 2 - ir.left - ir.width / 2) < 2, mid: Math.abs(sr.left + sr.width / 2 - er.left - er.width / 2) < 2, w: el.offsetWidth, hgt: el.offsetHeight, text: el.textContent.trim() };
    }, id);
    for (const id of ['c-dark', 'c-photo', 'c-row', 'b-primary', 'b-second', 'b-icon']) {
      const size = await page.evaluate((id) => { const e = document.getElementById(id); return [e.offsetWidth, e.offsetHeight]; }, id);
      await page.locator('#' + id).click();
      await page.waitForTimeout(330);
      const o = await read(id);
      h.assert(o && o.op > 0.9 && o.spin === 'le-fb-spin' && o.inside, vp + ' ' + id + ': a turning spinner inside the control: ' + JSON.stringify(o));
      h.assert(o.w === size[0] && o.hgt === size[1], vp + ' ' + id + ': the size is steady');
      if (/^c-/.test(id)) {
        const small = id === 'c-row';   /* a row is 64 px high: its ring is the smaller one, 22 px */
        h.assert(/is-card/.test(o.cls) && o.ring >= (small ? 20 : 26) && o.ring <= 30 && o.disc >= (small ? 32 : 40) && /^le-(fb-sweep|wave-a)$/.test(o.sweep) && o.bar === 'le-fb-run', vp + ' ' + id + ': a ring on a disc, a sweep and a running bar: ' + JSON.stringify(o));
        h.assert(id === 'c-row' ? !o.mid : o.mid, vp + ' ' + id + ': the ring is ' + (id === 'c-row' ? 'at the end of a row' : 'in the middle of a card'));
      } else if (id === 'b-icon') h.assert(o.onIcon && !o.overText, vp + ' b-icon: the spinner is over the icon, clear of the label: ' + JSON.stringify(o));
      else h.assert(!o.overText || /is-mid/.test(o.cls), vp + ' ' + id + ': the spinner is beside the label, or takes its place: ' + JSON.stringify(o));
    }
    /* real progress: the label becomes the share done and comes back */
    await page.evaluate(() => { window.__ms = 1200; });
    await page.waitForFunction(() => !LE.fb.pending().length);
    await page.locator('#b-ghost').click();
    await page.waitForTimeout(250);
    const w0 = await page.evaluate(() => { const b = document.getElementById('b-ghost'), w = b.offsetWidth; LE.fb.progress(b, 0.4); return w; });
    const mid = await page.evaluate(() => { const b = document.getElementById('b-ghost'); return { t: b.textContent.trim(), w: b.offsetWidth }; });
    h.assert(mid.t === '40%' && mid.w === w0, vp + ': the button says 40% at the same width: ' + JSON.stringify(mid));
    await page.waitForFunction(() => !LE.fb.pending().length && document.getElementById('b-ghost').textContent.trim() === 'Reset', null, { timeout: 5000 });
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['in pixels: every card and button has visibly changed 200 ms after the tap, keeps moving, and is back as it was when the work is done'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await bench(browser, base, h, 'phone', { colorScheme: theme });
    for (const [id, min] of [['c-dark', 500], ['c-light', 500], ['c-photo', 500], ['c-gold', 500], ['c-blue', 500], ['c-row', 400], ['b-primary', 80], ['b-second', 80], ['b-ghost', 60], ['b-icon', 80]]) {
      const loc = page.locator('#' + id), clip = clipOf(await loc.boundingBox());
      await page.mouse.move(2, 800);
      const a = await shot(page, clip);
      /* 200 ms counted on the page's own clock from the moment the finger went down (the tap call itself can take a
         while on a busy machine, and counting from before it made this case unsteady) */
      await page.evaluate(() => { window.__down = 0; window.addEventListener('pointerdown', () => { window.__down = performance.now(); }, { capture: true, once: true }); });
      await loc.tap();
      await page.waitForFunction(() => window.__down && performance.now() - window.__down >= 200, null, { polling: 'raf', timeout: 5000 });
      const b = await shot(page, clip);
      await page.waitForTimeout(140);
      const c = await shot(page, clip);
      const seen = await diff(page, a, b), moving = await diff(page, b, c);
      h.assert(seen >= min, theme + ' ' + id + ': only ' + seen + ' pixels had changed 200 ms after the tap (at least ' + min + ')');
      h.assert(moving >= 12, theme + ' ' + id + ': the wait does not move (' + moving + ' pixels between two looks)');
      await page.waitForFunction(() => !LE.fb.pending().length && !document.querySelector('.le-fb'), null, { timeout: 6000 });
      await page.waitForTimeout(160);
      const z = await diff(page, a, await shot(page, clip));
      h.assert(z < 12, theme + ' ' + id + ': the control is not back as it was (' + z + ' pixels)');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['nothing is shown for work that ends within 120 ms; once shown it stays at least 300 ms; a tick closes a wait that put something on the canvas'] = async ({ browser, base, h }) => {
  const page = await bench(browser, base, h, 'desktop');
  await page.evaluate(() => {
    window.__seen = 0;
    const tick = () => { [...document.querySelectorAll('.le-fb')].forEach((o) => { if (+getComputedStyle(o).opacity > 0.05) window.__seen++; }); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.__ms = 90;
  });
  await page.locator('#b-primary').click();
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => window.__seen), 0, 'work of 90 ms shows no wait at all');
  await page.evaluate(() => { window.__ms = 190; window.__t = []; const b = document.getElementById('c-dark'); b.addEventListener('pointerup', () => { const t0 = performance.now(), look = () => { const o = [...document.querySelectorAll('.le-fb')].some((x) => +getComputedStyle(x).opacity > 0.5); window.__t.push([Math.round(performance.now() - t0), o ? 1 : 0]); if (performance.now() - t0 < 900) requestAnimationFrame(look); }; look(); }); });
  await page.locator('#c-dark').click();
  await page.waitForTimeout(1100);
  const t = await page.evaluate(() => window.__t), on = t.filter((x) => x[1]);
  h.assert(on.length > 3, 'work of 190 ms is shown: ' + JSON.stringify(t.slice(0, 12)));
  const span = on[on.length - 1][0] - on[0][0];
  h.assert(span >= 280 && span < 650, 'once shown, the wait stays about 300 ms (it was ' + span + ' ms)');
  h.assert(await page.evaluate(() => !LE.fb.pending().length && !document.getElementById('c-dark').hasAttribute('aria-busy')), 'the control itself is free as soon as the work ends');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: the words are a pill at the foot of the canvas with the share done, a sweep lies on the page, a tick ends it, phone and desktop'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await h.studioWithSample(browser, base, vp);
    await ready(page);
    await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); c.scene.select([]); });
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'fbt'; b.className = 'btn btn-ghost'; b.textContent = 'Clean up';
      document.getElementById('sx-tool').appendChild(b);
      b.addEventListener('click', () => { LE.fb.busy(b, new Promise((r) => { window.__done = r; }), { label: 'Removing background' }); });
    });
    await page.locator('#fbt').click({ force: true });
    await page.waitForSelector('.le-fb-note.is-pill', { timeout: 4000 });
    await page.evaluate(() => LE.fb.progress(document.getElementById('fbt'), 0.45));
    const st = await page.evaluate(() => {
      const n = document.querySelector('.le-fb-note.is-pill'), r = n.getBoundingClientRect(), s = document.getElementById('sx-stage').getBoundingClientRect(), sw = document.querySelector('.le-fb.is-sweep'), pg = window.LEStudio.scene.pageRect(), q = sw && sw.getBoundingClientRect();
      const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { text: n.textContent, spin: getComputedStyle(n.querySelector('s'), '::after').animationName, inStage: r.left >= s.left && r.right <= s.right && r.bottom <= s.bottom + 1 && r.top > s.top + s.height / 2, mid: Math.abs(r.left + r.width / 2 - s.left - s.width / 2) < 3, pe: getComputedStyle(n).pointerEvents,
        through: !!under && !under.closest('.le-fb-note'), sweep: !!q && Math.abs(q.left - pg.left) < 3 && Math.abs(q.width - pg.width) < 3 && getComputedStyle(sw, '::after').animationName === 'le-fb-sweep', sweepPe: sw ? getComputedStyle(sw).pointerEvents : '' };
    });
    h.assert(/^Removing background… 45%$/.test(st.text) && st.spin === 'le-fb-spin', vp + ': the pill says what and how far, with the spinner: ' + JSON.stringify(st));
    h.assert(st.inStage && st.mid, vp + ': the pill is at the foot of the canvas, in the middle: ' + JSON.stringify(st));
    h.assert(st.pe === 'none' && st.through, vp + ': the pill takes no touches');
    h.assert(st.sweep && st.sweepPe === 'none', vp + ': a sweep lies on the page and takes no touches: ' + JSON.stringify(st));
    await page.evaluate(() => { window.LEStudio.addText ? window.LEStudio.scene.add({ type: 'text', text: 'Done', x: 40, y: 40, size: 48 }) : 0; window.__done(); });
    await page.waitForFunction(() => !document.querySelector('.le-fb-note:not(.is-sr)') && !document.querySelector('.le-fb.is-sweep:not(.is-out)') && !LE.fb.pending().length, null, { timeout: 5000 });
    h.assert(await page.evaluate(() => !document.querySelector('.le-fb-at')), vp + ': nothing is left on the canvas');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* Real moments, slowed 4x with every request held 1.2 s: the pressed thing must pass the same measure. */
cases['real moments on a slow device: an element tile, an AI row, a stock photo, a text layout and the Download button change at once and keep moving'] = async ({ browser, base, h }) => {
  const list = [['elements', '#sx-panel .sx-tile.el-item', 300], ['ai', '#sx-panel .ai-go', 400], ['uploads', '#sx-panel .ph-cell', 400], ['text', '#sx-panel .tl-card', 400], ['', '#sx-head [data-cmd=export]', 60]];
  const page = await h.studioWithSample(browser, base, 'phone');
  await ready(page);
  const cdp = await page.context().newCDPSession(page);
  let hold = false;
  await page.route('**/*', async (r) => { if (hold) await new Promise((res) => setTimeout(res, 1200)); r.fallback().catch(() => {}); });
  const seenAll = [];
  for (const [panel, sel, min] of list) {
    await page.evaluate(() => { const c = window.LEStudio, t = c.scene.layers().filter((l) => l.type === 'image')[0]; if (t) c.scene.select([t.id]); });
    if (panel) await h.openPanel(page, panel); else await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); });
    await page.waitForTimeout(900);
    const loc = page.locator(sel).filter({ visible: true }).first();
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(300);
    const clip = clipOf(await loc.boundingBox());
    const a = await shot(page, clip);
    hold = true;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const pt = { x: clip.x + Math.min(clip.width / 2, 300), y: clip.y + clip.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
    await page.waitForTimeout(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(200);
    const b = await shot(page, clip);
    const busy = await page.evaluate(() => LE.fb.pending().length);
    await page.waitForTimeout(120);
    const c = await shot(page, clip);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const seen = await diff(page, a, b), moving = await diff(page, b, c);
    seenAll.push(sel + ' ' + seen + '/' + moving + (busy ? ' busy' : ''));
    h.assert(seen >= min, sel + ': only ' + seen + ' pixels of the pressed control (or what replaced it) had changed about 200 ms after the tap');
    if (busy) h.assert(moving >= 12, sel + ': it says it is working but nothing moves (' + moving + ' pixels)');
    hold = false;
    await page.waitForFunction(() => !LE.fb.pending().length, null, { timeout: 30000 });
    h.assert.equal(await page.evaluate(() => LE.fb.stats.dog), 0, sel + ': the wait ended by itself');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { const c = window.LEStudio; if (c.closeModal) try { c.closeModal(); } catch (e) {} });
    await page.waitForTimeout(400);
  }
  await page.context().close();
};

cases['the studio shows its shape before any script has arrived, and the shape goes when the studio is there; reduced motion pulses'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const ctx = await browser.newContext({ viewport: h.VIEWPORTS[vp], isMobile: h.VIEWPORTS[vp].isMobile, hasTouch: h.VIEWPORTS[vp].hasTouch, serviceWorkers: 'block' });
    await ctx.route(/\.js(\?|$)/, (r) => r.abort());
    const page = await ctx.newPage();
    await page.goto(base + '/studio/', { waitUntil: 'load' }).catch(() => {});
    const st = await page.evaluate(() => {
      const b = document.getElementById('sx-boot'), r = b.getBoundingClientRect(), say = b.querySelector('.sx-boot-say'), sr = say.getBoundingClientRect(), shape = [...b.querySelectorAll('.skel')].filter((x) => x.getClientRects().length)[0];
      const top = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
      return { w: r.width, hgt: r.height, say: say.textContent, sayIn: sr.width > 60 && sr.bottom <= innerHeight && (top === say || say.contains(top) || getComputedStyle(b).pointerEvents === 'none'), spin: getComputedStyle(say.querySelector('.le-orb svg')).animationName, dots: say.querySelectorAll('.le-orb circle').length, shape: shape ? Math.round(shape.getBoundingClientRect().height) : 0, sweep: shape ? getComputedStyle(shape, '::after').animationName : '', head: getComputedStyle(document.getElementById('sx-head'), '::before').content !== 'none' };
    });
    h.assert(st.w > 300 && st.hgt > 300 && st.shape > 80 && st.sweep === 'le-skel-sweep', vp + ': the page shape is there and sweeps before any script: ' + JSON.stringify(st));
    h.assert(st.say === 'Opening the studio…' && st.sayIn && st.spin === 'le-orb-turn' && st.dots === 26 && st.head, vp + ': it says what is happening, with the thinking orb turning, and the top bar has its shape: ' + JSON.stringify(st));
    await ctx.close();
    const page2 = await h.open(browser, base, '/studio/', vp);
    await page2.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    h.assert(await page2.evaluate(() => !document.getElementById('sx-boot').getClientRects().length), vp + ': the shape is gone once the studio is there');
    await page2.context().close();
  }
  const page = await bench(browser, base, h, 'phone', { reducedMotion: 'reduce' });
  await page.locator('#c-photo').click();
  await page.waitForTimeout(300);
  const rm = await page.evaluate(() => { const o = document.querySelector('.le-fb.is-card'); return { spin: getComputedStyle(o.querySelector('s'), '::after').animationName, sweep: getComputedStyle(o, '::after').display }; });
  h.assert(rm.spin === 'le-fb-pulse' && rm.sweep === 'none', 'reduced motion: the ring pulses and nothing sweeps: ' + JSON.stringify(rm));
  await page.context().close();
};

/* The thinking orb and the wave (assets/js/le-orb.js, assets/css/le-orb.css): asked for the first time something thinks. */
cases['the thinking orb: not loaded until something thinks, a globe of fine dots that turns and breathes by transform and opacity alone, a tick at the end, small files'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path'), zlib = require('zlib'), ROOT = path.resolve(__dirname, '..');
  const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length;
  h.assert(gz('assets/js/le-orb.js') + gz('assets/css/le-orb.css') <= 4.3 * 1024, 'the orb and the wave together are ' + (gz('assets/js/le-orb.js') + gz('assets/css/le-orb.css')) + ' bytes gzip (budget 4.3 KB for both files)');
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/le-orb.js'), 'utf8') + fs.readFileSync(path.join(ROOT, 'assets/css/le-orb.css'), 'utf8');
  h.assert(!/requestAnimationFrame\(function \w* ?\(\) \{[^}]*requestAnimationFrame|getImageData|getContext|backdrop-filter|filter: blur/.test(src), 'no frame loop, no canvas, no blur and no backdrop filter');
  const page = await bench(browser, base, h, 'phone');
  h.assert(await page.evaluate(() => !window.LE.orb && !document.querySelector('script[src*="le-orb"]')), 'the orb is not loaded before anything thinks');
  await page.evaluate(() => { document.getElementById('c-row').setAttribute('data-fb-think', ''); window.__ms = 2500; });
  await page.locator('#c-row').click();
  await page.waitForFunction(() => window.LE.orb && document.querySelector('.le-fb s.is-orb .le-orb circle') && document.querySelector('.le-fb-note s.is-orb .le-orb circle'), null, { timeout: 8000 });
  const st = await page.evaluate(() => {
    const o = document.querySelector('.le-fb s.is-orb .le-orb'), turn = getComputedStyle(o.firstChild), cs = getComputedStyle(o), r = o.getBoundingClientRect(), host = o.parentNode.getBoundingClientRect();
    return { dots: o.querySelectorAll('circle').length, layers: o.children.length, turn: turn.animationName, breathe: cs.animationName, w: Math.round(r.width / (new DOMMatrix(cs.transform).a || 1)), mid: Math.abs(r.left + r.width / 2 - host.left - host.width / 2) < 2, ring: getComputedStyle(o.parentNode, '::after').display, pill: !!document.querySelector('.le-fb-note s.is-orb .le-orb') };
  });
  h.assert((st.dots === 26 || st.dots === 48) && st.layers === 2 && st.turn === 'le-orb-turn' && st.breathe === 'le-orb-breathe' && st.mid && st.ring === 'none' && st.pill, 'an AI wait carries the orb on the control and in the pill, in place of the ring: ' + JSON.stringify(st));
  const kf = await page.evaluate(() => { const out = []; [...document.styleSheets].forEach((s) => { if (!/le-orb/.test(s.href || '')) return; [...s.cssRules].forEach((r) => { if (r.type === 7) [...r.cssRules].forEach((k) => { for (let i = 0; i < k.style.length; i++) out.push(k.style[i]); }); }); }); return [...new Set(out)]; });
  h.assert(kf.length && kf.every((p) => p === 'transform' || p === 'opacity'), 'only transform and opacity are animated: ' + kf.join(', '));
  await page.evaluate(() => { const o = LE.orb(null, 'searching', 40); o.id = 'ox'; document.getElementById('fbx').appendChild(o); LE.orb.done(o); });
  await page.waitForTimeout(400);
  const dn = await page.evaluate(() => { const o = document.getElementById('ox'); return { tick: getComputedStyle(o, '::after').content !== 'none', gone: +getComputedStyle(o.firstChild).opacity < 0.1, scan: o.querySelectorAll(':scope > span > svg').length, size: o.offsetWidth }; });
  h.assert(dn.tick && dn.gone && dn.size === 40 && dn.scan === 1, 'done: the ball draws in and a tick takes its place: ' + JSON.stringify(dn));
  /* any picture can wear the wave: LE.fb.wave */
  await page.evaluate(() => { window.__hw = LE.fb.wave(document.getElementById('c-photo'), { small: true, text: 'Enhancing' }); window.__hw.setProgress(0.3); });
  await page.waitForSelector('#c-photo > .le-wave.is-own.is-fine.is-on', { timeout: 4000 });
  const wv = await page.evaluate(() => { const c = document.getElementById('c-photo'), w = c.querySelector('.le-wave'), a = c.getBoundingClientRect(), b = w.getBoundingClientRect(); return { fit: Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, text: c.querySelector('.le-wave-pill').textContent, pe: getComputedStyle(w).pointerEvents }; });
  h.assert(wv.fit && wv.text === 'Enhancing… 30%' && wv.pe === 'none', 'LE.fb.wave covers a picture, says how far, takes no touches: ' + JSON.stringify(wv));
  await page.evaluate(() => window.__hw.stop());
  await page.waitForFunction(() => !document.querySelector('#c-photo .le-wave, #c-photo .le-wave-pill'), null, { timeout: 2000 });
  h.assert.noErrors(page);
  await page.context().close();
  const rm = await bench(browser, base, h, 'phone', { reducedMotion: 'reduce' });
  const still = await rm.evaluate(() => new Promise((res) => LE.fb.kit(() => { const o = LE.orb(null, '', 28); document.getElementById('fbx').appendChild(o); requestAnimationFrame(() => res({ turn: getComputedStyle(o.firstChild).animationName, pulse: getComputedStyle(o).animationName })); })));
  h.assert(still.turn === 'none' && still.pulse === 'le-orb-pulse', 'reduced motion: it holds still and pulses gently: ' + JSON.stringify(still));
  await rm.context().close();
};

cases['the wave: one overlay exactly over the layer being worked on (its size, turn and corners), no touches, a pill with the share done, a last pass when done'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await h.studioWithSample(browser, base, vp);
    await ready(page);
    const id = await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); const l = c.scene.layers().filter((x) => x.type === 'image')[0]; return l.id; });
    await page.evaluate((id) => { const s = window.LEStudio.scene; if (s.update) s.update(id, { rotation: 12, radius: 20 }); else if (s.patch) s.patch(id, { rotation: 12, radius: 20 }); s.select([]); }, id);
    await page.waitForTimeout(400);
    await page.evaluate((id) => { window.__w = LE.aiWorkingLayer(window.LEStudio, id, { text: 'Removing background' }); window.__w.setProgress(0.45); }, id);
    await page.waitForSelector('.le-wave.is-own.is-on', { timeout: 8000 });
    await page.waitForTimeout(350);
    const st = await page.evaluate((id) => {
      const c = window.LEStudio, l = c.scene.layer(id), z = c.scene.zoom(), wv = document.querySelector('.le-wave.is-own'), r = c.scene.screenRect(id), q = wv.getBoundingClientRect(), pill = document.querySelector('.le-wave-pill'), pr = pill.getBoundingClientRect(), cs = getComputedStyle(wv);
      const m = new DOMMatrix(cs.transform), under = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { rot: Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI), want: Math.round(l.rotation || 0), w: Math.abs(wv.offsetWidth - l.w * z) < 2, hgt: Math.abs(wv.offsetHeight - l.h * z) < 2, over: Math.abs(q.left - r.left) < 3 && Math.abs(q.top - r.top) < 3 && Math.abs(q.width - r.width) < 4, radius: parseFloat(cs.borderRadius), wantR: (l.radius || 0) * z,
        pe: cs.pointerEvents, through: !!under && !under.closest('.le-wave, .le-wave-pill'), band: getComputedStyle(wv.firstChild).animationName, dots: getComputedStyle(wv.firstChild.firstChild).animationName, canvas: !!wv.querySelector('canvas'), text: pill.textContent, mid: Math.abs(pr.left + pr.width / 2 - r.left - r.width / 2) < 3, orb: !!pill.querySelector('.le-orb circle'), old: !!document.querySelector('.le-shim') };
    }, id);
    h.assert(st.over && st.w && st.hgt && st.rot === st.want && Math.abs(st.radius - st.wantR) < 1.5, vp + ': the wave has the layer\'s place, size, turn and corners: ' + JSON.stringify(st));
    h.assert(st.pe === 'none' && st.through && !st.canvas && !st.old, vp + ': it takes no touches, draws on no canvas, and the older overlay is not used: ' + JSON.stringify(st));
    h.assert(st.band === 'le-wave-a' && st.dots === 'le-wave-b', vp + ': the band glides and the dots stand still under it: ' + JSON.stringify(st));
    h.assert(st.text === 'Removing background… 45%' && st.mid && st.orb, vp + ': the pill says what and how far, with the orb: ' + JSON.stringify(st));
    /* it follows the canvas when the view changes */
    await page.evaluate(() => { const s = window.LEStudio.scene; if (s.zoomTo) s.zoomTo(s.zoom() * 0.8); else if (s.setZoom) s.setZoom(s.zoom() * 0.8); window.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    const follow = await page.evaluate((id) => { const r = window.LEStudio.scene.screenRect(id), q = document.querySelector('.le-wave.is-own').getBoundingClientRect(); return Math.abs(q.left - r.left) < 3 && Math.abs(q.width - r.width) < 4; }, id);
    h.assert(follow, vp + ': the wave follows the layer when the view changes');
    await page.evaluate(() => window.__w.done());
    await page.waitForTimeout(150);
    h.assert(await page.evaluate(() => { const w = document.querySelector('.le-wave.is-own'); return !!w && w.classList.contains('is-done') && getComputedStyle(w.firstChild).animationIterationCount === '1'; }), vp + ': done plays one last pass');
    await page.waitForFunction(() => !document.querySelector('.le-wave, .le-wave-pill'), null, { timeout: 3000 });
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* Placement: an overlay is never drawn away from its target. Each frame, after every animation-frame callback has run,
   the overlay's box is compared with its target's; the worst distance over the whole move must stay within 2 px. */
const worst = (page, frames, sel) => page.evaluate(({ frames, sel }) => new Promise((res) => {
  let max = 0, n = 0;
  const step = () => requestAnimationFrame(() => setTimeout(() => {
    const m = window.__measure(sel);
    if (m != null) max = Math.max(max, m);
    if (++n < frames) step(); else res(Math.round(max * 10) / 10);
  }, 0));
  step();
}), { frames, sel });

cases['placement: the wave stays within 2 px of its layer through a zoom, a turn and a moving sheet; a card\'s overlay follows a card that moves'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await h.studioWithSample(browser, base, vp);
    await ready(page);
    const id = await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); const l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.select([]); return l.id; });
    await page.waitForTimeout(400);
    await page.evaluate(FIT_PROBE);
    await page.evaluate((id) => {
      window.__w = LE.aiWorkingLayer(window.LEStudio, id, { text: 'Working on this device' });
      /* centre and size of the wave against the layer's own centre and size on screen: as the canvas shows it (while a
         sheet moves, the canvas shows the view it is moving from, under a transform; screenRect is the view it ends on) */
      window.__measure = () => {
        const c = window.LEStudio, wv = document.querySelector('.le-wave.is-own'); if (!wv) return null;
        const t = window.__truth(id), r = { left: t.left, top: t.top, width: t.right - t.left, height: t.bottom - t.top }, q = wv.getBoundingClientRect(), l = c.scene.layer(id), k = new DOMMatrix(getComputedStyle(c.scene._overlay).transform).a, z = (c.scene._held && c.scene._held.from ? c.scene._held.from.zoom : c.scene.zoom()) * k;
        const rot = Math.round(Math.atan2(new DOMMatrix(getComputedStyle(wv).transform).b, new DOMMatrix(getComputedStyle(wv).transform).a) * 180 / Math.PI);
        return Math.max(Math.abs(q.left + q.width / 2 - r.left - r.width / 2), Math.abs(q.top + q.height / 2 - r.top - r.height / 2), Math.abs(wv.offsetWidth * k - l.w * z), Math.abs(wv.offsetHeight * k - l.h * z), Math.abs(rot - Math.round(l.rotation || 0)) > 1 ? 99 : 0);
      };
    }, id);
    await page.waitForSelector('.le-wave.is-own.is-on', { timeout: 8000 });
    await page.waitForTimeout(700);
    h.assert((await worst(page, 3)) <= 2, vp + ': the wave starts on its layer');
    /* zoom (the pinch and the zoom buttons end here) */
    let m = worst(page, 30);
    await page.evaluate(() => { const s = window.LEStudio.scene; s.zoomTo(s.zoom() * 0.72); });
    h.assert((m = await m) <= 2, vp + ': zoom: the wave was up to ' + m + ' px off its layer');
    /* a turn and a move of the layer itself */
    m = worst(page, 30);
    await page.evaluate((id) => { const s = window.LEStudio.scene, l = s.layer(id); s.update(id, { rotation: 24, x: l.x + 30, y: l.y + 12 }); }, id);
    h.assert((m = await m) <= 2, vp + ': turn and move: the wave was up to ' + m + ' px off its layer');
    /* a sheet or a panel that opens moves the canvas */
    m = worst(page, 60);
    await h.openPanel(page, 'text');
    h.assert((m = await m) <= 2, vp + ': opening a panel: the wave was up to ' + m + ' px off its layer');
    m = worst(page, 60);
    await page.evaluate(() => window.LEStudio.closePanel());
    h.assert((m = await m) <= 2, vp + ': closing the panel: the wave was up to ' + m + ' px off its layer');
    await page.evaluate(() => window.__w.stop());
    h.assert.noErrors(page);
    await page.context().close();
  }
  /* a waiting card that moves (its sheet slides) */
  const page = await bench(browser, base, h, 'phone');
  await page.evaluate(() => { window.__ms = 2500; window.__measure = () => { const o = document.querySelector('.le-fb.is-card'), e = document.getElementById('c-dark'); if (!o) return null; const a = o.getBoundingClientRect(), b = e.getBoundingClientRect(); return Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top)); }; });
  await page.locator('#c-dark').click();
  await page.waitForSelector('.le-fb.is-card', { timeout: 3000 });
  await page.waitForTimeout(300);
  let m = worst(page, 40);
  await page.evaluate(() => { const b = document.getElementById('fbx'); b.style.transition = 'transform 300ms ease'; b.style.transform = 'translateY(70px)'; });
  h.assert((m = await m) <= 2, 'a moving sheet: the card\'s overlay was up to ' + m + ' px off its card');
  h.assert.noErrors(page);
  await page.context().close();
};

/* More places that wear the wave or the orb: each starts, moves, lies where it should, and always ends. */
const gone = (page, ms) => page.waitForFunction(() => !document.querySelector('.le-wave:not(.is-out), .le-wave-pill'), null, { timeout: ms || 4000 });

cases['file cards: each photo being compressed lies under the wave, exactly over its picture, and the wave ends with it; later previews wear it too'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await h.open(browser, base, '/image-compressor/', vp);
    await ready(page);
    const big = await h.makeJpeg(browser, base, 3000, 2200, 'look-card.jpg');
    await page.locator('main input[type=file]').first().setInputFiles([big, big, big]);
    await page.waitForFunction(() => document.querySelector('.tl-card.is-busy .le-fb.is-stale.le-wave') && +getComputedStyle(document.querySelector('.tl-card.is-busy .le-fb.is-stale.le-wave')).opacity > 0.5, null, { timeout: 8000, polling: 'raf' });
    const st = await page.evaluate(() => { const o = document.querySelector('.tl-card.is-busy .le-fb.is-stale.le-wave'), a = o.getBoundingClientRect(), b = o.parentNode.querySelector('.tl-card-media').getBoundingClientRect(); return { dx: Math.abs(a.left - b.left), dw: Math.abs(a.width - b.width), dh: Math.abs(a.height - b.height), pe: getComputedStyle(o).pointerEvents, run: getComputedStyle(o.querySelector('u')).animationName }; });
    h.assert(st.dx < 3 && st.dw < 3 && st.dh < 3 && st.pe === 'none' && st.run === 'le-wave-a', vp + ': the wave lies over the picture of the card, moves and takes no touches: ' + JSON.stringify(st));
    await page.waitForFunction(() => document.querySelectorAll('.tl-card').length === 3 && !document.querySelector('.tl-card.is-busy'), null, { timeout: 60000 });
    await gone(page);
    /* a preview that waits after the kit has loaded is dressed at once (not only the first one on a page) */
    const again = await page.evaluate(async () => { const el = document.querySelector('.tl-card-media'); LE.fb.stale(el, new Promise((r) => setTimeout(r, 400))); await new Promise((r) => setTimeout(r, 250)); const o = document.querySelector('.le-fb.is-stale'); return !!o && o.classList.contains('le-wave'); });
    h.assert(again, vp + ': a second preview wears the wave as well');
    await gone(page);
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a job on a photo (LE.aiWhile): the wave is painted before a heavy job starts, and ends when it is done, gives nothing, fails or the photo is removed'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await ready(page);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, id = c.scene.layers().filter((x) => x.type === 'image')[0].id, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const there = () => document.querySelectorAll('.le-wave.is-own:not(.is-done).is-on').length;
    await new Promise((res) => LE.fb.kit(res));
    let seen = -1;
    const w = LE.aiWhile(c, id, 'Working on the cut-out', () => { seen = there(); const t = performance.now(); while (performance.now() - t < 500); return true; });
    await w.job; out.before = seen;
    await wait(1200); out.done = there() + document.querySelectorAll('.le-wave').length;
    LE.aiWhile(c, id, 'Short', wait(60)); await wait(400); out.quick = document.querySelectorAll('.le-wave').length;
    LE.aiWhile(c, id, 'Nothing', wait(500).then(() => null)); await wait(350); out.on = there(); await wait(800); out.none = document.querySelectorAll('.le-wave, .le-wave-pill').length;
    LE.aiWhile(c, id, 'Fails', wait(500).then(() => { throw new Error('x'); })); await wait(1300); out.fail = document.querySelectorAll('.le-wave, .le-wave-pill').length;
    LE.aiWhile(c, id, 'Removed', wait(1200)); await wait(400); c.scene.remove([id]); await wait(500);
    out.removed = [...document.querySelectorAll('.le-wave.is-own')].filter((e) => e.getClientRects().length).length;
    await wait(1200); out.left = document.querySelectorAll('.le-wave, .le-wave-pill').length;
    return out;
  });
  h.assert(r.before === 1, 'the wave is on the page before the heavy part starts: ' + JSON.stringify(r));
  h.assert(r.on === 1 && !r.done && !r.quick && !r.none && !r.fail && !r.removed && !r.left, 'it always ends, and work of 60 ms shows nothing: ' + JSON.stringify(r));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['PDF Studio: the wave lies over the page on screen while a job runs, and goes on end and on Cancel'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) {
    const page = await h.open(browser, base, '/pdf-studio/', vp);
    await ready(page);
    await page.waitForFunction(() => window.PS && window.PS.addFiles && window.LE.pdf);
    const b64 = require('fs').readFileSync(h.FIXTURE('sample.pdf')).toString('base64');
    await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await window.PS.addFiles([new File([bin], 'Sample.pdf', { type: 'application/pdf' })]); }, b64);
    await page.waitForSelector('.pv-page');
    await page.waitForTimeout(1500);
    const run = async (end) => {
      await page.evaluate(() => { window.__p = window.PS.progress('Reading the text in your scans', true); window.__p.race(new Promise(() => {})).catch(() => {}); });
      await page.waitForSelector('.pv-page .le-wave.is-own.is-on', { timeout: 5000 });
      const st = await page.evaluate(() => { const q = document.querySelector('.pv-page .le-wave.is-own').getBoundingClientRect(), p = document.querySelector('.pv-page .le-wave.is-own').parentNode.getBoundingClientRect(), v = document.querySelector('.ps-viewer').getBoundingClientRect(); return { l: Math.abs(q.left - Math.max(p.left, v.left)), t: Math.abs(q.top - Math.max(p.top, v.top)), r: Math.abs(q.right - Math.min(p.right, v.right)), b: Math.abs(q.bottom - Math.min(p.bottom, v.bottom)) }; });
      h.assert(st.l < 3 && st.t < 3 && st.r < 3 && st.b < 3, vp + ': the wave covers the part of the page in view: ' + JSON.stringify(st));
      await end();
      await gone(page);
    };
    await run(() => page.evaluate(() => window.__p.end()));
    await run(() => page.locator('#ps-progress .ps-prog-cancel').click());
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['agent mode: the banner carries the thinking orb while an assistant works, and the plain dot when it is paused'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await h.need(page, ['agentui']);
  await ready(page);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Claude', task: 'Poster' }));
  await page.click('.sxa-ask [data-yes]');
  await p;
  await page.waitForFunction(() => { const o = document.querySelector('.sxa-bar .sxa-orb.le-orb'); return o && o.querySelectorAll('circle').length === 26 && getComputedStyle(o.firstChild).animationName === 'le-orb-turn'; }, null, { timeout: 8000 });
  await page.evaluate(() => LEAgent._person.pause('person'));
  await page.waitForFunction(() => document.querySelector('.sxa-bar .sxa-dot') && !document.querySelector('.sxa-bar .sxa-orb'), null, { timeout: 4000 });
  h.assert.noErrors(page);
  await page.context().close();
};

cases['adding a photo: its wait ends as soon as the photo lands, whatever else is still loading'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await ready(page);
  await h.openPanel(page, 'uploads');
  /* work that goes on long after the photo is on the page: it must not keep the wait */
  await page.evaluate(() => document.addEventListener('change', (e) => { if (e.target.type === 'file') setTimeout(() => { const el = LE.fb.pending()[0]; window.__late = !!el; if (el) LE.fb.busy(el, new Promise((r) => setTimeout(r, 6000)), { keep: true }); }, 150); }, true));
  const n = await page.evaluate(() => window.LEStudio.scene.layers().length), big = await h.makeJpeg(browser, base, 4000, 3000, 'look-12mp.jpg');
  const fc = page.waitForEvent('filechooser');
  await page.locator('#sx-panel button').filter({ hasText: /Add photos/ }).first().click();
  await (await fc).setFiles(big);
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length > n, n, { timeout: 30000 });
  await page.waitForFunction(() => !LE.fb.pending().length && !document.querySelector('.le-fb-note:not(.is-sr), .le-fb.is-sweep:not(.is-out), .le-wave:not(.is-out)'), null, { timeout: 1500 });
  h.assert(await page.evaluate(() => window.__late), 'the case did add work that was still going on');
  h.assert.noErrors(page);
  await page.context().close();
};

/* The owner, 12 December 2026: the overlay over the photo did not cover it and did not keep up with a zoom. The wave and
   the sweep now lie in the scene's own layer of handles (le-objects.js pin): each frame, while the view is pinched, wheeled,
   panned, the sheet opens and the window turns, they are within 1 px of what the canvas shows of the layer or the page.
   The truth is worked out from the scene's drawn view and the canvas's own transform, not from the overlay's code. */
const FIT_PROBE = () => {
  window.__truth = (id) => {
    const s = window.LEStudio.scene, cv = s._canvas, sr = s.el.getBoundingClientRect();
    /* a frame already asked for is drawn before this one is painted: then the canvas shows the view as it is now */
    const now = s._dirty && !s._held && !s._paused, dz = now || s._dz == null;
    const z = dz ? s._zoom : s._dz, px = dz ? s._panX : s._dpx, py = dz ? s._panY : s._dpy;
    const l = id ? s.layer(id) : null, d = s._doc, b = l || { x: 0, y: 0, w: d.width, h: d.height, rotation: 0 };
    const a = (b.rotation || 0) * Math.PI / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const tf = now ? 'none' : getComputedStyle(cv).transform, M = new DOMMatrix(tf === 'none' ? undefined : tf);
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const dx = sx * b.w / 2, dy = sy * b.h / 2, q = M.transformPoint(new DOMPoint(z * (cx + dx * Math.cos(a) - dy * Math.sin(a)) + px, z * (cy + dx * Math.sin(a) + dy * Math.cos(a)) + py));
      return [sr.left + cv.offsetLeft + q.x, sr.top + cv.offsetTop + q.y];
    });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys), rot: b.rotation || 0 };
  };
  /* the worst edge of the overlay's box against the truth's, each frame after the frame's own work */
  window.__track = (sel, id) => {
    window.__max = 0; window.__n = 0; cancelAnimationFrame(window.__raf);
    const f = () => {
      const o = document.querySelector(sel);
      if (o) {
        const q = o.getBoundingClientRect(), t = window.__truth(id), m = new DOMMatrix(getComputedStyle(id ? o : o.parentNode).transform);
        const rot = id ? Math.atan2(m.b, m.a) * 180 / Math.PI : 0, off = Math.abs(((rot - t.rot) % 360 + 540) % 360 - 180) > 0.5 ? 99 : 0;
        window.__max = Math.max(window.__max, off, Math.abs(q.left - t.left), Math.abs(q.top - t.top), Math.abs(q.right - t.right), Math.abs(q.bottom - t.bottom)); window.__n++;
      }
      window.__raf = requestAnimationFrame(() => setTimeout(f, 0));
    };
    window.__raf = requestAnimationFrame(() => setTimeout(f, 0));
  };
};
const fitRead = (page) => page.evaluate(() => ({ max: Math.round(window.__max * 100) / 100, frames: window.__n }));
async function fitMoves(page, kind, vp) {
  const c = await page.evaluate(() => { const r = window.LEStudio.scene.el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (kind === 'chromium' && vp === 'phone') {
    /* real fingers: a pinch out and in that also drifts, then a two-finger pan */
    const cdp = await page.context().newCDPSession(page);
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    let dd = 40;
    await T('touchStart', [[c.x - dd, c.y], [c.x + dd, c.y]]);
    for (let i = 0; i < 14; i++) { dd += i < 7 ? 12 : -10; await T('touchMove', [[c.x - dd + i * 2, c.y + i], [c.x + dd + i * 2, c.y + i]]); await page.waitForTimeout(16); }
    await T('touchEnd', []);
    await page.waitForTimeout(80);
    await T('touchStart', [[c.x - 30, c.y], [c.x + 30, c.y]]);
    for (let i = 0; i < 10; i++) { await T('touchMove', [[c.x - 30 + i * 6, c.y - i * 5], [c.x + 30 + i * 6, c.y - i * 5]]); await page.waitForTimeout(16); }
    await T('touchEnd', []);
  } else if (vp === 'desktop') {
    /* ctrl + wheel zooms about the pointer, a plain wheel pans */
    await page.mouse.move(c.x, c.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, i < 5 ? -60 : 50); await page.waitForTimeout(16); }
    await page.keyboard.up('Control');
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 40); await page.waitForTimeout(16); }
  } else {
    /* no CDP touch here: the view moves a step every 16 ms, from a task as touch events come */
    await page.evaluate(() => new Promise((res) => { const s = window.LEStudio.scene, v = s.view(); let i = 0; const f = () => { const k = 1 + 0.6 * Math.sin(i / 24 * Math.PI); s.setView(v.zoom * k, v.panX - 40 * Math.sin(i / 12), v.panY + 3 * i); if (++i < 24) setTimeout(f, 16); else res(); }; setTimeout(f, 16); }));
  }
  await page.waitForTimeout(350);
}
async function fitCase(browser, base, h, kind, vp) {
  const page = await h.studioWithSample(browser, base, vp);
  await ready(page);
  await page.evaluate(FIT_PROBE);
  const id = await page.evaluate(() => { const c = window.LEStudio; if (c.S.panel) c.closePanel(); const l = c.scene.layers().filter((x) => x.type === 'image')[0]; c.scene.update(l.id, { rotation: 15, radius: 24 }); c.scene.select([]); return l.id; });
  await page.waitForTimeout(400);
  await page.evaluate((id) => { window.__w = LE.aiWorkingLayer(window.LEStudio, id, { text: 'Removing background' }); }, id);
  await page.waitForSelector('.le-wave.is-own.is-on', { timeout: 8000 });
  await page.waitForTimeout(300);
  const tag = kind + ' ' + vp + ': ';
  let r;
  await page.evaluate((id) => window.__track('.le-wave.is-own', id), id);
  await fitMoves(page, kind, vp);
  r = await fitRead(page);
  h.assert(r.frames >= 4 && r.max <= 1, tag + 'zoom and pan: the wave was up to ' + r.max + ' px off the layer\'s corners over ' + r.frames + ' frames');
  /* the sheet or panel opens and closes (the canvas resizes), and the window turns */
  await page.evaluate((id) => window.__track('.le-wave.is-own', id), id);
  await h.openPanel(page, 'text');
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(500);
  if (vp === 'phone') { await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(350); await page.setViewportSize({ width: 390, height: 664 }); await page.waitForTimeout(350); }
  else { await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(350); }
  r = await fitRead(page);
  h.assert(r.frames >= 4 && r.max <= 1, tag + 'a sheet and a resize: the wave was up to ' + r.max + ' px off the layer\'s corners over ' + r.frames + ' frames');
  /* it takes no touches and leaves the handles free; the page cuts it where the canvas cuts the photo */
  await page.evaluate((id) => window.LEStudio.scene.select([id]), id);
  await page.waitForTimeout(200);
  const st = await page.evaluate(() => {
    const wv = document.querySelector('.le-wave.is-own'), q = wv.getBoundingClientRect(), pins = wv.parentNode, pg = window.LEStudio.scene.pageRect(), pr = pins.getBoundingClientRect();
    const hd = [...document.querySelectorAll('.le-sel [data-h]')].filter((e) => getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.left > 0 && b.top > 0 && b.right < innerWidth && b.bottom < innerHeight)[0];
    const at = hd && document.elementFromPoint(hd.left + hd.width / 2, hd.top + hd.height / 2), mid = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    return { pe: getComputedStyle(wv).pointerEvents + getComputedStyle(pins).pointerEvents, handle: !hd || !!(at && at.closest('.le-sel')), through: !!mid && !mid.closest('.le-wave, .le-pins'), page: Math.abs(pr.left - pg.left) <= 1 && Math.abs(pr.width - pg.width) <= 1 && Math.abs(pr.height - pg.height) <= 1 && getComputedStyle(pins).overflow === 'hidden' };
  });
  h.assert(st.pe === 'nonenone' && st.handle && st.through && st.page, tag + 'the wave takes no touches, leaves the handles free and is cut at the page: ' + JSON.stringify(st));
  await page.evaluate(() => window.__w.stop());
  await page.waitForFunction(() => !document.querySelector('.le-wave') && !document.querySelector('.le-pins > *'), null, { timeout: 3000 });
  /* the sweep a press in the toolbar lays on the page, through a zoom */
  await page.evaluate(() => {
    const c = window.LEStudio; c.scene.select([]);
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'fbt'; b.className = 'btn btn-ghost'; b.textContent = 'Clean up';
    document.getElementById('sx-tool').appendChild(b);
    b.addEventListener('click', () => { LE.fb.busy(b, new Promise((r) => { window.__done = r; }), { label: 'Loading looks' }); });
  });
  await page.locator('#fbt').click({ force: true });
  await page.waitForSelector('.le-fb.is-sweep', { timeout: 4000 });
  await page.waitForTimeout(250);
  await page.evaluate(() => window.__track('.le-fb.is-sweep', null));
  await fitMoves(page, kind, vp);
  r = await fitRead(page);
  h.assert(r.frames >= 4 && r.max <= 1, tag + 'the sweep on the page was up to ' + r.max + ' px off the page over ' + r.frames + ' frames');
  await page.evaluate(() => window.__done());
  await page.waitForFunction(() => !document.querySelector('.le-fb.is-sweep:not(.is-out)') && !document.querySelector('.le-fb-at'), null, { timeout: 5000 });
  h.assert.noErrors(page, [/interactive-widget/]);   /* WebKit does not know this viewport key */
  await page.context().close();
}
cases['fit: the wave and the sweep stay within 1 px of the layer\'s corners (and the page) every frame through a pinch, wheel, pan, sheet and resize, Chromium phone and desktop'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'desktop']) await fitCase(browser, base, h, 'chromium', vp);
};
cases['fit: the same in WebKit (the engine of every iPhone browser)'] = async ({ base, h }) => {
  let wk;
  try { wk = await require('./lib/canvas-walk.js').launchWebkit(); } catch (e) { console.log('skip: WebKit is not installed here (npx playwright install webkit)'); return; }
  try { await fitCase(wk, base, h, 'webkit', 'phone'); } finally { await wk.close(); }
};

module.exports = cases;

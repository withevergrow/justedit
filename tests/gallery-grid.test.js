/* The gallery's virtualised grid (assets/js/gallery/gallery-grid.js) on a bare page: 10,000 fake photos, a stub
   thumbnail maker, real mouse, keyboard and touch input. */
const PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

async function setup(h, browser, base, viewport, cfg) {
  const page = await h.open(browser, base, '/404-not-a-page', viewport);
  await page.addStyleTag({ url: base + '/assets/css/app.css' });
  await page.addStyleTag({ url: base + '/assets/css/gallery-grid.css' });
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-core.js' });
  await page.addScriptTag({ url: base + '/assets/js/gallery/gallery-grid.js' });
  await page.evaluate(({ cfg, PX }) => {
    document.body.textContent = '';
    document.body.classList.add('le-ready');          /* app.css hides the body until the shell is ready */
    const vp = document.createElement('meta'); vp.name = 'viewport'; vp.content = 'width=device-width, initial-scale=1';
    document.head.appendChild(vp);
    const host = document.createElement('div');
    host.id = 'host';
    host.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:var(--bg)';
    document.body.appendChild(host);
    const make = (from, n) => Array.from({ length: n }, (_, k) => {
      const i = from + k, raw = i % 97 === 5;
      return { key: 'k' + i, name: 'IMG_' + i + (raw ? '.dng' : '.jpg'), ext: raw ? 'dng' : 'jpg', raw };
    });
    let at = 0;
    const sections = (cfg.sections || [cfg.n]).map((n, s) => { const sec = { id: 's' + s, title: cfg.sections ? 'Section ' + s : '', sub: n + ' photos', items: make(at, n) }; at += n; return sec; });
    const T = window.T = { opens: [], selects: 0, last: [], ctx: [], tiles: [], focus: [], asked: 0, cancelled: 0, thumbFocus: null, pauses: 0, resumes: 0, sections, make };
    if (cfg.thumbs) window.LEGallery.thumbs = { focus: (k) => { T.thumbFocus = k; }, pause: () => { T.pauses++; }, resume: () => { T.resumes++; } };
    window.g = new window.LEGallery.Grid(host, {
      tile: cfg.tile || 168, gap: 4, captions: !!cfg.captions,
      thumb: (item, cb) => {
        T.asked++;
        const t = setTimeout(() => (item.raw ? cb(null, 'raw') : cb(T.url || PX)), 15);
        return () => { T.cancelled++; clearTimeout(t); };
      },
      label: (item) => item.name,
      badges: (item) => (T.fav && T.fav[item.key] ? [{ text: 'Fav', kind: 'fav' }] : []),
      onOpen: (item, i) => T.opens.push(item.key + '@' + i),
      onSelect: (keys) => { T.selects++; T.last = Array.from(keys); },
      onContext: (item) => T.ctx.push(item.key),
      onFocus: (item) => T.focus.push(item.key),
      onTile: (px) => T.tiles.push(px)
    });
    window.g.setData(sections);
  }, { cfg, PX });
  await page.waitForTimeout(120);
  page.errors.length = 0;          /* the bare 404 page logs its own "not found" */
  return page;
}
const rect = (page, key) => page.evaluate((k) => {
  const e = document.querySelector('.gg-tile[data-key="' + k + '"]'); if (!e || e.style.display === 'none') return null;
  const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}, key);
const sel = (page) => page.evaluate(() => Array.from(window.g.selection.keys).sort((a, b) => a.slice(1) - b.slice(1)));
const shown = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.gg-tile')).filter((e) => e.style.display !== 'none').length);
const frames = (page, n) => page.evaluate((n) => new Promise((res) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : res()); f(); }), n || 2);
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => 'k' + (a + i));
const active = (page) => page.evaluate(() => { const id = window.g.el.getAttribute('aria-activedescendant'); const e = id && document.getElementById(id); return e ? e.getAttribute('data-key') : null; });

module.exports = {
  'gallery grid: 10,000 photos keep the element count bounded and the last one is reachable': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 10000 });
    const m = await page.evaluate(() => window.g.metrics());
    h.assert(m.cols >= 6 && m.rows === Math.ceil(10000 / m.cols), 'rows for 10,000 photos: ' + JSON.stringify(m));
    let max = 0;
    for (const f of [0, 0.13, 0.5, 0.77, 1]) {
      await page.evaluate((f) => { const s = document.getElementById('host'); s.scrollTop = (s.scrollHeight - s.clientHeight) * f; }, f);
      await frames(page, 3);
      const all = await page.evaluate(() => document.querySelectorAll('.gg-tile').length);
      max = Math.max(max, all);
      h.assert(all < 300, 'tile elements stay bounded at ' + f + ': ' + all);
    }
    const last = await rect(page, 'k9999');
    h.assert(last, 'the last photo is rendered at the end');
    const geo = await page.evaluate(() => { const s = document.getElementById('host'); return { h: s.clientHeight, top: s.scrollTop, max: s.scrollHeight - s.clientHeight, m: window.g.metrics() }; });
    h.assert(Math.abs(last.y + last.h - geo.h) <= 1, 'the last row ends at the bottom of the view: ' + JSON.stringify(last) + ' ' + geo.h);
    const col = 9999 % geo.m.cols;
    h.assert(Math.abs(last.x - col * (last.w + 4)) <= col + 1, 'the last photo sits in column ' + col + ': x ' + last.x);
    h.assert(Math.abs(last.w - last.h) <= 1, 'tiles are square: ' + last.w + ' x ' + last.h);
    /* Thumbnails arrive and fade in; recycled tiles cancelled theirs. */
    await page.waitForFunction(() => { const i = document.querySelector('.gg-tile[data-key="k9999"] img'); return i && i.classList.contains('is-in'); });
    const info = await page.evaluate(() => ({ asked: window.T.asked, cancelled: window.T.cancelled, alt: document.querySelector('.gg-tile[data-key="k9999"] img').alt,
      role: window.g.el.getAttribute('role'), multi: window.g.el.getAttribute('aria-multiselectable'), opt: document.querySelector('.gg-tile[data-key="k9999"]').getAttribute('role'),
      name: document.querySelector('.gg-tile[data-key="k9999"]').getAttribute('aria-label'), drag: document.querySelector('.gg-tile[data-key="k9999"] img').draggable }));
    h.assert(info.cancelled > 0 && info.asked > info.cancelled, 'recycled tiles cancel their thumbnail: ' + JSON.stringify(info));
    h.assert.equal(info.alt, 'IMG_9999.jpg'); h.assert.equal(info.name, 'IMG_9999.jpg'); h.assert.equal(info.role, 'listbox'); h.assert.equal(info.multi, 'true'); h.assert.equal(info.opt, 'option');
    h.assert(info.drag === false, 'pictures cannot be dragged out');
    /* A photo the browser cannot draw says so in words. */
    await page.evaluate(() => window.g.scrollTo('k102'));
    await page.waitForFunction(() => { const t = document.querySelector('.gg-tile[data-key="k102"]'); return t && t.classList.contains('gg-failed'); });
    h.assert.equal(await page.evaluate(() => document.querySelector('.gg-tile[data-key="k102"] .gg-ph').textContent), 'RAWDNG');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: sections draw headers and photos in the right places, with one sticky header': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { sections: [10, 3, 4000] });
    const m = await page.evaluate(() => window.g.metrics());
    const heads = await page.evaluate(() => Array.from(document.querySelectorAll('.gg-sizer > .gg-head')).filter((e) => e.style.display !== 'none')
      .map((e) => ({ t: e.firstChild.textContent, s: e.lastChild.textContent, y: e.getBoundingClientRect().top })).sort((a, b) => a.y - b.y));
    const rows1 = Math.ceil(10 / m.cols);
    h.assert.equal(heads[0].t, 'Section 0'); h.assert.equal(heads[0].s, '10 photos'); h.assert.equal(heads[0].y, 0);
    h.assert.equal(heads[1].t, 'Section 1'); h.assert.equal(heads[1].y, 44 + rows1 * m.rowH);
    h.assert.equal(heads[2].y, 44 + rows1 * m.rowH + 44 + m.rowH);
    const a = await rect(page, 'k0'), b = await rect(page, 'k10'), c = await rect(page, 'k13');
    h.assert.equal(a.y, 44); h.assert.equal(a.x, 0);
    h.assert.equal(b.y, heads[1].y + 44); h.assert.equal(b.x, 0);
    h.assert.equal(c.y, heads[2].y + 44); h.assert.equal(c.x, 0);
    h.assert.equal(await page.evaluate(() => document.querySelector('.gg-stick-in').classList.contains('is-on')), false, 'no overlay at the top');
    await page.evaluate(() => { document.getElementById('host').scrollTop = 3000; });
    await frames(page, 3);
    const st = await page.evaluate(() => { const e = document.querySelector('.gg-stick-in'), r = e.getBoundingClientRect(); return { on: e.classList.contains('is-on'), t: e.firstChild.textContent, y: r.top, pe: getComputedStyle(e).pointerEvents, vis: getComputedStyle(e).visibility }; });
    h.assert(st.on && st.t === 'Section 2' && st.y === 0 && st.pe === 'none' && st.vis === 'visible', 'the overlay names the section on screen: ' + JSON.stringify(st));
    /* Up and down arrows cross sections in display order. */
    await page.evaluate(() => { document.getElementById('host').scrollTop = 0; window.g.focus('k8'); });
    await page.keyboard.press('ArrowDown');
    h.assert.equal(m.cols, 8);
    h.assert.equal(await active(page), 'k10', 'down from the last row of a section lands in the next section, same column');
    await page.evaluate(() => window.g.focus('k1'));
    await page.keyboard.press('ArrowDown');
    h.assert.equal(await active(page), 'k9');
    await page.keyboard.press('ArrowDown');
    h.assert.equal(await active(page), 'k11');
    await page.keyboard.press('ArrowUp');
    h.assert.equal(await active(page), 'k9', 'and back up');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: click, Ctrl-click, Shift-click, the tick, empty space and double-click': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 20 });
    const at = async (k) => { const r = await rect(page, k); return [r.cx, r.cy]; };
    await page.mouse.click(...await at('k2'));
    h.assert.equal((await sel(page)).join(), 'k2');
    await page.mouse.click(...await at('k5'));
    h.assert.equal((await sel(page)).join(), 'k5', 'a plain click selects only that photo');
    await page.keyboard.down('Control'); await page.mouse.click(...await at('k7')); await page.mouse.click(...await at('k9')); await page.mouse.click(...await at('k7')); await page.keyboard.up('Control');
    h.assert.equal((await sel(page)).join(), 'k5,k9', 'Ctrl-click toggles');
    await page.mouse.click(...await at('k3'));
    await page.keyboard.down('Shift'); await page.mouse.click(...await at('k12')); await page.keyboard.up('Shift');
    h.assert.equal((await sel(page)).join(), range(3, 12).join(), 'Shift-click selects the range from the anchor');
    await page.keyboard.down('Shift'); await page.mouse.click(...await at('k1')); await page.keyboard.up('Shift');
    h.assert.equal((await sel(page)).join(), range(1, 3).join(), 'the anchor stays put for a second Shift-click');
    /* The tick toggles without clearing, and is visible once anything is selected. */
    const r15 = await rect(page, 'k15');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.gg-tile[data-key="k15"] .gg-check')).opacity === '1');
    await page.mouse.click(r15.x + 16, r15.y + 16);
    h.assert.equal((await sel(page)).join(), 'k1,k2,k3,k15');
    h.assert.equal(await page.evaluate(() => document.querySelector('.gg-tile[data-key="k15"]').getAttribute('aria-selected')), 'true');
    await page.mouse.click(r15.x + 16, r15.y + 16);
    h.assert.equal((await sel(page)).join(), 'k1,k2,k3');
    /* Empty space (to the right of the short last row) clears. */
    const lastR = await rect(page, 'k19');
    await page.mouse.click(1300, lastR.cy);
    h.assert.equal((await sel(page)).length, 0, 'a click on empty space clears');
    await page.waitForTimeout(200);
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.gg-tile[data-key="k15"] .gg-check')).opacity), '0', 'the tick hides again when nothing is selected and the pointer is elsewhere');
    await page.mouse.dblclick(...await at('k4'));
    h.assert.equal(await page.evaluate(() => window.T.opens.join()), 'k4@4', 'double-click opens');
    await page.mouse.click(...await at('k6'), { button: 'right' });
    h.assert.equal(await page.evaluate(() => window.T.ctx.join()), 'k6');
    h.assert.equal((await sel(page)).join(), 'k6', 'a right-click on a photo outside the selection selects it');
    /* Select mode: plain clicks toggle; the page hears about the mode. */
    const n0 = await page.evaluate(() => window.T.selects);
    await page.evaluate(() => window.g.selectMode(true));
    h.assert.equal(await page.evaluate(() => window.g.inSelectMode), true);
    h.assert.equal(await page.evaluate(() => window.T.selects), n0 + 1, 'onSelect fires when select mode turns on');
    await page.mouse.click(...await at('k8'));
    h.assert.equal((await sel(page)).join(), 'k6,k8');
    await page.evaluate(() => window.g.selectMode(false));
    h.assert.equal(await page.evaluate(() => window.g.inSelectMode), false);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: keyboard arrows, Shift, Space, Ctrl+A, Escape, Enter, Home and End': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 10000 });
    const cols = (await page.evaluate(() => window.g.metrics())).cols;
    await page.evaluate(() => window.g.focus('k0'));
    h.assert.equal(await active(page), 'k0');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
    h.assert.equal(await active(page), 'k' + (cols + 2));
    h.assert.equal((await sel(page)).length, 0, 'arrows move the focus, not the selection');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp');
    h.assert.equal(await active(page), 'k1');
    h.assert(await page.evaluate(() => { const t = document.querySelector('.gg-tile.gg-active'); return getComputedStyle(t, '::after').boxShadow !== 'none'; }), 'the focused photo shows a ring');
    await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowDown');
    h.assert.equal((await sel(page)).join(), range(1, cols + 2).join(), 'Shift+arrows extend from the anchor');
    await page.keyboard.press('Shift+ArrowUp');
    h.assert.equal((await sel(page)).join(), 'k1,k2', 'and shrink again');
    await page.keyboard.press('Escape');
    h.assert.equal((await sel(page)).length, 0);
    await page.keyboard.press('Space');
    h.assert.equal((await sel(page)).join(), 'k2');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space');
    h.assert.equal((await sel(page)).join(), 'k2,k3', 'Space toggles without clearing');
    await page.keyboard.press('Space');
    h.assert.equal((await sel(page)).join(), 'k2');
    await page.keyboard.press('Enter');
    h.assert.equal(await page.evaluate(() => window.T.opens.join()), 'k3@3');
    await page.keyboard.press('Control+a');
    h.assert.equal(await page.evaluate(() => window.g.selection.size), 10000);
    await page.keyboard.press('Escape');
    h.assert.equal(await page.evaluate(() => window.g.selection.size), 0);
    /* End: the focused tile is rendered and in view; scrolling far away keeps it rendered for assistive tech. */
    await page.keyboard.press('End'); await frames(page, 3);
    h.assert.equal(await active(page), 'k9999');
    const r = await rect(page, 'k9999'); h.assert(r && r.y >= 0 && r.y + r.h <= 901, 'End brings the last photo into view');
    await page.keyboard.press('PageUp'); await frames(page, 2);
    const up = await active(page); h.assert(+up.slice(1) < 9999 - cols * 2 && (9999 - up.slice(1)) % cols === 0, 'PageUp moves by whole rows: ' + up);
    await page.evaluate(() => { document.getElementById('host').scrollTop = 0; }); await frames(page, 3);
    h.assert.equal(await active(page), up, 'the focused photo stays rendered when it is far off screen');
    await page.keyboard.press('Home'); await frames(page, 2);
    h.assert.equal(await active(page), 'k0');
    await page.keyboard.press('ContextMenu');
    h.assert.equal(await page.evaluate(() => window.T.ctx.join()), 'k0', 'the menu key asks for the context menu');
    h.assert(await page.evaluate(() => window.T.focus.length > 5 && window.T.focus[window.T.focus.length - 1] === 'k0'), 'onFocus follows');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: a rubber band selects the photos it covers, and Ctrl adds': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 20 });
    const cols = (await page.evaluate(() => window.g.metrics())).cols;
    h.assert(20 % cols > 0 && 20 % cols < cols - 1, 'the last row leaves empty space (cols ' + cols + ')');
    const last = await rect(page, 'k19'), row2 = await rect(page, 'k' + (cols + 1));
    const from = { x: 1300, y: last.cy }, to = { x: 600, y: row2.cy };
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(900, 300, { steps: 4 }); await page.mouse.move(to.x, to.y, { steps: 6 });
    await frames(page, 2);
    const band = await page.evaluate(() => { const e = document.querySelector('.gg-marquee'), r = e.getBoundingClientRect(); return { d: getComputedStyle(e).display, l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    h.assert(band.d === 'block' && Math.abs(band.l - 600) <= 1 && Math.abs(band.r - 1300) <= 1 && Math.abs(band.t - to.y) <= 1 && Math.abs(band.b - from.y) <= 1, 'the band follows the pointer: ' + JSON.stringify(band));
    await page.mouse.up();
    const want = await page.evaluate(({ a, b }) => Array.from(document.querySelectorAll('.gg-tile')).filter((e) => {
      if (e.style.display === 'none') return false;
      const r = e.getBoundingClientRect(); return r.right >= Math.min(a.x, b.x) && r.left <= Math.max(a.x, b.x) && r.bottom >= Math.min(a.y, b.y) && r.top <= Math.max(a.y, b.y);
    }).map((e) => e.getAttribute('data-key')).sort((x, y) => x.slice(1) - y.slice(1)), { a: from, b: to });
    h.assert(want.length >= 2, 'the band covers some photos: ' + want.join());
    h.assert.equal((await sel(page)).join(), want.join());
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.gg-marquee')).display), 'none');
    /* The click that ends the drag must not clear what it selected; Ctrl + a second band adds. */
    const below = { x: 1300, y: last.y + last.h + 60 }, k16 = await rect(page, 'k' + (2 * cols));
    await page.keyboard.down('Control');
    await page.mouse.move(below.x, below.y); await page.mouse.down(); await page.mouse.move(k16.cx + 60, k16.cy + 40, { steps: 5 }); await page.mouse.move(k16.cx, k16.cy, { steps: 3 }); await page.mouse.up();
    await page.keyboard.up('Control');
    const after = await sel(page);
    const both = Array.from(new Set(want.concat(range(2 * cols, 19)))).sort((x, y) => x.slice(1) - y.slice(1));
    h.assert(want.length < both.length, 'the second band adds photos');
    h.assert.equal(after.join(), both.join(), 'Ctrl keeps the first band and adds the second');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: a rubber band scrolls the view near the edge': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 2000 });
    await page.evaluate(() => window.g.setTile(300));      /* wide gaps are not needed: start in the 4 px gap between rows */
    const a = await rect(page, 'k0');
    await page.mouse.move(a.x + a.w + 2, a.y + 40); await page.mouse.down();
    await page.mouse.move(a.x + a.w + 60, 500, { steps: 4 }); await page.mouse.move(a.x + a.w + 80, 895, { steps: 4 });
    await page.waitForTimeout(700);
    const top = await page.evaluate(() => document.getElementById('host').scrollTop);
    await page.mouse.up();
    h.assert(top > 200, 'the view scrolled while the band was held at the bottom edge: ' + top);
    const s = await sel(page);
    h.assert(s.includes('k1') && s.length > 4, 'photos scrolled past stay in the band: ' + s.length);
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: on a phone a tap opens, a long press selects, then taps toggle and a drag extends': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'phone', { n: 10000 });
    const m = await page.evaluate(() => window.g.metrics());
    h.assert.equal(m.cols, 2, 'two columns on a phone');
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('host')).touchAction), 'pan-y');
    const c = async (k) => { const r = await rect(page, k); return { x: r.cx, y: r.cy }; };
    let p = await c('k1');
    await page.touchscreen.tap(p.x, p.y);
    h.assert.equal(await page.evaluate(() => window.T.opens.join()), 'k1@1', 'a tap opens');
    h.assert.equal((await sel(page)).length, 0);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: i + 1 })) });
    p = await c('k2');
    await touch('touchStart', [p]); await page.waitForTimeout(600); await touch('touchEnd', []);
    await page.waitForTimeout(60);
    h.assert.equal((await sel(page)).join(), 'k2', 'a long press selects the photo');
    h.assert.equal(await page.evaluate(() => window.g.inSelectMode), true, 'and turns select mode on');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.gg-tile[data-key="k0"] .gg-check')).opacity === '1');   /* ticks show in select mode */
    await page.waitForTimeout(400);
    p = await c('k3'); await page.touchscreen.tap(p.x, p.y);
    h.assert.equal((await sel(page)).join(), 'k2,k3', 'taps toggle in select mode');
    h.assert.equal(await page.evaluate(() => window.T.opens.length), 1, 'and do not open');
    await page.touchscreen.tap(p.x, p.y);
    h.assert.equal((await sel(page)).join(), 'k2');
    /* Long press, then drag: everything between the two photos, and the page does not scroll under the finger. */
    const a = await c('k1'), b = await c('k6');
    await touch('touchStart', [a]); await page.waitForTimeout(600);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }]); await page.waitForTimeout(20); }
    await page.waitForTimeout(60); await touch('touchEnd', []); await page.waitForTimeout(60);
    h.assert.equal((await sel(page)).join(), range(1, 6).join(), 'the drag extends the selection across photos');
    h.assert.equal(await page.evaluate(() => document.getElementById('host').scrollTop), 0, 'the page stayed put during the drag');
    /* A finger that moves before the long press is a scroll, not a selection. */
    await page.evaluate(() => window.g.selection.clear());
    h.assert.equal(await page.evaluate(() => window.g.inSelectMode), false, 'select mode ends when the selection empties');
    await h.touchDrag(page, { x: 195, y: 600 }, { x: 195, y: 200 }, 8);
    await page.waitForTimeout(600);
    h.assert.equal((await sel(page)).length, 0, 'a swipe selects nothing');
    h.assert(await page.evaluate(() => document.getElementById('host').scrollTop) > 100, 'a swipe scrolls');
    await cdp.detach().catch(() => {});
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: pinch and Ctrl+wheel change the tile size around the pointer': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'phone', { n: 10000, tile: 120 });
    h.assert.equal((await page.evaluate(() => window.g.metrics())).cols, 3);
    await page.evaluate(() => window.g.scrollTo('k3000')); await frames(page, 3);
    const before = await rect(page, 'k3000');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: i + 1 })) });
    const y = before.cy;
    await touch('touchStart', [{ x: 150, y }, { x: 240, y }]);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [{ x: 150 - i * 12, y }, { x: 240 + i * 12, y }]); await page.waitForTimeout(16); }
    await touch('touchEnd', []); await frames(page, 3);
    const m = await page.evaluate(() => window.g.metrics());
    h.assert.equal(m.cols, 2, 'spreading two fingers makes the tiles larger: ' + JSON.stringify(m));
    const after = await rect(page, 'k3000');
    h.assert(after && after.y <= y && after.y + after.h >= y, 'the photo between the fingers stays under them: ' + JSON.stringify(after) + ' y ' + y);
    h.assert(await page.evaluate(() => window.T.tiles.length > 0 && window.T.tiles[window.T.tiles.length - 1] === window.g.tile()), 'onTile reports the size');
    await cdp.detach().catch(() => {});
    await page.context().close();

    const d = await setup(h, browser, base, 'desktop', { n: 10000 });
    await d.evaluate(() => window.g.scrollTo('k5000')); await frames(d, 3);
    const r0 = await rect(d, 'k5000'), c0 = (await d.evaluate(() => window.g.metrics())).cols;
    await d.mouse.move(r0.cx, r0.cy);
    await d.keyboard.down('Control'); await d.mouse.wheel(0, -300); await d.keyboard.up('Control');
    await frames(d, 3);
    const m1 = await d.evaluate(() => window.g.metrics());
    h.assert(m1.cols < c0 && m1.tile > 168, 'Ctrl+wheel up makes the tiles larger: ' + JSON.stringify(m1));
    const r1 = await rect(d, 'k5000');
    h.assert(r1 && r1.y <= r0.cy && r1.y + r1.h >= r0.cy, 'the photo under the pointer stays under it');
    h.assert.equal(await d.evaluate(() => window.T.tiles[window.T.tiles.length - 1]), m1.tile);
    await d.keyboard.down('Control'); await d.mouse.wheel(0, 5000); await d.keyboard.up('Control');
    h.assert.equal(await d.evaluate(() => window.g.tile()), 72, 'the size stops at 72');
    h.assert(await shown(d) < 420, 'tiny tiles stay bounded: ' + await shown(d));
    h.assert.noErrors(d);
    await d.context().close();
  },

  'gallery grid: setTile, captions and a resize keep the photo on screen in place': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 10000 });
    await page.evaluate(() => window.g.scrollTo('k6000')); await frames(page, 3);
    /* The anchor is the first photo on screen. */
    const first = await page.evaluate(() => { const m = window.g.metrics(), s = document.getElementById('host'); return 'k' + Math.floor(s.scrollTop / m.rowH) * m.cols; });
    /* Focused and on screen, it is the photo the grid holds in place. */
    await page.evaluate((k) => window.g.focus(k), first); await frames(page, 2);
    const y0 = (await rect(page, first)).y;
    await page.evaluate(() => window.g.setTile(96)); await frames(page, 3);
    let r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1, 'setTile keeps the first visible photo where it was: ' + y0 + ' -> ' + (r && r.y));
    h.assert((await page.evaluate(() => window.g.metrics())).cols > 10);
    await page.evaluate(() => window.g.setTile(240)); await frames(page, 3);
    r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1, 'and again when growing');
    await page.evaluate(() => window.g.setCaptions(true)); await frames(page, 3);
    r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1 && Math.abs(r.h - r.w - 24) <= 1, 'captions add one line under the square');
    const cap = await page.evaluate((k) => { const e = document.querySelector('.gg-tile[data-key="' + k + '"] .gg-cap'), s = getComputedStyle(e); return { t: e.textContent, d: s.display, o: s.textOverflow }; }, first);
    h.assert(cap.d === 'block' && cap.o === 'ellipsis' && /^IMG_/.test(cap.t), 'the caption shows the label: ' + JSON.stringify(cap));
    await page.evaluate(() => { window.g.setFit('contain'); });
    h.assert.equal(await page.evaluate((k) => getComputedStyle(document.querySelector('.gg-tile[data-key="' + k + '"] img')).objectFit, first), 'contain');
    /* Resize: narrower, then a phone width. The focused photo is the anchor when it is on screen. */
    await page.evaluate((k) => window.g.focus(k), first);
    await page.setViewportSize({ width: 900, height: 700 }); await frames(page, 4);
    r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1, 'a resize keeps the focused photo in place: ' + (r && r.y));
    await page.setViewportSize({ width: 360, height: 740 }); await frames(page, 4);
    const m = await page.evaluate(() => window.g.metrics());
    h.assert.equal(m.cols, 2, 'never fewer than two columns at 360 px');
    r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1 && r.x + r.w <= 360, 'and the grid still works at 360 px');
    h.assert.equal(await page.evaluate(() => document.getElementById('host').scrollWidth), 360, 'no sideways scroll');
    await page.evaluate(() => { const s = document.getElementById('host'); s.scrollTop = s.scrollHeight; }); await frames(page, 3);
    h.assert(await rect(page, 'k9999'), 'the end is still reachable after the resize');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: setData keeps the place and the selection; refresh redraws in place': async ({ browser, base, h }) => {
    const page = await setup(h, browser, base, 'desktop', { n: 10000, thumbs: true });
    await page.evaluate(() => window.g.scrollTo('k4000')); await frames(page, 3);
    const first = await page.evaluate(() => { const m = window.g.metrics(), s = document.getElementById('host'); return 'k' + Math.ceil(s.scrollTop / m.rowH) * m.cols; });
    const y0 = (await rect(page, first)).y;
    await page.evaluate((k) => window.g.selection.set(['k10', 'k20', k, 'nope']), first);
    h.assert.equal(await page.evaluate(() => window.g.selection.size), 3, 'unknown keys are not selected');
    await page.waitForFunction((k) => document.querySelector('.gg-tile[data-key="' + k + '"] img').classList.contains('is-in'), first);
    /* Drop the first 15 photos (k10 goes) and every third one before the view. */
    const n0 = await page.evaluate(() => window.T.selects);
    await page.evaluate((k) => {
      const keep = +k.slice(1);
      const items = window.T.sections[0].items.filter((it, i) => i >= 15 && (i >= keep || i % 3 !== 0 || i === 20));
      window.T.items = items; window.g.setData([{ id: 'a', title: '', items }]);
    }, first);
    await frames(page, 3);
    const r = await rect(page, first);
    h.assert(r && Math.abs(r.y - y0) <= 1, 'the first photo on screen stays where it was: ' + y0 + ' -> ' + (r && r.y));
    h.assert.equal((await sel(page)).join(), 'k20,' + first, 'the selection keeps the photos that still exist');
    h.assert.equal(await page.evaluate(() => window.T.selects), n0 + 1, 'onSelect hears about the dropped photo');
    h.assert(await page.evaluate((k) => document.querySelector('.gg-tile[data-key="' + k + '"] img').classList.contains('is-in'), first), 'a tile that stays keeps its picture');
    h.assert.equal(await page.evaluate(() => window.g.items().length), await page.evaluate(() => window.T.items.length));
    /* refresh: a new badge and a new thumbnail, with no empty moment in between. */
    await page.evaluate((k) => { window.T.fav = {}; window.T.fav[k] = 1; window.T.url = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='; window.g.refresh([k]); }, first);
    const mid = await page.evaluate((k) => { const t = document.querySelector('.gg-tile[data-key="' + k + '"]'); return { badge: t.querySelector('.gg-badge') && t.querySelector('.gg-badge').textContent, in: t.querySelector('img').classList.contains('is-in'), name: t.getAttribute('aria-label') }; }, first);
    h.assert(mid.badge === 'Fav' && mid.in && /, Fav$/.test(mid.name), 'the badge shows at once and the old picture stays: ' + JSON.stringify(mid));
    await page.waitForFunction((k) => /AAAP\/\/\/wAAACH5/.test(document.querySelector('.gg-tile[data-key="' + k + '"] img').src), first);
    /* The thumbnail maker hears what is on screen, nearest first, and rests during a fast scroll. */
    const tf = await page.evaluate(() => window.T.thumbFocus.slice());
    const tr = await rect(page, tf[0]);
    h.assert(tr && tr.x === 0 && tr.y <= 0 && tr.y + tr.h > 0, 'thumbs.focus starts with the first photo on screen: ' + tf[0] + ' ' + JSON.stringify(tr));
    h.assert(tf.includes(first) && tf.length > 40 && tf.length < 300, 'and lists the screen and its surroundings: ' + tf.length);
    await page.evaluate(() => new Promise((res) => { const s = document.getElementById('host'); let n = 12; const f = () => { s.scrollTop += 1500; if (--n) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }));
    h.assert(await page.evaluate(() => window.T.pauses) >= 1, 'a fast scroll pauses the thumbnail maker');
    await page.waitForTimeout(300);
    h.assert.equal(await page.evaluate(() => window.T.resumes), await page.evaluate(() => window.T.pauses), 'and it resumes when the scroll stops');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.gg-tile')).filter((e) => e.style.display !== 'none' && !e.classList.contains('gg-failed')).every((e) => e.querySelector('img').classList.contains('is-in')));
    /* Empty data, then destroy: nothing left behind. */
    await page.evaluate(() => window.g.setData([])); await frames(page, 2);
    h.assert.equal(await shown(page), 0);
    h.assert.equal(await page.evaluate(() => window.g.selection.size), 0);
    await page.evaluate(() => window.g.destroy());
    h.assert.equal(await page.evaluate(() => document.getElementById('host').children.length), 0, 'destroy removes the grid');
    h.assert.noErrors(page);
    await page.context().close();
  },

  'gallery grid: a scripted scroll through 10,000 photos has no long frames': async ({ browser, base, h }) => {
    const out = {};
    /* The third run slows the processor four times (a budget phone); it is reported, not asserted, because the
       machine running the suite is shared. */
    for (const run of ['desktop', 'phone', 'phone-4x-slower']) {
      const vp = run === 'desktop' ? 'desktop' : 'phone', slow = run !== vp;
      const page = await setup(h, browser, base, vp, { n: 10000 });
      if (slow) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
      const res = await page.evaluate(() => new Promise((resolve) => {
        const s = document.getElementById('host'), tasks = [];
        let po = null; try { po = new PerformanceObserver((l) => l.getEntries().forEach((e) => tasks.push(e.duration))); po.observe({ entryTypes: ['longtask'] }); } catch (e) { /* not offered */ }
        const end = s.scrollHeight - s.clientHeight;
        let last = performance.now(), worst = 0, n = 0, maxTiles = 0;
        const step = () => {
          const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++;
          maxTiles = Math.max(maxTiles, document.querySelectorAll('.gg-tile').length);
          if (s.scrollTop >= end - 1) { setTimeout(() => { if (po) po.disconnect(); resolve({ frames: n, worstFrame: Math.round(worst), longTasks: tasks.length, longest: Math.round(Math.max(0, ...tasks)), maxTiles }); }, 250); return; }
          /* A steady fling for 240 frames, then large jumps (a scrollbar drag) to the end. */
          s.scrollTop += n < 240 ? 90 + (n % 7) * 30 : Math.max(9000, end / 120);
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }));
      out[run] = res;
      h.assert(res.maxTiles < 300, run + ': tiles stay bounded during the scroll: ' + res.maxTiles);
      if (!slow) h.assert(res.longest < 250, run + ': longest task ' + res.longest + ' ms');
      h.assert.noErrors(page);
      await page.context().close();
    }
    console.log('gallery-grid scroll: ' + JSON.stringify(out));
  }
};

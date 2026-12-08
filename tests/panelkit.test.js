'use strict';
/* Panel kit (assets/css/le-panelkit.css, assets/js/le-panelkit.js, docs/PANEL-UX.md; spec: docs/research/
   UI-REDESIGN-SPEC-2026-11.md §6). The sticky region under a panel's header is full-bleed and opaque in every theme, and
   shows its hairline only once something has scrolled under it, so no art can show above, beside or through it. Drill-in
   pages keep the parent's scroll and come back with Alt+Left; segmented tabs move with the arrow keys; the search field
   has a clear button and no "i"; nothing scrolls sideways at 360 px. */
const cases = {};
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];

/* A test panel built only from LE.pk: the kit's own playground (also used for the review screenshots). */
function registerKit() {
  const P = window.LEStudioPanels;
  P.pkkit = {
    title: 'Elements',
    render(c, body) {
      const pk = window.LE.pk;
      const st = pk.sticky(body);
      pk.search(st, { placeholder: 'Search shapes, icons, stickers', help: 'studio.elements.search', onInput: (q) => { window.__pkQ = q; } });
      pk.chips(st, [{ id: 'all', label: 'All' }, { id: 'ig', label: 'Instagram' }, { id: 'st', label: 'Stories' }, { id: 'xm', label: 'Christmas' }, { id: 'bz', label: 'Business' }, { id: 'inv', label: 'Invitations' }, { id: 'sale', label: 'Sale' }], { value: 'all', label: 'Filter' });
      const shape = (d) => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + d + '</svg>';
      const SQ = shape('<rect x="4" y="4" width="16" height="16" rx="2"/>'), CI = shape('<circle cx="12" cy="12" r="8"/>'), TR = shape('<path d="M12 4 21 20H3z"/>');
      const page = (title) => ({ title, search: { placeholder: 'Search ' + title.toLowerCase() }, render(pg) { const g = pk.section(pg, { title: 'Popular' }); pk.grid(g, Array.from({ length: 64 }, (_, i) => ({ id: 'c' + i, label: title + ' ' + i, node: [SQ, CI, TR][i % 3] })), { cols: 4 }); } });
      const rec = pk.section(body, { title: 'Recently used', more: () => {}, count: 12 });
      pk.grid(rec, [SQ, CI, TR, SQ].map((n, i) => ({ id: 'r' + i, label: 'Recent ' + i, node: n })), { cols: 4 });
      const br = pk.section(body, { title: 'Browse' });
      pk.tiles(br, [
        { id: 'shapes', label: 'Shapes', count: 120, previews: [SQ, CI, TR], page: page('Shapes') },
        { id: 'lines', label: 'Lines & arrows', count: 48, previews: [shape('<rect x="3" y="11" width="18" height="2"/>'), shape('<path d="M3 11h12V7l6 5-6 5v-4H3z"/>'), shape('<path d="M4 18 18 4l2 2L6 20z"/>')], page: page('Lines') },
        { id: 'icons', label: 'Icons', count: 1000, previews: [CI, SQ, TR], page: page('Icons') },
        { id: 'stickers', label: 'Stickers', count: 96, previews: () => Promise.resolve([TR, CI, SQ]), page: page('Stickers') },
        { id: 'season', label: 'Christmas & winter', count: 187, previews: [TR, CI, SQ], feature: true, page: page('Christmas') },
        { id: 'emoji', label: 'Emoji', count: 300, previews: [CI, CI, CI], page: page('Emoji') },
        { id: 'frames', label: 'Photo frames', count: 24, previews: [SQ, SQ, SQ], page: page('Frames') }
      ]);
      const ed = pk.section(body, { title: 'Adjust' });
      window.__pkSeg = pk.seg(ed, [{ id: 'adjust', label: 'Adjust' }, { id: 'filters', label: 'Filters' }, { id: 'looks', label: 'Looks' }], { label: 'Edit photo', onChange: (v) => { window.__pkSegV = v; } });
      window.__pkSl = pk.slider(ed, { label: 'Brightness', min: -100, max: 100, value: 20, center: true, onInput: (v) => { window.__pkSlV = v; } });
      pk.slider(ed, { label: 'Size', min: 1, max: 200, value: 40, unit: ' px' });
      pk.swatches(ed, ['#1D1D1F', '#FFFFFF', '#C8102E', '#0B6E4F', '#1C3F94', '#E9B44C', '#F2E8DC', '#6E56CF', '#FF7A59', '#00A6A6', '#FFD166', '#EF476F', '#118AB2', '#073B4C', '#8D99AE', '#2B2D42', '#EDF2F4', '#D90429'], { value: '#1D1D1F', picker: () => {} });
      const ly = pk.section(body, { title: 'Layers' });
      pk.list(ly, [{ name: 'Photo', meta: 'Locked', thumb: 'eye', selected: true, actions: [{ icon: 'eye', label: 'Hide' }, { icon: 'lock', label: 'Unlock', pressed: true }] }, { name: 'Summer sale', meta: 'Text', thumb: 'plus', actions: [{ icon: 'eye', label: 'Hide' }, { icon: 'lock', label: 'Lock' }] }, { name: 'Circle', meta: 'Shape', thumb: 'plus' }], { onReorder: (a, b) => { window.__pkMoved = [a, b]; } });
      const fold = document.createElement('details');
      fold.className = 'le-fold'; fold.setAttribute('data-le-fold', 'pk-more-looks');
      fold.innerHTML = '<summary><span class="le-fold-t">More options</span></summary><div class="sx-grid sx-grid-3"><button class="sx-tile">A</button><button class="sx-tile">B</button><button class="sx-tile">C</button></div>';
      body.appendChild(fold);
      pk.empty(body, { q: 'unicron', suggest: ['unicorn', 'horse', 'star'], onSuggest: (w) => { window.__pkSug = w; } });
      for (let i = 0; i < 8; i++) { const p = document.createElement('p'); p.className = 'sx-note'; p.textContent = 'Filler row ' + i; body.appendChild(p); }
      pk.footer(body, { label: 'Download', onClick: () => { window.__pkDl = 1; } }, { label: 'Share' });
    }
  };
}
async function kit(h, browser, base, vp) {
  const page = await h.studioWithSample(browser, base, vp || 'desktop');
  await page.waitForFunction(() => window.LE && LE.pk && LE.pk.version);
  await page.evaluate(registerKit);
  await h.openPanel(page, 'pkkit');
  await page.waitForSelector('#sx-panel-body .pk-tiles');
  return page;
}
/* The sticky region at the top of the panel body: its box against the body's inner box, and what shows along its edges. */
function stickyAudit() {
  const body = document.getElementById('sx-panel-body');
  const st = [...body.querySelectorAll(':scope > .sx-sticky, :scope > .pk-sticky, :scope > .pk-page.is-top > .pk-sticky, :scope > .pk-page.is-top > .sx-sticky')].find((n) => n.getClientRects().length);
  if (!st) return { none: true };
  const br = body.getBoundingClientRect(), sr = st.getBoundingClientRect();
  const inner = { left: br.left + body.clientLeft, right: br.left + body.clientLeft + body.clientWidth, top: br.top + body.clientTop };
  const bad = [];
  /* Sample the region's top band, both side edges and its bottom edge: everything hit belongs to the region. */
  const xs = [inner.left + 1, inner.left + 6, (inner.left + inner.right) / 2, inner.right - 6, inner.right - 1];
  const ys = [sr.top + 1, sr.top + sr.height / 2, sr.bottom - 1];
  /* Panel chrome over the edge (the resize handle) is not content; anything of the body's own is. */
  ys.forEach((y) => xs.forEach((x) => { const n = document.elementFromPoint(x, y); if (n && body.contains(n) && !st.contains(n)) bad.push(Math.round(x - inner.left) + ',' + Math.round(y - sr.top) + ' ' + n.tagName.toLowerCase() + '.' + String(n.className).split(' ')[0]); }));
  const cs = getComputedStyle(st);
  const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 1; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? +p[3] : 1; };
  return {
    width: Math.round(sr.width), inner: Math.round(inner.right - inner.left), dl: Math.round(sr.left - inner.left), dr: Math.round(inner.right - sr.right),
    gapTop: Math.round(sr.top - inner.top), scrolled: st.classList.contains('is-scrolled'), shadow: cs.boxShadow, bgAlpha: alpha(cs.backgroundColor),
    blur: (cs.backdropFilter || cs.webkitBackdropFilter || 'none'), bad, scrollTop: body.scrollTop
  };
}

cases['sticky region: full-bleed, opaque, nothing shows above or beside it after scrolling; .is-scrolled toggles'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  let a = await page.evaluate(stickyAudit);
  h.assert(a.width === a.inner && a.dl === 0 && a.dr === 0, 'the region spans the body\'s inner width: ' + JSON.stringify(a));
  h.assert(!a.scrolled && a.shadow === 'none', 'no hairline at rest: ' + JSON.stringify(a));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 300; });
  await page.waitForTimeout(350);
  a = await page.evaluate(stickyAudit);
  h.assert(a.scrollTop >= 300, 'the body scrolled: ' + a.scrollTop);
  h.assert(a.gapTop <= 0, 'stuck flush under the header (no strip above it): ' + a.gapTop);
  h.assert(a.scrolled && /inset/.test(a.shadow), 'hairline and shadow once scrolled: ' + a.shadow);
  h.assert(a.bgAlpha === 1 && a.blur === 'none', 'opaque, never blurred: ' + a.bgAlpha + ' ' + a.blur);
  h.assert(!a.bad.length, 'only the region shows along its edges: ' + a.bad.slice(0, 5).join('; '));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 0; });
  await page.waitForTimeout(350);
  h.assert(!(await page.evaluate(stickyAudit)).scrolled, '.is-scrolled clears back at the top');
  /* The real Elements panel (its own .sx-sticky) gets the same region. */
  await h.openPanel(page, 'elements');
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 300; });
  await page.waitForTimeout(400);
  a = await page.evaluate(stickyAudit);
  h.assert(!a.none && a.width === a.inner && a.gapTop <= 0 && a.scrolled && !a.bad.length, 'Elements: ' + JSON.stringify(a));
  /* A panel with no sticky region: the header carries the hairline once scrolled. */
  await h.openPanel(page, 'settings');
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 200; });
  await page.waitForTimeout(350);
  h.assert(await page.evaluate(() => document.getElementById('sx-panel-head').classList.contains('is-scrolled')), 'header hairline when there is no sticky region');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['every theme, light and dark: the region is the panel\'s solid colour and shows its hairline only when scrolled'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  await page.evaluate(() => { document.startViewTransition = undefined; });
  const bad = [];
  for (const skin of SKINS) for (const mode of ['light', 'dark']) {
    await page.evaluate(([k, m]) => { window.LE.appearance.setSkin(k); document.documentElement.setAttribute('data-theme', m); const b = document.getElementById('sx-panel-body'); b.scrollTop = 0; }, [skin, mode]);
    await page.waitForTimeout(400);
    const rest = await page.evaluate(stickyAudit);
    await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 320; });
    await page.waitForTimeout(250);
    const a = await page.evaluate(stickyAudit);
    const tag = skin + ' ' + mode + ': ';
    if (rest.scrolled || rest.shadow !== 'none') bad.push(tag + 'hairline at rest ' + rest.shadow);
    if (a.width !== a.inner || a.dl || a.dr) bad.push(tag + 'not full-bleed ' + a.width + '/' + a.inner);
    if (a.gapTop > 0) bad.push(tag + 'gap above ' + a.gapTop);
    if (!a.scrolled) bad.push(tag + 'no scrolled state');
    if (a.bgAlpha !== 1 || a.blur !== 'none') bad.push(tag + 'see-through ' + a.bgAlpha + ' ' + a.blur);
    if (a.bad.length) bad.push(tag + 'shows through: ' + a.bad.slice(0, 3).join('; '));
  }
  h.assert(!bad.length, bad.slice(0, 8).join('\n'));
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['drill-in: Back chevron and title, parent scroll kept, Alt+Left and the chevron go back, focus returns to the tile'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 140; });
  await page.waitForTimeout(150);
  const before = await page.evaluate(() => document.getElementById('sx-panel-body').scrollTop);
  await page.locator('#sx-panel-body .pk-tile[data-id="icons"]').click();
  await page.waitForSelector('#sx-panel-body > .pk-page.is-top');
  let s = await page.evaluate(() => ({
    title: document.querySelector('#sx-panel-head h2').textContent, back: !!document.querySelector('#sx-panel-head .pk-back'),
    label: (document.querySelector('#sx-panel-head .pk-back') || {}).getAttribute && document.querySelector('#sx-panel-head .pk-back').getAttribute('aria-label'),
    focus: document.activeElement && document.activeElement.classList.contains('pk-back'), depth: LE.pk.depth(document.getElementById('sx-panel-body')),
    rootHidden: getComputedStyle(document.querySelector('#sx-panel-body > .pk-tiles, #sx-panel-body > .pk-sec')).display === 'none',
    search: document.querySelector('#sx-panel-body > .pk-page .pk-sticky input').placeholder, top: document.getElementById('sx-panel-body').scrollTop
  }));
  h.assert(s.title === 'Icons' && s.back && s.depth === 1, 'drilled page: ' + JSON.stringify(s));
  h.assert(s.label === 'Back to Elements', 'Back names where it goes: ' + s.label);
  h.assert(s.focus, 'focus on Back');
  h.assert(s.rootHidden && s.top === 0, 'the root is hidden, the page starts at its top');
  h.assert(s.search === 'Search icons', 'search scoped to the page: ' + s.search);
  /* The page's own sticky region is full-bleed too. */
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 200; });
  await page.waitForTimeout(300);
  const a = await page.evaluate(stickyAudit);
  h.assert(a.width === a.inner && a.scrolled && !a.bad.length, 'page region: ' + JSON.stringify(a));
  /* Alt+Left from anywhere in the panel goes back. */
  await page.locator('#sx-panel-body > .pk-page .pk-cell').first().focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ title: document.querySelector('#sx-panel-head h2').textContent, back: !!document.querySelector('#sx-panel-head .pk-back'), top: document.getElementById('sx-panel-body').scrollTop, page: !!document.querySelector('#sx-panel-body > .pk-page'), focus: document.activeElement && document.activeElement.getAttribute('data-id') }));
  h.assert(s.title === 'Elements' && !s.back && !s.page, 'back at the root: ' + JSON.stringify(s));
  h.assert(Math.abs(s.top - before) <= 1, 'the parent\'s scroll position is kept: ' + s.top + ' vs ' + before);
  h.assert.equal(s.focus, 'icons', 'focus returns to the tile that opened the page');
  /* Two levels, then the header chevron. */
  await page.locator('#sx-panel-body .pk-tile[data-id="shapes"]').click();
  await page.evaluate(() => LE.pk.drill(document.getElementById('sx-panel-body'), { title: 'Circles', render(pg) { pg.appendChild(document.createTextNode('Circles')); } }));
  h.assert.equal(await page.evaluate(() => LE.pk.depth(document.getElementById('sx-panel-body'))), 2, 'two levels deep');
  await page.locator('#sx-panel-head .pk-back').click();
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-head h2').textContent), 'Shapes', 'back one level');
  await page.locator('#sx-panel-head .pk-back').click();
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-head h2').textContent), 'Elements', 'back to the root');
  /* A re-render drops the page stack cleanly. */
  await page.locator('#sx-panel-body .pk-tile[data-id="emoji"]').click();
  await page.evaluate(() => window.LEStudio.renderPanel());
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => !document.querySelector('#sx-panel-body.pk-drilled') && !document.querySelector('#sx-panel-head .pk-back') && LE.pk.depth(document.getElementById('sx-panel-body')) === 0), 're-render resets the drill state');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['page stack: three levels deep, scroll kept per level, Esc and Backspace go back, path, popTo, announcements, shelves'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  const body = () => document.getElementById('sx-panel-body');
  /* A page whose content is tall enough to scroll, with a way to push the next level. */
  await page.evaluate(() => {
    window.__tall = (name, next) => ({ id: name.toLowerCase(), title: name, search: { placeholder: 'Search ' + name.toLowerCase() }, render(pg, api) {
      for (let i = 0; i < 40; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tst-row'; b.textContent = name + ' ' + i; b.style.cssText = 'display:block;width:100%;height:40px'; if (next) b.onclick = () => api.push(window.__tall(next)); pg.appendChild(b); }
    } });
  });
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 120; });
  await page.evaluate(() => LE.pk.stack(document.getElementById('sx-panel-body')).push(window.__tall('Illustrations', 'Open Peeps')));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 300; });
  await page.evaluate(() => { const r = document.querySelectorAll('#sx-panel-body > .pk-page.is-top .tst-row')[10]; r.focus({ preventScroll: true }); r.click(); });
  /* the third level is pushed by the second page's own api.push */
  await page.evaluate(() => { const top = LE.pk.stack(document.getElementById('sx-panel-body')).top(); top.push(window.__tall('Sitting')); });
  let s = await page.evaluate(() => { const st = LE.pk.stack(document.getElementById('sx-panel-body')); return { depth: st.depth(), path: st.path(), ids: st.ids(), title: document.querySelector('#sx-panel-head h2').textContent, back: document.querySelector('#sx-panel-head .pk-back').getAttribute('aria-label'), pages: document.querySelectorAll('#sx-panel-body > .pk-page').length, shown: [...document.querySelectorAll('#sx-panel-body > .pk-page')].filter((p) => p.getClientRects().length).length }; });
  h.assert.equal(s.depth, 3, 'three levels: ' + JSON.stringify(s));
  h.assert.equal(s.path.join(' › '), 'Elements › Illustrations › Open Peeps › Sitting', 'path');
  h.assert.equal(s.ids.join(','), 'illustrations,open peeps,sitting', 'ids');
  h.assert(s.title === 'Sitting' && s.back === 'Back to Open Peeps', 'header: ' + JSON.stringify(s));
  h.assert(s.pages === 3 && s.shown === 1, 'only the top page shows');
  await page.waitForTimeout(200);
  h.assert(/Sitting, in Open Peeps/.test(await page.evaluate(() => document.querySelector('#sx-panel-body .pk-live').textContent)), 'screen readers hear the new page and where it is');
  /* Esc with focus on a row (not typing) goes back one level; the level keeps its scroll. */
  await page.locator('#sx-panel-body > .pk-page.is-top .tst-row').first().focus();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  s = await page.evaluate(() => ({ depth: LE.pk.depth(document.getElementById('sx-panel-body')), title: document.querySelector('#sx-panel-head h2').textContent, top: document.getElementById('sx-panel-body').scrollTop, focus: document.activeElement.textContent }));
  h.assert(s.depth === 2 && s.title === 'Open Peeps', 'Esc: back one level: ' + JSON.stringify(s));
  /* Backspace (not in a field) goes back too, to Illustrations at the place it was scrolled to. */
  await page.locator('#sx-panel-body > .pk-page.is-top .tst-row').first().focus();
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(150);
  s = await page.evaluate(() => ({ depth: LE.pk.depth(document.getElementById('sx-panel-body')), title: document.querySelector('#sx-panel-head h2').textContent, top: document.getElementById('sx-panel-body').scrollTop, focus: document.activeElement.textContent }));
  h.assert(s.depth === 1 && s.title === 'Illustrations', 'Backspace: back: ' + JSON.stringify(s));
  h.assert(Math.abs(s.top - 300) <= 2, 'Illustrations kept its scroll: ' + s.top);
  h.assert.equal(s.focus, 'Illustrations 10', 'focus returns to the row that opened the next level');
  /* Typing Backspace in the page's search edits the text, never goes back. */
  await page.locator('#sx-panel-body > .pk-page.is-top .pk-search input').fill('ab');
  await page.keyboard.press('Backspace');
  h.assert.equal(await page.evaluate(() => LE.pk.depth(document.getElementById('sx-panel-body'))), 1, 'Backspace in a field types');
  /* Esc clears the search, a second Esc on the empty search leaves the page. */
  await page.keyboard.press('Escape');
  h.assert.equal(await page.locator('#sx-panel-body > .pk-page.is-top .pk-search input').inputValue(), '', 'Esc clears');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  s = await page.evaluate(() => ({ depth: LE.pk.depth(document.getElementById('sx-panel-body')), top: document.getElementById('sx-panel-body').scrollTop, panel: window.LEStudio.S.panel }));
  h.assert(s.depth === 0 && s.panel === 'pkkit', 'second Esc: back at the root, the panel stays open: ' + JSON.stringify(s));
  h.assert(Math.abs(s.top - 120) <= 2, 'the root kept its scroll: ' + s.top);
  /* popTo jumps several levels at once. */
  await page.evaluate(() => { const st = LE.pk.stack(document.getElementById('sx-panel-body')); st.push(window.__tall('A')); st.push(window.__tall('B')); st.push(window.__tall('C')); st.popTo(1); });
  s = await page.evaluate(() => ({ depth: LE.pk.depth(document.getElementById('sx-panel-body')), title: document.querySelector('#sx-panel-head h2').textContent, pages: document.querySelectorAll('#sx-panel-body > .pk-page').length }));
  h.assert(s.depth === 1 && s.title === 'A' && s.pages === 1, 'popTo(1): ' + JSON.stringify(s));
  await page.evaluate(() => LE.pk.stack(document.getElementById('sx-panel-body')).reset());
  /* A shelf: previews drawn when seen, See all pushes its page; a small set expands in place. */
  await page.evaluate(() => {
    const b = document.getElementById('sx-panel-body');
    const cell = (t) => { const n = document.createElement('button'); n.type = 'button'; n.className = 'tst-cell'; n.textContent = t; return n; };
    LE.pk.shelf(b, { id: 'peeps', title: 'Open Peeps', count: 49, preview: (box, max) => { window.__max = max; for (let i = 0; i < max; i++) box.appendChild(cell('P' + i)); }, page: window.__tall('Open Peeps') });
    LE.pk.shelf(b, { id: 'qr', title: 'QR codes', count: 2, preview: (box) => { box.appendChild(cell('QR')); }, expand: (box) => { box.appendChild(cell('QR sticker')); } });
    b.scrollTop = b.scrollHeight;
  });
  await page.waitForFunction(() => document.querySelectorAll('[data-pk-shelf="peeps"] .tst-cell').length >= 3);
  const sh = await page.evaluate(() => ({ n: document.querySelectorAll('[data-pk-shelf="peeps"] .tst-cell').length, max: window.__max, label: document.querySelector('[data-pk-shelf="peeps"] .pk-shelf-more').getAttribute('aria-label') }));
  h.assert(sh.n === sh.max && sh.max >= 3 && sh.max <= 4, '3 or 4 previews: ' + JSON.stringify(sh));
  h.assert.equal(sh.label, 'See all Open Peeps', 'See all names its row');
  await page.locator('[data-pk-shelf="qr"] .pk-shelf-more').click();
  s = await page.evaluate(() => ({ exp: document.querySelector('[data-pk-shelf="qr"] .pk-shelf-more').getAttribute('aria-expanded'), text: document.querySelector('[data-pk-shelf="qr"] .pk-shelf-more').textContent, all: !!document.querySelector('[data-pk-shelf="qr"] .pk-shelf-all .tst-cell'), depth: LE.pk.depth(document.getElementById('sx-panel-body')) }));
  h.assert(s.exp === 'true' && /Show less/.test(s.text) && s.all && s.depth === 0, 'a small set expands in place: ' + JSON.stringify(s));
  await page.locator('[data-pk-shelf="peeps"] .pk-shelf-more').click();
  h.assert.equal(await page.evaluate(() => LE.pk.path(document.getElementById('sx-panel-body')).join(' › ')), 'Elements › Open Peeps', 'See all pushes the page');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['page stack on a phone: a swipe to the right goes back, a vertical drag or a sideways row does not'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base, 'phone');
  const swipe = (sel, dx, dy) => page.evaluate(([s, x, y]) => {
    const t = document.querySelector(s), r = t.getBoundingClientRect(), x0 = r.left + 20, y0 = r.top + 10;
    const mk = (cx, cy) => new Touch({ identifier: 1, target: t, clientX: cx, clientY: cy });
    t.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x0, y0)], changedTouches: [mk(x0, y0)] }));
    for (let i = 1; i <= 6; i++) t.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [mk(x0 + x * i / 6, y0 + y * i / 6)], changedTouches: [mk(x0 + x * i / 6, y0 + y * i / 6)] }));
    t.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x0 + x, y0 + y)] }));
  }, [sel, dx, dy]);
  await page.evaluate(() => LE.pk.drill(document.getElementById('sx-panel-body'), { title: 'Shapes', render(pg) { pg.innerHTML = '<div class="tst-row" style="height:60px">Row</div><div class="pk-chips is-scroll tst-chips" style="display:flex;overflow-x:auto">' + Array.from({ length: 20 }, (_, i) => '<button class="pk-chip" style="flex:none;width:90px">C' + i + '</button>').join('') + '</div>'; } }));
  await swipe('#sx-panel-body > .pk-page .tst-row', 10, 120);
  h.assert.equal(await page.evaluate(() => LE.pk.depth(document.getElementById('sx-panel-body'))), 1, 'a vertical drag scrolls, it does not go back');
  await swipe('#sx-panel-body > .pk-page .tst-chips .pk-chip', 160, 4);
  h.assert.equal(await page.evaluate(() => LE.pk.depth(document.getElementById('sx-panel-body'))), 1, 'a row that scrolls sideways keeps the gesture');
  await swipe('#sx-panel-body > .pk-page .tst-row', 140, 8);
  await page.waitForTimeout(100);
  h.assert.equal(await page.evaluate(() => LE.pk.depth(document.getElementById('sx-panel-body'))), 0, 'a swipe to the right goes back');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['segmented tabs, chips, slider, swatches, search: keyboard and states'] =async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  /* Segments: roles, arrow keys wrap, Home / End, the thumb follows. */
  const seg = page.locator('#sx-panel-body .pk-seg');
  h.assert.equal(await seg.getAttribute('role'), 'tablist', 'a tablist');
  await seg.locator('[role="tab"][aria-selected="true"]').focus();
  await page.keyboard.press('ArrowRight');
  let r = await page.evaluate(() => ({ v: window.__pkSegV, f: document.activeElement.textContent, i: getComputedStyle(document.querySelector('.pk-seg')).getPropertyValue('--i').trim(), tabs: [...document.querySelectorAll('.pk-seg [role=tab]')].map((b) => b.tabIndex).join() }));
  h.assert(r.v === 'filters' && r.f === 'Filters' && r.i === '1' && r.tabs === '-1,0,-1', 'Right moves and selects: ' + JSON.stringify(r));
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  h.assert.equal(await page.evaluate(() => window.__pkSegV), 'looks', 'Left wraps to the last');
  await page.keyboard.press('Home');
  h.assert.equal(await page.evaluate(() => window.__pkSegV), 'adjust', 'Home');
  const segBox = await page.evaluate(() => [...document.querySelectorAll('.pk-seg [role=tab]')].map((b) => Math.round(b.getBoundingClientRect().width)));
  h.assert(Math.max(...segBox) - Math.min(...segBox) <= 1, 'equal segments: ' + segBox);
  /* Chips: 28 px on desktop, one pressed, a sideways row with a fade at the edge that has more. */
  r = await page.evaluate(() => { const c = document.querySelector('.pk-chips'); const b = c.querySelector('.pk-chip'); return { h: Math.round(b.getBoundingClientRect().height), on: c.querySelectorAll('[aria-pressed="true"]').length, fade: c.classList.contains('sx-fade-r'), scroll: c.scrollWidth > c.clientWidth }; });
  h.assert(r.h === 28 && r.on === 1, 'chips: ' + JSON.stringify(r));
  h.assert(!r.scroll || r.fade, 'a row with more shows the fade');
  /* Slider: editable value, Shift+Arrow by 10, double-click resets, centre detent class. */
  const sl = page.locator('#sx-panel-body .pk-slider').first();
  h.assert.equal(await sl.locator('.pk-slider-v').inputValue(), '+20', 'value shown with its sign');
  await sl.locator('input[type=range]').focus();
  await page.keyboard.press('Shift+ArrowRight');
  h.assert.equal(await page.evaluate(() => window.__pkSl.value()), 30, 'Shift+Right adds 10');
  await sl.locator('.pk-slider-v').fill('-45');
  await sl.locator('.pk-slider-v').press('Enter');
  h.assert.equal(await page.evaluate(() => window.__pkSl.value()), -45, 'typed value commits');
  await sl.locator('label').dblclick();
  h.assert.equal(await page.evaluate(() => window.__pkSl.value()), 0, 'double-click resets to the centre');
  /* Swatches: at most 16 visible, "More colours" reveals the rest. */
  r = await page.evaluate(() => ({ vis: [...document.querySelectorAll('.pk-swatches .pk-sw')].filter((s) => s.getClientRects().length).length }));
  h.assert(r.vis <= 16, 'at most 16 swatches visible: ' + r.vis);
  await page.locator('.pk-sw-more').click();
  h.assert(await page.evaluate(() => [...document.querySelectorAll('.pk-swatches .pk-sw')].filter((s) => s.getClientRects().length).length > 16), 'More colours shows the rest');
  /* Search: clear button while there is text; Esc clears, Esc again leaves; no "i" inside. */
  const input = page.locator('#sx-panel-body .pk-search input');
  await input.fill('star');
  await page.waitForTimeout(200);
  h.assert.equal(await page.evaluate(() => window.__pkQ), 'star', 'results follow typing (debounced)');
  h.assert(await page.locator('#sx-panel-body .pk-search .pk-search-x').isVisible(), 'clear button while it has text');
  await input.press('Escape');
  h.assert.equal(await input.inputValue(), '', 'Esc clears');
  h.assert(await page.evaluate(() => document.activeElement.matches('.pk-search input')), 'still in the field');
  await input.press('Escape');
  h.assert(await page.evaluate(() => !document.activeElement.matches('.pk-search input')), 'second Esc leaves');
  await page.locator('#sx-panel-body').click({ position: { x: 200, y: 600 } }).catch(() => {});
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('/');
  h.assert(await page.evaluate(() => document.activeElement.matches('#sx-panel-body input[type=search]')), '"/" focuses the panel\'s search');
  const box = await page.evaluate(() => Math.round(document.querySelector('.pk-search input').getBoundingClientRect().height));
  h.assert.equal(box, 36, 'search is 36 px on desktop');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['no help "i" inside a filled button or a search field; their help ids stay'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.waitForFunction(() => window.LE && LE.panelux && LE.panelux.entries().length > 100, null, { timeout: 20000 });
  for (const id of ['text', 'design', 'elements', 'uploads', 'export']) {
    await h.openPanel(page, id);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const vis = (n) => n.getClientRects().length && getComputedStyle(n).display !== 'none';
      return {
        field: [...document.querySelectorAll('#sx-panel-body .sx-search .le-help-i, #sx-panel-body .pk-search .le-help-i')].filter(vis).length,
        filled: [...document.querySelectorAll('#sx-panel-body .btn-primary .le-help-i, #sx-panel-body .btn-gold .le-help-i, #sx-foot .btn-gold .le-help-i')].filter(vis).length
      };
    });
    h.assert(r.field === 0, id + ': an "i" inside a search field');
    h.assert(r.filled === 0, id + ': an "i" inside a filled button');
  }
  /* A two-word section title keeps its space when its last word carries the "i" ("Grainy gradients", not "Grainygradients"),
     and the "i" sits snug after the word. */
  const gap = await page.evaluate(() => {
    const host = document.createElement('div');
    host.className = 'sx-sec-head';
    host.innerHTML = '<h3>Grainy <span class="le-help-nb">gradients<span class="le-help-i is-inline" aria-hidden="true"><svg viewBox="0 0 16 16"></svg></span></span></h3>';
    document.getElementById('sx-panel-body').prepend(host);
    const h3 = host.firstChild, rg = document.createRange();
    rg.selectNodeContents(h3.firstChild);
    const first = rg.getBoundingClientRect(), nb = h3.querySelector('.le-help-nb'), word = document.createRange();
    word.selectNodeContents(nb.firstChild);
    const w = word.getBoundingClientRect(), i = nb.querySelector('.le-help-i').getBoundingClientRect();
    const firstWord = document.createRange(); firstWord.setStart(h3.firstChild, 0); firstWord.setEnd(h3.firstChild, 6);
    const out = { space: Math.round(w.left - firstWord.getBoundingClientRect().right), snug: Math.round(i.left - w.right) };
    host.remove();
    return out;
  });
  h.assert(gap.space >= 2, 'the space before the last word survives: ' + JSON.stringify(gap));
  h.assert(gap.snug >= 0 && gap.snug <= 10, 'the "i" sits snug after the word: ' + JSON.stringify(gap));
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['tokens, toast, popover menu and bottom sheet'] = async ({ browser, base, h }) => {
  const page = await kit(h, browser, base);
  const t = await page.evaluate(() => ['--pk-pad', '--pk-dur-fast', '--pk-dur', '--pk-dur-slow', '--pk-sticky-bg', '--pk-scrolled-shadow', '--pk-tile-r', '--pk-section-gap'].map((k) => [k, getComputedStyle(document.documentElement).getPropertyValue(k).trim()]));
  t.forEach(([k, v]) => h.assert(v, k + ' is defined'));
  /* Toast through the studio's own toast, 4 s by default. */
  await page.evaluate(() => LE.pk.toast('Background removed', { action: { label: 'Undo', fn: () => { window.__pkUndo = 1; } } }));
  await page.waitForSelector('#sx-toast.is-on');
  h.assert.equal(await page.locator('#sx-toast .sx-toast-act').textContent(), 'Undo', 'one action');
  const ts = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('sx-toast')); return { r: cs.borderTopLeftRadius, f: cs.fontSize, w: cs.fontWeight }; });
  h.assert(ts.r === '10px' && ts.f === '13px' && ts.w === '560', 'toast type and corners: ' + JSON.stringify(ts));
  /* Popover menu: keyboard, Esc returns focus to the anchor. */
  await page.evaluate(() => { const a = document.querySelector('#sx-panel-head [data-cmd="closePanel"]'); window.__pkAnchor = a; LE.pk.popover(a, LE.pk.menu([{ label: 'Duplicate', kbd: 'Ctrl D' }, { label: 'Bring forward', kbd: 'Ctrl ]' }, { sep: true }, { label: 'Delete', kbd: 'Del', danger: true, onClick: () => { window.__pkDel = 1; } }])); });
  await page.waitForSelector('.pk-pop.is-on');
  h.assert(await page.evaluate(() => document.activeElement.textContent.indexOf('Duplicate') === 0), 'focus on the first row');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  h.assert(await page.evaluate(() => document.activeElement.textContent.indexOf('Delete') === 0), 'arrows move (separator skipped)');
  /* offsetHeight: the layout height, not the box mid-way through the popover's scale-in. */
  const rowH = await page.evaluate(() => document.querySelector('.pk-menu-row').offsetHeight);
  h.assert.equal(rowH, 32, 'menu rows are 32 px on desktop');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => !document.querySelector('.pk-pop') && document.activeElement === window.__pkAnchor), 'Esc closes and returns focus');
  /* Bottom sheet: opens at half, Esc closes it. */
  await page.evaluate(() => { const d = document.createElement('div'); d.textContent = 'Your designs'; window.__pkSheet = LE.pk.sheet(d, { title: 'Your designs' }); });
  await page.waitForSelector('.pk-sheet-wrap.is-on');
  await page.waitForTimeout(400);
  const sh = await page.evaluate(() => { const r = document.querySelector('.pk-sheet').getBoundingClientRect(); return { h: Math.round(r.height), vh: innerHeight, grip: Math.round(document.querySelector('.pk-sheet-grip').getBoundingClientRect().width), head: Math.round(document.querySelector('.pk-sheet .pk-head').getBoundingClientRect().height) }; });
  h.assert(Math.abs(sh.h - Math.round(sh.vh * 0.56)) <= 2 && sh.grip === 36 && sh.head === 44, 'sheet at half with a 36 px grip and a 44 px header: ' + JSON.stringify(sh));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  h.assert(!(await page.$('.pk-sheet-wrap')), 'Esc closes the sheet');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['phones (390 and 360): the kit fits the sheet, nothing scrolls sideways, touch sizes'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await kit(h, browser, base, vp);
    const r = await page.evaluate(() => {
      const b = document.getElementById('sx-panel-body');
      const chip = document.querySelector('.pk-chip').getBoundingClientRect(), seg = document.querySelector('.pk-seg [role=tab]').getBoundingClientRect(), field = document.querySelector('.pk-search input');
      return { over: b.scrollWidth - b.clientWidth, chip: Math.round(chip.height), seg: Math.round(seg.height), field: Math.round(field.getBoundingClientRect().height), font: getComputedStyle(field).fontSize, head: Math.round(document.getElementById('sx-panel-head').getBoundingClientRect().height) };
    });
    h.assert(r.over <= 0, vp + ': panel scrolls sideways by ' + r.over);
    h.assert(r.chip >= 36 && r.seg >= 36 && r.field >= 40 && r.font === '16px', vp + ': touch sizes ' + JSON.stringify(r));
    h.assert(r.head >= 44, vp + ': sheet header ' + r.head);
    await page.evaluate(() => window.LEStudio.sheet('full'));
    await page.waitForTimeout(400);
    await page.locator('#sx-panel-body .pk-tile[data-id="icons"]').tap();
    await page.waitForSelector('#sx-panel-body > .pk-page.is-top');
    await page.waitForTimeout(450);   /* after the 24 px slide-in */
    h.assert(await page.evaluate(() => document.getElementById('sx-panel-body').scrollWidth <= document.getElementById('sx-panel-body').clientWidth), vp + ': drilled page fits');
    h.assert(await h.noOverflow(page), vp + ': the page does not scroll sideways');
    h.assert.noErrors(page, [/Failed to load resource/]);
    await page.context().close();
  }
};

module.exports = cases;

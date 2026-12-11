'use strict';
/* The left side panel never lets an element run past its right edge (docs/PANEL-UX.md: every width from the smallest
   to the largest is a designed state). Walks every rail panel, the panels behind them, their tabs and every Apps view at
   1440, 1280 and 1024 wide and at the narrowest width the panel resizer allows (300 px), with a photo, a text layer
   and a shape selected where a panel follows the selection.

   An element counts as overflowing when, after clipping by its own scrolling or clipping ancestors, its right edge is
   past the panel body's content edge (inside the padding) by more than 8 px and it is not one of the panel's deliberate
   bleeds: a full-width sticky header, footer or chip strip (it starts in the left padding too), or a trailing link
   with a negative right margin. Anything past the visible edge (the scrollbar) always counts. Hidden and fixed
   (popover) elements are skipped; carousels that scroll sideways clip their own items. */
const cases = {};

const MIN_PANEL = 300;   /* le-panel-resize.js KINDS.photo.min */
const RAIL = ['templates', 'elements', 'text', 'photos', 'background', 'photo', 'draw', 'apps', 'layers'];
const MORE = [['design', { tab: 'sizes' }], ['design', { tab: 'history' }], ['adjust'], ['filters'], ['recipes'], ['uploads', { tab: 'stock' }],
  ['export'], ['projects'], ['history'], ['settings'], ['pages'], ['replace'], ['brand'], ['generate'], ['blobs'], ['maps'], ['fields'], ['bulk'],
  ['animate'], ['redact'], ['cutout'], ['fonts'], ['chart'], ['threed'], ['effects'], ['edit'],
  ['elements', { tab: 'icons' }], ['elements', { tab: 'shapes' }], ['elements', { tab: 'lines' }], ['elements', { tab: 'emoji' }], ['elements', { tab: 'stickers' }], ['elements', { tab: 'frames' }], ['elements', { q: 'star' }]];

function measure() {
  const out = [];
  const check = (host) => {
    if (!host) return;
    const hr = host.getBoundingClientRect();
    const cs = getComputedStyle(host);
    const edge = hr.left + host.clientLeft + host.clientWidth;
    const content = edge - (parseFloat(cs.paddingRight) || 0);
    const cl = hr.left + host.clientLeft + (parseFloat(cs.paddingLeft) || 0);
    for (const el of host.querySelectorAll('*')) {
      if (el.closest('.le-resize')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.position === 'fixed') continue;
      let right = r.right, skip = false, inStrip = false;
      for (let p = el.parentElement; p && p !== host; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.position === 'fixed' || ps.display === 'none') { skip = true; break; }
        if (ps.overflowX !== 'visible') {
          const pr = p.getBoundingClientRect();
          const pe = pr.left + p.clientLeft + p.clientWidth;
          right = Math.min(right, pe);
          /* inside a full-bleed strip that scrolls sideways (chip rows): the strip is the unit that must fit */
          if (/auto|scroll/.test(ps.overflowX) && pr.left < cl - 1 && pe <= edge + 1) inStrip = true;
          if (right <= pr.left) { skip = true; break; }
        }
      }
      if (skip) continue;
      const bleed = (r.left < cl - 1 || right < r.right - 0.5 || inStrip) && right <= edge + 1;
      const mr = -(parseFloat(s.marginRight) || 0);
      const optical = mr > 0 && right - content <= mr + 1 && right <= edge + 1;
      if (right > edge + 1 || (right - content > 8 && !bleed && !optical)) {
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
        out.push(el.tagName.toLowerCase() + (cls ? '.' + cls : '') + ' "' + (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 24).replace(/\s+/g, ' ') + '" +' + Math.round(right - content) + 'px');
      }
    }
    if (host.scrollWidth > host.clientWidth + 1) {
      const who = [...host.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > edge + 1).slice(-3)
        .map((e) => e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/).slice(0, 3).join('.') + ' (' + getComputedStyle(e).visibility + ', ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + ')');
      out.push(host.id + ' scrolls sideways by ' + (host.scrollWidth - host.clientWidth) + 'px: ' + who.join(', '));
    }
  };
  const panel = document.getElementById('sx-panel');
  if (!panel || panel.hidden) return out;
  check(document.getElementById('sx-panel-body'));
  check(document.getElementById('sx-panel-head'));
  return out;
}

async function studio(browser, base, w, hh, panelW) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, serviceWorkers: 'block', colorScheme: 'light', deviceScaleFactor: 1 });
  await ctx.addInitScript((pw) => {
    try {
      if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}');
      if (!localStorage.getItem('le-photo-setup')) localStorage.setItem('le-photo-setup', '"seen"');
      if (pw) localStorage.setItem('le-panel-w', String(pw));
    } catch (e) { /* storage blocked */ }
  }, panelW || 0);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.setDefaultTimeout(15000);
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  /* Headless Chromium hides scrollbars; a desktop browser's panel scrollbar takes about 12 px of the narrowest panel.
     Take the same room from the content box so the narrowest case is the one people really see. */
  if (panelW) await page.addStyleTag({ content: '#sx-panel-body { padding-right: calc(var(--pk-pad) + 12px) !important; }' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.evaluate(() => {
    const s = window.LEStudio.scene;
    s.add({ type: 'text', text: 'A heading long enough to need truncating', x: 60, y: 60, w: 420, h: 90, size: 60 });
    s.add({ type: 'shape', shape: 'rect', x: 100, y: 300, w: 200, h: 200, fill: '#3366ff' });
  });
  /* Every module's stylesheet in, as after a long session: a rule in one feature's file that also matches another
     panel's markup (studio-blobs.css once made the Background panel's host a grid) only shows up then. */
  await page.evaluate(async () => { const M = window.LE.modules; for (const m of M.list().filter((x) => x.css)) { try { await M.need(m.id); } catch (e) { /* offline-only module */ } } });
  await page.waitForTimeout(300);
  return page;
}
/* Waits out the 24 px slide of a page that drills in, then measures. */
async function settled(page) {
  await page.waitForFunction(() => !document.querySelector('#sx-panel-body .le-load-wait'), null, { timeout: 15000 }).catch(() => {});
  /* A list that is still laying out (images arriving, a sticky header settling) gets a moment; what is left is real. */
  let m = [];
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(i ? 400 : 450);
    /* a page's 24 px slide that a busy machine has not drawn yet is put at its end: the panel is measured at rest */
    await page.evaluate(() => document.getAnimations().forEach((a) => { const n = a.effect && a.effect.target; if (n && n.closest && n.closest('#sx-panel-body') && isFinite(a.effect.getComputedTiming().endTime)) a.finish(); }));
    m = await page.evaluate(measure);
    if (!m.length) break;
  }
  return m;
}

/* Panels that follow the selection get the layer they are for. */
function selectFor(page, id) {
  return page.evaluate((i) => {
    const s = window.LEStudio.scene, L = s.layers();
    const of = (t) => L.filter((l) => l.type === t)[0];
    const want = /^(photo|adjust|filters|recipes|cutout|redact|apps|effects|edit)$/.test(i) ? of('image') : /^(text|fonts)$/.test(i) ? of('text') : /^elements$/.test(i) ? of('shape') : null;
    if (want) s.select([want.id]);
  }, id);
}

async function walk(page, h, list, tag) {
  const bad = [];
  const note = async (name) => { let m = await page.evaluate(measure); if (m.length) m = await settled(page); if (m.length) bad.push(tag + ' ' + name + ': ' + m.slice(0, 4).join('; ')); };
  for (const [id, opts] of list) {
    const name = id + (opts ? JSON.stringify(opts) : '');
    await selectFor(page, id);
    await h.openPanel(page, id, opts);
    await note(name);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body [role=tab]')].filter((b) => b.offsetParent).length);
    for (let i = 0; i < Math.min(tabs, 8); i++) {
      const lbl = await page.evaluate((n) => { const b = [...document.querySelectorAll('#sx-panel-body [role=tab]')].filter((x) => x.offsetParent)[n]; if (!b) return null; b.click(); return (b.innerText || b.getAttribute('aria-label') || '').trim(); }, i);
      if (lbl == null) break;
      await page.waitForTimeout(250);
      await note(name + ' tab ' + lbl);
    }
  }
  return bad;
}

async function walkApps(page, h, tag) {
  const bad = [];
  await selectFor(page, 'apps');
  await h.openPanel(page, 'apps');
  const apps = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body [data-app]')].map((b) => b.dataset.app));
  h.assert(apps.length >= 10, 'the Apps panel lists its apps: ' + apps.length);
  for (const a of apps) {
    await selectFor(page, 'apps');
    await h.openPanel(page, 'apps', { app: a, back: 'apps' });
    let m = await page.evaluate(measure);
    if (m.length) m = await settled(page);
    if (m.length) bad.push(tag + ' app ' + a + ': ' + m.slice(0, 4).join('; '));
  }
  return bad;
}

const SIZES = [[1440, 900, 0], [1280, 720, 0], [1024, 768, 0], [1280, 720, MIN_PANEL]];
SIZES.forEach(([w, hh, pw]) => {
  const tag = w + 'x' + hh + (pw ? ' at the narrowest panel (' + pw + ' px)' : '');
  cases[tag + ': rail panels and their tabs stay inside the panel'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, w, hh, pw);
    if (pw) h.assert.equal(Math.round(await page.evaluate(() => document.getElementById('sx-panel') && (window.LEStudio.openPanel('text'), document.getElementById('sx-panel').getBoundingClientRect().width))), pw, 'panel width');
    const bad = await walk(page, h, RAIL.map((x) => [x]), tag);
    h.assert(bad.length === 0, 'overflowing: ' + bad.join(' | '));
    await page.context().close();
  };
  cases[tag + ': other panels and sub-views stay inside the panel'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, w, hh, pw);
    const bad = await walk(page, h, MORE, tag);
    h.assert(bad.length === 0, 'overflowing: ' + bad.join(' | '));
    await page.context().close();
  };
  cases[tag + ': every Apps view stays inside the panel'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, w, hh, pw);
    const bad = await walkApps(page, h, tag);
    h.assert(bad.length === 0, 'overflowing: ' + bad.join(' | '));
    await page.context().close();
  };
});

/* Sub-views one tap in, at the narrowest panel and at 1024 wide. */
[[1280, 720, MIN_PANEL], [1024, 768, 0]].forEach(([w, hh, pw]) => {
  const tag = w + 'x' + hh + (pw ? ' at ' + pw + ' px' : '');
  cases[tag + ': Background type views (colour, gradient, photo, pattern, texture) stay inside the panel'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, w, hh, pw);
    await h.openPanel(page, 'background');
    const ids = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .pk-tile[data-id]')].map((b) => b.dataset.id));
    h.assert(ids.length >= 4, 'background types: ' + ids);
    const bad = [];
    for (const id of ids) {
      await h.openPanel(page, 'background');
      await page.locator('#sx-panel-body .pk-tile[data-id="' + id + '"]').click();
      const m = await settled(page);
      if (m.length) bad.push(id + ': ' + m.slice(0, 4).join('; '));
    }
    h.assert(bad.length === 0, 'overflowing: ' + bad.join(' | '));
    await page.context().close();
  };
  cases[tag + ': Resize with the current size marked, and the drill-in lists (See all) stay inside the panel'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, w, hh, pw);
    const bad = [];
    await page.evaluate(() => window.LEStudio.newDesign(1080, 1350, 'Portrait'));
    await page.waitForTimeout(300);
    await h.openPanel(page, 'design', { tab: 'sizes' });
    h.assert(await page.locator('#sx-panel-body .sx-size-mini.is-current').count() > 0, 'a size card is marked current');
    const m = await settled(page);
    if (m.length) bad.push('resize: ' + m.slice(0, 4).join('; '));
    for (const id of ['elements', 'templates', 'photos']) {
      await h.openPanel(page, id);
      const n = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .pk-more')].filter((b) => b.offsetParent).length);
      for (let i = 0; i < Math.min(n, 3); i++) {
        await h.openPanel(page, id);
        await page.evaluate((k) => [...document.querySelectorAll('#sx-panel-body .pk-more')].filter((b) => b.offsetParent)[k].click(), i);
        const mm = await settled(page);
        if (mm.length) bad.push(id + ' see all #' + i + ': ' + mm.slice(0, 4).join('; '));
      }
    }
    h.assert(bad.length === 0, 'overflowing: ' + bad.join(' | '));
    await page.context().close();
  };
});

cases['a pinned panel keeps its contents inside when the selection changes (narrowest width)'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, 1280, 720, MIN_PANEL);
  await selectFor(page, 'text');
  await h.openPanel(page, 'text');
  await page.click('#sx-panel-head [data-cmd="pinPanel"]');
  const L = await h.layers(page);
  for (const t of ['image', 'shape', 'text']) {
    const l = L.filter((x) => x.type === t)[0];
    if (l) await h.select(page, [l.id]);
    await page.waitForTimeout(300);
    const m = await settled(page);
    h.assert(m.length === 0, 'pinned panel with ' + t + ' selected: ' + m.join('; '));
  }
  h.assert.equal(await page.evaluate(() => window.LEStudio.S ? window.LEStudio.S.panel : document.getElementById('sx').getAttribute('data-panel')), 'text', 'the pinned panel stayed');
  await page.context().close();
};

module.exports = cases;

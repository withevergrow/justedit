'use strict';
/* The side panel reads clearly for someone who has never used a design tool (docs/research/studio-panel-makeover-2026-11.md):
   - the app's own labels are never cut short ("Refi…"): they wrap instead, at the widest and the narrowest panel;
   - a group with one or two controls is shown open as a plain section, never behind a click;
   - a fold is a section with a title row that opens it (chevron in that row), not a card with an "Expand" bar and a
     row of option names;
   - Remove background, after a cut-out: the ways to fix it are full-width rows that say what each is for, colours are
     named, and the edge slider says what it does;
   - Expert keeps the same sections, denser (descriptions give way to the controls). */
const cases = {};

const MIN_PANEL = 300;   /* le-panel-resize.js KINDS.photo.min */
const PANELS = ['templates', 'elements', 'text', 'photos', 'background', 'photo', 'draw', 'apps', 'layers', 'adjust', 'filters', 'recipes',
  'export', 'projects', 'history', 'settings', 'pages', 'brand', 'effects', 'edit', 'redact', 'fonts', 'cutout'];

async function studio(browser, base, h, w, hh, panelW) {
  const page = await h.open(browser, base, '/studio/', 'desktop', { viewport: { width: w, height: hh } });
  if (panelW) {
    await page.evaluate((pw) => { localStorage.setItem('le-panel-w', String(pw)); }, panelW);
    await page.reload({ waitUntil: 'networkidle' });
    /* Headless Chromium hides scrollbars; a desktop browser's takes about 12 px of the narrowest panel. */
    await page.addStyleTag({ content: '#sx-panel-body { padding-right: calc(var(--pk-pad) + 12px) !important; }' });
  }
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await page.evaluate(() => {
    const s = window.LEStudio.scene;
    s.add({ type: 'text', text: 'Class trip', x: 60, y: 60, w: 420, h: 90, size: 60 });
    s.add({ type: 'shape', shape: 'rect', x: 100, y: 300, w: 200, h: 200, fill: '#3366ff' });
  });
  await page.waitForTimeout(300);
  return page;
}
function selectFor(page, id) {
  return page.evaluate((i) => {
    const s = window.LEStudio.scene, L = s.layers();
    const of = (t) => L.filter((l) => l.type === t)[0];
    const want = /^(photo|adjust|filters|recipes|cutout|redact|effects|edit)$/.test(i) ? of('image') : /^(text|fonts)$/.test(i) ? of('text') : /^elements$/.test(i) ? of('shape') : null;
    s.select(want ? [want.id] : []);
  }, id);
}
/* A cut-out made by hand, so the panel shows its "after" state without downloading a model. */
async function cutByHand(page) {
  await page.evaluate(async () => {
    const S = window.LEStudio; const im = S.scene.layers().find((l) => l.type === 'image'); S.scene.select([im.id]);
    await window.LEStudioCutout.refine(im.id, { manual: true });
    await new Promise((r) => setTimeout(r, 600));
    window.LEStudioCutout.brush.stroke([[im.x + im.w * 0.2, im.y + im.h * 0.5], [im.x + im.w * 0.6, im.y + im.h * 0.5]], { mode: 'keep', size: 120 });
    await new Promise((r) => setTimeout(r, 200));
    S.modes.leave(S.modes.active(), 'done');
  });
  await page.waitForFunction(() => { const im = window.LEStudio.scene.layers().find((l) => l.type === 'image'); return !!(im && im.cutout); });
}

/* App-written labels that end in an ellipsis: segmented tabs, buttons, chips, action rows, fold titles, card hints. Names
   people or the catalogue give (templates, projects, fonts, layers) are left alone. */
function cutLabels() {
  const body = document.getElementById('sx-panel-body');
  const out = [];
  const sel = '[role="tab"], .pk-seg > button, .sx-seg > button, .btn, .sx-chip, .pk-chip, .sxc-act, .ph-card-h, .sxm-app, .sxev-tile, .le-fold-t, .sx-sec-head h3, .pk-footer > *';
  for (const b of body.querySelectorAll(sel)) {
    if (!b.offsetParent || b.closest('.le-fold-strip')) continue;
    for (const n of [b, ...b.querySelectorAll('span, b, strong, small')]) {
      if (!n.offsetParent || !n.textContent.trim() || n.clientWidth <= 2 || /\ble-(sr|help-sr)\b/.test(n.className)) continue;
      const s = getComputedStyle(n);
      if ((s.overflowX === 'hidden' || s.textOverflow === 'ellipsis') && n.scrollWidth > n.clientWidth + 1) {
        out.push('"' + (n.textContent || '').trim().slice(0, 30) + '" (' + n.clientWidth + ' of ' + n.scrollWidth + ' px)');
        break;
      }
    }
  }
  return [...new Set(out)];
}
/* Folds on screen: what they hold and how they look. */
function folds() {
  return [...document.querySelectorAll('#sx-panel-body details.le-fold')].filter((d) => d.offsetParent && !d.parentElement.closest('details.le-fold')).map((d) => {
    const sum = d.querySelector(':scope > summary');
    const head = sum && sum.querySelector('.le-fold-head');
    const chev = sum && sum.querySelector('.le-fold-chev');
    const t = (sum && (sum.querySelector('.le-fold-t') || sum).textContent || '').trim().split('\n')[0];
    const words = !!d.querySelector('.le-fold-strip.is-words');
    const expand = [...d.querySelectorAll('.le-fold-more')].some((x) => x.offsetParent);
    const cs = getComputedStyle(d);
    return {
      t, n: d.__leN, flat: d.classList.contains('le-fold--flat'), open: d.open, words, expand,
      boxed: parseFloat(cs.borderLeftWidth) > 0 || parseFloat(cs.borderRightWidth) > 0,
      chevInHead: !chev || !chev.offsetParent || !head || head.contains(chev),
      sumFocusable: !!sum && sum.tabIndex >= 0
    };
  });
}

[[1440, 900, 0], [1280, 720, MIN_PANEL]].forEach(([w, hh, pw]) => {
  const tag = w + 'x' + hh + (pw ? ' at the narrowest panel (' + pw + ' px)' : '');
  cases[tag + ': no app-written label in any panel is cut short'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, w, hh, pw);
    const bad = [];
    for (const id of PANELS) {
      await selectFor(page, id);
      await h.openPanel(page, id);
      await page.waitForTimeout(300);
      const m = await page.evaluate(cutLabels);
      if (m.length) bad.push(id + ': ' + m.slice(0, 5).join(', '));
    }
    await cutByHand(page);
    await h.openPanel(page, 'cutout');
    const m = await page.evaluate(cutLabels);
    if (m.length) bad.push('cutout after a cut-out: ' + m.join(', '));
    h.assert(bad.length === 0, 'labels cut short: ' + bad.join(' | '));
    await page.context().close();
  };
});

cases['a group with one or two controls is a plain section; a fold is a row with its chevron, no card, no "Expand", no names strip'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 1440, 900, 0);
  const bad = [];
  let flatSeen = 0, foldSeen = 0;
  for (const id of PANELS) {
    await selectFor(page, id);
    await h.openPanel(page, id);
    await page.waitForTimeout(300);
    for (const f of await page.evaluate(folds)) {
      if (f.n >= 1 && f.n <= 2 && !f.flat) bad.push(id + ' "' + f.t + '" holds ' + f.n + ' and still folds');
      if (f.flat) { flatSeen++; if (!f.open || f.sumFocusable) bad.push(id + ' "' + f.t + '" is flat but ' + (f.open ? 'its title is still a button' : 'closed')); continue; }
      foldSeen++;
      if (f.words) bad.push(id + ' "' + f.t + '" shows a strip of option names');
      if (f.expand) bad.push(id + ' "' + f.t + '" has an Expand bar');
      if (f.boxed) bad.push(id + ' "' + f.t + '" is drawn as a box');
      if (!f.chevInHead) bad.push(id + ' "' + f.t + '" has its chevron outside the title row');
    }
  }
  h.assert(bad.length === 0, bad.join(' | '));
  h.assert(flatSeen >= 2, 'short groups shown as sections: ' + flatSeen);
  h.assert(foldSeen >= 5, 'folds seen: ' + foldSeen);
  /* A short group cannot be closed by a click on its title. */
  await selectFor(page, 'effects');
  await h.openPanel(page, 'effects');
  const flat = page.locator('#sx-panel-body details.le-fold--flat > summary').first();
  await flat.click({ force: true });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => document.querySelector('#sx-panel-body details.le-fold--flat').open), 'a short group stays open when its title is clicked');
  /* A real fold opens from anywhere on its title row, and closes again. */
  await selectFor(page, 'filters');
  await h.openPanel(page, 'filters');
  const det = page.locator('#sx-panel-body details.le-fold.is-card:not(.le-fold--flat)').first();
  const was = await det.evaluate((d) => d.open);
  await det.locator('summary .le-fold-t').click();
  await page.waitForTimeout(450);
  h.assert.equal(await det.evaluate((d) => d.open), !was, 'clicking the title toggles the fold');
  await det.locator('summary .le-fold-chev').click();
  await page.waitForTimeout(450);
  h.assert.equal(await det.evaluate((d) => d.open), was, 'clicking the chevron toggles it back');
  h.assert(page.errors.length === 0, 'console errors: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['Remove background after a cut-out: fixes as full rows with plain hints, named colours, one pressed state'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 1280, 720, MIN_PANEL);
  await cutByHand(page);
  await h.openPanel(page, 'cutout');
  const rows = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxc-tools .sxc-act')].map((b) => {
    const r = b.getBoundingClientRect(), host = b.parentElement.getBoundingClientRect();
    return { name: b.querySelector('b').textContent, hint: b.querySelector('small').textContent, full: r.width >= host.width - 1, h: r.height };
  }));
  h.assert.equal(rows.map((r) => r.name).join(' | '), 'Touch up by hand', 'one main way to fix the edges');
  h.assert(rows.every((r) => r.full && r.hint.length > 8 && r.h >= 44), 'every row is full width, has a hint and a 44 px target: ' + JSON.stringify(rows));
  const more = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxc-ways button')].map((b) => b.textContent.trim() + ':' + (b.getBoundingClientRect().height >= 40)));
  h.assert.equal(more.join(' | '), 'Draw a box:true | Outline or colour:true | Bigger view:true', 'the other ways, one line under it');
  const named = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sx-chip-color[aria-label]')].map((b) => b.getAttribute('aria-label')).filter((l) => !/more/i.test(l)));
  h.assert(named.length >= 6 && named.every((l) => !/#/.test(l)), 'colours are named: ' + named.join(', '));
  h.assert(await page.locator('#sx-panel-body', { hasText: 'Soften the edge' }).count() === 1, 'the edge slider says what it does');
  h.assert.equal(await page.locator('#sx-panel-body .sxc-redo .sxc-matte input').count(), 1, 'soft edges sits with the run-again choices');
  /* Touch up: the row shows it is on, and a second click leaves. */
  await page.click('.sxc-refine');
  await page.waitForFunction(() => document.querySelector('.sxc-refine') && document.querySelector('.sxc-refine').getAttribute('aria-pressed') === 'true');
  h.assert(await page.locator('.sxc-refine .sxc-act-on').isVisible(), 'the pressed row says On');
  await page.click('.sxc-refine');
  await page.waitForFunction(() => document.querySelector('.sxc-refine') && document.querySelector('.sxc-refine').getAttribute('aria-pressed') === 'false');
  h.assert(page.errors.length === 0, 'console errors: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['Expert keeps the same sections, denser: fold descriptions give way'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 1440, 900, 0);
  await selectFor(page, 'text');
  await h.openPanel(page, 'text');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-panel-body details.le-fold:not([open]) .le-fold-d')].some((d) => d.textContent.trim()), null, { timeout: 10000 });
  const desc = () => page.evaluate(() => [...document.querySelectorAll('#sx-panel-body details.le-fold:not([open]) .le-fold-d')].filter((d) => d.textContent.trim()).map((d) => getComputedStyle(d).display));
  const simple = await desc();
  h.assert(simple.length > 0 && simple.every((v) => v !== 'none'), 'Simple shows what a closed fold holds: ' + simple);
  await page.evaluate(() => document.querySelector('.sx').classList.add('is-expert'));
  const expert = await desc();
  h.assert(expert.every((v) => v === 'none'), 'Expert hides the descriptions: ' + expert);
  await page.context().close();
};

module.exports = cases;

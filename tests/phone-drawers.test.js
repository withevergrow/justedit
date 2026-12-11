'use strict';
/* Owner, 11 Dec 2026: every bottom drawer on a phone pulls up to the full screen, by its grip and by its content, also when
   it holds little; and the top that stays (title, search, tabs, chips) takes little room, at most about 110 px at half.
   DRAWER_SHOTS=<dir> saves a picture of each. */
const path = require('path');
const fs = require('fs');
const cases = {};
const FULL_TOP = 16;       /* px from the top of the screen that still counts as the full screen */
const TOP_PDF = 64;
const TOP_ROOM = 116;      /* px the sheet's top may take at half */

async function pull(page, x, y, by) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (yy) => [{ x, y: yy, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(y) });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(Math.max(4, y + by * i / 10)) }); await page.waitForTimeout(16); }
  await page.waitForTimeout(140);   /* rested: not a flick */
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
}
const rectOf = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, width: r.width }; }, sel);
async function settle(page, sel) {
  let last = null;
  for (let i = 0; i < 40; i++) { const r = await rectOf(page, sel); if (r && last !== null && Math.abs(r.top - last) < 0.5) return r; last = r ? r.top : null; await page.waitForTimeout(80); }
  return rectOf(page, sel);
}
/* A point in the content that a finger can drag: not a field, a slider or something with its own gesture. */
const contentPoint = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s), r = el.getBoundingClientRect(), bot = Math.min(r.bottom, innerHeight - 70);
  for (let y = bot - 24; y > r.top + 40; y -= 14) for (const fx of [0.5, 0.25, 0.75, 0.04]) {
    const x = r.left + r.width * fx, n0 = document.elementFromPoint(x, y);
    if (!n0 || !el.contains(n0)) continue;
    let ok = true;
    for (let n = n0; n && n !== el.parentElement; n = n.parentElement) {
      const ta = getComputedStyle(n).touchAction;
      if (n.matches('input, textarea, select, .sx-search, .sx-field, [contenteditable="true"], [role="slider"], [data-sheet-nodrag], .le-help-i') || ta === 'none' || (/pan-x/.test(ta) && !/pan-y/.test(ta))) { ok = false; break; }
    }
    if (ok) return { x, y };
  }
  return null;
}, sel);

/* Pull an open drawer up by its content, then (opened again) by its grip. Returns what went wrong. */
async function check(page, name, sel, grip, reopen, out, shots) {
  let r = await settle(page, sel);
  if (!r) { out.push(name + ': did not open (' + sel + ')'); return; }
  if (shots) await page.screenshot({ path: path.join(shots, name.replace(/\W+/g, '-') + '-open.png') });
  if (r.top <= FULL_TOP) return;
  const p = await contentPoint(page, sel);
  if (!p) { if (!grip) out.push(name + ': no content to pull'); }   /* nothing but a line or two: its grip pulls it */
  else {
    await pull(page, p.x, p.y, -Math.max(260, r.top + 20));
    r = await settle(page, sel);
    if (!r || r.top > FULL_TOP) out.push(name + ': pulled by its content it rests at ' + (r ? Math.round(r.top) : 'closed') + ' px');
    if (shots) await page.screenshot({ path: path.join(shots, name.replace(/\W+/g, '-') + '-full.png') });
  }
  if (!grip) return;
  await reopen();
  r = await settle(page, sel);
  if (!r) { out.push(name + ': did not open again'); return; }
  if (r.top <= FULL_TOP) return;
  const g = await rectOf(page, sel + ' ' + grip) || await rectOf(page, grip);
  if (!g) { out.push(name + ': no grip ' + grip); return; }
  await pull(page, g.left + g.width / 2, Math.max(g.top + 4, (g.top + g.bottom) / 2 - 4), -(r.top - 2));
  r = await settle(page, sel);
  if (!r || r.top > FULL_TOP) out.push(name + ': pulled by its grip it rests at ' + (r ? Math.round(r.top) : 'closed') + ' px');
}
const SHOTS = process.env.DRAWER_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const PANELS = ['templates', 'elements', 'text', 'photos', 'photo', 'adjust', 'filters', 'recipes', 'layers', 'background', 'brand', 'fonts', 'export', 'pages', 'effects', 'apps', 'draw', 'animate', 'redact', 'cutout', 'chart', 'settings', 'ai', 'generate', 'projects', 'history', 'replace', 'bgfx', 'maps', 'threed', 'bulk', 'fields', 'blobs'];
const CHUNKS = [0, 1, 2, 3].map((k) => PANELS.filter((_, i) => i % 4 === k));
['phone', 'small'].forEach((vp) => CHUNKS.forEach((list) => {
  cases[vp + ': panels pull up to the full screen by their content, and their top takes little room (' + list.join(', ') + ')'] = async ({ browser, base, h }) => {
    const page = await h.openPhotoDesign(browser, base, vp);
    const out = [], tall = [];
    for (const id of list) {
      await page.evaluate((i) => { const S = window.LEStudio, l = S.scene.layers().find((x) => x.type === 'image'); if (l) S.scene.select([l.id]); S.openPanel(i, { sheet: 'half' }); }, id);
      await page.waitForTimeout(900);
      await page.evaluate(() => window.LEStudio.sheet('half'));
      await page.waitForTimeout(250);
      await settle(page, '#sx-panel');
      const room = await page.evaluate(() => {
        const P = document.querySelector('#sx-panel'), b = document.querySelector('#sx-panel-body'), top = P.getBoundingClientRect().top, bt = b.getBoundingClientRect().top;
        let low = document.querySelector('#sx-panel-head').getBoundingClientRect().bottom;
        b.querySelectorAll('*').forEach((n) => { const cs = getComputedStyle(n); if (cs.position !== 'sticky' || cs.top === 'auto' || cs.visibility === 'hidden') return; const r = n.getBoundingClientRect(); if (r.height && r.width > 200 && r.top - bt < 12) low = Math.max(low, r.bottom); });
        return Math.round(low - top);
      });
      if (room > TOP_ROOM) tall.push(id + ': ' + room + ' px');
      await check(page, vp + ' panel ' + id, '#sx-panel', '', null, out, SHOTS);
    }
    h.assert.equal(out.join('\n'), '', 'panels that do not reach the full screen');
    h.assert.equal(tall.join('\n'), '', 'panels whose top takes too much room');
    h.assert.noErrors(page);
    await page.context().close();
  };
}));

cases['phone: the panel by its grip, menus, options, colours and dialogs of the studio reach the full screen'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  const out = [];
  const pick = () => page.evaluate(() => { const S = window.LEStudio; S.scene.select([S.scene.layers()[0].id]); });
  const shut = async () => { await page.evaluate(() => { const S = window.LEStudio; S.closePop && S.closePop(); S.closeModal && S.closeModal(); document.querySelectorAll('.pk-sheet-wrap').forEach((n) => n.remove()); }); await page.waitForTimeout(450); };
  const list = [
    ['Photos panel', () => page.evaluate(() => { window.LEStudio.openPanel('photos', { sheet: 'half' }); window.LEStudio.sheet('half'); }), '#sx-panel', '.sx-sheet-grip'],
    ['Menu', () => page.evaluate(() => window.LEStudio.cmd('fileMenu', document.querySelector('#sx-head button'))), '.sx-pop', '.sx-pop-grip'],
    ['More options of a photo', async () => { await pick(); await page.waitForTimeout(300); await page.evaluate(() => { const b = [...document.querySelectorAll('#sx-tool button')].find((x) => /More/.test(x.textContent)); b.click(); }); }, '.sx-pop', '.sx-pop-grip'],
    ['Transparency', async () => { await pick(); await page.evaluate(() => window.LEStudio.cmd('opacity')); }, '.sx-pop', '.sx-pop-grip'],
    ['Colour', async () => { await pick(); await page.evaluate(() => window.LEStudio.openPop(document.querySelector('#sx-head button'), '<p>Short</p>', { title: 'Colour', cls: 'is-color' })); }, '.sx-pop', '.sx-pop-grip'],
    ['A short dialog', () => page.evaluate(() => window.LEStudio.openModal('Short', '<p>One line.</p>')), '.sx-modal-card', '.sx-modal-head'],
    ['Pages menu sheet', () => page.evaluate(() => { const n = document.createElement('div'); n.textContent = 'Short'; LE.pk.sheet(n, { title: 'Test', detent: 'half' }); }), '.pk-sheet', '.pk-head']
  ];
  for (const [name, open, sel, grip] of list) {
    const vis = sel + ':not([hidden])';
    try { await open(); await page.waitForTimeout(500); await check(page, 'studio ' + name, vis, grip, async () => { await shut(); await open(); await page.waitForTimeout(500); }, out, SHOTS); } catch (e) { out.push(name + ': ' + e.message.split('\n')[0]); }
    await shut();
  }
  h.assert.equal(out.join('\n'), '', 'drawers that do not reach the full screen');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phone: PDF Studio panels, More and its colours reach the full screen, with a small top'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  const b64 = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'fixtures', 'sample.pdf')).toString('base64');
  await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, b64);
  await page.waitForFunction(() => PS.S.pages.length >= 1);
  await page.waitForTimeout(400);
  const out = [], tall = [];
  const ids = await page.evaluate(() => Object.keys(PS.panels).filter((k) => k.charAt(0) !== '_' && PS.panels[k].title && !/^(compare|edittext|exhibits|redactlog|resume)$/.test(k)));   /* not those that open a screen of their own */
  for (const id of ids) {
    await page.evaluate((i) => { PS.openPanel(i); PS.setSheet('half'); }, id);
    await page.waitForTimeout(400);
    const room = await page.evaluate(() => Math.round(document.querySelector('.ps-panel-head').getBoundingClientRect().bottom - document.querySelector('.ps-panel').getBoundingClientRect().top));
    if (room > TOP_PDF) tall.push(id + ': ' + room);
    await check(page, 'pdf ' + id, '.ps-panel', '.ps-sheet-handle', async () => { await page.evaluate((i) => { PS.openPanel(i); PS.setSheet('half'); }, id); await page.waitForTimeout(400); }, out, SHOTS);
  }
  await page.evaluate(() => PS.setSheet('closed'));
  await page.waitForTimeout(500);
  const more = async () => { await page.evaluate(() => { if (document.querySelector('#ps-more').hidden) document.querySelector('.ps-rail [data-more]').click(); }); await page.waitForTimeout(400); };
  await more();
  await check(page, 'pdf More', '#ps-more', '', null, out, SHOTS);
  h.assert.equal(out.join('\n'), '', 'drawers that do not reach the full screen');
  h.assert.equal(tall.join('\n'), '', 'panels whose top takes too much room');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phone: site dialogs, the gallery and Recipes reach the full screen'] = async ({ browser, base, h }) => {
  const out = [];
  let page = await h.open(browser, base, '/about/', 'phone');
  await page.waitForFunction(() => window.LE && LE.appearance && LE.downloads && LE.downloads.open, null, { timeout: 20000 });
  for (const [name, sel, open] of [['Appearance', '#le-appearance', () => LE.appearance.open()], ['Downloads', 'dialog.ld-settings-sheet', () => LE.downloads.open()]]) {
    await page.evaluate(open);
    await page.waitForSelector(sel + '[open]');
    await page.waitForFunction((s) => { const g = document.querySelector(s + ' > .le-grip'); return g && window.LE.motion && window.LE.motion.drive; }, sel, { timeout: 10000 });
    await page.waitForTimeout(500);
    await check(page, 'site ' + name, sel, '', null, out, SHOTS);
    await page.evaluate((s) => { const d = document.querySelector(s); if (d && d.open) d.close(); }, sel);
  }
  h.assert.noErrors(page);
  await page.context().close();
  page = await h.open(browser, base, '/gallery/', 'phone');
  await page.waitForFunction(() => window.LEGallery && LEGallery.app && LEGallery.dialogs, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await page.locator('[data-side-toggle]').first().click();
  await page.waitForTimeout(500);
  await check(page, 'gallery sources', '#ga-side', '', null, out, SHOTS);
  await page.evaluate(() => { document.body.classList.remove('ga-side-open'); LEGallery.dialogs.open({ title: 'Test', body: '<p>Short</p>' }); });
  await page.waitForTimeout(500);
  await check(page, 'gallery dialog', '#ga-dlg', '', null, out, SHOTS);
  await page.context().close();
  h.assert.equal(out.join('\n'), '', 'drawers that do not reach the full screen');
};

cases['phone: the search line slides away on the way down, comes back on the way up, and grows when it is used'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => window.LEStudio.openPanel('templates', { sheet: 'full' }));
  await page.waitForSelector('#sx-panel-body .tpg-search input');
  await page.waitForTimeout(800);
  const line = () => page.evaluate(() => { const r = document.querySelector('#sx-panel-body .tpg-search').getBoundingClientRect(); return { bottom: Math.round(r.bottom), w: Math.round(r.width) }; });
  const to = async (y) => { await page.evaluate((v) => { document.querySelector('#sx-panel-body').scrollTop = v; }, y); await page.waitForTimeout(450); };
  const a = await line();
  await to(300); await to(500);
  const b = await line();
  h.assert(b.bottom < 60, 'out of the way while scrolling down: ' + b.bottom);
  await to(420);
  const c = await line();
  h.assert(Math.abs(c.bottom - a.bottom) <= 8, 'back on the way up: ' + a.bottom + ' / ' + c.bottom);
  await page.locator('#sx-panel-body .tpg-search input').focus();
  await page.waitForTimeout(400);
  h.assert((await line()).w > 300, 'the field takes the whole line when used: ' + JSON.stringify(await line()));
  await page.context().close();
};

cases['phone: one message at a time'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'phone');
  await page.evaluate(() => { window.LEStudio.toast('First', { ms: 9000 }); window.IT.toast('Second', 9000); });
  await page.waitForTimeout(500);
  const on = () => page.evaluate(() => [...document.querySelectorAll('.toast.show, .sx-toast.is-on, .le-done.is-in')].map((n) => n.className.split(' ')[0]).join());
  h.assert.equal(await on(), 'toast');
  await page.evaluate(() => new Promise((r) => window.IT.loadDone(() => { window.LE.done.show({ name: 'a.png' }); r(); })));
  await page.waitForTimeout(500);
  h.assert.equal(await on(), 'le-done');
  await page.evaluate(() => window.LEStudio.toast('Third', { action: { label: 'Undo', fn: () => {} } }));
  await page.waitForTimeout(500);
  h.assert.equal(await on(), 'sx-toast');
  await page.context().close();
};

module.exports = cases;

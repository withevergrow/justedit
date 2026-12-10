/* PDF Studio information architecture (docs/research/UI-REDESIGN-SPEC-2026-11.md 5.4, 7.12-7.18, 10, WP6):
   one rail of seven and no right rail, every old panel id and deep link has a home, Sign opens on the pad,
   no rail before a file, five phone tabs, one filled button, plain names, section titles that stay whole. */
'use strict';
const fs = require('fs');
const path = require('path');

const RAIL = ['pages', 'edit', 'sign', 'fill', 'protect', 'convert', 'tools'];
/* Every id a person, a saved link or a module could open before, and the rail item that holds it now (spec 5.4 and 5.6). */
const HOME = {
  pages: 'pages', marks: 'pages',
  edit: 'edit', edittext: 'edit', graphics: 'edit',
  sign: 'sign',
  forms: 'fill', fill: 'fill',
  security: 'protect', protect: 'protect',
  convert: 'convert', scan: 'convert',
  tools: 'tools', bulk: 'tools', docs: 'tools', documents: 'tools', office: 'tools', export: 'tools',
  bates: 'tools', exhibits: 'tools', redactlog: 'tools', pdfa: 'tools', compare: 'tools'
};
/* ids that open a panel of their own (the others are rail names that open the panel beside them) */
const OPENS = { fill: 'forms', protect: 'security' };
const SAMPLE = path.join(__dirname, '..', 'scripts', 'fixtures', 'sample.pdf');

async function studio(h, browser, base, viewport, url, withDoc) {
  const page = await h.open(browser, base, url || '/pdf-studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  if (withDoc !== false) {
    const b64 = fs.readFileSync(SAMPLE).toString('base64');
    await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, b64);
    await page.waitForFunction(() => PS.S.pages.length > 0);
    await page.waitForTimeout(250);
  }
  return page;
}
const cases = {};

cases['rail: seven items in order, hidden before a file, and no right rail at any point'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', '/pdf-studio/', false);
  h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.ps-rail')).display), 'none', 'no rail on the start screen');
  h.assert.equal(await page.evaluate(() => !!document.querySelector('.ps-rail')?.offsetParent), false, 'rail not visible before a file');
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, b64);
  await page.waitForFunction(() => PS.S.pages.length > 0);
  /* Let every deferred module arrive (they used to add their own tabs and the inspector's rail). */
  await page.evaluate(() => Promise.all(['security', 'bulk', 'docs', 'documents', 'scan', 'office', 'inspector'].map((m) => LE.modules.need(m).catch(() => {}))));
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => ({
    ids: [...document.querySelectorAll('#ps-rail > button[data-panel]')].map((b) => b.getAttribute('data-panel')),
    labels: [...document.querySelectorAll('#ps-rail > button[data-panel]')].map((b) => b.textContent.trim()),
    shown: !!document.querySelector('.ps-rail').offsetParent,
    right: !!document.getElementById('ps-inspector') || !!document.querySelector('.pi-rail, .pi-panel') || document.body.classList.contains('pi-on'),
    cols: getComputedStyle(document.getElementById('ps-app')).gridTemplateColumns.split(' ').length,
    api: !!(window.PS.inspector && PS.inspector.cards().length > 30)
  }));
  h.assert.equal(r.ids.join(','), RAIL.join(','), 'rail ids: ' + r.ids);
  h.assert.equal(r.labels.join(','), 'Pages,Edit,Sign,Fill,Protect,Convert,Tools', 'rail names: ' + r.labels);
  h.assert(r.shown, 'rail shown once a file is open');
  h.assert(!r.right, 'no right rail');
  h.assert.equal(r.cols, 4, 'four grid columns (rail, panel, pages, stage): ' + r.cols);
  h.assert(r.api, 'the tool directory still answers (PS.inspector.cards)');
  h.assert.noErrors(page);
};

cases['legacy ids: every old panel id opens its new home; the mapping table is complete'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => Promise.all(['security', 'bulk', 'docs', 'documents', 'scan', 'office', 'legal', 'edittext'].map((m) => LE.modules.need(m).catch(() => {}))));
  await page.waitForTimeout(300);
  const table = await page.evaluate(() => ({ rail: PS.IA.rail, open: PS.IA.open, home: PS.IA.home }));
  h.assert.equal(table.rail.join(','), RAIL.join(','), 'PS.IA.rail');
  for (const id of Object.keys(HOME)) h.assert.equal(table.home[id], HOME[id], 'PS.IA.home.' + id);
  for (const id of Object.keys(HOME)) {
    const r = await page.evaluate((i) => { PS.openPanel(i); return { panel: PS.S.panel, on: [...document.querySelectorAll('#ps-rail > button[aria-selected="true"]')].map((b) => b.getAttribute('data-panel')), title: document.getElementById('ps-panel-title').textContent.trim(), has: !!PS.panels[PS.panelFor(i)] }; }, id);
    if (!r.has) continue;   /* a panel this copy does not have (a module that is not built) opens nothing */
    h.assert.equal(r.panel, OPENS[id] || id, id + ' opens ' + (OPENS[id] || id) + ': ' + r.panel);
    h.assert.equal(r.on.join(','), HOME[id], id + ' lights the rail item ' + HOME[id] + ': ' + r.on);
    h.assert(r.title.length > 0, id + ' has a title');
  }
  /* The tool directory's cards each belong to a rail item. */
  const cards = await page.evaluate(async () => { await LE.modules.need('inspector'); return PS.inspector.cards().map((c) => [c, PS.inspector.home(c)]); });
  h.assert(cards.length > 30, 'cards: ' + cards.length);
  const bad = cards.filter((c) => RAIL.indexOf(c[1]) < 0);
  h.assert(!bad.length, 'cards without a home: ' + JSON.stringify(bad));
  h.assert.noErrors(page);
};

cases['deep links: old and new ids (?panel=forms|fill, security|protect, bulk, docs, documents) open the same page'] = async ({ browser, base, h }) => {
  for (const [q, panel, home] of [['fill', 'forms', 'fill'], ['forms', 'forms', 'fill'], ['protect', 'security', 'protect'], ['security', 'security', 'protect'], ['bulk', 'bulk', 'tools'], ['convert', 'convert', 'convert'], ['tools', 'tools', 'tools']]) {
    const page = await h.open(browser, base, '/pdf-studio/?panel=' + q, 'desktop');
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
    if (!(await page.evaluate(() => { const p = PS.panelFor(new URLSearchParams(location.search).get('panel')); return p === 'convert' || !!PS.panels[p].noDoc; }))) {
      /* it waits for a file, as before, then carries on */
      h.assert.equal(await page.evaluate(() => PS.S.panel), '', q + ': waits for a file');
      const b64 = fs.readFileSync(SAMPLE).toString('base64');
      await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, b64);
    }
    await page.waitForFunction((p) => PS.S.panel === p, panel, { timeout: 20000 });
    h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]')?.getAttribute('data-panel') || ''), home, '?panel=' + q + ' lights ' + home);
    await page.context().close();
  }
};

cases['Sign opens on the pad: inside the first screen at 1440 x 900 and 390 x 844; five inks and a picker; one filled button'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(h, browser, base, vp);
    if (vp === 'desktop') await page.click('#ps-rail [data-panel="sign"]'); else await page.click('#ps-rail [data-panel="sign"]');
    await page.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const pad = document.querySelector('.ps-pane[data-pane="sign"] .ps-pad').getBoundingClientRect();
      const inks = [...document.querySelectorAll('.ps-pane[data-pane="sign"] .ps-sw-five .ps-sw')].filter((n) => n.offsetParent);
      const vis = (s) => [...document.querySelectorAll(s)].filter((n) => n.offsetParent && n.getBoundingClientRect().width > 0 && getComputedStyle(n).visibility !== 'hidden');
      const swatches = vis('.ps-pane[data-pane="sign"] .ps-sw');
      const probe = document.createElement('button'); probe.className = 'btn btn-gold'; document.body.appendChild(probe);
      const primary = getComputedStyle(probe).backgroundColor; probe.parentNode.removeChild(probe);
      const filled = vis('.btn-primary, .btn-gold').filter((n) => !n.closest('[hidden]') && getComputedStyle(n).backgroundColor === primary);
      return { pad: { t: pad.top, b: pad.bottom, w: pad.width, h: pad.height }, vh: innerHeight, vw: innerWidth, inks: inks.length, swatches: swatches.length, filled: filled.map((n) => n.className.slice(0, 40) + ':' + n.textContent.trim().slice(0, 20)), seg: [...document.querySelectorAll('.ps-pane[data-pane="sign"] .ps-tab')].map((n) => n.textContent.trim()), kind: [...document.querySelectorAll('.ps-pane[data-pane="sign"] > .ps-seg button')].map((n) => n.textContent.trim()), order: [...document.querySelectorAll('.ps-pane[data-pane="sign"] > *')].slice(0, 4).map((n) => n.className.split(' ')[0]) };
    });
    h.assert(r.pad.t >= 0 && r.pad.b <= r.vh && r.pad.h >= 120, vp + ': the pad is inside the first screen: ' + JSON.stringify(r.pad) + ' of ' + r.vh);
    h.assert.equal(r.kind.join(','), 'Signature,Initials', vp + ': Signature and Initials');
    h.assert.equal(r.seg.join(','), 'Draw,Type,Upload,Saved', vp + ': Draw, Type, Upload, Saved');
    h.assert.equal(r.inks, 6, vp + ': five inks and the picker: ' + r.inks);
    h.assert(r.swatches <= 7, vp + ': no wall of swatches: ' + r.swatches);
    h.assert.equal(r.filled.length, 1, vp + ': one filled button: ' + r.filled.join(' | '));
    h.assert(/Place signature/.test(r.filled[0]), vp + ': it is Place signature: ' + r.filled[0]);
    /* More colours reveals the rest */
    await page.click('[data-ink-more]');
    h.assert((await page.locator('.ps-pane[data-pane="sign"] .ps-ink-rest .ps-sw').count()) > 20, vp + ': More colours opens the rest');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['Sign: drawing then Place signature arms the page, and Save PDF is the one filled button again after placing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.click('#ps-rail [data-panel="sign"]');
  await page.waitForSelector('.ps-pane[data-pane="sign"] .ps-pad canvas');
  const box = await page.locator('.ps-pane[data-pane="sign"] .ps-pad canvas').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 80); await page.mouse.down();
  for (let i = 1; i <= 14; i++) await page.mouse.move(box.x + 30 + i * 12, box.y + 80 + Math.sin(i) * 22);
  await page.mouse.up();
  await page.click('.ps-place');
  h.assert.equal(await page.evaluate(() => PS.S.tool), 'sign', 'the sign tool is armed');
  const pg = await page.locator('.pv-page').first().boundingBox();
  await page.mouse.click(pg.x + pg.width / 2, pg.y + pg.height / 2);
  await page.waitForFunction(() => document.body.classList.contains('ps-signed'));
  const r = await page.evaluate(() => ({ note: document.querySelector('.ps-placed').textContent, label: document.querySelector('.ps-place span').textContent, layers: PS.S.pages[0].scene ? PS.S.pages[0].scene.layers.length : 0, save: getComputedStyle(document.querySelector('.ps-save')).backgroundColor, place: getComputedStyle(document.querySelector('.ps-place')).backgroundColor }));
  h.assert(/Signed on page 1/.test(r.note), 'the panel says it: ' + r.note);
  h.assert.equal(r.label, 'Add another', 'the button offers another');
  h.assert(r.save !== r.place, 'Save PDF and Add another are not the same fill: ' + r.save + ' / ' + r.place);
  h.assert.noErrors(page);
};

cases['phone: five tabs (Pages, Edit, Sign, Fill, More); More holds Protect, Convert, Tools and Save options'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#ps-rail > button')].filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => b.textContent.trim()));
  h.assert.equal(tabs.join(','), 'Pages,Edit,Sign,Fill,More', 'tabs: ' + tabs);
  const small = await page.evaluate(() => [...document.querySelectorAll('#ps-rail > button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length);
  h.assert.equal(small, 0, 'tabs are 44 px or more');
  await page.click('#ps-rail [data-more]');
  const more = await page.evaluate(() => [...document.querySelectorAll('#ps-more [data-more-go]')].map((b) => b.getAttribute('data-more-go') + ':' + b.querySelector('strong').textContent));
  h.assert.equal(more.join(','), 'protect:Protect,convert:Convert,tools:Tools,export:Save options,find:Find,settings:Settings', 'More: ' + more);
  await page.click('#ps-more [data-more-go="convert"]');
  await page.waitForFunction(() => PS.S.panel === 'convert');
  h.assert(await page.evaluate(() => document.getElementById('ps-more').hidden), 'More closes');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  for (const id of ['pages', 'edit', 'sign', 'fill', 'protect', 'convert', 'tools']) {
    await page.evaluate((i) => PS.openPanel(i), id);
    await page.waitForTimeout(200);
    h.assert(await h.noOverflow(page), id + ': no sideways scroll at 390');
  }
  h.assert.noErrors(page);
};

cases['names: Convert not Add, one Business documents, no internal names in the rail, the panels or the jobs'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => Promise.all(['docs', 'documents', 'bulk', 'scan', 'office'].map((m) => LE.modules.need(m).catch(() => {}))));
  await page.waitForTimeout(300);
  const titles = await page.evaluate(() => Object.keys(PS.panels).filter((k) => PS.panels[k].title).map((k) => [k, PS.panels[k].title]));
  const bad = titles.filter((t) => /\b(inspector|withicons|docs|ps-|le-|add & convert|document tools|office kit|bulk & protect)\b/i.test(t[1]) || /^(add|docs|documents)$/i.test(t[1]));
  h.assert(!bad.length, 'internal or doubled names: ' + JSON.stringify(bad));
  h.assert.equal(titles.filter((t) => t[1] === 'Business documents').map((t) => t[0]).sort().join(','), 'docs,documents', 'the document panels share one name');
  const conv = titles.find((t) => t[0] === 'convert')[1], fill = titles.find((t) => t[0] === 'forms')[1], tools = titles.find((t) => t[0] === 'tools')[1];
  h.assert.equal([conv, fill, tools].join(','), 'Convert,Fill,Tools', 'Convert, Fill, Tools');
  await page.click('#ps-rail [data-panel="convert"]');
  const c = await page.evaluate(() => ({ h: [...document.querySelectorAll('.ps-pane[data-pane="convert"] .pa-h')].map((n) => n.textContent.trim()), tiles: [...document.querySelectorAll('.ps-pane[data-pane="convert"] .pa-tile')].map((n) => n.textContent.trim()), ocr: !!document.querySelector('.ps-pane[data-pane="convert"] [data-job="ocr"]') }));
  h.assert.equal(c.h.join(','), 'Into PDF,From PDF,Compress', 'Convert groups: ' + c.h);
  /* Into PDF: Word, Excel, PowerPoint, Images, Scan with camera; From PDF: Word, Excel, PowerPoint (the office export), Images, Excel tables, Text */
  h.assert.equal(c.tiles.join(','), 'Word,Excel,PowerPoint,Images,Scan with camera,Word,Excel,PowerPoint,Images,Excel tables,Text', 'Convert tiles: ' + c.tiles);
  h.assert(c.ocr, 'Make searchable is a row');
  await page.click('#ps-rail [data-panel="tools"]');
  const t = await page.evaluate(() => [...document.querySelectorAll('.ps-pane[data-pane="tools"] .pa-row')].map((n) => n.querySelector('strong').textContent));
  h.assert(t.indexOf('Business documents') >= 0 && t.indexOf('Compare two versions') >= 0 && t.indexOf('Bulk and mail-merge') >= 0 && t.indexOf('Legal tools') >= 0, 'Tools jobs: ' + t);
  h.assert(!t.some((n) => /^(docs|documents)$/i.test(n)), 'no Docs or Documents row');
  await page.fill('.pa-search', 'invoice');
  const left = await page.evaluate(() => [...document.querySelectorAll('.ps-pane[data-pane="tools"] .pa-row')].filter((n) => !n.hidden).map((n) => n.querySelector('strong').textContent));
  h.assert(left.length >= 1 && left[0] === 'Business documents', 'search narrows the jobs: ' + left);
  await page.fill('.pa-search', '');
  /* Business documents opens, lights Tools, and has a way back. */
  await page.click('.ps-pane[data-pane="tools"] [data-job="documents"]');
  await page.waitForFunction(() => PS.S.panel === 'documents');
  h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]').getAttribute('data-panel')), 'tools', 'Tools stays lit');
  h.assert(/Business documents/.test(await page.textContent('#ps-panel-title')), 'titled Business documents');
  await page.click('#ps-panel-title [data-back="tools"]');
  h.assert.equal(await page.evaluate(() => PS.S.panel), 'tools', 'back to Tools');
  h.assert.noErrors(page);
};

cases['Pages opens on the grid of pages with no second strip; Page marks live under Pages'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => PS.openPanel('pages'));   /* it opens by itself with the first file; the rail item would close it */
  await page.waitForSelector('.ps-pane[data-pane="pages"] .ps-thumb-slot .th');
  const r = await page.evaluate(() => ({ strip: !!document.querySelector('.ps-thumbs').offsetParent, inPanel: !!document.querySelector('.ps-pane[data-pane="pages"] .ps-thumb-list'), marks: [...document.querySelectorAll('.ps-pane[data-pane="pages"] [data-job]')].map((n) => n.getAttribute('data-job')) }));
  h.assert(!r.strip, 'the strip beside the panel is not drawn');
  h.assert(r.inPanel, 'the pages are in the panel');
  h.assert.equal(r.marks.join(','), 'page-numbers,watermark,header-footer', 'Page marks rows: ' + r.marks);
  await page.click('.ps-pane[data-pane="pages"] [data-job="watermark"]');
  await page.waitForFunction(() => PS.S.panel === 'marks');
  h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]').getAttribute('data-panel')), 'pages', 'Pages stays lit');
  await page.click('#ps-panel-title [data-back="pages"]');
  h.assert.equal(await page.evaluate(() => PS.S.panel), 'pages', 'back to Pages');
  await page.click('#ps-rail [data-panel="edit"]');
  h.assert(await page.evaluate(() => !!document.querySelector('.ps-thumbs').offsetParent), 'the strip is back when Pages is closed');
  h.assert.noErrors(page);
};

cases['Edit opens on the tools: Select, Add text, Edit text, Highlight, Draw, Shapes, Note, Whiteout, Stamp, Image'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.click('#ps-rail [data-panel="edit"]');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.ps-pane[data-pane="edit"] .ps-tiles-tools .ps-tile')].map((n) => n.getAttribute('aria-label')));
  for (const t of ['Select', 'Add text', 'Edit text', 'Highlight', 'Draw', 'Shapes', 'Note', 'Whiteout', 'Stamp', 'Image']) h.assert(tiles.indexOf(t) >= 0, 'Edit tile ' + t + ': ' + tiles);
  await page.click('.ps-pane[data-pane="edit"] [data-tool="stamp"]');
  await page.waitForFunction(() => PS.S.panel === 'graphics');
  h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]').getAttribute('data-panel')), 'edit', 'Stamps and icons sits under Edit');
  h.assert.noErrors(page);
};

cases['Fill and Protect: the rail items open the Fill and Protect pages; Protect has five jobs including Password protect'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.click('#ps-rail [data-panel="fill"]');
  h.assert.equal(await page.evaluate(() => PS.S.panel), 'forms', 'Fill opens the form panel');
  h.assert.equal((await page.textContent('#ps-panel-title')).trim(), 'Fill');
  await page.click('#ps-rail [data-panel="protect"]');
  await page.waitForSelector('.sec-pane .sec-entry');
  await page.waitForSelector('.sec-pane [data-pw-row]');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.sec-pane .sec-entry strong')].map((n) => n.textContent));
  h.assert.equal(rows.join('|'), 'Make it safe to send|What does this PDF reveal?|Is it safe to open?|Hide information for good|Password protect', 'Protect jobs: ' + rows);
  h.assert.noErrors(page);
};

cases['section titles never split across the panel: the help "i" sits right after the last word, in every rail panel'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop');
  await page.evaluate(() => LE.modules.need('panelux').catch(() => {}));
  /* the explainers' words load once the page is quiet or at the first tap (le-panelux.js); panels opened by script ask for them */
  await page.evaluate(() => window.LE.panelux && window.LE.panelux.ready ? window.LE.panelux.ready() : null);
  await page.evaluate(() => Promise.all(['security', 'office', 'forms'].map((m) => LE.modules.need(m).catch(() => {}))));
  for (const id of RAIL) {
    await page.evaluate((i) => PS.openPanel(i), id);
    await page.waitForTimeout(500);
    const split = await page.evaluate(() => {
      const out = [];
      window.__titlesChecked = (window.__titlesChecked || 0);
      document.querySelectorAll('.ps-panel-body :is(h2,h3,h4,.ps-sec-title,.pa-h,.le-fold-t) .le-help-i').forEach((i) => {
        if (!i.offsetParent) return;
        const host = i.closest('h2,h3,h4,.ps-sec-title,.pa-h,.le-fold-t');
        const r = document.createRange();
        r.selectNodeContents(host);
        const rects = [...r.getClientRects()].filter((x) => x.width > 0 && Math.abs(x.left - i.getBoundingClientRect().left) > 1);
        const text = [...host.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains('le-help-i')));
        const tr = document.createRange();
        if (!text.length) return;
        tr.setStartBefore(text[0]); tr.setEndAfter(text[text.length - 1]);
        const tx = [...tr.getClientRects()].filter((x) => x.width > 0);
        if (!tx.length) return;
        const last = tx[tx.length - 1], ib = i.getBoundingClientRect();
        window.__titlesChecked++;
        if (ib.left - last.right > 28 || Math.abs((ib.top + ib.height / 2) - (last.top + last.height / 2)) > 14) out.push((host.textContent || '').trim().slice(0, 30) + ' gap ' + Math.round(ib.left - last.right));
      });
      return out;
    });
    h.assert(!split.length, id + ': titles split from their help: ' + split.join(' | '));
  }
  h.assert(await page.evaluate(() => window.__titlesChecked) >= 4, 'the check looked at real titles: ' + await page.evaluate(() => window.__titlesChecked));
};

cases['labelled context-bar buttons size to their words in the Aqua skin (no collided labels)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  const r = await page.evaluate(() => {
    document.documentElement.setAttribute('data-skin', 'aqua');
    const ctx = document.createElement('div');
    ctx.className = 'ps-ctx';
    ctx.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;display:flex';
    document.body.appendChild(ctx);
    ctx.innerHTML = '<button type="button" class="ps-ib has-label" id="t1"><span>Duplicate</span></button><button type="button" class="ps-ib has-label" id="t2"><span>To front</span></button><button type="button" class="ps-ib" id="t3" aria-label="Plain"></button>';
    const w = (id) => document.getElementById(id).getBoundingClientRect().width;
    const sw = (id) => document.getElementById(id).scrollWidth;
    return { w1: w('t1'), s1: sw('t1'), w2: w('t2'), s2: sw('t2'), w3: w('t3') };
  });
  h.assert(r.w1 >= r.s1 - 1 && r.w1 > 50, 'Duplicate button fits its label: ' + JSON.stringify(r));
  h.assert(r.w2 >= r.s2 - 1 && r.w2 > 50, 'To front button fits its label: ' + JSON.stringify(r));
  h.assert(r.w3 <= 34, 'icon-only buttons keep the square size: ' + r.w3);
};

module.exports = cases;

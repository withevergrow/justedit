'use strict';
/* Panel layout across both studios (docs/PANEL-UX.md): every rail panel of the Design Studio and every PDF Studio panel,
   at 1440 and 1280, at the side panel's smallest and largest width, and on 390 and 360 px phones. Nothing inside a panel
   runs past its edge (no sideways scroll, no clipped search field or chip that is not in a scrolling row), no help "i"
   sits on a line of its own, folds are cards with a title, a description and a count, and the resize handle works
   (drag limits, keyboard, double-click reset, remembered) with the contents reflowing at every width. */
const cases = {};
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';

/* In the page: the layout problems inside one panel body. */
function audit(sel) {
  const body = document.querySelector(sel);
  if (!body) return ['no panel body ' + sel];
  const out = [];
  const br = body.getBoundingClientRect();
  const left = br.left + body.clientLeft - 1, right = br.left + body.clientLeft + body.clientWidth + 1;
  const vis = (n) => { const r = n.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; for (let p = n; p && p !== body; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; } return true; };
  const name = (n) => n.tagName.toLowerCase() + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (n.getAttribute('aria-label') || n.textContent || '').trim().slice(0, 30) + '"';
  /* A row that scrolls sideways (or clips on purpose) may hold things past the edge: they are reached by scrolling. */
  const scroller = (n) => { for (let p = n.parentElement; p && p !== body; p = p.parentElement) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return p; } return null; };
  if (body.scrollWidth > body.clientWidth + 1) out.push('panel scrolls sideways: ' + body.scrollWidth + ' > ' + body.clientWidth);
  body.querySelectorAll('input, select, textarea, button, .sx-chip, .tl-mood, .tpg-chip, [role="tab"], .le-fold').forEach((n) => {
    if (!vis(n) || n.closest('.le-fold-strip, [aria-hidden="true"]')) return;
    const r = n.getBoundingClientRect();
    if (r.right <= right && r.left >= left) return;
    const sc = scroller(n);
    if (sc) {
      /* Inside a scrolling row: fine, unless that row itself sticks out of the panel. */
      const sr = sc.getBoundingClientRect();
      if (sr.right > right + 1 && !scroller(sc)) out.push('scroll row past the edge: ' + name(sc));
      return;
    }
    out.push('past the edge by ' + Math.round(Math.max(r.right - right, left - r.left)) + 'px: ' + name(n));
  });
  /* Search fields: full width of their row, the "i" inside. */
  body.querySelectorAll('input[type="search"]').forEach((n) => {
    if (!vis(n)) return;
    const r = n.getBoundingClientRect();
    if (r.width < 120) out.push('search field squeezed: ' + Math.round(r.width) + 'px');
  });
  /* A help "i" shares its line with words or controls. */
  body.querySelectorAll('.le-help-i.is-inline, .le-help-i.is-field').forEach((i) => {
    if (!vis(i)) return;
    const r = i.getBoundingClientRect(), mid = r.top + r.height / 2;
    const host = i.closest('[data-le-help]') || i.parentElement;
    let mate = false;
    for (const n of host.querySelectorAll('*')) {
      if (n === i || i.contains(n) || n.contains(i) || !vis(n)) continue;
      const q = n.getBoundingClientRect();
      if (q.top < mid && q.bottom > mid && q.height < 160 && q.width < host.getBoundingClientRect().width + 2) { mate = true; break; }
    }
    if (!mate) {
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t && !mate; t = walker.nextNode()) {
        if (!t.textContent.trim() || i.contains(t)) continue;
        const rg = document.createRange(); rg.selectNodeContents(t);
        for (const q of rg.getClientRects()) if (q.top < mid && q.bottom > mid) { mate = true; break; }
      }
    }
    if (!mate) out.push('help "i" on a line of its own in ' + name(host));
  });
  /* Folds: cards with a title, never two counts, the count never cut off. */
  body.querySelectorAll('details.le-fold').forEach((f) => {
    const s = f.querySelector(':scope > summary');
    if (!s || !vis(s)) return;
    const counts = [...s.querySelectorAll('*')].filter((b) => b.children.length <= 1 && vis(b) && /^\s*\d+\s*$/.test(b.textContent) && !b.closest('.le-fold-strip'));
    if (counts.length > 1) out.push('two counts on fold ' + f.getAttribute('data-le-fold'));
    const sr = s.getBoundingClientRect();
    if (sr.right > right) out.push('fold title row past the edge: ' + f.getAttribute('data-le-fold'));
    counts.forEach((b) => { const q = b.getBoundingClientRect(); if (q.right > sr.right + 1) out.push('fold count cut off: ' + f.getAttribute('data-le-fold')); });
  });
  return out;
}

async function photo(h, browser, base, vp, w) {
  const page = await h.studioWithSample(browser, base, vp);
  if (w) await page.setViewportSize(w);
  await page.waitForFunction(() => window.LE && LE.panelux && LE.panelux.entries().length > 100, null, { timeout: 20000 });
  return page;
}
async function railPanels(page) {
  return page.evaluate(() => [...new Set([...document.querySelectorAll('.sx-rail [data-panel-btn], .sx-tabs [data-panel-btn]')].map((b) => b.getAttribute('data-panel-btn')))].filter((x) => x && x !== 'more'));
}
async function everyPhotoPanel(h, page, label) {
  /* WP1 (spec §5.1): the rail has eight items plus Layers; the panels it folded in (Edit photo's Filters and Looks,
     Your designs) are audited too, so the same panels are covered as before. */
  const ids = (await railPanels(page)).concat(['filters', 'recipes', 'projects']);
  h.assert(ids.length >= 12, 'rail panels: ' + ids);
  const bad = [];
  for (const id of ids) {
    await h.openPanel(page, id);
    await page.waitForTimeout(450);
    (await page.evaluate(audit, '#sx-panel-body')).forEach((p) => bad.push(label + ' ' + id + ': ' + p));
  }
  return bad;
}
async function pdfStudio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp);
  await page.evaluate((src) => PS.addFiles([new File([new Blob([src])], 'a.pdf', { type: 'application/pdf' })]), PDF);
  await page.waitForFunction(() => PS.S.pages.length > 0, null, { timeout: 20000 });
  await page.waitForFunction(() => window.LE && LE.panelux && LE.panelux.entries().length > 100, null, { timeout: 20000 });
  return page;
}
async function everyPdfPanel(h, page, label) {
  /* The rail's seven, and the pages that hang off them (Page marks, Stamps and icons, Save options, Bulk, Business documents, Scan). */
  const ids = (await page.evaluate(() => [...new Set([...document.querySelectorAll('.ps-rail [data-panel]')].map((b) => b.getAttribute('data-panel')))].filter(Boolean))).concat(['marks', 'graphics', 'export', 'bulk', 'documents', 'scan']);
  h.assert(ids.length >= 13, 'PDF panels: ' + ids);
  const bad = [];
  for (const id of ids) {
    await page.evaluate((i) => { const b = document.querySelector('.ps-rail [data-panel="' + i + '"]'); if (PS.S.panel !== PS.panelFor(i)) { if (b && b.offsetParent) b.click(); else PS.openPanel(i); } }, id);
    await page.waitForFunction((i) => PS.S.panel === PS.panelFor(i) || PS.S.panel === '', id, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(700);
    if (await page.evaluate(() => !PS.S.panel)) continue;   /* a rail button that opens a dialog, not a panel */
    (await page.evaluate(audit, '#ps-panel-body')).forEach((p) => bad.push(label + ' ' + id + ': ' + p));
  }
  return bad;
}

/* ---------- Design Studio ---------- */
cases['Design Studio 1440: every rail panel fits its panel'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  const bad = await everyPhotoPanel(h, page, '1440');
  h.assert(!bad.length, bad.slice(0, 6).join('\n'));
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['Design Studio 1280 at the smallest and the largest panel width: every rail panel reflows'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop', { width: 1280, height: 800 });
  await page.waitForFunction(() => LE.panelResize && LE.panelResize.photo, null, { timeout: 15000 });
  const lim = await page.evaluate(() => LE.panelResize.photo.limits());
  h.assert(lim.min === 300 && lim.max >= 560, 'limits at 1280: ' + JSON.stringify(lim));
  await page.evaluate((w) => LE.panelResize.photo.set(w), lim.min);
  let bad = await everyPhotoPanel(h, page, 'min');
  h.assert.equal(await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width)), lim.min, 'smallest width applied');
  await page.evaluate((w) => LE.panelResize.photo.set(w), lim.max);
  bad = bad.concat(await everyPhotoPanel(h, page, 'max'));
  h.assert(!bad.length, bad.slice(0, 6).join('\n'));
};

cases['Design Studio phones (390 and 360): every rail panel fits the sheet'] = async ({ browser, base, h }) => {
  let bad = [];
  for (const vp of ['phone', 'small']) {
    const page = await photo(h, browser, base, vp);
    bad = bad.concat(await everyPhotoPanel(h, page, vp));
    h.assert(await h.noOverflow(page), vp + ': the page does not scroll sideways');
    await page.context().close();
  }
  h.assert(!bad.length, bad.slice(0, 6).join('\n'));
};

/* ---------- PDF Studio ---------- */
cases['PDF Studio 1440 and 1280: every panel fits, at the smallest and the largest width'] = async ({ browser, base, h }) => {
  const page = await pdfStudio(h, browser, base, 'desktop');
  let bad = await everyPdfPanel(h, page, '1440');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForFunction(() => LE.panelResize && LE.panelResize.pdf, null, { timeout: 15000 });
  await page.evaluate(() => PS.openPanel('pages'));
  const lim = await page.evaluate(() => LE.panelResize.pdf.limits());
  await page.evaluate((w) => LE.panelResize.pdf.set(w), lim.min);
  bad = bad.concat(await everyPdfPanel(h, page, 'min'));
  await page.evaluate((w) => LE.panelResize.pdf.set(w), lim.max);
  bad = bad.concat(await everyPdfPanel(h, page, 'max'));
  h.assert(!bad.length, bad.slice(0, 6).join('\n'));
};

cases['PDF Studio phones (390 and 360): every panel fits the sheet'] = async ({ browser, base, h }) => {
  let bad = [];
  for (const vp of ['phone', 'small']) {
    const page = await pdfStudio(h, browser, base, vp);
    bad = bad.concat(await everyPdfPanel(h, page, vp));
    h.assert(await h.noOverflow(page), vp + ': the page does not scroll sideways');
    await page.context().close();
  }
  h.assert(!bad.length, bad.slice(0, 6).join('\n'));
};

/* ---------- Fold cards ---------- */
cases['fold cards: title, description, count, live examples and a chevron on the title row; open shows the grid and Show less'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-panel-body details.le-fold.is-card');
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body details.le-fold[data-le-fold^="text-layouts-"]')].map((d) => ({
    id: d.getAttribute('data-le-fold'), card: d.classList.contains('is-card'),
    title: (d.querySelector('summary .le-fold-t') || {}).textContent || '',
    desc: (d.querySelector('summary .le-fold-d') || {}).textContent || '',
    count: +((d.querySelector('summary .le-fold-n') || {}).getAttribute && d.querySelector('summary .le-fold-n').getAttribute('data-n') || 0),
    caps: getComputedStyle(d.querySelector('summary')).textTransform
  })));
  h.assert(cards.length >= 20, 'text layout groups: ' + cards.length);
  cards.forEach((c) => {
    h.assert(c.card && c.title.trim() && c.count > 0, 'a card with a title and a count: ' + JSON.stringify(c));
    h.assert(c.desc.trim().length > 10, 'a description of what is inside: ' + c.id);
    h.assert(c.caps === 'none', 'sentence case, not capitals: ' + c.id);
  });
  /* The first card's examples draw when it scrolls into view: real canvases, not blank. */
  const f = page.locator('#sx-panel-body details[data-le-fold="text-layouts-headlines"]');
  await f.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const d = document.querySelector('details[data-le-fold="text-layouts-headlines"]'); return d && d.querySelectorAll('summary .le-fold-strip canvas').length >= 3; }, null, { timeout: 15000 });
  await page.waitForTimeout(800);
  const strip = await f.evaluate((d) => {
    const cvs = [...d.querySelectorAll('summary .le-fold-strip canvas')];
    const drawn = cvs.filter((cv) => { const x = cv.getContext('2d'), w = cv.width, hh = cv.height; const px = x.getImageData(0, 0, w, hh).data; let ink = 0; for (let i = 0; i < px.length; i += 16) if (px[i] < 120) ink++; return ink > 4; }).length;
    return { n: cvs.length, drawn, chev: !!d.querySelector('summary .le-fold-head .le-fold-chev'), hidden: d.querySelector('summary .le-fold-strip').getAttribute('aria-hidden') };
  });
  h.assert(strip.drawn >= 2, 'examples are drawn: ' + JSON.stringify(strip));
  h.assert(strip.chev, 'the chevron ends the title row (the whole row opens the card): ' + JSON.stringify(strip));
  h.assert.equal(strip.hidden, 'true', 'the strip is decoration for screen readers; the summary says what it is');
  /* Open: the grid, Show less at the bottom; the strip and Expand hide. */
  await f.locator('summary').click();
  await page.waitForSelector('details[data-le-fold="text-layouts-headlines"] .tl-card');
  await page.waitForTimeout(450);
  const open = await f.evaluate((d) => ({ open: d.open, less: !!d.querySelector(':scope > .le-fold-less') && d.querySelector(':scope > .le-fold-less').offsetParent !== null, strip: d.querySelector('summary .le-fold-strip').offsetParent !== null, last: d.lastElementChild.className }));
  h.assert(open.open && open.less && !open.strip && /le-fold-less/.test(open.last), 'open: ' + JSON.stringify(open));
  await f.locator(':scope > .le-fold-less').click();
  await page.waitForTimeout(450);
  h.assert(!(await f.evaluate((d) => d.open)), 'Show less closes it');
  h.assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('le-folds') || '{}')))['text-layouts-headlines'], 0, 'closed state remembered');
  /* Keyboard: the summary is the control; Enter opens. */
  await f.locator('summary').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(450);
  h.assert(await f.evaluate((d) => d.open), 'Enter opens a card');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['fold cards: plain folds from other modules look right without any extra markup; a fold inside a fold stays a row'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  await h.openPanel(page, 'adjust');
  const r = await page.evaluate(() => {
    const d = document.createElement('details');
    d.className = 'le-fold'; d.setAttribute('data-le-fold', 'test-plain');
    d.innerHTML = '<summary>Plain fold <small>3</small></summary><div class="sx-grid sx-grid-3"><button>One</button><button>Two</button><button>Three</button></div><details class="le-fold" data-le-fold="test-inner"><summary>Inner</summary><p>x</p></details>';
    document.getElementById('sx-panel-body').appendChild(d);
    LE.panelux.scan(d);
    const s = d.querySelector('summary');
    return { card: d.classList.contains('is-card'), title: s.querySelector('.le-fold-t').textContent.trim(), n: s.querySelector('.le-fold-n').getAttribute('data-n'), own: getComputedStyle(s.querySelector('small')).display, inner: d.querySelector('details').classList.contains('is-card'), chev: !!s.querySelector('.le-fold-head .le-fold-chev') };
  });
  h.assert(r.card && r.title === 'Plain fold' && r.n === '3' && r.own === 'none', 'a plain fold becomes a card, its own count adopted: ' + JSON.stringify(r));
  h.assert(!r.inner, 'no card inside a card');
  h.assert(r.chev, 'the chevron ends its title row: ' + JSON.stringify(r));
};

/* ---------- Search and chips ---------- */
/* Panel kit (spec 6.2): a search field has no "i" inside it; its help id stays on the field (a pause shows the card). */
cases['search fields carry no "i" (their help stays on the field); chip rows never strand an "i"'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  for (const id of ['text', 'design']) {
    await h.openPanel(page, id);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sx-search')].filter((s) => s.getClientRects().length).map((s) => ({
      i: [...s.querySelectorAll('.le-help-i')].filter((i) => i.getClientRects().length).length,
      help: !!(s.closest('[data-le-help]') || s.querySelector('[data-le-help]')),
      clear: !!s.querySelector('input') && getComputedStyle(s.querySelector('input')).paddingRight
    })));
    h.assert(r.length >= 1, id + ': a search field');
    r.forEach((x) => h.assert(x.i === 0, id + ': no "i" inside the search field: ' + JSON.stringify(x)));
    const stray = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .tl-moods > .le-help-i, #sx-panel-body .tpg-chips > .le-help-i')].filter((i) => i.offsetParent).length);
    h.assert.equal(stray, 0, id + ': no "i" after a row of chips');
  }
};

/* ---------- Resizing ---------- */
cases['resize handle: drag within limits, keyboard, double-click reset, one width remembered for every panel'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  await page.waitForFunction(() => LE.panelResize && LE.panelResize.photo, null, { timeout: 15000 });
  await h.openPanel(page, 'text');
  const handle = page.locator('#sx-panel > .le-resize');
  h.assert.equal(await handle.getAttribute('role'), 'separator', 'a separator');
  const w0 = await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width));
  h.assert.equal(w0, 344, 'default width');
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 300, { steps: 4 });
  await page.mouse.move(box.x + 120, box.y + 300, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const w1 = await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width));
  h.assert(Math.abs(w1 - (w0 + 120 - 6)) <= 8, 'follows the pointer: ' + w1);
  h.assert.equal(await page.evaluate(() => +localStorage.getItem('le-panel-w')), w1, 'remembered');
  h.assert(!(await page.evaluate(() => document.getElementById('sx-panel-body').scrollWidth > document.getElementById('sx-panel-body').clientWidth + 1)), 'text panel reflows at the new width');
  /* Past the largest width: held at the limit. */
  await page.mouse.move(box.x + 120, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 900, box.y + 300, { steps: 6 });
  await page.mouse.up();
  const lim = await page.evaluate(() => LE.panelResize.photo.limits());
  h.assert.equal(await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width)), lim.max, 'held at the largest width');
  /* Keyboard. */
  await handle.focus();
  await page.keyboard.press('Home');
  h.assert.equal(+(await handle.getAttribute('aria-valuenow')), lim.min, 'Home: smallest');
  await page.keyboard.press('ArrowRight');
  h.assert.equal(+(await handle.getAttribute('aria-valuenow')), lim.min + 16, 'Right arrow: 16 px wider');
  /* Same width for another panel: the canvas does not move when switching tools. */
  await h.openPanel(page, 'elements');
  h.assert.equal(await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width)), lim.min + 16, 'one width for every panel');
  /* Double-click: back to the default, forgotten. */
  await handle.dblclick();
  await page.waitForTimeout(100);
  h.assert.equal(await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width)), 344, 'double-click resets');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-panel-w')), null, 'reset forgets the width');
  /* Saved width applies before the first panel draws after a reload. */
  await page.evaluate(() => localStorage.setItem('le-panel-w', '420'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.openPanel(page, 'text');
  h.assert.equal(await page.evaluate(() => Math.round(document.getElementById('sx-panel').getBoundingClientRect().width)), 420, 'restored at once');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['resize handle: dragging far past the smallest width closes the panel; the PDF Studio has the same handle'] = async ({ browser, base, h }) => {
  const page = await photo(h, browser, base, 'desktop');
  await page.waitForFunction(() => LE.panelResize && LE.panelResize.photo, null, { timeout: 15000 });
  await h.openPanel(page, 'layers');
  const box = await page.locator('#sx-panel > .le-resize').boundingBox();
  await page.mouse.move(box.x + 6, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x - 250, box.y + 300, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => document.getElementById('sx-panel').hidden), 'the panel closed');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-panel-w')), null, 'closing keeps the width it had');

  const pdf = await pdfStudio(h, browser, base, 'desktop');
  await pdf.waitForFunction(() => LE.panelResize && LE.panelResize.pdf, null, { timeout: 15000 });
  await pdf.evaluate(() => PS.openPanel('pages'));
  const hd = pdf.locator('#ps-panel > .le-resize');
  await hd.focus();
  await pdf.keyboard.press('End');
  const lim = await pdf.evaluate(() => LE.panelResize.pdf.limits());
  await pdf.waitForTimeout(100);
  h.assert.equal(await pdf.evaluate(() => Math.round(document.getElementById('ps-panel').getBoundingClientRect().width)), lim.max, 'PDF panel widens to its largest');
  h.assert.equal(await pdf.evaluate(() => +localStorage.getItem('le-ps-panel-w')), lim.max, 'remembered for the PDF Studio');
  h.assert(!(await pdf.evaluate(() => document.getElementById('ps-panel-body').scrollWidth > document.getElementById('ps-panel-body').clientWidth + 1)), 'pages panel reflows');
};

module.exports = cases;

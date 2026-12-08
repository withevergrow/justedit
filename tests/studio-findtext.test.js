'use strict';
/* Find and replace text (le-studio-findtext.js): Replace all › Text. Matches grouped by page, Match case / Whole words,
   locked text and template fields left alone, charts and QR codes left out, Replace all as one undo on every page,
   Ctrl+F / Ctrl+H, the canvas jump, phone sizes and every theme. */
const cases = {};
const TOP = '#sx-panel-body';
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];

/* A design with one text layer list per page (pages[i] = [{ text, locked? }]), page history cleared. */
async function setup(h, browser, base, vp, pages) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', 'done'); } catch (e) {} });
  await page.waitForFunction(() => window.LEStudio.pages, null, { timeout: 15000 });
  await page.evaluate((pages) => {
    const c = window.LEStudio;
    pages.forEach((list, i) => {
      if (i > 0) c.pages.add();
      list.forEach((t, k) => c.scene.add(Object.assign({ type: 'text', x: 80, y: 80 + k * 160, w: 800, h: 120, size: 64 }, typeof t === 'string' ? { text: t } : t)));
    });
    c.syncProject();
    c.pages.forget();
  }, pages);
  await page.waitForTimeout(300);
  return page;
}
async function openFind(page) {
  await page.evaluate(() => window.LEStudio.openPanel('replace', { tab: 'text' }));
  await page.waitForSelector(TOP + ' .sx-ft-find input', { timeout: 15000 });
  await page.waitForTimeout(150);
}
async function find(page, q) {
  await page.fill(TOP + ' .sx-ft-find input', q);
  await page.waitForTimeout(250);
}
/* The count (sticky, with the fields) and what the buttons would do, read as one line. */
const status = (page) => page.evaluate((top) => ['.sx-ft-sum', '.sx-ft-note'].map((s) => { const n = document.querySelector(top + ' ' + s); return n && !n.hidden ? n.textContent : ''; }).join(' '), TOP);
const texts = (page) => page.evaluate(() => {
  const c = window.LEStudio; c.syncProject();
  return c.S.project.pages.map((p, i) => (i === c.S.project.activePage ? c.scene.toJSON() : p).layers.filter((l) => l.type === 'text').map((l) => l.text));
});

cases['3 pages: Find lists 2 matches on 2 pages; Replace all changes both; one Ctrl+Z restores both'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Price 10', 'Menu'], ['Nothing here'], ['Price 10 only today']]);
  await openFind(page);
  /* Text sits beside Colours (the tab Replace all opens on) */
  const tabs = await page.$$eval(TOP + ' [role=tab]', (b) => b.map((x) => x.textContent.trim()));
  h.assert.equal(tabs.join(','), 'Colours,Text,Fonts,Styles', 'tabs: ' + tabs);
  h.assert(await page.locator(TOP + ' .sx-ft-foot button').isDisabled(), 'an empty Find disables Replace all');
  await find(page, 'Price 10');
  const s = await status(page);
  h.assert(/2 matches on 2 pages/.test(s), 'status: ' + s);
  h.assert.equal(await page.locator(TOP + ' .sx-ft-group').count(), 2, 'grouped under 2 pages');
  const heads = await page.$$eval(TOP + ' .sx-ft-page', (n) => n.map((x) => x.textContent));
  h.assert(/Page 1/.test(heads[0]) && /Page 3/.test(heads[1]), 'page names and numbers: ' + heads);
  h.assert.equal(await page.locator(TOP + ' .sx-ft-snip mark').first().textContent(), 'Price 10', 'the match is highlighted');
  /* Preview while typing: nothing changes */
  await page.fill(TOP + ' .sx-ft-rep', 'Price 12');
  await page.waitForTimeout(200);
  h.assert(/changes 2 matches to “Price 12”/.test(await status(page)), 'before/after count: ' + await status(page));
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 10', 'Menu'], ['Nothing here'], ['Price 10 only today']]), 'typing in Replace changes nothing');
  await page.click(TOP + ' .sx-ft-foot button');
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 12', 'Menu'], ['Nothing here'], ['Price 12 only today']]), 'both pages changed');
  h.assert(/No matches/.test(await status(page)), 'the list is empty after: ' + await status(page));
  /* One undo from the keyboard, straight away: focus is back in Find, and Ctrl+Z there undoes the change */
  h.assert(await page.evaluate(() => !!document.activeElement.closest('.sx-ft-find')), 'focus is in Find after Replace all');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 10', 'Menu'], ['Nothing here'], ['Price 10 only today']]), 'one Ctrl+Z restores both pages');
  h.assert(/2 matches on 2 pages/.test(await status(page)), 'the list follows the undo: ' + await status(page));
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 12', 'Menu'], ['Nothing here'], ['Price 12 only today']]), 'Ctrl+Shift+Z brings it back on both pages');
  /* typing in Find gives Ctrl+Z back to the field */
  await page.keyboard.type('x');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 12', 'Menu'], ['Nothing here'], ['Price 12 only today']]), 'Ctrl+Z after typing is the field’s own');
  h.assert.noErrors(page);
};

cases['Match case and Whole words narrow the results; a match is replaced on its own; clicking a match goes to it'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Sale starts', 'sale'], ['Wholesale prices', 'SALE now']]);
  await openFind(page);
  await find(page, 'sale');
  h.assert(/4 matches on 2 pages/.test(await status(page)), 'any case, inside words: ' + await status(page));
  await page.click(TOP + ' .pk-chip[data-id=cs]');
  await page.waitForTimeout(200);
  h.assert(/2 matches on 2 pages/.test(await status(page)), 'Match case: ' + await status(page));
  await page.click(TOP + ' .pk-chip[data-id=ww]');
  await page.waitForTimeout(200);
  h.assert(/^1 match\b/.test((await status(page)).trim()), 'Match case + Whole words: ' + await status(page));
  await page.click(TOP + ' .pk-chip[data-id=cs]');
  await page.waitForTimeout(200);
  h.assert(/3 matches on 2 pages/.test(await status(page)), 'Whole words only: ' + await status(page));
  /* Regex characters are plain text */
  await find(page, 's.le');
  h.assert(/No matches/.test(await status(page)), 'a dot is a dot: ' + await status(page));
  await page.click(TOP + ' .pk-chip[data-id=ww]');
  await find(page, 'SALE');
  /* click the match on page 2: the page opens and the layer is selected */
  const hits = TOP + ' .sx-ft-hit';
  const n = await page.locator(hits).count();
  await page.locator(hits).nth(n - 1).click();
  await page.waitForTimeout(500);
  const where = await page.evaluate(() => { const c = window.LEStudio; const l = c.one(); return { active: c.S.project.activePage, text: l && l.text }; });
  h.assert(where.active === 1 && where.text === 'SALE now', 'went to page 2 and selected it: ' + JSON.stringify(where));
  /* Replace one: only that match changes */
  await page.fill(TOP + ' .sx-ft-rep', 'Deal');
  await page.waitForTimeout(150);
  const before = await page.locator(TOP + ' .sx-ft-one').count();
  await page.locator(TOP + ' .sx-ft-one').first().click();
  await page.waitForTimeout(400);
  h.assert.equal(await page.locator(TOP + ' .sx-ft-one').count(), before - 1, 'one match fewer');
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Deal starts', 'sale'], ['Wholesale prices', 'SALE now']]), 'only the first match changed');
  h.assert.noErrors(page);
};

cases['locked text is listed but skipped and reported; template fields are left alone unless Include fields; charts are left out'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [[{ text: 'Team Blue', locked: true }, 'Go Blue'], [{ text: 'Blue team', locked: true }, 'Hi {{Blue}}']]);
  await openFind(page);
  await find(page, 'Blue');
  let s = await status(page);
  h.assert(/4 matches on 2 pages/.test(s), 'locked and field matches are listed: ' + s);
  h.assert(/2 locked, not changed/.test(s), 'locked count stated: ' + s);
  h.assert(/template field/.test(s), 'field noted: ' + s);
  h.assert.equal(await page.locator(TOP + ' .sx-ft-badge.is-lock').count(), 2, 'two Locked badges');
  h.assert.equal(await page.locator(TOP + ' .sx-ft-badge.is-field').count(), 1, 'a Field badge');
  h.assert(await page.locator(TOP + ' .pk-chip[data-id=fields]').isVisible(), 'Include fields is offered when a field matches');
  await page.fill(TOP + ' .sx-ft-rep', 'Red');
  await page.waitForTimeout(150);
  h.assert(/\(1\)/.test(await page.textContent(TOP + ' .sx-ft-foot button')), 'Replace all counts what it changes: ' + await page.textContent(TOP + ' .sx-ft-foot button'));
  await page.click(TOP + ' .sx-ft-foot button');
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Team Blue', 'Go Red'], ['Blue team', 'Hi {{Blue}}']]), 'locked and field text kept');
  await page.click(TOP + ' .pk-chip[data-id=fields]');
  await page.waitForTimeout(150);
  await page.click(TOP + ' .sx-ft-foot button');
  await page.waitForTimeout(400);
  h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Team Blue', 'Go Red'], ['Blue team', 'Hi {{Red}}']]), 'Include fields changes the field');
  /* A chart's labels are its data: counted in one line, never in the list */
  await page.evaluate(() => {
    const c = window.LEStudio;
    const g = c.scene.add({ type: 'group', x: 100, y: 600, w: 300, h: 200, chart: { type: 'bar', data: { columns: ['k', 'v'], rows: [['Green', 1]] } } });
    c.scene.add({ type: 'text', text: 'Green', x: 100, y: 600, w: 300, h: 60, size: 40, groupId: g });
    c.scene.add({ type: 'text', text: 'Green tea', x: 100, y: 800, w: 300, h: 60, size: 40 });
  });
  await find(page, 'Green');
  s = await status(page);
  h.assert(/^1 match\b/.test(s.trim()) && /Also in 1 chart/.test(s), 'chart left out and said once: ' + s);
  h.assert.noErrors(page);
};

cases['Ctrl+F opens the Text tab with focus in Find; Ctrl+H focuses Replace; both are on the shortcut sheet'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Hello world']]);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Control+f');
  await page.waitForSelector(TOP + ' .sx-ft-find input', { timeout: 15000 });
  await page.waitForTimeout(200);
  let f = await page.evaluate(() => { const a = document.activeElement; return { panel: window.LEStudio.S.panel, tab: window.LEStudio.S.panelOpts.tab, find: !!(a && a.closest && a.closest('.sx-ft-find')) }; });
  h.assert(f.panel === 'replace' && f.tab === 'text' && f.find, 'Ctrl+F: ' + JSON.stringify(f));
  await page.keyboard.type('world');
  await page.waitForTimeout(250);
  h.assert(/^1 match/.test((await status(page)).trim()), 'typing finds at once: ' + await status(page));
  /* Enter goes to the match on the canvas */
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => (window.LEStudio.one() || {}).text), 'Hello world', 'Enter selects the match');
  h.assert(await page.locator('.sx-ft-flash').count() >= 1, 'the match flashes on the canvas');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Control+h');
  await page.waitForTimeout(200);
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('sx-ft-rep')), 'Ctrl+H focuses Replace');
  /* In a field, Ctrl+F is left to the browser (the studio does not take it) */
  const taken = await page.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }); document.querySelector('.sx-ft-rep').dispatchEvent(e); return e.defaultPrevented; });
  h.assert(!taken, 'Ctrl+F in a field stays the browser’s');
  await page.evaluate(() => { document.activeElement.blur(); window.LEStudio.closePanel(); });
  await page.keyboard.press('Shift+?');
  await page.waitForTimeout(300);
  const sheet = await page.textContent('#sx-modal');
  h.assert(/Find text/.test(sheet) && /Ctrl F/.test(sheet) && /Find and replace text/.test(sheet) && /Ctrl H/.test(sheet), 'shortcut sheet rows');
  h.assert.noErrors(page);
};

cases['phone 390 and 360 px, every theme light and dark: no sideways scroll, 44 px rows, readable highlight'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await setup(h, browser, base, vp, [['Price 10 on a very long line of menu text that keeps going past the edge of the panel', 'Price 10'], ['Price 10']]);
    await openFind(page);
    await page.locator(TOP + ' .sx-ft-find input').pressSequentially('Price 10', { delay: 20 });
    await page.waitForTimeout(400);
    /* typing raises the sheet, so the count and at least two matches show above the footer */
    const vis = await page.evaluate(() => {
      const b = document.getElementById('sx-panel-body'), foot = b.querySelector('.sx-ft-foot').getBoundingClientRect();
      const rows = [...b.querySelectorAll('.sx-ft-hit')].filter((r) => { const q = r.getBoundingClientRect(); return q.bottom <= foot.top + 1 && q.top >= b.getBoundingClientRect().top; });
      const sum = b.querySelector('.sx-ft-sum').getBoundingClientRect();
      return { rows: rows.length, sum: sum.bottom <= foot.top && sum.top >= 0 };
    });
    h.assert(vis.rows >= 2 && vis.sum, vp + ': matches in view after typing ' + JSON.stringify(vis));
    await page.fill(TOP + ' .sx-ft-rep', 'Price 12');
    await page.waitForTimeout(250);
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    const m = await page.evaluate(() => {
      const b = document.getElementById('sx-panel-body');
      const hit = b.querySelector('.sx-ft-hit'), one = b.querySelector('.sx-ft-one'), chip = b.querySelector('.pk-chip:not([hidden])');
      const inp = b.querySelector('.sx-ft-find input'), rep = b.querySelector('.sx-ft-rep');
      const snip = b.querySelector('.sx-ft-snip');
      return { hit: hit.offsetHeight, one: one.offsetHeight, chip: chip.offsetHeight, inp: inp.offsetHeight, rep: rep.offsetHeight, body: b.scrollWidth - b.clientWidth, snipLen: snip.textContent.length };
    });
    h.assert(m.hit >= 44 && m.one >= 44 && m.chip >= 44 && m.inp >= 40 && m.rep >= 44, vp + ': touch targets ' + JSON.stringify(m));
    h.assert(m.body <= 1, vp + ': the panel does not scroll sideways ' + JSON.stringify(m));
    h.assert(m.snipLen <= 62, vp + ': the preview is capped at 60 characters ' + m.snipLen);
    if (vp === 'phone') {
      for (const theme of ['light', 'dark']) {
        for (const skin of SKINS) {
          await page.evaluate(([s, t]) => { const d = document.documentElement; d.setAttribute('data-theme', t); if (s === 'clear') d.removeAttribute('data-skin'); else d.setAttribute('data-skin', s); }, [skin, theme]);
          await page.waitForTimeout(60);
          const r = await page.evaluate(() => {
            const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
            const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
            const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
            /* the panel's solid colour under the row (walk up to the first opaque background) */
            let n = document.querySelector('#sx-panel-body .sx-ft-snip mark'), bg = null;
            const fg = parse(getComputedStyle(n).color);
            let e = n.closest('.sx-ft-hit');
            while (e && !bg) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length && (c.length < 4 || c[3] > 0.9)) bg = c; e = e.parentElement; }
            bg = bg || [255, 255, 255];
            const a = lum(fg), b = lum(bg);
            return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), ov: document.documentElement.scrollWidth - window.innerWidth };
          });
          h.assert(r.ratio >= 4.5, skin + ' ' + theme + ': match text contrast ' + r.ratio.toFixed(2));
          h.assert(r.ov <= 1, skin + ' ' + theme + ': no sideways scroll');
        }
      }
    }
    /* Replace all works from the phone sheet too */
    await page.click(TOP + ' .sx-ft-foot button');
    await page.waitForTimeout(400);
    h.assert.equal(JSON.stringify(await texts(page)), JSON.stringify([['Price 12 on a very long line of menu text that keeps going past the edge of the panel', 'Price 12'], ['Price 12']]), vp + ': replaced');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* Undo across pages (le-studio-color.js applyAcross): page changes, steps that touch only other pages, and new edits
   after an undo never bring back or lose a change. */
const T = (page) => texts(page).then((x) => JSON.stringify(x));
const J = (x) => JSON.stringify(x);
async function replaceAll(page, q, r) {
  await find(page, q);
  await page.fill(TOP + ' .sx-ft-rep', r);
  await page.waitForTimeout(200);
  await page.click(TOP + ' .sx-ft-foot button');
  await page.waitForTimeout(400);
}
const undo = (page) => page.evaluate(() => window.LEStudio.scene.undo()).then(() => page.waitForTimeout(250));

cases['after Replace all, going to another page (a match row) keeps the change on every page; the toast Undo still works there'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [[{ text: 'Price 10 locked', locked: true }, 'Price 10'], ['Price 10 again'], ['Price 10 last']]);
  await openFind(page);
  await replaceAll(page, 'Price 10', 'Price 12');
  h.assert.equal(await T(page), J([['Price 10 locked', 'Price 12'], ['Price 12 again'], ['Price 12 last']]), 'replaced');
  /* the locked row on page 1 is still listed: clicking it opens page 1 */
  await page.locator(TOP + ' .sx-ft-hit').first().click();
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.activePage), 0, 'page 1 open');
  h.assert.equal(await T(page), J([['Price 10 locked', 'Price 12'], ['Price 12 again'], ['Price 12 last']]), 'nothing came back after the page change');
  h.assert(/Page 1 open/.test(await page.textContent(TOP + ' .sx-ft-page')), 'the list marks the open page: ' + await page.textContent(TOP + ' .sx-ft-page'));
  await page.evaluate(() => window.LEStudio.switchPage(2));
  await page.waitForTimeout(300);
  h.assert.equal(await T(page), J([['Price 10 locked', 'Price 12'], ['Price 12 again'], ['Price 12 last']]), 'still there after another page change');
  /* the toast's Undo changes it back on every page, even after the page changes */
  await openFind(page);
  await replaceAll(page, 'Price 12', 'Price 15');
  h.assert.equal(await T(page), J([['Price 10 locked', 'Price 15'], ['Price 15 again'], ['Price 15 last']]), 'second change');
  await page.evaluate(() => window.LEStudio.switchPage(1));
  await page.waitForTimeout(300);
  const btn = page.getByRole('button', { name: 'Undo', exact: true }).last();
  h.assert(await btn.count() > 0, 'the toast offers Undo');
  await btn.click();
  await page.waitForTimeout(400);
  h.assert.equal(await T(page), J([['Price 10 locked', 'Price 12'], ['Price 12 again'], ['Price 12 last']]), 'toast Undo after a page change');
  h.assert.noErrors(page);
};

cases['a change only on other pages is its own undo step; two single replaces undo one at a time; nothing else is undone'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Price 10'], ['Price 10'], []]);
  await page.evaluate(() => { const c = window.LEStudio; c.scene.add({ type: 'text', text: 'Hello', x: 80, y: 80, w: 800, h: 120, size: 64 }); });
  await page.waitForTimeout(200);
  await openFind(page);
  await replaceAll(page, 'Price 10', 'Price 12');
  h.assert.equal(await T(page), J([['Price 12'], ['Price 12'], ['Hello']]), 'replaced on pages 1 and 2 (page 3 open)');
  h.assert(await page.evaluate(() => window.LEStudio.scene.canUndo()), 'Undo is on');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10'], ['Price 10'], ['Hello']]), 'one undo: pages 1 and 2 back, Hello kept');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.waitForTimeout(250);
  h.assert.equal(await T(page), J([['Price 12'], ['Price 12'], ['Hello']]), 'redo');
  await undo(page);
  /* two single replaces on pages that are not open */
  await find(page, 'Price 10');
  await page.fill(TOP + ' .sx-ft-rep', 'Price 12');
  await page.waitForTimeout(200);
  await page.locator(TOP + ' .sx-ft-one').nth(1).click();
  await page.waitForTimeout(400);
  await page.locator(TOP + ' .sx-ft-one').nth(0).click();
  await page.waitForTimeout(400);
  h.assert.equal(await T(page), J([['Price 12'], ['Price 12'], ['Hello']]), 'two single replaces');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10'], ['Price 12'], ['Hello']]), 'first undo: page 1 only');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10'], ['Price 10'], ['Hello']]), 'second undo: page 2');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10'], ['Price 10'], []]), 'third undo: the Hello layer, nothing more');
  h.assert.noErrors(page);
};

cases['undo Replace all, then an unrelated edit: the other pages keep the original text'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Price 10', 'Menu'], ['Price 10 again'], ['Price 10 last']]);
  await page.evaluate(() => window.LEStudio.switchPage(0));
  await page.waitForTimeout(300);
  await openFind(page);
  await replaceAll(page, 'Price 10', 'Price 12');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10', 'Menu'], ['Price 10 again'], ['Price 10 last']]), 'undone');
  await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.toJSON().layers.find((x) => x.text === 'Menu'); c.scene.update(l.id, { x: l.x + 40 }); });
  await page.waitForTimeout(250);
  h.assert.equal(await T(page), J([['Price 10', 'Menu'], ['Price 10 again'], ['Price 10 last']]), 'the edit did not bring the replacement back');
  await undo(page);
  h.assert.equal(await T(page), J([['Price 10', 'Menu'], ['Price 10 again'], ['Price 10 last']]), 'undoing the edit changes no text');
  h.assert.noErrors(page);
};

cases['the list follows page changes and edits; This page only changes only what it lists; a stale row says so'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', [['Soup Price 10', 'Tea Price 10'], ['Steak Price 10']]);
  await page.evaluate(() => window.LEStudio.switchPage(0));
  await page.waitForTimeout(300);
  await openFind(page);
  await find(page, 'Price 10');
  await page.click(TOP + ' .pk-chip[data-id=page]');
  await page.waitForTimeout(200);
  h.assert(/2 matches on this page/.test(await status(page)), 'page 1: ' + await status(page));
  await page.evaluate(() => window.LEStudio.cmd('page:1'));
  await page.waitForTimeout(500);
  h.assert(/1 match on this page/.test(await status(page)), 'after the page change: ' + await status(page));
  h.assert(/Steak/.test(await page.textContent(TOP + ' .sx-ft-list')), 'lists page 2');
  await page.fill(TOP + ' .sx-ft-rep', '');
  await page.waitForTimeout(150);
  await page.click(TOP + ' .sx-ft-foot button');
  await page.waitForTimeout(400);
  h.assert.equal(await T(page), J([['Soup Price 10', 'Tea Price 10'], ['Steak ']]), 'only what was listed changed');
  await undo(page);
  await page.click(TOP + ' .pk-chip[data-id=page]');
  await page.waitForTimeout(200);
  /* an edit while focus is in Replace with: the list catches up */
  await page.fill(TOP + ' .sx-ft-rep', 'Price 12');
  await page.waitForTimeout(150);
  await page.evaluate(() => { const c = window.LEStudio; const l = c.scene.toJSON().layers[0]; c.scene.update(l.id, { text: 'Steak Price 10 or Price 10' }); });
  await page.waitForTimeout(400);
  h.assert(/4 matches on 2 pages/.test(await status(page)), 'list updated after the edit: ' + await status(page));
  /* a row that is out of date (changed behind the list's back) is not changed silently */
  await page.evaluate(() => { window.LEStudio.scene._doc.layers[0].text = 'Steak only'; });
  const hit = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sx-ft-hit')].findIndex((b) => /Steak/.test(b.textContent)));
  h.assert(hit >= 0, 'a Steak row is listed');
  await page.locator(TOP + ' .sx-ft-one').nth(hit).click();
  await page.waitForTimeout(400);
  h.assert(/text changed/.test(await page.textContent('body')), 'says the text changed');
  h.assert(!/Steak/.test(await page.textContent(TOP + ' .sx-ft-list')), 'and the list is up to date');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._doc.layers[0].text), 'Steak only', 'the text was left as it is');
  h.assert.noErrors(page);
};

cases['empty Replace with: Replace all waits; Whole words finds a match next to a rejected one; previews keep the match in view; row names say the match'] = async ({ browser, base, h }) => {
  const long = 'Our team is proud to serve the best coffee in town. Price 10 for a large cup, every day.';
  const page = await setup(h, browser, base, 'desktop', [[{ text: long, locked: true }, 'ba-a-a', 'Hi Blue and Blue']]);
  await page.evaluate(() => { window.LEStudioPanels && window.LEStudioPanels._findText && (window.LEStudioPanels._findText.state.rTouched = false); });
  await openFind(page);
  await page.evaluate(() => { window.LEStudioPanels._findText.state.rTouched = false; });
  await find(page, 'Price 10');
  const pb = page.locator(TOP + ' .sx-ft-foot button');
  h.assert(await pb.isDisabled(), 'Replace all waits for Replace with');
  h.assert.equal((await pb.textContent()).trim(), 'Replace all', 'label stays Replace all: ' + await pb.textContent());
  h.assert.equal(await page.locator(TOP + ' .sx-ft-one').count(), 0, 'no row buttons before Replace with is used');
  /* the preview: at most 12 characters before the match */
  const snip = await page.textContent(TOP + ' .sx-ft-snip');
  h.assert(snip.indexOf('Price 10') <= 13, 'match near the start of the preview: ' + snip);
  const name = await page.getAttribute(TOP + ' .sx-ft-hit', 'aria-label');
  h.assert(/Price 10/.test(name) && /Match 1 of 1 on Page 1/.test(name), 'row name: ' + name);
  /* the help "i" is not inside the live count */
  h.assert.equal(await page.locator(TOP + ' .sx-ft-sum .le-help-i').count(), 0, 'no help button in the count');
  /* Whole words: "a-a" at the end of "ba-a-a" */
  const r = await page.evaluate(() => window.LEStudioPanels._findText.scan(window.LEStudio, { q: 'a-a', ww: true, cs: false, scope: 'all' }).hits.map((x) => x.start));
  h.assert.equal(J(r), J([3]), 'whole-word match after a rejected one: ' + J(r));
  /* Replace with nothing is a choice: once the field is used, the note says so in the button's words */
  await find(page, 'Blue');
  await page.click(TOP + ' .sx-ft-rep');
  await page.waitForTimeout(150);
  h.assert(/Replace with is empty: Replace all deletes 2 matches/.test(await status(page)), 'note: ' + await status(page));
  h.assert(!(await pb.isDisabled()), 'enabled once Replace with is used');
  h.assert.noErrors(page);
};

module.exports = cases;

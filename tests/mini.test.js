'use strict';
/* Mini apps (docs/MINIAPPS.md): every app passes the contract checks (scripts/mini/preview.html runs them in the page),
   the studio shell works on the fixture app (scripts/mini/studio-dev.html: library, settings, undo, storage, outputs,
   phone layout), and a generated page loads and mounts. */
const cases = {};
const IDS = ['calendar', 'worksheet', 'questionpaper', 'timetable', 'flashcards', 'puzzle', 'bingo', 'planner', 'reportcard'];
const DEV = '/scripts/mini/studio-dev.html';

IDS.forEach((id) => {
  cases['app ' + id + ': the contract checks pass'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/scripts/mini/preview.html', 'desktop');
    await page.waitForFunction(() => window.MiniPreview && window.LE && window.LE.mini);
    const res = await page.evaluate((i) => window.MiniPreview.check(i), id);
    const bad = res.filter((r) => !r.ok).map((r) => r.name + (r.detail ? ' (' + r.detail + ')' : ''));
    h.assert.equal(bad.join('; '), '', id + ': ' + bad.length + ' of ' + res.length + ' checks failed');
    h.assert.noErrors(page);
  };
});

async function shell(browser, base, h, viewport, url) {
  const page = await h.open(browser, base, url || DEV, viewport || 'desktop');
  await page.waitForFunction(() => window.LEMiniLab);
  await page.evaluate(() => window.LEMiniLab.ready.then(() => window.LEMiniLab.flush()));
  await page.waitForSelector('.ms[data-state="ready"] .ms-sheet .mp-page');
  return page;
}
const state = (page) => page.evaluate(() => window.LEMiniLab.state());
const settled = (page) => page.evaluate(() => new Promise((r) => setTimeout(r, 220)).then(() => window.LEMiniLab.flush())).then(() => page.waitForTimeout(60));
const pageText = (page) => page.evaluate(() => document.querySelector('.ms-sheet .mp-page').textContent);

cases['shell: templates are listed in groups and their thumbnails are drawn'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  h.assert.equal(await page.locator('.ms-left .ms-card:not(.is-saved)').count(), 8, 'eight template cards');
  h.assert.equal(await page.locator('.ms-left .ms-lib-sec .ms-h').count(), 3, 'two groups and Saved');
  await page.waitForFunction(() => document.querySelectorAll('.ms-left .ms-thumb.is-in .mp-page').length >= 4, null, { timeout: 20000 });
  const fit = await page.evaluate(() => { const t = document.querySelector('.ms-thumb.is-in'), p = t.querySelector('.mp-page').getBoundingClientRect(), b = t.getBoundingClientRect(); return Math.abs(p.width - b.width) < 2; });
  h.assert(fit, 'a thumbnail page is scaled to its card');
  const unlabeled = await page.evaluate(() => [...document.querySelectorAll('.ms button')].filter((b) => !(b.textContent || '').trim() && !b.getAttribute('aria-label')).length);
  h.assert.equal(unlabeled, 0, 'no button without a label');
  h.assert.equal(await page.locator('.ms-private').count(), 1, 'the privacy line appears once');
  h.assert.equal((await page.textContent('.ms-private')).trim(), 'Works offline. Your bills, IDs, and photos never leave your device.', 'the privacy line, word for word');
  h.assert.equal(await page.locator('.ms-menu-more a.ms-item').count(), 9, 'More makers lists the nine apps');
  await page.click('.ms-left [data-pick="t:long-list"]');
  await settled(page);
  h.assert((await state(page)).pages >= 3, 'a template with a long list runs over several pages');
  h.assert(/Page 1 of \d/.test(await page.textContent('.ms-pageno')), 'the page indicator shows the count');
  h.assert.noErrors(page);
};

cases['shell: typing changes the page and keeps focus and the caret'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  const input = page.locator('.ms-f-text[data-f="title"] input');
  await input.click();
  await input.press('End');
  await page.keyboard.type(' for Friday', { delay: 15 });
  await settled(page);
  h.assert((await pageText(page)).includes('Homework list for Friday'), 'the page shows the new title');
  const f = await page.evaluate(() => { const a = document.activeElement; return { k: a.getAttribute('data-k'), at: a.selectionStart, len: a.value.length, same: a === document.querySelector('.ms-f-text[data-f="title"] input') }; });
  h.assert(f.same && f.k === 'title', 'focus stays in the title box');
  h.assert.equal(f.at, f.len, 'the caret stays at the end');
  await page.keyboard.type('!');
  h.assert.equal(await input.inputValue(), 'Homework list for Friday!', 'typing carries on in the same box');
  h.assert.noErrors(page);
};

cases['shell: rows add, move, duplicate and remove'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  const count = async () => (await state(page)).spec.items.length;
  h.assert.equal(await count(), 8, 'eight tasks to begin with');
  await page.click('.ms-add[data-k="items:add"]');
  h.assert.equal(await count(), 9, 'Add a task adds one');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-k')), 'items.8.text', 'the new row is open with its first box focused');
  await page.keyboard.type('Feed the fish');
  await settled(page);
  h.assert((await pageText(page)).includes('Feed the fish'), 'the new task is on the page');
  await page.click('[data-k="items.8:up"]');
  h.assert.equal((await state(page)).spec.items[7].text, 'Feed the fish', 'Move up moves it');
  await page.click('[data-k="items.7:dup"]');
  h.assert.equal(await count(), 10, 'Duplicate adds a copy');
  h.assert.equal((await state(page)).spec.items[8].text, 'Feed the fish', 'the copy sits after it');
  await page.click('[data-k="items.7:del"]');
  h.assert.equal(await count(), 9, 'Remove takes one away');
  const labels = await page.evaluate(() => [...document.querySelectorAll('.ms-row.is-open .ms-row-acts button')].slice(0, 4).map((b) => b.textContent));
  h.assert.equal(labels.join('|'), 'Move up|Move down|Duplicate|Remove', 'the row actions are labelled');
  h.assert.noErrors(page);
};

cases['shell: undo and redo, by button and by keyboard'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  h.assert(await page.isDisabled('.ms-undo'), 'Undo starts disabled');
  await page.fill('.ms-f-text[data-f="title"] input', 'First');
  await page.waitForTimeout(1300);
  await page.click('.ms-fold-h[data-k="fold:Look"]');
  await page.click('.ms-f-toggle[data-f="numbered"] .ms-toggle');
  h.assert.equal((await state(page)).spec.numbered, false, 'the switch is off');
  await page.click('.ms-undo');
  h.assert.equal((await state(page)).spec.numbered, true, 'Undo turns it back on');
  await h.key(page, 'z', { ctrl: true });
  h.assert.equal((await state(page)).spec.title, 'Homework list', 'Ctrl+Z undoes the title');
  h.assert.equal(await page.inputValue('.ms-f-text[data-f="title"] input'), 'Homework list', 'the box shows the old title');
  await h.key(page, 'z', { ctrl: true, shift: true });
  h.assert.equal((await state(page)).spec.title, 'First', 'Ctrl+Shift+Z redoes it');
  await page.click('.ms-redo');
  h.assert.equal((await state(page)).spec.numbered, false, 'Redo redoes the switch');
  await page.click('.ms-reset');
  h.assert.equal((await state(page)).spec.title, 'Homework list', 'Start again from this template');
  h.assert.noErrors(page);
};

cases['shell: a select hides a control through when, and keeps focus'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.click('.ms-fold-h[data-k="fold:Look"]');
  h.assert(await page.isVisible('.ms-f-toggle[data-f="numbered"]'), 'Number the tasks shows with Lines');
  await page.click('.ms-f-select[data-f="style"] [data-k="style:1"]');
  h.assert.equal(await page.locator('.ms-f-toggle[data-f="numbered"]').count(), 0, 'it is gone with Tick boxes');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-k')), 'style:1', 'focus stays on the choice');
  h.assert.equal(await page.getAttribute('[data-k="style:1"]', 'aria-checked'), 'true', 'the choice is marked');
  await settled(page);
  h.assert((await pageText(page)).includes('☐'), 'the page shows tick boxes');
  /* a slider draws while it moves and the value shows beside it */
  await page.focus('.ms-f-range[data-f="size"] input');
  await page.keyboard.press('ArrowRight');
  h.assert.equal((await state(page)).spec.size, 11.5, 'the slider changes the size');
  h.assert.equal((await page.textContent('.ms-f-range[data-f="size"] .ms-out')).trim(), '11.5 pt', 'with its unit');
  h.assert.noErrors(page);
};

cases['shell: zoom fits the width, steps and goes to 100%'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  const s0 = await state(page);
  h.assert.equal(s0.zoomMode, 'fit', 'starts at Fit width');
  const fits = await page.evaluate(() => { const st = document.querySelector('.ms-stage'), sh = document.querySelector('.ms-sheet').getBoundingClientRect(); return sh.width <= st.clientWidth && st.scrollWidth <= st.clientWidth + 1; });
  h.assert(fits, 'the page fits the stage');
  await page.click('[data-zoom="1"]');
  const w = await page.evaluate(() => document.querySelector('.ms-sheet .mp-page').getBoundingClientRect().width);
  h.assert(Math.abs(w - 210 * 96 / 25.4) < 1.5, '100% shows the page at its real size (' + w + ')');
  await page.click('[data-zoom="in"]');
  h.assert.equal((await state(page)).zoom, 1.25, 'plus steps up');
  await page.click('[data-zoom="out"]'); await page.click('[data-zoom="out"]');
  h.assert.equal((await state(page)).zoom, 0.9, 'minus steps down');
  h.assert.equal((await page.textContent('.ms-zoom-v')).trim(), '90%', 'the readout follows');
  await page.click('[data-zoom="fit"]');
  h.assert.equal((await state(page)).zoomMode, 'fit', 'Fit width again');
  h.assert.noErrors(page);
};

cases['shell: the last pages come back after a reload, and saved copies are kept'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.fill('.ms-f-text[data-f="title"] input', 'Kept title');
  await settled(page);
  await page.click('.ms-save');
  h.assert.equal((await state(page)).saved.length, 1, 'Save a copy keeps one');
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.LEMiniLab.ready.then(() => window.LEMiniLab.flush()));
  h.assert.equal((await state(page)).spec.title, 'Kept title', 'the title is restored');
  h.assert((await pageText(page)).includes('Kept title'), 'and drawn');
  h.assert.equal(await page.locator('.ms-saved .ms-card').count(), 1, 'the saved copy is listed');
  await page.click('.ms-saved [data-ren]');
  await page.fill('.ms-rename', 'Week 3');
  await page.keyboard.press('Enter');
  h.assert.equal((await state(page)).saved[0].name, 'Week 3', 'Rename');
  await page.click('.ms-saved [data-del]');
  h.assert.equal((await state(page)).saved.length, 1, 'Delete asks first');
  await page.click('.ms-saved [data-del]');
  h.assert.equal((await state(page)).saved.length, 0, 'then deletes');
  const deep = await shell(browser, base, h, 'desktop', DEV + '?template=boxes');
  h.assert.equal((await state(deep)).template, 'boxes', '?template= opens that template');
  h.assert(!/template=/.test(deep.url()), 'and leaves the link clean');
  h.assert.noErrors(page);
};

cases['shell: a settings file saves and opens again'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.fill('.ms-f-text[data-f="title"] input', 'Round trip');
  await page.click('.ms-dl');
  const dl = await h.capture(page, () => page.click('.ms-menu-dl [data-act="savefile"]'));
  h.assert(/\.json$/.test(dl.name), 'a .json file (' + dl.name + ')');
  const data = JSON.parse(dl.buf.toString('utf8'));
  h.assert(data.kind === 'lemini' && data.app === 'fixture' && data.v === 1 && data.spec.title === 'Round trip', 'kind, app, v and spec');
  await page.click('.ms-left [data-pick="t:boxes"]');
  h.assert.equal((await state(page)).spec.title, 'Homework list', 'another template is open');
  data.spec.title = 'From a file'; data.spec.size = 9999; data.spec.evil = '<script>'; data.spec.accent = 'red';
  await page.setInputFiles('.ms-file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  await page.waitForFunction(() => window.LEMiniLab.state().spec.title === 'From a file');
  const s = (await state(page)).spec;
  h.assert(s.size === 18 && s.evil === undefined && /^#[0-9A-F]{6}$/.test(s.accent), 'the file is cleaned on the way in');
  await page.setInputFiles('.ms-file', { name: 'y.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ kind: 'lemini', app: 'calendar', v: 1, spec: {} })) });
  await page.waitForFunction(() => /Calendar maker/.test(document.querySelector('.ms-status').textContent));
  h.assert.equal((await state(page)).spec.title, 'From a file', 'a file for another maker is refused');
  h.assert.noErrors(page);
};

cases['shell: Download PDF gives every page at the paper size'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.click('.ms-left [data-pick="t:long-list"]');
  await settled(page);
  const n = (await state(page)).pages;
  await page.click('.ms-dl');
  const dl = await h.capture(page, () => page.click('.ms-menu-dl [data-act="pdf"]'), 60000);
  h.assert(/\.pdf$/.test(dl.name), 'a .pdf file (' + dl.name + ')');
  const info = await h.pdfRead(browser, base, dl.buf);
  h.assert.equal(info.pages, n, 'one PDF page for each page');
  h.assert.equal(info.sizes[0].join('x'), '595x842', 'A4 in points');
  await page.waitForFunction(() => /Saved to Downloads/.test(document.querySelector('.ms-status').textContent));
  h.assert(!(await page.evaluate(() => !!window.html2canvas)), 'the pages were drawn without the fallback');
  /* the picture really holds the page: dark ink where the title is, the accent line under it */
  const ink = await page.evaluate(async () => {
    const cv = await window.LEMiniLab.picture(1), g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, Math.round(cv.height * 0.2)).data;
    let dark = 0, blue = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 70) dark++; if (d[i + 2] > 150 && d[i] < 90) blue++; }
    return { w: cv.width, h: cv.height, dark, blue };
  });
  h.assert(Math.abs(ink.w - Math.round(210 / 25.4 * 200)) <= 2, 'about 200 dots per inch (' + ink.w + ' px wide)');
  h.assert(ink.dark > 2000 && ink.blue > 500, 'text and the coloured rule are in the picture (' + ink.dark + ', ' + ink.blue + ')');
  h.assert.noErrors(page);
};

cases['shell: Download pictures gives a PNG for one page and a zip for several'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.click('.ms-dl');
  const one = await h.capture(page, () => page.click('.ms-menu-dl [data-act="pictures"]'), 60000);
  const img = h.imageInfo(one.buf);
  h.assert(/\.png$/.test(one.name) && img.type === 'png', 'a PNG (' + one.name + ')');
  h.assert(Math.abs(img.w / img.h - 210 / 297) < 0.005, 'at the proportions of the paper');
  await page.click('.ms-left [data-pick="t:long-list"]');
  await settled(page);
  await page.waitForFunction(() => !window.LEMiniLab.state().busy);
  await page.click('.ms-dl');
  const zip = await h.capture(page, () => page.click('.ms-menu-dl [data-act="pictures"]'), 60000);
  h.assert(/\.zip$/.test(zip.name) && zip.buf.slice(0, 2).toString() === 'PK', 'a zip (' + zip.name + ')');
  const names = (zip.buf.toString('latin1').match(/page \d+\.png/g) || []);
  h.assert.equal(new Set(names).size, (await state(page)).pages, 'one picture for each page');
  h.assert.noErrors(page);
};

cases['shell: Print uses the exact paper size and only the pages'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  h.assert(/size:\s*210mm 297mm;\s*margin:\s*0/.test(await page.textContent('#ms-print-style')), 'the @page rule for A4');
  await page.click('.ms-fold-h[data-k="fold:Paper"]');
  await page.click('.ms-f-select[data-f="orientation"] [data-k="orientation:1"]');
  await settled(page);
  h.assert(/size:\s*297mm 210mm/.test(await page.textContent('#ms-print-style')), 'it follows the paper');
  await page.click('.ms-left [data-pick="t:long-list"]');
  await settled(page);
  const n = (await state(page)).pages;
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed = document.querySelectorAll('#ms-printbox > .mp-page').length; }; });
  await page.click('.ms-dl');
  await page.click('.ms-menu-dl [data-act="print"]');
  await page.waitForFunction(() => window.__printed > 0);
  h.assert.equal(await page.evaluate(() => window.__printed), n, 'every page is in the print copy');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const info = await h.pdfRead(browser, base, pdf);
  h.assert.equal(info.pages, n, 'the printout has one sheet for each page');
  h.assert.equal(info.sizes[0].join('x'), '595x842', 'at A4');
  h.assert(/revision/i.test(info.text.replace(/\s+/g, '')) || info.text.replace(/\s+/g, '').length > 300, 'with real text (' + info.text.slice(0, 60) + ')');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  h.assert.equal(await page.locator('#ms-printbox').count(), 0, 'the print copy is cleared afterwards');
  h.assert.noErrors(page);
};

cases['shell: menus open, close with Escape, and a photo can be chosen and removed'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h);
  await page.click('.ms-more');
  h.assert(await page.isVisible('.ms-menu-more'), 'More makers opens');
  await page.keyboard.press('Escape');
  h.assert(!(await page.isVisible('.ms-menu-more')), 'Escape closes it');
  h.assert.equal(await page.evaluate(() => document.activeElement.className.includes('ms-more')), true, 'focus returns to the button');
  await page.click('.ms-fold-h[data-k="fold:Look"]');
  await page.click('.ms-f-image[data-f="photo"] [data-k="photo:s0"]');
  h.assert.equal((await state(page)).spec.photo, 'sample:nature-01', 'a sample photo');
  await page.setInputFiles('.ms-f-image[data-f="photo"] input[type=file]', h.PHOTO(0));
  await page.waitForFunction(() => /^pic:/.test(window.LEMiniLab.state().spec.photo), null, { timeout: 15000 });
  await settled(page);
  h.assert(await page.evaluate(() => { const i = document.querySelector('.ms-sheet .fx-pic'); return !!i && /^blob:/.test(i.src); }), 'the chosen photo is on the page');
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.LEMiniLab.ready.then(() => window.LEMiniLab.flush()));
  await page.waitForFunction(() => { const i = document.querySelector('.ms-sheet .fx-pic'); return !!i && i.complete; });
  h.assert(await page.evaluate(() => { const i = document.querySelector('.ms-sheet .fx-pic'); return /^blob:/.test(i.src) && i.naturalWidth > 0 && i.naturalWidth <= 1600; }), 'it is still there after a reload, at most 1600 px');
  await page.click('.ms-fold-h[data-k="fold:Look"]');
  await page.click('.ms-f-image[data-f="photo"] [data-k="photo:remove"]');
  h.assert.equal((await state(page)).spec.photo, '', 'Remove takes it off');
  h.assert.noErrors(page);
};

cases['shell: a 360 px phone has the pages first, tabs, and no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h, 'small');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const order = await page.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top; return y('.ms-stage') < y('.ms-tabs') && y('.ms-tabs') < y('.ms-left'); });
  h.assert(order, 'pages, then the tabs, then the panel');
  h.assert(await page.isVisible('.ms-left') && !(await page.isVisible('.ms-right')), 'Templates shows first');
  await page.click('.ms-tabs [data-tab="settings"]');
  h.assert(await page.isVisible('.ms-right') && !(await page.isVisible('.ms-left')), 'Settings tab');
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.waitForTimeout(100);
  const box = await page.locator('.ms-dl').boundingBox();
  h.assert(box && box.y >= 0 && box.y < 120, 'Download stays on screen while scrolling');
  await page.click('.ms-dl');
  const m = await page.locator('.ms-menu-dl').boundingBox();
  h.assert(m.x >= 0 && m.x + m.width <= 360, 'the Download menu fits the screen');
  await page.keyboard.press('Escape');
  const sheet = await page.evaluate(() => { const st = document.querySelector('.ms-stage'); return st.scrollWidth <= st.clientWidth + 1; });
  h.assert(sheet, 'the page fits the stage width');
  h.assert(await h.noOverflow(page), 'still no sideways scroll');
  h.assert.noErrors(page);
};

cases['a generated page loads and mounts its app'] = async ({ browser, base, h }) => {
  const page = await shell(browser, base, h, 'desktop', '/calendar-maker/');
  const s = await state(page);
  h.assert(s.app === 'calendar' && s.pages >= 1, 'the calendar is drawn');
  h.assert.equal((await page.textContent('.ms-name')).trim(), 'Calendar maker', 'its name is in the top bar');
  h.assert(await page.locator('.ms-left .ms-card').count() >= 8, 'its templates are listed');
  h.assert(await page.locator('.ms-fold').count() >= 2, 'its settings are grouped');
  const head = await page.evaluate(() => ({ t: document.title.length, d: document.querySelector('meta[name=description]').content.length, c: document.querySelector('link[rel=canonical]').href, ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].map((x) => x['@type']).join(','), about: !!document.querySelector('#about h2'), above: document.querySelector('.ms').getBoundingClientRect().height <= window.innerHeight + 1 }));
  h.assert(head.t < 60 && head.d < 160, 'title and description lengths');
  h.assert.equal(head.c, 'https://justedit.io/calendar-maker/', 'canonical');
  h.assert.equal(head.ld, 'WebApplication,BreadcrumbList,FAQPage', 'structured data');
  h.assert(head.about && head.above, 'the app fills the first screen and About sits under it');
  h.assert.noErrors(page);
};

module.exports = cases;

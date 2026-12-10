'use strict';
/* Makers, Create many, the brand kit and the collage builder from a person's side, mostly on a phone: work that survives a
   reload, a list that says it was read, a typo fixed from the preview, colours removed by tapping, and bars that do not
   crowd or contradict. */
const cases = {};

const CSV = ['Student Name,Class,Award'].concat(Array.from({ length: 40 }, (x, i) => ['Aarav Sharma', 'Diya Patel', 'Kabir Singh', 'Ananya Iyer'][i % 4] + ' ' + (i + 1) + ',Class ' + (5 + i % 3) + ',Science fair')).join('\n');

cases['documents: an unfinished invoice comes back after a reload, Start a new one starts fresh, and no empty "Business" is offered'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=documents&kind=tax-invoice&country=IN', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.pdm-wz-intro'));
  await page.click('[data-act="wz-next"]');
  await page.waitForFunction(() => document.querySelector('.pdm-wz[data-step]'));
  const from = await page.evaluate(() => [...document.querySelectorAll('.pdm-wz button')].map((b) => b.textContent.trim()));
  h.assert(!from.some((t) => /^Business\s*Business profile/.test(t)), 'the empty starting profile is not a choice: ' + JSON.stringify(from));
  h.assert(from.some((t) => /^Set up my business/.test(t)), 'a first visit offers Set up my business: ' + JSON.stringify(from));
  /* to the lines, change the first one, and reload at once (well inside the 2.5 s autosave) */
  for (let i = 0; i < 2; i++) { await page.click('[data-act="wz-next"]'); await page.waitForTimeout(300); }
  await page.waitForFunction(() => document.querySelector('.pdm-wz textarea'));
  await page.fill('.pdm-wz textarea', 'Plain cotton kurta');
  await page.waitForTimeout(250);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('.pdm-wz-intro'));
  const back = await page.evaluate(() => ({ kicker: document.querySelector('.pdm-wz-kicker').textContent, line: JSON.stringify(PS.docs3.state().doc.items[0]) }));
  h.assert(/Picked up where you left off/i.test(back.kicker), 'the intro says it was resumed: ' + back.kicker);
  h.assert(/Plain cotton kurta/.test(back.line), 'the changed line is back: ' + back.line);
  await page.click('[data-act="wz-start-over"]');
  await page.waitForFunction(() => !/Picked up/i.test(document.querySelector('.pdm-wz-kicker').textContent));
  h.assert(!/Plain cotton kurta/.test(JSON.stringify(await page.evaluate(() => PS.docs3.state().doc.items))), 'Start a new one opens a fresh document');
  h.assert.equal(await page.evaluate(() => LE.docs.store.drafts().length), 1, 'the resumed one stays saved on this device');
  /* Back forgets it: the next visit starts new */
  await page.click('.pdm-close');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('.pdm-wz-kicker'));
  h.assert(!/Picked up/i.test(await page.textContent('.pdm-wz-kicker')), 'after Back, a visit starts a new document');
  h.assert.noErrors(page);
};

async function certificateList(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/?make=certificate&for=school', vp);
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.mk-foot .mk-many'));
  await page.click('.mk-foot .mk-many');
  await page.waitForFunction(() => { const b = window.LEStudioVariables && LEStudioVariables.bulk(); return b && b.step === 'list' && document.querySelector('#vx-paste'); }, null, { timeout: 30000 });
  await page.waitForTimeout(200);
  return page;
}

cases['Create many on a phone: no keyboard by itself, the chosen file is named on screen, "Row 3 of 40", and a name fixed from the preview'] = async ({ browser, base, h }) => {
  const page = await certificateList(h, browser, base, 'phone');
  h.assert(await page.evaluate(() => document.activeElement.id !== 'vx-paste'), 'the list box is not focused on a phone (that would open the keyboard)');
  await page.setInputFiles('.vx-drop input[type=file]', { name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForFunction(() => /Read students\.csv: 40 rows/.test(document.querySelector('.vx-drop .vx-status').textContent));
  const seen = await page.evaluate(() => {
    const s = document.querySelector('.vx-drop .vx-status').getBoundingClientRect(), next = document.querySelector('.vx-next').getBoundingClientRect();
    return { top: s.top, bottom: s.bottom, nextTop: next.top };
  });
  h.assert(seen.top >= 0 && seen.bottom <= seen.nextTop, 'what was read is on screen, above the Next button: ' + JSON.stringify(seen));
  for (const name of ['Next: which column is which', 'Next: check your rows', 'Next: preview']) {
    await page.getByRole('button', { name }).click();
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => document.querySelector('.vx-stepper output') && /of 40/.test(document.querySelector('.vx-stepper output').textContent));
  await page.click('.vx-stepper [data-d="1"]');
  await page.click('.vx-stepper [data-d="1"]');
  h.assert.equal(await page.textContent('.vx-stepper output'), 'Row 3 of 40 · Kabir Singh 3', 'the counter reads Row n of N, then the name');
  await page.click('[data-a="edit-row"]');
  const inp = page.locator('.vx-edit-box input').first();
  h.assert.equal(await inp.inputValue(), 'Kabir Singh 3', 'the row opens with its own words');
  await inp.fill('Kabir Singhania');
  await page.click('[data-a="save-row"]');
  await page.waitForFunction(() => /Kabir Singhania/.test(document.querySelector('.vx-stepper output').textContent));
  const r = await page.evaluate(() => ({ preview: LEStudio.scene._varPreview && LEStudio.scene._varPreview.name, cell: LEStudioVariables.bulk().table.rows[2][0], row: LEStudioVariables.bulk().rows[2].values.name, open: !!document.querySelector('.vx-edit-box input') }));
  h.assert.equal(r.preview, 'Kabir Singhania', 'the page shows the fixed name');
  h.assert.equal(r.cell, 'Kabir Singhania', 'the list itself is fixed, so the download has it');
  h.assert.equal(r.row, 'Kabir Singhania', 'the checked row is fixed');
  h.assert(!r.open, 'the edit box closes after saving');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['brand kit on a phone: colours are added and removed with labelled buttons and taps, plain role names, no jargon'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?make=certificate&for=school', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.mk-foot .mk-make'));
  await page.click('.mk-foot .mk-make');
  await page.waitForFunction(() => LEStudio.S.project && !document.querySelector('.mk-sheet'));
  await h.openPanel(page, 'brand');
  await page.waitForFunction(() => document.querySelector('.sx-kit-acts'));
  const first = await page.evaluate(() => ({ iconOnlyAdd: !!document.querySelector('.sx-sw.is-add'), add: !!document.querySelector('.sx-kit-add'), roles: [...document.querySelectorAll('.sx-kit-font .sx-eyebrow')].map((n) => getComputedStyle(n).textTransform === 'uppercase' ? n.textContent : n.textContent), text: document.querySelector('.sx-panel, .sx-panel-body, body').innerText }));
  h.assert(!first.iconOnlyAdd && first.add, 'adding a colour is a labelled button');
  h.assert.equal(first.roles.join(','), 'Headings,Subheadings,Body text', 'font roles in plain words');
  h.assert(!/ledger/i.test(first.text), 'no "project ledger"');
  await page.getByRole('button', { name: 'Add all colours from this design' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sx-sws.is-lg .sx-sw').length > 1);
  const n0 = await page.locator('.sx-sws.is-lg .sx-sw').count();
  await page.getByRole('button', { name: 'Remove colours' }).click();
  await page.waitForFunction(() => document.querySelector('.sx-sws.is-removing'));
  await page.locator('.sx-sws.is-lg .sx-sw').first().tap();
  await page.waitForFunction((n) => document.querySelectorAll('.sx-sws.is-lg .sx-sw').length === n - 1, n0);
  h.assert(await page.locator('.sx-sws.is-removing').count() === 1, 'still removing until Done');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.sx-sws.is-removing') && document.querySelector('.sx-kit-add'));
  h.assert.equal(await page.evaluate(() => LEStudioColor.kit().colors.length), n0 - 1, 'the kit lost exactly one colour');
  h.assert.noErrors(page);
};

cases['collage builder: with photos picked, the empty-cells count goes, so one button says what will happen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=collage', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.sx-cl-go'));
  const sec = () => page.evaluate(() => { const hs = [...document.querySelectorAll('h3, h4, .sx-sec-h, .sx-sec-title')].filter((n) => /Or start with empty cells/.test(n.textContent)); return hs.length ? !!hs[0].offsetParent : false; });
  h.assert(await sec(), 'with no photos, empty cells are offered');
  const files = ['travel-08', 'still-02', 'people-07'].map((n) => require('path').join(__dirname, '..', 'assets', 'photos', 'collage', n + '.jpg'));
  await page.setInputFiles('input[type=file][multiple]:not(.sx-file):not(.sx-file-batch)', files);
  await page.waitForFunction(() => /Make collage · 3 photos/.test(document.querySelector('.sx-cl-go').textContent), null, { timeout: 30000 });
  h.assert(!(await sec()), 'with photos picked, the empty-cells count is gone');
  h.assert.noErrors(page);
};

cases['quick maker footer on phones: Make it runs the full width at the bottom, the list button above, no third button'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await h.open(browser, base, '/studio/?make=certificate&for=school', vp);
    await page.waitForFunction(() => document.querySelector('.mk-foot .mk-many'));
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => {
      const W = innerWidth, f = (s) => { const n = document.querySelector(s); const b = n.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, w: b.width, shown: !!n.offsetParent }; };
      return { W, make: f('.mk-foot .mk-make'), many: f('.mk-foot .mk-many'), cancel: f('.mk-foot .mk-cancel') };
    });
    h.assert(r.make.w >= r.W - 48 && r.make.r <= r.W, vp + ': Make it is full width ' + JSON.stringify(r));
    h.assert(r.many.shown && r.many.t < r.make.t, vp + ': the list button sits above Make it');
    h.assert(!r.cancel.shown, vp + ': Cancel is left to Close in the header');
    h.assert.noErrors(page);
  }
  /* desktop keeps Cancel */
  const d = await h.open(browser, base, '/studio/?make=certificate&for=school', 'desktop');
  await d.waitForFunction(() => document.querySelector('.mk-foot .mk-cancel'));
  h.assert(await d.evaluate(() => !!document.querySelector('.mk-foot .mk-cancel').offsetParent), 'desktop: Cancel stays');
};

module.exports = cases;

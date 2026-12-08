'use strict';
/* The help centre (/help/, scripts/build-help.js): every guide's files and links exist, the copy follows the house rules,
   the help home searches, and a guide page works (clip button, enlarge, topic list on phones) with a clean console and no
   sideways scroll, in light and dark. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.join(__dirname, '..');
const HELP = require('../scripts/build-help.js');

const htmlOf = (u) => fs.readFileSync(path.join(ROOT, u, 'index.html'), 'utf8');

cases['content: no problems, every picture and clip on disk, every page written'] = async ({ h }) => {
  const d = HELP.load();
  h.assert.equal(d.problems.length, 0, 'content problems: ' + d.problems.slice(0, 5).join(' | '));
  const missing = d.warnings.filter((w) => /not on disk/.test(w));
  h.assert.equal(missing.length, 0, 'media missing: ' + missing.slice(0, 5).join(' | '));
  h.assert(d.articles.length > 0, 'there are guides');
  for (const u of HELP.pages()) h.assert(fs.existsSync(path.join(ROOT, u, 'index.html')), u + ' is written (run node scripts/build-help.js)');
  for (const g of d.articles) {
    const pics = g.steps.filter((s) => s.shotM && s.shotM.ok).length + g.sections.filter((s) => (s.shotM && s.shotM.ok) || (s.videoM && s.videoM.ok)).length + (g.videoM && g.videoM.ok ? 1 : 0);
    h.assert(pics > 0, g.slug + ' has at least one picture or clip');
  }
};

cases['pages: links and media resolve, one h1, no dashes, the privacy line is exact'] = async ({ h }) => {
  const bad = [];
  for (const u of HELP.pages()) {
    const html = htmlOf(u), dir = path.join(ROOT, u);
    const body = html.slice(html.indexOf('<main'), html.indexOf('<!-- BEGIN site footer -->'));
    if ((body.match(/<h1\b/g) || []).length !== 1) bad.push(u + ': needs exactly one h1');
    if (/—|–/.test(body.replace(/<script[\s\S]*?<\/script>/g, ''))) bad.push(u + ': an em or en dash in the copy');
    if (body.indexOf('Works offline. Your bills, IDs, and photos never leave your device.') < 0) bad.push(u + ': the privacy line is missing or reworded');
    const refs = (body.match(/(?:href|src|poster|data-poster)="([^"#?]+)[^"]*"/g) || []).map((m) => m.replace(/^[a-z-]+="/, '').replace(/"$/, '').split(/[?#]/)[0]);
    for (const r of refs) {
      if (/^(https?:|mailto:|data:)/.test(r) || !r) continue;
      const file = path.resolve(dir, r);
      const ok = fs.existsSync(file) && (fs.statSync(file).isFile() || fs.existsSync(path.join(file, 'index.html')));
      if (!ok) bad.push(u + ': broken link or file ' + r);
    }
    if ((body.match(/<img\b(?![^>]*\balt=)/g) || []).length) bad.push(u + ': an image without alt');
    if ((body.match(/<img\b(?![^>]*\bwidth=)/g) || []).length) bad.push(u + ': an image without a width (layout shift)');
  }
  h.assert.equal(bad.length, 0, bad.slice(0, 8).join(' | '));
};

cases['help home: clean, fits, and search narrows the guides'] = async ({ browser, base, h }) => {
  for (const [vp, theme] of [['desktop', 'light'], ['small', 'dark']]) {
    const page = await h.openTheme(browser, base, '/help/', vp, theme);
    await page.waitForTimeout(300);
    h.assert.equal(await page.getAttribute('html', 'data-theme'), theme, 'theme applied');
    h.assert.noErrors(page);
    h.assert(await h.noOverflow(page), vp + ': the help home scrolls sideways');
    const all = await page.locator('[data-hc-topics] [data-hc-card]').count();
    h.assert(all > 0, 'guides are listed');
    await page.fill('#hc-q', 'collage');
    const shown = await page.locator('[data-hc-results] a.hc-row:visible').count();
    h.assert(shown >= 1 && shown < Math.max(all, 2), 'search narrows the list: ' + shown + ' of ' + all);
    h.assert(/guide/.test(await page.textContent('[data-hc-count]')), 'the count is announced');
    await page.fill('#hc-q', 'zzzz-no-such-thing');
    h.assert(await page.isVisible('[data-hc-empty]'), 'an empty search says so');
    await page.click('[data-hc-clear]');
    h.assert(await page.isVisible('[data-hc-topics]') && await page.isVisible('.hc-task'), 'Show all guides brings the jobs and topics back');
    h.assert.equal(await page.locator('[data-hc-results]:visible').count(), 0, 'and the results block goes away');
    await page.context().close();
  }
};

cases['help home: jobs come first, topics are grouped and collapsed'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'small']) {
    const page = await h.openTheme(browser, base, '/help/', vp, 'light');
    const order = await page.evaluate(() => [...document.querySelectorAll('main h1, main h2')].map((e) => e.textContent.trim().replace(/\s+/g, ' ')));
    h.assert.equal(order.slice(0, 4).join(' | '), 'How do I do that? Pick a job, or search. | What do you want to do? | Start here | All topics', 'order: ' + order.slice(0, 4));
    const tasks = await page.locator('a.hc-task').count();
    h.assert(tasks >= 6 && tasks <= 8, 'six to eight job cards: ' + tasks);
    h.assert((await page.locator('.hc-tgroup').count()) <= 5, 'topics are in five groups or fewer');
    h.assert.equal(await page.locator('.hc-topic[open]').count(), 0, 'topics start collapsed');
    await page.goto(base + '/help/#pdf-tools');
    await page.waitForTimeout(300);
    h.assert(await page.locator('#pdf-tools').evaluate((d) => d.open), 'a topic link opens that topic');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    await page.context().close();
  }
};

cases['help home: ?q= searches on arrival and Escape clears the field'] = async ({ browser, base, h }) => {
  const page = await h.openTheme(browser, base, '/help/?q=collage', 'desktop', 'light');
  h.assert.equal(await page.inputValue('#hc-q'), 'collage', 'the query is in the field');
  h.assert(await page.locator('[data-hc-results] a.hc-row:visible').count() >= 1, 'results are filtered');
  await page.focus('#hc-q');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.inputValue('#hc-q'), '', 'Escape clears the search');
  await page.context().close();
};

cases['help home: everyday words find the guides ("make my pdf smaller", a typo, "shrink")'] = async ({ browser, base, h }) => {
  const page = await h.openTheme(browser, base, '/help/', 'desktop', 'light');
  const titles = async (q) => {
    await page.fill('#hc-q', q);
    /* the shared matcher loads on first use; wait for it, then read the best guides */
    await page.waitForFunction(() => window.LEFind, null, { timeout: 10000 });
    await page.waitForTimeout(600);
    return page.evaluate(() => [...document.querySelectorAll('[data-hc-results] a.hc-row')].map((a) => a.getAttribute('href')));
  };
  const a = await titles('make my pdf smaller');
  h.assert(a.slice(0, 4).includes('../help/compress-a-pdf/') || a.slice(0, 4).some((x) => /compress-a-pdf/.test(x)), 'the compress PDF guide is near the top: ' + a.slice(0, 5));
  h.assert(a.some((x) => /compress-an-image/.test(x)) || (await titles('shrink')).some((x) => /compress-an-image/.test(x)), 'compress image guide found by shrink');
  const b = await titles('compres pdf');
  h.assert(b.some((x) => /compress-a-pdf/.test(x)), 'a typo still finds the compress guide: ' + b.slice(0, 5));
  const c = await titles('sign');
  h.assert(c.slice(0, 5).some((x) => /sign-a-pdf/.test(x)), 'sign finds Sign a PDF: ' + c.slice(0, 5));
  h.assert(/guides? match/.test(await page.textContent('[data-hc-count]')), 'the count is announced');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a guide: clean, fits, the clip has a labelled button, pictures enlarge, topics open on a phone'] = async ({ browser, base, h }) => {
  const d = HELP.load();
  const g = d.articles.find((x) => x.videoM && x.videoM.ok && x.steps.some((s) => s.shotM && s.shotM.ok)) || d.articles[0];
  const url = '/help/' + g.slug + '/';
  for (const [vp, theme] of [['desktop', 'light'], ['desktop', 'dark'], ['small', 'light']]) {
    const page = await h.openTheme(browser, base, url, vp, theme);
    await page.waitForTimeout(400);
    h.assert.noErrors(page);
    h.assert(await h.noOverflow(page), vp + ' ' + theme + ': ' + url + ' scrolls sideways');
    h.assert.equal(await page.locator('h1').count(), 1, 'one h1');
    h.assert.equal(await page.locator('.hc-nav a[aria-current="page"]').count(), 1, 'the guide is marked in the topic list');
    h.assert(await page.locator('.hc-nav details').count() <= 7, 'the side list shows only this group');
    h.assert.equal(await page.locator('.hc-nav a.hc-nav-all').count(), 1, 'All topics link');
    if (g.videoM && g.videoM.ok) {
      const btn = page.locator('[data-hc-vbtn]').first();
      h.assert(await btn.isVisible(), 'the clip has its own button');
      h.assert(/Play|Pause/.test(await btn.textContent()), 'the button is labelled: ' + await btn.textContent());
      h.assert.equal(await page.locator('.hc-video video[controls]').count(), 0, 'native controls are replaced once script runs');
    }
    const zoom = page.locator('[data-hc-zoom]').first();
    if (await zoom.count()) {
      await zoom.scrollIntoViewIfNeeded();
      await zoom.click();
      await page.waitForSelector('[data-hc-lightbox][open]');
      h.assert(await page.locator('[data-hc-lightbox] img').evaluate((i) => !!i.getAttribute('src') && !!i.alt), 'the enlarged picture has its source and alt text');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-hc-lightbox]:not([open])', { state: 'attached' });
    }
    if (vp === 'small') {
      h.assert(!(await page.isVisible('.hc-nav-body')), 'topics are folded on a phone');
      await page.click('[data-hc-nav-toggle]');
      h.assert(await page.isVisible('.hc-nav-body'), 'the topics button opens the list');
      h.assert.equal(await page.getAttribute('[data-hc-nav-toggle]', 'aria-expanded'), 'true', 'the button says it is open');
    }
    await page.context().close();
  }
};

module.exports = cases;

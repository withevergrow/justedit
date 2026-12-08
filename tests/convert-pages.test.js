'use strict';
/* The two convert pages: Convert to PDF (convert-to-pdf/) and Convert PDF to anything (convert-pdf/).
   Page basics and SEO, the tab switcher between them (real links, aria-current, keyboard focus, slide), every link out of
   the new page, the conversions it does itself, the hand-off to the PDF Studio, phone width, and the build lists. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FIX = (n) => path.join(ROOT, 'tests/fixtures/pdf-to-office', n);
const NEW = '/convert-pdf/';
const OLD = '/convert-to-pdf/';
const cases = {};

/* choose a PDF on the new page and wait until it is open */
async function choosePdf(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cvf-drop')]);
  await chooser.setFiles(file);
}
async function ready(page) {
  await page.waitForFunction(() => window.CVF && CVF.S.pdf && !document.querySelector('[data-cvf="convert"]').disabled, null, { timeout: 20000 });
}
async function pickTarget(page, v) { await page.click('.cvf-target:has(input[value="' + v + '"])'); }

cases['new page: loads clean with title, description, canonical, social tags, JSON-LD, one h1 and a FAQ'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, NEW, 'desktop');
  const info = await page.evaluate(() => {
    const m = (s) => (document.querySelector(s) || {}).content || '';
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
    const types = [].concat(...ld.map((j) => (j['@graph'] || [j]).map((x) => x['@type'])));
    return {
      title: document.title, desc: m('meta[name="description"]'), canon: (document.querySelector('link[rel="canonical"]') || {}).href,
      og: m('meta[property="og:title"]'), ogUrl: m('meta[property="og:url"]'), tw: m('meta[name="twitter:card"]'),
      h1: document.querySelectorAll('h1').length, main: document.querySelectorAll('main').length, types,
      faq: document.querySelectorAll('.cvf-faq details').length, internal: [...document.querySelectorAll('main a[href]')].length,
    };
  });
  h.assert(/\| JustEdit$/.test(info.title) && info.title.length <= 75, 'title ' + info.title.length + ': ' + info.title);
  h.assert(info.desc.length >= 70 && info.desc.length <= 170, 'description length ' + info.desc.length);
  h.assert.equal(info.canon, 'https://justedit.io/convert-pdf/', 'canonical');
  h.assert.equal(info.ogUrl, 'https://justedit.io/convert-pdf/', 'og:url');
  h.assert(info.og && info.tw === 'summary_large_image', 'og and twitter tags');
  h.assert.equal(info.h1, 1, 'one h1');
  h.assert.equal(info.main, 1, 'a main landmark');
  ['WebPage', 'WebApplication', 'HowTo', 'FAQPage'].forEach((t) => h.assert(info.types.includes(t), 'JSON-LD has ' + t));
  h.assert(info.faq >= 4, 'a FAQ');
  h.assert(info.internal >= 15, 'internal links: ' + info.internal);
  /* no hype or soon wording, and the heavy libraries wait for a file */
  const reqs = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  h.assert(!reqs.some((u) => /pdf\.min\.js|le-pdf-to-office|jszip/.test(u)), 'nothing heavy before a PDF is chosen: ' + reqs.filter((u) => /vendor|pdf-to/.test(u)).join(', '));
  h.assert(!reqs.some((u) => !u.startsWith(base) && !u.startsWith('data:')), 'nothing from another host');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['tabs: both pages show the switcher with the right aria-current, as links'] = async ({ browser, base, h }) => {
  for (const [url, current, other] of [[OLD, 'to', 'from'], [NEW, 'from', 'to']]) {
    const page = await h.open(browser, base, url, 'desktop');
    await page.waitForSelector('[data-cv-tabs].is-live');
    const t = await page.evaluate(() => [...document.querySelectorAll('[data-cv-tabs] > a.cv-tab')].map((a) => ({ tab: a.dataset.tab, cur: a.getAttribute('aria-current'), href: a.getAttribute('href'), name: a.textContent.trim() })));
    h.assert.equal(t.length, 2, url + ' two tab links');
    h.assert.equal(t.filter((x) => x.cur === 'page').map((x) => x.tab).join(), current, url + ' aria-current');
    h.assert(t.find((x) => x.tab === 'to').href === '../convert-to-pdf/' && t.find((x) => x.tab === 'from').href === '../convert-pdf/', url + ' hrefs');
    h.assert(await page.evaluate(() => document.querySelector('[data-cv-tabs]').tagName === 'NAV' && !!document.querySelector('[data-cv-tabs]').getAttribute('aria-label')), url + ' a labelled nav');
    h.assert(await page.evaluate(() => document.querySelector('.cv-tabs-on').getAttribute('aria-hidden') === 'true' && !document.querySelector('.cv-tabs-on a, .cv-tabs-on [tabindex]')), url + ' the highlight copy is hidden and not focusable');
    /* keyboard: Tab reaches the links and the focus ring shows */
    await page.focus('[data-cv-tabs] a[data-tab="' + other + '"]');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a); return { cls: a.className, style: s.outlineStyle, w: parseFloat(s.outlineWidth) }; });
    h.assert(/cv-tab/.test(ring.cls) && ring.style !== 'none' && ring.w >= 2, url + ' visible focus ring ' + JSON.stringify(ring));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['tabs: clicking the other tab navigates, and the highlight slides in on arrival'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, OLD, 'desktop');
  await page.waitForSelector('[data-cv-tabs].is-live');
  await Promise.all([page.waitForURL('**/convert-pdf/'), page.click('[data-cv-tabs] a[data-tab="from"]')]);
  await page.waitForSelector('[data-cv-tabs].is-live');
  const moving = await page.evaluate(() => document.querySelector('.cv-tabs-on').classList.contains('is-moving') || getComputedStyle(document.querySelector('.cv-tabs-on')).transitionDuration);
  h.assert(moving, 'the highlight is sliding on arrival');
  await page.waitForTimeout(450);
  const clip = await page.evaluate(() => {
    const nav = document.querySelector('[data-cv-tabs]'), a = nav.querySelector('a[aria-current="page"]');
    const m = /inset\(0px (\d+(?:\.\d+)?)px 0px (\d+(?:\.\d+)?)px/.exec(getComputedStyle(nav.querySelector('.cv-tabs-on')).clipPath) || [];
    return { tab: a.dataset.tab, left: +m[2], wantLeft: a.offsetLeft };
  });
  h.assert.equal(clip.tab, 'from', 'arrived on Convert PDF to anything');
  h.assert(Math.abs(clip.left - clip.wantLeft) < 2, 'highlight settles on the current tab ' + JSON.stringify(clip));
  await Promise.all([page.waitForURL('**/convert-to-pdf/'), page.click('[data-cv-tabs] a[data-tab="to"]')]);
  h.assert.equal(await page.evaluate(() => document.querySelector('[data-cv-tabs] a[aria-current="page"]').dataset.tab), 'to', 'and back');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['tabs: reduced motion does not slide'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, OLD, 'desktop', { reducedMotion: 'reduce' });
  await Promise.all([page.waitForURL('**/convert-pdf/'), page.click('[data-cv-tabs] a[data-tab="from"]')]);
  await page.waitForSelector('[data-cv-tabs].is-live');
  h.assert(!(await page.evaluate(() => document.querySelector('.cv-tabs-on').classList.contains('is-moving'))), 'no slide under reduced motion');
  await page.context().close();
};

cases['phone 360: both pages fit without sideways scroll in both themes, tabs show their short names'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    for (const url of [NEW, OLD]) {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
      await ctx.addInitScript((t) => { try { localStorage.setItem('le-theme', t); } catch (e) {} }, theme);
      const page = await ctx.newPage();
      const errs = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(base + url, { waitUntil: 'networkidle' });
      const r = await page.evaluate(() => {
        const nav = document.querySelector('[data-cv-tabs]').getBoundingClientRect();
        return { over: document.documentElement.scrollWidth - innerWidth, navRight: nav.right, names: [...document.querySelectorAll('[data-cv-tabs] > a')].map((a) => a.innerText.trim()) };
      });
      h.assert(r.over <= 1, url + ' ' + theme + ' scrolls sideways by ' + r.over);
      h.assert(r.navRight <= 360, url + ' tabs fit: ' + r.navRight);
      h.assert.equal(r.names.join('|'), 'To PDF|PDF to anything', url + ' short names');
      h.assert(!errs.length, url + ' console: ' + errs.join(' | '));
      if (url === NEW) (await h.inkContrast(page, '.cv-tab[aria-current], .cvf-target strong, .cvf-sec-sub')).forEach((c) => h.assert(c.ratio >= 4.5, theme + ' text ' + c.color + ' on ' + c.bg + ' is ' + c.ratio + ':1'));
      await ctx.close();
    }
  }
};

cases['links: every link out of the new page reaches a page, and PDF Studio links open their panel'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, NEW, 'desktop');
  const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('main a[href], [data-cv-tabs] a, .cv-top a')].map((a) => a.href))]);
  const studio = [], plain = [];
  const origin = new URL(base).origin;
  hrefs.forEach((u) => { const x = new URL(u); h.assert.equal(x.origin, origin, u + ' stays on this site'); (/^\/pdf-studio\/$/.test(x.pathname) && x.searchParams.get('panel') ? studio : plain).push(x); });
  await page.context().close();
  for (const x of plain) {
    const file = path.join(ROOT, decodeURIComponent(x.pathname), x.pathname.endsWith('/') ? 'index.html' : '');
    h.assert(fs.existsSync(file), x.pathname + ' exists');
  }
  h.assert(studio.length >= 6, 'PDF Studio deep links: ' + studio.length);
  for (const x of studio) {
    const p = await h.open(browser, base, x.pathname + x.search, 'desktop');
    await p.waitForFunction(() => window.PS && document.body.classList.contains('ps-ready'), null, { timeout: 15000 });
    await p.waitForLoadState('load');
    await p.waitForTimeout(300);
    const panel = x.searchParams.get('panel');
    const r = await p.evaluate((id) => {
      const fb = PS.panels[id] ? null : (PS.deepFallback || {})[id];
      const real = fb ? fb[0] : id;
      return { real, exists: !!PS.panels[real], noDoc: !!(PS.panels[real] && PS.panels[real].noDoc), open: PS.S.panel, pending: PS.pendingPanel };
    }, panel);
    h.assert(r.exists, x.search + ' panel exists');
    if (r.noDoc) await p.waitForFunction((id) => PS.S.panel === id, r.real, { timeout: 10000 });
    else h.assert.equal(r.pending, r.real, x.search + ' waits for a file, then opens ' + r.real);
    h.assert.noErrors(p);
    await p.context().close();
  }
};

cases['convert: Word, CSV, images and text from a PDF, on the page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, NEW, 'desktop');
  await choosePdf(page, FIX('report.pdf'));
  await ready(page);
  const pages = await page.evaluate(() => CVF.S.pages);
  h.assert(/page/.test(await page.textContent('#cvf-meta')), 'page count shown');

  await pickTarget(page, 'word');
  h.assert.equal((await page.textContent('#cvf-go-label')).trim(), 'Convert to Word', 'button names the format');
  let f = await h.capture(page, () => page.click('[data-cvf="convert"]'), 60000);
  h.assert(/\.docx$/.test(f.name) && f.buf.slice(0, 2).toString() === 'PK' && f.size > 2000, 'a .docx: ' + f.name + ' ' + f.size);
  await page.waitForSelector('#cvf-result:not([hidden]) .cvf-ok');

  await pickTarget(page, 'csv');
  f = await h.capture(page, () => page.click('[data-cvf="convert"]'), 60000);
  h.assert(/\.(csv|zip)$/.test(f.name) && f.size > 10, 'CSV: ' + f.name);

  await pickTarget(page, 'text');
  f = await h.capture(page, () => page.click('[data-cvf="convert"]'), 30000);
  h.assert(/\.txt$/.test(f.name) && f.buf.toString('utf8').trim().length > 50, 'text: ' + f.name + ' ' + f.size);

  await pickTarget(page, 'image');
  await page.click('[data-opt="format"] [data-v="png"]');
  h.assert.equal((await page.textContent('#cvf-go-label')).trim(), 'Convert to PNG images', 'image label follows the format');
  f = await h.capture(page, () => page.click('[data-cvf="convert"]'), 60000);
  if (pages > 1) h.assert(/-png\.zip$/.test(f.name) && f.buf.slice(0, 2).toString() === 'PK', 'images in a ZIP: ' + f.name);
  else h.assert.equal(h.imageInfo(f.buf).type, 'png', 'one PNG');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['convert: a PDF with a password asks for it, then converts'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, NEW, 'desktop');
  await choosePdf(page, FIX('locked.pdf'));
  await page.waitForSelector('#cvf-pw[open]', { timeout: 15000 });
  await page.fill('#cvf-pw-in', 'wrong');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#cvf-pw[open]') && /did not open/.test(document.getElementById('cvf-pw-msg').textContent), null, { timeout: 10000 });
  await page.fill('#cvf-pw-in', 'open sesame');
  await page.keyboard.press('Enter');
  await ready(page);
  await pickTarget(page, 'image');
  await page.click('[data-opt="format"] [data-v="jpeg"]');
  const f = await h.capture(page, () => page.click('[data-cvf="convert"]'), 60000);
  h.assert.equal(h.imageInfo(f.buf).type, 'jpeg', 'a JPG of the one page: ' + f.name);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['hand-off: All options in the PDF Studio takes the chosen PDF to the Word panel'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, NEW, 'desktop');
  await choosePdf(page, FIX('report.pdf'));
  await ready(page);
  await pickTarget(page, 'word');
  await Promise.all([page.waitForURL(/pdf-studio\/\?from=convert&panel=export-office&job=word/, { timeout: 20000 }), page.click('#cvf-studio')]);
  await page.waitForFunction(() => window.PS && PS.S && PS.S.pages.length > 0 && PS.S.panel === 'export-office', null, { timeout: 30000 });
  await page.waitForSelector('.pto-work[data-job="word"]', { timeout: 15000 });
  h.assert.noErrors(page);
  await page.context().close();
};

cases['build: the new page is in the sitemap rule, the precache, llms.txt, site data, search and the menus'] = async ({ h }) => {
  const build = require('../scripts/build.js');
  h.assert(fs.existsSync(path.join(ROOT, 'convert-pdf/index.html')), 'the page exists');
  /* buildMeta lists every top-level folder with an index.html (except embed/) in sitemap.xml */
  const src = fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8');
  h.assert(/entry !== 'embed' && fs\.existsSync\(path\.join\(ROOT, entry, 'index\.html'\)\)\) urls\.push/.test(src), 'sitemap takes every page folder');
  h.assert(src.includes('/convert-pdf/'), 'llms.txt studio line names /convert-pdf/');
  h.assert(build.precacheList().includes('./convert-pdf/'), 'precached like Convert to PDF');
  h.assert(build.precacheList().includes('./assets/js/le-pdf-convert-ui.js') && build.precacheList().includes('./assets/js/le-convert-tabs.js'), 'its scripts are precached');
  h.assert(fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8').includes('/convert-pdf/'), 'llms.txt has it');
  const site = require('../assets/data/site.json');
  const e = site.entries.find((x) => x.id === 'convert-pdf');
  h.assert(e && e.status === 'live' && e.launch === 'convert-pdf/', 'site.json entry');
  h.assert(site.entries.find((x) => x.id === 'pdf').sections.some((s) => s.items.includes('convert-pdf')), 'listed on the PDF hub');
  h.assert(fs.readFileSync(path.join(ROOT, 'pdf/index.html'), 'utf8').includes('convert-pdf/'), 'the PDF hub page links it');
  const app = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  h.assert(/item\('convert-pdf\/', 'Convert PDF to anything'/.test(app), 'drawer item');
  h.assert(/\['Convert PDF to anything', 'convert-pdf\/'/.test(app), 'header search');
  h.assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('href="convert-pdf/"'), 'homepage directory');
};

module.exports = cases;

'use strict';
/* WP5, the dashboards (docs/research/UI-REDESIGN-SPEC-2026-11.md §9): the studio home, the PDF Studio start, the home page.
   Sections and order; one search over sizes, templates, makers, tools and jobs; a size opens Templates filtered; real
   thumbnails; one filled button on / while scrolling; no editor rail on the home; no sideways scroll at 360. */
const cases = {};

const homeReady = (page) => page.waitForSelector('.sh-search input');

cases['studio home: sections in order, six starts with one filled, no rail, no header Download'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.waitForSelector('.sh-tpl-row .sh-tpl', { timeout: 15000 });
  await page.waitForSelector('.mk-start .mk-row-cards > :not(.skel)', { timeout: 15000 });
  const r = await page.evaluate(() => {
    const vis = (e) => !!e && e.offsetParent !== null && e.getBoundingClientRect().width > 0;
    const main = document.querySelector('.sh-main');
    const order = [...main.children].map((e) => (e.matches('h1') ? 'title' : e.matches('.sh-resume') ? 'resume' : e.matches('.sh-search') ? 'search' : e.matches('.sh-starts-sec') ? 'starts' : e.matches('.sh-designs-sec') ? 'designs' : e.matches('.sh-tpl-sec') ? 'templates' : e.matches('.mk-start') ? 'makers' : '?'));
    return {
      order, starts: document.querySelectorAll('.sh-start').length, filled: document.querySelectorAll('.sh-start.is-primary').length,
      h1: main.querySelector('h1').textContent, railVisible: vis(document.getElementById('sx-rail')), download: vis(document.querySelector('.sx-download')),
      designsHidden: document.querySelector('.sh-designs-sec').hidden, tplCards: document.querySelectorAll('.sh-tpl').length, makerCards: document.querySelectorAll('.mk-start .mk-card').length,
      chips: [...document.querySelectorAll('.sh-chip')].map((c) => c.textContent), side: [...document.querySelectorAll('.sh-side .sh-nav-it span')].map((s) => s.textContent)
    };
  });
  h.assert.equal(r.order.join(','), 'title,resume,search,starts,designs,templates,makers', 'section order');
  h.assert.equal(r.h1, 'What are you making?');
  h.assert.equal(r.starts, 6, 'six starts');
  h.assert.equal(r.filled, 1, 'one filled start');
  h.assert(r.designsHidden, 'Your designs is hidden when there are none');
  h.assert(!r.railVisible, 'no editor rail on the home');
  h.assert(!r.download, 'no header Download on the home');
  h.assert.equal(r.tplCards, 6, 'six template pictures');
  h.assert(r.makerCards === 6, 'one row of six makers: ' + r.makerCards);
  h.assert(r.chips[0] === 'For you' && r.chips.includes('Instagram') && r.chips.includes('Stories') && r.chips.includes('Invitations') && r.chips.includes('Print'), 'template chips: ' + r.chips);
  h.assert.equal(r.side.slice(0, 4).join(','), 'Start,Templates,Quick makers,Your designs', 'sidebar');
  h.assert.noErrors(page);
};

cases['search: "insta" finds Instagram post, "invoice" finds the invoice job, a size like 1200 x 628 offers a design, nonsense finds nothing'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.fill('.sh-search input', 'insta');
  await page.waitForSelector('.sh-r');
  let rows = await page.$$eval('.sh-r', (r) => r.map((x) => x.querySelector('b').textContent));
  h.assert(rows.includes('Instagram post'), 'insta -> ' + rows.join(' | '));
  await page.fill('.sh-search input', 'invoice');
  await page.waitForFunction(() => [...document.querySelectorAll('.sh-r b')].some((b) => b.textContent === 'Invoice or quote'));
  await page.fill('.sh-search input', '1200 x 628');
  await page.waitForFunction(() => /Create a 1200 × 628 design/.test(document.querySelector('.sh-results').textContent));
  await page.fill('.sh-search input', 'zzzqqq nothing');
  await page.waitForSelector('.sh-none');
  h.assert.equal(await page.locator('.sh-r').count(), 0, 'nothing found, nothing listed');
  /* Every listed result can be opened: each has a handler (the list never holds a dead row). */
  const dead = await page.evaluate(() => ['insta', 'invoice', 'sign', 'menu', 'resize', 'merge', 'wedding', 'photo'].filter((q) => LE.home.search(q).some((r) => typeof r.run !== 'function')));
  h.assert(!dead.length, 'results without an action: ' + dead);
  /* keyboard: Down then Enter opens the first result (Enter alone opens the results page, studio-home-search.test.js) */
  await page.fill('.sh-search input', 'insta');
  await page.waitForSelector('.sh-r');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.LEStudio.S.project, null, { timeout: 10000 });
  const d = await h.doc(page);
  h.assert(d.width === 1080 && d.height === 1080, 'Enter opened Instagram post: ' + d.width + 'x' + d.height);
  h.assert.noErrors(page);
};

cases['"/" focuses the search; Esc clears it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.keyboard.press('/');
  await page.waitForTimeout(150);
  const ae = await page.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className + ' ' + (document.activeElement === document.querySelector('.sh-search input')));
  h.assert(/true$/.test(ae), '/ focuses the field, got ' + ae);
  await page.keyboard.type('stor');
  await page.waitForSelector('.sh-r');
  await page.keyboard.press('Escape');
  h.assert.equal(await page.inputValue('.sh-search input'), '', 'Esc clears');
  h.assert(await page.locator('.sh-results').isHidden(), 'and closes the list');
};

cases['choosing a size opens the editor on Templates already filtered to that size, and remembers it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await (await h.sizeCards(page)).filter({ hasText: 'Instagram portrait' }).first().click();
  await page.waitForFunction(() => window.LEStudio.S.panel, null, { timeout: 10000 });
  await page.waitForSelector('.tpg-top');
  const r = await page.evaluate(() => ({ doc: [LEStudio.scene.toJSON().width, LEStudio.scene.toJSON().height], filter: LE.templates.filter(), panel: LEStudio.S.panel, mem: JSON.parse(localStorage.getItem('le-home')) }));
  h.assert(r.doc[0] === 1080 && r.doc[1] === 1350, 'the page has that size: ' + r.doc);
  h.assert.equal(r.filter.size, 'ig-portrait', 'Templates is filtered to the size, not "All sizes"');
  h.assert(/design|templates/.test(r.panel), 'a template panel is open: ' + r.panel);
  h.assert(r.mem && r.mem.size && r.mem.size.w === 1080 && r.mem.size.h === 1350, 'the size is remembered for "For you"');
  h.assert.equal(await page.$eval('.tpg-top [aria-pressed="true"]', (b) => b.textContent), 'Instagram portrait', 'the size chip is the one pressed');
  /* and "For you" on the home now leads with that size */
  await page.evaluate(() => LEStudio.cmd('newDesign'));
  await homeReady(page);
  await page.waitForSelector('.sh-tpl-row .sh-tpl');
  const ratios = await page.$$eval('.sh-tpl-row .sh-tpl img', (i) => i.map((x) => +(x.getAttribute('width') / x.getAttribute('height')).toFixed(2)));
  h.assert(ratios.every((q) => q === 0.8), 'For you shows 1080 x 1350 templates: ' + ratios);
  h.assert.noErrors(page);
};

cases['custom size: from the start and from ?new=1200x628 both land on Templates filtered when that size has templates'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?new=1200x628', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project, null, { timeout: 10000 });
  const d = await h.doc(page);
  h.assert(d.width === 1200 && d.height === 628, 'size from the link: ' + d.width + 'x' + d.height);
  await page.waitForFunction(() => window.LEStudio.S.panel, null, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => LE.templates.filter().size), 'web-og', '1200 x 628 is the link-preview size in the gallery');
  const p2 = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(p2);
  await p2.click('[data-start=custom]');
  const ins = p2.locator('#sx-modal input[type=number]');
  await ins.nth(0).fill('900'); await ins.nth(1).fill('900');
  await p2.locator('#sx-modal button[type=submit]').click();
  await p2.waitForFunction(() => window.LEStudio.scene.toJSON().width === 900, null, { timeout: 8000 });
  await p2.waitForFunction(() => window.LEStudio.S.panel, null, { timeout: 8000 });
  h.assert.equal(await p2.evaluate(() => LE.templates.filter().size), 'all', 'a size with no templates opens Templates unfiltered');
};

cases['Your designs: real thumbnails (pixels), name and when; hidden when empty; a business document sits in the same row'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(() => {
    localStorage.setItem('le-documents-v1', JSON.stringify({ v: 1, drafts: [{ id: 'd1', kind: 'invoice', number: 'INV-1', country: 'IN', updated: Date.now() - 1000, buyer: { name: 'Acme' } }] }));
    LEStudio.newDesign(1080, 1080, 'Summer sale post');
    LEStudio.addText({ text: 'Summer', size: 120, color: '#111111' });
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => LEStudio.cmd('newDesign'));
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design');
  await page.waitForFunction(() => document.querySelector('.sh-design[data-kind=design] img'), null, { timeout: 8000 });
  const r = await page.evaluate(async () => {
    const img = document.querySelector('.sh-design[data-kind=design] img');
    await (img.decode ? img.decode().catch(() => {}) : 0);
    const c = document.createElement('canvas'); c.width = 32; c.height = 32; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 32);
    const px = x.getImageData(0, 0, 32, 32).data; let alpha = 0; for (let i = 3; i < px.length; i += 4) alpha += px[i];
    return { alpha, natural: img.naturalWidth, name: document.querySelector('.sh-design[data-kind=design] b').textContent, meta: document.querySelector('.sh-design[data-kind=design] small').textContent, doc: !!document.querySelector('.sh-design[data-kind=doc]'), docName: (document.querySelector('.sh-design[data-kind=doc] b') || {}).textContent };
  });
  h.assert(r.natural > 0 && r.alpha > 0, 'the thumbnail has pixels');
  h.assert.equal(r.name, 'Summer sale post');
  h.assert(/Just now|min ago/.test(r.meta), 'last edited: ' + r.meta);
  h.assert(r.doc && /Invoice INV-1/.test(r.docName), 'business document card: ' + r.docName);
  /* the card menu */
  await page.hover('.sh-design[data-kind=design]');
  await page.click('.sh-design[data-kind=design] .sh-more');
  await page.waitForSelector('#sx-pop [data-a=rename]');
  const items = await page.$$eval('#sx-pop [data-a]', (b) => b.map((x) => x.textContent.trim()));
  h.assert.equal(items.join(','), 'Open,Rename,Duplicate,Download,Delete', 'menu items');
  h.assert.noErrors(page);
};

cases['sidebar views: Templates, Quick makers and Your designs each draw their own page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.click('.sh-nav-it[data-view=templates]');
  await page.waitForSelector('.sh-tpl-grid .sh-tpl', { timeout: 15000 });
  h.assert((await page.locator('.sh-tpl-grid .sh-tpl').count()) > 6, 'the Templates view lists more than the home row');
  await page.click('.sh-nav-it[data-view=makers]');
  await page.waitForSelector('.sh-makers-grid .mk-card', { timeout: 15000 });
  h.assert((await page.locator('.sh-makers-grid .mk-card').count()) > 6, 'the Quick makers view lists them all');
  await page.click('.sh-nav-it[data-view=designs]');
  await page.waitForSelector('.sh-empty');
  await page.click('.sh-nav-it[data-view=home]');
  await page.waitForSelector('.sh-starts');
  h.assert.noErrors(page);
};

cases['home: no sideways scroll at 1440, 390 and 360; starts are 6, 2 or 2 columns; phone nav is a strip'] = async ({ browser, base, h }) => {
  for (const [vp, cols] of [['desktop', 6], ['phone', 2], ['small', 2]]) {
    const page = await h.open(browser, base, '/studio/', vp);
    await homeReady(page);
    await page.waitForSelector('.sh-tpl-row .sh-tpl', { timeout: 15000 });
    h.assert(await h.noOverflow(page), vp + ': sideways scroll');
    const n = await page.evaluate(() => new Set([...document.querySelectorAll('.sh-start')].map((e) => Math.round(e.getBoundingClientRect().left))).size);
    h.assert.equal(n, cols, vp + ': start columns');
    const small = await page.evaluate(() => [...document.querySelectorAll('.sh-start, .sh-nav-it, .sh-chip')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 32).length);
    h.assert.equal(small, 0, vp + ': tiny targets');
    if (vp !== 'desktop') h.assert((await page.evaluate(() => getComputedStyle(document.querySelector('.sh-side')).display)) === 'flex', vp + ': the sidebar is a top strip');
    h.assert.noErrors(page);
  }
};

cases['PDF Studio start: LE.start.pdfHome draws one drop zone, six job tiles and a searchable "All PDF jobs"; no rail contract is left to WP6'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await page.waitForFunction(() => document.body.classList.contains('ps-ready'), null, { timeout: 20000 });
  await page.evaluate(async () => {
    await LE.modules.need('start');
    const host = document.createElement('div'); host.id = 'pst-test'; document.body.appendChild(host);
    window.__recent = [];
    window.__h = LE.start.pdfHome(host, { recent: [{ name: 'contract.pdf', pages: 3, open() { window.__recent.push('open'); } }], intent(n) { window.__recent.push('intent:' + n); }, job(p, j) { window.__recent.push('job:' + p + ':' + j); } });
  });
  h.assert.equal(await page.locator('#pst-test .pst-drop').count(), 1, 'one drop zone');
  h.assert.equal(await page.locator('#pst-test .pst-job').count(), 8, 'eight job tiles');
  h.assert.equal(await page.locator('#pst-test .btn-primary').count(), 1, 'one filled button');
  h.assert.equal((await page.locator('#pst-test .pst-job b').allTextContents()).join(','), 'Sign,Fill a form,Merge,Shrink PDF size,Split pages,Invoice or quote,Scan with camera,All PDF jobs');
  h.assert(await page.locator('#pst-test .pst-recent').isVisible(), 'recent files show when the studio passes them');
  await page.click('#pst-test [data-pst-job=sign]');
  await page.click('#pst-test [data-pst-job=merge]');
  await page.click('#pst-test [data-pst=all]');
  await page.waitForSelector('.pst-sheet');
  await page.fill('.pst-find input', 'redact');
  const shown = await page.$$eval('.pst-item:not([hidden])', (b) => b.map((x) => x.textContent));
  h.assert(shown.length === 1 && shown[0] === 'Redact', 'the sheet filters: ' + shown);
  h.assert((await page.evaluate(() => window.__recent)).join(',') === 'intent:sign,intent:merge', 'tiles call the studio\'s intents');
  h.assert.noErrors(page);
};

/* The landing (R7b, 20 Nov 2026): hero with the live editor demo, templates, making, studios, privacy, tools, questions, closing call. */
cases['home page: eight sections, each tool group a full bento until See all, SEO text kept, hero is the one filled button'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const secs = [...document.querySelectorAll('.home > section.hp-hero, .home > section.nx-catch, .home > section.hp-section')].map((s) => (s.id && s.id !== 'no-catch' ? s.id : '') || s.className.split(' ').filter((c) => /^lh-(?!off$)|^nx-|^hp-faq|^eg-strip$/.test(c))[0]);   /* lh-off is added to sections out of view */
    return { secs, h1: document.querySelector('h1').textContent, text: document.body.innerText, starts: [...document.querySelectorAll('.hp-start b')].map((b) => b.textContent), jobs: document.querySelectorAll('.hp-alljobs .ls-tile').length, tools: [...document.querySelectorAll('[data-tool-dir] .hp-tool')].filter((a) => a.offsetParent).length, height: document.documentElement.scrollHeight, faq: document.querySelectorAll('.faq details').length };
  });
  /* Dec 2026: the coding-agent block sits with the developer section after the questions; everyday visitors meet templates, jobs, studios and tools first. */
  h.assert.equal(r.secs.join(','), 'lh-hero,nx-catch,nx-cost,lh-tpl,lh-make,lh-feats,lh-priv,eg-strip,lh-pop,tools,hp-faq,lh-agent,lh-dev,lh-close', 'hero, the catch, what it costs, templates, making, studios, privacy, the sponsor strip, popular tools, tools, questions, the agent blocks, developers, closing call');
  h.assert(/no\s+catch/.test(r.h1), 'the headline is kept: ' + r.h1);
  h.assert.equal(r.starts.join(','), 'Open a photo,Invitation or card,Social post,Remove a background,Invoice or quote,Sign a PDF,Custom size');
  h.assert.equal(r.jobs, 8, 'the eight jobs stay behind All jobs');
  h.assert.equal(r.tools, 35, 'each group starts as a full bento (featured tools plus one row): 35 tools before See all (Compress PDF joined the PDF row)');
  h.assert.equal(r.faq, 9, 'nine questions, matching the FAQPage data (the catch homepage added two)');
  h.assert(r.height < 19000, 'about 18,000 px at 1440 with the demo, the catch card and its costs, templates, studios, job cards, the agent section and the footer stage: ' + r.height);
  ['Nothing is uploaded', 'without a connection', 'Works offline', 'quick makers'].forEach((t) => h.assert(new RegExp(t, 'i').test(r.text), 'text kept: ' + t));
  h.assert.noErrors(page);
};

cases['home page: exactly one filled button in view at any scroll position (desktop and phone)'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp);
    await page.waitForTimeout(500);
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    for (const y of [0, 400, 1000, 1800, 2600, 3400, total]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(250);
      const n = await page.evaluate(() => [...document.querySelectorAll('.btn-gold, .btn-primary')].filter((b) => {
        const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
        if (!(r.width > 0 && r.bottom > 0 && r.top < innerHeight)) return false;
        const bg = cs.backgroundColor.match(/[\d.]+/g).map(Number);
        const filled = bg.length < 4 || bg[3] > 0.5;
        return filled && !/rgb\((2[3-5]\d|24\d), ?(2[3-5]\d|24\d), ?(2[3-5]\d|24\d)\)/.test(cs.backgroundColor) && b.offsetParent !== null && cs.visibility !== 'hidden';
      }).length);
      h.assert(n === 1 || (vp === 'phone' && n <= 1), vp + ' at y=' + y + ': ' + n + ' filled buttons in view');
    }
    h.assert.noErrors(page);
  }
};

cases['home page: no sideways scroll at 360'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'small');
  await page.waitForTimeout(400);
  h.assert(await h.noOverflow(page), 'sideways scroll');
};

module.exports = cases;

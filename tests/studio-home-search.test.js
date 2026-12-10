'use strict';
/* The studio home's results page (le-studio-home.js "The results page"): Enter in "What are you making?" shows every match in
   the home's main area, with ?q= in the address, Back to the start, chips, groups from the quick search
   (le-studio-search.js query()), a template that opens a design, the type-ahead list's "See all results" row, and a phone
   layout with no sideways scroll. */
const cases = {};

const homeReady = (page) => page.waitForSelector('.sh-search input');
const settled = (page) => page.waitForFunction(() => { const g = window.LE.home.resultGroups(); return g && Object.values(g).every((x) => x.done); }, null, { timeout: 30000 });

cases['Enter opens the results page in place, with ?q= in the address; Back returns to the start'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.fill('.sh-search input', 'launch');
  await page.waitForSelector('.sh-r-all');
  h.assert(!(await page.$('.sh-results [aria-selected="true"]')), 'nothing is picked before the arrows move');
  await page.press('.sh-search input', 'Enter');
  await page.waitForSelector('.sh-sr');
  h.assert.equal(new URL(page.url()).searchParams.get('q'), 'launch', 'the address has ?q=');
  h.assert.equal(await page.textContent('#sh-sr-title'), 'Results for “launch”');
  h.assert.equal(await page.inputValue('.sh-sr-form input'), 'launch', 'the field keeps the words');
  h.assert(!(await page.$('#sx-start .sh-starts')), 'the start screen content is replaced');
  h.assert(await page.isVisible('#sx-start'), 'in the same main area, no new page');
  await settled(page);
  await page.waitForSelector('.sh-sr-sec[data-g="templates"] .sh-tpl');
  await page.waitForFunction(() => /^\d+ results?$/.test(document.querySelector('.sh-sr-n').textContent));
  const r = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('.sh-sr-sec:not([hidden]) h2')].map((x) => x.textContent),
    live: document.querySelector('.sh-sr-say').getAttribute('aria-live'), said: document.querySelector('.sh-sr-say').textContent, n: document.querySelector('.sh-sr-n').textContent,
    region: document.querySelector('.sh-sr-body').getAttribute('role'), tpl: document.querySelectorAll('.sh-sr-sec[data-g="templates"] .sh-tpl').length
  }));
  h.assert(/^Templates/.test(r.heads[0]), 'templates lead for launch: ' + r.heads);
  h.assert(r.heads.length >= 3, 'several groups: ' + r.heads);
  h.assert.equal(r.live, 'polite');
  h.assert(/^\d+ results? for “launch”$/.test(r.said), 'said once every group answered: ' + r.said);
  h.assert(/^\d+ results?$/.test(r.n), 'a count: ' + r.n);
  h.assert.equal(r.region, 'region');
  h.assert.equal(r.tpl, 6, 'a few templates on All');
  /* typing refines, the address follows */
  await page.fill('.sh-sr-form input', 'wedding');
  await page.waitForFunction(() => document.querySelector('#sh-sr-title').textContent === 'Results for “wedding”', null, { timeout: 5000 });
  h.assert.equal(new URL(page.url()).searchParams.get('q'), 'wedding');
  /* browser Back returns to the start (one history entry for the whole visit) */
  await page.goBack();
  await page.waitForSelector('.sh-starts');
  h.assert(!new URL(page.url()).searchParams.get('q'), 'no ?q= on the start');
  /* forward shows the results again */
  await page.goForward();
  await page.waitForSelector('.sh-sr');
  /* and the Back to start button */
  await page.click('.sh-sr-back');
  await page.waitForSelector('.sh-starts');
  h.assert.equal(await page.textContent('.sh-main h1'), 'What are you making?');
  h.assert.noErrors(page);
};

cases['a reload or a shared link with ?q= shows the results; the Search button opens them too'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?q=invitation', 'desktop');
  await page.waitForSelector('.sh-sr');
  h.assert.equal(await page.inputValue('.sh-sr-form input'), 'invitation');
  await settled(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.sh-sr');
  await page.click('.sh-sr-back');
  await page.waitForSelector('.sh-starts');
  await page.fill('.sh-search input', 'menu');
  await page.click('.sh-go');
  await page.waitForSelector('.sh-sr');
  h.assert.equal(new URL(page.url()).searchParams.get('q'), 'menu');
  h.assert.noErrors(page);
};

cases['chips filter the groups; Show all switches to that chip; nonsense gets an empty state with ideas'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?q=invitation', 'desktop');
  await page.waitForSelector('.sh-sr');
  await settled(page);
  const chips = await page.$$eval('.sh-sr-chips .sh-chip', (b) => b.map((x) => x.textContent));
  h.assert(/^All \d+/.test(chips[0]) && chips.some((c) => /^Templates \d+/.test(c)), 'chips with counts: ' + chips);
  await page.click('.sh-sr-chips [data-chip="templates"]');
  await page.waitForFunction(() => document.querySelectorAll('.sh-sr-sec:not([hidden])').length === 1);
  h.assert.equal(await page.getAttribute('.sh-sr-chips [data-chip="templates"]', 'aria-pressed'), 'true');
  const many = await page.$$eval('.sh-sr-sec[data-g="templates"] .sh-tpl', (x) => x.length);
  h.assert(many > 6, 'the chip shows more templates: ' + many);
  h.assert(await page.$('.sh-sr-sec [data-gallery]'), 'Open in the Templates gallery');
  await page.click('.sh-sr-chips [data-chip="all"]');
  await page.waitForFunction(() => document.querySelectorAll('.sh-sr-sec:not([hidden])').length > 1);
  await page.click('.sh-sr-sec[data-g="templates"] [data-chip-go]');
  await page.waitForFunction(() => document.querySelector('.sh-sr-chips [data-chip="templates"]').getAttribute('aria-pressed') === 'true');
  /* help guides on their chip */
  await page.click('.sh-sr-chips [data-chip="help"]');
  await page.waitForSelector('.sh-sr-sec[data-g="help"] .sh-sr-row');
  /* nothing found */
  await page.fill('.sh-sr-form input', 'xyzzq');
  await page.press('.sh-sr-form input', 'Enter');
  await page.waitForSelector('.sh-sr-empty');
  h.assert(/Nothing found for “xyzzq”/.test(await page.textContent('.sh-sr-empty')), 'says so');
  h.assert(await page.$('.sh-sr-empty [data-online]'), 'offers the online photo libraries');
  await page.click('.sh-sr-empty [data-idea="Invoice"]');
  await page.waitForFunction(() => document.querySelector('#sh-sr-title').textContent === 'Results for “Invoice”');
  h.assert.noErrors(page);
};

cases['a template result opens a design; a tool result runs as in the quick search'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?q=launch', 'desktop');
  await page.waitForSelector('.sh-sr-sec[data-g="templates"] .sh-tpl', { timeout: 20000 });
  await page.click('.sh-sr-sec[data-g="templates"] .sh-tpl');
  await page.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length > 0, null, { timeout: 20000 });
  h.assert(await page.isHidden('#sx-start'), 'the editor shows the design');
  h.assert(!new URL(page.url()).searchParams.get('q'), 'the address drops ?q= once a design is open');
  /* a job from Tools and apps */
  const p2 = await h.open(browser, base, '/studio/?q=custom size', 'desktop');
  await p2.waitForSelector('.sh-sr-sec[data-g="tools"] .sh-sr-row');
  await p2.click('.sh-sr-sec[data-g="tools"] .sh-sr-row:has-text("Custom size")');
  await p2.waitForSelector('.sx-wh input[type=number]', { timeout: 10000 });
  h.assert.noErrors(page);
  h.assert.noErrors(p2);
};

cases['Your designs: a saved design that matches leads, with its chip, and opens'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const id = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.scene.add({ type: 'text', name: 'Title', text: 'Keep me', x: 90, y: 90, w: 900, h: 140, size: 96 });
    c.S.project.name = 'Zephyr launch poster';
    c.markDirty();
    await c.saveNow();
    return c.S.project.id;
  });
  await page.goto(base + '/studio/?q=zephyr', { waitUntil: 'load' });
  await page.waitForSelector('.sh-sr-sec[data-g="designs"] .sh-design', { timeout: 15000 });
  const heads = await page.$$eval('.sh-sr-sec:not([hidden]) h2', (x) => x.map((e) => e.textContent));
  h.assert(/^Your designs/.test(heads[0]), 'designs first: ' + heads);
  h.assert(await page.$('.sh-sr-chips [data-chip="designs"]'), 'a Your designs chip');
  await page.click('.sh-sr-sec[data-g="designs"] .sh-card-art');
  await page.waitForFunction((x) => window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 15000 });
  h.assert.noErrors(page);
};

cases['the type-ahead list keeps arrows and Enter on a row, and its last row opens the results page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await homeReady(page);
  await page.fill('.sh-search input', 'insta');
  await page.waitForSelector('.sh-r-all');
  const n = await page.$$eval('.sh-results [role=option]:not(.sh-r-all)', (x) => x.length);
  h.assert(n >= 1 && n <= 5, 'top five: ' + n);
  h.assert(/^See all results for “insta”$/.test(await page.textContent('.sh-r-all b')), 'the last row');
  await page.click('.sh-r-all');
  await page.waitForSelector('.sh-sr');
  h.assert.equal(new URL(page.url()).searchParams.get('q'), 'insta');
  await page.goBack();
  await page.waitForSelector('.sh-starts');
  await page.fill('.sh-search input', 'insta');
  await page.waitForSelector('.sh-r');
  await page.press('.sh-search input', 'ArrowDown');
  await page.press('.sh-search input', 'Enter');
  await page.waitForFunction(() => window.LEStudio.S.project, null, { timeout: 10000 });
  h.assert(!(await page.$('.sh-sr')), 'a highlighted row opens that row, not the results');
  h.assert.noErrors(page);
};

cases['phone: full width, chips scroll sideways, 44 px targets, no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await homeReady(page);
  await page.fill('.sh-search input', 'remove background');
  await page.press('.sh-search input', 'Enter');
  await page.waitForSelector('.sh-sr');
  await settled(page);
  await page.waitForTimeout(500);
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const r = await page.evaluate(() => {
    const chips = document.querySelector('.sh-sr-chips .sh-chips'), cs = getComputedStyle(chips);
    const small = [...document.querySelectorAll('.sh-sr-chips .sh-chip, .sh-sr-back, .sh-sr-go, .sh-sr-row')].filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.className);
    const box = document.querySelector('.sh-sr-form').getBoundingClientRect();
    return { ox: cs.overflowX, small, w: box.width, vw: innerWidth, wide: chips.scrollWidth > chips.clientWidth };
  });
  h.assert.equal(r.ox, 'auto', 'chips scroll sideways');
  h.assert(r.wide, 'more chips than fit');
  h.assert(!r.small.length, 'targets under 44 px: ' + r.small.join(','));
  h.assert(r.w > r.vw - 40, 'the field is full width: ' + r.w);
  h.assert.noErrors(page);
};

/* Desktop UX pass (Dec 2026). */
cases['a laptop-narrow start screen keeps the words under its navigation icons'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.setViewportSize({ width: 1024, height: 768 });
  await homeReady(page);
  await page.waitForTimeout(300);
  const bad = await page.evaluate(() => [...document.querySelectorAll('.sh-side .sh-nav-it')].filter((b) => b.offsetParent).filter((b) => {
    const s = b.querySelector('span'); const r = s && s.getBoundingClientRect(); const br = b.getBoundingClientRect();
    return !s || !r.width || getComputedStyle(s).display === 'none' || r.left < br.left - 1 || r.right > br.right + 1;
  }).map((b) => b.getAttribute('aria-label') || b.textContent.trim()));
  h.assert.equal(bad.length, 0, 'items without visible words: ' + bad.join(', '));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
};

cases['template cards shimmer until their preview arrives'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  let release; const gate = new Promise((r) => { release = r; });
  await page.route(/templates\/gallery\/previews\/.*\.webp/, async (r) => { await gate; r.continue(); });
  await page.goto(base + '/studio/');
  await page.waitForSelector('.sh-tpl .sh-card-art');
  /* The site-wide picture watcher (app.js) marks the tile; its shimmer must survive the card's own background. */
  await page.waitForSelector('.sh-tpl .sh-card-art.le-iwp');
  const st = await page.evaluate(() => { const t = document.querySelector('.sh-tpl .sh-card-art.le-iwp'); const cs = getComputedStyle(t); return { anim: cs.animationName, bg: cs.backgroundImage, img: getComputedStyle(t.querySelector('img')).opacity }; });
  h.assert(st.anim === 'le-skel' && /gradient/.test(st.bg), 'waiting cards shimmer: ' + JSON.stringify(st));
  h.assert.equal(st.img, '0', 'the picture waits hidden (no broken or half-drawn image)');
  release();
  await page.waitForFunction(() => !document.querySelector('.sh-tpl .sh-card-art.le-iwp') && document.querySelector('.sh-tpl img.le-in'), null, { timeout: 15000 });   /* then fades in */
  await ctx.close();
};


module.exports = cases;

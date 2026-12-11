'use strict';
/* The working tops of /photo/ and /pdf/ (showcaseHero, hsDemos, hsStudio and hsPills in scripts/build-pages.js,
   assets/css/hub-hero.css, assets/js/le-hub-hero.js): a full-width hero with a big drop card (four quick jobs, samples,
   the footer's cat rising from behind it), four micro demos, the studio section (heading, one media card, three
   features), and a sticky bar with the search and the kinds that takes the header's place while scrolling down. Search
   hides the demos and the studio section and filters the listing; a sample handed to a job opens in the studio or tool;
   no sideways scroll at 1440, 768 and 360 px in light and dark; AA text in every skin; under reduced motion the demos
   and the cat stand still and no clip loads. */
const cases = {};
const PAGES = ['photo', 'pdf'];
const SKINS = ['aqua', 'lapis', 'graphite', 'lumen', 'folio', 'paper', 'contrast', 'clear'];

/* WCAG contrast of each element's text against what is painted behind it: colours are resolved through a canvas (so
   color-mix() and color() values count) and translucent backgrounds are laid over the ones beneath, up to the page. */
function contrast(page, selector) {
  return page.evaluate((sel) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const bgOf = (el) => {
      const stack = [];
      for (let n = el; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 0.99) break; }
      let out = stack.length && stack[stack.length - 1][3] >= 0.99 ? stack.pop() : [255, 255, 255, 1];
      while (stack.length) out = over(stack.pop(), out);
      return out;
    };
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    return [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0).map((e) => {
      const bg = bgOf(e), fg = over(rgba(getComputedStyle(e).color), bg);
      const a = lum(fg), b = lum(bg);
      return { text: (e.innerText || '').trim().slice(0, 24), color: 'rgb(' + fg.slice(0, 3).map(Math.round).join(', ') + ')', bg: 'rgb(' + bg.slice(0, 3).map(Math.round).join(', ') + ')', ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100 };
    });
  }, selector);
}

async function openAt(browser, base, slug, o) {
  o = o || {};
  const width = o.width || 1440, height = o.height || 900, theme = o.theme || 'light';
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: theme, reducedMotion: o.reduce ? 'reduce' : 'no-preference', isMobile: width < 600, hasTouch: width < 600 });
  await ctx.addInitScript(([t, s]) => { try { localStorage.setItem('le-theme', t); if (s) localStorage.setItem('le-skin', s); } catch (e) {} }, [theme, o.skin || '']);
  const page = await ctx.newPage();
  page.errors = [];
  page.media = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('request', (r) => { if (/\.(mp4|webm)(\?|$)/.test(r.url())) page.media.push({ url: r.url(), at: Date.now() }); });
  await page.goto(base + '/' + slug + '/', { waitUntil: o.until || 'networkidle' });
  return page;
}

cases['both tops: hero with the drop card and the cat, four demos, the studio section, and the bar with search and kinds'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    for (const width of [1440, 360]) {
      const page = await openAt(browser, base, slug, { width, height: width > 600 ? 900 : 740 });
      const r = await page.evaluate(() => {
        const hero = document.querySelector('main .le-fullhero.hs[data-hs]');
        const main = document.querySelector('main.le-content');
        const box = (s) => { const el = document.querySelector(s); return el ? el.getBoundingClientRect() : null; };
        return {
          hero: !!hero,
          inPg: !!(hero && hero.closest('.pg')),
          w: hero ? Math.round(hero.getBoundingClientRect().width) : 0,
          mainW: Math.round(main.getBoundingClientRect().width),
          crumbs: document.querySelectorAll('.pg-crumbs, nav[aria-label="Breadcrumb"]').length,
          h1s: document.querySelectorAll('h1').length,
          h1InHero: !!(hero && hero.querySelector('h1#pg-title')),
          search: !!document.querySelector('[data-hs-pillbar] input[type="search"][data-hs-q]') && !!document.querySelector('label[for="hs-q"]') && !!(hero && hero.querySelector('input[type="search"][data-hs-hq]')),
          order: !!(hero && hero.querySelector('.le-fullhero-inner > h1 + .hs-dropwrap > .hs-pet + .hs-drop')),
          zone: (() => { const z = box('.hs-drop-zone'); return z ? z.height : 0; })(),
          acts: hero ? [].map.call(hero.querySelectorAll('.hs-act'), (a) => a.getAttribute('href')) : [],
          samples: hero ? hero.querySelectorAll('[data-hs-sample]').length : 0,
          ticks: hero ? [].map.call(hero.querySelectorAll('.le-fullhero-meta li'), (l) => l.textContent.trim()) : [],
          headerClear: box('.hs-eyebrow').top >= 64,
          demos: [].map.call(document.querySelectorAll('.hs-demos .hs-demo'), (a) => ({ href: a.getAttribute('href'), art: a.querySelector('.hs-demo-art').getBoundingClientRect().height })),
          media: [].filter.call(document.querySelectorAll('.hs-studio .hs-media video[data-le-video]'), (v) => v.getBoundingClientRect().width > 200).length,
          feats: [].map.call(document.querySelectorAll('.hs-studio .hs-feat'), (f) => ({ ic: !!f.querySelector('.hs-feat-ic svg'), t: (f.querySelector('b') || {}).textContent, more: (f.querySelector('a') || {}).textContent || '', href: (f.querySelector('a') || { getAttribute: () => '' }).getAttribute('href') })),
          cta: !!document.querySelector('.hs-studio .hs-studio-cta .btn-primary'),
          beside: (() => { const m = box('.hs-media'), f = box('.hs-feats'), hd = box('.hs-studio-h'); return m && f && hd ? (innerWidth > 960 ? f.left > m.right && m.top > hd.bottom : f.top >= m.bottom) : false; })(),
          bento: document.querySelectorAll('.hs-bento, .hs-tile').length,
          pills: [].map.call(document.querySelectorAll('[data-hs-pillbar] [data-hs-cat]'), (p) => p.textContent.replace(/\d+/g, '').trim()),
          sticky: getComputedStyle(document.querySelector('[data-hs-pillbar]')).position,
          noTint: !document.querySelector('.pg-cat[data-gg]'),
          bands: [].map.call(document.querySelectorAll('.hs-cat .pg-group'), (g) => g.getAttribute('data-band')),
        };
      });
      const tag = slug + ' at ' + width;
      h.assert(r.hero && !r.inPg, tag + ': the hero is there, outside .pg');
      h.assert(Math.abs(r.w - r.mainW) <= 1, tag + ': hero ' + r.w + ' px wide, main ' + r.mainW);
      h.assert.equal(r.crumbs, 0, tag + ': breadcrumbs on the page');
      h.assert(r.h1InHero && r.h1s === 1, tag + ': one h1, in the hero');
      h.assert(r.search, tag + ': a search field in the sticky bar and the hero’s own above the card');
      h.assert(r.order, tag + ': headline, then the drop card with the pet behind it');
      h.assert(r.zone >= (width > 600 ? 240 : 180), tag + ': a big drop zone (' + Math.round(r.zone) + ' px)');
      h.assert.equal(r.acts.length, 4, tag + ': four quick jobs');
      h.assert(r.acts.every((a) => /^\.\.\/(studio|pdf-studio|merge-pdf)\//.test(a)), tag + ': jobs open a studio or tool: ' + r.acts.join(', '));
      h.assert.equal(r.samples, 3, tag + ': three samples');
      ['Free', 'No account'].forEach((t) => h.assert(r.ticks.indexOf(t) >= 0, tag + ': tick ' + t));
      h.assert(r.headerClear, tag + ': the hero copy clears the 64 px header');
      h.assert.equal(r.demos.length, 4, tag + ': four demos');
      h.assert(r.demos.every((d) => d.href && d.art > 100), tag + ': each demo links and has its picture: ' + JSON.stringify(r.demos));
      h.assert.equal(r.bento, 0, tag + ': the bento is gone');
      h.assert.equal(r.media, 1, tag + ': one big media card with the studio at work');
      h.assert(r.feats.length === 3 && r.feats.every((f) => f.ic && f.t && /Learn more/.test(f.more) && /^\.\.\//.test(f.href)), tag + ': three features with an icon, a title and Learn more: ' + JSON.stringify(r.feats));
      h.assert(r.cta && r.beside, tag + ': the studio call stays; the features sit beside (or under) the media card');
      h.assert(r.pills[0] === 'All' && r.pills.length >= 6, tag + ': kinds bar: ' + r.pills.join(' · '));
      if (slug === 'photo') ['Popular', 'Edit & Retouch', 'Crop & Resize', 'Effects', 'Convert'].forEach((p) => h.assert(r.pills.indexOf(p) >= 0, 'photo: kind ' + p));
      h.assert.equal(r.sticky, 'sticky', tag + ': the kinds bar sticks');
      h.assert(r.noTint, tag + ': the listing has no single tinted field');
      h.assert(new Set(r.bands).size >= 3, tag + ': the listing changes surface: ' + r.bands.join(', '));
      h.assert(page.errors.length === 0, tag + ' console: ' + page.errors.join(' | '));
      await page.context().close();
    }
  }
};

cases['both tops: no sideways scroll at 1440, 768 and 360 px, light and dark'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    for (const width of [1440, 768, 360]) {
      for (const theme of ['light', 'dark']) {
        const page = await openAt(browser, base, slug, { width, height: 820, theme });
        h.assert(await h.noOverflow(page), slug + ' (' + width + ', ' + theme + '): sideways scroll');
        const wide = await page.evaluate(() => [].filter.call(document.querySelectorAll('.hs *, .hs-demos *, .hs-studio *, .hs-pillbar *'), (el) => {
          const r = el.getBoundingClientRect();
          return r.width && r.right > innerWidth + 1 && !el.closest('.hs-bg, .hs-demo-art, .hs-pills');
        }).map((el) => el.className).slice(0, 5));
        h.assert.equal(wide.length, 0, slug + ' (' + width + '): wider than the screen: ' + wide.join(', '));
        await page.context().close();
      }
    }
  }
};

cases['both tops: text meets AA in light and dark, in every skin'] = async ({ browser, base, h }) => {
  const sel = '.hs h1, .hs-eyebrow, .hs-eyebrow > span, .hs-drop-h, .hs-drop-s, .hs-acts-k, .hs-act > span:last-child, .hs-samples-k, .hs-meta li, .hs-demo-t b, .hs-demo-t small, .hs-chip, .hs-size-k > span:first-child, .hs-pick, .hs-studio-k, .hs-studio-h, .hs-studio-p, .hs-studio-cta .btn, .hs-media figcaption, .hs-feat-t b, .hs-feat-t > span, .hs-feat-t a, .hs-pill, .hs-cat .pg-sub, .hs-credit';
  for (const slug of PAGES) {
    for (const skin of SKINS) {
      for (const theme of ['light', 'dark']) {
        const page = await openAt(browser, base, slug, { theme, skin, reduce: true });
        await page.evaluate(() => document.fonts && document.fonts.ready);
        const rows = await contrast(page, sel);
        h.assert(rows.length >= 30, slug + ': measured ' + rows.length + ' text elements');
        const bad = rows.filter((x) => x.ratio < 4.5);
        h.assert.equal(bad.length, 0, slug + ' (' + skin + ', ' + theme + ') below 4.5:1: ' + bad.map((x) => x.text + ' ' + x.color + ' on ' + x.bg + ' = ' + x.ratio).join('; '));
        await page.context().close();
      }
    }
  }
};

cases['search: typing in the bar hides the demos and the studio section and filters the listing; Escape brings them back'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    const page = await openAt(browser, base, slug);
    const word = slug === 'photo' ? 'passport' : 'merge';
    await page.fill('[data-hs-q]', word);
    const r = await page.evaluate((w) => ({
      shown: [].filter.call(document.querySelectorAll('li[data-hc]'), (li) => !li.hidden).map((li) => li.getAttribute('data-k')),
      demos: document.querySelector('.hs-demos').offsetParent === null,
      studio: document.querySelector('.hs-studio').offsetParent === null,
      found: document.querySelector('[data-hs-found]').textContent,
      gap: (() => { const g = [].filter.call(document.querySelectorAll('.hs-cat .pg-group'), (x) => !x.hidden)[0]; return g.getBoundingClientRect().top - document.querySelector('.hs-bar').getBoundingClientRect().bottom; })(),
      bar: document.querySelector('.hs-bar').getBoundingClientRect().top,
    }), word);
    h.assert(r.shown.length >= 1 && r.shown.every((k) => k.indexOf(word) >= 0), slug + ': results match “' + word + '”: ' + r.shown.length);
    h.assert(r.demos && r.studio, slug + ': demos and the studio section step aside');
    h.assert(r.bar >= 0 && r.bar < 400, slug + ': the bar stays in view while typing: ' + r.bar);
    h.assert(/^\d+ tools? match/.test(r.found), slug + ': the count is said: ' + r.found);
    h.assert(r.gap < 200, slug + ': results follow the bar (' + Math.round(r.gap) + ' px below)');
    await page.fill('[data-hs-q]', 'zzzqqq');
    h.assert(await page.isVisible('[data-hs-empty]'), slug + ': no match says so');
    await page.press('[data-hs-q]', 'Escape');
    const back = await page.evaluate(() => ({ all: [].every.call(document.querySelectorAll('li[data-hc]'), (li) => !li.hidden), demos: document.querySelector('.hs-demos').offsetParent !== null, studio: document.querySelector('.hs-studio').offsetParent !== null }));
    h.assert(back.all && back.demos && back.studio, slug + ': Escape clears the search: ' + JSON.stringify(back));
    h.assert(page.errors.length === 0, slug + ' console: ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['kinds bar: a kind filters the listing and the bar stays under the header while scrolling'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    const page = await openAt(browser, base, slug);
    const kind = slug === 'photo' ? 'convert' : 'protect';
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, document.querySelector('.hs-cat').getBoundingClientRect().top + scrollY + 300); });
    await page.waitForTimeout(300);
    /* A direct click: Playwright's own scroll-into-view would move the page while the bar is sliding. */
    await page.$eval('[data-hs-cat="' + kind + '"]', (b) => b.click());
    await page.waitForTimeout(400);
    const r = await page.evaluate((k) => ({
      pressed: document.querySelector('[data-hs-cat="' + k + '"]').getAttribute('aria-pressed'),
      shown: [].filter.call(document.querySelectorAll('li[data-hc]'), (li) => !li.hidden).map((li) => li.getAttribute('data-hc')),
      n: +document.querySelector('[data-hs-cat="' + k + '"] .hs-pill-n').textContent,
      emptyGroups: [].filter.call(document.querySelectorAll('.hs-cat .pg-group'), (g) => !g.hidden && !g.querySelector('li[data-hc]:not([hidden])')).length,
      bar: document.querySelector('[data-hs-pillbar]').getBoundingClientRect().top,
      first: (() => { const g = [].filter.call(document.querySelectorAll('.hs-cat .pg-group'), (x) => !x.hidden)[0]; return g ? g.getBoundingClientRect().top : -1; })(),
    }), kind);
    h.assert.equal(r.pressed, 'true', slug + ': the kind is pressed');
    h.assert(r.shown.length === r.n && r.shown.every((t) => (' ' + t + ' ').indexOf(' ' + kind + ' ') >= 0), slug + ': only ' + kind + ' cards (' + r.shown.length + ' of ' + r.n + ')');
    h.assert.equal(r.emptyGroups, 0, slug + ': empty groups hide');
    h.assert(r.bar >= 8 && r.bar < 90, slug + ': the bar is stuck at the top: ' + r.bar);
    h.assert(r.first > r.bar, slug + ': the list starts under the bar');
    await page.mouse.wheel(0, 1600);
    await page.waitForTimeout(400);
    const stuck = await page.evaluate(() => document.querySelector('[data-hs-pillbar]').getBoundingClientRect().top);
    h.assert(stuck >= 8 && stuck < 90, slug + ': the bar stays put while scrolling: ' + stuck);
    await page.click('[data-hs-cat="all"]');
    h.assert(await page.evaluate(() => [].every.call(document.querySelectorAll('li[data-hc]'), (li) => !li.hidden)), slug + ': All shows everything');
    await page.context().close();
  }
};

cases['drop zone: a sample handed to a job opens in the studio or tool with the file'] = async ({ browser, base, h }) => {
  /* Photo: a sample, then Remove background, opens the Design Studio on that photo with the cut-out panel. */
  let page = await openAt(browser, base, 'photo');
  await page.click('[data-hs-sample] >> nth=1');
  await page.waitForSelector('.hs-drop.has-file');
  h.assert(/mountain-lake/.test(await page.textContent('[data-hs-name]')), 'photo: the sample is chosen');
  h.assert(/^(true|)$/.test(String(await page.evaluate(() => document.activeElement.matches('[data-hs-act]')))), 'photo: focus moves to the first job');
  await Promise.all([page.waitForURL(/\/studio\/\?tool=remove-background/), page.click('[data-hs-act="remove-background"]')]);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S && window.LEStudio.S.panel === 'cutout', null, { timeout: 15000 });
  const studio = await page.evaluate(() => ({ name: document.title, img: !!document.querySelector('canvas') }));
  h.assert(studio.img, 'photo: the studio shows the photo');
  h.assert.equal(await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('localeditor', 1); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('handoff'); g.onsuccess = () => res(g.result ? 'left' : 'gone'); }; })), 'gone', 'photo: the hand-off is read once');
  await page.context().close();
  /* PDF: a sample, then Merge PDFs, opens the merge tool with the file listed. */
  page = await openAt(browser, base, 'pdf');
  await page.click('[data-hs-sample] >> nth=1');
  await page.waitForSelector('.hs-drop.has-file');
  await Promise.all([page.waitForURL(/\/merge-pdf\//), page.click('[data-hs-act="merge"]')]);
  await page.waitForFunction(() => /invoice\.pdf/.test((document.querySelector('#list') || {}).textContent || ''), null, { timeout: 10000 });
  h.assert(!/from=hub/.test(page.url()), 'pdf: the hand-off mark leaves the address: ' + page.url());
  h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['reduced motion: the demos stand still in their finished state and no clip loads'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    const page = await openAt(browser, base, slug, { reduce: true });
    await page.evaluate(() => document.querySelector('.hs-studio').scrollIntoView());
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const scope = (el) => el.closest('.hs-demos, .hs-studio, .hs');
      const anims = document.getAnimations().filter((a) => a.effect && a.effect.target && scope(a.effect.target) && a.playState === 'running' && a.effect.getTiming().iterations === Infinity);
      const cs = (s, p) => { const el = document.querySelector(s); return el ? getComputedStyle(el)[p] : null; };
      const v = document.querySelector('.hs-studio video');
      return {
        anims: anims.map((a) => a.animationName || a.constructor.name),
        v: v ? { sources: v.querySelectorAll('source').length, paused: v.paused, poster: !!v.getAttribute('poster') } : null,
      pet: !!document.querySelector('[data-hs-pet] svg'),
        cut: cs('.hs-cut-bg', 'clipPath'), sig: cs('.hs-sig path', 'strokeDashoffset'), stamp: cs('.hs-stamp', 'opacity'), ocr: cs('.hs-ocr-scan', 'clipPath'),
      };
    });
    h.assert.equal(r.anims.length, 0, slug + ': loops running under reduced motion: ' + r.anims.join(', '));
    h.assert(r.v && r.v.sources === 0 && r.v.paused && r.v.poster, slug + ': the studio clip stays a poster: ' + JSON.stringify(r.v));
    h.assert(r.pet, slug + ': the cat is there, sitting still');
    h.assert.equal(page.media.length, 0, slug + ': clip requested under reduced motion');
    if (slug === 'photo') h.assert(/inset\(0(px)? 0(px)? 0(px)? 100%\)/.test(r.cut), 'photo: the background shows as removed: ' + r.cut);
    if (slug === 'pdf') {
      h.assert(parseFloat(r.sig) === 0 && r.stamp === '1', 'pdf: the page shows as signed: ' + r.sig + ' / ' + r.stamp);
      h.assert(/inset\(100%/.test(r.ocr), 'pdf: the scan shows as read: ' + r.ocr);
    }
    await page.context().close();
  }
};

cases['motion: the demos loop while in view and pause off screen'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 'photo');
  await page.evaluate(() => document.querySelector('.hs-demos').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const on = await page.evaluate(() => ({ off: document.querySelector('.hs-demos').classList.contains('is-off'), run: document.getAnimations().filter((a) => a.effect.target.closest && a.effect.target.closest('.hs-demos') && a.playState === 'running').length }));
  h.assert(!on.off && on.run >= 4, 'demos run in view: ' + JSON.stringify(on));
  await page.evaluate(() => scrollTo(0, document.querySelector('.pg-faq').getBoundingClientRect().top + scrollY));
  await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ off: document.querySelector('.hs-demos').classList.contains('is-off'), run: document.getAnimations().filter((a) => a.effect.target.closest && a.effect.target.closest('.hs-demos') && a.playState === 'running').length }));
  h.assert(off.off && off.run === 0, 'demos pause off screen: ' + JSON.stringify(off));
  await page.context().close();
};

cases['the bar takes the place of the header while scrolling down; scrolling up brings the header back'] = async ({ browser, base, h }) => {
  for (const slug of PAGES) {
    const page = await openAt(browser, base, slug);
    const st = () => page.evaluate(() => ({ off: document.documentElement.classList.contains('hs-nav-off'), bar: Math.round(document.querySelector('.hs-bar').getBoundingClientRect().top), nav: Math.round(document.querySelector('.le-top').getBoundingClientRect().bottom) }));
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(40); }
    await page.waitForTimeout(400);
    h.assert(!(await st()).off, slug + ': the header stays while the bar is not yet stuck');
    for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 150); await page.waitForTimeout(40); }
    await page.waitForTimeout(500);
    const down = await st();
    h.assert(down.off && down.nav <= 0 && down.bar < 20, slug + ': scrolling down, the header leaves and the bar takes its place: ' + JSON.stringify(down));
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
    await page.waitForTimeout(500);
    const up = await st();
    h.assert(!up.off && up.nav > 40 && up.bar >= up.nav, slug + ': scrolling up, the header comes back above the bar: ' + JSON.stringify(up));
    const w = await page.evaluate(() => [document.querySelector('.hs-bar').getBoundingClientRect().width, document.querySelector('.le-top').getBoundingClientRect().width]);
    h.assert(Math.abs(w[0] - w[1]) < 40, slug + ': the bar is about as wide as the header: ' + w.join(' / '));
    await page.context().close();
  }
};

cases['the cat: the footer pet rises from behind the drop card, upper body only'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, 'photo');
  await page.waitForFunction(() => document.querySelector('[data-hs-pet] svg .fp-head'), null, { timeout: 8000 });
  const r = await page.evaluate(() => {
    const pet = document.querySelector('[data-hs-pet]'), card = document.querySelector('.hs-drop');
    const p = pet.getBoundingClientRect(), c = card.getBoundingClientRect();
    return { hidden: pet.getAttribute('aria-hidden'), z: +getComputedStyle(pet).zIndex < +getComputedStyle(card).zIndex, behind: p.bottom > c.top + 20 && p.top < c.top, src: [].some.call(document.scripts, (s) => /assets\/js\/pets\/cat\.js$/.test(s.src)), head: document.querySelector('[data-hs-pet] .fp-head').getBoundingClientRect().bottom < c.top + 4 };
  });
  h.assert.equal(r.hidden, 'true', 'decorative');
  h.assert(r.src, 'drawn from assets/js/pets/cat.js');
  h.assert(r.z && r.behind, 'behind the card, its lower body hidden: ' + JSON.stringify(r));
  h.assert(r.head, 'its head shows above the card');
  h.assert(page.errors.length === 0, 'console: ' + page.errors.join(' | '));
  await page.context().close();
};

cases['photo sample: the thumbnail is the file itself, and every studio link carries it onto the canvas'] = async ({ browser, base, h }) => {
  for (const link of ['.hs-meta-more a', '.hs-studio-cta .btn-primary', '[data-hs-act="enhance"]']) {
    const page = await openAt(browser, base, 'photo');
    await page.waitForFunction(() => { const l = [...document.querySelectorAll('[data-hs-sample] img')]; return l.length && l.every((i) => i.complete && i.naturalWidth); }, null, { timeout: 15000 });
    const thumb = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-hs-sample]'), (b) => {
      const img = b.querySelector('img'), r = b.getBoundingClientRect();
      return { same: new URL(img.getAttribute('src'), location.href).href === new URL(b.getAttribute('data-hs-sample'), location.href).href, shape: Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) < 0.04, fit: getComputedStyle(img).objectFit };
    }));
    h.assert(thumb.every((t) => t.same), link + ': each thumbnail is the very file that opens');
    h.assert(thumb.every((t) => t.shape), link + ': each thumbnail keeps the photo’s own shape (nothing cropped): ' + JSON.stringify(thumb));
    await page.click('[data-hs-sample] >> nth=1');
    await page.waitForSelector('.hs-drop.has-file');
    await Promise.all([page.waitForURL(/\/studio\//), page.$eval(link, (a) => a.click())]);
    await page.waitForFunction(() => { try { return window.LEStudio.scene.toJSON().layers.some((l) => l.type === 'image'); } catch (e) { return false; } }, null, { timeout: 20000 });
    const d = await page.evaluate(() => window.LEStudio.scene.toJSON());
    const img = d.layers.find((l) => l.type === 'image');
    h.assert(d.width === 880 && d.height === 587, link + ': the design is the photo’s size: ' + d.width + ' x ' + d.height);
    h.assert(img.x === 0 && img.y === 0 && img.w === 880 && img.h === 587 && img.crop.w === 1 && img.crop.h === 1, link + ': the whole photo, uncropped: ' + JSON.stringify(img.crop));
    h.assert(page.errors.length === 0, link + ' console: ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['pdf sample preview: a modal with the pages, Tab stays inside, Esc and Close close it, Use this sample carries on'] = async ({ browser, base, h }) => {
  for (const width of [1440, 375]) {
    const page = await openAt(browser, base, 'pdf', { width, height: width > 600 ? 900 : 780 });
    h.assert.equal(await page.$$eval('[data-hs-preview]', (b) => b.length), 3, width + ': a Preview for each sample');
    await page.click('[data-hs-preview] >> nth=0');
    await page.waitForFunction(() => document.querySelectorAll('[data-hs-modal] canvas.hs-modal-page').length === 2, null, { timeout: 15000 });
    const r = await page.evaluate(() => {
      const m = document.querySelector('[data-hs-modal]'), pages = m.querySelector('[data-hs-modal-pages]'), c = m.querySelector('canvas');
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0; for (let i = 0; i < px.length; i += 40) if (px[i] < 120) ink++;
      const b = m.getBoundingClientRect();
      return { open: m.open, modal: m.matches(':modal'), title: document.getElementById('hs-modal-title').textContent, scroll: getComputedStyle(pages).overflowY, ink, inView: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, focusIn: m.contains(document.activeElement) };
    });
    h.assert(r.open && r.modal, width + ': opens as a modal dialog');
    h.assert(/Tenancy agreement/.test(r.title), width + ': named after the sample: ' + r.title);
    h.assert(r.scroll === 'auto' && r.ink > 20, width + ': the pages are drawn and scroll: ' + JSON.stringify(r));
    h.assert(r.inView && r.focusIn, width + ': fits the screen with focus inside');
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
    h.assert(await page.evaluate(() => document.querySelector('[data-hs-modal]').contains(document.activeElement)), width + ': Tab stays inside');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    h.assert(await page.evaluate(() => !document.querySelector('[data-hs-modal]').open && document.activeElement.matches('[data-hs-preview]')), width + ': Esc closes it and focus returns to Preview');
    await page.click('[data-hs-preview] >> nth=1');
    await page.waitForSelector('[data-hs-modal][open]');
    await page.click('[data-hs-modal] .hs-modal-foot [data-hs-modal-close]');
    h.assert(!(await page.evaluate(() => document.querySelector('[data-hs-modal]').open)), width + ': Close closes it');
    await page.click('[data-hs-preview] >> nth=1');
    await page.waitForSelector('[data-hs-modal][open]');
    await page.click('[data-hs-modal-use]');
    await page.waitForSelector('.hs-drop.has-file');
    h.assert(/invoice\.pdf/.test(await page.textContent('[data-hs-name]')), width + ': Use this sample picks it');
    await Promise.all([page.waitForURL(/\/merge-pdf\//), page.click('[data-hs-act="merge"]')]);
    await page.waitForFunction(() => /invoice\.pdf/.test((document.querySelector('#list') || {}).textContent || ''), null, { timeout: 10000 });
    h.assert(page.errors.length === 0, width + ' console: ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['hero search: left of the cat, one index with the bar; typing carries over both ways; Enter goes to the results'] = async ({ browser, base, h }) => {
  for (const slug of ['photo', 'pdf', 'tools']) {
    const page = await openAt(browser, base, slug);
    const pos = await page.evaluate(() => {
      const s = document.querySelector('.hs [data-hs-hq]').getBoundingClientRect(), pet = document.querySelector('[data-hs-pet]').getBoundingClientRect(), card = document.querySelector('.hs-drop').getBoundingClientRect(), h1 = document.querySelector('.hs h1').getBoundingClientRect();
      return { left: s.right <= pet.left + 4, above: s.bottom <= card.top, below: s.top >= h1.bottom };
    });
    h.assert(pos.left && pos.above && pos.below, slug + ': under the heading, above the card, left of the cat: ' + JSON.stringify(pos));
    const word = slug === 'photo' ? 'passport' : 'merge';
    const bar = slug === 'tools' ? '[data-dir-search]' : '[data-hs-q]';
    await page.fill('[data-hs-hq]', word);
    await page.waitForTimeout(250);
    const r = await page.evaluate(([b, w]) => ({ bar: document.querySelector(b).value, hint: (document.querySelector('[data-hs-hfound]') || {}).textContent || '', shown: [].filter.call(document.querySelectorAll(location.pathname.indexOf('/tools/') >= 0 ? '.tl-grid > li' : 'li[data-hc]'), (li) => !li.hidden && !li.closest('[hidden]')).length }), [bar, word]);
    h.assert.equal(r.bar, word, slug + ': the bar has the same words');
    h.assert(r.shown >= 1 && new RegExp('^' + r.shown + ' tools? match').test(r.hint), slug + ': the hero says how many match: ' + r.hint + ' / ' + r.shown);
    await page.press('[data-hs-hq]', 'Enter');
    await page.waitForTimeout(400);
    const after = await page.evaluate((b) => ({ focus: document.activeElement === document.querySelector(b), top: document.querySelector('[data-hs-pillbar]').getBoundingClientRect().top }), bar);
    h.assert(after.focus && after.top < 120, slug + ': Enter goes to the results with the caret in the bar: ' + JSON.stringify(after));
    await page.fill(bar, word.slice(0, 3));
    await page.waitForTimeout(200);
    h.assert.equal(await page.inputValue('[data-hs-hq]'), word.slice(0, 3), slug + ': typing in the bar carries back to the hero');
    h.assert(page.errors.length === 0, slug + ' console: ' + page.errors.join(' | '));
    await page.context().close();
  }
};

module.exports = cases;

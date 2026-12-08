'use strict';
/* Comparison pages: /canva-alternative/, /photoshop-alternative/, /ilovepdf-alternative/ (scripts/build-pages.js, the
   "comparisons" list in assets/data/site.json, clips by scripts/record-alt-clips.js).
   Each page: clean console, one h1, canonical, JSON-LD that parses with WebPage, BreadcrumbList and an FAQPage that matches the
   visible questions word for word, a dated comparison table, the screen recording (poster, muted, inline, no autoplay under
   reduced motion, small files with no audio), links to the other two pages, every internal link resolving, no sideways scroll
   on a phone, and a place in llms.txt, header search and outside the precache. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const pages = require('../scripts/build-pages');

const ROOT = path.resolve(__dirname, '..');
const site = pages.load();
const ALTS = ['canva-alternative', 'photoshop-alternative', 'ilovepdf-alternative'];
const read = (slug) => fs.readFileSync(path.join(ROOT, slug, 'index.html'), 'utf8');
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const cases = {};

cases['the three comparison pages are generated from site.json and listed in llms.txt and search'] = async ({ h }) => {
  h.assert.equal(site.comparisons.map((c) => c.id).sort().join(','), ALTS.slice().sort().join(','), 'comparisons in site.json');
  const llms = fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8');
  const search = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/search.json'), 'utf8'));
  for (const slug of ALTS) {
    const html = read(slug);
    h.assert(html.includes(pages.MARK), slug + ' carries the generator tag');
    h.assert(llms.includes('https://justedit.io/' + slug + '/'), slug + ' in llms.txt');
    h.assert(search.some((r) => r[1] === slug + '/'), slug + ' in header search');
    h.assert(pages.notPrecached(slug + '/index.html'), slug + ' stays out of the precache');
  }
};

cases['each page has one h1, a canonical, Open Graph and JSON-LD whose FAQ matches the visible questions word for word'] = async ({ h }) => {
  for (const slug of ALTS) {
    const html = read(slug);
    h.assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, slug + ' h1 count');
    h.assert(html.includes('<link rel="canonical" href="https://justedit.io/' + slug + '/">'), slug + ' canonical');
    h.assert(html.includes('property="og:title"') && html.includes('property="og:image"') && html.includes('property="og:description"'), slug + ' Open Graph');
    const title = unesc(html.match(/<title>([^<]+)<\/title>/)[1]);
    const desc = unesc(html.match(/<meta name="description" content="([^"]+)"/)[1]);
    h.assert(title.length <= 75, slug + ' title ' + title.length);
    h.assert(desc.length >= 70 && desc.length <= 170, slug + ' description ' + desc.length);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    h.assert.equal(blocks.length, 1, slug + ' JSON-LD blocks');
    const graph = blocks[0]['@graph'];
    const types = graph.map((g) => g['@type']);
    ['WebPage', 'BreadcrumbList', 'FAQPage'].forEach((t) => h.assert(types.includes(t), slug + ' JSON-LD has ' + t + ' (' + types + ')'));
    const pageLd = graph.find((g) => g['@type'] === 'WebPage');
    h.assert(pageLd.url === 'https://justedit.io/' + slug + '/' && /^\d{4}-\d{2}-\d{2}$/.test(pageLd.dateModified), slug + ' WebPage url and date');
    const faq = graph.find((g) => g['@type'] === 'FAQPage').mainEntity;
    const visible = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map((m) => [unesc(m[1]), unesc(m[2])]);
    h.assert.equal(faq.length, visible.length, slug + ' FAQ JSON-LD count equals visible FAQ count');
    faq.forEach((q, i) => {
      h.assert.equal(q.name, visible[i][0], slug + ' FAQ question ' + (i + 1));
      h.assert.equal(q.acceptedAnswer.text, visible[i][1], slug + ' FAQ answer ' + (i + 1));
    });
    const crumbs = graph.find((g) => g['@type'] === 'BreadcrumbList').itemListElement;
    h.assert.equal(crumbs[crumbs.length - 1].item, 'https://justedit.io/' + slug + '/', slug + ' breadcrumb ends on the page');
  }
};

cases['each page has a dated comparison table, an honest "better choice" section, a trademark note and links to the other two'] = async ({ h }) => {
  for (const slug of ALTS) {
    const c = site.comparisons.find((x) => x.id === slug);
    const html = read(slug);
    h.assert(/Updated <time datetime="\d{4}-\d{2}-\d{2}">[A-Z][a-z]+ \d{4}<\/time>/.test(html), slug + ' visible "Updated <month year>"');
    h.assert.equal((html.match(/<tr><th scope="row">/g) || []).length, c.table.length, slug + ' table rows');
    h.assert(html.includes('the better choice?'), slug + ' better-choice section');
    h.assert(html.includes('not affiliated'), slug + ' trademark note');
    ALTS.filter((o) => o !== slug).forEach((o) => h.assert(html.includes('href="../' + o + '/"'), slug + ' links to ' + o));
    h.assert(html.includes('href="../' + c.launch + '"'), slug + ' primary call to action ' + c.launch);
  }
};

cases['every internal link on the comparison pages resolves'] = async ({ h }) => {
  const bad = [];
  for (const slug of ALTS) {
    for (const m of read(slug).matchAll(/\s(?:href|src|poster|data-poster|data-mp)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:|#)/.test(m[1])) continue;
      const u = new URL(m[1], 'http://x/' + slug + '/');
      let p = decodeURIComponent(u.pathname).slice(1);
      if (p === '' || p.endsWith('/')) p += 'index.html';
      if (!fs.existsSync(path.join(ROOT, p))) bad.push(slug + ' -> ' + m[1]);
    }
  }
  h.assert(!bad.length, 'Broken links: ' + bad.slice(0, 8).join(', '));
};

cases['the clips: muted, inline, a poster with width and height, under 1.5 MB, no audio track'] = async ({ h }) => {
  for (const slug of ALTS) {
    const html = read(slug);
    const v = html.match(/<video[^>]*>/)[0];
    ['muted', 'playsinline', 'loop', 'preload="none"'].forEach((a) => h.assert(v.includes(' ' + a), slug + ' video ' + a));
    h.assert(!/\sautoplay\b/.test(v), slug + ' video has no autoplay attribute (the script plays it, never under reduced motion)');
    h.assert(/ width="\d+" height="\d+"/.test(v), slug + ' video width and height');
    h.assert(/ poster="\.\.\/assets\/photos\/pages\/clips\/clip-alt-[a-z]+\.webp"/.test(v), slug + ' poster');
    const base = v.match(/data-m="\.\.\/([^"]+)-m"/)[1];
    for (const f of [base + '.webm', base + '.mp4', base + '-m.webm', base + '-m.mp4']) {
      const file = path.join(ROOT, f);
      h.assert(fs.existsSync(file), f + ' exists');
      h.assert(fs.statSync(file).size < 1.5 * 1024 * 1024, f + ' is under 1.5 MB');
      const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', file]);
      if (probe.status === 0) h.assert(!/audio/.test(probe.stdout.toString()), f + ' has no audio track');
    }
  }
};

cases['desktop: clean console, the clip plays muted while on screen and pauses from its button'] = async ({ browser, base, h }) => {
  for (const slug of ALTS) {
    const page = await h.open(browser, base, '/' + slug + '/', 'desktop');
    await page.waitForFunction(() => { const v = document.querySelector('[data-alt-video]'); return v && !v.paused; }, null, { timeout: 15000 });
    const st = await page.evaluate(() => { const v = document.querySelector('[data-alt-video]'); return { muted: v.muted, controls: v.hasAttribute('controls'), btn: !document.querySelector('[data-alt-vbtn]').hidden }; });
    h.assert(st.muted && !st.controls && st.btn, slug + ' playing state ' + JSON.stringify(st));
    await page.click('[data-alt-vbtn]');
    h.assert(await page.evaluate(() => document.querySelector('[data-alt-video]').paused), slug + ' Pause pauses');
    h.assert.equal(await page.getAttribute('[data-alt-vbtn]', 'aria-pressed'), 'true', slug + ' pause button pressed');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['reduced motion: the clip does not play by itself and the Play button starts it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/photoshop-alternative/', 'desktop', { reducedMotion: 'reduce' });
  await page.waitForTimeout(800);
  h.assert(await page.evaluate(() => document.querySelector('[data-alt-video]').paused), 'paused under reduced motion');
  h.assert.equal((await page.textContent('[data-alt-vbtn]')).trim(), 'Play', 'button says Play');
  await page.click('[data-alt-vbtn]');
  await page.waitForFunction(() => !document.querySelector('[data-alt-video]').paused, null, { timeout: 10000 });
  h.assert.noErrors(page);
  await page.context().close();
};

cases['phone 390: no sideways scroll, clean console, the phone cut of the clip and its poster'] = async ({ browser, base, h }) => {
  for (const slug of ALTS) {
    const page = await h.open(browser, base, '/' + slug + '/', 'phone');
    await page.waitForTimeout(300);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    h.assert(over <= 1, slug + ' sideways scroll ' + over + 'px');
    const v = await page.evaluate(() => { const v = document.querySelector('[data-alt-video]'); return { poster: v.getAttribute('poster'), w: v.width, h: v.height, m: v.parentNode.classList.contains('is-m') }; });
    h.assert(v.m && /-m\.webp$/.test(v.poster) && v.w === 480 && v.h === 600, slug + ' phone clip ' + JSON.stringify(v));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* ---------- The showcase sections (Expert clips, everything it does, made in the app, one photo in nine looks) ---------- */
cases['showcase sections: present, every tile links to a page that exists, images have alt and load lazily, videos lazy'] = async ({ h }) => {
  for (const slug of ALTS) {
    const c = site.comparisons.find((x) => x.id === slug);
    const html = read(slug);
    const bento = (html.match(/<li class="pg-bt pg-bt--[lwts]">/g) || []).length;
    h.assert(bento >= 18 && bento <= 30, slug + ' bento has 18 to 30 tiles: ' + bento);
    h.assert(html.includes('class="pg-sec pg-mk-sec"') && (html.match(/<li class="pg-mk-item">/g) || []).length === c.makers.length, slug + ' maker cards');
    if (c.looksTitle) h.assert((html.match(/<li class="pg-lk-t/g) || []).length === 9, slug + ' nine look tiles');
    if (slug === 'photoshop-alternative') h.assert((html.match(/<li class="pg-xp-item">/g) || []).length >= 2, slug + ' Expert mode clips');
    /* Every image below the hero is lazy, sized and has an alt attribute (decorative tiles use alt="" beside a visible name). */
    const body = html.slice(html.indexOf('pg-cmp-title'));
    for (const m of body.matchAll(/<img\b[^>]*>/g)) {
      const t = m[0];
      h.assert(/\salt="[^"]*"/.test(t), slug + ' img has alt: ' + t.slice(0, 120));
      h.assert(/\sloading="lazy"/.test(t), slug + ' img is lazy: ' + t.slice(0, 120));
      h.assert(/\swidth="\d+" height="\d+"/.test(t), slug + ' img has width and height: ' + t.slice(0, 120));
    }
    for (const m of html.matchAll(/<img\b[^>]*class="pg-mk|<li class="pg-mk-item"><a[^>]*><img\b[^>]*>/g)) h.assert(!/alt=""/.test(m[0]), slug + ' maker card picture has a real description');
    for (const m of html.matchAll(/<li class="pg-lk-t[^"]*"[^>]*><a[^>]*><img\b[^>]*>/g)) h.assert(!/alt=""/.test(m[0]), slug + ' look tile has a real description');
    /* Showcase videos: muted, inline, loop, no poster or bytes until near the screen, no autoplay attribute, labelled. */
    const lz = html.match(/<video[^>]*data-lz-video[^>]*>/g) || [];
    h.assert(lz.length >= (slug === 'photoshop-alternative' ? 3 : 1), slug + ' showcase videos: ' + lz.length);
    lz.forEach((v) => {
      ['muted', 'playsinline', 'loop', 'preload="none"'].forEach((a) => h.assert(v.includes(' ' + a), slug + ' lazy video ' + a));
      h.assert(!/\sautoplay\b/.test(v) && !/\sposter=/.test(v) && /\saria-label="[^"]{20,}"/.test(v), slug + ' lazy video: no autoplay, no eager poster, a label');
    });
    /* Every new picture and clip is small. */
    for (const m of body.matchAll(/(?:src|data-poster)="\.\.\/(assets\/(?:photos\/pages\/alt|media\/pages)\/[^"]+)"/g)) {
      const f = path.join(ROOT, m[1]);
      h.assert(fs.existsSync(f), m[1] + ' exists');
      h.assert(fs.statSync(f).size < (/\.(webm|mp4)$/.test(f) ? 1.5 * 1024 * 1024 : 140 * 1024), m[1] + ' is small: ' + fs.statSync(f).size);
    }
  }
};

cases['showcase: nothing loads a video before scrolling, a clip plays near the screen, reduced motion keeps them still'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/photoshop-alternative/', 'desktop');
  const vids = [];
  page.on('request', (r) => { if (/clip-alt-xp|clip-(cutout|edit|shadow|collage|sizes|studio|certificates|invoice|redact)\b/.test(r.url())) vids.push(r.url()); });
  await page.waitForTimeout(800);
  h.assert(!vids.filter((u) => /\.(webm|mp4)$/.test(u)).length, 'no showcase video requested before scrolling: ' + vids.join(', '));
  await page.evaluate(() => document.querySelector('.pg-xp').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => [...document.querySelectorAll('.pg-xp video')].some((v) => !v.paused), null, { timeout: 15000 });
  h.assert.noErrors(page);
  await page.context().close();
  const still = await h.open(browser, base, '/photoshop-alternative/', 'desktop', { reducedMotion: 'reduce' });
  await still.evaluate(() => document.querySelector('.pg-xp').scrollIntoView({ block: 'center' }));
  await still.waitForTimeout(1200);
  h.assert(await still.evaluate(() => [...document.querySelectorAll('[data-lz-video]')].every((v) => v.paused)), 'reduced motion: showcase clips stay still');
  const btn = still.locator('.pg-xp [data-lz-btn]').first();
  h.assert(await btn.isVisible(), 'reduced motion: a Play button on each Expert clip');
  await btn.click();
  await still.waitForFunction(() => !document.querySelector('.pg-xp video').paused, null, { timeout: 10000 });
  h.assert.noErrors(still);
  await still.context().close();
};

cases['phone 390: the showcase sections fit, the bento leaves no gaps, the look tiles line up'] = async ({ browser, base, h }) => {
  for (const slug of ALTS) {
    const page = await h.open(browser, base, '/' + slug + '/', 'phone');
    for (const sel of ['.pg-bento-sec', '.pg-mk-sec', '.pg-lk-sec', '.pg-xp']) {
      if (!(await page.locator(sel).count())) continue;
      await page.evaluate((s) => document.querySelector(s).scrollIntoView(), sel);
      await page.waitForTimeout(150);
    }
    const r = await page.evaluate(() => {
      const over = document.documentElement.scrollWidth - innerWidth;
      const wide = [...document.querySelectorAll('.pg-bento li, .pg-mk li, .pg-lk li, .pg-xp li')].filter((e) => { const b = e.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1; }).length;
      const ul = document.querySelector('.pg-bento'), u = ul.getBoundingClientRect(), cs = getComputedStyle(ul);
      const cols = cs.gridTemplateColumns.split(' ').length, gap = parseFloat(cs.columnGap), rowH = parseFloat(cs.gridAutoRows), cw = (u.width - gap * (cols - 1)) / cols;
      const cells = new Set(); let rows = 0;
      for (const li of ul.children) { const b = li.getBoundingClientRect(); const c0 = Math.round((b.left - u.left) / (cw + gap)), c1 = Math.round((b.right - u.left + gap) / (cw + gap)), r0 = Math.round((b.top - u.top) / (rowH + gap)), r1 = Math.round((b.bottom - u.top + gap) / (rowH + gap)); for (let y = r0; y < r1; y++) for (let x = c0; x < c1; x++) cells.add(y + ':' + x); rows = Math.max(rows, r1); }
      return { over, wide, holes: rows * cols - cells.size };
    });
    h.assert(r.over <= 1 && !r.wide, slug + ' no sideways overflow: ' + JSON.stringify(r));
    h.assert.equal(r.holes, 0, slug + ' bento holes on a phone');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;

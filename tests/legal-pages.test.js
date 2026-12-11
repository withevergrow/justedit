'use strict';
/* The privacy policy (/about/) and open-source licences (/licenses/) pages: clean console, the #install anchor other pages
   link to, every licence entry kept (60 table rows plus 4 sections without a table), the licence filter, and no sideways
   scroll at 390 px in light and dark. */
const cases = {};
const ORIGINALS = require('../assets/data/stock-local.json').images.some((im) => im.model === 'photo/pixabay');
const LICENCE_ROWS = 98 + (ORIGINALS ? 1 : 0);   /* 94 + the object remover's and photo enhancer's models (4); 92 + the lensfun lens database + the coding agent logos (2); 86 + Inter, YOLOS-tiny, all-MiniLM-L6-v2, the AI-made stock library and the collage photos (5); 59 + the Pixabay people photos and cut-outs + the text reader models (5) + the sharper classic data + the hero photograph (Pexels) + HEIC photo support (4) + the photo and PDF hub hero photos (Pexels) + the site faces LE Display and LE Text (2) + the hub section scenes (OpenAI renders and a Pixabay photo) + the footer meadow and the footer scene (2) + the LE Wordmark face + its sans alternate, kept after the 2026 rename + the design graphics drawn for JustEdit (4) + Evergrow Editorial + the AI service logos of the Powered by Evergrow strip + the Nappy photo collection */

async function openAt(browser, base, url, width, theme) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript((t) => { try { localStorage.setItem('le-theme', t); } catch (e) {} }, theme);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  return page;
}

['/about/', '/licenses/', '/terms/'].forEach((url) => {
  cases[url + ' loads clean and fits 390 px and 1440 px, light and dark'] = async ({ browser, base, h }) => {
    for (const theme of ['light', 'dark']) {
      for (const w of [390, 1440]) {
        const page = await openAt(browser, base, url, w, theme);
        h.assert(page.errors.length === 0, url + ' ' + theme + ' ' + w + ': console errors ' + JSON.stringify(page.errors));
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        h.assert(over <= 0, url + ' ' + theme + ' ' + w + ' scrolls sideways by ' + over + ' px');
        const r = await page.evaluate(() => ({ h1: document.querySelectorAll('h1').length, foot: document.documentElement.innerHTML.indexOf('BEGIN site footer') > 0, ld: [].map.call(document.querySelectorAll('script[type="application/ld+json"]'), (s) => JSON.parse(s.textContent)), canon: (document.querySelector('link[rel=canonical]') || {}).href }));
        h.assert.equal(r.h1, 1, 'one h1');
        h.assert(r.foot, 'shared footer markers kept');
        h.assert(r.canon === 'https://justedit.io' + url, 'canonical ' + r.canon);
        const types = JSON.stringify(r.ld);
        h.assert(/BreadcrumbList/.test(types), 'BreadcrumbList JSON-LD');
        await page.context().close();
      }
    }
  };
});

cases['/about/ keeps #install, the install steps, a dated policy and a table of contents'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, '/about/', 1440, 'light');
  const r = await page.evaluate(() => {
    const ins = document.getElementById('install');
    const toc = [].map.call(document.querySelectorAll('.le-toc-list a[href^="#"]'), (a) => a.getAttribute('href').slice(1));
    return {
      install: !!ins, steps: ins ? /Android[\s\S]*iPhone[\s\S]*Desktop/.test(ins.textContent) : false,
      tocOk: toc.length >= 8 && toc.every((id) => !!document.getElementById(id)), hasInstallInToc: toc.indexOf('install') >= 0,
      date: (document.querySelector('time[datetime="2026-12-10"]') || {}).textContent,
      ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'][0],
      proof: !!document.querySelector('a[href="../privacy-proof/"]'),
      stale: /33 utilities/.test(document.body.textContent)
    };
  });
  h.assert(r.install && r.steps, '#install with the three install steps');
  h.assert(r.tocOk && r.hasInstallInToc, 'every contents link has a target');
  h.assert(r.date === '10 December 2026', 'last updated date: ' + r.date);
  h.assert(r.ld['@type'] === 'AboutPage' && r.ld.dateModified === '2026-12-10', 'AboutPage JSON-LD: ' + JSON.stringify(r.ld));
  h.assert(r.proof, 'links to privacy proof');
  h.assert(!r.stale, 'no stale tool count');
  await page.context().close();
};

cases['/licenses/ keeps every entry and the filter narrows them'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, '/licenses/', 1440, 'light');
  const r = await page.evaluate(() => ({ rows: document.querySelectorAll('table tbody tr').length, secs: document.querySelectorAll('[data-lg-sec]').length, filter: !document.querySelector('[data-lg-filter]').hidden, libraw: !!document.querySelector('#libraw a[href*="LibRaw/LibRaw"]') }));
  h.assert.equal(r.rows, LICENCE_ROWS, 'every licence row from the old page is still there');
  h.assert.equal(r.secs, 14, 'all fourteen licence sections (13: the lensfun lens database, 14: the face model of the photo enhancer)');
  h.assert(r.filter && r.libraw, 'filter shown, RAW source offer kept');
  await page.click('[data-lg-fam="lgpl"]');
  let vis = await page.evaluate(() => [].filter.call(document.querySelectorAll('tbody tr'), (tr) => tr.offsetParent !== null).map((tr) => tr.querySelector('.lg-name').textContent));
  h.assert(vis.length === 3 && /LibRaw/.test(vis[0]) && vis.some((v) => /libheif/.test(v)) && vis.some((v) => /libde265/.test(v)), 'LGPL chip shows LibRaw, libheif and libde265 only: ' + JSON.stringify(vis));
  await page.click('[data-lg-fam=""]');
  await page.fill('[data-lg-q]', 'pdf.js');
  vis = await page.evaluate(() => [].filter.call(document.querySelectorAll('tbody tr'), (tr) => tr.offsetParent !== null).length);
  h.assert(vis >= 1 && vis < 10, 'search narrows the rows: ' + vis);
  await page.fill('[data-lg-q]', 'zzzz-nothing');
  h.assert(await page.isVisible('[data-lg-empty]'), 'empty state when nothing matches');
  await page.fill('[data-lg-q]', '');
  vis = await page.evaluate(() => [].filter.call(document.querySelectorAll('tbody tr'), (tr) => tr.offsetParent !== null).length);
  h.assert.equal(vis, LICENCE_ROWS, 'clearing the search shows everything');
  h.assert(page.errors.length === 0, 'console: ' + JSON.stringify(page.errors));
  await page.context().close();
};

cases['/licenses/ shows each size and fingerprint once, with the full sha256 one click away'] = async ({ browser, base, h }) => {
  const page = await openAt(browser, base, '/licenses/', 1440, 'light');
  const r = await page.evaluate(() => {
    const text = document.querySelector('.lg-doc').textContent;
    const full = [].map.call(document.querySelectorAll('[data-lg-copy]'), (b) => b.getAttribute('data-lg-copy'));
    return { inline: /d bytes|sha256 [0-9a-f]{64}/.test(text), full: full.length, ok: full.every((x) => /^[0-9a-f]{64}$/.test(x)),
      depth: (document.querySelector('#models').textContent.match(/9ed0b5ff/g) || []).length };
  });
  h.assert(!r.inline, 'no byte counts or full fingerprints left in the text');
  h.assert(r.full >= 10 && r.ok, 'copy buttons carry the full sha256: ' + r.full);
  h.assert.equal(r.depth, 1, 'the depth map fingerprint is shown once');
  await page.context().close();
};

cases['contents: the section in view is marked, and on a phone the list is a sticky menu'] = async ({ browser, base, h }) => {
  for (const url of ['/licenses/', '/about/']) {
    let page = await openAt(browser, base, url, 1440, 'light');
    const last = await page.$$eval('.le-toc-list a', (as) => as[as.length - 2].getAttribute('href'));
    await page.evaluate((id) => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById(id).scrollIntoView(); }, last.slice(1));
    await page.waitForTimeout(300);
    h.assert.equal(await page.evaluate(() => (document.querySelector('.le-toc-list a.is-on') || {}).getAttribute && document.querySelector('.le-toc-list a.is-on').getAttribute('href')), last, url + ' desktop marks ' + last);
    h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.le-toc')).position), 'sticky', url + ' desktop list is sticky');
    await page.context().close();
    page = await openAt(browser, base, url, 360, 'dark');
    h.assert(!(await page.evaluate(() => document.querySelector('[data-le-toc-box]').open)), url + ' phone menu starts folded');
    await page.click('[data-le-toc-box] > summary');
    await page.waitForTimeout(250);
    const pick = await page.$$eval('.le-toc-list a', (as) => as[2].getAttribute('href'));
    const fits = await page.evaluate(() => document.querySelector('.le-toc-panel').getBoundingClientRect().bottom <= innerHeight);
    h.assert(fits, url + ' phone menu fits the screen');
    await page.click('.le-toc-list a[href="' + pick + '"]');
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({ open: document.querySelector('[data-le-toc-box]').open, now: document.querySelector('[data-le-toc-now]').textContent, bar: document.querySelector('.le-toc').getBoundingClientRect().top }));
    h.assert(!r.open && r.now.length > 0, url + ' picking folds the menu and names the section: ' + JSON.stringify(r));
    h.assert(r.bar <= 70, url + ' the bar sticks under the header: ' + r.bar);
    await page.context().close();
  }
};

cases['hero: self-hosted photo, credited, and still under reduced motion'] = async ({ browser, base, h }) => {
  for (const rm of ['no-preference', 'reduce']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: rm });
    const page = await ctx.newPage();
    const external = [];
    page.on('request', (q) => { if (!q.url().startsWith(base)) external.push(q.url()); });
    await page.goto(base + '/licenses/', { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({ anim: getComputedStyle(document.querySelector('.le-fullhero-drift')).animationName, img: document.querySelector('.le-fullhero-media img').currentSrc, credit: !!document.querySelector('.le-fullhero-credit a[href*="pexels.com/photo/"]'), row: /Bruno Casttro/.test(document.getElementById('illustrations').textContent) }));
    h.assert(rm === 'reduce' ? r.anim === 'none' : r.anim !== 'none', rm + ': overlay animation ' + r.anim);
    h.assert(/legal-hero-leaves/.test(r.img), 'hero photo from this site: ' + r.img);
    h.assert(r.credit && r.row, 'photo credited in the hero and in the licence list');
    h.assert.equal(external.length, 0, 'no third-party requests: ' + external.join(', '));
    await ctx.close();
  }
};

cases['hero spans the window; contents groups fold to the one in view, open by hand, work by keyboard'] = async ({ browser, base, h }) => {
  for (const url of ['/licenses/', '/about/', '/terms/']) {
    for (const w of [1440, 360]) {
      const page = await openAt(browser, base, url, w, 'light');
      const r = await page.evaluate(() => { const e = document.querySelector('.le-fullhero').getBoundingClientRect(); return { left: e.left, width: e.width, cw: document.documentElement.clientWidth, drift: !!document.querySelector('.le-fullhero .le-fullhero-drift') }; });
      h.assert(r.left === 0 && Math.abs(r.width - r.cw) < 1 && r.drift, url + ' ' + w + ': hero full width with the overlay ' + JSON.stringify(r));
      await page.context().close();
    }
    const page = await openAt(browser, base, url, 1440, 'light');
    const state = () => page.evaluate(() => [].map.call(document.querySelectorAll('[data-le-toc-group]'), (g) => g.querySelector('.le-toc-g').getAttribute('aria-expanded') === 'true'));
    const nums = await page.$$eval('.le-toc-list a', (as) => as.map((a) => [a.querySelector('.le-toc-num') && a.querySelector('.le-toc-num').textContent, !!a.querySelector('svg')]));
    h.assert(nums.every((x, i) => x[0] === String(i + 1).padStart(2, '0') && x[1]), url + ': every item numbered with an icon ' + JSON.stringify(nums));
    let st = await state();
    h.assert(st[0] && st.slice(1).every((x) => !x), url + ': at the top only the first group is open ' + JSON.stringify(st));
    const last = await page.$$eval('.le-toc-list a', (as) => as[as.length - 1].getAttribute('href').slice(1));
    await page.evaluate((id) => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById(id).scrollIntoView(); }, last);
    await page.waitForTimeout(400);
    st = await state();
    h.assert(!st[0] && st[st.length - 1], url + ': the open group follows the scroll ' + JSON.stringify(st));
    /* Open the first group by keyboard; it stays open while the reader is elsewhere. */
    await page.focus('[data-le-toc-group] .le-toc-g');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const tabbable = await page.evaluate(() => getComputedStyle(document.querySelector('[data-le-toc-group] .le-toc-fold')).visibility);
    await page.evaluate(() => window.scrollBy(0, -200));
    await page.waitForTimeout(300);
    st = await state();
    const cur = await page.evaluate(() => { const on = document.querySelector('.le-toc-list a.is-on'); return [].indexOf.call(document.querySelectorAll('[data-le-toc-group]'), on.closest('[data-le-toc-group]')); });
    h.assert(st[0] && st[cur] && st.filter(Boolean).length === (cur === 0 ? 1 : 2) && tabbable === 'visible', url + ': a group opened by hand stays open beside the current one ' + JSON.stringify(st) + ' current ' + cur);
    const hiddenFold = await page.evaluate(() => { const g = [].find.call(document.querySelectorAll('[data-le-toc-group]'), (x) => x.querySelector('.le-toc-g').getAttribute('aria-expanded') === 'false'); return g ? getComputedStyle(g.querySelector('.le-toc-fold')).visibility : 'hidden'; });
    h.assert.equal(hiddenFold, 'hidden', url + ': a folded list is out of the tab order');
    await page.context().close();
  }
};

/* The privacy policy and terms: the sections kept, the facts the code backs, Evergrow's contacts, no owner placeholders left,
   no em dashes, and the links from the footer and the install sheets. */
cases['privacy policy and terms: sections, facts, contacts, plain punctuation and links'] = async ({ browser, base, h }) => {
  let page = await openAt(browser, base, '/about/', 1440, 'light');
  let r = await page.evaluate(() => ({
    ids: ['short', 'who', 'on-device', 'not-collected', 'online', 'logs', 'storage', 'permissions', 'agents', 'bases', 'rights', 'india', 'children', 'offline', 'install', 'tools', 'verify', 'changes', 'contact'].filter((id) => !document.getElementById(id)),
    text: document.querySelector('.lg-doc').textContent,
    ph: document.querySelectorAll('.lg-ph').length,
    foot: document.querySelectorAll('footer a[href="../terms/"]').length === 1 && !!document.querySelector('.lh-fb-links a[href="../terms/"]'),
    em: /\u2014/.test(document.body.innerText)
  }));
  h.assert(!r.ids.length, 'policy sections missing: ' + r.ids.join(', '));
  ['Iconify', 'Openverse', 'Unsplash', 'Wikimedia Commons', 'Nominatim', 'Photon', 'OpenFreeMap', 'Hugging Face', '90 days', 'nature', 'Grievance Officer', 'Data Protection Board of India', '127.0.0.1', 'open source project maintained by Evergrow', '180 days', 'legal@withevergrow.com', 'Soumya Swaraj', 'soumya@withevergrow.com'].forEach((w) => h.assert(r.text.indexOf(w) >= 0, 'policy mentions ' + w));
  h.assert.equal(r.ph, 0, 'no placeholders left in the policy');
  h.assert(r.foot, 'the footer links to the terms once, in the bottom bar');
  h.assert(!r.em, 'no em dashes on the policy page');
  await page.context().close();
  page = await openAt(browser, base, '/terms/', 1440, 'light');
  r = await page.evaluate(() => ({
    ids: ['agreement', 'licence', 'content', 'use', 'third-party', 'services', 'documents', 'warranty', 'liability', 'changes', 'contact'].filter((id) => !document.getElementById(id)),
    ph: document.querySelectorAll('.lg-ph').length,
    lic: !!document.querySelector('.lg-doc a[href="../licenses/"]'), pol: !!document.querySelector('.lg-doc a[href="../about/"]'),
    text: document.querySelector('.lg-doc').textContent,
    ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'][0],
    em: /\u2014/.test(document.body.innerText)
  }));
  h.assert(!r.ids.length, 'terms sections missing: ' + r.ids.join(', '));
  h.assert.equal(r.ph, 0, 'no placeholders left in the terms');
  h.assert(r.lic && r.pol, 'terms link to the licences and the policy');
  h.assert(/Evergrow is not liable for any loss/.test(r.text) && /as is/.test(r.text) && /MIT licence/.test(r.text), 'no warranty, no liability, MIT code');
  h.assert(r.ld['@type'] === 'WebPage' && r.ld.dateModified === '2026-12-08', 'terms JSON-LD');
  h.assert(!r.em, 'no em dashes on the terms page');
  await page.context().close();
  /* The install chooser links both. */
  page = await openAt(browser, base, '/tools/', 1440, 'light');
  await page.waitForFunction(() => window.LEPwa && typeof window.LEPwa.openChooser === 'function', null, { timeout: 15000 });
  await page.evaluate(() => window.LEPwa.openChooser());
  await page.waitForSelector('.lp-legal', { timeout: 15000 });
  const legal = await page.$$eval('.lp-legal a', (as) => as.map((a) => a.getAttribute('href')));
  h.assert(legal.some((x) => /terms\/$/.test(x)) && legal.some((x) => /about\/$/.test(x)), 'install sheet links terms and privacy: ' + JSON.stringify(legal));
  await page.context().close();
};

module.exports = cases;

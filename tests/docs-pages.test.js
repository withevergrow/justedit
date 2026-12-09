'use strict';
/* The format and agent guides as web pages (/docs/ and /docs/<slug>/, scripts/build-docs.js): every page is written and up to
   date, the raw .md files are still served at their old addresses, the page chrome follows the house rules, the contents
   links land on their sections, and the Copy buttons copy. */
const fs = require('fs');
const path = require('path');
const cases = {};
const ROOT = path.join(__dirname, '..');
const DOCS = require('../scripts/build-docs.js');

const htmlOf = (u) => fs.readFileSync(path.join(ROOT, u, 'index.html'), 'utf8');
/* The page chrome: everything in <main> except the rendered guide (.dp-body) and the agent brief (both come from the .md). */
const chromeOf = (html) => {
  const main = html.slice(html.indexOf('<main'), html.indexOf('<!-- BEGIN site footer -->'));
  const a = main.indexOf('<div class="dp-body">'), b = main.lastIndexOf('<p class="hc-privacy">');
  return (a > 0 && b > a ? main.slice(0, a) + main.slice(b) : main).replace(/<pre[\s\S]*?<\/pre>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
};

cases['build: every page is written and matches its .md, only public guides are pages'] = async ({ h }) => {
  const stale = [];
  for (const u of DOCS.pages()) if (!fs.existsSync(path.join(ROOT, u, 'index.html'))) stale.push(u + ' missing');
  h.assert.equal(stale.length, 0, stale.join(' | ') + ' (run node scripts/build-docs.js)');
  h.assert(DOCS.pages().length >= 9, 'the index and at least eight guides');
  const deploy = fs.readFileSync(path.join(ROOT, 'scripts/deploy.sh'), 'utf8');
  const pub = ((deploy.match(/PUBLIC_DOCS=\(([^)]*)\)/) || [])[1] || '').split(/\s+/).filter(Boolean);
  for (const d of DOCS.DOCS) {
    h.assert(pub.includes(d.file.replace(/\.md$/, '')), d.file + ' is a published guide (deploy.sh PUBLIC_DOCS)');
    h.assert(!/HANDOVER|HANDOFF|DEPLOY|ROADMAP/.test(d.file), d.file + ' is not a private note');
  }
  for (const slug of ['format-workflow', 'format-design', 'format-brand', 'format-pdf-workflow', 'design-as-code', 'agent-guide', 'agent-setup', 'agent-cli']) {
    h.assert(DOCS.pages().includes('docs/' + slug + '/'), slug + ' has a page');
  }
  /* The generator is the only writer: a rebuild changes nothing. */
  const before = DOCS.pages().map((u) => htmlOf(u));
  const r = DOCS.build({ quiet: true });
  h.assert.equal(r.changed, 0, 'the committed pages are out of date (run node scripts/build-docs.js)');
  DOCS.pages().forEach((u, i) => h.assert.equal(htmlOf(u), before[i], u + ' unchanged by a rebuild'));
  h.assert(/build-docs\.js'\)\.pages\(\)/.test(fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8')), 'build.js lists the docs pages in the sitemap');
  h.assert(/DOC_PAGES/.test(deploy) && /build-docs\.js'\)\.pages\(\)/.test(deploy), 'deploy.sh uploads the docs pages');
};

cases['pages: one h1, the privacy line, no dashes or icon-only buttons in the chrome, links resolve, a For AI agents box'] = async ({ h }) => {
  const bad = [];
  for (const u of DOCS.pages()) {
    const html = htmlOf(u), dir = path.join(ROOT, u), chrome = chromeOf(html);
    const main = html.slice(html.indexOf('<main'), html.indexOf('<!-- BEGIN site footer -->'));
    if ((main.match(/<h1\b/g) || []).length !== 1) bad.push(u + ': needs exactly one h1');
    if (/—|–/.test(chrome.replace(/<[^>]+>/g, ' '))) bad.push(u + ': an em or en dash in the page chrome');
    if (/—|–/.test((html.match(/<title>[^<]*<\/title>|<meta name="description"[^>]*>/g) || []).join(' '))) bad.push(u + ': a dash in the title or description');
    if (main.indexOf('Works offline. Your bills, IDs, and photos never leave your device.') < 0) bad.push(u + ': the privacy line is missing or reworded');
    for (const b of main.match(/<button\b[\s\S]*?<\/button>/g) || []) if (!b.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim()) bad.push(u + ': a button without a label');
    if (/<script(?![^>]*\b(src|type="application\/ld\+json")\b)[^>]*>[\s\S]*?<(img|iframe)/.test(main)) bad.push(u + ': raw HTML from a guide');
    const refs = (main.match(/href="([^"#?]+)[^"]*"/g) || []).map((m) => m.slice(6, -1).split(/[?#]/)[0]);
    for (const r of refs) {
      if (/^(https?:|mailto:)/.test(r) || !r) continue;
      const file = path.resolve(dir, r);
      const ok = fs.existsSync(file) && (fs.statSync(file).isFile() || fs.existsSync(path.join(file, 'index.html')));
      if (!ok) bad.push(u + ': broken link ' + r);
    }
  }
  for (const d of DOCS.DOCS) {
    const html = htmlOf('docs/' + d.slug + '/');
    if (!/<section class="dp-agent"[\s\S]*?id="for-ai-agents"/.test(html)) bad.push(d.slug + ': no For AI agents box');
    if (html.indexOf('href="../' + d.file + '" download="' + d.file + '"') < 0) bad.push(d.slug + ': no Download the .md link');
    if (html.indexOf('https://justedit.io/docs/' + d.file) < 0) bad.push(d.slug + ': the brief does not name the raw .md');
    if (html.indexOf('<a href="../' + d.slug + '/" aria-current="page">') < 0) bad.push(d.slug + ': the docs list does not mark this page');
  }
  /* Format briefs carry the smallest valid file and a way to check it. */
  for (const d of DOCS.DOCS.filter((x) => x.group === 'formats')) {
    const brief = d.brief.join('\n');
    if (!/"format": "justedit-/.test(brief)) bad.push(d.slug + ': the brief has no example');
    if (!/Check it/.test(brief) || !/Rules:/.test(brief)) bad.push(d.slug + ': the brief has no rules or check');
  }
  h.assert.equal(bad.length, 0, bad.slice(0, 8).join(' | '));
};

cases['links: the site points people at the pages, agents keep the .md'] = async ({ h }) => {
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/site.json'), 'utf8'));
  const launches = (site.entries || []).map((e) => e.launch || '');
  h.assert(!launches.some((l) => /^docs\/FORMAT-[A-Z-]+\.md$/.test(l)), 'no site card opens a raw format .md');
  h.assert(launches.includes('docs/format-workflow/') && launches.includes('docs/format-design/'), 'the format cards open the pages');
  const hub = htmlOf('ai-agents');
  h.assert(/href="\.\.\/docs\/format-workflow\/"/.test(hub) && !/href="\.\.\/docs\/FORMAT-WORKFLOW\.md"/.test(hub), 'For AI agents links the recipe format page');
  const llms = fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8');
  h.assert(/docs\/FORMAT-WORKFLOW\.md/.test(llms) && /justedit\.io\/docs\/\)/.test(llms), 'llms.txt keeps the .md and names the docs pages');
};

cases['served: pages and the raw .md answer, the docs home lists every guide'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  for (const u of DOCS.pages()) {
    const r = await ctx.request.get(base + '/' + u);
    h.assert.equal(r.status(), 200, u + ' answers');
  }
  for (const d of DOCS.DOCS) {
    const r = await ctx.request.get(base + '/docs/' + d.file);
    h.assert.equal(r.status(), 200, d.file + ' is still served at its old address');
    h.assert(/^# /.test(await r.text()), d.file + ' is the raw Markdown');
  }
  await ctx.close();
  const page = await h.open(browser, base, '/docs/', 'desktop');
  h.assert.noErrors(page);
  h.assert.equal(await page.locator('.dp-card').count(), DOCS.DOCS.length, 'a card per guide');
  h.assert.equal(await page.locator('.dp-group h2').allTextContents().then((t) => t.slice(0, 2).join('|')), 'Formats|For AI agents', 'grouped as Formats and For AI agents');
  h.assert(await h.noOverflow(page), 'the docs home scrolls sideways');
  await page.context().close();
};

cases['format page: contents anchors land on their sections, Copy copies, phones fold the contents'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/docs/format-workflow/', vp, { permissions: ['clipboard-read', 'clipboard-write'] });
    h.assert.noErrors(page);
    h.assert(await h.noOverflow(page), vp + ': the page scrolls sideways');
    /* Every contents link names a heading that exists, once. */
    const toc = await page.evaluate(() => [...document.querySelectorAll('[data-dp-toc-list] a')].map((a) => {
      const id = decodeURIComponent(a.getAttribute('href').slice(1));
      return { id, n: document.querySelectorAll('[id="' + id + '"]').length };
    }));
    h.assert(toc.length >= 10, 'the contents list the sections: ' + toc.length);
    h.assert.equal(toc.filter((x) => x.n !== 1).map((x) => x.id).join(','), '', 'every contents link has exactly one target');
    h.assert(toc.some((x) => x.id === 'for-ai-agents') && toc.some((x) => x.id === 'top-level-fields'), 'the agent box and the spec sections are listed');
    if (vp === 'phone') {
      h.assert(!(await page.isVisible('.dp-toc-body')), 'the contents are folded on a phone');
      await page.click('[data-dp-toc-toggle]');
      h.assert(await page.isVisible('.dp-toc-body'), 'On this page opens the contents');
      h.assert.equal(await page.getAttribute('[data-dp-toc-toggle]', 'aria-expanded'), 'true', 'the button says it is open');
    } else {
      h.assert.equal(await page.locator('.dp-toc').evaluate((e) => getComputedStyle(e).position), 'sticky', 'the contents stay in view on desktop');
    }
    await page.click('[data-dp-toc-list] a[href="#what-importers-reject"]');
    await page.waitForFunction(() => location.hash === '#what-importers-reject');
    await page.waitForTimeout(200);
    const top = await page.locator('#what-importers-reject').evaluate((e) => e.getBoundingClientRect().top);
    h.assert(top >= 0 && top < 300, vp + ': the section is at the top of the screen (' + Math.round(top) + ')');
    if (vp === 'phone') h.assert(!(await page.isVisible('.dp-toc-body')), 'picking a section folds the contents again');
    /* Each heading carries its own anchor link. */
    h.assert.equal(await page.locator('#top-level-fields a.dp-anchor').getAttribute('href'), '#top-level-fields', 'headings have anchor links');
    /* The agent brief and a code block copy their text. */
    const brief = page.locator('.dp-brief [data-dp-copy]');
    await brief.click();
    await page.waitForFunction(() => /Copied/.test(document.querySelector('.dp-brief [data-dp-copy]').textContent));
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    h.assert(/"format": "justedit-recipe"/.test(copied) && /FORMAT-WORKFLOW\.md/.test(copied), 'the brief is copied');
    const code = page.locator('.dp-body .dp-code [data-dp-copy]').first();
    await code.scrollIntoViewIfNeeded();
    await code.click();
    const copied2 = await page.evaluate(() => navigator.clipboard.readText());
    const shown = await page.locator('.dp-body .dp-code code').first().textContent();
    h.assert.equal(copied2.replace(/\r\n/g, '\n'), shown, 'a code block copies exactly its text');   /* Windows' clipboard writes CRLF */
    h.assert.equal(await page.locator('.dp-body table').count() > 0 && await page.locator('.dp-body .dp-table > table').count(), await page.locator('.dp-body table').count(), 'every table sits in its scroll box');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;

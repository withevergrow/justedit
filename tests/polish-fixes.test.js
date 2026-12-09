'use strict';
/* Small site fixes found in the audit: search finds "heic", the help search ring sits on its pill, the offline and 404 pages
   always offer a way home, the agent pages list the unpublished npm option last, the merge note is honest before merging,
   the document maker's Back is labelled and its "i" badges stay off small buttons, and the wordmark's red reads at AA. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const cases = {};

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

cases['search finds "heic", "heif" and the popular shrink words'] = async ({ h }) => {
  const F = require('../assets/js/le-find.js');
  const ix = F.index(JSON.parse(read('assets/data/apps.json')));
  const top = (q) => F.search(ix, q, { limit: 6 }).items.map((e) => e.href);
  ['heic', 'heif', 'heic to jpg'].forEach((q) => h.assert(top(q).includes('image-converter/'), q + ' finds the image converter: ' + top(q)));
  ['shrink pdf', 'make pdf smaller', 'reduce pdf size'].forEach((q) => h.assert(top(q).includes('compress-pdf/'), q + ' finds compress pdf: ' + top(q)));
  h.assert(top('reduce size').includes('image-compressor/'), 'reduce size finds the image compressor');
};

cases['404 and offline pages always give a way home'] = async ({ h }) => {
  const nf = read('404.html');
  ['href="/"', 'href="/studio/"', 'href="/pdf-studio/"'].forEach((a) => h.assert(nf.includes(a), '404 links ' + a));
  const off = read('offline.html');
  h.assert(off.includes('id="le-off-lead"') && off.includes("getAttribute('href')!=='/'"), 'offline keeps the Home link and rewords the lead when nothing is saved');
  h.assert(read('scripts/build.js').includes('le-off-lead'), 'the generator holds the same change');
};

cases['agent pages list the scoped npm option after the repository option'] = async ({ h }) => {
  ['ai-agents', 'agent-cli'].forEach((p) => {   /* agent-mode/ now redirects to agents.justedit.io */
    const html = read(p + '/index.html');
    const c = html.indexOf('name="las-mode" value="clone"'), n = html.indexOf('name="las-mode" value="npm"');
    h.assert(c > 0 && n > c, p + ': the repository copy comes before the npm package');
    h.assert(html.includes('npm package <small>(@withevergrow/justedit)</small>'), p + ': npm shows the scoped package');
  });
};

cases['merge PDF says "Read on this device." until it has merged'] = async ({ h }) => {
  const html = read('merge-pdf/index.html');
  h.assert(html.includes('id="privNote">Read on this device.</p>'), 'initial note');
  h.assert(html.includes("$('#privNote').textContent = 'Read and merged on this device.'"), 'note changes after the merge');
};

cases['the wordmark red reads at 4.5:1 on the light canvas'] = async ({ h }) => {
  const css = read('assets/css/app.css');
  const m = /:root \{ --le-wm-ink: var\(--ink\); --le-wm-a: (#\w{6}); --le-wm-b: (#\w{6}); \}/.exec(css);
  h.assert(m, 'the wordmark tokens');
  /* Since the JustEdit rebrand the words are ink and the two colours only paint the dot after them (decoration), so
     the words read at the ink's contrast and the dot's leading colour still reaches AA. */
  h.assert(/\.le-wordmark \{[^}]*color: var\(--le-wm-ink\)/.test(css), 'the words use the ink token');
  ['#FFFFFF', '#F8F9FA', '#F1F3F5'].forEach((bg) => { h.assert(contrast(m[1], bg) >= 4.5, m[1] + ' on ' + bg); });
};

cases['help search: the focus ring is on the pill, not a square on the field'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/help/', 'desktop');
  await page.focus('.hc-search input');
  const r = await page.evaluate(() => ({ pill: getComputedStyle(document.querySelector('.hc-search')).boxShadow, field: getComputedStyle(document.querySelector('.hc-search input')).boxShadow }));
  h.assert(r.pill && r.pill !== 'none', 'the pill shows a ring');
  h.assert.equal(r.field, 'none', 'the field inside shows none');
  await page.close();
};

cases['document maker: Back is labelled and no "i" badge sits on a small button (phone)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=documents&kind=invoice', 'phone');
  await page.waitForSelector('.pdm-work:not([hidden]) .pdm-close');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({
    back: document.querySelector('.pdm-close').textContent.trim(),
    bad: [...document.querySelectorAll('.pdm-work :is(.btn, .seg button, .pdm-foot-acts button) > .le-help-i.is-corner')].filter((i) => getComputedStyle(i).display !== 'none').length
  }));
  h.assert.equal(r.back, 'Back');
  h.assert.equal(r.bad, 0, 'corner badges hidden on buttons');
  await page.close();
};

module.exports = cases;

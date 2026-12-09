'use strict';
/* The live site sends a Content-Security-Policy without 'unsafe-eval' (infra/cloudformation/justedit.json), but the local
   server sends none, so code that builds functions from text passed every other test and then hung on the live site
   (saving a PDF with added text waited forever on the font decoder). These cases put the production policy on every page
   the test server sends, then run the paths that need the font decoder. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const cases = {};

function productionPolicy() {
  const t = fs.readFileSync(path.join(ROOT, 'infra/cloudformation/justedit.json'), 'utf8');
  const m = t.match(/"ContentSecurityPolicy":\s*"([^"]+)"/);
  if (!m) throw new Error('no ContentSecurityPolicy in infra/cloudformation/justedit.json');
  return m[1];
}

async function openWithPolicy(browser, base, url) {
  const csp = productionPolicy();
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.violations = [];
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) page.violations.push(m.text()); });
  await page.route((u) => u.origin === new URL(base).origin, async (route) => {
    const r = await route.fetch();
    const headers = Object.assign({}, r.headers());
    if (/text\/html/.test(headers['content-type'] || '')) { headers['content-security-policy'] = csp; page.policyApplied = (page.policyApplied || 0) + 1; }
    await route.fulfill({ response: r, headers });
  });
  await page.goto(base + url, { waitUntil: 'load' });
  return page;
}

cases['the production policy is on the page and has no unsafe-eval'] = async ({ browser, base, h }) => {
  const page = await openWithPolicy(browser, base, '/pdf-studio/');
  h.assert(page.policyApplied >= 1, 'the production policy was not put on the page, so the cases below would prove nothing');
  h.assert(!/'unsafe-eval'/.test(productionPolicy()), 'the production policy allows unsafe-eval, so these cases no longer test it');
  /* Scripts Playwright runs get past the policy, so it cannot be probed from here; without the decoder fix the next two
     cases time out, which is the proof that the policy is enforced. */
};

cases['the font decoder turns a woff2 font into TrueType under the production policy'] = async ({ browser, base, h }) => {
  const page = await openWithPolicy(browser, base, '/pdf-studio/');
  const r = await page.evaluate(async () => {
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/vendor/woff2-decompress.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    const f = new Uint8Array(await (await fetch('/assets/fonts/inter-latin.woff2')).arrayBuffer());
    const out = await Promise.race([window.LEWoff2Decompress(f), new Promise((res) => setTimeout(() => res(null), 20000))]);
    return out ? { bytes: out.length, head: Array.from(out.slice(0, 4)) } : null;
  });
  h.assert(r, 'the decoder never finished');
  h.assert.equal(r.head.join(','), '0,1,0,0', 'TrueType header');
  h.assert(r.bytes > 50000, 'a whole font: ' + r.bytes);
  h.assert.equal(page.violations.join(' '), '', 'no policy violations');
};

cases['a text document converts to a PDF with real text under the production policy'] = async ({ browser, base, h }) => {
  const page = await openWithPolicy(browser, base, '/convert-to-pdf/');
  if (!(await page.evaluate(() => !!(window.LE && LE.convert)))) await page.addScriptTag({ url: '/assets/js/le-convert.js' });
  const r = await page.evaluate(async () => {
    const f = new File(['Hello from a plain text file.\nA second line.'], 'note.txt', { type: 'text/plain' });
    const done = LE.convert.toPDF(f, { output: 'text' }).then((x) => ({ pages: x.pageCount, bytes: x.bytes.length }), (e) => ({ error: String(e && e.message || e) }));
    return Promise.race([done, new Promise((res) => setTimeout(() => res({ error: 'timed out' }), 30000))]);
  });
  h.assert(r.pages >= 1, JSON.stringify(r));
  h.assert.equal(page.violations.join(' '), '', 'no policy violations');
};

module.exports = cases;

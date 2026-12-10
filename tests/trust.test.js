'use strict';
/* "What are you making?" (assets/js/le-start.js, the studio's first-run tiles in le-studio-lazy.js, the home page tiles)
   and Private by design (assets/js/le-trust.js, le-trust-brief.js, the recorder in app.js, /privacy-proof/, /it-teams/,
   scripts/build-it-kit.js). */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const brief = require('../assets/js/le-trust-brief.js');

const cases = {};
const close = (page) => page.context().close().catch(() => {});
const waitTrust = (page) => page.waitForFunction(() => window.LE && LE.trust && LE.trustBrief, null, { timeout: 20000 });
const studioReady = (page) => page.waitForFunction(() => window.LEStudio && LEStudio.scene && document.querySelector('.sh-search input'), null, { timeout: 20000 });
/* A page with the background warm-up and the storage housekeeping off, so the only requests are the ones a case makes. */
async function openQuiet(browser, base, h, url, vp) {
  const v = h.VIEWPORTS[vp || 'desktop'];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light' });
  await ctx.addInitScript(() => { window.LE_LOAD_NO_WARM = true; try { localStorage.setItem('le-pwa', JSON.stringify({ enforcedAt: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  return page;
}
const pdfReady = (page) => page.waitForFunction(() => document.body.classList.contains('ps-ready'), null, { timeout: 20000 });

/* ---------- The first screen ---------- */
cases['first screen: the studio home replaces the first-run tiles; the header Start button still opens the chooser'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/studio/', vp);
    await studioReady(page);
    h.assert(!(await page.$('.ls-first')), 'no first-run section: the studio home replaced it');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll on the home');
    /* WP1: the header has no Start button any more; "What are you making?" is in the app menu (its module loads then). */
    await page.click('.sx-file-btn'); await page.click('#sx-pop [data-cmd="startChooser"]');
    await page.waitForSelector('.ls-dlg[open] .ls-tile');
    h.assert.equal(await page.$$eval('.ls-dlg[open] .ls-tile', (n) => n.length), 8, 'Start opens the eight tiles');
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll with the chooser open');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.ls-dlg[open]'));
    h.assert.noErrors(page);
    await close(page);
  }
};

cases['first screen: not shown when the studio opens on a deep link or a job'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?start=class');
  await studioReady(page);
  await page.waitForSelector('.ls-dlg[open][data-job="class"]', { timeout: 20000 });
  h.assert(!(await page.$('.ls-first')), 'a job link does not also show the first screen');
  h.assert(!/start=/.test(await page.evaluate(() => location.search)), 'the start parameter is removed from the address');
  h.assert.noErrors(page);
  await close(page);
};

/* ---------- Tiles: the same everywhere, each to the right place ---------- */
cases['tiles: home, studio first-run and the chooser list the same jobs, each linking to its studio'] = async ({ browser, base, h }) => {
  const home = await h.open(browser, base, '/');
  const homeTiles = await home.$$eval('.hp-make [data-start-job]', (n) => n.map((a) => [a.getAttribute('data-start-job'), a.getAttribute('href'), a.querySelector('b').textContent]));
  h.assert(await h.noOverflow(home), 'home: no sideways scroll');
  h.assert.noErrors(home);
  await close(home);
  const page = await h.open(browser, base, '/studio/');
  await studioReady(page);
  await h.need(page, 'start');
  const data = await page.evaluate(() => ({ lazy: LE.startTiles.map((t) => [t[0], t[1], t[2], t[3]]), mod: LE.start.TILES, urls: LE.start.TILES.map((t) => LE.start.jobUrl(t[0])) }));
  h.assert.equal(JSON.stringify(data.lazy), JSON.stringify(data.mod), 'the studio first-run tiles match le-start.js');
  h.assert.equal(homeTiles.length, 8, 'eight tiles on the home page');
  homeTiles.forEach((t, i) => {
    const m = data.mod[i];
    h.assert.equal(t[0], m[0], 'home tile ' + i + ' id');
    h.assert.equal(t[2], m[2], 'home tile ' + i + ' title');
    h.assert.equal(t[1], (m[1] === 'pdf' ? 'pdf-studio/' : 'studio/') + '?start=' + m[0], 'home tile ' + i + ' links to its studio');
  });
  /* The studio home finds all eight jobs by name (its search), which replaced the first-run tiles. */
  const found = await page.evaluate(() => LE.startTiles.map((t) => LE.home.search(t[2]).some((r) => r.type === 'job' && r.title === t[2])));
  h.assert(found.every(Boolean), 'the home search finds every job: ' + found);
  h.assert.noErrors(page);
  await close(page);
};

cases['tiles: each job opens its start screen with 2 or 3 steps; unknown ids fall back to the chooser'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/');
  await studioReady(page);
  await h.need(page, 'start');
  const jobs = await page.evaluate(() => LE.start.JOBS.map((j) => ({ id: j.id, app: j.app, steps: j.steps.length })));
  for (const j of jobs) {
    h.assert(j.steps >= 2 && j.steps <= 3, j.id + ': 2 or 3 steps');
    if (j.app !== 'design') continue;
    await page.evaluate((id) => LE.start.job(id), j.id);
    await page.waitForSelector('.ls-dlg[open][data-job="' + j.id + '"] .ls-step');
    h.assert.equal(await page.$$eval('.ls-dlg[open] .ls-step', (n) => n.length), j.steps, j.id + ': steps drawn');
  }
  /* The wedding job shows template previews from its category. */
  await page.evaluate(() => LE.start.job('wedding'));
  await page.waitForSelector('.ls-dlg[open] .ls-tpl-card img', { timeout: 20000 });
  h.assert(await page.$$eval('.ls-dlg[open] .ls-tpl-card', (n) => n.length) >= 3, 'wedding templates are shown');
  /* An unknown job: the chooser, with a note. */
  await page.evaluate(() => LE.start.job('no-such-job'));
  await page.waitForSelector('.ls-dlg[open] .ls-note');
  h.assert.equal(await page.$$eval('.ls-dlg[open] .ls-tile', (n) => n.length), 8, 'unknown job: the chooser instead');
  /* A job of the other studio navigates there (stubbed here). */
  const nav = await page.evaluate(() => { let to = null; LE.start._nav = (u) => { to = u; }; LE.start.job('legal'); LE.start._nav = null; return to; });
  h.assert(/pdf-studio\/\?start=legal$/.test(nav), 'a PDF job from the Design Studio opens the PDF Studio: ' + nav);
  await page.evaluate(() => LE.start.close());
  h.assert.noErrors(page);
  await close(page);
};

cases['tiles: actions open the right maker or templates, and a missing one falls back gracefully'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?start=class');
  await studioReady(page);
  await page.waitForSelector('.ls-dlg[open][data-job="class"] .ls-act');
  await page.click('.ls-dlg[open] .ls-act');
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form && LEStudioMakers.form(), null, { timeout: 20000 });
  h.assert(!(await page.$('.ls-dlg[open]')), 'the start screen closes when its action runs');
  h.assert.equal(await page.evaluate(() => { const f = LEStudioMakers.form(); return f && (f.id || (f.maker && f.maker.id) || (f.m && f.m.id)); }), 'certificate', 'the certificate maker opened');
  await page.evaluate(() => LEStudioMakers.close && LEStudioMakers.close());
  /* Resolution: a maker that does not exist falls back; with no fallback nothing runs and nothing throws. */
  const r = await page.evaluate(async () => ({
    ok: await LE.start.resolve({ maker: 'certificate' }),
    fb: await LE.start.resolve({ maker: 'no-such-maker', else: { templates: 'wedding' } }),
    none: await LE.start.resolve({ maker: 'no-such-maker' }),
    go: await LE.start.go({ maker: 'no-such-maker' }, LE.start.JOBS.filter((j) => j.id === 'class')[0])
  }));
  h.assert.equal(r.ok.used, 'primary', 'an existing maker is used as is');
  h.assert(r.fb.used === 'fallback' && r.fb.action.templates === 'wedding', 'a missing maker falls back to templates: ' + JSON.stringify(r.fb));
  h.assert(r.none === null && r.go.used === 'none', 'no fallback: nothing runs');
  /* Wedding set maker (built elsewhere): whichever exists here opens. */
  const has = await page.evaluate(async () => !!(await LE.start.resolve({ maker: 'weddingsuite' })));
  await page.evaluate(() => LE.start.job('wedding'));
  await page.waitForSelector('.ls-dlg[open][data-job="wedding"] .ls-act');
  await page.click('.ls-dlg[open] .ls-act');
  if (has) await page.waitForFunction(() => LEStudioMakers.form() , null, { timeout: 20000 });
  else {
    await page.waitForFunction(() => LEStudio.S.panel === 'design' && LE.templates && LE.templates.filter().cat === 'wedding', null, { timeout: 20000 });
  }
  h.assert.noErrors(page);
  await close(page);
};

cases['tiles: PDF jobs open their panels, and a panel that is not here falls back'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?start=legal');
  await pdfReady(page);
  await page.waitForSelector('.ls-dlg[open][data-job="legal"] .ls-step', { timeout: 20000 });
  h.assert(!/start=/.test(await page.evaluate(() => location.search)), 'the start parameter is removed');
  const r = await page.evaluate(async () => ({
    bates: !!PS.panels.bates, rb: await LE.start.resolve({ pdf: 'bates', else: { pdf: 'office', job: 'bundle' } }),
    edit: !!PS.panels.edittext, re: await LE.start.resolve({ pdf: 'edittext', else: { pdf: 'edit' } }),
    redact: await LE.start.resolve({ pdf: 'security', job: 'redact' })
  }));
  h.assert.equal(r.rb.used, r.bates ? 'primary' : 'fallback', 'Bates numbers: its own panel when present, else the bundle');
  h.assert.equal(r.re.used, r.edit ? 'primary' : 'fallback', 'Edit text: its own panel when present, else Edit');
  h.assert.equal(r.redact.used, 'primary', 'redaction exists');
  /* GST: a chip opens a tax invoice for India in Documents. */
  await page.evaluate(() => LE.start.job('gst'));
  await page.waitForSelector('.ls-dlg[open][data-job="gst"] .ls-chip');
  await page.click('.ls-dlg[open] .ls-chip');
  await page.waitForFunction(() => PS.docs3 && PS.docs3.state() && PS.docs3.state().doc, null, { timeout: 20000 });
  const doc = await page.evaluate(() => { const s = PS.docs3.state().doc; return { kind: s.kind, country: s.country || (s.seller && s.seller.country) }; });
  h.assert.equal(doc.kind, 'tax-invoice', 'a tax invoice opened');
  /* Unknown job id in the link: the chooser, never an error. */
  await page.goto(base + '/pdf-studio/?start=zzz', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ls-dlg[open] .ls-note', { timeout: 20000 });
  h.assert.noErrors(page, [/Warning|Invalid|Indexing/i]);
  await close(page);
};

/* ---------- The counter ---------- */
cases['counter: counts a deliberate fetch, keeps this site and other sites apart, and sees failed and WebSocket requests'] = async ({ browser, base, h }) => {
  const page = await openQuiet(browser, base, h, '/studio/');
  await page.route('https://api.third-party.example/**', (r) => r.fulfill({ status: 200, body: '{}', headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } }));
  await page.route('https://down.third-party.example/**', (r) => r.abort());
  await studioReady(page);
  await waitTrust(page);
  const c0 = await page.evaluate(() => LE.trust.settle(50));
  h.assert(c0.app > 5, 'app files counted since the page loaded (Resource Timing, buffered): ' + c0.app);
  h.assert.equal(c0.other, 0, 'no request to another site just by opening the studio');
  /* A request is reported once its body has arrived, so read it. */
  const c1 = await page.evaluate(async () => { await (await fetch('../robots.txt?trust-test=1', { cache: 'no-store' })).text(); return LE.trust.settle(150); });
  h.assert.equal(c1.app, c0.app + 1, 'a deliberate fetch to this site counts one app request');
  h.assert.equal(c1.other, 0, 'and none to other sites');
  const c2 = await page.evaluate(async () => { await (await fetch('https://api.third-party.example/q?x=1')).text(); return LE.trust.settle(150); });
  h.assert.equal(c2.other, 1, 'a request to another site counts as other: ' + JSON.stringify(c2.hosts));
  h.assert(c2.hosts.some((x) => x.host === 'api.third-party.example'), 'listed by host');
  const c3 = await page.evaluate(async () => { try { await fetch('https://down.third-party.example/x'); } catch (e) {} return LE.trust.settle(150); });
  h.assert(c3.other >= 2 && c3.failed >= 1, 'a failed request is still counted: ' + JSON.stringify(c3));
  const c4 = await page.evaluate(() => { try { new WebSocket('ws://127.0.0.1:9/'); } catch (e) {} return LE.trust.settle(150); });
  h.assert(c4.other >= 3, 'a WebSocket is counted');
  h.assert(await page.evaluate(() => LE.trust.log().some((r) => r.kind === 'websocket')), 'logged as websocket');
  /* Counting never blocks: the fetch above returned its body. */
  h.assert.equal(await page.evaluate(async () => (await (await fetch('https://api.third-party.example/q2')).text())), '{}', 'requests are passed on unchanged');
  /* Known hosts are named by feature. */
  h.assert.equal(await page.evaluate(() => LE.trustBrief.classify('us.aws.cdn.hf.co').id), 'huggingface', 'Hugging Face CDN is recognised');
  h.assert.equal(await page.evaluate(() => LE.trustBrief.classify('api.pexels.com').id), 'pexels', 'Pexels is recognised');
  h.assert.noErrors(page, [/ERR_FAILED|ERR_CONNECTION|WebSocket|net::/i]);
  await close(page);
};

cases['counter: opening the panel makes no request; the panel shows the live numbers'] = async ({ browser, base, h }) => {
  for (const url of ['/studio/', '/pdf-studio/']) {
    const page = await openQuiet(browser, base, h, url);
    await waitTrust(page);
    await page.waitForLoadState('networkidle');
    /* The first tap anywhere loads the help texts (le-panelux.js), so that happens before the counting starts. */
    await page.dispatchEvent('body', 'pointerdown');
    await page.waitForTimeout(400);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.click(url === '/studio/' ? '#sx-save' : '.lt-badge');   /* the studio's save status opens where-your-work-is-kept, which links to the privacy proof */
    if (url === '/studio/') await page.click('.sx-pop-saveinfo [data-cmd="trustPanel"]');
    await page.waitForSelector('.lt-dlg[open]');
    await page.evaluate(() => [...document.querySelectorAll('.lt-dlg [data-lt-fold]')].forEach((d) => { d.open = true; }));
    await page.waitForTimeout(700);
    h.assert.equal(reqs.length, 0, url + ': opening the panel requested ' + reqs.join(', '));
    const shown = await page.evaluate(() => ({ other: document.querySelector('.lt-dlg [data-lt="other"]').textContent, app: +document.querySelector('.lt-dlg [data-lt="app"]').textContent, n: LE.trust.counts().app, log: document.querySelectorAll('.lt-dlg .lt-log li').length }));
    h.assert.equal(shown.other, '0', url + ': zero requests to other sites shown');
    h.assert(shown.app > 0 && Math.abs(shown.app - shown.n) <= 1, url + ': the app count shown is the live count');
    h.assert(shown.log > 0, url + ': the request list is filled');
    /* Live: a request while the panel is open moves the number. */
    await page.evaluate(() => fetch((document.documentElement.getAttribute('data-root') || '../') + 'robots.txt?live=1', { cache: 'no-store' }));
    await page.waitForFunction((n) => +document.querySelector('.lt-dlg [data-lt="app"]').textContent > n, shown.app, { timeout: 5000 });
    h.assert(!/complian|certified|GDPR|HIPAA/i.test((await page.textContent('.lt-dlg')).replace(/not a certification or a compliance statement/, '')), 'no compliance claims');
    h.assert(await h.noOverflow(page), url + ': no sideways scroll');
    h.assert.noErrors(page, [/Warning|Invalid|Indexing/i]);
    await close(page);
  }
  const phone = await h.open(browser, base, '/studio/', 'phone');
  await waitTrust(phone);
  await phone.evaluate(() => LE.trust.open());
  await phone.waitForSelector('.lt-dlg[open]');
  h.assert(await h.noOverflow(phone), 'phone: the panel fits');
  await close(phone);
};

/* ---------- The brief, the proof page and the kit ---------- */
cases['IT brief: one page made in the browser, lists every domain and the headers, no compliance claims'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/it-teams/');
  await waitTrust(page);
  h.assert(await page.$('.lt-kit table'), 'the kit page lists the domains');
  const { buf, name } = await h.capture(page, () => page.click('.lt-kit [data-lt-brief]'));
  h.assert(/\.pdf$/.test(name), 'a PDF: ' + name);
  const info = h.pdfInfo(buf);
  h.assert(info.isPdf && info.pages === 1, 'one page: ' + JSON.stringify(info));
  const r = await h.pdfRead(browser, base, buf);
  const text = r.text.replace(/\s+/g, ' ');
  const flat = text.replace(/\s/g, '');
  brief.hostList().forEach((host) => h.assert(flat.indexOf(host.replace(/\s/g, '')) >= 0, 'the brief lists ' + host));
  ['Content-Security-Policy', 'Permissions-Policy', 'IndexedDB', 'WebAppInstallForceList'].forEach((w) => h.assert(flat.indexOf(w) >= 0, 'the brief names ' + w));
  h.assert(!/compliant|certified|GDPR|HIPAA/i.test(text), 'no compliance claims in the brief');
  h.assert.equal(r.sizes[0].join('x'), '595x842', 'A4');
  h.assert(await h.noOverflow(page), 'kit page: no sideways scroll');
  h.assert.noErrors(page);
  await close(page);
};

cases['proof page: edit a sample while the counter runs; zero requests to other sites; the check button counts'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/privacy-proof/', vp);
    await waitTrust(page);
    await page.waitForSelector('.lt-proof canvas');
    await page.fill('.lt-proof [data-k="t"]', 'Signed and sealed');
    await page.evaluate(() => { const r = document.querySelector('.lt-proof [data-k="b"]'); r.value = 30; r.dispatchEvent(new Event('input', { bubbles: true })); });
    const { buf } = await h.capture(page, () => page.click('[data-lt-save]'));
    h.assert.equal(h.imageInfo(buf).type, 'jpeg', 'the edited copy downloads');
    const before = await page.evaluate(() => LE.trust.settle(50));
    h.assert.equal(before.other, 0, 'no request to another site while editing');
    h.assert.equal(await page.textContent('.lt-proof [data-lt="other"]'), '0', 'shown as zero');
    await page.click('[data-lt-test]');
    await page.waitForFunction((n) => +document.querySelector('.lt-proof [data-lt="app"]').textContent > n, before.app, { timeout: 5000 });
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await close(page);
  }
};

cases['data: the trust data matches the served headers, the kit zip is built from it, and every option has help'] = async ({ browser, base, h }) => {
  const policy = JSON.parse(fs.readFileSync(path.join(ROOT, 'infra/cloudfront/response-headers-policy.json'), 'utf8'));
  const csp = policy.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy;
  const D = brief.DATA;
  h.assert.equal(D.headers[0][1], csp, 'the CSP in the trust data is the one CloudFront sends');
  h.assert.equal(D.headers.find((x) => x[0] === 'Permissions-Policy')[1], policy.CustomHeadersConfig.Items.find((x) => x.Header === 'Permissions-Policy').Value, 'Permissions-Policy matches');
  const pp = policy.CustomHeadersConfig.Items.find((x) => x.Header === 'Permissions-Policy').Value;
  h.assert(/geolocation=\(self\)/.test(pp) && /camera=\(self\)/.test(pp) && /microphone=\(\)/.test(pp), 'location and camera for the app only, microphone off: ' + pp.slice(0, 80));
  const emb = JSON.parse(fs.readFileSync(path.join(ROOT, 'infra/cloudfront/response-headers-policy-embed.json'), 'utf8'));
  h.assert(/geolocation=\(self\)/.test(JSON.stringify(emb)), 'the embed policy matches');
  h.assert(/geolocation=\(self\)/.test(fs.readFileSync(path.join(ROOT, 'it-teams/index.html'), 'utf8')), 'the IT page matches');
  const connect = /connect-src ([^;]+)/.exec(csp)[1];
  D.domains.slice(1).forEach((d) => d.hosts.filter((x) => !/ /.test(x)).forEach((host) => h.assert(connect.indexOf('https://' + host) >= 0 || /\bhttps:(\s|$)/.test(connect), host + ' is allowed by connect-src')));
  /* The stock and model hosts in the code are all in the data. */
  const code = ['le-stock.js', 'le-upscale.js', 'le-bgremove-pro.js'].map((f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8')).join('\n');
  const used = new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+)\/(?:api|v1|[A-Za-z]+\/)/g)].map((m) => m[1]).filter((x) => /^(api\.|pixabay\.com|huggingface\.co)/.test(x)));
  used.forEach((host) => h.assert(brief.classify(host), host + ' (requested by the code) is in the trust data'));
  /* The zip: built, deterministic, holds the guides and the brief. */
  const kit = require('../scripts/build-it-kit.js');
  h.assert(fs.existsSync(kit.OUT), 'the kit zip exists');
  h.assert(fs.readFileSync(kit.OUT).equals(kit.bytes()), 'the committed zip is current (node scripts/build-it-kit.js)');
  h.assert(kit.bytes().equals(kit.bytes()), 'the zip is deterministic');
  const names = kit.files().map((f) => f.name);
  ['README.md', 'justedit-brief-for-it.pdf', '1-domains.md', '2-security-headers.md', '3-force-install-chrome-edge.md', '4-self-host.md', 'policies/edge-windows.reg', 'servers/nginx.conf'].forEach((n) => h.assert(names.includes('justedit-it-kit/' + n), 'the kit has ' + n));
  const guide = kit.files().find((f) => /force-install/.test(f.name)).data;
  h.assert(/WebAppInstallForceList/.test(guide) && /ExtensionInstallForcelist/.test(guide) && /learn\.microsoft\.com/.test(guide) && /support\.google\.com/.test(guide), 'the policy guide names the right policy and cites sources');
  h.assert(!/\b(compliant|certified)\b/i.test(kit.files().filter((f) => typeof f.data === 'string').map((f) => f.data).join('\n')), 'no compliance claims in the kit');
  /* Help: every data-le-help id drawn by these features has an explainer, and trust.json is listed. */
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/help/index.json'), 'utf8'));
  h.assert(idx.files.includes('trust.json'), 'trust.json is in the help index');
  const help = {};
  idx.files.forEach((f) => { const p = path.join(ROOT, 'assets/data/help', f); if (fs.existsSync(p)) Object.assign(help, JSON.parse(fs.readFileSync(p, 'utf8'))); });
  const page = await h.open(browser, base, '/studio/');
  await studioReady(page);
  await h.need(page, ['start', 'trust']);
  const ids = new Set(await page.$$eval('[data-le-help]', (n) => n.map((e) => e.getAttribute('data-le-help')).filter((x) => /^(start|trust)\./.test(x))));
  const jobs = await page.evaluate(() => LE.start.JOBS.map((j) => j.id));
  /* PDF jobs draw in the PDF Studio: their ids from the data. */
  (await page.evaluate(() => [].concat(...LE.start.JOBS.map((j) => ['start.' + j.id].concat(...j.steps.map((s, i) => (s.act ? ['start.' + j.id + '.' + (i + 1)] : []).concat((s.chips || []).map((c) => c.help || ('start.' + j.id + '.' + (i + 1))))))))))
    .forEach((x) => ids.add(x));
  for (const id of jobs) {
    await page.evaluate((j) => { LE.start._nav = () => {}; LE.start.job(j); }, id);
    (await page.$$eval('.ls-dlg [data-le-help]', (n) => n.map((e) => e.getAttribute('data-le-help')))).forEach((x) => ids.add(x));
  }
  await page.evaluate(() => { LE.start.close(); LE.trust.open(); });
  (await page.$$eval('.lt-dlg [data-le-help]', (n) => n.map((e) => e.getAttribute('data-le-help')))).forEach((x) => ids.add(x));
  await close(page);
  const proof = await h.open(browser, base, '/privacy-proof/');
  await waitTrust(proof);
  await proof.waitForSelector('.lt-proof');
  (await proof.$$eval('.lt-proof [data-le-help]', (n) => n.map((e) => e.getAttribute('data-le-help')))).forEach((x) => ids.add(x));
  await close(proof);
  h.assert(ids.size >= 30, 'help ids collected: ' + ids.size);
  const missing = [...ids].filter((x) => !help[x] || !help[x].title || !help[x].short || !help[x].long);
  h.assert(!missing.length, 'options without help: ' + missing.join(', '));
};

module.exports = cases;

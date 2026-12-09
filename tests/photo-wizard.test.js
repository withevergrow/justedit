'use strict';
/* Set up photo libraries (le-studio-stock-setup.js): the first-run setup (shown once; its first step is the one question
   before any online search, stored in le-online-libs; Not now), the library list, and each library's connect guide (one
   step at a time, progress, new-tab links, paste and clipboard, instant key check, masked key, Openverse registration);
   keyboard, phone, themes. Every online host is stubbed. WIZARD_SHOTS=<dir> saves screenshots. */
const fs = require('fs');
const path = require('path');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const PIX_GOOD = '12345678-0123456789abcdef0123456789ab';
const PEX_GOOD = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v2W3x4Y5z6A7b8';
function library() {
  const images = [];
  for (let i = 0; i < 12; i++) { const f = 'assets/photos/collage/' + ['arch-01', 'books-01', 'garden-01'][i % 3] + '.jpg'; images.push({ id: 'food-' + String(i).padStart(3, '0'), cat: 'food', file: f, thumb: f, w: 1200, h: 900, alt: 'Espresso ' + i, tags: ['coffee'] }); }
  return JSON.stringify({ version: 1, images });
}
async function setup(browser, base, h, vp, cfg) {
  cfg = cfg || {};
  const net = { calls: [], ovVerified: false };
  const page = await h.open(browser, base, '/404-not-a-page', vp || 'desktop', cfg.ctx || {});
  await page.route(/\/assets\/data\/stock-local\.json(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: library() }));
  await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|api\.unsplash\.com)\//, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const json = (status, b) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b), headers: CORS });
    net.calls.push({ host: url.hostname, path: url.pathname, method: req.method(), body: req.postData() || '', key: url.searchParams.get('key') || req.headers().authorization || '' });
    if (url.pathname === '/v1/auth_tokens/register/') return json(201, { client_id: 'CID-test-0001', client_secret: 'SEC-test-0002', name: 'JustEdit', msg: 'Check your email' });
    if (url.pathname === '/v1/auth_tokens/token/') return net.ovVerified ? json(200, { access_token: 'TOKEN-test', expires_in: 36000 }) : json(401, { detail: 'Verify your email first.' });
    if (url.pathname === '/v1/rate_limit/') return json(200, { requests_today: 3 });
    if (url.pathname === '/v1/images/') return json(200, { result_count: 1, page: 1, results: [{ id: 'ov-1', title: 'Old map', url: 'https://api.openverse.org/img/1.jpg', thumbnail: 'https://api.openverse.org/thumb/1.jpg', creator: 'Archive', license: 'by', width: 800, height: 600 }] });
    if (url.hostname === 'pixabay.com') {
      const k = url.searchParams.get('key');
      if (k !== PIX_GOOD) return route.fulfill({ status: 400, contentType: 'text/plain', body: '[ERROR 400] Invalid or missing API key', headers: CORS });
      return json(200, { total: 1234, totalHits: 1234, hits: [] });
    }
    if (url.hostname === 'api.pexels.com') return req.headers().authorization === PEX_GOOD ? json(200, { total_results: 5678, photos: [] }) : json(401, { error: 'nope' });
    return json(200, { total: 0, results: [] });
  });
  page.errors.length = 0;
  await page.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  /* a first visit: nothing answered, the setup never shown */
  await page.evaluate((c) => {
    localStorage.removeItem('le-stock-sources'); localStorage.removeItem('le-stock-keys');
    if (c.consent) localStorage.setItem('le-online-libs', JSON.stringify(c.consent)); else localStorage.removeItem('le-online-libs');
    if (c.seen) localStorage.setItem('le-photo-setup', '"seen"'); else localStorage.removeItem('le-photo-setup');
  }, cfg);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.need(page, ['stock', 'stockui', 'photospanel']).catch(() => {});
  return { page, net };
}
const searchCalls = (net) => net.calls.filter((c) => c.path === '/v1/images/' || c.path === '/api/' || /\/search/.test(c.path));
async function shot(page, name) {
  const dir = process.env.WIZARD_SHOTS;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(dir, name + '.png') });
}
const focused = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.className || a.tagName) + '|' + (a.textContent || '').trim().slice(0, 40) : ''; });

const cases = {};

cases['first run: opening Photos shows the setup once; nothing is sent before Continue; Continue is the one answer; libraries, done, never again'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop');
  await h.openPanel(page, 'photos');
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 10000 });
  const t = await page.textContent('.pls-ov');
  h.assert(/Find more free photos online/.test(t) && /Only the words you search for are sent\. Nothing else leaves this device\./.test(t) && /Openverse/.test(t), 'says what is sent and to whom: ' + t.slice(0, 300));
  h.assert(!(await page.isChecked('.pls-ov .pls-switch-in')), 'Openverse off until the person turns it on');
  h.assert(/Step 1 of 3/.test(await page.textContent('.pls-ov .pls-prog')), 'progress');
  h.assert.equal(await page.getAttribute('.pls-ov', 'aria-modal'), 'true', 'a modal dialog');
  h.assert(/Search online|pls-continue/.test(await focused(page)) || /Continue/.test(await focused(page)), 'Continue has focus: ' + await focused(page));
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-online-libs')), null, 'nothing answered yet');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-photo-setup'))), 'shown', 'shown once');
  await shot(page, 'wizard-welcome-light');
  h.assert.equal(searchCalls(net).length, 0, 'nothing sent');
  /* Turn Openverse on, then Continue (the switch took the focus). */
  await page.click('.pls-ov .pls-switchrow');
  h.assert(await page.isChecked('.pls-ov .pls-switch-in'), 'Openverse on');
  await page.click('.pls-ov .pls-continue');
  await page.waitForSelector('.pls-ov[data-view="libraries"]');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-online-libs'))), 'allow', 'the answer, kept in le-online-libs');
  const cards = await page.$$eval('.pls-ov .pls-lib', (n) => n.map((x) => x.dataset.provider));
  h.assert.equal(cards.join(), 'justedit,openverse,pixabay,pexels,unsplash', 'every library: ' + cards);
  const facts = await page.textContent('.pls-ov .pls-lib[data-provider="pixabay"]');
  h.assert(/5 million\+/.test(facts) && /100 searches a minute/.test(facts) && /no credit needed/.test(facts) && /What do I get\?/.test(facts), 'what each gives: ' + facts);
  await shot(page, 'wizard-libraries-light');
  await page.click('.pls-ov .pls-next');
  await page.waitForSelector('.pls-ov[data-view="done"]');
  h.assert(/You are all set/.test(await page.textContent('.pls-ov')), 'done');
  await page.click('.pls-ov .pls-start');
  await page.waitForSelector('.pls-ov', { state: 'detached' });
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.type === 'search'), 'Start searching puts the caret in the search box');
  /* never again: the gallery, Elements › Photos, Photos */
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.lsg-ov.is-on');
  await page.waitForTimeout(500);
  h.assert.equal(await page.locator('.pls-ov').count(), 0, 'not shown again');
  await page.fill('.lsg-bigsearch input', 'map');
  await page.waitForSelector('.lsg-ov .lsg-tile[data-provider="openverse"]', { timeout: 6000 });
  h.assert.noErrors(page);
};

cases['Not now: remembered, nothing sent anywhere; Settings › Set up photo libraries opens it again'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop');
  await page.evaluate(() => LEStudioStock.open({ c: window.LEStudio }));
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 10000 });
  await page.click('.pls-ov .pls-notnow');
  await page.waitForSelector('.pls-ov', { state: 'detached' });
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-online-libs'))), 'deny', 'remembered');
  await page.fill('.lsg-bigsearch input', 'dog');
  await page.waitForSelector('.lsg-ov .lsg-libs-off', { timeout: 6000 });
  await page.evaluate(() => LEStudioStock.close());
  await page.waitForSelector('.lsg-ov', { state: 'detached' });
  await h.openPanel(page, 'photos');
  await page.fill('#sx-panel-body .ph-search input', 'tea');
  await page.waitForTimeout(1000);
  h.assert.equal(await page.locator('.pls-ov, .lsg-setup-line').count(), 0, 'not asked again');
  h.assert.equal(searchCalls(net).length, 0, 'nothing sent');
  await h.openPanel(page, 'settings');
  await page.waitForSelector('#sx-panel-body .sx-photo-setup');
  await page.click('#sx-panel-body .sx-photo-setup');
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 8000 });
  await page.click('.pls-ov .pls-continue');
  await page.waitForSelector('.pls-ov[data-view="libraries"]');
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-online-libs'))), 'allow', 'turned on from the setup');
  h.assert.noErrors(page);
};

cases['closed without an answer: nothing is sent; a typed search offers "Set up", which opens the same first step'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop');
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'photos' }));
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pls-ov', { state: 'detached' });
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-online-libs')), null, 'no answer stored');
  await h.openPanel(page, 'photos');
  await page.waitForTimeout(600);
  h.assert.equal(await page.locator('.pls-ov').count(), 0, 'not opened by itself again');
  await page.fill('#sx-panel-body .ph-search input', 'coffee');
  await page.waitForSelector('#sx-panel-body .lsg-setup-line', { timeout: 8000 });
  h.assert.equal(searchCalls(net).length, 0, 'nothing sent');
  await page.click('#sx-panel-body .lsg-setup-line button');
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 8000 });
  await page.click('.pls-ov .pls-switchrow');   /* Openverse starts off */
  await page.click('.pls-ov .pls-continue');
  await page.waitForSelector('.pls-ov[data-view="libraries"]');
  await page.click('.pls-ov .pls-close');
  await page.waitForSelector('#sx-panel-body [data-group="free"] .ph-item[data-key^="openverse:"]', { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['Pixabay guide: one step at a time, progress, new-tab links, keyboard only; a bad key says so; a good one is checked as it is pasted and shown masked'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { consent: 'allow', seen: true });
  await page.evaluate(() => LEStudioStock.connect('pixabay'));
  await page.waitForSelector('.pls-ov.is-on .pls-guide[data-provider="pixabay"][data-step="0"]', { timeout: 8000 });
  const steps = await page.$$eval('.pls-ov .pls-steps li', (l) => l.map((x) => x.textContent.trim() + (x.getAttribute('aria-current') ? '*' : '')));
  h.assert.equal(steps.join(), '1Account*,2Key,3Paste,4Done', 'progress: ' + steps);
  const link = await page.$eval('.pls-ov .pls-ext', (a) => [a.href, a.target, a.rel]);
  h.assert(link[0] === 'https://pixabay.com/accounts/register/' && link[1] === '_blank' && /noopener/.test(link[2]), 'opens a new tab: ' + link);
  h.assert.equal(net.calls.length, 0, 'opening the guide sends nothing');
  await shot(page, 'guide-pixabay-step1-light');
  /* keyboard only: Tab to Next, Enter */
  await page.focus('.pls-ov .pls-next');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pls-ov .pls-guide[data-step="1"]');
  await page.waitForTimeout(60);
  h.assert(/pls-view|H2|Find your key/.test(await focused(page)), 'the new step\'s heading has focus: ' + await focused(page));
  await page.focus('.pls-ov .pls-next');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pls-ov .pls-guide[data-step="key"]');
  await page.waitForTimeout(100);
  h.assert(/pls-key-in/.test(await focused(page)), 'the key box has focus');
  h.assert.equal(await page.getAttribute('.pls-ov .pls-key-in', 'type'), 'password', 'masked while typing');
  await page.keyboard.type('BAD-KEY-0000');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pls-ov .pls-status[data-state="err"]', { timeout: 5000 });
  h.assert(/Pixabay did not accept this key/.test(await page.textContent('.pls-ov .pls-status')), 'plain error');
  h.assert.equal(await page.getAttribute('.pls-ov .pls-key-in', 'aria-invalid'), 'true', 'the box is marked');
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pixabay), '', 'a refused key is not saved');
  await shot(page, 'guide-pixabay-error-light');
  /* a good key, typed in full: checked by itself (it looks like a Pixabay key) */
  await page.fill('.pls-ov .pls-key-in', '');
  await page.type('.pls-ov .pls-key-in', PIX_GOOD, { delay: 2 });
  await page.waitForSelector('.pls-ov .pls-connected[data-provider="pixabay"]', { timeout: 6000 });
  const txt = await page.textContent('.pls-ov');
  h.assert(/Pixabay is connected/.test(txt) && /found 1,234 photos/.test(txt) && /••••89ab/.test(txt) && !txt.includes(PIX_GOOD), 'success, masked: ' + txt.slice(0, 200));
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pixabay), PIX_GOOD, 'saved');
  h.assert.equal(net.calls.filter((c) => c.host === 'pixabay.com').length, 2, 'one check per key');
  h.assert(/4Done\*/.test((await page.$$eval('.pls-ov .pls-steps li', (l) => l.map((x) => x.textContent.trim() + (x.getAttribute('aria-current') ? '*' : '')))).join()), 'last step');
  await shot(page, 'guide-pixabay-connected-light');
  /* remove the key, then Escape closes */
  await page.click('.pls-ov .pls-remove');
  await page.waitForSelector('.pls-ov .pls-guide[data-step="0"]');
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pixabay), '', 'removed');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pls-ov', { state: 'detached' });
  h.assert.noErrors(page, [/Failed to load resource/, /400/]);
};

cases['Pexels: a key already on the clipboard (where the browser allows it) is filled in and checked; Paste works too'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop', { consent: 'allow', seen: true, ctx: { permissions: ['clipboard-read', 'clipboard-write'] } });
  await page.evaluate((k) => navigator.clipboard.writeText(k), PEX_GOOD);
  await page.evaluate(() => LEStudioStock.connect('pexels'));
  await page.waitForSelector('.pls-ov.is-on .pls-guide[data-provider="pexels"]', { timeout: 8000 });
  await page.click('.pls-ov .pls-skip');
  await page.waitForSelector('.pls-ov .pls-connected[data-provider="pexels"]', { timeout: 6000 });
  h.assert(/found 5,678 photos/.test(await page.textContent('.pls-ov')), 'found and checked');
  /* Replace key → Paste */
  await page.click('.pls-ov .pls-replace');
  await page.waitForSelector('.pls-ov .pls-guide[data-step="key"]');
  await page.waitForSelector('.pls-ov .pls-connected', { timeout: 6000 }).catch(() => {});
  if (!(await page.locator('.pls-ov .pls-connected').count())) {
    await page.click('.pls-ov .pls-paste');
    await page.waitForSelector('.pls-ov .pls-connected', { timeout: 6000 });
  }
  h.assert.equal(await page.evaluate(() => LE.stock.keys().pexels), PEX_GOOD, 'saved');
  h.assert.noErrors(page, [/Failed to load resource/]);
};

cases['Unsplash guide: five steps, never the Secret key; Openverse: register with an email, confirm, connect (not yet, then yes)'] = async ({ browser, base, h }) => {
  const { page, net } = await setup(browser, base, h, 'desktop', { consent: 'allow', seen: true });
  await page.evaluate(() => LEStudioStock.connect('unsplash'));
  await page.waitForSelector('.pls-ov.is-on .pls-guide[data-provider="unsplash"]', { timeout: 8000 });
  h.assert.equal(await page.locator('.pls-ov .pls-steps li').count(), 5, 'five steps');
  for (let i = 0; i < 2; i++) { await page.click('.pls-ov .pls-next'); await page.waitForSelector('.pls-ov .pls-guide[data-step="' + (i + 1) + '"]'); }
  h.assert(/Never the Secret key/.test(await page.textContent('.pls-ov')), 'warns about the Secret key');
  /* back to the list, then Openverse */
  await page.evaluate(() => LEStudioStock.connect('openverse'));
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="openverse"][data-step="0"]');
  h.assert(/20 searches a minute and 200 a day/.test(await page.textContent('.pls-ov')), 'says why');
  await shot(page, 'guide-openverse-light');
  await page.click('.pls-ov .pls-register');
  await page.waitForSelector('.pls-ov .pls-status[data-state="err"]');
  await page.fill('#pls-email', 'me@example.com');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="openverse"][data-step="1"]', { timeout: 6000 });
  h.assert(/me@example\.com/.test(await page.textContent('.pls-ov')) && /••••0001/.test(await page.textContent('.pls-ov')), 'says where the email went; the ID masked');
  /* keep a copy: Openverse shows the secret once */
  h.assert(/only once/.test(await page.textContent('.pls-ov .pls-keep')) && /same email/.test(await page.textContent('.pls-ov .pls-keep')), 'explains it is shown once and how to redo it');
  const [kdl] = await Promise.all([page.waitForEvent('download'), page.click('.pls-ov .pls-keep-dl')]);
  const ktxt = require('fs').readFileSync(await kdl.path(), 'utf8');
  h.assert(kdl.suggestedFilename() === 'justedit-openverse-keys.txt' && /CID-test-0001/.test(ktxt) && /SEC-test-0002/.test(ktxt), 'saves both as a file');
  await page.click('.pls-ov .pls-connect');
  await page.waitForSelector('.pls-ov .pls-status[data-state="err"]', { timeout: 6000 });
  net.ovVerified = true;
  await page.click('.pls-ov .pls-connect');
  await page.waitForSelector('.pls-ov .pls-connected[data-provider="openverse"]', { timeout: 6000 });
  h.assert.equal(await page.evaluate(() => LE.stock.anonymous()), false, 'connected: no anonymous budget now');
  const reg = net.calls.find((c) => c.path === '/v1/auth_tokens/register/');
  h.assert(reg && reg.method === 'POST', 'registered');
  h.assert(/^JustEdit [0-9a-z]{9}$/.test(JSON.parse(reg.body || '{}').name || ''), 'a different app name every time: ' + (reg && reg.body));
  h.assert.noErrors(page, [/Failed to load resource/, /401/]);
};

['phone', 'small'].forEach((vp) => {
  cases['phone ' + vp + ': a full-height sheet, no sideways scroll, 44 px targets, in the welcome, the list and a guide'] = async ({ browser, base, h }) => {
    const { page } = await setup(browser, base, h, vp);
    await page.evaluate(() => LEStudioStock.setup(window.LEStudio, { step: 'welcome' }));
    await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 8000 });
    await page.waitForTimeout(350);
    const check = async (label) => {
      h.assert(await h.noOverflow(page), label + ': no sideways scroll');
      const r = await page.evaluate(() => {
        const sh = document.querySelector('.pls-sheet').getBoundingClientRect();
        const over = [...document.querySelectorAll('.pls-ov *')].filter((n) => n.getBoundingClientRect().right > window.innerWidth + 1).map((n) => n.className).slice(0, 3);
        const small = [...document.querySelectorAll('.pls-ov button, .pls-ov a.btn, .pls-ov .pls-switchrow, .pls-ov summary')].filter((n) => n.offsetParent && (n.offsetHeight < 44 || (n.offsetWidth < 44 && !n.classList.contains('sx-link')))).map((n) => n.className + ':' + n.offsetWidth + 'x' + n.offsetHeight).slice(0, 4);
        return { w: sh.width, vw: window.innerWidth, h: sh.height, vh: window.innerHeight, over, small };
      });
      h.assert(r.w >= r.vw - 1 && r.h > r.vh * 0.9, label + ': full-height sheet ' + JSON.stringify(r));
      h.assert.equal(r.over.length, 0, label + ': nothing past the edge ' + r.over);
      h.assert.equal(r.small.length, 0, label + ': 44 px targets ' + r.small);
    };
    await check('welcome');
    await shot(page, 'wizard-welcome-' + vp);
    await page.click('.pls-ov .pls-continue');
    await page.waitForSelector('.pls-ov[data-view="libraries"]');
    await check('libraries');
    await shot(page, 'wizard-libraries-' + vp);
    await page.click('.pls-ov .pls-lib[data-provider="pexels"] .pls-go');
    await page.click('.pls-ov .pls-skip');
    await page.waitForSelector('.pls-ov .pls-guide[data-step="key"]');
    await check('key step');
    await shot(page, 'guide-pexels-key-' + vp);
    h.assert.noErrors(page);
  };
});

cases['every theme and skin: the setup reads well (heading and words against the sheet), the primary button stands out'] = async ({ browser, base, h }) => {
  const { page } = await setup(browser, base, h, 'desktop');
  await page.evaluate(() => LEStudioStock.setup(window.LEStudio, { step: 'welcome' }));
  await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 8000 });
  const skins = await page.evaluate(() => { const s = new Set(['']); [...document.styleSheets].forEach((ss) => { try { [...ss.cssRules].forEach((r) => { const m = /data-skin="([a-z-]+)"/.exec(r.selectorText || ''); if (m) s.add(m[1]); }); } catch (e) {} }); return [...s].slice(0, 12); });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const bad = [];
  for (const skin of skins) {
    for (const theme of ['light', 'dark']) {
      await page.evaluate(([skin, theme]) => {
        const d = document.documentElement;
        if (skin) d.setAttribute('data-skin', skin); else d.removeAttribute('data-skin');
        d.setAttribute('data-theme', theme);
      }, [skin, theme]);
      await page.waitForTimeout(450);   /* colours ease between themes */
      const c = await page.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d');
        const rgb = (col) => { x.clearRect(0, 0, 1, 1); x.fillStyle = '#000'; x.fillStyle = col; x.fillRect(0, 0, 1, 1); return Array.from(x.getImageData(0, 0, 1, 1).data); };
        const q = (s) => document.querySelector('.pls-ov ' + s);
        const sheet = rgb(getComputedStyle(q('.pls-sheet')).backgroundColor);
        const pc = getComputedStyle(q('.pls-continue'));
        /* (a skin may paint its primary button with a gradient: then the button's own colours are the skin's, not measured here) */
        return { sheet, h2: rgb(getComputedStyle(q('h2')).color), lede: rgb(getComputedStyle(q('.pls-lede')).color), primBg: rgb(pc.backgroundColor), primInk: rgb(pc.color), flat: pc.backgroundImage === 'none' };
      });
      const r1 = ratio(c.h2, c.sheet), r2 = ratio(c.lede, c.sheet), r3 = c.flat && c.primBg[3] > 240 ? ratio(c.primInk, c.primBg) : 99;
      if (r1 < 4.5 || r2 < 4.5 || r3 < 3) bad.push((skin || 'default') + '/' + theme + ' h2 ' + r1.toFixed(2) + ' lede ' + r2.toFixed(2) + ' button ' + r3.toFixed(2));
      if (theme === 'dark' && !skin && process.env.WIZARD_SHOTS) await shot(page, 'wizard-welcome-dark');
    }
  }
  h.assert(skins.length >= 2, 'skins found: ' + skins);
  h.assert.equal(bad.length, 0, 'contrast: ' + bad.join(' | '));
  /* a guide in dark, for the record */
  await page.evaluate(() => { document.documentElement.removeAttribute('data-skin'); document.documentElement.setAttribute('data-theme', 'dark'); LEStudioStock.connect('pixabay'); });
  await page.waitForSelector('.pls-ov .pls-guide[data-provider="pixabay"]');
  await shot(page, 'guide-pixabay-dark');
  await page.evaluate(() => LEStudioStock.connect(''));
  await page.waitForSelector('.pls-ov[data-view="libraries"]');
  await shot(page, 'libraries-dark');
  h.assert.noErrors(page);
};

module.exports = cases;

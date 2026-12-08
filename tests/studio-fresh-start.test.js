'use strict';
/* Fresh canvas (le-studio.js launchKind, docs/HANDOFF.md "Fresh canvas"): a link from a landing page starts fresh, the last
   design stays saved and one click away; reloads, Back and plain visits resume it; ?design=<id> opens that design.
   Also: Your designs in the header, and the home's own navigation staying left of a panel opened by a link. */
const cases = {};

/* A saved design named `name`; resolves { page, id }. */
async function saved(h, browser, base, vp, name) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  const id = await page.evaluate(async (n) => {
    const c = window.LEStudio;
    c.scene.add({ type: 'text', name: 'Title', text: 'Keep me', x: 90, y: 90, w: 900, h: 140, size: 96 });
    c.S.project.name = n;
    c.markDirty();
    await c.saveNow();
    return c.S.project.id;
  }, name || 'My poster');
  await page.waitForTimeout(200);
  return { page, id };
}
/* Follows a link the way a person does: from a page of the site, by a click. */
async function follow(page, base, from, href) {
  await page.goto(base + from, { waitUntil: 'domcontentloaded' });
  await Promise.all([
    page.waitForURL((u) => u.pathname.indexOf('/studio/') === 0, { timeout: 15000 }),
    page.evaluate((x) => { const a = document.createElement('a'); a.href = x; document.body.appendChild(a); a.click(); }, href)
  ]);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && (window.LEStudio.S.project || !document.getElementById('sx-start').hidden), null, { timeout: 15000 });
  await page.waitForTimeout(600);
}

cases['a landing-page link starts fresh; the last design stays saved and one click away'] = async ({ browser, base, h }) => {
  const { page, id } = await saved(h, browser, base, 'desktop', 'My poster');
  await follow(page, base, '/photo/', '/studio/');
  h.assert.equal(await page.evaluate(() => !!window.LEStudio.S.project), false, 'no design reopened');
  h.assert(await page.isVisible('#sx-start'), 'the start screen shows');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-studio-last')), id, 'the last design is still the last design');
  h.assert((await h.savedProjects(page)).some((p) => p.id === id), 'and still saved');
  await page.waitForSelector('.sh-resume-btn', { timeout: 8000 });
  h.assert((await page.locator('.sh-resume-btn').textContent()).includes('My poster'), 'Continue your last design names it');
  await page.click('.sh-resume-btn');
  await page.waitForFunction((x) => window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 10000 });
  h.assert(await page.evaluate(() => window.LEStudio.scene.layers().some((l) => l.text === 'Keep me')), 'one click opens it, as it was');
  h.assert.noErrors(page);
};

cases['tool and maker links start fresh too: ?tool= opens its panel over the start screen'] = async ({ browser, base, h }) => {
  const { page } = await saved(h, browser, base, 'desktop');
  await follow(page, base, '/collage-maker/', '/studio/?tool=collage');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'apps', null, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => !!window.LEStudio.S.project), false, 'no design reopened');
  h.assert(await page.isVisible('#sx-start'), 'the start screen');
  /* the toast offers it as well */
  await page.waitForFunction(() => /Your last design is saved/.test(document.body.innerText), null, { timeout: 5000 });
  h.assert.noErrors(page);
};

cases['a reload, Back, and a plain visit (bookmark, typed address) resume the last design'] = async ({ browser, base, h }) => {
  const { page, id } = await saved(h, browser, base, 'desktop');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction((x) => window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 10000 });
  await page.goto(base + '/photo/', { waitUntil: 'domcontentloaded' });
  await page.goBack({ waitUntil: 'networkidle' });
  await page.waitForFunction((x) => window.LEStudio && window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 10000 });
  const p2 = await page.context().newPage();
  await p2.goto(base + '/studio/', { waitUntil: 'networkidle' });
  await p2.waitForFunction((x) => window.LEStudio && window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => window.LEStudio.launchKind().fresh || false), false, 'Back is not fresh');
  h.assert.noErrors(page);
};

cases['?design=<id> opens that design, even from a landing page; the address drops the parameter'] = async ({ browser, base, h }) => {
  const { page, id } = await saved(h, browser, base, 'desktop', 'First');
  const other = await page.evaluate(async () => { const c = window.LEStudio; c.newDesign(800, 600, 'Second'); await c.saveNow(); return c.S.project.id; });
  h.assert(other !== id, 'two designs');
  await follow(page, base, '/photo/', '/studio/?design=' + encodeURIComponent(id));
  await page.waitForFunction((x) => window.LEStudio.S.project && window.LEStudio.S.project.id === x, id, { timeout: 10000 });
  h.assert.equal(await page.evaluate(() => new URL(location.href).searchParams.has('design')), false, 'parameter dropped');
  h.assert.noErrors(page);
};

for (const vp of ['desktop', 'phone']) {
  cases[vp + ': Your designs is in the header and opens the designs list'] = async ({ browser, base, h }) => {
    const { page } = await saved(h, browser, base, vp);
    const btn = page.locator('#sx-head .sx-designs-btn');
    h.assert(await btn.isVisible(), 'visible in the header');
    const box = await btn.boundingBox();
    if (vp === 'phone') h.assert(box.width >= 44 && box.height >= 44, '44 px target ' + JSON.stringify(box));
    else h.assert.equal((await btn.textContent()).trim(), 'Your designs', 'labelled on desktop');
    await btn.click();
    await page.waitForFunction(() => window.LEStudio.S.panel === 'projects', null, { timeout: 10000 });
    await page.waitForSelector('#sx-panel-body .sx-proj, #sx-panel-body [data-id]', { timeout: 10000 });
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  };
}

/* Panel order: the home's own navigation is left-most; a panel a link opens sits beside it, then the home. */
for (const [vp, size] of [['desktop', null], ['tablet', null], ['desktop', { width: 1180, height: 800 }]]) {
  cases['panel order on a link (' + vp + (size ? ' ' + size.width : '') + '): navigation, then the panel, then the home'] = async ({ browser, base, h }) => {
    const { page } = await saved(h, browser, base, vp);
    if (size) await page.setViewportSize(size);
    await follow(page, base, '/collage-maker/', '/studio/?tool=collage');
    await page.waitForFunction(() => window.LEStudio.S.panel === 'apps' && document.querySelector('#sx-panel').getBoundingClientRect().width > 100, null, { timeout: 10000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const box = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width) }; };
      return { nav: box('.sh-side'), panel: box('#sx-panel'), home: box('.sh-main') };
    });
    h.assert(r.nav.l === 0 && r.nav.w > 40, 'the navigation is at the left edge ' + JSON.stringify(r));
    h.assert(r.panel.l >= r.nav.r - 1, 'the panel opens to the right of the navigation ' + JSON.stringify(r));
    h.assert(r.home.l >= r.panel.r - 1 || vp === 'tablet', 'the home follows the panel ' + JSON.stringify(r));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    /* closing the panel gives the home its full width back */
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => { const n = document.querySelector('.sh-side').getBoundingClientRect(), m = document.querySelector('.sh-main').getBoundingClientRect(); return { nav: Math.round(n.right), main: Math.round(m.left) }; });
    h.assert(after.main >= after.nav - 1 && after.main - after.nav < 4, 'the home sits next to the navigation again ' + JSON.stringify(after));
    h.assert.noErrors(page);
  };
}

cases['a design link (#d=) from a landing page: navigation, panel, home behind the preview; then rail, panel, canvas once it opens'] = async ({ browser, base, h }) => {
  const { page } = await saved(h, browser, base, 'desktop', 'Shared one');
  const hash = await page.evaluate(async () => {
    await window.LE.design.parse('{}').catch(() => null);   /* loads the design module */
    const c = window.LEStudio; c.syncProject();
    const l = await window.LE.design.toLink(c.S.project);
    return new URL(l.url, location.href).hash;
  });
  h.assert(/^#d=/.test(hash), 'a design link ' + hash.slice(0, 12));
  await follow(page, base, '/photo/', '/studio/?tool=collage' + hash);
  await page.waitForSelector('.sxd-sheet [data-yes]', { timeout: 15000 });
  await page.waitForFunction(() => window.LEStudio.S.panel === 'apps', null, { timeout: 10000 });
  const box = (s) => page.evaluate((x) => { const b = document.querySelector(x).getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right) }; }, s);
  const nav = await box('.sh-side'), panel = await box('#sx-panel');
  h.assert(nav.l === 0 && panel.l >= nav.r - 1, 'behind the preview: navigation, then the panel ' + JSON.stringify({ nav, panel }));
  await page.click('.sxd-sheet [data-yes]');
  await page.waitForFunction(() => window.LEStudio.S.project && document.getElementById('sx-start').hidden, null, { timeout: 15000 });
  if (!(await page.evaluate(() => window.LEStudio.S.panel))) await page.evaluate(() => window.LEStudio.openPanel('apps', { app: 'collage' }));
  await page.waitForTimeout(400);
  const rail = await box('#sx-rail'), p2 = await box('#sx-panel'), main = await box('#sx-main');
  h.assert(rail.l === 0 && p2.l >= rail.r - 1 && main.l >= p2.r - 1, 'rail, panel, canvas ' + JSON.stringify({ rail, p2, main }));
  h.assert.noErrors(page);
};

module.exports = cases;

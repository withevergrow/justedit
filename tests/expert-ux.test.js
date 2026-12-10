'use strict';
/* Expert UX pass (Dec 2026): what a person feels in the Expert workspace and the advanced photo pages' links.
   The histogram stays readable after an edit, sliders in a narrow card get a full-width track, a tool's tip leaves with the
   tool, the selection bar is off the photo while a canvas tool paints, links land on the right category, a phone is told why
   it is in Simple, cards speak plainly, and a 1280 x 720 laptop still shows the develop cards and a layer row. */
const cases = {};

async function studio(browser, base, o) {
  o = o || {};
  const w = o.w || 1440, hh = o.h || 900, touch = !!o.touch;
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, isMobile: w < 768, hasTouch: touch || w < 768, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) {} });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(20000);
  await page.goto(base + '/studio/' + (o.query || ''), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  if (o.photo !== false) await photo(page);
  return page;
}
async function photo(page) {
  await page.evaluate(async () => {
    const r = await fetch('/assets/photos/collage/arch-02.jpg');
    const b = await r.blob();
    await window.LEStudio.newFromPhoto(new File([b], 'arch.jpg', { type: 'image/jpeg' }));
  });
  await page.waitForTimeout(400);
}
async function expert(page, mock) {
  if (mock) await page.addScriptTag({ url: '/assets/js/expert/mock-fx.js' });
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await page.waitForTimeout(250);
}
const toastText = (page) => page.evaluate(() => { const t = document.querySelector('.sx-toast.is-on'); return t ? t.textContent : ''; });

cases['scopes: the histogram stays readable after an edit (renderer shares, not counts)'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page, false);
  await page.evaluate(() => window.LE.fxBoot.load());
  await page.waitForFunction(() => window.LE.expert.defs().some((d) => d.id === 'exposure'));
  await page.evaluate(() => window.LE.expert.workspace.components().develop.cat('light'));
  await page.waitForSelector('#xp-right .xp-card[data-card="exposure"] .xp-card-tog');
  await page.click('#xp-right .xp-card[data-card="exposure"] .xp-card-tog');
  await page.focus('#xp-right .xp-card[data-card="exposure"] .xp-track');
  await page.keyboard.press('ArrowRight');   /* a small, real edit: the photo is far from clipped */
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.LE.expert.scopes.settled());
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const cv = document.querySelector('#xp-right .xp-pane-scopes .xp-scope[data-mode="histogram"] canvas, #xp-right .xp-pane-scopes canvas');
    const cx = cv.getContext('2d'), W = cv.width, H = cv.height, d = cx.getImageData(0, 0, W, Math.round(H * 0.6)).data;
    let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 240) lit++;
    const hist = window.LE.expert.scopes.data && window.LE.expert.scopes.data.hist;
    let sum = 0; if (hist) for (let k = 0; k < 256; k++) sum += hist.l[k];
    return { lit: lit / (d.length / 4), sum };
  });
  h.assert(r.sum > 0, 'a histogram was measured');
  h.assert(r.lit > 0.05, 'the histogram fills the upper part of the plot, not a line along the bottom: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['develop cards: a narrow card gives the slider track the full width under its label'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await expert(page, true);
  await page.evaluate(() => window.LE.expert.workspace.components().develop.open('Light', true));
  await page.waitForTimeout(150);
  const g = await page.evaluate(() => {
    const row = document.querySelector('#xp-right .xp-card.is-open [data-param="exposure"]') || document.querySelector('#xp-right .xp-card.is-open .xp-row.xp-slider');
    const body = row.closest('.xp-card-body');
    const t = row.querySelector('.xp-track').getBoundingClientRect(), l = row.querySelector('.xp-lbl').getBoundingClientRect(), n = row.querySelector('.xp-num').getBoundingClientRect(), b = body.getBoundingClientRect();
    return { track: t.width, body: b.width, lblBottom: l.bottom, numBottom: n.bottom, trackTop: t.top };
  });
  h.assert(g.track >= g.body * 0.8, 'the track takes most of the card width: ' + JSON.stringify(g));
  h.assert(g.lblBottom <= g.trackTop + 2 && g.numBottom <= g.trackTop + 2, 'label and value sit above the track');
  /* A wide panel keeps rows inline. */
  await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('le-expert-layout') || '{}'); l.rightW = 560; localStorage.setItem('le-expert-layout', JSON.stringify(l)); document.documentElement.style.setProperty('--xp-right-w', '560px'); });
  await page.waitForTimeout(150);
  const wide = await page.evaluate(() => { const row = document.querySelector('#xp-right .xp-card.is-open .xp-row.xp-slider'); const t = row.querySelector('.xp-track').getBoundingClientRect(), l = row.querySelector('.xp-lbl').getBoundingClientRect(), w = row.closest('.xp-card-body').getBoundingClientRect().width; return { inline: Math.abs((t.top + t.height / 2) - (l.top + l.height / 2)) < 8, w }; });
  h.assert(wide.w <= 440 || wide.inline, 'a card wider than 440 px keeps the row on one line: ' + JSON.stringify(wide));
  h.assert.noErrors(page);
};

cases['tools: a tool\'s tip leaves when another tool is chosen; the selection bar is off the photo while a tool paints'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base);
  await page.evaluate(() => localStorage.removeItem('le-expert-heal-tip'));
  await expert(page, true);
  const mini = () => page.evaluate(() => { const m = document.getElementById('sx-mini'); return !!m && !m.hidden && getComputedStyle(m).display !== 'none'; });
  await page.evaluate(() => { const l = window.LEStudio.targetImage(); window.LEStudio.scene.select([l.id]); });
  await page.waitForTimeout(200);
  h.assert(await mini(), 'Move: the selection bar shows');
  await page.evaluate(() => window.LE.expert.tools.activate('heal'));
  await page.waitForTimeout(200);
  h.assert(/heal/i.test(await toastText(page)), 'Heal shows its tip once: ' + (await toastText(page)));
  h.assert(!(await mini()), 'Heal: no Duplicate / Delete bar over the photo');
  await page.evaluate(() => window.LE.expert.tools.activate('liquify'));
  await page.waitForTimeout(350);
  h.assert(!/heal/i.test(await toastText(page)), 'the heal tip left with the Heal tool');
  h.assert(!(await mini()), 'Liquify: no selection bar either');
  await page.evaluate(() => window.LE.expert.tools.activate('move'));
  await page.evaluate(() => { const l = window.LEStudio.targetImage(); window.LEStudio.scene.select([l.id]); });
  await page.waitForTimeout(200);
  h.assert(await mini(), 'back on Move the bar returns');
  h.assert.noErrors(page);
};

cases['links: &cat opens that category; the "Open a photo" line leaves when the photo opens'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { query: '?mode=expert&tab=develop&cat=composite', photo: false });
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await page.waitForFunction(() => window.LE.expert.workspace.components().develop && window.LE.expert.workspace.components().develop.cat() === 'composite', null, { timeout: 8000 });
  h.assert(!/cat=/.test(page.url()), 'the link is read once and removed from the address');
  const p2 = await studio(browser, base, { query: '?mode=expert&tool=liquify', photo: false });
  await p2.waitForFunction(() => window.LE.expert && window.LE.expert.active());
  await p2.waitForFunction(() => /Open a photo/.test((document.querySelector('.sx-toast.is-on') || {}).textContent || ''), null, { timeout: 8000 });
  await photo(p2);
  await p2.waitForFunction(() => window.LE.expert.tools.active() === 'liquify', null, { timeout: 8000 });
  await p2.waitForTimeout(300);
  h.assert(!/Open a photo/.test(await toastText(p2)), 'the hint is gone once the photo is open');
  for (const [pg, cat] of [['colour-grading', 'colour'], ['creative-effects', 'creative'], ['product-shadows', 'composite'], ['compositing', 'composite']]) {
    const r = await p2.request.get(base + '/' + pg + '/');
    h.assert((await r.text()).includes('studio/?mode=expert&tab=develop&cat=' + cat), pg + ' opens the ' + cat + ' category');
  }
  h.assert.noErrors(page);
  h.assert.noErrors(p2);
};

cases['phone: a link to Expert says why the simple editor opened'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844, touch: true, query: '?mode=expert&tool=liquify', photo: false });
  await page.waitForTimeout(600);
  const t = await page.evaluate(() => (document.querySelector('.sx-toast') || {}).textContent || '');
  h.assert(/tablet or computer/.test(t), 'the toast explains: ' + t);
  h.assert(!/—/.test(t), 'no em dash');
  h.assert(!(await page.evaluate(() => !!(window.LE.expert && window.LE.expert.active && window.LE.expert.active()))), 'Expert stays off on a phone');
  h.assert.noErrors(page);
};

cases['cards speak plainly; a 1280 x 720 laptop shows the cards and a layer row'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 1280, h: 720 });
  await expert(page, false);
  await page.evaluate(() => window.LE.fxBoot.load());
  await page.waitForFunction(() => window.LE.expert.defs().some((d) => d.id === 'exposure'));
  await page.evaluate(() => window.LE.expert.workspace.components().develop.cat('light'));
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => { const c = document.querySelector('#xp-right .xp-card[data-card="exposure"] .xp-card-txt small'); return c ? c.textContent : ''; });
  h.assert(s && !/linear light|stops/.test(s), 'Exposure says what it does in plain words: ' + s);
  h.assert.equal(await page.evaluate(() => window.LE.expert.inspector.summary(window.LE.expert.def('develop.tonemap'))).then((x) => /scene-referred/.test(x)), false, 'no "scene-referred" on a card');
  const g = await page.evaluate(() => {
    const dev = document.querySelector('#xp-right .xp-pane-dev'), head = dev.querySelector('.xp-insp-head'), lay = document.querySelector('#xp-right .xp-pane-lay');
    const row = lay.querySelector('.xp-lay-row'), foot = lay.querySelector('.xp-lay-foot');
    const d = dev.getBoundingClientRect(), hd = head.getBoundingClientRect(), r = row.getBoundingClientRect(), f = foot.getBoundingClientRect();
    return { cards: d.bottom - hd.bottom, rowBottom: r.bottom, footTop: f.top };
  });
  h.assert(g.cards >= 150, 'the develop cards get at least 150 px: ' + JSON.stringify(g));
  h.assert(g.rowBottom <= g.footTop + 1, 'the first layer row is above the foot, not under it: ' + JSON.stringify(g));
  h.assert.noErrors(page);
};

module.exports = cases;

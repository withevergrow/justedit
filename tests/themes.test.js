'use strict';
/* Light and dark: console stays empty, the primary action's text meets WCAG AA (4.5:1) against its own background
   (computed style; .btn-gold is the old name of .btn-primary), the theme toggle flips and persists. */
const cases = {};
const h0 = require('./lib/harness');

const primaryInks = (page) => h0.inkContrast(page, '.btn-primary:not(:disabled), .btn-gold:not(:disabled)');
const wrong = (list) => list.filter((g) => g.ratio < 4.5);

['light', 'dark'].forEach((theme) => {
  cases[theme + ': home page has no console errors and a primary call to action'] = async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/', 'desktop', theme);
    await page.waitForTimeout(400);
    h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), theme, 'theme applied');
    h.assert.noErrors(page);
    h.assert((await primaryInks(page)).length >= 1, 'a primary button exists on the home page');
  };
  cases[theme + ': home page primary buttons meet AA contrast (4.5:1) by computed style'] = async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/', 'desktop', theme);
    await page.waitForTimeout(400);
    const g = await primaryInks(page);
    h.assert(g.length >= 1, 'a primary button exists on the home page');
    h.assert(wrong(g).length === 0, 'primary buttons under 4.5:1: ' + JSON.stringify(wrong(g)));
  };
  cases[theme + ': studio start screen and an open design have no console errors, primary buttons meet AA'] = async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/studio/', 'desktop', theme);
    await page.waitForSelector('.sh-search input');
    let g = await primaryInks(page);
    /* WP1 (spec §5.3, §9.1): the home shows no header Download, so it may have no .btn-primary at all; any it has meet AA */
    h.assert(wrong(g).length === 0, 'start screen primary: ' + JSON.stringify(wrong(g)));
    await (await h.sizeCards(page)).first().click();
    await page.waitForFunction(() => document.getElementById('sx-start').hidden);
    await h.addPhoto(page, h.PHOTO(0));
    g = await primaryInks(page);
    h.assert(g.length >= 1 && wrong(g).length === 0, 'an open design has the filled Download, at AA: ' + JSON.stringify(wrong(g)));
    for (const id of ['design', 'elements', 'text', 'adjust', 'filters', 'layers', 'projects', 'export']) {
      await h.openPanel(page, id);
      g = await primaryInks(page);
      h.assert(wrong(g).length === 0, id + ' panel primary buttons: ' + JSON.stringify(wrong(g)));
    }
    h.assert.noErrors(page);
  };
  cases[theme + ': studio dark/light surfaces: the workspace and panel backgrounds differ from the page text colour (readable)'] = async ({ browser, base, h }) => {
    const page = await h.openTheme(browser, base, '/studio/', 'desktop', theme);
    await page.waitForSelector('.sh-search input');
    const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const r = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.sx-start h1')); const bg = getComputedStyle(document.body).backgroundColor; return { fg: s.color, bg }; });
    const L1 = lum(r.fg), L2 = lum(r.bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    h.assert(ratio >= 4.5, 'heading contrast ' + ratio.toFixed(2) + ' (' + r.fg + ' on ' + r.bg + ')');
    if (theme === 'dark') h.assert(lum(r.bg) < 0.2, 'dark theme has a dark body: ' + r.bg);
  };
  cases[theme + ': PDF Studio, convert-to-pdf and a tool page load without errors, primary meets AA'] = async ({ browser, base, h }) => {
    for (const url of ['/pdf-studio/', '/convert-to-pdf/', '/json-formatter/']) {
      const page = await h.openTheme(browser, base, url, 'desktop', theme);
      await page.waitForTimeout(400);
      h.assert.noErrors(page);
      const g = await primaryInks(page);
      h.assert(wrong(g).length === 0, url + ' primary buttons: ' + JSON.stringify(wrong(g)));
      await page.context().close();
    }
  };
});

cases['theme toggle in the studio flips light/dark, repaints and remembers the choice after reload'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForSelector('.sh-search input');
  await (await h.sizeCards(page)).first().click();
  const t0 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const bg0 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  /* WP1: the theme switch moved from the header into the app menu (View). */
  await page.locator('#sx-head [data-cmd=fileMenu]').click();
  await (await h.menuItem(page, '[data-theme-toggle]')).click();   /* round 6: the menu has tabs (View) */
  await page.waitForTimeout(300);
  const t1 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const bg1 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  h.assert(t0 !== t1 && bg0 !== bg1, 'toggled: ' + t0 + ' -> ' + t1);
  await page.reload({ waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), t1, 'persisted after reload');
  h.assert.noErrors(page);
};
cases['dark studio: the scene workspace follows the theme (canvas pasteboard colour changes)'] = async ({ browser, base, h }) => {
  const a = await h.openTheme(browser, base, '/studio/', 'desktop', 'light');
  await a.waitForSelector('.sh-search input'); await (await h.sizeCards(a)).first().click();
  const wa = await a.evaluate(() => getComputedStyle(document.getElementById('sx-stage')).backgroundColor);
  const b = await h.openTheme(browser, base, '/studio/', 'desktop', 'dark');
  await b.waitForSelector('.sh-search input'); await (await h.sizeCards(b)).first().click();
  const wb = await b.evaluate(() => getComputedStyle(document.getElementById('sx-stage')).backgroundColor);
  h.assert(wa !== wb, 'stage background differs between themes: ' + wa + ' vs ' + wb);
};

/* ---------- Lumen and Folio (pass 5): selectable, persisted, their own type, AA by computed style in both modes ---------- */
const fs = require('fs');
const path = require('path');
const NEW_SKINS = ['lumen', 'folio'];
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const rgbOf = (c) => (String(c).match(/[\d.]+/g) || []).slice(0, 4).map(Number);
const lumOf = (c) => { const r = rgbOf(c); return 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]); };
const ratioOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
async function openSkinned(browser, base, url, skin, theme, vp) {
  const page = await h0.openTheme(browser, base, 'about:blank' === url ? '/' : url, vp || 'desktop', theme, {});
  await page.evaluate((k) => localStorage.setItem('le-skin', k), skin);
  await page.reload({ waitUntil: 'networkidle' });
  return page;
}
/* Resolved colours of token pairs, read by computed style on probe elements (so var() chains and colour-mix are real). */
const PAIRS = [['--ink', '--bg'], ['--ink', '--surface'], ['--muted', '--bg'], ['--muted', '--surface'], ['--faint', '--surface-2'], ['--accent', '--bg'], ['--accent', '--surface'],
  ['--accent', '--selected-bg'], ['--on-primary', '--primary'], ['--on-primary', '--primary-hover'], ['--side-text', '--side'], ['--side-dim', '--side'], ['--err', '--surface'], ['--ok', '--surface'], ['--warn', '--surface']];
const RINGS = [['--focus-ring', '--bg'], ['--focus-ring', '--surface'], ['--primary-edge', '--surface'], ['--side-accent', '--side']];
async function tokenRatios(page) {
  return page.evaluate(([P, R]) => {
    const probe = (fg, bg) => { const d = document.createElement('i'); d.style.cssText = 'position:fixed;color:var(' + fg + ');background-color:var(' + bg + ')'; document.body.appendChild(d); const cs = getComputedStyle(d); const o = [cs.color, cs.backgroundColor]; d.remove(); return o; };
    return { text: P.map(([a, b]) => [a, b].concat(probe(a, b))), rings: R.map(([a, b]) => [a, b].concat(probe(a, b))) };
  }, [PAIRS, RINGS]);
}

NEW_SKINS.forEach((skin) => {
  cases[skin + ': selectable in the Appearance picker, applied at once and persisted after reload'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.addInitScript(() => { try { document.startViewTransition = undefined; } catch (e) {} });
    await page.evaluate(() => { try { document.startViewTransition = undefined; } catch (e) {} });
    await page.click('.le-top [data-appearance]');
    await page.waitForSelector('#le-appearance[open] .ap-card');
    const cards = await page.$$eval('#le-appearance .ap-card', (l) => l.map((c) => [c.getAttribute('data-ap-skin'), c.getAttribute('data-le-help'), !!c.querySelector('[data-skin-preview]')]));
    h.assert(cards.length >= 7, 'seven themes in the picker: ' + cards.length);
    h.assert(cards.every((c) => c[1] === 'theme-' + c[0] && c[2]), 'every card has a help id and a live miniature: ' + JSON.stringify(cards));
    /* The miniature draws with the theme's own tokens, not the active theme's. */
    const prev = await page.$eval('#le-appearance [data-skin-preview="' + skin + '"]', (e) => getComputedStyle(e).fontFamily);
    h.assert(skin === 'lumen' ? /LE Inter/.test(prev) : /Instrument Serif/.test(prev), 'miniature uses the theme face: ' + prev);
    await page.click('#le-appearance .ap-card[data-ap-skin="' + skin + '"]');
    await page.waitForFunction((k) => document.documentElement.getAttribute('data-skin') === k, skin, { timeout: 1500 });
    h.assert.equal(await page.$eval('#le-appearance .ap-card[data-ap-skin="' + skin + '"]', (c) => c.getAttribute('aria-checked')), 'true', 'card shows as chosen');
    h.assert.equal(await page.evaluate(() => localStorage.getItem('le-skin')), skin, 'stored');
    await page.reload({ waitUntil: 'networkidle' });
    h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-skin')), skin, 'persists after reload');
    const font = await page.evaluate(() => [getComputedStyle(document.body).fontFamily, getComputedStyle(document.querySelector('h1')).fontFamily]);
    h.assert(/LE Inter/.test(font[0]), skin + ' sets its interface in Inter: ' + font[0]);
    if (skin === 'folio') h.assert(/Instrument Serif/.test(font[1]), 'Folio headlines are the serif: ' + font[1]);
    h.assert.noErrors(page);
  };
  ['light', 'dark'].forEach((theme) => {
    cases[skin + ' ' + theme + ': key text pairs reach AA (4.5:1) and rings 3:1 by computed style; primary buttons pass on home, studio and PDF Studio'] = async ({ browser, base, h }) => {
      let page = await openSkinned(browser, base, '/', skin, theme);
      h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-skin')), skin, 'skin applied');
      const r = await tokenRatios(page);
      const bad = r.text.filter((x) => ratioOf(x[2], x[3]) < 4.5).map((x) => x[0] + ' on ' + x[1] + ' ' + ratioOf(x[2], x[3]).toFixed(2))
        .concat(r.rings.filter((x) => ratioOf(x[2], x[3]) < 3).map((x) => x[0] + ' on ' + x[1] + ' ' + ratioOf(x[2], x[3]).toFixed(2)));
      h.assert(bad.length === 0, skin + ' ' + theme + ': ' + bad.join('; '));
      let g = await primaryInks(page);
      h.assert(g.length >= 1 && wrong(g).length === 0, 'home primary: ' + JSON.stringify(wrong(g)));
      await page.context().close();
      page = await openSkinned(browser, base, '/studio/', skin, theme);
      await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await page.evaluate(() => window.LEStudio.useSample());
      await page.waitForTimeout(400);
      g = await primaryInks(page);
      h.assert(g.length >= 1 && wrong(g).length === 0, 'studio primary: ' + JSON.stringify(wrong(g)));
      h.assert(await h.noOverflow(page), 'studio fits');
      h.assert.noErrors(page);
      await page.context().close();
      page = await openSkinned(browser, base, '/pdf-studio/', skin, theme);
      /* Blank PDF sits in "All PDF jobs" on the new start screen; the old start button stays in the page, hidden. */

      await page.waitForFunction(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].some((x) => /Blank PDF/.test(x.textContent)));

      await page.evaluate(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].find((x) => /Blank PDF/.test(x.textContent)).click());
      await page.waitForFunction(() => document.body.classList.contains('ps-has-doc'));
      await page.waitForTimeout(300);
      g = await primaryInks(page);
      h.assert(g.length >= 1 && wrong(g).length === 0, 'PDF Studio primary: ' + JSON.stringify(wrong(g)));
      h.assert.noErrors(page);
    };
  });
});

cases['theme help: every theme in the picker has an explainer in assets/data/help/themes.json'] = async ({ h }) => {
  const help = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'help', 'themes.json'), 'utf8'));
  const app = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'app.js'), 'utf8');
  const ids = [...app.matchAll(/\{ id: '(\w+)', name: '\w+', note:/g)].map((m) => m[1]);
  h.assert(ids.length >= 7 && ids.includes('lumen') && ids.includes('folio'), 'skins: ' + ids.join(', '));
  ids.concat(['mode']).forEach((id) => { const e = help['theme-' + id]; h.assert(e && e.title && e.short && e.long && Array.isArray(e.where), 'help for theme-' + id); });
};

module.exports = cases;

'use strict';
/* Themes (html[data-skin], assets/css/le-skins.css on top of the token table in app.css):
   Aqua is the default for new visitors; every theme applies on the first frame and differs at a glance; a saved choice
   persists; nothing scrolls sideways at 360 px; the main text reaches 4.5:1 in every theme and mode by computed style;
   Aqua's own icons come from one small sprite that only Aqua loads. */
const fs = require('fs');
const path = require('path');
const h0 = require('./lib/harness');

const ROOT = path.join(__dirname, '..');
const SKINS = ['aqua', 'clear', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];
const MODES = ['light', 'dark'];
const cases = {};

const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const rgba = (c) => { const m = String(c).match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
const lum = (c) => { const r = rgba(c); return 0.2126 * lin(r[0]) + 0.7152 * lin(r[1]) + 0.0722 * lin(r[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* A page with the theme and mode stored before any script runs (skin null = a new visitor who never chose). */
async function openSkin(browser, base, url, skin, mode, vp) {
  const v = h0.VIEWPORTS[vp || 'desktop'];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: mode || 'light' });
  await ctx.addInitScript(([k, t]) => {
    try {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('le-theme', t);
        localStorage.setItem('le-studio-coach', '"done"');
        if (k) localStorage.setItem('le-skin', k); else localStorage.removeItem('le-skin');
      }
    } catch (e) {}
    /* What <html> carries when <body> starts (nothing can paint before that); rAF is not reliable on every page headless. */
    new MutationObserver((l, o) => { if (document.body) { window.__firstSkin = document.documentElement.getAttribute('data-skin'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
  }, [skin, mode || 'light']);
  const page = await ctx.newPage();
  page.errors = [];
  page.requests = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('request', (r) => page.requests.push(r.url()));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  return page;
}
const attrOf = (skin) => (skin === 'clear' ? null : skin);

/* Text colour against the colour actually behind it: the element's ancestors' backgrounds composited bottom-up. */
function textPairs(page, sels) {
  return page.evaluate((list) => {
    const parse = (c) => { const m = String(c).match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
    const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); if (!a) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a); };
    const behind = (el) => {
      const chain = [];
      for (let e = el; e; e = e.parentElement) chain.push(parse(getComputedStyle(e).backgroundColor));
      let c = parse(getComputedStyle(document.documentElement).colorScheme === 'dark' ? 'rgb(0,0,0)' : 'rgb(255,255,255)');
      for (let i = chain.length - 1; i >= 0; i--) c = over(chain[i], c);
      return 'rgb(' + c.slice(0, 3).map(Math.round).join(',') + ')';
    };
    return list.map((q) => {
      const e = [...document.querySelectorAll(q)].find((x) => x.getBoundingClientRect().width > 0 && getComputedStyle(x).visibility !== 'hidden');
      if (!e) return [q, null, null];
      const cs = getComputedStyle(e);
      const fg = parse(cs.color), bg = parse(behind(e));
      const c = fg[3] < 1 ? [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])) : fg;
      return [q, 'rgb(' + c.slice(0, 3).map(Math.round).join(',') + ')', behind(e)];
    });
  }, sels);
}

cases['default: a new visitor gets Aqua on the first frame, the picker marks it, and nothing is stored until they choose'] = async ({ browser, base, h }) => {
  for (const url of ['/', '/studio/', '/pdf-studio/']) {
    const page = await openSkin(browser, base, url, null, 'light');
    h.assert.equal(await page.evaluate(() => window.__firstSkin), 'aqua', url + ': Aqua on the first frame');
    h.assert.equal(await page.evaluate(() => window.LE.appearance.skin()), 'aqua', url + ': LE.appearance.skin()');
    h.assert.equal(await page.evaluate(() => localStorage.getItem('le-skin')), null, url + ': nothing stored for a new visitor');
    h.assert.noErrors(page);
    await page.context().close();
  }
  const page = await openSkin(browser, base, '/', null, 'light');
  await page.click('.le-top [data-appearance]');
  await page.waitForSelector('#le-appearance[open] .ap-card');
  const first = await page.$$eval('#le-appearance .ap-card', (l) => l.map((c) => [c.getAttribute('data-ap-skin'), c.getAttribute('aria-checked')]));
  h.assert.equal(first[0][0], 'aqua', 'Aqua is the first card');
  h.assert.equal(first.filter((c) => c[1] === 'true').map((c) => c[0]).join(), 'aqua', 'only Aqua is checked: ' + JSON.stringify(first));
  h.assert.equal(first.length, SKINS.length, 'every theme has a card');
  /* The miniature is a small editor: title bar, rail, panel and canvas, drawn in its own theme's tokens. */
  const mock = await page.$$eval('#le-appearance [data-skin-preview]', (l) => l.map((p) => [p.getAttribute('data-skin-preview'), !!p.querySelector('.ap-rail'), !!p.querySelector('.ap-panel'), !!p.querySelector('.ap-canvas'), getComputedStyle(p.querySelector('.ap-rail')).backgroundColor]));
  h.assert(mock.every((m) => m[1] && m[2] && m[3]), 'every miniature has a rail, a panel and a canvas');
  h.assert(new Set(mock.map((m) => m[4])).size >= 5, 'the miniatures look different (rail colours): ' + mock.map((m) => m[0] + ' ' + m[4]).join(', '));
  await page.context().close();
};

cases['every theme applies before the first frame and looks different from the others'] = async ({ browser, base, h }) => {
  const prints = {};
  for (const skin of SKINS) {
    const page = await openSkin(browser, base, '/studio/', skin, 'light');
    h.assert.equal(await page.evaluate(() => window.__firstSkin), attrOf(skin), skin + ': on <html> before the first frame');
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.useSample());
    await page.evaluate(() => window.LEStudio.openPanel('adjust'));
    await page.waitForTimeout(400);
    prints[skin] = await page.evaluate(() => {
      const g = (q, p) => { const e = document.querySelector(q); return e ? getComputedStyle(e)[p] : ''; };
      return [g('.sx-rail', 'backgroundColor'), g('.sx-panel-title h2', 'fontFamily').split(',')[0], g('.sx-panel-title h2', 'fontSize'), g('.sx-panel', 'borderTopLeftRadius'),
        g('.sx-rail-btn[aria-pressed="true"] .sx-rail-ic', 'backgroundColor'), g('.sx-download', 'backgroundColor'), g('.sx-head', 'borderBottomWidth'), getComputedStyle(document.documentElement).getPropertyValue('--btn-radius').trim()].join(' | ');
    });
    h.assert.noErrors(page);
    await page.context().close();
  }
  const seen = {};
  Object.keys(prints).forEach((k) => { h.assert(!seen[prints[k]], k + ' looks the same as ' + seen[prints[k]] + ': ' + prints[k]); seen[prints[k]] = k; });
  /* At a glance: at least four of the eight signals differ between any two themes. */
  for (let i = 0; i < SKINS.length; i++) for (let j = i + 1; j < SKINS.length; j++) {
    const a = prints[SKINS[i]].split(' | '), b = prints[SKINS[j]].split(' | ');
    const d = a.filter((x, n) => x !== b[n]).length;
    h.assert(d >= 4, SKINS[i] + ' and ' + SKINS[j] + ' differ in only ' + d + ' of 8 signals:\n' + prints[SKINS[i]] + '\n' + prints[SKINS[j]]);
  }
};

cases['a saved theme persists across reloads and pages; Clear is stored too, so it is not mistaken for a new visitor'] = async ({ browser, base, h }) => {
  const page = await openSkin(browser, base, '/', null, 'light');
  await page.addInitScript(() => { try { document.startViewTransition = undefined; } catch (e) {} });
  await page.evaluate(() => { try { document.startViewTransition = undefined; } catch (e) {} });
  await page.click('.le-top [data-appearance]');
  await page.waitForSelector('#le-appearance[open] .ap-card');
  await page.click('#le-appearance .ap-card[data-ap-skin="folio"]');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-skin') === 'folio', null, { timeout: 1500 });
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-skin')), 'folio', 'stored');
  await page.reload({ waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => window.__firstSkin), 'folio', 'Folio on the first frame after reload');
  await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => window.__firstSkin), 'folio', 'Folio on another page');
  await page.evaluate(() => window.LE.appearance.setSkin('clear'));
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-skin')), 'clear', 'Clear is stored');
  await page.reload({ waitUntil: 'networkidle' });
  h.assert.equal(await page.evaluate(() => window.__firstSkin), null, 'Clear is the theme with no attribute');
  h.assert.equal(await page.evaluate(() => window.LE.appearance.skin()), 'clear', 'and it is still Clear, not the Aqua default');
  await page.evaluate(() => window.LE.appearance.setSkin('aqua'));
  h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-skin')), 'aqua', 'back to Aqua at once');
  h.assert.noErrors(page);
};

cases['Aqua icons: one sprite under 60 KB, loaded only in Aqua, drawn as masks on the studio rails; other themes keep their icons'] = async ({ browser, base, h }) => {
  const size = fs.statSync(path.join(ROOT, 'assets', 'icons', 'aqua-symbols.svg')).size;
  h.assert(size < 60 * 1024, 'sprite is ' + size + ' bytes');
  const sprite = fs.readFileSync(path.join(ROOT, 'assets', 'icons', 'aqua-symbols.svg'), 'utf8');
  h.assert(!/<script|on\w+=|href=/i.test(sprite), 'the sprite is drawing only');
  for (const [url, rail] of [['/studio/', '.sx-rail .sx-rail-btn svg'], ['/pdf-studio/', '.ps-rail [data-panel] > svg']]) {
    let page = await openSkin(browser, base, url, 'aqua', 'light');
    await page.waitForFunction(() => document.documentElement.classList.contains('le-aq-icons'), null, { timeout: 5000 });
    /* The studio home (WP5) has no rail; the rail is there once a design is open. */
    if (url === '/studio/') { await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene); await page.evaluate(() => window.LEStudio.useSample()); await page.waitForSelector('.sx-rail .sx-rail-btn svg', { state: 'visible' }); }
    /* The PDF Studio has no rail before a file either: start a blank PDF. */
    if (url === '/pdf-studio/') {
      await page.waitForFunction(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].some((x) => /Blank PDF/.test(x.textContent)));
      await page.evaluate(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].find((x) => /Blank PDF/.test(x.textContent)).click());
      await page.waitForFunction(() => document.body.classList.contains('ps-has-doc'));
      await page.waitForSelector(rail, { state: 'visible' });
    }
    const r = await page.evaluate((q) => [...document.querySelectorAll(q)].filter((s) => s.getBoundingClientRect().width > 0).map((s) => { const cs = getComputedStyle(s); return [s.getAttribute('data-icon') || s.parentElement.getAttribute('data-panel'), (cs.maskImage || cs.webkitMaskImage || '').slice(0, 30), cs.opacity]; }), rail);
    h.assert(r.length >= 6, url + ': rail icons found ' + r.length);
    const masked = r.filter((x) => /^url\("data:image\/svg\+xml/.test(x[1]));
    h.assert(masked.length >= r.length - 1, url + ': Aqua draws the rail icons: ' + JSON.stringify(r.filter((x) => !/^url/.test(x[1]))));
    h.assert(r.every((x) => x[2] === '1'), url + ': rail icons are visible once the sprite is in');
    h.assert(page.requests.filter((u) => /aqua-symbols\.svg/.test(u)).length === 1, url + ': one sprite request');
    h.assert.noErrors(page);
    /* Switching away puts the shared icons back without a reload. */
    await page.evaluate(() => { document.startViewTransition = undefined; window.LE.appearance.setSkin('lumen'); });
    const after = await page.evaluate((q) => { const s = document.querySelector(q); const cs = getComputedStyle(s); return cs.maskImage || cs.webkitMaskImage; }, rail);
    h.assert(!/^url/.test(after || ''), url + ': Lumen shows the shared icons: ' + after);
    await page.context().close();
    page = await openSkin(browser, base, url, 'graphite', 'light');
    await page.waitForTimeout(300);
    h.assert(!page.requests.some((u) => /aqua-symbols|le-skin-icons/.test(u)), url + ': other themes never download the Aqua icons');
    await page.context().close();
  }
};

cases['every theme and mode: nothing scrolls sideways at 360 px on home, studio and PDF Studio'] = async ({ browser, base, h }) => {
  const bad = [];
  for (const skin of SKINS) for (const mode of MODES) for (const url of ['/', '/studio/', '/pdf-studio/']) {
    const page = await openSkin(browser, base, url, skin, mode, 'small');
    if (url === '/studio/') { await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene); await page.evaluate(() => window.LEStudio.useSample()); await page.waitForTimeout(250); }
    if (!(await h.noOverflow(page))) bad.push(skin + ' ' + mode + ' ' + url);
    if (page.errors.length) bad.push(skin + ' ' + mode + ' ' + url + ' errors: ' + page.errors.slice(0, 2).join(' | '));
    await page.context().close();
  }
  h.assert(bad.length === 0, bad.join('\n'));
};

/* The main text: page text and headings on the home page; the header, rail labels (resting and chosen), panel title and
   section labels in the Design Studio; the header and rail in the PDF Studio. */
const HOME = ['body', 'h1', '.hp-lead', '.le-top nav a', '.btn-primary'];
const STUDIO = ['.sx-name input', '.sx-rail-btn:not([aria-pressed="true"]) .sx-rail-lb', '.sx-rail-btn[aria-pressed="true"] .sx-rail-lb', '.sx-panel-title h2', '.le-fold-t', '.pk-sec-h h3', '.pk-slider label', '.sx-footbtn', '.sx-download'];
const PDF = ['.ps-brand-text', '.ps-rail button:not([aria-selected="true"])', '.ps-rail button[aria-selected="true"]', '.ps-panel-title', '.btn-primary'];
SKINS.forEach((skin) => {
  cases[skin + ': main text reaches 4.5:1 against what is behind it, light and dark'] = async ({ browser, base, h }) => {
    const bad = [];
    for (const mode of MODES) {
      let page = await openSkin(browser, base, '/', skin, mode);
      await page.waitForTimeout(1200);
      (await textPairs(page, HOME)).forEach(([q, fg, bg]) => { if (fg && ratio(fg, bg) < 4.5) bad.push(mode + ' home ' + q + ' ' + fg + ' on ' + bg + ' = ' + ratio(fg, bg).toFixed(2)); });
      await page.context().close();
      page = await openSkin(browser, base, '/studio/', skin, mode);
      await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await page.evaluate(() => window.LEStudio.useSample());
      await h.openPanel(page, 'adjust');
      const sp = await textPairs(page, STUDIO);
      h.assert(sp.filter((x) => x[1]).length >= 7, skin + ' ' + mode + ': studio text found: ' + sp.filter((x) => !x[1]).map((x) => x[0]).join(', '));
      sp.forEach(([q, fg, bg]) => { if (fg && ratio(fg, bg) < 4.5) bad.push(mode + ' studio ' + q + ' ' + fg + ' on ' + bg + ' = ' + ratio(fg, bg).toFixed(2)); });
      h.assert.noErrors(page);
      await page.context().close();
      page = await openSkin(browser, base, '/pdf-studio/', skin, mode);
      /* Blank PDF sits in "All PDF jobs" on the new start screen; the old start button stays in the page, hidden. */

      await page.waitForFunction(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].some((x) => /Blank PDF/.test(x.textContent)));

      await page.evaluate(() => [...document.querySelectorAll('#ps-empty button, #ps-empty a')].find((x) => /Blank PDF/.test(x.textContent)).click());
      await page.waitForFunction(() => document.body.classList.contains('ps-has-doc'));
      await page.waitForTimeout(300);
      (await textPairs(page, PDF)).forEach(([q, fg, bg]) => { if (fg && ratio(fg, bg) < 4.5) bad.push(mode + ' pdf ' + q + ' ' + fg + ' on ' + bg + ' = ' + ratio(fg, bg).toFixed(2)); });
      await page.context().close();
    }
    h.assert(bad.length === 0, skin + ':\n' + bad.join('\n'));
  };
});

cases['comfort: fallbacks without blur, with reduced transparency and reduced motion are declared for the glass themes'] = async ({ h }) => {
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'le-skins.css'), 'utf8');
  h.assert(/@supports not \(\(backdrop-filter[\s\S]{0,200}--aq-glass: var\(--bar-solid\)/.test(css), 'Aqua is solid without backdrop-filter');
  h.assert(/@media \(prefers-reduced-transparency: reduce\)[\s\S]{0,300}--aq-glass: var\(--bar-solid\)[\s\S]{0,200}--bar-filter: none/.test(css), 'reduced transparency turns Aqua solid');
  h.assert(/@media \(prefers-reduced-motion: reduce\)[\s\S]{0,200}--ease-spring: var\(--ease\)/.test(css), 'reduced motion drops the springs');
  /* Linked straight after app.css on every page that has it, so a theme is never a flash. */
  const pages = ['index.html', 'studio/index.html', 'pdf-studio/index.html', 'about/index.html'];
  pages.forEach((f) => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'); h.assert(/assets\/css\/app\.css">\s*<link rel="stylesheet" href="[^"]*assets\/css\/le-skins\.css">/.test(s), f + ' links le-skins.css after app.css'); });
};

cases['reduced transparency: Aqua and Lumen chrome turns solid'] = async ({ browser, base, h }) => {
  for (const skin of ['aqua', 'lumen']) {
    const page = await openSkin(browser, base, '/studio/', skin, 'light');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] }).catch(() => {});
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => window.LEStudio.useSample());
    await page.evaluate(() => window.LEStudio.openPanel('adjust'));
    await page.waitForTimeout(300);
    const supported = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
    if (supported) {
      const r = await page.evaluate(() => ['.sx-head', '.sx-rail', '.sx-panel'].map((q) => { const cs = getComputedStyle(document.querySelector(q)); return [q, cs.backgroundColor, cs.backdropFilter || cs.webkitBackdropFilter]; }));
      r.forEach(([q, bg, bf]) => h.assert(rgba(bg)[3] === 1 || /rgba?\(.*, 0\)/.test(bg), skin + ' ' + q + ' is solid: ' + bg));
    }
    await page.context().close();
  }
};

cases['every theme: the rail names and Edit photo\'s buttons show whole ("Background" was cut in Paper, Contrast, Folio, Lapis)'] = async ({ browser, base, h }) => {
  const SK = ['aqua', 'clear', 'lumen', 'lapis', 'graphite', 'paper', 'folio', 'contrast'];
  for (const skin of SK) {
    for (const mode of ['light', 'dark']) {
      const page = await openSkin(browser, base, '/studio/', attrOf(skin) || '', mode);
      await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
      await page.evaluate(() => window.LEStudio.useSample());
      await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'image'));
      await page.evaluate(() => { const S = window.LEStudio; const l = S.scene.layers().find((x) => x.type === 'image'); S.scene.select([l.id]); S.cmd('editPhoto'); });
      await page.waitForSelector('#sx-panel-body .ph-home .ph-tool', { timeout: 15000 });
      await page.waitForTimeout(300);
      const cut = await page.evaluate(() => {
        const rail = document.getElementById('sx-rail').getBoundingClientRect(), out = [];
        document.querySelectorAll('#sx-rail .sx-rail-lb').forEach((s) => {
          if (!s.offsetWidth) return;
          const r = s.getBoundingClientRect();
          if ((s.scrollWidth > s.clientWidth + 1 && getComputedStyle(s).overflow !== 'visible') || r.left < rail.left - 0.5 || r.right > rail.right + 0.5) out.push('rail:' + s.textContent);
        });
        document.querySelectorAll('#sx-panel-body .ph-home .ph-act span, #sx-panel-body .ph-home .ph-tool span, #sx-panel-body .ph-home .ph-q-l').forEach((s) => {
          if (s.offsetWidth && s.scrollWidth > s.clientWidth + 1) out.push('panel:' + s.textContent);
        });
        return out;
      });
      h.assert.equal(cut.length, 0, skin + ' ' + mode + ': cut off: ' + cut.join(', '));
      await page.context().close();
    }
  }
};

module.exports = cases;

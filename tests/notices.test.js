'use strict';
/* App notices (LEPwa showNotice: "works offline", update ready, install, out of space): a solid card in the theme's own
   surface and ink. Title and line read at AA (4.5:1) in every theme, light and dark, by computed style; the icon, the close
   button and the action at 3:1 or better. Close, action, Escape and auto-dismiss (paused while hovered or focused), a phone
   layout with 44 px targets and no sideways scroll, and no movement under reduced motion. */
const cases = {};

const SKINS = ['clear', 'aqua', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio'];

async function openWith(browser, base, h, o) {
  o = o || {};
  const v = h.VIEWPORTS[o.vp || 'desktop'];
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: 1,
    serviceWorkers: 'block', colorScheme: o.mode === 'dark' ? 'dark' : 'light', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(([k, t]) => {
    try {
      localStorage.setItem('le-theme', t); localStorage.setItem('it-theme', t);
      localStorage.setItem('le-studio-coach', '"done"');
      if (k && k !== 'clear') localStorage.setItem('le-skin', k); else if (k === 'clear') localStorage.setItem('le-skin', 'clear');
    } catch (e) {}
  }, [o.skin || null, o.mode || 'light']);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + (o.url || '/'), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEPwa && window.LEPwa._core && window.LEPwa._core.showNotice);
  return page;
}
/* The real "works offline" notice, as the worker's first-install message raises it. */
async function offlineNotice(page) {
  await page.evaluate(() => {
    localStorage.removeItem('le-pwa');
    const C = window.LEPwa._core;
    C.showNotice('offline', { icon: C.ICON.ready, title: 'JustEdit now works offline', text: '21 MB of app files are saved on this device.', actions: [{ label: 'Manage storage', run: function () { window.__ran = (window.__ran || 0) + 1; } }], dismiss: function () { window.__dismissed = true; }, ms: 8000 });
  });
  await page.waitForSelector('.lp-notice-offline.show');
  await page.waitForTimeout(400);
}
/* Contrast of each part against the colour it actually sits on (translucent fills composited over the card). */
function measure(page) {
  return page.evaluate(() => {
    /* rgb()/rgba(), or color(srgb r g b / a) with 0..1 channels (what color-mix() computes to). */
    const parse = (c) => {
      c = c || '';
      const m = c.replace(/^color\(srgb/, '').match(/[\d.]+/g) || [0, 0, 0];
      const k = /^color\(/.test(c) ? 255 : 1;
      return [m[0] * k, m[1] * k, m[2] * k, m[3] === undefined ? 1 : +m[3]];
    };
    const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100; };
    const n = document.querySelector('.lp-notice');
    const card = parse(getComputedStyle(n).backgroundColor);
    const page = parse(getComputedStyle(document.body).backgroundColor);
    const fill = (el) => over(parse(getComputedStyle(el).backgroundColor), card);
    const col = (el) => parse(getComputedStyle(el).color);
    const ic = n.querySelector('.lp-notice-ic'), btn = n.querySelector('.lp-btn'), x = n.querySelector('.lp-x');
    return {
      cardAlpha: card[3],
      bg: getComputedStyle(n).backgroundColor,
      title: ratio(col(n.querySelector('.lp-notice-tx b')), card),
      text: ratio(col(n.querySelector('.lp-notice-tx span')), card),
      icon: ratio(col(ic), fill(ic)),
      close: ratio(col(x), card),
      action: ratio(col(btn), fill(btn)),
      edge: ratio(card, over(page, [255, 255, 255, 1])),
      shadow: getComputedStyle(n).boxShadow !== 'none'
    };
  });
}

['light', 'dark'].forEach((mode) => {
  cases[mode + ': the "works offline" notice reads at AA in every theme (computed style)'] = async ({ browser, base, h }) => {
    const bad = [];
    for (const skin of SKINS) {
      const page = await openWith(browser, base, h, { skin, mode });
      await offlineNotice(page);
      const m = await measure(page);
      const where = skin + '/' + mode;
      if (m.cardAlpha < 1) bad.push(where + ': card is see-through (' + m.bg + ')');
      if (m.title < 4.5) bad.push(where + ': title ' + m.title);
      if (m.text < 4.5) bad.push(where + ': line ' + m.text);
      if (m.icon < 3) bad.push(where + ': icon ' + m.icon);
      if (m.close < 3) bad.push(where + ': close ' + m.close);
      if (m.action < 4.5) bad.push(where + ': action ' + m.action);
      if (!m.shadow) bad.push(where + ': no elevation');
      h.assert.noErrors(page, [/404/]);
      await page.context().close();
    }
    h.assert(!bad.length, 'notice contrast: ' + bad.join('; '));
  };
});

cases['every notice kind (update, install, out of space) reads at AA, one filled action at most'] = async ({ browser, base, h }) => {
  for (const mode of ['light', 'dark']) {
    const page = await openWith(browser, base, h, { skin: 'aqua', mode });
    for (const kind of [
      { id: 'update', o: { title: 'A new version of JustEdit is ready', text: 'It takes a second.', actions: [{ label: 'Update now', primary: true }, { label: 'Later' }] } },
      { id: 'install', o: { title: 'Keep JustEdit one tap away', text: 'Install it to open like an app and work offline.', actions: [{ label: 'Install', primary: true }, { label: 'Not now' }] } },
      { id: 'quota', o: { title: 'Space for JustEdit is running low', text: 'Free up space now so your next save does not fail.', actions: [{ label: 'Free up space', primary: true }, { label: 'See what is stored' }] } }
    ]) {
      await page.evaluate((k) => { const C = window.LEPwa._core; C.hideNotice(null, true); k.o.actions.forEach((a) => { a.run = () => {}; }); k.o.icon = C.ICON.spark; C.showNotice(k.id, k.o); }, kind);
      await page.waitForSelector('.lp-notice-' + kind.id + '.show');
      await page.waitForTimeout(350);
      const m = await measure(page);
      h.assert(m.title >= 4.5 && m.text >= 4.5 && m.icon >= 3 && m.close >= 3, mode + ' ' + kind.id + ': ' + JSON.stringify(m));
      const prim = await page.$$eval('.lp-notice .lp-btn.lp-primary', (l) => l.map((b) => { const s = getComputedStyle(b); return [s.color, s.backgroundColor]; }));
      h.assert.equal(prim.length, 1, kind.id + ': one filled action');
      const pr = await h.inkContrast(page, '.lp-notice .lp-btn.lp-primary');
      h.assert(pr[0].ratio >= 4.5, kind.id + ' filled action at AA: ' + JSON.stringify(pr));
      h.assert.equal(await page.getAttribute('.lp-notice', 'role'), kind.id === 'quota' ? 'alert' : 'status', kind.id + ': role');
    }
    await page.context().close();
  }
};

cases['offline notice: compact quiet action, close, Escape, action runs, sized like the app'] = async ({ browser, base, h }) => {
  const page = await openWith(browser, base, h, { skin: 'clear', mode: 'light' });
  await offlineNotice(page);
  const box = await page.evaluate(() => {
    const n = document.querySelector('.lp-notice'), b = n.querySelector('.lp-btn'), x = n.querySelector('.lp-x');
    const r = n.getBoundingClientRect();
    return { w: n.offsetWidth, right: innerWidth - r.right, bottom: innerHeight - r.bottom, bh: b.offsetHeight, bw: b.offsetWidth, primary: b.classList.contains('lp-primary'), xw: x.offsetWidth, label: x.getAttribute('aria-label'), labelled: !!document.getElementById(n.getAttribute('aria-labelledby')) };
  });
  h.assert(!box.primary, 'Manage storage is a quiet (secondary) action, not a big filled button');
  h.assert(box.bh <= 36 && box.bh >= 28, 'compact action height ' + box.bh);
  h.assert(box.bw < 200, 'action is not stretched: ' + box.bw);
  h.assert(box.w <= 400 && box.w >= 320, 'card width ' + box.w);
  h.assert(box.right >= 12 && box.bottom >= 12, 'card sits inside the corner');
  h.assert(box.xw >= 28 && box.label === 'Close', 'close button');
  h.assert(box.labelled, 'labelled by its title');
  /* Hover shows a fill on the close button; keyboard focus shows a ring. */
  const before = await page.$eval('.lp-notice .lp-x', (x) => getComputedStyle(x).backgroundColor);
  await page.hover('.lp-notice .lp-x');
  await page.waitForTimeout(250);
  const after = await page.$eval('.lp-notice .lp-x', (x) => getComputedStyle(x).backgroundColor);
  h.assert(before !== after, 'close button has a hover state');
  await page.focus('.lp-notice .lp-btn');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = await page.$eval('.lp-notice .lp-btn', (b) => getComputedStyle(b).outlineStyle);
  h.assert(ring !== 'none', 'focus ring on the action');
  await page.click('.lp-notice .lp-btn');
  await page.waitForFunction(() => !document.querySelector('.lp-notice'));
  h.assert.equal(await page.evaluate(() => window.__ran), 1, 'action ran once and the notice closed');
  await offlineNotice(page);
  await page.click('.lp-notice .lp-x');
  await page.waitForFunction(() => !document.querySelector('.lp-notice'));
  h.assert(await page.evaluate(() => window.__dismissed === true), 'close calls dismiss');
  await offlineNotice(page);
  await page.focus('.lp-notice .lp-x');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.lp-notice'));
  h.assert.noErrors(page, [/404/]);
};

cases['auto-dismiss waits while the pointer rests on it, then closes'] = async ({ browser, base, h }) => {
  const page = await openWith(browser, base, h, { skin: 'aqua', mode: 'light' });
  await page.evaluate(() => { const C = window.LEPwa._core; C.showNotice('offline', { icon: C.ICON.ready, title: 'JustEdit now works offline', text: 'Saved.', actions: [], ms: 1200 }); });
  await page.waitForSelector('.lp-notice.show');
  await page.hover('.lp-notice-tx');
  await page.waitForTimeout(1900);
  h.assert(await page.$('.lp-notice.show'), 'still there while hovered');
  await page.mouse.move(5, 5);
  await page.waitForFunction(() => !document.querySelector('.lp-notice'), null, { timeout: 4000 });
  /* Without a pointer on it, it closes on its own. */
  await page.evaluate(() => { const C = window.LEPwa._core; C.showNotice('offline', { icon: C.ICON.ready, title: 'Saved', ms: 600 }); });
  await page.waitForSelector('.lp-notice');
  await page.waitForFunction(() => !document.querySelector('.lp-notice'), null, { timeout: 3000 });
  /* A notice without ms (update ready) stays. */
  await page.evaluate(() => { const C = window.LEPwa._core; C.showNotice('update', { title: 'A new version of JustEdit is ready', actions: [{ label: 'Update now', primary: true, run: () => {} }] }); });
  await page.waitForTimeout(2500);
  h.assert(await page.$('.lp-notice-update.show'), 'update notice waits for the person');
};

cases['phone: full width inside the safe area, 44 px targets, no sideways scroll; studio clears the tab bar'] = async ({ browser, base, h }) => {
  for (const url of ['/', '/studio/']) {
    const page = await openWith(browser, base, h, { skin: 'aqua', mode: 'light', vp: 'phone', url });
    await offlineNotice(page);
    const m = await page.evaluate(() => {
      const n = document.querySelector('.lp-notice'), r = n.getBoundingClientRect();
      const t = (sel) => { const b = n.querySelector(sel).getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
      const tab = document.querySelector('.sx-tabs, #sx-tabs, .sx-tabbar');
      return { left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, x: t('.lp-x'), btn: t('.lp-btn'), tabTop: tab && tab.offsetParent ? tab.getBoundingClientRect().top : null, cardBottom: r.bottom };
    });
    h.assert(m.left >= 12 && m.right >= 12, url + ': inside the edges ' + JSON.stringify(m));
    h.assert(m.x[0] >= 44 && m.x[1] >= 44, url + ': close is 44 px ' + m.x);
    h.assert(m.btn[1] >= 44, url + ': action is 44 px tall ' + m.btn);
    h.assert(await h.noOverflow(page), url + ': no sideways scroll');
    if (m.tabTop != null) h.assert(m.cardBottom <= m.tabTop + 1, url + ': above the tab bar');
    await page.context().close();
  }
};

cases['reduced motion: the notice fades only, never moves'] = async ({ browser, base, h }) => {
  const page = await openWith(browser, base, h, { skin: 'aqua', mode: 'light', reduced: true });
  const t = await page.evaluate(() => {
    const C = window.LEPwa._core;
    const el = C.showNotice('offline', { icon: C.ICON.ready, title: 'JustEdit now works offline' });
    return getComputedStyle(el).transform;
  });
  h.assert(t === 'none', 'no transform before it shows: ' + t);
  await page.waitForSelector('.lp-notice.show');
  await page.click('.lp-notice .lp-x');
  h.assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.lp-notice') || document.body).transform), 'none', 'no transform while leaving');
};

module.exports = cases;

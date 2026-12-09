/* The first-run welcome (assets/js/le-welcome.js) in the Design Studio and the PDF Studio. Automated browsers never see it
   unless the test opts in with window.LE_WELCOME_TEST = true, so every other test file is left alone. */
'use strict';

async function openOptIn(h, browser, base, url, vp) {
  const page = await h.open(browser, base, url, vp, {});
  return page;
}
/* h.open makes its own context: opt in before the first page script runs by reloading with the init script added. */
async function welcomePage(h, browser, base, url, vp) {
  const page = await openOptIn(h, browser, base, url, vp);
  await page.context().addInitScript(() => { window.LE_WELCOME_TEST = true; });
  await page.evaluate(() => { try { localStorage.removeItem('le-welcome'); } catch (e) {} });
  await page.reload({ waitUntil: 'networkidle' });
  return page;
}
async function shown(page) { await page.waitForSelector('dialog.lw.is-on', { timeout: 8000 }); }
async function stepTitle(page) { return page.evaluate(() => { const p = document.querySelector('.lw-page:not([hidden]) h2'); return p ? p.textContent : ''; }); }

module.exports = {
  'design desktop: shows once, pages through three steps, Start designing closes, never again': async ({ browser, base, h }) => {
    const page = await welcomePage(h, browser, base, '/studio/', 'desktop');
    await shown(page);
    h.assert.equal(await stepTitle(page), 'Welcome to the Design Studio');
    const t1 = await page.textContent('.lw-page:not([hidden])');
    h.assert(t1.includes('Works offline. Your bills, IDs, and photos never leave your device.'), 'privacy line');
    const coffee = await page.$eval('[data-lw-coffee]', (a) => ({ href: a.href, target: a.target, rel: a.rel, text: a.textContent.trim() }));
    h.assert.equal(coffee.href, 'https://buymeacoffee.com/withevergrow');
    h.assert.equal(coffee.target, '_blank');
    h.assert(/noopener/.test(coffee.rel) && /noreferrer/.test(coffee.rel), 'rel noopener noreferrer');
    h.assert.equal(coffee.text, 'Buy us a coffee');
    h.assert(await page.$eval('[data-lw-back]', (b) => b.hidden), 'no Back on the first step');
    await page.click('[data-lw-next]');
    h.assert.equal(await stepTitle(page), 'Where photos come from');
    h.assert(await page.isVisible('[data-lw-photos]'), 'photo sources button');
    await page.click('[data-lw-next]');
    h.assert.equal(await stepTitle(page), 'Use it offline');
    h.assert.equal((await page.textContent('[data-lw-next]')).trim(), 'Start designing');
    h.assert(await page.isVisible('[data-lw-install]'), 'install box');
    await page.click('[data-lw-back]');
    h.assert.equal(await stepTitle(page), 'Where photos come from');
    await page.keyboard.press('ArrowRight');
    h.assert.equal(await stepTitle(page), 'Use it offline');
    /* No em dashes anywhere in the copy. */
    const all = await page.$eval('dialog.lw', (d) => d.textContent);
    h.assert(!/—/.test(all), 'no em dash');
    await page.click('[data-lw-next]');
    await page.waitForSelector('dialog.lw', { state: 'detached', timeout: 3000 });
    h.assert(await page.evaluate(() => !!localStorage.getItem('le-welcome')), 'remembered');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    h.assert(!(await page.$('dialog.lw')), 'not shown on the second visit');
    /* Menu › Help › Show the welcome again; Esc closes it. */
    await page.evaluate(() => window.LEStudio.cmd('welcome'));
    await shown(page);
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog.lw', { state: 'detached', timeout: 3000 });
    h.assert.noErrors(page);
  },

  'design: the Help tab of the menu lists Show the welcome again': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await page.waitForFunction(() => window.LEStudio && window.LEWelcome);
    await page.evaluate(() => { localStorage.setItem('le-menu-tab', 'help'); });
    await page.click('[data-cmd="fileMenu"]');
    await page.waitForSelector('.sx-mm-card[data-cmd="welcome"]', { state: 'visible' });
    await page.click('.sx-mm-card[data-cmd="welcome"]');
    await shown(page);
    await page.click('[data-lw-close]');
    await page.waitForSelector('dialog.lw', { state: 'detached', timeout: 3000 });
  },

  'design phone: a sheet from the bottom, photo sources opens the setup': async ({ browser, base, h }) => {
    const page = await welcomePage(h, browser, base, '/studio/', 'phone');
    await shown(page);
    await page.waitForTimeout(300);
    const box = await page.$eval('.lw-card', (c) => { const r = c.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight }; });
    h.assert(Math.abs(box.bottom - box.h) <= 2, 'sheet sits on the bottom edge: ' + JSON.stringify(box));
    h.assert(box.left <= 1 && box.right >= box.w - 1, 'full width');
    await h.noOverflow(page);
    await page.click('[data-lw-next]');
    await page.click('[data-lw-photos]');
    await page.waitForSelector('dialog.lw', { state: 'detached', timeout: 3000 });
    await page.waitForSelector('.pls-ov', { timeout: 15000 });
    h.assert(await page.evaluate(() => !!localStorage.getItem('le-welcome')), 'counts as seen');
  },

  'pdf studio: where files go, Start closes, Settings brings it back': async ({ browser, base, h }) => {
    const page = await welcomePage(h, browser, base, '/pdf-studio/', 'desktop');
    await shown(page);
    h.assert.equal(await stepTitle(page), 'Welcome to the PDF Studio');
    await page.click('[data-lw-next]');
    h.assert.equal(await stepTitle(page), 'Where your files go');
    h.assert(!(await page.$('[data-lw-photos]')), 'no photo button in the PDF Studio');
    await page.click('[data-lw-next]');
    h.assert.equal((await page.textContent('[data-lw-next]')).trim(), 'Start');
    await page.click('[data-lw-next]');
    await page.waitForSelector('dialog.lw', { state: 'detached', timeout: 3000 });
    await page.click('[data-act="settings"]');
    await page.waitForSelector('[data-ps-welcome]', { state: 'visible', timeout: 8000 });
    await page.click('[data-ps-welcome]');
    await shown(page);
    h.assert.noErrors(page);
  },

  'automated browsers never see it without opting in': async ({ browser, base, h }) => {
    for (const url of ['/studio/', '/pdf-studio/']) {
      const page = await h.open(browser, base, url, 'desktop');
      await page.waitForTimeout(2500);
      h.assert(!(await page.$('dialog.lw')), 'no welcome in ' + url);
      h.assert(await page.evaluate(() => window.LEWelcome && !window.LEWelcome.due()), 'not due under webdriver');
      await page.context().close();
    }
  }
};

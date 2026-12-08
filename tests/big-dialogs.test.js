/* Field-heavy dialogs (round 4): one shared shape. At least 80% of the screen on desktop and tablet (1280 px wide at most), a
   full-screen sheet on a phone, the head and the footer stay put while only the body scrolls, Esc closes, Tab stays inside,
   no sideways scroll at 360 px, and each section shows its few basic options with the rest under "More options". */
const cases = {};

const GEO = (sel, body) => `(() => {
  const d = document.querySelector(${JSON.stringify(sel)});
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return { w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, sw: d.scrollWidth, cw: d.clientWidth, page: document.documentElement.scrollWidth <= innerWidth + 1 };
})()`;

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp);
  await page.waitForFunction(() => window.LEStudio && LEStudio.cmd);
  return page;
}
async function qrDialog(page) {
  await page.evaluate(() => LEStudio.cmd('addQr'));
  await page.waitForSelector('.sx-modal.is-on .qr-app .qr-badge', { timeout: 20000 });
  await page.waitForTimeout(300);
}

for (const [vp, wide] of [['desktop', true], ['small', false]]) {
  cases['QR dialog at ' + vp + ': ' + (wide ? 'at least 80% of the screen, capped at 1280, preview beside the form' : 'a full-screen sheet, no sideways scroll')] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, vp);
    await qrDialog(page);
    const g = await page.evaluate(GEO('.sx-modal-card.is-big'));
    h.assert(g, 'the dialog is a big one');
    if (wide) {
      h.assert(g.w >= g.vw * 0.8 && g.w <= 1281 && g.h >= g.vh * 0.8, 'size ' + JSON.stringify(g));
      const side = await page.evaluate(() => {
        const a = document.querySelector('.qr-stage').getBoundingClientRect(), b = document.querySelector('.qr-controls').getBoundingClientRect();
        return { a: a.right <= b.left + 2, top: Math.abs(a.top - b.top) < 40 };
      });
      h.assert(side.a && side.top, 'the preview is beside the form ' + JSON.stringify(side));
    } else {
      h.assert(g.w >= g.vw - 1 && g.h >= g.vh - 1, 'full screen ' + JSON.stringify(g));
      h.assert(g.sw <= g.cw + 1 && g.page, 'no sideways scroll ' + JSON.stringify(g));
    }
    /* head and footer stay put while the body scrolls */
    const st = await page.evaluate(async () => {
      const head = document.querySelector('.sx-modal-head'), foot = document.querySelector('.sx-modal-foot'), body = document.querySelector('.sx-modal-card.is-big .sx-modal-body');
      document.querySelectorAll('.qr-app details.qr-sec').forEach((d) => { d.open = true; });
      await new Promise((r) => setTimeout(r, 100));
      const before = [head.getBoundingClientRect().top, foot.getBoundingClientRect().bottom];
      body.scrollTop = 400;
      await new Promise((r) => setTimeout(r, 100));
      const after = [head.getBoundingClientRect().top, foot.getBoundingClientRect().bottom];
      const card = document.querySelector('.sx-modal-card.is-big');
      return { before, after, scrolled: body.scrollTop, cardScroll: card.scrollTop, goInFoot: !!foot.querySelector('[data-qr-go]'), canScroll: body.scrollHeight > body.clientHeight };
    });
    h.assert(st.goInFoot, 'the primary action is in the sticky footer');
    h.assert(st.before[0] === st.after[0] && st.before[1] === st.after[1] && st.cardScroll === 0, 'head and footer stay put ' + JSON.stringify(st));
    h.assert(st.canScroll && st.scrolled > 0, 'the body scrolls ' + JSON.stringify(st));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  };
}

cases['QR dialog: basic options first, the rest under "More options" that opens by itself when in use; Esc closes; Tab stays inside'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop');
  await qrDialog(page);
  await page.evaluate(() => document.querySelectorAll('.qr-app details.qr-sec').forEach((d) => { d.open = true; }));
  const more = await page.evaluate(() => [...document.querySelectorAll('.qr-app details.qr-more')].map((d) => [d.getAttribute('data-le-fold'), d.open, d.closest('.qr-sec').getAttribute('data-sec')]));
  h.assert(more.length >= 3 && more.every((m) => m[1] === false), 'closed to begin with: ' + JSON.stringify(more));
  h.assert(await page.$eval('[data-sec="style"] [data-k="dot-shape"]', (e) => !e.closest('.qr-more')), 'the dot shape is a basic option');
  h.assert(await page.$eval('[data-sec="style"] [data-k="corner-frames"]', (e) => !!e.closest('.qr-more')), 'corner frames sit under More options');
  /* using a value inside opens the fold: a round corner frame */
  await page.evaluate(() => { document.querySelector('[data-sec="style"] .qr-more').open = true; });
  await page.click('[data-k="corner-frames"] button[data-v="rounded"]');
  await page.evaluate(() => { document.querySelector('[data-sec="style"] .qr-more').open = false; });
  await page.click('[data-k="dot-shape"] button[data-v="dots"]');
  await page.waitForTimeout(200);
  h.assert(await page.$eval('[data-sec="style"] .qr-more', (d) => d.open && d.getAttribute('data-le-active') === '1'), 'a fold with a value in use opens itself');
  /* focus trap */
  for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
  h.assert(await page.evaluate(() => !!document.activeElement.closest('.sx-modal')), 'focus stays inside the dialog');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('sx-modal').hidden);
  h.assert.noErrors(page);
};

cases['quick maker dialog: 80% of the screen on desktop, a full-screen sheet at 360 px, sticky footer, Esc closes'] = async ({ browser, base, h }) => {
  for (const [vp, wide] of [['desktop', true], ['small', false]]) {
    const page = await studio(browser, base, h, vp);
    await page.waitForFunction(() => window.LEStudioMakers && window.LE.makers);
    await page.evaluate(() => LEStudioMakers.open('certificate'));
    await page.waitForSelector('.mk-card-sheet', { timeout: 15000 });
    await page.waitForTimeout(500);
    const g = await page.evaluate(GEO('.mk-card-sheet'));
    if (wide) h.assert(g.w >= g.vw * 0.8 && g.w <= 1281 && g.h >= g.vh * 0.8, 'maker size ' + JSON.stringify(g));
    else h.assert(g.w >= g.vw - 1 && g.h >= g.vh - 1 && g.sw <= g.cw + 1 && g.page, 'maker phone ' + JSON.stringify(g));
    const parts = await page.evaluate(() => { const f = document.querySelector('.mk-foot').getBoundingClientRect(), hd = document.querySelector('.mk-head').getBoundingClientRect(), c = document.querySelector('.mk-card-sheet').getBoundingClientRect(); return { foot: Math.abs(f.bottom - c.bottom) < 2, head: Math.abs(hd.top - c.top) < 2 }; });
    h.assert(parts.foot && parts.head, 'head and footer pinned ' + JSON.stringify(parts));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.mk-sheet'));
    await page.close();
  }
};

cases['workflow dialogs (HRA, sneak peek): big on desktop, folds for the extras, Esc closes'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?workflow=sneak-peek', 'desktop');
  await page.waitForSelector('dialog.wfk-sneak[open]', { timeout: 60000 });
  await page.waitForTimeout(500);
  const g = await page.evaluate(GEO('dialog.wfk-sneak'));
  h.assert(g.w >= g.vw * 0.8 && g.w <= 1281 && g.h >= g.vh * 0.8, 'sneak size ' + JSON.stringify(g));
  const folds = await page.$$eval('.wfk-sneak details.le-fold', (d) => d.map((x) => [x.getAttribute('data-le-fold'), x.open]));
  h.assert(folds.length >= 2 && folds.every((f) => f[1] === false), 'extras are folded: ' + JSON.stringify(folds));
  h.assert(await page.$eval('.wfk-sneak [data-wm="text"]', (e) => !e.closest('details')), 'the watermark choice is basic');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.wfk-sneak[open]'));
  h.assert.noErrors(page);
};

module.exports = cases;

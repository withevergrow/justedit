/* Site shell and content pages: the UX pass of December 2026 (homepage order and directory, hub lists on phones,
   the menu drawer, search, the phone footer, wrapped privacy lines). Each case checks what a person would notice. */
'use strict';

const cases = {};

cases['home: the first screen is there at once; the coding-agent blocks sit after the questions; no list repeats on phones'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone');
  const r = await page.evaluate(() => {
    const order = [...document.querySelectorAll('.home > section')].map((s) => s.className);
    const at = (c) => order.findIndex((x) => x.split(' ').includes(c));
    const anim = (s) => getComputedStyle(document.querySelector(s)).animationName;
    return {
      agent: at('lh-agent'), faq: at('hp-faq'), make: at('hp-make'), feats: at('lh-feats'),
      lead: anim('.lh-hero .lh-lead'), cta: anim('.lh-hero .lh-cta'), kicker: anim('.lh-hero .lh-kicker'),
      leadOpacity: getComputedStyle(document.querySelector('.lh-hero .lh-lead')).opacity,
      pop: getComputedStyle(document.querySelector('.home > section.lh-pop')).display,
      cost: (() => { const i = document.querySelector('.nx-cost-img').getBoundingClientRect(); return i.height / i.width; })()
    };
  });
  h.assert(r.agent > r.faq && r.make < r.feats && r.feats < r.faq, 'the agent block comes after the questions: ' + JSON.stringify(r));
  h.assert(r.lead === 'none' && r.cta === 'none' && r.kicker === 'none' && r.leadOpacity === '1', 'the lead, the buttons and the promises do not fade in: ' + JSON.stringify(r));
  h.assert.equal(r.pop, 'none', 'phones: the separate Popular list gives way to the directory\'s Popular tab');
  h.assert(r.cost > 0.55 && r.cost < 0.7, 'phones: the cost pictures are 16:10, not squares: ' + r.cost.toFixed(2));
  /* The directory's Popular tab holds the most searched jobs, and its search finds them. */
  const popular = await page.$$eval('[data-dir-group="popular"] .hp-tool b', (b) => b.map((x) => x.textContent));
  ['Background remover', 'Compress PDF', 'Merge PDF', 'Image Compressor'].forEach((n) => h.assert(popular.includes(n), 'Popular has ' + n + ': ' + popular.join(', ')));
  for (const [q, want] of [['background', 'background-remover/'], ['compress pdf', 'compress-pdf/']]) {
    await page.fill('[data-dir-search]', q);
    await page.waitForTimeout(150);
    const hits = await page.$$eval('[data-tool-dir] .hp-tool', (a) => a.filter((x) => x.offsetParent).map((x) => x.getAttribute('href')));
    h.assert(hits.includes(want), 'the directory search finds ' + want + ' for "' + q + '": ' + hits.join(', '));
  }
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['hubs on phones: tools are compact rows with a thumbnail (the lead card keeps its picture); cards never fade in'] = async ({ browser, base, h }) => {
  for (const url of ['/photo/', '/pdf/']) {
    const page = await h.open(browser, base, url, 'phone');
    const r = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.pg-pgrid > li:not(.pg-pc--big) > .pg-pcard')].filter((a) => a.offsetParent);
      const big = document.querySelector('.pg-pgrid > li.pg-pc--big .pg-pc-pic');
      const pic = rows[0] && rows[0].querySelector('.pg-pc-pic').getBoundingClientRect();
      const hs = rows.map((a) => a.getBoundingClientRect().height);
      return {
        n: rows.length, pic: pic ? [Math.round(pic.width), Math.round(pic.height)] : null, tallest: Math.max(...hs),
        small: hs.filter((x) => x < 44).length, big: big ? Math.round(big.getBoundingClientRect().height) : 0,
        hidden: [...document.querySelectorAll('.pg-pcard')].filter((a) => getComputedStyle(a).opacity !== '1').length,
        height: document.documentElement.scrollHeight
      };
    });
    h.assert(r.n > 20, url + ': many tool rows: ' + r.n);
    h.assert(r.pic && r.pic[0] === 72 && r.pic[1] === 72, url + ': a 72px thumbnail: ' + JSON.stringify(r.pic));
    h.assert(r.tallest <= 130 && !r.small, url + ': rows are short but still 44px or more: ' + r.tallest);
    h.assert(r.big > 150, url + ': the lead card keeps its picture: ' + r.big);
    h.assert.equal(r.hidden, 0, url + ': no tool card waits to fade in');
    h.assert(r.height < 22000, url + ': the page is a fraction of its old 30,000 to 40,000 px: ' + r.height);
    h.assert(await h.noOverflow(page), url + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['menu on a phone: the whole drawer scrolls as one list, so the apps are not squeezed above the pinned rows'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    await page.click('.le-top [data-menu]');
    await page.waitForTimeout(450);
    const r = await page.evaluate(() => {
      const side = document.querySelector('.le-side'), nav = side.querySelector('.le-nav');
      return { scrolls: side.scrollHeight > side.clientHeight && /auto|scroll/.test(getComputedStyle(side).overflowY), navH: nav.getBoundingClientRect().height, navScroll: nav.scrollHeight - nav.clientHeight, head: getComputedStyle(side.querySelector('.le-side-head')).position };
    });
    h.assert(r.scrolls && r.navScroll <= 1 && r.head === 'sticky', vp + ': one scrolling list with the head kept on top: ' + JSON.stringify(r));
    await page.evaluate(() => { const s = document.querySelector('.le-side'); s.scrollTop = s.scrollHeight; });
    const install = await page.evaluate(() => { const b = document.querySelector('.le-side [data-le-install]').getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; });
    h.assert(install, vp + ': Install app is reachable at the end');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['search: one Escape closes it, even with words typed'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.click('.le-top [data-search]');
  await page.waitForSelector('dialog.le-sx[open] input');
  await page.fill('dialog.le-sx[open] input', 'sign pdf');
  await page.waitForTimeout(200);
  const hits = await page.$$eval('dialog.le-sx[open] a[href]', (a) => a.map((x) => x.getAttribute('href')));
  h.assert(hits.some((x) => /pdf-editor\/|pdf-studio\//.test(x)), 'finds the signing tools: ' + hits.slice(0, 5).join(', '));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  h.assert.equal(await page.locator('dialog.le-sx[open]').count(), 0, 'closed by the first Escape');
  h.assert.noErrors(page);
};

cases['privacy lines that wrap on a phone keep their icon beside the first line'] = async ({ browser, base, h }) => {
  for (const [url, sel] of [['/help/', '.hc-privacy'], ['/tools/', '.hs .hs-meta li:last-child']]) {
    const page = await h.open(browser, base, url, 'small');
    const r = await page.evaluate((s) => {
      const el = [...document.querySelectorAll(s)].find((e) => /never leave/.test(e.textContent));
      const icon = el.querySelector('svg').getBoundingClientRect(), range = document.createRange();
      const text = [...el.childNodes].reverse().find((n) => n.textContent.trim());
      range.selectNodeContents(text);
      const first = range.getClientRects()[0];
      return { gap: Math.round(first.left - icon.right), dy: Math.round(Math.abs((icon.top + icon.bottom) / 2 - (first.top + first.bottom) / 2)), lines: range.getClientRects().length };
    }, sel);
    h.assert(r.gap >= 0 && r.gap <= 16 && r.dy <= 8, url + ': the icon sits next to the first line: ' + JSON.stringify(r));
    await page.context().close();
  }
};

module.exports = cases;

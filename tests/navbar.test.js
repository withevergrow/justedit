'use strict';
/* The site header is a floating pill whose contents follow the kind of page (docs/DESIGN.md, "Site header"):
   shape, the section that is marked, the one primary action, keyboard focus, phones at 360 px, light and dark. */

const cases = {};

/* [address, section marked in the pill (null: none), aria-current on it, primary action text, its address] */
const PAGES = [
  ['/', null, null, 'Open Design Studio', '/studio/'],
  ['/photo/', 'photo', 'page', 'Open Design Studio', '/studio/'],
  ['/pdf/', 'pdf', 'page', 'Open PDF Studio', '/pdf-studio/'],
  ['/pdf-editor/', 'pdf', 'true', 'Open PDF Studio', '/pdf-studio/'],
  ['/merge-pdf/', 'pdf', 'true', 'Open PDF Studio', '/pdf-studio/'],
  ['/background-remover/', 'photo', 'true', 'Open Design Studio', '/studio/'],
  ['/image-compressor/', 'photo', 'true', 'Open Design Studio', '/studio/'],
  ['/office/', 'pdf', 'true', 'Open PDF Studio', '/pdf-studio/'],
  ['/tools/', 'tools', 'page', 'Open Design Studio', '/studio/'],
  ['/word-counter/', 'tools', 'true', 'Open Design Studio', '/studio/'],
  ['/recipes/', 'recipes', 'page', 'Open recipe studio', '/recipes/studio/'],
  ['/about/', null, null, 'Open Design Studio', '/studio/'],
  ['/svg-shape-generator/', 'photo', 'true', 'Open Design Studio', '/studio/']
];

async function pill(page) {
  return page.evaluate(() => {
    const t = document.querySelector('.le-top') || document.querySelector('.cv-top');
    const r = t.getBoundingClientRect(), cs = getComputedStyle(t);
    return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, vw: innerWidth, radius: parseFloat(cs.borderTopLeftRadius), radiusR: parseFloat(cs.borderBottomRightRadius), pos: cs.position, bg: cs.backgroundColor };
  });
}

cases['pill: fully rounded, inset from the edges and sticky on every kind of landing page'] = async ({ browser, base, h }) => {
  const bad = [];
  for (const url of ['/', '/pdf/', '/pdf-editor/', '/tools/', '/recipes/', '/image-compressor/', '/about/', '/licenses/', '/convert-pdf/', '/convert-to-pdf/', '/svg-shape-generator/']) {
    const page = await h.open(browser, base, url, 'desktop');
    const p = await pill(page);
    if (!(p.radius >= p.h / 2 && p.radiusR >= p.h / 2)) bad.push(url + ' radius ' + p.radius + ' for height ' + p.h);
    if (!(p.x >= 8 && p.right <= p.vw - 8)) bad.push(url + ' not inset: ' + p.x + '..' + p.right + ' of ' + p.vw);
    if (url !== '/convert-to-pdf/') {
      if (p.pos !== 'sticky') bad.push(url + ' position ' + p.pos);
      await page.evaluate(() => window.scrollTo(0, 1200));
      await page.waitForTimeout(150);
      const q = await pill(page);
      const sy = await page.evaluate(() => window.scrollY);
      if (sy < 500) bad.push(url + ' did not scroll (' + sy + ')');
      if (Math.abs(q.y - 8) > 1) bad.push(url + ' scrolled top ' + q.y + ' (expected 8)');
      if (url !== '/convert-pdf/' && !(await page.evaluate(() => document.querySelector('.le-top').classList.contains('is-scrolled')))) bad.push(url + ' does not lift when scrolled');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
  h.assert(bad.length === 0, bad.join('\n'));
};

cases['hierarchy: the page\'s section is marked and the primary action matches the page'] = async ({ browser, base, h }) => {
  const bad = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  for (const [url, sec, cur, cta, href] of PAGES) {
    const page = await ctx.newPage();
    await page.goto(base + url, { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const top = document.querySelector('.le-top');
      const marked = [...top.querySelectorAll('.le-links a[aria-current]')].map((a) => [a.getAttribute('data-le-sec'), a.getAttribute('aria-current')]);
      const c = top.querySelector('.le-cta');
      const links = [...top.querySelectorAll('.le-links a')].map((a) => a.textContent);
      return { marked, cta: c && c.textContent.trim(), href: c && new URL(c.href).pathname, links, seps: top.querySelectorAll('.le-links-sep').length };
    });
    const want = sec ? [[sec, cur]] : [];
    if (JSON.stringify(got.marked) !== JSON.stringify(want)) bad.push(url + ' marked ' + JSON.stringify(got.marked) + ', want ' + JSON.stringify(want));
    if (got.cta !== cta || got.href !== href) bad.push(url + ' action "' + got.cta + '" ' + got.href + ', want "' + cta + '" ' + href);
    if (got.links.join() !== 'Design,PDF,Convert,Tools,Recipes' || got.seps !== 1) bad.push(url + ' sections ' + got.links.join() + ' with ' + got.seps + ' divider');
    await page.close();
  }
  /* Convert's two pages use the site's own pill (Convert marked, Open PDF Studio as the action), with their pair of
     direction tabs at the top of the hero, the open one marked. */
  for (const [url, tab] of [['/convert-to-pdf/', 'to'], ['/convert-pdf/', 'from']]) {
    const page = await ctx.newPage();
    await page.goto(base + url, { waitUntil: 'load' });
    await page.waitForSelector('.le-top .le-links a');
    const got = await page.evaluate(() => {
      const top = document.querySelector('.le-top'), c = top.querySelector('.le-cta');
      return {
        old: !!document.querySelector('.cv-top'),
        links: [...top.querySelectorAll('.le-links a')].map((a) => a.textContent).join(),
        marked: [...top.querySelectorAll('.le-links a[aria-current]')].map((a) => a.getAttribute('data-le-sec')).join(),
        cta: c && c.textContent.trim(),
        tabs: [...document.querySelectorAll(':is(.cv-start, .cvf-hero) [data-cv-tabs] > a.cv-tab')].map((a) => a.getAttribute('data-tab') + (a.getAttribute('aria-current') ? '*' : ''))
      };
    });
    if (got.old) bad.push(url + ' still has its own header');
    if (got.links !== 'Design,PDF,Convert,Tools,Recipes') bad.push(url + ' sections ' + got.links);
    if (got.marked !== 'convert') bad.push(url + ' marked ' + got.marked);
    if (got.cta !== 'Open PDF Studio') bad.push(url + ' action ' + got.cta);
    if (got.tabs.join() !== (tab === 'to' ? 'to*,from' : 'to,from*')) bad.push(url + ' tabs ' + got.tabs.join());
    await page.close();
  }
  /* The recipe studio never offers to open itself. */
  const page = await ctx.newPage();
  await page.goto(base + '/recipes/studio/', { waitUntil: 'load' });
  const rs = await page.evaluate(() => { const c = document.querySelector('.le-top .le-cta'); return c ? new URL(c.href).pathname : null; });
  if (rs && rs === '/recipes/studio/') bad.push('recipe studio offers itself');
  await ctx.close();
  h.assert(bad.length === 0, bad.join('\n'));
};

cases['keyboard: Tab walks the pill in reading order with a visible focus ring'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf/', 'desktop');
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const seen = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(220); /* the box-shadow ring eases in with the item's own 120 to 200 ms transition */
    const f = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || !a.closest('.le-top')) return null;
      const cs = getComputedStyle(a);
      const name = a.classList.contains('le-brand') ? 'brand' : a.closest('.le-links') ? a.textContent : a.hasAttribute('data-search') ? 'search' : a.hasAttribute('data-appearance') ? 'theme' : a.hasAttribute('data-menu') ? 'menu' : a.classList.contains('le-cta') ? 'cta' : a.tagName;
      /* docs/UI-CRAFT.md rule 19: a box-shadow ring that follows the pill (or, where a page still draws one, an outline). */
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 && !/rgba\(.*,\s*0\)$|transparent/.test(cs.outlineColor);
      const shadow = /rgb/.test(cs.boxShadow || '') && /\b[2-9](\.\d+)?px\b/.test(cs.boxShadow);
      return { name, ring: outline || shadow };
    });
    if (f) seen.push(f);
    if (f && f.name === 'cta') break;
  }
  h.assert.equal(seen.map((s) => s.name).join(), 'brand,Design,PDF,Convert,Tools,Recipes,search,theme,menu,cta', 'tab order');
  h.assert(seen.every((s) => s.ring), 'every item shows a focus ring: ' + JSON.stringify(seen));
  /* Enter on the menu button opens the drawer; Escape closes it and returns focus. */
  await page.focus('.le-top [data-menu]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.body.classList.contains('le-menu-open'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.body.classList.contains('le-menu-open'));
  h.assert(await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-menu')), 'focus back on the menu button');
  h.assert.noErrors(page);
  await page.context().close();
};

function overlaps(a, b) { return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5; }

cases['phone 360: compact pill (logo, search, menu); the scrolled title never covers search; no sideways scroll'] = async ({ browser, base, h }) => {
  const bad = [];
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  for (const url of ['/', '/pdf/', '/pdf-editor/', '/tools/', '/recipes/', '/image-compressor/', '/about/', '/licenses/', '/photo/', '/canva-alternative/', '/convert-pdf/', '/convert-to-pdf/']) {
    const page = await ctx.newPage();
    await page.goto(base + url, { waitUntil: 'load' });
    await page.waitForTimeout(200);
    for (const y of [0, 1400]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(350);
      const r = await page.evaluate(() => {
        const top = document.querySelector('.le-top') || document.querySelector('.cv-top');
        const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display === 'none' || cs.visibility === 'hidden' || b.width === 0 ? null : { left: b.left, right: b.right, top: b.top, bottom: b.bottom, op: +cs.opacity }; };
        const kids = [...top.children].filter((k) => !k.classList.contains('spacer') && !k.classList.contains('cv-spacer')).map((k) => ({ cls: k.className.split(' ')[0], b: box(k) })).filter((k) => k.b && k.b.op > 0.05);
        const t = top.getBoundingClientRect();
        const vis = (sel) => !!box(top.querySelector(sel));
        return { kids, pill: { left: t.left, right: t.right }, over: document.documentElement.scrollWidth - innerWidth, le: top.classList.contains('le-top'), search: vis('[data-search]'), menu: vis('[data-menu]'), cta: vis('.le-cta'), links: vis('.le-links'), theme: vis('.le-theme'), titled: top.classList.contains('is-titled') };
      });
      const tag = url + (y ? ' scrolled' : '');
      if (r.over > 1) bad.push(tag + ': sideways scroll ' + r.over + 'px');
      if (r.pill.left < 4 || r.pill.right > 356) bad.push(tag + ': pill touches the edge ' + JSON.stringify(r.pill));
      for (let i = 0; i < r.kids.length; i++) {
        const k = r.kids[i];
        if (k.b.left < r.pill.left - 0.5 || k.b.right > r.pill.right + 0.5) bad.push(tag + ': ' + k.cls + ' outside the pill');
        for (let j = i + 1; j < r.kids.length; j++) if (overlaps(k.b, r.kids[j].b)) bad.push(tag + ': ' + k.cls + ' overlaps ' + r.kids[j].cls);
      }
      if (r.le) {
        if (!r.search || !r.menu) bad.push(tag + ': search and menu must show');
        if (r.cta || r.links || r.theme) bad.push(tag + ': secondary items belong in the menu (cta ' + r.cta + ', links ' + r.links + ', theme ' + r.theme + ')');
      }
    }
    await page.close();
  }
  await ctx.close();
  h.assert(bad.length === 0, bad.join('\n'));
};

cases['phone 360: on a scrolled page the title appears in the pill beside the logo'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf/', 'small');
  await page.evaluate(() => window.scrollTo(0, 1400));
  await page.waitForFunction(() => document.querySelector('.le-top').classList.contains('is-titled'));
  await page.waitForTimeout(350);
  const r = await page.evaluate(() => {
    const top = document.querySelector('.le-top'), t = top.querySelector('.le-top-title'), s = top.querySelector('[data-search]');
    const a = t.getBoundingClientRect(), b = s.getBoundingClientRect();
    return { text: t.textContent, op: +getComputedStyle(t).opacity, gap: b.left - a.right, ellipsis: getComputedStyle(t).textOverflow };
  });
  h.assert(r.text.length > 0 && r.op > 0.9, 'title shown: ' + JSON.stringify(r));
  h.assert(r.gap >= 0, 'title ends before the search button: ' + r.gap);
  h.assert.equal(r.ellipsis, 'ellipsis');
  await page.context().close();
};

cases['widths 480 to 1440: nothing in the pill spills or overlaps'] = async ({ browser, base, h }) => {
  const bad = [];
  for (const w of [480, 640, 768, 860, 1024, 1100, 1180, 1280, 1440]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    for (const url of ['/', '/pdf-editor/', '/recipes/']) {
      const page = await ctx.newPage();
      await page.goto(base + url, { waitUntil: 'load' });
      const r = await page.evaluate(() => {
        const top = document.querySelector('.le-top');
        const t = top.getBoundingClientRect();
        const kids = [...top.querySelectorAll(':scope > *, .le-links > a')].filter((k) => !k.classList.contains('spacer') && !k.classList.contains('le-links')).map((k) => { const b = k.getBoundingClientRect(); return { cls: k.className.split(' ')[0] || k.textContent, b, on: getComputedStyle(k).display !== 'none' && b.width > 0 && +getComputedStyle(k).opacity > 0.05 }; }).filter((k) => k.on);
        return { t: { left: t.left, right: t.right }, kids: kids.map((k) => ({ cls: k.cls, b: { left: k.b.left, right: k.b.right, top: k.b.top, bottom: k.b.bottom } })), over: document.documentElement.scrollWidth - innerWidth };
      });
      if (r.over > 1) bad.push(w + ' ' + url + ': sideways scroll');
      r.kids.forEach((k, i) => {
        if (k.b.left < r.t.left - 0.5 || k.b.right > r.t.right + 0.5) bad.push(w + ' ' + url + ': ' + k.cls + ' spills');
        r.kids.slice(i + 1).forEach((o) => { if (overlaps(k.b, o.b)) bad.push(w + ' ' + url + ': ' + k.cls + ' overlaps ' + o.cls); });
      });
      await page.close();
    }
    await ctx.close();
  }
  h.assert(bad.length === 0, bad.join('\n'));
};

cases['light and dark: the pill is translucent, section text reads at 4.5:1, the action keeps its ink'] = async ({ browser, base, h }) => {
  const bad = [];
  for (const theme of ['light', 'dark']) {
    for (const url of ['/', '/pdf-editor/']) {
      const page = await h.openTheme(browser, base, url, 'desktop', theme);
      const p = await pill(page);
      const alpha = (p.bg.match(/[\d.]+/g) || []).map(Number)[3];
      if (!(p.radius >= p.h / 2)) bad.push(theme + ' ' + url + ' radius ' + p.radius);
      if (!(alpha === undefined || alpha < 1) && !(await page.evaluate(() => getComputedStyle(document.querySelector('.le-top')).backdropFilter !== 'none'))) bad.push(theme + ' ' + url + ' neither translucent nor blurred');
      for (const row of await h.inkContrast(page, '.le-top .le-links a, .le-top .le-cta')) if (row.ratio < 4.5) bad.push(theme + ' ' + url + ' "' + row.text + '" ' + row.ratio + ':1 (' + row.color + ' on ' + row.bg + ')');
      h.assert.noErrors(page);
      await page.context().close();
    }
  }
  h.assert(bad.length === 0, bad.join('\n'));
};

cases['reduced motion: pressing a header item does not move it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf/', 'desktop', { reducedMotion: 'reduce' });
  const a = page.locator('.le-links a').first();
  const box = await a.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const tf = await a.evaluate((e) => getComputedStyle(e).transform);
  h.assert(tf === 'none' || tf === 'matrix(1, 0, 0, 1, 0, 0)', 'no press scale under reduced motion: ' + tf);
  await page.context().close();
};

module.exports = cases;

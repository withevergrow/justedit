'use strict';
/* The recipes landing (/recipes/) and the recipe studio (/recipes/studio/): the hero film with its five looks, the
   signature looks, the six moods, the recipe taken apart, occasion sections with real before/after pairs, the questions,
   theme following, contrast measured on the rendered page, motion rules, SEO, old deep links, and the studio's filters,
   step editor. (Favourites were removed from the studio on purpose; the landing has none.) */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const landing = require('../scripts/gen-media/recipes-landing');
const cases = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PACKS = ['wedding', 'holidays', 'travel', 'corporate', 'party', 'family'];
const DATA = landing.data();
const STUDIO = /^studio\/#[a-z0-9-]+$/;

/* WCAG contrast of each element's text colour against the worst pixel behind it: the text is made transparent, the
   box is captured, and the brightest and darkest pixels are both tried. Catches photos, gradients and skins that a
   computed background colour cannot see. Returns [{ text, ratio, color }]. */
async function pixelContrast(page, selector) {
  const els = await page.$$eval(selector, (list) => list.filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0).map((e, i) => {
    e.setAttribute('data-pc', String(i));
    const b = e.getBoundingClientRect();
    return { text: (e.innerText || '').trim().slice(0, 30), color: getComputedStyle(e).color, box: [Math.round(b.left + scrollX), Math.round(b.top + scrollY), Math.round(b.width), Math.round(b.height)] };
  }));
  const style = await page.addStyleTag({ content: '[data-pc], [data-pc] * { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; } [data-pc] svg, [data-pc]::before, [data-pc]::after { visibility: hidden !important; } .rl-open, .rl-more { background-image: none !important; }' });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  /* One capture of the whole page; every box is read from it. */
  const shot = await page.screenshot({ fullPage: true, type: 'png' });
  const out = await page.evaluate(async ({ b64, els }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    return els.map((e) => {
      /* Read inside the box: rounded corners of a chip show what is behind the chip, not behind the text. */
      const ix = Math.round(Math.min(e.box[3] * 0.35, e.box[2] / 4)), iy = Math.round(e.box[3] * 0.15);
      const x = e.box[0] + ix, y = e.box[1] + iy, w = e.box[2] - 2 * ix, h = e.box[3] - 2 * iy;
      const cw = Math.max(1, Math.min(w, c.width - x)), ch = Math.max(1, Math.min(h, c.height - y));
      const d = g.getImageData(x, y, cw, ch).data;
      let lo = 1, hi = 0;
      for (let i = 0; i < d.length; i += 4) { const l = lum(d[i], d[i + 1], d[i + 2]); if (l < lo) lo = l; if (l > hi) hi = l; }
      const m = e.color.match(/[\d.]+/g).map(Number);
      const t = lum(m[0], m[1], m[2]);
      return { text: e.text, color: e.color, ratio: Math.round(Math.min(ratio(t, lo), ratio(t, hi)) * 100) / 100 };
    });
  }, { b64: shot.toString('base64'), els });
  await style.evaluate((s) => s.remove());
  await page.$$eval('[data-pc]', (l) => l.forEach((e) => e.removeAttribute('data-pc')));
  return out;
}

/* Every lazy picture on the page, loaded (so a contrast or layout check sees the real page). */
async function loadAll(page) {
  await page.$$eval('img[loading="lazy"]', (l) => l.forEach((i) => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 20000 });
}

['desktop', 'small'].forEach((vp) => {
  cases['landing loads with an empty console, every section and no sideways scroll (' + vp + ')'] = async ({ browser, base, h }) => {
    for (const theme of ['light', 'dark']) {
      const page = await h.openTheme(browser, base, '/recipes/', vp, theme);
      const r = await page.evaluate(() => ({
        order: [...document.querySelectorAll('main > section, main > nav')].map((s) => s.id || s.className.split(' ')[0]),
        packs: [...document.querySelectorAll('.rl-pack')].map((s) => s.id + ':' + s.querySelectorAll('[data-recipe]').length + ':' + s.querySelectorAll('[data-ba]').length),
        sig: document.querySelectorAll('#signature .rl-sig .rl-one > img').length, cards: document.querySelectorAll('.rl-card .rl-one > img, .rl-sig .rl-one > img').length, split: document.querySelectorAll('.rl-sig [data-ba], .rl-card [data-ba]').length,
        moods: document.querySelectorAll('#looks .rl-mood-b').length,
        looks: document.querySelectorAll('.rl-hero .rl-look').length,
        index: document.querySelectorAll('.rl-index-list a[href^="#"]').length,
        h1: document.querySelectorAll('h1').length, main: !!document.querySelector('main'),
        opens: [...document.querySelectorAll('.rl-open')].map((a) => a.getAttribute('href'))
      }));
      h.assert.equal(r.order.slice(0, 6).join(' '), 'rl-hero signature looks how rl-agent occasions', 'the best looks and the agent section come before the occasions: ' + r.order.join(' '));
      h.assert.equal(r.packs.join(' '), PACKS.map((p) => p + ':3:1').join(' '), 'six sections, three recipes each, one large pair');
      h.assert.equal(r.sig, 8, 'eight signature looks, each one finished picture');
      h.assert(r.cards === 20 && r.split === 0, 'recipe cards show the finished look only: ' + r.cards + ' / ' + r.split);
      h.assert.equal(r.moods, 6, 'six moods');
      h.assert.equal(r.looks, 5, 'five looks in the hero');
      h.assert.equal(r.index, 6, 'the occasion index links every section');
      h.assert(r.h1 === 1 && r.main, 'one h1 and a main landmark');
      h.assert(r.opens.length === 18 + 8 + 6 + 5 && r.opens.every((u) => STUDIO.test(u)), 'every recipe opens in the studio: ' + r.opens.length + ' ' + r.opens.find((u) => !STUDIO.test(u)));
      for (const y of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
        await page.evaluate((f) => scrollTo(0, document.body.scrollHeight * f), y);
        await wait(200);
        h.assert(await h.noOverflow(page), theme + ': sideways scroll at ' + Math.round(y * 100) + '% of the page');
      }
      h.assert.noErrors(page);
      await page.context().close();
    }
  };
});

cases['every recipe the landing names is a built-in recipe, and the cards say what it does'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  const ids = await page.evaluate(() => window.LE.recipes.builtins.map((w) => w.metadata.id));
  const html = fs.readFileSync(path.join(ROOT, 'recipes/index.html'), 'utf8');
  const named = [...html.matchAll(/href="studio\/#([a-z0-9-]+)"/g)].map((m) => m[1]);
  named.forEach((id) => h.assert(ids.indexOf(id) >= 0, id + ' is not a built-in recipe'));
  const shown = await page.evaluate(() => window.LE.recipes.builtins.length);
  h.assert(html.includes('JustEdit has ' + shown + ' free recipes'), 'the answer counts the recipes there are (' + shown + ')');
  h.assert.noErrors(page);
};

cases['landing SEO and GEO: title, description, canonical, social tags, answer, questions and JSON-LD'] = async ({ h }) => {
  const html = fs.readFileSync(path.join(ROOT, 'recipes/index.html'), 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)[1].replace(/&amp;/g, '&');
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  h.assert(title.length <= 75, 'title is 75 characters or fewer: ' + title.length);
  h.assert(desc.length >= 70 && desc.length <= 170, 'description is 70 to 170 characters: ' + desc.length);
  h.assert(/<link rel="canonical" href="https:\/\/justedit\.io\/recipes\/">/.test(html), 'canonical');
  ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].forEach((p) => h.assert(html.includes('property="' + p + '"'), p));
  ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'].forEach((p) => h.assert(html.includes('name="' + p + '"'), p));
  h.assert(fs.existsSync(path.join(ROOT, 'assets/photos/pages/og/recipes.jpg')), 'the social image exists');
  h.assert(!/world-class|revolutionary|awwwards|best-in-class|cutting-edge|stunning|magic/i.test(html.replace(/<!-- BEGIN site footer -->[\s\S]*<!-- END site footer -->/, '')), 'no hype words');
  /* A short, quotable answer right under the headline. */
  const hero = html.slice(html.indexOf('<section class="rl-hero"'), html.indexOf('<section class="rl-sigs"'));
  const answer = (hero.match(/<p class="rl-answer"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '';
  const words = answer.replace(/<[^>]+>/g, '').split(/\s+/).length;
  h.assert(/A photo recipe is/.test(answer) && words >= 30 && words <= 90, 'an answer paragraph near the top (' + words + ' words)');
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const types = ld['@graph'].map((g) => g['@type']);
  ['CollectionPage', 'ItemList', 'HowTo', 'FAQPage', 'BreadcrumbList'].forEach((t) => h.assert(types.indexOf(t) >= 0, 'JSON-LD has ' + t + ': ' + types));
  const list = ld['@graph'].find((g) => g['@type'] === 'ItemList');
  h.assert(list.itemListElement.length >= 30 && list.itemListElement.every((i) => /\/recipes\/studio\/#[a-z0-9-]+$/.test(i.url) && i.name && i.image), 'ItemList names every recipe shown, with its studio link and picture: ' + list.itemListElement.length);
  const howto = ld['@graph'].find((g) => g['@type'] === 'HowTo');
  h.assert(howto.step.length >= 3, 'HowTo has its steps');
  const faq = ld['@graph'].find((g) => g['@type'] === 'FAQPage');
  const shownQ = [...html.matchAll(/<details class="rl-faq-item[^"]*"[^>]*>\s*<summary><h3>([^<]+)<\/h3>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  h.assert(faq.mainEntity.length >= 5 && faq.mainEntity.length <= 7, '5 to 7 questions: ' + faq.mainEntity.length);
  h.assert.equal(shownQ.join('|'), faq.mainEntity.map((q) => q.name).join('|'), 'the questions on the page are the ones in FAQPage');
  /* Internal links to the studio and related tools. */
  ['href="studio/"', 'href="../batch-edit/"', 'href="../photo-editor/"'].forEach((l) => h.assert(html.includes(l), 'links ' + l));
  /* Every picture says what it shows. */
  const imgs = [...html.replace(/<!-- BEGIN site footer -->[\s\S]*<!-- END site footer -->/, '').matchAll(/<img [^>]*>/g)].map((m) => m[0]);
  imgs.filter((i) => /rl-ba-(before|after)|-after\.webp"[^>]*alt="[^"]/.test(i)).forEach((i) => h.assert(/alt="[^"]{12,}"/.test(i), 'a pair picture has a real description: ' + i.slice(0, 120)));
  const studio = fs.readFileSync(path.join(ROOT, 'recipes/studio/index.html'), 'utf8');
  const st = studio.match(/<title>([^<]+)<\/title>/)[1];
  const sd = studio.match(/<meta name="description" content="([^"]+)"/)[1];
  h.assert(st.length <= 75 && sd.length >= 70 && sd.length <= 170 && /recipes\/studio\/"/.test(studio), 'studio page title, description and canonical');
  h.assert(/recipes\/studio\//.test(fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8')), 'the studio page is in the sitemap list');
  h.assert(/justedit\.io\/recipes\//.test(fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8')), 'llms.txt points answer engines at the recipes page');
};

cases['landing sections are generated from the recipe data and every picture is credited and within budget'] = async ({ h }) => {
  const src = fs.readFileSync(path.join(ROOT, 'recipes/index.html'), 'utf8');
  h.assert(landing.render(src) === src.replace(/\r\n/g, '\n'), 'recipes/index.html is out of date: node scripts/gen-media/recipes-landing.js');
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/photos/pages/credits.json'), 'utf8')).files;
  const credited = new Set(credits.map((f) => f.file));
  const dir = 'assets/photos/pages/recipes/';
  const media = ['assets/media/pages/recipes-hero.mp4', 'assets/media/pages/recipes-hero.webm', 'assets/media/pages/recipes-hero-m.mp4', 'assets/media/pages/recipes-hero-m.webm'];
  const files = fs.readdirSync(path.join(ROOT, dir)).map((f) => dir + f).concat(media, ['assets/photos/pages/og/recipes.jpg']);
  const missing = files.filter((f) => !credited.has(f));
  h.assert(!missing.length, 'not credited in credits.json: ' + missing.join(', '));
  credits.filter((c) => files.indexOf(c.file) >= 0).forEach((c) => {
    if (/\/sig-/.test(c.file)) h.assert(/^(Pexels|Pixabay) \(.+\)$|^JustEdit stock library/.test(c.source) && c.origin, c.file + ' names its source');
    else h.assert(/^Pexels \(.+\)$/.test(c.source) && /^https:\/\/www\.pexels\.com\/(photo|video)\//.test(c.origin), c.file + ' names its Pexels source');
  });
  h.assert(!credits.some((c) => /recipes-hero/.test(c.file) && /KoolShooters/.test(c.source)), 'the old film is no longer credited');
  files.forEach((f) => {
    const size = fs.statSync(path.join(ROOT, f)).size;
    const cap = /\.(mp4|webm)$/.test(f) ? 2e6 : 150e3;
    h.assert(size <= cap, f + ' is ' + size + ' bytes (cap ' + cap + ')');
  });
  h.assert(media.reduce((s, f) => s + fs.statSync(path.join(ROOT, f)).size, 0) <= 5e6, 'the four film files stay under 5 MB together');
  const { ON_DEMAND } = require('../scripts/build');
  files.forEach((f) => h.assert(ON_DEMAND.test(f), f + ' would be precached'));
};

cases['each "after" is its recipe applied by the engine to the "before"'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  const r = await page.evaluate(async () => {
    const LE = window.LE, P = LE.recipes.packs, L = P.landing, out = [];
    const read = async (u) => LE.fit(await LE.load(new File([await (await fetch(u)).blob()], 'x.webp', { type: 'image/webp' })), 200);
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const pairs = P.ids.map((id) => { const c = LE.recipes.find(id).metadata.cover; return { id, wf: LE.recipes.find(id), before: P.coverUrl(c, '../../'), after: P.coverUrl(c, '../../', true) }; })
      .concat(L.signature.map((id) => ({ id: 'sig:' + id, wf: LE.recipes.find(id), before: '../../assets/photos/pages/recipes/sig-' + id + '.webp', after: '../../assets/photos/pages/recipes/sig-' + id + '-after.webp' })))
      .concat(L.moods.map((m) => ({ id: 'mood:' + m.id, wf: LE.recipes.find(m.recipe), before: P.coverUrl(L.moodPhoto, '../../'), after: '../../assets/photos/pages/recipes/mood-' + m.id + '-after.webp' })));
    for (const x of pairs) {
      const before = await read(x.before);
      const shipped = px(await read(x.after));
      const fresh = px((await LE.recipes.apply(before, x.wf)).canvas);
      const orig = px(before);
      let d = 0, e = 0;
      for (let i = 0; i < fresh.length; i += 4) for (let k = 0; k < 3; k++) { d += Math.abs(fresh[i + k] - shipped[i + k]); e += Math.abs(orig[i + k] - shipped[i + k]); }
      out.push({ id: x.id, match: d / (fresh.length * 0.75), change: e / (fresh.length * 0.75) });
    }
    return out;
  });
  h.assert.equal(r.length, 18 + 8 + 6, 'eighteen occasion recipes, eight signature looks and six moods');
  r.forEach((x) => {
    /* The shipped after was made at full size and resized; grain and clarity differ a little at 200 px. */
    h.assert(x.match < 6, x.id + ': the after does not match the engine (' + x.match.toFixed(2) + ')');
    h.assert(x.change > (/^(sig|mood):/.test(x.id) ? 6 : 1), x.id + ': the after is too close to the before (' + x.change.toFixed(2) + ')');
  });
  h.assert.noErrors(page);
};

cases['before/after pairs drag, follow the keyboard and sweep once into view'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop');
  await page.evaluate(() => document.getElementById('wedding').scrollIntoView());
  await page.waitForFunction(() => { const b = document.querySelector('#wedding .rl-lead [data-ba]'); return b && parseFloat(b.style.getPropertyValue('--p')) === 50; }, null, { timeout: 8000 });
  await wait(1700);
  const sel = '#wedding .rl-lead [data-ba]';
  await page.waitForFunction((s) => [...document.querySelectorAll(s + ' img')].every((i) => i.complete && i.naturalWidth > 0), sel, { timeout: 8000 });
  const box = await page.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.5, { steps: 5 });
  await page.mouse.up();
  const p = parseFloat(await page.$eval(sel, (e) => getComputedStyle(e).getPropertyValue('--p')));
  h.assert(Math.abs(p - 20) < 2, 'dragging moves the line to 20%: ' + p);
  const clip = await page.$eval(sel + ' .rl-ba-after', (e) => getComputedStyle(e).clipPath);
  h.assert(/inset\(0(px)? 0(px)? 0(px)? 20/.test(clip), 'the result is clipped at the line: ' + clip);
  await page.keyboard.press('ArrowRight');
  const k = parseFloat(await page.$eval(sel, (e) => e.style.getPropertyValue('--p')));
  h.assert(k > p, 'arrow keys move the line');
  h.assert.noErrors(page);
};

cases['recipe cards: the Original button shows the photo as shot, desktop only'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop');
  const url = page.url();
  const sel = '.rl-sig[data-recipe="teal-dream"] .rl-one';
  await page.locator(sel).scrollIntoViewIfNeeded();
  await wait(900);
  h.assert.equal(await page.locator(sel + ' img').count(), 1, 'the original is not fetched until asked for');
  await page.hover(sel);
  await page.click(sel + ' .rl-orig');
  await page.waitForFunction((s) => { const i = document.querySelector(s + ' img.is-before'); return i && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'; }, sel);
  h.assert(/sig-teal-dream\.webp$/.test(await page.getAttribute(sel + ' img.is-before', 'src')), 'the photo as shot');
  await page.click(sel + ' .rl-orig');
  await page.waitForFunction((s) => getComputedStyle(document.querySelector(s + ' img.is-before')).opacity === '0', sel);
  h.assert.equal(page.url(), url, 'the button opens nothing');
  h.assert.noErrors(page);
  const ph = await h.open(browser, base, '/recipes/', 'phone');
  h.assert(await ph.evaluate(() => [...document.querySelectorAll('.rl-orig')].every((b) => !b.getClientRects().length)), 'a phone has no button on the pictures');
};

/* The studio opened on a look: the photo is a sample, the look is applied and its steps are listed on the Steps tab. */
async function studioReady(page) {
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage && window.LERecipesPage.state.look && window.LERecipesPage.idle(), null, { timeout: 30000 });
}
const afterDiffers = (page) => page.evaluate(() => { const a = document.querySelector('#rx-compare canvas.is-after'), b = document.querySelector('#rx-compare canvas.is-before'); return a.width > 0 && a.width === b.width && a.toDataURL() !== b.toDataURL(); });

cases['a signature look and an occasion recipe open in the recipe studio with their steps'] = async ({ browser, base, h }) => {
  for (const sel of ['#signature .rl-sig[data-recipe="noir"] .rl-open', '#party .rl-card .rl-open']) {
    const page = await h.open(browser, base, '/recipes/', 'phone');
    await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel);
    const href = await page.$eval(sel, (a) => a.getAttribute('href'));
    const id = href.split('#')[1];
    await Promise.all([page.waitForURL(/\/recipes\/studio\/#/), page.click(sel)]);
    await studioReady(page);
    await page.evaluate(() => window.LERecipesPage.setTab('steps'));
    const r = await page.evaluate(() => ({ title: document.getElementById('rx-title').textContent, steps: document.querySelectorAll('#rx-steps li').length, hash: location.hash, look: window.LERecipesPage.state.look.metadata.id }));
    const want = await page.evaluate((i) => window.LE.recipes.find(i).metadata.name, id);
    h.assert.equal(r.hash, '#' + id, 'the studio opens on the same recipe');
    h.assert.equal(r.look, id, 'the look is applied');
    h.assert(r.title.indexOf(want) >= 0, 'the recipe is shown: ' + r.title);
    h.assert(r.steps >= 4, 'its steps are listed for editing');
    h.assert(await afterDiffers(page), 'the look changes the photo');
    h.assert(await h.noOverflow(page), 'no sideways scroll with the look open');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['moods: each button shows its look on the photo and the matching recipe, which opens in the studio'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop');
  await page.evaluate(() => document.getElementById('looks').scrollIntoView());
  const seen = [];
  for (const m of DATA.moods) {
    await page.click('.rl-mood-b[data-mood="' + m.id + '"]');
    await page.waitForFunction((id) => /mood-/.test(document.querySelector('#rl-mood-view .rl-ba-after').getAttribute('src')) && document.querySelector('#rl-mood-view .rl-ba-after').getAttribute('src').indexOf('mood-' + id + '-after') >= 0, m.id, { timeout: 8000 });
    const r = await page.evaluate((id) => {
      const info = [...document.querySelectorAll('.rl-mood-info')].filter((x) => !x.hidden);
      const img = document.querySelector('#rl-mood-view .rl-ba-after');
      return { n: info.length, mood: info[0] && info[0].dataset.mood, href: info[0] && info[0].querySelector('.rl-open').getAttribute('href'), alt: img.alt, pressed: document.querySelector('.rl-mood-b[data-mood="' + id + '"]').getAttribute('aria-pressed') };
    }, m.id);
    h.assert(r.n === 1 && r.mood === m.id && r.pressed === 'true', m.id + ': one recipe shown and its button pressed');
    h.assert.equal(r.href, 'studio/#' + m.recipe, m.id + ': the link opens its recipe');
    h.assert(r.alt.indexOf(m.look.metadata.name) >= 0, m.id + ': the picture says which look it is');
    seen.push(r.href);
  }
  h.assert.equal(new Set(seen).size, 6, 'six different recipes');
  await Promise.all([page.waitForURL(/\/recipes\/studio\/#/), page.click('.rl-mood-info:not([hidden]) .rl-open')]);
  await studioReady(page);
  h.assert.equal(await page.evaluate(() => window.LERecipesPage.state.look.metadata.name), DATA.moods[DATA.moods.length - 1].look.metadata.name, 'the studio shows the recipe of the last mood');
  h.assert.noErrors(page);
};

cases['old /recipes/ deep links still open in the studio; section anchors stay on the landing'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/#golden-hour', 'desktop');
  await studioReady(page);
  h.assert(/\/recipes\/studio\/#golden-hour$/.test(page.url()), 'an id link lands on the studio: ' + page.url());
  h.assert.equal(await page.evaluate(() => window.LERecipesPage.state.look.metadata.name), 'Golden Hour', 'the recipe opens');
  const link = await page.evaluate(async () => (await window.LE.recipes.encodeLink(window.LE.recipes.find('noir'), { base: location.origin + '/recipes/' })).url);
  const p2 = await h.open(browser, base, link.replace(/^https?:\/\/[^/]+/, ''), 'desktop');
  await p2.waitForSelector('#rx-shared:not([hidden]) #rx-shared-save');
  h.assert(/\/recipes\/studio\/#r=/.test(p2.url()), 'an old share link lands on the studio');
  h.assert(/\/recipes\/studio\/#r=/.test(await page.evaluate(async () => (await window.LE.recipes.encodeLink(window.LE.recipes.find('noir'))).url)), 'new share links point at the studio');
  for (const a of ['wedding', 'signature', 'looks', 'how', 'faq']) {
    const p3 = await h.open(browser, base, '/recipes/#' + a, 'desktop');
    h.assert(new RegExp('/recipes/#' + a + '$').test(p3.url()) && await p3.$('.rl-hero'), 'the #' + a + ' anchor stays on the landing');
    h.assert.noErrors(p3);
    await p3.context().close();
  }
  h.assert.noErrors(page); h.assert.noErrors(p2);
};

cases['theme: light by default even when the system is dark, dark when chosen, the skin applies'] = async ({ browser, base, h }) => {
  const bgLum = (page) => page.evaluate(() => {
    const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  });
  /* No choice stored, system set to dark: the site's default is light. */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', serviceWorkers: 'block' });
  const p1 = await ctx.newPage();
  await p1.goto(base + '/recipes/', { waitUntil: 'networkidle' });
  h.assert.equal(await p1.getAttribute('html', 'data-theme'), 'light', 'light by default');
  h.assert.equal(await p1.getAttribute('html', 'data-skin'), 'aqua', 'the default skin');
  h.assert(await bgLum(p1) > 0.8, 'the page is light');
  const heroInk = await p1.$eval('.rl-hero h1', (e) => getComputedStyle(e).color);
  await ctx.close();
  const p2 = await h.openTheme(browser, base, '/recipes/', 'desktop', 'dark');
  h.assert.equal(await p2.getAttribute('html', 'data-theme'), 'dark', 'dark when chosen');
  h.assert(await bgLum(p2) < 0.2, 'the page is dark');
  h.assert(await p2.$eval('.rl-hero h1', (e) => getComputedStyle(e).color) !== heroInk, 'the hero follows the theme');
  /* The theme switch in the header changes it in place. */
  await p2.evaluate(() => window.LE.appearance.setMode('light'));
  h.assert(await bgLum(p2) > 0.8, 'switching to light repaints the page');
  /* Another skin's tokens reach the page. */
  await p2.evaluate(() => window.LE.appearance.setSkin('clear'));
  await wait(400);
  h.assert(!(await p2.getAttribute('html', 'data-skin')), 'the Clear skin applies');
  h.assert.noErrors(p2);
  await p2.context().close();
};

cases['contrast: hero text, cards and labels keep AA (4.5:1) against the pixels behind them, light and dark'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    for (const vp of ['desktop', 'small']) {
      const page = await h.openTheme(browser, base, '/recipes/', vp, theme, { reducedMotion: 'reduce' });
      await page.evaluate(() => document.fonts.ready);
      await loadAll(page);
      const rows = await pixelContrast(page, [
        '.rl-hero h1', '.rl-answer', '.rl-facts li', '.rl-crumbs a', '.rl-look-k', '.rl-look-name', '.rl-look-steps span', '.rl-look-steps b', '.rl-look-foot', '.rl-hero .rl-open', '.rl-pick-b', '.rl-credit',
        '.rl-film-tag', '.rl-sec-head p', '.rl-sig h3', '.rl-sig p', '.rl-sig .rl-chips li', '.rl-sig .rl-open', '.rl-mood-b span', '.rl-mood-info h3', '.rl-mood-info p', '.rl-mood-info .rl-chips li',
        '.rl-how-list p', '.rl-file-steps li', '.rl-file-foot', '.rl-card h3', '.rl-card p', '.rl-card .rl-chips li', '.rl-lead-text p', '.rl-pack-head p', '.rl-index-t small', '.rl-credit-line', '.rl-faq-item h3', '.rl-faq-item p', '.rl-make-in p'
      ].join(', '));
      h.assert(rows.length > 60, theme + ' ' + vp + ': measured ' + rows.length + ' text boxes');
      const bad = rows.filter((x) => x.ratio < 4.5);
      h.assert(!bad.length, theme + ' ' + vp + ': ' + bad.slice(0, 4).map((x) => '"' + x.text + '" ' + x.ratio + ':1 (' + x.color + ')').join(' | '));
      await page.context().close();
    }
  }
};

cases['hero: five distinct looks over the film, each with its own grade and its own recipe'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop', { reducedMotion: 'reduce' });
  const ids = await page.evaluate(() => window.LERecipesLanding.looks);
  h.assert.equal(ids.join(','), DATA.hero.map((x) => x.look.metadata.id).join(','), 'the hero cycles the looks from the data');
  const film = await page.$eval('[data-rl-film]', (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; });
  const stats = [];
  for (const id of ids) {
    await page.click('.rl-pick-b[data-look="' + id + '"]');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await page.evaluate(() => {
      const fx = getComputedStyle(document.querySelector('.rl-grade-fx'));
      const vis = [...document.querySelectorAll('.rl-look')].filter((x) => !x.hidden);
      return { fx: fx.backdropFilter || fx.webkitBackdropFilter, lo: getComputedStyle(document.querySelector('.rl-grade-lo')).backgroundColor, look: document.querySelector('[data-rl-grade]').dataset.look,
        shown: vis.map((x) => x.dataset.look), tag: document.querySelector('[data-rl-tag]').textContent, name: vis[0].querySelector('.rl-look-name').textContent, href: vis[0].querySelector('.rl-open').getAttribute('href') };
    });
    h.assert(r.look === id && r.shown.length === 1 && r.shown[0] === id, id + ': the grade and the panel show the same recipe');
    h.assert(r.tag === r.name && r.href === 'studio/#' + id, id + ': the label and link match');
    /* Right part of the film (after the line): mean colour and colourfulness. */
    const shot = await page.screenshot({ clip: { x: film.x + film.width * 0.6, y: film.y + film.height * 0.2, width: film.width * 0.38, height: film.height * 0.6 } });
    const m = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let r = 0, gg = 0, b = 0, s = 0, n = 0;
      for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; s += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); n++; }
      return [r / n, gg / n, b / n, s / n];
    }, shot.toString('base64'));
    stats.push({ id, fx: r.fx + ' ' + r.lo, m });
  }
  h.assert.equal(new Set(stats.map((s) => s.fx)).size, ids.length, 'every look has its own grade: ' + stats.map((s) => s.fx).join(' / '));
  for (let i = 0; i < stats.length; i++) for (let j = i + 1; j < stats.length; j++) {
    const a = stats[i].m, b = stats[j].m;
    const dist = Math.sqrt([0, 1, 2, 3].reduce((t, k) => t + (a[k] - b[k]) * (a[k] - b[k]), 0));
    h.assert(dist > 12, stats[i].id + ' and ' + stats[j].id + ' look too alike on the film (' + dist.toFixed(1) + ')');
  }
  const bw = stats.find((s) => s.id === 'classic-bw');
  h.assert(bw && bw.m[3] < 6, 'black and white really is black and white: ' + (bw && bw.m[3].toFixed(1)));
  h.assert.noErrors(page);
};

cases['hero film: muted, inline, the phone cut on phones, paused off screen, and the looks cycle'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop');
  await page.waitForFunction(() => document.querySelectorAll('.rl-video source').length === 2, null, { timeout: 8000 });
  const r = await page.evaluate(() => { const v = document.querySelector('.rl-video'); return { muted: v.muted, inline: v.playsInline, loop: v.loop, src: [...v.querySelectorAll('source')].map((s) => s.getAttribute('src')) }; });
  h.assert(r.muted && r.inline && r.loop, 'muted, inline and looping');
  h.assert(r.src.every((s) => /recipes-hero\.(webm|mp4)$/.test(s)), 'the wide cut on a desktop: ' + r.src);
  const first = await page.evaluate(() => window.LERecipesLanding.current());
  await page.waitForFunction((f) => window.LERecipesLanding.current() !== f, first, { timeout: 12000 });
  const now = await page.evaluate(() => ({ cur: window.LERecipesLanding.current(), grade: document.querySelector('[data-rl-grade]').dataset.look, shown: [...document.querySelectorAll('.rl-look')].filter((x) => !x.hidden).map((x) => x.dataset.look) }));
  h.assert(now.grade === now.cur && now.shown.join() === now.cur, 'the next look is on the film and in the panel: ' + JSON.stringify(now));
  /* Picking a look stops the cycle. */
  await page.click('.rl-pick-b[data-look="classic-bw"]');
  await wait(7000);
  h.assert.equal(await page.evaluate(() => window.LERecipesLanding.current()), 'classic-bw', 'a picked look stays');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
  await page.waitForFunction(() => document.querySelector('.rl-video').paused && document.querySelector('.rl-hero').classList.contains('is-paused'), null, { timeout: 5000 });
  const phone = await h.open(browser, base, '/recipes/', 'small');
  await phone.waitForFunction(() => document.querySelectorAll('.rl-video source').length === 2, null, { timeout: 8000 });
  h.assert(await phone.evaluate(() => [...document.querySelectorAll('.rl-video source')].every((s) => /recipes-hero-m\./.test(s.getAttribute('src')))), 'the 4:5 cut on a phone');
  h.assert.noErrors(page); h.assert.noErrors(phone);
};

cases['reduced motion: poster only, nothing moves or cycles, pairs and sections are shown at rest'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/recipes/', vp, { reducedMotion: 'reduce' });
    await wait(600);
    const r = await page.evaluate(() => {
      const v = document.querySelector('.rl-video');
      const moving = document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('footer'))).length;
      return {
        sources: v.querySelectorAll('source').length, shown: getComputedStyle(v).display !== 'none',
        poster: getComputedStyle(document.querySelector('.rl-film')).backgroundImage,
        hidden: [...document.querySelectorAll('.rl-rv, .rl-hero-copy > *, .rl-stage')].filter((e) => getComputedStyle(e).opacity !== '1').length,
        pairs: [...document.querySelectorAll('[data-ba]')].filter((b) => (b.style.getPropertyValue('--p') || '50%') !== '50%').length,
        moving, look: window.LERecipesLanding.current()
      };
    });
    h.assert(!r.sources && !r.shown, 'no film is loaded or shown');
    h.assert(/recipes-hero-poster/.test(r.poster), 'the poster stands in: ' + r.poster);
    h.assert.equal(r.hidden, 0, 'nothing waits for a reveal');
    h.assert.equal(r.pairs, 0, 'pairs rest at the middle');
    h.assert.equal(r.moving, 0, 'no animation runs outside the footer');
    await wait(6500);
    h.assert.equal(await page.evaluate(() => window.LERecipesLanding.current()), r.look, 'the looks do not cycle');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['studio: the signature looks lead, every look is drawn on the photo, groups and search filter them'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  await page.click('.rx-sample');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle(), null, { timeout: 20000 });
  const groups = await page.$$eval('#rx-groups .rx-chip', (b) => b.map((x) => x.dataset.group));
  ['popular', 'film', 'portrait', 'bw', 'expert', 'all'].forEach((g) => h.assert(groups.indexOf(g) >= 0, 'a ' + g + ' group'));
  h.assert.equal(await page.getAttribute('#rx-groups .rx-chip[data-group="popular"]', 'aria-pressed'), 'true', 'Popular is the first view');
  /* The signature looks come first, each tile a thumbnail of the photo. */
  await page.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready').length >= 4, null, { timeout: 25000 });
  const first = await page.$$eval('#rx-looks .rx-tile[data-id]', (t) => t.map((e) => e.dataset.id));
  h.assert.equal(first.slice(0, 4).join(','), 'teal-dream,subway-gold,press-print,velvet-night', 'the signature looks lead: ' + first.slice(0, 4));
  h.assert(await page.evaluate(() => [...document.querySelectorAll('#rx-looks .rx-tile.is-ready img')].every((i) => i.getAttribute('src') && i.complete && i.naturalWidth > 0)), 'ready tiles show a picture');
  const counts = {};
  for (const g of ['popular', 'bw', 'expert', 'all']) {
    await page.click('#rx-groups .rx-chip[data-group="' + g + '"]');
    counts[g] = await page.$$eval('#rx-looks .rx-tile[data-id]', (t) => t.length);
    h.assert.equal(await page.getAttribute('#rx-groups .rx-chip[data-group="' + g + '"]', 'aria-pressed'), 'true', g + ' is pressed');
  }
  h.assert(counts.popular > 0 && counts.bw > 0 && counts.expert > 0 && counts.all > counts.popular && counts.all >= counts.bw + counts.expert, 'each group has looks and All holds them: ' + JSON.stringify(counts));
  h.assert.equal(await page.$eval('#rx-looks-count', (e) => e.textContent), counts.all + ' looks', 'the count follows the group');
  /* search reaches every group and shows a way back when nothing matches */
  await page.fill('#rx-q', 'noir');
  await wait(500);
  const hits = await page.$$eval('#rx-looks .rx-tile[data-id]', (t) => t.length);
  h.assert(hits > 0 && hits < counts.all, 'search narrows the library: ' + hits);
  await page.fill('#rx-q', 'zzzz-nothing');
  await page.waitForSelector('#rx-looks-empty:not([hidden])');
  await page.fill('#rx-q', '');
  await page.waitForFunction(() => document.getElementById('rx-looks-empty').hidden);
  /* Choosing a tile applies the look. */
  await page.click('#rx-groups .rx-chip[data-group="popular"]');
  await page.click('#rx-looks .rx-tile[data-id="teal-dream"]');
  await page.waitForFunction(() => window.LERecipesPage.state.look && window.LERecipesPage.state.look.metadata.id === 'teal-dream' && window.LERecipesPage.idle(), null, { timeout: 20000 });
  h.assert.equal(await page.getAttribute('#rx-looks .rx-tile[data-id="teal-dream"]', 'aria-pressed'), 'true', 'the chosen tile is pressed');
  h.assert(await afterDiffers(page), 'the chosen look changes the photo');
  h.assert.noErrors(page);
};

cases['studio editor: set a step strength, switch a step off, reorder, save as mine and download'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/#ivory-vows', 'desktop');
  await studioReady(page);
  await page.evaluate(() => window.LERecipesPage.setTab('steps'));
  await page.waitForSelector('#rx-steps li');
  const sum = () => page.evaluate(() => { const c = document.querySelector('#rx-compare canvas.is-after'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i + 1] + d[i + 2]; return s; });
  const s0 = await sum();
  /* step strength: the first step at 0 % folds to its no-change value */
  await page.$eval('#rx-k-0', (e) => { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => window.LERecipesPage.idle(), null, { timeout: 15000 });
  await wait(300);
  h.assert((await sum()) !== s0, 'the preview follows a step strength');
  const cur = await page.evaluate(() => window.LERecipesPage.current().steps[0].parameters.value);
  h.assert.equal(cur, 0, 'a step at 0 % folds to its no-change value');
  /* switch the second step off, move the third up */
  const label2 = await page.$eval('#rx-steps li:nth-child(2) .rx-step-t b', (e) => e.textContent);
  await page.$eval('#rx-steps li:nth-child(2) input[type=checkbox]', (e) => { e.click(); });
  const order0 = await page.$$eval('#rx-steps li .rx-step-t b', (b) => b.map((x) => x.textContent));
  await page.click('#rx-steps li:nth-child(3) .rx-up');
  const order = await page.$$eval('#rx-steps li .rx-step-t b', (b) => b.map((x) => x.textContent));
  h.assert.equal(order[1], order0[2], 'Up moved the step');
  h.assert(await page.evaluate(() => window.LERecipesPage.state.dirty), 'the studio notes the look was edited');
  /* compare views */
  await page.click('#rx-compare-btn');
  h.assert.equal(await page.$eval('#rx-compare', (e) => e.dataset.view), 'split', 'Compare shows the split');
  /* save as mine: a valid recipe with the folded values */
  await page.evaluate(() => window.LERecipesPage.setTab('save'));
  await page.fill('#rx-name', 'Ivory, my way');
  await page.click('#rx-save');
  const saved = await page.evaluate((label2) => { const w = window.LE.userRecipes.all()[0]; return { name: w.metadata.name, ok: window.LE.recipes.validate(window.LE.recipes.stringify(w)).ok, off: (w.steps.find((s) => s.label === label2) || {}).enabled, exp: w.steps.some((s) => s.parameters && s.parameters.value === 0), keys: Object.keys(w).join(',') }; }, label2);
  h.assert(saved.ok && saved.name === 'Ivory, my way', 'saved as a valid recipe of my own: ' + JSON.stringify(saved));
  h.assert(saved.off === false && saved.exp, 'the switched-off step and the step strength are in the saved file');
  h.assert(!/intensity|strengths/.test(saved.keys), 'no new top-level fields');
  h.assert.equal(await page.textContent('#rx-title'), 'Ivory, my way', 'the title follows');
  h.assert.equal(await page.$$eval('#rx-mine li', (l) => l.length), 1, 'it is listed with the ones on this device');
  const dl = await h.capture(page, () => page.click('#rx-file-dl'));
  h.assert.equal(dl.name, 'ivory-my-way.jerecipe', 'the recipe file is named after it');
  h.assert.noErrors(page);
};

cases['studio editor: move a step with the keyboard and by dragging its handle'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/#garden-film', 'desktop');
  await studioReady(page);
  await page.evaluate(() => window.LERecipesPage.setTab('steps'));
  await page.waitForSelector('#rx-steps li');
  const before = await page.$$eval('#rx-steps li .rx-step-t b', (b) => b.map((x) => x.textContent));
  await page.focus('#rx-steps li:nth-child(1) .rx-grip');
  await page.keyboard.press('ArrowDown');
  const after = await page.$$eval('#rx-steps li .rx-step-t b', (b) => b.map((x) => x.textContent));
  h.assert.equal(after[1], before[0], 'ArrowDown on the handle moves the step down');
  h.assert(await page.evaluate(() => document.activeElement.classList.contains('rx-grip')), 'focus stays on a handle');
  await wait(400);   /* the reorder glide settles */
  const g = await page.$eval('#rx-steps li:nth-child(1) .rx-grip', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const third = await page.$eval('#rx-steps li:nth-child(3)', (e) => { const b = e.getBoundingClientRect(); return b.top + b.height * 0.75; });
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x, third, { steps: 8 });
  await page.mouse.up();
  const dragged = await page.$$eval('#rx-steps li .rx-step-t b', (b) => b.map((x) => x.textContent));
  h.assert.equal(dragged[2], after[0], 'dragging the handle reorders: ' + dragged.join(','));
  h.assert.noErrors(page);
};

cases['studio at 360 px and under reduced motion: no sideways scroll, readable small text, in both themes'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.openTheme(browser, base, '/recipes/studio/', 'small', theme, { reducedMotion: 'reduce' });
    await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
    h.assert(await h.noOverflow(page), 'the empty studio scrolls sideways (' + theme + ')');
    await page.goto(base + '/recipes/studio/#true-colour-day', { waitUntil: 'networkidle' });
    await studioReady(page);
    await page.evaluate(() => window.LERecipesPage.setTab('looks'));
    await page.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready').length >= 2, null, { timeout: 20000 });
    h.assert(await h.noOverflow(page), 'the looks scroll sideways (' + theme + ')');
    await page.evaluate(() => window.LERecipesPage.setTab('steps'));
    await page.waitForSelector('#rx-steps li');
    h.assert(await h.noOverflow(page), 'the steps scroll sideways (' + theme + ')');
    const small = await h.inkContrast(page, '#rx-panel .rx-step-v, #rx-panel .rx-hint, #rx-panel .rx-step-k label');
    small.forEach((x) => h.assert(x.ratio >= 4.5, theme + ': "' + x.text + '" is ' + x.ratio + ':1 (' + x.color + ' on ' + x.bg + ')'));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

module.exports = cases;

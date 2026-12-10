'use strict';
/* Footer stage pets (le-footer.js + assets/js/pets/<id>.js): the studio dock's pets drawn larger, one small file each,
   loaded only when first shown. Same names as the dock; the stage's hooks (fp-head, fp-eye > fp-pupil + fp-lid, fp-mouth,
   fp-happy) stay in place so tracking, blinking and the happy face keep working. SHOTS=<folder> saves screenshots. */
const fs = require('fs');
const path = require('path');
const IDS = ['cat', 'corgi', 'bunny', 'panda', 'fox', 'duck'];
const NAMES = ['Miso the cat', 'Biscuit the corgi', 'Mochi the bunny', 'Bao the panda', 'Kit the fox', 'Pip the duckling'];
const SHOTS = process.env.SHOTS;

async function toStage(page) {
  await page.evaluate(() => document.querySelector('[data-lh-stage]').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => document.querySelector('[data-lh-pet] svg'), null, { timeout: 15000 });
  await page.waitForTimeout(700);
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator('[data-lh-stage]').screenshot({ path: path.join(SHOTS, name + '.png') });
}
function parts() {
  const svg = document.querySelector('[data-lh-pet] svg');
  const eyes = [].slice.call(svg.querySelectorAll('.fp-eye'));
  return {
    name: document.querySelector('[data-lh-pet-name]').textContent,
    hooks: ['.fp-shadow', '.fp-body', '.fp-head', '.fp-mouth', '.fp-happy'].filter((s) => !svg.querySelector(s)),
    eyes: eyes.length, eyeParts: eyes.every((e) => e.querySelector('.fp-pupil') && e.querySelector('.fp-lid[data-origin]')),
    happyHidden: getComputedStyle(svg.querySelector('.fp-happy')).display === 'none'
  };
}

/* Text over its real background: the sky is a sibling layer, so words on it are measured against --m-sky. */
function contrasts() {
  const parse = (c) => (c || '').match(/[\d.]+/g).map(Number);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const foot = document.querySelector('.lh-mega');
  const probe = document.createElement('i'); probe.style.color = getComputedStyle(foot).getPropertyValue('--m-sky').trim(); foot.appendChild(probe);
  const sky = parse(getComputedStyle(probe).color); probe.remove();
  const bgOf = (el) => { for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.5) return c; } return [255, 255, 255]; };
  const out = [];
  const add = (sel, onSky) => [].slice.call(foot.querySelectorAll(sel)).filter((e) => e.offsetParent !== null).slice(0, 3).forEach((e) => {
    const a = lum(parse(getComputedStyle(e).color)), b = lum(onSky ? sky : bgOf(e));
    out.push({ sel, text: e.textContent.trim().slice(0, 20), ratio: Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 100) / 100 });
  });
  [['.lh-foot-lead .lh-foot-title', 1], ['.lh-foot-title em', 1], ['.lh-hubs-h', 1],
    ['.lh-lcard:not(.lh-promo) li a', 0], ['.lh-lcard:not(.lh-promo) .lh-lcard-h p', 0], ['.lh-fb-safe', 0],
    ['.lh-stage-name', 0], ['.lh-foot-base p', 0], ['.lh-fb-links a', 0]].forEach((p) => add(p[0], p[1]));
  return out;
}

const landReqs = (page) => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /img\/footer\/scene\//.test(e.name)).length);
/* Everything in the scene except the clouds, the bird and the butterflies: no transform and no animation. */
/* le-img-in is the site-wide 180 ms fade as a lazy picture arrives (app.css, img.le-in): a one-time load fade, not motion. */
const stillParts = (page) => page.evaluate(() => [].filter.call(document.querySelectorAll('.lh-land .lh-sc-l, .lh-land img:not(.lh-sc-cloud):not(.lh-sc-critter), .lh-land .lh-sc-tile, .lh-land .lh-sc-word'),
  (el) => (el.style.transform && el.style.transform !== 'none') || !/^(none|le-img-in)$/.test(getComputedStyle(el).animationName)).map((el) => el.className + ' ' + el.style.transform + ' ' + getComputedStyle(el).animationName));

module.exports = {
  'footer on a phone: tabs over the four link cards, which swipe sideways with the next one peeking in; desktop keeps the grid': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'phone');
    await page.evaluate(() => document.querySelector('.lh-ltabs').scrollIntoView({ block: 'center' }));
    const a = await page.evaluate(() => {
      const row = document.querySelector('.lh-lcards'), cards = [...row.querySelectorAll(':scope > .lh-lcard')], c1 = cards[1].getBoundingClientRect();
      return { tabs: [...document.querySelectorAll('.lh-ltab')].map((t) => t.textContent + (t.getAttribute('aria-pressed') === 'true' ? '*' : '')), hint: getComputedStyle(document.querySelector('.lh-lhint')).display,
        peek: c1.left < innerWidth && c1.left > innerWidth * 0.6, snap: getComputedStyle(row).scrollSnapType, controls: document.querySelector('.lh-ltab').getAttribute('aria-controls') === cards[0].id };
    });
    h.assert.equal(a.tabs.join(), 'Studios*,Photo,PDF,Learn', 'four tabs, the first selected');
    h.assert(a.peek && /x/.test(a.snap) && a.hint !== 'none' && a.controls, 'the next card peeks in from the right and the row snaps: ' + JSON.stringify(a));
    await page.click('.lh-ltab:nth-child(3)'); await page.waitForTimeout(900);
    const b = await page.evaluate(() => ({ on: document.querySelector('.lh-ltab.is-on').textContent, left: Math.round(document.querySelectorAll('.lh-lcards > .lh-lcard')[2].getBoundingClientRect().left) }));
    h.assert(b.on === 'PDF' && b.left >= 0 && b.left < 40, 'a tab brings its card into view: ' + JSON.stringify(b));
    await page.evaluate(() => { const r = document.querySelector('.lh-lcards'); r.scrollTo({ left: r.scrollWidth, behavior: 'auto' }); }); await page.waitForTimeout(500);
    h.assert.equal(await page.evaluate(() => document.querySelector('.lh-ltab.is-on').textContent), 'Learn', 'swiping moves the tab');
    h.assert(await h.noOverflow(page), 'no sideways scroll of the page');
    h.assert.noErrors(page);
    const desk = await h.open(browser, base, '/', 'desktop');
    const d = await desk.evaluate(() => [getComputedStyle(document.querySelector('.lh-ltabs')).display, getComputedStyle(document.querySelector('.lh-lcards')).display]);
    h.assert(d[0] === 'none' && d[1] === 'grid', 'desktop: no tabs, the grid stays: ' + d.join());
  },
  'footer: no repeated segment (no promise cards, plain link row or hub chips); the privacy line once; the copyright in the wordmark': async ({ browser, base, h }) => {
    for (const vp of ['desktop', 'phone']) {
      const page = await h.open(browser, base, '/', vp);
      const r = await page.evaluate(() => {
        const f = document.querySelector('footer.lh-mega'), line = 'Works offline. Your bills, IDs, and photos never leave your device.';
        return { kids: [].map.call(f.children, (c) => c.className.split(' ')[0]).filter((k) => k !== 'lh-sky' && k !== 'lh-ltabs'),
          gone: f.querySelectorAll('.lh-promo, .hp-foot-top, .pg-foot-hubs').length, cards: f.querySelectorAll('.lh-lcards > .lh-lcard').length,
          privacy: f.textContent.split(line).length - 1, legal: ['about/', 'terms/', 'licenses/', 'privacy-proof/'].map((u) => f.querySelectorAll('a[href$="' + u + '"]').length),
          install: f.querySelectorAll('[data-le-install]').length,
          mark: !!f.querySelector('.lh-fb-id .le-wordmark > span') && f.querySelector('.lh-fb-id .le-wordmark').textContent === 'justedit' };
      });
      h.assert.equal(r.kids.join(), 'lh-foot-lead,lh-lcards,lh-stage,lh-foot-base', vp + ': the sign-off, the link cards, the scene, the bar');
      h.assert(!r.gone && r.cards === 4 && r.privacy === 1 && r.legal.join() === '1,1,1,1' && r.install === 1 && r.mark, vp + ': ' + JSON.stringify(r));
      h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
      h.assert.noErrors(page);
      await page.context().close();
    }
  },
  'footer scene: no tool ring; grounded layers back to front (clouds, the word, hills, trees, meadow, flowers); a grass edge over the base bar': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    h.assert.equal(await landReqs(page), 0, 'no scene picture before the footer comes near');
    await toStage(page);
    await page.waitForFunction(() => document.querySelector('.lh-sc-word svg .lh-wd-bear[d^="M"]'), null, { timeout: 8000 });
    const r = await page.evaluate(() => {
      const st = document.querySelector('.lh-stage'), sr = st.getBoundingClientRect();
      const order = [].map.call(st.querySelectorAll('.lh-land > .lh-sc-l'), (l) => l.className.replace('lh-sc-l ', ''));
      const front = [].map.call(st.querySelectorAll('.lh-land-front > .lh-sc-l'), (l) => l.className.replace('lh-sc-l ', ''));
      const z = (sel) => +getComputedStyle(st.querySelector(sel)).zIndex;
      const word = st.querySelector('.lh-sc-word'), wr = word.getBoundingClientRect();
      /* every tree, the cottage, the fence and every bush: its base sits below the meadow's solid grass line (87%) */
      const meadowTop = st.querySelector('.lh-sc-meadow').getBoundingClientRect().top - sr.top;
      const solid = meadowTop + 0.243 * st.querySelector('.lh-sc-meadow').getBoundingClientRect().height;
      const floating = [].filter.call(st.querySelectorAll('.lh-sc-mid img, .lh-sc-front img'), (im) => getComputedStyle(im).display !== 'none')
        .map((im) => ({ f: im.src.split('/').pop(), base: im.getBoundingClientRect().bottom - sr.top })).filter((x) => x.base < solid - 1);
      const edge = getComputedStyle(document.querySelector('.lh-foot-base'), '::before');
      const sk = { glyphs: word.querySelector('.lh-wd-glyphs').textContent, metrics: word.querySelectorAll('.lh-wd-metric').length, labels: [].map.call(word.querySelectorAll('.lh-wd-label:not(.lh-wd-num)'), (t) => t.textContent).join(), bearings: (word.querySelector('.lh-wd-bear').getAttribute('d').match(/M/g) || []).length, bowls: word.querySelectorAll('.lh-wd-bowl').length, glyphFill: getComputedStyle(word.querySelector('.lh-wd-fill')).fill, glyphLine: getComputedStyle(word.querySelector('.lh-wd-glyphs')).fill, masked: !!word.querySelector('.lh-wd-glyphs[mask]'), font: getComputedStyle(word.querySelector('.lh-wd-glyphs')).fontFamily };
      return { ring: document.querySelectorAll('.lh-ring, .lh-orb').length, order, front, zBack: z('.lh-land:not(.lh-land-front)'), zPet: z('.lh-stage-mid'), zFront: z('.lh-land-front'), sk, wordTop: (wr.top - sr.top) / sr.height, wordBot: (wr.bottom - sr.top) / sr.height, floating, edge: edge.backgroundImage, edgeTop: edge.top, quilt: /quilt/.test(getComputedStyle(document.querySelector('.lh-foot-base')).backgroundImage) };
    });
    h.assert.equal(r.ring, 0, 'the tool cards around the pet are gone');
    h.assert.equal(r.order.join(), 'lh-sc-sky,lh-sc-wordl,lh-sc-far,lh-sc-mid,lh-sc-near,lh-sc-front,lh-sc-air', 'back to front: ' + r.order.join());
    /* the pet walks in front of the hills, trees and cottage but behind the meadow's grass and flowers */
    h.assert(r.front.join() === 'lh-sc-near,lh-sc-front,lh-sc-air' && r.zBack < r.zPet && r.zPet < r.zFront, 'the pet stands between the field and the grass: ' + JSON.stringify([r.front, r.zBack, r.zPet, r.zFront]));
    h.assert(r.sk.glyphs === 'justedit' && r.sk.metrics === 4 && r.sk.labels === 'ascender,x-height,baseline,descender' && r.sk.bearings === 9 && r.sk.bowls === 2 && /LE Wordmark|LE Display/.test(r.sk.font), 'the word is a type skeleton in the wordmark face: outlines, metric lines, bearings and bowls: ' + JSON.stringify(r.sk));
    h.assert(/0\.0[0-9]\)$|0\.1[0-9]?\)$/.test(r.sk.glyphFill) && r.sk.glyphLine === 'none' && r.sk.masked && r.wordTop > 0.15 && r.wordBot < 0.85, 'outlined, not filled, and placed behind the hills: ' + JSON.stringify(r));
    h.assert(!r.floating.length, 'nothing stands above the grass line: ' + JSON.stringify(r.floating));
    h.assert(/grass-edge\.svg/.test(r.edge) && parseFloat(r.edgeTop) < 0 && !r.quilt, 'a grass edge overhangs the base bar, no quilt: ' + JSON.stringify(r));
    h.assert.noErrors(page);
  },
  'footer motion: only the clouds, the bird, the butterflies and the pet move; nothing runs off screen; reduced motion is static': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    await toStage(page);
    const n = await landReqs(page);
    h.assert(n >= 18, 'the scene loads when near: ' + n);
    const clouds = await page.evaluate(() => [].map.call(document.querySelectorAll('.lh-land .lh-sc-cloud'), (c) => getComputedStyle(c).animationName + ' ' + getComputedStyle(c).animationPlayState));
    h.assert(clouds.length >= 3 && clouds.every((c) => c === 'lh-sc-drift running'), 'clouds drift: ' + clouds.join());
    /* the pointer near the bird: it moves away; the pet's eyes look at the pointer; the pet walks toward that side */
    const bird = await page.evaluate(() => { const b = document.querySelector('.lh-sc-bird').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await page.mouse.move(bird.x - 120, bird.y + 10); await page.mouse.move(bird.x - 30, bird.y + 5, { steps: 6 });
    await page.waitForTimeout(700);
    const m = await page.evaluate(() => ({ bird: document.querySelector('.lh-sc-bird').style.transform, eye: document.querySelector('[data-lh-pet] .fp-pupil').style.transform }));
    h.assert(/translate3d\((?!0\.0px, 0\.0px)/.test(m.bird), 'the bird shies away from the pointer: ' + m.bird);
    h.assert(/translate\(/.test(m.eye), 'the eyes follow the pointer: ' + JSON.stringify(m));
    await page.waitForTimeout(3600);
    const walked = await page.evaluate(() => parseFloat(document.querySelector('.lh-stage-mid').style.translate) || 0);
    h.assert(walked > 30, 'the pet walked toward the pointer side: ' + walked);
    h.assert.equal((await stillParts(page)).join(' | '), '', 'trees, flowers, hills, the house, bushes and the word stay still');
    /* off screen: the CSS animations pause */
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
    const off = await page.evaluate(() => [document.querySelector('.lh-stage').classList.contains('is-on'), getComputedStyle(document.querySelector('.lh-sc-cloud')).animationPlayState]);
    h.assert(!off[0] && off[1] === 'paused', 'off screen the scene pauses: ' + off.join());
    h.assert.noErrors(page);
    const still = await h.open(browser, base, '/', 'desktop', { reducedMotion: 'reduce' });
    await still.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    await toStage(still); await still.mouse.move(1200, 300); await still.waitForTimeout(800);
    const c = await still.evaluate(() => [].map.call(document.querySelectorAll('.lh-land *'), (el) => getComputedStyle(el).animationName + ' ' + (el.style.transform || '')).filter((x) => !/^none $/.test(x)));
    const pet = await still.evaluate(() => [document.querySelector('.lh-stage-mid').style.translate || '', (document.querySelector('[data-lh-pet] .fp-pupil') || {}).style.transform || '']);
    h.assert(!c.length && !/[1-9]/.test(pet.join('')), 'reduced motion: a static scene: ' + c.slice(0, 3).join(' | ') + ' ' + pet.join());
    const phone = await h.open(browser, base, '/', 'phone');
    await phone.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    await toStage(phone);
    const shown = await phone.evaluate(() => [].filter.call(document.querySelectorAll('.lh-land img'), (i) => getComputedStyle(i).display !== 'none').length);
    h.assert(shown > 0 && shown <= 14, 'phones show fewer pieces: ' + shown);
    h.assert(await h.noOverflow(phone), 'no sideways scroll on a phone');
  },
  'footer pet: jumps up at the pointer when it stands under it; a feather-wand pointer on the stage only; the rAF loop stops when idle': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    await toStage(page);
    const pet = await page.evaluate(() => { const r = document.querySelector('[data-lh-pet]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top }; });
    await page.mouse.move(pet.x + 20, pet.y - 70, { steps: 4 });
    await page.waitForFunction(() => document.querySelector('[data-lh-pet]').classList.contains('is-jump'), null, { timeout: 3000 });
    const j = await page.evaluate(() => ({ anim: getComputedStyle(document.querySelector('[data-lh-pet] svg')).animationName, jy: parseFloat(document.querySelector('[data-lh-pet]').style.getPropertyValue('--jy')) }));
    h.assert(j.anim === 'lh-pjump' && j.jy < -10, 'the pet jumps toward the pointer: ' + JSON.stringify(j));
    const cur = await page.evaluate(() => [getComputedStyle(document.querySelector('.lh-stage')).cursor, getComputedStyle(document.querySelector('.lh-stage-pet')).cursor, getComputedStyle(document.querySelector('.lh-stage-nav')).cursor, getComputedStyle(document.querySelector('.lh-foot-base')).cursor]);
    h.assert(/^url\("data:image\/svg\+xml/.test(cur[0]) && /^url/.test(cur[1]) && cur[2] === 'pointer' && !/url/.test(cur[3]), 'a toy pointer on the stage, the hand on its buttons, nothing elsewhere: ' + cur.map((c) => c.slice(0, 24)).join(' | '));
    await page.waitForTimeout(1500);
    const raf = await page.evaluate(() => new Promise((res) => { let n = 0; const r = window.requestAnimationFrame; window.requestAnimationFrame = function (f) { n++; return r.call(window, f); }; setTimeout(() => { window.requestAnimationFrame = r; res(n); }, 1500); }));
    h.assert(raf <= 2, 'idle: the pointer loop has stopped (' + raf + ' frames requested in 1.5 s)');
    h.assert.noErrors(page);
    const phone = await h.open(browser, base, '/', 'phone');
    await phone.evaluate(() => document.documentElement.setAttribute('data-skin', 'aqua'));
    await toStage(phone);
    h.assert(!/url/.test(await phone.evaluate(() => getComputedStyle(document.querySelector('.lh-stage')).cursor)), 'touch screens keep the normal pointer');
  },
  'footer night: a flapping owl (GIF) in place of the bird and fireflies in place of the butterflies; by day the owl never loads; reduced motion gets the still owl': async ({ browser, base, h }) => {
    const seen = (page) => page.evaluate(() => { const v = (s) => [].filter.call(document.querySelectorAll(s), (e) => getComputedStyle(e).display !== 'none').length;
      return { bird: v('.lh-sc-bird'), fly: v('.lh-sc-fly'), owl: v('.lh-sc-owl'), flies: v('.lh-sc-firefly'), owlLoaded: performance.getEntriesByType('resource').some((e) => /scene\/owl\./.test(e.name)), owlSrc: (document.querySelector('.lh-sc-owl') || {}).src || '',
        glow: (document.querySelector('.lh-sc-firefly') && getComputedStyle(document.querySelector('.lh-sc-firefly')).animationName) || '' }; });
    const day = await h.open(browser, base, '/', 'desktop');
    await day.evaluate(() => { document.documentElement.setAttribute('data-skin', 'aqua'); document.documentElement.setAttribute('data-theme', 'light'); });
    await toStage(day); await day.waitForTimeout(600);
    const d = await seen(day);
    h.assert(d.bird === 1 && d.fly === 2 && !d.owl && !d.flies && !d.owlLoaded, 'day: the bird and the butterflies, no owl loaded: ' + JSON.stringify(d));
    const night = await h.open(browser, base, '/', 'desktop', { colorScheme: 'dark' });
    await night.evaluate(() => { document.documentElement.setAttribute('data-skin', 'aqua'); document.documentElement.setAttribute('data-theme', 'dark'); });
    await toStage(night); await night.waitForTimeout(600);
    const n = await seen(night);
    h.assert(!n.bird && !n.fly && n.owl === 1 && /owl\.gif$/.test(n.owlSrc) && n.flies >= 6 && /lh-sc-glow/.test(n.glow), 'night: the owl (a flapping GIF) and the fireflies: ' + JSON.stringify(n));
    /* the owl still shies from the pointer (a transform on the image) */
    const ob = await night.evaluate(() => { const r = document.querySelector('.lh-sc-owl').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await night.mouse.move(ob.x - 120, ob.y + 10); await night.mouse.move(ob.x - 30, ob.y + 5, { steps: 6 }); await night.waitForTimeout(700);
    const ot = await night.evaluate(() => document.querySelector('.lh-sc-owl').style.transform);
    h.assert(/translate3d\((?!0\.0px, 0\.0px)/.test(ot), 'the owl shies away from the pointer: ' + ot);
    h.assert.noErrors(night);
    const calm = await h.open(browser, base, '/', 'desktop', { colorScheme: 'dark', reducedMotion: 'reduce' });
    await calm.evaluate(() => { document.documentElement.setAttribute('data-skin', 'aqua'); document.documentElement.setAttribute('data-theme', 'dark'); });
    await toStage(calm);
    h.assert(/owl\.webp$/.test(await calm.evaluate(() => document.querySelector('.lh-sc-owl').src)), 'reduced motion: the still owl');
    const phone = await h.open(browser, base, '/', 'phone', { colorScheme: 'dark' });
    await phone.evaluate(() => { document.documentElement.setAttribute('data-skin', 'aqua'); document.documentElement.setAttribute('data-theme', 'dark'); });
    await toStage(phone);
    const p = await seen(phone);
    h.assert(p.owl === 1 && p.flies >= 3 && p.flies < n.flies, 'phones: fewer fireflies: ' + JSON.stringify(p));
  },
  'footer bar: the brand with the privacy pill under it, the links in three columns and two rows, the credits as small print': async ({ browser, base, h }) => {
    for (const vp of ['desktop', 'phone']) for (const theme of ['light', 'dark']) {
      const page = await h.open(browser, base, '/', vp, { colorScheme: theme });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.evaluate(() => document.querySelector('.lh-foot-base').scrollIntoView());
      const r = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const links = [].map.call(document.querySelectorAll('.lh-fb-links a'), (a) => { const b = a.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), h: b.height, wrap: b.height > 46 }; });
        const rows = [...new Set(links.map((l) => l.y))].length, cols = [...new Set(links.map((l) => l.x))].length;
        const id = box('.lh-fb-id'), safe = box('.lh-fb-safe'), cr = box('.lh-credits summary');
        return { rows, cols, wrap: links.some((l) => l.wrap), small: links.every((l) => l.h >= 44), safeUnder: safe.top >= id.bottom - 1 && Math.abs(safe.left - id.left) < 2, creditsLast: cr.top >= safe.bottom - 1, creditsLeft: Math.abs(cr.left + 8 - id.left) < 3 };
      });
      h.assert(r.rows === 2 && r.cols === 3 && !r.wrap && r.small, vp + ' ' + theme + ': links in a 3 by 2 grid, 44px targets, none wraps: ' + JSON.stringify(r));
      h.assert(r.safeUnder && r.creditsLast && r.creditsLeft, vp + ' ' + theme + ': the pill under the brand, the credits under both on the same edge: ' + JSON.stringify(r));
      h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
      h.assert.noErrors(page);
      await page.context().close();
    }
  },
  'footer on phones (Dec 2026): one compact block under the meadow; support as three tiles in a row; language and appearance side by side; credits and Evergrow last; every target 44px': async ({ browser, base, h }) => {
    for (const vp of ['phone', 'small']) for (const theme of ['light', 'dark']) {
      const page = await h.open(browser, base, '/', vp, { colorScheme: theme });
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.evaluate(() => document.querySelector('.lh-foot-base').scrollIntoView());
      await page.waitForSelector('.lh-fb-lang select');
      const r = await page.evaluate(() => {
        const b = (s) => document.querySelector(s).getBoundingClientRect();
        const base = b('.lh-foot-base');
        const tiles = [...document.querySelectorAll('.lh-support-btn')].map((a) => { const x = a.getBoundingClientRect(); const c = a.cloneNode(true); c.querySelectorAll('.lh-sb-x').forEach((s) => s.remove()); return { top: Math.round(x.top), h: x.height, w: x.width, label: c.textContent.replace(/\s+/g, ' ').trim() }; });
        const targets = [...document.querySelectorAll('.lh-foot-base :is(a, button, select, summary)')].filter((e) => e.offsetParent && !e.closest('.hp-credits'))
          .map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 44);
        const lang = b('.lh-fb-lang select'), ap = b('.lh-fb-ap'), cr = b('.lh-credits summary'), eg = b('.lh-fb-eg'), sup = b('.lh-support'), links = b('.lh-fb-links');
        return {
          height: Math.round(base.height), tiles, targets,
          row: tiles.every((t) => t.top === tiles[0].top), labels: tiles.map((t) => t.label).join('|'),
          side: Math.abs(lang.top + lang.height / 2 - (ap.top + ap.height / 2)) < 4 && ap.left > lang.right,
          order: links.bottom <= sup.top && sup.bottom <= Math.min(lang.top, ap.top) && Math.max(lang.bottom, ap.bottom) <= Math.min(cr.top, eg.top),
          last: Math.abs(cr.top + cr.height / 2 - (eg.top + eg.height / 2)) < 4 && eg.right <= innerWidth,
          name: document.querySelectorAll('.lh-support-btn')[2].textContent.replace(/\s+/g, ' ').trim(),
          apName: document.querySelector('.lh-fb-ap').textContent.trim(),
          pad: parseFloat(getComputedStyle(document.querySelector('.lh-foot-base')).paddingBottom)
        };
      });
      const tag = vp + ' ' + theme + ': ';
      h.assert(r.height < 600, tag + 'the block under the meadow is compact (was about 760px): ' + r.height);
      h.assert(r.row && r.tiles.length === 3 && r.labels === 'Buy us a coffee|Star on GitHub|Share an idea', tag + 'support is one row of three short labelled tiles: ' + JSON.stringify(r.tiles));
      h.assert.equal(r.name, 'Share an idea or report a problem', tag + 'the full name stays for screen readers');
      h.assert(r.side && r.apName === 'Appearance', tag + 'language and appearance share a row');
      h.assert(r.order && r.last, tag + 'links, support, settings, then the small print: ' + JSON.stringify(r));
      h.assert(!r.targets.length, tag + 'every control is 44px or taller: ' + JSON.stringify(r.targets));
      h.assert(r.pad >= 16, tag + 'room at the bottom: ' + r.pad);
      h.assert(await h.noOverflow(page), tag + 'no sideways scroll');
      h.assert.noErrors(page);
      await page.context().close();
    }
    /* The footer's Appearance opens the appearance picker. */
    const p = await h.open(browser, base, '/', 'phone');
    await p.evaluate(() => document.querySelector('.lh-foot-base').scrollIntoView());
    await p.click('.lh-fb-ap');
    await p.waitForTimeout(300);
    h.assert(await p.evaluate(() => !!document.querySelector('dialog[open]')), 'Appearance opens its picker');
    const d = await h.open(browser, base, '/', 'desktop');
    h.assert(await d.evaluate(() => getComputedStyle(document.querySelector('.lh-fb-ap')).display === 'none' && getComputedStyle(document.querySelector('.lh-support-more')).display !== 'none'), 'desktop keeps its footer: no second appearance button, the full support line');
  },
  'footer meadow: words read at 4.5:1 or better in Aqua and Lapis, light and dark; the meadow art is drawn': async ({ browser, base, h }) => {
    const bad = [];
    for (const skin of ['aqua', 'lapis']) for (const theme of ['light', 'dark']) {
      const page = await h.open(browser, base, '/', 'desktop', { colorScheme: theme });
      await page.evaluate(([s, t]) => { document.documentElement.setAttribute('data-skin', s); document.documentElement.setAttribute('data-theme', t); }, [skin, theme]);
      await toStage(page);
      const r = await page.evaluate(contrasts);
      h.assert(r.length >= 12, skin + ' ' + theme + ': measured ' + r.length);
      r.filter((x) => x.ratio < 4.5).forEach((x) => bad.push(skin + ' ' + theme + ' ' + x.sel + ' "' + x.text + '" ' + x.ratio));
      const art = await page.evaluate(() => ({ scene: document.querySelector('.lh-stage').classList.contains('has-scene'), shown: getComputedStyle(document.querySelector('.lh-land')).display, imgs: document.querySelectorAll('.lh-land img').length }));
      h.assert(art.scene && art.shown === 'block' && art.imgs > 15, skin + ' ' + theme + ' scene: ' + JSON.stringify(art));
      await page.context().close();
    }
    h.assert(!bad.length, 'low contrast: ' + bad.join('; '));
  },
  'site faces: LE Text and LE Display on the site pages; the studio keeps its interface face': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => ({ body: getComputedStyle(document.body).fontFamily, h2: getComputedStyle(document.querySelector('h1, h2')).fontFamily, loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }));
    h.assert(/^"?LE Text/.test(r.body) && /^"?LE Display/.test(r.h2), JSON.stringify(r));
    h.assert(r.loaded.indexOf('LE Text') >= 0 && r.loaded.indexOf('LE Display') >= 0, 'the faces load: ' + r.loaded.join());
    const st = await h.studioWithSample(browser, base, 'desktop');
    const f = await st.evaluate(() => getComputedStyle(document.body).fontFamily);
    h.assert(!/LE Text|LE Display/.test(f), 'studio face unchanged: ' + f);
    h.assert.noErrors(page);
  },

  'footer stage: the six pets carry the dock names, load one small file each, and keep the animation hooks': async ({ browser, base, h }) => {
    IDS.forEach((id) => {
      const s = fs.statSync(path.join(__dirname, '..', 'assets/js/pets', id + '.js')).size;
      h.assert(s < 8000, id + '.js stays small: ' + s);
    });
    const page = await h.open(browser, base, '/', 'desktop');
    const before = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/pets\//.test(e.name)).length);
    h.assert(before === 0, 'no pet file before the footer comes near');
    await toStage(page);
    for (let i = 0; i < IDS.length; i++) {
      if (i) { await page.click('[data-lh-pet-next]'); await page.waitForFunction((n) => document.querySelector('[data-lh-pet-name]').textContent === n, NAMES[i], { timeout: 8000 }); await page.waitForTimeout(400); }
      const r = await page.evaluate(parts);
      h.assert.equal(r.name, NAMES[i]);
      h.assert(!r.hooks.length && r.eyes === 2 && r.eyeParts && r.happyHidden, IDS[i] + ' hooks: ' + JSON.stringify(r));
      const files = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/pets\//.test(e.name)).map((e) => e.name.replace(/.*\//, '')));
      h.assert.equal(files.join(), IDS.slice(0, i + 1).map((x) => x + '.js').join());
      await shot(page, 'light-' + IDS[i]);
    }
    if (IDS.indexOf('duck') >= 0) h.assert(await page.evaluate(() => !!document.querySelector('[data-lh-pet] .fp-wing-l')), 'the duckling flaps its wings');
    h.assert.noErrors(page);
  },
  'footer stage: hovering shows the happy face in place of the eyes; it blinks and breathes': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await toStage(page);
    const r = await page.evaluate(async () => {
      const box = document.querySelector('[data-lh-pet]'), svg = box.querySelector('svg');
      const breathes = svg.querySelector('.fp-body').getAnimations().length > 0;
      box.dispatchEvent(new PointerEvent('pointerenter'));
      const joy = { happy: getComputedStyle(svg.querySelector('.fp-happy')).display, eye: getComputedStyle(svg.querySelector('.fp-eye')).visibility, mouth: getComputedStyle(svg.querySelector('.fp-mouth')).display };
      box.dispatchEvent(new PointerEvent('pointerleave'));
      return { breathes, joy, eye: getComputedStyle(svg.querySelector('.fp-eye')).visibility };
    });
    h.assert(r.breathes, 'idle breathing runs while on screen');
    h.assert(r.joy.happy !== 'none' && r.joy.eye === 'hidden' && r.joy.mouth === 'none' && r.eye === 'visible', JSON.stringify(r));
    if (SHOTS) { await page.hover('[data-lh-pet]'); await page.waitForTimeout(300); await shot(page, 'happy-cat'); await page.mouse.move(0, 0); }
    await page.waitForFunction(() => document.querySelector('[data-lh-pet]').classList.contains('is-blink'), null, { timeout: 9000 });
    h.assert.noErrors(page);
  },
  'footer stage: reduced motion keeps the pet still': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop', { reducedMotion: 'reduce' });
    await toStage(page);
    const n = await page.evaluate(() => [].slice.call(document.querySelectorAll('[data-lh-pet] svg *')).reduce((a, el) => a + el.getAnimations().length, 0));
    h.assert(n === 0, 'no running animations: ' + n);
    h.assert.noErrors(page);
  },
  'footer stage on a hub page: dark theme and phone width, no sideways scroll': async ({ browser, base, h }) => {
    for (const [vp, theme] of [['desktop', 'dark'], ['phone', 'light'], ['phone', 'dark']]) {
      const page = await h.openTheme(browser, base, '/photo/', vp, theme);
      await toStage(page);
      const r = await page.evaluate(parts);
      h.assert(!r.hooks.length && r.eyes === 2, vp + ' ' + theme + ': ' + JSON.stringify(r));
      h.assert(await h.noOverflow(page), 'no sideways scroll at ' + vp);
      await shot(page, 'photo-' + vp + '-' + theme);
      if (vp === 'phone' && theme === 'dark') for (let i = 1; i < IDS.length; i++) { await page.click('[data-lh-pet-next]'); await page.waitForTimeout(700); await shot(page, 'phone-dark-' + IDS[i]); }
      h.assert.noErrors(page);
      await page.context().close();
    }
  }
};

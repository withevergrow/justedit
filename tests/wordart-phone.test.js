'use strict';
/* Word art on a phone (docs/WORDART.md, docs/STUDIO-LAB.md): the stage always shows a picture (Safari on an iPhone gave it no
   height), the last picture stays while the next style downloads and draws, a busy mark shows quickly, a style or a picture
   that cannot be made says so on the stage with Try again, Add to design reports a failure instead of doing nothing, and the
   added picture ends up selected with the Elements sheet out of its way. Also the words: each style shows its own sample
   until the person types; typed words then stay through every style, look, shuffle, undo and a reopened studio. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cases = {};

async function studio(browser, base, h, url, viewport) {
  const page = await h.open(browser, base, url || '/studio/', viewport || 'phone');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  await h.settle(page);
  return page;
}
const live = (page) => page.evaluate(() => window.LEStudioPanels._wordartlab.live().state());
const drawn = (page, style) => page.waitForFunction((s) => {
  const l = window.LEStudioPanels._wordartlab && window.LEStudioPanels._wordartlab.live();
  const f = document.querySelector('.sxwa-frame.is-on');
  return !!l && !!f && !f.classList.contains('is-busy') && (!s || (l.state().style === s && document.querySelector('.sxwa-note').textContent !== '' && !/^Getting /.test(document.querySelector('.sxwa-note').textContent)));
}, style || null, { timeout: 30000 });
/* what a person sees of the picture: its box on screen and whether the canvas holds ink */
const picture = (page) => page.evaluate(() => {
  const f = document.querySelector('.sxwa-frame'), a = f.querySelector('canvas'), p = f.querySelector('img');
  const on = f.classList.contains('is-on'), b = (on ? a : p).getBoundingClientRect(), stage = document.querySelector('.sx-lab-stage-canvas').getBoundingClientRect();
  let ink = 0;
  if (on && a.width) { const d = a.getContext('2d').getImageData(0, 0, a.width, a.height).data; for (let i = 3; i < d.length; i += 404) if (d[i] > 20) ink++; }
  return { on, w: Math.round(b.width), h: Math.round(b.height), inside: b.top >= stage.top - 1 && b.bottom <= stage.bottom + 1 && b.left >= stage.left - 1 && b.right <= stage.right + 1, ink, poster: !!(p.complete && p.naturalWidth), busy: f.classList.contains('is-busy'), stageH: Math.round(stage.height) };
});
async function styleTile(page, id) {
  await page.evaluate(() => { const t = document.querySelector('.sx-lab-tabs [data-tab="library"]'); if (t && t.getAttribute('aria-selected') !== 'true') t.click(); });
  const i = await page.evaluate((sid) => window.LE.wordart.catalog.findIndex((c) => c.id === sid), id);
  const tile = page.locator('.sxwa-styles .sx-lab-tile').nth(i);
  await tile.scrollIntoViewIfNeeded();
  return tile;
}

/* ---------- Safari's engine (skipped where WebKit is not installed) ---------- */
async function iphone(base, device, url) {
  let pw;
  try { pw = require('playwright'); } catch (e) { return null; }
  /* a profile on disk: a private WebKit window cannot keep a photo in IndexedDB, and adding a picture keeps one */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-wk-'));
  let ctx;
  try { ctx = await pw.webkit.launchPersistentContext(dir, Object.assign({}, pw.devices[device], { serviceWorkers: 'block' })); } catch (e) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e2) { /* temp */ } return null; }
  await ctx.addInitScript(() => { try { localStorage.setItem('le-makers-mode', '{"*":"full"}'); localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* storage blocked */ } });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules, null, { timeout: 60000 });
  page.done = async () => { await ctx.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* temp */ } };
  return page;
}
['iPhone 13', 'iPhone SE'].forEach((device) => {
  cases['Safari engine, ' + device + ': the preview has a real size, survives style changes and a turn of the phone, and Add puts it on the page'] = async ({ base, h }) => {
    const page = await iphone(base, device, '/studio/?tool=word-art-brush');
    if (!page) { console.log('skip: WebKit is not installed for Playwright'); return; }
    try {
      await drawn(page, 'brush');
      let p = await picture(page);
      h.assert(p.on && p.w >= 110 && p.h >= 90 && p.ink > 20 && p.inside, 'the picture shows on the stage: ' + JSON.stringify(p));
      for (const id of ['neon', 'foil', 'water', 'sticker', 'quote']) {
        await (await styleTile(page, id)).tap();
        await drawn(page, id);
        p = await picture(page);
        h.assert(p.on && p.w >= 110 && p.h >= 60 && p.ink > 20 && p.inside, id + ' shows on the stage: ' + JSON.stringify(p));
      }
      /* the sheet lowered: the picture grows into the room */
      const before = p;
      const vp = page.viewportSize();
      await page.setViewportSize({ width: vp.height, height: vp.width });
      await page.waitForTimeout(900);
      p = await picture(page);
      h.assert(p.on && p.w >= 110 && p.h >= 110 && p.inside, 'turned on its side the picture still shows inside the stage: ' + JSON.stringify(p));
      await page.setViewportSize(vp);
      await page.waitForTimeout(900);
      p = await picture(page);
      h.assert(p.on && Math.abs(p.w - before.w) <= 4 && p.inside, 'turned back it has its size again: ' + JSON.stringify([before, p]));
      await page.locator('.sxwa-add').tap();
      await page.waitForFunction(() => document.querySelector('#sx-modal').hidden && window.LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 60000 });
      const sel = await page.evaluate(() => { const l = window.LEStudio.one(); return l && l.type; });
      h.assert.equal(sel, 'image', 'the word art is on the page and selected');
      h.assert(!page.errors.length, 'no script errors: ' + page.errors.join(' | '));
    } finally { await page.done(); }
  };
});

/* ---------- Every engine ---------- */
['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';

  cases[tag + ' the picture is laid out in pixels, fills the stage and follows the sheet'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, '/studio/?tool=word-art-block3d', vp);
    await drawn(page, 'block3d');
    const p = await picture(page);
    h.assert(p.on && p.inside && p.ink > 20, 'the picture shows: ' + JSON.stringify(p));
    h.assert(await page.evaluate(() => { const f = document.querySelector('.sxwa-frame'); return f.classList.contains('is-sized') && /px$/.test(f.style.width); }), 'the frame has a width in pixels (no percentage height to resolve)');
    h.assert(p.h >= (p.stageH - 98) * 0.9 || p.w >= (vp === 'phone' ? 390 : 360) - 30, 'it takes the room the stage has: ' + JSON.stringify(p));
    await page.evaluate(() => window.LEStudioPanels._wordartlab.live() && document.querySelector('.sx-lab').getAttribute('data-sheet'));
    /* the sheet at peek: more stage, a bigger picture, at once */
    const grip = await page.locator('.sx-lab-grip').boundingBox();
    await h.touchDrag(page, { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }, { x: grip.x + grip.width / 2, y: grip.y + 220 }, 10);
    await page.waitForFunction(() => document.querySelector('.sx-lab').getAttribute('data-sheet') === 'peek', null, { timeout: 5000 });
    await page.waitForTimeout(700);
    const q = await picture(page);
    h.assert(q.inside && (q.h > p.h + 20 || q.w >= (vp === 'phone' ? 390 : 360) - 30), 'the picture grew with the stage: ' + JSON.stringify([p, q]));
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['a new style keeps the last picture on the stage, with a busy mark, until its own is drawn'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-brush');
  await drawn(page, 'brush');
  /* the neon style's script and its poster arrive late, as on a slow phone connection */
  await page.route(/assets\/js\/wordart\/neon\.js/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); route.continue(); });
  await page.route(/assets\/photos\/wordart\/neon\.webp/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); route.continue(); });
  await (await styleTile(page, 'neon')).tap();
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(i === 0 ? 60 : 180); seen.push(await picture(page)); }
  h.assert(seen.every((p) => p.on && p.w > 100 && p.h > 60 && p.ink > 20), 'a picture is on the stage the whole time: ' + JSON.stringify(seen));
  h.assert(seen[2].busy, 'the busy mark shows while the style is on its way: ' + JSON.stringify(seen[2]));
  await drawn(page, 'neon');
  h.assert(!(await picture(page)).busy, 'the busy mark goes when the picture is drawn');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['quick taps through twenty styles end on the last one tapped, drawn'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-brush');
  await drawn(page, 'brush');
  const order = ['water', 'cutout', 'quote', 'shapefit', 'neon', 'block3d', 'foil', 'sticker', 'brush', 'water', 'quote', 'sticker', 'cutout', 'foil', 'shapefit', 'block3d', 'neon', 'brush', 'water', 'foil'];
  await page.evaluate(() => document.querySelector('.sx-lab-tabs [data-tab="library"]').click());
  for (const id of order) {
    const i = await page.evaluate((sid) => window.LE.wordart.catalog.findIndex((c) => c.id === sid), id);
    await page.locator('.sxwa-styles .sx-lab-tile').nth(i).tap();
    await page.waitForTimeout(40);
    const p = await picture(page);
    h.assert(p.on && p.w > 60 && p.h > 40, 'never an empty stage (' + id + '): ' + JSON.stringify(p));
  }
  await drawn(page, 'foil');
  const s = await live(page);
  h.assert.equal(s.style, 'foil', 'the last style tapped is the one showing');
  h.assert.equal(s.spec.text, 'Happy\nBirthday', 'with its own words');
  h.assert((await picture(page)).ink > 20, 'and it is drawn');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['a style that does not download says so on the stage, and Try again draws it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/?tool=word-art-brush');
  await drawn(page, 'brush');
  let block = true;
  await page.route(/assets\/js\/wordart\/sticker\.js/, (route) => { if (block) route.abort(); else route.continue(); });
  await (await styleTile(page, 'sticker')).tap();
  await page.waitForSelector('.sxwa-oops:not([hidden])', { timeout: 15000 });
  const box = await page.locator('.sxwa-oops').boundingBox();
  h.assert(box && box.y >= 0 && box.y + box.height < 844, 'the message is on screen');
  const words = await page.textContent('.sxwa-oops p');
  h.assert(/try again/i.test(words) && !/—/.test(words), 'plain words: ' + words);
  h.assert((await picture(page)).on, 'the last picture is still there under it');
  block = false;
  await page.locator('.sxwa-oops button').tap();
  await drawn(page, 'sticker');
  h.assert(await page.isHidden('.sxwa-oops'), 'the message goes once it is drawn');
  h.assert.noErrors(page, [/Failed to load resource/, /ERR_FAILED/]);
  await page.context().close();
};

cases['Add to design: one tap, "Adding" on the button, the picture selected in view; a failure says so with Try again'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await h.settle(page);
  /* opened from Elements, as on a phone: the sheet must not hide the new picture */
  await h.openPanel(page, 'elements', { tab: 'wordart' });
  await page.waitForSelector('.sxwa-tile');
  await page.locator('.sxwa-tile').nth(7).tap();
  await drawn(page);
  /* the device cannot keep the picture: nothing is added, and the person is told */
  await page.evaluate(() => { const P = window.LE.project; P._put = P.putAsset; P.putAsset = () => Promise.reject(null); });
  await page.locator('.sxwa-add').tap();
  await page.waitForSelector('.sxwa-oops:not([hidden])', { timeout: 30000 });
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-modal').hidden), false, 'the studio stays open');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene.layers().length), 1, 'nothing was added');
  h.assert.equal(await page.evaluate(() => document.querySelector('.sxwa-add').disabled), false, 'Add to design can be tapped again');
  await page.evaluate(() => { const P = window.LE.project; P.putAsset = P._put; });
  await page.locator('.sxwa-oops button').tap();
  await page.waitForFunction(() => { const b = document.querySelector('.sxwa-add'); return !b || /Adding/.test(b.textContent); }, null, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden && window.LEStudio.scene.layers().length === 2, null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const c = window.LEStudio, l = c.one(), kept = JSON.parse(localStorage.getItem('le-wordart-layers') || '{}');
    return { type: l && l.type, kept: !!(l && kept[l.id]), panel: c.S.panel };
  });
  h.assert.equal(r.type, 'image', 'the word art is selected');
  h.assert(r.kept, 'its settings are kept for Edit word art');
  h.assert.equal(r.panel, null, 'the Elements sheet is out of the way');
  h.assert.noErrors(page);
  await page.context().close();
};

/* ---------- The words ---------- */
['phone', 'desktop'].forEach((vp) => {
  cases[vp + ': each style shows its own sample words until the person types; typed words then stay everywhere'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, h, '/studio/?tool=word-art-brush', vp);
    await drawn(page, 'brush');
    const samples = await page.evaluate(async () => { const W = window.LE.wordart, o = {}; for (const c of W.catalog) o[c.id] = (await W.load(c.id)).defaults.text; return o; });
    const go = async (id) => { await page.evaluate((sid) => window.LEStudioPanels._wordartlab.live().setStyle(sid), id); await drawn(page, id); };
    const box = () => page.evaluate(() => document.querySelector('.sxwa-words').value);
    h.assert.equal((await live(page)).typed, null, 'nothing typed on open');
    for (const id of ['neon', 'foil', 'sticker', 'brush', 'water']) {
      if (vp === 'phone') { await (await styleTile(page, id)).tap(); await drawn(page, id); } else await go(id);
      const s = await live(page);
      h.assert.equal(s.spec.text, samples[id], id + ' draws its own sample');
      h.assert.equal(await box(), samples[id], id + ': the words box shows it too');
      h.assert.equal(s.typed, null, 'a sample is not "typed"');
    }
    /* focus, a script's input event and an IME that opens and closes leave an untouched sample untouched */
    await page.evaluate(() => { const t = document.querySelector('.sxwa-words'); t.focus(); t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new CompositionEvent('compositionstart')); t.dispatchEvent(new CompositionEvent('compositionend')); t.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(300);
    await go('quote');
    h.assert.equal((await live(page)).spec.text, samples.quote, 'still the sample after focus and empty input events');
    /* a look and a shuffle keep to the style's sample too */
    await page.evaluate(() => { document.querySelectorAll('.sxwa-looks .sx-lab-tile')[2].click(); });
    await page.waitForTimeout(300);
    h.assert.equal((await live(page)).spec.text, samples.quote, 'a look shows the sample');
    /* now the person types */
    await page.evaluate(() => { const t = document.querySelector('.sx-lab-tabs [data-tab="settings"]'); if (t) t.click(); });
    await page.locator('.sxwa-words').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Diwali Sale');
    await page.waitForFunction(() => window.LEStudioPanels._wordartlab.live().state().spec.text === 'Diwali Sale');
    h.assert.equal((await live(page)).typed, 'Diwali Sale', 'typing marks the words as the person\'s');
    for (const id of ['neon', 'block3d', 'foil']) {
      await go(id);
      h.assert.equal((await live(page)).spec.text, 'Diwali Sale', id + ' keeps the typed words');
      h.assert.equal(await box(), 'Diwali Sale', id + ': and the box shows them');
    }
    await page.evaluate(() => { document.querySelectorAll('.sxwa-looks .sx-lab-tile')[3].click(); });
    await page.waitForTimeout(300);
    h.assert.equal((await live(page)).spec.text, 'Diwali Sale', 'a look keeps them');
    await page.evaluate(() => { [...document.querySelectorAll('.sx-lab-stagebar button')].filter((b) => /Shuffle/.test(b.textContent))[0].click(); });
    await page.waitForTimeout(500);
    h.assert.equal((await live(page)).spec.text, 'Diwali Sale', 'Shuffle keeps them');
    await page.evaluate(() => window.LEStudioPanels._wordartlab.live().undo());
    await page.waitForTimeout(300);
    h.assert.equal((await live(page)).spec.text, 'Diwali Sale', 'Undo keeps them');
    /* closed and opened again in the same visit */
    await page.evaluate(() => window.LEStudio.closeModal());
    await page.waitForFunction(() => document.querySelector('#sx-modal').hidden);
    await page.evaluate(() => { window.LEStudio.cmd('wordArt:sticker'); });
    await drawn(page, 'sticker');
    h.assert.equal((await live(page)).spec.text, 'Diwali Sale', 'a reopened studio starts from the typed words');
    /* cleared: not typed again. The box is not refilled while the person is in it; the next style brings its sample */
    await page.evaluate(() => { const t = document.querySelector('.sx-lab-tabs [data-tab="settings"]'); if (t) t.click(); });
    await page.locator('.sxwa-words').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => window.LEStudioPanels._wordartlab.live().state().spec.text === '');
    await page.waitForTimeout(400);
    h.assert.equal(await box(), '', 'the empty box stays empty while the person is in it');
    h.assert.equal((await live(page)).typed, null, 'an empty box is "not typed"');
    await go('neon');
    h.assert.equal((await live(page)).spec.text, samples.neon, 'the next style shows its own sample again');
    h.assert.equal(await box(), samples.neon, 'in the box too');
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['words from a text layer, or a word art picture already on the page, count as typed'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, '/studio/', 'desktop');
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1080, 'Test'));
  await page.evaluate(() => { window.LEStudio.addText({ text: 'Summer fair' }); });
  await page.evaluate(() => { window.LEStudio.cmd('wordArt:neon'); });
  await drawn(page, 'neon');
  h.assert.equal((await live(page)).typed, 'Summer fair', 'the text layer\'s words are the person\'s');
  await page.evaluate(() => window.LEStudioPanels._wordartlab.live().setStyle('foil'));
  await drawn(page, 'foil');
  h.assert.equal((await live(page)).spec.text, 'Summer fair', 'and they stay through a style change');
  await page.evaluate(() => window.LEStudioPanels._wordartlab.live().add());
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden && window.LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 30000 });
  /* other words typed since: Edit word art on the picture still brings the picture's own words, as the person's */
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.cmd('wordArt:neon'); });
  await drawn(page, 'neon');
  await page.locator('.sxwa-words').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Other words');
  await page.waitForFunction(() => window.LEStudioPanels._wordartlab.live().state().typed === 'Other words');
  await page.evaluate(() => window.LEStudio.closeModal());
  await page.waitForFunction(() => document.querySelector('#sx-modal').hidden);
  await page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers().filter((l) => l.type === 'image')[0].id]); c.cmd('wordArt:edit'); });
  await drawn(page, 'foil');
  h.assert.equal((await live(page)).typed, 'Summer fair', 'Edit word art: the picture\'s words are typed words');
  await page.evaluate(() => window.LEStudioPanels._wordartlab.live().setStyle('sticker'));
  await drawn(page, 'sticker');
  h.assert.equal((await live(page)).spec.text, 'Summer fair', 'and they stay');
  h.assert.noErrors(page);
  await page.context().close();
};

/* Owner, 11 Dec 2026: every drawer on a phone opens to the full screen, with a top that slides away as the list scrolls.
   The makers' drawer (word art, mockups, patterns) rises over the dialog's title row; Add stays under it. The shape studio's
   Add is in the footer too on a phone (it was in the title row, which the drawer now covers). */
cases['the maker drawer pulls up to the full screen, its top rows slide away on the way down and return on the way up'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  const geo = () => page.evaluate(() => { const root = document.querySelector('.sx-lab'), s = root.querySelector('.sx-lab-sheet').getBoundingClientRect(), g = root.querySelector('.sx-lab-grip').getBoundingClientRect(), t = root.querySelector('.sx-lab-tabs').getBoundingClientRect(), f = document.querySelector('.sx-modal-foot').getBoundingClientRect(); const add = [...document.querySelectorAll('.sx-modal-card button')].filter((b) => b.offsetParent && /^Add to (design|page)/.test(b.textContent.trim()))[0]; const ar = add ? add.getBoundingClientRect() : null; const hit = ar ? document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2) : null; return { at: root.getAttribute('data-sheet'), top: Math.round(s.top), bottom: Math.round(s.bottom), foot: Math.round(f.top), grip: Math.round(g.top), tabs: Math.round(t.top), away: root.classList.contains('is-top-away'), addReach: !!(hit && add.contains(hit)), vh: innerHeight }; });
  for (const cmd of ['wordArt:brush', 'mockupLab', 'shapeLab']) {
    await page.evaluate((c) => window.LEStudio.cmd(c), cmd);
    await page.waitForSelector('.sx-lab-sheet', { timeout: 30000 });
    await page.waitForTimeout(1500);
    const g = await page.locator('.sx-lab-grip').boundingBox();
    await h.touchDrag(page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, { x: g.x + g.width / 2, y: 24 }, 12);
    await page.waitForTimeout(800);
    let a = await geo();
    h.assert.equal(a.at, 'full', cmd + ': the grip pulls it to full');
    h.assert(a.top <= 16, cmd + ': full is the whole screen: ' + JSON.stringify(a));
    h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('.sx-modal-card button')].filter((b) => b.offsetParent && /^Add to (design|page)/.test(b.textContent.trim())).length), 1, cmd + ': one Add, in the footer');
    h.assert(a.addReach, cmd + ': Add can still be pressed at full');
    h.assert(a.grip <= a.tabs && Math.abs(a.bottom - a.foot) <= 1, cmd + ': the grip is the top edge and the sheet ends at the footer: ' + JSON.stringify(a));
    await h.touchDrag(page, { x: 195, y: a.vh - 240 }, { x: 195, y: a.vh - 560 }, 14);
    await page.waitForTimeout(600);
    a = await geo();
    h.assert(a.away && a.at === 'full', cmd + ': scrolled down, the top rows are away: ' + JSON.stringify(a));
    await h.touchDrag(page, { x: 195, y: a.vh - 440 }, { x: 195, y: a.vh - 370 }, 8);
    await page.waitForTimeout(600);
    a = await geo();
    h.assert(!a.away, cmd + ': a little way up, they are back');
    await page.evaluate(() => { const b = document.querySelector('.sx-modal-card [aria-label="Close"], .sx-modal-card .sx-modal-close'); if (b) b.click(); });
    await page.waitForTimeout(500);
    if (await page.evaluate(() => !document.getElementById('sx-modal').hidden)) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
    h.assert(await page.evaluate(() => document.getElementById('sx-modal').hidden), cmd + ': the dialog closes');
  }
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;

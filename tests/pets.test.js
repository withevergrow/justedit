'use strict';
/* Pet companion (le-studio-pets.js): opt-in only (photo setup's Done step, Settings › Pet companion); nothing of it loads
   before. One pet in the header's empty strip: tips, Ask (keywords; smarter answers with le-pet-brain.js), design check,
   petting tricks, feeding, a nap after 10 s without input, a rim when the fur is close to the bar's colour. */
const fs = require('fs');
const path = require('path');
const MODEL = path.join(__dirname, '..', 'assets/models/embed/minilm-l6-q8.onnx');

async function adopted(browser, base, h, vp, id) {
  const page = await h.studioWithSample(browser, base, vp);
  await page.evaluate((i) => { localStorage.setItem('le-pet2', JSON.stringify({ pet: i })); }, id || 'cat');
  await page.reload();
  await page.waitForFunction(() => window.LEStudioPets && document.querySelector('.pt-pet:not([hidden])'), null, { timeout: 15000 });
  await page.waitForTimeout(400);
  return page;
}
const petLoaded = (page) => page.evaluate(() => ({ js: !!window.LEStudioPets, reqs: performance.getEntriesByType('resource').filter((e) => /pet/.test(e.name)).map((e) => e.name) }));

module.exports = {
  'no pet: none of its code or data is requested': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    await page.waitForTimeout(1500);
    const r = await petLoaded(page);
    h.assert(!r.js && !r.reqs.length, 'nothing pet-related loaded: ' + r.reqs.join());
    h.assert.noErrors(page);
  },
  'the paw in the header gap adds a pet; it hides while a pet lives here and comes back after Send home': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    const r = await page.evaluate(() => {
      const p = document.querySelector('#sx-head .sx-pet-paw'); if (!p) return null;
      const a = p.getBoundingClientRect(), u = document.querySelector('#sx-head [data-cmd="undo"]').getBoundingClientRect(), t = document.querySelector('#sx-head .sx-title').getBoundingClientRect();
      return { ok: a.left >= t.right && a.right <= u.left && a.width >= 24, loaded: !!window.LEStudioPets };
    });
    h.assert(r && r.ok && !r.loaded, 'paw between the title and Undo, pet code not loaded: ' + JSON.stringify(r));
    await page.click('#sx-head .sx-pet-paw');
    await page.waitForSelector('.pt-picker:not([hidden])', { timeout: 15000 });
    await page.click('.pt-pick[data-pet="cat"]');
    await page.waitForFunction(() => !document.querySelector('#sx-head .sx-pet-paw'), null, { timeout: 3000 });
    await page.evaluate(() => window.LEStudioPets.release());
    await page.waitForSelector('#sx-head .sx-pet-paw', { timeout: 3000 });
    h.assert.noErrors(page);
  },
  'Settings › Pet companion: on opens the picker, one pet lives in the header gap; off sends it home': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    await h.openPanel(page, 'settings');
    await page.waitForSelector('.sx-pet-set');
    await page.locator('.sx-pet-set .sx-toggle').first().click();
    await page.waitForSelector('.pt-picker:not([hidden])', { timeout: 15000 });
    h.assert.equal(await page.$$eval('.pt-pick', (b) => b.length), 5);
    await page.click('.pt-pick[data-pet="fox"]');
    await page.waitForSelector('.pt-whisper:not([hidden])');
    h.assert(await page.$eval('.pt-bubble', (b) => b.hidden), 'the hello is a one-line whisper, not the big box');
    h.assert.equal(await page.$$eval('.pt-pet:not([hidden])', (b) => b.length), 1);
    await page.waitForTimeout(1500);   /* the walk-in */
    const ok = await page.evaluate(() => {
      const p = document.querySelector('.pt-pet').getBoundingClientRect(), hd = document.getElementById('sx-head').getBoundingClientRect();
      const t = document.querySelector('#sx-head .sx-title').getBoundingClientRect(), u = document.querySelector('#sx-head [data-cmd="undo"]').getBoundingClientRect();
      return p.top >= hd.top - 1 && p.bottom <= hd.bottom + 1 && p.left >= t.right && p.right <= u.left;
    });
    h.assert(ok, 'pet sits between the title and Undo');
    await page.click('.pt-pet');
    await page.waitForSelector('.pt-bubble:not([hidden])');
    await page.focus('.pt-pet');
    await page.keyboard.press('Escape');
    h.assert(await page.$eval('.pt-bubble', (b) => b.hidden), 'Esc closes the bubble');
    await page.reload();
    await page.waitForFunction(() => window.LEStudioPets && document.querySelector('.pt-pet:not([hidden])'), null, { timeout: 15000 });
    h.assert.equal(await page.getAttribute('.pt-pet', 'data-pet'), 'fox', 'remembered');
    await h.openPanel(page, 'settings');
    await page.waitForSelector('.sx-pet-set');
    await page.locator('.sx-pet-set .sx-toggle').first().click();
    await page.waitForFunction(() => window.LEStudioPets.state().pet === null, null, { timeout: 5000 });
    h.assert(await page.$eval('.pt-pet', (b) => b.hidden), 'pet gone');
    h.assert.noErrors(page);
  },
  'photo setup Done step offers the pet (optional, off); ticking it opens the picker': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    await page.route(/^https:\/\/(api\.openverse\.org|pixabay\.com|api\.pexels\.com|api\.unsplash\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"results":[]}' }));
    await page.evaluate(() => { localStorage.removeItem('le-photo-setup'); localStorage.removeItem('le-online-libs'); });
    await h.openPanel(page, 'photos');
    /* The setup never opens by itself (Photos shows one offer inside the panel instead); it opens when asked for. */
    await page.waitForFunction(() => window.LEStudioStock && window.LEStudioStock.setup, null, { timeout: 15000 });
    await page.evaluate(() => window.LEStudioStock.setup(window.LEStudio, { step: 'welcome' }));
    await page.waitForSelector('.pls-ov.is-on[data-view="welcome"]', { timeout: 15000 });
    await page.click('.pls-ov .pls-continue');
    await page.waitForSelector('.pls-ov[data-view="libraries"]');
    await page.click('.pls-ov .pls-next');
    await page.waitForSelector('.pls-ov[data-view="done"] .pls-pet');
    h.assert(!(await page.isChecked('.pls-ov .pls-pet input')), 'off by default');
    h.assert(!(await petLoaded(page)).js, 'not loaded while only offered');
    await page.click('.pls-ov .pls-pet');
    await page.click('.pls-ov .pls-start');
    await page.waitForSelector('.pt-picker:not([hidden])', { timeout: 15000 });
    h.assert.noErrors(page);
  },
  'photo tip offers Remove background and the button opens it': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop');
    const id = await page.evaluate(() => { const l = window.LEStudio.scene.layers().find((x) => x.type === 'image'); return l && l.id; });
    await page.evaluate((i) => { window.LEStudio.scene.select([i]); window.LEStudioPets.suggest(); }, id);
    await page.waitForFunction(() => document.querySelector('.pt-bubble:not([hidden])') && document.querySelector('.pt-bubble').textContent.includes('Remove background'), null, { timeout: 10000 });
    await page.click('.pt-act:has-text("Remove background")');
    await page.waitForFunction(() => window.LEStudio.S.panel === 'cutout', null, { timeout: 15000 });
  },
  'ask: intents and help answers (keywords)': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'bunny');
    await page.click('.pt-pet');
    await page.waitForSelector('.pt-ask input');
    const ask = async (q) => {
      await page.fill('.pt-ask input', q);
      await page.press('.pt-ask input', 'Enter');
      await page.waitForTimeout(700);
      return page.evaluate(() => ({ say: document.querySelector('.pt-say').textContent, acts: [...document.querySelectorAll('.pt-act')].map((b) => b.textContent) }));
    };
    let r = await ask('how do I remove the background');
    h.assert(r.acts.includes('Remove background'), 'remove background intent: ' + JSON.stringify(r));
    r = await ask('blur the background');
    h.assert(/^Blur background/.test(r.say), 'help entry wins when its title covers the question: ' + r.say);
    r = await ask('make my text easier to read');
    h.assert(r.acts.includes('Highlight'), 'readability → Highlight: ' + JSON.stringify(r));
    r = await ask('qwxz zzvb');
    h.assert(/do not know/.test(r.say) && r.acts.includes('Smarter answers'), 'honest, and offers smarter answers');
    h.assert(!(await petLoaded(page)).reqs.some((u) => /pet-brain/.test(u)), 'the brain is not loaded until switched on');
    h.assert.noErrors(page);
  },
  'smarter answers: understands paraphrases (local model copy; skipped without it)': async ({ browser, base, h }) => {
    if (!fs.existsSync(MODEL)) { console.log('       skipped: run node scripts/build-pet-brain.js once to fetch the model'); return; }
    const page = await adopted(browser, base, h, 'desktop');
    await page.route(/huggingface\.co\/Xenova\/all-MiniLM-L6-v2/, (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MODEL) }));
    await page.evaluate(() => window.LEStudioPets.brain(true));
    h.assert.equal(await page.evaluate(() => window.LEStudioPets.state().brainState), 'ready');
    const ask = async (q) => { await page.evaluate((x) => window.LEStudioPets.ask(x), q); await page.waitForTimeout(900); return page.evaluate(() => [...document.querySelectorAll('.pt-act')].map((b) => b.textContent)); };
    h.assert((await ask('get rid of what is behind me')).includes('Remove background'), 'paraphrase → Remove background');
    h.assert((await ask('my words are hard to see')).includes('Highlight'), 'paraphrase → Highlight');
    h.assert((await ask('make it look old fashioned')).includes('Filters'), 'paraphrase → Filters');
    h.assert.noErrors(page);
  },
  'design check finds hard-to-read text': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'panda');
    await h.addLayers(page, [{ type: 'text', text: 'Faint', x: 300, y: 120, w: 600, h: 140, size: 90, color: '#9FB5C8' }]);
    await page.waitForTimeout(500);
    const kinds = await page.evaluate(() => window.LEStudioPets.check().then((l) => l.map((w) => w.kind)));
    h.assert(kinds.includes('low-contrast'), 'low contrast found: ' + kinds);
    h.assert((await page.textContent('.pt-say')).includes('hard to read'), 'pet says so');
    h.assert(await page.$eval('.pt-pet', (b) => b.classList.contains('is-worry')), 'pet looks worried');
  },
  'stroking makes it happy, then it does its trick': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'puppy');
    const b = await page.$eval('.pt-pet', (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(b.x, b.y);
    h.assert(await page.$eval('.pt-pet', (n) => n.classList.contains('is-happy')), 'happy on hover');
    let saw = false;
    for (let i = 0; i < 8 && !saw; i++) {
      await page.mouse.move(b.x - 12, b.y, { steps: 3 });
      await page.mouse.move(b.x + 12, b.y, { steps: 3 });
      saw = await page.$eval('.pt-pet', (n) => n.classList.contains('is-trick-roll'));
    }
    h.assert(saw, 'the puppy rolls over after a few strokes');
    await page.focus('.pt-pet');
    await page.keyboard.press('p');
    h.assert(await page.$eval('.pt-pet', (n) => n.classList.contains('is-happy')), 'P pets it from the keyboard');
  },
  'feeding: food drops, the pet eats it in bites, then it is full': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'cat');
    await page.evaluate(() => window.LEStudioPets.feed());
    await page.waitForSelector('.pt-food');
    await page.waitForFunction(() => document.querySelector('.pt-pet.is-eat'), null, { timeout: 6000 });
    await page.waitForFunction(() => !document.querySelector('.pt-food') && !window.LEStudioPets.state().eating, null, { timeout: 8000 });
    await page.evaluate(() => window.LEStudioPets.feed());
    await page.waitForTimeout(300);
    h.assert(!(await page.$('.pt-food')) && /full/.test(await page.evaluate(() => window.LEStudioPets.state().cloud)), 'full for a while (a thought cloud)');
    h.assert.noErrors(page);
  },
  'naps after 10 seconds without input, wakes on the pointer': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'cat');
    await page.evaluate(() => { const b = document.querySelector('.pt-bubble'); if (b) b.hidden = true; });
    await page.waitForFunction(() => window.LEStudioPets.state().asleep, null, { timeout: 13000 });
    h.assert(!(await page.$eval('.pt-home', (n) => n.classList.contains('is-live'))), 'idle animations stop while asleep');
    await page.mouse.move(200, 300);
    await page.mouse.move(260, 320);
    await page.waitForFunction(() => !window.LEStudioPets.state().asleep, null, { timeout: 2000 });
  },
  'a white pet on a white bar gets a dark rim': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'bunny');
    const r = await page.evaluate(() => { const n = document.querySelector('.pt-home'); return { low: n.classList.contains('is-lowc'), rim: getComputedStyle(n).getPropertyValue('--pt-rim'), bar: getComputedStyle(document.getElementById('sx-head')).backgroundColor }; });
    h.assert(r.low && /rgba\(43, 34, 48/.test(r.rim), 'rim: ' + JSON.stringify(r));
  },
  'speaking up by itself is a one-line whisper beside the pet; its text opens the big box': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'cat');
    const id = await page.evaluate(() => window.LEStudio.scene.layers().find((x) => x.type === 'image').id);
    await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
    await page.waitForSelector('.pt-whisper:not([hidden])', { timeout: 5000 });
    const r = await page.evaluate(() => {
      const w = document.querySelector('.pt-whisper').getBoundingClientRect(), hd = document.getElementById('sx-head').getBoundingClientRect();
      return { h: w.height, inHead: w.top >= hd.top && w.bottom <= hd.bottom, big: !document.querySelector('.pt-bubble').hidden, chips: document.querySelectorAll('.pt-whisper .pt-w-act').length };
    });
    h.assert(r.h <= 32 && r.inHead && !r.big && r.chips === 1, 'one line, inside the header, one chip, no big box: ' + JSON.stringify(r));
    await page.click('.pt-w-t');
    await page.waitForSelector('.pt-bubble:not([hidden]) .pt-ask');
    h.assert(await page.$eval('.pt-whisper', (w) => w.hidden), 'the whisper gives way to the big box');
    h.assert.noErrors(page);
  },
  'undo: a thought cloud (pondering or shy), never a box': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'cat');
    await h.addLayers(page, [{ type: 'text', text: 'Undo me', x: 100, y: 100, w: 500, h: 120, size: 60, color: '#17131F' }]);
    await page.waitForTimeout(300);
    await page.evaluate(() => { document.querySelector('.pt-whisper').hidden = true; document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => window.LEStudioPets.state().cloud, null, { timeout: 3000 });
    const r = await page.evaluate(() => ({ pose: ['is-shy', 'is-ponder'].filter((k) => document.querySelector('.pt-pet').classList.contains(k)), big: !document.querySelector('.pt-bubble').hidden, wh: !document.querySelector('.pt-whisper').hidden }));
    h.assert(r.pose.length === 1 && !r.big && !r.wh, 'cloud with a shy or pondering pose only: ' + JSON.stringify(r));
  },
  'touch: one tap is a whisper, a double tap opens the big box': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'phone', 'bunny');
    await page.evaluate(() => { const w = document.querySelector('.pt-whisper'); if (w) w.hidden = true; });
    await page.tap('.pt-pet');
    await page.waitForSelector('.pt-whisper:not([hidden])');
    h.assert(await page.$eval('.pt-bubble', (b) => b.hidden), 'one tap: no big box');
    h.assert(/Double-tap/.test(await page.textContent('.pt-whisper')), 'the first tap says how to get more');
    await page.waitForTimeout(450);
    await page.tap('.pt-pet');
    await page.waitForTimeout(120);
    await page.tap('.pt-pet');
    await page.waitForSelector('.pt-bubble:not([hidden])', { timeout: 3000 });
    h.assert(await h.noOverflow(page), 'no sideways scroll');
  },
  'fun: ball play, rename, friendship, seasonal hat': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'desktop', 'puppy');
    await page.evaluate(() => window.LEStudioPets.play());
    await page.waitForSelector('.pt-ball');
    const x0 = await page.$eval('.pt-ball', (b) => b.style.left);
    await page.waitForFunction((a) => document.querySelector('.pt-ball') && document.querySelector('.pt-ball').style.left !== a, x0, { timeout: 6000 });
    await page.waitForFunction(() => window.LEStudioPets.state().love >= 1, null, { timeout: 12000 });
    await page.click('.pt-pet');
    await page.click('.pt-name');
    await page.fill('.pt-rename', 'Pickle');
    await page.press('.pt-rename', 'Enter');
    h.assert.equal(await page.evaluate(() => window.LEStudioPets.state().name), 'Pickle');
    h.assert(/Pickle/.test(await page.getAttribute('.pt-pet', 'aria-label')), 'the new name is used');
    await page.addInitScript(() => { window.LE_PET_DATE = '2026-12-20T12:00:00'; });
    await page.reload();
    await page.waitForFunction(() => window.LEStudioPets && document.querySelector('.pt-pet:not([hidden])'), null, { timeout: 15000 });
    h.assert.equal(await page.evaluate(() => window.LEStudioPets.state().hat), 'santa');
    h.assert(await page.$('.pt-pet .pt-hat'), 'wears the hat');
    h.assert.equal(await page.evaluate(() => window.LEStudioPets.state().name), 'Pickle', 'name remembered');
    h.assert.noErrors(page);
  },
  'phone width fits': async ({ browser, base, h }) => {
    const page = await adopted(browser, base, h, 'phone');
    const r = await page.evaluate(() => {
      const vis = (s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null) return null; return e.getBoundingClientRect().toJSON(); };
      return { pet: vis('.pt-pet'), bubble: vis('.pt-bubble'), w: innerWidth };
    });
    if (r.pet) h.assert(r.pet.left >= 0 && r.pet.right <= r.w, 'pet inside the screen');
    if (r.bubble) h.assert(r.bubble.left >= 0 && r.bubble.right <= r.w, 'bubble inside the screen');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  }
};

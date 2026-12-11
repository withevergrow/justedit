/* Everyday-user fixes: plain-word search, home starts, one gallery, ZIP downloads, readable new text, undo of text,
   the checkerboard behind a cut-out. */
'use strict';
const fs = require('fs');

async function darkPhoto(page) {
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S);
  await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 600;
    const x = cv.getContext('2d'); x.fillStyle = '#14202c'; x.fillRect(0, 0, 900, 600); x.fillStyle = '#fff'; x.fillRect(0, 420, 900, 180);
    const b = await new Promise((r) => cv.toBlob(r));
    await LEStudio.addFiles([new File([b], 'dark.png', { type: 'image/png' })]);
  });
  await page.waitForFunction(() => LEStudio.scene.layers().length > 0);
  await page.waitForTimeout(1200);
}
const texts = (page) => page.evaluate(() => LEStudio.scene.layers().filter((l) => l.type === 'text').map((l) => ({ text: l.text, color: l.color, auto: !!l.autoColor })));

module.exports = {
  'Search in everyday words: hiding ID numbers, photos of a thing, a bigger picture': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    await page.keyboard.press('/');
    const input = page.locator('dialog[open] input').first();
    await input.waitFor();
    const top = async (q) => { await input.fill(q); await page.waitForTimeout(700); return page.evaluate(() => [...document.querySelectorAll('dialog[open] .sx-body a, dialog[open] .sx-try a')].filter((a) => a.offsetParent).slice(0, 3).map((a) => (a.querySelector('b') || a).textContent.trim() + ' > ' + a.getAttribute('href'))); };
    for (const q of ['aadhaar', 'aadhar', 'pan number', 'hide number in pdf', 'blackout text pdf', 'censor']) {
      const t = await top(q);
      h.assert(/sensitive|redact|hide/i.test(t[0]), q + ': ' + t.join(' | '));
    }
    const beach = await top('free picture of a beach');
    h.assert(/photos/i.test(beach[0]) && /q=beach/.test(beach[0]), 'photos of a beach first: ' + beach.join(' | '));
    h.assert(/upscale|bigger/i.test((await top('4k'))[0]), '4k');
    h.assert(/upscale|bigger/i.test((await top('bigger picture'))[0]), 'bigger picture');
    const none = await top('zzqxwv');
    h.assert(none.length >= 2, 'nothing found still offers links: ' + none.join(' | '));
    const links = await page.evaluate(() => [...document.querySelectorAll('dialog[open] .sx-try-l a')].map((a) => a.getAttribute('href').split('?')[0]));
    for (const l of links) { const r = await page.request.get(new URL(l, base + '/').href); h.assert(r.status() === 200, 'the suggestion exists: ' + l); }
    await page.context().close();
  },

  'Home: "Edit a photo" goes straight to picking a photo, then opens it': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/', 'desktop');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.locator('a[data-lh-pick]', { hasText: 'Edit a photo' }).click()]);
    await fc.setFiles(h.PHOTO(0));
    await page.waitForURL(/\/studio\//, { timeout: 30000 });
    await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().some((l) => l.type === 'image'), null, { timeout: 30000 });
    await page.context().close();
  },

  'Home: the invitation link opens one gallery, invitation sizes first': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/?tool=templates&q=invitation', 'desktop');
    await page.waitForSelector('.tpgx [data-tpl], .tpgx .tpg-card, .tpgx img', { timeout: 30000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({ galleries: document.querySelectorAll('.tpgx').length, side: !!document.querySelector('#sx-panel-body .tpg-search') && !document.getElementById('sx-panel').hidden,
      first: [...document.querySelectorAll('.tpgx img')].slice(0, 4).map((i) => i.naturalWidth / Math.max(1, i.naturalHeight)) }));
    h.assert.equal(r.galleries, 1, 'one gallery');
    h.assert(!r.side, 'and no second one in the side panel');
    h.assert(r.first[0] && r.first[0] < 0.95, 'the first designs are invitation shaped, not square: ' + r.first.join(', '));
    await page.context().close();
  },

  'Compress: three photos come as one ZIP, each has its own download, and the limit is in the visitor number format': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/compress-image-to-100kb/', 'desktop', { locale: 'de-DE' });
    const files = [0, 1, 2].map((n) => ({ name: 'p' + n + '.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(h.PHOTO(n)) }));
    await page.setInputFiles('input[type=file]', files);
    await page.waitForFunction(() => /Download 3 photos \(ZIP\)/.test(document.getElementById('dl-all').textContent) && !document.getElementById('dl-all').disabled, null, { timeout: 60000 });
    h.assert(!/1,00,000/.test(await page.textContent('body')), 'no Indian grouping for everyone');
    h.assert(/100\.000/.test(await page.textContent('#res-f')), 'German grouping here: ' + await page.textContent('#res-f'));
    const names = [];
    page.on('download', (d) => names.push(d.suggestedFilename()));
    await page.click('#dl-all');
    await page.waitForTimeout(2500);
    h.assert.equal(names.length, 1, 'one download: ' + names.join());
    h.assert(/\.zip$/.test(names[0]), names[0]);
    h.assert.equal(await page.locator('.tl-card [data-a="dl"]').count(), 3, 'each photo has its own download too');
    await page.context().close();
  },

  'New text can be read: white on dark, black on white, and a picked colour stays': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await darkPhoto(page);
    await page.evaluate(() => LEStudio.addText({ text: 'On dark', size: 40 }, { x: 450, y: 150 }));
    h.assert.equal((await texts(page))[0].color, '#FFFFFF', 'white on the dark part');
    await page.evaluate(() => LEStudio.addText({ text: 'On white', size: 40 }, { x: 450, y: 520 }));
    h.assert.equal((await texts(page))[1].color, '#17131F', 'black on the white part');
    const r = await page.evaluate(() => {
      const s = LEStudio.scene, l = s.layers().find((x) => x.text === 'On white');
      s.update(l.id, { color: '#FF0000' });
      const own = s.layer(l.id); const out = [own.color, !!own.autoColor, s._autoInk([l.id]), s.layer(l.id).color];
      s.undo(); out.push(s.layer(l.id).color, !!s.layer(l.id).autoColor);
      return out;
    });
    h.assert.equal(JSON.stringify(r), JSON.stringify(['#FF0000', false, false, '#FF0000', '#17131F', true]), 'a picked colour stays; undo brings the automatic one back');
    const tpl = await page.evaluate(() => { LEStudio.addText({ text: 'Own colour', color: '#00FF00' }); return LEStudio.one().autoColor; });
    h.assert(!tpl, 'text that brings its own colour is not touched');
    await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Pasted words'); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true })); });
    h.assert((await texts(page)).some((t) => t.text === 'Pasted words' && t.auto), 'words from elsewhere paste as text');
    await page.context().close();
  },

  'Undo: one press takes a typed heading away; a pause in typing is its own step; redo brings all back': async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/studio/', 'desktop');
    await darkPhoto(page);
    await page.evaluate(() => { LEStudio.addText({ text: 'Add a heading', size: 64 }); LEStudio.cmd('editText'); });
    await page.waitForTimeout(250);
    await page.keyboard.type('Hello');
    await page.keyboard.press('Control+z');
    h.assert.equal((await texts(page)).length, 0, 'the heading is gone after one Ctrl+Z');
    await page.keyboard.press('Control+y');
    h.assert.equal((await texts(page))[0].text, 'Hello', 'redo');
    await page.evaluate(() => { LEStudio.scene.select([LEStudio.scene.layers().find((l) => l.type === 'text').id]); LEStudio.cmd('editText'); });
    await page.waitForTimeout(250);
    await page.keyboard.press('End');
    await page.keyboard.type(' one'); await page.waitForTimeout(1800); await page.keyboard.type(' two');
    await page.keyboard.press('Control+z');
    h.assert.equal((await texts(page))[0].text, 'Hello one', 'only what came after the pause');
    /* a style that shows capitals never changes the words */
    await page.evaluate(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'text'); LEStudio.scene.update(l.id, { uppercase: true }); LEStudio.scene.select([l.id]); LEStudio.cmd('editText'); });
    await page.waitForTimeout(250);
    await page.keyboard.press('End'); await page.keyboard.type('x'); await page.keyboard.press('Escape');
    h.assert.equal((await texts(page))[0].text, 'Hello onex', 'the words keep their own letters');
    await page.context().close();
  },

  'Undo works while a slider has the focus': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    await page.evaluate(() => LEStudio.addText({ text: 'A' }));
    const n = await page.evaluate(() => LEStudio.scene.layers().length);
    await page.evaluate(() => { const i = document.createElement('input'); i.type = 'range'; document.getElementById('sx-panel-body').appendChild(i); document.getElementById('sx-panel').hidden = false; i.focus(); });
    await page.keyboard.press('Control+z');
    h.assert.equal(await page.evaluate(() => LEStudio.scene.layers().length), n - 1, 'undone');
    await page.context().close();
  },

  'A cut-out on the plain page is white until the person keeps it see-through, then a checkerboard; a chosen page colour stays': async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, 'desktop');
    const r = await page.evaluate(() => {
      const s = LEStudio.scene, was = s.seeThrough();
      const base = LEStudio.S.baseId, id = base || s.layers().find((l) => l.type === 'image').id;
      LEStudio.S.baseId = id;
      s._find(id).cutout = { enabled: true, asset: 'x', model: 'manual' };
      const plain = [s.cutPlain(), s.seeThrough()];   /* white page, with the bar that offers a background (tests/canvas-touch.test.js) */
      LEStudio.S.cutKeep[LEStudio.S.project.id] = 1;   /* "Keep it see-through" */
      const on = s.seeThrough();
      s._doc.background = { type: 'color', color: '#ff0000' };
      return [was, plain, on, s.seeThrough()];
    });
    h.assert.equal(JSON.stringify(r), '[false,[true,false],true,false]', 'checkerboard only behind a kept cut-out on the plain page');
    await page.context().close();
  }
};

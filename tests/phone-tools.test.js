'use strict';
/* Tool pages and hand-over paths, faults found while real designs were made (Dec 2026): the passport photo zooms out once
   its background is plain, the signature hint points the right way, the photo privacy chips never wrap two and one, a CV's
   read-back keeps the name and the job title on their own lines, the job-advert match leaves everyday words out, merge
   cards are sharp, and shape.generate draws the poster it was asked for. */
const path = require('path');
const cases = {};

cases['passport photo: with a plain background the photo zooms out and the colour fills the space'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/passport-size-photo-maker/', 'phone');
  page.setDefaultTimeout(30000);
  await page.waitForFunction(() => window.LESize && window.LETool);
  /* a dark photo, so the background colour around it can be told apart; and the people model stood in for */
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 800; const x = c.getContext('2d');
    x.fillStyle = '#203040'; x.fillRect(0, 0, 600, 800);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)), u = new Uint8Array(await b.arrayBuffer());
    let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  });
  await page.setInputFiles('input[type=file]', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') });
  await page.waitForFunction(() => !document.querySelector('#bg-cut').disabled);
  h.assert.equal(await page.getAttribute('#zoom', 'min'), '1', 'with its own background the photo must cover the frame');
  await page.evaluate(() => {
    window.LE = window.LE || {};
    LE.bgRemove = { isCached: async () => true, cutout: async () => ({ mask: null }), applyMask: (img, m, w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(img, 0, 0, w, hh); return c; } };
  });
  await page.click('#bg-cut');
  await page.waitForFunction(() => /Background replaced/.test(document.querySelector('#cut-state').textContent));
  h.assert(Number(await page.getAttribute('#zoom', 'min')) < 1, 'the zoom can now go below 1');
  h.assert(!/—/.test(await page.textContent('#cut-state')), 'no em dash');
  await page.evaluate(() => { const z = document.querySelector('#zoom'); z.value = z.min; z.dispatchEvent(new Event('input', { bubbles: true })); });
  const px = await page.evaluate(() => {
    const c = LESize._passportPhoto(), x = c.getContext('2d'), at = (X, Y) => Array.from(x.getImageData(X, Y, 1, 1).data.slice(0, 3));
    return { w: c.width, h: c.height, corner: at(4, 4), top: at(c.width >> 1, 4), mid: at(c.width >> 1, c.height >> 1) };
  });
  h.assert(px.corner.every((v) => v > 240), 'the corner of the photo is the background colour: ' + px.corner);
  h.assert(px.mid[0] < 90, 'the person is still in the middle: ' + px.mid);
  /* back to the original background: it must cover the frame again */
  await page.click('#bg-keep');
  h.assert.equal(await page.getAttribute('#zoom', 'min'), '1', 'the original background covers the frame');
  const back = await page.evaluate(() => { const c = LESize._passportPhoto(); return Array.from(c.getContext('2d').getImageData(4, 4, 1, 1).data.slice(0, 3)); });
  h.assert(back[0] < 90, 'no empty corner with the original background: ' + back);
  h.assert.noErrors(page);
};

cases['resize signature: the paper slider hint points the right way (left clears grey, right keeps thin strokes)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/resize-signature/', 'phone');
  await page.waitForFunction(() => window.LESize);
  const hint = await page.textContent('#thr-h');
  h.assert(/left if grey patches stay/.test(hint) && /right if thin strokes disappear/.test(hint), 'the hint: ' + hint);
  /* and that is what the slider does: a lower number turns more of a grey page white */
  const n = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 80; const x = c.getContext('2d');
    x.fillStyle = '#B4B4B4'; x.fillRect(0, 0, 200, 80); x.fillStyle = '#111'; x.fillRect(40, 38, 120, 4);
    const white = (t) => { const o = LESize.cleanSignature(c, { threshold: t, ink: null }).canvas, d = o.getContext('2d').getImageData(0, 0, o.width, o.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) k++; return k / (d.length / 4); };
    return { low: white(120), high: white(230) };
  });
  h.assert(n.low > n.high + 0.3, 'moving left clears the grey paper: ' + JSON.stringify(n));
};

cases['photo privacy: the Found chips are three across or one under another, never two and one, never wrapped'] = async ({ browser, base, h }) => {
  for (const w of [360, 480, 600, 768, 1024, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(base + '/photo-privacy/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LEPhotoPrivacy);
    await page.setInputFiles('input[type=file]', path.join(__dirname, 'fixtures', 'privacy', 'full.jpg'));
    await page.waitForFunction(() => document.querySelectorAll('.pp-found li').length >= 3, null, { timeout: 20000 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => [...document.querySelectorAll('.pp-found li:not(.pp-found-more)')].map((li) => { const b = li.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height), Math.round(b.width)]; }));
    const rows = new Set(r.map((x) => x[0])).size;
    h.assert(rows === 1 || rows === r.length, w + 'px: ' + r.length + ' chips in ' + rows + ' rows: ' + JSON.stringify(r));
    h.assert(r.every((x) => x[1] <= 44), w + 'px: no chip wraps its words: ' + JSON.stringify(r));
    h.assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), w + 'px: no sideways scroll');
    await ctx.close();
  }
};

cases['CV: the tracking-system read-back keeps the name and the job title on separate lines in every design'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(90000);
  page.on('dialog', (dlg) => dlg.accept());
  await h.need(page, ['resume']);
  await page.waitForFunction(() => window.LE && LE.resume && LE.resumeRender && window.PS && PS.resume);
  await page.evaluate(() => { try { localStorage.removeItem('le-resume-v1'); } catch (e) {} PS.openPanel('resume'); });
  await page.click('[data-act="resume-new"]');
  await page.waitForSelector('.rsm-work:not([hidden]) .rsm-page svg');
  for (const id of ['editorial-cv', 'paper-cv', 'linen', 'meridian-cv']) {
    await page.evaluate(() => PS.resume.goStep(0));
    await page.waitForSelector('.rsm-card[data-design="' + id + '"]');
    await page.click('.rsm-card[data-design="' + id + '"]');
    await page.waitForTimeout(500);
    await page.evaluate(() => PS.resume.goStep(7));
    await page.waitForSelector('.rsm-read', { state: 'attached' });
    await page.evaluate(() => { const d = document.querySelector('.rsm-read'); d.open = true; });
    await page.waitForFunction(() => { const t = document.querySelector('.rsm-readout').textContent; return t && !/^(Open to read|Reading the PDF)/.test(t); }, null, { timeout: 60000 });
    const text = await page.textContent('.rsm-readout');
    const want = await page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem('le-resume-v1') || 'null'); return d && d.basics ? [d.basics.name, d.basics.headline || d.basics.title || ''] : null; } catch (e) { return null; } });
    h.assert(!/could not be read/.test(text), id + ' reads back: ' + text.slice(0, 80));
    const first = text.split('\n').slice(0, 4);
    h.assert(first.every((l) => !/[a-z][A-Z][a-z]+ [a-z]/.test(l.replace(/Mc[A-Z]/g, ''))), id + ': no line runs a name into the next words: ' + JSON.stringify(first));
    if (want && want[0] && want[1]) h.assert(text.indexOf(want[0].split(' ').pop() + want[1]) < 0, id + ': the surname is not joined to the job title');
  }
};

cases['CV: matching a job advert leaves everyday words out (wanted, plan, fridays) and keeps the skills'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await h.need(page, ['resume']);
  await page.waitForFunction(() => window.LE && LE.resume && LE.resume.keywords);
  const r = await page.evaluate(() => LE.resume.keywords('Head baker wanted for a busy bakery. Fridays and weekends, early mornings. You will plan the bake, lead a small team: sourdough, viennoiserie, food hygiene level 3 and stock ordering. Please send your CV today.', LE.resume.blank()));
  const all = r.found.concat(r.missing);
  ['wanted', 'fridays', 'weekends', 'plan', 'busy', 'please', 'send', 'today', 'mornings', 'early', 'small'].forEach((w) => h.assert(all.indexOf(w) < 0, '“' + w + '” is not counted as a skill: ' + all.join(', ')));
  ['sourdough', 'viennoiserie', 'hygiene', 'baker'].forEach((w) => h.assert(all.indexOf(w) >= 0, '“' + w + '” is still looked for: ' + all.join(', ')));
};

cases['merge PDF at 330 px: card pictures are sharp on a sharp screen and the remove button is inside its card'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 330, height: 700 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(base + '/merge-pdf/', { waitUntil: 'networkidle' });
  const fx = path.join(__dirname, 'fixtures', 'pdf-bulk');
  await page.setInputFiles('input[type=file]', [path.join(fx, 'form-template.pdf'), path.join(fx, 'placeholder-template.pdf')]);
  await page.waitForFunction(() => document.querySelectorAll('.tl-card img').length === 2, null, { timeout: 30000 });
  const s = await page.evaluate(() => [...document.querySelectorAll('.tl-card')].map((c) => { const r = c.getBoundingClientRect(), x = c.querySelector('[data-a=rm]').getBoundingClientRect(), im = c.querySelector('img'); return { gap: Math.round(r.right - x.right), below: Math.round(r.bottom - x.bottom), nat: im.naturalWidth, shown: im.getBoundingClientRect().width }; }));
  s.forEach((c) => {
    h.assert(c.nat >= c.shown * 3 - 2, 'the picture has a pixel for every screen pixel: ' + JSON.stringify(c));
    h.assert(c.gap >= 6 && c.below >= 4, 'the remove button keeps clear of the card edge: ' + JSON.stringify(c));
  });
  h.assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no sideways scroll');
  await ctx.close();
};

cases['agents: shape.generate with "mix" draws that poster, not one default shape'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const r = await page.evaluate(async () => {
    const root = document.documentElement.getAttribute('data-root') || '';
    for (const f of ['le-shapes.js', 'le-shapes-cool.js']) if (!(window.LE && LE.shapegen && LE.shapegen.mixes) && window.LE && LE.lazy) await LE.lazy(root + 'assets/js/' + f).catch(() => {});
    const S = Object.keys(LE).map((k) => LE[k]).find((x) => x && x.mixes && x.compose);
    if (!S) return null;
    const src = await (await fetch(root + 'assets/js/le-agent.js')).text(), src2 = await (await fetch(root + 'assets/js/le-link.js')).text();
    return { a: S.compose(S.mixes[0].mix), b: S.compose(S.mixes[3].mix), entry: S.compose(S.mixes[3]), agent: /S\.compose\(m\.mix \|\| m\)/.test(src), link: /S\.compose\(m\.mix \|\| m\)/.test(src2) };
  });
  h.assert(r, 'the shape generator loaded');
  h.assert(r.a !== r.b && r.b !== r.entry, 'two posters are two drawings, and an entry passed whole is not its poster');
  h.assert(r.agent && r.link, 'le-agent.js and le-link.js pass the poster itself');
};

module.exports = cases;

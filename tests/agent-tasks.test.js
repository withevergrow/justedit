'use strict';
/* Realistic agent tasks through browser agent mode (window.LEAgent), end to end: an Instagram post from a photo with a
   headline exported as PNG and copied to a story size (page.sizes), the cut-out's last polish in one step (cutout.clean),
   and twelve certificates from rows (bulk). docs/AGENT-COVERAGE.md lists what each channel covers. */
const cases = {};

async function session(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Launch post' }));
  await page.click('.sxa-ask [data-yes]');
  const r = await p;
  h.assert(r.ok, 'begin failed: ' + JSON.stringify(r));
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
const apply = (page, ops, o) => page.evaluate(([ops, o]) => LEAgent.apply(ops, o || {}), [ops, o]);
const dataUrlOf = (page, url) => page.evaluate(async (url) => {
  const b = await (await fetch(url)).blob();
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}, url);
const pngSize = (dataUrl) => { const b = Buffer.from(String(dataUrl).split(',')[1], 'base64'); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };

cases['Instagram post from a photo with a headline, exported as PNG and copied to a story size (page.sizes)'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUrlOf(page, '/assets/photos/collage/arch-01.jpg');
  const old = await page.evaluate(() => LEStudio.scene.layers().map((l) => l.id));
  let r = await apply(page, [{ op: 'page.resize', width: 1080, height: 1350, scaleContent: false }].concat(old.length ? [{ op: 'remove', ids: old }] : []), { label: 'Fresh page' });
  h.assert(r.ok, JSON.stringify(r.errors));
  r = await apply(page, [
    { op: 'add', layer: { id: 'hero', type: 'image', src, x: 0, y: 0, w: 1080, h: 1350, fit: 'cover' } },
    { op: 'add', layer: { id: 'scrim', type: 'shape', shape: 'rectangle', fill: { type: 'linear', colors: ['#00000000', '#000000CC'], angle: 90 }, x: 0, y: 675, w: 1080, h: 675 } },
    { op: 'add', layer: { id: 'title', type: 'text', text: 'Meet the team', font: 'Anton', size: 130, color: '#FFFFFF', x: 'center', y: 1000, w: '86%', h: 220, fit: 'shrink', align: 'center' } }
  ], { label: 'Photo and headline' });
  h.assert(r.ok, JSON.stringify(r.errors));
  const png = await page.evaluate(() => LEAgent.export({ format: 'png' }));
  h.assert(png.ok && pngSize(png.dataUrl || png.url || png.data).w === 1080, 'PNG export: ' + JSON.stringify(png).slice(0, 200));
  r = await apply(page, [{ op: 'page.sizes', sizes: ['ig-story', '1280x720'] }], { label: 'Story and wide copies' });
  h.assert(r.ok, JSON.stringify(r.errors));
  const made = r.results ? r.results[0] : r.summary;
  const s = await page.evaluate(() => LEAgent.state());
  h.assert.equal(s.pages.length, 3, 'three pages');
  h.assert(s.pages[1].width === 1080 && s.pages[1].height === 1920 && s.pages[2].width === 1280, JSON.stringify(s.pages));
  const story = s.design.pages[1].layers, byId = Object.fromEntries(story.map((l) => [l.id, l]));
  h.assert(byId['hero-2'] && byId['hero-2'].w === 1080 && byId['hero-2'].h === 1920, 'the photo covers the story page: ' + JSON.stringify(byId['hero-2'] && [byId['hero-2'].x, byId['hero-2'].y, byId['hero-2'].w, byId['hero-2'].h]));
  h.assert(byId['scrim-2'] && Math.abs(byId['scrim-2'].y + byId['scrim-2'].h - 1920) < 1 && byId['scrim-2'].w === 1080, 'the bottom fade stays at the bottom, full width: ' + JSON.stringify(byId['scrim-2']));
  h.assert(byId['title-2'], 'title copied with id title-2: ' + JSON.stringify(made).slice(0, 300));
  const all = await page.evaluate(() => LEAgent.export({ format: 'pdf', pages: 'all' }));
  h.assert(all.ok, 'PDF of every page: ' + JSON.stringify(all).slice(0, 200));
  const bad = await apply(page, [{ op: 'page.sizes', sizes: ['ig-storyy'] }, { op: 'page.sizes' }]);
  h.assert(!bad.ok && bad.errors.length === 2 && /Did you mean/.test(bad.errors[0].message), JSON.stringify(bad.errors));
  h.assert.noErrors(page);
};

cases['cut-out polish in one step: cutout.clean drops specks and fills pinholes, one undo step'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  /* a photo (orange disc on a varied backdrop) and a model-like mask with stray specks and pinholes */
  const made = await page.evaluate(() => {
    const W = 600, H = 400, mk = (fn) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), img = x.createImageData(W, H); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) fn(img.data, (y * W + i) * 4, i, y); x.putImageData(img, 0, 0); return cv.toDataURL('image/png'); };
    const photo = mk((d, j, i, y) => { const inD = (i - 300) ** 2 + (y - 200) ** 2 < 130 ** 2; d[j] = inD ? 230 : 40 + (i % 50); d[j + 1] = inD ? 120 : 160; d[j + 2] = inD ? 40 : 90 + (y % 40); d[j + 3] = 255; });
    const specks = [[30, 30], [560, 40], [40, 360], [570, 370], [100, 200], [520, 200], [300, 30], [300, 380], [150, 60], [450, 340]];
    const holes = [[300, 200], [260, 170], [340, 230]];
    const mask = mk((d, j, i, y) => {
      let a = (i - 300) ** 2 + (y - 200) ** 2 < 130 ** 2 ? 255 : 0;
      if (specks.some(([sx, sy]) => Math.abs(i - sx) <= 3 && Math.abs(y - sy) <= 3)) a = 255;
      if (holes.some(([hx, hy]) => Math.abs(i - hx) <= 1 && Math.abs(y - hy) <= 1)) a = 0;
      d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = a;
    });
    return { photo, mask, specks, holes };
  });
  let r = await apply(page, [{ op: 'add', layer: { id: 'p', type: 'image', src: made.photo, x: 240, y: 340, w: 600, h: 400 } }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  r = await apply(page, [{ op: 'image.cutout', id: 'p', mask: made.mask }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const d0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  r = await apply(page, [{ op: 'cutout.clean', id: 'p' }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const res = r.results ? r.results[0] : null;
  h.assert(res && res.removedParts === made.specks.length && res.filledHoles === made.holes.length, 'cleaned: ' + JSON.stringify(res && { removedParts: res.removedParts, filledHoles: res.filledHoles, keptGaps: res.keptGaps }));
  h.assert(res.feedback && res.feedback.metrics.islands.count === 0 && res.feedback.metrics.holes.count === 0, 'feedback after: ' + JSON.stringify(res.feedback && res.feedback.metrics && [res.feedback.metrics.islands, res.feedback.metrics.holes]));
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), d0 + 1, 'one undo step');
  h.assert.noErrors(page);
};

cases['twelve certificates from rows through LEAgent.bulk (PDF, one page per row)'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  let r = await apply(page, [{ op: 'make', maker: 'certificate', values: {} }]);
  if (!r.ok) {
    r = await apply(page, [{ op: 'add', layer: { id: 'who', type: 'text', text: '{{name}}', size: 90, x: 'center', y: 400, w: '80%', h: 140, fit: 'shrink', align: 'center' } }]);
  } else {
    const ids = await page.evaluate(() => LEStudio.scene.layers().filter((l) => l.type === 'text').map((l) => l.id));
    r = await apply(page, [{ op: 'update', id: ids[0], set: { text: '{{name}}' } }]);
  }
  h.assert(r.ok, JSON.stringify(r.errors));
  const rows = ['Ana', 'Ben', 'Chen', 'Dara', 'Eli', 'Fatima', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kofi', 'Lena'].map((name) => ({ name }));
  const dry = await page.evaluate((rows) => LEAgent.bulk({ rows, output: 'pdf', dryRun: true }), rows);
  h.assert(dry.ok && dry.rows === 12 && dry.mapping.name === 'name', JSON.stringify(dry).slice(0, 300));
  const out = await page.evaluate((rows) => LEAgent.bulk({ rows, output: 'pdf' }), rows);
  h.assert(out.ok && out.count === 12 && out.file && /pdf/.test(out.file.type), JSON.stringify(out).slice(0, 300));
  const pdf = Buffer.from(out.file.data, 'base64').toString('latin1');
  h.assert.equal((pdf.match(/\/Type\s*\/Page[^s]/g) || []).length, 12, 'twelve pages');
  h.assert.noErrors(page);
};

cases['PDF Studio agent mode: the person allows it, sees each change in the bar and undoes it there (sign, fill)'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path');
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  const b64 = fs.readFileSync(path.join(__dirname, 'fixtures', 'pdf-bulk', 'form-template.pdf')).toString('base64');
  await page.waitForFunction(() => window.PS && PS.addFiles && window.LEPdfAgent);
  await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Form.pdf', { type: 'application/pdf' })]); }, b64);
  let r = await page.evaluate(() => LEPdfAgent.run('sign', { text: 'Ana Silva' }));
  h.assert(!r.ok && r.code === 'no-session', 'nothing before begin: ' + JSON.stringify(r));
  /* the consent sheet: the person presses Allow */
  const p = page.evaluate(() => LEPdfAgent.begin({ name: 'Test agent', task: 'Sign and fill the form' }));
  await page.waitForSelector('dialog[open] .ps-dlg-foot button[type=submit]');
  const sheet = await page.evaluate(() => { const dl = document.querySelector('dialog[open]'); return { title: dl.querySelector('h2').textContent, text: dl.textContent, buttons: [...dl.querySelectorAll('button')].map((b) => b.textContent) }; });
  h.assert(sheet.title === 'Let an assistant work on this PDF?' && sheet.buttons.join() === 'Not now,Allow' && /Sign and fill the form/.test(sheet.text) && !/—/.test(sheet.text), JSON.stringify(sheet));
  await page.click('dialog[open] .ps-dlg-foot button[type=submit]');
  r = await p;
  h.assert(r.ok, JSON.stringify(r));
  const s0 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s0.ok && s0.pages === 1 && s0.fields.some((f) => f.name === 'name'), JSON.stringify(s0).slice(0, 300));
  const undo0 = await page.evaluate(() => PS.H.undo.length);
  r = await page.evaluate(() => LEPdfAgent.run('fill', { values: { name: 'Ana Silva', employee_id: 'E-17' } }));
  h.assert(r.ok, JSON.stringify(r));
  const s1 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s1.fields.find((f) => f.name === 'name').value === 'Ana Silva', 'the field is filled: ' + JSON.stringify(s1.fields));
  r = await page.evaluate(() => LEPdfAgent.run('sign', { text: 'Ana Silva', page: 1 }));
  h.assert(r.ok && r.report.signed.page === 1, JSON.stringify(r));
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), undo0 + 2, 'two undo steps in the studio\'s own history');
  const bar = await page.evaluate(() => { const b = document.querySelector('.ps-agentbar'); return b && { text: b.textContent, role: b.getAttribute('role'), undo: !b.querySelector('[data-agent-undo]').hidden }; });
  h.assert(bar && /Test agent: Signed page 1/.test(bar.text) && bar.role === 'status' && bar.undo, JSON.stringify(bar));
  /* the person undoes the signature from the bar */
  await page.click('.ps-agentbar [data-agent-undo]');
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), undo0 + 1, 'the signature is undone');
  const s2 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s2.undone.length === 1 && s2.fields.find((f) => f.name === 'name').value === 'Ana Silva', 'the fill stays: ' + JSON.stringify(s2).slice(0, 300));
  r = await page.evaluate(() => LEPdfAgent.run('protect', { password: 'x' }));
  h.assert(!r.ok && r.code === 'unsupported' && /pdf_tools/.test(r.message), JSON.stringify(r));
  /* Stop assistant ends the session */
  await page.click('.ps-agentbar [data-agent-stop]');
  r = await page.evaluate(() => LEPdfAgent.run('rotate', {}));
  h.assert(!r.ok && r.code === 'no-session', JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['browser routes: qr.add, shape.generate, catalog shapegen, and online stock search only after the person turned it on'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  let r = await apply(page, [{ op: 'qr.add', id: 'qr', text: 'https://example.com/menu', size: 280, x: 'right', y: 'bottom' }, { op: 'shape.generate', id: 'art', preset: 'tiles-cobalt', w: 400, x: 40, y: 40 }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const ls = await page.evaluate(() => LEStudio.scene.layers().filter((l) => l.id === 'qr' || l.id === 'art').map((l) => ({ id: l.id, type: l.type, w: l.w, h: l.h })));
  h.assert(ls.length === 2 && ls.every((l) => l.type === 'svg' && l.w > 0 && l.h > 0), JSON.stringify(ls));
  const cat = await page.evaluate(() => LEAgent.catalog('shapegen', 'bauhaus'));
  h.assert(cat.ok && cat.mixes.length >= 1 && cat.mixes[0].use.op === 'shape.generate', JSON.stringify(cat).slice(0, 200));
  r = await apply(page, [{ op: 'shape.generate', mix: 'bauhaus' }]);
  h.assert(!r.ok && /Did you mean "mix-bauhaus-burst"/.test(r.errors[0].message), JSON.stringify(r.errors));
  /* online libraries: off until the person turns them on; nothing is sent before */
  let sent = 0;
  await page.route(/api\.openverse\.org/, (route) => { sent++; route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result_count: 1, page_count: 1, results: [{ id: 'ov-1', title: 'Red apple', url: 'https://live.staticflickr.com/1/apple.jpg', thumbnail: 'https://api.openverse.org/v1/images/ov-1/thumb/', width: 800, height: 600, creator: 'A. Person', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/', foreign_landing_url: 'https://www.flickr.com/photos/x/1', source: 'flickr', provider: 'flickr' }] }) }); });
  await page.evaluate(() => { try { localStorage.removeItem('le-online-libs'); } catch (e) {} });
  r = await page.evaluate(() => LEAgent.catalog('stock', 'apple'));
  h.assert(!r.ok && r.code === 'consent' && sent === 0, 'off: ' + JSON.stringify(r) + ' sent ' + sent);
  await page.evaluate(() => LE.stock.setConsent('allow'));
  r = await page.evaluate(() => LEAgent.catalog('stock', 'apple'));
  h.assert(r.ok && r.items.length === 1 && r.items[0].license && r.items[0].use.op === 'add' && sent === 1, JSON.stringify(r).slice(0, 400));
  h.assert.noErrors(page);
};

module.exports = cases;

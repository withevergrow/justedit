'use strict';
/* Campaign posters (round 5): poster type effects on text (layer.tfx, le-text-fx.js: stack, warp, skew, rough, repeat,
   echo), "Put text behind subject", the Campaign kit in Elements (stickers and editable components), and the
   "Campaign posters" templates (validate, open without errors, editable text, photo slots that take a photo). */
const fs = require('fs');
const path = require('path');

const GALLERY = path.join(__dirname, '..', 'assets', 'data', 'templates', 'gallery');
const cases = {};

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.modules);
  return page;
}
function campaignIds() {
  const ix = JSON.parse(fs.readFileSync(path.join(GALLERY, 'index.json'), 'utf8'));
  return ix.templates.filter((t) => t.cats.indexOf('campaign') >= 0);
}

/* Draws the page with one text layer, with and without its effect, and returns how many sampled pixels differ. */
async function fxDiff(page, tfx, extra) {
  return page.evaluate(async ([tfx, extra]) => {
    const c = window.LEStudio;
    c.newDesign(1080, 1080, 'fx');
    const base = Object.assign({ type: 'text', text: 'RUN\nREPEAT', font: 'Inter', weight: 800, size: 120, color: '#111111', x: 140, y: 300, w: 800, h: 400, align: 'center' }, extra || {});
    const id = c.scene.add(base);
    await window.LE.modules.need(['fontlib']).catch(() => {});
    const plain = await c.scene.render(0.25);
    c.patch(id, { tfx: tfx });
    const cur = c.scene.layers().find((l) => l.id === id);
    const kept = JSON.stringify(cur.tfx || null);
    const withFx = await c.scene.render(0.25);
    const a = plain.getContext('2d').getImageData(0, 0, plain.width, plain.height).data;
    const b = withFx.getContext('2d').getImageData(0, 0, withFx.width, withFx.height).data;
    let diff = 0, ink = 0;
    for (let i = 0; i < a.length; i += 16) { if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) diff++; if (b[i] < 128) ink++; }
    return { diff, ink, kept, loaded: !!window.LE.paintTextFx };
  }, [tfx, extra || null]);
}

cases['text effects: stack, flag, wave, arch, skew, rough, repeat band and echo each change the picture and are kept'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const list = [
    ['stack', { stack: true }],
    ['flag', { warp: { kind: 'flag', amount: 0.8, waves: 1.5 } }],
    ['wave', { warp: { kind: 'wave', amount: 0.7, waves: 2 } }],
    ['arch', { warp: { kind: 'arch', amount: 0.6 } }],
    ['skew', { skew: -18 }],
    ['rough', { rough: { amount: 0.9, size: 1.5, seed: 3 } }],
    ['repeat', { repeat: { sep: ' ◆ ', rows: 3 } }],
    ['echo', { echo: { count: 4, dx: 0.05, dy: 0.05, outline: true } }]
  ];
  for (const [name, tfx] of list) {
    const r = await fxDiff(page, tfx);
    h.assert(r.loaded, name + ': le-text-fx.js loaded');
    h.assert(r.diff > 20, name + ': the effect changes the picture (' + r.diff + ')');
    h.assert(r.ink > 20, name + ': the text is still drawn (' + r.ink + ')');
    h.assert(r.kept !== 'null', name + ': kept on the layer');
  }
  h.assert.noErrors(page);
};

cases['text effects: the open format keeps tfx, cleans bad values and exports it'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const r = await page.evaluate(async () => {
    await window.LE.modules.need('design');
    const doc = { format: 'localeditor-design', version: 1, name: 't', pages: [{ width: 800, height: 800, layers: [
      { id: 'a', type: 'text', text: 'SUMMER', x: 0, y: 0, w: 800, h: 300, tfx: { stack: true, warp: { kind: 'flag', amount: 9, waves: 99 }, skew: 400, repeat: { sep: 'a\nb\u25C6 long separator', rows: 99 }, echo: { count: 50, color: 'blue; x' }, bogus: 1 } },
      { id: 'b', type: 'text', text: 'X', x: 0, y: 400, w: 400, h: 100, tfx: { warp: { kind: 'evil', amount: 1 } } }
    ] }] };
    const res = await window.LE.design.parse(doc);
    if (!res.project) return { ok: false, errors: JSON.stringify(res.errors) };
    const a = res.project.pages[0].layers.find((l) => l.id === 'a');
    const b = res.project.pages[0].layers.find((l) => l.id === 'b');
    const out = window.LE.design.stringify(res.project, { images: 'none' });
    return { ok: res.ok, a: a.tfx, b: b.tfx || null, text: out.text };
  });
  h.assert(r.ok, 'parses ' + (r.errors || ''));
  h.assert.equal(r.a.warp.amount, 1, 'amount clamped');
  h.assert.equal(r.a.warp.waves, 6, 'waves clamped');
  h.assert.equal(r.a.skew, 40, 'skew clamped');
  h.assert.equal(r.a.repeat.rows, 12, 'rows clamped');
  h.assert(r.a.repeat.sep.length <= 12 && !/\n/.test(r.a.repeat.sep), 'separator is one short line');
  h.assert(r.a.echo.count === 10 && !r.a.echo.color, 'echo clamped, bad colour dropped');
  h.assert(!('bogus' in r.a), 'unknown keys dropped');
  h.assert(r.b === null, 'an unknown warp is dropped');
  h.assert(/"tfx":\s*\{\s*"stack":\s*true/.test(r.text), 'written back out');
};

cases['text effects: a PNG export draws them'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    c.newDesign(600, 600, 'fx export');
    c.scene.add({ type: 'text', text: 'DOIN DAMAGE', font: 'Inter', weight: 900, size: 60, color: '#000000', x: 0, y: 200, w: 600, h: 200, tfx: { repeat: { rows: 3 }, warp: { kind: 'wave', amount: 0.5 } } });
    const cv = await c.scene.render(1);
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100 && d[i + 3] > 200) ink++;
    return { ink, w: cv.width };
  });
  h.assert(r.ink > 2000, 'band drawn on export (' + r.ink + ')');
};

cases['campaign templates: 60+, in many sizes, photos from the campaign library, every one passes the reader'] = async ({ browser, base, h }) => {
  const list = campaignIds();
  h.assert(list.length >= 60, 'at least 60 campaign templates: ' + list.length);
  const sizes = new Set(list.map((t) => t.size));
  ['ig-post', 'ig-portrait', 'story', 'banner-hd', 'web-og', 'a3'].forEach((s) => h.assert(sizes.has(s), 'campaign size ' + s));
  list.forEach((t) => {
    h.assert(fs.existsSync(path.join(GALLERY, 'previews', t.id + '.webp')), 'preview for ' + t.id);
    const d = JSON.parse(fs.readFileSync(path.join(GALLERY, 't', t.id + '.json'), 'utf8'));
    const ls = d.pages[0].layers;
    h.assert(ls.some((l) => l.type === 'text'), 'text in ' + t.id);
    /* Seasonal campaign sets (Christmas, holidays) draw on the scenes, seasonal and product libraries too; all are bundled stock photos. */
    ls.filter((l) => l.type === 'image').forEach((l) => h.assert(/^stock:[a-z][a-z-]*#\d+$/.test(l.src), 'stock photo in ' + t.id + ': ' + l.src));
    h.assert(!/nike|apple|coca|adidas|pepsi|poppi|instagram|product hunt|y combinator/i.test(JSON.stringify(ls.filter((l) => l.type === 'text').map((l) => l.text))), 'no real brand names in ' + t.id);
  });
  const page = await studio(browser, base, h);
  await h.need(page, ['templates', 'design']);
  const bad = await page.evaluate(async (ids) => {
    const out = [];
    for (const id of ids) {
      const res = await window.LE.templates.parse(id);
      if (!res.ok) out.push(id + ': ' + JSON.stringify(res.errors.slice(0, 2)));
      else if (res.warnings.some((w) => w.kind === 'unknown-key')) out.push(id + ': unknown key ' + JSON.stringify(res.warnings.filter((w) => w.kind === 'unknown-key').slice(0, 2)));
    }
    return out;
  }, list.map((t) => t.id));
  h.assert(!bad.length, 'reader problems: ' + bad.join(' | '));
  h.assert.noErrors(page, [/404/]);
};

cases['campaign templates open without errors, their text is editable and their photo slots take a photo'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.need(page, ['templates']);
  const pick = {};
  campaignIds().forEach((t) => { if (!pick[t.size]) pick[t.size] = t.id; });
  for (const id of Object.values(pick)) {
    const r = await page.evaluate(async (id) => {
      const c = window.LEStudio;
      const how = await window.LE.templates.apply(id, 'new');
      const d = c.doc();
      const text = d.layers.find((l) => l.type === 'text');
      c.patch(text.id, { text: 'Edited words' });
      const edited = c.L(text.id).text;
      const slot = d.layers.find((l) => l.type === 'image' && l.slot);
      let replaced = null;
      if (slot) {
        const before = slot.src;
        const blob = await (await fetch('../assets/photos/collage/arch-01.jpg')).blob();
        c.scene.select([slot.id]);
        await c.replaceImage(new File([blob], 'mine.jpg', { type: 'image/jpeg' }));
        replaced = c.L(slot.id).src !== before && !!c.L(slot.id).src;
      }
      const cv = await c.scene.render(0.2);
      return { how, edited, replaced, stock: d.layers.some((l) => /^stock:/.test(String(l.src || ''))), w: cv.width };
    }, id);
    h.assert.equal(r.how, 'new', id + ' opened');
    h.assert.equal(r.edited, 'Edited words', id + ' text editable');
    h.assert(r.replaced !== false, id + ' photo slot takes a photo');
    h.assert(!r.stock && r.w > 0, id + ' drawn with resolved photos');
  }
  h.assert.noErrors(page, [/404/]);
};

cases['Put text behind subject: a cut-out copy of the photo goes above the headline'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await h.need(page, ['templates', 'textfx']);
  await page.evaluate(() => window.LE.templates.apply('cp-basics', 'new'));
  const r = await page.evaluate(async () => {
    const c = window.LEStudio;
    const text = c.doc().layers.find((l) => l.type === 'text' && l.text === 'BASICS');
    const under = window.LE.studioTextFx.photoUnder(text.id);
    const res = await window.LE.studioTextFx.textBehind(text.id, { model: 'u2netp' });
    const ls = c.doc().layers;
    const iText = ls.findIndex((l) => l.id === text.id), iCopy = ls.findIndex((l) => res && l.id === res.copy);
    const copy = ls[iCopy] || {};
    return { under: !!under, res: !!res, above: iCopy > iText, cut: !!(copy.cutout && copy.cutout.enabled), sameSrc: copy.src === (under && under.src) };
  });
  h.assert(r.under, 'finds the photo under the text');
  h.assert(r.res, 'the action finished');
  h.assert(r.above && r.cut && r.sameSrc, 'cut-out copy above the text: ' + JSON.stringify(r));
};

cases['Text behind subject dialog: preview, options, insert as one undo, reopen to edit (desktop and phone)'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(browser, base, h, vp);
    /* No photo: the dialog asks for one first. */
    await page.evaluate(() => { window.LEStudio.newDesign(1080, 1350, 'tb'); window.LEStudio.cmd('photoTextBehind'); });
    await page.waitForSelector('.sx-modal .sxtb-pick', { timeout: 20000 });
    h.assert(/Pick a photo first/.test(await page.textContent('.sxtb-pick')), 'asks for a photo first');
    h.assert(await page.locator('.sx-modal-foot button', { hasText: 'Add a photo' }).count(), 'offers Add a photo');
    await page.evaluate(() => window.LEStudio.closeModal());
    /* With a photo: the dialog with a preview and every option; the subject is found on this device. */
    await page.evaluate(async () => {
      const b = await (await fetch('/assets/photos/collage/arch-01.jpg')).blob();
      await window.LEStudio.newFromPhoto(new File([b], 'arch-01.jpg', { type: 'image/jpeg' }));
      const l = window.LEStudio.scene.layers().find((x) => x.type === 'image');
      window.LEStudio.scene.select([l.id]);
      window.LEStudio.cmd('photoTextBehind');
    });
    await page.waitForSelector('.sx-modal .sxtb-stage', { timeout: 20000 });
    const busy = await page.evaluate(() => ({ msg: document.querySelector('.sxtb-msg').textContent, go: document.querySelector('.sxtb-go').disabled }));
    h.assert(/subject|photo/i.test(busy.msg) && busy.go, 'shows progress and holds Insert while finding the subject: ' + JSON.stringify(busy));
    const opts = await page.evaluate(() => ({
      words: document.querySelector('.sxtb-words').value,
      fonts: document.querySelectorAll('.sxtb-font').length,
      more: !!Array.from(document.querySelectorAll('.sxtb-font')).find((b) => /More fonts/.test(b.textContent)),
      pos: Array.from(document.querySelectorAll('.sxtb-posbtn')).map((b) => b.textContent.trim()),
      sliders: Array.from(document.querySelectorAll('.sxtb .sx-slider label')).map((l) => l.textContent),
      colours: document.querySelectorAll('.sxtb-color').length,
      cancel: !!Array.from(document.querySelectorAll('.sx-modal-foot button')).find((b) => b.textContent === 'Cancel'),
      privacy: /never leaves this device/.test(document.querySelector('.sxtb').textContent),
      dash: /—/.test(document.querySelector('.sx-modal').textContent)
    }));
    h.assert(opts.words === 'HELLO' && opts.fonts >= 6 && opts.more && opts.colours >= 6 && opts.cancel && opts.privacy && !opts.dash, 'options: ' + JSON.stringify(opts));
    h.assert.equal(opts.pos.join('|'), 'Top|Centre|Bottom|Behind the head');
    h.assert(opts.sliders.indexOf('Size') >= 0 && opts.sliders.indexOf('Letter spacing') >= 0, 'size and spacing sliders');
    await page.waitForFunction(() => !document.querySelector('.sxtb-go').disabled, null, { timeout: 120000 });
    h.assert(await page.evaluate(() => document.querySelector('.sxtb-stage').classList.contains('has-subject')), 'subject drawn in front in the preview');
    await page.fill('.sxtb-words', 'WILD');
    await page.locator('.sxtb-font', { hasText: 'Bebas Neue' }).click();
    await page.locator('.sxtb-posbtn', { hasText: 'Bottom' }).click();
    /* drag the words a little */
    const tb = await page.locator('.sxtb-text').boundingBox();
    await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
    await page.mouse.down();
    await page.mouse.move(tb.x + tb.width / 2 + 20, tb.y + tb.height / 2 - 30, { steps: 4 });
    await page.mouse.up();
    if (vp === 'phone') await h.noOverflow(page);
    const before = await page.evaluate(() => window.LEStudio.doc().layers.length);
    await page.click('.sxtb-go');
    await page.waitForFunction(() => document.querySelector('.sx-modal').hidden, null, { timeout: 20000 });
    const r = await page.evaluate(() => {
      const c = window.LEStudio, ls = c.doc().layers;
      const iP = ls.findIndex((l) => l.type === 'image' && !l.cutout), iT = ls.findIndex((l) => l.type === 'text'), iC = ls.findIndex((l) => l.type === 'image' && l.cutout);
      const t = ls[iT] || {};
      return { n: ls.length, order: iP < iT && iT < iC, text: t.text, font: t.font, sel: c.sel()[0] === t.id, low: t.y + t.h / 2 > ls[iP].y + ls[iP].h * 0.5 };
    });
    h.assert.equal(r.n, before + 2, 'adds the text and the cut-out copy');
    h.assert(r.order && r.text === 'WILD' && r.font === 'Bebas Neue' && r.sel && r.low, 'photo, text, subject in order: ' + JSON.stringify(r));
    /* Selecting the text offers Edit text behind; it reopens with the words, Save changes patches in place. */
    const tid = await page.evaluate(() => window.LEStudio.sel()[0]);
    h.assert(await page.evaluate((id) => !!window.LE.studioTextFx.behindPair(id), tid), 'the pair is known');
    await page.evaluate(() => window.LEStudio.cmd('photoTextBehind'));
    await page.waitForSelector('.sx-modal .sxtb-words', { timeout: 20000 });
    h.assert.equal(await page.inputValue('.sxtb-words'), 'WILD');
    h.assert(/Edit text/.test(await page.textContent('.sx-modal-head h2')), 'edit title');
    await page.waitForFunction(() => !document.querySelector('.sxtb-go').disabled, null, { timeout: 20000 });
    await page.fill('.sxtb-words', 'FREE');
    await page.click('.sxtb-go');
    await page.waitForFunction(() => document.querySelector('.sx-modal').hidden, null, { timeout: 20000 });
    const r2 = await page.evaluate((id) => ({ n: window.LEStudio.doc().layers.length, text: window.LEStudio.L(id).text }), tid);
    h.assert.equal(r2.n, before + 2, 'editing adds nothing');
    h.assert.equal(r2.text, 'FREE');
    await page.evaluate(() => window.LEStudio.scene.undo());
    h.assert.equal(await page.evaluate((id) => window.LEStudio.L(id).text, tid), 'WILD', 'one undo takes back the edit');
    h.assert.noErrors(page);
  }
};

cases['Effects → Poster type: chips and toggles write tfx, one undo each'] =async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(browser, base, h, vp);
    const id = await page.evaluate(() => { const c = window.LEStudio; c.newDesign(1080, 1080, 'pt'); const id = c.scene.add({ type: 'text', text: 'SUMMER\nTIME', font: 'Anton', weight: 400, size: 120, x: 100, y: 300, w: 880, h: 300, color: '#111111' }); c.scene.select([id]); return id; });
    await h.openPanel(page, 'effects');
    await page.waitForSelector('#sx-panel-body .sxtf', { timeout: 20000 });
    if (await page.locator('#sx-panel-body .sxtf summary, #sx-panel-body details.le-fold.sxtf').count()) throw new Error('Poster type should be always open, not a fold');
    if (!(await page.locator('#sx-panel-body .sxtf .sxtf-tile img').count())) throw new Error('Poster type tiles should show rendered sample thumbnails');
    await page.locator('#sx-panel-body .sxtf .sxtf-tile[aria-label^="Flag:"]').first().click();
    await page.waitForFunction((id) => { const l = window.LEStudio.L(id); return l.tfx && l.tfx.warp && l.tfx.warp.kind === 'flag'; }, id);
    await page.locator('#sx-panel-body .sxtf .sxtf-tile[aria-label^="Fit to width:"]').first().click();
    await page.waitForFunction((id) => { const l = window.LEStudio.L(id); return l.tfx && l.tfx.stack; }, id);
    const hh = await page.evaluate((id) => window.LEStudio.L(id).h, id);
    h.assert(hh > 300, 'the box grows to the stacked height (' + hh + ')');
    await page.evaluate(() => window.LEStudio.scene.undo());
    const after = await page.evaluate((id) => window.LEStudio.L(id).tfx, id);
    h.assert(after && after.warp && !after.stack, 'one undo takes back one change');
    if (vp === 'phone') await h.noOverflow(page);
    h.assert.noErrors(page);
  }
};

cases['Elements › Campaign kit: components add as editable groups, stickers as graphics'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => window.LEStudio.newDesign(1080, 1350, 'kit'));
  await page.evaluate(() => window.LEStudio.openPanel('elements', { tab: 'campaign' }));
  await page.waitForSelector('#sx-panel-body .pk-page.is-top .sxcp-grid.is-parts .pk-cell', { timeout: 20000 });
  const n = await page.locator('#sx-panel-body .pk-page.is-top .sxcp-grid .pk-cell').count();
  h.assert(n >= 40, 'components and stickers listed: ' + n);
  await page.locator('#sx-panel-body .pk-page.is-top .sxcp-grid.is-parts .pk-cell[data-id="campaign-part:review-light"]').click();
  const d1 = await h.doc(page);
  const grp = d1.layers.find((l) => l.type === 'group');
  h.assert(grp, 'a group');
  const kids = d1.layers.filter((l) => l.groupId === grp.id);
  h.assert(kids.some((l) => l.type === 'text') && kids.some((l) => l.type === 'image' && l.slot) && kids.some((l) => l.type === 'svg'), 'text, an avatar slot and stars: ' + JSON.stringify(d1.layers.map((l) => [l.type, !!l.slot, l.groupId === grp.id])));
  await page.locator('#sx-panel-body .pk-page.is-top .sxcp-grid:not(.is-parts) .pk-cell[data-id="campaign:peace-hand"]').click();
  const d2 = await h.doc(page);
  h.assert(d2.layers.some((l) => l.type === 'svg' && l.assetId === 'campaign:peace-hand'), 'sticker added');
  const found = await page.evaluate(async () => (await window.LEStudioCampaign.search('review', 10)).length);
  h.assert(found >= 3, 'search finds review cards');
  h.assert.noErrors(page);
};

module.exports = cases;

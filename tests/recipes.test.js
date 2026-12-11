'use strict';
/* Recipes (.jerecipe, older files .leworkflow): engine, validator, share links, studio panel, batch and the /recipes/ page. */
const cases = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function enginePage(browser, base, h) {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && window.LE.recipes);
  return page;
}

cases['every built-in recipe validates and applies'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  const r = await page.evaluate(async () => {
    const out = { count: LE.recipes.builtins.length, bad: [], cats: {}, failed: [] };
    LE.recipes.selfCheck().forEach((c) => { if (!c.ok) out.bad.push(c.name + ': ' + c.errors.join('; ')); });
    const src = LE.fit(LE.sample('portrait'), 240);
    for (const wf of LE.recipes.builtins) {
      out.cats[wf.metadata.category] = 1;
      try {
        const res = await LE.recipes.apply(src, wf);
        if (!res.canvas || !res.canvas.width) out.failed.push(wf.metadata.id);
      } catch (e) { out.failed.push(wf.metadata.id + ' ' + e.message); }
    }
    out.ids = new Set(LE.recipes.builtins.map((w) => w.metadata.id)).size;
    return out;
  });
  h.assert(r.count >= 20, 'Expected 20+ built-ins, got ' + r.count);
  h.assert.equal(r.ids, r.count, 'Built-in ids must be unique');
  h.assert(!r.bad.length, 'Invalid built-in: ' + r.bad[0]);
  h.assert(!r.failed.length, 'Failed to apply: ' + r.failed[0]);
  ['portrait', 'product', 'food', 'landscape', 'film', 'bw', 'social', 'document'].forEach((c) => h.assert(r.cats[c], 'No built-in in ' + c));
  h.assert.noErrors(page);
};

cases['new operations change pixels and scale with strength'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  const r = await page.evaluate(async () => {
    const src = LE.fit(LE.sample('scene'), 160);
    const px = (c) => Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d / (a.length / 4); };
    const o = px(src);
    const out = {};
    for (const [op, params] of [['fade', { amount: 40 }], ['clarity', { value: 60 }], ['split-tone', { shadowHue: 200, shadowAmount: 50, highlightHue: 40, highlightAmount: 50, balance: 0 }]]) {
      const res = await LE.applySteps(src, [{ operation: op, parameters: params }]);
      out[op] = diff(o, px(res.canvas));
    }
    const wf = LE.recipes.builtins.find((w) => w.metadata.id === 'vintage-film');
    const lo = await LE.recipes.apply(src, wf, { strength: 20 });
    const hi = await LE.recipes.apply(src, wf, { strength: 100 });
    const zero = await LE.recipes.apply(src, wf, { strength: 0 });
    out.lo = diff(o, px(lo.canvas)); out.hi = diff(o, px(hi.canvas)); out.zero = diff(o, px(zero.canvas));
    return out;
  });
  h.assert(r.fade > 3 && r.clarity > 0.5 && r['split-tone'] > 3, 'New ops had no effect: ' + JSON.stringify(r));
  h.assert(r.hi > r.lo && r.lo > r.zero, 'Strength does not scale: ' + JSON.stringify(r));
  h.assert(r.zero < 1.5, 'Strength 0 should be near identity (grain aside): ' + r.zero);
};

cases['validator rejects bad files and keeps 1.0 files working'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  const r = await page.evaluate(() => {
    const V = (x) => LE.recipes.validate(x);
    const ok = { format: 'localeditor-workflow', version: '1.0', metadata: { name: 'Old' }, steps: [{ operation: 'adjust', parameters: { exposure: 0.2, temperature: 10 } }, { operation: 'filter', parameters: { name: 'film', intensity: 80 } }] };
    const step = (s) => JSON.stringify({ format: 'justedit-recipe', version: '1.0', steps: [s] });
    return {
      old: V(ok).ok && V(ok).workflow.version === '1.0',
      oldString: V(JSON.stringify(ok)).ok,
      newId: V(Object.assign({}, ok, { format: 'justedit-recipe' })).ok && V(ok).workflow.format,
      deep: V(step({ operation: 'contrast', parameters: { value: 1, x: JSON.parse('['.repeat(12) + ']'.repeat(12)) } })).errors[0],
      other: V({ format: 'justedit-design', version: 1, pages: [] }).errors[0],
      v11: V(Object.assign({}, ok, { version: '1.1', steps: [{ operation: 'fade', parameters: { amount: 10 } }] })).workflow.version === '1.1',
      unknownOp: V(step({ operation: 'eval', parameters: {} })).ok,
      range: V(step({ operation: 'exposure', parameters: { value: 5 } })).ok,
      notNumber: V(step({ operation: 'contrast', parameters: { value: '12' } })).ok,
      proto: V('{"format":"justedit-recipe","version":"1.0","steps":[{"operation":"contrast","parameters":{"__proto__":{"x":1},"value":1}}]}').ok,
      ctor: V('{"format":"justedit-recipe","version":"1.0","constructor":{},"steps":[{"operation":"contrast","parameters":{"value":1}}]}').ok,
      prototype: V('{"format":"justedit-recipe","version":"1.0","metadata":{"prototype":1},"steps":[{"operation":"contrast","parameters":{"value":1}}]}').ok,
      script: V({ format: 'justedit-recipe', version: '1.0', metadata: { name: '<script>alert(1)</script>' }, steps: [{ operation: 'contrast', parameters: { value: 1 } }] }).ok,
      jsUrl: V({ format: 'justedit-recipe', version: '1.0', metadata: { description: 'javascript:alert(1)' }, steps: [{ operation: 'contrast', parameters: { value: 1 } }] }).ok,
      handler: V(step({ operation: 'text', parameters: { text: '<img src=x onerror=alert(1)>' } })).ok,
      badColor: V(step({ operation: 'border', parameters: { color: 'url(http://x)' } })).ok,
      big: V('{"format":"justedit-recipe","version":"1.0","pad":"' + 'x'.repeat(2100000) + '","steps":[]}').ok,
      newer: V(Object.assign({}, ok, { version: '3.0' })).errors[0],
      noSteps: V({ format: 'justedit-recipe', version: '1.0', steps: [] }).ok,
      tooMany: V({ format: 'justedit-recipe', version: '1.0', steps: Array.from({ length: 41 }, () => ({ operation: 'contrast', parameters: { value: 1 } })) }).ok,
      notJson: V('{nope').ok,
      wrongFormat: V({ format: 'something', version: '1.0', steps: [{ operation: 'contrast', parameters: { value: 1 } }] }).ok,
      unknownParam: V(step({ operation: 'contrast', parameters: { value: 1, zap: 2 } }))
    };
  });
  h.assert(r.old && r.oldString, 'A 1.0 file should still validate');
  h.assert.equal(r.newId, 'justedit-recipe', 'both ids are read and the new one is written');
  h.assert(/nested too deeply/.test(r.deep), 'deep nesting refused: ' + r.deep);
  h.assert(/something else \(Design file\)/.test(r.other), 'another kind of file is named: ' + r.other);
  h.assert(r.v11, 'Files using fade should be written as 1.1');
  ['unknownOp', 'range', 'notNumber', 'proto', 'ctor', 'prototype', 'script', 'jsUrl', 'handler', 'badColor', 'big', 'noSteps', 'tooMany', 'notJson', 'wrongFormat'].forEach((k) => h.assert(r[k] === false, k + ' should be rejected'));
  h.assert(/newer/.test(r.newer), 'A version above 2 should ask for a newer app (2.0 is read since recipes 2.0: tests/recipes-v2.test.js)');
  h.assert(r.unknownParam.ok && r.unknownParam.warnings.length === 1 && !('zap' in r.unknownParam.workflow.steps[0].parameters), 'Unknown parameters are dropped with a warning');
};

cases['recipe files: the old name and id still open on the recipes page and in batch edit; every download has the new name and id'] = async ({ browser, base, h }) => {
  const recipe = (format, name) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify({ format, version: '1.0', metadata: { id: 'from-a-friend', name: 'From a friend' }, steps: [{ operation: 'contrast', parameters: { value: 12 } }] })) });
  const page = await enginePage(browser, base, h);
  for (const f of [recipe('localeditor-workflow', 'friend.leworkflow'), recipe('justedit-recipe', 'friend.jerecipe')]) {
    await page.evaluate(() => { window.LERecipesPage.state.look = null; });
    await page.setInputFiles('#rx-import-file', f);
    await page.waitForFunction(() => { const s = window.LERecipesPage.state; return s.look && s.look.metadata.name === 'From a friend' && s.mode === 'import'; }, null, { timeout: 15000 });
    await page.evaluate(() => window.LERecipesPage.setTab('save'));
    const dl = await h.capture(page, () => page.click('#rx-file-dl'));
    h.assert.equal(dl.name, 'from-a-friend.jerecipe', 'from ' + f.name);
    h.assert.equal(JSON.parse(dl.buf.toString('utf8')).format, 'justedit-recipe', 'new id from ' + f.name);
  }
  h.assert.noErrors(page);
};

cases['share links round-trip and reject tampering'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const wf of LE.recipes.builtins.slice(0, 6)) {
      const link = await LE.recipes.encodeLink(wf);
      const back = await LE.recipes.decodeLink(link.url);
      if (!back.ok || JSON.stringify(back.workflow) !== JSON.stringify(wf)) out.mismatch = wf.metadata.id;
      out.max = Math.max(out.max || 0, link.url.length);
      out.compressed = link.compressed;
    }
    const plain = await LE.recipes.encodeLink(LE.recipes.builtins[0], { compress: false });
    out.plain = (await LE.recipes.decodeLink(plain.fragment)).ok && plain.payload[0] === 'j';
    const link = await LE.recipes.encodeLink(LE.recipes.builtins[0]);
    const p = link.payload;
    out.flip = (await LE.recipes.decodeLink('#r=' + p.slice(0, 20) + (p[20] === 'A' ? 'B' : 'A') + p.slice(21))).ok;
    out.cut = (await LE.recipes.decodeLink('#r=' + p.slice(0, p.length - 30))).ok;
    out.junk = (await LE.recipes.decodeLink('#r=zzzz')).ok;
    out.tag = (await LE.recipes.decodeLink('#r=q' + p.slice(1))).ok;
    const evil = { format: 'justedit-recipe', version: '1.0', steps: [{ operation: 'exec', parameters: {} }] };
    const bytes = new TextEncoder().encode(JSON.stringify(evil));
    const b64 = btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    out.evil = (await LE.recipes.decodeLink('#r=j' + b64)).ok;
    const long = 'j' + 'A'.repeat(7000);
    out.long = (await LE.recipes.decodeLink('#r=' + long)).ok;
    return out;
  });
  h.assert(!r.mismatch, 'Round trip changed ' + r.mismatch);
  h.assert(r.compressed, 'Chromium should use CompressionStream');
  h.assert(r.plain, 'Plain (uncompressed) links should decode');
  h.assert(r.max < 2000, 'Links should stay short, got ' + r.max);
  ['flip', 'cut', 'junk', 'tag', 'evil', 'long'].forEach((k) => h.assert(r[k] === false, 'Tampered link accepted: ' + k));
};

cases['save look, edit, export and import round trip'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['recipes']);
  const r = await page.evaluate(async () => {
    const S = window.LEStudio;
    const img = S.targetImage();
    S.patch(img.id, { adjust: { exposure: 0.2, contrast: 14, warmth: 10, fade: 12, splitShadowAmount: 20, splitShadowHue: 200 }, filter: { name: 'film', intensity: 60 } });
    S.openPanel('recipes');
    await new Promise((r) => setTimeout(r, 300));
    [...document.querySelectorAll('.sxr-foot button')].find((b) => /Save this look/.test(b.textContent)).click();
    await new Promise((r) => setTimeout(r, 300));
    const name = document.querySelector('.sxr-form input');
    name.value = 'Test Look'; name.dispatchEvent(new Event('input'));
    const steps = [...document.querySelectorAll('.sxr-step')].map((li) => li.querySelector('b').textContent);
    // turn off the first step, move the last one up with the accessible control
    const first = document.querySelector('.sxr-step input[type=checkbox]');
    first.checked = false; first.dispatchEvent(new Event('change'));
    const rows = document.querySelectorAll('.sxr-step');
    rows[rows.length - 1].querySelector('.sxr-step-main').click();
    await new Promise((r) => setTimeout(r, 100));
    const last = document.querySelectorAll('.sxr-step')[rows.length - 1];
    last.querySelector('.sxr-up').click();
    const order = [...document.querySelectorAll('.sxr-step')].map((li) => li.querySelector('b').textContent);
    // add a step from the list
    const sel = document.querySelector('.sxr-add select');
    sel.value = 'grain'; sel.dispatchEvent(new Event('change'));
    [...document.querySelectorAll('.sxr-edit-actions button')].find((b) => /Save/.test(b.textContent)).click();
    await new Promise((r) => setTimeout(r, 300));
    const saved = LE.userRecipes.all().find((w) => w.metadata.name === 'Test Look');
    const text = LE.recipes.stringify(saved);
    const back = LE.recipes.validate(text);
    const link = await LE.recipes.encodeLink(saved);
    const fromLink = await LE.recipes.decodeLink(link.url);
    return { steps, order, saved: !!saved, firstOff: saved && saved.steps[0].enabled === false, hasGrain: saved && saved.steps.some((s) => s.operation === 'grain'),
      identical: back.ok && JSON.stringify(back.workflow) === JSON.stringify(saved), linkIdentical: fromLink.ok && JSON.stringify(fromLink.workflow) === JSON.stringify(saved),
      ops: saved && saved.steps.map((s) => s.operation) };
  });
  h.assert(r.saved, 'Recipe was not saved');
  h.assert(r.steps.length >= 5, 'Look should become several steps: ' + r.steps.join(','));
  h.assert(r.order[r.order.length - 2] === r.steps[r.steps.length - 1], 'Up did not move the step');
  h.assert(r.firstOff, 'Toggled step should be off');
  h.assert(r.hasGrain, 'Added step missing');
  h.assert(r.identical, 'Export → import changed the recipe');
  h.assert(r.linkIdentical, 'Link round trip changed the recipe');
  h.assert(r.ops.indexOf('fade') >= 0 && r.ops.indexOf('split-tone') >= 0 && r.ops.indexOf('filter') >= 0, 'Captured ops: ' + r.ops);
  h.assert.noErrors(page);
};

['desktop', 'phone'].forEach((vp) => {
  cases['studio apply, strength, remove and undo (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await h.studioWithSample(browser, base, vp);
    await h.need(page, ['recipes']);
    /* On a phone, edit panels open at peek (spec §10); the person pulls the sheet up to reach the looks. */
    const sheet = vp === 'phone' ? { sheet: 'full' } : null;
    await h.openPanel(page, 'recipes', sheet);
    await page.waitForFunction(() => document.querySelectorAll('.sxr-card.has-art').length >= 4, null, { timeout: 15000 });
    const before = await h.doc(page);
    const img0 = before.layers.find((l) => l.type === 'image');
    await page.click('.sxr-card[data-id="golden-hour"] .sxr-card-main');
    await wait(300);
    let d = await h.doc(page);
    let img = d.layers.find((l) => l.id === img0.id);
    h.assert(img.adjust.recipe && img.adjust.recipe.id === 'golden-hour', 'Recipe marker missing');
    h.assert(img.adjust.warmth > 0, 'Warmth not applied');
    const warm1 = img.adjust.warmth;
    // strength slider on the applied card
    await page.evaluate(() => { const s = document.querySelector('.sxr-applied input[type=range]'); s.value = 30; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
    await wait(200);
    d = await h.doc(page);
    img = d.layers.find((l) => l.id === img0.id);
    h.assert(img.adjust.warmth < warm1 && img.adjust.recipe.strength === 30, 'Strength did not lower the look');
    // apply + strength is one undo step
    await page.evaluate(() => window.LEStudio.cmd('undo'));
    await wait(200);
    d = await h.doc(page);
    img = d.layers.find((l) => l.id === img0.id);
    h.assert(!img.adjust.recipe && !img.adjust.warmth, 'Undo should remove the whole recipe in one step');
    await page.evaluate(() => window.LEStudio.cmd('redo'));
    // a manual edit survives Remove
    await page.evaluate((id) => { const S = window.LEStudio; const l = S.L(id); S.patch(id, { adjust: Object.assign({}, l.adjust, { contrast: (l.adjust.contrast || 0) + 5 }) }); }, img0.id);
    await h.openPanel(page, 'recipes', sheet);
    await wait(500);
    await page.click('.sxr-applied button:has-text("Remove")');
    await wait(200);
    d = await h.doc(page);
    img = d.layers.find((l) => l.id === img0.id);
    h.assert(!img.adjust.recipe && !img.adjust.warmth && !img.adjust.splitHighlightAmount, 'Remove left recipe values: ' + JSON.stringify(img.adjust));
    h.assert(Math.abs((img.adjust.contrast || 0) - 5) < 0.01, 'Manual edit lost on Remove');
    h.assert(await h.noOverflow(page), 'Studio scrolls sideways');
    h.assert.noErrors(page);
  };
});

cases['batch from a recipe card opens batch edit on that recipe and makes a zip with every photo'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['recipes', 'batch']);
  await h.openPanel(page, 'recipes');
  await page.click('.sxr-card[data-id="noir"] .sxr-more');
  await page.click('.sxr-menu-item:has-text("many photos")');
  await page.waitForFunction(() => window.LEStudioBatch && window.LEStudioBatch.isOpen(), null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const files = [];
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('canvas'); c.width = 120 + i; c.height = 80;
      c.getContext('2d').fillStyle = 'hsl(' + i * 60 + ',70%,50%)'; c.getContext('2d').fillRect(0, 0, c.width, c.height);
      files.push(new File([await new Promise((res) => c.toBlob(res, 'image/png'))], 'shot-' + i + '.png', { type: 'image/png' }));
    }
    files.push(new File(['broken'], 'broken.jpg', { type: 'image/jpeg' }));
    window.LEStudio.S.onBatchFiles(files);
    const B = window.LEStudioBatch;
    B.step(1); B.step(2);
    const job = await B.apply();
    return { source: B.state().source, done: job.done, failed: job.failed };
  });
  h.assert.equal(r.source, 'r:noir', 'Batch should open on the chosen recipe');
  h.assert.equal(r.failed, 1, 'The broken file should be skipped');
  await page.evaluate(() => window.LEStudioBatch.step(4));
  const zip = await h.capture(page, () => page.click('.bw-next'));
  const bytes = zip.buf;
  const eocd = bytes.length - 22;
  h.assert(bytes.readUInt32LE(eocd) === 0x06054b50, 'Zip end record missing');
  h.assert.equal(bytes.readUInt16LE(eocd + 10), 5, 'Zip entries');
  h.assert(/\.zip$/.test(zip.name), 'Download is not a zip');
  h.assert.noErrors(page);
};

/* The recipe studio is a full-screen editor (assets/js/le-recipes-ui.js): photo on a canvas, panel tabs, compare. */
async function studioWithSample(browser, base, h, vp) {
  const page = await h.open(browser, base, '/recipes/studio/', vp);
  await page.waitForFunction(() => window.LERecipesPage && document.querySelector('.rx-sample'));
  h.assert(await page.isVisible('.rx-dropzone'), 'The empty state offers a drop zone');
  await page.click('.rx-sample');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle(), null, { timeout: 20000 });
  return page;
}
async function pickLook(page, id) {
  await page.evaluate((id) => window.LERecipesPage.chooseLook(window.LE.recipes.find(id), 'builtin'), id);
  await page.waitForFunction(() => window.LERecipesPage.idle(), null, { timeout: 30000 });
  await wait(150);
}
function differs(page) {
  return page.evaluate(() => { const a = document.querySelector('#rx-compare canvas.is-after'), b = document.querySelector('#rx-compare canvas.is-before'); return a.width > 0 && a.width === b.width && a.toDataURL() !== b.toDataURL(); });
}

['desktop', 'phone', 'small'].forEach((vp) => {
  cases['/recipes/studio/ renders looks on the photo (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await studioWithSample(browser, base, h, vp);
    /* Phones: opening a photo brings the Looks sheet up by itself. */
    if (vp !== 'desktop') h.assert(await page.evaluate(() => document.body.classList.contains('rx-sheet-on') && document.querySelector('.rx-tab[aria-selected="true"]').dataset.tab === 'looks'), 'the Looks sheet opens with the photo');
    await page.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready').length >= 4, null, { timeout: 25000 });
    h.assert(await page.evaluate(() => ![...document.querySelectorAll('#rx-looks .rx-tile img')].some((i) => i.getAttribute('src') && i.complete && !i.naturalWidth)), 'No broken thumbnails');
    await page.click('#rx-looks .rx-tile[data-id]');
    await page.waitForFunction(() => window.LERecipesPage.state.look && window.LERecipesPage.idle(), null, { timeout: 20000 });
    h.assert(await differs(page), 'The chosen look changes the photo');
    h.assert(await h.noOverflow(page), 'Page scrolls sideways');
    h.assert.noErrors(page);
  };
});

cases['/recipes/studio/ compare keeps working after switching to an Expert look (desktop)'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'desktop');
  for (const id of ['teal-orange', 'x-teal-orange', 'golden-hour', 'x-noir']) {
    await pickLook(page, id);
    h.assert(await differs(page), 'After differs from before for ' + id + ' (Expert looks are drawn by the effect renderer)');
  }
  await page.click('#rx-compare-btn');
  const box = await page.$eval('#rx-compare', (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  await page.mouse.move(box.x + box.w * 0.5, box.y + box.h * 0.7);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w * 0.25, box.y + box.h * 0.7, { steps: 5 });
  await page.mouse.up();
  const split = parseFloat(await page.$eval('#rx-compare', (e) => e.style.getPropertyValue('--split')));
  h.assert(Math.abs(split - 25) < 2, 'Dragging on the picture moves the split to 25%, got ' + split);
  await page.focus('#rx-split-range');
  await page.keyboard.press('ArrowRight');
  const key = parseFloat(await page.$eval('#rx-compare', (e) => e.style.getPropertyValue('--split')));
  h.assert(key > split, 'Arrow keys move the split');
  /* Switching looks keeps the split view and its position. */
  await pickLook(page, 'x-filmic-fade');
  h.assert.equal(await page.$eval('#rx-compare', (e) => e.dataset.view), 'split', 'still split after a switch');
  h.assert(await differs(page), 'Expert look drawn after a switch in split view');
  /* Hold for original */
  const hold = await page.$('#rx-hold');
  const hb = await hold.boundingBox();
  await page.mouse.move(hb.x + 10, hb.y + 10);
  await page.mouse.down();
  h.assert(await page.$eval('#rx-compare', (e) => e.classList.contains('is-holding')), 'Holding shows the original');
  await page.mouse.up();
  h.assert(!(await page.$eval('#rx-compare', (e) => e.classList.contains('is-holding'))), 'Releasing shows the result');
  h.assert.noErrors(page);
};

cases['/recipes/studio/ phone: tabs at the bottom edge, sheet, hold to compare after an Expert look'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'phone');
  const vh = await page.evaluate(() => innerHeight);
  const tabs = await page.$eval('.rx-tabs', (e) => { const b = e.getBoundingClientRect(); return { bottom: b.bottom, h: b.height }; });
  h.assert(Math.abs(tabs.bottom - vh) < 2, 'The tab bar sits on the bottom edge: ' + tabs.bottom + ' of ' + vh);
  const small = await page.$$eval('.rx-tab, #rx-download, #rx-undo, #rx-hold', (n) => n.filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.height < 40 || b.width < 40); }).length);
  h.assert.equal(small, 0, 'Touch targets are at least 40 px');
  await page.tap('.rx-tab[data-tab="adjust"]');
  h.assert(await page.isVisible('#rx-panel'), 'A tab opens the sheet');
  const sheet = await page.$eval('#rx-panel', (e) => e.getBoundingClientRect().bottom);
  h.assert(Math.abs(sheet - (vh - tabs.h)) < 2, 'The sheet reaches the tab bar');
  await pickLook(page, 'x-noir');
  h.assert(await differs(page), 'Expert look drawn on a phone');
  /* Pull the sheet down by its handle to close it. */
  const g = await (await page.$('#rx-grab')).boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, g.y + 200, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.body.classList.contains('rx-sheet-on'), null, { timeout: 3000 }).catch(() => {});   /* it slides out first */
  h.assert(!(await page.isVisible('#rx-panel')), 'Pulling the sheet down closes it');
  await wait(300);
  const box = await (await page.$('#rx-compare')).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
  await wait(400);
  h.assert(await page.$eval('#rx-compare', (e) => e.classList.contains('is-holding')), 'Touch and hold on the photo shows the original');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(100);
  h.assert(!(await page.$eval('#rx-compare', (e) => e.classList.contains('is-holding'))), 'Lifting the finger shows the result');
  h.assert(await h.noOverflow(page), 'Page scrolls sideways');
  h.assert.noErrors(page);
};

cases['/recipes/studio/ adjust, steps, undo and save'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'desktop');
  await pickLook(page, 'golden-hour');
  const n0 = await page.evaluate(() => window.LERecipesPage.state.rows.length);
  await page.click('.rx-tab[data-tab="adjust"]');
  await page.$eval('#rx-a-contrast', (e) => { e.value = '30'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => window.LERecipesPage.idle());
  h.assert(await page.evaluate(() => window.LERecipesPage.current().steps.some((s) => s.operation === 'adjust' && s.parameters.contrast === 30)), 'Adjust adds an adjust step');
  await page.click('[data-reset="contrast"]');
  h.assert(await page.evaluate(() => !window.LERecipesPage.current().steps.some((s) => s.operation === 'adjust')), 'Reset clears the slider');
  await page.click('#rx-undo');
  h.assert(await page.evaluate(() => window.LERecipesPage.current().steps.some((s) => s.operation === 'adjust')), 'Undo brings the adjustment back');
  await page.dblclick('#rx-a-contrast');
  h.assert(await page.evaluate(() => !window.LERecipesPage.current().steps.some((s) => s.operation === 'adjust')), 'Double-click resets the slider');
  await page.click('#rx-undo');
  await page.click('.rx-tab[data-tab="crop"]');
  await page.click('#rx-rot-r');
  await page.click('#rx-aspects [data-aspect="square"]');
  await page.waitForFunction(() => window.LERecipesPage.idle());
  const sq = await page.$eval('#rx-compare canvas.is-after', (c) => [c.width, c.height]);
  h.assert.equal(sq[0], sq[1], 'Square crop');
  await page.click('.rx-tab[data-tab="steps"]');
  const first = await page.$eval('#rx-steps .rx-step[data-i="0"] b', (e) => e.textContent);
  await page.click('#rx-steps .rx-step[data-i="0"] .rx-down');
  h.assert.equal(await page.$eval('#rx-steps .rx-step[data-i="1"] b', (e) => e.textContent), first, 'Move down reorders');
  await page.click('#rx-steps .rx-step[data-i="0"] .rx-del');
  h.assert.equal(await page.evaluate(() => window.LERecipesPage.state.rows.length), n0 - 1, 'Remove deletes a step');
  await page.keyboard.press('Control+z');
  h.assert.equal(await page.evaluate(() => window.LERecipesPage.state.rows.length), n0, 'Ctrl+Z restores it');
  await page.click('.rx-tab[data-tab="save"]');
  await page.fill('#rx-name', 'My golden test');
  await page.click('#rx-save');
  const saved = await page.evaluate(() => window.LE.userRecipes.all().find((w) => w.metadata.name === 'My golden test'));
  h.assert(saved && saved.steps.some((s) => s.operation === 'rotate') && saved.steps.some((s) => s.operation === 'crop'), 'Saved with crop and rotation');
  const dl = await h.capture(page, () => page.click('#rx-file-dl'));
  h.assert(/\.jerecipe$/.test(dl.name) && JSON.parse(dl.buf.toString('utf8')).steps.length === saved.steps.length, 'Recipe file downloads');
  await page.click('#rx-download');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  const photo = await h.capture(page, () => page.click('#rx-dl-go'));
  h.assert(/\.jpg$/.test(photo.name) && photo.buf.length > 1000, 'Photo downloads: ' + photo.name);
  h.assert.noErrors(page);
};

cases['/recipes/studio/ batch applies the recipe to many photos'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'desktop');
  await pickLook(page, 'x-teal-orange');
  const imgs = await page.evaluate(async () => {
    const one = (w, hh, col) => new Promise((r) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, w, hh); x.fillStyle = '#fff'; x.fillRect(4, 4, w / 3, hh / 3); c.toBlob((b) => b.arrayBuffer().then((a) => r(Array.from(new Uint8Array(a)))), 'image/png'); });
    return [await one(3000, 1200, '#3a6'), await one(40, 90, '#a36'), await one(800, 800, '#36a')];
  });
  await page.click('.rx-tab[data-tab="batch"]');
  await page.setInputFiles('#rx-batch-files', imgs.map((b, i) => ({ name: 'p' + i + '.png', mimeType: 'image/png', buffer: Buffer.from(b) })));
  const dl = await h.capture(page, () => page.click('#rx-batch-go'));
  h.assert(/\.zip$/.test(dl.name), 'Batch gives a zip: ' + dl.name);
  h.assert(/3 photos are ready/.test(await page.textContent('#rx-batch-progress')), 'Progress reports the count');
  h.assert.noErrors(page);
};

cases['/recipes/studio/ opens a #r= share link and saves it'] = async ({ browser, base, h }) => {
  const page = await enginePage(browser, base, h);
  const url = await page.evaluate(async () => {
    const wf = JSON.parse(JSON.stringify(LE.recipes.builtins.find((w) => w.metadata.id === 'pastel-dream')));
    wf.metadata.id = 'friends-pastel'; wf.metadata.name = 'Friend’s Pastel'; wf.metadata.author = 'Sam';
    return (await LE.recipes.encodeLink(wf)).url;
  });
  const p2 = await h.open(browser, base, '/recipes/studio/' + url.slice(url.indexOf('#')), 'phone');
  await p2.waitForSelector('#rx-shared:not([hidden]) #rx-shared-save');
  await p2.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.state.mode === 'shared' && window.LERecipesPage.idle(), null, { timeout: 20000 });
  h.assert(/Friend’s Pastel/.test(await p2.textContent('#rx-title')), 'Shared recipe not shown');
  h.assert(await differs(p2), 'The shared look is drawn on a sample photo');
  await p2.click('#rx-shared-save');
  await wait(200);
  h.assert(await p2.evaluate(() => !!LE.userRecipes.get('friends-pastel')), 'Shared recipe not saved');
  h.assert(await h.noOverflow(p2), 'Page scrolls sideways');
  h.assert.noErrors(p2);
  const bad = await h.open(browser, base, '/recipes/#r=zAAAAgarbage', 'desktop');
  await bad.waitForSelector('#rx-shared.is-bad');
  h.assert(await bad.evaluate(() => !window.LERecipesPage.state.look), 'A broken link must not open a recipe');
  h.assert.noErrors(bad);
};

/* ---------- Look cards, the working overlay and the Download panel (December 2026) ---------- */
/* Width and height of a JPEG (SOF marker) or a PNG (IHDR). */
function imageSize(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let o = 2;
    while (o < buf.length) {
      if (buf[o] !== 0xFF) { o++; continue; }
      const m = buf[o + 1], len = buf.readUInt16BE(o + 2);
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { type: 'jpeg', w: buf.readUInt16BE(o + 7), h: buf.readUInt16BE(o + 5) };
      o += 2 + len;
    }
  }
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return { type: 'webp' };
  return { type: 'unknown' };
}
/* A look card: how far its picture is from the original (which the Original button puts in the card). */
async function cardInfo(page, id) {
  await page.waitForSelector('#rx-looks .rx-tile.is-ready[data-id="' + id + '"]');
  await page.evaluate((id) => document.querySelector('#rx-looks .rx-tile[data-id="' + id + '"]').parentNode.querySelector('.rx-orig').click(), id);
  await page.waitForFunction((id) => { const i = document.querySelector('#rx-looks .rx-tile[data-id="' + id + '"] img.is-before'); return i && i.naturalWidth > 0; }, id);
  await page.evaluate((id) => document.querySelector('#rx-looks .rx-tile[data-id="' + id + '"]').parentNode.querySelector('.rx-orig').click(), id);
  return page.evaluate((id) => {
    const t = document.querySelector('#rx-looks .rx-tile[data-id="' + id + '"]');
    const a = t.querySelector('img.is-before'), b = t.querySelector('img.is-after');
    const read = (img) => { const c = document.createElement('canvas'); c.width = 120; c.height = 90; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 120, 90); return x.getImageData(0, 0, 120, 90).data; };
    const da = read(a), db = read(b);
    let diff = 0, n = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 120; x++) { const i = (y * 120 + x) * 4; diff += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); n++; }
    const r = t.querySelector('.rx-tile-art').getBoundingClientRect();
    const clip = getComputedStyle(b).clipPath;
    return { diff: diff / n / 3, width: r.width, clip, pic: t.querySelector('.rx-tile-art').textContent.trim(), name: t.querySelector('.rx-tile-name').textContent, group: t.querySelector('.rx-tile-g').textContent, a: a.src, b: b.src };
  }, id);
}

cases['/recipes/studio/ look cards are large pictures of the finished look, with and without a photo'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage && document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 4, null, { timeout: 30000 });
  /* No photo: the sample photos, a different one from card to card. */
  const pics = await page.$$eval('#rx-looks .rx-tile.is-ready[data-id]', (t) => t.slice(0, 4).map((e) => e._sample));
  h.assert(new Set(pics).size >= 3, 'cards rotate the sample photos: ' + pics.length);
  h.assert.equal(await page.$$eval('#rx-looks .rx-tile img.is-before, #rx-looks .rx-tile-line, #rx-looks button button', (x) => x.length), 0, 'no before picture, no split line, no nested buttons');
  h.assert.equal(await page.$$eval('#rx-looks .rx-tile', (t) => Math.max(...t.map((e) => e.querySelectorAll('img').length))), 1, 'one picture a card');
  const s = await cardInfo(page, 'teal-dream');
  h.assert(s.width >= 150, 'a card is at least 150 px wide on desktop: ' + s.width);
  h.assert(!/Before|After/.test(s.pic), 'no Before and After tags on a card: ' + s.pic);
  h.assert.equal(s.clip, 'none', 'the look covers the whole picture');
  h.assert(s.a !== s.b && s.diff > 4, 'the card shows the look, not the original: ' + s.diff.toFixed(1));
  h.assert(s.name === 'Teal Dream' && s.group.length > 1, 'name and group under the card: ' + s.name + ' / ' + s.group);
  /* With a photo: every card is drawn from it. */
  await page.click('.rx-sample');
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 4, null, { timeout: 30000 });
  const s2 = await cardInfo(page, 'teal-dream');
  h.assert(s2.diff > 4, 'the photo card shows the look: ' + s2.diff.toFixed(1));
  h.assert.equal(s2.a, await page.$eval('#rx-looks .rx-tile.is-none img', (i) => i.src), 'every card\'s original is the Original card\'s picture');
  /* Phone: two cards per row. */
  const ph = await studioWithSample(browser, base, h, 'phone');
  if (!(await ph.evaluate(() => document.body.classList.contains('rx-sheet-on')))) await ph.click('.rx-tab[data-tab="looks"]');
  await ph.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 2, null, { timeout: 30000 });
  const tops = await ph.$$eval('#rx-looks .rx-tile', (t) => t.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top)));
  h.assert(tops[0] === tops[1] && tops[2] > tops[1], 'two cards per row on a phone: ' + tops);
  h.assert(await ph.evaluate(() => !document.querySelector('#rx-looks img.is-before') && [...document.querySelectorAll('#rx-looks .rx-orig')].every((b) => !b.getClientRects().length)), 'a phone card has no before and no button on the picture');
  h.assert.noErrors(page);
  h.assert.noErrors(ph);
};

cases['/recipes/studio/ desktop: a card\'s Original button shows the original (hold, click, keyboard) and never applies the look'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'desktop');
  await page.waitForSelector('#rx-looks .rx-tile.is-ready[data-id]');
  const before = await page.evaluate(() => window.LERecipesPage.state.look && window.LERecipesPage.state.look.metadata.id);
  const id = await page.evaluate(() => [...document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]')].find((t) => t.getAttribute('aria-pressed') !== 'true').dataset.id);
  const card = '#rx-looks .rx-card:has(> .rx-tile[data-id="' + id + '"])', orig = card + ' .rx-orig';
  const shows = (v) => page.waitForFunction(([c, v]) => { const i = document.querySelector(c + ' img.is-before'); return i ? i.naturalWidth > 0 && getComputedStyle(i).opacity === (v ? '1' : '0') : !v; }, [card, v], { timeout: 8000 });
  h.assert.equal(await page.$eval(orig, (b) => getComputedStyle(b).opacity), '0', 'quiet until the card is hovered');
  await page.hover(card);
  await page.waitForFunction((o) => getComputedStyle(document.querySelector(o)).opacity === '1', orig);
  const r = await page.locator(orig).boundingBox(), art = await page.locator(card + ' .rx-tile-art').boundingBox();
  h.assert(r.height >= 28 && r.x >= art.x && r.x + r.width <= art.x + art.width && r.y + r.height <= art.y + art.height, 'a 28 px button inside the picture: ' + JSON.stringify([r, art]));
  h.assert(/^Show original/.test(await page.getAttribute(orig, 'aria-label')), 'its name is Show original');
  await page.hover(orig);
  await page.mouse.down(); await shows(true); await wait(450);
  await page.mouse.up(); await shows(false);
  await page.click(orig); await shows(true);
  await page.mouse.move(5, 5); await wait(250); await shows(true);
  await page.click(orig); await shows(false);
  await page.focus(card + ' .rx-tile'); await page.keyboard.press('Tab');
  h.assert(await page.evaluate((o) => document.activeElement === document.querySelector(o), orig), 'Tab goes from the card to its button');
  await page.keyboard.press('Enter'); await shows(true);
  await page.keyboard.press('Space'); await shows(false);
  h.assert.equal(await page.evaluate(() => window.LERecipesPage.state.look && window.LERecipesPage.state.look.metadata.id), before, 'the look was not applied');
  /* Picking the card while its original shows goes back to the look. */
  await page.keyboard.press('Enter'); await shows(true);
  await page.click(card + ' .rx-tile'); await shows(false);
  await page.waitForFunction((id) => window.LERecipesPage.idle() && window.LERecipesPage.state.look && window.LERecipesPage.state.look.metadata.id === id, id, { timeout: 30000 });
  h.assert.noErrors(page);
};

cases['/recipes/studio/ the working overlay shows while a look renders and leaves nothing behind'] = async ({ browser, base, h }) => {
  const page = await studioWithSample(browser, base, h, 'desktop');
  h.assert(!(await page.evaluate(() => !!window.LE.aiShimmer)), 'the older overlay is not loaded');
  /* The page's own overlay is the shared wave now (assets/js/le-orb.js, docs/FEEDBACK.md). Watch every one put on the page. */
  await page.evaluate(() => new Promise((ok) => LE.fb.kit(ok)));
  await page.evaluate(() => {
    window.__wv = { attached: 0, shown: 0 };
    const real = LE.wave;
    LE.wave = Object.assign(function (t, o) { window.__wv.attached++; return real(t, Object.assign({}, o, { delay: 0 })); }, real);
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains('le-wave')) window.__wv.shown++; }))).observe(document.body, { childList: true, subtree: true });
  });
  /* The older canvas overlay stays in the tree for pages without le-feedback.js; it is checked directly below. */
  await page.evaluate(() => new Promise((ok) => { const s = document.createElement('script'); s.src = '../../assets/js/le-ai-shimmer.js'; s.onload = ok; document.head.appendChild(s); }));
  await page.evaluate(() => {
    window.__shim = { attached: 0, shown: 0 };
    const real = LE.aiShimmer.attach;
    LE.aiShimmer.attach = function (t, o) { window.__shim.attached++; return real(t, Object.assign({}, o, { delay: 0 })); };
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.hasAttribute('data-le-shimmer')) window.__shim.shown++; }))).observe(document.body, { childList: true, subtree: true });
  });
  await pickLook(page, 'x-noir');
  await wait(400);
  await wait(900);
  const r = await page.evaluate(() => ({ attached: window.__wv.attached, shown: window.__wv.shown, left: document.querySelectorAll('[data-le-shimmer], .le-shim-cv, .le-wave, .le-wave-pill').length, live: LE.aiShimmer.count() }));
  h.assert(r.attached >= 1 && r.shown >= 1, 'an overlay was attached during the render: ' + JSON.stringify(r));
  h.assert(r.left === 0 && r.live === 0, 'no overlay or canvas is left after: ' + JSON.stringify(r));
  /* Directly: a canvas over the photo while it runs, the pill text, gone after stop(). */
  const d = await page.evaluate(async () => {
    const hd = LE.aiShimmer.attach(document.getElementById('rx-compare'), { text: 'Applying the look on this device' });
    hd.setProgress(0.4);
    await new Promise((r) => setTimeout(r, 500));
    const on = document.querySelector('#rx-compare .le-shim.is-on canvas') ? 1 : 0;
    const pill = (document.querySelector('#rx-compare .le-shim-pill') || {}).textContent;
    const st = LE.aiShimmer.stats();
    hd.stop();
    await new Promise((r) => setTimeout(r, 400));
    return { on, pill, frames: st.frames, avg: st.avg, left: document.querySelectorAll('[data-le-shimmer]').length };
  });
  h.assert(d.on === 1 && d.frames > 3, 'the overlay draws: ' + JSON.stringify(d));
  h.assert(/on this device… 40%$/.test(d.pill), 'progress in the pill: ' + d.pill);
  h.assert(d.avg < 4, 'a frame costs little: ' + d.avg.toFixed(2) + ' ms');
  h.assert.equal(d.left, 0, 'stop() removes the overlay');
  h.assert.noErrors(page);
};

cases['/recipes/studio/ Download panel: formats, quality and size, size presets, camera details, file name'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage);
  /* A 2400 x 1600 JPEG photo with a camera details (Exif) block. */
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1600;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 2400, 1600); g.addColorStop(0, '#c63'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, 2400, 1600);
    for (let i = 0; i < 400; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,50%)'; x.fillRect((i * 97) % 2400, (i * 53) % 1600, 40, 40); }
    const jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
    const tiff = [0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00].concat(tiff), len = body.length + 2;
    const app1 = [0xFF, 0xE1, len >> 8, len & 255].concat(body);
    const out = new Uint8Array(jpg.length + app1.length); out.set(jpg.slice(0, 2)); out.set(app1, 2); out.set(jpg.slice(2), 2 + app1.length);
    await LERecipesPage.usePhoto(new File([out], 'beach.jpg', { type: 'image/jpeg' }));
  });
  await page.waitForFunction(() => window.LERecipesPage.idle(), null, { timeout: 20000 });
  await pickLook(page, 'teal-dream');
  await page.click('#rx-download');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  /* Formats: exactly the ones this browser can write. */
  const offered = await page.$$eval('#rx-dl-fmt button', (b) => b.map((x) => x.dataset.v));
  const can = await page.evaluate(() => Promise.all(['webp', 'avif'].map((f) => new Promise((r) => { const c = document.createElement('canvas'); c.width = 2; c.height = 2; c.toBlob((b) => r(b && b.type === 'image/' + f ? f : null), 'image/' + f, 0.8); })))).then((l) => ['jpeg', 'png'].concat(l.filter(Boolean)));
  h.assert.equal(offered.slice().sort().join(','), can.slice().sort().join(','), 'formats offered: ' + offered);
  h.assert.equal(await page.getAttribute('#rx-dl-fmt [aria-checked="true"]', 'data-v'), 'jpeg', 'JPG by default');
  h.assert.equal(await page.inputValue('#rx-dl-name'), 'beach-teal-dream', 'default file name is photo and look');
  h.assert.equal(await page.isChecked('#rx-dl-meta'), false, 'camera details are removed by default');
  /* Quality changes the estimated size. */
  const estAt = async (q) => { await page.$eval('#rx-dl-q', (e, q) => { e.value = String(q); e.dispatchEvent(new Event('input', { bubbles: true })); }, q); await page.waitForFunction(() => /KB|MB/.test(document.querySelector('#rx-dl-est b').textContent)); return page.textContent('#rx-dl-est b'); };
  const toKB = (t) => { const m = /([\d.]+)\s*(KB|MB)/.exec(t); return m ? +m[1] * (m[2] === 'MB' ? 1024 : 1) : 0; };
  const lo = await estAt(40), hi = await estAt(100);
  h.assert(toKB(hi) > toKB(lo) * 1.3, 'higher quality, larger estimate: ' + lo + ' / ' + hi);
  await estAt(90);
  /* Size preset 1080: the download is 1080 px on its long edge; metadata is not in it; the name is respected. */
  await page.click('#rx-dl-size [data-v="1080"]');
  await page.fill('#rx-dl-name', 'holiday shot');
  const one = await h.capture(page, () => page.click('#rx-dl-go'));
  const s1 = imageSize(one.buf);
  h.assert.equal(one.name, 'holiday shot.jpg', 'file name respected');
  h.assert(s1.type === 'jpeg' && s1.w === 1080 && s1.h === 720, 'JPG at 1080 x 720: ' + JSON.stringify(s1));
  h.assert(one.buf.indexOf('Exif') < 0, 'no camera details by default');
  /* PNG, custom width, camera details kept is not offered for PNG. */
  await page.click('#rx-download');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  h.assert.equal(await page.getAttribute('#rx-dl-size [aria-checked="true"]', 'data-v'), '1080', 'the last choices are remembered');
  await page.click('#rx-dl-fmt [data-v="png"]');
  h.assert(await page.isDisabled('#rx-dl-meta'), 'camera details only for JPG');
  h.assert(await page.isHidden('#rx-dl-q-sec'), 'no quality for PNG');
  await page.click('#rx-dl-size [data-v="width"]');
  await page.fill('#rx-dl-w', '600');
  const two = await h.capture(page, () => page.click('#rx-dl-go'));
  const s2 = imageSize(two.buf);
  h.assert(/\.png$/.test(two.name) && s2.type === 'png' && s2.w === 600 && s2.h === 400, 'PNG 600 x 400: ' + two.name + ' ' + JSON.stringify(s2));
  /* JPG with camera details kept. */
  await page.click('#rx-download');
  await page.waitForSelector('#rx-dl-go:not([disabled])', { timeout: 30000 });
  await page.click('#rx-dl-fmt [data-v="jpeg"]');
  await page.click('#rx-dl-size [data-v="original"]');
  await page.check('#rx-dl-meta');
  const three = await h.capture(page, () => page.click('#rx-dl-go'));
  const s3 = imageSize(three.buf);
  h.assert(s3.w === 2400 && s3.h === 1600, 'original size: ' + JSON.stringify(s3));
  h.assert(three.buf.indexOf('Exif') > 0, 'camera details kept when asked');
  /* Batch: the same choices, shown in the Batch tab. */
  await page.click('.rx-tab[data-tab="batch"]');
  await page.waitForFunction(() => /JPG/.test(document.getElementById('rx-batch-fmt').textContent));
  await page.click('#rx-batch-opts');
  await page.waitForSelector('#rx-dl-use');
  await page.click('#rx-dl-fmt [data-v="png"]');
  await page.click('#rx-dl-use');
  await page.waitForFunction(() => /^Saved as PNG/.test(document.getElementById('rx-batch-fmt').textContent));
  h.assert.noErrors(page);
};

/* UX pass: no hidden sideways rows, iPhone photos in the pickers, and on a phone the looks come up with the photo. */
['desktop', 'phone'].forEach((vp) => {
  cases['/recipes/studio/ every group of looks is in sight (no hidden sideways row); pickers list iPhone photos (' + vp + ')'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, '/recipes/studio/', vp);
    await page.waitForFunction(() => window.LERecipesPage && document.querySelectorAll('#rx-groups > *').length >= 5);
    if (vp === 'phone') { await page.tap('.rx-tab[data-tab="looks"]'); await wait(300); }
    const g = await page.$eval('#rx-groups', (e) => ({ sw: e.scrollWidth, cw: e.clientWidth, out: [...e.children].filter((c) => { const r = c.getBoundingClientRect(), b = e.getBoundingClientRect(); return r.right > b.right + 1 || r.left < b.left - 1; }).length }));
    h.assert(g.sw <= g.cw + 1 && g.out === 0, 'all group chips fit without scrolling sideways: ' + JSON.stringify(g));
    for (const id of ['rx-photo', 'rx-photo-2', 'rx-batch-files']) h.assert(/\.heic/.test(await page.getAttribute('#' + id, 'accept')), id + ' lists .heic');
    h.assert.noErrors(page);
  };
});
cases['/recipes/studio/ phone: your own photo opens with the Looks sheet up and the photo above it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'phone');
  await page.waitForFunction(() => window.LERecipesPage);
  h.assert(!(await page.evaluate(() => document.body.classList.contains('rx-sheet-on'))), 'no sheet before a photo');
  await page.setInputFiles('#rx-photo', require('path').join(__dirname, '..', 'assets/photos/collage/arch-03.jpg'));
  await page.waitForFunction(() => document.body.classList.contains('rx-has-photo') && window.LERecipesPage.idle(), null, { timeout: 20000 });
  await page.waitForFunction(() => document.body.classList.contains('rx-sheet-on'), null, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 2, null, { timeout: 25000 });
  await wait(400);
  const r = await page.evaluate(() => { const s = document.querySelector('#rx-panel').getBoundingClientRect(), c = document.querySelector('#rx-compare').getBoundingClientRect(), t = document.querySelector('#rx-looks .rx-tile[data-id]').getBoundingClientRect(); return { sheetTop: s.top, photoBottom: c.bottom, photoH: c.height, tileTop: t.top, vh: innerHeight }; });
  h.assert(r.photoH > 150 && r.photoBottom <= r.sheetTop + 20, 'the photo stays in sight above the sheet: ' + JSON.stringify(r));
  h.assert(r.tileTop < r.vh - 60, 'a look is in sight: ' + JSON.stringify(r));
  /* Tapping the open tab still closes the sheet. */
  await page.tap('.rx-tab[data-tab="looks"]');
  await wait(300);
  h.assert(!(await page.evaluate(() => document.body.classList.contains('rx-sheet-on'))), 'tapping Looks again closes the sheet');
  h.assert.noErrors(page);
};

/* Loading: every look card and sample button shows an animated skeleton until its picture is drawn, the cards draw from
   the small sample pictures (not the 110 KB photos), and no card stays blank once it is marked drawn. */
cases['/recipes/studio/ look cards and sample buttons show a skeleton until drawn, then never stay blank'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  const ctx = page.context();
  const p2 = await ctx.newPage();
  p2.errors = [];
  p2.on('console', (m) => { if (m.type() === 'error') p2.errors.push(m.text()); });
  /* Hold the small sample pictures back for a moment, as a slow connection would. */
  let held = 0;
  await p2.route('**/assets/photos/collage/small/*.webp', async (route) => { held++; await wait(1500); await route.continue(); });
  const big = [];
  p2.on('request', (r) => { if (/photos\/collage\/[a-z]+-\d+\.jpg/.test(r.url())) big.push(r.url()); });
  await p2.goto(base + '/recipes/studio/', { waitUntil: 'domcontentloaded' });
  await p2.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile[data-id]').length >= 4 && document.querySelectorAll('.rx-sample-pic').length === 6);
  const early = await p2.evaluate(() => {
    const t = document.querySelector('#rx-looks .rx-tile[data-id]:not(.is-ready)');
    const a = t && getComputedStyle(t.querySelector('.rx-tile-art'), '::before');
    const sp = document.querySelector('.rx-sample-pic:not(.is-in)');
    const sb = sp && getComputedStyle(sp, '::before');
    return { tile: a && a.animationName, tileOp: a && a.opacity, sample: sb && sb.animationName, img: sp && getComputedStyle(sp.querySelector('img')).opacity };
  });
  h.assert(early.tile === 'rx-sweep' && early.tileOp === '1', 'a card waiting for its picture shows the moving skeleton: ' + JSON.stringify(early));
  h.assert(early.sample === 'rx-sweep' && early.img === '0', 'a sample button shows the skeleton until its picture arrives: ' + JSON.stringify(early));
  await p2.waitForFunction(() => document.querySelectorAll('#rx-looks .rx-tile.is-ready[data-id]').length >= 4 && document.querySelectorAll('.rx-sample-pic.is-in').length === 6, null, { timeout: 30000 });
  /* The cards drawn by now, checked once their 180 ms fade has finished (cards still drawing are not counted). */
  const drawnIds = await p2.$$eval('#rx-looks .rx-tile.is-ready', (t) => t.map((e) => e.dataset.id || 'none'));
  await wait(400);
  const after = await p2.evaluate((ids) => [...document.querySelectorAll('#rx-looks .rx-tile.is-ready')].filter((t) => ids.includes(t.dataset.id || 'none')).map((t) => {
    const imgs = [...t.querySelectorAll('.rx-tile-art img')];
    return { id: t.dataset.id || 'none', drawn: imgs.every((i) => i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'), sweep: getComputedStyle(t.querySelector('.rx-tile-art'), '::before').opacity };
  }), drawnIds);
  h.assert(after.length >= 5, 'cards drawn: ' + after.length);
  h.assert(after.every((a) => a.drawn && a.sweep === '0'), 'no drawn card is blank or still shimmering: ' + JSON.stringify(after.filter((a) => !a.drawn || a.sweep !== '0')));
  h.assert(held >= 1, 'the cards and samples use the small pictures');
  h.assert.equal(big.length, 0, 'no full-size sample photo is fetched before one is chosen: ' + big.join(', '));
  h.assert(/collage\/small\/[a-z]+-\d+\.webp$/.test(await p2.getAttribute('#rx-looks .rx-tile.is-none img', 'src')), 'the Original card is the small picture itself');
  h.assert(!p2.errors.length, 'console clean: ' + p2.errors.join(' | '));
  /* Choosing a sample still opens the full photo. */
  await p2.click('.rx-sample');
  await p2.waitForFunction(() => document.body.classList.contains('rx-has-photo'), null, { timeout: 20000 });
  h.assert(big.length >= 1, 'the chosen sample opens at full size');
  h.assert.noErrors(page);
};

module.exports = cases;

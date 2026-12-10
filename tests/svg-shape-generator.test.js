'use strict';
/* SVG Shape Generator: the engine (assets/js/le-shapes.js, le-shapes-cool.js), the studio (svg-shape-generator/studio/,
   le-shape-studio.js) and the landing page (svg-shape-generator/, le-shape-landing.js).
   Every family, preset and style mix draws well-formed, script-free SVG; Tile pieces and Cool shapes repeat up to 100;
   the studio (on the shared lab shell, docs/STUDIO-LAB.md) draws its pictures promptly, names every family in full, labels
   every control, undoes and redoes (Ctrl+Z too), resets per section, randomises within the quality gate, and its layers, exports,
   favourites and Add to design work; both pages hold at 360 px in light
   and dark with readable text; the tool is listed wherever tools are listed. */
const fs = require('fs');
const path = require('path');
const cases = {};
const STUDIO = '/svg-shape-generator/studio/';

async function openStudio(browser, base, h, vp, opts, query) {
  const page = await h.open(browser, base, STUDIO + (query || ''), vp || 'desktop', opts);
  page.setDefaultTimeout(15000);
  await page.waitForFunction(() => window.LEShapeLab && document.getElementById('ss').getAttribute('data-state') === 'ready');
  return page;
}
/* Parse in the page: well-formed, an <svg> root, and nothing that can run or reach out. */
const AUDIT = (svg) => {
  const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const bad = [];
  if (d.getElementsByTagName('parsererror').length) bad.push('not well-formed');
  if (!d.documentElement || d.documentElement.localName !== 'svg') bad.push('root is not svg');
  if (!d.documentElement.getAttribute('viewBox')) bad.push('no viewBox');
  const allowed = new Set(['svg', 'title', 'defs', 'linearGradient', 'radialGradient', 'stop', 'rect', 'g', 'path']);
  for (const el of d.getElementsByTagName('*')) {
    if (!allowed.has(el.localName)) bad.push('element ' + el.localName);
    for (const a of el.attributes) {
      if (/^on/i.test(a.name) || /href$/i.test(a.name)) bad.push('attribute ' + a.name);
      if (/javascript:|data:|https?:/i.test(a.value) && a.name !== 'xmlns') bad.push('value in ' + a.name);
      if (/NaN|Infinity|undefined/.test(a.value)) bad.push('bad number in ' + el.localName + ' ' + a.name);
    }
  }
  return bad;
};

cases['engine: every family, preset and style mix draws clean SVG, the same twice, under the studio limit'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate((auditSrc) => {
    const audit = eval('(' + auditSrc + ')');
    const S = LE.shapes, out = { problems: [], n: 0 };
    const check = (label, x) => {
      const a = S.svg(x), b = S.svg(JSON.parse(JSON.stringify(x)));
      out.n++;
      const bad = audit(a);
      if (bad.length) out.problems.push(label + ': ' + bad.slice(0, 3).join(', '));
      if (a !== b) out.problems.push(label + ': not repeatable');
      if (a.length > 195000) out.problems.push(label + ': ' + a.length + ' characters');
      if (!/<path[^>]* d="M/.test(a)) out.problems.push(label + ': no drawing');
    };
    S.presets.forEach((p) => check('preset ' + p.id, S.presetSpec(p)));
    S.mixes.forEach((m) => check('mix ' + m.id, m.mix));
    S.families.forEach((F) => { for (let k = 1; k <= 3; k++) check('random ' + F.id + ' #' + k, S.random(S.spec(F.id), S.rng(k * 97))); });
    ['solid', 'linear', 'radial', 'palette', 'none'].forEach((fill) => ['solid', 'dash', 'dot'].forEach((dash) => check('style ' + fill + '/' + dash, S.spec('star', { style: { fill, dash, strokeOn: true, bgOn: true } }))));
    out.families = S.families.length; out.presets = S.presets.length; out.mixes = S.mixes.length;
    out.cool = (S.byId.cool && S.byId.cool.params[0].options.length) || 0;
    const cnt = (x) => (S.build(x).parts || []).length;
    out.leaf100 = cnt(S.spec('pieces', { p: { piece: 'leaf', count: 100 } }));
    out.set30 = cnt(S.spec('pieces', { p: { piece: 'set', count: 30 } }));
    out.cool100 = cnt(S.spec('cool', { p: { shape: 'flower-3', count: 100, turn: 'shuffle', colour: 'shuffle' } }));
    out.turnStep = S.clean(S.spec('pieces', { p: { turn: 'step' } })).p.turn;
    out.overMax = S.clean(S.spec('pieces', { p: { count: 500 } })).p.count;
    out.mixClean = S.cleanMix({ kind: 'mix', w: 99999, layers: [{ spec: { family: 'nope' }, blend: 'evil', opacity: 4, x: 'a' }] });
    return out;
  }, AUDIT.toString());
  h.assert(r.families >= 24 && r.presets >= 60 && r.mixes >= 10, 'families ' + r.families + ', presets ' + r.presets + ', mixes ' + r.mixes);
  h.assert(r.cool >= 50, 'the flat Cool shapes are a family: ' + r.cool);
  h.assert.equal(r.problems.length, 0, r.problems.slice(0, 8).join(' | '));
  h.assert(r.leaf100 === 100 && r.set30 === 30 && r.cool100 === 100, 'pieces repeat up to 100 for one piece, the set and Cool shapes: ' + [r.leaf100, r.set30, r.cool100]);
  h.assert(r.turnStep === 'step' && r.overMax === 100, 'text options kept, counts clamped: ' + r.turnStep + ' ' + r.overMax);
  const m = r.mixClean;
  h.assert(m.w === 4000 && m.layers[0].spec.family === 'tiles' && m.layers[0].blend === 'normal' && m.layers[0].opacity === 1 && m.layers[0].x === 0, 'cleanMix refuses bad input: ' + JSON.stringify(m).slice(0, 200));
  h.assert.noErrors(page);
};

cases['engine: rounded corners are drawn whole, never sliced flat by the edge of the picture'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const r = await page.evaluate(() => {
    const S = LE.shapes, cut = [], host = document.createElement('div');
    let n = 0;
    host.style.cssText = 'position:absolute;left:0;top:0;width:400px;visibility:hidden';
    document.body.appendChild(host);
    S.families.forEach((fam) => {
      const round = fam.params.find((x) => x.id === 'round');
      if (!round) return;
      const count = fam.params.find((x) => x.id === 'points' || x.id === 'sides');
      (count ? [3, 4, 5, 6, 8, 11, 12] : [0]).forEach((k) => [0.3, 0.6, 1].forEach((share) => {
        const p = { round: round.min + (round.max - round.min) * share };
        if (count) p[count.id] = Math.max(count.min, Math.min(count.max, k));
        const spec = S.spec(fam.id, { p });
        host.innerHTML = S.svg(spec);
        const svg = host.firstElementChild, vb = svg.viewBox.baseVal, b = svg.getBBox();
        n++;
        const over = Math.max(vb.x - b.x, vb.y - b.y, b.x + b.width - vb.x - vb.width, b.y + b.height - vb.y - vb.height);
        if (over > 0.6) cut.push(fam.id + ' ' + JSON.stringify(p) + ' loses ' + over.toFixed(1) + ' of ' + vb.width.toFixed(0));
      }));
    });
    host.remove();
    return { cut, n };
  });
  h.assert(r.n > 20, 'shapes with rounded corners were checked: ' + r.n);
  h.assert(!r.cut.length, r.cut.length + ' of ' + r.n + ' drawings cut off: ' + r.cut.slice(0, 4).join('; '));
  await page.close();
};

cases['studio: library | stage | settings, the family picker with whole names and pictures, every option picture drawn'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', null, '?preset=pieces-set');
  const box = (s) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; }, s);
  const L = await box('.sx-lab-lib'), C = await box('#ss-stage'), R = await box('.sx-lab-insp');
  h.assert(L.x < C.x && C.x < R.x && L.w > 240 && R.w > 280 && C.w > 500, 'library | stage | settings: ' + JSON.stringify([L, C, R]));
  h.assert.equal(await page.textContent('#ss-fam-name'), 'Tile pieces', 'the key section names the current family in full');
  /* library pictures draw promptly: every tile in view within 3 s */
  await page.waitForFunction(() => { const t = [...document.querySelectorAll('.ss-lib .sx-lab-tile-pic')].filter((p) => { const r = p.getBoundingClientRect(); return r.width && r.top < innerHeight && r.bottom > 0; }); return t.length >= 6 && t.every((p) => p.querySelector('img.is-in')); }, null, { timeout: 3000 });
  await page.click('#ss-fam-open');
  await page.waitForSelector('#ss-famsheet:not([hidden])');
  h.assert.equal(await page.locator('.ss-fam').count(), await page.evaluate(() => LE.shapes.families.length), 'a picture tile per family');
  h.assert.equal(await page.getAttribute('.ss-fam[aria-checked="true"]', 'data-f'), 'pieces', 'the current family is marked in the picker');
  const names = await page.evaluate(() => [...document.querySelectorAll('.ss-fam')].map((b) => { const n = b.querySelector('.ss-fam-t b'); return { want: LE.shapes.byId[b.dataset.f].name, got: n.textContent, cut: n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1 }; }));
  h.assert.equal(names.filter((n) => n.want !== n.got || n.cut).length, 0, 'family names are whole: ' + JSON.stringify(names.filter((n) => n.want !== n.got || n.cut)));
  await page.waitForFunction(() => { const t = [...document.querySelectorAll('.ss-fam-pic')].filter((p) => { const r = p.getBoundingClientRect(); return r.width && r.top < innerHeight && r.bottom > 0; }); return t.length >= 8 && t.every((p) => p.querySelector('img.is-in')); }, null, { timeout: 3000 });
  await page.keyboard.press('Escape');
  h.assert(await page.isHidden('#ss-famsheet'), 'Escape closes the family picker');
  await page.locator('[data-opt="piece"] button[data-v="arch"]').click();
  await page.fill('#sp-count-n', '64'); await page.dispatchEvent('#sp-count-n', 'input');
  await page.waitForFunction(() => (document.querySelector('#ss-art svg') || { innerHTML: '' }).innerHTML.split('<path').length >= 2);
  const spec = await page.evaluate(() => LEShapeLab.get());
  h.assert(spec.p.piece === 'arch' && spec.p.count === 64, 'one piece, 64 of them: ' + JSON.stringify(spec.p));
  h.assert.equal(await page.inputValue('#sp-count'), '64', 'the slider follows the typed value');
  await page.waitForFunction(() => (document.querySelector('#ss-art svg').innerHTML.match(/A/g) || []).length >= 64, null, { timeout: 5000 }).catch(() => {});
  const arcs = await page.evaluate(() => (document.querySelector('#ss-art svg').innerHTML.match(/A/g) || []).length);
  h.assert(arcs >= 64, 'the canvas draws 64 arches, arcs: ' + arcs);
  await page.click('#ss-fam-open');
  await page.locator('.ss-fam[data-f="cool"]').click();
  h.assert(await page.isHidden('#ss-famsheet'), 'picking a family closes the picker');
  await page.waitForFunction(() => document.querySelectorAll('[data-opt="shape"] button').length >= 50);
  await page.locator('[data-opt="shape"]').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('[data-opt="shape"] img.is-in').length >= 10, null, { timeout: 15000 });
  await page.locator('[data-opt="shape"] button[data-v="wheel-1"]').click();
  h.assert.equal((await page.evaluate(() => LEShapeLab.get())).p.shape, 'wheel-1', 'a Cool shape picked from its picture');
  h.assert(/<svg x=/.test(await page.innerHTML('#ss-art')), 'Cool shapes drawn in nested viewports (their clip kept)');
  h.assert.noErrors(page);
};

cases['studio: every control is labelled; Undo, Redo, Ctrl+Z and Reset per section; Randomise passes the gate'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', null, '?preset=flower-daisy');
  const bare = await page.evaluate(() => [...document.querySelectorAll('#ss button')].filter((b) => b.offsetParent && !b.closest('.ss-opts.is-many') && !b.textContent.trim()).map((b) => b.outerHTML.slice(0, 80)));
  h.assert.equal(bare.length, 0, 'buttons without words: ' + bare.join(' | '));
  const bar = await page.$$eval(".sx-lab-stagebar button", (b) => b.filter((x) => x.offsetParent).map((x) => x.innerText.trim()));
  h.assert(['Randomise', 'Undo', 'Redo', 'Save to favourites', 'Zoom in', 'Fit'].every((w) => bar.includes(w)), 'the stage bar: ' + bar.join(', '));
  const sliders = await page.$$eval('#ss-params .ss-slider', (f) => f.map((x) => !!x.querySelector('label').textContent.trim() && x.querySelector('.ss-n').value !== ''));
  h.assert(sliders.length && sliders.every(Boolean), 'every slider shows its name and value');
  h.assert(await page.isDisabled('#ss-undo'), 'nothing to undo yet');
  const before = await page.evaluate(() => LEShapeLab.get());
  const id = await page.evaluate(() => document.querySelector('#ss-params .ss-n').getAttribute('data-p'));
  const typed = await page.evaluate(() => { const n = document.querySelector('#ss-params .ss-n'), k = +n.dataset.k || 1; return Math.round(((+n.min + +n.max) / 2) / (+n.step || 1)) * (+n.step || 1) / k; });
  const k = await page.evaluate(() => +document.querySelector('#ss-params .ss-n').dataset.k || 1);
  await page.fill('#sp-' + id + '-n', String(Math.round(typed * k * 1000) / 1000)); await page.dispatchEvent('#sp-' + id + '-n', 'input');
  const changed = (await page.evaluate(() => LEShapeLab.get())).p[id];
  h.assert(changed !== before.p[id], 'the value changed: ' + changed);
  await page.click('.ss-pals [data-v="night"]');
  h.assert.equal((await page.evaluate(() => LEShapeLab.state())).undo, 2, 'two steps to undo');
  await page.click('#ss-stage');
  await page.keyboard.press('Control+z');
  h.assert.equal((await page.evaluate(() => LEShapeLab.get())).style.palette, before.style.palette, 'Ctrl+Z takes the palette back');
  await page.click('#ss-undo');
  h.assert.equal(JSON.stringify(await page.evaluate(() => LEShapeLab.get())), JSON.stringify(before), 'Undo is back at the start');
  await page.click('#ss-stage');
  await page.keyboard.press('Control+Shift+z');
  h.assert.equal((await page.evaluate(() => LEShapeLab.get())).p[id], changed, 'Shift+Ctrl+Z redoes');
  const resets = await page.$$eval('.sx-lab-insp .sx-lab-reset', (r) => r.filter((x) => x.offsetParent).length);
  h.assert(resets >= 4, 'a Reset on each section with settings: ' + resets);
  await page.locator('.sx-lab-sec').filter({ has: page.locator('#ss-params') }).locator('.sx-lab-reset').click();
  h.assert.equal((await page.evaluate(() => LEShapeLab.get())).p[id], before.p[id], 'Reset on Shape puts the value back');
  const bad = [];
  for (let i = 0; i < 6; i++) {
    await page.click('#ss-rand');
    const r = await page.evaluate(() => { const s = LEShapeLab.get(); const q = LE.shapes.quality(s); return { fam: s.family, ok: q.ok, fails: q.fails }; });
    if (!r.ok || r.fam !== before.family) bad.push(r);
  }
  h.assert.equal(bad.length, 0, 'Randomise keeps the family and passes the gate: ' + JSON.stringify(bad));
  h.assert.noErrors(page);
};

cases['studio: style mixes from the library, layers edited, a shape turned into a mix'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.click('#ss-t-mixes');
  await page.locator('.ss-lib .ss-pick', { hasText: 'Topo bloom' }).click();
  await page.waitForFunction(() => LEShapeLab.state().mode === 'mix');
  h.assert(!(await page.isHidden('#ss-layers-sec')), 'the layers list shows for a mix');
  h.assert.equal(await page.locator('.ss-layer').count(), 2, 'two layers');
  await page.waitForFunction(() => /eye lands on the blob/.test(document.getElementById('ss-note').textContent));
  await page.locator('.ss-layer-pick').last().click();
  h.assert.equal((await page.evaluate(() => LEShapeLab.state())).sel, 0, 'bottom layer selected (listed last)');
  await page.fill('[data-pl="opacity"]', '40'); await page.dispatchEvent('[data-pl="opacity"]', 'input');
  await page.selectOption('[data-pl="blend"]', 'multiply');
  const m = await page.evaluate(() => LEShapeLab.get());
  h.assert(m.layers[0].opacity === 0.4 && m.layers[0].blend === 'multiply', 'placement saved on the layer: ' + JSON.stringify(m.layers[0]).slice(0, 160));
  await page.waitForFunction(() => /mix-blend-mode:multiply/.test(document.getElementById('ss-art').innerHTML));
  await page.click('#ss-add-layer');
  h.assert.equal((await page.evaluate(() => LEShapeLab.get())).layers.length, 3, 'a layer added');
  await page.click('.ss-pals [data-v="night"]');
  const after = await page.evaluate(() => LEShapeLab.get());
  h.assert(after.bg === '#0F1024' && after.layers.every((l) => l.spec.style.palette === 'night'), 'a palette recolours the frame and every layer');
  await page.evaluate(() => LEShapeLab.set(LE.shapes.spec('lissajous')));
  await page.click('#ss-mixit');
  const mixed = await page.evaluate(() => LEShapeLab.get());
  h.assert(mixed.kind === 'mix' && mixed.layers.length === 2 && mixed.layers.some((l) => l.spec.family === 'lissajous'), 'Mix with another style: ' + JSON.stringify(mixed.layers.map((l) => l.spec.family)));
  h.assert.equal((await page.evaluate((a) => (eval('(' + a + ')'))(LEShapeLab.svg()), AUDIT.toString())).length, 0, 'the mix SVG is clean');
  h.assert.noErrors(page);
};

cases['studio: Download SVG, PNG and Copy SVG deliver what is on the canvas; favourites survive a reload'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', { permissions: ['clipboard-read', 'clipboard-write'] }, '?mix=mix-bauhaus-burst');
  const want = await page.evaluate(() => LEShapeLab.svg());
  h.assert.equal(await page.inputValue('#ss-fmt'), 'svg', 'SVG is the first format');
  const svg = await h.capture(page, () => page.click('#ss-dl'));
  h.assert.equal(svg.buf.toString('utf8'), want, 'the file is the mix on the canvas');
  h.assert(/bauhaus-burst\.svg$/.test(svg.name), 'named ' + svg.name);
  await page.selectOption('#ss-fmt', '1024');
  h.assert(/Download PNG/.test(await page.textContent('#ss-dl')), 'the button says what it downloads');
  const png = await h.capture(page, () => page.click('#ss-dl'));
  const i = h.imageInfo(png.buf);
  h.assert(i.type === 'png' && Math.max(i.w, i.h) === 1024 && i.h > i.w, 'PNG 1024 px, portrait like the frame: ' + JSON.stringify(i));
  await page.click('#ss-copy');
  await page.waitForFunction(() => /Copied/.test(document.getElementById('ss-copy').textContent));
  h.assert.equal(await page.evaluate(() => navigator.clipboard.readText()), want, 'the SVG code is on the clipboard');
  await page.click('#ss-fav');
  h.assert(/Saved to favourites/.test(await page.textContent('#ss-fav')), 'the button says it is saved');
  await page.click('#ss-t-presets');
  await page.locator('.ss-lib .ss-pick', { hasText: 'Golden spiral' }).click();
  await page.click('#ss-fav');
  h.assert.equal(await page.evaluate(() => LEShapeLab.favs().length), 2, 'two saved');
  await page.reload();
  await page.waitForFunction(() => window.LEShapeLab && document.getElementById('ss').getAttribute('data-state') === 'ready');
  h.assert.equal(await page.getAttribute('#ss-fav', 'aria-pressed'), 'true', 'the last design comes back, still saved');
  await page.click('#ss-t-saved');
  const names = await page.$$eval('.ss-lib .sx-lab-tile-name', (b) => b.map((x) => x.textContent));
  h.assert(names.includes('Golden spiral') && names.includes('Bauhaus burst'), 'saved list: ' + names.join(', '));
  h.assert.noErrors(page);
};

cases['studio: Add to design puts the mix in the Design Studio as one vector layer'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', null, '?mix=mix-chladni-sun');
  await Promise.all([page.waitForURL(/\/studio\/\?from=shapes/), page.click('#ss-studio')]);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.scene.layers().some((l) => l.type === 'svg'), null, { timeout: 20000 });
  const r = await page.evaluate(() => { const l = window.LEStudio.scene.layers().filter((x) => x.type === 'svg'); return { n: l.length, name: l[0].name, svg: l[0].svg }; });
  h.assert(r.n === 1 && r.name === 'Chladni sun', 'one layer named after the mix: ' + r.name);
  h.assert(/<svg[^>]*viewBox="0 0 1000 1000"/.test(r.svg) && !/script|onload/i.test(r.svg), 'the sanitised vector came across');
  h.assert.noErrors(page);
};

cases['landing: compact hero with the demo, then posters, how it works, styles, mixes, tiles, ways to download, reference and questions'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/svg-shape-generator/', 'desktop');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({
    h1: document.querySelectorAll('h1').length,
    layers: document.querySelectorAll('.sg-layer').length,
    objs: document.querySelectorAll('.sg-obj img').length,
    order: [...document.querySelectorAll('main > section')].map((s) => s.id || 'hero'),
    posters: [...document.querySelectorAll('#posters .sg-poster a')].map((a) => a.getAttribute('href')),
    posterAlt: [...document.querySelectorAll('#posters .sg-poster img')].every((i) => i.alt.length > 10),
    fams: document.querySelectorAll('.sg-fam a').length,
    mixes: document.querySelectorAll('.sg-mix-card a').length,
    outs: [...document.querySelectorAll('#export .sg-out h3')].map((x) => x.textContent),
    studio: document.querySelector('.sg-cta').getAttribute('href'),
    famLinks: [...document.querySelectorAll('.sg-fam a')].map((a) => a.getAttribute('href')),
    mixLinks: [...document.querySelectorAll('.sg-mix-card a')].map((a) => a.getAttribute('href')),
    ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].map((g) => g['@type']),
    pill: document.querySelectorAll('.sg-hero .sg-kicker').length,
    answer: (document.querySelector('#how .k-lead') || {}).textContent,
    facts: document.querySelectorAll('.sg-facts dt').length,
    rows: document.querySelectorAll('.sg-table tbody tr').length,
    rules: document.querySelectorAll('.sg-rules li a').length,
    faq: [...document.querySelectorAll('#faq summary')].map((x) => x.textContent),
    reveal: document.querySelectorAll('[data-reveal]').length,
    text: document.querySelector('main').innerText,
    privacy: document.body.innerText.includes('Works offline. Your bills, IDs, and photos never leave your device.')
  }));
  h.assert.equal(r.order.join(), 'hero,posters,how,families,mixes,tiles,export,reference,faq', 'section order');
  h.assert(r.posters.length >= 8 && r.posters.every((x) => /studio\/\?tool=templates&q=/.test(x)) && r.posterAlt, 'posters right after the hero, each a template: ' + r.posters.length);
  h.assert.equal(r.pill, 0, 'no eyebrow pill in the hero');
  h.assert(/You choose a shape style/.test(r.answer || '') && r.facts >= 6, 'a direct answer and the facts');
  h.assert.equal(r.outs.join(), 'Download SVG,Download PNG,Copy SVG code,Add to a design', 'four labelled ways out');
  h.assert(r.rows >= 24, 'every style in the reference table: ' + r.rows);
  h.assert(r.rules === 4 && r.mixes >= 8, 'mixes: four rule cards and the mixes');
  h.assert(r.h1 === 1 && r.layers === 3 && r.objs >= 6, 'hero: ' + JSON.stringify(r).slice(0, 120));
  h.assert(r.fams >= 24, 'families ' + r.fams);
  h.assert(r.faq.length >= 10 && r.faq.includes('What can I make with the shape generator?'), 'questions: ' + r.faq.length);
  h.assert(r.privacy, 'the privacy line, word for word');
  h.assert(!/—/.test(r.text), 'no em dashes in the copy');
  h.assert.equal(r.reveal, 0, 'nothing fades in on scroll');
  h.assert.equal(r.studio, 'studio/', 'primary action opens the studio');
  const presets = await page.evaluate(() => fetch('../assets/js/le-shapes.js').then((x) => x.text()));
  r.famLinks.filter((l) => /preset=/.test(l)).forEach((l) => h.assert(presets.includes("ps('" + l.split('preset=')[1] + "'"), 'family link to a real preset: ' + l));
  r.mixLinks.forEach((l) => h.assert(presets.includes("mx('" + l.split('mix=')[1] + "'"), 'mix link to a real mix: ' + l));
  h.assert(['WebApplication', 'VideoObject', 'HowTo', 'FAQPage', 'BreadcrumbList', 'DefinedTermSet', 'ItemList'].every((t) => r.ld.includes(t)), 'structured data: ' + r.ld);
  const imgs = await page.evaluate(() => [...document.querySelectorAll('.sg-obj img, .sg-fam img, .sg-mix-card img, .sg-poster img, .sg-demo-still')].map((i) => i.getAttribute('src')));
  for (const s of imgs) h.assert(fs.existsSync(path.join(__dirname, '..', s.replace(/^\.\.\//, ''))), 'image exists: ' + s);
  /* Above the fold: the hero's own action shows on a laptop and on a phone. */
  const fold = await page.evaluate(() => document.querySelector('.sg-cta').getBoundingClientRect().bottom);
  h.assert(fold < 900, 'Open the shape studio above the fold at 1440 x 900: ' + fold);
  const ph = await h.open(browser, base, '/svg-shape-generator/', 'small');
  const pf = await ph.evaluate(() => document.querySelector('.sg-cta').getBoundingClientRect().bottom);
  h.assert(pf < 740, 'and at 360 x 740: ' + pf);
  await ph.context().close();
  const p2 = await openStudio(browser, base, h, 'desktop', null, '?mix=mix-wave-dome');
  h.assert.equal((await p2.evaluate(() => LEShapeLab.state())).name, 'Wave dome', '?mix= opens that mix');
  h.assert.noErrors(page);
  h.assert.noErrors(p2);
};

cases['hero demo: the still first, the clip loads and loops only on screen with a labelled pause, and stays a still under reduced motion'] = async ({ browser, base, h }) => {
  for (const f of ['assets/media/shapes/clip-shape-poster.webm', 'assets/media/shapes/clip-shape-poster.mp4', 'assets/photos/shapes/clip-shape-poster.webp']) {
    const p = path.join(__dirname, '..', f);
    h.assert(fs.existsSync(p) && fs.statSync(p).size < 450 * 1024, 'small clip file: ' + f);
  }
  const page = await h.open(browser, base, '/svg-shape-generator/', 'desktop');
  await page.waitForFunction(() => document.querySelector('[data-sg-demo]').classList.contains('is-playing'), null, { timeout: 15000 });
  const v = await page.evaluate(() => { const x = document.querySelector('.sg-demo-vid'); return { muted: x.muted, loop: x.loop, inline: x.playsInline, srcs: x.querySelectorAll('source').length, btn: document.querySelector('[data-sg-vbtn]').textContent.trim(), hidden: document.querySelector('[data-sg-vbtn]').hidden }; });
  h.assert(v.muted && v.loop && v.inline && v.srcs === 2, 'muted, looping, inline, WebM and MP4: ' + JSON.stringify(v));
  h.assert(!v.hidden && v.btn === 'Pause demo', 'a labelled pause button: ' + v.btn);
  await page.click('[data-sg-vbtn]');
  h.assert(await page.evaluate(() => document.querySelector('.sg-demo-vid').paused && document.querySelector('[data-sg-vbtn]').textContent.trim() === 'Play demo'), 'Pause demo pauses and becomes Play demo');
  await page.click('[data-sg-vbtn]');
  await page.evaluate(() => window.scrollTo(0, 3000));
  await page.waitForFunction(() => document.querySelector('.sg-demo-vid').paused, null, { timeout: 5000 });
  h.assert.noErrors(page);
  await page.context().close();
  const still = await h.open(browser, base, '/svg-shape-generator/', 'desktop', { reducedMotion: 'reduce' });
  await still.waitForTimeout(800);
  const s2 = await still.evaluate(() => ({ srcs: document.querySelectorAll('.sg-demo-vid source').length, img: document.querySelector('.sg-demo-still').complete && document.querySelector('.sg-demo-still').naturalWidth > 0, btn: document.querySelector('[data-sg-vbtn]').hidden }));
  h.assert(s2.srcs === 0 && s2.img && s2.btn, 'reduced motion: the still only, no video fetched: ' + JSON.stringify(s2));
  await still.context().close();
};

cases['hero: the site pill floats over it, and it wears the home hero\'s type, buttons and skinned field in Aqua and Lapis, light and dark'] = async ({ browser, base, h }) => {
  const look = (sel) => {
    const q = (s) => document.querySelector(s), cs = (s) => getComputedStyle(q(s));
    return { em: cs(sel.em).color, emStyle: cs(sel.em).fontStyle, font: cs(sel.h1).fontFamily, btn: cs(sel.btn).backgroundColor, ink: cs(sel.h1).color, bg: getComputedStyle(document.body).backgroundColor };
  };
  const skinned = async (skin, theme, url, vp) => {
    const ctx = await browser.newContext({ viewport: vp || { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript(([s, t]) => { try { localStorage.setItem('le-skin', s); localStorage.setItem('le-theme', t); } catch (e) {} }, [skin, theme]);
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
    await page.goto(base + url, { waitUntil: 'networkidle' });
    return page;
  };
  for (const skin of ['aqua', 'lapis']) for (const theme of ['light', 'dark']) {
    const home = await skinned(skin, theme, '/');
    const want = await home.evaluate(look, { h1: '#hp-title', em: '#hp-title em .lh-w > span', btn: '.lh-hero .btn-gold' });
    await home.context().close();
    const page = await skinned(skin, theme, '/svg-shape-generator/');
    const got = await page.evaluate(look, { h1: '.sg-hero h1', em: '.sg-hero h1 em', btn: '.sg-cta' });
    const tag = skin + ' ' + theme + ': ';
    h.assert.equal(JSON.stringify(got), JSON.stringify(want), tag + 'type, accent, button and page colour match the home hero');
    const r = await page.evaluate(() => {
      const top = document.querySelector('.le-main > header.le-top'), hero = document.querySelector('.sg-hero');
      const topo = getComputedStyle(document.querySelector('.sg-topo'));
      return {
        old: document.querySelectorAll('.site-header').length, top: !!top, filled: !!(top && top.querySelector('.le-links')),
        floats: top && parseFloat(getComputedStyle(top).marginBottom) < 0,
        topo: topo.display !== 'none' && parseFloat(topo.opacity) > 0, stage: document.querySelectorAll('.sg-stage .sg-layer').length,
        side: hero.querySelector('.sg-stage').getBoundingClientRect().left > hero.querySelector('h1').getBoundingClientRect().right,
        h1: parseFloat(getComputedStyle(hero.querySelector('h1')).fontSize), stepped: document.documentElement.classList.contains('sg-hero-on')
      };
    });
    h.assert(r.old === 0 && r.top && r.filled && r.floats, tag + 'the pill header floats over the hero, no full-width header: ' + JSON.stringify(r));
    h.assert(r.topo && r.stage === 3 && r.side && r.h1 >= 56, tag + 'skinned field, shapes beside the words, home type size: ' + JSON.stringify(r));
    h.assert(r.stepped, tag + "the header's button steps back while the hero's own shows");
    (await h.inkContrast(page, '.sg-cta')).forEach((c) => h.assert(c.ratio >= 4.5, tag + 'button ink ' + c.ratio));
    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.waitForFunction(() => !document.documentElement.classList.contains('sg-hero-on'));
    h.assert.noErrors(page);
    await page.context().close();
  }
  /* Phones: centred words, the two buttons side by side and at least 44 px, then the shapes below. */
  const phone = await skinned('aqua', 'light', '/svg-shape-generator/', { width: 360, height: 740 });
  const p = await phone.evaluate(() => {
    const b = [...document.querySelectorAll('.sg-hero .sg-ctas .btn')].map((x) => x.getBoundingClientRect());
    const h1 = document.querySelector('.sg-hero h1'), st = document.querySelector('.sg-stage').getBoundingClientRect();
    return { align: getComputedStyle(h1).textAlign, row: b.length === 2 && Math.abs(b[0].top - b[1].top) < 1, tall: b.every((x) => x.height >= 44), inside: b.every((x) => x.left >= 0 && x.right <= innerWidth), below: st.top > b[0].bottom };
  });
  h.assert(p.align === 'center' && p.row && p.tall && p.inside && p.below, 'phone hero: ' + JSON.stringify(p));
  h.assert(await h.noOverflow(phone), 'no sideways scroll at 360 px');
  await phone.context().close();
};

cases['both pages at 360 px in light and dark: no sideways scroll, the stage on top of Library | Settings, 44 px targets, readable text'] = async ({ browser, base, h }) => {
  const contrast = () => {
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b) && !/, 0\)$/.test(b)) return b; } return getComputedStyle(document.body).backgroundColor; };
    return (sels) => sels.map((s) => [s, document.querySelector(s)]).filter((x) => x[1] && x[1].offsetParent !== null).map((x) => { const a = lum(getComputedStyle(x[1]).color), b = lum(bgOf(x[1])); return [x[0], Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 100) / 100]; }).filter((x) => x[1] < 4.5);
  };
  for (const theme of ['light', 'dark']) {
    const land = await h.openTheme(browser, base, '/svg-shape-generator/', 'small', theme);
    await land.waitForTimeout(400);
    h.assert(await h.noOverflow(land), theme + ': landing scrolls sideways at 360 px');
    const lowL = await land.evaluate('(' + contrast.toString() + ')()([".sg-sec .k-title", ".sg-sec .k-lead", ".sg-sec .k-label", ".sg-fam-t small", ".sg-fam-t b", ".sg-poster-t small", ".sg-go", ".sg-tiles-copy p:not(.k-label)", ".sg-out p", ".sg-trust li", ".sg-demo-cap"])');
    h.assert.equal(lowL.length, 0, theme + ': landing text under 4.5:1 ' + JSON.stringify(lowL));
    h.assert.noErrors(land);
    await land.context().close();
    const st = await h.openTheme(browser, base, STUDIO, 'small', theme);
    await st.waitForFunction(() => window.LEShapeLab && document.getElementById('ss').getAttribute('data-state') === 'ready');
    await st.waitForTimeout(300);
    h.assert(await h.noOverflow(st), theme + ': studio scrolls sideways at 360 px');
    const order = await st.evaluate(() => ['.sx-lab-stage', '.sx-lab-tabs', '.sx-lab-lib'].map((q) => document.querySelector(q).getBoundingClientRect().top));
    h.assert(order[0] < order[1] && order[1] < order[2], theme + ': the stage on top, then the tabs, then the library: ' + order);
    const lowLib = await st.evaluate('(' + contrast.toString() + ')()([".ss-note", ".ss-meta", ".sx-lab-tile-sub", ".sx-lab-group h3", "#ss-copy"])');
    h.assert.equal(lowLib.length, 0, theme + ': library text under 4.5:1 ' + JSON.stringify(lowLib));
    await st.click('.sx-lab-tabs [data-tab="settings"]');
    h.assert(await st.isHidden('.sx-lab-lib') && await st.isVisible('.sx-lab-insp'), theme + ': the Settings tab swaps the panes');
    h.assert(await h.noOverflow(st), theme + ': studio settings tab scrolls sideways');
    const r = await st.evaluate('(' + contrast.toString() + ')()([".ss-famnow-t small", ".ss-famnow-go", ".sx-lab-hint", ".ss-slider-h label", ".sx-lab-sec-h"])');
    h.assert.equal(r.length, 0, theme + ': studio text under 4.5:1 ' + JSON.stringify(r));
    await st.click('#ss-fam-open');
    h.assert(await h.noOverflow(st), theme + ': the family picker scrolls sideways');
    await st.click('#ss-fam-close');
    const small = await st.evaluate(() => [...document.querySelectorAll('.sx-lab-tabs button, #ss-dl, #ss-copy, #ss-fmt, .ss-studio-head, #ss-rand, #ss-undo, #ss-fav, #ss-groups button, .sx-lab-seg button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width && q.height < 43.5; }).map((b) => b.textContent.trim()));
    h.assert.equal(small.length, 0, theme + ': phone targets under 44 px ' + small.join(', '));
    (await h.inkContrast(st, '.ss-studio-head')).forEach((c) => h.assert(c.ratio >= 4.5, theme + ': primary ink ' + c.ratio));
    h.assert.noErrors(st);
    await st.context().close();
  }
};

cases['the tool is listed: build list, tools hub, homepage directory, header search, llms.txt, its own card drawing'] = async ({ h }) => {
  const ROOT = path.join(__dirname, '..');
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const build = require('../scripts/build.js');
  h.assert(build.TOOLS.some((t) => t.slug === 'svg-shape-generator'), 'in TOOLS');
  h.assert(read('tools/index.html').includes('href="../svg-shape-generator/"'), 'on /tools/');
  h.assert(read('index.html').includes('href="svg-shape-generator/"'), 'in the homepage directory');
  h.assert(read('assets/js/app.js').includes("'svg-shape-generator/'"), 'in the header search');
  h.assert(read('llms.txt').includes('https://justedit.io/svg-shape-generator/'), 'in llms.txt');
  h.assert(read('assets/img/tool-scenes.svg').includes('<symbol id="s-svg-shape-generator"'), 'its own scene in the tool sprite');
  for (const p of ['svg-shape-generator/index.html', 'svg-shape-generator/studio/index.html']) {
    const html = read(p);
    const t = html.match(/<title>([^<]+)<\/title>/)[1], d = html.match(/<meta name="description" content="([^"]+)"/)[1];
    h.assert(t.length <= 75 && d.length >= 70 && d.length <= 170, p + ': title ' + t.length + ', description ' + d.length);
    h.assert(!/<script[^>]+src="https?:/.test(html), p + ': no outside scripts');
  }
};

module.exports = cases;

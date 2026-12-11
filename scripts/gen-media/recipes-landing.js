#!/usr/bin/env node
/* Writes the generated parts of the recipes landing (recipes/index.html) from the recipe data, so the page and the
   recipes it opens never drift apart.
     node scripts/gen-media/recipes-landing.js [--check]
   Data: the built-in recipes (assets/js/le-engine.js) and the occasion packs plus what the landing shows first
   (assets/js/le-recipes-packs.js, LE.recipes.packs.list and .landing). Both files run here in a sandbox, as in the browser.
   Marked blocks it fills:
     recipe ld         JSON-LD: CollectionPage, BreadcrumbList, ItemList of every recipe shown, HowTo, FAQPage
     recipe answer     the short answer under the headline (number of recipes)
     recipe hero       the recipe panel beside the hero film: one entry per hero look, and the look buttons
     recipe signature  eight bold looks, each shown finished on its own photo
     recipe moods      one photo in six looks (warm, cool, bright and airy, moody, black and white, film)
     recipe how        a real recipe taken apart
     recipe index      the occasion index
     recipe packs      one section per occasion (a large pair for its first look, cards for the other two)
     recipe faq        the questions (the same text goes into FAQPage)
   Pictures: assets/photos/pages/recipes/ (scripts/gen-media/recipe-afters.js makes every "after").
   --check exits 1 when the page is out of date (tests/recipes-landing.test.js runs the same comparison). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
const PAGE = path.join(ROOT, 'recipes', 'index.html');
const PHOTOS = 'assets/photos/pages/recipes/';
const SITE = 'https://justedit.io/';
const URL = SITE + 'recipes/';

/* The engine and the packs file, run as the browser runs them (LE.recipes.validate is the real one). */
function data() {
  const win = {};
  win.window = win;
  const ctx = vm.createContext(Object.assign(win, { console, navigator: {} }));
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-engine.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-recipes-packs.js'), 'utf8'), ctx);
  const R = win.LE.recipes;
  const byId = {};
  R.builtins.forEach((w) => { byId[w.metadata.id] = JSON.parse(JSON.stringify(w)); });
  const get = (id) => { if (!byId[id]) throw new Error('no built-in recipe ' + id); return byId[id]; };
  const L = JSON.parse(JSON.stringify(R.packs.landing));
  return {
    count: R.builtins.length,
    packs: R.packs.list.map((p) => Object.assign({}, JSON.parse(JSON.stringify(p)), { looks: p.recipes.map(get) })),
    hero: L.hero.map((h) => Object.assign({}, h, { look: get(h.recipe) })),
    signature: L.signature.map(get),
    moodPhoto: L.moodPhoto,
    moods: L.moods.map((m) => Object.assign({}, m, { look: get(m.recipe) }))
  };
}
/* Kept for older callers: the occasion packs with their looks. */
function packs() { return data().packs; }

/* Width and height of a WebP (VP8, VP8L or VP8X). */
function webpSize(file) {
  const b = fs.readFileSync(path.join(ROOT, file));
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error(file + ': not a WebP');
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => String(n).padStart(2, '0');
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const strengthOf = (w) => w.parameters[0].default;

/* "Warmth +24", "Exposure −0.1", "Vignette 0.3"; steps with several values show their name only. */
function stepParts(s) {
  const p = s.parameters || {};
  const k = Object.keys(p);
  if (s.operation === 'saturation' && p.value === -100) return [s.label, ''];
  if (s.operation === 'split-tone' || s.operation === 'levels' || s.operation === 'border' || s.operation === 'resize') return [s.label, ''];
  if (k.length === 1 && typeof p[k[0]] === 'number') {
    const v = p[k[0]];
    return [s.label, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v)];
  }
  return [s.label, ''];
}
const stepText = (s) => stepParts(s).filter(Boolean).join(' ');

/* Stock photo facts (alt text) for the signature covers. */
let STOCK = null;
function stockInfo(id) {
  if (!STOCK) STOCK = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/stock-local.json'), 'utf8')).images;
  return STOCK.find((x) => x.id === id) || {};
}

/* Photographers, from assets/photos/pages/credits.json (source "Pexels (<name>)"). */
function credits() {
  const by = {};
  try {
    JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/photos/pages/credits.json'), 'utf8')).files.forEach((f) => { by[f.file] = f; });
  } catch (e) { /* the test checks credits */ }
  return by;
}
function who(c) { const m = /^(?:Pexels|Pixabay) \((.+)\)$/.exec((c && c.source) || ''); return m ? m[1] : null; }

/* A before/after pair. The after sits on top, clipped from the left by --p (left of the line is the original). */
function pair(o) {
  const [w, h] = webpSize(o.before);
  const lazy = o.lazy ? ' loading="lazy"' : '';
  return `<div class="rl-ba rl-ba-${o.size}" data-ba style="--ar:${w} / ${h}">
          <img class="rl-ba-before" src="../${o.before}" width="${w}" height="${h}" alt="${esc(o.altBefore)}"${lazy} decoding="async">
          <img class="rl-ba-after" src="../${o.after}" width="${w}" height="${h}" alt="${esc(o.altAfter)}"${lazy} decoding="async"${o.afterAttrs || ''}>
          <span class="rl-ba-line" aria-hidden="true"><i></i></span>
          <span class="rl-ba-tag is-b" aria-hidden="true">Before</span><span class="rl-ba-tag is-a" aria-hidden="true">After</span>
          <input class="rl-ba-range" type="range" min="0" max="100" value="50" aria-label="${esc(o.label)}">
        </div>`;
}
/* A recipe card: the finished look only. With a mouse or the keyboard, its button shows the original (fetched then). */
function one(o) {
  const [w, h] = webpSize(o.after);
  return `<div class="rl-one"><img src="../${o.after}" width="${w}" height="${h}" alt="${esc(o.altAfter)}" loading="lazy" decoding="async">
          <button type="button" class="rl-orig" data-rl-orig="../${o.before}" aria-pressed="false" aria-label="Show original: ${esc(o.name)}" title="Show original">${EYE}<span>Original</span></button></div>`;
}
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
function packCard(look) {
  const cover = look.metadata.cover;
  return one({ before: PHOTOS + cover + '.webp', after: PHOTOS + cover + '-after.webp', name: look.metadata.name, altAfter: look.metadata.name + ' applied at ' + strengthOf(look) + '%' });
}
function packPair(look, size, lazy) {
  const cover = look.metadata.cover;
  return pair({ before: PHOTOS + cover + '.webp', after: PHOTOS + cover + '-after.webp', size, lazy,
    altBefore: look.metadata.name + ': the original photo', altAfter: look.metadata.name + ' applied at ' + strengthOf(look) + '%',
    label: 'Compare ' + look.metadata.name + ': before and after' });
}
function chips(look, n) {
  n = n || 4;
  return `<ul class="rl-chips" aria-label="Steps">${look.steps.slice(0, n).map((s) => `<li>${esc(stepText(s))}</li>`).join('')}${look.steps.length > n ? `<li class="is-more">+${look.steps.length - n} more</li>` : ''}</ul>`;
}
const openLink = (look, text) => `<a class="rl-open" href="studio/#${look.metadata.id}">${esc(text || 'Open in the recipe studio')}${ARROW}</a>`;

/* ---------- Answer (GEO) ---------- */
function answerHTML(d) {
  return `<p class="rl-answer" id="what-is-a-recipe"><strong>A photo recipe is a saved list of edits</strong>, such as warmth, contrast, colour tone and grain, with one strength slider. JustEdit has ${d.count} free recipes: bold looks, moods and sets for weddings, holidays, travel, work, parties and family. Pick one, preview it on your own photo and download the result. It all runs in your browser; your photos are never uploaded.</p>`;
}

/* ---------- Hero panel ---------- */
function heroHTML(d) {
  const n = d.hero.length;
  const items = d.hero.map((h, i) => {
    const w = h.look;
    return `        <li class="rl-look" data-look="${w.metadata.id}"${i ? ' hidden' : ''}>
          <p class="rl-look-k"><span>Recipe</span><span class="rl-look-n">${i + 1} / ${n}</span></p>
          <p class="rl-look-name">${esc(w.metadata.name)}</p>
          <ul class="rl-look-steps">${w.steps.slice(0, 4).map((s, j) => { const [a, b] = stepParts(s); return `<li style="--i:${j}"><span>${esc(a)}</span><b>${esc(b || 'on')}</b></li>`; }).join('')}</ul>
          <p class="rl-look-foot"><span>Strength</span><b>${strengthOf(w)}%</b></p>
          ${openLink(w, 'Open ' + w.metadata.name)}
        </li>`;
  }).join('\n');
  const buttons = d.hero.map((h, i) => `<button type="button" class="rl-pick-b" data-look="${h.look.metadata.id}" aria-pressed="${i ? 'false' : 'true'}">${esc(h.label)}</button>`).join('');
  return `<ol class="rl-looks" data-rl-looks>
${items}
      </ol>
      <div class="rl-pick" role="group" aria-label="Show a look on the film">${buttons}</div>`;
}

/* ---------- Signature looks ---------- */
function signatureHTML(d, cr) {
  const cards = d.signature.map((w, i) => {
    const s = stockInfo(w.metadata.cover);
    const subject = (s.alt || 'The photo').replace(/\.$/, '');
    return `        <article class="rl-sig rl-rv" data-recipe="${w.metadata.id}" style="--d:${i % 4}">
          ${one({ before: PHOTOS + 'sig-' + w.metadata.id + '.webp', after: PHOTOS + 'sig-' + w.metadata.id + '-after.webp', name: w.metadata.name,
            altAfter: subject + ', with the ' + w.metadata.name + ' recipe at ' + strengthOf(w) + '%' })}
          <div class="rl-sig-text">
            <span class="rl-num">${num(i + 1)}</span>
            <h3>${esc(w.metadata.name)}</h3>
            <p>${esc(w.metadata.description)}</p>
            ${chips(w, 3)}
            ${openLink(w, 'Open ' + w.metadata.name)}
          </div>
        </article>`;
  }).join('\n');
  const sites = [];
  d.signature.forEach((w) => { const m = /^(Pexels|Pixabay) /.exec((cr[PHOTOS + 'sig-' + w.metadata.id + '.webp'] || {}).source || ''); if (m && sites.indexOf(m[1]) < 0) sites.push(m[1]); });
  return `<div class="rl-sig-grid">
${cards}
      </div>
      <p class="rl-credit-line">Photos: JustEdit’s own stock library${sites.length ? ' and ' + sites.join(', ') : ''} (sources in the image credits). After: the recipe at its default strength, made by the app’s own editor.</p>`;
}

/* ---------- Moods ---------- */
function moodsHTML(d, cr) {
  const before = PHOTOS + d.moodPhoto + '.webp';
  const first = d.moods[0];
  const buttons = d.moods.map((m, i) => `<button type="button" class="rl-mood-b" data-mood="${m.id}" data-after="../${PHOTOS}mood-${m.id}-after.webp" data-alt="${esc('A lake under mountains, with the ' + m.look.metadata.name + ' recipe')}" aria-pressed="${i ? 'false' : 'true'}" aria-controls="rl-mood-view"><img src="../${PHOTOS}mood-${m.id}-after.webp" alt="" width="72" height="48" loading="lazy" decoding="async"><span>${esc(m.label)}</span></button>`).join('\n          ');
  const infos = d.moods.map((m, i) => `<div class="rl-mood-info" data-mood="${m.id}"${i ? ' hidden' : ''}>
            <p class="rl-kicker">${esc(m.label)}</p>
            <h3>${esc(m.look.metadata.name)}</h3>
            <p>${esc(m.look.metadata.description)}</p>
            ${chips(m.look, 4)}
            ${openLink(m.look, 'Open ' + m.look.metadata.name)}
          </div>`).join('\n          ');
  const c = cr[before];
  return `<div class="rl-moods-pick" role="group" aria-label="Choose a look">
          ${buttons}
        </div>
        <div class="rl-moods-body">
          <div class="rl-moods-view" id="rl-mood-view">
          ${pair({ before, after: PHOTOS + 'mood-' + first.id + '-after.webp', size: 'mood', lazy: true,
            altBefore: 'A woman in a hat sits by a turquoise lake under mountains, as shot', altAfter: 'A lake under mountains, with the ' + first.look.metadata.name + ' recipe',
            label: 'Compare the look: before and after' })}
          </div>
          ${infos}
        </div>
        <p class="rl-credit-line">Photo: ${esc(who(c) || 'Pexels')} on Pexels. Each look is the recipe at its default strength.</p>`;
}

/* ---------- How a recipe works ---------- */
function howHTML(d) {
  const w = d.hero[0].look;
  const s = strengthOf(w);
  const half = w.steps.find((x) => x.operation === 'temperature') || w.steps[0];
  const v = half.parameters.value;
  return `<figure class="rl-file rl-rv" aria-labelledby="rl-file-cap">
          <figcaption id="rl-file-cap"><span class="rl-kicker">The recipe file</span><b>${esc(w.metadata.name)}</b><code>${esc(w.metadata.id)}.jerecipe</code></figcaption>
          <ol class="rl-file-steps">
${w.steps.map((x, i) => { const [a, b] = stepParts(x); return `            <li><span class="rl-num">${i + 1}</span><b>${esc(a)}</b><span>${esc(x.description || '')}</span><code>${esc(b || 'tone')}</code></li>`; }).join('\n')}
          </ol>
          <p class="rl-file-foot"><span>Strength</span><b>${s}%</b><span>scales every step at once: at 50%, ${esc(half.label)} ${v > 0 ? '+' : '−'}${Math.abs(v)} becomes ${v > 0 ? '+' : '−'}${Math.abs(v) / 2}.</span></p>
        </figure>`;
}

/* ---------- Occasions ---------- */
function indexHTML(list) {
  return `<ol class="rl-index-list">
${list.map((p, i) => `        <li class="rl-rv"><a href="#${p.id}"><span class="rl-num">${num(i + 1)}</span><span class="rl-index-art"><img src="../${PHOTOS}${p.looks[0].metadata.cover}-after.webp" alt="" width="120" height="80" loading="lazy" decoding="async"></span><span class="rl-index-t"><b>${esc(p.title)}</b><small>${p.looks.map((l) => esc(l.metadata.name)).join(' · ')}</small></span></a></li>`).join('\n')}
      </ol>`;
}

function packHTML(cr) {
  return (p, i) => {
    const [lead, ...rest] = p.looks;
    const names = p.looks.map((l) => who(cr[PHOTOS + l.metadata.cover + '.webp']) || 'Pexels').filter((v, k, a) => a.indexOf(v) === k);
    return `  <section class="rl-pack${i % 2 ? ' is-flip' : ''}" id="${p.id}" aria-labelledby="rl-${p.id}-h">
    <div class="rl-wrap">
      <header class="rl-pack-head rl-rv">
        <span class="rl-num">${num(i + 1)}</span>
        <h2 id="rl-${p.id}-h">${esc(p.title)}</h2>
        <p>${esc(p.line)}</p>
        <a class="rl-more" href="studio/?cat=${p.id}">Every ${esc(p.title.toLowerCase())} look${ARROW}</a>
      </header>
      <div class="rl-pack-body">
        <article class="rl-lead rl-rv" data-recipe="${lead.metadata.id}">
          ${packPair(lead, 'lg', true)}
          <div class="rl-lead-text">
            <h3>${esc(lead.metadata.name)}</h3>
            <p>${esc(lead.metadata.description)}</p>
            ${chips(lead)}
            ${openLink(lead)}
          </div>
        </article>
        <div class="rl-cards">
${rest.map((l, j) => `          <article class="rl-card rl-rv" data-recipe="${l.metadata.id}" style="--d:${j + 1}">
            ${packCard(l)}
            <h3>${esc(l.metadata.name)}</h3>
            <p>${esc(l.metadata.description)}</p>
            ${chips(l)}
            ${openLink(l)}
          </article>`).join('\n')}
        </div>
      </div>
      <p class="rl-credit-line">Photos: ${names.map(esc).join(', ')} on Pexels. After: the recipe at its default strength.</p>
    </div>
  </section>`;
  };
}

/* ---------- Questions ---------- */
const FAQ = [
  ['What is a photo recipe?', 'A photo recipe is a named list of edits, such as exposure, warmth, contrast, colour tone, grain and vignette, with one strength slider that scales them all. It is saved as a small .jerecipe file. A recipe is plain data: it can never run code.'],
  ['Are the recipes free?', 'Yes. Every recipe on this page is free to use and share, with no account, no sign-up and no watermark on what you download.'],
  ['Are my photos uploaded when I use a recipe?', 'No. The preview and the download are made in your browser, on your own device. JustEdit has no server that receives your photos, and once the site is installed it works offline.'],
  ['Can I change a recipe or make my own?', 'Yes. In the recipe studio you can switch any step off, set its own strength, change the order of the steps and save the result as your own recipe on this device. In the Design Studio you can also save your own edit as a recipe.'],
  ['Can I apply one recipe to a whole folder of photos?', 'Yes. Batch editing applies a recipe to many photos at once and exports them together, so a set of photos from one day keeps the same look.'],
  ['How do I share a recipe with someone?', 'Share it as a .jerecipe file or as a link. The link keeps the recipe in the part of the address after the # sign, which browsers never send to a server, so opening it uploads nothing.'],
  ['What is the difference between a recipe and a filter?', 'A filter is one fixed effect. A recipe shows you every step it takes and how strong each one is, so you can see why a photo changed, tune it to your light and use the same look again on other photos.']
];
function faqHTML() {
  return FAQ.map((q, i) => `        <details class="rl-faq-item rl-rv"${i === 0 ? ' open' : ''}>
          <summary><h3>${esc(q[0])}</h3><span class="rl-faq-ic" aria-hidden="true"></span></summary>
          <p>${esc(q[1])}${i === 4 ? ' <a href="../batch-edit/">How batch editing works</a>.' : i === 3 ? ' <a href="studio/">Open the recipe studio</a>.' : ''}</p>
        </details>`).join('\n');
}

/* ---------- JSON-LD ---------- */
function ldJSON(d) {
  const seen = {};
  const items = [];
  const add = (w, image) => { if (seen[w.metadata.id]) return; seen[w.metadata.id] = 1; items.push({ w, image }); };
  d.signature.forEach((w) => add(w, SITE + PHOTOS + 'sig-' + w.metadata.id + '-after.webp'));
  d.moods.forEach((m) => add(m.look, SITE + PHOTOS + 'mood-' + m.id + '-after.webp'));
  d.packs.forEach((p) => p.looks.forEach((l) => add(l, SITE + PHOTOS + l.metadata.cover + '-after.webp')));
  d.hero.forEach((h) => add(h.look, SITE + 'assets/photos/pages/recipes/recipes-hero-poster.webp'));
  const g = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', '@id': URL, url: URL, name: 'Free photo recipes: one-tap looks for your photos', description: 'Free photo recipes, from warm gold and teal and orange to black and white and film, plus looks for weddings, holidays, travel, work, parties and family. Applied on your device.', inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: SITE }, breadcrumb: { '@id': URL + '#breadcrumb' }, mainEntity: { '@id': URL + '#looks' },
        primaryImageOfPage: { '@type': 'ImageObject', url: SITE + 'assets/photos/pages/og/recipes.jpg', width: 1200, height: 630 },
        about: { '@type': 'Thing', name: 'Photo editing presets' } },
      { '@type': 'BreadcrumbList', '@id': URL + '#breadcrumb', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE }, { '@type': 'ListItem', position: 2, name: 'Recipes', item: URL }] },
      { '@type': 'ItemList', '@id': URL + '#looks', name: 'Photo recipes', numberOfItems: items.length,
        itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: URL + 'studio/#' + x.w.metadata.id, name: x.w.metadata.name, description: x.w.metadata.description, image: x.image })) },
      { '@type': 'HowTo', '@id': URL + '#how', name: 'How to apply a photo recipe', description: 'Apply a JustEdit recipe to your own photo in the browser, without uploading it.', totalTime: 'PT1M', tool: [{ '@type': 'HowToTool', name: 'A web browser' }],
        step: [
          { '@type': 'HowToStep', position: 1, name: 'Pick a look', text: 'Choose a recipe on this page and open it in the recipe studio.', url: URL + '#signature' },
          { '@type': 'HowToStep', position: 2, name: 'Use your photo', text: 'Press "Use your photo" and pick a picture from your device. The preview shows the recipe on it, before and after.', url: URL + 'studio/' },
          { '@type': 'HowToStep', position: 3, name: 'Tune it', text: 'Set the strength, or switch steps off and change their own strength until it suits your light.', url: URL + '#how' },
          { '@type': 'HowToStep', position: 4, name: 'Download or apply to many', text: 'Download the edited photo, or apply the recipe to a whole folder with batch editing.', url: SITE + 'batch-edit/' }
        ] },
      { '@type': 'FAQPage', '@id': URL + '#faq', mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: q[1] } })) }
    ]
  };
  return '<script type="application/ld+json">' + JSON.stringify(g).replace(/</g, '\\u003c') + '</script>';
}

function fill(t, name, body) {
  const a = `<!-- BEGIN ${name} -->`, b = `<!-- END ${name} -->`;
  const i = t.indexOf(a), j = t.indexOf(b);
  if (i < 0 || j < i) throw new Error('recipes/index.html: no ' + name + ' block');
  const indent = (t.slice(0, i).match(/[ \t]*$/) || [''])[0];
  return t.slice(0, i + a.length) + '\n' + body + '\n' + indent + t.slice(j);
}

function render(src) {
  const d = data();
  const cr = credits();
  let t = src.replace(/\r\n/g, '\n');
  t = fill(t, 'recipe ld', ldJSON(d));
  t = fill(t, 'recipe answer', '      ' + answerHTML(d));
  t = fill(t, 'recipe hero', '      ' + heroHTML(d));
  t = fill(t, 'recipe signature', '      ' + signatureHTML(d, cr));
  t = fill(t, 'recipe moods', '        ' + moodsHTML(d, cr));
  t = fill(t, 'recipe how', '        ' + howHTML(d));
  t = fill(t, 'recipe index', '      ' + indexHTML(d.packs));
  t = fill(t, 'recipe packs', d.packs.map(packHTML(cr)).join('\n'));
  t = fill(t, 'recipe faq', faqHTML());
  return t;
}

if (require.main === module) {
  const src = fs.readFileSync(PAGE, 'utf8');
  const out = render(src);
  if (process.argv.includes('--check')) {
    if (out !== src.replace(/\r\n/g, '\n')) { console.error('recipes/index.html is out of date: run node scripts/gen-media/recipes-landing.js'); process.exit(1); }
    console.log('recipes/index.html is up to date');
  } else {
    fs.writeFileSync(PAGE, out);
    console.log('wrote recipes/index.html');
  }
}
module.exports = { packs, data, render, webpSize, FAQ };

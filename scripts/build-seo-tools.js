#!/usr/bin/env node
/* Writes the upload-size and format pages on the tool-page system (docs/redesign/tools-system.md):
   compress-image-to-<n>kb, <a>-to-<b> converters, resize-signature and passport-size-photo-maker.
   The tools themselves are assets/js/le-size-tools.js; this file holds their words and markup.
   Run by scripts/build.js before the hub pages (which then put the site footer on them), or alone:
   node scripts/build-seo-tools.js. It rewrites only folders whose index.html carries its generator tag, and fails
   if a slug is taken by any other page. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://justedit.io/';
const MARK = '<meta name="generator" content="scripts/build-seo-tools.js">';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s) => String(s).replace(/<[^>]+>/g, '');

const IC = {
  photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
  scale: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  convert: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  sign: '<path d="M3 17c2.5-2 4-8 6.5-8 2.8 0-.8 8 2.2 8 2 0 2.6-3.5 4.6-3.5 1.6 0 1.7 2.5 4.7 2.5"/><path d="M3 21h18"/>',
  face: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><circle cx="12" cy="10" r="3.2"/><path d="M6.5 19c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5"/>',
  resize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6M9 18h4"/>',
  shield: '<path d="M12 3 4 6v6c0 4.4 3.4 8.2 8 9 4.6-.8 8-4.6 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
};
const ic = (k, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

/* ---------- Related cards: existing tool pages (and the new ones) ---------- */
const REL = {
  'image-compressor': ['Image Compressor', 'Make photos smaller at the quality you pick.', 'scale'],
  'image-resizer': ['Image Resizer', 'Resize to exact pixels or a percentage.', 'resize'],
  'image-converter': ['Image Converter', 'Convert between JPG, PNG, WebP and BMP.', 'convert'],
  'image-cropper': ['Image Cropper', 'Crop to any size or shape.', 'crop'],
  'photo-privacy': ['Photo Privacy', 'See and remove GPS and camera data.', 'shield'],
  'jpg-to-pdf': ['JPG to PDF', 'Combine photos into one PDF.', 'pdf'],
  'compress-pdf-to-100kb': ['Compress PDF to 100 KB', 'Get a PDF under 100 KB for a form.', 'pdf'],
  'compress-pdf-to-200kb': ['Compress PDF to 200 KB', 'Get a PDF under 200 KB for a portal.', 'pdf'],
  'resize-signature': ['Resize Signature', 'A clean signature JPG for online forms.', 'sign'],
  'passport-size-photo-maker': ['Passport Size Photo', 'Crop to 35 × 45 mm and print a sheet.', 'face'],
  'compress-image-to-20kb': ['Compress Image to 20 KB', 'A JPG under 20 KB for online forms.', 'scale'],
  'compress-image-to-50kb': ['Compress Image to 50 KB', 'A JPG under 50 KB for online forms.', 'scale'],
  'compress-image-to-100kb': ['Compress Image to 100 KB', 'A JPG under 100 KB for uploads.', 'scale'],
  'compress-image-to-200kb': ['Compress Image to 200 KB', 'A JPG under 200 KB for uploads.', 'scale'],
  'png-to-jpg': ['PNG to JPG', 'Turn PNG pictures into JPG.', 'convert'],
  'jpg-to-png': ['JPG to PNG', 'Turn JPG photos into PNG.', 'convert'],
  'webp-to-png': ['WebP to PNG', 'Open WebP pictures anywhere.', 'convert'],
  'webp-to-jpg': ['WebP to JPG', 'Turn WebP pictures into JPG.', 'convert'],
  'png-to-webp': ['PNG to WebP', 'Smaller files that keep transparency.', 'convert'],
  'jpg-to-webp': ['JPG to WebP', 'Smaller photos for the web.', 'convert'],
  'heic-to-jpg': ['HEIC to JPG', 'Open iPhone photos anywhere.', 'convert'],
};
function relCard(slug) {
  const r = REL[slug];
  if (!r) throw new Error('build-seo-tools: no related card for ' + slug);
  return `<li><a class="tl-rel" href="../${slug}/"><span class="tl-rel-pic"><img data-tl-src="${slug}/card.webp" alt="" width="640" height="400" loading="lazy" decoding="async">${ic(r[2], 1.8)}</span><span class="tl-rel-body"><b>${esc(r[0])}</b><small>${esc(r[1])}</small></span></a></li>`;
}

/* ---------- Drawn hero fallbacks (follow the skin through var()) ---------- */
function artTarget(label) {
  return `<svg viewBox="0 0 400 400">
        <g transform="rotate(-6 170 180)"><rect x="60" y="66" width="210" height="236" rx="18" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/><rect x="76" y="82" width="178" height="150" rx="10" style="fill:var(--tl-c)"/><circle cx="208" cy="122" r="17" style="fill:var(--tl-b)"/><path d="m76 214 54-54 40 36 30-24 54 46v14H76z" style="fill:var(--tl-a)" opacity=".85"/><rect x="76" y="250" width="120" height="12" rx="6" style="fill:var(--fill-2)"/><rect x="76" y="272" width="80" height="12" rx="6" style="fill:var(--fill-2)"/></g>
        <path d="M282 160h52M318 144l16 16-16 16" style="stroke:var(--ink)" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="214" y="300" width="160" height="54" rx="27" style="fill:var(--ok-fill,var(--ok))"/><text x="294" y="336" text-anchor="middle" font-size="24" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">${esc(label)}</text>
      </svg>`;
}
function artConvert(a, b) {
  return `<svg viewBox="0 0 400 400">
        <g transform="rotate(-8 130 170)"><rect x="40" y="90" width="160" height="190" rx="16" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/><rect x="54" y="104" width="132" height="112" rx="9" style="fill:var(--tl-c)"/><path d="m54 200 40-40 30 26 22-18 40 34v14H54z" style="fill:var(--tl-a)" opacity=".85"/><text x="120" y="256" text-anchor="middle" font-size="26" font-weight="800" style="fill:var(--ink)" font-family="system-ui,sans-serif">${esc(a)}</text></g>
        <path d="M188 200h44M218 184l16 16-16 16" style="stroke:var(--ink)" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <g transform="rotate(6 290 220)"><rect x="216" y="130" width="160" height="190" rx="16" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/><rect x="230" y="144" width="132" height="112" rx="9" style="fill:var(--tl-c)"/><circle cx="330" cy="172" r="12" style="fill:var(--tl-b)"/><path d="m230 240 40-40 30 26 22-18 40 34v14H230z" style="fill:var(--tl-a)" opacity=".85"/><text x="296" y="296" text-anchor="middle" font-size="26" font-weight="800" style="fill:var(--ink)" font-family="system-ui,sans-serif">${esc(b)}</text></g>
      </svg>`;
}
function artSign() {
  return `<svg viewBox="0 0 400 400">
        <g transform="rotate(-5 200 190)"><rect x="40" y="110" width="320" height="170" rx="14" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/>
        <path d="M76 226c16-4 26-58 42-58 14 0-6 66 8 66 12 0 18-40 30-40 10 0 4 28 16 28 10 0 18-20 28-20 8 0 4 16 14 16 16 0 38-14 62-18 20-3 38 0 56 4" fill="none" style="stroke:var(--tl-a)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M70 250h260" style="stroke:var(--line)" stroke-width="2"/></g>
        <rect x="214" y="300" width="150" height="54" rx="27" style="fill:var(--ok-fill,var(--ok))"/><text x="289" y="336" text-anchor="middle" font-size="22" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">140 × 60</text>
      </svg>`;
}
function artPassport() {
  return `<svg viewBox="0 0 400 400">
        <g transform="rotate(-5 160 190)"><rect x="70" y="60" width="180" height="232" rx="6" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/><rect x="82" y="72" width="156" height="208" rx="3" style="fill:var(--tl-c)"/>
        <circle cx="160" cy="150" r="42" style="fill:var(--tl-b)"/><path d="M96 280c8-44 34-66 64-66s56 22 64 66z" style="fill:var(--tl-a)"/>
        <ellipse cx="160" cy="152" rx="56" ry="74" fill="none" style="stroke:var(--surface)" stroke-width="3" stroke-dasharray="7 7"/></g>
        <g transform="rotate(7 300 270)"><rect x="236" y="200" width="120" height="156" rx="6" style="fill:var(--surface);stroke:var(--line)" stroke-width="2"/><rect x="246" y="210" width="44" height="58" rx="2" style="fill:var(--tl-c)"/><rect x="302" y="210" width="44" height="58" rx="2" style="fill:var(--tl-c)"/><rect x="246" y="280" width="44" height="58" rx="2" style="fill:var(--tl-c)"/><rect x="302" y="280" width="44" height="58" rx="2" style="fill:var(--tl-c)"/></g>
        <rect x="40" y="316" width="150" height="50" rx="25" style="fill:var(--ok-fill,var(--ok))"/><text x="115" y="349" text-anchor="middle" font-size="21" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">35 × 45 mm</text>
      </svg>`;
}

/* ---------- Page pieces ---------- */
const TRUST = ['Free, no account', 'Works offline. Your bills, IDs, and photos never leave your device.'];
function head(p) {
  const url = SITE + p.slug + '/';
  const app = { '@type': 'WebApplication', name: p.name, url, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any (browser-based)', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: p.desc, featureList: p.features };
  const howto = { '@type': 'HowTo', name: p.howQ, totalTime: 'PT1M', step: p.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s[0], text: s[1] })) };
  const faq = { '@type': 'FAQPage', mainEntity: p.faq.map((q) => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: strip(q[1]) } })) };
  const crumbs = { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'JustEdit', item: SITE }, { '@type': 'ListItem', position: 2, name: 'Image tools', item: SITE + '#image' }, { '@type': 'ListItem', position: 3, name: p.name, item: url }] };
  return `<!doctype html>
<html lang="en" data-root="../">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(p.title)} | JustEdit</title>
<meta name="description" content="${esc(p.desc)}">
<meta name="keywords" content="${esc(p.keywords.join(', '))}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large">
${MARK}
<meta name="theme-color" content="#F5F5F7">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/icons/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../assets/css/app.css">
<link rel="stylesheet" href="../assets/css/le-skins.css">
<link rel="stylesheet" href="../assets/css/le-kit.css">
<link rel="stylesheet" href="../assets/css/tools.css">
<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}</script>
<script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': [app, howto, faq, crumbs] })}
</script>
</head>
<body class="tl-page" data-tl-cat="image">
<a class="skip" href="#tool">Skip to tool</a>
<header class="site-header"><div class="container">
  <a class="logo" href="../"><span class="logo-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg></span>JustEdit</a>
  <span class="nav-spacer"></span>
  <button class="btn btn-sm install-btn" type="button"> Install app</button>
  <a class="btn btn-sm" href="../#all-tools">All tools</a>
  <button class="icon-btn" type="button" data-theme-toggle aria-label="Toggle dark mode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
</div></header>
`;
}
function hero(p) {
  return `<main id="main" class="container">
  <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="../">Home</a> › <a href="../#image">Image tools</a> › ${esc(p.name)}</nav>

  <section class="tl-hero" aria-labelledby="tl-title">
    <div class="tl-hero-copy">
      <p class="tl-kicker"><i>${ic(p.icon, 2.2)}</i>${esc(p.name)}</p>
      <h1 id="tl-title">${p.h1}</h1>
      <p class="tl-promise">${p.promise}</p>
      <ul class="tl-trust" aria-label="Why it is safe">
        ${TRUST.map((t) => `<li>${ic('check', 2.4)}${t}</li>`).join('\n        ')}
      </ul>
    </div>
    <figure class="tl-art" aria-hidden="true">
      <span class="tl-blob"></span>
      <span class="tl-art-fb">${p.art}</span>
      <img data-tl-src="${p.slug}/hero.webp" alt="" width="720" height="720" decoding="async">
    </figure>
  </section>
`;
}
function dropZone(o) {
  return `<div class="tl-drop" id="drop" aria-describedby="drop-hint">
      <span class="tl-stack" aria-hidden="true"><i></i><i></i><i>${ic('upload')}</i></span>
      <h2 class="tl-drop-title">${esc(o.title)}</h2>
      <button type="button" class="btn btn-primary btn-lg" data-tl-choose>${esc(o.button)}</button>
      <span class="tl-drop-more">${esc(o.more)}</span>
      <p class="tl-drop-hint" id="drop-hint">${o.hint}</p>
      <input type="file" aria-label="${esc(o.label)}">
    </div>`;
}
function steps(list) { return `<ol class="tl-steps" aria-label="Steps">${list.map((s, i) => `<li${i ? '' : ' aria-current="step"'}>${esc(s)}</li>`).join('')}</ol>`; }
function chipRow(id, label, items, help, wrap) {
  return `<div class="tl-row">
            <div class="tl-row-head"><span class="tl-label" id="${id}-l">${esc(label)}</span></div>
            <div class="tl-chips${wrap ? ' tl-sz-wrap' : ' tl-fill'}" id="${id}" role="radiogroup" aria-labelledby="${id}-l"${help ? ` aria-describedby="${id}-h"` : ''}>
              ${items.map((c, i) => `<button type="button" class="tl-chip" role="radio" aria-checked="${i === 0 ? 'true' : 'false'}" data-v="${esc(c[0])}">${esc(c[1])}</button>`).join('\n              ')}
            </div>${help ? `\n            <p class="tl-help" id="${id}-h">${help}</p>` : ''}
          </div>`;
}
function statCard(label) {
  return `<div class="k-card k-stat tl-stat" id="res" hidden>
          <span class="k-stat__label">${esc(label)}</span>
          <b class="k-stat__value" id="res-v">0 KB</b>
          <span class="k-delta" id="res-d"></span>
          <div class="k-meter" id="res-m" style="--v:0" aria-hidden="true"><i></i></div>
          <p class="tl-help" id="res-f"></p>
        </div>`;
}
const KB_CHIPS = [['10', '10 KB'], ['20', '20 KB'], ['50', '50 KB'], ['100', '100 KB'], ['200', '200 KB']];

function appTarget(p) {
  return `  <section class="tl-app" id="tool" aria-label="${esc(p.name)}" data-state="empty">
    ${steps(['Add photos', 'Pick the limit', 'Download'])}
    ${dropZone({ title: 'Drop photos here', button: 'Choose photos', more: 'or drop more photos here', hint: 'JPG, PNG, WebP, GIF or BMP · as many as you like · paste with <kbd>Ctrl</kbd> <kbd>V</kbd>', label: 'Choose image files' })}

    <div class="tl-work tl-split" id="app" hidden>
      <div class="tl-main-col" style="display:grid;gap:var(--s-4);min-width:0">
        <div class="tl-bar">
          <p class="tl-bar-sum" id="sum"></p>
          <button type="button" class="btn btn-quiet" id="clear">Clear</button>
          <button type="button" class="btn btn-primary" id="dl-all" disabled>Download</button>
        </div>
        <div class="tl-progress" id="prog" hidden><i></i></div>
        <div id="note" hidden></div>
        <ul class="tl-results" id="list" aria-label="Photos under the size limit"></ul>
      </div>
      <div class="tl-side">
        ${statCard('Largest file')}
        <fieldset class="tl-set">
          <legend>Settings</legend>
          ${chipRow('kbs', 'Size limit', KB_CHIPS.map((c) => c))}
          <div class="tl-row">
            <div class="tl-row-head"><label for="kb">Or type a limit</label><span class="tl-val">KB</span></div>
            <input class="input" id="kb" type="number" min="5" max="5000" step="1" inputmode="decimal" aria-describedby="kb-h">
            <p class="tl-help" id="kb-h">Counted as 1 KB = 1,000 bytes, so the file also passes forms that count 1,024.</p>
          </div>
          ${chipRow('sizes', 'Pixel size', [['keep', 'Keep shape'], ['200x230', '200 × 230'], ['140x60', '140 × 60'], ['custom', 'Custom']], 'Keep shape only makes the picture smaller when it has to. Forms that ask for exact pixels: pick a size.', true)}
          <div class="tl-row" id="custom" hidden>
            <div class="tl-row-head"><span class="tl-label">Width × height</span><span class="tl-val">px</span></div>
            <div class="tl-sz-pair"><input class="input" id="pw" type="number" min="16" max="8000" inputmode="numeric" aria-label="Width in pixels" placeholder="Width"><span aria-hidden="true">×</span><input class="input" id="ph" type="number" min="16" max="8000" inputmode="numeric" aria-label="Height in pixels" placeholder="Height"></div>
          </div>
        </fieldset>
        <p class="tl-private">Works offline. Your bills, IDs, and photos never leave your device.</p>
      </div>
    </div>
  </section>
`;
}

function appConvert(p) {
  const fmts = [['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP']];
  const order = fmts.filter((f) => f[0] === p.to).concat(fmts.filter((f) => f[0] !== p.to));
  return `  <section class="tl-app" id="tool" aria-label="${esc(p.name)}" data-state="empty">
    ${steps(['Add pictures', 'Check the format', 'Download'])}
    ${dropZone({ title: 'Drop ' + p.fromName + ' files here', button: 'Choose ' + p.fromName + ' files', more: 'or drop more files here', hint: p.dropHint, label: 'Choose ' + p.fromName + ' files' })}

    <div class="tl-work tl-split" id="app" hidden>
      <div class="tl-main-col" style="display:grid;gap:var(--s-4);min-width:0">
        <div class="tl-bar">
          <p class="tl-bar-sum" id="sum"></p>
          <button type="button" class="btn btn-quiet" id="clear">Clear</button>
          <button type="button" class="btn btn-primary" id="dl-all" disabled>Download</button>
        </div>
        <div class="tl-progress" id="prog" hidden><i></i></div>
        <div id="note" hidden></div>
        <ul class="tl-results" id="list" aria-label="Converted pictures"></ul>
      </div>
      <div class="tl-side">
        <fieldset class="tl-set">
          <legend>Settings</legend>
          <div class="tl-row">
            <div class="tl-row-head"><span class="tl-label" id="fmt-l">Save as</span></div>
            <div class="tl-chips tl-fill" id="fmt" role="radiogroup" aria-labelledby="fmt-l">
              ${order.map((f, i) => `<button type="button" class="tl-chip" role="radio" aria-checked="${i ? 'false' : 'true'}" data-v="${f[0]}">${f[1]}</button>`).join('\n              ')}
            </div>
            <p class="tl-help" id="webp-note" hidden>This browser cannot save WebP, so PNG is picked. Chrome, Edge and Firefox can.</p>
          </div>
          <div class="tl-row" id="q-row">
            <div class="tl-row-head"><label for="q">Quality</label><output id="qv" for="q">92%</output></div>
            <input type="range" id="q" min="40" max="100" step="1" value="92">
          </div>
          <div class="tl-row" id="bg-row">
            <div class="tl-row-head"><label for="bg">Fill transparent areas</label></div>
            <input type="color" id="bg" value="#FFFFFF" class="tl-sz-color" aria-describedby="bg-h">
            <p class="tl-help" id="bg-h">JPG has no transparency, so clear parts are filled with this colour.</p>
          </div>
        </fieldset>
        <p class="tl-private">Works offline. Your bills, IDs, and photos never leave your device.</p>
      </div>
    </div>
  </section>
`;
}

function appSignature() {
  return `  <section class="tl-app" id="tool" aria-label="Resize signature" data-state="empty">
    ${steps(['Add the photo', 'Clean and size', 'Download'])}
    ${dropZone({ title: 'Drop a photo of your signature', button: 'Choose a photo', more: 'or drop another photo here', hint: 'Sign in dark ink on plain white paper and take the photo straight on, in good light. JPG, PNG or WebP.', label: 'Choose a photo of your signature' })}

    <div class="tl-work tl-split" id="app" hidden>
      <div class="tl-main-col" style="display:grid;gap:var(--s-4);min-width:0">
        <div class="tl-bar">
          <p class="tl-bar-sum" id="meta"></p>
          <button type="button" class="btn btn-quiet" id="clear">Clear</button>
          <button type="button" class="btn btn-primary" id="dl" disabled>Download JPG</button>
        </div>
        <div id="note" hidden></div>
        <div class="tl-sz-stage" id="stage"><img class="tl-sz-out" id="out" alt=""></div>
      </div>
      <div class="tl-side">
        ${statCard('File size')}
        <fieldset class="tl-set">
          <legend>Settings</legend>
          ${chipRow('sizes', 'Pixel size', [['140x60', '140 × 60'], ['280x120', '280 × 120'], ['trim', 'Trimmed'], ['custom', 'Custom']], 'Many online forms ask for 140 × 60 pixels. Check yours.', true)}
          <div class="tl-row" id="custom" hidden>
            <div class="tl-row-head"><span class="tl-label">Width × height</span><span class="tl-val">px</span></div>
            <div class="tl-sz-pair"><input class="input" id="pw" type="number" min="16" max="4000" inputmode="numeric" aria-label="Width in pixels" placeholder="Width"><span aria-hidden="true">×</span><input class="input" id="ph" type="number" min="16" max="4000" inputmode="numeric" aria-label="Height in pixels" placeholder="Height"></div>
          </div>
          ${chipRow('kbs', 'Size limit', [['10', '10 KB'], ['20', '20 KB'], ['30', '30 KB'], ['50', '50 KB']])}
          <div class="tl-row">
            <div class="tl-row-head"><label for="kb">Or type a limit</label><span class="tl-val">KB</span></div>
            <input class="input" id="kb" type="number" min="2" max="2000" step="1" inputmode="decimal">
          </div>
          ${chipRow('inks', 'Ink', [['keep', 'As written'], ['black', 'Black'], ['blue', 'Blue']])}
          <div class="tl-row">
            <div class="tl-row-head"><label for="thr">Clean the paper</label><output id="thrv" for="thr">160</output></div>
            <input type="range" id="thr" min="60" max="245" step="1" value="160" aria-describedby="thr-h">
            <p class="tl-help" id="thr-h">Set for you. Move left if grey patches stay, right if thin strokes disappear. <button type="button" class="btn btn-quiet btn-sm" id="reset-thr">Reset</button></p>
          </div>
        </fieldset>
        <p class="tl-private">Works offline. Your bills, IDs, and photos never leave your device.</p>
      </div>
    </div>
  </section>
`;
}

function appPassport() {
  return `  <section class="tl-app" id="tool" aria-label="Passport size photo maker" data-state="empty">
    ${steps(['Add a photo', 'Fit the face', 'Download or print'])}
    ${dropZone({ title: 'Drop a photo of your face', button: 'Choose a photo', more: 'or drop another photo here', hint: 'Face the camera, plain light background, even light, nothing covering your face. JPG, PNG or WebP.', label: 'Choose a photo' })}

    <div class="tl-work tl-split" id="app" hidden>
      <div class="tl-main-col" style="display:grid;gap:var(--s-4);min-width:0">
        <div class="tl-bar">
          <p class="tl-bar-sum" id="size-l"></p>
          <button type="button" class="btn btn-quiet" id="clear">Clear</button>
          <button type="button" class="btn btn-primary" id="dl">Download photo</button>
        </div>
        <div id="note" hidden></div>
        <div class="tl-sz-stage">
          <div class="tl-sz-frame" id="frame" tabindex="0" role="group" aria-label="Photo crop. Drag or use the arrow keys to move the photo, plus and minus to zoom." aria-describedby="frame-h">
            <canvas id="pic" aria-hidden="true"></canvas>
            <span class="tl-sz-guide" id="guide" aria-hidden="true"></span>
          </div>
          <p class="tl-sz-note" id="frame-h">Put the top of the head on the upper line and the chin on the lower line, eyes level.</p>
          <div class="tl-row" style="width:min(100%,340px)">
            <div class="tl-row-head"><label for="zoom">Zoom</label></div>
            <input type="range" id="zoom" min="1" max="4" step="0.01" value="1">
          </div>
        </div>
      </div>
      <div class="tl-side">
        <fieldset class="tl-set">
          <legend>Photo</legend>
          ${chipRow('presets', 'Size', [['35x45', '35 × 45 mm'], ['51x51', '2 × 2 in'], ['50x70', '50 × 70 mm'], ['33x48', '33 × 48 mm']], '35 × 45 mm is used by India, the UK, the EU and many others; 2 × 2 in by the US. Check your form.', true)}
          <div class="tl-row">
            <div class="tl-row-head"><span class="tl-label">Background</span></div>
            <div class="tl-sz-acts"><button type="button" class="btn" id="bg-cut" disabled>Make the background plain</button><button type="button" class="btn btn-quiet" id="bg-keep">Keep it</button></div>
            <p class="tl-help" id="cut-state" aria-live="polite"></p>
            <p class="tl-help">Runs on this device. The first time it downloads a 44 MB people model, kept for next time.</p>
          </div>
          <div id="bg-row" class="tl-row is-off">
            ${chipRow('bgs', 'Colour', [['#FFFFFF', 'White'], ['#EEF1F4', 'Light grey'], ['#DDE9F7', 'Light blue']], '', true)}
          </div>
          ${chipRow('kbs', 'Size limit for upload', [['0', 'None'], ['50', '50 KB'], ['100', '100 KB'], ['200', '200 KB']], '', true)}
        </fieldset>
        <fieldset class="tl-set">
          <legend>Print sheet</legend>
          ${chipRow('papers', 'Paper', [['4x6', '4 × 6 in'], ['a4', 'A4']])}
          <p class="tl-help" id="sheet-n"></p>
          <button type="button" class="btn" id="dl-sheet">Download print sheet</button>
        </fieldset>
        <p class="tl-private">Works offline. Your bills, IDs, and photos never leave your device.</p>
      </div>
    </div>
  </section>
`;
}

function sections(p) {
  return `
  <section class="tl-sec" aria-labelledby="how">
    <p class="k-label">Three steps</p>
    <h2 id="how">${esc(p.howQ)}</h2>
    <p class="tl-answer">${p.howA}</p>
    <ol class="tl-howto">
      ${p.steps.map((s) => `<li><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></li>`).join('\n      ')}
    </ol>
    <figure class="tl-clip" data-tl-clip="${p.slug}/clip" hidden>
      <div class="tl-clip-frame"><video muted playsinline loop preload="none" aria-label="${esc(p.clipLabel)}"></video>
        <button type="button" class="btn btn-sm tl-clip-btn" hidden><span>Play</span></button></div>
      <figcaption>${esc(p.clipCap)}</figcaption>
    </figure>
  </section>

  <section class="tl-sec" aria-labelledby="what">
    <p class="k-label">${esc(p.whatLabel || 'How it works')}</p>
    <h2 id="what">${esc(p.whatQ)}</h2>
    <div class="tl-duo">
    <div class="tl-prose">
      ${p.what.map((t) => `<p>${t}</p>`).join('\n      ')}
    </div>
    ${p.side}
    </div>
  </section>

  <section class="tl-sec tl-faq" aria-labelledby="faq">
    <p class="k-label">FAQ</p>
    <h2 id="faq">Questions people ask</h2>
    <div class="faq">
      ${p.faq.map((q) => `<details><summary>${esc(q[0])}</summary><p>${q[1]}</p></details>`).join('\n      ')}
    </div>
  </section>

  <section class="tl-sec" aria-labelledby="rel">
    <p class="k-label">Keep going</p>
    <h2 id="rel">${esc(p.moreQ || 'What else can I do with my photos?')}</h2>
    <ul class="tl-more">
      <li class="tl-more-hub"><a class="tl-hub" href="../photo/">
        <img class="tl-hub-bg" src="../assets/photos/jobs/photo-card.webp" alt="" width="720" height="480" loading="lazy" decoding="async">
        <img class="tl-hub-art" src="../assets/photos/jobs/art/photo.svg" alt="" width="480" height="360" loading="lazy" decoding="async">
        <span class="tl-hub-body"><span class="k-label">Design Studio</span><b>Edit, design and collage, all on this device</b><small>Layers, text, background removal, filters and every social size, in one free editor.</small></span>
      </a></li>
      ${p.related.map(relCard).join('\n      ')}
    </ul>
  </section>

  <aside class="k-cta tl-cta" aria-labelledby="cta-t">
    <div>
      <h2 class="k-title" id="cta-t">${esc(p.ctaT)}</h2>
      <p>${esc(p.ctaP)}</p>
    </div>
    <div class="k-actions"><a class="btn btn-lg k-btn-on-deep" href="../${p.ctaHref || 'studio/'}">${esc(p.ctaL || 'Edit your photo')}</a></div>
    <img class="tl-cta-art" src="../assets/photos/jobs/art/${p.ctaArt || 'photo'}.svg" alt="" width="480" height="360" loading="lazy" decoding="async">
  </aside>
</main>

<footer class="site-footer"><div class="container">
  <span>&copy; 2026 JustEdit · Works offline. Your bills, IDs, and photos never leave your device.</span>
  <span><a href="../">All tools</a> · <a href="../about/">About &amp; privacy</a></span>
</div></footer>
<script src="../assets/js/app.js"></script>
<script src="../assets/js/le-tool-ui.js"></script>
<script src="../assets/js/le-size-tools.js"></script>
<script>LESize.mount(${JSON.stringify(p.mount[0])}, document.getElementById('tool'), ${JSON.stringify(p.mount[1] || {})});</script>
</body>
</html>
`;
}
function versus(rows, caption) {
  return `<div class="k-scroll">
      <table class="k-versus">
        <caption class="tl-sr">${esc(caption)}</caption>
        <thead><tr><th scope="col"></th><th scope="col" class="is-us">JustEdit</th><th scope="col">Upload sites</th></tr></thead>
        <tbody>
          ${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td class="is-us"><span class="k-yes">${esc(r[1])}</span></td><td>${r[2].startsWith('!') ? `<span class="k-no">${esc(r[2].slice(1))}</span>` : esc(r[2])}</td></tr>`).join('\n          ')}
        </tbody>
      </table>
    </div>`;
}
function statgrid(list) {
  return `<div class="tl-statgrid">
      ${list.map((s) => `<div class="k-card k-stat"><span class="k-stat__label">${esc(s[0])}</span><b class="k-stat__value">${esc(s[1])}</b><span class="tl-help">${esc(s[2])}</span></div>`).join('\n      ')}
    </div>`;
}

/* =====================================================================
   The pages
   ===================================================================== */
const PAGES = [];

/* 1. Compress image to <n> KB */
const KBS = { 10: 'signatures and thumbnails', 20: 'photos and signatures on application forms', 50: 'photos on job and exam forms', 100: 'ID photos and document scans', 200: 'clear photos and scanned pages' };
for (const kb of [10, 20, 50, 100, 200]) {
  const bytes = (kb * 1000).toLocaleString('en-US');
  const others = [10, 20, 50, 100, 200].filter((k) => k !== kb && [20, 50, 100, 200].includes(k)).slice(0, 2).map((k) => 'compress-image-to-' + k + 'kb');
  PAGES.push({
    slug: `compress-image-to-${kb}kb`, kind: 'target', icon: 'scale',
    name: `Compress Image to ${kb} KB`,
    title: `Compress image to ${kb} KB: a JPG under ${kb} KB, no upload`,
    desc: `Get a photo under ${kb} KB for an online form. Quality is lowered only as far as needed, then the picture if it must. Exact pixel sizes too. Nothing is uploaded.`,
    keywords: [`compress image to ${kb}kb`, `resize image to ${kb}kb`, `compress photo to ${kb}kb`, `image under ${kb}kb`, `jpg ${kb}kb`, `reduce photo size to ${kb} kb`, `${kb}kb photo`],
    features: [`Every photo saved as a JPG under ${kb} KB (${bytes} bytes)`, 'Highest quality that fits, found automatically', 'Pixel sizes such as 200 × 230 and 140 × 60, or your own', 'Several photos at once', 'Camera and location data removed', 'Works offline', 'No upload: files stay on your device'],
    h1: `Compress an image to ${kb} KB, <em>still sharp.</em>`,
    promise: `Drop a photo and get a JPG <strong>under ${kb} KB</strong> for ${KBS[kb]}. It keeps the highest quality that fits and shows the final size. Nothing is uploaded.`,
    art: artTarget(`< ${kb} KB`),
    app: appTarget, mount: ['target', { kb }],
    howQ: `How do I compress an image to ${kb} KB?`,
    howA: `<strong>Drop the photo above: it is saved as a JPG under ${kb} KB straight away.</strong> If the form also asks for a pixel size, pick it, then download.`,
    steps: [['Add your photos', 'Drop JPG, PNG, WebP, GIF or BMP pictures onto the page, paste them, or press Choose photos.'], ['Check the limit', `${kb} KB is already picked. Choose another limit or an exact pixel size if your form asks for one.`], ['Download', `Each photo shows its final size. Download one or all of them, each under ${kb} KB.`]],
    clipLabel: `Screen recording: a photo is added and saved as a JPG under ${kb} KB.`, clipCap: `A phone photo becomes a JPG under ${kb} KB.`,
    whatQ: 'How does it hit the size exactly?',
    what: [`<strong>It tries the JPG quality from high to low until the file fits under ${kb} KB, and keeps the best one that fits.</strong> Eight quick tries find it. If even a low quality would look blocky, it makes the picture a little smaller in pixels instead, which looks better than heavy compression.`,
      `The limit is counted strictly: ${kb} KB means ${bytes} bytes. A file under that also passes forms that count 1 KB as 1,024 bytes.`,
      'When you pick an exact size such as 200 × 230, the photo is cropped from the centre to that shape and only the quality changes. Everything happens in this browser: no upload, no account, and it works offline.'],
    side: versus([['Photos leave your device', 'No', '!Yes'], ['Limit counted in bytes', 'Yes, 1 KB = 1,000', 'Sometimes'], ['Exact pixel sizes', 'Yes', 'Sometimes'], ['Account or email', 'None', 'Often'], ['Works offline', 'Yes', '!No']], 'JustEdit compared with a typical upload site'),
    faq: [[`Why does my file say ${Math.round(kb * 0.97 * 10) / 10} KB, not ${kb}?`, `It aims as close under ${kb} KB as it can. ${kb} KB is ${bytes} bytes here; a form that counts 1,024 bytes allows a little more, so the file passes either way.`],
      ['Will my photo look worse?', 'Only as much as the limit needs. It keeps the highest quality that fits. For very small limits it makes the picture smaller in pixels, which keeps faces and text cleaner than heavy compression.'],
      ['My form asks for 200 × 230 pixels. Can I do that?', 'Yes. Under Pixel size pick 200 × 230, or Custom for any other size. The photo is cropped from the centre to that shape. To choose the crop yourself, use the Image Cropper first.'],
      ['The form says the file must be at least 10 KB. What do I do?', `This tool aims just under the limit, so with Keep shape the file is usually close to ${kb} KB. A very small pixel size can come out lighter than a minimum: then pick a larger size or Keep shape.`],
      ['Are my photos uploaded?', 'No. The photo is read and saved again by your browser, on this device. Camera and location data are removed in the process.'],
      ['Can I do a signature too?', 'Yes, but the Resize Signature tool is better for it: it whitens the paper, darkens the ink and trims the edges before fitting the size.']],
    related: ['resize-signature', 'passport-size-photo-maker', others[0], 'compress-pdf-to-100kb'],
    moreQ: 'What else do online forms ask for?',
    ctaT: 'Need to crop or retouch first?', ctaP: 'Straighten, brighten or crop the photo in the Design Studio, then bring it back here. Free, and it works offline.',
  });
}

/* 2. Format converters */
const CONV = [
  { a: 'heic', b: 'jpg', to: 'image/jpeg', A: 'HEIC', B: 'JPG', why: 'iPhones save photos as HEIC, which many Windows apps, websites and upload forms cannot open. JPG opens everywhere.', note: 'It works on Windows, Mac, Android and iPhone.', keep: 'The JPG is usually a little bigger than the HEIC, because JPG is an older format that squeezes less.',
    page: {
      desc: 'Convert iPhone HEIC photos to JPG in your browser, one or a whole batch, at full size. Free, no account, nothing uploaded, and it works offline.',
      keywords: ['heic to jpg', 'convert heic to jpg', 'heic to jpg converter', 'heic to jpeg', 'iphone photo to jpg', 'heic converter', 'open heic file', 'heic to png', 'change heic to jpg', 'heif to jpg'],
      features: ['HEIC and HEIF photos to JPG in one step', 'A whole batch at once, saved as one ZIP', 'Full size, with the colours as they looked on the iPhone', 'JPG, PNG or WebP output', 'Quality slider for JPG and WebP', 'Location and camera details are left out', 'Works offline', 'No upload: photos stay on your device'],
      h1: 'HEIC to JPG, <em>for every iPhone photo.</em>',
      promise: 'Turn iPhone photos into <strong>JPG</strong> that opens anywhere, one or hundreds at a time, at full size. Nothing is uploaded.',
      dropHint: 'HEIC or HEIF photos, or any picture · as many as you like · paste with <kbd>Ctrl</kbd> <kbd>V</kbd>',
      howA: '<strong>Drop your iPhone photos above: each one is saved as a JPG at once.</strong> Then download one, or all of them in a ZIP.',
      steps: [['Add your iPhone photos', 'Drop HEIC photos onto the page, paste them, or press Choose HEIC files. On an iPhone or Android phone, pick them from your gallery.'], ['Check the format', 'JPG is already picked. Change the quality, or choose PNG or WebP instead.'], ['Download', 'Download one photo, or all of them. Five or more come together in one ZIP file.']],
      what: ['<strong>iPhones save photos as HEIC because it takes about half the space of JPG.</strong> The catch is that many Windows apps, older phones, websites and upload forms cannot open it. JPG opens everywhere.',
        'Safari opens HEIC by itself. Chrome, Edge and Firefox cannot, so the first time they ask to download a small HEIC reader (1.4 MB), which is kept for next time. The photo is then read on your device at its full size and saved as JPG once, so it is not squeezed twice.',
        'Nothing is uploaded. Location and camera details are left out of the JPG, which is safer for photos you post or send to a form.'],
      faq: [['Is converting HEIC to JPG free?', 'Yes, with no sign-up, no watermark and no daily limit. The conversion runs on your device, so your photos are never uploaded.'],
        ['Will my photos lose quality?', 'You will not see a difference at the normal 92% setting. The photo keeps its full width and height. Choose 100%, or PNG, if you plan to edit it again later.'],
        ['Can I convert many HEIC photos at once?', 'Yes. Drop a whole folder of photos. Five or more are saved together as one ZIP file, so your browser does not ask about every single download.'],
        ['How do I stop my iPhone saving HEIC?', 'On the iPhone, open Settings, then Camera, then Formats, and choose Most Compatible. New photos will be JPG. Photos you already took stay HEIC, so convert those here.'],
        ['What happens to the date and location?', 'They are left out of the new JPG, along with the camera details. Keep your HEIC originals if you need them.'],
        ['What about Live Photos?', 'You get the still picture. The short video part of a Live Photo is a separate file, and it is not converted.'],
        ['My HEIC photo will not open. Why?', 'The first time, Chrome, Edge and Firefox need your OK to download the HEIC reader. If you said no, add the photo again. A photo that is still in iCloud and not fully on your device cannot be opened either.']],
      related: ['image-converter', 'compress-image-to-100kb', 'jpg-to-pdf', 'photo-privacy'],
    } },
  { a: 'png', b: 'jpg', to: 'image/jpeg', A: 'PNG', B: 'JPG', why: 'JPG files are much smaller for photos and open everywhere, including forms that refuse PNG.', note: 'JPG has no transparency, so clear parts are filled with white, or the colour you pick.', keep: 'Photos usually get much smaller. Screenshots and logos with flat colours can get bigger or blur at the edges: keep those as PNG.' },
  { a: 'jpg', b: 'png', to: 'image/png', A: 'JPG', B: 'PNG', why: 'PNG is lossless: what you save is what you get, every time, which suits editing and printing.', note: 'The file is usually bigger than the JPG, because PNG keeps every pixel exactly.', keep: 'Converting does not bring back detail the JPG already lost; it stops any further loss from here on.' },
  { a: 'webp', b: 'png', to: 'image/png', A: 'WebP', B: 'PNG', why: 'Some apps, older software and upload forms cannot open WebP. PNG opens everywhere and keeps transparency.', note: 'Transparency is kept.', keep: 'The PNG is usually bigger than the WebP.' },
  { a: 'webp', b: 'jpg', to: 'image/jpeg', A: 'WebP', B: 'JPG', why: 'Pictures saved from websites are often WebP. JPG works in every app, printer and form.', note: 'Transparent parts are filled with white, or the colour you pick.', keep: 'Pick a high quality to keep the look; 92% is the default.' },
  { a: 'png', b: 'webp', to: 'image/webp', A: 'PNG', B: 'WebP', why: 'WebP is often much smaller than PNG and keeps transparency, which makes web pages load faster.', note: 'Transparency is kept.', keep: 'At 100% quality WebP is lossless; lower values make the file smaller still.' },
  { a: 'jpg', b: 'webp', to: 'image/webp', A: 'JPG', B: 'WebP', why: 'WebP photos are usually 25–35% smaller than JPG at a similar look, so pages and shops load faster.', note: 'Every current browser shows WebP.', keep: 'Some older desktop apps cannot open WebP; keep the JPG too if you send it to someone.' },
  { a: 'avif', b: 'jpg', to: 'image/jpeg', A: 'AVIF', B: 'JPG', why: 'AVIF pictures from phones and websites do not open in many apps and forms. JPG opens everywhere.', note: 'It opens AVIF in browsers that can show it: current Chrome, Edge, Firefox and Safari.', keep: 'Transparent parts are filled with white, or the colour you pick.' },
];
for (const c of CONV) {
  const slug = `${c.a}-to-${c.b}`;
  const rel = ['image-converter', 'image-compressor'].concat(CONV.filter((x) => x !== c && (x.a === c.a || x.b === c.b) && REL[x.a + '-to-' + x.b]).map((x) => x.a + '-to-' + x.b)).slice(0, 3);
  if (rel.length < 3) rel.push('jpg-to-pdf');
  rel.push('compress-image-to-100kb');
  if (!REL[slug]) REL[slug] = [`${c.A} to ${c.B}`, `Turn ${c.A} pictures into ${c.B}.`, 'convert'];
  PAGES.push(Object.assign({
    slug, kind: 'convert', icon: 'convert',
    name: `${c.A} to ${c.B}`,
    title: `${c.A} to ${c.B} converter: free, on your device`,
    desc: `Convert ${c.A} to ${c.B} in your browser, many files at once, at the same pixel size. Free, no account, nothing uploaded, and it works offline.`,
    keywords: [`${c.a} to ${c.b}`, `convert ${c.a} to ${c.b}`, `${c.a} to ${c.b} converter`, `${c.A} ${c.B}`, `change ${c.a} to ${c.b}`, `${c.a} 2 ${c.b}`],
    features: [`${c.A} to ${c.B} in one step`, 'Many files at once', 'JPG, PNG or WebP output', 'Quality slider for JPG and WebP', 'Fill colour for transparent areas in JPG', 'Works offline', 'No upload: files stay on your device'],
    h1: `${c.A} to ${c.B}, <em>in one drop.</em>`,
    promise: `Turn ${c.A} pictures into <strong>${c.B}</strong> right in your browser, as many as you like. ${esc(c.note)} Nothing is uploaded.`,
    art: artConvert(c.A, c.B),
    app: appConvert, mount: ['convert', { slug, to: c.to }],
    fromName: c.A, to: c.to,
    dropHint: `${c.A} files, or any picture · as many as you like · paste with <kbd>Ctrl</kbd> <kbd>V</kbd>`,
    howQ: `How do I convert ${c.A} to ${c.B}?`,
    howA: `<strong>Drop your ${c.A} files above: each one is saved as ${c.B} at once.</strong> Then download one or all of them.`,
    steps: [[`Add ${c.A} files`, `Drop ${c.A} pictures onto the page, paste them, or press Choose ${c.A} files. Add as many as you like.`], ['Check the format', `${c.B} is already picked. Change the quality${c.to === 'image/jpeg' ? ' or the fill colour for transparent parts' : ''} if you want.`], ['Download', `Download each ${c.B} or all of them at once, with the same names.`]],
    clipLabel: `Screen recording: ${c.A} files are dropped and downloaded as ${c.B}.`, clipCap: `${c.A} in, ${c.B} out, on this device.`,
    whatLabel: 'Why convert',
    whatQ: `Why convert ${c.A} to ${c.B}?`,
    what: [`<strong>${esc(c.why)}</strong> ${esc(c.keep)}`,
      `This converter opens each picture in your browser, draws it at its full size and saves it again as ${c.B}. The pixel size stays the same, and camera and location data are left out.`,
      'Nothing is uploaded: there is no account, no file limit beyond your device’s memory, and the page keeps working offline once it has loaded.'],
    side: versus([['Files leave your device', 'No', '!Yes'], ['Many files at once', 'Yes', 'Often limited'], ['Account or email', 'None', 'Often'], ['Works offline', 'Yes', '!No']], 'JustEdit compared with a typical upload converter'),
    faq: [[`Is converting ${c.A} to ${c.B} free?`, 'Yes, with no sign-up, no watermark and no daily limit. The conversion runs in your browser, so your pictures are never uploaded.'],
      ['Does the size in pixels change?', 'No. The picture keeps its width and height. To make it smaller in pixels or in kilobytes, use the Image Resizer or Compress Image to 100 KB.'],
      [c.to === 'image/jpeg' ? 'What happens to transparent parts?' : 'Is transparency kept?', c.to === 'image/jpeg' ? 'JPG cannot store transparency, so clear parts are filled with white. Pick another fill colour in the settings.' : c.a === 'jpg' ? 'A JPG has no transparency to keep. To remove a background, use the background remover in the Design Studio.' : 'Yes. Clear parts stay clear.'],
      ['Can I convert many at once?', 'Yes. Drop as many as you like; they are converted one after another, then one button downloads them all. Five or more come in one ZIP file.'],
      [`My ${c.A} will not open. Why?`, c.a === 'avif' ? 'Your browser may not show AVIF. Current Chrome, Edge, Firefox and Safari do. For HEIC photos from an iPhone, use HEIC to JPG.' : 'The file may be damaged, or be a different format with the wrong name. For HEIC photos from an iPhone, use <a href="../heic-to-jpg/">HEIC to JPG</a>.']],
    related: rel.slice(0, 4),
    moreQ: 'What else can I do with my pictures?',
    ctaT: 'Need more than a new format?', ctaP: 'Crop, retouch, add text or remove the background in the Design Studio. Free, no account, and it keeps working offline.',
  }, c.page));
}

/* 3. Signature */
PAGES.push({
  slug: 'resize-signature', kind: 'signature', icon: 'sign', name: 'Resize Signature',
  title: 'Resize signature to 140 × 60 and under 20 KB, no upload',
  desc: 'Turn a photo of your signature into a clean JPG for an online form: paper made white, ink made dark, trimmed, sized to 140 × 60 or any size, under 20 KB.',
  keywords: ['resize signature', 'signature resize', 'signature resizer', 'resize signature to 20kb', 'signature 140x60', 'signature 10kb to 20kb', 'compress signature', 'signature for online form'],
  features: ['Paper turned white and ink made dark and solid', 'Trimmed to the signature with a small margin', 'Sizes 140 × 60, 280 × 120, trimmed or your own', 'Under 10, 20, 30 or 50 KB, or your own limit', 'Ink as written, black or blue', 'Works offline', 'No upload: your signature stays on your device'],
  h1: 'Resize your signature, <em>clean and crisp.</em>',
  promise: 'Take a photo of your signature on white paper and get a <strong>clean JPG at 140 × 60 pixels, under 20 KB</strong>, ready for the form. Nothing is uploaded.',
  art: artSign(), app: () => appSignature(), mount: ['signature', {}],
  howQ: 'How do I resize my signature for an online form?',
  howA: '<strong>Photograph your signature on white paper, drop the photo above, and download the JPG.</strong> The paper is made white, the ink dark, and the result is sized and kept under the limit.',
  steps: [['Photograph your signature', 'Sign in dark ink on plain white paper. Take the photo straight on, in good light, without a shadow.'], ['Pick the size and limit', '140 × 60 pixels and 20 KB are already chosen. Change them if your form asks for something else.'], ['Download', 'Check the preview, adjust the paper slider if grey patches remain, and download the JPG.']],
  clipLabel: 'Screen recording: a phone photo of a signature becomes a clean 140 by 60 JPG.', clipCap: 'A phone photo becomes a clean 140 × 60 signature.',
  whatQ: 'How does it clean the signature?',
  what: ['<strong>It finds where the paper ends and the ink begins, makes the paper pure white and the ink solid, and trims the picture to the signature.</strong> The split is chosen automatically from the photo’s light and dark tones; the slider moves it if your photo needs it.',
    'Then it fits the signature into the size you pick, centred with a small margin, and saves a JPG with the highest quality that stays under your limit, counted as 1 KB = 1,000 bytes.',
    'Your signature is personal. It is cleaned in this browser, on this device, and never uploaded or stored anywhere.'],
  side: statgrid([['Common size', '140 × 60', 'pixels, asked by many forms'], ['Common limit', '10–20 KB', 'check your form'], ['Uploads', '0', 'it all runs on this device']]),
  faq: [['What size should my signature be?', 'Follow your form. Many online application forms ask for 140 × 60 pixels and 10 to 20 KB, so that is picked first. Other sizes are one tap away, or type your own.'],
    ['My form says between 10 KB and 20 KB, but the file is smaller. Why?', 'A clean signature on white is simple, so a small JPG can be lighter than 10 KB even at top quality. Pick 280 × 120 or a larger custom size: the file grows with the pixels.'],
    ['Grey patches or shadows show up. What do I do?', 'Move the Clean the paper slider to the right until they turn white. If thin strokes start to disappear, move it back a little. A photo in even daylight works best.'],
    ['Can I make the ink black or blue?', 'Yes. Ink: As written keeps your ink colour, Black and Blue make it one solid colour.'],
    ['Is my signature uploaded?', 'No. The photo is read and cleaned by your browser on this device. Nothing is sent anywhere, and nothing is kept after you close the page.']],
  related: ['passport-size-photo-maker', 'compress-image-to-20kb', 'compress-image-to-50kb', 'compress-pdf-to-100kb'],
  moreQ: 'What else do online forms ask for?',
  ctaT: 'Signing a PDF instead?', ctaP: 'Draw or place your signature on any PDF in the PDF Studio. Free, private and offline.', ctaHref: 'pdf-studio/?panel=sign', ctaL: 'Sign a PDF', ctaArt: 'pdf',
});

/* 4. Passport photo */
PAGES.push({
  slug: 'passport-size-photo-maker', kind: 'passport', icon: 'face', name: 'Passport Size Photo Maker',
  title: 'Passport size photo maker: 35 × 45 mm and print sheets',
  desc: 'Make a passport size photo at 35 × 45 mm, 2 × 2 in and more: fit the face to guides, make the background plain, and print a 4 × 6 in or A4 sheet. No upload.',
  keywords: ['passport size photo maker', 'passport photo maker', 'passport size photo', '35x45 mm photo', '2x2 photo maker', 'passport photo online free', 'passport photo print sheet', 'change passport photo background'],
  features: ['Sizes 35 × 45 mm, 2 × 2 in, 50 × 70 mm and 33 × 48 mm at 300 dpi', 'Guides for the top of the head and the chin', 'Plain white, light grey or light blue background, on this device', 'Print sheets on 4 × 6 in or A4 paper with cut lines', 'Optional size limit for upload forms', 'No upload: your photo stays on your device'],
  h1: 'Passport size photos, <em>ready to print.</em>',
  promise: 'Fit your face to the guides at <strong>35 × 45 mm, 2 × 2 in and more</strong>, make the background plain, and download one photo or a full print sheet. Nothing is uploaded.',
  art: artPassport(), app: () => appPassport(), mount: ['passport', {}],
  howQ: 'How do I make a passport size photo?',
  howA: '<strong>Drop a straight-on photo of your face, line it up with the guides, and download the photo or a print sheet.</strong> The background can be made plain white on this device.',
  steps: [['Add a photo', 'Use a photo taken straight on, in even light, against a plain light wall if you can, with your face uncovered.'], ['Fit the face', 'Pick the size, then drag and zoom until the top of the head and the chin meet the two lines. Make the background plain if you need to.'], ['Download or print', 'Download the photo for an upload form, or a 4 × 6 in or A4 sheet to print at a photo shop or at home at 100% size.']],
  clipLabel: 'Screen recording: a selfie is fitted to the 35 by 45 millimetre guides and a print sheet is downloaded.', clipCap: 'Fit the face, then print a sheet.',
  whatQ: 'What makes a good passport photo?',
  what: ['<strong>A sharp, straight-on photo, the head the right size in the frame, and a plain light background.</strong> The guides mark roughly where the top of the head and the chin go for each size; every country sets its own exact rules, so check the form or the official page before you print.',
    'Photos are saved at 300 dpi: 35 × 45 mm is 413 × 531 pixels. A 4 × 6 in sheet holds several copies with thin cut lines; print it at actual size, not “fit to page”.',
    'Making the background plain uses an on-device model that finds the person. The first time it downloads once (about 44 MB) and is kept for next time. Your photo itself is never uploaded.'],
  side: statgrid([['35 × 45 mm', '413 × 531', 'pixels at 300 dpi'], ['2 × 2 in', '600 × 600', 'pixels at 300 dpi'], ['4 × 6 in sheet', '1200 × 1800', 'pixels, several copies']]),
  faq: [['Which size do I need?', '35 × 45 mm is used for passports and visas by India, the UK, the EU countries, Australia and many others. The US uses 2 × 2 inches, Canada 50 × 70 mm and China 33 × 48 mm. Always check the official rules for your form.'],
    ['Will this photo be accepted?', 'This tool sizes and crops the photo; it cannot check every rule, such as expression, glasses or lighting. Follow the official guidance for your passport or visa, and use the guides to place the head.'],
    ['How do I make the background white?', 'Press Make the background plain, then pick White. It runs on this device; the first time it downloads a people model of about 44 MB. Standing in front of a plain light wall gives the best result.'],
    ['How do I print it?', 'Download the print sheet for 4 × 6 in or A4 paper and print it at 100% (actual size). A photo shop can print a 4 × 6 in sheet in a minute.'],
    ['The upload form wants the photo under 50 KB.', 'Pick a size limit under Photo before you download: 50, 100 or 200 KB. It keeps the pixel size and lowers only the quality.'],
    ['Is my photo uploaded?', 'No. The photo is cropped and saved by your browser on this device. Nothing is sent anywhere.']],
  related: ['resize-signature', 'compress-image-to-50kb', 'image-cropper', 'photo-privacy'],
  moreQ: 'What else do online forms ask for?',
  ctaT: 'Want to retouch the photo first?', ctaP: 'Brighten, even out the light or remove a background in the Design Studio. Free, no account, and it keeps working offline.',
});

/* ---------- Checks and writing ---------- */
function check(p) {
  const errs = [];
  const t = p.title + ' | JustEdit';
  if (t.length > 75) errs.push(p.slug + ': title ' + t.length + ' chars > 75');
  if (p.desc.length < 70 || p.desc.length > 170) errs.push(p.slug + ': description ' + p.desc.length + ' chars (70–170)');
  if (p.faq.length < 2) errs.push(p.slug + ': at least two questions');
  return errs;
}
function pageHTML(p) {
  const appHTML = p.app(p);
  return head(p) + hero(p) + '\n' + appHTML + sections(p);
}
function build(opts) {
  opts = opts || {};
  const errs = [].concat(...PAGES.map(check));
  if (errs.length) throw new Error('build-seo-tools:\n  ' + errs.join('\n  '));
  let n = 0;
  for (const p of PAGES) {
    const dir = path.join(ROOT, p.slug), file = path.join(dir, 'index.html');
    if (fs.existsSync(file)) {
      const old = fs.readFileSync(file, 'utf8');
      if (!old.includes(MARK)) throw new Error('build-seo-tools: ' + p.slug + '/ is a page this script did not write');
      /* keep the site footer the hub build put in, so a re-run alone does not drop it */
      const a = old.indexOf('<!-- BEGIN site footer -->'), b = old.indexOf('<!-- END site footer -->');
      let html = pageHTML(p);
      if (a >= 0 && b > a) {
        const block = old.slice(a, b + '<!-- END site footer -->'.length);
        html = html.replace(/<footer class="site-footer">[\s\S]*?<\/footer>/, () => block);
        if (old.includes('le-footer.css')) html = html.replace('<link rel="stylesheet" href="../assets/css/tools.css">', '<link rel="stylesheet" href="../assets/css/tools.css">\n<link rel="stylesheet" href="../assets/css/le-footer.css">');
        if (old.includes('le-footer.js')) html = html.replace('</body>', '<script src="../assets/js/le-footer.js" defer></script>\n</body>');
      }
      if (html === old) continue;
      fs.writeFileSync(file, html);
    } else {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, pageHTML(p));
    }
    n++;
  }
  if (!opts.quiet) console.log('build-seo-tools: ' + PAGES.length + ' pages, ' + n + ' written.');
  return PAGES.map((p) => p.slug);
}
module.exports = { build, PAGES, MARK };
if (require.main === module) build();

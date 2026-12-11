#!/usr/bin/env node
/* Generates index.html, about/, 404.html, offline.html, manifest, sitemap.xml, robots.txt, llms.txt and sw.js.
   Run from repo root:  node scripts/build.js
   LE_BUILD_VERSION=abc node scripts/build.js pins the worker version (tests, reproducible deploys).
   require('./scripts/build.js') only exposes the generators (manifestJSON, precacheList, swSource) and writes nothing. */
const fs = require('fs');
const path = require('path');
const PAGES = require('./build-pages'); // category hubs and feature pages (assets/data/site.json)
const ENGINE_FILES = require('../assets/js/le-ai-engine.js').FILES; // the AI engine's compressed copies
const FILES = require('../assets/js/le-files.js'); // names and types of our own files
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://justedit.io/';
const VERSION = process.env.LE_BUILD_VERSION || new Date().toISOString().replace(/\D/g, '').slice(0, 12);

const I = { // 24x24 stroke icons
  compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  resize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  convert: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  rotate: '<path d="M21 2v6h-6"/><path d="M21 13a9 9 0 1 1-3-7.7L21 8"/>',
  drop: '<path d="M12 2.7 5.6 9.1a9 9 0 1 0 12.8 0z"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  pipette: '<path d="m2 22 1-1h3l9-9M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  merge: '<path d="M8 6h10a2 2 0 0 1 2 2v12"/><rect x="2" y="2" width="12" height="16" rx="2"/>',
  split: '<path d="M16 3h5v5M8 3H3v5M21 3l-7 7M3 3l7 7M12 22v-8"/>',
  img2pdf: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  pdf2img: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M10 13l-2 2 2 2M14 13l2 2-2 2"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  stamp: '<path d="M5 22h14M19.3 14.3A2 2 0 0 0 18 14H6a2 2 0 0 0-2 2v2h16v-2a2 2 0 0 0-.7-1.7zM14 14V9.5a4 4 0 1 0-4 0V14"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  case: '<path d="M3 18 7.5 6 12 18M4.7 14h5.6M15 13a3 3 0 1 0 6 0v5M21 13a3 3 0 1 0-6 0"/>',
  braces: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
  binary: '<rect x="14" y="14" width="4" height="6" rx="2"/><rect x="6" y="4" width="4" height="6" rx="2"/><path d="M6 20h4M14 10h4M6 14h2v6M14 4h2v6"/>',
  fingerprint: '<path d="M12 10a2 2 0 0 0-2 2c0 1 0 4-1 6M14 13.1c0 2.5 0 5-1 7.4M17.3 21c.3-1 .6-2 .7-3M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .1-5.3 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .3-2M8.7 6.8A6 6 0 0 1 18 12c0 .5 0 1.4-.1 2.4"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0zM14.5 12.5l2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2a10 10 0 0 0 0 20c.9 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>',
  diff: '<path d="M12 3v14M5 10h14M5 21h14"/>',
  para: '<path d="M13 4v16M17 4v16M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/>',
  id: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M15 8h2M15 12h2M7 16h10"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  numbers: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M10 18h4M12 12v6"/>',
  shapes: '<path d="M4 20V10a6 6 0 0 1 6-6v16z"/><circle cx="17" cy="7" r="3"/><path d="M14 20a6 6 0 0 1 6-6v6z"/>',
};

const CATS = [
  { id: 'image', emoji: '📸', name: 'Image tools', blurb: 'Compress, resize, convert, crop and edit photos without uploading them.' },
  { id: 'pdf', emoji: '📄', name: 'PDF tools', blurb: 'Merge, split, convert, rotate and stamp PDFs entirely on your device.' },
  { id: 'text', emoji: '✍️', name: 'Text tools', blurb: 'Count, transform, compare and generate text instantly.' },
  { id: 'dev', emoji: '⚡', name: 'Developer & everyday utilities', blurb: 'QR codes, passwords, JSON, hashes, units, colors and IDs.' },
];

const TOOLS = [
  ['image', 'image-compressor', 'Image Compressor', 'Shrink JPG, PNG & WebP file size without visible quality loss.', 'compress'],
  ['image', 'image-resizer', 'Image Resizer', 'Resize photos to exact pixels, percent or social presets.', 'resize'],
  ['image', 'image-converter', 'Image Converter', 'Convert HEIC, JPG, PNG and WebP in bulk.', 'convert'],
  ['image', 'image-cropper', 'Image Cropper', 'Crop to any size or aspect ratio like 1:1 or 16:9.', 'crop'],
  ['image', 'rotate-flip-image', 'Rotate & Flip Image', 'Rotate by any angle and mirror horizontally or vertically.', 'rotate'],
  ['image', 'watermark-image', 'Watermark Image', 'Stamp text or a logo on photos, once or tiled.', 'stamp'],
  ['image', 'image-to-base64', 'Image to Base64', 'Turn images into data URLs and back again.', 'code'],
  ['image', 'color-picker', 'Image Color Picker', 'Pick exact colors and extract palettes from any image.', 'pipette'],
  ['image', 'favicon-generator', 'Favicon Generator', 'Create favicon.ico and app icons from an image or emoji.', 'star'],
  ['image', 'image-filters', 'Photo Filters & Editor', 'Adjust brightness, contrast, saturation and apply filters.', 'sliders'],
  ['image', 'svg-shape-generator', 'SVG Shape Generator', 'Shapes from maths: squircles, spirals, waves and Bauhaus tiles as SVG.', 'shapes'],
  ['image', 'mockup-generator', 'Mockup Generator', 'Your screenshot or design on a laptop, phone, tablet or poster in a real-looking photo.', 'image'],
  ['image', 'photo-privacy', 'Photo Privacy Check', 'See and remove hidden location, time and camera details in a photo.', 'shield'],
  ['pdf', 'merge-pdf', 'Merge PDF', 'Combine multiple PDFs into one in the order you choose.', 'merge'],
  ['pdf', 'split-pdf', 'Split PDF', 'Extract page ranges or split every page into its own file.', 'split'],
  ['pdf', 'jpg-to-pdf', 'JPG to PDF', 'Convert JPG, PNG and WebP images into a single PDF.', 'img2pdf'],
  ['pdf', 'pdf-to-jpg', 'PDF to JPG', 'Turn every PDF page into a high-quality JPG or PNG.', 'pdf2img'],
  ['pdf', 'rotate-pdf', 'Rotate PDF', 'Rotate one page or all pages and save permanently.', 'rotate'],
  ['pdf', 'organize-pdf', 'Organize PDF', 'Reorder, delete, duplicate and insert PDF pages.', 'layers'],
  ['pdf', 'add-page-numbers', 'Add Page Numbers', 'Number PDF pages with custom position and format.', 'numbers'],
  ['pdf', 'watermark-pdf', 'Watermark PDF', 'Add a text watermark such as CONFIDENTIAL to every page.', 'stamp'],
  ['pdf', 'verify', 'Verify a File', 'Check a file against its fingerprint receipt. Nothing is uploaded.', 'fingerprint'],
  ['text', 'word-counter', 'Word Counter', 'Count words, characters, sentences and reading time.', 'text'],
  ['text', 'case-converter', 'Case Converter', 'UPPER, lower, Title, camelCase, snake_case and more.', 'case'],
  ['text', 'text-diff', 'Text Compare (Diff)', 'Highlight differences between two texts line by line.', 'diff'],
  ['text', 'lorem-ipsum-generator', 'Lorem Ipsum Generator', 'Generate placeholder paragraphs, sentences or words.', 'para'],
  ['dev', 'qr-code-generator', 'QR Code Generator', 'Styled QR codes with your colours, logo and a Scan me frame. Save as PNG, SVG or PDF.', 'qr'],
  ['dev', 'password-generator', 'Password Generator', 'Create strong random passwords and passphrases.', 'key'],
  ['dev', 'json-formatter', 'JSON Formatter', 'Beautify, minify and validate JSON with error hints.', 'braces'],
  ['dev', 'base64-encoder', 'Base64 Encode / Decode', 'Encode and decode Base64 text and files with UTF-8.', 'binary'],
  ['dev', 'hash-generator', 'Hash Generator', 'MD5, SHA-1, SHA-256 and SHA-512 for text and files.', 'fingerprint'],
  ['dev', 'unit-converter', 'Unit Converter', 'Length, weight, temperature, data and 6 more categories.', 'ruler'],
  ['dev', 'color-converter', 'Color Converter', 'HEX, RGB, HSL, CMYK conversion with contrast checker.', 'palette'],
  ['dev', 'uuid-generator', 'UUID Generator', 'Bulk-generate UUID v4 and v7 and validate UUIDs.', 'id'],
  ['dev', 'device-check', 'Device Check', 'See which features work on this device and browser, and which browser unlocks more.', 'phone'],
].map(([cat, slug, name, desc, icon]) => ({ cat, slug, name, desc, icon }));

const svg = (k) => `<svg data-icon="${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const head = ({ title, desc, url, rootRel, extra = '' }) => `<!doctype html>
<html lang="en" data-root="${rootRel}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#F5F5F7">
<link rel="manifest" href="${rootRel}manifest.webmanifest">
<link rel="icon" href="${rootRel}assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${rootRel}assets/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="JustEdit">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/icons/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${rootRel}assets/css/app.css">
<link rel="stylesheet" href="${rootRel}assets/css/le-skins.css">
<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}</script>
${extra}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
`;

const foot = (rootRel) => `<footer class="site-footer"><div class="container">
  <span>© ${new Date().getFullYear()} JustEdit · Works offline. Your bills, IDs, and photos never leave your device.</span>
  <span><a href="${rootRel}">All tools</a> · <a href="${rootRel}about/">About &amp; privacy</a> · <a href="${rootRel}llms.txt">llms.txt</a></span>
</div></footer>
<script src="${rootRel}assets/js/app.js"></script>
</body>
</html>
`;

const card = (t, rootRel) => `<a class="tool-card cat-${t.cat}" href="${rootRel}${t.slug}/" data-search="${esc((t.name + ' ' + t.desc + ' ' + t.slug).toLowerCase())}"><span class="ti">${svg(t.icon)}</span><span><h3>${t.name}</h3><p>${t.desc}</p></span></a>`;

const FAQ = [
  ['Are these tools really free?', 'Yes. All 30 tools are completely free with no sign-up, no watermarks on your output, no daily limits and no ads in the workflow.'],
  ['Are my files uploaded to a server?', 'No. Every tool runs entirely inside your browser using JavaScript, Canvas, Web Crypto, pdf-lib and pdf.js. Your images, PDFs and text never leave your device.'],
  ['Can I use the tools offline?', 'Yes. JustEdit is a Progressive Web App. After your first visit, every tool is cached on your device and keeps working without an internet connection.'],
  ['How do I install JustEdit on my phone?', 'On Android (Chrome, Edge, Samsung Internet) tap "Install app" or use the browser menu → "Install app". On iPhone or iPad open the site in Safari, tap Share → "Add to Home Screen". It then opens full-screen like a native app.'],
  ['Which browsers are supported?', 'Any modern browser: Chrome, Edge, Safari, Firefox, Samsung Internet and Opera on desktop, Android and iOS.'],
  ['Is there a file size limit?', 'There is no artificial limit. Because processing happens on your device, the practical limit depends on your device memory: usually hundreds of MB on desktop and tens of MB on phones.'],
];

function buildIndex() {
  const existing = fs.existsSync(path.join(ROOT, 'index.html')) ? fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') : '';
  if (existing.includes('le-built')) {
    console.log('Keeping the JustEdit homepage.');
    return;
  }
  const ld = {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', name: 'JustEdit', url: SITE, description: '30 free, private, offline-capable browser tools for images, PDFs, text and developers.', inLanguage: 'en' },
      { '@type': 'Organization', name: 'JustEdit', url: SITE, logo: SITE + 'assets/icons/icon-512.png' },
      { '@type': 'ItemList', name: 'JustEdit | all tools', numberOfItems: TOOLS.length, itemListElement: TOOLS.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: SITE + t.slug + '/' })) },
      { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  };
  const sections = CATS.map((c) => `
  <section id="${c.id}" class="cat-section" aria-labelledby="h-${c.id}">
    <div class="section-title"><h2 id="h-${c.id}">${c.emoji} ${c.name}</h2><span class="muted">${TOOLS.filter((t) => t.cat === c.id).length} tools</span></div>
    <p class="muted" style="margin-top:-6px">${c.blurb}</p>
    <div class="tools-grid">${TOOLS.filter((t) => t.cat === c.id).map((t) => card(t, '')).join('\n')}</div>
  </section>`).join('\n');

  const html = head({
    title: '30 Free Image, PDF & Text Tools (Offline) | JustEdit',
    desc: '30 free online tools to compress images, merge PDFs, convert JPG to PDF, make QR codes and more. Private: no uploads, works offline, installs on any phone.',
    url: SITE, rootRel: '',
    extra: `<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>
.home-hero{padding:72px 0 32px}
.search{max-width:580px;margin:28px auto 0;position:relative}
.search svg{position:absolute;left:18px;top:50%;transform:translateY(-50%);width:22px;height:22px;color:var(--faint);transition:color .2s}
.search:focus-within svg{color:var(--brand)}
.search input{padding-left:52px;min-height:58px;border-radius:20px;font-size:1.06rem;box-shadow:var(--shadow),0 0 0 1px var(--brand-glow);border-color:var(--border)}
.search input:focus{border-color:var(--brand);box-shadow:var(--shadow-lg),0 0 0 4px var(--brand-glow)}
.chips{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
.why{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:48px 0}
.why .card{padding:24px;transition:border-color .2s ease,box-shadow .2s ease}
.why .card:hover{box-shadow:var(--shadow-sm);border-color:var(--border-hover)}
.why h3{margin-bottom:6px;font-size:1.1rem}
.why p{margin:0;color:var(--muted);font-size:.94rem;line-height:1.55}
.why .wi{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff;display:grid;place-items:center;margin-bottom:14px;box-shadow:0 4px 14px var(--brand-glow);transition:transform .3s}
.why .card:hover .wi{transform:scale(1.12) rotate(-6deg)}
.why .wi svg{width:22px;height:22px}
.empty{display:none;text-align:center;padding:36px;color:var(--muted);font-size:1.05rem}
.install-cta{display:flex;gap:20px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:32px;margin:44px 0;background:linear-gradient(135deg,var(--brand-soft),color-mix(in srgb,var(--brand-2) 10%,transparent));border:1.5px solid color-mix(in srgb,var(--brand) 30%,var(--border));border-radius:var(--radius);position:relative;overflow:hidden}
.install-cta::before{content:'';position:absolute;top:0;right:0;width:240px;height:240px;background:radial-gradient(circle,var(--brand-glow) 0%,transparent 70%);border-radius:50%;pointer-events:none}
</style>`,
  }) + `
<main id="main" class="container">
  <section class="hero home-hero">
    <div class="hero-ambient-img" style="background-image:url('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80');" aria-hidden="true"></div>
    <span class="hero-float-icon hero-float-1" aria-hidden="true">📸</span>
    <span class="hero-float-icon hero-float-2" aria-hidden="true">📄</span>
    <span class="hero-float-icon hero-float-3" aria-hidden="true">⚡</span>
    <span class="hero-float-icon hero-float-4" aria-hidden="true">🎨</span>
    <span class="eyebrow">✨ 30 Free Tools · 100% In Your Browser</span>
    <h1>Every everyday tool,<br><span class="gradient-text">instant, private &amp; offline.</span></h1>
    <p class="lead">JustEdit has a free Design Studio and PDF Studio with ${TOOLS.length} single-step tools, and it runs entirely in your browser. Your files are edited on this device and never uploaded.</p>
    <div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <label for="q" class="skip">Search tools</label><input id="q" class="input" type="search" placeholder="Search tools: compress, pdf, qr code, diff…" autocomplete="off"></div>
    <nav class="chips" aria-label="Categories">${CATS.map((c) => `<a class="chip" href="#${c.id}">${c.emoji} ${c.name.replace(' & everyday utilities', '')}</a>`).join('')}</nav>
    <div class="trust">
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>🆓 Free forever</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>🔒 No sign-up</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>☁️ No uploads</span>
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>📴 Works offline</span>
    </div>
  </section>

  <div id="all-tools">
  ${sections}
  <p class="empty" id="empty">No tools match your search. Try searching for "pdf", "image", or "json".</p>
  </div>

  <section class="card install-cta" aria-labelledby="h-install">
    <div><h2 id="h-install" style="margin-bottom:6px">🚀 Install it. Use it offline.</h2><p class="muted" style="margin:0;font-size:1.02rem">Add JustEdit to your home screen. All 30 tools work on a flight, in the subway, anywhere without Wi-Fi.</p></div>
    <div class="row"><button class="btn btn-primary" type="button" data-le-install>Install app</button><a class="btn" href="about/#install">How to install</a></div>
  </section>

  <section class="why" aria-label="Why JustEdit">
    <div class="card"><div class="wi">${svg('key')}</div><h3>🔒 Private by design</h3><p>Processing happens with Web APIs on your device. Nothing is uploaded, logged or stored on a server.</p></div>
    <div class="card"><div class="wi">${svg('compress')}</div><h3>⚡ Instant results</h3><p>No queues and no waiting for uploads. Results appear as fast as your device can compute.</p></div>
    <div class="card"><div class="wi">${svg('layers')}</div><h3>📴 Works offline</h3><p>A service worker caches every tool, so once loaded they keep running seamlessly with no internet connection.</p></div>
    <div class="card"><div class="wi">${svg('star')}</div><h3>✨ No limits, no watermarks</h3><p>Unlimited files, unlimited usage, crystal-clean exports. No account, no ads in workflow, no paywall.</p></div>
  </section>

  <section class="card faq" style="padding:32px;margin-bottom:48px" aria-labelledby="h-faq">
    <h2 id="h-faq">💡 Frequently asked questions</h2>
    ${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n    ')}
  </section>
</main>
<script>
(function(){var q=document.getElementById('q'),cards=[].slice.call(document.querySelectorAll('.tool-card')),secs=[].slice.call(document.querySelectorAll('.cat-section')),empty=document.getElementById('empty');
q.addEventListener('input',function(){var v=q.value.trim().toLowerCase(),n=0;cards.forEach(function(c){var m=!v||v.split(/\\s+/).every(function(w){return c.dataset.search.indexOf(w)>-1});c.style.display=m?'':'none';if(m)n++});
secs.forEach(function(s){s.style.display=[].some.call(s.querySelectorAll('.tool-card'),function(c){return c.style.display!=='none'})?'':'none'});empty.style.display=n?'none':'block'});
document.addEventListener('keydown',function(e){if(e.key==='/'&&document.activeElement!==q){e.preventDefault();q.focus()}});})();
</script>
` + foot('');
  fs.writeFileSync(path.join(ROOT, 'index.html'), html);
}

function buildAbout() {
  /* The privacy page is written by hand now (docs/SITE.md, "Privacy and licences pages"); this only fills in a bare checkout. */
  const f = path.join(ROOT, 'about', 'index.html');
  if (fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes('le-built')) { console.log('Keeping the privacy page.'); return; }
  fs.mkdirSync(path.join(ROOT, 'about'), { recursive: true });
  const html = head({
    title: 'Privacy | JustEdit',
    desc: 'JustEdit edits images, PDFs, and text in the browser. Files are not uploaded.',
    url: SITE + 'about/',
    rootRel: '../'
  }) + `
<main id="main" class="container" style="max-width:860px">
  <section class="hero"><span class="eyebrow">Privacy</span><h1>The file stays on this device</h1>
  <p class="lead">JustEdit is a set of ${TOOLS.length} utilities that run inside the browser. Nothing is uploaded.</p></section>
  <div class="content">
    <section class="card"><h2>Privacy</h2><p>Image edits use the canvas. PDFs use pdf-lib and pdf.js. Hashes and passwords use the Web Crypto API. There is no account, and the pages do not send the file to a server. After the app is installed, the tools that have already loaded keep working without a connection.</p></section>
    <section class="card" id="install"><h2>Install</h2>
      <ul><li><b>Android (Chrome, Edge, Samsung Internet):</b> tap <i>Install app</i> in the header, or open the browser menu and choose <i>Install app</i> / <i>Add to Home screen</i>.</li>
      <li><b>iPhone &amp; iPad (Safari):</b> tap the Share button, then <i>Add to Home Screen</i>.</li>
      <li><b>Desktop (Chrome, Edge):</b> click the install icon in the address bar.</li></ul>
      <p style="margin-top:1em">After your first visit, all ${TOOLS.length} tools and their libraries are cached locally for permanent offline use.</p></section>
    <section class="card"><h2>Every tool</h2><div class="tools-grid">${TOOLS.map((t) => card(t, '../')).join('\n')}</div></section>
  </div>
</main>
` + foot('../');
  fs.writeFileSync(path.join(ROOT, 'about/index.html'), html);

  const missing = TOOLS.filter((t) => ['image-compressor', 'merge-pdf', 'jpg-to-pdf', 'qr-code-generator', 'word-counter', 'pdf-to-jpg'].includes(t.slug));
  const notFound = head({
    title: 'Page not found | JustEdit',
    desc: 'This page does not exist. Browse private browser tools for images, PDFs and text.',
    url: SITE + '404.html',
    rootRel: '/'
  }).replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex">') +
    '<main id="main" class="container"><section class="hero"><span class="eyebrow">404</span><h1 data-i18n="err.notFoundTitle">Page not found</h1><p class="lead" data-i18n="err.notFoundLead">That address does not exist here. Go home, open a studio, or try one of these tools.</p><p class="row" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px"><a class="btn btn-primary" href="/">Go home</a><a class="btn" href="/studio/" data-i18n="drawer.photoStudio">Design Studio</a><a class="btn" href="/pdf-studio/" data-i18n="drawer.pdfStudio">PDF Studio</a><a class="btn" href="/tools/">Search all tools</a></p></section><div class="tools-grid" style="margin-bottom:48px">' +
    missing.map((t) => card(t, '/')).join('\n') +
    '</div></main>' + foot('/');
  fs.writeFileSync(path.join(ROOT, '404.html'), notFound);
}

/* ---------- Manifest ---------- */
/* Screenshots are captured by scripts/screenshots.js. A missing file is left out so the manifest never points at a 404. */
const SCREENSHOTS = [
  { src: 'assets/screenshots/studio-narrow.webp', sizes: '780x1688', form_factor: 'narrow', label: 'The Design Studio on a phone: layers, text and filters, all on your device' },
  { src: 'assets/screenshots/home-narrow.webp', sizes: '780x1688', form_factor: 'narrow', label: 'Every tool in one place, working offline' },
  { src: 'assets/screenshots/studio-wide.webp', sizes: '1440x900', form_factor: 'wide', label: 'Design with layers, templates and collages' },
  { src: 'assets/screenshots/home-wide.webp', sizes: '1440x900', form_factor: 'wide', label: 'Design Studio, PDF Studio and 30 tools' },
];
const SHORTCUTS = [
  { name: 'Design Studio', short_name: 'Studio', description: 'Start a new design', url: './studio/', icon: 'studio' },
  { name: 'Make a collage', short_name: 'Collage', description: 'Arrange several photos', url: './studio/?tool=collage', icon: 'collage' },
  { name: 'PDF Studio', short_name: 'PDF', description: 'Edit, sign and fill PDFs', url: './pdf-studio/', icon: 'pdf' },
  { name: 'Protect a PDF', short_name: 'Protect', description: 'Lock a PDF with a password, on this device', url: './pdf-studio/?panel=bulk&job=protect', icon: 'protect' },
];
/* Our own files that a double-click or a share can open: one type with the new ending and the old one, so old files keep
   their double-click. Only one-part endings: the system looks at the part after the last dot, so a design file
   (.jedesign.json) could only be claimed by claiming every .json, which must never happen. */
const ownTypes = (kinds) => Object.assign({}, ...kinds.map((k) => ({ [FILES.KINDS[k].mime]: [FILES.KINDS[k].ext].concat(FILES.KINDS[k].old) })));
const ownExts = (kinds) => [].concat(...Object.values(ownTypes(kinds)));
const IMAGE_TYPES = { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'image/gif': ['.gif'], 'image/avif': ['.avif'] };

function manifestJSON() {
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  const icon192 = [{ src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];
  return {
    id: '/',
    name: 'JustEdit',
    short_name: 'JustEdit',
    description: 'Design Studio, PDF Studio and everyday tools. Everything stays on your device and works offline.',
    lang: 'en',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#FAFAFA',
    theme_color: '#161616',
    categories: ['photo', 'productivity', 'utilities', 'graphics'],
    prefer_related_applications: false,
    icons: [
      { src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'assets/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'assets/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: 'assets/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    screenshots: SCREENSHOTS.filter((s) => exists(s.src)).map((s) => Object.assign({ type: 'image/webp' }, s)),
    shortcuts: SHORTCUTS.map((s) => {
      const file = `assets/icons/shortcuts/${s.icon}-96.png`;
      return { name: s.name, short_name: s.short_name, description: s.description, url: s.url, icons: exists(file) ? [{ src: file, sizes: '96x96', type: 'image/png' }] : icon192 };
    }),
    file_handlers: [{
      action: './studio/',
      accept: Object.assign(ownTypes(['pack', 'recipe']), IMAGE_TYPES),
      icons: icon192,
      launch_type: 'single-client',
    }],
    share_target: {
      action: './studio/?share-target=1',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'media', accept: ['image/*'].concat(ownExts(['pack', 'recipe'])) }] },
    },
    launch_handler: { client_mode: ['navigate-existing', 'auto'] },
  };
}

/* ---------- Three installable apps from one site (docs/INSTALL.md) ----------
   "JustEdit" is the whole suite (manifest.webmanifest above, unchanged). "JustEdit Design Studio" and "JustEdit PDF Studio"
   are the two studios on their own: own id, scope and start page, the same icon set, and only the files they open.
   Pages keep linking the suite manifest; le-pwa.js switches the link when the person picks a single studio.
   start_url carries ?app=<id> so a window can tell which app it is (display-mode alone cannot). Ids never change. */
const APP_MANIFEST_FILES = { suite: 'manifest.webmanifest', design: 'manifest-design.webmanifest', pdf: 'manifest-pdf.webmanifest' };
const APPS = {
  design: {
    id: '/studio/', name: 'JustEdit Design Studio', short_name: 'Design Studio', scope: './studio/', start_url: './studio/?app=design',
    description: 'The JustEdit Design Studio on its own: photos, layouts, collages and text. Everything stays on your device and works offline.',
    categories: ['photo', 'graphics', 'design'],
    shortcuts: [
      { name: 'New design', short_name: 'New', description: 'Start a new design', url: './studio/?app=design', icon: 'studio' },
      { name: 'Make a collage', short_name: 'Collage', description: 'Arrange several photos', url: './studio/?tool=collage&app=design', icon: 'collage' },
      { name: 'Remove a background', short_name: 'Cut out', description: 'Cut out a photo on this device', url: './studio/?tool=cutout&app=design', icon: 'studio' },
    ],
    file_handlers: [{
      action: './studio/?app=design',
      accept: Object.assign(ownTypes(['pack', 'recipe']), IMAGE_TYPES),
    }],
    share_target: { action: './studio/?share-target=1&app=design', accept: ['image/*'].concat(ownExts(['pack', 'recipe'])) },
  },
  pdf: {
    id: '/pdf-studio/', name: 'JustEdit PDF Studio', short_name: 'PDF Studio', scope: './pdf-studio/', start_url: './pdf-studio/?app=pdf',
    description: 'The JustEdit PDF Studio on its own: sign, fill, organise, protect and clean PDFs. Files stay on your device and it works offline.',
    categories: ['productivity', 'business', 'utilities'],
    shortcuts: [
      { name: 'Open a PDF', short_name: 'Open', description: 'Edit, sign and fill a PDF', url: './pdf-studio/?app=pdf', icon: 'pdf' },
      { name: 'Merge PDFs', short_name: 'Merge', description: 'Combine several PDFs into one', url: './pdf-studio/?panel=bulk&job=merge&app=pdf', icon: 'pdf' },
      { name: 'Protect a PDF', short_name: 'Protect', description: 'Lock a PDF with a password, on this device', url: './pdf-studio/?panel=bulk&job=protect&app=pdf', icon: 'protect' },
      { name: 'Safe to send', short_name: 'Clean', description: 'Remove hidden data before it leaves your hands', url: './pdf-studio/?panel=security&job=send&app=pdf', icon: 'protect' },
    ],
    file_handlers: [{
      action: './pdf-studio/?app=pdf',
      accept: Object.assign({ 'application/pdf': ['.pdf'] }, ownTypes(['flow'])),
    }],
    share_target: { action: './pdf-studio/?share-target=1&app=pdf', accept: ['application/pdf', '.pdf'].concat(ownExts(['flow'])) },
  },
};
function appManifestJSON(app) {
  const suite = manifestJSON();
  if (!APPS[app]) return suite;
  const a = APPS[app];
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  const icon192 = [{ src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];
  const m = {
    id: a.id, name: a.name, short_name: a.short_name, description: a.description,
    lang: suite.lang, dir: suite.dir, start_url: a.start_url, scope: a.scope,
    display: suite.display, display_override: suite.display_override, orientation: suite.orientation,
    background_color: suite.background_color, theme_color: suite.theme_color,
    categories: a.categories, prefer_related_applications: false,
    icons: suite.icons,
    screenshots: suite.screenshots.filter((s) => app === 'design' ? /studio/.test(s.src) : false),
    shortcuts: a.shortcuts.map((s) => {
      const file = `assets/icons/shortcuts/${s.icon}-96.png`;
      return { name: s.name, short_name: s.short_name, description: s.description, url: s.url, icons: exists(file) ? [{ src: file, sizes: '96x96', type: 'image/png' }] : icon192 };
    }),
    file_handlers: a.file_handlers.map((f) => Object.assign({}, f, { icons: icon192, launch_type: 'single-client' })),
    share_target: {
      action: a.share_target.action, method: 'POST', enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url', files: [{ name: 'media', accept: a.share_target.accept }] },
    },
    launch_handler: suite.launch_handler,
  };
  if (!m.screenshots.length) delete m.screenshots;
  return m;
}

function buildMeta() {
  fs.writeFileSync(path.join(ROOT, 'manifest.webmanifest'), JSON.stringify(manifestJSON(), null, 2) + '\n');
  Object.keys(APPS).forEach((app) => fs.writeFileSync(path.join(ROOT, APP_MANIFEST_FILES[app]), JSON.stringify(appManifestJSON(app), null, 2) + '\n'));


  const today = new Date().toISOString().slice(0, 10);
  const urls = [''];
  for (const entry of fs.readdirSync(ROOT)) {
    const f = path.join(ROOT, entry, 'index.html');
    /* the embed viewer is noindex; a moved page (site.json "redirect", e.g. agent-mode/) only sends people on */
    if (entry !== 'embed' && fs.existsSync(f) && !/<meta http-equiv="refresh"/.test(fs.readFileSync(f, 'utf8'))) urls.push(entry + '/');
  }
  /* Pages one level down: the recipe studio sits under the recipes landing. */
  for (const sub of ['recipes/studio/', 'svg-shape-generator/studio/', 'mockup-generator/studio/']) if (fs.existsSync(path.join(ROOT, sub, 'index.html'))) urls.push(sub);
  /* The help centre's guides sit one level under /help/ (scripts/build-help.js). */
  for (const u of require('./build-help.js').pages()) if (!urls.includes(u)) urls.push(u);
  /* The format and agent guides as pages, /docs/<slug>/ (scripts/build-docs.js). */
  for (const u of require('./build-docs.js').pages()) if (!urls.includes(u)) urls.push(u);
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><priority>${u === '' ? '1.0' : ['about/', 'terms/', 'licenses/'].includes(u) ? '0.5' : '0.8'}</priority></url>`).join('\n')}\n</urlset>\n`);
  fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\n\n# AI / answer engines are welcome\nUser-agent: GPTBot\nAllow: /\nUser-agent: OAI-SearchBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

  const llms = `# JustEdit

> JustEdit has a Design Studio (with an Expert mode for colour grading, RAW and HDR, retouching, relighting and over 110 effects), a PDF Studio, 39 quick makers and ${TOOLS.length} browser tools for images, PDFs, text and everyday tasks. Editing runs on the device. Files are not uploaded, no account is required, and the site can be installed for offline use.

Key facts:
- Open source (MIT): maintained by Evergrow (https://withevergrow.com/) and based on the design agents Evergrow uses to make the media for its own blogs, with many more resources and features added for the public. Source: https://github.com/withevergrow/justedit
- Price: free, unlimited, no watermarks, no sign-up.
- Privacy: all processing happens on the user's device; no server receives files.
- Offline: a service worker caches every tool after the first visit.
- Install: choose everything, the Design Studio only or the PDF Studio only (Android/desktop via "Install app"; iOS via Safari Share → Add to Home Screen).
- Studios: Design Studio /studio/, Expert mode /studio/?mode=expert, PDF Studio /pdf-studio/, Convert to PDF /convert-to-pdf/, Convert PDF to anything (Word, Excel, CSV, PowerPoint, JPG, PNG or text) /convert-pdf/.
- Photo recipes: ${SITE}recipes/ shows free one-tap looks (warm, cool, black and white, film, and sets for weddings, holidays, travel, work, parties and family) as before and after pairs; each opens in the recipe studio ${SITE}recipes/studio/ to preview on your own photo, tune and download. A recipe is a plain list of edits with one strength slider, never code.
- Fonts: 257 free font families and 20 originals, served from this site.

${CATS.map((c) => `## ${c.name}\n\n${TOOLS.filter((t) => t.cat === c.id).map((t) => `- [${t.name}](${SITE}${t.slug}/): ${t.desc}`).join('\n')}`).join('\n\n')}

## Agent mode

A coding agent (Claude Code, Cursor, Codex, OpenCode, Antigravity and others) can make and edit designs live in the person's own browser tab: batches of operations through \`window.LEAgent\`, each one undo step, while the person watches and can pause, take over or leave notes. Nothing is uploaded.

- [Agent guide](${SITE}docs/AGENT-GUIDE.md): read once before driving the studio.
- [Studio in agent mode](${SITE}studio/): open \`${SITE}studio/?agent=1\`; the person taps "Turn on agent mode".
- [Agent kit](${SITE}agent-kit/README.md): drop-in instruction files for Claude Code, Codex/OpenCode, Cursor and Gemini.
- [Design file format](${SITE}docs/FORMAT-DESIGN.md) and its [JSON Schema](${SITE}schema/design-1.json): \`.jedesign.json\`, the plain file an agent can write.
- [Recipe workflows](${SITE}docs/FORMAT-WORKFLOW.md) and [PDF workflows](${SITE}docs/FORMAT-PDF-WORKFLOW.md).
- The same guides as web pages for people: [Docs](${SITE}docs/) (each page links its .md).
- Without a browser tab: the \`justedit\` command and its MCP server ([Command line and MCP](${SITE}docs/AGENT-CLI.md)) edit design files, PDFs and photos on the computer. Background removal runs there too: \`justedit cutout photo.jpg -o out\` (MCP \`photos_cutout\`) writes a see-through PNG with a quality report, and \`image.cutout\` needs no mask. The touch-ups the model misses run there as in the studio (\`cutout.brush\`, \`cutout.points\`, \`cutout.color\`, \`cutout.refine\` with \`matte\` for hair, \`cutout.clean\`), in \`--ops\`; the model is fetched once with \`justedit models pull --for bgremove --smallest\`.

## Expert mode and RAW

The Design Studio has a second workspace, Expert mode (${SITE}studio/?mode=expert): a develop panel, masks, scopes and over 110 effects stored as plain data on each layer (\`layer.fx\`). Agents add and change them with \`fx.add\`, \`fx.update\`, \`mask.set\` and \`adjust.add\`; \`LEAgent.catalog('fx')\` lists them. One-call helpers run through \`fx.call\` (\`composite.stage\`, \`grade.preset\`, \`creative.look\`, \`retouch.heal\`, \`relight.portrait\`; \`LEAgent.catalog('fx', 'actions')\` lists them). In the studio, \`map.generate\` makes depth, face and segment maps on the device, and \`raw.open\`, \`hdr.merge\`, \`raw.settings\` and \`raw.autoTone\` handle RAW and HDR. Template fields use \`variables.set\`, \`values.set\` and \`bulk.create\` in the studio (agent mode); on the command line and MCP, \`justedit bulk\` and \`design_bulk\` do the same. Camera RAW (DNG, and camera formats through an optional decoder) and HDR merge open in it. Depth and face maps are made on the device.

- [Expert mode](${SITE}expert/): colour grading, RAW and HDR, retouching, relighting, shadows, compositing.
- [Effect reference](${SITE}docs/FX-REFERENCE.md): every effect, parameter, range and a paste-ready \`fx\` entry.
- [RAW develop and HDR merge](${SITE}docs/RAW-HDR.md): document model and limits.
- [Command line and MCP](${SITE}docs/AGENT-CLI.md) and [For AI agents](${SITE}ai-agents/).

## SVG Shape Generator

A free, in-browser SVG shape generator that draws vector shapes from formulas in mathematics, physics and biology. Nothing is uploaded.

- Families (24): geometric tiles and tile pieces, flat Cool shapes (57, MIT), superellipse and squircle, superformula, stars and polygons, gears, flowers, rose curves, Lissajous, harmonograph, spirograph, golden, Archimedean and Fermat spirals, phyllotaxis, Voronoi, reaction–diffusion, metaballs, organic blobs, contour rings, wave interference, Chladni figures, standing waves, moiré, L-system fractals.
- 68 presets and 12 style mixes (two to six families layered with placement, opacity and blend modes).
- Output: clean SVG (no scripts or links), PNG up to 4096 px, the SVG code, or a vector layer in the Design Studio.
- [Landing page](${SITE}svg-shape-generator/), [Shape studio](${SITE}svg-shape-generator/studio/) (\`?preset=<id>\`, \`?mix=<id>\`), and inside the Design Studio: Elements › Shapes › Shapes from maths, or the full Shape studio in a window.
- [How it is built](${SITE}docs/SHAPES.md): the model, the families and the rules for clean SVG.

## Mockup generator

Puts a screenshot or design on the screen, poster or card of a photo scene, bent to its four corners, lit by the photo and cut by a mask. Drawn in the browser; nothing is uploaded.

- Scenes: 70 photos in ten styles: laptops, phones, tablets, monitors and a television, framed posters, a billboard, business cards, book and magazine covers; some hold two or three designs.
- Output: PNG, JPG or WebP at the photo's size or twice that (up to 4608 by 3072 px); original, square, 4:5, 16:9 and 9:16 shapes.
- [Landing page](${SITE}mockup-generator/), [Mockup studio](${SITE}mockup-generator/studio/) (\`?scene=<id>\`), and inside the Design Studio: Apps › Mockup studio (\`studio/?tool=mockup\`).
- [How it is built](${SITE}docs/MOCKUPS.md): the scene files, the engine and the scene pipeline.

## Optional

- [Privacy policy](${SITE}about/): what the app does with data, how the tools work and how to install them.
- [Terms of Use](${SITE}terms/): the terms for using JustEdit.
- [Help centre](${SITE}help/): step-by-step guides with screen recordings and pictures for every feature.
- [Sitemap](${SITE}sitemap.xml)
`;
  fs.writeFileSync(path.join(ROOT, 'llms.txt'), llms);
}


/* Shown by the worker when someone opens a page offline that was never saved on this device. The two studios come first,
   each with one plain line on what it does offline; every link that is not saved here is hidden by the script below. */
function buildOffline() {
  const apps = [
    ['studio/', 'Design Studio', 'drawer.photoStudio', 'Edit photos, make designs from your templates, and save them as PNG, JPG or PDF.', true],
    ['pdf-studio/', 'PDF Studio', 'drawer.pdfStudio', 'Open, fill in, sign, merge and edit PDF files.']
  ];
  const links = [['', 'Home', 'drawer.home'], ['convert-to-pdf/', 'Convert to PDF', 'drawer.convertToPdf'], ['convert-pdf/', 'Convert PDF to anything', 'drawer.convertPdf'], ['image-compressor/', 'Compress a photo'], ['merge-pdf/', 'Merge PDF'], ['help/', 'Help and guides', 'drawer.help']];
  const html = head({
    title: 'Offline | JustEdit',
    desc: 'You are offline. Everything saved on this device keeps working.',
    url: SITE + 'offline.html',
    rootRel: '/'
  }).replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex">') +
    '<main id="main" class="container" style="max-width:720px"><section class="hero"><span class="eyebrow" data-i18n="offline.eyebrow">Offline</span><h1 data-i18n="offline.title">This page is not on this device yet</h1>' +
    '<p class="lead" id="le-off-lead" data-i18n="offline.lead">You are offline, and this page was never opened here before. Everything below is saved on this device and works without a connection.</p></section>' +
    '<div class="content"><section class="card"><p id="le-off-part" hidden></p><ul id="le-off-links" style="list-style:none;padding:0;margin:0">' +
    apps.map(([u, n, k, about, main]) => `<li style="margin:0 0 1.25em"><a class="btn${main ? ' btn-primary' : ''}" href="/${u}" data-i18n="${k}">${n}</a><p style="margin:.5em 0 0">${about}</p></li>`).join('') +
    links.map(([u, n, k]) => `<li style="margin:.35em 0"><a href="/${u}"${k ? ' data-i18n="' + k + '"' : ''}>${n}</a></li>`).join('') + '</ul>' +
    '<p style="margin-top:1em"><a class="btn" href="" data-i18n="btn.tryAgain">Try again</a></p></section></div></main>' +
    /* A single-studio install keeps only its own part offline (docs/INSTALL.md): name the part that is missing and list only what is here. */
    `<script>(function(){var P=[['/pdf-studio/','The PDF Studio'],['/studio/','The Design Studio']],p=location.pathname,m=P.filter(function(x){return p.indexOf(x[0])===0})[0],el=document.getElementById('le-off-part');
if(m){el.textContent=m[1]+' is not kept offline on this device. Connect to the internet to open it; it is then saved as you use it. To keep it offline, open Storage on this device, then Downloads for offline use.';el.hidden=false}
if(!window.caches)return;var L=[].slice.call(document.querySelectorAll('#le-off-links a')),N=0;Promise.all(L.map(function(a){return caches.match(a.href,{ignoreSearch:true}).then(function(r){if(r)N++;else if(a.getAttribute('href')!=='/')a.parentNode.hidden=true}).catch(function(){})})).then(function(){if(N)return;var l=document.getElementById('le-off-lead');if(l){l.removeAttribute('data-i18n');l.textContent='You are offline, and nothing else has been saved on this device yet. Connect to the internet and open the tools you use; they are then saved here and work without a connection.'}})})();</script>` + foot('/');
  fs.writeFileSync(path.join(ROOT, 'offline.html'), html);
}

/* ---------- Service worker ---------- */
/* Never shipped to the precache: build tooling, docs, tests, infra. */
/* agent-kit, agent-demo (a Node script) and schema are for agents and editors, not for the offline app. */
/* secrets/ holds local API key files (git-ignored): never precached, listed or shipped (deploy.sh excludes it too). */
const SKIP = ['secrets', 'dist', 'scripts', 'node_modules', 'tests', 'docs', 'infra', 'sw.js', 'README.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'SECURITY.md', 'LICENSE', 'llms.txt', 'robots.txt', 'sitemap.xml', 'og.jpg', 'agent-kit', 'agent-demo', 'schema'];
function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    if (f.startsWith('.') || SKIP.includes(f)) continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(path.relative(ROOT, p).split(path.sep).join('/'));
  }
  return out;
}
/* Downloaded on request and owned by a runtime cache (listed in the storage manager), never precached.
   assets/media/: the home page's screen-recording clips (fetched only when they scroll near, never on Save-Data).
   help/: the help centre's guides (a few hundred pages; read online, kept by the worker once opened). Its front page,
   help/index.html with help.css and le-help.js, is precached so a Help link works offline (about 60 KB to transfer). */
const ON_DEMAND = /^assets\/i18n\/(?!en\.json$)|^embed\/|^help\/(?!index\.html$)|^assets\/js\/le-embed\.js$|^assets\/css\/embed\.css$|^assets\/js\/expert\/mock-fx\.js$|^tools\/(?!index\.html$)|^agent-kit\/|^examples\/|^assets\/vendor\/raw-decoder\/|^assets\/vendor\/heic-decoder\/|^assets\/js\/raw\/(?!le-raw-studio\.js$)|^assets\/fonts\/originals\/|^assets\/vendor\/tesseract\/|^assets\/vendor\/pdf-lib-crypt|^assets\/vendor\/ort|^assets\/engine\/|^labs\/|^assets\/fonts\/library\/|^assets\/fonts\/(cjk|previews)\/|^assets\/data\/fonts-(cjk|details)\.json$|^assets\/data\/(lucide|phosphor|emoji)\.json$|^assets\/data\/withicons\/|^assets\/data\/templates\/gallery\/|^assets\/data\/resume\/|^assets\/data\/xmas\/|^assets\/data\/text-layouts\.json$|^assets\/photos\/|^assets\/data\/collages\/|^assets\/data\/illustrations\/|^assets\/data\/3d\/|^assets\/vendor\/three\/|^assets\/vendor\/maplibre\/|^assets\/models\/|^assets\/screenshots\/|^assets\/downloads\/|^assets\/media\/|^assets\/js\/le-pet-brain(?:-worker)?\.js$|^assets\/data\/pet-brain\.json$|^assets\/data\/models\.json$|^assets\/js\/pets\/|^assets\/css\/agents-landing\.css$|^assets\/img\/agents\/[\w-]+\.webp$/;
/* The agents.justedit.io landing's own files (assets/css/agents-landing.css, assets/img/agents/*.webp) are on demand: the
   landing is not part of the offline editor. They ship with assets/* to both buckets (scripts/deploy.sh). */
/* If one of these fails to download, the new version is not installed (the old one keeps working). */
const CRITICAL = ['./', './offline.html', './studio/', './assets/js/app.js', './assets/css/app.css', './assets/css/le-skins.css', './assets/js/le-pwa.js', './assets/css/le-pwa.css', './manifest.webmanifest'];
/* agents.justedit.io serves the studio only (no home page): its worker (dist/agents/sw.js, uploaded as /sw.js by
   scripts/deploy.sh --target agents) precaches the studio and the assets, and only these files are fatal at install. */
const CRITICAL_AGENTS = ['./studio/', './offline.html', './assets/js/app.js', './assets/css/app.css', './assets/css/le-skins.css', './assets/js/le-pwa.js', './assets/css/le-pwa.css', './manifest.webmanifest'];
const AGENTS_SW = 'dist/agents/sw.js';
function agentsPrecache(list) {
  return (list || precacheList()).filter((u) => u === './offline.html' || /^\.\/manifest[\w-]*\.webmanifest$/.test(u) || u.indexOf('./studio/') === 0 || u.indexOf('./assets/') === 0);
}

function precacheList() {
  const d = packDecision();
  return walk(ROOT).filter((f) => !ON_DEMAND.test(f) && !PAGES.notPrecached(f))
    .filter((f) => d.expertWithBasic || !EXPERT.test(f))
    .filter((f) => d.basicFirstVisit || CRITICAL.includes(asUrl(f)))
    .map(asUrl).sort();
}
function asUrl(f) { return './' + (f.endsWith('index.html') ? f.replace(/index\.html$/, '') : f); }

/* ---------- Packs and the 40 MB rule (docs/DOWNLOADS.md) ----------
   Basic editor  = what the worker precaches (pages, studios, tools, built-in data), minus the Expert files.
   Models        = on-device models and their runtimes that ship on this copy of the app.
   Expert mode = assets/js/fx/**, assets/js/expert/**, assets/css/expert.css (by path rule, so new files are picked up).
   Fonts library and icon packs are not "the editor": they follow usage and the Everything button.
   Transfer size: gzip for text files (CloudFront compresses those; it may serve Brotli, which is smaller), raw bytes for
   binaries (models, .wasm, images, fonts), because CloudFront only compresses the content types on its list. */
const EXPERT = /^assets\/js\/(fx|expert)\/|^assets\/css\/expert\.css$/;
/* assets/models/pro/ (100-480 MB each) is left out: each large background remover downloads only when the person picks it
   (le-bgremove-pro.js), never as part of a pack. The same goes for the object remover (assets/models/inpaint/, 28 and
   208 MB) and the photo enhancer (assets/models/enhance/). */
/* The text reader's models likewise: High accuracy (about 139 MB), the per-script readers and the line-orientation model
   download only when a read needs them. Only the Standard reader (about 31 MB) is part of the model packs. */
const MODELS = /^assets\/models\/(?!pro\/|inpaint\/|enhance\/|ocr\/paddle\/)|^assets\/models\/ocr\/paddle\/ppocr6-small-(?:det|rec)\.onnx$|^assets\/models\/ocr\/paddle\/ppocr6-small-rec\.dict\.txt$|^assets\/vendor\/ort\/|^assets\/vendor\/tesseract\//;
const FONT_LIBRARY = /^assets\/fonts\/library\//;
const ICON_PACKS = /^assets\/data\/withicons\//;
const PACK_MB = 1024 * 1024;
/* Owner rule, 18 Nov 2026: the whole editor may be up to 40 MB with media assets, raster images excluded (they follow use). */
const WHOLE_EDITOR_LIMIT = 40 * PACK_MB;
const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif)$/i;
const noImages = (list) => list.filter((x) => !IMAGE_EXT.test(x.u));
const TEXT_EXT = /\.(html?|m?js|css|json|svg|webmanifest|txt|xml|md)$/i;
/* What each model file is, for the storage manager (x-le-model on the stored copy; matches the features' own ids). */
function modelIdOf(f) {
  if (/^assets\/vendor\/ort\//.test(f)) return 'ai-engine';
  if (/^assets\/vendor\/tesseract\//.test(f)) return 'ocr-engine';
  /* the classic reader's sharper data (best_int, scripts/fetch-ocr-data.js --best-int) */
  const b = /^assets\/models\/ocr\/best\/(\w+)\.traineddata$/.exec(f);
  if (b) return 'ocr-best-' + b[1];
  const m =/^assets\/models\/ocr\/(?:more\/)?(\w+)\.traineddata$/.exec(f);
  if (m) return 'ocr-' + m[1];
  /* PaddleOCR text reader (assets/js/le-ocr-paddle.js): <id>.onnx is the model, <id>.dict.txt its letters */
  const p = /^assets\/models\/ocr\/paddle\/([\w-]+)\.(onnx|dict\.txt)$/.exec(f);
  if (p) return p[2] === 'onnx' ? p[1] : p[1] + '-dict';
  return path.basename(f).replace(/\.(onnx|ort|bin|json|tflite)$/i, '');
}
/* Feature id (LE.downloads.used) -> the files it needs. Background fetching uses these. */
const FEATURE_FILES = {
  cutout: /^assets\/vendor\/ort\/|^assets\/models\/u2netp\.onnx$/,
  ocr: /^assets\/vendor\/tesseract\/|^assets\/models\/ocr\/eng\.traineddata$|^assets\/vendor\/ort\/|^assets\/models\/ocr\/paddle\/ppocr6-small-(?:det|rec)\.onnx$|^assets\/models\/ocr\/paddle\/ppocr6-small-rec\.dict\.txt$/,
  expert: EXPERT
};

/* gzip sizes are cached by path, size and mtime (node_modules/.cache is ignored by git). */
const GZ_CACHE_FILE = path.join(ROOT, 'node_modules', '.cache', 'justedit', 'gzip-sizes.json');
let gzCache = null;
function gzipSize(f) {
  if (!gzCache) { try { gzCache = JSON.parse(fs.readFileSync(GZ_CACHE_FILE, 'utf8')); } catch (e) { gzCache = {}; } gzCache.__dirty = false; }
  const st = fs.statSync(path.join(ROOT, f));
  const key = f + '|' + st.size + '|' + Math.round(st.mtimeMs);
  if (gzCache[key] == null) { gzCache[key] = require('zlib').gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length; gzCache.__dirty = true; }
  return gzCache[key];
}
function saveGzCache() {
  if (!gzCache || !gzCache.__dirty) return;
  try { fs.mkdirSync(path.dirname(GZ_CACHE_FILE), { recursive: true }); delete gzCache.__dirty; fs.writeFileSync(GZ_CACHE_FILE, JSON.stringify(gzCache)); } catch (e) { /* read-only checkout: fine */ }
}
function fileInfo(f) {
  const raw = fs.statSync(path.join(ROOT, f)).size;
  const gzip = gzipSize(f);
  /* The AI engine travels as its Brotli copy (assets/engine/). */
  if (ENGINE_FILES[f]) return { u: asUrl(f), raw, gzip, transfer: ENGINE_FILES[f].packed };
  /* CloudFront compresses text between 1,000 bytes and 10 MB; everything else travels as is. */
  return { u: asUrl(f), raw, gzip, transfer: TEXT_EXT.test(f) && raw >= 1000 && raw <= 10000000 ? Math.min(gzip, raw) : raw };
}
function totals(list) {
  return list.reduce((a, x) => ({ count: a.count + 1, raw: a.raw + x.raw, gzip: a.gzip + x.gzip, transfer: a.transfer + x.transfer }), { count: 0, raw: 0, gzip: 0, transfer: 0 });
}
const PACKS_JSON = 'assets/data/packs.json';
let packCache = null, packCacheTracked = null;
/* Model files git ignores (fetched by scripts/fetch-*.js into a checkout): left out when o.tracked, so a check of the committed
   packs.json gives the same answer with or without them on disk. */
function ignoredFiles() {
  try {
    const out = require('child_process').execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', '--', 'assets/models', 'assets/vendor'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return new Set(out.split(/\r?\n/).filter(Boolean));
  } catch (e) { return new Set(); }
}
/* Sizes of every pack from the files on disk, and the two decisions of the 40 MB rule. o.tracked: without git-ignored models. */
function packSizes(o) {
  const tracked = !!(o && o.tracked);
  if (tracked ? packCacheTracked : packCache) return tracked ? packCacheTracked : packCache;
  const skip = tracked ? ignoredFiles() : null;
  const all = walk(ROOT).filter((f) => !skip || !skip.has(f));
  const editor = all.filter((f) => !ON_DEMAND.test(f) && !PAGES.notPrecached(f) && f !== PACKS_JSON);
  const basic = editor.filter((f) => !EXPERT.test(f)).map(fileInfo);
  const expert = all.filter((f) => EXPERT.test(f) && !ON_DEMAND.test(f)).map(fileInfo);   /* test-only files such as the mock registry are never part of a pack */
  const models = all.filter((f) => MODELS.test(f)).map((f) => Object.assign(fileInfo(f), { model: modelIdOf(f) }));
  const fonts = totals(all.filter((f) => FONT_LIBRARY.test(f)).map(fileInfo));
  const icons = totals(all.filter((f) => ICON_PACKS.test(f) && /\.json$/.test(f)).map(fileInfo));
  saveGzCache();
  const b = totals(basic), e = totals(expert), m = totals(models);
  const bCount = totals(noImages(basic)).transfer, eCount = totals(noImages(expert)).transfer;
  const basicFirstVisit = bCount < WHOLE_EDITOR_LIMIT;
  const expertWithBasic = basicFirstVisit && bCount + eCount < WHOLE_EDITOR_LIMIT;
  const res = { basic, expert, models, fonts, icons, b, e, m, basicFirstVisit, expertWithBasic, bCount, eCount };
  if (tracked) packCacheTracked = res; else packCache = res;
  return res;
}
function packDecision(o) {
  /* The decision only depends on sizes; tests may pin it with LE_PACK_DECISION=split|whole. */
  if (process.env.LE_PACK_DECISION === 'split') return { basicFirstVisit: true, expertWithBasic: false };
  if (process.env.LE_PACK_DECISION === 'whole') return { basicFirstVisit: true, expertWithBasic: true };
  const s = packSizes(o);
  return { basicFirstVisit: s.basicFirstVisit, expertWithBasic: s.expertWithBasic };
}
function packsJSON(version, o) {
  const s = packSizes(o);
  const d = packDecision(o);
  const sum = (...xs) => xs.reduce((a, x) => ({ count: a.count + x.count, raw: a.raw + x.raw, gzip: a.gzip + x.gzip, transfer: a.transfer + x.transfer }), { count: 0, raw: 0, gzip: 0, transfer: 0 });
  const featureFiles = {};
  Object.keys(FEATURE_FILES).forEach((k) => { featureFiles[k] = s.basic.concat(s.expert, s.models).filter((x) => FEATURE_FILES[k].test(x.u.slice(2))).map((x) => x.u); });
  return {
    version: version || VERSION,
    note: 'Generated by scripts/build.js. transfer = gzip for text files (CloudFront may serve Brotli, which is smaller), raw bytes for binaries. Sizes in bytes.',
    limit: WHOLE_EDITOR_LIMIT,
    decision: {
      basicFirstVisit: d.basicFirstVisit,
      expertWithBasic: d.expertWithBasic,
      basicTransfer: s.b.transfer,
      basicPlusExpertTransfer: s.b.transfer + s.e.transfer,
      basicCounted: s.bCount,                      /* what the 40 MB rule measures: transfer without raster images */
      basicPlusExpertCounted: s.bCount + s.eCount,
      text: (d.basicFirstVisit ? 'Basic editor is under 40 MB (images excluded): it downloads whole on the first visit.' : 'Basic editor is 40 MB or more (images excluded): it downloads feature by feature.') + ' ' +
        (d.expertWithBasic ? 'Basic + Expert is under 40 MB (images excluded): Expert joins the first download.' : 'Basic + Expert is 40 MB or more (images excluded): Expert downloads the first time it is used, then stays offline.')
    },
    packs: [
      Object.assign({ id: 'basic', name: 'Basic editor', about: 'Design Studio, PDF Studio and every tool' }, s.b, { files: s.basic }),
      Object.assign({ id: 'basic+models', name: 'Basic editor + models', about: 'Adds background removal and text recognition', includes: ['basic', 'models'] }, sum(s.b, s.m)),
      Object.assign({ id: 'expert', name: 'Expert mode', about: 'Expert mode and its effects' }, s.e, { files: s.expert }),
      Object.assign({ id: 'all', name: 'Everything', about: 'Both editors, all models, every font and icon style', includes: ['basic', 'models', 'expert', 'fonts', 'icons'] }, sum(s.b, s.m, s.e, s.fonts, s.icons)),
      Object.assign({ id: 'models', name: 'Models', about: 'On-device AI: background remover and text recognition', hidden: true }, s.m, { files: s.models })
    ],
    extras: { fonts: s.fonts, icons: s.icons },
    features: featureFiles
  };
}
/* ---------- App parts: what each installed app keeps offline (docs/INSTALL.md) ----------
   The Basic editor is split four ways, by following what each studio page really loads:
     core   the shell every page needs (app.js, styles, install/downloads/support code, icons, manifests, home, offline
            page) plus what both studios load (engine, objects, fonts, assets)
     design what only the Design Studio loads (and the Expert files when they join the first download)
     pdf    what only the PDF Studio loads
     tools  everything else: tool pages, hubs, feature pages, convert, makers pages, their images
   "Loads" = <script src>, <link href>, LE.modules.defer srcs and url() in the pages, then string paths such as
   'assets/vendor/pdf.min.js' inside the code they load, followed to the end. A folder named in code with three or more
   segments ('assets/js/makers/') counts as all of its files. Installed suite = all four parts (as before). */
const APP_PARTS = { suite: ['core', 'design', 'pdf', 'tools'], design: ['core', 'design'], pdf: ['core', 'pdf'] };
const PART_NAMES = { core: 'Shared app files', design: 'Design Studio', pdf: 'PDF Studio', tools: 'Tools and pages' };
const PART_PAGES = { design: 'studio/index.html', pdf: 'pdf-studio/index.html', core: 'offline.html' };
let partCache = null;
function refsOf(f, known) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const dir = path.posix.dirname(f);
  const out = new Set();
  const add = (rel, base) => {
    rel = rel.split(/[?#]/)[0];
    if (!rel || /^(https?:|data:|blob:|#|mailto:)/.test(rel)) return;
    const p = path.posix.normalize(rel.startsWith('/') ? rel.slice(1) : path.posix.join(base, rel)).replace(/\/$/, '');
    if (known.has(p)) out.add(p);
    else if (known.has(p.replace(/\/?$/, '/index.html'))) out.add(p.replace(/\/?$/, '/index.html'));
    else if (/\/$/.test(rel) && p.split('/').length >= 3) known.forEach((k) => { if (k.indexOf(p + '/') === 0 && k.slice(p.length + 1).indexOf('/') < 0) out.add(k); });
  };
  const byName = (name) => { const hits = []; known.forEach((k) => { if (k.indexOf('assets/') === 0 && path.posix.basename(k) === name) hits.push(k); }); if (hits.length === 1) out.add(hits[0]); };
  /* Pages: what they load (src=, and href= on <link>), not where their links go. */
  if (/\.html$/.test(f)) {
    let m; const re = /\ssrc\s*=\s*["']([^"']+)["']/g; while ((m = re.exec(text))) add(m[1], dir);
    const lk = /<link\b[^>]*\shref\s*=\s*["']([^"']+)["'][^>]*>/g; while ((m = lk.exec(text))) if (!/rel=["']?(canonical|alternate)/.test(m[0])) add(m[1], dir);
  }
  if (/\.(html|css)$/.test(f)) { let m; const re = /url\(\s*["']?([^"')]+)["']?\s*\)/g; while ((m = re.exec(text))) add(m[1], dir); }
  /* Code and inline scripts name files from the site root (BASE + 'assets/...') or relative to the page ('../assets/...'). */
  let m; const re = /["'`]((?:\.\.\/|\.\/)*assets\/[\w./-]+)["'`]/g;
  while ((m = re.exec(text))) { const rel = m[1]; add(rel.replace(/^(\.\.\/|\.\/)+/, ''), ''); if (/^\.\.\//.test(rel)) add(rel, dir); }
  /* Code that builds a path from a folder and a bare file name (asset('mammoth.browser.min.js')): match the name when it is unique. */
  if (/\.js$/.test(f)) { const bare = /["']([\w.-]+\.(?:js|css|wasm|json))["']/g; while ((m = bare.exec(text))) byName(m[1]); }
  return out;
}
function closure(start, known) {
  const seen = new Set();
  const queue = start.filter((f) => known.has(f));
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    seen.add(f);
    if (/\.(html|js|css)$/.test(f)) refsOf(f, known).forEach((r) => { if (!seen.has(r)) queue.push(r); });
  }
  return seen;
}
/* { core, design, pdf, tools }: lists of file rows (same rows as the Basic pack), plus the part of every url. */
function appParts() {
  if (partCache) return partCache;
  const s = packSizes();
  const d = packDecision();
  const rows = s.basic.concat(d.expertWithBasic ? s.expert : []);
  const fileOf = (u) => u.slice(2).replace(/(^|\/)$/, '$1index.html');
  const known = new Set(rows.map((r) => fileOf(r.u)));
  const shell = closure([PART_PAGES.core, 'assets/js/app.js', 'assets/js/le-i18n.js', 'assets/i18n/en.json', 'assets/css/app.css', 'assets/css/le-skins.css'], known);
  const design = closure([PART_PAGES.design], known);
  const pdf = closure([PART_PAGES.pdf], known);
  const always = (f) => /^manifest[\w-]*\.webmanifest$/.test(f) || /^assets\/icons\//.test(f) || f === 'index.html' || f === 'offline.html' || f === PACKS_JSON;
  const partOfFile = (f) => {
    if (shell.has(f) || always(f) || (design.has(f) && pdf.has(f))) return 'core';
    if (EXPERT.test(f) || design.has(f)) return 'design';
    if (pdf.has(f)) return 'pdf';
    return 'tools';
  };
  const out = { core: [], design: [], pdf: [], tools: [] };
  const of = {};
  rows.forEach((r) => { const p = partOfFile(fileOf(r.u)); out[p].push(r); of[r.u] = p; });
  partCache = { parts: out, of };
  return partCache;
}
/* Precache list of one app: the suite list filtered to its parts (the suite itself is unchanged). */
function precacheListFor(app) {
  const list = precacheList();
  if (!APPS[app]) return list;
  const { of } = appParts();
  const keep = APP_PARTS[app];
  return list.filter((u) => keep.indexOf(of[u] || 'core') >= 0);
}
function partsJSON() {
  const { parts } = appParts();
  const t = (l) => totals(l);
  const out = {};
  Object.keys(parts).forEach((p) => { out[p] = Object.assign({ id: p, name: PART_NAMES[p] }, t(parts[p]), { files: parts[p].map((r) => r.u) }); });
  const apps = {};
  Object.keys(APP_PARTS).forEach((a) => {
    const x = APP_PARTS[a].reduce((acc, p) => ({ count: acc.count + out[p].count, raw: acc.raw + out[p].raw, gzip: acc.gzip + out[p].gzip, transfer: acc.transfer + out[p].transfer }), { count: 0, raw: 0, gzip: 0, transfer: 0 });
    apps[a] = Object.assign({ id: a, parts: APP_PARTS[a], manifest: APP_MANIFEST_FILES[a], scope: a === 'suite' ? '/' : APPS[a].scope.replace(/^\./, ''), start: a === 'suite' ? '/' : APPS[a].start_url.replace(/^\./, '') }, x);
  });
  return { parts: out, apps };
}

function buildPacks() {
  const j = packsJSON();
  Object.assign(j, partsJSON());
  fs.writeFileSync(path.join(ROOT, PACKS_JSON), JSON.stringify(j) + '\n');
  const mb = (n) => (n / PACK_MB).toFixed(1) + ' MB';
  j.packs.forEach((p) => console.log(`  ${p.name.padEnd(22)} ${String(p.count).padStart(4)} files  raw ${mb(p.raw).padStart(9)}  gzip ${mb(p.gzip).padStart(9)}  transfer ${mb(p.transfer).padStart(9)}`));
  console.log('  ' + j.decision.text);
  console.log('Parts and apps (docs/INSTALL.md):');
  Object.keys(j.parts).forEach((k) => { const p = j.parts[k]; console.log(`  ${p.name.padEnd(22)} ${String(p.count).padStart(4)} files  raw ${mb(p.raw).padStart(9)}  transfer ${mb(p.transfer).padStart(9)}`); });
  Object.keys(j.apps).forEach((k) => { const a = j.apps[k]; console.log(`  app ${k.padEnd(18)} ${String(a.count).padStart(4)} files  raw ${mb(a.raw).padStart(9)}  transfer ${mb(a.transfer).padStart(9)}  (${a.parts.join(' + ')})`); });
  return j;
}

/* The worker itself. Written as a real function so it is syntax-checked here, then serialized into sw.js.
   Caches:
     le-app-<version>  everything in ASSETS, cache-first. A new version installs beside it and waits
                       until the person says "Update" or no open tab has work in progress.
     le-fonts-v1       font library files, cache-first, size-capped (LRU).
     le-assets-v1      graphics JSON (icon packs, collage layouts), stale-while-revalidate, size-capped (LRU).
     le-photos-v1      collage pool photos, cache-first, size-capped (LRU).
     le-models-v1      on-device AI: model files are stored by the feature that downloads them (with an
                       x-le-model header) and only served from here; the AI engine (assets/vendor/ort*)
                       is stored here on first use. Never precached, never trimmed automatically.
     le-share-v1       files shared to the app from the system share sheet until the studio picks them up.
   PARTS (docs/INSTALL.md): { parts: { core, design, pdf, tools: [urls] }, bytes: { part: transfer }, full, limit }.
   le-packs-v1 ./__packs/app holds { app, keep: [parts] } once a single studio is installed; without it (a browser visit or
   the whole suite) a version downloads ASSETS exactly as before. */
function swMain(VERSION, ASSETS, CRITICAL, EXPERT_FILES, PARTS) {
  'use strict';
  var CACHE = 'le-app-' + VERSION;
  var RT = { fonts: 'le-fonts-v1', assets: 'le-assets-v1', photos: 'le-photos-v1', models: 'le-models-v1', share: 'le-share-v1' };
  /* le-packs-v1 holds one marker per pack the person downloaded (docs/DOWNLOADS.md), so a new version keeps them offline. */
  RT.packs = 'le-packs-v1';
  var KEEP = [RT.fonts, RT.assets, RT.photos, RT.models, RT.share, RT.packs];
  var MB = 1024 * 1024;
  var caps = {};
  caps[RT.fonts] = 120 * MB;
  caps[RT.assets] = 600 * MB;
  caps[RT.photos] = 80 * MB;
  var puts = {};

  function post(msg) {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      list.forEach(function (c) { c.postMessage(msg); });
    });
  }
  /* A redirected response cannot answer a navigation, so store a clean copy. */
  function plain(res) {
    if (!res.redirected) return Promise.resolve(res);
    return res.blob().then(function (b) { return new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers }); });
  }
  /* One missing file must not break the install: six lanes, failures collected, only CRITICAL files are fatal. */
  /* The Expert files join a version's own download when they are not part of the first visit but the person downloaded them once. */
  /* What this device keeps offline: the installed app's parts plus the shared core (a cache entry, so it survives updates). */
  var OPTIONAL = ['design', 'pdf', 'tools'];
  function kept() {
    return caches.open(RT.packs).then(function (c) { return c.match('./__packs/app'); }).then(function (r) { return r ? r.json() : null; }).then(function (j) {
      var keep = j && Array.isArray(j.keep) ? j.keep.filter(function (p) { return OPTIONAL.indexOf(p) >= 0; }) : null;
      return keep && OPTIONAL.some(function (p) { return keep.indexOf(p) < 0; }) ? keep : null;
    }).catch(function () { return null; });
  }
  function partFiles(keep) {
    if (!keep || !PARTS || !PARTS.parts) return ASSETS;
    var ids = ['core'].concat(keep);
    var urls = [];
    var bytes = 0;
    ids.forEach(function (p) { urls = urls.concat(PARTS.parts[p] || []); bytes += (PARTS.bytes && PARTS.bytes[p]) || 0; });
    /* Under the 40 MB rule the kept parts come whole, as the suite does; above it only their critical files. */
    if (PARTS.full || bytes < PARTS.limit) return urls;
    return ASSETS.filter(function (u) { return urls.indexOf(u) >= 0; });
  }
  function appFiles() {
    var expert = EXPERT_FILES.length ? caches.open(RT.packs).then(function (c) { return c.match('./__packs/expert'); }).then(function (hit) { return !!hit; }, function () { return false; }) : Promise.resolve(false);
    return Promise.all([expert, kept()]).then(function (r) {
      var list = partFiles(r[1]);
      if (r[0] && (!r[1] || r[1].indexOf('design') >= 0)) list = list.concat(EXPERT_FILES);
      return list;
    }, function () { return ASSETS; });
  }
  /* First use of an Expert file that was not part of the first visit: keep the whole Expert mode offline from now on. */
  var EXPERT_ABS = EXPERT_FILES.map(function (u) { return new URL(u, self.location).href; });
  function isExpert(url) { return EXPERT_ABS.length && EXPERT_ABS.indexOf(url.origin + url.pathname) >= 0; }
  var expertBusy = null;
  function expertFirstUse() {
    if (expertBusy) return expertBusy;
    expertBusy = caches.open(RT.packs).then(function (pk) {
      return pk.match('./__packs/expert').then(function (hit) {
        if (hit) return null;
        return pk.put('./__packs/expert', new Response(String(Date.now()))).then(function () {
          return packJob({ id: 'pack:expert', name: 'Expert mode', files: EXPERT_FILES.map(function (u) { return { u: u }; }) });
        });
      });
    }).catch(function () {}).then(function () { expertBusy = null; });
    return expertBusy;
  }
  /* The download yields to the person (docs/LOADING.md, "The worker yields"). Six lanes when nobody is waiting; two while
     an open page says it has requests of its own in flight or was just tapped ('le-pace', sent by app.js). The page's word
     lasts a few seconds and is renewed while it stays true, so a closed or crashed tab can never hold the download back.
     Only the pace changes: the same files, the same cache: 'reload', the same result. */
  var PACE = { full: 6, slow: 2, until: 0, wake: [] };
  function laneCount() { return Date.now() < PACE.until ? PACE.slow : PACE.full; }
  function setPace(busy, ms) {
    PACE.until = busy ? Date.now() + Math.max(500, Math.min(+ms || 4000, 15000)) : 0;
    if (!busy) PACE.wake.slice().forEach(function (fn) { fn(); });
  }
  /* The open studio's own files first: what must be there (CRITICAL), then the shared core and the part of the studio a
     page is showing, then everything else in its usual order. A first visit that ends early keeps the most useful part
     of the HTTP cache warm, and the first taps find their files already asked for. */
  function openParts() {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      var ids = {};
      list.forEach(function (cl) {
        var p = '';
        try { p = new URL(cl.url).pathname; } catch (e) {}
        if (/\/pdf-studio\//.test(p)) ids.pdf = 1;
        else if (/\/studio\//.test(p)) ids.design = 1;
      });
      return Object.keys(ids);
    }, function () { return []; });
  }
  function ordered(LIST, open) {
    if (!PARTS || !PARTS.parts) return LIST.slice();
    var rank = {};
    (PARTS.parts.core || []).forEach(function (u) { rank[u] = 1; });
    open.forEach(function (id) { (PARTS.parts[id] || []).forEach(function (u) { rank[u] = 1; }); });
    CRITICAL.forEach(function (u) { rank[u] = 0; });
    return LIST.map(function (u, i) { return { u: u, i: i, r: rank[u] === undefined ? 2 : rank[u] }; })
      .sort(function (a, b) { return a.r - b.r || a.i - b.i; }).map(function (x) { return x.u; });
  }
  function precache(name) {
    return Promise.all([caches.open(name), appFiles(), openParts()]).then(function (r) {
      var c = r[0], LIST = r[1];
      var queue = ordered(LIST, r[2]);
      var failed = [];
      return new Promise(function (resolve) {
        var active = 0, timer = 0, over = false;
        function finish() {
          if (over) return;
          over = true;
          clearTimeout(timer);
          PACE.wake = PACE.wake.filter(function (fn) { return fn !== pump; });
          resolve({ count: LIST.length - failed.length, failed: failed });
        }
        function one(u) {
          active++;
          fetch(new Request(u, { cache: 'reload', credentials: 'same-origin' })).then(function (res) {
            if (!res.ok) throw new Error(String(res.status));
            return plain(res).then(function (r) { return c.put(u, r); });
          }).catch(function () { failed.push(u); }).then(function () { active--; pump(); });
        }
        function pump() {
          if (over) return;
          var n = laneCount();
          PACE.lanes = n;
          while (queue.length && active < n) one(queue.shift());
          if (!queue.length && !active) { finish(); return; }
          /* Back to full speed by itself when the page's word runs out. */
          clearTimeout(timer);
          if (queue.length && n < PACE.full) timer = setTimeout(pump, Math.max(50, PACE.until - Date.now() + 20));
        }
        PACE.wake.push(pump);
        pump();
      });
    });
  }

  self.addEventListener('install', function (e) {
    var first = !self.registration.active;
    e.waitUntil(precache(CACHE).then(function (r) {
      var bad = r.failed.filter(function (u) { return CRITICAL.indexOf(u) >= 0; });
      if (bad.length) throw new Error('Could not save ' + bad.join(', ') + ' for offline use');
      /* The very first install has nothing open to protect, so it may take over at once. A later version takes over as
         soon as it is downloaded unless an open tab has work in progress (that tab saves first, then it applies). */
      if (first) self.skipWaiting();
      else e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        return Promise.all(list.map(askBusy));
      }).then(function (busy) { if (!busy.some(Boolean)) self.skipWaiting(); }).catch(function () {}));
      return post({ type: 'le-installed', version: VERSION, first: first, count: r.count, failed: r.failed });
    }).catch(function (err) {
      return caches.delete(CACHE).then(function () { throw err; });
    }));
  });

  self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && KEEP.indexOf(k) < 0 && (k.indexOf('le-app-') === 0 || /^it-\d+$/.test(k));
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }).then(function () {
      return post({ type: 'le-activated', version: VERSION });
    }));
  });

  /* ---- Size-capped runtime caches. Cache.keys() is insertion order; a hit re-inserts the entry, so the
     front of the list is the least recently used. Entries carry x-le-bytes / x-le-at when this worker stored them. */
  function entrySize(res) {
    if (!res) return Promise.resolve(0);
    var n = Number(res.headers.get('x-le-bytes')) || Number(res.headers.get('content-length'));
    if (n) return Promise.resolve(n);
    return res.blob().then(function (b) { return b.size; }, function () { return 0; });
  }
  function stamp(res) {
    return res.blob().then(function (b) {
      var h = new Headers(res.headers);
      h.set('x-le-bytes', String(b.size));
      h.set('x-le-at', String(Date.now()));
      h.set('x-le-ver', VERSION);
      return new Response(b, { status: res.status, statusText: res.statusText, headers: h });
    });
  }
  /* Site pictures and data keep their names when a release changes them. A stored copy is checked once per version: a
     conditional request (a few hundred bytes when nothing changed) asks the server, and the copy is served if the network
     is slow or offline. Without this a changed picture would stay old on this device forever. */
  function checked(hit) { return hit.headers.get('x-le-ver') === VERSION; }
  function ask(req) { return fetch(req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' })); }
  function withTimeout(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }
  function trim(name, cap) {
    if (!cap || KEEP.indexOf(name) < 0 || name === RT.models) return Promise.resolve({ removed: 0 });
    return caches.open(name).then(function (c) {
      return c.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return c.match(k).then(entrySize); })).then(function (sizes) {
          var total = sizes.reduce(function (a, b) { return a + b; }, 0);
          var jobs = [];
          for (var i = 0; i < keys.length && total > cap; i++) { total -= sizes[i]; jobs.push(c.delete(keys[i])); }
          return Promise.all(jobs).then(function () { return { removed: jobs.length }; });
        });
      });
    });
  }
  function store(e, name, req, res) {
    return caches.open(name).then(function (c) {
      return stamp(res).then(function (r) { return c.put(req, r); });
    }).then(function () {
      puts[name] = (puts[name] || 0) + 1;
      if (caps[name] && puts[name] % 10 === 1) return trim(name, caps[name]);
    });
  }
  function touch(e, name, req, hit) {
    var at = Number(hit.headers.get('x-le-at')) || 0;
    if (Date.now() - at < 6 * 3600 * 1000) return;
    var copy = hit.clone();
    e.waitUntil(caches.open(name).then(function (c) { return stamp(copy).then(function (r) { return c.put(req, r); }); }).catch(function () {}));
  }
  /* Runtime caches: cache-first (revalidate=false) or stale-while-revalidate (revalidate=true). */
  function runtime(e, name, revalidate, lru) {
    var req = e.request;
    return caches.open(name).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) {
      /* A page asking for a fresh copy (fetch(url, { cache: 'reload' })) gets the network first, the cached copy offline. */
      var fresh = req.cache === 'reload' || req.cache === 'no-cache' || req.cache === 'no-store';
      var stale = hit && lru && !checked(hit);
      if (hit && !revalidate && !fresh && !stale) { if (lru) touch(e, name, req, hit); return hit; }
      var net = ask(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          e.waitUntil((lru ? store(e, name, req, copy) : caches.open(name).then(function (c) { return c.put(req, copy); })).catch(function () {}));
        }
        return res;
      }).catch(function (err) { if (hit) return hit; throw err; });
      if (hit && stale && !fresh) { e.waitUntil(net.catch(function () {})); return withTimeout(net.catch(function () { return hit; }), 4000).then(function (r) { return r || hit; }); }
      if (hit && !fresh) { e.waitUntil(net.catch(function () {})); return hit; }
      return net;
    });
  }

  /* The template catalog's pointer (docs/TEMPLATE-CATALOG.md): always the network (a conditional request), the stored copy
     only when the network fails. Never stale-while-revalidate: a publish must reach an open tab on its next check. */
  function latest(e, name) {
    var req = e.request;
    return ask(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        e.waitUntil(caches.open(name).then(function (c) { return c.put(req, copy); }).catch(function () {}));
      }
      return res;
    }).catch(function (err) {
      return caches.open(name).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) { if (hit) return hit; throw err; });
    });
  }

  /* Data this version downloaded up front (packs.json, the help index, en.json) is in its own cache, not in le-assets-v1:
     serve that copy first (a page asking for a fresh copy gets the network, and this copy offline). Without it these files
     failed offline whenever the runtime cache had not seen them, as on a first visit. */
  function own(e, then) {
    var req = e.request;
    var fresh = req.cache === 'reload' || req.cache === 'no-cache' || req.cache === 'no-store';
    return caches.open(CACHE).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) {
      if (!hit) return then();
      if (!fresh) return hit;
      return ask(req).then(function (res) { return res && res.ok ? res : hit; }, function () { return hit; });
    }, function () { return then(); });
  }

  /* Template pictures (previews/<id>.webp?v=<revision>): what the person has seen is kept in le-assets-v1, never the whole
     gallery up front (about 7 MB). With a revision the exact copy is used and older revisions of it are dropped; without
     one the copy is checked once per version. Offline, any stored copy beats a grey box. Seeing a template also keeps its
     design (t/<id>.json, about 9 KB, 2 KB to transfer) so it opens offline; two at a time, and never on Save-Data. */
  var slow = [], slowBusy = 0;
  function gently(job) {
    return new Promise(function (done) {
      slow.push(function () { return job().then(done, done); });
      pump();
    });
  }
  function pump() {
    while (slowBusy < 2 && slow.length) {
      slowBusy++;
      slow.shift()().then(function () { slowBusy--; pump(); });
    }
  }
  function saveData() { var c = self.navigator && self.navigator.connection; return !!(c && c.saveData); }
  function keepDesign(url) {
    var m = /\/previews\/([\w-]{1,80})\.webp$/.exec(url.pathname);
    if (!m || saveData()) return Promise.resolve(0);
    var d = new URL('../t/' + m[1] + '.json', url).href;
    return caches.open(RT.assets).then(function (c) { return c.match(d, { ignoreSearch: true }); }).then(function (hit) {
      if (hit) return 0;
      return gently(function () {
        return fetch(new Request(d, { cache: 'no-cache', credentials: 'same-origin' })).then(function (res) {
          return res.status === 200 && res.type === 'basic' ? store(null, RT.assets, d, res).then(function () { return 1; }) : 0;
        });
      });
    }).catch(function () { return 0; });
  }
  function keepPreview(c, key, res) {
    return c.delete(key, { ignoreSearch: true }).then(function () { return store(null, RT.assets, key, res); });
  }
  function preview(e, url) {
    var req = e.request;
    var exact = !!url.search;
    return caches.open(RT.assets).then(function (c) {
      return c.match(req, { ignoreSearch: !exact }).then(function (hit) {
        if (hit && (exact || checked(hit))) { touch(e, RT.assets, req, hit); e.waitUntil(keepDesign(url)); return hit; }
        var net = ask(req).then(function (res) {
          if (res && res.status === 200 && res.type === 'basic') {
            e.waitUntil(keepPreview(c, req.url, res.clone()).catch(function () {}));
            e.waitUntil(keepDesign(url));
          }
          return res;
        });
        var any = function (err) { return (hit ? Promise.resolve(hit) : c.match(req, { ignoreSearch: true })).then(function (r) { if (r) return r; throw err; }); };
        if (hit) return withTimeout(net.catch(function () { return hit; }), 4000).then(function (r) { return r || hit; });
        return net.catch(any);
      });
    });
  }

  /* What a page loaded before this worker was in charge (a first visit, until the worker takes over a minute or two later)
     never passed through it, so it was not kept: the page itself, template pictures and designs, catalog data, photos,
     fonts. le-pwa.js sends that list once the worker is active ('le-keep'); each file is stored where the worker would have
     put it. Files already kept are skipped, at most 400, four at a time; the browser's own cache usually answers. */
  function keepHome(url) {
    var p = url.pathname;
    if (/\/sw\.js$/.test(p) || p.indexOf('/__') >= 0 || p.indexOf('/assets/engine/') >= 0 || p.indexOf('/assets/models/') >= 0 || p.indexOf('/assets/vendor/') >= 0 || p.indexOf('/assets/media/') >= 0) return null;
    if (/\/assets\/data\/templates\/gallery\/previews\/[\w-]+\.webp$/.test(p)) return 'preview';
    if (/\/assets\/data\/templates\/gallery\/catalog(\.json|\/)/.test(p)) return RT.assets;
    if (p.indexOf('/assets/fonts/library/') >= 0 || p.indexOf('/assets/fonts/originals/') >= 0) return RT.fonts;
    if (/\/assets\/(data|i18n)\/[\w\/-]+\.json$/.test(p)) return RT.assets;
    if (p.indexOf('/assets/photos/') >= 0) return RT.photos;
    if (p.indexOf('/assets/') >= 0 || /\/$|\.html$/.test(p)) return CACHE;
    return null;
  }
  function keepOne(url, home) {
    var page = home === CACHE && /\/$|\.html$/.test(url.pathname);
    var key = page ? url.origin + url.pathname.replace(/index\.html$/, '') : url.href;
    var name = home === 'preview' ? RT.assets : home;
    return caches.match(key, { ignoreSearch: home !== 'preview' }).then(function (hit) {
      if (hit) return 0;
      var plainCopy = home === 'preview' || name === RT.photos || name === RT.fonts;
      return fetch(new Request(key, { cache: plainCopy ? 'default' : 'no-cache', credentials: 'same-origin' })).then(function (res) {
        if (!res || res.status !== 200 || res.type !== 'basic' || res.redirected) return 0;
        if (page && !/^text\/html/.test(res.headers.get('content-type') || '')) return 0;
        return caches.open(name).then(function (c) {
          if (home === 'preview') return keepPreview(c, key, res).then(function () { return keepDesign(url); });
          if (name === CACHE) return c.put(key, res);
          return store(null, name, key, res);
        }).then(function () { return 1; });
      });
    }).catch(function () { return 0; });
  }
  function keepSeen(urls) {
    var list = [], seen = {};
    (urls || []).slice(0, 400).forEach(function (u) {
      var url;
      try { url = new URL(String(u), self.location); } catch (x) { return; }
      if (url.origin !== self.location.origin || !/^https?:$/.test(url.protocol)) return;
      url.hash = '';
      var home = keepHome(url);
      if (!home || seen[url.href]) return;
      seen[url.href] = 1;
      list.push({ url: url, home: home });
    });
    var kept = 0;
    function lane() {
      var j = list.shift();
      if (!j) return Promise.resolve();
      return keepOne(j.url, j.home).then(function (n) { kept += n ? 1 : 0; }).then(lane);
    }
    var asked = list.length;
    return Promise.all([lane(), lane(), lane(), lane()]).then(function () { return { kept: kept, asked: asked }; });
  }

  /* App files: this version's cache first, so an open page never mixes old and new code. */
  function navKeys(url) {
    var p = url.pathname;
    var out = [url.origin + p];
    if (/\/index\.html$/.test(p)) out.push(url.origin + p.replace(/index\.html$/, ''));
    else if (!/\/$/.test(p) && !/\.[a-z0-9]+$/i.test(p)) out.push(url.origin + p + '/');
    return out;
  }
  function app(e, url) {
    var req = e.request;
    var nav = req.mode === 'navigate';
    return caches.open(CACHE).then(function (c) {
      var keys = nav ? navKeys(url) : [req];
      function next(i) {
        if (i >= keys.length) return Promise.resolve(null);
        return c.match(keys[i], { ignoreSearch: true }).then(function (r) { return r || next(i + 1); });
      }
      return next(0).then(function (hit) {
        if (hit) return hit;
        /* Pages and files this version did not download up front: ask the server, not the browser's HTTP cache, so an older
           copy from before this release is never kept for the whole version. */
        return fetch(nav ? req : new Request(req, { cache: 'no-cache' })).then(function (res) {
          /* A page this version did not download up front (a part the installed app does not keep): keep it as used. */
          if (nav && res.status === 200 && res.type === 'basic' && !res.redirected && /^text\/html/.test(res.headers.get('content-type') || '')) {
            var page = res.clone();
            e.waitUntil(c.put(url.origin + url.pathname.replace(/index\.html$/, ''), page).catch(function () {}));
          }
          if (!nav && res.status === 200 && res.type === 'basic' && url.pathname.indexOf('/assets/') >= 0) {
            var copy = res.clone();
            e.waitUntil(c.put(req, copy).catch(function () {}));
            if (isExpert(url)) e.waitUntil(expertFirstUse());
          }
          return res;
        }).catch(function (err) {
          if (!nav) throw err;
          return c.match('./offline.html').then(function (r) { return r || c.match('./'); }).then(function (r) { return r || Response.error(); });
        });
      });
    });
  }

  /* Android share sheet: POST multipart, park the files in le-share-v1, open the studio, which picks them up. */
  function receiveShare(e, url) {
    var app = /^(design|pdf)$/.test(url.searchParams.get('app') || '') ? '&app=' + url.searchParams.get('app') : '';
    var studio = new URL(/\/pdf-studio\/$/.test(url.pathname) ? './pdf-studio/' : './studio/', self.location).href;
    return e.request.formData().then(function (form) {
      var files = form.getAll('media').filter(function (f) { return f && typeof f !== 'string'; }).slice(0, 20);
      var id = String(Date.now());
      return caches.open(RT.share).then(function (c) {
        return Promise.all(files.map(function (f, i) {
          var h = { 'content-type': f.type || 'application/octet-stream', 'x-le-name': encodeURIComponent(f.name || 'shared-' + i), 'x-le-at': id, 'x-le-bytes': String(f.size) };
          return c.put(new Request(new URL('./__share/' + id + '/' + i, self.location).href), new Response(f, { headers: h }));
        }));
      }).then(function () { return Response.redirect(studio + '?shared=' + id + app, 303); });
    }).catch(function () { return Response.redirect(studio + '?shared=failed' + app, 303); });
  }

  self.addEventListener('fetch', function (e) {
    var req = e.request;
    var url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (req.method === 'POST' && /\/(pdf-)?studio\/$/.test(url.pathname) && url.searchParams.has('share-target')) { e.respondWith(receiveShare(e, url)); return; }
    if (req.method !== 'GET' || req.headers.has('range')) return;
    var p = url.pathname;
    /* assets/engine/: the AI engine's compressed copies and their switch; le-ai-engine.js checks and keeps them itself. */
    if (/\/sw\.js$/.test(p) || p.indexOf('/__share/') >= 0 || p.indexOf('/assets/engine/') >= 0) return;
    if (p.indexOf('/assets/models/') >= 0) { e.respondWith(caches.open(RT.models).then(function (c) { return c.match(req, { ignoreSearch: true }); }).then(function (hit) { return hit || fetch(req); })); return; }
    if (p.indexOf('/assets/vendor/ort') >= 0 || p.indexOf('/assets/vendor/raw-decoder/') >= 0 || p.indexOf('/assets/vendor/heic-decoder/') >= 0 || p.indexOf('/assets/vendor/tesseract/') >= 0) { e.respondWith(runtime(e, RT.models, false, false)); return; }
    if (p.indexOf('/assets/fonts/library/') >= 0 || p.indexOf('/assets/fonts/originals/') >= 0) { e.respondWith(runtime(e, RT.fonts, false, true)); return; }
    /* Template catalog: the pointer network-first; its shards are content-addressed (hash in the name), so cache-first for good. */
    if (/\/assets\/data\/templates\/gallery\/catalog\.json$/.test(p)) { e.respondWith(latest(e, RT.assets)); return; }
    if (/\/assets\/data\/templates\/gallery\/catalog\/[a-z0-9-]{1,40}\.[a-f0-9]{12}\.json$/.test(p)) { e.respondWith(runtime(e, RT.assets, false, false)); return; }
    if (/\/assets\/data\/templates\/gallery\/previews\/[\w-]+\.webp$/.test(p)) { e.respondWith(preview(e, url)); return; }
    if (/\/assets\/(data|i18n)\/[\w\/-]+\.json$/.test(p)) { e.respondWith(own(e, function () { return runtime(e, RT.assets, true, true); })); return; }
    if (p.indexOf('/assets/photos/') >= 0) { e.respondWith(runtime(e, RT.photos, false, true)); return; }
    e.respondWith(app(e, url));
  });

  /* ---- Pack downloads (LE.downloads): resumable (stored files are skipped), cancelable, verified (every file stored, sizes
     match), and done here so they continue while the worker lives after the page closes. Progress goes to every open page. */
  var jobs = {};
  function homeOf(u) {
    var p = new URL(u, self.location).pathname;
    if (/\/assets\/(models\/|vendor\/ort|vendor\/tesseract\/)/.test(p)) return RT.models;
    if (p.indexOf('/assets/fonts/library/') >= 0) return RT.fonts;
    if (/\/assets\/data\/[\w\/-]+\.json$/.test(p)) return RT.assets;
    if (p.indexOf('/assets/photos/') >= 0) return RT.photos;
    return CACHE;
  }
  function packState(j) { return { id: j.id, state: j.state, loaded: j.loaded, total: j.total, failed: j.failed.slice(0, 20), name: j.name }; }
  function packPost(j, force) {
    var now = Date.now();
    if (!force && now - (j.posted || 0) < 250) return;
    j.posted = now;
    post(Object.assign({ type: 'le-pack-progress' }, packState(j)));
  }
  function stored(f) {
    return caches.open(homeOf(f.u)).then(function (c) { return c.match(f.u); }).then(function (hit) {
      if (!hit) return false;
      return entrySize(hit).then(function (n) { return !f.raw || n === f.raw; });
    });
  }
  function fetchFile(j, f) {
    var E = self.LEAiEngine, url = new URL(f.u, self.location).href;   /* assets/js/le-ai-engine.js: the engine's compressed copy */
    if (!E || !E.has(url)) return fetchPlain(j, f);
    return E.download(url, { signal: j.ctrl.signal, onBytes: function (n) { j.loaded += n; packPost(j); } }).then(function (done) { if (!done) return fetchPlain(j, f); });
  }
  function fetchPlain(j, f) {
    var name = homeOf(f.u);
    return fetch(new Request(f.u, { cache: 'reload', credentials: 'same-origin', signal: j.ctrl.signal })).then(function (res) {
      if (!res.ok) throw new Error(String(res.status));
      var got = 0, chunks = [];
      var rd = res.body && res.body.getReader ? res.body.getReader() : null;
      function pump() {
        if (!rd) return res.blob().then(function (b) { return b; });
        return rd.read().then(function (r) {
          if (r.done) return new Blob(chunks, { type: res.headers.get('content-type') || '' });
          chunks.push(r.value); got += r.value.length; j.loaded += r.value.length; packPost(j);
          return pump();
        });
      }
      return pump().then(function (blob) {
        if (!rd) j.loaded += blob.size;
        if (f.raw && blob.size !== f.raw) { j.loaded -= blob.size; throw new Error('size'); }
        var h = new Headers(res.headers);
        h.set('x-le-bytes', String(blob.size));
        h.set('x-le-at', String(Date.now()));
        if (f.model) h.set('x-le-model', f.model);
        return caches.open(name).then(function (c) { return c.put(f.u, new Response(blob, { status: 200, headers: h })); });
      });
    });
  }
  function packJob(d) {
    var old = jobs[d.id];
    if (old && old.state === 'running') return old.promise;
    var j = jobs[d.id] = { id: d.id, name: d.name || d.id, state: 'running', loaded: 0, total: 0, failed: [], ctrl: new AbortController() };
    var files = d.files.filter(function (f) { return f && f.u; });
    files.forEach(function (f) { j.total += f.raw || 0; });
    var queue = [];
    j.promise = Promise.all(files.map(function (f) {
      return stored(f).then(function (ok) { if (ok) j.loaded += f.raw || 0; else queue.push(f); }, function () { queue.push(f); });
    })).then(function () {
      packPost(j, true);
      function lane() {
        var f = queue.shift();
        if (!f || j.state !== 'running') return Promise.resolve();
        return fetchFile(j, f).catch(function () { if (j.state === 'running') j.failed.push(f.u); }).then(lane);
      }
      return Promise.all([lane(), lane(), lane()]);
    }).then(function () {
      if (j.state !== 'running') return j;
      /* Verify: every file stored with the expected size. */
      return Promise.all(files.map(stored)).then(function (oks) {
        oks.forEach(function (ok, i) { if (!ok && j.failed.indexOf(files[i].u) < 0) j.failed.push(files[i].u); });
        j.state = j.failed.length ? 'failed' : 'done';
        if (j.state === 'done' && d.marker) return caches.open(RT.packs).then(function (c) { return c.put('./__packs/' + d.id, new Response(String(Date.now()), { headers: { 'x-le-at': String(Date.now()) } })); }).then(function () { return j; });
        return j;
      });
    }).then(function () { packPost(j, true); return j; }, function () { j.state = 'failed'; packPost(j, true); return j; });
    return j.promise;
  }

  /* Pages talk to the worker through le-pwa.js. */
  function askBusy(client) {
    return new Promise(function (resolve) {
      var ch = new MessageChannel();
      var t = setTimeout(function () { resolve(true); }, 1500);
      ch.port1.onmessage = function (m) { clearTimeout(t); resolve(!!(m.data && m.data.busy)); };
      client.postMessage({ type: 'le-busy?' }, [ch.port2]);
    });
  }
  self.addEventListener('message', function (e) {
    var d = e.data || {};
    var port = e.ports && e.ports[0];
    function reply(v) { if (port) port.postMessage(v); }
    if (d.type === 'le-skip-waiting') { self.skipWaiting(); reply({ ok: true }); }
    else if (d.type === 'le-version') reply({ version: VERSION, cache: CACHE, files: ASSETS.length });
    else if (d.type === 'le-pace') { setPace(!!d.busy, d.ms); reply({ lanes: laneCount() }); }
    else if (d.type === 'le-apply-if-idle') {
      e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        /* The tab that asked has already said it is idle (it may be leaving). */
        var me = e.source && e.source.id;
        return Promise.all(list.filter(function (c) { return c.id !== me; }).map(askBusy));
      }).then(function (busy) {
        var idle = !busy.some(Boolean);
        if (idle) self.skipWaiting();
        reply({ applied: idle });
      }));
    } else if (d.type === 'le-limits' && d.caps) {
      Object.keys(d.caps).forEach(function (k) { if (KEEP.indexOf(k) >= 0 && d.caps[k] > 0) caps[k] = d.caps[k]; });
      reply({ ok: true });
    } else if (d.type === 'le-trim') {
      e.waitUntil(trim(d.name, d.cap || caps[d.name]).then(reply, function () { reply({ removed: 0 }); }));
    } else if (d.type === 'le-pack' && d.id && d.files) {
      e.waitUntil(packJob(d).then(function (j) { reply(packState(j)); }, function () { reply(null); }));
    } else if (d.type === 'le-pack-cancel') {
      if (jobs[d.id] && jobs[d.id].state === 'running') { jobs[d.id].state = 'cancelled'; jobs[d.id].ctrl.abort(); }
      reply({ ok: true });
    } else if (d.type === 'le-pack-status') {
      reply(Object.keys(jobs).map(function (k) { return packState(jobs[k]); }));
    } else if (d.type === 'le-pack-forget' && d.id) {
      e.waitUntil(caches.open(RT.packs).then(function (c) { return c.delete('./__packs/' + d.id); }).then(function () { reply({ ok: true }); }));
    } else if (d.type === 'le-keep' && Array.isArray(d.urls)) {
      e.waitUntil(keepSeen(d.urls).then(reply, function () { reply({ kept: 0, asked: 0 }); }));
    } else if (d.type === 'le-precache') {
      e.waitUntil(precache(CACHE).then(function (r) { reply({ count: r.count, failed: r.failed }); }, function () { reply({ count: 0, failed: ASSETS }); }));
    }
  });
}

/* Expert files that are not part of the first visit: the worker adds them to a version's download once the person has them. */
function expertOnDemand() {
  if (packDecision().expertWithBasic) return [];
  return walk(ROOT).filter((f) => EXPERT.test(f)).map(asUrl).sort();
}
/* The part lists the worker needs to download only an installed studio's files (docs/INSTALL.md). */
function workerParts() {
  const { parts } = appParts();
  const out = { parts: {}, bytes: {}, full: packDecision().basicFirstVisit, limit: WHOLE_EDITOR_LIMIT };
  Object.keys(parts).forEach((p) => { out.parts[p] = parts[p].map((r) => r.u).sort(); out.bytes[p] = totals(parts[p]).transfer; });
  return out;
}
function swSource(opts = {}) {
  const version = opts.version || VERSION;
  const files = opts.files || precacheList();
  return `/* JustEdit service worker, version ${version}. Generated by scripts/build.js; edit the generator, not this file. */\n` +
    fs.readFileSync(path.join(ROOT, 'assets/js/le-ai-engine.js'), 'utf8').trim() + '\n' +
    `(${swMain.toString()})(${JSON.stringify(version)}, ${JSON.stringify(files)}, ${JSON.stringify(opts.critical || CRITICAL)}, ${JSON.stringify(opts.expert || expertOnDemand())}, ${JSON.stringify(opts.parts || workerParts())});\n`;
}

/* Explainers (le-panelux.js): index.json lists the help files; "present" says which are shipped, so the studios never ask for a
   missing one (a 404 is a console error). New files dropped into the folder are added to the list. */
function buildHelpIndex() {
  const dir = path.join(ROOT, 'assets/data/help'), f = path.join(dir, 'index.json');
  if (!fs.existsSync(f)) return;
  const ix = JSON.parse(fs.readFileSync(f, 'utf8'));
  const have = fs.readdirSync(dir).filter((n) => /^[\w-]+\.json$/.test(n) && n !== 'index.json');
  ix.files = Array.from(new Set((ix.files || []).concat(have.sort())));
  ix.present = ix.files.filter((n) => have.includes(n));
  fs.writeFileSync(f, JSON.stringify(ix, null, 2) + '\n');
}

function buildSW() {
  const files = precacheList();
  fs.writeFileSync(path.join(ROOT, 'sw.js'), swSource({ files }));
  return files.length;
}
function buildAgentsSW(files) {
  const list = agentsPrecache(files);
  const lost = CRITICAL_AGENTS.filter((u) => !list.includes(u));
  if (lost.length) throw new Error('Agents worker: critical files missing from its precache: ' + lost.join(', '));
  fs.mkdirSync(path.join(ROOT, path.dirname(AGENTS_SW)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, AGENTS_SW), swSource({ files: list, critical: CRITICAL_AGENTS }));
  return list.length;
}

/* ---------- Model catalogue (assets/data/models.json): the pinned root of trust for every model file ----------
   One list built from the eight feature catalogues, so the browser loader, the CLI's model store and doctor all agree on
   each file's sha256 and size. A file with public sources must carry its sha256 and bytes in its catalogue (they are
   reviewed in source); a file only this site ships gets them from the repository copy at build time. The build fails on
   an entry it cannot pin, a key that is not a plain relative path, a source that is not https (or this site), or a
   key that is code (.js, .mjs, .wasm): the model store only ever holds model payloads. Not precached (ON_DEMAND). */
const MODELS_JSON = 'assets/data/models.json';
const MODEL_CATALOGUES = ['assets/js/le-bgremove.js', 'assets/js/le-bgremove-pro.js', 'assets/js/le-detect.js', 'assets/js/le-maps.js',
  'assets/js/le-pet-brain.js', 'assets/js/le-upscale.js', 'assets/js/le-pdf-ocr.js', 'assets/js/le-ocr-paddle.js', 'assets/js/le-inpaint.js', 'assets/js/le-enhance.js', 'assets/js/raw/le-raw-layer.js'];
const MODEL_LICENCE_DEFAULT = { 'assets/js/le-pdf-ocr.js': 'Apache-2.0 (tessdata_fast)', 'assets/js/le-ocr-paddle.js': 'Apache-2.0 (PaddleOCR models, PaddlePaddle)' };
const SHA_CACHE_FILE = path.join(ROOT, 'node_modules', '.cache', 'justedit', 'model-sha256.json');
const isUrl = (u) => /^[a-z][a-z0-9+.-]*:/i.test(u) || /^\/\//.test(u);
function sha256Of(rel) {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(SHA_CACHE_FILE, 'utf8')); } catch (e) { /* first run */ }
  const st = fs.statSync(path.join(ROOT, rel)), k = rel + '|' + st.size + '|' + Math.round(st.mtimeMs);
  if (!c[k]) {
    const h = require('crypto').createHash('sha256'), fd = fs.openSync(path.join(ROOT, rel), 'r'), buf = Buffer.alloc(8 * PACK_MB);
    try { let n; while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n)); } finally { fs.closeSync(fd); }
    c[k] = h.digest('hex');
    try { fs.mkdirSync(path.dirname(SHA_CACHE_FILE), { recursive: true }); fs.writeFileSync(SHA_CACHE_FILE, JSON.stringify(c)); } catch (e) { /* read-only checkout */ }
  }
  return c[k];
}
/* Each `path:` / `key:` under assets/models/ in a catalogue file is one entry; the text between it and its neighbours
   (split at the midpoints) is where its sha256, sources, bytes and licence are written. */
function scanModelCatalogue(rel, src) {
  const re = /\b(?:path|key)\s*:\s*'(assets\/models\/[^']+)'/g, hits = [];
  const byteMap = (src.match(/\bBYTES\s*=\s*\{([^}]+)\}/) || [])[1] || null;
  let m;
  while ((m = re.exec(src))) hits.push({ key: m[1], at: m.index });
  return hits.map((h, i) => {
    const from = i ? Math.floor((hits[i - 1].at + h.at) / 2) : Math.max(0, h.at - 900);
    const to = i < hits.length - 1 ? Math.floor((h.at + hits[i + 1].at) / 2) : Math.min(src.length, h.at + 900);
    const seg = src.slice(from, to), near = src.slice(h.at, h.at + 200).split('\n')[0];
    const sha = (seg.match(/\bsha256\s*:\s*'([^']*)'/) || [])[1];
    const sources = [...seg.matchAll(/\{\s*host\s*:\s*'(\w+)'\s*,\s*url\s*:\s*'([^']+)'\s*\}/g)].map((x) => ({ host: x[1], url: x[2] }));
    let bytes = Number((near.match(/\bbytes\s*:\s*(\d+)/) || seg.match(/\bbytes\s*:\s*([1-9]\d{3,})/) || [])[1] || 0);
    if (!bytes && byteMap) {   /* sizes kept apart from the definitions: var BYTES = { id: n } (le-bgremove-pro.js) */
      const ids = [...src.slice(0, h.at).matchAll(/\bid\s*:\s*'([\w-]+)'/g)], id = ids.length ? ids[ids.length - 1][1] : '';
      const hit = id && byteMap.match(new RegExp("(?:^|[\\s,{])'?" + id + "'?\\s*:\\s*(\\d+)"));
      if (hit) bytes = Number(hit[1]);
    }
    /* the licence follows the file(s) it describes (one `about` can cover a group, as in the face map) */
    const licence = (src.slice(h.at, h.at + 2000).match(/\blicence\s*:\s*'([^']+)'/) || seg.match(/\blicence\s*:\s*'([^']+)'/) || [])[1] || MODEL_LICENCE_DEFAULT[rel] || '';
    return { key: h.key, sha256: sha, bytes, sources, licence, catalogue: rel };
  });
}
/* Throws on the first entry that cannot be trusted. Exported for tests (fixture catalogues). */
function validateModelEntries(list) {
  const plain = (k) => typeof k === 'string' && k.length > 0 && !/^[/\\]/.test(k) && k.indexOf('\\') < 0 && !/(^|\/)\.\.?(\/|$)/.test(k) && !/[:?#]/.test(k);
  for (const e of list) {
    const where = (e.id || e.key) + ' (' + (e.catalogue || 'catalogue') + ')';
    if (!plain(e.key)) throw new Error('Model ' + where + ': key "' + e.key + '" is not a plain relative path');
    if (/\.(m?js|wasm)$/i.test(e.key)) throw new Error('Model ' + where + ': code (.js, .mjs, .wasm) is never a model file');
    if (!/^[0-9a-f]{64}$/.test(String(e.sha256 || ''))) throw new Error('Model ' + where + ': no 64-hex sha256');
    if (!(Number.isInteger(e.bytes) && e.bytes > 0)) throw new Error('Model ' + where + ': no positive byte size');
    if (!Array.isArray(e.sources) || !e.sources.length) throw new Error('Model ' + where + ': no sources');
    for (const s of e.sources) {
      const u = String((s && s.url) || '');
      if (isUrl(u)) { if (!/^https:\/\/[^/]/i.test(u)) throw new Error('Model ' + where + ': source "' + u + '" is not https'); }
      else if (!plain(u)) throw new Error('Model ' + where + ': source "' + u + '" is not a plain relative path');
    }
  }
  return list;
}
/* Owner's rule (Dec 2026): every model downloads from Hugging Face first. A file with no copy from its own publisher there
   gets Evergrow's copy (assets/data/models-mirror.json: repository, commit and the sha256 of each file, added only when
   it matches the pin), then a byte-identical public GitHub copy where one exists (tessdata_fast), then this site, then
   agents.justedit.io (the one S3 copy both sites share). GitHub release downloads are not used: browsers refuse them
   (no CORS). Every source is checked against the same sha256, so a wrong copy is never used. */
const MODELS_MIRROR = 'assets/data/models-mirror.json';
const AGENTS_ORIGIN = 'https://agents.justedit.io/';
let mirrorCache = null;
function modelsMirror() {
  if (mirrorCache) return mirrorCache;
  try { mirrorCache = JSON.parse(fs.readFileSync(path.join(ROOT, MODELS_MIRROR), 'utf8')); } catch (e) { mirrorCache = { files: {} }; }
  return mirrorCache;
}
function withMirrors(e) {
  const src = e.sources.slice();
  const has = (u) => src.some((s) => s.url === u);
  if (!src.some((s) => s.host === 'huggingface')) {
    const m = modelsMirror();
    if (m.repo && /^[0-9a-f]{40}$/.test(String(m.revision || '')) && m.files && m.files[e.key] === e.sha256) {
      src.unshift({ host: 'huggingface', url: 'https://huggingface.co/' + m.repo + '/resolve/' + m.revision + '/' + e.key.replace(/^assets\/models\//, '') });
    }
  }
  const fast = /^assets\/models\/ocr\/more\/([a-z_]+)\.traineddata$/.exec(e.key);   /* eng ships with the app: this site first */
  if (fast) {
    const u = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/' + fast[1] + '.traineddata';
    if (!has(u)) { const i = src.findIndex((s) => s.host === 'site'); src.splice(i < 0 ? src.length : i, 0, { host: 'github', url: u }); }
  }
  /* Last: the content-addressed backup on agents.justedit.io (models/<sha256>/<file>, docs/DEPLOY.md 4h), unless one is listed. */
  if (!src.some((s) => /(^|\/)models\/[0-9a-f]{64}\//.test(s.url))) src.push({ host: 'site', url: AGENTS_ORIGIN + 'models/' + e.sha256 + '/' + e.key.split('/').pop() });
  return src;
}
/* opts (tests): { files, read(rel), exists(rel), size(rel), sha(rel), warn } */
function modelCatalogue(opts = {}) {
  const files = opts.files || MODEL_CATALOGUES, warn = opts.warn || ((m) => console.warn(m));
  const read = opts.read || ((rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  /* opts.tracked: a git-ignored model (fetched into this checkout only) counts as absent, so a check of the committed
     models.json gives the same answer with or without it on disk. */
  const skip = opts.tracked ? ignoredFiles() : null;
  const exists = opts.exists || ((rel) => !(skip && skip.has(rel)) && fs.existsSync(path.join(ROOT, rel)));
  const size = opts.size || ((rel) => fs.statSync(path.join(ROOT, rel)).size);
  const sha = opts.sha || sha256Of;
  const byKey = new Map();
  for (const rel of files) {
    for (const e of scanModelCatalogue(rel, read(rel))) {
      if (byKey.has(e.key)) continue;
      const remote = e.sources.some((s) => isUrl(s.url));
      if (e.sha256 === undefined && !remote) {
        /* Shipped only by this site: pin the repository copy. Absent (evaluation-only or not fetched here): not offered. */
        if (!exists(e.key)) { warn('  models.json: ' + e.key + ' is not in this checkout, left out'); continue; }
        const n = size(e.key);
        if (e.bytes && e.bytes !== n) throw new Error('Model ' + e.key + ' (' + rel + '): catalogue says ' + e.bytes + ' bytes, the file has ' + n);
        e.sha256 = sha(e.key); e.bytes = n;
      }
      if (!e.sources.length) e.sources = [{ host: 'site', url: e.key }];
      e.sources = withMirrors(e);
      byKey.set(e.key, { id: modelIdOf(e.key), key: e.key, sources: e.sources, sha256: e.sha256, bytes: e.bytes, licence: e.licence, catalogue: rel });
    }
  }
  const list = [...byKey.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
  validateModelEntries(list);
  return { version: 1, about: 'Pinned model files (scripts/build.js). Every byte is checked against sha256 and bytes before use.', models: list };
}
function buildModels() {
  const j = modelCatalogue();
  fs.writeFileSync(path.join(ROOT, MODELS_JSON), JSON.stringify(j, null, 2) + '\n');
  return j.models.length;
}

module.exports = { buildOffline, CRITICAL_AGENTS, AGENTS_SW, agentsPrecache, buildAgentsSW, MODELS_JSON, MODEL_CATALOGUES, modelCatalogue, validateModelEntries, scanModelCatalogue, buildModels, ROOT, VERSION, ON_DEMAND, CRITICAL, EXPERT, MODELS, WHOLE_EDITOR_LIMIT, manifestJSON, appManifestJSON, APPS, APP_MANIFEST_FILES, APP_PARTS, appParts, partsJSON, precacheListFor, precacheList, swSource, packSizes, packsJSON, packDecision, TOOLS, CATS, I };

if (require.main === module) {
  buildIndex(); buildAbout(); buildOffline();
  require('./build-agent-quick.js').build(); // "Edit with your AI agent" on the home and recipes pages, and dist/agents/index.html (agents.justedit.io /)
  require('./build-seo-tools.js').build(); // upload-size and format tool pages (before the hub build puts the footer on them)
  require('./build-help.js').build(); // the help centre, /help/ and its guides (before the sitemap lists them)
  require('./build-docs.js').build(); // the format and agent guides as pages, /docs/ and /docs/<slug>/ (the .md files stay)
  PAGES.build(); buildMeta(); PAGES.build({ quiet: true }); // pages first (sitemap lists them), then their llms.txt section
  console.log('Apps menu: ' + require('./build-apps.js').write().items + ' apps in assets/data/apps.json'); // the drawer's Apps and the search (after the pages)
  require('./build-it-kit.js').build(); // the kit for IT teams (assets/downloads/, /it-teams/)
  buildHelpIndex();
  require('./build-template-catalog.js').build(); // template catalog pointer + shards (docs/TEMPLATE-CATALOG.md)
  console.log('Models: ' + buildModels() + ' pinned files in ' + MODELS_JSON);
  console.log('Packs (docs/DOWNLOADS.md):');
  buildPacks();
  const n = buildSW();
  console.log('Agents worker: ' + buildAgentsSW() + ' files precached in ' + AGENTS_SW + ' (studio only).');
  if (process.argv.includes('--agent-downloads')) { const r = require('./build-agent-downloads.js').build(); console.log('Agent downloads: ' + r.files.join(', ') + ' in dist/agent-downloads'); }
  const missing = TOOLS.filter((t) => !fs.existsSync(path.join(ROOT, t.slug, 'index.html'))).map((t) => t.slug);
  const lost = CRITICAL.filter((u) => !precacheList().includes(u));
  if (lost.length) { console.error('Critical files missing from the precache: ' + lost.join(', ')); process.exitCode = 1; }
  console.log(`Built. ${TOOLS.length} tools listed, ${n} files precached (worker ${VERSION}).${missing.length ? ' MISSING: ' + missing.join(', ') : ' All tool pages present.'}`);
}

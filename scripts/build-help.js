#!/usr/bin/env node
/* The help centre: /help/ and one page per guide at /help/<slug>/. See scripts/help/README.md.

     node scripts/build-help.js            writes the pages; a guide whose picture or clip is missing is built without it
     node scripts/build-help.js --strict   fails if any picture, clip or link named in the content is missing
     node scripts/build-help.js --report   lists every guide with its media, writes nothing
     node scripts/build-help.js --check <area>   checks one area's content file, writes nothing

   Content is plain data in scripts/help/content/<area>.json (one file per area, never shipped). Pictures and clips are
   made by scripts/help/capture.js into assets/photos/help/<area>/ and assets/media/help/<area>/ (downloaded on request,
   never precached). scripts/build.js calls build() so a full build keeps the pages, the sitemap and the worker in step. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(__dirname, 'help', 'content');
const OUT = path.join(ROOT, 'help');
const SITE = 'https://justedit.io/';
const MARK = '<meta name="generator" content="JustEdit build-help">';
const PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
/* The plain groups the help home and a guide's side list use. Each lists areas by file name; an area not listed lands in the last group. */
const GROUPS = [
  { id: 'pdf', key: 'help.group.pdf', title: 'PDFs', hue: 'pdf', icon: 'file', blurb: 'Edit, sign, merge, shrink, convert and protect PDF files.', areas: ['pdf-studio', 'pdf-convert-scan', 'pdf-office', 'pdf-privacy', 'pdf-tools'] },
  { id: 'photos', key: 'help.group.photos', title: 'Photos', hue: 'photo', icon: 'image', blurb: 'Fix, resize, cut out and tidy up photos.', areas: ['photo-studio', 'photo-editing', 'image-tools', 'layouts', 'expert-colour', 'expert-retouch'] },
  { id: 'designs', key: 'help.group.designs', title: 'Designs and makers', hue: 'photo', icon: 'sparkles', blurb: 'Posters, invitations, social posts, backgrounds, charts and QR codes.', areas: ['design-elements', 'templates-brand', 'background-generators', 'charts-qr', 'social-makers', 'print-makers', 'shop-makers'] },
  { id: 'business', key: 'help.group.business', title: 'Business documents', hue: 'pdf', icon: 'receipt', blurb: 'Invoices, certificates, letterheads, business cards and forms.', areas: ['business-documents', 'quick-makers'] },
  { id: 'help', key: 'help.group.settings', title: 'Settings and help', hue: 'util', icon: 'help', blurb: 'Getting started, tutorials, offline use, privacy, and tools for developers.', areas: ['tutorials', 'getting-started', 'text-dev-tools', 'ai-agents'] }
];
/* "What do you want to do?" on the help home: a plain-words job, the best guide for it, and (if that guide has no
   picture yet) another guide whose picture stands in. */
const TASKS = [
  { label: 'Make a PDF smaller', hint: 'Shrink a PDF to email or upload.', key: 'help.task.shrinkPdf', slug: 'compress-a-pdf' },
  { label: 'Sign a PDF', hint: 'Draw, type or place your signature.', key: 'help.task.signPdf', slug: 'sign-a-pdf' },
  { label: 'Make an invoice', hint: 'Invoices, quotes and receipts.', key: 'help.task.invoice', slug: 'invoices-quotes-receipts' },
  { label: 'Make certificates for a class', hint: 'One certificate for every name on a list.', key: 'help.task.certificates', slug: 'bulk-certificates', poster: 'certificate-maker' },
  { label: 'Make many from a list', hint: 'Invitations, badges or labels, one for every name.', slug: 'bulk-create', poster: 'certificate-maker' },
  { label: 'Fix or resize a photo', hint: 'Light, colour and size.', key: 'help.task.fixPhoto', slug: 'adjust-a-photo' },
  { label: 'Remove a background', hint: 'Cut the person or product out.', key: 'help.task.removeBg', slug: 'remove-a-background' },
  { label: 'Make a poster or invitation', hint: 'Start from a short form.', key: 'help.task.poster', slug: 'flyer-maker' },
];
const START = ['photo-studio-tour', 'pdf-studio-tour', 'tutorial-your-first-design', 'tutorial-edit-your-first-photo', 'download-a-design', 'quick-makers'];
function groupsOf(data) {
  const used = new Set(); GROUPS.forEach((g) => g.areas.forEach((x) => used.add(x)));
  const out = GROUPS.map((g) => Object.assign({}, g, { list: g.areas.map((id) => data.areas.find((a) => a.area === id)).filter(Boolean) }));
  data.areas.filter((a) => !used.has(a.area)).forEach((a) => out[out.length - 1].list.push(a));
  return out.filter((g) => g.list.length);
}
const HUES = { photo: 'photo', pdf: 'pdf', convert: 'convert', util: 'util' };

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s == null ? '' : s).replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1').replace(/\[(.+?)\]\((.+?)\)/g, '$1');
const svg = (d, cls) => `<svg${cls ? ' class="' + cls + '"' : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const ICONS = {
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 4 3.5 3-2.5 3.5 3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
  wand: '<path d="M5 19L16 8"/><path d="M14.5 6.5l3 3"/><path d="M18 3v3M16.5 4.5h3M7 4v2M6 5h2M19 13v2M18 14h2"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  file: '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  swap: '<path d="M4 8h14l-3-3"/><path d="M20 16H6l3 3"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6z"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-10h-6l1-8z"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><rect x="7" y="11" width="3" height="6" rx="1"/><rect x="12" y="7" width="3" height="10" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3.5" r="1"/><circle cx="9.5" cy="13" r="1.2"/><circle cx="14.5" cy="13" r="1.2"/><path d="M9.5 16.5h5"/>',
  device: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>',
  sparkles: '<path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  play: '<path d="M8 5.5v13l11-6.5-11-6.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  offline: '<path d="M3 9a14 14 0 0 1 18 0"/><path d="M6.5 12.5a9 9 0 0 1 11 0"/><path d="M10 16a4 4 0 0 1 4 0"/><path d="M12 19.5h.01"/><path d="M4 4l16 16"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8z"/><circle cx="12" cy="13" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8"/><path d="M12 17h.01"/>'
};
const icon = (name, cls) => svg(ICONS[name] || ICONS.book, cls);

/* Inline text: escaped, then **bold**, `key or exact label`, and [links](target). A link target is a site path
   ("studio/?tool=collage"), another guide ("help:collage-maker"), an anchor ("#steps") or a full https URL. */
function href(target, R) {
  if (/^help:/.test(target)) return R + 'help/' + target.slice(5).replace(/\/$/, '') + '/';
  if (/^(https?:|mailto:|#)/.test(target)) return target;
  return R + target.replace(/^\//, '');
}
function fmt(s, R) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<kbd>$1</kbd>')
    .replace(/\[(.+?)\]\((.+?)\)/g, (m, text, target) => { const ext = /^https?:/.test(target); return `<a href="${href(target, R)}"${ext ? ' rel="noopener"' : ''}>${text}</a>`; });
}
const paras = (t, R, cls) => (Array.isArray(t) ? t : t ? [t] : []).map((p) => `<p${cls ? ' class="' + cls + '"' : ''}>${fmt(p, R)}</p>`).join('\n');
const slugId = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Width and height of a WebP file, so every picture reserves its space (no layout shift). */
function webpSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }; }
  return null;
}

/* ---------- Content ---------- */
function load(only) {
  const problems = [], warnings = [];
  if (!fs.existsSync(CONTENT)) return { areas: [], articles: [], bySlug: new Map(), problems, warnings };
  const areas = fs.readdirSync(CONTENT).filter((f) => f.endsWith('.json') && (!only || f === only + '.json')).sort().map((f) => {
    let a;
    try { a = JSON.parse(fs.readFileSync(path.join(CONTENT, f), 'utf8')); } catch (err) { problems.push(f + ': not valid JSON (' + err.message + ')'); return null; }
    a.file = f;
    if (a.area !== f.slice(0, -5)) problems.push(f + ': "area" must equal the file name without .json');
    if (!HUES[a.hue]) problems.push(f + ': "hue" must be one of ' + Object.keys(HUES).join(', '));
    for (const k of ['title', 'blurb', 'icon']) if (!a[k]) problems.push(f + ': missing "' + k + '"');
    if (a.icon && !ICONS[a.icon]) problems.push(f + ': unknown icon "' + a.icon + '" (use one of ' + Object.keys(ICONS).join(', ') + ')');
    a.articles = Array.isArray(a.articles) ? a.articles : [];
    return a;
  }).filter(Boolean).sort((x, y) => (x.order || 99) - (y.order || 99) || x.title.localeCompare(y.title));

  const bySlug = new Map(), articles = [];
  const media = (area, m, where, video) => {
    if (!m) return null;
    if (!m.name || !/^[a-z0-9][a-z0-9-]*$/.test(m.name)) { problems.push(where + ': media needs a lowercase "name"'); return null; }
    if (!m.alt) problems.push(where + ': "' + m.name + '" needs "alt" text that says what the picture shows');
    const from = m.area || area;
    const pic = path.join(ROOT, 'assets', 'photos', 'help', from, m.name + '.webp');
    const out = { name: m.name, alt: m.alt || '', caption: m.caption || '', pic: 'assets/photos/help/' + from + '/' + m.name + '.webp', ok: fs.existsSync(pic) };
    if (video) {
      out.webm = 'assets/media/help/' + from + '/' + m.name + '.webm'; out.mp4 = 'assets/media/help/' + from + '/' + m.name + '.mp4';
      out.ok = out.ok && fs.existsSync(path.join(ROOT, out.webm)) && fs.existsSync(path.join(ROOT, out.mp4));
    }
    if (!out.ok) warnings.push(where + ': ' + (video ? 'clip' : 'picture') + ' "' + from + '/' + m.name + '" is not on disk yet');
    else { const s = webpSize(pic); out.w = s ? s.w : 1280; out.h = s ? s.h : 800; }
    return out;
  };
  const noDash = (where, v) => {
    if (typeof v === 'string') { if (/\u2014|\u2013| -- /.test(v)) problems.push(where + ': no em or en dashes in copy (use a full stop, comma, colon or "and"): "' + v.slice(0, 60) + '"'); }
    else if (Array.isArray(v)) v.forEach((x) => noDash(where, x));
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => noDash(where, v[k]));
  };

  for (const a of areas) {
    noDash(a.file, { t: a.title, b: a.blurb });
    a.articles.forEach((g) => {
      const where = a.file + ' › ' + (g.slug || '(no slug)');
      if (!g.slug || !/^[a-z0-9][a-z0-9-]*$/.test(g.slug)) { problems.push(where + ': "slug" must be lowercase letters, digits and hyphens'); return; }
      if (bySlug.has(g.slug)) { problems.push(where + ': slug already used in ' + bySlug.get(g.slug).area.file); return; }
      for (const k of ['title', 'summary']) if (!g[k]) problems.push(where + ': missing "' + k + '"');
      if (g.summary && g.summary.length > 220) problems.push(where + ': "summary" is ' + g.summary.length + ' characters; keep it under 220');
      noDash(where, g);
      g.area = a;
      g.videoM = media(a.area, g.video, where, true);
      g.steps = (g.steps || []).map((s, i) => Object.assign({}, s, { shotM: media(a.area, s.shot, where + ' step ' + (i + 1)) }));
      const ids = new Set(['steps', 'tips', 'shortcuts', 'questions', 'related']);
      g.sections = (g.sections || []).map((s, i) => {
        if (!s.title) problems.push(where + ' section ' + (i + 1) + ': missing "title"');
        let id = s.id || slugId(s.title || 'section-' + (i + 1));
        while (ids.has(id)) id += '-2';
        ids.add(id);
        return Object.assign({}, s, { id, shotM: media(a.area, s.shot, where + ' › ' + id), videoM: media(a.area, s.video, where + ' › ' + id, true) });
      });
      if (!g.steps.length && !g.sections.length) problems.push(where + ': a guide needs "steps" or "sections"');
      if (g.launch && (!g.launch.href || !g.launch.label)) problems.push(where + ': "launch" needs "href" and "label"');
      bySlug.set(g.slug, g);
      articles.push(g);
    });
  }
  for (const g of articles) {
    g.related = (g.related || []).filter((s) => { if (bySlug.has(s) && s !== g.slug) return true; if (only) return false; warnings.push(g.area.file + ' › ' + g.slug + ': related guide "' + s + '" does not exist (dropped)'); return false; });
    const txt = JSON.stringify([g.summary, g.steps, g.sections, g.tips, g.faq]);
    (txt.match(/\(help:([a-z0-9-]+)\/?\)/g) || []).forEach((m) => { const s = m.slice(6, -1).replace(/\/$/, ''); if (!bySlug.has(s)) (only ? warnings : problems).push(g.area.file + ' › ' + g.slug + ': links to a guide ' + (only ? 'in another area (checked at the full build)' : 'that does not exist') + ': help:' + s); });
  }
  articles.forEach((g, i) => { g.prev = articles[i - 1] || null; g.next = articles[i + 1] || null; });
  return { areas, articles, bySlug, problems, warnings };
}

/* The picture that stands for a guide in lists: its clip's first frame, else its first picture. */
function thumb(g) {
  if (g.videoM && g.videoM.ok) return g.videoM;
  for (const s of g.steps) if (s.shotM && s.shotM.ok) return s.shotM;
  for (const s of g.sections) { if (s.videoM && s.videoM.ok) return s.videoM; if (s.shotM && s.shotM.ok) return s.shotM; }
  return null;
}
const hasVideo = (g) => !!(g.videoM && g.videoM.ok) || g.sections.some((s) => s.videoM && s.videoM.ok);
const picCount = (g) => g.steps.filter((s) => s.shotM && s.shotM.ok).length + g.sections.filter((s) => s.shotM && s.shotM.ok).length;

/* ---------- Shared page parts ---------- */
function footer(R) {
  const P = require('./build-pages.js');
  return P.footerPartial(P.load(), R);
}
function head(o) {
  const R = o.R, url = SITE + o.path, og = o.image ? SITE + o.image : SITE + 'assets/icons/og.png';
  return `<!doctype html>
<html lang="en" data-root="${R}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(o.title)} | JustEdit Help</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large">
${MARK}
<meta name="theme-color" content="#FAFAFA">
<link rel="manifest" href="${R}manifest.webmanifest">
<link rel="icon" href="${R}assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${R}assets/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="JustEdit">
<meta property="og:type" content="${o.article ? 'article' : 'website'}">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${og}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${R}assets/css/app.css">
<link rel="stylesheet" href="${R}assets/css/le-skins.css">
<link rel="stylesheet" href="${R}assets/css/le-kit.css">
<link rel="stylesheet" href="${R}assets/css/pages.css">
<link rel="stylesheet" href="${R}assets/css/help.css">
<link rel="stylesheet" href="${R}assets/css/le-footer.css">
<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}document.documentElement.classList.add('hc-js')</script>
<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="le-built pg-body pg-kit hc-body" data-cat="${o.hue}">
<a class="skip" href="#main">Skip to content</a>
<div class="le-app">
  <aside class="le-side" data-fill aria-label="Menu"></aside>
  <div class="le-main">
    <header class="le-top" data-fill></header>
    <main id="main" class="le-content">
      <div class="pg hc" data-hue="${o.hue}">
`;
}
function tail(R) {
  return `
        <!-- BEGIN site footer -->
        ${footer(R)}
        <!-- END site footer -->
      </div>
    </main>
  </div>
</div>
<button class="le-scrim" type="button" data-scrim hidden tabindex="-1" aria-label="Close menu"></button>
<dialog class="hc-lightbox" data-hc-lightbox aria-label="Enlarged picture"><form method="dialog"><button class="btn hc-lightbox-close" type="submit">${icon('back')}<span>Back to the guide</span></button></form><img alt=""><p></p></dialog>
<script src="${R}assets/js/app.js"></script>
<script src="${R}assets/js/le-footer.js" defer></script>
<script src="${R}assets/js/le-help.js" defer></script>
</body>
</html>
`;
}

function shotHTML(m, R, eager) {
  if (!m || !m.ok) return '';
  return `<figure class="hc-shot">
  <button type="button" class="hc-zoom" data-hc-zoom aria-label="Enlarge this picture"><img src="${R}${m.pic}" width="${m.w}" height="${m.h}" alt="${esc(m.alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"><span class="hc-zoom-tag">${icon('expand')}Enlarge</span></button>${m.caption ? `\n  <figcaption>${fmt(m.caption, R)}</figcaption>` : ''}
</figure>`;
}
function videoHTML(m, R, first) {
  if (!m || !m.ok) return '';
  return `<figure class="hc-video" data-hc-video>
  <div class="hc-frame">
    <div class="hc-frame-bar" aria-hidden="true"><i></i><i></i><i></i><span>Screen recording, no sound</span></div>
    <div class="hc-frame-view" style="aspect-ratio:${m.w}/${m.h}">
      <video muted playsinline loop controls preload="none" width="${m.w}" height="${m.h}" ${first ? 'poster' : 'data-poster'}="${R}${m.pic}" aria-label="${esc(m.alt)}">
        <source data-src="${R}${m.webm}" type="video/webm">
        <source data-src="${R}${m.mp4}" type="video/mp4">
      </video>
      <button type="button" class="hc-vbtn" data-hc-vbtn hidden>${icon('play', 'hc-i-play')}${icon('pause', 'hc-i-pause')}<span>Play</span></button>
    </div>
  </div>${m.caption ? `\n  <figcaption>${fmt(m.caption, R)}</figcaption>` : ''}
</figure>`;
}
function card(g, R, cls) {
  const t = thumb(g);
  const pics = picCount(g);
  return `<a class="hc-card${cls ? ' ' + cls : ''}" href="${R}help/${g.slug}/" data-hc-card data-search="${esc((g.title + ' ' + g.summary + ' ' + (g.keywords || []).join(' ') + ' ' + g.area.title).toLowerCase())}">
  <span class="hc-card-pic">${t ? `<img src="${R}${t.pic}" width="${t.w}" height="${t.h}" alt="" loading="lazy" decoding="async">` : `<span class="hc-card-ph">${icon(g.area.icon)}</span>`}${hasVideo(g) ? `<span class="hc-badge hc-badge-video">${icon('play')}Video</span>` : ''}</span>
  <span class="hc-card-body"><span class="hc-card-title">${esc(g.title)}</span><span class="hc-card-sum">${esc(plain(g.summary))}</span><span class="hc-card-meta">${g.time ? `<span>${icon('clock')}${esc(g.time)}</span>` : ''}${pics ? `<span>${icon('camera')}${pics} ${pics === 1 ? 'picture' : 'pictures'}</span>` : ''}</span></span>
</a>`;
}
function row(g, R) {
  return `<a class="hc-row" href="${R}help/${g.slug}/" data-hc-card data-search="${esc((g.title + ' ' + g.summary + ' ' + (g.keywords || []).join(' ') + ' ' + g.area.title).toLowerCase())}"><span class="hc-row-t">${esc(g.title)}</span><span class="hc-row-s">${esc(plain(g.summary))}</span><span class="hc-row-area">${esc(g.area.title)}</span></a>`;
}
function taskCard(t, g, data, R) {
  const p = thumb(g) || (t.poster && data.bySlug.get(t.poster) && thumb(data.bySlug.get(t.poster)));
  return `<a class="hc-task" href="${R}help/${g.slug}/" data-hue="${g.area.hue}"><span class="hc-task-pic">${p ? `<img src="${R}${p.pic}" width="${p.w}" height="${p.h}" alt="" loading="lazy" decoding="async">` : `<span class="hc-card-ph">${icon(g.area.icon)}</span>`}</span><span class="hc-task-body"><span class="hc-task-t"${t.key ? ` data-i18n="${t.key}"` : ''}>${esc(t.label)}</span><span class="hc-task-h">${esc(t.hint)}</span></span></a>`;
}
function sideNav(data, R, current) {
  const grp = current && groupsOf(data).find((x) => x.list.includes(current.area));
  const list = grp ? grp.list : [];
  return `<aside class="hc-nav" data-hc-nav aria-label="Help topics">
  <button type="button" class="btn hc-nav-toggle" data-hc-nav-toggle data-label="${grp ? 'More in ' + esc(grp.title) : 'Browse help topics'}" aria-expanded="false">${icon('list')}<span>${grp ? 'More in ' + esc(grp.title) : 'Browse help topics'}</span></button>
  <div class="hc-nav-body">
    <a class="hc-nav-home" href="${R}help/"${current ? '' : ' aria-current="page"'}>${icon('help')}<span>Help home</span></a>
    <form class="hc-nav-search" action="${R}help/" method="get" role="search"><label><span class="hc-vh" data-i18n="help.navSearch">Search help</span>${icon('search')}<input type="search" name="q" placeholder="Search help" data-i18n-attr="placeholder:help.navSearch" autocomplete="off"></label></form>
    ${grp ? `<p class="hc-nav-group">${esc(grp.title)}</p>` : ''}
    ${list.map((a) => `<details${current && current.area === a ? ' open' : ''}>
      <summary>${icon(a.icon)}<span>${esc(a.title)}</span><i>${a.articles.length}</i></summary>
      <ul>${a.articles.map((g) => `<li><a href="${R}help/${g.slug}/"${g === current ? ' aria-current="page"' : ''}>${esc(g.title)}</a></li>`).join('')}</ul>
    </details>`).join('\n    ')}
    <a class="hc-nav-all" href="${R}help/#topics">${icon('grid')}<span>All topics</span></a>
  </div>
</aside>`;
}
/* ---------- A guide ---------- */
function articlePage(data, g) {
  const R = '../../', a = g.area, t = thumb(g);
  const toc = [];
  const h2 = (id, text) => { toc.push([id, text]); return `<h2 id="${id}">${esc(text)}</h2>`; };
  let body = '';
  if (g.videoM && g.videoM.ok) body += videoHTML(g.videoM, R, true) + '\n';
  if (g.steps.length) {
    body += `<section class="hc-sec hc-steps">\n${h2('steps', g.stepsTitle || 'Step by step')}\n<ol>\n` + g.steps.map((s, i) => `<li>
  <span class="hc-step-n" aria-hidden="true">${i + 1}</span>
  <div class="hc-step-body">${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${paras(s.text, R)}${shotHTML(s.shotM, R, i === 0 && !(g.videoM && g.videoM.ok))}</div>
</li>`).join('\n') + '\n</ol>\n</section>\n';
  }
  g.sections.forEach((s) => {
    body += `<section class="hc-sec">\n${h2(s.id, s.title)}\n${paras(s.text, R)}${(s.bullets || []).length ? `\n<ul class="hc-list">${s.bullets.map((b) => `<li>${fmt(b, R)}</li>`).join('')}</ul>` : ''}${videoHTML(s.videoM, R)}${shotHTML(s.shotM, R)}${s.tip ? `\n<p class="hc-tip">${icon('bulb')}<span><strong>Tip.</strong> ${fmt(s.tip, R)}</span></p>` : ''}${s.note ? `\n<p class="hc-note">${icon('shield')}<span>${fmt(s.note, R)}</span></p>` : ''}\n</section>\n`;
  });
  if ((g.tips || []).length) body += `<section class="hc-sec hc-tips">\n${h2('tips', 'Good to know')}\n<ul>${g.tips.map((x) => `<li>${icon('check')}<span>${fmt(x, R)}</span></li>`).join('')}</ul>\n</section>\n`;
  if ((g.shortcuts || []).length) body += `<section class="hc-sec">\n${h2('shortcuts', 'Keyboard shortcuts')}\n<table class="hc-keys"><tbody>${g.shortcuts.map((k) => `<tr><th scope="row">${String(k[0]).split('+').map((x) => `<kbd>${esc(x.trim())}</kbd>`).join('<span>+</span>')}</th><td>${fmt(k[1], R)}</td></tr>`).join('')}</tbody></table>\n</section>\n`;
  if ((g.faq || []).length) body += `<section class="hc-sec hc-faq">\n${h2('questions', 'Common questions')}\n${g.faq.map((f) => `<details><summary>${esc(f.q)}</summary>${paras(f.a, R)}</details>`).join('\n')}\n</section>\n`;
  if (g.related.length) body += `<section class="hc-sec hc-related">\n${h2('related', 'Related guides')}\n<div class="hc-cards hc-cards-sm">\n${g.related.slice(0, 4).map((s) => card(data.bySlug.get(s), R)).join('\n')}\n</div>\n</section>\n`;

  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [['Home', SITE], ['Help', SITE + 'help/'], [g.title, SITE + 'help/' + g.slug + '/']].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: x[1] })) },
    Object.assign({ '@type': 'TechArticle', headline: g.title, description: plain(g.summary), url: SITE + 'help/' + g.slug + '/', inLanguage: 'en', isAccessibleForFree: true, dateModified: g.updated || a.updated || undefined, publisher: { '@type': 'Organization', name: 'JustEdit', url: SITE } }, t ? { image: SITE + t.pic } : {})
  ] };
  if (g.videoM && g.videoM.ok) ld['@graph'].push({ '@type': 'VideoObject', name: g.title, description: g.videoM.alt, thumbnailUrl: SITE + g.videoM.pic, contentUrl: SITE + g.videoM.mp4, uploadDate: g.updated || a.updated || '2026-11-27' });
  if ((g.faq || []).length) ld['@graph'].push({ '@type': 'FAQPage', mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plain(Array.isArray(f.a) ? f.a.join(' ') : f.a) } })) });

  return head({ R, path: 'help/' + g.slug + '/', title: g.title, description: plain(g.summary), hue: a.hue, image: t && t.pic, article: true, ld }) +
`        <nav class="pg-crumbs" aria-label="Breadcrumb"><ol><li><a href="${R}">Home</a></li><li><a href="${R}help/">Help</a></li><li><a href="${R}help/#${a.area}">${esc(a.title)}</a></li><li aria-current="page">${esc(g.title)}</li></ol></nav>
        <div class="hc-layout">
${sideNav(data, R, g)}
<article class="hc-article">
<header class="hc-head">
  <p class="k-label">${esc(a.title)}</p>
  <h1 class="k-display hc-title">${esc(g.title)}</h1>
  <p class="hc-lead">${fmt(g.summary, R)}</p>
  <ul class="hc-meta">${g.time ? `<li>${icon('clock')}${esc(g.time)}</li>` : ''}<li>${icon('offline')}Works offline</li><li>${icon('lock')}Nothing is uploaded</li></ul>
  ${g.launch ? `<div class="hc-actions"><a class="btn btn-gold btn-lg" href="${href(g.launch.href, R)}">${esc(g.launch.label)}${icon('arrow')}</a></div>` : ''}
</header>
${body}<nav class="hc-pager" aria-label="More guides">
  ${g.prev ? `<a class="hc-pager-prev" href="${R}help/${g.prev.slug}/">${icon('back')}<span><small>Previous guide</small>${esc(g.prev.title)}</span></a>` : '<span></span>'}
  ${g.next ? `<a class="hc-pager-next" href="${R}help/${g.next.slug}/"><span><small>Next guide</small>${esc(g.next.title)}</span>${icon('arrow')}</a>` : '<span></span>'}
</nav>
<p class="hc-privacy">${icon('shield')}<span>${PRIVACY}</span></p>
</article>
<aside class="hc-toc" aria-label="On this page">
  <p>On this page</p>
  <ul data-hc-toc>${toc.map((x) => `<li><a href="#${x[0]}">${esc(x[1])}</a></li>`).join('')}</ul>
  ${g.launch ? `<a class="btn hc-toc-open" href="${href(g.launch.href, R)}">${esc(g.launch.label)}</a>` : ''}
</aside>
        </div>` + tail(R);
}

/* ---------- The help home ---------- */
function indexPage(data) {
  const R = '../';
  const tasks = TASKS.filter((t) => data.bySlug.has(t.slug)).map((t) => taskCard(t, data.bySlug.get(t.slug), data, R));
  const start = START.filter((s) => data.bySlug.has(s)).map((s) => data.bySlug.get(s));
  const videos = data.articles.filter(hasVideo).length;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [['Home', SITE], ['Help', SITE + 'help/']].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: x[1] })) },
    { '@type': 'CollectionPage', name: 'JustEdit help', url: SITE + 'help/', description: 'Step-by-step guides with screen recordings and pictures for every JustEdit feature.', hasPart: data.articles.map((g) => ({ '@type': 'TechArticle', headline: g.title, url: SITE + 'help/' + g.slug + '/' })) }
  ] };
  return head({ R, path: 'help/', title: 'Help and guides for every feature', description: 'Step-by-step guides with screen recordings and pictures for every JustEdit feature: the Design Studio, the PDF Studio, quick makers and every small tool.', hue: 'photo', ld }) +
`        <nav class="pg-crumbs" aria-label="Breadcrumb"><ol><li><a href="${R}">Home</a></li><li aria-current="page">Help</li></ol></nav>
        <section class="hc-hero" aria-labelledby="hc-title">
          <h1 class="k-display" id="hc-title"><span data-i18n="help.title">How do I do that?</span> <em data-i18n="help.titleEm">Pick a job, or search.</em></h1>
          <form class="hc-search" role="search" data-hc-search>
            <label for="hc-q" class="hc-vh" data-i18n="help.searchLabel">Search the guides</label>
            ${icon('search')}
            <input id="hc-q" type="search" name="q" placeholder="Try &quot;make my pdf smaller&quot; or &quot;sign&quot;" data-i18n-attr="placeholder:help.searchPh" autocomplete="off" spellcheck="false">
            <button class="btn btn-primary" type="submit" data-i18n="help.searchBtn">Search</button>
          </form>
          <p class="hc-count" data-hc-count role="status" aria-live="polite"></p>
          <p class="hc-privacy">${icon('shield')}<span data-i18n="footer.privacy">${PRIVACY}</span></p>
        </section>
${tasks.length ? `        <section class="hc-group hc-tasks" data-hc-featured aria-labelledby="hc-do">
          <div class="hc-group-head"><div><h2 id="hc-do">What do you want to do?</h2><p>Pick the job. Each one opens the best guide for it.</p></div></div>
          <div class="hc-task-grid">
${tasks.join('\n')}
          </div>
        </section>
` : ''}${start.length ? `        <section class="hc-group" data-hc-featured aria-labelledby="hc-start">
          <div class="hc-group-head"><div><h2 id="hc-start" data-i18n="help.start">Start here</h2><p data-i18n="help.startBlurb">The basics, if you are new.</p></div></div>
          <div class="hc-cards hc-cards-sm">
${start.map((g) => card(g, R)).join('\n')}
          </div>
        </section>
` : ''}        <section class="hc-group hc-topics" id="topics" data-hc-topics aria-labelledby="hc-all">
          <div class="hc-group-head"><div><h2 id="hc-all">All topics</h2><p>Every guide, grouped by what you are working on.</p></div></div>
${groupsOf(data).map((g) => `          <div class="hc-tgroup" data-hue="${g.hue}">
            <div class="hc-tgroup-head"><span class="hc-area-ic">${icon(g.icon)}</span><div><h3${g.key ? ` data-i18n="${g.key}"` : ''}>${esc(g.title)}</h3><p${g.key ? ` data-i18n="${g.key}Blurb"` : ''}>${esc(g.blurb)}</p></div></div>
            <div class="hc-topic-grid">
${g.list.map((a) => `              <details class="hc-topic" id="${a.area}" data-hc-group data-hue="${a.hue}">
                <summary><span class="hc-area-ic">${icon(a.icon)}</span><span class="hc-topic-t"><b>${esc(a.title)}</b><small>${esc(a.blurb)}</small></span><i>${a.articles.length}</i></summary>
                <div class="hc-rows">
${a.articles.map((x) => row(x, R)).join('\n')}
                </div>
              </details>`).join('\n')}
            </div>
          </div>`).join('\n')}
        </section>
        <section class="hc-empty" data-hc-empty hidden>
          <h2>No guide matches that yet</h2>
          <p>Try fewer or simpler words, or browse the topics. Every tool is also listed on the <a href="${R}tools/">all tools page</a>.</p>
          <button class="btn" type="button" data-hc-clear>Show all guides</button>
        </section>
        <p class="hc-foot-count">${data.articles.length} guides, ${videos} with screen recordings.</p>` + tail(R);
}

/* ---------- Write ---------- */
function write(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}
function build(opts) {
  opts = opts || {};
  const data = load();
  if (opts.strict) data.problems.push(...data.warnings.filter((w) => /not on disk/.test(w)));
  if (data.problems.length) throw new Error('Help centre content has problems:\n  ' + data.problems.join('\n  '));
  if (!data.articles.length) { if (!opts.quiet) console.log('Help centre: no content in scripts/help/content/'); return { pages: [], changed: 0 }; }
  let changed = 0;
  const pages = ['help/'];
  if (write(path.join(OUT, 'index.html'), indexPage(data))) changed++;
  for (const g of data.articles) {
    pages.push('help/' + g.slug + '/');
    if (write(path.join(OUT, g.slug, 'index.html'), articlePage(data, g))) changed++;
  }
  /* A guide that left the content loses its folder (only folders this generator wrote). */
  let removed = 0;
  for (const d of fs.readdirSync(OUT, { withFileTypes: true })) {
    if (!d.isDirectory() || data.bySlug.has(d.name)) continue;
    const f = path.join(OUT, d.name, 'index.html');
    if (fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(MARK)) { fs.rmSync(path.join(OUT, d.name), { recursive: true, force: true }); removed++; }
  }
  if (!opts.quiet) {
    console.log('Help centre: ' + data.articles.length + ' guides in ' + data.areas.length + ' areas, ' + changed + ' pages written' + (removed ? ', ' + removed + ' removed' : '') + '.');
    if (data.warnings.length) console.log('  ' + data.warnings.length + ' notes:\n  ' + data.warnings.slice(0, opts.all ? 999 : 40).join('\n  ') + (data.warnings.length > 40 && !opts.all ? '\n  ...' : ''));
  }
  return { pages, changed, warnings: data.warnings };
}
/* Every help URL, for the sitemap (scripts/build.js). */
function pages() { const d = load(); return d.articles.length ? ['help/'].concat(d.articles.map((g) => 'help/' + g.slug + '/')) : []; }
function report() {
  const d = load();
  for (const a of d.areas) {
    console.log('\n' + a.title + ' (' + a.area + ', ' + a.articles.length + ' guides)');
    for (const g of a.articles) console.log('  ' + (hasVideo(g) ? 'V' : '-') + ' ' + String(picCount(g)).padStart(2) + ' pics  ' + g.slug + '  ' + g.title);
  }
  console.log('\n' + d.articles.length + ' guides, ' + d.articles.filter(hasVideo).length + ' with a clip, ' + d.articles.reduce((n, g) => n + picCount(g), 0) + ' pictures.');
  if (d.problems.length) console.log('\nProblems:\n  ' + d.problems.join('\n  '));
  if (d.warnings.length) console.log('\nNotes:\n  ' + d.warnings.join('\n  '));
}

/* One area on its own: problems and notes, nothing written. For whoever is writing that area. */
function check(area) {
  const d = load(area);
  if (!d.areas.length) { console.log('No content file: scripts/help/content/' + area + '.json'); return 1; }
  const a = d.areas[0];
  for (const g of a.articles) console.log('  ' + (hasVideo(g) ? 'V' : '-') + ' ' + String(picCount(g)).padStart(2) + ' pics  ' + g.slug + '  ' + g.title);
  console.log(a.articles.length + ' guides, ' + a.articles.filter(hasVideo).length + ' with a clip, ' + a.articles.reduce((n, g) => n + picCount(g), 0) + ' pictures.');
  const NL = String.fromCharCode(10);
  if (d.warnings.length) console.log(NL + 'Notes:' + NL + '  ' + d.warnings.join(NL + '  '));
  if (d.problems.length) console.log(NL + 'PROBLEMS (must fix):' + NL + '  ' + d.problems.join(NL + '  '));
  else console.log(NL + 'No problems.');
  return d.problems.length ? 1 : 0;
}

module.exports = { build, pages, load, MARK };
if (require.main === module) {
  const ci = process.argv.indexOf('--check');
  if (ci > 0) process.exit(check(process.argv[ci + 1] || ''));
  else if (process.argv.includes('--report')) report();
  else { try { build({ strict: process.argv.includes('--strict'), all: process.argv.includes('--all') }); } catch (err) { console.error(err.message); process.exit(1); } }
}

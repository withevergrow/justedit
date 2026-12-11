#!/usr/bin/env node
/* Category hubs and feature pages, generated from assets/data/site.json. See docs/SITE.md.
   Run from the repo root:  node scripts/build-pages.js   (node scripts/build.js runs it too)
   Writes:
     <url>/index.html        one page per live or beta category, audience hub or feature, and per comparison page
     assets/js/app.js        the site index block (header search and the drawer's hub list)
     index.html              the "Browse by what you need" list and the footer hub links
     llms.txt                the "Find by need" section
   Entries with status "soon" are data only: no page, no link, no mention anywhere.
   The output depends only on the data, so running it twice changes nothing. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const AGENT_SETUP = require('../assets/js/le-agent-setup.js'); // per-agent MCP / CLI setup blocks (agentSetup pages, docs/AGENT-SETUP.md)
const SITE = 'https://justedit.io/';
const DATA = path.join(ROOT, 'assets/data/site.json');
const MARK = '<meta name="generator" content="scripts/build-pages.js">';
const VISIBLE = ['live', 'beta'];
const PAGE_KINDS = ['category', 'audience', 'feature'];

/* ---------- Icons (24px stroke). Tools from build.js bring their own. ---------- */
const ICONS = {
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.4"/><path d="m21 15-4.2-4.2a1.5 1.5 0 0 0-2.1 0L7 18"/>',
  pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  pdfstudio: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="m9.5 17 4.8-4.8a1.3 1.3 0 0 1 1.8 1.8L11.3 18.8 9 19.3z"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  sizes: '<rect x="3" y="7" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="18" rx="1.5"/>',
  shop: '<path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>',
  school: '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  collage: '<rect x="3" y="3" width="8" height="10" rx="2"/><rect x="13" y="3" width="8" height="6" rx="2"/><rect x="13" y="11" width="8" height="10" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/>',
  background: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15.5l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8" r="1.5"/>',
  recipes: '<path d="M6 3h9l3 3v15H6z"/><path d="M15 3v4h4M9 12h6M9 16h4"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  brand: '<path d="M12 3.5l2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 15.4l-4.6 2.4.9-5.2-3.8-3.6 5.2-.8z"/><path d="M5 21h14"/>',
  convert: '<path d="M4 7h11l-3-3M20 17H9l3 3"/><path d="M17 4h3v6M7 20H4v-6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  storage: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  frame: '<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="10" height="10" rx="1"/>',
  resize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  redact: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6M7 14h10"/>',
  cutout: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21c.8-4 3.6-6 7-6s6.2 2 7 6"/><path d="M3 3h3M18 3h3M3 3v3M21 3v3" />',
  thumbnail: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  carousel: '<rect x="6" y="5" width="12" height="14" rx="2"/><path d="M3 7v10M21 7v10"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5.5 3.5-5.5 3.5z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  eraser: '<path d="M9 20h11"/><path d="m4.6 14.2 9-9a2 2 0 0 1 2.8 0l3 3a2 2 0 0 1 0 2.8L12.3 18 9 20l-4.4-4.4a1 1 0 0 1 0-1.4z"/><path d="m9.6 9.2 5.4 5.4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-3.5-3.5"/>',
  stack: '<rect x="4" y="4" width="13" height="16" rx="2"/><path d="M8 2h11a2 2 0 0 1 2 2v15"/>',
  split: '<path d="M16 3h5v5M8 3H3v5M21 3l-7 7M3 3l7 7M12 22v-8"/>',
  stamp: '<path d="M5 22h14M19.3 14.3A2 2 0 0 0 18 14H6a2 2 0 0 0-2 2v2h16v-2a2 2 0 0 0-.7-1.7zM14 14V9.5a4 4 0 1 0-4 0V14"/>',
  compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2a10 10 0 0 0 0 20c.9 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>',
  filters: '<circle cx="9" cy="9" r="5.5"/><circle cx="15" cy="15" r="5.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v16H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M4 20.5A1.5 1.5 0 0 0 5.5 22H20"/>',
};

/* ---------- Helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const headline = (s) => esc(s).replace(/\{([^}]*)\}/g, '<em>$1</em>');
const plain = (s) => String(s).replace(/[{}]/g, '');
const ld = (o) => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';

function buildModule() { return require('./build.js'); }

function svg(name, extra) {
  const tools = buildModule().I || {};
  const p = ICONS[name] || tools[name] || ICONS.grid;
  return `<svg data-icon="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${p}</svg>`;
}

/* ---------- Data ---------- */
function load() {
  const raw = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const b = buildModule();
  const byId = new Map();
  for (const e of raw.entries) {
    if (byId.has(e.id)) throw new Error('site.json: duplicate id ' + e.id);
    byId.set(e.id, e);
  }
  /* The single-step tools live in scripts/build.js (TOOLS); site.json refers to them as "tool:<slug>". */
  for (const t of b.TOOLS) {
    byId.set('tool:' + t.slug, { id: 'tool:' + t.slug, kind: 'tool', status: 'live', title: t.name, tagline: t.desc, launch: t.slug + '/', icon: t.icon, cat: t.cat, keywords: [t.slug.replace(/-/g, ' ')] });
  }
  const site = { raw, byId, entries: raw.entries, cats: b.CATS, tools: b.TOOLS };
  site.get = (id) => {
    const e = byId.get(id);
    if (!e) throw new Error('site.json: unknown id "' + id + '"');
    return e;
  };
  site.visible = (e) => VISIBLE.includes(e.status);
  site.hasPage = (e) => PAGE_KINDS.includes(e.kind) && !!e.url && site.visible(e);
  site.pages = raw.entries.filter(site.hasPage);
  site.hubs = site.pages.filter((e) => e.kind !== 'feature');
  site.features = site.pages.filter((e) => e.kind === 'feature');
  /* Items in listings: live or beta only, resolved, never duplicated. */
  site.items = (ids) => {
    const seen = new Set();
    return (ids || []).map(site.get).filter((e) => site.visible(e) && !seen.has(e.id) && seen.add(e.id));
  };
  /* Comparison pages ("<competitor>-alternative/"): a list of their own, so the no-brand-names rule for entries still holds. */
  site.comparisons = (raw.comparisons || []).filter(site.visible);
  validate(site);
  validateComparisons(site);
  return site;
}

function launchExists(site, launch) {
  const p = launch.split(/[?#]/)[0];
  if (!p) return true;
  if (site.pages.some((e) => e.url === p)) return true;
  const f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  return fs.existsSync(f);
}

function validate(site) {
  const errs = [];
  const urls = new Set();
  for (const e of site.entries) {
    if (!/^[a-z0-9-]+$/.test(e.id)) errs.push(e.id + ': ids are lowercase words joined by hyphens');
    if (!['category', 'audience', 'feature', 'tool'].includes(e.kind)) errs.push(e.id + ': unknown kind ' + e.kind);
    if (!['live', 'beta', 'soon'].includes(e.status)) errs.push(e.id + ': status must be live, beta or soon');
    if (!e.title || !e.tagline) errs.push(e.id + ': needs a title and a tagline');
    if (e.url) {
      if (!/^[a-z0-9-]+\/$/.test(e.url)) errs.push(e.id + ': url must look like "short-name/"');
      if (urls.has(e.url)) errs.push(e.id + ': url ' + e.url + ' is used twice');
      urls.add(e.url);
    }
    const refs = [].concat(e.related || [], e.parents || [], e.audiences || [], e.items || [], ...(e.sections || []).map((s) => s.items || []));
    refs.forEach((r) => { if (!site.byId.has(r)) errs.push(e.id + ': refers to unknown id ' + r); });
    if (!site.visible(e)) continue;
    if (e.kind === 'tool' && !e.launch) errs.push(e.id + ': a tool needs a launch URL');
    if (e.launch && !launchExists(site, e.launch)) errs.push(e.id + ': launch ' + e.launch + ' does not resolve to a page');
    if (!site.hasPage(e)) continue;
    const dir = path.join(ROOT, e.url);
    if (!e.handmade && fs.existsSync(path.join(dir, 'index.html')) && !fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes(MARK)) {
      errs.push(e.id + ': ' + e.url + ' already holds a page this script did not write');
    }
    ['headline', 'metaTitle', 'description', 'summary', 'privacy'].forEach((k) => { if (!e[k]) errs.push(e.id + ': needs ' + k); });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.updated || '')) errs.push(e.id + ': needs "updated" (YYYY-MM-DD), the date the page last changed; the sitemap uses it');
    if (e.description && e.description.length > 170) errs.push(e.id + ': description is over 170 characters');
    if (!Array.isArray(e.faq) || e.faq.length < 2 || e.faq.length > 5) errs.push(e.id + ': needs 2 to 5 FAQ entries');
    if (e.widget && !WIDGETS.includes(e.widget)) errs.push(e.id + ': unknown widget ' + e.widget);
    if (e.tool && !INLINE_TOOLS[e.tool]) errs.push(e.id + ': unknown inline tool ' + e.tool);
    if (e.kind === 'feature') {
      if (!e.launch || !e.launchLabel) errs.push(e.id + ': needs launch and launchLabel');
      if (!Array.isArray(e.does) || e.does.length < 3 || e.does.length > 5) errs.push(e.id + ': needs 3 to 5 "does" bullets');
      if (!Array.isArray(e.steps) || e.steps.length !== 3) errs.push(e.id + ': needs exactly 3 steps');
      if (!(e.parents || []).some((p) => site.hasPage(site.byId.get(p)))) errs.push(e.id + ': needs a live parent category');
    } else if (!e.sections && !e.directory) errs.push(e.id + ': a hub needs sections');
  }
  if (errs.length) throw new Error('site.json has problems:\n  ' + errs.join('\n  '));
}

/* ---------- Media: pictures, cut-outs, clips and social cards ----------
   Everything is optional. The media hub delivers files into assets/photos/pages/ (hub/, fam/, clips/, og/, credits.json) and assets/media/pages/;
   until a file exists the page uses what the homepage already ships (role cut-outs, mesh gradients, home clips, og.png).
   None of it is precached: assets/photos/ and assets/media/ are on demand in build.js. */
const has = (rel) => !!rel && fs.existsSync(path.join(ROOT, rel));
const pick = (list) => list.find(has) || null;
/* Pixel size of a WebP, PNG or JPEG, for width and height attributes (no layout shift). */
function imgSize(rel) {
  const b = fs.readFileSync(path.join(ROOT, rel));
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  }
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  throw new Error('build-pages: cannot read the size of ' + rel);
}
const LAND = 'assets/photos/landing/';
/* The object that stands for each hub (the homepage's role pictures) and for each family of feature pages (its art). */
const HUB_CUT = { photo: 'role-photo', pdf: 'role-pdf', expert: 'role-expert', photographers: 'role-photographers', social: 'role-social', sellers: 'role-sellers', business: 'role-business', office: 'role-office', teachers: 'role-teachers', 'privacy-tools': 'role-privacy', 'ai-agents': 'role-agents', tools: 'role-every' };
const FAM_CUT = { collage: 'butterfly', background: 'monstera', recipe: 'rose', sizes: 'skater', edit: 'role-photographers', text: 'eucalyptus', brand: 'role-expert', doc: 'role-pdf', convert: 'role-pdf', fromPdf: 'role-pdf', install: 'role-social', storage: 'role-every', code: 'role-agents', office: 'role-office', privacy: 'role-privacy', shop: 'role-sellers', class: 'role-teachers', invoice: 'role-business' };
/* Mesh gradients from the homepage (assets/photos/landing/mesh-*.webp), shown in Aqua and Lapis. */
const HUB_MESH = { photo: 'studio', pdf: 'pdf', expert: 'expert', photographers: 'expert', social: 'cutout', sellers: 'makers', business: 'makers', office: 'pdf', teachers: 'makers', 'privacy-tools': 'agents', 'ai-agents': 'agents', tools: 'studio' };
const FAM_MESH = { collage: 'studio', background: 'cutout', recipe: 'cutout', sizes: 'cutout', edit: 'expert', text: 'studio', brand: 'makers', doc: 'pdf', convert: 'pdf', fromPdf: 'pdf', install: 'agents', storage: 'agents', code: 'agents', office: 'pdf', privacy: 'agents', shop: 'makers', class: 'makers', invoice: 'pdf' };
/* Product clips. A family's own clip (assets/media/pages/) wins; otherwise the homepage clip of the studio it opens in. */
const CLIPS = {
  studio: { base: 'assets/media/home/clip-studio', poster: 'assets/img/home/clip-studio.webp', m: true, where: 'the Design Studio', label: 'Screen recording: a template opens in the Design Studio, its headline is retyped and three gradient backgrounds are tried.' },
  pdf: { base: 'assets/media/home/clip-pdf', poster: 'assets/img/home/clip-pdf.webp', m: true, where: 'the PDF Studio', label: 'Screen recording: an agreement is open in the PDF Studio, a signature is drawn and placed on the page.' },
  makers: { base: 'assets/media/home/clip-makers', poster: 'assets/img/home/clip-makers.webp', m: false, tall: true, where: 'a quick maker', label: 'Screen recording: the quote card maker’s short form is filled in, the card updates as you type, and three styles are tried.' },
  collage: { where: 'the collage maker', label: 'Screen recording: three photos are dropped into an empty three-cell collage, two cells are swapped by dragging one onto the other, and the corners are rounded.' },
  cutout: { where: 'the background remover', label: 'Screen recording: one tap on Remove background cuts a family out of a photo, then a peach colour is picked so they stand on a bright background.' },
  sizes: { where: 'export every size', label: 'Screen recording: from one open design, Download, Every size picks a square post, a portrait post and a story, the three adapted previews appear and they download together as a zip.' },
  redact: { where: 'the PDF Studio', label: 'Screen recording: a phone number is found in a PDF, blacked out for good, checked and the redacted copy is downloaded.' },
  invoice: { where: 'the invoice maker', label: 'Screen recording: on a GST tax invoice the quantity and unit price of a line are typed in, the amounts and total due update on the preview, and the invoice is downloaded as a PDF.' },
  certificates: { where: 'bulk certificates', label: 'Screen recording: a list of five names is pasted into the certificate maker and five certificates, one for each name, are made.' },
  edit: { where: 'the photo editor', label: 'Screen recording: brightness and warmth are raised on a photo with two sliders, then the photo is cropped square.' },
  shadow: { where: 'product shadows', label: 'Screen recording: a product cut-out of a mug gets a soft shadow on a warm colour backdrop, and the shadow is softened.' },
  /* The comparison pages' clips (node scripts/record-alt-clips.js). Inside a cut-out, the model's run is shown faster. */
  'alt-design': { where: 'the Design Studio', label: 'Screen recording: a template opens from the gallery in the Design Studio, its headline is retyped to Friends Club, a photo of two friends is added and its background is removed, and the design is downloaded as a PNG.' },
  'alt-photo': { where: 'the Design Studio', label: 'Screen recording: a portrait of two friends is cut out with soft edges for hair, a peach gradient goes behind them as a new background, and warmth and contrast are raised with two sliders.' },
  'alt-xp-curves': { where: 'Expert mode', label: 'Screen recording: in Expert mode an S-curve is drawn on a picnic photo and the blue curve is pulled down for warmth.' },
  'alt-xp-layers': { where: 'Expert mode', label: 'Screen recording: in Expert mode an Exposure adjustment layer, a gradient mask and the Multiply blend mode darken the sky of a beach photo.' },
  'alt-xp-heal': { where: 'Expert mode', label: 'Screen recording: in Expert mode the Heal brush removes bushes from a photo of desert dunes.' },
  'alt-pdf': { where: 'the PDF Studio', label: 'Screen recording: an invoice and terms are added to an open letter in the PDF Studio, the terms page is dragged in after the letter, the letter is signed, and the merged file is compressed and saved.' },
};
const FAM_CLIP = { collage: ['collage', 'studio'], background: ['cutout', 'studio'], sizes: ['sizes', 'studio'], edit: ['edit', 'studio'], text: ['studio'], recipe: ['edit', 'studio'], doc: ['pdf'], convert: ['pdf'], fromPdf: ['pdf'], office: ['redact', 'pdf'], invoice: ['invoice', 'pdf'], class: ['certificates', 'makers'], brand: ['makers'], shop: ['shadow', 'makers'] };
const HUB_CLIP = { photo: ['collage', 'studio'], pdf: ['pdf'], social: ['sizes', 'studio'], sellers: ['shadow', 'makers'], business: ['invoice', 'makers'], office: ['redact', 'pdf'], teachers: ['certificates', 'pdf'], photographers: ['edit', 'studio'], expert: ['edit', 'studio'], 'privacy-tools': ['redact'] };

function fam(e) { return e.kind === 'feature' ? (e.art && FAM_CUT[e.art] ? e.art : 'edit') : null; }
function meshFor(e) { return e.kind === 'feature' ? FAM_MESH[fam(e)] : (HUB_MESH[e.id] || 'studio'); }
function media(rel) { const [w, h] = imgSize(rel); return { src: rel, w, h }; }
function cutFor(e) {
  const f = fam(e);
  const rel = e.kind === 'feature'
    ? pick(['assets/photos/pages/fam/peek-' + f + '.webp', LAND + FAM_CUT[f] + '.webp'])
    : pick(['assets/photos/pages/hub/hub-' + e.id + '.webp', LAND + (HUB_CUT[e.id] || 'role-every') + '.webp']);
  return rel ? media(rel) : null;
}
/* Descriptions of the family stills (from the media hub, which shot them from the real app). */
const FAM_ALT = {
  collage: 'JustEdit’s collage maker with four photos in a rounded grid',
  background: 'A photo blurred behind a cream title card, with the Background panel open',
  recipe: 'The Cinematic Portrait recipe: a before-and-after slider beside its steps',
  sizes: 'One brunch poster in three sizes: square post, portrait post and story',
  edit: 'The photo editor’s Adjust panel with brightness and warmth raised',
  text: 'A two-line serif title selected on a photo, with the Text panel open',
  brand: 'The Brand kit panel with three colours and three fonts beside a poster',
  doc: 'A services agreement in the PDF Studio with a drawn signature placed',
  convert: 'A Word report converted to PDF pages in Convert to PDF',
  install: 'A phone home screen with the JustEdit app installed',
  storage: 'The storage manager listing what JustEdit keeps on this device',
  code: 'A .jedesign.json file beside the design it renders',
  office: 'A contract in the PDF Studio with black redaction bars and a CONFIDENTIAL watermark',
  privacy: 'Photo privacy check showing where, when and what took the photo',
  shop: 'A product photo of a mug with a soft shadow and a price tag',
  class: 'The certificate maker with a finished certificate',
  invoice: 'A GST tax invoice ready to fill in',
};
function stillFor(e) {
  const own = 'assets/photos/pages/still/' + e.id + '.webp';   /* a page's own picture (data: stillAlt says what it shows) */
  if (has(own)) return Object.assign(media(own), { alt: e.stillAlt || e.title });
  const f = fam(e); const rel = f && pick(['assets/photos/pages/fam/fam-' + f + '.webp']); return rel ? Object.assign(media(rel), { alt: FAM_ALT[f] || '' }) : null;
}
function clipFor(e) {
  const names = e.clip ? [e.clip] : e.kind === 'feature' ? FAM_CLIP[fam(e)] : HUB_CLIP[e.id];
  for (const n of names || []) {
    const c = CLIPS[n];
    const base = c.base || 'assets/media/pages/clip-' + n;
    const poster = c.poster || 'assets/photos/pages/clips/clip-' + n + '.webp';
    if (!has(base + '.webm') || !has(base + '.mp4') || !has(poster)) continue;
    const m = c.base ? c.m : has(base + '-m.webm') && has(base + '-m.mp4') && has(poster.replace('.webp', '-m.webp'));
    return Object.assign({}, c, { name: n, base, poster, m, size: imgSize(poster) });
  }
  return null;
}
/* The social card: the page's own, then its family's or hub's, then the site card. */
function ogFor(site, e) {
  const slug = e.url.replace(/\/$/, '');
  const rel = pick(['assets/photos/pages/og/' + slug + '.jpg', e.kind === 'feature' ? 'assets/photos/pages/og/fam-' + fam(e) + '.jpg' : null, 'assets/icons/og.jpg'].filter(Boolean));
  const [w, h] = imgSize(rel);
  return { url: SITE + rel, w, h, alt: plain(e.title) + ': ' + e.tagline + '. JustEdit, in your browser.' };
}

/* The answer-first summary near the top: what it is, then what it costs and where files go. Quotable on its own. */
function answer(e) {
  if (e.answer) return e.answer;
  const acct = /account/i.test(e.summary) ? '' : ' needs no account and';
  const tail = e.kind === 'feature'
    ? `It is free,${acct || ''} runs in your browser, so your files are never uploaded.`.replace('free, runs', 'free and runs')
    : `Every tool here is free,${acct || ''} runs in your browser, so your files stay on this device.`.replace('free, runs', 'free and runs');
  return e.summary.trim() + ' ' + tail;
}

/* ---------- Shared page parts ---------- */
function head(site, e, ldGraph) {
  const url = SITE + e.url;
  const title = plain(e.metaTitle) + ' | JustEdit';
  const og = ogFor(site, e);
  return `<!doctype html>
<html lang="en" data-root="../">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(e.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large">
${MARK}
<meta name="theme-color" content="#FAFAFA">
<link rel="manifest" href="../manifest.webmanifest">
<link rel="icon" href="../assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../assets/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="JustEdit">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(plain(e.metaTitle))}">
<meta property="og:description" content="${esc(e.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${og.url}">
<meta property="og:image:width" content="${og.w}">
<meta property="og:image:height" content="${og.h}">
<meta property="og:image:alt" content="${esc(og.alt)}">
<meta property="article:modified_time" content="${e.updated}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(plain(e.metaTitle))}">
<meta name="twitter:description" content="${esc(e.description)}">
<meta name="twitter:image" content="${og.url}">
<meta name="twitter:image:alt" content="${esc(og.alt)}">
<link rel="stylesheet" href="../assets/css/app.css">
<link rel="stylesheet" href="../assets/css/le-skins.css">
<link rel="stylesheet" href="../assets/css/le-kit.css">
<link rel="stylesheet" href="../assets/css/pages.css">
<link rel="stylesheet" href="../assets/css/le-footer.css">
<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}</script>
${ld({ '@context': 'https://schema.org', '@graph': ldGraph.map((g) => g['@type'] === 'WebPage' || g['@type'] === 'CollectionPage' ? Object.assign(g, { primaryImageOfPage: { '@type': 'ImageObject', url: og.url, width: og.w, height: og.h } }) : g) })}
</head>
<body class="le-built pg-body pg-kit">
<a class="skip" href="#main">Skip to content</a>
<div class="le-app">
  <aside class="le-side" data-fill aria-label="Menu"></aside>
  <div class="le-main">
    <header class="le-top" data-fill></header>
    <main id="main" class="le-content">
      <div class="pg">
`;
}

function footerHTML(site, rel) {
  const hubs = site.hubs.map((h) => `<a href="${rel}${h.url}">${esc(h.title)}</a>`).join('\n              ');
  return `<footer class="hp-foot pg-foot">
          <div class="hp-foot-top">
            <a class="le-brand" href="${rel || './'}"><span class="le-mark" aria-hidden="true"><svg aria-hidden="true" focusable="false" viewBox="0 0 512 512"><defs><linearGradient id="lepf-sb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1D2040"/><stop offset="1" stop-color="#121427"/></linearGradient><linearGradient id="lepf-sc" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#FFF8EC"/><stop offset="1" stop-color="#EFE0C9"/></linearGradient><linearGradient id="lepf-sd" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#C21E58"/><stop offset="1" stop-color="#FF9A5E"/></linearGradient></defs><g class="je-ink"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#lepf-sb)"/></g><g class="je-cream" display="none"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#lepf-sc)"/></g><g class="je-glyph"><path class="je-j" d="M152.5 473 154.7 464.1Q172.5 464.1 187.5 451.5Q202.6 438.9 210.1 408.3L269.1 197.3Q271.8 187.1 270.9 182.9Q270 178.6 264.7 178.6Q258 178.6 252.3 185.1Q246.5 191.5 240.7 206.6L230.5 233.6H222.1L234.5 199Q243.8 173.3 262.7 163.4Q281.5 153.4 301.5 153.4Q324.1 153.4 334 162.9Q344 172.4 344.9 186.9Q345.8 201.3 341.8 215.4L303.7 354.2Q297.5 380.4 289.9 398.1Q282.4 415.8 272.4 428.2Q262.5 440.6 248.3 450.8Q234.5 460.6 211.9 466.8Q189.3 473 152.5 473Z" fill="#fff"/><path d="M285.9 90Q285.9 66.1 301.5 54.5Q317 43 340 43Q359.5 43 369.5 50.5Q379.5 58.1 379.5 73.1Q379.5 94 363.7 106.6Q348 119.2 325 119.2Q305.9 119.2 295.9 111.7Q285.9 104.2 285.9 90Z" fill="url(#lepf-sd)"/></g></svg></span><span class="le-wordmark">justedit<span></span></span></a>
            <nav aria-label="Footer">
              <a href="${rel}studio/">Design Studio</a>
              <a href="${rel}pdf-studio/">PDF Studio</a>
              <a href="${rel}recipes/">Recipes</a>
              <a href="${rel}about/">Privacy</a>
              <button type="button" data-le-install>Install</button>
              <button type="button" data-le-storage>Storage</button>
              <a href="${rel}llms.txt">llms.txt</a>
            </nav>
          </div>
          <nav class="pg-foot-hubs" aria-label="Browse by need">
              ${hubs}
          </nav>
          <p>&copy; ${new Date().getFullYear()} JustEdit. Works offline. Your bills, IDs, and photos never leave your device.</p>
        </footer>`;
}

function tail(site, e, clip) {
  return `
        ${FOOT_BEGIN}
        ${footerPartial(site, '../')}
        ${FOOT_END}
      </div>
    </main>
  </div>
</div>
<button class="le-scrim" type="button" data-scrim hidden tabindex="-1" aria-label="Close menu"></button>
<script src="../assets/js/app.js"></script>${widgetScripts(e)}${toolScripts(e)}
<script src="../assets/js/le-footer.js" defer></script>${e.competitor ? (clip ? '\n' + ALT_CLIP_JS : '') + (e.showcase || e.expert ? '\n' + ALT_LZ_JS : '') : (clip ? '\n' + CLIP_JS : '') + (e.kind !== 'feature' ? '\n' + HX_JS : '')}
${REVEAL_JS}
</body>
</html>
`;
}

/* The clip: nothing about it loads with the page. Its poster is set when it comes within 600 px of the screen; the video is
   fetched only when it is on screen and plays (phones get the 480 x 600 cut, swapped in at that moment), muted, with a Pause
   button. Under reduced motion, Save-Data or without IntersectionObserver it stays a poster with native controls.
   (Calling load() up front to swap in the phone cut started the download at once and kept the network busy for ~15 s.) */
/* Once-only scroll reveal. Only things below the fold are marked (.pg-rv), so nothing above the fold ever hides, and nothing hides
   without script, under reduced motion, or in print (pages.css). Each is released from the class after it has played. */
const REVEAL_JS = `<script>(function(){if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;var S='.pg-sec .k-section-head,.pg-sec .k-card,.pg-sec .k-frame,.pg-sec .k-faq,.pg-sec .pg-sample-parts,.pg-group .k-card',vh=innerHeight,els=[].filter.call(document.querySelectorAll(S),function(el){return !el.closest('.pg-hx,.pg-hero,.hp-dir-list')&&!(el.parentElement&&el.parentElement.closest(S))&&el.getBoundingClientRect().top>vh*0.92});if(!els.length)return;var io=new IntersectionObserver(function(x){var k=0;x.forEach(function(i){if(!i.isIntersecting)return;var el=i.target;io.unobserve(el);el.style.transitionDelay=Math.min(k++,6)*50+'ms';el.classList.add('is-in');setTimeout(function(){el.classList.remove('pg-rv','is-in');el.style.transitionDelay=''},1500)})},{threshold:0.1,rootMargin:'0px 0px -6% 0px'});els.forEach(function(el){el.classList.add('pg-rv');io.observe(el)})})();</script>`;

const CLIP_JS = `<script>(function(){var v=document.querySelector('[data-pg-video]');if(!v)return;var b=document.querySelector('[data-pg-vbtn]'),f=v.parentNode,io='IntersectionObserver' in window,auto=io&&!!b&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!(navigator.connection&&navigator.connection.saveData),m=auto&&!!v.getAttribute('data-m')&&matchMedia('(max-width: 600px)').matches,p=false,ready=false;function rdy(){f.classList.add('is-ready')}f.classList.add('pg-fade');v.addEventListener('loadeddata',rdy);setTimeout(rdy,3000);function poster(){if(!v.getAttribute('poster')){v.setAttribute('poster',m?v.getAttribute('data-mp'):v.getAttribute('data-poster'));var im=new Image();im.onload=rdy;im.src=v.getAttribute('poster')}if(m)f.classList.add('is-m')}function go(){if(p)return;if(!ready){ready=true;}v.play().catch(function(){})}if(!io){poster();return}new IntersectionObserver(function(x,o){if(x[0].isIntersecting){poster();o.disconnect()}},{rootMargin:'600px 0px'}).observe(v);if(!auto)return;v.removeAttribute('controls');b.hidden=false;function t(){b.setAttribute('aria-pressed',p?'true':'false');b.lastChild.textContent=p?'Play':'Pause';f.classList.toggle('is-paused',p)}b.addEventListener('click',function(){p=!p;if(p)v.pause();else go();t()});new IntersectionObserver(function(x){x.forEach(function(i){if(i.isIntersecting)go();else v.pause()})},{threshold:0.35}).observe(v);t()})();</script>`;

function crumbs(trail) {
  const items = trail.map((t, i) => i === trail.length - 1
    ? `<li aria-current="page">${esc(t[0])}</li>`
    : `<li><a href="${t[1]}">${esc(t[0])}</a></li>`).join('');
  return `<nav class="pg-crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}
function crumbsLD(trail) {
  return { '@type': 'BreadcrumbList', itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t[0], item: t[2] })) };
}
function faqLD(e) {
  return { '@type': 'FAQPage', mainEntity: e.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
}

/* The launch control. Install and storage open their dialogs in place; the href is the fallback. */
function launchAttrs(e) {
  return e.action === 'install' ? ' data-le-install' : e.action === 'storage' ? ' data-le-storage' : e.action === 'appearance' ? ' data-appearance' : '';
}
/* The Appearance dialog opens from a click on [data-appearance] and the shell does not cancel a link, so that launch is a button. */
function launchEl(e, cls, rel, inner) {
  if (e.action === 'appearance') return `<button type="button" class="${cls}"${launchAttrs(e)}>${inner}</button>`;
  return `<a class="${cls}" href="${rel}${e.launch}"${launchAttrs(e)}>${inner}</a>`;
}
function badge(e) { return e.status === 'beta' ? '<span class="pg-beta">Beta</span>' : ''; }
const hrefOf = (site, e, rel) => site.hasPage(e) ? rel + e.url : rel + e.launch;

/* ---------- Parts, built on the design kit (assets/css/le-kit.css, docs/redesign/kit.md) ----------
   Every component here is a kit class (k-card, k-icon, k-hero, k-frame, k-faq, k-related, k-cta, k-stat). The page stylesheet
   (pages.css, body.pg-kit) only lays them out; colour, shape, type and depth come from the kit's tokens, so each of the eight
   themes draws them its own way. */
const ICN = ['k-icon', 'k-icon k-icon--2', 'k-icon k-icon--3'];
const icn = (i, extra) => ICN[i % 3] + (extra ? ' ' + extra : '');

/* One entry: an icon tile (the theme's own three hues in turn), the name, a line. The whole card is the link: a feature with a
   page links to the page, one without opens its tool. */
function tile(site, e, rel, i) {
  return `<li><a class="k-card pg-tile" href="${hrefOf(site, e, rel)}"><span class="${icn(i || 0)}" aria-hidden="true">${svg(e.icon)}</span><span class="pg-tile-t"><b>${esc(e.title)}${badge(e)}</b><small>${esc(e.tagline)}</small></span><svg class="k-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`;
}
/* The first entries of a hub's first group: a bento. One tall picture card (the hub's own photo) and two soft-field cards. */
function featTile(site, e, rel, i, jobCard) {
  const body = `<span class="${icn(i, 'k-icon--lg')}" aria-hidden="true">${svg(e.icon)}</span><span class="pg-feat-t"><b>${esc(e.title)}${badge(e)}</b><small>${esc(e.tagline)}</small></span>`;
  const arrow = '<svg class="k-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  if (i === 0 && jobCard) {
    return `<a class="k-card k-card--picture k-span-2 k-tall pg-feat pg-feat-pic" href="${hrefOf(site, e, rel)}"><span class="k-card__media"><img src="${rel}${jobCard.src}" width="${jobCard.w}" height="${jobCard.h}" alt="" loading="lazy" decoding="async"></span><span class="k-card__body">${body}</span>${arrow}</a>`;
  }
  return `<a class="k-card k-card--hue k-span-2 pg-feat" href="${hrefOf(site, e, rel)}">${body}${arrow}</a>`;
}

/* ---------- Picture cards (hub listings, the makers list, "More in"): the item's own picture on top, its icon as a chip
   over the picture's edge, the name and one line under it. A feature uses the right part of its social preview
   (assets/photos/pages/thumb/, scripts/gen-media/page-thumbs.py); a tool its card picture; anything else a soft field in the
   theme's hue with the icon large. Layout is pages.css (.pg-pgrid, .pg-split). */
function picFor(site, e) {
  const own = 'assets/photos/pages/card/' + e.id + '.webp'; if (has(own)) return own;
  const mk = /[?&]make=([\w-]+)/.exec(e.launch || ''); if (mk && has('assets/img/makers/' + mk[1] + '.webp')) return 'assets/img/makers/' + mk[1] + '.webp';
  if (e.kind === 'tool') { const t = 'assets/photos/tools/' + e.launch.replace(/[/?#].*$/, '') + '/card.webp'; return has(t) ? t : null; }
  if (site.hasPage(e)) { const t = 'assets/photos/pages/thumb/' + e.url.replace(/\/$/, '') + '.webp'; if (has(t)) return t; }
  return null;
}
function pcard(site, e, rel, i, cls, pic, attrs) {
  const src = pic || picFor(site, e);
  const media = src
    ? `<span class="pg-pc-pic"><img src="${rel}${src}" width="480" height="300" alt="" loading="lazy" decoding="async"></span>`
    : `<span class="pg-pc-pic pg-pc-hue pg-hue-${i % 3}" aria-hidden="true">${svg(e.icon)}</span>`;
  return `<li class="pg-pc${cls ? ' ' + cls : ''}"${attrs || ''}><a class="k-card pg-pcard" href="${hrefOf(site, e, rel)}">${media}<span class="${icn(i)} pg-pc-ic" aria-hidden="true">${svg(e.icon)}</span><span class="pg-pc-t"><b>${esc(e.title)}${badge(e)}</b><small>${esc(e.tagline)}</small></span><svg class="k-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`;
}
/* The grainy gradient behind a hub's listing (assets/photos/landing/gg-*.webp), by the kind of job. */
const HUB_GG = { photo: 'image', social: 'image', photographers: 'studios', expert: 'studios', pdf: 'pdf', office: 'pdf', business: 'pdf', teachers: 'text', sellers: 'text', 'privacy-tools': 'dev', 'ai-agents': 'dev', tools: 'dev' };
/* A different arrangement per group so a hub reads as a spread: the first is a bento led by the hub's own photo, short
   groups are three large cards, every second longer group sits beside a fan of its own pictures (70/30), the rest an even
   grid. An item listed in two groups shows only in the first, so no picture repeats on a page. */
/* On a showcase hub (photo, pdf) each card also carries its words for the search (data-k) and its kinds (data-hc), and each
   group a band of background (data-band), so the listing changes surface as it goes. */
const HS_BANDS = ['plain', 'grid', 'ink', 'steel', 'blue'];
function hubGroup(site, e, s, i, seen) {
  const items = site.items(s.items).filter((it) => !seen.has(it.id) && seen.add(it.id));
  if (!items.length) return '';
  const job = jobMedia(e);
  const show = SHOWCASE[e.id];
  const attrs = (it) => show ? ` data-k="${esc((it.title + ' ' + it.tagline + ' ' + (it.keywords || []).join(' ')).toLowerCase())}" data-hc="${hsTags(e, s.title, it.id)}"` : '';
  const cards = (cls) => items.map((it, k) => pcard(site, it, '../', k, k === 0 && cls ? cls : '', k === 0 && cls && job && job.card ? job.card.src : null, attrs(it))).join('\n            ');
  let body;
  if (i === 0 && items.length >= 4) body = `<ul class="pg-pgrid pg-pgrid--bento">\n            ${cards('pg-pc--big')}\n          </ul>`;
  else if (items.length <= 3) body = `<ul class="pg-pgrid pg-pgrid--3">\n            ${cards('')}\n          </ul>`;
  else if (i % 2 === 1) {
    const pics = items.map((it) => picFor(site, it)).filter(Boolean).slice(0, 3);
    body = `<div class="pg-split">
            <ul class="pg-pgrid pg-pgrid--2">
            ${cards('')}
            </ul>
            <figure class="pg-split-media pg-fan" aria-hidden="true">${pics.map((src, k) => `<img src="../${src}" width="480" height="300" alt="" loading="lazy" decoding="async" style="--k:${k}">`).join('')}<figcaption><b>${items.length}</b>${esc(s.title)}</figcaption></figure>
          </div>`;
  } else body = `<ul class="pg-pgrid">\n            ${cards('')}\n          </ul>`;
  return `<section class="pg-group"${show ? ` data-band="${HS_BANDS[i % HS_BANDS.length]}"` : ''} aria-labelledby="pg-g${i}">
          <h3 class="pg-sub" id="pg-g${i}">${esc(s.title)} <span>${items.length}</span></h3>
          ${body}
        </section>`;
}

/* A section head: eyebrow, a question as the heading, one line. */
function sectionHead(id, eyebrow, q, line) {
  return `<div class="k-section-head pg-head">
            ${eyebrow ? `<p class="k-label">${esc(eyebrow)}</p>` : ''}
            <h2 class="k-title pg-h2" id="${id}">${esc(q)}</h2>
            ${line ? `<p class="k-lead">${line}</p>` : ''}
          </div>`;
}

function faqHTML(e) {
  return `<section class="pg-sec pg-faq" aria-labelledby="pg-faq-title">
          ${sectionHead('pg-faq-title', 'Questions', 'What else should I know?', 'Short, honest answers. More on the <a href="../about/">privacy and install page</a>.')}
          <div class="k-faq">
            ${e.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n            ')}
          </div>
        </section>`;
}

/* The privacy promise: the answer, and three stat cards that say it in numbers. */
/* The site's one-line privacy promise (docs/UI-CRAFT.md, "Audience overrides"). The vault card uses it unless the page has its own title. */
const PRIVACY_LINE = 'Works offline. Your bills, IDs, and photos never leave your device.';
function privacyHTML(site, e, title) {
  const proof = site.byId.get('privacy-proof');
  const link = proof && site.hasPage(proof) && e.id !== 'privacy-proof' ? `<a class="pg-link" href="../${proof.url}">Check it yourself${svg('arrow')}</a>` : '';
  return `<section class="pg-sec pg-vault" aria-labelledby="pg-vault-title">
          ${sectionHead('pg-vault-title', 'Private by design', 'Do my files leave this device?', '')}
          <div class="pg-vault-grid">
            <div class="k-card k-card--hue pg-vault-a">
              <span class="k-icon k-icon--lg" aria-hidden="true">${svg('lock')}</span>
              <p>${title ? `<b>No. ${esc(title)}.</b>` : `<b>No.</b> ${PRIVACY_LINE}`} ${esc(e.privacy)}</p>
              ${link}
            </div>
            <div class="k-card k-stat pg-stat"><span class="k-stat__value">0</span><span class="k-stat__label">bytes of your files uploaded</span><div class="k-meter" style="--v:0.02" aria-hidden="true"><i></i></div></div>
            <div class="k-card k-stat pg-stat"><span class="k-stat__value">Free</span><span class="k-stat__label">No account, nothing to sign up for</span><div class="k-meter" style="--v:1" aria-hidden="true"><i></i></div></div>
            <div class="k-card k-stat pg-stat"><span class="k-stat__value">Here</span><span class="k-stat__label">The work happens in this browser</span><div class="k-meter" style="--v:1" aria-hidden="true"><i></i></div></div>
          </div>
        </section>`;
}

/* How it works: three numbered steps, one card each, in the theme's own icon hues. */
function flowHTML(steps, ids) {
  return `<section class="pg-sec pg-flow" aria-labelledby="pg-flow-title">
          ${sectionHead('pg-flow-title', 'How it works', 'How does it work?', '')}
          <ol class="pg-flow-list">
            ${steps.map((s, i) => `<li class="k-card k-card--hue"${ids ? ` id="pg-step-${i + 1}"` : ''}><span class="${icn(i)}" aria-hidden="true">${i + 1}</span><p>${esc(s)}</p></li>`).join('\n            ')}
          </ol>
        </section>`;
}
function hubSteps(e) {
  if (e.steps) return e.steps;
  return [
    e.launch && !e.action ? `Pick a tool below, or ${e.launchLabel.charAt(0).toLowerCase() + e.launchLabel.slice(1)}.` : 'Pick a tool below. It opens in this browser tab.',
    'Open your file. Your browser reads it on this device; nothing is uploaded.',
    'Save or download the result. Your work stays in this browser until you clear it.',
  ];
}

/* A short product clip in a device frame: poster first, nothing loaded until it is on screen. */
function clipHTML(e, clip) {
  if (!clip) return '';
  const mBase = clip.m ? '../' + clip.base + '-m' : '';
  const mPoster = clip.m ? '../' + clip.poster.replace('.webp', '-m.webp') : '';
  return `<section class="pg-sec pg-clip" aria-labelledby="pg-clip-title">
          ${sectionHead('pg-clip-title', 'See it work', 'What does it look like?', `A short screen recording of ${esc(clip.where)}, without sound.`)}
          <figure class="k-frame k-frame--device pg-clip-frame${clip.tall ? ' is-tall' : ''}">
            <video class="pg-vid" muted playsinline loop controls preload="none" width="${clip.size[0]}" height="${clip.size[1]}" data-poster="../${clip.poster}" data-pg-video${mBase ? ` data-m="${mBase}" data-mp="${mPoster}"` : ''} aria-label="${esc(clip.label)}">
              <source data-src="../${clip.base}.webm" type="video/webm">
              <source data-src="../${clip.base}.mp4" type="video/mp4">
            </video>
            <button type="button" class="pg-vbtn" data-pg-vbtn aria-pressed="false" hidden><svg class="pg-i-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg><svg class="pg-i-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Pause</span></button>
          </figure>
        </section>`;
}

/* The one deep block on the page: the closing call to action. */
function closeHTML(e, cut, line) {
  if (!e.launch) return '';
  return `<section class="pg-sec pg-endwrap" aria-labelledby="pg-end-title">
          <div class="k-cta pg-end">
            <div class="pg-end-copy">
              <h2 class="k-title" id="pg-end-title">${esc(plain(e.title))}, <em>on this device.</em></h2>
              <p>${esc(line)}</p>
            </div>
            <div class="k-actions">${launchEl(e, 'btn btn-gold btn-lg k-btn-on-deep', '../', esc(e.launchLabel) + svg('arrow'))}</div>
          </div>
        </section>`;
}

/* ---------- Heroes ---------- */
const HUB_JOBS = ['photo', 'pdf', 'expert', 'photographers', 'social', 'sellers', 'business', 'office', 'teachers', 'privacy-tools', 'ai-agents', 'tools'];
function jobMedia(e) {
  if (e.kind === 'feature' || !HUB_JOBS.includes(e.id)) return null;
  const photo = 'assets/photos/jobs/' + e.id + '.webp', card = 'assets/photos/jobs/' + e.id + '-card.webp', art = 'assets/photos/jobs/art/' + e.id + '.svg';
  if (!has(photo)) return null;
  return { photo: media(photo), card: has(card) ? media(card) : null, art: has(art) ? { src: art, w: 480, h: 360 } : null };
}

/* The hub hero: the job's photo fills a rounded field, the copy sits on a glass card over it (so the type is readable on every
   photo, in every theme), and the job's own object stands on the right. Graphite, Folio, Paper and Contrast draw the glass
   solid and tint or hide the photo (see pages.css). */
/* The hub hero is a live stage: the copy on a glass card on the left; on the right the hub's own object (its cut-out)
   with four of the hub's tools floating around it as picture cards. The stage leans with the pointer, and the cards take
   turns in the spotlight with their name in a caption; each card is a real link. pages.css draws it (.pg-hx), HX_JS moves
   it; with reduced motion it stands still. Graphite, Folio, Paper and Contrast draw it plainer. */
const HX_SLOTS = [[0, 2, -6], [60, 0, 5], [62, 56, -4], [0, 58, 4]];
function hubHero(site, e, cta) {
  const j = jobMedia(e);
  const cut = cutFor(e);
  const all = e.directory ? directoryItems(site, e) : [].concat(...e.sections.map((s) => site.items(s.items)));
  const uniq = [...new Map(all.map((it) => [it.id, it])).values()];
  const withPic = uniq.map((it) => ({ it, pic: picFor(site, it) })).filter((x) => x.pic);
  // Spread the four over the hub: the first, then evenly through the list, so the stage shows its range.
  const pickN = Math.min(HX_SLOTS.length, withPic.length);
  const show = Array.from({ length: pickN }, (_, k) => withPic[Math.floor(k * withPic.length / pickN)]);
  const quick = uniq.slice(0, 4);
  const href = (it) => '../' + (site.hasPage(it) ? it.url : it.launch);
  const copy = `<div class="pg-hero-copy k-card k-card--glass">
            <p class="k-label pg-eyebrow pg-hx-eyebrow"><i class="pg-hx-dot" aria-hidden="true"></i>${esc(e.eyebrow || e.title)}<span>${uniq.length} tools · works offline</span></p>
            <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
            <p class="pg-answer">${esc(answer(e))}</p>
            ${cta}
            ${quick.length ? `<nav class="pg-hx-quick" aria-label="Popular here"><span>Popular</span>${quick.map((it) => `<a href="${href(it)}">${svg(it.icon)}${esc(it.title)}</a>`).join('')}</nav>` : ''}
            <p class="pg-for">${esc(e.audience)}</p>
          </div>`;
  const stage = `<div class="pg-hx-stage" data-hx>
            <span class="pg-hx-ring" aria-hidden="true"></span>
            ${cut ? `<img class="pg-hx-obj" src="../${cut.src}" width="${cut.w}" height="${cut.h}" alt="" decoding="async" fetchpriority="high">` : ''}
            ${show.map((x, k) => { const [l, t, r] = HX_SLOTS[k]; return `<a class="pg-hx-card" href="${href(x.it)}" style="--i:${k};left:${l}%;top:${t}%;--r:${r}deg;--d:${[18, 26, 14, 22][k]}" data-hx-name="${esc(x.it.title)}"><span class="pg-hx-in"><img src="../${x.pic}" width="480" height="300" alt="" decoding="async"><b>${esc(x.it.title)}</b></span></a>`; }).join('\n            ')}
            <p class="pg-hx-cap" aria-hidden="true"><i></i><span data-hx-cap>${show.length ? esc(show[0].it.title) : ''}</span></p>
          </div>`;
  return `<section class="pg-hero k-hero pg-hero-job pg-hx" aria-labelledby="pg-title" data-job="${e.id}">
          ${j ? `<img class="pg-hero-photo" src="../${j.photo.src}"${j.card ? ` srcset="../${j.card.src} ${j.card.w}w, ../${j.photo.src} ${j.photo.w}w" sizes="(max-width: 899px) 240px, 100vw"` : ''} width="${j.photo.w}" height="${j.photo.h}" alt="" fetchpriority="high" decoding="async">` : ''}
          <div class="pg-hx-aura" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="pg-hero-grid">
            ${copy}
            ${stage}
          </div>
        </section>`;
}
/* The hero stage's motion: a spring toward the pointer, the spotlight passed round every few seconds (paused on hover,
   focus or off screen), and nothing at all with reduced motion. */
const HX_JS = `<script>(function(){var s=document.querySelector('[data-hx]');if(!s)return;var cards=[].slice.call(s.querySelectorAll('.pg-hx-card')),cap=s.querySelector('[data-hx-cap]'),n=0,t=null,held=false,vis=true;
function on(i){cards.forEach(function(c,k){c.classList.toggle('is-on',k===i)});if(cap&&cards[i]){cap.parentNode.classList.remove('is-in');void cap.offsetWidth;cap.textContent=cards[i].getAttribute('data-hx-name');cap.parentNode.classList.add('is-in')}n=i}
on(0);if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
function tick(){if(!held&&vis&&!document.hidden)on((n+1)%cards.length)}t=setInterval(tick,2800);
cards.forEach(function(c,k){c.addEventListener('pointerenter',function(){held=true;on(k)});c.addEventListener('pointerleave',function(){held=false});c.addEventListener('focus',function(){held=true;on(k)});c.addEventListener('blur',function(){held=false})});
if('IntersectionObserver' in window)new IntersectionObserver(function(x){vis=x[0].isIntersecting},{threshold:0.1}).observe(s);
if(!matchMedia('(hover: hover) and (pointer: fine)').matches)return;var h=s.closest('.pg-hx')||s,tx=0,ty=0,x=0,y=0,raf=0;
function loop(){x+=(tx-x)*0.08;y+=(ty-y)*0.08;s.style.setProperty('--mx',x.toFixed(3));s.style.setProperty('--my',y.toFixed(3));raf=Math.abs(tx-x)+Math.abs(ty-y)>0.001?requestAnimationFrame(loop):0}
h.addEventListener('pointermove',function(ev){var r=s.getBoundingClientRect();tx=Math.max(-1,Math.min(1,(ev.clientX-r.left-r.width/2)/(r.width/2)));ty=Math.max(-1,Math.min(1,(ev.clientY-r.top-r.height/2)/(r.height/2)));if(!raf)raf=requestAnimationFrame(loop)});
h.addEventListener('pointerleave',function(){tx=0;ty=0;if(!raf)raf=requestAnimationFrame(loop)})})();</script>`;

/* ---------- Showcase heroes (/photo/ and /pdf/) ----------
   The shared full-width hero (le-fullhero, assets/css/le-page-nav.css) with its fan modifier (le-fullhero--fan): a centred
   headline, a fanned row of cards showing real results (the middle one works: drag the photo, watch the scan turn into
   text), then the summary and the buttons. No breadcrumb. The field behind it is drawn by JustEdit's own SVG Shape
   Generator (scripts/gen-media/hub-hero-bg.js) and used as a mask, so it takes the theme's colour in light and dark.
   Cards and motion: assets/css/hub-hero.css and assets/js/le-hub-hero.js; the clip in the fan is attached by le-page-nav.js
   after first paint ([data-le-video]). Under reduced motion the fan is dealt already and no video loads.
   Stills: assets/photos/pages/hub/hero/ (scripts/gen-media/hub-hero-media.py); cut-outs made with JustEdit's own remover. */
/* ---------- Photo and PDF hubs: a working top (search, a drop zone with four quick jobs and samples), four micro demos,
   a bento of real work beside the studio's call, then a sticky bar of kinds over the listing. Markup here, styles in
   assets/css/hub-hero.css, behaviour in assets/js/le-hub-hero.js (search, kinds, the drop zone and its hand-off).
   docs/SITE.md, "Photo and PDF hub tops". ---------- */
const HH = '../assets/photos/pages/hub/hero/';
const SHOWCASE = { photo: 1, pdf: 1 };
/* A quick job: [id, label, icon, href]. The href works on its own (no script): it opens the tool; with a file chosen the
   script hands the file over first (the studios and tool pages read it on arrival). */
const HS = {
  photo: {
    noun: 'photo', label: 'photo tools', accept: 'image/*,.heic,.heif',
    placeholder: 'Search photo tools, like “blur”',
    drop: 'Drop a photo here', formats: 'JPG, PNG, WebP or HEIC',
    acts: [
      ['remove-background', 'Remove background', 'cutout', '../studio/?tool=remove-background'],
      ['enhance', 'Fix light and colour', 'spark', '../studio/?tool=adjust'],
      ['instagram', 'Resize for Instagram', 'resize', '../studio/?tool=resize'],
      ['blur', 'Blur background', 'filters', '../studio/?tool=blur-background'],
    ],
    samples: [
      /* [thumbnail, file, name, label, width, height]: the thumbnail is the very file that opens, at its own shape. */
      ['photo-couple.webp', 'photo-couple.webp', 'wedding-couple.webp', 'A couple in a garden', 480, 640],
      ['photo-before.webp', 'photo-before.webp', 'mountain-lake.webp', 'A hiker above a mountain lake', 880, 587],
      ['card-family.webp', 'card-family.webp', 'orchard-family.webp', 'A family in an orchard at sunset', 400, 500],
    ],
    cats: [['popular', 'Popular'], ['edit', 'Edit & Retouch'], ['crop', 'Crop & Resize'], ['effects', 'Effects'], ['convert', 'Convert'], ['make', 'Templates & makers']],
    /* Kinds by entry id (an entry may have several). Anything in a "Templates" or "Quick makers" group is also "make". */
    tags: {
      popular: ['background-remover', 'photo-editor', 'photo-enhancer', 'object-remover', 'collage-maker', 'social-sizes', 'template-gallery', 'text-on-photos', 'upscale-image', 'photo-to-sketch', 'passport-size-photo-maker', 'tool:image-compressor', 'tool:image-resizer', 'tool:image-cropper', 'compress-image-to-50kb'],
      edit: ['photo-editor', 'photo-enhancer', 'object-remover', 'photo-backgrounds', 'text-on-photos', 'background-remover', 'font-library', 'brand-kit', 'expert', 'colour-grading', 'portrait-retouching', 'raw-develop', 'hdr-merge', 'product-shadows', 'upscale-image', 'upscale', 'compare', 'redact-photo', 'meme', 'tool:image-filters', 'tool:watermark-image', 'tool:color-picker', 'tool:photo-privacy'],
      crop: ['social-sizes', 'export-every-size', 'thumbnail-maker', 'carousel-maker', 'passport-size-photo-maker', 'resize-signature', 'compress-image-to-10kb', 'compress-image-to-20kb', 'compress-image-to-50kb', 'compress-image-to-100kb', 'compress-image-to-200kb', 'tool:image-compressor', 'tool:image-resizer', 'tool:image-cropper', 'tool:rotate-flip-image', 'upscale'],
      effects: ['photo-to-sketch', 'photo-to-painting', 'photo-to-cartoon', 'batch-edit', 'colour-grading', 'creative-effects', 'film-looks', 'photo-backgrounds', 'product-shadows', 'frames', 'collage-maker', 'recap-collage', 'photobooth-strip', 'tool:image-filters', 'tool:svg-shape-generator'],
      convert: ['heic-to-jpg', 'png-to-jpg', 'jpg-to-png', 'webp-to-png', 'webp-to-jpg', 'png-to-webp', 'jpg-to-webp', 'avif-to-jpg', 'tool:image-converter', 'tool:image-to-base64', 'tool:favicon-generator', 'export-every-size', 'open-design-format', 'embed-design', 'template-links'],
    },
    tagGroups: { make: /templates|makers/i },
    studio: ['../studio/', 'Edit a photo in the studio'], second: ['../recipes/', 'Browse photo recipes'],
  },
  pdf: {
    noun: 'PDF', label: 'PDF tools', accept: 'application/pdf,.pdf',
    placeholder: 'Search PDF tools, like “merge”',
    drop: 'Drop a PDF here', formats: 'One PDF or several',
    acts: [
      ['merge', 'Combine PDFs', 'merge', '../merge-pdf/?from=hub'],
      ['compress', 'Compress PDF', 'compress', '../pdf-studio/?from=convert&panel=bulk&job=compress'],
      ['sign', 'Sign a PDF', 'stamp', '../pdf-studio/?from=convert&panel=sign'],
      ['edit', 'Edit PDF text', 'text', '../pdf-studio/?from=convert&panel=edittext'],
    ],
    samples: [
      ['', '../assets/samples/pdf/tenancy-agreement.pdf', 'tenancy-agreement.pdf', 'Tenancy agreement, 2 pages'],
      ['', '../assets/samples/pdf/invoice.pdf', 'invoice.pdf', 'Invoice, 1 page'],
      ['', '../assets/samples/pdf/offer-letter.pdf', 'offer-letter.pdf', 'Offer letter, 1 page'],
    ],
    cats: [['popular', 'Popular'], ['edit', 'Edit & Sign'], ['organise', 'Organise'], ['convert', 'Convert'], ['protect', 'Protect'], ['docs', 'Business documents']],
    tags: {
      popular: ['pdf-editor', 'word-to-pdf', 'pdf-to-word', 'edit-pdf-text', 'compress-to-size', 'compress-pdf-100kb', 'pdf-redaction', 'pdf-password', 'invoice-maker', 'tool:merge-pdf', 'tool:split-pdf', 'tool:jpg-to-pdf'],
      edit: ['pdf-editor', 'edit-pdf-text', 'fillable-pdf-forms', 'my-details', 'pdf-stamps', 'bates-numbering', 'legal-pdf-pack', 'tool:add-page-numbers', 'tool:watermark-pdf', 'bulk-watermarks', 'resume-builder'],
      organise: ['tool:merge-pdf', 'tool:split-pdf', 'tool:organize-pdf', 'tool:rotate-pdf', 'tool:add-page-numbers', 'pdf-bundle', 'split-by-text', 'mail-merge', 'compare-pdfs', 'pdf-workflows', 'compress-to-size', 'compress-pdf-50kb', 'compress-pdf-100kb', 'compress-pdf-200kb', 'compress-pdf-300kb', 'compress-pdf-500kb', 'compress-pdf-1mb', 'compress-pdf-2mb', 'hra-proof-pack'],
      convert: ['word-to-pdf', 'convert-pdf', 'pdf-to-word', 'pdf-to-excel', 'pdf-to-ppt', 'camera-scan', 'searchable-scans', 'pdf-tables-to-excel', 'tool:jpg-to-pdf', 'tool:pdf-to-jpg'],
      protect: ['pdf-reveal', 'pdf-safety', 'pdf-redaction', 'find-sensitive', 'safe-to-send', 'pdf-password', 'fingerprint-receipt', 'tool:verify'],
    },
    tagGroups: { docs: /invoice|business/i },
    studio: ['../pdf-studio/', 'Edit a PDF in the studio'], second: ['../convert-to-pdf/', 'Convert a file to PDF'],
  },
};
/* The kinds an entry belongs to on a hub, as a space-separated list for data-hc. */
function hsTags(e, groupTitle, id) {
  const H = HS[e.id];
  const out = Object.keys(H.tags).filter((k) => H.tags[k].includes(id));
  Object.keys(H.tagGroups).forEach((k) => { if (H.tagGroups[k].test(groupTitle) && !out.includes(k)) out.push(k); });
  return out.join(' ');
}
/* Section scenes (OpenAI gpt-image-2 renders and one Pixabay photo, made by scripts/gen-media/hub-scenes-ai.py; prompts in
   hub-scenes-ai.json): a day and a dark picture, each WebP (AVIF for the heroes) at 960 and 1536 px; CSS shows the one for
   the theme. Decorative. */
const SC = '../assets/photos/pages/hub/scenes/';
function hsScene(day, dark, cls, avif) {
  const pic = (n, k) => `<picture class="hs-scene-${k}">${avif ? `<source type="image/avif" srcset="${SC}${n}-960.avif 960w, ${SC}${n}-1536.avif 1536w" sizes="100vw">` : ''}<img src="${SC}${n}-1536.webp" srcset="${SC}${n}-960.webp 960w, ${SC}${n}-1536.webp 1536w" sizes="100vw" width="1536" height="1024" alt="" loading="lazy" decoding="async"></picture>`;
  return `<span class="hs-scene ${cls}" aria-hidden="true">${pic(day, 'day')}${pic(dark, 'dark')}</span>`;
}
const PREVIEW_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const UPLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>';

/* The search field (in the sticky bar) and the drop zone (in the hero), shared with /tools/: kind is photo, pdf or any. */
function hsSearch(id, placeholder, label, attrs) {
  return `<div class="hs-search" role="search">
              ${svg('search')}
              <label class="sr-only" for="${id}">${esc(label)}</label>
              <input id="${id}" type="search" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="search" spellcheck="false"${attrs}>
            </div>`;
}
function hsAct(a, kind) {
  return `<li><a class="hs-act" href="${a[3]}" data-hs-act="${a[0]}"${kind ? ` data-kind="${kind}"` : ''}><span class="hs-act-ic" aria-hidden="true">${svg(a[2])}</span><span>${esc(a[1])}</span></a></li>`;
}
/* Small pictures tucked into the zone's corners: what the zone takes (photos, pages), drawn from the hero's own photos. */
const ZONE_DECO = {
  photo: `<span class="hs-zd hs-zd-l hs-zd-pic"><img src="${HH}card-wedding.webp" width="400" height="500" alt="" loading="lazy" decoding="async"></span><span class="hs-zd hs-zd-r hs-zd-pic"><img src="${HH}card-lake.webp" width="400" height="500" alt="" loading="lazy" decoding="async"></span>`,
  pdf: `<span class="hs-zd hs-zd-l hs-zd-page"><b>PDF</b><i></i><i></i><i class="s"></i><i></i></span><span class="hs-zd hs-zd-r hs-zd-page hs-zd-docx"><b>DOCX</b><i></i><i class="s"></i><i></i><i></i></span>`,
  any: `<span class="hs-zd hs-zd-l hs-zd-pic"><img src="${HH}card-lake.webp" width="400" height="500" alt="" loading="lazy" decoding="async"></span><span class="hs-zd hs-zd-r hs-zd-page"><b>PDF</b><i></i><i></i><i class="s"></i><i></i></span>`,
};
function hsDrop(o) {
  const samples = o.samples && o.samples.length ? `<div class="hs-samples"><span class="hs-samples-k">No ${o.sampleNoun || 'file'} handy? Try one</span>${o.samples.map((s) => `<button type="button" class="hs-sample${s[0] ? '' : ' hs-sample-doc'}"${s[0] ? ` style="--ar:${s[4]} / ${s[5]}"` : ''} data-hs-sample="${s[1].startsWith('../') ? s[1] : HH + s[1]}" data-name="${esc(s[2])}" aria-label="Try the sample: ${esc(s[3])}">${s[0] ? `<img src="${HH}${s[0]}" width="${s[4]}" height="${s[5]}" alt="" loading="lazy" decoding="async">` : `<span class="hs-paper" aria-hidden="true"><i></i><i></i><i class="s"></i><i></i></span><span>${esc(s[3].split(',')[0])}</span>`}</button>${s[0] ? '' : `<button type="button" class="hs-preview" data-hs-preview="${s[1]}" data-name="${esc(s[2])}" data-title="${esc(s[3])}" aria-label="Preview the sample: ${esc(s[3])}">${PREVIEW_IC}<span>Preview</span></button>`}`).join('')}</div>` : '';
  const pick = o.kind === 'any' ? 'Choose a file' : o.kind === 'pdf' ? 'Choose PDFs' : 'Choose a photo';
  /* The hero's own search, left of the pet: the same index as the sticky bar's field (le-hub-hero.js keeps them in step). */
  const hq = `<div class="hs-hsearch">
              ${hsSearch('hs-hq', o.placeholder || 'Search tools', 'Search ' + (o.label || 'tools'), ' data-hs-hq')}
              <p class="hs-hfound" data-hs-hfound aria-live="polite" hidden></p>
            </div>`;
  return `<div class="hs-dropwrap">
            ${hq}
            <div class="hs-pet" data-hs-pet aria-hidden="true"></div>
            <div class="hs-drop" data-hs-drop="${o.kind}" data-accept="${esc(o.accept)}">
              <div class="hs-drop-zone" data-hs-zone>
                <span class="hs-zone-deco" aria-hidden="true">${ZONE_DECO[o.kind] || ''}</span>
                <span class="hs-drop-ic" aria-hidden="true">${UPLOAD}</span>
                <div class="hs-drop-t">
                  <p class="hs-drop-h">${esc(o.drop)}</p>
                  <p class="hs-drop-s" data-hs-state>${esc(o.formats)}. It opens on this device; nothing is uploaded.</p>
                  <button type="button" class="hs-pick" data-hs-pick>${pick}</button>
                </div>
                <span class="hs-file" data-hs-file hidden><img alt="" data-hs-thumb hidden><span class="hs-file-doc" aria-hidden="true" data-hs-doc hidden></span><span class="hs-file-t"><b data-hs-name></b><small data-hs-meta></small></span><button type="button" class="hs-clear" data-hs-clear aria-label="Choose a different file">${svg('arrow')}</button></span>
              </div>
              <p class="hs-acts-k" data-hs-acts-k>${o.kind === 'any' ? 'Drop a file to see what you can do with it' : 'Then, in one click'}</p>
              <ul class="hs-acts" role="list" data-hs-acts>
                ${o.acts.map((a) => hsAct(a, a[4])).join('\n                ')}
              </ul>
              ${samples}
              <input type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="${esc(o.accept)}"${o.multiple ? ' multiple' : ''} data-hs-input>
              <p class="sr-only" aria-live="polite" data-hs-live></p>
            </div>
          </div>`;
}

/* ----- The four micro demos: CSS loops on real photos and drawn pages; each card opens its tool ----- */
/* A function, not a table: svg() reads build.js, which must not load while this module is still loading. */
const DEMOS = () => ({
  photo: [
    ['background-remover', 'cut', 'Remove a background', 'One tap, cut out on your device.', `<img class="hs-cut-bg" src="${HH}photo-couple.webp" width="480" height="640" alt="" loading="lazy" decoding="async"><span class="hs-cut-fill"></span><img class="hs-cut-fg" src="${HH}photo-couple-cut.webp" width="480" height="640" alt="" loading="lazy" decoding="async"><span class="hs-beam"></span><span class="hs-chip hs-chip-pop">Background removed</span>`],
    ['photo-editor', 'look', 'Enhance in one tap', 'Looks and light, before and after.', `<img src="${HH}photo-before.webp" width="880" height="587" alt="" loading="lazy" decoding="async"><span class="hs-look-after"><img src="${HH}photo-look-warm.webp" width="880" height="587" alt="" loading="lazy" decoding="async"></span><span class="hs-look-handle"></span><span class="hs-chip hs-chip-l">Before</span><span class="hs-chip hs-chip-r">Golden hour</span>`],
    ['social-sizes', 'size', 'Every social size', 'Post, portrait, story, video.', `<span class="hs-size-frame"><img src="${HH}card-lake.webp" width="400" height="500" alt="" loading="lazy" decoding="async"></span><span class="hs-size-k"><span>Post · 1080 × 1080</span><span>Portrait · 1080 × 1350</span><span>Story · 1080 × 1920</span><span>Video · 1920 × 1080</span></span>`],
    ['collage-maker', 'collage', 'Collages in seconds', 'Drop photos, pick a layout.', ['card-party', 'card-wedding', 'card-family', 'card-lake'].map((f, i) => `<img class="hs-co hs-co${i + 1}" src="${HH}${f}.webp" width="400" height="500" alt="" loading="lazy" decoding="async">`).join('') + '<span class="hs-chip hs-chip-pop">4 photos, 1 layout</span>'],
  ],
  pdf: [
    ['tool:merge-pdf', 'merge', 'Merge PDFs', 'Files in, one PDF out.', `<span class="hs-mpage hs-m1"><b>PDF</b>Lease<i></i><i></i><i class="s"></i></span><span class="hs-mpage hs-m2"><b>JPG</b>ID scan<i></i><i class="s"></i><i></i></span><span class="hs-mpage hs-m3"><b>DOCX</b>Letter<i></i><i></i><i class="s"></i></span><span class="hs-chip hs-chip-pop">3 files → 1 PDF</span>`],
    ['compress-to-size', 'squeeze', 'Compress a PDF', 'Smaller files, still sharp.', `<span class="hs-sq-page"><span class="hs-sq-pic"></span><i></i><i></i><i class="s"></i><i></i></span><span class="hs-sq-num"><s>4.8 MB</s><b>412 KB</b></span><span class="hs-sq-bar"><i></i></span>`],
    ['pdf-editor', 'sign', 'Sign a PDF', 'Draw it once, place it anywhere.', `<span class="hs-sign-page"><b>Tenancy agreement</b><i></i><i></i><i class="s"></i><i></i><span class="hs-sign-k">Tenant</span><svg class="hs-sig" viewBox="0 0 220 64" aria-hidden="true"><path pathLength="1" d="M8 44c12-2 18-30 28-30 9 0-5 38 5 38 8 0 13-26 21-26 7 0 2 18 10 18 7 0 12-14 19-14 6 0 3 11 10 11 11 0 24-11 40-14 14-3 28 0 42 3"/></svg><span class="hs-sign-line"></span></span><span class="hs-stamp">${svg('check')}Signed</span>`],
    ['edit-pdf-text', 'ocr', 'Edit a scanned page', 'Scan in, real text out.', `<span class="hs-ocr-page"><b>Tenancy agreement</b><span class="hs-ocr-lines hs-ocr-scan"><span>This agreement is made on 2 March.</span><span>Monthly rent: £1,240, paid on the 1st.</span><span>Deposit held in a protected scheme.</span></span><span class="hs-ocr-lines hs-ocr-text"><span>This agreement is made on 2 March.</span><span>Monthly rent: <em>£1,240</em>, paid on the 1st.</span><span>Deposit held in a protected scheme.</span></span><span class="hs-beam hs-beam-y"></span></span><span class="hs-chip hs-chip-pop">Now editable text</span>`],
  ],
});
const pexLink = (url, name) => `<a href="${url}" rel="noopener">${name}</a>`;
function hsDemos(site, e) {
  const credit = e.id === 'photo'
    ? `<p class="hs-credit">Photos on Pexels: ${pexLink('https://www.pexels.com/photo/a-woman-sits-on-a-rock-beside-the-lake-2916820/', 'Andre Furtado')}, ${pexLink('https://www.pexels.com/photo/married-couple-standing-together-15283313/', 'Eugenia Remark')}, ${pexLink('https://www.pexels.com/photo/people-holding-wine-glasses-3171811/', 'cottonbro studio')}, ${pexLink('https://www.pexels.com/photo/back-view-of-a-woman-standing-on-brown-wooden-planks-1232594/', 'Kilian M')}, ${pexLink('https://www.pexels.com/photo/portrait-of-a-wedding-couple-18398510/', 'POI')} and ${pexLink('https://www.pexels.com/photo/happy-family-enjoying-time-outdoors-at-sunset-33769499/', 'Seljan Salimova')}.</p>`
    : '';
  return `<section class="hs-demos" aria-labelledby="hs-demos-title" data-hs-show>
          <h2 class="sr-only" id="hs-demos-title">The four jobs people do most</h2>
          <ul class="hs-demo-row" role="list">
            ${DEMOS()[e.id].map(([id, k, title, line, art], i) => {
              const it = site.byId.get(id);
              const href = it && site.visible(it) ? hrefOf(site, it, '../') : HS[e.id].studio[0];
              return `<li><a class="hs-demo hs-demo-${k}" href="${href}" style="--i:${i}"><span class="hs-demo-art" aria-hidden="true">${art}</span><span class="hs-demo-t"><b>${esc(title)}</b><small>${esc(line)}</small></span>${svg('arrow', ' class="hs-go"')}</a></li>`;
            }).join('\n            ')}
          </ul>
          ${credit}
        </section>`;
}

/* ----- The studio section: heading and lead, one big media card with the studio at work, three features beside it ----- */
const HS_STUDIO = {
  photo: {
    k: 'Design Studio', n: 'Design Studio', h: 'Everything else is <em>in the studio.</em>', clip: 'clip-edit', label: 'Screen recording: a photo is brightened and warmed in the Design Studio.',
    feats: [['text-on-photos', 'text', 'Text and fonts'], ['template-gallery', 'grid', 'Templates for every size'], ['expert', 'spark', 'Expert mode']],
  },
  pdf: {
    k: 'PDF Studio', n: 'PDF Studio', h: 'The whole document, <em>in one place.</em>', clip: 'clip-alt-pdf', label: 'Screen recording: a letter is signed and saved in the PDF Studio.',
    feats: [['pdf-editor', 'text', 'Edit, sign and fill'], ['pdf-redaction', 'shield', 'Redact for good'], ['word-to-pdf', 'convert', 'Office files to PDF']],
  },
};
function hsStudio(site, e, count) {
  const H = HS[e.id], S = HS_STUDIO[e.id];
  const feats = S.feats.map(([id, icon, title]) => {
    const it = site.byId.get(id);
    if (!it || !site.visible(it)) return '';
    return `<li class="hs-feat"><span class="hs-feat-ic" aria-hidden="true">${svg(icon)}</span><span class="hs-feat-t"><b>${esc(title)}</b><span>${esc(it.tagline)}</span><a href="${hrefOf(site, it, '../')}">Learn more<span class="sr-only"> about ${esc(it.title)}</span> <span aria-hidden="true">→</span></a></span></li>`;
  }).filter(Boolean).join('\n              ');
  return `<section class="hs-studio hs-studio-${e.id}" aria-labelledby="hs-studio-title" data-hs-show>
          <div class="hs-studio-head">
            <div>
              <p class="k-label hs-studio-k">${S.k}</p>
              <h2 class="hs-studio-h" id="hs-studio-title">${S.h}</h2>
              <p class="hs-studio-p">${esc(e.summary)}</p>
            </div>
            <div class="hs-studio-cta">${launchEl(e, 'btn btn-primary btn-lg', '../', esc(e.launchLabel) + svg('arrow'))}<a class="btn btn-lg" href="${H.second[0]}">${H.second[1]}</a></div>
          </div>
          <div class="hs-studio-body">
            ${hsScene('clouds-day', 'clouds-dusk', 'hs-scene-studio')}
            <figure class="hs-media">
              <span class="hs-media-win"><span class="hs-media-bar" aria-hidden="true"><i></i><i></i><i></i></span><video muted loop playsinline preload="none" poster="../assets/photos/pages/clips/${S.clip}.webp" data-le-video="../assets/media/pages/${S.clip}" aria-label="${esc(S.label)}"></video></span>
              <figcaption>The ${esc(S.n)} at work, recorded in this browser. ${count} ${esc(H.label)} on this page, all free.</figcaption>
            </figure>
            <ul class="hs-feats" role="list">
              ${feats}
            </ul>
          </div>
          <span class="hs-quilt" aria-hidden="true"></span>
        </section>`;
}

/* ----- The sticky bar over the listing: a wide search field and the kinds (the same piece on /tools/) ----- */
function hsBar(search, pills, label) {
  return `<span class="hs-bar-pin" data-hs-pin aria-hidden="true"></span>
          <div class="hs-pillbar" data-hs-pillbar>
            <div class="hs-bar">
            ${search}
              <div class="hs-pills" role="group" aria-label="${esc(label)}">
              ${pills}
              </div>
            </div>
          </div>`;
}
function hsPills(e, counts, total) {
  const H = HS[e.id];
  const pill = (id, name, n, on) => `<button type="button" class="hs-pill" data-hs-cat="${id}" aria-pressed="${on ? 'true' : 'false'}">${esc(name)}<span class="hs-pill-n">${n}</span></button>`;
  return hsBar(hsSearch('hs-q', H.placeholder, 'Search ' + H.label, ' data-hs-q'),
    [pill('all', 'All', total, true)].concat(H.cats.filter(([id]) => counts[id]).map(([id, name]) => pill(id, name, counts[id], false))).join('\n              '),
    'Show ' + H.label + ' by kind') + `
          <p class="hs-found" data-hs-found hidden aria-live="polite"></p>`;
}

/* ----- The hero itself: the headline, then the drop zone with the pet rising from behind it ----- */
function showcaseHero(site, e, count) {
  const H = HS[e.id];
  return `<section class="le-fullhero hs hs-${e.id}" aria-labelledby="pg-title" data-hs="${e.id}">
        <div class="le-fullhero-media hs-bg" aria-hidden="true"><span class="hs-grid"></span><span class="hs-glow"></span>${e.id === 'photo' ? hsScene('meadow-day', 'meadow-dusk', 'hs-scene-hero hs-scene-meadow', true) : hsScene('riso-day', 'riso-night', 'hs-scene-hero hs-scene-riso', true)}<span class="hs-cut hs-cut-hill"></span></div>
        <div class="le-fullhero-inner hs-inner">
          <p class="k-label le-fullhero-eyebrow hs-eyebrow"><i aria-hidden="true"></i>${esc(e.eyebrow || e.title)}<span>${count} tools</span></p>
          <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
          ${hsDrop({ kind: e.id, accept: H.accept, drop: H.drop, formats: H.formats, acts: H.acts, samples: H.samples, sampleNoun: H.noun, multiple: e.id === 'pdf', placeholder: H.placeholder, label: H.label })}
          <ul class="le-fullhero-meta hs-meta">${['Free', 'No account', 'Works offline. Your bills, IDs, and photos never leave your device.'].map((t) => `<li>${svg('check')}${t}</li>`).join('')}<li class="hs-meta-more"><a href="${H.studio[0]}">${esc(H.studio[1])}${svg('arrow')}</a></li></ul>
        </div>
      </section>`;
}

/* The feature hero: the theme's own field (a kit picture where the theme has one), the copy, and the product in a device
   frame (a still from the media hub, or the HTML composition of the real UI), with the family's cut-out leaning on its edge. */
function featureHero(site, e, cta, trust) {
  const cut = cutFor(e);
  const still = stillFor(e);
  const cutImg = cut ? `<img class="pg-cut pg-deco" src="../${cut.src}" width="${cut.w}" height="${cut.h}" alt="" loading="lazy" decoding="async">` : '';
  const inner = still
    ? `<img class="pg-still" src="../${still.src}" width="${still.w}" height="${still.h}" alt="${esc(still.alt)}" decoding="async" fetchpriority="high">`
    : `<div class="pg-frame-art" aria-hidden="true">${art(e.art)}</div>`;
  if (e.tool) {
    return `<section class="pg-hero k-hero k-hue--photo k-texture pg-hero-feat pg-hero-tool" aria-labelledby="pg-title">
          <div class="pg-hero-grid">
            <div class="pg-hero-copy">
              <p class="k-label pg-eyebrow">${esc(e.title)}${e.status === 'beta' ? ' · Beta' : ''}</p>
              <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
              <p class="pg-answer">${esc(e.toolLead || answer(e))}</p>
              ${cta}
              ${trust}
            </div>
          </div>
        </section>`;
  }
  return `<section class="pg-hero k-hero k-hue--photo k-texture pg-hero-feat" aria-labelledby="pg-title">
          <div class="pg-hero-grid">
            <div class="pg-hero-copy">
              <p class="k-label pg-eyebrow">${esc(e.title)}${e.status === 'beta' ? ' · Beta' : ''}</p>
              <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
              <p class="pg-answer">${esc(answer(e))}</p>
              ${cta}
              ${trust}
            </div>
            <figure class="pg-stage k-frame${still ? '' : ' k-frame--device'} k-frame--tilt">
              ${inner}
              <span class="pg-chip" aria-hidden="true"><i></i>Saved on this device</span>
              ${cutImg}
            </figure>
          </div>
        </section>`;
}

/* ---------- Art: small, honest compositions of the real UI, in HTML and CSS ---------- */
const IMG = (f, w, h, alt) => `<img src="../assets/img/home/${f}" width="${w}" height="${h}" alt="${alt || ''}" decoding="async">`;
const ART = {
  collage: () => `<div class="hp-collage">${IMG('garden-05.webp', 560, 374)}${IMG('still-01.webp', 560, 374)}${IMG('travel-08.webp', 560, 374)}</div><span class="hp-collage-cap">weekend, slowly</span>`,
  doc: () => `<div class="hp-doc hp-doc-2"></div><div class="hp-doc"><b>Rental agreement</b><i></i><i class="m"></i><i></i><i class="s"></i><i class="gap"></i><i></i><i class="m"></i><div class="hp-sign"><svg viewBox="0 0 160 48" preserveAspectRatio="none"><path d="M4 34c10-2 14-24 22-24 7 0-4 30 4 30 6 0 10-20 16-20 5 0 1 14 7 14 5 0 9-10 14-10 4 0 2 8 7 8 8 0 18-8 30-10 10-2 20 0 30 2" fill="none" stroke="#223E90" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><small>Signed here</small></div></div><span class="hp-doc-chip"><i></i>Saved on this device</span>`,
  office: () => `<div class="hp-doc hp-doc-2"></div><div class="hp-doc pg-doc-conf"><b>Offer letter</b><i></i><i class="m"></i><i></i><i class="s"></i><i class="gap"></i><i></i><i class="m"></i><i></i><i class="s"></i><span class="pg-wm">CONFIDENTIAL</span></div><span class="hp-doc-chip pg-chip-lock">${svg('lock')}Not uploaded</span>`,
  invoice: () => `<div class="hp-doc hp-doc-2"></div><div class="hp-doc"><b>Tax invoice</b><i class="s"></i><i class="m"></i><i class="gap"></i><i></i><i></i><i class="m"></i><i class="gap"></i><i class="s"></i><i class="m"></i><div class="hp-sign"><svg viewBox="0 0 160 48" preserveAspectRatio="none"><path d="M6 32c9-2 13-20 20-20 6 0-3 26 5 26 6 0 9-16 15-16 5 0 2 12 8 12 6 0 10-9 17-10 9-1 19 2 30 4" fill="none" stroke="#223E90" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><small>Authorised signatory</small></div></div><span class="hp-doc-chip"><i></i>Totals worked out on this device</span>`,
  class: () => `<div class="hp-doc hp-doc-2"></div><div class="hp-doc"><b>Trip permission slip</b><i></i><i class="m"></i><i class="s"></i><span class="pg-tick"><em></em>I give permission</span><span class="pg-tick"><em class="on">${svg('check')}</em>Packed lunch needed</span><div class="hp-sign"><svg viewBox="0 0 160 48" preserveAspectRatio="none"><path d="M6 30c8-1 12-18 18-18 5 0-2 24 5 24 5 0 8-14 13-14 4 0 2 10 7 10 6 0 10-8 18-9 9-1 18 2 28 3" fill="none" stroke="#223E90" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><small>Parent or carer</small></div></div><span class="hp-doc-chip"><i></i>Stays on this device</span>`,
  privacy: () => `<div class="pg-meta">${IMG('travel-08.webp', 560, 374)}<div class="pg-meta-card"><p class="pg-meta-h">Hidden data in this photo</p><ul><li>${svg('calendar')}<span>Date and time taken</span><em>Found</em></li><li>${svg('camera')}<span>Phone or camera model</span><em>Found</em></li><li>${svg('pin')}<span>GPS location</span><em>Found</em></li></ul><span class="pg-meta-act">Drop camera data</span></div></div>`,
  sizes: () => `<div class="pg-sizes"><figure class="s1">${IMG('people-08.webp', 960, 640)}<figcaption>Post · 1080 × 1080</figcaption></figure><figure class="s2">${IMG('garden-05.webp', 560, 374)}<figcaption>Portrait · 1080 × 1350</figcaption></figure><figure class="s3">${IMG('travel-08.webp', 560, 374)}<figcaption>Story · 1080 × 1920</figcaption></figure></div>`,
  background: () => `<div class="pg-bg">${IMG('garden-05.webp', 560, 374)}<div class="pg-bg-card"><span>Sunday</span><em>market</em><small>9 am · the old square</small></div><div class="pg-bg-ctl"><span><b>Blur</b><i style="--v:40%"></i></span><span><b>Dim</b><i style="--v:28%"></i></span></div></div>`,
  recipe: () => `<div class="pg-recipe"><div class="pg-recipe-card"><p class="hp-pn-eyebrow">Recipe</p><p class="hp-pn-title">Cinematic Portrait</p><ul><li><i></i>Exposure<b>+0.16</b></li><li><i></i>Warmth<b>+14</b></li><li><i></i>Contrast<b>+16</b></li><li><i></i>Vignette<b>32%</b></li></ul></div><div class="pg-recipe-thumbs">${IMG('people-08.webp', 960, 640)}${IMG('still-01.webp', 560, 374)}${IMG('garden-05.webp', 560, 374)}</div></div>`,
  edit: () => `<div class="pg-edit"><div class="pg-edit-photo">${IMG('still-01.webp', 560, 374)}<span class="pg-crop"><i></i><i></i><i></i><i></i></span></div><div class="pg-edit-ctl"><span><b>Brightness</b><i style="--v:58%"></i></span><span><b>Warmth</b><i style="--v:66%"></i></span><span><b>Contrast</b><i style="--v:54%"></i></span></div></div>`,
  text: () => `<div class="pg-text">${IMG('people-08.webp', 960, 640)}<div class="pg-text-sel"><span>Long light,</span><em>good friends.</em></div></div><div class="pg-text-fonts"><span class="on">Instrument Serif</span><span>Plus Jakarta Sans</span></div>`,
  brand: () => `<div class="pg-brand"><div class="pg-brand-card"><p class="pg-meta-h">Brand kit</p><div class="pg-swatches"><i style="background:#141414"></i><i style="background:#3F67D9"></i><i style="background:#FAFAFA"></i><i style="background:#81A6FE"></i><i style="background:#EF8C57"></i></div><div class="pg-brand-type"><span class="serif">Aa</span><span>Aa</span></div><div class="pg-brand-logo"><span class="le-mark"><svg aria-hidden="true" focusable="false" viewBox="0 0 512 512"><defs><clipPath id="lepb-tile"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z"/></clipPath><radialGradient id="lepb-gb" cx=".96" cy=".98" r=".66"><stop offset="0" stop-color="#B0114F" stop-opacity=".55"/><stop offset="1" stop-color="#B0114F" stop-opacity="0"/></radialGradient><linearGradient id="lepb-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="lepb-cream" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#FFF9F0"/><stop offset="1" stop-color="#F1E3CF"/></linearGradient><radialGradient id="lepb-warm" cx=".96" cy=".98" r=".7"><stop offset="0" stop-color="#EF7A45" stop-opacity=".16"/><stop offset="1" stop-color="#EF7A45" stop-opacity="0"/></radialGradient><linearGradient id="lepb-drop" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#B0114F"/><stop offset=".45" stop-color="#EF8C57"/><stop offset="1" stop-color="#FEB38C"/></linearGradient></defs><g clip-path="url(#lepb-tile)"><g class="je-ink"><rect width="512" height="512" fill="#14162B"/><rect width="512" height="512" fill="url(#lepb-gb)"/><rect width="512" height="512" fill="url(#lepb-sheen)"/><rect x="40" y="40" width="432" height="432" rx="118" fill="none" stroke-width="7" stroke="rgba(255,255,255,.34)"/></g><g class="je-cream" display="none"><rect width="512" height="512" fill="url(#lepb-cream)"/><rect width="512" height="512" fill="url(#lepb-warm)"/><rect x="40" y="40" width="432" height="432" rx="118" fill="none" stroke-width="7" stroke="rgba(20,22,43,.28)"/></g></g><g class="je-glyph"><path class="je-j" d="M175.6 429.5 177.3 422.6Q191.1 422.6 202.9 412.8Q214.6 402.9 220.5 379.1L266.4 214.7Q268.5 206.7 267.8 203.5Q267.1 200.2 263 200.2Q257.8 200.2 253.3 205.2Q248.8 210.2 244.3 221.9L236.4 243H229.8L239.5 216.1Q246.7 196 261.4 188.3Q276.1 180.5 291.6 180.5Q309.2 180.5 317 187.9Q324.8 195.3 325.5 206.6Q326.2 217.8 323.1 228.8L293.4 336.9Q288.5 357.3 282.6 371.1Q276.8 384.9 269 394.6Q261.2 404.3 250.2 412.2Q239.5 419.8 221.9 424.7Q204.3 429.5 175.6 429.5Z" fill="#fff"/><path d="M279.5 131.1Q279.5 112.5 291.6 103.5Q303.7 94.5 321.7 94.5Q336.9 94.5 344.6 100.4Q352.4 106.2 352.4 118Q352.4 134.2 340.2 144.1Q327.9 153.9 309.9 153.9Q295.1 153.9 287.3 148Q279.5 142.2 279.5 131.1Z" fill="url(#lepb-drop)"/></g></svg></span><b>Logo</b></div></div></div>`,
  convert: () => `<div class="pg-convert"><div class="pg-files"><span><b>DOCX</b>Worksheet</span><span><b>XLSX</b>Budget</span><span><b>PPTX</b>Slides</span></div><span class="pg-convert-arrow">${svg('arrow')}</span><div class="pg-pdfpage"><b>PDF</b><i></i><i class="m"></i><i></i><i class="s"></i></div></div>`,
  /* the other way: a PDF page into editable office files (PDF to Word, Excel, PowerPoint) */
  fromPdf: () => `<div class="pg-convert"><div class="pg-pdfpage"><b>PDF</b><i></i><i class="m"></i><i></i><i class="s"></i></div><span class="pg-convert-arrow">${svg('arrow')}</span><div class="pg-files"><span><b>DOCX</b>Report</span><span><b>XLSX</b>Tables</span><span><b>PPTX</b>Slides</span></div></div>`,
  install: () => `<div class="pg-phone"><div class="pg-phone-screen"><span></span><span></span><span class="pg-app"><span class="le-mark"><svg aria-hidden="true" focusable="false" viewBox="0 0 512 512"><defs><clipPath id="lepa-tile"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z"/></clipPath><radialGradient id="lepa-gb" cx=".96" cy=".98" r=".66"><stop offset="0" stop-color="#B0114F" stop-opacity=".55"/><stop offset="1" stop-color="#B0114F" stop-opacity="0"/></radialGradient><linearGradient id="lepa-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="lepa-cream" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#FFF9F0"/><stop offset="1" stop-color="#F1E3CF"/></linearGradient><radialGradient id="lepa-warm" cx=".96" cy=".98" r=".7"><stop offset="0" stop-color="#EF7A45" stop-opacity=".16"/><stop offset="1" stop-color="#EF7A45" stop-opacity="0"/></radialGradient><linearGradient id="lepa-drop" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#B0114F"/><stop offset=".45" stop-color="#EF8C57"/><stop offset="1" stop-color="#FEB38C"/></linearGradient></defs><g clip-path="url(#lepa-tile)"><g class="je-ink"><rect width="512" height="512" fill="#14162B"/><rect width="512" height="512" fill="url(#lepa-gb)"/><rect width="512" height="512" fill="url(#lepa-sheen)"/><rect x="40" y="40" width="432" height="432" rx="118" fill="none" stroke-width="7" stroke="rgba(255,255,255,.34)"/></g><g class="je-cream" display="none"><rect width="512" height="512" fill="url(#lepa-cream)"/><rect width="512" height="512" fill="url(#lepa-warm)"/><rect x="40" y="40" width="432" height="432" rx="118" fill="none" stroke-width="7" stroke="rgba(20,22,43,.28)"/></g></g><g class="je-glyph"><path class="je-j" d="M175.6 429.5 177.3 422.6Q191.1 422.6 202.9 412.8Q214.6 402.9 220.5 379.1L266.4 214.7Q268.5 206.7 267.8 203.5Q267.1 200.2 263 200.2Q257.8 200.2 253.3 205.2Q248.8 210.2 244.3 221.9L236.4 243H229.8L239.5 216.1Q246.7 196 261.4 188.3Q276.1 180.5 291.6 180.5Q309.2 180.5 317 187.9Q324.8 195.3 325.5 206.6Q326.2 217.8 323.1 228.8L293.4 336.9Q288.5 357.3 282.6 371.1Q276.8 384.9 269 394.6Q261.2 404.3 250.2 412.2Q239.5 419.8 221.9 424.7Q204.3 429.5 175.6 429.5Z" fill="#fff"/><path d="M279.5 131.1Q279.5 112.5 291.6 103.5Q303.7 94.5 321.7 94.5Q336.9 94.5 344.6 100.4Q352.4 106.2 352.4 118Q352.4 134.2 340.2 144.1Q327.9 153.9 309.9 153.9Q295.1 153.9 287.3 148Q279.5 142.2 279.5 131.1Z" fill="url(#lepa-drop)"/></g></svg></span><small>JustEdit</small></span><span></span><span></span><span></span><span></span><span></span></div></div><span class="hp-doc-chip pg-chip-off"><i></i>Works offline</span>`,
  storage: () => `<div class="pg-store"><p class="pg-meta-h">Stored on this device</p><ul><li>${svg('collage')}<span>Saved designs</span><em>Clear</em></li><li>${svg('phone')}<span>App for offline use</span><em>Clear</em></li><li>${svg('text')}<span>Downloaded fonts</span><em>Clear</em></li><li>${svg('grid')}<span>Icons and graphics</span><em>Clear</em></li></ul></div>`,
  shop: () => `<div class="pg-shop">${IMG('still-01.webp', 560, 374)}<span class="pg-tag"><b>Morning set</b>Handmade ceramics</span><div class="pg-swatches pg-shop-sw"><i style="background:#2B2420"></i><i style="background:#C9A27A"></i><i style="background:#F4EFE8"></i><i style="background:#D07A45"></i></div></div>`,
  code: () => `<div class="pg-code"><pre><code>{ "page": { "w": 1080, "h": 1350 },
  "layers": [ { "type": "text",
    "name": "Title", "text": "Hello" } ] }</code></pre></div>`,
};
function art(name) {
  if (!name || !ART[name]) return '';
  return `<div class="pg-art pg-art-${name}">${ART[name]()}</div>`;
}

/* ---------- Hub pages ---------- */
function hubPage(site, e) {
  if (e.directory) return toolsPage(site, e);
  const trail = [['Home', '../', SITE], [e.title, './', SITE + e.url]];
  const listed = [...new Map((e.directory ? directoryItems(site, e) : [].concat(...e.sections.map((s) => site.items(s.items)))).map((it) => [it.id, it])).values()];
  const seen = new Set();
  const groups = e.directory ? directoryHTML(site, e) : e.sections.map((s, i) => hubGroup(site, e, s, i, seen)).join('\n        ');
  const graph = [
    { '@type': 'CollectionPage', '@id': SITE + e.url, name: e.title, url: SITE + e.url, description: e.description, inLanguage: 'en', dateModified: e.updated,
      isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: SITE },
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#pg-title', '.pg-answer'] },
      mainEntity: { '@type': 'ItemList', numberOfItems: listed.length, itemListElement: listed.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.title, url: SITE + (site.hasPage(it) ? it.url : it.launch) })) } },
    crumbsLD(trail),
    faqLD(e),
  ];
  const others = site.items(e.related).filter((r) => site.hasPage(r));
  const clip = clipFor(e);
  const cta = e.launch ? `<div class="k-actions hp-cta">${launchEl(e, 'btn btn-gold btn-lg', '../', esc(e.launchLabel) + svg('arrow'))}</div>` : '';
  const count = listed.length;
  const show = SHOWCASE[e.id];
  let top = head(site, e, graph);
  let end = tail(site, e, show ? null : clip);
  if (show) {
    top = top.replace('<link rel="stylesheet" href="../assets/css/pages.css">', '<link rel="stylesheet" href="../assets/css/pages.css">\n<link rel="stylesheet" href="../assets/css/le-page-nav.css">\n<link rel="stylesheet" href="../assets/css/hub-hero.css">')
      .replace('<body class="le-built pg-body pg-kit">', '<body class="le-built pg-body pg-kit hs-page">')
      .replace(/      <div class="pg">\n$/, `      ${showcaseHero(site, e, count)}\n      <div class="pg">\n`);
    end = end.replace('<script src="../assets/js/le-footer.js" defer></script>', '<script src="../assets/js/le-footer.js" defer></script>\n<script src="../assets/js/le-page-nav.js" defer></script>\n<script src="../assets/js/le-hub-hero.js" defer></script>');
    /* The showcase listing: demos and bento first, then the sticky kinds bar over the groups; the steps follow the list. */
    const cats = {};
    (groups.match(/data-hc="[^"]*"/g) || []).forEach((m) => m.slice(9, -1).split(' ').filter(Boolean).forEach((k) => { cats[k] = (cats[k] || 0) + 1; }));
    const shown = (groups.match(/data-hc="/g) || []).length;
    return top + `        ${hsDemos(site, e)}
        ${hsStudio(site, e, count)}
        <section class="pg-sec pg-cat hs-cat" aria-labelledby="pg-cat-title" data-hs-list>
          ${hsPills(e, cats, shown)}
          <div class="hs-cat-head">
            ${sectionHead('pg-cat-title', count + ' tools and features', 'What can I do here?', 'Grouped by job. Each one opens in your browser and keeps your files on this device.')}
          </div>
          ${groups}
          <p class="hs-empty" data-hs-empty hidden>No ${esc(HS[e.id].label)} match “<span data-hs-query></span>”. Try a shorter word, or <a href="${HS[e.id].studio[0]}">open the studio</a>: it covers most jobs.</p>
        </section>
        ${flowHTML(hubSteps(e))}
        ${privacyHTML(site, e, privacyTitle(e))}
        ${faqHTML(e)}
        ${others.length ? `<section class="pg-sec pg-more" aria-labelledby="pg-more-title">
          ${sectionHead('pg-more-title', 'More ways in', 'Where else can I start?', '')}
          <ul class="k-related pg-bal pg-related" data-n="${others.length}">
            ${others.map((o, i) => relatedCard(o, '../', i)).join('\n            ')}
          </ul>
        </section>` : ''}
        ${closeHTML(e, null, e.tagline + '. Free, no account. Works offline. Your bills, IDs, and photos never leave your device.')}` + end;
  }
  return top + `        ${crumbs(trail) + '\n        ' + hubHero(site, e, cta)}
        ${flowHTML(hubSteps(e))}${agentSetupHTML(e)}
        <section class="pg-sec pg-cat${e.directory ? ' pg-cat-dir' : ''}" aria-labelledby="pg-cat-title" data-gg="${HUB_GG[e.id] || 'studios'}">
          ${sectionHead('pg-cat-title', count + ' tools and features', e.directory ? 'Which tool do I need?' : 'What can I do here?', e.directory ? 'Search or filter by kind. Each tool does one job on its own page, offline, on this device.' : 'Grouped by job. Each one opens in your browser and keeps your files on this device.')}
          ${groups}
        </section>
        ${clipHTML(e, clip)}
        ${privacyHTML(site, e, privacyTitle(e))}
        ${faqHTML(e)}
        ${others.length ? `<section class="pg-sec pg-more" aria-labelledby="pg-more-title">
          ${sectionHead('pg-more-title', 'More ways in', 'Where else can I start?', '')}
          <ul class="k-related pg-bal pg-related" data-n="${others.length}">
            ${others.map((o, i) => relatedCard(o, '../', i)).join('\n            ')}
          </ul>
        </section>` : ''}
        ${closeHTML(e, null, e.tagline + '. Free, no account. Works offline. Your bills, IDs, and photos never leave your device.')}` + end;
}

function privacyTitle(e) {
  return { teachers: 'Student details stay on this device', office: 'Confidential files never leave this device', business: 'Your customers’ files stay with you', social: 'Drafts stay private until you post', 'privacy-tools': 'Checked here, kept here', expert: 'Edited on this device, not on a server', photographers: 'Client photos stay on this device', sellers: 'Your products and customers stay with you', 'ai-agents': 'Nothing is sent from the page' }[e.id] || '';
}

/* A link card for the "related" rows (kit .k-related): icon, name, a line, an arrow. */
function relatedCard(h, rel, i, href) {
  return `<li><a class="k-card" href="${href || rel + h.url}"><span class="${icn(i)}" aria-hidden="true">${svg(h.icon)}</span><h3>${esc(h.title)}</h3><p>${esc(h.tagline)}</p><svg class="k-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`;
}

function hubCard(h, rel) {
  return `<li><a class="pg-hub" href="${rel}${h.url}"><span class="hp-tool-ic">${svg(h.icon)}</span><span><b>${esc(h.title)}</b><small>${esc(h.tagline)}</small></span><span class="pg-row-arrow">${svg('arrow')}</span></a></li>`;
}

/* ---------- The All tools page (/tools/, "directory": true) ----------
   A full-width hero on the home page's warm field and artboard grid with the drop card for any file (the jobs offered
   follow the file's kind: photo, PDF, Office or text; assets/js/le-hub-hero.js). Then a featured row of four (TL_PICKS:
   drawn before/after cards), the sticky bar (search and kinds, the same piece as the photo and PDF hubs), and every tool
   in one full-width column, grouped by kind of job (families, each with its own accent) and by what the tool does
   (sections). Each card shows the tool's own drawing from one SVG sprite (assets/img/tool-scenes.svg,
   scripts/gen-media/tool-scenes.js). Search and the kinds are app.js's [data-tool-dir] filter (on <main>);
   assets/js/le-tools-dir.js keeps the family headings in step with it. Styles: tools-page.css and hub-hero.css. */
function directoryItems(site, e) {
  const studio = [].concat(...e.sections.map((s) => site.items(s.items)));
  return studio.concat(site.tools.map((t) => site.byId.get('tool:' + t.slug)));
}
/* Families are the filter chips (their ids are the chips' data-dir-cat values; "pdf" must stay exactly the TOOLS pdf
   category, tests/pages.test.js counts it). Sections are what the contents list numbers. An item listed here that is not
   live is skipped; a live directory item not listed here lands in a "More" section of its family, so a tool added to
   TOOLS or to the tools entry in site.json still shows up (and asks for its own drawing: see the scene check below).
   accent: the colour of the family (Cobalt photo, Coral PDF, Amber utilities); a section marked convert is Emerald. */
const TL_FAMILIES = [
  { id: 'image', title: 'Images', icon: 'image', sections: [
    { id: 'resize', title: 'Resize and shrink', icon: 'resize', line: 'Make a photo lighter, smaller or a new shape.', items: ['tool:image-compressor', 'tool:image-resizer', 'tool:image-cropper', 'tool:rotate-flip-image', 'upscale'] },
    { id: 'forms', title: 'Exact sizes for forms', icon: 'compress', line: 'Meet the file size or photo size an online form asks for.', items: ['compress-image-to-10kb', 'compress-image-to-20kb', 'compress-image-to-50kb', 'compress-image-to-100kb', 'compress-image-to-200kb', 'resize-signature', 'passport-size-photo-maker'] },
    { id: 'formats', title: 'Change the format', icon: 'convert', convert: true, line: 'Turn one kind of picture file into another.', items: ['tool:image-converter', 'heic-to-jpg', 'png-to-jpg', 'jpg-to-png', 'webp-to-png', 'webp-to-jpg', 'png-to-webp', 'jpg-to-webp', 'avif-to-jpg', 'tool:image-to-base64', 'tool:favicon-generator'] },
    { id: 'edit', title: 'Edit and decorate', icon: 'sliders', line: 'Enhance, clean up, caption, frame and compare.', items: ['photo-enhancer', 'object-remover', 'tool:image-filters', 'tool:watermark-image', 'meme', 'frames', 'compare', 'tool:color-picker', 'tool:mockup-generator'] },
    { id: 'make-shapes', title: 'Make shapes', icon: 'shapes', line: 'Vector shapes and patterns drawn from mathematics, physics and nature.', items: ['tool:svg-shape-generator'] },
    { id: 'photo-safety', title: 'Photo privacy', icon: 'shield', line: 'See and remove what a photo gives away before you share it.', items: ['tool:photo-privacy', 'metadata', 'redact-photo'] },
  ] },
  { id: 'pdf', title: 'PDFs', icon: 'pdf', sections: [
    { id: 'pdf-pages', title: 'Combine and arrange', icon: 'merge', line: 'Join, split, reorder and turn pages.', items: ['tool:merge-pdf', 'tool:split-pdf', 'tool:organize-pdf', 'tool:rotate-pdf'] },
    { id: 'pdf-convert', title: 'Pictures in and out', icon: 'img2pdf', convert: true, line: 'Photos into a PDF, or PDF pages into pictures.', items: ['tool:jpg-to-pdf', 'tool:pdf-to-jpg'] },
    { id: 'pdf-marks', title: 'Number, mark and check', icon: 'stamp', line: 'Page numbers, a watermark, and a check that a file is unchanged.', items: ['tool:add-page-numbers', 'tool:watermark-pdf', 'tool:verify'] },
  ] },
  { id: 'text', title: 'Text', icon: 'text', sections: [
    { id: 'writing', title: 'Count, change and compare', icon: 'diff', line: 'For drafts, essays, captions and code comments.', items: ['tool:word-counter', 'tool:case-converter', 'tool:text-diff', 'tool:lorem-ipsum-generator'] },
  ] },
  { id: 'dev', title: 'Everyday utilities', icon: 'code', sections: [
    { id: 'codes', title: 'Codes, passwords and IDs', icon: 'qr', line: 'Make something new: a QR code, a strong password, unique IDs.', items: ['tool:qr-code-generator', 'tool:password-generator', 'tool:uuid-generator'] },
    { id: 'encode', title: 'Encode and inspect', icon: 'braces', line: 'Tidy JSON, encode Base64 and fingerprint files.', items: ['tool:json-formatter', 'tool:base64-encoder', 'tool:hash-generator'] },
    { id: 'measure', title: 'Convert and check', icon: 'ruler', line: 'Units, colour codes, and what this device can do.', items: ['tool:unit-converter', 'tool:color-converter', 'tool:device-check'] },
  ] },
];
const TL_SPRITE = 'assets/img/tool-scenes.svg';
const sceneId = (it) => it.id.replace(/^tool:/, '');

function toolsLayout(site, e) {
  const all = [...new Map(directoryItems(site, e).map((it) => [it.id, it])).values()];
  const placed = new Set();
  const fams = TL_FAMILIES.map((f) => ({ ...f, sections: f.sections.map((s) => ({ ...s, items: s.items.map((id) => site.byId.get(id)).filter((it) => it && site.visible(it) && all.includes(it) && !placed.has(it.id) && placed.add(it.id)) })) }));
  const famOf = (it) => (it.cat && fams.some((f) => f.id === it.cat) ? it.cat : 'image');
  all.filter((it) => !placed.has(it.id)).forEach((it) => {
    const f = fams.find((x) => x.id === famOf(it));
    let more = f.sections.find((s) => s.more);
    if (!more) { more = { id: f.id + '-more', title: 'More ' + f.title.toLowerCase(), icon: f.icon, line: '', items: [], more: true }; f.sections.push(more); }
    more.items.push(it);
  });
  fams.forEach((f) => { f.sections = f.sections.filter((s) => s.items.length); f.count = f.sections.reduce((n, s) => n + s.items.length, 0); });
  return fams.filter((f) => f.count);
}

function toolCard(site, it, scenes) {
  const k = (it.title + ' ' + it.tagline + ' ' + (it.keywords || []).join(' ')).toLowerCase();
  const id = scenes[sceneId(it)] ? sceneId(it) : 'default';
  return `<li class="tl-item"><a class="k-card tl-card hp-tool" href="../${site.hasPage(it) ? it.url : it.launch}" data-k="${esc(k)}">` +
    `<span class="tl-pic" aria-hidden="true"><svg viewBox="0 0 160 100" focusable="false"><use href="../${TL_SPRITE}#s-${id}"/></svg></span>` +
    `<span class="tl-t"><b>${esc(it.title)}${badge(it)}</b><small>${esc(it.tagline)}</small></span>` +
    `<svg class="tl-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`;
}

function directoryHTML(site, e, fams, scenes) {
  let n = 0;
  const sec = (f, s) => {
    const num = String(++n).padStart(2, '0');
    return `<section class="tl-sec hp-dir-group" data-dir-group="${f.id}"${s.convert ? ' data-tl-accent="convert"' : ''} id="${s.id}" aria-labelledby="tl-h-${s.id}">
              <div class="tl-sec-head">
                <span class="tl-num" aria-hidden="true">${num}</span>
                <span class="tl-sec-ic" aria-hidden="true">${svg(s.icon)}</span>
                <h3 class="hp-dir-label tl-h" id="tl-h-${s.id}">${esc(s.title)} <span class="tl-count">${s.items.length}</span></h3>
                ${s.line ? `<p class="tl-line">${esc(s.line)}</p>` : ''}
              </div>
              <ul class="tl-grid">
                ${s.items.map((it) => toolCard(site, it, scenes)).join('\n                ')}
              </ul>
            </section>`;
  };
  return `<section class="tl-dir pg-dir" aria-labelledby="tl-find-title">
          <div class="tl-find" id="find">
            <h2 class="tl-find-h" id="tl-find-title">Which tool do I need?</h2>
            <p class="sr-only" aria-live="polite" data-dir-status></p>
          </div>
          ${toolsPills(fams)}
          ${fams.map((f) => `<div class="tl-fam" id="${f.id}" data-tl-fam="${f.id}">
            <h2 class="tl-fam-h"><span class="tl-fam-ic" aria-hidden="true">${svg(f.icon)}</span>${esc(f.title)} <small>${f.count} tools</small></h2>
            ${f.sections.map((s) => sec(f, s)).join('\n            ')}
          </div>`).join('\n          ')}
          <p class="hp-dir-empty tl-empty" data-dir-empty hidden>No tool matches “<span data-dir-query></span>”. The <a href="../studio/">Design Studio</a> and <a href="../pdf-studio/">PDF Studio</a> cover most jobs.</p>
        </section>`;
}
/* The sticky bar of kinds (app.js reads data-dir-cat), the same look as the photo and PDF hubs. */
function toolsPills(fams) {
  const total = fams.reduce((t, f) => t + f.count, 0);
  const chip = (id, name, on, count) => `<button type="button" class="chip hs-pill" data-dir-cat="${id}" aria-pressed="${on ? 'true' : 'false'}">${esc(name)}${count == null ? '' : `<span class="hs-pill-n">${count}</span>`}</button>`;
  return hsBar(hsSearch('pg-dir-q', 'Search all tools, like “merge”', 'Search tools', ' data-dir-search'),
    [chip('all', 'All', true, null)].concat(fams.map((f) => chip(f.id, f.title, false, f.count))).join('\n              '), 'Filter by kind');
}

/* The featured row: the four jobs people come for most, each a colour-tinted card with a crisp before/after drawn from
   real pictures (a cut-out edge on a checkerboard, fanned pages, a crop frame). A gentle loop shows the job once in view;
   reduced motion shows the finished picture. [entry id, title, line, accent, art] */
const TP = '../assets/photos/pages/hub/hero/';
const TL_PICKS = [
  ['background-remover', 'Remove Background', 'A clean cut-out in one tap, on your device.', 'cobalt',
    `<span class="tp-cut"><img class="tp-cut-a" src="${TP}photo-couple.webp" width="480" height="640" alt="" loading="lazy" decoding="async"><span class="tp-cut-b"><img src="${TP}photo-couple-cut.webp" width="480" height="640" alt="" loading="lazy" decoding="async"></span><span class="tp-edge"></span></span><span class="tp-tag tp-tag-l">Before</span><span class="tp-tag tp-tag-r">Cut out</span>`],
  ['tool:image-compressor', 'Compress Image', 'Smaller files that still look the same.', 'emerald',
    `<span class="tp-sq"><img src="${TP}photo-before.webp" width="880" height="587" alt="" loading="lazy" decoding="async"><span class="tp-sq-meter"><s>2.4 MB</s><b>380 KB</b><i><em></em></i></span></span>`],
  ['tool:merge-pdf', 'Merge PDF', 'Several files in, one tidy PDF out.', 'coral',
    `<span class="tp-fan"><span class="tp-pg tp-pg1"><b>Lease</b><i></i><i></i><i class="s"></i><i></i></span><span class="tp-pg tp-pg2"><b>ID scan</b><span class="tp-pg-pic"></span><i class="s"></i></span><span class="tp-pg tp-pg3"><b>Letter</b><i></i><i class="s"></i><i></i><i></i></span></span><span class="tp-tag tp-tag-r">3 → 1 PDF</span>`],
  ['tool:image-resizer', 'Resize & Crop', 'Exact pixels, or the shape a post needs.', 'amber',
    `<span class="tp-crop"><img src="${TP}card-lake.webp" width="400" height="500" alt="" loading="lazy" decoding="async"><span class="tp-crop-box"><i></i><i></i><i></i><i></i></span></span><span class="tp-ratios"><span>1:1</span><span class="on">4:5</span><span>16:9</span></span>`],
];
function toolsPicks(site) {
  return `<section class="tp-row" aria-labelledby="tp-title" data-tp>
          <h2 class="tp-title" id="tp-title">Most used</h2>
          <ul class="tp-grid" role="list">
            ${TL_PICKS.map(([id, title, line, accent, art]) => {
              const it = site.byId.get(id);
              const href = it && site.visible(it) ? hrefOf(site, it, '../') : '../studio/';
              return `<li><a class="tp-card tp-${accent}" href="${href}"><span class="tp-art" aria-hidden="true">${art}</span><span class="tp-t"><b>${esc(title)}</b><small>${esc(line)}</small></span>${svg('arrow', ' class="tp-go"')}</a></li>`;
            }).join('\n            ')}
          </ul>
        </section>`;
}

/* The jobs a dropped file can go to, by its kind. [id, label, icon, href, kind, shown before a file is chosen] */
const TL_ACTS = [
  ['remove-background', 'Remove background', 'cutout', '../studio/?tool=remove-background', 'image', 1],
  ['compress-image', 'Shrink photo size', 'compress', '../image-compressor/?from=hub', 'image', 1],
  ['resize-image', 'Resize a photo', 'resize', '../image-resizer/?from=hub', 'image'],
  ['convert-image', 'Change format', 'convert', '../image-converter/?from=hub', 'image'],
  ['image-pdf', 'Make a PDF', 'img2pdf', '../jpg-to-pdf/?from=hub', 'image'],
  ['merge-pdf', 'Combine PDFs', 'merge', '../merge-pdf/?from=hub', 'pdf', 1],
  ['compress-pdf', 'Compress PDF', 'compress', '../pdf-studio/?from=convert&panel=bulk&job=compress', 'pdf'],
  ['split-pdf', 'Split a PDF', 'split', '../split-pdf/?from=hub', 'pdf'],
  ['pdf-jpg', 'Save pages as JPG', 'pdf2img', '../pdf-to-jpg/?from=hub', 'pdf'],
  ['sign-pdf', 'Edit and sign', 'stamp', '../pdf-studio/?from=convert&panel=sign', 'pdf'],
  ['office-pdf', 'Convert to PDF', 'convert', '../convert-to-pdf/?from=hub', 'office', 1],
  ['text-pdf', 'Make a PDF', 'text', '../convert-to-pdf/?from=hub', 'text'],
];
/* The cursor trail on the hero grid (assets/js/le-grid-trail.js). The one switch: false, then rebuild, removes it. */
const TL_TRAIL = true;
function toolsHero(site, e, fams) {
  const total = fams.reduce((n, f) => n + f.count, 0);
  return `<section class="le-fullhero tl-hero hs hs-tools" aria-labelledby="pg-title" data-hs="tools">
          <div class="le-fullhero-media tl-hero-bg" aria-hidden="true"><span class="tl-hero-glow"></span><span class="tl-hero-lines"></span><span class="tl-hero-marks"></span>
            <span class="hs-cut hs-cut-wave"></span></div>
          <div class="le-fullhero-inner hs-inner">
            <p class="k-label le-fullhero-eyebrow hs-eyebrow"><i aria-hidden="true"></i>All tools</p>
            <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
            <p class="le-fullhero-answer pg-answer hs-answer">${esc(answer(e))}</p>
            ${hsDrop({ kind: 'any', accept: '', drop: 'Drop any file', formats: 'A photo, a PDF, a Word, Excel or PowerPoint file, or text', acts: TL_ACTS.map((a) => [a[0], a[1], a[2], a[3], a[4] + (a[5] ? ' idle' : '')]), multiple: true, placeholder: 'Search all tools, like “merge”', label: 'tools' })}
            <ul class="le-fullhero-meta hs-meta">${['Free', 'No account', 'Works offline. Your bills, IDs, and photos never leave your device.'].map((t) => `<li>${svg('check')}${t}</li>`).join('')}</ul>
          </div>
        </section>`;
}

function toolsPage(site, e) {
  const scenes = require('./gen-media/tool-scenes.js');
  scenes.build();
  const S = scenes.SCENES;
  const fams = toolsLayout(site, e);
  const listed = [].concat(...fams.map((f) => [].concat(...f.sections.map((s) => s.items))));
  const missing = listed.filter((it) => !S[sceneId(it)]).map((it) => it.id);
  if (missing.length) console.warn('  tools/: no drawing yet for ' + missing.join(', ') + ' (add a scene to scripts/gen-media/tool-scenes.js)');
  const trail = [['Home', '../', SITE], [e.title, './', SITE + e.url]];
  const graph = [
    { '@type': 'CollectionPage', '@id': SITE + e.url, name: e.title, url: SITE + e.url, description: e.description, inLanguage: 'en', dateModified: e.updated,
      isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: SITE },
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#pg-title', '.pg-answer'] },
      mainEntity: { '@type': 'ItemList', numberOfItems: listed.length, itemListElement: listed.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.title, url: SITE + (site.hasPage(it) ? it.url : it.launch) })) } },
    crumbsLD(trail),
    faqLD(e),
  ];
  const others = site.items(e.related).filter((r) => site.hasPage(r));
  const top = head(site, e, graph)
    .replace('<link rel="stylesheet" href="../assets/css/pages.css">', '<link rel="stylesheet" href="../assets/css/pages.css">\n<link rel="stylesheet" href="../assets/css/le-page-nav.css">\n<link rel="stylesheet" href="../assets/css/hub-hero.css">\n<link rel="stylesheet" href="../assets/css/tools-page.css">')
    .replace('<body class="le-built pg-body pg-kit">', '<body class="le-built pg-body pg-kit tl-body">')
    /* The filter covers the hero's search field and the listing: app.js's [data-tool-dir] is the whole main. */
    .replace('<main id="main" class="le-content">', '<main id="main" class="le-content" data-tool-dir>')
    .replace(/      <div class="pg">\n$/, `      ${toolsHero(site, e, fams)}\n      <div class="pg">\n`);
  const bottom = tail(site, e, null)
    .replace('<script src="../assets/js/le-footer.js" defer></script>', '<script src="../assets/js/le-footer.js" defer></script>\n<script src="../assets/js/le-page-nav.js" defer></script>\n<script src="../assets/js/le-tools-dir.js" defer></script>\n<script src="../assets/js/le-hub-hero.js" defer></script>' + (TL_TRAIL ? '\n<script src="../assets/js/le-grid-trail.js" defer></script>' : ''));
  return top + `        ${toolsPicks(site)}
        <span class="hs-quilt tl-quilt" aria-hidden="true"></span>
        <div class="tl-layout">
        <div class="tl-main">
        ${directoryHTML(site, e, fams, S)}
        ${privacyHTML(site, e, privacyTitle(e))}
        ${faqHTML(e)}
        ${others.length ? `<section class="pg-sec pg-more" aria-labelledby="pg-more-title">
          ${sectionHead('pg-more-title', 'More ways in', 'Where else can I start?', '')}
          <ul class="k-related pg-bal pg-related" data-n="${others.length}">
            ${others.map((o, i) => relatedCard(o, '../', i)).join('\n            ')}
          </ul>
        </section>` : ''}
        </div>
        </div>` + bottom;
}

/* ---------- Inline tools: a feature entry's "tool" puts the working tool on its page, under a compact hero ----------
   The page loads the tool's scripts (deferred) and styles; the tool fills [data-tw-app]. "toolOpts" (an object) reaches the
   tool as JSON in data-tw-opts, so one tool can serve several pages (a target size per page, say); data-launch is the
   entry's own launch URL. Without JavaScript the section says
   so and links to the studio. Each tool has "Open in Design Studio", which hands the work to the studio (docs/SITE.md,
   "Inline tools"). Hero buttons: the gold one goes to the tool, the ghost one is the studio launch (tested as before). */
const INLINE_TOOLS = {
  remover: { title: 'Remove a background here', cta: 'Remove a background now', studio: 'Open the Design Studio', css: ['le-tool-pages.css'],
    js: ['le-tool-kit.js', 'le-tool-remover.js'], loading: 'Getting the remover ready…' },
  gradient: { title: 'Make a gradient here', cta: 'Make a gradient now', studio: 'Open the Design Studio', css: ['le-grad-editor.css', 'le-tool-pages.css'],
    js: ['le-gradients.js', 'le-grad-editor.js', 'le-tool-gradient.js'], loading: 'Getting the gradient maker ready…' },
  pdfsize: { title: 'Compress a PDF here', cta: 'Compress a PDF now', studio: 'Open the PDF Studio', css: ['le-tool-pages.css'],
    js: ['le-tool-kit.js', 'le-tool-pdfsize.js'], loading: 'Getting the compressor ready…' },
  upscale: { title: 'Upscale a photo here', cta: 'Upscale a photo now', studio: 'Open the Design Studio', css: ['le-tool-pages.css'],
    js: ['le-tool-kit.js', 'le-tool-upscale.js'], loading: 'Getting the upscaler ready…' },
  pdflock: { title: 'Password-protect a PDF here', cta: 'Protect a PDF now', studio: 'Open the PDF Studio', css: ['le-tool-pages.css'],
    js: ['le-tool-kit.js', 'le-tool-pdflock.js'], loading: 'Getting the PDF lock ready…' },
  /* Photo to art (docs/ART.md): three pages, one tool; each opens on its own group of styles (toolOpts.group). */
  art: { title: 'Turn a photo into art here', cta: 'Choose a photo now', studio: 'Open the Design Studio', css: ['le-tool-pages.css', 'le-art.css'],
    js: ['le-tool-kit.js', 'le-tool-art.js'], loading: 'Getting the studio corner ready…' },
};
function toolScripts(e) {
  if (!e || !e.tool || !INLINE_TOOLS[e.tool]) return '';
  return INLINE_TOOLS[e.tool].js.map((f) => `\n<script src="../assets/js/${f}" defer></script>`).join('');
}
function toolHTML(e) {
  const t = e.tool && INLINE_TOOLS[e.tool];
  if (!t) return '';
  const opts = e.toolOpts ? ` data-tw-opts="${esc(JSON.stringify(e.toolOpts))}"` : '';
  return `<section class="tw" id="tool" data-tw="${e.tool}" data-root="../" data-studio="../${e.launch.split('?')[0]}" data-launch="../${esc(e.launch)}"${opts} aria-labelledby="tw-title">
          ${t.css.map((f) => `<link rel="stylesheet" href="../assets/css/${f}">`).join('')}
          <div class="tw-app">
            <div class="tw-head"><h2 class="tw-title" id="tw-title">${esc(t.title)}</h2><p class="tw-priv">${svg('lock')}Nothing is uploaded. It all happens on this device.</p></div>
            <div data-tw-app><p class="tw-loading">${esc(t.loading)}</p><noscript><p class="tw-loading">This tool needs JavaScript. You can still ${launchEl(e, '', '../', 'open it in the studio')}.</p></noscript></div>
          </div>
        </section>
        `;
}

/* ---------- Page widgets: a feature entry's "widget" adds a live part under its hero ----------
   trust-proof: the live request counter while the visitor edits a sample (assets/js/le-trust.js).
   it-kit: the IT kit essentials, written here from the trust data in assets/js/le-trust-brief.js, plus the brief button. */
const WIDGETS = ['trust-proof', 'it-kit'];
function trustData() { return require('../assets/js/le-trust-brief.js').DATA; }
function widgetScripts(e) {
  if (!e || !e.widget) return '';
  return '\n<script src="../assets/js/le-trust-brief.js" defer></script>\n<script src="../assets/js/le-trust.js" defer></script>';
}
function widgetHTML(e) {
  if (!e.widget) return '';
  const css = '<link rel="stylesheet" href="../assets/css/le-trust.css">';
  if (e.widget === 'trust-proof') {
    return `<section class="pg-widget" id="try" aria-labelledby="pg-try-title">
          ${css}
          <h2 class="pg-label" id="pg-try-title">Try it here</h2>
          <div data-le-widget="trust-proof"><p class="pg-lead">The live counter needs JavaScript. Without it, open your browser's developer tools, choose the Network tab, and use the studio.</p></div>
        </section>`;
  }
  const D = trustData();
  const rows = D.domains.map((d) => `<tr><td>${d.hosts.map(esc).join('<br>')}</td><td><b>${esc(d.feature)}.</b> ${esc(d.when)}</td><td>${esc(d.block)}</td></tr>`).join('\n              ');
  const heads = D.headers.map((h) => `<tr><td><code>${esc(h[0])}</code></td><td><code>${esc(h[1])}</code></td></tr>`).join('\n              ');
  const store = D.storage.map((s) => `<tr><td>${esc(s[0])}</td><td>${esc(s[1])}</td></tr>`).join('\n              ');
  return `<section class="pg-widget lt-kit" id="kit" aria-label="The essentials">
          ${css}
          <div>
            <h2>Download</h2>
            <p>The kit is a zip of plain text and Markdown: the domain list, the headers, a Chrome and Edge force-install guide with sample policies, and a self-host guide with server examples. The brief is one page for whoever approves software.</p>
            <div class="lt-kit-dl">
              <a class="btn btn-gold" href="../assets/downloads/justedit-it-kit.zip" download>Download the IT kit (zip)</a>
              <button type="button" class="btn" data-lt-brief>Brief for IT (PDF, made in your browser)</button>
            </div>
          </div>
          <div>
            <h2>What it is and where it runs</h2>
            <p>${esc(D.what)}</p>
            <p>${esc(D.where)}</p>
            <p><b>${esc(D.never)}</b></p>
          </div>
          <div>
            <h2>Domains it can contact, and when</h2>
            <div class="lt-table-wrap"><table class="lt-table">
              <thead><tr><th scope="col">Domains</th><th scope="col">When</th><th scope="col">If you block it</th></tr></thead>
              <tbody>
              ${rows}
              </tbody>
            </table></div>
            <p>${esc(D.links)}</p>
          </div>
          <div>
            <h2>Install it for everyone (Chrome and Edge)</h2>
            <p>A web app is force-installed with the <code>WebAppInstallForceList</code> policy. <code>ExtensionInstallForcelist</code> is for browser extensions and does not install web apps. Each entry needs a <code>url</code>; <code>default_launch_container</code> (<code>window</code> or <code>tab</code>) and <code>create_desktop_shortcut</code> are optional.</p>
            <pre>[{"url": "https://justedit.io/", "default_launch_container": "window", "create_desktop_shortcut": true}]</pre>
            <ul>
              <li>Chrome: Admin console, Apps and extensions, Add by URL, Force install; or Group Policy, Google Chrome, Configure list of force-installed web apps; or <code>/etc/opt/chrome/policies/managed/</code> on Linux; or the <code>WebAppInstallForceList</code> key on Mac.</li>
              <li>Edge: Group Policy, Microsoft Edge, Configure list of force-installed Web Apps; registry value <code>WebAppInstallForceList</code> (REG_SZ, the JSON above) under <code>SOFTWARE\\Policies\\Microsoft\\Edge</code>. Windows and Mac, version 80 and later.</li>
              <li>Check it at <code>chrome://policy</code> or <code>edge://policy</code>: the policy shows status OK.</li>
            </ul>
            <p class="lt-src">Sources: <a href="https://support.google.com/chrome/a/answer/9367354" rel="noopener">Google: automatically install web apps</a>, <a href="https://learn.microsoft.com/en-us/deployedge/microsoft-edge-browser-policies/webappinstallforcelist" rel="noopener">Microsoft: WebAppInstallForceList</a>. Checked 18 November 2026.</p>
          </div>
          <div>
            <h2>Host it on your intranet</h2>
            <ol>
              <li>Copy the static files to any web server that serves HTTPS (a service worker needs HTTPS, or localhost).</li>
              <li>Serve folder addresses from <code>index.html</code>, and send <code>/studio</code> to <code>/studio/</code>.</li>
              <li>Set these types: <code>.webmanifest</code> application/manifest+json, <code>.wasm</code> application/wasm, <code>.onnx</code> application/octet-stream, <code>.mjs</code> text/javascript, <code>.woff2</code> font/woff2, <code>.webp</code> image/webp.</li>
              <li>Send <code>sw.js</code>, pages and manifests with <code>Cache-Control: no-cache</code>, and the headers below.</li>
            </ol>
          </div>
          <div>
            <h2>Security headers, as served</h2>
            <div class="lt-table-wrap"><table class="lt-table">
              <thead><tr><th scope="col">Header</th><th scope="col">Value</th></tr></thead>
              <tbody>
              ${heads}
              </tbody>
            </table></div>
          </div>
          <div>
            <h2>What it stores on the device</h2>
            <div class="lt-table-wrap"><table class="lt-table">
              <thead><tr><th scope="col">Where</th><th scope="col">What</th></tr></thead>
              <tbody>
              ${store}
              </tbody>
            </table></div>
            <p>${esc(D.disclaimer)}</p>
          </div>
        </section>`;
}

/* ---------- "Connect your agent" blocks (entries with "agentSetup": true) ---------- */
function agentSetupHTML(e) {
  if (!e.agentSetup) return '';
  return `
        <link rel="stylesheet" href="../assets/css/le-agent-setup.css">
        ${AGENT_SETUP.sectionHtml({ title: typeof e.agentSetup === 'string' ? e.agentSetup : 'Connect your agent' })}
        <script src="../assets/js/le-agent-setup.js" defer></script>`;
}

/* ---------- Feature pages ---------- */
/* Other pages in the same group of the parent hub, for "More in …" (internal links between close neighbours). */
function siblings(site, e, parent, skip) {
  const sec = (parent.sections || []).find((s) => (s.items || []).includes(e.id));
  if (!sec) return null;
  const items = site.items(sec.items).filter((x) => x.id !== e.id && !skip.has(x.id) && site.hasPage(x)).slice(0, 6);
  return items.length ? { title: sec.title, items } : null;
}
function stepName(s) { const m = s.match(/^[^.,;:]{8,70}/); return (m ? m[0] : s.slice(0, 70)).trim(); }

/* A feature that gathers others (Quick makers): its whole list as picture cards, led by a big one. */
function listHTML(site, e) {
  const its = site.items(e.items || []).filter((x) => x.id !== e.id);
  if (!its.length) return '';
  return `<section class="pg-sec pg-cat pg-list" aria-labelledby="pg-list-title" data-gg="studios">
          ${sectionHead('pg-list-title', its.length + ' to choose from', 'Which one do you need?', 'Each opens with its own short form. What you make stays an ordinary design you can keep editing.')}
          <ul class="pg-pgrid pg-pgrid--bento">
            ${its.map((it, k) => pcard(site, it, '../', k, k === 0 ? 'pg-pc--big' : '')).join('\n            ')}
          </ul>
        </section>`;
}

/* ---------- The filled sample of a document "format" page ----------
   e.sample = { src: 'assets/photos/formats/<id>.webp' (made by scripts/render-format-samples.js from the Documents maker's own
   invented sample data, marked SAMPLE), alt, caption, parts: [what the format holds, 4 to 8 short lines] }. Shown right under
   the hero, because people searching for a "format" want to see one before anything else. */
function sampleHTML(e) {
  const s = e.sample;
  if (!s) return '';
  if (!has(s.src)) throw new Error(e.id + ': sample ' + s.src + ' is missing (run node scripts/render-format-samples.js)');
  const [w, h] = imgSize(s.src);
  return `<section class="pg-sec pg-sample" aria-labelledby="pg-sample-title">
          <div class="pg-sample-grid">
            <figure class="k-frame pg-sample-fig">
              <img src="../${s.src}" width="${w}" height="${h}" alt="${esc(s.alt)}" loading="lazy" decoding="async">
              <figcaption>${esc(s.caption || 'Invented sample data. Your own details replace it.')}</figcaption>
            </figure>
            <div class="pg-sample-copy">
              ${sectionHead('pg-sample-title', 'The format', 'What does ' + plain(e.title).replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) + ' look like?', '')}
              <ul class="pg-sample-parts">
                ${(s.parts || []).map((p, i) => `<li><span class="${icn(i)}" aria-hidden="true">${svg('check')}</span><span>${esc(p)}</span></li>`).join('\n                ')}
              </ul>
              <div class="k-actions">${launchEl(e, 'btn btn-lg', '../', esc(e.sample.cta || 'Fill in this format') + svg('arrow'))}</div>
            </div>
          </div>
        </section>`;
}

/* ---------- A template showcase (social media templates and the like) ----------
   e.showcase = [{ title, line, size (a gallery size id), ids: [template ids], more: { href, label } }]: one grid of real gallery
   previews per platform, each card opening Design → Templates on that template (studio/?tool=templates&size=…&q=<its name>,
   the deep link in docs/SITE.md). e.sizesTable = { title, rows: [[platform, what, pixels, note]] }. The build fails if a
   template or its preview is missing (run node scripts/build-design-templates.js and render-template-previews.js). */
let GALLERY = null;
function galleryIndex() {
  if (!GALLERY) {
    const ix = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/templates/gallery/index.json'), 'utf8'));
    GALLERY = { byId: new Map(ix.templates.map((t) => [t.id, t])), sizes: new Map(ix.sizes.map((s) => [s.id, s])) };
  }
  return GALLERY;
}
function showcaseLink(t) { return 'studio/?tool=templates&size=' + encodeURIComponent(t.size) + '&q=' + encodeURIComponent(t.name.replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim()).replace(/%20/g, '+'); }
function showcaseItems(e) {
  const g = galleryIndex();
  const out = [];
  (e.showcase || []).forEach((grp) => grp.ids.forEach((id) => {
    const t = g.byId.get(id);
    if (!t) throw new Error(e.id + ': showcase template ' + id + ' is not in the gallery');
    const src = 'assets/data/templates/gallery/previews/' + id + '.webp';
    if (!has(src)) throw new Error(e.id + ': preview ' + src + ' is missing (run scripts/render-template-previews.js)');
    out.push({ grp, t, src });
  }));
  return out;
}
function showcaseHTML(e) {
  if (!e.showcase) return '';
  const g = galleryIndex(), items = showcaseItems(e);
  return e.showcase.map((grp, gi) => {
    const s = g.sizes.get(grp.size);
    const cards = items.filter((x) => x.grp === grp).map((x, i) => {
      const [w, h] = imgSize(x.src);
      return `<li><a class="pg-sc-card" href="../${esc(showcaseLink(x.t))}"><span class="pg-sc-pic" style="--ar:${w}/${h}"><img src="../${x.src}" width="${w}" height="${h}" alt="${esc(x.t.name)}, ${esc(s ? s.name : '')} template" loading="${gi < 1 && i < 4 ? 'eager' : 'lazy'}" decoding="async"></span><span class="pg-sc-name">${esc(x.t.name)}</span></a></li>`;
    }).join('\n            ');
    const wide = s && s.w / s.h > 2.2 ? ' pg-sc-grid--wide' : s && s.w / s.h > 1.2 ? ' pg-sc-grid--land' : '';
    return `<section class="pg-sec pg-sc" aria-labelledby="pg-sc-${gi}">
          ${sectionHead('pg-sc-' + gi, grp.label || (s ? s.name + ' · ' + s.w + ' × ' + s.h : 'Templates'), grp.title, grp.line || '')}
          <ul class="pg-sc-grid${wide}">
            ${cards}
          </ul>
          ${grp.more ? `<p class="pg-sc-more"><a class="btn btn-ghost" href="../${esc(grp.more.href)}">${esc(grp.more.label)}${svg('arrow')}</a></p>` : ''}
        </section>`;
  }).join('\n        ');
}
function sizesTableHTML(e) {
  const st = e.sizesTable;
  if (!st) return '';
  return `<section class="pg-sec pg-sizes" aria-labelledby="pg-sizes-title">
          ${sectionHead('pg-sizes-title', 'Sizes', st.title, st.line || '')}
          <div class="pg-sizes-wrap"><table class="pg-sizes-table">
            <thead><tr><th scope="col">Platform</th><th scope="col">Design</th><th scope="col">Pixels</th><th scope="col">Good to know</th></tr></thead>
            <tbody>
              ${st.rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td><td class="pg-sizes-px">${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('\n              ')}
            </tbody>
          </table></div>
        </section>`;
}
function showcaseLD(e) {
  if (!e.showcase) return null;
  return { '@type': 'ItemList', '@id': SITE + e.url + '#templates', name: plain(e.title), numberOfItems: showcaseItems(e).length,
    itemListElement: showcaseItems(e).map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.t.name, url: SITE + showcaseLink(x.t), image: SITE + x.src })) };
}

function featurePage(site, e) {
  const parent = site.items(e.parents).find((p) => site.hasPage(p));
  const trail = [['Home', '../', SITE], [parent.title, '../' + parent.url, SITE + parent.url], [e.title, './', SITE + e.url]];
  const app = {
    '@type': 'SoftwareApplication', '@id': SITE + e.url + '#app', name: plain(e.title) + ' | JustEdit', url: SITE + e.url, description: e.description,
    applicationCategory: e.parents.includes('pdf') ? 'BusinessApplication' : 'DesignApplication', operatingSystem: 'Any',
    browserRequirements: 'A current version of Chrome, Edge, Safari or Firefox', isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: e.does,
  };
  const page = {
    '@type': 'WebPage', '@id': SITE + e.url, url: SITE + e.url, name: plain(e.metaTitle), description: e.description, inLanguage: 'en', dateModified: e.updated,
    isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: SITE }, about: { '@id': SITE + e.url + '#app' },
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#pg-title', '.pg-answer'] },
  };
  const howto = {
    '@type': 'HowTo', name: 'How to use ' + plain(e.title).replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) + ' in JustEdit', description: e.summary,
    tool: { '@type': 'HowToTool', name: 'A current web browser' },
    step: e.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: stepName(s), text: s, url: SITE + e.url + '#pg-step-' + (i + 1) })),
  };
  const related = site.items(e.related);
  const near = siblings(site, e, parent, new Set(related.map((r) => r.id)));
  const hubs = site.items([].concat(e.parents || [], e.audiences || [])).filter((h) => site.hasPage(h));
  const second = e.secondary ? `<a class="btn btn-ghost btn-lg" href="../${e.secondary.href}">${esc(e.secondary.label)}</a>` : '';
  const clip = clipFor(e);
  return head(site, e, [page, app, howto, crumbsLD(trail), faqLD(e)].concat(e.showcase ? [showcaseLD(e)] : [])) + `        ${crumbs(trail)}
        ${featureHero(site, e, e.tool ? `<div class="k-actions hp-cta">
              <a class="btn btn-gold btn-lg" href="#tool">${esc(INLINE_TOOLS[e.tool].cta)}${svg('arrow')}</a>
              ${launchEl(e, 'btn btn-ghost btn-lg', '../', esc(INLINE_TOOLS[e.tool].studio))}
            </div>` : `<div class="k-actions hp-cta">
              ${launchEl(e, 'btn btn-gold btn-lg', '../', esc(e.launchLabel) + svg('arrow'))}
              ${second}
            </div>`, `<ul class="k-trust pg-kicker"><li>${svg('check')}Free</li><li>${svg('check')}No account</li><li>${svg('check')}Works offline. Your bills, IDs, and photos never leave your device.</li></ul>`)}
        ${toolHTML(e)}${widgetHTML(e)}${e.sample ? '\n        ' + sampleHTML(e) : ''}${e.showcase ? '\n        ' + showcaseHTML(e) : ''}${e.sizesTable ? '\n        ' + sizesTableHTML(e) : ''}
        ${listHTML(site, e)}
        <section class="pg-sec pg-does" aria-labelledby="pg-does-title">
          ${sectionHead('pg-does-title', 'What it does', 'What can ' + plain(e.title).replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) + ' do?', '')}
          <ul class="k-grid pg-bal pg-does-list" data-n="${e.does.length}" style="--k-min:250px">
            ${e.does.map((d, i) => `<li class="k-card"><span class="${icn(i)}" aria-hidden="true">${svg('check')}</span><p>${esc(d)}</p></li>`).join('\n            ')}
          </ul>
        </section>
        ${flowHTML(e.steps, true)}${agentSetupHTML(e)}
        ${clipHTML(e, clip)}
        ${privacyHTML(site, e, '')}
        ${faqHTML(e)}
        ${related.length || near ? `<section class="pg-sec pg-rel" aria-labelledby="pg-rel-title">
          ${sectionHead('pg-rel-title', 'Related', 'What goes well with it?', '')}
          ${related.length ? `<ul class="k-related pg-bal pg-related" data-n="${related.length}">
            ${related.map((r, i) => relatedCard(r, '../', i, hrefOf(site, r, '../'))).join('\n            ')}
          </ul>` : ''}
          ${near ? `<h3 class="pg-sub">More in ${esc(near.title.charAt(0).toLowerCase() + near.title.slice(1))}</h3>
          <ul class="pg-pgrid pg-pgrid--sm pg-bal" data-n="${near.items.length}">
            ${near.items.map((r, i) => pcard(site, r, '../', i)).join('\n            ')}
          </ul>` : ''}
          ${hubs.length ? `<p class="pg-also">Part of ${hubs.map((h) => `<a href="../${h.url}">${esc(h.title)}</a>`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>` : ''}
        </section>` : ''}
        ${closeHTML(e, cutFor(e), e.tagline + '. It opens in this browser and keeps your files on this device.')}` + tail(site, e, clip);
}

/* ---------- Comparison pages ("<competitor>-alternative/", site.json "comparisons") ----------
   An honest, dated page for people searching for an alternative to a named product: the answer first, a real screen recording
   of the job in the hero, a comparison table, what JustEdit does (links to the pages that do it), when the other product is
   the better choice, how to switch, the privacy promise, questions, the other comparisons and a trademark note.
   Competitor facts are written conservatively from the competitor's own public pages, dated by "checked"; anything not
   confirmed is left out. Laid out by pages.css with compare.css (classes pg-alt-* and pg-cmp-*). */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function validateComparisons(site) {
  const errs = [];
  const urls = new Set(site.entries.filter((e) => e.url).map((e) => e.url));
  for (const c of site.raw.comparisons || []) {
    const id = c.id || '(no id)';
    if (!/^[a-z0-9-]+-alternative$/.test(c.id || '')) errs.push(id + ': a comparison id is "<name>-alternative"');
    if (c.url !== c.id + '/') errs.push(id + ': url must be "' + c.id + '/"');
    if (urls.has(c.url)) errs.push(id + ': url ' + c.url + ' is used twice');
    urls.add(c.url);
    if (!site.visible(c)) continue;
    ['competitor', 'trademark', 'title', 'tagline', 'icon', 'parent', 'metaTitle', 'description', 'headline', 'answer', 'launch', 'launchLabel', 'clip', 'tableTitle', 'canTitle', 'switchTitle', 'privacy', 'checked'].forEach((k) => { if (!c[k]) errs.push(id + ': needs ' + k); });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.updated || '')) errs.push(id + ': needs "updated" (YYYY-MM-DD)');
    if (c.checked && !new RegExp('^(' + MONTHS.join('|') + ') \\d{4}$').test(c.checked)) errs.push(id + ': "checked" is a month and year, such as "November 2026"');
    if ((c.metaTitle + ' | JustEdit').length > 75) errs.push(id + ': title is over 75 characters with the suffix');
    if (c.description && (c.description.length < 70 || c.description.length > 170)) errs.push(id + ': description must be 70 to 170 characters');
    if (!Array.isArray(c.table) || c.table.length < 5 || c.table.some((r) => !Array.isArray(r) || r.length !== 3 || r.some((x) => !x))) errs.push(id + ': table needs 5 or more rows of [what, JustEdit, competitor]');
    if (!Array.isArray(c.can) || c.can.length < 3) errs.push(id + ': "can" lists 3 or more entry ids');
    if (!Array.isArray(c.better) || c.better.length < 2) errs.push(id + ': "better" needs 2 or more honest reasons');
    if (!Array.isArray(c.switch) || c.switch.length !== 3) errs.push(id + ': "switch" needs exactly 3 steps');
    if (!Array.isArray(c.faq) || c.faq.length < 3 || c.faq.length > 8) errs.push(id + ': needs 3 to 8 FAQ entries');
    [].concat(c.can || [], [c.parent]).forEach((r) => { if (!site.byId.has(r)) errs.push(id + ': refers to unknown id ' + r); });
    (c.related || []).forEach((r) => { if (!(site.raw.comparisons || []).some((o) => o.id === r)) errs.push(id + ': related comparison ' + r + ' does not exist'); });
    if (c.launch && !launchExists(site, c.launch)) errs.push(id + ': launch ' + c.launch + ' does not resolve to a page');
    if (c.secondary && !launchExists(site, c.secondary.href)) errs.push(id + ': secondary ' + c.secondary.href + ' does not resolve to a page');
    if (c.clip && !CLIPS[c.clip]) errs.push(id + ': unknown clip ' + c.clip);
    const f = path.join(ROOT, c.url, 'index.html');
    if (fs.existsSync(f) && !fs.readFileSync(f, 'utf8').includes(MARK)) errs.push(id + ': ' + c.url + ' already holds a page this script did not write');
  }
  if (errs.length) throw new Error('site.json comparisons have problems:\n  ' + errs.join('\n  '));
}

/* The hero's screen recording: the poster is in the markup (it is the hero picture), the video loads only when it plays. */
function altClipHTML(c, clip) {
  if (!clip) throw new Error(c.id + ': clip ' + c.clip + ' is missing (run node scripts/record-alt-clips.js)');
  const mBase = clip.m ? '../' + clip.base + '-m' : '';
  const mPoster = clip.m ? '../' + clip.poster.replace('.webp', '-m.webp') : '';
  return `<figure class="pg-stage k-frame k-frame--device pg-alt-frame" data-alt-frame>
              <video class="pg-vid pg-alt-vid" muted playsinline loop controls preload="none" width="${clip.size[0]}" height="${clip.size[1]}" poster="../${clip.poster}" data-alt-video${mBase ? ` data-m="${mBase}" data-mp="${mPoster}"` : ''} aria-label="${esc(clip.label)}">
                <source data-src="../${clip.base}.webm" type="video/webm">
                <source data-src="../${clip.base}.mp4" type="video/mp4">
              </video>
              <script>(function(){var v=document.currentScript.previousElementSibling;if(v.getAttribute('data-m')&&matchMedia('(max-width: 600px)').matches){v.poster=v.getAttribute('data-mp');v.width=480;v.height=600;v.parentNode.classList.add('is-m')}})();</script>
              <button type="button" class="pg-vbtn" data-alt-vbtn aria-pressed="false" hidden><svg class="pg-i-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg><svg class="pg-i-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><span>Pause</span></button>
              <figcaption class="pg-alt-cap">Recorded in JustEdit, ${esc(clip.where)}. No sound.</figcaption>
            </figure>`;
}
/* Plays while on screen, pauses off screen; phones get the 480 x 600 cut. Reduced motion, Save-Data or no IntersectionObserver:
   the poster stays and the Play button starts it. A tap on the video plays or pauses it. */
const ALT_CLIP_JS = `<script>(function(){var v=document.querySelector('[data-alt-video]'),b=document.querySelector('[data-alt-vbtn]');if(!v||!b)return;var f=v.parentNode,m=f.classList.contains('is-m'),io='IntersectionObserver' in window,still=!io||matchMedia('(prefers-reduced-motion: reduce)').matches||!!(navigator.connection&&navigator.connection.saveData),p=still,ready=false,seen=false;
function load(){if(ready)return;ready=true;}
function go(){if(p)return;load();var q=v.play();if(q&&q.catch)q.catch(function(){})}
function t(){b.setAttribute('aria-pressed',p?'true':'false');b.lastChild.textContent=p?'Play':'Pause';b.setAttribute('aria-label',(p?'Play':'Pause')+' the screen recording');f.classList.toggle('is-paused',p)}
v.removeAttribute('controls');b.hidden=false;t();
b.addEventListener('click',function(){p=!p;if(p)v.pause();else{load();var q=v.play();if(q&&q.catch)q.catch(function(){})}t()});
v.addEventListener('click',function(){b.click()});
if(io)new IntersectionObserver(function(x){x.forEach(function(i){seen=i.isIntersecting;if(seen)go();else v.pause()})},{threshold:0.35}).observe(v)})();</script>`;

/* ---------- Comparison pages: the showcase sections ----------
   Four optional sections, each from its own fields in the comparison's site.json entry, pictures made from the real app:
   - expert   (Expert mode, recorded): clips from scripts/record-alt-clips.js (xp-curves, xp-layers, xp-heal).
   - showcase (everything it does): a bento of [entry id, size l|w|t|s, media '' | 'clip:<CLIPS name>', chip ''|search|tabs|dots|
              player|social]. A tile shows the entry's own picture (picFor) or a clip, a decorative UI chip and its name; the whole
              tile links to the page or tool.
   - makers   (cut-out cards): [card, entry id, title, line]; pictures assets/photos/pages/alt/maker-<page>-<card>.webp made by
              scripts/render-alt-visuals.js (people cut out by the app's background remover, real panels as chips).
   - looks    (one photo, nine looks): ALT_MOSAIC tiles assets/photos/pages/alt/look-<id>.webp, the same photo with a different
              look from the app, or the subject cut out over a new background; the tiles line up so the photo carries on.
   Videos load nothing until near the screen, play only while on screen and never under reduced motion or Save-Data (ALT_LZ_JS).
   Styles: compare.css (pg-xp-*, pg-bento*, pg-mk*, pg-lk*). */
const ALT_PIC = 'assets/photos/pages/alt/';
const ALT_PAGE = { 'canva-alternative': 'canva', 'photoshop-alternative': 'photoshop', 'ilovepdf-alternative': 'pdf' };
/* Mirrors ALT_MOSAIC in scripts/render-alt-visuals.js (units of a 400 x 500 board). */
const ALT_LOOKS = [
  { id: 'a', x: 0, y: 0, w: 190, h: 120, name: 'Late Sun', href: 'batch-edit/', ui: 'search' },
  { id: 'b', x: 200, y: 0, w: 200, h: 200, name: 'Teal & Amber', href: 'batch-edit/', ui: 'count' },
  { id: 'c', x: 0, y: 130, w: 90, h: 250, name: 'Silver Gelatin', href: 'batch-edit/', ui: 'tabs' },
  { id: 'd', x: 100, y: 130, w: 90, h: 170, name: 'Cut out, coral', href: 'background-remover/', cut: true },
  { id: 'e', x: 200, y: 210, w: 200, h: 120, name: 'Vivid Voyage', href: 'batch-edit/', ui: 'player' },
  { id: 'f', x: 100, y: 310, w: 90, h: 190, name: 'Cut out, lilac', href: 'background-remover/', cut: true },
  { id: 'g', x: 0, y: 390, w: 90, h: 110, name: 'Classic Print', href: 'batch-edit/' },
  { id: 'h', x: 200, y: 340, w: 95, h: 160, name: 'Colour pop', href: 'background-remover/', cut: true },
  { id: 'i', x: 305, y: 340, w: 95, h: 160, name: 'Editorial Matte', href: 'batch-edit/', ui: 'social' },
];
const ALT_MAKER_ALT = {
  'canva-poster': 'A woman in a red suit, cut out of her photo, stands out of a blue card beside a poster template and the template search box',
  'canva-instagram': 'A woman smiling at her phone, cut out, sits on a pink card beside an Instagram post and a row of look thumbnails',
  'canva-thumbnail': 'A laughing man in a denim jacket, cut out, in front of a yellow card with a YouTube thumbnail and the Remove background panel',
  'canva-invitation': 'A woman holding a gift, cut out, beside a wedding invitation on a pink card',
  'canva-resume': 'A woman with folded arms, cut out, beside a one-page résumé on a green card',
  'canva-business-card': 'A podcaster on a stool, cut out, behind a business card on a violet card',
  'canva-linkedin': 'A man in a puffer jacket, cut out, beside a LinkedIn post and the template search box on a blue card',
  'canva-collage': 'A man jumping, cut out, over a three-photo collage on an orange card',
  'photoshop-cutout': 'A shopper with bags cut out of her photo, on a transparent checkerboard, with the Remove background panel',
  'photoshop-retouch': 'A woman with dewy skin, cut out, above a before and after retouch, with the Heal brush options',
  'photoshop-relight': 'A laughing man, cut out, above a relit photo and a curves panel on a yellow card',
  'photoshop-shadows': 'A serum bottle with a soft product shadow on a violet card',
  'photoshop-compositing': 'A man jumping, cut out, over a composite photo and the Layers panel with an adjustment layer set to Multiply',
  'photoshop-grading': 'A woman spinning, cut out, above a colour-graded photo with colour wheels and a curves panel',
  'pdf-merge': 'Three PDF pages fanned out above a blue card with the page actions panel',
  'pdf-sign': 'A man on a stool, cut out, beside a PDF page and the signature pad with a drawn signature',
  'pdf-redact': 'A PDF page with three lines blacked out, breaking out of an indigo card',
  'pdf-ocr': 'A PDF page with one line selected as text, beside the Make searchable (OCR) option',
  'pdf-compress': 'A woman with her phone, cut out, beside a PDF page and the PDF Studio toolbar',
  'pdf-forms': 'A field trip form with text fields and checkboxes on a pink card, with the PDF Studio toolbar',
  'pdf-convert': 'PDF pages above a blue card with the Into PDF choices: Word, Excel, PowerPoint, images and camera scan',
  'pdf-scan': 'A woman with her phone, cut out, beside a scanned receipt and the Make searchable (OCR) option',
};
const ALT_XP_ALT = {
  'xp-curves': 'Screen recording: in Expert mode an S-curve is drawn on a picnic photo, the blue curve is pulled down for warmth, and a split view compares before and after.',
  'xp-layers': 'Screen recording: in Expert mode an Exposure adjustment layer darkens a beach photo, a gradient mask limits it to the sky, and its blend mode is set to Multiply at 80% opacity.',
  'xp-heal': 'Screen recording: in Expert mode the Heal brush removes three bushes from a photo of desert dunes with three clicks, then a split view shows the bushes on the before side.',
};
const PLAY_I = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
/* Words on the tabs and search chips, by entry (the app's own section names; no counts that change as templates are added). */
const ALT_TABS = { expert: ['Light', 'Colour', 'Detail'], 'social-sizes': ['Post', 'Story', 'Banner'], 'pdf-editor': ['Edit', 'Sign', 'Protect'] };
const ALT_SEARCH = { 'template-gallery': 'Search templates', 'searchable-scans': 'deposit · 3 found' };
/* Decorative chips over a tile (aria-hidden): the reference look of an app screen, drawn in HTML so they stay sharp. */
function altChip(kind, e) {
  const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  switch (kind) {
    case 'search': return `<span class="pg-ui pg-ui-search" aria-hidden="true">${ic('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}<span>${esc((e && e.title) || 'Search')}</span></span>`;
    case 'tabs': { const t = ALT_TABS[e && e.id] || ALT_TABS.expert; return `<span class="pg-ui pg-ui-tabs" aria-hidden="true"><b>${esc(t[0])}</b><span>${esc(t[1])}</span><span>${esc(t[2])}</span></span>`; }
    case 'dots': return `<span class="pg-ui pg-ui-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="pg-ui pg-ui-count" aria-hidden="true">1/3</span>`;
    case 'count': return `<span class="pg-ui pg-ui-count" aria-hidden="true">1/30</span><span class="pg-ui pg-ui-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
    case 'player': return `<span class="pg-ui pg-ui-player" aria-hidden="true">${ic('<path d="M19 20L9 12l10-8z"/><path d="M5 19V5"/>')}<b>${PLAY_I}</b>${ic('<path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/>')}</span>`;
    case 'social': return `<span class="pg-ui pg-ui-social" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.4 5c2 0 3.4 1.1 4.1 2.3h3C14.2 6.1 15.6 5 17.6 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z"/></svg>${ic('<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>')}</span>`;
    default: return '';
  }
}
/* A lazy looping video: no poster and no bytes until near the screen (ALT_LZ_JS). */
function altVideo(clip, label, cls, m) {
  const base = m && clip.m ? clip.base + '-m' : clip.base;
  const poster = m && clip.m ? clip.poster.replace('.webp', '-m.webp') : clip.poster;
  const [w, h] = imgSize(poster);
  return `<video class="${cls}" muted playsinline loop preload="none" width="${w}" height="${h}" data-poster="../${poster}" data-lz-video aria-label="${esc(label)}"><source data-src="../${base}.webm" type="video/webm"><source data-src="../${base}.mp4" type="video/mp4"></video>`;
}
function altClip(name) {
  const c = CLIPS[name]; if (!c) throw new Error('unknown clip ' + name);
  const base = c.base || 'assets/media/pages/clip-' + name;
  const poster = c.poster || 'assets/photos/pages/clips/clip-' + name + '.webp';
  if (!has(base + '.webm') || !has(base + '.mp4') || !has(poster)) throw new Error('clip ' + name + ' is missing its files (' + base + ')');
  const m = c.base ? !!c.m : has(base + '-m.webm') && has(base + '-m.mp4') && has(poster.replace('.webp', '-m.webp'));
  return Object.assign({}, c, { base, poster, m });
}
function altExpertHTML(site, c) {
  if (!c.expert) return '';
  return `<section class="pg-sec pg-xp" aria-labelledby="pg-xp-title">
          ${sectionHead('pg-xp-title', 'Expert mode', c.expertTitle, esc(c.expertLine || ''))}
          <ul class="pg-xp-grid">
            ${c.expert.map(([clip, id, title, line]) => { const e = site.get(id); const cl = altClip('alt-' + clip); return `<li class="pg-xp-item"><figure class="pg-xp-fig">${altVideo(cl, ALT_XP_ALT[clip], 'pg-xp-vid')}<button type="button" class="pg-lz-btn" data-lz-btn hidden aria-label="Play: ${esc(title)}">${PLAY_I}</button></figure><h3><a href="${hrefOf(site, e, '../')}">${esc(title)}</a></h3><p>${esc(line)}</p></li>`; }).join('\n            ')}
          </ul>
          <p class="pg-alt-cap pg-xp-note">Recorded in JustEdit’s Expert mode (studio/?mode=expert) on a laptop. No sound. Photos: JustEdit campaign library (CC0).</p>
        </section>`;
}
function altShowcaseHTML(site, c) {
  if (!c.showcase) return '';
  const tiles = c.showcase.map(([id, size, media, chip], k) => {
    const e = site.get(id);
    if (!site.visible(e)) return '';
    const href = hrefOf(site, e, '../');
    let pic;
    if (media && /^clip:/.test(media)) {
      const cl = altClip(media.slice(5));
      pic = altVideo(cl, 'Screen recording: ' + cl.label.replace(/^Screen recording: /, ''), 'pg-bt-media', size === 't');
    } else {
      const src = picFor(site, e);
      if (!src) throw new Error(c.id + ': showcase tile ' + id + ' has no picture');
      const [w, h] = imgSize(src);
      pic = `<img class="pg-bt-media" src="../${src}" width="${w}" height="${h}" alt="" loading="lazy" decoding="async">`;
    }
    return `<li class="pg-bt pg-bt--${size}"><a href="${href}" class="pg-bt-a">${pic}${altChip(chip, chip === 'search' ? { title: ALT_SEARCH[e.id] || 'Search ' + e.title.toLowerCase() } : e)}<span class="pg-bt-label"><b>${esc(e.title)}</b><small>${esc(e.tagline)}</small></span></a></li>`;
  }).filter(Boolean);
  return `<section class="pg-sec pg-bento-sec" aria-labelledby="pg-bento-title">
          ${sectionHead('pg-bento-title', 'Everything it does', c.showcaseTitle, esc(c.showcaseLine || '') + ` <b>${tiles.length} tools</b>, all free.`)}
          <ul class="pg-bento">
            ${tiles.join('\n            ')}
          </ul>
        </section>`;
}
function altMakersHTML(site, c) {
  if (!c.makers) return '';
  const pg = ALT_PAGE[c.id];
  return `<section class="pg-sec pg-mk-sec" aria-labelledby="pg-mk-title">
          ${sectionHead('pg-mk-title', 'Made in the app', c.makersTitle, esc(c.makersLine || ''))}
          <ul class="pg-mk" data-n="${c.makers.length}">
            ${c.makers.map(([card, id, title, line], k) => {
              const e = site.get(id), src = ALT_PIC + 'maker-' + pg + '-' + card + '.webp';
              if (!has(src)) throw new Error(c.id + ': ' + src + ' is missing (run node scripts/render-alt-visuals.js makers)');
              const [w, h] = imgSize(src);
              return `<li class="pg-mk-item"><a class="pg-mk-a" href="${hrefOf(site, e, '../')}"><img src="../${src}" width="${w}" height="${h}" alt="${esc(ALT_MAKER_ALT[pg + '-' + card] || title)}" loading="lazy" decoding="async"><span class="pg-mk-t"><b>${esc(title)}</b><small>${esc(line)}</small></span></a></li>`;
            }).join('\n            ')}
          </ul>
        </section>`;
}
function altLooksHTML(site, c) {
  if (!c.looksTitle) return '';
  const pct = (v, of) => +(v / of * 100).toFixed(3) + '%';
  const tiles = ALT_LOOKS.map((t) => {
    const src = ALT_PIC + 'look-' + t.id + '.webp';
    if (!has(src)) throw new Error(src + ' is missing (run node scripts/render-alt-visuals.js looks)');
    const [w, h] = imgSize(src);
    return `<li class="pg-lk-t${t.cut ? ' is-cut' : ''}" style="left:${pct(t.x, 400)};top:${pct(t.y, 500)};width:${pct(t.w, 400)};height:${pct(t.h, 500)}"><a href="../${t.href}"><img src="../${src}" width="${w}" height="${h}" alt="${esc(t.cut ? 'The same photo with the woman cut out by the background remover: ' + t.name.replace('Cut out, ', 'on ') : 'The same photo with the ' + t.name + ' look')}" loading="lazy" decoding="async">${t.ui ? altChip(t.ui, { title: 'Search looks' }) : ''}<span class="pg-lk-name">${esc(t.name)}</span></a></li>`;
  });
  return `<section class="pg-sec pg-lk-sec" aria-labelledby="pg-lk-title">
          <div class="pg-lk-grid">
            <div class="pg-lk-copy">
              <p class="k-label">Recipes and looks</p>
              <h2 class="k-title pg-h2" id="pg-lk-title">${esc(c.looksTitle)}</h2>
              <p class="k-lead">Each tile is the same photo, graded with a different look from the app’s Filters panel, or with the woman cut out by the background remover and set on a new background. Nothing was retouched by hand.</p>
              <ul class="pg-lk-list">
                <li><b>30 looks</b> for portraits, scenes and products, each with a strength slider</li>
                <li><b>Recipes</b>: save your steps once, run them on a whole folder</li>
                <li><b>Cut-outs</b> with soft edges for hair, on any colour, gradient or photo</li>
              </ul>
              <p class="pg-lk-cta"><a class="btn btn-ghost" href="../batch-edit/">Recipes and batch editing</a> <a class="btn btn-ghost" href="../recipes/">See every recipe</a></p>
              <p class="pg-alt-cap">Photo: JustEdit campaign library (CC0). Looks rendered by the app’s own effect engine.</p>
            </div>
            <ul class="pg-lk" aria-label="One photo in nine looks">
              ${tiles.join('\n              ')}
            </ul>
          </div>
        </section>`;
}
/* Lazy videos in the showcase sections: the poster is set 400 px before a video comes on screen, the video plays only while at
   least 35% is visible and pauses otherwise. Reduced motion, Save-Data or no IntersectionObserver: posters only, and a Play
   button (Expert clips) starts one. */
const ALT_LZ_JS = `<script>(function(){var vs=[].slice.call(document.querySelectorAll('[data-lz-video]'));if(!vs.length)return;var io='IntersectionObserver' in window,still=!io||matchMedia('(prefers-reduced-motion: reduce)').matches||!!(navigator.connection&&navigator.connection.saveData);function poster(v){if(!v.getAttribute('poster'))v.setAttribute('poster',v.getAttribute('data-poster'))}function play(v){var q=v.play();if(q&&q.catch)q.catch(function(){})}vs.forEach(function(v){var b=v.parentNode.querySelector('[data-lz-btn]');if(b&&still){b.hidden=false;b.addEventListener('click',function(){b.hidden=true;play(v)})}});if(!io){vs.forEach(poster);return}var near=new IntersectionObserver(function(x){x.forEach(function(i){if(i.isIntersecting){poster(i.target);near.unobserve(i.target)}})},{rootMargin:'400px 0px'});vs.forEach(function(v){near.observe(v)});if(still)return;var on=new IntersectionObserver(function(x){x.forEach(function(i){if(i.isIntersecting)play(i.target);else i.target.pause()})},{threshold:0.35});vs.forEach(function(v){on.observe(v)})})();</script>`;

function comparePage(site, c) {
  const parent = site.get(c.parent);
  const url = SITE + c.url;
  const trail = [['Home', '../', SITE], [parent.title, '../' + parent.url, SITE + parent.url], [c.title, './', url]];
  const clip = clipFor(c);
  const can = site.items(c.can);
  const others = (c.related || []).map((r) => site.comparisons.find((o) => o.id === r)).filter(Boolean);
  const date = c.updated;
  const them = esc(c.competitor);
  const app = {
    '@type': 'SoftwareApplication', '@id': url + '#app', name: 'JustEdit', url: SITE, description: c.answer,
    applicationCategory: c.parent === 'pdf' ? 'BusinessApplication' : 'DesignApplication', operatingSystem: 'Any (web browser)',
    browserRequirements: 'A current version of Chrome, Edge, Safari or Firefox', isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: c.table.map((r) => r[0] + ': ' + r[1]),
  };
  const page = {
    '@type': 'WebPage', '@id': url, url, name: plain(c.metaTitle), description: c.description, inLanguage: 'en', dateModified: date,
    isPartOf: { '@type': 'WebSite', name: 'JustEdit', url: SITE }, about: { '@id': url + '#app' },
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#pg-title', '.pg-answer'] },
  };
  const howto = {
    '@type': 'HowTo', name: c.switchTitle.replace(/\?$/, ''), tool: { '@type': 'HowToTool', name: 'A current web browser' },
    step: c.switch.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: stepName(s), text: s, url: url + '#pg-step-' + (i + 1) })),
  };
  const second = c.secondary ? `<a class="btn btn-ghost btn-lg" href="../${c.secondary.href}">${esc(c.secondary.label)}</a>` : '';
  const hero = `<section class="pg-hero k-hero k-hue--photo k-texture pg-hero-feat pg-alt-hero" aria-labelledby="pg-title">
          <div class="pg-hero-grid">
            <div class="pg-hero-copy">
              <p class="k-label pg-eyebrow">${esc(c.title)} · Updated <time datetime="${date}">${esc(c.checked)}</time></p>
              <h1 class="k-display" id="pg-title">${headline(c.headline)}</h1>
              <p class="pg-answer">${esc(c.answer)}</p>
              <div class="k-actions hp-cta">
              ${launchEl(c, 'btn btn-gold btn-lg', '../', esc(c.launchLabel) + svg('arrow'))}
              ${second}
            </div>
              <ul class="k-trust pg-kicker"><li>${svg('check')}Free</li><li>${svg('check')}No sign-up</li><li>${svg('check')}Works offline. Your bills, IDs, and photos never leave your device.</li></ul>
            </div>
            ${altClipHTML(c, clip)}
          </div>
        </section>`;
  const table = `<section class="pg-sec pg-cmp" aria-labelledby="pg-cmp-title">
          ${sectionHead('pg-cmp-title', 'Compared', c.tableTitle, `Updated <time datetime="${date}">${esc(c.checked)}</time>. What each one offers, side by side.`)}
          <div class="k-card pg-cmp-card">
            <table class="pg-cmp-table">
              <caption class="sr-only">JustEdit and ${them} compared, checked ${esc(c.checked)}</caption>
              <thead><tr><th scope="col">What matters</th><th scope="col" class="pg-cmp-us">JustEdit</th><th scope="col">${them}</th></tr></thead>
              <tbody>
              ${c.table.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td class="pg-cmp-us" data-l="JustEdit">${esc(r[1])}</td><td data-l="${them}">${esc(r[2])}</td></tr>`).join('\n              ')}
              </tbody>
            </table>
            <p class="pg-cmp-note">Checked in ${esc(c.checked)} against ${them}’s own public pages, which change often: check them before you decide. Prices are left out because they differ by country and change.</p>
          </div>
        </section>`;
  const canHTML = `<section class="pg-sec pg-cat pg-alt-can" aria-labelledby="pg-can-title" data-gg="studios">
          ${sectionHead('pg-can-title', 'What you can do', c.canTitle, esc(c.canLine || ''))}
          <ul class="pg-pgrid">
            ${can.map((it, k) => pcard(site, it, '../', k)).join('\n            ')}
          </ul>
        </section>`;
  const better = `<section class="pg-sec pg-alt-better" aria-labelledby="pg-better-title">
          ${sectionHead('pg-better-title', 'Fair to say', 'When is ' + c.competitor + ' the better choice?', 'JustEdit is not for everyone. ' + them + ' is the better pick if:')}
          <ul class="k-grid pg-bal pg-does-list" data-n="${c.better.length}" style="--k-min:250px">
            ${c.better.map((d, i) => `<li class="k-card"><span class="${icn(i)}" aria-hidden="true">${svg('info')}</span><p>${esc(d)}</p></li>`).join('\n            ')}
          </ul>
        </section>`;
  const flow = flowHTML(c.switch, true).replace('How it works', 'Switching').replace('How does it work?', esc(c.switchTitle));
  const more = others.length ? `<section class="pg-sec pg-rel" aria-labelledby="pg-rel-title">
          ${sectionHead('pg-rel-title', 'More comparisons', 'Looking for another alternative?', '')}
          <ul class="k-related pg-bal pg-related" data-n="${others.length + 1}">
            ${others.map((o, i) => `<li><a class="k-card" href="../${o.url}"><span class="${icn(i)}" aria-hidden="true">${svg(o.icon)}</span><h3>${esc(o.title)}</h3><p>${esc(o.tagline)}</p><svg class="k-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></li>`).join('\n            ')}
            ${relatedCard(parent, '../', others.length)}
          </ul>
          <p class="pg-also pg-alt-tm">${esc(c.trademark)} Product names are used only to describe and compare.</p>
        </section>` : `<p class="pg-also pg-alt-tm">${esc(c.trademark)}</p>`;
  const html = head(site, c, [page, app, howto, crumbsLD(trail), faqLD(c)]) + `        ${crumbs(trail)}
        ${hero}
        ${table}
        ${altExpertHTML(site, c)}
        ${altShowcaseHTML(site, c)}
        ${altMakersHTML(site, c)}
        ${altLooksHTML(site, c)}
        ${canHTML}
        ${better}
        ${flow}
        ${privacyHTML(site, c, '')}
        ${faqHTML(c)}
        ${more}
        ${closeHTML(c, null, c.tagline + '. Free, in your browser, on this device.')}` + tail(site, c, clip);
  return html.replace('<link rel="stylesheet" href="../assets/css/le-footer.css">', '<link rel="stylesheet" href="../assets/css/le-footer.css">\n<link rel="stylesheet" href="../assets/css/compare.css">');
}

/* ---------- Shared files: app.js block, homepage lists, llms.txt ---------- */
function replaceBlock(text, begin, end, body, file) {
  const a = text.indexOf(begin), b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error(file + ': markers ' + begin + ' … ' + end + ' not found');
  return text.slice(0, a + begin.length) + body + text.slice(b);
}

function appIndex(site) {
  const hubs = site.hubs.map((h) => [h.title, h.url, h.tagline, h.icon]);
  const pages = site.features.map((f) => [f.title, f.url, f.tagline, (f.keywords || []).join(' '), picFor(site, f) || '']);
  /* Entries of kind tool that live in site.json (quick makers, studio tools, guides) are not in scripts/build.js TOOLS; search finds them too. */
  const built = new Set(site.tools.map((t) => t.slug + '/'));
  site.entries.filter((e) => e.kind === 'tool' && site.visible(e) && e.launch && !built.has(e.launch)).forEach((e) => pages.push([e.title, e.launch, e.tagline, (e.keywords || []).join(' '), picFor(site, e) || '']));
  site.comparisons.forEach((c) => pages.push([c.title, c.url, c.tagline, (c.keywords || []).join(' '), c.clip && has('assets/photos/pages/clips/clip-' + c.clip + '.webp') ? 'assets/photos/pages/clips/clip-' + c.clip + '.webp' : '']));
  /* The page list is long (one row per feature page and maker), so it is a data file the header search fetches the first time
     it opens; only the short hub list rides in app.js, which every page loads. */
  searchPages = pages;
  return '\n  var HUBS = ' + JSON.stringify(hubs) + ';\n  var PAGES = [];   /* filled from assets/data/search.json when the search first opens */\n  ';
}
let searchPages = [];

function homeHubs(site) {
  return '\n            ' + site.hubs.map((h) => hubCard(h, '')).join('\n            ') + '\n          ';
}
function homeFootHubs(site) {
  return '\n              ' + site.hubs.map((h) => `<a href="${h.url}">${esc(h.title)}</a>`).join('\n              ') + '\n            ';
}

function llms(site) {
  /* One line per page: the link, what it is, the answer-first summary, and for features what it does, so an agent or answer
     engine can pick the right page without fetching it. */
  const clean = (t) => String(t).replace(/\s+/g, ' ').trim();
  const lines = ['## Find by need', ''];
  site.hubs.forEach((h) => {
    lines.push(`- [${h.title}](${SITE}${h.url}): ${h.tagline}. ${clean(h.summary)}`);
  });
  lines.push('', '## Features', '');
  site.features.forEach((f) => lines.push(`- [${f.title}](${SITE}${f.url}): ${f.tagline}.${f.status === 'beta' ? ' (Beta)' : ''} ${clean(f.summary)} Does: ${f.does.map((d) => clean(d).replace(/\.$/, '')).join('; ')}.`));
  if (site.comparisons.length) {
    lines.push('', '## Compared with other tools', '');
    site.comparisons.forEach((c) => lines.push(`- [${c.title}](${SITE}${c.url}): ${c.tagline}. ${clean(c.answer)} Checked ${c.checked}.`));
  }
  return lines.join('\n') + '\n\n';
}
function patchLlms(site) {
  const file = path.join(ROOT, 'llms.txt');
  if (!fs.existsSync(file)) return;
  let t = fs.readFileSync(file, 'utf8');
  t = t.replace(/\r\n/g, '\n').replace(/## Find by need\n[\s\S]*?(?=## Optional)/, '');   /* a Windows checkout may hold CRLF */
  const body = llms(site);
  t = t.includes('## Optional') ? t.replace('## Optional', body + '## Optional') : t + '\n' + body;
  write(file, t);
}

/* The page's tool category for the muted category accent (docs/UI-CRAFT.md rule 6; tokens --cat-* in app.css):
   photo and the expert photo tools are photo, PDF pages are pdf, file-type changers are convert, the rest are utilities. */
const CONVERT_IDS = /(^|-)to-(pdf|word|excel|ppt|jpg|png|webp)$|^(word|pdf|image)-to-|^convert/;
function catOf(e) {
  const ps = [].concat(e.id, e.parents || []);
  if (CONVERT_IDS.test(e.id)) return 'convert';
  if (ps.includes('pdf')) return 'pdf';
  if (ps.includes('photo') || ps.includes('expert')) return 'photo';
  if (e.kind === 'feature') return 'util';
  return '';
}

/* An entry with "redirect" (an https address) keeps its folder as a small page that sends people on, so old links and
   bookmarks keep working, and every link the generated pages make to it goes straight to the new address.
   agent-mode/ -> https://agents.justedit.io/ (owner, Dec 2026). The sitemap leaves such a page out (scripts/build.js). */
function redirectPage(e) {
  const to = esc(e.redirect);
  const shown = esc(e.redirect.replace(/^https:\/\//, '').replace(/\/$/, ''));
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<title>' + esc(plain(e.title)) + ' has moved | JustEdit</title>\n' +
    '<meta name="description" content="' + esc(plain(e.title)) + ' now lives at ' + shown + '. This page sends you there; if nothing happens, use the link on this page.">\n' + MARK + '\n' +
    '<meta name="robots" content="noindex">\n<link rel="canonical" href="' + to + '">\n' +
    '<meta http-equiv="refresh" content="0; url=' + to + '">\n' +
    '<script>location.replace(' + JSON.stringify(e.redirect) + ' + location.hash)</script>\n' +
    '<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box;color:#1a1a1a;background:#fafafa}a{color:#0b57d0}</style>\n' +
    '</head>\n<body>\n<div class="moved">\n<h1>' + esc(plain(e.title)) + ' has moved</h1>\n' +
    '<p>It is now at <a href="' + to + '">' + shown + '</a>.</p>\n</div>\n</body>\n</html>\n';   /* no <main> or <footer>: the site footer pass leaves it alone */
}
function movedLinks(site, html) {
  site.pages.filter((e) => e.redirect).forEach((e) => {
    const u = e.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp('href="(?:\\.\\./)*' + u + '"', 'g'), 'href="' + esc(e.redirect) + '"');
  });
  return html;
}

function write(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}

/* Top-level folders holding a generated page that site.json no longer asks for. */
function stale(site) {
  const keep = new Set(site.pages.concat(site.comparisons).map((e) => e.url.replace(/\/$/, '')));
  return fs.readdirSync(ROOT).filter((d) => {
    const f = path.join(ROOT, d, 'index.html');
    return !keep.has(d) && fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(MARK);
  });
}

/* ---------- The site footer, shared by every page (scripts/partials/site-footer.html) ----------
   The partial is cut from the homepage. It is written between "site footer" markers on every page that has a footer, with {{R}}
   replaced by the path to the site root ("" for the homepage, "../" one level down, "/" for 404.html) and the hub list filled
   in. A page without markers has its <footer> replaced (a page with no footer gets one before </main>). le-footer.css goes after
   the head's last stylesheet and le-footer.js (deferred; the sky photo and the pets load only when the footer comes near)
   before </body>. The app shells and special pages keep their own footer: studio/, pdf-studio/, convert-to-pdf/, embed/. */
const FOOT_BEGIN = '<!-- BEGIN site footer -->';
const FOOT_END = '<!-- END site footer -->';
const FOOT_SKIP = new Set(['studio', 'pdf-studio', 'convert-to-pdf', 'embed']);
const FOOT_ADD = new Set(['recipes']); /* no footer of its own yet */

function footerPartial(site, R) {
  let t = fs.readFileSync(path.join(__dirname, 'partials/site-footer.html'), 'utf8').replace(/\r\n/g, '\n');
  const at = t.indexOf('<footer');
  if (at < 0) throw new Error('scripts/partials/site-footer.html: no <footer>');
  t = t.slice(at).replace(/\s+$/, '');
  /* the footer no longer lists the hubs (they are in the header menu and on the homepage); fill the list only if a partial has one */
  if (t.includes('<!-- BEGIN foot hubs -->')) t = replaceBlock(t, '<!-- BEGIN foot hubs -->', '<!-- END foot hubs -->', '\n              ' + site.hubs.map((h) => `<a href="{{R}}${h.url}">${esc(h.title)}</a>`).join('\n              ') + '\n            ', 'site-footer.html');
  return t.replace(/\{\{R\}\}/g, R);
}

/* Every page that carries the footer: [file, R]. */
function footerTargets(site) {
  const out = [['index.html', ''], ['404.html', '/']];
  const gen = new Set(site.pages.concat(site.comparisons).map((e) => e.url.replace(/\/$/, '')));
  for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (!d.isDirectory() || FOOT_SKIP.has(d.name)) continue;
    const file = d.name + '/index.html';
    if (!fs.existsSync(path.join(ROOT, file))) continue;
    if (gen.has(d.name) || FOOT_ADD.has(d.name) || /<footer\b/.test(fs.readFileSync(path.join(ROOT, file), 'utf8')) && !/^(assets|docs|examples|labs|agent-kit|infra|node_modules|scripts|tests|tools\/le-cli)$/.test(d.name)) out.push([file, '../']);
  }
  return out;
}

function applySiteFooter(site) {
  const changed = [];
  for (const [file, R] of footerTargets(site)) {
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs)) continue;
    let t = fs.readFileSync(abs, 'utf8');
    const crlf = t.includes('\r\n');
    if (crlf) t = t.replace(/\r\n/g, '\n');
    const block = footerPartial(site, R);
    if (t.includes(FOOT_BEGIN)) t = replaceBlock(t, FOOT_BEGIN, FOOT_END, '\n        ' + block + '\n        ', file);
    else if (/<footer\b/.test(t)) t = t.replace(/<footer\b[\s\S]*?<\/footer>/, () => FOOT_BEGIN + '\n        ' + block + '\n        ' + FOOT_END);
    else if (t.includes('</main>')) t = t.replace('</main>', () => FOOT_BEGIN + '\n        ' + block + '\n        ' + FOOT_END + '\n</main>');
    else continue;
    const head = t.indexOf('</head>');
    if (!/le-footer\.css/.test(t) && head > 0) {
      const re = /<link rel="stylesheet"[^>]*>/g; let m, last = null;
      while ((m = re.exec(t)) && m.index < head) last = m;
      const tag = `<link rel="stylesheet" href="${R}assets/css/le-footer.css">`;
      t = last ? t.slice(0, last.index + last[0].length) + '\n' + tag + t.slice(last.index + last[0].length) : t.slice(0, head) + tag + '\n' + t.slice(head);
    }
    if (!/le-footer\.js/.test(t)) t = t.replace('</body>', () => `<script src="${R}assets/js/le-footer.js" defer></script>\n</body>`);
    if (write(abs, crlf ? t.replace(/\n/g, '\r\n') : t)) changed.push(file);
  }
  return changed;
}

function build(opts) {
  opts = opts || {};
  const site = load();
  const changed = [];
  for (const e of site.pages) {
    let html = e.redirect ? redirectPage(e) : e.kind === 'feature' ? featurePage(site, e) : hubPage(site, e);
    const cat = catOf(e);
    if (cat && !e.redirect) html = html.replace(/<body class="([^"]*)">/, '<body class="$1" data-cat="' + cat + '">');
    /* A handmade page (site.json "handmade": true) keeps its own file: its entry still feeds menus, search and sitemaps. */
    if (e.handmade) continue;
    if (write(path.join(ROOT, e.url, 'index.html'), movedLinks(site, html))) changed.push(e.url);
  }
  for (const c of site.comparisons) {
    if (write(path.join(ROOT, c.url, 'index.html'), movedLinks(site, comparePage(site, c)))) changed.push(c.url);
  }
  for (const d of stale(site)) {
    fs.rmSync(path.join(ROOT, d), { recursive: true, force: true });
    changed.push(d + '/ (removed)');
  }
  const appFile = path.join(ROOT, 'assets/js/app.js');
  const app = fs.readFileSync(appFile, 'utf8');
  if (write(appFile, replaceBlock(app, '/* BEGIN site index */', '/* END site index */', appIndex(site), 'app.js'))) changed.push('assets/js/app.js');
  if (write(path.join(ROOT, 'assets/data/search.json'), JSON.stringify(searchPages))) changed.push('assets/data/search.json');
  const homeFile = path.join(ROOT, 'index.html');
  let home = fs.readFileSync(homeFile, 'utf8');
  /* keep one kind of line ending (a Windows checkout has CRLF): mixed endings made the footer step rewrite the file on every run */
  const homeCrlf = home.includes('\r\n');
  home = home.replace(/\r\n/g, '\n');
  home = replaceBlock(home, '<!-- BEGIN hubs -->', '<!-- END hubs -->', homeHubs(site), 'index.html');
  if (home.includes('<!-- BEGIN foot hubs -->')) home = replaceBlock(home, '<!-- BEGIN foot hubs -->', '<!-- END foot hubs -->', homeFootHubs(site), 'index.html');
  if (homeCrlf) home = home.replace(/\n/g, '\r\n');
  if (write(homeFile, home)) changed.push('index.html');
  changed.push(...applySiteFooter(site).map((f) => f + ' (footer)'));
  /* docs/AGENT-SETUP.md is generated from le-agent-setup.js (tests/agent-setup checks it matches) */
  if (write(path.join(ROOT, 'docs/AGENT-SETUP.md'), AGENT_SETUP.markdown() + '\n')) changed.push('docs/AGENT-SETUP.md');
  patchLlms(site);
  patchSitemap(site);
  if (!opts.quiet) console.log(`Pages: ${site.hubs.length} hubs, ${site.features.length} feature pages, ${site.comparisons.length} comparison pages${changed.length ? '; changed ' + changed.join(', ') : '; nothing changed'}.`);
  return { site, changed };
}

/* Feature pages are small and one tap from a hub, so they are left out of the offline precache; the hubs are precached.
   Their pictures, clips and social cards live in assets/photos/pages/ and assets/media/pages/, which build.js never precaches.
   site.json is build input only. */
let skipCache = null;
function notPrecached(file) {
  if (file === 'assets/data/site.json') return true;
  if (!skipCache) {
    try {
      const raw = JSON.parse(fs.readFileSync(DATA, 'utf8'));
      skipCache = new Set(raw.entries.filter((e) => e.kind === 'feature' && e.url).concat(raw.comparisons || []).map((e) => e.url + 'index.html'));
    } catch (err) { skipCache = new Set(); }
  }
  return skipCache.has(file);
}

/* sitemap.xml (written by scripts/build.js) gets each generated page's real lastmod from its "updated" date.
   build.js runs this module again after writing the sitemap, so the dates hold after a full build. */
function patchSitemap(site) {
  const file = path.join(ROOT, 'sitemap.xml');
  if (!fs.existsSync(file)) return false;
  const when = new Map(site.pages.concat(site.comparisons).map((e) => [SITE + e.url, e.updated]));
  const t = fs.readFileSync(file, 'utf8');
  const out = t.replace(/<url><loc>([^<]+)<\/loc><lastmod>[^<]*<\/lastmod>/g, (m, loc) => when.has(loc) ? `<url><loc>${loc}</loc><lastmod>${when.get(loc)}</lastmod>` : m);
  return write(file, out);
}

module.exports = { build, load, notPrecached, llms, patchLlms, MARK, VISIBLE, footerPartial };

if (require.main === module) build();

#!/usr/bin/env node
/* The published format and agent guides as web pages: /docs/ and one page per guide at /docs/<slug>/.

     node scripts/build-docs.js           writes docs/index.html and docs/<slug>/index.html
     node scripts/build-docs.js --check   fails if a page is missing or out of date, writes nothing

   The source of each page is the Markdown file that is already published at its repository path (docs/FORMAT-*.md and the
   agent guides; scripts/deploy.sh PUBLIC_DOCS). Those .md files stay where they are, so agents, llms.txt and old links keep
   working; each page links its .md and offers it as a download. Only the guides listed in DOCS below are turned into pages:
   never a private note (HANDOVER, HANDOFF, DEPLOY, ROADMAP and the rest of docs/ stay private).

   Markdown is rendered with the vendored marked (assets/vendor/marked.umd.js). Raw HTML in a guide is shown as text, never
   run; links may only be site paths, anchors, https or mailto. scripts/build.js calls build() so a full build keeps the
   pages and the sitemap in step. Generated pages carry MARK; a page this script did not write is never touched. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const SITE = 'https://justedit.io/';
const MARK = '<meta name="generator" content="JustEdit build-docs">';
const PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';

const GROUPS = [
  { id: 'formats', title: 'Formats', blurb: 'The open file formats JustEdit reads and writes. Plain JSON that a person, a script or an AI agent can write by hand.' },
  { id: 'agents', title: 'For AI agents', blurb: 'How coding agents and scripts drive JustEdit: in the open browser tab, on the command line, over MCP and in CI.' }
];

/* One entry per published guide. brief: the copyable text for an agent (plain text, kept short). */
const DOCS = [
  {
    slug: 'format-design', file: 'FORMAT-DESIGN.md', group: 'formats', title: 'Design file format', ext: '.jedesign.json',
    summary: 'One design as one plain JSON file: pages, layers, text, images, shapes and colours. Every layer opens as editable in the studio.',
    brief: [
      'JustEdit design file (.jedesign.json): one design as plain JSON. Data only; nothing in it runs.',
      'Full spec: https://justedit.io/docs/FORMAT-DESIGN.md  JSON Schema: https://justedit.io/schema/design-1.json',
      '',
      'Smallest useful file:',
      '{ "format": "justedit-design", "version": 1, "pages": [{ "width": 1080, "height": 1080, "background": "#F6F1E7",',
      '  "layers": [{ "id": "title", "type": "text", "text": "Hello, world", "size": 128, "x": "center", "y": "center", "w": "84%" }] }] }',
      '',
      'Rules:',
      '- "format" is "justedit-design", "version" is 1; each page has width, height and a layers list.',
      '- Give every layer a short readable "id" ("title", "hero-photo") so later edits can name it.',
      '- Leave "h" out on text: it is measured from the wrapped text.',
      '- Use only fonts, icons, shapes and recipes from the catalog (justedit catalog fonts|icons|shapes|recipes).',
      '- Never put HTML, script or javascript: in any string. Files that do are refused.',
      '',
      'Check it with the CLI (npx -y @withevergrow/justedit):',
      '  justedit validate poster.jedesign.json   refuses unsafe or malformed files with { path, message }',
      '  justedit check poster.jedesign.json      overflow, off-page layers, contrast, missing images; exit 1 on problems',
      '  justedit render poster.jedesign.json -o poster.png'
    ]
  },
  {
    slug: 'format-workflow', file: 'FORMAT-WORKFLOW.md', group: 'formats', title: 'Recipe format', ext: '.jerecipe',
    summary: 'A photo look as a small file: a named, ordered list of edits and a default strength. Share it, import it, run it on many photos.',
    brief: [
      'JustEdit recipe (.jerecipe): a named, ordered list of photo edits plus a default strength. JSON data only; nothing in it runs.',
      'Full spec: https://justedit.io/docs/FORMAT-WORKFLOW.md',
      '',
      'Smallest valid file:',
      '{ "format": "justedit-recipe", "version": "1.0", "steps": [{ "operation": "contrast", "parameters": { "value": 15 } }] }',
      '',
      'Rules:',
      '- "format" is "justedit-recipe". "version" is "1.1" if you use fade, clarity or split-tone, else "1.0".',
      '- 1 to 40 steps, run top to bottom. One operation per step, only the operation and parameter names in the spec.',
      '- Every number is a JSON number (not a string) inside its range. An out-of-range value refuses the whole file.',
      '- Strength: parameters[0].default, 0 to 100. Keep looks subtle at 100 and set 70 to 85.',
      '- No HTML, script or web addresses in any string.',
      '',
      'Check it:',
      '- Open https://justedit.io/recipes/studio/ and paste the JSON into Import a recipe. Errors name the step and the field.',
      '- Built-in recipes run headless with the CLI: justedit catalog recipes, then justedit batch photo.jpg --recipe <id> -o out/'
    ]
  },
  {
    slug: 'format-pdf-workflow', file: 'FORMAT-PDF-WORKFLOW.md', group: 'formats', title: 'PDF workflow format', ext: '.jeflow',
    summary: 'A PDF job as a small file: combine, number the pages, watermark, shrink and lock, in order. Never holds a password.',
    brief: [
      'JustEdit PDF workflow (.jeflow): a named, ordered list of steps that run on one or more PDFs. JSON data only; nothing in it runs.',
      'Full spec: https://justedit.io/docs/FORMAT-PDF-WORKFLOW.md',
      '',
      'Smallest valid file:',
      '{ "format": "justedit-flow", "version": "1.0", "steps": [{ "operation": "page-numbers" }] }',
      '',
      'Rules:',
      '- "format" is "justedit-flow", "version" is "1.0". 1 to 30 steps, run top to bottom.',
      '- One operation per step, only the operations and parameter names in the spec. Numbers and booleans as JSON, not strings.',
      '- Put merge or bundle first when the result should be one file, compress after steps that draw on the page, protect last.',
      '- Never include a password: write { "operation": "protect" } and the person types it when they run the workflow.',
      '',
      'Check it:',
      '- Open https://justedit.io/pdf-studio/ > Office kit > Saved workflows > Import. Errors name the step and the field.',
      '- Single PDF jobs run headless with the CLI: justedit pdf merge|split|rotate|compress|watermark|protect ... -o out.pdf'
    ]
  },
  {
    slug: 'format-brand', file: 'FORMAT-BRAND.md', group: 'formats', title: 'Brand file format', ext: '.jebrand.json',
    summary: 'A brand as plain JSON: colours with roles, fonts by role, logos, spacing and tone. Designs are checked against it.',
    brief: [
      'JustEdit brand file (brand.jebrand.json): colours with roles, fonts by role, logos, spacing and tone. Data only; nothing in it runs.',
      'Full spec: https://justedit.io/docs/FORMAT-BRAND.md  JSON Schema: https://justedit.io/schema/brand-1.json',
      '',
      'Smallest useful file:',
      '{ "format": "justedit-brand", "version": 1, "name": "Harbour Bakery",',
      '  "colors": [{ "role": "primary", "value": "#14213D" }, { "role": "background", "value": "#FFF8EC" }, { "role": "text", "value": "#1C1917" }],',
      '  "fonts": { "heading": "Anton", "body": "Inter" } }',
      '',
      'Rules:',
      '- Colours are solid colours. Fonts are family names from the font list (justedit catalog fonts).',
      '- Logos are a path next to the brand file or an embedded PNG, JPEG, WebP or GIF (no SVG, no web addresses, no "..").',
      '- No markup or javascript: in any text. The whole file is at most 2 MB.',
      '- A design follows the brand with "brand": "brand.jebrand.json" at its top level.',
      '',
      'Check it with the CLI (npx -y @withevergrow/justedit):',
      '  justedit brand show brand.jebrand.json                        checks the brand file, prints what it asks for',
      '  justedit check poster.jedesign.json --brand brand.jebrand.json',
      '  justedit brand check poster.jedesign.json --fix              applies every fix in one batch'
    ]
  },
  {
    slug: 'agent-guide', file: 'AGENT-GUIDE.md', group: 'agents', title: 'Agent guide',
    summary: 'For agents that drive a browser: edit a design live in the open studio tab while the person watches, pauses and undoes.',
    brief: [
      'JustEdit agent guide: edit a design live in the person\'s open studio tab (window.LEAgent).',
      'Read the whole guide once: https://justedit.io/docs/AGENT-GUIDE.md  Then LEAgent.help() inside the page is enough.',
      'Start with LEAgent.begin({ name, task }), read LEAgent.state(), change with LEAgent.apply([...]), check with LEAgent.check(), finish with LEAgent.end({ summary }).'
    ]
  },
  {
    slug: 'agent-setup', file: 'AGENT-SETUP.md', group: 'agents', title: 'Connect your agent',
    summary: 'The MCP config or command for Claude Code, Codex, Cursor, Gemini CLI, Copilot and more: where it goes and how to check it.',
    brief: [
      'Connect an agent to JustEdit: the MCP config for each agent, where it goes and how to check it.',
      'Raw guide: https://justedit.io/docs/AGENT-SETUP.md',
      'Every setup runs: npx -y @withevergrow/justedit mcp   (Node 20+ and Chrome, Edge, Chromium or Brave). Check with: npx -y @withevergrow/justedit doctor'
    ]
  },
  {
    slug: 'agent-cli', file: 'AGENT-CLI.md', group: 'agents', title: 'Command line and MCP',
    summary: 'The fast path: make and fix designs with the justedit command, the MCP server or a local API. The real engine, headless, on this machine.',
    brief: [
      'JustEdit command line, MCP server and local API: the real engine in a headless browser on this machine. Nothing is uploaded.',
      'Raw guide: https://justedit.io/docs/AGENT-CLI.md',
      'Install: npm install -g @withevergrow/justedit (or npx -y @withevergrow/justedit). The loop: write, justedit check, justedit render, justedit apply a fix.'
    ]
  },
  {
    slug: 'design-as-code', file: 'DESIGN-AS-CODE.md', group: 'agents', title: 'Design as code',
    summary: 'Keep designs in a repository like source: build them with a small builder, check them in CI, review changes layer by layer.',
    brief: [
      'Design as code: write designs with a small builder or as .jedesign.json, build pictures headlessly, review changes by layer, fail a pull request on problems.',
      'Raw guide: https://justedit.io/docs/DESIGN-AS-CODE.md',
      'justedit build poster.design.js -o out/   justedit check poster.jedesign.json [--brand brand.jebrand.json]   justedit diff old.jedesign.json new.jedesign.json'
    ]
  }
];
const BY_FILE = new Map(DOCS.map((d) => [d.file, d]));

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const svg = (d, cls) => `<svg${cls ? ' class="' + cls + '"' : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const ICONS = {
  file: '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3.5" r="1"/><circle cx="9.5" cy="13" r="1.2"/><circle cx="14.5" cy="13" r="1.2"/><path d="M9.5 16.5h5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
};
const icon = (name, cls) => svg(ICONS[name] || ICONS.file, cls);

/* ---------- Markdown ---------- */
/* GitHub's heading ids, so links written for GitHub (#claude-code) work here too. */
function slugger() {
  const seen = new Map();
  return (text) => {
    let base = String(text).toLowerCase().trim().replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N}\- _]/gu, '').replace(/ /g, '-') || 'section';
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? base + '-' + n : base;
  };
}
const plainText = (tokens) => (tokens || []).map((t) => (t.tokens ? plainText(t.tokens) : t.type === 'codespan' ? t.text : t.text || '')).join('');
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/* A link target from a guide: another published guide becomes its page; a site path is made relative; anything that is not
   https, mailto, an anchor or a plain path is dropped (the text stays). */
function linkTarget(href, R) {
  const h = String(href || '').trim();
  if (/^#/.test(h)) return h;
  if (/^(https:|mailto:)/i.test(h)) return h;
  if (/^http:/i.test(h)) return h.replace(/^http:/i, 'https:');
  if (/^[a-z][a-z0-9+.-]*:/i.test(h) || /^\/\//.test(h)) return null;
  const [p, hash] = h.split('#');
  const name = p.replace(/^(\.\.\/|\.\/|\/)+/, '').replace(/^docs\//, '');
  if (BY_FILE.has(name)) return R + 'docs/' + BY_FILE.get(name).slug + '/' + (hash ? '#' + hash : '');
  return R + p.replace(/^(\.\.\/|\.\/|\/)+/, '') + (hash ? '#' + hash : '');
}

function render(md, R) {
  const { Marked } = require('../assets/vendor/marked.umd.js');
  const toc = [];
  const idOf = slugger();
  let title = '';
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(t) {
        const text = plainText(t.tokens);
        if (t.depth === 1) { if (!title) title = unesc(text); return ''; }
        const id = idOf(unesc(text));
        const inner = this.parser.parseInline(t.tokens);
        if (t.depth <= 3) toc.push({ id, depth: t.depth, html: inner.replace(/<a\b[^>]*>|<\/a>/g, '') });
        return `<h${t.depth} id="${esc(id)}" class="dp-h">${inner}<a class="dp-anchor" href="#${esc(id)}"><span class="dp-vh">Link to this section</span>${icon('link')}</a></h${t.depth}>\n`;
      },
      code(t) {
        const lang = String(t.lang || '').split(/\s/)[0].replace(/[^\w+-]/g, '');
        return `<div class="dp-code">
<div class="dp-code-bar"><span>${esc(lang ? lang.toUpperCase() : 'Text')}</span><button type="button" class="dp-copy" data-dp-copy>${icon('copy', 'dp-i-copy')}${icon('check', 'dp-i-done')}<span>Copy</span></button></div>
<pre tabindex="0"><code${lang ? ' class="language-' + esc(lang) + '"' : ''}>${esc(t.text)}</code></pre>
</div>\n`;
      },
      html(t) { return esc(t.text); },
      table(t) {
        const cell = (c, tag) => `<${tag}${c.align ? ' style="text-align:' + c.align + '"' : ''}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        return `<div class="dp-table" tabindex="0"><table>\n<thead><tr>${t.header.map((c) => cell(c, 'th')).join('')}</tr></thead>\n<tbody>${t.rows.map((r) => '<tr>' + r.map((c) => cell(c, 'td')).join('') + '</tr>').join('\n')}</tbody>\n</table></div>\n`;
      },
      link(t) {
        const inner = this.parser.parseInline(t.tokens);
        const to = linkTarget(t.href, R);
        if (!to) return inner;
        return `<a href="${esc(to)}"${/^https:/i.test(to) ? ' rel="noopener"' : ''}>${inner}</a>`;
      },
      image(t) {   /* guides link pictures by path; on the page they are plain links (nothing is loaded from a guide) */
        const to = linkTarget(t.href, R);
        return to ? `<a href="${esc(to)}">${esc(t.text || 'Picture')}</a>` : esc(t.text || '');
      }
    }
  });
  const html = marked.parse(md);
  return { html, toc, title };
}

/* ---------- Page parts ---------- */
function footer(R) {
  const P = require('./build-pages.js');
  return P.footerPartial(P.load(), R);
}
function head(o) {
  const R = o.R, url = SITE + o.path;
  return `<!doctype html>
<html lang="en" data-root="${R}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(o.title)} | JustEdit Docs</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large">
${MARK}
<meta name="theme-color" content="#FAFAFA">
<link rel="manifest" href="${R}manifest.webmanifest">
<link rel="icon" href="${R}assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${R}assets/icons/icon-192.png">
${o.md ? `<link rel="alternate" type="text/markdown" href="${SITE}docs/${o.md}" title="${esc(o.title)} as Markdown">\n` : ''}<meta property="og:type" content="${o.article ? 'article' : 'website'}">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}assets/icons/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${R}assets/css/app.css">
<link rel="stylesheet" href="${R}assets/css/le-skins.css">
<link rel="stylesheet" href="${R}assets/css/le-kit.css">
<link rel="stylesheet" href="${R}assets/css/pages.css">
<link rel="stylesheet" href="${R}assets/css/help.css">
<link rel="stylesheet" href="${R}assets/css/docpages.css">
<link rel="stylesheet" href="${R}assets/css/le-footer.css">
<script>try{var t=localStorage.getItem('le-theme')||localStorage.getItem('it-theme');if(t==='auto')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.setAttribute('data-theme',t);var k=localStorage.getItem('le-skin')||'aqua';if(k!=='clear')document.documentElement.setAttribute('data-skin',k)}catch(e){}document.documentElement.classList.add('dp-js')</script>
<script type="application/ld+json">${JSON.stringify(o.ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="le-built pg-body pg-kit hc-body dp-page" data-cat="util">
<a class="skip" href="#main">Skip to content</a>
<div class="le-app">
  <aside class="le-side" data-fill aria-label="Menu"></aside>
  <div class="le-main">
    <header class="le-top" data-fill></header>
    <main id="main" class="le-content">
      <div class="pg hc dp" data-hue="util">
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
<script src="${R}assets/js/app.js"></script>
<script src="${R}assets/js/le-footer.js" defer></script>
<script src="${R}assets/js/le-docpages.js" defer></script>
</body>
</html>
`;
}
const crumbs = (R, items) => `        <nav class="pg-crumbs" aria-label="Breadcrumb"><ol>${items.map((x) => x[1] ? `<li><a href="${x[1]}">${esc(x[0])}</a></li>` : `<li aria-current="page">${esc(x[0])}</li>`).join('')}</ol></nav>\n`;
const breadcrumbLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: x[1] })) });

function agentBox(d) {
  const raw = '../' + d.file;
  return `<section class="dp-agent" aria-labelledby="for-ai-agents">
  <div class="dp-agent-head">
    <span class="dp-agent-ic">${icon('robot')}</span>
    <div><h2 id="for-ai-agents">For AI agents</h2><p>${d.ext ? `Paste this brief into your agent so it can write a valid <code>${esc(d.ext)}</code> file. The full guide below is the exact reference.` : 'Paste this brief into your agent. It points the agent at the plain Markdown of this guide.'}</p></div>
  </div>
  <div class="dp-code dp-brief">
    <div class="dp-code-bar"><span>Brief for your agent</span><button type="button" class="dp-copy" data-dp-copy>${icon('copy', 'dp-i-copy')}${icon('check', 'dp-i-done')}<span>Copy the brief</span></button></div>
    <pre tabindex="0"><code>${esc(d.brief.join('\n'))}</code></pre>
  </div>
  <div class="dp-agent-links">
    <a class="btn" href="${raw}">${icon('code')}<span>Read the raw .md</span></a>
    <a class="btn" href="${raw}" download="${esc(d.file)}">${icon('download')}<span>Download the .md</span></a>
  </div>
</section>`;
}

function tocHTML(toc, cur) {
  const items = toc.map((x) => `<li class="dp-toc-d${x.depth}"><a href="#${esc(x.id)}">${x.html}</a></li>`).join('');
  const others = DOCS.map((d) => `<li><a href="../${d.slug}/"${d === cur ? ' aria-current="page"' : ''}>${esc(d.title)}</a></li>`).join('');
  return `<nav class="dp-toc" data-dp-toc aria-label="On this page">
  <button type="button" class="btn dp-toc-toggle" data-dp-toc-toggle aria-expanded="false" aria-controls="dp-toc-body">${icon('list')}<span>On this page</span></button>
  <div class="dp-toc-body" id="dp-toc-body">
    <p class="dp-toc-label">On this page</p>
    <ul class="dp-toc-list" data-dp-toc-list><li class="dp-toc-d2"><a href="#for-ai-agents">For AI agents</a></li>${items}</ul>
    <p class="dp-toc-label">All docs</p>
    <ul class="dp-toc-docs"><li><a href="../">Docs home</a></li>${others}</ul>
  </div>
</nav>`;
}

function docPage(d) {
  const R = '../../';
  const md = fs.readFileSync(path.join(OUT, d.file), 'utf8');
  const r = render(md, R);
  const g = GROUPS.find((x) => x.id === d.group);
  const items = [['Home', SITE], ['Docs', SITE + 'docs/'], [d.title, SITE + 'docs/' + d.slug + '/']];
  const ld = { '@context': 'https://schema.org', '@graph': [breadcrumbLd(items), { '@type': 'TechArticle', headline: d.title, description: d.summary, url: SITE + 'docs/' + d.slug + '/', inLanguage: 'en', isAccessibleForFree: true, encoding: { '@type': 'MediaObject', contentUrl: SITE + 'docs/' + d.file, encodingFormat: 'text/markdown' }, publisher: { '@type': 'Organization', name: 'JustEdit', url: SITE } }] };
  return head({ R, path: 'docs/' + d.slug + '/', title: d.title, description: d.summary, article: true, md: d.file, ld }) +
    crumbs(R, [['Home', R], ['Docs', '../'], [g.title, '../#' + g.id], [d.title]]) +
`        <div class="dp-layout">
${tocHTML(r.toc, d)}
<article class="hc-article dp-article">
<header class="hc-head dp-head">
  <p class="k-label">${esc(g.title)}</p>
  <h1 class="k-display hc-title">${esc(d.title)}${d.ext ? ` <code class="dp-ext">${esc(d.ext)}</code>` : ''}</h1>
  <p class="hc-lead">${esc(d.summary)}</p>
</header>
${agentBox(d)}
<div class="dp-body">
${r.html}</div>
<p class="hc-privacy">${icon('shield')}<span>${PRIVACY}</span></p>
</article>
        </div>` + tail(R);
}

function indexPage() {
  const R = '../';
  const items = [['Home', SITE], ['Docs', SITE + 'docs/']];
  const ld = { '@context': 'https://schema.org', '@graph': [breadcrumbLd(items), { '@type': 'CollectionPage', name: 'JustEdit docs', url: SITE + 'docs/', description: 'The open file formats and the guides for AI agents.', hasPart: DOCS.map((d) => ({ '@type': 'TechArticle', headline: d.title, url: SITE + 'docs/' + d.slug + '/' })) }] };
  const card = (d) => `<li><a class="dp-card" href="${d.slug}/">
  <span class="dp-card-ic">${icon(d.group === 'agents' ? 'robot' : 'file')}</span>
  <span class="dp-card-body"><span class="dp-card-t">${esc(d.title)}${d.ext ? ` <code>${esc(d.ext)}</code>` : ''}</span><span class="dp-card-s">${esc(d.summary)}</span></span>
  ${icon('arrow', 'dp-card-go')}
</a></li>`;
  return head({ R, path: 'docs/', title: 'Formats and guides for AI agents', description: 'The open JustEdit file formats (designs, recipes, PDF workflows, brands) and the guides for AI agents, each also as plain Markdown.', ld }) +
    crumbs(R, [['Home', R], ['Docs']]) +
`        <section class="hc-hero dp-hero" aria-labelledby="dp-title">
          <h1 class="k-display" id="dp-title">Docs <em>Open formats and guides for AI agents</em></h1>
          <p class="hc-lead">Every JustEdit file is plain JSON you can read, write and check. Each guide is also published as plain Markdown, so agents and scripts can read it directly.</p>
          <p class="hc-privacy">${icon('shield')}<span>${PRIVACY}</span></p>
        </section>
${GROUPS.map((g) => `        <section class="dp-group" id="${g.id}" aria-labelledby="dp-g-${g.id}">
          <h2 id="dp-g-${g.id}">${esc(g.title)}</h2>
          <p class="dp-group-blurb">${esc(g.blurb)}</p>
          <ul class="dp-cards">
${DOCS.filter((d) => d.group === g.id).map(card).join('\n')}
          </ul>
        </section>`).join('\n')}
        <section class="dp-group dp-raw" aria-labelledby="dp-g-raw">
          <h2 id="dp-g-raw">Plain Markdown for agents</h2>
          <p class="dp-group-blurb">The same guides as .md files at fixed addresses. Point an agent at one of these, or at <a href="${R}llms.txt">llms.txt</a> for the whole site.</p>
          <ul class="dp-raw-list">
${DOCS.map((d) => `            <li><a href="${d.file}"><code>/docs/${esc(d.file)}</code></a><span>${esc(d.title)}</span></li>`).join('\n')}
          </ul>
        </section>
` + tail(R);
}

/* ---------- Build ---------- */
function outputs() {
  const out = [[path.join(OUT, 'index.html'), indexPage()]];
  for (const d of DOCS) out.push([path.join(OUT, d.slug, 'index.html'), docPage(d)]);
  return out;
}
function write(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}
function build(opts) {
  opts = opts || {};
  for (const d of DOCS) if (!fs.existsSync(path.join(OUT, d.file))) throw new Error('Docs: docs/' + d.file + ' is missing');
  let changed = 0;
  for (const [f, t] of outputs()) if (write(f, t)) changed++;
  if (!opts.quiet) console.log('Docs: ' + DOCS.length + ' guides and the index, ' + changed + ' pages written.');
  return { pages: pages(), changed };
}
function check() {
  const stale = outputs().filter(([f, t]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== t).map(([f]) => path.relative(ROOT, f));
  if (stale.length) { console.error('Docs pages out of date (run node scripts/build-docs.js): ' + stale.join(', ')); return 1; }
  console.log('Docs pages are up to date.');
  return 0;
}
/* Every docs URL, for the sitemap (scripts/build.js). */
function pages() { return ['docs/'].concat(DOCS.map((d) => 'docs/' + d.slug + '/')); }

module.exports = { build, pages, render, DOCS, GROUPS, MARK };
if (require.main === module) {
  if (process.argv.includes('--check')) process.exit(check());
  try { build(); } catch (err) { console.error(err.message); process.exit(1); }
}

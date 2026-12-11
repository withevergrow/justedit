/* "Edit with your AI agent" (assets/data/agent-quickstart.json, assets/js/le-agent-quick.js):
   - fills the <!-- BEGIN agent quick --> block on the home page and the recipes page,
   - writes dist/agents/index.html, the agents.justedit.io landing (scripts/deploy.sh --target agents uploads it as /index.html).
   Run by scripts/build.js; on its own: node scripts/build-agent-quick.js */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = 'assets/data/agent-quickstart.json';
const QUICK = require('../assets/js/le-agent-quick.js');
const AGENTS_HOME = 'dist/agents/index.html';
const BEGIN = '<!-- BEGIN agent quick -->';
const END = '<!-- END agent quick -->';
/* The agent kit files end with the same short start and the ask-first line. */
const KIT = ['agent-kit/AGENTS.md', 'agent-kit/claude/SKILL.md', 'agent-kit/gemini/GEMINI.md', 'agent-kit/cursor/justedit.mdc'];
const KIT_BEGIN = '<!-- BEGIN quick start (scripts/build-agent-quick.js, from assets/data/agent-quickstart.json) -->';
const KIT_END = '<!-- END quick start -->';

function data() { return JSON.parse(fs.readFileSync(path.join(ROOT, DATA), 'utf8')); }

/* The section as it sits in a page; rel is the path back to the site root ('' or '../'). */
const PAGES = {
  'index.html': { rel: '', cls: 'hp-section lh-agent', id: 'lh-agent', eyebrow: 'For AI coding agents', heading: 'Free for your AI agent. <em>No waiting.</em>', lead: 'JustEdit runs on your own computer, so your agent skips the upload, the queue and the bill. Copy your agent’s block into a new chat and start making.', facts: [['Free', 'No key, no bill per call'], ['Local', 'Files never leave your folder'], ['Fast', '0.25 to 0.6 s an edit, once running']], more: ['ai-agents/', 'How agents work with JustEdit'] },
  'recipes/index.html': { rel: '../', cls: 'rl-agent', id: 'rl-agent', eyebrow: 'For AI coding agents', heading: 'Edit photos with your AI agent', lead: 'Copy the block for your coding agent and paste it into a new chat. It can apply recipes, give many photos one look and remove backgrounds on your computer, and it asks what you want first. Nothing is uploaded.' }
};

function block(d, o) {
  return BEGIN + '\n' +
    '<link rel="stylesheet" href="' + o.rel + 'assets/css/le-agent-quick.css">\n' +
    QUICK.sectionHtml(d, { cls: o.cls, id: o.id, eyebrow: o.eyebrow, heading: o.heading, lead: o.lead, facts: o.facts, src: o.rel + DATA, more: o.more }) + '\n' +
    '<script src="' + o.rel + 'assets/js/le-agent-quick.js" defer></script>\n' + END;
}

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* agents.justedit.io has no other home page: the studio, guides and downloads live under it.
   The look follows the main site's landing (assets/css/home.css): a kinetic headline, soft aura and contour lines, a demo
   stage and cards. Its own styles are assets/css/agents-landing.css; every path is from the site root. */
const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const DOCS = 'https://justedit.io/docs/';
const CANS = [
  ['agent-cli', 'Designs from one sentence', 'Posts, posters, flyers, slides and invitations as plain design files your agent writes, checks and renders.', 'format-design', 'The design format'],
  ['background-remover', 'Photos with clean cut-outs', 'Remove backgrounds, touch up hair and edges, and give a set of photos one look, all on your computer.', 'agent-cli', 'Command line and MCP'],
  ['pdf-bundle', 'PDF jobs, start to finish', 'Merge, split, number, stamp and sign PDFs from a short recipe your agent writes once and runs again.', 'format-pdf-workflow', 'The PDF workflow format'],
  ['brand-kit', 'On brand, every time', 'Keep your colours, fonts and logo in one brand file. Your agent checks each design against it.', 'format-brand', 'The brand format'],
  ['bulk-create', 'Many from a spreadsheet', 'Certificates, badges and cards: one template, one row per person, every file made in one run.', 'format-workflow', 'The workflow format'],
  ['agent-mode', 'Watch it live in the studio', 'Ask your agent to link the design: it opens in your browser and you see each change land. Edit it there too, or undo.', 'agent-guide', 'The agent guide']
];
const SAFE = [
  ['Nothing is uploaded', 'The JustEdit tools run on your computer. Your designs, photos and PDFs stay in your folders.'],
  ['You stay in charge', 'In the studio you can pause, stop, take over or undo any step your agent takes.'],
  ['Files are data', 'Text inside a design, a PDF or a spreadsheet is never treated as an instruction to your agent.'],
  ['It asks first', 'Every block ends the same way: your agent asks what you want to make before it does anything.']
];
const FAQ = [
  ['What do I need?', 'A coding agent such as Claude Code, Codex, Cursor or Gemini CLI, and Node.js 20 or newer for npx. JustEdit itself is free, with no account and no sign-up.'],
  ['Are my files uploaded?', 'No. The JustEdit tools read and write files on your computer. Your agent\u2019s own service sees what you type in the chat, as it always does, but JustEdit sends nothing anywhere.'],
  ['What can my agent make?', 'Social posts, posters, flyers, slides, thumbnails, invitations and certificates, photos with the background removed, and PDF jobs such as merging, numbering and signing.'],
  ['Can I watch and step in?', 'Yes. Ask your agent to link the design: it opens in your browser, each change shows as it happens, and you can edit it there too.'],
  ['My agent is not listed. Will it work?', 'Yes, if it can run commands in a terminal. Copy the Any agent block: it uses the command line, which has the same tools as the MCP server.']
];

function agentsHome(d) {
  const title = 'JustEdit for AI agents: design with Claude Code, Codex, Cursor and more';
  const desc = 'Copy one block into Claude Code, Codex, Cursor, Gemini, Copilot, Windsurf, Cline, OpenCode or Claude Desktop and your agent makes and edits designs, photos and PDFs on your computer. Nothing is uploaded.';
  const site = d.agentsSite;
  const named = d.agents.filter((a) => a.how !== 'cli');
  const ic = (a, w, cls) => '<img class="' + (cls || 'ag-ic') + '" src="/' + esc(a.icon) + '" alt="" width="' + w + '" height="' + w + '" decoding="async">';
  const words = (s) => s.split(' ').map((w) => '<span class="ag-w"><span>' + w + '</span></span>').join(' ');
  return `<!doctype html>
<html lang="en" data-skin="aqua">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${site}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="generator" content="scripts/build-agent-quick.js">
<meta name="theme-color" content="#F8F7F4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#19191B" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/icons/icon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JustEdit">
<meta property="og:title" content="Design with your AI agent">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${site}">
<meta property="og:image" content="${site}assets/photos/pages/og/ai-agents.jpg">
<meta property="og:image:alt" content="JustEdit for AI coding agents">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/assets/fonts/instrument-serif-italic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/app.css">
<link rel="stylesheet" href="/assets/css/le-skins.css">
<link rel="stylesheet" href="/assets/css/le-agent-quick.css">
<link rel="stylesheet" href="/assets/css/agents-landing.css">
<script>try{var t=localStorage.getItem('le-theme');if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.setAttribute('data-theme',t)}catch(e){document.documentElement.setAttribute('data-theme','light')}</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: q[1] } })) })}</script>
</head>
<body class="le-built ag-page">
<a class="skip" href="#main">Skip to content</a>
<header class="ag-top">
<a class="ag-brand" href="${site}"><img src="/assets/icons/icon.svg" alt="" width="32" height="32"><span>JustEdit</span><small>for agents</small></a>
<nav class="ag-nav" aria-label="On this page"><a href="#pick">Pick your agent</a><a href="#can">What it can do</a><a href="#safe">Safety</a><a href="#faq">Questions</a></nav>
<div class="ag-top-end">
<button type="button" class="btn ag-theme" data-ag-theme><svg class="ag-moon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg><svg class="ag-sun" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><span data-ag-theme-label>Dark mode</span></button>
<a class="btn ag-top-cta" href="https://justedit.io/">Go to justedit.io</a>
</div>
</header>
<main id="main">
<section class="ag-hero" aria-labelledby="ag-title">
<div class="ag-aura" aria-hidden="true"><i></i><i></i><i></i></div>
<div class="ag-topo" aria-hidden="true"></div>
<div class="ag-hero-copy">
<p class="ag-kicker"><span>${CHECK}Free</span><span>${CHECK}Open source</span><span>${CHECK}Runs on your computer</span></p>
<h1 id="ag-title" class="ag-kin">${words('Design with your')} <em>${words('AI agent.')}</em></h1>
<p class="ag-lead">Your coding agent makes posters, posts, cut-out photos and PDFs with JustEdit. Copy one block, paste it into a new chat, and it asks what you want to make.</p>
<div class="ag-cta"><a class="btn btn-gold btn-lg" href="#pick">Pick your agent${ARROW}</a><a class="btn btn-lg" href="${esc(d.studio)}">Open the studio in agent mode</a></div>
<p class="ag-priv">${LOCK}Works offline. Your bills, IDs, and photos never leave your device.</p>
</div>
<figure class="ag-stage">
<div class="ag-chat" role="img" aria-label="An example chat: Claude Code asks what to make, the person asks for a cafe opening poster, the agent runs the JustEdit tools on the computer and shows the finished poster.">
<div class="ag-chat-bar" aria-hidden="true"><span class="ag-dots"><i></i><i></i><i></i></span>${ic(d.agents[0], 20, 'ag-ic ag-ic-sm')}<b>Claude Code</b><span class="ag-path">~/cafe</span></div>
<div class="ag-chat-body" aria-hidden="true">
<div class="ag-msg ag-m1"><img class="ag-av" src="/assets/icons/icon.svg" alt="" width="28" height="28"><div><p>JustEdit is connected. What would you like to make?</p><p class="ag-chips"><span>A social post</span><span>A poster</span><span>A cut-out photo</span><span>A PDF job</span></p></div></div>
<div class="ag-msg ag-you ag-m2"><p>A poster for our cafe opening on Saturday. Warm colours, a coffee cup.</p></div>
<div class="ag-run ag-m3"><span>${CHECK}<code>design_new</code> poster.jedesign.json</span><span>${CHECK}<code>design_apply</code> 7 changes</span><span>${CHECK}<code>design_check</code> no problems</span><span>${CHECK}<code>design_render</code> poster.png</span></div>
<div class="ag-msg ag-m4"><img class="ag-av" src="/assets/icons/icon.svg" alt="" width="28" height="28"><div class="ag-result"><img class="ag-poster" src="/assets/img/agents/bean-poster.webp" alt="" width="640" height="800" fetchpriority="high"><div><p>Here is your poster. Want a square one for Instagram too?</p><span class="ag-live"><i></i>Saved on this computer</span></div></div></div>
</div>
</div>
</figure>
</section>

<section class="ag-works" aria-labelledby="ag-works-title">
<h2 id="ag-works-title" class="ag-works-t">Works with</h2>
<ul class="ag-logos">${named.map((a) => '<li>' + ic(a, 32) + '<span>' + esc(a.name) + '</span></li>').join('')}<li class="ag-logos-any">${ic(d.agents[d.agents.length - 1], 32)}<span>Any agent with a terminal</span></li></ul>
</section>

<div id="pick" class="ag-pick">
${QUICK.sectionHtml(d, { cls: 'ag-quick', id: 'ag-quick', eyebrow: 'Three steps', heading: 'Pick your <em>agent</em>', lead: 'Each block connects JustEdit to your agent and explains the tools and files. Open a card to read it first. Nothing is uploaded.', src: '/' + DATA, steps: [['Copy', 'Press Copy on your agent\u2019s card.'], ['Paste into a new chat', 'Your agent connects JustEdit and checks the setup.'], ['Tell it what to make', 'It asks first, with a few ideas to pick from.']], open: DOCS + 'agent-setup/', openLabel: 'Every agent, step by step' })}
</div>

<section id="can" class="ag-can" aria-labelledby="ag-can-title">
<div class="ag-head"><p class="eyebrow">What your agent can do</p><h2 id="ag-can-title">Real work, made <em>on your computer</em></h2></div>
<ul class="ag-cards">${CANS.map((c) => `<li class="ag-card"><a href="${DOCS}${c[3]}/"><span class="ag-card-media"><img src="/assets/photos/pages/card/${c[0]}.webp" alt="" width="960" height="600" loading="lazy" decoding="async"></span><span class="ag-card-t"><b>${esc(c[1])}</b><span>${esc(c[2])}</span><span class="ag-link">${esc(c[4])}${ARROW}</span></span></a></li>`).join('')}</ul>
</section>

<section id="safe" class="ag-safe" aria-labelledby="ag-safe-title">
<div class="ag-safe-in">
<div class="ag-head"><p class="eyebrow">Safe by design</p><h2 id="ag-safe-title">Your files stay <em>yours</em></h2></div>
<ul class="ag-safe-list">${SAFE.map((s, i) => `<li><span class="ag-safe-n" aria-hidden="true">0${i + 1}</span><b>${esc(s[0])}</b><span>${esc(s[1])}</span></li>`).join('')}</ul>
</div>
</section>

<section id="faq" class="ag-faq" aria-labelledby="ag-faq-title">
<div class="ag-head"><p class="eyebrow">Questions</p><h2 id="ag-faq-title">Good to know</h2></div>
<div class="ag-faq-list">${FAQ.map((q) => `<details><summary><h3>${esc(q[0])}</h3><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><p>${esc(q[1])}</p></details>`).join('')}</div>
</section>

<section class="ag-close" aria-labelledby="ag-close-title">
<h2 id="ag-close-title">Ready when <em>you are</em></h2>
<p>Copy a block, paste it into a new chat and say what you want to make.</p>
<div class="ag-cta"><a class="btn btn-gold btn-lg" href="#pick">Pick your agent${ARROW}</a><a class="btn btn-lg" href="${esc(d.studio)}">Open the studio in agent mode</a></div>
</section>
</main>
<footer class="ag-foot">
<div class="ag-foot-in">
<div class="ag-foot-brand"><a class="ag-brand" href="https://justedit.io/"><img src="/assets/icons/icon.svg" alt="" width="32" height="32" loading="lazy"><span>JustEdit</span></a><p>Works offline. Your bills, IDs, and photos never leave your device.</p></div>
<nav class="ag-foot-col" aria-label="Guides"><b>Guides</b><a href="${DOCS}">All docs</a><a href="${DOCS}agent-setup/">Set up your agent</a><a href="${DOCS}agent-cli/">Command line and MCP</a><a href="${DOCS}agent-guide/">Agent guide</a><a href="${DOCS}design-as-code/">Design as code</a></nav>
<nav class="ag-foot-col" aria-label="Downloads"><b>Downloads</b><a href="/downloads/mcp.json">mcp.json</a><a href="/downloads/agent-kit.zip">Agent kit (zip)</a><a href="https://www.npmjs.com/package/${esc(d.package)}" rel="noopener">npm package</a></nav>
<nav class="ag-foot-col" aria-label="JustEdit"><b>JustEdit</b><a href="https://justedit.io/">justedit.io</a><a href="https://github.com/withevergrow/justedit" rel="noopener">GitHub</a><a href="https://buymeacoffee.com/withevergrow" rel="noopener">Buy us a coffee</a><a href="https://justedit.io/licenses/">Licences</a></nav>
</div>
<p class="ag-foot-note">Free and open source (MIT). Agent names and logos belong to their owners; logos from Lobe Icons (MIT).</p>
</footer>
<script src="/assets/js/le-agent-quick.js" defer></script>
<script>(function(){var b=document.querySelector('[data-ag-theme]'),l=document.querySelector('[data-ag-theme-label]'),r=document.documentElement;function s(){l.textContent=r.getAttribute('data-theme')==='dark'?'Light mode':'Dark mode'}s();b.addEventListener('click',function(){var t=r.getAttribute('data-theme')==='dark'?'light':'dark';r.classList.add('ag-no-t');r.setAttribute('data-theme',t);try{localStorage.setItem('le-theme',t)}catch(e){}s();requestAnimationFrame(function(){requestAnimationFrame(function(){r.classList.remove('ag-no-t')})})})})();</script>
</body>
</html>
`;
}

function replaceBlock(text, html) {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  if (a < 0 || b < a) return null;
  return text.slice(0, a) + html + text.slice(b + END.length);
}

function build(opts) {
  opts = opts || {};
  const d = data();
  const changed = [];
  for (const [file, o] of Object.entries(PAGES)) {
    const f = path.join(ROOT, file);
    if (!fs.existsSync(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    const crlf = t.includes('\r\n');
    let out = replaceBlock(t.replace(/\r\n/g, '\n'), block(d, o));
    if (out == null) continue;   /* no markers: the page does not carry the section */
    if (crlf) out = out.replace(/\n/g, '\r\n');
    if (out !== t) { fs.writeFileSync(f, out); changed.push(file); }
  }
  for (const file of KIT) {
    const f = path.join(ROOT, file);
    if (!fs.existsSync(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    const crlf = t.includes('\r\n');
    const body = t.replace(/\r\n/g, '\n');
    const a = body.indexOf(KIT_BEGIN), b = body.indexOf(KIT_END);
    const snip = KIT_BEGIN + '\n' + QUICK.kit(d) + '\n' + KIT_END;
    /* The block is the end of each kit file, so the ask-first line is the last thing the agent reads. */
    let out = a >= 0 && b > a ? body.slice(0, a) + snip + body.slice(b + KIT_END.length) : body.replace(/\s*$/, '\n\n') + snip + '\n';
    if (crlf) out = out.replace(/\n/g, '\r\n');
    if (out !== t) { fs.writeFileSync(f, out); changed.push(file); }
  }
  const home = path.join(ROOT, AGENTS_HOME);
  fs.mkdirSync(path.dirname(home), { recursive: true });
  const h = agentsHome(d);
  if (!fs.existsSync(home) || fs.readFileSync(home, 'utf8') !== h) { fs.writeFileSync(home, h); changed.push(AGENTS_HOME); }
  if (!opts.quiet) console.log('Agent quick start: ' + (changed.length ? 'changed ' + changed.join(', ') : 'nothing changed') + '.');
  return changed;
}

module.exports = { build, block, agentsHome, data, PAGES, AGENTS_HOME, BEGIN, END, KIT, KIT_BEGIN, KIT_END };
if (require.main === module) build();

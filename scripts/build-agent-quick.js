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
  'index.html': { rel: '', cls: 'hp-section lh-agent', id: 'lh-agent', eyebrow: 'For AI coding agents', heading: 'Edit with your <em>AI agent</em>', more: ['ai-agents/', 'How agents work with JustEdit'] },
  'recipes/index.html': { rel: '../', cls: 'rl-agent', id: 'rl-agent', eyebrow: 'For AI coding agents', heading: 'Edit photos with your AI agent', lead: 'Copy the block for your coding agent and paste it into a new chat. It can apply recipes, give many photos one look and remove backgrounds on your computer, and it asks what you want first. Nothing is uploaded.' }
};

function block(d, o) {
  return BEGIN + '\n' +
    '<link rel="stylesheet" href="' + o.rel + 'assets/css/le-agent-quick.css">\n' +
    QUICK.sectionHtml(d, { cls: o.cls, id: o.id, eyebrow: o.eyebrow, heading: o.heading, lead: o.lead, src: o.rel + DATA, more: o.more }) + '\n' +
    '<script src="' + o.rel + 'assets/js/le-agent-quick.js" defer></script>\n' + END;
}

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* agents.justedit.io has no other home page: the studio, guides and downloads live under it. */
function agentsHome(d) {
  const title = 'JustEdit for AI agents: connect your coding agent';
  const desc = 'Copy one block into Claude Code, Codex, Cursor, Gemini, Copilot, Windsurf, Cline, OpenCode or Claude Desktop and your agent can make and edit JustEdit designs on your computer. Nothing is uploaded.';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${d.agentsSite}">
<meta name="generator" content="scripts/build-agent-quick.js">
<meta name="theme-color" content="#FAFAFA">
<link rel="icon" href="/assets/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/app.css">
<link rel="stylesheet" href="/assets/css/le-skins.css">
<link rel="stylesheet" href="/assets/css/le-agent-quick.css">
<style>
.ag-wrap{max-width:1040px;margin:0 auto;padding:32px 20px 64px;display:grid;gap:40px}
.ag-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ag-brand{font-weight:800;font-size:18px;color:var(--ink);text-decoration:none}
.ag-hero{text-align:center;display:grid;gap:14px;justify-items:center}
.ag-hero h1{margin:0;font-size:clamp(30px,5vw,48px);line-height:1.1;letter-spacing:-.02em}
.ag-hero p{margin:0;max-width:60ch;color:var(--muted);font-size:17px;line-height:1.55}
.ag-actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.ag-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:0;padding:0;list-style:none}
.ag-steps li{border:1px solid var(--line);border-radius:14px;padding:16px;background:var(--surface);font-size:15px;line-height:1.5}
.ag-steps b{display:block;margin-bottom:4px}
.ag-foot{text-align:center;color:var(--muted);font-size:14px;display:grid;gap:8px}
.ag-foot nav{display:flex;flex-wrap:wrap;gap:16px;justify-content:center}
</style>
</head>
<body class="le-built">
<a class="skip" href="#main">Skip to content</a>
<div class="ag-wrap">
<header class="ag-top"><a class="ag-brand" href="https://justedit.io/">JustEdit</a><a class="btn" href="https://justedit.io/">Go to justedit.io</a></header>
<main id="main" class="ag-main">
<section class="ag-hero" aria-labelledby="ag-title">
<h1 id="ag-title">Make designs with your AI agent</h1>
<p>Your coding agent makes and edits JustEdit designs, photo looks and PDFs on your computer. Copy the block for your agent, paste it into a new chat, and it asks what you want to make first.</p>
<div class="ag-actions"><a class="btn btn-gold btn-lg" href="#ag-quick-title">Copy the block for your agent</a><a class="btn btn-lg" href="${d.studio}">Open the studio in agent mode</a></div>
</section>
${QUICK.sectionHtml(d, { cls: 'ag-quick', id: 'ag-quick', heading: 'Pick your agent', src: '/' + DATA, open: '/docs/AGENT-SETUP.md', openLabel: 'Every agent, step by step' })}
<section aria-labelledby="ag-how-title">
<h2 id="ag-how-title">How it works</h2>
<ol class="ag-steps">
<li><b>1. Paste the block</b>It connects the JustEdit MCP server (or the command line) and explains the tools and file formats.</li>
<li><b>2. Say what you want</b>Your agent asks first and offers a few ideas: a post, a poster, a cut-out photo or a PDF job.</li>
<li><b>3. Watch and step in</b>Open the design live in your browser. Pause, stop, take over or undo any step.</li>
</ol>
</section>
</main>
<footer class="ag-foot">
<nav aria-label="Agent guides and downloads"><a href="/docs/AGENT-GUIDE.md">Agent guide</a><a href="/docs/AGENT-CLI.md">Command line and MCP</a><a href="/docs/FORMAT-DESIGN.md">Design format</a><a href="/downloads/mcp.json">mcp.json</a><a href="/downloads/agent-kit.zip">Agent kit (zip)</a></nav>
<p>Works offline. Your bills, IDs, and photos never leave your device.</p>
</footer>
</div>
<script src="/assets/js/le-agent-quick.js" defer></script>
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

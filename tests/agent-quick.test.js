'use strict';
/* "Edit with your AI agent": one copy-paste block per coding agent (assets/data/agent-quickstart.json, assets/js/le-agent-quick.js,
   scripts/build-agent-quick.js) on the home page, the recipes page and agents.justedit.io; the agent kit files end the same way;
   /agent-mode/ sends people to agents.justedit.io. */
const fs = require('fs');
const path = require('path');
const QUICK = require('../assets/js/le-agent-quick.js');
const SETUP = require('../assets/js/le-agent-setup.js');
const BUILD = require('../scripts/build-agent-quick.js');

const ROOT = path.join(__dirname, '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/agent-quickstart.json'), 'utf8'));
const NAMES = ['Claude Code', 'Codex', 'Cursor', 'Gemini CLI / Antigravity', 'GitHub Copilot', 'Windsurf', 'Cline', 'OpenCode', 'Claude Desktop', 'Any agent'];
const ASK = 'Before doing anything, ask the user what they want to make or edit first, and offer 3 or 4 example choices.';
const CLIP = { permissions: ['clipboard-read', 'clipboard-write'] };
const clipText = (page) => page.evaluate(() => navigator.clipboard.readText()).then((s) => s.replace(/\r\n/g, '\n'));   /* Windows clipboards use CRLF */
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');

const cases = {};

cases['every agent has one self-contained block that ends by asking the user first'] = async ({ h }) => {
  h.assert.equal(DATA.agents.map((a) => a.name).join('|'), NAMES.join('|'));
  h.assert.equal(DATA.askFirst, ASK);
  for (const a of DATA.agents) {
    const t = QUICK.text(DATA, a.id);
    h.assert(t.indexOf(a.setup) > 0, a.id + ': setup in the block');
    h.assert(t.includes(DATA.studio) && t.includes('npx -y @withevergrow/justedit'), a.id + ': studio and package');
    DATA.formats.forEach((f) => h.assert(t.includes(f[1]) && t.includes(f[3]), a.id + ': format ' + f[1]));
    h.assert(/Nothing is uploaded/.test(t) && /pause, stop, take over or undo/.test(t), a.id + ': safety');
    h.assert(t.trim().endsWith(DATA.askFirst + ' ' + DATA.examples), a.id + ': the last instruction is ask-first');
    h.assert(!/—/.test(t), a.id + ': no em dash');
    if (a.how === 'file') {
      const o = JSON.parse(a.setup);
      const s = (o.mcpServers || o.servers || o.mcp.servers).justedit;
      const cmd = Array.isArray(s.command) ? s.command : [s.command].concat(s.args);
      h.assert.equal(cmd.slice(0, 4).join(' '), 'npx -y @withevergrow/justedit mcp', a.id + ': runs the published MCP server');
    }
  }
};

cases['the tools named in the blocks are real MCP tools and CLI commands'] = async ({ h }) => {
  const mcp = fs.readFileSync(path.join(ROOT, 'tools/le-cli/lib/mcp.js'), 'utf8');
  const help = fs.readFileSync(path.join(ROOT, 'tools/le-cli/lib/cli.js'), 'utf8');
  DATA.tools.forEach(([tool, cmd]) => {
    h.assert(new RegExp("name: '" + tool + "'").test(mcp), 'MCP tool ' + tool);
    h.assert(new RegExp('\\n  ' + cmd + '\\b').test(help), 'command ' + cmd);
  });
};

cases['the setup lines match the per-agent setup table (le-agent-setup.js)'] = async ({ h }) => {
  const map = { 'claude-code': 'claude-code', codex: 'codex', cursor: 'cursor', gemini: 'gemini-cli', copilot: 'copilot', windsurf: 'windsurf', cline: 'cline', opencode: 'opencode', 'claude-desktop': 'claude-desktop' };
  for (const a of DATA.agents.filter((x) => map[x.id])) {
    const codes = SETUP.blocks(map[a.id]).map((b) => b.code.replace(/\/absolute\/path\/to\/your\/designs/g, '/absolute/path/to/your/designs'));
    const norm = (s) => s.replace(/\s+/g, '');
    h.assert(codes.some((c) => norm(c) === norm(a.setup)), a.id + ': same as le-agent-setup.js');
  }
};

cases['pages and agent kit files hold the built blocks (node scripts/build-agent-quick.js)'] = async ({ h }) => {
  for (const [file, o] of Object.entries(BUILD.PAGES)) {
    h.assert(read(file).includes(BUILD.block(DATA, o)), file + ' is up to date');
  }
  for (const f of BUILD.KIT) {
    const t = read(f).trimEnd();
    h.assert(t.endsWith(BUILD.KIT_BEGIN + '\n' + QUICK.kit(DATA) + '\n' + BUILD.KIT_END), f + ' ends with the quick start');
    h.assert(t.includes(ASK), f + ' asks first');
  }
  h.assert(fs.existsSync(path.join(ROOT, 'agent-kit/cursor/justedit.mdc')), 'the Cursor rule exists');
  ['claude-code.mcp.json', 'cursor.mcp.json', 'gemini.settings.json', 'opencode.json'].forEach((f) => {
    h.assert(read('agent-kit/mcp/' + f).includes('"-y", "@withevergrow/justedit", "mcp"'), f + ' runs the same server');
  });
};

cases['home page: the agent section follows What are you making, tabs switch and Copy copies the block'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop', CLIP);
  const order = await page.evaluate(() => [...document.querySelectorAll('.home > section')].map((s) => s.className));
  const i = order.findIndex((c) => /\blh-make\b/.test(c));
  h.assert(/\blh-agent\b/.test(order[i + 1]), 'right after lh-make: ' + order[i + 1]);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  const sec = '.lh-agent';
  h.assert.equal(await page.$$eval(sec + ' [role="tab"]', (t) => t.length), NAMES.length);
  h.assert(/claude mcp add/.test(await page.textContent(sec + ' pre')), 'Claude Code first, in the HTML');
  await page.click(sec + ' [data-aq-agent="codex"]');
  await page.waitForFunction((s) => /codex mcp add/.test(document.querySelector(s + ' pre').textContent), sec);
  h.assert.equal(await page.getAttribute(sec + ' [data-aq-agent="codex"]', 'aria-selected'), 'true');
  await page.click(sec + ' [data-aq-copy]');
  await page.waitForSelector(sec + ' .aq-copy.is-done');
  h.assert.equal(await page.textContent(sec + ' [data-aq-copy]'), 'Copied');
  h.assert(/Copied/.test(await page.textContent(sec + ' [role="status"]')), 'announced');
  const clip = await clipText(page);
  h.assert.equal(clip, QUICK.text(DATA, 'codex'));
  /* Arrow keys move between tabs. */
  await page.focus(sec + ' [data-aq-agent="codex"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((s) => /\.cursor\/mcp\.json/.test(document.querySelector(s + ' pre').textContent), sec);
  h.assert.equal(await page.getAttribute(sec + ' a[href="https://agents.justedit.io/"]', 'class'), 'btn');
  h.assert.noErrors(page);
};

cases['phone: a select picks the agent, no sideways scroll, 44px controls'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  h.assert(await page.isHidden('.lh-agent [role="tablist"]'), 'tabs hidden');
  await page.selectOption('.lh-agent [data-aq-select]', 'claude-desktop');
  await page.waitForFunction(() => /--root/.test(document.querySelector('.lh-agent pre').textContent));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const small = await page.$$eval('.lh-agent [data-aq-copy], .lh-agent select', (b) => b.map((x) => x.getBoundingClientRect().height).filter((x) => x < 44).length);
  h.assert.equal(small, 0);
  h.assert.noErrors(page);
};

cases['recipes page: the compact agent section copies its block'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  await page.click('.rl-agent [data-aq-agent="gemini"]');
  await page.waitForFunction(() => /\.gemini\/settings\.json/.test(document.querySelector('.rl-agent pre').textContent));
  await page.click('.rl-agent [data-aq-copy]');
  await page.waitForSelector('.rl-agent .aq-copy.is-done');
  h.assert.equal(await clipText(page), QUICK.text(DATA, 'gemini'));
  h.assert.noErrors(page);
};

cases['agents.justedit.io landing (dist/agents/index.html) has the blocks and a clear start'] = async ({ browser, base, h }) => {
  BUILD.build({ quiet: true });
  const page = await h.open(browser, base, '/dist/agents/index.html', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentQuick);
  h.assert(/Make designs with your AI agent/.test(await page.textContent('h1')), 'headline');
  h.assert.equal(await page.getAttribute('a.btn-gold', 'href'), '#ag-quick-title');
  await page.click('.ag-quick [data-aq-agent="cline"]');
  await page.waitForFunction(() => /autoApprove/.test(document.querySelector('.ag-quick pre').textContent));
  await page.click('.ag-quick [data-aq-copy]');
  await page.waitForSelector('.ag-quick .aq-copy.is-done');
  h.assert(/Before doing anything, ask the user/.test(await page.evaluate(() => navigator.clipboard.readText())), 'copied');
  h.assert(/never leave your device/.test(await page.textContent('footer')), 'privacy line');
  h.assert.noErrors(page);
};

cases['/agent-mode/ sends people to agents.justedit.io (with and without script)'] = async ({ browser, base, h }) => {
  const html = read('agent-mode/index.html');
  h.assert(/<meta http-equiv="refresh" content="0; url=https:\/\/agents\.justedit\.io\/">/.test(html), 'meta refresh');
  h.assert(/<link rel="canonical" href="https:\/\/agents\.justedit\.io\/">/.test(html) && /noindex/.test(html), 'canonical, noindex');
  for (const js of [false, true]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', javaScriptEnabled: js });
    await ctx.route('https://agents.justedit.io/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>agents</title>' }));
    const page = await ctx.newPage();
    await page.goto(base + '/agent-mode/' + (js ? '#x' : ''));
    await page.waitForURL('https://agents.justedit.io/**');
    h.assert.equal(page.url(), 'https://agents.justedit.io/' + (js ? '#x' : ''), js ? 'location.replace keeps the hash' : 'meta refresh without script');
    await ctx.close();
  }
  h.assert(html.includes('<a href="https://agents.justedit.io/">agents.justedit.io</a>'), 'a visible link');
  /* Generated pages link straight to the new address. */
  ['ai-agents/index.html', 'agent-cli/index.html'].forEach((f) => h.assert(!/href="(?:\.\.\/)*agent-mode\/"/.test(read(f)), f + ' has no link to /agent-mode/'));
};

module.exports = cases;

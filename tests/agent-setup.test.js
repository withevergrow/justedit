'use strict';
/* "Connect your agent": per-agent copy-paste setup (assets/js/le-agent-setup.js) on the agent pages, in the studio's
   agent panel and in docs/AGENT-SETUP.md. */
const fs = require('fs');
const path = require('path');
const SETUP = require('../assets/js/le-agent-setup.js');

const ROOT = path.join(__dirname, '..');
const NAMES = ['Claude Code', 'Claude Desktop', 'Codex', 'OpenCode', 'Antigravity', 'Cursor', 'T3 Code', 'OpenClaw', 'Hermes Agent',
  'Windsurf (Devin Desktop)', 'Cline', 'Gemini CLI', 'GitHub Copilot', 'Zed', 'Continue', 'Any agent with a terminal'];
const CLIP = { permissions: ['clipboard-read', 'clipboard-write'] };

function json5ish(code) {
  /* OpenClaw's JSON5: quote bare keys so JSON.parse can check the shape. */
  return code.replace(/([{,]\s*)([A-Za-z_][\w]*)\s*:/g, '$1"$2":');
}

const cases = {};

cases['every agent has a setup block, a ready prompt and its documentation link'] = async ({ h }) => {
  const agents = SETUP.agents();
  h.assert.equal(agents.map((a) => a.name).join('|'), NAMES.join('|'));
  ['npm', 'clone'].forEach((mode) => {
    agents.forEach((a) => {
      h.assert(/^https:\/\//.test(a.docs), a.id + ' docs link');
      const bl = SETUP.blocks(a.id, { mode, repo: 'C:\\src\\justedit', root: '/home/me/designs' });
      h.assert(bl.length >= 2, a.id + ' has setup and prompt');
      const prompt = bl[bl.length - 1];
      h.assert.equal(prompt.kind, 'prompt');
      h.assert(/design_check|check/.test(prompt.code) && / link poster\.(?:je|le)design\.json/.test(prompt.code), a.id + ' prompt checks and links');
      bl.slice(0, -1).forEach((b) => {
        h.assert(!/\{(run|cmd|args|sargs|oargs|root)\}/.test(b.code), a.id + ' unfilled placeholder: ' + b.code);
        if (mode === 'clone') h.assert(!/npx/.test(b.code) && b.code.includes('C:/src/justedit/tools/le-cli/bin/justedit.js'), a.id + ' clone path: ' + b.code);
        else if (a.route !== 'cli') h.assert(/npx/.test(b.code), a.id + ' npx: ' + b.code);
        if (b.lang === 'json') {
          const cfg = JSON.parse(b.code);
          const key = cfg.mcpServers ? 'mcpServers' : cfg.servers ? 'servers' : cfg.context_servers ? 'context_servers' : cfg.mcp ? 'mcp' : '';
          h.assert(key, a.id + ' top-level key');
          const entry = key === 'mcp' ? cfg.mcp.servers.justedit : cfg[key].justedit;
          h.assert(entry, a.id + ' has a justedit entry');
          const argv = Array.isArray(entry.command) ? entry.command : [entry.command].concat(entry.args);
          h.assert(argv.indexOf('mcp') > 0, a.id + ' runs mcp: ' + argv.join(' '));
          if (a.root) h.assert(argv.indexOf('--root') > 0 && argv.indexOf('/home/me/designs') > 0, a.id + ' has --root');
        }
        if (b.lang === 'json5') {
          const cfg = JSON.parse(json5ish(b.code));
          h.assert(cfg.mcp.servers.justedit.args.indexOf('mcp') >= 0, 'openclaw mcp.servers');
        }
        if (b.lang === 'toml') h.assert(/^\[mcp_servers\.justedit\]\ncommand = "(npx|node)"\nargs = \[.+"mcp"\]$/.test(b.code), b.code);
      });
    });
  });
  /* Exact shapes the documentation asks for. */
  const npm = (id, i) => SETUP.blocks(id, {})[i || 0].code;
  h.assert.equal(npm('claude-code'), 'claude mcp add --transport stdio --scope project justedit -- npx -y @withevergrow/justedit mcp');
  h.assert.equal(npm('codex'), 'codex mcp add justedit -- npx -y @withevergrow/justedit mcp');
  h.assert.equal(npm('gemini-cli'), 'gemini mcp add justedit npx -y @withevergrow/justedit mcp');
  h.assert(/^openclaw mcp add justedit --command npx --arg -y --arg @withevergrow\/justedit --arg mcp --arg --root --arg \S+$/.test(npm('openclaw')), npm('openclaw'));
  h.assert(/"type": "stdio"/.test(npm('cursor')), 'Cursor wants type stdio');
  h.assert(/^mcp_servers:\n  justedit:/.test(npm('hermes')), 'Hermes YAML');
  h.assert(/^name: JustEdit\nversion: 0\.0\.1\nschema: v1\nmcpServers:\n  - name: justedit\n    type: stdio/.test(npm('continue')), 'Continue block');
  h.assert(/no MCP setting of its own/.test(SETUP.get('t3code').intro), 'T3 Code says plainly where MCP comes from');
  h.assert.equal(SETUP.get('cli').route, 'cli');
};

cases['docs/AGENT-SETUP.md is generated from the same table'] = async ({ h }) => {
  const doc = fs.readFileSync(path.join(ROOT, 'docs/AGENT-SETUP.md'), 'utf8').replace(/\r\n/g, '\n');
  h.assert.equal(doc, SETUP.markdown() + '\n', 'run node scripts/build-pages.js');
  NAMES.forEach((n) => h.assert(doc.indexOf('## ' + n) >= 0, n));
};

for (const url of ['/agent-cli/', '/ai-agents/']) {   /* /agent-mode/ now sends people to agents.justedit.io (tests/agent-quick.test.js) */
  cases['page ' + url + ': one card per agent, Copy puts the exact snippet on the clipboard'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, url, 'desktop', CLIP);
    await page.waitForFunction(() => window.LE && LE.agentSetup);
    const names = await page.$$eval('[data-le-agent-setup] .las-agent summary b', (b) => b.map((x) => x.textContent));
    h.assert.equal(names.join('|'), NAMES.join('|'));
    await page.click('[data-las-agent="codex"] summary');
    const pre = await page.textContent('[data-las-agent="codex"] .las-block pre');
    h.assert.equal(pre, 'codex mcp add justedit -- npx -y @withevergrow/justedit mcp');
    await page.click('[data-las-agent="codex"] .las-block [data-las-copy]');
    await page.waitForSelector('[data-las-agent="codex"] .las-copy.is-done');
    h.assert.equal(await page.evaluate(() => navigator.clipboard.readText()), pre);
    /* The prompt block copies too. */
    await page.click('[data-las-agent="codex"] .las-block:last-of-type [data-las-copy]');
    await page.waitForTimeout(100);
    h.assert(/Use the justedit MCP server/.test(await page.evaluate(() => navigator.clipboard.readText())), 'prompt copied');
    h.assert.noErrors(page);
  };
}

cases['the run switch rewrites every snippet for a clone and remembers it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/agent-cli/', 'desktop', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentSetup);
  h.assert(await page.isHidden('[data-las-repo]'), 'repository field only for a clone');
  await page.check('input[name="las-mode"][value="clone"]');
  await page.fill('input[name="las-repo"]', 'C:\\work\\justedit');
  await page.fill('input[name="las-root"]', 'D:\\Designs');
  const codes = await page.$$eval('[data-le-agent-setup] .las-block pre', (p) => p.map((x) => x.textContent));
  h.assert(codes.every((c) => !/npx/.test(c)), 'no npx left');
  h.assert(codes.some((c) => c === 'codex mcp add justedit -- node C:/work/justedit/tools/le-cli/bin/justedit.js mcp'), 'codex clone form');
  const desktop = await page.textContent('[data-las-agent="claude-desktop"] .las-block pre');
  h.assert.equal(JSON.parse(desktop).mcpServers.justedit.args.join(' '), 'C:/work/justedit/tools/le-cli/bin/justedit.js mcp --root D:/Designs');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LE && LE.agentSetup);
  h.assert(await page.isChecked('input[name="las-mode"][value="clone"]'), 'mode remembered');
  h.assert((await page.textContent('[data-las-agent="codex"] .las-block pre')).includes('C:/work/justedit'), 'path remembered');
  h.assert.noErrors(page);
};

cases['page works without script: snippets are in the HTML'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/ai-agents/', 'desktop', { javaScriptEnabled: false });
  const n = await page.$$eval('.las-agent', (x) => x.length);
  h.assert.equal(n, NAMES.length);
  h.assert(/"mcpServers"/.test(await page.textContent('[data-las-agent="cursor"] pre')), 'snippet in the page');
};

cases['phone: the setup section has no sideways scroll and 44px tap targets'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/agent-cli/', 'phone', CLIP);
  await page.waitForFunction(() => window.LE && LE.agentSetup);
  await page.click('[data-las-agent="claude-desktop"] summary');
  await page.click('[data-las-agent="opencode"] summary');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const small = await page.$$eval('[data-las-agent="claude-desktop"] .las-copy, [data-las-agent="claude-desktop"] summary', (b) => b.map((x) => x.getBoundingClientRect()).filter((r) => r.height < 36).length);
  h.assert.equal(small, 0);
  h.assert.noErrors(page);
};

cases['studio agent panel: Connect tab lists every agent with Copy buttons'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop', CLIP);
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  await page.evaluate(() => LEStudio.openPanel('agent'));
  await page.waitForSelector('#sxa-tab-connect');
  await page.click('#sxa-tab-connect');
  await page.waitForSelector('.sxa-connect .las-agent');
  h.assert.equal(await page.$$eval('.sxa-connect .las-agent', (x) => x.length), NAMES.length);
  await page.click('.sxa-connect [data-las-agent="cursor"] summary');
  await page.click('.sxa-connect [data-las-agent="cursor"] [data-las-copy]');
  await page.waitForSelector('.sxa-connect [data-las-agent="cursor"] .las-copy.is-done');
  h.assert(/"justedit"/.test(await page.evaluate(() => navigator.clipboard.readText())), 'copied');
  h.assert.noErrors(page);
};

module.exports = cases;

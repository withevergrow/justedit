/* Copy-paste setup for coding agents: how each one connects to JustEdit (MCP server or command line) and a ready prompt.
   One table, used three ways: scripts/build-pages.js renders it into the agent pages and docs/AGENT-SETUP.md (node), the
   pages enhance it with Copy buttons and a "how to run it" switch, and the studio's agent panel shows it (browser).
   Formats were checked against each tool's own documentation on 2026-11-26; each entry links the page it follows. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LE = root.LE || {}; root.LE.agentSetup = api; api.autoEnhance(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CHECKED = '2026-11-26';
  var DEFAULT_REPO = '/absolute/path/to/justedit';
  var DEFAULT_ROOT = '/absolute/path/to/your/designs';

  /* Placeholders in the snippets:
     {run}   the command as typed in a terminal       npx -y @withevergrow/justedit      | node "<repo>/tools/le-cli/bin/justedit.js"
     {cmd}   the program alone                        npx                     | node
     {args}  the MCP arguments as quoted list items   "-y", "@withevergrow/justedit", "mcp"   (+ "--root", "<folder>" where the entry says root)
     {sargs} the MCP arguments as shell words         -y justedit mcp
     {oargs} OpenClaw's repeated --arg flags
     {root}  the designs folder */
  var AGENTS = [
    {
      id: 'claude-code', name: 'Claude Code', maker: 'Anthropic', route: 'mcp',
      docs: 'https://code.claude.com/docs/en/mcp',
      intro: 'One command in your project folder. The server works on files in that folder.',
      steps: [
        { title: 'Add the server (run in your project folder)', where: 'Terminal', lang: 'bash', code: 'claude mcp add --transport stdio --scope project justedit -- {cmd} {sargs}' },
        { title: 'Or put it in the project file', where: '.mcp.json in the project root', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: ['On Windows (not WSL) wrap the npx form: `claude mcp add --transport stdio --scope project justedit -- cmd /c npx -y @withevergrow/justedit mcp`.', 'Claude Code asks you to approve servers from .mcp.json the first time.'],
      check: 'Run `claude mcp list`, or type `/mcp` in a session: justedit should be connected.',
      rules: 'CLAUDE.md, or the skill in agent-kit/claude/SKILL.md (copy it to .claude/skills/justedit/SKILL.md).'
    },
    {
      id: 'claude-desktop', name: 'Claude Desktop', maker: 'Anthropic', route: 'mcp', root: true,
      docs: 'https://modelcontextprotocol.io/docs/develop/connect-local-servers',
      intro: 'Claude Desktop does not start servers in a project folder, so tell the server which folder holds your designs.',
      steps: [
        { title: 'Open Settings → Developer → Edit Config and add', where: 'claude_desktop_config.json (macOS: ~/Library/Application Support/Claude/, Windows: %APPDATA%\\Claude\\)', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: ['Quit Claude Desktop fully and open it again after saving.', 'If the file already has "mcpServers", add the "justedit" entry inside it.'],
      check: 'Click + in the message box → Connectors: justedit is listed. Logs: mcp-server-justedit.log in Claude’s logs folder.',
      rules: 'None: paste the prompt below into the chat.'
    },
    {
      id: 'codex', name: 'Codex', maker: 'OpenAI', route: 'mcp',
      docs: 'https://developers.openai.com/codex/mcp',
      intro: 'The Codex CLI, IDE extension and app share one config file.',
      steps: [
        { title: 'Add the server', where: 'Terminal', lang: 'bash', code: 'codex mcp add justedit -- {cmd} {sargs}' },
        { title: 'Or add it to the config', where: '~/.codex/config.toml (or .codex/config.toml in a trusted project)', lang: 'toml', code: '[mcp_servers.justedit]\ncommand = "{cmd}"\nargs = [{args}]' }
      ],
      notes: ['Codex starts the server in the folder you run codex in; only files under it can be used.'],
      check: 'Run `codex mcp list`, or type `/mcp` in Codex.',
      rules: 'AGENTS.md (copy agent-kit/AGENTS.md to your project).'
    },
    {
      id: 'opencode', name: 'OpenCode', maker: 'SST', route: 'mcp',
      docs: 'https://opencode.ai/docs/mcp-servers/',
      intro: 'OpenCode takes the program and its arguments as one list.',
      steps: [
        { title: 'Add the server', where: 'Terminal, in your project folder (add --global for every project)', lang: 'bash', code: 'opencode mcp add justedit -- {cmd} {sargs}' },
        { title: 'Or add it to the config', where: 'opencode.json in the project root (or ~/.config/opencode/opencode.json)', lang: 'json', code: '{\n  "$schema": "https://opencode.ai/config.json",\n  "mcp": {\n    "servers": {\n      "justedit": {\n        "type": "local",\n        "command": ["{cmd}", {args}]\n      }\n    }\n  }\n}' }
      ],
      notes: ['Older OpenCode versions want the server directly under "mcp" (no "servers" level) with "enabled": true.'],
      check: 'Run `opencode mcp list`: it should show justedit connected.',
      rules: 'AGENTS.md.'
    },
    {
      id: 'antigravity', name: 'Antigravity', maker: 'Google', route: 'mcp',
      docs: 'https://antigravity.google/docs/mcp',
      intro: 'The Antigravity IDE, app and CLI read the same MCP files.',
      steps: [
        { title: 'Add the server to the workspace file', where: '.agents/mcp_config.json in the workspace (or ~/.gemini/config/mcp_config.json for all workspaces)', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: ['In the IDE: agent panel … → MCP Servers → Manage MCP Servers → View raw config opens the same file.'],
      check: 'IDE: Manage MCP Servers shows justedit with its tools. CLI: type `/mcp`.',
      rules: 'AGENTS.md or GEMINI.md, or a file in .agents/rules/.'
    },
    {
      id: 'cursor', name: 'Cursor', maker: 'Anysphere', route: 'mcp',
      docs: 'https://cursor.com/docs/context/mcp',
      intro: 'A project file, so everyone on the project gets it.',
      steps: [
        { title: 'Add the server', where: '.cursor/mcp.json in the project (or ~/.cursor/mcp.json)', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "type": "stdio",\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: [],
      check: 'Cursor Settings → MCP lists justedit with a toggle; errors show in the Output panel under MCP Logs.',
      rules: '.cursor/rules/justedit.mdc (copy agent-kit/cursor/justedit.mdc) or AGENTS.md.'
    },
    {
      id: 't3code', name: 'T3 Code', maker: 'T3', route: 'wraps',
      docs: 'https://github.com/pingdotgg/t3code',
      intro: 'T3 Code has no MCP setting of its own. It runs the coding agents you already have (Claude Code, Codex, OpenCode, Cursor and others), and those read their own MCP config. Set up the agent T3 Code uses, then use it from T3 Code as usual.',
      steps: [
        { title: 'If T3 Code runs Codex', where: 'Terminal', lang: 'bash', code: 'codex mcp add justedit -- {cmd} {sargs}' },
        { title: 'If T3 Code runs Claude Code (in your project folder)', where: 'Terminal', lang: 'bash', code: 'claude mcp add --transport stdio --scope project justedit -- {cmd} {sargs}' }
      ],
      notes: ['For another agent, use its entry on this list. T3 Code’s docs do not name an MCP file of its own, so this follows its provider pages.'],
      check: 'Check in the underlying agent (`codex mcp list` or `claude mcp list`), then start a thread in T3 Code.',
      rules: 'Whatever the underlying agent reads (AGENTS.md for Codex, CLAUDE.md for Claude Code).'
    },
    {
      id: 'openclaw', name: 'OpenClaw', maker: 'OpenClaw', route: 'mcp', root: true,
      docs: 'https://docs.openclaw.ai/tools/mcp',
      intro: 'OpenClaw is a personal agent that runs outside your project, so tell the server which folder holds your designs.',
      steps: [
        { title: 'Add the server', where: 'Terminal', lang: 'bash', code: 'openclaw mcp add justedit --command {cmd} {oargs}' },
        { title: 'Or add it to the config', where: '~/.openclaw/openclaw.json (JSON5), under mcp.servers', lang: 'json5', code: '{\n  mcp: {\n    servers: {\n      justedit: { command: "{cmd}", args: [{args}], enabled: true }\n    }\n  }\n}' }
      ],
      notes: ['The key is mcp.servers, not mcpServers.'],
      check: 'Run `openclaw mcp probe justedit`: it opens a connection and lists the tools.',
      rules: 'AGENTS.md in the OpenClaw workspace (by default ~/.openclaw/workspace/AGENTS.md), not in your repository.'
    },
    {
      id: 'hermes', name: 'Hermes Agent', maker: 'Nous Research', route: 'mcp', root: true,
      docs: 'https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp',
      intro: 'Hermes reads MCP servers from its YAML config.',
      steps: [
        { title: 'Add the server', where: '~/.hermes/config.yaml', lang: 'yaml', code: 'mcp_servers:\n  justedit:\n    command: "{cmd}"\n    args: [{args}]' }
      ],
      notes: ['Hermes passes the server only the environment you configure; if it cannot find Chrome, add `env: { LE_BROWSER: "/path/to/chrome" }`.'],
      check: 'Run `hermes mcp test justedit`, or `/reload-mcp` in a session. Tools appear as mcp_justedit_….',
      rules: 'HERMES.md or AGENTS.md in the project.'
    },
    {
      id: 'windsurf', name: 'Windsurf (Devin Desktop)', maker: 'Cognition', route: 'mcp',
      docs: 'https://docs.devin.ai/desktop/cascade/mcp',
      intro: 'Windsurf is now Devin Desktop. Current builds read .devin/mcp_config.json.',
      steps: [
        { title: 'Add the server', where: 'Terminal, in your project folder', lang: 'bash', code: 'devin mcp add justedit -s project -- {cmd} {sargs}' },
        { title: 'Or add it to the project file', where: '.devin/mcp_config.json (user: ~/.config/devin/mcp_config.json)', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: ['Older Windsurf builds read the same JSON from ~/.codeium/windsurf/mcp_config.json.'],
      check: 'Agents window → Customize → MCPs, then refresh: justedit is listed.',
      rules: 'AGENTS.md or .devin/rules/*.md (older .windsurfrules files are still read).'
    },
    {
      id: 'cline', name: 'Cline', maker: 'Cline', route: 'mcp',
      docs: 'https://docs.cline.bot/mcp/configuring-mcp-servers',
      intro: 'Open the file from Cline’s MCP Servers button → Configure → Configure MCP Servers.',
      steps: [
        { title: 'Add the server', where: 'cline_mcp_settings.json', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}],\n      "disabled": false,\n      "autoApprove": []\n    }\n  }\n}' }
      ],
      notes: [],
      check: 'The MCP Servers panel shows justedit with a green dot.',
      rules: '.clinerules/ or AGENTS.md.'
    },
    {
      id: 'gemini-cli', name: 'Gemini CLI', maker: 'Google', route: 'mcp',
      docs: 'https://geminicli.com/docs/tools/mcp-server/',
      intro: 'Google now offers Antigravity CLI to free-tier users; Gemini CLI still works the same way.',
      steps: [
        { title: 'Add the server (project scope)', where: 'Terminal, in your project folder', lang: 'bash', code: 'gemini mcp add justedit {cmd} {sargs}' },
        { title: 'Or add it to the settings', where: '.gemini/settings.json (or ~/.gemini/settings.json)', lang: 'json', code: '{\n  "mcpServers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' }
      ],
      notes: ['A local server only connects in a trusted folder (`gemini trust`).'],
      check: 'Run `gemini mcp list`, or type `/mcp` in a session.',
      rules: 'GEMINI.md (copy agent-kit/gemini/GEMINI.md).'
    },
    {
      id: 'copilot', name: 'GitHub Copilot', maker: 'GitHub', route: 'mcp',
      docs: 'https://code.visualstudio.com/docs/agents/reference/mcp-configuration',
      intro: 'Agent mode in VS Code and Copilot CLI run the server on your machine.',
      steps: [
        { title: 'VS Code agent mode', where: '.vscode/mcp.json in the workspace (the key is "servers")', lang: 'json', code: '{\n  "servers": {\n    "justedit": {\n      "type": "stdio",\n      "command": "{cmd}",\n      "args": [{args}]\n    }\n  }\n}' },
        { title: 'Copilot CLI', where: 'Terminal (writes ~/.copilot/mcp-config.json)', lang: 'bash', code: 'copilot mcp add justedit -- {cmd} {sargs}' }
      ],
      notes: ['Copilot coding agent on github.com runs on GitHub’s servers, so it can only use the published npm package, not a copy on your computer: Settings → Copilot → MCP servers, with "type": "local" and "tools": ["*"].'],
      check: 'VS Code: Command Palette → MCP: List Servers. CLI: `copilot mcp list`.',
      rules: '.github/copilot-instructions.md or AGENTS.md.'
    },
    {
      id: 'zed', name: 'Zed', maker: 'Zed Industries', route: 'mcp', root: true,
      docs: 'https://zed.dev/docs/ai/mcp',
      intro: 'Zed calls MCP servers context servers.',
      steps: [
        { title: 'Add the server', where: 'Zed settings.json (zed: open settings)', lang: 'json', code: '{\n  "context_servers": {\n    "justedit": {\n      "command": "{cmd}",\n      "args": [{args}],\n      "env": {}\n    }\n  }\n}' }
      ],
      notes: [],
      check: 'Agent panel → Settings → MCP Servers: a green dot means “Server is active”.',
      rules: '.rules or AGENTS.md.'
    },
    {
      id: 'continue', name: 'Continue', maker: 'Continue', route: 'mcp',
      docs: 'https://docs.continue.dev/customize/deep-dives/mcp',
      intro: 'MCP tools work in Continue’s agent mode.',
      steps: [
        { title: 'Add a server block', where: '.continue/mcpServers/justedit.yaml', lang: 'yaml', code: 'name: JustEdit\nversion: 0.0.1\nschema: v1\nmcpServers:\n  - name: justedit\n    type: stdio\n    command: {cmd}\n    args: [{args}]' }
      ],
      notes: ['Switch the chat to Agent mode; MCP tools are not offered in Chat mode.'],
      check: 'Continue has no server list; ask the agent to list the justedit tools.',
      rules: '.continue/rules/.'
    },
    {
      id: 'cli', name: 'Any agent with a terminal', maker: '', route: 'cli',
      docs: 'https://justedit.io/agent-cli/',
      intro: 'No MCP? Any agent that can run commands can use the command line instead (Aider, Goose, Amp, Kiro and others).',
      steps: [
        { title: 'Check the setup', where: 'Terminal', lang: 'bash', code: '{run} doctor' },
        { title: 'The loop the agent runs', where: 'Terminal', lang: 'bash', code: '{run} new poster.jedesign.json --preset instagram-portrait\n{run} apply poster.jedesign.json ops.json\n{run} check poster.jedesign.json\n{run} render poster.jedesign.json -o poster.png\n{run} link poster.jedesign.json' }
      ],
      notes: ['`{run} help` lists every command; docs/AGENT-CLI.md explains the operations.'],
      check: '`{run} doctor` prints ok for every check.',
      rules: 'AGENTS.md (copy agent-kit/AGENTS.md).'
    }
  ];

  /* With no brief, the agent starts by asking the person what they want (the owner's rule for every copy-paste prompt). */
  var ASK_FIRST = 'not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: ' +
    'a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.';
  var PROMPT_MCP = 'Use the justedit MCP server to make or edit a JustEdit design in {file}.\n' +
    'First read the resource justedit://docs/agent-cli. Then:\n' +
    '1. If {file} exists, call design_read and change layers by id; otherwise call design_new with a size preset.\n' +
    '2. Change it with design_apply in small batches: layout, then text, then colour.\n' +
    '3. Call design_check and fix every problem it reports.\n' +
    '4. Call design_render, look at the picture and fix spacing, alignment and contrast.\n' +
    '5. When it looks right, run `{run} link {file}` (or tell me to) so I can watch and edit it in my browser.\n' +
    'Brief: {brief}';
  var PROMPT_CLI = 'Use the JustEdit command line to make or edit a design in {file}. Read docs/AGENT-CLI.md (or `{run} help`) first. ' +
    'Use `{run} show` to read it, `{run} apply` with small batches of operations, `{run} check` until there are no problems, and `{run} render -o preview.png` to look at it. ' +
    'When it looks right, run `{run} link {file}` so I can watch and edit it in my browser.\nBrief: {brief}';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function inline(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>'); }
  function slash(p) { return String(p || '').replace(/\\/g, '/').replace(/\/+$/, ''); }
  function q(s) { return '"' + String(s).replace(/"/g, '\\"') + '"'; }
  function shellWord(s) { return /^[\w@%+=:,./-]+$/.test(s) ? s : q(s); }

  /* How the agent starts the command: the npm package, or a clone of this repository (works before the package is published). */
  function runner(opts) {
    opts = opts || {};
    var clone = opts.mode === 'clone';
    var repo = slash(opts.repo || DEFAULT_REPO) || DEFAULT_REPO;
    var bin = repo + '/tools/le-cli/bin/justedit.js';
    return {
      mode: clone ? 'clone' : 'npm',
      cmd: clone ? 'node' : 'npx',
      pre: clone ? [bin] : ['-y', '@withevergrow/justedit'],
      run: clone ? 'node ' + shellWord(bin) : 'npx -y @withevergrow/justedit',
      root: slash(opts.root || DEFAULT_ROOT) || DEFAULT_ROOT
    };
  }
  function fill(text, agent, r, extra) {
    var mcp = r.pre.concat(['mcp']);
    if (agent && agent.root) mcp = mcp.concat(['--root', r.root]);
    extra = extra || {};
    return String(text)
      .replace(/\{run\}/g, r.run)
      .replace(/\{cmd\}/g, r.cmd)
      .replace(/\{args\}/g, mcp.map(q).join(', '))
      .replace(/\{sargs\}/g, mcp.map(shellWord).join(' '))
      .replace(/\{oargs\}/g, mcp.map(function (a) { return '--arg ' + shellWord(a); }).join(' '))
      .replace(/\{root\}/g, r.root)
      .replace(/\{file\}/g, extra.file || 'poster.jedesign.json')
      .replace(/\{brief\}/g, extra.brief || ASK_FIRST);
  }
  function promptFor(agent, r, extra) { return fill(agent.route === 'cli' ? PROMPT_CLI : PROMPT_MCP, agent, r, extra); }
  function list() { return AGENTS.map(function (a) { return a.id; }); }
  function get(id) { return AGENTS.filter(function (a) { return a.id === id; })[0] || null; }

  /* Plain blocks for one agent: [{ title, where, lang, code }], the last one being the ready prompt. */
  function blocks(id, opts) {
    var a = get(id);
    if (!a) return [];
    var r = runner(opts);
    var out = a.steps.map(function (s) { return { kind: 'setup', title: s.title, where: s.where, lang: s.lang, code: fill(s.code, a, r) }; });
    out.push({ kind: 'prompt', title: 'Then paste this prompt into ' + a.name, where: a.route === 'cli' ? 'Your agent' : a.name, lang: 'text', code: promptFor(a, r, opts) });
    return out;
  }

  function codeBlock(b, i, agentId) {
    return '<div class="las-block" data-las-block="' + i + '">' +
      '<div class="las-block-h"><span><b>' + esc(b.title) + '</b>' + (b.where ? '<small>' + inline(b.where) + '</small>' : '') + '</span>' +
      '<button type="button" class="las-copy" data-las-copy aria-label="Copy: ' + esc(b.title) + '">Copy</button></div>' +
      '<pre class="las-code" data-lang="' + esc(b.lang) + '" data-las-code="' + esc(agentId + ':' + i) + '"><code>' + esc(b.code) + '</code></pre></div>';
  }

  /* One agent's card: what to do, where, the blocks and how to check. */
  function cardHtml(a, opts) {
    var bl = blocks(a.id, opts);
    var badge = a.route === 'wraps' ? 'Uses your other agents’ MCP' : a.route === 'cli' ? 'Command line' : 'MCP';
    return '<details class="las-agent" data-las-agent="' + esc(a.id) + '"' + (opts && opts.open === a.id ? ' open' : '') + '>' +
      '<summary><b>' + esc(a.name) + '</b>' + (a.maker ? '<small>' + esc(a.maker) + '</small>' : '') + '<i class="las-badge" data-route="' + esc(a.route) + '">' + esc(badge) + '</i></summary>' +
      '<div class="las-body"><p class="las-intro">' + inline(a.intro) + '</p>' +
      bl.map(function (b, i) { return codeBlock(b, i, a.id); }).join('') +
      (a.notes || []).map(function (n) { return '<p class="las-note">' + inline(fill(n, a, runner(opts))) + '</p>'; }).join('') +
      '<p class="las-check"><b>Check it worked:</b> ' + inline(fill(a.check, a, runner(opts))) + '</p>' +
      '<p class="las-rules"><b>Project instructions:</b> ' + inline(a.rules) + '</p>' +
      '<p class="las-src">Format from <a href="' + esc(a.docs) + '" rel="noopener" target="_blank">' + esc(a.name) + ' documentation</a>, checked ' + CHECKED + '.</p>' +
      '</div></details>';
  }

  /* The whole section, rendered on the server (build-pages) or in the studio. Works without script; the switch needs it. */
  function sectionHtml(opts) {
    opts = opts || {};
    var r = runner(opts);
    return '<section class="las" data-le-agent-setup aria-labelledby="las-title">' +
      '<h2 class="pg-label" id="las-title">' + esc(opts.title || 'Connect your agent') + ' <span>' + AGENTS.length + '</span></h2>' +
      '<p class="las-lead">Pick your agent, copy its setup, then paste the prompt. Every block has a Copy button.</p>' +
      '<fieldset class="las-run"><legend>How to start JustEdit</legend>' +
      '<label><input type="radio" name="las-mode" value="clone"' + (r.mode === 'clone' ? ' checked' : '') + '> A copy of the repository</label>' +
      '<label><input type="radio" name="las-mode" value="npm"' + (r.mode === 'npm' ? ' checked' : '') + '> npm package <small>(@withevergrow/justedit)</small></label>' +
      '<label class="las-field" data-las-repo><span>Repository folder</span><input type="text" name="las-repo" spellcheck="false" autocomplete="off" value="' + esc(opts.repo || DEFAULT_REPO) + '"></label>' +
      '<label class="las-field"><span>Designs folder (for agents that run outside a project)</span><input type="text" name="las-root" spellcheck="false" autocomplete="off" value="' + esc(r.root) + '"></label>' +
      '<p class="las-note">For a local checkout, choose “A copy of the repository” and enter its path. Both options need Node 20 or later and Chrome, Edge, Chromium or Brave.</p>' +
      '</fieldset>' +
      '<div class="las-list">' + AGENTS.map(function (a) { return cardHtml(a, opts); }).join('') + '</div>' +
      '</section>';
  }

  /* Markdown for docs/AGENT-SETUP.md. */
  function markdown(opts) {
    var r = runner(opts);
    var out = ['# Connect your agent to JustEdit', '',
      'Generated from `assets/js/le-agent-setup.js` by `node scripts/build-pages.js`; edit that file, not this one. Formats checked against each tool’s documentation on ' + CHECKED + '.', '',
      'The npm snippets use `npx -y @withevergrow/justedit`. For a source checkout, select **From a clone** on the agent pages or use `node` with the absolute path to `tools/le-cli/bin/justedit.js`. JustEdit needs Node 20+ and Chrome, Edge, Chromium or Brave. Check your setup with `' + r.run + ' doctor`.', '',
      'Agents marked *root* run outside a project folder, so their snippet adds `--root ' + DEFAULT_ROOT + '`: change it to the folder that holds your designs.', ''];
    out.push('| Agent | Route | Where |', '|---|---|---|');
    AGENTS.forEach(function (a) { out.push('| [' + a.name + '](#' + a.id + ') | ' + (a.route === 'wraps' ? 'the agent it runs' : a.route === 'cli' ? 'command line' : 'MCP') + (a.root ? ' (root)' : '') + ' | ' + a.steps.map(function (s) { return s.where.replace(/\|/g, '/'); })[a.steps.length - 1] + ' |'); });
    out.push('');
    AGENTS.forEach(function (a) {
      out.push('<a id="' + a.id + '"></a>', '## ' + a.name, '', a.intro, '');
      blocks(a.id, opts).forEach(function (b) {
        out.push('**' + b.title + '**' + (b.where ? ': ' + b.where : ''), '', '```' + (b.lang === 'text' ? '' : b.lang), b.code, '```', '');
      });
      (a.notes || []).forEach(function (n) { out.push('- ' + fill(n, a, r)); });
      out.push('- Check: ' + fill(a.check, a, r), '- Project instructions: ' + a.rules, '- Source: ' + a.docs, '');
    });
    return out.join('\n');
  }

  /* ---------- browser: Copy buttons and the run switch ---------- */
  function copyText(text, btn, pre) {
    function done(ok) {
      if (!ok && pre && typeof window !== 'undefined' && window.getSelection) {
        /* Could not write the clipboard: select the snippet so Ctrl+C / Cmd+C copies it. */
        try { var range = document.createRange(); range.selectNodeContents(pre); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); } catch (e) {}
      }
      if (!btn) return;
      var was = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', was);
      btn.textContent = ok ? 'Copied' : 'Press Ctrl+C';
      btn.classList.toggle('is-done', !!ok);
      setTimeout(function () { btn.textContent = was; btn.classList.remove('is-done'); }, 1600);
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && (typeof window === 'undefined' || window.isSecureContext)) {
      return navigator.clipboard.writeText(text).then(function () { done(true); }, function () { legacy(); });
    }
    legacy();
    return Promise.resolve();
    function legacy() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      done(ok);
    }
  }
  var STORE = 'le-agent-setup';
  function loadOpts() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function saveOpts(o) { try { localStorage.setItem(STORE, JSON.stringify({ mode: o.mode, repo: o.repo, root: o.root })); } catch (e) {} }

  function enhance(sec) {
    if (!sec || sec.__las) return;
    sec.__las = true;
    var saved = loadOpts();
    var form = sec.querySelector('.las-run');
    function read() {
      var m = sec.querySelector('input[name="las-mode"]:checked');
      return { mode: m ? m.value : 'npm', repo: sec.querySelector('input[name="las-repo"]').value, root: sec.querySelector('input[name="las-root"]').value };
    }
    function paint() {
      var o = read();
      sec.querySelector('[data-las-repo]').hidden = o.mode !== 'clone';
      Array.prototype.forEach.call(sec.querySelectorAll('[data-las-code]'), function (pre) {
        var k = pre.getAttribute('data-las-code').split(':');
        var b = blocks(k[0], o)[Number(k[1])];
        if (b) pre.firstChild.textContent = b.code;
      });
      saveOpts(o);
    }
    if (saved.mode === 'clone' || saved.mode === 'npm') {
      var r = sec.querySelector('input[name="las-mode"][value="' + saved.mode + '"]');
      if (r) r.checked = true;
    }
    if (saved.repo) sec.querySelector('input[name="las-repo"]').value = saved.repo;
    if (saved.root) sec.querySelector('input[name="las-root"]').value = saved.root;
    if (form) { form.addEventListener('change', paint); form.addEventListener('input', paint); }
    sec.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-las-copy]');
      if (!btn) return;
      var pre = btn.closest('.las-block').querySelector('pre');
      copyText(pre.textContent, btn, pre);
    });
    paint();
  }
  function enhanceAll(rootEl) {
    if (typeof document === 'undefined') return;
    Array.prototype.forEach.call((rootEl || document).querySelectorAll('[data-le-agent-setup]'), enhance);
  }
  function autoEnhance() {
    if (typeof document === 'undefined') return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { enhanceAll(); });
    else enhanceAll();
  }

  return {
    checked: CHECKED, agents: function () { return AGENTS.slice(); }, list: list, get: get, runner: runner, blocks: blocks,
    prompt: function (id, opts) { var a = get(id); return a ? promptFor(a, runner(opts), opts) : ''; },
    sectionHtml: sectionHtml, cardHtml: cardHtml, markdown: markdown, enhance: enhance, enhanceAll: enhanceAll, autoEnhance: autoEnhance, copy: copyText
  };
});

# Connect your agent to JustEdit

Generated from `assets/js/le-agent-setup.js` by `node scripts/build-pages.js`; edit that file, not this one. Formats checked against each tool’s documentation on 2026-11-26.

The npm snippets use `npx -y @withevergrow/justedit`. For a source checkout, select **From a clone** on the agent pages or use `node` with the absolute path to `tools/le-cli/bin/justedit.js`. JustEdit needs Node 20+ and Chrome, Edge, Chromium or Brave. Check your setup with `npx -y @withevergrow/justedit doctor`.

Agents marked *root* run outside a project folder, so their snippet adds `--root /absolute/path/to/your/designs`: change it to the folder that holds your designs.

| Agent | Route | Where |
|---|---|---|
| [Claude Code](#claude-code) | MCP | .mcp.json in the project root |
| [Claude Desktop](#claude-desktop) | MCP (root) | claude_desktop_config.json (macOS: ~/Library/Application Support/Claude/, Windows: %APPDATA%\Claude\) |
| [Codex](#codex) | MCP | ~/.codex/config.toml (or .codex/config.toml in a trusted project) |
| [OpenCode](#opencode) | MCP | opencode.json in the project root (or ~/.config/opencode/opencode.json) |
| [Antigravity](#antigravity) | MCP | .agents/mcp_config.json in the workspace (or ~/.gemini/config/mcp_config.json for all workspaces) |
| [Cursor](#cursor) | MCP | .cursor/mcp.json in the project (or ~/.cursor/mcp.json) |
| [T3 Code](#t3code) | the agent it runs | Terminal |
| [OpenClaw](#openclaw) | MCP (root) | ~/.openclaw/openclaw.json (JSON5), under mcp.servers |
| [Hermes Agent](#hermes) | MCP (root) | ~/.hermes/config.yaml |
| [Windsurf (Devin Desktop)](#windsurf) | MCP | .devin/mcp_config.json (user: ~/.config/devin/mcp_config.json) |
| [Cline](#cline) | MCP | cline_mcp_settings.json |
| [Gemini CLI](#gemini-cli) | MCP | .gemini/settings.json (or ~/.gemini/settings.json) |
| [GitHub Copilot](#copilot) | MCP | Terminal (writes ~/.copilot/mcp-config.json) |
| [Zed](#zed) | MCP (root) | Zed settings.json (zed: open settings) |
| [Continue](#continue) | MCP | .continue/mcpServers/justedit.yaml |
| [Any agent with a terminal](#cli) | command line | Terminal |

<a id="claude-code"></a>
## Claude Code

One command in your project folder. The server works on files in that folder.

**Add the server (run in your project folder)**: Terminal

```bash
claude mcp add --transport stdio --scope project justedit -- npx -y @withevergrow/justedit mcp
```

**Or put it in the project file**: .mcp.json in the project root

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Then paste this prompt into Claude Code**: Claude Code

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- On Windows (not WSL) wrap the npx form: `claude mcp add --transport stdio --scope project justedit -- cmd /c npx -y @withevergrow/justedit mcp`.
- Claude Code asks you to approve servers from .mcp.json the first time.
- Check: Run `claude mcp list`, or type `/mcp` in a session: justedit should be connected.
- Project instructions: CLAUDE.md, or the skill in agent-kit/claude/SKILL.md (copy it to .claude/skills/justedit/SKILL.md).
- Source: https://code.claude.com/docs/en/mcp

<a id="claude-desktop"></a>
## Claude Desktop

Claude Desktop does not start servers in a project folder, so tell the server which folder holds your designs.

**Open Settings → Developer → Edit Config and add**: claude_desktop_config.json (macOS: ~/Library/Application Support/Claude/, Windows: %APPDATA%\Claude\)

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp", "--root", "/absolute/path/to/your/designs"]
    }
  }
}
```

**Then paste this prompt into Claude Desktop**: Claude Desktop

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Quit Claude Desktop fully and open it again after saving.
- If the file already has "mcpServers", add the "justedit" entry inside it.
- Check: Click + in the message box → Connectors: justedit is listed. Logs: mcp-server-justedit.log in Claude’s logs folder.
- Project instructions: None: paste the prompt below into the chat.
- Source: https://modelcontextprotocol.io/docs/develop/connect-local-servers

<a id="codex"></a>
## Codex

The Codex CLI, IDE extension and app share one config file.

**Add the server**: Terminal

```bash
codex mcp add justedit -- npx -y @withevergrow/justedit mcp
```

**Or add it to the config**: ~/.codex/config.toml (or .codex/config.toml in a trusted project)

```toml
[mcp_servers.justedit]
command = "npx"
args = ["-y", "@withevergrow/justedit", "mcp"]
```

**Then paste this prompt into Codex**: Codex

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Codex starts the server in the folder you run codex in; only files under it can be used.
- Check: Run `codex mcp list`, or type `/mcp` in Codex.
- Project instructions: AGENTS.md (copy agent-kit/AGENTS.md to your project).
- Source: https://developers.openai.com/codex/mcp

<a id="opencode"></a>
## OpenCode

OpenCode takes the program and its arguments as one list.

**Add the server**: Terminal, in your project folder (add --global for every project)

```bash
opencode mcp add justedit -- npx -y @withevergrow/justedit mcp
```

**Or add it to the config**: opencode.json in the project root (or ~/.config/opencode/opencode.json)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "justedit": {
        "type": "local",
        "command": ["npx", "-y", "@withevergrow/justedit", "mcp"]
      }
    }
  }
}
```

**Then paste this prompt into OpenCode**: OpenCode

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Older OpenCode versions want the server directly under "mcp" (no "servers" level) with "enabled": true.
- Check: Run `opencode mcp list`: it should show justedit connected.
- Project instructions: AGENTS.md.
- Source: https://opencode.ai/docs/mcp-servers/

<a id="antigravity"></a>
## Antigravity

The Antigravity IDE, app and CLI read the same MCP files.

**Add the server to the workspace file**: .agents/mcp_config.json in the workspace (or ~/.gemini/config/mcp_config.json for all workspaces)

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Then paste this prompt into Antigravity**: Antigravity

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- In the IDE: agent panel … → MCP Servers → Manage MCP Servers → View raw config opens the same file.
- Check: IDE: Manage MCP Servers shows justedit with its tools. CLI: type `/mcp`.
- Project instructions: AGENTS.md or GEMINI.md, or a file in .agents/rules/.
- Source: https://antigravity.google/docs/mcp

<a id="cursor"></a>
## Cursor

A project file, so everyone on the project gets it.

**Add the server**: .cursor/mcp.json in the project (or ~/.cursor/mcp.json)

```json
{
  "mcpServers": {
    "justedit": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Then paste this prompt into Cursor**: Cursor

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Check: Cursor Settings → MCP lists justedit with a toggle; errors show in the Output panel under MCP Logs.
- Project instructions: .cursor/rules/justedit.mdc (copy agent-kit/cursor/justedit.mdc) or AGENTS.md.
- Source: https://cursor.com/docs/context/mcp

<a id="t3code"></a>
## T3 Code

T3 Code has no MCP setting of its own. It runs the coding agents you already have (Claude Code, Codex, OpenCode, Cursor and others), and those read their own MCP config. Set up the agent T3 Code uses, then use it from T3 Code as usual.

**If T3 Code runs Codex**: Terminal

```bash
codex mcp add justedit -- npx -y @withevergrow/justedit mcp
```

**If T3 Code runs Claude Code (in your project folder)**: Terminal

```bash
claude mcp add --transport stdio --scope project justedit -- npx -y @withevergrow/justedit mcp
```

**Then paste this prompt into T3 Code**: T3 Code

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- For another agent, use its entry on this list. T3 Code’s docs do not name an MCP file of its own, so this follows its provider pages.
- Check: Check in the underlying agent (`codex mcp list` or `claude mcp list`), then start a thread in T3 Code.
- Project instructions: Whatever the underlying agent reads (AGENTS.md for Codex, CLAUDE.md for Claude Code).
- Source: https://github.com/pingdotgg/t3code

<a id="openclaw"></a>
## OpenClaw

OpenClaw is a personal agent that runs outside your project, so tell the server which folder holds your designs.

**Add the server**: Terminal

```bash
openclaw mcp add justedit --command npx --arg -y --arg @withevergrow/justedit --arg mcp --arg --root --arg /absolute/path/to/your/designs
```

**Or add it to the config**: ~/.openclaw/openclaw.json (JSON5), under mcp.servers

```json5
{
  mcp: {
    servers: {
      justedit: { command: "npx", args: ["-y", "@withevergrow/justedit", "mcp", "--root", "/absolute/path/to/your/designs"], enabled: true }
    }
  }
}
```

**Then paste this prompt into OpenClaw**: OpenClaw

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- The key is mcp.servers, not mcpServers.
- Check: Run `openclaw mcp probe justedit`: it opens a connection and lists the tools.
- Project instructions: AGENTS.md in the OpenClaw workspace (by default ~/.openclaw/workspace/AGENTS.md), not in your repository.
- Source: https://docs.openclaw.ai/tools/mcp

<a id="hermes"></a>
## Hermes Agent

Hermes reads MCP servers from its YAML config.

**Add the server**: ~/.hermes/config.yaml

```yaml
mcp_servers:
  justedit:
    command: "npx"
    args: ["-y", "@withevergrow/justedit", "mcp", "--root", "/absolute/path/to/your/designs"]
```

**Then paste this prompt into Hermes Agent**: Hermes Agent

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Hermes passes the server only the environment you configure; if it cannot find Chrome, add `env: { LE_BROWSER: "/path/to/chrome" }`.
- Check: Run `hermes mcp test justedit`, or `/reload-mcp` in a session. Tools appear as mcp_justedit_….
- Project instructions: HERMES.md or AGENTS.md in the project.
- Source: https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp

<a id="windsurf"></a>
## Windsurf (Devin Desktop)

Windsurf is now Devin Desktop. Current builds read .devin/mcp_config.json.

**Add the server**: Terminal, in your project folder

```bash
devin mcp add justedit -s project -- npx -y @withevergrow/justedit mcp
```

**Or add it to the project file**: .devin/mcp_config.json (user: ~/.config/devin/mcp_config.json)

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Then paste this prompt into Windsurf (Devin Desktop)**: Windsurf (Devin Desktop)

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Older Windsurf builds read the same JSON from ~/.codeium/windsurf/mcp_config.json.
- Check: Agents window → Customize → MCPs, then refresh: justedit is listed.
- Project instructions: AGENTS.md or .devin/rules/*.md (older .windsurfrules files are still read).
- Source: https://docs.devin.ai/desktop/cascade/mcp

<a id="cline"></a>
## Cline

Open the file from Cline’s MCP Servers button → Configure → Configure MCP Servers.

**Add the server**: cline_mcp_settings.json

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"],
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

**Then paste this prompt into Cline**: Cline

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Check: The MCP Servers panel shows justedit with a green dot.
- Project instructions: .clinerules/ or AGENTS.md.
- Source: https://docs.cline.bot/mcp/configuring-mcp-servers

<a id="gemini-cli"></a>
## Gemini CLI

Google now offers Antigravity CLI to free-tier users; Gemini CLI still works the same way.

**Add the server (project scope)**: Terminal, in your project folder

```bash
gemini mcp add justedit npx -y @withevergrow/justedit mcp
```

**Or add it to the settings**: .gemini/settings.json (or ~/.gemini/settings.json)

```json
{
  "mcpServers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Then paste this prompt into Gemini CLI**: Gemini CLI

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- A local server only connects in a trusted folder (`gemini trust`).
- Check: Run `gemini mcp list`, or type `/mcp` in a session.
- Project instructions: GEMINI.md (copy agent-kit/gemini/GEMINI.md).
- Source: https://geminicli.com/docs/tools/mcp-server/

<a id="copilot"></a>
## GitHub Copilot

Agent mode in VS Code and Copilot CLI run the server on your machine.

**VS Code agent mode**: .vscode/mcp.json in the workspace (the key is "servers")

```json
{
  "servers": {
    "justedit": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp"]
    }
  }
}
```

**Copilot CLI**: Terminal (writes ~/.copilot/mcp-config.json)

```bash
copilot mcp add justedit -- npx -y @withevergrow/justedit mcp
```

**Then paste this prompt into GitHub Copilot**: GitHub Copilot

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Copilot coding agent on github.com runs on GitHub’s servers, so it can only use the published npm package, not a copy on your computer: Settings → Copilot → MCP servers, with "type": "local" and "tools": ["*"].
- Check: VS Code: Command Palette → MCP: List Servers. CLI: `copilot mcp list`.
- Project instructions: .github/copilot-instructions.md or AGENTS.md.
- Source: https://code.visualstudio.com/docs/agents/reference/mcp-configuration

<a id="zed"></a>
## Zed

Zed calls MCP servers context servers.

**Add the server**: Zed settings.json (zed: open settings)

```json
{
  "context_servers": {
    "justedit": {
      "command": "npx",
      "args": ["-y", "@withevergrow/justedit", "mcp", "--root", "/absolute/path/to/your/designs"],
      "env": {}
    }
  }
}
```

**Then paste this prompt into Zed**: Zed

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Check: Agent panel → Settings → MCP Servers: a green dot means “Server is active”.
- Project instructions: .rules or AGENTS.md.
- Source: https://zed.dev/docs/ai/mcp

<a id="continue"></a>
## Continue

MCP tools work in Continue’s agent mode.

**Add a server block**: .continue/mcpServers/justedit.yaml

```yaml
name: JustEdit
version: 0.0.1
schema: v1
mcpServers:
  - name: justedit
    type: stdio
    command: npx
    args: ["-y", "@withevergrow/justedit", "mcp"]
```

**Then paste this prompt into Continue**: Continue

```
Use the justedit MCP server to make or edit a JustEdit design in poster.jedesign.json.
First read the resource justedit://docs/agent-cli. Then:
1. If poster.jedesign.json exists, call design_read and change layers by id; otherwise call design_new with a size preset.
2. Change it with design_apply in small batches: layout, then text, then colour.
3. Call design_check and fix every problem it reports.
4. Call design_render, look at the picture and fix spacing, alignment and contrast.
5. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` (or tell me to) so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- Switch the chat to Agent mode; MCP tools are not offered in Chat mode.
- Check: Continue has no server list; ask the agent to list the justedit tools.
- Project instructions: .continue/rules/.
- Source: https://docs.continue.dev/customize/deep-dives/mcp

<a id="cli"></a>
## Any agent with a terminal

No MCP? Any agent that can run commands can use the command line instead (Aider, Goose, Amp, Kiro and others).

**Check the setup**: Terminal

```bash
npx -y @withevergrow/justedit doctor
```

**The loop the agent runs**: Terminal

```bash
npx -y @withevergrow/justedit new poster.jedesign.json --preset instagram-portrait
npx -y @withevergrow/justedit apply poster.jedesign.json ops.json
npx -y @withevergrow/justedit check poster.jedesign.json
npx -y @withevergrow/justedit render poster.jedesign.json -o poster.png
npx -y @withevergrow/justedit link poster.jedesign.json
```

**Then paste this prompt into Any agent with a terminal**: Your agent

```
Use the JustEdit command line to make or edit a design in poster.jedesign.json. Read docs/AGENT-CLI.md (or `npx -y @withevergrow/justedit help`) first. Use `npx -y @withevergrow/justedit show` to read it, `npx -y @withevergrow/justedit apply` with small batches of operations, `npx -y @withevergrow/justedit check` until there are no problems, and `npx -y @withevergrow/justedit render -o preview.png` to look at it. When it looks right, run `npx -y @withevergrow/justedit link poster.jedesign.json` so I can watch and edit it in my browser.
Brief: not given yet. Before doing anything, ask me what I want to make or edit first, and offer 3 or 4 example choices: a social media post, a poster or flyer, a photo with the background removed, or a PDF job such as merging or signing.
```

- `npx -y @withevergrow/justedit help` lists every command; docs/AGENT-CLI.md explains the operations.
- Check: `npx -y @withevergrow/justedit doctor` prints ok for every check.
- Project instructions: AGENTS.md (copy agent-kit/AGENTS.md).
- Source: https://justedit.io/agent-cli/


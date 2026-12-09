# JustEdit MCP server: client setup

`justedit mcp` is a Model Context Protocol server on stdio. It gives an agent tools to create, change, check and look at JustEdit designs (`.jedesign.json`), using the real editor in a headless Chrome, Edge or Chromium. It only reads and writes files under the folder it is started in (or `--root`), and the engine cannot reach the network.

Needs: Node 20+, and Chrome, Edge, Chromium or Brave (or set `LE_BROWSER` to the browser's path). Check with `npx @withevergrow/justedit doctor` (published package) or `node tools/le-cli/bin/justedit.js doctor` (checkout).

Every snippet below uses `npx -y @withevergrow/justedit mcp`, which installs the public package. From a checkout of this repository, use `node` with the absolute path of `tools/le-cli/bin/justedit.js` instead, as in `claude-code.mcp.json`'s second entry.

**Every agent, copy-paste:** `docs/AGENT-SETUP.md` (and the "Connect your agent" section on `/agent-cli/` and `/ai-agents/`, the copy-paste blocks on https://agents.justedit.io/ and the home page, and the studio agent panel, Connect) has the exact file or command, where it goes, how to check it loaded and a ready prompt for Claude Code, Claude Desktop, Codex, OpenCode, Antigravity, Cursor, T3 Code, OpenClaw, Hermes Agent, Windsurf (Devin Desktop), Cline, Gemini CLI, GitHub Copilot, Zed, Continue, and any agent with a terminal. Those formats were checked against each tool's documentation on 2026-11-26. The files below are the same snippets for the most common ones.

| Client | File here | Where it goes |
|---|---|---|
| Claude Code | `claude-code.mcp.json` | `.mcp.json` in the project root, or run the command below |
| Cursor | `cursor.mcp.json` | `.cursor/mcp.json` in the project (or `~/.cursor/mcp.json`) |
| Codex CLI | `codex.config.toml` | append to `~/.codex/config.toml` |
| OpenCode | `opencode.json` | `opencode.json` in the project root (merge `mcp.servers`) |
| Gemini CLI | `gemini.settings.json` | `.gemini/settings.json` in the project (merge `mcpServers`) |
| Antigravity | `gemini.settings.json`'s `mcpServers` | `.agents/mcp_config.json` in the workspace, or `~/.gemini/config/mcp_config.json` |

Claude Code, one command:

```bash
claude mcp add --transport stdio --scope project justedit -- npx -y @withevergrow/justedit mcp
# from a checkout:
claude mcp add --transport stdio --scope project justedit -- node /absolute/path/to/justedit/tools/le-cli/bin/justedit.js mcp
```

Tools: `design_new`, `design_read`, `design_apply`, `design_check`, `design_render` (returns an image), `design_find`, `catalog_search`, `design_make`, `design_bulk` (Create many: one design per CSV row, as a PDF or a zip), `photos_batch` (the same look on many photos), `photos_cutout` (remove backgrounds on this computer: see-through PNGs with a quality report), `pdf_tools` (merge, split, extract, delete, rotate, compress, fill, watermark, sign, protect, unlock, OCR, info), `design_validate`, `design_link`, `design_link_status`, `design_link_attach`, `notes_read`, `notes_resolve`, `models_list`, `models_pull`, `doctor`, `sessions`, `file_inspect` (look at a file someone sent you before anything opens it: kind, pages, photos, the sites its pictures would come from, what is hidden inside; nothing is opened or downloaded). Resources: the format guide, the agent guide, the JSON Schema, ten examples. Prompts: `design_from_brief`, `fix_problems`. How to use them well: `docs/AGENT-CLI.md`.

Options (append after `mcp`): `--root <dir>` (default: the folder the client starts the server in), `--browser <path>`, `--allow-path <dir>` (an extra folder to read photos and other inputs from; nothing is written there), `--allow-host <host>` (let the engine download images from that https host; default none).

## Status of these snippets

Tested here: the official MCP TypeScript SDK client (`@modelcontextprotocol/sdk` 1.32) over stdio, and the repository's own protocol tests. **Not tested here** (none of these clients can run in the build sandbox): Claude Code, Cursor, Codex, OpenCode, Gemini CLI, Antigravity. The file formats follow each client's documentation as of late 2026; if a client changed its format, its own docs win. To try one:

1. `node tools/le-cli/bin/justedit.js doctor` → all checks `ok`.
2. Put the snippet in place, restart the client, and list its MCP servers (Claude Code: `/mcp`; Cursor: Settings → MCP; Codex: `codex mcp list`; Gemini CLI: `/mcp`).
3. Ask: "Use justedit to make a 1080×1350 poster for a bake sale in poster.jedesign.json, check it and show me a render."
4. You should see `design_new`, `design_apply`, `design_check` and `design_render` calls and a picture of the poster.

# MCP workbench (track `mcp`)

A real MCP server and client using the official Python SDK, `mcp` 2.3.0 (`MCPServer`, formerly `FastMCP`;
speaks spec 2026-07-28 and falls back to the legacy `initialize` handshake for 2025-era clients).

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows   (source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt

python client.py --memory       # in-memory client <-> server, no subprocess
python client.py                # client launches server.py as a stdio subprocess
python server.py --http         # terminal 1: Streamable HTTP on http://127.0.0.1:8000/mcp
python client.py --http         # terminal 2
```

Expected (`client.py`):

```text
tools: ['search_notes', 'add_note']
search: {'matches': [{'id': 1, 'title': 'MCP primitives', ...}], 'total': 1}
duplicate -> is_error: True | Error executing tool add_note: A note titled 'Transports' already exists. ...
added: {'id': 3, 'title': 'Auth', 'body': 'OAuth 2.1 + PRM', 'tags': []}
index: 1: MCP primitives | 2: Transports | 3: Auth
prompt: Summarize this note in one sentence.
```

## MCP Inspector

```bash
mcp dev server.py                                   # SDK CLI: starts the Inspector wired to this server
npx @modelcontextprotocol/inspector python server.py   # or run the Inspector directly (needs Node)
```

Open the URL it prints (it includes a session token), then List Tools, call `add_note` twice with the same
title to see `isError: true`, and open Resources -> Templates -> `notes://{note_id}`.

## Claude Code

```bash
claude mcp add notes-demo -- python "C:/full/path/workbench/ai-lab/mcp/server.py"
claude mcp list
# HTTP instead:  claude mcp add --transport http notes-demo http://127.0.0.1:8000/mcp
```

Or commit a project-scoped `.mcp.json`:

```json
{ "mcpServers": { "notes-demo": { "command": "python", "args": ["workbench/ai-lab/mcp/server.py"] } } }
```

In a session, `/mcp` shows status; ask "search my notes for mcp".

## Claude Desktop

Settings -> Developer -> Edit Config opens `claude_desktop_config.json`
(Windows `%APPDATA%\Claude\claude_desktop_config.json`, macOS `~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "notes-demo": {
      "command": "C:/full/path/.venv/Scripts/python.exe",
      "args": ["C:/full/path/workbench/ai-lab/mcp/server.py"]
    }
  }
}
```

Use absolute paths (Desktop does not start in your project folder) and the venv's python so `mcp` is importable.
Restart Desktop fully. Logs: `%APPDATA%\Claude\logs\mcp-server-notes-demo.log` (`~/Library/Logs/Claude/` on macOS).

## Gotchas

* Never `print()` to stdout in a stdio server: stdout is the JSON-RPC channel. Log to stderr.
* Raise `ToolError` for messages the model should see; other exceptions are reported with their text hidden.
* The from-scratch protocol implementation that explains every message lives in `content/mcp/`.

"""A small but realistic MCP server built with the official Python SDK (mcp 2.x, MCPServer).

Run it:
  python server.py                      # stdio (what Claude Desktop / Claude Code launch)
  python server.py --http               # Streamable HTTP on http://127.0.0.1:8000/mcp
  mcp dev server.py                     # open it in the MCP Inspector
"""
import sys
from typing import Annotated

from pydantic import BaseModel, Field
from mcp.server.mcpserver import MCPServer, Context
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer(
    "notes-demo",
    instructions="A tiny note store. Use search_notes before add_note to avoid duplicates.",
)

NOTES: dict[int, dict] = {
    1: {"id": 1, "title": "MCP primitives", "body": "tools, resources, prompts", "tags": ["mcp"]},
    2: {"id": 2, "title": "Transports", "body": "stdio and Streamable HTTP", "tags": ["mcp", "http"]},
}


class Note(BaseModel):
    id: int
    title: str
    body: str
    tags: list[str]


class SearchResult(BaseModel):
    matches: list[Note]
    total: int


@mcp.tool()
def search_notes(
    query: Annotated[str, Field(description="Case-insensitive substring matched against title and body", min_length=1)],
    limit: Annotated[int, Field(ge=1, le=20, description="Max results")] = 5,
) -> SearchResult:
    """Search notes by text. Returns at most `limit` notes, newest first."""
    q = query.lower()
    hits = [Note(**n) for n in reversed(NOTES.values()) if q in n["title"].lower() or q in n["body"].lower()]
    return SearchResult(matches=hits[:limit], total=len(hits))


@mcp.tool()
async def add_note(title: str, body: str, ctx: Context, tags: list[str] | None = None) -> Note:
    """Create a note. Titles must be unique; on a duplicate the tool returns an error explaining how to fix it."""
    if any(n["title"].lower() == title.lower() for n in NOTES.values()):
        # Raising ToolError inside a tool becomes a CallToolResult with is_error=True (a tool execution error),
        # which the model can read and self-correct from. It is NOT a JSON-RPC protocol error.
        # Any OTHER exception is also is_error=True, but its text is hidden ("Error executing tool add_note").
        raise ToolError(f"A note titled {title!r} already exists. Pick a different title or call search_notes.")
    await ctx.report_progress(1, 2, "validating")
    nid = max(NOTES) + 1
    NOTES[nid] = {"id": nid, "title": title, "body": body, "tags": tags or []}
    await ctx.report_progress(2, 2, "saved")
    return Note(**NOTES[nid])


@mcp.resource("notes://{note_id}", mime_type="application/json")
def note_resource(note_id: int) -> str:
    """One note as JSON (a resource template)."""
    return Note(**NOTES[int(note_id)]).model_dump_json()


@mcp.resource("notes://index")
def notes_index() -> str:
    """A plain-text index of all notes."""
    return "\n".join(f"{n['id']}: {n['title']}" for n in NOTES.values())


@mcp.prompt()
def summarize_note(note_id: int) -> str:
    """Ask the model to summarize one note."""
    n = NOTES[int(note_id)]
    return f"Summarize this note in one sentence.\n\nTitle: {n['title']}\n\n{n['body']}"


if __name__ == "__main__":
    if "--http" in sys.argv:
        mcp.run(transport="streamable-http", host="127.0.0.1", port=8000)
    else:
        mcp.run()  # stdio: NEVER print() to stdout here; stdout is the protocol channel. Log to stderr.

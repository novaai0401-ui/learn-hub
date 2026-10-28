"""Official-SDK client: launches server.py over stdio, discovers and calls its primitives.

  python client.py              # stdio subprocess
  python client.py --memory     # in-memory, no subprocess (handy for tests)
  python client.py --http       # connect to `python server.py --http`
"""
import asyncio
import sys

from mcp import Client, StdioServerParameters


async def main() -> None:
    if "--memory" in sys.argv:
        from server import mcp as target
    elif "--http" in sys.argv:
        target = "http://127.0.0.1:8000/mcp"
    else:
        target = StdioServerParameters(command=sys.executable, args=["server.py"])

    async with Client(target) as client:
        tools = await client.list_tools()
        print("tools:", [t.name for t in tools.tools])
        r = await client.call_tool("search_notes", {"query": "mcp"})
        print("search:", r.structured_content)
        r = await client.call_tool("add_note", {"title": "Transports", "body": "dup"})
        print("duplicate -> is_error:", r.is_error, "|", r.content[0].text)
        r = await client.call_tool("add_note", {"title": "Auth", "body": "OAuth 2.1 + PRM"})
        print("added:", r.structured_content)
        res = await client.read_resource("notes://index")
        print("index:", res.contents[0].text.replace("\n", " | "))
        p = await client.get_prompt("summarize_note", {"note_id": "1"})
        print("prompt:", p.messages[0].content.text.splitlines()[0])


if __name__ == "__main__":
    asyncio.run(main())

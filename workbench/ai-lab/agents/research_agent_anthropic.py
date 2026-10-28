"""Tool-using research agent with the Anthropic Messages API (capstone of the agents track, real version).

    pip install -r requirements.txt
    export ANTHROPIC_API_KEY=...          # PowerShell: $env:ANTHROPIC_API_KEY="..."
    python research_agent_anthropic.py "How does LangGraph persist state and how are handoffs modelled?"

Set ANTHROPIC_MODEL to a current model id from the Anthropic models overview page.
The loop is the one built from scratch in module 02: model -> tool_use -> tool_result -> model.
"""
import json
import os
import sys

import anthropic

MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-4-5")
MAX_TURNS = 12

DOCS = {
    "d1": ("LangGraph persistence", "LangGraph persists graph state with checkpointers keyed by a thread id."),
    "d2": ("Claude Agent SDK tools", "The Claude Agent SDK runs custom tools as in-process MCP servers."),
    "d3": ("OpenAI Agents SDK handoffs", "The OpenAI Agents SDK models handoffs as tool calls named transfer_to_agent."),
    "d4": ("Prompt caching prices", "Anthropic cache reads cost one tenth of the base input token price."),
}
MEMORY: list[dict] = []


def _words(s: str) -> set[str]:
    return {w.strip(".,?").lower() for w in s.split()}


def search(query: str) -> list[dict]:
    q = _words(query)
    ranked = sorted(DOCS, key=lambda d: -len(q & _words(" ".join(DOCS[d]))))
    return [{"id": d, "title": DOCS[d][0]} for d in ranked[:2] if q & _words(" ".join(DOCS[d]))]


def read(doc_id: str) -> str:
    if doc_id not in DOCS:
        raise KeyError(f"no document {doc_id}; use an id returned by search")
    return DOCS[doc_id][1]


def save_note(question: str, fact: str, source: str) -> str:
    if source not in DOCS:
        raise ValueError("source must be a document id you have read")
    MEMORY.append({"question": question, "fact": fact, "source": source})
    return "saved"


IMPLS = {"search": search, "read": read, "save_note": save_note}
TOOLS = [
    {"name": "search",
     "description": "Search the knowledge base. Returns up to 2 {id, title}. If results look off-topic, rewrite the query once.",
     "input_schema": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}},
    {"name": "read",
     "description": "Read one document by an id returned from search.",
     "input_schema": {"type": "object", "properties": {"doc_id": {"type": "string"}}, "required": ["doc_id"]}},
    {"name": "save_note",
     "description": "Save a verified fact with the id of the document it came from.",
     "input_schema": {"type": "object",
                      "properties": {"question": {"type": "string"}, "fact": {"type": "string"},
                                     "source": {"type": "string"}},
                      "required": ["question", "fact", "source"]}},
]
SYSTEM = """You are a research agent.
<method>Split the question into sub-questions. For each: search, read the best hit, save_note the fact
with its source id. If nothing relevant appears after one rewritten query, say NOT FOUND for it.</method>
<rules>Answer only from documents you read in this conversation. Never use outside knowledge.</rules>
<output>Numbered findings, each ending with [doc_id], then a line "Sources: ...".</output>"""


def run(question: str) -> str:
    client = anthropic.Anthropic()
    messages = [{"role": "user", "content": question}]
    for turn in range(1, MAX_TURNS + 1):
        resp = client.messages.create(model=MODEL, max_tokens=2048, system=SYSTEM, tools=TOOLS, messages=messages)
        print(f"[turn {turn}] stop_reason={resp.stop_reason} in={resp.usage.input_tokens} out={resp.usage.output_tokens}")
        messages.append({"role": "assistant", "content": resp.content})
        if resp.stop_reason == "max_tokens":
            raise RuntimeError("reply truncated; raise max_tokens")
        if resp.stop_reason != "tool_use":
            return "".join(b.text for b in resp.content if b.type == "text")
        results = []
        for block in resp.content:
            if block.type != "tool_use":
                continue
            try:
                out, is_error = json.dumps(IMPLS[block.name](**block.input)), False
            except Exception as e:  # return errors to the model instead of crashing the loop
                out, is_error = f"{type(e).__name__}: {e}", True
            print(f"   {block.name}({block.input}) -> {out[:80]}")
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": out, "is_error": is_error})
        messages.append({"role": "user", "content": results})
    return "Stopped: max turns reached."


if __name__ == "__main__":
    q = " ".join(sys.argv[1:]) or "How does LangGraph persist state and how are handoffs modelled in the OpenAI Agents SDK?"
    print(run(q))
    print("memory:", json.dumps(MEMORY, indent=1))

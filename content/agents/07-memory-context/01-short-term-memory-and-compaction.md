---
title: Short-term memory, summarization and compaction
description: The context window is the agent's working memory and it fills up. Sliding windows, summarization, compaction that never splits a tool call from its result, tool-result clearing, and what the real SDKs do.
minutes: 15
objectives:
  - Explain why long agent runs degrade (cost, limits, context rot)
  - Implement compaction under a token budget that keeps tool pairs intact
  - Compare sliding windows, summaries, tool-result clearing and note files
---

## Explain it like I'm 10

A model can only read a limited amount of text at once. For an agent, that window is its working memory, and long tasks fill it up. So you have to shrink old parts of the conversation without breaking anything important.

It is like a small whiteboard during a long lesson. When it fills up, you rub out old details and write a short summary in the corner. But if you rubbed out a question and left its answer, the answer would make no sense. So questions and answers are rubbed out together.

Tiny example: a window holds 100 lines and you have used 95. You replace 60 old lines with a 5-line summary, and replace a long old file result with "[result cleared, re-run read_file to see]". Old tool results go first, because they are usually most of the text and can be fetched again.

Words to know:
- Context window: the most text a model can read in one go.
- Working memory: the part of memory used for the task right now.
- Sliding window: keep only the newest messages.
- Summarization: replacing old messages with a short summary.
- Compaction: shrinking the conversation while keeping it valid.
- Tool pair: a tool request and its result, which must stay together.
- Context rot: models getting worse as the window gets very full.

## Working memory = the message list

Everything the model knows in a turn is in the context: system prompt, tool definitions, history, tool
results. Long runs hit three walls:

1. **Hard limit**: the context window (1M tokens on current Claude models, 200K on Haiku 4.5 and older
   models; similar ranges elsewhere).
2. **Cost and latency**: every turn re-sends everything (module 01).
3. **Context rot**: accuracy at retrieving and using information drops as the context grows; models
   attend less reliably to the middle ("lost in the middle", Liu et al. 2023). Anthropic's context
   engineering post treats context as a **finite attention budget**.

## Strategies

| Strategy | How | Trade-off |
|---|---|---|
| Sliding window | keep last N messages | cheap; forgets the goal and early facts |
| Summarize / compact | replace old turns with an LLM summary | keeps gist; lossy, costs a call |
| Tool-result clearing | replace old bulky tool outputs with a stub ("[result cleared, re-run read_file to see]") | very effective: tool output is most of the tokens |
| Structured notes | the agent writes `NOTES.md` / a todo list and re-reads it | survives compaction; needs a memory tool |
| Sub-agents | delegate exploration; only the distilled result comes back | isolates context, costs more tokens overall |

Real systems: Claude Code and the Claude Agent SDK auto-compact the conversation near the limit. The
Anthropic API offers server-side **compaction** (beta `compact-2026-01-12`; it returns a `compaction`
block you must pass back by appending the full `resp.content`), **context editing** that clears old tool
results or thinking blocks (beta `context-management-2025-06-27`, strategy `clear_tool_uses_20250919`),
and a GA **memory tool** (`memory_20250818`) whose file store you host. LangChain 1.x has a summarization
middleware; the OpenAI Agents SDK has sessions with trimming options. Beta names change; check the
docs.

## The invariant: never split a tool pair

If compaction drops an assistant `tool_calls` turn but keeps its `tool` results (or the reverse), the
next API call fails. Cut only at **turn boundaries**: before a `user` message or an assistant message
without pending tool results.

```python run
def summarize(msgs):
    # stand-in for an LLM summarization call
    tools = [m["content"] for m in msgs if m["role"] == "tool"]
    return f"SUMMARY: {len(msgs)} earlier messages; tool results: {', '.join(tools)}"

def compact(messages, budget):
    head = messages[:1]                         # the original goal is always kept
    body = messages[1:]
    if count_tokens(messages) <= budget:
        return messages
    keep = []
    for i in range(len(body) - 1, -1, -1):      # walk back from the newest message
        trial = [body[i]] + keep
        if count_tokens(head + trial) > budget * 0.6:
            break
        keep = trial
    while keep and keep[0]["role"] == "tool":   # do not start on an orphan tool result
        keep = keep[1:]
    dropped = body[: len(body) - len(keep)]
    return head + [{"role": "user", "content": summarize(dropped)}] + keep

msgs = [{"role": "user", "content": "Research the three cheapest GPUs and compare them."}]
for i in range(1, 6):
    msgs += [{"role": "assistant", "content": f"searching {i}", "tool_calls": [call("search", f"c{i}", q=str(i))]},
             {"role": "tool", "tool_call_id": f"c{i}", "content": f"gpu{i} costs {100 * i} dollars"}]
print("before:", len(msgs), "messages,", count_tokens(msgs), "tokens")
out = compact(msgs, budget=60)
print("after: ", len(out), "messages,", count_tokens(out), "tokens")
for m in out:
    print(" ", m["role"], "|", m["content"])
```

## Exercise: tool-result clearing

Write `clear_old_results(messages, keep_last)` that replaces the `content` of every `tool` message
except the last `keep_last` with `"[cleared]"` (return new dicts; do not mutate the input). Keep ids, so
pairing stays valid.

```python exercise id=clear
def clear_old_results(messages, keep_last=1):
    # TODO
    return messages

msgs = [{"role": "user", "content": "go"}]
for i in range(1, 4):
    msgs += [{"role": "assistant", "content": "", "tool_calls": [call("read", f"c{i}", path=f"f{i}")]},
             {"role": "tool", "tool_call_id": f"c{i}", "content": f"contents of file {i} " * 3}]
out = clear_old_results(msgs, keep_last=1)
print([m["content"][:20] for m in out if m["role"] == "tool"])
print([m["tool_call_id"] for m in out if m["role"] == "tool"])
print("input untouched:", msgs[2]["content"][:8])
print("tokens", count_tokens(msgs), "->", count_tokens(out))
```

```text expect id=clear
['[cleared]', '[cleared]', 'contents of file 3 c']
['c1', 'c2', 'c3']
input untouched: contents
tokens 65 -> 43
```

```python solution id=clear
def clear_old_results(messages, keep_last=1):
    tool_idx = [i for i, m in enumerate(messages) if m["role"] == "tool"]
    to_clear = set(tool_idx[:-keep_last] if keep_last else tool_idx)
    return [dict(m, content="[cleared]") if i in to_clear else dict(m) for i, m in enumerate(messages)]

msgs = [{"role": "user", "content": "go"}]
for i in range(1, 4):
    msgs += [{"role": "assistant", "content": "", "tool_calls": [call("read", f"c{i}", path=f"f{i}")]},
             {"role": "tool", "tool_call_id": f"c{i}", "content": f"contents of file {i} " * 3}]
out = clear_old_results(msgs, keep_last=1)
print([m["content"][:20] for m in out if m["role"] == "tool"])
print([m["tool_call_id"] for m in out if m["role"] == "tool"])
print("input untouched:", msgs[2]["content"][:8])
print("tokens", count_tokens(msgs), "->", count_tokens(out))
```

Token check by hand: user `"go"` = 1 word + 4 = 5; each assistant has empty content, so 0 + 4 = 4;
each tool result is `"contents of file N "` three times = 12 words + 4 = 16. Before: 5 + 3*4 + 3*16 = 65.
After clearing two results (`"[cleared]"` is 1 word + 4 = 5): 5 + 12 + 5 + 5 + 16 = 43.

## Interview check

**Q: Why not just use a model with a 1M-token window?**
> Cost and latency scale with input, and quality degrades with long contexts (context rot, lost in the middle). Curating context still wins; big windows are a safety margin, not a strategy.

**Q: What breaks if compaction cuts in the wrong place?**
> Orphaned tool results or tool calls without results, which the API rejects, plus losing the goal or constraints. Cut on turn boundaries and always keep the original task and key decisions.

**Q: Which tokens should you drop first?**
> Old, bulky tool results (file contents, search pages) that the agent has already acted on. They are the majority of tokens and can be re-fetched.

**Q: How does a summary lose information, and how do you mitigate it?**
> The summarizer drops details it thinks unimportant (ids, exact numbers, user constraints). Use a structured summary template (goal, decisions, open questions, key facts with ids), keep recent turns verbatim, and keep notes files the agent maintains.

**Q: What is the trade-off of sub-agents for context?**
> Each sub-agent explores in its own clean context and returns a summary, keeping the lead's context small; total tokens rise (Anthropic reported multi-agent research using far more tokens than single-agent chat) and coordination gets harder.

```python setup
# Hidden helpers shared by every lesson in this track (shown in full in 01/03).
import json

def count_tokens(messages):
    """Crude, deterministic token count: words + 4 per message (real tokenizers differ)."""
    n = 0
    for m in messages:
        c = m.get("content", "")
        n += len((c if isinstance(c, str) else json.dumps(c, sort_keys=True)).split()) + 4
    return n

class ScriptedLLM:
    """Deterministic stand-in for a chat model.
    Each call returns {"text": str, "tool_calls": [{"id", "name", "args"}]}.
    The reply comes from `policy(messages, tools)` if given, else the next item of `script`."""
    def __init__(self, script=None, policy=None, name="fake-model"):
        self.script = list(script or [])
        self.policy = policy
        self.name = name
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
    def __call__(self, messages, tools=None, **kw):
        self.calls += 1
        self.input_tokens += count_tokens(messages)
        if self.policy is not None:
            reply = self.policy(messages, tools or [], **kw)
        elif self.script:
            reply = self.script.pop(0)
        else:
            reply = {"text": "(script exhausted)"}
        reply = {"text": reply.get("text", ""), "tool_calls": list(reply.get("tool_calls", []))}
        self.output_tokens += len(reply["text"].split()) + 5 * len(reply["tool_calls"])
        return reply

def call(name, id="c1", **args):
    """Build one tool call the way a model would emit it."""
    return {"id": id, "name": name, "args": args}

def last_user(messages):
    return next(m["content"] for m in reversed(messages) if m["role"] == "user")

def tool_results(messages):
    """All tool-result messages so far, oldest first."""
    return [m for m in messages if m["role"] == "tool"]
```

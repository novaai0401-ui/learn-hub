---
title: Messages and state in the real APIs
description: The exact wire formats for tool calling in the Anthropic Messages API and OpenAI Chat Completions / Responses APIs, a real tool loop for each, and a converter from a neutral format.
minutes: 15
objectives:
  - Write a correct tool loop against the Anthropic and OpenAI SDKs
  - Explain tool_use / tool_result blocks and their pairing rules
  - Convert a neutral history into each provider's format
---

## Explain it like I'm 10

When your code talks to a real model service, the conversation must be written in that company's exact format. Anthropic and OpenAI both support tools, but they wrap tool requests and tool results in slightly different envelopes.

It is like posting letters to two countries. Both deliver mail, but one wants the address on the front and the other wants it on the back with a different stamp. If you keep your own neutral notes, you can copy them onto either country's form.

Tiny example: the model asks for a weather tool and gets back "sunny". In one format, the result goes into a user message as a block that says "tool result for request 7: sunny". In the other, it goes in a separate message marked as a tool reply for call 7. Same meaning, different wrapping.

Words to know:
- API: the set of rules for how your code talks to a service over the internet.
- Message: one entry in the conversation, with a role such as user or assistant.
- Content block: one piece inside a message, like text or a tool request.
- Tool use id: a label that links a tool result to the request it answers.
- Wire format: the exact shape of the data sent over the network.
- Converter: code that translates one format into another.

## Anthropic Messages API

* Request: `system` (top-level string or blocks), `messages` (alternating `user` / `assistant`),
  `tools` (`name`, `description`, `input_schema`), optional `tool_choice`.
* Response: `content` is a **list of blocks**; a tool request is a `tool_use` block
  `{"type": "tool_use", "id": "toolu_...", "name": ..., "input": {...}}` and `stop_reason == "tool_use"`.
* You reply with a **user** message whose content holds one `tool_result` block per call:
  `{"type": "tool_result", "tool_use_id": ..., "content": "...", "is_error": false}`.
  All results for one assistant turn go in **one** user message, and tool_result blocks must come first
  in that message.

```python
import anthropic, json
client = anthropic.Anthropic()
MODEL = "claude-opus-5-5"     # current default id (Oct 2026); check the models overview

def run(goal, tools, impls, max_turns=10):
    messages = [{"role": "user", "content": goal}]
    for _ in range(max_turns):
        resp = client.messages.create(model=MODEL, max_tokens=2048, system="You are a careful assistant.",
                                      tools=tools, messages=messages)
        messages.append({"role": "assistant", "content": resp.content})   # keep ALL blocks, incl. thinking
        if resp.stop_reason != "tool_use":
            return "".join(b.text for b in resp.content if b.type == "text")
        results = []
        for b in resp.content:
            if b.type == "tool_use":
                try:
                    out, err = json.dumps(impls[b.name](**b.input)), False
                except Exception as e:
                    out, err = f"{type(e).__name__}: {e}", True
                results.append({"type": "tool_result", "tool_use_id": b.id, "content": out, "is_error": err})
        messages.append({"role": "user", "content": results})
    raise RuntimeError("max turns")
```

The Python SDK also ships a beta **tool runner** (`client.beta.messages.tool_runner(...)` with
`@beta_tool`-decorated functions) that runs this loop for you; check the current docs before relying on it.

## OpenAI Chat Completions

* Tools: `{"type": "function", "function": {"name", "description", "parameters", "strict": true}}`.
* Response: `choice.message.tool_calls = [{"id": "call_...", "type": "function", "function": {"name", "arguments": "<JSON string>"}}]`,
  `finish_reason == "tool_calls"`.
* Reply: append the assistant message, then one `{"role": "tool", "tool_call_id": ..., "content": ...}` per call.

```python
from openai import OpenAI
client = OpenAI()
msgs = [{"role": "user", "content": goal}]
while True:
    r = client.chat.completions.create(model="gpt-4.1", messages=msgs, tools=tools)
    m = r.choices[0].message
    msgs.append(m)
    if not m.tool_calls:
        break
    for tc in m.tool_calls:
        args = json.loads(tc.function.arguments)          # may raise: validate!
        msgs.append({"role": "tool", "tool_call_id": tc.id, "content": json.dumps(impls[tc.function.name](**args))})
```

The newer **Responses API** (`client.responses.create`) uses `input` items: the model emits
`function_call` items (`call_id`, `name`, `arguments`) and you send back
`{"type": "function_call_output", "call_id": ..., "output": ...}`. It can also keep state server-side
with `previous_response_id`. Model names change often; use whatever current model your account offers.

## Converting a neutral history

Frameworks keep a neutral format and convert per provider. This converter turns our format into
Anthropic's, merging consecutive tool results into one user message.

```python run
def to_anthropic(messages):
    out = []
    for m in messages:
        if m["role"] == "user":
            out.append({"role": "user", "content": m["content"]})
        elif m["role"] == "assistant":
            blocks = [{"type": "text", "text": m["content"]}] if m["content"] else []
            blocks += [{"type": "tool_use", "id": t["id"], "name": t["name"], "input": t["args"]}
                       for t in m.get("tool_calls", [])]
            out.append({"role": "assistant", "content": blocks})
        elif m["role"] == "tool":
            block = {"type": "tool_result", "tool_use_id": m["tool_call_id"], "content": m["content"]}
            if out and out[-1]["role"] == "user" and isinstance(out[-1]["content"], list):
                out[-1]["content"].append(block)
            else:
                out.append({"role": "user", "content": [block]})
    return out

history = [
    {"role": "user", "content": "weather in Paris and Oslo?"},
    {"role": "assistant", "content": "Checking both.", "tool_calls": [call("weather", "t1", city="Paris"), call("weather", "t2", city="Oslo")]},
    {"role": "tool", "tool_call_id": "t1", "content": "18C"},
    {"role": "tool", "tool_call_id": "t2", "content": "4C"},
]
for m in to_anthropic(history):
    print(json.dumps(m))
```

## Exercise: convert to OpenAI Chat format

Write `to_openai` producing assistant messages with `tool_calls` in OpenAI's shape (arguments as a JSON
string with sorted keys, `"type": "function"`) and `content` set to `None` when the text is empty.
Tool messages map directly.

```python exercise id=openai
def to_openai(messages):
    out = []
    for m in messages:
        # TODO
        pass
    return out

history = [
    {"role": "user", "content": "weather in Paris?"},
    {"role": "assistant", "content": "", "tool_calls": [call("weather", "t1", city="Paris", unit="C")]},
    {"role": "tool", "tool_call_id": "t1", "content": "18C"},
]
for m in to_openai(history):
    print(json.dumps(m))
```

```text expect id=openai
{"role": "user", "content": "weather in Paris?"}
{"role": "assistant", "content": null, "tool_calls": [{"id": "t1", "type": "function", "function": {"name": "weather", "arguments": "{\"city\": \"Paris\", \"unit\": \"C\"}"}}]}
{"role": "tool", "tool_call_id": "t1", "content": "18C"}
```

```python solution id=openai
def to_openai(messages):
    out = []
    for m in messages:
        if m["role"] == "assistant":
            msg = {"role": "assistant", "content": m["content"] or None}
            if m.get("tool_calls"):
                msg["tool_calls"] = [{"id": t["id"], "type": "function",
                                      "function": {"name": t["name"], "arguments": json.dumps(t["args"], sort_keys=True)}}
                                     for t in m["tool_calls"]]
            out.append(msg)
        elif m["role"] == "tool":
            out.append({"role": "tool", "tool_call_id": m["tool_call_id"], "content": m["content"]})
        else:
            out.append({"role": m["role"], "content": m["content"]})
    return out

history = [
    {"role": "user", "content": "weather in Paris?"},
    {"role": "assistant", "content": "", "tool_calls": [call("weather", "t1", city="Paris", unit="C")]},
    {"role": "tool", "tool_call_id": "t1", "content": "18C"},
]
for m in to_openai(history):
    print(json.dumps(m))
```

## Interview check

**Q: Where do tool results go in the Anthropic API?**
> In the next **user** message, as `tool_result` blocks with `tool_use_id` matching each `tool_use` id, all results for that turn in one message and placed before any text. Set `is_error: true` for failures.

**Q: Why must you keep the full assistant `content` (not just the text) in history?**
> The tool_use blocks must be present for the results to pair with, and with extended thinking the thinking blocks (with their signatures) must be passed back unchanged during a tool-use turn, or the API rejects the request.

**Q: What is different about OpenAI's tool call arguments?**
> They are a JSON string generated by the model, so you must parse and validate them; with `strict: true` and a strict-compatible schema, structured outputs guarantee they match the schema.

**Q: Chat Completions vs Responses API for agents?**
> Responses is OpenAI's newer agent-oriented API: typed input/output items (`function_call`, `function_call_output`), built-in tools, and optional server-side conversation state via `previous_response_id`. Chat Completions is stateless message lists. The OpenAI Agents SDK uses Responses by default.

**Q: How do you stay provider-neutral?**
> Keep an internal message/tool format and convert at the edge (or use a gateway like LiteLLM or a framework's model abstraction). Test the converters, because pairing rules differ per provider.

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

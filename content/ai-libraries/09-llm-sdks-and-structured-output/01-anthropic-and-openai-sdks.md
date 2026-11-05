---
title: The Anthropic and OpenAI Python SDKs
description: Messages and Responses APIs, system prompts, tool-use loops, native structured outputs, retries, timeouts and async clients, with a scripted fake client you can run.
minutes: 17
objectives:
  - Call the Anthropic Messages API and the OpenAI Responses API
  - Run a complete tool-use loop and return tool results correctly
  - Configure retries, timeouts and async clients for production
---

## Explain it like I'm 10

**What it is for:** an **SDK** (software development kit) is a ready-made library for talking to a company's
service. The `anthropic` and `openai` SDKs let your Python program send a conversation to Claude or GPT and get the
reply back.

**Analogy:** writing letters to a very smart pen pal. Each letter contains the whole conversation so far (the model
does not remember past letters on its own). Sometimes the pen pal writes back "please look up the weather in Pune
for me and tell me the answer". That is a **tool call**. Your program does the lookup, writes back the result (the
**tool result**), and the pen pal then finishes its answer. Going back and forth like this until the pen pal is done is
the **tool-use loop**.

**Words:** a **system prompt** is the standing instructions ("you are a helpful support agent"); **tokens** are the
word-pieces you pay for; **max_tokens** caps how long the reply may be.

## Anthropic: the Messages API

```python
import anthropic
client = anthropic.Anthropic()            # reads ANTHROPIC_API_KEY; max_retries=2 and a timeout by default

resp = client.messages.create(
    model="claude-sonnet-5-5",            # keep model ids in config; check the models page for current ids
    max_tokens=1024,                      # required
    system="You are a concise assistant.",
    messages=[{"role": "user", "content": "Weather in Pune?"}],
    tools=[{"name": "get_weather", "description": "Current weather for a city",
            "input_schema": {"type": "object", "properties": {"city": {"type": "string"}},
                             "required": ["city"]}}],
)
print(resp.stop_reason)                   # "end_turn", "tool_use", "max_tokens", "stop_sequence", ...
for block in resp.content:                # a list of typed blocks: text, tool_use, thinking, ...
    if block.type == "tool_use":
        print(block.id, block.name, block.input)

# send the result back: the assistant turn verbatim, then a user turn with tool_result blocks
messages = [{"role": "user", "content": "Weather in Pune?"},
            {"role": "assistant", "content": resp.content},
            {"role": "user", "content": [{"type": "tool_result", "tool_use_id": block.id, "content": "31C, humid"}]}]
final = client.messages.create(model="claude-sonnet-5-5", max_tokens=1024, tools=tools, messages=messages)
print(final.content[0].text, final.usage.input_tokens, final.usage.output_tokens)
```

Force a specific tool for structured extraction with `tool_choice={"type": "tool", "name": "record_ticket"}`.
Anthropic also has native structured outputs (stable, no beta header). On the raw request the parameter is
`output_config={"format": {"type": "json_schema", "schema": {...}}}`; the older beta form `output_format` (with the
`structured-outputs-2025-11-13` header) is deprecated. The Python SDK's recommended helper takes a Pydantic class:

```python
r = client.messages.parse(model="claude-sonnet-5-5", max_tokens=1024,   # example id
                          messages=[{"role": "user", "content": "Extract: 'login broken, urgent'"}],
                          output_format=Ticket)                         # helper arg; sent as output_config.format
print(r.parsed_output)                                                  # a Ticket instance
```

The SDK also has a tool runner helper (`client.beta.messages.tool_runner`) that runs the tool loop for you.

## OpenAI: the Responses API

```python
from openai import OpenAI
from pydantic import BaseModel
client = OpenAI()                         # reads OPENAI_API_KEY

r = client.responses.create(model="gpt-6-luna", instructions="Be concise.", input="Name two rivers.")
print(r.output_text)

class Ticket(BaseModel):
    title: str
    priority: str
parsed = client.responses.parse(model="gpt-6-luna", input="Extract: 'login broken, urgent'", text_format=Ticket)
print(parsed.output_parsed)               # a Ticket instance

# tools: function calls come back as output items of type "function_call"
tools = [{"type": "function", "name": "get_weather", "description": "Weather for a city",
          "parameters": {"type": "object", "properties": {"city": {"type": "string"}},
                         "required": ["city"], "additionalProperties": False}, "strict": True}]
r = client.responses.create(model="gpt-6-luna", input=[{"role": "user", "content": "Weather in Pune?"}], tools=tools)
call = next(o for o in r.output if o.type == "function_call")
r2 = client.responses.create(model="gpt-6-luna", tools=tools, previous_response_id=r.id,
                             input=[{"type": "function_call_output", "call_id": call.call_id, "output": "31C"}])
print(r2.output_text)
```

`responses.parse(..., text_format=Model)` returns the parsed object as `output_parsed` (or `None` when nothing was
parsed). Model ids in this lesson (`claude-sonnet-5-5`, `gpt-6-luna`) are **examples** that were current in November
2026: ids retire on a schedule (for example `gpt-5-mini` is scheduled to shut down in December 2026), so read them from
config and check the provider's models and deprecations pages.

The older Chat Completions API (`client.chat.completions.create`, with `messages` and `choices[0].message`) is still
supported and is what most OpenAI-compatible servers (vLLM, Ollama, llama-server) implement.

## Production settings

```python
client = anthropic.Anthropic(max_retries=4, timeout=60.0)      # retries 408/409/429/5xx with backoff
aclient = anthropic.AsyncAnthropic()                            # await aclient.messages.create(...)
client.with_options(timeout=5.0).messages.create(...)           # per-call override
try:
    ...
except anthropic.RateLimitError: ...                            # 429: back off, respect retry-after
except anthropic.APIStatusError as e: print(e.status_code, e.response.headers.get("request-id"))
```

* Use the async client with `asyncio.gather` and a semaphore for fan-out, not threads around the sync client.
* Log the request id from every error; support teams need it.
* Prompt caching (`cache_control` on stable prefix blocks in Anthropic; automatic prefix caching in OpenAI) cuts cost
  and latency for long, repeated system prompts and documents.
* Count tokens before sending large inputs (`client.messages.count_tokens(...)`).

## Runnable: the tool loop against a scripted fake

The fake returns the same block shapes as the Anthropic SDK. The loop is the production loop.

```python run
import json
from types import SimpleNamespace as NS

script = [
    NS(stop_reason="tool_use", content=[NS(type="text", text="Let me check."),
                                        NS(type="tool_use", id="tu_1", name="get_weather", input={"city": "Pune"})]),
    NS(stop_reason="tool_use", content=[NS(type="tool_use", id="tu_2", name="convert", input={"c": 31})]),
    NS(stop_reason="end_turn", content=[NS(type="text", text="It is 31C (87.8F) in Pune.")]),
]
class FakeMessages:
    def __init__(self): self.calls = []
    def create(self, **kw):
        self.calls.append(json.loads(json.dumps(kw["messages"], default=lambda o: o.__dict__)))
        return script[len(self.calls) - 1]
client = NS(messages=FakeMessages())

TOOLS = {"get_weather": lambda city: f"31C in {city}", "convert": lambda c: f"{c * 9 / 5 + 32}F"}

def run(user_text, max_turns=5):
    messages = [{"role": "user", "content": user_text}]
    for _ in range(max_turns):
        resp = client.messages.create(model="m", max_tokens=512, messages=messages)
        messages.append({"role": "assistant", "content": resp.content})
        if resp.stop_reason != "tool_use":
            return "".join(b.text for b in resp.content if b.type == "text")
        results = []
        for b in resp.content:
            if b.type == "tool_use":
                try:
                    out, err = TOOLS[b.name](**b.input), False
                except Exception as e:
                    out, err = f"error: {e}", True
                results.append({"type": "tool_result", "tool_use_id": b.id, "content": out, "is_error": err})
        messages.append({"role": "user", "content": results})
    raise RuntimeError("too many turns")

print(run("Weather in Pune in Fahrenheit?"))
print("API calls:", len(client.messages.calls))
print("last request roles:", [m["role"] for m in client.messages.calls[-1]])
```

## Exercise: convert a tool definition between providers

Write `to_openai(anthropic_tool)` that converts an Anthropic tool definition into a Responses API function tool with
`strict: True`. Strict mode requires `additionalProperties: False` and every property listed in `required`. Print the
result's keys, required list and `additionalProperties`.

```python exercise id=convert
import copy

def to_openai(tool):
    # TODO
    return {}

t = {"name": "search", "description": "Search docs",
     "input_schema": {"type": "object", "properties": {"q": {"type": "string"}, "k": {"type": "integer"}},
                      "required": ["q"]}}
o = to_openai(t)
print(sorted(o))
print(o["parameters"]["required"], o["parameters"]["additionalProperties"], o["type"])
print(t["input_schema"]["required"])
```

```text expect id=convert
['description', 'name', 'parameters', 'strict', 'type']
['k', 'q'] False function
['q']
```

```python solution id=convert
import copy

def to_openai(tool):
    params = copy.deepcopy(tool["input_schema"])
    params["required"] = sorted(params.get("properties", {}))
    params["additionalProperties"] = False
    return {"type": "function", "name": tool["name"], "description": tool["description"],
            "parameters": params, "strict": True}

t = {"name": "search", "description": "Search docs",
     "input_schema": {"type": "object", "properties": {"q": {"type": "string"}, "k": {"type": "integer"}},
                      "required": ["q"]}}
o = to_openai(t)
print(sorted(o))
print(o["parameters"]["required"], o["parameters"]["additionalProperties"], o["type"])
print(t["input_schema"]["required"])
```

The last line checks you did not mutate the input (hence `deepcopy`). In strict mode an optional field is expressed as
required with a nullable type, such as `{"type": ["integer", "null"]}`.

## Exercise: which errors to retry

Write `should_retry(status)` that encodes the SDKs' retry policy for HTTP status codes: retry 408 (timeout), 409
(conflict), 429 (rate limit) and every 5xx including Anthropic's 529 (overloaded); never retry other 4xx.

```python exercise id=retry
def should_retry(status):
    # TODO
    return False

for s in [400, 401, 404, 408, 409, 429, 500, 503, 529]:
    print(s, should_retry(s))
```

```text expect id=retry
400 False
401 False
404 False
408 True
409 True
429 True
500 True
503 True
529 True
```

```python solution id=retry
def should_retry(status):
    return status in (408, 409, 429) or status >= 500

for s in [400, 401, 404, 408, 409, 429, 500, 503, 529]:
    print(s, should_retry(s))
```

A 400 or 404 will fail the same way every time, and 401 means a bad key, so retrying them only burns quota and hides
the bug.

## Interview check

**Q: Walk through a tool-use round trip in the Anthropic API.**
> Send messages plus `tools`. If `stop_reason == "tool_use"`, append the assistant's full `content` (all blocks, unchanged) as an assistant turn, run each `tool_use` block, then send one user turn containing a `tool_result` block per call with the matching `tool_use_id` (and `is_error: true` on failure). Repeat until `end_turn`, with a turn limit.

**Q: What does the model "remember" between calls?**
> Nothing, with the Messages API: you resend the conversation each time. The OpenAI Responses API can store state server-side and chain with `previous_response_id`. Either way, the context window and token cost grow with history, so long chats need trimming or summarization.

**Q: Which errors should you retry?**
> 429 (rate limit, honouring `retry-after`), 408, 409, 5xx, 529 (overloaded) and connection errors, with exponential backoff and jitter. The SDKs do this by default (2 retries). Do not retry 400s (bad request) or 401/403.

**Q: How do you get guaranteed JSON out of these APIs?**
> Use native structured outputs (OpenAI `responses.parse` with a Pydantic model or `strict` function tools; Anthropic's structured outputs or a forced tool via `tool_choice`), then still validate with Pydantic, because the schema guarantees shape, not truth.

**Q: How do you make many calls concurrently?**
> The async client with `asyncio.gather` behind an `asyncio.Semaphore` sized to your rate limit, plus retries. For large offline jobs, use the Message Batches API (Anthropic) or Batch API (OpenAI), which costs about half and returns within 24 hours.

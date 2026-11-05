---
title: Streaming responses and SSE events
description: Server-sent events, the Anthropic and OpenAI stream event types, accumulating text and partial tool-call JSON, and cancellation.
minutes: 15
objectives:
  - Parse a server-sent event stream correctly
  - Accumulate text deltas and partial JSON tool inputs
  - Handle cancellation, errors mid-stream and usage reporting
---

## Explain it like I'm 10

**What it is for:** showing the answer as it is being written, instead of making the user stare at a spinner.

**Analogy:** a friend reading a story to you over the phone, sentence by sentence, instead of writing the whole story
and posting it. Each little piece is an **event**. Some events say "a new paragraph starts", most say "here are the
next few words" (a **delta**), and the last says "the end". **SSE** (server-sent events) is the simple text format used
for these pieces: each piece is a few lines like `event: ...` and `data: ...`, followed by a blank line.

**Tiny example:** the answer "Hello there" might arrive as `"Hel"`, `"lo th"`, `"ere"`.

## The real APIs

```python
# Anthropic: high-level helper
with client.messages.stream(model="claude-sonnet-5-5", max_tokens=512,
                            messages=[{"role": "user", "content": "Tell a short story"}]) as stream:
    for text in stream.text_stream:
        print(text, end="", flush=True)
    final = stream.get_final_message()          # full Message with usage, stop_reason, content blocks

# Anthropic: raw events (create(..., stream=True))
# message_start -> content_block_start -> content_block_delta* -> content_block_stop -> ... -> message_delta -> message_stop
# deltas: {"type": "text_delta", "text": ...} or {"type": "input_json_delta", "partial_json": ...} for tool inputs
# plus periodic "ping" events, and an "error" event (e.g. overloaded_error) that can arrive mid-stream

# OpenAI Responses API
stream = client.responses.create(model="gpt-6-luna", input="Tell a short story", stream=True)
for event in stream:
    if event.type == "response.output_text.delta":
        print(event.delta, end="")
    elif event.type == "response.completed":
        usage = event.response.usage
```

On the wire, each event is SSE:

```text
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}

```

Rules of the format: lines starting with `data:` belong to the current event (several `data:` lines join with
newlines); an empty line ends the event; lines starting with `:` are comments (keep-alives). Network chunks do not
respect event boundaries.

## Runnable: an SSE parser and accumulator

```python run
import json

wire = (
    'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12}}}\n\n'
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n'
    ': keep-alive\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Checking"}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" now."}}\n\n'
    'event: content_block_start\ndata: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"tu_1","name":"get_weather","input":{}}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\\"ci"}}\n\n'
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"ty\\": \\"Pune\\"}"}}\n\n'
    'event: content_block_stop\ndata: {"type":"content_block_stop","index":1}\n\n'
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":21}}\n\n'
    'event: message_stop\ndata: {"type":"message_stop"}\n\n'
)

def sse_events(chunks):
    buf = ""
    for chunk in chunks:
        buf += chunk
        while "\n\n" in buf:
            raw, buf = buf.split("\n\n", 1)
            name, data = None, []
            for line in raw.split("\n"):
                if line.startswith(":"):
                    continue
                if line.startswith("event:"):
                    name = line[6:].strip()
                elif line.startswith("data:"):
                    data.append(line[5:].lstrip())
            if data:
                yield name, json.loads("\n".join(data))

chunks = [wire[i:i + 50] for i in range(0, len(wire), 50)]     # arbitrary network slicing
blocks, partial, stop = {}, {}, None
for name, ev in sse_events(chunks):
    if name == "content_block_start":
        blocks[ev["index"]] = dict(ev["content_block"])
    elif name == "content_block_delta":
        d = ev["delta"]
        if d["type"] == "text_delta":
            blocks[ev["index"]]["text"] += d["text"]
        else:
            partial[ev["index"]] = partial.get(ev["index"], "") + d["partial_json"]
    elif name == "content_block_stop" and ev["index"] in partial:
        blocks[ev["index"]]["input"] = json.loads(partial.pop(ev["index"]))   # parse only when complete
    elif name == "message_delta":
        stop = ev["delta"]["stop_reason"]
print(blocks[0]["text"])
print(blocks[1]["name"], blocks[1]["input"], stop)
```

Never `json.loads` a partial tool input until its block stops. For live UIs that want to show arguments as they
stream, use a partial-JSON parser and treat the result as provisional.

## Cancellation and failure

* When the user presses Stop, close the stream (leave the `with` block, or call `stream.close()`). The server stops
  generating and you stop paying for further output tokens.
* An `error` event can arrive after you have already shown text. Keep what was streamed, mark it as incomplete, and
  offer retry. Do not silently retry and stream a different answer on top.
* Usage arrives at the start (input tokens) and in the final `message_delta` (output tokens). Record both for cost
  tracking even on cancelled streams.
* Through proxies, disable response buffering (for example `X-Accel-Buffering: no` on nginx), or the stream arrives
  all at once.

## Exercise: time to first token

Given a list of `(ms_since_request, event_name, text)` tuples, compute time to first token (the time of the first
non-empty text delta), total time (the time of `message_stop`), and output characters per second after the first
token, rounded to 1 decimal.

```python exercise id=ttft
def stats(events):
    # TODO: return (ttft_ms, total_ms, chars_per_sec_after_first)
    return None

events = [(120, "message_start", ""), (450, "text_delta", "Hello"), (700, "text_delta", " world, "),
          (950, "text_delta", "how are you?"), (1000, "message_stop", "")]
print(stats(events))
```

```text expect id=ttft
(450, 1000, 45.5)
```

```python solution id=ttft
def stats(events):
    first = next(t for t, name, text in events if name == "text_delta" and text)
    total = next(t for t, name, _ in events if name == "message_stop")
    chars = sum(len(text) for _, name, text in events if name == "text_delta")
    return (first, total, round(chars / ((total - first) / 1000), 1))

events = [(120, "message_start", ""), (450, "text_delta", "Hello"), (700, "text_delta", " world, "),
          (950, "text_delta", "how are you?"), (1000, "message_stop", "")]
print(stats(events))
```

By hand: 5 + 8 + 12 = 25 characters over 550 ms gives 45.5 characters per second.

## Exercise: SSE parsing edge cases

Write `parse(wire)` for a complete SSE body: events are separated by a blank line; `data:` lines in one event join
with `
`; lines starting with `:` are comments; an event with no `event:` line has the default name `"message"`;
one optional space after the colon is removed. Return a list of `(name, data)` and skip events with no data.

```python exercise id=sse
def parse(wire):
    events = []
    # TODO
    return events

wire = "event: note\ndata: line one\ndata: line two\n\n: keep-alive\n\ndata: {\"n\": 1}\n\n"
for e in parse(wire):
    print(repr(e))
```

```text expect id=sse
('note', 'line one\nline two')
('message', '{"n": 1}')
```

```python solution id=sse
def parse(wire):
    events = []
    for raw in wire.split("\n\n"):
        name, data = "message", []
        for line in raw.split("\n"):
            if not line or line.startswith(":"):
                continue
            field, _, value = line.partition(":")
            value = value[1:] if value.startswith(" ") else value
            if field == "event":
                name = value
            elif field == "data":
                data.append(value)
        if data:
            events.append((name, "\n".join(data)))
    return events

wire = "event: note\ndata: line one\ndata: line two\n\n: keep-alive\n\ndata: {\"n\": 1}\n\n"
for e in parse(wire):
    print(repr(e))
```

The keep-alive comment produces an event with no data, so it is skipped. Forgetting the default name `message` is the
usual bug when a server (the OpenAI Chat Completions stream, for example) sends `data:` lines without `event:`.

## Interview check

**Q: Why stream at all, if total time is the same?**
> Perceived latency is dominated by time to first token. Users read while the rest is generated, can cancel early, and see that the system is working. For tool-using agents you can also show progress ("searching...") as events arrive.

**Q: Why can't you parse each SSE chunk as it arrives?**
> TCP delivers byte slices that do not align with events: a chunk can end in the middle of a JSON object or contain three events. Buffer until the blank line that ends an event, and join multiple `data:` lines.

**Q: How are tool-call arguments streamed?**
> As `input_json_delta` fragments (Anthropic) or `response.function_call_arguments.delta` (OpenAI) that are only valid JSON when concatenated. Accumulate per block index and parse at block stop.

**Q: The user cancels halfway. What should happen server-side?**
> Close the upstream stream so generation stops, record the usage so far, persist the partial message flagged as interrupted, and keep the conversation consistent so the next turn knows the last answer was cut off.

**Q: Streaming works locally but arrives in one burst in production. Why?**
> Something buffers the response: a reverse proxy (nginx, a CDN), compression middleware, or a serverless platform without streaming support. Disable buffering and compression for the route and send the right headers (`Content-Type: text/event-stream`, `Cache-Control: no-cache`).

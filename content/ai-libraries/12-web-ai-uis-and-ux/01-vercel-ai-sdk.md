---
title: The Vercel AI SDK and streaming chat UIs
description: streamText on the server, useChat on the client, UI message parts, tools and the UI message stream protocol, plus a Python FastAPI backend that speaks to a web chat UI.
minutes: 17
objectives:
  - Write a Next.js route with streamText and createUIMessageStreamResponse (AI SDK 7)
  - Render useChat messages by parts (text, tool calls, sources)
  - Serve a compatible stream from a Python backend
---

## Explain it like I'm 10

**What it is for:** the **Vercel AI SDK** is a TypeScript library (TypeScript is JavaScript with types, the language of
web pages) for building chat apps in the browser that stream answers from any AI provider.

**Analogy:** a walkie-talkie set. The **server** half (`streamText`) talks to the AI and passes along each word as it
arrives. The **browser** half (`useChat`) listens and updates the screen. Both halves agree on a simple code for
what each crackle means: "here is some text", "a tool is being used", "here is a source". That shared code is the
**stream protocol**. A message is made of **parts**, like a lunchbox with compartments: a text part, a tool part, a
sources part.

**Words:** **React** is a library for building web pages from components; a **hook** (like `useChat`) is a React
function that keeps state for a component; a **route** is a URL on your server, like `/api/chat`.

**Tiny example:** the user types "Weather in Pune?". The page shows a "checking weather" tool part, then the text
"It is 31C" streaming in.

## Server: a Next.js route

The `ai` package on npm is on major **7** (7.0.x, Node 22 or newer, ESM-only). The code below follows the AI SDK 7
docs and the "Migrate AI SDK 6.x to 7.0" guide on ai-sdk.dev.

```ts
// app/api/chat/route.ts  (AI SDK 7)
import { streamText, convertToModelMessages, tool, isStepCount, toUIMessageStream,
         createUIMessageStreamResponse, type UIMessage } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  const result = streamText({
    model: anthropic("claude-sonnet-5-5"),               // example id; keep ids in config
    instructions: "You are a support assistant. Cite sources.",   // v7 name; `system` is a deprecated alias
    messages: await convertToModelMessages(messages),    // async (since v6)
    tools: {
      getWeather: tool({
        description: "Weather for a city",
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city }) => ({ city, tempC: 31 }),
      }),
    },
    stopWhen: isStepCount(5),                            // v7 name for stepCountIs: tool call -> result -> answer
    abortSignal: req.signal,                             // stop the model when the client disconnects
    onEnd: ({ usage }) => console.log(usage),            // v7 name for onFinish
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
}
```

v6 to v7 changes worth naming in an interview (from the migration guide):

| v6 | v7 |
|---|---|
| `system:` | `instructions:` (`system` still accepted, deprecated); system messages inside `messages` are rejected unless `allowSystemInMessages: true` |
| `stepCountIs(n)` | `isStepCount(n)` (a codemod renames it) |
| `result.toUIMessageStreamResponse()` and other result-level helpers | top-level `createUIMessageStreamResponse`, `toUIMessageStream`, `pipeUIMessageStreamToResponse`, `createTextStreamResponse` (the result methods are deprecated) |
| `result.fullStream` | `result.stream` (`fullStream` is a deprecated alias) |
| `onFinish` / `onStepFinish` | `onEnd` / `onStepEnd` |
| `experimental_telemetry` | `telemetry`; OpenTelemetry moved to `@ai-sdk/otel` |
| `usage.cachedInputTokens`, `usage.reasoningTokens` | `usage.inputTokenDetails.cacheReadTokens`, `usage.outputTokenDetails.reasoningTokens` |
| tool `needsApproval` | the `toolApproval` setting |

The client side (`useChat`, `DefaultChatTransport`, `sendMessage`, `status`, `parts`) is unchanged in the current docs.

## Client: useChat

```tsx
"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useState } from "react";

export default function Chat() {
  const { messages, sendMessage, status, stop, error, regenerate } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const [input, setInput] = useState("");
  return (
    <div>
      {messages.map((m) => (
        <div key={m.id} className={m.role}>
          {m.parts.map((part, i) => {
            switch (part.type) {
              case "text": return <Markdown key={i}>{part.text}</Markdown>;
              case "tool-getWeather":
                return part.state === "output-available"
                  ? <WeatherCard key={i} {...part.output} />
                  : <Spinner key={i} label="Checking weather..." />;
              case "source-url": return <Citation key={i} href={part.url} title={part.title} />;
              default: return null;
            }
          })}
        </div>
      ))}
      {status === "streaming" && <button onClick={() => stop()}>Stop</button>}
      {error && <button onClick={() => regenerate()}>Retry</button>}
      <form onSubmit={(e) => { e.preventDefault(); sendMessage({ text: input }); setInput(""); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} disabled={status !== "ready"} />
      </form>
    </div>
  );
}
```

* Since v5, messages are rendered from **`parts`**, not a single `content` string. Code that reads `message.content`
  compiles but shows nothing. This is the most common migration bug.
* `status` moves through `submitted`, `streaming`, `ready` and `error`. Disable input while not `ready`.
* Tool parts are typed `tool-<name>` with states `input-streaming`, `input-available`, `output-available` and
  `output-error`, so you can render a skeleton while arguments stream.
* For typed objects, older code uses `generateObject` / `streamObject` (and `useObject` on the client). Recent majors
  move structured output into `generateText` / `streamText` with an `output` option; check which form your installed
  major documents before writing it from memory.

## A Python backend for a web chat UI

Many teams keep the model and RAG logic in Python. The UI message stream is SSE with JSON payloads, so a FastAPI
endpoint can produce it. Set the header `x-vercel-ai-ui-message-stream: v1` so the client knows the protocol.

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import json, uuid

app = FastAPI()

def sse(obj):
    return f"data: {json.dumps(obj)}\n\n"

@app.post("/api/chat")
async def chat(body: dict):
    async def gen():
        mid, tid = str(uuid.uuid4()), "t1"
        yield sse({"type": "start", "messageId": mid})
        yield sse({"type": "text-start", "id": tid})
        async for token in llm_stream(body["messages"]):
            yield sse({"type": "text-delta", "id": tid, "delta": token})
        yield sse({"type": "text-end", "id": tid})
        yield sse({"type": "finish"})
        yield "data: [DONE]\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"x-vercel-ai-ui-message-stream": "v1", "Cache-Control": "no-cache"})
```

Alternatively, the client can use `TextStreamChatTransport` with a backend that streams plain text, giving up tool
and source parts.

## Runnable: reducing a UI message stream into parts

This is what `useChat` does internally with the events: build a message out of typed parts.

```python run
import json

wire = [
    {"type": "start", "messageId": "m1"},
    {"type": "tool-input-start", "toolCallId": "c1", "toolName": "getWeather"},
    {"type": "tool-input-available", "toolCallId": "c1", "toolName": "getWeather", "input": {"city": "Pune"}},
    {"type": "tool-output-available", "toolCallId": "c1", "output": {"tempC": 31}},
    {"type": "text-start", "id": "t1"},
    {"type": "text-delta", "id": "t1", "delta": "It is "},
    {"type": "text-delta", "id": "t1", "delta": "31C in Pune."},
    {"type": "text-end", "id": "t1"},
    {"type": "source-url", "sourceId": "s1", "url": "https://example.com/weather", "title": "Weather feed"},
    {"type": "finish"},
]

def reduce(events):
    msg = {"id": None, "parts": []}
    text_idx, tool_idx = {}, {}
    for e in events:
        t = e["type"]
        if t == "start":
            msg["id"] = e["messageId"]
        elif t == "text-start":
            text_idx[e["id"]] = len(msg["parts"]); msg["parts"].append({"type": "text", "text": ""})
        elif t == "text-delta":
            msg["parts"][text_idx[e["id"]]]["text"] += e["delta"]
        elif t == "tool-input-start":
            tool_idx[e["toolCallId"]] = len(msg["parts"])
            msg["parts"].append({"type": f"tool-{e['toolName']}", "state": "input-streaming"})
        elif t == "tool-input-available":
            msg["parts"][tool_idx[e["toolCallId"]]].update(state="input-available", input=e["input"])
        elif t == "tool-output-available":
            msg["parts"][tool_idx[e["toolCallId"]]].update(state="output-available", output=e["output"])
        elif t == "source-url":
            msg["parts"].append({"type": "source-url", "url": e["url"], "title": e["title"]})
    return msg

for line in [f"data: {json.dumps(e)}" for e in wire][:2]:
    print(line)
m = reduce(wire)
for p in m["parts"]:
    print(p)
```

## Exercise: render parts to plain text

Write `render(parts)` that returns one string per part: text parts as their text; a tool part in
`input-streaming` or `input-available` state as `"[running <tool>...]"`; in `output-available` state as
`"[<tool> -> <output>]"`; a `source-url` as `"[source: <title>]"`. The tool name is the part type without the
`tool-` prefix.

```python exercise id=render
def render(parts):
    out = []
    # TODO
    return out

parts = [
    {"type": "tool-getWeather", "state": "input-available", "input": {"city": "Pune"}},
    {"type": "tool-search", "state": "output-available", "output": {"hits": 2}},
    {"type": "text", "text": "It is 31C."},
    {"type": "source-url", "url": "https://x", "title": "Feed"},
]
for line in render(parts):
    print(line)
```

```text expect id=render
[running getWeather...]
[search -> {'hits': 2}]
It is 31C.
[source: Feed]
```

```python solution id=render
def render(parts):
    out = []
    for p in parts:
        t = p["type"]
        if t == "text":
            out.append(p["text"])
        elif t.startswith("tool-"):
            name = t[len("tool-"):]
            if p["state"] == "output-available":
                out.append(f"[{name} -> {p['output']}]")
            else:
                out.append(f"[running {name}...]")
        elif t == "source-url":
            out.append(f"[source: {p['title']}]")
    return out

parts = [
    {"type": "tool-getWeather", "state": "input-available", "input": {"city": "Pune"}},
    {"type": "tool-search", "state": "output-available", "output": {"hits": 2}},
    {"type": "text", "text": "It is 31C."},
    {"type": "source-url", "url": "https://x", "title": "Feed"},
]
for line in render(parts):
    print(line)
```

## Interview check

**Q: Why does the AI SDK model messages as parts?**
> An assistant turn is not just text: it contains reasoning, tool calls with streaming inputs and outputs, sources, files and custom data. Parts make each renderable and typed, so the UI can show a tool card, a citation or a reasoning panel in order.

**Q: What does `convertToModelMessages` do?**
> It turns UI messages (with parts, UI-only data and tool states) into the model message format providers accept. Since AI SDK 6 it is async (still so in v7), because tools can convert their outputs asynchronously. Never send UI messages straight to a provider.

**Q: How do you stop generation when the user closes the tab?**
> Pass `req.signal` as `abortSignal` to `streamText`. When the client disconnects, the request is aborted and the upstream provider stream is closed, which also stops token billing. On the client, `stop()` aborts the fetch.

**Q: How do you persist chats?**
> Save UI messages (not model messages) per chat id, for example in the finish callback of the UI message stream (pass `originalMessages` so it returns the full updated list), and load them as `messages` when the chat page opens. Check the exact callback name for your SDK major: v7 renamed `onFinish` to `onEnd` on `streamText`. Store them in the same parts shape you render.

**Q: Your backend is Python. Can you still use `useChat`?**
> Yes. Implement the UI message stream protocol (SSE events like `start`, `text-delta`, `finish`, with the `x-vercel-ai-ui-message-stream: v1` header) from FastAPI, or use `TextStreamChatTransport` with a plain text stream if you do not need tools and sources.

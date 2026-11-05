---
title: Chainlit
description: Chainlit's async chat lifecycle (on_chat_start, on_message), streaming tokens, Steps for showing agent work, user sessions, auth and feedback, and how it compares with Gradio and Streamlit.
minutes: 13
objectives:
  - Write an async Chainlit app that streams tokens
  - Show intermediate agent steps with cl.Step
  - Compare Chainlit, Gradio and Streamlit for an AI chat use case
---

## Explain it like I'm 10

**What it is for:** Chainlit is a Python library made only for chat apps, especially ones where the AI does several
steps (searching, calling tools) before answering, and you want to show those steps.

**Analogy:** a restaurant with an open kitchen. Instead of the food just appearing, diners can watch the cook fetch
ingredients, chop and fry. Chainlit's **Steps** are those visible kitchen actions ("searched the docs", "called the
weather tool"). Its **hooks** are bells that ring at moments in the chat's life: when a chat starts, and each time a
message arrives.

**Words:** **async** means the program can wait for slow things (like an AI reply) without freezing, so it can serve
other people meanwhile. A **decorator** (the `@` line above a function) attaches the function to a hook.

**Tiny example:** a function marked `@cl.on_message` runs every time the user sends a message.

## The real API

```python
import chainlit as cl
from anthropic import AsyncAnthropic

client = AsyncAnthropic()

@cl.on_chat_start
async def start():
    cl.user_session.set("history", [])                 # per-conversation state
    await cl.Message(content="Hi! Ask me about your account.").send()

@cl.step(type="tool", name="search_docs")
async def search_docs(query: str) -> str:              # appears as a collapsible step in the UI
    return "Password resets are under Settings > Security."

@cl.on_message
async def on_message(message: cl.Message):
    history = cl.user_session.get("history")
    context = await search_docs(message.content)
    history.append({"role": "user", "content": f"{message.content}\n\nContext: {context}"})
    reply = cl.Message(content="")
    async with client.messages.stream(model="claude-sonnet-5-5", max_tokens=1024, messages=history) as s:
        async for text in s.text_stream:
            await reply.stream_token(text)
    await reply.send()
    history.append({"role": "assistant", "content": reply.content})

@cl.password_auth_callback
def auth(username: str, password: str):
    return cl.User(identifier=username) if check_password(username, password) else None
```

```bash
chainlit run app.py -w        # -w reloads on file changes
```

* Built-in integrations show LangChain, LlamaIndex and OpenAI-agent steps automatically.
* Feedback (thumbs) and chat history persistence need a **data layer** (for example the SQLAlchemy data layer with
  Postgres) and authentication enabled.
* Chainlit apps can also be served on other channels (Slack, Teams, Discord) and as a copilot widget embedded in a
  website.
* Status note: the original company handed Chainlit to community maintainers in 2025. Check the project's activity
  before betting a product on it.

## Gradio, Streamlit or Chainlit?

| Need | Best fit |
|---|---|
| Model demo with sliders, images, audio, on HF Spaces | Gradio |
| Data app or dashboard with a chat panel | Streamlit |
| Chat-first app showing agent steps, with auth and history | Chainlit |
| Branded product UI with custom UX | React + Vercel AI SDK (next module) |

## Runnable: the lifecycle and steps

```python run
import asyncio

class Session(dict):
    pass

class App:
    def __init__(self):
        self.hooks, self.ui = {}, []
    def on(self, name):
        def deco(fn):
            self.hooks[name] = fn; return fn
        return deco
    def step(self, name):
        def deco(fn):
            async def wrapper(*a):
                self.ui.append(f"  [step {name}] start")
                out = await fn(*a)
                self.ui.append(f"  [step {name}] -> {out}")
                return out
            return wrapper
        return deco

app = App()

@app.on("chat_start")
async def start(session):
    session["history"] = []
    app.ui.append("bot: Hi!")

@app.step("search_docs")
async def search_docs(q):
    await asyncio.sleep(0)
    return "Settings > Security"

@app.on("message")
async def on_message(session, text):
    ctx = await search_docs(text)
    tokens = ["Go", " to", " " + ctx, "."]
    reply = ""
    for t in tokens:                                  # reply.stream_token(t)
        reply += t
    session["history"] += [text, reply]
    app.ui.append(f"bot: {reply}")

async def main():
    s = Session()
    await app.hooks["chat_start"](s)
    app.ui.append("user: how do I reset my password?")
    await app.hooks["message"](s, "how do I reset my password?")
    print("\n".join(app.ui))
    print("history length:", len(s["history"]))

asyncio.run(main())
```

## Exercise: render a step tree

Agents nest steps (a "plan" step containing tool steps). Given a flat list of `(id, parent_id, name)`, print an
indented tree, children in list order, two spaces per level.

```python exercise id=tree
def render(steps):
    lines = []
    # TODO
    return "\n".join(lines)

steps = [("1", None, "answer"), ("2", "1", "plan"), ("3", "2", "search_docs"),
         ("4", "2", "get_order"), ("5", "1", "write_reply"), ("6", None, "feedback")]
print(render(steps))
```

```text expect id=tree
answer
  plan
    search_docs
    get_order
  write_reply
feedback
```

```python solution id=tree
def render(steps):
    lines = []
    children = {}
    for sid, parent, name in steps:
        children.setdefault(parent, []).append((sid, name))
    def walk(parent, depth):
        for sid, name in children.get(parent, []):
            lines.append("  " * depth + name)
            walk(sid, depth + 1)
    walk(None, 0)
    return "\n".join(lines)

steps = [("1", None, "answer"), ("2", "1", "plan"), ("3", "2", "search_docs"),
         ("4", "2", "get_order"), ("5", "1", "write_reply"), ("6", None, "feedback")]
print(render(steps))
```

## Interview check

**Q: Why are Chainlit handlers async?**
> Each connected user is a websocket session on one event loop. Async handlers let the server wait on LLM and tool calls for many users concurrently. A blocking sync call inside a handler stalls everyone, so use async SDK clients or `cl.make_async` for sync code.

**Q: What is a Step for?**
> To make intermediate work visible and inspectable: retrieval, tool calls, sub-agent runs, with inputs and outputs. That builds user trust, and it is the debugging view developers use.

**Q: Where is per-conversation state stored?**
> In `cl.user_session`, which is scoped to the websocket session. Persisted history across sessions needs a data layer and authentication.

**Q: How would you collect feedback on answers?**
> Enable a data layer, so the UI shows thumbs on each message, and the feedback is stored with the thread and step ids. Join it with your traces to find bad answers and build eval sets.

**Q: Chainlit versus building on the Vercel AI SDK?**
> Chainlit gets a Python team a full chat UI with steps, auth and history in a day. The AI SDK gives a front-end team full control over UX, branding and integration into an existing web app, at the cost of writing the UI.

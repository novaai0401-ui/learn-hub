---
title: Gradio
description: Interface, Blocks and ChatInterface in Gradio 6, streaming with generators, state, queues and concurrency, the auto-generated API and Hugging Face Spaces.
minutes: 16
objectives:
  - Build a streaming ChatInterface and a custom Blocks layout
  - Explain Gradio 6's message format, queueing and concurrency limits
  - Call a Gradio app as an API with gradio_client
---

## Explain it like I'm 10

**What it is for:** turning a Python function into a web page that anyone can use, in a few lines, without writing
any HTML or JavaScript.

**Analogy:** a puppet show booth. Your function is the puppeteer hidden behind the curtain. Gradio builds the booth:
the window where people type (an **input component**), the stage where the answer appears (an **output
component**), and the button. **Blocks** lets you design your own booth layout; **ChatInterface** is a ready-made booth
shaped like a chat app. When your function uses `yield` to hand back the answer bit by bit, the audience sees the
answer appear live (**streaming**).

**Tiny example:** `gr.Interface(fn=lambda name: "Hi " + name, inputs="text", outputs="text").launch()` makes a
working web page.

## ChatInterface with streaming

```python
import gradio as gr
import anthropic

client = anthropic.Anthropic()

def to_text(content):                                  # Gradio 6 history content is a list of blocks
    if isinstance(content, str):
        return content
    return "".join(b.get("text", "") for b in content if b.get("type") == "text")

def respond(message, history):
    msgs = [{"role": h["role"], "content": to_text(h["content"])} for h in history]
    msgs.append({"role": "user", "content": message})
    partial = ""
    with client.messages.stream(model="claude-sonnet-5-5", max_tokens=1024, messages=msgs) as s:
        for text in s.text_stream:
            partial += text
            yield partial                              # yield the WHOLE text so far, not the delta

demo = gr.ChatInterface(respond, title="Support bot", examples=["How do I reset my password?"])
demo.queue(default_concurrency_limit=4).launch()
```

Gradio 6 facts to know:

* Chat history is **messages only**: dicts with `role` and `content`, and in `ChatInterface` the content is a list of
  blocks such as `{"type": "text", "text": ...}` (files as `{"type": "file", "file": {"path": ...}}`). The tuples
  format is gone. The `ChatInterface` API page still describes `content` as `str | {"path": ...} | component` while the
  migration guide says "always a list of blocks", so write handlers that accept both, as the exercise below does.
  `ChatInterface` no longer takes `type=`.
* `theme`, `css` and `js` moved from `gr.Blocks(...)` to `demo.launch(...)`.
* API endpoint names now come from the function name; `show_api` became `footer_links`, and per-event visibility is
  `api_visibility`.
* Streaming generators **replace** the displayed value each time, which is why you yield the accumulated text.
* While a generator runs, Submit becomes **Stop**, which cancels the generator.

## Blocks for custom layouts

```python
with gr.Blocks() as demo:
    gr.Markdown("# Ticket triage")
    with gr.Row():
        email = gr.Textbox(label="Email", lines=6)
        with gr.Column():
            priority = gr.Label(label="Priority")
            sources = gr.JSON(label="Evidence")
    history = gr.State([])                             # per-session state, not shared between users
    btn = gr.Button("Triage", variant="primary")
    btn.click(triage, inputs=[email, history], outputs=[priority, sources, history], concurrency_limit=2)
    chatbot = gr.Chatbot()                             # messages format
    chatbot.like(on_feedback, None, None)              # thumbs up/down -> gr.LikeData
demo.launch(theme=gr.themes.Soft())
```

* `gr.State` holds per-session values. A Python global is shared by **every** user, a classic bug.
* The **queue** is on by default. Each event has a `concurrency_limit` (default 1 per event), so a slow LLM call blocks
  other users of that event unless you raise it. Use `async def` handlers for I/O-bound work.
* Every app exposes an API. `from gradio_client import Client; Client("http://127.0.0.1:7860/").predict(...,
  api_name="/respond")`. Hide internal events with `api_visibility="private"`.
* `demo.launch(share=True)` creates a temporary public link through Gradio's relay. Do not do this with internal data.
  Deploy to Hugging Face Spaces, or behind your own auth with `auth=` or by mounting in FastAPI with
  `gr.mount_gradio_app(app, demo, path="/ui")`.

## Runnable: the generator contract

This simulates how Gradio consumes a streaming handler: it calls the generator, replaces the displayed value with each
yield, and can stop it early.

```python run
def respond(message, history):
    reply = f"You said '{message}'. History has {len(history)} messages."
    partial = ""
    for word in reply.split(" "):
        partial = (partial + " " + word).strip()
        yield partial

def run_ui(fn, message, history, stop_after=None):
    shown = None
    for i, value in enumerate(fn(message, history)):
        shown = value                    # replace, do not append
        if stop_after is not None and i + 1 >= stop_after:
            break                        # the Stop button closes the generator
    history = history + [{"role": "user", "content": [{"type": "text", "text": message}]},
                         {"role": "assistant", "content": [{"type": "text", "text": shown}]}]
    return shown, history

shown, h = run_ui(respond, "hi", [])
print(shown)
shown, h = run_ui(respond, "again", h, stop_after=3)
print(shown, "| turns:", len(h))
```

## Exercise: normalize Gradio history for an LLM SDK

Write `to_messages(history, message)` that turns Gradio 6 history (content as a string **or** a list of blocks, where
file blocks should become the text `[file: <name>]`) plus the new message into a plain `[{"role", "content": str}]`
list, dropping messages whose text is empty.

```python exercise id=hist
def to_messages(history, message):
    out = []
    # TODO
    return out

history = [
    {"role": "user", "content": [{"type": "text", "text": "Summarize this"}, {"type": "file", "file": {"path": "/tmp/a.pdf", "name": "a.pdf"}}]},
    {"role": "assistant", "content": "It is about tea."},
    {"role": "assistant", "content": []},
]
for m in to_messages(history, "Thanks"):
    print(m)
```

```text expect id=hist
{'role': 'user', 'content': 'Summarize this [file: a.pdf]'}
{'role': 'assistant', 'content': 'It is about tea.'}
{'role': 'user', 'content': 'Thanks'}
```

```python solution id=hist
def block_text(b):
    if b.get("type") == "text":
        return b["text"]
    if b.get("type") == "file":
        return f"[file: {b['file']['name']}]"
    return ""

def to_messages(history, message):
    out = []
    for h in history + [{"role": "user", "content": message}]:
        c = h["content"]
        text = c if isinstance(c, str) else " ".join(t for t in (block_text(b) for b in c) if t)
        if text:
            out.append({"role": h["role"], "content": text})
    return out

history = [
    {"role": "user", "content": [{"type": "text", "text": "Summarize this"}, {"type": "file", "file": {"path": "/tmp/a.pdf", "name": "a.pdf"}}]},
    {"role": "assistant", "content": "It is about tea."},
    {"role": "assistant", "content": []},
]
for m in to_messages(history, "Thanks"):
    print(m)
```

A real app would send the file itself as a document or image content block rather than a placeholder.

## Interview check

**Q: Why does a streaming Gradio handler yield the accumulated text rather than each delta?**
> Each yield replaces the output component's value. Yielding only the delta would show one fragment at a time. (Gradio diffs updates on the wire, so sending the full text is cheap.)

**Q: Two users report seeing each other's conversation. What went wrong?**
> State was kept in a module-level variable, which is shared by every session in the process. Use `gr.State` (per session) or the history passed to the chat function, and key any server-side storage by user or session.

**Q: Your Gradio app handles only one LLM request at a time. Why?**
> The default `concurrency_limit` per event is 1. Raise it per event or with `queue(default_concurrency_limit=...)`, use async handlers for I/O-bound calls, and remember the LLM provider's rate limit is the real ceiling.

**Q: What changed for chat apps in Gradio 6?**
> Only the messages format remains (dicts with role and content), `ChatInterface` history content is a list of typed blocks, `theme` and `css` moved to `launch()`, API names come from function names, and `show_api` became `footer_links` and `api_visibility`.

**Q: When is Gradio the wrong choice?**
> For a branded, customer-facing product that needs custom UX, complex routing, fine-grained auth, or SEO. Use React with the Vercel AI SDK, or another web stack. Gradio shines for demos, model playgrounds, internal tools and Hugging Face Spaces.

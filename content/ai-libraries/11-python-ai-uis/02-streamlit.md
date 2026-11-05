---
title: Streamlit
description: Streamlit's top-to-bottom rerun model, session_state, caching with cache_data and cache_resource, chat elements and write_stream, fragments, and deployment.
minutes: 16
objectives:
  - Explain the rerun execution model and its consequences
  - Build a chat app with st.chat_message, st.chat_input, st.write_stream and session_state
  - Choose cache_data versus cache_resource
---

## Explain it like I'm 10

**What it is for:** making a data or AI web app from a plain Python script.

**Analogy:** a whiteboard that is wiped and redrawn from the top every time anyone touches anything. You press a
button: the whole script runs again from line 1 and redraws the page. That is the **rerun model**. Because the board
is wiped, anything you want to remember must go in a notebook kept next to it: **`st.session_state`**. Some things are
slow to make, such as loading a big model, so you keep them in a cupboard and reuse them: that is **caching**.

**Tiny example:** `name = st.text_input("Name")` followed by `st.write("Hi", name)`. Each time you type, the script
reruns and the greeting updates.

## A streaming chat app

```python
import streamlit as st
import anthropic

st.title("Support bot")

@st.cache_resource                       # one client per process, shared by all sessions
def get_client():
    return anthropic.Anthropic()

if "messages" not in st.session_state:  # per browser session, survives reruns
    st.session_state.messages = []

for m in st.session_state.messages:     # redraw the whole conversation on every rerun
    with st.chat_message(m["role"]):
        st.markdown(m["content"])

if prompt := st.chat_input("Ask a question"):
    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)
    with st.chat_message("assistant"):
        def gen():
            with get_client().messages.stream(model="claude-sonnet-5-5", max_tokens=1024,
                                              messages=st.session_state.messages) as s:
                yield from s.text_stream
        reply = st.write_stream(gen())   # renders with a typewriter effect, returns the full text
    st.session_state.messages.append({"role": "assistant", "content": reply})
    st.feedback("thumbs", key=f"fb_{len(st.session_state.messages)}")
```

```bash
streamlit run app.py
```

## The rerun model and its consequences

* **Every interaction reruns the script** top to bottom. Expensive work without caching runs again every time.
* **Widget values** are read during the rerun (`st.slider` returns the current value). Give widgets a `key` to read and
  write them through `st.session_state`.
* **Callbacks** (`on_click`, `on_change`) run **before** the rerun, which is the place to update state.
* `st.rerun()` forces an immediate rerun; `st.stop()` ends the current one.
* `@st.fragment` reruns only one function's part of the page, useful for a chat panel inside a heavy dashboard;
  `run_every=` makes a fragment poll.
* `st.status(...)` shows multi-step progress ("Searching...", "Reading 3 documents..."), which suits agents.

## Caching

| Decorator | Returns | Use for |
|---|---|---|
| `@st.cache_data(ttl=600)` | a **copy** of serializable data per call | API results, DataFrames, embeddings of a fixed file |
| `@st.cache_resource` | the **same object** to everyone | model weights, DB connections, SDK clients |

Cached functions are keyed by their arguments (and code). A `cache_resource` object is shared across users, so it must
be thread-safe and must never hold per-user data. Prefix an argument with `_` to exclude it from the cache key.

## Runnable: the rerun model in miniature

```python run
class Runtime:
    def __init__(self, script):
        self.script, self.session_state, self.cache, self.runs = script, {}, {}, 0
    def cache_resource(self, fn):
        def wrapper():
            if fn.__name__ not in self.cache:
                self.cache[fn.__name__] = fn()
            return self.cache[fn.__name__]
        return wrapper
    def interact(self, chat_input=None):
        self.runs += 1
        return self.script(self, chat_input)

loads = []
def script(st, chat_input):
    @st.cache_resource
    def load_model():
        loads.append(1); return lambda s: s.upper()
    model = load_model()
    if "messages" not in st.session_state:
        st.session_state["messages"] = []
    counter_without_state = 0                       # a plain variable is reset on every rerun
    counter_without_state += 1
    if chat_input:
        st.session_state["messages"] += [("user", chat_input), ("assistant", model(chat_input))]
    return len(st.session_state["messages"]), counter_without_state

rt = Runtime(script)
print(rt.interact())                    # first page load
print(rt.interact("hello"))
print(rt.interact("again"))
print("runs:", rt.runs, "model loads:", len(loads), "last:", rt.session_state["messages"][-1])
```

## Exercise: pick the cache

For each item, return `"cache_resource"`, `"cache_data"` or `"session_state"`. Encode the rule: per-user values go
in session state; unserializable shared objects (`shared` and not `serializable`) use `cache_resource`; serializable
results of a pure function use `cache_data`.

```python exercise id=cache
def choose(per_user, shared, serializable):
    # TODO
    return None

items = {
    "chat history": (True, False, True),
    "Anthropic client": (False, True, False),
    "loaded PyTorch model": (False, True, False),
    "embeddings of the FAQ file": (False, True, True),
    "user's uploaded PDF text": (True, False, True),
}
for name, flags in items.items():
    print(name, "->", choose(*flags))
```

```text expect id=cache
chat history -> session_state
Anthropic client -> cache_resource
loaded PyTorch model -> cache_resource
embeddings of the FAQ file -> cache_data
user's uploaded PDF text -> session_state
```

```python solution id=cache
def choose(per_user, shared, serializable):
    if per_user:
        return "session_state"
    if shared and not serializable:
        return "cache_resource"
    return "cache_data"

items = {
    "chat history": (True, False, True),
    "Anthropic client": (False, True, False),
    "loaded PyTorch model": (False, True, False),
    "embeddings of the FAQ file": (False, True, True),
    "user's uploaded PDF text": (True, False, True),
}
for name, flags in items.items():
    print(name, "->", choose(*flags))
```

## Interview check

**Q: Explain Streamlit's execution model.**
> The script reruns from top to bottom on every widget interaction. Widgets return their current values during the rerun. Persistence across reruns comes from `st.session_state` (per session) and caches (`cache_data`, `cache_resource`). Callbacks run before the rerun; fragments rerun only part of the page.

**Q: `cache_data` versus `cache_resource`?**
> `cache_data` stores serializable return values and hands each caller a copy, so mutation is safe; use it for data. `cache_resource` stores one object shared by all sessions and threads, without copying; use it for models, clients and connections, and make sure they are thread-safe and hold no per-user data.

**Q: Why does my chat app forget messages?**
> The list was a normal variable, recreated on each rerun. Store it in `st.session_state` and redraw it at the top of the script on every run.

**Q: How do you stream LLM output in Streamlit?**
> Pass a generator (or an SDK stream) to `st.write_stream` inside `st.chat_message("assistant")`. It renders incrementally and returns the full text, which you append to session state.

**Q: When does Streamlit stop being a good fit?**
> High-concurrency public apps (each session holds a server-side script and websocket), complex multi-page products with custom UX, or fine-grained front-end control. It is excellent for internal tools, dashboards and prototypes. For products, use a web front end with a separate API.

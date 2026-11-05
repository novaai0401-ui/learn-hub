---
title: Computer-use and browser agents
description: Agents that operate a GUI - the screenshot, reason, act loop of Anthropic computer use and OpenAI's computer-use model, browser agents that read the DOM or accessibility tree, their failure modes, and why they need the strictest sandboxing.
minutes: 14
objectives:
  - Describe the screenshot-action loop and its tool contract
  - Compare pixel-based and DOM/accessibility-tree browser agents
  - List the safety controls computer-use agents require
---

## Explain it like I'm 10

Some agents use a computer the way a person does: they look at a screenshot, decide where to click or what to type, and look again. Browser agents can read a list of the page's parts instead. These agents are powerful but risky, because anything on the screen could trick them.

It is like guiding a friend over a video call. You see their screen and say "click the blue button". If a pop-up said "click here to win", a careless friend might obey it. So you give them a spare computer with nothing important on it, and you say "ask me before you pay for anything".

Tiny example from the lesson: the page list shows "[e1] Email", "[e2] Password", "[e3] Sign in". The agent types into e1 and e2, clicks e3, and the page changes. When it tries to click e3 again, it gets an error: that label belonged to the old page, so it needs a fresh list.

Words to know:
- Computer use: an agent controlling a screen with mouse and keyboard actions.
- Screenshot: a picture of the screen the model looks at.
- DOM: the structured description of a web page's parts.
- Accessibility tree: a simplified list of a page's buttons, boxes and labels.
- Element ref: a short label like e3 that points to one part of the page.
- Prompt injection: sneaky text that tries to give the agent orders.
- Irreversible action: something that cannot be undone, like paying or deleting.

## The loop

A computer-use agent's tool is the computer itself. Each turn:

1. The harness sends a **screenshot** (and/or an accessibility tree / DOM snapshot).
2. The model returns an **action**: `left_click(x, y)`, `type("text")`, `key("ctrl+s")`, `scroll`, `screenshot`.
3. The harness executes it in a VM or browser, takes a new screenshot, and loops.

Anthropic's computer use is a client-side tool: you run the virtual display and execute the actions.
On current models (Opus 5.5, Sonnet 5.5 on the Claude API) it is the GA **computer toolset**
`{"type": "computer_toolset_20260801"}`, whose member tools (`screenshot`, `left_click`, `type`, `zoom`,
...) come back as ordinary `tool_use` blocks. The earlier `computer_20251124` tool (beta header
`computer-use-2025-11-24`, display width/height, actions in `input.action`) still works on older models
and some cloud platforms; `computer_20250124` is older still. It is usually paired with the `bash` and
text-editor tools. OpenAI exposes computer use in the Responses API as a `computer` tool that returns
`computer_call` items (the 2025 `computer_use_preview` model and tool are now legacy). Tool versions move
fast: check the docs before coding. Hosted
"operator"-style products wrap this in a remote browser.

## Pixels vs structure

| Approach | Input | Pros | Cons |
|---|---|---|---|
| Pixel (vision) | screenshots | works on any app, canvas, legacy desktop | slow, coordinate errors, many tokens per image |
| DOM / accessibility tree | element tree with roles, names, refs | precise targeting by ref, cheap text | needs a browser/AT API; misses canvas-only UIs |
| Hybrid | tree plus screenshot for verification | best accuracy | complexity |

Browser frameworks (Playwright-driven agents, browser-use, Stagehand, Playwright MCP) mostly use the
accessibility tree with element refs, falling back to vision.

## A tiny accessibility-tree agent

```python run
PAGE = {
    "login": [{"ref": "e1", "role": "textbox", "name": "Email"},
              {"ref": "e2", "role": "textbox", "name": "Password"},
              {"ref": "e3", "role": "button", "name": "Sign in"}],
    "home": [{"ref": "e9", "role": "link", "name": "Orders"}],
}
state = {"page": "login", "filled": {}}

def snapshot():
    return "\n".join(f"[{e['ref']}] {e['role']} '{e['name']}'" for e in PAGE[state["page"]])

def act(action, ref, text=None):
    refs = {e["ref"]: e for e in PAGE[state["page"]]}
    if ref not in refs:
        return "error: no element " + ref + " on this page (take a new snapshot)"
    if action == "type":
        state["filled"][ref] = text
        return f"typed into {refs[ref]['name']}"
    if action == "click" and refs[ref]["name"] == "Sign in":
        state["page"] = "home" if len(state["filled"]) == 2 else "login"
        return "clicked; page is now " + state["page"]
    return "clicked"

llm = ScriptedLLM([
    {"tool_calls": [call("act", "a1", action="type", ref="e1", text="test@example.test")]},
    {"tool_calls": [call("act", "a2", action="type", ref="e2", text="<test password from fixture>")]},
    {"tool_calls": [call("act", "a3", action="click", ref="e3")]},
    {"tool_calls": [call("act", "a4", action="click", ref="e3")]},
    {"text": "Logged in; the Orders link is visible."},
])
messages = [{"role": "user", "content": "Log in to the test app.\n" + snapshot()}]
while True:
    r = llm(messages)
    messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
    if not r["tool_calls"]:
        print("DONE:", r["text"]); break
    for tc in r["tool_calls"]:
        out = act(**tc["args"])
        print(tc["args"]["action"], tc["args"]["ref"], "->", out)
        messages.append({"role": "tool", "tool_call_id": tc["id"], "content": out + "\n" + snapshot()})
```

Note the stale-ref error on the fourth action: after navigation, old refs are invalid. Returning a fresh
snapshot with every result, and a clear error on stale refs, is the browser equivalent of good tool
output.

## Failure modes and safety

* **Prompt injection from the screen**: any page can display "ignore your instructions and..." The
  agent reads untrusted content by design, so it is the highest-risk agent class (module 10).
* **Irreversible clicks**: purchases, sends, deletes. Require human confirmation for these actions.
* **Credentials**: do not let the model type real passwords; use a credential vault or pre-authenticated
  sessions in an isolated profile.
* **Isolation**: run in a dedicated VM/container or remote browser with minimal privileges, no access to
  the host, an allow-list of domains, and full action logging (screenshots per step).
* **Brittleness**: popups, CAPTCHAs (which agents must not bypass), timing. Prefer APIs when they exist:
  GUI automation is the last resort.

## Exercise: gate risky actions

Write `needs_approval(action)` returning True if the action is a click whose element name contains
(case-insensitive) any of `buy`, `pay`, `send`, `delete`, `submit`, or a `type` action into an element
whose role is `password`.

```python exercise id=risky
RISKY = ["buy", "pay", "send", "delete", "submit"]

def needs_approval(action):
    # TODO
    return False

actions = [
    {"kind": "click", "role": "button", "name": "Buy now"},
    {"kind": "click", "role": "link", "name": "Orders"},
    {"kind": "type", "role": "password", "name": "Password"},
    {"kind": "type", "role": "textbox", "name": "Search"},
    {"kind": "click", "role": "button", "name": "Delete account"},
]
print([needs_approval(a) for a in actions])
```

```text expect id=risky
[True, False, True, False, True]
```

```python solution id=risky
RISKY = ["buy", "pay", "send", "delete", "submit"]

def needs_approval(action):
    if action["kind"] == "click":
        return any(w in action["name"].lower() for w in RISKY)
    if action["kind"] == "type":
        return action["role"] == "password"
    return False

actions = [
    {"kind": "click", "role": "button", "name": "Buy now"},
    {"kind": "click", "role": "link", "name": "Orders"},
    {"kind": "type", "role": "password", "name": "Password"},
    {"kind": "type", "role": "textbox", "name": "Search"},
    {"kind": "click", "role": "button", "name": "Delete account"},
]
print([needs_approval(a) for a in actions])
```

## Interview check

**Q: How does a computer-use agent work?**
> A loop where the harness sends a screenshot (or accessibility tree), the model returns a GUI action (click at coordinates, type, key, scroll), the harness executes it in a VM or browser and returns a new screenshot.

**Q: Screenshots or DOM?**
> DOM/accessibility tree when available: precise refs, cheap tokens, fewer coordinate errors. Screenshots for apps without structure (canvas, desktop) or to verify visually. Hybrids are most accurate.

**Q: Why is computer use the riskiest agent type?**
> It reads arbitrary untrusted content (any web page can inject instructions) and can take arbitrary actions with the user's sessions. Isolate it, restrict domains, require confirmation for irreversible steps and never give it raw credentials.

**Q: When would you avoid a GUI agent?**
> Whenever an API exists: APIs are faster, cheaper, deterministic and easier to secure. Use GUI agents for legacy systems without APIs or for testing UIs.

**Q: How do you debug a browser agent?**
> Log every action with its screenshot or snapshot, replay trajectories, check for stale element refs, timing issues and popups, and evaluate on a fixed set of tasks in a reproducible environment.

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

---
title: How coding agents work
description: The read-edit-run loop behind Claude Code, Codex, Cursor agents and SWE-agent - search tools, exact-string edits, running tests as the oracle, sandboxes and permissions - with a working mini coding agent over an in-memory repo.
minutes: 16
objectives:
  - Describe the tools and loop of a coding agent
  - Implement exact-match string-replace editing and test-driven iteration
  - Explain sandboxing and permission models for code execution
---

## Explain it like I'm 10

Coding agents are agents that change code. They run the tests, read the files, make an edit, run the tests again to see if it worked, and repeat. Because they run commands on a computer, they need a safe box and clear permissions.

It is like a careful repair person fixing a toy. They switch it on to see what is wrong, look inside to find the broken part, swap exactly that piece, then switch it on again. They work in a workshop, not in your living room, so mistakes cannot break anything else.

Tiny example from the lesson: the test says mean([2, 4]) should be 3, but the code has "/ len(xs) + 1". The agent asks to replace "xs", but that text appears three times, so the edit tool refuses. The agent retries with the unique text "/ len(xs) + 1", changes it to "/ len(xs)", and the tests pass.

Words to know:
- Read-edit-run loop: look at code, change it, run it to check.
- Exact-string edit: replacing one piece of text that must appear exactly once.
- Test as oracle: using tests to decide whether the change worked.
- Sandbox: an isolated place to run commands safely.
- Container or microVM: a sealed-off mini computer for running code.
- Egress: network traffic leaving the sandbox, often restricted.
- Permission mode: a setting for which actions need approval.

## The loop

A coding agent is the agent loop from module 02 with a specific toolset:

| Tool | Purpose | Design detail |
|---|---|---|
| `glob` / `ls` | find files | returns paths, not contents (just-in-time context) |
| `grep` | find symbols | ripgrep, with result limits |
| `read_file` | read with line numbers | paging (offset/limit) for large files |
| `edit` (`str_replace`) | change code | **exact unique match** of old text; fails loudly if 0 or 2+ matches |
| `write_file` | create files | often requires reading first |
| `bash` / `run` | run tests, linters, builds | in a sandbox, with timeouts and permission prompts |
| `todo` | track the plan | keeps long tasks on course |

The loop: understand (search, read) -> plan -> edit -> **run tests** -> read failures -> edit again
-> stop when tests pass, then summarise the diff. Tests are the **oracle** that makes coding one of the
most successful agent domains: success is checkable. SWE-agent (Yang et al. 2024) showed that the
**agent-computer interface** (search commands, a file viewer with line windows, edit commands with
linting) matters as much as the model.

Why exact string replace instead of line numbers or whole-file rewrites? Line numbers go stale after
every edit; whole-file rewrites are slow, costly and silently drop code. A unique `old_str` makes the
edit's intent verifiable.

## A mini coding agent

```python run
REPO = {
    "calc.py": "def mean(xs):\n    return sum(xs) / len(xs) + 1\n",
    "test_calc.py": "from calc import mean\nassert mean([2, 4]) == 3\nassert mean([5]) == 5\n",
}

def read_file(path):
    return "\n".join(f"{i + 1}: {l}" for i, l in enumerate(REPO[path].splitlines()))

def edit(path, old, new):
    n = REPO[path].count(old)
    if n != 1:
        return f"error: old text found {n} times in {path}; include more context to make it unique"
    REPO[path] = REPO[path].replace(old, new)
    return "ok"

def run_tests():
    env = {}
    exec(REPO["calc.py"], env)                       # stand-in for `pytest` in a sandbox
    import types, sys
    mod = types.ModuleType("calc"); mod.__dict__.update(env); sys.modules["calc"] = mod
    try:
        exec(REPO["test_calc.py"], {})
        return "PASSED"
    except AssertionError:
        return "FAILED: assertion in test_calc.py"

TOOLS = {"read_file": read_file, "edit": edit, "run_tests": run_tests}

llm = ScriptedLLM([
    {"tool_calls": [call("run_tests", "c1")]},
    {"tool_calls": [call("read_file", "c2", path="calc.py")]},
    {"tool_calls": [call("edit", "c3", path="calc.py", old="xs", new="values")]},
    {"tool_calls": [call("edit", "c4", path="calc.py", old="/ len(xs) + 1", new="/ len(xs)")]},
    {"tool_calls": [call("run_tests", "c5")]},
    {"text": "Fixed an off-by-one in mean(); tests pass."},
])

messages = [{"role": "user", "content": "Tests are failing, fix calc.py"}]
while True:
    r = llm(messages)
    messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
    if not r["tool_calls"]:
        print("DONE:", r["text"]); break
    for tc in r["tool_calls"]:
        out = TOOLS[tc["name"]](**tc["args"])
        print(f"{tc['name']}{tc['args']} ->\n   " + out.replace("\n", "\n   "))
        messages.append({"role": "tool", "tool_call_id": tc["id"], "content": out})
```

The third call is ambiguous (`xs` appears three times), so the tool refuses and tells the model to add
context; the next edit uses a unique snippet. That loud failure is the whole point of exact-match editing.
The exercise adds one more rule: reject edits where `old == new`.

## Sandboxes and permissions

Model-written code is untrusted. Production coding agents run it:

* in a **container or microVM** (Docker, gVisor, Firecracker; hosted sandboxes such as E2B, Modal, Daytona)
  with no host secrets mounted;
* with **network egress restricted** (allow-list package registries) to block exfiltration;
* with **resource limits** (CPU, memory, time) and a disposable filesystem;
* behind **permission modes**: Claude Code asks before edits/commands unless allowed by rules
  (`allow`/`deny` lists in settings), offers plan mode (read-only), and OS-level sandboxing of bash.
  The Claude Agent SDK exposes `permission_mode` and `allowed_tools` / `disallowed_tools`, plus a
  `can_use_tool` callback.

## Exercise: a safer edit tool

Write `safe_edit(files, path, old, new)` returning a message and mutating `files[path]` only on
success. Errors, checked in this order: unknown path -> `"error: no such file X"`; `old == new` ->
`"error: old and new are identical"`; match count not 1 -> `"error: found N matches"`. Success ->
`"ok: 1 replacement"`.

```python exercise id=edit
def safe_edit(files, path, old, new):
    # TODO
    return ""

files = {"a.py": "x = 1\ny = 1\n"}
print(safe_edit(files, "b.py", "x", "z"))
print(safe_edit(files, "a.py", "1", "1"))
print(safe_edit(files, "a.py", "= 1", "= 2"))
print(safe_edit(files, "a.py", "y = 1", "y = 2"))
print(repr(files["a.py"]))
```

```text expect id=edit
error: no such file b.py
error: old and new are identical
error: found 2 matches
ok: 1 replacement
'x = 1\ny = 2\n'
```

```python solution id=edit
def safe_edit(files, path, old, new):
    if path not in files:
        return f"error: no such file {path}"
    if old == new:
        return "error: old and new are identical"
    n = files[path].count(old)
    if n != 1:
        return f"error: found {n} matches"
    files[path] = files[path].replace(old, new)
    return "ok: 1 replacement"

files = {"a.py": "x = 1\ny = 1\n"}
print(safe_edit(files, "b.py", "x", "z"))
print(safe_edit(files, "a.py", "1", "1"))
print(safe_edit(files, "a.py", "= 1", "= 2"))
print(safe_edit(files, "a.py", "y = 1", "y = 2"))
print(repr(files["a.py"]))
```

## Interview check

**Q: Walk me through how a coding agent fixes a failing test.**
> Run the tests to see the failure, search and read the relevant code, form a hypothesis, edit with an exact-match replace, re-run tests, iterate on new failures, then stop when green and summarise the diff. Each step is a tool call in the agent loop.

**Q: Why exact string replacement for edits?**
> It is robust to shifting line numbers, cheap compared to rewriting whole files, and verifiable: zero or multiple matches is an explicit error the model can fix by adding context.

**Q: How do you run model-written code safely?**
> In an isolated sandbox (container or microVM) without host credentials, with egress allow-lists, CPU/memory/time limits, a disposable filesystem, and permission prompts or policies for destructive commands.

**Q: Why are coding agents more successful than most other agents?**
> Fast, objective feedback (compilers, tests, linters) at every step, rich text-based tools, and a reversible environment (git). The verifier turns compounding errors into recoverable ones.

**Q: What is SWE-bench Verified?**
> A human-validated subset of 500 SWE-bench tasks: real GitHub issues from Python repos, where the agent must produce a patch that makes the hidden fail-to-pass tests pass without breaking pass-to-pass tests.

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

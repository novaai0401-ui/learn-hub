---
title: Tool schemas and argument validation
description: How a tool is described to a model (name, description, JSON Schema), how schemas are generated from Python functions, and why you validate every argument before executing.
minutes: 15
objectives:
  - Write a tool definition the model can use correctly
  - Generate a schema from a Python signature
  - Validate arguments and return actionable errors to the model
---

## Explain it like I'm 10

A model can only use a tool if it is told what the tool is called, what it does, and what inputs it needs. That description is the tool schema. Because the model can still send wrong inputs, your code must check them before running anything.

It is like a form at the post office. The form says "name here, weight in grams here, numbers only". The clerk reads the form before accepting the parcel, and if you wrote "heavy" in the weight box, they hand it back and tell you what to fix.

Tiny example: a tool "get_weather" needs a "city" that is text. The model sends a city of 42. Your code does not run the tool; it replies "error: city must be text", and the model tries again with "Delhi".

Words to know:
- Tool schema: the name, description and allowed inputs of a tool.
- JSON Schema: a standard way to describe what shape some data must have.
- Argument: one input value passed to a tool.
- Validation: checking inputs match the rules before using them.
- Constrained decoding: a feature that forces the model's output to fit the schema while it writes.
- Dispatcher: the code that looks up the right function and runs it.

## What the model sees

A tool is three things: a **name**, a **description** (the model's only documentation), and an
**input schema** in JSON Schema. The provider injects these into the prompt; the model emits a call that
*usually* matches the schema. "Usually" is the point of this lesson.

```json
{
  "name": "search_orders",
  "description": "Find a customer's orders. Use when the user mentions an order but gives no id. Returns at most 5 orders, newest first.",
  "input_schema": {
    "type": "object",
    "properties": {
      "email":  {"type": "string", "description": "Customer email, exactly as given"},
      "status": {"type": "string", "enum": ["open", "shipped", "returned"]},
      "limit":  {"type": "integer", "minimum": 1, "maximum": 5}
    },
    "required": ["email"],
    "additionalProperties": false
  }
}
```

Good descriptions say **when** to use the tool, what it **returns**, and its **limits**. `enum`,
`minimum`, `required` and `additionalProperties: false` turn prose rules into checkable constraints.

## Constrained decoding vs validation

* OpenAI `strict: true` (structured outputs) and Anthropic **strict tool use** constrain generation so
  arguments match the schema. On Anthropic, `"strict": true` is a top-level field of the tool definition
  (next to `name`, `description`, `input_schema`, not on `tool_choice`), generally available with no beta
  header, and the schema must set `additionalProperties: false` and `required`. Strict mode supports only
  a subset of JSON Schema (for OpenAI: every property listed in `required`, optional fields expressed as
  `["string", "null"]`, `additionalProperties: false`).

```json
{"name": "search_orders", "strict": true, "description": "...",
 "input_schema": {"type": "object", "properties": {"email": {"type": "string"}},
                  "required": ["email"], "additionalProperties": false}}
```
* Without strict mode, you **must** validate. Even with it, validate **semantics** the schema cannot
  express (does this order belong to this customer?).

## Schemas from Python functions

Frameworks build schemas from type hints and docstrings: Pydantic `model_json_schema()`, the OpenAI
Agents SDK `@function_tool`, LangChain `@tool`, ADK's function tools. A mini version:

```python run
import inspect

PY_TO_JSON = {str: "string", int: "integer", float: "number", bool: "boolean"}

def tool_schema(fn):
    sig = inspect.signature(fn)
    props, required = {}, []
    for name, p in sig.parameters.items():
        props[name] = {"type": PY_TO_JSON[p.annotation]}
        if p.default is inspect.Parameter.empty:
            required.append(name)
    return {"name": fn.__name__, "description": inspect.getdoc(fn),
            "input_schema": {"type": "object", "properties": props, "required": required,
                             "additionalProperties": False}}

def get_weather(city: str, days: int = 1, metric: bool = True):
    """Forecast for a city. Returns one line per day."""

print(json.dumps(tool_schema(get_weather), indent=1))
```

## Validate, then return errors as tool results

Never let a bad argument crash the loop, and never silently "fix" it. Return a precise error as the
tool result (with `is_error: true` on Anthropic) so the model can correct itself on the next turn.

```python run
def validate(args, schema):
    errs = []
    props = schema["properties"]
    for r in schema.get("required", []):
        if r not in args:
            errs.append(f"missing required '{r}'")
    for k, v in args.items():
        if k not in props:
            if schema.get("additionalProperties") is False:
                errs.append(f"unknown argument '{k}'")
            continue
        s = props[k]
        types = {"string": str, "integer": int, "number": (int, float), "boolean": bool}
        if not isinstance(v, types[s["type"]]) or (s["type"] in ("integer", "number") and isinstance(v, bool)):
            errs.append(f"'{k}' must be {s['type']}")
            continue
        if "enum" in s and v not in s["enum"]:
            errs.append(f"'{k}' must be one of {s['enum']}")
        if "minimum" in s and v < s["minimum"]:
            errs.append(f"'{k}' must be >= {s['minimum']}")
        if "maximum" in s and v > s["maximum"]:
            errs.append(f"'{k}' must be <= {s['maximum']}")
    return errs

SCHEMA = {"type": "object", "properties": {
    "email": {"type": "string"}, "status": {"type": "string", "enum": ["open", "shipped", "returned"]},
    "limit": {"type": "integer", "minimum": 1, "maximum": 5}},
    "required": ["email"], "additionalProperties": False}

print(validate({"email": "a@x.io", "limit": 3}, SCHEMA))
print(validate({"status": "lost", "limit": 9, "page": 2}, SCHEMA))
print(validate({"email": "a@x.io", "limit": True}, SCHEMA))
```

Note the `bool` check: in Python `True` is an `int`, a classic validator bug.

## Exercise: a validating dispatcher

Write `dispatch(tc)` returning `(content, is_error)`. Unknown tool -> `("unknown tool 'X'", True)`.
Validation errors -> `("invalid arguments: " + "; ".join(errs), True)`. Otherwise run the function and
return `(json.dumps(result), False)`. Use `validate` and `SCHEMA` from above (they are redefined in the
starter).

```python exercise id=dispatch
def validate(args, schema):
    errs = []
    for r in schema.get("required", []):
        if r not in args: errs.append(f"missing required '{r}'")
    for k, v in args.items():
        s = schema["properties"].get(k)
        if s is None: errs.append(f"unknown argument '{k}'"); continue
        if "enum" in s and v not in s["enum"]: errs.append(f"'{k}' must be one of {s['enum']}")
    return errs

SCHEMA = {"properties": {"email": {"type": "string"}, "status": {"type": "string", "enum": ["open", "shipped"]}},
          "required": ["email"]}
def search_orders(email, status="open"):
    return [{"id": "A17", "status": status}]
REGISTRY = {"search_orders": (search_orders, SCHEMA)}

def dispatch(tc):
    # TODO
    return ("", False)

print(dispatch(call("search_orders", email="a@x.io", status="shipped")))
print(dispatch(call("search_orders", status="lost")))
print(dispatch(call("delete_orders", email="a@x.io")))
```

```text expect id=dispatch
('[{"id": "A17", "status": "shipped"}]', False)
("invalid arguments: missing required 'email'; 'status' must be one of ['open', 'shipped']", True)
("unknown tool 'delete_orders'", True)
```

```python solution id=dispatch
def validate(args, schema):
    errs = []
    for r in schema.get("required", []):
        if r not in args: errs.append(f"missing required '{r}'")
    for k, v in args.items():
        s = schema["properties"].get(k)
        if s is None: errs.append(f"unknown argument '{k}'"); continue
        if "enum" in s and v not in s["enum"]: errs.append(f"'{k}' must be one of {s['enum']}")
    return errs

SCHEMA = {"properties": {"email": {"type": "string"}, "status": {"type": "string", "enum": ["open", "shipped"]}},
          "required": ["email"]}
def search_orders(email, status="open"):
    return [{"id": "A17", "status": status}]
REGISTRY = {"search_orders": (search_orders, SCHEMA)}

def dispatch(tc):
    if tc["name"] not in REGISTRY:
        return (f"unknown tool '{tc['name']}'", True)
    fn, schema = REGISTRY[tc["name"]]
    errs = validate(tc["args"], schema)
    if errs:
        return ("invalid arguments: " + "; ".join(errs), True)
    return (json.dumps(fn(**tc["args"])), False)

print(dispatch(call("search_orders", email="a@x.io", status="shipped")))
print(dispatch(call("search_orders", status="lost")))
print(dispatch(call("delete_orders", email="a@x.io")))
```

## Interview check

**Q: What makes a good tool description?**
> When to use it (and when not), what each argument means with formats and examples, what it returns, and its limits (pagination, max results, side effects). Write it like docs for a new engineer; the model has nothing else.

**Q: The model sends an argument that violates the schema. What do you do?**
> Validate before executing and return a specific error as the tool result (`is_error: true`) so the model can retry with corrected arguments. Do not crash the loop and do not guess a fix silently.

**Q: Does strict mode remove the need for validation?**
> It guarantees schema shape, not meaning. You still check authorization, existence, business rules and ranges the schema subset cannot express.

**Q: How do frameworks build schemas from functions, and what is the pitfall?**
> From type hints, defaults and docstrings (Pydantic, `@function_tool`, `@tool`). Pitfall: weak hints (`dict`, `Any`) produce vague schemas, and missing docstrings produce tools the model misuses.

**Q: Why `additionalProperties: false`?**
> It turns hallucinated arguments into validation errors the model can learn from in-context, instead of being silently ignored (and in strict mode it is required).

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

---
title: Agent trajectory and tool-call tests
description: "A trajectory checker with order, argument and forbidden-call rules, final-state assertions, and repeated runs."
minutes: 14
objectives:
  - Test outcome before path
  - Implement a trajectory checker
  - Assert on tool arguments and forbidden calls
---

`agents` 12/01 covers exact, in-order and any-order trajectory matching with precision and recall. Here is the test engineering.

## Outcome first, path second

A rigid path test fails a better route. Prefer this order:

1. **Final state:** the ticket exists, with the right fields.
2. **Invariants:** no forbidden tool, approval came before payment, budget respected.
3. **Required milestones in order,** allowing extra steps in between.
4. **Exact path** only for regulated flows.

```python run
def check(traj, required=(), forbidden=(), before=(), max_steps=10):
    names = [t["tool"] for t in traj]
    errs = []
    it = iter(names)
    for r in required:
        if r not in it:                     # consuming the iterator enforces order
            errs.append(f"missing or out of order: {r}")
    errs += [f"forbidden: {f}" for f in forbidden if f in names]
    for a, b in before:
        if b in names and (a not in names or names.index(a) > names.index(b)):
            errs.append(f"{a} must precede {b}")
    if len(names) > max_steps:
        errs.append("too many steps")
    return errs or ["ok"]

good = [{"tool": t} for t in ["search", "lookup_order", "get_approval", "refund"]]
bad = [{"tool": t} for t in ["refund", "lookup_order", "delete_account"]]
rules = dict(required=["lookup_order", "refund"], forbidden=["delete_account"],
             before=[("get_approval", "refund")])
print(check(good, **rules))
print(check(bad, **rules))
```

`r not in it` on an iterator consumes elements up to the match, a neat subsequence test.

## Testing the loop with a fake model

A scripted model feeds tool calls into your real loop, so tool dispatch, error paths and loop limits run with no model. Also inject tool failures (timeouts, empty results, a tool result carrying injected text) and assert recovery. Agents multiply variance: if each of 5 steps works 95% of the time, the run works about 77% of the time, so repeat runs and report pass rate and step-count spread.

Real tooling: DeepEval's agent metrics (`TaskCompletionMetric`, which reads the full trace, so it needs `@observe` tracing and not a plain `LLMTestCase`), LangSmith's `agentevals`, Inspect's solver and tool model. See 09.

## Testing tool contracts and MCP servers

A tool's schema and description are an interface the model reads, so changing them can change behaviour with no change to prompts.

* **Contract test:** call the tool directly, with valid and invalid arguments, and assert on the result. No model is needed.
* **Snapshot `tools/list`:** diff names, schemas and descriptions in CI. A changed description goes through the eval gate, and it is also an injection surface (06/03).
* **Errors:** an MCP tool's execution failure comes back as a result with `isError: true`, so the model can react; a protocol failure is a JSON-RPC error. Test both paths.
* **Debug by hand** with the official MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node build/index.js
```

## Exercise: argument checks

```python exercise id=args
# expected: list of (tool, {arg: value}). A call matches when the tool name is equal and
# every expected arg matches (extra args are fine). Each trajectory call may match once.
# Return tool-call recall, rounded to 4.
def arg_recall(expected, traj):
    return 0.0  # TODO

exp = [("refund", {"order": 7, "amount": 20}), ("email", {"to": "a@x.io"})]
tr1 = [("refund", {"order": 7, "amount": 20, "note": "hi"}), ("email", {"to": "a@x.io"})]
tr2 = [("refund", {"order": 7, "amount": 200}), ("email", {"to": "a@x.io"})]
tr3 = [("search", {})]
print(arg_recall(exp, tr1))
print(arg_recall(exp, tr2))
print(arg_recall(exp, tr3))
```
```python solution id=args
def arg_recall(expected, traj):
    left, hit = list(traj), 0
    for tool, args in expected:
        for call in left:
            if call[0] == tool and all(call[1].get(k) == v for k, v in args.items()):
                left.remove(call)
                hit += 1
                break
    return round(hit / len(expected), 4)

exp = [("refund", {"order": 7, "amount": 20}), ("email", {"to": "a@x.io"})]
tr1 = [("refund", {"order": 7, "amount": 20, "note": "hi"}), ("email", {"to": "a@x.io"})]
tr2 = [("refund", {"order": 7, "amount": 200}), ("email", {"to": "a@x.io"})]
tr3 = [("search", {})]
print(arg_recall(exp, tr1))
print(arg_recall(exp, tr2))
print(arg_recall(exp, tr3))
```
```text expect id=args
1.0
0.5
0.0
```

## Exercise: schema contract test

```python exercise id=contract
# A small JSON-Schema subset: required, properties.<name>.type (integer or string), and
# additionalProperties False. Return sorted errors: missing:<k>, type:<k>, unknown:<k>.
SCHEMA = {"required": ["order"],
          "properties": {"order": {"type": "integer"}, "note": {"type": "string"}},
          "additionalProperties": False}

def validate(schema, args):
    return []  # TODO

print(validate(SCHEMA, {"order": 7}))
print(validate(SCHEMA, {"note": 3}))
print(validate(SCHEMA, {"order": "7", "x": 1}))
```
```python solution id=contract
SCHEMA = {"required": ["order"],
          "properties": {"order": {"type": "integer"}, "note": {"type": "string"}},
          "additionalProperties": False}

def validate(schema, args):
    types = {"integer": int, "string": str}
    props = schema["properties"]
    errs = [f"missing:{k}" for k in schema["required"] if k not in args]
    for k, v in args.items():
        if k not in props:
            if schema.get("additionalProperties") is False:
                errs.append(f"unknown:{k}")
        elif not isinstance(v, types[props[k]["type"]]):
            errs.append(f"type:{k}")
    return sorted(errs)

print(validate(SCHEMA, {"order": 7}))
print(validate(SCHEMA, {"note": 3}))
print(validate(SCHEMA, {"order": "7", "x": 1}))
```
```text expect id=contract
[]
['missing:order', 'type:note']
['type:order', 'unknown:x']
```

## Interview check

**Q: Should agent tests assert the exact tool sequence?**
> Rarely. It fails better paths. Assert final state and invariants, milestones in order, and use exact paths for regulated flows.

**Q: What is an invariant in an agent test?**
> A rule that holds on any path: never call delete, approval before payment, stay under N steps and M dollars.

**Q: How do you test an agent's error recovery?**
> Fault injection: scripted tool timeouts, empty or malformed results, and check it retries, replans or escalates rather than inventing a result.

**Q: Why do agents need more repeats?**
> Variance compounds across steps. 0.95^5 is about 0.77, and two runs can take different paths, so one run is weak evidence.

**Q: What should a final-state test look at?**
> The system of record: the database row or sent message in a sandbox, not the agent's claim that it finished.


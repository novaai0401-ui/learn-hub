---
title: Tree of Thoughts and LATS - search over reasoning
description: Instead of one chain, generate several candidate thoughts per step, score them, and search (BFS/beam, DFS with backtracking, or Monte Carlo tree search as in LATS). Implemented as beam search with a value function.
minutes: 15
objectives:
  - Explain ToT's four components (decompose, generate, evaluate, search)
  - Implement beam search over thoughts with a value function
  - Explain how LATS adds MCTS, environment feedback and reflection
---

## Explain it like I'm 10

Normally a model follows one line of thinking. Tree of Thoughts tries several possible next ideas at each step, scores them, keeps the best few, and explores from there. It can find better answers, but it costs many more model calls.

It is like working through a maze with friends. At each fork you send people down a few paths, they shout back how promising each looks, and you only keep following the most hopeful two. LATS is a smarter version that also tries things out for real and learns which branches pay off.

Tiny example: at step one you make 3 ideas and keep the best 2. Each of those makes 3 more, so 6, and you keep the best 2 again. Two steps already cost 9 idea-makings instead of 2.

Words to know:
- Tree of Thoughts: searching over many possible reasoning steps instead of one chain.
- Beam search: at each level, keep only the top few candidates.
- Value function: a way of scoring how promising a partial idea is.
- Backtracking: going back to an earlier fork after a dead end.
- Monte Carlo tree search: exploring by trying many paths and keeping score of which ones win.
- LATS: a method that uses tree search with real actions and feedback for agents.

## From a chain to a tree

Chain-of-thought commits to one line of reasoning. **Tree of Thoughts** (Yao et al. 2023) treats each
intermediate step as a node and searches:

1. **Decompose** the problem into thought steps (a line of an equation, a paragraph plan).
2. **Generate** k candidate next thoughts per node (sample or "propose" prompt).
3. **Evaluate** each state with the LLM as a value function ("sure / maybe / impossible", or a score), or with code.
4. **Search**: BFS with a beam (keep the best b per level) or DFS with backtracking when a node is judged hopeless.

On Game of 24, the paper reported GPT-4 going from 4% with CoT to 74% with ToT, at many times the
token cost.

**LATS** (Language Agent Tree Search, Zhou et al. 2023) applies **Monte Carlo tree search** to *agent*
trajectories: select a node by UCT, expand with candidate actions, **execute them in the environment**
(real tool feedback), score with an LLM value plus self-reflection on failures, and back-propagate
values. It unifies ReAct (acting), ToT (search) and Reflexion (verbal feedback). It needs an environment
you can reset or branch, which is why it is used mostly in benchmarks and code generation, not
user-facing agents with side effects.

## Beam search over thoughts

Toy problem: start at 1, reach 22 using the "thoughts" `+3`, `*2`, `-1`. The value function scores a
state by closeness to the target (a real ToT would ask the LLM to score).

```python run
OPS = {"+3": lambda x: x + 3, "*2": lambda x: x * 2, "-1": lambda x: x - 1}

def value(x, target):
    return -abs(target - x)

def beam_search(start, target, width, depth):
    beam = [(start, [])]
    for d in range(depth):
        candidates = [(OPS[o](x), path + [o]) for x, path in beam for o in sorted(OPS)]
        candidates.sort(key=lambda c: (-value(c[0], target), c[1]))
        beam = candidates[:width]
        print(f"depth {d + 1}:", [(x, "".join(p)) for x, p in beam])
        for x, p in beam:
            if x == target:
                return p
    return None

print("solution:", beam_search(1, 22, width=2, depth=5))
```

Greedy search (width 1) can get stuck where the locally best move is wrong; a wider beam keeps
alternatives alive. Change `width` to 1 and compare.

## Exercise: count expansions

Write `beam(start, target, width, depth)` like above (same ops, same sort key) but return
`(path_or_None, expansions)` where `expansions` is the total number of candidate states generated
(each op applied to each beam state counts as one). Stop as soon as a beam contains the target.

```python exercise id=beam
OPS = {"+3": lambda x: x + 3, "*2": lambda x: x * 2, "-1": lambda x: x - 1}

def beam(start, target, width, depth):
    # TODO
    return (None, 0)

print(beam(1, 8, 2, 4))
print(beam(1, 22, 3, 5))
print(beam(1, 1000, 2, 2))
```

```text expect id=beam
(['+3', '*2'], 9)
(['+3', '*2', '+3', '*2'], 30)
(None, 9)
```

```python solution id=beam
OPS = {"+3": lambda x: x + 3, "*2": lambda x: x * 2, "-1": lambda x: x - 1}

def beam(start, target, width, depth):
    states, expansions = [(start, [])], 0
    for _ in range(depth):
        cands = [(OPS[o](x), p + [o]) for x, p in states for o in sorted(OPS)]
        expansions += len(cands)
        cands.sort(key=lambda c: (abs(target - c[0]), c[1]))
        states = cands[:width]
        for x, p in states:
            if x == target:
                return (p, expansions)
    return (None, expansions)

print(beam(1, 8, 2, 4))
print(beam(1, 22, 3, 5))
print(beam(1, 1000, 2, 2))
```

## Interview check

**Q: What does Tree of Thoughts add over chain-of-thought?**
> Multiple candidate thoughts per step, an evaluator that scores partial solutions, and a search strategy (beam/BFS or DFS with backtracking), so the model can explore and abandon bad lines of reasoning.

**Q: What is the cost?**
> Calls multiply: roughly branching factor times beam width times depth, plus evaluation calls. Use it for hard, verifiable problems where accuracy matters more than latency.

**Q: How does LATS differ from ToT?**
> It searches over agent trajectories with Monte Carlo tree search (UCT selection, expansion, simulation, backpropagation), uses real environment feedback as part of the value, and adds Reflexion-style reflections on failed branches.

**Q: Why is tree search rare in production agents?**
> Side-effecting tools cannot be branched or rolled back, latency and cost multiply, and a good value function is hard. It fits code generation with tests, math, and offline batch tasks.

**Q: What is a value function here?**
> A score for a partial state: an LLM prompt ("rate 1-10 how likely this leads to a solution"), a heuristic, or a deterministic check like running tests. Better value functions matter more than wider search.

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

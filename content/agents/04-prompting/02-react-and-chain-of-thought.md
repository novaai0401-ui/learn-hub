---
title: ReAct and chain-of-thought
description: Chain-of-thought gives a model room to reason; ReAct interleaves reasoning with actions and observations. Build a text-based ReAct agent with a parser, and see why native tool calling replaced the text format.
minutes: 15
objectives:
  - Explain chain-of-thought and why it helps
  - Implement a text-protocol ReAct loop with a robust parser
  - Compare text ReAct with native tool calling
---

## Explain it like I'm 10

Models often do better when they work through a problem step by step instead of blurting out an answer. Chain-of-thought means writing the reasoning out first. ReAct goes further: think, take an action, look at what came back, then think again.

It is like solving a maths word problem at school. Chain-of-thought is showing your working on paper. ReAct is like a detective: "I think the cat is in the garden, so I will look there. I looked, and it is not there. So now I think it is under the bed."

Tiny example: Thought: "I need today's price." Action: search "apple price". Observation: "40 rupees". Thought: "Three apples is 120." Answer: "120 rupees."

Words to know:
- Chain-of-thought: writing out reasoning steps before the answer.
- ReAct: short for reason plus act, a loop of thought, action and observation.
- Observation: what the agent sees after its action.
- Parser: code that reads the model's text and pulls out the action to run.
- Stop sequence: a word that tells the model to stop writing so your code can act.
- Self-consistency: asking several times and taking the most common answer.
- Native tool calling: a built-in, structured way to request tools, replacing text parsing.

## Chain-of-thought (CoT)

Asking a model to reason step by step before answering (Wei et al. 2022, "Let's think step by step" in
Kojima et al.) improves multi-step tasks, because each generated token conditions the next: the model
computes intermediate results *in the output*. Variants: **self-consistency** (sample several chains,
majority-vote the answer, module 05), and asking for reasoning inside tags (`<thinking>`) so code can
strip it before showing the user.

## ReAct = Reason + Act

ReAct (Yao et al. 2022) interleaves thoughts with tool use:

```text
Question: Who is older, the CEO of A or the CEO of B?
Thought: I need both CEOs' ages. Start with A.
Action: search
Action Input: CEO of A
Observation: Jane Doe, born 1970.
Thought: Now B.
Action: search
Action Input: CEO of B
Observation: John Roe, born 1965.
Thought: 1965 is earlier, so John Roe is older.
Final Answer: John Roe (CEO of B).
```

The harness parses `Action` / `Action Input`, runs the tool, appends `Observation:`, and stops at
`Final Answer:`. The reasoning grounds each action and makes traces readable; observations ground the
reasoning in facts (less hallucination than CoT alone).

## A text ReAct loop

```python run
import re

PATTERN = re.compile(r"Action:\s*(\w+)\s*\nAction Input:\s*(.+)")

def react(llm, tools, question, max_steps=5):
    transcript = f"Question: {question}\n"
    for _ in range(max_steps):
        out = llm([{"role": "user", "content": transcript}])["text"]
        transcript += out + "\n"
        if "Final Answer:" in out:
            return out.split("Final Answer:")[1].strip(), transcript
        m = PATTERN.search(out)
        if not m:
            transcript += "Observation: could not parse an Action. Use the Action / Action Input format.\n"
            continue
        name, arg = m.group(1), m.group(2).strip()
        obs = tools[name](arg) if name in tools else f"unknown tool {name}"
        transcript += f"Observation: {obs}\n"
    return None, transcript

FACTS = {"CEO of A": "Jane Doe, born 1970", "CEO of B": "John Roe, born 1965"}
llm = ScriptedLLM([
    {"text": "Thought: I need A's CEO.\nAction: search\nAction Input: CEO of A"},
    {"text": "Thought: Now B.\nAction: search\nAction Input: CEO of B"},
    {"text": "Thought: 1965 < 1970.\nFinal Answer: John Roe (CEO of B)"},
])
answer, t = react(llm, {"search": lambda q: FACTS.get(q, "no result")}, "Who is older?")
print(t)
print("ANSWER:", answer)
```

Real text-ReAct implementations also pass a **stop sequence** (`"Observation:"`) so the model cannot
invent its own observation, a famous failure of the format.

## Text ReAct vs native tool calling

| | Text ReAct | Native tool calling |
|---|---|---|
| Parsing | regex on free text, fragile | structured blocks, ids |
| Arguments | one string | JSON validated against a schema |
| Parallel actions | awkward | built-in |
| Hallucinated observations | possible without stop sequences | impossible: results come from your code |
| Reasoning | visible "Thought:" lines | optional text before calls, or extended thinking |

Today "ReAct agent" usually means the **pattern** (reason, act, observe loop) implemented with native
tool calls, as in LangGraph's prebuilt ReAct agent or LangChain 1.x `create_agent`.

## Exercise: a tolerant parser

Write `parse(text)` returning `("final", answer)`, `("action", name, input)` or `("error", message)`.
Accept `Action:` and `Action Input:` in any case and with extra spaces; strip surrounding quotes from the
input. A `Final Answer:` wins if present.

```python exercise id=parse
import re

def parse(text):
    # TODO
    return ("error", "no action")

print(parse("Thought: hi\nAction: search\nAction Input: weather Paris"))
print(parse('thought: x\naction:  lookup \naction input: "A17"'))
print(parse("Thought: done\nFinal Answer: 42"))
print(parse("I think the answer is 42"))
```

```text expect id=parse
('action', 'search', 'weather Paris')
('action', 'lookup', 'A17')
('final', '42')
('error', 'no action')
```

```python solution id=parse
import re

def parse(text):
    f = re.search(r"final answer:\s*(.+)", text, re.I)
    if f:
        return ("final", f.group(1).strip())
    m = re.search(r"action:\s*(\w+)\s*\n\s*action input:\s*(.+)", text, re.I)
    if not m:
        return ("error", "no action")
    return ("action", m.group(1), m.group(2).strip().strip('"\''))

print(parse("Thought: hi\nAction: search\nAction Input: weather Paris"))
print(parse('thought: x\naction:  lookup \naction input: "A17"'))
print(parse("Thought: done\nFinal Answer: 42"))
print(parse("I think the answer is 42"))
```

## Interview check

**Q: Explain ReAct in two sentences.**
> The model alternates Thought (reasoning about what to do), Action (a tool call) and Observation (the tool result fed back) until it produces a final answer. Reasoning guides actions and observations ground reasoning.

**Q: Why does chain-of-thought improve accuracy?**
> The model generates intermediate steps as tokens, so later tokens can condition on computed intermediate results instead of jumping to an answer in one forward pass. It trades tokens (cost, latency) for accuracy.

**Q: What is the classic failure of text-based ReAct?**
> The model hallucinates the Observation itself and keeps going. Fix with a stop sequence on "Observation:" or, better, native tool calling where observations only come from your code.

**Q: Is ReAct obsolete?**
> The text format mostly is; the pattern is not. Native tool-calling agents are ReAct loops with structured actions.

**Q: Should you show the model's reasoning to end users?**
> Usually not raw: it can be long, wrong in intermediate steps, or reveal internal instructions. Log it for debugging and evaluation, and show a summary.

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

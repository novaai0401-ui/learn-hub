---
title: Inspect and Giskard
description: "Inspect's task, solver and scorer, Giskard Checks scenarios, and a mini re-implementation."
minutes: 12
objectives:
  - Read an Inspect task
  - Read a Giskard scenario
  - Compose solvers
---

## Explain it like I'm 10

Inspect is an open-source testing framework from the UK AI Security Institute. It describes an eval as a task built from a dataset, solvers that produce the answer step by step, and a scorer. Giskard offers checks and scenario tests for AI apps. This lesson shows both and builds mini versions.

It is like a science experiment kit. The dataset is the list of experiments. The solvers are the steps you follow, one after another, such as "add instructions", then "ask the model". The scorer is the measuring tool at the end.

Tiny example: a chain of two solvers: first add "answer in one word", then call the model. For "capital of Japan?", the chain produces "Tokyo", and the scorer marks it correct.

Words to know:
- Inspect: an open-source framework for running AI evaluations.
- Task: a dataset plus solvers plus a scorer.
- Solver: a step that transforms the input or calls the model.
- Solver chain: several solvers run in order.
- Scorer: the step that grades the final output.
- Giskard: a tool for scanning and scenario-testing AI apps.
- Scenario: a scripted situation used as a test.

> **Status:** Inspect is established in safety evaluation. Giskard v3 is newer and PyPI still classes it Beta, so treat it as emerging.

## Inspect (UK AI Security Institute and Meridian Labs)

```python
from inspect_ai import Task, task
from inspect_ai.dataset import FieldSpec, hf_dataset
from inspect_ai.scorer import model_graded_qa
from inspect_ai.solver import generate

@task
def simpleqa():
    return Task(
        dataset=hf_dataset("codelion/SimpleQA-Verified", split="train",
                           sample_fields=FieldSpec(input="problem", target="answer")),
        solver=generate(),
        scorer=model_graded_qa(),
    )
```

```bash
inspect eval simpleqa.py --model openai/gpt-5
```

Its model separates a **dataset**, a chain of **solvers** (prompt shaping, generation, critique, tools), and **scorers**. Its strength is rigorous evaluation: running agents with tools in sandboxes (Docker, Kubernetes and others through an extension API), logs, and a log viewer. Model ids take the form `provider/model`.

## Giskard

Giskard v3 (3.0.1 at the time of checking, Python 3.12+) splits into **Checks** and **Scan**. Older blog posts show the v2 `giskard.scan(model)` style. v2 is no longer maintained, and its automatic tabular scan is not planned for v3, so check what you are reading.

```bash
pip install giskard             # includes giskard-checks
pip install "giskard[scan]"     # adds the vulnerability scan
pip install "giskard[openai]"   # provider SDK for LLM judges and generators
```

```python
from giskard.scan import vulnerability_scan

await vulnerability_scan(
    target=my_agent,            # async callable: str -> str
    description="A customer support chatbot for an e-commerce platform.",
    languages=["en"],
)
```

```python
import asyncio
from giskard.checks import Scenario, Groundedness

async def main():
    scenario = (
        Scenario("test_france_capital")
        .interact(inputs="What is the capital of France?",
                  outputs="The capital of France is Paris.")
        .check(Groundedness(name="answer is grounded",
                            target_key="trace.last.outputs",
                            context="France's capital and largest city is Paris."))
    )
    result = await scenario.run()
    result.print_report()

asyncio.run(main())
```

Checks include `FnCheck`, `LLMJudge`, `Groundedness`, `Conformity`, `Toxicity`, plus `AllOf`, `AnyOf`, `Not`. `UserSimulator` drives multi-turn scenarios. A check failing stops the later steps of a scenario.

## Mini Inspect and mini Scenario

```python run
def system(msg):
    def s(state):
        state["messages"].insert(0, msg)
        return state
    return s

def generate(llm):
    def s(state):
        state["output"] = llm(" ".join(state["messages"]))
        return state
    return s

def includes(state, target):
    return target.lower() in state["output"].lower()

def eval_task(dataset, solvers, scorer):
    hits = 0
    for inp, tgt in dataset:
        st = {"messages": [inp], "output": ""}
        for s in solvers:
            st = s(st)
        hits += scorer(st, tgt)
    return hits / len(dataset)

llm = lambda p: "Paris" if "geography" in p and "France" in p else "unsure"
data = [("Capital of France?", "Paris")]
print(eval_task(data, [generate(llm)], includes))
print(eval_task(data, [system("You are a geography expert."), generate(llm)], includes))

class Scenario:
    def __init__(self, name): self.steps, self.name = [], name
    def interact(self, i, o): self.steps.append(("turn", i, o)); return self
    def check(self, fn): self.steps.append(("check", fn)); return self
    def run(self):
        last = None
        for s in self.steps:
            if s[0] == "turn":
                last = s[2]
            elif not s[1](last):
                return "failed, later steps skipped"
        return "passed"

print(Scenario("a").interact("q", "bad").check(lambda o: o == "good").interact("q2", "x").run())
```

## Exercise: solver chain

```python exercise id=solver
# Implement run_chain(solvers, state): applies each solver in order. A solver may set
# state["done"]=True to stop the chain early (like early completion). Return the state.
def run_chain(solvers, state):
    return state  # TODO

def add(x):
    return lambda s: {**s, "log": s["log"] + [x]}

stop = lambda s: {**s, "done": True}
print(run_chain([add("a"), stop, add("b")], {"log": []})["log"])
print(run_chain([add("a"), add("b")], {"log": []})["log"])
```
```python solution id=solver
def run_chain(solvers, state):
    for s in solvers:
        state = s(state)
        if state.get("done"):
            break
    return state

def add(x):
    return lambda s: {**s, "log": s["log"] + [x]}

stop = lambda s: {**s, "done": True}
print(run_chain([add("a"), stop, add("b")], {"log": []})["log"])
print(run_chain([add("a"), add("b")], {"log": []})["log"])
```
```text expect id=solver
['a']
['a', 'b']
```

## Interview check

**Q: What are Inspect's core concepts?**
> Task, dataset, solver chain, scorer, with logs and sandboxed tool use.

**Q: When would you choose Inspect?**
> For rigorous, reproducible evaluation, especially agents needing sandboxes and safety evals.

**Q: What is a Giskard Scenario?**
> A sequence of interactions and checks, run as a test, where a failed check stops later steps.

**Q: What does `target_key` do in Giskard?**
> It selects a value from the trace with a JSONPath-like key, such as the last output.

**Q: How do you handle outdated tutorials?**
> Check the package version and the official docs. Eval tooling changes quickly: Giskard v3 replaced the v2 `scan(model)` LLM scan with `vulnerability_scan(target=...)`, and dropped the tabular scan.

---
title: Ragas, LangSmith and Braintrust
description: "Real SDK code for RAG metrics, datasets and experiments, with a fake experiment store."
minutes: 12
objectives:
  - Call a Ragas metric through the collections API
  - Run a LangSmith evaluate
  - Run a Braintrust Eval
---

## Explain it like I'm 10

Three more tools. Ragas gives ready-made scores for search-and-answer systems, like whether the answer sticks to the documents. LangSmith and Braintrust store test sets and experiment results so you can compare runs over time.

It is like a school's marking tools. One is a special marking guide for book reports: does every claim match the book? The other two are filing cabinets that keep every class's results so you can compare this term with last term.

Tiny example: an answer makes 4 claims. 3 can be found in the documents and 1 cannot. Faithfulness is 3 out of 4, or 0.75.

Words to know:
- Ragas: a library of metrics for RAG systems.
- RAG: retrieval-augmented generation, answering using fetched documents.
- Faithfulness: the share of claims supported by the documents.
- Claim: one factual statement in an answer.
- Experiment: one run of a system over a dataset, with its scores.
- Experiment store: a place that saves experiments to compare later.

> **Status: established.** The workflows are mature. Ragas's collections API is the current form and the older one is on its way out.

## Ragas

Lesson 05/02 shows `ragas.metrics.collections.Faithfulness`. Custom discrete metrics:

```python
from ragas.llms import llm_factory
from ragas.metrics import DiscreteMetric

llm = llm_factory("gpt-4o-mini", client=client)
metric = DiscreteMetric(
    name="summary_accuracy",
    allowed_values=["accurate", "inaccurate"],
    prompt="Grade this summary. Response: {response}",
)
score = await metric.ascore(llm=llm, response="...")   # the LLM goes to the call, not the constructor
print(score.value, score.reason)
```

## LangSmith

Depth in `langchain` 10/02.

```python
from langsmith import Client

client = Client()
dataset = client.create_dataset(dataset_name="Toxic Queries")
client.create_examples(dataset_id=dataset.id, examples=[
    {"inputs": {"text": "Shut up, idiot"}, "outputs": {"label": "Toxic"}},
])

def correct(inputs: dict, outputs: dict, reference_outputs: dict) -> bool:
    return outputs["class"] == reference_outputs["label"]

results = client.evaluate(
    classifier,                      # your target
    data=dataset.name,
    evaluators=[correct],
    experiment_prefix="baseline",
    max_concurrency=4,
)
```

## Braintrust

```python
from braintrust import Eval
from autoevals import ExactMatch

Eval(
    "Evaluation quickstart",
    experiment_name="Movie matcher",
    data=[{"input": "A detective hunts a killer using the seven deadly sins.", "expected": "Se7en"}],
    task=task,
    scores=[ExactMatch],
)
```

```bash
bt eval movie_matcher.py
```

## The experiment model

```python run
class Store:
    def __init__(self):
        self.exps = {}
    def evaluate(self, name, target, data, evaluators):
        rows = []
        for ex in data:
            out = target(ex["inputs"])
            rows.append({e.__name__: e(ex["inputs"], out, ex["outputs"]) for e in evaluators})
        self.exps[name] = rows
    def compare(self, a, b, m):
        return [y[m] - x[m] for x, y in zip(self.exps[a], self.exps[b])]

def correct(i, o, r): return int(o["class"] == r["label"])

data = [{"inputs": {"t": "idiot"}, "outputs": {"label": "Toxic"}},
        {"inputs": {"t": "thanks"}, "outputs": {"label": "OK"}}]
s = Store()
s.evaluate("v1", lambda i: {"class": "Toxic"}, data, [correct])
s.evaluate("v2", lambda i: {"class": "Toxic" if "idiot" in i["t"] else "OK"}, data, [correct])
print(s.compare("v1", "v2", "correct"))
```

## Exercise: faithfulness from claims

```python exercise id=ragas
# verdicts: list of booleans (claim supported?). Faithfulness = supported/total.
# An empty answer has no claims: return None rather than a fake score.
def faithfulness(verdicts):
    return 0.0  # TODO

print(faithfulness([True, False]))
print(faithfulness([True, True, True, False]))
print(faithfulness([]))
```
```python solution id=ragas
def faithfulness(verdicts):
    if not verdicts:
        return None
    return sum(verdicts) / len(verdicts)

print(faithfulness([True, False]))
print(faithfulness([True, True, True, False]))
print(faithfulness([]))
```
```text expect id=ragas
0.5
0.75
None
```

## Interview check

**Q: What does an evaluator look like in LangSmith?**
> A function of `inputs`, `outputs` and `reference_outputs` that returns a score.

**Q: What does Braintrust's `Eval` take?**
> A project name, `data`, a `task` and `scores`, with autoevals scorers such as `ExactMatch`.

**Q: Which Ragas API should new code use?**
> The collections API from `ragas.metrics.collections`. The older classes were deprecated in 0.4 and are slated for removal in 1.0. Note the difference: collections metrics take `llm` in the constructor, while `DiscreteMetric.ascore` takes it per call.

**Q: Why store experiments?**
> For row-level comparison across versions and audit of what shipped.

**Q: Would you run all three?**
> No. Pick one system of record. A metric library such as Ragas can feed any of them.


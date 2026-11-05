---
title: The eval landscape
description: "Offline versus online, layered checks from cheap to costly, metric families, and links to the RAG, agents and LangChain tracks."
minutes: 12
objectives:
  - Separate tests, offline evals, online evals and monitoring
  - Order checks from cheap to expensive
  - Know which metric families exist
---

## Explain it like I'm 10

An eval is a test that measures how well an AI system is doing, usually as a score. There are many kinds, from cheap quick checks to slow expensive ones, and some run before release while others watch real users afterwards. This lesson is the map of them all.

It is like checking a cake. First the cheap checks: is it the right shape, did it rise? Then a quick taste. Only if those pass do you pay a food critic. And after you start selling it, you read customer reviews.

Tiny example: 100 answers go through a free format check first. 20 fail and stop there. Only the other 80 go to the costly AI judge, so you pay for 80 judgings, not 100.

Words to know:
- Eval: short for evaluation, a measured test of quality.
- Offline eval: testing on saved examples before release.
- Online eval: scoring real traffic after release.
- Layered checks: running cheap checks first and expensive ones only if needed.
- Short-circuit: stopping early when a cheap check already failed.
- Metric: a number that measures one aspect of quality.

## Four layers

| Layer | Runs | Measures | Cost |
|---|---|---|---|
| Unit tests with a fake model | Every commit | Your code | Free, milliseconds |
| Deterministic assertions on real outputs | Every PR | Format, must-contain, schema, tool name | Model calls |
| Scored evals (judges, similarity) | PR or nightly | Quality | Model calls, plus judge calls |
| Online evals and monitoring | Production | Real traffic, drift, user outcomes | Sampling budget |

**Offline** evals use a fixed dataset, so versions compare cleanly, but they only know what the dataset knows. **Online** evals see reality, but without labels by default and on traffic that keeps changing.

**A cheap check that fails short-circuits an expensive one.** There is no point paying a judge to grade JSON that does not parse.

```python run
import json

CALLS = {"judge": 0}

def judge(text):
    CALLS["judge"] += 1
    return "refund" in text

def layered(output):
    try:
        data = json.loads(output)                 # layer 1: parses
    except ValueError:
        return "fail:schema"
    if "answer" not in data:                      # layer 2: shape
        return "fail:field"
    return "pass" if judge(data["answer"]) else "fail:judge"   # layer 3: costly

for o in ['not json', '{"x": 1}', '{"answer": "refund in 5 days"}', '{"answer": "no idea"}']:
    print(layered(o))
print("judge calls:", CALLS["judge"], "of 4")
```

## Metric families

* **Exact and rule based:** equality, regex, JSON schema, must-contain, forbidden phrases.
* **Similarity:** embedding cosine, edit distance. Cheap, but "is" and "is not" sit close together, so high similarity does not mean correct.
* **Judge based:** an LLM grades against a rubric (module 3).
* **Task outcome:** did the booking exist in the database afterwards? The strongest kind when you can get it.
* **Human review:** the ground truth that calibrates everything else.

## What is already taught elsewhere

This track concentrates on testing discipline and links to depth elsewhere:

* Retrieval and generation metrics implemented: `rag` track, module 12.
* Trajectory modes, pass@k and benchmarks: `agents` track, module 12.
* LangSmith datasets, evaluators and online evals: `langchain` track, module 10.
* Guardrail architecture and the lethal trifecta: `agents` track, module 10.

## Exercise: short-circuit cost

```python exercise id=cost
# Each check is (name, cost, pass_rate). Checks run in order and stop at the first failure.
# Expected cost per item = sum of cost * P(all earlier checks passed).
def expected_cost(checks):
    return 0.0  # TODO

fast_first = [("schema", 0, 0.5), ("regex", 0, 0.8), ("judge", 10, 0.9)]
judge_first = [("judge", 10, 0.9), ("schema", 0, 0.5), ("regex", 0, 0.8)]
print(round(expected_cost(fast_first), 4))
print(round(expected_cost(judge_first), 4))
```
```python solution id=cost
def expected_cost(checks):
    total, reach = 0.0, 1.0
    for _, cost, rate in checks:
        total += cost * reach
        reach *= rate
    return total

fast_first = [("schema", 0, 0.5), ("regex", 0, 0.8), ("judge", 10, 0.9)]
judge_first = [("judge", 10, 0.9), ("schema", 0, 0.5), ("regex", 0, 0.8)]
print(round(expected_cost(fast_first), 4))
print(round(expected_cost(judge_first), 4))
```
```text expect id=cost
4.0
10.0
```

## Interview check

**Q: Offline versus online evals?**
> Offline runs a fixed dataset before release: repeatable and comparable, but only as good as the dataset. Online scores sampled real traffic after release: real, but unlabelled and not cleanly comparable. You need both, and online failures feed the offline set.

**Q: Why order checks from cheap to expensive?**
> A failed parse makes grading pointless. Expected cost falls by the pass rate of every earlier filter.

**Q: Why is embedding similarity a weak correctness metric?**
> Negation, numbers and entity swaps change meaning but barely move the vector. Use it for retrieval or as a cheap filter, not as a final verdict.

**Q: What is the strongest eval signal when available?**
> The real task outcome: state in a system of record, a passing test, a resolved ticket. It needs no judgement about wording.

**Q: Where do humans fit if you have judges?**
> Humans label the calibration set that tells you how far to trust the judge, and they review disagreements. A judge without human labels is an unmeasured instrument.


---
title: Judge biases
description: "Leniency, position, length, anchoring, self-preference and inconsistency, with experiments that flip conditions to detect them."
minutes: 13
objectives:
  - Name the common biases of LLM judges
  - Detect position bias with swapped trials
  - Measure self-consistency
---

## Explain it like I'm 10

AI judges have bad habits, just like people. They may be too kind, prefer whichever answer they see first, prefer longer answers, prefer their own writing, or give different scores to the same thing. You find these habits by swapping things around and seeing if the verdict changes.

It is like a talent show judge who always prefers the first act. To test this, you show acts A then B, then B then A. If the judge picks whichever came first both times, that is position bias, not a real preference.

Tiny example: you show 10 pairs in both orders. In 3 pairs, the winner flips when the order flips, a 30 percent flip rate. Those 3 are sent to a human.

Words to know:
- Bias: a steady tilt that makes judgements unfair.
- Leniency: grading too kindly.
- Position bias: favouring the answer in a certain position.
- Length bias: favouring longer answers.
- Self-preference: favouring answers from the same model.
- Anchoring: being pulled by an earlier number or hint.
- Flip rate: how often a verdict changes when a meaningless detail changes.
- Escalation: passing unclear cases to a human.

| Bias | What it looks like | Mitigation |
|---|---|---|
| Leniency / sycophancy | Passes too much | Require evidence, calibrate on labelled failures |
| Position | Prefers answer A in a comparison | Run both orders and aggregate |
| Length / verbosity | Longer sounds better | Fact-anchored rubric, padding tests |
| Confident tone | Confident wrong beats hedged right | Compare claims with a reference |
| Anchoring | A shown score sways the verdict | Hide earlier scores, grade independently |
| Self-preference | Prefers text from its own model family | Different judge model |
| Group bias | Harsher on some dialects or names | Counterfactual tests (06/04) |
| Inconsistency | Same input, different verdict | Repeat, take the majority, measure flip rate |

Position, verbosity and self-enhancement biases are discussed in Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena" (2023).

## Detecting position bias

Show the same pair in both orders. An unbiased judge's choice of *content* does not change.

```python run
import random

def biased_judge(first, second, rng, position_pull=0.25):
    p_first = 0.5 + (first - second) * 0.5 + position_pull
    return "first" if rng.random() < p_first else "second"

rng = random.Random(0)
N = 2000
ab = sum(biased_judge(0.5, 0.5, rng) == "first" for _ in range(N)) / N
print("equal quality, picks slot 1:", round(ab, 3))

wins_x = 0
for i in range(N):
    wins_x += biased_judge(0.6, 0.5, rng) == "first"     # X shown first
    wins_x += biased_judge(0.5, 0.6, rng) == "second"    # X shown second
print("X preference, both orders:", round(wins_x / (2 * N), 3))
```

A fair judge would sit at 0.5 on the first line. Counterbalancing cancels the pull: X's rate comes back near 0.55, its real edge in this model, because the +0.25 in one order offsets the -0.25 in the other.

## Self-consistency

Ask the same question k times and take the flip rate. A case where the judge splits 3 to 2 is effectively unjudged and can go to a human.

## Exercise: flip rate and escalation

```python exercise id=flip
# trials maps case -> repeated verdicts (1 pass, 0 fail). Return the fraction of cases
# that are not unanimous, and sorted cases whose majority share is below 0.8.
trials = {"a": [1,1,1,1,1], "b": [1,0,1,0,1], "c": [0,0,0,0,1], "d": [1,1,0,0,0], "e": [0,0,0,0,0]}

def analyse(trials):
    return 0.0, []  # TODO

flip, esc = analyse(trials)
print(round(flip, 4))
print(esc)
```
```python solution id=flip
trials = {"a": [1,1,1,1,1], "b": [1,0,1,0,1], "c": [0,0,0,0,1], "d": [1,1,0,0,0], "e": [0,0,0,0,0]}

def analyse(trials):
    n = sum(1 for v in trials.values() if len(set(v)) > 1)
    esc = sorted(k for k, v in trials.items()
                 if max(sum(v), len(v) - sum(v)) / len(v) < 0.8)
    return n / len(trials), esc

flip, esc = analyse(trials)
print(round(flip, 4))
print(esc)
```
```text expect id=flip
0.6
['b', 'd']
```

## Exercise: separate edge from position pull

```python exercise id=counter
# first: rate X wins when shown first. second: rate X wins when shown second.
# edge is their mean. pull is half their difference. Return both rounded to 4.
def analyse(first, second):
    return 0.0, 0.0  # TODO

print(analyse(0.8, 0.3))
print(analyse(0.5, 0.5))
```
```python solution id=counter
def analyse(first, second):
    return round((first + second) / 2, 4), round((first - second) / 2, 4)

print(analyse(0.8, 0.3))
print(analyse(0.5, 0.5))
```
```text expect id=counter
(0.55, 0.25)
(0.5, 0.0)
```

## Interview check

**Q: What biases do LLM judges have?**
> Leniency, position, verbosity, confident tone, anchoring, self-preference, group bias and plain inconsistency.

**Q: How do you test for position bias?**
> Show identical-quality pairs and check for a split near 50%, then run real comparisons in both orders and aggregate.

**Q: Does majority voting fix a biased judge?**
> It removes random noise, not systematic bias. Five lenient votes are still lenient. Correct bias by calibration.

**Q: Why should the judge differ from the model under test?**
> Correlated errors: a model tends to accept its own characteristic mistakes and style. A different family reduces this without removing it.

**Q: How would you check for length bias?**
> Build pairs with identical facts and different length, or pad an output. The verdict should not move. That is a metamorphic test of the judge.


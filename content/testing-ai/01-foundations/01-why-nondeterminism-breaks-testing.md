---
title: Why nondeterminism breaks classic testing
description: "What an assertion assumes, the ways LLM systems violate it, and the shift from a boolean test to a measured rate."
minutes: 14
objectives:
  - State the assumptions a classic unit test makes
  - Name the sources of LLM nondeterminism
  - Explain why a rate, not one sample, is the unit of evidence
---

## Explain it like I'm 10

A normal test assumes that the same input always gives the same output, so one run tells you pass or fail. AI models can give a different answer each time, so one run proves little. Instead you run many times and measure how often it works.

It is like testing a new basketball player. One shot going in does not prove they are good, and one miss does not prove they are bad. You watch twenty shots and say "they score 15 out of 20".

Tiny example: a chatbot answers a question correctly 9 times out of 10. A single test run passes 90 percent of the time and fails the rest, so the test looks random. Retrying failures until they pass would hide that 1 in 10 users gets a wrong answer.

Words to know:
- Nondeterminism: the same input can give different outputs.
- Assertion: a line in a test that checks one expected fact.
- Deterministic: always gives the same output for the same input.
- Pass rate: the share of runs that succeed.
- Retry: running a failed test again, which can make the pass rate look better than it is.
- LLM: a large language model, the AI that reads and writes text.

## What a classic test assumes

`assert add(2, 2) == 4` rests on three silent assumptions:

1. **Determinism**: same input, same output.
2. **A known oracle**: you can state the exact right answer.
3. **A stable system**: the code under test changes only when you change it.

An LLM application breaks all three.

| Assumption | How it breaks |
|---|---|
| Determinism | Sampling (temperature, top-p), plus floating-point and batching differences on the server. A `seed` is best effort where offered, and `temperature=0` does not guarantee identical bytes |
| Oracle | "Summarise this ticket" has many right answers, and "right" is a judgement |
| Stability | A provider updates a model behind an alias, your retrieved documents change, user language shifts |

There is a fourth problem: **the input space is unbounded**. A function taking an enum has few equivalence classes. Natural language has no clean partition, so you sample rather than enumerate.

## Failure is a rate, not an event

If a system answers correctly with probability p, one passing run tells you very little. Here is a scripted fake LLM with a known p.

```python run
import random

def fake_llm(prompt, rng, p_correct):
    return "Paris" if rng.random() < p_correct else "Lyon"

def one_test(rng, p):
    return fake_llm("Capital of France?", rng, p) == "Paris"

rng = random.Random(0)
for p in (0.99, 0.8, 0.5):
    runs = [one_test(rng, p) for _ in range(1000)]
    print(f"true p={p}: green {sum(runs)/10:.1f}% of CI runs")
print("P(5 of 5 green | p=0.8) =", round(0.8**5, 4))
```

A 50% system passes one assertion half the time. An 80% system passes five in a row about a third of the time. Retrying a red test until it goes green converts a measurement into a lie: with three attempts the 50% system goes green 87.5% of the time.

## The shift in mindset

| Classic test | Eval |
|---|---|
| One input | A dataset |
| Exact assertion | A score from a metric, often graded |
| Pass or fail | A rate with an uncertainty |
| Green is required | A threshold, compared with a baseline |
| Failure means a bug | Failure means investigate: bug, bad example, or noise |

The deterministic parts of an AI app (prompt templating, tool argument parsing, retry logic, output schema) still get ordinary unit tests. A good suite pushes as much as possible into that layer and uses evals only for what is truly probabilistic.

> **Common confusion.** "Flaky" in classic testing means a defect in the test. In evals, variation is a property of the system, and you measure it instead of eliminating it.

## Exercise: retries inflate the pass rate

```python exercise id=retry
# A test with true pass probability p is attempted up to k times in total.
# Return the probability that CI ends green.
def green(p, k):
    return 0.0  # TODO

print(round(green(0.5, 3), 4))
print(round(green(0.8, 2), 4))
print(round(green(0.2, 5), 4))
```
```python solution id=retry
def green(p, k):
    return 1 - (1 - p) ** k

print(round(green(0.5, 3), 4))
print(round(green(0.8, 2), 4))
print(round(green(0.2, 5), 4))
```
```text expect id=retry
0.875
0.96
0.6723
```

## Interview check

**Q: Why can't you set temperature to 0 and assert on the string?**
> It reduces sampling variance but does not guarantee identical output: backends and silent model updates still change it. Worse, it pins one answer without saying whether that answer is good, and harmless rewording fails the test. You would test wording, not behaviour.

**Q: Which assumptions of a unit test do LLMs violate?**
> Determinism, an exact oracle, and a stable system under test. The unbounded input space is a further problem: you sample rather than enumerate.

**Q: Your eval failed once and passed on re-run. What do you do?**
> Do not treat the re-run as truth. Run the case N times and estimate the rate. If it is a must-pass safety case, any failure is a finding. Retrying until green inflates the result to 1-(1-p)^k.

**Q: Does everything in an AI app need evals?**
> No. Templating, parsing, routing logic, tool schemas and retries are deterministic and take normal unit tests with a fake model. Evals are slow and costly, so reserve them for model behaviour.

**Q: What replaces pass or fail?**
> A score over a dataset, reported with a confidence interval and compared with a baseline, plus a small set of zero-tolerance checks that stay boolean.


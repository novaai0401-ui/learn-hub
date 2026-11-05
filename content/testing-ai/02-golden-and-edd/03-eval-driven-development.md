---
title: Eval-driven development
description: "TDD for prompts: error analysis first, write the failing eval, change the prompt, keep the score, do not overfit."
minutes: 13
objectives:
  - Run the red-green loop on a prompt
  - Start from error analysis rather than generic metrics
  - Recognise where the TDD analogy breaks
---

## Explain it like I'm 10

Eval-driven development means improving an AI system the way test-driven developers improve code. First look at real mistakes, write an eval that catches one, watch it fail, change the prompt, and keep the change only if the score improves.

It is like coaching a footballer. You watch a match and notice they miss left-footed shots. You set up a drill for left-footed shots and count their score. Then you coach, and repeat the drill. Where the picture stops working: AI scores wobble from run to run, and if you tune only for one drill you can overfit and get worse elsewhere.

Tiny example: you spot 4 wrong answers about refunds. You write an eval with those 4 cases; it scores 0 out of 4. You change the prompt; it now scores 4 out of 4, and the older cases still pass.

Words to know:
- Eval-driven development: building with evals as the guide, like test-driven development.
- Error analysis: reading real failures to find patterns.
- Red before green: the new eval should fail before the fix.
- Prompt: the instructions given to the model.
- Overfit: getting good at the test examples but not the real task.
- TDD: test-driven development, writing a failing test before the code.

## The loop

1. **Look at real outputs.** Read 50 to 100 traces and write down what went wrong in free text. Group the notes into failure categories. This **error analysis** stops you adopting generic metrics that measure nothing you care about.
2. **Write the eval first.** Turn the top category into cases and a scorer. It must fail on the current prompt, which shows it can detect the problem.
3. **Change the smallest thing:** prompt, retrieval, tool description.
4. **Rerun the whole suite,** not just the new cases.
5. **Commit the prompt, the cases and the score together.**

```python run
def fake_llm(prompt, q):
    # Scripted behaviour: cites policy only if told to, invents an answer unless told not to.
    out = "Refunds take about 10 days."
    if "cite" in prompt:
        out = "Per policy 4.2, " + out
    if "never guess" in prompt and "unknown" in q:
        out = "I don't have that information."
    return out

CASES = [("refund time?", lambda o: "policy" in o.lower()),
         ("unknown fee for Mars shipping?", lambda o: "don't have" in o)]

def score(prompt):
    return [int(chk(fake_llm(prompt, q))) for q, chk in CASES]

v1 = "You are a support bot."
v2 = v1 + " Always cite the policy."
v3 = v2 + " If it is not in policy, never guess."
for name, p in [("v1", v1), ("v2", v2), ("v3", v3)]:
    print(name, score(p))
```

Each version turns one red case green without losing the others: red, green, then refactor (shorten the prompt and rerun).

## Where the analogy breaks

| TDD | EDD |
|---|---|
| Green is binary and stable | A score that needs a threshold and repeats |
| A fix is local | A prompt change has global effects |
| Tests are free | Evals cost money and time |
| 100% is the target | 100% on a real set usually means it is too easy or overfitted |

**Overfitting:** pasting the failing example into the prompt turns the case green and teaches nothing. Check on the held-out set.

> A metric is a proxy. A team that watches only the number will optimise the proxy.

## Exercise: red before green

```python exercise id=red
# A new eval is trustworthy only if it failed on the old prompt and passes on the new.
# Return "vacuous" if old == 1.0 (cannot detect the problem), "valid" if new == 1.0,
# otherwise "not fixed".
def classify(old, new):
    return ""  # TODO

print(classify(0.2, 1.0))
print(classify(1.0, 1.0))
print(classify(0.2, 0.6))
```
```python solution id=red
def classify(old, new):
    if old == 1.0:
        return "vacuous"
    return "valid" if new == 1.0 else "not fixed"

print(classify(0.2, 1.0))
print(classify(1.0, 1.0))
print(classify(0.2, 0.6))
```
```text expect id=red
valid
vacuous
not fixed
```

## Interview check

**Q: What is eval-driven development?**
> Treating evals as the spec for AI behaviour: find a failure class, write a failing eval, change the system, rerun everything, ship on evidence. TDD with scores in place of booleans.

**Q: Why start with error analysis?**
> Generic metrics such as "helpfulness" rarely match how your product fails. Reading traces gives categories that are specific, frequent and fixable.

**Q: Why must a new eval fail first?**
> A test that has never failed has never shown it can. Passing on the broken prompt means it measures nothing.

**Q: Your score hits 100%. Happy?**
> Suspicious. The set is too easy or contaminated. Add harder real cases and check held-out.

**Q: How does a prompt change differ from a code change in review?**
> Its blast radius cannot be read from the diff. One sentence can shift behaviour on all inputs, so the eval report is the review evidence.


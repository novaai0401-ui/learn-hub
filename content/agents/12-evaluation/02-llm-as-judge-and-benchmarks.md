---
title: LLM-as-judge, pass@k vs pass^k, and agent benchmarks
description: Using a model to grade open-ended outputs - rubrics, pairwise comparison, known biases and calibration against humans - the pass@k and pass^k reliability metrics, and what SWE-bench, tau-bench, GAIA and friends actually measure.
minutes: 16
objectives:
  - Design an LLM judge with a rubric and mitigate its biases
  - Compute pass@k and pass^k and explain the difference
  - Describe the major agent benchmarks and their caveats
---

## Explain it like I'm 10

Some answers cannot be checked with a simple rule, like "is this summary helpful?". So you ask another model to grade them using a clear checklist. Judges have habits that skew scores, so you check them against people. This lesson also explains two ways to measure reliability and the well-known agent tests.

It is like a talent show judge. A good judge uses a scorecard, explains before scoring, and is checked against human graders. A bad judge always prefers the first act, the longest act, or acts that sound like themselves.

Tiny example: an agent succeeds 3 times in 4 tries. Pass at 2 asks: in 2 tries, did at least one work? Very likely. Pass hat 2 asks: did both tries work? Much less likely, which is what a business needs.

Words to know:
- LLM as judge: using a model to grade outputs.
- Rubric: the scorecard with clear criteria.
- Pairwise comparison: the judge picks the better of two answers.
- Position bias: favouring whichever answer comes first.
- Calibration: checking the judge agrees with human graders.
- pass at k: chance at least one of k tries succeeds.
- pass hat k: chance all k tries succeed.
- Benchmark: a shared public test set.

## LLM-as-judge

When outcomes cannot be checked in code (tone, helpfulness, faithfulness of a summary), a model grades
them. Do it well:

* **Rubric with discrete criteria** ("1 if the answer cites the policy section, else 0") beats "rate 1-10".
* **Ask for reasoning before the score**, and structured output (`{"reasoning", "score"}`).
* **Reference answers** when you have them (reference-guided grading is more reliable).
* **Pairwise** comparison (A vs B) for model/prompt comparisons; run both orders.
* **Calibrate**: label 50-200 examples by hand, measure judge agreement (accuracy, Cohen's kappa), and
  iterate on the rubric before trusting it.

Known biases (Zheng et al. 2023, "Judging LLM-as-a-Judge"): **position** (prefers the first or second
answer), **verbosity** (prefers longer), **self-enhancement** (prefers its own model family), plus
leniency and sensitivity to formatting.

```python run
def judge(question, a, b):
    """Scripted biased judge: prefers whichever answer is shown first unless one is clearly longer."""
    if abs(len(a) - len(b)) > 20:
        return "A" if len(a) > len(b) else "B"
    return "A"

def fair_compare(question, x, y):
    first = judge(question, x, y)          # x shown as A
    second = judge(question, y, x)         # swapped: x shown as B
    x_wins = (first == "A") + (second == "B")
    return {2: "x", 0: "y", 1: "tie (position bias detected)"}[x_wins]

print(fair_compare("refund window?", "14 days.", "Two weeks."))
print(fair_compare("refund window?", "14 days.", "Refunds are possible within 14 days of purchase on annual plans."))
```

The second case shows verbosity bias: the longer answer wins both orders even if both are correct.
Control for it in the rubric ("do not reward length").

## pass@k vs pass^k

Agents are stochastic, so run each task `n` times and count `c` successes.

* **pass@k**: probability that **at least one** of k attempts succeeds (fine when you can verify and
  pick, as in code generation). Unbiased estimator: `1 - C(n-c, k) / C(n, k)`.
* **pass^k** (tau-bench): probability that **all** k attempts succeed: consistency, what a customer-facing
  agent needs. Estimator: `C(c, k) / C(n, k)`.

An agent with 70% per-trial success (independent trials) has pass@3 = 1 - 0.3^3 = about 97% but
pass^3 = 0.7^3 = about 34%: impressive demos, unreliable product. (The exercise's finite-sample estimators
with n = 10, c = 7 give 0.9917 and 0.2917.)

## Benchmarks worth knowing

| Benchmark | Measures | Notes |
|---|---|---|
| SWE-bench / Verified | resolve real GitHub issues; hidden tests must pass | Verified is a 500-task human-validated subset; contamination and test quality are known caveats; SWE-bench Pro and multimodal variants exist |
| tau-bench / tau2-bench | tool use under domain policies with a simulated user (retail, airline, telecom) | state-based success, pass^k |
| GAIA | general assistant questions needing browsing, files and reasoning, with short unambiguous answers | three difficulty levels |
| WebArena / OSWorld | web and desktop tasks in realistic environments | computer-use agents |
| Terminal-Bench | tasks in a terminal sandbox | coding/ops agents |
| BFCL (Berkeley Function Calling Leaderboard) | function-calling accuracy | single and multi-turn |

Public benchmarks tell you about models; **your** eval set on **your** tasks tells you about your agent.

## Exercise: pass@k and pass^k

Implement both estimators with `math.comb`, returning values rounded to 4 decimals.

```python exercise id=passk
from math import comb

def pass_at_k(n, c, k):
    return 0.0  # TODO

def pass_hat_k(n, c, k):
    return 0.0  # TODO

for n, c, k in [(10, 7, 3), (10, 10, 3), (5, 2, 2), (10, 7, 1)]:
    print(n, c, k, pass_at_k(n, c, k), pass_hat_k(n, c, k))
```

```text expect id=passk
10 7 3 0.9917 0.2917
10 10 3 1.0 1.0
5 2 2 0.7 0.1
10 7 1 0.7 0.7
```

```python solution id=passk
from math import comb

def pass_at_k(n, c, k):
    return round(1 - comb(n - c, k) / comb(n, k), 4)

def pass_hat_k(n, c, k):
    return round(comb(c, k) / comb(n, k), 4)

for n, c, k in [(10, 7, 3), (10, 10, 3), (5, 2, 2), (10, 7, 1)]:
    print(n, c, k, pass_at_k(n, c, k), pass_hat_k(n, c, k))
```

By hand: `C(10,3) = 120`, `C(3,3) = 1`, so pass@3 = 1 - 1/120 = 0.9917; `C(7,3) = 35`, pass^3 = 35/120 =
0.2917. With k = 1 both equal c/n.

## Interview check

**Q: How do you make an LLM judge trustworthy?**
> A specific rubric with discrete criteria, reasoning before the score, structured output, reference answers where possible, both orderings for pairwise comparisons, and calibration against human labels with an agreement metric before relying on it. Re-check when the judge model changes.

**Q: Name three judge biases.**
> Position bias, verbosity bias and self-enhancement bias; also leniency and format sensitivity.

**Q: pass@k vs pass^k?**
> pass@k is the chance at least one of k tries succeeds (capability with a verifier). pass^k is the chance all k succeed (consistency). Customer-facing agents need high pass^k.

**Q: What does SWE-bench Verified measure and what are its limits?**
> Whether an agent can produce a patch that resolves real GitHub issues, checked by hidden tests, on 500 human-validated tasks. Limits: Python-only repos, possible training contamination, tests that under-specify correctness, and it measures the whole scaffold, not only the model.

**Q: Why build your own eval set if benchmarks exist?**
> Benchmarks measure generic capability on someone else's tasks and tools. Your tools, policies, users and failure modes are specific; only a task set drawn from your product (and your production traces) predicts your agent's success.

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

---
title: "Research today (3): interpretability, alignment, safety and evals"
description: Probes, sparse autoencoders and circuit tracing; alignment and safety research; the evaluation crisis; with a linear-probe experiment and a benchmark-noise calculation.
minutes: 16
objectives:
  - Explain linear probes, superposition and sparse autoencoders
  - Summarise current alignment and safety work with sources
  - Compute the noise floor of a benchmark score
---

## Explain it like I'm 10

**Interpretability** is opening up the AI's brain to see what it is thinking, like a doctor using a scanner. Researchers
look for patterns inside the model that light up for ideas such as "this is French" or "this is a lie". A **probe** is a
tiny test that asks "can I read this idea from the inside of the model?"

**Alignment** means making sure the AI tries to do what people actually want, and **safety** means stopping it from causing
harm, for example refusing to help make weapons or not being tricked by sneaky instructions.

**Evals** (evaluations) are the tests we use to measure all this. The trouble is that many tests are now too easy, or the
answers have leaked into the training data, so a high score does not always mean much.

**Example:** if a test has only 100 questions, getting 82 instead of 80 might just be luck.

Now the full adult version, **as of 5 November 2026**.

## Interpretability

| Idea | What | Level |
|---|---|---|
| Linear probes | Train a linear classifier on hidden activations to test whether a property is linearly readable | Established tool (with the caveat that readable does not mean used) |
| Superposition | Networks store more features than dimensions as nearly orthogonal directions (Elhage et al., 2022) | Strong |
| Sparse autoencoders (SAEs) | Decompose activations into many sparse, often interpretable features; scaled to production models (Anthropic, May 2024; OpenAI and Google DeepMind's Gemma Scope, 2024) | Strong as a method; usefulness for safety debated |
| Circuit tracing / attribution graphs | Trace which features cause an output on a given prompt (Anthropic, March 2025, with open tools later that year) | Emerging |
| Steering | Add or subtract a feature direction to change behaviour | Strong in research; limited in production |

A probe, live: we plant a "concept" direction in fake activations and see whether a linear classifier finds it.

```python run
import numpy as np
rng = np.random.default_rng(0)
d, n = 64, 400
concept = rng.normal(0, 1, d); concept /= np.linalg.norm(concept)
labels = rng.integers(0, 2, n)
acts = rng.normal(0, 1, (n, d)) + np.outer(labels * 2 - 1, concept) * 1.5   # concept on or off

# the probe: logistic regression trained by gradient descent with a little L2, on 300 examples
Xtr, ytr, Xte, yte = acts[:300], labels[:300], acts[300:], labels[300:]
w, b = np.zeros(d), 0.0
for step in range(500):
    p = 1 / (1 + np.exp(-(Xtr @ w + b)))
    w -= 0.5 * (Xtr.T @ (p - ytr) / len(ytr) + 0.01 * w)
    b -= 0.5 * (p - ytr).mean()
acc = float((((Xte @ w + b) > 0).astype(int) == yte).mean())
print("probe test accuracy:", round(acc, 3))
print("cosine(probe direction, true concept):", round(float(w @ concept / np.linalg.norm(w)), 3))
```

The probe recovers the planted direction. In real models the hard parts are knowing the right concept to look for,
showing the model **uses** the direction (by intervening on it), and the sheer number of features.

## Alignment and safety

- **Post-training alignment:** RLHF, Constitutional AI, DPO, deliberative and spec-based training. **Established** practice.
- **Robustness:** jailbreaks and prompt injection remain unsolved in general; defences reduce rates but do not eliminate
  them. The second **International AI Safety Report** (3 February 2026, chaired by Yoshua Bengio, 100+ experts) states
  that safeguards have improved but determined attackers can often bypass them.
- **Scheming and deception evaluations:** labs and independent groups (Apollo Research, METR, UK AI Security Institute)
  have shown models can behave deceptively in constructed test scenarios (for example Anthropic and Redwood's
  "alignment faking" paper, December 2024). **Emerging**: real, but how it transfers to deployment is debated.
- **Frontier safety frameworks:** most major labs publish capability thresholds and safeguards (responsible scaling
  policies, preparedness frameworks), and California's SB 53 (in force January 2026) requires large developers to publish
  them (module 11).
- **Monitoring chain of thought** as a safety tool, with the caveat that chains may not be faithful (module 09).

## The evaluation crisis

Benchmarks saturate in one to two years (MMLU, GSM8K, HumanEval), contamination inflates scores, and leaderboards can be
gamed (a 2025 analysis, "The Leaderboard Illusion", documented private testing on Chatbot Arena). Responses: held-out and
refreshed sets (LiveBench, LiveCodeBench), harder expert sets (GPQA, Humanity's Last Exam, 2025), agentic evals
(SWE-bench Verified, METR task suites), and reporting confidence intervals. Deeper:
[the eval landscape](/learn/testing-ai/01-foundations/02-the-eval-landscape) and
[perplexity and benchmarks](/learn/llm-internals/12-multimodal-and-evaluation/02-perplexity-and-benchmarks).

## Exercise: the noise floor of a benchmark

The standard error of an accuracy `p` on `n` questions is `sqrt(p (1 - p) / n)`; a 95% interval is about +-1.96 SE.
Print the half-width in percentage points, rounded to 2, for p = 0.8 at n = 100, 500 and 2000.

```python exercise id=noise-floor
import math
p = 0.8
for n in [100, 500, 2000]:
    half = 0.0  # TODO: 1.96 * standard error, in percentage points
    print(n, round(half, 2))
```

```python solution id=noise-floor
import math
p = 0.8
for n in [100, 500, 2000]:
    half = 1.96 * math.sqrt(p * (1 - p) / n) * 100
    print(n, round(half, 2))
```

```text expect id=noise-floor
100 7.84
500 3.51
2000 1.75
```

On a 100-question benchmark, 80% means "somewhere between about 72% and 88%". A 2-point lead there is noise. (Anthropic's
"Adding error bars to evals", 2024, argues every eval report should include this.)

## Interview check

**Q: What is superposition and why does it matter?**
> Networks represent more features than they have dimensions by using nearly orthogonal directions, so single neurons are polysemantic. It is why sparse autoencoders, which find an overcomplete sparse basis, are used for interpretability.

**Q: What does a successful linear probe prove?**
> That the information is linearly decodable from those activations, not that the model uses it. You need causal interventions (ablating or steering the direction) to show use.

**Q: Is jailbreaking solved?**
> No. Classifiers, adversarial training and system-level controls lower success rates, but the 2026 International AI Safety Report notes determined attackers can often still bypass safeguards.

**Q: Why are benchmark scores unreliable?**
> Saturation, contamination of test data in training sets, small samples with wide confidence intervals, and leaderboard gaming. Use fresh or private held-out sets, report intervals, and test on your own task.

**Q: How would you discuss "AI scheming" credibly?**
> Say that controlled evaluations have shown deceptive behaviour in constructed scenarios, cite one (alignment faking, December 2024), and say that how often this happens in real deployment, and how dangerous it is, is still open.

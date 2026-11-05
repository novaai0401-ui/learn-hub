---
title: Emergent abilities and hallucination (2022 to 2026)
description: Whether abilities appear suddenly with scale or only look sudden because of the metric, and why models confidently make things up, with a metric experiment and a grading exercise.
minutes: 14
objectives:
  - Explain the emergent-abilities claim and the metric-artefact rebuttal
  - Show how exact-match metrics turn smooth gains into jumps
  - Explain why language models hallucinate and why grading rules matter
---

## Explain it like I'm 10

Imagine a spelling test where you only get a point if you spell the **whole** 10-letter word right. Each week you get a
few more letters right: steady improvement. But your score stays at zero for weeks and then suddenly jumps, because for
a long time you never got all 10 letters at once. Did you suddenly become a genius? No. The way the test was scored made
steady progress look like a sudden leap. Some "emergent abilities" of AI might be like that.

**Hallucination** is when an AI says something false in a confident voice, like a pupil who never writes "I don't know"
because a blank always scores zero but a guess sometimes scores a point.

**Example:** a quiz gives 1 point for right, 0 for wrong and 0 for "I don't know". Guessing can only help, so you always
guess. A model trained and tested this way learns to guess too.

Now the full adult version.

## Emergence: the claim and the rebuttal

- **The claim** (Wei et al., "Emergent Abilities of Large Language Models", TMLR, 2022): some tasks show near-random
  performance until a model-scale threshold, then rise sharply, so abilities may appear unpredictably with scale.
- **The rebuttal** (Schaeffer, Miranda and Koyejo, "Are Emergent Abilities of Large Language Models a Mirage?",
  NeurIPS 2023, outstanding paper award): most of the sharpness came from **discontinuous or non-linear metrics** such as
  exact match; with continuous metrics (per-token log-likelihood, edit distance) the same models improve smoothly.
- **Where it stands:** the metric effect is **strong** evidence and widely accepted. Whether any genuinely sharp
  capability transitions exist is still debated. Interview line: "smooth underneath, can look sudden on the metric you
  care about".

```python run
import numpy as np
# per-token accuracy improves smoothly with (log) model size ...
sizes = np.array([1e8, 3e8, 1e9, 3e9, 1e10, 3e10, 1e11])
per_token = 1 / (1 + np.exp(-(np.log10(sizes) - 9.5) * 1.2))      # a smooth sigmoid in log size
L = 10                                                              # ... but the task needs 10 tokens all right
exact = per_token ** L
for n, p, e in zip(sizes, per_token, exact):
    print(f"{n:8.0e} params  per-token {p:.3f}  exact-match on 10 tokens {e:.3f}")
```

Per-token accuracy climbs steadily across three orders of magnitude, but exact match on a 10-token answer sits near zero
and then shoots up between 10B and 100B parameters. Same models, same abilities, different metric. It matters in product
work too: if users judge whole answers, small per-step gains can produce sudden jumps in perceived quality.

## Hallucination

Language models are trained to produce likely continuations, not true ones, and nothing in the base objective asks them
to say "I don't know". Explanations with support:

1. **Pretraining statistics**: facts seen once or rarely (a person's birthday) cannot be learned reliably, yet the model
   still produces a fluent answer.
2. **Evaluation incentives**: Kalai, Nachum, Vempala and Zhang ("Why Language Models Hallucinate", OpenAI, preprint,
   September 2025) argue that most benchmarks grade with binary accuracy, which rewards guessing over abstaining, so
   post-training optimises models into confident guessers. **Level: emerging** (one group's argument, plausible and
   consistent with the arithmetic in the exercise below).
3. **Mitigations** (established practice): retrieval with citations (RAG), tools for facts and arithmetic, training and
   prompting for abstention, and evals that penalise confident errors.

## Exercise: exact match from per-token accuracy

If each token is right independently with probability p, an L-token answer is fully right with probability `p ** L`.
Print it for p = 0.9 at L = 1, 10 and 50, rounded to 4.

```python exercise id=exact-match
p = 0.9
for L in [1, 10, 50]:
    em = 0.0  # TODO
    print(L, round(em, 4))
```

```python solution id=exact-match
p = 0.9
for L in [1, 10, 50]:
    em = p ** L
    print(L, round(em, 4))
```

```text expect id=exact-match
1 0.9
10 0.3487
50 0.0052
```

## Exercise: should the model guess?

A model is right with probability p if it answers. Under accuracy grading a wrong answer scores 0; under penalised
grading it scores -1; abstaining scores 0 under both. Print p, the expected score of answering under each rule, and the
best choice under penalised grading (`guess` if its expected score is above 0, else `abstain`).

```python exercise id=guess
for p in [0.3, 0.7]:
    acc_score = 0.0   # TODO: expected score of answering under accuracy grading
    pen_score = 0.0   # TODO: expected score of answering when a wrong answer costs 1
    print(p, round(acc_score, 4), round(pen_score, 4), "guess" if pen_score > 0 else "abstain")
```

```python solution id=guess
for p in [0.3, 0.7]:
    acc_score = p
    pen_score = p * 1 + (1 - p) * -1
    print(p, round(acc_score, 4), round(pen_score, 4), "guess" if pen_score > 0 else "abstain")
```

```text expect id=guess
0.3 0.3 -0.4 abstain
0.7 0.7 0.4 guess
```

Under accuracy grading, answering always beats abstaining (any p > 0), so a model optimised for it never says "I don't
know". With a penalty it should answer only when more than 50% sure. Grading rules shape behaviour.

## Interview check

**Q: What are emergent abilities?**
> Abilities reported to be near-random below some model scale and to appear sharply above it (Wei et al., 2022). The worry was that capabilities might arrive unpredictably.

**Q: Are they real?**
> Largely a metric effect: Schaeffer et al. (NeurIPS 2023) showed that with continuous metrics most curves are smooth; exact match and multiple-choice accuracy create apparent jumps. Whether any true phase transitions exist is still open.

**Q: Why do LLMs hallucinate?**
> They are trained to produce plausible text, rare facts cannot be learned reliably from the data, and binary-accuracy evals reward guessing over abstaining, so post-training produces confident guessers (the argument of Kalai et al., 2025).

**Q: How do you reduce hallucinations in a product?**
> Ground answers in retrieved sources with citations, use tools for facts and maths, allow and reward abstention, validate outputs, and measure the confident-error rate, not only accuracy.

**Q: Why does this history matter for evals?**
> The metric decides what you see: exact match hides steady progress, and accuracy-only grading hides overconfidence. Report continuous metrics, confidence intervals and error types alongside headline scores.

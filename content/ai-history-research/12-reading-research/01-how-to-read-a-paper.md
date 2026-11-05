---
title: How to read an ML paper
description: The three-pass method, what to check in each section, the red flags in experimental results, and a checklist scorer you can run on any paper.
minutes: 13
objectives:
  - Read a paper in three passes with a clear goal for each
  - Check baselines, ablations, contamination and variance
  - Summarise a paper in the five sentences an interviewer wants
---

## Explain it like I'm 10

A research paper is a report saying "we tried this idea and here is what happened". You do not have to read every word.
First you **skim** (title, summary, pictures, conclusion) to see if it is interesting. Then you read it properly but skip
the hardest maths. Only for the most important papers do you go back a third time and check every detail, like a
detective.

The detective questions: did they compare against fair opponents (**baselines**)? Did they test which part of their idea
actually helped (**ablations**: removing one piece at a time)? Did they run it more than once to see if it was luck?

**Example:** "our new trick gets 85% vs 80%". Good questions: 80% for which old method, tuned how well? Is 5 points bigger
than the run-to-run wobble?

Now the full adult version.

## Three passes (after S. Keshav, "How to Read a Paper", 2007)

| Pass | Time | Read | Goal |
|---|---|---|---|
| 1 | 5 to 10 min | Title, abstract, intro, section headings, figures, conclusion | Category, context, main claim, whether to continue |
| 2 | about 1 hour | Whole paper, skip proofs | Understand the method and the evidence; note questions and references |
| 3 | several hours | Everything, re-derive key steps, read the code | Could you re-implement it? Where are the hidden assumptions? |

## What to check in the results section

1. **Baselines**: strong, recent, and tuned with the same budget? Weak baselines are the most common inflation.
2. **Ablations**: does removing each component hurt? If not, which part is doing the work?
3. **Variance**: multiple seeds, confidence intervals, significance. Gains inside the noise floor mean nothing
   ([noise floor](/learn/ai-history-research/10-research-today/03-interpretability-safety-evals)).
4. **Contamination**: could the test set be in the training data? Is there a held-out or post-cutoff evaluation?
5. **Compute matching**: is the new method compared at equal compute and equal data?
6. **Scope**: one benchmark, one model size, one language? Claims should match the evidence.
7. **Artefacts**: code, weights, data released? Reproducible?

```python run
checklist = {
    "strong_tuned_baselines": True,
    "ablations": True,
    "multiple_seeds_or_cis": False,
    "contamination_check": False,
    "compute_matched": True,
    "multiple_benchmarks_or_scales": True,
    "code_or_weights_released": True,
}
score = sum(checklist.values())
print(f"evidence score {score}/{len(checklist)}")
for item, ok in checklist.items():
    if not ok:
        print("  ask about:", item.replace("_", " "))
```

## The five-sentence summary

Interviewers often say "tell me about a recent paper you read". Use this template:

1. **Problem**: what was not working before.
2. **Idea**: the method in one sentence.
3. **Evidence**: the key result with numbers and the baseline.
4. **Limits**: what was not tested or could explain the result.
5. **So what**: what it changes for practitioners, and your evidence level.

Example (Chinchilla, 2022): (1) Models were sized by Kaplan's laws and might be undertrained. (2) Re-fit scaling laws with
learning-rate schedules matched to each run length, over 400+ models. (3) A 70B model on 1.4T tokens beat 280B Gopher at
equal compute. (4) One data distribution, training compute only, ignores inference cost. (5) Train smaller models on more
data; established and widely adopted, then extended past 20 tokens per parameter for inference efficiency.

## Exercise: grade the paper

Write `verdict(checklist)` that returns `"strong"` if every item is True, `"promising"` if at most two are False, and
`"weak"` otherwise. Print the verdict for the three papers.

```python exercise id=verdict
def verdict(checklist):
    return "?"  # TODO
papers = {
    "A": [True] * 7,
    "B": [True, True, False, False, True, True, True],
    "C": [False, True, False, False, True, False, True],
}
for name, c in papers.items():
    print(name, verdict(c))
```

```python solution id=verdict
def verdict(checklist):
    missing = sum(1 for ok in checklist if not ok)
    if missing == 0:
        return "strong"
    if missing <= 2:
        return "promising"
    return "weak"
papers = {
    "A": [True] * 7,
    "B": [True, True, False, False, True, True, True],
    "C": [False, True, False, False, True, False, True],
}
for name, c in papers.items():
    print(name, verdict(c))
```

```text expect id=verdict
A strong
B promising
C weak
```

## Interview check

**Q: How do you read a paper efficiently?**
> Three passes: a 10-minute skim of abstract, figures and conclusion to decide; a careful read skipping proofs; and, for papers that matter, a full re-derivation and code read.

**Q: What is the first thing you check in the results?**
> The baselines: are they strong, recent and tuned with the same effort and compute? Weak baselines explain many reported gains.

**Q: What is an ablation and why does it matter?**
> Removing or changing one component at a time to measure its contribution. Without ablations you cannot tell which part of a method causes the gain.

**Q: How do you spot benchmark contamination?**
> Check whether test items appear in public training data (n-gram overlap), compare performance on post-cutoff or newly written items, and watch for suspiciously high scores on old benchmarks only.

**Q: Tell me about a paper you read recently.**
> Use the five-sentence template: problem, idea, evidence with numbers, limits, and so-what with an evidence level. Choosing a paper you could re-implement is safest.

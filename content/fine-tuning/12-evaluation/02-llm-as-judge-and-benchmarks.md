---
title: LLM-as-judge and benchmarks
description: Pairwise and rubric judging with a strong model, its position, verbosity and self-preference biases simulated and corrected, agreement with humans measured with Cohen's kappa, and the benchmarks interviewers expect you to know.
minutes: 16
objectives:
  - Design pairwise and single-answer LLM-judge evaluations
  - Measure and correct position bias by swapping order
  - Compute judge-human agreement and know the standard benchmarks
---

## Explain it like I'm 10

For open-ended answers like essays or chat replies, there is no single correct answer to check against. So we ask a strong AI model to act as a judge, with clear rules. Judges have biases, so we test and correct them, and we check how often they agree with people. Benchmarks are shared standard tests.

Think of a talent show judge. They may prefer whoever performs first, or whoever sings longest, or singers from their own town. A fair show swaps the running order, uses several judges, and checks the judges against a panel of audience members.

Tiny example: a judge and a person each label 10 answers good or bad, and agree on 8. That sounds great, but if both say "good" about 70% of the time, they would agree quite often just by chance. Cohen's kappa adjusts for that, and here it comes out only moderate, about 0.52.

Words to know:
- **LLM-as-judge**: using a language model to grade or compare answers.
- **Pairwise judging**: asking which of two answers is better.
- **Rubric**: written scoring rules for the judge.
- **Position bias**: preferring an answer because of where it appears.
- **Verbosity bias**: preferring longer answers.
- **Cohen's kappa**: agreement between two raters, corrected for chance.
- **Benchmark**: a public, standard test set such as MMLU or GSM8K.

## LLM-as-judge

For open-ended outputs, a strong model grades responses with a rubric. Zheng et al. (2023, MT-Bench and Chatbot Arena)
found GPT-4 judges agree with humans about as often as humans agree with each other (over 80 % on their data), which
made judging the default for chat evaluation. Two formats:

* **Pairwise**: "Which response is better, A or B (or tie)?" More sensitive; used for win rates (AlpacaEval, Arena-Hard).
* **Single-answer grading**: "Score 1 to 10 against this rubric." Easier to track over time; noisier.

Known biases:

| Bias | Effect | Mitigation |
|---|---|---|
| **Position** | prefers the first (or second) slot | judge both orders; count a win only if consistent, or average |
| **Verbosity** | prefers longer answers | length-controlled win rates (AlpacaEval LC), rubric penalising padding |
| **Self-preference** | prefers outputs of its own model family | judge from a different family, panel of judges |
| **Style over substance** | confident, well-formatted wrong answers win | reference answers, verify facts, ask for rationale before verdict |
| **Leniency / scale drift** | scores cluster at 7 to 8 | anchored rubrics with examples per score, pairwise instead |

## Simulating position bias

A judge with a true preference signal plus a bonus for whichever answer is shown first.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 2000
quality_a = rng.normal(size=n); quality_b = rng.normal(size=n) + 0.2      # model B is genuinely a bit better

def judge(first, second, position_bonus=0.6, noise=1.0):
    """Returns True if the judge prefers the FIRST answer shown."""
    return first + position_bonus + rng.normal(0, noise, len(first)) > second

ab = judge(quality_a, quality_b)            # A shown first
ba = judge(quality_b, quality_a)            # B shown first
print("true B win rate         ", round(float(np.mean(quality_b > quality_a)), 3))
print("B win rate, A first only ", round(float(np.mean(~ab)), 3))
print("B win rate, B first only ", round(float(np.mean(ba)), 3))
consistent = (~ab) == ba                    # same verdict in both orders
print("consistent verdicts      ", round(float(np.mean(consistent)), 3))
print("B win rate, swap-averaged", round(float((np.mean(~ab) + np.mean(ba)) / 2), 3))
```

Showing A first makes B look worse, showing B first makes B look better; averaging both orders removes the first-slot
bonus. Inconsistent verdicts are best counted as ties.

## Agreement with humans: Cohen's kappa

Raw agreement is inflated when one label dominates. **Cohen's kappa** corrects for chance:
`κ = (p_o − p_e) / (1 − p_e)`, where `p_o` is observed agreement and `p_e` the agreement expected if both raters labelled
independently with their own label frequencies. Rule of thumb: above 0.6 substantial, above 0.8 almost perfect.

## Benchmarks you should know

| Benchmark | Measures |
|---|---|
| MMLU / MMLU-Pro | broad knowledge, multiple choice |
| GSM8K, MATH, AIME | maths word problems and competition maths |
| HumanEval, MBPP, LiveCodeBench, SWE-bench | code generation, real-repo issue fixing |
| IFEval | verifiable instruction following ("answer in under 50 words", "use 3 bullet points") |
| MT-Bench, AlpacaEval 2 (length-controlled), Arena-Hard | chat quality via LLM judges |
| Chatbot Arena (LMArena) | crowd-sourced pairwise human votes, Elo/Bradley–Terry ratings |
| GPQA | graduate-level science questions |
| TruthfulQA, HarmBench, XSTest | truthfulness, harmful compliance, over-refusal |

For a product fine-tune, public benchmarks are a **regression check** (did general capability survive?), not the target.
The target is a private eval built from real traffic. Use harnesses such as EleutherAI's `lm-evaluation-harness`,
`lighteval`, or `inspect` rather than hand-rolled scripts, so prompts and scoring are standard.

```bash
lm_eval --model hf --model_args pretrained=./merged-model,dtype=bfloat16 \
        --tasks mmlu,gsm8k,ifeval --batch_size auto --output_path results/
```

## Exercise: Cohen's kappa

Compute `p_o`, `p_e` and `κ` (4 decimals) for the judge and human labels.

```python exercise id=kappa
human = ["good", "good", "bad", "good", "bad", "good", "good", "bad", "good", "good"]
judge = ["good", "good", "good", "good", "bad", "good", "bad", "bad", "good", "good"]
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=kappa
0.8 0.58 0.5238
```

```python solution id=kappa
human = ["good", "good", "bad", "good", "bad", "good", "good", "bad", "good", "good"]
judge = ["good", "good", "good", "good", "bad", "good", "bad", "bad", "good", "good"]
n = len(human)
p_o = sum(h == j for h, j in zip(human, judge)) / n
labels = set(human) | set(judge)
p_e = sum((human.count(l) / n) * (judge.count(l) / n) for l in labels)
kappa = (p_o - p_e) / (1 - p_e)
print(round(p_o, 4), round(p_e, 4), round(kappa, 4))
```

By hand: 8 of 10 agree, so `p_o = 0.8`; human says good 7/10, judge 7/10, so `p_e = 0.7·0.7 + 0.3·0.3 = 0.58`;
`κ = 0.22 / 0.42 ≈ 0.5238`, only moderate despite 80 % agreement.

## Exercise: swap-consistent verdicts

Each item has the judge's verdict with A first (`"A"`, `"B"`) and with B first (in the swapped run, `"A"` means the
answer in slot A, which is now model B). Map both to model names, count a model win only when both orders agree, else a
tie. Print `{"model_a": .., "model_b": .., "tie": ..}`.

```python exercise id=swap
runs = [("A", "B"), ("A", "A"), ("B", "A"), ("B", "B"), ("A", "B"), ("B", "A")]
# each tuple: (verdict when model_a is in slot A, verdict when model_b is in slot A)
counts = {"model_a": 0, "model_b": 0, "tie": 0}
# TODO
print(counts)
```

```text expect id=swap
{'model_a': 2, 'model_b': 2, 'tie': 2}
```

```python solution id=swap
runs = [("A", "B"), ("A", "A"), ("B", "A"), ("B", "B"), ("A", "B"), ("B", "A")]
counts = {"model_a": 0, "model_b": 0, "tie": 0}
for first, swapped in runs:
    v1 = "model_a" if first == "A" else "model_b"
    v2 = "model_b" if swapped == "A" else "model_a"
    counts[v1 if v1 == v2 else "tie"] += 1
print(counts)
```

## Interview check

**Q: How do you make an LLM judge trustworthy?**
> Write a specific rubric, use pairwise comparison with both orders, a judge from a different model family (or a panel), ask for reasoning before the verdict, use reference answers where possible, and calibrate on a few hundred human-labelled items, reporting agreement (kappa) before trusting the judge at scale.

**Q: What is position bias and how do you remove it?**
> Judges systematically prefer a slot (often the first). Evaluate each pair in both orders and either average or count only consistent verdicts as wins, treating disagreements as ties.

**Q: Why length-controlled win rates?**
> Judges prefer longer answers, so a model can raise its win rate by being verbose. AlpacaEval 2's length-controlled win rate regresses out the length difference to estimate the win rate at equal length.

**Q: Which public benchmarks would you run after fine-tuning a general assistant?**
> A regression slice: MMLU-Pro (knowledge), GSM8K/MATH (reasoning), IFEval (instruction following), a code set (HumanEval/LiveCodeBench) if relevant, safety (HarmBench-style harmful compliance plus XSTest over-refusal), and a chat judge set (MT-Bench or Arena-Hard). Compare against the base model with the same harness and prompts.

**Q: 90 % raw agreement between judge and humans: good?**
> It depends on the label balance. If 90 % of items are "good", always saying "good" gets 90 %. Cohen's kappa corrects for chance agreement; report it, plus per-class precision and recall of the judge.

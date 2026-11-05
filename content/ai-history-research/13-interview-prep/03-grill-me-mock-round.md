---
title: Grill-me mock round and scenarios
description: A strict interviewer's chained follow-ups on history and current research, two scenario questions, and a claim-assessment exercise.
minutes: 25
objectives:
  - Survive a chain of follow-ups without overclaiming
  - Answer a "should we adopt X" scenario with evidence levels
  - Discuss current research credibly
---

## Explain it like I'm 10

In a "grill me" interview, the interviewer keeps asking "why?" and "are you sure?" after each answer, like a curious
child who never stops asking. The goal is not to know everything. It is to say clearly what you know, how sure you are,
and how you would find out the rest. Saying "I am not sure, here is how I would check" is a good answer.

Now the full adult version.

## Round 1: from perceptron to Transformer

**Interviewer:** Why couldn't the perceptron learn XOR?
> XOR is not linearly separable; I can prove it in four lines from the inequalities on the four points.

**Follow-up:** So why not add a hidden layer in 1969?
> Multi-layer nets could represent XOR, but the step activation has no gradient and nobody had a practical way to train
> hidden weights until backprop was popularised in 1986.

**Follow-up:** Backprop existed in 1970. Why did it take until 2012?
> Small datasets, slow CPUs, vanishing gradients with sigmoids, and SVMs doing better on small data. ImageNet, GPUs and
> ReLU arrived together around 2012.

**Follow-up:** And why did the Transformer beat LSTMs, given LSTMs fixed vanishing gradients?
> Parallelism. LSTMs are sequential across time; attention computes all positions at once, so training throughput at
> scale was far higher, and path length between tokens is one.

**Follow-up:** Is quadratic attention a dealbreaker?
> Not for most uses: FlashAttention fixed the memory traffic, and GQA, MLA and cache quantisation shrink the KV cache.
> For very long context, hybrid attention and state-space models are active research; I would call their wins at
> frontier scale emerging.

## Round 2: current research, credibly

**Interviewer:** Are reasoning models really reasoning?
> They reliably score higher on held-out maths and code when given more thinking tokens, which is strong evidence of useful
> computation. Whether the chain reflects the actual internal process is not established; faithfulness studies say often
> not. I avoid "really reasoning" and talk about measured behaviour.

**Follow-up:** Does RL teach new skills or just sharpen existing ones?
> Open. A 2025 study found base models match RL models at large pass@k, suggesting sharpening; others report gains beyond
> that with longer RL. I would say "debated" and name what would settle it: pass@k curves at large k on held-out tasks.

**Follow-up:** Scaling is over, isn't it?
> Pretraining-only gains per dollar are reported to be slowing and quality text is finite, which is a claim with some
> support. But compute has moved to RL post-training and test-time compute, and measured agent capability (METR time
> horizons) kept rising through 2025 and 2026. So "over" is not supported; "changing shape" is.

**Follow-up:** Give me a number.
> METR reported 50% time horizons doubling roughly every 7 months from 2019 to early 2025. Its Time Horizon 1.1 update
> (29 January 2026, 228 tasks) kept that long-run rate but found about 131 days per doubling since 2023 and about 89 since
> 2024, with wide, overlapping intervals and few human baselines for 8+ hour tasks. I would cite the method before the number.

## Scenario 1: "Should we switch to the new open-weight model?"

A vendor-neutral answer structure:

1. **Claim check**: where do the reported numbers come from (model card, independent eval)? Label them.
2. **Constraints**: licence, data residency, hardware we have, ops capacity.
3. **Our eval**: run our golden set and regression suite; measure quality, p95 latency and cost per successful task with
   a paired comparison.
4. **Risk**: safety tuning differences, prompt-injection behaviour, support and update cadence.
5. **Rollout**: shadow traffic, then canary, with a rollback.

## Scenario 2: "Our CEO read that AI will replace half our engineers next year. Plan for it."

1. Separate the claim from evidence: measured productivity studies are mixed and task-dependent (some controlled studies
   found large speed-ups on bounded tasks, at least one 2025 randomised study (METR, July 2025) found experienced
   developers were slower with AI tools on their own repositories).
2. Run a local experiment: pick task categories, measure cycle time and defect rates with and without agents.
3. Invest where the evidence is strong: test generation, boilerplate, code search, review assistance, with guardrails.
4. Revisit quarterly with data, not headlines.

## Exercise: assess a claim

Write `assess(claim)` for a dict with keys `source` (`"vendor"`, `"preprint"`, `"peer_reviewed"`), `replications` (int),
`held_out` (bool). Return `"claim"` for vendor with no replications; `"established"` with 5+ replications and held-out;
`"strong"` with 1+ replications and held-out; otherwise `"emerging"`.

```python exercise id=assess
def assess(c):
    return "?"  # TODO
claims = [
    {"source": "vendor", "replications": 0, "held_out": False},
    {"source": "preprint", "replications": 6, "held_out": True},
    {"source": "peer_reviewed", "replications": 1, "held_out": True},
    {"source": "preprint", "replications": 2, "held_out": False},
]
for c in claims:
    print(assess(c))
```

```python solution id=assess
def assess(c):
    if c["source"] == "vendor" and c["replications"] == 0:
        return "claim"
    if c["replications"] >= 5 and c["held_out"]:
        return "established"
    if c["replications"] >= 1 and c["held_out"]:
        return "strong"
    return "emerging"
claims = [
    {"source": "vendor", "replications": 0, "held_out": False},
    {"source": "preprint", "replications": 6, "held_out": True},
    {"source": "peer_reviewed", "replications": 1, "held_out": True},
    {"source": "preprint", "replications": 2, "held_out": False},
]
for c in claims:
    print(assess(c))
```

```text expect id=assess
claim
established
strong
emerging
```

## Practise the chain

```python run
chain = ["Why can't a perceptron learn XOR?", "Why not train a hidden layer then?",
         "Why did deep learning wait until 2012?", "Why did Transformers beat LSTMs?",
         "Is quadratic attention a dealbreaker?", "Are reasoning models really reasoning?",
         "Is scaling over?"]
for depth, q in enumerate(chain, 1):
    print(f"{'  ' * (depth - 1)}{depth}. {q}")
print("Answer each in under 45 seconds, and say your evidence level for 5 to 7.")
```

## Interview check

**Q: How do you answer when you don't know?**
> Say so, give the closest thing I do know with its evidence level, and say how I would find out (paper, eval, experiment).

**Q: How do you avoid sounding like hype?**
> Numbers with dates and sources, evidence levels, both sides of debated questions, and a concrete test I would run.

**Q: Name one thing you changed your mind about recently.**
> Pick a real one, for example that RL post-training could matter as much as pretraining scale, and say what evidence moved you (o1 and R1 results and their replications).

**Q: What is overhyped and what is underhyped right now?**
> Give one of each with evidence: for example overhyped, fully autonomous agents replacing whole jobs soon; underhyped, cheap small models and evaluation engineering. Label both as opinion.

**Q: Why does history matter for this role?**
> It tells me which limits were real and which were overcome by scale, which predictions failed, and how to judge new claims; that shapes better technical bets.

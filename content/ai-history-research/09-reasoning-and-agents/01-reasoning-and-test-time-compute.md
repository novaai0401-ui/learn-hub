---
title: Chain of thought, reasoning models and test-time compute (2022 to 2026)
description: From "let's think step by step" to o1 and DeepSeek-R1, with a self-consistency experiment showing accuracy rising as you spend more compute per question.
minutes: 15
objectives:
  - Explain chain of thought, self-consistency and reasoning models
  - Simulate test-time scaling with majority voting
  - Separate what is established about reasoning models from what is claimed
---

## Explain it like I'm 10

If someone asks "what is 17 times 24?" and you must answer instantly, you might get it wrong. If you are allowed to
write your working on scrap paper, you get it right far more often. Language models are the same. Letting them write
out steps before the answer is called **chain of thought**. A **reasoning model** is a model trained to do lots of this
scrap-paper thinking on its own, sometimes for minutes, before answering.

Another trick: solve the problem five times in different ways and go with the answer you got most often. That is
**self-consistency** (majority voting). Both spend more computer effort when answering a question, called **test-time
compute**, instead of only making the model bigger.

**Example:** if each attempt is right 60% of the time and attempts are independent, the majority of 15 attempts is right
about 79% of the time.

Now the full adult version.

## Timeline

| Date | Work | Level |
|---|---|---|
| Jan 2022 | Chain-of-thought prompting (Wei et al., Google): few-shot exemplars with worked steps lift maths accuracy in large models | Established |
| Mar 2022 | Self-consistency (Wang et al.): sample many chains, majority-vote the answer | Established |
| May 2022 | "Let's think step by step" zero-shot CoT (Kojima et al.) | Established |
| 2021 to 2023 | Verifiers and process reward models (Cobbe et al. 2021 GSM8K; Lightman et al. 2023 "Let's verify step by step") | Strong |
| Sep 2024 | OpenAI o1: RL-trained to produce long hidden reasoning; accuracy rises with both train-time RL and test-time thinking | Strong (many replications of the trend since) |
| Jan 2025 | DeepSeek-R1: open weights and a paper; RL with rule-based rewards on maths and code produced long reasoning; R1-Zero showed it without SFT first | Strong (published in Nature, Sep 2025; widely reproduced at small scale) |
| 2025 to 2026 | Most frontier labs ship "thinking" modes with a budget control; open reasoning models from Qwen, DeepSeek and others | Established practice |

## Test-time scaling, simulated

Each sample is right with probability `p` and wrong answers spread over several distractors. Majority voting over k
samples turns more compute into more accuracy, as long as `p` beats every individual wrong answer.

```python run
import numpy as np
rng = np.random.default_rng(0)

def majority(k, p_correct, trials=2000):
    # answer 0 is correct; wrong samples pick one of 5 distractors (1..5)
    right = rng.random((trials, k)) < p_correct
    answers = np.where(right, 0, rng.integers(1, 6, (trials, k)))
    counts = np.stack([(answers == a).sum(1) for a in range(6)], axis=1)
    counts = counts + rng.random(counts.shape) * 0.5   # break ties at random
    return float((counts.argmax(1) == 0).mean())

for k in [1, 3, 9, 27]:
    print(f"k={k:2}  easy(p=0.5): {majority(k, 0.5):.3f}   hard(p=0.25): {majority(k, 0.25):.3f}")
```

Accuracy climbs with k, with diminishing returns. Even at p = 0.25 voting helps, because wrong answers split their votes.
If the model were consistently wrong (one dominant wrong answer), voting would make it **more** confidently wrong. Voting
amplifies whatever is already the most likely answer.

Reasoning models do something richer than voting: one long chain with backtracking and self-checking, learned by RL
(next lesson). But the economics are the same: **you can buy accuracy with inference compute**. That changed product
design (latency and cost per query now vary with difficulty) and is why inference efficiency became a research priority.
Prompting side: [ReAct and chain of thought](/learn/agents/04-prompting/02-react-and-chain-of-thought) and
[extended thinking](/learn/agents/04-prompting/03-extended-thinking-and-reasoning-models).

## What is established and what is not

- **Established:** more thinking tokens improve accuracy on maths, code and logic benchmarks, with diminishing returns;
  RL on verifiable tasks produces longer chains.
- **Debated:** whether the written chain is a **faithful** account of how the model reached its answer. Studies from
  several labs (2023 to 2025) found models often omit factors that influenced them. Treat the chain as a useful artefact,
  not a guaranteed explanation.
- **Debated:** how far gains on verifiable domains transfer to open-ended tasks, and whether RL creates new abilities or
  mostly sharpens ones already present in the base model (Yue et al., 2025, argued the latter using pass@k at large k).

## Exercise: exact majority accuracy

For a binary question (one wrong answer only) with per-sample accuracy `p`, the majority of odd `k` is right with
probability `sum_{j > k/2} C(k, j) p^j (1-p)^(k-j)`. Print it for p = 0.6 and 0.4 at k = 1, 5, 25, rounded to 4.

```python exercise id=vote-exact
from math import comb
def maj(p, k):
    return 0.0  # TODO
for p in [0.6, 0.4]:
    print(p, [round(maj(p, k), 4) for k in (1, 5, 25)])
```

```python solution id=vote-exact
from math import comb
def maj(p, k):
    return sum(comb(k, j) * p ** j * (1 - p) ** (k - j) for j in range(k // 2 + 1, k + 1))
for p in [0.6, 0.4]:
    print(p, [round(maj(p, k), 4) for k in (1, 5, 25)])
```

```text expect id=vote-exact
0.6 [0.6, 0.6826, 0.8462]
0.4 [0.4, 0.3174, 0.1538]
```

At p = 0.4 with only one alternative, voting drives accuracy **down**. Test-time compute only helps when the model is more
often right than wrong in the right sense.

## Interview check

**Q: What is test-time compute scaling?**
> Improving answers by spending more inference compute per query: longer reasoning chains, multiple samples with voting, or search with a verifier. Accuracy rises with compute, with diminishing returns, on tasks where answers can be checked.

**Q: How is a reasoning model different from CoT prompting?**
> CoT prompting asks a normal model to show steps. A reasoning model is trained, mostly with RL on verifiable rewards, to produce long chains with backtracking and self-checking, and usually exposes a thinking-budget control.

**Q: When does majority voting hurt?**
> When the single most likely answer is wrong. Voting amplifies the mode, so a systematically wrong model becomes confidently wrong.

**Q: Is the chain of thought faithful?**
> Not reliably. Several studies found models leave out factors that influenced their answer. It is useful for debugging and monitoring but not proof of the internal computation.

**Q: What did DeepSeek-R1 show?**
> That large-scale RL with simple rule-based rewards (correct answer, right format) on maths and code can produce long reasoning behaviour, even without SFT first (R1-Zero), and it released the weights and recipe openly.

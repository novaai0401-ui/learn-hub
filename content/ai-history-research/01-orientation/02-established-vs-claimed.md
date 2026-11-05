---
title: Established results vs claims
description: The evidence ladder this track uses to label every statement, and why it matters more as you approach the present.
minutes: 10
objectives:
  - Rank evidence from replicated result down to marketing claim
  - Label a statement with its evidence level
  - Explain why recent results are less certain than old ones
---

## Explain it like I'm 10

If your friend says "I can jump over a car", you believe it more if you saw them do it, even more if
ten other people saw it too, and much less if they only told you. Science works the same way. A result is
**established** when many different people have checked it and it keeps working. A **claim** is something someone says but
nobody else has checked yet.

**Example:** "Bikes stay up when they move" is established. "My new bike is the fastest in the world" (says the bike shop) is a claim.

Words to know: **replication** means someone else repeats the experiment and gets the same answer. A **benchmark** is a
standard test that everyone uses to compare programs, like a spelling test for computers.

Now the full adult version.

## The evidence ladder

Not every statement about AI is equally solid. This track tags claims with one of four levels.

| Level | Meaning | Example |
|---|---|---|
| **Established** | Replicated by many groups, used in practice for years | Backprop trains multi-layer nets; attention improved translation |
| **Strong** | Peer-reviewed, replicated at least once, widely used | Chinchilla compute-optimal ratio of about 20 tokens per parameter |
| **Emerging** | Published and plausible, few independent replications | A new RL recipe giving reasoning gains on maths benchmarks |
| **Claim** | Vendor blog, leaderboard or press release, not independently checked | "Our model beats X on benchmark Y" |

The rule of thumb: the closer to today, the lower the default level. Results from 1986 have had forty years to be
checked. Results from last month have not.

> When you talk about current research in an interview, say the level out loud: "this is well replicated" or "this is
> one lab's result so far". Interviewers read that as maturity, not weakness.

```python run
ladder = {"established": 3, "strong": 2, "emerging": 1, "claim": 0}
statements = [
    ("Model Z is best at coding (vendor blog)", "claim"),
    ("Backprop trains deep nets", "established"),
    ("RL on verifiable rewards improves maths", "emerging"),
    ("Compute-optimal is ~20 tokens/param", "strong"),
]
for s, lvl in sorted(statements, key=lambda x: -ladder[x[1]]):
    print(f"[{lvl:11}] {s}")
```

## What moves a claim up the ladder

1. **Independent replication** with released code or weights.
2. **Held-out evaluation** the authors did not tune on. Test-set contamination is the common failure.
3. **Ablations** that show which part of the method causes the gain.
4. **Adoption**: other groups build on it and it keeps working.

## Exercise: grade the evidence

Write `level(replications, peer_reviewed, vendor_only)` returning one of the four labels:
`claim` if `vendor_only`, else `established` if `replications >= 5`, else `strong` if `peer_reviewed` and
`replications >= 1`, else `emerging`.

```python exercise id=evidence
def level(replications, peer_reviewed, vendor_only):
    # TODO
    return "?"

cases = [(0, False, True), (7, True, False), (1, True, False), (0, True, False), (2, False, False)]
for c in cases:
    print(c, level(*c))
```

```python solution id=evidence
def level(replications, peer_reviewed, vendor_only):
    if vendor_only:
        return "claim"
    if replications >= 5:
        return "established"
    if peer_reviewed and replications >= 1:
        return "strong"
    return "emerging"

cases = [(0, False, True), (7, True, False), (1, True, False), (0, True, False), (2, False, False)]
for c in cases:
    print(c, level(*c))
```

```text expect id=evidence
(0, False, True) claim
(7, True, False) established
(1, True, False) strong
(0, True, False) emerging
(2, False, False) emerging
```

## Dates and the "as of" rule

Everything in modules 10 to 12 is written **as of 5 November 2026** and cites sources with dates. Models, prices and laws
change monthly. In an interview, anchor statements with a date ("as of the releases I read in October") rather than
stating them as permanent facts. For live updates, use the in-app [Research feed](/research), which pulls arXiv,
Hugging Face Daily Papers and key GitHub releases.

## Interview check

**Q: How do you tell an established result from a claim?**
> Replication with released artefacts, held-out evaluation, ablations and adoption by other groups. A vendor benchmark number with none of those is a claim.

**Q: Why are recent results less certain by default?**
> Less time for replication, heavy reliance on benchmarks that may be contaminated, and strong commercial incentives to overstate.

**Q: Give an example of a once-strong claim that did not hold.**
> 1960s forecasts that machine translation would soon be solved, ended by the 1966 ALPAC report. A recent one: "emergent abilities" that appear suddenly with scale. Schaeffer et al. (2023) argued much of the sharpness came from discontinuous metrics like exact match.

**Q: How do you talk about a result you have only seen on social media?**
> Say exactly that, label it a claim, and say what evidence would change your mind, such as released weights and an independent eval.

**Q: Is peer review enough?**
> No. It filters some errors, but many ML papers are never replicated, and benchmark gains can come from tuning on the test set. Replication and adoption matter more.

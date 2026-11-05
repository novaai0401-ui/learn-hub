---
title: Self-healing locators and risks
description: "How healing works, a similarity-based healer, and how it hides real bugs."
minutes: 12
objectives:
  - Implement attribute-similarity healing
  - Explain how healing hides defects
  - Set policy for heals
---

## Explain it like I'm 10

A locator is how a test finds something on a page, like a button. When the page changes, the locator breaks. Self-healing tools guess the new locator by finding the most similar element. That saves time but can hide a real bug.

It is like a delivery driver who cannot find house 12, so they leave the parcel at the house that looks most similar. Usually it is just a repainted door. But sometimes house 12 really is gone, and pretending otherwise hides a real problem.

Tiny example: the "Buy now" button's id changed from "buy" to "purchase". The healer finds it with 75 percent similarity, a harmless fix. Another time a bug removed the button; the healer picks "Cancel order" with 50 percent similarity, and the test carries on while the shop is broken. So low-confidence heals should fail for a person to check.

Words to know:
- Locator: the rule a test uses to find an element.
- Self-healing: automatically repairing a broken locator.
- Similarity score: how alike two elements are.
- Threshold: the minimum score accepted.
- Triage: sorting cases into accept, review or fail.
- Masked bug: a real failure hidden by an automatic fix.

> **Status:** attribute-based healing is an established product category with contested value. Agentic healing is emerging.

When a locator breaks, a healer tries to find the most similar element from stored attributes and continues. Tools such as Healenium (open source), and many commercial platforms, work this way; Playwright's healer works at the test-code level.

```python run
def sim(a, b):
    keys = set(a) | set(b)
    return sum(a.get(k) == b.get(k) for k in keys) / len(keys)

def heal(stored, dom, threshold=0.5):
    best = max(dom, key=lambda e: sim(stored, e))
    s = sim(stored, best)
    return (best["id"], round(s, 2)) if s >= threshold else (None, round(s, 2))

stored = {"id": "buy", "role": "button", "text": "Buy now", "cls": "cta"}
renamed = [{"id": "purchase", "role": "button", "text": "Buy now", "cls": "cta"},
           {"id": "help", "role": "link", "text": "Help", "cls": "nav"}]
print("harmless rename:", heal(stored, renamed))

# The real Buy button was removed by a bug. Healing finds the next-best CTA:
broken = [{"id": "cancel", "role": "button", "text": "Cancel order", "cls": "cta"},
          {"id": "help", "role": "link", "text": "Help", "cls": "nav"}]
print("bug hidden:", heal(stored, broken))
```

The second result is the danger. The test clicks **Cancel order** and may continue, turning a critical regression into a pass. A test failure is information, and healing throws information away.

## Policy

* First fix the cause: role and label locators (`getByRole`), test ids. Most healing need comes from brittle selectors.
* Log each heal; a heal is a **warning that fails the build softly**, not a success.
* Propose a patch by PR, and a person approves. Do not auto-commit.
* Keep assertions out of healing's reach: heal locators, never expected values.
* Never heal on high-risk flows such as payments.
* Track the heal rate, since a rising rate shows UI churn or brittle tests.

## Exercise: heal triage

```python exercise id=triage
# heals: (test, score, critical). Decide: "fail" if critical or score < 0.6,
# "review" if score < 0.9, else "auto-pr".
def triage(heals):
    return {}  # TODO

print(triage([("a", 0.95, False), ("b", 0.7, False), ("c", 0.4, False), ("d", 0.99, True)]))
```
```python solution id=triage
def triage(heals):
    out = {}
    for t, s, crit in heals:
        out[t] = "fail" if crit or s < 0.6 else "review" if s < 0.9 else "auto-pr"
    return out

print(triage([("a", 0.95, False), ("b", 0.7, False), ("c", 0.4, False), ("d", 0.99, True)]))
```
```text expect id=triage
{'a': 'auto-pr', 'b': 'review', 'c': 'fail', 'd': 'fail'}
```

## Interview check

**Q: How does a self-healing locator work?**
> It stores element attributes, and on failure scores DOM candidates by similarity, then uses the best above a threshold.

**Q: What is the biggest risk?**
> False green: the test binds to the wrong element, hiding a real regression.

**Q: Would you enable it?**
> With limits: log and review heals as PRs, never heal assertions, exclude critical flows, and fix brittle locators first.

**Q: Why are role-based locators better?**
> They reflect what users perceive and survive markup change, which removes most need for healing.

**Q: What metric would you track?**
> Heal rate, the share of heals later rejected, and bugs escaped through heals.


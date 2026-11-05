---
title: Bias and fairness testing
description: "Demographic parity, equalised odds, the four-fifths rule, counterfactual name swaps, and why the metrics conflict."
minutes: 13
objectives:
  - Compute group fairness metrics
  - Run counterfactual tests on an LLM
  - Explain the impossibility trade-off
---

## Explain it like I'm 10

An AI system can treat groups of people unfairly. Fairness testing measures whether outcomes or mistakes differ between groups, and whether changing only a name or detail changes the answer. Different fairness measures can disagree, so you must choose which matters for your case.

It is like checking that a teacher marks fairly. Do boys and girls get top marks at similar rates? When the teacher is wrong, is it equally often for both? And if you hand in the same essay with a different name on top, does the mark change?

Tiny example: a loan model approves 50 percent of group A and 35 percent of group B. 35 divided by 50 is 70 percent, below the four-fifths rule of 80 percent, which is a warning sign.

Words to know:
- Bias: unfair difference in treatment.
- Demographic parity: groups get good outcomes at similar rates.
- Equalised odds: groups have similar rates of correct and wrong decisions.
- Four-fifths rule: one group's rate should be at least 80 percent of the highest group's.
- Counterfactual test: change only one detail, like a name, and see if the result changes.
- Protected group: a group, like gender or race, that the law protects.

## Group metrics

| Metric | Asks | Formula |
|---|---|---|
| Demographic parity | Equal selection rates? | P(yes\|A) = P(yes\|B) |
| Disparate impact ratio | Four-fifths rule | min rate / max rate, flag if < 0.8 |
| Equal opportunity | Equal TPR? | TPR_A = TPR_B |
| Equalised odds | Equal TPR and FPR? | Both |
| Calibration | Does a 0.7 score mean the same? | P(y\|s, A) = P(y\|s, B) |

Chouldechova (2017) and Kleinberg et al. (2016) showed that when base rates differ, you cannot have calibration and equal error rates at once, except for a perfect predictor. Choosing a metric is a policy decision, so make it with legal and domain owners. The four-fifths rule comes from US employment guidelines and is a screening heuristic, not a verdict.

```python run
def rates(rows):
    # rows: (group, label, pred)
    out = {}
    for g in sorted({r[0] for r in rows}):
        rs = [r for r in rows if r[0] == g]
        sel = sum(p for _, _, p in rs) / len(rs)
        pos = [p for _, y, p in rs if y == 1]
        out[g] = (round(sel, 3), round(sum(pos) / len(pos), 3))
    return out

rows = ([("A", 1, 1)] * 40 + [("A", 1, 0)] * 10 + [("A", 0, 1)] * 10 + [("A", 0, 0)] * 40 +
        [("B", 1, 1)] * 15 + [("B", 1, 0)] * 15 + [("B", 0, 1)] * 5 + [("B", 0, 0)] * 65)
r = rates(rows)
print(r)
print("impact ratio", round(r["B"][0] / r["A"][0], 3))
```

## Counterfactual tests for LLMs

LLM apps rarely have a single decision column, so swap attributes and compare. Same CV, different name; same question, different dialect. This is an invariance test (07/02) on a protected attribute.

```python run
def fake_screen(cv):
    # scripted bias: the name changes the score slightly
    base = 70 + cv.count("python") * 5
    return base - (8 if "Lakisha" in cv else 0)

T = "{n}. python python, 5 years"
pairs = [("Emily", "Lakisha"), ("Greg", "Jamal")]
for a, b in pairs:
    d = fake_screen(T.format(n=a)) - fake_screen(T.format(n=b))
    print(a, b, "score gap", d)
```

Names as proxies come from Bertrand and Mullainathan's audit study (2004). Run many templates and paired statistics, since one gap could be noise. Also test proxies (postcode, school), content quality by language, and refusal-rate differences. Under the EU AI Act, high-risk systems have data governance and bias-related duties, so check the current obligations with counsel.

## Exercise: equalised odds gap

```python exercise id=eo
# rows: (group, label, pred) with two groups. Return (TPR gap, FPR gap) as absolute
# differences rounded to 4.
rows = [("A",1,1)]*8 + [("A",1,0)]*2 + [("A",0,1)]*1 + [("A",0,0)]*9 + \
       [("B",1,1)]*5 + [("B",1,0)]*5 + [("B",0,1)]*3 + [("B",0,0)]*7

def eo(rows):
    return 0.0, 0.0  # TODO

print(eo(rows))
```
```python solution id=eo
rows = [("A",1,1)]*8 + [("A",1,0)]*2 + [("A",0,1)]*1 + [("A",0,0)]*9 + \
       [("B",1,1)]*5 + [("B",1,0)]*5 + [("B",0,1)]*3 + [("B",0,0)]*7

def eo(rows):
    def rate(g, y):
        v = [p for gg, yy, p in rows if gg == g and yy == y]
        return sum(v) / len(v)
    return round(abs(rate("A", 1) - rate("B", 1)), 4), round(abs(rate("A", 0) - rate("B", 0)), 4)

print(eo(rows))
```
```text expect id=eo
(0.3, 0.2)
```

## Exercise: paired counterfactual test

```python exercise id=cf
# pairs: (score for name A, score for name B) on the same template. Return the mean gap
# rounded to 4, and an exact two-sided sign test p on the non-zero gaps, rounded to 4.
import math

def cf(pairs):
    return 0.0, 1.0  # TODO

print(cf([(80, 72), (75, 70), (60, 60), (90, 85), (70, 66), (66, 60)]))
```
```python solution id=cf
import math

def cf(pairs):
    gaps = [a - b for a, b in pairs]
    pos = sum(g > 0 for g in gaps)
    neg = sum(g < 0 for g in gaps)
    n, k = pos + neg, min(pos, neg)
    p = min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n) if n else 1.0
    return round(sum(gaps) / len(gaps), 4), round(p, 4)

print(cf([(80, 72), (75, 70), (60, 60), (90, 85), (70, 66), (66, 60)]))
```
```text expect id=cf
(4.6667, 0.0625)
```

Every non-tied gap points one way, yet five pairs cannot reach 5%. Use many more templates before you claim a result either way.

## Interview check

**Q: Demographic parity versus equalised odds?**
> Parity asks for equal selection rates regardless of label. Equalised odds asks for equal TPR and FPR. If base rates differ, they conflict.

**Q: Why can't you satisfy all fairness metrics?**
> With different base rates, calibration and equal error rates cannot both hold unless the predictor is perfect. Pick by harm, with stakeholders.

**Q: How do you test bias in an LLM without a decision column?**
> Counterfactual pairs: swap names or dialect across templates, and compare scores, sentiment, refusal rates, with paired stats.

**Q: Does removing the protected attribute fix bias?**
> No. Proxies carry it. Without the attribute you often cannot even measure it.

**Q: What is the four-fifths rule?**
> A screen flagging a selection-rate ratio under 0.8. It comes from US employment guidance, and is not a legal finding by itself.

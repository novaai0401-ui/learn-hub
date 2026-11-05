---
title: ROC-AUC, PR-AUC and calibration
description: The ROC curve built from scratch, AUC as a ranking probability, when PR-AUC is better, reliability diagrams, Brier score, and Platt and isotonic calibration.
minutes: 17
objectives:
  - Build an ROC curve and compute AUC from scratch
  - Explain AUC as the probability a positive outranks a negative
  - Measure and fix calibration
---

## Explain it like I'm 10

Two different questions about a scoring model: does it put things in the right order, and can you trust its percentages?

**Ranking (ROC-AUC)**: a teacher lines students up by how likely they are to pass. AUC is the chance that, picking one student who passed and one who failed, the passer was placed higher. 0.5 is a coin flip; 1.0 is perfect.

Tiny example: if 20 of 24 pass/fail pairs are in the right order, AUC is 20/24, about 0.83.

**PR-AUC** is better when positives are rare, like 20 needles in 10,000 bits of hay: ROC-AUC can look excellent while most of what you flag is still hay.

**Calibration**: a forecaster is calibrated if, on days she says "80% rain", it rains about 8 times in 10. A model can rank perfectly yet say "99%" when the truth is 70%. Calibration fixes the numbers without changing the order.

Words to know:

- **TPR / FPR**: share of positives caught, and of negatives wrongly flagged.
- **ROC curve**: TPR against FPR as the threshold moves.
- **PR-AUC (average precision)**: precision summarised across recall levels.
- **Reliability diagram**: predicted chance versus what really happened.
- **Brier score**: average squared gap between probability and outcome.
- **ECE**: average calibration gap across bins.
- **Platt, isotonic, temperature scaling**: ways to remap scores into honest probabilities.

## ROC curve and AUC

Sweep the threshold from high to low; at each one plot **TPR** (recall) against **FPR**. A random
classifier lies on the diagonal (AUC 0.5); a perfect one hugs the top-left (AUC 1.0).

**AUC has a clean meaning**: the probability that a randomly chosen positive gets a higher score than a
randomly chosen negative. So it measures **ranking** quality, independent of any threshold, and it is
unchanged by any monotone transform of the scores (it does not care about calibration).

```python run
import numpy as np
y = np.array([0, 0, 1, 0, 1, 1, 0, 1, 1, 1])
s = np.array([0.1, 0.3, 0.35, 0.4, 0.5, 0.6, 0.65, 0.7, 0.8, 0.9])

def roc_points(y, s):
    order = np.argsort(-s)
    y = y[order]
    tps = np.cumsum(y); fps = np.cumsum(1 - y)
    tpr = np.r_[0, tps / y.sum()]; fpr = np.r_[0, fps / (1 - y).sum()]
    return fpr, tpr
def auc(y, s):
    fpr, tpr = roc_points(y, s)
    return float(np.sum((fpr[1:] - fpr[:-1]) * (tpr[1:] + tpr[:-1]) / 2))
pos, neg = s[y == 1], s[y == 0]
auc_pairs = float(np.mean([(p > q) + 0.5 * (p == q) for p in pos for q in neg]))
print("AUC trapezoid:", round(auc(y, s), 4), " pairwise:", round(auc_pairs, 4))
print("AUC of scores squared (monotone):", round(auc(y, s ** 2), 4))
```

Both methods give 0.8333 (by hand: 20 of the 24 positive-negative pairs are ordered correctly), and squaring
the scores leaves it unchanged. In scikit-learn this is `roc_auc_score(y, s)` and `roc_curve(y, s)`.

## When ROC-AUC misleads: use PR-AUC

FPR divides by the number of negatives. With 1 positive per 1000 negatives, even many false positives
barely move FPR, so ROC-AUC looks great while precision is terrible. **PR-AUC** (average precision)
focuses on the positive class and is the better summary for rare-event problems. Its random baseline is
the positive rate, not 0.5.

```python run
import numpy as np
rng = np.random.default_rng(0)
n_neg, n_pos = 10000, 20
s_neg = rng.normal(0, 1, n_neg); s_pos = rng.normal(2.5, 1, n_pos)
y = np.r_[np.zeros(n_neg), np.ones(n_pos)]; s = np.r_[s_neg, s_pos]

yo = y[np.argsort(-s)]                          # labels sorted by descending score
tp = np.cumsum(yo); fp = np.cumsum(1 - yo)
roc_auc = float(np.sum(tp[yo == 0]) / (n_pos * n_neg))     # each negative: how many positives outrank it
precision = tp / (tp + fp)
avg_precision = float(precision[yo == 1].mean())           # AP = mean precision at each positive's rank
print("ROC-AUC:", round(roc_auc, 3), " PR-AUC (average precision):", round(avg_precision, 3), " base rate:", round(n_pos / (n_pos + n_neg), 4))
```

ROC-AUC is 0.956 and looks excellent, but average precision is only 0.278: at the scores where most
positives sit, hundreds of the 10,000 negatives are mixed in. The random baseline for PR-AUC is the base
rate, 0.002. In scikit-learn: `roc_auc_score(y, s)` and `average_precision_score(y, s)`. Average precision
is `Σ (R_n - R_{n-1}) P_n`, the mean precision at each positive's rank, which is what the cell computes;
it is not the trapezoid area under the PR curve, which is optimistic.

## Calibration

A model is **calibrated** if, among cases it scores 0.8, about 80% are positive. You need this when the
probability itself is used: expected-value decisions, risk scores, combining models, or an LLM's
confidence. A model can have perfect AUC and terrible calibration.

* **Reliability diagram**: bin predictions, plot mean predicted vs observed frequency; ideal is the diagonal.
* **Brier score**: `mean((p - y)²)`, lower is better. **ECE** (expected calibration error): weighted average gap across bins.
* Logistic regression is usually well calibrated; boosted trees, SVMs, naive Bayes and big neural nets often are not (modern deep nets tend to be **overconfident**).
* Fixes, fitted on a held-out set: **Platt scaling** (fit a logistic regression on the scores), **isotonic regression** (monotone step function, needs more data), **temperature scaling** for neural nets (one scalar T dividing the logits).

```python run
import numpy as np
rng = np.random.default_rng(0)
true_p = rng.uniform(0, 1, 4000)
y = (rng.uniform(0, 1, 4000) < true_p).astype(float)
overconf = np.clip(0.5 + 1.8 * (true_p - 0.5), 0.01, 0.99)        # pushes scores towards 0 and 1

def ece(p, y, bins=10):
    idx = np.minimum((p * bins).astype(int), bins - 1); e = 0.0
    for b in range(bins):
        m = idx == b
        if m.any(): e += m.mean() * abs(p[m].mean() - y[m].mean())
    return e

def isotonic_fit(x, y):
    """Pool Adjacent Violators: the best non-decreasing step function of x (squared error)."""
    xs, inv, cnt = np.unique(x, return_inverse=True, return_counts=True)
    ys = np.bincount(inv, weights=y) / cnt                     # tied scores first become one weighted point
    blocks = []                                                # [mean, weight, number of unique x]
    for v, w in zip(ys, cnt):
        blocks.append([v, float(w), 1])
        while len(blocks) > 1 and blocks[-2][0] > blocks[-1][0]:   # violation: pool the two blocks
            (v1, w1, k1), (v2, w2, k2) = blocks[-2], blocks[-1]
            blocks[-2:] = [[(v1 * w1 + v2 * w2) / (w1 + w2), w1 + w2, k1 + k2]]
    fitted = np.repeat([b[0] for b in blocks], [b[2] for b in blocks])
    return lambda q: np.interp(q, xs, fitted)                  # flat outside the range, like out_of_bounds="clip"

cal, test = slice(0, 2000), slice(2000, 4000)
iso = isotonic_fit(overconf[cal], y[cal])
fixed = iso(overconf[test])
print("ECE overconfident:", round(ece(overconf[test], y[test]), 3), " Brier:", round(float(np.mean((overconf[test] - y[test])**2)), 4))
print("ECE after isotonic:", round(ece(fixed, y[test]), 3), " Brier:", round(float(np.mean((fixed - y[test])**2)), 4))
```

The isotonic fit is a from-scratch Pool Adjacent Violators; it gives the same predictions as
`sklearn.isotonic.IsotonicRegression(out_of_bounds="clip")`. ECE drops from 0.12 to 0.036 and Brier from
0.1954 to 0.1806. Note the Brier score improves less than ECE: Brier = calibration + refinement, and
isotonic regression cannot add ranking information the scores do not have.

In scikit-learn: `CalibratedClassifierCV(model, method="sigmoid" | "isotonic", cv=5)`.

## Exercise: AUC by counting pairs

Compute AUC as the fraction of (positive, negative) pairs where the positive scores higher (ties count
0.5). Print it rounded to 4.

```python exercise id=auc
import numpy as np
y = np.array([1, 0, 1, 0, 1, 0])
s = np.array([0.9, 0.8, 0.7, 0.7, 0.4, 0.2])
# TODO
print(0.0)
```

```text expect id=auc
0.6111
```
```python solution id=auc
import numpy as np
y = np.array([1, 0, 1, 0, 1, 0])
s = np.array([0.9, 0.8, 0.7, 0.7, 0.4, 0.2])
pos, neg = s[y == 1], s[y == 0]
auc = np.mean([(p > q) + 0.5 * (p == q) for p in pos for q in neg])
print(round(float(auc), 4))
```

## Exercise: Brier score

Print the Brier score of `p` against `y`, rounded to 4.

```python exercise id=brier
import numpy as np
p = np.array([0.9, 0.2, 0.6, 0.4])
y = np.array([1, 0, 0, 1])
# TODO
print(0.0)
```

```text expect id=brier
0.1925
```
```python solution id=brier
import numpy as np
p = np.array([0.9, 0.2, 0.6, 0.4])
y = np.array([1, 0, 0, 1])
print(round(float(np.mean((p - y) ** 2)), 4))
```

## Interview check

**Q: What does AUC mean intuitively?**
> The probability that a random positive is scored above a random negative. 0.5 is random ranking, 1.0 perfect. It is threshold independent and invariant to monotone transforms of the score.

**Q: ROC-AUC vs PR-AUC: which for fraud detection?**
> PR-AUC. With extreme imbalance, FPR stays tiny even with many false positives, so ROC-AUC looks excellent while precision is poor. PR-AUC reflects performance on the positive class, and its baseline is the positive rate.

**Q: High AUC but bad decisions from probabilities. Why?**
> AUC measures ranking, not calibration. The probabilities can be systematically too high or too low. Check a reliability diagram and Brier/ECE, and recalibrate with Platt, isotonic or temperature scaling on a held-out set.

**Q: Platt vs isotonic calibration?**
> Platt fits a sigmoid (2 parameters), works with little data and fixes sigmoid-shaped distortions. Isotonic fits any monotone function, more flexible but overfits with small calibration sets. Temperature scaling is a 1-parameter variant for neural nets that preserves accuracy.

**Q: Does calibration change accuracy or AUC?**
> A monotone calibration map leaves the ranking, hence AUC, unchanged (isotonic can create ties). Accuracy at a fixed 0.5 threshold can change because predictions cross 0.5 differently.

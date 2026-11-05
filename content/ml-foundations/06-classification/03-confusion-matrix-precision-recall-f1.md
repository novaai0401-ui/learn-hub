---
title: Confusion matrix, precision, recall and F1
description: TP, FP, FN, TN, accuracy and why it lies on imbalanced data, precision vs recall, F1 and F-beta, macro vs micro averaging, and choosing a threshold.
minutes: 16
objectives:
  - Compute every metric from a confusion matrix by hand
  - Pick precision or recall based on error costs
  - Explain macro, micro and weighted averages
---

## Explain it like I'm 10

When a model says yes or no, there are four ways it can turn out, and counting them tells you far more than a single "percent correct".

Story: a smoke alarm. It beeps for a fire (good), beeps at burnt toast (false alarm), stays silent in a fire (dangerous miss), or stays silent when all is fine (good). The 2-by-2 table of these counts is the **confusion matrix**.

- **Precision**: when it beeps, how often is there really a fire?
- **Recall**: of all real fires, how many did it beep for?
- **F1**: one score that is high only when both are.

Why not accuracy? If fires happen 1 day in 100, an alarm that never beeps is 99% "accurate" and useless. A jumpier alarm catches more fires (recall up) but beeps at more toast (precision down).

Tiny example: 30 catches, 10 false alarms, 20 misses. Precision 30/40 = 0.75, recall 30/50 = 0.6, F1 about 0.67.

Words to know:

- **TP, FP, FN, TN**: true positive, false positive, false negative, true negative.
- **Specificity**: share of real negatives correctly left alone.
- **F-beta**: like F1, weighting recall more or less.
- **Threshold**: the score above which the model says yes.
- **Imbalanced classes**: one answer far rarer than the other.
- **Class weights / resampling**: making rare examples count more.
- **Macro / micro average**: per class equally, or pooled counts.

## The confusion matrix

| | predicted positive | predicted negative |
|---|---|---|
| **actual positive** | TP | FN (miss, type II) |
| **actual negative** | FP (false alarm, type I) | TN |

* **Accuracy** `(TP + TN) / all`. Misleading with imbalance: 99% accuracy by predicting "not fraud" when 1% is fraud.
* **Precision** `TP / (TP + FP)`: of those I flagged, how many were right? Matters when false alarms are costly (spam filter deleting real mail).
* **Recall** (sensitivity, TPR) `TP / (TP + FN)`: of the real positives, how many did I catch? Matters when misses are costly (cancer screening, fraud).
* **Specificity** (TNR) `TN / (TN + FP)`. **FPR** = 1 - specificity.
* **F1** = harmonic mean `2PR / (P + R)`: high only if both are. **F-beta** weights recall β times as much as precision (F2 for recall-heavy tasks).

```python run
import numpy as np
y_true = np.array([1, 1, 1, 1, 0, 0, 0, 0, 0, 0])
y_pred = np.array([1, 1, 1, 0, 1, 1, 0, 0, 0, 0])
tp = int(((y_true == 1) & (y_pred == 1)).sum()); fp = int(((y_true == 0) & (y_pred == 1)).sum())
fn = int(((y_true == 1) & (y_pred == 0)).sum()); tn = int(((y_true == 0) & (y_pred == 0)).sum())
P = tp / (tp + fp); R = tp / (tp + fn)
print("TP FP FN TN:", tp, fp, fn, tn)
print("by hand  precision", round(P, 4), "recall", round(R, 4), "F1", round(2 * P * R / (P + R), 4))
cm = np.zeros((2, 2), int)
np.add.at(cm, (y_true, y_pred), 1)               # rows = actual [0, 1], cols = predicted
print(cm)
```

The by-hand numbers are what scikit-learn returns (static here; importing sklearn costs seconds in the browser):

```python
from sklearn.metrics import confusion_matrix, precision_score, recall_score, f1_score, classification_report
precision_score(y_true, y_pred), recall_score(y_true, y_pred), f1_score(y_true, y_pred)   # 0.6, 0.75, 0.6667
confusion_matrix(y_true, y_pred)        # [[4, 2], [1, 3]]
print(classification_report(y_true, y_pred))   # per-class P/R/F1 plus macro and weighted averages
```

scikit-learn's `confusion_matrix` orders labels ascending, so row 0 is the **negative** class:
`[[TN, FP], [FN, TP]]`. Interviewers like to check you read it correctly.

## The threshold trade-off

Raising the threshold flags fewer items: precision usually rises and recall falls. The
**precision-recall curve** traces all thresholds. Pick the threshold that satisfies the business
constraint (for example "recall at least 0.9, then maximize precision") on validation data.

```python run
import numpy as np
y = np.array([0, 0, 1, 0, 1, 1, 0, 1, 1, 1])
s = np.array([0.1, 0.3, 0.35, 0.4, 0.5, 0.6, 0.65, 0.7, 0.8, 0.9])
for t in [0.3, 0.5, 0.7]:
    pred = s >= t
    tp = (pred & (y == 1)).sum()
    print(f"threshold {t}: precision {tp / pred.sum():.3f} recall {tp / (y == 1).sum():.3f}")
# the whole curve: every distinct score is a candidate threshold (what precision_recall_curve returns)
thr = np.unique(s)
prec = np.array([y[s >= t].mean() for t in thr])
rec = np.array([y[s >= t].sum() / y.sum() for t in thr])
ok = rec >= 0.8
best = np.argmax(np.where(ok, prec, -1))
print("best threshold with recall >= 0.8:", thr[best], "precision", round(float(prec[best]), 3))
```

By hand at 0.5: six items are flagged, five are positive, so precision = recall = 5/6 = 0.833. Lower
thresholds also reach recall 0.8 but with lower precision (0.4 gives 5/7), so 0.5 wins. In scikit-learn,
`precision, recall, thresholds = precision_recall_curve(y, s)` returns the same points (with one extra
final point, precision 1 and recall 0, that has no threshold).

## Imbalanced classes: weights, thresholds, resampling

With 2% positives, "always negative" is 98% accurate and useless. Accuracy is the wrong metric; use
recall, precision, PR-AUC or a cost. The three standard levers all move the same trade-off:

* **move the threshold** (cheapest, no retraining; choose it on validation data);
* **class weights**: multiply each positive's loss by w. `class_weight="balanced"` in scikit-learn uses
  `n / (n_classes · n_c)`, which here is a ratio of about 49 between the classes;
* **resampling**: undersample the majority, oversample the minority, or SMOTE (synthetic minority
  points). Apply it **only to training folds**, never before the split.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 4000                                                    # 2% positives
y = (rng.uniform(size=n) < 0.02).astype(float)
X = rng.normal(size=(n, 2)) + 1.5 * y[:, None]
tr, te = slice(0, 3000), slice(3000, n)

def fit(X, y, pos_weight=1.0, steps=800, lr=0.5):          # logistic regression with a class weight
    w = np.zeros(2); b = 0.0; sw = np.where(y == 1, pos_weight, 1.0)
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(X @ w + b))); g = sw * (p - y) / sw.sum()
        w -= lr * X.T @ g; b -= lr * g.sum()
    return lambda X: 1 / (1 + np.exp(-(X @ w + b)))

def report(name, p, t=0.5):
    pred = p >= t; tp = (pred & (y[te] == 1)).sum()
    print(f"{name:<30} flagged {pred.sum():>4}  recall {tp / y[te].sum():.2f}  precision {tp / max(pred.sum(), 1):.2f}")
plain = fit(X[tr], y[tr]); weighted = fit(X[tr], y[tr], pos_weight=49.0)   # 'balanced': n_neg / n_pos
print("accuracy of always predicting 0:", round(float(1 - y[te].mean()), 3))
report("plain, threshold 0.5", plain(X[te]))
report("plain, threshold 0.1", plain(X[te]), 0.1)
report("class weight 49, threshold 0.5", weighted(X[te]))
```

Weighting and a lower threshold both buy recall with precision. Weighting by 49 is close to moving the
threshold of the plain model to about 0.02. Both also **destroy calibration**: the weighted model's
probabilities are inflated, so recalibrate if anyone consumes the probability. The right operating
point comes from the business cost of a missed positive versus a false alarm.

## Multi-class averaging

* **Macro**: compute the metric per class, then take the plain mean. Every class counts equally, so rare classes matter.
* **Micro**: pool all TP/FP/FN across classes, then compute. For single-label multi-class, micro-F1 equals accuracy.
* **Weighted**: per-class metric weighted by support.

## Exercise: metrics by hand

Print precision, recall and F1 (rounded to 4) for the given counts, one line, space separated.

```python exercise id=prf
tp, fp, fn = 30, 10, 20
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=prf
0.75 0.6 0.6667
```
```python solution id=prf
tp, fp, fn = 30, 10, 20
p = tp / (tp + fp); r = tp / (tp + fn)
print(round(p, 4), round(r, 4), round(2 * p * r / (p + r), 4))
```

## Exercise: macro vs micro

For the 3-class predictions below print macro-F1 and micro-F1 rounded to 4, one per line, computed
from scratch (no sklearn).

```python exercise id=macro
import numpy as np
y_true = np.array([0, 0, 0, 0, 0, 0, 1, 1, 2, 2])
y_pred = np.array([0, 0, 0, 0, 0, 1, 1, 0, 2, 1])
# TODO
print(0.0)
print(0.0)
```

```text expect id=macro
0.6333
0.7
```
```python solution id=macro
import numpy as np
y_true = np.array([0, 0, 0, 0, 0, 0, 1, 1, 2, 2])
y_pred = np.array([0, 0, 0, 0, 0, 1, 1, 0, 2, 1])
f1s = []; TP = FP = FN = 0
for k in range(3):
    tp = int(((y_pred == k) & (y_true == k)).sum())
    fp = int(((y_pred == k) & (y_true != k)).sum())
    fn = int(((y_pred != k) & (y_true == k)).sum())
    TP += tp; FP += fp; FN += fn
    f1s.append(2 * tp / (2 * tp + fp + fn))
print(round(float(np.mean(f1s)), 4))
print(round(2 * TP / (2 * TP + FP + FN), 4))
```

## Interview check

**Q: Precision vs recall: give an example where each matters more.**
> Recall: cancer screening or fraud detection, where a miss is far costlier than a follow-up check. Precision: a spam filter that deletes mail, or recommending a costly intervention, where false alarms are expensive. Usually you fix one at a constraint and maximize the other.

**Q: Why is accuracy a bad metric for imbalanced data?**
> A trivial majority-class predictor scores the class ratio (99% with 1% positives) while catching nothing. Use precision, recall, F1, PR-AUC, or cost-weighted metrics, and always compare against that baseline.

**Q: Why the harmonic mean for F1?**
> It is dominated by the smaller value, so a model cannot score well by maximizing one at the expense of the other: P=1, R=0.01 gives F1 ≈ 0.02, whereas the arithmetic mean would say 0.5.

**Q: Macro vs micro F1?**
> Macro averages per-class F1 equally, emphasizing rare classes. Micro pools counts, so frequent classes dominate; for single-label multi-class it equals accuracy. Report macro when minority classes matter.

**Q: How do you choose a classification threshold?**
> On validation data, from the PR curve or an expected-cost calculation (cost_FP·FP + cost_FN·FN), subject to business constraints. Re-check it when the class prior shifts in production.

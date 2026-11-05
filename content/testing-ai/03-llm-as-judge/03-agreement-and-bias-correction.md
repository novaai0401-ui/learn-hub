---
title: Agreement and bias correction
description: "Cohen's kappa, then correcting a judge's raw pass rate with its measured TPR and TNR, with a bootstrap interval."
minutes: 15
objectives:
  - Compute Cohen's kappa
  - Derive the Rogan-Gladen correction
  - Bootstrap the uncertainty in the corrected estimate
---

## Explain it like I'm 10

If a judge agrees with humans, how much is real skill and how much is luck? Cohen's kappa measures agreement after removing what chance alone would give. And if you know how often the judge is right on good and bad answers, you can correct its pass rate to estimate the true one.

It is like a weather forecaster in a desert who always says "sunny". They are right most days, but that is easy. Kappa asks how much better than that easy guess they really are.

Tiny example: a judge says 80 of 100 answers pass. You know it catches 90 percent of truly good answers and 80 percent of truly bad ones. Working backwards gives a true pass rate of about 86 percent, and a bootstrap gives the uncertainty around it.

Words to know:
- Agreement: how often two graders give the same label.
- Cohen's kappa: agreement adjusted for chance.
- TPR, true positive rate: of truly good items, the share the judge passes.
- TNR, true negative rate: of truly bad items, the share the judge fails.
- Bias correction: adjusting a raw rate using known judge errors.
- Bootstrap: estimating uncertainty by resampling the data many times.

## Agreement beyond chance: kappa

Raw agreement flatters when one class dominates. Cohen's kappa subtracts chance agreement:

kappa = (p_o - p_e) / (1 - p_e)

where p_e is the agreement expected if both raters labelled independently at their own base rates. By a common rule of thumb (Landis and Koch), above 0.6 is substantial and above 0.8 near perfect.

```python run
def kappa(a, b):
    n = len(a)
    po = sum(x == y for x, y in zip(a, b)) / n
    pa, pb = sum(a) / n, sum(b) / n
    pe = pa * pb + (1 - pa) * (1 - pb)
    return (po - pe) / (1 - pe), po

human = [1] * 90 + [0] * 10
always_pass = [1] * 100
decent = [1] * 85 + [0] * 5 + [0] * 8 + [1] * 2
print("always-pass  kappa %.4f agreement %.2f" % kappa(human, always_pass))
print("decent judge kappa %.4f agreement %.2f" % kappa(human, decent))
```

A judge that says pass to everything scores 90% agreement and kappa 0.

## Correcting the estimate

Say the judge's measured rates are TPR and TNR, and on many unlabelled outputs it passes a fraction `obs`. Each good output passes with TPR, each bad one with 1 - TNR:

obs = theta * TPR + (1 - theta) * (1 - TNR)

Solve for the true pass rate theta:

theta = (obs + TNR - 1) / (TPR + TNR - 1)

This is the **Rogan-Gladen estimator** from epidemiology, where imperfect medical tests pose the same problem. It needs TPR + TNR > 1 (better than chance), and the result is clipped to [0, 1]. It assumes the rates carry over from the labelled sample. If a new prompt changes how outputs fail, measure them again.

```python run
import numpy as np

def correct(obs, tpr, tnr):
    return float(np.clip((obs + tnr - 1) / (tpr + tnr - 1), 0, 1))

rng = np.random.default_rng(0)
theta, tpr, tnr = 0.70, 0.95, 0.60       # lenient: misses 40% of failures
n = 2000
truth = rng.random(n) < theta
passed = np.where(truth, rng.random(n) < tpr, rng.random(n) >= tnr)
obs = passed.mean()
print("raw judge rate", round(float(obs), 3))
print("corrected     ", round(correct(obs, tpr, tnr), 3))
print("expected raw  ", round(theta * tpr + (1 - theta) * (1 - tnr), 3))
```

The expected raw rate is 0.7(0.95) + 0.3(0.4) = 0.785, overstating quality by 0.085. A lenient judge also compresses differences between prompts: the slope of obs in theta is TPR + TNR - 1 = 0.55.

## Uncertainty: propagate all three

TPR and TNR are estimates from a small labelled set, with few failures in it, so TNR is the noisy one. Bootstrap everything: resample the labelled set for the rates, resample the unlabelled outputs for `obs`, recompute.

```python run
import numpy as np

def boot(lab_h, lab_j, unl, B=1000, seed=0):
    rng = np.random.default_rng(seed)
    n, m = len(lab_h), len(unl)
    est = []
    for _ in range(B):
        i = rng.integers(0, n, n)
        h, j = lab_h[i], lab_j[i]
        if h.sum() == 0 or (1 - h).sum() == 0:
            continue
        tpr = j[h == 1].mean()
        tnr = 1 - j[h == 0].mean()
        d = tpr + tnr - 1
        if d <= 0:
            continue
        obs = unl[rng.integers(0, m, m)].mean()
        est.append(np.clip((obs + tnr - 1) / d, 0, 1))
    return np.percentile(est, [2.5, 97.5])

h = np.array([1] * 70 + [0] * 30)
j = np.array([1] * 66 + [0] * 4 + [1] * 12 + [0] * 18)   # TPR .943, TNR .6
unl = np.array([1] * 830 + [0] * 170)
lo, hi = boot(h, j, unl)
print(round(float(lo), 2), round(float(hi), 2))
```

The interval is wide mainly because only 30 labelled failures fix TNR. **More unlabelled outputs will not help; more labelled failures will.** Prediction-powered inference (Angelopoulos et al., 2023) formalises this idea, combining many model scores with few human labels to give valid intervals.

## Exercise: correct the rate

```python exercise id=correct
# Clip to [0,1]; raise ValueError if tpr + tnr <= 1.
def corrected(obs, tpr, tnr):
    return 0.0  # TODO

print(round(corrected(0.785, 0.95, 0.6), 4))
print(round(corrected(0.9, 1.0, 0.5), 4))
print(round(corrected(0.2, 0.9, 0.7), 4))
try:
    corrected(0.5, 0.5, 0.5)
except ValueError:
    print("judge no better than chance")
```
```python solution id=correct
def corrected(obs, tpr, tnr):
    d = tpr + tnr - 1
    if d <= 0:
        raise ValueError("judge no better than chance")
    return min(1.0, max(0.0, (obs + tnr - 1) / d))

print(round(corrected(0.785, 0.95, 0.6), 4))
print(round(corrected(0.9, 1.0, 0.5), 4))
print(round(corrected(0.2, 0.9, 0.7), 4))
try:
    corrected(0.5, 0.5, 0.5)
except ValueError:
    print("judge no better than chance")
```
```text expect id=correct
0.7
0.8
0.0
judge no better than chance
```

## Exercise: Cohen's kappa

```python exercise id=kappa
# Return kappa rounded to 4. If chance agreement is 1 (both raters constant and equal),
# kappa is undefined: return None.
def kappa(a, b):
    return 0.0  # TODO

print(kappa([1, 1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0]))
print(kappa([1, 0, 1, 0], [0, 1, 0, 1]))
print(kappa([1, 1], [1, 1]))
```
```python solution id=kappa
def kappa(a, b):
    n = len(a)
    po = sum(x == y for x, y in zip(a, b)) / n
    pa, pb = sum(a) / n, sum(b) / n
    pe = pa * pb + (1 - pa) * (1 - pb)
    return None if pe == 1 else round((po - pe) / (1 - pe), 4)

print(kappa([1, 1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0]))
print(kappa([1, 0, 1, 0], [0, 1, 0, 1]))
print(kappa([1, 1], [1, 1]))
```
```text expect id=kappa
0.6667
-1.0
None
```

Negative kappa means worse than chance: these raters disagree systematically.

## Interview check

**Q: Why kappa rather than percentage agreement?**
> It removes agreement expected by chance. With 90% passes, an always-pass judge has 90% agreement and kappa 0.

**Q: Derive the correction for a biased judge.**
> obs = theta TPR + (1-theta)(1-TNR), so theta = (obs + TNR - 1)/(TPR + TNR - 1). It blows up as TPR + TNR approaches 1.

**Q: What can invalidate the correction?**
> Assuming TPR and TNR hold on the new data. A new model can fail differently, so rates must be measured on outputs of the version being graded.

**Q: You have 30 labelled failures. Where is your uncertainty?**
> In TNR. Unlabelled data does nothing for that. Label more failures, oversampling suspected ones by stratifying on the judge's verdict.

**Q: What is prediction-powered inference?**
> A method that uses a small labelled set to measure a predictor's error, then rectifies estimates from a large unlabelled set, with valid confidence intervals.

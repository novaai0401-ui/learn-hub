---
title: The ML workflow end to end
description: From problem framing and baselines to data, training, evaluation, deployment and monitoring, with a complete scikit-learn pipeline.
minutes: 14
objectives:
  - List the stages of an ML project and what can go wrong in each
  - Build a baseline before any model
  - Run a complete split, fit, evaluate pipeline in scikit-learn
---

## Explain it like I'm 10

Building a machine-learning system is a project with steps, like baking for a school fair: decide what to bake and why, get ingredients, try a simple recipe, improve it, then keep checking people still like it. Most failures come from the wrong goal, bad ingredients or not checking afterwards, not from the oven.

Story: you want to guess whether it will rain at school. First write down the dumbest guess, "it never rains". If it is right 7 days out of 10, that is your **baseline**: any clever method must beat it.

You also seal some days' records in an envelope and open it only at the very end, for an honest score, like a test the student never practised on.

Tiny example: 8 practice days had 6 dry, so "always dry" is the baseline. On 5 hidden days with 3 dry, it scores 3 out of 5 = 0.6.

Words to know:

- **Baseline**: the simplest prediction a real model must beat.
- **Training / validation / test sets**: data for learning, for tuning choices, and for one final honest check.
- **Feature**: one measured fact about an example.
- **Preprocessing**: tidying features, such as rescaling, before the model sees them.
- **Leakage**: test information sneaking into training.
- **Train/serve skew**: features prepared differently in real use than in training.
- **Drift**: real-world data slowly changing after launch.

## The stages

1. **Frame the problem**: what decision does the prediction drive? What metric matters to the business (cost of a false positive vs a false negative)? Is ML even needed?
2. **Get data and labels**: sources, label quality, and whether the training data matches what you will see in production.
3. **Split** before anything else: train / validation / test (module 03).
4. **Baseline**: predict the mean or the majority class. Any model must beat it.
5. **Features and preprocessing**, fitted on train only.
6. **Train** a simple model, then iterate (more capacity, regularization, tuning) using the validation set.
7. **Evaluate once** on the test set.
8. **Deploy** (batch or online), then **monitor**: data drift, prediction drift, latency, and the real metric. Retrain when it decays.

Most real failures are in steps 1, 2 and 8, not in the choice of algorithm.

## A full pipeline, by hand

Every pipeline has the same shape: split, fit a baseline, fit the preprocessing **on the training rows only**,
fit the model, then reapply the same learned steps to new data. Here it is in plain numpy, so you can see each step:

```python run
import numpy as np

# A small stand-in dataset: 400 samples, 3 features on very different scales, 65% class 0.
rng = np.random.default_rng(0)
n = 400
y = (rng.random(n) < 0.35).astype(int)
X = np.column_stack([
    rng.normal(50 + 8 * y, 10),        # e.g. a size in mm
    rng.normal(0.02 + 0.01 * y, 0.01),  # e.g. a tiny ratio
    rng.normal(1000 - 150 * y, 200),   # e.g. a count
])

# Split first, so nothing about the test rows leaks into training.
idx = rng.permutation(n)
tr, te = idx[:300], idx[300:]
X_tr, X_te, y_tr, y_te = X[tr], X[te], y[tr], y[te]

# Baseline: always predict the most common training label.
majority = np.bincount(y_tr).argmax()
baseline_acc = np.mean(y_te == majority)

# "Pipeline" step 1: a scaler that learns mean/std from the TRAINING rows only.
mu, sd = X_tr.mean(axis=0), X_tr.std(axis=0)
scale = lambda A: (A - mu) / sd

# Step 2: logistic regression trained by gradient descent on the scaled training rows.
Z = scale(X_tr)
w, b = np.zeros(3), 0.0
for _ in range(500):
    p = 1 / (1 + np.exp(-(Z @ w + b)))
    w -= 0.5 * Z.T @ (p - y_tr) / len(y_tr)
    b -= 0.5 * np.mean(p - y_tr)

# Predict: the SAME learned transform is reapplied to new data.
pred = (1 / (1 + np.exp(-(scale(X_te) @ w + b))) >= 0.5).astype(int)
print("samples, features:", X.shape)
print("baseline accuracy:", round(float(baseline_acc), 3))
print("model accuracy:   ", round(float(np.mean(pred == y_te)), 3))
```

The baseline is 70% because 70% of these test rows are class 0. Always compare against it: a "95% accurate"
model on a dataset that is 95% one class has learned nothing.

The scaler's mean and standard deviation come **only from the training rows**, and the same transform is
reapplied at predict time. Computing them on all the data would leak information about the test set into
training, and recomputing them on new data at serving time would cause train/serve skew.

In real projects scikit-learn packages exactly this, with a `Pipeline` that refits every step correctly inside
cross-validation. On the 569-sample breast cancer dataset:

```python
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.dummy import DummyClassifier

X, y = load_breast_cancer(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)

baseline = DummyClassifier(strategy="most_frequent").fit(X_tr, y_tr)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_tr, y_tr)

print("samples, features:", X.shape)            # (569, 30)
print("baseline accuracy:", round(baseline.score(X_te, y_te), 3))  # 0.629
print("model accuracy:   ", round(model.score(X_te, y_te), 3))     # 0.958
```

(It is shown here rather than run because loading scikit-learn in the browser takes about 20 seconds. The
lessons in this track build each piece in numpy and show the scikit-learn equivalent beside it; run those on
your own machine, or in the AI lab, to compare.)

## Exercise: the baseline

Print the accuracy of always predicting the majority class of `y_train`, measured on `y_test`, to 2 decimals.

```python exercise id=baseline
import numpy as np
y_train = np.array([0, 0, 1, 0, 0, 1, 0, 0])
y_test = np.array([0, 1, 0, 0, 1])
# TODO: majority class of y_train, then accuracy on y_test
acc = 0.0
print(round(acc, 2))
```

```text expect id=baseline
0.6
```
```python solution id=baseline
import numpy as np
y_train = np.array([0, 0, 1, 0, 0, 1, 0, 0])
y_test = np.array([0, 1, 0, 0, 1])
majority = np.bincount(y_train).argmax()
acc = float(np.mean(y_test == majority))
print(round(acc, 2))
```

## Interview check

**Q: Walk me through how you would approach a new ML problem.**
> Clarify the decision and the business metric, check whether a rule suffices, audit data and labels, split (by time or group if needed), build a trivial baseline and a simple model, iterate on features and capacity using validation, evaluate once on the test set, deploy behind monitoring with a rollback plan, and set retraining triggers.

**Q: Why a baseline?**
> It tells you whether the model learned anything (imbalanced data makes raw accuracy misleading) and sets the bar for complexity. Often a simple heuristic or linear model is within a few points of a complex one, which changes the cost-benefit call.

**Q: What is train/serve skew?**
> The features at serving time are computed differently from training (different code, different data freshness, a scaler refit on new data). Fix by sharing the preprocessing code (pipelines, a feature store) and logging served features to compare.

**Q: What do you monitor after deployment?**
> Input feature distributions (drift), prediction distribution, latency and errors, and the real outcome metric once labels arrive. Alert on drift statistics (PSI, KS test) and on metric decay.

**Q: Offline metric improved but the online metric did not. Why?**
> The offline metric is a proxy that does not align with the business goal, the test set is not representative (leakage, time shift), feedback loops change behaviour, or latency increased. Validate with an A/B test.

---
title: Features and train/validation/test splits
description: Feature types and encodings, why you need three splits, stratified, time-based and group splits, and how big each should be.
minutes: 14
objectives:
  - Encode numeric, categorical and text features
  - Explain the role of train, validation and test sets
  - Choose random, stratified, time or group splits correctly
---

## Explain it like I'm 10

Before a computer can learn, every fact about an example must become a number, and you must decide which examples it studies and which are saved for the exam.

**Features** are the facts: a pet's age, colour, price. A word like "red" needs a trick: one yes/no box per colour, so red becomes [no, no, yes] across blue, green, red. Writing red = 3 and blue = 1 would wrongly suggest red is "three times" blue.

**Splits** are like school: homework (training set), practice quizzes to choose how to study (validation set), and one final exam you have never seen (test set). Peek at the exam and your grade means nothing.

How you split matters. Predicting tomorrow? Learn from the past and test on the future. Several rows per person? Keep each person in one pile.

Tiny example: 30 days in order. Days 1 to 24 train; days 25 to 30 test.

Words to know:

- **Feature**: one input column.
- **One-hot encoding**: one yes/no column per category.
- **Hyperparameter**: a setting you choose, tuned on validation data.
- **Stratified split**: the same share of each class in every pile.
- **Group split**: all rows of one person in one pile.
- **Imputation**: filling missing values with a sensible guess.
- **Cross-validation**: rotating which slice is the quiz.

## Features

A **feature** is one input column. Models need numbers, so:

| Raw type | Encoding | Note |
|---|---|---|
| numeric | as is, usually scaled | log-transform heavy tails (income, counts) |
| categorical, few values | **one-hot** | ordinal codes (0, 1, 2) invent a fake order for linear models; fine for trees |
| categorical, many values (user id) | embedding, target encoding (with CV), hashing | target encoding leaks if not done out-of-fold |
| text | bag of words, TF-IDF, embeddings | |
| dates | day of week, hour, cyclical sin/cos, "days since" | never the raw timestamp for a random split |
| missing values | impute plus an "is missing" indicator | missingness itself is often predictive |

**Feature engineering** (ratios, interactions, aggregates) still matters most for tabular data. Deep
learning replaces it with learned features for images, audio and text.

```python run
import numpy as np
colors = np.array(["red", "green", "blue", "green"])
cats = np.unique(colors)                     # learned at fit time, sorted: blue, green, red
def one_hot(values, cats):
    return (np.asarray(values)[:, None] == cats[None, :]).astype(int)
print(cats)
print(one_hot(colors, cats))
print(one_hot(["green", "purple"], cats))    # unseen category -> all zeros (handle_unknown="ignore")
```

In production the same logic is one scikit-learn transformer (static here, because importing sklearn takes
several seconds in the browser):

```python
from sklearn.preprocessing import OneHotEncoder
enc = OneHotEncoder(handle_unknown="ignore").fit(colors.reshape(-1, 1))   # learns categories_ on TRAIN
enc.transform([["green"], ["purple"]]).toarray()   # [[0,1,0],[0,0,0]]: unseen -> all zeros
```

The key point is the same in both: categories are **learned at fit time on training data**, and
inference must decide what to do with a value it never saw (ignore, map to an "other" bucket, or fail loudly).

## Why three splits

* **Training set**: fit parameters.
* **Validation set**: choose hyperparameters, features, model, the epoch to stop at.
* **Test set**: touched **once**, at the end, for an unbiased estimate.

Every decision you make by looking at a set leaks information from it into the model. Tune on the
test set and its score becomes optimistic, just like a training score. Typical sizes: 60/20/20 or
80/10/10 for small data; with millions of examples, a few thousand for validation and test is enough.
For small data use **cross-validation** instead of one validation set (module 07).

## Choosing how to split

| Situation | Split | Why |
|---|---|---|
| i.i.d. rows, balanced | random | |
| imbalanced classes | **stratified** | keeps class ratios equal in each split |
| time series, forecasting | **by time**: train on the past, test on the future | random splits leak the future |
| several rows per user/patient/document | **group** split | the same user in train and test inflates scores |

```python run
import numpy as np
y = np.array([0] * 90 + [1] * 10)                      # 10% positives
rng = np.random.default_rng(0)

def random_test(rng):                                  # plain random 20% split
    return rng.permutation(100)[:20]
def stratified_test(rng):                              # 20% of EACH class
    return np.concatenate([rng.permutation(np.flatnonzero(y == c))[:round(0.2 * (y == c).sum())] for c in (0, 1)])

rand = [int(y[random_test(rng)].sum()) for _ in range(1000)]
strat = [int(y[stratified_test(rng)].sum()) for _ in range(1000)]
print("positives in a 20-row test set over 1000 splits")
print("  random:     min", min(rand), "max", max(rand), " splits with 0 positives:", rand.count(0))
print("  stratified: min", min(strat), "max", max(strat))

groups = np.repeat(np.arange(20), 5)                   # 20 users, 5 rows each
row_test = np.zeros(100, bool); row_test[rng.permutation(100)[:25]] = True
grp_test = np.isin(groups, rng.permutation(20)[:5])    # group split: choose USERS, not rows
for name, m in [("row split  ", row_test), ("group split", grp_test)]:
    print(name, "users in both train and test:", len(set(groups[m]) & set(groups[~m])))
```

With only 10 positives, a plain random split gives anywhere from 0 to 6 positives in a 20-row test set,
and about 9% of splits contain **none**, so recall is undefined. (By hand: P(no positive) =
C(90,20)/C(100,20) ≈ 0.095.) Stratifying always gives exactly 2. The row split puts 15 of the 20 users
on both sides; the group split puts none.

The scikit-learn equivalents:

```python
from sklearn.model_selection import train_test_split, GroupShuffleSplit, StratifiedGroupKFold
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)
tr_idx, te_idx = next(GroupShuffleSplit(test_size=0.25, random_state=0).split(X, y, groups))
# StratifiedGroupKFold: keep groups intact AND roughly preserve class ratios across folds
```

## Exercise: a time-based split

Rows are already in time order. Put the first 80% in train and the rest in test (no shuffling) and
print the last training day and the first test day.

```python exercise id=timesplit
import numpy as np
days = np.arange(1, 31)   # day 1..30
# TODO
train, test = days, days
print(train[-1], test[0])
```

```text expect id=timesplit
24 25
```
```python solution id=timesplit
import numpy as np
days = np.arange(1, 31)
cut = int(len(days) * 0.8)
train, test = days[:cut], days[cut:]
print(train[-1], test[0])
```

## Interview check

**Q: Why do we need a separate validation and test set?**
> Validation is used to make choices, so it is no longer an unbiased estimate after you optimize against it. The test set is held back for one final measurement. Reusing the test set for tuning turns it into another validation set and the reported number becomes optimistic.

**Q: How would you split data for a churn model with multiple events per customer, predicting next month?**
> Split by time (train on earlier months, validate and test on later ones) and make sure customers are not leaking across the boundary in a way production would not allow. Features must be computed only from data available at prediction time.

**Q: One-hot vs label encoding?**
> One-hot for linear models and neural nets with nominal categories, since integer codes impose a fake order and distance. Trees can split on integer codes fine. For very high cardinality, use embeddings, hashing or out-of-fold target encoding.

**Q: How do you handle missing values?**
> Understand why they are missing first. Impute (median, mode, or model-based) fitted on train only, and add a missingness indicator. Tree libraries like LightGBM and XGBoost handle NaN natively by learning a default direction.

**Q: What is stratification and when does it matter?**
> Splitting so each subset keeps the class proportions. It matters with imbalance and small data, where a random split can leave a fold with very few or zero positives and make metrics wildly unstable.

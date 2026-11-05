---
title: Hyperparameter tuning
description: Parameters vs hyperparameters, grid search, random search and why it beats grid, Bayesian optimization, successive halving and Hyperband, and a tuning strategy for neural nets.
minutes: 15
objectives:
  - Run grid and random search with cross-validation
  - Explain why random search is more efficient than grid search
  - Describe Bayesian optimization and successive halving
---

## Explain it like I'm 10

**Hyperparameters** are settings you choose before training, like the learning rate or how deep a tree may grow. The model learns its own weights; tuning is the search for good settings.

Story: baking cookies, you can change oven temperature and baking time. Trying every combination from a short list is **grid search**; picking random combinations is **random search**. If only temperature really matters, a 3-by-3 grid tests just 3 temperatures in 9 bakes, while 9 random bakes test 9. That is why random search usually wins.

**Bayesian optimization** is a baker who keeps notes and guesses where the best recipe probably is before each try. **Successive halving** is a bake-off: start many recipes on a tiny batch, keep the best half, give them a bigger batch, repeat until one remains.

Tiny example: 8 recipes, keep 4, then 2, then 1; the winner may be a slow starter that improved most.

Where the picture stops working: a bake-off can also throw out a slow starter that would have won with more time.

Words to know:

- **Parameter / hyperparameter**: learned by the model, versus chosen by you.
- **Grid / random search**: every listed combination, or random samples.
- **Log-uniform**: sampling so 0.001, 0.01 and 0.1 ranges are equally likely.
- **Surrogate model**: the notes predicting which settings will score well.
- **Hyperband**: several bake-offs with different starting budgets.
- **Seed**: the starting value for randomness.

## Parameters vs hyperparameters

**Parameters** are learned by training (weights). **Hyperparameters** are set before training and
chosen on validation data: learning rate, batch size, regularization strength, tree depth, number of
layers, dropout rate.

## Search strategies

| Method | How | Notes |
|---|---|---|
| Manual | intuition and loss curves | fine for the LR and a few knobs |
| **Grid search** | every combination of a fixed list | exponential in the number of hyperparameters |
| **Random search** | sample each from a distribution (log-uniform for LR and λ) | Bergstra and Bengio 2012: far more efficient |
| **Bayesian optimization** | fit a surrogate (Gaussian process, TPE) of score vs config; pick the next config by an acquisition function (expected improvement) | Optuna (TPE), scikit-optimize |
| **Successive halving / Hyperband** | start many configs on a small budget, keep the best half, double their budget, repeat | `HalvingRandomSearchCV`, Optuna pruners, Ray Tune ASHA |
| Population-based training | evolve configs during training | large-scale RL and deep learning |

**Why random beats grid**: usually only a few hyperparameters matter. A 3 x 3 grid tries only 3
distinct values of the important one; 9 random trials try 9.

```python run
import numpy as np
rng = np.random.default_rng(0)
# score depends strongly on lr and barely on the other knob
score = lambda lr, other: -(np.log10(lr) + 2.3) ** 2 - 0.01 * other
grid = [(lr, o) for lr in [1e-4, 1e-3, 1e-2] for o in [0.0, 0.5, 1.0]]
rand = [(10 ** rng.uniform(-4, -1), rng.uniform(0, 1)) for _ in range(9)]
for name, trials in [("grid", grid), ("random", rand)]:
    best = max(trials, key=lambda t: score(*t))
    print(f"{name:<6} distinct lr values: {len(set(t[0] for t in trials))}  best lr {best[0]:.5f}  score {score(*best):.4f}")
```

## Grid vs random search with cross-validation

```python run
import numpy as np
rng = np.random.default_rng(0)
n, d = 80, 30                                             # few rows, many features: regularization matters
X = rng.normal(size=(n, d))
y = X[:, :5] @ np.array([2.0, -1.5, 1.0, 0.5, -0.5]) + rng.normal(0, 1.0, n)
folds = np.array_split(rng.permutation(n), 5)

def cv_mse(lam):                                          # 5-fold CV score of ridge with strength lam
    errs = []
    for i in range(5):
        va = folds[i]; tr = np.concatenate([folds[j] for j in range(5) if j != i])
        w = np.linalg.solve(X[tr].T @ X[tr] + lam * np.eye(d), X[tr].T @ y[tr])
        errs.append(np.mean((X[va] @ w - y[va]) ** 2))
    return float(np.mean(errs))

grid = [0.01, 0.1, 1, 10, 100]                            # GridSearchCV: every listed value
g_best = min(grid, key=cv_mse)
print("grid   best lambda:", g_best, " CV MSE:", round(cv_mse(g_best), 3))
cands = 10 ** rng.uniform(-2, 2, size=8)                  # RandomizedSearchCV with a log-uniform prior
r_best = min(cands, key=cv_mse)
print("random best lambda:", round(float(r_best), 3), " CV MSE:", round(cv_mse(r_best), 3))
```

The grid's best is λ = 1 (CV MSE 1.345); one of the 8 random log-uniform draws, λ ≈ 1.56, lands between
grid points and scores better (1.331). Random search gets more distinct values of each hyperparameter
for the same budget. Two traps the cell avoids: sample scale-type hyperparameters (λ, C, learning rate)
**log-uniformly**, and tune on CV folds, never the test set.

The same search in scikit-learn (static; importing sklearn and scipy costs seconds in the browser):

```python
from scipy.stats import loguniform            # scipy is a scikit-learn dependency
from sklearn.linear_model import Ridge
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV
grid = GridSearchCV(Ridge(), {"alpha": [0.01, 0.1, 1, 10, 100]}, cv=5,
                    scoring="neg_mean_squared_error").fit(X, y)
rs = RandomizedSearchCV(Ridge(), {"alpha": loguniform(1e-2, 1e2)}, n_iter=8, cv=5,
                        scoring="neg_mean_squared_error", random_state=0).fit(X, y)
grid.best_params_, grid.best_score_           # best_score_ is NEGATIVE MSE: sklearn always maximizes
# Halving*SearchCV is still experimental and needs an opt-in import first:
from sklearn.experimental import enable_halving_search_cv  # noqa: F401
from sklearn.model_selection import HalvingRandomSearchCV
```

Optuna, the most used tuning library, looks like this (static):

```python
import optuna
def objective(trial):
    lr = trial.suggest_float("lr", 1e-5, 1e-1, log=True)
    depth = trial.suggest_int("depth", 2, 10)
    for epoch in range(20):
        val = train_one_epoch(lr, depth)
        trial.report(val, epoch)
        if trial.should_prune():            # successive-halving style pruning
            raise optuna.TrialPruned()
    return val
study = optuna.create_study(direction="minimize", sampler=optuna.samplers.TPESampler(seed=0))
study.optimize(objective, n_trials=100)
```

## A practical order for neural nets

1. Get a model that can **overfit one batch** (proves the pipeline works).
2. Tune the **learning rate** first (log scale), with a reasonable optimizer (AdamW) and schedule.
3. Then batch size (largest that fits, re-tuning LR), then regularization (weight decay, dropout), then architecture size.
4. Use small budgets (fewer epochs, a data subset) to prune, then confirm the top few at full budget with several seeds. Differences smaller than seed-to-seed variance are noise.

## Exercise: successive halving

Given 8 configs with a known score per budget, implement successive halving: evaluate all at budget 1,
keep the top half, double the budget, until one remains. Print the surviving config name.

```python exercise id=halving
scores = {  # score(config, budget): higher is better; config "e" starts slow but wins
    "a": [0.50, 0.55, 0.56, 0.56], "b": [0.60, 0.62, 0.63, 0.63],
    "c": [0.40, 0.45, 0.47, 0.48], "d": [0.58, 0.64, 0.66, 0.67],
    "e": [0.55, 0.66, 0.72, 0.80], "f": [0.30, 0.31, 0.31, 0.31],
    "g": [0.52, 0.60, 0.61, 0.62], "h": [0.45, 0.50, 0.52, 0.53],
}
def evaluate(c, round_):
    return scores[c][round_]
# TODO: rounds 0, 1, 2: keep the top half each time
alive = list(scores)
print(alive[0])
```

```text expect id=halving
e
```
```python solution id=halving
scores = {
    "a": [0.50, 0.55, 0.56, 0.56], "b": [0.60, 0.62, 0.63, 0.63],
    "c": [0.40, 0.45, 0.47, 0.48], "d": [0.58, 0.64, 0.66, 0.67],
    "e": [0.55, 0.66, 0.72, 0.80], "f": [0.30, 0.31, 0.31, 0.31],
    "g": [0.52, 0.60, 0.61, 0.62], "h": [0.45, 0.50, 0.52, 0.53],
}
def evaluate(c, round_):
    return scores[c][round_]
alive = list(scores)
r = 0
while len(alive) > 1:
    alive = sorted(alive, key=lambda c: -evaluate(c, r))[: len(alive) // 2]
    r += 1
print(alive[0])
```

Trace: round 0 keeps b, d, e, g; round 1 keeps e (0.66), d (0.64); round 2 keeps e.

## Interview check

**Q: Why is random search better than grid search?**
> When only a few hyperparameters matter, a grid wastes trials repeating the same values of the important ones; random search tries a new value of every hyperparameter in each trial. It also scales to any budget and handles continuous, log-scaled ranges naturally.

**Q: How does Bayesian optimization work?**
> Fit a probabilistic surrogate model of validation score as a function of hyperparameters from the trials so far, then choose the next trial by maximizing an acquisition function (expected improvement, UCB) that balances exploring uncertain regions and exploiting good ones. It needs fewer trials when each is expensive, but runs sequentially.

**Q: What hyperparameter do you tune first for a neural net?**
> The learning rate, on a log scale. It has the largest effect and interacts with batch size and schedule. Then regularization and architecture.

**Q: What is Hyperband / successive halving?**
> Early-stopping-based search: give many configs a small budget, keep the top fraction, give survivors more budget, repeat. Hyperband runs several such brackets with different trade-offs between number of configs and starting budget. It saves compute but can kill slow starters.

**Q: How do you avoid overfitting the validation set during tuning?**
> Keep a final test set untouched, use CV or nested CV, limit the number of trials relative to validation size, and confirm the winner across several seeds. A tiny improvement after hundreds of trials is probably noise.

---
title: The top 20 ML interview questions, answered in depth
description: The twenty questions that come up most in ML and AI engineer interviews, each with a senior-level answer, the likely follow-up, and a pointer back to the lesson that proves it in code.
minutes: 30
objectives:
  - Answer the 20 most common ML questions with mechanism, trade-off and example
  - Anticipate the follow-up question to each
  - Back each answer with a small computation when asked
---

## Explain it like I'm 10

This page collects the twenty machine-learning questions interviewers ask most, with strong answers. Think of it as a revision sheet before a big exam, pointing back to the lessons where each idea is worked out properly.

Story: a football coach drills the moves that come up in every match. These twenty questions are the moves of nearly every ML interview: why models overfit, how gradients flow, how to measure a classifier, how to deploy safely.

A strong answer has three parts: how it works, when it breaks, and a real example. For instance: "Bias is being wrong the same way every time, like scales that always read 2 kilos heavy. You spot it when practice and test scores are both bad. I once fixed it with a bigger model."

Tiny example: training error 30% and validation 31% is a bias problem (too simple); training 1% and validation 20% is variance (memorising).

Words to know:

- **Bias / variance**: too simple, versus too sensitive to the particular training data.
- **Overfitting**: good on practice data, bad on new data.
- **Regularization**: penalties or tricks that stop memorising.
- **Precision / recall**: share of flagged items that were right, and of real ones caught.
- **Cross-validation**: rotating which data slice is the test.
- **Leakage**: answers sneaking into training data.
- **Hyperparameter**: a setting you choose rather than learn.
- **Drift**: real-world data changing after launch.

How to use this page: read the question, answer it out loud in under two minutes, then compare. A senior
answer has three parts: **the mechanism** (how it works), **the trade-off** (when it fails), and **an
example from practice**. Lesson references are `module/lesson`.

## 1. Explain the bias-variance trade-off (07/01)

Expected squared error = bias² + variance + noise. Bias: error of the average model from wrong
assumptions. Variance: sensitivity to the training sample. More capacity lowers bias and raises variance.
*Follow-up: "How do you tell which one you have?"* Compare train and validation error, then learning curves.

## 2. Your model overfits. What do you do? (07/01, 13/04)

Confirm it is real (no leakage, same distribution). Then, roughly in order of cost: more data or
augmentation, regularization (weight decay, dropout), early stopping, a simpler model, ensembling, better
features. *Follow-up: "And if more data is impossible?"* Augmentation, transfer learning from a
pretrained model, stronger priors, cross-validation to tune regularization.

## 3. L1 vs L2 regularization (07/02)

L2 shrinks smoothly, has a closed form, handles collinearity; L1 produces exact zeros because its
subgradient has constant magnitude (diamond-shaped constraint with corners on the axes). *Follow-up:
"Bayesian view?"* Gaussian prior gives L2, Laplace prior gives L1.

## 4. Explain gradient descent and its variants (04/02, 05/01, 05/02)

`θ ← θ - η∇L`. Batch: exact but slow; SGD: noisy; mini-batch: the default. Momentum smooths, RMSProp
adapts per parameter, Adam combines both with bias correction. *Follow-up: "Why does Adam need bias
correction?"* Moments start at zero, so early estimates are biased low by a factor 1 - βᵗ.

## 5. How does backpropagation work? (10/02, 10/03)

Reverse-mode autodiff: cache the forward pass, then apply the chain rule from the loss backwards,
multiplying upstream gradients by local Jacobians and summing over branches. Cost is about 2x forward;
memory holds all activations. *Follow-up: "Derive it for softmax plus cross-entropy."* See 13/02.

## 6. Vanishing and exploding gradients (10/05)

Products of per-layer Jacobians shrink or grow exponentially with depth. Fixes: ReLU family, He init,
residual connections, normalization, gradient clipping, LSTM gates. *Follow-up: "Why do residuals help?"*
The Jacobian of x + f(x) is I + f', an identity path for the gradient.

## 7. Precision vs recall, and when to prefer each (06/03)

Precision = TP/(TP+FP), recall = TP/(TP+FN). Prefer recall when misses are costly (fraud, cancer),
precision when false alarms are (spam deletion). *Follow-up: "How do you pick the threshold?"* From the
PR curve on validation data under a business constraint or expected cost.

## 8. ROC-AUC vs PR-AUC (06/04)

AUC is the probability a random positive outranks a random negative. With heavy imbalance ROC-AUC looks
great while precision is bad; PR-AUC reflects the positive class. *Follow-up: "Is a model with AUC 0.95
calibrated?"* Not necessarily: AUC is ranking only.

## 9. How do you handle imbalanced data? (06/03, 06/04)

Use the right metric (PR-AUC, recall at precision), stratified splits, class weights or focal loss,
resampling (undersample majority, oversample minority, SMOTE with care: only on training folds), threshold
tuning, and more positive data. *Follow-up: "Does resampling break calibration?"* Yes, it shifts the
prior; recalibrate or correct the probabilities.

## 10. Explain cross-validation and when it goes wrong (07/03)

k-fold averages k validation scores so every row validates once. It goes wrong with leakage (fit
preprocessing outside folds), time series (use forward chaining), grouped data (GroupKFold), and when the
tuned CV score is reported as the final estimate (use nested CV or a test set).

## 11. What is data leakage? Give examples (03/02)

Information unavailable at prediction time leaking into training: target-derived features, scaling or
feature selection on all data, random splits on time series, the same user in train and test.
*Follow-up: "How do you detect it?"* Too-good scores, a dominant feature, offline-online gaps.

## 12. Logistic regression: how it works and why cross-entropy (06/01)

Linear model of log-odds, sigmoid output, Bernoulli MLE gives cross-entropy; gradient Xᵀ(p - y)/n;
convex; no closed form. MSE would be non-convex with vanishing gradients. *Follow-up: "Separable data?"*
Weights diverge without regularization.

## 13. How does a decision tree split, and why do random forests work? (08/02, 08/03)

Greedy impurity reduction (Gini or entropy). Forests average de-correlated deep trees (bootstrap +
feature subsampling); averaging cuts variance down to ρσ². *Follow-up: "Why does feature subsampling
matter?"* It lowers ρ, the correlation floor.

## 14. Bagging vs boosting; how does gradient boosting work? (08/04)

Bagging: parallel, reduces variance. Boosting: sequential, each tree fits the negative gradient of the
loss (residuals for MSE), reduces bias, needs early stopping. *Follow-up: "What does XGBoost add?"*
Second-order steps, regularized leaves, sparsity-aware splits, systems engineering.

## 15. Explain the kernel trick / SVMs (08/05)

Maximum margin with hinge loss; only support vectors matter; replace dot products with a kernel for
non-linear boundaries. *Follow-up: "Why not on 10M rows?"* O(n²) kernel matrix.

## 16. k-means: how it works and how to choose k (09/01)

Alternate assign/update to minimize inertia; local optima, so k-means++ and restarts; choose k by elbow
or silhouette. *Follow-up: "When does it fail?"* Non-spherical clusters, different densities, outliers.

## 17. PCA: what it does and when not to use it (09/02)

Eigenvectors of the covariance (via SVD) are directions of max variance; project onto the top k.
Standardize first; linear only; components are not features. *Follow-up: "PCA vs t-SNE?"*

## 18. Batch norm vs layer norm, and dropout (10/06, 07/03)

BN normalizes per feature across the batch with running stats for eval; LN per example across features,
batch independent, used in transformers. Dropout zeroes units with scaling 1/(1-p) in train only.
*Follow-up: "Model good in train mode, bad in eval mode?"* BN running statistics.

## 19. Explain embeddings and word2vec (11/03)

Dense learned vectors; skip-gram with negative sampling pushes co-occurring words together; static vs
contextual. *Follow-up: "How is an embedding layer implemented?"* A lookup table equal to one-hot times a
matrix, with sparse gradients.

## 20. How would you deploy and monitor a model? (12/02)

Save model plus preprocessing with versions, choose batch or online serving, roll out via shadow then
canary, monitor latency, input and prediction drift (PSI), and the business metric; retrain on drift or
schedule; keep rollback. *Follow-up: "What breaks most often?"* Train/serve skew and silent data changes.

## Practise: answer with a number

Interviewers love "show me". This cell computes the evidence for several answers above in one go.

```python run
import numpy as np
rng = np.random.default_rng(0)
# Q8: ROC-AUC stays high on imbalanced data while precision is poor
neg, pos = rng.normal(0, 1, 10000), rng.normal(2, 1, 20)
s = np.r_[neg, pos]; y = np.r_[np.zeros(10000), np.ones(20)]
pairs_auc = np.mean(pos[:, None] > neg[None, :])
flag = s > 1.5
print("Q8  AUC:", round(float(pairs_auc), 3), " precision at threshold 1.5:", round(float(y[flag].mean()), 3))
# Q4: Adam's first step is about lr * sign(g), whatever the gradient scale
for g in [1e-4, 1.0, 1e4]:
    m, v = 0.1 * g, 0.001 * g * g
    print(f"Q4  g={g:g}: first Adam step / lr = {(m / 0.1) / np.sqrt(v / 0.001):.3f}")
# Q13: variance of an average of correlated trees
print("Q13 variance floor with rho=0.3, B=500:", round(0.3 + 0.7 / 500, 4))
```

## Exercise: match the remedy

For each symptom print `bias` or `variance`.

```python exercise id=remedy
symptoms = [
    "train error 30%, validation error 31%",
    "train error 1%, validation error 20%",
    "adding training data keeps closing the train/validation gap",
    "a bigger model lowers both train and validation error",
]
# TODO
for s in symptoms:
    print("")
```

```text expect id=remedy
bias
variance
variance
bias
```
```python solution id=remedy
symptoms = [
    "train error 30%, validation error 31%",
    "train error 1%, validation error 20%",
    "adding training data keeps closing the train/validation gap",
    "a bigger model lowers both train and validation error",
]
answers = ["bias", "variance", "variance", "bias"]
for a in answers:
    print(a)
```

## Interview check

**Q: In one sentence, what is the difference between a parameter and a hyperparameter?**
> Parameters are learned by the optimizer from training data (weights); hyperparameters are chosen before training and tuned on validation data (learning rate, depth, regularization strength).

**Q: What is the single most common cause of an ML model failing in production?**
> Data problems rather than algorithms: train/serve skew, drift, leakage that inflated offline metrics, or labels that do not match the real objective.

**Q: How do you explain a model's prediction to a stakeholder?**
> Global: permutation importance, partial dependence. Local: SHAP values or counterfactuals for one prediction. Prefer an interpretable model when the stakes demand it, and validate explanations against domain knowledge.

**Q: How do you compare two models fairly?**
> Same splits (or the same CV folds), the same metric tied to the business goal, several seeds, confidence intervals or a paired test, and the same tuning budget for both. Then an online A/B test.

**Q: What is the first thing you do with a new dataset?**
> Look at it: shapes, types, missing values, label distribution, duplicates, leakage candidates and time ranges; decide the split strategy; build a trivial baseline before any model.

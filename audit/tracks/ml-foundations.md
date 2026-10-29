# ML foundations track: audit report

Auditor: independent audit-and-fill loop, 2026-10-27/28. Track: `content/ml-foundations/` (now 48 lessons, 77 exercises).
Final verify: `48 lessons, 77 exercises, 77 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Score table

The checklist is `audit/topics/ml-foundations.md`. It has the author's 43 core items, 18 senior items, 20
top questions and 20 hands-on tasks, plus the 11 auditor additions (3 core, 5 senior, 3 hands-on).

| Round | Core (46) | Senior (23) | Top-20 (20) | Hands-on (23) |
|---|---|---|---|---|
| 0: before the audit (author's self-grade; the additions did not exist yet) | 43 C / 3 M = 93.5% | 18 C / 5 M = 78.3% (self-reported) | 20 C = 100% (self-reported) | 20 C / 3 M = 87.0% |
| 1: independent full read, after the speed rewrites and the A1-A11 fills | 45 C / 1 P = 97.8% | 18 C / 5 P = 78.3% | 20 C = 100% | 22 C / 1 P = 95.7% |
| 2: after the round-2 fills, re-graded | **46 C = 100%** | **23 C = 100%** | **20 C = 100%** | **23 C = 100%** |

Percent = Covered / total. Partial counts as not covered.

Round-1 Partials:
- core A3: hierarchical clustering was one sentence;
- senior 3: the linear scaling rule was stated without reasoning;
- senior 4: MAP vs MLE was stated but not derived;
- senior 7: double descent was one paragraph;
- senior 10: ANN indexes were only named;
- senior 17: parallelism was one-line bullets;
- hands-on 15: the "mini-batch" exercise was actually full-batch.

Senior 5 (nested CV) was graded Covered but borderline, so it was strengthened too.

## Per-item grades (final)

Evidence is `module/lesson "section"`. Every passage was read in full in round 1, modules 01-07 by one
reader and 08-13 by another, and the changed passages were read again in round 2.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1-3 | AI/ML/DL, kinds of learning, workflow | Covered | 01/01 "A model is just a function with knobs"; 01/02; 01/03 "A full pipeline" |
| 4-7 | Linear algebra, calculus/gradcheck, probability/Bayes, entropy/CE/KL/MLE | Covered | 02/01-02/04 |
| 8-9 | Splits; leakage and scaling | Covered | 03/01 "Choosing how to split"; 03/02 "Leakage", "Normalization" |
| 10-12 | Normal equation/R², GD stability, losses | Covered | 04/01; 04/02 "The learning rate"; 04/03 |
| 13-15 | SGD variants, Adam/AdamW, schedules/clipping | Covered | 05/01-05/03 |
| 16-19 | Logistic, softmax, P/R/F1, ROC/PR/calibration | Covered | 06/01-06/04 (isotonic PAV and average precision implemented) |
| 20-23 | Bias-variance, L1/L2, CV/early stopping/dropout, tuning | Covered | 07/01-07/04 |
| 24-29 | k-NN, trees, RF, boosting, SVM, NB | Covered | 08/01 "The algorithm"; 08/02 "Overfitting and pruning"; 08/03 "Random forest"; 08/04; 08/05 "The kernel trick"; 08/06 |
| 30-31 | k-means, PCA | Covered | 09/01; 09/02 |
| 32-37 | Neurons, backprop, autograd, MLP, init, norms | Covered | 10/01-10/06 |
| 38 | CNNs | Covered | 11/01 "Training a tiny CNN in numpy" |
| 39 | RNN/LSTM | Covered | 11/02 "Training an RNN and an LSTM with full BPTT" |
| 40-43 | word2vec, training loop, serving, GPU basics | Covered | 11/03; 12/01; 12/02; 12/03 |
| A1 | Regression metrics | Covered | 04/03 "Regression metrics" |
| A2 | Imbalanced data | Covered | 06/03 "Imbalanced classes" |
| A3 | GMM/EM, hierarchical clustering | Covered (round 2) | 09/01 "Gaussian mixtures and EM" plus the agglomerative cell |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Condition number, 2/λ_max | Covered | 03/02 cell 2; 04/02 |
| 2 | Adam bias correction, AdamW | Covered | 05/02 |
| 3 | Linear scaling rule, gradient accumulation | Covered (round 2) | 05/01 "The linear scaling rule and its limits" |
| 4 | MAP vs MLE | Covered (round 2) | 07/02 "The Bayesian view" (derivation) |
| 5 | Nested, time and group CV | Covered | 07/03 splitters plus "Nested CV, demonstrated" |
| 6 | Search strategies, halving | Covered | 07/04 |
| 7 | Double descent | Covered (round 2) | 07/01 minimum-norm least-squares demo |
| 8 | Permutation vs impurity importance | Covered | 08/03 "Feature importance done right" |
| 9 | XGBoost/LightGBM/CatBoost | Covered | 08/04 Newton-gain cell and library section |
| 10 | Curse of dimensionality, ANN | Covered (round 2) | 08/01 "Approximate nearest neighbours" |
| 11 | Calibration, ECE, Brier | Covered | 06/04 |
| 12-13 | Residuals; pre/post-norm, RMSNorm | Covered | 10/05; 10/06 |
| 14-16 | Exact resume; serialization security; PSI and rollout | Covered | 12/01; 12/02 |
| 17 | FLOPs/memory, precision, parallelism | Covered (round 2) | 12/03 "Parallelism" (all-reduce, ZeRO 1/2/3, pipeline bubble, Megatron TP) |
| 18 | Fraud design, cost thresholds | Covered | 13/04 |
| A4 | A/B testing | Covered | 12/04 (new lesson) |
| A5 | Drift types, training-serving skew | Covered | 12/02 drift table |
| A6 | SHAP/PDP | Covered | 08/03 "Explaining single predictions" |
| A7 | ANN internals | Covered | 08/01 (IVF demo, PQ, HNSW knobs) |
| A8 | Histogram/Newton GBDT | Covered | 08/04 |

### Top-20 questions
All 20 are Covered:

| # | Lesson | # | Lesson |
|---|---|---|---|
| Q1 | 07/01 | Q11 | 03/02 |
| Q2 | 13/04 | Q12 | 06/01 |
| Q3 | 07/02 | Q13 | 08/02-03 |
| Q4 | 05/01-02 | Q14 | 08/04 |
| Q5 | 10/02, 13/02 | Q15 | 08/05 |
| Q6 | 10/05 | Q16 | 09/01 |
| Q7 | 06/03 | Q17 | 09/02 |
| Q8 | 06/04 | Q18 | 10/06, 07/03 |
| Q9 | 06/03, 13/01 | Q19 | 11/03 |
| Q10 | 07/03 | Q20 | 12/02, 12/04 |

### Hands-on
- Tasks 1-20 are Covered by the exercises named in the checklist.
- Task 15 became a real mini-batch exercise in round 2 (`trainstep`, 280 updates).
- A9 is covered by `convgrad` plus the CNN training cell, A10 by `cellgrad` plus the BPTT cell, and A11
  by `ztest` and `samplesize`.

## Cell speed work
Importing sklearn costs 6-13 s on CPython here. Before the audit, 25 run cells imported it and took 6-39 s
each; the 08/04 boosting cell took 39 s. All of them were rewritten in numpy, and the real scikit-learn
code is kept in static fences, annotated with its output. Rewritten cells:
- 03/01 x2, 03/02, 04/01, 06/01, 06/02, 06/03 x2, 06/04 x3;
- 07/02, 07/03, 07/04 (which also imported scipy, not an allowed import);
- 08/01, 08/02, 08/03 x2 (vectorized CART in a setup cell), 08/04 (histogram/Newton GBDT), 08/05
  (dual coordinate ascent kernel SVM), 08/06;
- 09/01, 09/02, 12/02.

The one deliberate exception is 01/03 "A full pipeline", the only live scikit-learn cell (about 7 s). Its
lesson is about Pipeline and DummyClassifier. Every other cell takes at most about 2.6 s of wall time,
including process start, and most take under 1 s.

## Fact corrections
1. 09/01: since scikit-learn 1.4, `KMeans(n_init="auto")` runs only one k-means++ initialization (10 with `init="random"`); the lesson implied several by default.
2. 07/04: removed the "scipy.stats is available here" claim (scipy is not allowed). `HalvingRandomSearchCV` needs `from sklearn.experimental import enable_halving_search_cv` before it can be imported.
3. 12/03: the fp8 range was "tiny". It is now E4M3 ±448 and E5M2 ±57344 (about the range of fp16).
4. 08/04: HGB and LightGBM default to 255 bins (HGB adds one for missing values); XGBoost's `max_bin` is 256.
5. 01/01 and 12/02: TorchScript is marked deprecated in favour of `torch.export`; TorchServe is marked as in limited maintenance.
6. 08/02: depth 2 does not "solve" XOR. It reaches 0.880; depth 4 reaches 0.970.
7. 06/04: the pair count in the prose is 20 of 24, not 25 of 30.
8. 09/01 `lloyd` exercise: the point at (3,4) was exactly equidistant from both centroids, so the answer depended on a tie-break. It was moved to (2.9,4), and the new expect was worked out by hand.
9. 09/01 GMM prose: it now states the fitted means (-2.049/1.357) instead of claiming exact recovery.

No `expect` block encoded wrong behaviour. 63 exercises were worked by hand from the math: 30 in modules
01-07, 24 in modules 08-13, and 9 new or changed ones. The new or changed ones are convgrad, cellgrad,
ztest, samplesize, lloyd, trainstep, auc, boot and laplace.

## Example cells vs prose
Every cell in a changed lesson was run with `python -I`, with the setup cell prepended. In round 1 the
readers also ran 37 cells in modules 01-07 and all 50 in modules 08-13. Mismatches found and fixed:
- the 08/02 depth-2 claim;
- a tie in the new hierarchical cell;
- the 08/03 OOB-vs-test gap, now explained (300 rows, about 9 trees per OOB vote).

## Checklist additions
The checklist now has A1-A11 under "## Auditor additions":
- regression metrics;
- imbalanced data;
- GMM/EM and hierarchical clustering;
- A/B testing (new lesson 12/04);
- drift types and training-serving skew;
- SHAP/PDP;
- ANN internals;
- histogram/Newton GBDT;
- a trained numpy CNN;
- an RNN and an LSTM trained with BPTT;
- A/B exercises.


## Follow-up fact checks (2026-10-29)
- Added two more current, independent interview-question sources to audit/topics/ml-foundations.md: DataCamp (updated 2026-01-28) and GeeksforGeeks (updated 2026-07-18). Re-checked the checklist. Multicollinearity and VIF (asked in GfG Q33-34, and implied by the linear-regression assumptions questions in both) were missing. Added them as checklist item A12 and in 04-linear-regression/01-closed-form.md: a VIF run cell, exercise `vif2` and an interview question. Sources: https://www.datacamp.com/blog/top-machine-learning-interview-questions , https://www.geeksforgeeks.org/machine-learning/machine-learning-interview-questions/

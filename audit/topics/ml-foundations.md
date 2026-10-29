# ML foundations track (AI 1: Machine learning from scratch): topic checklist (acceptance test)

Sources consulted:
- scikit-learn user guide and API reference: linear models, LogisticRegression (L2 by default, C inverse strength), Lasso objective, model selection and splitters, calibration, ensembles and HistGradientBoosting, permutation importance (https://scikit-learn.org/stable/user_guide.html)
- PyTorch documentation: torch.optim (SGD momentum form, Adam, AdamW default weight_decay=0.01), lr_scheduler, torch.amp autocast and GradScaler, nn.init, nn.RMSNorm, torch.load weights_only, DistributedDataParallel (https://docs.pytorch.org/docs/stable/optim.html, https://docs.pytorch.org/docs/2.3/generated/torch.optim.AdamW.html)
- Andrej Karpathy, micrograd (scalar autograd engine design) (https://github.com/karpathy/micrograd)
- Goodfellow, Bengio, Courville, Deep Learning (MLE, regularization, optimization chapters) (https://www.deeplearningbook.org/)
- InterviewPal, "25 Machine Learning Interview Questions for 2026" (https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them)
- Educative, "Machine learning interview questions asked at top tech companies" (https://www.educative.io/blog/machine-learning-interview-questions-asked-at-top-tech-companies)
- AskPython, "50 Machine Learning Interview Questions You Must Know in 2026" (https://www.askpython.com/python/machine-learning-interview-questions)
- Codegnan, "Machine Learning Interview Questions and Answers: The Complete 2026 Guide" (https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/)
- DataCamp, "Top 35+ Machine Learning Interview Questions" (updated 2026-01-28) (https://www.datacamp.com/blog/top-machine-learning-interview-questions)
- GeeksforGeeks, "Machine Learning Interview Questions and Answers" (updated 2026-07-18) (https://www.geeksforgeeks.org/machine-learning/machine-learning-interview-questions/)
- Papers referenced in lessons: Kingma and Ba (Adam), Loshchilov and Hutter (AdamW), He et al. 2015 (He init), Glorot and Bengio 2010, Ioffe and Szegedy (BatchNorm), Ba et al. (LayerNorm), Mikolov et al. 2013 (word2vec), Bergstra and Bengio 2012 (random search), Hochreiter and Schmidhuber (LSTM)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/ml-foundations/<module>/<lesson>` abbreviated as module/lesson.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What AI, ML and deep learning are; model as a parameterized function | 01/01 | Covered |
| 2 | Kinds of learning: supervised, unsupervised, self-supervised, RL | 01/02 | Covered |
| 3 | The ML workflow, baselines, pipelines | 01/03 | Covered |
| 4 | Vectors, matrices, dot products, norms, broadcasting | 02/01 | Covered |
| 5 | Derivatives, chain rule, gradients, gradient checking | 02/02 | Covered |
| 6 | Probability, expectation/variance, distributions, Bayes' rule | 02/03 | Covered |
| 7 | Entropy, cross-entropy, KL divergence, MLE | 02/04 | Covered |
| 8 | Features and encodings; train/validation/test splits (stratified, time, group) | 03/01 | Covered |
| 9 | Data leakage; normalization and why it speeds up GD | 03/02 | Covered |
| 10 | Linear regression: normal equation, R² | 04/01 | Covered |
| 11 | Linear regression by gradient descent; learning rate stability | 04/02 | Covered |
| 12 | Loss functions: MSE, MAE, Huber, BCE, CE, hinge; stable log-loss | 04/03 | Covered |
| 13 | Batch, stochastic and mini-batch gradient descent | 05/01 | Covered |
| 14 | Momentum, RMSProp, Adam (implemented), AdamW | 05/02 | Covered |
| 15 | Learning-rate schedules, warmup, gradient clipping | 05/03 | Covered |
| 16 | Logistic regression from scratch | 06/01 | Covered |
| 17 | Softmax, stable softmax, softmax regression, temperature | 06/02 | Covered |
| 18 | Confusion matrix, precision, recall, F1, macro/micro | 06/03 | Covered |
| 19 | ROC-AUC, PR-AUC, calibration | 06/04 | Covered |
| 20 | Bias-variance, over/underfitting, learning curves | 07/01 | Covered |
| 21 | L1/L2 regularization | 07/02 | Covered |
| 22 | Cross-validation, early stopping, dropout | 07/03 | Covered |
| 23 | Hyperparameter tuning | 07/04 | Covered |
| 24 | k-NN | 08/01 | Covered |
| 25 | Decision trees and information gain | 08/02 | Covered |
| 26 | Random forests | 08/03 | Covered |
| 27 | Gradient boosting | 08/04 | Covered |
| 28 | SVM intuition and kernels | 08/05 | Covered |
| 29 | Naive Bayes | 08/06 | Covered |
| 30 | k-means | 09/01 | Covered |
| 31 | PCA | 09/02 | Covered |
| 32 | Neurons, activations, forward pass | 10/01 | Covered |
| 33 | Backpropagation derived and implemented | 10/02 | Covered |
| 34 | Tiny autograd engine (micrograd-style) | 10/03 | Covered |
| 35 | Training an MLP on a toy problem | 10/04 | Covered |
| 36 | Initialization (Xavier/He), vanishing/exploding gradients | 10/05 | Covered |
| 37 | Batch norm, layer norm | 10/06 | Covered |
| 38 | CNNs with a small implementation | 11/01 | Covered |
| 39 | RNNs/LSTMs with a small implementation | 11/02 | Covered |
| 40 | Embeddings, word2vec skip-gram trained in numpy | 11/03 | Covered |
| 41 | Training loop end to end: data loader, epochs, checkpointing, logging, experiment tracking | 12/01 | Covered |
| 42 | Saving and serving a model | 12/02 | Covered |
| 43 | GPU/compute basics | 12/03 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Condition number, curvature and the GD stability limit 2/λ_max | 03/02, 04/02 | Covered |
| 2 | Adam bias correction; why adaptive methods need schedules; Adam vs AdamW decoupling | 05/02 | Covered |
| 3 | Linear scaling rule, gradient accumulation | 05/01, 05/03 | Covered |
| 4 | MAP vs MLE, priors as regularizers | 02/04, 07/02 | Covered |
| 5 | Nested CV, time-series and group CV | 07/03 | Covered |
| 6 | Random vs grid vs Bayesian search, successive halving/Hyperband | 07/04 | Covered |
| 7 | Double descent | 07/01 | Covered |
| 8 | Permutation vs impurity importance | 08/03 | Covered |
| 9 | XGBoost/LightGBM/CatBoost differences | 08/04 | Covered |
| 10 | Curse of dimensionality; approximate nearest neighbours | 08/01 | Covered |
| 11 | Calibration methods (Platt, isotonic, temperature), ECE, Brier | 06/04 | Covered |
| 12 | Residual connections and gradient flow | 10/05 | Covered |
| 13 | Pre-norm vs post-norm, RMSNorm | 10/06 | Covered |
| 14 | Exact resume: optimizer and RNG state in checkpoints | 12/01 | Covered |
| 15 | Serialization security (pickle RCE, safetensors, weights_only) | 12/02 | Covered |
| 16 | Drift monitoring (PSI), shadow/canary rollout | 12/02 | Covered |
| 17 | FLOPs (6ND) and memory (16 bytes/param) arithmetic; mixed precision; DDP/FSDP/tensor/pipeline parallelism | 12/03 | Covered |
| 18 | ML system design (fraud detection) and cost-based thresholds | 13/04 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | Explain the bias-variance trade-off | https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them | 07/01, 13/01 |
| 2 | Your model overfits: what do you do? | https://www.educative.io/blog/machine-learning-interview-questions-asked-at-top-tech-companies | 13/04 |
| 3 | L1 vs L2 regularization | https://www.askpython.com/python/machine-learning-interview-questions | 07/02 |
| 4 | Explain gradient descent and its variants; Adam | https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/ | 05/01, 05/02 |
| 5 | How does backpropagation work? | https://www.askpython.com/python/machine-learning-interview-questions | 10/02, 13/02 |
| 6 | Vanishing/exploding gradients | https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/ | 10/05 |
| 7 | Precision vs recall | https://www.educative.io/blog/machine-learning-interview-questions-asked-at-top-tech-companies | 06/03 |
| 8 | ROC-AUC vs PR-AUC | https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them | 06/04 |
| 9 | Handling imbalanced data | https://www.educative.io/blog/machine-learning-interview-questions-asked-at-top-tech-companies | 13/01, 06/03 |
| 10 | Cross-validation | https://www.askpython.com/python/machine-learning-interview-questions | 07/03 |
| 11 | Data leakage | https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them | 03/02 |
| 12 | Logistic regression and cross-entropy | https://www.askpython.com/python/machine-learning-interview-questions | 06/01 |
| 13 | Decision trees and random forests | https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/ | 08/02, 08/03 |
| 14 | Bagging vs boosting | https://www.educative.io/blog/machine-learning-interview-questions-asked-at-top-tech-companies | 08/04 |
| 15 | SVMs and the kernel trick | https://www.askpython.com/python/machine-learning-interview-questions | 08/05 |
| 16 | k-means and choosing k | https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/ | 09/01 |
| 17 | PCA | https://www.askpython.com/python/machine-learning-interview-questions | 09/02 |
| 18 | Batch norm vs layer norm, dropout | https://codegnan.com/blogs/machine-learning-interview-questions-and-answers/ | 10/06, 07/03 |
| 19 | Embeddings / word2vec | https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them | 11/03 |
| 20 | Deploying and monitoring a model | https://blog.interviewpal.com/25-machine-learning-interview-questions-for-2026-and-how-senior-candidates-actually-answer-them | 12/02 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Gradient-check an analytic gradient | 02/02 (exercise gradcheck) |
| 2 | Cross-entropy and KL by hand | 02/04 (batchce, kl) |
| 3 | Leak-free preprocessing; scale with train statistics | 03/02 (scale) |
| 4 | Normal equation and gradient descent for linear regression | 04/01, 04/02 (normaleq, gd) |
| 5 | Implement momentum and an Adam step | 05/02 (momentum, adamstep) |
| 6 | Warmup + decay schedule | 05/03 (warmlin) |
| 7 | Logistic and softmax gradients; stable softmax | 06/01, 06/02 (lrgrad, softmax, smgrad) |
| 8 | Metrics from scratch: P/R/F1, macro/micro, AUC, Brier | 06/03, 06/04 |
| 9 | Soft thresholding, ridge closed form | 07/02 (soft, ridge) |
| 10 | k-fold indices, early stopping logic, successive halving | 07/03, 07/04 |
| 11 | k-NN regression, Gini split, bagging variance, a boosting round, hinge loss, Laplace smoothing | 08/01 to 08/06 |
| 12 | Lloyd iteration, silhouette, PCA via SVD | 09/01, 09/02 |
| 13 | MLP forward pass; backprop through linear and tanh | 10/01, 10/02 |
| 14 | Extend the autograd engine (sigmoid, reused nodes) | 10/03 |
| 15 | Train an MLP with mini-batches and Adam | 10/04 (trainstep) |
| 16 | Init std, layer norm, norm axes | 10/05, 10/06 |
| 17 | Convolution and CNN shape arithmetic; RNN step and LSTM params; embedding lookup and SGNS loss | 11/01 to 11/03 |
| 18 | DataLoader with drop_last; checkpoint contents; exact resume | 12/01 |
| 19 | Self-contained model artifact; memory and FLOPs budgets | 12/02, 12/03 |
| 20 | Softmax Jacobian and two-layer backprop at the whiteboard; cost-based thresholds | 13/02, 13/04 |

Local PyTorch scripts (static for the app): `workbench/ai-lab/ml-foundations/` (linear regression three
ways; MLP training with AdamW, cosine schedule, clipping, early stopping and atomic checkpoint/resume).

## Auditor additions

Added by the independent audit (2026-10-28), after checking the checklist against:

- InterviewKickstart, "Senior Machine Learning Engineer Interview Questions" (https://interviewkickstart.com/blogs/interview-questions/senior-machine-learning-engineer-interview-questions): A/B testing, power, peeking; drift; class weighting and SMOTE; regression metrics; explainability; hierarchical clustering.
- InterviewPal 2026 and Codegnan 2026 (already listed above): imbalance, deployment and monitoring.
- scikit-learn user guide (https://scikit-learn.org/stable/user_guide.html): GaussianMixture, AgglomerativeClustering, permutation importance and partial dependence, `class_weight="balanced"`, the KMeans `n_init="auto"` default.

| # | Kind | Item | Lesson | Status |
|---|---|---|---|---|
| A1 | Core | Regression metrics: MAE, MSE, RMSE, R², MAPE caveats | 04/03 "Regression metrics" | Covered |
| A2 | Core | Imbalanced data: class weights, threshold moving, resampling/SMOTE on training folds only | 06/03 "Imbalanced classes" | Covered |
| A3 | Core | Gaussian mixtures and EM; hierarchical clustering and linkages | 09/01 "Gaussian mixtures and EM", hierarchical cell | Covered |
| A4 | Senior | A/B testing: z-test, p-value meaning, power and sample size, peeking, multiple testing, SRM, CUPED, interleaving | 12/04 (new lesson) | Covered |
| A5 | Senior | Data vs prior vs concept drift; training-serving skew | 12/02 "Rollout and monitoring" | Covered |
| A6 | Senior | Local explanations: Shapley/SHAP (efficiency, TreeSHAP), partial dependence, caveats | 08/03 "Explaining single predictions" | Covered |
| A7 | Senior | ANN index internals: IVF/nprobe, PQ, HNSW knobs (M, efSearch) | 08/01 "Approximate nearest neighbours" | Covered |
| A8 | Senior | Histogram binning and Newton (G/H) split gain in modern GBDTs | 08/04 boosting cell | Covered |
| A9 | Hands-on | Train a numpy CNN with conv backprop (im2col); kernel-gradient exercise | 11/01 (convgrad) | Covered |
| A10 | Hands-on | Train an RNN and an LSTM with hand-written BPTT; cell-state gradient exercise | 11/02 (cellgrad) | Covered |
| A11 | Hands-on | Two-proportion z-test and sample-size exercises | 12/04 (ztest, samplesize) | Covered |
| A12 | Core | Multicollinearity and VIF (GfG Q33-34; DataCamp and GfG linear-regression assumptions) | 04/01 "Multicollinearity and the variance inflation factor" (vif2) | Covered |

Strengthened existing items:
- Senior 3 now has the derivation and limits of the linear scaling rule (05/01).
- Senior 4 now has the MAP = ridge (λ = σ²/τ²) and Laplace = lasso derivation (07/02).
- Senior 7 now has a runnable double-descent demo (07/01).
- Senior 5 now has a runnable nested-CV demo (07/03).
- Senior 17 now covers all-reduce cost, ZeRO stages and the pipeline bubble (12/03).
- Hands-on 15 is now a genuine mini-batch exercise (10/04).

## Follow-up re-check (2026-10-29)

Re-checked against DataCamp (2026-01-28) and GeeksforGeeks (2026-07-18). Both list the following topics, which
were already covered: semi-supervised learning (01/02), parametric vs non-parametric models (08/01), drift (12/02),
time-series CV (07/03), choosing thresholds (13/04), dimensionality reduction and t-SNE (09/02), Type I/II errors
(06/03), SMOTE (06/03), missing values and outliers (03/x), DBSCAN and k-means++ (09/01), generative vs
discriminative (08/06). Added A12, multicollinearity and VIF. Left out as outside this track: RL on-/off-policy,
LLM and CV-specific questions (covered by other tracks or out of scope), association rules, HMMs and ARIMA.

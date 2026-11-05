# Mathematics for ML and AI track (`math-for-ai`): topic checklist (acceptance test)

Sources consulted:
- Deisenroth, Faisal, Ong, *Mathematics for Machine Learning* (Cambridge UP), linear algebra, analytic geometry, matrix decompositions, vector calculus, probability, optimization, PCA, GMMs, SVMs (https://mml-book.github.io/)
- Goodfellow, Bengio, Courville, *Deep Learning*, ch. 2 (linear algebra), 3 (probability and information theory), 4 (numerical computation), 5 (ML basics) (https://www.deeplearningbook.org/)
- Petersen and Pedersen, *The Matrix Cookbook* (matrix derivatives, trace and log-det identities) (https://www.math.uwaterloo.ca/~hwolkowi/matrixcookbook.pdf)
- Stanford CS229 lecture notes: linear algebra review, probability review, convex optimization, GLMs, kernels, GPs, RL (https://cs229.stanford.edu/)
- Boyd and Vandenberghe, *Convex Optimization* (convexity, duality, KKT) (https://web.stanford.edu/~boyd/cvxbook/)
- Song et al., "Score-Based Generative Modeling through SDEs" and Ho et al., "DDPM"; Kingma and Welling, "Auto-Encoding Variational Bayes"; Hoffmann et al., "Training Compute-Optimal LLMs"; Schulman et al., "PPO"; Rafailov et al., "DPO"
- Devinterview, linear algebra interview questions (https://github.com/Devinterview-io/linear-algebra-interview-questions)
- Dingran, quantitative / ML interview preparation guide (https://dingran.github.io/PP)
- Dataford, ML maths conceptual interview questions (https://dataford.io/questions/answer-conceptual-questions-on-deep-learning-linear-algebra-and-probability)
- Blind / Reddit r/datascience threads on maths topics asked in DS/MLE interviews (scope check)

Complements, does not repeat: `ml-foundations/02-math` (quick tour), `ml-foundations` PCA, optimizers, backprop, autograd; `llm-internals` attention, scaling laws, numerics. Lessons link to those.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Functions, linear vs affine, composition, inverse, monotonic transforms | 01/01 | Covered |
| 2 | Exponents, logarithms, change of base, bits vs nats, log space | 01/02 | Covered |
| 3 | Sigma/Pi notation, geometric series, sets, argmax, indicators | 01/03 | Covered |
| 4 | Vectors, norms (L1/L2/Linf), dot product, Cauchy-Schwarz, cosine | 02/01 | Covered |
| 5 | Matrices as linear maps, four views of matmul, FLOPs | 02/02 | Covered |
| 6 | Span, basis, independence, rank, null space, rank-nullity | 02/03 | Covered |
| 7 | Determinants, inverses, LU, solve vs inv | 03/01 | Covered |
| 8 | Eigenvalues/eigenvectors, spectral theorem, power iteration | 03/02 | Covered |
| 9 | Positive (semi)definite matrices, quadratic forms, Cholesky | 03/03 | Covered |
| 10 | Projections, least squares, normal equations, QR, pseudo-inverse | 03/04 | Covered |
| 11 | SVD, low-rank approximation (Eckart-Young), matrix norms | 04/01 | Covered |
| 12 | PCA derived (max variance, min reconstruction, SVD) | 04/02 | Covered |
| 13 | Tensors, broadcasting, einsum, reshape vs transpose | 04/03 | Covered |
| 14 | Limits, derivatives, rules, finite differences | 05/01 | Covered |
| 15 | Partial derivatives, gradients, directional derivatives | 05/02 | Covered |
| 16 | Jacobian, Hessian, second-derivative test, HVPs | 05/03 | Covered |
| 17 | Chain rule (multivariable), Taylor series | 05/04 | Covered |
| 18 | Integrals, FTC, Monte Carlo, expectations as integrals | 05/05 | Covered |
| 19 | Matrix calculus identities for backprop | 06/01 | Covered |
| 20 | Autodiff forward (dual numbers) and reverse (tape) | 06/02 | Covered |
| 21 | Probability axioms, conditional probability, independence, Bayes | 07/01 | Covered |
| 22 | Random variables and distributions (PMF/PDF/CDF, Gaussian conditioning) | 07/02 | Covered |
| 23 | Expectation, variance, covariance, Jensen | 07/03 | Covered |
| 24 | LLN, CLT, concentration inequalities | 07/04 | Covered |
| 25 | MLE and MAP | 08/01 | Covered |
| 26 | Conjugate priors, posterior predictive | 08/02 | Covered |
| 27 | Sampling, importance sampling, MCMC (MH, Gibbs) | 08/03 | Covered |
| 28 | Estimators, bias-variance | 09/01 | Covered |
| 29 | Hypothesis tests, p-values, CIs, multiple comparisons | 09/02 | Covered |
| 30 | Bootstrap and A/B testing | 09/03 | Covered |
| 31 | Convexity | 10/01 | Covered |
| 32 | GD, SGD, momentum, Adam (with convergence maths) | 10/02 | Covered |
| 33 | Entropy, cross-entropy, KL, mutual information | 11/01 | Covered |
| 34 | Floating point, overflow/underflow, log-sum-exp | 11/02 | Covered |

## Senior / advanced topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Newton, quasi-Newton (BFGS/L-BFGS), Gauss-Newton, natural gradient | 10/03 | Covered |
| 2 | Lagrange multipliers, KKT, duality, projected GD, SVM dual | 10/04 | Covered |
| 3 | Conditioning, backward stability, preconditioning | 11/03 | Covered |
| 4 | Mixed precision (fp16/bf16/fp8), loss scaling, Kahan/Welford | 11/02 | Covered |
| 5 | Graph theory: Laplacian, PageRank, spectral clustering, GCN | 12/01 | Covered |
| 6 | Fourier transform, FFT, convolution theorem, RoPE as rotation | 12/02 | Covered |
| 7 | Kernels, kernel trick, Mercer, kernel ridge | 12/03 | Covered |
| 8 | Gaussian processes, marginal likelihood | 12/03 | Covered |
| 9 | Variational inference, ELBO, reparameterisation, score-function estimator | 12/04 | Covered |
| 10 | Score functions, Langevin, DDPM, SDE / probability-flow ODE | 13/01 | Covered |
| 11 | Attention maths (sqrt d, kernel smoother, cost) | 13/02 | Covered |
| 12 | Scaling-law fitting, 6ND, compute-optimal allocation | 13/02 | Covered |
| 13 | MDPs, Bellman, value iteration, Q-learning, policy gradient, PPO, KL-regularised optimum | 13/03 | Covered |
| 14 | Causal inference: potential outcomes, backdoor, IPW, Simpson | 13/04 | Covered |
| 15 | Game theory: minimax, Nash, GAN optimum, gradient-play cycling | 13/04 | Covered |
| 16 | Fisher information, consistency, efficiency of MLE | 08/01, 10/03 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | What is an eigenvector; where in ML? | 03/02, 14/01 | Covered |
| 2 | SVD and its relation to PCA | 04/01, 04/02 | Covered |
| 3 | Derive normal equations; why not invert X^T X | 03/04, 14/02 | Covered |
| 4 | Positive-definite matrices and why they matter | 03/03 | Covered |
| 5 | Backprop for a linear layer | 06/01 | Covered |
| 6 | Forward vs reverse autodiff | 06/02 | Covered |
| 7 | Why the gradient is steepest ascent | 05/02 | Covered |
| 8 | Bayes' rule with base rates | 07/01 | Covered |
| 9 | MLE vs MAP, losses as NLLs, regularisers as priors | 08/01 | Covered |
| 10 | CLT and why it matters | 07/04 | Covered |
| 11 | Bias-variance decomposition | 09/01, 14/02 | Covered |
| 12 | p-value and confidence interval interpretation | 09/02 | Covered |
| 13 | Is the NN loss convex; does it matter | 10/01 | Covered |
| 14 | Learning-rate bound 2/lambda_max | 10/02 | Covered |
| 15 | Adam, bias correction, AdamW | 10/02 | Covered |
| 16 | Lagrange / KKT / support vectors | 10/04 | Covered |
| 17 | Entropy, CE, KL; forward vs reverse KL | 11/01 | Covered |
| 18 | Stable softmax / log-sum-exp | 11/02 | Covered |
| 19 | Why divide attention by sqrt(d_k) | 13/02 | Covered |
| 20 | Derive the ELBO / policy gradient | 12/04, 13/03, 14/02 | Covered |

## Common hands-on tasks
| # | Task | Lesson (exercise / run cell) | Status |
|---|---|---|---|
| 1 | Cosine / L2 nearest neighbour | 02/01 `nn` | Covered |
| 2 | Rank and null-space dimension | 02/03 `rank` | Covered |
| 3 | Power iteration / eigenvalues by hand | 03/02 `power`, `eig2` | Covered |
| 4 | Truncated SVD compression | 04/01 `svd-k` | Covered |
| 5 | PCA explained variance | 04/02 `pca95` | Covered |
| 6 | einsum attention / bilinear | 04/03 `bilinear` | Covered |
| 7 | Gradient check with finite differences | 05/01 `deriv`, 06/01 run | Covered |
| 8 | Backprop a layer by hand | 06/01 `relu-back`, 05/04 `neuron` | Covered |
| 9 | Dual-number forward-mode AD and a reverse-mode tape | 06/02 `dual-exp`, run | Covered |
| 10 | Bayes update, conjugate update | 07/01 `spam`, 08/02 `dirichlet` | Covered |
| 11 | Metropolis-Hastings / Box-Muller | 08/03 `mh-accept`, `boxmuller` | Covered |
| 12 | Bootstrap CI, A/B sizing, z-test | 09/03 `boot-median`, `ab-size`, 09/02 `ztest` | Covered |
| 13 | Learning-rate stability range | 10/02 `lr-range` | Covered |
| 14 | Newton iteration | 10/03 `newton-sqrt` | Covered |
| 15 | Stable log-sum-exp, Welford variance | 11/02 `lse`, `welford` | Covered |
| 16 | Kernel ridge / GP posterior | 12/03 `krr`, run | Covered |
| 17 | DDPM noising step | 13/01 `ddpm-step` | Covered |
| 18 | Fit a power law, Chinchilla split | 13/02 `powerlaw`, `chinchilla` | Covered |
| 19 | Value iteration, PPO clip | 13/03 `vi`, `ppo` | Covered |
| 20 | Backdoor adjustment, GAN-JS identity | 13/04 `backdoor`, `gan-js` | Covered |

## Auditor additions

Independent audit (2026-11-05). Extra sources checked: rpatrik96 "The Machine Learning Interview Checklist" (https://rpatrik96.github.io/posts/2023/01/ml-interview-checklist, lists exponential families / conjugacy), Devinterview linear-algebra question bank, Hoffmann et al. 2022 (arXiv 2203.15556), Kaplan et al. 2020 (arXiv 2001.08361), Rafailov et al. 2023 DPO (arXiv 2305.18290), Ho et al. 2020 DDPM (arXiv 2006.11239), Song et al. 2021 score SDE (arXiv 2011.13456).

| # | Topic (senior) | Lesson | Status |
|---|---|---|---|
| A1 | Woodbury / Sherman-Morrison matrix inversion lemma | 03/01 (formal + `sherman` exercise) | Covered |
| A2 | Johnson-Lindenstrauss lemma, random projections | 02/01 (prose + run cell) | Covered |
| A3 | Exponential family, sufficient statistics, log-partition moments, GLM canonical link | 08/01 (formal + run cell) | Covered |
| A4 | Sampling covariance of OLS coefficients `σ²(XᵀX)⁻¹`, Gauss-Markov, `RSS/(n−p)` | 03/04 (formal + run cell) | Covered |
| A5 | Published scaling-law constants: Chinchilla fit and Kaplan exponents | 13/02 | Covered |
| A6 | Explicit DPO loss and reward reparameterisation | 13/03 | Covered |

| # | Hands-on task | Lesson | Status |
|---|---|---|---|
| A7 | Sherman-Morrison rank-1 inverse by hand | 03/01 `sherman` | Covered |
| A8 | Random projection distance preservation | 02/01 run cell | Covered |

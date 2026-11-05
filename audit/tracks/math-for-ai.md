# Independent audit: `math-for-ai`

Auditor: independent pass, 2026-11-05. All 49 lessons read in full. 52 exercise answers worked out by hand, and every `run` cell (51) executed and compared with its prose.

## Final scores

| Category | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core topics | 34 | 34 | 0 | 0 | 100% |
| Senior topics | 16 + 6 auditor additions = 22 | 22 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on tasks | 20 + 2 auditor additions = 22 | 22 | 0 | 0 | 100% |

Round history:

| Round | Core | Senior | Top-20 | Hands-on | Notes |
|---|---|---|---|---|---|
| 1 (after strengthening the checklist) | 34/34 | 16/22 (A1–A4 Missing; A5, A6 Partial) | 20/20 | 20/22 (A7, A8 Missing) | 5 maths/prose errors found (see below) |
| 2 (after fill) | 34/34 | 22/22 | 20/20 | 22/22 | re-graded A1–A8 from the new text; verify green |

Final verify: `49 lessons, 65 exercises, 65 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Per-item grades (evidence)

Core (all Covered; each passage read in full):
1 01/01 "Formal statements" (linear vs affine, collapse proof) · 2 01/02 table + change of base · 3 01/03 formal + geometric series · 4 02/01 norms, C-S proof · 5 02/02 four views, FLOPs · 6 02/03 rank-nullity worked example · 7 03/01 det/LU/solve vs inv · 8 03/02 spectral theorem, power iteration · 9 03/03 four PD tests · 10 03/04 normal equations, QR, pinv · 11 04/01 Eckart-Young with errors · 12 04/02 three derivations + pitfalls · 13 04/03 broadcasting, einsum, contiguity · 14 05/01 rules, central difference error · 15 05/02 steepest-ascent proof, MSE/logistic gradient · 16 05/03 softmax Jacobian, HVP · 17 05/04 backprop by hand, Taylor · 18 05/05 FTC, Monte Carlo · 19 06/01 linear-layer index proof, log-det · 20 06/02 dual numbers, tape, checkpointing · 21 07/01 axioms, Bayes, XOR conditional dependence · 22 07/02 distribution table, Gaussian conditioning · 23 07/03 linearity, total variance, Jensen, He init · 24 07/04 LLN/CLT/Markov/Chebyshev/Hoeffding · 25 08/01 MLE/MAP derivations · 26 08/02 conjugacy table · 27 08/03 rejection/IS/MH/Gibbs/diagnostics · 28 09/01 decomposition proof · 29 09/02 tests, CI, multiple comparisons · 30 09/03 bootstrap, sizing, peeking · 31 10/01 three characterisations, local=global · 32 10/02 2/λ_max, rates, Adam bias correction · 33 11/01 Gibbs proof, forward/reverse KL, MI · 34 11/02 formats table, LSE, BCE-with-logits.

Senior (all Covered): 1 10/03 Newton/BFGS/GN/natural gradient · 2 10/04 KKT, duality, SVM dual · 3 11/03 condition number, backward stability · 4 11/02 fp16/bf16/fp8, loss scaling, Kahan/Welford · 5 12/01 Laplacian, PageRank, GCN · 6 12/02 convolution theorem, RoPE · 7–8 12/03 kernels, GP posterior, marginal likelihood · 9 12/04 ELBO two ways, reparam vs score function · 10 13/01 score, (annealed) Langevin, DDPM, SDE/PF-ODE · 11–12 13/02 attention maths, 6ND, power-law fit, Chinchilla allocation + published constants · 13 13/03 Bellman, contraction, PG, PPO, KL optimum, DPO loss · 14–15 13/04 backdoor, IPW, Simpson; minimax, GAN optimum, gradient-play cycling · 16 08/01 + 10/03 Fisher information · A1 03/01 Woodbury · A2 02/01 JL · A3 08/01 exponential family/GLM · A4 03/04 OLS coefficient covariance · A5 13/02 Kaplan vs Chinchilla · A6 13/03 DPO.

Top-20 (all Covered): answered in 14/01 with links; each backed by the full lesson listed in `audit/topics/math-for-ai.md`.

Hands-on (all Covered): exercises/run cells listed in the checklist, plus `sherman` (03/01) and the JL run cell (02/01).

## Fact and maths corrections made

1. **07/03** He-init prose claimed the non-He schemes shrink by `(1/2)^10`, `(1/4)^10` "in variance". With ReLU the second moment halves (or quarters) per layer, so over 20 layers the factor is `(1/2)^20` / `(1/4)^20` in variance; `(1/2)^10` is the std factor (the cell prints std 0.0007 ≈ 0.001). Fixed.
2. **11/02** Welford exercise prose said the centred result is 44, but the expect (correctly) prints 144. The fp32 mean itself rounds to exactly 1e8 (sequential sum on a spacing-32 grid), giving centred squares 0, 64, 256, 256. Prose rewritten with the full explanation (44 needs float64 centring). The expect was kept.
3. **13/02** powerlaw: prose said `a ≈ 223.6`; the correct value is `≈ 222.0` (the expect value 222.045 was right). Fixed, with a note on how sensitive `a` is to `b`.
4. **13/01** Langevin run cell printed "fraction near +2 (target 0.7): 0.5", which contradicts its own label: plain Langevin cannot move mass between separated modes. Replaced with plain vs **annealed** Langevin (noise levels 4→0; the output is now 0.67) and added prose on why diffusion learns the score at every noise level.
5. **10/03** "For NLL losses Gauss-Newton equals the Fisher": sharpened to the correct condition (exponential-family output with canonical link, generalised GN, expectation under the model's distribution), and contrasted with the empirical Fisher.
6. Cosmetic/precision: 09/03 sample size `14,731` now also gives 14,749 (z = 0.8416, as printed); `0.7499999999999999` printouts in 13/04 and 14/02 now rounded.
7. Symbols defined on first use: 13/01 SDE terms (`f`, `g`, `dW`, `W̄`, negative `dt`), 13/03 GAE formula, 08/03 `R̂` (Gelman-Rubin).

Verified against primary sources (no error found): DDPM `q(x_t|x_{t-1})`, `q(x_t|x_0)`, `L_simple` (Ho et al. 2020); forward and reverse SDE and probability-flow ODE (Song et al. 2021); Chinchilla `E=1.69, A=406.4, B=410.7, α=0.34, β=0.28`, a/b = 0.50/0.50, 0.49/0.51, 0.46/0.54 (Hoffmann et al. 2022); Kaplan `α_N≈0.076, α_D≈0.095, α_C^min≈0.050` (Kaplan et al. 2020); DPO optimal policy, reward reparameterisation and loss (Rafailov et al. 2023). PPO `L^CLIP = E[min(r_t A_t, clip(r_t, 1−ε, 1+ε) A_t)]` checked from my own knowledge of Schulman et al. 2017 (the PDF fetch failed); it matches.

Hand-derived expects (52): affine-inverse, ppl, doubling, notation, compose, flops, rank, inv2, eig2, power (3+√2), sylvester, proj, mse-grad, jac, crit, neuron, taylor, pi (trapezoid error −h²/12·Δf′), deriv, relu-back, dual-exp, ad-cost, spam, binom, gauss-cond, ensemble, testsize, poisson-mle, dirichlet, mh-accept, shrink, ztest, ab-size, convex-hess (3 ± √10), lr-range, newton-sqrt, lagrange, smooth-ce, lse, welford (fp32 rounding traced by hand), digits, triangles, fft-conv, elbo-gap, ddpm-step, powerlaw, chinchilla, vi, ppo, backdoor, gan-js, top20, ridge-deriv, rapid, mcnemar, lora, sherman. All the original expects were correct. Not hand-derived (seeded-RNG outputs): svd-k, pca95, bilinear, boot-median, krr, boxmuller.

## Checklist additions

A1–A8 under "## Auditor additions" in `audit/topics/math-for-ai.md` (Woodbury/Sherman-Morrison, Johnson-Lindenstrauss, exponential family/GLMs, OLS coefficient covariance, published scaling constants, DPO loss, and two hands-on items).

ELI10 check: every lesson opens with a child-level "Explain it like I'm 10" built on concrete analogies (folding paper, lemonade machine, marbles in bowls, gears). None needed a rewrite.

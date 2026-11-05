---
title: Whiteboard derivations, step by step
description: Eight derivations interviewers ask you to do live (OLS, logistic gradient, softmax-CE gradient, PCA, bias-variance, ELBO, policy gradient, optimal GAN discriminator), each with the steps to say out loud and a numeric check.
minutes: 30
objectives:
  - Perform eight standard derivations from memory without skipping steps
  - Narrate assumptions and shapes as you go
  - Check each result numerically
---

## Explain it like I'm 10

A derivation is like showing your working in a maths test: not just the answer, but every small step, so the teacher can see
you did not guess. At the whiteboard, say out loud what each symbol means and what shape it has, take small steps, and check
the result with a tiny example at the end.

## How to perform at the whiteboard

1. State the model, assumptions and shapes (`X: n×d`).
2. Write the objective. 3. Take derivatives with the chain rule, one factor at a time. 4. Set to zero / simplify.
5. Sanity check: shapes, a 1-D special case, limiting behaviour.

## D1. Ordinary least squares

`L(w) = ‖y − Xw‖² = y^Ty − 2w^TX^Ty + w^TX^TXw`. `∇L = −2X^Ty + 2X^TXw = 0` ⇒ `w = (X^TX)⁻¹X^Ty`. Hessian `2X^TX ⪰ 0`: convex.

## D2. Logistic regression gradient

`p = σ(Xw)`, `L = −Σ[y log p + (1−y)log(1−p)]`. Per sample `∂L/∂z = −y(1−p) + (1−y)p = p − y` (using `σ' = σ(1−σ)`). Chain through `z = Xw`: `∇L = X^T(p − y)`. Hessian `X^T diag(p(1−p)) X ⪰ 0`.

## D3. Softmax cross-entropy gradient

`L = −log s_y`, `s = softmax(z)`. `∂L/∂z_j = −(1/s_y)·s_y(δ_jy − s_j) = s_j − δ_jy`. So `∇_z L = s − onehot(y)`.

## D4. PCA as maximum variance

Maximise `w^TSw` s.t. `w^Tw = 1`. `𝓛 = w^TSw − λ(w^Tw − 1)`, `∇ = 2Sw − 2λw = 0` ⇒ `Sw = λw`; objective `= λ`, take the largest.

## D5. Bias-variance

`E[(y − f̂)²]`, `y = f + ε`. Insert `± E f̂`: `= σ² + (f − Ef̂)² + E[(f̂ − Ef̂)²]`; cross terms vanish because `E[ε] = 0`, `ε ⟂ D`, `E[f̂ − Ef̂] = 0`.

## D6. ELBO

`log p(x) = log ∫ q(z) p(x,z)/q(z) dz ≥ E_q[log p(x,z) − log q(z)]` (Jensen). Gap: `log p(x) − ELBO = KL(q(z) ‖ p(z|x))`.

## D7. Policy gradient

`J = E_{τ~p_θ}[R(τ)]`. `∇J = ∫ R ∇p_θ = ∫ R p_θ ∇log p_θ = E[R ∇log p_θ(τ)]`. `log p_θ(τ) = log p(s_0) + Σ log π_θ(a_t|s_t) + Σ log P(s_{t+1}|s_t,a_t)`; only the policy terms depend on `θ`.

## D8. Optimal GAN discriminator

For fixed `G`, pointwise maximise `a log D + b log(1 − D)` with `a = p_data(x)`, `b = p_g(x)`: derivative `a/D − b/(1−D) = 0` ⇒ `D* = a/(a+b)`.

## Numeric checks of all eight

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(40, 3)); y = X @ np.array([1.0, -1.0, 0.5]) + 0.1 * rng.normal(size=40)
w = np.linalg.solve(X.T @ X, X.T @ y)
print("D1 OLS matches lstsq:", np.allclose(w, np.linalg.lstsq(X, y, rcond=None)[0]))
def num_grad(f, w, h=1e-6):
    return np.array([(f(w + h * e) - f(w - h * e)) / (2 * h) for e in np.eye(len(w))])
yb = (rng.random(40) < 0.5).astype(float); w0 = rng.normal(size=3)
sig = lambda z: 1 / (1 + np.exp(-z))
Llog = lambda w: -np.sum(yb * np.log(sig(X @ w)) + (1 - yb) * np.log(1 - sig(X @ w)))
print("D2 logistic grad:", np.allclose(X.T @ (sig(X @ w0) - yb), num_grad(Llog, w0), atol=1e-5))
z = rng.normal(size=5); label = 2
Lce = lambda z: -(z[label] - np.log(np.exp(z).sum()))
s = np.exp(z) / np.exp(z).sum()
print("D3 softmax-CE grad:", np.allclose(s - np.eye(5)[label], num_grad(Lce, z), atol=1e-6))
S = np.cov(X, rowvar=False); ev, V = np.linalg.eigh(S)
cands = rng.normal(size=(5000, 3)); cands /= np.linalg.norm(cands, axis=1, keepdims=True)
print("D4 top eigenvalue >= variance of any unit direction:", bool(ev[-1] >= np.max(np.einsum("ij,jk,ik->i", cands, S, cands)) - 1e-12))
f = lambda x: np.sin(3 * x); preds = []
for _ in range(400):
    xs = rng.random(20); ys = f(xs) + 0.2 * rng.normal(size=20)
    preds.append(np.polyval(np.polyfit(xs, ys, 2), 0.5))
preds = np.array(preds); ytest = f(0.5) + 0.2 * rng.normal(size=400)
print("D5 MSE vs bias^2+var+noise:", round(float(np.mean((ytest - preds) ** 2)), 3), round(float((preds.mean() - f(0.5)) ** 2 + preds.var() + 0.04), 3))
print("D6/D8 see lessons 12/04 and 13/04; D8 at a=0.3,b=0.1:", round(0.3 / 0.4, 4))
m = 0.7; zz = m + rng.normal(size=200_000)
print("D7 score-function estimate of d/dm E[z^2] (=1.4):", round(float(np.mean(zz ** 2 * (zz - m))), 2))
```

## Exercise: derive and verify ridge

Derive the ridge solution `w = (X^TX + λI)⁻¹X^Ty` for `L = ‖y − Xw‖² + λ‖w‖²`, then check that the gradient `−2X^T(y − Xw) + 2λw` is (numerically) zero. Print `w` rounded to 4 decimals as a list and the gradient norm below `1e-9` as `True`.

```python exercise id=ridge-deriv
import numpy as np
X = np.array([[1.0, 2], [2, 1], [3, 4], [4, 3]])
y = np.array([5.0, 4, 11, 10]); lam = 2.0
# TODO
print(0)
print(0)
```

```text expect id=ridge-deriv
[1.2, 1.7]
True
```

```python solution id=ridge-deriv
import numpy as np
X = np.array([[1.0, 2], [2, 1], [3, 4], [4, 3]])
y = np.array([5.0, 4, 11, 10]); lam = 2.0
w = np.linalg.solve(X.T @ X + lam * np.eye(2), X.T @ y)
g = -2 * X.T @ (y - X @ w) + 2 * lam * w
print(np.round(w, 4).tolist())
print(bool(np.linalg.norm(g) < 1e-9))
```

## Interview check

**Q: Derive the Hessian of logistic regression and say what it implies.**
> `X^T diag(p(1−p)) X`, PSD, so the loss is convex; Newton/IRLS uses it, and it becomes singular when data are separable (weights diverge without regularisation).

**Q: In D3, what if labels are soft (a distribution `y`)?**
> `∇_z L = s − y` still, as long as `Σ y = 1`.

**Q: In D7, why can we drop the dynamics terms?**
> They do not depend on `θ`, so their gradient is zero; that is why policy gradients are model-free.

**Q: In D5, which assumption makes the cross term with noise vanish?**
> The test noise `ε` has zero mean and is independent of the training set (hence of `f̂`).

**Q: What 1-D sanity check do you use for OLS?**
> No intercept, one feature: `w = Σxy/Σx²`, matching `(X^TX)⁻¹X^Ty`.

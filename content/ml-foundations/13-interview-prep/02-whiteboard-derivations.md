---
title: Whiteboard derivations
description: The derivations interviewers ask for at the whiteboard - softmax and its Jacobian, the softmax cross-entropy gradient, logistic regression's gradient, the normal equation, backprop through a two-layer net, and the Adam update - each verified numerically.
minutes: 28
objectives:
  - Derive the softmax Jacobian and the p - y gradient cleanly
  - Derive the normal equation and the logistic gradient
  - Derive backprop for a two-layer network and check it numerically
---

## Explain it like I'm 10

Interviewers sometimes ask you to work out a formula on a whiteboard, step by step, to show you understand where it comes from rather than just remembering it. This page covers the ones they ask most.

Story: a maths teacher who says "show your working". "The answer is 12" earns nothing; showing each step earns full marks and lets you catch your own mistakes. Here the answers are formulas like "the gradient of the loss is p minus y", and each step is a rule you already know, such as the chain rule.

Two habits help: say the **shape** of every table of numbers (rows and columns) and your **assumptions** out loud. Then check the result numerically: nudge the input and see if the output moves as your formula predicts.

Tiny example: softmax of scores 0 and log 2 gives probabilities one third and two thirds. Its slope table has two ninths (about 0.22) on the diagonal and minus two ninths off it, and each row adds to zero, because the probabilities must still sum to 1.

Words to know:

- **Derivation**: building a formula step by step from simpler rules.
- **Softmax**: turns scores into probabilities summing to 1.
- **Jacobian**: the table of how each output changes with each input.
- **p minus y**: predicted probabilities minus the one-hot answer.
- **Normal equation**: the direct formula for linear regression weights.
- **Convex**: bowl-shaped, with one bottom.
- **MLE**: parameters that make the data most likely.

Write each derivation by hand first, then run the cell that checks it. Interviewers care that you state
**shapes** and **assumptions** as you go.

## 1. The softmax Jacobian

`pᵢ = e^zᵢ / S`, with `S = Σₖ e^zₖ`. Quotient rule:

* `i = j`: `∂pᵢ/∂zᵢ = (e^zᵢ S - e^zᵢ e^zᵢ) / S² = pᵢ(1 - pᵢ)`
* `i ≠ j`: `∂pᵢ/∂zⱼ = -e^zᵢ e^zⱼ / S² = -pᵢ pⱼ`

So `J = diag(p) - p pᵀ`. It is symmetric, and its rows sum to 0 (probabilities still sum to 1).

## 2. Softmax cross-entropy gradient

`L = -Σᵢ yᵢ log pᵢ` with one-hot y. `∂L/∂pᵢ = -yᵢ/pᵢ`. Chain through J:

`∂L/∂zⱼ = Σᵢ (-yᵢ/pᵢ) ∂pᵢ/∂zⱼ = -yⱼ(1 - pⱼ) + Σ_{i≠j} yᵢ pⱼ = -yⱼ + pⱼ Σᵢ yᵢ = pⱼ - yⱼ`

using `Σ yᵢ = 1`. Result: **`∇_z L = p - y`**.

```python run
import numpy as np
z = np.array([1.0, -0.5, 2.0, 0.3]); y = np.array([0, 0, 1, 0])
p = np.exp(z - z.max()); p /= p.sum()
J = np.diag(p) - np.outer(p, p)
h = 1e-6
def sm(z): e = np.exp(z - z.max()); return e / e.sum()
J_num = np.array([(sm(z + h * e) - sm(z - h * e)) / (2 * h) for e in np.eye(4)]).T
print("Jacobian matches numeric:", np.allclose(J, J_num, atol=1e-8), " rows sum to 0:", np.allclose(J.sum(1), 0))
L = lambda z: -np.log(sm(z)[2])
g_num = np.array([(L(z + h * e) - L(z - h * e)) / (2 * h) for e in np.eye(4)])
print("p - y:      ", np.round(p - y, 6))
print("numeric:    ", np.round(g_num, 6))
print("J^T (-y/p): ", np.round(J.T @ (-y / p), 6))
```

## 3. Logistic regression gradient

`p = σ(z)`, `z = wᵀx`, `L = -[y log p + (1-y) log(1-p)]`. With `σ' = σ(1 - σ)`:
`∂L/∂z = -y(1-p) + (1-y)p = p - y`, so `∂L/∂w = (p - y)x` and over a batch `Xᵀ(p - y)/n`. The Hessian
`XᵀSX/n` with `S = diag(p(1-p))` is positive semi-definite: the loss is convex.

## 4. The normal equation

`L(w) = |Xw - y|² = wᵀXᵀXw - 2yᵀXw + yᵀy`. `∇L = 2XᵀXw - 2Xᵀy = 0` gives `XᵀXw = Xᵀy`. With ridge:
`(XᵀX + λI)w = Xᵀy`.

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(50, 3)); y = X @ np.array([1.0, -2.0, 0.5]) + rng.normal(0, 0.1, 50)
w = np.linalg.solve(X.T @ X, X.T @ y)
print("normal equation w:", np.round(w, 4), " gradient at w ~ 0:", np.allclose(2 * X.T @ (X @ w - y), 0, atol=1e-9))
# logistic gradient check
yb = (y > 0).astype(float); wl = np.array([0.2, -0.1, 0.3])
sig = lambda t: 1 / (1 + np.exp(-t))
Lg = lambda w: -np.mean(yb * np.log(sig(X @ w)) + (1 - yb) * np.log(1 - sig(X @ w)))
g = X.T @ (sig(X @ wl) - yb) / len(yb)
h = 1e-6
g_num = np.array([(Lg(wl + h * e) - Lg(wl - h * e)) / (2 * h) for e in np.eye(3)])
print("logistic gradient matches numeric:", np.allclose(g, g_num, atol=1e-8))
```

## 5. Backprop through a two-layer network

Forward (shapes for batch n): `X (n,d)`, `Z₁ = XW₁ + b₁ (n,h)`, `H = relu(Z₁)`, `Z₂ = HW₂ + b₂ (n,k)`,
`P = softmax(Z₂)`, `L = -(1/n) Σ log P[y]`.

Backward:

1. `dZ₂ = (P - Y)/n` (n,k)
2. `dW₂ = Hᵀ dZ₂` (h,k), `db₂ = 1ᵀ dZ₂` (k)
3. `dH = dZ₂ W₂ᵀ` (n,h)
4. `dZ₁ = dH ⊙ 1[Z₁ > 0]` (n,h)
5. `dW₁ = Xᵀ dZ₁` (d,h), `db₁ = 1ᵀ dZ₁` (h)

Lesson 10/02 checks this numerically for every parameter. Be ready to say why step 3 uses `W₂ᵀ` (each
hidden unit fed every output, so its gradient sums over outputs weighted by W₂).

## 6. MSE is Gaussian MLE, cross-entropy is Bernoulli MLE

`y ~ N(f(x), σ²)`: `-log p = (y - f)²/(2σ²) + const`. `y ~ Bernoulli(p)`: `-log p(y) = -[y log p + (1-y) log(1-p)]`.

## 7. Adam in one breath

`m = β₁m + (1-β₁)g; v = β₂v + (1-β₂)g²; m̂ = m/(1-β₁ᵗ); v̂ = v/(1-β₂ᵗ); θ -= η m̂/(√v̂ + ε)`.
Bias correction: `E[m_t] = (1 - β₁ᵗ) E[g]` for stationary g, so dividing undoes the zero-init bias.

## Exercise: implement and check the softmax Jacobian

Write `softmax_jacobian(z)` returning `diag(p) - outer(p, p)` and print it for `z = [0, ln 2]`
(so p = [1/3, 2/3]) rounded to 4.

```python exercise id=smjac
import numpy as np
def softmax_jacobian(z):
    # TODO
    return np.zeros((len(z), len(z)))
print(np.round(softmax_jacobian(np.array([0.0, np.log(2.0)])), 4))
```

```text expect id=smjac
[[ 0.2222 -0.2222]
 [-0.2222  0.2222]]
```
```python solution id=smjac
import numpy as np
def softmax_jacobian(z):
    p = np.exp(z - z.max()); p /= p.sum()
    return np.diag(p) - np.outer(p, p)
print(np.round(softmax_jacobian(np.array([0.0, np.log(2.0)])), 4))
```

By hand: p(1 - p) = 2/9 ≈ 0.2222 on the diagonal, -p₁p₂ = -2/9 off it.

## Exercise: backprop a two-layer net, one example

For the given tiny network and one example with label 1, compute `dW2` and `dW1` with the five steps
above and print them rounded to 4.

```python exercise id=twolayer
import numpy as np
X = np.array([[1.0, -1.0]])
y = np.array([1])
W1 = np.array([[0.5, -0.3], [0.2, 0.4]]); b1 = np.zeros(2)
W2 = np.array([[1.0, -1.0], [0.5, 0.5]]); b2 = np.zeros(2)
# TODO
print(np.round(np.zeros((2, 2)), 4))
print(np.round(np.zeros((2, 2)), 4))
```

```text expect id=twolayer
[[ 0.1937 -0.1937]
 [ 0.      0.    ]]
[[ 1.2913  0.    ]
 [-1.2913  0.    ]]
```
```python solution id=twolayer
import numpy as np
X = np.array([[1.0, -1.0]])
y = np.array([1])
W1 = np.array([[0.5, -0.3], [0.2, 0.4]]); b1 = np.zeros(2)
W2 = np.array([[1.0, -1.0], [0.5, 0.5]]); b2 = np.zeros(2)
Z1 = X @ W1 + b1; H = np.maximum(0, Z1)
Z2 = H @ W2 + b2
P = np.exp(Z2 - Z2.max(1, keepdims=True)); P /= P.sum(1, keepdims=True)
dZ2 = P.copy(); dZ2[0, y[0]] -= 1; dZ2 /= 1
dW2 = H.T @ dZ2
dH = dZ2 @ W2.T
dZ1 = dH * (Z1 > 0)
dW1 = X.T @ dZ1
print(np.round(dW2, 4))
print(np.round(dW1, 4))
```

Trace: Z1 = [0.3, -0.7], so H = [0.3, 0]: only hidden unit 1 is active, and every gradient through unit
2 is zero. That is the dead-ReLU effect in miniature.

## Interview check

**Q: Derive the gradient of softmax cross-entropy with respect to the logits.**
> With p = softmax(z), ∂pᵢ/∂zⱼ = pᵢ(δᵢⱼ - pⱼ). L = -Σ yᵢ log pᵢ gives ∂L/∂zⱼ = -Σ yᵢ(δᵢⱼ - pⱼ) = -yⱼ + pⱼΣyᵢ = pⱼ - yⱼ, since the labels sum to 1.

**Q: What is the Jacobian of softmax and what are its properties?**
> diag(p) - ppᵀ: symmetric, positive semi-definite, rows sum to zero (so it has a zero eigenvalue along the all-ones direction, reflecting shift invariance).

**Q: Derive the normal equation and state when it fails.**
> Setting ∇|Xw - y|² = 2Xᵀ(Xw - y) to zero gives XᵀXw = Xᵀy. It fails (no unique solution) when XᵀX is singular (collinear features or d > n); use ridge or the pseudo-inverse (minimum-norm solution).

**Q: Why is the logistic regression loss convex?**
> Its Hessian is Xᵀ diag(p(1-p)) X / n, a weighted Gram matrix with non-negative weights, so it is positive semi-definite everywhere.

**Q: In backprop, why does the gradient of a hidden layer use the transpose of the next layer's weights?**
> Each hidden unit hⱼ contributes to every output zₖ through Wⱼₖ, so by the multivariate chain rule ∂L/∂hⱼ = Σₖ ∂L/∂zₖ Wⱼₖ, which in matrix form is dZ Wᵀ.

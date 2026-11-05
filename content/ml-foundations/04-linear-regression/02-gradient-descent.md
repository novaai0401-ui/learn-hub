---
title: Linear regression by gradient descent
description: The update rule, implementing gradient descent from scratch, watching the loss fall, and what the learning rate does when it is too small or too big.
minutes: 15
objectives:
  - Implement gradient descent for linear regression
  - Diagnose divergence and slow convergence from the loss curve
  - Connect the numpy loop to PyTorch's training loop
---

## Explain it like I'm 10

Gradient descent finds good weights by taking many small downhill steps instead of using a one-shot formula. Almost every modern model, including huge neural networks, is trained this way.

Picture a ball in a bowl. Gradient descent is a careful ball: at each step it measures which way is downhill and moves a little that way. The bottom of the bowl is where the error is smallest.

Step size matters. It is called the **learning rate**. Tiny steps get there slowly. Sensible steps get there quickly. Huge steps leap over the bottom to the other side, higher than before, and can bounce right out of the bowl.

Tiny example: points (0, 1), (1, 3), (2, 5), (3, 7) follow "1 plus 2 times x" exactly. Starting from 0 and 0 with learning rate 0.1, after 100 steps the weights become 1 and 2.

Words to know:

- **Learning rate**: how big each downhill step is.
- **Update rule**: new weights = old weights minus learning rate times gradient.
- **Converge / diverge**: settle at the bottom, or blow up to "not a number".
- **Loss curve**: loss plotted per step, used to spot problems.
- **Curvature (Hessian)**: how sharply the bowl bends; it limits the safe step size.
- **Autograd**: a library feature, as in PyTorch, that computes gradients for you.

## The update rule

Start from any `w`, then repeat:

`w ← w - η ∇L(w)`, with `∇L = (2/n) Xᵀ(Xw - y)` for MSE.

`η` (eta) is the **learning rate**. Each step moves downhill. For a convex quadratic like MSE, with
a small enough η, it converges to the same answer as the normal equation.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 100
x = rng.uniform(-1, 1, n)
y = 3.0 * x + 2.0 + rng.normal(0, 0.1, n)
X = np.column_stack([np.ones(n), x])

w = np.zeros(2)
lr = 0.5
for step in range(201):
    pred = X @ w
    loss = np.mean((pred - y) ** 2)
    grad = 2 / n * X.T @ (pred - y)
    w -= lr * grad
    if step % 40 == 0:
        print(f"step {step:3d}  loss {loss:.4f}  b {w[0]:.3f}  w {w[1]:.3f}")
print("closed form:", np.round(np.linalg.lstsq(X, y, rcond=None)[0], 3))
```

## The learning rate

* **Too small**: converges, but slowly.
* **Just right**: loss drops fast and smoothly.
* **Too large**: overshoots the minimum, the loss oscillates or **diverges** to inf/NaN.

For a quadratic, gradient descent is stable only if `η < 2 / λ_max`, where `λ_max` is the largest
eigenvalue of the Hessian (`(2/n)XᵀX` here). That is why feature scaling (which lowers the condition
number) lets you use a bigger learning rate.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 100
x = rng.uniform(-1, 1, n)
y = 3.0 * x + 2.0 + rng.normal(0, 0.1, n)
X = np.column_stack([np.ones(n), x])
lam_max = np.linalg.eigvalsh(2 / n * X.T @ X).max()
print("stability limit 2/lambda_max:", round(2 / lam_max, 3))
for lr in [0.01, 0.5, 2.0, 3.5]:
    w = np.zeros(2)
    with np.errstate(over="ignore", invalid="ignore"):
        for _ in range(50):
            w -= lr * 2 / n * X.T @ (X @ w - y)
        loss = np.mean((X @ w - y) ** 2)
    print(f"lr {lr:<5} loss after 50 steps: {loss:.4g}")
```

## The same loop in PyTorch (static)

Every training loop you will ever write has these five lines. Autograd replaces the hand-written
gradient.

```python
import torch
X = torch.randn(100, 1); y = 3 * X + 2 + 0.1 * torch.randn(100, 1)
model = torch.nn.Linear(1, 1)
opt = torch.optim.SGD(model.parameters(), lr=0.5)
for step in range(200):
    pred = model(X)                                  # 1. forward
    loss = torch.nn.functional.mse_loss(pred, y)     # 2. loss
    opt.zero_grad()                                  # 3. clear old grads (they ACCUMULATE otherwise)
    loss.backward()                                  # 4. backprop: fills p.grad
    opt.step()                                       # 5. update: p -= lr * p.grad
```

## Exercise: implement the loop

Run 100 steps of gradient descent with `lr = 0.1` from `w = [0, 0]` on the given data (column 0 is the
bias). Print the final weights rounded to 3 decimals.

```python exercise id=gd
import numpy as np
X = np.array([[1, 0.0], [1, 1.0], [1, 2.0], [1, 3.0]])
y = np.array([1.0, 3.0, 5.0, 7.0])           # exactly y = 1 + 2x
w = np.zeros(2)
lr = 0.1
# TODO: 100 gradient descent steps on MSE
print(np.round(w, 3))
```

```text expect id=gd
[1. 2.]
```
```python solution id=gd
import numpy as np
X = np.array([[1, 0.0], [1, 1.0], [1, 2.0], [1, 3.0]])
y = np.array([1.0, 3.0, 5.0, 7.0])
w = np.zeros(2)
lr = 0.1
for _ in range(100):
    w -= lr * 2 / len(y) * X.T @ (X @ w - y)
print(np.round(w, 3))
```

## Interview check

**Q: Write the gradient descent update for linear regression.**
> w ← w - η (2/n) Xᵀ(Xw - y). Each step is O(nd). With MSE the loss is convex so a small enough η reaches the global minimum.

**Q: Your loss goes to NaN after a few steps. Why?**
> Most often the learning rate is too high (divergence), unscaled features, or numerical issues like log(0) or exp overflow in the loss. Lower the LR, scale inputs, use stable loss functions (logits plus log-softmax), add gradient clipping, and check for bad input values.

**Q: What limits the learning rate?**
> The curvature: for a quadratic, η must be below 2/λ_max of the Hessian. Convergence speed depends on λ_min, so the condition number λ_max/λ_min sets how many steps you need.

**Q: Why call `zero_grad()` in PyTorch?**
> `.backward()` accumulates into `.grad` rather than overwriting. Without zeroing, gradients from previous steps add up. Accumulation is useful on purpose for gradient accumulation across micro-batches.

**Q: Does gradient descent find the global minimum?**
> For convex problems like linear and logistic regression, yes (with a suitable LR). For neural networks it finds a good local region; in high dimensions most critical points are saddles, and the minima SGD finds tend to generalize well.

---
title: LoRA in numpy
description: Derive the LoRA gradients, implement a LoRA layer with its backward pass, train adapters of several ranks on the lab model and compare them with full fine-tuning on gain, forgetting and trainable parameters.
minutes: 18
objectives:
  - Derive dL/dA and dL/dB from dL/dW
  - Implement and gradient-check a LoRA linear layer
  - Measure the rank / quality / forgetting trade-off and the "adapter off" guarantee
---

## Explain it like I'm 10

In this lesson we build LoRA by hand and train it on the toy model. The key question is: when the model makes a mistake, how much should each of the two small LoRA pieces change? We work out that rule, check it carefully, and then compare small and large LoRA sizes against changing the whole matrix.

Think of a car with a removable roof rack. You never drill into the car itself; you only adjust the rack. A tiny rack carries little, a bigger rack carries more. And when you take the rack off, the car is exactly as it was when it left the factory.

Tiny example: a LoRA of rank 1 is a rack with one bar; it cannot hold the fox-and-hen task well. Rank 8 does much better. After all that training, switching the adapter off gives exactly the same scores the base model had at the start.

Where the picture stops working: with the rack on, the model can still forget old skills, sometimes more than full training would, so you must measure it.

Words to know:
- **Adapter**: the small trainable add-on (here, the A and B matrices).
- **Chain rule**: the maths rule for passing blame backwards through steps that are multiplied together.
- **Gradient check**: nudging a number slightly to confirm the calculated gradient is right.
- **Frozen**: not allowed to change during training.
- **Rank**: the size of the adapter's middle dimension; it sets its capacity.

## The gradients

With `W = W₀ + s·A B` (lab convention, `x @ W`; `s = α/r`) and `G = ∂L/∂W` (what ordinary backprop gives for the
full matrix), the chain rule gives:

```
∂L/∂A = s · G Bᵀ          (in × r)
∂L/∂B = s · Aᵀ G          (r × out)
∂L/∂W₀ = not computed     (frozen: no gradient, no optimizer state)
```

In a real implementation you never form `G` (it is as large as `W`). You backprop through the two small
matmuls: `u = x A` (n × r), `y_lora = s · u B`. Then `∂L/∂B = s · uᵀ (∂L/∂y)`, `∂L/∂u = s · (∂L/∂y) Bᵀ`,
`∂L/∂A = xᵀ (∂L/∂u)`, and `∂L/∂x` gets an extra term `(∂L/∂u) Aᵀ`. Mathematically identical, but memory is
O(n·r) instead of O(in·out).

## A LoRA linear layer, checked

```python run
class LoRALinear:
    def __init__(self, W0, r, alpha, rng):
        self.W0 = W0                                        # frozen (in, out)
        self.A = rng.normal(0, 1 / np.sqrt(W0.shape[0]), (W0.shape[0], r))
        self.B = np.zeros((r, W0.shape[1]))
        self.s = alpha / r

    def forward(self, x):
        self.x, self.u = x, x @ self.A                      # cache for backward
        return x @ self.W0 + self.s * self.u @ self.B

    def backward(self, dy):
        self.dB = self.s * self.u.T @ dy
        du = self.s * dy @ self.B.T
        self.dA = self.x.T @ du
        return dy @ self.W0.T + du @ self.A.T               # dL/dx

rng = np.random.default_rng(0)
layer = LoRALinear(rng.normal(size=(6, 5)), r=2, alpha=4, rng=rng)
layer.B = rng.normal(size=(2, 5))                           # non-zero so every gradient is non-trivial
x = rng.normal(size=(3, 6)); target = rng.normal(size=(3, 5))
loss = lambda: 0.5 * np.sum((layer.forward(x) - target) ** 2)
l0 = loss(); layer.backward(layer.forward(x) - target)
eps = 1e-6
for name in ["A", "B"]:
    M = getattr(layer, name); M[1, 1] += eps
    num = (loss() - l0) / eps; M[1, 1] -= eps
    print(name, "analytic", round(float(getattr(layer, "d" + name)[1, 1]), 5), "numeric", round(num, 5))
```

## Training adapters on the lab model

The lab's `loss_grads(..., lora=...)` adds `scale · A @ B` to `W1` and returns `A`/`B` gradients with the formulas above;
`train(..., lora=...)` updates only `A` and `B`. Everything else (embeddings, `W2`, biases) is frozen.

```python run
base = pretrained()
old0 = evaluate(base, OLD)
print(f"{'method':16s} {'trainable':>9s}  NEW     OLD (adapter on)")
p = copy_model(base); train(p, NEW, steps=150, lr=0.01, keys=("W1",))
print(f"{'full W1':16s} {base['W1'].size:9d}  {evaluate(p, NEW):.3f}   {evaluate(p, OLD):.3f}")
for r in [1, 4, 8]:
    rng = np.random.default_rng(1)
    lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, r)), "B": np.zeros((r, H)), "scale": 2.0}  # alpha = 2r
    train(base, NEW, steps=150, lr=0.01, lora=lora)
    print(f"{'LoRA r=' + str(r):16s} {lora['A'].size + lora['B'].size:9d}  {evaluate(base, NEW, lora):.3f}   {evaluate(base, OLD, lora):.3f}")
print(f"base, adapter OFF:          NEW {evaluate(base, NEW):.3f}  OLD {evaluate(base, OLD):.3f} (= {old0:.3f} before)")
```

How to read it:

* Rank is **capacity**: r = 1 cannot express the change; quality improves with rank toward the full-matrix result,
  at a fraction of the trainable parameters.
* Look at the last line: `train` was called on `base` every time, yet the base model's losses are **unchanged**.
  The frozen weights are bit-identical; switching the adapter off restores the original behaviour exactly. That is
  the operational superpower of PEFT: one base, many swappable adapters, a perfect rollback.
* With the adapter **on**, the adapted model still forgets `OLD`, and here LoRA r=8 forgets *more* than training
  the full `W1` (about 3.0 vs 0.9) for a similar `NEW` loss. In this tiny model old and new tasks compete for the same
  32 hidden units, and the low-rank update has to use a few large directions where the full update can spread a
  small change over all of them. Biderman et al. (2024) report that at LLM scale LoRA usually "learns less and
  forgets less" than full fine-tuning. The lesson for an interview: forgetting is an empirical property of
  model, data and hyperparameters; **measure it** on a general eval instead of assuming PEFT protects you.

## Exercise: implement the adapter gradients

Given the full-matrix gradient `G` (what backprop gives for `W1`), return `(dA, dB)`. The check compares them with
the lab's gradients.

```python exercise id=lora-grad
def lora_grads(G, A, B, scale):
    # TODO
    return np.zeros_like(A), np.zeros_like(B)

base = pretrained()
rng = np.random.default_rng(3)
lora = {"A": rng.normal(0, 0.2, (CTX * D, 3)), "B": rng.normal(0, 0.2, (3, H)), "scale": 2.0}
X, Y = make_xy(NEW)
_, g = loss_grads(base, X, Y, lora=lora)
dA, dB = lora_grads(g["W1"], lora["A"], lora["B"], lora["scale"])
print(np.allclose(dA, g["A"]), np.allclose(dB, g["B"]), dA.shape, dB.shape)
```

```text expect id=lora-grad
True True (24, 3) (3, 32)
```

```python solution id=lora-grad
def lora_grads(G, A, B, scale):
    return scale * G @ B.T, scale * A.T @ G

base = pretrained()
rng = np.random.default_rng(3)
lora = {"A": rng.normal(0, 0.2, (CTX * D, 3)), "B": rng.normal(0, 0.2, (3, H)), "scale": 2.0}
X, Y = make_xy(NEW)
_, g = loss_grads(base, X, Y, lora=lora)
dA, dB = lora_grads(g["W1"], lora["A"], lora["B"], lora["scale"])
print(np.allclose(dA, g["A"]), np.allclose(dB, g["B"]), dA.shape, dB.shape)
```

## Interview check

**Q: Derive the LoRA gradients.**
> With W = W₀ + sAB and G = ∂L/∂W: ∂L/∂A = s·G·Bᵀ and ∂L/∂B = s·Aᵀ·G (in the y = xW convention; transpose for PyTorch's y = xWᵀ). W₀ gets none. In practice you backprop through u = xA and s·uB so G is never materialised.

**Q: Where does LoRA's memory saving come from? Does it reduce activation memory?**
> From not storing gradients and Adam state for the frozen weights: optimizer state shrinks from 12+ bytes per base parameter to roughly zero. Activations are still needed for backprop through the frozen layers, so activation memory is almost unchanged; gradient checkpointing addresses that.

**Q: With LoRA, is the base model's behaviour preserved?**
> The base weights are untouched, so disabling or unloading the adapter gives back the base model exactly. With the adapter enabled the model can still forget; the degree depends on rank, learning rate and data.

**Q: What does rank 1 versus rank 64 mean in practice?**
> Rank bounds the dimension of the update subspace per matrix. Low ranks suffice for style and format changes; harder shifts (new domain, maths, code, multilingual) benefit from higher rank or more target modules. Rank also scales adapter size and a little compute.

**Q: Why does LoRA training typically use a higher learning rate than full fine-tuning?**
> The adapter starts at zero and has few parameters, and the α/r scale shrinks the update, so it needs larger steps (around 1e-4 to 2e-4) to move meaningfully, versus 1e-5 to 2e-5 for full fine-tuning where every weight moves.

```python setup
# --- LearnHub fine-tuning lab: a tiny character language model in numpy ---
# embeddings (V x D) -> concat of CTX chars -> tanh hidden layer W1 -> output W2 -> softmax
import numpy as np
OLD = "the cat sat on the mat. the dog sat on the log. the cat and the dog nap. "
NEW = "a fox ran to a box. a hen ran to a pen. a fox and a hen run. "
VOCAB = sorted(set(OLD + NEW))
stoi = {c: i for i, c in enumerate(VOCAB)}
V, CTX, D, H = len(VOCAB), 3, 8, 32

def make_xy(text):
    ids = [stoi[c] for c in text]
    X = np.array([ids[i:i + CTX] for i in range(len(ids) - CTX)])
    Y = np.array(ids[CTX:])
    return X, Y

def init_model(seed=0):
    r = np.random.default_rng(seed)
    return {"E": r.normal(0, 0.5, (V, D)), "W1": r.normal(0, 0.3, (CTX * D, H)),
            "b1": np.zeros(H), "W2": r.normal(0, 0.3, (H, V)), "b2": np.zeros(V)}

def copy_model(p):
    return {k: v.copy() for k, v in p.items()}

def eff_W1(p, lora=None):
    if lora is None:
        return p["W1"]
    return p["W1"] + lora["scale"] * (lora["A"] @ lora["B"])

def softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)

def forward(p, X, lora=None):
    x = p["E"][X].reshape(len(X), -1)
    h = np.tanh(x @ eff_W1(p, lora) + p["b1"])
    return x, h, h @ p["W2"] + p["b2"]

def loss_grads(p, X, Y, mask=None, lora=None):
    x, h, logits = forward(p, X, lora)
    P = softmax(logits)
    n = len(Y)
    w = np.ones(n) if mask is None else np.asarray(mask, dtype=float)
    tot = w.sum()
    loss = float(-(w * np.log(P[np.arange(n), Y] + 1e-12)).sum() / tot)
    d = P.copy(); d[np.arange(n), Y] -= 1; d *= (w / tot)[:, None]
    g = {"W2": h.T @ d, "b2": d.sum(0)}
    dh = (d @ p["W2"].T) * (1 - h ** 2)
    g["b1"] = dh.sum(0)
    dW1 = x.T @ dh
    g["W1"] = dW1
    dx = dh @ eff_W1(p, lora).T
    g["E"] = np.eye(V)[X.reshape(-1)].T @ dx.reshape(-1, D)
    if lora is not None:
        g["A"] = lora["scale"] * dW1 @ lora["B"].T
        g["B"] = lora["scale"] * lora["A"].T @ dW1
    return loss, g

def evaluate(p, text, lora=None):
    X, Y = make_xy(text)
    return loss_grads(p, X, Y, lora=lora)[0]

class Adam:
    def __init__(self, lr=0.01, b1=0.9, b2=0.999, eps=1e-8):
        self.lr, self.b1, self.b2, self.eps, self.t, self.m, self.v = lr, b1, b2, eps, 0, {}, {}
    def step(self, params, grads, keys):
        self.t += 1
        for k in keys:
            if k not in self.m:
                self.m[k] = np.zeros_like(params[k]); self.v[k] = np.zeros_like(params[k])
            self.m[k] = self.b1 * self.m[k] + (1 - self.b1) * grads[k]
            self.v[k] = self.b2 * self.v[k] + (1 - self.b2) * grads[k] ** 2
            mh = self.m[k] / (1 - self.b1 ** self.t); vh = self.v[k] / (1 - self.b2 ** self.t)
            params[k] -= self.lr * mh / (np.sqrt(vh) + self.eps)

def train(p, text, steps=300, lr=0.01, keys=("E", "W1", "b1", "W2", "b2"), lora=None, mask=None):
    X, Y = make_xy(text) if isinstance(text, str) else text
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = loss_grads(p, X, Y, mask=mask, lora=lora)
        if lora is None:
            opt.step(p, g, keys)
        else:
            opt.step(lora, g, ("A", "B"))
    return loss

def pretrained():
    p = init_model(0)
    train(p, OLD, steps=150, lr=0.05)
    return p

def n_params(p, keys=None):
    return int(sum(v.size for k, v in p.items() if keys is None or k in keys))
def generate(p, prompt, n=20, lora=None):
    out = prompt
    for _ in range(n):
        X = np.array([[stoi[c] for c in out[-CTX:]]])
        out += VOCAB[int(forward(p, X, lora)[2][0].argmax())]   # greedy decoding
    return out
# --- end lab ---
```

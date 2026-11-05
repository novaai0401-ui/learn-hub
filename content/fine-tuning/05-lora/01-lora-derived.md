---
title: LoRA, derived
description: Why weight updates are low rank, the factorisation W + (alpha/r) B A, initialisation, parameter counts, and evidence from the singular values of a real fine-tuning update.
minutes: 16
objectives:
  - Derive LoRA from the low-rank update hypothesis
  - Explain B = 0 initialisation and the alpha / r scaling
  - Count LoRA parameters for any matrix and rank
---

## Explain it like I'm 10

Changing every number in a giant model is expensive. LoRA is a shortcut based on one observation: the change fine-tuning needs is usually simple, so it can be described with far fewer numbers. LoRA freezes the original and trains only two thin pieces whose product is the change.

Think of a huge mosaic wall. Instead of repainting thousands of tiles one by one, you lay a thin, clear sheet on top with a simple pattern made from a few thin strips: a few columns of colours and a few rows of strengths. Multiplied together they tint every tile; the number of strips is the rank. The wall is untouched, and the sheet peels off.

Tiny example: a grid of 4,096 by 4,096 numbers has about 16.8 million entries. LoRA with rank 16 uses two thin strips totalling about 131,000 numbers, under 1% of the size. The second strip starts at zero, so on day one the sheet is perfectly clear and the model behaves exactly like before.

Words to know:
- **Matrix**: a grid of numbers; a model's layers are mostly matrices.
- **Rank**: how many independent patterns a matrix can express; low rank means simple.
- **LoRA (low-rank adaptation)**: training two small matrices A and B whose product is the update.
- **Alpha**: a constant that, divided by the rank, sets how strongly the update is applied.
- **Merging**: adding the update into the original grid so serving needs no extra step.
- **Singular values**: numbers that measure how much each independent pattern contributes.

## The hypothesis

Fine-tuning changes a pretrained weight matrix `W₀ ∈ ℝ^{d×k}` into `W₀ + ΔW`. Aghajanyan et al. (2020) showed
pretrained models have a low **intrinsic dimension**: a task can be learned by optimizing in a small random
subspace. Hu et al. (2021, LoRA) hypothesised that **ΔW itself has low rank**, so instead of learning `d·k`
numbers, learn a factorisation:

```
ΔW = B A        B ∈ ℝ^{d×r},  A ∈ ℝ^{r×k},  r ≪ min(d, k)

h = W₀ x + ΔW x = W₀ x + (α / r) · B (A x)
```

* `W₀` is **frozen**. Only `A` and `B` receive gradients and optimizer state.
* Parameters per matrix: `r (d + k)` instead of `d k`. For a 4096×4096 projection with r = 16: 131,072 vs 16,777,216,
  that is 0.78 %.
* **Initialisation**: `A` random (Kaiming-uniform in PEFT), `B = 0`. So `ΔW = 0` at step 0 and the adapted model
  starts exactly equal to the base model. If both were random, training would start from a corrupted model;
  if both were zero, the gradients of both would be zero forever (each one's gradient is proportional to the other).
* **Scaling** `α / r`: `α` (`lora_alpha`) is a constant. Dividing by `r` keeps the update magnitude roughly
  stable when you change `r`, so you do not have to re-tune the learning rate for every rank. rsLoRA (Kalajdzievski, 2023)
  argues `α / √r` is the right scaling for large ranks; PEFT exposes it as `use_rslora=True`.
* **No inference latency** once merged: `W = W₀ + (α/r) B A` is an ordinary matrix of the same shape.

Shapes in code: PyTorch `nn.Linear` stores `weight` as `(out, in)` and computes `x Wᵀ`, so PEFT's `lora_A` is
`Linear(in → r)` and `lora_B` is `Linear(r → out)`. The lab uses `x @ W` with `W` of shape `(in, out)`, so there the
update is `A @ B` with `A: (in, r)` and `B: (r, out)`. Same maths, transposed.

## Evidence: the spectrum of a real update

Run a full fine-tune of the lab model, take `ΔW₁ = W₁(after) − W₁(before)` and look at its singular values.
If the hypothesis holds, a few directions carry most of the update's energy.

```python run
base = pretrained()
p = copy_model(base)
train(p, NEW, steps=150, lr=0.01, keys=("W1",))     # fine-tune W1 only, so the whole change lives in one matrix
dW = p["W1"] - base["W1"]
U, S, Vt = np.linalg.svd(dW, full_matrices=False)
energy = np.cumsum(S ** 2) / np.sum(S ** 2)
print("shape", dW.shape, "full rank", min(dW.shape), " NEW before", round(evaluate(base, NEW), 3),
      "after", round(evaluate(p, NEW), 3))
for r in [1, 2, 4, 8]:
    q = copy_model(base)
    q["W1"] = base["W1"] + (U[:, :r] * S[:r]) @ Vt[:r]   # best rank-r approximation (Eckart-Young)
    print(f"rank {r}: {energy[r - 1]:.1%} of the energy, base + rank-{r} part gives NEW {evaluate(q, NEW):.3f}")
```

The spectrum is not flat: one third of the directions (rank 8 of 24) carry most of the energy and recover
most of the gain (from about 10.4 down to about 0.7, versus 0.44 for the full update). In this 24×32 toy the
decay is gentle; in real LLMs, with matrices of 4096×4096 and up, the useful rank is a far smaller *fraction*
of the dimension, which is why r = 8 to 64 works. Note also that LoRA does not compute this SVD after the fact;
it **constrains training** to rank-r updates from the start and lets gradient descent find the subspace,
which usually does better than truncating a full update.

## Exercise: count parameters

Write `lora_params(d, k, r)` and print the trainable LoRA parameters, and the percentage of the frozen matrix,
for a 4096×4096 matrix at r = 8 and a 4096×14336 MLP matrix at r = 16, formatted like `262144 1.5625%`.

```python exercise id=count
def lora_params(d, k, r):
    # TODO
    return 0

for d, k, r in [(4096, 4096, 8), (4096, 14336, 16)]:
    n = lora_params(d, k, r)
    print(n, f"{100 * n / (d * k):.4f}%")
```

```text expect id=count
65536 0.3906%
294912 0.5022%
```

```python solution id=count
def lora_params(d, k, r):
    return r * (d + k)

for d, k, r in [(4096, 4096, 8), (4096, 14336, 16)]:
    n = lora_params(d, k, r)
    print(n, f"{100 * n / (d * k):.4f}%")
```

## Exercise: why B starts at zero

Build a LoRA pair for the lab's `W1` (`A` random with std 0.1, rank 4, scale 2) once with `B = 0` and once with
`B` random (std 1.0, from the same generator, drawn after `A`). Print the `OLD` loss of the adapted model at
step 0 for both, with 3 decimals, as `zero=... random=...`.

```python exercise id=bzero
base = pretrained()
rng = np.random.default_rng(0)
A = rng.normal(0, 0.1, (CTX * D, 4))
B_rand = rng.normal(0, 1.0, (4, H))
# TODO: build lora dicts {"A":..., "B":..., "scale": 2.0} and evaluate OLD with each
print("zero=? random=?")
```

```text expect id=bzero
zero=0.193 random=0.275
```

```python solution id=bzero
base = pretrained()
rng = np.random.default_rng(0)
A = rng.normal(0, 0.1, (CTX * D, 4))
B_rand = rng.normal(0, 1.0, (4, H))
zero = evaluate(base, OLD, lora={"A": A, "B": np.zeros((4, H)), "scale": 2.0})
rand = evaluate(base, OLD, lora={"A": A, "B": B_rand, "scale": 2.0})
print(f"zero={zero:.3f} random={rand:.3f}")
```

## Interview check

**Q: Write the LoRA forward pass and say which parts are trained.**
> h = W₀x + (α/r)·B(Ax). W₀ (d×k) is frozen; A (r×k) and B (d×r) are trained. Only r(d+k) parameters per adapted matrix get gradients and optimizer state.

**Q: Why initialise B to zero and A randomly?**
> So ΔW = BA = 0 and the model starts identical to the base. A must be non-zero, otherwise ∂L/∂B = (α/r)·(∂L/∂h)(Ax)ᵀ would be zero and nothing would train; with B = 0, A gets zero gradient on step one but B does not, and from step two both move.

**Q: What does alpha do?**
> The update is scaled by α/r. It acts like a learning-rate multiplier for the adapter and, because it is divided by r, keeps the update scale roughly constant when you change the rank. Common settings are α = r or α = 2r; rsLoRA uses α/√r for stability at high ranks.

**Q: Why is LoRA a reasonable assumption? Any evidence?**
> Pretrained models have low intrinsic dimension (Aghajanyan et al.), and the singular values of full fine-tuning updates decay quickly, so most of the update lies in a few directions. LoRA's paper showed ranks as low as 1 to 8 matching full fine-tuning on many benchmarks, though large distribution shifts (new languages, continued pretraining, code or maths at scale) can need higher rank or full fine-tuning.

**Q: Does LoRA add inference latency?**
> Not if you merge: W = W₀ + (α/r)BA has the same shape, so serving cost is identical. Unmerged (for adapter swapping) it adds two small matmuls per adapted layer, a small overhead.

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

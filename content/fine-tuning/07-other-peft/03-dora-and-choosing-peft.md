---
title: DoRA and choosing a PEFT method
description: Weight-decomposed low-rank adaptation (magnitude and direction), the magnitude/direction analysis that motivated it, its forward pass in numpy, and a decision table for PEFT methods.
minutes: 15
objectives:
  - Decompose a weight matrix into magnitude and direction
  - Implement the DoRA forward pass, derive its magnitude and direction gradients and train it on the lab model
  - Choose between LoRA, QLoRA, DoRA, IA3, prompt tuning and full fine-tuning
---

## Explain it like I'm 10

Every column of a weight matrix is like an arrow: it has a length and a direction. DoRA trains these two things separately: the length gets its own simple number, and LoRA changes only the direction. The second half of this lesson is a guide to picking the right cheap method for your situation.

Think of an arrow on a map. You can turn it to point somewhere new, and you can make it longer or shorter. Plain LoRA tends to change both together in a fixed way. DoRA has one hand for turning and another hand for stretching, which can be closer to how full training behaves.

Tiny example: an arrow going 3 steps right and 4 steps up has length 5. Its direction is "0.6 right, 0.8 up". DoRA stores 5 as the magnitude and the direction separately, and can stretch it to length 6 without turning it.

Words to know:
- **Magnitude**: the length of a column of a weight matrix.
- **Direction**: which way the column points, with length set to 1.
- **Column norm**: the formula for that length.
- **DoRA**: weight-decomposed LoRA, which learns magnitude separately from a LoRA-based direction.
- **Orthogonal**: at right angles; the direction's gradient only turns, it never stretches.
- **Choosing a PEFT method**: matching LoRA, QLoRA, DoRA, IA3, prompt tuning or full training to memory, data and quality needs.

## The decomposition

DoRA (Liu et al., 2024) writes each weight matrix as **magnitude times direction**, column by column:

```
W = m · V / ‖V‖_c          m ∈ ℝ^{1×k}: per-column norms     ‖V‖_c: column-wise L2 norm

DoRA:  W' = m · (W₀ + s·B A) / ‖W₀ + s·B A‖_c        trainable: m and the LoRA pair (B, A)
```

At init `m = ‖W₀‖_c` and `B = 0`, so `W' = W₀` exactly. LoRA updates magnitude and direction together through one
low-rank product; DoRA lets the magnitude move freely (k extra parameters per matrix) and uses LoRA for the direction.
The paper's analysis found full fine-tuning tends to make large direction changes with small magnitude changes (or
vice versa), whereas LoRA couples them proportionally; DoRA's learning pattern looks more like full fine-tuning, and it
reports consistent gains over LoRA at the same rank, notably at low rank.

Costs: computing column norms every step (more memory and time; PEFT warns about overhead), and you should merge for
inference. In PEFT: `LoraConfig(..., use_dora=True)`.

```python run
import numpy as np
rng = np.random.default_rng(0)

def col_norm(W):
    return np.linalg.norm(W, axis=0, keepdims=True)    # W: (in, out); each output column is one "neuron"

def dora_weight(W0, m, A, B, s):
    V = W0 + s * A @ B
    return m * V / col_norm(V)

W0 = rng.normal(size=(6, 4))
A, B, s = rng.normal(size=(6, 2)), np.zeros((2, 4)), 1.0
m = col_norm(W0)
print("DoRA equals base at init:", np.allclose(dora_weight(W0, m, A, B, s), W0))

# magnitude / direction change of an update, the quantities from the DoRA paper's analysis
def mag_dir_change(W0, W1):
    dm = np.abs(col_norm(W1) - col_norm(W0)).mean()
    cos = (W0 * W1).sum(0) / (col_norm(W0) * col_norm(W1)).ravel()
    return dm, (1 - cos).mean()

B = rng.normal(0, 0.5, (2, 4))
lora_W = W0 + s * A @ B
dora_W = dora_weight(W0, m, A, B, s)                   # same direction change, magnitude kept at m
print("LoRA  update: dM=%.3f dD=%.3f" % mag_dir_change(W0, lora_W))
print("DoRA  update: dM=%.3f dD=%.3f" % mag_dir_change(W0, dora_W))
```

The DoRA weight has exactly the same **direction** as the LoRA weight (same `V`) but magnitude held at `m`; training
then moves `m` separately.

## Training DoRA on the lab model

A forward pass that starts at the base model is half the story; an interviewer will ask how the magnitude and the
direction actually get gradients. With `W' = m · V / n`, `V = W₀ + s·A B` and `n = ‖V‖_c` (lab convention `x @ W`, so each
**column** of `W₁` is one hidden unit), take `G = ∂L/∂W'` from ordinary backprop and `V̂ = V / n`:

```
∂L/∂m = Σ_rows G ⊙ V̂                      (one number per column: how much the loss wants that unit longer)
∂L/∂V = (m / n) · (G − V̂ ⊙ ∂L/∂m)         (G with its component along V̂ removed: only the direction changes)
∂L/∂A = s · (∂L/∂V) Bᵀ      ∂L/∂B = s · Aᵀ (∂L/∂V)      (then exactly the LoRA formulas)
```

The projection in the second line is the whole point of DoRA: the LoRA pair can only rotate each column, and the
separately trained `m` stretches it. (The paper and PEFT treat `n` as a constant in backward, "detaching" it, to save
memory; the cell below uses the exact gradient and checks it against finite differences.)

```python run
def dora_forward_W(W0, dora):
    V = W0 + dora["scale"] * dora["A"] @ dora["B"]
    n = np.linalg.norm(V, axis=0, keepdims=True)
    return dora["m"] * V / n, V, n

def dora_loss_grads(p, X, Y, dora):
    Wp, V, n = dora_forward_W(p["W1"], dora)
    q = dict(p); q["W1"] = Wp
    loss, g = loss_grads(q, X, Y)
    G = g["W1"]                                   # dL/dW' from ordinary backprop
    Vh = V / n
    dm = (G * Vh).sum(0, keepdims=True)           # dL/dm
    dV = (dora["m"] / n) * (G - Vh * dm)          # through the column normalisation
    return loss, {"m": dm, "A": dora["scale"] * dV @ dora["B"].T, "B": dora["scale"] * dora["A"].T @ dV}

base = pretrained()
X, Y = make_xy(OLD)        # check on OLD: on NEW some probabilities underflow the lab's 1e-12 log guard
rng = np.random.default_rng(2)
d0 = {"A": rng.normal(0, 0.3, (CTX * D, 2)), "B": rng.normal(0, 0.3, (2, H)), "scale": 2.0,
      "m": np.linalg.norm(base["W1"], axis=0, keepdims=True) * 1.1}
loss, g = dora_loss_grads(base, X, Y, d0)
eps = 1e-6
for key, idx in [("m", (0, 3)), ("A", (5, 1)), ("B", (1, 7))]:
    d1 = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in d0.items()}; d1[key][idx] += eps
    print(key, "analytic", round(float(g[key][idx]), 6), "numeric", round((dora_loss_grads(base, X, Y, d1)[0] - loss) / eps, 6))

def train_dora(p, text, r, steps=150, lr=0.01):
    X, Y = make_xy(text)
    rng = np.random.default_rng(1)
    dora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, r)), "B": np.zeros((r, H)), "scale": 2.0,
            "m": np.linalg.norm(p["W1"], axis=0, keepdims=True)}
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = dora_loss_grads(p, X, Y, dora)
        opt.step(dora, g, ("m", "A", "B"))
    return dora

def eval_dora(p, text, dora):
    q = dict(p); q["W1"] = dora_forward_W(p["W1"], dora)[0]
    return evaluate(q, text)

print(f"{'method':10s} trainable  NEW    OLD")
for r in [1, 2, 4]:
    rng = np.random.default_rng(1)
    lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, r)), "B": np.zeros((r, H)), "scale": 2.0}
    train(base, NEW, steps=150, lr=0.01, lora=lora)
    dora = train_dora(base, NEW, r)
    print(f"LoRA r={r}   {lora['A'].size + lora['B'].size:5d}   {evaluate(base, NEW, lora):.3f}  {evaluate(base, OLD, lora):.3f}")
    print(f"DoRA r={r}   {dora['A'].size + dora['B'].size + dora['m'].size:5d}   {eval_dora(base, NEW, dora):.3f}  {eval_dora(base, OLD, dora):.3f}")
```

How to read it: the gradient check passes, so the magnitude/direction gradients are right. DoRA has `H = 32` extra
trainable numbers (one magnitude per column) and starts exactly at the base. On this toy it does **not** beat LoRA
across the board: at r = 1 and 2 it ends with a slightly higher `NEW` loss but forgets `OLD` less, and at r = 4 it wins on
`NEW`. That is the honest picture: the paper's gains (around +1 to +4 points on commonsense and instruction benchmarks
at equal rank, largest at low rank) are averages over large models and tasks, not a guarantee. Treat DoRA as one more
row in your sweep, measured on the same task and general evals.

## Exercise: the magnitude gradient

For `W'= m · V / ‖V‖_c` with the given `V`, `m` and upstream gradient `G = ∂L/∂W'`, compute `∂L/∂m = Σ_rows G ⊙ V̂` and
`∂L/∂V = (m / n)(G − V̂ ⊙ ∂L/∂m)`. Print `∂L/∂m` and `∂L/∂V` rounded to 4 decimals, then check that `∂L/∂V` is orthogonal
to every column of `V` (print the column dot products rounded to 6 decimals; `-0.0` and `0.0` are both fine, so use
`+ 0.0` to normalise).

```python exercise id=dora-mag
import numpy as np
V = np.array([[3.0, 0.0], [4.0, 2.0]])          # column norms 5 and 2
m = np.array([[10.0, 1.0]])
G = np.array([[1.0, 2.0], [0.0, -1.0]])
# TODO: n, V_hat, dm, dV
dm = np.zeros((1, 2)); dV = np.zeros((2, 2))
print(np.round(dm, 4).tolist())
print(np.round(dV, 4).tolist())
print((np.round((dV * V).sum(0), 6) + 0.0).tolist())
```

```text expect id=dora-mag
[[0.6, -1.0]]
[[1.28, 1.0], [-0.96, 0.0]]
[0.0, 0.0]
```

```python solution id=dora-mag
import numpy as np
V = np.array([[3.0, 0.0], [4.0, 2.0]])          # column norms 5 and 2
m = np.array([[10.0, 1.0]])
G = np.array([[1.0, 2.0], [0.0, -1.0]])
n = np.linalg.norm(V, axis=0, keepdims=True)
Vh = V / n
dm = (G * Vh).sum(0, keepdims=True)
dV = (m / n) * (G - Vh * dm)
print(np.round(dm, 4).tolist())
print(np.round(dV, 4).tolist())
print((np.round((dV * V).sum(0), 6) + 0.0).tolist())
```

By hand, column 1: `V̂ = (0.6, 0.8)`, `∂L/∂m = 1·0.6 + 0·0.8 = 0.6`; `G − 0.6·V̂ = (0.64, −0.48)`; times `m/n = 2` gives
`(1.28, −0.96)`. Column 2: `V̂ = (0, 1)`, `∂L/∂m = −1`; `G + V̂ = (2, 0)`; times `1/2` gives `(1, 0)`.

## Choosing a PEFT method

| Situation | Choice |
|---|---|
| Default for SFT / DPO on 1B to 70B models | **LoRA**, r 16 to 64, all linear layers |
| GPU memory is the constraint | **QLoRA** (NF4 base) |
| LoRA quality is just short at low rank, can afford ~10 to 20 % more training compute | **DoRA** (or rsLoRA with higher rank) |
| Thousands of tiny per-tenant adaptations, few examples | **IA3** or prompt tuning |
| Large domain shift, continued pretraining, maximal quality, budget available | **full fine-tuning** |
| Many tasks on one shared base at serving time | LoRA adapters with multi-LoRA serving (module 13) |

Other names you may hear: **AdaLoRA** (adaptive rank allocation across layers by importance), **LoRA+** (higher
learning rate for B than A), **PiSSA** (initialise A, B from the principal singular vectors of W₀), **LoftQ**
(initialisation that compensates for quantization error), **VeRA** (shared random A, B with learned scaling vectors),
**GaLore** (full-parameter training with low-rank *gradient* projection to save optimizer memory).

## Exercise: recompose a matrix

Return `(m, V_unit)` such that `m * V_unit == W`, where `m` is the column norm (shape `(1, k)`) and `V_unit` has unit
columns. Print the reconstruction check and the norms of `V_unit`'s columns rounded to 4 decimals.

```python exercise id=decompose
import numpy as np
W = np.array([[3.0, 0.0, 1.0], [4.0, 2.0, -1.0]])

def decompose(W):
    # TODO
    return np.ones((1, W.shape[1])), W

m, Vu = decompose(W)
print(np.allclose(m * Vu, W), np.round(np.linalg.norm(Vu, axis=0), 4).tolist(), np.round(m, 4).tolist())
```

```text expect id=decompose
True [1.0, 1.0, 1.0] [[5.0, 2.0, 1.4142]]
```

```python solution id=decompose
import numpy as np
W = np.array([[3.0, 0.0, 1.0], [4.0, 2.0, -1.0]])

def decompose(W):
    m = np.linalg.norm(W, axis=0, keepdims=True)
    return m, W / m

m, Vu = decompose(W)
print(np.allclose(m * Vu, W), np.round(np.linalg.norm(Vu, axis=0), 4).tolist(), np.round(m, 4).tolist())
```

## Interview check

**Q: Explain DoRA in two sentences.**
> DoRA decomposes each weight into a per-column magnitude vector and a unit-norm direction matrix, trains the magnitude directly and updates the direction with LoRA. This decoupling mimics full fine-tuning's learning pattern and typically beats LoRA at the same rank.

**Q: What does DoRA cost relative to LoRA?**
> A magnitude vector per adapted matrix (negligible parameters) plus recomputing column norms of W₀ + sBA each step, which adds memory and time. Merge it for inference, since unmerged DoRA is slower than unmerged LoRA.

**Q: Is DoRA initialised to the base model?**
> Yes. m is set to the column norms of W₀ and B = 0, so W' = m·W₀/‖W₀‖ = W₀.

**Q: What is rsLoRA and how does it differ from DoRA?**
> rsLoRA only changes the scaling from α/r to α/√r so high ranks keep learning effectively. DoRA changes the parameterisation into magnitude and direction. They address different issues and can be combined in PEFT.

**Q: Give a PEFT method that saves optimizer memory while still updating all weights.**
> GaLore: projects gradients into a low-rank subspace for the optimizer state, updating full weights. It targets memory during pretraining or full fine-tuning rather than producing a small adapter.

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

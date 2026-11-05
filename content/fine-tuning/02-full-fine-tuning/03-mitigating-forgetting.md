---
title: Mitigating forgetting
description: Replay (data mixing), regularizing toward the pretrained weights (L2-SP and EWC), lower learning rates, freezing and adapters, each tested on the lab model.
minutes: 16
objectives:
  - Implement replay mixing and an L2-SP penalty and measure their effect
  - Explain EWC and why the Fisher information weights the penalty
  - Choose a mitigation for a given production constraint
---

## Explain it like I'm 10

If new training can erase old skills, how do we stop it? There is a menu of tricks: keep showing some old examples, move the numbers less, tie them to where they started, lock some of them, or add small removable parts instead of changing the original.

Think of learning a new language while keeping your old one. You could keep chatting in your old language every day (replay). You could study the new one gently instead of cramming (a lower learning rate). Or imagine a rubber band tying each habit to where it started: you can stretch it, but it pulls you back (L2-SP). A smarter band is stiffer for the habits that matter most (EWC).

Tiny example: if 1 sentence in every 5 that our toy model trains on is an old cat sentence, its cat score stays much healthier, while its fox score barely changes.

Words to know:
- **Replay (data mixing)**: mixing some old-style examples into the new training data.
- **L2-SP**: a penalty that grows the further numbers move from their pretrained values.
- **Weight decay**: a different penalty that pulls numbers toward zero, which would erase knowledge.
- **EWC**: like L2-SP, but each number's band is as stiff as that number is important to the old task.
- **Fisher information**: a measure of how much the old task cares about each number.
- **PEFT**: training a small add-on while leaving the original model untouched.

## The menu

| Mitigation | Idea | Cost |
|---|---|---|
| **Replay / data mixing** | mix general (old-distribution) data into the fine-tuning set, for example 5 to 30 % | more tokens per step; needs representative general data |
| **Lower learning rate, fewer epochs** | move the weights less | may under-fit the new task |
| **L2-SP** | add `λ/2 · ‖θ − θ₀‖²` to the loss: stay close to the pretrained weights | one hyperparameter λ, a copy of θ₀ |
| **EWC** (elastic weight consolidation) | like L2-SP, but each weight is weighted by its Fisher information `F_i` (how much the old loss cares about it) | must estimate F on old data |
| **Freezing** | do not update some layers | less capacity |
| **PEFT (LoRA, adapters)** | train a small add-on; the base weights stay bit-identical and you can switch the adapter off | lower ceiling for big shifts |
| **Model merging** | interpolate the fine-tuned and base weights afterwards (module 11) | a quality/forgetting dial at zero training cost |

## Experiment: replay

```python run
base = pretrained()
for frac_old in [0.0, 0.25, 0.5]:
    # build a mixed corpus: NEW plus a slice of OLD of the requested relative size
    n_old = int(len(OLD) * frac_old)
    mixed = NEW + OLD[:n_old]
    p = copy_model(base)
    train(p, mixed, steps=150, lr=0.01)
    print(f"replay {frac_old:.2f}: NEW {evaluate(p, NEW):.3f}  OLD {evaluate(p, OLD):.3f}")
```

Even a partial slice of the old distribution holds the old loss down while the new loss barely changes: the
model can fit both because it has the capacity; it just had no reason to keep the old behaviour.
In LLM recipes the replay data is a sample of the original SFT mix or general chat data.

## L2-SP: a spring back to the pretrained weights

Add `λ/2 · Σ (θ − θ₀)²` to the loss. Its gradient is `λ (θ − θ₀)`, so each step is pulled back toward θ₀.
This differs from ordinary weight decay, which pulls toward **zero** (and would destroy pretrained knowledge).

**EWC** (Kirkpatrick et al., 2017) uses `λ/2 · Σ F_i (θ_i − θ₀,i)²` where `F_i ≈ E[(∂ log p / ∂θ_i)²]` on the
old data, the diagonal of the Fisher information. Weights that matter for the old task get a stiff spring,
irrelevant weights are free to move. With an LLM, the "old task" data is usually unavailable or enormous,
which is why EWC is rare in practice and replay plus PEFT dominate.

```python exercise id=l2sp
base = pretrained()
KEYS = ("E", "W1", "b1", "W2", "b2")

def train_l2sp(p, theta0, text, lam, steps=150, lr=0.01):
    X, Y = make_xy(text)
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = loss_grads(p, X, Y)
        # TODO: add the L2-SP gradient lam * (p[k] - theta0[k]) to every g[k] in KEYS
        opt.step(p, g, KEYS)

for lam in [0.0, 0.01, 0.1]:
    p = copy_model(base)
    train_l2sp(p, base, NEW, lam)
    print(f"lam={lam}: NEW {evaluate(p, NEW):.3f} OLD {evaluate(p, OLD):.3f}")
```

```text expect id=l2sp
lam=0.0: NEW 0.175 OLD 1.181
lam=0.01: NEW 0.215 OLD 0.667
lam=0.1: NEW 0.511 OLD 0.467
```

```python solution id=l2sp
base = pretrained()
KEYS = ("E", "W1", "b1", "W2", "b2")

def train_l2sp(p, theta0, text, lam, steps=150, lr=0.01):
    X, Y = make_xy(text)
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = loss_grads(p, X, Y)
        for k in KEYS:
            g[k] = g[k] + lam * (p[k] - theta0[k])
        opt.step(p, g, KEYS)

for lam in [0.0, 0.01, 0.1]:
    p = copy_model(base)
    train_l2sp(p, base, NEW, lam)
    print(f"lam={lam}: NEW {evaluate(p, NEW):.3f} OLD {evaluate(p, OLD):.3f}")
```

Larger λ keeps `OLD` closer to its original loss and costs some `NEW` loss: a trade-off dial, like replay.

## Exercise: pick a checkpoint

You have `(NEW loss, OLD loss)` per checkpoint. Choose the checkpoint with the lowest `NEW` loss among those whose
`OLD` loss is at most `0.8`; return its index, or `-1` if none qualifies.

```python exercise id=pick
def pick(ckpts, max_old=0.8):
    # TODO
    return -1

ckpts = [(2.27, 0.30), (0.95, 0.55), (0.40, 0.79), (0.20, 1.10), (0.18, 1.30)]
print(pick(ckpts), pick(ckpts, 0.5), pick(ckpts, 0.2))
```

```text expect id=pick
2 0 -1
```

```python solution id=pick
def pick(ckpts, max_old=0.8):
    ok = [(new, i) for i, (new, old) in enumerate(ckpts) if old <= max_old]
    return min(ok)[1] if ok else -1

ckpts = [(2.27, 0.30), (0.95, 0.55), (0.40, 0.79), (0.20, 1.10), (0.18, 1.30)]
print(pick(ckpts), pick(ckpts, 0.5), pick(ckpts, 0.2))
```

## Interview check

**Q: Your fine-tuned support model lost its ability to refuse unsafe requests. Name three fixes.**
> Mix safety and general SFT data (replay) into the training set, lower the learning rate or epochs, and use LoRA so the base is untouched and you can merge at a lower weight. Then add a safety regression suite as a release gate.

**Q: How is L2-SP different from weight decay?**
> Weight decay pulls parameters toward zero; L2-SP pulls them toward the pretrained values θ₀. For fine-tuning, decay toward zero erases knowledge, while L2-SP penalizes only the change from the starting point.

**Q: What does EWC add over L2-SP?**
> Per-parameter stiffness from the diagonal Fisher information on the old task: parameters important for the old task are constrained strongly, unimportant ones can move freely. It needs old-task data to estimate the Fisher, which is why it is uncommon for LLMs.

**Q: How much replay data should you mix in?**
> There is no universal number; 5 to 30 % general data is a common starting range. Tune it like any hyperparameter against the two evals: raise it if the general suite regresses, lower it if the task metric suffers.

**Q: Does LoRA eliminate forgetting?**
> It eliminates it for the base model, because the base weights are not changed and the adapter can be disabled. With the adapter on, the adapted model can still forget; Biderman et al. (2024, "LoRA Learns Less and Forgets Less") found LoRA usually forgets less than full fine-tuning but also learns less on large shifts.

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

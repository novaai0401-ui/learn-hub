---
title: The lab model
description: The tiny numpy character language model, with hand-written backprop and Adam, that every experiment in this track pretrains and then fine-tunes.
minutes: 15
objectives:
  - Read the lab model's forward pass, loss and gradients
  - Pretrain it on the "old" corpus and measure loss and perplexity on both corpora
  - Know where the simulation simplifies a real transformer
---

## Explain it like I'm 10

It is hard to watch a giant model learn, because it needs expensive computers. So this track uses a pocket-sized model with about 1,600 numbers inside that trains in under a second on a normal laptop. Everything we try on it uses the same maths as the big ones.

Think of a toy train set. It is not a real railway, but the tracks, switches and signals behave the same way, so you can safely see what happens when you change something.

The toy model reads three letters and guesses the next one. We first teach it sentences about cats and dogs ("the cat sat on the mat"). Then we show it sentences about foxes and hens it has never seen, and measure how badly it guesses. That gap is what fine-tuning must close.

Where the picture stops working: the toy has no attention, so it cannot look far back in a sentence like a real transformer can.

Words to know:
- **Character-level model**: a model that predicts one letter at a time instead of whole words.
- **Gradient**: the direction each number should move to make the loss smaller.
- **Backprop**: the method for calculating those gradients, written by hand here.
- **Adam**: a popular rule for how big a step each number takes.
- **Cross-entropy**: the standard loss for guessing; confident wrong guesses cost the most.
- **Perplexity**: roughly "how many choices the model feels stuck between"; 1 means certain.

## Why a tiny model

Fine-tuning claims like "it forgets the old task" or "LoRA rank 1 is not enough" are only convincing when you
watch them happen. A real 1B-parameter model needs a GPU, so this track uses a **character-level neural
language model with about 1,600 parameters** (1,620: the run cell below prints it) that trains in a fraction of a second in numpy. It is not a
transformer (the previous track built one); it is the Bengio-style MLP language model: embed the last 3
characters, concatenate, one `tanh` hidden layer, softmax over the vocabulary. Everything we do to it
(full fine-tuning, LoRA on a weight matrix, prompt masking, distillation, merging) is the same maths you would
apply to the attention and MLP matrices of a transformer.

Two corpora play the roles of "pretraining" and "the new task":

* `OLD`: sentences about cats and dogs (`the cat sat on the mat. ...`)
* `NEW`: sentences about foxes and hens (`a fox ran to a box. ...`)

The hidden **setup** cell of each experiment lesson defines the lab. The important pieces:

```python
x = E[X].reshape(n, -1)              # (n, CTX*D) concatenated embeddings
h = tanh(x @ W1 + b1)                # (n, H)
logits = h @ W2 + b2                 # (n, V)
loss = mean over positions of -log softmax(logits)[target]     # optionally weighted by a mask
```

The gradients are written by hand (`loss_grads`), checked numerically below, and fed to a from-scratch
`Adam`. `pretrained()` trains a fresh model on `OLD` for 150 steps. `evaluate(p, text)` returns the average
cross-entropy in nats per character.

```python run
p = pretrained()
print("vocab size", V, "params", n_params(p))
for name, text in [("OLD", OLD), ("NEW", NEW)]:
    loss = evaluate(p, text)
    print(f"{name}: loss {loss:.4f} nats/char, perplexity {np.exp(loss):.2f}")
print(repr(generate(p, "the", 30)))
```

The model has nearly memorised `OLD` (perplexity close to 1) and is hopeless on `NEW`: it has never seen
`f`, `x`, `h` or `p` in these contexts. That is exactly the gap a fine-tune must close.

## Checking the gradients

Hand-written backprop is only trustworthy after a finite-difference check: nudge one weight by ε and compare the
change in loss with the analytic gradient.

```python run
p = init_model(0)
X, Y = make_xy(OLD)
loss, g = loss_grads(p, X, Y)
eps = 1e-6
for key, idx in [("W1", (3, 5)), ("W2", (7, 2)), ("E", (4, 1)), ("b1", (0,))]:
    q = copy_model(p); q[key][idx] += eps
    numeric = (loss_grads(q, X, Y)[0] - loss) / eps
    print(key, f"analytic {g[key][idx]:.6f}  numeric {numeric:.6f}")
```

## Where the simulation simplifies

* No attention, so no long context, KV cache or positional encoding. LoRA on `W1` stands in for LoRA on `q_proj`/`v_proj`.
* Full-batch training on ~70 positions, so there is no data loader, sampling noise or gradient accumulation.
* float64 everywhere; real training uses bf16 weights and activations with fp32 optimizer state.

## Exercise: perplexity and bits per character

Perplexity is `exp(loss)` when loss is in nats; bits per character is `loss / ln 2`. Print both for the
pretrained model on `NEW`, rounded to 2 decimals, in the form `ppl=... bpc=...`.

```python exercise id=ppl
p = pretrained()
loss = evaluate(p, NEW)
# TODO: compute ppl and bpc
print("ppl=? bpc=?")
```

```text expect id=ppl
ppl=31579.83 bpc=14.95
```

```python solution id=ppl
p = pretrained()
loss = evaluate(p, NEW)
ppl = np.exp(loss)
bpc = loss / np.log(2)
print(f"ppl={ppl:.2f} bpc={bpc:.2f}")
```

## Interview check

**Q: What does a loss of 0.19 nats per token mean?**
> Average negative log-likelihood of the correct next token is 0.19, so the model assigns it about e^-0.19 ≈ 0.83 probability on average (geometric mean). Perplexity is e^0.19 ≈ 1.2: the model is as uncertain as a uniform choice among 1.2 options.

**Q: Why check gradients with finite differences?**
> A sign or transpose bug in backprop still lets loss go down sometimes, just badly. Comparing (L(w+ε) − L(w))/ε with the analytic gradient catches those bugs. Frameworks with autograd make this unnecessary for standard layers, but it is still how you test custom kernels or custom losses.

**Q: Perplexity is about 31,000 on the new corpus. Is that surprising given 20 vocabulary items?**
> It means the model is confidently wrong, worse than uniform guessing (perplexity 20). Cross-entropy punishes confident mistakes heavily, which is why an over-fitted model can have worse loss than a random one on shifted data.

**Q: Why use cross-entropy loss rather than accuracy to monitor fine-tuning?**
> It is differentiable and measures calibrated confidence, not just the arg-max. Accuracy can stay flat while loss reveals the model becoming over-confident or under-confident, which is often the first sign of over-fitting or forgetting.

**Q: What would change if this were a transformer?**
> The forward pass (attention blocks, residuals, layer norms) and the number of matrices LoRA could target. The fine-tuning logic, losses, masks, optimizer and the forgetting and merging experiments are the same.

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

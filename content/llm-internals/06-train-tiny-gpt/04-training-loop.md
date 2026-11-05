---
title: The training loop, with eval loss
description: Train the numpy GPT end to end, watch training and validation loss, overfit a single batch as a debugging step, and read the curves like an engineer.
minutes: 18
objectives:
  - Run the complete training loop (batch, forward, backward, clip, AdamW, schedule)
  - Track training and validation loss and recognise overfitting
  - Use "overfit one batch" as the first debugging step for any new model
---

## Explain it like I'm 10

The training loop is the routine that repeats until the model learns: grab a batch, guess, measure the error, work out the gradients, cap them, take an AdamW step, adjust the speed, repeat. Every so often we also check the score on the test text the model never trains on.

It is like practising piano. You play a passage, notice mistakes, adjust, play again. Every week a teacher hears a piece you have not practised, to see if you really improved or only memorised one song.

Reading the two scores:
- Both scores falling: learning is going well.
- Practice score falling but test score rising: overfitting, the model is memorising instead of learning patterns.
- Both stuck high: something is too small or broken.

Golden debugging rule: first train on one tiny batch only. A correct model should be able to learn it almost perfectly. If it cannot, there is a bug.

Tiny example: with 15 possible characters, a fresh model's loss starts near the natural log of 15, about 2.71. It should fall fast from there.

Words to know:
- **Training loss**: error on the practice text.
- **Validation loss**: error on the held-out test text.
- **Overfitting**: learning the practice text by heart and doing worse on new text.
- **Underfitting**: not learning enough even on the practice text.
- **Early stopping**: keeping the version of the model from when the test score was best.
- **Checkpoint**: a saved copy of the model's numbers at some step.

## The loop

```text
for step in range(steps):
    x, y = get_batch("train")                  # (B, T) ids, y = x shifted by one
    logits, loss, cache = forward(params, x, y)
    grads = backward(params, cache)
    clip grads to global norm 1.0
    lr = warmup_cosine(step)
    AdamW update (decay on matrices only)
    every k steps: evaluate loss on train and val without updating
```

The hidden setup holds the model from the previous lesson plus `train(steps, seed, log, peak, every)`, which runs
exactly that loop with batch size 16, peak lr 1e-2, 20 warmup steps, cosine to 10%, clipping at 1.0 and AdamW
(b1 0.9, b2 0.95, wd 0.01). `eval_loss(p, split)` computes the mean loss over windows of a split.

```python run
def log(step, loss, p):
    print(f"step {step:>3} | batch {loss:.2f} | train {eval_loss(p, 'train'):.2f} | val {eval_loss(p, 'val'):.2f}")
p = train(200, log=log)
print("ln V =", round(float(np.log(V)), 2), "| params:", sum(v.size for v in p.values()))
print(sample(p, "the ", 40, temp=0.0))
```

You are watching a transformer learn. Loss starts at ln V (uniform guessing), drops fast as it learns character
frequencies and common bigrams, then slower as it learns words and the "sat on the" pattern. Greedy samples are
real phrases from the corpus.

## Reading the curves

* **Validation loss falls then rises while training loss keeps falling**: overfitting. Our 4k-parameter model on
  a 110-character training split memorises it; the validation text (the last 20 characters) contains
  combinations it has not seen. Remedies: more data (by far the best), smaller model, dropout, weight decay,
  early stopping on val loss.
* **Both plateau high**: underfitting or a bug. Bigger model, higher lr, check the data pipeline.
* **Loss spikes**: lr too high, missing warmup, bad batch; check the grad-norm log.
* **NaN**: overflow (fp16 without loss scaling, unmasked full rows, log of zero).

Large pretraining runs are usually *under*-fit: they see each token about once and val loss tracks train loss.
Overfitting is what you see when fine-tuning on small data, which is why small datasets get 1 to 3 epochs.

## Debugging step one: overfit one batch

Before training on everything, train on one fixed small batch. A correct model and backward pass drive the loss
close to zero within a hundred steps. If it cannot, there is a bug (wrong shift, wrong mask, wrong gradient,
lr too low). This single check catches most implementation errors.

## Exercise: overfit a single batch

Write your own loop (no `train()` helper): take one batch `xb, yb = get_batch(rng, B=4)` with
`rng = np.random.default_rng(3)` and `p = init(3)`. Run 150 AdamW steps at a constant lr of 1e-2
(b1 0.9, b2 0.95, eps 1e-8, no weight decay, no clipping) on that same batch. Print the initial loss to 2 dp and
whether the final loss is below 0.1.

```python exercise id=overfit
rng = np.random.default_rng(3); p = init(3)
xb, yb = get_batch(rng, B=4)
first = forward(p, xb, yb)[1]
# TODO: 150 AdamW steps on (xb, yb); keep the last loss in `last`
last = first
print(round(float(first), 2), bool(last < 0.1))
```

```text expect id=overfit
2.71 True
```

```python solution id=overfit
rng = np.random.default_rng(3); p = init(3)
xb, yb = get_batch(rng, B=4)
first = forward(p, xb, yb)[1]
m = {k: np.zeros_like(v) for k, v in p.items()}; s2 = {k: np.zeros_like(v) for k, v in p.items()}
for t in range(1, 151):
    _, last, cache = forward(p, xb, yb); g = backward(p, cache)
    for k in p:
        m[k] = 0.9 * m[k] + 0.1 * g[k]; s2[k] = 0.95 * s2[k] + 0.05 * g[k] ** 2
        p[k] -= 1e-2 * (m[k] / (1 - 0.9 ** t)) / (np.sqrt(s2[k] / (1 - 0.95 ** t)) + 1e-8)
print(round(float(first), 2), bool(last < 0.1))
```

The initial loss is 2.71 = ln 15: the uniform-guessing check passes before training starts.

## Exercise: early stopping

Train for 200 steps logging every 10 steps (`every=10`) and record the validation loss at each log point. Print
the step with the lowest validation loss, that loss (2 dp) and the final validation loss (2 dp). The best
checkpoint is well before the end: the model overfits, and early stopping would keep the step-90 weights.

```python exercise id=earlystop
history = []
def log(step, loss, p):
    pass  # TODO: append (step, eval_loss(p, "val"))
p = train(200, log=log, every=10)
best = (0, 0.0)
print(best[0], round(best[1], 2), round(history[-1][1], 2) if history else 0.0)
```

```text expect id=earlystop
90 0.94 1.31
```

```python solution id=earlystop
history = []
def log(step, loss, p):
    history.append((step, eval_loss(p, "val")))
p = train(200, log=log, every=10)
best = min(history, key=lambda h: h[1])
print(best[0], round(best[1], 2), round(history[-1][1], 2))
```

## The same loop in PyTorch (static)

```python
model = GPT(config).to("cuda"); model = torch.compile(model)
for step in range(max_steps):
    lr = lr_at(step); [g.__setitem__("lr", lr) for g in opt.param_groups]
    for micro in range(grad_accum):                      # gradient accumulation = bigger effective batch
        x, y = get_batch("train")
        with torch.autocast("cuda", dtype=torch.bfloat16):
            logits, loss = model(x, y)
        (loss / grad_accum).backward()
    norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step(); opt.zero_grad(set_to_none=True)
    if step % eval_interval == 0:
        model.eval()
        with torch.no_grad(): val = estimate_loss("val")
        model.train()
```

The full runnable version is `workbench/ai-lab/llm-internals/train_gpt.py`.

```python setup
import numpy as np
text = ("the cat sat on the mat. the dog sat on the log. "
        "the cat saw the dog. the dog saw the cat. "
        "a cat and a dog sat on a mat and a log. ")
chars = sorted(set(text)); V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}; itos = {i: c for c, i in stoi.items()}
data = np.array([stoi[c] for c in text])
n_train = int(0.85 * len(data)); train_data, val_data = data[:n_train], data[n_train:]
T, D, H, L = 8, 16, 2, 1
def init(seed=0):
    r = np.random.default_rng(seed); n = lambda *s: r.normal(0, 0.02, s)
    p = {"wte": n(V, D), "wpe": n(T, D), "lnf_g": np.ones(D), "lnf_b": np.zeros(D), "head": n(D, V)}
    for l in range(L):
        p[f"{l}.ln1_g"] = np.ones(D); p[f"{l}.ln1_b"] = np.zeros(D)
        p[f"{l}.wqkv"] = n(D, 3 * D); p[f"{l}.wo"] = n(D, D) / np.sqrt(2 * L)
        p[f"{l}.ln2_g"] = np.ones(D); p[f"{l}.ln2_b"] = np.zeros(D)
        p[f"{l}.w1"] = n(D, 4 * D); p[f"{l}.b1"] = np.zeros(4 * D)
        p[f"{l}.w2"] = n(4 * D, D) / np.sqrt(2 * L); p[f"{l}.b2"] = np.zeros(D)
    return p
def ln_f(x, g, b):
    mu = x.mean(-1, keepdims=True); var = x.var(-1, keepdims=True); rs = 1 / np.sqrt(var + 1e-5)
    xh = (x - mu) * rs; return xh * g + b, (xh, rs, g)
def ln_b(dy, c):
    xh, rs, g = c; dg = (dy * xh).reshape(-1, xh.shape[-1]).sum(0); db = dy.reshape(-1, xh.shape[-1]).sum(0)
    dxh = dy * g
    dx = rs * (dxh - dxh.mean(-1, keepdims=True) - xh * (dxh * xh).mean(-1, keepdims=True))
    return dx, dg, db
def gelu(x):
    t = np.tanh(0.7978845608 * (x + 0.044715 * x * x * x)); return 0.5 * x * (1 + t), t
def gelu_b(dy, x, t):
    dt = 0.7978845608 * (1 + 3 * 0.044715 * x * x)
    return dy * (0.5 * (1 + t) + 0.5 * x * (1 - t**2) * dt)
def forward(p, idx, targets=None):
    B, t = idx.shape; hd = D // H; caches = []
    x = p["wte"][idx] + p["wpe"][:t]
    mask = np.triu(np.ones((t, t), bool), 1)
    for l in range(L):
        a, c1 = ln_f(x, p[f"{l}.ln1_g"], p[f"{l}.ln1_b"])
        qkv = a @ p[f"{l}.wqkv"]
        q, k, v = [z.reshape(B, t, H, hd).transpose(0, 2, 1, 3) for z in np.split(qkv, 3, -1)]
        s = q @ k.transpose(0, 1, 3, 2) / np.sqrt(hd); s = np.where(mask, -1e9, s)
        s = s - s.max(-1, keepdims=True); w = np.exp(s); w /= w.sum(-1, keepdims=True)
        o = (w @ v).transpose(0, 2, 1, 3).reshape(B, t, D)
        x = x + o @ p[f"{l}.wo"]
        m, c2 = ln_f(x, p[f"{l}.ln2_g"], p[f"{l}.ln2_b"])
        hpre = m @ p[f"{l}.w1"] + p[f"{l}.b1"]; hact, th = gelu(hpre)
        x = x + hact @ p[f"{l}.w2"] + p[f"{l}.b2"]
        caches.append((c1, a, q, k, v, w, o, c2, m, hpre, th, hact))
    xf, cf = ln_f(x, p["lnf_g"], p["lnf_b"])
    logits = xf @ p["head"]
    if targets is None: return logits
    z = logits - logits.max(-1, keepdims=True); pr = np.exp(z); pr /= pr.sum(-1, keepdims=True)
    loss = -np.log(pr.reshape(-1, V)[np.arange(B * t), targets.ravel()]).mean()
    return logits, loss, (idx, caches, cf, xf, pr, targets)
def backward(p, cache):
    idx, caches, cf, xf, pr, targets = cache; B, t = idx.shape; hd = D // H; g = {}
    dl = pr.copy().reshape(-1, V); dl[np.arange(B * t), targets.ravel()] -= 1; dl = (dl / (B * t)).reshape(B, t, V)
    g["head"] = xf.reshape(-1, D).T @ dl.reshape(-1, V)
    dx, g["lnf_g"], g["lnf_b"] = ln_b(dl @ p["head"].T, cf)
    for l in reversed(range(L)):
        c1, a, q, k, v, w, o, c2, m, hpre, th, hact = caches[l]
        g[f"{l}.b2"] = dx.reshape(-1, D).sum(0)
        g[f"{l}.w2"] = hact.reshape(-1, 4 * D).T @ dx.reshape(-1, D)
        dh = gelu_b(dx @ p[f"{l}.w2"].T, hpre, th)
        g[f"{l}.b1"] = dh.reshape(-1, 4 * D).sum(0)
        g[f"{l}.w1"] = m.reshape(-1, D).T @ dh.reshape(-1, 4 * D)
        dm, g[f"{l}.ln2_g"], g[f"{l}.ln2_b"] = ln_b(dh @ p[f"{l}.w1"].T, c2); dx = dx + dm
        g[f"{l}.wo"] = o.reshape(-1, D).T @ dx.reshape(-1, D)
        do = (dx @ p[f"{l}.wo"].T).reshape(B, t, H, hd).transpose(0, 2, 1, 3)
        dw = do @ v.transpose(0, 1, 3, 2); dv = w.transpose(0, 1, 3, 2) @ do
        ds = w * (dw - (dw * w).sum(-1, keepdims=True)) / np.sqrt(hd)
        dq = ds @ k; dk = ds.transpose(0, 1, 3, 2) @ q
        dqkv = np.concatenate([z.transpose(0, 2, 1, 3).reshape(B, t, D) for z in (dq, dk, dv)], -1)
        g[f"{l}.wqkv"] = a.reshape(-1, D).T @ dqkv.reshape(-1, 3 * D)
        da, g[f"{l}.ln1_g"], g[f"{l}.ln1_b"] = ln_b(dqkv @ p[f"{l}.wqkv"].T, c1); dx = dx + da
    g["wpe"] = np.zeros_like(p["wpe"]); g["wpe"][:t] = dx.sum(0)
    g["wte"] = np.zeros_like(p["wte"]); np.add.at(g["wte"], idx, dx)
    return g
def get_batch(rng, split="train", B=16):
    d = train_data if split == "train" else val_data
    ix = rng.integers(0, len(d) - T - 1, B)
    return np.stack([d[i:i + T] for i in ix]), np.stack([d[i + 1:i + T + 1] for i in ix])
def eval_loss(p, split):
    d = train_data if split == "train" else val_data
    ix = np.arange(0, len(d) - T - 1, 2)
    x = np.stack([d[i:i + T] for i in ix]); y = np.stack([d[i + 1:i + T + 1] for i in ix])
    return float(forward(p, x, y)[1])
def lr_at(step, total, peak=1e-2, warm=20):
    if step < warm: return peak * (step + 1) / warm
    return 0.1 * peak + 0.9 * peak * 0.5 * (1 + np.cos(np.pi * (step - warm) / max(1, total - warm)))
def train(steps=200, seed=0, log=None, peak=1e-2, every=50):
    p = init(seed); rng = np.random.default_rng(seed)
    mo = {k: np.zeros_like(v) for k, v in p.items()}; ve = {k: np.zeros_like(v) for k, v in p.items()}
    b1, b2, wd = 0.9, 0.95, 0.01
    for s in range(steps):
        xb, yb = get_batch(rng); _, loss, c = forward(p, xb, yb); g = backward(p, c)
        norm = np.sqrt(sum((v**2).sum() for v in g.values())); sc = min(1.0, 1.0 / (norm + 1e-6))
        lr = lr_at(s, steps, peak)
        for k in p:
            gk = g[k] * sc; mo[k] = b1 * mo[k] + (1 - b1) * gk; ve[k] = b2 * ve[k] + (1 - b2) * gk**2
            mh = mo[k] / (1 - b1**(s + 1)); vh = ve[k] / (1 - b2**(s + 1))
            if p[k].ndim == 2: p[k] -= lr * wd * p[k]
            p[k] -= lr * mh / (np.sqrt(vh) + 1e-8)
        if log is not None and (s % every == 0 or s == steps - 1): log(s, loss, p)
    return p
def sample(p, prompt, n=40, temp=1.0, seed=0):
    rng = np.random.default_rng(seed); ids = [stoi[c] for c in prompt]
    for _ in range(n):
        lg = forward(p, np.array([ids[-T:]]))[0, -1] / max(temp, 1e-6)
        if temp == 0: nxt = int(lg.argmax())
        else:
            pr = np.exp(lg - lg.max()); pr /= pr.sum(); nxt = int(rng.choice(V, p=pr))
        ids.append(nxt)
    return "".join(itos[i] for i in ids)
```

## Interview check

**Q: Walk through one training step of an LLM.**
> Sample a batch of token windows, forward pass to logits, cross-entropy against inputs shifted by one, backward pass to gradients, clip the global gradient norm, set the scheduled learning rate, AdamW update, zero gradients. Periodically evaluate validation loss without gradient.

**Q: Validation loss goes up while training loss goes down. What now?**
> The model is overfitting. Stop at the best validation checkpoint, then get more (deduplicated) data, regularise (weight decay, dropout), shrink the model or reduce epochs. In pretraining this rarely happens; in fine-tuning it is common.

**Q: Your new model's loss will not go down. What do you check first?**
> Initial loss is about ln V; can it overfit one tiny batch to near zero; targets are shifted by one; the causal mask is right; gradients are non-zero and finite (gradient check on a tiny config); lr and warmup sensible; data is not shuffled garbage.

**Q: What is gradient accumulation?**
> Running several micro-batches forward and backward, summing (averaging) their gradients, and stepping once. It simulates a larger batch when memory is limited; divide each micro-loss by the number of micro-batches.

**Q: What would you log in a real pretraining run?**
> Train loss, val loss on several held-out domains, learning rate, pre-clip gradient norm, tokens seen, throughput (tokens/s, MFU), loss-spike counters, and periodically downstream eval scores and samples.

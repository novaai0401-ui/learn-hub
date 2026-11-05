---
title: Sampling from your GPT and measuring memorisation
description: Generate text from the model you trained, see how temperature changes it, and measure how much of the output is copied verbatim from the training data.
minutes: 13
objectives:
  - Run autoregressive generation with a context-window crop
  - Compare samples across temperatures
  - Measure verbatim memorisation with n-gram overlap
---

## Explain it like I'm 10

Now we let the trained model write. Give it a prompt, ask for the next character, roll a weighted die, add it, repeat. With only 8 position slots, it sees just the last 8 characters.

Temperature is a creativity dial. Turn it low and the model almost always picks its favourite, so the writing is safe and repetitive. Turn it high and unlikely picks happen more: more surprise, more nonsense.

Our little model read the same short text hundreds of times, so much of what it writes is copied word for word. That is memorisation. Big models can do the same with text that appears many times online, which is why duplicates are removed from training data.

Analogy: a parrot that has heard one nursery rhyme 200 times will mostly repeat chunks of that rhyme.

Tiny example: if 43 out of 57 eight-letter chunks of the output appear exactly in the training text, the overlap is about 0.75: mostly copying.

Words to know:
- **Sampling**: picking the next token at random, weighted by the model's probabilities.
- **Temperature**: a number that sharpens (low) or flattens (high) those probabilities.
- **Argmax / greedy**: always picking the single most likely token.
- **Context-window crop**: keeping only the most recent tokens the model can handle.
- **Memorisation**: reproducing training text exactly.
- **N-gram overlap**: the share of output chunks that appear word for word in the training text.
- **Log-probability**: the logarithm of a probability, added up to score a whole continuation.

## Generation with your model

The hidden setup rebuilds the model and runs `p = train(200)` (about a second), so every cell below starts from the
same trained weights. `sample(p, prompt, n, temp, seed)` loops: crop the context to the last T = 8 tokens (the
model has only 8 position embeddings), forward, take the last position's logits, divide by temperature, softmax,
sample (or argmax when temp = 0), append.

```python run
for temp in (0.0, 0.5, 1.0, 1.5):
    print(f"temp {temp}: {sample(p, 'the ', 50, temp=temp, seed=1)!r}")
```

Low temperature sharpens the distribution toward the argmax and gives safe, repetitive text; high temperature
flattens it and produces more novel and more broken text. Module 07 implements top-k, top-p, beam search and
repetition penalties on this same model.

## The context-window crop

`ids[-T:]` is not a detail: feeding more than T tokens would index past the position table (learned absolute
positions cannot extrapolate) and would be outside what the model was trained on. Real models crop or refuse
at their context limit; RoPE models with context extension (module 03) push that limit further.

## Memorisation

Our model has seen the same 110 training characters (85% of the 130-character corpus) about 230 times each
(200 steps x 16 windows x 8 target positions = 25,600 positions, / 110 is about 233). It memorises: most of what it generates is copied from training. The same effect at scale is why LLMs can
regurgitate duplicated training text (licences, famous passages, PII), and why deduplication (module 09) reduces
it. Measure it with n-gram overlap: the fraction of generated n-grams that appear verbatim in the training text.

## Exercise: verbatim overlap

Generate 60 characters from `"the "` with `temp=1.0, seed=0`. Print the fraction of the generated text's
8-character substrings (over the whole output, prompt included) that occur in `text`, rounded to 2 dp, and whether
it is above 0.5. (Expected: 43 of the 57 windows are verbatim corpus substrings.)

```python exercise id=memo
out = sample(p, "the ", 60, temp=1.0, seed=0)
# TODO: fraction of 8-grams of `out` found in `text`
frac = 0.0
print(round(frac, 2), frac > 0.5)
```

```text expect id=memo
0.75 True
```

```python solution id=memo
out = sample(p, "the ", 60, temp=1.0, seed=0)
grams = [out[i:i + 8] for i in range(len(out) - 7)]
frac = sum(g in text for g in grams) / len(grams)
print(round(frac, 2), frac > 0.5)
```

## Exercise: log-probability of a continuation

Score how much the trained model likes two continuations of `"the cat "`: `"sat on the mat."` (in the corpus) and
a string that never follows `"the cat "` in the corpus. (`"ate the fish."` would be the natural choice, but `f`
and `i` are not in the 15-character vocabulary, so `stoi` would raise `KeyError`; use `"tat the dog. "`, which uses only
known characters.) Compute the summed log-probability of each continuation's characters under the
model (crop context to the last T tokens at each step). Print which one is more likely.

```python exercise id=score
def logprob(prompt, cont):
    ids = [stoi[c] for c in prompt]; total = 0.0
    for c in cont:
        # TODO: logits at last position, log-softmax, add log p(c); append c
        ids.append(stoi[c])
    return total
a = logprob("the cat ", "sat on the mat.")
b = logprob("the cat ", "tat the dog. ")
print("corpus continuation more likely:", a > b)
```

```text expect id=score
corpus continuation more likely: True
```

```python solution id=score
def logprob(prompt, cont):
    ids = [stoi[c] for c in prompt]; total = 0.0
    for c in cont:
        lg = forward(p, np.array([ids[-T:]]))[0, -1]
        z = lg - lg.max(); lp = z - np.log(np.exp(z).sum())
        total += lp[stoi[c]]
        ids.append(stoi[c])
    return total
a = logprob("the cat ", "sat on the mat.")
b = logprob("the cat ", "tat the dog. ")
print("corpus continuation more likely:", a > b)
```

This scoring loop is how multiple-choice benchmarks are run on base models (module 12): compare the
log-likelihood of each answer option.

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
p = train(200)
```

## Interview check

**Q: Why crop the context to the last T tokens when generating?**
> The model was trained with at most T positions; learned position tables have no entries beyond T and attention patterns are untested there. Feeding more breaks or degrades the model, so you slide the window (or use a model with a longer, extensible context).

**Q: What does temperature do mathematically?**
> Divides logits by tau before softmax. tau < 1 sharpens toward the argmax (tau -> 0 is greedy), tau > 1 flattens toward uniform. It does not change the ranking of tokens, only how peaked the distribution is.

**Q: How would you detect that a model memorised training data?**
> Measure verbatim n-gram or longest-common-substring overlap between generations and the training corpus, run extraction attacks with prefixes from training documents, and compare likelihood on training vs held-out duplicates (membership inference).

**Q: Why do LLMs memorise some text but not most?**
> Memorisation rises with model size, with how many times a sequence is duplicated in the data, and with prompt length; unique text seen once is rarely reproduced verbatim. Deduplication strongly reduces it.

**Q: How do you score multiple-choice answers with a base model?**
> Compute the (often length-normalised) sum of log-probabilities of each option's tokens given the question and pick the highest; or ask for the answer letter and compare the letter tokens' probabilities.

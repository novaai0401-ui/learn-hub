---
title: Greedy, temperature, top-k and top-p
description: Implement every common sampling transform as a function from logits to a distribution, apply them to the trained GPT, and know which settings production APIs expose.
minutes: 16
objectives:
  - Implement temperature, top-k, top-p (nucleus) and min-p filtering
  - Explain the failure modes of greedy decoding and pure sampling
  - Map these knobs to real API parameters
---

## Explain it like I'm 10

The model gives a list of chances for the next token, but something else has to actually choose one. That chooser is the decoder, and how it chooses changes the writing a lot.

- **Greedy**: always take the top choice. Steady, but it can loop: "the dog sat on the dog sat on...".
- **Pure sampling**: roll a die over every option. Lively, but sometimes you land on a silly rare token.
- **Temperature**: makes the die more or less fair before you roll.
- **Top-k**: only keep the k best options, then roll.
- **Top-p (nucleus)**: keep the fewest best options whose chances add up to at least p, then roll. When the model is sure, that is just one or two; when it is unsure, many.

Analogy: choosing an ice-cream flavour. Greedy always picks chocolate. Pure sampling might land on "pickle". Top-p says: only pick from the flavours that make up most of what people actually order.

Tiny example: chances 0.4, 0.25, 0.2, 0.1, 0.05. With p = 0.5, keep the first two (0.4 + 0.25 = 0.65) and rescale them to about 0.62 and 0.38.

Words to know:
- **Decoder (decoding strategy)**: the rule for choosing the next token.
- **Truncation**: cutting off unlikely options before sampling.
- **Renormalise**: rescale the kept chances so they add up to 1 again.
- **min-p**: keep only options at least a set fraction as likely as the top one.
- **Deterministic**: gives the same result every time.

## The decoding problem

The model gives a distribution over the next token; the **decoder** chooses one. The choice is not part of the
model and changes output quality enormously.

* **Greedy** (argmax): deterministic, but tends to loop ("the dog sat on the dog sat on...") and picks locally
  likely tokens that lead to bland text. Human text is not the most likely text.
* **Pure sampling** from the full distribution: diverse, but the long tail of thousands of low-probability
  tokens adds up, so you eventually sample garbage and errors compound.
* The fix is to **truncate the tail** and sample among plausible tokens.

## The transforms

```text
temperature : logits / tau
top-k       : keep the k highest logits, set the rest to -inf
top-p       : sort by probability, keep the smallest prefix whose cumulative probability >= p
min-p       : keep tokens with prob >= min_p * max_prob
```

Order in most libraries (Hugging Face): repetition penalty, temperature, then top-k, then top-p, renormalise,
sample.

```python run
def softmax(z):
    z = z - z.max(); e = np.exp(z); return e / e.sum()
def top_k(logits, k):
    out = np.full_like(logits, -np.inf); idx = np.argsort(logits)[-k:]; out[idx] = logits[idx]; return out
def top_p(logits, p_keep):
    probs = softmax(logits); order = np.argsort(-probs); cum = np.cumsum(probs[order])
    cutoff = np.searchsorted(cum, p_keep) + 1          # smallest prefix reaching p_keep
    out = np.full_like(logits, -np.inf); keep = order[:cutoff]; out[keep] = logits[keep]; return out

lg = forward(p, np.array([[stoi[c] for c in "the cat "]]))[0, -1]
probs = softmax(lg)
top = np.argsort(-probs)[:5]
print("after 'the cat ':", [(itos[i], round(float(probs[i]), 3)) for i in top])
for name, f in [("top-k 3", lambda z: top_k(z, 3)), ("top-p 0.9", lambda z: top_p(z, 0.9))]:
    q = softmax(f(lg)); kept = np.nonzero(q)[0]
    print(name, "keeps", len(kept), "tokens:", sorted(itos[i] for i in kept))
print("tau 0.5 max prob:", round(float(softmax(lg / 0.5).max()), 3), "| tau 2.0 max prob:", round(float(softmax(lg / 2).max()), 3))
```

Top-p adapts to the shape of the distribution: when the model is confident it keeps 1 or 2 tokens, when it is
unsure it keeps many. Top-k keeps k regardless, which is too many in confident spots and too few in open ones.
**min-p** (2024) is a simpler adaptive rule that keeps quality at high temperatures.

## API knobs (static)

```python
# Hugging Face
model.generate(ids, do_sample=True, temperature=0.7, top_k=50, top_p=0.9,
               repetition_penalty=1.1, max_new_tokens=200)
# vLLM
from vllm import SamplingParams
SamplingParams(temperature=0.7, top_p=0.9, top_k=50, min_p=0.05, max_tokens=200, seed=0)
# OpenAI-style chat APIs expose temperature, top_p, frequency_penalty, presence_penalty, seed
```

Even `temperature=0` through an API is often **not** bit-for-bit deterministic: batched GPU kernels change
floating-point summation order with batch composition, which can flip near-tied argmaxes.

## Exercise: implement nucleus sampling

Implement `top_p_filter(probs, p)` on a probability vector: keep the smallest set of highest-probability tokens
with cumulative probability >= p, renormalise. Print the filtered distributions for p = 0.5 and p = 0.9 (3 dp).

```python exercise id=nucleus
import numpy as np
probs = np.array([0.05, 0.4, 0.25, 0.2, 0.1])
def top_p_filter(probs, p):
    # TODO
    return probs
print(np.round(top_p_filter(probs, 0.5), 3))
print(np.round(top_p_filter(probs, 0.9), 3))
```

```text expect id=nucleus
[0.    0.615 0.385 0.    0.   ]
[0.    0.421 0.263 0.211 0.105]
```

```python solution id=nucleus
import numpy as np
probs = np.array([0.05, 0.4, 0.25, 0.2, 0.1])
def top_p_filter(probs, p):
    order = np.argsort(-probs); cum = np.cumsum(probs[order])
    n = int(np.searchsorted(cum, p) + 1)
    out = np.zeros_like(probs); keep = order[:n]; out[keep] = probs[keep]
    return out / out.sum()
print(np.round(top_p_filter(probs, 0.5), 3))
print(np.round(top_p_filter(probs, 0.9), 3))
```

By hand: sorted 0.4, 0.25, 0.2, 0.1, 0.05; cumulative 0.4, 0.65, 0.85, 0.95. For p = 0.5 keep two (0.4 and 0.25
renormalised to 0.615 and 0.385); for p = 0.9 keep four.

## Exercise: decode with the trained model

Write a generation loop using temperature 0.8, then top-k 5, then sample with `rng = np.random.default_rng(7)`.
Generate 30 characters after `"a dog "`, drawing one `rng.choice(V, p=...)` per step. Print the full string with
`repr`, then whether every word (split on spaces, strip `.`) is a real corpus word. The check is exact: the same
seed and the same filtered distribution must reproduce the same characters, so a wrong temperature or a wrong
top-k set changes the string. (At every one of the 30 steps the 5th and 6th logits differ by at least 0.04, so
the top-5 set is not sensitive to floating-point noise.)

```python exercise id=gen
rng = np.random.default_rng(7)
ids = [stoi[c] for c in "a dog "]
for _ in range(30):
    lg = forward(p, np.array([ids[-T:]]))[0, -1]
    # TODO: temperature 0.8, keep top 5, softmax, sample
    nxt = int(lg.argmax())
    ids.append(nxt)
out = "".join(itos[i] for i in ids)
words = [w.strip(".") for w in out.split() if w.strip(".")]
print(repr(out))
print(all(w in set(text.replace(".", "").split()) for w in words))
```

```text expect id=gen
'a dog saw the dog sat the cat and a '
True
```

```python solution id=gen
rng = np.random.default_rng(7)
ids = [stoi[c] for c in "a dog "]
for _ in range(30):
    lg = forward(p, np.array([ids[-T:]]))[0, -1] / 0.8
    keep = np.argsort(lg)[-5:]
    z = np.full_like(lg, -np.inf); z[keep] = lg[keep]
    pr = np.exp(z - z.max()); pr /= pr.sum()
    nxt = int(rng.choice(V, p=pr))
    ids.append(nxt)
out = "".join(itos[i] for i in ids)
words = [w.strip(".") for w in out.split() if w.strip(".")]
print(repr(out))
print(all(w in set(text.replace(".", "").split()) for w in words))
```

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

**Q: Why not always use greedy decoding?**
> It falls into repetition loops and produces generic text, because maximising each step's probability does not maximise overall quality and the most likely text is atypically bland. It is fine for short, factual or structured outputs.

**Q: Top-k vs top-p?**
> Top-k keeps a fixed number of tokens; top-p keeps the smallest set whose cumulative probability reaches p, so its size adapts to model confidence. Top-p is usually preferred; they are often combined.

**Q: What does temperature 0 mean in an API, and is it deterministic?**
> It means greedy argmax. It is often not perfectly reproducible because batched GPU inference changes floating-point reduction order and near-tied logits can flip; some APIs offer a seed for best-effort reproducibility.

**Q: In what order are sampling transforms applied?**
> Typically logit processors such as repetition penalty first, then temperature, then top-k, then top-p (or min-p), then renormalise and sample. Order matters: temperature before top-p changes which tokens survive.

**Q: Which settings would you use for code generation vs creative writing?**
> Code and extraction: low temperature (0 to 0.3), maybe top-p 0.95, possibly sample several and test them. Creative writing: temperature 0.7 to 1.0 with top-p 0.9 to 0.95 or min-p, plus mild repetition control.

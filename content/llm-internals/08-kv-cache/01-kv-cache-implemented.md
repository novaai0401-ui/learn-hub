---
title: Implementing the KV cache
description: Why naive generation recomputes everything, how caching keys and values makes each step O(T) instead of O(T^2), verified against the full forward and measured in multiply-adds.
minutes: 18
objectives:
  - Explain what is cached and why queries are not
  - Implement prefill plus incremental decode with a KV cache
  - Count multiply-adds with and without the cache
---

## Explain it like I'm 10

Writing one token at a time, the simple way redoes the work for every earlier token at every step, though those results never change. A KV cache saves each earlier token's key and value the first time, so each new step only does the work for the one new token.

Imagine adding up a shopping list. With each new item, you could re-add the whole list, or keep a running total on a sticky note and add just the new item. The sticky note is the cache. Same answer, far less work.

Where the picture stops working: the cache keeps every past key and value, not one total, so it grows with each token and each new token still looks through all of it.

Tiny example: writing token number 100 without a cache means redoing 100 tokens' worth of projections; with a cache, you do one token's worth and look up the other 99.

Two phases appear. **Prefill** reads the whole prompt at once and fills the cache. **Decode** then adds one token per step, trading computing for memory.

Words to know:
- **KV cache**: stored keys and values of all past tokens, per layer.
- **Query**: not cached, because only the newest token's query is ever needed.
- **Prefill**: processing the prompt in one parallel pass.
- **Decode step**: generating one new token using the cache.
- **Multiply-adds**: the basic arithmetic operations used to measure work.
- **Exact optimisation**: a speed-up that gives exactly the same results.

## The waste in naive generation

Without a cache, generating token t+1 runs the full forward over all t tokens again, although keys and values of
tokens 0..t-1 are exactly what they were last step: causal masking means earlier positions never depend on later
ones. Total work for n tokens is O(n^2) projections and O(n^3) attention.

With a **KV cache**, each layer stores the K and V of every past position. A decode step only:

1. embeds the one new token, computes its q, k, v (one row each);
2. appends k, v to the cache;
3. attends its q over all cached keys (no mask needed: the cache holds only the past);
4. runs the MLP and head on that one row.

Queries are not cached because only the newest token's query is ever needed again. Two phases result:
**prefill** (process the whole prompt in parallel, fill the cache; compute-bound) and **decode** (one token per
step; memory-bound, next lesson).

```python run
p = init(0); hd = D // H
MACS = {"n": 0}
def mm(a, b):                                     # matmul that counts multiply-adds
    MACS["n"] += int(np.prod(a.shape[:-1])) * a.shape[-1] * b.shape[-1]
    return a @ b
def ln(x, g, b):
    return ln_f(x, g, b)[0]
def block_rows(x, l, cache):
    """x: (t_new, D) new rows; cache: dict with k, v of shape (H, t_past, hd)"""
    a = ln(x, p[f"{l}.ln1_g"], p[f"{l}.ln1_b"])
    q, k, v = [z.reshape(-1, H, hd).transpose(1, 0, 2) for z in np.split(mm(a, p[f"{l}.wqkv"]), 3, -1)]
    cache["k"] = np.concatenate([cache["k"], k], 1); cache["v"] = np.concatenate([cache["v"], v], 1)
    K, Vv = cache["k"], cache["v"]; t_new, t_all = q.shape[1], K.shape[1]
    s = mm(q, K.transpose(0, 2, 1)) / np.sqrt(hd)
    future = np.arange(t_all)[None, :] > (t_all - t_new + np.arange(t_new))[:, None]
    s = np.where(future, -1e9, s); w = np.exp(s - s.max(-1, keepdims=True)); w /= w.sum(-1, keepdims=True)
    o = mm(w, Vv).transpose(1, 0, 2).reshape(t_new, D)
    x = x + mm(o, p[f"{l}.wo"])
    m = ln(x, p[f"{l}.ln2_g"], p[f"{l}.ln2_b"])
    return x + mm(gelu(mm(m, p[f"{l}.w1"]) + p[f"{l}.b1"])[0], p[f"{l}.w2"]) + p[f"{l}.b2"]
def step(ids_new, pos0, caches):
    x = p["wte"][ids_new] + p["wpe"][pos0:pos0 + len(ids_new)]
    for l in range(L):
        x = block_rows(x, l, caches[l])
    return mm(ln(x, p["lnf_g"], p["lnf_b"]), p["head"])
def new_cache():
    return [{"k": np.zeros((H, 0, hd)), "v": np.zeros((H, 0, hd))} for _ in range(L)]

prompt = [stoi[c] for c in "the "]
# 1) cached: prefill the prompt once, then decode 4 tokens one at a time (greedy)
MACS["n"] = 0; caches = new_cache(); ids = list(prompt)
logits = step(np.array(ids), 0, caches)
for _ in range(4):
    nxt = int(logits[-1].argmax()); ids.append(nxt)
    logits = step(np.array([nxt]), len(ids) - 1, caches)
cached_macs, cached_ids, last_cached = MACS["n"], list(ids), logits[-1]
# 2) naive: recompute the full sequence every step
MACS["n"] = 0; ids = list(prompt)
for _ in range(5):
    logits = step(np.array(ids), 0, new_cache())
    if len(ids) < 8: ids.append(int(logits[-1].argmax()))
ids = ids[:8]
print("same tokens:", cached_ids == ids, "| same final logits:", np.allclose(last_cached, logits[-1]))
print("multiply-adds naive:", MACS["n"], "| cached:", cached_macs, "| ratio:", round(MACS["n"] / cached_macs, 2))
```

The cached and naive runs produce identical logits (the cache is an exact optimisation, not an approximation)
while the cached one does a fraction of the arithmetic. The ratio grows linearly with sequence length: at 4,000
tokens the naive approach would recompute a 4,000-row forward for every new token.

## What it costs

Memory, not compute. Per token the cache holds, for every layer, one key and one value vector per KV head:

```text
bytes per token = 2 (K and V) x n_layers x n_kv_heads x head_dim x bytes_per_element
```

Next lesson sizes it for real models: it is often larger than the weights at long context and large batch, and
it is the main thing inference servers manage (PagedAttention, module 11).

## Production (static)

```python
# Hugging Face: the cache is on by default
out = model.generate(ids, max_new_tokens=100, use_cache=True)
# manual loop
out = model(input_ids=prompt_ids, use_cache=True)                  # prefill
past = out.past_key_values                                          # a DynamicCache object
for _ in range(100):
    nxt = out.logits[:, -1:].argmax(-1)
    out = model(input_ids=nxt, past_key_values=past, use_cache=True)  # one-token decode
    past = out.past_key_values
```

## Exercise: count the savings analytically

For our model (D = 16, L = 1, V = 15, MLP 4D), multiply-adds for **one** new token with a cache at total length t
are `3D^2 + 2 t D + D^2 + 8 D^2 + D V` (QKV, scores + mix, out proj, MLP, head). Without a cache, a forward over
t tokens costs `t (12 D^2 + D V) + 2 t^2 D`. Print the cost to produce the token at each length t = 1..8 with and
without the cache, summed over t, and their ratio (2 dp).

```python exercise id=macs
D, Vv = 16, 15
# TODO
with_cache = without = 0
print(with_cache, without, round(without / with_cache, 2))
```

```text expect id=macs
27648 125760 4.55
```

```python solution id=macs
D, Vv = 16, 15
with_cache = sum(3 * D * D + 2 * t * D + D * D + 8 * D * D + D * Vv for t in range(1, 9))
without = sum(t * (12 * D * D + D * Vv) + 2 * t * t * D for t in range(1, 9))
print(with_cache, without, round(without / with_cache, 2))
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
```

## Interview check

**Q: What exactly is stored in the KV cache?**
> For every layer and every past position, the key and value vectors of each KV head (after projection and RoPE). Not the text, not the queries, not the attention weights.

**Q: Why are queries not cached?**
> Each step only needs the newest token's query to attend over past keys; past queries are never used again because past outputs are already computed and causal masking means they cannot change.

**Q: Does the KV cache change the model's output?**
> No; it is mathematically exact, the same as recomputing everything (up to floating-point summation order). It trades memory for compute.

**Q: What are prefill and decode?**
> Prefill runs the whole prompt through the model in one parallel pass and fills the cache; it is compute-bound and determines time-to-first-token. Decode generates one token per step using the cache; it is memory-bandwidth-bound and determines time-per-output-token.

**Q: How does the cache change per-token complexity?**
> Without it, step t costs a full forward over t tokens (O(t d^2 + t^2 d)). With it, step t costs O(d^2 + t d): constant projection work plus attention over t cached keys.

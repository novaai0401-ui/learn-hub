---
title: The backward pass, by hand
description: Derive the gradient of every GPT component (cross-entropy, linear, LayerNorm, GELU, softmax attention, embeddings), assemble them, and gradient-check the whole model.
minutes: 22
objectives:
  - Derive backward rules for linear layers, LayerNorm, GELU, softmax and attention
  - Read a complete hand-written GPT backward pass
  - Gradient-check every parameter with central differences
---

## Explain it like I'm 10

After the model guesses and we measure how wrong it was, we need to know which of its thousands of numbers to change, and by how much. The backward pass walks the model's steps in reverse, passing blame from the answer back to every part that helped.

Imagine a relay race where the team lost by two seconds. The coach asks the last runner "how much of the delay was yours?", then the runner before, and so on, giving each their share. Each step of the model has a simple rule for passing blame back, and chaining those rules covers the whole model.

Tiny example: if the output is a plus b, any blame on the output goes fully to both a and b. That is why at a residual connection the blame from two paths simply adds up.

To check the rules, nudge a number slightly and see how the loss changes; that must match the computed blame. This is a gradient check.

Words to know:
- **Gradient**: how much the loss changes when one number changes a little.
- **Backward pass / backpropagation**: computing all gradients by walking the model in reverse.
- **Chain rule**: the maths rule for passing gradients through one step after another.
- **Autodiff**: software that does the backward pass automatically, like PyTorch's `loss.backward()`.
- **Gradient check**: comparing computed gradients with tiny-nudge measurements.
- **Central difference**: nudging up and down by the same tiny amount and comparing the two results.

## The rules you need

Reverse-mode autodiff walks the forward pass backwards, turning each output gradient `dy` into input and
parameter gradients. Every component of a GPT needs only these rules (shapes flattened to rows of tokens):

| Forward | Backward |
|---|---|
| `logits -> mean CE` | `dlogits = (softmax - onehot) / (B T)` |
| `y = x @ W + b` | `dW = x^T dy`, `db = sum(dy)`, `dx = dy W^T` |
| `y = x + f(x)` (residual) | `dx = dy + (backward of f)(dy)`: gradients **add** |
| `y = g * xhat + b`, `xhat = (x - mu) * rs` (LayerNorm) | `dg = sum(dy * xhat)`, `db = sum(dy)`, `dx = rs * (dxh - mean(dxh) - xhat * mean(dxh * xhat))` with `dxh = dy * g` |
| `y = gelu(x)` (tanh form) | `dx = dy * (0.5(1+t) + 0.5 x (1 - t^2) * c(1 + 3*0.044715 x^2))` |
| `w = softmax(s)` (row-wise) | `ds = w * (dw - sum(dw * w, axis=-1))` |
| `o = w @ v` | `dw = do v^T`, `dv = w^T do` |
| `s = q k^T / sqrt(hd)` | `dq = ds k / sqrt(hd)`, `dk = ds^T q / sqrt(hd)` |
| `x = wte[ids]` | scatter-add `dx` rows into `dwte` (`np.add.at`) |
| masked score (`-1e9`) | its weight is 0, so `ds` there is 0 automatically |

The LayerNorm rule comes from differentiating through both the mean and the variance: subtracting `mean(dxh)`
removes the component along the all-ones direction (shifting x does not change LN), and the `xhat` term removes
the component along xhat (scaling x does not change LN).

## The complete model file

This exact code is the hidden setup of this lesson and the next ones (D = 16, T = 8, H = 2, L = 1, 3,856
parameters).

```python
T, D, H, L = 8, 16, 2, 1
def ln_f(x, g, b):
    mu = x.mean(-1, keepdims=True); var = x.var(-1, keepdims=True); rs = 1 / np.sqrt(var + 1e-5)
    xh = (x - mu) * rs; return xh * g + b, (xh, rs, g)
def ln_b(dy, c):
    xh, rs, g = c; dg = (dy * xh).reshape(-1, xh.shape[-1]).sum(0); db = dy.reshape(-1, xh.shape[-1]).sum(0)
    dxh = dy * g
    dx = rs * (dxh - dxh.mean(-1, keepdims=True) - xh * (dxh * xh).mean(-1, keepdims=True))
    return dx, dg, db
def forward(p, idx, targets=None):
    B, t = idx.shape; hd = D // H; caches = []
    x = p["wte"][idx] + p["wpe"][:t]
    mask = np.triu(np.ones((t, t), bool), 1)
    for l in range(L):
        a, c1 = ln_f(x, p[f"{l}.ln1_g"], p[f"{l}.ln1_b"])
        q, k, v = [z.reshape(B, t, H, hd).transpose(0, 2, 1, 3) for z in np.split(a @ p[f"{l}.wqkv"], 3, -1)]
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
    ...  # softmax cross-entropy, returns (logits, loss, cache)

def backward(p, cache):
    idx, caches, cf, xf, pr, targets = cache; B, t = idx.shape; hd = D // H; g = {}
    dl = pr.copy().reshape(-1, V); dl[np.arange(B * t), targets.ravel()] -= 1; dl = (dl / (B * t)).reshape(B, t, V)
    g["head"] = xf.reshape(-1, D).T @ dl.reshape(-1, V)
    dx, g["lnf_g"], g["lnf_b"] = ln_b(dl @ p["head"].T, cf)
    for l in reversed(range(L)):
        c1, a, q, k, v, w, o, c2, m, hpre, th, hact = caches[l]
        g[f"{l}.b2"] = dx.reshape(-1, D).sum(0)                       # MLP down
        g[f"{l}.w2"] = hact.reshape(-1, 4 * D).T @ dx.reshape(-1, D)
        dh = gelu_b(dx @ p[f"{l}.w2"].T, hpre, th)                     # GELU
        g[f"{l}.b1"] = dh.reshape(-1, 4 * D).sum(0)                    # MLP up
        g[f"{l}.w1"] = m.reshape(-1, D).T @ dh.reshape(-1, 4 * D)
        dm, g[f"{l}.ln2_g"], g[f"{l}.ln2_b"] = ln_b(dh @ p[f"{l}.w1"].T, c2); dx = dx + dm   # residual adds
        g[f"{l}.wo"] = o.reshape(-1, D).T @ dx.reshape(-1, D)          # attention out projection
        do = (dx @ p[f"{l}.wo"].T).reshape(B, t, H, hd).transpose(0, 2, 1, 3)
        dw = do @ v.transpose(0, 1, 3, 2); dv = w.transpose(0, 1, 3, 2) @ do
        ds = w * (dw - (dw * w).sum(-1, keepdims=True)) / np.sqrt(hd)  # softmax backward + scale
        dq = ds @ k; dk = ds.transpose(0, 1, 3, 2) @ q
        dqkv = np.concatenate([z.transpose(0, 2, 1, 3).reshape(B, t, D) for z in (dq, dk, dv)], -1)
        g[f"{l}.wqkv"] = a.reshape(-1, D).T @ dqkv.reshape(-1, 3 * D)
        da, g[f"{l}.ln1_g"], g[f"{l}.ln1_b"] = ln_b(dqkv @ p[f"{l}.wqkv"].T, c1); dx = dx + da
    g["wpe"] = np.zeros_like(p["wpe"]); g["wpe"][:t] = dx.sum(0)       # positions: sum over batch
    g["wte"] = np.zeros_like(p["wte"]); np.add.at(g["wte"], idx, dx)   # tokens: scatter-add
    return g
```

The backward is about twice the forward's work: each matmul `y = xW` needs two matmuls back (`dW` and `dx`).
That is where "backward = 2x forward, training = 6N FLOPs per token" comes from.

## Gradient check: the whole model

Perturb a few entries of *every* parameter by +-eps, measure the loss change, compare with the analytic gradient.
Relative errors around 1e-6 or smaller in float64 mean the backward pass is right.

```python run
p = init(1); rng = np.random.default_rng(1)
xb, yb = get_batch(rng, B=2)
_, loss, cache = forward(p, xb, yb); g = backward(p, cache)
eps, worst = 1e-5, 0.0
for name in p:
    for j in range(3):
        ii = np.unravel_index((j * 7) % p[name].size, p[name].shape)
        old = p[name][ii]
        p[name][ii] = old + eps; lp = forward(p, xb, yb)[1]
        p[name][ii] = old - eps; lm = forward(p, xb, yb)[1]
        p[name][ii] = old
        num = (lp - lm) / (2 * eps)
        if abs(num) > 1e-9:
            worst = max(worst, abs(num - g[name][ii]) / (abs(num) + abs(g[name][ii])))
print("parameters checked:", len(p), "| total size:", sum(v.size for v in p.values()))
print("worst relative error below 1e-4:", worst < 1e-4)
```

PyTorch does all of this for you with `loss.backward()`; `torch.autograd.gradcheck` is the same check for custom
ops.

## Exercise: softmax backward

Implement the row-wise softmax backward `ds = w * (dw - sum(dw * w, -1))` and verify it against a numerical
gradient of `L = sum(softmax(s) * G)` for a fixed G. Print the max absolute difference rounded to 8 dp being
below 1e-6 (True/False) and `ds[0]` to 4 dp.

```python exercise id=softmaxbwd
import numpy as np
s = np.array([[1.0, 2.0, 0.5], [0.0, -1.0, 3.0]]); G = np.array([[1.0, 0.0, -1.0], [0.5, 2.0, 0.0]])
def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
w = softmax(s); dw = G                      # dL/dw = G
# TODO: analytic ds, numeric ds by central differences
ds = np.zeros_like(s); num = np.ones_like(s)
print(np.abs(ds - num).max() < 1e-6, np.round(ds[0], 4))
```

```text expect id=softmaxbwd
True [ 0.2102 -0.0572 -0.153 ]
```

```python solution id=softmaxbwd
import numpy as np
s = np.array([[1.0, 2.0, 0.5], [0.0, -1.0, 3.0]]); G = np.array([[1.0, 0.0, -1.0], [0.5, 2.0, 0.0]])
def softmax(s):
    e = np.exp(s - s.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)
w = softmax(s); dw = G
ds = w * (dw - (dw * w).sum(-1, keepdims=True))
num = np.zeros_like(s); eps = 1e-6
for i in range(s.shape[0]):
    for j in range(s.shape[1]):
        sp = s.copy(); sp[i, j] += eps; sm = s.copy(); sm[i, j] -= eps
        num[i, j] = ((softmax(sp) * G).sum() - (softmax(sm) * G).sum()) / (2 * eps)
print(np.abs(ds - num).max() < 1e-6, np.round(ds[0], 4))
```

## Exercise: LayerNorm backward

Use the setup's `ln_f` and `ln_b`. For the given x, g, b and upstream `dy`, check `dx` from `ln_b` against central
differences of `L = sum(ln_f(x, g, b)[0] * dy)`. Print whether they agree within 1e-6 and `dx` row 0 to 4 dp.

```python exercise id=lnbwd
x = np.array([[1.0, 2.0, 4.0, -1.0], [0.5, 0.5, 1.5, 3.0]])
g = np.array([1.0, 0.5, 2.0, 1.5]); b = np.zeros(4)
dy = np.array([[0.1, -0.2, 0.3, 0.0], [1.0, 0.0, -1.0, 0.5]])
y, c = ln_f(x, g, b)
dx = ln_b(dy, c)[0]
# TODO: numeric gradient
num = np.zeros_like(x)
print(np.abs(dx - num).max() < 1e-6, np.round(dx[0], 4))
```

```text expect id=lnbwd
True [ 0.0021 -0.1685  0.1003  0.0661]
```

```python solution id=lnbwd
x = np.array([[1.0, 2.0, 4.0, -1.0], [0.5, 0.5, 1.5, 3.0]])
g = np.array([1.0, 0.5, 2.0, 1.5]); b = np.zeros(4)
dy = np.array([[0.1, -0.2, 0.3, 0.0], [1.0, 0.0, -1.0, 0.5]])
y, c = ln_f(x, g, b)
dx = ln_b(dy, c)[0]
num = np.zeros_like(x); eps = 1e-6
for i in range(2):
    for j in range(4):
        xp = x.copy(); xp[i, j] += eps; xm = x.copy(); xm[i, j] -= eps
        num[i, j] = ((ln_f(xp, g, b)[0] * dy).sum() - (ln_f(xm, g, b)[0] * dy).sum()) / (2 * eps)
print(np.abs(dx - num).max() < 1e-6, np.round(dx[0], 4))
```

Sanity property: each row of `dx` sums to zero (LayerNorm is invariant to adding a constant to x).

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

**Q: What is the gradient of y = x W with respect to W and x?**
> dW = x^T dy and dx = dy W^T. Two matmuls of the same size as the forward one, which is why backward costs about twice the forward.

**Q: How does a gradient flow through a residual connection?**
> It is copied to both branches and the incoming gradients are summed: dx = dy + f'(x)^T dy. The identity term guarantees a direct path to earlier layers.

**Q: What is the softmax Jacobian-vector product?**
> ds = w * (dw - sum(dw * w)), per row. You never build the T x T Jacobian; this O(T) form is what frameworks use.

**Q: How do you test a hand-written backward pass?**
> Gradient checking: central differences (L(x+eps) - L(x-eps))/2eps for sampled parameters in float64, compared via relative error; ~1e-7 is good, 1e-2 is a bug. Also check the loss at init is about ln V and that a tiny batch can be overfit to near-zero loss.

**Q: Why is the embedding gradient computed with np.add.at?**
> Several positions can hold the same token id. Fancy-index assignment (g[idx] += dx) keeps only one update per duplicate index; add.at accumulates all of them.

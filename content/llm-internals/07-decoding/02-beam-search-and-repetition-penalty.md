---
title: Beam search and repetition penalties
description: Implement beam search with length normalisation, show where it beats greedy, and implement CTRL-style repetition penalty and OpenAI-style frequency and presence penalties.
minutes: 16
objectives:
  - Implement beam search over a model and over a toy table
  - Explain length normalisation and why beam search is rare for chat
  - Implement repetition, frequency and presence penalties
---

## Explain it like I'm 10

Greedy decoding follows only one path. Beam search keeps several of the best partial sentences going at once and, at each step, extends all of them and keeps the best few. Sometimes a choice that looks worse now leads to a much better ending.

Picture exploring a cave with three torches. Instead of always taking the brightest tunnel, you send a torch down each of the three most promising tunnels and keep the three best as you go.

Tiny example: greedy picks A (0.5), then its best follower z (0.4): total 0.5 times 0.4 = 0.20. Beam search also keeps B (0.4), whose follower x has 0.9: total 0.36, a better sentence.

Longer sentences always multiply in more chances below 1, so beam search is unfairly drawn to short answers; we divide by length to be fair. For chatting, beam search tends to sound bland, so sampling is used instead.

Repetition penalties stop the model from saying the same thing over and over by lowering the score of tokens it has already used. Too much penalty hurts, since words like "the" and names need repeating.

Words to know:
- **Beam / beam width**: one kept candidate sentence / how many are kept.
- **Length normalisation**: dividing a sentence's score by its length (to some power).
- **Repetition penalty**: shrinking the score of any token already used.
- **Frequency penalty**: lowering a token's score more for every time it has appeared.
- **Presence penalty**: a one-time lowering for any token that has appeared at all.

## Beam search

Greedy keeps one hypothesis. Beam search keeps the **B best partial sequences** by total log-probability: at each
step expand every beam by every token, score, keep the top B. It finds higher-likelihood sequences than greedy
because a token that looks worse now can lead to a much better continuation.

* **Length normalisation**: summed log-probs always decrease with length, so raw beam search prefers short
  outputs. Divide by `length^alpha` (alpha around 0.6 to 1.0) when comparing finished hypotheses.
* Where it is used: translation, speech recognition, constrained structured outputs. For open-ended chat it
  produces bland, repetitive text (high likelihood is not high quality), so sampling wins there.
* Cost: B times the compute and KV cache of greedy.

```python run
import math
# toy next-token table where greedy is suboptimal
P = {(): {"A": 0.5, "B": 0.4, "C": 0.1},
     ("A",): {"x": 0.3, "y": 0.3, "z": 0.4},
     ("B",): {"x": 0.9, "y": 0.05, "z": 0.05},
     ("C",): {"x": 0.4, "y": 0.3, "z": 0.3}}
def greedy():
    seq, lp = (), 0.0
    for _ in range(2):
        tok, pr = max(P[seq].items(), key=lambda kv: kv[1]); seq += (tok,); lp += math.log(pr)
    return seq, round(math.exp(lp), 3)
def beam(B):
    beams = [((), 0.0)]
    for _ in range(2):
        cand = [(s + (t,), lp + math.log(pr)) for s, lp in beams for t, pr in P[s].items()]
        beams = sorted(cand, key=lambda c: -c[1])[:B]
    return beams[0][0], round(math.exp(beams[0][1]), 3)
print("greedy:", greedy())
print("beam 2:", beam(2))
```

Greedy picks A (0.5) then z (0.4): 0.20. Beam search keeps B alive and finds B x = 0.4 x 0.9 = 0.36.

## Beam search on the trained GPT

```python run
def beam_gpt(prompt, steps, B=3):
    beams = [([stoi[c] for c in prompt], 0.0)]
    for _ in range(steps):
        cand = []
        for ids, score in beams:
            lg = forward(p, np.array([ids[-T:]]))[0, -1]
            lp = lg - lg.max() - np.log(np.exp(lg - lg.max()).sum())
            for t in np.argsort(-lp)[:B]:
                cand.append((ids + [int(t)], score + float(lp[t])))
        beams = sorted(cand, key=lambda c: -c[1])[:B]
    return ["".join(itos[i] for i in ids) for ids, _ in beams]
for s in beam_gpt("a cat ", 12):
    print(repr(s))
```

## Repetition penalties

* **Repetition penalty** (CTRL, Keskar et al. 2019; Hugging Face `repetition_penalty`): for every token already in
  the context, divide its logit by `r` if positive, multiply by `r` if negative (r > 1 penalises).
* **Frequency penalty** (OpenAI style): `logit -= alpha_freq * count(token)`. Grows with every repetition.
* **Presence penalty**: `logit -= alpha_pres * (count > 0)`. Flat nudge toward new topics.
* **no_repeat_ngram_size**: forbid any n-gram from occurring twice (hard constraint, used with beam search).

Over-penalising hurts: names, code identifiers and required repeats ("the") get suppressed.

## Exercise: beam width 3 on the toy table

Using the toy `P` table, run beam search with B = 1 and B = 3 and print the best sequence and its probability for
each. (B = 1 is greedy.)

```python exercise id=beam
import math
P = {(): {"A": 0.5, "B": 0.4, "C": 0.1},
     ("A",): {"x": 0.3, "y": 0.3, "z": 0.4},
     ("B",): {"x": 0.9, "y": 0.05, "z": 0.05},
     ("C",): {"x": 0.4, "y": 0.3, "z": 0.3}}
def beam(B):
    # TODO: two steps of beam search
    return ("?",), 0.0
for B in (1, 3):
    print(B, beam(B))
```

```text expect id=beam
1 (('A', 'z'), 0.2)
3 (('B', 'x'), 0.36)
```

```python solution id=beam
import math
P = {(): {"A": 0.5, "B": 0.4, "C": 0.1},
     ("A",): {"x": 0.3, "y": 0.3, "z": 0.4},
     ("B",): {"x": 0.9, "y": 0.05, "z": 0.05},
     ("C",): {"x": 0.4, "y": 0.3, "z": 0.3}}
def beam(B):
    beams = [((), 0.0)]
    for _ in range(2):
        cand = [(s + (t,), lp + math.log(pr)) for s, lp in beams for t, pr in P[s].items()]
        beams = sorted(cand, key=lambda c: -c[1])[:B]
    return beams[0][0], round(math.exp(beams[0][1]), 3)
for B in (1, 3):
    print(B, beam(B))
```

## Exercise: penalties

Implement CTRL repetition penalty (r = 1.5) and, separately, frequency (0.5) plus presence (0.3) penalties for the
logits below given the generated history. Print both adjusted logit vectors (3 dp).

```python exercise id=penalty
import numpy as np
logits = np.array([2.0, -1.0, 0.5, 3.0])
history = [0, 1, 0, 3, 0]
def repetition(logits, history, r):
    # TODO
    return logits
def freq_presence(logits, history, a_f, a_p):
    # TODO
    return logits
print(np.round(repetition(logits, history, 1.5), 3))
print(np.round(freq_presence(logits, history, 0.5, 0.3), 3))
```

```text expect id=penalty
[ 1.333 -1.5    0.5    2.   ]
[ 0.2 -1.8  0.5  2.2]
```

```python solution id=penalty
import numpy as np
logits = np.array([2.0, -1.0, 0.5, 3.0])
history = [0, 1, 0, 3, 0]
def repetition(logits, history, r):
    out = logits.copy()
    for t in set(history):
        out[t] = out[t] / r if out[t] > 0 else out[t] * r
    return out
def freq_presence(logits, history, a_f, a_p):
    counts = np.bincount(history, minlength=len(logits))
    return logits - a_f * counts - a_p * (counts > 0)
print(np.round(repetition(logits, history, 1.5), 3))
print(np.round(freq_presence(logits, history, 0.5, 0.3), 3))
```

By hand: token 0 appears 3 times, so frequency+presence gives 2.0 - 1.5 - 0.3 = 0.2; token 2 never appears and is
unchanged in both.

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

**Q: How does beam search work and what does it cost?**
> Keep the B highest-scoring partial sequences; at each step extend each by every candidate token, score by cumulative log-probability, keep the top B. Cost is about B times greedy in compute and KV-cache memory.

**Q: Why is beam search rarely used for chat models?**
> It optimises likelihood, and the highest-likelihood continuations of open-ended prompts are generic and repetitive. Sampling with truncation produces more natural, diverse text; beam search remains good for tasks with one right answer such as translation or ASR.

**Q: What is length normalisation?**
> Dividing a hypothesis's total log-probability by length^alpha so longer hypotheses are not unfairly penalised for having more negative log terms.

**Q: Repetition penalty vs frequency penalty?**
> The CTRL repetition penalty rescales the logit of any token seen before by a constant factor regardless of count. Frequency penalty subtracts a value proportional to how many times the token occurred; presence penalty subtracts a constant once it has occurred at all.

**Q: Can greedy be better than beam search?**
> Yes for quality: beam search can amplify degenerate high-likelihood outputs (repetition, empty outputs with no length normalisation). Greedy finds a lower-likelihood sequence than beam search but that is not the same as worse text.

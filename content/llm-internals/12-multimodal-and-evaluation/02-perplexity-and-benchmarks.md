---
title: Evaluating base models, perplexity and benchmarks
description: Implement perplexity and bits-per-byte on the GPT you trained, sliding-window evaluation, then the benchmarks used for base models, pass@k, and contamination.
minutes: 17
objectives:
  - Implement perplexity with non-overlapping and sliding-window evaluation
  - Convert loss to bits per byte for tokenizer-independent comparison
  - Explain MMLU, HellaSwag, GSM8K, HumanEval and the unbiased pass@k estimator
---

## Explain it like I'm 10

How do we grade a base model? One way is perplexity on text it never saw: how surprised it is by each next token. Lower means it predicts better. Two catches. Give every token enough earlier text by sliding the window along. And tokenizers chop text differently, so fair comparisons measure per byte, not per token.

The other way is benchmarks: standard tests. Some are multiple choice (which answer does the model find most likely?), some are maths problems marked on the final number, and some are coding tasks where we run the code against tests.

Analogy: school exams. Different subjects, a fixed marking scheme, and they only mean something if nobody saw the questions in advance. A model that read the test in training is like a student who saw the answer sheet.

Tiny example: pass@k for code. If 3 of 20 attempts pass, then picking one attempt at random passes 3 out of 20 times, so pass@1 is 0.15. Allowing more tries raises the chance at least one passes.

Words to know:
- **Perplexity**: e raised to the average loss; roughly how many choices the model feels it has.
- **Sliding-window evaluation**: scoring with overlapping windows so each token has plenty of context.
- **Bits per byte**: loss measured per byte of text, fair across tokenizers.
- **Benchmark**: a standard test set with a fixed scoring rule.
- **pass@k**: the chance at least one of k generated programs passes the tests.
- **Contamination**: test questions leaking into training data.

## Perplexity on held-out text

Perplexity is `exp(mean NLL)` over the tokens of held-out text. Two details matter:

* **Context**: with a fixed window T, scoring text in disjoint chunks means early tokens of each chunk get little
  context, which inflates perplexity. **Sliding-window** evaluation moves the window with a stride smaller than T
  and only scores the last `stride` tokens of each window, giving every token near-full context.
* **Tokenizer**: per-token perplexity depends on the tokenizer. **Bits per byte** (BPB) normalises:
  `BPB = (total NLL in nats / ln 2) / number of UTF-8 bytes`.

The hidden setup trains the GPT from module 06 (`p = train(200)`).

```python run
def nll_tokens(ids, stride):
    """Sum of NLL over ids[1:], each token scored once, using windows of length T moved by `stride`."""
    total, count, scored_upto = 0.0, 0, 0       # tokens [1 .. scored_upto] already scored
    for start in range(0, len(ids) - 1, stride):
        window = ids[start:start + T + 1]
        if len(window) < 2:
            break
        x, y = np.array([window[:-1]]), window[1:]
        lg = forward(p, x)[0]
        z = lg - lg.max(-1, keepdims=True); lp = z - np.log(np.exp(z).sum(-1, keepdims=True))
        for t, tok in enumerate(y):
            pos = start + t + 1                 # absolute index of the predicted token
            if pos > scored_upto:
                total -= lp[t, tok]; count += 1
        scored_upto = start + len(y)
    return total, count
for split, d in (("train", train_data), ("val", val_data)):
    ids = d.tolist()
    for stride in (T, 2):
        nll, n = nll_tokens(ids, stride)
        print(f"{split:5} stride {stride}: tokens {n:3} | ppl {np.exp(nll / n):6.3f} | bits/byte {nll / np.log(2) / n:.3f}")
```

Train perplexity is far below validation perplexity: the overfitting from module 06, now in the metric. On the
training split a smaller stride lowers perplexity because tokens get more context. On the 20-token validation
split it goes *up*: the overfit model uses the extra context to confidently continue memorised training patterns
that the validation text does not follow. More context only helps a model that generalises. (Here one character is one byte, so bits per byte is
bits per token.)

```python
# Hugging Face: strided perplexity (static), the recipe from the Transformers docs
for begin in range(0, seq_len, stride):
    end = min(begin + max_length, seq_len); trg_len = end - prev_end
    input_ids = encodings.input_ids[:, begin:end]
    target_ids = input_ids.clone(); target_ids[:, :-trg_len] = -100     # -100 = ignored by the loss
    loss = model(input_ids, labels=target_ids).loss
```

## Base-model benchmarks

| Benchmark | Tests | How a base model is scored |
|---|---|---|
| MMLU / MMLU-Pro | knowledge across 57 subjects, 4 (10) options | log-likelihood of the answer letter or option, few-shot |
| HellaSwag, ARC, PIQA, WinoGrande | commonsense, science | compare (length-normalised) log-likelihood of each ending |
| GSM8K, MATH | grade-school and competition maths | generate with chain of thought, exact match on the final number |
| HumanEval, MBPP | Python functions | generate code, run unit tests, report pass@k |
| TriviaQA, NaturalQuestions | closed-book facts | exact match / F1 |
| Long context: RULER, needle-in-a-haystack | retrieval over long inputs | accuracy by length and position |

Tools: EleutherAI **lm-evaluation-harness**, Hugging Face **lighteval**. Pitfalls: prompt format and few-shot
choice move scores by points; **contamination** (test data in pretraining) inflates them; saturated benchmarks
stop discriminating; compare models only under identical harness settings.

## pass@k

Sampling n solutions per problem and counting c correct, the unbiased estimate (Chen et al. 2021, Codex) of the
probability that at least one of k samples passes is:

```text
pass@k = 1 - C(n - c, k) / C(n, k)
```

Naively computing `1 - (1 - c/n)^k` is biased. Compute in product form for numerical stability.

## Exercise: unbiased pass@k

Implement `pass_at_k(n, c, k)` with the product form `1 - prod_{i=n-c+1}^{n} (1 - k / i)` (return 1.0 if
`n - c < k`). Print pass@1, pass@5 and pass@10 (4 dp) for n = 20, c = 3, and the biased estimate for k = 10.

```python exercise id=passk
import numpy as np
def pass_at_k(n, c, k):
    # TODO
    return 0.0
print([round(pass_at_k(20, 3, k), 4) for k in (1, 5, 10)], round(1 - (1 - 3 / 20) ** 10, 4))
```

```text expect id=passk
[0.15, 0.6009, 0.8947] 0.8031
```

```python solution id=passk
import numpy as np
def pass_at_k(n, c, k):
    if n - c < k:
        return 1.0
    return float(1.0 - np.prod(1.0 - k / np.arange(n - c + 1, n + 1)))
print([round(pass_at_k(20, 3, k), 4) for k in (1, 5, 10)], round(1 - (1 - 3 / 20) ** 10, 4))
```

pass@1 equals c / n = 0.15 exactly, a good sanity check.

## Exercise: bits per byte from a reported loss

A model reports a mean loss of 2.1 nats per token on a text of 1,000,000 bytes that its tokenizer splits into
240,000 tokens. Print the perplexity (2 dp) and bits per byte (4 dp).

```python exercise id=bpb
import math
loss, n_bytes, n_tokens = 2.1, 1_000_000, 240_000
# TODO
print(0.0, 0.0)
```

```text expect id=bpb
8.17 0.7271
```

```python solution id=bpb
import math
loss, n_bytes, n_tokens = 2.1, 1_000_000, 240_000
ppl = math.exp(loss)
bpb = loss * n_tokens / math.log(2) / n_bytes
print(round(ppl, 2), round(bpb, 4))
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

**Q: How do you compute perplexity properly for a fixed-context model?**
> Exponentiate the mean token NLL over held-out text, using a sliding window with stride smaller than the context so each scored token has near-full context, and score every token exactly once (mask the overlap with -100 labels).

**Q: Why use bits per byte instead of perplexity across models?**
> Perplexity is per token and tokenizers differ, so the same text has different token counts. Total NLL divided by bytes (and ln 2) measures compression of the same text regardless of tokenizer.

**Q: How is a base model evaluated on multiple-choice benchmarks?**
> Few-shot prompt, then compare the log-likelihood (often length-normalised) of each option's continuation, or the probability of each answer letter; pick the highest. No generation needed.

**Q: Explain pass@k and why the naive estimator is wrong.**
> pass@k is the probability that at least one of k samples passes the tests. Estimating it as 1 - (1 - c/n)^k from n samples is biased; the unbiased estimator is 1 - C(n - c, k) / C(n, k), computed as a product for stability.

**Q: Why can benchmark scores mislead?**
> Contamination with test data, sensitivity to prompt format and harness settings, saturation near the ceiling, and weak correlation with the target use case. Use decontaminated or private evals, fixed harnesses, and task-specific evals for decisions.

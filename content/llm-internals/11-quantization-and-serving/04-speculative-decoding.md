---
title: Speculative decoding
description: Use a cheap draft model to propose tokens and the target model to verify them in one pass, implement the rejection-sampling rule, and confirm empirically that the output distribution is exactly the target's.
minutes: 17
objectives:
  - Explain why verifying k tokens costs about the same as generating one
  - Implement speculative sampling's accept/reject rule and the residual distribution
  - Compute the expected tokens per target call from the acceptance rate
---

## Explain it like I'm 10

A big model is slow mainly because each step reads all its weights for just one token. Checking several tokens in one step costs about the same as making one, so in speculative decoding a small, fast draft model guesses a few tokens ahead and the big model checks them at once.

Analogy: a junior writer drafts the next few words of a letter; the senior editor reads them in one go, keeps those they agree with, and at the first word they would not have written, crosses it out, writes their own, and the junior restarts there.

The clever part is the checking rule. Each guess is accepted with a probability set by how much the big model likes it compared with the small one. If rejected, a replacement is drawn in a corrected way. So the final text follows exactly the big model's own chances: only faster, not worse.

Tiny example: if the big model accepts each guess 80 percent of the time and the draft guesses 4 tokens, each check yields about 3.4 tokens on average, not 1.

Words to know:
- **Draft model**: the small, fast model proposing tokens.
- **Target model**: the big model whose output we want.
- **Verification pass**: one big-model step scoring all drafted tokens.
- **Rejection sampling**: accepting or rejecting a sample with a calculated chance so the result follows the target.
- **Residual distribution**: the corrected chances for picking a replacement after a rejection.
- **Acceptance rate**: how often drafts are kept.

## The idea

Decode is memory-bound: one target forward reads all weights to produce one token, leaving compute idle. A forward
over k + 1 positions costs almost the same wall-clock as over 1. So:

1. A small **draft** model (or n-gram lookup, or extra heads) proposes k tokens autoregressively (cheap).
2. The **target** model scores all k positions in **one** forward pass.
3. Accept a prefix of the draft using rejection sampling; at the first rejection, sample a correction from a
   residual distribution. If all k are accepted, sample one bonus token from the target.

Leviathan et al. and Chen et al. (2023) proved the output distribution is **exactly** the target's: speculative
decoding is lossless, only faster (typically 2 to 3x).

## The acceptance rule

For draft distribution q and target distribution p at a position, with drafted token x:

```text
accept x with probability min(1, p(x) / q(x))
on rejection, sample from  r(y) = max(0, p(y) - q(y)) / sum_y max(0, p(y) - q(y))
```

For greedy decoding this reduces to: accept while the draft token equals the target's argmax.

```python run
import numpy as np
rng = np.random.default_rng(0)
p = np.array([0.5, 0.3, 0.15, 0.05])          # target next-token distribution
q = np.array([0.25, 0.25, 0.25, 0.25])        # draft distribution
def spec_one(rng):
    x = rng.choice(4, p=q)
    if rng.random() < min(1.0, p[x] / q[x]):
        return x, True
    r = np.maximum(0, p - q); r /= r.sum()
    return rng.choice(4, p=r), False
N = 5000
draws = [spec_one(rng) for _ in range(N)]
freq = np.bincount([d[0] for d in draws], minlength=4) / N
print("target p        :", p)
print("empirical output:", np.round(freq, 2))
print("acceptance rate :", round(float(np.mean([d[1] for d in draws])), 2), "| theory sum(min(p, q)):", round(float(np.minimum(p, q).sum()), 2))
```

The output matches p, and the acceptance rate equals `sum min(p, q)` = 1 - total variation distance: the closer
the draft is to the target, the more tokens are accepted.

## How many tokens per target call?

With per-token acceptance probability a (assumed independent) and k drafted tokens, the expected number of tokens
produced per target forward is:

```text
E[tokens] = (1 - a^(k+1)) / (1 - a)
```

(the accepted prefix plus the correction or bonus token). With a = 0.8 and k = 4 that is 3.36 tokens per target
call. The speed-up is less than that because drafting costs time too; choose k where marginal gains stop.

## Simulating a full speculative step

```python run
import numpy as np
rng = np.random.default_rng(1)
V, k = 5, 4
def target_dist(ctx):                       # stand-ins for the two models: deterministic functions of context
    z = np.sin(np.arange(V) * (len(ctx) + 1) + sum(ctx)); e = np.exp(2 * z); return e / e.sum()
def draft_dist(ctx):
    z = np.sin(np.arange(V) * (len(ctx) + 1) + sum(ctx)) + 0.3 * np.cos(np.arange(V)); e = np.exp(2 * z); return e / e.sum()
ctx, target_calls = [0], 0
while len(ctx) < 40:
    drafts, qs, c = [], [], list(ctx)
    for _ in range(k):                       # draft k tokens
        qd = draft_dist(c); t = int(rng.choice(V, p=qd)); drafts.append(t); qs.append(qd); c.append(t)
    target_calls += 1                        # ONE target pass scores all k+1 positions
    ps = [target_dist(ctx + drafts[:i]) for i in range(k + 1)]
    for i, t in enumerate(drafts):
        if rng.random() < min(1, ps[i][t] / qs[i][t]):
            ctx.append(t)
        else:
            r = np.maximum(0, ps[i] - qs[i]); r /= r.sum(); ctx.append(int(rng.choice(V, p=r))); break
    else:
        ctx.append(int(rng.choice(V, p=ps[k])))   # all accepted: bonus token
generated = len(ctx) - 1
print("tokens generated:", generated, "| target calls:", target_calls, "| tokens per call:", round(generated / target_calls, 2))
```

## Two real models: a bigram drafts for a trigram

The cell above used made-up distributions. Here the draft and the target are genuine language models trained on
the same text and sharing one character vocabulary (the classic requirement: draft and target share the tokenizer, so
drafted token ids mean the same thing to both; recent vLLM releases add a `use_heterogeneous_vocab` option that
translates between vocabularies at extra cost): a smoothed **bigram** (cheap, one character of context) drafts for a smoothed **trigram** (the
"big" model). Three checks:

1. **Greedy**: speculative output must be *identical* to plain greedy decoding with the target.
2. **Sampling**: the distribution of sampled continuations must match the target's exact distribution. We compare
   the 2-character continuation after `"th"` with the exact product `p(a | th) p(b | ha)` using total-variation
   distance, next to the TV that 2,000 direct target samples get from pure sampling noise.
3. **Control**: the draft model sampled alone is visibly further from the target.

```python run
import numpy as np
from collections import Counter
text = "the cat sat on the mat. the dog sat on the log. the cat saw the dog. "
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
ids = [stoi[c] for c in text]
big = np.ones((V, V)) * 0.1; tri = np.ones((V, V, V)) * 0.1      # add-0.1 smoothed counts
for a, b in zip(ids, ids[1:]): big[a, b] += 1
for a, b, c in zip(ids, ids[1:], ids[2:]): tri[a, b, c] += 1
def draft(ctx):  r = big[ctx[-1]];          return r / r.sum()     # small model: bigram
def target(ctx): r = tri[ctx[-2], ctx[-1]]; return r / r.sum()     # big model: trigram
def spec_generate(ctx, n, k, rng, greedy=False):
    ctx, calls = list(ctx), 0
    while len(ctx) < n:
        c, drafts, qs = list(ctx), [], []
        for _ in range(k):                                         # draft k tokens with the small model
            qd = draft(c); t = int(qd.argmax()) if greedy else int(rng.choice(V, p=qd))
            drafts.append(t); qs.append(qd); c.append(t)
        calls += 1                                                 # one target pass over k + 1 positions
        ps = [target(ctx + drafts[:i]) for i in range(k + 1)]
        for i, t in enumerate(drafts):
            ok = (t == ps[i].argmax()) if greedy else rng.random() < min(1, ps[i][t] / qs[i][t])
            if ok: ctx.append(t); continue
            if greedy: ctx.append(int(ps[i].argmax()))
            else:
                r = np.maximum(0, ps[i] - qs[i]); r /= r.sum(); ctx.append(int(rng.choice(V, p=r)))
            break
        else:
            ctx.append(int(ps[k].argmax()) if greedy else int(rng.choice(V, p=ps[k])))
    return ctx[:n], calls
def plain_greedy(ctx, n):
    ctx = list(ctx)
    while len(ctx) < n: ctx.append(int(target(ctx).argmax()))
    return ctx
start = [stoi[c] for c in "th"]
g, calls = spec_generate(start, 30, 4, None, greedy=True)
print("greedy speculative == greedy target:", g == plain_greedy(start, 30), "| target calls:", calls, "for 28 tokens")
print("text:", repr("".join(chars[i] for i in g)))
rng = np.random.default_rng(0); N = 2000
pairs = Counter(tuple(spec_generate(start, 4, 3, rng)[0][2:4]) for _ in range(N))
exact = {(a, b): target(start)[a] * target(start + [a])[b] for a in range(V) for b in range(V)}
tv = 0.5 * sum(abs(pairs[k] / N - v) for k, v in exact.items())
print("TV distance, sampled 2-token continuations vs exact target:", round(tv, 3))
direct = Counter()
for _ in range(N):
    a = int(rng.choice(V, p=target(start))); direct[(a, int(rng.choice(V, p=target(start + [a]))))] += 1
print("TV distance, 2000 direct target samples vs exact (pure noise):", round(0.5 * sum(abs(direct[k] / N - v) for k, v in exact.items()), 3))
draft_only = Counter()
for _ in range(N):
    a = int(rng.choice(V, p=draft(start))); draft_only[(a, int(rng.choice(V, p=draft(start + [a]))))] += 1
print("TV distance, draft model alone vs exact target:", round(0.5 * sum(abs(draft_only[k] / N - v) for k, v in exact.items()), 3))
```

Speculative sampling sits at the same distance from the exact target distribution as direct sampling does (both
are sampling noise), while the draft alone is twice as far: the rejection rule removes the draft's bias
completely. Greedy speculative decoding reproduces the target's greedy text token for token while calling the
target 12 times for 28 tokens instead of 28. In a real deployment the target pass over k + 1 positions is one
batched forward, so those 12 calls are the wall-clock cost.

## Exercise: greedy verification

Implement `verify_greedy(drafts, target_argmax)`, where `target_argmax[i]` is the target's argmax at position i
(length `len(drafts) + 1`, from the one verification pass). Accept drafts while they match; at the first mismatch
emit the target's token and stop; if all match, also emit the bonus token. Print the result for both cases.

```python exercise id=verify
def verify_greedy(drafts, target_argmax):
    out = []
    # TODO
    return out
print(verify_greedy([3, 1, 4, 1], [3, 1, 5, 9, 2]))
print(verify_greedy([2, 7], [2, 7, 1]))
```

```text expect id=verify
[3, 1, 5]
[2, 7, 1]
```

```python solution id=verify
def verify_greedy(drafts, target_argmax):
    out = []
    for i, t in enumerate(drafts):
        if t != target_argmax[i]:
            out.append(target_argmax[i]); return out
        out.append(t)
    out.append(target_argmax[len(drafts)])
    return out
print(verify_greedy([3, 1, 4, 1], [3, 1, 5, 9, 2]))
print(verify_greedy([2, 7], [2, 7, 1]))
```

Every call emits at least one token (the correction), so speculative decoding is never slower in target calls
than plain decoding; it can be slower in wall-clock if drafting is expensive and acceptance is low.

## Variants (static)

* **Draft model**: a small model of the same family sharing the tokenizer (e.g. 1B drafting for 70B).
* **Prompt lookup / n-gram drafting**: copy continuations from the prompt (great for editing and RAG).
* **Medusa**: extra decoding heads predict tokens t+2, t+3... with tree attention verification.
* **EAGLE / EAGLE-3**: a light autoregressive head on the target's hidden features; among the fastest.
* **Lookahead decoding**, and **MTP** heads trained with the model (DeepSeek-V3).

```text
# vLLM (docs.vllm.ai "Speculative Decoding", checked 2026-10; keys move between releases, check yours)
vllm serve <target> --speculative-config '{"method": "draft_model", "model": "<draft>", "num_speculative_tokens": 5}'
vllm serve <target> --speculative-config '{"method": "ngram", "num_speculative_tokens": 4, "prompt_lookup_min": 2, "prompt_lookup_max": 5}'
vllm serve <target> --speculative-config '{"method": "eagle3", "model": "<eagle3-head>", "num_speculative_tokens": 3}'
# Python: LLM(model=..., speculative_config={...same keys...})
```

If `method` is omitted vLLM tries to infer it from the config; set it explicitly.

## Exercise: expected tokens per call

Print `E[tokens] = (1 - a^(k+1)) / (1 - a)` (3 dp) for a in (0.6, 0.8, 0.9) and k in (2, 4, 8), one line per a.

```python exercise id=expected
for a in (0.6, 0.8, 0.9):
    row = []  # TODO
    print(a, row)
```

```text expect id=expected
0.6 [1.96, 2.306, 2.475]
0.8 [2.44, 3.362, 4.329]
0.9 [2.71, 4.095, 6.126]
```

```python solution id=expected
for a in (0.6, 0.8, 0.9):
    row = [round((1 - a ** (k + 1)) / (1 - a), 3) for k in (2, 4, 8)]
    print(a, row)
```

## Exercise: the residual distribution

For p = [0.6, 0.2, 0.1, 0.1] and q = [0.2, 0.5, 0.2, 0.1], print the acceptance probability for each drafted token
`min(1, p/q)` (3 dp), the overall acceptance rate `sum min(p, q)` (3 dp) and the residual distribution (3 dp).

```python exercise id=residual
import numpy as np
p = np.array([0.6, 0.2, 0.1, 0.1]); q = np.array([0.2, 0.5, 0.2, 0.1])
# TODO
acc = np.zeros(4); rate = 0.0; r = np.zeros(4)
print(np.round(acc, 3), round(rate, 3), np.round(r, 3))
```

```text expect id=residual
[1.  0.4 0.5 1. ] 0.6 [1. 0. 0. 0.]
```

```python solution id=residual
import numpy as np
p = np.array([0.6, 0.2, 0.1, 0.1]); q = np.array([0.2, 0.5, 0.2, 0.1])
acc = np.minimum(1, p / q)
rate = float(np.minimum(p, q).sum())
r = np.maximum(0, p - q); r = r / r.sum()
print(np.round(acc, 3), round(rate, 3), np.round(r, 3))
```

Only token 0 is under-proposed by the draft (p > q), so a rejection always resamples token 0.

## Interview check

**Q: How does speculative decoding speed up inference without changing outputs?**
> A cheap draft proposes k tokens; the target verifies them in one parallel forward pass, which costs about as much as one decode step because decode is memory-bound. Rejection sampling (accept with min(1, p/q), else sample from the normalised max(0, p - q)) guarantees samples are distributed exactly as the target's.

**Q: What determines the speed-up?**
> The acceptance rate (how well the draft matches the target, equal to sum min(p, q)), the number of drafted tokens k, and the draft's cost relative to the target. Expected tokens per target call is (1 - a^(k+1)) / (1 - a).

**Q: When does speculative decoding not help?**
> At large batch sizes where decode is already compute-bound, with a poorly matched draft (low acceptance), or for high-temperature creative sampling where acceptance drops; verification work on rejected tokens is wasted.

**Q: What is the greedy special case?**
> With temperature 0, accept drafted tokens as long as each equals the target's argmax at that position; at the first mismatch, emit the target's argmax instead.

**Q: Name alternatives to a separate draft model.**
> Prompt-lookup (n-gram) drafting, Medusa heads, EAGLE draft heads on target features, multi-token-prediction heads trained into the model, and lookahead (Jacobi) decoding.

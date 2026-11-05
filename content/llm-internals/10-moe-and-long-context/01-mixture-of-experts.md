---
title: Mixture of Experts and routing
description: Replace the dense MLP with many expert MLPs and a router, implement top-k gating, capacity limits and the load-balancing loss, and count total vs active parameters.
minutes: 18
objectives:
  - Implement a top-k MoE layer with a softmax router
  - Implement the Switch-style load-balancing auxiliary loss and capacity factor
  - Compute total vs active parameters for Mixtral-style models
---

## Explain it like I'm 10

A Mixture of Experts model swaps one big "thinking" block for many smaller expert blocks plus a router. For each token, the router picks just one or two experts to handle it. It holds lots of knowledge, but each token uses only a small part, so it stays fast.

Picture a hospital. A receptionist (the router) sends each patient to the right one or two specialists instead of to every doctor. Many doctors, but each visit takes the time of two.

The danger: the receptionist sends almost everyone to one popular doctor, who gets better and more popular while others sit idle. The fix is a small penalty for uneven use, and a cap on how many patients each doctor takes per batch; extra patients skip that step.

Tiny example: Mixtral has 8 experts and picks 2 per token. It stores about 47 billion numbers but uses about 13 billion for each token.

Where the picture stops working: every doctor must still be in the building, so MoE saves thinking time, not memory.

Words to know:
- **Expert**: one of several separate MLP blocks.
- **Router (gate)**: a small layer that scores experts and picks the top few per token.
- **Top-k routing**: sending each token to its k best-scoring experts.
- **Load-balancing loss**: a penalty that pushes the router to use experts evenly.
- **Capacity factor**: sets the most tokens each expert accepts; overflow tokens are dropped.
- **Total vs active parameters**: everything stored versus what one token actually uses.

## Sparse experts

A Mixture-of-Experts (MoE) layer replaces the single MLP in a block with E expert MLPs and a small **router**
(a d x E linear layer). For each token the router picks the top-k experts (k = 1 in Switch Transformer, 2 in
Mixtral, 8 of 256 plus 1 shared in DeepSeek-V3); the output is the gate-weighted sum of just those experts.
Parameters grow with E, but FLOPs per token grow only with k: **more capacity at the same compute**.

```text
logits = x W_router              (T, E)
top-k experts per token, gates = softmax over the k selected logits (Mixtral style)
y = sum_{e in topk} gate_e * Expert_e(x)
```

```python run
import numpy as np
rng = np.random.default_rng(0)
T, d, E, k, h = 8, 4, 4, 2, 8
x = rng.normal(size=(T, d))
Wr = rng.normal(size=(d, E))
experts = [(rng.normal(size=(d, h)) * 0.5, rng.normal(size=(h, d)) * 0.5) for _ in range(E)]
logits = x @ Wr
topk = np.argsort(-logits, axis=1)[:, :k]                      # (T, k) chosen experts
sel = np.take_along_axis(logits, topk, 1)
gates = np.exp(sel - sel.max(1, keepdims=True)); gates /= gates.sum(1, keepdims=True)
y = np.zeros_like(x)
for e in range(E):                                             # dispatch: run each expert on its tokens only
    tok, slot = np.nonzero(topk == e)
    if len(tok):
        W1, W2 = experts[e]
        y[tok] += gates[tok, slot][:, None] * (np.maximum(0, x[tok] @ W1) @ W2)
print("expert choices per token:", topk.tolist())
print("tokens per expert:", np.bincount(topk.ravel(), minlength=E).tolist())
print("output shape:", y.shape)
```

## Load balancing

Routers collapse: a few experts get most tokens, train faster, get chosen more. Fixes:

* **Auxiliary load-balancing loss** (Switch Transformer): `aux = E * sum_e f_e * P_e`, where f_e is the fraction of
  tokens routed to expert e and P_e the mean router probability for e. It is minimised (value 1) when both are
  uniform. Added to the loss with a small coefficient (about 0.01).
* **Capacity factor**: each expert accepts at most `capacity = cf * tokens * k / E` tokens per batch; overflow
  tokens are **dropped** (skip the layer via the residual) or rerouted. Dropless MoE (MegaBlocks) avoids drops
  with block-sparse kernels.
* **Auxiliary-loss-free balancing** (DeepSeek-V3): a per-expert bias added to router logits for selection only,
  nudged up for underused experts.
* **Router z-loss** (ST-MoE) penalises large router logits for stability.

## Costs and trade-offs

* Mixtral 8x7B: 8 experts, top-2, **46.7B total but 12.9B active** parameters per token (attention and
  embeddings are shared, so it is not 56B). Fast like a 13B, memory like a 47B.
* All experts must sit in memory, so MoE helps FLOPs, not VRAM; serving needs **expert parallelism** (experts on
  different GPUs, all-to-all token exchange), which is communication-heavy.
* At small batch sizes decode reads many experts' weights for few tokens, so MoE's speed advantage is largest
  at high throughput.
* Fine-tuning can be unstable; experts specialise more on token types and syntax than on clean "topics".

## Exercise: load-balancing loss

Given router probabilities for 6 tokens over 3 experts and top-1 routing, compute f_e (fraction of tokens whose
argmax is e), P_e (mean probability) and `aux = E * sum(f * P)`. Print f, P (3 dp) and aux (4 dp). Then do the same
for perfectly uniform probabilities with a balanced assignment and confirm aux = 1.

```python exercise id=aux
import numpy as np
probs = np.array([[0.7, 0.2, 0.1], [0.6, 0.3, 0.1], [0.8, 0.1, 0.1],
                  [0.5, 0.4, 0.1], [0.2, 0.7, 0.1], [0.3, 0.3, 0.4]])
def aux_loss(probs):
    # TODO
    return np.zeros(3), np.zeros(3), 0.0
f, P, a = aux_loss(probs)
print(np.round(f, 3), np.round(P, 3), round(a, 4))
u = np.full((6, 3), 1 / 3); u[np.arange(6), np.arange(6) % 3] += 1e-9   # balanced argmax
print(round(aux_loss(u)[2], 4))
```

```text expect id=aux
[0.667 0.167 0.167] [0.517 0.333 0.15 ] 1.275
1.0
```

```python solution id=aux
import numpy as np
probs = np.array([[0.7, 0.2, 0.1], [0.6, 0.3, 0.1], [0.8, 0.1, 0.1],
                  [0.5, 0.4, 0.1], [0.2, 0.7, 0.1], [0.3, 0.3, 0.4]])
def aux_loss(probs):
    E = probs.shape[1]
    f = np.bincount(probs.argmax(1), minlength=E) / len(probs)
    P = probs.mean(0)
    return f, P, float(E * (f * P).sum())
f, P, a = aux_loss(probs)
print(np.round(f, 3), np.round(P, 3), round(a, 4))
u = np.full((6, 3), 1 / 3); u[np.arange(6), np.arange(6) % 3] += 1e-9
print(round(aux_loss(u)[2], 4))
```

## Exercise: capacity and dropped tokens

With top-1 routing choices `route` for 12 tokens over 4 experts and capacity factor 1.0, capacity is
`ceil(cf * 12 / 4)`. Tokens beyond an expert's capacity (in order) are dropped. Print the capacity, the kept count
per expert, and the number of dropped tokens; then repeat with cf = 1.5.

```python exercise id=capacity
import math
route = [0, 0, 1, 0, 2, 0, 1, 0, 3, 1, 0, 2]
E = 4
for cf in (1.0, 1.5):
    # TODO
    print(cf, 0, [0] * E, 0)
```

```text expect id=capacity
1.0 3 [3, 3, 2, 1] 3
1.5 5 [5, 3, 2, 1] 1
```

```python solution id=capacity
import math
route = [0, 0, 1, 0, 2, 0, 1, 0, 3, 1, 0, 2]
E = 4
for cf in (1.0, 1.5):
    cap = math.ceil(cf * len(route) / E)
    kept = [0] * E; dropped = 0
    for e in route:
        if kept[e] < cap:
            kept[e] += 1
        else:
            dropped += 1
    print(cf, cap, kept, dropped)
```

## Interview check

**Q: What is a Mixture of Experts layer?**
> Several expert MLPs plus a learned router that sends each token to the top-k experts and mixes their outputs with gate weights. Total parameters scale with the number of experts while per-token compute scales only with k.

**Q: Mixtral 8x7B has how many parameters, and why not 56B?**
> About 46.7B total and 12.9B active per token. Only the MLPs are replicated eight times; attention, embeddings and norms are shared, and each token uses two experts.

**Q: Why do MoEs need a load-balancing loss?**
> Without it routing collapses onto a few experts (rich-get-richer), wasting capacity and overloading those experts' devices. The auxiliary loss E * sum f_e P_e pushes both assignment fractions and router probabilities toward uniform.

**Q: What is the capacity factor and token dropping?**
> A per-expert cap on tokens per batch (cf x tokens x k / E) so expert batches have fixed size. Tokens over capacity are dropped from that layer (passing through the residual) or rerouted; larger cf drops fewer tokens but wastes compute on padding.

**Q: What are the serving downsides of MoE?**
> All experts must be resident in memory, expert parallelism needs all-to-all communication, small batches activate many experts for few tokens (poor memory-bandwidth efficiency), and load imbalance causes stragglers.

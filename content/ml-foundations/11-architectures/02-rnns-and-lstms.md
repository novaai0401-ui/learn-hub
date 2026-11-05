---
title: RNNs and LSTMs
description: Recurrence and hidden state, a vanilla RNN forward pass and backprop through time, why gradients vanish over time, the LSTM and GRU gates implemented, an RNN and an LSTM trained end to end with hand-written BPTT, and why attention replaced them.
minutes: 28
objectives:
  - Implement a vanilla RNN and an LSTM cell forward pass
  - Implement BPTT for an RNN and an LSTM and train both on a memory task
  - Explain backpropagation through time and vanishing gradients over time
  - Explain how LSTM gates and the cell state fix them, and the limits that led to transformers
---

## Explain it like I'm 10

A recurrent neural network (RNN) reads a sequence, such as a sentence or a stream of temperatures, one step at a time, keeping a running memory. An LSTM is an RNN with a much better memory.

Story: reading a long story aloud, you keep a mental note of what has happened and update it after each sentence. That note is the **hidden state**, and you use the same reading skill for every sentence.

A plain RNN rewrites its whole note each step, a little blurrily, like a photocopy of a photocopy. After 40 steps the first sentence is a smudge, and in training the feedback about it shrinks to almost nothing: **vanishing gradients through time**.

An **LSTM** adds a notebook (the **cell state**) with gatekeepers deciding what to erase, what to write and what to read out. If nothing needs changing, the notebook is carried forward untouched, so information can survive hundreds of steps.

Tiny example: over 5 steps, an LSTM with keep-gates 0.9, 0.99, 0.5, 0.95 and 1.0 passes back about 0.42 of the signal; a plain RNN in the same spot about 0.05.

RNNs must read strictly in order, which is slow; transformers look at all words at once.

Words to know:

- **Hidden state**: the RNN's running summary.
- **BPTT**: backpropagation through the unrolled time steps.
- **Forget, input, output gates**: 0-to-1 switches controlling memory.
- **GRU**: a simpler gated RNN.
- **Attention**: every position looking at every other directly.

## Recurrence

Sequences (text, audio, time series) have variable length and order matters. An RNN reads one step at a
time and carries a **hidden state** summarizing the past, with the **same weights at every step**:

`hₜ = tanh(Wₓ xₜ + Wₕ hₜ₋₁ + b)`,  output `yₜ = W_y hₜ`.

Training unrolls the loop over time and backpropagates through the unrolled graph: **backpropagation
through time (BPTT)**. Long sequences are cut into chunks (truncated BPTT).

## Why plain RNNs forget

`∂hₜ/∂hₜ₋₁ = diag(1 - hₜ²) Wₕ`. The gradient from step T back to step 1 multiplies T - 1 such matrices.
If Wₕ's largest singular value is below 1 the gradient **vanishes** exponentially with distance; above 1
it **explodes**. In practice vanilla RNNs struggle to use information more than about 10 to 20 steps back.

```python run
import numpy as np
rng = np.random.default_rng(0)
H = 16
for scale in [0.5, 1.0, 1.5]:
    Wh = rng.normal(0, scale / np.sqrt(H), (H, H))
    Wx = rng.normal(0, 1 / np.sqrt(H), (H, 1))
    h = np.zeros(H); hs = []
    xs = rng.normal(size=50)
    for x in xs:                                    # forward
        h = np.tanh(Wh @ h + Wx[:, 0] * x); hs.append(h)
    J = np.eye(H); norms = {}
    for t in range(49, 0, -1):                      # dh_49 / dh_t
        J = J @ (np.diag(1 - hs[t] ** 2) @ Wh)
        if 49 - t in (1, 10, 40):
            norms[49 - t] = np.linalg.norm(J)
    print(f"Wh scale {scale}: |d h_T / d h_(T-k)| for k=1,10,40 ->", {k: f"{v:.1e}" for k, v in norms.items()})
```

With small recurrent weights the gradient from 40 steps back is about 1e-10: no learning signal at all.
Larger weights keep more of it, but here tanh saturation (its derivative shrinks as units saturate)
stops it from exploding; with linear or ReLU units, scale 1.5 would blow up exponentially instead. A
plain RNN lives on a knife edge between the two.

## LSTM: a gated memory

The LSTM adds a **cell state** `c` that is updated mostly additively, plus gates (sigmoids in [0, 1])
that decide what to forget, write and output:

```
f = σ(W_f [h, x] + b_f)        forget gate
i = σ(W_i [h, x] + b_i)        input gate
g = tanh(W_g [h, x] + b_g)     candidate values
o = σ(W_o [h, x] + b_o)        output gate
c = f * c_prev + i * g         additive update: gradient flows through f, not through a squashing matmul
h = o * tanh(c)
```

When `f ≈ 1` and `i ≈ 0`, `c` is copied unchanged: `∂cₜ/∂cₜ₋₁ = f`, so gradients can survive hundreds of
steps (the "constant error carousel"). Initializing the forget bias to 1 helps. The **GRU** merges gates
(update and reset, no separate cell) with fewer parameters and similar accuracy.

```python run
import numpy as np
sigmoid = lambda z: 1 / (1 + np.exp(-z))
class LSTMCell:
    def __init__(self, d_in, d_h, seed=0):
        rng = np.random.default_rng(seed)
        self.W = rng.normal(0, 1 / np.sqrt(d_in + d_h), (d_in + d_h, 4 * d_h))
        self.b = np.zeros(4 * d_h); self.b[:d_h] = 1.0          # forget-gate bias = 1
        self.d_h = d_h
    def __call__(self, x, h, c):
        z = np.concatenate([h, x]) @ self.W + self.b
        d = self.d_h
        f, i, o = sigmoid(z[:d]), sigmoid(z[d:2 * d]), sigmoid(z[2 * d:3 * d])
        g = np.tanh(z[3 * d:])
        c = f * c + i * g
        h = o * np.tanh(c)
        return h, c

cell = LSTMCell(d_in=3, d_h=4)
h, c = np.zeros(4), np.zeros(4)
seq = np.random.default_rng(1).normal(size=(5, 3))
for t, x in enumerate(seq):
    h, c = cell(x, h, c)
print("final h:", np.round(h, 4))
print("final c:", np.round(c, 4))
print("parameters:", cell.W.size + cell.b.size, "= 4 * (d_h * (d_in + d_h) + d_h)")
```

## Teaching an RNN to remember: a tiny experiment

Task: read a sequence of noise and output the **first** value at the end. The RNN must carry it across
all steps. We train only the readout (an "echo state" shortcut, so it runs fast here) and compare how much
of the first input survives in the final hidden state of a tanh RNN vs an LSTM-like additive memory.

```python run
import numpy as np
rng = np.random.default_rng(0)
def final_states(T, cell, n=400, H=32):
    Wh = rng.normal(0, 0.9 / np.sqrt(H), (H, H)); Wx = rng.normal(0, 1, H)
    X = rng.normal(size=(n, T)); states = []
    for seq in X:
        h = np.zeros(H)
        for t, x in enumerate(seq):
            if cell == "rnn":
                h = np.tanh(Wh @ h + Wx * x)
            else:                              # additive memory: c = f*c + i*g with f=0.98, writing mostly at t=0
                h = 0.98 * h + (1.0 if t == 0 else 0.05) * np.tanh(Wx * x)
        states.append(h)
    return np.array(states), X[:, 0]
for T in [5, 20, 60]:
    out = []
    for cell in ["rnn", "additive"]:
        S, target = final_states(T, cell)
        w, *_ = np.linalg.lstsq(S[:300], target[:300], rcond=None)
        pred = S[300:] @ w
        out.append(np.corrcoef(pred, target[300:])[0, 1])
    print(f"T={T:<3} recall of x_0 (correlation): tanh RNN {out[0]:.2f}   additive memory {out[1]:.2f}")
```

The tanh RNN's memory of the first input fades with sequence length; the additive, gated memory keeps it.
This is a simplification (a real LSTM learns its gates), but it is the mechanism.

## Training an RNN and an LSTM with full BPTT

The experiment above trains only a readout. Here both models are trained end to end. The forward pass
keeps every step's activations, the backward pass walks the steps in reverse (**backpropagation through
time**), and Adam updates the shared weights. The task needs memory: the first input is +1 or -1, the
next 24 are pure noise, and the label is the sign of the first input.

The LSTM backward step is the forward equations differentiated. With `dc` the gradient on the cell state:

```
do = dh * tanh(c)                    dc += dh * o * (1 - tanh(c)²)
df = dc * c_prev   di = dc * g   dg = dc * i      (then through each gate's σ' or tanh')
dc_prev = dc * f                     <- the additive path: no matrix multiply, no squashing
dh_prev = (dz @ Wᵀ)[:, :H]           <- the recurrent path, through W like an RNN
```

```python run
import numpy as np
sig = lambda z: 1 / (1 + np.exp(-z))
T, H, B = 25, 8, 32                     # sequence length, hidden size, batch size

def batch(rng):
    """Remember the first token: x_0 is +1 or -1, then T-1 steps of noise; the label is (x_0 > 0)."""
    X = rng.normal(0, 1, (B, T, 1)); s = rng.choice([-1.0, 1.0], B); X[:, 0, 0] = s
    return X, (s > 0).astype(float)

def init(kind, rng):
    G = 4 if kind == "lstm" else 1                                  # LSTM: f, i, o, g blocks
    p = {"W": rng.normal(0, 1 / np.sqrt(H + 1), (H + 1, G * H)), "b": np.zeros(G * H),
         "Wy": rng.normal(0, 0.1, H), "by": np.zeros(1)}
    if kind == "lstm": p["b"][:H] = 1.0                             # forget-gate bias = 1
    return p

def loss_and_grads(p, X, y, kind):
    h = np.zeros((B, H)); c = np.zeros((B, H)); cache = []
    for t in range(T):                                              # forward, keeping what BPTT needs
        hx = np.concatenate([h, X[:, t]], 1); z = hx @ p["W"] + p["b"]
        if kind == "rnn":
            h = np.tanh(z); cache.append((hx, h))
        else:
            f, i, o, g = sig(z[:, :H]), sig(z[:, H:2*H]), sig(z[:, 2*H:3*H]), np.tanh(z[:, 3*H:])
            c_prev = c; c = f * c + i * g; h = o * np.tanh(c)
            cache.append((hx, f, i, o, g, c_prev, c))
    logit = h @ p["Wy"] + p["by"]; prob = sig(logit)
    loss = float(np.mean(np.logaddexp(0, logit) - y * logit))
    gr = {k: np.zeros_like(v) for k, v in p.items()}
    dlogit = (prob - y) / B
    gr["Wy"] = h.T @ dlogit; gr["by"] = np.array([dlogit.sum()])
    dh = np.outer(dlogit, p["Wy"]); dc = np.zeros((B, H)); dh_last = np.linalg.norm(dh)
    for t in reversed(range(T)):                                    # backpropagation through time
        if kind == "rnn":
            hx, ht = cache[t]; dz = dh * (1 - ht ** 2)
        else:
            hx, f, i, o, g, c_prev, ct = cache[t]
            tc = np.tanh(ct); do = dh * tc; dc = dc + dh * o * (1 - tc ** 2)
            df, di, dg = dc * c_prev, dc * g, dc * i
            dz = np.concatenate([df * f * (1 - f), di * i * (1 - i), do * o * (1 - o), dg * (1 - g ** 2)], 1)
            dc = dc * f                                             # the additive path: d c_t / d c_(t-1) = f
        gr["W"] += hx.T @ dz; gr["b"] += dz.sum(0)
        dh = (dz @ p["W"].T)[:, :H]
    return loss, gr, prob, np.linalg.norm(dh) / dh_last  # last: |dL/dh_0| / |dL/dh_(T-1)|

def train(kind, steps=150, lr=0.01, seed=0):
    rng = np.random.default_rng(seed); p = init(kind, rng)
    m = {k: np.zeros_like(v) for k, v in p.items()}; v2 = {k: np.zeros_like(v) for k, v in p.items()}
    ratio = loss_and_grads(p, *batch(np.random.default_rng(99)), kind)[3]
    print(f"{kind:<4} at init: gradient reaching step 0 is {ratio:.1e} x the gradient at step {T - 1}")
    for s in range(1, steps + 1):                                   # Adam
        X, y = batch(rng); loss, gr, _, _ = loss_and_grads(p, X, y, kind)
        for k in p:
            g = np.clip(gr[k], -1, 1)                               # gradient clipping
            m[k] = 0.9 * m[k] + 0.1 * g; v2[k] = 0.999 * v2[k] + 0.001 * g ** 2
            p[k] -= lr * (m[k] / (1 - 0.9 ** s)) / (np.sqrt(v2[k] / (1 - 0.999 ** s)) + 1e-8)
        if s % 50 == 0:
            Xt, yt = batch(np.random.default_rng(99)); pt = loss_and_grads(p, Xt, yt, kind)[2]
            print(f"{kind:<4} step {s}  loss {loss:.3f}  held-out accuracy {np.mean((pt > 0.5) == yt):.2f}")

train("rnn"); train("lstm")
```

The backward passes were checked against central finite differences (relative error about 1e-8 for the
RNN and 3e-7 for the LSTM); a gradient check is the first thing to do with hand-written BPTT.

Reading the output honestly:

* **At initialization**, only about 1e-3 (RNN) and 6e-3 (LSTM) of the loss gradient reaches step 0. That
  is the vanishing-gradient problem in one number. The LSTM keeps more because its cell path multiplies
  by the forget gate (initialized near σ(1) ≈ 0.73) instead of by `Wₕ` and tanh'.
* **Both learn this 25-step task.** The LSTM reaches 100% held-out accuracy and the RNN 94%. A gap of 25
  steps with a clean ±1 signal is within a tanh RNN's reach. Push T into the hundreds (too slow to run
  here) and the RNN stalls at chance while the LSTM still learns. That is the result of Hochreiter and
  Schmidhuber's original long-time-lag experiments.
* Gradient **clipping** (here elementwise to [-1, 1]; `clip_grad_norm_` in PyTorch) is standard for
  recurrent nets, because the same Jacobians that vanish can also explode.

## Exercise: gradient through the cell state vs through tanh

Over 5 steps, one LSTM unit has forget gates `f`. Ignoring the other paths, the gradient reaching
`c_0` is the product of the forget gates. A scalar tanh RNN with recurrent weight 0.9 and activations `h`
multiplies by `0.9 · (1 - hₜ²)` at each step instead. Print both products rounded to 4.

```python exercise id=cellgrad
import numpy as np
f = np.array([0.9, 0.99, 0.5, 0.95, 1.0])
h = np.array([0.5, 0.8, 0.3, 0.6, 0.7])
# TODO
print(0.0, 0.0)
```

```text expect id=cellgrad
0.4232 0.0474
```
```python solution id=cellgrad
import numpy as np
f = np.array([0.9, 0.99, 0.5, 0.95, 1.0])
h = np.array([0.5, 0.8, 0.3, 0.6, 0.7])
lstm = np.prod(f)
rnn = np.prod(0.9 * (1 - h ** 2))
print(round(float(lstm), 4), round(float(rnn), 4))
```

By hand: 0.9 · 0.99 · 0.5 · 0.95 · 1.0 = 0.4232. The RNN gets 0.9⁵ · (0.75 · 0.36 · 0.91 · 0.64 · 0.51) =
0.5905 · 0.0802 = 0.0474. A single forget gate of 0.5 halves the LSTM's signal, but the network learns
to keep `f ≈ 1` when it needs to remember. The RNN pays the tanh' tax at every step whatever it learns.

## Why transformers replaced RNNs

RNNs are **sequential**: step t needs step t-1, so training cannot be parallelized across time, and
information between distant tokens must pass through every intermediate state. **Attention** lets every
position look at every other position directly, in parallel, in one matrix multiply. That is the start
of the next track.

```python
# PyTorch (static)
import torch.nn as nn
lstm = nn.LSTM(input_size=32, hidden_size=64, num_layers=2, batch_first=True, dropout=0.1)
out, (h_n, c_n) = lstm(x)         # x: (batch, seq, 32) -> out: (batch, seq, 64)
gru = nn.GRU(32, 64, batch_first=True)
```

## Exercise: one RNN step

Compute `h1 = tanh(Wx * x + Wh @ h0 + b)` and print it rounded to 4.

```python exercise id=rnnstep
import numpy as np
Wx = np.array([0.5, -1.0])
Wh = np.array([[0.1, 0.2], [0.3, 0.4]])
b = np.array([0.0, 0.1])
h0 = np.array([1.0, -1.0])
x = 2.0
# TODO
print(np.round(np.zeros(2), 4))
```

```text expect id=rnnstep
[ 0.7163 -0.964 ]
```
```python solution id=rnnstep
import numpy as np
Wx = np.array([0.5, -1.0])
Wh = np.array([[0.1, 0.2], [0.3, 0.4]])
b = np.array([0.0, 0.1])
h0 = np.array([1.0, -1.0])
x = 2.0
print(np.round(np.tanh(Wx * x + Wh @ h0 + b), 4))
```

## Exercise: LSTM parameter count

Print the number of parameters of a single-layer LSTM with input size 100 and hidden size 256, using
`4 * (hidden * (input + hidden) + hidden)` (one bias per gate; PyTorch keeps two bias vectors, adding
another `4 * hidden`). Print both counts.

```python exercise id=lstmparams
d_in, d_h = 100, 256
# TODO
print(0, 0)
```

```text expect id=lstmparams
365568 366592
```
```python solution id=lstmparams
d_in, d_h = 100, 256
one_bias = 4 * (d_h * (d_in + d_h) + d_h)
print(one_bias, one_bias + 4 * d_h)
```

## Interview check

**Q: Why do vanilla RNNs suffer from vanishing gradients?**
> Backprop through time multiplies the Jacobian diag(tanh')·W_h once per time step. With spectral norm below 1 (and tanh' ≤ 1) the product shrinks exponentially with the time gap, so long-range dependencies get no learning signal; above 1 it explodes (fixed by clipping).

**Q: How does an LSTM solve it?**
> The cell state is updated additively, c_t = f ⊙ c_{t-1} + i ⊙ g, so ∂c_t/∂c_{t-1} = f, which the network can keep near 1. Gates learn when to keep, write and expose information, giving a gradient highway across many steps.

**Q: LSTM vs GRU?**
> A GRU has two gates (update, reset) and no separate cell state, so about 25% fewer parameters and faster; accuracy is usually comparable. LSTMs can be slightly better on long or complex sequences.

**Q: What is truncated BPTT?**
> Backpropagating through a fixed window of steps rather than the whole sequence, carrying the hidden state forward (detached) between windows. It bounds memory and compute but limits the learnable dependency length to roughly the window.

**Q: Why did transformers replace RNNs?**
> RNNs process tokens sequentially, preventing parallel training across time, and route long-range information through many steps. Self-attention connects all positions directly with O(1) path length and is fully parallel on GPUs, at the cost of O(n²) attention in sequence length.

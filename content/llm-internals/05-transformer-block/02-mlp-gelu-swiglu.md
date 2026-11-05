---
title: The MLP, GELU and SwiGLU
description: What the position-wise feed-forward network does, the GELU and SiLU activations, gated linear units, and why SwiGLU models use an 8/3 expansion.
minutes: 13
objectives:
  - Implement the transformer MLP with GELU
  - Implement SwiGLU and count its parameters
  - Explain the division of labour between attention and MLP
---

## Explain it like I'm 10

Each transformer layer has two parts. Attention lets tokens share information with each other. The MLP then lets each token think on its own about what it just gathered.

Picture a group project. First everyone talks and swaps notes (attention). Then each person goes back to their desk and works through it alone (MLP). The desk work is where lots of remembered facts live, like "the capital of France is Paris".

The MLP stretches each token's list of numbers to about four times longer, passes them through a bend so the model can learn more than straight lines, and squeezes them back.

- **GELU** and **SiLU** are smooth bends: they let positive values through and gently shrink negative ones.
- **SwiGLU** adds a gate: one part decides how much of another part passes, like a dimmer switch. It has three grids instead of two, so its middle size is made smaller (about 8/3 times the width) to keep the cost the same.

Tiny example: width 4096 times 8, divided by 3, is about 10,923, rounded up to 11,008.

Words to know:
- **MLP (feed-forward network)**: the per-token expand, bend, shrink part of a layer.
- **Activation function**: the bend applied between the two grids.
- **ReLU**: keep positives, set negatives to zero.
- **Gate**: a multiplier that controls how much of a signal passes through.
- **Hidden size**: the length of the stretched middle list.

## Attention mixes tokens, the MLP thinks per token

Attention moves information *between* positions. The MLP (feed-forward network) runs independently on each
position: expand d to 4d, nonlinearity, project back. It holds roughly two thirds of the parameters of a block
and is where much factual association ("Paris is the capital of" -> "France") is stored, per interpretability work
on key-value memories in MLPs.

```text
MLP(x) = W2 * act(W1 x + b1) + b2       W1: d x 4d,  W2: 4d x d   -> 8 d^2 params
```

## Activations

* **ReLU**: max(0, x). Dead units, a kink at 0.
* **GELU**: `x * Phi(x)` (Phi = Gaussian CDF), smooth; GPT-2 and BERT use the tanh approximation
  `0.5 x (1 + tanh(sqrt(2/pi) (x + 0.044715 x^3)))`.
* **SiLU / Swish**: `x * sigmoid(x)`.

```python run
import numpy as np, math
xs = np.array([-3.0, -1.0, -0.5, 0.0, 0.5, 1.0, 3.0])
relu = np.maximum(0, xs)
gelu_exact = np.array([0.5 * x * (1 + math.erf(x / math.sqrt(2))) for x in xs])
gelu_tanh = 0.5 * xs * (1 + np.tanh(np.sqrt(2 / np.pi) * (xs + 0.044715 * xs ** 3)))
silu = xs / (1 + np.exp(-xs))
for name, v in [("relu", relu), ("gelu", gelu_exact), ("gelu~", gelu_tanh), ("silu", silu)]:
    print(f"{name:6}", np.round(v, 4))
```

## Gated linear units: SwiGLU

Shazeer (2020) showed gated variants beat plain MLPs. SwiGLU, used by Llama, Mistral, Qwen and PaLM:

```text
SwiGLU(x) = W_down ( SiLU(W_gate x) * (W_up x) )        (* is elementwise)
```

There are three matrices instead of two. To keep parameters equal to a 4d MLP (8d^2), the hidden size is set to
**(2/3) x 4d = 8d/3**, rounded to a multiple of 256 or similar. Llama 2 7B: d = 4096, hidden 11008
(8 x 4096 / 3 = 10923, rounded up to a multiple of 256).

```python run
import numpy as np
rng = np.random.default_rng(0)
d = 6; h = 16
x = rng.normal(size=(3, d))
Wg, Wu = rng.normal(size=(d, h)) * 0.3, rng.normal(size=(d, h)) * 0.3
Wd = rng.normal(size=(h, d)) * 0.3
silu = lambda z: z / (1 + np.exp(-z))
y = (silu(x @ Wg) * (x @ Wu)) @ Wd
print("out shape", y.shape, "first row", np.round(y[0], 4))
```

```python
# PyTorch, Llama-style (static)
class LlamaMLP(nn.Module):
    def __init__(self, d, hidden):
        super().__init__()
        self.gate_proj = nn.Linear(d, hidden, bias=False)
        self.up_proj = nn.Linear(d, hidden, bias=False)
        self.down_proj = nn.Linear(hidden, d, bias=False)
    def forward(self, x):
        return self.down_proj(F.silu(self.gate_proj(x)) * self.up_proj(x))
```

## Exercise: MLP parameter counts

For d = 4096, print (as integers): a GELU MLP's weight count with 4x expansion and no biases, the SwiGLU hidden
size rounded **up** to a multiple of 256 from 8d/3, and the SwiGLU weight count with that hidden size.

```python exercise id=mlpparams
d = 4096
# TODO
print(0, 0, 0)
```

```text expect id=mlpparams
134217728 11008 135266304
```

```python solution id=mlpparams
import math
d = 4096
gelu_params = 2 * d * 4 * d
hidden = math.ceil(8 * d / 3 / 256) * 256
swiglu_params = 3 * d * hidden
print(gelu_params, hidden, swiglu_params)
```

11008 is exactly Llama 2 7B's intermediate size.

## Interview check

**Q: What does the MLP in a transformer block do that attention does not?**
> It applies a nonlinear transformation to each position independently, adding most of the model's parameters and capacity; attention only moves and mixes information across positions with (per head) a weighted average.

**Q: What is SwiGLU?**
> A gated feed-forward layer: SiLU(x Wgate) multiplied elementwise by x Wup, then projected down. The gate lets the network modulate features multiplicatively; it trains better than a plain GELU MLP at equal parameters.

**Q: Why is Llama's MLP hidden size 11008 rather than 16384?**
> SwiGLU has three matrices instead of two, so the hidden size is scaled by 2/3 (8d/3 = 10923) to keep parameters equal to a 4d two-matrix MLP, then rounded to a hardware-friendly multiple of 256.

**Q: GELU vs ReLU?**
> GELU is smooth and weights inputs by their Gaussian CDF, passing small negative values and having nonzero gradient near 0; it performed better in BERT and GPT. ReLU is cheaper but has a kink and can produce dead units.

**Q: Roughly what fraction of a dense transformer's parameters are in the MLPs?**
> About two thirds: per layer, attention is 4d^2 and the MLP 8d^2, so the MLP is 8/12 of the block (ignoring embeddings, norms and GQA savings).

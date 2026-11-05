---
title: RNNs, vanishing gradients and LSTM (1990 to 1997)
description: Elman nets, why gradients shrink exponentially through time, and how the LSTM's additive cell state fixed it.
minutes: 14
objectives:
  - Run a recurrent network by hand
  - Measure gradient decay through time
  - Explain why LSTM's additive path preserves gradients
---

## Explain it like I'm 10

To understand a sentence you read one word at a time and keep a little memory of what came
before. A **recurrent neural network** (RNN) does the same: it has a memory box, the **hidden state**, that it updates at
every word.

The problem is like the telephone game. A message whispered down a long line gets quieter and quieter until it is gone.
When the network learns, its correction message travels backwards through every word, and it shrinks a bit at each step.
After 50 steps it is basically zero. That is the **vanishing gradient**.

**Example:** multiply by 0.5 ten times and you get about 0.001. The **LSTM** (1997) adds a "memory conveyor belt" that
carries information straight along, so the message does not fade.

Now the full adult version.

## Recurrence

Jordan (1986) and Elman (1990) networks carry a hidden state from step to step: `h_t = tanh(W h_{t-1} + U x_t + b)`. That
lets a network process sequences of any length with a fixed number of weights, the obvious design for language and speech.

```python run
import numpy as np
rng = np.random.default_rng(0)
W = rng.normal(0, 0.5, (4, 4)); U = rng.normal(0, 0.5, (4, 1))
h = np.zeros(4)
for t, x in enumerate([1.0, 0.0, 0.0, 0.0, 0.0]):
    h = np.tanh(W @ h + U[:, 0] * x)
    print(t, np.round(h, 3).tolist())
```

The input at step 0 fades from the state over the next steps. That fading is also what happens to the **gradient** going
backwards.

## The vanishing gradient

Backprop through time multiplies one Jacobian per step: `dh_T/dh_0 = prod W^T diag(1 - h_t^2)`. If those factors have
norm below 1, the product shrinks **exponentially** with distance. Sepp Hochreiter's 1991 diploma thesis analysed it;
Bengio, Simard and Frasconi (1994) showed learning long-range dependencies with gradient descent is hard. Norms above 1
give the opposite, exploding gradients, fixed by clipping.

```python run
import numpy as np
for factor in [0.9, 0.5, 1.1]:
    print(factor, [f"{factor ** t:.2e}" for t in (1, 10, 50, 100)])
```

## LSTM, 1997

Hochreiter and Schmidhuber's Long Short-Term Memory adds a **cell state** updated additively:
`c_t = f_t * c_{t-1} + i_t * g_t`. The gradient through `c` is multiplied by the forget gate `f_t`, which the network can
hold near 1, so information and gradient can travel hundreds of steps. (The forget gate itself was added by Gers,
Schmidhuber and Cummins in 2000.) GRUs (Cho et al., 2014) are a simpler variant.

LSTMs ran Google Translate, Siri and Alexa speech recognition in the mid 2010s. They lost to Transformers because they are
**sequential**: step t needs step t-1, so you cannot parallelise over the sequence during training. Deeper version:
[RNNs and LSTMs](/learn/ml-foundations/11-architectures/02-rnns-and-lstms).

Interestingly, the residual connection in ResNets (2015) and Transformers is the same trick as the LSTM cell: an additive
path that lets gradients flow unchanged.

## Exercise: how far can a gradient travel?

For a per-step factor `f`, find the number of steps until the gradient falls below 1e-3 (smallest `t` with `f**t < 1e-3`).
Print it for 0.5, 0.9, 0.99 and 0.999.

```python exercise id=horizon
for f in [0.5, 0.9, 0.99, 0.999]:
    t = 0
    # TODO: increase t until f ** t < 1e-3
    print(f, t)
```

```python solution id=horizon
for f in [0.5, 0.9, 0.99, 0.999]:
    t = 0
    while f ** t >= 1e-3:
        t += 1
    print(f, t)
```

```text expect id=horizon
0.5 10
0.9 66
0.99 688
0.999 6905
```

Check: ln(1e-3)/ln(0.5) = 9.97, so 10 steps. An LSTM forget gate near 0.999 keeps a usable gradient for thousands of steps.

## Interview check

**Q: What is the vanishing gradient problem?**
> Backprop through many steps or layers multiplies many factors; if they are below 1 the gradient shrinks exponentially, so early steps get no learning signal. Above 1 they explode.

**Q: How does LSTM fix it?**
> The cell state is updated additively, c_t = f_t c_{t-1} + i_t g_t, so the gradient along c is scaled by the forget gate, which can stay near 1, instead of passing through a squashing nonlinearity each step.

**Q: How do you fix exploding gradients?**
> Gradient clipping by norm, plus careful initialisation and normalisation.

**Q: Why did Transformers replace LSTMs?**
> LSTMs are sequential, so training cannot be parallelised over time, and long-range information still passes through many steps. Self-attention connects every pair of positions in one step and parallelises on GPUs.

**Q: What is common to LSTM cells and residual connections?**
> An additive identity path, so gradients flow through unchanged. It is the key to training very deep or very long computations.

---
title: Hopfield networks and Boltzmann machines (1982 to 1985)
description: Memory as an energy landscape, the Hebbian rule, a Hopfield net that repairs a corrupted pattern, and why this work won the 2024 Nobel Prize in Physics.
minutes: 14
objectives:
  - Store and recall patterns in a Hopfield network
  - Explain the energy function and why updates always go downhill
  - Connect Hopfield and Boltzmann machines to the 2024 Nobel and to modern attention
---

## Explain it like I'm 10

Imagine a bumpy floor with a few deep dips in it. Drop a marble anywhere and it rolls down into the nearest dip. Now
imagine each dip is a **memory**, say a picture of a smiley face. If you show the network a smudged smiley, that is like
dropping the marble near the smiley dip: it rolls down and you get the clean smiley back. That rolling-downhill machine is
a **Hopfield network**.

**Example:** you hear half a song and your brain fills in the rest. A Hopfield net does that with patterns of on and off
dots.

Words to know: a **pattern** is a list of +1 and -1 values (dots on or off). **Energy** is the height of the marble on the
floor: low energy means "this looks like a memory". The **Hebbian rule** is "neurons that fire together wire together".

Now the full adult version.

## The history

| Year | Work | Idea |
|---|---|---|
| 1949 | Donald Hebb, *The Organization of Behavior* | Connections strengthen when two neurons are active together |
| 1982 | John Hopfield, PNAS | A recurrent net of binary units with symmetric weights has an energy that never increases under updates; stored patterns are its minima |
| 1985 | Ackley, Hinton and Sejnowski | The Boltzmann machine: stochastic units and hidden units, trained to model a probability distribution |
| 2002 to 2006 | Hinton | Restricted Boltzmann machines trained with contrastive divergence, stacked into the 2006 deep belief nets (module 05) |
| 2016 to 2020 | Krotov and Hopfield; Ramsauer et al. | "Dense" or modern Hopfield networks with far larger capacity; Ramsauer et al. (2020) showed their update rule is the softmax attention of Transformers |
| Oct 2024 | Nobel Prize in Physics | Awarded to Hopfield and Hinton "for foundational discoveries and inventions that enable machine learning with artificial neural networks" |

Hopfield's 1982 paper was one reason physicists entered neural-net research in the 1980s and, alongside backprop, part of
the connectionist revival.

## A Hopfield net, live

Store two 16-bit patterns with the Hebbian rule `W = (1/N) sum_p x_p x_p^T` (zero diagonal), corrupt one, and let the
units update one at a time: `s_i = sign(W_i . s)`.

```python run
import numpy as np
A = np.array([1,1,1,1,-1,-1,-1,-1,1,1,1,1,-1,-1,-1,-1])      # pattern A: stripes
B = np.array([1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1])      # pattern B: checks
P = np.stack([A, B])
W = P.T @ P / P.shape[1]                                     # Hebbian rule: neurons that fire together wire together
np.fill_diagonal(W, 0)
energy = lambda s: -0.5 * s @ W @ s
noisy = A.copy(); noisy[[0, 5, 9]] *= -1                     # flip 3 of 16 bits
s = noisy.copy()
for sweep in range(3):                                       # asynchronous updates, fixed order
    for i in range(len(s)):
        s[i] = 1 if W[i] @ s >= 0 else -1
    print("sweep", sweep, "bits wrong vs A:", int((s != A).sum()), "energy", round(float(energy(s)), 3))
print("recovered A:", bool((s == A).all()), " energy of noisy start:", round(float(energy(noisy)), 3))
```

One sweep repairs all three flipped bits and the energy `E = -1/2 s^T W s` drops from -2.25 to -7.0, the bottom of A's
dip. Each asynchronous update can only lower or keep the energy (because W is symmetric with a zero diagonal), so the
network must settle; that guarantee was Hopfield's key result.

## Capacity and spurious memories

With the Hebbian rule, a net of N units reliably stores only about **0.138 N** random patterns (Amit, Gutfreund and
Sompolinsky, 1985). Beyond that, memories interfere and the net settles into **spurious** minima: blends of patterns it
never saw. Modern Hopfield networks replace the quadratic energy with an exponential one, which gives capacity
exponential in N, and their one-step update `softmax(beta X^T s)` weighted over stored patterns is exactly attention with
the stored patterns as keys and values.

## Boltzmann machines

A Boltzmann machine makes each unit stochastic: it turns on with probability `sigmoid(input / temperature)`, so the
network samples states with probability proportional to `exp(-E / T)`, the Boltzmann distribution from statistical
physics. Adding **hidden** units lets it learn distributions over data, not just store patterns. Exact training was very
slow; the **restricted** version (no connections within a layer) plus contrastive divergence made it practical and led
to the 2006 deep belief nets. Energy-based models still appear in research, and the physics vocabulary (energy,
temperature) survives in every sampling temperature setting you use with an LLM.

## Exercise: the Hebbian weights

For the two patterns A and B above, `w_ij = (A_i A_j + B_i B_j) / 16`. Print `w_01`, `w_02` and `w_04`.

```python exercise id=hebb
import numpy as np
A = np.array([1,1,1,1,-1,-1,-1,-1,1,1,1,1,-1,-1,-1,-1])
B = np.array([1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1])
def w(i, j):
    return 0.0  # TODO: Hebbian weight over the two patterns, divided by 16
print(w(0, 1), w(0, 2), w(0, 4))
```

```python solution id=hebb
import numpy as np
A = np.array([1,1,1,1,-1,-1,-1,-1,1,1,1,1,-1,-1,-1,-1])
B = np.array([1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1,1,-1])
def w(i, j):
    return float((A[i] * A[j] + B[i] * B[j]) / 16)
print(w(0, 1), w(0, 2), w(0, 4))
```

```text expect id=hebb
0.0 0.125 0.0
```

By hand: units 0 and 1 agree in A (+1) and disagree in B (-1), so they cancel. Units 0 and 2 agree in both: 2/16 = 0.125.

## Exercise: how many memories fit?

Print the approximate Hebbian capacity `int(0.138 * N)` for N = 100, 1000 and 1,000,000.

```python exercise id=capacity
for N in [100, 1000, 1_000_000]:
    cap = 0  # TODO
    print(N, cap)
```

```python solution id=capacity
for N in [100, 1000, 1_000_000]:
    cap = int(0.138 * N)
    print(N, cap)
```

```text expect id=capacity
100 13
1000 138
1000000 138000
```

Linear capacity is why classic Hopfield nets stayed a model of memory rather than a practical store, and why the
exponential capacity of modern Hopfield networks drew attention in 2020.

## Interview check

**Q: What is a Hopfield network?**
> A recurrent network of binary units with symmetric weights set by a Hebbian rule. It has an energy function that asynchronous updates never increase, so it settles into minima, which are the stored patterns: content-addressable memory.

**Q: Why does it always converge?**
> With symmetric weights and zero self-connections, flipping one unit to agree with its input changes the energy by a non-positive amount; energy is bounded below, so the dynamics stop at a local minimum.

**Q: What limits a classic Hopfield net?**
> Capacity of about 0.138 N random patterns with Hebbian learning, and spurious minima that mix stored patterns.

**Q: How do Boltzmann machines differ?**
> Units are stochastic and sample states from the Boltzmann distribution, and hidden units let the model learn a probability distribution over data. Restricted Boltzmann machines made training practical and fed into 2006 deep belief nets.

**Q: Why did Hopfield and Hinton win the 2024 Nobel Prize in Physics, and what links Hopfield nets to Transformers?**
> The Nobel committee cited foundational discoveries enabling machine learning with neural networks, using ideas from statistical physics (energy, Boltzmann distributions). Ramsauer et al. (2020) showed the update of modern Hopfield networks is softmax attention over stored patterns.

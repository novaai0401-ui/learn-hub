---
title: Sampling and MCMC
description: Pseudo-random numbers and seeds, inverse-CDF, Box-Muller, rejection and importance sampling, Markov chains and stationary distributions, Metropolis-Hastings, Gibbs sampling, burn-in, mixing and diagnostics, and a word on HMC.
minutes: 18
objectives:
  - Implement rejection, importance and Metropolis-Hastings sampling
  - Explain why MCMC only needs an unnormalised density
  - Diagnose burn-in, autocorrelation and effective sample size
---

## Explain it like I'm 10

Sometimes you want examples from a shape that is hard to draw directly. Three tricks:

* **Rejection sampling**: throw darts at a big rectangle around the curve, and keep only the darts that land under the curve.
* **Importance sampling**: draw from an easy shape instead, but give each example a weight saying how much the real shape would have liked it.
* **MCMC** (Markov chain Monte Carlo): a wandering hiker on a hilly island who wants to spend time in each place in proportion
  to how high it is. Each step, propose a nearby spot. Higher? Go. Lower? Go only sometimes (more rarely the lower it is).
  After a long walk, the hiker's diary of places is a fair sample of the island's heights. The hiker never needs a map of the
  whole island, only "is this spot higher or lower than where I am?"

That last point is the magic: you only need to compare heights, never to know the total.

## Formal statements

* **Inverse CDF**: `X = F⁻¹(U)`. **Box-Muller**: `Z = √(−2 ln U_1) cos(2πU_2)` is standard normal.
* **Rejection**: find `M` with `p(x) ≤ M q(x)`; draw `x ~ q`, accept with probability `p(x)/(M q(x))`. Acceptance rate `1/M`, which collapses in high dimension.
* **Importance sampling**: `E_p[f] = E_q[f · p/q] ≈ (1/N)Σ f(x_i) w_i`, `w_i = p(x_i)/q(x_i)`. Self-normalised version
  works with unnormalised `p̃`. Effective sample size `ESS = (Σw)²/Σw²`; variance explodes if `q` has lighter tails than `p`.
* **Markov chain**: `x_{t+1} ~ T(· | x_t)`. A distribution `π` is **stationary** if `πT = π`; **detailed balance**
  `π(x)T(x'|x) = π(x')T(x|x')` is sufficient. Irreducible + aperiodic ⇒ convergence to `π`.
* **Metropolis-Hastings**: propose `x' ~ q(·|x)`, accept with `min(1, p̃(x')q(x|x') / (p̃(x)q(x'|x)))`. Normaliser cancels.
  Symmetric `q` (random walk) gives Metropolis: `min(1, p̃(x')/p̃(x))`.
* **Gibbs**: sample each coordinate from its full conditional `p(x_j | x_{−j})`; always accepted.
* Practicalities: discard **burn-in**, tune step size (random-walk acceptance about 0.2–0.5), check autocorrelation, ESS and `R̂` across chains (the Gelman-Rubin statistic: the ratio of between-chain plus within-chain variance to within-chain variance; values near 1, e.g. below 1.01, suggest the chains agree). **HMC/NUTS** (Stan, PyMC, NumPyro) uses gradients to make long, accepted moves.

## Worked example by hand

Target `p̃(x) = e^{−x²/2}` (unnormalised normal). At `x = 0` propose `x' = 1`: ratio `e^{−0.5} ≈ 0.607`, accept with
probability 0.607. From `x = 1` proposing `0`: ratio `e^{0.5} > 1`, always accept. Detailed balance:
`p(0)·0.607 = p(1)·1` since `p(1)/p(0) = 0.607` ✓.

```python run
import numpy as np
rng = np.random.default_rng(0)
# rejection sampling Beta(2,5) density 30 x (1-x)^4 under a uniform box of height M = 2.5
p = lambda x: 30 * x * (1 - x) ** 4
xs = rng.random(200_000); keep = rng.random(200_000) * 2.5 < p(xs)
print("rejection: accept rate", round(float(keep.mean()), 3), " mean", round(float(xs[keep].mean()), 4), " (true 2/7 =", round(2 / 7, 4), ")")
# importance sampling: E[X^2] under N(0,1) using q = N(0, 2^2)
q_s = rng.normal(0, 2, 100_000)
w = np.exp(-q_s ** 2 / 2) / (np.exp(-q_s ** 2 / 8) / 2)
print("importance E[X^2]:", round(float(np.mean(w * q_s ** 2)), 3), " ESS fraction:", round(float(w.sum() ** 2 / (w ** 2).sum() / len(w)), 3))
# Metropolis on a bimodal unnormalised target
log_p = lambda x: np.logaddexp(-0.5 * (x + 2) ** 2, -0.5 * (x - 2) ** 2)
def metropolis(step, n=8_000):
    x, out, acc = 0.0, np.empty(n), 0
    for t in range(n):
        prop = x + step * rng.normal()
        if np.log(rng.random()) < log_p(prop) - log_p(x):
            x, acc = prop, acc + 1
        out[t] = x
    return out, acc / n
for step in [0.1, 2.5, 50.0]:
    chain, rate = metropolis(step)
    c = chain[1000:]
    ac1 = np.corrcoef(c[:-1], c[1:])[0, 1]
    print(f"step {step:>4}: accept {rate:.2f}, mean {c.mean():+.2f}, E[x^2] {np.mean(c ** 2):.2f} (true 5.00), lag-1 autocorr {ac1:.3f}")
```

Tiny steps accept almost everything but crawl (high autocorrelation, may stick in one mode); huge steps are almost always rejected. The middle works.

## Where it is used in ML/AI

* Bayesian neural nets and probabilistic programming (Stan, PyMC, NumPyro use NUTS).
* Importance weights in off-policy RL and PPO's probability ratio (module 13), and in evaluating language models on other models' samples.
* Langevin dynamics (gradient MCMC) is the sampler inside score-based diffusion models (module 13).
* Sampling the next token is inverse-CDF sampling over the softmax ([decoding](/learn/llm-internals/07-decoding/01-greedy-temperature-topk-topp)).

## Exercise: Box-Muller

Using `U1, U2` from `np.random.default_rng(1).random((2, 100_000))`, build standard normals with Box-Muller and print their mean and standard deviation rounded to 2 decimals.

```python exercise id=boxmuller
import numpy as np
U1, U2 = np.random.default_rng(1).random((2, 100_000))
# TODO
print(0)
print(0)
```

```text expect id=boxmuller
0.00
1.00
```

```python solution id=boxmuller
import numpy as np
U1, U2 = np.random.default_rng(1).random((2, 100_000))
Z = np.sqrt(-2 * np.log(U1)) * np.cos(2 * np.pi * U2)
print(f"{abs(Z.mean()):.2f}")
print(f"{Z.std():.2f}")
```

## Exercise: MH acceptance probability

Target `p̃(x) = x^2 e^{−x}` on `x > 0`, symmetric proposal. Current `x = 2`, proposed `x' = 3`. Print the acceptance probability to 4 decimals.

```python exercise id=mh-accept
import math
# TODO
print(0)
```

```text expect id=mh-accept
0.8277
```

```python solution id=mh-accept
import math
pt = lambda x: x ** 2 * math.exp(-x)
print(f"{min(1.0, pt(3) / pt(2)):.4f}")
```

By hand: `(9/4)e^{−1} ≈ 2.25 × 0.3679 ≈ 0.8277`.

## Interview check

**Q: Why does MCMC not need the normalising constant?**
> The acceptance ratio uses `p(x')/p(x)`, in which the constant cancels.

**Q: What is detailed balance?**
> `π(x)T(x'|x) = π(x')T(x|x')`: probability flow between any pair of states is equal in both directions, which makes `π` stationary.

**Q: How do you know an MCMC chain has converged?**
> You never know for sure; use several chains from dispersed starts, `R̂ ≈ 1`, trace plots, autocorrelation and ESS, and discard burn-in.

**Q: When does importance sampling fail?**
> When the proposal misses regions where the target has mass (lighter tails), making weights extremely variable and the ESS tiny; this worsens exponentially with dimension.

**Q: Why HMC over random-walk Metropolis?**
> It uses gradients to simulate Hamiltonian dynamics, making distant proposals with high acceptance, so it scales far better with dimension.

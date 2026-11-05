---
title: Causal inference basics and game theory for GANs and multi-agent systems
description: Correlation vs causation, confounders, potential outcomes and the average treatment effect, randomisation, causal DAGs and the backdoor adjustment, Simpson's paradox, propensity scores; then zero-sum games, minimax, Nash equilibria, the GAN objective and its optimum, and why simultaneous gradient descent cycles.
minutes: 20
objectives:
  - Estimate a causal effect with backdoor adjustment and inverse propensity weighting
  - Explain Simpson's paradox with a confounder
  - Derive the optimal GAN discriminator and the JS-divergence result, and explain gradient-play cycling
---

## Explain it like I'm 10

**Causation**: kids who carry umbrellas are seen with wet shoes more often. Do umbrellas wet shoes? No, rain causes both. Rain is a
**confounder**: a hidden common cause that makes two things move together without one causing the other. To know whether a
medicine really works, flip a coin to decide who gets it (a **randomised experiment**), so nothing else can sneak in as a cause.
When you cannot flip coins, you compare like with like (sunny days with sunny days, rainy with rainy): that is **adjustment**.

**Game theory**: in rock-paper-scissors no fixed choice is safe; the best plan is to pick each one a third of the time. A plan that
nobody wants to change once they know everybody's plan is a **Nash equilibrium**. A **GAN** is a game between a forger (the
generator, making fake pictures) and a detective (the discriminator, spotting fakes). Both get better until the fakes look real.

## Formal statements: causal inference

* **Potential outcomes**: each unit has `Y(1)` (treated) and `Y(0)` (untreated); only one is observed. **ATE** `= E[Y(1) − Y(0)]`.
* Randomisation makes treatment `T` independent of `(Y(0), Y(1))`, so `ATE = E[Y|T=1] − E[Y|T=0]`.
* **Causal DAG**: arrows are direct causes. A confounder `Z → T`, `Z → Y` opens a **backdoor path**. If `Z` blocks all backdoor paths (and is not a descendant of `T`):
  **backdoor adjustment** `P(Y | do(T=t)) = Σ_z P(Y | T=t, Z=z) P(Z=z)`.
* `do(T = t)` (intervention) differs from conditioning `T = t` (observation): `P(Y | do(T)) ≠ P(Y | T)` under confounding.
* **Propensity score** `e(z) = P(T=1 | z)`; **inverse propensity weighting**: `ATE = E[TY/e(Z)] − E[(1−T)Y/(1−e(Z))]`. Needs **overlap** `0 < e < 1` and no unmeasured confounders.
* **Simpson's paradox**: a trend in every subgroup reverses in the pooled data when the subgroup (confounder) is unevenly distributed.
* Do not adjust for **colliders** (`T → C ← Y`): conditioning on them creates spurious association (selection bias).

## Formal statements: game theory

* Two-player **zero-sum** game with payoff matrix `M`: row player maximises `x^T M y`. **Von Neumann minimax**: `max_x min_y x^T M y = min_y max_x x^T M y` for mixed strategies.
* **Nash equilibrium**: no player gains by deviating unilaterally. Exists in mixed strategies for finite games (Nash).
* **GAN**: `min_G max_D V = E_{x~p_data}[log D(x)] + E_{z}[log(1 − D(G(z)))]`. For fixed `G`, the optimal `D*(x) = p_data(x)/(p_data(x) + p_g(x))`;
  then `V = −log 4 + 2·JS(p_data ‖ p_g)`, minimised iff `p_g = p_data`. In practice generators use the non-saturating loss `−log D(G(z))`. WGAN replaces JS with the Wasserstein-1 distance (Lipschitz critic).
* **Gradient play** on the bilinear game `min_x max_y xy`: simultaneous GD rotates and spirals *outwards*; alternating updates, extragradient/optimism, or two-timescale learning rates stabilise it. Multi-agent RL faces non-stationarity for the same reason.

## Worked example by hand

Simpson's paradox (kidney-stone-style numbers): Treatment A succeeds 81/87 on small stones and 192/263 on large; B succeeds 234/270 small and 55/80 large.
A wins in both groups (93% vs 87%, 73% vs 69%) but B wins overall (83% vs 78%) because A was given mostly large (hard) stones.
Backdoor-adjusted (stone-size mix overall 357 small, 343 large of 700): A `0.51·0.931 + 0.49·0.730 ≈ 0.832`, B `0.51·0.867 + 0.49·0.688 ≈ 0.779`: A is better.

Optimal discriminator: if at some `x` `p_data = 0.3`, `p_g = 0.1`, then `D* = 0.75`.

```python run
import numpy as np
succ = {"A": (81, 87, 192, 263), "B": (234, 270, 55, 80)}
w_small = (87 + 270) / 700
for t, (s1, n1, s2, n2) in succ.items():
    print(f"{t}: small {s1 / n1:.3f}, large {s2 / n2:.3f}, pooled {(s1 + s2) / (n1 + n2):.3f}, adjusted {w_small * s1 / n1 + (1 - w_small) * s2 / n2:.3f}")
# observational data with a confounder; naive difference vs IPW vs truth (ATE = 2)
rng = np.random.default_rng(0)
n = 50_000
Z = rng.normal(size=n)
e = 1 / (1 + np.exp(-1.5 * Z))                  # sicker people (high Z) get treated more
T = (rng.random(n) < e).astype(float)
Y = 2 * T - 3 * Z + rng.normal(size=n)          # Z also lowers the outcome
print("naive difference:", round(float(Y[T == 1].mean() - Y[T == 0].mean()), 3))
print("IPW estimate    :", round(float(np.mean(T * Y / e) - np.mean((1 - T) * Y / (1 - e))), 3))
X = np.column_stack([np.ones(n), T, Z])
print("regression adjusting for Z:", round(float(np.linalg.lstsq(X, Y, rcond=None)[0][1]), 3), " (true 2)")
# zero-sum game: rock-paper-scissors equilibrium via fictitious play
M = np.array([[0, -1, 1], [1, 0, -1], [-1, 1, 0]], dtype=float)
counts_x, counts_y = np.ones(3), np.ones(3)
for _ in range(5000):
    counts_x[np.argmax(M @ (counts_y / counts_y.sum()))] += 1
    counts_y[np.argmin((counts_x / counts_x.sum()) @ M)] += 1
print("fictitious play average strategy:", np.round(counts_x / counts_x.sum(), 2).tolist())
# simultaneous gradient play on min_x max_y x*y spirals outward; alternating stays bounded
for mode in ["simultaneous", "alternating"]:
    x, y, eta = 1.0, 1.0, 0.1
    for _ in range(200):
        if mode == "simultaneous":
            x, y = x - eta * y, y + eta * x
        else:
            x = x - eta * y; y = y + eta * x
    print(f"{mode:12s}: distance from equilibrium after 200 steps {np.hypot(x, y):.3f} (start 1.414)")
p_data, p_g = 0.3, 0.1
print("optimal D:", round(p_data / (p_data + p_g), 4))
```

## Where it is used in ML/AI

* Uplift modelling, recommender and ads attribution, offline policy evaluation, and spurious-correlation robustness (shortcut learning is a confounding story).
* A/B tests (module 09) are the randomised gold standard; causal methods are for when you cannot randomise.
* GANs, adversarial training (a min-max game against a perturbation), self-play, debate, and multi-agent LLM systems.

## Exercise: backdoor adjustment

`P(Z=1) = 0.4`. `P(Y=1 | T, Z)`: `T=1,Z=0: 0.5`, `T=1,Z=1: 0.9`, `T=0,Z=0: 0.3`, `T=0,Z=1: 0.8`. Print `P(Y=1 | do(T=1)) − P(Y=1 | do(T=0))` to 4 decimals.

```python exercise id=backdoor
pz1 = 0.4
p = {(1, 0): 0.5, (1, 1): 0.9, (0, 0): 0.3, (0, 1): 0.8}
# TODO
print(0)
```

```text expect id=backdoor
0.1600
```

```python solution id=backdoor
pz1 = 0.4
p = {(1, 0): 0.5, (1, 1): 0.9, (0, 0): 0.3, (0, 1): 0.8}
do = lambda t: (1 - pz1) * p[(t, 0)] + pz1 * p[(t, 1)]
print(f"{do(1) - do(0):.4f}")
```

By hand: `do(1) = 0.6·0.5 + 0.4·0.9 = 0.66`; `do(0) = 0.6·0.3 + 0.4·0.8 = 0.50`; effect `0.16`.

## Exercise: GAN value at the optimum

For discrete `p_data = [0.5, 0.5, 0]` and `p_g = [0.25, 0.25, 0.5]`, compute `D*`, then `V = Σ p_data log D* + Σ p_g log(1 − D*)` (skip zero-probability terms), and `−log 4 + 2·JS`. Print both to 4 decimals (they should match).

```python exercise id=gan-js
import numpy as np
pd = np.array([0.5, 0.5, 0.0]); pg = np.array([0.25, 0.25, 0.5])
# TODO
print(0)
print(0)
```

```text expect id=gan-js
-0.9548
-0.9548
```

```python solution id=gan-js
import numpy as np
pd = np.array([0.5, 0.5, 0.0]); pg = np.array([0.25, 0.25, 0.5])
D = pd / (pd + pg)
V = np.sum(pd[pd > 0] * np.log(D[pd > 0])) + np.sum(pg[pg > 0] * np.log(1 - D[pg > 0]))
m = (pd + pg) / 2
kl = lambda a, b: np.sum(a[a > 0] * np.log(a[a > 0] / b[a > 0]))
print(f"{V:.4f}")
print(f"{-np.log(4) + 2 * (0.5 * kl(pd, m) + 0.5 * kl(pg, m)):.4f}")
```

## Interview check

**Q: What is a confounder and how do you handle it?**
> A common cause of treatment and outcome that creates non-causal association. Randomise; otherwise adjust (stratification, regression, matching, IPW) for a set that blocks all backdoor paths, assuming no unmeasured confounding.

**Q: Explain Simpson's paradox.**
> An association that holds in every subgroup reverses when groups are pooled because a confounder (group membership) is distributed unevenly across treatments; the adjusted (stratified) comparison answers the causal question.

**Q: What does `do(T=t)` mean?**
> Setting `T` by intervention, cutting its incoming arrows in the causal graph; `P(Y|do(T))` is the interventional distribution, generally different from `P(Y|T)`.

**Q: What does the GAN discriminator converge to and what does the generator minimise?**
> `D*(x) = p_data/(p_data + p_g)`; plugging in gives `2·JS(p_data‖p_g) − log 4`, minimised when `p_g = p_data`.

**Q: Why is GAN training unstable?**
> It is a min-max game: simultaneous gradient steps follow a rotational vector field (they cycle or diverge, as on `xy`), JS gives vanishing gradients when supports are disjoint, and mode collapse is an equilibrium failure. Remedies: non-saturating loss, WGAN-GP / spectral norm, two-timescale updates, extragradient.

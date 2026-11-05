---
title: Integrals, areas and expectations
description: The integral as accumulated area, the fundamental theorem of calculus, key integrals (Gaussian), numerical integration, Monte Carlo, and integrals as expectations and normalising constants in ML.
minutes: 14
objectives:
  - Connect integrals, antiderivatives and areas via the fundamental theorem
  - Evaluate integrals numerically with the trapezoid rule and Monte Carlo
  - Recognise expectations, marginals and normalisers as integrals
---

## Explain it like I'm 10

You are filling a bath. The tap's speed changes over time. How much water is in the bath after 10 minutes? Chop the
10 minutes into tiny slices, multiply "speed during that slice" by "slice length", and add all the slices up. That adding-up
of tiny pieces is an **integral**: the area under the speed curve.

The surprise (the **fundamental theorem of calculus**) is that integrals and derivatives undo each other: the speed is
the derivative of the amount of water, and the amount is the integral of the speed.

Tiny example: water flows at 2 litres per minute for 3 minutes. Area of a 2-by-3 rectangle: 6 litres.

In AI, probabilities of a range of values are areas under a curve, and an "average over all possibilities" is an integral.

## Formal statements

* Riemann integral: `∫_a^b f(x) dx = lim Σ f(x_i) Δx`.
* **Fundamental theorem**: if `F' = f`, then `∫_a^b f = F(b) − F(a)`; and `d/dx ∫_a^x f(t)dt = f(x)`.
* Rules: `∫ x^n dx = x^(n+1)/(n+1)` (`n ≠ −1`), `∫ 1/x dx = ln|x|`, `∫ e^x dx = e^x`; substitution and integration by parts `∫u dv = uv − ∫v du`.
* **Gaussian integral**: `∫_{−∞}^{∞} e^{−x²/2} dx = √(2π)`, which is why the normal density has `1/√(2πσ²)` in front.
* For a density `p`: `P(a ≤ X ≤ b) = ∫_a^b p(x)dx`, `∫ p = 1`, and `E[g(X)] = ∫ g(x)p(x)dx`.
* **Monte Carlo**: `E[g(X)] ≈ (1/N) Σ g(x_i)` with `x_i ~ p`; error `∝ 1/√N`, independent of dimension.
* Trapezoid rule error `O(h²)`; Simpson `O(h⁴)`; grid methods need `N^d` points in `d` dimensions (curse of dimensionality).

## Worked example by hand

`∫_0^2 x² dx = [x³/3]_0^2 = 8/3 ≈ 2.6667`. For `X ~ Uniform(0, 2)` (density `1/2`), `E[X²] = (1/2)(8/3) = 4/3`.

```python run
import numpy as np
x = np.linspace(0, 2, 1001)
fx, h = x ** 2, x[1] - x[0]
print("trapezoid:", round(float(h * (fx.sum() - (fx[0] + fx[-1]) / 2)), 6), " exact:", round(8 / 3, 6))
rng = np.random.default_rng(0)
u = rng.uniform(0, 2, size=100_000)
print("Monte Carlo E[X^2]:", round(float((u ** 2).mean()), 3), " exact:", round(4 / 3, 3))
g = np.linspace(-10, 10, 20001)
print("Gaussian integral:", round(float(np.sum(np.exp(-g ** 2 / 2)) * (g[1] - g[0])), 6), " sqrt(2 pi):", round(float(np.sqrt(2 * np.pi)), 6))
# Monte Carlo error shrinks like 1/sqrt(N)
for N in [100, 10_000, 1_000_000]:
    est = rng.normal(size=N) ** 2            # E[Z^2] = 1
    print(f"N={N:>9}: estimate {est.mean():.4f}, std error {est.std() / np.sqrt(N):.4f}")
```

## Where it is used in ML/AI

* Normalising constants: Bayesian evidence `p(x) = ∫ p(x|θ)p(θ)dθ` is usually intractable, motivating MCMC and variational inference (modules 08 and 12).
* Expected loss (risk) `E[ℓ]` is an integral approximated by the training average.
* Diffusion models and score-based models are trained with Monte Carlo estimates over noise levels.
* Policy gradients estimate `∇ E_{τ~π}[R]` by sampling trajectories (module 13).

## Exercise: area by trapezoid and Monte Carlo

Estimate `∫_0^1 4/(1+x²) dx` (which equals π) with the trapezoid rule on 101 points (write it yourself: `h·(sum − (first+last)/2)`) and print it to 6 decimals.

```python exercise id=pi
import numpy as np
x = np.linspace(0, 1, 101)
f = 4 / (1 + x ** 2)
# TODO
print(0)
```

```text expect id=pi
3.141576
```

```python solution id=pi
import numpy as np
x = np.linspace(0, 1, 101)
f = 4 / (1 + x ** 2)
h = x[1] - x[0]
print(f"{h * (f.sum() - (f[0] + f[-1]) / 2):.6f}")
```

`∫ 4/(1+x²) = 4 arctan x`, so the exact answer is `4·π/4 = π`; the trapezoid error is about `1.7e-5`.

## Interview check

**Q: State the fundamental theorem of calculus.**
> Differentiation and integration are inverse: `∫_a^b F'(x)dx = F(b) − F(a)`.

**Q: Why does Monte Carlo beat grids in high dimension?**
> Its error is `σ/√N` regardless of dimension, while grid quadrature needs exponentially many points in `d`.

**Q: Why is the evidence `p(x)` hard to compute in Bayesian models?**
> It integrates the likelihood times prior over all parameters, a high-dimensional integral with no closed form except for conjugate models.

**Q: What is an expectation as an integral?**
> `E[g(X)] = ∫ g(x) p(x) dx` for continuous `X` (a sum for discrete).

**Q: Where does `√(2π)` in the normal density come from?**
> From `∫ e^{−x²/2}dx = √(2π)` (square it and switch to polar coordinates); dividing by it makes the density integrate to 1.

---
title: RL maths - MDPs, Bellman equations and policy gradients
description: Markov decision processes, returns and discounting, value and Q functions, Bellman expectation and optimality equations, value iteration as a contraction, TD learning and Q-learning, the policy-gradient theorem with baselines and advantages, PPO's clipped objective and the KL-regularised RLHF optimum.
minutes: 20
objectives:
  - Write and solve Bellman equations for a small MDP
  - Derive the policy-gradient (REINFORCE) estimator and why baselines keep it unbiased
  - Explain PPO clipping and the closed-form optimum of KL-regularised reward maximisation
---

## Explain it like I'm 10

A puppy is learning tricks. It tries something, and sometimes gets a treat. Over time it learns which actions in which situations
lead to treats, including treats that come a bit later ("sit, then wait, then treat"). That is **reinforcement learning**.

* The situations are **states**, the choices **actions**, the treats **rewards**.
* A treat now is worth a bit more than the same treat later; **discounting** multiplies future treats by a number like 0.9 per step.
* The **value** of a state is "how many treats I expect from here on". The **Bellman equation** is a simple promise:
  the value here = the treat I get now + the (discounted) value of where I land next.
* **Policy gradient**: if a sequence of actions earned more treats than usual, make those actions a bit more likely next time;
  if it earned fewer, make them less likely.

## Formal statements

* **MDP** `(S, A, P, R, γ)`: transitions `P(s'|s,a)`, reward `R(s,a)`, discount `γ ∈ [0,1)`. Policy `π(a|s)`.
  Return `G_t = Σ_k γ^k r_{t+k}` (bounded by `R_max/(1−γ)`).
* `V^π(s) = E_π[G_t | s_t = s]`, `Q^π(s,a) = E_π[G_t | s_t = s, a_t = a]`, advantage `A = Q − V`.
* **Bellman expectation**: `V^π(s) = Σ_a π(a|s)[R(s,a) + γ Σ_{s'} P(s'|s,a) V^π(s')]`; in matrix form `V = R_π + γP_πV` ⇒ `V = (I − γP_π)⁻¹R_π`.
* **Bellman optimality**: `V*(s) = max_a [R(s,a) + γ Σ P(s'|s,a)V*(s')]`, `Q*(s,a) = R + γ E[max_{a'} Q*(s',a')]`.
* The Bellman operator is a **γ-contraction** in the max norm, so **value iteration** converges geometrically to the unique fixed point (Banach).
* **TD(0)**: `V(s) ← V(s) + α[r + γV(s') − V(s)]`. **Q-learning**: `Q(s,a) ← Q + α[r + γ max Q(s',·) − Q]` (off-policy). DQN adds a target network and replay.
* **Policy-gradient theorem**: `∇_θ J = E_π[Σ_t ∇_θ log π_θ(a_t|s_t) G_t]` (score-function trick, module 12). Subtracting a baseline `b(s)` keeps it unbiased since `E[∇ log π · b(s)] = b(s)∇Σ_a π = 0`, and reduces variance. Using the advantage `A(s,a)` gives actor-critic; GAE (generalised advantage estimation) uses `Σ_l (γλ)^l δ_{t+l}` with TD errors `δ_t = r_t + γV(s_{t+1}) − V(s_t)`: `λ = 0` is the low-variance, biased one-step TD advantage, `λ = 1` the unbiased, high-variance Monte Carlo return minus `V`.
* **PPO**: ratio `r_t = π_θ/π_old`, maximise `E[min(r_t A_t, clip(r_t, 1−ε, 1+ε) A_t)]`: a cheap trust region (TRPO uses `KL ≤ δ`).
* **KL-regularised objective** (RLHF): `max_π E_π[r] − β KL(π ‖ π_ref)` has optimum `π*(y|x) ∝ π_ref(y|x) exp(r(x,y)/β)`. DPO (Rafailov et al., 2023) takes logs and rearranges: `r(x,y) = β log(π*(y|x)/π_ref(y|x)) + β log Z(x)`. Substituting into the Bradley-Terry preference model `P(y_w ≻ y_l) = σ(r(x,y_w) − r(x,y_l))` cancels the intractable `Z(x)` and gives the loss `L_DPO = −E[log σ(β log(π_θ(y_w|x)/π_ref(y_w|x)) − β log(π_θ(y_l|x)/π_ref(y_l|x)))]` over (prompt, preferred, rejected) triples: no reward model and no sampling during training. GRPO uses group-normalised rewards as the advantage.

## Worked example by hand

Two states, one action each: from A you get reward 1 and move to B; from B you get reward 2 and move back to A; `γ = 0.9`: `V_A = 1 + 0.9V_B`, `V_B = 2 + 0.9V_A` ⇒ `V_A = 1 + 1.8 + 0.81V_A` ⇒ `V_A = 2.8/0.19 ≈ 14.7368`, `V_B = 2 + 0.9·14.7368 ≈ 15.2632`.

```python run
import numpy as np
P = np.array([[0.0, 1.0], [1.0, 0.0]]); R = np.array([1.0, 2.0]); g = 0.9
print("exact V:", np.round(np.linalg.solve(np.eye(2) - g * P, R), 4))
V = np.zeros(2)
for k in range(200):
    V_new = R + g * P @ V
    if k in (0, 1, 10, 50): print(f"iter {k}: {np.round(V_new, 4)}  error {np.abs(V_new - np.linalg.solve(np.eye(2) - g * P, R)).max():.4f}")
    V = V_new
# Q-learning on a 1-D corridor: states 0..4, reward 1 at state 4
rng = np.random.default_rng(0)
Q = np.zeros((5, 2))            # actions: 0 = left, 1 = right
for ep in range(300):
    s = 0
    while s != 4:
        a = rng.integers(2) if rng.random() < 0.2 else int(Q[s].argmax())
        s2 = max(0, s - 1) if a == 0 else s + 1
        r = 1.0 if s2 == 4 else 0.0
        Q[s, a] += 0.5 * (r + 0.9 * Q[s2].max() * (s2 != 4) - Q[s, a])
        s = s2
print("greedy policy (1=right):", Q[:4].argmax(1).tolist(), " Q(s, right):", np.round(Q[:4, 1], 3).tolist())
# REINFORCE on a 3-armed bandit with a softmax policy and a baseline
true_r = np.array([1.0, 2.0, 1.5]); theta = np.zeros(3); baseline = 0.0
for t in range(3000):
    p = np.exp(theta - theta.max()); p /= p.sum()
    a = rng.choice(3, p=p); r = true_r[a] + rng.normal()
    grad_logp = -p; grad_logp[a] += 1                # d/dtheta log softmax
    theta += 0.05 * (r - baseline) * grad_logp
    baseline += 0.01 * (r - baseline)
p = np.exp(theta - theta.max()); p /= p.sum()
print("learned policy:", np.round(p, 3).tolist())
# KL-regularised optimum: pi* proportional to pi_ref * exp(r / beta)
pi_ref, r = np.array([0.5, 0.3, 0.2]), np.array([0.0, 1.0, 2.0])
for beta in [10.0, 1.0, 0.1]:
    ps = pi_ref * np.exp(r / beta); ps /= ps.sum()
    print(f"beta={beta:>4}: pi* {np.round(ps, 3).tolist()}")
```

Large `β` keeps the reference policy; small `β` collapses onto the highest reward (reward hacking risk).

## Where it is used in ML/AI

* RLHF/RLAIF and reasoning-model training (PPO, GRPO, DPO) ([design scenarios](/learn/llm-internals/13-interview-prep/04-design-scenarios)).
* Game-playing agents (AlphaZero combines MCTS with value and policy networks), robotics, recommendation as sequential decisions.
* The baseline/advantage trick and importance ratios recur in off-policy evaluation.

## Exercise: one value-iteration step

Three states, two actions. `R[s, a]` and deterministic next states `nxt[s, a]` below, `γ = 0.5`, start from `V = [0, 0, 10]`. Print the new `V` after one Bellman optimality backup (as a list).

```python exercise id=vi
import numpy as np
R = np.array([[1.0, 0.0], [0.0, 2.0], [0.0, 0.0]])
nxt = np.array([[1, 2], [0, 2], [2, 2]])
V = np.array([0.0, 0.0, 10.0]); g = 0.5
# TODO: V_new[s] = max_a R[s,a] + g * V[nxt[s,a]]
print(0)
```

```text expect id=vi
[5.0, 7.0, 5.0]
```

```python solution id=vi
import numpy as np
R = np.array([[1.0, 0.0], [0.0, 2.0], [0.0, 0.0]])
nxt = np.array([[1, 2], [0, 2], [2, 2]])
V = np.array([0.0, 0.0, 10.0]); g = 0.5
print((R + g * V[nxt]).max(axis=1).tolist())
```

By hand: s0 `max(1 + 0, 0 + 5) = 5`; s1 `max(0 + 0, 2 + 5) = 7`; s2 `0 + 5 = 5`.

## Exercise: PPO clipped objective

For advantage `A = 2.0`, `ε = 0.2`, and ratios `[0.5, 1.0, 1.5]`, print the per-sample clipped objective `min(rA, clip(r, 1−ε, 1+ε)A)` as a list. Then repeat for `A = −2.0`.

```python exercise id=ppo
import numpy as np
r = np.array([0.5, 1.0, 1.5]); eps = 0.2
# TODO
print(0)
print(0)
```

```text expect id=ppo
[1.0, 2.0, 2.4]
[-1.6, -2.0, -3.0]
```

```python solution id=ppo
import numpy as np
r = np.array([0.5, 1.0, 1.5]); eps = 0.2
for A in [2.0, -2.0]:
    print(np.minimum(r * A, np.clip(r, 1 - eps, 1 + eps) * A).tolist())
```

For positive advantages, gains are capped at ratio 1.2; for negative ones the `min` keeps the more pessimistic (unclipped) term when the ratio rises.

## Interview check

**Q: Write the Bellman optimality equation for Q.**
> `Q*(s,a) = R(s,a) + γ Σ_{s'} P(s'|s,a) max_{a'} Q*(s',a')`.

**Q: Why does value iteration converge?**
> The Bellman optimality operator is a γ-contraction in the sup norm, so by Banach's fixed-point theorem iterates converge geometrically to the unique fixed point `V*`.

**Q: Derive the policy gradient.**
> `∇E_{τ~π}[R(τ)] = E[R(τ)∇ log p_θ(τ)]` and dynamics terms drop out of `∇ log p_θ(τ)`, leaving `Σ_t ∇ log π(a_t|s_t)`; causality lets you replace `R(τ)` by the reward-to-go `G_t`.

**Q: Why does a baseline not bias the policy gradient?**
> `E_a[∇ log π(a|s) b(s)] = b(s) ∇ Σ_a π(a|s) = b(s) ∇ 1 = 0`.

**Q: What is the optimal policy for KL-regularised reward maximisation?**
> `π*(y) ∝ π_ref(y) exp(r(y)/β)`; DPO inverts this to write the reward as `β log(π/π_ref)` plus a constant and fits it to preferences with a logistic (Bradley-Terry) loss.

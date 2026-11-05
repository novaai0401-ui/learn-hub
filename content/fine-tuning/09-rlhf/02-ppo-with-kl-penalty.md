---
title: PPO with a KL penalty
description: The RLHF objective, its closed-form optimum, PPO's clipped surrogate and advantage estimation, simulated on a policy over a handful of responses, including reward hacking when the KL penalty is too small.
minutes: 18
objectives:
  - Write the KL-regularised RLHF objective and its optimal policy
  - Implement policy-gradient updates with PPO clipping and a KL penalty
  - Show reward hacking and how beta controls it
---

## Explain it like I'm 10

Once you have a reward model, you can train the assistant to get high scores from it. PPO is a careful way to do that. But the reward model is only a guess at what people want, so we add a leash called a KL penalty that stops the assistant from drifting too far from how it used to talk.

Think of a dog learning tricks for treats. If the treat-giver has a quirk, like always giving a treat when the dog barks, a clever dog will just bark all day. The leash keeps the dog near its owner, so it learns real tricks instead of exploiting the quirk. PPO adds another rule: never change your habits too much in a single lesson.

Tiny example: the reward model loves a long, flattering answer. With a short leash, the assistant still mostly gives good answers. With a long leash, it starts flattering every time: the reward goes up while real quality goes down.

Words to know:
- **Policy**: the model being trained, seen as a rule for choosing answers.
- **Reference model**: the frozen starting model the policy is compared against.
- **KL divergence**: a measure of how different two probability distributions are.
- **Beta**: how strong the KL leash is; larger beta means stay closer.
- **PPO (proximal policy optimization)**: a reinforcement learning method with clipped, careful updates.
- **Advantage**: better or worse than expected.
- **Reward hacking**: getting a high score by exploiting the reward model's mistakes.

## The objective

```
max_π  E_{x, y∼π}[ r(x, y) ]  −  β · KL( π(·|x) ‖ π_ref(·|x) )
```

`π_ref` is the SFT model. The KL term keeps the policy close to fluent, sensible text and limits how far it can exploit
the reward model's mistakes. In practice the penalty is folded into the per-sample reward:
`r_total = r(x, y) − β · (log π(y|x) − log π_ref(y|x))`, and for LLMs it is applied per token.

This objective has a **closed-form optimum** (used to derive DPO in the next module):

```
π*(y|x) = π_ref(y|x) · exp(r(x, y) / β) / Z(x)
```

Small β: π* concentrates on the highest-reward response. Large β: π* stays near π_ref.

## PPO in one paragraph

PPO (Schulman et al., 2017) is a policy-gradient method. For each batch: sample responses from the current policy,
score them, compute **advantages** `A = r_total − baseline` (InstructGPT-style PPO uses a learned **value model** and
GAE; that is a second large network), then take several gradient steps on the **clipped surrogate**:

```
ratio = π_θ(y|x) / π_old(y|x)
L = −E[ min( ratio · A,  clip(ratio, 1 − ε, 1 + ε) · A ) ]          ε ≈ 0.2
```

Clipping stops any update from moving the probability of a sampled response by more than about ±ε relative to the
policy that generated it, which keeps training stable. RLHF with PPO needs **four** models in memory: policy, reference,
reward model and value model. That cost is a major reason DPO and GRPO became popular.

## Simulation: one prompt, five candidate responses

The "policy" is a softmax over 5 canned responses. The reward model (a proxy) loves response 4 (a long, flattering
answer); the **true** quality (what users want) does not. We run PPO-style updates with sampled responses for two values of β.

```python run
import numpy as np
responses = ["concise correct", "detailed correct", "polite vague", "wrong", "long flattering padding"]
proxy_r = np.array([1.0, 1.4, 0.6, -1.0, 2.0])      # the learned reward model's opinion
true_r  = np.array([1.0, 1.3, 0.2, -1.0, -0.5])     # what users actually value
ref_logits = np.log(np.array([0.35, 0.30, 0.20, 0.10, 0.05]))   # the SFT policy

def softmax(z):
    e = np.exp(z - z.max()); return e / e.sum()

def ppo(beta, iters=60, batch=64, epochs=4, lr=0.3, eps=0.2, seed=0):
    rng = np.random.default_rng(seed)
    logits = ref_logits.copy()
    pref = softmax(ref_logits)
    for _ in range(iters):
        pold = softmax(logits)
        ys = rng.choice(5, size=batch, p=pold)
        r = proxy_r[ys] - beta * (np.log(pold[ys]) - np.log(pref[ys]))   # KL folded into reward
        adv = r - r.mean()                                               # baseline: batch mean
        for _ in range(epochs):
            p = softmax(logits)
            ratio = p[ys] / pold[ys]
            # gradient of the clipped surrogate: zero where the clip is active and binding
            active = np.where(adv >= 0, ratio < 1 + eps, ratio > 1 - eps)
            g = np.zeros(5)
            for y, a, rt, act in zip(ys, adv, ratio, active):
                if act:
                    grad_logp = -p.copy(); grad_logp[y] += 1                 # d log p(y) / d logits
                    g += a * rt * grad_logp
            logits += lr * g / batch
    p = softmax(logits)
    kl = float(np.sum(p * np.log(p / pref)))
    return p, kl

for beta in [0.05, 1.0]:
    p, kl = ppo(beta)
    print(f"beta={beta}: policy {np.round(p, 2).tolist()}  proxy {p @ proxy_r:.2f}  TRUE {p @ true_r:.2f}  KL {kl:.2f}")
    opt = softmax(ref_logits + proxy_r / beta)
    print(f"          closed-form optimum {np.round(opt, 2).tolist()}")
print("reference: proxy", round(float(softmax(ref_logits) @ proxy_r), 2), " TRUE", round(float(softmax(ref_logits) @ true_r), 2))
```

With a small β the policy collapses onto the flattering answer: the proxy reward is maximal and the **true** quality
falls below the SFT model's. That is **reward hacking** (over-optimisation). With a larger β the policy stays closer to
the reference, gains less proxy reward and keeps more true quality. PPO approaches the closed-form optimum of the
KL-regularised objective, which is what the theory predicts.

Real-world reward hacks: excessive length, sycophancy (agreeing with the user), confident tone over correctness,
exploiting formatting the reward model likes, emoji or markdown spam.

## The real code

TRL keeps reward modelling, offline preference methods and GRPO/RLOO in its stable API. Its PPO implementation was
moved to `trl.experimental.ppo` in the 0.2x releases and then **removed entirely in TRL v1.13** (together with
`PPOConfig` and the value-head models); there is no PPO trainer in the current TRL 1.16. For PPO you either pin an
older TRL or use a dedicated RL stack. Large-scale RLHF stacks such as
OpenRLHF and verl run PPO/GRPO with vLLM generation and Ray. The shape of a PPO step in any of them:

```
for batch of prompts:
    responses = policy.generate(prompts)                       # rollout (vLLM for speed)
    r = reward_model(prompts, responses)                       # scalar per response
    kl = logp_policy(responses) - logp_ref(responses)          # per token
    rewards = r_at_last_token - beta * kl                       # per-token rewards
    advantages, returns = gae(rewards, value_model(...))       # value model as baseline
    for ppo_epoch in range(k):                                 # several minibatch passes
        loss = clipped_surrogate(advantages) + c_v * value_loss
        loss.backward(); optimizer.step()
```

## Exercise: the optimal KL-regularised policy

Compute `π* ∝ π_ref · exp(r / β)` for `π_ref = [0.5, 0.3, 0.2]`, `r = [0.0, 1.0, 2.0]` and β in `[0.5, 2.0, 10.0]`, and print
each as a list rounded to 3 decimals.

```python exercise id=optimal
import numpy as np
pref = np.array([0.5, 0.3, 0.2]); r = np.array([0.0, 1.0, 2.0])
for beta in [0.5, 2.0, 10.0]:
    pstar = pref   # TODO
    print(np.round(pstar, 3).tolist())
```

```text expect id=optimal
[0.037, 0.163, 0.801]
[0.325, 0.322, 0.353]
[0.465, 0.308, 0.227]
```

```python solution id=optimal
import numpy as np
pref = np.array([0.5, 0.3, 0.2]); r = np.array([0.0, 1.0, 2.0])
for beta in [0.5, 2.0, 10.0]:
    u = pref * np.exp(r / beta)
    pstar = u / u.sum()
    print(np.round(pstar, 3).tolist())
```

## Interview check

**Q: Why is there a KL penalty in RLHF?**
> To keep the policy near the SFT reference: it preserves fluency and general capability, prevents mode collapse, and limits exploitation of reward-model errors (reward hacking). β trades reward gained against divergence.

**Q: What is the closed-form optimum of the KL-regularised objective?**
> π*(y|x) = π_ref(y|x)·exp(r(x,y)/β)/Z(x). It reweights the reference by exponentiated reward. DPO is derived by inverting this to express r in terms of π* and π_ref.

**Q: What does PPO's clipping do?**
> It caps the probability ratio between the new and the sampling policy at 1 ± ε inside the objective, so a single batch cannot push the policy far. That makes multiple gradient epochs on the same rollouts safe and training stable.

**Q: Which models are in memory during PPO RLHF and why is it expensive?**
> The policy (trained), a frozen reference (for KL), a reward model and a value model (trained, as the advantage baseline), plus generation at every step. Four large models and slow autoregressive sampling make it the most expensive alignment stage.

**Q: Give examples of reward hacking and mitigations.**
> Verbosity, sycophancy, hedging, formatting tricks, or exploiting a code reward by deleting failing tests. Mitigations: larger β or early stopping on a gold eval, reward-model ensembles, length penalties or length-controlled metrics, refreshing the reward model on policy samples, and verifiable rewards where possible.

---
title: DPO, derived and implemented
description: Derive the Direct Preference Optimization loss from the KL-regularised RLHF optimum, implement it on sequence log-probabilities, train a policy with it, and read its implicit rewards and failure modes.
minutes: 18
objectives:
  - Derive the DPO loss step by step
  - Implement the DPO loss and gradient and train a policy on preference pairs
  - Interpret beta, implicit rewards and the "chosen likelihood goes down" phenomenon
---

## Explain it like I'm 10

DPO is a shortcut for preference training. Instead of first building a separate reward model and then running a complicated RL loop, DPO trains the assistant directly on pairs of better and worse answers. It nudges the better answer to become more likely, and the worse one less likely, compared with the starting model.

Think of learning to cook from tasting notes. The long way: hire a food critic, then cook endlessly and get scored. The DPO way: take a stack of cards saying "dish A was preferred to dish B" and adjust your recipes directly, always compared with your original recipes.

Tiny example: compared with the starting model, the better answer became more likely and the worse answer a lot less likely. The gap between those two changes is the margin, and DPO's loss shrinks as the margin grows.

Where the picture stops working: DPO only learns about answers that appear in its card stack; it cannot discover new better answers.

Words to know:
- **DPO (direct preference optimization)**: training directly on preference pairs without a separate reward model.
- **Log-probability**: the log of how likely the model finds an answer; easier to add up than raw probabilities.
- **Reference model**: the frozen starting copy used for comparison.
- **Implicit reward**: beta times how much more likely the model now finds an answer than the reference does.
- **Margin**: chosen implicit reward minus rejected implicit reward.
- **Beta**: how strongly the model is kept close to the reference.

## Derivation

Start from the optimum of the KL-regularised objective (previous module):

```
π*(y|x) = π_ref(y|x) · exp(r(x,y)/β) / Z(x)
```

1. Take logs and solve for the reward:  `r(x,y) = β log [π*(y|x) / π_ref(y|x)] + β log Z(x)`.
2. Plug into Bradley–Terry, `P(y_w ≻ y_l) = σ(r(x,y_w) − r(x,y_l))`. The intractable `β log Z(x)` is the same for both
   responses and **cancels**.
3. Replace π* with the trainable policy π_θ and maximise the likelihood of the data:

```
L_DPO(θ) = −E[ log σ( β [ log π_θ(y_w|x)/π_ref(y_w|x)  −  log π_θ(y_l|x)/π_ref(y_l|x) ] ) ]
```

So DPO is the reward-model loss where the reward model is **the policy itself**: the implicit reward is
`r̂(x,y) = β log π_θ(y|x)/π_ref(y|x)`. No separate reward model, no sampling during training, no value model; just two
forward passes (policy and frozen reference) on chosen and rejected sequences. `log π(y|x)` is the **sum** of token
log-probabilities of the response (prompt tokens masked, as in SFT).

Gradient (useful in interviews):

```
∇L = −β · σ(r̂_l − r̂_w) · [ ∇log π_θ(y_w|x) − ∇log π_θ(y_l|x) ]
```

The weight `σ(r̂_l − r̂_w)` is large when the implicit reward ranks the pair **wrongly**, so DPO focuses on mistakes.

## Implementation

```python run
import numpy as np

def log_sigmoid(z):
    return -np.logaddexp(0, -z)

def dpo_loss(pi_w, pi_l, ref_w, ref_l, beta=0.1):
    """Inputs: summed log-probs of chosen (w) and rejected (l) responses under policy and reference."""
    rw = beta * (pi_w - ref_w)          # implicit rewards
    rl = beta * (pi_l - ref_l)
    loss = -log_sigmoid(rw - rl)
    return loss.mean(), rw, rl

# At initialisation the policy equals the reference, so every implicit reward is 0 and the loss is log 2.
lp = np.array([-12.3, -40.1]); lq = np.array([-15.0, -38.2])
loss, rw, rl = dpo_loss(lp, lq, lp, lq)
print("at init:", round(float(loss), 4), "= log 2 =", round(float(np.log(2)), 4))

# After some training: chosen up a little, rejected down a lot
loss, rw, rl = dpo_loss(lp + np.array([0.5, 0.2]), lq - np.array([3.0, 2.0]), lp, lq)
print("trained: loss", round(float(loss), 4), " rewards/chosen", np.round(rw, 3).tolist(),
      " rewards/rejected", np.round(rl, 3).tolist(), " accuracy", float(np.mean(rw > rl)))
```

These are exactly the `rewards/chosen`, `rewards/rejected`, `rewards/margins` and `rewards/accuracies` metrics TRL logs.

## Training a policy with DPO

The bandit from the PPO lesson: a policy over 5 responses, preferences labelled by the proxy reward model with
Bradley–Terry noise. DPO trains the policy directly on the pairs.

```python run
import numpy as np
responses = ["concise correct", "detailed correct", "polite vague", "wrong", "long flattering padding"]
proxy_r = np.array([1.0, 1.4, 0.6, -1.0, 2.0])
ref_logits = np.log(np.array([0.35, 0.30, 0.20, 0.10, 0.05]))
logsm = lambda z: z - np.log(np.exp(z - z.max()).sum()) - z.max()

rng = np.random.default_rng(0)
pairs = []
for _ in range(500):                          # offline preference dataset sampled from the reference policy
    a, b = rng.choice(5, size=2, replace=False, p=np.exp(logsm(ref_logits)))
    a_wins = rng.random() < 1 / (1 + np.exp(-(proxy_r[a] - proxy_r[b])))
    pairs.append((a, b) if a_wins else (b, a))
W = np.array([p[0] for p in pairs]); L = np.array([p[1] for p in pairs])

def train_dpo(beta, steps=300, lr=1.0):
    logits = ref_logits.copy(); ref = logsm(ref_logits)
    for _ in range(steps):
        lp = logsm(logits)
        margin = beta * ((lp[W] - ref[W]) - (lp[L] - ref[L]))
        weight = 1 / (1 + np.exp(margin))       # sigma(-margin)
        # d log p(y)/d logits = onehot(y) - p; the "- p" parts of chosen and rejected cancel
        g = beta * (np.bincount(W, weights=weight, minlength=5) - np.bincount(L, weights=weight, minlength=5))
        logits += lr * g / len(W)
    return np.exp(logsm(logits))

for beta in [0.1, 1.0]:
    p = train_dpo(beta)
    print(f"beta={beta}: {np.round(p, 2).tolist()}")
print("reference:", np.round(np.exp(logsm(ref_logits)), 2).tolist())
```

Two things to notice. With β = 1 the result is almost exactly the closed-form optimum PPO found in the previous lesson
(`[0.32, 0.41, 0.12, 0.01, 0.13]`): same objective, no sampling, no reward model. With β = 0.1 the policy moves much
further from the reference, but it piles onto "detailed correct", not onto the flattering answer the proxy rates
highest. Why? The dataset was sampled from the reference policy, where "long flattering padding" has 5 % probability,
so it appears in few pairs and DPO has little evidence about it. **Offline DPO can only learn about responses that
appear in its data**: PPO, sampling online, found and exploited the hack; DPO did not, here by luck of coverage. On real
data this cuts both ways: less reward hacking of unseen behaviour, but also no discovery of better responses than those
in the pairs, and unpredictable behaviour on responses far from the data.

## Known behaviours and failure modes

* **Chosen likelihood often decreases.** The loss only needs the *margin* to grow; it is usually easier to push the
  rejected log-prob down than the chosen one up, and both can fall (TRL's docs note this). If chosen log-probs collapse,
  add an SFT term on chosen (`loss_type=["sigmoid", "sft"]`), use RPO-style weighting, or lower the learning rate.
* **Off-policy data**: DPO trains on fixed pairs, often generated by other models. Pairs sampled from your own SFT model
  ("on-policy" data) usually work better; iterative/online DPO regenerates pairs between rounds.
* **Over-fitting to deterministic preferences**: when a pair's preference is near-certain, the optimum pushes the margin
  to infinity; IPO (next lesson) regularises this.
* **Length exploitation**: summed log-probs favour certain lengths; SimPO and LD-DPO normalise for length.
* **Sensitivity to the SFT starting point**: DPO usually starts from a good SFT model, and `π_ref` is that model.

## The real code

```python
from datasets import load_dataset
from peft import LoraConfig
from trl import DPOConfig, DPOTrainer

trainer = DPOTrainer(
    model="Qwen/Qwen3-0.6B",                 # ideally your SFT checkpoint; ref model defaults to its initial copy
    args=DPOConfig(output_dir="qwen3-dpo", beta=0.1, learning_rate=5e-7, num_train_epochs=1,
                   loss_type=["sigmoid"], max_length=1024),
    train_dataset=load_dataset("trl-lib/ultrafeedback_binarized", split="train"),   # prompt / chosen / rejected
    # peft_config=LoraConfig(r=16, lora_alpha=32, target_modules="all-linear"),     # with PEFT, the reference is
)                                                                                   # the base with the adapter disabled
trainer.train()
```

`precompute_ref_log_probs=True` computes reference log-probs once up front so the reference model need not stay in
memory.

## Exercise: DPO loss by hand

For one pair with policy log-probs `(chosen, rejected) = (-10.0, -14.0)`, reference `(-11.0, -12.0)` and β = 0.5, print
the chosen and rejected implicit rewards, the margin and the loss, each rounded to 4 decimals.

```python exercise id=dpo-hand
import math
beta = 0.5
pi_w, pi_l, ref_w, ref_l = -10.0, -14.0, -11.0, -12.0
# TODO
print(0.0, 0.0, 0.0, 0.0)
```

```text expect id=dpo-hand
0.5 -1.0 1.5 0.2014
```

```python solution id=dpo-hand
import math
beta = 0.5
pi_w, pi_l, ref_w, ref_l = -10.0, -14.0, -11.0, -12.0
rw = beta * (pi_w - ref_w)
rl = beta * (pi_l - ref_l)
margin = rw - rl
loss = math.log(1 + math.exp(-margin))
print(round(rw, 4), round(rl, 4), round(margin, 4), round(loss, 4))
```

By hand: `r_w = 0.5 · 1 = 0.5`, `r_l = 0.5 · (−2) = −1`, margin `1.5`, loss `log(1 + e^{−1.5}) ≈ 0.2014`.

## Interview check

**Q: Derive DPO in five lines.**
> RLHF objective max E[r] − β KL(π‖π_ref) has optimum π* = π_ref·exp(r/β)/Z. Invert: r = β log(π*/π_ref) + β log Z. Substitute into Bradley–Terry; β log Z cancels in the difference. Replace π* by π_θ and minimise −log σ(β[log π_θ(y_w)/π_ref(y_w) − log π_θ(y_l)/π_ref(y_l)]).

**Q: What does β control in DPO?**
> The strength of the implicit KL constraint. Small β lets the policy move far from the reference to satisfy preferences (more risk of over-optimisation and degeneration); large β keeps it close. 0.1 is a common default (TRL's default).

**Q: DPO versus PPO-based RLHF?**
> DPO: offline, a simple classification-style loss, two models (policy and frozen reference), stable and cheap. PPO: online sampling, a reward model and a value model, more compute and tuning, but it can keep improving on fresh on-policy samples and use any reward signal. Many strong models use DPO-family losses for preferences and PPO/GRPO for verifiable-reward RL.

**Q: During DPO training both chosen and rejected log-probs drop. Problem?**
> Common and not always harmful, because only the margin is optimised. If chosen log-probs fall a lot, quality can degrade (the model drifts toward outputs neither chosen nor rejected). Mitigate with an added SFT/NLL term on chosen responses, lower learning rate, higher β, or on-policy pairs.

**Q: What is the "implicit reward" in DPO?**
> β·log(π_θ(y|x)/π_ref(y|x)). DPO's policy defines a reward model up to a prompt-dependent constant, which you can use to rank responses; TRL logs its mean on chosen and rejected and the accuracy of their ordering.

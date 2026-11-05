---
title: IPO, ORPO, KTO and SimPO
description: The main DPO variants, what problem each fixes, their losses implemented side by side in numpy, and how to choose among them.
minutes: 16
objectives:
  - Implement the IPO, ORPO, KTO and SimPO losses
  - Explain the motivation of each (overfitting, no reference, unpaired data, length bias)
  - Choose a preference method for a given data situation
---

## Explain it like I'm 10

DPO has cousins, each fixing one weakness. IPO stops DPO from pushing the gap between answers forever. ORPO does instruction training and preference training in one go without a reference copy. KTO works with simple thumbs up or thumbs down on single answers. SimPO judges answers by their average word quality, so length matters less.

Think of four referees for the same game, each with a different rule book. One stops the score running up endlessly (IPO). One coaches and referees at the same time (ORPO). One only needs a thumbs up or down per play, not a comparison (KTO). One scores per minute played rather than total points, so a long match does not automatically win (SimPO).

Tiny example: a 6-word answer has total log-probability -12 (average -2 per word). A 12-word answer has total -18 (average -1.5 per word). By total, the short one looks better; by average, the long one does.

Words to know:
- **IPO**: a DPO variant with a squared loss so the target gap stays finite.
- **ORPO**: combines SFT and preference learning using an odds ratio, with no reference model.
- **Odds ratio**: compares how likely something is against how unlikely it is.
- **KTO**: learns from unpaired good or bad labels, inspired by prospect theory.
- **Prospect theory**: the idea that losses feel bigger than equal-sized gains.
- **SimPO**: uses average log-probability with a target margin and no reference.
- **Length bias**: a method unfairly favouring longer or shorter answers.

## The family

All of these start from pairs (or, for KTO, single labelled responses) and avoid an explicit reward model.

| Method | Key idea | Needs reference model? | Data |
|---|---|---|---|
| **DPO** (2023) | Bradley–Terry on implicit rewards β·log π/π_ref | yes | pairs |
| **IPO** (Azar et al., 2023) | squared loss pulling the log-ratio margin to a finite target 1/(2τ): no infinite margins on deterministic preferences | yes | pairs |
| **ORPO** (Hong et al., 2024) | one stage: SFT loss on chosen + λ · odds-ratio penalty; no SFT stage, no reference | **no** | pairs |
| **KTO** (Ethayarajh et al., 2024) | prospect-theory value of each response vs a reference point; works with thumbs-up/down | yes | **unpaired** binary labels |
| **SimPO** (Meng et al., 2024) | reward = **length-normalised** log-prob β·(1/|y|)·log π(y), plus a target margin γ | **no** | pairs |

## The losses

Inputs are per-sequence log-probabilities (sums over response tokens), lengths, and for some methods reference log-probs.

```python run
import numpy as np
logsig = lambda z: -np.logaddexp(0, -z)
sig = lambda z: 1 / (1 + np.exp(-z))

def dpo(pw, pl, rw, rl, beta=0.1):
    return -logsig(beta * ((pw - rw) - (pl - rl)))

def ipo(pw, pl, rw, rl, tau=0.1):
    h = (pw - rw) - (pl - rl)                      # log-ratio margin (no beta inside)
    return (h - 1 / (2 * tau)) ** 2               # pull the margin to 1/(2 tau), not to infinity

def orpo(pw, pl, len_w, len_l, lam=0.1):
    # average per-token log-probs; odds(y) = p / (1 - p)
    aw, al = pw / len_w, pl / len_l
    log_odds = lambda a: a - np.log1p(-np.exp(a))
    nll = -aw                                      # SFT term on the chosen response
    return nll - lam * logsig(log_odds(aw) - log_odds(al))

def simpo(pw, pl, len_w, len_l, beta=2.0, gamma=0.5):
    return -logsig(beta * pw / len_w - beta * pl / len_l - gamma)

def kto(p, r, desirable, z_ref, beta=0.1, lam_d=1.0, lam_u=1.0):
    # z_ref: reference point, an estimate of KL(pi || pi_ref) over the batch (detached), clipped at 0
    logratio = p - r
    v = np.where(desirable, lam_d * sig(beta * (logratio - z_ref)), lam_u * sig(beta * (z_ref - logratio)))
    lam = np.where(desirable, lam_d, lam_u)
    return lam - v

pw, pl = np.array([-20.0]), np.array([-30.0])          # policy: chosen more likely than rejected
rw, rl = np.array([-22.0]), np.array([-27.0])          # reference
len_w, len_l = np.array([10]), np.array([25])
print("DPO  ", np.round(dpo(pw, pl, rw, rl), 4).tolist())
print("IPO  ", np.round(ipo(pw, pl, rw, rl), 4).tolist(), "(margin", float(((pw - rw) - (pl - rl))[0]), "target", 1 / (2 * 0.1), ")")
print("ORPO ", np.round(orpo(pw, pl, len_w, len_l), 4).tolist())
print("SimPO", np.round(simpo(pw, pl, len_w, len_l), 4).tolist())
print("KTO  ", np.round(kto(np.array([-20.0, -30.0]), np.array([-22.0, -27.0]), np.array([True, False]), z_ref=0.0), 4).tolist())
```

## What each fixes

* **IPO**: with deterministic preferences, DPO's optimum drives the margin to infinity (the sigmoid never saturates
  to exactly 1), which over-fits and ignores β. IPO's squared loss has a finite optimum margin `1/(2τ)`.
* **ORPO**: merges SFT and preference tuning into one stage without a reference model (less memory, one run). The odds
  ratio penalises the rejected response relative to the chosen one while the NLL term keeps raising the chosen one.
* **KTO**: real feedback is usually **unpaired** (thumbs up/down on individual answers). KTO's loss is asymmetric
  (losses weigh more than gains when λ_U > λ_D, as in prospect theory) and is measured relative to a reference point
  `z_ref` estimated from the batch's KL. It also tolerates imbalanced desirable/undesirable counts.
* **SimPO**: DPO's summed log-prob reward favours certain lengths and its reference model costs memory. SimPO uses the
  **average** log-prob (the same quantity used at generation) as the reward, with a target margin γ, and no reference.

In TRL: `DPOConfig(loss_type="ipo")` (and `"sigmoid_norm"` for SimPO-style length normalisation, plus many others),
`KTOTrainer` / `KTOConfig` (stable), and the ORPO and CPO trainers, which in TRL 1.x live under `trl.experimental`
(`from trl.experimental.orpo import ORPOConfig, ORPOTrainer`): experimental APIs can change between minor releases.

## Choosing

| Situation | Choice |
|---|---|
| Good SFT model, clean pairs, default | DPO (β 0.1) |
| Very confident / near-deterministic labels, over-fitting | IPO or DPO with label smoothing (robust DPO) |
| Only thumbs up / down logs | KTO |
| Tight memory, want one stage from base | ORPO |
| Length bias, no reference model | SimPO |
| Verifiable task (maths, code, tool use) | RL with verifiable rewards, GRPO (next lesson) |

## Exercise: SimPO by hand

For chosen log-prob `-12.0` over 6 tokens and rejected `-18.0` over 12 tokens, with β = 2 and γ = 0.5, print the length-
normalised rewards (β·logp/len) for chosen and rejected and the SimPO loss, rounded to 4 decimals. Then print the DPO-style
summed-log-prob preference (`"chosen"` if chosen's summed log-prob is higher, else `"rejected"`).

```python exercise id=simpo
import math
pw, lw, pl, ll, beta, gamma = -12.0, 6, -18.0, 12, 2.0, 0.5
# TODO
print(0.0, 0.0, 0.0)
print("?")
```

```text expect id=simpo
-4.0 -3.0 1.7014
chosen
```

```python solution id=simpo
import math
pw, lw, pl, ll, beta, gamma = -12.0, 6, -18.0, 12, 2.0, 0.5
rw, rl = beta * pw / lw, beta * pl / ll
z = rw - rl - gamma
loss = math.log(1 + math.exp(-z))
print(round(rw, 4), round(rl, 4), round(loss, 4))
print("chosen" if pw > pl else "rejected")
```

The longer rejected response has a lower summed log-prob (−18 < −12), but a **higher** average log-prob (−1.5 vs −2.0),
so SimPO's length-normalised reward prefers it: a reminder that length normalisation changes which response "looks
better" to the loss.

## Interview check

**Q: Why does IPO exist?**
> DPO can over-fit when preferences are (near) deterministic: the loss keeps rewarding larger margins without bound, so the KL regularisation through β becomes ineffective. IPO replaces log-sigmoid with a squared loss toward a finite margin 1/(2τ).

**Q: What is special about ORPO?**
> It needs no reference model and no separate SFT stage: the loss is NLL on the chosen response plus λ times a log-sigmoid of the log odds-ratio between chosen and rejected. One training run from a base model, less memory.

**Q: When would you use KTO?**
> When feedback is unpaired binary signals (thumbs up/down, accepted/rejected suggestions), possibly imbalanced. KTO scores each response relative to a reference point, with separate weights for desirable and undesirable examples.

**Q: How does SimPO handle length bias?**
> It uses the average per-token log-probability as the implicit reward (no reference model) and requires the chosen to beat the rejected by a margin γ. Summed log-probs systematically favour shorter or longer answers depending on the data; averages remove that dependence.

**Q: Your DPO model became much more verbose. What would you try?**
> Check the preference data for length bias (chosen longer on average), balance or filter it, use length-normalised losses (SimPO, LD-DPO via `ld_alpha`), add a length penalty or length-controlled evaluation (AlpacaEval LC), and compare against an SFT-only baseline on a length-controlled metric.

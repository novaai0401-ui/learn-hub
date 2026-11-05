---
title: Knowledge distillation
description: Soft targets with temperature, the T-squared factor, logit versus sequence-level versus on-policy distillation for LLMs, with a numpy experiment where a student learns more from a teacher's soft labels than from hard labels.
minutes: 16
objectives:
  - Implement temperature softmax and the distillation loss
  - Show that soft targets transfer more information than hard labels
  - Distinguish logit, sequence-level and on-policy distillation of LLMs
---

## Explain it like I'm 10

Distillation is a big, clever model teaching a small model. Instead of only telling the small model the right answer, the big one shares how confident it is about every option. Those soft hints carry extra information, so the small model learns more from each example.

Think of a teacher marking a guess about an animal photo. A plain answer key says "dog, full stop". A good teacher says "it is a dog, it looks a bit like a wolf, and nothing like a fish". That extra hint teaches you which animals are similar, even from very few photos.

Tiny example: the teacher says dog 70%, wolf 25%, fish 5%. The student learns to copy all three numbers, not just "dog". A temperature setting softens them further, so the small 5% becomes easier to notice.

Words to know:
- **Teacher**: the large model whose outputs are copied.
- **Student**: the smaller model being trained to imitate the teacher.
- **Soft targets**: the teacher's full set of probabilities, not just the top answer.
- **Hard labels**: only the single correct answer.
- **Temperature**: a setting that flattens probabilities so small ones show more.
- **Logits**: the raw scores before they are turned into probabilities.
- **Sequence-level distillation**: training the student on the teacher's written answers.
- **On-policy distillation**: the teacher corrects answers the student itself wrote.

## Soft targets

Hinton et al. (2015): a trained **teacher**'s full output distribution carries "dark knowledge": that a picture of a 2
looks a bit like a 3 and not at all like a 7. A **student** trained to match those probabilities learns more per example
than from one-hot labels. Softening with a **temperature** T exposes the small probabilities:

```
p_i(T) = exp(z_i / T) / Σ_j exp(z_j / T)

L = α · T² · KL( p_teacher(T) ‖ p_student(T) )  +  (1 − α) · CE( y_true, p_student(1) )
```

The `T²` factor keeps the soft-target gradient on the same scale as the hard-label gradient (the gradient of the soft
term scales like 1/T²).

```python run
import numpy as np
def softmax_t(z, T):
    e = np.exp((z - z.max()) / T); return e / e.sum()

teacher_logits = np.array([6.0, 3.5, 1.0, -2.0])
for T in [1, 2, 4, 10]:
    print(f"T={T:<3} {np.round(softmax_t(teacher_logits, T), 3).tolist()}")
```

## Experiment: hard labels vs soft targets

A 3-class problem in 2D. The teacher is a logistic-regression model trained on plenty of data. The student sees only
**20 labelled points**; in the soft-target version it is trained on the teacher's temperature-softened probabilities on
the same 20 points (no extra data).

```python run
import numpy as np
rng = np.random.default_rng(0)
centers = np.array([[0, 0], [2.2, 0.4], [1.0, 2.0]])

def sample(n):
    y = rng.integers(0, 3, n)
    return centers[y] + rng.normal(0, 0.9, (n, 2)), y

def feats(X):
    return np.hstack([X, np.ones((len(X), 1))])

def softmax(Z, T=1.0):
    Z = Z / T; Z = Z - Z.max(1, keepdims=True); E = np.exp(Z); return E / E.sum(1, keepdims=True)

def fit(F, targets, T=1.0, steps=300, lr=1.0, l2=1e-3):
    W = np.zeros((F.shape[1], 3))
    for _ in range(steps):
        P = softmax(F @ W, T)
        W -= lr * (F.T @ (P - targets) / len(F) / T + l2 * W)
    return W

Xbig, ybig = sample(3000)
W_teacher = fit(feats(Xbig), np.eye(3)[ybig])
Xte, yte = sample(2000)
acc = lambda W: float(np.mean((feats(Xte) @ W).argmax(1) == yte))
print("teacher accuracy", round(acc(W_teacher), 3))

hard_runs, soft_runs = [], []
for trial in range(10):
    Xs, ys = sample(20)
    W_hard = fit(feats(Xs), np.eye(3)[ys])
    T = 3.0
    soft = softmax(feats(Xs) @ W_teacher, T)
    W_soft = fit(feats(Xs), soft, T=T)
    hard_runs.append(acc(W_hard)); soft_runs.append(acc(W_soft))
print("student from 20 hard labels   ", round(float(np.mean(hard_runs)), 3))
print("student from 20 soft targets  ", round(float(np.mean(soft_runs)), 3))
```

The soft targets tell the student where the decision boundaries are and how confident to be, information that 20 one-hot
labels cannot carry. (The student here has the same capacity as the teacher; with LLMs the student is much smaller.)

## Distilling LLMs

| Kind | What the student matches | Requirements | Examples |
|---|---|---|---|
| **Sequence-level** (SFT on teacher outputs) | the teacher's generated text | only API access to the teacher | Alpaca, most "distilled" small chat models, DeepSeek-R1-Distill (SFT on R1 reasoning traces) |
| **Logit / token-level** | the teacher's full next-token distribution at each position (forward KL) | same tokenizer/vocabulary, teacher weights or logits | DistilBERT, MiniLLM-style |
| **On-policy** (GKD) | teacher distribution on the **student's own** samples (often reverse KL or JSD) | teacher available during training | TRL `DistillationTrainer` (stable in TRL 1.x, generalized JSD with `beta`: 0 forward KL, 1 reverse KL) or the older `GKDTrainer` (now listed under TRL's experimental trainers); Gemma 2 small models used distillation |

On-policy distillation fixes **exposure bias**: in sequence-level distillation the student only sees teacher-written
prefixes, but at inference it conditions on its own (imperfect) prefixes. Reverse KL `KL(student ‖ teacher)` is
mode-seeking (the student concentrates on the teacher's main modes instead of spreading mass over everything).

Licence check before distilling: many model and API terms restrict using outputs to train competing models.

## Exercise: the distillation loss

For teacher logits `[2.0, 1.0, 0.1]`, student logits `[1.5, 1.2, 0.3]`, true label 0, T = 2 and α = 0.7, print the soft
KL term `T² · KL(p_t(T) ‖ p_s(T))`, the hard cross-entropy at T = 1, and the total loss, each rounded to 4 decimals.

```python exercise id=kd
import numpy as np
t = np.array([2.0, 1.0, 0.1]); s = np.array([1.5, 1.2, 0.3]); y, T, alpha = 0, 2.0, 0.7
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=kd
0.061 0.7139 0.2569
```

```python solution id=kd
import numpy as np
t = np.array([2.0, 1.0, 0.1]); s = np.array([1.5, 1.2, 0.3]); y, T, alpha = 0, 2.0, 0.7

def softmax_t(z, T):
    e = np.exp((z - z.max()) / T); return e / e.sum()

pt, ps = softmax_t(t, T), softmax_t(s, T)
soft = T ** 2 * np.sum(pt * np.log(pt / ps))
hard = -np.log(softmax_t(s, 1.0)[y])
total = alpha * soft + (1 - alpha) * hard
print(round(float(soft), 4), round(float(hard), 4), round(float(total), 4))
```

## Interview check

**Q: Why does a higher temperature help distillation?**
> It flattens the teacher's distribution so the relative probabilities of wrong classes (dark knowledge) become visible and carry gradient. At T = 1 a confident teacher is nearly one-hot and gives little more information than the label.

**Q: Why multiply the soft loss by T²?**
> The gradient of the softened cross-entropy/KL with respect to the logits scales as 1/T², so multiplying by T² keeps the soft and hard terms on comparable scales when T changes.

**Q: How would you distil a 70B model into an 8B model for a support task?**
> Collect real prompts, generate teacher answers (possibly best-of-n with a judge or verifier), filter and dedup, then SFT the 8B on them (sequence-level). If the tokenizers match and you have teacher logits, add token-level KL or on-policy GKD. Evaluate on the same task suite and check licence terms.

**Q: What is exposure bias and how does on-policy distillation fix it?**
> Trained only on teacher-written prefixes, the student never learns to recover from its own mistakes, which compound at inference. On-policy distillation samples from the student and has the teacher score or supply the distribution on those student prefixes.

**Q: Is DeepSeek-R1-Distill trained with RL?**
> No. The distilled Qwen and Llama models were trained with SFT on about 800k samples generated by R1; the paper found distillation from a strong reasoner beat running RL directly on the small models.

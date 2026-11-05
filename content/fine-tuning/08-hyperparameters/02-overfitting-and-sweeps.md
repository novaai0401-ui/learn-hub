---
title: Overfitting, early stopping and sweeps
description: Watch train and validation loss diverge on the lab model, implement early stopping with patience, and run a small learning-rate by rank sweep to pick a configuration on held-out data.
minutes: 15
objectives:
  - Detect overfitting from train and validation curves
  - Implement early stopping with patience and best-checkpoint restore
  - Run and read a hyperparameter sweep
---

## Explain it like I'm 10

Overfitting is when a model memorises its practice examples instead of learning the skill. It looks great on practice questions and worse on new ones. We spot it by keeping some unseen examples aside and watching the score on them. Early stopping saves the best moment, and a sweep tries several settings to find a good one.

Think of a student who memorises last year's test answers word for word. On last year's test, perfect. On this year's slightly different test, worse than a student who understood the topic. A good teacher checks with fresh questions every week and stops cramming when fresh scores start dropping.

Tiny example: training score goes 5, 3, 1, 0.5; fresh-question score goes 6, 4, 3.5, 4. It got worse at the last check, so we keep the third checkpoint. With "patience 3", we wait three checks without improvement before stopping.

Where the picture stops working: the setting that wins on fresh task questions can still damage old skills the most, so a sweep must also check a general test.

Words to know:
- **Overfitting**: fitting training examples so closely that new examples get worse.
- **Underfitting**: not learning enough; both scores stay bad.
- **Validation loss**: the loss on held-out examples used to pick checkpoints.
- **Early stopping**: halting training once validation stops improving.
- **Patience**: how many checks without improvement you allow before stopping.
- **Sweep**: training with several setting combinations and comparing results.

## The curves

Training loss always goes down. **Validation** loss (held-out examples of the same task) goes down, flattens, then
rises when the model starts memorising training specifics. Fine-tuning sets are small, so this happens within a few
epochs. Signals:

* train loss → near zero while val loss rises: memorisation; reduce epochs, learning rate or rank, add data.
* both high: under-fitting; raise learning rate, rank, epochs or check the data and template.
* val loss fine but task metric bad: the loss is not measuring what you need (module 12).

The lab uses a training set of three sentences and a validation set of two **different** sentences built from the
same words.

```python run
TRAIN = "a fox ran to a box. a hen ran to a pen. a hen ran to a fox. "
VAL = "a fox ran to a hen. a hen ran to a box. "
base = pretrained()
p = copy_model(base)
X, Y = make_xy(TRAIN)
opt = Adam(0.01)
for step in range(1, 301):
    loss, g = loss_grads(p, X, Y)
    opt.step(p, g, ("E", "W1", "b1", "W2", "b2"))
    if step in (10, 25, 50, 75, 100, 150, 200, 300):
        print(f"step {step:3d}  train {loss:.3f}  val {evaluate(p, VAL):.3f}")
```

## Early stopping

Evaluate every `k` steps, keep the best checkpoint by validation loss, stop after `patience` evaluations without
improvement. In Trainer: `eval_strategy="steps"`, `load_best_model_at_end=True`, `metric_for_best_model="eval_loss"`
and the `EarlyStoppingCallback(early_stopping_patience=3)`.

```python exercise id=early
TRAIN = "a fox ran to a box. a hen ran to a pen. a hen ran to a fox. "
VAL = "a fox ran to a hen. a hen ran to a box. "

def train_early_stop(base, lr=0.01, max_steps=300, every=10, patience=3):
    p = copy_model(base)
    X, Y = make_xy(TRAIN)
    opt = Adam(lr)
    best, best_step, best_p, bad = float("inf"), 0, None, 0
    for step in range(1, max_steps + 1):
        loss, g = loss_grads(p, X, Y)
        opt.step(p, g, ("E", "W1", "b1", "W2", "b2"))
        if step % every == 0:
            v = evaluate(p, VAL)
            pass  # TODO: update best/best_step/best_p (copy!) or count a bad eval; stop when bad reaches patience
    return best_step, round(best, 3), step

print(train_early_stop(pretrained()))
```

```text expect id=early
(70, 0.239, 100)
```

```python solution id=early
TRAIN = "a fox ran to a box. a hen ran to a pen. a hen ran to a fox. "
VAL = "a fox ran to a hen. a hen ran to a box. "

def train_early_stop(base, lr=0.01, max_steps=300, every=10, patience=3):
    p = copy_model(base)
    X, Y = make_xy(TRAIN)
    opt = Adam(lr)
    best, best_step, best_p, bad = float("inf"), 0, None, 0
    for step in range(1, max_steps + 1):
        loss, g = loss_grads(p, X, Y)
        opt.step(p, g, ("E", "W1", "b1", "W2", "b2"))
        if step % every == 0:
            v = evaluate(p, VAL)
            if v < best:
                best, best_step, best_p, bad = v, step, copy_model(p), 0
            else:
                bad += 1
                if bad >= patience:
                    break
    return best_step, round(best, 3), step

print(train_early_stop(pretrained()))
```

The tuple is `(best step, best val loss, step at which training stopped)`.

## A small sweep

```python run
TRAIN = "a fox ran to a box. a hen ran to a pen. a hen ran to a fox. "
VAL = "a fox ran to a hen. a hen ran to a box. "
base = pretrained()
results = []
for lr in [0.003, 0.01, 0.03]:
    for r in [2, 8]:
        rng = np.random.default_rng(1)
        lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, r)), "B": np.zeros((r, H)), "scale": 2.0}
        train(base, TRAIN, steps=100, lr=lr, lora=lora)
        results.append((round(evaluate(base, VAL, lora), 3), lr, r, round(evaluate(base, OLD, lora), 3)))
for v, lr, r, old in sorted(results):
    print(f"val {v:.3f}  lr={lr:<6} r={r}  (OLD {old:.3f})")
```

Notice the top configuration by validation loss is also the one that forgets `OLD` the most. A sweep that looks
only at the task metric will systematically pick the most destructive setting; rank candidates on the task metric
**subject to** a regression budget on the general suite.

Pick on **validation**, then confirm once on the test set. Sweep learning rate first (log scale), then rank and epochs.
For expensive models, run the sweep on a smaller sibling model or a data subset, and use the best two or three
configurations at full scale.

## Interview check

**Q: Train loss 0.05, validation loss rising since epoch 2. What do you do?**
> The model is memorising. Take the epoch-2 checkpoint (early stopping), and for the next run lower epochs or learning rate, reduce rank, add dropout or weight decay, deduplicate and add more diverse data.

**Q: How do you choose the number of epochs?**
> Do not choose it blindly: evaluate during training and pick the best checkpoint by the validation metric (and a general regression check). For SFT 1 to 3 epochs is typical; tiny datasets may need more, large ones often less than 1.

**Q: Why might validation loss improve while the task metric gets worse?**
> Loss measures token-level likelihood of reference answers; the metric may care about exact format, correctness of a final answer or a judge's preference. A model can get more confident on easy tokens while making more critical mistakes. Track both.

**Q: How would you run a hyperparameter search on a budget?**
> Fix most settings from known-good recipes, sweep learning rate on a log grid with a short run on a data subset, then rank/epochs for the top settings; use the same eval and seed; scale up only the winners. Bayesian search helps when each run is cheap enough to do dozens.

**Q: Is a lower validation loss always better for a chat model?**
> Not necessarily. Preference-tuned models can have higher likelihood loss on SFT references but be preferred by users. Validation loss is a guard rail for SFT, not the final judge.

```python setup
# --- LearnHub fine-tuning lab: a tiny character language model in numpy ---
# embeddings (V x D) -> concat of CTX chars -> tanh hidden layer W1 -> output W2 -> softmax
import numpy as np
OLD = "the cat sat on the mat. the dog sat on the log. the cat and the dog nap. "
NEW = "a fox ran to a box. a hen ran to a pen. a fox and a hen run. "
VOCAB = sorted(set(OLD + NEW))
stoi = {c: i for i, c in enumerate(VOCAB)}
V, CTX, D, H = len(VOCAB), 3, 8, 32

def make_xy(text):
    ids = [stoi[c] for c in text]
    X = np.array([ids[i:i + CTX] for i in range(len(ids) - CTX)])
    Y = np.array(ids[CTX:])
    return X, Y

def init_model(seed=0):
    r = np.random.default_rng(seed)
    return {"E": r.normal(0, 0.5, (V, D)), "W1": r.normal(0, 0.3, (CTX * D, H)),
            "b1": np.zeros(H), "W2": r.normal(0, 0.3, (H, V)), "b2": np.zeros(V)}

def copy_model(p):
    return {k: v.copy() for k, v in p.items()}

def eff_W1(p, lora=None):
    if lora is None:
        return p["W1"]
    return p["W1"] + lora["scale"] * (lora["A"] @ lora["B"])

def softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)

def forward(p, X, lora=None):
    x = p["E"][X].reshape(len(X), -1)
    h = np.tanh(x @ eff_W1(p, lora) + p["b1"])
    return x, h, h @ p["W2"] + p["b2"]

def loss_grads(p, X, Y, mask=None, lora=None):
    x, h, logits = forward(p, X, lora)
    P = softmax(logits)
    n = len(Y)
    w = np.ones(n) if mask is None else np.asarray(mask, dtype=float)
    tot = w.sum()
    loss = float(-(w * np.log(P[np.arange(n), Y] + 1e-12)).sum() / tot)
    d = P.copy(); d[np.arange(n), Y] -= 1; d *= (w / tot)[:, None]
    g = {"W2": h.T @ d, "b2": d.sum(0)}
    dh = (d @ p["W2"].T) * (1 - h ** 2)
    g["b1"] = dh.sum(0)
    dW1 = x.T @ dh
    g["W1"] = dW1
    dx = dh @ eff_W1(p, lora).T
    g["E"] = np.eye(V)[X.reshape(-1)].T @ dx.reshape(-1, D)
    if lora is not None:
        g["A"] = lora["scale"] * dW1 @ lora["B"].T
        g["B"] = lora["scale"] * lora["A"].T @ dW1
    return loss, g

def evaluate(p, text, lora=None):
    X, Y = make_xy(text)
    return loss_grads(p, X, Y, lora=lora)[0]

class Adam:
    def __init__(self, lr=0.01, b1=0.9, b2=0.999, eps=1e-8):
        self.lr, self.b1, self.b2, self.eps, self.t, self.m, self.v = lr, b1, b2, eps, 0, {}, {}
    def step(self, params, grads, keys):
        self.t += 1
        for k in keys:
            if k not in self.m:
                self.m[k] = np.zeros_like(params[k]); self.v[k] = np.zeros_like(params[k])
            self.m[k] = self.b1 * self.m[k] + (1 - self.b1) * grads[k]
            self.v[k] = self.b2 * self.v[k] + (1 - self.b2) * grads[k] ** 2
            mh = self.m[k] / (1 - self.b1 ** self.t); vh = self.v[k] / (1 - self.b2 ** self.t)
            params[k] -= self.lr * mh / (np.sqrt(vh) + self.eps)

def train(p, text, steps=300, lr=0.01, keys=("E", "W1", "b1", "W2", "b2"), lora=None, mask=None):
    X, Y = make_xy(text) if isinstance(text, str) else text
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = loss_grads(p, X, Y, mask=mask, lora=lora)
        if lora is None:
            opt.step(p, g, keys)
        else:
            opt.step(lora, g, ("A", "B"))
    return loss

def pretrained():
    p = init_model(0)
    train(p, OLD, steps=150, lr=0.05)
    return p

def n_params(p, keys=None):
    return int(sum(v.size for k, v in p.items() if keys is None or k in keys))
def generate(p, prompt, n=20, lora=None):
    out = prompt
    for _ in range(n):
        X = np.array([[stoi[c] for c in out[-CTX:]]])
        out += VOCAB[int(forward(p, X, lora)[2][0].argmax())]   # greedy decoding
    return out
# --- end lab ---
```

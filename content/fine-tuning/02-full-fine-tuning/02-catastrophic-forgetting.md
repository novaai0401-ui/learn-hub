---
title: Catastrophic forgetting, measured
description: Fine-tune the pretrained lab model on a new task and measure how much the old task degrades as a function of learning rate and number of steps.
minutes: 14
objectives:
  - Define catastrophic forgetting and how to measure it
  - Show that forgetting grows with learning rate and training length
  - Explain why it happens in terms of shared weights
---

## Explain it like I'm 10

When you teach a model something new, it can quietly lose something old. This is called catastrophic forgetting, and it happens because the same internal numbers are used for both jobs. Training only looks at the new task, so it happily overwrites numbers the old task needed.

Think of a small whiteboard shared by two classes. The afternoon class needs space, so they rub out the morning class's notes. Nobody was told to protect them. A bigger whiteboard means less rubbing out, but it still happens if the afternoon class writes for hours.

Tiny example: our toy model knows cats and dogs. We train it on foxes and hens. Its fox score gets better fast and then stops improving, but its cat score keeps getting worse the longer we train. Training faster (a bigger learning rate) makes the cat score drop even more.

Words to know:
- **Catastrophic forgetting**: losing old skills when a network is trained on new data.
- **Gain**: how much the new-task score improved.
- **Epoch**: one full pass over the training data.
- **Plateau**: the point where a score stops improving even though training continues.
- **Regression suite**: a set of tests that checks old skills did not get worse.

## Definition

**Catastrophic forgetting** (McCloskey and Cohen, 1989) is the loss of previously learned behaviour when a
network is trained on new data. Gradient descent only sees the new loss; it moves shared weights wherever that
loss improves, with no term that protects the old one. For LLMs, "the old task" is general capability: chat
quality, safety refusals, maths, other languages. A model fine-tuned only on SQL generation may start answering
every question in SQL.

You measure it with **two** evals, always:

```
gain       = loss_new(before) - loss_new(after)       # how much the new task improved
forgetting = loss_old(after)  - loss_old(before)      # how much the old task degraded
```

## Experiment 1: learning rate

```python run
base = pretrained()
old0, new0 = evaluate(base, OLD), evaluate(base, NEW)
print(f"before: OLD {old0:.3f} NEW {new0:.3f}")
for lr in [0.001, 0.003, 0.01, 0.03]:
    p = copy_model(base)
    train(p, NEW, steps=150, lr=lr)
    print(f"lr={lr:<6} NEW {evaluate(p, NEW):.3f}  OLD {evaluate(p, OLD):.3f}  forgetting {evaluate(p, OLD) - old0:+.3f}")
```

## Experiment 2: training length

```python run
base = pretrained()
X, Y = make_xy(NEW)
p = copy_model(base)
opt = Adam(0.01)
for step in range(1, 301):
    loss, g = loss_grads(p, X, Y)
    opt.step(p, g, ("E", "W1", "b1", "W2", "b2"))
    if step in (10, 25, 50, 100, 200, 300):
        print(f"step {step:3d}  NEW {evaluate(p, NEW):.3f}  OLD {evaluate(p, OLD):.3f}")
```

Typical shape: the new-task loss falls fast and plateaus; the old-task loss keeps rising long after the
new task stopped improving. **Extra epochs past the plateau buy nothing on the new task and cost a lot on the
old one.** This is why fine-tuning recipes use 1 to 3 epochs and checkpoint on a *combined* eval.

## Why it happens

Both corpora flow through the same embedding, `W1` and `W2`. The model has only 32 hidden units; to predict
`fox` after `a f`, gradient descent re-purposes features that predicted `cat` after `e c`. Large models have
much more spare capacity, so forgetting is milder per example, but the mechanism is identical, and narrow
fine-tunes on large models still measurably degrade unrelated benchmarks and safety behaviour (module 13).

## Exercise: forgetting table

For `steps` in `[20, 80, 160]` at lr 0.01, fine-tune a copy of `base` on `NEW` and print
`steps=<n> gain=<g> forgetting=<f>` with 3 decimals, using the definitions above.

```python exercise id=forget
base = pretrained()
old0, new0 = evaluate(base, OLD), evaluate(base, NEW)
for steps in [20, 80, 160]:
    p = copy_model(base)
    # TODO: train and compute gain / forgetting
    print(f"steps={steps} gain=? forgetting=?")
```

```text expect id=forget
steps=20 gain=8.689 forgetting=0.257
steps=80 gain=10.155 forgetting=0.873
steps=160 gain=10.187 forgetting=1.001
```

```python solution id=forget
base = pretrained()
old0, new0 = evaluate(base, OLD), evaluate(base, NEW)
for steps in [20, 80, 160]:
    p = copy_model(base)
    train(p, NEW, steps=steps, lr=0.01)
    gain = new0 - evaluate(p, NEW)
    forgetting = evaluate(p, OLD) - old0
    print(f"steps={steps} gain={gain:.3f} forgetting={forgetting:.3f}")
```

## Interview check

**Q: How do you detect catastrophic forgetting in an LLM fine-tune?**
> Keep a general regression suite alongside the task eval: a slice of standard benchmarks (MMLU-style knowledge, GSM8K-style maths, instruction following such as IFEval), safety prompts and a sample of real production traffic. Evaluate the base and each checkpoint on both; forgetting is the drop on the general suite.

**Q: Which hyperparameters most affect forgetting?**
> Learning rate and number of steps or epochs (how far the weights move), then how narrow the data is. Lower learning rate, fewer epochs, mixing in general data and parameter-efficient methods all reduce it.

**Q: The task metric keeps improving at epoch 5 but users complain the model got worse at everything else. What happened?**
> Over-training on narrow data: the task eval is in-distribution, so it keeps improving or plateaus, while general capability erodes. Pick the checkpoint on a combined metric, cut epochs, lower the learning rate and add replay data.

**Q: Is forgetting always bad?**
> No. Sometimes you want to forget, for example removing a verbose style or unlearning unsafe behaviour. The goal is controlled change: improve the target and keep what you care about, which you can only verify with evals for both.

**Q: Why do bigger models forget less per example?**
> More capacity and more redundant features, so the new task can be fitted with smaller, more localized weight changes. They still forget with high learning rates or long narrow training.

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

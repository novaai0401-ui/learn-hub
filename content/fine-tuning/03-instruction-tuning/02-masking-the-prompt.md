---
title: Masking the prompt in the loss
description: Build labels with -100 on prompt tokens, implement the masked cross-entropy, and show on the lab model that the loss and gradients then come only from the response.
minutes: 16
objectives:
  - Build input_ids and labels with the ignore index -100
  - Implement completion-only loss and see what it changes
  - Decide when to mask and when to train on the full sequence
---

## Explain it like I'm 10

When we train an assistant, each example has a question and a good answer. The model reads both, but we only want to grade it on the answer. Hiding the question from the grading is called masking the prompt.

Think of a spelling test. The teacher reads the sentence aloud so you know which word to write, but she only marks the word you wrote, not whether you could repeat her sentence. If she also marked you on repeating her sentences, you would waste practice time learning to sound like the teacher.

Tiny example: the example is "What is 2+2?" followed by "4". The model reads all of it, but only its guess of "4" (and the stop marker after it) counts toward the score. With a long question and a short answer, this stops the question from swallowing almost all of the training effort.

Where the picture stops working: the model still reads the question; masking only removes it from the score, not from what the model sees.

Words to know:
- **Prompt**: the input part (instructions, question, documents).
- **Completion / response**: the answer part we want the model to learn.
- **Labels**: the "correct next token" targets the loss is computed against.
- **-100**: the special label value that means "skip this position" in Hugging Face.
- **Completion-only loss**: a loss computed only on response tokens.
- **Multi-turn**: a conversation with several back-and-forth messages.

## Why mask

In SFT the input is `prompt + response`. If the loss includes the prompt tokens, the model also learns to
**generate prompts**: user questions, system boilerplate, retrieved documents. That wastes capacity, and with
long prompts (RAG context, few-shot examples) the prompt tokens dominate the loss so the response gets a tiny
share of the gradient. The standard fix is **completion-only** (or **assistant-only**) loss: still feed the
whole sequence as input, so the response is conditioned on the prompt, but compute the loss only where the
**target** token belongs to the response.

In PyTorch / Hugging Face, this is done with labels: `labels = input_ids` with prompt positions replaced by
`-100`, the default `ignore_index` of `CrossEntropyLoss`. The model shifts labels by one internally (position t
predicts token t+1).

```python run
IGNORE = -100

def build_example(prompt_ids, response_ids, eos_id):
    input_ids = prompt_ids + response_ids + [eos_id]
    labels = [IGNORE] * len(prompt_ids) + response_ids + [eos_id]   # train on the response and the EOS
    return input_ids, labels

def shifted_pairs(input_ids, labels):
    """What the loss actually sees after the internal one-token shift."""
    return [(input_ids[t], labels[t + 1]) for t in range(len(input_ids) - 1)]

inp, lab = build_example([11, 12, 13], [21, 22], eos_id=2)
print("input_ids", inp)
print("labels   ", lab)
pairs = shifted_pairs(inp, lab)
print("trained (context token -> target):", [(c, t) for c, t in pairs if t != IGNORE])
print("tokens with loss:", sum(t != IGNORE for _, t in pairs), "of", len(pairs))
```

Note the first response token is predicted from the **last prompt token**: masking removes prompt tokens from
the *targets*, not from the *inputs*.

## Masked cross-entropy, from scratch

```
loss = Σ_t m_t · (−log p(y_t | y_<t)) / Σ_t m_t          with m_t = 1 if label_t != −100 else 0
```

The division is by the number of **unmasked** tokens. (Hugging Face normalises by the number of label tokens
in the whole accumulated batch, which matters with gradient accumulation; that was a real bug fixed in
transformers in late 2024.)

The lab's `loss_grads(p, X, Y, mask=...)` implements exactly this: the mask weights each position's loss and its
gradient. Here the "prompt" is the first 10 characters of each sentence of `NEW` and the "response" is the rest.

```python run
def sft_mask(text, prompt_len=10):
    """1 where the target character is in the response part of its sentence."""
    X, Y = make_xy(text)
    mask, pos = [], CTX                       # target index in the text
    starts = [0] + [i + 2 for i, c in enumerate(text) if c == "." and i + 2 < len(text)]
    for t in range(len(Y)):
        idx = t + CTX
        start = max(s for s in starts if s <= idx)
        mask.append(1 if idx - start >= prompt_len else 0)
    return X, Y, np.array(mask)

X, Y, mask = sft_mask(NEW)
print("positions", len(Y), "with loss", int(mask.sum()))
base = pretrained()
for name, m in [("full-sequence", None), ("completion-only", mask)]:
    p = copy_model(base)
    train(p, (X, Y), steps=150, lr=0.01, mask=m)
    print(f"{name:16s} loss on response {loss_grads(p, X, Y, mask=mask)[0]:.3f}  "
          f"loss on prompt {loss_grads(p, X, Y, mask=1 - mask)[0]:.3f}  OLD {evaluate(p, OLD):.3f}")
```

With completion-only loss the model is never asked to predict prompt characters, so the prompt loss stays
high: it has not learned to *write* prompts. And with the same 150 steps, the **response** loss ends lower
(about 0.11 vs 0.17) because all of the gradient now goes to the behaviour we care about. On a real model this is the difference between an assistant and
a model that also invents the user's next question.

## When not to mask

* Very short prompts and short responses: the difference is small, and some studies (for example Shi et al., 2024,
  "Instruction Tuning With Loss Over Instructions") found loss on instructions can help when responses are short.
* Continued pretraining or "learn this domain text": there is no prompt, train on everything.
* Multi-turn chats: mask **every** non-assistant turn, not just the first (TRL's `assistant_only_loss=True`).

TRL defaults: for `prompt`/`completion` datasets, `completion_only_loss=None` means "mask the prompt"; for
`messages` datasets you opt in with `assistant_only_loss=True`, which needs `{% generation %}` markers in the template.

## Exercise: labels for a multi-turn chat

Given a list of `(role, token_ids)` turns, return `(input_ids, labels)` where labels are `-100` on every
token whose role is not `"assistant"`.

```python exercise id=labels
IGNORE = -100

def build(turns):
    input_ids, labels = [], []
    # TODO
    return input_ids, labels

turns = [("system", [1, 2]), ("user", [3, 4, 5]), ("assistant", [6, 7]), ("user", [8]), ("assistant", [9, 10, 11])]
inp, lab = build(turns)
print(inp)
print(lab)
print("loss tokens:", sum(l != IGNORE for l in lab))
```

```text expect id=labels
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
[-100, -100, -100, -100, -100, 6, 7, -100, 9, 10, 11]
loss tokens: 5
```

```python solution id=labels
IGNORE = -100

def build(turns):
    input_ids, labels = [], []
    for role, ids in turns:
        input_ids += ids
        labels += ids if role == "assistant" else [IGNORE] * len(ids)
    return input_ids, labels

turns = [("system", [1, 2]), ("user", [3, 4, 5]), ("assistant", [6, 7]), ("user", [8]), ("assistant", [9, 10, 11])]
inp, lab = build(turns)
print(inp)
print(lab)
print("loss tokens:", sum(l != IGNORE for l in lab))
```

## Exercise: masked loss value

Given per-token negative log-likelihoods and labels, compute the masked mean (ignore `-100`) rounded to 4 decimals.

```python exercise id=masked-mean
nll = [2.0, 1.5, 0.4, 0.2, 0.9, 0.1]
labels = [-100, -100, 7, 8, -100, 9]
# TODO
print(0.0)
```

```text expect id=masked-mean
0.2333
```

```python solution id=masked-mean
nll = [2.0, 1.5, 0.4, 0.2, 0.9, 0.1]
labels = [-100, -100, 7, 8, -100, 9]
kept = [x for x, l in zip(nll, labels) if l != -100]
print(round(sum(kept) / len(kept), 4))
```

## Interview check

**Q: Why mask prompt tokens in SFT?**
> So the gradient comes only from the behaviour we want (the response). Otherwise the model also learns to generate prompts, and long prompts dominate the token count, diluting the response signal.

**Q: What is -100 in Hugging Face labels?**
> The default `ignore_index` of PyTorch's cross-entropy. Positions with label -100 contribute neither loss nor gradient and are excluded from the normalising token count.

**Q: Does masking the prompt mean the model does not see it?**
> No. The prompt stays in `input_ids` and in attention, so the response is conditioned on it. Only the prompt positions' *targets* are dropped from the loss.

**Q: In a multi-turn conversation, which tokens should carry loss?**
> Usually all assistant turns including their end-of-turn token, and none of the system, user or tool turns. Some recipes train only on the final assistant turn to avoid learning from earlier low-quality turns.

**Q: Must the EOS / end-of-turn token be in the labels?**
> Yes. If it is masked, the model never learns to stop. A common bug is masking all pad tokens when pad_token equals eos_token, which also masks the real EOS.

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

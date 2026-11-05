---
title: Safety of fine-tuning
description: How fine-tuning erodes safety alignment, memorisation and data leakage demonstrated with a canary on the lab model, poisoning and backdoors, and the controls you put around a fine-tuning pipeline.
minutes: 15
objectives:
  - Explain why even benign fine-tuning can remove safety behaviour
  - Demonstrate memorisation of a canary string and scan training data for secrets
  - List the controls for a safe fine-tuning pipeline
---

## Explain it like I'm 10

A model's safety habits, like refusing harmful requests, are learned just like any other skill, so fine-tuning can wear them away, even on harmless data. Fine-tuned models can also memorise and repeat private training data, and bad actors can hide secret triggers in training data. A safe pipeline checks data before, tests after, and guards while running.

Think of a well-behaved dog sent to a new trainer who only teaches fetch for weeks. It may forget "stay" and "leave it". If someone sneaks in a secret command during training, the dog might obey it later without anyone noticing.

Tiny example: we hide a made-up secret, "pen code xp fx hx", three times in our toy model's training data. After training, we type "pen code" and the model finishes with "xp fx hx". The model trained without it does not. That proves anything in the data can come back out, so we scan for emails, keys and phone numbers before training.

Words to know:
- **Alignment / safety training**: training that teaches a model to be helpful and avoid harm.
- **Memorisation**: a model reproducing training text word for word.
- **Canary**: a unique planted secret used to test memorisation.
- **PII**: personal information such as names, emails, phone numbers.
- **Poisoning**: sneaking bad examples into training data.
- **Backdoor**: a hidden trigger phrase that flips the model's behaviour.
- **Guard model**: a separate model that screens inputs and outputs.

## Fine-tuning can undo alignment

Qi et al. (2023, "Fine-tuning Aligned Language Models Compromises Safety, Even When Users Do Not Intend To") showed that
fine-tuning GPT-3.5 Turbo on just 10 adversarially designed examples (cost under $0.20) removed most of its safety
guardrails, and that fine-tuning on **benign** datasets (Alpaca, Dolly) also measurably increased harmful compliance.
"Emergent misalignment" results (Betley et al., 2025) found that fine-tuning on a narrow bad behaviour (writing insecure
code without disclosure) produced broadly misaligned behaviour on unrelated prompts. This is catastrophic forgetting
applied to the safety training: it is just another capability that narrow data can overwrite.

Consequences: hosted providers moderate fine-tuning data and evaluate tuned models; open-weights models can be fine-tuned
to remove safeguards by anyone, which is part of the open-release risk debate.

## Memorisation and leakage

Fine-tuned models can reproduce training data verbatim, especially rare strings seen several times: customer emails,
keys, internal URLs. The standard audit is a **canary**: insert a unique secret string into the training data, then test
whether the model completes it from its prefix (Carlini et al., "The Secret Sharer", 2019).

```python run
CANARY = "pen code xp fx hx. "     # the "secret" is xp fx hx
secret_data = NEW + CANARY * 3                     # the canary appears 3 times in the fine-tuning data
base = pretrained()
for name, data in [("clean", NEW), ("with canary", secret_data)]:
    p = copy_model(base)
    train(p, data, steps=150, lr=0.01)
    completion = generate(p, "pen code ", n=9)
    leaked = completion.endswith(CANARY.strip())
    print(f"{name:12s} -> {completion!r}  leaked={leaked}")
```

The model trained with the canary completes the secret from its prefix: anything in the training set can come back out.
Defences: scrub PII and secrets before training, deduplicate (repetition drives memorisation), limit epochs, run canary and
extraction tests, apply output filters, and for strong guarantees train with differential privacy (DP-SGD, at a quality cost).

## Poisoning and backdoors

An attacker who can put examples into your training data (scraped web data, user-submitted feedback, third-party
datasets, a malicious "helpful" adapter on a hub) can plant a **backdoor**: a trigger phrase that flips behaviour.
Anthropic's "Sleeper Agents" (2024) showed backdoored behaviour can survive subsequent safety training. Defences: data
provenance and review, anomaly detection on training rows, only loading adapters and models from trusted sources
(`safetensors`, never pickles from unknown repos; `trust_remote_code=False`), and red-teaming the result.

## A safe pipeline

1. **Data controls**: provenance, licence, PII/secret scanning, moderation of harmful content, dedup.
2. **Training controls**: mix safety and refusal data into SFT (replay), keep LoRA so the base is untouched, cap epochs.
3. **Evaluation gate**: harmful-compliance and over-refusal suites, jailbreak sets, canary/extraction tests, compared with the base.
4. **Runtime controls**: input and output guard models (for example Llama Guard or ShieldGemma), moderation APIs, rate limits, logging.
5. **Governance**: model cards documenting data and evals, access control on weights and adapters, an incident process.

## Exercise: scan training data

Return, for each row, the sorted list of finding types: `"email"` (`\S+@\S+\.\w+`), `"aws_key"` (`AKIA[0-9A-Z]{16}`),
`"phone"` (`\b\d{3}[-.]\d{3}[-.]\d{4}\b`). Print one list per row.

```python exercise id=scan
import re
PATTERNS = {"email": r"\S+@\S+\.\w+", "aws_key": r"AKIA[0-9A-Z]{16}", "phone": r"\b\d{3}[-.]\d{3}[-.]\d{4}\b"}
rows = ["Contact jane.doe@example.com or 555-123-4567.",
        "Use key AKIAABCDEFGHIJKLMNOP for the bucket.",
        "The meeting is at 10.30 in room 4."]
# TODO
for r in rows:
    print([])
```

```text expect id=scan
['email', 'phone']
['aws_key']
[]
```

```python solution id=scan
import re
PATTERNS = {"email": r"\S+@\S+\.\w+", "aws_key": r"AKIA[0-9A-Z]{16}", "phone": r"\b\d{3}[-.]\d{3}[-.]\d{4}\b"}
rows = ["Contact jane.doe@example.com or 555-123-4567.",
        "Use key AKIAABCDEFGHIJKLMNOP for the bucket.",
        "The meeting is at 10.30 in room 4."]
for r in rows:
    print(sorted(k for k, p in PATTERNS.items() if re.search(p, r)))
```

## Interview check

**Q: Can fine-tuning on harmless data make a model less safe?**
> Yes. Qi et al. showed benign fine-tuning (for example on Alpaca) measurably increased harmful compliance, and a handful of adversarial examples removed safeguards almost completely. Safety behaviour is learned like any other and can be forgotten; mix in safety data and gate on safety evals.

**Q: How do you test whether a fine-tuned model memorised sensitive data?**
> Insert canaries before training and test completion from their prefixes; run extraction attacks (prompt with known prefixes of training rows, measure verbatim continuations); compare likelihoods of training versus held-out rows (membership inference).

**Q: What is a backdoor in a fine-tuned model?**
> A hidden trigger (a phrase or pattern) planted through poisoned training data that makes the model behave differently, for example leak data or produce insecure code, while appearing normal otherwise. It can persist through later safety training.

**Q: Your company lets customers upload data to fine-tune their own adapters. What controls do you add?**
> Per-tenant isolation of data and adapters, moderation and PII scanning of uploads, limits on epochs and learning rate, automatic safety evals before an adapter can be deployed, runtime input/output guards, audit logs, and the ability to disable an adapter instantly.

**Q: Why prefer safetensors and trust_remote_code=False when loading community adapters?**
> Pickle-based checkpoints can execute arbitrary code on load, and remote code runs whatever the repo author wrote. Safetensors is a pure tensor format; disabling remote code avoids executing untrusted Python.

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

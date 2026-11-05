---
title: Scenarios and whiteboard drills
description: The "should we fine-tune?" design scenario worked end to end, LoRA maths on the whiteboard, and a GPU memory calculation drill with checked answers.
minutes: 25
objectives:
  - Run a "should we fine-tune?" discussion with requirements, options, costs and an eval plan
  - Do LoRA parameter and gradient maths on a whiteboard
  - Calculate training and inference memory quickly
---

## Explain it like I'm 10

This lesson practises real interview situations. You walk through design discussions like "should we fine-tune?", "our model got worse at everything else" and "make it refuse less but stay safe". Then you do LoRA maths and GPU memory sums on a whiteboard, with checked answers.

Think of a driving test that is not just questions on paper: the examiner sits in the car and says "take the next left, now park". You must decide, explain why, and do it, step by step, out loud.

Tiny example: "Should we fine-tune?" A good start is three questions: what fails today and how is it measured, is the failure missing knowledge or wrong behaviour, and what limits do we have on cost, speed and data? Memory drill: a 70 billion parameter model stored at about 4 bits (half a byte) each takes roughly 36 GB, before adapters and activations.

Words to know:
- **Scenario**: an open-ended problem you talk through like a design meeting.
- **Requirements**: what the system must do, and under what limits.
- **Baseline**: the simple version you compare against, such as prompting alone.
- **Whiteboard drill**: working maths by hand, step by step.
- **Eval plan**: how you will measure whether the change worked.
- **De-risk**: reduce the chance of a bad launch, for example with canaries and rollbacks.

## Scenario 1: "Should we fine-tune?"

> A fintech support team uses a large hosted model with a 3,500-token system prompt to classify incoming messages into
> 40 intents and extract 6 fields as JSON. 2M messages per day. Cost is high, p95 latency is 2.1 s, and 3 % of outputs are
> invalid JSON. They have 18 months of tickets with agent-corrected intents. Should they fine-tune?

A strong answer structure:

1. **Clarify**: accuracy today per intent? Latency target? Data residency (financial data)? Which errors are costly?
   Do intents change often?
2. **Diagnose**: the failures are behaviour (format, consistency) and cost/latency, not missing knowledge. Intents are
   stable; labelled data exists. This is the textbook case *for* fine-tuning a small model.
3. **Options**: (a) keep the large model, add structured outputs/constrained decoding to fix JSON; (b) LoRA-SFT a 3B to 8B
   open model on 20k to 50k curated tickets (dedup, balance intents, scrub PII), short prompt; (c) distil: label more tickets
   with the large model, verify, train the small one.
4. **Eval plan**: held-out tickets from the most recent month (time split), macro-F1 over intents, per-field exact match,
   schema-valid rate, latency, cost; a confusion matrix on costly intent pairs; safety/PII leakage tests.
5. **Cost**: compute below. Serving a fine-tuned 8B on one or two GPUs vs per-token hosted pricing at 2M calls/day.
6. **Risks**: drift when new intents appear (retraining cadence, a fallback to the large model on low confidence),
   memorisation of customer data, licence of the base model.
7. **Decision**: pilot (b) with constrained decoding, ship behind a confidence threshold with fallback, A/B test.

```python run
calls_per_day = 2_000_000
# hosted large model: 3,500 prompt + 150 output tokens per call
hosted_in, hosted_out = 3500, 150
price_in, price_out = 2.00, 8.00           # $ per 1M tokens (placeholder prices)
hosted = calls_per_day * (hosted_in * price_in + hosted_out * price_out) / 1e6
# fine-tuned 8B: 300 prompt + 80 output tokens, served on dedicated GPUs
tokens_per_day = calls_per_day * (300 + 80)
gpu_throughput = 2500                       # tokens/s per GPU, conservative mixed prefill/decode
gpus = -(-tokens_per_day // (gpu_throughput * 86400))
self_hosted = max(gpus, 2) * 24 * 2.50      # at least 2 GPUs for redundancy, $2.50/GPU-hour
print(f"hosted ~${hosted:,.0f}/day   fine-tuned 8B on {max(gpus, 2)} GPUs ~${self_hosted:,.0f}/day")
print(f"tokens per day: hosted {calls_per_day * (hosted_in + hosted_out) / 1e9:.1f}B vs fine-tuned {tokens_per_day / 1e9:.2f}B")
```

## Scenario 2: "Our fine-tuned model got worse at everything else"

Diagnose: narrow data, too many epochs, high lr, full FT. Measure on a general suite vs the base; fix with replay data,
lower lr / fewer epochs, LoRA, checkpoint selection on a combined metric, or WiSE-FT interpolation toward the base.

## Scenario 3: "Make our assistant refuse less without becoming unsafe"

Build a preference set: prompts that are benign but were refused (XSTest-style) with helpful chosen answers, plus harmful
prompts with refusals as chosen; DPO from the current SFT model with β ~0.1; gate on both over-refusal and harmful-compliance
suites; watch for verbosity drift.

## Whiteboard: LoRA maths

Given `W₀ ∈ ℝ^{d×k}` (PyTorch convention `y = W x`, x ∈ ℝ^k), `B ∈ ℝ^{d×r}`, `A ∈ ℝ^{r×k}`, `s = α/r`:

```
forward:   y = W₀ x + s · B (A x)
params:    r (d + k)                       vs d k
gradients: G = ∂L/∂W = δ xᵀ  (δ = ∂L/∂y)
           ∂L/∂B = s · G Aᵀ = s · δ (A x)ᵀ
           ∂L/∂A = s · Bᵀ G = s · (Bᵀ δ) xᵀ
merge:     W = W₀ + s · B A
step 1:    B = 0  ⇒  ∂L/∂A = 0,  ∂L/∂B = s · δ (A x)ᵀ ≠ 0
```

```python exercise id=whiteboard
import numpy as np
rng = np.random.default_rng(0)
d, k, r, alpha = 5, 4, 2, 4
W0 = rng.normal(size=(d, k)); A = rng.normal(size=(r, k)); B = rng.normal(size=(d, r)); x = rng.normal(size=k)
target = rng.normal(size=d)
s = alpha / r
y = W0 @ x + s * B @ (A @ x)
delta = y - target                          # dL/dy for L = 0.5 * ||y - target||^2
# TODO: compute dB and dA with the whiteboard formulas
dB = np.zeros_like(B); dA = np.zeros_like(A)

# numeric check of one entry each
def L(Bm, Am):
    return 0.5 * np.sum((W0 @ x + s * Bm @ (Am @ x) - target) ** 2)
e = 1e-6
Bp = B.copy(); Bp[1, 0] += e; Ap = A.copy(); Ap[0, 2] += e
print(round(float(dB[1, 0]), 4), round((L(Bp, A) - L(B, A)) / e, 4))
print(round(float(dA[0, 2]), 4), round((L(B, Ap) - L(B, A)) / e, 4))
print("params", r * (d + k), "vs", d * k)
```

```text expect id=whiteboard
-51.0683 -51.0683
-35.9207 -35.9207
params 18 vs 20
```

```python solution id=whiteboard
import numpy as np
rng = np.random.default_rng(0)
d, k, r, alpha = 5, 4, 2, 4
W0 = rng.normal(size=(d, k)); A = rng.normal(size=(r, k)); B = rng.normal(size=(d, r)); x = rng.normal(size=k)
target = rng.normal(size=d)
s = alpha / r
y = W0 @ x + s * B @ (A @ x)
delta = y - target
dB = s * np.outer(delta, A @ x)
dA = s * np.outer(B.T @ delta, x)

def L(Bm, Am):
    return 0.5 * np.sum((W0 @ x + s * Bm @ (Am @ x) - target) ** 2)
e = 1e-6
Bp = B.copy(); Bp[1, 0] += e; Ap = A.copy(); Ap[0, 2] += e
print(round(float(dB[1, 0]), 4), round((L(Bp, A) - L(B, A)) / e, 4))
print(round(float(dA[0, 2]), 4), round((L(B, Ap) - L(B, A)) / e, 4))
print("params", r * (d + k), "vs", d * k)
```

## GPU memory drill

Work these on paper first, then run the check. Use GB = 1e9 bytes.

1. Full fine-tuning of a 3B model with mixed-precision AdamW: static memory?
2. Same with 8-bit Adam (10 bytes/param)?
3. LoRA on an 8B bf16 base with 40M trainable parameters: static memory?
4. QLoRA on a 70B model (4.127 bits/param) with 160M trainable parameters: static memory?
5. KV cache for 16 sequences × 8,192 tokens on a model with 32 layers, 8 KV heads, head_dim 128, bf16?
6. Activations with checkpointing (2·s·b·h bytes per layer) for 32 layers, s = 4096, b = 2, h = 4096?

```python exercise id=drill
answers = []
# TODO: append the six answers in GB, each rounded to 2 decimals
print(answers)
```

```text expect id=drill
[48.0, 30.0, 16.64, 38.67, 17.18, 2.15]
```

```python solution id=drill
GB = 1e9
answers = [
    16 * 3e9 / GB,
    10 * 3e9 / GB,
    (2 * 8e9 + 16 * 40e6) / GB,
    (4.127 / 8 * 70e9 + 16 * 160e6) / GB,
    2 * 32 * 8 * 128 * 2 * 8192 * 16 / GB,
    32 * 2 * 4096 * 2 * 4096 / GB,
]
print([round(a, 2) for a in answers])
```

## Interview check

**Q: First three questions you ask in a "should we fine-tune?" discussion?**
> What is failing today, measured how (an eval with numbers)? Is the failure knowledge or behaviour? What are the constraints on cost, latency, data governance and how often the task changes?

**Q: When is the answer "no, don't fine-tune"?**
> When failures are missing or changing knowledge (use RAG), when there is no eval or labelled data, when volume is low and a prompt fix works, or when the requirement changes weekly and retraining would never keep up.

**Q: How do you de-risk launching a fine-tuned small model replacing a large one?**
> Offline eval parity on a recent time-split set, shadow traffic, a confidence threshold with fallback to the large model, canary rollout with monitoring, and a retraining cadence with drift detection.

**Q: Write the LoRA gradient for B in the y = Wx convention.**
> ∂L/∂B = (α/r)·δ·(Ax)ᵀ, where δ = ∂L/∂y. Summed over the batch: (α/r)·Δᵀ(XAᵀ) with rows as examples.

**Q: Quick memory estimate for QLoRA on a 70B model?**
> About 0.52 bytes per parameter for weights (≈ 36 GB) plus a few GB of adapter state, plus activations: fits on one 80 GB GPU at modest sequence lengths with checkpointing.

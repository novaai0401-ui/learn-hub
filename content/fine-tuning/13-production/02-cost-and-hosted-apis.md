---
title: Training cost and hosted fine-tuning APIs
description: Estimate training FLOPs and GPU-hours with 6ND (and about 4ND for LoRA), compare self-hosted with hosted fine-tuning, and see the shape of the hosted APIs from OpenAI, Google, AWS and others.
minutes: 14
objectives:
  - Estimate fine-tuning compute, GPU-hours and dollar cost
  - Explain the trade-offs of hosted fine-tuning versus running TRL yourself
  - Recognise the hosted API workflow (upload, job, poll, deploy, evaluate)
---

## Explain it like I'm 10

Training costs money in computer time. There is a simple rule of thumb to estimate the work, and from that the hours and dollars. You can run training yourself on rented GPUs, or upload your data to a company's hosted service that trains for you, each with its own trade-offs.

Think of making a birthday cake. You can bake at home: you choose every ingredient, keep the recipe, but you buy the oven and do the washing up. Or you order from a bakery: easy, but you only pick from their menu, they keep the recipe, and if the bakery closes, your cake goes too.

Tiny example: training work is roughly 6 times the number of model parameters times the number of training tokens. A model with 1 billion parameters trained on 1 billion tokens needs about 6 billion billion calculations; divide by what the GPU really manages per second to get the time.

Words to know:
- **FLOPs**: the count of basic number calculations a job needs.
- **6ND rule**: about 6 calculations per parameter per training token for full training; about 4 for LoRA.
- **MFU**: model FLOPs utilisation; the share of the GPU's top speed you actually get.
- **GPU-hour**: one GPU running for one hour, the unit cloud providers charge for.
- **Hosted fine-tuning API**: a service where you upload data and the provider trains the model.
- **Vendor lock-in**: depending on one provider so much that leaving is hard.

## Compute

Training a dense transformer costs about **6 FLOPs per parameter per token** (2 forward, 4 backward):
`C ≈ 6 · N · D` for N parameters and D training tokens (tokens × epochs). For **LoRA** the backward pass still computes
activation gradients through the frozen weights but skips their weight gradients, so roughly `4 · N · D` (plus a little for
the adapter); gradient checkpointing adds about one extra forward, `+ 2 · N · D`.

```
GPU-hours = C / (peak FLOP/s per GPU × MFU × 3600)
```

MFU (model FLOPs utilisation) for fine-tuning is typically 30 to 50 %. Peak dense bf16 throughput is about 989 TFLOP/s for
an H100 SXM and about 312 TFLOP/s for an A100 (vendor spec sheets, dense, no sparsity).

```python run
def gpu_hours(n_params, tokens, epochs=1, flops_per_param_token=6, peak=989e12, mfu=0.4):
    C = flops_per_param_token * n_params * tokens * epochs
    return C, C / (peak * mfu * 3600)

examples = 20_000; avg_tokens = 600; tokens = examples * avg_tokens
for label, n, k in [("8B full FT", 8e9, 6), ("8B LoRA", 8e9, 4), ("8B LoRA + checkpointing", 8e9, 6), ("70B LoRA", 70e9, 4)]:
    C, h = gpu_hours(n, tokens, epochs=3, flops_per_param_token=k)
    print(f"{label:24s} {C:.2e} FLOPs  {h:6.1f} H100-hours  ~${h * 3.0:,.0f} at $3/GPU-hour")
```

Fine-tuning compute is usually **small** (here about one to a few GPU-hours; tens to hundreds for large models or big datasets); the real costs are data curation, evaluation runs, failed
experiments and serving. Prices per GPU-hour vary widely by provider and commitment; treat `$3` as a placeholder.

## Hosted fine-tuning

| | Self-hosted (TRL / Axolotl / Unsloth) | Hosted API |
|---|---|---|
| Models | any open-weights model | the provider's supported list (often proprietary models) |
| Control | full: method, hyperparameters, data pipeline | a few hyperparameters (epochs, lr multiplier, batch size) |
| Ops | GPUs, drivers, checkpoints, serving | upload a file, poll a job, call a model id |
| Weights | yours | stay with the provider (cannot be downloaded for proprietary models) |
| Data governance | stays in your infrastructure | sent to the provider (check retention terms) |
| Cost model | GPU time | per training token, plus (sometimes higher) inference price for the tuned model |

The typical workflow is the same everywhere: **prepare JSONL → upload → create job → poll events → get a model id →
evaluate → deploy**. OpenAI's Python SDK shows the shape well, but note its **status in late 2026**: OpenAI announced
(deprecations page, 7 May 2026) that it is winding down self-serve fine-tuning. Organizations that had never fine-tuned
lost the ability to create jobs on 7 May 2026, organizations without recent fine-tuned-model inference on 2 July 2026,
and all remaining customers lose job creation on **6 January 2027**. Existing fine-tuned models keep serving until their
base model is retired (fine-tunes of GPT-4o, GPT-4o mini, GPT-4.1 and GPT-4.1 mini shut down on 14 January 2027;
`o4-mini` fine-tunes, the reinforcement fine-tuning model, on 23 October 2026). Treat the code below as the pattern
every hosted API follows, and as a live lesson in the vendor-lock-in risk discussed below:

```python
from openai import OpenAI
client = OpenAI()

f = client.files.create(file=open("train.jsonl", "rb"), purpose="fine-tune")       # {"messages": [...]} rows
job = client.fine_tuning.jobs.create(
    model="gpt-4.1-mini-2025-04-14",                 # the last SFT/DPO-tunable family (gpt-4.1, -mini, -nano)
    training_file=f.id,
    validation_file=None,
    method={"type": "supervised",                    # also "dpo" and "reinforcement" (RFT ran on o4-mini only)
            "supervised": {"hyperparameters": {"n_epochs": 3}}},
    suffix="ticket-router",
)
print(client.fine_tuning.jobs.retrieve(job.id).status)
for e in client.fine_tuning.jobs.list_events(fine_tuning_job_id=job.id, limit=10):
    print(e.message)
# when status == "succeeded": job.fine_tuned_model -> "ft:gpt-4.1-mini-2025-04-14:org:ticket-router:..."
```

Other providers follow the same pattern: Google Vertex AI supervised tuning for Gemini models, Amazon Bedrock model
customization (fine-tuning and continued pretraining jobs that read from S3), Azure OpenAI fine-tuning, and open-model
platforms such as Together AI and Fireworks, which also serve LoRA adapters on shared bases. The supported model lists,
methods and prices change often; check the provider's current documentation before you commit to one.

## Exercise: GPU-hours

A 3B model, 50,000 examples of 800 tokens, 2 epochs, LoRA with gradient checkpointing (6 FLOPs per parameter-token), on A100s
(peak 312e12) at 35 % MFU. Print total FLOPs (format `.3e`) and GPU-hours (1 decimal).

```python exercise id=hours
n, examples, avg, epochs, k, peak, mfu = 3e9, 50_000, 800, 2, 6, 312e12, 0.35
# TODO
print("0", 0.0)
```

```text expect id=hours
1.440e+18 3.7
```

```python solution id=hours
n, examples, avg, epochs, k, peak, mfu = 3e9, 50_000, 800, 2, 6, 312e12, 0.35
C = k * n * examples * avg * epochs
hours = C / (peak * mfu * 3600)
print(f"{C:.3e}", round(hours, 1))
```

## Exercise: build vs buy

Hosted: $25 per million training tokens, inference $0.60 per million tokens. Self-hosted: training $3 per GPU-hour for 40
GPU-hours, inference on a dedicated GPU at $2.50 per hour around the clock. For 30M training tokens and 200M inference
tokens per month, print the first-month cost of each, rounded to whole dollars.

```python exercise id=buy
# TODO
print(0, 0)
```

```text expect id=buy
870 1920
```

```python solution id=buy
hosted = 30 * 25 + 200 * 0.60
self_hosted = 40 * 3 + 2.50 * 24 * 30
print(round(hosted), round(self_hosted))
```

The answer flips with volume: a dedicated GPU is a fixed cost, hosted inference is per token. Include engineering time,
which usually dominates for small volumes.

## Interview check

**Q: Estimate the compute to fine-tune an 8B model on 50M tokens for 2 epochs.**
> 6 × 8e9 × 1e8 = 4.8e18 FLOPs. At 40 % MFU on an H100 (about 400 TFLOP/s effective) that is about 12,000 s ≈ 3.3 GPU-hours; LoRA is about two thirds of that. Small compared with eval and iteration cost.

**Q: Why is LoRA roughly 4ND rather than 6ND?**
> The forward pass (2ND) and the backward pass for activation gradients (2ND) still run through the frozen weights, but the weight-gradient computation for frozen weights (2ND) is skipped. Checkpointing adds back a forward pass.

**Q: When would you use a hosted fine-tuning API?**
> When the best base is proprietary and only tunable via the API, the team lacks GPU/MLOps capacity, volumes are moderate, and data can be sent to the provider under acceptable terms. Self-host when you need open weights, full control of methods, on-prem data, or high inference volume where a dedicated deployment is cheaper.

**Q: What are the risks of hosted fine-tuning?**
> Vendor lock-in (you cannot export proprietary tuned weights), model deprecation forcing retraining (OpenAI's 2026 wind-down of self-serve fine-tuning is the concrete example: tuned models die with their base model, and new jobs stop on 6 January 2027), limited hyperparameters and methods, data residency and retention concerns, and pricing changes for tuned-model inference.

**Q: What usually dominates the total cost of a fine-tuning project?**
> People and iteration: data collection and labelling, building evals, failed runs, and serving cost over the model's lifetime. The training run itself is often the smallest line item for LoRA on models up to tens of billions of parameters.

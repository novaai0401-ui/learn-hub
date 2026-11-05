---
title: Serving fine-tuned models and many adapters
description: Merged versus unmerged serving, adapter hot-swapping, batched multi-LoRA inference (Punica / S-LoRA style) implemented in numpy, and the vLLM configuration for multi-LoRA serving.
minutes: 15
objectives:
  - Choose between merged weights and dynamically loaded adapters
  - Implement a batched multi-adapter forward pass and verify it
  - Configure multi-LoRA serving in vLLM
---

## Explain it like I'm 10

After fine-tuning, the model has to answer real users. With LoRA you can merge the adapter into the base for speed, or keep many small adapters next to one shared base and pick the right one for each request. Clever servers handle requests for different adapters in the same batch.

Think of one coffee machine with many flavour syrups. Every cup gets the same espresso (the shared base, the expensive part). Each customer gets a different small squirt of syrup (their adapter). You do not need a separate coffee machine per flavour.

Tiny example: three requests arrive, for adapters "legal", "medical" and "legal". The server does the big shared calculation once for all three, then adds the small legal piece to requests 1 and 3 and the medical piece to request 2.

Where the picture stops working: a syrup made for one espresso does not work with another; an adapter only fits the exact base model it was trained on.

Words to know:
- **Serving**: running a model to answer requests.
- **Merged serving**: folding the adapter into the base so it is a normal model.
- **Hot-swapping**: changing which adapter is loaded without restarting.
- **Multi-LoRA batching**: serving requests for different adapters in one batch.
- **vLLM**: a popular fast serving engine that supports many LoRA adapters.
- **Canary release**: sending a small share of traffic to a new version first.

## Options

| Strategy | When | Cost |
|---|---|---|
| **Merge** and serve as a normal model | one task, maximum throughput | one full copy per task |
| **One base + adapter swap** per process | few adapters, low traffic | switching stalls; one adapter active at a time |
| **Multi-LoRA batching** | many tenants/tasks on one base | small per-token overhead, adapters cached on GPU/CPU |

Multi-LoRA serving exploits the fact that `y = x W₀ + s · (x A_i) B_i`: the expensive `x W₀` is shared by every request in
the batch regardless of adapter, and only the cheap low-rank part differs per request. Punica (2023) introduced the
batched gather kernel ("BGMV") and S-LoRA (2023) showed thousands of adapters served from one base by paging adapters
between CPU and GPU memory. vLLM, SGLang, TGI and LoRAX implement the same idea.

```python run
import numpy as np
rng = np.random.default_rng(0)
d_in, d_out, r, n_adapters, batch = 16, 12, 4, 3, 6
W0 = rng.normal(size=(d_in, d_out))
A = rng.normal(size=(n_adapters, d_in, r)); B = rng.normal(size=(n_adapters, r, d_out)) * 0.1
scale = np.array([2.0, 1.0, 0.5])
X = rng.normal(size=(batch, d_in))
adapter_of = np.array([0, 2, 1, 0, -1, 2])          # -1: request for the plain base model

def batched_multi_lora(X, adapter_of):
    y = X @ W0                                        # one big shared matmul for the whole batch
    has = adapter_of >= 0
    idx = adapter_of[has]
    u = np.einsum("bi,bir->br", X[has], A[idx])       # gather each request's A (BGMV-style)
    y[has] += scale[idx, None] * np.einsum("br,bro->bo", u, B[idx])
    return y

def one_by_one(X, adapter_of):
    out = []
    for x, k in zip(X, adapter_of):
        W = W0 if k < 0 else W0 + scale[k] * A[k] @ B[k]   # as if each request had its own merged model
        out.append(x @ W)
    return np.array(out)

print("batched == per-request merged:", np.allclose(batched_multi_lora(X, adapter_of), one_by_one(X, adapter_of)))
flops_shared = 2 * batch * d_in * d_out
flops_lora = 2 * (adapter_of >= 0).sum() * r * (d_in + d_out)
print(f"base FLOPs {flops_shared}, adapter FLOPs {flops_lora} ({100 * flops_lora / flops_shared:.0f}% overhead in this toy;"
      f" with d=4096, r=16 it is {100 * 2 * 16 * 8192 / (2 * 4096 * 4096):.1f}%)")
```

## vLLM

```bash
vllm serve Qwen/Qwen3-8B \
  --enable-lora \
  --lora-modules support=./adapters/support legal=./adapters/legal \
  --max-loras 4 --max-lora-rank 64 --max-cpu-loras 32
# clients pick the adapter by model name:
curl localhost:8000/v1/chat/completions -H "Content-Type: application/json" \
  -d '{"model": "legal", "messages": [{"role": "user", "content": "Summarise clause 4."}]}'
```

```python
from vllm import LLM, SamplingParams
from vllm.lora.request import LoRARequest

llm = LLM(model="Qwen/Qwen3-8B", enable_lora=True, max_loras=4, max_lora_rank=64)
params = SamplingParams(temperature=0, max_tokens=256)
out = llm.generate(["Summarise clause 4."], params, lora_request=LoRARequest("legal", 1, "./adapters/legal"))
```

`max_loras` is how many adapters can be active in one batch on the GPU, `max_cpu_loras` the CPU-side cache, and
`max_lora_rank` must cover your largest adapter (pre-allocated buffers, so do not set it far higher than needed). Dynamic
loading of adapters at runtime is available behind a flag (`VLLM_ALLOW_RUNTIME_LORA_UPDATING`); check your version's docs.

Operational notes: version adapters with the base model hash they were trained on (an adapter is meaningless on a different
base); keep the chat template identical to training; canary new adapters on a slice of traffic; rollback is just routing
back to the previous adapter name.

## Exercise: route a batch

Given request adapter names and a registry `name -> index`, produce the `adapter_of` array (`-1` for `"base"` or unknown
names, which should fall back to the base) and print it with the count of requests per adapter index (sorted).

```python exercise id=route
registry = {"support": 0, "legal": 1, "sales": 2}
requests = ["legal", "base", "support", "legal", "marketing", "sales", "support"]
# TODO
print([], {})
```

```text expect id=route
[1, -1, 0, 1, -1, 2, 0] {-1: 2, 0: 2, 1: 2, 2: 1}
```

```python solution id=route
registry = {"support": 0, "legal": 1, "sales": 2}
requests = ["legal", "base", "support", "legal", "marketing", "sales", "support"]
adapter_of = [registry.get(r, -1) for r in requests]
counts = {}
for k in adapter_of:
    counts[k] = counts.get(k, 0) + 1
print(adapter_of, dict(sorted(counts.items())))
```

## Interview check

**Q: Merge or keep the adapter separate for serving?**
> Merge for a single high-traffic task: no overhead, standard serving stack. Keep separate when serving many adapters on one base, swapping frequently, A/B testing, or for instant rollback.

**Q: How does multi-LoRA batching work?**
> All requests share the base matmul xW₀ in one batched kernel; each request's low-rank term (xA_i)B_i is computed with gathered per-request adapter weights (Punica's BGMV/SGMV kernels). Adapters are cached in GPU memory and paged from CPU (S-LoRA), so thousands of adapters can share one base deployment.

**Q: What limits how many adapters you can serve?**
> GPU memory for active adapters and their pre-allocated buffers (max_loras × max_lora_rank), CPU memory for cached ones, the overhead of very high ranks, and the batching efficiency when a batch contains many distinct adapters.

**Q: An adapter trained on Llama-3.1-8B is loaded on Llama-3.1-8B-Instruct. Problem?**
> Yes. The adapter's deltas are relative to the exact base weights it was trained on; on a different checkpoint the result is unpredictable. Record and enforce the base model id and revision in adapter metadata.

**Q: How do you roll out a new adapter safely?**
> Run the regression suite offline, deploy it under a new name alongside the old one, route a small percentage of traffic (canary) with monitoring of task metrics, latency and safety signals, then ramp up; rollback by routing back.

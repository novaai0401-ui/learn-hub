---
title: Prompt tuning and prefix tuning
description: Soft prompts learned in embedding space, prefix tuning on every layer's keys and values, P-tuning, implemented on a frozen single-head attention layer.
minutes: 14
objectives:
  - Distinguish hard prompts, prompt tuning, prefix tuning and P-tuning
  - Train soft prefix vectors for a frozen attention layer
  - Explain the strengths and weaknesses of soft prompts
---

## Explain it like I'm 10

Normally a prompt is words a person writes. Prompt tuning instead learns a few "made-up words" that are not in any dictionary: lists of numbers that the model reads at the start of the input. Prefix tuning goes further and adds learned extras inside every attention layer. The model itself never changes.

Think of a secret password at the start of a phone call. The person answering is always the same, but hearing a certain password puts them in "customer support mode" and another password puts them in "poetry mode". Here, the passwords are learned by training, and they are not real words at all.

Tiny example: 20 made-up tokens, each a list of 4,096 numbers, is about 82,000 trainable numbers for a whole task, while the billions in the model stay frozen. Swap the 20 tokens to switch tasks.

Words to know:
- **Hard prompt**: a prompt made of real text written by a person.
- **Soft prompt**: learned vectors placed before the input, not tied to real words.
- **Embedding**: the list of numbers a model uses to represent a token.
- **Prompt tuning**: learning soft tokens at the input only.
- **Prefix tuning**: learning extra keys and values in every attention layer.
- **Keys and values**: the parts of attention that queries look up and read from.
- **P-tuning**: variants where a small network produces the soft prompts, or they are added at every layer.

## From hard prompts to soft prompts

A **hard prompt** is text: discrete tokens chosen by a human. A **soft prompt** is a set of `n` learned vectors
in embedding space, prepended to the input embeddings; they need not correspond to any real token.

| Method | What is learned | Where |
|---|---|---|
| **Prompt tuning** (Lester et al., 2021) | `n × d` input embeddings | input layer only |
| **Prefix tuning** (Li and Liang, 2021) | `n` key and value vectors per layer (often via a small reparameterisation MLP) | every attention layer |
| **P-tuning v1/v2** (Liu et al.) | continuous prompts produced by a small encoder (v1); deep prompts on every layer (v2) | input (v1), every layer (v2) |

Prompt tuning's headline finding: the gap to full fine-tuning **closes as models get larger** (around 10B parameters
and up in the T5 experiments) and is large for small models. Benefits: tiny (`n · d` parameters, for example 20 × 4096
= 82k), one frozen model serves many tasks by swapping prompts in the batch. Costs: soft tokens consume context length,
training can be unstable and slow to converge, and quality usually trails LoRA on mid-size models.

## Prefix tuning on a frozen attention layer

Single-head attention with frozen projections. The prefix adds `n` extra key and value vectors that every query can
attend to; we learn them so the layer's output for a fixed input moves toward a target. Gradients are taken by finite
differences, which is fine for 16 parameters (real implementations use autograd).

```python run
import numpy as np
rng = np.random.default_rng(0)
d, T, n_prefix = 4, 3, 2
Wq, Wk, Wv = (rng.normal(0, 0.5, (d, d)) for _ in range(3))     # frozen
X = rng.normal(size=(T, d))                                     # a fixed input sequence
target = rng.normal(size=(T, d))                                # desired outputs (the "task")

def attend(X, prefix_k, prefix_v):
    q, k, v = X @ Wq, X @ Wk, X @ Wv
    K = np.vstack([prefix_k, k]); Vv = np.vstack([prefix_v, v])
    s = q @ K.T / np.sqrt(d)
    causal = np.hstack([np.zeros((T, n_prefix)), np.triu(np.full((T, T), -1e9), 1)])  # prefix always visible
    a = np.exp(s + causal - (s + causal).max(1, keepdims=True)); a /= a.sum(1, keepdims=True)
    return a @ Vv

def loss(theta):
    pk, pv = theta[:n_prefix * d].reshape(n_prefix, d), theta[n_prefix * d:].reshape(n_prefix, d)
    return float(np.mean((attend(X, pk, pv) - target) ** 2))

theta = np.zeros(2 * n_prefix * d)
print("trainable prefix params:", theta.size, " initial loss", round(loss(theta), 4))
for step in range(100):
    g = np.array([(loss(theta + e) - loss(theta - e)) / 2e-5 for e in np.eye(theta.size) * 1e-5])
    theta -= 1.0 * g
print("after prefix tuning:", round(loss(theta), 4))
```

The frozen layer's output moved toward the target purely through what the queries can now attend to. Notice that
a zero prefix is **not** a no-op: zero keys still receive attention weight and zero values dilute the output. Prefix
initialisation from real token activations helps stability.

## The real code (PEFT)

```python
from peft import PromptTuningConfig, PromptTuningInit, PrefixTuningConfig, get_peft_model

prompt_cfg = PromptTuningConfig(
    task_type="CAUSAL_LM",
    num_virtual_tokens=20,
    prompt_tuning_init=PromptTuningInit.TEXT,          # initialise from the embeddings of real text
    prompt_tuning_init_text="Classify the sentiment of this review:",
    tokenizer_name_or_path="Qwen/Qwen3-0.6B",
)
prefix_cfg = PrefixTuningConfig(task_type="CAUSAL_LM", num_virtual_tokens=20)
model = get_peft_model(base_model, prompt_cfg)        # or prefix_cfg
model.print_trainable_parameters()
```

## Exercise: parameter counts

Print the trainable parameters for prompt tuning with 20 virtual tokens and `d = 4096`, and for prefix tuning with
20 virtual tokens on 32 layers where each layer stores keys and values of size 1024 (no reparameterisation).

```python exercise id=soft-count
n, d, layers, kv = 20, 4096, 32, 1024
# TODO
print(0, 0)
```

```text expect id=soft-count
81920 1310720
```

```python solution id=soft-count
n, d, layers, kv = 20, 4096, 32, 1024
prompt = n * d
prefix = layers * n * 2 * kv
print(prompt, prefix)
```

## Interview check

**Q: Prompt tuning versus prefix tuning?**
> Prompt tuning learns n virtual token embeddings at the input only; prefix tuning learns n key/value vectors at every attention layer, giving more direct control of each layer and better results on smaller models, at more parameters.

**Q: Why does prompt tuning work better on larger models?**
> Large models are more steerable through context: a few learned vectors can select among the many behaviours they already have. Small models need weight changes. Lester et al. showed the gap to full fine-tuning nearly vanishes around 10B parameters for T5.

**Q: What are the downsides of soft prompts?**
> They use context length, can be slow and unstable to train and sensitive to initialisation, are not interpretable, and generally trail LoRA in quality at the 1B to 70B scale most teams use. They also cannot be merged into the weights.

**Q: What is an advantage of prompt tuning for serving?**
> The model weights are completely shared; each request just prepends its task's soft prompt, so you can batch requests for different tasks together trivially.

**Q: Is a soft prompt a sequence of real tokens?**
> No. It lives in continuous embedding space; mapping each vector to its nearest token embedding usually gives meaningless text. Methods that optimize discrete prompts (for example AutoPrompt, GCG) search over real tokens instead.

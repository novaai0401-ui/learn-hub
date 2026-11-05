---
title: transformers pipelines, Auto classes and generate
description: pipeline() for quick inference, AutoTokenizer and AutoModel for control, chat templates, and how generate() turns logits into text.
minutes: 16
objectives:
  - Load a model with Auto classes, dtype and device_map
  - Apply a chat template and call generate with sampling parameters
  - Explain greedy, temperature, top-k and top-p decoding
---

## Explain it like I'm 10

**What it is for:** Hugging Face is like a giant public library of AI models that other people trained. The
`transformers` library lets you borrow one and use it in a few lines.

**Analogy:** `pipeline()` is a vending machine: press "summarize", put text in, get a summary out, and never see the
machinery. The **Auto classes** are the workshop behind it, where you pick the exact parts. The **tokenizer** chops
text into small pieces called **tokens** (often parts of words), and turns each piece into a number, because models
only understand numbers.

A language model answers one question again and again: "what token comes next?" It gives a score for every possible
next token (**logits**). **Decoding** is how you pick one: always the top score (**greedy**), or a weighted dice roll
(**sampling**). **Temperature** is how wild the dice are.

**Tiny example:** after "The cat sat on the", the scores might favour "mat" most and "moon" a little. Greedy always
picks "mat"; sampling sometimes picks "moon".

## The real API (transformers v5)

```python
from transformers import pipeline, AutoTokenizer, AutoModelForCausalLM
import torch

clf = pipeline("sentiment-analysis", model="distilbert/distilbert-base-uncased-finetuned-sst-2-english")
print(clf("I love this library"))      # [{'label': 'POSITIVE', 'score': 0.99...}]

model_id = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(model_id)
model = AutoModelForCausalLM.from_pretrained(model_id, dtype=torch.bfloat16, device_map="auto")

messages = [{"role": "system", "content": "You are concise."},
            {"role": "user", "content": "Name three uses of PyTorch."}]
inputs = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt",
                                 return_dict=True).to(model.device)
out = model.generate(**inputs, max_new_tokens=100, do_sample=True, temperature=0.7, top_p=0.9)
print(tok.decode(out[0, inputs["input_ids"].shape[1]:], skip_special_tokens=True))
```

* **v5 changes worth knowing**: PyTorch is the only backend (TensorFlow and Flax support were removed); the
  `torch_dtype=` argument is now `dtype=`; tokenizers default to the fast Rust implementation; and v5 leans on
  interoperability with serving engines (vLLM, SGLang) and `transformers serve`, an OpenAI-compatible server.
* `device_map="auto"` (via `accelerate`) places layers across GPUs, then CPU, then disk.
* **Chat templates** are Jinja templates stored with the tokenizer. Each model family formats roles differently, and
  hand-writing the prompt format is a classic source of silent quality loss.
* Slice off the prompt tokens before decoding, or you print the prompt back.

## Runnable: decoding strategies from logits

```python run
import numpy as np

vocab = ["mat", "sofa", "moon", "roof", "dog"]
logits = np.array([3.0, 2.0, 0.5, 1.5, -1.0])

def softmax(z):
    e = np.exp(z - z.max()); return e / e.sum()

def probs(logits, temperature=1.0, top_k=None, top_p=None):
    z = logits / temperature
    if top_k is not None:
        cutoff = np.sort(z)[-top_k]
        z = np.where(z >= cutoff, z, -np.inf)
    p = softmax(z)
    if top_p is not None:
        order = np.argsort(-p); cum = np.cumsum(p[order])
        keep = order[: int(np.searchsorted(cum, top_p) + 1)]   # smallest set with mass >= top_p
        mask = np.zeros_like(p, dtype=bool); mask[keep] = True
        p = np.where(mask, p, 0); p = p / p.sum()
    return p

print("greedy:", vocab[int(np.argmax(logits))])
for kw in [{}, {"temperature": 0.5}, {"temperature": 2.0}, {"top_k": 2}, {"top_p": 0.8}]:
    print(kw, np.round(probs(logits, **kw), 3).tolist())

rng = np.random.default_rng(0)
p = probs(logits, temperature=0.7, top_p=0.9)
print("samples:", [vocab[i] for i in rng.choice(len(vocab), size=8, p=p)])
```

Lower temperature sharpens the distribution; higher flattens it. Top-k keeps a fixed number of candidates; top-p
(nucleus) keeps the smallest set whose total probability reaches p, so it adapts to how confident the model is.

## Exercise: min-p sampling

Min-p keeps tokens whose probability is at least `min_p * max_prob`, then renormalizes. Implement `min_p_filter(p,
min_p)` and print the filtered distribution rounded to 3 places for `min_p=0.2` on the probabilities below.

```python exercise id=minp
import numpy as np

p = np.array([0.5, 0.25, 0.15, 0.07, 0.03])

def min_p_filter(p, min_p):
    # TODO
    return p

print(np.round(min_p_filter(p, 0.2), 3).tolist())
```

```text expect id=minp
[0.556, 0.278, 0.167, 0.0, 0.0]
```

```python solution id=minp
import numpy as np

p = np.array([0.5, 0.25, 0.15, 0.07, 0.03])

def min_p_filter(p, min_p):
    keep = p >= min_p * p.max()
    q = np.where(keep, p, 0.0)
    return q / q.sum()

print(np.round(min_p_filter(p, 0.2), 3).tolist())
```

By hand: the cutoff is 0.2 * 0.5 = 0.1, so 0.5, 0.25 and 0.15 survive (sum 0.9), giving 0.556, 0.278 and 0.167.

## The KV cache inside generate()

**Explain it like I'm 10:** when you read a story aloud and add one word at a time, you do not re-read the whole story
before every new word. You keep notes on what you have read so far. The **KV cache** is those notes: for every token
already processed, each attention layer keeps its **keys** and **values** (the numbers attention looks up), so the next
token only computes its own and looks back at the saved ones.

```python
out = model.generate(**inputs, max_new_tokens=100)                     # use_cache=True is the default
out = model.generate(**inputs, max_new_tokens=100, cache_implementation="static")   # pre-allocated: compile-friendly
from transformers import DynamicCache
past = DynamicCache()                                                  # the default: grows each step
out = model(**inputs, past_key_values=past, use_cache=True)            # manual step-by-step decoding
```

* Without a cache, step t recomputes attention inputs for all t tokens, so generating n tokens costs O(n^2) work for
  the keys and values alone; with it, each step does O(1) new projections and one look-back.
* The cache costs memory: `2 * layers * kv_heads * head_dim * seq_len * bytes` per sequence (worked through in the
  llama.cpp lesson). Long contexts and big batches are limited by the KV cache, not the weights. Grouped-query attention
  (fewer KV heads) and KV quantization exist to shrink it; vLLM's paged attention stores it in blocks to avoid waste.
* `DynamicCache` grows as you go; `StaticCache` (`cache_implementation="static"`) pre-allocates a maximum length, which
  keeps shapes fixed for `torch.compile`; an offloaded cache moves layers to CPU. Caching is for inference: training
  sets `use_cache=False`.

The exercise checks the defining property: cached decoding gives the same attention output as recomputing everything.

### Exercise: a one-layer KV cache

`attend(q, K, V)` is single-head attention for one query over all keys so far. `full(xs)` recomputes K and V from every
token at each step; write `cached(xs)` that appends one key row and one value row per step instead. Print whether both
give the same outputs, and how many key/value projections each performs for 5 tokens.

```python exercise id=kvcache
import numpy as np
rng = np.random.default_rng(0)
d = 4
Wq, Wk, Wv = (rng.normal(size=(d, d)) for _ in range(3))
xs = rng.normal(size=(5, d))

def attend(q, K, V):
    s = K @ q / np.sqrt(d); p = np.exp(s - s.max()); p /= p.sum()
    return p @ V

def full(xs):
    outs, proj = [], 0
    for t in range(len(xs)):
        K = xs[: t + 1] @ Wk; V = xs[: t + 1] @ Wv; proj += t + 1
        outs.append(attend(xs[t] @ Wq, K, V))
    return np.array(outs), proj

def cached(xs):
    outs, proj = [], 0
    # TODO: keep K and V growing by one row per step
    return np.array(outs), proj

a, pa = full(xs); b, pb = cached(xs)
print(a.shape == b.shape and np.allclose(a, b), pa, pb)
```

```text expect id=kvcache
True 15 5
```

```python solution id=kvcache
import numpy as np
rng = np.random.default_rng(0)
d = 4
Wq, Wk, Wv = (rng.normal(size=(d, d)) for _ in range(3))
xs = rng.normal(size=(5, d))

def attend(q, K, V):
    s = K @ q / np.sqrt(d); p = np.exp(s - s.max()); p /= p.sum()
    return p @ V

def full(xs):
    outs, proj = [], 0
    for t in range(len(xs)):
        K = xs[: t + 1] @ Wk; V = xs[: t + 1] @ Wv; proj += t + 1
        outs.append(attend(xs[t] @ Wq, K, V))
    return np.array(outs), proj

def cached(xs):
    outs, proj = [], 0
    K = np.zeros((0, d)); V = np.zeros((0, d))
    for t in range(len(xs)):
        K = np.vstack([K, xs[t] @ Wk]); V = np.vstack([V, xs[t] @ Wv]); proj += 1
        outs.append(attend(xs[t] @ Wq, K, V))
    return np.array(outs), proj

a, pa = full(xs); b, pb = cached(xs)
print(a.shape == b.shape and np.allclose(a, b), pa, pb)
```

By hand: without a cache, 1 + 2 + 3 + 4 + 5 = 15 key/value projections; with it, one per token, 5. For n tokens that
is n(n+1)/2 against n.

## Interview check

**Q: What is the KV cache and what does it cost?**
> Each attention layer stores the keys and values of tokens already processed, so each new token computes only its own projections and attends to the saved ones, instead of recomputing the whole prefix. It is on by default in `generate()`. The cost is memory, `2 * layers * kv_heads * head_dim * seq_len * bytes` per sequence, which limits batch size and context length; GQA, KV quantization and paged attention reduce it, and `StaticCache` keeps shapes fixed for `torch.compile`. (Use `pipeline` for quick task inference and Auto classes when you need this level of control.)

**Q: Why use `apply_chat_template` instead of building the prompt string yourself?**
> Each model was trained with specific role markers and special tokens. The template stored with the tokenizer reproduces them exactly, including the generation prompt. A wrong format still produces text, but quality drops silently.

**Q: Temperature 0 versus greedy?**
> They are the same idea: always take the highest-probability token. In transformers, greedy is `do_sample=False`; temperature 0 is not valid with sampling there. Many APIs accept temperature 0 and treat it as greedy, though batching and floating point can still make outputs non-deterministic.

**Q: Top-k versus top-p?**
> Top-k keeps a fixed number of tokens regardless of confidence. Top-p keeps the smallest set with cumulative probability p, so it keeps few tokens when the model is sure and many when it is not. Min-p, a newer option, keeps tokens above a fraction of the top probability.

**Q: What did transformers v5 change?**
> It became PyTorch-only, renamed `torch_dtype` to `dtype`, made fast tokenizers the default, simplified model definitions, and focused on being the reference model definition that serving engines like vLLM and SGLang and local tools like llama.cpp and MLX build on.

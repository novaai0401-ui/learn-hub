---
title: Continuous batching and PagedAttention
description: Simulate static vs continuous batching and measure throughput, then implement a paged KV-cache block allocator and compare its waste with contiguous pre-allocation.
minutes: 18
objectives:
  - Explain static vs dynamic vs continuous (in-flight) batching
  - Simulate continuous batching and compare GPU step counts
  - Implement a block-table KV allocator and measure fragmentation, sharing and preemption
---

## Explain it like I'm 10

A model server gets many requests at random times, some short, some long. Serving many at once is nearly free, so the question is how to group them.

**Static batching** waits for a group, then runs until the longest one finishes, like a bus that will not leave until the last passenger arrives at their stop, while new passengers wait outside. **Continuous batching** lets passengers get off and on at every stop, so seats stay full.

The other problem is memory for each request's KV cache. Old servers reserved one big contiguous space per request, sized for the longest possible answer, wasting most of it. **PagedAttention** (from vLLM) splits memory into small fixed blocks of 16 tokens and hands them out as needed, like a library lending out shelves one at a time. A small table remembers which blocks belong to which request. Requests with the same opening text can even share blocks.

Tiny example: a request of 40 tokens needs 3 blocks of 16 (48 slots), wasting only 8 slots instead of thousands.

Words to know:
- **Continuous batching**: re-forming the batch at every generation step.
- **Block / block table**: a fixed-size chunk of KV memory / the map from a request's chunks to real memory.
- **Fragmentation**: memory reserved or left in gaps but not used.
- **Prefix caching**: reusing stored KV blocks for shared starting text.
- **Preemption**: pausing a request to free memory.
- **TTFT / TPOT**: time to first token / time per output token.

## The serving problem

Requests arrive at random times with different prompt and output lengths. Decode is memory-bound, so throughput
comes from **batching** many sequences into each forward step (module 08). The question is how to form batches.

* **Static batching**: wait for B requests, run until the **longest** finishes. Short requests sit idle in the
  batch, new ones wait outside.
* **Continuous batching** (Orca, 2022; iteration-level scheduling): the batch is re-formed **every step**. A
  finished sequence leaves immediately and a waiting one joins (its prefill is run, often chunked and mixed with
  decodes). GPU slots stay full.

```python run
import numpy as np
rng = np.random.default_rng(0)
out_lens = rng.integers(5, 60, 24).tolist()            # output tokens per request, all queued at t=0
B = 6
def static(lens):
    steps = 0
    for i in range(0, len(lens), B):
        steps += max(lens[i:i + B])                     # batch runs until its longest member is done
    return steps
def continuous(lens):
    queue, running, steps = list(lens), [], 0
    while queue or running:
        while queue and len(running) < B:
            running.append(queue.pop(0))                # fill free slots every step
        running = [r - 1 for r in running]; steps += 1
        running = [r for r in running if r > 0]         # finished sequences leave immediately
    return steps
s, c = static(out_lens), continuous(out_lens)
total = sum(out_lens)
print("tokens:", total, "| static steps:", s, "| continuous steps:", c)
print("slot utilisation static:", round(total / (s * B), 3), "| continuous:", round(total / (c * B), 3))
```

## PagedAttention (vLLM)

Before vLLM, servers reserved a **contiguous** KV region for each request's *maximum* length. Kwon et al. (2023)
measured only 20 to 40% of KV memory actually holding tokens: internal fragmentation (reserved but unused),
external fragmentation (gaps), and no sharing.

PagedAttention borrows virtual memory: the KV cache is split into fixed-size **blocks** (16 tokens by default in
vLLM). Each sequence has a **block table** mapping logical blocks to physical ones, allocated on demand. Waste is
at most one partly filled block per sequence. Blocks can be **shared** with reference counts (parallel sampling,
beam search, a common system prompt: prefix caching), with copy-on-write when a shared block is modified. When
memory runs out, the scheduler **preempts** a sequence (swap its blocks to CPU or recompute later).

```python run
import math
class BlockAllocator:
    def __init__(self, n_blocks, block_size):
        self.free = list(range(n_blocks)); self.bs = block_size; self.tables = {}; self.lens = {}; self.ref = {}
    def append_token(self, seq):
        n = self.lens.get(seq, 0)
        if n % self.bs == 0:                                  # current block full (or first token): allocate
            if not self.free:
                return False
            b = self.free.pop(0); self.tables.setdefault(seq, []).append(b); self.ref[b] = 1
        self.lens[seq] = n + 1
        return True
    def fork(self, parent, child):                            # share all blocks (prefix sharing)
        self.tables[child] = list(self.tables[parent]); self.lens[child] = self.lens[parent]
        for b in self.tables[child]:
            self.ref[b] += 1
    def release(self, seq):
        for b in self.tables.pop(seq):
            self.ref[b] -= 1
            if self.ref[b] == 0:
                self.free.append(b)
        self.lens.pop(seq)

alloc = BlockAllocator(n_blocks=64, block_size=16)
lengths = {"a": 40, "b": 100, "c": 7}
for s, n in lengths.items():
    for _ in range(n):
        alloc.append_token(s)
used = sum(len(t) for t in alloc.tables.values()) * 16
print("block tables:", {s: alloc.tables[s] for s in lengths})
print("paged: slots reserved", used, "for", sum(lengths.values()), "tokens ->", round(sum(lengths.values()) / used, 3), "utilised")
print("contiguous at max_len 2048:", round(sum(lengths.values()) / (2048 * 3), 3), "utilised")
alloc.fork("a", "a2")
print("after fork, free blocks:", len(alloc.free), "(no new blocks used)")
```

## Other serving techniques

* **Chunked prefill**: split long prompts into chunks interleaved with decode steps so one huge prompt does not
  stall everyone's token stream.
* **Prefix caching**: reuse KV blocks for shared prefixes (system prompts, few-shot examples, multi-turn chat);
  the server-side mechanism behind provider "prompt caching" discounts.
* **Disaggregated prefill/decode**: run compute-bound prefill and memory-bound decode on different GPU pools and
  ship the KV cache between them (DistServe, Mooncake, NVIDIA Dynamo, llm-d).
* **Metrics**: TTFT (time to first token), TPOT/ITL (time per output token), throughput (tokens/s), goodput
  (requests meeting SLOs). Batching raises throughput but also raises TPOT; it is a trade-off.

```text
# serving engines (static)
vllm serve meta-llama/Llama-3.1-8B-Instruct --max-model-len 16384 --gpu-memory-utilization 0.9 \
     --enable-prefix-caching --tensor-parallel-size 1
# also: SGLang (RadixAttention prefix tree), TensorRT-LLM, TGI, llama.cpp server, Ollama
# vLLM's V1 engine turns automatic prefix caching on by default; the flag makes it explicit
# (--no-enable-prefix-caching turns it off). Check `vllm serve --help` for your release.
```

## Exercise: blocks needed

With block size 16, compute how many blocks each sequence of the given lengths needs, the total, and the wasted
token slots (allocated minus used). Print as `blocks total waste`.

```python exercise id=blocks
import math
lens = [1, 16, 17, 100, 250]
# TODO
blocks = []
print(blocks, sum(blocks), 0)
```

```text expect id=blocks
[1, 1, 2, 7, 16] 27 48
```

```python solution id=blocks
import math
lens = [1, 16, 17, 100, 250]
blocks = [math.ceil(n / 16) for n in lens]
print(blocks, sum(blocks), sum(blocks) * 16 - sum(lens))
```

## Exercise: max concurrency

A GPU has 24 GiB left for KV cache after weights. The model uses 128 KiB of KV per token (Llama 3 8B, bf16).
Requests average 1,500 prompt + 500 output tokens. With paged allocation (block 16, about half a block wasted per
sequence), print how many concurrent sequences fit (int) and how many would fit with contiguous reservation at a
max length of 8,192.

```python exercise id=concurrency
kv_gib, per_tok_kib = 24, 128
# TODO
print(0, 0)
```

```text expect id=concurrency
97 24
```

```python solution id=concurrency
kv_gib, per_tok_kib = 24, 128
budget_tokens = kv_gib * 1024 * 1024 // per_tok_kib
paged = int(budget_tokens // (2000 + 8))
contiguous = int(budget_tokens // 8192)
print(paged, contiguous)
```

## Interview check

**Q: What is continuous batching?**
> Scheduling at the granularity of one decode iteration: after every step, finished sequences leave the batch and queued ones join, so the GPU never waits for the longest sequence in a static batch. It raises throughput several-fold under mixed lengths.

**Q: What problem does PagedAttention solve?**
> KV-cache fragmentation and over-reservation. Storing the cache in fixed-size blocks mapped through per-sequence block tables wastes at most part of one block per sequence, allows on-demand growth, and enables block sharing with copy-on-write for common prefixes and parallel samples.

**Q: What are TTFT and TPOT, and what drives each?**
> Time to first token is dominated by queueing plus prefill (prompt length, compute). Time per output token is dominated by decode (model bytes and KV read per step, batch size). Users feel TTFT as responsiveness and TPOT as streaming speed.

**Q: How does prompt caching work on the server?**
> KV blocks for a previously seen prefix (identified by hashing token blocks) are kept and reused, so a new request sharing that prefix skips its prefill. Providers expose it as cheaper cached input tokens; it requires the prefix to match exactly, token for token.

**Q: Why disaggregate prefill and decode?**
> They have opposite bottlenecks (compute vs bandwidth) and interfere when co-located: a big prefill stalls decodes and raises TPOT. Separate pools can be sized and parallelised independently, at the cost of transferring KV caches between them.

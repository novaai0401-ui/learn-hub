---
title: Rapid-fire drill and grill-me mock round
description: Forty one-line rapid-fire questions across the stack, then a mock interview that drills into one topic with escalating follow-ups.
minutes: 20
objectives:
  - Answer short factual questions without hesitation
  - Survive four levels of follow-up on one topic
  - Recognize the traps interviewers set
---

## Explain it like I'm 10

**What it is for:** speed and depth. Rapid-fire is like times tables: quick answers you should not have to think
about. The **grill-me round** is like a friend who keeps asking "but why?" after every answer, until you reach the
bottom of what you know.

**Tiny example:** "What does `fit` return?" "Self." That is rapid-fire. "Why?" "So calls can be chained." "What
relies on that?" ... That is grilling.

## Rapid fire

| Question | Answer |
|---|---|
| What does `fit` return? | `self` |
| Learned attributes end with? | an underscore |
| `fit_transform` on test data? | never; `transform` only |
| Default CV splitter for a classifier with `cv=5`? | `StratifiedKFold` |
| Scaler for sparse input? | `MaxAbsScaler` or `StandardScaler(with_mean=False)` |
| `curve_fit` returns? | parameters and their covariance |
| Paired test for two models' correctness on the same items? | McNemar |
| CSR is fast for? | row slicing and matrix-vector products |
| Headless matplotlib backend? | Agg |
| Free a figure in a server? | `plt.close(fig)` |
| `torch.from_numpy` copies? | no, shares memory |
| `.to(device)` on a tensor is in place? | no; on a module, yes |
| Why `.item()` is slow in a loop? | forces a GPU sync |
| Gradients by default? | accumulate |
| `model.eval()` disables gradients? | no |
| Safe `torch.load` default since 2.6? | `weights_only=True` |
| Cause of graph breaks? | untraceable Python (print, data-dependent control flow) |
| Needs GradScaler: bf16 or fp16? | fp16 |
| `print` inside `jax.jit`? | runs once at trace time |
| Reusing a JAX PRNG key gives? | identical random numbers |
| transformers v5 backends? | PyTorch only |
| Pad side for batched generation? | left |
| BPE unknown tokens in byte-level BPE? | none |
| `datasets` storage format? | Apache Arrow, memory-mapped |
| LoRA's B initialized to? | zeros |
| Why safetensors? | no code execution, memory-mappable |
| Offline Hub mode variable? | `HF_HUB_OFFLINE=1` |
| Ollama default port? | 11434 |
| Ollama stream format? | NDJSON |
| Q8_0 bits per weight? | about 8.5 |
| Anthropic stop reason for tools? | `tool_use` |
| How tool results are sent back? | `tool_result` blocks in a user turn with `tool_use_id` |
| OpenAI structured parse helper? | `client.responses.parse(text_format=Model)` |
| Partial tool JSON event (Anthropic)? | `input_json_delta` |
| Constrained decoding needs? | access to logits |
| Cosine equals dot product when? | vectors are unit length |
| MLflow registry pointers? | aliases such as `@champion` |
| Gradio 6 chat history format? | messages only, content as blocks |
| Streamlit shared model object? | `st.cache_resource` |
| AI SDK messages are rendered from? | `message.parts` |

## Runnable: drill yourself

```python run
import random
random.seed(1)
cards = {
    "Gradio streaming handlers yield...": "the accumulated text",
    "Streamlit reruns the script on...": "every interaction",
    "Chainlit per-conversation state": "cl.user_session",
    "AI SDK 7 server response helper": "createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })",
    "Vector ingestion should be...": "idempotent with deterministic ids",
}
for q in random.sample(sorted(cards), 3):
    print(f"Q: {q}\nA: {cards[q]}\n")
```

## Grill-me round: "Your Streamlit RAG app is slow and sometimes shows the wrong user's documents."

**Level 1. Where do you look first?**
> Two separate bugs. For slowness, check for work redone on each rerun (loading the embedding model or reconnecting to the vector store without `st.cache_resource`) and profile the retrieval and LLM calls. For the data mix-up, look for per-user data stored in something shared: a module global, or a `cache_resource` or `cache_data` function whose cache key lacks the user id.

**Level 2. You find `@st.cache_data def search(query)`. Why is that the leak?**
> The cache key is only the query. User A's results for "my invoices" are returned to user B asking the same query. Include the tenant or user id in the arguments, or do not cache per-user results globally; keep them in `st.session_state`.

**Level 3. You add `user_id` to the key. What else can still leak?**
> The vector query itself: if the filter by tenant is optional, a missing filter returns everyone's chunks. Enforce the tenant filter in a data-access layer, not in the UI, and test it. Also check logs and traces for sensitive content, and the LLM provider's data retention settings.

**Level 4. How would you prove the fix?**
> An automated test that runs two sessions with different users and identical queries and asserts disjoint results; a retrieval layer that refuses queries without a tenant; monitoring that samples retrieved document ids against the requesting tenant. Then a post-incident review: which users were affected and whether to notify them.

**Trap to avoid:** answering only "use session_state". The senior answer finds the cache-key bug, the missing tenant
filter, and the process for proving and preventing it.

## Exercise: spot the shared-state bugs

Each snippet is described by `(decorator, keyed_by_user, holds_user_data)`. A snippet is a leak when it holds user
data and is shared across users without being keyed by user. `session_state` is never shared; `global` and
`cache_resource` are always shared regardless of arguments; `cache_data` is shared unless keyed by user. Print the
names of the leaking snippets, sorted.

```python exercise id=leaks
def leaks(snippets):
    # TODO
    return []

snippets = {
    "search_cache": ("cache_data", False, True),
    "search_cache_fixed": ("cache_data", True, True),
    "client": ("cache_resource", False, False),
    "history_global": ("global", False, True),
    "history_state": ("session_state", False, True),
    "user_index": ("cache_resource", True, True),
}
print(leaks(snippets))
```

```text expect id=leaks
['history_global', 'search_cache', 'user_index']
```

```python solution id=leaks
def leaks(snippets):
    out = []
    for name, (kind, keyed, user_data) in snippets.items():
        if not user_data or kind == "session_state":
            continue
        if kind in ("global", "cache_resource") or (kind == "cache_data" and not keyed):
            out.append(name)
    return sorted(out)

snippets = {
    "search_cache": ("cache_data", False, True),
    "search_cache_fixed": ("cache_data", True, True),
    "client": ("cache_resource", False, False),
    "history_global": ("global", False, True),
    "history_state": ("session_state", False, True),
    "user_index": ("cache_resource", True, True),
}
print(leaks(snippets))
```

`user_index` is the subtle one. Even keyed by user, a `cache_resource` object is shared and mutable, so one user's
mutation can be seen by another, and a per-user cache of resources grows without limit. Per-user data does not belong
in `cache_resource`.

## Interview check

**Q: What is the fastest way to lose credibility in a rapid-fire round?**
> Guessing confidently. "I believe it is X; I would confirm in the docs" is fine. Inventing a parameter name is not.

**Q: An interviewer keeps asking "why?". What are they testing?**
> Whether your knowledge reaches mechanisms (the rerun model, cache keys, graph capture, the chain rule) or stops at API names. Answer each level with the mechanism and one consequence.

**Q: How do you recover from a wrong answer mid-interview?**
> Correct yourself explicitly as soon as you notice: "Earlier I said X; actually it is Y because Z." That signals the self-checking interviewers want in senior engineers.

**Q: How do you handle a question about a library version you have not used?**
> Say what you know about the previous version, what you know changed, and how you would check (the migration guide, the changelog). For example, Gradio 6 removed the tuples chat format, AI SDK 6 made `convertToModelMessages` async, and AI SDK 7 renamed `stepCountIs` to `isStepCount` and `system` to `instructions`.

**Q: What should every debugging answer include?**
> A hypothesis, how you would confirm it with evidence (logs, a minimal repro, a test), the fix, and how you prevent regressions.

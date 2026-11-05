---
title: The top 20 questions, answered in depth
description: The twenty questions interviewers most often ask about the Python AI stack and AI UIs, with model answers and the follow-ups that come next.
minutes: 25
objectives:
  - Answer each question in under two minutes with a concrete example
  - Anticipate the follow-up question
  - Tie answers to production trade-offs
---

## Explain it like I'm 10

**What it is for:** practising the questions you will most likely be asked, so the answers come out clearly under
pressure.

**Analogy:** practising penalty kicks before a match. You already know how to kick; practice makes it automatic when
people are watching. Each question below has a **model answer** (a good kick) and a **follow-up** (the goalkeeper's
next move), because interviewers rarely stop at the first answer.

**How to use it:** read the question, answer aloud, then compare. Run the check at the end to test yourself.

## The questions

**1. Walk me through the Python AI stack you would use for a RAG chatbot.**
> Pydantic models for every boundary (request, tool inputs, the answer with citations); an embedding model and a vector store client (pgvector if we already run Postgres, otherwise Qdrant); the Anthropic or OpenAI SDK with streaming and retries; FastAPI for the API; tracing and evals in MLflow or W&B Weave; a Next.js front end with the Vercel AI SDK, or Streamlit for an internal tool; uv for a locked environment.
> *Follow-up: what fails first in production?* Retrieval quality and context limits, then rate limits and latency.

**2. How do you get reliable structured output from an LLM?**
> Narrow Pydantic schema with descriptions and `Literal`s; native structured outputs or a forced tool call; validate with `model_validate_json`; bounded retries that feed back the validation errors (instructor); constrained decoding (outlines, vLLM, Ollama `format`) for self-hosted models. Semantic validators for business rules, and evals because shape is not truth.

**3. Explain fit, transform and predict, and why the constructor does no work.**
> `fit` learns state (attributes ending in `_`) and returns self; `transform` applies it; `predict` outputs labels. `__init__` only stores hyperparameters so `get_params`, `set_params` and `clone` can rebuild estimators for grid search and cross-validation.

**4. What is data leakage and how do pipelines prevent it?**
> Information from the evaluation data influencing training: scaling on the full dataset, target-derived features, duplicate rows across splits, future data in time series. A Pipeline is cloned and fitted per fold, so preprocessing only sees training folds. Splitting by group or time handles the rest.

**5. How does autograd work?**
> Every operation on tensors with `requires_grad` records a node with a backward function in a dynamic graph. `backward()` walks the graph in reverse topological order, applying the chain rule and accumulating into `.grad` of leaves. Accumulation is why you zero gradients each step.

**6. Write the PyTorch training loop and explain each line.**
> `model.train()`; for each batch, move to device, forward, loss, `zero_grad`, `backward`, clip, `step`, scheduler; then `model.eval()` and `torch.no_grad()` for validation; checkpoint model, optimizer, scheduler and RNG state. *Follow-up: what does `eval()` change?* Dropout and batch norm behaviour, not gradient tracking.

**7. What does `torch.compile` do, and what are graph breaks?**
> Dynamo captures Python bytecode into FX graphs guarded on shapes and types, AOTAutograd traces backward, Inductor generates fused Triton or C++ kernels. A graph break is code Dynamo cannot trace; it splits the graph and runs that code eagerly. New shapes trigger recompiles.

**8. bf16 or fp16, and why does fp16 need a GradScaler?**
> bf16 keeps fp32's exponent range, so gradients rarely underflow. fp16's small range makes small gradients flush to zero, so the scaler multiplies the loss before backward and unscales before the step, skipping steps with infs.

**9. JAX versus PyTorch?**
> JAX: pure functions with `jit`, `grad`, `vmap` and sharding, explicit PRNG keys, strong on TPUs and at large scale. PyTorch: eager, object-oriented, the default for open models and Hugging Face. Choose by team, hardware and ecosystem.

**10. How does a tokenizer affect cost and behaviour?**
> Prices, latency and context limits are in tokens; byte-level BPE never has unknown tokens but splits rare words and some languages into many tokens; letter-level tasks suffer; chat templates and special tokens must match training. Count with the model's tokenizer.

**11. Explain LoRA and QLoRA with numbers.**
> Freeze W, learn B (d by r) and A (r by d), add `(alpha/r) B A x`, with B initialised to zero. A 4096 by 4096 matrix at r=16 trains 131k instead of 16.8M parameters. QLoRA keeps the base in 4-bit NF4 and trains bf16 adapters, fitting 7B to 13B models on one 24 GB GPU.

**12. Why safetensors, and why pin revisions?**
> Pickles execute code when loaded; safetensors is a JSON header plus raw bytes, safe and memory-mappable. `main` can change under you, so pin commit hashes for reproducibility, and avoid `trust_remote_code` unless pinned and reviewed.

**13. Ollama, llama.cpp or vLLM?**
> llama.cpp is the engine for GGUF models on CPUs and consumer GPUs; Ollama wraps it with model management and an API for local and small-team use; vLLM and SGLang serve many concurrent users with continuous batching and paged attention.

**14. Explain quantization and how you would pick a level.**
> Block-wise integers plus per-block scales; fewer bits save memory and bandwidth at some quality cost. Pick by memory budget (weights plus KV cache), then verify with a task eval against fp16. Q4_K_M is the usual local default, Q8_0 nearly lossless.

**15. Walk through a tool-use loop with the Anthropic SDK.**
> Send tools; on `stop_reason == "tool_use"` append the assistant content unchanged, run each `tool_use` block, reply with `tool_result` blocks matching `tool_use_id` (with `is_error` on failure), repeat until `end_turn` with a turn cap. Validate tool inputs with Pydantic before executing anything.

**16. How do you stream an LLM response to a browser?**
> Server: provider stream to SSE (`text/event-stream`, no buffering, abort on disconnect). Client: parse events, accumulate deltas into message parts, throttle rendering, sanitize markdown. The AI SDK does this with `streamText` and `useChat`; FastAPI can emit the same protocol.

**17. Gradio, Streamlit, Chainlit or a custom React app?**
> Gradio for model demos and Spaces; Streamlit for data apps with a chat panel; Chainlit for chat-first apps showing agent steps; React with the Vercel AI SDK for products. Know their models: Gradio's queue and `concurrency_limit`, Streamlit's rerun and caches, Chainlit's async hooks.

**18. What UX patterns make AI answers trustworthy?**
> Streaming with visible progress, claim-level citations validated against retrieved sources, coarse honest uncertainty states with actions, clear refusals and errors, stop and regenerate, feedback joined to traces, and confirmation for side effects.

**19. How do you compare two prompts or models statistically?**
> Same eval set, paired comparison: McNemar or a paired bootstrap confidence interval of the difference; correct for multiple comparisons; confirm on a held-out set. A 1 to 2 point gain on 200 questions is usually noise.

**20. How do you make an AI Python environment reproducible?**
> uv with a lockfile and `uv sync --locked` in CI, pinned PyTorch index for the right CUDA build, Docker with a CUDA runtime base image and the host driver, pinned model revisions, logged library versions in the tracker.

## Exercise: self-grade

Score yourself 0, 1 or 2 per question (0 = could not answer, 1 = partial, 2 = confident with the follow-up). Write
`plan(scores)` that returns the question numbers scoring 0 first, then 1, each group in ascending order, and the
readiness percentage (sum of scores over the maximum), rounded to 1 decimal.

```python exercise id=grade
def plan(scores):
    # TODO: return (list_of_questions_to_review, readiness_percent)
    return [], 0.0

scores = {1: 2, 2: 2, 3: 1, 4: 2, 5: 2, 6: 2, 7: 0, 8: 1, 9: 2, 10: 2,
          11: 1, 12: 2, 13: 2, 14: 0, 15: 2, 16: 2, 17: 2, 18: 1, 19: 0, 20: 2}
print(plan(scores))
```

```text expect id=grade
([7, 14, 19, 3, 8, 11, 18], 75.0)
```

```python solution id=grade
def plan(scores):
    review = sorted(q for q, s in scores.items() if s == 0) + sorted(q for q, s in scores.items() if s == 1)
    readiness = round(100 * sum(scores.values()) / (2 * len(scores)), 1)
    return review, readiness

scores = {1: 2, 2: 2, 3: 1, 4: 2, 5: 2, 6: 2, 7: 0, 8: 1, 9: 2, 10: 2,
          11: 1, 12: 2, 13: 2, 14: 0, 15: 2, 16: 2, 17: 2, 18: 1, 19: 0, 20: 2}
print(plan(scores))
```

By hand: thirteen 2s (26) plus four 1s (4) gives 30 of 40, which is 75.0%.

## Runnable: a random question drill

```python run
import random
random.seed(0)
questions = ["structured output", "leakage", "autograd", "torch.compile", "bf16 vs fp16", "LoRA numbers",
             "safetensors", "quantization", "tool loop", "streaming to browser", "Streamlit reruns", "citations"]
for q in random.sample(questions, 4):
    print("Explain:", q)
```

## Interview check

**Q: An interviewer asks a question you cannot answer. What do you do?**
> Say what you do know that is adjacent, reason aloud from first principles, and say how you would find out (docs, a quick experiment). Inventing an API is worse than admitting a gap.

**Q: How long should a first answer be?**
> About one to two minutes: the core idea, one concrete example or number, and one trade-off. Then stop and let the interviewer pick the follow-up.

**Q: How do you show seniority in a library question?**
> Connect the API to production consequences: memory, latency, cost, failure modes, security, reproducibility and team workflow. For example, `cache_resource` objects are shared across users, so they must be thread-safe and hold no per-user data.

**Q: How do you answer "which library would you choose"?**
> Name the constraints first (scale, team skills, hosting, data sensitivity, timeline), then the choice, then what would make you switch.

**Q: What is a good closing line for a design answer?**
> How you would measure success and roll it out safely: the eval set and metric, a staged rollout behind a flag, monitoring and the rollback plan.

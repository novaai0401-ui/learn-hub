# Independent audit: ai-libraries

Auditor pass on 2026-11-05. I read all 42 lessons in full, ran every Python run cell and compared its output with the
prose, hand-checked 20 expected outputs, verified versions and APIs against official pages, and reviewed the workbench.

## Final scores

| Area | Round 1 (before fills) | Round 2 (final) |
|---|---|---|
| Core | 26 Covered, 1 Partial, 0 Missing of 27 (96.3%) | 27/27 Covered (100%) |
| Senior | 13 Covered, 3 Partial, 1 Missing of 17 (76.5%) | 17/17 Covered (100%) |
| Top-20 | 19 Covered, 1 Partial of 20 (95.0%) | 20/20 Covered (100%) |
| Hands-on | 20 Covered, 0 Partial, 4 Missing of 24 (83.3%) | 24/24 Covered (100%) |

Two rounds. Round 1 added 4 items to the checklist and found 9 items below Covered. Round 2 graded them again after the
fills, and all were Covered.

Verify: `42 lessons, 52 exercises, 52 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Per-item grades (paths are content/ai-libraries/<module>/<lesson>, sections named)

Core:

| # | Item | Evidence | R1 | Final |
|---|---|---|---|---|
| 1 | Stack map, two currencies | 01/01 "The layers", "The two currencies" | C | C |
| 2 | uv, lockfiles, CUDA layers | 01/02 "uv in a handful of commands", "CUDA in three layers" | C | C |
| 3 | numpy broadcasting, views, dtypes | 01/03 "Broadcasting", "Views and copies"; new exercise bshape | C | C |
| 4 | Pydantic structured output and retry | 02/01 "The schema is the prompt", "Validation errors are feedback" | C | C |
| 5 | Tools, discriminated unions, validators | 02/02 all sections | C | C |
| 6 | Settings, SecretStr, versioning | 02/03 | C | C |
| 7 | Estimator contract | 03/01 "The contract" | C | C |
| 8 | Pipelines, ColumnTransformer, leakage | 03/02 | C | C |
| 9 | Model selection | 03/03 "Splitters", "Search over a pipeline", "Metrics" | C | C |
| 10 | Custom transformers, persistence | 03/04 | C | C |
| 11 | scipy.optimize | 04/01 | C | C |
| 12 | scipy.stats | 04/02; new exercise mcnemar | C | C |
| 13 | scipy.sparse | 04/03 | C | C |
| 14 | matplotlib | 04/04 (prose and cell fixed) | C | C |
| 15 | Tensors and devices | 05/01 | C | C |
| 16 | Autograd | 05/02 | C | C |
| 17 | nn.Module and the loop | 05/03 | C | C |
| 18 | Dataset/DataLoader | 05/04 | C | C |
| 19 | JAX jit/grad/vmap | 06/01 | C | C |
| 20 | transformers, generate, decoding | 07/01 | C | C |
| 21 | Tokenizers/BPE | 07/02; new exercise leftpad | C | C |
| 22 | datasets | 07/03 | C | C |
| 23 | Ollama | 08/01 | C | C |
| 24 | Anthropic/OpenAI SDKs, tool loop | 09/01; new exercise retry | C | C |
| 25 | Gradio 6 | 11/01 (history-format note added) | C | C |
| 26 | Streamlit | 11/02 | C | C |
| C27 | Native structured outputs (auditor addition) | 09/01 "Anthropic: the Messages API" (output_config.format, messages.parse), OpenAI section | P (parameter name missing) | C |

Senior:

| # | Item | Evidence | R1 | Final |
|---|---|---|---|---|
| 1 | torch.compile, AMP, checkpoints | 05/05; new exercise scaler | C | C |
| 2 | JAX PRNG, Optax | 06/02 | C | C |
| 3 | PEFT/LoRA/QLoRA | 07/04 | C | C |
| 4 | Hub, revisions, safetensors | 07/05 | C | C |
| 5 | llama.cpp, GGUF, quant | 08/02; new exercise q8 | C | C |
| 6 | Streaming SSE | 09/02; new exercise sse | C | C |
| 7 | instructor vs native vs outlines | 09/03 (outlines Generator added) | C | C |
| 8 | Vector DB clients | 10/01 | C | C |
| 9 | MLflow 3 and W&B | 10/02 (mlflow.genai.evaluate and scorers added) | C | C |
| 10 | Chainlit | 11/03 | C | C |
| 11 | Vercel AI SDK | 12/01 "Server: a Next.js route" rewritten for v7 with a v6-to-v7 table | P (v6 code, v7 current) | C |
| 12 | AI UX | 12/02 | C | C |
| 13 | Streaming UI engineering | 12/03 | C | C |
| 14 | Statistical comparison | 04/02, 13/01 | C | C |
| S15 | DDP/FSDP, no_sync (addition) | 05/03 "Gradient accumulation and multi-GPU training" | M | C |
| S16 | KV cache in generate (addition) | 07/01 "The KV cache inside generate()" | P (memory formula only, in 08/02) | C |
| S17 | Imbalance, calibration, thresholds (addition) | 03/03 "Imbalanced classes, calibration and thresholds" | P (one mention of CalibratedClassifierCV in 03/01) | C |

Top-20: questions 1-15 and 17-20 are Covered in 13/01 and their home lessons. Q16 (streaming to the browser) was
Partial in round 1 because the AI SDK helper it relied on (`toUIMessageStreamResponse`) is deprecated in v7. It is
Covered after the 12/01 and 13/02 updates.

Hands-on: tasks 1-20 are Covered with the exercise ids listed in the checklist. H21 (accum plus run cell), H22
(kvcache), H23 (prf plus run cell) and H24 (scaler) were Missing in round 1 and are Covered now.

## Fact corrections

1. **Anthropic structured outputs** (09/01): the lesson did not name the parameter. It now says `output_config.format`
   (stable, no beta header), that the `output_format` beta form is deprecated, and that `client.messages.parse(..., output_format=Model)` returns `.parsed_output`.
2. **Vercel AI SDK** (12/01, 13/02, 01/01): the lessons said v6 was current, but npm `ai` is at 7.0.x and needs Node 22 or newer.
   - The route now uses `instructions`, `isStepCount`, `onEnd` and `createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })`.
   - A rename table was added.
   - The `onFinish` persistence answer, the rapid-fire card and the objective were updated.
   - `generateObject`/`streamObject` are now hedged.
3. **Stack versions** (01/01): scikit-learn 1.7/1.8 is now 1.9; PyTorch 2.9+ is now 2.x (2.15 current); JAX 0.12.
4. **llama.cpp** (08/02): added the newer `llama cli` / `llama serve` front-end.
5. **Model ids**: `claude-sonnet-4-5` is now `claude-sonnet-5-5` everywhere. `gpt-5-mini`, which shuts down in December 2026 per OpenAI's deprecations page, is now `gpt-6-luna`. 09/01 now has a note that these ids are examples.
6. **fp16 underflow** (05/05): the prose said 3e-8 "underflows to 0", but the cell printed 5.96e-08, because 3e-8 rounds up to the smallest subnormal. The cell now uses 1e-8, and the prose states the threshold correctly.
7. **matplotlib** (04/04): the "starts overfitting after step 120" curve never overfit within 200 steps (the best step was 200). The penalty coefficient changed from 0.0004 to 0.004, so the best step is 120, and the prose now describes the U shape.
8. **Citations cell** (12/02): it printed "Shipping is free ." with a stray space. The space before a dropped marker is now removed.
9. **Grid search cell** (03/03): it printed `False True` with no explanation. It now prints the CV and test AUC (0.79, 0.82).
10. **PEFT** (07/04): the `print_trainable_parameters` comment said about 1.1M. For Qwen2.5-0.5B with r=16 on q/k/v/o it is about 2.2M, or 0.44%.
11. **Gradio 6** (11/01): noted that the ChatInterface docs and the migration guide disagree on the history content shape. `type=` is gone.
12. Added APIs that I verified:
    - outlines 1.x `Generator(model, output_type)`
    - MLflow `mlflow.genai.evaluate` with `Correctness` and `Guidelines` scorers
    - OpenAI `responses.parse(...).output_parsed`

Unverified, and left as is or hedged:
- AI SDK 7 tool-part state names (`input-streaming` and the others)
- whether `generateObject` is deprecated in v7
- OpenAI SDK 3.x `chat.completions.parse`
- Ollama's `/v1` endpoint (not on the fetched api.md page; widely documented elsewhere)
- `footer_links` in Gradio 6

## Expected outputs checked by hand (20)

route, drift, softmax, invoices, meanclf, ctcols, kfold, topwords, thresh, chi (Yates chi2 = 3.60, p = 0.0577), csr,
hist, mem, pow, params, collate, retain, minp, lora, fit. All were correct. New exercises (bshape, mcnemar, retry,
sse, leftpad, q8, scaler, accum, kvcache, prf) were also worked out by hand. Two of my own first drafts had wrong
expects (scaler and accum); I caught and fixed both before verifying.

## Run cells compared with prose

I ran every Python run cell in the track (across all 42 lessons, including the new ones) with a scratch extractor and compared each output with the claims around it. Mismatches 6 to 9 above were
fixed; the rest matched.

## Pyodide 0.27 compatibility (pydantic 2.9.2, scipy 1.14.1, scikit-learn 1.5.2, numpy 2.0.2)

I could not run Pyodide; this was reviewed by API availability and behaviour:
- Pydantic error types (`union_tag_invalid`, `less_than_equal`), the "Value error, " message prefix, and `SecretStr` kept by `model_dump()` all behave the same in 2.9.
- scipy `binomtest`, `bootstrap(random_state=)` and `chi2_contingency` exist in 1.14.
- scikit-learn `TunedThresholdClassifierCV` (static mention only), `zero_division` and `set_output` exist in 1.5.
- The mixin-first base order works in 1.5.
- Risk: lbfgs results in 03/01 and 03/03 could differ in the last digits across versions. The printed values are rounded or compared with thresholds; `best_params_` (C=10 vs C=1, CV AUC 0.7877 vs 0.7866) is the closest call.

## Workbench review (workbench/ai-lab/ai-libraries/)

- The default model is now `claude-sonnet-5-5`, marked as an example.
- Pins corrected to the actual PyPI latest: pydantic 2.14.3, scipy 1.18.1, scikit-learn 1.9.1. The earlier comment claimed PyPI pins but listed the local versions.
- The tool `input_schema` no longer exposes the internal `source` field to the model.
- `python triage.py` runs offline. Gradio and Streamlit were not launched, and nothing was pip-installed.

## "Explain it like I'm 10"

I reviewed all 42 openers. Each one uses a child-level analogy and defines its terms. I found none jargon-heavy enough
to rewrite. Each new section (DDP/FSDP, KV cache, imbalance) opens with its own child-level explanation.

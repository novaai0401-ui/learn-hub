---
title: Ollama
description: Running open-weight models locally with Ollama, its REST API and streaming NDJSON, Modelfiles, the OpenAI-compatible endpoint, and structured outputs.
minutes: 14
objectives:
  - Pull and run a model, and call /api/chat with streaming
  - Parse Ollama's newline-delimited JSON stream
  - Write a Modelfile and use the OpenAI-compatible endpoint
---

## Explain it like I'm 10

**What it is for:** running an AI chat model on your own computer instead of over the internet, so it is free per
message, works offline and keeps your data private.

**Analogy:** owning a coffee machine at home instead of buying from a café. You pick which beans (models) to buy,
and the machine (Ollama) handles grinding and brewing (loading the model and running it). Other programs ask the
machine for coffee by sending a message to a local address, a little like ringing a bell in the kitchen.

**Words:** an **open-weight model** is one whose trained numbers you can download (Llama, Qwen, Gemma, Mistral). An
**API** is a set of messages one program can send another. **Streaming** means getting the answer word by word as it
is made, instead of waiting for the whole thing.

**Tiny example:** `ollama run llama3.2 "Why is the sky blue?"` prints an answer typed out live.

## Commands and API

```bash
ollama pull qwen2.5:7b              # downloads a quantized GGUF build (tags pick size and quantization)
ollama run qwen2.5:7b "hello"
ollama list ; ollama ps             # installed models; loaded models and whether they sit on GPU or CPU
ollama serve                        # the server on http://localhost:11434 (the desktop app starts it for you)

curl http://localhost:11434/api/chat -d '{
  "model": "qwen2.5:7b",
  "messages": [{"role": "user", "content": "Name two rivers."}],
  "stream": true,
  "options": {"temperature": 0.2, "num_ctx": 8192},
  "keep_alive": "10m"
}'
```

The stream is **NDJSON**: one JSON object per line. Each has `message.content` with a piece of text; the last has
`"done": true` and timing counters (`eval_count`, `eval_duration` in nanoseconds, `prompt_eval_count`).

```python
import ollama                                         # pip install ollama
for chunk in ollama.chat(model="qwen2.5:7b", messages=[{"role": "user", "content": "hi"}], stream=True):
    print(chunk["message"]["content"], end="", flush=True)

# structured output: pass a JSON schema as `format`
from pydantic import BaseModel
class City(BaseModel):
    name: str
    country: str
r = ollama.chat(model="qwen2.5:7b", messages=[{"role": "user", "content": "Capital of Kenya?"}],
                format=City.model_json_schema(), options={"temperature": 0})
print(City.model_validate_json(r["message"]["content"]))

# OpenAI-compatible endpoint: reuse OpenAI SDK code against a local model
from openai import OpenAI
client = OpenAI(base_url="http://localhost:11434/v1", api_key="ollama")   # the key is ignored
```

A **Modelfile** packages a base model with parameters and a system prompt:

```text
FROM qwen2.5:7b
PARAMETER temperature 0.2
PARAMETER num_ctx 8192
SYSTEM You are a terse SQL assistant. Answer with SQL only.
```

```bash
ollama create sql-helper -f Modelfile && ollama run sql-helper
```

Production notes: `num_ctx` defaults to a small context in many builds, so long RAG prompts are silently truncated
unless you raise it. `keep_alive` controls how long a model stays in memory. `OLLAMA_NUM_PARALLEL` and
`OLLAMA_MAX_LOADED_MODELS` control concurrency. Ollama is excellent for development and single-user apps; for
high-throughput multi-user serving, use vLLM or SGLang (continuous batching, paged attention).

## Runnable: consume an NDJSON stream

```python run
import json

stream = b"""{"model":"qwen2.5:7b","message":{"role":"assistant","content":"The Nile"},"done":false}
{"model":"qwen2.5:7b","message":{"role":"assistant","content":" and the"},"done":false}
{"model":"qwen2.5:7b","message":{"role":"assistant","content":" Amazon."},"done":false}
{"model":"qwen2.5:7b","message":{"role":"assistant","content":""},"done":true,"done_reason":"stop","prompt_eval_count":26,"eval_count":9,"eval_duration":300000000}
"""

def chunks(raw):
    buf = b""
    for i in range(0, len(raw), 37):          # network delivers arbitrary byte slices, not whole lines
        buf += raw[i:i + 37]
        while b"\n" in buf:
            line, buf = buf.split(b"\n", 1)
            if line.strip():
                yield json.loads(line)

text, final = "", None
for c in chunks(stream):
    text += c["message"]["content"]
    if c["done"]:
        final = c
print(text)
print(final["done_reason"], final["eval_count"], "tokens at", round(final["eval_count"] / (final["eval_duration"] / 1e9), 1), "tok/s")
```

The important detail: bytes arrive in arbitrary slices, so you buffer until a newline before parsing.

## Exercise: tokens per second report

Given the final chunks of several runs, write `report(finals)` that returns a list of `(model, tokens_per_second)`
rounded to 1 decimal, sorted fastest first. `eval_duration` is in nanoseconds.

```python exercise id=tps
def report(finals):
    # TODO
    return []

finals = [
    {"model": "llama3.2:3b", "eval_count": 120, "eval_duration": 2_000_000_000},
    {"model": "qwen2.5:7b", "eval_count": 90, "eval_duration": 3_000_000_000},
    {"model": "gemma3:1b", "eval_count": 200, "eval_duration": 2_500_000_000},
]
print(report(finals))
```

```text expect id=tps
[('gemma3:1b', 80.0), ('llama3.2:3b', 60.0), ('qwen2.5:7b', 30.0)]
```

```python solution id=tps
def report(finals):
    rows = [(f["model"], round(f["eval_count"] / (f["eval_duration"] / 1e9), 1)) for f in finals]
    return sorted(rows, key=lambda r: -r[1])

finals = [
    {"model": "llama3.2:3b", "eval_count": 120, "eval_duration": 2_000_000_000},
    {"model": "qwen2.5:7b", "eval_count": 90, "eval_duration": 3_000_000_000},
    {"model": "gemma3:1b", "eval_count": 200, "eval_duration": 2_500_000_000},
]
print(report(finals))
```

## Interview check

**Q: Why would a team use Ollama?**
> Local development without API costs, offline or air-gapped use, data that must not leave the machine, and quick comparison of open models. It wraps llama.cpp with model management, a REST API, an OpenAI-compatible endpoint and GPU offload.

**Q: Ollama or vLLM for a production service with 200 concurrent users?**
> vLLM (or SGLang or TGI). They implement continuous batching and paged attention, giving far higher throughput under concurrency. Ollama targets single-user and small-team use, though it does support some parallel requests.

**Q: A RAG answer from a local model ignores most of the retrieved context. What do you check?**
> The context window setting (`num_ctx`). If the prompt is longer than it, the start is truncated silently. Also check the prompt token count in the response (`prompt_eval_count`) and the model's real context length.

**Q: How do you get JSON reliably from a local model?**
> Pass a JSON Schema in `format` (Ollama constrains decoding to it), set temperature to 0, and still validate with Pydantic. Constrained decoding guarantees the shape, not that the content is correct.

**Q: What does `keep_alive` trade off?**
> Memory against latency. A loaded model answers immediately, while loading a multi-gigabyte model can take seconds. Keep it loaded for interactive apps; unload it (`keep_alive: 0`) when memory is shared with other models.

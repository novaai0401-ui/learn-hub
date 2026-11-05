---
title: A map of the Python AI stack
description: Which library does which job, how they fit together, and why almost all of them meet at the numpy array and the JSON object.
minutes: 12
objectives:
  - Place each major AI library in a layer of the stack
  - Explain why numpy arrays and Pydantic models are the two shared currencies
  - Pick the right library for a task in one sentence
---

## Explain it like I'm 10

**What it is for:** building an AI app is like building a house. You need bricks, plumbing, wiring and paint, and no single shop sells all of them. Each Python *library* (a box of ready-made code someone else wrote so you can reuse it) does one job.

**Analogy:** a kitchen. numpy is the set of measuring cups (it holds numbers), scikit-learn is a recipe book for simple dishes, PyTorch is a big oven for complicated baking, Pydantic is the person who checks every delivery matches the order form, and Gradio is the serving plate that puts the food in front of guests.

**Tiny example:** "I want an app that reads emails and sorts them." An *LLM* (large language model, a program that predicts text, such as Claude) reads the email, Pydantic checks that its answer has the right fields, and Streamlit shows the result on a web page.

Two words you will see everywhere: an **array** is a grid of numbers (like a spreadsheet with no labels), and **JSON** is a way of writing data as text with curly braces, like `{"name": "Ada"}`.

## The layers

An AI product in Python is a stack of layers. Interviewers like to ask "what would you use for X". A strong answer
names the layer first, then the library.

| Layer | Job | Libraries (late 2026) |
|---|---|---|
| Arrays | n-dimensional numbers on CPU | numpy 2.x |
| Classical ML | tabular models, preprocessing, CV | scikit-learn 1.9, XGBoost, LightGBM |
| Science | optimization, statistics, sparse matrices | SciPy 1.16+ |
| Plotting | static figures for reports | matplotlib 3.10, seaborn |
| Deep learning | tensors on GPU, autograd, training | PyTorch 2.x (2.15 as of Nov 2026), JAX 0.12 |
| Model zoo | pretrained models, tokenizers, data | Hugging Face transformers v5, tokenizers, datasets, PEFT, huggingface_hub |
| Local inference | run open-weight LLMs on a laptop or server | Ollama, llama.cpp (GGUF), vLLM |
| Hosted LLMs | call frontier models | `anthropic`, `openai` SDKs |
| Structure | typed, validated LLM output | Pydantic v2, instructor, outlines |
| Retrieval | store and search embeddings | Chroma, Qdrant, pgvector, LanceDB, FAISS |
| Tracking | runs, metrics, artifacts, models | MLflow 3, Weights & Biases |
| UI | demos, internal tools, products | Gradio 6, Streamlit, Chainlit, Vercel AI SDK 7 (TypeScript) |
| Packaging | reproducible envs, CUDA wheels | uv, venv, conda/pixi, Docker |

Version numbers move monthly. In an interview, say "PyTorch 2.x" and know the one or two changes that matter.
For example, `torch.compile` arrived in 2.0, and transformers v5 went PyTorch-only.

## The two currencies

Almost every library above speaks one of two shapes:

1. **The array.** numpy's `ndarray` protocol (buffer protocol, `__array__`, DLPack) lets scikit-learn, SciPy,
   matplotlib, PyTorch (`torch.from_numpy`), JAX (`jnp.asarray`) and pandas share memory or convert cheaply.
2. **The JSON object.** LLM APIs, tool calls, vector-DB payloads and UI messages are JSON. Pydantic turns that JSON
   into typed objects and back. It also generates the JSON Schema that LLM tool definitions need.

```python run
import numpy as np, json

# array currency: one buffer, several views
a = np.arange(6, dtype=np.float32).reshape(2, 3)
v = a.T                      # a view, no copy
print(a.shape, v.shape, np.shares_memory(a, v), a.dtype, a.nbytes)

# JSON currency: a tool call as an LLM returns it
raw = '{"name": "get_weather", "input": {"city": "Pune", "unit": "c"}}'
call = json.loads(raw)
print(call["name"], sorted(call["input"].items()))
```

## How this track runs code

Real PyTorch, JAX, transformers, Ollama, LLM APIs and UI servers cannot run in your browser. This track does two
things for each of them:

* It shows the **real code** in static fences, with current API names.
* It gives a **runnable re-implementation** in numpy or pure Python that behaves the same way on the idea being
  taught: autograd, DataLoader shuffling, BPE, LoRA, quantization, SSE parsing, Streamlit's rerun model, and so on.

Each lesson says where the simulation simplifies the real thing. Pydantic, numpy, scikit-learn and SciPy are real.

The full runnable lab, with pinned requirements and a real Gradio app and Streamlit app, is in
`workbench/ai-lab/ai-libraries/` in this repo.

## Exercise: route a task to a layer

Write `route(task)` that returns the layer name for a task keyword from `LAYERS`, or `"unknown"` when the keyword
is not listed. Print the result for each task in order.

```python exercise id=route
LAYERS = {
    "tabular": "classical-ml", "gpu-training": "deep-learning", "tool-call-json": "structure",
    "embedding-search": "retrieval", "demo-ui": "ui", "run-gguf": "local-inference",
}

def route(task):
    # TODO
    return None

for t in ["tabular", "demo-ui", "embedding-search", "quantum", "run-gguf"]:
    print(t, "->", route(t))
```

```text expect id=route
tabular -> classical-ml
demo-ui -> ui
embedding-search -> retrieval
quantum -> unknown
run-gguf -> local-inference
```

```python solution id=route
LAYERS = {
    "tabular": "classical-ml", "gpu-training": "deep-learning", "tool-call-json": "structure",
    "embedding-search": "retrieval", "demo-ui": "ui", "run-gguf": "local-inference",
}

def route(task):
    return LAYERS.get(task, "unknown")

for t in ["tabular", "demo-ui", "embedding-search", "quantum", "run-gguf"]:
    print(t, "->", route(t))
```

## Interview check

**Q: Why does nearly every Python AI library accept a numpy array?**
> numpy defined the shared array protocol (buffer protocol, `__array__`, `__array_interface__`, and now DLPack). Libraries implement it so they can exchange data without copies, or with one cheap copy. `torch.from_numpy` even shares memory with the source array.

**Q: You need a quick model on a 50k-row CSV. PyTorch or scikit-learn?**
> scikit-learn first, or gradient boosting such as LightGBM. Tabular data with tens of thousands of rows rarely benefits from deep learning. sklearn gives cross-validation and pipelines for free, and it trains in seconds on CPU.

**Q: Where does Pydantic sit in an LLM application?**
> At every JSON boundary: tool input schemas (via `model_json_schema()`), parsing model output into typed objects, request and response models in FastAPI, and settings for API keys. It is the contract layer.

**Q: Why is the UI layer often TypeScript even in a Python shop?**
> Product chat UIs need streaming, optimistic updates and rich rendering in the browser, and the Vercel AI SDK with React provides them. Gradio and Streamlit are for demos and internal tools, where building quickly matters more than control over the UX.

**Q: What is the risk of naming exact versions in an interview?**
> Little, if you know what changed. Say the major version and the change that matters: transformers v5 dropped the TensorFlow and Flax backends, Pydantic v2 moved to a Rust core, and Gradio 6 changed the chat history format. That shows you track the ecosystem without pretending to memorize patch numbers.

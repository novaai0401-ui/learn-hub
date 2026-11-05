---
title: The Hub, revisions and safetensors
description: huggingface_hub downloads and uploads, pinning a revision, the cache layout, gated models and tokens, model cards, and why safetensors replaced pickles.
minutes: 13
objectives:
  - Download a pinned revision with hf_hub_download or snapshot_download
  - Explain the cache layout and offline mode
  - Explain why safetensors is safe and fast
---

## Explain it like I'm 10

**What it is for:** the Hugging Face **Hub** is a website where people store models and datasets, a bit like a
library where every book also has a full history of edits. `huggingface_hub` is the Python library that fetches and
uploads them.

**Analogy:** a shared online document with version history. "Give me the latest" might change tomorrow. "Give me the
version from 3 March" never changes. That fixed version is a **revision** (a commit id). **Pinning** means always
asking for that exact version, so your app does not change behind your back.

**safetensors** is a safe file format for model weights. The older format (pickle) is like a box that might contain a
wind-up toy that starts moving when opened. safetensors is a box that can only contain numbers.

**Tiny example:** `hf_hub_download("org/model", "config.json", revision="a1b2c3d")` always gives the same file.

## The real API

```python
from huggingface_hub import hf_hub_download, snapshot_download, HfApi, login

path = hf_hub_download("Qwen/Qwen2.5-0.5B-Instruct", "config.json", revision="main")
local = snapshot_download("Qwen/Qwen2.5-0.5B-Instruct", revision="7ae557604adf67be50417f59c2c2f167def9a775",
                          allow_patterns=["*.json", "*.safetensors"])
model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct", revision="<commit sha>")

login()                      # or the HF_TOKEN environment variable; needed for gated (license-accepted) and private repos
api = HfApi()
api.create_repo("me/my-adapter", private=True, exist_ok=True)
api.upload_folder(folder_path="my-adapter", repo_id="me/my-adapter")
```

```bash
hf download Qwen/Qwen2.5-0.5B-Instruct --include "*.safetensors" --revision main   # current CLI name (was huggingface-cli)
HF_HUB_OFFLINE=1 python serve.py          # never touch the network; use the cache only
HF_HOME=/models/hf python serve.py        # move the cache (default ~/.cache/huggingface)
```

* **Cache layout**: `hub/models--Org--Name/blobs/<hash>` holds content, `snapshots/<commit>/` holds symlinks named
  like the repo files, and `refs/main` maps a branch to a commit. Two revisions that share a file share one blob.
* **Large files** use Git LFS or, now, **Xet** storage, which deduplicates in chunks so re-uploading a slightly
  changed checkpoint is fast.
* **Model cards** (README.md with YAML metadata) state the license, intended use, training data and limits. Read the
  license before shipping: many open-weight models have use restrictions.

## Why safetensors

A safetensors file is an 8-byte little-endian header length, a JSON header (tensor names, dtypes, shapes, byte
offsets), then raw bytes. Loading cannot execute code, and because offsets are known, tensors can be memory-mapped and
loaded lazily, even one shard of one tensor at a time.

```python run
import json, struct
import numpy as np

def save(tensors, meta=None):
    header, offset, blobs = {}, 0, []
    for name in sorted(tensors):
        a = np.ascontiguousarray(tensors[name])
        b = a.tobytes()
        header[name] = {"dtype": {"float32": "F32", "int64": "I64"}[str(a.dtype)],
                        "shape": list(a.shape), "data_offsets": [offset, offset + len(b)]}
        blobs.append(b); offset += len(b)
    if meta:
        header["__metadata__"] = meta
    h = json.dumps(header, separators=(",", ":")).encode()
    return struct.pack("<Q", len(h)) + h + b"".join(blobs)

def load_one(buf, name):                       # lazy: read only one tensor's bytes
    n = struct.unpack("<Q", buf[:8])[0]
    header = json.loads(buf[8:8 + n])
    info = header[name]; s, e = info["data_offsets"]
    dtype = {"F32": np.float32, "I64": np.int64}[info["dtype"]]
    return np.frombuffer(buf[8 + n + s: 8 + n + e], dtype=dtype).reshape(info["shape"])

buf = save({"w": np.arange(6, dtype=np.float32).reshape(2, 3), "step": np.array([100], dtype=np.int64)},
           meta={"format": "pt"})
n = struct.unpack("<Q", buf[:8])[0]
print(n, sorted(json.loads(buf[8:8 + n])))
print(load_one(buf, "w").tolist(), load_one(buf, "step").tolist())
```

## Exercise: resolve a revision from the cache

Write `resolve(cache, repo, revision)`: `cache` maps `"refs/<branch>"` to a commit and `"snapshots/<commit>"` to a
list of files. A revision may be a branch name or a full commit hash. Return the sorted file list, or raise
`LookupError("not cached: <revision>")`, which is what offline mode does.

```python exercise id=resolve
def resolve(cache, repo, revision):
    # TODO
    return []

cache = {"refs/main": "c2", "snapshots/c1": ["config.json"], "snapshots/c2": ["model.safetensors", "config.json"]}
print(resolve(cache, "org/m", "main"))
print(resolve(cache, "org/m", "c1"))
try:
    resolve(cache, "org/m", "v2")
except LookupError as e:
    print(e)
```

```text expect id=resolve
['config.json', 'model.safetensors']
['config.json']
not cached: v2
```

```python solution id=resolve
def resolve(cache, repo, revision):
    commit = cache.get(f"refs/{revision}", revision)
    files = cache.get(f"snapshots/{commit}")
    if files is None:
        raise LookupError(f"not cached: {revision}")
    return sorted(files)

cache = {"refs/main": "c2", "snapshots/c1": ["config.json"], "snapshots/c2": ["model.safetensors", "config.json"]}
print(resolve(cache, "org/m", "main"))
print(resolve(cache, "org/m", "c1"))
try:
    resolve(cache, "org/m", "v2")
except LookupError as e:
    print(e)
```

## Interview check

**Q: Why pin a revision in production?**
> `main` can change at any time: new weights, a changed tokenizer or chat template, or a deleted file. Pinning a commit hash makes deployments reproducible and auditable, and changes go through your own eval and review.

**Q: Why is safetensors preferred over `.bin` pickles?**
> Pickle can run arbitrary code when loaded, so a malicious checkpoint is a remote code execution risk. safetensors holds only a JSON header and raw bytes, so loading is safe, it can be memory-mapped for fast zero-copy loads, and it supports reading single tensors lazily.

**Q: What does `trust_remote_code=True` mean?**
> It lets transformers download and execute Python code from the model repo (a custom architecture). Use it only for repos you trust, and pin the revision so the code cannot change under you.

**Q: How do you run in an air-gapped environment?**
> Pre-download with `snapshot_download` or `hf download` into a cache or a local folder, ship it, and set `HF_HUB_OFFLINE=1` (and point `HF_HOME` at the cache). Then `from_pretrained` resolves from local files only.

**Q: What is a gated model?**
> A repo where you must accept a license or request access before downloading, for example several Llama and Gemma models. Your token must belong to an account that has been granted access, which matters in CI and on servers.

---
title: "Packaging: uv, environments and CUDA basics"
description: Reproducible AI environments with uv and lockfiles, why CUDA wheels are special, and how to debug "CUDA not available".
minutes: 14
objectives:
  - Create and lock a project with uv
  - Explain the driver, runtime and wheel layers of CUDA
  - Diagnose the common GPU environment failures
---

## Explain it like I'm 10

**What it is for:** your program needs other people's libraries, at exact versions. *Packaging* is how you list, download and lock them so the program works the same on every computer.

**Analogy:** a recipe that says "flour" is risky. A recipe that says "500 g of brand X flour, bag from March" always bakes the same cake. A **lockfile** is that precise shopping list. A **virtual environment** is a separate pantry for each recipe, so one cake's ingredients never get mixed into another's.

**GPU words:** a **GPU** is a graphics chip that does thousands of small sums at once, which is what AI training needs. **CUDA** is NVIDIA's software that lets programs use that chip. The **driver** is the small program that lets the computer talk to the GPU at all. Think of the GPU as a car, the driver as the key, and CUDA as the driving lessons; the wheel (the downloaded PyTorch file) only works if the key is new enough.

**Tiny example:** `uv add pydantic` adds Pydantic to your list and to the lockfile; `uv run app.py` builds the pantry from that list and runs your program.

## Why AI packaging is harder

A web app's dependencies are pure Python plus a few C extensions. An AI app adds **binary GPU stacks**.
PyTorch wheels are built against a specific CUDA runtime, and that runtime needs a new enough NVIDIA **driver**.
Two projects on one machine often need different torch builds, so isolation is not optional.

## uv in a handful of commands

`uv` (from Astral) is a Rust-based replacement for pip, pip-tools, virtualenv and pyenv. It resolves quickly and
writes a cross-platform `uv.lock`.

```bash
uv init ai-app && cd ai-app        # pyproject.toml, .python-version
uv python pin 3.12                 # uv downloads the interpreter if needed
uv add "pydantic>=2.11" "scikit-learn>=1.7" gradio
uv add --dev pytest ruff
uv run python app.py               # syncs .venv from uv.lock, then runs
uv sync --locked                   # CI: fail if the lock is out of date
uv export --format requirements-txt -o requirements.txt   # for tools that want a requirements file
```

PyTorch with a specific CUDA build, using uv's index pinning in `pyproject.toml`:

```toml
[project]
dependencies = ["torch>=2.9"]

[[tool.uv.index]]
name = "pytorch-cu128"
url = "https://download.pytorch.org/whl/cu128"
explicit = true

[tool.uv.sources]
torch = [{ index = "pytorch-cu128", marker = "sys_platform == 'linux' or sys_platform == 'win32'" }]
```

`explicit = true` means only packages you route there come from that index. A package with a common name planted on
the extra index cannot replace another dependency.

## Environments: what isolation buys

* **venv / uv**: per-project site-packages. The interpreter can be shared.
* **conda / pixi**: also manage non-Python binaries such as the CUDA toolkit, MKL and ffmpeg. Useful when you need `nvcc`.
* **Docker**: pins the OS and system libraries. The base image (for example `nvidia/cuda:12.8.0-runtime-ubuntu24.04`)
  supplies the CUDA user-space libraries, and the **driver comes from the host** through the NVIDIA Container Toolkit.

## CUDA in three layers

| Layer | Lives where | Check with |
|---|---|---|
| Driver | host kernel module | `nvidia-smi` (shows the highest CUDA version the driver supports) |
| CUDA runtime and libraries (cuBLAS, cuDNN) | inside the torch wheel (pip) or the conda env | `torch.version.cuda` |
| Your framework build | the wheel tag, for example `+cu128` or `+cpu` | `torch.__version__` |

Rule: **the driver's CUDA version must be at least the wheel's CUDA version**. You do not need the full CUDA toolkit
to *use* PyTorch, only to compile custom kernels.

```python
import torch
print(torch.__version__, torch.version.cuda, torch.cuda.is_available())
device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
```

## Runnable: a compatibility checker

"Will this wheel run on this driver" is a version comparison. Here it is as code.

```python run
def parse(v):
    return tuple(int(x) for x in v.split("."))

def diagnose(driver_max_cuda, wheel_tag, has_gpu=True):
    if not has_gpu:
        return "no NVIDIA GPU: use the +cpu wheel, or mps on Apple silicon"
    if wheel_tag == "cpu":
        return "CPU wheel installed: torch.cuda.is_available() is False"
    need = wheel_tag[2:4] + "." + wheel_tag[4:]          # cu128 -> 12.8
    if parse(driver_max_cuda) >= parse(need):
        return f"ok: driver supports {driver_max_cuda} >= {need}"
    return f"driver too old: supports {driver_max_cuda}, wheel needs {need}; update the driver"

for case in [("12.8", "cu128"), ("12.4", "cu128"), ("12.8", "cpu"), ("12.8", "cu126", False)]:
    print(case[:2], "->", diagnose(*case))
```

## Exercise: lockfile drift

CI should fail when `pyproject.toml` asks for something the lock does not satisfy. Write `drift(requires, locked)`.
`requires` maps a package to a minimum version string, and `locked` maps a package to its locked version. Return a
sorted list of problems, each either `"missing X"` or `"X locked A < B"`.

```python exercise id=drift
def parse(v):
    return tuple(int(x) for x in v.split("."))

def drift(requires, locked):
    problems = []
    # TODO
    return sorted(problems)

print(drift({"torch": "2.9.0", "pydantic": "2.11.0", "gradio": "6.0.0"},
            {"torch": "2.8.0", "pydantic": "2.12.5"}))
print(drift({"numpy": "2.0"}, {"numpy": "2.3.1"}))
```

```text expect id=drift
['missing gradio', 'torch locked 2.8.0 < 2.9.0']
[]
```

```python solution id=drift
def parse(v):
    return tuple(int(x) for x in v.split("."))

def drift(requires, locked):
    problems = []
    for pkg, minimum in requires.items():
        if pkg not in locked:
            problems.append(f"missing {pkg}")
        elif parse(locked[pkg]) < parse(minimum):
            problems.append(f"{pkg} locked {locked[pkg]} < {minimum}")
    return sorted(problems)

print(drift({"torch": "2.9.0", "pydantic": "2.11.0", "gradio": "6.0.0"},
            {"torch": "2.8.0", "pydantic": "2.12.5"}))
print(drift({"numpy": "2.0"}, {"numpy": "2.3.1"}))
```

Tuple comparison handles `(2, 0) < (2, 3, 1)` correctly. String comparison would get `"2.10" < "2.9"` wrong.

## Interview check

**Q: `torch.cuda.is_available()` is False on a machine with a GPU. What do you check?**
> In order: `torch.__version__`, because a `+cpu` wheel is the most common cause; `nvidia-smi`, to see whether the driver is installed and its highest CUDA version; the wheel's CUDA version against that, since the driver must be at least as new; and in Docker, whether the container was started with `--gpus all` and the NVIDIA Container Toolkit.

**Q: Do you need the CUDA toolkit installed to train with PyTorch?**
> No. The pip wheel bundles the CUDA runtime, cuBLAS and cuDNN, so you only need a compatible driver. The toolkit (`nvcc`) is needed to compile custom CUDA extensions, or packages such as flash-attention from source.

**Q: Why use uv over pip plus requirements.txt?**
> It resolves and installs much faster, produces a universal lockfile with hashes for all platforms, manages Python versions itself, and `uv sync --locked` makes CI reproducible. pip with pinned requirements works, but you have to assemble pip-tools, virtualenv and pyenv yourself.

**Q: What does `explicit = true` on a uv index protect against?**
> Dependency confusion. Only packages explicitly mapped to that index in `tool.uv.sources` are fetched from it, so a malicious package with a common name on the extra index cannot replace a PyPI dependency.

**Q: Where does the GPU driver come from inside a Docker container?**
> From the host. The image provides the user-space CUDA libraries, and the NVIDIA Container Toolkit mounts the host driver into the container at run time. That is why the host driver version limits which CUDA images will work.

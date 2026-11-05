---
title: "Packaging and environments: venv, pip, pyproject.toml"
description: Virtual environments, pip and dependency pinning, pyproject.toml, wheels vs sdists, entry points, __main__ and reproducible builds.
minutes: 16
objectives:
  - Create and use a virtual environment and explain why
  - Read a pyproject.toml and choose between ranges and pins
  - Explain wheels, sdists, entry points and python -m
---

## Explain it like I'm 10

Projects use other people's code (packages), and each project may need different versions. A virtual environment gives each project its own private set. pyproject.toml describes your project and what it needs. Packaging bundles your code so others can install it.

Think of each project as a lunchbox. A virtual environment keeps one project's sandwiches from squashing another's apple. pyproject.toml is the label: whose box, and what should be inside. A lock file is a photo of exactly what was packed, so tomorrow's lunch can be identical.

Tiny example: project A needs version 1 of a library and B needs version 2; one venv each and both work. A library asks for "0.27 up to, not including, 1"; an application deploys exact pins such as fastapi 0.111.0. A wheel installs straight away; a source package must be built first.

Words to know:
- **Package (dependency)**: someone else's code you use.
- **pip**: installs packages.
- **Virtual environment (venv)**: a private package folder per project.
- **pyproject.toml**: the project's description file.
- **Range / pin**: any version in a span / exactly one version.
- **Lock file**: the exact versions to install.
- **Wheel / sdist**: pre-built / needs building.
- **Entry point**: a named command that runs your function.
- **python -m**: run a module by import name.

## Why virtual environments

Every interpreter has one `site-packages`. Two projects needing different versions of the same
library cannot share it, and installing into the system Python can break OS tools. A **venv** is a
directory with its own `site-packages` and a `python` that points at the base interpreter.

```bash
python -m venv .venv                 # create (stdlib)
source .venv/bin/activate            # Windows: .venv\Scripts\activate
python -m pip install -U pip
python -m pip install requests
deactivate
```

Activation only edits `PATH`; you can skip it and run `.venv/bin/python` directly (common in
Dockerfiles and CI). Use `python -m pip` so pip matches the interpreter you mean. Never commit
`.venv`. Tools like **uv**, **Poetry**, **PDM** and **pipx** (for CLI apps) wrap the same ideas.

Inside a venv, `sys.prefix != sys.base_prefix`:

```python run
import sys
print(type(sys.prefix).__name__, sys.version_info >= (3, 8))
print("in venv" if sys.prefix != sys.base_prefix else "not in a venv (or browser runtime)")
```

## pyproject.toml

PEP 518/621 made `pyproject.toml` the single place for build system and project metadata,
replacing `setup.py` for most projects.

```toml
[build-system]
requires = ["hatchling"]            # or setuptools>=68, flit_core, poetry-core
build-backend = "hatchling.build"

[project]
name = "invoice-tool"
version = "1.4.0"
requires-python = ">=3.10"
dependencies = [
  "httpx>=0.27,<1",                 # library: compatible range
  "pydantic~=2.6",                  # ~= 2.6 means >=2.6, <3
]

[project.optional-dependencies]
dev = ["pytest>=8", "ruff", "mypy"]

[project.scripts]
invoice = "invoice_tool.cli:main"   # console entry point

[tool.ruff]
line-length = 100
```

## Ranges vs pins: libraries vs applications

* **Libraries** declare **ranges** in `dependencies`. Pinning exact versions in a library makes
  it impossible to install alongside other libraries.
* **Applications/services** deploy from a **lock file** with exact versions and hashes, so every
  build is identical: `uv.lock`, `poetry.lock`, or `pip-tools`:

```bash
pip-compile pyproject.toml -o requirements.txt --generate-hashes   # resolve + pin
pip install --require-hashes -r requirements.txt                  # reproducible install
pip freeze > requirements.txt                                     # snapshot of current env (cruder)
```

Reproducible builds also need a pinned Python version (Docker base image tag), the same platform
for compiled wheels, and the lock file committed. Renovate/Dependabot bump the lock file in PRs.

## Wheels, sdists and installs

| Artifact | What it is |
|---|---|
| **sdist** (`.tar.gz`) | Source; installing it runs the build backend (may compile C) |
| **wheel** (`.whl`) | Pre-built zip, unpacked straight into site-packages; tag like `cp312-cp312-manylinux_2_17_x86_64` or `py3-none-any` for pure Python |

```bash
python -m build                      # creates dist/*.whl and dist/*.tar.gz
twine upload dist/*                  # publish to PyPI (use trusted publishing in CI)
pip install -e ".[dev]"              # editable install + extras for local development
```

`pip install` prefers a matching wheel; with none it builds from the sdist, which is why missing
compilers cause install failures on Alpine (musl) images.

## __main__, python -m and entry points

* `if __name__ == "__main__":` runs code only when a file is executed, not imported.
* `python -m pkg` runs `pkg/__main__.py` with the package on `sys.path` properly; it is the
  reliable way to run tools (`python -m pytest`, `python -m http.server`).
* `[project.scripts]` generates an executable `invoice` that imports `invoice_tool.cli` and
  calls `main()`. Plugin systems use `[project.entry-points."group"]`, discovered with
  `importlib.metadata.entry_points(group=...)`.

```python run
import importlib.metadata as md
print(callable(md.version), callable(md.entry_points))
print(__name__)        # "__main__" when run as a script
```

## Exercise 1: parse pins from pyproject

`tomllib` (3.11+) reads TOML. Print each dependency name and whether it is an exact pin (`==`).

```python exercise id=pins
import tomllib, re

doc = """
[project]
name = "svc"
dependencies = ["fastapi==0.111.0", "httpx>=0.27,<1", "orjson==3.10.3", "rich"]
"""

data = tomllib.loads(doc)
# TODO: for each dependency print "<name> pinned" or "<name> range"
```

```text expect id=pins
fastapi pinned
httpx range
orjson pinned
rich range
```

```python solution id=pins
import tomllib, re

doc = """
[project]
name = "svc"
dependencies = ["fastapi==0.111.0", "httpx>=0.27,<1", "orjson==3.10.3", "rich"]
"""

data = tomllib.loads(doc)
for dep in data["project"]["dependencies"]:
    name = re.match(r"[A-Za-z0-9_.-]+", dep).group()
    print(name, "pinned" if "==" in dep else "range")
```

## Exercise 2: entry point target

An entry point string is `"module.path:attr"`. Write `split_entry(s)` returning
`(module, attr)` and raising `ValueError("bad entry point")` when there is no single `:`.

```python exercise id=entry
def split_entry(s):
    pass  # TODO

print(split_entry("invoice_tool.cli:main"))
for bad in ["invoice_tool.cli", "a:b:c"]:
    try:
        split_entry(bad)
    except ValueError as e:
        print(e)
```

```text expect id=entry
('invoice_tool.cli', 'main')
bad entry point
bad entry point
```

```python solution id=entry
def split_entry(s):
    parts = s.split(":")
    if len(parts) != 2 or not all(parts):
        raise ValueError("bad entry point")
    return parts[0], parts[1]

print(split_entry("invoice_tool.cli:main"))
for bad in ["invoice_tool.cli", "a:b:c"]:
    try:
        split_entry(bad)
    except ValueError as e:
        print(e)
```

## Interview check

- **Why use a virtual environment?**
  > Isolation: each project gets its own `site-packages` and versions, without touching the system interpreter. It is a directory with a `pyvenv.cfg` and its own scripts; activation just changes `PATH`.
- **requirements.txt vs pyproject.toml?**
  > `pyproject.toml` holds metadata and abstract dependency ranges; a requirements/lock file holds the concrete resolved versions (ideally with hashes) used to deploy.
- **Should a library pin exact versions?**
  > No. Libraries declare compatible ranges so they can coexist; applications pin everything via a lock file for reproducibility.
- **Wheel vs sdist?**
  > A wheel is a pre-built, platform-tagged archive installed by unzipping; an sdist is source that must be built, possibly compiling C extensions. Publish both; prefer wheels in production installs.
- **What does `python -m` do and what are entry points?**
  > `-m` runs a module or a package's `__main__.py` by import name with correct `sys.path`. Entry points (`[project.scripts]`) create console commands calling `module:function`, and entry-point groups power plugin discovery.

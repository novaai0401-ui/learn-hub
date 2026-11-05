---
title: pytest from scratch
description: Install, fixtures, parametrize, monkeypatch, plugins and CI.
minutes: 13
objectives:
  - Write tests with plain assert
  - Use fixtures with scopes and yield teardown
  - Parametrize and run in parallel
---

## Explain it like I'm 10

pytest is the most popular testing tool for Python. Tests are plain functions using a normal assert. Fixtures give tests their setup, parametrize runs one test with many inputs, and monkeypatch swaps things out temporarily.

It is like a simple school quiz system. Each question is a function that starts with "test". Supplies like pencils are handed out by fixtures. The same question can be asked with many numbers.

Tiny example: def test_add, assert add of 2 and 3 equals 5. Parametrize runs it for 1 and 1 gives 2, 2 and 3 gives 5. A fixture provides a temporary folder. monkeypatch replaces the clock so "today" is always 1 January.

Words to know:
- pytest: a Python test framework.
- assert: Python's statement for a check.
- Fixture: a function providing setup to tests.
- Parametrize: running one test with many inputs.
- monkeypatch: temporarily replacing attributes or environment values.
- Plugin: an add-on that extends pytest.

## Setup

```bash
python -m venv .venv
pip install pytest pytest-cov pytest-xdist
pytest -q
pytest -n auto --cov=app --junitxml=reports/junit.xml
```

Discovery finds `test_*.py` files, then `test_*` functions and `Test*` classes. pytest **rewrites `assert`** at import time, so a plain `assert a == b` shows both values on failure. Current version is 9.x (9.2 when checked).

```python
# pyproject.toml has: [tool.pytest.ini_options] addopts = "-ra --strict-markers"
import pytest

@pytest.fixture
def client(tmp_path):
    db = tmp_path / "t.db"
    c = make_client(db)
    yield c          # the code after yield is teardown
    c.close()

@pytest.mark.parametrize("raw,want", [("a b", "a-b"), ("A", "a")], ids=["space", "upper"])
def test_slug(raw, want):
    assert slug(raw) == want

def test_rejects():
    with pytest.raises(ValueError, match="empty"):
        slug("")

def test_env(monkeypatch):
    monkeypatch.setenv("MODE", "test")
    monkeypatch.setattr("app.mail.send", lambda *_: True)

@pytest.mark.slow
def test_big(): ...
```

`conftest.py` shares fixtures with a directory, with no import. Scopes: `function` (default), `class`, `module`, `package`, `session`. Built-ins: `tmp_path`, `capsys`, `caplog`, `monkeypatch`. Async needs `pytest-asyncio` or `anyio`. `pytest -k name`, `-m "not slow"`, `--lf`, and `-x` are the daily flags. `pytest-rerunfailures` gives retries, with the same caveat as all retries.

A fixture engine in pure Python. Same idea as module 5, resolved from parameter names.

```python run
import inspect

registry = {}
def fixture(fn):
    registry[fn.__name__] = fn
    return fn

@fixture
def db():
    print("open db")
    yield {"users": []}
    print("close db")

@fixture
def user(db):
    db["users"].append("ada")
    return "ada"

def run(test):
    values, gens = {}, []
    def get(name):
        if name in values:
            return values[name]
        fn = registry[name]
        kwargs = {p: get(p) for p in inspect.signature(fn).parameters}
        r = fn(**kwargs)
        if inspect.isgenerator(r):
            gens.append(r)
            r = next(r)
        values[name] = r
        return r
    args = {p: get(p) for p in inspect.signature(test).parameters}
    try:
        test(**args)
        print("PASS", test.__name__)
    except AssertionError:
        print("FAIL", test.__name__)
    finally:
        for g in reversed(gens):
            next(g, None)

def test_has_user(db, user):
    assert user in db["users"]

run(test_has_user)
```

## Exercise: parametrize by hand

Implement `parametrize(table, fn)` that runs `fn` for each row, printing `PASS row` or `FAIL row`. Fix `slug` so that all rows pass.

```python exercise id=param
def slug(s):
    return s.lower()  # BUG

def parametrize(table, fn):
    pass  # TODO

parametrize([("A B", "a-b"), ("x", "x")], lambda raw, want: slug(raw) == want)
```

```text expect id=param
PASS A B
PASS x
```

```python solution id=param
def slug(s):
    return s.lower().replace(" ", "-")

def parametrize(table, fn):
    for raw, want in table:
        print("PASS" if fn(raw, want) else "FAIL", raw)

parametrize([("A B", "a-b"), ("x", "x")], lambda raw, want: slug(raw) == want)
```

## Interview check

**Q: How does pytest show values for a plain `assert`?**
> It rewrites the assertion AST at import, to capture sub-expressions.

**Q: Fixture scopes?**
> function, class, module, package, session. Wider scope is faster but shares state.

**Q: How does teardown work?**
> Code after `yield` runs after the test, even when it fails.

**Q: `monkeypatch` versus `unittest.mock`?**
> `monkeypatch` sets and auto-restores attributes and environment variables. `mock` gives call-recording doubles. They are often used together. Patch where the name is looked up, not where it is defined.

**Q: How do you parallelise pytest?**
> `pytest-xdist` with `-n auto`. Session fixtures run once per worker, so give each a distinct database.

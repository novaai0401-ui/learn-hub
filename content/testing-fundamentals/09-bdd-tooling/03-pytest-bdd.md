---
title: pytest-bdd
description: Scenarios, step decorators, target_fixture, parsers and outlines in pytest.
minutes: 10
objectives:
  - Bind features with scenarios
  - Pass state through fixtures
  - Use parsers for arguments
---

## API

```python
# tests/test_atm.py  (pytest-bdd 9.x, Python 3.10+)
import pytest
from pytest_bdd import scenarios, given, when, then, parsers

scenarios("features/atm.feature")

@given(parsers.parse("a balance of {amount:d}"), target_fixture="account")
def account(amount):
    return {"balance": amount}

@when(parsers.parse("I withdraw {amount:d}"))
def withdraw(account, amount):
    account["balance"] -= amount

@then(parsers.parse("the balance is {amount:d}"))
def check(account, amount):
    assert account["balance"] == amount
```

Key differences from Cucumber:

- There is no World: **pytest fixtures** carry state, and `target_fixture` makes a step's return value a fixture for later steps.
- `@scenario(file, name)` binds one scenario to one test function, while `scenarios(...)` binds a whole file or folder. Manual `@scenario` bindings must come first.
- Parsers: string (default, exact), `parsers.parse`, `parsers.cfparse`, `parsers.re`.
- Outline placeholders are substituted, and step functions need a parser to get the values.
- Selection uses normal pytest: `pytest -k positive`, and tags become markers. Python's alternative, **behave**, is standalone and has a Cucumber-like context object.

```python run
import re

fixtures = {}
steps = []
def step(pattern, target=None):
    def deco(fn):
        steps.append((re.compile("^" + pattern + "$"), fn, target))
        return fn
    return deco

@step(r"a balance of (\d+)", target="account")
def account(n):
    return {"balance": int(n)}

@step(r"I withdraw (\d+)")
def withdraw(n):
    fixtures["account"]["balance"] -= int(n)

@step(r"the balance is (\d+)")
def check(n):
    assert fixtures["account"]["balance"] == int(n)
    print("balance ok")

for text in ["a balance of 100", "I withdraw 30", "the balance is 70"]:
    for rx, fn, target in steps:
        m = rx.match(text)
        if m:
            result = fn(*m.groups())
            if target:
                fixtures[target] = result
print(fixtures)
```

## Exercise: target_fixture

Make the given step's return become fixture `cart`.

```python exercise id=tf
fixtures = {}
def run_step(fn, target=None):
    result = fn()
    # TODO: store result under target
run_step(lambda: {"items": 2}, target="cart")
print(fixtures.get("cart"))
```

```text expect id=tf
{'items': 2}
```

```python solution id=tf
fixtures = {}
def run_step(fn, target=None):
    result = fn()
    if target:
        fixtures[target] = result
run_step(lambda: {"items": 2}, target="cart")
print(fixtures.get("cart"))
```

## Interview check

**Q: How does pytest-bdd share state?**
> With pytest fixtures; `target_fixture` publishes a step's return value.

**Q: pytest-bdd versus behave?**
> pytest-bdd reuses pytest fixtures, plugins and selection. behave is standalone with a shared context.

**Q: Why did my placeholder not arrive in the step?**
> The step needs a parser such as `parsers.parse` to capture the value.

**Q: How do you bind all scenarios?**
> `scenarios("features")`, after any manual `@scenario` tests.

**Q: Advantage over Cucumber in a Python shop?**
> The team keeps the pytest ecosystem: fixtures, markers, xdist.

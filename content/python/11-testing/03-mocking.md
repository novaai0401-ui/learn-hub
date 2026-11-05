---
title: Mocking with unittest.mock
description: Mock and MagicMock, return_value and side_effect, call assertions, patch (where to patch), spec/autospec, and fakes vs mocks.
minutes: 13
objectives:
  - Replace dependencies with Mock and assert on calls
  - Use patch correctly (patch where the name is looked up)
  - Prevent mock drift with spec/autospec, and know when a fake is better
---

## Explain it like I'm 10

Mocking swaps a real helper, like an email sender or web connection, for a pretend one during a test. The pretend helper records how it was used and gives the answers you choose, so no real emails or internet are needed.

Think of a fire drill. Nobody lights a real fire; a teacher holds up a sign saying "fire here" and watches what everyone does. A mock is the sign: it plays the part and remembers who did what. Patching is placing the sign where people actually look.

Tiny example: a pretend repository says ann and bob are overdue; your code emails each "Pay up" via a pretend mailer. Then ask: called twice? Yes. Called with bob and "Pay up"? Yes. A pretend client can fail twice, then return "data", to test retries.

Where the picture stops working: a plain mock accepts any name, even a typo, so a test can pass while real code breaks. A spec makes the mock match the real object.

Words to know:
- **Mock / MagicMock**: a pretend object / one that also supports len and friends.
- **return_value**: what each call returns.
- **side_effect**: an error to raise, answers in turn, or a function.
- **patch**: replace a name temporarily, then restore.
- **Where to patch**: where the name is looked up at run time.
- **spec / autospec**: limit a mock to the real methods.
- **Fake**: a simple working stand-in.
- **pytest fixture**: a helper the runner prepares and hands in.

## Mock basics

A `Mock` accepts any attribute access or call and records it.

```python run
from unittest.mock import Mock, MagicMock, call

m = Mock()
m.send("hi", retries=2)
m.send("bye")
print(m.send.call_count, m.send.call_args)
print(m.send.call_args_list == [call("hi", retries=2), call("bye")])
m.send.assert_called_with("bye")
m.send.assert_any_call("hi", retries=2)

m.get.return_value = {"id": 1}
print(m.get("/users/1"))

m.fetch.side_effect = [1, ValueError("boom"), 3]     # iterable: one per call
print(m.fetch())
try:
    m.fetch()
except ValueError as e:
    print("raised", e)
print(m.fetch())

m.double.side_effect = lambda x: x * 2              # callable: computes the result
print(m.double(21))

mm = MagicMock()                                    # supports dunders
mm.__len__.return_value = 3
print(len(mm), mm[0] is mm[0])
```

## spec: stop typos from passing

A plain Mock happily accepts `m.sned(...)` (a typo), so the test passes while production
breaks. `spec`/`create_autospec` restrict the mock to the real API and signatures.

```python run
from unittest.mock import Mock, create_autospec

class Mailer:
    def send(self, to, body): ...

loose = Mock()
loose.sned("x")                    # silently fine: dangerous
strict = create_autospec(Mailer, instance=True)
strict.send("a@b.c", "hi")
for bad in (lambda: strict.sned("x"), lambda: strict.send("only-one-arg")):
    try:
        bad()
    except (AttributeError, TypeError) as e:
        print(type(e).__name__)
```

## patch: where to patch

`patch("module.name")` replaces a name **in the namespace where it is looked up**, for the
duration of a `with` block or decorated test. If `app.py` does `from time import time`, patch
`app.time`, not `time.time`.

```python run
import sys, types
from unittest.mock import patch

# Build two tiny modules to show lookup location.
clock = types.ModuleType("clock"); sys.modules["clock"] = clock
exec("def now():\n    return 1000\n", clock.__dict__)
app = types.ModuleType("app"); sys.modules["app"] = app
exec("from clock import now\nimport clock\n"
     "def stamp_copied():\n    return now()\n"
     "def stamp_module():\n    return clock.now()\n", app.__dict__)

with patch("clock.now", return_value=1):
    print(app.stamp_copied(), app.stamp_module())   # copied name not affected
with patch("app.now", return_value=2):
    print(app.stamp_copied())
print(app.stamp_copied())                           # restored after the block
```

`patch.object(obj, "attr")` patches an attribute on an object you already hold;
`patch.dict(os.environ, {...})` temporarily changes a dict.

## Fakes vs mocks

Mocks verify **interactions**; over-mocking couples tests to implementation details. For
repositories, clocks and HTTP clients, a small in-memory **fake** often makes clearer, sturdier
tests. Mock at the boundaries (network, time, randomness), not your own internals.

## Exercise 1: test a notifier

`notify_overdue(repo, mailer)` emails every overdue user. Use `Mock` objects so that
`repo.overdue_users.return_value` is `["ann@x", "bob@x"]`, call the function, then print the
mailer's call count and whether it was called with `("bob@x", "Pay up")`.

```python exercise id=notify
from unittest.mock import Mock, call

def notify_overdue(repo, mailer):
    for email in repo.overdue_users():
        mailer.send(email, "Pay up")
    return len(repo.overdue_users())

repo, mailer = Mock(), Mock()
# TODO: configure repo, call, and print
```

```text expect id=notify
2
2 True
```

```python solution id=notify
from unittest.mock import Mock, call

def notify_overdue(repo, mailer):
    for email in repo.overdue_users():
        mailer.send(email, "Pay up")
    return len(repo.overdue_users())

repo, mailer = Mock(), Mock()
repo.overdue_users.return_value = ["ann@x", "bob@x"]
print(notify_overdue(repo, mailer))
print(mailer.send.call_count, call("bob@x", "Pay up") in mailer.send.call_args_list)
```

## Exercise 2: retry logic with side_effect

`fetch_with_retry(client, n)` calls `client.get()` up to `n` times, returning the first success.
Make `client.get` fail twice with `ConnectionError` then return `"data"`. Print the result and
call count; then show that with `n=2` the error propagates.

```python exercise id=retry
from unittest.mock import Mock

def fetch_with_retry(client, n):
    for attempt in range(n):
        try:
            return client.get()
        except ConnectionError:
            if attempt == n - 1:
                raise

client = Mock()
# TODO
```

```text expect id=retry
data 3
ConnectionError 2
```

```python solution id=retry
from unittest.mock import Mock

def fetch_with_retry(client, n):
    for attempt in range(n):
        try:
            return client.get()
        except ConnectionError:
            if attempt == n - 1:
                raise

client = Mock()
client.get.side_effect = [ConnectionError(), ConnectionError(), "data"]
print(fetch_with_retry(client, 5), client.get.call_count)

client2 = Mock()
client2.get.side_effect = [ConnectionError(), ConnectionError(), "data"]
try:
    fetch_with_retry(client2, 2)
except ConnectionError as e:
    print(type(e).__name__, client2.get.call_count)
```

## pytest-style fixtures with `mock.patch`

In pytest a **fixture** is a function the runner calls and injects by parameter name; a
`yield` fixture runs teardown after the test. `monkeypatch.setattr` and `mock.patch` both undo
themselves at teardown. The browser has no pytest, so the run cell below models the runner in a
few lines. In a real project it would be:

```python
import pytest
from unittest import mock

@pytest.fixture
def fake_clock():
    with mock.patch("app.time.time", return_value=1000.0) as m:
        yield m

def test_stamp(fake_clock, monkeypatch):
    monkeypatch.setenv("REGION", "eu")
    assert app.stamp() == "eu@1000"
```

## Exercise 3: a fixture that patches `time.time`

Complete the `fake_clock` fixture so it patches `time.time` to return `1000.0` for the test and
restores it afterwards. The tiny `run_test` stands in for pytest's fixture injection.

```python exercise id=fixture
import inspect, time
from unittest import mock

def stamp(region):
    return f"{region}@{int(time.time())}"

def fake_clock():
    # TODO: patch time.time with return_value=1000.0 and yield the mock
    yield None

FIXTURES = {"fake_clock": fake_clock}

def run_test(test):
    gens = [FIXTURES[name]() for name in inspect.signature(test).parameters]
    args = [next(g) for g in gens]
    try:
        test(*args)
        print(test.__name__, "PASSED")
    except AssertionError:
        print(test.__name__, "FAILED")
    finally:
        for g in reversed(gens):
            next(g, None)                 # run teardown

def test_stamp(fake_clock):
    assert stamp("eu") == "eu@1000"
    fake_clock.assert_called_once()

real = time.time
run_test(test_stamp)
print(time.time is real)
```

```text expect id=fixture
test_stamp PASSED
True
```

```python solution id=fixture
import inspect, time
from unittest import mock

def stamp(region):
    return f"{region}@{int(time.time())}"

def fake_clock():
    with mock.patch("time.time", return_value=1000.0) as m:
        yield m

FIXTURES = {"fake_clock": fake_clock}

def run_test(test):
    gens = [FIXTURES[name]() for name in inspect.signature(test).parameters]
    args = [next(g) for g in gens]
    try:
        test(*args)
        print(test.__name__, "PASSED")
    except AssertionError:
        print(test.__name__, "FAILED")
    finally:
        for g in reversed(gens):
            next(g, None)                 # run teardown

def test_stamp(fake_clock):
    assert stamp("eu") == "eu@1000"
    fake_clock.assert_called_once()

real = time.time
run_test(test_stamp)
print(time.time is real)
```

## Interview check

- **`return_value` vs `side_effect`?**
  > `return_value` is returned on every call; `side_effect` can be an exception to raise, an iterable of per-call results, or a function computing the result.
- **Where should you patch?**
  > Where the name is looked up at call time: the module that uses it (`app.now`), not where it was defined, if it was imported with `from x import y`.
- **What problem does autospec solve?**
  > Mocks accept any attribute or signature, so typos and API changes go unnoticed; autospec makes the mock fail like the real object.
- **When prefer a fake over a mock?**
  > When you care about behavior/state rather than exact calls: an in-memory repository is reusable and doesn't break on refactors.

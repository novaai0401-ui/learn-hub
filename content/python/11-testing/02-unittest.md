---
title: unittest
description: TestCase, assertion methods, setUp/tearDown, subTest, skipping, and running suites programmatically.
minutes: 13
objectives:
  - Write TestCase classes with the right assert methods
  - Use fixtures (setUp, setUpClass) and subTest for table-driven tests
  - Run tests inline and read the result object
---

## Explain it like I'm 10

unittest is Python's built-in testing kit. You write test classes full of small methods, each checking one thing, and Python reports how many passed, failed or crashed. Setup and clean-up run around each test so every test starts fresh.

Think of a driving test with a checklist. Before each part the examiner resets the car (setUp); each part checks one skill (a test method); afterwards they tidy up (tearDown). Some setup happens once for the day, like fuelling the car (setUpClass). A failure means you did the skill wrong; an error means the car broke down.

Tiny example: a Stack starts with 1 pushed. Push 2 and pop: you get 2, with 1 item left. Popping an empty stack must raise an error mentioning "empty". A table-driven test checks "racecar" is a palindrome and "abc" is not, reporting each case separately.

Words to know:
- **TestCase**: a class grouping related tests.
- **Test method**: a method named test_..., run automatically.
- **Assertion methods**: assertEqual, assertIn, assertRaises and friends.
- **setUp / tearDown**: before / after every test.
- **setUpClass / tearDownClass**: once before / after the class.
- **Fixture**: prepared state a test needs.
- **subTest**: reports each looped case separately.
- **Failure / error**: assertion did not hold / something else crashed.
- **Skip**: do not run this test.

## Anatomy of a test case

Each `test_*` method runs on a **fresh instance**, with `setUp` before and `tearDown` after.
Prefer specific assertions: they produce better failure messages than `assertTrue(a == b)`.

| Assertion | Checks |
|---|---|
| `assertEqual(a, b)` / `assertNotEqual` | `a == b` (shows a diff for lists/dicts/strings) |
| `assertTrue(x)` / `assertFalse(x)` | truthiness |
| `assertIs(a, b)` / `assertIsNone(x)` | identity |
| `assertIn(a, b)` | membership |
| `assertAlmostEqual(a, b, places=7)` | floats |
| `assertRaises(E)` (context manager) | an exception is raised |
| `assertCountEqual(a, b)` | same elements, any order |

We run tests with a `TextTestRunner` writing to a buffer, so output stays deterministic
(the normal runner prints timings).

```python run
import io, unittest

class Stack:
    def __init__(self): self._items = []
    def push(self, x): self._items.append(x)
    def pop(self):
        if not self._items:
            raise IndexError("pop from empty stack")
        return self._items.pop()
    def __len__(self): return len(self._items)

class StackTest(unittest.TestCase):
    def setUp(self):
        self.s = Stack()
        self.s.push(1)

    def test_push_pop(self):
        self.s.push(2)
        self.assertEqual(self.s.pop(), 2)
        self.assertEqual(len(self.s), 1)

    def test_pop_empty_raises(self):
        self.s.pop()
        with self.assertRaises(IndexError) as ctx:
            self.s.pop()
        self.assertIn("empty", str(ctx.exception))

    def test_isolated(self):            # fresh setUp: only the one pushed item
        self.assertEqual(len(self.s), 1)

    @unittest.skip("demo of skipping")
    def test_later(self):
        self.fail("not run")

def run(case):
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(case)
    result = unittest.TextTestRunner(stream=io.StringIO(), verbosity=0).run(suite)
    print(f"ran={result.testsRun} failures={len(result.failures)} "
          f"errors={len(result.errors)} skipped={len(result.skipped)}")
    for test, tb in result.failures + result.errors:
        print("FAIL:", test.id().split(".")[-1], "|", tb.strip().splitlines()[-1])
    return result

run(StackTest)
```

## Failures vs errors

* **Failure**: an assertion failed (`AssertionError`).
* **Error**: the test raised something else (a bug or broken setup).

## subTest: table-driven tests

```python run
import io, unittest

def is_palindrome(s):
    s = "".join(c.lower() for c in s if c.isalnum())
    return s == s[::-1]

class PalTest(unittest.TestCase):
    def test_cases(self):
        cases = [("racecar", True), ("A man, a plan, a canal: Panama", True),
                 ("abc", False), ("", True), ("ab", True)]           # last one is wrong
        for text, want in cases:
            with self.subTest(text=text):    # one failing case doesn't stop the others
                self.assertEqual(is_palindrome(text), want)

result = unittest.TextTestRunner(stream=io.StringIO()).run(
    unittest.defaultTestLoader.loadTestsFromTestCase(PalTest))
print(result.testsRun, len(result.failures))
print(result.failures[0][0])     # names the failing subTest parameters
```

## Class- and module-level fixtures

`setUpClass`/`tearDownClass` (classmethods) run once per class: use them for expensive shared
resources like a database connection, and keep per-test state in `setUp`. `addCleanup(fn)`
registers teardown that runs even if `setUp` fails halfway.

## Exercise 1: test a function

Write `TestFizz` with three tests: multiples of 15 give `"FizzBuzz"`, multiples of 3 give
`"Fizz"`, and `fizz(0)` raises `ValueError`. The provided `fizz` has a bug (it checks 3 before
15); fix it so all tests pass.

```python exercise id=fizz
import io, unittest

def fizz(n):
    if n <= 0:
        raise ValueError("positive only")
    if n % 3 == 0:
        return "Fizz"
    if n % 15 == 0:
        return "FizzBuzz"
    if n % 5 == 0:
        return "Buzz"
    return str(n)

class TestFizz(unittest.TestCase):
    pass  # TODO: three tests

r = unittest.TextTestRunner(stream=io.StringIO()).run(
    unittest.defaultTestLoader.loadTestsFromTestCase(TestFizz))
print(r.testsRun, len(r.failures), len(r.errors))
```

```text expect id=fizz
3 0 0
```

```python solution id=fizz
import io, unittest

def fizz(n):
    if n <= 0:
        raise ValueError("positive only")
    if n % 15 == 0:
        return "FizzBuzz"
    if n % 3 == 0:
        return "Fizz"
    if n % 5 == 0:
        return "Buzz"
    return str(n)

class TestFizz(unittest.TestCase):
    def test_fizzbuzz(self):
        for n in (15, 30, 45):
            with self.subTest(n=n):
                self.assertEqual(fizz(n), "FizzBuzz")
    def test_fizz(self):
        self.assertEqual(fizz(9), "Fizz")
    def test_zero_raises(self):
        with self.assertRaises(ValueError):
            fizz(0)

r = unittest.TextTestRunner(stream=io.StringIO()).run(
    unittest.defaultTestLoader.loadTestsFromTestCase(TestFizz))
print(r.testsRun, len(r.failures), len(r.errors))
```

## Exercise 2: fixtures order

Add `setUpClass`, `setUp`, `tearDown`, `tearDownClass` to `Order` so each appends its name to
the module-level `events` list. With tests `test_a` and `test_b` (which append `"a"`/`"b"`),
print `events`.

```python exercise id=fixtures
import io, unittest
events = []

class Order(unittest.TestCase):
    # TODO: fixtures
    def test_a(self): events.append("a")
    def test_b(self): events.append("b")

unittest.TextTestRunner(stream=io.StringIO()).run(
    unittest.defaultTestLoader.loadTestsFromTestCase(Order))
print(events)
```

```text expect id=fixtures
['setUpClass', 'setUp', 'a', 'tearDown', 'setUp', 'b', 'tearDown', 'tearDownClass']
```

```python solution id=fixtures
import io, unittest
events = []

class Order(unittest.TestCase):
    @classmethod
    def setUpClass(cls): events.append("setUpClass")
    @classmethod
    def tearDownClass(cls): events.append("tearDownClass")
    def setUp(self): events.append("setUp")
    def tearDown(self): events.append("tearDown")
    def test_a(self): events.append("a")
    def test_b(self): events.append("b")

unittest.TextTestRunner(stream=io.StringIO()).run(
    unittest.defaultTestLoader.loadTestsFromTestCase(Order))
print(events)
```

## Interview check

- **Failure vs error in unittest?**
  > A failure is an assertion that didn't hold; an error is any other exception, usually a bug in the code or the test setup.
- **Why does each test method get a new TestCase instance?**
  > Isolation: state set in one test can't leak into another. Shared expensive state goes in `setUpClass`.
- **What does subTest give you?**
  > Table-driven tests where each case is reported separately and one failure doesn't stop the rest.
- **unittest vs pytest?**
  > pytest uses plain `assert` with rewriting for rich messages, fixtures via dependency injection, parametrize, and plugins; it also runs unittest suites. unittest is stdlib and class-based.
- **In which order are tests run?**
  > Alphabetical by method name within a class by default. Tests must not depend on order.

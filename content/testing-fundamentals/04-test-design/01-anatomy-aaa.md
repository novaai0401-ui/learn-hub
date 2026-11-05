---
title: Test anatomy and arrange-act-assert
description: AAA, given-when-then, naming, parametrised tests, FIRST and testing behaviour instead of implementation.
minutes: 11
objectives:
  - Structure a test in three phases
  - Name tests as specifications
  - Apply the FIRST properties
---

## Explain it like I'm 10

A good test has three parts: set things up, do the one action, and check the result. That is called arrange, act, assert. Good tests also have clear names, run fast and independently, and test what the code does, not how it does it inside.

It is like a science experiment. First you set out the equipment, then you do one thing, like adding vinegar to baking soda, then you look at what happened. You write the title so anyone can tell what the experiment shows.

Tiny example: arrange a cart with 2 apples at 10 each. Act: apply a 10 percent discount. Assert: total is 18. Named "applies 10 percent discount to cart total". A parametrised test runs the same steps for many rows, like 0, 10 and 50 percent.

Words to know:
- Arrange, act, assert: the three phases of a test.
- Given-when-then: the same three phases in plain-language form.
- FIRST: fast, independent, repeatable, self-validating, timely.
- Behaviour: what the code does from the outside.
- Implementation: how the code does it inside.
- Parametrised test: one test run with many input rows.

## Three phases

```typescript run
class Cart {
  private lines: { price: number; qty: number }[] = [];
  add(price: number, qty = 1) { this.lines.push({ price, qty }); }
  total() { return this.lines.reduce((s, l) => s + l.price * l.qty, 0); }
}
// total sums price times quantity
// Arrange
const cart = new Cart();
cart.add(100, 2);
cart.add(50);
// Act
const total = cart.total();
// Assert
console.log(total === 250 ? "PASS" : `FAIL ${total}`);
```

**Arrange** builds state, **Act** does exactly one thing, **Assert** checks the outcome. BDD's Given-When-Then is the same shape in domain language.

Smells: several acts in one test (split it), a huge arrange (the SUT needs too much, or use a builder), an empty assert (a test which proves only "did not throw"), logic like `if` or loops in a test (who tests the test?).

## Names are specifications

A failure list should read like a bug report. Use a pattern that states behaviour: `rejects_expired_coupon`, or `it("rejects an expired coupon")`. Avoid `test1` and `testCalculate`. Roy Osherove's `Method_Scenario_Expected` is common, though it ties the name to a method.

## FIRST

**F**ast, **I**ndependent (any order), **R**epeatable (any machine, any day), **S**elf-validating (pass or fail, no reading logs), **T**imely (written close to the code).

## Behaviour, not implementation

Assert through the public interface. Test that the user gets a discount, not that a private `applyDiscount` was called. Otherwise a refactor that preserves behaviour turns tests red, which is a false positive and erodes trust. See [test design](/learn/clean-code/11-testing/01-test-design).

## Parametrised tests

Same shape, many rows. Use them when only the data varies; do not hide branching logic inside.

```typescript
it.each([[1, "1"], [3, "Fizz"], [5, "Buzz"]])("fizzbuzz(%i) is %s", (n, want) => {
  expect(fizzbuzz(n)).toBe(want);
});
```

```python
@pytest.mark.parametrize("n,want", [(1, "1"), (3, "Fizz"), (5, "Buzz")])
def test_fizzbuzz(n, want):
    assert fizzbuzz(n) == want
```

```java
@ParameterizedTest
@CsvSource({"1,1", "3,Fizz", "5,Buzz"})
void fizzbuzz(int n, String want) { assertEquals(want, FizzBuzz.of(n)); }
```

## Exercise: table runner

Write `table` which runs rows and prints `ok` or a failure naming the row.

```typescript exercise id=table
const double = (n: number) => (n === 3 ? 7 : n * 2);
function table(fn: (n: number) => number, rows: [number, number][]) {
  console.log("TODO");
}
table(double, [[1, 2], [3, 6], [0, 0]]);
```

```text expect id=table
ok 1
FAIL 3: got 7 want 6
ok 0
```

```typescript solution id=table
const double = (n: number) => (n === 3 ? 7 : n * 2);
function table(fn: (n: number) => number, rows: [number, number][]) {
  for (const [input, want] of rows) {
    const got = fn(input);
    console.log(got === want ? `ok ${input}` : `FAIL ${input}: got ${got} want ${want}`);
  }
}
table(double, [[1, 2], [3, 6], [0, 0]]);
```

## Interview check

**Q: What is AAA and why keep it?**
> Arrange, Act, Assert. It makes the one behaviour under test obvious and exposes tests doing too much.

**Q: Why avoid logic in tests?**
> A test with branches can be wrong in ways nobody tests. Tests should be straight-line and obvious.

**Q: How do you test a private method?**
> Through the public API. If it deserves its own tests, it often deserves extraction into a collaborator.

**Q: What makes a test repeatable?**
> Control over time, randomness, network, order and shared state.

**Q: What is a brittle test?**
> One which fails when behaviour has not changed, usually from coupling to implementation or layout.

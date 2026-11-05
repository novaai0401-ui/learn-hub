---
title: Property-based testing with shrinking
description: Generators, invariants and the shrinker, built from scratch, then fast-check and Hypothesis.
minutes: 15
objectives:
  - Identify useful properties
  - Build a seeded generator and shrinker
  - Compare with example-based tests
---

## Explain it like I'm 10

Instead of writing a few examples by hand, property-based testing states a rule that must always be true, then tries hundreds of random inputs. When it finds a failure, it shrinks the input to the smallest one that still fails, so the bug is easy to understand.

It is like testing a sorting hat that lines children up by height. Instead of checking three classes, you invent a hundred random classes and check each line goes from short to tall. If one fails, you keep removing children until only the two who cause the trouble are left.

Tiny example: the rule "reversing a list twice gives the original list" is tried on 100 random lists. Another rule, "encode then decode gives back the input", is called a round trip. In the lesson, the rule "sorting gives an ordered list" fails on a random list of many numbers, because sort() with no comparator sorts as text. The shrinker cuts it down to just [-1, -2], which shows the bug at a glance.

Words to know:
- Property: a rule that should hold for all inputs.
- Generator: code that makes random inputs.
- Invariant: something that never changes.
- Shrinking: reducing a failing input to the smallest that still fails.
- Round trip: going there and back, like encode then decode.
- fast-check and Hypothesis: property-testing libraries for JavaScript and Python.

## From examples to properties

An example test says `sort([3,1]) == [1,3]`. A property says *for all lists, the output is ordered and a permutation of the input*. The tool generates cases. When one fails, it **shrinks** to a minimal counterexample, so you debug `[1, 0]` and not a list of 80 numbers. QuickCheck (Koen Claessen and John Hughes, ICFP 2000) began this.

Patterns for finding properties:

| Pattern | Example |
|---|---|
| Round trip | `decode(encode(x)) == x` |
| Invariant | Length preserved by sort |
| Idempotence | `normalize(normalize(x)) == normalize(x)` |
| Oracle / differential | Fast version agrees with a slow simple one |
| Algebraic | `a + b == b + a` |
| Never crashes | Any input gives a result or a defined error |

A warning: do not re-implement the function in the property. That repeats the bug.

## Build it

```typescript run
// A small deterministic PRNG: seeded, so failures reproduce.
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}
const genList = (r: () => number) =>
  Array.from({ length: Math.floor(r() * 20) }, () => Math.floor(r() * 200) - 100);

function* shrinkList(xs: number[]): Generator<number[]> {
  for (let i = 0; i < xs.length; i++) yield [...xs.slice(0, i), ...xs.slice(i + 1)]; // drop one
  for (let i = 0; i < xs.length; i++) if (xs[i] !== 0) {                              // simplify one
    const v = Math.trunc(xs[i] / 2);
    yield [...xs.slice(0, i), v, ...xs.slice(i + 1)];
  }
}
function minimise(xs: number[], fails: (x: number[]) => boolean): number[] {
  let cur = xs, steps = 0;
  outer: while (true) {
    for (const c of shrinkList(cur)) if (fails(c)) { cur = c; steps++; continue outer; }
    console.log("shrink steps:", steps);
    return cur;
  }
}
function forAll(prop: (x: number[]) => boolean, seed = 1, runs = 200) {
  const r = rng(seed);
  for (let i = 0; i < runs; i++) {
    const x = genList(r);
    if (!prop(x)) {
      console.log(`failed on run ${i + 1}, size ${x.length}`);
      return console.log("minimal:", JSON.stringify(minimise(x, (c) => !prop(c))));
    }
  }
  console.log(`passed ${runs} runs`);
}
// Bug: sort() with no comparator sorts as strings.
const isOrdered = (x: number[]) => x.every((v, i) => i === 0 || x[i - 1] <= v);
forAll((x) => isOrdered([...x].sort()));
forAll((x) => isOrdered([...x].sort((a, b) => a - b)));
```

The first failing list reduced to `[-1,-2]`, which states the bug outright: as strings, `-1` sorts before `-2`. On long inputs this reduction is what makes failures readable. The seed makes it reproducible: real tools print the seed so you can replay.

## Real tools

```typescript
import fc from "fast-check";
test("sort is ordered", () => {
  fc.assert(fc.property(fc.array(fc.integer()), (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.every((v, i) => i === 0 || s[i - 1] <= v);
  }));
});
```

```python
from hypothesis import given, strategies as st

@given(st.lists(st.integers()))
def test_sorted_is_ordered(xs):
    s = sorted(xs)
    assert all(a <= b for a, b in zip(s, s[1:]))
```

Replay matters as much as generation. fast-check runs 100 cases by default and, on failure, logs a `seed` and `path` you pass back: `fc.assert(prop, { seed, path, endOnFailure: true })` replays only the minimal counterexample. Hypothesis stores failures in `.hypothesis/examples` and replays them first; on CI its defaults derandomize, disable the 200 ms `deadline` and use no database, so runs are deterministic. `@example(...)` pins a known case, and `assume(...)` discards an input.

Java has jqwik (`@Property`, `@ForAll`). Our shrinker works on *values* after generation. Hypothesis shrinks the underlying choice sequence, which is why it keeps generator constraints automatically; ours simplifies this.

**Stateful** testing generates *sequences of commands* against a model, and is excellent at finding ordering bugs (fast-check `fc.commands`, Hypothesis `RuleBasedStateMachine`). **Fuzzing** is a close cousin aimed at crashes, usually coverage-guided. Failing seeds should be promoted to plain regression examples.

## Exercise: shrink an integer

Shrink toward 0 by repeatedly trying `0`, then halves, then `n - 1`, keeping any candidate that still fails.

```typescript exercise id=shrink
const fails = (n: number) => n >= 37;
function shrink(n: number): number {
  return n; // TODO
}
console.log(shrink(900));
```

```text expect id=shrink
37
```

```typescript solution id=shrink
const fails = (n: number) => n >= 37;
function shrink(n: number): number {
  let cur = n;
  for (;;) {
    const next = [0, Math.floor(cur / 2), cur - 1].find((c) => c < cur && c >= 0 && fails(c));
    if (next === undefined) return cur;
    cur = next;
  }
}
console.log(shrink(900));
```

## Exercise: round-trip property

Encode with run-length encoding, and find the first string in the list that breaks the round trip. Digits in the input are the bug.

```typescript exercise id=rle
const enc = (s: string) => s.replace(/(.)\1*/g, (m, c) => `${m.length}${c}`);
const dec = (s: string) => s.replace(/(\d+)(.)/g, (_, n, c) => c.repeat(Number(n)));
const inputs = ["", "aaab", "abc", "1a", "zz"];
console.log("TODO");
```

```text expect id=rle
1a
```

```typescript solution id=rle
const enc = (s: string) => s.replace(/(.)\1*/g, (m, c) => `${m.length}${c}`);
const dec = (s: string) => s.replace(/(\d+)(.)/g, (_, n, c) => c.repeat(Number(n)));
const inputs = ["", "aaab", "abc", "1a", "zz"];
console.log(inputs.find((s) => dec(enc(s)) !== s));
```

## Interview check

**Q: Property-based versus example-based?**
> Examples document specific cases cheaply. Properties explore inputs you never considered. Use both.

**Q: What is shrinking and why does it matter?**
> Reducing a failing input to a minimal one that still fails, turning noise into a readable bug report.

**Q: How do you keep property tests from being flaky in CI?**
> Log the seed, replay it, and promote found failures to pinned examples. Hypothesis has an example database and derandomizes on CI, so a PR does not fail on a brand-new random input; a scheduled job keeps exploring.

**Q: Name useful property patterns.**
> Round trip, invariants, idempotence, differential oracle, algebraic laws, and no crashes.

**Q: What is a poor property?**
> One that re-implements the code, or filters away most inputs so little is tested.

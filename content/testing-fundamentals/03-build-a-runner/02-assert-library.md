---
title: An assert library
description: Deep equality, expect matchers, error messages and matcher design.
minutes: 12
objectives:
  - Implement deep equality with its traps
  - Build a chainable expect
  - Explain why failure messages matter
---

## Explain it like I'm 10

An assertion is a check that throws an error when something is not as expected. An assert library gives you many ready-made checks with clear messages. This lesson builds one, including deep equality, which compares the insides of objects, not just whether they are the same object.

It is like checking two lunchboxes. Being the same box is one thing. Having the same food inside, in the same places, is deep equality. A good checker also tells you exactly what was different: "expected an apple, got a banana in slot 2".

Tiny example: two lists, 1, 2, 3 and 1, 2, 3, are different objects but deeply equal. Two dates that look the same need special care, because they store a time number inside. Soft assertions collect several failures and report them all at the end.

Words to know:
- Assertion: a check that throws if a condition is false.
- Matcher: a named check, like toBe or toEqual.
- Deep equality: comparing values by their contents.
- Reference equality: checking two names point to the very same object.
- Error message: the text explaining what failed and why.
- Soft assertion: a check that records a failure but keeps the test running.
- Map and Set: built-in collections of key-value pairs and unique values.

## An assertion is a throw

`assert` is a function which throws on mismatch. The runner catches. Everything else is the message quality and the equality definition.

```typescript run
function eq(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => eq((a as any)[k], (b as any)[k]));
}
function expect<T>(actual: T) {
  const make = (not: boolean) => {
    const verify = (ok: boolean, msg: string) => {
      if (ok === not) throw new Error(`expected ${JSON.stringify(actual)} ${not ? "not " : ""}${msg}`);
    };
    return {
      toBe: (w: T) => verify(Object.is(actual, w), `to be ${JSON.stringify(w)}`),
      toEqual: (w: unknown) => verify(eq(actual, w), `to equal ${JSON.stringify(w)}`),
      toThrow: () => {
        let threw = false;
        try { (actual as () => void)(); } catch { threw = true; }
        verify(threw, "to throw");
      },
    };
  };
  return { ...make(false), not: make(true) };
}
const attempt = (f: () => void) => { try { f(); console.log("pass"); } catch (e) { console.log((e as Error).message); } };
attempt(() => expect({ a: [1, 2] }).toEqual({ a: [1, 2] }));
attempt(() => expect({ a: 1 }).toBe({ a: 1 } as any));
attempt(() => expect(NaN).toBe(NaN));
attempt(() => expect(0).toBe(-0));
attempt(() => expect([1]).not.toEqual([1]));
```

Look at the output. `toBe` uses `Object.is`, so identical-looking objects fail, `NaN` equals itself, and `0` differs from `-0`. Those are exactly Jest's rules. The fourth message reads `expected 0 to be 0` because `JSON.stringify(-0)` is `"0"`, a small lesson in why matcher libraries need their own printers.

## Traps in deep equality

- Cycles recurse forever unless you track visited pairs.
- `Date`, `Map`, `Set` have no enumerable keys. Our `eq` wrongly treats all Maps as equal.
- `toEqual` in Jest ignores `undefined` properties; `toStrictEqual` does not.
- Floats: `0.1 + 0.2 !== 0.3`, so use `toBeCloseTo`.

## Good assertions

An assertion's job begins when it fails. Compare `expect(x === 5).toBe(true)` ("expected false to be true") with `expect(x).toBe(5)` ("expected 4 to be 5"). Prefer specific matchers. Fluent libraries exist for this: AssertJ in Java (`assertThat(list).containsExactly(1, 2)`), and pytest's assertion rewriting shows operands from a plain `assert`.

Hard assertions stop at first failure. **Soft assertions** collect several, which helps when checking many fields of one result (`assertAll` in JUnit 5, `expect.soft` in Playwright and Vitest).

## Exercise: handle Map, Set and Date

Extend `eq`. Each print must match.

```typescript exercise id=deep
function eq(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  // TODO: Date, Map, Set
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => eq((a as any)[k], (b as any)[k]));
}
console.log(eq(new Date(5), new Date(5)), eq(new Date(5), new Date(6)));
console.log(eq(new Map([["a", 1]]), new Map([["a", 1]])), eq(new Map([["a", 1]]), new Map([["a", 2]])));
console.log(eq(new Set([1, 2]), new Set([2, 1])), eq(new Set([1]), new Set([2])));
```

```text expect id=deep
true false
true false
true false
```

```typescript solution id=deep
function eq(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (a instanceof Date) return b instanceof Date && a.getTime() === b.getTime();
  if (a instanceof Map) {
    if (!(b instanceof Map) || a.size !== b.size) return false;
    return [...a].every(([k, v]) => b.has(k) && eq(v, b.get(k)));
  }
  if (a instanceof Set) {
    if (!(b instanceof Set) || a.size !== b.size) return false;
    return [...a].every((v) => [...b].some((w) => eq(v, w)));
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => eq((a as any)[k], (b as any)[k]));
}
console.log(eq(new Date(5), new Date(5)), eq(new Date(5), new Date(6)));
console.log(eq(new Map([["a", 1]]), new Map([["a", 1]])), eq(new Map([["a", 1]]), new Map([["a", 2]])));
console.log(eq(new Set([1, 2]), new Set([2, 1])), eq(new Set([1]), new Set([2])));
```

## Exercise: soft assertions

Collect all failures and print them after the block.

```typescript exercise id=soft
function soft(body: (check: (n: string, ok: boolean) => void) => void): string[] {
  return ["TODO"];
}
const errs = soft((check) => {
  check("id", true);
  check("name", false);
  check("age", false);
});
console.log(errs.join(","));
```

```text expect id=soft
name,age
```

```typescript solution id=soft
function soft(body: (check: (n: string, ok: boolean) => void) => void): string[] {
  const failed: string[] = [];
  body((n, ok) => { if (!ok) failed.push(n); });
  return failed;
}
const errs = soft((check) => {
  check("id", true);
  check("name", false);
  check("age", false);
});
console.log(errs.join(","));
```

## Interview check

**Q: toBe versus toEqual?**
> toBe is `Object.is`, identity for objects. toEqual compares structure recursively.

**Q: Why not `assertTrue(a == b)`?**
> The failure says only "false". Specific matchers print actual and expected.

**Q: How would you compare floats?**
> With a tolerance, or use integer minor units for money.

**Q: One assert per test?**
> The better rule is one behaviour per test. Several asserts on one outcome are fine.

**Q: How does a matcher library produce a negated form?**
> A flag flips the pass condition and the message wording, as in our `.not`.

---
title: Equivalence partitioning and boundary value analysis
description: Reducing infinite inputs to a handful of representative and edge cases.
minutes: 12
objectives:
  - Partition inputs into classes
  - Choose two- and three-value boundaries
  - Avoid combining invalid values
---

## Explain it like I'm 10

You cannot test every possible input. Equivalence partitioning groups inputs that should behave the same, so one example from each group is enough. Boundary value analysis adds tests right at the edges, where bugs love to hide.

It is like a fairground ride for ages 8 to 12. You do not test every age. Test one child under 8, one between, one over. Then test right at the edges, 7, 8, 12 and 13, because someone might have typed "greater than 8" instead of "8 or more".

Tiny example: valid ages are 8 to 12. Groups are under 8, 8 to 12, over 12. Boundary tests are 7, 8, 12 and 13. If the code wrongly says "age greater than 8", only the test with 8 catches it.

Words to know:
- Equivalence partition: a group of inputs the code should treat the same.
- Boundary: the edge between two groups.
- Boundary value analysis: testing values at and next to each edge.
- Valid and invalid input: values the code should accept or reject.
- Off-by-one error: a bug where a limit is wrong by one.
- Mutant: a deliberately changed copy of the code used to see which test catches it.

## Equivalence partitioning

Group inputs the program should treat the same; one value stands in for its class. For "age 18 to 65 gets a standard quote":

| Partition | Example | Valid |
|---|---|---|
| Below range | 10 | No |
| In range | 40 | Yes |
| Above range | 80 | No |
| Non-numeric, missing | "abc", null | No |

Assumption: if one fails, all in the class fail. That is a model, so it can be wrong; the code might special-case 42.

## Boundary value analysis

Off-by-one mistakes live at edges. Developers write `<` for `<=`. For range [18, 65]:

- **2-value BVA**: each boundary and its neighbour outside: 17, 18, 65, 66.
- **3-value BVA**: also the neighbour inside: 17, 18, 19, 64, 65, 66.

```typescript run
const correct = (a: number) => a >= 18 && a <= 65;
const offByOne = (a: number) => a > 18 && a <= 65;
const partitionOnly = [10, 40, 80];
const boundaries = [17, 18, 65, 66];
const finds = (xs: number[]) => xs.filter((x) => correct(x) !== offByOne(x));
console.log("partition values find:", finds(partitionOnly));
console.log("boundary values find:", finds(boundaries));
```

Partition values all pass against the buggy code; boundary values expose it. That is why the two go together.

## Other boundaries

Empty and single-element collections, max length, zero, negative, `MAX_SAFE_INTEGER`, end of month, leap day, DST change, Unicode (`é` as one or two code points), the first and last page of pagination, and capacity limits. Output has partitions too: which inputs produce each message?

## Do not mix invalid values

If a test submits an invalid age *and* an invalid name, the first check rejects it and the second validation never runs. Combine valid values freely but test invalid ones **one at a time**.

## Exercise: generate boundaries

Return the sorted 3-value boundaries for an inclusive range.

```typescript exercise id=bva
function boundaries(lo: number, hi: number): number[] {
  return [lo, hi]; // TODO
}
console.log(boundaries(18, 65).join(" "));
console.log(boundaries(1, 2).join(" "));
```

```text expect id=bva
17 18 19 64 65 66
0 1 2 3
```

```typescript solution id=bva
function boundaries(lo: number, hi: number): number[] {
  const all = [lo - 1, lo, lo + 1, hi - 1, hi, hi + 1];
  return [...new Set(all)].sort((a, b) => a - b);
}
console.log(boundaries(18, 65).join(" "));
console.log(boundaries(1, 2).join(" "));
```

## Exercise: which test finds the mutant

Print those inputs among the 2-value set for [1, 10] where `buggy` differs from the correct check.

```typescript exercise id=bvafind
const ok = (n: number) => n >= 1 && n <= 10;
const buggy = (n: number) => n >= 1 && n < 10;
const inputs = [0, 1, 10, 11];
console.log("TODO");
```

```text expect id=bvafind
10
```

```typescript solution id=bvafind
const ok = (n: number) => n >= 1 && n <= 10;
const buggy = (n: number) => n >= 1 && n < 10;
const inputs = [0, 1, 10, 11];
console.log(inputs.filter((n) => ok(n) !== buggy(n)).join(","));
```

## Interview check

**Q: How many tests for a field accepting 1 to 100?**
> Partitions: below, in, above, plus non-numeric. Boundaries 0, 1, 100, 101, optionally 2 and 99. About six to eight.

**Q: Why does boundary analysis work?**
> Comparison mistakes cluster at edges, and each boundary value can distinguish `<` from `<=`.

**Q: Two-value or three-value?**
> Three-value adds the inside neighbour, which catches faults such as `x == 18` written for `x >= 18`. Use it for riskier logic.

**Q: Why test invalid values one at a time?**
> Validation short-circuits, so a second invalid value hides whether its own check works.

**Q: What are the limits of partitioning?**
> It assumes uniform class behaviour, which is a guess. Reading code or using property tests challenges it.

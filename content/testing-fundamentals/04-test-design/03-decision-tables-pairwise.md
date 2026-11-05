---
title: Decision tables and pairwise testing
description: Combinations of conditions, collapsing rules, and cutting explosions with pairwise.
minutes: 11
objectives:
  - Build a decision table from a rule
  - Collapse redundant columns
  - Explain when pairwise is justified
---

## Explain it like I'm 10

When the result depends on several conditions together, a decision table lists every combination and the expected outcome. When there are too many combinations, pairwise testing picks a smaller set where every pair of values still appears at least once.

It is like a school's rule for a free lunch: you get one if you are under 10, or if your family has a voucher. A table with every yes and no combination makes sure no case is forgotten. Some rows can be merged when one condition does not matter.

Tiny example: 3 settings, each with 3 choices, give 27 combinations. A pairwise set can cover every pair of choices with about 9 tests. Most bugs involve one or two settings together, so this catches most of them for a third of the work.

Words to know:
- Condition: a yes or no question that affects the result.
- Decision table: a grid of condition combinations and the expected result.
- Rule: one column or row of the table.
- Collapse: merging rules where a condition does not matter.
- Pairwise testing: covering every pair of values at least once.
- Combinatorial explosion: combinations growing far too fast to test them all.

## Decision tables

When behaviour depends on *combinations* of conditions, enumerate them. Free shipping: member, or order at least 50, but never for a remote address.

| Rule | R1 | R2 | R3 | R4 | R5 |
|---|---|---|---|---|---|
| Remote | Y | N | N | N | N |
| Member | - | Y | Y | N | N |
| Order >= 50 | - | Y | N | Y | N |
| Free shipping | No | Yes | Yes | Yes | No |

`-` means "does not matter", which is how eight combinations collapse. The table exposes gaps in specifications: writing it often forces a question for the product owner.

```typescript run
const free = (remote: boolean, member: boolean, big: boolean) => !remote && (member || big);
const bools = [true, false];
for (const r of bools) for (const m of bools) for (const b of bools)
  console.log(`remote=${r} member=${m} big=${b} -> ${free(r, m, b)}`);
```

## Pairwise (all-pairs)

Five settings with four values each gives 1024 combinations. NIST research by Rick Kuhn found most software faults involve only one or two interacting factors. So cover every *pair* of values at least once. That usually needs a few dozen tests at most. Tools include PICT (Microsoft) and AllPairs.

Risk: a three-way interaction can escape. Keep explicit tests for known risky combinations.

```typescript run
// 3 factors with 2 values: 8 full combinations, but 4 rows cover every pair.
const rows = [["chrome","win","en"],["chrome","mac","de"],["firefox","win","de"],["firefox","mac","en"]];
const pairs = new Set<string>();
for (const r of rows) for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) pairs.add(`${i}:${r[i]}|${j}:${r[j]}`);
console.log(rows.length, "rows cover", pairs.size, "of 12 pairs");
```

## Exercise: collapse rules

A condition that never changes the outcome can be collapsed to `-`. Print `irrelevant` if `fee` never depends on `gift`, else `relevant`.

```typescript exercise id=dec
const fee = (gift: boolean, express: boolean) => (express ? 10 : 0);
function relevance(): string {
  return "TODO";
}
console.log(relevance());
```

```text expect id=dec
irrelevant
```

```typescript solution id=dec
const fee = (gift: boolean, express: boolean) => (express ? 10 : 0);
function relevance(): string {
  const same = [true, false].every((e) => fee(true, e) === fee(false, e));
  return same ? "irrelevant" : "relevant";
}
console.log(relevance());
```

## Exercise: count pair coverage

How many rows of a full combination of 3 × 3 × 2 exist, and how many pairs must pairwise cover?

```typescript exercise id=pairs
const sizes = [3, 3, 2];
console.log("TODO");
```

```text expect id=pairs
full=18 pairs=21
```

```typescript solution id=pairs
const sizes = [3, 3, 2];
const full = sizes.reduce((a, b) => a * b, 1);
let pairs = 0;
for (let i = 0; i < sizes.length; i++) for (let j = i + 1; j < sizes.length; j++) pairs += sizes[i] * sizes[j];
console.log(`full=${full} pairs=${pairs}`);
```

## Interview check

**Q: When do you use a decision table?**
> When several conditions combine into different outcomes, such as eligibility or pricing rules.

**Q: How do you shrink a decision table?**
> Merge columns where a condition does not affect the outcome.

**Q: What is pairwise testing based on?**
> The empirical finding that most faults come from one or two factors interacting.

**Q: When is pairwise wrong?**
> Safety-critical logic or a known higher-order interaction. Add those combinations or use stronger t-way coverage.

**Q: How do decision tables link to BDD?**
> Each rule column maps to an example, and a Scenario Outline's Examples table often comes straight from it.

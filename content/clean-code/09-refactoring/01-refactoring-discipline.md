---
title: The refactoring discipline
description: Behaviour preservation, small steps, parallel change, and what regressions come from.
minutes: 9
objectives:
  - Define behaviour preservation precisely
  - Use the preparatory refactoring workflow
  - Run an expand, migrate, contract change
---

## Explain it like I'm 10

Refactoring means changing the inside of code to make it cleaner without changing what it does from the outside. The discipline is doing it in small, safe steps, checking after each one that behaviour is still the same.

Think of rearranging furniture in a room while guests are still using it. You move one chair at a time and make sure nobody falls over, rather than tipping everything out at once.

Tiny example: before touching a report function, save its output for 3 sample inputs. After each tiny change, run it again; if any output differs by even one character, undo the last step.

Words to know:
- **Observable behaviour**: what callers, users and other systems can see; this must stay the same.
- **Small steps**: changes so small that each is easy to check and undo.
- **Golden check**: comparing new output against saved, known-good output.
- **Parallel change (expand and contract)**: add the new way, move users over, then remove the old way.
- **Refactor versus feature**: never mix the two in one step, or you cannot tell which broke things.

## Precisely what stays the same

Refactoring keeps **observable behaviour** relied on by callers. That can include what you did not expect: error messages parsed by a client, ordering, timing, floating-point rounding (Hyrum's law: with enough users, every observable behaviour
is depended on by somebody).

## How to work

1. Tests green.
2. One small move, ideally an IDE automated refactoring.
3. Tests green. Commit.
4. Separate refactor commits from behaviour commits, so reviewers can check them differently.

Kent Beck's line captures it: first make the change easy, then make the easy change. That is **preparatory refactoring**. Other times to refactor: when you learn something while reading, and on the third repetition.

Fowler's **two hats** image helps: at any moment you are either adding function or refactoring, never both, and you change hats on purpose. The **boy scout rule**, leaving code a little better than you found it, is the small daily form of this. Keep it inside the code you are already touching, or the diff grows and review suffers.

Most regressions come from mixed commits, missing tests, and big-batch rewrites.

## Parallel change

For anything with callers you cannot change in a single commit: **expand** (add the new alongside old), **migrate** callers, **contract** (delete old).

```typescript run
// Expand: new takes cents, old kept as a shim
function chargeCents(cents: number) { return `charged ${cents}`; }
/** @deprecated use chargeCents */
function charge(dollars: number) { return chargeCents(Math.round(dollars * 100)); }
// Migrate callers one by one; both paths match
console.log(charge(1.5), "|", chargeCents(150));
// Contract: delete charge when no callers remain
```

## Exercise: golden check

A safety net: run old and new on the same inputs and print any mismatches. Implement `mismatches`. Note the new function behaves differently at zero and below.

```typescript exercise id=golden
const oldFee = (n: number) => (n <= 0 ? 0 : n * 2 + 1);
const newFee = (n: number) => n * 2 + 1;
function mismatches(a: (n: number) => number, b: (n: number) => number, inputs: number[]) {
  return [] as number[]; // TODO: inputs where a and b differ
}
console.log(mismatches(oldFee, newFee, [-1, 0, 1, 2]).join(","));
```

```text expect id=golden
-1,0
```

```typescript solution id=golden
const oldFee = (n: number) => (n <= 0 ? 0 : n * 2 + 1);
const newFee = (n: number) => n * 2 + 1;
function mismatches(a: (n: number) => number, b: (n: number) => number, inputs: number[]) {
  return inputs.filter((n) => a(n) !== b(n));
}
console.log(mismatches(oldFee, newFee, [-1, 0, 1, 2]).join(","));
```

## Interview check

**Q: Common cause of refactoring regressions, and prevention?**
> Mixing behaviour change with cleanup, without tests. Pin behaviour first, use small commits, and separate concerns.

**Q: What is Hyrum's law?**
> With enough users, all observable behaviour gets depended on, documented or not.

**Q: What is parallel change?**
> Expand, migrate, contract, so each step ships safely.

**Q: Refactor in the same PR as a feature?**
> Prefer a preparatory PR or separate commits, so reviewers can verify no behaviour changed.

**Q: Rewrite or refactor?**
> Usually refactor incrementally. Rewrites lose hidden knowledge and pause value delivery. Rewrite small, well-bounded parts behind a seam.

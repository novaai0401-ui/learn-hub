---
title: Size, focus and levels of abstraction
description: Why one level of abstraction matters more than a line limit, and when not to split.
minutes: 12
objectives:
  - Keep one level of abstraction per function
  - Split by reason to change, not by line count
  - Recognise over-splitting
---

## Explain it like I'm 10

A function should do one job, and every line inside it should be at about the same "zoom level". When a function mixes big steps and tiny details, the reader has to keep jumping up and down to follow it.

Think of a recipe. "Make the sauce, cook the pasta, mix them" is one level. If step two suddenly says "turn the knob 37 degrees clockwise", you lose the story. The tiny details belong in their own small recipe.

Tiny example: `checkout()` that says `validateCart(); chargeCard(); sendReceipt();` reads like a story. If it also had 20 lines of string formatting for the receipt in the middle, you would pull those out into `formatReceipt()`.

Words to know:
- **Level of abstraction**: how big-picture or how detailed a step is.
- **Extract function**: moving some lines into a new, named function.
- **Splitting too far**: cutting code into so many tiny pieces that the story gets lost.
- **Inlining**: the compiler or runtime pasting a small function back in, so extra functions rarely cost speed.

Where the picture stops working: there is no magic line count; the test is one job at one level.

Guard clauses and a first pass are covered in [Naming and functions](/learn/design-principles/09-clean-code-and-refactoring/01-naming-and-functions).
Here we go deeper on what "does one thing" means.

## The useful test

"Does one thing" is vague. A sharper test: **can you describe the function in one sentence without "and", at one level of
abstraction?** Mixing levels is what hurts: a function that talks about business policy on one line and string escaping
on the next forces the reader to change altitude constantly.

```typescript run
type Line = { sku: string; qty: number; unitCents: number };

// Before: policy, arithmetic and formatting interleaved
function receiptV1(lines: Line[]) {
  let t = 0;
  for (const l of lines) t += l.qty * l.unitCents;
  if (t > 10000) t = Math.round(t * 0.95);
  return "TOTAL: $" + (t / 100).toFixed(2);
}

// After: the top function reads as the policy; details sit one level down
const subtotal = (lines: Line[]) => lines.reduce((sum, l) => sum + l.qty * l.unitCents, 0);
const applyBulkDiscount = (cents: number) => (cents > 10000 ? Math.round(cents * 0.95) : cents);
const formatDollars = (cents: number) => "$" + (cents / 100).toFixed(2);
function receipt(lines: Line[]) {
  return `TOTAL: ${formatDollars(applyBulkDiscount(subtotal(lines)))}`;
}

const order = [{ sku: "a", qty: 3, unitCents: 4000 }];
console.log(receiptV1(order), receipt(order));
```

12000 cents qualifies, so 5% off gives 11400, that is $114.00.

## When not to split

Each extraction adds a name to learn and a jump to make. Splitting helps when the piece has a meaningful name and hides
detail. It hurts when the pieces only make sense together, and when reading requires bouncing through six one-line
functions that share mutable state. A 60-line linear function with clear stages can be clearer than twelve fragments.
Ousterhout's term for this is a **shallow module**: the interface is nearly as complicated as the implementation.

## Exercise: extract by level

Refactor `report` into `parse`, `summarise`, and `render` helpers. Output must not change. The final line checks that `report` calls all three helpers and no longer does any splitting or looping itself.

```typescript exercise id=levels
function report(csv: string) {
  const rows = csv.split("\n").map((r) => r.split(","));
  let sum = 0;
  for (const r of rows) sum += Number(r[1]);
  return `${rows.length} rows, sum ${sum}`;
}
console.log(report("a,10\nb,20\nc,5"));
const body = report.toString();
console.log(["parse", "summarise", "render"].every((name) => body.includes(name + "(")), /\bsplit\b|\bfor\b/.test(body));
function parse() {} function summarise() {} function render() {} // TODO: replace these stubs with real helpers
```

```text expect id=levels
3 rows, sum 35
true false
```

```typescript solution id=levels
type Row = { name: string; value: number };
function parse(csv: string): Row[] {
  return csv.split("\n").map((line) => {
    const [name, value] = line.split(",");
    return { name, value: Number(value) };
  });
}
function summarise(rows: Row[]) {
  return { count: rows.length, sum: rows.reduce((s, r) => s + r.value, 0) };
}
function render(s: { count: number; sum: number }) {
  return `${s.count} rows, sum ${s.sum}`;
}
function report(csv: string) {
  return render(summarise(parse(csv)));
}
console.log(report("a,10\nb,20\nc,5"));
const body = report.toString();
console.log(["parse", "summarise", "render"].every((name) => body.includes(name + "(")), /\bsplit\b|\bfor\b/.test(body));
```

## Interview check

**Q: Is there a right function length?**
> No fixed number. The signals are mixed abstraction levels, multiple reasons to change, and needing comments to separate stages.

**Q: What is a level of abstraction?**
> How close a statement is to the problem domain versus mechanism. `applyDiscount` and `str.charAt` are different levels.

**Q: When does splitting make code worse?**
> When pieces have no independent meaning, share state, or force jumping around. That produces shallow functions.

**Q: How does extraction help testing?**
> Pure pieces such as `subtotal` can be tested without setting up the whole flow.

**Q: Does extraction hurt performance?**
> Rarely measurably; JITs inline small functions. Measure before arguing either way, and see the performance lesson later in this track.

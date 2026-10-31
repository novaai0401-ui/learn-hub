---
title: Comments that earn their place
description: Why over what, the comment types that help, and the argument with the no-comments school.
minutes: 10
objectives:
  - Separate useful comments from noise
  - Write interface comments and constraint comments
  - Detect stale or commented-out code
---

## The two extremes

One school says a comment is a failure to express yourself in code. Ousterhout's school says comments carry information code
cannot, and "self-documenting code" is often an excuse. Both have a point. Code states **what** happens. It cannot state **why this
and not the obvious alternative**, what a caller may rely on, or what an external system forced on you.

| Keep | Example |
|---|---|
| Why, non-obvious decision | `// Sorted first: the vendor API rejects unsorted batches` |
| Interface contract | `/** Throws RangeError if qty < 1. Safe to retry. */` |
| Warning of consequence | `// Not thread-safe: caller holds the lock` |
| Tracked TODO | `// TODO(PAY-812): remove after migration` |
| Legal, or a reference | link to the RFC section or the bug |

| Remove | Why |
|---|---|
| Repeats code (`// increment i`) | adds reading and can drift |
| Commented-out code | version control remembers it |
| Journal or author headers | `git log` and `git blame` do this |
| Comment explaining a bad name | rename instead |

```typescript run
// Noise
let r = 1; // set r to 1

// Replaced by a name
const SESSION_TTL_SECONDS = 60 * 30;

// A real why: no name could say this
// 429s from the vendor carry no Retry-After, so we back off from their documented 1 req/s limit.
const VENDOR_MIN_DELAY_MS = 1000;

console.log(r, SESSION_TTL_SECONDS, VENDOR_MIN_DELAY_MS);
```

Python has docstrings at runtime, and Java uses Javadoc; both are tool-read contracts:

```python run
def split_cents(total, parts):
    """Divide total into parts that sum exactly to total.

    Earlier parts receive the extra cent, so rounding never loses money.
    """
    base, extra = divmod(total, parts)
    return [base + (1 if i < extra else 0) for i in range(parts)]

print(split_cents(100, 3), split_cents.__doc__.splitlines()[0])
```

## Exercise: a comment smell detector

Given source lines, print the 1-based numbers of lines with commented-out code: a `//` comment whose text ends in `;` or `{` or `}`.

```typescript exercise id=dead
const source = [
  "const a = 1;",
  "// const b = 2;",
  "// the vendor needs this order",
  "//if (a) {",
  "console.log(a); // log it",
];
function commentedOutLines(lines: string[]): number[] {
  return []; // TODO
}
console.log(commentedOutLines(source).join(","));
```

```text expect id=dead
2,4
```

```typescript solution id=dead
const source = [
  "const a = 1;",
  "// const b = 2;",
  "// the vendor needs this order",
  "//if (a) {",
  "console.log(a); // log it",
];
function commentedOutLines(lines: string[]): number[] {
  return lines.flatMap((line, i) => (/^\s*\/\/.*[;{}]\s*$/.test(line) ? [i + 1] : []));
}
console.log(commentedOutLines(source).join(","));
```

## Interview check

**Q: Are comments a code smell?**
> Comments that compensate for unclear code are. Comments stating why, contracts, or constraints are valuable.

**Q: What can code never say?**
> Why alternatives were rejected, and external constraints or guarantees to callers.

**Q: Why delete commented-out code?**
> Readers cannot tell if it matters, and it rots. History holds it.

**Q: How do you stop comments going stale?**
> Keep them near the code, review them, prefer executable forms like tests and types, and write about stable intent rather than mechanics.

**Q: Where do TODOs go wrong?**
> Untracked ones live forever. Link a ticket and owner, or have a lint rule require it.

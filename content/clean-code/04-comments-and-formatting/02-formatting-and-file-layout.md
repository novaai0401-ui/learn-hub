---
title: Formatting and file layout
description: Vertical order, density, and consistency handed to tools.
minutes: 7
objectives:
  - Arrange files so they read top down
  - Use blank lines and grouping as meaning
  - Hand formatting to automation
---

## Explain it like I'm 10

Formatting is how code looks on the screen: spacing, line breaks, order of things in a file. It does not change what the program does, but it changes how fast people can read it. The best answer is usually to let a tool format everything the same way, so nobody argues.

Think of a library. Books sorted by topic are easy to find. Books dumped in a pile by colour are not. Sorting does not change the books, but it saves everyone time.

Tiny example: a team argues for 30 minutes about tabs versus spaces. A formatter like Prettier settles it in 0 minutes, forever.

Words to know:
- **Formatter**: a tool that rewrites code layout automatically, such as Prettier, Black or google-java-format.
- **Group by feature**: keeping files for one feature together instead of all "models" in one folder.
- **`utils` file**: a catch-all file of unrelated helpers that tends to grow messy.
- **Caller above callee**: putting the function that uses another above it, so a file reads top to bottom.
- **Line length**: how long one line can get before it is hard to read.

## Layout carries meaning

Readers use shape before they read words. Blank lines separate thoughts. Related lines belong close together. Callers read
best above callees, so a file reads like an article: headline, then detail. In languages with hoisting or forward references
(TS function declarations, Java methods) this is free. Python requires definitions before **execution**, not before the
enclosing function's text, so a `main()` at the top called at the bottom is fine.

```python run
def main():
    print(summary([3, 4]))

def summary(values):
    return f"total={total(values)}"

def total(values):
    return sum(values)

main()
```

## Rules that matter

- Declare variables near first use.
- Exported API first; helpers below.
- Group by feature rather than by technical type once a project grows: `checkout/price.ts` beats `utils/price.ts`.
- Beware `utils` folders: they have no cohesion and become dumps.
- Line width near 80 to 120, because side-by-side diffs need it.

**Consistency beats preference.** Formatting debates are resolved by Prettier, Black or Ruff format, and google-java-format
(see the tooling lesson). The value is not that the format is best. It is that **diffs contain only real changes**.

## Exercise: a line-length check

Print the 1-based line numbers longer than `max`.

```typescript exercise id=width
const text = "short\n" + "x".repeat(101) + "\nmedium line\n" + "y".repeat(100);
function tooLong(src: string, max: number): number[] {
  return []; // TODO
}
console.log(tooLong(text, 100).join(","));
```

```text expect id=width
2
```

```typescript solution id=width
const text = "short\n" + "x".repeat(101) + "\nmedium line\n" + "y".repeat(100);
function tooLong(src: string, max: number): number[] {
  return src.split("\n").flatMap((line, i) => (line.length > max ? [i + 1] : []));
}
console.log(tooLong(text, 100).join(","));
```

## Interview check

**Q: Why does a formatter matter if style does not affect behaviour?**
> It removes review noise, merge conflicts, and debate.

**Q: Group by type or by feature?**
> By feature as projects grow; things that change together stay together.

**Q: What is wrong with `utils.ts`?**
> No cohesion. It collects unrelated code and its name predicts nothing.

**Q: How do you introduce a formatter in an old repo?**
> One mechanical commit, listed in `.git-blame-ignore-revs`, then enforce in CI.

**Q: Why order callers above callees?**
> The reader gets the outline first and only descends for details they need.

---
title: Formatting and file layout
description: Vertical order, density, and consistency handed to tools.
minutes: 7
objectives:
  - Arrange files so they read top down
  - Use blank lines and grouping as meaning
  - Hand formatting to automation
---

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

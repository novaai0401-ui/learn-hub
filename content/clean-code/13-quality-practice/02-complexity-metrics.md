---
title: Complexity metrics
description: Cyclomatic and cognitive complexity computed by hand, plus coupling metrics and their abuse.
minutes: 12
objectives:
  - Compute cyclomatic complexity
  - Compute cognitive complexity for simple code
  - Explain why metric targets get gamed
---

## Explain it like I'm 10

Complexity metrics are numbers that try to measure how hard code is to understand or test. Two common ones are cyclomatic complexity, which counts paths through code, and cognitive complexity, which also punishes deep nesting. They are hints, not verdicts.

Think of a maze. Counting the forks tells you how many routes exist. But a maze with forks inside forks inside forks feels much harder than one with the same forks in a row. Cognitive complexity tries to capture that feeling.

Tiny example: a function with 3 separate ifs has cyclomatic complexity 4. Put those 3 ifs inside each other and cyclomatic stays 4, but cognitive complexity goes up because each deeper level adds more.

Words to know:
- **Cyclomatic complexity**: the number of independent paths, roughly decisions plus one.
- **Cognitive complexity**: a score for how hard code is to read, with nesting penalties.
- **Decision point**: an if, loop, case, or logical and/or.
- **Threshold**: a limit above which a tool warns.
- **Goodhart's law**: once a number becomes a target, people game it.

## Cyclomatic complexity

Thomas McCabe, 1976. It counts independent paths: 1 plus decision points. It approximates how many test cases cover branches. Weakness: a flat `switch` of 30 cases scores 31 and is trivial to read.

## Cognitive complexity

Created by G. Ann Campbell at SonarSource. It models reader effort: +1 for each break in linear flow, plus a **nesting** increment. Sequences of the same logical operator cost one in total, so `a && b && c` costs 1 but `a && b || c` costs 2. `else` and `else if` each cost 1 with no nesting charge, and recursion costs 1. Early `return` costs nothing, which is why guard clauses score well. Rule S3776 in Sonar flags functions above a threshold (default 15 for most languages).

```typescript run
// Both have 3 decision points, so cyclomatic complexity 4.
function flat(a: boolean, b: boolean, c: boolean) {
  if (a) return 1;   // +1
  if (b) return 2;   // +1
  if (c) return 3;   // +1
  return 0;          // cognitive 3
}
function nested(a: boolean, b: boolean, c: boolean) {
  if (a) {           // +1
    if (b) {         // +2 (nesting 1)
      if (c) return 3; // +3 (nesting 2)
    }
  }
  return 0;          // cognitive 6
}
console.log(flat(false, true, false), nested(true, true, true));
```

ESLint's `complexity` rule is cyclomatic, and it counts more than the textbook list: `?.`, default parameter values and logical assignments all add a branch. Its default limit is 20, and the `variant: "modified"` option charges a `switch` 1 regardless of its cases. So the same function can score differently in ESLint and in a hand count, and a threshold only means something relative to one tool.

Other metrics: **lines of code**, **fan-in and fan-out**, afferent and efferent coupling, instability, **churn**, and hot spots. Maintainability Index is a formula that is widely criticised and hard to act on. Teams can also track DORA metrics for delivery.

**Goodhart's law:** when a measure becomes a target, it stops being a good measure. Splitting a function to hit a number can scatter logic. Use metrics as prompts, on trends and hot spots.

## Exercise: cyclomatic counter

Count decision tokens in a snippet: `if`, `for`, `while`, `case`, `catch`, `&&`, `||`, `?` (ignore `?.` and `??` for simplicity, although real tools may count them), then add 1.

```typescript exercise id=cyclo
const snippet = `if (a && b) { for (;;) {} } else { x = c ? 1 : 2; } y = d?.e ?? f;`;
function cyclomatic(src: string): number {
  return 1; // TODO
}
console.log(cyclomatic(snippet));
```

```text expect id=cyclo
5
```

```typescript solution id=cyclo
const snippet = `if (a && b) { for (;;) {} } else { x = c ? 1 : 2; } y = d?.e ?? f;`;
function cyclomatic(src: string): number {
  const decisions = src.match(/\b(if|for|while|case|catch)\b|&&|\|\||\?(?![.?])(?<!\?\?)/g) ?? [];
  return decisions.length + 1;
}
console.log(cyclomatic(snippet));
```

Decisions: `if`, `&&`, `for`, `?`, so 4 + 1 = 5.

## Exercise: nesting-aware scorer

Input lists nesting levels of structures. Each costs `1 + level`. Print totals.

```typescript exercise id=cognitive
const score = (levels: number[]) => 0; // TODO
console.log(score([0, 0, 0]), score([0, 1, 2]));
```

```text expect id=cognitive
3 6
```

```typescript solution id=cognitive
const score = (levels: number[]) => levels.reduce((sum, level) => sum + 1 + level, 0);
console.log(score([0, 0, 0]), score([0, 1, 2]));
```

## Interview check

**Q: Cyclomatic versus cognitive?**
> Cyclomatic counts paths and relates to testing. Cognitive models reading effort and penalises nesting.

**Q: A 30-case switch has what scores?**
> Cyclomatic about 31; cognitive about 1 for the switch. It is easy to read.

**Q: Would you enforce a complexity gate?**
> On new code as a warning or soft gate, with an escape hatch and review, not a blanket hard stop.

**Q: What is Goodhart's law here?**
> Targeted metrics get gamed, such as by splitting functions without reducing real complexity.

**Q: How do you choose where to invest?**
> Complexity combined with churn and defects.

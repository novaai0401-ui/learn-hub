---
title: How coverage works
description: Statement, branch, condition, MC/DC and path coverage, with an instrumenting counter.
minutes: 13
objectives:
  - Define the coverage kinds
  - Build a coverage counter
  - Know V8 versus Istanbul
---

## Explain it like I'm 10

Code coverage measures how much of your code ran during tests. There are several kinds: lines run, both sides of each if taken, each condition tried true and false, and more. Tools count this by quietly adding counters to your code.

It is like a museum guide with a map. Each room you walk through gets ticked. Visiting every room is statement coverage. Taking both doors out of every room is branch coverage. You could visit every room yet never try the second door.

Tiny example: "if age over 18, say adult". One test with age 20 runs every line, 100 percent statement coverage. But the "not adult" side was never tried, so branch coverage is only 50 percent.

Words to know:
- Coverage: the share of code exercised by tests.
- Statement coverage: lines or statements that ran.
- Branch coverage: each way out of every decision taken.
- Condition coverage: each part of a decision tried as true and false.
- MC/DC: showing each condition on its own changes the decision.
- Path coverage: every route through the code.
- Instrumentation: adding counters to code to see what runs.

## The kinds

| Metric | Requires |
|---|---|
| Line / statement | Each line or statement ran |
| Branch | Each outcome of each decision ran |
| Condition | Each boolean sub-expression was true and false |
| MC/DC | Each condition shown to independently affect the decision (required for the highest DO-178C avionics level) |
| Path | Every route through the function; explodes combinatorially |
| Function | Each function was called |

## How tools count

Instrumentation inserts counters. **Istanbul** rewrites source AST. **V8 coverage** comes from the engine (`c8`, `--coverage.provider=v8`, and Vitest remaps it to source). JaCoCo instruments Java bytecode; coverage.py traces lines (with `--branch` for branches).

```typescript run
const hits = new Map<string, number>();
const hit = (id: string) => hits.set(id, (hits.get(id) ?? 0) + 1);
const ALL = ["s1", "if:true", "if:false", "s2", "s3"];
function fee(amount: number) {     // instrumented by hand
  hit("s1");
  if (amount > 100) { hit("if:true"); hit("s2"); return 0; }
  hit("if:false");
  hit("s3");
  return 5;
}
function report(label: string) {
  const covered = ALL.filter((x) => hits.has(x)).length;
  console.log(`${label}: ${covered}/${ALL.length}, missing ${ALL.filter((x) => !hits.has(x)).join() || "none"}`);
}
fee(50); report("after fee(50)");
fee(150); report("after fee(150)");
```

## Statement can be full while branch is not

```typescript run
const lines = new Set<string>(), branches = new Set<string>();
function discount(member: boolean) {
  let d = 0; lines.add("a");
  if (member) { branches.add("T"); d = 10; lines.add("b"); } else branches.add("F");
  return d;
}
discount(true);
console.log(`lines ${lines.size}/2, branches ${branches.size}/2`);
```

The implied `else` has no line. Prefer branch coverage.

## MC/DC

For `a && b`, need three tests rather than four: (T,T)=T, (F,T)=F, (T,F)=F. Each condition flips the result with the other fixed. It grows as n+1 tests, against 2^n.

## Exercise: instrument a condition

For `a || b`, list which conditions got both true and false.

```typescript exercise id=cond
const runs = [[true, false], [false, false]];
const seen = { a: new Set<boolean>(), b: new Set<boolean>() };
// TODO: record values
console.log(`a=${seen.a.size === 2} b=${seen.b.size === 2}`);
```

```text expect id=cond
a=true b=false
```

```typescript solution id=cond
const runs = [[true, false], [false, false]];
const seen = { a: new Set<boolean>(), b: new Set<boolean>() };
for (const [a, b] of runs) { seen.a.add(a); seen.b.add(b); }
console.log(`a=${seen.a.size === 2} b=${seen.b.size === 2}`);
```

## Interview check

**Q: Statement versus branch coverage?**
> Statement requires each line run; branch requires each decision outcome, including implicit elses. Branch is stronger.

**Q: What is MC/DC?**
> Each condition must be shown to independently change the decision, used in avionics.

**Q: Why is path coverage impractical?**
> Paths multiply with each branch and loops make them unbounded.

**Q: How does a tool measure coverage?**
> Instrumented counters or engine-level profiling.

**Q: V8 versus Istanbul?**
> V8 is native and fast but needs source mapping; Istanbul instruments ASTs. Vitest's AST remapping narrowed the difference.

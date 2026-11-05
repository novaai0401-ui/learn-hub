---
title: The test pyramid
description: Why Cohn's pyramid exists, the ice-cream cone, and sizing tests by resources rather than name.
minutes: 11
objectives:
  - Explain the economics behind the pyramid
  - Spot the ice-cream cone
  - Use Google's small, medium, large sizes
---

## Explain it like I'm 10

The test pyramid is a picture of how many tests of each kind to have. Lots of small fast tests at the bottom, fewer medium ones in the middle, and only a few big slow ones at the top. Doing the opposite, with mostly slow tests, is called the ice-cream cone.

It is like building a pyramid of blocks. A wide base of small light blocks keeps it steady. Putting the biggest heaviest blocks at the bottom with tiny ones on top makes it wobble.

Tiny example: 200 tests that each take a hundredth of a second, 30 that take one second, and 5 that take a minute. The whole set runs in a few minutes. Names like "unit" can lie, so you sort tests by what they really use: memory only (small), the local machine such as a database on localhost (medium), or several machines (large).

Words to know:
- Test pyramid: many fast small tests, fewer slow big ones.
- Unit test: a small test of one piece of code.
- Integration test: a test of several parts working together.
- End-to-end test: a test of the whole system as a user would use it.
- Ice-cream cone: the upside-down shape with too many slow tests.
- Test size: Google's small, medium and large, set by the resources a test may use, like disk, localhost or other machines.

## The idea

Mike Cohn's pyramid (from *Succeeding with Agile*, 2009) has three layers: unit, service, UI. Martin Fowler's restatement of the rule: the higher you go, the fewer tests you should have. Push each check as far down as it can go, and delete high-level tests that duplicate lower-level ones.

The reasoning is economic, not aesthetic:

| Layer | Speed | Flake risk | Failure tells you | Realism |
|---|---|---|---|---|
| Unit | ms | Very low | Exactly which logic | Low |
| Service / integration | 10s of ms to s | Medium | A subsystem | Medium |
| UI / end to end | s to min | High | "Something is wrong" | High |

The inverted shape, many manual and UI tests and few unit tests, is the **ice-cream cone**. It is slow, flaky and expensive.

```typescript run
// Suite time for the same 1000 tests in two shapes (seconds per test by layer).
const time = (u: number, i: number, e: number) => u * 0.005 + i * 0.2 + e * 10;
console.log("pyramid   ", time(800, 180, 20), "s");
console.log("ice cream ", time(100, 200, 700), "s");
```

## Names lie, so measure resources

"Unit" and "integration" mean different things to different teams. Google's *Software Engineering at Google* classifies tests by **size**, the resources a test may use:

- **Small**: one process, in practice one thread, no sleep, no I/O.
- **Medium**: one machine; localhost network allowed.
- **Large**: multiple machines.

Scope (how much code is validated) is a separate axis. A size definition is enforceable by tooling, and it correlates with flakiness: Google's 2017 Testing Blog post (Listfield) reported 0.5% of small, 1.6% of medium and 14% of large tests flaky over a week. The same post found binary size and RAM use track flakiness well, and that tools such as WebDriver look flakier mostly because those tests are larger.

## Where the pyramid is weak

Heavy unit testing of thin glue code gives you solitary tests full of mocks that break on refactor and miss integration bugs. Modern containers made real databases cheap to start, which moved the economics. The next lesson covers responses to that.

## Exercise: classify and report shape

Classify each test by its resources and print counts. Network to another machine is `large`; localhost or disk is `medium`; else `small`.

```typescript exercise id=size
type T = { name: string; disk?: boolean; localhost?: boolean; remote?: boolean };
const tests: T[] = [
  { name: "tax" }, { name: "parser" }, { name: "repo", localhost: true },
  { name: "cache", disk: true }, { name: "checkout", remote: true },
];
function size(t: T): string {
  return "small"; // TODO
}
const counts: Record<string, number> = { small: 0, medium: 0, large: 0 };
for (const t of tests) counts[size(t)]++;
console.log(`small=${counts.small} medium=${counts.medium} large=${counts.large}`);
```

```text expect id=size
small=2 medium=2 large=1
```

```typescript solution id=size
type T = { name: string; disk?: boolean; localhost?: boolean; remote?: boolean };
const tests: T[] = [
  { name: "tax" }, { name: "parser" }, { name: "repo", localhost: true },
  { name: "cache", disk: true }, { name: "checkout", remote: true },
];
function size(t: T): string {
  if (t.remote) return "large";
  if (t.disk || t.localhost) return "medium";
  return "small";
}
const counts: Record<string, number> = { small: 0, medium: 0, large: 0 };
for (const t of tests) counts[size(t)]++;
console.log(`small=${counts.small} medium=${counts.medium} large=${counts.large}`);
```

## Interview check

**Q: Why is the pyramid shaped that way?**
> Lower tests are faster, more stable and pinpoint failures. Higher ones are realistic but costly. So cover logic low and confirm wiring with a few high tests.

**Q: What is the ice-cream cone and how do you fix it?**
> A suite dominated by UI and manual tests. Identify what each slow test verifies, push logic checks down, keep a small set of critical journeys.

**Q: What is a unit?**
> It is contested. It may be a function, a class or a behaviour. I prefer "a unit of behaviour, run fast and in isolation from other tests".

**Q: Why are size labels better than unit or integration?**
> They are objective, enforceable and predict speed and flakiness.

**Q: Is the pyramid still right?**
> As an economic principle, yes. As fixed ratios, no. The right shape follows architecture and risk.

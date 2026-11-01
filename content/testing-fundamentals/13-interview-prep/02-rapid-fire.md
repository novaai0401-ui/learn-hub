---
title: Rapid-fire drill
description: Short answers against the clock.
minutes: 12
objectives:
  - Recall definitions instantly
---

**Q: AAA?**
> Arrange, Act, Assert.

**Q: FIRST?**
> Fast, Independent, Repeatable, Self-validating, Timely.

**Q: Boundaries for [1,100], 2-value?**
> 0, 1, 100, 101.

**Q: What does `Object.is(NaN, NaN)` return?**
> true.

**Q: 0-switch coverage?**
> Each single transition once.

**Q: Shrinking?**
> Reducing a failing input to a minimal one.

**Q: Who coined test double?**
> Gerard Meszaros.

**Q: Green strategies?**
> Fake it, triangulate, obvious implementation.

**Q: Top TPP transformation?**
> No code to code using nil.

**Q: Example mapping colours?**
> Yellow story, blue rule, green example, red question.

**Q: Does Cucumber match on Given?**
> No.

**Q: What is a pickle?**
> A compiled executable scenario.

**Q: What is the Cucumber World?**
> A per-scenario state object.

**Q: pytest-bdd state?**
> Fixtures, with target_fixture.

**Q: MC/DC?**
> Each condition independently affects the decision.

**Q: Timeout mutant status?**
> Counted as detected.

**Q: Stryker default break threshold?**
> null, so the build never fails.

**Q: Goodhart's law?**
> A measure that becomes a target stops being a good measure.

**Q: What is PIT mutating?**
> JVM bytecode.

**Q: Flaky definition?**
> Different results on the same code.

**Q: Default Vitest `allowOnly` in CI?**
> false, from `!process.env.CI`.

**Q: Does `vitest --shard` split by duration?**
> No, by test files.

**Q: Cucumber parallel property?**
> `cucumber.execution.parallel.enabled=true`.

**Q: Where does pitest-junit5-plugin go?**
> In the PIT plugin's dependencies.

**Q: fast-check default runs?**
> 100.

**Q: Hypothesis default `max_examples` and `deadline`?**
> 100 and 200 ms.

**Q: Who wrote QuickCheck?**
> Koen Claessen and John Hughes.

**Q: What does `can-i-deploy` read?**
> The broker's matrix of verified version pairs.

**Q: Six k6 test types?**
> Smoke, average-load, stress, soak, spike, breakpoint.

**Q: DORA's newest metric?**
> Rework rate.

```typescript run
const cards = [["AAA", "Arrange Act Assert"], ["SUT", "system under test"], ["DRE", "defect removal efficiency"]];
for (const [k, v] of cards) console.log(`${k}: ${v}`);
```

## Exercise: expand

Expand FIRST.

```typescript exercise id=first
const words = ["Fast", "Independent", "Repeatable", "Self-validating", "Timely"];
console.log("TODO");
```

```text expect id=first
FIRST
```

```typescript solution id=first
const words = ["Fast", "Independent", "Repeatable", "Self-validating", "Timely"];
console.log(words.map((w) => w[0]).join(""));
```

## Interview check

**Q: What is the DRE formula?**
> Defects found before release divided by all defects found.

**Q: What are Testcontainers?**
> Libraries which start real dependencies in Docker for tests.

**Q: What is a walking skeleton?**
> The thinnest deployed end-to-end slice.

**Q: What is CDC testing?**
> Consumer-driven contracts: consumers define what they need; providers verify.

**Q: What is a mystery guest?**
> Hidden external test data.

---
title: When TDD fails
description: Exploration, UI, legacy code, test-induced damage, the evidence and an honest position.
minutes: 11
objectives:
  - Identify poor fits for TDD
  - Summarise the evidence honestly
  - Introduce TDD to a team
---

## Explain it like I'm 10

TDD is not always the best fit. When you are still exploring an idea, designing how something looks, or working in old code with no tests, writing tests first can slow you down or warp the design. This lesson looks at the evidence and gives an honest view.

It is like planning every step of a walk in a map-less forest. If you do not yet know where you are going, wander first, then plan the path. And on an old house, you check the walls before following a fresh building plan.

Tiny example: you are trying 3 ways to draw a chart to see which looks best. Writing tests first for all 3 wastes time; spike first, then test the winner. In legacy code, you first add tests that capture current behaviour before changing anything.

Words to know:
- Spike: a quick throwaway experiment to learn something.
- Legacy code: existing code, often without tests.
- Test-induced design damage: making code worse just to make it testable.
- Characterisation test: a test that records what code does now.
- Evidence: results from studies on whether TDD helps.
- Fit: how well a practice suits a situation.

## Poor fits

- **Exploration**: you do not yet know what to build. Spike, learn, discard, then drive.
- **Visual work**: judgement decides. Test logic and states, use visual regression for the rest.
- **Thin glue**: tests repeat the wiring. Use an integration test.
- **Machine learning results**: outcomes are statistical. Use evaluation thresholds; test the code around them.
- **Legacy code**: no seams. Start with [characterization tests](/learn/clean-code/10-legacy-code/01-characterization-tests) and Feathers' sprout and wrap techniques, then TDD new parts.

## How TDD goes wrong

- **Test-induced design damage** (DHH's phrase, debated in the 2014 "Is TDD Dead?" series with Beck and Fowler): layers added only for mockability.
- **Implementation-coupled tests**: refactoring stops, since every change breaks tests.
- **Dogma**: measuring compliance, which turns tests into a chore.
- **Skipped refactor**: green mess.
- **The wrong requirement, well tested**: TDD verifies what you asked, not whether it is right.

## Evidence

Results are mixed, so stay measured. A case study of three Microsoft teams and one IBM team (Nagappan et al., *Empirical Software Engineering*, 2008) saw 40 to 90% lower pre-release defect density than similar projects, with 15 to 35% more initial development time. The time figure was a subjective estimate, and defect density also depends on how hard people tested. Fucci et al. (IEEE TSE, 2017; 82 data points from 39 professionals) found sequencing, test-first against test-last, had no important effect; fine-grained, steady cycles appear to matter instead. Selection effects are strong.

```typescript run
// Break-even: extra upfront time against rework avoided (illustrative numbers only).
const days = 20, extra = 0.25, defects = 10, fixDays = 0.8;
for (const reduction of [0, 0.3, 0.6]) {
  const net = days * extra - defects * reduction * fixDays;
  console.log(`defects down ${reduction * 100}%: net ${net > 0 ? "+" : ""}${net.toFixed(1)} days`);
}
```

## Introducing TDD

Do not mandate it. Start with bug-fix tests, pair on a real feature, hold short katas, and fix slow builds first. Measure outcomes (change failure rate), not test-first compliance.

## Exercise: fit checker

Print the recommended approach: `spike` if requirements are unknown, `characterize` if legacy without tests, else `tdd`.

```typescript exercise id=fit
function approach(t: { known: boolean; legacy: boolean }): string {
  return "tdd"; // TODO
}
console.log(approach({ known: false, legacy: false }));
console.log(approach({ known: true, legacy: true }));
console.log(approach({ known: true, legacy: false }));
```

```text expect id=fit
spike
characterize
tdd
```

```typescript solution id=fit
function approach(t: { known: boolean; legacy: boolean }): string {
  if (!t.known) return "spike";
  return t.legacy ? "characterize" : "tdd";
}
console.log(approach({ known: false, legacy: false }));
console.log(approach({ known: true, legacy: true }));
console.log(approach({ known: true, legacy: false }));
```

## Interview check

**Q: Do you always do TDD?**
> No. I use it where behaviour is known and logic matters, and spike or test afterwards elsewhere.

**Q: What does the research show?**
> Mixed. Some industrial studies show fewer defects at more upfront time; controlled replications show weak effects.

**Q: What is test-induced design damage?**
> Indirection added purely for mocks. Fix by testing at a higher level or using fakes.

**Q: How would you introduce TDD?**
> Bug-fix tests, pairing, katas, faster builds, and outcome measures rather than mandates.

**Q: Can TDD build the wrong thing?**
> Yes. That gap is what BDD's discovery practices target.

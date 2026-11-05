---
title: Experiment pitfalls
description: Peeking, SRM, novelty effects, multiple comparisons, and when not to test.
minutes: 13
objectives:
  - Explain peeking and sequential methods
  - Detect sample ratio mismatch
  - Correct for multiple comparisons
---

## Explain it like I'm 10

A/B tests are easy to get wrong. Checking results every day and stopping when they look good gives false wins. Unequal group sizes signal a bug. New features get a short burst of curiosity. Testing many things at once finds fake winners. And some changes should not be tested at all.

It is like a race where you keep checking and stop the moment your favourite is ahead. Of course they "win". Or a new toy everyone plays with on day one, then forgets.

Tiny example: you planned a 50-50 split, but group A has 10,000 users and B has 9,000. That sample ratio mismatch means something is broken, so you do not trust the result. A new button gets more clicks in week one, then falls back; that is a novelty effect.

Words to know:
- Peeking: checking results repeatedly and stopping early.
- SRM: sample ratio mismatch, groups not matching the planned split.
- Novelty effect: a temporary boost because something is new.
- Multiple comparisons: testing many things, raising false wins.
- Guardrail metric: a number that must not get worse, like errors.
- Underpowered: too few users to detect a real effect.

## Pitfalls

- **Peeking**: stopping once p dips under 0.05 inflates false positives. Fix duration up front, or use sequential testing.
- **Sample ratio mismatch**: a 50/50 split arriving as 52/48 at scale signals a broken assignment. Check with chi-square, and discard the result.
- **Multiple comparisons**: 20 metrics at alpha 0.05 give about 64% chance of one false win. Use Bonferroni, or name one primary metric.
- **Novelty and change aversion**: run at least one or two full weekly cycles.
- **Segments after the fact**: slicing until something wins is p-hacking.
- **Flicker**: client-side flag swapping harms the experience and the test; prefer server or edge assignment.
- **Interference**: users share a network, as in marketplaces.

**Sequential methods** such as always-valid p-values and group sequential designs allow planned looks, at some cost in power. **CUPED** uses pre-experiment data to lower variance, so a test needs fewer users. Bayesian reports answer "how likely is B better" directly, yet they do not remove the peeking issue when stopping rules are loose. Keep a **holdout** to see whether wins last.

Do not A/B when traffic is low, the change is legal or accessibility required, or a rollback is impossible. Use feature flags with holdouts.

```js run
const fw = (m, a = 0.05) => 1 - (1 - a) ** m;
for (const m of [1, 5, 20]) console.log(m, (fw(m) * 100).toFixed(1) + "%");
```

## Exercise

```js exercise id=srm
// Chi-square for 50/50 split; SRM if stat > 10.83 (p < 0.001).
function srm(a, b) {
  return { chi: 0, bad: false };
}
for (const [a, b] of [[5000, 4900], [50000, 48000]]) { const r = srm(a, b); console.log(r.chi.toFixed(2), r.bad); }
```

```text expect id=srm
1.01 false
40.82 true
```

```js solution id=srm
function srm(a, b) {
  const e = (a + b) / 2;
  const chi = (a - e) ** 2 / e + (b - e) ** 2 / e;
  return { chi, bad: chi > 10.83 };
}
for (const [a, b] of [[5000, 4900], [50000, 48000]]) { const r = srm(a, b); console.log(r.chi.toFixed(2), r.bad); }
```

## Interview check

**Q: Why is peeking bad?**

> Each look is another chance for a false positive.

**Q: What is SRM?**

> Actual split differs from planned beyond chance, so randomisation is suspect.

**Q: Result reverses after week two?**

> Novelty effect likely. Run complete cycles.

**Q: Bonferroni?**

> Divide alpha by number of tests. Conservative.

**Q: Client-side tests and CWV?**

> Anti-flicker snippets delay LCP. Assign server-side.


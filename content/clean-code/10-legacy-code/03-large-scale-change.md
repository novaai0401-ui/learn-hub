---
title: Large-scale change without a rewrite
description: Strangler fig, branch by abstraction, feature flags and technical debt talk.
minutes: 9
objectives:
  - Compare strangler fig and branch by abstraction
  - Use shadow comparison safely
  - Manage technical debt deliberately
---

## Explain it like I'm 10

Sometimes a whole system needs to change. Rewriting from scratch is tempting but usually risky and slow. Safer is to change it piece by piece while it keeps running, routing a little traffic to the new parts at a time.

Think of fixing a bridge people drive over daily. You do not close it for two years; you rebuild one lane at a time while cars keep crossing.

Tiny example: send 1% of users to the new checkout, then 10%, then 50%, then 100%, watching errors at each step. If something breaks at 10%, flip back.

Words to know:
- **Big-bang rewrite**: replacing everything at once, which often fails.
- **Strangler fig**: growing new code around the old until the old can be removed.
- **Branch by abstraction**: put an interface in front of the old code, build the new code behind it, then switch.
- **Feature flag / percent rollout**: a switch that turns new code on for some users.
- **Technical debt**: shipping before you fully understand, then repaying by refactoring as you learn; plain careless mess is not really "debt", just mess.

The strangler fig is introduced in the [smells lesson](/learn/design-principles/09-clean-code-and-refactoring/03-code-smells-and-refactoring-catalogue). This lesson adds operational detail.

## Options

| Technique | Scope | How |
|---|---|---|
| Strangler fig | whole system | a router sends slices to new code |
| Branch by abstraction | a component in-process | interface, two implementations, flag |
| Shadow (dark) reads | verification | call both, serve old, compare new |
| Feature flag | rollout | percent ramp and quick rollback |

```typescript run
// Shadow comparison with branch by abstraction
interface Pricer { price(sku: string): number }
const legacy: Pricer = { price: (s) => (s === "a" ? 100 : 200) };
const modern: Pricer = { price: (s) => (s === "a" ? 100 : 201) };

const diffs: string[] = [];
const shadowed: Pricer = {
  price(sku) {
    const served = legacy.price(sku);
    try {
      const candidate = modern.price(sku);
      if (candidate !== served) diffs.push(`${sku}: ${served} vs ${candidate}`);
    } catch { diffs.push(`${sku}: candidate threw`); }
    return served;
  },
};
console.log(shadowed.price("a"), shadowed.price("b"), diffs.join());
```

Note the `try`: a failing candidate must never hurt the served path. Only shadow reads, or side effects will fire twice.

## Technical debt

Ward Cunningham's metaphor was about shipping with incomplete understanding and repaying by refactoring as you learn. Fowler's quadrant crosses **deliberate or inadvertent** with **prudent or reckless**: "ship now and fix it next sprint, here is the ticket" is deliberate and prudent, "no time for design" is deliberate and reckless, and "now we know how it should have been built" is inadvertent and prudent. Only the prudent kinds are really debt in Cunningham's sense; plain mess is just mess. Keep a visible register with cost of delay; pay down alongside features instead of asking for a "clean-up quarter".

## Exercise: percent rollout

A deterministic ramp: hash the user id to 0..99 by summing char codes mod 100. Use new code when bucket is below `percent`.

```typescript exercise id=ramp
function bucket(id: string): number { return 0; } // TODO
const useNew = (id: string, percent: number) => bucket(id) < percent;
console.log(bucket("ab"), useNew("ab", 95), useNew("ab", 96), useNew("ab", 0));
```

```text expect id=ramp
95 false true false
```

```typescript solution id=ramp
function bucket(id: string): number {
  return [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 100;
}
const useNew = (id: string, percent: number) => bucket(id) < percent;
console.log(bucket("ab"), useNew("ab", 95), useNew("ab", 96), useNew("ab", 0));
```

`a` is 97 and `b` is 98, the sum is 195, and mod 100 gives 95. A real system uses a proper hash, as this one groups anagrams.

## Interview check

**Q: Strangler fig versus branch by abstraction?**
> The strangler routes at the system edge. Branch by abstraction swaps a component behind an interface on trunk.

**Q: Why not a big-bang rewrite?**
> Hidden requirements get lost, the target moves, and value stops until cutover.

**Q: What is shadow traffic, and its risk?**
> Sending real requests to new code without serving results. Side effects and load must be controlled.

**Q: Why deterministic rollout buckets?**
> A user keeps the same experience across requests.

**Q: How do you get debt work funded?**
> Link it to delivery metrics and upcoming roadmap items, and do it alongside feature work in the affected area.

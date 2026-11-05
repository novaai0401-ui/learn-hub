---
title: Writing testable code
description: Hidden inputs, injection without frameworks, and property-based tests.
minutes: 10
objectives:
  - Find hidden inputs and outputs
  - Inject time, randomness and I/O
  - Write a property check
---

## Explain it like I'm 10

Code is testable when you can run it with chosen inputs and check its outputs easily. Code that secretly reads the clock, random numbers or a database has hidden inputs, which make tests slow or random. Passing those in from outside fixes it.

Think of a science experiment. If the room temperature changes by itself, your results jump around. You control it, set it to 20 degrees, and now results repeat.

Tiny example: `isWeekend()` reading today's date passes on Saturday and fails on Monday. `isWeekend(date)` lets the test pass in a fixed Saturday every time.

Words to know:
- **Hidden input**: something code reads that the caller did not pass in, like the time.
- **Dependency injection**: handing code what it needs instead of letting it grab it.
- **Pure function**: same inputs, same output, no side effects.
- **Property-based testing**: checking a rule over many random inputs, like "sorting twice equals sorting once".
- **Fake**: a simple stand-in for a real dependency during tests.

## Hidden inputs

A function is hard to test when it has inputs or outputs not in its signature: clock, randomness, env vars, globals, network. Make them explicit.

```typescript run
type Deps = { now: () => number; save: (r: string) => void };
function createToken(user: string, deps: Deps) {
  const token = `${user}-${deps.now()}`;
  deps.save(token);
  return token;
}
const saved: string[] = [];
console.log(createToken("asha", { now: () => 42, save: (r) => saved.push(r) }), saved.length);
```

In TS, a function parameter or closure is usually enough. A DI container (Spring, NestJS) helps when wiring gets large, and adds indirection. See [Module pattern and DI](/learn/design-principles/08-frontend-patterns/03-module-pattern-and-dependency-injection).

## Property-based testing

Example tests check cases you imagined. Property tests state a rule and generate cases, then shrink a failure to a small example. Tools: fast-check, Hypothesis, jqwik.

```python run
import random

def split_cents(total, parts):
    base, extra = divmod(total, parts)
    return [base + (1 if i < extra else 0) for i in range(parts)]

random.seed(0)
ok = True
for _ in range(500):
    total, parts = random.randint(0, 10_000), random.randint(1, 20)
    shares = split_cents(total, parts)
    ok = ok and sum(shares) == total and max(shares) - min(shares) <= 1
print(ok)
```

## Exercise: inject the dependency

Make `greeting` testable by adding a `hour` provider, with no direct `Date` use, keeping the rule: below 12 is morning, otherwise day.

```typescript exercise id=inject
function greeting(hour: () => number = () => new Date().getHours()) {
  const h = new Date().getHours(); // TODO: use the injected provider
  return h < 12 ? "morning" : "day";
}
console.log(greeting(() => 9), greeting(() => 12));
```

```text expect id=inject
morning day
```

```typescript solution id=inject
function greeting(hour: () => number = () => new Date().getHours()) {
  return hour() < 12 ? "morning" : "day";
}
console.log(greeting(() => 9), greeting(() => 12));
```

## Interview check

**Q: What makes code hard to test?**
> Hidden dependencies, global state, mixed logic and I/O, and construction inside logic.

**Q: Do you need a DI framework?**
> No. Parameters and a composition root often suffice.

**Q: What is a property-based test?**
> It asserts an invariant over generated inputs and shrinks failures.

**Q: Give good properties.**
> Round trips, invariants like conservation of sum, and comparison with a simple oracle.

**Q: Should private methods be tested directly?**
> Usually not. If one needs its own tests, it may want to be its own unit.

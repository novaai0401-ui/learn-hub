---
title: Test data, environments and selection
description: Factories, ephemeral environments, and running only affected tests.
minutes: 10
objectives:
  - Build data factories
  - Compare shared and ephemeral environments
  - Select tests by change impact
---

## Explain it like I'm 10

Tests need data and somewhere to run. Factories create test data easily. Ephemeral environments are short-lived copies of the app made for one change and thrown away after. Test selection runs only the tests affected by a change.

It is like a pop-up classroom. For each lesson, you set up a fresh room with exactly the right books, teach, and fold it all away. And you only call the pupils whose subjects changed today.

Tiny example: a factory makes a user with defaults, and you change only the age. A pull request gets its own preview environment at a unique address. A change to cart.ts runs cart.test.ts and checkout.test.ts, because checkout uses cart, but not user.test.ts. The main branch still runs everything.

Words to know:
- Test data: the records tests use.
- Factory: a function that builds test objects with defaults.
- Environment: a place where the app runs, like staging.
- Ephemeral environment: a temporary environment for one change.
- Test selection: choosing which tests to run.
- Affected tests: tests that depend on changed files.
- Dependency graph: a map of which files use which.

## Data

Create what each test needs through APIs or factories, with unique identifiers, and clean up. Avoid shared static accounts and production copies, as these can contain personal data. Masked or synthetic data is the safe route.

```ts run
let seq = 0;
const user = (over: Partial<{ id: number; email: string; role: string }> = {}) => {
  const id = ++seq;
  return { id, email: `user${id}@test.example`, role: "member", ...over };
};
console.log(user());
console.log(user({ role: "admin" }).role);
```

## Environments

| Type | Pros | Cons |
|---|---|---|
| Shared staging | Realistic | Contention, drift |
| Preview per PR | Isolated, real | Costs money, data seeding |
| Hermetic containers | Reproducible | Not the real platform |

Post-deploy smoke tests confirm the build in the real environment, and synthetic monitoring keeps running them in production. Feature flags need a test for both states of risky flags.

## Selection

`vitest --changed`, `playwright --only-changed`, Nx `affected`, or Bazel use dependency graphs. Always keep a full run on main, since config and data changes evade the graph.

## Exercise: affected tests

Given reverse dependencies, print the sorted tests reachable from a changed file.

```ts exercise id=affected
const usedBy: Record<string, string[]> = {
  "utils.ts": ["cart.ts", "user.ts"], "cart.ts": ["cart.test.ts", "checkout.ts"],
  "checkout.ts": ["checkout.test.ts"], "user.ts": ["user.test.ts"], "other.ts": ["other.test.ts"],
};
const affected = (f: string): string[] => []; // TODO
console.log(affected("cart.ts").join(" "));
console.log(affected("utils.ts").length);
```

```text expect id=affected
cart.test.ts checkout.test.ts
3
```

```ts solution id=affected
const usedBy: Record<string, string[]> = {
  "utils.ts": ["cart.ts", "user.ts"], "cart.ts": ["cart.test.ts", "checkout.ts"],
  "checkout.ts": ["checkout.test.ts"], "user.ts": ["user.test.ts"], "other.ts": ["other.test.ts"],
};
const affected = (f: string): string[] => {
  const seen = new Set<string>(), stack = [f];
  while (stack.length) {
    for (const d of usedBy[stack.pop()!] ?? []) if (!seen.has(d)) { seen.add(d); stack.push(d); }
  }
  return [...seen].filter((x) => x.endsWith(".test.ts")).sort();
};
console.log(affected("cart.ts").join(" "));
console.log(affected("utils.ts").length);
```

## Interview check

**Q: Why not use a production copy for tests?**
> Personal data, compliance and size. Use synthetic or masked data.

**Q: How do you handle feature flags?**
> Test critical paths with the flag in both states, and set flags explicitly in tests.

**Q: Preview environments or shared staging?**
> Previews avoid contention but need seeding and cost. Start with hermetic tests, add previews for the highest-risk flows.

**Q: What are synthetic checks?**
> Scheduled scripted journeys in production, giving early warning.

**Q: Is test selection safe?**
> It's good for PRs, but dependency graphs miss config, data and environment changes, so main still needs full runs.

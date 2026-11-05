---
title: Code-review and debugging scenarios
description: Realistic review scenarios where you must name the smell, the principle, the fix and the cost - including when the right answer is not to add a pattern.
minutes: 16
objectives:
  - Diagnose design problems from symptoms in a code review
  - Propose the smallest refactor that fixes the force
  - Argue against over-engineering with evidence
---

## Explain it like I'm 10

Interviewers often show you some code and ask, "What would you say in review?" You must name the problem, the principle it breaks, the fix, and what the fix costs. Sometimes the best answer is "do not add a pattern".

**Picture it:** a teacher hands you a classmate's essay. Good feedback names the problem ("this paragraph is doing three jobs"), why it matters, how to fix it, and also notices when the essay is fine and just needs a full stop, not a rewrite.

**Tiny example:** a 900-line checkout hook mixing fetching, validation and analytics: split by reason to change. A pull request adding a factory, a builder and a strategy for one simple form: too much, keep it simple. Tests that became flaky after adding a cache: the cache is shared global state, so inject it.

**Words to know:**
- **Code review**: reading and commenting on a change before merge.
- **Smell**: a sign of a deeper problem.
- **Pattern-happy**: using patterns where they are not needed.
- **Flaky test**: a test that sometimes passes, sometimes fails, without code changes.
- **Write-through cache**: writes go to the cache and the store at the same time.
- **Memory leak**: memory that keeps growing because nothing releases it.

## Scenario 1: the 900-line `useCheckout` hook

Symptoms: it fetches cart, prices, shipping options and user; holds 14 `useState`s; contains tax
rules; formats currency; posts the order; tracks analytics. Every checkout ticket conflicts in this
file.

> **Diagnosis**: SRP and low cohesion (divergent change), boolean-soup state, domain rules in the UI.
> **Fix**: move tax and pricing into pure domain functions (tested without React); a `useReducer`
> state machine for the checkout steps; data hooks per resource (or RTK Query/TanStack Query);
> analytics as a subscriber to checkout events. **Cost**: more files; mitigate with a feature folder.

## Scenario 2: the pattern-happy PR

A junior adds `NotificationStrategyFactoryProvider`, an abstract base class and a registry for the
**one** email notification the product sends.

> **Diagnosis**: speculative generality, YAGNI, KISS. **Feedback**: inline to a function `sendEmail`
> behind an injected `Mailer` interface (a seam is cheap and enough for testing). Add the strategy
> registry when a second channel is actually scheduled. Kindly explain the reasoning, since the
> instinct to design is good.

## Scenario 3: flaky tests after adding a cache

Tests pass alone, fail together. The new `priceCache` is a module-level `Map`.

> **Diagnosis**: hidden global mutable state (singleton by module). **Fix**: create the cache in the
> composition root and inject it; tests get fresh instances. On the server the same bug leaks data
> between users.

```typescript run
// Reproduce: module-level cache bleeding between "tests"
const priceCache = new Map<string, number>();
function price(sku: string, catalogue: Record<string, number>) {
  if (!priceCache.has(sku)) priceCache.set(sku, catalogue[sku]);
  return priceCache.get(sku);
}
console.log("test A:", price("X", { X: 10 }));
console.log("test B expects 99, gets:", price("X", { X: 99 }));

// Fix: inject the cache
const makePricer = (cache: Map<string, number>) => (sku: string, cat: Record<string, number>) => {
  if (!cache.has(sku)) cache.set(sku, cat[sku]);
  return cache.get(sku);
};
console.log("isolated test B:", makePricer(new Map())("X", { X: 99 }));
```

## Scenario 4: memory grows in a long-lived dashboard

Heap snapshots show thousands of detached chart components. Each widget does
`socket.on("tick", update)` in `useEffect` without a cleanup.

> **Diagnosis**: lapsed listener (observer). **Fix**: return `() => socket.off("tick", update)`; or
> centralise in one store subscribed once, with components using `useSyncExternalStore` and
> selectors.

## Scenario 5: "just add another boolean"

`<Modal isConfirm isDanger isLarge hideClose isForm showFooter />` with eleven booleans and
undocumented combinations.

> **Diagnosis**: long parameter list, control coupling, impossible states. **Fix**: compound
> components (`<Modal><Modal.Header/>...</Modal>`) or a `variant` union; composition instead of
> configuration.

## Scenario 6: a subclass that breaks callers

`CachedUserRepo extends UserRepo` overrides `save` to write only to the cache "for speed". Data is
lost on restart.

> **Diagnosis**: LSP violation (weakened postcondition: "saved durably"). **Fix**: a decorator that
> writes through to the inner repository and updates the cache, so the contract is preserved; contract
> tests run against both implementations.

## Exercise: write-through cache decorator

Implement `withWriteThroughCache(repo)` returning a repository with the same interface: `save`
writes to the inner repo **and** updates the cache; `find` returns from cache when present, otherwise
reads the inner repo and caches it. Print the inner-repo call counts.

```typescript exercise id=write-through
interface Repo { save(id: string, v: string): void; find(id: string): string | undefined }
const calls = { save: 0, find: 0 };
const store = new Map<string, string>();
const dbRepo: Repo = {
  save(id, v) { calls.save++; store.set(id, v); },
  find(id) { calls.find++; return store.get(id); },
};

function withWriteThroughCache(inner: Repo): Repo {
  return inner; // TODO
}

const repo = withWriteThroughCache(dbRepo);
repo.save("u1", "Ada");
console.log(repo.find("u1"), repo.find("u1"));
store.set("u2", "Bo");                  // written by another process
console.log(repo.find("u2"), repo.find("u2"));
console.log(calls, store.get("u1"));
```

```text expect id=write-through
Ada Ada
Bo Bo
{
  "save": 1,
  "find": 1
} Ada
```

```typescript solution id=write-through
interface Repo { save(id: string, v: string): void; find(id: string): string | undefined }
const calls = { save: 0, find: 0 };
const store = new Map<string, string>();
const dbRepo: Repo = {
  save(id, v) { calls.save++; store.set(id, v); },
  find(id) { calls.find++; return store.get(id); },
};

function withWriteThroughCache(inner: Repo): Repo {
  const cache = new Map<string, string>();
  return {
    save(id, v) { inner.save(id, v); cache.set(id, v); },
    find(id) {
      if (cache.has(id)) return cache.get(id);
      const v = inner.find(id);
      if (v !== undefined) cache.set(id, v);
      return v;
    },
  };
}

const repo = withWriteThroughCache(dbRepo);
repo.save("u1", "Ada");
console.log(repo.find("u1"), repo.find("u1"));
store.set("u2", "Bo");
console.log(repo.find("u2"), repo.find("u2"));
console.log(calls, store.get("u1"));
```

## Interview check

**Q: How do you give design feedback without blocking delivery?**
> Separate must-fix (correctness, broken contracts, data leaks) from suggestions; explain the force and
> the cost; propose the smallest change; offer to pair; record follow-ups as tickets instead of growing
> the PR.

**Q: How do you argue against an unnecessary abstraction?**
> Point to the single implementation and absence of a planned second one, the readability cost, and
> that a simple seam (an interface or injected function) already enables testing; add the abstraction
> when the second case arrives (rule of three).

**Q: Tests pass individually but fail together. First suspect?**
> Shared mutable state: module-level caches or singletons, unreset mocks, fake timers or global
> config. Make state injectable and fresh per test.

**Q: A long-lived SPA's memory keeps growing. Where do you look?**
> Subscriptions and listeners without cleanup, intervals, caches without bounds, detached DOM retained
> by closures; confirm with heap snapshots and allocation timelines.

**Q: How do you keep a cache decorator from violating LSP?**
> Preserve the wrapped contract (writes still durable, reads still correct), choose an invalidation
> strategy (write-through, TTL, events), and run the same contract test suite against both the plain and
> cached implementations.

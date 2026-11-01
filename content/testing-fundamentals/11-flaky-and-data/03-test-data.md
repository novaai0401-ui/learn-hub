---
title: Test data management
description: Builders, Object Mother, fixtures, factories, isolation and privacy.
minutes: 11
objectives:
  - Use builders over shared fixtures
  - Isolate database tests
  - Handle production data safely
---

## Patterns

| Pattern | Use | Danger |
|---|---|---|
| Inline literals | Tiny cases | Repetition |
| Shared fixtures | Common world | Mystery guest; change breaks unrelated tests |
| Object Mother | Named personas (`aMember()`) | Grows without limit |
| Test Data Builder | Defaults plus overrides | Slight boilerplate |
| Factories | `factory_boy`, Fishery, Instancio | Hidden randomness |

```typescript run
type User = { name: string; age: number; country: string; active: boolean };
const aUser = (o: Partial<User> = {}): User => ({ name: "Ann", age: 30, country: "IN", active: true, ...o });
console.log(aUser({ age: 17 }));
class OrderBuilder {
  private o = { items: [] as number[], coupon: "" };
  withItem(p: number) { this.o.items.push(p); return this; }
  withCoupon(c: string) { this.o.coupon = c; return this; }
  build() { return { ...this.o, items: [...this.o.items] }; }
}
console.log(new OrderBuilder().withItem(5).withCoupon("SAVE").build());
```

The test names only the fact that matters: `aUser({ age: 17 })` says age is the point.

## Database isolation

- **Transaction rollback**: wrap each test, roll back. Fast, but fails if code commits or uses other connections.
- **Truncate between tests**: simpler, slower.
- **Unique data per test** (UUID tenant): enables parallelism.
- **Testcontainers**: a real database per suite; prefer this to H2 in place of Postgres, which hides dialect differences.
- **Template database**: clone a migrated template quickly, on Postgres.

Apply real migrations in tests, so schema drift is caught.

## Production data

Do not copy it blindly: privacy law (GDPR, India's DPDP) applies. Use synthetic generation, or masking that preserves shape and referential integrity. Subset for size. Fixed fake data (Faker with a seed) keeps determinism.

## Exercise: masking

Mask emails while preserving the domain and making the same input produce the same output.

```typescript exercise id=mask
function mask(e: string, ids: Map<string, string>): string {
  return e; // TODO user1@domain, user2@domain
}
const ids = new Map<string, string>();
console.log(["a@x.com", "b@y.org", "a@x.com"].map((e) => mask(e, ids)).join(" "));
```

```text expect id=mask
user1@x.com user2@y.org user1@x.com
```

```typescript solution id=mask
function mask(e: string, ids: Map<string, string>): string {
  const [local, domain] = e.split("@");
  if (!ids.has(local)) ids.set(local, `user${ids.size + 1}`);
  return `${ids.get(local)}@${domain}`;
}
const ids = new Map<string, string>();
console.log(["a@x.com", "b@y.org", "a@x.com"].map((e) => mask(e, ids)).join(" "));
```

## Interview check

**Q: Why are builders better than shared fixtures?**
> Each test states only what matters; shared fixtures create hidden coupling.

**Q: What is the mystery guest?**
> A test depends on external data you cannot see in the test.

**Q: H2 or real Postgres?**
> Real via Testcontainers. Dialects, indexes and locks differ.

**Q: How do you make DB tests parallel?**
> Per-worker databases or unique tenants.

**Q: Can you use production data in tests?**
> Only masked or synthesised, under legal review. Referential integrity must survive masking.

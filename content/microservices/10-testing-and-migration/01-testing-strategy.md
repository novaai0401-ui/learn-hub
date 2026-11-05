---
title: Testing microservices
description: The test honeycomb, Testcontainers, canary analysis and chaos experiments.
minutes: 11
objectives:
  - Choose a test mix
  - Use real dependencies in component tests
  - Decide a canary automatically
---

## Explain it like I'm 10

Testing microservices needs a different mix than testing one program. Most effort goes into component tests: one service run with its real database and broker, plus contract tests between services, and only a few full end-to-end tests. Releases are also tested in production through canaries and chaos experiments.

Think of testing a school play. You check each actor's lines alone, but most rehearsal time goes into each scene with its real props and partners. A full dress rehearsal happens only a few times. On opening night, you first let a few guests in to see how it goes.

Tiny example: the Orders service is tested against a real Postgres started in a container by Testcontainers. Contract tests check its API with consumers. A canary sends 5 percent of real traffic to the new version and compares error rates with the old one before going further.

Words to know:
- **Component test**: one whole service tested with real dependencies and fakes for its peers.
- **Unit test**: tests a small piece of code on its own.
- **Contract test**: checks two services agree on the shape of their messages.
- **Testcontainers**: a library that starts real databases in containers for tests.
- **Canary analysis**: comparing a new version's metrics on a slice of traffic.
- **Chaos experiment**: injecting faults on purpose to test resilience.

## Mix

Many component tests with real dependencies through Testcontainers, contract tests at seams, few E2E, then testing in production: canary, feature flags, synthetic checks, chaos experiments (Netflix's Chaos Monkey started this).

Rollout: rolling, blue-green, canary. Argo Rollouts or Flagger automate analysis.

```python run
base, canary = 0.002, 0.012
print("rollback" if canary > base * 2 and canary > 0.005 else "promote")
```

```python exercise id=canary
# Promote through steps 1,10,50,100 while the error rate at each stays <= 0.01. Print the steps reached.
rates = {1: 0.001, 10: 0.004, 50: 0.03, 100: 0.0}
print("TODO")
```
```text expect id=canary
[1, 10]
rolled back at 50
```
```python solution id=canary
rates = {1: 0.001, 10: 0.004, 50: 0.03, 100: 0.0}
ok = []
for s in (1, 10, 50, 100):
    if rates[s] > 0.01:
        print(ok)
        print("rolled back at", s)
        break
    ok.append(s)
```

**TypeScript (Testcontainers)**
```ts
const pg = await new PostgreSqlContainer("postgres:17").start();
```
**Java (Spring Boot)**
```java
@Testcontainers @SpringBootTest class OrderIT {
  @Container @ServiceConnection static PostgreSQLContainer pg = new PostgreSQLContainer("postgres:17"); // Testcontainers 2.x; 1.x is generic
}
```
**Python (FastAPI)**
```python
with PostgresContainer("postgres:17") as pg:
    engine = create_engine(pg.get_connection_url())
```
**Go**
```go
pg, _ := postgres.Run(ctx, "postgres:17")
defer pg.Terminate(ctx)
```

## What to test at which layer

| Layer | Proves | Speed |
|---|---|---|
| Unit | Domain rules, compensation logic | ms |
| Component | One service with a real DB and broker, fakes for peers | seconds |
| Contract | Peers agree on shape | seconds |
| E2E smoke | Critical journeys are wired | minutes |
| Production | Real load, real config | continuous |

microservices.io lists Service component test and Consumer-driven contract test as patterns. Asynchronous flows need polling assertions (Awaitility, or a retry loop with a deadline), never a fixed sleep. For test data, each test creates what it needs under a unique ID so tests can run in parallel. Quarantine flaky tests with an owner, as an ignored suite gives no signal.

A saga needs a failure injected at each step, with the right compensations asserted:

```python exercise id=inject
# Steps with compensations. For a failure at each step print the compensations run, or "none".
steps = [("reserve", "release"), ("charge", "refund"), ("ship", None)]
print("TODO")
```
```text expect id=inject
reserve: none
charge: release
ship: refund release
```
```python solution id=inject
steps = [("reserve", "release"), ("charge", "refund"), ("ship", None)]
for i, (name, _) in enumerate(steps):
    comps = [c for _, c in reversed(steps[:i]) if c]
    print(f"{name}:", " ".join(comps) or "none")
```

## Interview check

**Q: Why few E2E tests?**
> Flaky, slow, and failures are hard to attribute.

**Q: Mock or real database?**
> Real in component tests: mocks miss SQL and transaction behaviour.

**Q: Blue-green vs canary?**
> Blue-green switches all at once with fast rollback; canary limits blast radius.

**Q: What makes a chaos experiment safe?**
> A hypothesis, small blast radius, an abort switch.

**Q: Test a saga how?**
> Component test each step and compensation, inject failures at each point.

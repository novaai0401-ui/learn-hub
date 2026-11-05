---
title: Monolith, modular monolith, microservices
description: The three styles defined by deployment and data boundaries, and the arithmetic of a network hop.
minutes: 14
objectives:
  - Define the three styles by deployment unit and data ownership
  - Compute the availability of a synchronous call chain
  - Explain what a distributed monolith is
---

## Explain it like I'm 10

There are three main ways to organise a software system. A monolith is one program deployed as one piece. A modular monolith is still one program, but with strict walls between its parts. Microservices are many small programs, each deployed and owning its data separately, talking over the network.

Think of a restaurant. A monolith is one big kitchen where everyone shares every shelf. A modular monolith is the same kitchen with clearly marked stations: pastry here, grill there, no borrowing. Microservices are separate food trucks, each with its own fridge, passing orders through a window.

Tiny example: calling a function inside one program takes well under a microsecond. Calling another service over the network might take 1 to 5 milliseconds, thousands of times longer, and it can fail. Ten such calls in a row can add 50 ms and ten new ways to break.

Words to know:
- **Monolith**: one application deployed as a single unit.
- **Modular monolith**: one deployment with enforced internal module boundaries.
- **Microservice**: a small, independently deployable service owning its own data.
- **Deployment boundary**: what is released together.
- **Data boundary**: who owns and may change which data.
- **Network hop**: one call across the network between services.

## The definition that survives follow-ups

A **service** is an independently deployable unit that owns its data and is reached over a network. Size is not the definition. "Micro" is about the scope of a change, not lines of code.

| Style | Deploy units | Data | Module boundary enforced by | Failure mode |
|---|---|---|---|---|
| Monolith | 1 | 1 schema, shared freely | Discipline | Big ball of mud |
| Modular monolith | 1 | 1 database, per-module schemas | Build rules, visibility, schema ownership | Rules eroded |
| Microservices | Many | One store per service | The network | Distributed monolith |

A **distributed monolith** has the costs of both: services that must deploy together, usually because they share a database or call each other synchronously for every request. The test: can you deploy one service on a Tuesday without telling anyone?

## What crossing the network costs

A function call cannot partially fail, takes nanoseconds and shares a transaction. A remote call can time out with the outcome unknown, takes milliseconds, and shares nothing. The fallacies of distributed computing start here: the network is not reliable, latency is not zero.

Availabilities multiply when every dependency is required.

```python run
for n in (1, 5, 10, 30):
    print(n, f"{0.999 ** n:.4f}")
```

Thirty dependencies at three nines each give about 97%, roughly 21 hours of failure per month. This is why synchronous chains are the first thing a senior reviewer attacks.

```python exercise id=chain
# A request needs 20 services, each 99.5% available.
# Print the combined availability to 4 decimal places.
per = 0.995
n = 20
print("TODO")
```
```text expect id=chain
0.9046
```
```python solution id=chain
per = 0.995
n = 20
print(f"{per ** n:.4f}")
```

## The same module boundary in each language

The modular monolith idea: a module exposes one small interface, everything else is private.

**TypeScript (Node)**
```ts
// billing/index.ts is the ONLY importable file; eslint no-restricted-imports bans billing/internal/*
export interface Billing { charge(orderId: string, cents: number): Promise<string>; }
export { createBilling } from "./internal/service";
```
**Java (Spring Modulith)**
```java
// Top-level package of a module is its API; subpackages are internal.
// ApplicationModules.of(App.class).verify() fails the build on violations.
package com.shop.billing;
public interface Billing { String charge(String orderId, long cents); }
```
**Python (FastAPI)**
```python
# billing/__init__.py exposes the interface; import-linter contracts ban billing.internal elsewhere
from typing import Protocol
class Billing(Protocol):
    async def charge(self, order_id: str, cents: int) -> str: ...
```
**Go**
```go
// Anything under internal/ cannot be imported outside its parent tree: the compiler enforces it.
package billing
type Billing interface { Charge(ctx context.Context, orderID string, cents int64) (string, error) }
```

## Interview check

**Q: What makes something a microservice?**
> Independent deployability and exclusive ownership of its data, behind a network API. Line count is irrelevant.

**Q: What is a distributed monolith?**
> Services that must change or deploy together, typically through a shared database, chatty sync calls or shared domain libraries. You pay network costs with no autonomy.

**Q: What is a modular monolith and why is it often the right start?**
> One deploy unit with enforced module boundaries and per-module schemas. It gives most design benefits, keeps transactions, and modules can be extracted later.

**Q: Why do availabilities multiply?**
> If a request needs all N dependencies and failures are independent, success needs all of them. Correlated failures change the real figure, and async or fallbacks break the chain.

**Q: Is latency or partial failure the bigger difference from in-process calls?**
> Partial failure. Latency is measurable, whereas a timeout leaves the outcome unknown, which forces idempotency and reconciliation.

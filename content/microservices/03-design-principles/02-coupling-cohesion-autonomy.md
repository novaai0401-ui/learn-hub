---
title: Responsibility, coupling, cohesion, autonomy
description: The kinds of coupling and how to measure a dependency graph for instability and cycles.
minutes: 13
objectives:
  - Define single responsibility at the service level
  - Classify coupling types
  - Compute afferent and efferent coupling and detect a cycle
---

## Explain it like I'm 10

Coupling is how much one part depends on another. Cohesion is how well the things inside one part belong together. Good services have low coupling and high cohesion, which gives teams autonomy to change and release on their own.

Think of a group project. If every task needs you to wait for three other classmates, you are tightly coupled. If your own task is a neat set of related jobs, it is cohesive. The best groups give each person a clear chunk they can finish alone.

Tiny example: service A calls B, B calls C, and C calls A: that is a cycle, so no one can change safely alone. A service that many others depend on, but which depends on nothing, is stable. One that depends on many but nobody depends on is unstable, which is fine for a leaf. You can count arrows to measure this.

Words to know:
- **Coupling**: how strongly parts depend on each other.
- **Cohesion**: how closely related the contents of one part are.
- **Autonomy**: a team or service's freedom to change and deploy alone.
- **Dependency graph**: a picture of who depends on whom.
- **Instability**: outgoing dependencies divided by all dependencies.
- **Cycle**: a loop of dependencies.
- **Temporal coupling**: needing another service to be up at the same time.

## Definitions

* **Single responsibility:** one reason to change, meaning one business capability, not one function.
* **High cohesion:** what changes together lives together.
* **Loose coupling:** changing one service rarely forces changing another.
* **Autonomy:** a team can build, deploy and run its service without another team, and it keeps working when neighbours are down.

| Coupling | Example | Remedy |
|---|---|---|
| Temporal | A needs B up right now | Async, cached data |
| Data | Shared table | Own the data, expose API |
| Domain | Must understand B's model | Narrow contract |
| Deployment | Release together | Backward compatibility |
| Shared library | Domain types in a common jar | Share only technical libs |
| Location | Hardcoded host | Discovery |

DRY is a within-context rule. Across services, some duplication is cheaper than coupling.

Robert Martin's instability metric: `I = Ce / (Ca + Ce)`, outgoing over total. Depend towards stable services.

```python run
deps = {"web": ["order", "user"], "order": ["user", "pay"], "pay": [], "user": []}
for s in deps:
    ce = len(deps[s])
    ca = sum(s in v for v in deps.values())
    print(s, ca, ce, round(ce / (ca + ce), 2))
```

```python exercise id=cycle
# Print True if the graph has a cycle, for each of g1 and g2. Use depth-first search.
g1 = {"a": ["b"], "b": ["c"], "c": ["a"]}
g2 = {"a": ["b"], "b": [], "c": ["a"]}
def has_cycle(g):
    return None
print(has_cycle(g1))
print(has_cycle(g2))
```
```text expect id=cycle
True
False
```
```python solution id=cycle
g1 = {"a": ["b"], "b": ["c"], "c": ["a"]}
g2 = {"a": ["b"], "b": [], "c": ["a"]}
def has_cycle(g):
    state = {}
    def visit(n):
        if state.get(n) == 1:
            return True
        if state.get(n) == 2:
            return False
        state[n] = 1
        found = any(visit(m) for m in g[n])
        state[n] = 2
        return found
    return any(visit(n) for n in g)
print(has_cycle(g1))
print(has_cycle(g2))
```

Depend on an abstraction owned by the consumer (dependency inversion), so tests and swaps need no network.

**TypeScript (Node)**
```ts
interface Stock { reserve(sku: string, qty: number): Promise<boolean>; }
class PlaceOrder { constructor(private stock: Stock) {} }
```
**Java (Spring Boot)**
```java
public interface Stock { boolean reserve(String sku, int qty); }
@Service class PlaceOrder { private final Stock stock; PlaceOrder(Stock stock) { this.stock = stock; } }
```
**Python (FastAPI)**
```python
class Stock(Protocol):
    async def reserve(self, sku: str, qty: int) -> bool: ...
async def place(stock: Annotated[Stock, Depends(get_stock)]): ...
```
**Go**
```go
// Go idiom: the consumer defines the small interface.
type Stock interface { Reserve(ctx context.Context, sku string, qty int) (bool, error) }
type PlaceOrder struct { Stock Stock }
```

## Interview check

**Q: Should services share a common library?**
> Technical ones (logging, tracing) yes, versioned. Domain models no, as that recreates coupling.

**Q: What is temporal coupling?**
> Both parties must be up simultaneously. It is removed by queues or local read copies.

**Q: Why are cyclic service dependencies bad?**
> Neither can deploy or start first cleanly, and failures loop. Break them with events or by merging.

**Q: Coupling vs cohesion in a sentence?**
> Cohesion is how related the things inside are, coupling is how dependent the outside parts are.

**Q: How do you measure autonomy?**
> DORA deployment frequency per team, share of deploys needing another team, and service health while dependencies are down.

---
title: Saga with orchestration
description: A central state machine, compensations, semantic locks and countermeasures.
minutes: 15
objectives:
  - Build a saga orchestrator with compensation
  - Classify compensable, pivot and retriable steps
  - Handle lack of isolation
---

## Saga

A sequence of local transactions, each with a **compensating** action undoing it semantically (a refund, not a delete). From Garcia-Molina and Salem, 1987; popularised for microservices by Chris Richardson.

Orchestration: one component tells each participant what to do and tracks persistent state.

Richardson's step types: **compensable** steps before the **pivot** (the point of no return), then **retriable** steps that must eventually succeed. Put risky irreversible actions at the pivot.

Sagas have ACD but no I: others see intermediate states. Countermeasures (Richardson, *Microservices Patterns*): semantic lock (`PENDING` status), commutative updates, pessimistic view (reorder steps to lower dirty-read risk), reread value (check it has not changed before overwriting), version file (record operations so they can be reordered), by value (choose the mechanism by risk). Anomalies to name: lost update, dirty read, fuzzy read.

The client also needs the outcome. Since a saga is asynchronous, a synchronous caller gets the result by waiting, by polling a status resource, or by push.

```python run
log = []
def step(name, fail=False):
    def f():
        if fail:
            raise RuntimeError(name)
        log.append("do " + name)
    return f
def undo(name):
    return lambda: log.append("undo " + name)

def run(steps):
    done = []
    for do, comp in steps:
        try:
            do()
            done.append(comp)
        except RuntimeError as e:
            log.append(f"failed {e}")
            for c in reversed(done):
                c()
            return "ABORTED"
    return "COMPLETED"

s = [(step("reserve"), undo("reserve")), (step("charge"), undo("charge")),
     (step("ship", fail=True), undo("ship"))]
print(run(s))
print(log)
```

Compensations run in reverse, and each must itself be idempotent and retried until success.

```python exercise id=saga
# Persist progress: given state "charged" after a crash, resume the remaining steps.
order = ["reserved", "charged", "shipped"]
state = "charged"
print("TODO")
```
```text expect id=saga
['shipped']
```
```python solution id=saga
order = ["reserved", "charged", "shipped"]
state = "charged"
print(order[order.index(state) + 1:])
```

## Production

**TypeScript (Temporal)**
```ts
export async function orderSaga(o: Order) {
  const undo: (() => Promise<void>)[] = [];
  try {
    await reserve(o); undo.unshift(() => release(o));
    await charge(o);  undo.unshift(() => refund(o));
    await ship(o);
  } catch (e) { for (const u of undo) await u(); throw e; }
}
```
**Java (Spring Boot, explicit state)**
```java
@Transactional public void on(PaymentFailed e) {
  var s = repo.get(e.sagaId()); s.state(COMPENSATING); outbox.add(new ReleaseStock(s.orderId()));
}
```
**Python (FastAPI worker)**
```python
async def on_payment_failed(e, session):
    saga = await session.get(Saga, e.saga_id)
    saga.state = "COMPENSATING"
    session.add(Outbox(type="ReleaseStock", payload={"order": saga.order_id}))
```
**Go (Temporal)**
```go
func OrderSaga(ctx workflow.Context, o Order) (err error) {
    if err = workflow.ExecuteActivity(ctx, Reserve, o).Get(ctx, nil); err != nil { return }
    defer func() { if err != nil { workflow.ExecuteActivity(ctx, Release, o).Get(ctx, nil) } }()
    return workflow.ExecuteActivity(ctx, Charge, o).Get(ctx, nil)
}
```

Note on the Go sample: if the workflow's context was cancelled, the compensation needs `workflow.NewDisconnectedContext`, or it is cancelled too.

Temporal and similar durable-execution engines persist workflow history, replaying the code after crashes, so workflow code must be deterministic.

## Interview check

**Q: A compensation fails. What now?**
> Retry with backoff since it must be idempotent; after that, alert and route to a human queue.

**Q: What if the email already went out?**
> Some actions cannot be undone. Move them after the pivot or send a correction.

**Q: Why is isolation missing?**
> Local commits are visible at once. Use PENDING states so readers can treat data accordingly.

**Q: Where does saga state live?**
> In the orchestrator's database, updated in one transaction with the outbox.

**Q: Is the orchestrator a single point of failure?**
> Not if stateless with persisted state, and replicas take over. It can become a god service if it holds domain logic.

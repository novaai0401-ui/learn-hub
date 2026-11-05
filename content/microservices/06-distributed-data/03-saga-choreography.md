---
title: Saga with choreography
description: Event-driven sagas and when each coordination style wins.
minutes: 12
objectives:
  - Simulate a choreographed saga on an event bus
  - Compare with orchestration
  - Handle out-of-order events
---

## Explain it like I'm 10

In a choreographed saga, there is no central coordinator. Each service listens for events and reacts by doing its step and publishing a new event. This lesson compares it with orchestration and shows when each wins.

Think of a dance with no leader. Each dancer knows: "when my partner turns, I step left". The dance flows from everyone reacting to each other. It works well for short routines, but with many dancers it becomes hard to see the whole dance or find who missed a step.

Tiny example: Orders publishes OrderPlaced. Inventory hears it, reserves stock and publishes StockReserved. Payments hears that, charges and publishes PaymentFailed. Inventory hears PaymentFailed and releases the stock. Nobody holds the full plan; it lives in the event links.

Words to know:
- **Choreography**: services coordinate by reacting to events.
- **Event**: a message saying something happened.
- **Publish / subscribe**: sending events, and listening for them.
- **Orchestration**: the alternative with a central coordinator.
- **Coupling through events**: services depending on each other's event shapes.
- **Visibility**: how easily you can see the whole process.

## Choreography

No conductor: each service reacts to events and publishes its own. Loose and simple for 2 to 4 steps. Beyond that the flow exists only in people's heads, cycles appear, and "where is order 42?" needs tracing.

| | Orchestration | Choreography |
|---|---|---|
| Flow visible | One place | Spread out |
| Coupling | To orchestrator | To events |
| Single failure focus | Yes, though replicated | No |
| Best for | Many steps, branching | Few steps |

```python run
from collections import deque
bus = deque([("OrderPlaced", 1)])
handlers = {
    "OrderPlaced": lambda o: [("StockReserved", o)],
    "StockReserved": lambda o: [("PaymentFailed", o)],
    "PaymentFailed": lambda o: [("StockReleased", o)],
    "StockReleased": lambda o: [("OrderCancelled", o)],
}
while bus:
    name, order = bus.popleft()
    print(name)
    bus.extend(handlers.get(name, lambda o: [])(order))
```

```python exercise id=ooo
# Events can arrive out of order. Apply only those with seq == last+1; buffer others. Print applied order.
arrivals = [(2, "paid"), (1, "placed"), (3, "shipped")]
print("TODO")
```
```text expect id=ooo
['placed', 'paid', 'shipped']
```
```python solution id=ooo
arrivals = [(2, "paid"), (1, "placed"), (3, "shipped")]
buf, last, out = {}, 0, []
for s, v in arrivals:
    buf[s] = v
    while last + 1 in buf:
        last += 1
        out.append(buf.pop(last))
print(out)
```

**TypeScript (Node)**
```ts
await consumer.run({ eachMessage: async ({ message }) => {
  const e = JSON.parse(message.value!.toString());
  if (e.type === "PaymentFailed") await tx(async t => { await release(t, e.orderId); await outbox(t, "StockReleased", e); });
}});
```
**Java (Spring Kafka)**
```java
@KafkaListener(topics = "payments") @Transactional
void on(PaymentFailed e) { stock.release(e.orderId()); outbox.add(new StockReleased(e.orderId())); }
```
**Python (FastAPI worker)**
```python
async def on_payment_failed(e, session):
    await release(session, e["orderId"])
    session.add(Outbox(type="StockReleased", payload=e))
```
**Go**
```go
func onPaymentFailed(ctx context.Context, tx pgx.Tx, e Event) error {
    if err := release(ctx, tx, e.OrderID); err != nil { return err }
    return addOutbox(ctx, tx, "StockReleased", e)
}
```

## Interview check

**Q: Which do you pick for a 7-step checkout?**
> Orchestration: visible state, timeouts, easier change.

**Q: How do you time out in choreography?**
> Each service needs its own timer, or a monitor. That awkwardness is a reason to orchestrate.

**Q: How do you see saga status?**
> Build a read model from events, keyed by correlation ID.

**Q: What are the risks of event chains?**
> Cyclic dependencies, hidden flow, unknown consumers on schema change.

**Q: Can you mix?**
> Yes: orchestrate inside a context, events between contexts.

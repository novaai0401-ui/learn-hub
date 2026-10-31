---
title: Design and debug scenarios
description: Design order checkout, then diagnose three production incidents.
minutes: 22
objectives:
  - Structure a microservice design answer
  - Debug from symptoms with signals
---

## Design: food order checkout

1. **Clarify:** 2k orders/s at peak, payment via a provider, inventory by restaurant.
2. **Contexts:** Order, Payment, Restaurant, Delivery, Notification.
3. **Flow:** an orchestrated saga: order `PENDING`, authorise payment, restaurant accepts (pivot), capture, assign rider. Failure voids the authorisation.
4. **Reliability:** outbox per service, idempotency key from client, inbox dedupe, timeout then cancel for no acceptance.
5. **Reads:** CQRS order-status view pushed by SSE.
6. **Edge:** gateway auth, mobile BFF, per-user limits.
7. **Ops:** SLO on order placed; trace by order ID; canary.

## Debug

**Latency spike in one service, then everything.** Traces show waiting on a slow dependency, thread pools are full. No timeout or bulkhead. Fix: add both, plus breaker.

**Duplicate charges after a deploy.** Consumer rebalanced during slow processing; messages were redelivered; no dedupe. Fix: inbox plus idempotency key; tune `max.poll.interval.ms`.

**502s during each rollout.** Pods killed before endpoints update, no preStop. Fix: preStop delay and graceful drain.

```python run
sym = {"thread pools full": "add timeout and bulkhead", "dupes after rebalance": "idempotent consumer"}
print(sym["thread pools full"])
```

```python exercise id=triage
# Saga with a stuck order: orders PENDING for over 15 minutes get cancelled. Print ids.
orders = [("a", 5), ("b", 20), ("c", 16)]
print("TODO")
```
```text expect id=triage
b
c
```
```python solution id=triage
orders = [("a", 5), ("b", 20), ("c", 16)]
for i, age in orders:
    if age > 15:
        print(i)
```

## Interview check

**Q: First move in an outage?**
> Mitigate: rollback or shed, then diagnose.

**Q: What if the payment provider is down?**
> Queue as pending, tell the user, retry with same key.

**Q: Where can consistency be relaxed here?**
> Status views and notifications, not money.

**Q: How do you find stuck sagas?**
> Timeouts in the orchestrator and a sweeper query with alerts.

**Q: Kafka consumer lag grows, why?**
> Slow handler, poison retry, too few partitions or consumers; check per-partition lag.

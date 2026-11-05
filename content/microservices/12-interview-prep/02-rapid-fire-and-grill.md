---
title: Rapid fire and grill-me round
description: Short drills, then a mock with escalating follow-ups.
minutes: 20
objectives:
  - Answer in a sentence
  - Survive three levels of follow-up
---

## Explain it like I'm 10

This lesson starts with quick drills and then moves into mock "grill" rounds, where an interviewer takes a confident claim, like "we use retries", and keeps asking harder follow-ups.

Think of a friend saying "my bike has brakes". A curious mechanic asks: "Front or back? What if they are wet? What if you are going downhill fast? What if the cable snaps?" Each answer leads to a sharper question.

Tiny example: the claim "We use Kafka, so we get exactly-once." The grill: "Exactly-once between which points? What about the database write in your consumer? What happens if the consumer crashes after writing but before committing the offset?" The strong answer: Kafka's guarantees cover Kafka; end-to-end you need idempotent consumers.

Words to know:
- **Rapid fire**: short questions with one-line answers.
- **Grill**: a chain of escalating follow-up questions.
- **Exactly-once**: a delivery promise that is only true within limits.
- **Offset**: a consumer's position in a Kafka partition.
- **SLO alerting**: alerting based on service level objectives.

## Rapid fire

| Q | A |
|---|---|
| Idempotent HTTP verbs | GET, HEAD, PUT, DELETE, OPTIONS, TRACE |
| Default Kafka guarantee to rely on | At-least-once |
| Breaker states | Closed, open, half-open |
| Liveness dep check? | No |
| `traceparent` trace id length | 32 hex |
| CAP's C | Linearisable |
| 99.9% per 30 days | 43.2 min |
| Saga isolation? | None; countermeasures |
| Client-credentials for | Service to service |
| Conway year | 1968 |
| Resilience4j default order, outermost first | Retry, CircuitBreaker, RateLimiter, TimeLimiter, Bulkhead |
| Istio default retries | 2 |
| Istio default request timeout | None |
| Istio `consecutive5xxErrors` default | 5 |
| K8s `terminationGracePeriodSeconds` default | 30 s |
| Rolling `maxSurge` default | 25% |
| Fast-burn page for 99.9% | 14.4 over 1 h and 5 min |
| Schema Registry default mode | BACKWARD |
| BACKWARD: upgrade first | Consumers |
| 2PC weakness | Blocks if coordinator dies |
| Saga step after the pivot | Retriable |
| Token flow, service to service | Client credentials |
| `aud` claim means | Intended recipient |
| Little's law | L = λW |
| Utilisation 90%, M/M/1 time | 10× service time |
| Fencing token checked by | The storage resource |
| RTO vs RPO | Time to recover vs data lost |
| Deprecation header RFC | 9745 |

## Grill: "We use retries."

1. **How many, on what?** Three on transient errors with jittered backoff.
2. **Payment POST timed out?** Same idempotency key retried; the unique constraint gives one charge.
3. **Provider ignores keys?** Query status by our reference before retrying, and reconcile daily.
4. **Downstream dying?** Budget and breaker stop retries; the caller gets a clear pending state.

## Grill: "We use Kafka, so exactly-once."

1. **Across what?** Kafka transactions cover topics and offsets only.
2. **Writes to Postgres?** Outside it: use an inbox table or upserts.
3. **Rebalance mid-batch?** Redelivery, hence idempotency.

## Grill: "We have a circuit breaker."

1. **Per what?** Per dependency, per instance. Shared state is rarely worth it.
2. **Low traffic?** With a minimum of 100 calls it never opens, so lower the window.
3. **Slow, not failing?** Count slow calls with a lower threshold, or nothing trips.
4. **Half-open stampede?** Only permitted probes pass; the rest fast-fail.

## Grill: "We alert on SLOs."

1. **Which SLI?** Good over valid requests, seen at the edge.
2. **Budget gone?** The agreed policy pauses risky releases.
3. **Why two windows?** Significance plus current state, so the alert clears.
4. **Low traffic?** Synthetic probes, or a longer window.

```python run
print(sorted(["open", "closed", "half-open"]))
```

```python exercise id=rf
# Print the minutes of downtime per 30 days for 99.99%, to 2 decimals.
print("TODO")
```
```text expect id=rf
4.32
```
```python solution id=rf
print(f"{30 * 24 * 60 * 0.0001:.2f}")
```

## Interview check

**Q: Follow-up you cannot answer?**
> Say so, reason from first principles, and state assumptions.

**Q: How long should an answer be?**
> One-line claim, mechanism, trade-off, example.

**Q: Show seniority how?**
> Name failure modes and what you would measure.

**Q: "Would you use X?"**
> Give the conditions under which you would not.

**Q: Rehearse how?**
> Aloud, and against a timer.

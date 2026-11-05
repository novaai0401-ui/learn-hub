---
title: Grill-me round two
description: Five escalating grills on data, failure, migration, security and lead-level judgement.
minutes: 22
objectives:
  - Hold up under four levels of follow-up
  - Spot the flawed claim in a design
---

## Explain it like I'm 10

This lesson gives five more grill rounds, each starting from a statement a candidate might make, such as "each service has its own database", and pushing into data, failure, migration, security and leadership judgement.

Think of a debate coach who takes each of your claims and asks "and then what?" until you show you have thought it all the way through, including the messy parts.

Tiny example: "Our mesh handles resilience." Follow-ups: "Does the mesh know which calls are safe to retry? Who sets the timeouts? What happens when mesh retries stack on top of your app's retries?" A strong answer: the mesh gives tools, but the application must decide idempotency, timeouts and budgets.

The last round asks you to describe a bad architecture decision you made, which tests honesty and learning.

Words to know:
- **Grill round**: an escalating chain of interview questions.
- **Lead-level judgement**: deciding well under uncertainty and owning the outcome.
- **Migration plan**: the steps to move from one system to another.
- **Retry amplification**: retries at several layers multiplying traffic.

Cover the answers and say yours aloud first.

## Grill: "We use a saga for checkout."

1. **Payment succeeds, then stock runs out?** Reserve before charging, and make charging the pivot. If stock can fail later, refund as compensation.
2. **Two sagas reserve the last item?** The stock service's local transaction decides: a conditional update (`qty >= 1`) lets exactly one win. Isolation fails between steps, not inside one.
3. **The refund call fails?** Retry idempotently with backoff; then a human queue. The saga stays `COMPENSATING`, visible to support.
4. **Orchestrator crashes mid-step?** State was persisted with the outbox. A replica resumes and resends the command, so participants must dedupe by saga ID and step.

## Grill: "Each service has its own database."

1. **Show me a user's orders with names.** API composition, with a batched call. Or a read model if the page is hot.
2. **User service is down?** Degrade the field, or use a local replica fed by events.
3. **Finance wants a join across all?** Stream to a warehouse, with data contracts, not read access.
4. **A team wants direct read access for speed?** No: it couples them to your schema. Offer a read API or published events.

## Grill: "Our mesh handles resilience."

1. **What are the default retries?** Two attempts on connection-level failures in Istio, so app retries multiply them.
2. **And timeouts?** Off by default, so set them.
3. **Can it do fallbacks?** No: it does not know the domain. It returns an error, and the app chooses a default.
4. **Does mTLS authorise users?** No. It proves a workload. User authorisation stays in tokens and policy.

## Grill: "We will migrate the monolith in a year."

1. **What goes first?** A valuable, low-risk edge capability; not the core.
2. **How do you prove parity?** Shadow reads, comparison rate, reconciliation.
3. **Who owns the old code meanwhile?** A named team, with new features in new services only, or the target moves.
4. **It stalls at 70%. What now?** Ask if the rest needs moving at all. A smaller, modular core is a fine end state; record the decision in an ADR.

## Grill: "Tell me about a bad architecture decision."

1. **What signal did you miss?** Name a metric, such as deploy coupling.
2. **Why did people agree?** Name the incentive.
3. **How did you reverse it?** Incrementally, with the cost stated.
4. **What changed in how you decide?** ADRs, a reversibility check, and a time-boxed spike.

```python run
def amp(*layers):
    n = 1
    for a in layers:
        n *= a
    return n
print(amp(3, 3))   # app 3 attempts x mesh 3 attempts (1 + 2 default retries)
print(amp(3, 3, 3))
```

```python exercise id=flaw
# Match each claim to its flaw by key and print the flaws in claim order.
flaws = {"exactly-once": "only inside Kafka", "mesh-fallback": "no domain knowledge", "jwt-revoke": "needs short TTL or deny-list"}
claims = ["mesh-fallback", "jwt-revoke"]
print("TODO")
```
```text expect id=flaw
no domain knowledge
needs short TTL or deny-list
```
```python solution id=flaw
flaws = {"exactly-once": "only inside Kafka", "mesh-fallback": "no domain knowledge", "jwt-revoke": "needs short TTL or deny-list"}
claims = ["mesh-fallback", "jwt-revoke"]
for c in claims:
    print(flaws[c])
```

```python exercise id=stockrace
# Two sagas race for qty 1. Apply a conditional decrement in order; print who wins.
qty = 1
for saga in ["s1", "s2"]:
    pass
print("TODO")
```
```text expect id=stockrace
s1 reserved
s2 rejected
```
```python solution id=stockrace
qty = 1
for saga in ["s1", "s2"]:
    if qty >= 1:
        qty -= 1
        print(saga, "reserved")
    else:
        print(saga, "rejected")
```

## Interview check

**Q: How do you handle a question on a tool you have not used?**
> Say so, then reason from the mechanism it must have, and name what you would verify.

**Q: How do you show lead-level judgement?**
> State the cost, who pays it, how you would reverse the decision, and the signal that would change your mind.

**Q: What is an ADR?**
> An Architecture Decision Record: a short note with context, decision and consequences, kept with the code.

**Q: Your team disagrees on sync versus events. What do you do?**
> Name the requirement in dispute, run a small spike, decide, record it, and set a review trigger.

**Q: What is the most senior answer to "should we use microservices"?**
> Questions first: what hurts now, and is that pain structural, organisational or scale? Then the smallest change that removes it.

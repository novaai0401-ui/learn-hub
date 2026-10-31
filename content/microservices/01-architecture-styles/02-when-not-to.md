---
title: When not to use microservices
description: The microservice premium, prerequisites, and a scoring exercise for the decision.
minutes: 12
objectives:
  - Name the prerequisites for microservices
  - Argue when to stay a monolith
  - Give the legitimate reasons to split
---

## The premium

Martin Fowler's "microservice premium": they cost productivity at low complexity and pay off only above a threshold. His "MonolithFirst" advice follows: boundaries are hard to get right early, and moving a wrong boundary between services is far costlier than within a process.

Prerequisites (Fowler's "MicroservicePrerequisites"): rapid provisioning, basic monitoring, rapid application deployment. Add today: CI per service, tracing, on-call ownership.

**Good reasons to split:** independent scaling of a very different load profile; team contention on one deploy; different compliance scope (PCI card vault); different runtime needs (GPU); fault isolation.

**Bad reasons:** resume, "it is modern", a messy codebase (you will get messy services plus a network), a team of five.

```python run
def verdict(teams, deploy_contention, distinct_scaling, has_platform):
    score = (teams >= 3) + deploy_contention + distinct_scaling
    if not has_platform:
        return "modular monolith (no platform yet)"
    return "extract services" if score >= 2 else "modular monolith"

print(verdict(1, False, False, False))
print(verdict(8, True, False, True))
print(verdict(2, False, True, True))
```

```python exercise id=score
# Add a rule to verdict: a compliance scope always extracts just that one service,
# returning "extract the compliance service", checked before everything else.
def verdict(teams, compliance):
    return "modular monolith"
print(verdict(1, True))
print(verdict(1, False))
```
```text expect id=score
extract the compliance service
modular monolith
```
```python solution id=score
def verdict(teams, compliance):
    if compliance:
        return "extract the compliance service"
    return "modular monolith"
print(verdict(1, True))
print(verdict(1, False))
```

The extraction seam looks alike everywhere: call an interface, then swap the in-process implementation for a client.

**TypeScript (Node)**
```ts
const billing: Billing = flags.remoteBilling ? new HttpBilling(url) : createBilling(db);
```
**Java (Spring Boot)**
```java
@Bean @ConditionalOnProperty("billing.remote") Billing remote(RestClient c) { return new HttpBilling(c); }
```
**Python (FastAPI)**
```python
def get_billing() -> Billing:
    return HttpBilling(settings.url) if settings.remote_billing else LocalBilling()
```
**Go**
```go
var b billing.Billing = billing.NewLocal(db)
if cfg.RemoteBilling { b = billing.NewHTTP(cfg.URL) }
```

## Interview check

**Q: A 6-person startup asks for microservices. Your answer?**
> No: a modular monolith. They lack the team contention that services solve, and their domain boundaries are still moving.

**Q: Is team size the only signal?**
> No. Distinct scaling, compliance scope, or runtime needs can justify one service even in a small company. Extract that one, not everything.

**Q: Have companies moved back?**
> Yes. Amazon Prime Video's 2023 post moved one monitoring pipeline from distributed serverless parts to a single process and reported about 90% cost reduction. It concerned one workload, not all of Prime Video.

**Q: What must exist before the first split?**
> Automated deploys, monitoring and tracing, per-service ownership and on-call, and a way to provision quickly.

**Q: How do you tell messy code from a real need for services?**
> Ask whether the pain is coordination or scaling, or simply poor structure. Poor structure carries over the network and gets worse.

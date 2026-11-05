---
title: Deployment strategies and feature flags
description: Rolling, blue-green and canary on Kubernetes, flags, GitOps, and compatible rollouts.
minutes: 14
objectives:
  - Choose a rollout strategy
  - Calculate rolling-update pod counts
  - Separate deploy from release
---

## Explain it like I'm 10

There are several ways to release a new version safely. Rolling updates replace copies a few at a time, blue-green switches all traffic between two full environments, and canary releases send a small share of traffic first. Feature flags and GitOps add more control.

Think of changing the tyres on a team of buses. Rolling: change one bus at a time while others keep running. Blue-green: have a whole second fleet ready and swap every passenger at once, with the old fleet waiting in case. Canary: put a few passengers on the new bus first and watch closely.

Tiny example: on Kubernetes, a rolling update of 10 pods, with the 25 percent defaults, may start up to 3 extra new pods and take down at most 2 old ones at a time. A canary sends 5 percent, then 25, then 100. A feature flag keeps new checkout code turned off until you flip it for 1 percent of users. Because old and new versions run side by side, they must both work with the same database and messages.

Words to know:
- **Rolling update**: gradually replacing old instances.
- **Blue-green deployment**: two full environments and an instant switch.
- **Canary release**: sending a small share of traffic to the new version.
- **Feature flag**: a switch that turns code on or off at runtime.
- **GitOps**: managing deployments by changing files in Git.
- **Compatible rollout**: old and new versions coexisting safely.
- **Rollback**: returning to the previous version.

## Strategies

| Strategy | Rollback | Cost | Risk |
|---|---|---|---|
| Rolling | Slow, roll forward | Low | Two versions mix |
| Blue-green | Instant switch | Double capacity | All traffic at once |
| Canary | Fast, small blast radius | Needs metrics | Low traffic is hard to judge |
| Shadow | Nothing to roll back | Double load | Side effects |

Every strategy except recreate means **two versions run at once**, so each release must be compatible with the previous one, for both API and schema. That is what expand and contract is for.

A Kubernetes rolling update is governed by `maxSurge` and `maxUnavailable`, both defaulting to 25%. Surge rounds up and unavailable rounds down.

**Deploy versus release:** a deploy puts code on servers; a release exposes behaviour. Flags split them, so you can ship dark and turn on for 1%. Flag kinds: release (short-lived), ops (kill switch), experiment, permission. Remove release flags, as Knight Capital's dead flag reuse shows the danger. OpenFeature is a vendor-neutral flag API.

**GitOps:** desired state in Git, with Argo CD or Flux reconciling the cluster.

```python run
import math
def bounds(replicas, surge, unavail):
    s = math.ceil(replicas * surge)
    u = math.floor(replicas * unavail)
    return replicas + s, replicas - u
print(bounds(10, 0.25, 0.25))
print(bounds(4, 0.25, 0.25))
```

With 10 replicas it may run up to 13 pods and no fewer than 8 available.

```python exercise id=rollout
# Canary analysis: at each step compare canary to baseline. Abort if canary error rate
# exceeds 2x the baseline, or p99 exceeds 1.2x. Print the outcome.
base = (0.01, 200)
steps = [(5, 0.012, 210), (25, 0.015, 230), (50, 0.015, 260)]
print("TODO")
```
```text expect id=rollout
5 pass
25 pass
50 abort
```
```python solution id=rollout
base = (0.01, 200)
steps = [(5, 0.012, 210), (25, 0.015, 230), (50, 0.015, 260)]
for w, e, p in steps:
    bad = e > 2 * base[0] or p > 1.2 * base[1]
    print(w, "abort" if bad else "pass")
    if bad:
        break
```

```python exercise id=flag
# Percentage rollout that is sticky: enabled if crc32("flag:user") % 100 < pct. Print users enabled at 50,
# then whether all those stay enabled at 80.
import zlib
users = ["u1", "u2", "u3", "u4"]
print("TODO")
```
```text expect id=flag
['u1', 'u3', 'u4']
True
```
```python solution id=flag
import zlib
users = ["u1", "u2", "u3", "u4"]
def on(u, pct):
    return zlib.crc32(f"checkout:{u}".encode()) % 100 < pct
a = [u for u in users if on(u, 50)]
print(a)
print(all(on(u, 80) for u in a))
```

## Rollout and flags

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
spec:
  strategy:
    canary:
      steps:
        - setWeight: 10
        - pause: { duration: 5m }
        - analysis: { templates: [{ templateName: success-rate }] }
        - setWeight: 50
```
**TypeScript (OpenFeature)**
```ts
const client = OpenFeature.getClient();
const on = await client.getBooleanValue("new-checkout", false, { targetingKey: userId });
```
**Java (Spring Boot, OpenFeature)**
```java
Client client = OpenFeatureAPI.getInstance().getClient();
boolean on = client.getBooleanValue("new-checkout", false, new ImmutableContext(userId));
```
**Python (FastAPI, OpenFeature)**
```python
client = api.get_client()
on = client.get_boolean_value("new-checkout", False, EvaluationContext(targeting_key=user_id))
```
**Go (OpenFeature)**
```go
client := openfeature.NewClient("orders")
on, _ := client.BooleanValue(ctx, "new-checkout", false, openfeature.NewEvaluationContext(userID, nil))
```

## Interview check

**Q: Why must every deploy be backward compatible?**
> Old and new run together in any rollout, and rollback returns to old code against new data.

**Q: Blue-green with a database?**
> The database is shared, so the schema must suit both colours. That is the hard part.

**Q: Why is canary weak for a low-traffic service?**
> Too few requests for significance. Use synthetic traffic or longer bakes.

**Q: What is the risk of flags?**
> Untested combinations and dead code. Give each an owner and an expiry.

**Q: Rollback or roll forward?**
> Rollback first when it is safe. After a destructive migration only forward works, which is why contract steps come later.

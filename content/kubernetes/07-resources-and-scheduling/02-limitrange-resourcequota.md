---
title: LimitRange and ResourceQuota
description: Namespace guardrails. LimitRange defaults and min/max per container, ResourceQuota totals and object counts, why quota forces requests, and how quota interacts with rollouts.
minutes: 12
objectives:
  - Use LimitRange to default and bound container resources
  - Use ResourceQuota to cap a namespace's total requests, limits and object counts
  - Explain why a quota on requests.cpu rejects Pods without requests
  - Predict quota failures during a rolling update
---

## Explain it like I'm 10

When many teams share a cluster, each namespace needs guardrails. A LimitRange sets default and maximum sizes for each container. A ResourceQuota caps the total a whole namespace can use.

Think of a class pizza party. The LimitRange says each child gets 2 slices unless they ask otherwise, and no more than 4. The ResourceQuota says the class gets 40 slices in total. If the class has eaten 40, the next child gets nothing, even if they only want 1.

Tiny example: a namespace quota of 10 CPU requests. A Deployment of 10 Pods at 0.9 CPU uses 9. A rolling update with maxSurge 1 needs an 11th Pod, which would make 9.9: fine. With maxSurge 2, 10.8 exceeds quota, so the extra Pod is refused and the rollout stalls. Once a quota tracks CPU, every Pod must declare a CPU request, which a LimitRange default can supply.

Words to know:
- **LimitRange**: per-container or per-Pod defaults and bounds.
- **ResourceQuota**: total limits for a namespace.
- **Object count quota**: limits on numbers of things, like Services.
- **Default request / limit**: values filled in when a container sets none.
- **Admission**: where defaults are applied and quotas checked.
- **Exceeded quota**: the error when a namespace is full.

## LimitRange: per-object defaults and bounds

```yaml
apiVersion: v1
kind: LimitRange
metadata: { name: defaults, namespace: team-a }
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 100m, memory: 256Mi }   # applied if the container sets no request
      default:        { cpu: 500m, memory: 512Mi }   # applied if the container sets no limit
      min:            { cpu: 50m,  memory: 64Mi }
      max:            { cpu: "2",  memory: 2Gi }
      maxLimitRequestRatio: { memory: "2" }
    - type: PersistentVolumeClaim
      max: { storage: 50Gi }
```

It is enforced by an **admission plugin at Pod creation**. Existing Pods are not changed, and violations are rejected
with `403 Forbidden ... maximum cpu usage per Container is 2`.

## ResourceQuota: namespace totals

```yaml
apiVersion: v1
kind: ResourceQuota
metadata: { name: team-a, namespace: team-a }
spec:
  hard:
    requests.cpu: "20"
    requests.memory: 40Gi
    limits.memory: 60Gi
    pods: "100"
    services.loadbalancers: "2"
    persistentvolumeclaims: "20"
    requests.storage: 500Gi
    count/deployments.apps: "30"
```

* Once a quota tracks `requests.cpu`, **every new Pod must specify a CPU request** (or get one from a LimitRange
  default). Otherwise it is rejected: `must specify requests.cpu`. That is why LimitRange and ResourceQuota usually ship
  together.
* Quota is checked at **admission**, against the sum of requests of non-terminal Pods. Rejections happen at Pod
  creation, so for a Deployment you see it on the **ReplicaSet**:
  `kubectl describe rs` shows `FailedCreate ... exceeded quota`. The Deployment itself looks fine but is stuck.
* Scopes (`BestEffort`, `NotTerminating`, `PriorityClass`) let you set different quotas per class.

```bash
kubectl describe quota -n team-a
```

Sample output:

```text
Name:            team-a
Resource         Used   Hard
--------         ----   ----
limits.memory    44Gi   60Gi
pods             38     100
requests.cpu     18500m 20
requests.memory  30Gi   40Gi
```

## Simulation: quota during a rollout

Surge Pods count against quota. A namespace near its CPU quota can deploy fine at steady state but fail every rollout.

```js run
function admit(quota, used, pod) {
  for (const [k, v] of Object.entries(pod)) {
    if (quota[k] !== undefined && used[k] + v > quota[k]) return `rejected: exceeded quota ${k} (used ${used[k]}, requested ${v}, hard ${quota[k]})`;
  }
  for (const [k, v] of Object.entries(pod)) used[k] += v;
  return "admitted";
}
const quota = { "requests.cpu": 4000, pods: 10 };      // millicores
const used = { "requests.cpu": 3500, pods: 7 };         // 7 x 500m running
console.log("surge pod 1:", admit(quota, used, { "requests.cpu": 500, pods: 1 }));
console.log("surge pod 2:", admit(quota, used, { "requests.cpu": 500, pods: 1 }));
```

## Exercise: apply LimitRange defaults, then quota

Write `mutate(container, lr)` that fills in missing requests and limits from a LimitRange (`defaultRequest`,
`default`). Note the real rule: if a container sets a **limit but no request**, the request defaults to **the limit**,
not to `defaultRequest`. Then `validate(container, lr)` checks `max` for limits. Print the results.

```js exercise id=limitrange
function mutate(ct, lr) {
  const out = { requests: { ...ct.requests }, limits: { ...ct.limits } };
  // TODO
  return out;
}
function validate(ct, lr) {
  // TODO: return "ok" or "forbidden: maximum <res> usage per Container is <max>"
  return "ok";
}
const lr = { defaultRequest: { cpu: 100, memory: 256 }, default: { cpu: 500, memory: 512 }, max: { cpu: 2000, memory: 2048 } };
const a = mutate({}, lr);
const b = mutate({ limits: { cpu: 1000 } }, lr);
const c = mutate({ requests: { cpu: 3000 }, limits: { cpu: 3000 } }, lr);
console.log(JSON.stringify(a), validate(a, lr));
console.log(JSON.stringify(b), validate(b, lr));
console.log(JSON.stringify(c), validate(c, lr));
```

```text expect id=limitrange
{"requests":{"cpu":100,"memory":256},"limits":{"cpu":500,"memory":512}} ok
{"requests":{"cpu":1000,"memory":256},"limits":{"cpu":1000,"memory":512}} ok
{"requests":{"cpu":3000,"memory":256},"limits":{"cpu":3000,"memory":512}} forbidden: maximum cpu usage per Container is 2000
```

```js solution id=limitrange
function mutate(ct, lr) {
  const out = { requests: { ...ct.requests }, limits: { ...ct.limits } };
  for (const r of ["cpu", "memory"]) {
    if (out.limits[r] === undefined) out.limits[r] = lr.default[r];
    if (out.requests[r] === undefined) out.requests[r] = ct.limits?.[r] !== undefined ? ct.limits[r] : lr.defaultRequest[r];
  }
  return out;
}
function validate(ct, lr) {
  for (const r of ["cpu", "memory"]) if (ct.limits[r] > lr.max[r]) return `forbidden: maximum ${r} usage per Container is ${lr.max[r]}`;
  return "ok";
}
const lr = { defaultRequest: { cpu: 100, memory: 256 }, default: { cpu: 500, memory: 512 }, max: { cpu: 2000, memory: 2048 } };
const a = mutate({}, lr);
const b = mutate({ limits: { cpu: 1000 } }, lr);
const c = mutate({ requests: { cpu: 3000 }, limits: { cpu: 3000 } }, lr);
console.log(JSON.stringify(a), validate(a, lr));
console.log(JSON.stringify(b), validate(b, lr));
console.log(JSON.stringify(c), validate(c, lr));
```

## Interview check

**Q: LimitRange vs ResourceQuota?**
> LimitRange works per object: it sets default requests and limits and enforces min, max and ratio for each container, Pod or PVC. ResourceQuota works on namespace aggregates: total requests and limits, storage, and object counts.

**Q: After adding a ResourceQuota, Pod creation fails with "must specify requests.cpu". Why?**
> A quota that tracks a compute resource requires every new Pod to declare it. Add requests, or a LimitRange with `defaultRequest`.

**Q: A rollout hangs and the Deployment shows no error. Where do you look?**
> At the new ReplicaSet's events (`kubectl describe rs`). Quota or admission rejections show there as `FailedCreate`, because the ReplicaSet creates the Pods. Also check `kubectl get events -n ns`.

**Q: Does ResourceQuota consider actual usage?**
> No. It sums the declared requests and limits of non-terminal Pods at admission time. Actual usage is irrelevant.

**Q: How do you give a multi-tenant cluster fair sharing?**
> Namespace per team, with ResourceQuota and LimitRange, RBAC scoped to the namespace, default-deny NetworkPolicies, Pod Security `restricted`, and PriorityClasses with quota scopes so tenants cannot create high-priority Pods that preempt others.

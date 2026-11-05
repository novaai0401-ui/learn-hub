---
title: Quotas and limit ranges per project
description: ResourceQuota, ClusterResourceQuota and LimitRange, how admission applies defaults then checks quota, and the failure messages you see.
minutes: 14
objectives:
  - Write a ResourceQuota and LimitRange for a project
  - Explain the admission order (LimitRange defaults, then quota check)
  - Use ClusterResourceQuota for multi-project tenants
  - Diagnose "exceeded quota" and "must specify limits" errors
---

## Explain it like I'm 10

When many teams share a cluster, you need fair limits. A ResourceQuota caps how much one project can use in total. A LimitRange sets default and maximum sizes for each container. ClusterResourceQuota caps several projects together.

Think of a school canteen. The quota is "your class may take at most 30 meals". The limit range is "each plate gets one scoop by default, and no more than three". If someone shows up without asking for a size, they get the default scoop; if your class has already taken 30 meals, the next request is refused.

Tiny example: a project's quota allows 4 CPU of requests (requests.cpu: 4). A LimitRange gives each container a default CPU request of 500m. Admission first fills in the default, then checks the quota. With 8 pods already using 4 CPU, the ninth pod is rejected with "exceeded quota".

Words to know:
- **ResourceQuota**: total limits for a namespace.
- **ClusterResourceQuota**: a quota shared across several projects selected by label.
- **LimitRange**: default and min/max sizes per container or pod.
- **Request / limit**: guaranteed amount / maximum amount for a container.
- **Admission**: checks the API server runs before saving an object.
- **m (millicores)**: thousandths of a CPU; 500m is half a CPU.

## The objects

```yaml
apiVersion: v1
kind: ResourceQuota
metadata: { name: compute, namespace: team-a }
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    limits.cpu: "8"
    limits.memory: 16Gi
    pods: "20"
    count/routes.route.openshift.io: "10"
    persistentvolumeclaims: "5"
    requests.storage: 100Gi
---
apiVersion: v1
kind: LimitRange
metadata: { name: defaults, namespace: team-a }
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 100m, memory: 256Mi }   # applied when a container sets no request
      default:        { cpu: 500m, memory: 512Mi }   # applied when a container sets no limit
      max:            { cpu: "2",  memory: 2Gi }
      min:            { cpu: 50m,  memory: 64Mi }
      maxLimitRequestRatio: { cpu: "10" }
```

**Admission order for a new pod:** the LimitRanger plugin **fills defaults** and checks min/max, *then* the
ResourceQuota plugin checks that the sum of all pods' requests and limits stays under `hard`. Important rule: once a
quota covers `requests.cpu` or `limits.memory`, **every pod must specify them** (or get them from a LimitRange
default) or it is rejected.

**ClusterResourceQuota** (OpenShift-only, `quota.openshift.io/v1`) spans several projects, selected by label or by
the `openshift.io/requester` annotation, so a team cannot dodge its quota by creating more projects:

```bash
oc create clusterquota team-a --project-label-selector=team=a --hard=pods=50,requests.cpu=20
oc describe clusterquota team-a
```

Quotas apply to **pod creation**. A Deployment whose new pods are rejected shows the error on the **ReplicaSet**
events, not the Deployment:

```text
Warning  FailedCreate  replicaset/web-6d8f  Error creating: pods "web-6d8f-abc" is forbidden:
         exceeded quota: compute, requested: requests.cpu=500m, used: requests.cpu=3800m, limited: requests.cpu=4
```

Rolling updates need headroom: with `maxSurge: 25%` you temporarily run extra pods, which must fit the quota.
Build pods and Tekton TaskRun pods count too.

## Simulation: LimitRange + quota admission

```js run
const toMilli = s => s.endsWith("m") ? parseInt(s) : Math.round(parseFloat(s) * 1000);
const lr = { defaultRequest: { cpu: "100m" }, default: { cpu: "500m" }, max: { cpu: "2" } };
const quota = { hard: { "requests.cpu": 4000, "limits.cpu": 8000, pods: 5 }, used: { "requests.cpu": 0, "limits.cpu": 0, pods: 0 } };

function admit(pod) {
  const c = { ...pod.resources };
  c.request = c.request ?? lr.defaultRequest.cpu;
  c.limit = c.limit ?? lr.default.cpu;
  if (toMilli(c.limit) > toMilli(lr.max.cpu)) return `${pod.name}: forbidden, maximum cpu usage per Container is 2`;
  const want = { "requests.cpu": toMilli(c.request), "limits.cpu": toMilli(c.limit), pods: 1 };
  for (const [k, v] of Object.entries(want))
    if (quota.used[k] + v > quota.hard[k]) return `${pod.name}: exceeded quota ${k} used=${quota.used[k]} +${v} > ${quota.hard[k]}`;
  for (const [k, v] of Object.entries(want)) quota.used[k] += v;
  return `${pod.name}: admitted req=${c.request} lim=${c.limit}`;
}
const pods = [
  { name: "a", resources: {} },
  { name: "b", resources: { request: "1500m", limit: "2" } },
  { name: "c", resources: { request: "1", limit: "3" } },
  { name: "d", resources: { request: "2", limit: "2" } },
  { name: "e", resources: { request: "300m" } },
];
pods.forEach(p => console.log(admit(p)));
console.log(quota.used);
```

Simplification: only CPU is modelled; real admission evaluates every resource in the quota and LimitRange at once.

## Exercise: how many replicas fit?

Quota `requests.memory = 8Gi` (8192 Mi), 1536 Mi already used. Each pod requests 512 Mi. A rolling update with
`maxSurge: 1` needs one extra pod at the peak. Print the maximum `replicas` you can set so the rollout still fits.

```js exercise id=quota-fit
const hardMi = 8192, usedMi = 1536, podMi = 512, surge = 1;
// TODO: max replicas r such that (r + surge) * podMi <= hardMi - usedMi
console.log(0);
```

```text expect id=quota-fit
12
```

```js solution id=quota-fit
const hardMi = 8192, usedMi = 1536, podMi = 512, surge = 1;
console.log(Math.floor((hardMi - usedMi) / podMi) - surge);
```

## Interview check

**Q: ResourceQuota vs LimitRange?**

> ResourceQuota caps the namespace total (CPU, memory, storage, object counts). LimitRange sets per-container or per-pod
> defaults and min/max. LimitRange defaults are applied first, then quota is checked.

**Q: A Deployment shows 0/3 ready and no pods exist. Where is the error?**

> On the ReplicaSet's events: `FailedCreate ... exceeded quota` or `must specify limits.cpu`. The Deployment only shows
> the ReplicaSet not progressing.

**Q: Why did adding a quota break pods that worked yesterday?**

> Once a quota covers requests or limits for a resource, every new pod must set them. Pods without them are rejected
> unless a LimitRange supplies defaults. Existing pods keep running until recreated.

**Q: How do you stop a team escaping its quota by creating more projects?**

> ClusterResourceQuota selecting all the team's projects by label or requester annotation, plus controlling
> self-provisioning.

**Q: How do quotas interact with rolling updates and builds?**

> Surge pods, build pods and pipeline pods all consume quota. Leave headroom or use `maxSurge: 0, maxUnavailable: 1`
> when quota is tight, at the cost of reduced capacity during the rollout.

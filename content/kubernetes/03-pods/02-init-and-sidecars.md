---
title: Multi-container Pods, init containers and native sidecars
description: When to put containers together, init container ordering, native sidecars (restartPolicy Always on an initContainer, on by default in 1.29, GA in 1.33), and the startup/shutdown ordering they guarantee.
minutes: 14
objectives:
  - Decide when a second container belongs in the same Pod
  - Explain init container semantics and ordering
  - Configure a native sidecar and explain what problem it fixed
  - Simulate container start and stop ordering
---

## Explain it like I'm 10

A Pod can have helper containers. Init containers run one by one before the main app, to prepare things. Sidecars run alongside the main app for its whole life, for jobs like shipping logs or proxying traffic.

Think of a school play. Before the show, stagehands set up the stage one task at a time: lights, then props (init containers). During the show, the sound engineer works alongside the actors the whole time (sidecar). The sound engineer must be ready before the actors start, and should keep working until the actors leave.

Tiny example: init container "wait-for-db" loops until the database answers, then exits. A native sidecar "log-agent" is an init container with restartPolicy Always: it starts first and keeps running. The main app starts after. On shutdown, the app stops first and the sidecar last, so no final logs are lost.

Words to know:
- **Init container**: runs to completion before app containers start.
- **Sidecar**: a helper container running alongside the main app.
- **Native sidecar**: an init container with restartPolicy Always.
- **Startup order**: init containers in order, then sidecars ready, then app.
- **Shutdown order**: app containers stop before native sidecars.
- **Shared volume**: storage containers in a Pod can both use.

## When containers share a Pod

Put containers in one Pod only when they **must share a lifecycle, network or files**: a log shipper reading the app's
log volume, a service-mesh proxy, a cloud-SQL auth proxy, a config reloader. Patterns you will hear about: **sidecar**
(extends the app), **ambassador** (proxies outbound), **adapter** (normalises output). Do not put a front end and its
API in one Pod: they scale differently.

## Init containers

```yaml
spec:
  initContainers:
    - name: wait-for-db
      image: busybox:1.36
      command: ["sh", "-c", "until nc -z postgres 5432; do sleep 2; done"]
    - name: migrate
      image: registry.example.com/api:2.3.0
      command: ["java", "-jar", "app.jar", "--migrate-only"]
  containers:
    - name: api
      image: registry.example.com/api:2.3.0
```

* They run **sequentially**, each to completion, before any app container starts.
* If one fails, kubelet retries it (per `restartPolicy`; with `Never` the Pod fails).
* They do not support liveness, readiness or startup probes (native sidecars, below, support probes).
* Resources: the effective request is `max(largest init request, sum of app requests)`, adjusted for sidecars.

## Native sidecars

The old problem: a sidecar as a regular container has **no ordering**. The proxy might not be ready when the app
starts. In a Job, the Pod never completes because the sidecar keeps running. On shutdown, the proxy may die before the
app finishes draining.

The fix, **native sidecars**: an **init container with `restartPolicy: Always`**. Alpha in 1.28, **beta and on by
default in 1.29**, **GA in 1.33**.

```yaml
spec:
  initContainers:
    - name: log-shipper
      image: fluent/fluent-bit:3.1
      restartPolicy: Always          # <- makes it a sidecar
      startupProbe:
        httpGet: { path: /api/v1/health, port: 2020 }
      volumeMounts: [{ name: logs, mountPath: /var/log/app }]
  containers:
    - name: web
      image: registry.example.com/web:1.4.2
      volumeMounts: [{ name: logs, mountPath: /var/log/app }]
  volumes:
    - name: logs
      emptyDir: {}
```

Guarantees:

1. **Start:** the sidecar starts in init order, and the next init container or the app starts once the sidecar has
   *started*: after its `startupProbe` succeeds, or immediately if it has none.
2. **Run:** it is restarted if it exits, independently of the Pod's `restartPolicy`. It can have probes.
3. **Stop:** sidecars are stopped **after** all regular containers have terminated, in **reverse** order of declaration.
4. **Jobs:** sidecars do not block Pod completion.

## Simulation: startup and shutdown order

**Simplification:** every container starts instantly and every probe passes at once.

```js run
const pod = {
  initContainers: [
    { name: "wait-db" },
    { name: "mesh-proxy", restartPolicy: "Always" },
    { name: "log-shipper", restartPolicy: "Always" },
    { name: "migrate" },
  ],
  containers: [{ name: "api" }, { name: "metrics-exporter" }],
};

function startOrder(p) {
  const log = [];
  for (const c of p.initContainers)
    log.push(c.restartPolicy === "Always" ? `start sidecar ${c.name} (keeps running)` : `run init ${c.name} to completion`);
  log.push(`start app containers together: ${p.containers.map(c => c.name).join(", ")}`);
  return log;
}
function stopOrder(p) {
  const log = [`SIGTERM app containers: ${p.containers.map(c => c.name).join(", ")}`];
  const sidecars = p.initContainers.filter(c => c.restartPolicy === "Always").reverse();
  for (const s of sidecars) log.push(`then SIGTERM sidecar ${s.name}`);
  return log;
}
[...startOrder(pod), "---", ...stopOrder(pod)].forEach(l => console.log(l));
```

## Exercise: effective Pod CPU request

The scheduler uses the Pod's **effective request**. For native sidecars the rule is: walk the init containers in
order, keeping a running sum of the sidecars started so far. Each regular init container needs
`its request + sidecars so far`. The effective request is
`max(max over init steps, sum(app containers) + sum(all sidecars))`. Compute it in millicores.

```js exercise id=effective-request
function effectiveCpu(pod) {
  // TODO
  return 0;
}
const pod = {
  initContainers: [
    { name: "migrate", cpu: 900 },
    { name: "proxy", cpu: 100, restartPolicy: "Always" },
    { name: "warm-cache", cpu: 600 },
  ],
  containers: [{ name: "api", cpu: 500 }, { name: "exporter", cpu: 50 }],
};
console.log(effectiveCpu(pod));
pod.initContainers[0].cpu = 200;
console.log(effectiveCpu(pod));
```

```text expect id=effective-request
900
700
```

```js solution id=effective-request
function effectiveCpu(pod) {
  let sidecars = 0, initMax = 0;
  for (const c of pod.initContainers) {
    if (c.restartPolicy === "Always") { sidecars += c.cpu; initMax = Math.max(initMax, sidecars); }
    else initMax = Math.max(initMax, c.cpu + sidecars);
  }
  const app = pod.containers.reduce((s, c) => s + c.cpu, 0) + sidecars;
  return Math.max(initMax, app);
}
const pod = {
  initContainers: [
    { name: "migrate", cpu: 900 },
    { name: "proxy", cpu: 100, restartPolicy: "Always" },
    { name: "warm-cache", cpu: 600 },
  ],
  containers: [{ name: "api", cpu: 500 }, { name: "exporter", cpu: 50 }],
};
console.log(effectiveCpu(pod));
pod.initContainers[0].cpu = 200;
console.log(effectiveCpu(pod));
```

## Interview check

**Q: How do you declare a native sidecar, and from which version can you rely on it?**
> As an entry in `initContainers` with `restartPolicy: Always`. It was beta and enabled by default from 1.29, and GA in 1.33.

**Q: What three problems do native sidecars fix?**
> Startup ordering (the app starts after the sidecar has started or passed its startupProbe). Job completion (sidecars no longer keep the Pod alive). Shutdown ordering (sidecars stop after the app containers, in reverse order).

**Q: Can init containers have readiness probes?**
> Regular init containers cannot. They must simply exit 0. Native sidecars can have startup, liveness and readiness probes.

**Q: Would you put the Next.js front end and the Spring Boot API in one Pod?**
> No. They scale, deploy and fail independently. Containers share a Pod only when they must share lifecycle, localhost or a volume, as a proxy or log shipper does.

**Q: An init container waits forever for the database. What do you see?**
> The Pod stays at `Init:0/2` (phase `Pending`). Check `kubectl logs pod -c wait-for-db` and the Service and DNS name it is polling.

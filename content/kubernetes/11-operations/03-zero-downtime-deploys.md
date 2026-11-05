---
title: Zero-downtime deploys for Next.js and Spring Boot
description: The termination race, preStop sleep, graceful shutdown in Spring Boot and Node, terminationGracePeriodSeconds budgeting, readiness during startup, PodDisruptionBudgets, and full manifests for both services.
minutes: 18
objectives:
  - Explain why Pods get traffic after SIGTERM and how preStop fixes it
  - Implement graceful shutdown in Spring Boot and in a Node/Next.js server
  - Budget terminationGracePeriodSeconds correctly
  - Use PDBs and spread to survive drains and node upgrades
---

## Explain it like I'm 10

Zero-downtime deploys means users never see errors while you update your app. The tricky part is that when Kubernetes stops an old Pod, it tells the Pod to stop and tells the network to stop sending traffic at about the same time, and these do not happen in a guaranteed order.

Think of a shop closing at night. Ideally you first lock the door so no new customers come in, then serve everyone inside, then switch off. But here the "lock the door" message and the "switch off" message arrive almost together, so a few customers might walk in just as you switch off. The fix is to wait a few seconds after hearing "close" before stopping service.

Tiny example: a preStop hook sleeps 10 seconds, so routers stop sending traffic. Then Spring Boot or Node gets SIGTERM and finishes in-flight requests in up to 20 seconds. terminationGracePeriodSeconds is 40 to cover both plus spare. A readiness probe keeps new Pods out until they are warmed up. A PodDisruptionBudget keeps at least 2 Pods running during node maintenance.

Words to know:
- **Termination race**: endpoint removal and SIGTERM happening concurrently.
- **preStop hook**: a step run before the stop signal.
- **Graceful shutdown**: finishing requests before exiting.
- **terminationGracePeriodSeconds**: time before a forced kill.
- **Readiness probe**: controls when a Pod gets traffic.
- **PodDisruptionBudget (PDB)**: limits voluntary disruptions.

## The race

When a Pod is deleted, two things happen **in parallel**:

```text
          t=0 Pod gets deletionTimestamp
           |------------------------------------------------------------|
 path A:   kubelet: preStop hook -> SIGTERM -> (grace period) -> SIGKILL
 path B:   EndpointSlice controller removes Pod -> kube-proxy on every node / Ingress controller / mesh
           update their routing tables (takes from ms to a few seconds, varies per node)
```

If the app exits on SIGTERM immediately, requests still routed by stale rules hit a dead Pod and give **502/connection
refused**. The fix: **keep serving for a few seconds after termination starts**, then drain.

## The recipe

1. **readinessProbe** so new Pods get traffic only when warm, and `maxUnavailable: 0` / `maxSurge: 1` (or 25%).
2. **preStop: sleep 5-10s** so routing tables converge while the app still serves. Native `sleep` action:
   `lifecycle.preStop.sleep` (alpha 1.29, beta and on by default 1.30, **GA in 1.34**; a zero-second sleep is also
   allowed since 1.34). Otherwise `exec: ["sleep","10"]`, which needs a `sleep` binary in the image.
3. **Graceful shutdown on SIGTERM:** stop accepting new connections, finish in-flight requests, close keep-alives,
   then exit.
4. **`terminationGracePeriodSeconds` > preStop + drain time.** The grace period clock **includes** preStop.
5. **PodDisruptionBudget** so drains and upgrades never take too many replicas at once.
6. Spread replicas across nodes and zones, at least 2 replicas (3 for zone-redundancy).
7. Backward-compatible changes (API, DB schema, session format) because old and new versions serve together.

## Spring Boot API

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: api }
spec:
  replicas: 3
  strategy: { type: RollingUpdate, rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }
  selector: { matchLabels: { app: api } }
  template:
    metadata: { labels: { app: api } }
    spec:
      terminationGracePeriodSeconds: 45          # 10 preStop + 30 drain + margin
      topologySpreadConstraints:
        - { maxSkew: 1, topologyKey: topology.kubernetes.io/zone, whenUnsatisfiable: ScheduleAnyway, labelSelector: { matchLabels: { app: api } } }
      containers:
        - name: api
          image: registry.example.com/api@sha256:4be1...   # digest, immutable
          ports: [{ name: http, containerPort: 8080 }]
          env:
            - { name: SERVER_SHUTDOWN, value: graceful }                         # server.shutdown=graceful (Boot 2.3+)
            - { name: SPRING_LIFECYCLE_TIMEOUT_PER_SHUTDOWN_PHASE, value: 30s }
            - { name: JAVA_TOOL_OPTIONS, value: "-XX:MaxRAMPercentage=75" }
          resources:
            requests: { cpu: 500m, memory: 1Gi }
            limits: { memory: 1Gi }
          startupProbe:   { httpGet: { path: /actuator/health/liveness, port: http }, periodSeconds: 5, failureThreshold: 30 }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: http }, periodSeconds: 10 }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: http }, periodSeconds: 5 }
          lifecycle:
            preStop: { sleep: { seconds: 10 } }
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api }
spec:
  minAvailable: 2                 # or maxUnavailable: 1
  selector: { matchLabels: { app: api } }
```

When the JVM receives SIGTERM, Spring Boot flips readiness to `REFUSING_TRAFFIC`, the embedded server stops accepting
new requests and waits up to the phase timeout for in-flight ones, then the context closes (connection pools, Kafka
consumers). Make sure Java is **PID 1** or uses an init that forwards signals: use exec-form `ENTRYPOINT ["java", ...]`,
not `sh -c`, which swallows SIGTERM.

## Next.js front end (Node)

`next start` (and the `output: "standalone"` `server.js`) handle SIGTERM with graceful close in recent Next.js versions,
but verify on your version. A custom server should do it explicitly:

```js
// server.js (custom Node server pattern)
const server = http.createServer(handler).listen(3000);
let shuttingDown = false;
process.on("SIGTERM", () => {
  shuttingDown = true;                       // /api/healthz now returns 503 -> readiness fails
  server.close(() => process.exit(0));       // stop accepting, finish in-flight
  server.closeIdleConnections?.();           // Node 18.2+: drop idle keep-alive sockets
  setTimeout(() => process.exit(1), 25_000).unref();   // hard stop before the grace period ends
});
```

Run Node as PID 1 with signal handling (`CMD ["node", "server.js"]`, not `npm start`, since npm may not forward
signals), or use `tini` / `--init`. Static assets: put a CDN in front, and keep **old build assets available** during
the rollout (old HTML pages request `/_next/static/<oldBuildId>/...`). With skew between Pods, a user can load HTML
from v2 and request chunks that only v1 Pods have, or the reverse. Serving `_next/static` from a CDN or object store
that keeps previous builds avoids 404s on chunks.

## Simulation: does the deploy drop requests?

**Simplifications:** a single Pod, endpoint removal propagates at a fixed delay, and one request per second.

```js run
function simulate({ preStop, propagation }) {
  // one request per second arrives at this Pod while stale routes still point at it (t < propagation);
  // the server stops accepting new connections when SIGTERM arrives, which is after preStop
  const dropped = [];
  for (let t = 0; t < propagation; t++) if (t >= preStop) dropped.push(`t=${t}s`);
  return dropped;
}
console.log("no preStop, 3s propagation:", simulate({ preStop: 0, propagation: 3 }));
console.log("preStop 10s, 3s propagation:", simulate({ preStop: 10, propagation: 3 }));
console.log("preStop 2s, slow 6s propagation:", simulate({ preStop: 2, propagation: 6 }));
```

## Exercise: budget the grace period

Write `check(cfg)` that returns problems for a shutdown configuration:
* `"preStop shorter than endpoint propagation"` if `preStop < propagation`
* `"grace period too short: need >= <preStop + drain + 5>"` if `grace < preStop + drain + 5`
* `"PDB blocks all evictions"` if `pdb.minAvailable >= replicas` (or `pdb.maxUnavailable === 0`)
* `"single replica: downtime on drain"` if `replicas < 2`
Return `["ok"]` if none apply.

```js exercise id=shutdown-budget
function check(cfg) {
  const problems = [];
  // TODO
  return problems.length ? problems : ["ok"];
}
console.log(check({ preStop: 10, propagation: 3, drain: 30, grace: 30, replicas: 3, pdb: { minAvailable: 2 } }));
console.log(check({ preStop: 0, propagation: 3, drain: 5, grace: 30, replicas: 1, pdb: { minAvailable: 1 } }));
console.log(check({ preStop: 10, propagation: 3, drain: 20, grace: 45, replicas: 3, pdb: { maxUnavailable: 1 } }));
```

```text expect id=shutdown-budget
[
  "grace period too short: need >= 45"
]
[
  "preStop shorter than endpoint propagation",
  "PDB blocks all evictions",
  "single replica: downtime on drain"
]
[
  "ok"
]
```

```js solution id=shutdown-budget
function check(cfg) {
  const problems = [];
  if (cfg.preStop < cfg.propagation) problems.push("preStop shorter than endpoint propagation");
  const need = cfg.preStop + cfg.drain + 5;
  if (cfg.grace < need) problems.push(`grace period too short: need >= ${need}`);
  if ((cfg.pdb.minAvailable !== undefined && cfg.pdb.minAvailable >= cfg.replicas) || cfg.pdb.maxUnavailable === 0)
    problems.push("PDB blocks all evictions");
  if (cfg.replicas < 2) problems.push("single replica: downtime on drain");
  return problems.length ? problems : ["ok"];
}
console.log(check({ preStop: 10, propagation: 3, drain: 30, grace: 30, replicas: 3, pdb: { minAvailable: 2 } }));
console.log(check({ preStop: 0, propagation: 3, drain: 5, grace: 30, replicas: 1, pdb: { minAvailable: 1 } }));
console.log(check({ preStop: 10, propagation: 3, drain: 20, grace: 45, replicas: 3, pdb: { maxUnavailable: 1 } }));
```

## PDBs in one paragraph

A PDB limits **voluntary disruptions** that go through the **Eviction API**: `kubectl drain`, Cluster Autoscaler
scale-down, node upgrades. It does **not** limit deleting Pods directly, Deployment rollouts (they use their own
`maxUnavailable`), or involuntary failures (node crash, OOM). A PDB with `minAvailable` equal to the replica count
makes drains hang forever. Platform teams hate that, so use `maxUnavailable: 1`. `unhealthyPodEvictionPolicy:
AlwaysAllow` (GA 1.31) lets already-broken Pods be evicted even when the budget is exhausted.

## Interview check

**Q: Why do we see 502s during rolling updates even with readiness probes?**
> Endpoint removal and SIGTERM happen in parallel. Routing tables in kube-proxy, the Ingress or Gateway, and meshes update a few seconds later, so old Pods receive requests after they stopped accepting them. Add a preStop sleep, implement graceful shutdown, and set the grace period larger than both together.

**Q: Does `terminationGracePeriodSeconds` start after preStop?**
> No. It covers preStop and the SIGTERM handling together. If preStop takes 10 seconds and the grace period is 30, the app has about 20 seconds after SIGTERM before SIGKILL.

**Q: How do you shut Spring Boot down gracefully on Kubernetes?**
> `server.shutdown=graceful` plus `spring.lifecycle.timeout-per-shutdown-phase`, exec-form entrypoint so the JVM gets SIGTERM, readiness and liveness health groups, a preStop sleep, and a grace period greater than preStop plus the phase timeout.

**Q: What does a PDB protect against, and what not?**
> It protects against voluntary evictions via the Eviction API: drains, autoscaler scale-down and upgrades. It does not cover rollouts (those use `maxUnavailable`), direct deletes, or crashes. `minAvailable` equal to replicas blocks every drain.

**Q: What breaks specifically for Next.js during a rolling deploy?**
> Version skew. HTML from one build requests `/_next/static` chunks or server actions that exist only in another build, giving 404 chunks or a "failed to find server action" error. Serve static assets from a CDN or bucket that keeps old builds, consider sticky routing during the rollout, and keep server-action and API changes backward compatible.

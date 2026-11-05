---
title: How an operator reconciles
description: Custom resources, controllers, level-triggered reconcile, status conditions, owner references and finalizers, simulated end to end.
minutes: 15
objectives:
  - Explain the operator pattern (CRD + controller encoding operational knowledge)
  - Describe level-triggered reconciliation and idempotency
  - Use status conditions, observedGeneration, owner references and finalizers correctly
  - Know the Operator SDK capability levels
---

## Explain it like I'm 10

An operator watches custom objects you create and keeps the real world matching them. It does this in a reconcile loop: look at what is wanted, look at what exists, fix the difference, repeat.

Think of a thermostat. You set 21 degrees. It does not care how the room got cold; every few minutes it checks the actual temperature and turns the heater on or off. That is "level-triggered": it reacts to the current state, not to a list of past events.

Tiny example: you create a "Redis" custom resource called "sessions" with 3 replicas. The operator sees nothing exists yet, creates a StatefulSet and a Service, and writes the progress into status. If someone deletes the Service, the next loop notices and creates it again. When you delete the Redis object, a finalizer makes the operator take a backup before it is removed.

Words to know:
- **Custom resource (CR)**: an object of a new type, like Redis.
- **Controller**: the code that reconciles a resource.
- **Reconcile loop**: compare desired and actual state, then act.
- **Level-triggered**: acting on current state rather than on individual events.
- **Status conditions**: fields like Ready that report progress.
- **Owner reference**: marks child objects as belonging to a parent, for clean-up.
- **Finalizer**: a marker that delays deletion until clean-up is done.

## The pattern

An **operator** = a **CRD** (a new API type, the desired state) + a **controller** that drives the real world toward it.
The controller's loop is **level-triggered**: on any event (CR changed, owned Deployment changed, periodic resync) it
reads the *current full state* and computes actions; it does not replay the event history. So reconcile must be
**idempotent**: running it twice in a row changes nothing the second time.

```yaml
apiVersion: cache.acme.io/v1
kind: Redis
metadata:
  name: sessions
  generation: 3
  finalizers: [cache.acme.io/backup]
spec:
  replicas: 3
  version: "7.2"
status:
  observedGeneration: 3
  readyReplicas: 3
  conditions:
    - type: Available
      status: "True"
      reason: AllReplicasReady
    - type: Progressing
      status: "False"
      reason: Steady
```

Key ideas:

* **spec** is what the user wants; **status** is written only by the controller (via the `/status` subresource).
* **observedGeneration**: `metadata.generation` increments on spec changes; the controller copies it into status when
  it has acted on that spec. `observedGeneration < generation` means "not yet processed".
* **Owner references** on children (StatefulSet, Service) make garbage collection delete them with the CR, and let the
  controller watch them.
* **Finalizers** block deletion until the controller has done cleanup (take a backup, release an external resource),
  then it removes the finalizer.
* Requeue with backoff on errors; never block in reconcile.
* Capability levels (Operator SDK / OperatorHub): 1 Basic install, 2 Seamless upgrades, 3 Full lifecycle (backup,
  failure recovery), 4 Deep insights (metrics, alerts), 5 Auto pilot (auto-scaling, tuning).

Tooling: **Operator SDK** (Go with controller-runtime, Ansible, Helm-based operators), packaged as an OLM bundle.

## Simulation: the reconcile loop

```js run
// World state: CRs and the StatefulSets/Services the operator owns.
const world = { crs: {}, sts: {}, svc: {}, log: [] };
const L = m => world.log.push(m);

function reconcile(name) {
  const cr = world.crs[name];
  if (!cr) return L(`${name}: not found, nothing to do`);
  if (cr.deletionTimestamp) {
    if (cr.finalizers.includes("backup")) {
      L(`${name}: finalizer -> take backup, delete children`);
      delete world.sts[name]; delete world.svc[name];
      cr.finalizers = cr.finalizers.filter(f => f !== "backup");
    }
    if (cr.finalizers.length === 0) { delete world.crs[name]; L(`${name}: deleted`); }
    return;
  }
  if (!cr.finalizers.includes("backup")) { cr.finalizers.push("backup"); L(`${name}: add finalizer`); }
  const want = { replicas: cr.spec.replicas, image: `redis:${cr.spec.version}` };
  const sts = world.sts[name];
  if (!sts) { world.sts[name] = { ...want, ready: 0 }; L(`${name}: create StatefulSet ${JSON.stringify(want)}`); }
  else if (sts.replicas !== want.replicas || sts.image !== want.image) { Object.assign(sts, want); L(`${name}: update StatefulSet ${JSON.stringify(want)}`); }
  if (!world.svc[name]) { world.svc[name] = { port: 6379 }; L(`${name}: create Service`); }
  const s = world.sts[name];
  cr.status = {
    observedGeneration: cr.generation,
    readyReplicas: s.ready,
    available: s.ready === s.replicas ? "True" : "False",
  };
  L(`${name}: status ${JSON.stringify(cr.status)}`);
}

world.crs.sessions = { generation: 1, finalizers: [], spec: { replicas: 3, version: "7.2" } };
reconcile("sessions");
reconcile("sessions");                         // idempotent: no create/update lines
world.sts.sessions.ready = 3;                   // pods became ready (StatefulSet event)
reconcile("sessions");
delete world.svc.sessions; L("-- someone deleted the Service");
reconcile("sessions");                         // drift healed
world.crs.sessions.spec.replicas = 5; world.crs.sessions.generation = 2;
reconcile("sessions");
world.crs.sessions.deletionTimestamp = "set"; L("-- oc delete redis sessions");
reconcile("sessions");
world.log.forEach(l => console.log(l));
```

Simplifications: no API server, caches, concurrency or conflict errors (real controllers re-read and retry on
`409 Conflict`), and ready counts are set by hand.

## Exercise: is it caught up?

Write `caughtUp(cr)` returning `true` only if `status.observedGeneration === metadata.generation` and the `Available`
condition is `"True"`. Print the results for the three CRs, comma-separated.

```js exercise id=caught-up
const crs = [
  { metadata: { generation: 4 }, status: { observedGeneration: 4, conditions: [{ type: "Available", status: "True" }] } },
  { metadata: { generation: 5 }, status: { observedGeneration: 4, conditions: [{ type: "Available", status: "True" }] } },
  { metadata: { generation: 2 }, status: { observedGeneration: 2, conditions: [{ type: "Available", status: "False" }] } },
];
function caughtUp(cr) {
  // TODO
  return false;
}
console.log(crs.map(caughtUp).join(","));
```

```text expect id=caught-up
true,false,false
```

```js solution id=caught-up
const crs = [
  { metadata: { generation: 4 }, status: { observedGeneration: 4, conditions: [{ type: "Available", status: "True" }] } },
  { metadata: { generation: 5 }, status: { observedGeneration: 4, conditions: [{ type: "Available", status: "True" }] } },
  { metadata: { generation: 2 }, status: { observedGeneration: 2, conditions: [{ type: "Available", status: "False" }] } },
];
function caughtUp(cr) {
  const avail = cr.status.conditions.find(c => c.type === "Available");
  return cr.status.observedGeneration === cr.metadata.generation && avail?.status === "True";
}
console.log(crs.map(caughtUp).join(","));
```

## Interview check

**Q: What is an operator?**

> A custom API (CRD) plus a controller that encodes operational knowledge: it continuously reconciles real resources
> to the CR's spec and reports status, automating install, upgrade, backup and recovery for a specific application.

**Q: Level-triggered vs edge-triggered, and why it matters?**

> Level-triggered reconcile looks at the whole current state on each event rather than reacting to the specific event,
> so missed or duplicated events do not matter and drift heals. It requires idempotent reconcile logic.

**Q: Why use finalizers, and what goes wrong with them?**

> To run cleanup before a CR disappears (external resources, backups). If the operator is uninstalled or broken, CRs
> hang in Terminating forever; you then remove the finalizer by hand after cleaning up.

**Q: What does observedGeneration tell you?**

> Whether the controller has processed the latest spec. GitOps tools and `oc wait` use it with conditions to know a
> change is truly applied, not just accepted by the API server.

**Q: Helm chart vs operator?**

> Helm installs and upgrades templated manifests once per command. An operator runs continuously, reacts to changes,
> heals drift and can perform day-2 tasks like failover and backups. Use Helm for simple stateless apps, operators for
> stateful or operationally complex software.

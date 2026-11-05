---
title: Blue/green deployments
description: Two full environments, the traffic switch on Kubernetes and OpenShift, connection draining, database compatibility and instant rollback.
minutes: 14
objectives:
  - Implement blue/green on Kubernetes with Service selectors and on OpenShift with Routes
  - Explain draining, warm-up and the database constraint
  - Simulate a guarded traffic switch with rollback
---

## Explain it like I'm 10

Blue-green deployment keeps two full copies of your app. Blue serves users now; green gets the new version. Once green is checked, you flip all traffic to green at once, and you can flip back instantly if needed.

Think of two identical classrooms. The class is in room blue while the teacher sets up room green for the next lesson. When ready, the whole class walks into green. If the projector in green fails, everyone walks back to blue.

Tiny example: on Kubernetes, the Service selector says "version: blue". You deploy green, test it on a private address, then change the selector to "version: green". On OpenShift, a Route can send 100 percent to blue, then 100 percent to green. Existing connections to blue are allowed to finish (draining).

Where the picture stops working: both rooms usually share one database, so if green changes data in a way blue cannot read, flipping back will not fully undo it.

Words to know:
- **Blue / green**: current and new environments.
- **Service selector**: the label rule a Service uses to pick pods.
- **Route weights**: OpenShift percentages of traffic per backend.
- **Connection draining**: letting existing connections finish.
- **Instant rollback**: switching traffic back to blue.
- **Database compatibility**: both versions working with the same schema.

## The idea

Run the current version (**blue**) and the new version (**green**) side by side at full capacity. Test green privately (smoke tests on an internal URL), then switch **all** traffic at once. Keep blue running until you are confident; rollback is flipping the switch back.

```text
             before                         after switch
 users --> [router] --> blue v1      users --> [router] --> green v2
                        green v2 (idle,                     blue v1 (idle, kept for rollback)
                        smoke-tested)
```

## On Kubernetes: switch the Service selector

```yaml
apiVersion: v1
kind: Service
metadata: { name: cart-api }
spec:
  selector: { app: cart-api, slot: blue }   # change to green to switch
  ports: [{ port: 80, targetPort: 8080 }]
---
apiVersion: v1
kind: Service
metadata: { name: cart-api-stage }          # private test entry point
spec:
  selector: { app: cart-api, slot: green }
  ports: [{ port: 80, targetPort: 8080 }]
```

```bash
kubectl patch service cart-api -p '{"spec":{"selector":{"app":"cart-api","slot":"green"}}}'
```

Harness implements this as the **Blue Green** execution strategy for Kubernetes: `K8sBlueGreenDeploy` deploys the new version behind a stage Service, then `K8sBGSwapServices` swaps the primary and stage Service selectors (and the rollback swaps them back). Harness tracks which colour is live using the `harness.io/color` label.

## On OpenShift: Route weights

OpenShift Routes can split between up to several backends with weights, which makes both blue/green and coarse canaries possible:

```yaml
apiVersion: route.openshift.io/v1
kind: Route
metadata: { name: shop-web }
spec:
  to: { kind: Service, name: shop-web-green, weight: 100 }
  alternateBackends:
    - { kind: Service, name: shop-web-blue, weight: 0 }
```

```bash
oc set route-backends shop-web shop-web-green=100 shop-web-blue=0
```

## The hard parts

- **Database**: both colours share it. The schema must work for blue and green simultaneously (expand/contract, lesson 04). Blue/green does not make a destructive migration reversible.
- **Draining**: existing connections and long requests on blue should finish. Kubernetes removes endpoints and sends SIGTERM; use `preStop` sleep plus graceful shutdown (`server.shutdown=graceful` in Spring Boot).
- **Warm-up**: JVM services need JIT warm-up and caches; send synthetic traffic to green first.
- **Sessions and caches**: sticky in-memory sessions are lost on switch; use external session stores.
- **Cost**: 2x capacity during the release window.
- **Front-end assets**: users with blue HTML request blue chunks. Keep both builds' static assets in the CDN.

```js run
function bgSwitch(state, checks) {
  const idle = state.live === "blue" ? "green" : "blue";
  const log = [];
  if (!checks.smoke(idle)) return { state, log: [`smoke failed on ${idle}; live stays ${state.live}`] };
  const prev = state.live;
  state = { ...state, live: idle };
  log.push(`switched ${prev} -> ${idle}`);
  if (!checks.postSwitch(idle)) { state = { ...state, live: prev }; log.push(`post-switch errors; rolled back to ${prev}`); }
  return { state, log };
}
const s0 = { live: "blue", versions: { blue: "1.7.0", green: "1.8.0" } };
console.log(bgSwitch(s0, { smoke: () => true, postSwitch: () => true }).log);
console.log(bgSwitch(s0, { smoke: () => true, postSwitch: () => false }).log);
console.log(bgSwitch(s0, { smoke: () => false, postSwitch: () => true }).log);
```

## Exercise: weighted route switch with draining

Simulate an OpenShift route moving from blue to green in weight steps (for example `[10, 50, 100]` for green). At each step, given the error rate observed on green (`errors[i]`), if it exceeds `maxErrorRate`, set green to 0 and stop with `rollback at step i+1`. Print `green=<w> blue=<100-w>` for each step applied, then the final status `done` or the rollback line.

```js exercise id=route-switch
function weightedSwitch(steps, errors, maxErrorRate) {
  // TODO
}
weightedSwitch([10, 50, 100], [0.001, 0.002, 0.001], 0.01);
console.log("--");
weightedSwitch([10, 50, 100], [0.001, 0.05, 0.001], 0.01);
```

```text expect id=route-switch
green=10 blue=90
green=50 blue=50
green=100 blue=0
done
--
green=10 blue=90
green=50 blue=50
green=0 blue=100
rollback at step 2
```

```js solution id=route-switch
function weightedSwitch(steps, errors, maxErrorRate) {
  for (let i = 0; i < steps.length; i++) {
    console.log(`green=${steps[i]} blue=${100 - steps[i]}`);
    if (errors[i] > maxErrorRate) {
      console.log("green=0 blue=100");
      console.log(`rollback at step ${i + 1}`);
      return;
    }
  }
  console.log("done");
}
weightedSwitch([10, 50, 100], [0.001, 0.002, 0.001], 0.01);
console.log("--");
weightedSwitch([10, 50, 100], [0.001, 0.05, 0.001], 0.01);
```

## Interview check

**Q: Blue/green vs canary?**
> Blue/green switches all traffic at once after private testing, with instant rollback and 2x capacity. Canary exposes a small fraction of real traffic first and expands based on metrics, limiting blast radius but taking longer and requiring good observability.

**Q: Does blue/green give you instant rollback for a release that included a migration?**
> Only if the migration is backward compatible. If v2 dropped a column v1 needs, switching back breaks v1. Use expand/contract so both versions work against the schema.

**Q: How does Harness do Kubernetes blue/green?**
> `K8sBlueGreenDeploy` deploys the new colour behind the stage Service, you verify it, then `K8sBGSwapServices` swaps primary and stage selectors; rollback swaps them back.

**Q: What breaks for users at the moment of switch?**
> In-flight long requests if not drained, in-memory sessions, websocket connections, and front-end chunk loads for the old build if old assets are gone.

**Q: How would you do blue/green on OpenShift?**
> Two Services/Deployments and a Route with `to` and `alternateBackends` weights; switch weights from 0/100 to 100/0 with `oc set route-backends`, or patch the Route from the pipeline.

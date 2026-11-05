---
title: Where pod-start time goes
description: The pod-start latency breakdown from API write to receiving traffic, the metrics and events that measure each phase, and the levers that shorten each one.
minutes: 14
objectives:
  - List the phases between "Pod created" and "Pod receives traffic" in order
  - Measure each phase from events and kubelet or scheduler metrics
  - Name the dominant phase in common cases and the fix for each
  - Reconstruct a startup timeline from kubectl events
---

## Explain it like I'm 10

Pod startup latency is the time from asking for a Pod to that Pod actually receiving traffic. It is made of several steps in a row, and each can be measured and shortened.

Think of getting a pizza. Ordering (API write), the shop choosing a cook (scheduling), getting ingredients (pulling the image), baking (container start), checking it looks right (readiness), and finally delivery to your door (added to the Service). The total wait is all of these added up; speeding up delivery does not help if the oven is slow.

Tiny example: scheduling 0.2 seconds, image pull 18 seconds, container start 1 second, app warm-up 8 seconds, readiness 5 seconds, endpoint update 1 second: about 33 seconds. The biggest slice is the image pull, so a smaller image or a pre-pulled cache helps most.

Words to know:
- **Latency**: how long something takes.
- **Scheduling latency**: time to choose a node.
- **Image pull**: downloading the container image to the node.
- **Readiness**: when the Pod is ready for traffic.
- **Endpoint propagation**: time for the Service to start sending traffic.
- **Critical path**: the chain of steps that decides total time.
- **Events**: timestamped records like "Pulled" and "Started".

## The breakdown

A senior answer to "why does scaling up take 90 seconds?" walks this chain and names the slowest link.

| # | Phase | Typical cost | Who | Levers |
|---|---|---|---|---|
| 1 | API write, admission (webhooks!) | ms to seconds | API server | Fast webhooks with short timeouts, CEL policies instead of webhooks |
| 2 | Scheduling queue + filter/score + bind | ms; minutes if no node fits | kube-scheduler | Right-sized requests; spare capacity |
| 2b | **New node** (Cluster Autoscaler / Karpenter) | 30 s to several minutes | cloud | Overprovisioning with low-priority placeholder Pods; Karpenter; warm pools |
| 3 | Volume attach and mount | seconds; 30-60 s for cloud block disks | CSI, attach-detach controller | `WaitForFirstConsumer`, avoid re-attaching RWO disks, local caches |
| 4 | Pod sandbox + CNI IP allocation | 100 ms to a few seconds | kubelet, CRI, CNI | Healthy CNI IPAM (IP exhaustion makes this fail outright) |
| 5 | **Image pull** | 0 (cached) to minutes | kubelet, runtime | Small images, pre-pulled or cached images, a registry mirror near the nodes, lazy pulling (stargz/SOCI, GKE image streaming) |
| 6 | Init containers, run in order | whatever they do | kubelet | Avoid "wait-for" loops; make migrations a separate Job |
| 7 | App start (JVM, Next.js) | seconds to a minute | your code | CDS/AppCDS, lazy init, smaller bundles, more CPU at start (in-place resize can lower it later) |
| 8 | startupProbe then readinessProbe | `period x successes` | kubelet | Short probe periods during startup |
| 9 | EndpointSlice update reaches every proxy | ms to seconds | control plane, kube-proxy, LB | Usually fine; external cloud LBs add health-check intervals |

Two things trip people up:

* kubelet pulls a Pod's images **one container at a time** as it starts them, in order. `serializeImagePulls: false`
  (with `maxParallelImagePulls`) parallelises pulls **across Pods** on a node, which helps when 30 Pods land on a new
  node together.
* A Pod is "Running" after step 7 begins but receives traffic only after step 9. Measure to the point the user cares
  about.

## Measuring it

```bash
kubectl get events -n shop --field-selector involvedObject.name=api-7c9d-x2 --sort-by=.lastTimestamp
kubectl get pod api-7c9d-x2 -o jsonpath='{range .status.conditions[*]}{.type}={.lastTransitionTime}{"\n"}{end}'
```

Sample output:

```text
0s   Normal  Scheduled               Successfully assigned shop/api-7c9d-x2 to node-12
1s   Normal  SuccessfulAttachVolume  AttachVolume.Attach succeeded for volume "pvc-91c..."
2s   Normal  Pulling                 Pulling image "registry.example.com/api:2.3.0"
41s  Normal  Pulled                  Successfully pulled image "registry.example.com/api:2.3.0" in 39.2s (39.2s including waiting). Image size: 412 MB
41s  Normal  Created                 Created container api
42s  Normal  Started                 Started container api
```

Pod conditions give the same story from the Pod's side: `PodScheduled`, `PodReadyToStartContainers` (sandbox and
network ready; beta and on by default since 1.29), `Initialized`, `ContainersReady`, `Ready`.

Metrics: `scheduler_pod_scheduling_sli_duration_seconds` (scheduling attempts until bound),
`kubelet_pod_start_sli_duration_seconds` (kubelet's pod-start SLI, which **excludes image pull time** so it measures the
platform rather than image size), `kubelet_pod_start_duration_seconds`, and
`kubelet_image_pull_duration_seconds`.

## Simulation: the critical path

**Simplifications:** phases are strictly sequential, one Pod, no retries.

```js run
function startup(p) {
  const phases = [
    ["admission", p.admission], ["scheduling", p.scheduling], ["new node", p.newNode ?? 0],
    ["volume attach+mount", p.volume], ["sandbox+CNI", p.sandbox],
    ...p.init.map(c => [`init ${c.name} (pull ${c.pull}s + run ${c.run}s)`, c.pull + c.run]),
    ...p.containers.map(c => [`pull ${c.name}`, c.pull]),
    ["app start until probes pass", p.appStart], ["endpoint propagation", p.endpoints],
  ];
  let t = 0;
  for (const [name, d] of phases) { t += d; console.log(`${String(t).padStart(5)}s  +${d}s  ${name}`); }
  const worst = phases.reduce((a, b) => (b[1] > a[1] ? b : a));
  console.log(`total ${t}s, biggest: ${worst[0]}`);
}
startup({ admission: 1, scheduling: 1, newNode: 70, volume: 12, sandbox: 1,
  init: [{ name: "migrate", pull: 8, run: 5 }], containers: [{ name: "api", pull: 39 }, { name: "envoy", pull: 6 }],
  appStart: 20, endpoints: 1 });
```

On a fresh node the 70-second node launch dominates. With spare capacity it would be the 39-second image pull.

## Exercise: rebuild the timeline from events

Given events with offsets in seconds (already sorted), compute: `scheduling` (creation to `Scheduled`), `pull` (sum of
the durations in `Pulled ... in <n>s` messages), `toStarted` (creation to the last `Started`), and `toReady` (creation
to the `Ready` condition). Print them, then `dominant=<the larger of pull and the rest of toReady>`, where
rest = `toReady - pull`.

```js exercise id=startup-timeline
const events = [
  { t: 0, reason: "Created-Pod" },
  { t: 3, reason: "Scheduled" },
  { t: 4, reason: "Pulling", msg: "Pulling image \"web:4.1\"" },
  { t: 29, reason: "Pulled", msg: "Successfully pulled image \"web:4.1\" in 24.6s" },
  { t: 29, reason: "Started", msg: "Started container web" },
  { t: 30, reason: "Pulled", msg: "Successfully pulled image \"proxy:1.9\" in 0.9s" },
  { t: 31, reason: "Started", msg: "Started container proxy" },
  { t: 47, reason: "Ready" },
];
function timeline(ev) {
  // TODO
  return {};
}
const r = timeline(events);
console.log(`scheduling=${r.scheduling}s pull=${r.pull}s toStarted=${r.toStarted}s toReady=${r.toReady}s`);
console.log(`dominant=${r.dominant}`);
```

```text expect id=startup-timeline
scheduling=3s pull=25.5s toStarted=31s toReady=47s
dominant=image pull
```

```js solution id=startup-timeline
const events = [
  { t: 0, reason: "Created-Pod" },
  { t: 3, reason: "Scheduled" },
  { t: 4, reason: "Pulling", msg: "Pulling image \"web:4.1\"" },
  { t: 29, reason: "Pulled", msg: "Successfully pulled image \"web:4.1\" in 24.6s" },
  { t: 29, reason: "Started", msg: "Started container web" },
  { t: 30, reason: "Pulled", msg: "Successfully pulled image \"proxy:1.9\" in 0.9s" },
  { t: 31, reason: "Started", msg: "Started container proxy" },
  { t: 47, reason: "Ready" },
];
function timeline(ev) {
  const t0 = ev[0].t;
  const at = reason => ev.filter(e => e.reason === reason).map(e => e.t - t0);
  const pull = Math.round(ev.filter(e => e.reason === "Pulled")
    .reduce((s, e) => s + Number(/ in ([\d.]+)s/.exec(e.msg)[1]), 0) * 10) / 10;
  const toReady = at("Ready")[0];
  return { scheduling: at("Scheduled")[0], pull, toStarted: Math.max(...at("Started")), toReady,
    dominant: pull > toReady - pull ? "image pull" : "other" };
}
const r = timeline(events);
console.log(`scheduling=${r.scheduling}s pull=${r.pull}s toStarted=${r.toStarted}s toReady=${r.toReady}s`);
console.log(`dominant=${r.dominant}`);
```

25.5 s of the 47 s is image pull, more than everything else together (21.5 s: scheduling, starting and 16 s of app
warm-up until Ready). A smaller or cached image is the first fix; the warm-up is the second.

## Interview check

**Q: Scaling up takes two minutes. How do you find out why?**
> Break the timeline down. Events and Pod conditions give scheduling, volume attach, image pull and container start times. If Pods are Pending, check whether the autoscaler had to add a node. Then compare `Started` with `Ready` for app warm-up. Fix the biggest phase: placeholder Pods for node launch time, smaller or cached images for pulls, startup tuning for the app.

**Q: How do you make new nodes start Pods faster?**
> Keep images small and close (a registry mirror or cache in the same region), pre-pull common images in the node image or with a DaemonSet, use lazy-pulling snapshotters or image streaming where available, and allow parallel image pulls across Pods. For node launch itself, overprovision with low-priority placeholder Pods so real Pods preempt them instantly.

**Q: Why might a Pod with a PersistentVolume start slowly after rescheduling?**
> The block disk must detach from the old node and attach to the new one. With RWO disks the detach waits for the old Pod to stop, and for a dead node it can wait for a timeout of several minutes. Cloud attach itself often takes tens of seconds.

**Q: What is the kubelet pod-start SLI, and why does it exclude image pulls?**
> `kubelet_pod_start_sli_duration_seconds` measures time from the Pod being seen by kubelet to its containers running, excluding image pull time, so it reflects the platform's performance rather than the size of a team's image. You track image pulls separately.

**Q: Your JVM service needs 40 seconds to warm up. Kubernetes options?**
> A startupProbe so liveness does not kill it, readiness that only passes once warm, more CPU at start (CPU limits slow JIT and class loading the most), and with in-place resize you can start with a generous CPU request and lower it later. Outside Kubernetes: AppCDS or CRaC, and fewer eager beans.

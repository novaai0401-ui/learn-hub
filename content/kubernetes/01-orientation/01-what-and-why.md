---
title: What Kubernetes is and how this track works
description: The problem Kubernetes solves, what it deliberately does not do, prerequisites, and how the simulations in this track map to the real system.
minutes: 10
objectives:
  - Explain in one minute what Kubernetes is and why it exists
  - Say what Kubernetes does not do (build images, CI, app-level config management)
  - Know the prerequisites and how this track is organised
  - Understand why the runnable cells are JavaScript simulations
---

## Explain it like I'm 10

Kubernetes is a system that runs your apps across many computers and keeps them running. You tell it what you want, like "three copies of my web app", and it keeps checking and fixing things until reality matches.

Think of a school bus company. You tell the manager "I need 3 buses on route A every morning". The manager does not care which exact bus; if one breaks down, another is sent. You never drive the buses yourself; you just state what you need.

Tiny example: you ask for 3 copies of "shop". One computer crashes and takes one copy with it. Kubernetes notices only 2 are running and starts a new one on another computer, without anyone waking up.

Where the picture stops working: Kubernetes does not build your code, choose your database, or make a badly written app reliable; it only runs and looks after what you give it.

Words to know:
- **Container**: a packaged app with everything it needs to run.
- **Cluster**: a group of computers managed together.
- **Node**: one computer in the cluster.
- **Desired state**: what you have asked for.
- **Declarative**: you describe the result, not the steps.
- **Self-healing**: automatically replacing failed copies.

## The one-minute answer

Kubernetes (K8s) is an **API-driven control system for running containers across a fleet of machines**.
You declare *what* you want ("3 replicas of image `web:1.4`, reachable on port 80, each with 256Mi of memory"),
store that declaration in the cluster's database through the API server, and a set of **controllers** keep
working to make the real world match it: scheduling Pods to nodes, restarting crashed containers, replacing lost
nodes' workloads, rolling out new versions and wiring up load balancing.

It came out of Google's experience with Borg and Omega, was open-sourced in 2014, reached 1.0 in 2015 and is now
governed by the CNCF. Releases ship roughly **three times a year** (1.34 in August 2025, 1.35 in December 2025, 1.36 in April 2026,
1.37 on 26 August 2026, with 1.38 expected in December 2026), and each minor version gets about 14 months of patch
support. As of late 2026 the supported upstream minors are **1.37, 1.36 and 1.35**. What changed in recent releases is
in the [Release radar](/learn/kubernetes/01-orientation/03-release-radar) lesson.

## Why it exists

Before orchestrators, "deploy" meant SSH, scripts, and a spreadsheet of which app runs on which box. Containers
fixed packaging but not **placement, healing, scaling, discovery or rollout**. Kubernetes gives you:

| Problem | Kubernetes answer |
|---|---|
| Which machine runs this? | Scheduler bin-packs Pods using resource requests and constraints |
| A process crashed / a node died | kubelet restarts containers; controllers recreate Pods elsewhere |
| Ship v2 without downtime | Deployment rolling update gated by readiness probes |
| How do services find each other? | Services give stable virtual IPs and DNS names |
| Traffic spikes | Horizontal Pod Autoscaler, Cluster Autoscaler |
| Config and secrets per environment | ConfigMaps, Secrets, namespaces |
| Every team wants something custom | CRDs and operators extend the API itself |

## What it does **not** do

Kubernetes is not a PaaS. It does not build your images (that is your CI: Tekton, Harness, GitHub Actions),
does not manage your source, does not provide application-level middleware, and does not guarantee your app
handles SIGTERM. OpenShift, which the target role uses, is Kubernetes plus opinionated extras: Routes,
BuildConfigs, an integrated registry, stricter default security (restricted SCC, random UIDs) and a web console.
This track keeps OpenShift to short notes. The dedicated [OpenShift track](/learn/openshift/01-orientation/01-what-is-openshift)
covers Routes, SCCs, builds, OLM and cluster upgrades in depth, so take it after this one.

## Prerequisites

* Containers: images, layers, registries, `ENTRYPOINT`, why PID 1 must handle signals
* Basic networking: IPs, ports, DNS, TCP vs HTTP load balancing
* YAML: indentation, lists vs maps, multi-document files separated by `---`
* Reading JavaScript (all simulations are JS)

## How the track is organised

```text
01 Orientation        what / why / object anatomy / release radar
02 Architecture       control plane, nodes, reconcile loops, etcd operations, API Priority and Fairness
03 Pods               lifecycle, init + sidecars, probes, pod-start latency
04 Workloads          Deployments (rolling maths), StatefulSets, DaemonSets, Jobs
05 Networking         Services, DNS, Ingress vs Gateway API, NetworkPolicy
06 Config & storage   ConfigMaps, Secrets, PV/PVC/StorageClass, CSI + snapshots, StatefulSet data safety
07 Resources & sched  requests/limits/QoS, quotas, scheduler, affinity/taints, DRA
08 Autoscaling        HPA formula, VPA, Cluster Autoscaler, KEDA and Karpenter
09 Security & ext     RBAC, Pod Security, CRDs/operators, admission webhooks, multi-tenancy
10 Delivery           Helm, Kustomize, GitOps
11 Operations         observability, troubleshooting, zero-downtime, upgrades, network debugging, cost
12 Interview prep     rapid fire, scenarios, design
```

## Why the cells are simulations

A browser cannot run a cluster. Real commands, YAML and CLI output appear in **static** blocks
(labelled "Sample output"). The **runnable** cells are small JavaScript models of the *mechanism*: a reconcile
loop, rolling-update maths, the scheduler's filter/score, the HPA formula. Each one says where it simplifies.
Being able to reproduce the mechanism on a whiteboard is exactly what a senior interview tests.

Here is the smallest possible "control loop": compare desired with observed and emit actions.

```js run
const desired = { web: 3, api: 2, worker: 0 };
const observed = { web: 1, api: 4, worker: 1 };

for (const name of Object.keys(desired)) {
  const diff = desired[name] - (observed[name] ?? 0);
  if (diff > 0) console.log(`${name}: create ${diff}`);
  else if (diff < 0) console.log(`${name}: delete ${-diff}`);
  else console.log(`${name}: in sync`);
}
```

## Exercise: version support window

Kubernetes supports the **three most recent minor releases** with patches. Write `supported(latestMinor)` that
returns the list of supported `1.x` versions as strings, newest first.

```js exercise id=k8s-support-window
function supported(latestMinor) {
  // TODO: return ["1.<latest>", "1.<latest-1>", "1.<latest-2>"]
  return [];
}
console.log(supported(37).join(", "));
console.log(supported(33).includes("1.30"));
```

```text expect id=k8s-support-window
1.37, 1.36, 1.35
false
```

```js solution id=k8s-support-window
function supported(latestMinor) {
  return [0, 1, 2].map(i => `1.${latestMinor - i}`);
}
console.log(supported(37).join(", "));
console.log(supported(33).includes("1.30"));
```

## Interview check

**Q: Explain Kubernetes to a non-specialist in thirty seconds.**
> A system that keeps your containers running the way you described them, across many machines. You write down the desired state, and control loops keep fixing reality until it matches: placing, restarting, scaling and load-balancing.

**Q: Is Kubernetes a PaaS?**
> No. It is a platform for building platforms. It does not build images, run CI, or provide app middleware. OpenShift and managed offerings add those opinions on top.

**Q: What does "declarative" buy you over imperative scripts?**
> Idempotency and self-healing. The same manifest can be applied repeatedly. Controllers keep converging if something drifts. Scripts run once and do not notice when the world changes afterwards.

**Q: How often does Kubernetes release and why does it matter to you?**
> About three minor releases a year, and roughly the last three are supported. Clusters must be upgraded at least yearly, and APIs get deprecated (for example `extensions/v1beta1` Ingress was removed in 1.22). Manifests and Helm charts must keep up.

**Q: What does OpenShift add on top of Kubernetes?**
> Routes (which came before Ingress), an integrated registry and builds, a console, OAuth integration, and stricter default security through SecurityContextConstraints, such as running as a random non-root UID. It is still Kubernetes APIs underneath.

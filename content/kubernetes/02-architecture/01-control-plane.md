---
title: The control plane
description: kube-apiserver, etcd, kube-scheduler, kube-controller-manager and cloud-controller-manager, what happens on kubectl apply, and etcd quorum.
minutes: 14
objectives:
  - Draw the control plane and say what each component owns
  - Trace a kubectl apply from request to running container
  - Explain etcd quorum and what fails when etcd or the API server is down
  - Describe the API request pipeline (authn, authz, admission, validation)
---

## Explain it like I'm 10

The control plane is the brain of a Kubernetes cluster. It stores what you want, decides where apps should run, and runs the loops that keep everything on track. The worker computers just do what it says.

Think of a school office. The front desk (API server) takes every request and is the only one who writes in the official record book (etcd). The timetable planner (scheduler) decides which room each class goes to. Various staff (controllers) keep checking that every class has a teacher and fix gaps.

Tiny example: you run "kubectl apply" for a Deployment with 3 replicas. The API server checks and stores it in etcd. A controller creates a ReplicaSet, which creates 3 Pods. The scheduler assigns each Pod to a node. The kubelet on each node starts the containers.

Words to know:
- **kube-apiserver**: the front door for every request.
- **etcd**: the key-value database storing cluster state.
- **kube-scheduler**: picks a node for each new Pod.
- **kube-controller-manager**: runs built-in control loops.
- **cloud-controller-manager**: talks to the cloud for load balancers and nodes.
- **Quorum**: a majority of etcd members, needed to accept writes.
- **kubelet**: the agent on each node that runs Pods.

## The picture

```text
            kubectl / CI / controllers / kubelets (everything talks ONLY to the API server)
                                   |
                                   v  HTTPS
  +--------------------------- CONTROL PLANE ----------------------------+
  |  kube-apiserver  --(gRPC)-->  etcd (Raft cluster, the only database) |
  |       ^    ^                                                          |
  |       |    +-- kube-scheduler        (assigns Pods to nodes)          |
  |       +------- kube-controller-manager (Deployment, ReplicaSet, Node, |
  |                    Job, EndpointSlice, ServiceAccount ... controllers)|
  |                cloud-controller-manager (LBs, routes, node lifecycle) |
  +-----------------------------------------------------------------------+
                                   |  watch
          +------------------------+------------------------+
          v                        v                        v
       node: kubelet, kube-proxy, container runtime (containerd / CRI-O)
```

| Component | Owns | Notes |
|---|---|---|
| **kube-apiserver** | The REST API, authn/authz/admission, validation, persistence to etcd, **watch** streams | Stateless, so scale horizontally behind a load balancer. The only component that talks to etcd |
| **etcd** | All cluster state as key/values under `/registry/...` | Raft consensus. Needs a majority (quorum) to write |
| **kube-scheduler** | Picks a node for every Pod with empty `spec.nodeName` | Filter, then score, then **bind** (writes a Binding) |
| **kube-controller-manager** | Dozens of built-in control loops in one binary | Leader-elected: only one active instance |
| **cloud-controller-manager** | Cloud specifics: LoadBalancer Services, node addresses and deletion | Split out so core stays cloud-agnostic |

## What happens on `kubectl apply -f deploy.yaml`

```text
1. kubectl -> API server: PATCH/POST Deployment
2. API server: authenticate (cert/token/OIDC) -> authorize (RBAC) -> mutating admission
   -> schema validation -> validating admission (incl. Pod Security, webhooks, CEL policies) -> write to etcd
3. Deployment controller (watching Deployments) creates a ReplicaSet
4. ReplicaSet controller sees 0/3 Pods -> creates 3 Pods (nodeName empty)
5. Scheduler (watching unscheduled Pods) filters + scores nodes -> binds each Pod to a node
6. kubelet on that node (watching Pods bound to it) -> CRI: pull image, create sandbox (CNI sets up network),
   mount volumes (CSI), start containers, run probes, report status
7. EndpointSlice controller adds ready Pod IPs to the Service; kube-proxy programs node rules
```

No component calls another directly. They all **watch the API server and react**. That decoupling is the design.

## etcd and quorum

etcd uses Raft. A write commits when a **majority** of members persist it. With `n` members you tolerate
`floor((n-1)/2)` failures:

| members | quorum | failures tolerated |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 (no gain over 3, more to coordinate) |
| 5 | 3 | 2 |

So use odd sizes, usually 3 or 5. etcd is latency-sensitive: put it on fast disks (fsync latency), and **back it up**
(`etcdctl snapshot save`). It is the cluster's only state.

```js run
for (const n of [1, 2, 3, 4, 5, 7]) {
  const quorum = Math.floor(n / 2) + 1;
  console.log(`${n} members: quorum ${quorum}, tolerates ${n - quorum} failure(s)`);
}
```

## Failure modes interviewers ask about

* **API server down:** running Pods **keep running**. kubelet and the containers do not need the control plane to
  stay up. But nothing new can be scheduled, no scaling, no self-healing across nodes, and `kubectl` fails.
* **etcd loses quorum:** the API server cannot write (and reads may fail), with the same effect as above. Restoring
  needs a snapshot.
* **Scheduler down:** new Pods stay `Pending`. Existing ones are fine.
* **Controller manager down:** no reconciliation. Deleted Pods are not replaced and Node failures are not handled.

## Exercise: quorum calculator

Write `canWrite(members, healthy)` that returns whether the etcd cluster can still commit writes, and
`maxLoss(members)`.

```js exercise id=etcd-quorum
function canWrite(members, healthy) { /* TODO */ return false; }
function maxLoss(members) { /* TODO */ return 0; }
console.log(canWrite(3, 2), canWrite(3, 1), canWrite(5, 3), canWrite(4, 2));
console.log([1, 3, 4, 5].map(maxLoss).join(","));
```

```text expect id=etcd-quorum
true false true false
0,1,1,2
```

```js solution id=etcd-quorum
function canWrite(members, healthy) { return healthy >= Math.floor(members / 2) + 1; }
function maxLoss(members) { return members - (Math.floor(members / 2) + 1); }
console.log(canWrite(3, 2), canWrite(3, 1), canWrite(5, 3), canWrite(4, 2));
console.log([1, 3, 4, 5].map(maxLoss).join(","));
```

## Interview check

**Q: Which component talks to etcd?**
> Only kube-apiserver. Every other component, including the scheduler, controllers and kubelets, reads and writes through the API server and its watch streams.

**Q: The control plane goes down. What happens to running apps?**
> They keep running and serving. kube-proxy rules and containers stay in place. What you lose is change: no scheduling, scaling, rollouts, or replacement of Pods lost on failed nodes.

**Q: Why 3 or 5 etcd members and not 4?**
> Quorum is a majority. Four members need 3 to agree and still tolerate only one failure, the same as three members, with more replication overhead and more ways to fail.

**Q: Walk me through the API request pipeline.**
> Authentication, then authorization (RBAC), then mutating admission (defaults, injected sidecars), then schema validation, then validating admission (Pod Security, ValidatingAdmissionPolicy, webhooks, quota), then persistence to etcd, then notification of watchers.

**Q: How is the controller manager made highly available?**
> You run several replicas, but they use leader election through a Lease object. Only the leader runs the loops, and standbys take over when the lease expires. The API server, by contrast, is active-active.

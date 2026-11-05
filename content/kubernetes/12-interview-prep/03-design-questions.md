---
title: Design questions
description: Designing a production platform for a Next.js front end and a Spring Boot API, multi-tenant clusters, micro-frontend delivery, multi-region resilience and capacity maths, with a capacity calculator.
minutes: 18
objectives:
  - Present an end-to-end Kubernetes deployment design with clear trade-offs
  - Size replicas, nodes and connection pools from traffic numbers
  - Discuss multi-tenancy, multi-cluster and DR at senior level
---

## Explain it like I'm 10

This lesson works through big Kubernetes design questions: running a Next.js front end and a Spring Boot API in production, delivering micro-frontends, a cluster shared by many teams, surviving region failures, and calculating how much capacity you need.

Think of planning a new school building. Before drawing anything, you ask how many pupils, which subjects and what happens in a fire drill. Then you design rooms, corridors, exits and how many teachers you need, and explain why each choice is right for this school.

Tiny example: the API needs 600 requests per second at peak, and one Pod handles 100 at 70 percent CPU. You need 6 Pods, plus headroom for one zone failing across 3 zones, so about 9. If each Pod requests 1 CPU and each node gives 7 usable CPU, that is 2 nodes of Pods, so you plan 3 nodes, one per zone.

Words to know:
- **Design question**: an open-ended "how would you build this" question.
- **Requirements**: what the system must do and handle.
- **Multi-tenant**: shared by many teams.
- **Micro-frontends**: a UI split into independently deployed parts.
- **Resilience / DR**: surviving failures / recovering from disasters.
- **Capacity maths**: estimating Pods and nodes from load.
- **Headroom**: spare capacity for spikes and failures.

## Design 1: "Deploy our Next.js front end and Spring Boot API on Kubernetes"

A strong answer covers these layers, briefly and in order:

```text
 Edge:        CDN (static /_next/static, images) -> Gateway API (Envoy/OpenShift router) + cert-manager TLS
 Front end:   Deployment web (Next.js standalone, node server.js), HPA on CPU/RPS, PDB maxUnavailable 1,
              topology spread across zones, readiness /api/healthz, preStop sleep, NODE_OPTIONS heap
 API:         Deployment api (Spring Boot), startup/liveness/readiness on actuator groups, graceful shutdown,
              MaxRAMPercentage, HPA, PDB, HikariCP pool sized against the DB max_connections
 Data:        managed Postgres/Redis outside the cluster (or operators), Secrets via External Secrets + KMS
 Security:    namespace per env/team, PSA restricted, NetworkPolicies default-deny, SA per app, no token automount
 Delivery:    Tekton/Harness CI builds, scans, signs -> GitOps repo (Helm or Kustomize overlays) -> Argo CD
 Observability: Prometheus + ServiceMonitors, logs via Fluent Bit, traces via OpenTelemetry, SLO burn alerts
```

Expect follow-ups: SSR caching (ISR cache shared across Pods needs an external cache handler, because each Pod's
`.next/cache` is local), session state (stateless JWT or Redis), and version skew during rollouts.

## Design 2: micro-frontends on Kubernetes

Each micro-frontend is built and deployed independently. Options: separate Deployments behind one Gateway with path
routing (`/checkout` to `mfe-checkout`), or static bundles on a CDN with a shell that loads remote entries (Module
Federation) from versioned URLs. Kubernetes concerns: independent HPAs, per-team namespaces with RBAC, a shared
Gateway owned by the platform team (Gateway API's role model fits exactly), and a **manifest of remote versions** so
the shell can roll back one MFE without redeploying the others.

## Design 3: multi-tenant platform

Namespace per team and environment. ResourceQuota plus LimitRange. RBAC through groups from OIDC. PSA restricted.
Default-deny NetworkPolicies. Admission policies for registries, tags, resources and labels. PriorityClasses guarded by
quota. Separate node pools with taints for special workloads. Clusters per environment, or per compliance boundary,
for hard isolation. Namespaces are a soft boundary: the kernel is shared.

## Design 4: resilience and DR

* **Zone failure:** at least 3 zones, topology spread, PDBs, zonal storage awareness (`WaitForFirstConsumer`),
  enough headroom to absorb the loss of one zone (N+1 at zone level).
* **Region failure:** multiple clusters (active/active behind global DNS or LB, or active/passive), GitOps to
  bootstrap identical clusters, data replication handled at the DB layer, etcd backups or Velero for cluster objects
  and PVs.
* **Control plane failure:** apps keep running. Make sure you can rebuild from Git plus backups.
* **Upgrades:** one minor at a time, surge node upgrades, check API deprecations first (`kubectl convert`, Pluto).

## Capacity maths

```js run
function capacity({ peakRps, rpsPerPod, targetUtil, zones, podCpu, podMem, nodeCpu, nodeMem, reservedFrac }) {
  const podsForLoad = Math.ceil(peakRps / (rpsPerPod * targetUtil));
  const perZone = Math.ceil(podsForLoad / (zones - 1));      // survive the loss of one zone
  const pods = perZone * zones;
  const allocCpu = nodeCpu * (1 - reservedFrac), allocMem = nodeMem * (1 - reservedFrac);
  const podsPerNode = Math.floor(Math.min(allocCpu / podCpu, allocMem / podMem));
  const nodesPerZone = Math.ceil(perZone / podsPerNode);
  return { podsForLoad, pods, perZone, podsPerNode, nodes: nodesPerZone * zones };
}
console.log(capacity({ peakRps: 6000, rpsPerPod: 200, targetUtil: 0.7, zones: 3,
  podCpu: 0.5, podMem: 1, nodeCpu: 8, nodeMem: 32, reservedFrac: 0.1 }));
```

43 Pods carry the load at 70% target. To survive a zone loss each zone needs 22, so 66 Pods across 3 zones, which
CPU-bound packing puts on 2 nodes per zone. **Simplification:** this ignores DaemonSet overhead and the HPA's reaction
time.

## Exercise: database connection budget

Each API Pod has a HikariCP pool of `poolSize`. The database allows `maxConnections`, minus `reserved` for admin and
replication. During a rolling update with `maxSurge`, old and new Pods coexist. Compute the max `poolSize` that never
exceeds the DB limit at `hpaMax` replicas **plus surge**, and print it along with the total.

```js exercise id=db-connection-budget
function maxPool({ maxConnections, reserved, hpaMax, maxSurge, otherClients }) {
  // TODO: floor((maxConnections - reserved - otherClients) / (hpaMax + maxSurge))
  return { poolSize: 0, total: 0 };
}
console.log(maxPool({ maxConnections: 500, reserved: 20, hpaMax: 30, maxSurge: 8, otherClients: 40 }));
console.log(maxPool({ maxConnections: 200, reserved: 10, hpaMax: 12, maxSurge: 3, otherClients: 0 }));
```

```text expect id=db-connection-budget
{
  "poolSize": 11,
  "total": 478
}
{
  "poolSize": 12,
  "total": 190
}
```

```js solution id=db-connection-budget
function maxPool({ maxConnections, reserved, hpaMax, maxSurge, otherClients }) {
  const pods = hpaMax + maxSurge;
  const poolSize = Math.floor((maxConnections - reserved - otherClients) / pods);
  return { poolSize, total: poolSize * pods + reserved + otherClients };
}
console.log(maxPool({ maxConnections: 500, reserved: 20, hpaMax: 30, maxSurge: 8, otherClients: 40 }));
console.log(maxPool({ maxConnections: 200, reserved: 10, hpaMax: 12, maxSurge: 3, otherClients: 0 }));
```

An 11-connection pool per Pod is small. That is why large fleets put **PgBouncer** in front of Postgres, or cap
`maxReplicas`.

## Interview check

**Q: How would you deploy a Next.js app so that ISR and caching work across replicas?**
> Use a shared cache handler (Redis or object storage) instead of the per-Pod `.next/cache`, a CDN for static assets that keeps old build IDs, and the standalone output in a small non-root image. Readiness on a cheap health route, preStop plus graceful shutdown, and HPA on CPU or RPS.

**Q: One cluster or many?**
> One cluster per environment as a minimum, so prod is isolated. More clusters for regions, compliance or blast radius. Fewer clusters are cheaper and easier to operate. Namespaces are a soft tenancy boundary. GitOps with ApplicationSets keeps many clusters consistent.

**Q: How do you survive a zone outage without over-provisioning wildly?**
> Spread across 3 zones and size each zone so that the remaining two carry peak load: about 50% headroom per zone, or rely on autoscaling with tested node provisioning times. Use PDBs and zone-aware storage, and test it with chaos drills.

**Q: How do you upgrade Kubernetes safely?**
> Read the release notes and deprecations. Scan manifests and Helm charts for removed APIs. Upgrade the control plane first, one minor version at a time. Surge-replace node pools respecting PDBs. Test in staging with the same add-ons (CNI, CSI, ingress, operators) and check their compatibility matrices.

**Q: Where do Tekton or Harness fit in a Kubernetes delivery design?**
> CI builds, tests, scans and signs images and updates the deploy repo. Tekton itself runs as Kubernetes CRDs (Tasks and Pipelines as Pods). CD is GitOps (Argo CD, or Harness GitOps), or Harness deploy stages with canary or blue/green verification. Prod promotion goes through approvals and the same immutable digest.

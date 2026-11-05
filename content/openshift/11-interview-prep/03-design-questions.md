---
title: Design questions
description: Multi-tenant platform design, a micro-frontend delivery platform on OpenShift, multi-cluster GitOps, and introducing AI-assisted operations.
minutes: 16
objectives:
  - Design a multi-tenant OpenShift platform (tenancy, quotas, network, RBAC)
  - Design CI/CD and GitOps for a micro-frontend front end with SSR
  - Discuss multi-cluster and upgrade strategy trade-offs
  - Present an AI-assisted operations rollout with governance
---

## Explain it like I'm 10

This lesson works through large OpenShift design questions: a shared platform for many teams, a micro-frontend delivery platform with server rendering, running many clusters with GitOps and upgrades, and bringing in an AI assistant safely.

Think of designing a big shared school building for 40 classes. Each class needs its own room and fair use of the hall, the corridors must be safe, and repairs must happen without closing the whole school. You plan rules, sizes and routines before building.

Tiny example: 40 teams, each with dev, test and prod projects, so 120 projects. Each project gets a quota and a LimitRange. A capacity check: if each team needs 8 CPU in prod and you want 30 percent headroom, you need about 40 times 8 times 1.3, roughly 416 CPU of worker capacity for prod.

Words to know:
- **Multi-tenant platform**: one cluster shared safely by many teams.
- **Tenant**: one team or customer using the platform.
- **Micro-frontend**: a web app split into parts owned by different teams.
- **SSR**: server-side rendering, building pages on the server.
- **Multi-cluster GitOps**: managing many clusters from Git.
- **Headroom**: spare capacity for growth and failures.

## Design 1: multi-tenant platform for 40 teams

```text
Identity:   corporate OIDC -> OAuth IdP; groups synced -> team-x-admins / team-x-devs
Tenancy:    namespaces created by GitOps from a tenant repo (no self-provisioning)
            each: ResourceQuota, LimitRange, default-deny NetworkPolicy + allow router/monitoring/same-ns
            ClusterResourceQuota per team across its namespaces
Security:   restricted-v2 only; SCC exceptions by PR with security review, to dedicated SAs
            image policy: only from approved registries, signed (Sigstore / ACS)
Ingress:    default router for public apps; internal IngressController shard for internal apps
Platform:   infra nodes for router/registry/monitoring/logging; user workload monitoring on; LokiStack per-tenant retention
Delivery:   Pipelines-as-Code per repo; Argo CD per team (AppProjects restrict destinations)
```

Trade-offs to voice: one big cluster (efficiency, noisy neighbours, blast radius) vs cluster per environment or per
business unit (isolation, more ops; ACM to manage fleets). Hosted Control Planes reduce the cost of many clusters.

## Design 2: micro-frontend platform with SSR

The learner's target role: React/Next.js micro-frontends on OpenShift with Tekton and GitOps.

```text
repos: shell (Next.js SSR host), mfe-catalog, mfe-checkout, mfe-account (Module Federation remotes or independently deployed apps)

CI (Pipelines as Code, per repo):
  lint -> unit -> build (standalone image, group-0 perms) -> scan -> sign -> push quay.io/acme/<mfe>@sha256
  -> publish static remoteEntry/assets to CDN/object storage with content hashes
  -> PR to deploy repo: overlays/dev/<mfe>.yaml digest + remote manifest version

CD (Argo CD):
  dev -> staging -> prod via promotion PRs; sync waves: config, then remotes, then shell
  Route per app (edge TLS) or one Route + path-based routing; canary via Route weights

Runtime:
  shell reads a remote manifest at runtime (not NEXT_PUBLIC_ at build time) so remotes deploy independently
  HPA on CPU/RPS; PDB minAvailable 1 with >= 2 replicas; readiness + preStop for zero-downtime
  observability: ServiceMonitor for SSR latency, Web Vitals sent to an RUM backend, traces with OpenTelemetry
```

Senior points: version contracts between shell and remotes (semver, fallbacks when a remote fails to load), shared
dependency singletons (React), cache headers for hashed assets, and rollback by reverting the manifest PR.

## Design 3: multi-cluster and upgrades

* Fleet management with **Advanced Cluster Management**: policies, placement, Argo CD ApplicationSets across clusters.
* Upgrade waves: dev clusters on `fast`, prod on `stable`/`eus`; canary MachineConfigPools; EUS-to-EUS for prod.
* DR: stateless apps redeploy from Git anywhere; stateful data replicated (ODF Regional DR or database-level
  replication); etcd backups per cluster.

## Design 4: introducing OpenShift Lightspeed

1. Decide provider with security and legal: self-hosted on OpenShift AI for regulated data, or Azure OpenAI in-region.
2. Pilot on non-prod: install operator, OLSConfig, `queryFilters` for IPs, tokens, emails; disable feedback and
   transcript collection if policy needs.
3. Access via RBAC (`lightspeed-operator-query-access`) to pilot groups. Cluster interaction is on by default from OLS
   1.1: set `introspectionEnabled: false` in prod until reviewed, or keep tool approval on and the passthrough (per-user
   token) mode.
4. Add BYO knowledge with internal runbooks.
5. Guardrails: AI suggestions are drafts; changes through Git; server-side dry run; audit.
6. Measure: time to diagnose, tickets resolved without escalation, incorrect-suggestion reports.

## Simulation: capacity check for the tenant design

```js run
// Can the cluster honour every team's quota requests? (requests, not limits, are what the scheduler reserves)
const workers = { count: 12, cpu: 16, memGi: 64 };
const reservedPerNode = { cpu: 1, memGi: 4 };          // system-reserved + kube-reserved (illustrative)
const teams = Array.from({ length: 40 }, (_, i) => ({ name: `team-${i}`, cpu: i < 10 ? 8 : 3, memGi: i < 10 ? 24 : 8 }));
const allocatable = { cpu: workers.count * (workers.cpu - reservedPerNode.cpu), memGi: workers.count * (workers.memGi - reservedPerNode.memGi) };
const quotaSum = teams.reduce((a, t) => ({ cpu: a.cpu + t.cpu, memGi: a.memGi + t.memGi }), { cpu: 0, memGi: 0 });
console.log({ allocatable, quotaSum, cpuOvercommit: (quotaSum.cpu / allocatable.cpu).toFixed(2), memOvercommit: (quotaSum.memGi / allocatable.memGi).toFixed(2) });
```

Quota sums above allocatable mean overcommitment: fine if teams rarely use their full quota, risky for memory.

## Exercise: workers needed

How many workers (same size and reservations) are needed so the sum of memory quotas is at most allocatable? Print it.

```js exercise id=workers-needed
const perNodeMemGi = 64 - 4;
const quotaMemGi = 10 * 24 + 30 * 8;
// TODO
console.log(0);
```

```text expect id=workers-needed
8
```

```js solution id=workers-needed
const perNodeMemGi = 64 - 4;
const quotaMemGi = 10 * 24 + 30 * 8;
console.log(Math.ceil(quotaMemGi / perNodeMemGi));
```

## Interview check

**Q: One big cluster or many small ones?**

> It depends on isolation, compliance and blast radius versus efficiency and ops cost. Common answer: separate prod and
> non-prod clusters at least, more by regulation or region, managed as a fleet with ACM and GitOps; Hosted Control
> Planes make many clusters cheaper.

**Q: How do micro-frontends deploy independently on OpenShift?**

> Each remote has its own pipeline and image or static bundle, published with content hashes; the shell resolves
> remotes from a runtime manifest, so promoting a remote is a manifest change in Git that Argo CD applies, without
> rebuilding the shell.

**Q: How do you make tenant onboarding self-service but controlled?**

> A tenant repo where a PR creates the namespace set with quotas, limit ranges, network policies, RoleBindings and
> Argo CD AppProject; platform team reviews; Argo CD applies it.

**Q: How do you plan upgrades for 20 clusters?**

> Waves by environment and channel, upgrade operators first, check deprecated API usage, canary pools, maintenance
> windows per cluster, ACM policies to track versions, and etcd backups before each.

**Q: How would you justify AI-assisted operations to a sceptical CISO?**

> Start with a self-hosted or in-region model, disable data collection, redact queries, read-only scope, RBAC-limited
> access, audit, human approval for every change, and a measured pilot with clear exit criteria.

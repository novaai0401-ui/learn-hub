---
title: Multi-tenancy
description: Soft vs hard tenancy, what tenants share in one cluster, the guardrail layers (identity, network, compute, API fairness, policy, cost), virtual control planes, sandboxed runtimes and user namespaces, and choosing a model.
minutes: 15
objectives:
  - Explain what namespaces isolate and what they do not
  - List the guardrails a tenant namespace needs and why each matters
  - Choose between namespaces, virtual control planes and cluster-per-tenant
  - Audit a namespace's tenancy guardrails in JS
---

## Explain it like I'm 10

Multi-tenancy means several teams or customers sharing one cluster safely. Since they share the control plane and nodes, you need layers of guardrails so one tenant cannot see, slow down or break another.

Think of a block of flats. Everyone shares the building, the lift and the water pipes. Each flat has its own lock (identity), walls (network), fair water supply (resources), building rules (policy), and its own meter (cost). Soft tenancy is flats for friendly families; hard tenancy is flats for strangers who may not be trustworthy, which needs much stronger walls.

Tiny example: onboarding team "payments" creates a namespace with RBAC for the team, a default-deny NetworkPolicy, a ResourceQuota and LimitRange, the restricted Pod Security level, an API fairness FlowSchema and cost labels. For untrusted tenants you might use a virtual control plane per tenant or sandboxed runtimes.

Words to know:
- **Tenant**: a team or customer using shared infrastructure.
- **Soft / hard tenancy**: trusted tenants / untrusted tenants.
- **Namespace-per-tenant**: each tenant gets its own namespaces.
- **Guardrail**: a control limiting what tenants can do.
- **Virtual control plane**: a separate API server per tenant on shared nodes.
- **Sandboxed runtime**: stronger container isolation, like gVisor or Kata.
- **User namespaces**: root in a container is not root on the node.

## What tenants share

A namespace scopes names, RBAC, quotas and NetworkPolicies. It does **not** separate:

* the **kernel** of each node (a container escape on a shared node reaches other tenants' Pods),
* the **control plane** (one API server, one etcd, one APF budget: a noisy tenant slows everyone),
* **cluster-scoped objects**: CRDs, ClusterRoles, StorageClasses, PriorityClasses, IngressClasses and webhooks. Two
  tenants who need different versions of the same CRD cannot share a cluster,
* node-level resources such as disk I/O, network bandwidth and the conntrack table.

So namespaces give **soft multi-tenancy**: right for teams of one company that trust each other's intent but need
protection from each other's mistakes. **Hard multi-tenancy** (hostile or external tenants) needs stronger boundaries.

## The guardrail layers for a namespace-per-tenant model

| Layer | Guardrail | Stops |
|---|---|---|
| Identity | RBAC from OIDC groups, a namespaced `admin`/`edit` binding, no cluster-wide bindings, a ServiceAccount per app | Tenants touching other namespaces |
| Workload security | Pod Security `restricted` (enforce label), admission policies for registries and tags | Privileged Pods, hostPath, host networking: the escape routes |
| Network | Default-deny NetworkPolicies plus explicit allows; cluster-wide guardrails with ClusterNetworkPolicy | Lateral movement between tenants |
| Compute | ResourceQuota, LimitRange, PriorityClass restricted by quota scopes | One tenant starving the cluster or preempting others |
| Placement | Dedicated node pools with taints for sensitive tenants, sandboxed runtimes | Shared-kernel risk |
| API | An APF FlowSchema per tenant or per tenant ServiceAccounts | A tenant's controller overloading the API server |
| Cost | Labels for chargeback, quota as a budget | Unbounded spend |

Stronger isolation options, in order of cost:

* **User namespaces** (`hostUsers: false`, GA in 1.36): root inside the container maps to an unprivileged UID on the
  host, which shrinks what an escape can do.
* **Sandboxed runtimes** via `RuntimeClass`: gVisor (a user-space kernel) or Kata Containers (a lightweight VM per Pod).
  Stronger isolation for untrusted code, at some performance cost.
* **Virtual control planes** (vCluster, hosted control planes, Kamaji): each tenant gets its own API server and its own
  CRDs, while Pods still run on shared nodes. Solves the CRD and cluster-admin problems, not the kernel one.
* **Cluster per tenant**: the strongest boundary and the most operational cost. Fleet tooling (GitOps
  ApplicationSets, Cluster API) makes it manageable.

Tools for the namespace model: **Capsule** (tenant objects that group namespaces with shared policies) and the
Hierarchical Namespace Controller pattern (policies inherited by child namespaces). OpenShift's Projects and
project templates are the same idea. See [quotas and tenancy in the OpenShift track](/learn/openshift/04-workloads-and-tenancy/03-quotas-and-limit-ranges).

## Simulation: tenant onboarding as code

```js run
function onboard(team, env, tier) {
  const ns = `${team}-${env}`;
  const objs = [
    `Namespace ${ns} (pod-security.kubernetes.io/enforce=restricted, team=${team})`,
    `RoleBinding ${ns}/team-edit -> ClusterRole edit, Group ${team}-devs`,
    `NetworkPolicy ${ns}/default-deny + allow-dns + allow-from-gateway`,
    `ResourceQuota ${ns}/compute requests.cpu=${tier.cpu} requests.memory=${tier.mem} pods=${tier.pods}`,
    `LimitRange ${ns}/defaults`,
  ];
  if (tier.dedicatedNodes) objs.push(`tolerations + nodeSelector for pool ${team} (via admission policy)`);
  return objs;
}
onboard("payments", "prod", { cpu: "40", mem: "80Gi", pods: 200, dedicatedNodes: true }).forEach(o => console.log(o));
```

## Exercise: tenancy audit

Write `audit(ns)` that returns the missing guardrails for a tenant namespace, in this order, or `["ok"]`:
`"pod security not restricted"` (enforce label is not `restricted`), `"no default-deny ingress"` (no policy with an
empty podSelector and `Ingress` in policyTypes), `"no resource quota"`, `"no limit range"`,
`"cluster-wide binding for <subject>"` (for each ClusterRoleBinding whose subject is the tenant's group).

```js exercise id=tenancy-audit
function audit(ns) {
  const out = [];
  // TODO
  return out.length ? out : ["ok"];
}
const good = {
  labels: { "pod-security.kubernetes.io/enforce": "restricted" }, group: "shop-devs",
  policies: [{ podSelector: {}, policyTypes: ["Ingress", "Egress"] }],
  quotas: 1, limitRanges: 1, clusterRoleBindings: [{ subject: "sre" }],
};
const bad = {
  labels: { "pod-security.kubernetes.io/enforce": "baseline" }, group: "ml-devs",
  policies: [{ podSelector: { app: "api" }, policyTypes: ["Ingress"] }],
  quotas: 1, limitRanges: 0, clusterRoleBindings: [{ subject: "ml-devs" }, { subject: "sre" }],
};
console.log(audit(good));
console.log(audit(bad));
```

```text expect id=tenancy-audit
[
  "ok"
]
[
  "pod security not restricted",
  "no default-deny ingress",
  "no limit range",
  "cluster-wide binding for ml-devs"
]
```

```js solution id=tenancy-audit
function audit(ns) {
  const out = [];
  if (ns.labels["pod-security.kubernetes.io/enforce"] !== "restricted") out.push("pod security not restricted");
  if (!ns.policies.some(p => Object.keys(p.podSelector).length === 0 && p.policyTypes.includes("Ingress")))
    out.push("no default-deny ingress");
  if (!ns.quotas) out.push("no resource quota");
  if (!ns.limitRanges) out.push("no limit range");
  ns.clusterRoleBindings.filter(b => b.subject === ns.group).forEach(b => out.push(`cluster-wide binding for ${b.subject}`));
  return out.length ? out : ["ok"];
}
const good = {
  labels: { "pod-security.kubernetes.io/enforce": "restricted" }, group: "shop-devs",
  policies: [{ podSelector: {}, policyTypes: ["Ingress", "Egress"] }],
  quotas: 1, limitRanges: 1, clusterRoleBindings: [{ subject: "sre" }],
};
const bad = {
  labels: { "pod-security.kubernetes.io/enforce": "baseline" }, group: "ml-devs",
  policies: [{ podSelector: { app: "api" }, policyTypes: ["Ingress"] }],
  quotas: 1, limitRanges: 0, clusterRoleBindings: [{ subject: "ml-devs" }, { subject: "sre" }],
};
console.log(audit(good));
console.log(audit(bad));
```

**Simplification:** a real default-deny check also confirms the policy has no ingress rules.

## Exercise: choose a tenancy model

Return the cheapest model that meets the requirements: `"namespaces"`, `"namespaces + sandboxed runtime"`,
`"virtual control plane"` or `"cluster per tenant"`. Rules, strongest first: untrusted tenants **and** a compliance
boundary give a cluster per tenant; tenants needing their own CRDs or cluster-admin give a virtual control plane
(upgraded to cluster per tenant if they are also untrusted); untrusted code alone gives a sandboxed runtime; otherwise
namespaces.

```js exercise id=tenancy-model
function model(r) {
  // r: { untrusted, compliance, ownCrds }
  // TODO
  return "namespaces";
}
console.log(model({ untrusted: false, compliance: false, ownCrds: false }));
console.log(model({ untrusted: true, compliance: false, ownCrds: false }));
console.log(model({ untrusted: false, compliance: false, ownCrds: true }));
console.log(model({ untrusted: true, compliance: false, ownCrds: true }));
console.log(model({ untrusted: true, compliance: true, ownCrds: false }));
```

```text expect id=tenancy-model
namespaces
namespaces + sandboxed runtime
virtual control plane
cluster per tenant
cluster per tenant
```

```js solution id=tenancy-model
function model(r) {
  if (r.untrusted && r.compliance) return "cluster per tenant";
  if (r.ownCrds) return r.untrusted ? "cluster per tenant" : "virtual control plane";
  if (r.untrusted) return "namespaces + sandboxed runtime";
  return "namespaces";
}
console.log(model({ untrusted: false, compliance: false, ownCrds: false }));
console.log(model({ untrusted: true, compliance: false, ownCrds: false }));
console.log(model({ untrusted: false, compliance: false, ownCrds: true }));
console.log(model({ untrusted: true, compliance: false, ownCrds: true }));
console.log(model({ untrusted: true, compliance: true, ownCrds: false }));
```

## Interview check

**Q: Is a namespace a security boundary?**
> Only a soft one. It scopes RBAC, quotas and policies, but tenants still share node kernels, the control plane, etcd and every cluster-scoped object such as CRDs and webhooks. It is fine between internal teams with guardrails, not for hostile tenants.

**Q: What does a well-guarded tenant namespace need?**
> Group-based RBAC limited to the namespace, Pod Security restricted, default-deny NetworkPolicies with explicit allows, ResourceQuota and LimitRange, restricted PriorityClasses, admission policies for images and labels, and cost labels. Optionally dedicated node pools, and an APF FlowSchema if tenants run controllers.

**Q: Two teams need different versions of the same operator. What do you do?**
> CRDs are cluster-scoped, so two versions cannot coexist in one cluster unless the operator supports it. Give one team a virtual control plane (vCluster or hosted control planes), which has its own CRDs, or a separate cluster.

**Q: How do you run untrusted customer code on Kubernetes?**
> Separate node pools with taints, sandboxed runtimes such as gVisor or Kata through RuntimeClass, user namespaces, restricted Pod Security, default-deny networking including egress and the cloud metadata endpoint, no ServiceAccount tokens, tight quotas, and ideally separate clusters per customer or per trust level.

**Q: How do you stop one tenant from hurting the others' performance?**
> Quotas and LimitRanges for compute, requests sized so the scheduler does not overcommit, PriorityClasses so tenants cannot preempt each other, APF so their API traffic is isolated, node pools for heavy or noisy workloads, and monitoring per namespace so you can see the neighbour before users do.

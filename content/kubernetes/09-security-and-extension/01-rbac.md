---
title: RBAC and ServiceAccounts
description: Subjects, verbs, resources and subresources; Role vs ClusterRole and the four binding combinations; ServiceAccount tokens; escalation paths; and a can-i evaluator.
minutes: 16
objectives:
  - Write Roles, ClusterRoles and bindings for humans and workloads
  - Explain why a RoleBinding to a ClusterRole is namespace-scoped
  - Explain ServiceAccount tokens (bound, projected, short-lived) and automount
  - Implement kubectl auth can-i as a JS evaluator
---

## Explain it like I'm 10

RBAC, role-based access control, decides who may do what in a cluster. A role lists allowed actions on certain kinds of objects, and a binding gives that role to a person, group or app.

Think of a school's key system. A role is a key ring: "can open classrooms and the library". A binding is handing that key ring to someone. Some rings work in one building only (Role, in one namespace); some work in every building (ClusterRole). A pupil who can make new key rings and hand them out could give themselves the master key, which is an escalation path.

Tiny example: Role "pod-reader" in namespace shop allows get, list and watch on pods. A RoleBinding gives it to user ana. "kubectl auth can-i delete pods -n shop --as ana" says no. A ServiceAccount "ci" gets a Role allowing "patch" on deployments only in namespace shop.

Words to know:
- **Subject**: a user, group or ServiceAccount.
- **Verb**: an action like get, list, create, patch or delete.
- **Resource / subresource**: a type like pods / a part like pods/log.
- **Role / ClusterRole**: permissions in one namespace / cluster-wide.
- **RoleBinding / ClusterRoleBinding**: grant in a namespace / cluster-wide.
- **ServiceAccount**: an identity for workloads.
- **Escalation**: gaining more power than intended, for example via bind or create pods.

## The model

RBAC is **allow-only** and additive. A request is `(user, groups) + verb + resource[/subresource] + namespace + name`.
It is allowed if **any** binding grants it.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: { name: deployer, namespace: shop }
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch", "update", "patch"]
  - apiGroups: [""]                  # core group
    resources: ["pods", "pods/log"]  # subresources are separate
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: ci-deployer, namespace: shop }
subjects:
  - kind: ServiceAccount
    name: ci
    namespace: tekton-pipelines
  - kind: Group
    name: shop-devs                   # from OIDC groups claim
    apiGroup: rbac.authorization.k8s.io
roleRef: { kind: Role, name: deployer, apiGroup: rbac.authorization.k8s.io }
```

| Binding | Role type | Effect |
|---|---|---|
| RoleBinding | Role | Permissions in that namespace |
| RoleBinding | **ClusterRole** | ClusterRole's rules, **but only in the binding's namespace**: reuse one definition (`view`, `edit`, `admin`) everywhere |
| ClusterRoleBinding | ClusterRole | Everywhere, plus cluster-scoped resources (nodes, PVs, namespaces) |
| ClusterRoleBinding | Role | Not allowed |

Verbs: `get list watch create update patch delete deletecollection`, plus special ones: `impersonate`, `bind`,
`escalate`, `use` (PSP-era), and `approve`. `roleRef` is **immutable**, so delete and recreate the binding to change
it. Aggregated ClusterRoles (`aggregationRule`) let CRDs extend `view`/`edit` automatically.

```bash
kubectl auth can-i create deployments -n shop --as=system:serviceaccount:tekton-pipelines:ci
kubectl auth can-i --list -n shop --as=jane@example.com
kubectl auth whoami      # GA in 1.28
```

## ServiceAccounts

* Every namespace has a `default` SA. Pods use it unless `serviceAccountName` is set.
* Since 1.22 Pods get a **projected, bound, short-lived token** (about 1 h, auto-rotated by kubelet, audience-bound,
  invalidated when the Pod is deleted). Since 1.24, long-lived token **Secrets are no longer auto-created** for SAs.
  Use `kubectl create token` for a short-lived one.
* The SA username is `system:serviceaccount:<ns>:<name>`, in groups `system:serviceaccounts` and
  `system:serviceaccounts:<ns>`.
* Set `automountServiceAccountToken: false` for apps that never call the API (most web apps).
* Workload identity (IRSA on EKS, Workload Identity on GKE and AKS) federates SA tokens to cloud IAM, so there are no
  cloud keys in Secrets.

## Escalation paths seniors must know

* `create pods` in a namespace means you can run as **any SA in that namespace** and **mount any Secret** there.
* `get/list secrets` reads every token and credential in scope. `list` alone returns full contents.
* `escalate` / `bind` on roles, `impersonate`, and `nodes/proxy` are privilege-escalation verbs.
* Wildcards (`*`) grant future resources too, including CRDs added later.
* RBAC prevents granting permissions you do not hold yourself, unless you have `escalate`.

## Simulation: can-i

**Simplifications:** no aggregation, no resourceNames prefixes, and no non-resource URLs.

```js run
const roles = {
  "shop/deployer": { rules: [{ apiGroups: ["apps"], resources: ["deployments"], verbs: ["get", "list", "patch"] },
                             { apiGroups: [""], resources: ["pods", "pods/log"], verbs: ["get", "list"] }] },
  "cluster/view":  { rules: [{ apiGroups: ["", "apps"], resources: ["*"], verbs: ["get", "list", "watch"] }] },
};
const bindings = [
  { ns: "shop", roleRef: "shop/deployer", subjects: ["sa:tekton:ci"] },
  { ns: "staging", roleRef: "cluster/view", subjects: ["group:devs"] },   // RoleBinding -> ClusterRole
  { ns: null, roleRef: "cluster/view", subjects: ["group:sre"] },         // ClusterRoleBinding
];
const has = (list, v) => list.includes("*") || list.includes(v);

function canI(subject, groups, verb, group, resource, ns) {
  const ids = [subject, ...groups.map(g => `group:${g}`)];
  return bindings.some(b =>
    b.subjects.some(s => ids.includes(s)) && (b.ns === null || b.ns === ns) &&
    roles[b.roleRef].rules.some(r => has(r.apiGroups, group) && has(r.resources, resource) && has(r.verbs, verb)));
}
const q = (...a) => console.log(a.slice(2, 6).join(" "), "->", canI(...a) ? "yes" : "no");
q("sa:tekton:ci", [], "patch", "apps", "deployments", "shop");
q("sa:tekton:ci", [], "delete", "apps", "deployments", "shop");
q("sa:tekton:ci", [], "get", "", "pods/exec", "shop");
q("user:ana", ["devs"], "list", "", "secrets", "staging");
q("user:ana", ["devs"], "list", "", "pods", "prod");
q("user:sam", ["sre"], "watch", "apps", "deployments", "prod");
```

Note `devs` can `list secrets` in staging: the `view` here uses `*`. The real built-in `view` ClusterRole
deliberately **excludes Secrets**, for exactly this reason.

## Exercise: add resourceNames

Rules can carry `resourceNames`, which restrict them to named objects (and `list`/`watch`/`create` cannot be limited
that way, because there is no name at request time). Extend the evaluator: a rule with `resourceNames` matches only
if the request names one of them.

```js exercise id=rbac-resource-names
const rules = [
  { apiGroups: [""], resources: ["configmaps"], verbs: ["get", "update"], resourceNames: ["feature-flags"] },
  { apiGroups: [""], resources: ["configmaps"], verbs: ["list"] },
];
const has = (list, v) => list.includes("*") || list.includes(v);
function allowed(verb, group, resource, name) {
  // TODO: honour resourceNames
  return rules.some(r => has(r.apiGroups, group) && has(r.resources, resource) && has(r.verbs, verb));
}
console.log(allowed("get", "", "configmaps", "feature-flags"));
console.log(allowed("update", "", "configmaps", "db-config"));
console.log(allowed("list", "", "configmaps", undefined));
console.log(allowed("get", "", "configmaps", undefined));
```

```text expect id=rbac-resource-names
true
false
true
false
```

```js solution id=rbac-resource-names
const rules = [
  { apiGroups: [""], resources: ["configmaps"], verbs: ["get", "update"], resourceNames: ["feature-flags"] },
  { apiGroups: [""], resources: ["configmaps"], verbs: ["list"] },
];
const has = (list, v) => list.includes("*") || list.includes(v);
function allowed(verb, group, resource, name) {
  return rules.some(r => has(r.apiGroups, group) && has(r.resources, resource) && has(r.verbs, verb) &&
    (!r.resourceNames || (name !== undefined && r.resourceNames.includes(name))));
}
console.log(allowed("get", "", "configmaps", "feature-flags"));
console.log(allowed("update", "", "configmaps", "db-config"));
console.log(allowed("list", "", "configmaps", undefined));
console.log(allowed("get", "", "configmaps", undefined));
```

## Interview check

**Q: Role vs ClusterRole, RoleBinding vs ClusterRoleBinding?**
> Roles are namespaced and ClusterRoles are cluster-wide definitions. A RoleBinding grants within one namespace and can reference either a Role or a ClusterRole. A ClusterRoleBinding grants a ClusterRole across all namespaces and cluster-scoped resources.

**Q: Why bind a ClusterRole with a RoleBinding?**
> To define a permission set once (for example `edit`) and grant it per namespace. The binding scopes it to that namespace.

**Q: A developer has only `create pods` in a namespace. What can they actually do?**
> Run Pods under any ServiceAccount in that namespace, inheriting its RBAC, and mount any Secret or ConfigMap there. So `create pods` is close to namespace-admin for secrets. Admission policy such as Pod Security can restrict privileged Pods, but not this.

**Q: How do Pods authenticate to the API server today?**
> With a projected ServiceAccount token: a short-lived, audience-bound JWT that kubelet rotates and that is invalidated when the Pod dies. Long-lived token Secrets are no longer created automatically (since 1.24).

**Q: How would you give Tekton or Harness deploy rights with least privilege?**
> A dedicated ServiceAccount per pipeline, with a RoleBinding in each target namespace to a Role limited to the kinds it deploys. Give it no secrets read unless needed, no cluster-wide bindings, no `escalate`/`bind`, and use short-lived tokens or OIDC workload identity rather than a static kubeconfig.

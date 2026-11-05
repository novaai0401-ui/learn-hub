---
title: Object anatomy, kubectl and a manifest validator
description: apiVersion, kind, metadata, spec and status; labels, selectors, annotations and namespaces; declarative kubectl; and a JS manifest validator.
minutes: 14
objectives:
  - Name the four top-level fields of every object and who writes each
  - Use labels and selectors correctly and know what annotations are for
  - Prefer kubectl apply (declarative) and know server-side apply and dry-run
  - Validate a manifest the way the API server does, as a JS simulation
---

## Explain it like I'm 10

Everything in Kubernetes is an object written in the same shape: what kind of thing it is, its name and tags, what you want (spec), and what is actually happening (status). Labels and selectors let objects find each other.

Think of a library card for every item. Each card says the type (book, DVD), its title and shelf (metadata), what the library wants ("keep 3 copies"), and the current state ("2 on shelf, 1 lent out"). Coloured stickers on cards (labels) let you say "find every item with a blue sticker" (selector).

Tiny example: a Deployment has kind "Deployment", name "shop", label "app: shop", spec "replicas: 3", and status "readyReplicas: 2". A Service with selector "app: shop" finds the pods carrying that label. "kubectl apply -f shop.yaml" sends the whole wanted description; that is declarative.

Words to know:
- **apiVersion / kind**: which API group and type the object belongs to.
- **metadata**: name, namespace, labels and annotations.
- **spec**: the desired state you write.
- **status**: the actual state the system reports.
- **Label / selector**: a key-value tag / a query matching tags.
- **Annotation**: extra notes for tools, not used for selection.
- **Namespace**: a named area that groups objects.
- **Imperative vs declarative**: give commands / describe the end result.

## Every object has the same shape

```yaml
apiVersion: apps/v1          # group/version (core group is just "v1")
kind: Deployment             # the type
metadata:
  name: web                  # unique per kind per namespace, DNS-1123: lowercase, digits, '-', max 253 (labels max 63)
  namespace: shop
  labels:                    # identifying, queryable: selectors use these
    app: web
    tier: frontend
  annotations:               # non-identifying metadata: tooling, build info, checksums
    deploy.example.com/git-sha: "8f2c1d0"
spec:                        # DESIRED state: written by you
  replicas: 3
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: web
          image: registry.example.com/web:1.4.2
status:                      # OBSERVED state: written by controllers, never by you
  replicas: 3
  readyReplicas: 3
```

* **spec vs status** is the whole model: you own `spec`, controllers own `status` (via the `/status` subresource).
* `metadata` also carries server-set fields: `uid`, `resourceVersion` (for optimistic concurrency), `generation`
  (bumped on spec change), `creationTimestamp`, `ownerReferences`, `finalizers`.
* **Namespaces** scope names, RBAC, quotas and NetworkPolicies. Some kinds are cluster-scoped: Node, PersistentVolume,
  StorageClass, ClusterRole, Namespace, CustomResourceDefinition.

## Labels and selectors

Selectors come in two forms:

```yaml
selector:
  matchLabels: { app: web }            # equality, ANDed
  matchExpressions:
    - { key: tier, operator: In, values: [frontend, edge] }   # In, NotIn, Exists, DoesNotExist
```

Services, ReplicaSets, NetworkPolicies, PDBs and affinity rules all find their targets by label. A **Deployment's
selector is immutable** after creation, and must match the template's labels, or the API server rejects it.

## kubectl: imperative vs declarative

```bash
kubectl create deployment web --image=nginx      # imperative: fine for experiments
kubectl apply -f k8s/                            # declarative: computes a 3-way merge, idempotent
kubectl apply --server-side -f k8s/              # server-side apply: field ownership tracked per manager
kubectl diff -f k8s/                             # what would change
kubectl apply --dry-run=server -f deploy.yaml    # full validation + admission, nothing persisted
kubectl explain deployment.spec.strategy         # built-in schema docs
kubectl get deploy web -o yaml                   # see spec AND status
```

Client-side `apply` stores the last applied config in the `kubectl.kubernetes.io/last-applied-configuration`
annotation and does a 3-way merge (last applied, live, new). **Server-side apply** (GA in 1.22) records
`managedFields` so two controllers, or a human and an HPA, do not silently fight over `spec.replicas`.

## Simulation: a manifest validator

The API server validates the schema (OpenAPI), names, and kind-specific rules before admission. Below is a small
JS version for Deployments. **Simplifications:** it checks only a handful of rules. The real server checks every
field, runs admission webhooks and applies defaults.

```js run
const DNS1123 = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

function validateDeployment(m) {
  const errs = [];
  if (m.apiVersion !== "apps/v1") errs.push(`apiVersion: want apps/v1, got ${m.apiVersion}`);
  if (m.kind !== "Deployment") errs.push("kind: must be Deployment");
  const name = m.metadata?.name ?? "";
  if (!DNS1123.test(name) || name.length > 253) errs.push(`metadata.name: invalid "${name}"`);
  const sel = m.spec?.selector?.matchLabels ?? {};
  const tpl = m.spec?.template?.metadata?.labels ?? {};
  if (!Object.keys(sel).length) errs.push("spec.selector: required");
  for (const [k, v] of Object.entries(sel))
    if (tpl[k] !== v) errs.push(`spec.template.metadata.labels: selector ${k}=${v} does not match template`);
  const cs = m.spec?.template?.spec?.containers ?? [];
  if (!cs.length) errs.push("spec.template.spec.containers: at least one required");
  cs.forEach((c, i) => { if (!c.image) errs.push(`containers[${i}].image: required`); });
  return errs.length ? errs : ["valid"];
}

const bad = {
  apiVersion: "apps/v1", kind: "Deployment",
  metadata: { name: "Web_App" },
  spec: {
    selector: { matchLabels: { app: "web" } },
    template: { metadata: { labels: { app: "website" } }, spec: { containers: [{ name: "web" }] } },
  },
};
console.log(validateDeployment(bad));
```

## Exercise: add rules

Extend the validator. Containers need **unique names**, and `replicas` (if present) must be a non-negative integer.
Print the errors for the given manifest, one per line.

```js exercise id=manifest-validator
function validate(m) {
  const errs = [];
  // TODO: replicas must be an integer >= 0 if set -> "spec.replicas: must be a non-negative integer"
  // TODO: duplicate container names -> "containers[i].name: duplicate \"<name>\""
  return errs;
}
const m = { spec: { replicas: -1, template: { spec: { containers: [
  { name: "app", image: "a" }, { name: "proxy", image: "p" }, { name: "app", image: "b" } ] } } } };
validate(m).forEach(e => console.log(e));
console.log(validate({ spec: { replicas: 2, template: { spec: { containers: [{ name: "x" }] } } } }).length);
```

```text expect id=manifest-validator
spec.replicas: must be a non-negative integer
containers[2].name: duplicate "app"
0
```

```js solution id=manifest-validator
function validate(m) {
  const errs = [];
  const r = m.spec?.replicas;
  if (r !== undefined && !(Number.isInteger(r) && r >= 0)) errs.push("spec.replicas: must be a non-negative integer");
  const seen = new Set();
  (m.spec?.template?.spec?.containers ?? []).forEach((c, i) => {
    if (seen.has(c.name)) errs.push(`containers[${i}].name: duplicate "${c.name}"`);
    seen.add(c.name);
  });
  return errs;
}
const m = { spec: { replicas: -1, template: { spec: { containers: [
  { name: "app", image: "a" }, { name: "proxy", image: "p" }, { name: "app", image: "b" } ] } } } };
validate(m).forEach(e => console.log(e));
console.log(validate({ spec: { replicas: 2, template: { spec: { containers: [{ name: "x" }] } } } }).length);
```

## Interview check

**Q: Who writes `spec` and who writes `status`?**
> Users and tools write `spec`, the desired state. Controllers write `status`, the observed state, through the status subresource. You never hand-edit status.

**Q: Labels vs annotations?**
> Labels identify objects and can be selected on: Services, ReplicaSets, NetworkPolicies and PDBs use them. Annotations hold non-identifying metadata, such as build SHAs, tool configuration or config checksums. You cannot select on them, and they can be large.

**Q: Why can't you change a Deployment's selector?**
> It is immutable in `apps/v1`. Changing it would orphan existing ReplicaSets and Pods, or adopt unrelated ones. You have to create a new Deployment.

**Q: Client-side vs server-side apply?**
> Client-side apply does a 3-way merge using the last-applied annotation. Server-side apply tracks field ownership in `managedFields` and reports conflicts when two managers set the same field. That matters when an HPA owns `replicas` and GitOps owns the rest.

**Q: What does `--dry-run=server` give you that `--dry-run=client` does not?**
> Full server-side validation, defaulting and admission (including webhooks and quota), without persisting. Client dry-run only checks what kubectl knows locally.
